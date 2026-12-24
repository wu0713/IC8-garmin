# 更新到 GitHub 上最新的版本並重開服務（Windows PowerShell）
# 用法：在 garmin-ic8 資料夾執行  .\update.ps1
#       只重開服務、不下載：.\update.ps1 -Restart
# data 資料夾（帳號、Garmin 連結、紀錄）和 .env 不會被動到。
param([switch]$Restart)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
$TaskName = "Garmin-IC8 跑課"
$Port = 8000

function Ok($m)   { Write-Host "  ✔ $m" -ForegroundColor Green }
function Warn($m) { Write-Host "  ! $m" -ForegroundColor Yellow }
function Die($m)  { Write-Host "  ✘ $m" -ForegroundColor Red; exit 1 }

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  $env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")
  if (-not (Get-Command git -ErrorAction SilentlyContinue)) { Die "找不到 git。先安裝：winget install --id Git.Git -e" }
}

# 示範動畫用的人體模型（Mixamo 角色，取自 three.js 範例）。不放進 repo，第一次在這裡下載
function Ensure-Model {
  $m = Join-Path $PSScriptRoot "web\models\xbot.glb"
  if (Test-Path $m) { return }
  New-Item -ItemType Directory -Force (Split-Path $m) | Out-Null
  try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    Invoke-WebRequest -UseBasicParsing -Uri "https://raw.githubusercontent.com/mrdoob/three.js/r149/examples/models/gltf/Xbot.glb" -OutFile $m
    Ok "已下載示範動畫用的人體模型"
  } catch {
    Remove-Item $m -ErrorAction SilentlyContinue
    Warn "人體模型下載失敗，示範動畫先用簡單人偶（下次執行會再試）"
  }
}
Ensure-Model

if ($Restart) { Write-Host "只重開服務，不下載新版。" }
else {
Write-Host "1/4 檢查有沒有新版…"
$ErrorActionPreference = "Continue"
git fetch origin main 2>&1 | Out-Null
$ErrorActionPreference = "Stop"
$changes = git log --oneline HEAD..origin/main
if (-not $changes) {
  Ok "程式已經是最新版。如果 App 看起來還是舊的，執行 .\update.ps1 -Restart 重開服務"; exit 0
}
Write-Host "   要更新的內容："
$changes | ForEach-Object { Write-Host "     $_" }

# 本機有改過程式（不含 data、.env 這些忽略的檔案）就先停，避免蓋掉
$dirty = git status --porcelain --untracked-files=no
if ($dirty) {
  Write-Host $dirty
  Die "這台伺服器上有改過的程式檔（上面列的）。先截圖給 Claude，確認後再更新。"
}

Write-Host "2/4 下載新版…"
$ErrorActionPreference = "Continue"
git pull --ff-only origin main 2>&1 | ForEach-Object { Write-Host "     $_" }
$ErrorActionPreference = "Stop"
if ($LASTEXITCODE -ne 0) { Die "下載失敗（git pull）" }
Ok "程式已更新到 $(git log -1 --format='%h %s')"

Write-Host "3/4 安裝需要的套件…"
$py = Join-Path $PSScriptRoot ".venv\Scripts\python.exe"
if (-not (Test-Path $py)) { Die "找不到 .venv，請先執行 deploy\setup-windows.ps1" }
& $py -m pip install -q --disable-pip-version-check -r requirements.txt
if ($LASTEXITCODE -ne 0) { Die "套件安裝失敗" }
Ok "套件已安裝"
}

Write-Host "4/4 重開服務…"
# 服務是開機排程在背景跑的，一般權限關不掉它。下載、安裝用一般權限做完，
# 只有重開這一步用系統管理員身分另開一個視窗來做（會跳出「是否允許」，按「是」）
$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
  [Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) {
  Write-Host "  需要系統管理員權限才能重開服務，等一下會跳出確認視窗，請按「是」，接著看新開的視窗。"
  Start-Process powershell.exe -Verb RunAs -ArgumentList "-NoProfile -NoExit -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Restart"
  exit 0
}
# 佔著 port 的程式（venv 的 python.exe 會再開一個子程式，所以連整棵程式樹一起關）
function PortPids { @(Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue |
  Select-Object -ExpandProperty OwningProcess -Unique) }
$old = PortPids
Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
$pids = @($old) + @(Get-CimInstance Win32_Process |
  Where-Object { $_.CommandLine -like "*uvicorn app.main:app*--port $Port*" } | Select-Object -ExpandProperty ProcessId)
foreach ($id in ($pids | Select-Object -Unique)) {
  # 從最上層的程式開始關，/T 連子程式一起
  $parent = (Get-CimInstance Win32_Process -Filter "ProcessId=$id" -ErrorAction SilentlyContinue).ParentProcessId
  if ($parent) {
    $pp = Get-CimInstance Win32_Process -Filter "ProcessId=$parent" -ErrorAction SilentlyContinue
    if ($pp -and $pp.Name -match "python") { $id = $parent }
  }
  taskkill /PID $id /T /F 2>&1 | Out-Null
}
for ($i = 0; $i -lt 15 -and (PortPids).Count; $i++) { Start-Sleep 1 }
if ((PortPids).Count) { Die "舊的服務關不掉（port $Port 還被程式 $((PortPids) -join ',') 佔著）。重開機也可以，開機後就是新版。" }
Ok "舊的服務已關閉"

Start-ScheduledTask -TaskName $TaskName
$up = $false
for ($i = 0; $i -lt 40; $i++) {
  $now = PortPids
  # 要是新開的程式在回應，才算更新成功（不能是剛剛那個舊的）
  if ($now.Count -and -not ($now | Where-Object { $old -contains $_ })) {
    try { Invoke-WebRequest "http://127.0.0.1:$Port/api/meta" -UseBasicParsing -TimeoutSec 2 | Out-Null; $up = $true; break } catch {}
  }
  Start-Sleep 2
}
if (-not $up) { Die "服務沒有起來，請看 data\server.log 最後幾行（Get-Content data\server.log -Tail 30）" }
Ok "更新完成，服務已用新版重新啟動。手機上的 App 重新整理就會看到新版。"

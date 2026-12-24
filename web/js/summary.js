"use strict";
// 登入、連結 Garmin、摘要頁、指標趨勢頁

function viewGate(mode = "login") {
  const reg = mode === "register";
  $app.innerHTML = `
    <section class="gate">
      <div class="brand"><img src="/icons/icon-192.png" alt=""><div><h1>跑課</h1><p class="muted">Garmin 數據自動排課</p></div></div>
      <form class="card form" id="gate">
        <h2>${reg ? "建立帳號" : "登入"}</h2>
        <label><span>帳號</span><input type="text" name="username" autocomplete="username" autocapitalize="off" required minlength="3"></label>
        <label><span>密碼</span><input type="password" name="password" autocomplete="${reg ? "new-password" : "current-password"}" required minlength="6"></label>
        ${reg ? `<label><span>暱稱</span><input type="text" name="display_name"></label>
          ${S.meta?.invite_required ? `<label><span>邀請碼</span><input type="text" name="invite" required autocapitalize="off"></label>` : ""}` : ""}
        <p class="err" id="err" hidden></p>
        <button class="btn block" type="submit">${reg ? "建立帳號" : "登入"}</button>
        <button class="text-btn" type="button" id="swap" style="width:100%;margin-top:8px">${reg ? "已經有帳號了？登入" : "第一次用？建立帳號"}</button>
      </form>
    </section>`;
  document.getElementById("swap").onclick = () => viewGate(reg ? "login" : "register");
  document.getElementById("gate").onsubmit = async (e) => {
    e.preventDefault();
    const err = document.getElementById("err");
    try {
      const r = await busy(e.submitter, () => api(reg ? "/api/register" : "/api/login", { method: "POST", body: Object.fromEntries(new FormData(e.target)) }));
      S.token = r.token; localStorage.setItem("ic8_token", r.token);
      go("#/summary");
    } catch (x) { err.textContent = x.message; err.hidden = false; }
  };
}

// relink：Garmin 登入失效時重新登入，保留所有資料，只換新的登入憑證
function viewLink(relink = false) {
  const mfa = S.me.mfa_pending;
  $app.innerHTML = `
    ${appbar(relink ? "重新登入 Garmin" : "連結手錶", relink ? { back: true } : {})}
    ${relink ? "" : `<div class="card onboard-hello"><b>歡迎加入！三個步驟就能開始：</b>
      <ol><li class="cur">連結手錶，把跑步紀錄抓進來（沒有手錶也可以用）</li><li>選一隻夥伴陪你跑</li><li>設定目標和可以跑的日子，課表就排好了</li></ol></div>`}
    ${relink ? `<div class="note-card" style="margin-bottom:12px">${ico("bolt")}<span>Garmin 偶爾會要求重新登入（例如改過密碼、或太久沒用）。<b>重新登入不會刪掉任何紀錄</b>，登入後會接著把這段時間的資料抓回來。</span></div>` : ""}
    <form class="card form" id="gl" ${mfa ? "hidden" : ""}>
      <div class="device" style="grid-template-columns:56px 1fr"><div class="watch">${ico("watch")}</div>
        <div><b>Garmin Connect</b><small>用 Garmin 帳號登入，密碼只用來換登入憑證，不會存下來。</small></div></div>
      <label><span>Garmin 帳號 Email</span><input type="text" name="email" inputmode="email" autocomplete="username" autocapitalize="off" required value="${relink ? esc(S.me.garmin_email || "") : ""}"></label>
      <label><span>Garmin 密碼</span><input type="password" name="password" autocomplete="current-password" required></label>
      <p class="err" id="e1" hidden></p>
      <button class="btn block" type="submit">${relink ? "重新登入並同步" : "連結並同步"}</button>
    </form>
    <form class="card form" id="gm" ${mfa ? "" : "hidden"}>
      <h2>輸入 Garmin 驗證碼</h2>
      <p class="muted">你的帳號有開兩步驟驗證，請到 Email 或驗證 App 取得 6 位數驗證碼。</p>
      <label><span>驗證碼</span><input type="text" name="code" inputmode="numeric" autocomplete="one-time-code" required></label>
      <p class="err" id="e2" hidden></p>
      <button class="btn block" type="submit">送出</button>
    </form>
    ${relink ? "" : `<div class="card"><div class="device" style="grid-template-columns:56px 1fr"><div class="watch">${ico("watch")}</div>
        <div><b>我用 Apple Watch</b><small>透過 iPhone 的「捷徑」App 每天自動上傳，不用另外裝 App。</small></div></div>
      <button class="btn outline block" id="apple" style="margin-top:10px">改用 Apple Watch</button></div>
    <div class="card nowatch"><h2>我沒有手錶</h2>
      <p class="muted" style="margin-top:4px">不用手錶也能用：休息日菜單、身體狀況、夥伴都照常。要排跑步課表的話，填幾題問卷就能排，跑完自己記一筆。</p>
      <div class="nowatch-btns">
        <button class="btn tonal" data-manual="strength">${ico("bolt")}只想練肌力</button>
        <button class="btn tonal" data-manual="run">${ico("walk")}也要跑步課表</button>
      </div></div>
    ${S.meta?.allow_demo ? `<div class="card"><h2>先用範例資料看看</h2><p class="muted" style="margin-top:4px">不連手錶，用一年份的擬真資料體驗所有功能。</p>
      <button class="btn tonal block" id="demo">使用範例資料</button></div>` : ""}
    <div class="card"><h2>還沒有手錶資料也能先逛</h2><p class="muted" style="margin-top:4px">先選一隻夥伴、看看朋友的排行，之後再回來連結。</p>
      <button class="btn outline block" data-go="#/me">先去選夥伴</button></div>`}`;
  bindCommon();
  const after = async () => {
    toast(relink ? "登入成功，正在補抓這段時間的資料…" : "連結成功，正在抓最近一年的資料…");
    try { await api(relink ? "/api/sync" : "/api/sync?full=true", { method: "POST" }); } catch (x) { toast(x.message); }
    go("#/summary");
  };
  document.getElementById("gl").onsubmit = async (e) => {
    e.preventDefault();
    const err = document.getElementById("e1");
    try {
      const r = await busy(e.submitter, () => api("/api/garmin/login", { method: "POST", body: Object.fromEntries(new FormData(e.target)) }));
      if (r.mfa) { S.me.mfa_pending = true; return viewLink(); }
      await after();
    } catch (x) { err.textContent = x.message; err.hidden = false; }
  };
  document.getElementById("gm").onsubmit = async (e) => {
    e.preventDefault();
    const err = document.getElementById("e2");
    try { await busy(e.submitter, () => api("/api/garmin/mfa", { method: "POST", body: Object.fromEntries(new FormData(e.target)) })); await after(); }
    catch (x) { err.textContent = x.message; err.hidden = false; }
  };
  const apple = document.getElementById("apple");   // 重新登入頁沒有這顆
  if (apple) apple.onclick = (e) => act(e.currentTarget, async () => {
    await api("/api/apple/link", { method: "POST" }); S.me.provider = "apple"; go("#/me/apple");
  });
  document.querySelectorAll("[data-manual]").forEach((b) => (b.onclick = () => act(b, async () => {
    const mode = b.dataset.manual;
    await api("/api/manual/link", { method: "POST", body: { mode } });
    S.me.provider = "manual";
    toast(mode === "strength" ? "好了！每週一、三、五排肌力，可以在設定改" : "好了！先填幾題問卷，課表就排好了");
    go(mode === "strength" ? "#/summary" : "#/me/settings/goal");
  })));
  const demo = document.getElementById("demo");
  if (demo) demo.onclick = () => act(demo, async () => { await api("/api/garmin/demo", { method: "POST" }); await after(); });
}

async function syncNow(btn) {
  btn && (btn.disabled = true, btn.classList.add("spinning"));
  toast("同步中…");
  try {
    const before = await api("/api/game");
    const r = await api("/api/sync", { method: "POST" });
    const after = await api("/api/game");
    const gained = after.xp - before.xp;
    const s2 = gained > 0 ? await api("/api/summary").catch(() => null) : null;
    if (s2?.today_activity) { toast(`跑完了！夥伴 +${gained} XP，來看訓練報告`); return go(`#/workout/${encodeURIComponent(s2.today_activity)}`); }
    toast(`同步完成，${r.synced.activities} 筆跑步${gained > 0 ? `，夥伴 +${gained} XP` : ""}${r.garmin_push?.uploaded ? `，${r.garmin_push.uploaded} 堂課已送到手錶` : ""}`);
    render();
  } catch (x) { toast(x.message); btn && (btn.disabled = false, btn.classList.remove("spinning")); }
}

// 手錶那一列的小字：暫時性的錯誤只在這裡說「會自動再試」，不用大框嚇人
const syncDot = () => ({ relink: "off", stale: "warn", retrying: "warn" })[S.me?.sync?.state] || "";
function syncLine(d) {
  const s = S.me?.sync || {};
  if (d.provider === "demo") return "範例資料，尚未連結 Garmin";
  if (s.state === "relink") return "Garmin 登入已失效，要重新登入";
  if (s.state === "retrying") return `${agoText(d.last_sync)}・暫時連不到，會自動再試`;
  return agoText(d.last_sync);
}

// 新手引導：註冊後前 30 天，三步驟還沒做完就在摘要最上面提醒
function onboardCard() {
  const o = S.me?.onboarding;
  if (!o) return "";
  const step = (ok, n, title, sub, href, btn) => `<li class="${ok ? "ok" : ""}">
    <span class="ob-n">${ok ? ico("check") : n}</span><span><b>${title}</b><small>${sub}</small></span>
    ${ok ? "" : `<button class="btn small ${n === nextStep ? "" : "tonal"}" data-go="${href}">${btn}</button>`}</li>`;
  const nextStep = !o.watch ? 1 : !o.partner ? 2 : 3;
  return `<section class="card onboard" aria-labelledby="obh">
    <div class="section-head" style="margin:0"><h2 id="obh">開始使用</h2><span class="muted">${o.done} / 3 完成</span></div>
    <span class="qbar" style="margin:8px 0 4px"><span style="width:${(o.done / 3) * 100}%"></span></span>
    <ol class="ob-steps">
      ${step(o.watch, 1, o.demo ? "連結你的手錶" : "連結手錶", o.demo ? "現在看到的是範例資料，連結後才是你自己的紀錄" : "Garmin 或 Apple Watch，之後跑完會自己抓進來", "#/me/device", "去連結")}
      ${step(o.partner, 2, "選一隻夥伴", "你跑步牠就會長大，還會依你常做的運動長出不同樣子", "#/me/pick", "去選")}
      ${step(o.goal, 3, "設定目標和跑步日", "想跑哪場比賽、哪幾天可以跑，課表會照這個排", "#/me/settings/goal", "去設定")}
    </ol>
    <button class="linkbtn" id="ob-hide">先不用，之後再說</button>
  </section>`;
}

// 比賽倒數：有設目標賽才出現；最後 7 天夥伴會用自己的口吻講比賽前的話
// 比賽倒數縮成一行（點了到整季規劃）；最後 7 天夥伴的叮嚀改由今日任務卡的泡泡講
function raceStrip(r) {
  if (!r || r.days === 0) return "";       // 比賽當天：今日任務卡就是比賽，不再重複
  const dist = { 5: "5K", 10: "10K", 21.1: "半馬", 21.0975: "半馬", 42.2: "全馬", 42.195: "全馬" }[r.distance_km] || `${fmt(r.distance_km, 1)} km`;
  const phase = r.phase_label && r.week_in_phase ? `${r.phase_label}第 ${r.week_in_phase} 週` : "";
  return `<button class="race-strip ${r.final ? "final" : ""}" data-go="#/season" aria-label="目標賽倒數：${esc(r.name)}，還有 ${r.days} 天">
    <span class="race-flag">${ico("flag")}</span>
    <span class="rs-main"><b>${esc(r.name)}</b><small>${r.date.slice(5).replace("-", "/")}・${dist}${phase ? `・${esc(phase)}` : ""}</small></span>
    <span class="rs-days"><span class="num">${r.days}</span>天</span>${ico("chevron")}</button>`;
}
function raceLine(r, partner) {
  if (!r || !r.final || !partner?.species) return "";
  return voiceLine(partner.species, partner.stage, r.days === 0 ? "raceday" : "race", { race: r.name, days: r.days },
    seededRng(Number(r.date.replaceAll("-", "")) + r.days)) || "";
}


// 今天的狀態只講一個結論：今日體力、晨報、自己填的身體狀況取最保守的那個（不會一邊說「需要恢復」一邊說「狀態不錯」）
const VERDICT = {
  go: { tone: "good", hp: "green", text: "狀態不錯，照課表跑" },
  reduce: { tone: "warn", hp: "yellow", text: "有點疲勞，今天別勉強" },
  rest: { tone: "bad", hp: "red", text: "身體需要恢復，今天放輕鬆" },
};
function todayVerdict(d, bd) {
  const rank = { go: 0, reduce: 1, rest: 2 };
  const fromHp = { green: "go", yellow: "reduce", red: "rest" }[d.readiness.level] || "go";
  let v = fromHp;
  if (bd && bd.kind === "morning" && bd.enough && rank[bd.level] > rank[v]) v = bd.level;
  const ck = d.checkin || {};
  if ((ck.feeling && ck.feeling <= 2) || (ck.pain && ck.pain !== "none")) v = rank[v] < 1 ? "reduce" : v;
  if (ck.feeling === 1) v = "rest";
  return v;
}

// 填了很累／很糟／哪裡痛、課還沒改：首頁一直留著建議，點開就是改課選項
function adviceCard(a) {
  if (!a) return "";
  return `<button class="card tip warn ck-adv" id="ck-adv" style="display:block;width:100%;text-align:left;font:inherit;margin-bottom:12px">
    <h3>${esc(a.headline || "今天建議調整")}</h3>
    <p>${a.why?.length ? `因為${esc(a.why.join("、"))}。` : ""}${a.plan ? `${a.target_label}排的是「${esc(a.plan.title)}」，` : ""}點這裡選怎麼調整 ${ico("chevron")}</p></button>`;
}

// 今日任務卡：最上面。夥伴只在這裡出現一次，泡泡裡講晨報／晚報的重點（比賽前 7 天改講賽前叮嚀）
function todayCard(d, bd) {
  const t = d.today, r = d.readiness, v = todayVerdict(d, bd);
  const said = raceLine(d.race, d.partner) || bd?.line || "";
  const meta = [t.time && t.distance_km ? `${t.time} 開始` : "", t.distance_km ? `${fmt(t.distance_km, 1)} 公里` : "",
    t.minutes ? `約 ${t.minutes} 分鐘` : "", t.hr_cap && t.kind !== "rest" ? `心率 ≤ ${t.hr_cap}` : ""].filter(Boolean).join("、");
  const st = d.strength_today && !d.today_activity ? d.strength_today : null;   // 休息日：任務就是肌力或動態恢復
  const go = d.today_activity ? `#/workout/${encodeURIComponent(d.today_activity)}` : st ? `#/strength/${st.date}` : "#/analysis";
  const title = st ? st.title : t.title.replace(" ✅", "");
  const sub = st ? (st.done ? "今天做完了，夥伴拿到經驗值" : `${st.kind === "recovery" ? "肌肉痠的恢復日，輕鬆動一動。" : "休息日任務，"}約 ${st.minutes} 分鐘，做完夥伴 +15 經驗值`)
    : meta || t.summary;
  return `<section class="card quest" aria-label="今天的任務：${esc(title)}">
    <button class="quest-main" data-go="${go}">
      <span class="quest-top">
        <span><span class="tag">今日任務 ${new Date().getMonth() + 1}/${new Date().getDate()}</span>
          <h2>${esc(title)}</h2>
          <p>${esc(sub)}</p></span>
        <span class="quest-pet">${d.partner.species ? charThumb(d.partner.species, d.partner.stage) : ""}</span>
      </span>
    </button>
    ${d.provider === "manual" && !st && !d.today_activity && d.today?.kind && !["rest", "done"].includes(d.today.kind) ? `<div class="quest-start">
      <button class="btn block" data-log-run>${ico("check")}跑完了？記一筆</button>
      <button class="btn outline" data-go="#/analysis">看課表</button></div>` : ""}
    ${st && !st.done ? `<div class="quest-start"><button class="btn block" data-go="#/strength/${st.date}/go">${ico("play")}開始 ${st.minutes} 分鐘${esc(st.title)}</button>
      <button class="btn outline" data-go="#/strength/${st.date}">看菜單</button></div>` : ""}
    ${said ? `<button class="pet-say tone-${VERDICT[v].tone}" data-go="#/brief/${bd?.kind || "morning"}">
      <span class="bubble">${esc(said)}</span>
      <small>${bd ? `看${esc(bd.label)}：為什麼這樣判斷` : "看今天的報告"}${ico("chevron")}</small></button>` : ""}
    <button class="quest-main" data-go="${go}">
      <span class="quest-bot">
        <span class="hp"><span>今日體力</span><span class="segbar ${VERDICT[v].hp}"><span style="width:${r.score}%"></span></span><span class="num">${r.score}/100</span></span>
        <span class="muted"><b>${d.checkin?.pain && d.checkin.pain !== "none" && v !== "rest" ? "有地方痛，今天別勉強" : VERDICT[v].text}</b>${t.minutes && meta ? `。${esc(t.summary)}` : ""}</span>
        <span class="q-cta">${d.today_activity ? "看今天的訓練報告" : t.steps?.length ? "看課表內容與調整" : "看本週課表"}${ico("chevron")}</span>
      </span>
    </button>
  </section>`;
}

// ───────────────────── 摘要 ─────────────────────
async function viewSummary() {
  const [d, bd] = await Promise.all([api("/api/summary"), briefData()]);
  const dev = d.device, t = d.today, r = d.readiness;
  const avatar = d.partner.species ? charThumb(d.partner.species, d.partner.stage) : ico("paw");

  $app.innerHTML = `
    ${appbar("摘要")}
    ${onboardCard()}

    ${todayCard(d, bd)}
    ${adviceCard(d.checkin_advice)}
    ${checkinHtml(d.checkin)}
    ${raceStrip(d.race)}
    <div class="strip dev">
      <button class="dev-main" data-go="#/me/device" aria-label="手錶與資料來源">${ico("watch")}
        <span><b>${esc(dev?.name || (d.provider === "demo" ? "範例資料" : "Garmin"))}</b>
          <small><span class="dot ${syncDot()}"></span>${syncLine(d)}</small></span></button>
      <button class="dev-sync" id="sync" aria-label="立即同步" title="立即同步">${ico("sync")}</button>
    </div>
    ${d.ask_intro ? `<button class="card intro-ask" data-go="#/me/settings/me" style="display:flex;gap:10px;align-items:center;width:100%;text-align:left;font:inherit;margin-bottom:12px">
      ${ico("flag")}<span><b>剛開始用？告訴我你最近的跑步狀況</b><small class="muted" style="display:block">紀錄還不到 4 週，課表只能保守地排。填 1 分鐘的問卷，或上傳 Strava 等 App 的舊紀錄，課表會更貼近你的程度。</small></span>${ico("chevron")}</button>` : ""}
    ${d.plan_provisional ? `<div style="margin-bottom:12px">${decideNudge(d.plan_provisional.time)}</div>` : ""}
    ${d.novice ? `<div class="note-card" style="margin-top:14px">${ico("flag")}<span><b>先把頻率固定下來</b>：紀錄還不多，所以前幾週只排輕鬆跑、不加量，先把「每週跑幾次」養成習慣，之後才依分期加入節奏跑和間歇。體能趨勢這類數字也要幾週後才會準。${learnLink("start", "新手先看這裡")}</span></div>` : ""}

    <section class="card" style="margin-top:18px" aria-label="今天與本週的進度">
      <div class="goals">${d.rings.map((x) => `<div class="goal"><b>${x.label}</b>
        <span class="segbar c-${x.key}"><span style="width:${Math.min(100, (x.value / (x.goal || 1)) * 100)}%"></span></span>
        <span class="val num">${fmt(x.value)} / ${fmt(x.goal)} ${x.unit}</span></div>`).join("")}</div>
    </section>

`;
  bindCommon();
  document.getElementById("sync").onclick = (e) => syncNow(e.currentTarget);
  bindCheckin(d.checkin, () => viewSummary());
  const adv = document.getElementById("ck-adv");
  if (adv) adv.onclick = () => checkinSheet(d.checkin_advice, () => viewSummary());
  const obHide = document.getElementById("ob-hide");
  if (obHide) obHide.onclick = async () => {
    obHide.closest(".onboard").remove();
    S.me.onboarding = null;
    try { await api("/api/prefs", { method: "PUT", body: { onboard_hide: true } }); } catch {}
    toast("之後可以在「夥伴」頁找到這些設定");
  };
  celebratePB(d.new_pbs);
}

// ───────────────────── 指標 ─────────────────────
const secFmt = (s) => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}` : `${m}:${String(x).padStart(2, "0")}`; };

// 圖表軸上用短一點的格式：超過一小時只寫到分（1:44），不到一小時寫分秒（49:13）
const axisTime = (s) => (s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.round((s % 3600) / 60)).padStart(2, "0")}` : secFmt(s));

// 預估比賽成績：每週一個點，越上面越快；有目標時間就畫一條綠色虛線
const PG_DIST = [["5k", "5K"], ["10k", "10K"], ["half", "半馬"], ["full", "全馬"]];
const PG_KEY = () => `ic8_pg_dist_${S.me?.username || ""}`;

function progressCard(pg) {
  const pts = (pg?.points || []).map((p) => ({ label: `${+p.date.slice(5, 7)}/${+p.date.slice(8)}`, value: p.seconds }));
  if (!pts.some((p) => p.value)) return "";
  return `<section class="card progress-card" aria-labelledby="pgh">${progressInner(pg, pts)}</section>`;
}

function progressInner(pg, pts) {
  const ch = pg.change_s;
  const delta = ch == null || Math.abs(ch) < 5 ? `跟 ${pg.weeks} 週前差不多`
    : ch < 0 ? `比 ${pg.weeks} 週前<b style="color:var(--ok)">快了 ${secFmt(-ch)}</b>` : `比 ${pg.weeks} 週前慢了 ${secFmt(ch)}`;
  const now = pts.filter((p) => p.value).pop().value;
  const gap = pg.target_s ? now - pg.target_s : null;
  return `
    <div class="section-head" style="margin:0"><h2 id="pgh" style="display:flex;gap:6px;align-items:center">${ico("trophy")}預估${esc(pg.race_label)}成績</h2>
      ${pg.target ? `<span class="muted">目標 ${esc(pg.target)}</span>` : ""}</div>
    <div class="seg pg-seg" role="group" aria-label="預估距離">${PG_DIST.map(([k, lab]) =>
      `<button type="button" data-pg="${k}" aria-pressed="${pg.dist === k}">${lab}${pg.goal_dist === k ? "<small>目標</small>" : ""}</button>`).join("")}</div>
    <p class="pg-now num">${esc(pg.now)}</p>
    <p class="muted">${delta}${gap != null ? (gap <= 0 ? "，已經跑得出目標成績 🎉" : `，離目標還差 ${secFmt(gap)}`) : ""}</p>
    ${lineChart(pts, { color: "var(--c-run)", h: 170, invert: true, yfmt: axisTime, goal: pg.target_s, goalLabel: pg.target_s ? "目標" : "" })}
    ${pg.race_km > 15 ? `<p class="muted" style="margin-top:4px">半馬、全馬還要看長跑練得夠不夠，實際通常會慢一些。</p>` : ""}
    ${help("用近 120 天裡最快的一趟（3–10 公里）推算其他距離的成績。圖越上面越快。", "怎麼算的")}`;
}

// 切換預估距離：只重畫這張卡，選擇記在這台裝置
function bindProgress() {
  const card = document.querySelector(".progress-card");
  if (!card) return;
  card.querySelectorAll("[data-pg]").forEach((b) => (b.onclick = async () => {
    if (b.getAttribute("aria-pressed") === "true") return;
    try { localStorage.setItem(PG_KEY(), b.dataset.pg); } catch {}
    card.classList.add("loading");
    try {
      const pg = await api(`/api/progress?dist=${b.dataset.pg}`);
      const pts = (pg.points || []).map((p) => ({ label: `${+p.date.slice(5, 7)}/${+p.date.slice(8)}`, value: p.seconds }));
      card.innerHTML = progressInner(pg, pts);
      bindProgress();
    } catch (e) { toast(e.message || "讀取失敗"); }
    card.classList.remove("loading");
  }));
}

// 破個人紀錄：每一筆只慶祝一次
function celebratePB(pbs) {
  if (!pbs?.length) return;
  const key = `ic8_pb_seen_${S.me?.username || ""}`;
  let seen = [];
  try { seen = JSON.parse(localStorage.getItem(key)) || []; } catch {}
  const pb = pbs.find((p) => !seen.includes(p.id));
  if (!pb) return;
  try { localStorage.setItem(key, JSON.stringify([...seen, pb.id].slice(-50))); } catch {}
  const ov = document.createElement("div");
  ov.className = "levelup pb-pop"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "破個人紀錄");
  ov.innerHTML = `<div class="confetti" aria-hidden="true">${Array.from({ length: 28 }, (_, i) => `<i style="--i:${i};left:${Math.round(Math.random() * 98)}%;animation-delay:${Math.round(Math.random() * 900)}ms"></i>`).join("")}</div>
    <div class="card"><p class="pb-tag">${ico("trophy")}新的個人紀錄</p>
    <h2>${esc(pb.label)}</h2>
    <p class="pb-val num">${esc(pb.value)}</p>
    <p class="muted">${pb.prev ? `之前是 ${esc(pb.prev)}，${esc(pb.gain)}！` : "第一次跑完這個距離！"}</p>
    <div class="btn-row" style="justify-content:center;margin-top:14px">
      <button class="btn" type="button" data-pbgo>看這一趟</button><button class="btn outline" type="button" data-pbok>太棒了</button></div></div>`;
  document.body.append(ov);
  const close = () => ov.remove();
  ov.querySelector("[data-pbok]").onclick = close;
  ov.querySelector("[data-pbgo]").onclick = () => { close(); go(`#/workout/${encodeURIComponent(pb.activity_id)}`); };
  ov.querySelector("[data-pbok]").focus();
}

async function viewMetrics() {
  let dist = null;
  try { dist = localStorage.getItem(PG_KEY()); } catch {}
  const [d, pg] = await Promise.all([api("/api/summary"), api(`/api/progress${dist ? `?dist=${dist}` : ""}`).catch(() => null)]);
  const listMode = localStorage.getItem("ic8_cards") === "list";
  // 手錶沒量到的項目（今天沒值、近 7 天也都沒有）：不佔一整張卡，收成一行
  const empty = (c) => c.key !== "partner" && c.value == null && !(c.spark || []).some((v) => v != null);
  const shown = d.cards.filter((c) => !empty(c)), missing = d.cards.filter(empty);
  $app.innerHTML = `
    ${appbar("指標", { actions: `
      <button class="icon-btn" id="mode" aria-label="${listMode ? "格狀顯示" : "清單顯示"}">${ico(listMode ? "grid" : "list")}</button>
      <button class="text-btn" id="edit">編輯</button>` })}
    ${progressCard(pg)}
    <p class="muted" style="margin:14px 0 10px">點卡片看長期趨勢。</p>
      <div class="metrics ${listMode ? "list" : ""}">
        ${shown.map((c) => c.key === "partner" ? `
          <button class="mcard partner" style="--mc:var(--pill)" data-go="${c.species ? "#/me" : "#/me/pick"}">
            <span class="mh" style="color:var(--c-run)">${micon("partner")}${esc(c.label)}</span>
            <span class="mv num">${esc(c.value)}</span><span class="ms">${esc(c.sub)}</span>
            <span class="mbar"><span style="width:${Math.round((c.progress || 0) * 100)}%"></span></span>
            ${c.species ? charThumb(c.species, c.stage).replace("<img", '<img class="pimg"') : ""}
          </button>` : `
          <button class="mcard" style="--mc:${mcolor(c.key)}" data-go="${c.key === "readiness" ? "#/analysis" : `#/metric/${c.key}`}">
            <span class="mh" style="color:${mcolor(c.key)}">${micon(c.key)}${esc(c.label)}</span>
            <span><span class="mv num">${c.value == null ? "–" : fmt(c.value, c.key === "sleep" || c.key === "run_km" ? 1 : 0)}<small>${esc(c.unit)}</small></span>
            <span class="ms" style="display:block">${c.value == null ? "手錶沒有這項資料" : esc(c.sub || "")}</span></span>
            ${c.spark ? sparkline(c.spark, mcolor(c.key)) : ""}
          </button>`).join("")}
      </div>
      ${missing.length ? `<div class="m-missing">${ico("watch")}<span><b>手錶還沒量到：</b>${missing.map((c) => `<a href="#/metric/${c.key}">${esc(c.label)}</a>`).join("、")}
        <small>戴著手錶睡覺、或在手錶上打開這些功能後，就會自動出現。</small></span></div>` : ""}`;
  bindCommon();
  bindProgress();
  document.getElementById("mode").onclick = () => { localStorage.setItem("ic8_cards", listMode ? "grid" : "list"); viewMetrics(); };
  document.getElementById("edit").onclick = () => editDashboard(d);
}

function editDashboard(d) {
  let order = [...d.dashboard, ...Object.keys(d.card_options).filter((k) => !d.dashboard.includes(k))];
  let on = new Set(d.dashboard);
  const draw = (box) => {
    box.querySelector("ul").innerHTML = order.map((k, i) => `<li>
      <label><input type="checkbox" data-k="${k}" ${on.has(k) ? "checked" : ""}><span style="color:${mcolor(k)}">${micon(k)}</span>${esc(d.card_options[k])}</label>
      <button class="icon-btn" data-up="${i}" aria-label="往上移">${ico("up")}</button>
      <button class="icon-btn" data-down="${i}" aria-label="往下移">${ico("down")}</button><span></span></li>`).join("");
    box.querySelectorAll("[data-k]").forEach((c) => (c.onchange = () => (c.checked ? on.add(c.dataset.k) : on.delete(c.dataset.k))));
    box.querySelectorAll("[data-up]").forEach((b) => (b.onclick = () => { const i = +b.dataset.up; if (i > 0) { [order[i - 1], order[i]] = [order[i], order[i - 1]]; draw(box); } }));
    box.querySelectorAll("[data-down]").forEach((b) => (b.onclick = () => { const i = +b.dataset.down; if (i < order.length - 1) { [order[i + 1], order[i]] = [order[i], order[i + 1]]; draw(box); } }));
  };
  sheet(`<h2>編輯指標</h2><p class="muted">勾選要顯示的卡片，用箭頭調整順序。</p><ul class="edit-list" style="margin-top:8px"></ul>
    <div class="btn-row"><button class="btn" id="save">儲存</button><button class="btn outline" id="reset">恢復預設</button></div>`, (box, close) => {
    draw(box);
    const save = box.querySelector("#save");
    save.onclick = () => act(save, async () => {
      await api("/api/prefs", { method: "PUT", body: { dashboard: order.filter((k) => on.has(k)) } });
      close(); toast("已更新指標"); viewMetrics();
    });
    const rs = box.querySelector("#reset");
    rs.onclick = () => act(rs, async () => {
      await api("/api/prefs", { method: "PUT", body: { dashboard: S.meta.default_cards } });
      close(); viewMetrics();
    });
  });
}

// ───────────────────── 指標趨勢 ─────────────────────
async function viewMetric(key) {
  const rng = sessionStorage.getItem("ic8_rng") || "W";
  const showTrend = localStorage.getItem("ic8_trend") === "1";
  const m = await api(`/api/metric/${key}?range=${rng}`);
  const color = mcolor(key);
  const chart = m.chart === "bar"
    ? barChart(m.points, { color, avg: m.avg_label === "每週平均" ? null : m.avg, goal: rng === "W" || rng === "M" ? m.goal : null, trend: showTrend })
    : lineChart(m.points, { color, avg: m.avg, trend: showTrend });
  const diff = m.avg != null && m.prev_avg ? m.avg - m.prev_avg : null;
  const dec = m.unit === "km" || m.unit === "小時" ? 1 : 0;
  $app.innerHTML = `
    ${appbar(m.label, { back: true })}
    <div class="seg" role="group" aria-label="時間範圍">
      ${[["W", "週"], ["M", "月"], ["6M", "6 個月"], ["Y", "年"]].map(([k, t]) => `<button data-r="${k}" aria-pressed="${rng === k}">${t}</button>`).join("")}
    </div>
    <div class="big-num"><p class="k">${esc(m.avg_label)}</p>
      <p class="v num">${fmt(m.avg, dec)}<small>${esc(m.unit)}</small></p>
      <p class="p">${m.period.replaceAll("-", "/")}</p></div>
    <div class="chart-card">${chart}</div>
    ${m.avg == null ? `<div class="note-card" style="margin-top:12px">${ico("watch")}<span>這段期間手錶沒有傳回${esc(m.label)}。${{ hrv: "HRV 需要戴著手錶睡覺，新手錶要連續戴約 3 週才會開始有數字。", sleep: "睡眠需要戴著手錶睡覺。", sleep_score: "睡眠分數需要戴著手錶睡覺。", body_battery: "Body Battery 需要全天配戴。", stress: "壓力需要全天配戴。" }[key] || "到「夥伴 → 手錶與資料來源」按「開始檢查」，可以看是手錶沒量到還是抓取失敗。"}</span></div>` : ""}
    <label class="toggle-row"><span>顯示趨勢線</span><input type="checkbox" id="tr" ${showTrend ? "checked" : ""} style="width:20px;height:20px;accent-color:var(--primary)"></label>
    <div class="tiles" style="margin-top:12px">
      ${m.total != null ? `<div class="tile"><p class="k">總計</p><p class="v num">${fmt(m.total, dec)}</p></div>` : ""}
      <div class="tile"><p class="k">平均</p><p class="v num">${fmt(m.avg, dec)}</p></div>
      <div class="tile"><p class="k">最低</p><p class="v num">${fmt(m.min, dec)}</p></div>
      <div class="tile"><p class="k">最高</p><p class="v num">${fmt(m.max, dec)}</p></div>
    </div>
    ${diff != null ? `<div class="note-card" style="margin-top:12px">${ico("trend")}<span>${m.avg_label}比前一段時間${diff >= 0 ? "高" : "低"} ${fmt(Math.abs(diff), dec)} ${esc(m.unit)}（之前 ${fmt(m.prev_avg, dec)}）。</span></div>` : ""}
    <section class="section"><h2>關於${esc(m.label)}</h2><p style="color:var(--ink-2);margin-top:6px">${esc(m.about)}</p></section>`;
  bindCommon();
  document.querySelectorAll("[data-r]").forEach((b) => (b.onclick = () => { sessionStorage.setItem("ic8_rng", b.dataset.r); viewMetric(key); }));
  document.getElementById("tr").onchange = (e) => { localStorage.setItem("ic8_trend", e.target.checked ? "1" : "0"); viewMetric(key); };
}

// 自己記一筆跑步（沒有手錶，或那天忘了戴）
function manualRunSheet(ds, onDone) {
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  sheet(`<h2>記一筆跑步</h2>
    <form class="form" id="mr" style="margin-top:8px">
      <label><span>日期</span><input type="date" name="date" value="${ds || today}" max="${today}" required></label>
      <div class="mr-row">
        <label><span>距離（公里）</span><input type="number" name="km" inputmode="decimal" step="0.01" min="0.1" max="100" required placeholder="例如 5"></label>
        <label><span>時間（分鐘）</span><input type="number" name="minutes" inputmode="decimal" step="0.1" min="1" max="1000" required placeholder="例如 32"></label>
      </div>
      <p class="muted" id="mrpace">輸入距離和時間會算出配速</p>
      <p style="margin-top:10px;font-weight:700">跑起來感覺</p>
      <div class="sore" role="group" aria-label="跑起來感覺">${[[1, "輕鬆"], [2, "剛好"], [3, "很硬"], [4, "快撐不住"]].map(([k, t]) =>
        `<button type="button" data-rpe="${k}" aria-pressed="false">${t}</button>`).join("")}</div>
      <p class="muted" style="margin-top:8px">手機的跑步 App（Strava 等）有紀錄的話，也可以到「手錶與資料來源」匯入檔案。</p>
      <p class="err" id="mrerr" hidden></p>
      <button class="btn block" type="submit" style="margin-top:12px">${ico("check")}記下來</button>
    </form>`,
  (box, close) => {
    const f = box.querySelector("#mr");
    let rpe = null;
    const pace = () => {
      const km = +f.km.value, m = +f.minutes.value;
      box.querySelector("#mrpace").textContent = km > 0 && m > 0
        ? `配速 ${Math.floor((m * 60) / km / 60)}′${String(Math.round((m * 60) / km % 60)).padStart(2, "0")}″／公里` : "輸入距離和時間會算出配速";
    };
    f.km.oninput = f.minutes.oninput = pace;
    box.querySelectorAll("[data-rpe]").forEach((b) => (b.onclick = () => {
      rpe = +b.dataset.rpe;
      box.querySelectorAll("[data-rpe]").forEach((x) => x.setAttribute("aria-pressed", x === b));
    }));
    f.onsubmit = async (e) => {
      e.preventDefault();
      try {
        await busy(e.submitter, () => api("/api/manual/run", { method: "POST", body: { date: f.date.value, km: +f.km.value, minutes: +f.minutes.value, rpe } }));
        close(); toast("記好了！課表會照這次調整"); onDone?.();
      } catch (x) { const er = box.querySelector("#mrerr"); er.textContent = x.message; er.hidden = false; }
    };
  });
}

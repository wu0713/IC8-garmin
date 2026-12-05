"""資料庫每日自動備份。

每天凌晨在 BACKUP_DIR（預設 data/backups）存一份 ic8-YYYY-MM-DD.sqlite3，只留最近 BACKUP_KEEP 份（預設 14）。
用 SQLite 內建的線上備份：伺服器照常運作，不用停機，也不會備到寫一半的資料。
伺服器啟動時如果今天還沒備份，也會馬上補一份。

還原：關掉伺服器 → 把想要的那份複製成 data/ic8.sqlite3（覆蓋前先把舊的改名留著）→ 再啟動。
加密金鑰 data/secret.key 不會被備份進去；只要它還在，還原後 Garmin 連結照常可用。
"""
from __future__ import annotations

import logging
import os
import sqlite3
from datetime import date
from pathlib import Path

from .config import DATA_DIR, DB_PATH

log = logging.getLogger("ic8.backup")

BACKUP_DIR = Path(os.getenv("BACKUP_DIR") or DATA_DIR / "backups")
BACKUP_KEEP = max(1, int(os.getenv("BACKUP_KEEP", "14")))
BACKUP_HOUR = int(os.getenv("BACKUP_HOUR", "3"))
PREFIX = "ic8-"


def _path(day: date) -> Path:
    return BACKUP_DIR / f"{PREFIX}{day.isoformat()}.sqlite3"


def list_backups() -> list[Path]:
    if not BACKUP_DIR.exists():
        return []
    return sorted(BACKUP_DIR.glob(f"{PREFIX}????-??-??.sqlite3"))


def backup_now(day: date | None = None) -> Path:
    """備份一份（同一天重做會覆蓋），檢查完整後再換上正式檔名，最後清掉太舊的。"""
    from .garmin_client import today_local
    day = day or today_local()
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    dest, tmp = _path(day), _path(day).with_suffix(".tmp")
    tmp.unlink(missing_ok=True)
    src = sqlite3.connect(f"file:{DB_PATH}?mode=ro", uri=True, timeout=30)
    out = sqlite3.connect(tmp)
    try:
        src.backup(out)
        ok = out.execute("PRAGMA quick_check").fetchone()[0]
        if ok != "ok":
            raise RuntimeError(f"備份檔檢查沒過：{ok}")
    finally:
        out.close()
        src.close()
    os.replace(tmp, dest)
    for old in list_backups()[:-BACKUP_KEEP]:
        old.unlink(missing_ok=True)
    log.info("資料庫已備份：%s（%.1f MB）", dest.name, dest.stat().st_size / 1e6)
    return dest


def daily():
    """排程用：失敗只記錄，不影響伺服器。"""
    try:
        backup_now()
    except Exception:
        log.exception("資料庫備份失敗")


def ensure_today():
    """啟動時：今天還沒備份就補一份。"""
    from .garmin_client import today_local
    if not _path(today_local()).exists():
        daily()

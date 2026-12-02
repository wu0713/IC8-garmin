"""資料庫每日備份：備份檔能打開、內容一致、只留最近幾份、同一天重做會覆蓋。"""
import os
import sqlite3
import tempfile
from datetime import date, timedelta

os.environ.setdefault("DATA_DIR", tempfile.mkdtemp())
os.environ["SYNC_HOURS"] = ""
os.environ["POLL_MINUTES"] = "0"

from app import auth, backup, db  # noqa: E402


def test_backup_copies_data_and_keeps_latest(monkeypatch, tmp_path):
    db.conn()
    auth.create_user("backup_user", "secret12")
    monkeypatch.setattr(backup, "BACKUP_DIR", tmp_path)
    monkeypatch.setattr(backup, "BACKUP_KEEP", 3)
    d0 = date(2026, 12, 1)
    for i in range(5):
        p = backup.backup_now(d0 + timedelta(days=i))
    names = [p.name for p in backup.list_backups()]
    assert names == ["ic8-2026-12-03.sqlite3", "ic8-2026-12-04.sqlite3", "ic8-2026-12-05.sqlite3"]
    assert not list(tmp_path.glob("*.tmp"))
    c = sqlite3.connect(p)
    assert c.execute("SELECT COUNT(*) FROM users WHERE username='backup_user'").fetchone()[0] == 1
    c.close()
    backup.backup_now(d0 + timedelta(days=4))                 # 同一天重做：覆蓋，不會多一份
    assert len(backup.list_backups()) == 3


def test_ensure_today_only_once(monkeypatch, tmp_path):
    db.conn()
    monkeypatch.setattr(backup, "BACKUP_DIR", tmp_path)
    calls = []
    real = backup.backup_now
    monkeypatch.setattr(backup, "backup_now", lambda day=None: calls.append(1) or real(day))
    backup.ensure_today(); backup.ensure_today()
    assert len(calls) == 1 and len(backup.list_backups()) == 1


def test_backup_failure_does_not_raise(monkeypatch):
    monkeypatch.setattr(backup, "backup_now", lambda day=None: (_ for _ in ()).throw(OSError("disk full")))
    backup.daily()          # 只記錄，不會讓排程或伺服器掛掉

"""夥伴週記：只回顧完整的週、夥伴孵化前的週不算、等級和評語正確。"""
import os
import tempfile

os.environ.setdefault("DATA_DIR", tempfile.mkdtemp())
os.environ["SYNC_HOURS"] = ""
os.environ["POLL_MINUTES"] = "0"

from datetime import date, timedelta  # noqa: E402

from app import auth, db, diary  # noqa: E402


def _user(name, chosen):
    uid = auth.create_user(name, "secret12")
    with db.tx() as c:
        c.execute("UPDATE users SET provider='garmin' WHERE id=?", (uid,))
        c.execute("INSERT INTO character(user_id, species, chosen_at) VALUES(?,?,?)", (uid, "fox_spirit", chosen))
    return uid


def _run(uid, d, km, i):
    with db.tx() as c:
        c.execute("INSERT INTO activities(user_id,activity_id,date,start_local,type,name,distance_m,duration_s) VALUES(?,?,?,?,?,?,?,?)",
                  (uid, f"d{i}", d, d + " 07:00:00", "running", "跑步", km * 1000, km * 360))


def test_diary_weeks_and_grades():
    db.conn()
    T = date(2026, 12, 3)                     # 週四
    mon = T - timedelta(days=T.weekday())     # 本週一 11/30
    uid = _user("diary1", "2026-11-01 00:00:00")
    last = mon - timedelta(days=7)            # 上週一 11/23
    for i, off in enumerate((0, 2, 4)):        # 上週跑 3 次 → great
        _run(uid, (last + timedelta(days=off)).isoformat(), 6, i)
    _run(uid, (mon - timedelta(days=12)).isoformat(), 4, 9)     # 上上週 1 次 → ok
    _run(uid, mon.isoformat(), 10, 10)                           # 本週的不算（週還沒結束）
    r = diary.weeks(uid, today=T)
    assert r["species"] == "fox_spirit"
    w = r["weeks"]
    assert [x["start"] for x in w] == ["2026-11-23", "2026-11-16", "2026-11-09", "2026-11-02"]
    assert w[0]["runs"] == 3 and w[0]["km"] == 18.0 and w[0]["grade"] == "great"
    assert w[1]["runs"] == 1 and w[1]["grade"] == "ok"
    assert w[2]["grade"] == "rest"


def test_diary_skips_weeks_before_hatch_and_no_partner():
    db.conn()
    T = date(2026, 12, 3)
    uid = _user("diary2", "2026-11-20 00:00:00")
    assert [x["start"] for x in diary.weeks(uid, today=T)["weeks"]] == ["2026-11-23", "2026-11-16"]
    nobody = auth.create_user("diary3", "secret12")
    assert diary.weeks(nobody, today=T) == {"weeks": [], "species": None}

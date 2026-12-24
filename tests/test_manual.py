"""沒有手錶：只練肌力、或用問卷排跑步課表並自己記一筆。"""
import os
import tempfile
from datetime import date, timedelta

os.environ.setdefault("DATA_DIR", tempfile.mkdtemp())
os.environ["SYNC_HOURS"] = ""
os.environ["POLL_MINUTES"] = "0"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import db, strength, sync  # noqa: E402
from app.garmin_client import today_local  # noqa: E402


@pytest.fixture(scope="module")
def ctx():
    from app.main import app

    with TestClient(app) as c:
        r = c.post("/api/register", json={"username": "nowatch", "password": "secret12", "invite": os.environ.get("INVITE_CODE")})
        h = {"Authorization": f"Bearer {r.json()['token']}"}
        uid = db.q1("SELECT id FROM users WHERE username=?", ("nowatch",))["id"]
        yield c, h, uid


def test_strength_only_mode(ctx):
    c, h, uid = ctx
    assert c.get("/api/dashboard", headers=h).json().get("needs_link")       # 還沒選：要先連結
    r = c.post("/api/manual/link", headers=h, json={"mode": "strength"}).json()
    assert r["provider"] == "manual" and r["strength_only"]
    assert c.get("/api/me", headers=h).json()["provider"] == "manual"
    d = c.get("/api/dashboard", headers=h).json()
    assert not d.get("needs_link")
    w = c.get("/api/week", headers=h).json()
    runs = [x for x in w["days"] if (x.get("plan") or {}).get("kind") not in (None, "rest", "done")]
    assert not runs                                                          # 只練肌力：不排跑步
    st = [x["date"] for x in w["days"] if x.get("strength")]
    assert st and all(date.fromisoformat(s).weekday() in (0, 2, 4) for s in st)
    # 改成週二、四、六
    c.put("/api/prefs", headers=h, json={"strength_days": [1, 3, 5]})
    w = c.get("/api/week", headers=h).json()
    st = [x["date"] for x in w["days"] if x.get("strength") and not x["strength"].get("done")]
    assert all(date.fromisoformat(s).weekday() in (1, 3, 5) for s in st)
    assert sync.sync_user(uid)["synced"]["manual"]                           # 同步不會去找 Garmin


def test_run_mode_and_manual_log(ctx):
    c, h, uid = ctx
    c.post("/api/manual/link", headers=h, json={"mode": "run"})
    assert db.get_prefs(uid)["strength_only"] is False
    w = c.get("/api/week", headers=h).json()
    assert any((x.get("plan") or {}).get("kind") not in (None, "rest", "done") for x in w["days"])   # 有排跑步
    t = today_local()
    r = c.post("/api/manual/run", headers=h, json={"date": t.isoformat(), "km": 5, "minutes": 32.5, "rpe": 2}).json()
    assert r["ok"] and r["pace"] == 390 and r["activity_id"].startswith("manual-")
    a = db.q1("SELECT * FROM activities WHERE user_id=? AND activity_id=?", (uid, r["activity_id"]))
    assert a["distance_m"] == 5000 and a["type"] == "running"
    assert db.q1("SELECT rpe FROM checkins WHERE user_id=? AND date=?", (uid, t.isoformat()))["rpe"] == 2
    acts = c.get("/api/activities", headers=h).json()
    assert any(x.get("activity_id") == r["activity_id"] or x.get("id") == r["activity_id"] for x in acts.get("activities", acts if isinstance(acts, list) else []))
    # 不合理的輸入
    assert c.post("/api/manual/run", headers=h, json={"date": (t + timedelta(days=1)).isoformat(), "km": 5, "minutes": 30}).status_code == 400
    assert c.post("/api/manual/run", headers=h, json={"date": t.isoformat(), "km": 0, "minutes": 30}).status_code == 422
    assert c.request("DELETE", "/api/manual/run/garmin-123", headers=h).status_code == 400
    assert c.request("DELETE", f"/api/manual/run/{r['activity_id']}", headers=h).json()["ok"]
    assert not db.q1("SELECT 1 AS x FROM activities WHERE user_id=? AND activity_id=?", (uid, r["activity_id"]))


def test_manual_data_kept_when_linking_apple(ctx):
    c, h, uid = ctx
    c.post("/api/manual/run", headers=h, json={"date": today_local().isoformat(), "km": 3, "minutes": 20})
    c.post("/api/apple/link", headers=h)
    assert db.q1("SELECT COUNT(*) n FROM activities WHERE user_id=?", (uid,))["n"] >= 1      # 自己記的紀錄留著

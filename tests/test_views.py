"""新版 UI 用到的 API：摘要、指標趨勢、活動詳情、本週課表調整、健康參考範圍、資料庫遷移。"""
import os
import sqlite3
import tempfile

os.environ.setdefault("DATA_DIR", tempfile.mkdtemp())
os.environ["SYNC_HOURS"] = ""
os.environ["POLL_MINUTES"] = "0"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.garmin_client import parse_series  # noqa: E402


@pytest.fixture(scope="module")
def ctx():
    from app.main import app

    with TestClient(app) as c:
        r = c.post("/api/register", json={"username": "views", "password": "secret12", "invite": os.environ.get("INVITE_CODE")})
        h = {"Authorization": f"Bearer {r.json()['token']}"}
        c.post("/api/garmin/demo", headers=h)
        c.post("/api/sync", headers=h)
        yield c, h


def test_summary(ctx):
    c, h = ctx
    s = c.get("/api/summary", headers=h).json()
    assert s["device"]["brand"] == "Garmin"
    assert [r["key"] for r in s["rings"]] == ["run", "kcal", "steps"]
    keys = [x["key"] for x in s["cards"]]
    assert keys[:2] == ["readiness", "steps"] and "partner" in keys


def test_dashboard_is_customisable(ctx):
    c, h = ctx
    c.put("/api/prefs", headers=h, json={"dashboard": ["hrv", "nope", "steps"]})
    assert [x["key"] for x in c.get("/api/summary", headers=h).json()["cards"]] == ["hrv", "steps"]
    c.put("/api/prefs", headers=h, json={"dashboard": None})


@pytest.mark.parametrize("key,rng,n", [("steps", "W", 7), ("rhr", "M", 30), ("run_km", "6M", 26), ("sleep", "Y", 12)])
def test_metric_ranges(ctx, key, rng, n):
    c, h = ctx
    m = c.get(f"/api/metric/{key}?range={rng}", headers=h).json()
    assert n <= len(m["points"]) <= n + 1
    assert m["avg"] is not None and m["min"] <= m["max"]


def test_metric_errors(ctx):
    c, h = ctx
    assert c.get("/api/metric/nope", headers=h).status_code == 404
    assert c.get("/api/metric/steps?range=X", headers=h).status_code == 400


def test_activity_overview_and_detail(ctx):
    c, h = ctx
    a = c.get("/api/activities", headers=h).json()
    assert len(a["weeks"]) == 13 and a["activities"]
    first = a["activities"][0]
    d = c.get(f"/api/activities/{first['id']}", headers=h).json()
    assert d["points"] and len(d["zones"]) == 5 and d["splits"]
    assert sum(z["minutes"] for z in d["zones"]) == pytest.approx(d["minutes"], abs=2)
    older = c.get(f"/api/activities?before={a['activities'][-1]['date']}", headers=h).json()["activities"]
    assert all(x["date"] < a["activities"][-1]["date"] for x in older)


def test_parse_garmin_series():
    raw = {"metricDescriptors": [{"key": "sumDuration", "metricsIndex": 0}, {"key": "directHeartRate", "metricsIndex": 1},
                                 {"key": "directSpeed", "metricsIndex": 2}],
           "activityDetailMetrics": [{"metrics": [0, 120, 2.8]}, {"metrics": [10, 130, 3.0]}, {"metrics": [20, None, 0.1]}]}
    pts = parse_series(raw)["points"]
    assert pts[1] == {"t": 10, "hr": 130, "pace": 333, "ele": None, "cad": None}
    assert pts[2]["pace"] is None  # 停下來時不算配速


def test_week_override_and_swap(ctx):
    c, h = ctx
    w = c.get("/api/week", headers=h).json()
    assert len(w["days"]) == 7 and w["tips"]
    editable = [d["date"] for d in w["days"] if d["editable"]]
    if len(editable) < 2:
        pytest.skip("本週剩不到兩天可調整")
    a, b = editable[-2], editable[-1]
    w = c.put("/api/override", headers=h, json={"date": a, "kind": "hills", "km": 8}).json()
    day = next(d for d in w["days"] if d["date"] == a)
    assert day["plan"]["title"] == "坡道間歇" and day["plan"]["override"]
    assert abs(day["plan"]["distance_km"] - 8) <= 1.5
    before = {d["date"]: (d["plan"] or {}).get("title") for d in w["days"]}
    w = c.post("/api/swap", headers=h, json={"a": a, "b": b}).json()
    after = {d["date"]: (d["plan"] or {}).get("title") for d in w["days"]}
    assert after[a] == before[b] or (before[b] == "休息日" and after[a] == "休息日")
    assert after[b] == before[a]
    w = c.put("/api/override", headers=h, json={"date": a, "kind": "rest"}).json()
    assert next(d for d in w["days"] if d["date"] == a)["plan"]["kind"] == "rest"
    c.delete(f"/api/override?date={a}", headers=h)
    c.delete(f"/api/override?date={b}", headers=h)
    assert c.put("/api/override", headers=h, json={"date": "2020-01-01", "kind": "easy"}).status_code == 400
    assert c.put("/api/override", headers=h, json={"date": a, "kind": "swimming"}).status_code == 400


def test_health_ranges(ctx):
    c, h = ctx
    r = c.get("/api/health", headers=h).json()
    assert [z["key"] for z in r["zones"]][:5] == ["E", "M", "T", "I", "R"]
    caps = {z["key"]: z["hr_cap"] for z in r["zones"]}
    assert caps["E"] == round(r["max_hr"] * 0.74) and caps["T"] == round(r["max_hr"] * 0.88) and caps["R"] is None
    assert "Z2" in r["garmin_note"]


def test_old_database_is_migrated(tmp_path):
    from app import db

    path = tmp_path / "old.sqlite3"
    con = sqlite3.connect(path)
    con.execute("CREATE TABLE daily (user_id INTEGER, date TEXT, rhr REAL, PRIMARY KEY(user_id, date))")
    con.execute("CREATE TABLE activities (user_id INTEGER, activity_id TEXT, date TEXT, PRIMARY KEY(user_id, activity_id))")
    con.commit()
    db._migrate(con)
    cols = {r[1] for r in con.execute("PRAGMA table_info(daily)")}
    assert {"steps", "active_kcal", "intensity_min"} <= cols
    assert "calories" in {r[1] for r in con.execute("PRAGMA table_info(activities)")}


# ── 月課表、比賽、自己排課、訓練報告 ──

def test_month_has_projected_plan_and_far_override(ctx):
    from datetime import date, timedelta
    c, h = ctx
    nxt = (date.today().replace(day=1) + timedelta(days=32)).replace(day=1)
    m = c.get(f"/api/month?ym={nxt.isoformat()[:7]}", headers=h).json()
    proj = [d for d in m["days"] if d["plan"] and d["plan"].get("projected")]
    assert len(proj) >= 20 and m["planned_runs"] >= 8
    target = (date.today() + timedelta(days=20)).isoformat()
    assert c.put("/api/override", headers=h, json={"date": target, "kind": "hills", "km": 9}).status_code == 200
    mm = c.get(f"/api/month?ym={target[:7]}", headers=h).json()
    day = next(d for d in mm["days"] if d["date"] == target)
    assert day["plan"]["title"] == "坡道間歇" and day["plan"]["override"]
    c.delete(f"/api/override?date={target}", headers=h)
    far = (date.today() + timedelta(days=90)).isoformat()
    assert c.put("/api/override", headers=h, json={"date": far, "kind": "easy"}).status_code == 400


def test_events_soften_days_around(ctx):
    from datetime import date, timedelta
    c, h = ctx
    race = date.today() + timedelta(days=4)
    r = c.put("/api/prefs", headers=h, json={"events": [{"type": "race_b", "name": "測試 10K", "date": race.isoformat(), "distance_km": 10}]})
    assert r.status_code == 200
    days = {d["date"]: d for d in c.get("/api/dashboard", headers=h).json()["plan"]["days"]}
    assert days[race.isoformat()]["kind"] == "race"
    for g in (1, 2, 3):
        d = days.get((race - timedelta(days=g)).isoformat())
        if d:
            assert d["intensity"] in ("easy", "rest", "done")
    nxt = days.get((race + timedelta(days=1)).isoformat())
    if nxt:
        assert nxt["kind"] == "rest"
    c.put("/api/prefs", headers=h, json={"events": []})


def test_manual_mode_follows_template(ctx):
    c, h = ctx
    tpl = {"0": {"kind": "easy", "km": 6}, "2": {"kind": "intervals", "km": 9}, "5": {"kind": "long", "km": 14}}
    r = c.put("/api/prefs", headers=h, json={"plan_mode": "manual", "template": {**tpl, "9": {"kind": "easy"}, "3": {"kind": "swim"}}})
    assert r.status_code == 200 and set(r.json()["template"]) == {"0", "2", "5"}
    from datetime import date
    w = c.get("/api/week", headers=h).json()
    today = date.today().isoformat()
    for d in w["days"]:
        if d["date"] <= today or not d["plan"]:
            continue
        wd = str(date.fromisoformat(d["date"]).weekday())
        assert d["plan"]["kind"] == (tpl[wd]["kind"] if wd in tpl else "rest")
        if wd in tpl:
            assert abs(d["plan"]["distance_km"] - tpl[wd]["km"]) <= 1.5
    c.put("/api/prefs", headers=h, json={"plan_mode": "auto"})


def test_bad_race_date_rejected(ctx):
    c, h = ctx
    assert c.put("/api/prefs", headers=h, json={"events": [{"type": "race_b", "name": "x", "date": "下週"}]}).status_code == 400
    assert c.put("/api/prefs", headers=h, json={"events": [{"type": "race_a", "date": "2027-01-01"}]}).status_code == 400


def test_run_report_flags_problems():
    from app.views import run_report
    a = {"duration_s": 3000, "distance_m": 8000, "avg_cadence": 156}
    plan = {"kind": "easy", "title": "輕鬆跑", "minutes": 40, "intensity": "easy"}
    # 越跑越慢、心率越來越高、全程偏高心率
    pts = [{"t": t, "hr": 160 + t // 150, "pace": 340 + t // 25} for t in range(0, 3000, 10)]
    splits = [{"km": i + 1, "pace": f"{5 + (i * 12 + 30) // 60}:{(i * 12 + 30) % 60:02d}", "hr": 165} for i in range(8)]
    r = run_report(a, pts, splits, [], plan, "hard", 190)
    v = {i["key"]: i["verdict"] for i in r["items"]}
    assert v["intensity"] == "bad" and v["fade"] == "bad" and v["cadence"] == "bad" and v["drift"] in ("ok", "bad")
    assert r["score"] < 65 and len(r["improve"]) >= 3
    good_pts = [{"t": t, "hr": 138, "pace": 380} for t in range(0, 2400, 10)]
    good = run_report({"duration_s": 2400, "distance_m": 6300, "avg_cadence": 172}, good_pts,
                      [{"km": i + 1, "pace": "6:20", "hr": 138} for i in range(6)], [], plan, "easy", 190)
    assert good["score"] == 100 and not good["improve"]


def test_activity_detail_has_report_and_original_plan_kept(ctx):
    c, h = ctx
    a = [x for x in c.get("/api/activities", headers=h).json()["activities"] if not x.get("cross")][3]
    d = c.get(f"/api/activities/{a['id']}", headers=h).json()
    assert "fatigue" in d and "progress" in d
    assert d["report"]["items"] and d["plan"] and d["plan"]["kind"] != "done" and d["xp"] > 0
    assert len(c.get("/api/profile", headers=h).json()["dims"]) == 5


def test_switching_source_wipes_other_data_and_real_only_endpoints(ctx):
    from app import db, main
    c, h = ctx
    uid = db.q1("SELECT id FROM users WHERE username='views'")["id"]
    assert c.get("/api/garmin/diagnose", headers=h).status_code == 409      # 範例資料不能跑連線檢查
    assert c.post("/api/garmin/push-test", headers=h).status_code == 409
    assert db.q1("SELECT COUNT(*) n FROM activities WHERE user_id=?", (uid,))["n"] > 0
    main._linked(uid, "me@example.com", "{}")                               # 換成真的 Garmin → 範例資料清掉
    assert db.q1("SELECT COUNT(*) n FROM activities WHERE user_id=?", (uid,))["n"] == 0
    assert db.q1("SELECT COUNT(*) n FROM device WHERE user_id=?", (uid,))["n"] == 0


def test_device_picks_last_used_watch():
    from app.garmin_client import RealGarmin

    class Api:
        def get_devices(self):
            return [{"deviceId": 1, "productDisplayName": "Forerunner 165", "currentFirmwareVersion": "29.05"},
                    {"deviceId": 2, "productDisplayName": "Forerunner 265", "currentFirmwareVersion": "21.22"}]

        def get_device_last_used(self):
            return {"userDeviceId": 2, "lastUsedDeviceName": "Forerunner 265", "lastUsedDeviceUploadTime": 1794900000000}

    g = RealGarmin.__new__(RealGarmin)
    g.api = Api()
    d = g.fetch_device()
    assert d["name"] == "Forerunner 265" and d["firmware"] == "21.22" and d["count"] == 2


def _novice(name, T):
    from datetime import timedelta
    from app import auth, db
    uid = auth.create_user(name, "secret12")
    with db.tx() as c:
        c.execute("UPDATE users SET provider='garmin' WHERE id=?", (uid,))
        for i, (d, dist, dur, hr) in enumerate([(2, 5024, 1519, 177), (4, 5380, 2333, 129), (6, 2460, 1767, 137)]):
            ds = (T - timedelta(days=d)).isoformat()
            c.execute("INSERT INTO activities(user_id,activity_id,date,start_local,type,name,distance_m,duration_s,avg_hr,max_hr) "
                      "VALUES(?,?,?,?,?,?,?,?,?,?)", (uid, f"n{i}", ds, ds + " 19:00:00", "running", "跑步", dist, dur, hr, 192))
    return uid


@pytest.mark.parametrize("weekday", range(7))
def test_novice_week_reaches_three_runs_any_weekday(weekday):
    """新手一週（週一到週日）跑滿 3 次：已經跑過的 + 這週剩下排的輕鬆跑。不管今天星期幾都成立。"""
    from datetime import date, timedelta
    from app import sync
    T = date(2026, 11, 30) + timedelta(days=weekday)      # 固定日期，週一到週日各測一次
    r = sync.compute(_novice(f"novice_wd{weekday}", T), today=T)
    assert r["novice"] is True
    assert {d["kind"] for d in r["plan"]["days"]} <= {"easy", "rest", "done", "recovery"}
    mon = T - timedelta(days=T.weekday())
    sun = (mon + timedelta(days=6)).isoformat()
    done = sum(1 for d in (2, 4, 6) if T - timedelta(days=d) >= mon)
    planned = sum(1 for d in r["plan"]["days"] if d["kind"] == "easy" and d["date"] <= sun)
    assert done + planned >= 3


def test_novice_gets_only_easy_runs_and_no_false_alarms():
    from datetime import date
    from app import sync, analysis
    uid = _novice("novice1", date.today())
    r = sync.compute(uid)
    assert r["novice"] is True
    kinds = {d["kind"] for d in r["plan"]["days"]}
    assert kinds <= {"easy", "rest", "done", "recovery"}
    assert any(d["kind"] == "easy" for d in r["plan"]["days"])
    assert all(f["name"] != "近期疲勞（TSB）" for f in r["readiness"]["factors"])
    a = analysis.analyze(uid)
    assert a["acwr"] is None and not any("加量太猛" in i["title"] for i in a["insights"])


def test_skip_is_not_made_up(ctx):
    """規格書：錯過單次課跳過，不補。"""
    from datetime import date
    c, h = ctx
    today = date.today().isoformat()
    w0 = c.get("/api/week", headers=h).json()
    before = [d["plan"]["kind"] for d in w0["days"] if d["date"] > today and d["plan"]]
    c.post("/api/checkin", headers=h, json={"skip": True})
    w = c.get("/api/week", headers=h).json()
    td = next(d for d in w["days"] if d["is_today"])
    assert td["plan"]["kind"] in ("rest", "done")
    after = [d["plan"]["kind"] for d in w["days"] if d["date"] > today and d["plan"]]
    assert after == before
    assert not any("挪到" in t["title"] for t in w["tips"])


def test_pain_three_days_pauses_and_resume(ctx):
    from datetime import date, timedelta
    from app import db
    c, h = ctx
    uid = db.q1("SELECT id FROM users WHERE username='views'")["id"]
    with db.tx() as x:
        for i in range(3):
            d = (date.today() - timedelta(days=i)).isoformat()
            x.execute("INSERT INTO checkins(user_id, date, pain) VALUES(?,?,?) ON CONFLICT(user_id, date) DO UPDATE SET pain=excluded.pain",
                      (uid, d, "knee"))
    w = c.get("/api/week", headers=h).json()
    assert any(s["rule"] == "pain" for s in w["stoploss"])
    assert all(d["plan"]["kind"] in ("rest", "done", "race", "event") for d in w["days"] if d["editable"] and d["plan"])
    assert any(t["do"] and t["do"]["type"] == "resume" for t in w["tips"])
    c.post("/api/plan/resume", headers=h)
    w = c.get("/api/week", headers=h).json()
    assert not w["stoploss"]


def test_season_api_and_decision(ctx):
    from datetime import date, timedelta
    c, h = ctx
    ev = (date.today() + timedelta(weeks=6)).isoformat()
    r = c.put("/api/prefs", headers=h, json={"goal": {"type": "race", "event_date": ev, "event_distance_km": 42.195,
                                                      "target_time": "3:30:00", "name": "全馬"},
                                             "max_minutes_weekday": 150, "max_long_minutes": 300})
    assert r.status_code == 200
    s = c.get("/api/season", headers=h).json()
    assert s["feasibility"]["verdict"] == "infeasible" and s["provisional"] and not s["hold"]
    assert s["feasibility"]["achievable"] and s["feasibility"]["suggested_date"] > ev
    # 還沒選：先照做得到的成績排正常課表，不是整季只排輕鬆跑
    assert not any(w["phase"] == "hold" for w in s["weeks"]) and s["provisional_time"]
    m = c.get("/api/month?ym=" + date.today().strftime("%Y-%m"), headers=h).json()
    assert any("先照做得到的成績" in n for n in m["notices"])
    s2 = c.post("/api/plan/decision", headers=h, json={"choice": "accept_risk"}).json()
    assert not s2["provisional"] and s2["decision"] == "accept_risk"
    s3 = c.post("/api/plan/decision", headers=h, json={"choice": "postpone"}).json()
    assert s3["goal"]["race_date"] == s["feasibility"]["suggested_date"]
    c.put("/api/prefs", headers=h, json={"goal": {"type": "fun", "event_date": None, "target_time": ""},
                                         "max_minutes_weekday": 70, "max_long_minutes": 150})


def test_treadmill_cadence_not_judged():
    from app.views import run_report
    r = run_report({"duration_s": 1767, "distance_m": 2460, "avg_cadence": 108, "type": "treadmill_running"}, [], [], [], None, "easy", 190)
    assert r["score"] is None and not r["items"]


def test_progress_can_switch_distance():
    from fastapi.testclient import TestClient
    from app.main import app
    with TestClient(app) as c:
        r = c.post("/api/register", json={"username": "pgdist", "password": "secret12", "invite": os.environ.get("INVITE_CODE")})
        h = {"Authorization": f"Bearer {r.json()['token']}"}
        c.post("/api/garmin/demo", headers=h)
        c.post("/api/sync", headers=h)
        base = c.get("/api/progress", headers=h).json()
        secs = {}
        for k in ("5k", "10k", "half", "full"):
            p = c.get(f"/api/progress?dist={k}", headers=h).json()
            assert p["dist"] == k and p["goal_dist"] == base["goal_dist"]
            assert (p["target_s"] is not None) <= p["is_goal"]          # 目標時間只出現在目標距離
            secs[k] = p["points"][-1]["seconds"]
        assert secs["5k"] < secs["10k"] < secs["half"] < secs["full"]
        assert c.get("/api/progress?dist=3k", headers=h).status_code == 400


def test_onboarding_steps_then_hidden():
    from fastapi.testclient import TestClient
    from app.main import app
    with TestClient(app) as c:
        r = c.post("/api/register", json={"username": "newbie_ob", "password": "secret12", "invite": os.environ.get("INVITE_CODE")})
        h = {"Authorization": f"Bearer {r.json()['token']}"}
        ob = c.get("/api/me", headers=h).json()["onboarding"]
        assert ob == {"watch": False, "partner": False, "goal": False, "done": 0, "demo": False}
        c.post("/api/garmin/demo", headers=h)
        ob = c.get("/api/me", headers=h).json()["onboarding"]
        assert ob["watch"] is False and ob["demo"] is True          # 範例資料不算連好手錶
        c.put("/api/prefs", headers=h, json={"days": [1, 3, 5]})
        assert c.get("/api/me", headers=h).json()["onboarding"]["goal"] is True
        c.put("/api/prefs", headers=h, json={"onboard_hide": True})
        assert c.get("/api/me", headers=h).json()["onboarding"] is None   # 按了「先不用」就不再出現


def test_onboarding_not_shown_to_old_accounts():
    from fastapi.testclient import TestClient
    from app.main import app
    from app import db
    with TestClient(app) as c:
        r = c.post("/api/register", json={"username": "oldtimer_ob", "password": "secret12", "invite": os.environ.get("INVITE_CODE")})
        h = {"Authorization": f"Bearer {r.json()['token']}"}
        with db.tx() as x:
            x.execute("UPDATE users SET created_at='2026-01-01 00:00:00' WHERE username='oldtimer_ob'")
        assert c.get("/api/me", headers=h).json()["onboarding"] is None


def test_race_countdown():
    from datetime import date, timedelta
    from app import views
    from app.planner import default_prefs
    T = date(2026, 12, 3)
    p = default_prefs()
    assert views.race_countdown(p, T, {}) is None                    # 沒設目標賽：不顯示
    p["goal"].update(type="race", name="台北馬", event_date=(T + timedelta(days=5)).isoformat(), event_distance_km=21.0975)
    r = views.race_countdown(p, T, {"phase": "taper", "phase_label": "減量期", "week_in_phase": 1, "n_phase": 2})
    assert r["days"] == 5 and r["final"] is True and r["phase_label"] == "減量期"
    p["goal"]["event_date"] = (T - timedelta(days=1)).isoformat()
    assert views.race_countdown(p, T, {}) is None                    # 比賽過了：不顯示


def test_race_voice_lines_cover_all_partners():
    import json
    import pathlib
    v = json.loads((pathlib.Path(__file__).parent.parent / "web/characters/voices.json").read_text(encoding="utf-8"))
    for sp, d in v.items():
        assert d["mood"].get("race") and d["mood"].get("raceday"), sp
        assert all("{days}" in t or "{race}" in t or "#" in t for t in d["mood"]["race"]), sp


def test_season_rediagnoses_when_history_arrives_after_goal():
    """先設目標、後來才連手錶（或 Apple 資料晚到、匯入舊紀錄）：開季時沒資料，資料進來後要重新診斷，
    不能把每週跑 30 km 的人當新手從 8 km 排起。"""
    from datetime import timedelta
    from app import auth, db, sync, season
    from app.garmin_client import today_local
    uid = auth.create_user("late_history", "secret12")
    with db.tx() as c:
        c.execute("UPDATE users SET provider='garmin' WHERE id=?", (uid,))
    sync.replan(uid)                                   # 還沒有任何紀錄就先排了一次
    assert season.load_snap(uid)["diag"]["baseline_km"] == 0
    T = today_local()
    with db.tx() as c:                                 # 一年的紀錄進來：每週 3 次、各 10 km
        for w in range(1, 40):
            for k, off in enumerate((0, 2, 5)):
                ds = (T - timedelta(weeks=w, days=-off)).isoformat()
                c.execute("INSERT OR IGNORE INTO activities(user_id,activity_id,date,start_local,type,name,distance_m,duration_s,avg_hr,max_hr) "
                          "VALUES(?,?,?,?,?,?,?,?,?,?)", (uid, f"h{w}-{k}", ds, ds + " 06:30:00", "running", "跑步", 10000, 3600, 140, 160))
    sync.replan(uid)
    snap = season.load_snap(uid)
    assert snap["diag"]["baseline_km"] >= 25, snap["diag"]["baseline_km"]
    assert snap["level"] != "novice"


@pytest.mark.parametrize("weekday", [0, 3, 5])
def test_new_season_midweek_only_schedules_remaining_days(weekday):
    """星期四才開始用：週一到週三已經過去，課要排在今天以後，跑量也照剩下的日子縮。"""
    from datetime import date, timedelta
    from app import sync, db
    T = date(2026, 11, 30) + timedelta(days=weekday)
    uid = _regular_runner(f"midweek{weekday}", T)
    prefs = db.get_prefs(uid); prefs["days"] = [0, 1, 2, 3, 4, 5, 6]
    with db.tx() as c:
        import json as _j
        c.execute("INSERT OR REPLACE INTO prefs(user_id, data) VALUES(?,?)", (uid, _j.dumps(prefs)))
    sync.compute(uid, today=T)
    from app import season
    cx = season.Ctx(uid, T)
    assert cx.snap["created"] == T.isoformat()
    week0 = cx.schedule(cx.week_idx(T))["days"]                      # 這一整週（週一到週日）排的課
    runs = {d: w for d, w in week0.items() if w["kind"] not in ("rest", "strength")}
    assert runs, "這週剩下的日子要有課"
    assert all(d >= T.isoformat() for d in runs), sorted(runs)    # 已經過去的日子不能有課
    left = 7 - T.weekday()
    full = cx.week(cx.week_idx(T))["target_km"]
    assert sum(w["distance_km"] for w in runs.values()) <= full * (left / 7) * 1.6 + 6    # 不會把整週的量塞進剩下幾天


def _regular_runner(name, T):
    """每週 4 跑、各 8 km，紀錄 20 週"""
    from datetime import timedelta
    from app import auth, db
    uid = auth.create_user(name, "secret12")
    with db.tx() as c:
        c.execute("UPDATE users SET provider='garmin' WHERE id=?", (uid,))
        for w in range(1, 21):
            for k, off in enumerate((0, 2, 4, 6)):
                ds = (T - timedelta(days=T.weekday()) - timedelta(weeks=w) + timedelta(days=off)).isoformat()
                c.execute("INSERT OR IGNORE INTO activities(user_id,activity_id,date,start_local,type,name,distance_m,duration_s,avg_hr,max_hr) "
                          "VALUES(?,?,?,?,?,?,?,?,?,?)", (uid, f"r{w}-{k}", ds, ds + " 06:30:00", "running", "跑步", 8000, 2880, 140, 160))
    return uid


def test_leaderboard_cache_updates_and_includes_apple():
    from datetime import date
    from app import auth, db, game
    T = date.today().isoformat()
    a = auth.create_user("lb_apple", "secret12")
    with db.tx() as c:
        c.execute("UPDATE users SET provider='apple' WHERE id=?", (a,))
    rows = {r["user_id"]: r for r in game.leaderboard()}
    assert a in rows                                          # Apple Watch 的朋友也要上榜
    before = rows[a]["week_km"]
    calls = []
    orig = game.compute
    game.compute = lambda uid, *k, **kw: (calls.append(uid), orig(uid, *k, **kw))[1]
    try:
        game.leaderboard()
        assert a not in calls                                 # 資料沒變：不重算
        with db.tx() as c:
            c.execute("INSERT INTO activities(user_id,activity_id,date,start_local,type,name,distance_m,duration_s) VALUES(?,?,?,?,?,?,?,?)",
                      (a, "lb1", T, T + " 07:00:00", "running", "跑步", 5000, 1800))
        rows = {r["user_id"]: r for r in game.leaderboard()}
        assert a in calls and rows[a]["week_km"] >= before + 4.9   # 跑了一趟：馬上更新
    finally:
        game.compute = orig


def test_join_mid_week_counts_runs_before_joining(monkeypatch):
    """週六才加入、這週一到五已經跑超過目標：剩下的日子不再排跑步，也不會警告「跑得比計畫多」。"""
    from datetime import date, timedelta
    from app import auth, db, sync, views
    T = date(2026, 12, 5)                                   # 週六
    uid = auth.create_user("joiner_sat", "secret12")
    with db.tx() as c:
        c.execute("UPDATE users SET provider='garmin' WHERE id=?", (uid,))
        n = 0
        for wk in range(1, 13):                             # 過去 12 週，每週 3 次、共約 24 km
            for d, km in ((1, 7), (3, 7), (6, 10)):
                ds = (T - timedelta(days=T.weekday()) - timedelta(weeks=wk) + timedelta(days=d)).isoformat()
                c.execute("INSERT INTO activities(user_id,activity_id,date,start_local,type,name,distance_m,duration_s,avg_hr,max_hr) "
                          "VALUES(?,?,?,?,?,?,?,?,?,?)", (uid, f"h{n}", ds, ds + " 06:00:00", "running", "跑步", km * 1000, km * 360, 140, 180))
                n += 1
        for d, km in ((0, 12), (1, 9), (3, 10), (4, 8)):    # 這週一到五已經跑 39 km
            ds = (T - timedelta(days=T.weekday()) + timedelta(days=d)).isoformat()
            c.execute("INSERT INTO activities(user_id,activity_id,date,start_local,type,name,distance_m,duration_s,avg_hr,max_hr) "
                      "VALUES(?,?,?,?,?,?,?,?,?,?)", (uid, f"w{d}", ds, ds + " 06:00:00", "running", "跑步", km * 1000, km * 360, 140, 180))
    import sys
    for name, mod in list(sys.modules.items()):
        if name.startswith("app") and hasattr(mod, "today_local"):
            monkeypatch.setattr(mod, "today_local", lambda: T)
    sync.compute(uid, today=T)
    w = views.this_week(uid)
    runs = [x for x in w["days"] if x["date"] >= T.isoformat() and x["plan"] and x["plan"]["kind"] not in ("rest", "done", "strength")]
    assert not runs, runs
    assert w["pre_join_km"] == 39
    assert not any(t["title"] == "這週跑得比計畫多" for t in w["tips"])
    assert any(t["title"] == "這週的量已經跑夠了" for t in w["tips"])

"""休息日菜單：動作庫、自動組菜單、難度進步、痠痛隔天的動態恢復。"""
import json
import os
import tempfile
from collections import Counter
from datetime import timedelta

os.environ.setdefault("DATA_DIR", tempfile.mkdtemp())
os.environ["SYNC_HOURS"] = ""
os.environ["POLL_MINUTES"] = "0"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import db, exercises as X, strength  # noqa: E402
from app.garmin_client import today_local  # noqa: E402


@pytest.fixture(scope="module")
def ctx():
    from app.main import app

    with TestClient(app) as c:
        r = c.post("/api/register", json={"username": "stlib", "password": "secret12", "invite": os.environ.get("INVITE_CODE")})
        h = {"Authorization": f"Bearer {r.json()['token']}"}
        c.post("/api/garmin/demo", headers=h)
        c.post("/api/sync", headers=h)
        uid = db.q1("SELECT id FROM users WHERE username=?", ("stlib",))["id"]
        yield c, h, uid


def _clear(uid):
    with db.tx() as c:
        c.execute("DELETE FROM strength_menu WHERE user_id=?", (uid,))
        c.execute("DELETE FROM strength_log WHERE user_id=?", (uid,))


def test_library_is_consistent():
    ids = [e["id"] for e in X.EXERCISES]
    assert len(ids) == len(set(ids)) and len(ids) >= 50
    for e in X.EXERCISES:
        assert e["cat"] in X.CATS and e["cat"] in X.PHASE and 1 <= e["lv"] <= 3 and e["est"] > 0
        assert e["equip"] in ("", "band", "dumbbell")
        assert not (e["rec"] and (e["impact"] or e["ecc"])), e["id"]       # 恢復日動作不能有衝擊或重離心
    # 每個主題用到的類別，至少要有兩個動作家族（才換得了）
    for th in strength.THEMES.values():
        for cat in set(th["slots"]) - {"cardio"}:
            fams = {e["fam"] for e in X.EXERCISES if e["cat"] == cat and not e["equip"]}
            assert len(fams) >= 2, cat
    # 恢復日每個類別都有可以排的動作
    for cat in set(strength.THEMES["recovery"]["slots"]) - {"cardio"}:
        assert any(e["rec"] and e["cat"] == cat and not e["equip"] for e in X.EXERCISES), cat


def test_menu_fits_length_and_rules(ctx):
    _, _, uid = ctx
    ds = (today_local() + timedelta(days=30)).isoformat()
    for th in strength.THEMES:
        for m in strength.LENGTHS:
            menu = strength.build(uid, ds, th, m)
            est = sum(i["est"] for i in menu["items"])
            assert len(menu["items"]) >= 3, (th, m)
            assert m * 60 * 0.6 <= est <= m * 60 * 1.12 + 200, (th, m, est)
            fams = [i["fam"] for i in menu["items"]]
            assert len(fams) == len(set(fams))                          # 同一份菜單不重複家族
            phases = [X.PHASE[i["cat"]] for i in menu["items"]]
            assert phases == sorted(phases)                             # 熱身在前、伸展在後
            assert not any(i["equip"] for i in menu["items"])           # 沒設定器材就只排徒手
    rec = strength.build(uid, ds, "recovery", 15)
    assert rec["items"][0]["cat"] == "cardio"
    for i in rec["items"][1:]:
        e = X.BY_ID[i["id"]]
        assert e["rec"] and not e["impact"] and not e["ecc"]
    assert not any(i["cat"] == "cardio" for i in strength.build(uid, ds, "recovery", 15, cardio="none")["items"])
    # 重課隔天：不排跳躍和離心
    for i in strength.build(uid, ds, "drills", 25, gentle=True)["items"]:
        assert not X.BY_ID[i["id"]]["impact"] and not X.BY_ID[i["id"]]["ecc"]
    # 辦公室版：不躺地板、不跳
    for th in ("core", "legs", "drills", "mobility"):
        for i in strength.build(uid, ds, th, 15, office=True)["items"]:
            assert not X.BY_ID[i["id"]]["floor"] and not X.BY_ID[i["id"]]["impact"], (th, i["id"])


def test_prefs_equipment_and_no_jump(ctx):
    c, h, uid = ctx
    ds = (today_local() + timedelta(days=31)).isoformat()
    assert c.put("/api/prefs", headers=h, json={"strength_equip": ["band", "dumbbell", "kettlebell"],
                                                "strength_no_jump": True}).status_code == 200
    p = db.get_prefs(uid)
    assert p["strength_equip"] == ["band", "dumbbell"] and p["strength_no_jump"] is True
    seen = Counter()
    for k in range(12):
        for th in ("core", "legs", "drills"):
            for i in strength.build(uid, ds, th, 25, salt=k)["items"]:
                seen[X.BY_ID[i["id"]]["equip"]] += 1
                assert not X.BY_ID[i["id"]]["impact"]
    assert seen["band"] or seen["dumbbell"], "有器材就會排到器材動作"
    c.put("/api/prefs", headers=h, json={"strength_equip": [], "strength_no_jump": False})


def test_menus_vary_day_to_day(ctx):
    _, _, uid = ctx
    _clear(uid)
    base = today_local() + timedelta(days=40)
    a = strength.get_menu(uid, base.isoformat(), theme="core", minutes=15)
    b = strength.get_menu(uid, (base + timedelta(days=3)).isoformat(), theme="core", minutes=15)
    fa = {i["fam"] for i in a["items"] if i["cat"] != "stretch"}
    fb = {i["fam"] for i in b["items"] if i["cat"] != "stretch"}
    assert len(fa & fb) <= len(fa) // 2, (fa, fb)                       # 連兩次同主題，大部分動作不一樣
    _clear(uid)


def test_progression_levels_up(ctx):
    _, _, uid = ctx
    _clear(uid)
    d0 = today_local() - timedelta(days=20)
    with db.tx() as c:
        for k in range(strength.PROGRESS_EVERY):
            c.execute("INSERT INTO strength_log(user_id, date, routine, done_at, items) VALUES(?,?,?,?,?)",
                      (uid, (d0 + timedelta(days=k)).isoformat(), "legs", "x", json.dumps(["calf1", "bridge1"])))
    assert strength.family_counts(uid)["calf"] == strength.PROGRESS_EVERY
    pk = strength._Picker(uid, today_local().isoformat(), "legs", False, False, "t")
    others = {e["fam"] for e in X.EXERCISES if e["cat"] == "calf" and e["fam"] != "calf"}
    it = pk.choose("calf", others)
    assert it["id"] == "calf2" and it["new"] is True                    # 雙腳提踵 → 單腳提踵，標「新難度」
    rec = strength._Picker(uid, today_local().isoformat(), "recovery", False, False, "t")
    assert rec.choose("calf", others)["id"] == "calf1"                  # 恢復日一律最簡單的
    assert "單腳提踵" in strength.stats(uid, today_local().isoformat())["level_ups"]
    _clear(uid)


def test_api_length_swap_and_done(ctx):
    c, h, uid = ctx
    _clear(uid)
    ds = today_local().isoformat()
    r = c.get(f"/api/strength/{ds}?routine=legs&minutes=8", headers=h).json()
    assert r["id"] == "legs" and r["minutes"] == 8 and r["lengths"] == [8, 15, 25]
    assert db.get_prefs(uid)["strength_minutes"] == 8                   # 記住選的長度
    again = c.get(f"/api/strength/{ds}", headers=h).json()
    assert [i["id"] for i in again["items"]] == [i["id"] for i in r["items"]]    # 重新打開是同一份
    idx = next(k for k, i in enumerate(r["items"]) if i["cat"] == "glute")
    s = c.post(f"/api/strength/{ds}/swap", headers=h, json={"index": idx}).json()
    assert s["items"][idx]["cat"] == "glute" and s["items"][idx]["fam"] != r["items"][idx]["fam"]
    assert c.post(f"/api/strength/{ds}/swap", headers=h, json={"index": 99}).status_code == 400
    assert c.post(f"/api/strength/{ds}", headers=h, json={"routine": "legs"}).status_code == 200
    logged = db.q1("SELECT items FROM strength_log WHERE user_id=? AND date=?", (uid, ds))
    assert json.loads(logged["items"]) == [i["id"] for i in s["items"]]
    done = c.get(f"/api/strength/{ds}?routine=core&minutes=25", headers=h).json()
    assert done["done"] and done["id"] == "legs"                        # 做完的不會被改掉
    assert c.post(f"/api/strength/{ds}/swap", headers=h, json={"index": 0}).status_code == 400
    assert c.get(f"/api/strength/{ds}?routine=nope", headers=h).status_code == 400
    c.post(f"/api/strength/{ds}", headers=h, json={"routine": "legs", "done": False})
    c.put("/api/prefs", headers=h, json={"strength_minutes": 15})
    _clear(uid)


def test_sore_checkin_gives_recovery(ctx):
    c, h, uid = ctx
    _clear(uid)
    t = today_local()
    for d in (t, t + timedelta(days=1)):
        assert c.put("/api/override", headers=h, json={"date": d.isoformat(), "kind": "tempo", "minutes": 45}).status_code == 200
    res = c.post("/api/checkin", headers=h, json={"sore": 2}).json()
    a = res["advice"]
    assert a["sore"] and a["sore"]["level"] == 2 and a["severity"] == "reduce"
    ids = [o["id"] for o in a["options"]]
    assert "active" in ids and ids[-1] == "keep"
    act = next(o for o in a["options"] if o["id"] == "active")
    assert act["apply"] == {"type": "override", "date": a["target"], "kind": "rest", "then": "recovery"}
    assert {t.isoformat(), (t + timedelta(days=1)).isoformat()} <= strength.recovery_dates(
        uid, t.isoformat(), (t + timedelta(days=2)).isoformat())
    # 照建議改成動態恢復：那天變休息、菜單是動態恢復
    body = {k: act["apply"][k] for k in ("date", "kind", "then")}
    w = c.put("/api/override", headers=h, json=body).json()
    day = next(x for x in w["days"] if x["date"] == a["target"])
    assert day["strength"]["id"] == "recovery"
    m = c.get(f"/api/strength/{a['target']}", headers=h).json()
    assert m["id"] == "recovery" and m["kind"] == "recovery"
    # 有點痠、課是輕鬆跑：不改課，只給說明
    c.put("/api/override", headers=h, json={"date": a["target"], "kind": "easy", "minutes": 40})
    a1 = c.post("/api/checkin", headers=h, json={"sore": 1}).json()["advice"]
    assert a1["sore"]["level"] == 1 and not a1["options"] and "正常" in a1["headline"]
    # 痛的優先：同時填痛，不出現動態恢復說明
    a2 = c.post("/api/checkin", headers=h, json={"pain": "knee"}).json()["advice"]
    assert a2["care"] and not a2["sore"]
    c.post("/api/checkin", headers=h, json={"pain": "none", "sore": 0})
    for d in (t, t + timedelta(days=1)):
        c.request("DELETE", f"/api/override?date={d.isoformat()}", headers=h)
    _clear(uid)


def test_with_active_puts_option_before_keep():
    from app import coach
    opts = [{"id": "easy"}, {"id": "keep"}]
    out = coach._with_active(opts, "2026-12-22")
    assert [o["id"] for o in out] == ["easy", "active", "keep"]


def test_plan_week_recovery_and_rotation():
    days = [{"date": f"2026-12-{d:02d}", "kind": k} for d, k in
            zip(range(21, 28), ["rest", "easy", "rest", "intervals", "rest", "easy", "rest"])]
    m = strength.plan_week(days, "long", recovery={"2026-12-25"})
    assert m["2026-12-21"] == "mobility" and m["2026-12-25"] == "recovery"
    assert {m["2026-12-23"], m["2026-12-27"]} <= {"core", "legs", "drills"}


def test_every_exercise_has_tips():
    from app.exercise_tips import TIPS
    ids = [e["id"] for e in X.EXERCISES] + [f"cardio_{k}" for k in X.CARDIO]
    missing = [i for i in ids if i not in TIPS]
    assert not missing, missing
    for i in ids:
        tips, mistake = TIPS[i]
        assert 2 <= len(tips) <= 4 and mistake, i


def test_api_items_carry_tips(ctx):
    c, h, uid = ctx
    ds = (today_local() + timedelta(days=50)).isoformat()
    r = c.get(f"/api/strength/{ds}?routine=core", headers=h).json()
    assert all(i["tips"] and i["mistake"] for i in r["items"])


def test_api_has_partner_field(ctx):
    c, h, uid = ctx
    ds = (today_local() + timedelta(days=51)).isoformat()
    r = c.get(f"/api/strength/{ds}", headers=h).json()
    assert "partner" in r                       # 還沒選夥伴是 None，選了會有 species、stage、name


def test_menu_avoids_painful_site(ctx):
    c, h, uid = ctx
    _clear(uid)
    ds = today_local().isoformat()
    c.post("/api/checkin", headers=h, json={"pain": "knee"})
    for th in strength.THEMES:
        m = strength.build(uid, ds, th, 25)
        fams = {i["fam"] for i in m["items"]}
        assert not fams & strength.PAIN_AVOID["knee"], (th, fams & strength.PAIN_AVOID["knee"])
        assert not any(X.BY_ID[i["id"]]["impact"] for i in m["items"] if i["id"] in X.BY_ID)
        assert any("膝蓋" in t for t in m["notes"])
    c.post("/api/checkin", headers=h, json={"pain": "none"})
    _clear(uid)


def test_item_cap_and_office_core(ctx):
    _, _, uid = ctx
    ds = (today_local() + timedelta(days=60)).isoformat()
    for th in strength.THEMES:
        for m in strength.LENGTHS:
            assert len(strength.build(uid, ds, th, m)["items"]) <= strength.MAX_ITEMS[m] + (2 if th in ("mobility", "recovery") and m >= 25 else 0)
    for k in range(6):
        core = [i for i in strength.build(uid, ds, "core", 15, office=True, salt=k)["items"] if i["cat"] == "core"]
        assert len(core) >= 2, core                      # 辦公室版也有站姿核心動作


def test_senior_rules(ctx):
    c, h, uid = ctx
    ds = (today_local() + timedelta(days=61)).isoformat()
    c.put("/api/prefs", headers=h, json={"age": 65})
    try:
        for th in ("core", "legs", "drills"):
            for k in range(4):
                m = strength.build(uid, ds, th, 15, salt=k)
                assert any(i["cat"] == "balance" for i in m["items"]), th
                assert not any(X.BY_ID[i["id"]]["impact"] for i in m["items"])
                assert any("年齡" in t for t in m["notes"])
        assert strength._Picker(uid, ds, "legs", False, False, "s").step == strength.PROGRESS_EVERY_SENIOR
    finally:
        c.put("/api/prefs", headers=h, json={"age": 35})


def test_morning_brief_mentions_soreness(ctx):
    c, h, uid = ctx
    from app import briefs
    c.post("/api/checkin", headers=h, json={"sore": 2})
    b = briefs.morning(uid)
    assert b["sore"] == 2 and "痠" in b["headline"] and b["level"] != "go"
    c.post("/api/checkin", headers=h, json={"sore": 0})

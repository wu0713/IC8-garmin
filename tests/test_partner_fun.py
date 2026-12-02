"""夥伴心情與每週任務"""
from datetime import date, timedelta

from app import game

MON = date(2026, 11, 30)          # 週一


def run(d: date, km: float) -> dict:
    return {"date": d.isoformat(), "distance_m": km * 1000, "start_local": d.isoformat() + " 07:00"}


def plan(kind: str, km: float = 6) -> dict:
    return {"kind": kind, "distance_km": km}


def test_mood_hello_without_runs():
    assert game.mood_for([], {}, MON, False)["key"] == "hello"


def test_mood_proud_when_planned_run_done_today():
    acts = [run(MON - timedelta(days=2), 5), run(MON, 6)]
    assert game.mood_for(acts, {MON.isoformat(): plan("easy")}, MON, False)["key"] == "proud"


def test_mood_eager_when_plan_today_not_done():
    acts = [run(MON - timedelta(days=2), 5)]
    assert game.mood_for(acts, {MON.isoformat(): plan("tempo")}, MON, False)["key"] == "eager"


def test_mood_tired_when_load_spikes():
    acts = [run(MON - timedelta(days=d), 5) for d in range(7, 35, 7)]           # 平常一週 5 km
    acts += [run(MON - timedelta(days=d), 6) for d in (1, 2, 3)]                 # 這週一下跑 18 km
    m = game.mood_for(acts, {MON.isoformat(): plan("easy")}, MON, False)
    assert m["key"] == "tired"                                                   # 叫你休息，不鼓勵硬跑


def test_mood_bored_then_sleep():
    acts = [run(MON - timedelta(days=4), 5)]
    assert game.mood_for(acts, {}, MON, False)["key"] == "bored"
    acts = [run(MON - timedelta(days=9), 5)]
    assert game.mood_for(acts, {}, MON, False)["key"] == "sleep"


def test_mood_rest_day_is_happy_to_rest():
    acts = [run(MON - timedelta(days=2), 5)]
    assert game.mood_for(acts, {}, MON, False)["key"] == "rest"


def test_quests_follow_the_plan():
    wk = MON - timedelta(days=7)
    days = [wk + timedelta(days=i) for i in range(7)]
    plans = {days[1].isoformat(): plan("easy", 6), days[3].isoformat(): plan("tempo", 7), days[6].isoformat(): plan("long", 14)}
    acts = [run(days[1], 6), run(days[3], 7), run(days[6], 13)]
    done = {days[1].isoformat(), days[3].isoformat(), days[6].isoformat()}
    qs = {q["key"]: q for q in game.weekly_quests(wk, MON, acts, plans, done)}
    assert qs["plan"]["target"] == 3 and qs["plan"]["done"]
    assert qs["km"]["target"] == 22 and qs["km"]["done_on"] == days[6].isoformat()   # 27 km 的八成
    assert qs["long"]["done"]                                                        # 13 ≥ 14 × 0.9


def test_rest_quest_when_no_long_run():
    qs = {q["key"]: q for q in game.weekly_quests(MON, MON + timedelta(days=2), [run(MON, 5)], {}, set())}
    assert "rest" in qs and qs["rest"]["done"] and qs["rest"]["done_on"] == (MON + timedelta(days=1)).isoformat()
    # 今天還沒過完，不算休息
    qs = {q["key"]: q for q in game.weekly_quests(MON, MON, [], {}, set())}
    assert not qs["rest"]["done"]


def test_ambient_weather_codes():
    from app import ambient
    assert ambient.classify(63) == "rain" and ambient.classify(95) == "rain"
    assert ambient.classify(73) == "snow"
    assert ambient.classify(0) == "clear" and ambient.classify(None) == "clear"


def _h(d, hours, group=None):
    r = {"date": d.isoformat(), "duration_s": hours * 3600}
    if group:
        r["sport_group"] = group
    return r


def test_trait_run_dominant_with_gym_sub():
    runs = [_h(MON - timedelta(days=i), 1) for i in range(1, 15)]          # 14 小時跑步
    cross = [_h(MON - timedelta(days=i), 1, "gym") for i in range(1, 5)]   # 4 小時健身
    t = game.sport_trait(runs, cross, MON)
    assert t["key"] == "run" and t["level"] == 3 and t["sub"] == "gym"     # 78%、22%


def test_trait_triathlon_needs_all_three():
    runs = [_h(MON - timedelta(days=i), 1) for i in range(1, 5)]
    cross = [_h(MON - timedelta(days=i), 1, "swim") for i in range(1, 4)] + [_h(MON - timedelta(days=i), 1, "bike") for i in range(1, 4)]
    assert game.sport_trait(runs, cross, MON)["key"] == "tri"
    # 沒有游泳就不是鐵人
    assert game.sport_trait(runs, [c for c in cross if c["sport_group"] == "bike"], MON)["key"] == "run"


def test_trait_needs_enough_data_and_ignores_old():
    assert game.sport_trait([_h(MON, 0.5)], [], MON) is None
    old = [_h(MON - timedelta(days=60), 10)]
    assert game.sport_trait(old, [_h(MON - timedelta(days=2), 2, "swim")], MON)["key"] == "swim"


def test_voices_cover_all_species_and_moods():
    import json, pathlib
    root = pathlib.Path(__file__).resolve().parent.parent / "web/characters"
    voices = json.loads((root / "voices.json").read_text(encoding="utf-8"))
    species = [s["id"] for s in json.loads((root / "manifest.json").read_text(encoding="utf-8"))["species"]]
    for sp in species:
        v = voices[sp]
        assert set(game.MOOD_LINES) <= set(v["mood"]), sp
        assert v["tap"]
        for lines in [*v["mood"].values(), v["tap"]]:
            for line in lines:   # 每個 #零件# 都有定義
                import re
                for k in re.findall(r"#(\w+)#", line):
                    assert k in v["parts"], (sp, k)


def test_mood_has_data_for_lines():
    acts = [run(MON - timedelta(days=1), 6.5), run(MON, 8.2)]
    m = game.mood_for(acts, {MON.isoformat(): plan("easy", 8)}, MON, False)
    assert m["data"]["km"] == 8.2 and m["data"]["last"] == 8.2 and m["data"]["plan"] == 8.0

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

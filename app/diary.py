"""夥伴週記：每週一由夥伴回顧上一週（週一到週日）。

這裡只算數字（跑了幾次、幾公里、最長一趟、其他運動、新稱號、升級）和這週算「很棒／普通／休息」；
台詞由前端用 voices.json 的 diary_open／diary_great／diary_ok／diary_rest 和夥伴的口吻組起來。
"""
from __future__ import annotations

from collections import Counter
from datetime import date, timedelta

from . import badges, db, game
from .garmin_client import today_local

CROSS_NAMES = {"gym": "健身", "swim": "游泳", "bike": "騎車", "calm": "伸展放鬆", "hike": "健行", "walk": "走路"}


def weeks(user_id: int, n: int = 4, today: date | None = None) -> dict:
    today = today or today_local()
    g = game.compute(user_id)
    ch = g.get("character")
    if not ch:
        return {"weeks": [], "species": None}
    hatch = date.fromisoformat(g["hatch_date"]) if g.get("hatch_date") else None
    this_mon = today - timedelta(days=today.weekday())
    try:
        got = [b for b in badges.compute(user_id, game=g, weather=False)["badges"] if b["unlocked"]]
    except Exception:
        got = []
    xp_day = g.get("xp_by_day") or {}
    quests_all = {e["date"] for e in g.get("events", []) if e.get("label") == "每週任務全部完成"}

    out = []
    for i in range(1, n + 1):
        mon = this_mon - timedelta(days=7 * i)
        sun = mon + timedelta(days=6)
        if hatch and sun < hatch:            # 夥伴那時還沒孵化，不會有那週的日記
            break
        a, b = mon.isoformat(), sun.isoformat()
        runs = [dict(r) for r in db.q("SELECT distance_m, duration_s FROM activities WHERE user_id=? AND date BETWEEN ? AND ?",
                                      (user_id, a, b)) if (r["distance_m"] or 0) > 0]
        cross = Counter(r["sport_group"] for r in db.q("SELECT sport_group FROM cross_activities WHERE user_id=? AND date BETWEEN ? AND ?",
                                                        (user_id, a, b)))
        km = sum(r["distance_m"] for r in runs) / 1000
        xp_before = sum(v for d, v in xp_day.items() if d < a)
        xp_week = sum(v for d, v in xp_day.items() if a <= d <= b)
        lv0, lv1 = game.level_from_xp(xp_before), game.level_from_xp(xp_before + xp_week)
        all_q = any(a <= d <= b for d in quests_all)
        n_cross = sum(cross.values())
        grade = ("rest" if not runs and not n_cross
                 else "great" if len(runs) >= 3 or km >= 20 or all_q      # 只看真的練了多少（孵化禮那種經驗值不算）
                 else "ok")
        out.append({
            "start": a, "end": b, "grade": grade,
            "runs": len(runs), "km": round(km, 1), "long_km": round(max((r["distance_m"] for r in runs), default=0) / 1000, 1),
            "cross": [{"group": k, "name": CROSS_NAMES.get(k, "其他運動"), "count": v} for k, v in cross.most_common()],
            "badges": [x["name"] for x in got if x.get("date") and a <= x["date"] <= b],
            "xp": xp_week, "level_from": lv0, "level_to": lv1,
            "stage_up": game.stage_for_level(lv1) > game.stage_for_level(lv0),
            "quests_all": all_q,
        })
    return {"weeks": out, "species": ch["species"], "stage": g["stage"], "nickname": ch.get("nickname")}

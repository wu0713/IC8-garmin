"""稱號與成就：從現有的跑步、交叉訓練、課表、PB、夥伴資料算出徽章，解鎖的徽章名稱可以當稱號。
全部用已經存在的資料算，使用者不用多輸入。雨天要查歷史天氣（Open-Meteo 歷史資料，免費、不用金鑰），查不到就當沒下雨。"""
import json
import logging
import os
import urllib.request
from collections import defaultdict
from datetime import date, timedelta

from . import db

log = logging.getLogger(__name__)

# id, 分類, 稱號（徽章名稱）, 說明, 圖示, 等級（1 銅 2 銀 3 金）, 目標
BADGES = [
    ("km100", "累積里程", "百里跑者", "跑步累積 100 公里", "run", 1, 100),
    ("km500", "累積里程", "五百里行者", "跑步累積 500 公里", "run", 2, 500),
    ("km1000", "累積里程", "千里馬", "跑步累積 1000 公里", "run", 3, 1000),
    ("km2000", "累積里程", "環島傳說", "跑步累積 2000 公里", "run", 3, 2000),
    ("first5k", "里程碑", "初試啼聲", "第一次跑完 5 公里", "flag", 1, 1),
    ("first10k", "里程碑", "十公里俱樂部", "第一次跑完 10 公里", "flag", 1, 1),
    ("firsthalf", "里程碑", "半馬完賽", "第一次跑完半程馬拉松", "flag", 2, 1),
    ("firstfull", "里程碑", "全馬英雄", "第一次跑完全程馬拉松", "flag", 3, 1),
    ("ultra30", "里程碑", "超越極限", "單次跑步 30 公里以上", "trophy", 3, 1),
    ("pb5", "里程碑", "破紀錄者", "破 PB 累積 5 次", "trend", 2, 5),
    ("plan4w", "課表", "說到做到", "連續 4 週把課表上的跑步全部完成", "check", 2, 4),
    ("plan50", "課表", "課表信徒", "照課表完成 50 次", "check", 2, 50),
    ("streak7", "規律", "鐵腿七日", "連續 7 天每天都有跑", "cal", 2, 7),
    ("week3x8", "規律", "規律達人", "連續 8 週每週跑滿 3 次", "cal", 2, 8),
    ("early", "時段", "早鳥跑者", "清晨 6 點前出門跑 10 次", "sun", 1, 10),
    ("night", "時段", "夜貓跑者", "晚上 9 點後出門跑 10 次", "moon", 1, 10),
    ("rain", "天氣", "雨中跑者", "下雨天出門跑 5 次", "drop", 2, 5),
    ("climb300", "爬升", "山之子", "單次跑步爬升 300 公尺以上", "trend", 2, 1),
    ("climb5k", "爬升", "攀登者", "跑步累積爬升 5000 公尺", "trend", 2, 5000),
    ("gym20", "交叉訓練", "鋼鐵之軀", "健身 20 次", "gym", 1, 20),
    ("swim10", "交叉訓練", "浪裡白條", "游泳 10 次", "swim", 1, 10),
    ("bike200", "交叉訓練", "追風騎士", "單車累積 200 公里", "bike", 1, 200),
    ("tri", "交叉訓練", "三項全能", "同一週內游泳、單車、跑步都有", "triad", 3, 1),
    ("stage5", "夥伴", "傳說覺醒", "夥伴進化到最終階段", "paw", 3, 1),
    ("quest4", "夥伴", "任務大師", "每週任務全部完成 4 次", "trophy", 2, 4),
]
BY_ID = {b[0]: b for b in BADGES}

RAIN_MM = 0.3   # 出門那個小時雨量 ≥ 0.3 mm 就算下雨天


def _cache_path():
    return os.path.join(os.environ.get("DATA_DIR", "data"), "weather_history.json")


def rain_hours(dates: set[str], lat: float, lon: float) -> dict[str, list[float]]:
    """每天 24 小時的雨量（mm）。快取在 DATA_DIR/weather_history.json，只查缺的日期；今天和昨天不快取（資料還會更新）。"""
    key = f"{round(lat, 2)},{round(lon, 2)}"
    try:
        cache = json.load(open(_cache_path(), encoding="utf-8"))
    except Exception:
        cache = {}
    have = cache.setdefault(key, {})
    recent = (date.today() - timedelta(days=2)).isoformat()
    need = sorted(d for d in dates if d not in have or d >= recent)
    if need:
        try:
            url = (f"https://archive-api.open-meteo.com/v1/archive?latitude={lat:.2f}&longitude={lon:.2f}"
                   f"&start_date={need[0]}&end_date={need[-1]}&hourly=precipitation&timezone=auto")
            with urllib.request.urlopen(url, timeout=8) as r:
                h = json.loads(r.read().decode()).get("hourly") or {}
            per = defaultdict(lambda: [0.0] * 24)
            for t, mm in zip(h.get("time", []), h.get("precipitation", [])):
                per[t[:10]][int(t[11:13])] = mm or 0.0
            for d in need:
                if d in per:
                    have[d] = per[d]
            os.makedirs(os.path.dirname(_cache_path()) or ".", exist_ok=True)
            json.dump(cache, open(_cache_path(), "w", encoding="utf-8"))
        except Exception as e:              # 沒網路就當沒下雨，不影響其他徽章
            log.info("rain history: %s", e)
    return {d: have[d] for d in dates if d in have}


def _hour(a) -> int | None:
    s = a.get("start_local") or ""
    return int(s[11:13]) if len(s) >= 13 and s[11:13].isdigit() else None


def compute(user_id: int, game: dict | None = None, weather: bool = True) -> dict:
    from . import game as G
    acts = [dict(r) for r in db.q("SELECT * FROM activities WHERE user_id=? ORDER BY start_local, date", (user_id,))]
    runs = [a for a in acts if (a.get("distance_m") or 0) > 0]
    cross = [dict(r) for r in db.q("SELECT date, sport_group, distance_m FROM cross_activities WHERE user_id=?", (user_id,))]
    plans = {r["date"]: json.loads(r["data"]).get("kind") for r in db.q("SELECT date, data FROM plan WHERE user_id=?", (user_id,))}
    g = game or G.compute(user_id)
    prog: dict[str, float] = {}
    when: dict[str, str | None] = {}

    def track(bid, items):
        """items：依日期排序的 (date, 增量)；達標那天就是解鎖日。"""
        target, total, hit = BY_ID[bid][6], 0.0, None
        for d, inc in items:
            total += inc
            if hit is None and total >= target:
                hit = d
        prog[bid], when[bid] = total, hit

    km_items = [(a["date"], (a["distance_m"] or 0) / 1000) for a in runs]
    for bid in ("km100", "km500", "km1000", "km2000"):
        track(bid, km_items)
    for bid, m in (("first5k", 5000), ("first10k", 10000), ("firsthalf", 21097.5), ("firstfull", 42195), ("ultra30", 30000)):
        track(bid, [(a["date"], 1) for a in runs if (a["distance_m"] or 0) >= m * 0.99])
    pbs = sorted(e["date"] for e in g.get("events", []) if e["kind"] == "pb")
    track("pb5", [(d, 1) for d in pbs])

    # 課表
    done = sorted({a["date"] for a in runs if plans.get(a["date"]) not in (None, "rest", "done", "strength")})
    track("plan50", [(d, 1) for d in done])
    weeks = defaultdict(lambda: [0, 0])     # 週一 → [有排跑步的天數, 完成的天數]
    for d, k in plans.items():
        if k not in (None, "rest", "done", "strength"):
            wk = (date.fromisoformat(d) - timedelta(days=date.fromisoformat(d).weekday())).isoformat()
            weeks[wk][0] += 1
            weeks[wk][1] += d in done
    run_count = 0
    best = 0
    hit = None
    this_week = (G.today_local() - timedelta(days=G.today_local().weekday())).isoformat()
    for wk in sorted(weeks):
        if wk >= this_week:
            break
        n, ok = weeks[wk]
        run_count = run_count + 1 if n and ok >= n else 0
        best = max(best, run_count)
        if hit is None and run_count >= 4:
            hit = (date.fromisoformat(wk) + timedelta(days=6)).isoformat()
    prog["plan4w"], when["plan4w"] = best, hit

    # 規律
    days = sorted({a["date"] for a in runs})
    best, cur, hit, prev = 0, 0, None, None
    for d in days:
        cur = cur + 1 if prev and date.fromisoformat(d) - date.fromisoformat(prev) == timedelta(days=1) else 1
        best, prev = max(best, cur), d
        if hit is None and cur >= 7:
            hit = d
    prog["streak7"], when["streak7"] = best, hit
    per_week = defaultdict(set)
    for d in days:
        per_week[(date.fromisoformat(d) - timedelta(days=date.fromisoformat(d).weekday()))].add(d)
    best, cur, hit, prev = 0, 0, None, None
    for wk in sorted(per_week):
        ok = len(per_week[wk]) >= 3
        cur = (cur + 1 if prev and wk - prev == timedelta(days=7) else 1) if ok else 0
        best = max(best, cur)
        prev = wk if ok else None
        if hit is None and cur >= 8:
            hit = sorted(per_week[wk])[2]
    prog["week3x8"], when["week3x8"] = best, hit

    # 時段
    track("early", [(a["date"], 1) for a in runs if (h := _hour(a)) is not None and h < 6])
    track("night", [(a["date"], 1) for a in runs if (h := _hour(a)) is not None and h >= 21])

    # 下雨天（出門那個小時的雨量）
    rain_ok = None
    if weather and runs:
        prefs = db.get_prefs(user_id)
        from .ambient import DEFAULT_LAT, DEFAULT_LON
        hrs = rain_hours({a["date"] for a in runs}, float(prefs.get("weather_lat") or DEFAULT_LAT),
                         float(prefs.get("weather_lon") or DEFAULT_LON))
        rain_ok = bool(hrs)
        track("rain", [(a["date"], 1) for a in runs
                       if a["date"] in hrs and (h := _hour(a)) is not None and hrs[a["date"]][h] >= RAIN_MM])
    else:
        prog["rain"], when["rain"] = 0, None

    # 爬升
    track("climb300", [(a["date"], 1) for a in runs if (a.get("elevation_gain") or 0) >= 300])
    track("climb5k", [(a["date"], a.get("elevation_gain") or 0) for a in runs])

    # 交叉訓練
    cross.sort(key=lambda c: c["date"])
    track("gym20", [(c["date"], 1) for c in cross if c["sport_group"] == "gym"])
    track("swim10", [(c["date"], 1) for c in cross if c["sport_group"] == "swim"])
    track("bike200", [(c["date"], (c.get("distance_m") or 0) / 1000) for c in cross if c["sport_group"] == "bike"])
    tri = defaultdict(set)
    for c in cross:
        if c["sport_group"] in ("swim", "bike"):
            tri[(date.fromisoformat(c["date"]) - timedelta(days=date.fromisoformat(c["date"]).weekday()))].add((c["sport_group"], c["date"]))
    for a in runs:
        tri[(date.fromisoformat(a["date"]) - timedelta(days=date.fromisoformat(a["date"]).weekday()))].add(("run", a["date"]))
    tri_hit = sorted(max(d for _, d in s) for s in tri.values() if {k for k, _ in s} >= {"swim", "bike", "run"})
    track("tri", [(d, 1) for d in tri_hit])

    # 夥伴
    prog["stage5"] = 1 if g.get("stage", 0) >= 4 else 0
    when["stage5"] = G.today_local().isoformat() if prog["stage5"] else None
    allq = sorted(e["date"] for e in g.get("events", []) if e.get("label") == "每週任務全部完成")
    track("quest4", [(d, 1) for d in allq])

    out = []
    for bid, cat, name, desc, icon, tier, target in BADGES:
        p = prog.get(bid, 0)
        out.append({"id": bid, "cat": cat, "name": name, "desc": desc, "icon": icon, "tier": tier,
                    "target": target, "progress": round(min(p, target), 1), "unlocked": when.get(bid) is not None,
                    "date": when.get(bid)})
    title = db.get_prefs(user_id).get("title")
    if title and not any(b["id"] == title and b["unlocked"] for b in out):
        title = None
    return {"badges": out, "unlocked": sum(b["unlocked"] for b in out), "total": len(out),
            "title": title, "title_name": BY_ID[title][2] if title else None, "rain_data": rain_ok}

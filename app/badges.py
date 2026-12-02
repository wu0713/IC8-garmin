"""稱號與成就：從現有的跑步、交叉訓練、課表、PB、夥伴資料算出徽章，解鎖的徽章名稱可以當稱號。
全部用已經存在的資料算，使用者不用多輸入。雨天要查歷史天氣（Open-Meteo 歷史資料，免費、不用金鑰），查不到就當沒下雨。"""
import json
import logging
import os
import time
import urllib.request
from collections import defaultdict
from datetime import date, timedelta

from . import db

log = logging.getLogger(__name__)

# id, 分類, 稱號（徽章名稱）, 說明, 圖示, 等級（1 銅 2 銀 3 金）, 目標, 隱藏提示（有值＝隱藏版，解鎖前只看得到提示）
# 舊的 id 不能改（使用者掛的稱號存的是 id）
B = []
def _b(bid, cat, name, desc, icon, tier, target=1, hint=None):
    B.append((bid, cat, name, desc, icon, tier, target, hint))

# 累積里程
for bid, km, name, tier in (("km50", 50, "起跑線", 1), ("km100", 100, "百里跑者", 1), ("km200", 200, "兩百里路", 1),
                            ("km300", 300, "三百壯士", 1), ("km500", 500, "五百里行者", 2), ("km1000", 1000, "千里馬", 2),
                            ("km2000", 2000, "環島傳說", 3), ("km3000", 3000, "三千里縱橫", 3), ("km5000", 5000, "萬里長征", 3)):
    _b(bid, "累積里程", name, f"跑步累積 {km:,} 公里", "run", tier, km)
# 跑步次數
for bid, n, name, tier in (("runs1", 1, "第一步", 1), ("runs10", 10, "上癮了", 1), ("runs50", 50, "跑步人生", 1),
                           ("runs100", 100, "百跑", 2), ("runs200", 200, "跑步就是日常", 2), ("runs365", 365, "一年份的跑步", 3)):
    _b(bid, "跑步次數", name, f"跑步 {n} 次", "flag", tier, n)
# 單次距離
for bid, km, name, tier in (("first5k", 5, "初試啼聲", 1), ("first10k", 10, "十公里俱樂部", 1), ("first15k", 15, "十五公里關卡", 2),
                            ("firsthalf", 21.0975, "半馬完賽", 2), ("ultra30", 30, "超越極限", 3), ("firstfull", 42.195, "全馬英雄", 3),
                            ("ultra50", 50, "超馬之路", 3)):
    _b(bid, "單次距離", name, f"單次跑完 {('半程馬拉松' if km == 21.0975 else '全程馬拉松' if km == 42.195 else f'{km} 公里')}", "trophy", tier, 1)
# 破紀錄
for bid, n, name, tier in (("pb1", 1, "突破自我", 1), ("pb5", 5, "破紀錄者", 2), ("pb10", 10, "紀錄收割機", 2), ("pb25", 25, "傳說製造者", 3)):
    _b(bid, "破紀錄", name, f"破 PB 累積 {n} 次", "trend", tier, n)
# 單月、單週跑量
for bid, km, name, tier in (("month100", 100, "百公里之月", 2), ("month200", 200, "兩百公里之月", 3), ("month300", 300, "瘋狂月份", 3)):
    _b(bid, "跑量", name, f"同一個月跑 {km} 公里", "cal", tier, 1)
for bid, km, name, tier in (("week30", 30, "充實的一週", 1), ("week50", 50, "高量週", 2), ("week80", 80, "爆量週", 3)):
    _b(bid, "跑量", name, f"同一週跑 {km} 公里", "cal", tier, 1)
# 配速（5 公里以上的一趟）
for bid, sec, name, tier in (("pace6", 360, "輕快腳步", 1), ("pace5", 300, "五分速", 2), ("pace430", 270, "疾風", 3)):
    _b(bid, "配速", name, f"5 公里以上的一趟，平均配速 {sec // 60}:{sec % 60:02d}/km 以內", "clock", tier, 1)
# 課表
for bid, n, name, tier in (("plan10", 10, "照表操課", 1), ("plan50", 50, "課表信徒", 2), ("plan100", 100, "百次承諾", 3)):
    _b(bid, "課表", name, f"照課表完成 {n} 次", "check", tier, n)
_b("plan4w", "課表", "說到做到", "連續 4 週把課表上的跑步全部完成", "check", 2, 4)
_b("plan12w", "課表", "一季不缺席", "連續 12 週把課表上的跑步全部完成", "check", 3, 12)
# 規律
for bid, n, name, tier in (("streak7", 7, "鐵腿七日", 2), ("streak14", 14, "兩週不停", 3), ("streak30", 30, "三十日修行", 3)):
    _b(bid, "規律", name, f"連續 {n} 天每天都有跑", "cal", tier, n)
for bid, n, name, tier in (("week3x8", 8, "規律達人", 2), ("week3x26", 26, "半年如一日", 3), ("week3x52", 52, "全年無休", 3)):
    _b(bid, "規律", name, f"連續 {n} 週每週跑滿 3 次", "cal", tier, n)
# 時段
_b("early", "時段", "早鳥跑者", "清晨 6 點前出門跑 10 次", "sun", 1, 10)
_b("early50", "時段", "黎明使者", "清晨 6 點前出門跑 50 次", "sun", 2, 50)
_b("night", "時段", "夜貓跑者", "晚上 9 點後出門跑 10 次", "moon", 1, 10)
_b("night50", "時段", "暗夜行者", "晚上 9 點後出門跑 50 次", "moon", 2, 50)
_b("lunch", "時段", "午休跑者", "中午 12 點到 1 點出門跑 10 次", "clock", 1, 10)
# 天氣
_b("rain1", "天氣", "不怕雨", "下雨天出門跑 1 次", "drop", 1, 1)
_b("rain", "天氣", "雨中跑者", "下雨天出門跑 5 次", "drop", 2, 5)
_b("rain20", "天氣", "風雨無阻", "下雨天出門跑 20 次", "drop", 3, 20)
# 爬升
_b("climb300", "爬升", "山之子", "單次跑步爬升 300 公尺以上", "trend", 2, 1)
_b("climb600", "爬升", "登峰者", "單次跑步爬升 600 公尺以上", "trend", 3, 1)
_b("climb1k", "爬升", "爬坡新手", "跑步累積爬升 1,000 公尺", "trend", 1, 1000)
_b("climb5k", "爬升", "攀登者", "跑步累積爬升 5,000 公尺", "trend", 2, 5000)
_b("climb8848", "爬升", "聖母峰", "跑步累積爬升 8,848 公尺", "trend", 3, 8848)
# 交叉訓練
_b("gym20", "交叉訓練", "鋼鐵之軀", "健身 20 次", "gym", 1, 20)
_b("gym100", "交叉訓練", "健身狂人", "健身 100 次", "gym", 3, 100)
_b("swim1", "交叉訓練", "下水囉", "游泳 1 次", "swim", 1, 1)
_b("swim10", "交叉訓練", "浪裡白條", "游泳 10 次", "swim", 1, 10)
_b("swim50", "交叉訓練", "魚人", "游泳 50 次", "swim", 3, 50)
_b("swimkm10", "交叉訓練", "十公里泳者", "游泳累積 10 公里", "swim", 2, 10)
_b("bike100", "交叉訓練", "單車新手", "單車累積 100 公里", "bike", 1, 100)
_b("bike200", "交叉訓練", "追風騎士", "單車累積 200 公里", "bike", 1, 200)
_b("bike1000", "交叉訓練", "鐵馬旅人", "單車累積 1,000 公里", "bike", 3, 1000)
_b("bikeone100", "交叉訓練", "百K騎士", "單次騎單車 100 公里", "bike", 3, 1)
_b("calm10", "交叉訓練", "身心平衡", "瑜伽、伸展等放鬆運動 10 次", "calm", 1, 10)
_b("tri", "交叉訓練", "三項全能", "同一週內游泳、單車、跑步都有", "triad", 2, 1)
_b("tri10", "交叉訓練", "鐵人", "游泳、單車、跑步都有的週累積 10 週", "triad", 3, 10)
_b("allround", "交叉訓練", "全能戰士", "同一週內跑步、健身、游泳、單車都有", "triad", 3, 1)
# 夥伴
_b("stage2", "夥伴", "第一次進化", "夥伴進化到第 2 階段", "paw", 1, 1)
_b("stage3", "夥伴", "成長茁壯", "夥伴進化到第 3 階段", "paw", 1, 1)
_b("stage4", "夥伴", "覺醒前夕", "夥伴進化到第 4 階段", "paw", 2, 1)
_b("stage5", "夥伴", "傳說覺醒", "夥伴進化到最終階段", "paw", 3, 1)
for bid, n, name, tier in (("lv10", 10, "夥伴 Lv 10", 1), ("lv20", 20, "夥伴 Lv 20", 2), ("lv30", 30, "夥伴 Lv 30", 3)):
    _b(bid, "夥伴", name, f"夥伴升到 Lv {n}", "paw", tier, n)
_b("quest1", "夥伴", "任務完成", "每週任務全部完成 1 次", "trophy", 1, 1)
_b("quest4", "夥伴", "任務大師", "每週任務全部完成 4 次", "trophy", 2, 4)
_b("quest12", "夥伴", "任務傳說", "每週任務全部完成 12 次", "trophy", 3, 12)
# 收藏
for bid, n, name, tier in (("col10", 10, "收藏家", 1), ("col30", 30, "大收藏家", 2), ("col60", 60, "稱號大師", 3)):
    _b(bid, "收藏", name, f"解鎖 {n} 個稱號", "shield", tier, n)
# 隱藏版：解鎖前只看得到提示
_b("h_midnight", "隱藏", "午夜跑者", "凌晨 0 點到 4 點之間出門跑步", "moon", 2, 1, "大家都在睡覺的時候……")
_b("h_newyear", "隱藏", "新年第一跑", "1 月 1 日出門跑步", "sun", 2, 1, "一年的開始")
_b("h_xmas", "隱藏", "聖誕跑者", "12 月 25 日出門跑步", "sun", 2, 1, "雪橇在等你")
_b("h_fri13", "隱藏", "黑色星期五", "13 號又剛好是星期五的那天出門跑步", "moon", 2, 1, "不吉利的日子")
_b("h_1111", "隱藏", "光棍跑者", "11 月 11 日出門跑步", "run", 1, 1, "一個人也要跑")
_b("h_leap", "隱藏", "閏日跑者", "2 月 29 日出門跑步", "cal", 3, 1, "四年一次")
_b("h_double", "隱藏", "一日雙跑", "同一天跑兩次", "run", 1, 1, "一次不夠")
_b("h_comeback", "隱藏", "浪子回頭", "休息 30 天以上之後重新出門跑步", "heart", 1, 1, "好久不見")
_b("h_iron2", "隱藏", "不死之身", "連續兩天都跑 15 公里以上", "trophy", 3, 1, "腿不是你的")
_b("h_exact", "隱藏", "剛剛好", "跑出整數公里（誤差 5 公尺內）3 次", "check", 1, 3, "差一點點都不行")
_b("h_slow", "隱藏", "慢慢來比較快", "10 公里以上的一趟，平均配速比 8:00/km 還慢", "walk", 1, 1, "不急不急")
_b("h_weekend", "隱藏", "週末戰士", "週六、週日都有跑的週末累積 10 次", "flag", 2, 10, "上班日不跑沒關係")
_b("h_rain3", "隱藏", "雨神眷顧", "連續 3 天下雨都出門跑", "drop", 3, 3, "天公不作美")
_b("h_triday", "隱藏", "一日三鐵", "同一天跑步、單車、游泳都有", "triad", 3, 1, "一天之內……")
BADGES = [b[:7] for b in B]
HIDDEN = {b[0]: b[7] for b in B if b[7]}
BY_ID = {b[0]: b for b in BADGES}

RAIN_MM = 0.3   # 出門那個小時雨量 ≥ 0.3 mm 就算下雨天


def _cache_path():
    return os.path.join(os.environ.get("DATA_DIR", "data"), "weather_history.json")


_RAIN_TRY: dict[str, float] = {}     # 上次去查的時間（每個地點）
_RAIN_OK: dict[str, bool] = {}       # 上次有沒有查成功
_RAIN_RETRY_OK, _RAIN_RETRY_FAIL = 3 * 3600, 30 * 60


def rain_hours(dates: set[str], lat: float, lon: float) -> dict[str, list[float]]:
    """每天 24 小時的雨量（mm）。快取在 DATA_DIR/weather_history.json，只查缺的日期；今天和昨天不快取（資料還會更新）。"""
    key = f"{round(lat, 2)},{round(lon, 2)}"
    try:
        cache = json.load(open(_cache_path(), encoding="utf-8"))
    except Exception:
        cache = {}
    have = cache.setdefault(key, {})
    recent = (date.today() - timedelta(days=2)).isoformat()
    # 最近兩天的雨量還會更新，但不用每次打開成就牆都去查：3 小時內查過就先用舊的；
    # 查不到（沒網路）就 30 分鐘內不再試，免得每次都等到逾時
    now, last, ok = time.time(), _RAIN_TRY.get(key, 0), _RAIN_OK.get(key, True)
    if not ok and now - last < _RAIN_RETRY_FAIL:
        need = []                                    # 剛剛才查失敗，先不試
    else:
        recheck = now - last >= _RAIN_RETRY_OK       # 最近兩天的資料多久重查一次
        need = sorted(d for d in dates if d not in have or (d >= recent and recheck))
    if need:
        _RAIN_TRY[key] = now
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
            _RAIN_OK[key] = True
        except Exception as e:              # 沒網路就當沒下雨，不影響其他徽章
            _RAIN_OK[key] = False
            log.info("rain history: %s", e)
    return {d: have[d] for d in dates if d in have}


def _hour(a) -> int | None:
    s = a.get("start_local") or ""
    return int(s[11:13]) if len(s) >= 13 and s[11:13].isdigit() else None


def _monday(d: str) -> date:
    x = date.fromisoformat(d)
    return x - timedelta(days=x.weekday())


def _streak_hit(days: list[str], need: int):
    """連續天數：回傳 (最長連續, 第一次達標那天)"""
    best = cur = 0
    hit = prev = None
    for d in days:
        cur = cur + 1 if prev and date.fromisoformat(d) - date.fromisoformat(prev) == timedelta(days=1) else 1
        best, prev = max(best, cur), d
        if hit is None and cur >= need:
            hit = d
    return best, hit


def compute(user_id: int, game: dict | None = None, weather: bool = True) -> dict:
    from . import game as G
    acts = [dict(r) for r in db.q("SELECT * FROM activities WHERE user_id=? ORDER BY start_local, date", (user_id,))]
    runs = [a for a in acts if (a.get("distance_m") or 0) > 0]
    for a in runs:
        a["km"] = (a["distance_m"] or 0) / 1000
        a["h"] = _hour(a)
        a["pace"] = (a.get("duration_s") or 0) / a["km"] if a["km"] else 0
    cross = sorted((dict(r) for r in db.q("SELECT date, sport_group, distance_m FROM cross_activities WHERE user_id=?", (user_id,))),
                   key=lambda c: c["date"])
    plans = {r["date"]: json.loads(r["data"]).get("kind") for r in db.q("SELECT date, data FROM plan WHERE user_id=?", (user_id,))}
    g = game or G.compute(user_id)
    today = G.today_local()
    prog: dict[str, float] = {}
    when: dict[str, str | None] = {}

    def track(bid, items):
        """items：依日期排序的 (date, 增量)；累積到目標那天就是解鎖日。"""
        if bid not in BY_ID:
            return
        target, total, hit = BY_ID[bid][6], 0.0, None
        for d, inc in sorted(items, key=lambda x: x[0]):
            total += inc
            if hit is None and total >= target:
                hit = d
        prog[bid], when[bid] = total, hit

    def flag(bid, dates):
        """達成一次就解鎖：dates 是符合條件的日期"""
        track(bid, [(d, 1) for d in dates])

    def best_of(bid, best, hit):
        prog[bid], when[bid] = best, hit

    # 累積里程、次數、單次距離
    km_items = [(a["date"], a["km"]) for a in runs]
    for bid in ("km50", "km100", "km200", "km300", "km500", "km1000", "km2000", "km3000", "km5000"):
        track(bid, km_items)
    for bid in ("runs1", "runs10", "runs50", "runs100", "runs200", "runs365"):
        track(bid, [(a["date"], 1) for a in runs])
    for bid, km in (("first5k", 5), ("first10k", 10), ("first15k", 15), ("firsthalf", 21.0975), ("ultra30", 30),
                    ("firstfull", 42.195), ("ultra50", 50)):
        flag(bid, [a["date"] for a in runs if a["km"] >= km * 0.99])
    pbs = [e["date"] for e in g.get("events", []) if e["kind"] == "pb"]
    for bid in ("pb1", "pb5", "pb10", "pb25"):
        track(bid, [(d, 1) for d in pbs])

    # 單月、單週跑量
    month, week = defaultdict(float), defaultdict(float)
    month_last, week_last = {}, {}
    for a in runs:
        m, w = a["date"][:7], _monday(a["date"])
        month[m] += a["km"]; week[w] += a["km"]
        month_last.setdefault(m, []).append((a["date"], month[m]))
        week_last.setdefault(w, []).append((a["date"], week[w]))
    for bid, km in (("month100", 100), ("month200", 200), ("month300", 300)):
        flag(bid, [next(d for d, c in v if c >= km) for v in month_last.values() if v[-1][1] >= km])
        prog[bid] = min(1, max(month.values(), default=0) / km)
    for bid, km in (("week30", 30), ("week50", 50), ("week80", 80)):
        flag(bid, [next(d for d, c in v if c >= km) for v in week_last.values() if v[-1][1] >= km])
        prog[bid] = min(1, max(week.values(), default=0) / km)

    # 配速
    for bid, sec in (("pace6", 360), ("pace5", 300), ("pace430", 270)):
        flag(bid, [a["date"] for a in runs if a["km"] >= 5 and 0 < a["pace"] <= sec])

    # 課表
    done = sorted({a["date"] for a in runs if plans.get(a["date"]) not in (None, "rest", "done", "strength")})
    for bid in ("plan10", "plan50", "plan100"):
        track(bid, [(d, 1) for d in done])
    weeks = defaultdict(lambda: [0, 0])
    for d, k in plans.items():
        if k not in (None, "rest", "done", "strength"):
            weeks[_monday(d)][0] += 1
            weeks[_monday(d)][1] += d in done
    this_week = today - timedelta(days=today.weekday())
    for bid, need in (("plan4w", 4), ("plan12w", 12)):
        cur = best = 0
        hit = None
        for wk in sorted(weeks):
            if wk >= this_week:
                break
            n, ok = weeks[wk]
            cur = cur + 1 if n and ok >= n else 0
            best = max(best, cur)
            if hit is None and cur >= need:
                hit = (wk + timedelta(days=6)).isoformat()
        best_of(bid, best, hit)

    # 規律
    days = sorted({a["date"] for a in runs})
    for bid, need in (("streak7", 7), ("streak14", 14), ("streak30", 30)):
        best_of(bid, *_streak_hit(days, need))
    per_week = defaultdict(set)
    for d in days:
        per_week[_monday(d)].add(d)
    for bid, need in (("week3x8", 8), ("week3x26", 26), ("week3x52", 52)):
        best = cur = 0
        hit = prev = None
        for wk in sorted(per_week):
            ok = len(per_week[wk]) >= 3
            cur = (cur + 1 if prev and wk - prev == timedelta(days=7) else 1) if ok else 0
            best, prev = max(best, cur), (wk if ok else None)
            if hit is None and cur >= need:
                hit = sorted(per_week[wk])[2]
        best_of(bid, best, hit)

    # 時段
    early = [(a["date"], 1) for a in runs if a["h"] is not None and a["h"] < 6]
    night = [(a["date"], 1) for a in runs if a["h"] is not None and a["h"] >= 21]
    track("early", early); track("early50", early); track("night", night); track("night50", night)
    track("lunch", [(a["date"], 1) for a in runs if a["h"] == 12])

    # 下雨天（出門那個小時的雨量）
    rain_ok, rain_days = None, []
    if weather and runs:
        prefs = db.get_prefs(user_id)
        from .ambient import DEFAULT_LAT, DEFAULT_LON
        hrs = rain_hours({a["date"] for a in runs}, float(prefs.get("weather_lat") or DEFAULT_LAT),
                         float(prefs.get("weather_lon") or DEFAULT_LON))
        rain_ok = bool(hrs)
        rain_days = [a["date"] for a in runs if a["date"] in hrs and a["h"] is not None and hrs[a["date"]][a["h"]] >= RAIN_MM]
    for bid in ("rain1", "rain", "rain20"):
        track(bid, [(d, 1) for d in rain_days])
    best_of("h_rain3", *_streak_hit(sorted(set(rain_days)), 3))

    # 爬升
    flag("climb300", [a["date"] for a in runs if (a.get("elevation_gain") or 0) >= 300])
    flag("climb600", [a["date"] for a in runs if (a.get("elevation_gain") or 0) >= 600])
    for bid in ("climb1k", "climb5k", "climb8848"):
        track(bid, [(a["date"], a.get("elevation_gain") or 0) for a in runs])

    # 交叉訓練
    of = lambda grp: [c for c in cross if c["sport_group"] == grp]  # noqa: E731
    for bid in ("gym20", "gym100"):
        track(bid, [(c["date"], 1) for c in of("gym")])
    for bid in ("swim1", "swim10", "swim50"):
        track(bid, [(c["date"], 1) for c in of("swim")])
    track("swimkm10", [(c["date"], (c.get("distance_m") or 0) / 1000) for c in of("swim")])
    for bid in ("bike100", "bike200", "bike1000"):
        track(bid, [(c["date"], (c.get("distance_m") or 0) / 1000) for c in of("bike")])
    flag("bikeone100", [c["date"] for c in of("bike") if (c.get("distance_m") or 0) >= 99000])
    track("calm10", [(c["date"], 1) for c in of("calm")])
    wk_sports = defaultdict(dict)   # 週一 → {運動: 最後一天}
    day_sports = defaultdict(set)
    for c in cross:
        wk_sports[_monday(c["date"])][c["sport_group"]] = c["date"]
        day_sports[c["date"]].add(c["sport_group"])
    for a in runs:
        wk_sports[_monday(a["date"])]["run"] = a["date"]
        day_sports[a["date"]].add("run")
    tri_wk = sorted(max(v[k] for k in ("swim", "bike", "run")) for v in wk_sports.values() if {"swim", "bike", "run"} <= set(v))
    track("tri", [(d, 1) for d in tri_wk]); track("tri10", [(d, 1) for d in tri_wk])
    flag("allround", [max(v[k] for k in ("swim", "bike", "run", "gym")) for v in wk_sports.values() if {"swim", "bike", "run", "gym"} <= set(v)])

    # 夥伴（等級、階段用今天的狀態；任務全完成看事件日期）
    t = today.isoformat()
    for bid, st in (("stage2", 1), ("stage3", 2), ("stage4", 3), ("stage5", 4)):
        best_of(bid, 1 if g.get("stage", 0) >= st else 0, t if g.get("stage", 0) >= st else None)
    for bid, lv in (("lv10", 10), ("lv20", 20), ("lv30", 30)):
        best_of(bid, min(g.get("level", 0), lv), t if g.get("level", 0) >= lv else None)
    allq = [e["date"] for e in g.get("events", []) if e.get("label") == "每週任務全部完成"]
    for bid in ("quest1", "quest4", "quest12"):
        track(bid, [(d, 1) for d in allq])

    # 隱藏版
    md = lambda a: a["date"][5:]  # noqa: E731
    flag("h_midnight", [a["date"] for a in runs if a["h"] is not None and a["h"] < 4])
    flag("h_newyear", [a["date"] for a in runs if md(a) == "01-01"])
    flag("h_xmas", [a["date"] for a in runs if md(a) == "12-25"])
    flag("h_fri13", [a["date"] for a in runs if a["date"][8:] == "13" and date.fromisoformat(a["date"]).weekday() == 4])
    flag("h_1111", [a["date"] for a in runs if md(a) == "11-11"])
    flag("h_leap", [a["date"] for a in runs if md(a) == "02-29"])
    cnt = defaultdict(int)
    for a in runs:
        cnt[a["date"]] += 1
    flag("h_double", [d for d, n in cnt.items() if n >= 2])
    flag("h_comeback", [b for a_, b in zip(days, days[1:]) if (date.fromisoformat(b) - date.fromisoformat(a_)).days > 30])
    long15 = sorted({a["date"] for a in runs if a["km"] >= 15})
    flag("h_iron2", [b for a_, b in zip(long15, long15[1:]) if (date.fromisoformat(b) - date.fromisoformat(a_)).days == 1])
    track("h_exact", [(a["date"], 1) for a in runs if a["km"] >= 1 and abs(a["distance_m"] - round(a["km"]) * 1000) <= 5])
    flag("h_slow", [a["date"] for a in runs if a["km"] >= 10 and a["pace"] > 480])
    wkend = defaultdict(set)
    for d in days:
        x = date.fromisoformat(d)
        if x.weekday() >= 5:
            wkend[x - timedelta(days=x.weekday() - 5)].add(x.weekday())
    track("h_weekend", [((k + timedelta(days=1)).isoformat(), 1) for k, v in wkend.items() if v == {5, 6}])
    flag("h_triday", [d for d, v in day_sports.items() if {"run", "bike", "swim"} <= v])

    # 收藏：解鎖的稱號數（不含收藏類本身）
    got = sorted(d for bid, d in when.items() if d)
    for bid in ("col10", "col30", "col60"):
        track(bid, [(d, 1) for d in got])

    out = []
    for bid, cat, name, desc, icon, tier, target in BADGES:
        unlocked = when.get(bid) is not None
        hint = HIDDEN.get(bid)
        if hint and not unlocked:      # 隱藏版：解鎖前不洩漏名稱和條件
            name, desc, icon = "？？？", f"隱藏稱號：{hint}", "lock"
        out.append({"id": bid, "cat": cat, "name": name, "desc": desc, "icon": icon, "tier": tier,
                    "target": target, "progress": round(min(prog.get(bid, 0), target), 1) if not (hint and not unlocked) else 0,
                    "unlocked": unlocked, "date": when.get(bid), "hidden": bool(hint)})
    title = db.get_prefs(user_id).get("title")
    if title and not any(b["id"] == title and b["unlocked"] for b in out):
        title = None
    return {"badges": out, "unlocked": sum(b["unlocked"] for b in out), "total": len(out),
            "hidden_total": len(HIDDEN), "hidden_unlocked": sum(b["unlocked"] for b in out if b["hidden"]),
            "title": title, "title_name": BY_ID[title][2] if title else None, "rain_data": rain_ok}

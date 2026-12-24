"""每日晨報與晚報。

晨報：以今天早上的安靜心率為主，搭配 HRV、睡眠、Body Battery、近 7 天活動量，判斷今天要照課表、減量還是休息。
晚報：今天的身體狀況（步數、熱量、壓力、電量）、今天的運動（含其他運動）、明天的課。
"""
from __future__ import annotations

import json
import logging
from datetime import date, datetime, timedelta
from statistics import mean

from . import coach, db, metrics, views
from .config import TZ
from .garmin_client import today_local
from .planner import WORKOUT_LABELS
from . import plan_tables as T

log = logging.getLogger("ic8.briefs")

HARD = set(WORKOUT_LABELS) - {"strides"}


def _avg(vals, need=3):
    vals = [v for v in vals if v is not None]
    return mean(vals) if len(vals) >= need else None


def _plan(user_id: int, ds: str) -> dict | None:
    r = db.q1("SELECT data FROM plan WHERE user_id=? AND date=?", (user_id, ds))
    return json.loads(r["data"]) if r else None


def _day_acts(user_id: int, ds: str) -> list[dict]:
    runs = db.q("SELECT * FROM activities WHERE user_id=? AND date=?", (user_id, ds))
    cross = db.q("SELECT * FROM cross_activities WHERE user_id=? AND date=?", (user_id, ds))
    out = [{"name": a.get("name") or "跑步", "label": "跑步", "group": "run", "minutes": round((a.get("duration_s") or 0) / 60),
            "km": round((a.get("distance_m") or 0) / 1000, 1), "avg_hr": a.get("avg_hr") and round(a["avg_hr"]), "_a": a, "_run": True}
           for a in runs]
    out += [{"name": a.get("name") or a.get("sport_label"), "label": a.get("sport_label") or "其他運動", "group": a.get("sport_group") or "other",
             "minutes": round((a.get("duration_s") or 0) / 60), "km": round((a.get("distance_m") or 0) / 1000, 1) or None,
             "avg_hr": a.get("avg_hr") and round(a["avg_hr"]), "_a": a, "_run": False} for a in cross]
    return out


def _loads(user_id: int, today: date):
    """每天的總負荷（跑步＋其他運動），以及計算用的靜止／最大心率。"""
    prefs = db.get_prefs(user_id)
    start = today - timedelta(days=60)
    acts = db.q("SELECT * FROM activities WHERE user_id=? AND date>=?", (user_id, start.isoformat()))
    cross = db.q("SELECT * FROM cross_activities WHERE user_id=? AND date>=?", (user_id, start.isoformat()))
    daily = db.q("SELECT * FROM daily WHERE user_id=? AND date>=? ORDER BY date", (user_id, start.isoformat()))
    loads = metrics.daily_loads(acts, daily, prefs, start, today, cross)
    rest, mx = metrics.estimate_rest_hr(daily), metrics.estimate_max_hr(acts, prefs)
    return loads, rest, mx, prefs


def _act_load(x, rest, mx, sex):
    a = x["_a"]
    return metrics.trimp(a.get("duration_s"), a.get("avg_hr"), rest, mx, sex) if x["_run"] else metrics.cross_trimp(a, rest, mx, sex)


def _ratio(loads: dict, today: date, include_today: bool):
    keys = sorted(k for k in loads if k <= today.isoformat())
    if not include_today:
        keys = [k for k in keys if k < today.isoformat()]
    if len(keys) < 35:
        return None
    last7 = sum(loads[k] for k in keys[-7:])
    prev28 = sum(loads[k] for k in keys[-35:-7]) / 4
    return round(last7 / prev28, 2) if prev28 > 0 else None


def _clean(acts):
    return [{k: v for k, v in x.items() if not k.startswith("_")} for x in acts]


def _series(user_id: int, a: dict) -> list:
    r = db.q1("SELECT data FROM activity_series WHERE user_id=? AND activity_id=?", (user_id, a["activity_id"]))
    return (json.loads(r["data"]).get("points") or []) if r else []


def run_eval(user_id: int, a: dict) -> tuple[dict, dict]:
    """一趟跑步的課型評分＋疲勞（晚報、晨報用；有快取的心率曲線才評得細）。"""
    from . import analysis
    plan = _plan(user_id, a["date"])
    prefs = db.get_prefs(user_id)
    mx = metrics.estimate_max_hr(db.q("SELECT max_hr FROM activities WHERE user_id=? AND max_hr IS NOT NULL", (user_id,)), prefs)
    mx = float(prefs.get("max_hr") or mx)
    rev = coach.review(user_id, a, _series(user_id, a), plan, mx, analysis.classify(a.get("avg_hr"), mx))
    return rev, coach.fatigue(user_id, a, rev, plan)


def _main_run(user_id: int, ds: str) -> dict | None:
    runs = db.q("SELECT * FROM activities WHERE user_id=? AND date=? ORDER BY distance_m DESC", (user_id, ds))
    return runs[0] if runs else None


def _yesterday_eval(user_id: int, yd: str) -> dict | None:
    a = _main_run(user_id, yd)
    if not a:
        return None
    try:
        rev, fat = run_eval(user_id, a)
    except Exception as e:
        log.warning("yesterday eval: %s", e)
        return None
    return {"title": (_plan(user_id, yd) or {}).get("title") or a.get("name") or "跑步", "score": rev.get("score"),
            "headline": rev.get("headline"), "fatigue": fat["level"], "fatigue_why": fat["why"][:2], "activity_id": a["activity_id"]}


def session_advice(user_id: int, plan: dict, ds: str) -> str:
    """狀態好的時候：針對今天這堂課給具體的提醒（配速、心率、該注意什麼）。"""
    k, title = plan["kind"], plan.get("title") or "跑步"
    km = plan.get("distance_km")
    main = coach._main_step(plan) or {}
    cap = plan.get("hr_cap") or main.get("hr_cap")
    pace = (f"{coach.fmt_pace(main['pace_hi'])}–{coach.fmt_pace(main['pace_lo'])}/km" if main.get("pace_hi") else None)
    nxt = None
    for i in range(1, 4):
        d2 = (date.fromisoformat(ds) + timedelta(days=i)).isoformat()
        p2 = _plan(user_id, d2)
        if p2 and p2.get("kind") in coach.QUALITY | {"long"}:
            nxt = (i, p2.get("title"))
            break
    g = coach.KIND_GROUP.get(k, "easy")
    if g == "easy":
        s = f"今天是 {km:g} 公里{title}，心率守在 {cap} 以下。" if km and cap else f"今天是{title}，放輕鬆跑。"
        if nxt:
            s += f"狀態好也別跑快，力氣留給{'明天' if nxt[0] == 1 else f'{nxt[0]} 天後'}的「{nxt[1]}」。"
        return s
    if g == "long":
        return f"今天長跑 {km:g} 公里：前半段刻意慢，心率守在 {cap} 以下，超過 75 分鐘記得帶水和補給。" if km and cap else f"今天長跑，前半段刻意慢。"
    if g == "tempo":
        return f"今天是「{title}」：主課配速 {pace}，心率上限 {cap}。狀態不錯照表練，感覺特別好也別超過配速上限，留到比賽。" if pace else f"今天是「{title}」，照表練。"
    if g == "intervals":
        return (f"今天是「{title}」：每趟 {pace}，重點是每一趟都一樣快，最後一趟還能維持就是剛好。熱身要做足 15 分鐘。" if pace
                else f"今天是「{title}」，熱身做足。")
    return f"今天是「{title}」：比賽配速 {pace}，練習記住這個速度的感覺和心率。" if pace else f"今天是「{title}」。"


# ───────────────────────────── 晨報 ─────────────────────────────

def morning(user_id: int, today: date | None = None) -> dict:
    today = today or today_local()
    ds, yd = today.isoformat(), (today - timedelta(days=1)).isoformat()
    rows = db.q("SELECT * FROM daily WHERE user_id=? AND date BETWEEN ? AND ? ORDER BY date",
                (user_id, (today - timedelta(days=35)).isoformat(), ds))
    by = {r["date"]: r for r in rows}
    t, y = by.get(ds) or {}, by.get(yd) or {}
    hist = [r for r in rows if r["date"] < ds]
    h7 = hist[-7:]

    points, reasons, metrics_rows = 0, [], []

    def row(key, label, unit, today_v, yest_v, base_v, verdict, text):
        metrics_rows.append({"key": key, "label": label, "unit": unit, "today": today_v, "yesterday": yest_v,
                             "baseline": None if base_v is None else round(base_v, 1), "verdict": verdict, "text": text})

    # 安靜心率：跟「你自己近 4 週的正常範圍」比（平均 ± 1 個標準差），不是只跟昨天比
    h28 = hist[-28:]
    rb = coach.band([r.get("rhr") for r in h28])
    rhr_base = rb["mean"] if rb else _avg([r.get("rhr") for r in h7])
    rhr = t.get("rhr")
    rng = f"平常 {round(rb['lo'])}–{round(rb['hi'])}" if rb else None
    if rhr:
        dv = rhr - rhr_base if rhr_base else 0
        dy = rhr - y["rhr"] if y.get("rhr") else 0
        recent = [r.get("rhr") for r in hist[-2:]] + [rhr]
        warn_at = rb and rb["mean"] + max(1.5 * rb["sd"], 3)     # 單日小幅波動不算，至少高 3 下
        rising = bool(rb) and all(v and v > rb["mean"] + max(rb["sd"], 2) for v in recent)
        if rhr_base and dv >= T.RHR_DELTA:      # 和排課引擎的停損規則用同一個門檻
            points += 2
            v, txt = "bad", f"比平常高 {round(dv)} 下（{rng or '近期平均 ' + str(round(rhr_base))}）。常見原因是還沒從訓練恢復、睡不好、喝酒或快感冒。"
        elif rb and (rhr >= warn_at or rising):
            points += 2 if rising else 1
            v = "bad" if rising else "warn"
            txt = (f"連續 3 天高於你的正常範圍（{rng}），疲勞在累積。" if rising
                   else f"高於你的正常範圍（{rng}），身體有點疲勞。")
        elif not rb and rhr_base and dv >= 4:
            points += 1
            v, txt = "warn", f"比平常高 {round(dv)} 下，身體有點疲勞。"
        elif rb and rhr < rb["lo"]:
            v, txt = "good", f"低於你的正常範圍（{rng}），恢復得不錯。"
        else:
            v, txt = "ok", f"在你的正常範圍內（{rng}）。" if rng else "在平常的範圍內。"
        if dy >= 5 and v in ("ok", "good"):
            points += 1
            txt += f" 不過比昨天一下子高了 {round(dy)} 下。"
            v = "warn"
        row("rhr", "安靜心率", "bpm", rhr, y.get("rhr"), rhr_base, v, txt)
        metrics_rows[-1]["range"] = [rb["lo"], rb["hi"]] if rb else None
        reasons.append(f"安靜心率 {round(rhr)}（{rng}）" if rng else f"安靜心率 {round(rhr)}")
    else:
        row("rhr", "安靜心率", "bpm", None, y.get("rhr"), rhr_base, "none",
            "今天的安靜心率還沒同步。手錶要先同步到手機的 Garmin Connect，這裡才抓得到。")

    # HRV：看「7 天平均」有沒有掉出正常範圍（單日 HRV 起伏很大，趨勢比單日可靠）
    hb = coach.band([r.get("hrv_avg") for r in h28], k=0.5)
    hrv_base = hb["mean"] if hb else _avg([r.get("hrv_avg") for r in h7])
    if t.get("hrv_avg") and hrv_base:
        last7 = [r.get("hrv_avg") for r in hist[-6:]] + [t["hrv_avg"]]
        roll = _avg(last7, need=4)
        sd = hb["sd"] if hb else hrv_base * 0.1
        z = (t["hrv_avg"] - hrv_base) / sd
        low_trend = bool(hb and roll and roll < hb["lo"])
        if z <= -1.5 and low_trend:
            points += 2
            v, txt = "bad", f"昨晚 {round(t['hrv_avg'])}，7 天平均 {round(roll)} 也低於你的正常範圍（{round(hb['lo'])}–{round(hb['hi'])}），自律神經還在疲勞狀態。"
        elif z <= -1.5 or low_trend:
            points += 1
            v, txt = "warn", (f"7 天平均 {round(roll)} 低於你的正常範圍（{round(hb['lo'])}–{round(hb['hi'])}），恢復變慢了。" if low_trend
                              else "昨晚比平常低不少；單一天的 HRV 起伏大，明天再看一次。")
        elif z >= 1:
            v, txt = "good", "比平常高，恢復得不錯。"
        else:
            v, txt = "ok", (f"7 天平均在你的正常範圍內（{round(hb['lo'])}–{round(hb['hi'])}）。" if hb else "在平常的範圍內。")
        row("hrv", "昨晚 HRV", "ms", t["hrv_avg"], y.get("hrv_avg"), hrv_base, v, txt)
        metrics_rows[-1]["range"] = [hb["lo"], hb["hi"]] if hb else None
    elif t.get("hrv_status") in ("LOW", "POOR"):
        points += 1
        row("hrv", "HRV 狀態", "", t["hrv_status"], y.get("hrv_status"), None, "warn", "Garmin 判定 HRV 偏低。")

    # 睡眠
    sc, hrs = t.get("sleep_score"), t.get("sleep_hours")
    if sc or hrs:
        bad = (sc is not None and sc < 40) or (hrs is not None and hrs < 4.5)
        warn = (sc is not None and sc < 55) or (hrs is not None and hrs < 5.5)
        points += 2 if bad else 1 if warn else 0
        v = "bad" if bad else "warn" if warn else "good" if (sc or 0) >= 80 else "ok"
        txt = {"bad": "睡得很少或很差，今天別勉強。", "warn": "睡得不太夠。", "good": "睡得很好。", "ok": "睡眠普通。"}[v]
        row("sleep", "睡眠", "分" if sc else "小時", sc if sc else hrs, y.get("sleep_score") if sc else y.get("sleep_hours"),
            _avg([r.get("sleep_score") if sc else r.get("sleep_hours") for r in h7]), v,
            txt + (f"（{hrs} 小時）" if sc and hrs else ""))

    # Body Battery（早上的電量）
    bb = t.get("bb_now") if t.get("bb_now") is not None else t.get("body_battery")
    if bb is not None:
        if bb < 30:
            points += 2
            v, txt = "bad", "電量很低，睡眠沒有把電充回來。"
        elif bb < 50:
            points += 1
            v, txt = "warn", "電量偏低。"
        else:
            v, txt = ("good" if bb >= 75 else "ok"), ("電量充足。" if bb >= 75 else "電量普通。")
        row("bb", "Body Battery", "", bb, y.get("bb_now") or y.get("body_battery"), None, v, txt)

    # 昨天的運動與近 7 天活動量
    loads, rest, mx, prefs = _loads(user_id, today)
    sex = prefs.get("sex", "M")
    yacts = _day_acts(user_id, yd)
    for x in yacts:
        x["load"] = round(_act_load(x, rest, mx, sex))
    ratio = _ratio(loads, today, include_today=False)
    vol = views.load_verdict(ratio)
    if ratio and ratio > 1.5:
        points += 1
    hist_loads = [loads[k] for k in sorted(loads) if k < ds][-28:]
    nonzero = [v for v in hist_loads if v > 0]
    y_load = sum(x["load"] for x in yacts)
    big_day = bool(nonzero) and y_load > 1.8 * mean(nonzero) and y_load > 80

    have = sum(1 for r in metrics_rows if r["verdict"] != "none")
    y_eval = _yesterday_eval(user_id, yd)
    if y_eval and y_eval["fatigue"] == "high":
        points += 1
    ck = db.q1("SELECT feeling, pain, sore FROM checkins WHERE user_id=? AND date=?", (user_id, ds)) or {}
    if ck.get("feeling") and ck["feeling"] <= 2:      # 自己填的感覺也算進來
        points += 2 if ck["feeling"] == 1 else 1
    sore = ck.get("sore") or 0
    if sore >= 2:                                     # 肌肉很痠：至少減量
        points = max(points + 2, 2)
    level = "go" if points <= 1 else "reduce" if points <= 4 else "rest"
    # 排課引擎的停損（晨間心率連續 3 天偏高、疼痛、心率漂移）優先：已經觸發就至少減量
    meta = db.q1("SELECT data FROM plan_meta WHERE user_id=?", (user_id,))
    stoploss = (json.loads(meta["data"]).get("stoploss") or []) if meta else []
    engine_rule = next((s for s in stoploss if s.get("rule") in ("rhr", "pain", "drift")), None)
    if engine_rule and level == "go":
        level = "reduce"

    if ck.get("pain") and level == "go":
        level = "reduce"

    plan = _plan(user_id, ds)
    run_today = plan and plan.get("kind") not in (None, "rest", "done", "strength", "event", "race")
    suggestion, options = None, []
    if plan and plan.get("kind") == "done":
        advice = "今天已經跑過了，好好恢復。"
    elif not run_today:
        advice = "今天本來就是休息日。" + (
            "你填了肌肉痠，休息日菜單已經換成 15 分鐘的動態恢復，輕鬆動一動比完全不動舒服。" if sore
            else "身體有點累，連散步都放輕鬆就好。" if level != "go" else "想動的話散步或做 10 分鐘伸展就好。")
    else:
        title = plan.get("title") or "跑步"
        if level == "go":
            advice = session_advice(user_id, plan, ds)
            if points == 1 and plan["kind"] in coach.QUALITY:
                advice += " 有一項指標偏低，熱身時腿還是很沉的話，主課就少跑一兩趟。"
                options = coach.day_options(user_id, ds, "trim", plan)
        else:
            options = coach.day_options(user_id, ds, "rest" if level == "rest" else "reduce", plan)
            if sore >= 2:
                options = coach._with_active(options, ds)
            first = options[0] if options else None
            advice = (f"今天建議{first['label']}：{first['detail']}" if first else f"「{title}」今天放輕鬆。")
            if sore >= 2:
                advice = "你填了肌肉很痠，" + advice + " 不想跑的話，也可以改成不跑的動態恢復。"
            if first and first["apply"]["type"] == "override":
                ap = first["apply"]
                suggestion = {"kind": ap["kind"], "km": ap.get("km"), "minutes": None,
                              "title": {"rest": "休息", "recovery": "恢復跑", "easy": "輕鬆跑", "long": "縮短的長跑"}.get(ap["kind"], first["label"])}
        if engine_rule and level != "go":
            advice += f"（排課引擎也偵測到：{engine_rule.get('title')}）"

    headline = {"go": "狀態不錯，可以照課表練", "reduce": "有點疲勞，今天建議減量", "rest": "身體需要恢復，今天建議休息"}[level]
    if have < 2:
        headline = "資料還不夠，先參考就好"
    notes = []
    if big_day:
        notes.append(f"昨天的運動量是平常的 {round(y_load / mean(nonzero), 1)} 倍。")
    if vol:
        notes.append(f"近 7 天活動量{vol['label']}（平常的 {round(ratio * 100)}%）。")
    manual = (db.q1("SELECT provider FROM users WHERE id=?", (user_id,)) or {}).get("provider") == "manual"
    if not rhr:
        notes.append("沒有手錶時，晨報看你填的身體狀況；每天早上填一下就好。" if manual else "同步到安靜心率後，晨報會自動更新。")
    if sore >= 2:
        headline = "肌肉很痠，今天以恢復為主"

    return {"kind": "morning", "date": ds, "level": level, "headline": headline, "advice": advice, "suggestion": suggestion, "sore": sore, "manual": manual,
            "options": options, "checked_in": bool(ck.get("feeling")), "yesterday_eval": y_eval,
            "points": points, "metrics": metrics_rows, "yesterday_acts": _clean(yacts), "volume": vol, "ratio": ratio,
            "notes": notes, "plan": plan and {k: plan.get(k) for k in ("kind", "title", "minutes", "intensity", "distance_km")},
            "has_rhr": bool(rhr), "engine_rule": engine_rule and {"rule": engine_rule.get("rule"), "title": engine_rule.get("title"),
                                                                   "action": engine_rule.get("action")}, "generated_at": datetime.now(TZ).isoformat(timespec="minutes")}


# ───────────────────────────── 晚報 ─────────────────────────────

def evening(user_id: int, today: date | None = None, now: datetime | None = None) -> dict:
    now = now or datetime.now(TZ)
    today = today or now.date()
    ds = today.isoformat()
    rows = db.q("SELECT * FROM daily WHERE user_id=? AND date BETWEEN ? AND ? ORDER BY date",
                (user_id, (today - timedelta(days=28)).isoformat(), ds))
    by = {r["date"]: r for r in rows}
    t = by.get(ds) or {}
    hist = [r for r in rows if r["date"] < ds]
    loads, rest, mx, prefs = _loads(user_id, today)
    sex = prefs.get("sex", "M")

    acts = _day_acts(user_id, ds)
    for x in acts:
        x["load"] = round(_act_load(x, rest, mx, sex))
    day_load = sum(x["load"] for x in acts)
    nonzero = [loads[k] for k in sorted(loads) if k < ds and loads[k] > 0][-28:]
    typical = mean(nonzero) if nonzero else None

    items = []

    def item(key, label, value, unit, verdict, text):
        items.append({"key": key, "label": label, "value": value, "unit": unit, "verdict": verdict, "text": text})

    steps, goal = t.get("steps"), t.get("steps_goal") or prefs.get("step_goal") or 8000
    if steps is not None:
        pct = steps / goal if goal else 0
        item("steps", "步數", round(steps), "步", "good" if pct >= 1 else "ok" if pct >= 0.6 else "warn",
             f"目標 {round(goal)} 步，完成 {round(pct * 100)}%。")
    if t.get("active_kcal") is not None:
        item("kcal", "活動熱量", round(t["active_kcal"]), "kcal", "ok", f"平常約 {round(_avg([r.get('active_kcal') for r in hist]) or 0)} kcal。")
    if t.get("stress_avg") is not None:
        s = t["stress_avg"]
        item("stress", "平均壓力", round(s), "", "bad" if s >= 50 else "warn" if s >= 38 else "good",
             "壓力偏高，睡前放鬆一下。" if s >= 50 else "壓力中等。" if s >= 38 else "壓力不高。")
    bb_now = t.get("bb_now")
    if bb_now is not None:
        item("bb", "目前電量", round(bb_now), "", "bad" if bb_now < 25 else "warn" if bb_now < 40 else "good",
             f"今天最高 {round(t['body_battery'])}、最低 {round(t['bb_low'])}。" if t.get("body_battery") and t.get("bb_low") is not None else "")
    elif t.get("body_battery") is not None:
        item("bb", "今天最高電量", round(t["body_battery"]), "", "ok", "")

    if day_load:
        rel = day_load / typical if typical else None
        v = "bad" if rel and rel > 2 else "warn" if rel and rel > 1.4 else "ok"
        item("load", "今天運動負荷", day_load, "", v,
             (f"是你運動日平均的 {round(rel * 100)}%。" if rel else "") + ("今天練得比較重，晚餐補足碳水和蛋白質。" if v != "ok" else ""))

    ratio = _ratio(loads, today, include_today=True)
    vol = views.load_verdict(ratio)

    plan = _plan(user_id, ds)
    ran = any(x["_run"] for x in acts)
    # 晚報時間還沒到：只是「到目前為止」的狀況，不下「今天消耗很大」這種結論
    h, mi = _hm(prefs.get("brief_evening"), "21:30")
    preliminary = today == now.date() and (now.hour, now.minute) < (h, mi)
    plan_txt = None
    if plan and plan.get("kind") not in (None, "rest"):
        if ran or plan.get("kind") == "done":
            plan_txt = f"今天的課「{plan.get('title')}」已完成。"
        elif preliminary:
            plan_txt = f"今天的課「{plan.get('title')}」還沒跑，時間到了再出門就好。"
        else:
            plan_txt = f"今天的課「{plan.get('title')}」沒跑到，課表會自動重排，不用硬補。"
    tomorrow = _plan(user_id, (today + timedelta(days=1)).isoformat())
    # 今天有跑：用跑後報告同一套規則評這堂課、估疲勞，必要時建議明天怎麼改
    session, fat = None, None
    main_run = _main_run(user_id, ds)
    if main_run:
        try:
            rev, fat = run_eval(user_id, main_run)
            session = {"activity_id": main_run["activity_id"], "title": (plan or {}).get("title") or main_run.get("name") or "跑步",
                       "score": rev.get("score"), "headline": rev.get("headline"), "group": rev.get("group"),
                       "improve": rev.get("improve", [])[:2]}
        except Exception as e:
            log.warning("evening run eval: %s", e)
    rpe = (db.q1("SELECT rpe FROM checkins WHERE user_id=? AND date=?", (user_id, ds)) or {}).get("rpe")


    tips = []
    heavy_day = bool(typical) and day_load > 1.8 * typical
    tired_today = (bb_now is not None and bb_now < 30) or heavy_day
    week_heavy = bool(vol) and vol["level"] in ("warn", "bad")
    tired = tired_today or week_heavy
    sleep_goal = prefs.get("sleep_goal") or 8
    tips.append(f"今晚目標睡滿 {sleep_goal} 小時" + ("，比平常早 30 分鐘上床。" if tired else "。"))
    if fat and fat.get("advice"):
        tips.append(fat["advice"])
    elif tomorrow and tomorrow.get("kind") in HARD | {"long", "race_pace"}:
        if tired:
            tips.append(f"明天是「{tomorrow.get('title')}」。今天比較累，明早晨報會看安靜心率決定要不要減量。")
        else:
            tips.append(f"明天是「{tomorrow.get('title')}」，今晚吃好睡好，明天就能練得到位。")
    elif tomorrow and tomorrow.get("kind") not in (None, "rest"):
        tips.append(f"明天是「{tomorrow.get('title')}」（{tomorrow.get('minutes')} 分），輕鬆跑就好。")
    else:
        tips.append("明天休息，讓身體吸收這幾天的訓練。")
    if t.get("stress_avg") and t["stress_avg"] >= 50:
        tips.append("今天壓力偏高，睡前少看螢幕、做幾分鐘深呼吸。")

    # 等級只看「今天」：電量和今天的運動量。這週累積偏多另外說，不算成今天的消耗
    level = "bad" if (bb_now is not None and bb_now < 20) or (typical and day_load > 2.5 * typical) else "warn" if tired_today else "good"
    if preliminary:
        headline = f"到 {now.strftime('%H:%M')} 為止" + {"good": "狀況穩定", "warn": "有點累了，下午別太操", "bad": "消耗不少，接下來放輕鬆"}[level]
    else:
        headline = {"good": "今天的身體狀況穩定", "warn": "今天有點累，今晚好好恢復", "bad": "今天消耗很大，今晚優先休息"}[level]
    if week_heavy and level == "good":
        headline += "，但這週累積偏多"

    return {"kind": "evening", "date": ds, "level": level, "headline": headline, "items": items, "acts": _clean(acts),
            "day_load": day_load, "volume": vol, "ratio": ratio, "plan_text": plan_txt,
            "tomorrow": tomorrow and {k: tomorrow.get(k) for k in ("kind", "title", "minutes", "intensity")},
            "tips": tips, "preliminary": preliminary, "evening_time": f"{h:02d}:{mi:02d}",
            "session": session, "fatigue": fat and {k: fat[k] for k in ("level", "label", "why", "advice", "options", "tomorrow_date")},
            "rpe": rpe,
            "generated_at": datetime.now(TZ).isoformat(timespec="minutes")}


# ───────────────────────────── 儲存、排程、推播 ─────────────────────────────

BUILDERS = {"morning": morning, "evening": evening}   # weekly 另外加在檔案最後


def build_and_save(user_id: int, kind: str, today: date | None = None, now: datetime | None = None) -> dict:
    data = BUILDERS[kind](user_id, today, now) if kind in ("evening", "weekly") else BUILDERS[kind](user_id, today)
    stamp = (now or datetime.now(TZ)).isoformat(timespec="seconds")
    with db.tx() as c:
        c.execute("INSERT INTO briefs(user_id, date, kind, data, created_at, pushed) VALUES(?,?,?,?,?,0) "
                  "ON CONFLICT(user_id, date, kind) DO UPDATE SET data=excluded.data, created_at=excluded.created_at",
                  (user_id, data["date"], kind, json.dumps(data, ensure_ascii=False), stamp))
    return data


def get(user_id: int, kind: str, ds: str | None = None) -> dict | None:
    r = db.q1("SELECT data FROM briefs WHERE user_id=? AND date=? AND kind=?", (user_id, ds or today_local().isoformat(), kind))
    return json.loads(r["data"]) if r else None


def push_text(b: dict) -> tuple[str, str]:
    if b["kind"] == "morning":
        rhr = next((m for m in b["metrics"] if m["key"] == "rhr"), None)
        head = f"晨報：{b['headline']}"
        body = (f"安靜心率 {round(rhr['today'])}" + (f"（平常 {round(rhr['baseline'])}）" if rhr.get("baseline") else "") + "。"
                if rhr and rhr.get("today") else "") + b["advice"]
        return head, body
    acts = "、".join(f"{a['label']} {a['minutes']} 分" for a in b["acts"]) or "今天沒有運動紀錄"
    return f"晚報：{b['headline']}", f"{acts}。{b['tips'][0]}"


def _hm(s: str, default: str):
    try:
        h, m = (int(x) for x in (s or default).split(":"))
        return h, m
    except ValueError:
        h, m = (int(x) for x in default.split(":"))
        return h, m


def tick(now: datetime | None = None, do_sync=None, do_push=None):
    """排程每 10 分鐘跑一次：時間到了就同步、產生報告、推播。

    晨報要等到抓得到「今天的安靜心率」才推（手錶要先同步到手機）。最多等 3 小時，之後就用現有資料推。
    錯過太久（超過 4 小時）的報告只產生、不推播，避免半夜收到晨報。"""
    from . import push, sync

    now = now or datetime.now(TZ)
    do_sync = do_sync or sync.sync_user
    do_push = do_push or push.send
    ds = now.date().isoformat()
    for u in db.q("SELECT id FROM users WHERE provider IN ('garmin','demo','apple','manual')"):
        uid = u["id"]
        prefs = db.get_prefs(uid)
        if not prefs.get("brief_enabled", True):
            continue
        jobs = [("morning", "brief_morning", "07:30"), ("evening", "brief_evening", "21:30")]
        if now.weekday() == 6 and prefs.get("weekly_review", True):
            jobs.append(("weekly", "brief_weekly", "20:30"))
        for kind, key, default in jobs:
            h, m = _hm(prefs.get(key), default)
            due = now.replace(hour=h, minute=m, second=0, microsecond=0)
            if now < due:
                continue
            row = db.q1("SELECT created_at, pushed FROM briefs WHERE user_id=? AND date=? AND kind=?", (uid, ds, kind))
            if row and row["pushed"]:
                continue
            if row and timedelta(0) <= now - datetime.fromisoformat(row["created_at"]) < timedelta(minutes=25):
                continue   # 剛剛才試過，等下一輪
            try:
                do_sync(uid)
            except Exception as e:
                log.warning("報告前同步失敗 user=%s: %s", uid, e)
            data = build_and_save(uid, kind, now.date(), now)
            late = now - due > timedelta(hours=4)
            waiting = kind == "morning" and not data.get("has_rhr") and now - due < timedelta(hours=3)
            if waiting and not late:
                continue
            if not late:
                from . import game, pet_voice
                title, body = pet_voice.push_text(data, game.compute(uid)["character"])
                try:
                    do_push(uid, title, body, f"/#/brief/{kind}")
                except Exception as e:
                    log.warning("推播失敗 user=%s: %s", uid, e)
            with db.tx() as c:
                c.execute("UPDATE briefs SET pushed=1 WHERE user_id=? AND date=? AND kind=?", (uid, ds, kind))


# ───────────────────────────── 每週回顧 ─────────────────────────────

def review_week(today: date) -> date:
    """週日看這一週；其他天看上一個完整的週。回傳週一。"""
    w0 = today - timedelta(days=today.weekday())
    return w0 if today.weekday() == 6 else w0 - timedelta(days=7)


def _runs(user_id, a, b):
    return db.q("SELECT * FROM activities WHERE user_id=? AND date BETWEEN ? AND ? ORDER BY date", (user_id, a, b))


def weekly(user_id: int, today: date | None = None, now: datetime | None = None) -> dict:
    from . import game, strength

    now = now or datetime.now(TZ)
    today = today or now.date()
    w0 = review_week(today)
    w6 = w0 + timedelta(days=6)
    a, b = w0.isoformat(), w6.isoformat()
    runs = _runs(user_id, a, b)
    prev = _runs(user_id, (w0 - timedelta(days=7)).isoformat(), (w0 - timedelta(days=1)).isoformat())
    four = _runs(user_id, (w0 - timedelta(days=28)).isoformat(), (w0 - timedelta(days=1)).isoformat())
    km = lambda rs: round(sum((r.get("distance_m") or 0) for r in rs) / 1000, 1)  # noqa: E731
    mins = lambda rs: round(sum((r.get("duration_s") or 0) for r in rs) / 60)       # noqa: E731
    this_km, prev_km, avg4 = km(runs), km(prev), round(km(four) / 4, 1)

    plans = {r["date"]: json.loads(r["data"]) for r in db.q(
        "SELECT date, data FROM plan WHERE user_id=? AND date BETWEEN ? AND ?", (user_id, a, b))}
    planned = [ds for ds, p in plans.items() if p.get("kind") not in (None, "rest")]
    ran_days = {r["date"] for r in runs}
    done = [ds for ds in planned if ds in ran_days]

    # 本週亮點：最長的一趟、最快的一趟（3 公里以上）
    longest = max(runs, key=lambda r: r.get("distance_m") or 0, default=None)
    paced = [r for r in runs if (r.get("distance_m") or 0) >= 3000 and r.get("duration_s")]
    fastest = min(paced, key=lambda r: r["duration_s"] / r["distance_m"], default=None)

    def pace(r):
        s = r["duration_s"] / (r["distance_m"] / 1000)
        return f"{int(s // 60)}'{int(s % 60):02d}\""

    cross = db.q("SELECT * FROM cross_activities WHERE user_id=? AND date BETWEEN ? AND ?", (user_id, a, b))
    sports: dict[str, int] = {}
    for c in cross:
        sports[c.get("sport_label") or "其他運動"] = sports.get(c.get("sport_label") or "其他運動", 0) + round((c.get("duration_s") or 0) / 60)

    st_done = strength.done_dates(user_id, a, b)
    rest_days = [ds for ds in (w0 + timedelta(days=i) for i in range(7)) if ds.isoformat() not in ran_days]
    daily = {r["date"]: r for r in db.q("SELECT date, rhr FROM daily WHERE user_id=? AND date BETWEEN ? AND ?",
                                         (user_id, (w0 - timedelta(days=7)).isoformat(), b))}
    rhr_this = _avg([daily.get((w0 + timedelta(days=i)).isoformat(), {}).get("rhr") for i in range(7)], 3)
    rhr_prev = _avg([daily.get((w0 - timedelta(days=7 - i)).isoformat(), {}).get("rhr") for i in range(7)], 3)

    loads, *_ = _loads(user_id, w6)
    ratio = _ratio(loads, w6, include_today=True)
    vol = views.load_verdict(ratio)

    g = game.compute(user_id)
    xp_week = sum(x for d, x in g.get("xp_by_day", {}).items() if a <= d <= b)

    # 下週：從現在的排程抓下週一到週日
    from . import sync
    n0, n6 = w6 + timedelta(days=1), w6 + timedelta(days=7)
    nxt_days = [d for d in sync.replan(user_id)["plan"]["days"] if n0.isoformat() <= d["date"] <= n6.isoformat()]
    stored = {r["date"]: json.loads(r["data"]) for r in db.q(
        "SELECT date, data FROM plan WHERE user_id=? AND date BETWEEN ? AND ?", (user_id, n0.isoformat(), n6.isoformat()))}
    for ds, p in stored.items():
        if not any(d["date"] == ds for d in nxt_days):
            nxt_days.append(p)
    nxt_runs = [d for d in nxt_days if d.get("kind") not in (None, "rest", "done")]
    key = [f"{['週一','週二','週三','週四','週五','週六','週日'][date.fromisoformat(d['date']).weekday()]} {d.get('title')}"
           for d in sorted(nxt_runs, key=lambda d: d["date"]) if d.get("intensity") in ("hard", "moderate", "race") or d.get("kind") == "long"]

    rate = round(len(done) / len(planned) * 100) if planned else None
    if not runs:
        level, headline = "warn", "這週沒有跑步紀錄"
    elif rate is not None and rate >= 80 and (not vol or vol["level"] in ("ok", "low")):
        level, headline = "good", "這週練得很扎實"
    elif vol and vol["level"] in ("warn", "bad"):
        level, headline = "warn", "這週量衝太快，下週收一點"
    elif rate is not None and rate < 50:
        level, headline = "warn", "這週課表完成不到一半"
    else:
        level, headline = "good", "這週穩穩前進"

    key_sessions = []
    for r in runs:
        pk = (_plan(user_id, r["date"]) or {})
        if pk.get("kind") in coach.QUALITY | {"long"}:
            try:
                rev, _ = run_eval(user_id, r)
                key_sessions.append({"date": r["date"], "title": pk.get("title"), "score": rev.get("score"), "id": r["activity_id"]})
            except Exception as e:
                log.warning("weekly session eval: %s", e)
    try:
        progress = coach.goal_progress(user_id)
    except Exception:
        progress = None

    return {
        "kind": "weekly", "date": b, "week_start": a, "level": level, "headline": headline,
        "sessions": key_sessions, "progress": progress,
        "run": {"count": len(runs), "km": this_km, "minutes": mins(runs), "prev_km": prev_km, "avg4_km": avg4,
                "change": round((this_km - prev_km) / prev_km * 100) if prev_km else None},
        "plan": {"planned": len(planned), "done": len(done), "rate": rate},
        "longest": longest and (longest.get("distance_m") or 0) > 0 and {"id": longest["activity_id"], "date": longest["date"],
                                                                         "km": round(longest["distance_m"] / 1000, 1)},
        "fastest": fastest and {"id": fastest["activity_id"], "date": fastest["date"], "km": round(fastest["distance_m"] / 1000, 1),
                                "pace": pace(fastest)},
        "others": [{"label": k, "minutes": v} for k, v in sorted(sports.items(), key=lambda kv: -kv[1])],
        "strength": {"done": len(st_done), "rest_days": len(rest_days)},
        "rhr": {"this": rhr_this and round(rhr_this, 1), "prev": rhr_prev and round(rhr_prev, 1)},
        "volume": vol, "ratio": ratio, "xp": xp_week, "level_now": g["level"],
        "next": {"runs": len(nxt_runs), "minutes": round(sum(d.get("minutes") or 0 for d in nxt_runs)), "key": key[:4],
                 "label": "這週" if today >= n0 else "下週"},
        "sunday": today.weekday() == 6,
        "generated_at": datetime.now(TZ).isoformat(timespec="minutes"),
    }


BUILDERS["weekly"] = weekly

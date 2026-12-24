"""角色養成：用跑步里程、PB、照課表完成、連續訓練週賺經驗值，讓像素角色升級進化。

經驗值完全從跑步紀錄「重算」出來（不另外存累計值），所以：
- 補同步到舊資料、刪除重複活動，都會自動修正，不會有灌水或少算
- 換角色不會失去等級
"""
from __future__ import annotations

import json
from collections import defaultdict
from datetime import date, timedelta

from . import db
from .garmin_client import today_local

from .config import WEB_DIR

# 角色清單來自 web/characters/manifest.json：之後新增角色只要放圖片＋改 manifest，不用改程式
_MANIFEST = json.loads((WEB_DIR / "characters" / "manifest.json").read_text(encoding="utf-8"))
SPECIES = {s["id"]: {"name": s["name"], "blurb": s["blurb"], "stages": [st["name"] for st in s["stages"]]}
           for s in _MANIFEST["species"]}
STAGE_LEVELS = _MANIFEST["stage_levels"]  # 進入各階段的等級

XP_PER_KM = 10
XP_PLANNED = 20
XP_STREAK_WEEK = 50           # 一週跑滿 3 次
PB_XP = {"1k": 80, "1mi": 80, "5k": 150, "10k": 200, "half": 300, "full": 500, "longest": 100}
FIRST_XP = {"5k": 100, "10k": 150, "half": 250, "full": 400}
RECORD_LABEL = {"1k": "1 公里", "1mi": "1 英里", "5k": "5 公里", "10k": "10 公里",
                "half": "半程馬拉松", "full": "全程馬拉松", "longest": "最長距離"}
RECORD_M = {"1k": 1000, "1mi": 1609.34, "5k": 5000, "10k": 10000, "half": 21097.5, "full": 42195}


def xp_for_level(level: int) -> int:
    """升到 level 需要的累計經驗值。Lv4≈45 km、Lv9≈250 km、Lv16≈800 km、Lv25≈2000 km（含獎勵會更快）。"""
    return 40 * level * (level - 1)


def level_from_xp(xp: int) -> int:
    lv = 1
    while xp >= xp_for_level(lv + 1):
        lv += 1
    return lv


def stage_for_level(level: int) -> int:
    return max(i for i, lv in enumerate(STAGE_LEVELS) if level >= lv)


def derive_records(acts: list[dict]) -> list[dict]:
    """沒有 Garmin PB 資料時（範例模式），用整趟平均配速估算各距離成績。"""
    out = []
    best: dict[str, float] = {}
    for a in sorted(acts, key=lambda a: a.get("start_local") or a["date"]):
        dist, dur = a.get("distance_m") or 0, a.get("duration_s") or 0
        if dist <= 0 or dur <= 0:
            continue
        cands = {k: dur * m / dist for k, m in RECORD_M.items() if dist >= m * 0.995}
        cands["longest"] = dist
        for k, v in cands.items():
            better = k not in best or (v > best[k] if k == "longest" else v < best[k] - 0.5)
            if better:
                best[k] = v
                out.append({"rtype": k, "value": v, "activity_id": a["activity_id"], "date": a["date"]})
    return out


def records_for(user_id: int, acts: list[dict]) -> tuple[list[dict], str]:
    rows = db.q("SELECT rtype, value, activity_id, date FROM records WHERE user_id=? ORDER BY date", (user_id,))
    if rows:
        return rows, "garmin"
    return derive_records(acts), "estimate"


HATCH_GIFT_RATE = 0.10
HATCH_GIFT_CAP = 400          # 孵化禮上限（Lv4 需要 480），第一次進化還是要自己跑出來


RUN_KINDS_SKIP = (None, "rest", "done", "strength")
QUEST_XP = 30
QUEST_ALL_XP = 40            # 三個都完成的額外獎勵


def _plan_km(p: dict | None) -> float:
    return float((p or {}).get("distance_km") or 0)


def weekly_quests(week_start: date, today: date, acts: list[dict], plans: dict, planned_done: set) -> list[dict]:
    """每週三個小任務，依那週的課表產生：照課表完成幾次、累積公里、長跑（沒有長跑課就改成好好休息一天）。
    回傳每個任務的進度和完成日；完成日拿來當經驗值事件的日期。"""
    days = [(week_start + timedelta(days=i)).isoformat() for i in range(7)]
    wk_acts = sorted([a for a in acts if days[0] <= a["date"] <= days[-1] and (a.get("distance_m") or 0) > 0],
                     key=lambda a: (a["date"], a.get("start_local") or ""))
    run_days = [d for d in days if (plans.get(d) or {}).get("kind") not in RUN_KINDS_SKIP]
    quests = []

    # 1. 照課表完成 N 次（沒有課表就是跑 2 次）
    n = min(len(run_days), 4) if run_days else 2
    done_days = sorted(d for d in planned_done if d in days) if run_days else sorted({a["date"] for a in wk_acts})
    quests.append({"key": "plan", "icon": "check", "title": f"照課表完成 {n} 次" if run_days else "這週跑 2 次",
                   "target": n, "progress": min(len(done_days), n), "unit": "次",
                   "done_on": done_days[n - 1] if len(done_days) >= n else None})

    # 2. 本週累積 X 公里（課表總量的八成，至少 5 公里）
    plan_total = sum(_plan_km(plans.get(d)) for d in run_days)
    target = max(5, round(plan_total * 0.8)) if plan_total else 10
    cum, done_on = 0.0, None
    for a in wk_acts:
        cum += (a.get("distance_m") or 0) / 1000
        if done_on is None and cum >= target:
            done_on = a["date"]
    quests.append({"key": "km", "icon": "run", "title": f"本週累積 {target} 公里", "target": target,
                   "progress": round(min(cum, target), 1), "unit": "km", "done_on": done_on})

    # 3. 有長跑課 → 完成一次長跑；沒有 → 好好休息一天（休息也是訓練）
    longs = [d for d in run_days if (plans.get(d) or {}).get("kind") == "long"]
    if longs:
        need = max(5, round(max(_plan_km(plans.get(d)) for d in longs) * 0.9, 1))
        best, done_on = 0.0, None
        for a in wk_acts:
            km = (a.get("distance_m") or 0) / 1000
            best = max(best, km)
            if done_on is None and km >= need:
                done_on = a["date"]
        quests.append({"key": "long", "icon": "flag", "title": f"完成一次 {need:g} 公里長跑", "target": need,
                       "progress": round(min(best, need), 1), "unit": "km", "done_on": done_on})
    else:
        ran = {a["date"] for a in wk_acts}
        rested = [d for d in days if d < today.isoformat() and d not in ran]
        quests.append({"key": "rest", "icon": "moon", "title": "好好休息一天", "target": 1,
                       "progress": 1 if rested else 0, "unit": "天", "done_on": rested[0] if rested else None})
    for q in quests:
        q["done"] = q["done_on"] is not None
        q["xp"] = QUEST_XP
    return quests


SPORT_NAMES = {"run": "跑步", "gym": "健身", "swim": "游泳", "bike": "單車"}
TRAIT_NAMES = {"run": "跑步型", "gym": "健身型", "swim": "游泳型", "bike": "單車型", "tri": "鐵人型"}


def sport_trait(runs: list[dict], cross: list[dict], today: date, weeks: int = 6) -> dict | None:
    """依近 6 週各項運動的時數，決定夥伴的運動型態：主型態（最多的那項）、副型態（第二多且佔 15% 以上）、
    強度 1~3 級（主型態佔比 <45% / <70% / 以上）。游泳、單車、跑步三項都佔 15% 以上 → 鐵人型。"""
    since = (today - timedelta(days=weeks * 7)).isoformat()
    hours = {k: 0.0 for k in SPORT_NAMES}
    for a in runs:
        if a["date"] >= since:
            hours["run"] += (a.get("duration_s") or 0) / 3600
    for c in cross:
        g = c.get("sport_group")
        if c["date"] >= since and g in hours:
            hours[g] += (c.get("duration_s") or 0) / 3600
    total = sum(hours.values())
    if total < 1:                                   # 6 週不到 1 小時，還看不出型態
        return None
    share = {k: v / total for k, v in hours.items()}
    order = sorted(share, key=share.get, reverse=True)
    if all(share[k] >= 0.15 for k in ("swim", "bike", "run")):
        key, top, sub = "tri", share["swim"] + share["bike"] + share["run"], None
    else:
        key, top = order[0], share[order[0]]
        sub = order[1] if share[order[1]] >= 0.15 else None
    level = 1 if top < 0.45 else 2 if top < 0.7 else 3
    if key == "tri":
        level = 3 if min(share["swim"], share["bike"], share["run"]) >= 0.25 else 2
    parts = [f"{SPORT_NAMES[k]} {round(share[k] * 100)}%" for k in order if share[k] >= 0.05]
    return {"key": key, "name": TRAIT_NAMES[key], "level": level, "sub": sub,
            "sub_name": SPORT_NAMES.get(sub) if sub else None,
            "shares": {k: round(v, 3) for k, v in share.items()}, "hours": round(total, 1),
            "summary": f"近 {weeks} 週：" + "、".join(parts)}


MOOD_LINES = {
    "proud":  ["今天的課完成了，好帥！", "照課表跑完了，我們好棒！", "今天這趟跑得漂亮！"],
    "happy":  ["昨天跑得很開心，今天也一起加油！", "腿還熱熱的，好有精神！", "身體越來越輕盈了～"],
    "eager":  ["今天有課表喔，什麼時候出發？", "我已經準備好了，等你換鞋！", "今天的課表在等我們～"],
    "rest":   ["今天是休息日，一起放鬆一下。", "休息也是訓練的一部分喔。", "好好休息，明天跑更快！"],
    "tired":  ["最近跑好多，今天讓我休息一下好嗎？", "腿有點痠…今天輕鬆就好。", "跑太多會受傷，今天先休息吧。"],
    "bored":  ["好幾天沒出門了，好無聊…", "鞋子在門口等你喔。", "要不要去跑個輕鬆的 3 公里？"],
    "sleep":  ["Zzz……", "（睡得很熟，跑一趟就會醒來）", "Zzz…夢到在跑步…"],
    "hello":  ["你好！我們一起開始跑步吧！", "跑完第一趟，我就會長大喔！"],
}


def mood_for(acts: list[dict], plans: dict, today: date, pb_today: bool) -> dict:
    """依最近的訓練決定夥伴今天的心情。跑太多會叫你休息，休息日也會開心，不鼓勵過度訓練。"""
    runs = [a for a in acts if (a.get("distance_m") or 0) > 0]
    ts = today.isoformat()
    kind_today = (plans.get(ts) or {}).get("kind")
    planned_today = kind_today not in RUN_KINDS_SKIP
    ran_today = any(a["date"] == ts for a in runs)
    last = max((a["date"] for a in runs), default=None)
    idle = (today - date.fromisoformat(last)).days if last else None

    def km(d0, d1):
        return sum((a.get("distance_m") or 0) for a in runs if d0 <= a["date"] <= d1) / 1000
    acute = km((today - timedelta(days=6)).isoformat(), ts)
    chronic = km((today - timedelta(days=34)).isoformat(), (today - timedelta(days=7)).isoformat()) / 4
    run_days_6 = len({a["date"] for a in runs if a["date"] >= (today - timedelta(days=5)).isoformat()})

    if last is None:
        key = "hello"
    elif (chronic >= 5 and acute > chronic * 1.5) or run_days_6 >= 6:
        key = "tired"
    elif ran_today:
        key = "proud" if planned_today or pb_today else "happy"
    elif idle is not None and idle >= 7:
        key = "sleep"
    elif planned_today:
        key = "eager"
    elif idle is not None and idle >= 3:
        key = "bored"
    elif idle == 1:
        key = "happy"
    else:
        key = "rest"
    lines = MOOD_LINES[key]
    last_run = max(runs, key=lambda a: (a["date"], a.get("start_local") or ""), default=None)
    week_start = (today - timedelta(days=today.weekday())).isoformat()
    # 夥伴各自的台詞（web/characters/voices.json）會用到的數字
    data = {
        "km": round(km(ts, ts), 1),
        "last": round((last_run.get("distance_m") or 0) / 1000, 1) if last_run else 0,
        "idle": idle or 0,
        "week": round(km(week_start, ts), 1),
        "plan": round(float((plans.get(ts) or {}).get("distance_km") or 0), 1),
    }
    return {"key": key, "line": lines[today.toordinal() % len(lines)], "data": data}


def title_of(user_id: int) -> dict | None:
    """掛在夥伴名字上的稱號（已解鎖的徽章名稱）"""
    from .badges import BY_ID, HIDDEN
    t = db.get_prefs(user_id).get("title")
    return {"id": t, "name": BY_ID[t][2], "hidden": t in HIDDEN} if t in BY_ID else None


def compute(user_id: int) -> dict:
    acts = db.q("SELECT * FROM activities WHERE user_id=? ORDER BY start_local, date", (user_id,))
    plan_rows = {r["date"]: json.loads(r["data"]) for r in db.q("SELECT date, data FROM plan WHERE user_id=?", (user_id,))}
    plans = {d: p.get("kind") for d, p in plan_rows.items()}
    records, rec_source = records_for(user_id, acts)
    ch = db.q1("SELECT * FROM character WHERE user_id=?", (user_id,))
    # 經驗值從「選角色那天」開始算；之前的紀錄只當 PB 基準和孵化禮
    hatch = (ch["chosen_at"] or "")[:10] if ch else today_local().isoformat()

    raw = []  # (date, xp, label, kind)
    planned_done = set()
    for a in acts:
        km = (a.get("distance_m") or 0) / 1000
        if km <= 0:
            continue
        raw.append((a["date"], round(km * XP_PER_KM), f"跑了 {km:.1f} 公里", "run"))
        if plans.get(a["date"]) not in (None, "rest", "done", "strength") and a["date"] not in planned_done:
            planned_done.add(a["date"])
            raw.append((a["date"], XP_PLANNED, "照課表完成", "plan"))

    by_week = defaultdict(list)
    for a in acts:
        y, w, _ = date.fromisoformat(a["date"]).isocalendar()
        by_week[(y, w)].append(a["date"])
    for wk, ds in by_week.items():
        ds = sorted(set(ds))
        if len(ds) >= 3:
            raw.append((ds[2], XP_STREAK_WEEK, "本週跑滿 3 次", "streak"))

    # PB：依時間順序，比之前更好才算破紀錄；第一次完成某距離有完賽獎勵
    best: dict[str, float] = {}
    current: dict[str, dict] = {}
    for r in sorted(records, key=lambda r: r["date"]):
        k, v = r["rtype"], r["value"]
        if k not in best:
            best[k] = v
            current[k] = r
            if k in FIRST_XP:
                raw.append((r["date"], FIRST_XP[k], f"第一次完成 {RECORD_LABEL[k]}", "first"))
            continue
        improved = v > best[k] if k == "longest" else v < best[k] - 0.5
        if improved:
            best[k] = v
            current[k] = r
            raw.append((r["date"], PB_XP[k], f"{RECORD_LABEL[k]} 破 PB！", "pb"))

    # 休息日肌力／伸展
    from .strength import ROUTINES, XP_STRENGTH
    for r in db.q("SELECT date, routine FROM strength_log WHERE user_id=?", (user_id,)):
        raw.append((r["date"], XP_STRENGTH, f"休息日{ROUTINES.get(r['routine'], {}).get('title', '肌力')}", "strength"))

    # 每週任務：從孵化那週開始，每週三個，完成一個 +30，三個都完成再 +40
    today = today_local()
    quests_now = []
    wk = date.fromisoformat(hatch) - timedelta(days=date.fromisoformat(hatch).weekday())
    while wk <= today:
        qs = weekly_quests(wk, today, acts, plan_rows, planned_done)
        for q in qs:
            if q["done"]:
                raw.append((q["done_on"], QUEST_XP, f"每週任務：{q['title']}", "quest"))
        if all(q["done"] for q in qs):
            raw.append((max(q["done_on"] for q in qs), QUEST_ALL_XP, "每週任務全部完成", "quest"))
        quests_now = qs
        wk += timedelta(days=7)

    history_xp = sum(x for d, x, _, _ in raw if d < hatch)
    events = [e for e in raw if e[0] >= hatch]
    gift = min(HATCH_GIFT_CAP, round(history_xp * HATCH_GIFT_RATE))
    if gift:
        events.append((hatch, gift, "孵化禮：過去的努力", "gift"))
    events.sort(key=lambda e: e[0])
    xp = sum(e[1] for e in events)
    level = level_from_xp(xp)
    stage = stage_for_level(level)
    nxt = STAGE_LEVELS[stage + 1] if stage + 1 < len(STAGE_LEVELS) else None

    sp = SPECIES.get(ch["species"]) if ch else None
    if ch and not sp:   # 舊版角色已移除 → 請使用者重選
        ch, sp = None, None

    week_start = today - timedelta(days=today.weekday())
    week_km = sum((a.get("distance_m") or 0) for a in acts if a["date"] >= week_start.isoformat()) / 1000
    month_km = sum((a.get("distance_m") or 0) for a in acts if a["date"][:7] == today.isoformat()[:7]) / 1000
    total_km = sum((a.get("distance_m") or 0) for a in acts) / 1000

    return {
        "character": {"species": ch["species"], "nickname": ch["nickname"] or sp["stages"][stage],
                      "species_name": sp["name"], "stage_name": sp["stages"][stage]} if ch else None,
        "xp": xp,
        "level": level,
        "stage": stage,
        "level_floor": xp_for_level(level),
        "level_ceil": xp_for_level(level + 1),
        "next_stage_level": nxt,
        "events": [{"date": d, "xp": x, "label": l, "kind": k} for d, x, l, k in events[-30:][::-1]],
        "records": [{"rtype": k, "label": RECORD_LABEL[k], "value": r["value"], "date": r["date"]}
                    for k, r in sorted(current.items(), key=lambda kv: list(RECORD_LABEL).index(kv[0]))],
        "record_source": rec_source,
        "week_km": round(week_km, 1),
        "month_km": round(month_km, 1),
        "total_km": round(total_km, 1),
        "last_run": acts[-1]["date"] if acts else None,
        "hatch_date": hatch,
        "title": title_of(user_id),
        "trait": sport_trait(acts, [dict(r) for r in db.q("SELECT date, sport_group, duration_s FROM cross_activities WHERE user_id=?", (user_id,))], today),
        "mood": mood_for(acts, plan_rows, today, any(e[0] == today.isoformat() and e[3] == "pb" for e in events)),
        "quests": quests_now,
        "quest_all_xp": QUEST_ALL_XP,
        "xp_by_day": {d: sum(e[1] for e in events if e[0] == d) for d in {e[0] for e in events}},
    }


def rules() -> dict:
    return {"xp_per_km": XP_PER_KM, "planned": XP_PLANNED, "streak_week": XP_STREAK_WEEK,
            "pb": {RECORD_LABEL[k]: v for k, v in PB_XP.items()},
            "first": {RECORD_LABEL[k]: v for k, v in FIRST_XP.items()},
            "stage_levels": STAGE_LEVELS, "gift_rate": HATCH_GIFT_RATE, "gift_cap": HATCH_GIFT_CAP}


_LB_CACHE: dict[int, tuple] = {}      # user_id → (資料指紋, 到期時間, 那一列)
LB_TTL = 600                          # 就算指紋沒變，10 分鐘也重算一次（例如跨過午夜、週一）


def _lb_fingerprint(uid: int, prefs: dict, today) -> tuple:
    """這個人的排行列會變的時候，這組值一定會變：同步時間、跑步筆數與最後一筆、其他運動、夥伴、稱號、日期"""
    a = db.q1("SELECT COUNT(*) n, MAX(date) d, SUM(distance_m) s FROM activities WHERE user_id=?", (uid,))
    x = db.q1("SELECT COUNT(*) n, MAX(date) d FROM cross_activities WHERE user_id=?", (uid,))
    ch = db.q1("SELECT species, nickname, chosen_at FROM character WHERE user_id=?", (uid,))
    u = db.q1("SELECT last_sync FROM users WHERE id=?", (uid,))
    return (today.isoformat(), u["last_sync"], a["n"], a["d"], a["s"], x["n"], x["d"],
            tuple(ch) if ch else None, prefs.get("title"))


def leaderboard() -> list[dict]:
    """跑友排行。每個人的那一列算過就記住，資料沒變就不重算（人多時每次全部重算會很慢）。"""
    import time
    out, now, today = [], time.time(), today_local()
    for u in db.q("SELECT id, display_name, username FROM users WHERE provider IN ('garmin','demo','apple','manual')"):
        prefs = db.get_prefs(u["id"])
        if not prefs.get("show_on_board", True):
            continue
        fp = _lb_fingerprint(u["id"], prefs, today)
        hit = _LB_CACHE.get(u["id"])
        if hit and hit[0] == fp and hit[1] > now:
            row = hit[2]
        else:
            g = compute(u["id"])
            tt = title_of(u["id"]) or {}
            row = {"character": g["character"], "level": g["level"], "stage": g["stage"], "xp": g["xp"],
                   "week_km": g["week_km"], "month_km": g["month_km"], "last_run": g["last_run"], "title": tt.get("name"),
                   "title_hidden": bool(tt.get("hidden"))}
            _LB_CACHE[u["id"]] = (fp, now + LB_TTL, row)
        out.append({"name": u["display_name"] or u["username"], "user_id": u["id"], **row})
    return out

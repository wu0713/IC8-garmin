"""休息日的肌力、跑姿協調、伸展，以及痠痛隔天的動態恢復。

跑者最常見的傷（髂脛束、膝蓋、阿基里斯腱、足底）多半跟臀部、核心、小腿肌力不足有關。

- 每次從動作庫（app/exercises.py）自動組一份菜單：依主題挑類別、依時間長短決定動作數，
  最近做過的動作家族會先避開，所以每次不一樣。
- 同一個動作家族做滿 PROGRESS_EVERY 次就升一級（例如雙腳提踵 → 單腳提踵）。
- 主題輪流：核心穩定、臀腿肌力、跑姿與協調；前一天練得重就排伸展放鬆。
- 身體狀況填了「痠」、或前一天跑後疲勞偏高：排「動態恢復」——輕鬆有氧加低幅度的活動度、
  跑姿和平衡，不排跳躍和離心負荷重的動作。
- 菜單第一次打開時存下來，之後換主題、換長度、換動作都會更新存檔。
"""
from __future__ import annotations

import json
import random
from collections import Counter
from datetime import date, datetime, timedelta

from . import db
from .config import TZ
from .exercises import BY_ID, CARDIO, CATS, EXERCISES, PHASE

XP_STRENGTH = 15
PROGRESS_EVERY = 4                  # 同一個動作家族做幾次升一級
LENGTHS = (8, 15, 25)               # 可以選的菜單長度（分鐘）
MAX_ITEMS = {8: 5, 15: 7, 25: 10}   # 動作太多反而做不完
SENIOR_AGE = 60                     # 60 歲以上：不排跳躍、每份至少一個平衡動作、升級慢一點
PROGRESS_EVERY_SENIOR = 6
DEFAULT_MINUTES = 15

THEMES = {
    "core": {"title": "核心穩定", "kind": "strength",
             "why": "核心穩，跑後段才不會塌腰、晃骨盆，膝蓋和下背的負擔比較小。",
             "slots": ["dyn", "core", "core", "glute", "core", "balance", "core", "stretch", "glute"]},
    "legs": {"title": "臀腿肌力", "kind": "strength",
             "why": "臀部和小腿是跑步的避震器，練起來能減少膝蓋和阿基里斯腱的傷。",
             "slots": ["dyn", "glute", "glute", "calf", "balance", "glute", "calf", "stretch", "core"]},
    "drills": {"title": "跑姿與協調", "kind": "strength",
               "why": "跑姿技術和輕跳讓腳落地更輕快、更有彈性，長期下來跑起來更省力。",
               "slots": ["dyn", "drill", "drill", "plyo", "balance", "drill", "calf", "dyn", "core"]},
    "mobility": {"title": "伸展放鬆", "kind": "mobility",
                 "why": "前一天練得比較重，今天放鬆髖部、大腿後側和小腿，幫身體恢復。",
                 "slots": ["dyn", "stretch", "stretch", "dyn", "stretch", "stretch", "calf", "stretch", "dyn"]},
    "recovery": {"title": "動態恢復", "kind": "recovery",
                 "why": "肌肉痠是練過的正常反應。輕鬆動一動、做低幅度的跑姿和平衡，比完全不動舒服，也能維持跑步的協調。",
                 "slots": ["cardio", "dyn", "dyn", "drill", "balance", "calf", "drill", "dyn", "stretch"]},
}
ROUTINES = THEMES                   # 舊名稱（經驗值紀錄用 ROUTINES 查標題）
ROTATION = ["core", "legs", "drills"]
HEAVY = {"long", "long_m", "tempo", "intervals", "race_pace", "hills", "race", "fartlek", "reps", "test"}
GENTLE_THEMES = {"mobility", "recovery"}
# 正在痛的部位：這些動作家族先不排（跳躍類一律不排）
PAIN_AVOID = {
    "knee": {"squat", "lunge", "stepup", "wallsit", "anklerock", "runpose", "star", "pigeon", "hipflex", "child", "ninety", "wgs", "askip", "buttkick", "highknee", "strides", "carioca"},
    "shin": {"calf", "soleus", "tib", "ankling", "askip", "highknee", "strides", "wallmarch"},
    "calf": {"calf", "soleus", "calfst", "anklerock", "ankling", "askip", "strides", "highknee"},
    "ankle": {"calf", "soleus", "anklerock", "anklemob", "slstand", "star", "runpose", "ankling", "carioca", "askip", "strides"},
    "foot": {"calf", "soleus", "slstand", "star", "runpose", "ankling", "askip", "highknee", "strides", "wallmarch"},
    "hip": {"hipcircle", "ninety", "pigeon", "legswing", "legswing2", "wgs", "lunge", "carioca", "clam", "legraise"},
    "thigh": {"squat", "lunge", "hinge", "ham", "quad", "stepup", "wallsit", "strides", "buttkick", "adductor"},
    "back": {"hinge", "inchworm", "carry", "hollow", "catcow", "wgs", "ham", "bridge"},
}
LIGHT_FAMS = {"foot", "anklemob"}


# ───────────────────────────── 哪天排什麼主題 ─────────────────────────────

def pick(rest_index: int, prev_kind: str | None, recovery: bool = False) -> str:
    """痠或很累就排動態恢復；前一天練得重排伸展；否則核心、臀腿、跑姿輪流。"""
    if recovery:
        return "recovery"
    if prev_kind in HEAVY:
        return "mobility"
    return ROTATION[rest_index % len(ROTATION)]


def plan_week(days: list[dict], prev_kind: str | None = None, recovery: set[str] | None = None) -> dict[str, str]:
    """days：這週每天的 {date, kind}（依日期排序）。回傳 {休息日日期: 主題 id}。"""
    recovery = recovery or set()
    out, prev, idx = {}, prev_kind, 0
    week_no = date.fromisoformat(days[0]["date"]).isocalendar()[1] if days else 0
    for d in days:
        if d.get("kind") in (None, "rest"):
            out[d["date"]] = pick(idx + week_no, prev, d["date"] in recovery)
            idx += 1
        elif d.get("kind") == "strength":      # 匯入課表裡的肌力日：給肌力菜單（不給伸展）
            out[d["date"]] = "recovery" if d["date"] in recovery else ROTATION[(idx + week_no) % len(ROTATION)]
            idx += 1
        prev = d.get("kind")
    return out


def recovery_dates(user_id: int, start: str, end: str) -> set[str]:
    """哪些天該排動態恢復：當天或前一天填了「痠」，或前一天跑後疲勞偏高。"""
    s0 = (date.fromisoformat(start) - timedelta(days=1)).isoformat()
    sore = {r["date"] for r in db.q("SELECT date FROM checkins WHERE user_id=? AND date BETWEEN ? AND ? AND sore>=1",
                                    (user_id, s0, end))}
    tired = set()
    for r in db.q("SELECT date, data FROM briefs WHERE user_id=? AND kind='evening' AND date BETWEEN ? AND ?",
                  (user_id, s0, end)):
        try:
            if ((json.loads(r["data"]) or {}).get("fatigue") or {}).get("level") == "high":
                tired.add(r["date"])
        except (TypeError, ValueError, AttributeError):
            pass
    out = set()
    d, e = date.fromisoformat(start), date.fromisoformat(end)
    while d <= e:
        ds, yd = d.isoformat(), (d - timedelta(days=1)).isoformat()
        if ds in sore or yd in sore or yd in tired:
            out.add(ds)
        d += timedelta(days=1)
    return out


def week_summaries(user_id: int, days: list[dict], prev_kind: str | None = None) -> dict[str, dict]:
    """這週每個休息日的菜單摘要 {日期: {id, title, kind, minutes, done}}。
    已完成的照紀錄；已經打開過（存了菜單）的照存檔；其他照輪替規則。"""
    if not days:
        return {}
    a, b = days[0]["date"], days[-1]["date"]
    rmap = plan_week(days, prev_kind, recovery_dates(user_id, a, b))
    saved = {r["date"]: json.loads(r["data"]) for r in db.q(
        "SELECT date, data FROM strength_menu WHERE user_id=? AND date BETWEEN ? AND ?", (user_id, a, b))}
    logged = done_dates(user_id, a, b)
    mins = _prefs(user_id)["minutes"]
    p = db.get_prefs(user_id)
    only = set(p.get("strength_days") or [0, 2, 4]) if p.get("strength_only") else None
    out = {}
    for d in days:
        ds = d["date"]
        if only is not None and date.fromisoformat(ds).weekday() not in only and ds not in logged and ds not in saved:
            continue                                      # 只練肌力：只排選的那幾天
        rid = logged.get(ds) or rmap.get(ds)
        if ds in saved and (ds in rmap or ds in logged):     # 打開過、換過主題的照存檔
            rid = logged.get(ds) or saved[ds]["theme"]
        if rid not in THEMES:
            continue
        m = saved[ds]["minutes"] if ds in saved and saved[ds].get("theme") == rid else mins
        out[ds] = {**summary_for(rid, m), "done": ds in logged}
    return out


def summary_for(rid: str, minutes: int = DEFAULT_MINUTES) -> dict:
    r = THEMES[rid]
    return {"id": rid, "title": r["title"], "kind": r["kind"], "minutes": minutes}


def week_kinds(user_id: int, w0: date) -> list[dict]:
    """這週每天的課表種類（過去用存檔，今天之後用最新排程）。"""
    rows = {r["date"]: json.loads(r["data"]).get("kind") for r in db.q(
        "SELECT date, data FROM plan WHERE user_id=? AND date BETWEEN ? AND ?",
        (user_id, (w0 - timedelta(days=1)).isoformat(), (w0 + timedelta(days=6)).isoformat()))}
    return [{"date": (w0 + timedelta(days=i)).isoformat(), "kind": rows.get((w0 + timedelta(days=i)).isoformat())}
            for i in range(7)]


def prev_kind_of(user_id: int, ds: str) -> str | None:
    row = db.q1("SELECT data FROM plan WHERE user_id=? AND date=?",
                (user_id, (date.fromisoformat(ds) - timedelta(days=1)).isoformat()))
    return json.loads(row["data"]).get("kind") if row else None


# ───────────────────────────── 組菜單 ─────────────────────────────

def _prefs(user_id: int) -> dict:
    p = db.get_prefs(user_id)
    m = p.get("strength_minutes")
    return {"minutes": m if m in LENGTHS else DEFAULT_MINUTES,
            "equip": {e for e in (p.get("strength_equip") or []) if e in ("band", "dumbbell")},
            "no_jump": bool(p.get("strength_no_jump")) or (p.get("age") or 0) >= SENIOR_AGE,
            "senior": (p.get("age") or 0) >= SENIOR_AGE,
            "cardio": p.get("strength_cardio") if p.get("strength_cardio") in (*CARDIO, "none") else "walk"}


def family_counts(user_id: int, before: str | None = None) -> Counter:
    """每個動作家族做完過幾次（只算有勾「全部做完」的那幾天）。"""
    sql, args = "SELECT items FROM strength_log WHERE user_id=? AND items IS NOT NULL", [user_id]
    if before:
        sql += " AND date<?"
        args.append(before)
    c = Counter()
    for r in db.q(sql, tuple(args)):
        try:
            fams = {BY_ID[i]["fam"] for i in json.loads(r["items"]) if i in BY_ID}
        except (TypeError, ValueError):
            continue
        c.update(fams)
    return c


def _recent_fams(user_id: int, ds: str, days: int = 7) -> set[str]:
    a = (date.fromisoformat(ds) - timedelta(days=days)).isoformat()
    out = set()
    for r in db.q("SELECT data FROM strength_menu WHERE user_id=? AND date>=? AND date<?", (user_id, a, ds)):
        out.update(i.get("fam") for i in json.loads(r["data"]).get("items", []))
    return out


def pain_site(user_id: int, ds: str) -> str | None:
    """當天或前一天填的疼痛部位（沒有就是 None）。"""
    yd = (date.fromisoformat(ds) - timedelta(days=1)).isoformat()
    for r in db.q("SELECT pain FROM checkins WHERE user_id=? AND date IN (?, ?) ORDER BY date DESC", (user_id, ds, yd)):
        if r["pain"] and r["pain"] != "none":
            return r["pain"]
    return None


def _target_lv(n_done: int, step: int = PROGRESS_EVERY) -> int:
    return min(3, 1 + n_done // step)


class _Picker:
    def __init__(self, user_id: int, ds: str, theme: str, office: bool, gentle: bool, seed: str):
        p = _prefs(user_id)
        self.equip, self.no_jump, self.senior = p["equip"], p["no_jump"], p["senior"]
        self.step = PROGRESS_EVERY_SENIOR if self.senior else PROGRESS_EVERY
        self.pain = pain_site(user_id, ds)
        self.avoid = PAIN_AVOID.get(self.pain, set())
        self.theme, self.office, self.gentle = theme, office, gentle or theme in GENTLE_THEMES or bool(self.pain)
        self.counts = family_counts(user_id, before=ds)
        self.recent = _recent_fams(user_id, ds)
        self.rng = random.Random(seed)

    def ok(self, e: dict) -> bool:
        if e["equip"] and e["equip"] not in self.equip:
            return False
        if self.office and (e["floor"] or e["impact"]):
            return False
        if e["impact"] and (self.no_jump or self.gentle):
            return False
        if e["ecc"] and self.gentle:
            return False
        if self.theme == "recovery" and not e["rec"]:
            return False
        if e["fam"] in self.avoid:
            return False
        return True

    def choose(self, cat: str, used: set[str]) -> dict | None:
        fams: dict[str, list[dict]] = {}
        for e in EXERCISES:
            if e["cat"] == cat and e["fam"] not in used and self.ok(e):
                fams.setdefault(e["fam"], []).append(e)
        best, best_score = None, None
        for fam, members in sorted(fams.items()):
            n = self.counts.get(fam, 0)
            tgt = 1 if self.theme == "recovery" else _target_lv(n, self.step)
            fit = [e for e in members if e["lv"] <= tgt]
            if fit:
                top = max(e["lv"] for e in fit)
                cand = self.rng.choice([e for e in fit if e["lv"] == top])
            else:
                cand = min(members, key=lambda e: e["lv"])
                if cand["lv"] > tgt + 1:            # 難太多（例如新手的加速跑）先不排
                    continue
            score = (0 if fam in self.recent else 2) + (0.5 if cand["equip"] else 0) + self.rng.random()
            if fam in LIGHT_FAMS and not self.gentle:   # 肌力日少排純活動度的小動作
                score -= 1.5
            if best_score is None or score > best_score:
                best, best_score = cand, score
        if not best:
            return None
        n = self.counts.get(best["fam"], 0)
        higher = [e for e in fams[best["fam"]] if e["lv"] > best["lv"]]
        grows = self.theme != "recovery"
        return _item(best, new=grows and best["lv"] > 1 and n == (best["lv"] - 1) * self.step,
                     next_in=(self.step - n % self.step) if higher and grows else None)


def _item(e: dict, new: bool = False, next_in: int | None = None) -> dict:
    return {"id": e["id"], "fam": e["fam"], "cat": e["cat"], "cat_label": CATS[e["cat"]], "lv": e["lv"],
            "name": e["name"], "dose": e["dose"], "cue": e["cue"], "secs": e["secs"], "easier": e["easier"],
            "est": e["est"], "equip": e["equip"], "new": new, "next_in": next_in}


def _cardio_item(kind: str, minutes: int) -> dict:
    c = CARDIO[kind]
    return {"id": f"cardio_{kind}", "fam": "cardio", "cat": "cardio", "cat_label": CATS["cardio"], "lv": 1,
            "name": f"{c['name']} {minutes} 分鐘", "dose": f"{minutes} 分鐘", "cue": c["cue"], "secs": None,
            "easier": None, "est": minutes * 60, "equip": "", "new": False, "next_in": None}


def build(user_id: int, ds: str, theme: str, minutes: int, office: bool = False, cardio: str = "walk",
          gentle: bool = False, salt: int = 0) -> dict:
    """依主題、長度組一份菜單。gentle：前一天練得重（不排跳躍和離心動作）。"""
    pk = _Picker(user_id, ds, theme, office, gentle, f"{user_id}:{ds}:{theme}:{minutes}:{office}:{salt}")
    budget = minutes * 60
    items, used, total = [], set(), 0
    slots = list(THEMES[theme]["slots"])
    if pk.senior and "balance" in slots:              # 60 歲以上：平衡動作排前面，一定排得到
        slots.remove("balance")
        slots.insert(1, "balance")
    elif pk.senior and theme != "mobility":
        slots.insert(1, "balance")
    cap = MAX_ITEMS.get(minutes, 10)
    for cat in slots + [c for c in slots if c not in ("plyo", "cardio")]:   # 長菜單跑第二輪，跳躍最多一個
        if total >= budget * 0.9 or len(items) >= cap:
            break
        if cat == "cardio":
            if "cardio" in used or cardio == "none" or minutes < 10:
                continue
            it = _cardio_item(cardio, max(5, round(minutes * 0.45)))
        else:
            it = pk.choose(cat, used)
        if not it or (items and total + it["est"] > budget * 1.12):
            continue
        items.append(it)
        used.add(it["fam"])
        total += it["est"]
    items.sort(key=lambda i: PHASE[i["cat"]])
    from .plan_tables import PAIN_SITES
    notes = []
    if pk.pain:
        notes.append(f"你填了{PAIN_SITES.get(pk.pain, '某個地方')}痛，這份菜單避開了會用到那裡的動作，也不排跳躍。")
    elif gentle and theme not in GENTLE_THEMES:
        notes.append("前一天練得比較重，這份菜單先不排跳躍和慢慢放下的離心動作。")
    if pk.senior:
        notes.append("依你的年齡，不排跳躍，每份菜單至少有一個平衡動作。")
    return {"theme": theme, "minutes": minutes, "office": office, "cardio": cardio, "gentle": gentle,
            "items": items, "est_min": max(1, round(total / 60)), "notes": notes}


def _load(user_id: int, ds: str) -> dict | None:
    r = db.q1("SELECT data FROM strength_menu WHERE user_id=? AND date=?", (user_id, ds))
    return json.loads(r["data"]) if r else None


def _save(user_id: int, ds: str, menu: dict):
    with db.tx() as c:
        c.execute("INSERT INTO strength_menu(user_id, date, data) VALUES(?,?,?) "
                  "ON CONFLICT(user_id, date) DO UPDATE SET data=excluded.data",
                  (user_id, ds, json.dumps(menu, ensure_ascii=False)))


def default_theme(user_id: int, ds: str) -> str:
    d = date.fromisoformat(ds)
    w0 = d - timedelta(days=d.weekday())
    days = week_kinds(user_id, w0)
    rec = recovery_dates(user_id, days[0]["date"], days[-1]["date"])
    rmap = plan_week(days, prev_kind_of(user_id, w0.isoformat()), rec)
    if ds in rmap:
        return rmap[ds]
    if ds in rec:                                  # 跑步日也可以打開：痠的話給恢復菜單
        return "recovery"
    return "mobility" if prev_kind_of(user_id, ds) in HEAVY else ROTATION[d.toordinal() % len(ROTATION)]


def get_menu(user_id: int, ds: str, theme: str | None = None, minutes: int | None = None,
             office: bool | None = None, cardio: str | None = None) -> dict:
    """這天的菜單。有指定主題、長度、辦公室版或有氧方式而且跟存檔不同，就重新組（已完成的不改）。"""
    if theme is not None and theme not in THEMES:
        raise ValueError("沒有這個菜單")
    saved = _load(user_id, ds)
    logged = done_dates(user_id, ds, ds)
    want = (("theme", theme), ("minutes", minutes if minutes in LENGTHS else None), ("office", office),
            ("cardio", cardio if cardio in (*CARDIO, "none") else None))
    if saved and (ds in logged or all(v is None or saved.get(k) == v for k, v in want)):
        return saved
    p = _prefs(user_id)
    base = saved or {}
    th = theme or base.get("theme") or logged.get(ds) or default_theme(user_id, ds)
    m = minutes if minutes in LENGTHS else base.get("minutes") or p["minutes"]
    of = office if office is not None else bool(base.get("office"))
    cd = cardio if cardio in (*CARDIO, "none") else base.get("cardio") or p["cardio"]
    menu = build(user_id, ds, th, m, of, cd, prev_kind_of(user_id, ds) in HEAVY)
    _save(user_id, ds, menu)
    if minutes in LENGTHS or cardio in (*CARDIO, "none"):      # 記住這次選的長度和有氧方式
        pr = db.get_prefs(user_id)
        if minutes in LENGTHS:
            pr["strength_minutes"] = minutes
        if cardio in (*CARDIO, "none"):
            pr["strength_cardio"] = cardio
        db.save_prefs(user_id, pr)
    return menu


def set_theme(user_id: int, ds: str, theme: str):
    """改課時指定那天的主題（例如「明天改成動態恢復」）。"""
    if ds not in done_dates(user_id, ds, ds):
        get_menu(user_id, ds, theme=theme)


def swap(user_id: int, ds: str, idx: int) -> dict:
    """把菜單裡的第 idx 個動作換成同類別的另一個。"""
    menu = get_menu(user_id, ds)
    if ds in done_dates(user_id, ds, ds):
        raise ValueError("已經完成的菜單不能換")
    if not 0 <= idx < len(menu["items"]):
        raise ValueError("沒有這個動作")
    old = menu["items"][idx]
    if old["cat"] == "cardio":
        kinds = list(CARDIO)
        nxt = kinds[(kinds.index(old["id"].split("_", 1)[1]) + 1) % len(kinds)]
        menu["items"][idx] = _cardio_item(nxt, old["est"] // 60)
        menu["cardio"] = nxt
    else:
        pk = _Picker(user_id, ds, menu["theme"], menu.get("office", False), menu.get("gentle", False),
                     f"{user_id}:{ds}:swap:{idx}:{old['id']}:{datetime.now().timestamp()}")
        pk.recent.add(old["fam"])
        it = pk.choose(old["cat"], {i["fam"] for i in menu["items"]})
        if not it:
            raise ValueError("這一類沒有其他動作可以換了")
        menu["items"][idx] = it
    menu["est_min"] = max(1, round(sum(i["est"] for i in menu["items"]) / 60))
    _save(user_id, ds, menu)
    return menu


# ───────────────────────────── 完成紀錄 ─────────────────────────────

def done_dates(user_id: int, start: str, end: str) -> dict[str, str]:
    return {r["date"]: r["routine"] for r in db.q(
        "SELECT date, routine FROM strength_log WHERE user_id=? AND date BETWEEN ? AND ?", (user_id, start, end))}


def mark(user_id: int, ds: str, rid: str, done: bool = True):
    if rid not in THEMES:
        raise ValueError("沒有這個菜單")
    menu = _load(user_id, ds) if done else None
    items = json.dumps([i["id"] for i in menu["items"]]) if menu and menu.get("theme") == rid else None
    with db.tx() as c:
        if done:
            c.execute("INSERT INTO strength_log(user_id, date, routine, done_at, items) VALUES(?,?,?,?,?) "
                      "ON CONFLICT(user_id, date) DO UPDATE SET routine=excluded.routine, done_at=excluded.done_at, "
                      "items=excluded.items",
                      (user_id, ds, rid, datetime.now(TZ).isoformat(timespec="seconds"), items))
        else:
            c.execute("DELETE FROM strength_log WHERE user_id=? AND date=?", (user_id, ds))


def stats(user_id: int, ds: str) -> dict:
    """這個月做了幾次、各主題幾次、哪些動作已經升級。"""
    rows = db.q("SELECT routine FROM strength_log WHERE user_id=? AND date>=? AND date<=?",
                (user_id, ds[:7] + "-01", ds[:7] + "-31"))
    by = Counter(THEMES.get(r["routine"], {}).get("title", "其他") for r in rows)
    p = _prefs(user_id)
    step = PROGRESS_EVERY_SENIOR if p["senior"] else PROGRESS_EVERY
    ups = []
    for fam, n in family_counts(user_id).items():
        lv = _target_lv(n, step)
        names = [e["name"] for e in EXERCISES if e["fam"] == fam and e["lv"] == lv and not e["equip"]
                 and not (e["impact"] and p["no_jump"])]
        if lv > 1 and names:
            ups.append(names[0])
    return {"month": len(rows), "by_theme": dict(by.most_common()), "level_ups": sorted(ups)}

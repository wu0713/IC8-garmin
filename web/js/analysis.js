"use strict";
// 分析頁：本週／本月課表、建議、回覆與調整、能力概況、長期趨勢

const KINDS = [
  ["easy", "輕鬆跑", "E，心率上限內"], ["recovery", "恢復跑", "更輕鬆"], ["long", "長跑", "耐力"],
  ["tempo", "節奏跑", "T，舒服的辛苦"], ["intervals", "間歇跑", "I，高強度"], ["hills", "坡道間歇", "I 的變化"],
  ["fartlek", "變速跑", "快慢交替"], ["reps", "快跑", "R，200/400 m"], ["race_pace", "比賽配速", "練節奏感"], ["progression", "漸進跑", "由慢到快"],
  ["rest", "休息", "這天不跑"],
];
const SHORT = { easy: "輕鬆", recovery: "恢復", long: "長跑", long_m: "長跑M", fartlek: "變速", tempo: "節奏", intervals: "間歇", hills: "坡道", reps: "快跑",
  progression: "漸進", race_pace: "配速", test: "測驗", rest: "休", race: "比賽", event: "行程", done: "完成",
  strength: "肌力", custom: "課" };
const STATUS = { done: ["done", "已完成"], missed: ["missed", "沒跑到"], today: ["today", "今天"], upcoming: ["", "待跑"],
  extra: ["extra", "額外"], skipped: ["missed", "跳過"], rest: ["", ""] };
const LV = { alert: "需要注意", warn: "留意", info: "建議", good: "做得好" };
const tipHtml = (t) => `<div class="tip ${t.level}"><p class="muted">${LV[t.level]}</p><h3>${esc(t.title)}</h3><p>${esc(t.why)}</p><p class="act">${esc(t.action)}</p>
  ${t.do ? `<button class="btn small" style="margin-top:8px" ${t.do.type === "resume" ? "data-resume" : `data-quick="${t.do.date}" data-kind="${t.do.type}"`}>${esc(t.do.label || "改成輕鬆跑")}</button>` : ""}</div>`;

function seasonHead(w) {
  const pct = w.n_weeks ? Math.round(((w.week_idx ?? 0) + 1) / w.n_weeks * 100) : 0;
  return `<button class="card" data-go="${w.imported ? "#/me/settings/plan" : "#/season"}" style="display:block;width:100%;text-align:left;font:inherit;cursor:pointer" aria-label="看整季規劃">
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
      <span class="badge ${PHASE_CLS[w.phase] || ""}">${esc(w.phase_label || "—")}</span>
      <b>第 ${(w.week_idx ?? 0) + 1} / ${w.n_weeks} 週</b>
      ${w.hold || w.provisional ? `<span class="verdict infeasible">${w.provisional ? "暫定目標" : "目標要調整"}</span>` : w.verdict === "infeasible" && w.decision === "accept_risk" ? `<span class="verdict tight">照原目標（風險較高）</span>` : w.verdict === "tight" ? `<span class="verdict tight">沒有緩衝</span>` : w.verdict === "volume_short" ? `<span class="verdict tight">跑量不足</span>` : ""}
      <span class="muted" style="margin-left:auto">${w.limiter_label ? esc(/沒有明顯/.test(plain(w.limiter_label)) ? plain(w.limiter_label) : `最該加強：${plain(w.limiter_label)}`) : ""}</span></div>
    <div class="progress" style="margin-top:8px"><span style="width:${pct}%"></span></div>
    <p class="muted" style="margin-top:6px">${w.hold ? "目標在剩下的時間內做不到，點這裡選擇怎麼調整。" : `本週目標 ${fmt(w.target_km, 1)} km${w.next_checkpoint ? `；下一個檢核點 ${w.next_checkpoint.date.slice(5).replace("-", "/")}（${esc(w.next_checkpoint.label)}）` : ""}。`}
      <span style="color:var(--primary);font-weight:700">${w.imported ? "匯入的課表 ›" : "整季規劃 ›"}</span></p></button>
    ${w.provisional ? decideNudge(w.provisional_time) : ""}`;
}

function decideNudge(t) {
  return `<button class="decide-nudge calm" data-go="#/season">
      ${ico("info")}
      <span><b>目標偏快，課表先照 ${esc(t || "做得到的成績")} 排</b><small>照常練就好。想改目標或延後比賽，點這裡看選項。</small></span>${ico("chevron")}</button>`;
}

// 本週課表：最上面是「今天」大卡；下面的清單，過去變淡、今天反白、未來正常。整列點下去就能看內容或調整。
const actText = (x) => `${fmt(x.km, 1)} km · ${x.minutes} 分${x.avg_hr ? ` · ${x.avg_hr} bpm` : ""}`;
const isRunPlan = (p) => p && !["rest", "done", "strength"].includes(p.kind);
// 比賽、活動沒有固定分鐘數（minutes 是 0）：不要寫「約 0 分」
const planText = (p) => [p.time, p.distance_km ? `${fmt(p.distance_km, 1)} km` : "", p.minutes ? `約 ${p.minutes} 分` : ""].filter(Boolean).join("、")
  .replace(/^(\d\d:\d\d)、/, "$1，") + (p.hr_cap ? `，心率 ≤ ${p.hr_cap}` : "");

// 每一天點下去要做什麼：看報告／看內容／調整／肌力
function dayAction(d, past) {
  if (d.actual.length) return `go:#/workout/${encodeURIComponent(d.actual[0].id)}`;
  if (past) return "";
  if (isRunPlan(d.plan) && d.plan.steps?.length) return `detail:${d.date}`;
  if (d.editable) return `adjust:${d.date}`;
  return d.strength ? `go:#/strength/${d.date}` : "";
}

function todayHero(d) {
  if (!d) return "";
  const p = d.plan, act = d.actual[0];
  const md = `${+d.date.slice(5, 7)}/${+d.date.slice(8)}`;
  let state, title, line, btns;
  if (act) {
    state = `<span class="th-state ok">${ico("check")}已完成</span>`;
    title = isRunPlan(p) ? p.title : act.name;
    line = `實際 ${actText(act)}`;
    btns = `<button class="btn small" data-go="#/workout/${encodeURIComponent(act.id)}">看訓練報告</button>`;
  } else if (d.status === "skipped") {
    state = `<span class="th-state off">已跳過</span>`; title = p?.title || "休息"; line = "今天改成休息。"; btns = "";
  } else if (isRunPlan(p)) {
    state = `<span class="th-state todo">還沒跑</span>`;
    title = p.title;
    line = planText(p);
    btns = `${p.steps?.length ? `<button class="btn small" data-detail="${d.date}">看內容</button>` : ""}
      ${d.editable ? `<button class="btn small outline" data-adjust="${d.date}">調整</button>` : ""}`;
  } else {
    state = `<span class="th-state rest">${p?.kind === "strength" ? "肌力日" : "休息日"}</span>`;
    title = d.strength ? `${d.strength.title} ${d.strength.minutes} 分` : p?.kind === "strength" ? p.title : "好好休息";
    line = d.strength ? (d.strength.done ? `${d.strength.title}做完了` : d.strength.kind === "recovery" ? "肌肉痠的恢復日，輕鬆動一動。做完夥伴 +15 經驗值" : "做完夥伴 +15 經驗值") : "今天不跑步。";
    btns = `${d.strength ? `<button class="btn small" data-go="#/strength/${d.date}">${d.strength.done ? "看內容" : "開始"}</button>` : ""}
      ${d.editable ? `<button class="btn small outline" data-adjust="${d.date}">想跑？排一堂</button>` : ""}`;
  }
  return `<div class="today-hero ${act ? "is-done" : ""}">
    <div class="th-top"><span class="th-date">今天 · ${esc(d.weekday)} ${md}</span>${state}</div>
    <p class="th-title"><span class="int ${isRunPlan(p) ? p.intensity : "rest"}"></span>${esc(title)}</p>
    <p class="th-line">${esc(line)}</p>
    ${btns.trim() ? `<div class="th-btns">${btns}</div>` : ""}</div>`;
}

function weekHtml(w) {
  const pct = w.pre_join_km > 0 && w.target_km ? Math.min(100, Math.round(w.actual_km / w.target_km * 100)) : w.planned ? Math.round((w.done / w.planned) * 100) : 0;
  const todayISO = localISO();
  let sepDone = false;
  const rows = w.days.map((d) => {
    const past = d.date < todayISO, today = d.is_today, p = d.plan, act = d.actual[0];
    const run = isRunPlan(p);
    const cls = past ? "past" : today ? "today" : "future";
    const title = run ? p.title : act ? act.name : p?.kind === "strength" ? p.title : "休息日";
    let badge = "";
    if (act) badge = `<span class="st ok">${ico("check")}完成</span>`;
    else if (past && run) badge = `<span class="st bad">沒跑到</span>`;
    else if (d.status === "skipped") badge = `<span class="st bad">跳過</span>`;
    let sub = "";
    if (act) sub = actText(act);
    else if (run && !past && p.minutes) sub = planText(p);
    else if (d.strength) sub = `${d.strength.done ? "✓ " : ""}${d.strength.title} ${d.strength.minutes} 分`;
    const action = today ? "" : dayAction(d, past);
    const drag = !past && d.editable && !act && d.status !== "done";
    let sep = "";
    if (!past && !today && !sepDone) { sepDone = true; sep = `<li class="wk-sep" aria-hidden="true">接下來</li>`; }
    return `${sep}<li class="${cls} ${run || act ? "" : "rest-day"}" data-date="${d.date}" ${drag ? "data-drop" : ""} ${action ? `data-act="${action}" tabindex="0" role="button"` : ""}
        aria-label="${esc(`${d.weekday} ${+d.date.slice(8)} 日，${title}${badge ? `，${badge.replace(/<[^>]+>/g, "")}` : ""}`)}">
      <span class="wd"><b class="num">${+d.date.slice(8)}</b><small>${today ? "今天" : d.weekday}</small></span>
      <span class="wbody"><span class="wt"><span class="int ${run ? p.intensity : "rest"}"></span><span class="wtitle">${esc(title)}</span>${badge}${p?.override ? `<span class="badge edit">已調整</span>` : ""}</span>
        ${sub ? `<span class="ws">${esc(sub)}</span>` : ""}</span>
      ${drag ? `<span class="grip" data-grip="${d.date}" title="按住拖到另一天就交換" aria-hidden="true">${ico("grip")}</span>`
        : `<span class="wgo">${action ? ico("chevron") : ""}</span>`}</li>`;
  }).join("");
  return `
    ${todayHero(w.days.find((d) => d.is_today))}
    ${busyBar(w)}
    <div class="wk-sum"><p>${w.pre_join_km > 0
      ? `<span class="muted">這週已跑 <b class="num">${fmt(w.actual_km, 1)}</b> km（含加入前 ${fmt(w.pre_join_km, 1)}）${w.target_km ? `／目標 ${fmt(w.target_km, 1)}` : ""}${w.planned ? `，剩下排 ${w.planned} 堂` : "，已經跑夠了"}</span>`
      : `<b class="num">${w.done}</b> / ${w.planned} 堂完成<span class="muted">　已跑 ${fmt(w.actual_km, 1)} / ${fmt(w.planned_km, 1)} km${w.target_km ? `（目標 ${fmt(w.target_km, 1)}）` : ""}</span>`}</p>
      <div class="progress" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="本週完成度"><span style="width:${pct}%"></span></div></div>
    <ul class="wk">${rows}</ul>
    ${rows.includes("data-grip") ? `<p class="muted wk-hint">按住右邊的 ${ico("grip")} 拖到另一天，就能交換兩天的課。</p>` : ""}`;
}

function busyBar(w) {
  return w.busy
    ? `<div class="busy-bar on">${ico("clock")}<span><b>這週很忙</b>：剩下的日子跑量打六折</span><button class="text-btn" data-busy="0">取消</button></div>`
    : `<div class="busy-bar"><button class="text-btn" data-busy="1">${ico("clock")}這週很忙？一鍵減量</button></div>`;
}

// 拖曳換天：按住右邊的把手，拖到另一天放開就交換（手機和滑鼠都可以）
function bindDragSwap(onDone) {
  document.querySelectorAll(".wk [data-grip]").forEach((g) => {
    // iPhone：長按會開始選字、跳出放大鏡和選單；pointerdown 擋不住，要在 touchstart 擋
    g.addEventListener("touchstart", (e) => e.preventDefault(), { passive: false });
    g.addEventListener("contextmenu", (e) => e.preventDefault());
    g.addEventListener("pointerdown", (e) => {
      e.preventDefault(); e.stopPropagation();
      const from = g.closest("li"), ul = from.parentElement;
      document.body.classList.add("dragging");
      try { getSelection()?.removeAllRanges(); } catch {}
      g.blur();
      const r0 = from.getBoundingClientRect();
      const ghost = from.cloneNode(true);
      ghost.className = `${from.className} drag-ghost`;
      Object.assign(ghost.style, { width: `${r0.width}px`, left: `${r0.left}px`, top: `${r0.top}px` });
      document.body.append(ghost);
      from.classList.add("drag-from");
      const dy0 = e.clientY - r0.top;
      let target = null, lastY = e.clientY, scroller = null;
      // 拖到畫面上下邊緣（底部導覽列上方）時自動捲動
      const navH = document.getElementById("nav")?.offsetHeight || 0;
      const edge = () => {
        const bottom = innerHeight - navH - 70, top = 70;
        const v = lastY > bottom ? Math.min(18, (lastY - bottom) / 3) : lastY < top ? -Math.min(18, (top - lastY) / 3) : 0;
        if (v) { scrollBy(0, v); pick(); }
        scroller = requestAnimationFrame(edge);
      };
      const pick = () => {
        ghost.style.display = "none";
        const li = document.elementFromPoint(r0.left + 20, lastY)?.closest(".wk li[data-drop]");
        ghost.style.display = "";
        if (target && target !== li) target.classList.remove("drag-over");
        target = li && li !== from && ul.contains(li) ? li : null;
        target?.classList.add("drag-over");
      };
      scroller = requestAnimationFrame(edge);
      const move = (ev) => {
        lastY = ev.clientY;
        ghost.style.top = `${ev.clientY - dy0}px`;
        pick();
      };
      const up = async () => {
        cancelAnimationFrame(scroller);
        document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up); document.removeEventListener("pointercancel", up);
        ghost.remove(); from.classList.remove("drag-from"); target?.classList.remove("drag-over");
        document.body.classList.remove("dragging");
        if (!target) return;
        const a = from.dataset.date, b = target.dataset.date;
        try {
          await api("/api/swap", { method: "POST", body: { a, b } });
          toast(`已交換 ${+a.slice(5, 7)}/${+a.slice(8)} 和 ${+b.slice(5, 7)}/${+b.slice(8)} 的課`,
            { undo: () => api("/api/swap", { method: "POST", body: { a, b } }), after: onDone });
          onDone();
        } catch (x) { toast(x.message); }
      };
      document.addEventListener("pointermove", move); document.addEventListener("pointerup", up); document.addEventListener("pointercancel", up);
    });
    g.addEventListener("click", (e) => e.stopPropagation());
  });
}

function monthHtml(m) {
  const [y, mo] = m.month.split("-").map(Number);
  const lead = (new Date(y, mo - 1, 1).getDay() + 6) % 7;
  const anyProj = m.days.some((d) => d.plan?.projected);
  return `
    <div class="section-head" style="margin:4px 0">
      <button class="icon-btn" id="pm-prev" aria-label="上個月">${ico("back")}</button>
      <h3 style="font-size:1.125rem">${y} 年 ${mo} 月</h3>
      <button class="icon-btn" id="pm-next" aria-label="下個月" style="transform:scaleX(-1)">${ico("back")}</button></div>
    <p class="muted" style="text-align:center;margin-bottom:8px">已跑 ${m.runs} 次、${fmt(m.total_km, 1)} 公里${m.others ? `，其他運動 ${m.others} 次` : ""}；還有 ${m.planned_runs} 堂、約 ${fmt(m.planned_km, 0)} 公里</p>
    <div class="cal plan-cal" role="grid">
      ${WD.map((d) => `<div class="cal-wd" role="columnheader">${d}</div>`).join("")}${"<div></div>".repeat(lead)}
      ${m.days.map((d) => {
        const p = d.plan, k = d.race ? (d.race.kind === "event" ? "event" : "race") : p?.kind;
        const label = d.actual_km ? `${d.actual_km}` : k ? SHORT[k] || "" : "";
        const cls = d.actual_km ? "ran" : k && k !== "rest" ? `k-${d.race ? (k === "event" ? "event" : "race") : p.intensity}` : "";
        return `<button class="cal-d ${cls} ${d.is_today ? "today" : ""} ${p?.projected ? "proj" : ""}" data-day="${d.date}" role="gridcell"
          aria-label="${d.date}${d.actual_km ? `，跑了 ${d.actual_km} 公里` : ""}${otherAria(d)}${p ? `，${esc(p.title)}` : ""}">
          <span class="n">${+d.date.slice(8)}${p?.override ? "·" : ""}</span>${otherIcons(d)}<b>${label}</b>
          ${!d.actual_km && p?.distance_km && !d.race ? `<small class="num">${fmt(p.distance_km, 0)}k</small>` : d.actual_km ? `<small>km</small>` : ""}</button>`;
      }).join("")}
    </div>
    <div class="legend"><span><i style="background:var(--c-run)"></i>已跑</span><span><i style="background:#DCEFD8"></i>輕鬆</span>
      <span><i style="background:#FCE9C2"></i>中強度</span><span><i style="background:#FBDAD5"></i>強度課</span><span><i style="background:var(--ink)"></i>比賽</span>
      <span class="lg-ox">${sportIco("bike")}其他運動</span></div>
    ${(m.notices || []).map((n) => `<div class="tip warn" style="margin-top:10px"><p>${esc(n)}</p></div>`).join("")}
    <p class="muted" style="margin-top:8px">點任一天可以看內容或自己改課。${anyProj ? "虛線框是預估：真的到那一週，會再依當時的身體狀態微調；你手動改過的會保留。" : ""}</p>
    <div class="btn-row"><button class="btn small tonal" data-go="#/me/settings/${m.mode === "auto" ? "goal" : "plan"}">${m.mode === "manual" ? "修改我的每週課表" : m.mode === "imported" ? "匯入的課表" : "排課方式與比賽"}</button>
      <button class="btn small outline" data-go="#/season">整季規劃</button></div>`;
}

// 課表頁兩個分頁：本週（課表、建議）｜分析（能力概況、長期趨勢）；分析的資料切過去才抓
async function viewAnalysis() {
  const tab = S.anaTab || "week";
  const view = S.planView || "week";
  S.pym ||= localISO().slice(0, 7);
  const tabs = `<div class="seg ana-tabs" role="tablist" aria-label="課表頁">
    <button role="tab" data-tab2="week" aria-pressed="${tab === "week"}" aria-selected="${tab === "week"}">本週課表</button>
    <button role="tab" data-tab2="insight" aria-pressed="${tab === "insight"}" aria-selected="${tab === "insight"}">分析</button></div>`;
  if (tab === "insight") return viewInsight(tabs);
  const [w, m] = await Promise.all([api("/api/week"), view === "month" ? api(`/api/month?ym=${S.pym}`) : null]);
  $app.innerHTML = `
    ${appbar("課表")}
    ${tabs}
    ${seasonHead(w)}
    <section class="card" aria-labelledby="wh" style="margin-top:14px">
      <div class="section-head" style="margin:0 0 8px"><h2 id="wh">課表</h2>
        <div class="seg" role="group" aria-label="課表範圍" style="min-width:150px">
          <button data-pv="week" aria-pressed="${view === "week"}">本週</button><button data-pv="month" aria-pressed="${view === "month"}">本月</button></div></div>
      ${view === "week" ? weekHtml(w) : monthHtml(m)}
    </section>

    <section class="section" aria-labelledby="th">
      <h2 id="th" style="margin-bottom:10px">本週建議</h2>
      ${w.tips.map(tipHtml).join("")}
      ${w.notes.length ? `<details class="help" style="margin-top:10px"><summary>${ico("info")}這週為什麼這樣排</summary>
        <ul>${w.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul></details>` : ""}
    </section>`;
  bindCommon();
  bindAnaTabs();
  bindWeek(w, m);
}

function bindAnaTabs() {
  document.querySelectorAll("[data-tab2]").forEach((b) => (b.onclick = () => { S.anaTab = b.dataset.tab2; viewAnalysis(); }));
}

async function viewInsight(tabs) {
  const [a, prof] = await Promise.all([api("/api/analysis"), api("/api/profile")]);
  $app.innerHTML = `
    ${appbar("課表")}
    ${tabs}
    <section class="card" style="margin-top:14px" aria-labelledby="ph">
      <h2 id="ph">我的能力概況</h2><p class="muted">依近 4 週的資料，分數越低越需要補足。</p>
      <ul class="list" style="margin-top:8px">${prof.dims.map((d) => `<li style="padding:6px 0">
        <div style="display:flex;justify-content:space-between;font-size:.9375rem"><b style="font-weight:500">${d.label}</b><span class="muted">${esc(d.value)}</span></div>
        <div class="progress" style="margin:4px 0"><span style="width:${d.score}%;background:${d.score >= 80 ? "var(--ok)" : d.score >= 55 ? "#C79100" : "var(--bad)"}"></span></div></li>`).join("")}</ul>
      ${prof.focus.length ? prof.focus.map((f) => `<div class="note-card" style="margin-top:8px">${ico("flag")}<span><b>先補「${f.label}」</b><br>${esc(f.tip)}</span></div>`).join("")
        : `<p class="muted" style="margin-top:6px">五個面向都很均衡，照目前的方式繼續。</p>`}
    </section>

    <section class="section" aria-labelledby="lh">
      <h2 id="lh" style="margin-bottom:10px">長期趨勢與建議</h2>
      <div class="tiles two">
        <div class="tile"><p class="k">近一週加量幅度</p><p class="v num">${a.acwr ?? "–"}</p><p class="k">${a.acwr == null ? "紀錄滿 4 週後才會顯示" : "和前 4 週比，0.8–1.3 最安全"}</p></div>
        <div class="tile"><p class="k">輕鬆強度佔比（4 週）</p><p class="v num">${Math.round((1 - a.hard_share_4w) * 100)}%</p><p class="k">建議約 80%</p></div>
        <div class="tile"><p class="k">安靜心率（7 天）</p><p class="v num">${a.recovery.rhr_7 ?? "–"}<small>bpm</small></p><p class="k">平常 ${a.recovery.rhr_base ?? "–"}</p></div>
        <div class="tile"><p class="k">HRV（7 天）</p><p class="v num">${a.recovery.hrv_7 ?? "–"}<small>ms</small></p><p class="k">平常 ${a.recovery.hrv_base ?? "–"}</p></div>
      </div>
      <div style="margin-top:12px">${a.insights.map(tipHtml).join("")}</div>
      ${a.ef_trend.length >= 3 ? `<div class="card" style="margin-top:12px"><h3>有氧效率</h3><p class="muted">輕鬆跑時，同樣心率跑多快。往上 = 有氧能力變好${a.ef_change != null ? `（近期 ${a.ef_change > 0 ? "+" : ""}${Math.round(a.ef_change * 100)}%）` : ""}。</p>
        ${lineChart(a.ef_trend.map((p) => ({ label: p.date.slice(5).replace("-", "/"), value: Math.round(p.ef * 1000) / 10 })), { color: "var(--c-hrv)", trend: true, h: 160 })}</div>` : ""}
    </section>`;
  bindCommon();
  bindAnaTabs();
}

function bindWeek(w, m) {
  const refresh = () => viewAnalysis();
  document.querySelectorAll("[data-pv]").forEach((b) => (b.onclick = () => { S.planView = b.dataset.pv; refresh(); }));
  const openAdjust = (date) => {
    const day = w.days.find((d) => d.date === date);
    adjustSheet(day, w.days.filter((d) => d.editable && d.date !== day.date && d.status !== "done"), refresh);
  };
  const openDetail = (date) => {
    const day = w.days.find((d) => d.date === date), p = day.plan;
    sheet(`<h2>${day.weekday} ${+day.date.slice(5, 7)}/${+day.date.slice(8)}：${esc(p.title)}</h2>
      <p class="muted" style="margin-top:4px">${p.time ? `${p.time} 開始，` : ""}${fmt(p.distance_km, 1)} 公里、約 ${p.minutes} 分鐘${p.hr_cap ? `，心率上限 ${p.hr_cap} bpm` : ""}</p>
      <p style="margin-top:8px">${esc(p.summary || "")}</p>
      ${p.why ? `<p class="why-line">為什麼排這堂：${esc(p.why)}</p>` : ""}
      <ul class="steps-list">${stepsHtml(p.steps)}</ul>
      <p style="margin-top:8px">${learnLink(p.kind === "long_m" ? "long" : p.kind === "test" ? "race_pace" : p.kind, `${p.title}是什麼？怎麼跑？`)}</p>
      ${help("右邊是配速（每公里）和心率上限。心率上限是硬規則：到上限前 2 下就放慢。開啟「把課表推到 Garmin 手錶」後，輕鬆跑會用心率當目標、強度課用配速。", "怎麼看配速和心率上限")}
      <div class="btn-row"><button class="btn tonal" id="d-adj">調整這堂課</button><button class="btn outline" id="d-x">關閉</button></div>`, (box, close) => {
      box.querySelector("#d-x").onclick = close;
      box.querySelector("#d-adj").onclick = () => { close(); adjustSheet(day, w.days.filter((x) => x.editable && x.date !== day.date && x.status !== "done"), refresh); };
    });
  };
  document.querySelectorAll("[data-detail]").forEach((b) => (b.onclick = () => openDetail(b.dataset.detail)));
  document.querySelectorAll("[data-adjust]").forEach((b) => (b.onclick = () => openAdjust(b.dataset.adjust)));
  bindDragSwap(refresh);
  document.querySelectorAll("[data-busy]").forEach((b) => (b.onclick = () => act(b, async () => {
    const on = b.dataset.busy === "1";
    await api("/api/week/busy", { method: "POST", body: { on } });
    toast(on ? "這週剩下的日子已經減量" : "已取消，恢復原本的跑量",
      { undo: () => api("/api/week/busy", { method: "POST", body: { on: !on } }), after: refresh });
    refresh();
  })));
  document.querySelectorAll(".wk [data-act]").forEach((li) => {
    const run = () => {
      const i = li.dataset.act.indexOf(":"), k = li.dataset.act.slice(0, i), v = li.dataset.act.slice(i + 1);
      if (k === "go") go(v); else if (k === "detail") openDetail(v); else if (k === "adjust") openAdjust(v);
    };
    li.onclick = run;
    li.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); run(); } };
  });
  if (m) {
    const [y, mo] = m.month.split("-").map(Number);
    const shift = (n) => { S.pym = localISO(new Date(y, mo - 1 + n, 1)).slice(0, 7); refresh(); };
    document.getElementById("pm-prev").onclick = () => shift(-1);
    document.getElementById("pm-next").onclick = () => shift(1);
    document.querySelectorAll("[data-day]").forEach((b) => (b.onclick = () => {
      const d = m.days.find((x) => x.date === b.dataset.day);
      if (d.activity_id) return go(`#/workout/${encodeURIComponent(d.activity_id)}`);
      if (d.race) return sheet(`<h2>${esc(d.race.name)}</h2><p class="muted" style="margin-top:4px">${d.date.replaceAll("-", "/")}</p>
        <p style="margin-top:10px">${esc(d.race.summary)}</p>
        <div class="btn-row"><button class="btn tonal" data-go="#/me/settings/goal">修改行程</button></div>`, (box, close) => { bindCommon(box); box.querySelectorAll("[data-go]").forEach((x) => x.addEventListener("click", close)); });
      if (d.activity_id && d.plan == null) return go(`#/workout/${encodeURIComponent(d.activity_id)}`);
      if (!d.editable) return sheet(`<h2>${d.weekday} ${+d.date.slice(5, 7)}/${+d.date.slice(8)}</h2><p class="muted" style="margin-top:6px">${d.past ? (d.plan ? `當天排的是「${esc(d.plan.title)}」，沒有跑步紀錄。` : "這天沒有排課，也沒有跑步紀錄。") : "太遠的日子還不能調整，最多可以排到 60 天後。"}</p>`);
      adjustSheet(d, d.swappable ? m.days.filter((x) => x.swappable && x.date !== d.date && !x.actual_km) : [], refresh);
    }));
  }
  document.querySelectorAll("[data-quick]").forEach((b) => (b.onclick = () => act(b, async () => {
    const day = w.days.find((d) => d.date === b.dataset.quick);
    await api("/api/override", { method: "PUT", body: { date: b.dataset.quick, kind: b.dataset.kind } });
    toast("課表已更新", { undo: () => undoOverride(day), after: refresh }); refresh();
  })));
  document.querySelectorAll("[data-resume]").forEach((b) => (b.onclick = () => act(b, async () => {
    await api("/api/plan/resume", { method: "POST" }); toast("已恢復課表"); refresh();
  })));
}

// ── 今天身體狀況（摘要頁）：還沒回報就問感覺，選完再問哪裡痛；回報過縮成一行，可以「修改」──
const FEEL = { 1: "很糟", 2: "累", 3: "普通", 4: "不錯", 5: "超好" };
const SORE = { 0: "不痠", 1: "肌肉有點痠", 2: "肌肉很痠" };
function checkinHtml(ck, open = false) {
  const answered = ck && ck.feeling != null;
  if (answered && !open) {
    const pain = ck.pain && ck.pain !== "none" ? `${S.meta.pain_sites[ck.pain] || ck.pain}痛` : ck.pain === "none" ? "都不痛" : "";
    const sore = ck.sore ? SORE[ck.sore] : "";
    return `<section class="card ck-done" id="ck"><span>${ico("check")}<b>今天的身體狀況</b>
      <small>${FEEL[ck.feeling]}${pain ? `・${esc(pain)}` : ""}${sore ? `・${sore}` : ""}${ck.skip ? "・今天休息" : ""}</small></span>
      <button class="btn small outline" id="ck-edit">修改</button></section>`;
  }
  return `<section class="card ck-card" id="ck" aria-labelledby="fh">
    <h2 id="fh">今天身體感覺如何？</h2>
    <div class="feel">${Object.entries(FEEL).map(([v, t]) => `<button data-feel="${v}" aria-pressed="${ck?.feeling == v}"><b>${v}</b>${t}</button>`).join("")}</div>
    <div class="ck-more" ${answered ? "" : "hidden"}>
      <h3>有沒有哪裡痛？</h3>
      <div class="pain">${[["none", "都不痛"], ...Object.entries(S.meta.pain_sites)].map(([k, t]) =>
        `<button data-pain="${k}" aria-pressed="${(ck?.pain || "") === k}">${t}</button>`).join("")}</div>
      <p class="muted" style="margin-top:6px">同一個地方連續痛 3 天，課表會自動暫停。</p>
      <h3 style="margin-top:14px">肌肉痠嗎？（練完的痠，不是痛）</h3>
      <div class="sore">${[[0, "不痠"], [1, "有點痠"], [2, "很痠"]].map(([k, t]) =>
        `<button data-sore="${k}" aria-pressed="${(ck?.sore ?? -1) === k}">${t}</button>`).join("")}</div>
      <button class="btn outline block" id="skip">今天沒辦法跑（跳過，不補）</button>
    </div>
  </section>`;
}

function bindCheckin(ck, refresh) {
  const box = document.getElementById("ck");
  if (!box) return;
  const redraw = (open) => { box.outerHTML = checkinHtml(ck, open); bindCheckin(ck, refresh); };
  const edit = document.getElementById("ck-edit");
  if (edit) edit.onclick = () => redraw(true);
  box.querySelectorAll("[data-feel]").forEach((b) => (b.onclick = () => act(b, async () => {
    const res = await api("/api/checkin", { method: "POST", body: { feeling: +b.dataset.feel } });
    ck = { ...(ck || {}), feeling: +b.dataset.feel };
    if (checkinSheet(res.advice, refresh)) return;
    toast(res.plan.notes.find((n) => n.includes("恢復分數")) || "收到，還有哪裡痛嗎？");
    redraw(true);
  })));
  box.querySelectorAll("[data-pain]").forEach((b) => (b.onclick = () => act(b, async () => {
    const res = await api("/api/checkin", { method: "POST", body: { pain: b.dataset.pain } });
    ck = { ...(ck || {}), pain: b.dataset.pain };
    if (res.plan.stoploss?.some((x) => x.rule === "pain")) toast("已暫停課表，先休息、建議就醫");
    if (!checkinSheet(res.advice, refresh)) { toast(b.dataset.pain === "none" ? "收到，今天好好跑" : "記下了"); refresh(); }
  })));
  box.querySelectorAll("[data-sore]").forEach((b) => (b.onclick = () => act(b, async () => {
    const res = await api("/api/checkin", { method: "POST", body: { sore: +b.dataset.sore } });
    ck = { ...(ck || {}), sore: +b.dataset.sore };
    if (!checkinSheet(res.advice, refresh)) { toast("收到"); refresh(); }
  })));
  const skip = document.getElementById("skip");
  if (skip) skip.onclick = () => act(skip, async () => {
    await api("/api/checkin", { method: "POST", body: { skip: true } });
    toast("今天改成休息；這堂不會補回來", { undo: () => api("/api/checkin", { method: "POST", body: { skip: false } }), after: refresh });
    refresh();
  });
}

// 填完身體狀況：今天要不要改課、痛的地方怎麼處理
function checkinSheet(a, refresh) {
  if (!a || (!a.severity && !a.care && !a.sore)) return false;
  const c = a.care, today = localISO();
  const list = (t, xs) => (xs && xs.length ? `<h3>${t}</h3><ul>${xs.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "");
  sheet(`
    <h2>${esc(a.headline || "記下了")}</h2>
    ${a.why.length ? `<p class="muted" style="margin-top:4px">因為：${esc(a.why.join("、"))}</p>` : ""}
    ${a.plan && a.options.length ? `<p style="margin-top:8px">${a.target_label || "今天"}排的是「${esc(a.plan.title)}」。要怎麼調整？</p>${optionsHtml(a.options, "ck")}` : ""}
    ${c ? `<div class="care" style="margin-top:12px">
      <h2 style="font-size:1.0625rem">${esc(c.label)}痛：可以先這樣處理</h2>
      ${c.likely ? `<p style="margin-top:4px">${esc(c.likely)}</p>` : ""}
      ${list("這幾天", c.do)}${list("復健肌力（不痛或微痛的範圍內做）", c.rehab)}${list("伸展放鬆", c.stretch)}
      <div class="tip alert" style="margin-top:12px"><h3>有以下情況請先給醫師或物理治療師看</h3><p>${esc(c.red_flags.join("、"))}。</p></div>
      <p class="muted" style="margin-top:8px">${c.stop_in > 0 ? `同一個地方再痛 ${c.stop_in} 天，課表會自動暫停。` : "已經連續痛 3 天，課表暫停中。"}這些是一般性的建議，不能取代診斷。</p>
    </div>` : ""}
    ${a.sore ? `<div style="margin-top:12px">${soreGuideHtml(a.sore)}
      <h3 style="margin-top:10px">這幾天可以這樣做</h3><ul>${a.sore.do.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
      <p class="muted" style="margin-top:6px">${esc(a.sore.note)}</p></div>` : ""}
    <div class="btn-row" style="margin-top:12px">${a.sore
      ? `<button class="btn tonal" data-go="#/strength/${a.sore.date}/recovery">看動態恢復菜單</button>`
      : `<button class="btn tonal" data-go="#/strength/${today}/mobility">做 10 分鐘伸展</button>`}<button class="btn outline" id="ckclose">關閉</button></div>`,
  (box, close) => {
    bindCommon(box); box.querySelectorAll("[data-go]").forEach((x) => x.addEventListener("click", close));
    bindOptions("ck", a.options, () => refresh());
    box.querySelector("#ckclose").onclick = () => { close(); refresh(); };
  });
  return true;
}

// 復原單日改課：回到改之前的樣子（原本有手動改過就改回去，沒有就恢復自動排課）
function undoOverride(day) {
  const p = day?.plan;
  if (p?.override) return api("/api/override", { method: "PUT", body: { date: day.date, kind: p.kind, km: p.distance_km || null } });
  return api(`/api/override?date=${day.date}`, { method: "DELETE" });
}

function adjustSheet(day, others, done) {
  const p = day.plan || {}, dateStr = day.date;
  sheet(`
    <h2>${day.weekday} ${+dateStr.slice(5, 7)}/${+dateStr.slice(8)}：${esc(p.title || "休息日")}</h2>
    ${p.summary ? `<p class="muted" style="margin-top:4px">${esc(p.summary)}</p>` : ""}
    ${p.steps?.length ? `<p style="margin-top:8px"><b>整堂共 ${fmt(p.distance_km, 1)} km${p.minutes ? `、約 ${p.minutes} 分鐘` : ""}</b></p>
      <ul class="steps-list">${stepsHtml(p.steps)}</ul>` : ""}
    ${p.projected ? `<p class="muted" style="margin-top:4px">這是預估的課。你在這裡改的內容會固定下來。</p>` : ""}
    <h3 style="margin-top:16px">改成</h3>
    <div class="opts">${KINDS.map(([k, t, sub]) => `<button class="opt" data-kind="${k}" aria-pressed="${p.kind === k}"><b>${t}</b><small>${sub}</small></button>`).join("")}</div>
    ${p.why ? `<p class="why-line">原本為什麼排這堂：${esc(p.why)}</p>` : ""}
    <div class="form"><label><span>距離（公里，留空 = 自動）</span><input type="number" id="mins" min="1" max="60" step="0.5" value="${p.override && p.distance_km ? p.distance_km : ""}"></label></div>
    <p class="muted" style="margin-top:6px">提醒：手動改的課不會被自動排課覆蓋，但也不會影響整季的跑量曲線。</p>
    ${others.length ? `<h3 style="margin-top:16px">跟另一天換</h3>
      <div class="chips" style="margin-top:8px">${others.map((o) => `<button class="btn small outline" data-swap="${o.date}">${o.weekday}（${esc(o.plan?.title || "休息")}）</button>`).join("")}</div>` : ""}
    <div class="btn-row" style="margin-top:20px">
      ${p.override ? `<button class="btn outline" id="reset">恢復自動排課</button>` : ""}
      <button class="btn tonal" id="cancel">取消</button></div>`, (box, close) => {
    const km = () => { const v = +box.querySelector("#mins").value; return v >= 1 ? v : null; };
    box.querySelectorAll("[data-kind]").forEach((b) => (b.onclick = () => act(b, async () => {
      await api("/api/override", { method: "PUT", body: { date: dateStr, kind: b.dataset.kind, km: km() } });
      close(); toast("課表已更新，行事曆也會跟著改", { undo: () => undoOverride(day), after: done }); done();
    })));
    box.querySelectorAll("[data-swap]").forEach((b) => (b.onclick = () => act(b, async () => {
      await api("/api/swap", { method: "POST", body: { a: dateStr, b: b.dataset.swap } });
      close(); toast("已交換兩天的課", { undo: () => api("/api/swap", { method: "POST", body: { a: dateStr, b: b.dataset.swap } }), after: done }); done();
    })));
    const reset = box.querySelector("#reset");
    if (reset) reset.onclick = () => act(reset, async () => {
      await api(`/api/override?date=${dateStr}`, { method: "DELETE" });
      close(); toast("已恢復自動排課", { undo: () => undoOverride(day), after: done }); done();
    });
    box.querySelector("#cancel").onclick = close;
  });
}

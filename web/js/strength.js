"use strict";
// 休息日菜單：肌力、跑姿協調、伸展、動態恢復

const ST_CARDIO = [["walk", "走路"], ["bike", "騎車"], ["swim", "游泳"], ["none", "不做"]];

async function viewStrength(ds, routine, opts = {}) {
  const qs = new URLSearchParams();
  if (routine) qs.set("routine", routine);
  for (const k of ["minutes", "office", "cardio"]) if (opts[k] != null) qs.set(k, opts[k]);
  const r = await api(`/api/strength/${ds}${qs.toString() ? `?${qs}` : ""}`);
  const d = new Date(ds + "T00:00:00");
  const rest = r.kind !== "recovery" ? "休息日" : "恢復日";
  const gear = r.equip.length ? "徒手為主" : "不用器材";
  const locked = r.done;
  $app.innerHTML = `
    ${appbar(r.title, { back: true })}
    <section class="card warm">
      <span class="muted">${d.getMonth() + 1}/${d.getDate()} ${rest} · 約 ${r.est_min} 分鐘 · ${gear}${r.office ? " · 辦公室版" : ""}</span>
      <h2 style="font-size:1.375rem;margin-top:2px">${esc(r.title)}</h2>
      <p style="margin-top:6px">${esc(r.why)}</p>
      ${locked ? "" : `
      <div class="st-ctl">
        <span class="st-lab">時間</span>
        <div class="seg" role="group" aria-label="菜單長度">${r.lengths.map((m) => `<button data-min="${m}" aria-pressed="${m === r.minutes}">${m} 分</button>`).join("")}</div>
      </div>
      ${r.kind === "recovery" ? `<div class="st-ctl">
        <span class="st-lab">有氧</span>
        <div class="seg" role="group" aria-label="輕鬆有氧">${ST_CARDIO.map(([k, t]) => `<button data-cardio="${k}" aria-pressed="${k === r.cardio}">${t}</button>`).join("")}</div>
      </div>` : ""}
      <label class="check st-office"><input type="checkbox" id="office" ${r.office ? "checked" : ""}>辦公室版（不用躺地板、不跳）</label>
      <div class="st-switch">${r.others.map((o) => `<button class="mini" data-theme="${o.id}">改做${esc(o.title)}</button>`).join("")}</div>`}
    </section>
    ${r.kind === "recovery" ? soreGuideHtml() : ""}
    <ol class="st-list">
      ${r.items.map((it, i) => `<li class="card st-item" data-i="${i}">
        <label class="st-check"><input type="checkbox" aria-label="完成 ${esc(it.name)}"${locked ? " checked" : ""}><span></span></label>
        <div class="st-body">
          <div class="st-head"><b>${esc(it.name)}</b><span class="chip">${esc(it.cat_label)}</span>${it.new ? `<span class="chip st-new">新難度</span>` : ""}</div>
          <span class="st-dose num">${esc(it.dose)}</span>
          <p class="muted">${esc(it.cue)}</p>
          ${it.easier ? `<p class="st-easier">太難的話：${esc(it.easier)}</p>` : ""}
          ${it.next_in ? `<p class="st-next">再做 ${it.next_in} 次就升級</p>` : ""}
          <div class="st-btns">
            ${Demo.has(it.id) ? `<button class="btn outline st-demo" data-demo="${i}" aria-label="看${esc(it.name)}的示範動畫">${ico("play")}示範</button>` : ""}
            ${it.secs ? `<button class="btn tonal st-timer" data-secs="${it.secs}">${ico("clock")}計時 ${it.secs} 秒</button>` : ""}
            ${locked ? "" : `<button class="btn outline st-swap" data-swap="${i}" aria-label="把${esc(it.name)}換一個">換一個</button>`}
          </div>
        </div></li>`).join("")}
    </ol>
    <p class="muted" style="margin:12px 4px">${r.kind === "recovery"
      ? "全程保持可以講話的強度。越做越痛、或痛在某一個點，就停下來，改填「哪裡痛」。"
      : "動作會痛就停下來；練完有點痠是正常的，刺痛不是。"}</p>
    ${locked
      ? `<div class="note-card">${ico("check")}<span><b>今天的${esc(r.title)}已完成</b>，夥伴拿到 ${r.xp} 點經驗值。</span></div>
         <button class="btn outline block" id="undo" style="margin-top:10px">取消完成</button>`
      : `<button class="btn block" id="done" style="margin-top:4px">${ico("check")}全部做完了（+${r.xp} 經驗值）</button>`}
    ${statsHtml(r.stats)}`;
  bindCommon();
  const q = (id) => document.getElementById(id);
  const cur = { minutes: r.minutes, office: r.office, cardio: r.cardio };
  const reload = (change) => viewStrength(ds, change.theme || r.id, { ...cur, ...change, theme: undefined });
  document.querySelectorAll("[data-min]").forEach((b) => (b.onclick = () => act(b, () => reload({ minutes: +b.dataset.min }))));
  document.querySelectorAll("[data-cardio]").forEach((b) => (b.onclick = () => act(b, () => reload({ cardio: b.dataset.cardio }))));
  document.querySelectorAll("[data-theme]").forEach((b) => (b.onclick = () => act(b, () => reload({ theme: b.dataset.theme }))));
  if (q("office")) q("office").onchange = (e) => reload({ office: e.target.checked });
  document.querySelectorAll("[data-demo]").forEach((b) => (b.onclick = () => showDemo(r.items[+b.dataset.demo])));
  document.querySelectorAll("[data-swap]").forEach((b) => (b.onclick = () => act(b, async () => {
    await api(`/api/strength/${ds}/swap`, { method: "POST", body: { index: +b.dataset.swap } });
    await viewStrength(ds, r.id);
    document.querySelector(`.st-item[data-i="${b.dataset.swap}"]`)?.scrollIntoView({ block: "center" });
  })));
  if (q("done")) q("done").onclick = (e) => act(e.currentTarget, async () => {
    await api(`/api/strength/${ds}`, { method: "POST", body: { routine: r.id, done: true } });
    toast(`完成！夥伴 +${r.xp} 經驗值`); viewStrength(ds, r.id);
  });
  if (q("undo")) q("undo").onclick = (e) => act(e.currentTarget, async () => {
    await api(`/api/strength/${ds}`, { method: "POST", body: { routine: r.id, done: false } }); viewStrength(ds, r.id);
  });
  document.querySelectorAll(".st-timer").forEach((b) => (b.onclick = () => {
    if (b.dataset.t) { clearInterval(+b.dataset.t); delete b.dataset.t; b.innerHTML = `${ico("clock")}計時 ${b.dataset.secs} 秒`; return; }
    let left = +b.dataset.secs;
    const tick = () => {
      b.innerHTML = `${ico("clock")}<span class="num">${left}</span> 秒（點一下停止）`;
      if (left-- <= 0) {
        clearInterval(+b.dataset.t); delete b.dataset.t;
        b.innerHTML = `${ico("check")}時間到`;
        navigator.vibrate?.(300);
        b.closest(".st-item").querySelector("input").checked = true;
      }
    };
    tick(); b.dataset.t = setInterval(tick, 1000);
  }));
}

// 痠和痛怎麼分（恢復日菜單和填完身體狀況時都會用到）
function soreGuideHtml(g) {
  g = g || {
    sore: ["練完 1–3 天出現，第 2 天最明顯", "兩腳差不多、整塊肌肉痠", "動一動、熱身之後會好一點"],
    pain: ["只有一邊、某一個點特別痛", "越跑越痛，或走路、上下樓梯就痛", "腫起來、按骨頭會痛"],
  };
  const li = (xs) => xs.map((x) => `<li>${esc(x)}</li>`).join("");
  return `<section class="card st-guide">
    <h3>痠和痛怎麼分</h3>
    <div class="st-cols">
      <div><b class="ok">肌肉痠：可以輕鬆動一動</b><ul>${li(g.sore)}</ul></div>
      <div><b class="bad">比較像受傷：先別練</b><ul>${li(g.pain)}</ul></div>
    </div>
  </section>`;
}

function statsHtml(s) {
  if (!s || !s.month) return "";
  const by = Object.entries(s.by_theme).map(([t, n]) => `${esc(t)} ${n}`).join("、");
  return `<section class="card st-stats">
    <h3>這個月做了 <span class="num">${s.month}</span> 次</h3>
    <p class="muted">${by}</p>
    ${s.level_ups.length ? `<p style="margin-top:6px">已經升級的動作：${s.level_ups.map(esc).join("、")}</p>` : ""}
  </section>`;
}

// 動作示範：底部視窗播放火柴人動畫
function showDemo(it) {
  sheet(`<h2>${esc(it.name)}</h2>
    <p class="st-dose num" style="margin-top:2px">${esc(it.dose)}</p>
    ${Demo.html(it.id)}
    ${it.tips && it.tips.length ? `<div class="dm-tips"><h3>訣竅</h3><ul>${it.tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
      ${it.mistake ? `<p class="dm-mistake"><b>常見錯誤：</b>${esc(it.mistake)}</p>` : ""}</div>` : `<p style="margin-top:8px">${esc(it.cue)}</p>`}
    ${it.easier ? `<p class="st-easier">太難的話：${esc(it.easier)}</p>` : ""}
    <p class="muted" style="margin-top:8px;font-size:.8125rem">深色是靠近你的那一側，淺色是另一側。動畫只示意動作方向，做的時候照自己的速度。</p>
    <button class="btn outline block" id="dmclose" style="margin-top:12px">關閉</button>`,
  (box, close) => {
    Demo.play(box.querySelector(".dm-box-wrap"), it.id);
    box.querySelector("#dmclose").onclick = close;
  });
}

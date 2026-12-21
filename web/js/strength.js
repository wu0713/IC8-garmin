"use strict";
// 休息日菜單：肌力、跑姿協調、伸展、動態恢復

const ST_CARDIO = [["walk", "走路"], ["bike", "騎車"], ["swim", "游泳"], ["none", "不做"]];

// 這天勾了哪些動作（存在這台手機上，重新整理不會不見）
const stChecks = {
  key: (ds) => `ic8_st_${ds}`,
  get(ds) { try { return new Set(JSON.parse(localStorage.getItem(this.key(ds)) || "[]")); } catch { return new Set(); } },
  set(ds, set) { try { localStorage.setItem(this.key(ds), JSON.stringify([...set])); } catch { /* 隱私模式 */ } },
};
const stMin = (sec) => Math.max(1, Math.round(sec / 60));

async function stLoad(ds, routine, opts = {}) {
  const qs = new URLSearchParams();
  if (routine) qs.set("routine", routine);
  for (const k of ["minutes", "office", "cardio"]) if (opts[k] != null) qs.set(k, opts[k]);
  const [r] = await Promise.all([api(`/api/strength/${ds}${qs.toString() ? `?${qs}` : ""}`), loadChars().catch(() => null)]);
  return r;
}

async function stFinish(ds, r) {
  await api(`/api/strength/${ds}`, { method: "POST", body: { routine: r.id, done: true } });
  stChecks.set(ds, new Set(r.items.map((i) => i.id)));
}

async function viewStrength(ds, routine, opts = {}) {
  const r = await stLoad(ds, routine, opts);
  const locked = r.done;
  const checked = locked ? new Set(r.items.map((i) => i.id)) : stChecks.get(ds);
  const open = !!opts.open;
  $app.innerHTML = `
    ${appbar(r.kind === "recovery" ? "恢復日" : "休息日任務", { back: true })}
    <section class="card st-head-card">
      <h2>${esc(r.title)}</h2>
      <p class="st-meta">約 ${r.est_min} 分鐘 · ${r.items.length} 個動作${r.equip.length ? "" : " · 不用器材"}${r.office ? " · 辦公室版" : ""}</p>
      <p class="muted st-why">${esc(r.why)}</p>
      ${(r.notes || []).map((t) => `<p class="st-note">${ico("info")}<span>${esc(t)}</span></p>`).join("")}
      ${locked ? "" : `
      <div class="st-row">
        <div class="seg" role="group" aria-label="菜單長度">${r.lengths.map((m) => `<button data-min="${m}" aria-pressed="${m === r.minutes}">${m} 分</button>`).join("")}</div>
        <button class="btn outline st-adjust" id="adjust" aria-expanded="${open}">調整</button>
      </div>
      <div class="st-more" ${open ? "" : "hidden"}>
        ${r.kind === "recovery" ? `<p class="st-lab">恢復日的有氧</p>
          <div class="seg" role="group" aria-label="輕鬆有氧">${ST_CARDIO.map(([k, t]) => `<button data-cardio="${k}" aria-pressed="${k === r.cardio}">${t}</button>`).join("")}</div>` : ""}
        <label class="check st-office"><input type="checkbox" id="office" ${r.office ? "checked" : ""}>辦公室版（不用躺地板、不跳）</label>
        <p class="st-lab">改做別的主題</p>
        <div class="st-switch">${r.others.map((o) => `<button class="chip-btn" data-theme="${o.id}">${esc(o.title)}</button>`).join("")}</div>
      </div>
      <button class="btn block st-go" data-go="#/strength/${ds}/go">${ico("play")}開始整份跟著做</button>`}
    </section>
    ${r.kind === "recovery" ? soreGuideHtml() : ""}
    <ol class="st-list">
      ${r.items.map((it, i) => `<li class="card st-item${checked.has(it.id) ? " is-done" : ""}" data-i="${i}">
        <label class="st-check"><input type="checkbox" data-check="${i}" aria-label="完成 ${esc(it.name)}"${checked.has(it.id) ? " checked" : ""}${locked ? " disabled" : ""}><span></span></label>
        <div class="st-body">
          <button class="st-name" data-demo="${i}" aria-label="看${esc(it.name)}的示範"><b>${esc(it.name)}</b>${it.new ? `<span class="chip st-new">新難度</span>` : ""}</button>
          <span class="st-dose num">${esc(it.dose)}<span class="st-est"> · 約 ${stMin(it.est)} 分</span></span>
          <p class="muted">${esc(it.cue)}</p>
          ${it.easier ? `<p class="st-easier">太難的話：${esc(it.easier)}</p>` : ""}
          ${it.next_in ? `<p class="st-next">再做 ${it.next_in} 次就升級</p>` : ""}
          <div class="st-btns">
            ${Demo.has(it.id) ? `<button class="btn outline st-demo" data-demo="${i}" aria-label="看${esc(it.name)}的示範動畫">${ico("play")}示範</button>` : ""}
            ${locked ? "" : `<button class="btn outline st-swap" data-swap="${i}" aria-label="把${esc(it.name)}換一個">換一個</button>`}
          </div>
        </div></li>`).join("")}
    </ol>
    <p class="muted" style="margin:12px 4px">${r.kind === "recovery"
      ? "全程保持可以講話的強度。越做越痛、或痛在某一個點，就停下來，改填「哪裡痛」。"
      : "動作會痛就停下來；練完有點痠是正常的，刺痛不是。"}</p>
    ${locked ? `<button class="btn outline block" id="undo" style="margin-top:10px">取消完成</button>` : ""}
    ${statsHtml(r.stats)}
    <div class="st-bar-space" aria-hidden="true"></div>
    <div class="st-bar${locked ? " done" : ""}" role="status">
      <span class="st-prog"><b class="num" id="stcount"></b><span class="segbar"><span id="stfill"></span></span></span>
      <button class="btn" id="done">${locked ? `${ico("check")}已完成` : `${ico("check")}做完了 +${r.xp}`}</button>
    </div>`;
  bindCommon();
  const q = (id) => document.getElementById(id);
  const cur = { minutes: r.minutes, office: r.office, cardio: r.cardio };
  const reload = (change) => viewStrength(ds, change.theme || r.id, { ...cur, ...change, theme: undefined, open: true });
  document.querySelectorAll("[data-min]").forEach((b) => (b.onclick = () => act(b, () => viewStrength(ds, r.id, { ...cur, minutes: +b.dataset.min }))));
  document.querySelectorAll("[data-cardio]").forEach((b) => (b.onclick = () => act(b, () => reload({ cardio: b.dataset.cardio }))));
  document.querySelectorAll("[data-theme]").forEach((b) => (b.onclick = () => act(b, () => viewStrength(ds, b.dataset.theme, { ...cur }))));
  if (q("office")) q("office").onchange = (e) => reload({ office: e.target.checked });
  if (q("adjust")) q("adjust").onclick = (e) => {
    const more = document.querySelector(".st-more"), on = more.hidden;
    more.hidden = !on; e.currentTarget.setAttribute("aria-expanded", on);
  };
  // 進度列：勾幾個、還剩幾分鐘
  const progress = () => {
    const ids = r.items.map((i) => i.id), n = ids.filter((x) => checked.has(x)).length;
    const left = r.items.filter((i) => !checked.has(i.id)).reduce((s, i) => s + i.est, 0);
    q("stcount").textContent = locked ? "今天完成了" : n === ids.length ? "全部勾完了！" : `${n} / ${ids.length} 完成 · 約剩 ${stMin(left)} 分`;
    q("stfill").style.width = `${(n / ids.length) * 100}%`;
    q("done").classList.toggle("ready", !locked && n === ids.length);
    q("done").classList.toggle("outline", !locked && n < ids.length);
  };
  progress();
  document.querySelectorAll("[data-check]").forEach((c) => (c.onchange = () => {
    const it = r.items[+c.dataset.check];
    c.checked ? checked.add(it.id) : checked.delete(it.id);
    stChecks.set(ds, checked);
    c.closest(".st-item").classList.toggle("is-done", c.checked);
    progress();
  }));
  document.querySelectorAll("[data-demo]").forEach((b) => (b.onclick = () => showDemo(r.items[+b.dataset.demo], r.partner)));
  document.querySelectorAll("[data-swap]").forEach((b) => (b.onclick = () => act(b, async () => {
    await api(`/api/strength/${ds}/swap`, { method: "POST", body: { index: +b.dataset.swap } });
    await viewStrength(ds, r.id);
    document.querySelector(`.st-item[data-i="${b.dataset.swap}"]`)?.scrollIntoView({ block: "center" });
  })));
  q("done").onclick = (e) => {
    if (locked) return;
    act(e.currentTarget, async () => {
      await stFinish(ds, r);
      stCelebrate(r);
      viewStrength(ds, r.id);
    });
  };
  if (q("undo")) q("undo").onclick = (e) => act(e.currentTarget, async () => {
    await api(`/api/strength/${ds}`, { method: "POST", body: { routine: r.id, done: false } });
    stChecks.set(ds, new Set()); viewStrength(ds, r.id);
  });
}

// 做完的慶祝：夥伴跳出來
function stCelebrate(r) {
  const pet = r.partner;
  sheet(`<div class="st-cele">
      ${pet ? `<span class="st-cele-pet">${charThumb(pet.species, pet.stage)}</span>` : ico("check")}
      <h2>${esc(r.title)}完成！</h2>
      <p>${pet ? `${esc(pet.name)}拿到 ${r.xp} 點經驗值` : `夥伴拿到 ${r.xp} 點經驗值`}${stPetWord(pet, "e") || "。"}</p>
      <button class="btn block" id="celeok" style="margin-top:14px">好</button></div>`,
  (box, close) => {
    box.querySelector("#celeok").onclick = close;
    stSay(`${stPetWord(pet, "o") ? stPetWord(pet, "o") + "，" : ""}今天的${r.title}完成了`, pet);
  });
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

// 動作示範：底部視窗播放動畫，夥伴在角落陪練、數下數（可以出聲）
const ST_PITCH = { fox_spirit: 1.25, succubus: 1.2, spirit: 1.4, sea_dragon: 1.0, paladin: 0.95, beast_tamer: 1.1, necromancer: 0.8,
  golem: 0.6, demon: 0.75, orc: 0.7, goblin: 1.5, flame_dragon: 0.85 };

function stVoiceOn() { try { return localStorage.getItem("ic8_voice") !== "0"; } catch { return true; } }
function stSetVoice(on) { try { localStorage.setItem("ic8_voice", on ? "1" : "0"); } catch { /* 隱私模式 */ } }

// 念出來：用手機內建的語音（不用下載檔案）。沒有中文語音或瀏覽器不支援就只顯示文字。
function stSay(text, pet) {
  if (!stVoiceOn() || !("speechSynthesis" in window)) return;
  const u = new SpeechSynthesisUtterance(text);
  const vs = speechSynthesis.getVoices();
  const v = vs.find((x) => /zh[-_]TW/i.test(x.lang)) || vs.find((x) => /zh/i.test(x.lang));
  if (v) u.voice = v;
  u.lang = v?.lang || "zh-TW";
  u.rate = 1.05;
  u.pitch = Math.max(0.1, Math.min(2, ST_PITCH[pet?.species] || 1));
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

// 夥伴的口頭禪（voices.json 的零件），讓每隻講話有自己的味道
function stPetWord(pet, key) {
  const v = pet && S.voices?.[pet.species];
  const parts = v ? { ...v.parts, ...(pet.stage <= 1 ? v.young || {} : {}) } : {};
  const xs = parts[key] || [];
  return xs.length ? xs[Math.floor(Math.random() * xs.length)] : "";
}

// 依份量決定怎麼陪練：數下數、倒數計時，或「趟、公尺」這類自己按下一趟
function stDose(it) {
  const d = it.dose;
  const num = (re) => +((d.match(re) || [])[1] || 0);
  const mins = num(/(\d+)\s*分鐘/);
  const secs = it.secs || mins * 60 || num(/(\d+)\s*秒/);
  const reps = num(/(\d+)\s*[下次圈]/);
  const trips = num(/(\d+)\s*[趟輪]/);
  const sets = reps || secs ? num(/(\d+)\s*組/) || 1 : 1;
  const perSide = /每側|每邊/.test(d) && !Demo.alt(it.id);
  const mode = secs ? "timer" : reps ? "count" : "manual";
  const total = mode === "manual" ? trips || 1 : null;
  // 一段一段做：每組 ×（每側就左右各一段）
  const blocks = [];
  for (let k = 1; k <= sets; k++) for (const side of perSide ? [1, 2] : [0]) blocks.push({ set: k, side });
  return { mode, reps, secs, sets, perSide, total, blocks, fast: Demo.cycleMs(it.id) < 1200 };
}

function stGoLabel(dose) {
  if (dose.mode === "timer") return dose.secs >= 60 ? `計時 ${Math.round(dose.secs / 60)} 分鐘` : `計時 ${dose.secs} 秒`;
  if (dose.mode === "count") return `數 ${dose.reps} 下`;
  return dose.total > 1 ? `記 ${dose.total} 趟` : "跟著做";
}

// ───────────── 陪練元件：動畫 + 夥伴數數，示範視窗和整份跟著做共用 ─────────────
function coachHtml(it, pet) {
  return `<div class="dm-stage">
      ${Demo.html(it.id)}
      <div class="dm-pet" aria-live="polite">
        <span class="dm-bubble" hidden></span>
        ${pet ? `<span class="dm-pet-img">${charThumb(pet.species, pet.stage)}</span>` : ""}
      </div>
    </div>
    ${Demo.is3D(it.id) ? `<p class="muted dm-hint">左右拖曳畫面可以換角度看</p>` : ""}
    <div class="dm-ctl">
      <button class="btn block dm-go">${ico("play")}跟著做（${stGoLabel(stDose(it))}）</button>
      <button class="btn outline dm-sound" aria-pressed="${stVoiceOn()}">${stVoiceOn() ? "聲音開" : "聲音關"}</button>
    </div>`;
}

// autoRest：組與組之間自動休息幾秒後繼續（整份跟著做用）；autoStart：一打開就開始
function mountCoach(root, it, pet, { onComplete, autoRest = 0, autoStart = false, greet = "" } = {}) {
  const dose = stDose(it);
  const bubble = root.querySelector(".dm-bubble"), petEl = root.querySelector(".dm-pet-img"), go = root.querySelector(".dm-go");
  const hop = () => { if (petEl) { petEl.classList.remove("hop"); void petEl.offsetWidth; petEl.classList.add("hop"); } };
  const talk = (text, speak = text) => { bubble.hidden = false; bubble.textContent = text; hop(); if (speak) stSay(speak, pet); };
  const o = () => stPetWord(pet, "o"), e = () => stPetWord(pet, "e");
  let state = "idle", bi = 0, n = 0, timer = null, alive = true;
  const block = () => dose.blocks[bi];
  const sideWord = (b) => (b.side === 1 ? "（第一邊）" : b.side === 2 ? "（另一邊）" : "");
  const setGo = (html) => (go.innerHTML = html);
  const stopTimer = () => { clearInterval(timer); timer = null; };
  const restThen = (secs, label, fn) => {
    let left = secs;
    setGo(`跳過休息，${label}`);
    state = "rest";
    timer = setInterval(() => {
      left -= 1;
      if (left <= 0) { stopTimer(); fn(); return; }
      bubble.textContent = `休息 ${left} 秒`;
      if (left <= 3) stSay(String(left), pet);
    }, 1000);
    restNext = fn;
  };
  let restNext = null;
  const finishBlock = () => {
    stopTimer();
    const b = block(), next = dose.blocks[bi + 1];
    if (!next) {
      state = "done";
      talk(`${it.name}完成${e() || "！"}`, `${o() ? o() + "，" : ""}${it.name}完成`);
      navigator.vibrate?.(200);
      setGo(`${ico("play")}再做一次`);
      onComplete?.();
      return;
    }
    state = "wait"; bi += 1;
    const label = next.set === b.set ? "換另一邊" : `第 ${next.set} 組${sideWord(next)}`;
    if (next.set === b.set) talk("換另一邊", "換另一邊");
    else talk(`第 ${b.set} 組完成${e() || "！"}休息一下`, `${o() ? o() + "，" : ""}第 ${b.set} 組完成，休息一下`);
    if (autoRest) restThen(next.set === b.set ? 5 : autoRest, label, startBlock);
    else setGo(`${ico("play")}開始${label}`);
  };
  const startBlock = () => {
    if (!alive) return;
    stopTimer(); state = "run"; n = 0;
    const b = block();
    player.restart();
    if (dose.mode === "timer") {
      let left = dose.secs;
      setGo("停止");
      talk(dose.secs >= 60 ? `${Math.round(left / 60)} 分鐘，開始` : `${left} 秒，開始`, "預備，開始");
      timer = setInterval(() => {
        left -= 1;
        if (left <= 0) { talk("時間到！", "時間到"); navigator.vibrate?.(300); finishBlock(); return; }
        const show = left >= 60 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : String(left);
        if (left >= 60 && left % 60 === 0) talk(show, `還有 ${left / 60} 分鐘`);
        else if (left < 60 && (left <= 5 || left % 10 === 0)) talk(show, String(left));
        else bubble.textContent = show;
      }, 1000);
    } else if (dose.mode === "count") {
      setGo("停止");
      talk(`數 ${dose.reps} 下${sideWord(b)}`, "預備，開始");
    } else {
      n = 1;
      talk(`第 1 趟${sideWord(b)}`, "第一趟，開始");
      setGo(dose.total > 1 ? "做完第 1 趟" : "做完了");
    }
  };
  const onLoop = () => {
    if (state !== "run" || dose.mode !== "count") { hop(); return; }
    n += 1;
    if (n >= dose.reps) { talk(`${dose.reps}！`, String(dose.reps)); finishBlock(); return; }
    if (dose.fast && n % 5) { bubble.textContent = String(n); hop(); return; }
    talk(String(n));
  };
  const player = Demo.play(root.querySelector(".dm-box-wrap"), it.id, { onLoop });
  go.onclick = () => {
    if (state === "idle" || state === "done") { bi = 0; return startBlock(); }
    if (state === "wait") return startBlock();
    if (state === "rest") { stopTimer(); return restNext?.(); }
    if (dose.mode === "manual") {
      if (n >= dose.total) return finishBlock();
      n += 1;
      talk(`第 ${n} 趟`, `第 ${n} 趟`);
      setGo(n >= dose.total ? "做完最後一趟" : `做完第 ${n} 趟`);
      return;
    }
    stopTimer(); state = "idle";
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    setGo(`${ico("play")}跟著做（${stGoLabel(dose)}）`);
  };
  root.querySelector(".dm-sound").onclick = (ev) => {
    const on = !stVoiceOn(); stSetVoice(on);
    ev.currentTarget.setAttribute("aria-pressed", on); ev.currentTarget.textContent = on ? "聲音開" : "聲音關";
    if (!on && "speechSynthesis" in window) speechSynthesis.cancel();
  };
  if (greet) talk(greet, autoStart ? greet : "");
  if (autoStart) setTimeout(() => alive && state === "idle" && startBlock(), 1800);
  return { stop() { alive = false; stopTimer(); player.stop(); if ("speechSynthesis" in window) speechSynthesis.cancel(); } };
}

function showDemo(it, pet) {
  let firstTime = false;
  try { firstTime = !localStorage.getItem("ic8_demo_seen"); localStorage.setItem("ic8_demo_seen", "1"); } catch { /* 隱私模式 */ }
  const dose = stDose(it);
  sheet(`<h2>${esc(it.name)}</h2>
    <p class="st-dose num" style="margin-top:2px">${esc(it.dose)}</p>
    <div class="dm-coach">${coachHtml(it, pet)}</div>
    <p class="muted dm-hint">${dose.mode === "manual" ? "每做完一趟按一下，夥伴幫你記。" : "按「跟著做」夥伴會數給你聽。"}iPhone 開靜音模式時聽不到聲音。</p>
    ${stTipsHtml(it)}
    <button class="btn outline block" id="dmclose" style="margin-top:12px">關閉</button>`,
  (box, close) => {
    const c = mountCoach(box.querySelector(".dm-coach"), it, pet,
      { greet: firstTime ? "按「跟著做」，我幫你數！" : pet ? `${pet.name}陪你做` : "" });
    box.querySelector("#dmclose").onclick = () => { c.stop(); close(); };
    const obs = new MutationObserver(() => { if (!box.isConnected) { c.stop(); obs.disconnect(); } });
    obs.observe(document.body, { childList: true });
  });
}

function stTipsHtml(it) {
  return `${it.tips && it.tips.length ? `<div class="dm-tips"><h3>訣竅</h3><ul>${it.tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
      ${it.mistake ? `<p class="dm-mistake"><b>常見錯誤：</b>${esc(it.mistake)}</p>` : ""}</div>` : `<p style="margin-top:8px">${esc(it.cue)}</p>`}
    ${it.easier ? `<p class="st-easier">太難的話：${esc(it.easier)}</p>` : ""}`;
}

// ───────────── 整份跟著做：一個接一個，中間休息，做完自動打勾 ─────────────
const ST_REST_BETWEEN = 20;   // 動作之間休息幾秒
const ST_REST_SETS = 30;      // 組與組之間

async function viewStrengthGo(ds) {
  const r = await stLoad(ds);
  const checked = stChecks.get(ds);
  let idx = r.items.findIndex((i) => !checked.has(i.id));
  if (idx < 0) idx = 0;
  let coach = null, restTimer = null;
  const pet = r.partner;
  const left = () => r.items.filter((i) => !checked.has(i.id)).reduce((s, i) => s + i.est, 0);
  const cleanup = () => { coach?.stop(); clearInterval(restTimer); };
  const render = () => {
    cleanup();
    const it = r.items[idx];
    const n = r.items.filter((i) => checked.has(i.id)).length;
    $app.innerHTML = `
      ${appbar(`跟著做：${r.title}`, { back: true })}
      <div class="go-prog"><span class="num">第 ${idx + 1} / ${r.items.length} 個 · 約剩 ${stMin(left())} 分</span>
        <span class="segbar"><span style="width:${(n / r.items.length) * 100}%"></span></span></div>
      <section class="card go-card">
        <h2>${esc(it.name)}</h2>
        <p class="st-dose num">${esc(it.dose)}</p>
        <div class="dm-coach">${coachHtml(it, pet)}</div>
        <details class="go-tips"><summary>訣竅和常見錯誤</summary>${stTipsHtml(it)}</details>
      </section>
      <div class="go-nav">
        <button class="btn outline" id="prev" ${idx === 0 ? "disabled" : ""}>上一個</button>
        <button class="btn outline" id="skip">${idx === r.items.length - 1 ? "結束" : "跳過這個"}</button>
      </div>`;
    bindCommon();
    coach = mountCoach($app.querySelector(".dm-coach"), it, pet, {
      autoRest: ST_REST_SETS, autoStart: true,
      greet: idx === 0 ? `${pet ? pet.name + "陪你，" : ""}第一個：${it.name}` : `下一個：${it.name}`,
      onComplete: () => { checked.add(it.id); stChecks.set(ds, checked); setTimeout(next, 1500); },
    });
    document.getElementById("prev").onclick = () => { idx = Math.max(0, idx - 1); render(); };
    document.getElementById("skip").onclick = () => next();
  };
  const next = () => {
    if (!$app.querySelector(".go-card")) return;          // 已經離開這頁
    const rest = r.items.findIndex((i, k) => k > idx && !checked.has(i.id));
    if (rest < 0 && r.items.every((i) => checked.has(i.id))) return finish();
    if (rest < 0) return finish();
    idx = rest;
    restScreen();
  };
  const restScreen = () => {
    cleanup();
    const it = r.items[idx];
    let t = ST_REST_BETWEEN;
    $app.innerHTML = `
      ${appbar(`跟著做：${r.title}`, { back: true })}
      <section class="card go-rest">
        ${pet ? `<span class="go-rest-pet">${charThumb(pet.species, pet.stage)}</span>` : ""}
        <p class="go-rest-t num" id="restt">${t}</p>
        <p>休息一下，喝口水</p>
        <p class="muted">下一個：<b>${esc(it.name)}</b>（${esc(it.dose)}）</p>
        <button class="btn block" id="gonow" style="margin-top:14px">${ico("play")}不休息，直接開始</button>
      </section>`;
    bindCommon();
    stSay(`休息一下，下一個是${it.name}`, pet);
    restTimer = setInterval(() => {
      t -= 1;
      const el = document.getElementById("restt");
      if (!el) return clearInterval(restTimer);
      el.textContent = t;
      if (t <= 0) { clearInterval(restTimer); render(); }
    }, 1000);
    document.getElementById("gonow").onclick = () => render();
  };
  const finish = async () => {
    cleanup();
    const n = r.items.filter((i) => checked.has(i.id)).length;
    const need = Math.ceil(r.items.length / 2);                 // 做到一半以上才算完成、拿經驗值
    const ok = r.done || n >= need;
    if (!r.done && ok) await stFinish(ds, r);
    $app.innerHTML = `
      ${appbar(r.title, { back: true })}
      <section class="card st-cele">
        ${pet ? `<span class="st-cele-pet">${charThumb(pet.species, pet.stage)}</span>` : ""}
        <h2>${n === r.items.length ? "全部做完了！" : `做了 ${n} / ${r.items.length} 個`}</h2>
        <p>${ok ? `${pet ? esc(pet.name) : "夥伴"}拿到 ${r.xp} 點經驗值${stPetWord(pet, "e") || "。"}` : `再做 ${need - n} 個就算完成，夥伴就能拿到經驗值。`}</p>
        <button class="btn block" data-go="#/strength/${ds}" style="margin-top:14px">回菜單</button>
      </section>`;
    bindCommon();
    if (ok) stSay(`${stPetWord(pet, "o") ? stPetWord(pet, "o") + "，" : ""}今天的${r.title}完成了，辛苦了`, pet);
  };
  window.addEventListener("hashchange", cleanup, { once: true });
  render();
}

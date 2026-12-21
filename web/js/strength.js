"use strict";
// 休息日菜單：肌力、跑姿協調、伸展、動態恢復

const ST_CARDIO = [["walk", "走路"], ["bike", "騎車"], ["swim", "游泳"], ["none", "不做"]];

async function viewStrength(ds, routine, opts = {}) {
  const qs = new URLSearchParams();
  if (routine) qs.set("routine", routine);
  for (const k of ["minutes", "office", "cardio"]) if (opts[k] != null) qs.set(k, opts[k]);
  const [r] = await Promise.all([api(`/api/strength/${ds}${qs.toString() ? `?${qs}` : ""}`), loadChars().catch(() => null)]);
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
  document.querySelectorAll("[data-demo]").forEach((b) => (b.onclick = () => showDemo(r.items[+b.dataset.demo], r.partner)));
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

function stDose(it) {
  const reps = +((it.dose.match(/(\d+)\s*[下次]/) || [])[1] || 0);
  const sets = +((it.dose.match(/(\d+)\s*組/) || [])[1] || 1);
  return { reps, sets, perSide: /每側|每邊/.test(it.dose), secs: it.secs || 0 };
}

function showDemo(it, pet) {
  const dose = stDose(it);
  const can3d = Demo.is3D(it.id);
  sheet(`<h2>${esc(it.name)}</h2>
    <p class="st-dose num" style="margin-top:2px">${esc(it.dose)}</p>
    <div class="dm-stage">
      ${Demo.html(it.id)}
      <div class="dm-pet" aria-live="polite">
        <span class="dm-bubble" hidden></span>
        ${pet ? `<span class="dm-pet-img">${charThumb(pet.species, pet.stage)}</span>` : ""}
      </div>
    </div>
    ${can3d ? `<p class="muted dm-hint">左右拖曳畫面可以換角度看</p>` : ""}
    <div class="dm-ctl">
      <button class="btn block" id="dmgo">${ico("play")}跟著做${dose.secs ? `（計時 ${dose.secs} 秒）` : dose.reps ? `（數 ${dose.reps} 下）` : ""}</button>
      <button class="btn outline dm-sound" id="dmsnd" aria-pressed="${stVoiceOn()}">${stVoiceOn() ? "聲音開" : "聲音關"}</button>
    </div>
    ${it.tips && it.tips.length ? `<div class="dm-tips"><h3>訣竅</h3><ul>${it.tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
      ${it.mistake ? `<p class="dm-mistake"><b>常見錯誤：</b>${esc(it.mistake)}</p>` : ""}</div>` : `<p style="margin-top:8px">${esc(it.cue)}</p>`}
    ${it.easier ? `<p class="st-easier">太難的話：${esc(it.easier)}</p>` : ""}
    <button class="btn outline block" id="dmclose" style="margin-top:12px">關閉</button>`,
  (box, close) => {
    const bubble = box.querySelector(".dm-bubble"), petEl = box.querySelector(".dm-pet-img");
    const talk = (text, speak = text) => {
      bubble.hidden = false; bubble.textContent = text;
      if (petEl) { petEl.classList.remove("hop"); void petEl.offsetWidth; petEl.classList.add("hop"); }
      if (speak) stSay(speak, pet);
    };
    let counting = false, n = 0, set = 1, timer = null;
    const stop = () => {
      counting = false; clearInterval(timer); timer = null;
      if ("speechSynthesis" in window) speechSynthesis.cancel();
      box.querySelector("#dmgo").innerHTML = `${ico("play")}再跟著做一次`;
    };
    // 每跑完一輪動畫 = 一下
    const onLoop = () => {
      if (!counting || dose.secs) { if (petEl) { petEl.classList.remove("hop"); void petEl.offsetWidth; petEl.classList.add("hop"); } return; }
      n += 1;
      const target = dose.reps || 8;
      if (n < target) { talk(String(n)); return; }
      const sideSwitch = dose.perSide && !Demo.alt(it.id) && box.dataset.side !== "2";
      if (sideSwitch) {
        box.dataset.side = "2"; n = 0;
        talk(`${target}！換邊`, `${target}，換另一邊`);
        return;
      }
      box.dataset.side = "1";
      const o = stPetWord(pet, "o"), e = stPetWord(pet, "e");
      if (set < dose.sets) {
        talk(`第 ${set} 組完成${e || "！"}休息一下`, `${o ? o + "，" : ""}第 ${set} 組完成，休息一下`);
        set += 1; n = 0; counting = false;
        box.querySelector("#dmgo").innerHTML = `${ico("play")}開始第 ${set} 組`;
      } else {
        talk(`全部做完了${e || "！"}`, `${o ? o + "，" : ""}全部做完了，很棒`);
        stop();
      }
    };
    const player = Demo.play(box.querySelector(".dm-box-wrap"), it.id, { onLoop });
    box.querySelector("#dmgo").onclick = () => {
      if (counting) return stop();
      counting = true; n = 0; box.dataset.side = box.dataset.side === "2" ? "2" : "1";
      player.restart();
      box.querySelector("#dmgo").innerHTML = "停止";
      if (dose.secs) {
        let left = dose.secs;
        talk(`${left} 秒，開始`, `預備，開始`);
        timer = setInterval(() => {
          left -= 1;
          if (left <= 0) { talk("時間到！", `時間到，${stPetWord(pet, "o") || "很好"}`); navigator.vibrate?.(300); stop(); return; }
          if (left <= 5 || left % 10 === 0) talk(String(left)); else { bubble.textContent = String(left); }
        }, 1000);
      } else {
        talk(dose.reps ? `跟著節奏，數 ${dose.reps} 下` : "跟著節奏做", "預備，開始");
      }
    };
    box.querySelector("#dmsnd").onclick = (e) => {
      const on = !stVoiceOn(); stSetVoice(on);
      e.currentTarget.setAttribute("aria-pressed", on); e.currentTarget.textContent = on ? "聲音開" : "聲音關";
      if (!on && "speechSynthesis" in window) speechSynthesis.cancel();
    };
    box.querySelector("#dmclose").onclick = () => { stop(); close(); };
    const obs = new MutationObserver(() => { if (!box.isConnected) { stop(); obs.disconnect(); } });
    obs.observe(document.body, { childList: true });
    if (pet) talk(`${pet.name}陪你做`, "");
  });
}

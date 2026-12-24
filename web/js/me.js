"use strict";
// 我的：夥伴角色（養成）、跑友排行、目標與課表、健康參考範圍、行事曆、手錶與資料來源

function xpLine(g) {
  const pct = Math.min(100, ((g.xp - g.level_floor) / Math.max(1, g.level_ceil - g.level_floor)) * 100);
  return `<div class="xp" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}" aria-label="升級進度"><span style="width:${pct}%"></span></div>
    <p class="muted num">${g.xp - g.level_floor} / ${g.level_ceil - g.level_floor} XP，再約 ${Math.ceil((g.level_ceil - g.xp) / 10)} 公里升級</p>`;
}

// 夥伴頁的設定選單：分組、一行一項，副標只留重點；右邊可以放狀態（例如「已連結」）
function menuGroup(title, items) {
  const id = `mg-${title.length}-${items.length}`;
  return `<section class="menu-group" aria-labelledby="${id}"><h2 id="${id}">${esc(title)}</h2><div class="card menu">
    ${items.map(([to, ic, t, sub, status]) => `<button class="mrow" data-go="${to}"><span class="mi">${ico(ic)}</span>
      <span class="mt"><b>${esc(t)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</span>
      <span class="mv">${status ? `<span class="mstat">${esc(status)}</span>` : ""}${ico("chevron")}</span></button>`).join("")}
  </div></section>`;
}

async function viewMe() {
  const [g, lb, amb] = await Promise.all([api("/api/game"), api("/api/leaderboard"), api("/api/ambient").catch(() => null)]);
  const ambient = ambientNow(amb);
  // 測試用：網址加 ?mood=proud 直接看某種心情的台詞（數字用假資料）；?young=1 看第 1、2 階段的稚氣口吻
  const mq = new URLSearchParams(location.search).get("mood");
  if (mq && g.mood) g.mood = { ...g.mood, key: mq, data: { km: 8.2, last: 6.5, idle: 4, week: 21.3, plan: 10 } };
  if (new URLSearchParams(location.search).get("young")) g.voiceStage = 0;
  // 測試用：網址加 ?trait=gym,2,run 可以直接看某個運動型態（型態、強度、副型態）
  const tq = new URLSearchParams(location.search).get("trait");
  if (tq) {
    const [k, lv, sub] = tq.split(",");
    const N = { run: "跑步型", gym: "健身型", swim: "游泳型", bike: "單車型", tri: "鐵人型" }, SN = { run: "跑步", gym: "健身", swim: "游泳", bike: "單車" };
    if (N[k]) g.trait = { key: k, name: N[k], level: +lv || 3, sub: sub || null, sub_name: SN[sub] || null, summary: "（測試預覽）" };
  }
  const sort = S.lbSort || "week_km";
  lb.sort((a, b) => b[sort] - a[sort] || b.xp - a.xp);
  let hero;
  if (!g.character) {
    hero = `<section class="card warm" aria-labelledby="pick-h">
      <h2 id="pick-h">選一隻跑步夥伴</h2>
      <p class="muted" style="margin-top:4px">每跑一公里、每次破 PB，牠都會長大。共 ${S.chars.species.length} 種，各有 5 個成長階段。</p>
      <div style="display:flex;gap:6px;align-items:flex-end;height:64px;margin:12px 0;overflow:hidden">${S.chars.species.slice(0, 8).map((s) => charThumb(s.id, 0).replace("<img", '<img style="height:100%;image-rendering:pixelated"')).join("")}</div>
      <button class="btn block" data-go="#/me/pick">開始選角</button></section>`;
  } else {
    const sp = species(g.character.species);
    const nextLv = g.next_stage_level;
    hero = `<section class="hero" aria-labelledby="pet">
      <div class="stage ${sceneCls(sp.id)} ${ambientCls(sp.id, ambient)} ${traitCls(g.trait)}" data-scene="${sp.id}">${petScene(sp.id)}${ambientLayers(sp.id, ambient)}${traitLayers(g.trait)}${moodBubble(g, ambient)}<button class="pet s${g.stage} ${petCls(sp.id, g.stage)} mood-${g.mood?.key || "rest"}" id="pet-btn" data-sp="${sp.id}" style="${petSpark(sp.id) ? `--spark:${petSpark(sp.id)}` : ""}" aria-label="跟${esc(g.character.nickname)}互動">
        ${petFx(sp.id, g.stage)}<span class="pet-fx" aria-hidden="true"><i></i><i></i><i></i><i></i></span>${petSprite(sp.id, g.stage, 180)}<span class="pet-shadow"></span></button>${petFront(sp.id)}</div>
      <div class="hero-info">
        <p class="sp">${esc(sp.name)}，第 ${g.stage + 1} 階段「${esc(g.character.stage_name)}」</p>
        ${g.title ? `<button class="title-chip ${g.title.hidden ? "rb" : ""}" data-go="#/me/badges" aria-label="稱號：${esc(g.title.name)}，看成就牆">《${esc(g.title.name)}》</button>` : ""}
        <h2 id="pet">${esc(g.character.nickname)}</h2>
        ${g.trait ? `<p class="trait-chip t-${g.trait.key}">${ico(TRAIT_ICON[g.trait.key])}<b>${esc(g.trait.name)}</b><span class="lvdots" aria-label="強度 ${g.trait.level} 級">${"●".repeat(g.trait.level)}${"○".repeat(3 - g.trait.level)}</span><span class="muted">${esc(g.trait.summary)}${g.trait.sub_name ? `，帶一點${esc(g.trait.sub_name)}` : ""}</span></p>` : ""}
        <p class="lv">Lv <b class="num">${g.level}</b><span class="muted">${nextLv ? `Lv ${nextLv} 進化成「${esc(sp.stages[g.stage + 1].name)}」` : "已經是最終型態"}</span></p>
        ${xpLine(g)}
        <div class="evo" aria-label="成長階段">${sp.stages.map((st, i) => `<div class="${i > g.stage ? "lock" : ""} ${i === g.stage ? "cur" : ""}">
          <img src="${st.file}" alt="${i > g.stage ? "尚未解鎖" : esc(st.name)}">Lv ${g.rules.stage_levels[i]}</div>`).join("")}</div>
        <div class="btn-row"><button class="btn tonal" data-go="#/me/partner">${ico("trophy")}紀錄與經驗值</button><button class="btn tonal" data-go="#/me/badges">${ico("shield")}稱號與成就</button></div>
      </div></section>
      ${questCard(g)}
      <span id="diary" hidden></span>`;
  }
  $app.innerHTML = `
    ${appbar("夥伴與設定")}
    ${hero}
    <section class="section" aria-labelledby="lbh">
      <div class="section-head"><h2 id="lbh">跑友排行</h2>
        <div class="seg" role="group" aria-label="排序" style="min-width:200px">
          ${[["week_km", "本週"], ["month_km", "本月"], ["xp", "等級"]].map(([k, t]) => `<button data-sort="${k}" aria-pressed="${sort === k}">${t}</button>`).join("")}</div></div>
      <div class="card board" style="padding:4px 10px">
        ${boardRows(lb, sort)}
      </div>
      ${lb.length < 2 ? `<p class="muted" style="margin-top:6px">把網址和邀請碼傳給朋友，他們註冊後就會出現在這裡。</p>` : ""}
    </section>

    ${menuGroup("訓練", [
      ["#/me/settings", "flag", "目標與課表偏好", "比賽、可跑日、想做的課"],
      ["#/me/health", "shield", "配速與心率上限", "區間、個人最佳、成績預測"],
      ["#/learn", "book", "跑步小教室", "課表、心率、名詞說明"]])}
    ${menuGroup("資料與通知", [
      ["#/me/device", "watch", "手錶與資料來源", "", S.me.provider === "demo" ? "範例資料" : S.me.provider === "none" ? "未連結" : "已連結"],
      ["#/me/import", "upload", "匯入舊紀錄", "Strava、.fit／.gpx／.tcx"],
      ["#/me/calendar", "cal", "放進 iPhone 行事曆", "課表變動自動更新"],
      ["#/me/briefs", "bell", "晨報、晚報、週報", "時間、通知、肌力伸展"]])}
    <section class="menu-group" aria-labelledby="mg-acc"><h2 id="mg-acc">帳號與顯示</h2><div class="card menu">
      <label class="mrow"><span class="mi">${ico("grid")}</span><span class="mt"><b>大字模式</b></span>
        <input type="checkbox" class="switch" id="big" ${document.documentElement.classList.contains("big") ? "checked" : ""} aria-label="大字模式"></label>
      <button class="mrow danger" id="logout"><span class="mi">${ico("logout")}</span><span class="mt"><b>登出</b><small>${esc(S.me.username)}</small></span><span></span></button>
    </div></section>`;
  bindCommon();
  document.querySelectorAll("[data-sort]").forEach((b) => (b.onclick = () => { S.lbSort = b.dataset.sort; viewMe(); }));
  const more = document.getElementById("lb-more");
  if (more) more.onclick = () => { document.querySelector(".board").innerHTML = boardRows(lb, sort, true); };
  document.getElementById("big").onchange = (e) => {
    const on = e.target.checked;
    document.documentElement.classList.toggle("big", on);
    localStorage.setItem("ic8_big", on ? "1" : "0");
  };
  document.getElementById("logout").onclick = async () => {
    await api("/api/logout", { method: "POST" }).catch(() => {});
    S.token = null; localStorage.removeItem("ic8_token"); offClear(); go("#/login");
  };
  const pet = document.getElementById("pet-btn");
  // 點夥伴：跳一下；有專屬特效的種族，環繞的小東西會散開再飛回來，加一圈光波
  if (pet) pet.onclick = () => {
    pet.classList.remove("hop", "react"); void pet.offsetWidth; pet.classList.add("hop");
    if (pet.querySelector(".pet-orbit, .rig")) { pet.classList.add("react"); clearTimeout(pet._r); pet._r = setTimeout(() => pet.classList.remove("react"), 1300); }
    // 點一下夥伴會說一句話（隨機、不連續重複），3.5 秒後換回今天的心情台詞
    const bub = document.querySelector(".hero .mood-bubble");
    if (bub && g.character) {
      let line, n = 0;
      do { line = voiceLine(g.character.species, g.voiceStage ?? g.stage, "tap", { week: g.mood?.data?.week || 0, km: g.mood?.data?.km || 0 }); } while (line && line === pet._last && ++n < 5);
      if (line) {
        pet._last = line;
        const txt = bub.lastChild, keep = bub._keep ?? (bub._keep = txt.textContent);
        txt.textContent = line; bub.classList.remove("pop"); void bub.offsetWidth; bub.classList.add("pop");
        clearTimeout(bub._t); bub._t = setTimeout(() => { txt.textContent = keep; bub.classList.remove("pop"); }, 3500);
      }
    }
    // 運動型態的點擊反應（衝刺、衝擊波、水花、緞帶加速、鐵人三段連續技）
    const st = pet.closest(".stage");
    if (st && g.trait) { st.classList.remove("tr-hit"); void st.offsetWidth; st.classList.add("tr-hit"); clearTimeout(st._t); st._t = setTimeout(() => st.classList.remove("tr-hit"), 1800); }
  };
  if (g.character) celebrate(g);
  if (g.character) api("/api/diary").then(drawDiary).catch(() => {});
  // 新解鎖的稱號：背景查一次，有新的就跳提示（第一次打開只記錄，不提示）
  if (g.character) api("/api/badges").then((r) => {
    const key = `ic8_badges_${S.me.username}`, now = r.badges.filter((b) => b.unlocked).map((b) => b.id);
    let seen = null; try { seen = JSON.parse(localStorage.getItem(key)); } catch {}
    try { localStorage.setItem(key, JSON.stringify(now)); } catch {}
    const fresh = seen ? r.badges.filter((b) => b.unlocked && !seen.includes(b.id)) : [];
    if (fresh.length) toast(`解鎖新稱號「${fresh.map((b) => b.name).join("」「")}」！到成就牆掛上它吧`);
  }).catch(() => {});
}

// ── 夥伴週記：夥伴用自己的口吻回顧上一週；箭頭往回翻最近 4 週 ──
function diaryText(d, w, rng) {
  const say = (pool, data = {}) => voiceLine(d.species, d.stage, pool, data, rng) || "";
  const facts = [];
  if (w.runs) facts.push(`跑了 ${w.runs} 次，一共 ${fmt(w.km, 1)} 公里${w.long_km >= 8 && w.runs > 1 ? `，最長一趟 ${fmt(w.long_km, 1)} 公里` : ""}。`);
  if (w.cross.length) facts.push(`${w.runs ? "還" : ""}做了${w.cross.map((c) => `${c.name} ${c.count} 次`).join("、")}。`);
  if (w.quests_all) facts.push("每週任務全部完成！");
  if (w.badges.length) facts.push(`拿到新稱號${w.badges.map((b) => `「${b}」`).join("")}。`);
  if (w.level_to > w.level_from) facts.push(`從 Lv ${w.level_from} 升到 Lv ${w.level_to}${w.stage_up ? "，還進化了！" : "。"}`);
  return { open: say("diary_open"), facts, close: say(`diary_${w.grade}`) };
}

// 夥伴頁上只佔一行：上週評語＋次數公里；點開才看完整週記（抽屜裡可以往回翻 4 週）
const GRADE = { great: "很棒的一週", ok: "普通的一週", rest: "休息的一週" };
function drawDiary(d) {
  const box = document.getElementById("diary");
  if (!box || !d.weeks?.length || !S.voices?.[d.species]) return;
  const key = `ic8_diary_${S.me.username}`;
  const md = (s) => `${+s.slice(5, 7)}/${+s.slice(8)}`;
  const w0 = d.weeks[0];
  let seen = ""; try { seen = localStorage.getItem(key) || ""; } catch {}
  const fresh = seen < w0.start;
  const stat = w0.runs ? `跑 ${w0.runs} 次・${fmt(w0.km, 1)} km` : w0.cross.length ? `${w0.cross[0].name} ${w0.cross[0].count} 次` : "沒有運動";
  box.outerHTML = `<button class="card dy-row ${w0.grade}" id="diary" type="button" aria-label="夥伴週記：${md(w0.start)} 到 ${md(w0.end)}，${GRADE[w0.grade]}">
    <span class="dy-ico">${ico("book")}</span>
    <span class="dy-main"><b>夥伴週記${fresh ? '<span class="new-dot">新</span>' : ""}</b><small>${md(w0.start)}–${md(w0.end)}・${GRADE[w0.grade]}</small></span>
    <span class="dy-stat">${stat}</span>${ico("chevron")}</button>`;
  // 新的一週還沒看過：夥伴的泡泡提醒一次
  if (fresh) {
    const bub = document.querySelector(".hero .mood-bubble");
    const line = voiceLine(d.species, d.stage, "diary_open", {}, seededRng(Number(w0.start.replaceAll("-", ""))));
    if (bub && line) { bub.lastChild.textContent = `${line}（點下面的週記看看）`; bub._keep = bub.lastChild.textContent; }
  }
  document.getElementById("diary").onclick = () => {
    try { localStorage.setItem(key, w0.start); } catch {}
    document.querySelector("#diary .new-dot")?.remove();
    let i = 0;
    sheet(`<div id="dy-sheet"></div>`, (panel) => {
      const draw = () => {
        const w = d.weeks[i];
        const t = diaryText(d, w, seededRng(Number(w.start.replaceAll("-", "")) + d.species.length));
        panel.querySelector("#dy-sheet").innerHTML = `
          <div class="section-head" style="margin:0"><h2>${ico("book")}夥伴週記</h2>
            <span class="dy-nav"><button type="button" data-d="1" aria-label="上一週" ${i >= d.weeks.length - 1 ? "disabled" : ""}>‹</button>
              <span class="muted">${md(w.start)}–${md(w.end)}</span>
              <button type="button" data-d="-1" aria-label="下一週" ${i === 0 ? "disabled" : ""}>›</button></span></div>
          <div class="dy-page ${w.grade}">
            <span class="dy-pet">${charThumb(d.species, d.stage)}</span>
            <div class="dy-text">
              ${t.open ? `<p class="dy-open">${esc(t.open)}</p>` : ""}
              ${t.facts.length ? `<p>${t.facts.map(esc).join("")}</p>` : `<p class="muted">這週沒有運動紀錄。</p>`}
              ${t.close ? `<p class="dy-close">${esc(t.close)}</p>` : ""}
            </div>
          </div>`;
        panel.querySelectorAll("[data-d]").forEach((b) => (b.onclick = () => { i += Number(b.dataset.d); draw(); }));
      };
      draw();
    });
  };
}

// 跑友排行：只列前 3 名；自己不在前 3 名就接在後面；「看全部」展開
const LB_TOP = 3;
function boardRows(lb, sort, all = false) {
  if (!lb.length) return `<p class="muted" style="padding:12px">還沒有人上榜。</p>`;
  const row = (p, i) => `<div class="row ${p.me ? "me" : ""}" style="cursor:default">
    <span class="rank num">${i + 1}</span>
    <span>${p.character ? charThumb(p.character.species, p.stage) : `<span class="ri">${ico("paw")}</span>`}</span>
    <span><b title="${esc(p.name)}">${esc(p.name)}${p.title ? `<em class="lb-title ${p.title_hidden ? "rb" : ""}">《${esc(p.title)}》</em>` : ""}</b><small>${p.character ? `${esc(p.character.nickname)}，Lv ${p.level}` : "還沒選夥伴"}</small></span>
    <span class="rv"><b class="num">${sort === "xp" ? `Lv ${p.level}` : fmt(p[sort], 1)}</b>${sort === "xp" ? "" : " km"}</span></div>`;
  if (all || lb.length <= LB_TOP + 1) return lb.map(row).join("");
  const me = lb.findIndex((p) => p.me);
  let html = lb.slice(0, LB_TOP).map(row).join("");
  if (me >= LB_TOP) html += (me > LB_TOP ? `<div class="gap" aria-hidden="true">⋯</div>` : "") + row(lb[me], me);
  return html + `<button type="button" class="more" id="lb-more">看全部 ${lb.length} 人</button>`;
}

// 稱號與成就牆
const TIER = ["", "銅", "銀", "金"];
function medal(b, big = false) {
  // 隱藏稱號解鎖後是彩虹獎牌，不分銅銀金
  const tier = b.hidden ? "rb" : `t${b.tier}`;
  return `<span class="medal ${tier} ${b.unlocked ? "" : "lock"} ${big ? "big" : ""}" aria-hidden="true">${b.hidden && b.unlocked ? '<i class="spk"></i><i class="spk"></i><i class="spk"></i>' : ""}${ico(b.icon)}</span>`;
}
async function viewBadges() {
  const r = await api("/api/badges");
  const cats = [...new Set(r.badges.map((b) => b.cat))];
  const fmtP = (b) => (b.target >= 100 ? Math.round(b.progress).toLocaleString() : b.progress);
  $app.innerHTML = `
    ${appbar("稱號與成就", { back: true })}
    <section class="card badge-head">
      <p class="muted">已解鎖</p><p class="num"><b>${r.unlocked}</b> / ${r.total}</p>
      <p class="muted" style="margin:-4px 0 8px">其中隱藏稱號 ${r.hidden_unlocked} / ${r.hidden_total}</p>
      <div class="qbar" role="progressbar" aria-valuemin="0" aria-valuemax="${r.total}" aria-valuenow="${r.unlocked}" aria-label="成就進度"><span style="width:${(r.unlocked / r.total) * 100}%"></span></div>
      <p style="margin-top:10px">目前稱號：${r.title_name ? `<b class="title-chip static ${r.badges.find((b) => b.id === r.title)?.hidden ? "rb" : ""}">《${esc(r.title_name)}》</b>` : `<span class="muted">還沒掛稱號，點一個已解鎖的徽章就能掛上</span>`}</p>
    </section>
    ${cats.map((c) => `<section class="section"><h2 class="section-head" style="margin-bottom:8px">${esc(c)}</h2>
      <div class="badge-grid">${r.badges.filter((b) => b.cat === c).map((b) => `<button class="badge ${b.unlocked ? "on" : ""} ${b.hidden ? "hid" : ""} ${r.title === b.id ? "cur" : ""}" data-b="${b.id}">
        ${medal(b)}<b>${esc(b.name)}</b>
        ${b.unlocked ? `<small>${b.date.replaceAll("-", "/")}</small>` : b.hidden ? `<small>${esc(b.desc.replace("隱藏稱號：", ""))}</small>`
          : `<span class="qbar"><span style="width:${Math.min(100, (b.progress / b.target) * 100)}%"></span></span><small class="num">${fmtP(b)} / ${b.target.toLocaleString()}</small>`}
      </button>`).join("")}</div></section>`).join("")}
    ${r.rain_data === false ? `<p class="muted" style="margin:12px 4px">「雨中跑者」需要查歷史天氣，目前查不到，連上網路後會自動補算。</p>` : ""}`;
  bindCommon();
  $app.querySelectorAll("[data-b]").forEach((el) => el.onclick = () => {
    const b = r.badges.find((x) => x.id === el.dataset.b), isCur = r.title === b.id;
    sheet(`<div class="badge-sheet">${medal(b, true)}
      <p class="muted">${b.hidden ? (b.unlocked ? "隱藏稱號・彩虹牌" : "隱藏稱號") : `${TIER[b.tier]}牌・${esc(b.cat)}`}</p><h2>${esc(b.name)}</h2><p>${esc(b.desc)}</p>
      <p class="muted">${b.unlocked ? `${b.date.replaceAll("-", "/")} 解鎖` : b.hidden ? "解鎖後才會知道條件" : `進度 ${fmtP(b)} / ${b.target.toLocaleString()}`}</p>
      ${b.unlocked ? `<button class="btn block" id="set-title">${isCur ? "取消稱號" : "掛上這個稱號"}</button>` : `<button class="btn outline block" id="close-b">繼續加油</button>`}</div>`,
      (panel, close) => {
        panel.querySelector("#close-b")?.addEventListener("click", close);
        panel.querySelector("#set-title")?.addEventListener("click", (e) => act(e.currentTarget, async () => {
          await api("/api/title", { method: "PUT", body: { id: isCur ? null : b.id } });
          close(); toast(isCur ? "已取消稱號" : `稱號換成「${b.name}」`); viewBadges();
        }));
      });
  });
}

// 夥伴心情：舞台上的對話框；睡覺時多一串 Zzz
const MOOD_FACE = { proud: "★", happy: "♪", eager: "!", rest: "～", tired: "…", bored: "?", sleep: "z", hello: "♪" };
function moodBubble(g, amb) {
  let m = g.mood;
  if (!m) return "";
  // 夥伴自己的說話方式：同一天固定同一句（換天才換）
  const sp = g.character?.species;
  if (sp) {
    const day = Math.floor(Date.now() / 86400000);
    const own = voiceLine(sp, g.voiceStage ?? g.stage, m.key, { ...(m.data || {}) }, seededRng(day * 31 + sp.length * 7 + g.stage));
    if (own) m = { ...m, line: own };
  }
  // 下雨、下雪：等著出門或無聊時，提醒一下路況
  if (amb && amb.weather !== "clear" && ["eager", "bored", "rest"].includes(m.key))
    m = { key: m.key, line: amb.weather === "rain" ? (m.key === "eager" ? "外面下雨了，出門記得小心路滑！" : "下雨天，在家休息聽雨也不錯～")
                                                  : "下雪了！好冷，跑步要穿暖一點。" };
  return `<p class="mood-bubble m-${m.key}" role="status"><span class="mf" aria-hidden="true">${MOOD_FACE[m.key] || ""}</span>${esc(m.line)}</p>
    ${m.key === "sleep" ? `<span class="zzz" aria-hidden="true"><i>z</i><i>z</i><i>Z</i></span>` : ""}`;
}

// 每週任務卡：三個小任務，完成一個 +30 XP，全部完成再加碼
function questCard(g) {
  const qs = g.quests || [];
  if (!qs.length) return "";
  const done = qs.filter((q) => q.done).length;
  const val = (q, v) => (q.unit === "km" ? fmt(v, 1) : v);
  return `<section class="card quests" aria-labelledby="qh">
    <div class="section-head" style="margin:0 0 6px"><h2 id="qh">本週任務</h2><span class="muted num">${done} / ${qs.length}${done === qs.length ? "　全部完成！" : `　全完成再 +${g.quest_all_xp} XP`}</span></div>
    <ul class="list">${qs.map((q) => `<li class="quest-row ${q.done ? "done" : ""}">
      <span class="qi">${ico(q.done ? "check" : q.icon)}</span>
      <span class="qt"><b>${esc(q.title)}</b>
        <span class="qbar" role="progressbar" aria-valuemin="0" aria-valuemax="${q.target}" aria-valuenow="${q.progress}" aria-label="${esc(q.title)}進度"><span style="width:${Math.min(100, (q.progress / q.target) * 100)}%"></span></span></span>
      <span class="qv num">${q.done ? `<b>+${q.xp}</b>` : `${val(q, q.progress)}／${val(q, q.target)}${q.unit === "km" ? " km" : ""}`}</span></li>`).join("")}</ul>
  </section>`;
}

// 跑完回來：新拿到的經驗值一筆一筆飄上來，進度條從上次看到的位置推到現在；破 PB 另外大字慶祝
function xpFeedback(g, prev) {
  const seen = new Set(prev.seen || []);
  const fresh = (g.events || []).filter((e) => !seen.has(`${e.date}|${e.label}|${e.xp}`));
  if (!fresh.length || g.xp <= (prev.xp ?? g.xp)) return;
  const stage = document.querySelector(".hero .stage"), pet = document.getElementById("pet-btn");
  if (!stage || !pet) return;
  const box = document.createElement("div");
  box.className = "xp-pop"; box.setAttribute("role", "status");
  box.innerHTML = fresh.slice(0, 4).map((e, i) => `<span class="k-${e.kind}" style="--i:${i}">+${e.xp} ${esc(e.label)}</span>`).join("");
  stage.append(box);
  setTimeout(() => box.remove(), 4200);
  setTimeout(() => { pet.classList.remove("hop"); void pet.offsetWidth; pet.classList.add("hop"); }, 300);
  // 進度條：同一級才從舊位置動畫過去
  const bar = document.querySelector(".hero .xp > span");
  if (bar && prev.level === g.level) {
    const to = bar.style.width, from = Math.min(100, ((prev.xp - g.level_floor) / Math.max(1, g.level_ceil - g.level_floor)) * 100);
    bar.style.transition = "none"; bar.style.width = `${from}%`; void bar.offsetWidth;
    bar.style.transition = "width 1.4s cubic-bezier(.3, 1.2, .5, 1) .4s"; bar.style.width = to;
  }
  const pb = fresh.find((e) => e.kind === "pb");
  if (pb) {
    const b = document.createElement("div");
    b.className = "pb-burst"; b.setAttribute("role", "status");
    b.innerHTML = `<b>${ico("trophy")}破 PB！</b><span>${esc(pb.label.replace(" 破 PB！", ""))}</span>`;
    stage.append(b); setTimeout(() => b.remove(), 3600);
  }
}

// 升級／進化動畫：只在等級真的變高時播一次；沒升級但有新的經驗值，就播跑完回饋
function celebrate(g) {
  const key = `ic8_lv_${S.me.username}_${g.character.species}`;
  let prev = null;
  try { prev = JSON.parse(localStorage.getItem(key)); } catch {}
  const seen = (g.events || []).map((e) => `${e.date}|${e.label}|${e.xp}`);
  try { localStorage.setItem(key, JSON.stringify({ level: g.level, stage: g.stage, xp: g.xp, seen })); } catch {}
  if (prev && prev.seen) xpFeedback(g, prev);
  if (!prev || g.level <= prev.level) return;
  const evolved = g.stage > prev.stage;
  const ov = document.createElement("div");
  ov.className = "levelup"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", evolved ? "進化" : "升級");
  const burst = evolved && PET_FX[g.character.species]
    ? `<span class="evo-burst" style="--aura:${PET_FX[g.character.species].aura}" aria-hidden="true">${Array.from({ length: 10 }, (_, i) =>
      `<i style="--k:${i}">${pixelOrb(PET_FX[g.character.species].orb, PET_FX[g.character.species].colors)}</i>`).join("")}</span>` : "";
  ov.innerHTML = `<div class="card"><div class="evo-pic">${burst}${charImg(g.character.species, g.stage, 180)}</div>
    <h2>${evolved ? `進化成「${esc(g.character.stage_name)}」！` : "升級了！"}</h2>
    <p class="num" style="font-size:1.25rem;margin:4px 0 14px">Lv ${prev.level} → <b style="font-size:1.75rem;color:var(--c-run)">${g.level}</b></p>
    <button class="btn" type="button">太棒了</button></div>`;
  document.body.append(ov);
  const b = ov.querySelector("button"); b.focus(); b.onclick = () => ov.remove();
}

async function viewPartner() {
  const g = await api("/api/game");
  if (!g.character) return go("#/me/pick");
  const fmtRec = (r) => {
    if (r.rtype === "longest") return `${(r.value / 1000).toFixed(2)} km`;
    const s = Math.round(r.value), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
  };
  $app.innerHTML = `
    ${appbar("紀錄與經驗值", { back: true })}
    <section class="card"><h2>個人最佳</h2>
      ${g.records.length ? `<ul class="list" style="margin-top:6px">${g.records.map((r) => `<li class="row" style="cursor:default;grid-template-columns:1fr auto;min-height:48px">
        <span><b>${esc(r.label)}</b><small>${r.date.replaceAll("-", "/")}</small></span><span class="rv"><b class="num" style="font-size:1.125rem">${fmtRec(r)}</b></span></li>`).join("")}</ul>
        ${g.record_source === "estimate" ? `<p class="muted" style="margin-top:6px">範例模式：用整趟平均配速估算。連結 Garmin 後會改用 Garmin 的正式 PB。</p>` : ""}`
        : `<p class="muted">還沒有紀錄。</p>`}</section>
    <section class="card" style="margin-top:16px"><h2>最近的經驗值</h2>
      <ul class="list" style="margin-top:6px">${g.events.slice(0, 15).map((e) => `<li class="row" style="cursor:default;grid-template-columns:1fr auto;min-height:44px">
        <span><b style="${e.kind === "pb" || e.kind === "first" ? "color:var(--bad)" : ""}">${esc(e.label)}</b><small>${e.date.replaceAll("-", "/")}</small></span>
        <span class="rv"><b class="num" style="color:var(--ok)">+${e.xp}</b></span></li>`).join("") || `<p class="muted">開始跑步就會累積經驗值。</p>`}</ul></section>
    <section class="card" style="margin-top:16px"><h2>經驗值怎麼算</h2>
      <ul style="margin:8px 0 0;padding-left:1.2em;color:var(--ink-2);line-height:1.8">
        <li>每跑 1 公里 +${g.rules.xp_per_km}</li>
        <li>在有排課的日子完成跑步 +${g.rules.planned}</li>
        <li>一週跑滿 3 次 +${g.rules.streak_week}</li>
        <li>破 PB：${Object.entries(g.rules.pb).map(([k, v]) => `${k} +${v}`).join("、")}</li>
        <li>第一次完成：${Object.entries(g.rules.first).map(([k, v]) => `${k} +${v}`).join("、")}</li>
        <li>Lv ${g.rules.stage_levels.slice(1).join("、")} 時進化</li>
        <li>選夥伴前的紀錄會變成「孵化禮」：${Math.round(g.rules.gift_rate * 100)}%，最多 ${g.rules.gift_cap} XP</li>
      </ul></section>
    <button class="btn outline block" data-go="#/me/pick">換一隻夥伴（等級保留）</button>`;
  bindCommon();
}

async function viewPick() {
  const g = await api("/api/game");
  const cur = g.character?.species || S.chars.species[0].id;
  $app.innerHTML = `
    ${appbar(g.character ? "換一隻夥伴" : "選一隻夥伴", { back: true })}
    <p class="muted">${g.character ? "換夥伴不會失去等級，牠會直接是你現在的階段。" : "從今天開始累積經驗值，之前的跑步紀錄會變成孵化禮。"}</p>
    <form id="pick" class="form">
      <div class="pick" style="margin-top:12px">${S.chars.species.map((s) => `
        <label><input type="radio" name="species" value="${s.id}" ${s.id === cur ? "checked" : ""}>
          <span class="pc"><span class="pc-main"><span class="pc-big"><img src="${s.stages[2].file}" alt=""></span>
              <span><b>${esc(s.name)}</b><small class="muted">${esc(s.blurb)}</small></span></span>
            <span class="strip">${s.stages.map((st, i) => `<span class="cell" data-prev="${s.id}:${i}" role="button" tabindex="0" aria-label="預覽${esc(st.name)}"><span class="box"><img src="${st.file}" alt="${esc(st.name)}"></span><small>${esc(st.name)}</small></span>`).join("")}</span></span></label>`).join("")}</div>
      <p class="muted" style="margin-top:8px">點任一個階段的小圖，可以預覽牠進化後的樣子和動作。</p>
      <label><span>幫牠取名字（選填，最多 12 字）</span><input type="text" name="nickname" maxlength="12" value="${esc(g.character?.nickname && g.character.nickname !== g.character.stage_name ? g.character.nickname : "")}"></label>
      <button class="btn block" type="submit">${g.character ? "換成這隻" : "就決定是你了"}</button>
    </form>`;
  bindCommon();
  document.querySelectorAll("[data-prev]").forEach((c) => {
    const open = (e) => { e.preventDefault(); e.stopPropagation(); const [id, i] = c.dataset.prev.split(":"); previewPet(id, +i); };
    c.addEventListener("click", open);
    c.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") open(e); });
  });
  document.getElementById("pick").onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    await busy(e.submitter, () => api("/api/character", { method: "PUT", body: { species: f.get("species"), nickname: f.get("nickname") } }));
    go("#/me");
  };
}

// 預覽某一隻夥伴的某個階段：完整的場景、特效、浮空和點擊反應（不會改到你現在的夥伴）
function previewPet(id, stage) {
  const sp = species(id);
  const lv = S.chars.stage_levels || [];
  const draw = (box, i) => {
    box.querySelector(".prev-body").innerHTML = `
      <p class="muted">第 ${i + 1} 階段「${esc(sp.stages[i].name)}」${lv[i] ? `，Lv ${lv[i]} 進化` : ""}</p>
      <div class="stage ${sceneCls(id)}" data-scene="${id}" style="margin-top:8px">${petScene(id)}<button class="pet s${i} ${petCls(id, i)}" type="button" id="prev-pet" style="${petSpark(id) ? `--spark:${petSpark(id)}` : ""}" aria-label="跟牠互動">
        ${petFx(id, i)}<span class="pet-fx" aria-hidden="true"><i></i><i></i><i></i><i></i></span>${petSprite(id, i, 180)}<span class="pet-shadow"></span></button>${petFront(id)}</div>
      <div class="seg prev-stages" role="group" aria-label="階段">${sp.stages.map((_, k) => `<button type="button" data-st="${k}" aria-pressed="${k === i}">${k + 1}</button>`).join("")}</div>
      <p class="muted" style="margin-top:6px;text-align:center">點牠看看反應</p>`;
    const pet = box.querySelector("#prev-pet");
    pet.onclick = () => {
      pet.classList.remove("hop", "react"); void pet.offsetWidth; pet.classList.add("hop");
      if (pet.querySelector(".pet-orbit, .rig")) { pet.classList.add("react"); clearTimeout(pet._r); pet._r = setTimeout(() => pet.classList.remove("react"), 1300); }
    };
    box.querySelectorAll("[data-st]").forEach((b) => (b.onclick = () => draw(box, +b.dataset.st)));
  };
  sheet(`<h2>${esc(sp.name)}</h2><div class="prev-body"></div>
    <div class="btn-row"><button class="btn outline" type="button" id="prev-x">關閉</button></div>`, (box, close) => {
    draw(box, stage);
    box.querySelector("#prev-x").onclick = close;
  });
}

// ───────────────────── 目標與課表偏好 ─────────────────────
// 目標與課表偏好：先看一張目錄，點進去每頁只放一組設定；改了就自動儲存（不用捲到最下面按儲存）
const SET_PAGES = [
  ["goal", "flag", "目標與比賽", "想跑的比賽、目標時間、其他行程"],
  ["when", "cal", "什麼時候跑", "可以跑的日子、時間、長跑放哪天"],
  ["plan", "run", "課表內容", "想做的課、程度、排課方式"],
  ["me", "heart", "我的狀況與數據", "最近跑量、最大心率、每日目標"],
  ["other", "gear", "其他", "推到手錶、排行榜、行事曆提醒"],
];

async function viewSettings(sec) {
  if (!sec) return viewSettingsIndex();
  const page = SET_PAGES.find(([k]) => k === sec);
  if (!page) return go("#/me/settings");
  const p = await api("/api/prefs");
  const m = S.meta, g = p.goal, sr = p.self_report || {};
  const chk = (n, v, on, t) => `<label><input type="checkbox" name="${n}" value="${v}" ${on ? "checked" : ""}><span>${t}</span></label>`;
  const rad = (n, v, on, t) => `<label><input type="radio" name="${n}" value="${v}" ${on ? "checked" : ""}><span>${t}</span></label>`;
  const ET = m.event_types;
  const multiDay = ["travel", "illness", "endurance", "trail"];
  $app.innerHTML = `
    ${appbar(page[2], { back: true, actions: `<span class="save-state" id="savest" aria-live="polite"></span>` })}
    <form class="form settings" id="pf" data-page="${sec}">
      <section class="card" data-sec="goal"><h2>我的目標</h2><p class="card-sub">課表會依這裡的方向安排。</p>
        <label><span>用一句話描述</span><input type="text" name="goal_name" value="${esc(g.name)}" placeholder="明年三月半馬破 1:45"></label>
        <fieldset><legend>現在比較想要</legend><div class="chips g2">${Object.entries(m.goal_types).map(([k, v]) => rad("goal_type", k, g.type === k, v)).join("")}</div></fieldset>
        <div id="race" ${g.type === "race" ? "" : "hidden"}>
          <div class="two"><label><span>比賽日期</span><input type="date" name="event_date" value="${esc(g.event_date || "")}"></label>
            <label><span>距離（公里）</span><input type="number" step="0.0001" min="1" name="event_distance_km" value="${esc(g.event_distance_km || "")}"></label></div>
          <div class="chips" style="margin-top:6px">${[[5, "5K"], [10, "10K"], [21.0975, "半馬"], [42.195, "全馬"]].map(([k, t]) => `<button type="button" class="btn small outline" data-dist="${k}">${t}</button>`).join("")}</div>
          <label><span>目標時間（建議填）</span><input type="text" name="target_time" value="${esc(g.target_time || "")}" placeholder="1:45:00"></label>
          ${help("配速和「來不來得及」都靠目標時間來算。時間不夠時不會硬排課，會請你選擇改目標、延後比賽，或接受比較高的受傷風險。", "為什麼要填目標時間")}
        </div></section>

      <section class="card" id="intro" data-sec="me"><h2>我最近的跑步狀況</h2>
        <p class="card-sub">紀錄還不到 4 週時，課表用這裡填的當起點。</p>
        ${help("紀錄滿 4 週後就改用實際資料。舊紀錄也可以到「夥伴 → 匯入舊紀錄」上傳，就不用填這裡。")}
        <div class="two" style="margin-top:8px">
          <label><span>近一個月每週平均（km）</span><input type="number" min="0" max="250" step="1" name="sr_weekly_km" value="${esc(sr.weekly_km ?? "")}" placeholder="20"></label>
          <label><span>近一個月最長一次（km）</span><input type="number" min="0" max="100" step="0.5" name="sr_longest_km" value="${esc(sr.longest_km ?? "")}" placeholder="10"></label></div>
        <fieldset><legend>每週有幾堂比較快的課（節奏、間歇、比賽）</legend>
          <div class="chips g3">${[[0, "沒有"], [1, "1 堂"], [2, "2 堂以上"]].map(([k, t]) => rad("sr_hard", k, (sr.hard_per_week ?? -1) === k, t)).join("")}</div></fieldset>
        <fieldset><legend>跑步多久了</legend>
          <div class="chips g2">${[["new", "剛開始"], ["lt1", "不到 1 年"], ["1to3", "1–3 年"], ["gt3", "3 年以上"]].map(([k, t]) => rad("sr_years", k, sr.years === k, t)).join("")}</div></fieldset>
        <div class="two" style="margin-top:8px">
          <label><span>近半年比賽或測驗（選填）</span><select name="sr_race_km"><option value="">沒有</option>
            ${[[5, "5K"], [10, "10K"], [21.0975, "半馬"], [42.195, "全馬"]].map(([k, t]) => `<option value="${k}" ${+sr.race_km === k ? "selected" : ""}>${t}</option>`).join("")}</select></label>
          <label><span>成績</span><input type="text" name="sr_race_time" value="${esc(sr.race_time || "")}" placeholder="25:30 或 1:52:00"></label></div>
      </section>

      <section class="card" data-sec="plan"><h2>我的程度</h2>
        <div class="chips g2" style="margin-top:12px">${Object.entries(m.levels || {}).map(([k, v]) => rad("level", k, (p.level || "auto") === k, v)).join("")}</div>
        <p class="card-sub" style="margin-top:8px">決定課表一開始要不要就有強度課。</p>
        ${help("「自動判斷」看你近 8 週的跑量、成績和有沒有練過強度；新手會先打有氧底子，有經驗的人從第一週就節奏、坡道、間歇混合練。")}</section>

      <section class="card" data-sec="plan"><h2>排課方式</h2>
        <div class="chips ${p.imported ? "g3" : "g2"}" style="margin-top:12px">${rad("plan_mode", "auto", !["manual", "imported"].includes(p.plan_mode), "自動排課")}${rad("plan_mode", "manual", p.plan_mode === "manual", "每週固定課表")}${p.imported ? rad("plan_mode", "imported", p.plan_mode === "imported", "照匯入的課表") : ""}</div>
        <p class="card-sub" id="mode-hint" style="margin-top:8px"></p>
        <div id="tpl" ${p.plan_mode === "manual" ? "" : "hidden"}>
          ${WD.map((w, i) => { const t = (p.template || {})[i] || {}; return `<div class="two" style="grid-template-columns:3rem 1fr 6rem;align-items:center;margin-top:8px">
            <b>週${w}</b>
            <select name="tk${i}" aria-label="週${w}的課">${[["rest", "休息"], ...KINDS.filter(([k]) => k !== "rest").map(([k, n]) => [k, n])].map(([k, n]) => `<option value="${k}" ${(t.kind || "rest") === k ? "selected" : ""}>${n}</option>`).join("")}</select>
            <input type="number" name="tm${i}" min="1" max="60" step="0.5" placeholder="公里" value="${t.km ?? ""}" aria-label="週${w}公里數"></div>`; }).join("")}
        </div>
        <div style="margin-top:14px;border-top:2px dashed var(--line, #ccd);padding-top:12px">
          <h3>匯入自己的逐日課表</h3>
          <p class="card-sub">教練給的 Word（.docx）課表可以直接匯入，每天照表排。</p>
          ${help("檔案要有一張「配速與代號」表和一張每日行事曆表（週一到週日七欄，每格像「11/10 5 km E」）。匯入後 App 不會自動改課；疼痛、晨間心率偏高等安全規則仍然有效。", "檔案格式")}
          ${p.imported ? `<p style="margin-top:8px">目前匯入：<b>${esc(p.imported.name)}</b><br><small class="muted">${p.imported.start} 到 ${p.imported.end}，共 ${p.imported.n_days} 天</small></p>
            ${(p.imported.unknown || []).length ? `<p class="muted" style="margin-top:4px">這幾格看不懂，照原文顯示：${p.imported.unknown.map(esc).join("、")}</p>` : ""}` : ""}
          <div class="btn-row" style="margin-top:8px"><label class="btn small tonal" style="cursor:pointer">${p.imported ? "換一份課表" : "選擇 .docx 檔"}<input type="file" id="impf" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden></label>
            ${p.imported ? `<button type="button" class="btn small outline" id="impdel">取消匯入</button>` : ""}</div>
          <p class="err" id="imperr" hidden></p>
        </div></section>

      <section class="card" data-sec="goal"><h2>固定行程與比賽</h2>
        <p class="card-sub">比賽、出差、生病都加在這裡，前後幾天會自動減量和恢復。</p>
        ${help("每種行程有自己的賽前減量和賽後恢復，看的是對身體造成哪種損傷，不是時間長短。例如超長單車沒有肌肉損傷，但會睡眠不足，所以隔週是恢復週、前 3 天心率壓低。行程落在目標賽前 3 週內會提醒你。")}
        <ul class="list" id="evs" style="margin-top:6px"></ul>
        <div class="race-add"><p class="race-add-h">新增一個行程或比賽</p>
        <div class="two"><label><span>類型</span><select id="et">${Object.entries(ET).map(([k, v]) => `<option value="${k}">${esc(v.label)}</option>`).join("")}</select></label>
          <label><span>名稱</span><input type="text" id="en" maxlength="30" placeholder="河濱 10K"></label></div>
        <div class="two"><label><span>日期</span><input type="date" id="ed"></label>
          <label id="eel" hidden><span>結束日期</span><input type="date" id="ee"></label></div>
        <div class="two" id="erace"><label><span>距離（公里）</span><input type="number" id="ek" step="0.1" min="1" placeholder="10"></label>
          <label><span>目標時間（選填）</span><input type="text" id="ett" placeholder="50:00"></label></div>
        <p class="muted" id="ehint" style="margin-top:6px"></p>
        <button class="btn tonal block" type="button" id="eadd" style="margin-top:12px">加入</button></div></section>

      <section class="card" data-sec="when"><h2>什麼時候跑</h2><p class="card-sub">勾選有空的日子，課表只會排在這些天。</p>
        <fieldset><legend>可以跑的日子</legend><div class="chips days">${WD.map((w, i) => chk("days", i, p.days.includes(i), w)).join("")}</div></fieldset>
        <div class="two"><label><span>長跑放在</span><select name="long_run_day">${WD.map((w, i) => `<option value="${i}" ${p.long_run_day == i ? "selected" : ""}>週${w}</option>`).join("")}</select></label>
          <label><span>通常幾點跑</span><input type="time" name="run_time" value="${esc(p.run_time)}"></label></div>
        <div class="two"><label><span>平日最多（分鐘）</span><input type="number" min="20" max="240" name="max_minutes_weekday" value="${p.max_minutes_weekday}"></label>
          <label><span>長跑最多（分鐘）</span><input type="number" min="30" max="400" name="max_long_minutes" value="${p.max_long_minutes}"></label></div>
        <p class="card-sub" style="margin-top:8px">可跑時間撐不起目標需要的跑量時，可行性檢查會告訴你。</p></section>

      <section class="card" data-sec="plan"><h2>想做的課</h2>
        <p class="card-sub">選你喜歡的課，沒勾的會換成效果接近的。</p>
        ${help("每週幾堂強度課、跑量加多快、什麼時候減量都會自動決定，不用自己調。沒勾的課會換成效果接近、你有勾的課（例如沒勾坡道就換成間歇，沒勾變速就換成節奏跑）；基礎期的坡道、變速沒勾就不排。沒勾快步，輕鬆跑後面就不加快步。")}
        <div class="chips g2" style="margin-top:12px">${Object.entries(m.workouts).map(([k, v]) => chk("workouts", k, p.workouts[k], v)).join("")}</div></section>

      <section class="card" data-sec="me"><h2>每日目標</h2>
        <div class="three"><label><span>步數</span><input type="number" min="1000" step="500" name="step_goal" value="${p.step_goal ?? ""}" placeholder="自動"></label>
          <label><span>熱量（kcal）</span><input type="number" min="100" step="50" name="kcal_goal" value="${p.kcal_goal ?? 500}"></label>
        <label><span>睡眠（小時）</span><input type="number" min="5" max="12" step="0.5" name="sleep_goal" value="${p.sleep_goal ?? 8}"></label></div>
        <p class="card-sub" style="margin-top:8px">步數留空會用 Garmin 的目標。</p></section>

      <section class="card" data-sec="me"><h2>個人數據</h2><p class="card-sub">最大心率留空會自動估算。</p>
        <div class="two"><label><span>最大心率</span><input type="number" name="max_hr" value="${p.max_hr ?? ""}" placeholder="自動"></label>
          <label><span>年齡</span><input type="number" name="age" min="10" max="95" value="${p.age ?? ""}"></label></div>
        <label><span>性別（用在心率負荷公式）</span><select name="sex"><option value="M" ${p.sex === "M" ? "selected" : ""}>男</option><option value="F" ${p.sex === "F" ? "selected" : ""}>女</option></select></label>
        ${help("最大心率實測最準。45 歲以上每 3 週減量一次。配速區間從你的成績推算，跑滿 8 趟合格的輕鬆跑後會用心率資料自動校正，所以不用自己填配速。")}</section>

      <section class="card" data-sec="other"><h2>其他</h2>
        <label class="check"><input type="checkbox" name="push_to_garmin" ${p.push_to_garmin ? "checked" : ""} ${S.me.provider !== "garmin" ? "disabled" : ""}><span>把課表推到 Garmin 手錶${S.me.provider !== "garmin" ? `<small>要先連結 Garmin 才能用</small>` : ""}</span></label>
        <label class="check"><input type="checkbox" name="show_on_board" ${p.show_on_board !== false ? "checked" : ""}><span>在跑友排行顯示我</span></label>
        <label class="inline-num"><span>行事曆提醒<small>開始前幾分鐘，0 = 不提醒</small></span><input type="number" min="0" max="240" name="calendar_alarm_min" value="${p.calendar_alarm_min}"></label></section>
      <p class="err" id="perr" hidden></p>
    </form>`;
  // 只顯示這一頁的設定；其他欄位還在表單裡（藏起來），儲存時一起送，不會被清掉
  document.querySelectorAll("#pf [data-sec]").forEach((x) => (x.hidden = x.dataset.sec !== sec));
  bindCommon();
  const f = document.getElementById("pf");
  const q = (id) => document.getElementById(id);
  let events = [...(p.events || [])];
  const drawEvents = () => {
    q("evs").innerHTML = events.map((e, i) => `<li class="row" style="cursor:default;grid-template-columns:1fr auto;min-height:48px">
      <span><b>${esc(e.name || ET[e.type]?.label)}</b><small>${esc(ET[e.type]?.label || "")} · ${e.date.replaceAll("-", "/")}${e.end_date ? `–${e.end_date.slice(5).replace("-", "/")}` : ""}${e.distance_km ? `，${e.distance_km} km` : ""}${e.target_time ? `，目標 ${esc(e.target_time)}` : ""}</small></span>
      <button class="btn small outline" type="button" data-rm="${i}">移除</button></li>`).join("") || `<li class="muted" style="padding:6px 0">還沒有加入行程。</li>`;
    document.querySelectorAll("[data-rm]").forEach((b) => (b.onclick = () => { events.splice(+b.dataset.rm, 1); drawEvents(); save(); }));
  };
  drawEvents();
  const etHint = () => {
    const t = q("et").value;
    q("eel").hidden = !multiDay.includes(t);
    q("erace").hidden = !["race_b", "race_c", "trail"].includes(t);
    q("ehint").textContent = `主要損傷：${ET[t].damage}。` + ({ race_b: "賽前 3 天輕量、賽後 2–3 天恢復（第一天休息）。放在檢核點附近會直接當測驗賽。", race_c: "賽前 1 天輕量、賽後 1–2 天恢復。",
      endurance: "前一週只跑 2 次輕鬆跑；之後一整週恢復週，前 3 天心率 < 70% max。", trail: "跟 A 級賽一樣 3 週減量，賽後 3–4 週恢復。",
      travel: "沒有減量和恢復，但那週跑量打六折。", illness: "生病期間不跑，病後每病 1 天配 1 天輕量。", hike: "隔天和後天只排輕量（下坡的離心損傷）。" }[t] || "");
  };
  q("et").onchange = etHint; etHint();
  q("eadd").onclick = () => {
    if (!q("ed").value) return toast("請先選日期");
    const t = q("et").value;
    events.push({ type: t, name: q("en").value || ET[t].label, date: q("ed").value,
      end_date: multiDay.includes(t) && q("ee").value ? q("ee").value : null,
      distance_km: +q("ek").value || null, target_time: q("ett").value });
    events.sort((a, b) => a.date.localeCompare(b.date));
    ["en", "ed", "ee", "ek", "ett"].forEach((id) => (q(id).value = "")); drawEvents(); save();
  };
  document.querySelectorAll("[data-dist]").forEach((b) => (b.onclick = () => { f.event_distance_km.value = b.dataset.dist; save(); }));
  const modeHint = () => {
    const mode = f.plan_mode.value, man = mode === "manual";
    q("tpl").hidden = !man;
    q("mode-hint").textContent = mode === "imported"
      ? "每天照你匯入的課表（課名、公里數、配速都照文件）。App 不會自動改課；任何一天仍可在課表頁自己改。"
      : man
      ? "每週固定照你排的課（填公里數）。App 不會自動改課，但配速和心率上限仍依你的能力計算；疼痛等安全規則一樣有效。"
      : "自動排：先看你最需要加強哪一塊，再決定每個階段練什麼、跑量怎麼加。任何一天都可以在課表頁自己改。";
  };
  q("impf").onchange = async (e) => {
    const file = e.target.files[0], err = q("imperr");
    if (!file) return;
    err.hidden = true;
    try {
      const headers = { "Content-Type": "application/octet-stream" };
      if (S.token) headers.Authorization = `Bearer ${S.token}`;
      const r = await fetch("/api/import-plan", { method: "POST", headers, body: file });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.detail || `錯誤 ${r.status}`);
      toast(`已匯入 ${data.n_days} 天（${data.start} 到 ${data.end}）`);
      viewSettings();
    } catch (x) { err.textContent = x.message; err.hidden = false; e.target.value = ""; }
  };
  if (q("impdel")) q("impdel").onclick = async () => {
    await api("/api/import-plan", { method: "DELETE" }); toast("已取消匯入，回到自動排課"); viewSettings();
  };
  f.querySelectorAll("[name=plan_mode]").forEach((r) => (r.onchange = modeHint)); modeHint();
  f.querySelectorAll("[name=goal_type]").forEach((r) => (r.onchange = () => (q("race").hidden = f.goal_type.value !== "race")));
  const num = (v) => (v === "" || v == null ? null : +v);
  // 自動儲存：改完 0.8 秒後送出；同時只送一個，送的時候又改了就再送一次
  const st = q("savest");
  let timer = null, saving = false, again = false;
  const save = (delay = 800) => { clearTimeout(timer); st.textContent = "…"; st.className = "save-state"; timer = setTimeout(doSave, delay); };
  const doSave = async () => {
    if (saving) { again = true; return; }
    saving = true; st.textContent = "儲存中…";
    const err = q("perr");
    try {
      await api("/api/prefs", { method: "PUT", body: body() });
      err.hidden = true; st.textContent = "已儲存"; st.className = "save-state ok";
      if (S.me?.onboarding && (sec === "goal" || sec === "when")) S.me.onboarding.goal = true;
    } catch (x) { err.textContent = x.message; err.hidden = false; st.textContent = "沒存到"; st.className = "save-state bad"; }
    saving = false;
    if (again) { again = false; doSave(); }
  };
  f.addEventListener("input", (e) => { if (!e.target.closest(".race-add") && e.target.id !== "impf") save(e.target.type === "text" || e.target.type === "number" ? 1200 : 500); });
  f.addEventListener("change", (e) => { if (!e.target.closest(".race-add") && e.target.id !== "impf") save(400); });
  f.onsubmit = (e) => { e.preventDefault(); save(0); };
  const body = () => {
    const d = new FormData(f);
    const body = {
      goal: { name: d.get("goal_name"), type: d.get("goal_type"), event_date: d.get("event_date") || null, event_distance_km: num(d.get("event_distance_km")), target_time: d.get("target_time") || "" },
      days: d.getAll("days").map(Number), long_run_day: +d.get("long_run_day"), run_time: d.get("run_time"),
      max_minutes_weekday: +d.get("max_minutes_weekday"), max_long_minutes: +d.get("max_long_minutes"),
      workouts: Object.fromEntries(Object.keys(m.workouts).map((k) => [k, d.getAll("workouts").includes(k)])),
      step_goal: num(d.get("step_goal")), kcal_goal: num(d.get("kcal_goal")), sleep_goal: num(d.get("sleep_goal")),
      max_hr: num(d.get("max_hr")), age: num(d.get("age")), sex: d.get("sex"),
      push_to_garmin: d.get("push_to_garmin") === "on", show_on_board: d.get("show_on_board") === "on",
      calendar_alarm_min: +d.get("calendar_alarm_min"),
      plan_mode: d.get("plan_mode"), events, level: d.get("level") || "auto",
      self_report: d.get("sr_weekly_km") === "" ? {} : {
        weekly_km: num(d.get("sr_weekly_km")), longest_km: num(d.get("sr_longest_km")),
        hard_per_week: d.get("sr_hard") == null ? null : +d.get("sr_hard"), years: d.get("sr_years"),
        race_km: num(d.get("sr_race_km")), race_time: d.get("sr_race_time") || null },
      template: Object.fromEntries(WD.map((_, i) => [i, { kind: d.get(`tk${i}`), km: num(d.get(`tm${i}`)) }]).filter(([, t]) => t.kind && t.kind !== "rest")),
    };
    return body;
  };
}

async function viewSettingsIndex() {
  const p = await api("/api/prefs");
  const g = p.goal, ET = S.meta.event_types;
  const dist = (k) => ({ 5: "5K", 10: "10K", 21.0975: "半馬", 42.195: "全馬" })[k] || (k ? `${k} km` : "");
  const sum = {
    goal: g.type === "race" && g.event_date ? `${g.name || "目標賽"}・${g.event_date.slice(5).replace("-", "/")}・${dist(g.event_distance_km)}${g.target_time ? `・${g.target_time}` : ""}`
      : (S.meta.goal_types[g.type] || g.name || "還沒設定"),
    when: `週${p.days.map((i) => WD[i]).join("、")}・${p.run_time}・長跑週${WD[p.long_run_day]}`,
    plan: `${{ auto: "自動排課", manual: "每週固定課表", imported: "照匯入的課表" }[p.plan_mode] || "自動排課"}・${Object.values(p.workouts).filter(Boolean).length} 種課`,
    me: `最大心率 ${p.max_hr || "自動"}${p.age ? `・${p.age} 歲` : ""}`,
    other: [p.push_to_garmin ? "推到手錶" : "", p.show_on_board !== false ? "上排行榜" : "不上排行榜", p.calendar_alarm_min ? `提前 ${p.calendar_alarm_min} 分提醒` : ""].filter(Boolean).join("・"),
  };
  $app.innerHTML = `
    ${appbar("目標與課表偏好", { back: true })}
    ${menuGroup("", SET_PAGES.map(([k, icon, title]) => [`#/me/settings/${k}`, icon, title, sum[k]]))}
    ${(p.events || []).length ? `<p class="muted" style="margin-top:10px">已排的行程：${p.events.map((e) => `${esc(e.name || ET[e.type]?.label)}（${e.date.slice(5).replace("-", "/")}）`).join("、")}</p>` : ""}
    <p class="muted" style="margin-top:10px">改了會自動儲存，課表也會跟著重排。</p>`;
  bindCommon();
}

// ───────────────────── 健康參考範圍 ─────────────────────
async function viewHealth() {
  if (S.me.provider === "none") {
    $app.innerHTML = `${appbar("配速與心率上限", { back: true })}<div class="card"><h2>需要先有跑步資料</h2><p class="muted" style="margin-top:4px">配速和心率上限是從你的紀錄算出來的。連結 Garmin 或使用範例資料後就會出現。</p>
      <button class="btn block" data-go="#/summary">去連結</button></div>`;
    return bindCommon();
  }
  const [h, rn] = await Promise.all([api("/api/health"), api("/api/runner").catch(() => null)]);
  $app.innerHTML = `
    ${appbar("配速與心率上限", { back: true })}
    <section class="card"><h2>你的訓練區間</h2>
      <p class="muted">最大心率 ${h.max_hr} bpm（${esc(h.max_hr_source)}），安靜心率 ${h.rest_hr} bpm。輕鬆跑用目前能力 VDOT ${h.vdot}，強度課用這個階段的 VDOT ${h.vdot_quality}。</p>
      <table class="zt"><thead><tr><th>區間</th><th>配速 /km</th><th>心率上限</th></tr></thead><tbody>
        ${h.zones.map((z) => `<tr><td>${esc(z.name)}${z.note ? `<br><small class="muted">${esc(z.note)}</small>` : ""}</td><td class="n">${z.pace.replaceAll(":", "'")}</td>
          <td class="cap">${z.hr_cap ? `≤ ${z.hr_cap}<br><small class="muted">${z.alert} 開始提醒</small>` : "—"}</td></tr>`).join("")}</tbody></table>
      ${h.zone_notes.map((n) => `<p class="why-line">${esc(n)}</p>`).join("")}
      <p class="muted" style="margin-top:8px">輕鬆跑個人化校正：${h.model?.active ? `已用 ${h.model.sample_count} 趟輕鬆跑的心率資料校正` : esc(h.model?.reason || "資料不足")}。</p>
      <p>${learnLink("hrcap", "心率上限怎麼看？")}</p></section>
    ${rn ? `<div style="margin-top:12px">${runnerHtml(rn)}</div>` : ""}
    <section class="card warm" style="margin-top:12px"><h2>為什麼和手錶的區間不一樣</h2>
      <p style="margin-top:6px">${esc(h.garmin_note)}</p>
      <p class="muted" style="margin-top:6px">跑步時看的是上面這些 bpm 數字，不是百分比：跑的時候沒辦法做除法。</p></section>
    <section class="card" style="margin-top:12px"><h2>參考值</h2>
      <ul class="list" style="margin-top:6px">${h.refs.map((r) => `<li style="padding:8px 0;border-top:1px solid var(--line)"><b>${r.name}</b>
        <p style="color:var(--ink-2);font-size:.9375rem">${esc(r.range)}${r.you ? `；你：${esc(r.you)}` : ""}</p></li>`).join("")}</ul>
      <p class="muted" style="margin-top:10px">${esc(h.disclaimer)}</p></section>
    <button class="btn tonal block" data-go="#/me/settings/me">修改最大心率或年齡</button>`;
  bindCommon();
}

// ───────────────────── 行事曆 ─────────────────────
function viewCalendar() {
  const me = S.me;
  $app.innerHTML = `
    ${appbar("放進 iPhone 行事曆", { back: true })}
    <section class="card"><p>按下面的按鈕，iPhone 會問你要不要訂閱。之後課表一改，行事曆會自動更新。</p>
      <a class="btn block" href="${esc(me.calendar_webcal)}">${ico("cal")}訂閱行事曆</a>
      <p class="muted" style="margin-top:14px">沒有反應的話，複製網址，到「設定 → App → 行事曆 → 行事曆帳號 → 加入帳號 → 其他 → 加入已訂閱的行事曆」貼上。</p>
      <div style="display:flex;gap:8px;margin-top:10px" class="form"><input type="text" readonly value="${esc(me.calendar_url)}" aria-label="行事曆網址" style="font-size:.8125rem">
        <button class="btn tonal" id="copy" type="button">複製</button></div></section>
    <button class="btn outline block" id="rotate">網址外流了？換一組新網址</button>`;
  bindCommon();
  document.getElementById("copy").onclick = async () => {
    try { await navigator.clipboard.writeText(me.calendar_url); toast("已複製"); } catch { toast("請長按網址手動複製"); }
  };
  document.getElementById("rotate").onclick = async () => {
    if (!confirm("換新網址後，舊的訂閱會失效，需要重新訂閱。確定要換？")) return;
    await api("/api/calendar/rotate", { method: "POST" }); toast("已換新網址"); render();
  };
}

// ───────────────────── 手錶與資料來源 ─────────────────────
async function viewDevice() {
  const me = S.me;
  const s = me.provider !== "none" ? await api("/api/summary").catch(() => null) : null;
  const dev = s?.device;
  const prefs = me.provider === "manual" ? await api("/api/prefs").catch(() => ({})) : {};
  $app.innerHTML = `
    ${appbar("手錶與資料來源", { back: true })}
    ${dev ? `<section class="card warm">
      <div class="device"><span class="watch">${ico("watch")}</span><span><b>${esc(dev.name)}</b><small>${esc(dev.brand)}${dev.count > 1 ? `（帳號共有 ${dev.count} 支裝置）` : ""}</small></span>
        <span class="chip"><span class="dot ${syncDot()}"></span>${{ relink: "要重新登入", stale: "很久沒更新", retrying: "暫時連不到" }[me.sync?.state] || "已連線"}</span></div>
      <div class="tiles two" style="margin-top:12px">
        <div class="tile"><p class="k">韌體</p><p class="v" style="font-size:1rem">${esc(dev.firmware || "—")}</p></div>
        <div class="tile"><p class="k">手錶最後上傳</p><p class="v" style="font-size:1rem">${dev.last_upload ? new Date(dev.last_upload).toLocaleString("zh-TW", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "—"}</p></div>
      </div>
      <p class="muted" style="margin-top:8px">${agoText(me.last_sync)}${me.last_sync_error ? `；錯誤：${esc(me.last_sync_error)}` : ""}</p>
      ${me.sync?.state === "relink" ? `<button class="btn block" data-go="#/me/relink" style="margin-top:10px">${ico("link")}重新登入 Garmin（不會刪資料）</button>` : ""}
      <div class="btn-row"><button class="btn" id="sync">${ico("sync")}立即同步</button><button class="btn outline" id="full">重新抓一年資料</button></div>
    </section>` : ""}
    <section class="card" style="margin-top:12px"><h2>資料來源</h2>
      <p class="muted" style="margin-top:4px">${me.provider === "garmin" ? `Garmin Connect：${esc(me.garmin_email)}` : me.provider === "demo" ? "目前使用範例資料" : me.provider === "apple" ? "Apple Watch（iPhone 捷徑上傳）" : me.provider === "manual" ? "沒有手錶（自己記）" : "尚未連結"}</p>
      <p style="color:var(--ink-2);font-size:.9375rem;margin-top:8px">${me.provider === "manual" ? "跑完到首頁或紀錄頁按「記一筆跑步」。手機跑步 App（Strava 等）的紀錄，也可以用「匯入舊紀錄」整批匯入。之後買了手錶，連結後這些紀錄都會留著。" : me.provider === "apple" ? "資料由你 iPhone 上的捷徑送過來：每天早上一次身體資料，跑完一次運動紀錄。" : "手錶同步到 Garmin Connect App 之後，這裡大約 10 分鐘內就會自己抓進來（早上 5 點到晚上 11 點），抓到新的跑步會推播通知你，不用再按同步。"}</p>
      ${me.provider === "apple" ? `<button class="btn tonal block" data-go="#/me/apple" style="margin-top:10px">${ico("watch")}Apple Watch 上傳設定與狀態</button>` : ""}
      ${me.provider === "manual" ? `<button class="btn tonal block" data-log-run style="margin-top:10px">${ico("check")}記一筆跑步</button>` : ""}
      ${me.provider === "demo" ? `<div class="note-card" style="margin-top:10px">${ico("bolt")}<span><b>現在看到的不是你的手錶。</b>這個帳號目前是範例資料，所以顯示「Forerunner 165（範例）」。按下面的「連結 Garmin」登入後，才會換成你自己的手錶和資料。</span></div>` : ""}
      <div class="btn-row">
        ${me.provider !== "garmin" ? `<button class="btn" id="link">${ico("link")}${me.provider === "manual" ? "我有手錶了，去連結" : "連結 Garmin"}</button>` : ""}
        ${me.provider !== "none" ? `<button class="btn outline" id="unlink">${me.provider === "manual" ? "刪除所有紀錄、重新開始" : "中斷連結並刪除資料"}</button>` : ""}</div></section>
    ${me.provider === "manual" ? `<section class="card" style="margin-top:12px" id="sonly"><h2>要不要排跑步</h2>
      <div class="seg" role="group" aria-label="要不要排跑步" style="margin-top:8px">
        <button data-sonly="0" aria-pressed="${!prefs.strength_only}">排跑步課表</button>
        <button data-sonly="1" aria-pressed="${!!prefs.strength_only}">只練肌力</button></div>
      <div id="sdays" ${prefs.strength_only ? "" : "hidden"}>
        <p style="margin-top:12px;font-weight:700">哪幾天練肌力</p>
        <div class="sore" role="group" aria-label="練肌力的日子">${["一", "二", "三", "四", "五", "六", "日"].map((t, i) =>
          `<button data-sday="${i}" aria-pressed="${(prefs.strength_days || [0, 2, 4]).includes(i)}">週${t}</button>`).join("")}</div>
        <p class="muted" style="margin-top:6px">建議每週 2–3 天，中間隔一天讓肌肉恢復。</p></div></section>` : ""}
    ${me.provider === "garmin" ? `
    <section class="card" style="margin-top:12px"><h2>連線檢查</h2>
      <p class="muted" style="margin-top:4px">逐項向 Garmin 要資料，看哪些抓得到、哪些抓不到。大約 10–20 秒。</p>
      <button class="btn tonal block" id="diag">開始檢查</button><div id="diag-out"></div></section>
    <section class="card" style="margin-top:12px"><h2>測試把課表送到手錶</h2>
      <p class="muted" style="margin-top:4px">建立一堂 10 分鐘的「[IC8] 連線測試」，排在明天，並直接送到你最後同步的手錶。測完可以一鍵刪除。</p>
      <button class="btn tonal block" id="ptest">送一堂測試課</button><div id="ptest-out"></div></section>` : ""}`;
  bindCommon();
  const q = (id) => document.getElementById(id);
  if (q("sync")) q("sync").onclick = (e) => syncNow(e.currentTarget);
  if (q("full")) q("full").onclick = (e) => act(e.currentTarget, async () => { await api("/api/sync?full=true", { method: "POST" }); toast("已重新抓取"); render(); });
  if (q("diag")) q("diag").onclick = (e) => act(e.currentTarget, async () => {
    try {
      const r = await api("/api/garmin/diagnose");
      q("diag-out").innerHTML = `<ul class="list" style="margin-top:8px">${r.checks.map((c) => `<li class="row" style="cursor:default;grid-template-columns:1fr auto;min-height:48px">
        <span><b>${esc(c.label)}</b><small>${esc(c.detail)}${!c.ok && c.empty && c.needs ? `（需要：${esc(c.needs)}）` : ""}</small></span>
        <span class="badge ${c.ok ? "done" : c.empty ? "today" : "missed"}">${c.ok ? "有資料" : c.empty ? "沒有資料" : "抓取失敗"}</span></li>`).join("")}</ul>
        <p class="muted" style="margin-top:6px">「沒有資料」通常是手錶沒量到（例如沒戴著睡）；「抓取失敗」是程式或 Garmin 的問題，請把這頁截圖給開發者。</p>`;
    } catch (x) { q("diag-out").innerHTML = `<p class="err">${esc(x.message)}</p>`; }
  });
  const drawTest = () => {
    const id = localStorage.getItem("ic8_test_workout");
    if (id && q("ptest-out") && !q("ptest-out").innerHTML) q("ptest-out").innerHTML = `<button class="btn outline block" id="pdel">刪除測試課</button>`;
    if (q("pdel")) q("pdel").onclick = (e) => act(e.currentTarget, async () => {
      try { await api(`/api/garmin/push-test/${id}`, { method: "DELETE" }); localStorage.removeItem("ic8_test_workout"); q("ptest-out").innerHTML = `<p class="muted" style="margin-top:8px">已從 Garmin Connect 刪除測試課。</p>`; }
      catch (x) { toast(x.message); }
    });
  };
  if (q("ptest")) { drawTest(); q("ptest").onclick = (e) => act(e.currentTarget, async () => {
    try {
      const r = await api("/api/garmin/push-test", { method: "POST" });
      localStorage.setItem("ic8_test_workout", r.workout_id);
      const li = (ok, t) => `<li>${ok ? "✅" : "❌"} ${t}</li>`;
      q("ptest-out").innerHTML = `<ul style="margin:10px 0 0;padding-left:1.2em;line-height:1.8;list-style:none">
        ${li(r.uploaded, "上傳到 Garmin Connect 課表庫")}${li(r.scheduled, `排到 Garmin 行事曆（${r.date || "明天"}）`)}${li(r.sent, "直接送到手錶")}</ul>
        ${r.errors.map((x) => `<p class="err">${esc(x)}</p>`).join("")}
        <p class="muted" style="margin-top:6px">接下來：打開手機的 Garmin Connect 讓手錶同步，然後在手錶按「跑步 → 訓練 → 訓練課程」找「[IC8] 連線測試」。</p>
        <button class="btn outline block" id="pdel">刪除測試課</button>`;
      drawTest();
    } catch (x) { q("ptest-out").innerHTML = `<p class="err">${esc(x.message)}</p>`; }
  }); }
  if (q("link")) q("link").onclick = async () => {
    if (me.provider === "manual") return viewLink();      // 沒有手錶 → 連結手錶：自己記的紀錄留著
    await api("/api/garmin/unlink", { method: "POST" }); S.me.provider = "none"; go("#/summary");
  };
  if (me.provider === "manual") {
    const p = { ...prefs };
    const save = async () => { await api("/api/prefs", { method: "PUT", body: { strength_only: !!p.strength_only, strength_days: p.strength_days || [0, 2, 4] } }); toast("已儲存，課表重排好了"); };
    document.querySelectorAll("[data-sonly]").forEach((b) => (b.onclick = () => act(b, async () => {
      p.strength_only = b.dataset.sonly === "1";
      document.querySelectorAll("[data-sonly]").forEach((x) => x.setAttribute("aria-pressed", x === b));
      q("sdays").hidden = !p.strength_only;
      await save();
      if (!p.strength_only) toast("記得到「目標與課表」填問卷，課表才會照你的程度排");
    })));
    document.querySelectorAll("[data-sday]").forEach((b) => (b.onclick = () => act(b, async () => {
      const set = new Set(p.strength_days || [0, 2, 4]), i = +b.dataset.sday;
      set.has(i) ? set.delete(i) : set.add(i);
      if (!set.size) return toast("至少選一天");
      p.strength_days = [...set].sort();
      b.setAttribute("aria-pressed", set.has(i));
      await save();
    })));
  }
  if (q("unlink")) q("unlink").onclick = async () => {
    if (!confirm("會刪除這個帳號存的跑步資料、課表和紀錄（夥伴保留），確定嗎？")) return;
    await api("/api/garmin/unlink", { method: "POST" }); go("#/summary");
  };
}


// ───────────────────── 匯入舊紀錄 ─────────────────────
function viewImport() {
  $app.innerHTML = `${appbar("匯入舊紀錄", { back: true })}
    <section class="card"><h2>為什麼要匯入</h2>
      <p style="margin-top:4px">課表的起始跑量、能力判斷都看你近 8–12 週的紀錄。剛換 Garmin 或 Apple Watch 的話，把以前在 Strava 或其他 App 的紀錄匯進來，課表一開始就會貼近你的程度。</p>
      <p class="muted" style="margin-top:6px">只會讀每趟的日期、距離、時間和心率；跟手錶已經同步過的同一趟會自動跳過。匯入後會重新診斷，整季規劃從這週重新開始。</p></section>

    <section class="card" style="margin-top:12px"><h2>從 Strava 匯出</h2>
      <ol class="steps" style="margin-top:6px">
        <li>用電腦打開 Strava 網站，右上角頭像 →「設定」→「我的帳號」。</li>
        <li>最下面「下載或刪除你的帳戶」→「開始」→「申請封存檔」。</li>
        <li>Strava 會寄信給你（通常幾分鐘到幾小時），下載那個 .zip。</li>
        <li>直接把 .zip 上傳到下面（檔案太大的話，解壓後只上傳裡面的 <b>activities.csv</b>）。</li>
      </ol>
      <p class="muted" style="margin-top:6px">其他 App（Garmin Connect、COROS、Polar、Suunto、Nike Run Club 匯出工具…）匯出的 .fit、.gpx、.tcx 檔也可以，一次可以選很多個。</p></section>

    <section class="card" style="margin-top:12px"><h2>上傳</h2>
      <label class="btn tonal block" style="cursor:pointer;margin-top:6px">${ico("upload")}選擇檔案
        <input type="file" id="histf" multiple accept=".zip,.csv,.fit,.gpx,.tcx,.gz" hidden></label>
      <div id="histst" style="margin-top:10px" aria-live="polite"></div></section>`;
  bindCommon();
  const q = (id) => document.getElementById(id);
  q("histf").onchange = async (e) => {
    const files = [...e.target.files], box = q("histst");
    if (!files.length) return;
    const tot = { runs: 0, others: 0, duplicates: 0, unreadable: 0, run_km: 0, first: null, last: null }, errs = [];
    for (const [i, file] of files.entries()) {
      box.innerHTML = `<p class="muted">上傳中 ${i + 1} / ${files.length}：${esc(file.name)}（${(file.size / 1e6).toFixed(1)} MB）…</p>`;
      try {
        const headers = { "Content-Type": "application/octet-stream", "X-Filename": encodeURIComponent(file.name) };
        if (S.token) headers.Authorization = `Bearer ${S.token}`;
        const r = await fetch("/api/import-history", { method: "POST", headers, body: file });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.detail || `錯誤 ${r.status}`);
        for (const k of ["runs", "others", "duplicates", "unreadable", "run_km"]) tot[k] += d[k] || 0;
        if (d.first && (!tot.first || d.first < tot.first)) tot.first = d.first;
        if (d.last && (!tot.last || d.last > tot.last)) tot.last = d.last;
      } catch (x) { errs.push(`${file.name}：${x.message}`); }
    }
    const fd = (s) => (s ? s.replaceAll("-", "/") : "");
    box.innerHTML = `${tot.runs + tot.others ? `<p class="note-card">${ico("check")}<span>匯入 <b>${tot.runs}</b> 趟跑步（${fmt(tot.run_km, 0)} km）${tot.others ? `、${tot.others} 筆其他運動` : ""}，期間 ${fd(tot.first)} 到 ${fd(tot.last)}。課表已依新紀錄重新診斷。</span></p>` : `<p class="muted">沒有新的紀錄。</p>`}
      ${tot.duplicates ? `<p class="muted" style="margin-top:6px">${tot.duplicates} 趟手錶已經同步過，跳過。</p>` : ""}
      ${tot.unreadable ? `<p class="muted" style="margin-top:6px">${tot.unreadable} 個檔案看不懂，跳過。</p>` : ""}
      ${errs.map((x) => `<p class="err" style="margin-top:6px">${esc(x)}</p>`).join("")}
      ${tot.runs ? `<button class="btn block" style="margin-top:10px" data-go="#/season">看重新排好的整季規劃</button>` : ""}`;
    bindCommon(box);
    e.target.value = "";
  };
}

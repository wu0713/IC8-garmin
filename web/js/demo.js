"use strict";
(() => {
// 動作示範：火柴人動畫（SVG）。每個動作是一串關鍵姿勢，中間自動補動作、循環播放。
//
// 角度一律用「絕對角度」：0 = 往下、90 = 往前（面向的方向，畫面右邊）、180 = 往上、-90 = 往後。
// T 是軀幹前傾角：0 = 直立、90 = 往前趴平、270 = 往後躺平（頭在左邊）。
// 陣列都是 [近側, 遠側]；近側畫深色、遠側畫淺色。view: "front" 是正面看（左右腳分開畫）。

const DEMO_W = 220, DEMO_H = 150, DEMO_GY = 132;
const SEG = { torso: 34, neck: 4, head: 6.5, th: 22, sh: 22, ft: 8, ua: 15, fa: 14 };
const POSE0 = { T: 0, th: [0, 0], sh: [0, 0], ft: [90, 90], ua: [6, -6], fa: [14, -2], lift: 0, dx: 0, dy: 0, curve: 0,
  view: "side", len: null };

const P = (o = {}) => ({ ...POSE0, ...o });
const stand = (o = {}) => P(o);
const quad = (o = {}) => P({ T: 90, th: [0, 0], sh: [-90, -90], ft: [-90, -90], ua: [0, 0], fa: [0, 0], ...o });
const supine = (o = {}) => P({ T: 270, th: [92, 92], sh: [92, 92], ft: [170, 170], ua: [95, 95], fa: [95, 95], ...o });
const plankE = (o = {}) => P({ T: 80, th: [-80, -80], sh: [-80, -80], ft: [10, 10], ua: [0, 0], fa: [90, 90], ...o });
const plankH = (o = {}) => P({ T: 75, th: [-75, -75], sh: [-75, -75], ft: [10, 10], ua: [0, 0], fa: [0, 0], ...o });
const seat = (o = {}) => P({ T: 0, th: [90, 90], sh: [0, 0], ft: [90, 90], ...o });          // 坐椅子
const floorSit = (o = {}) => P({ T: 0, th: [90, 90], sh: [90, 90], ft: [170, 170], ua: [-20, -20], fa: [-20, -20], ...o });
const RA = { ua: [40, -40], fa: [120, 40] }, RB = { ua: [-40, 40], fa: [40, 120] };       // 跑步擺臂：近手在前／遠手在前
const runA = (o = {}) => P({ ...RA, ...o });
const runB = (o = {}) => P({ ...RB, ...o });

// 一個循環：[姿勢, 轉換毫秒, 停留毫秒, 字幕]
const F = (p, t = 700, hold = 300, say = "") => ({ p, t, hold, say });

const ANIM = {};
const A = (ids, spec) => ids.split(" ").forEach((id) => (ANIM[id] = spec));

// ── 核心 ──
{
  const tab = supine({ th: [180, 180], sh: [90, 90], ft: [90, 90], ua: [180, 180], fa: [180, 180] });
  const ext1 = supine({ th: [100, 180], sh: [100, 90], ft: [100, 90], ua: [180, 260], fa: [180, 260] });
  const ext2 = supine({ th: [180, 100], sh: [90, 100], ft: [90, 100], ua: [260, 180], fa: [260, 180] });
  A("deadbug1 deadbug3", { anchor: "pelvis", frames: [F(tab, 700, 200), F(ext1, 1100, 300, "對側手腳伸直"), F(tab, 900, 200), F(ext2, 1100, 300)] });
  A("deadbug2", { anchor: "pelvis", frames: [F(tab, 700, 200), F(ext1, 1300, 2600, "停 3 秒"), F(tab, 900, 200), F(ext2, 1300, 2600, "停 3 秒")] });
  A("plank1", { anchor: "pelvis", frames: [F(plankE(), 600, 1600, "身體一直線"), F(plankE({ T: 79 }), 600, 1600, "肚臍往內收")] });
  A("plank2", { anchor: "pelvis", frames: [F(plankH(), 500, 300), F(plankH({ ua: [55, 0], fa: [150, 0] }), 600, 400, "碰對側肩膀"), F(plankH(), 500, 300),
    F(plankH({ ua: [0, 55], fa: [0, 150] }), 600, 400)] });
  A("plank3", { anchor: "pelvis", frames: [F(plankE(), 500, 300), F(plankE({ th: [-95, -80], sh: [-95, -80] }), 700, 1400, "抬腳 2 秒"), F(plankE(), 500, 300),
    F(plankE({ th: [-80, -95], sh: [-80, -95] }), 700, 1400)] });
  const sp = (up, o = {}) => P({ T: up ? 72 : 80, th: up ? [-72, -72] : [-98, -98], sh: up ? [-72, -72] : [-90, -90],
    ft: [-72, -72], ua: [0, 175], fa: [90, 175], ...o });
  A("side2", { anchor: "toe", frames: [F(sp(false), 700, 300), F(sp(true), 900, 1800, "髖部往上推")] });
  A("side1", { anchor: "knee", frames: [F(sp(false, { sh: [-150, -150], ft: [-150, -150] }), 700, 300),
    F(sp(true, { sh: [-150, -150], ft: [-150, -150] }), 900, 1800, "膝蓋著地，髖部推高")] });
  A("side3", { anchor: "toe", frames: [F(sp(true), 600, 300), F(sp(true, { th: [-72, -40], sh: [-72, -40] }), 800, 300, "上面的腳往上抬"), F(sp(true), 800, 300)] });
  A("birddog1", { anchor: "pelvis", frames: [F(quad(), 600, 300), F(quad({ ua: [100, 0], fa: [100, 0], th: [0, -90], sh: [-90, -90] }), 1000, 1600, "對側手腳伸直，停 2 秒"),
    F(quad(), 800, 300), F(quad({ ua: [0, 100], fa: [0, 100], th: [-90, 0], sh: [-90, -90] }), 1000, 1600)] });
  A("birddog2", { anchor: "pelvis", frames: [F(quad({ ua: [100, 0], fa: [100, 0], th: [0, -90], sh: [-90, -90] }), 800, 300, "伸直"),
    F(quad({ curve: 5, ua: [20, 0], fa: [-30, 0], th: [0, 60], sh: [-90, -60] }), 800, 300, "手肘碰膝蓋")] });
  A("hollow1", { anchor: "pelvis", frames: [F(supine({ th: [180, 180], sh: [90, 90], ft: [90, 90] }), 700, 300),
    F(supine({ th: [130, 180], sh: [45, 90], ft: [90, 90] }), 1000, 300, "腳跟慢慢點地"), F(supine({ th: [180, 180], sh: [90, 90], ft: [90, 90] }), 800, 300),
    F(supine({ th: [180, 130], sh: [90, 45], ft: [90, 90] }), 1000, 300)] });
  A("hollow3", { anchor: "pelvis", frames: [F(supine({ T: 255, th: [108, 108], sh: [108, 108], ft: [150, 150], ua: [250, 250], fa: [250, 250] }), 700, 1200, "像一根香蕉"),
    F(supine({ T: 253, th: [110, 110], sh: [110, 110], ft: [150, 150], ua: [252, 252], fa: [252, 252] }), 700, 1200, "下背壓地")] });
  A("march1", { anchor: "ankle", frames: [F(stand(), 500, 200), F(stand({ th: [0, 90], sh: [0, 0] }), 1200, 2000, "慢慢抬到髖部高度，停 2 秒"), F(stand(), 900, 200),
    F(stand({ th: [90, 0], sh: [0, 0] }), 1200, 2000)] });
  A("pallof2", { anchor: "ankle", props: [{ band: ["wristN", [-70, -62]] }], frames: [
    F(stand({ th: [8, 8], sh: [-8, -8], ua: [20, 20], fa: [160, 160] }), 600, 300, "雙手握在胸前"),
    F(stand({ th: [8, 8], sh: [-8, -8], ua: [90, 90], fa: [90, 90] }), 900, 1800, "往前推直，停 2 秒")] });
  const walkDb = [F(P({ th: [25, -18], sh: [15, -35], ft: [100, 60], ua: [3, 0], fa: [3, 0] }), 450, 0, "身體站直慢慢走"),
    F(P({ th: [-18, 25], sh: [-35, 15], ft: [60, 100], ua: [3, 0], fa: [3, 0] }), 450, 0)];
  A("carry2", { anchor: "pelvis", props: [{ db: "N" }], frames: walkDb });
}

// ── 臀腿 ──
{
  const bdn = supine({ th: [140, 140], sh: [-30, -30], ft: [90, 90], ua: [95, 95], fa: [95, 95] });
  const bup = supine({ T: 250, th: [110, 110], sh: [-20, -20], ft: [90, 90], ua: [95, 95], fa: [95, 95] });
  A("bridge1", { anchor: "ankle", frames: [F(bdn, 700, 300), F(bup, 900, 1000, "屁股推高，夾緊 1 秒")] });
  const bup1 = supine({ T: 250, th: [110, 110], sh: [110, -20], ft: [170, 90], ua: [95, 95], fa: [95, 95] });
  const bdn1 = supine({ th: [140, 140], sh: [140, -30], ft: [190, 90], ua: [95, 95], fa: [95, 95] });
  A("bridge2", { anchor: "ankleF", frames: [F(bdn1, 700, 300, "一腳抬起"), F(bup1, 900, 1000, "骨盆保持水平")] });
  A("bridge3", { anchor: "ankleF", frames: [F(bdn1, 700, 300, "上背靠在沙發邊（這裡畫在地上）"), F(bup1, 900, 1000, "髖部推到一直線")] });
  // 側躺（鏡頭在肚子前面）：兩腿上下疊，view front
  const side = (o = {}) => P({ view: "front", T: 270, th: [92, 92], sh: [92, 92], ft: [180, 180], ua: [100, -95], fa: [90, -150], ...o });
  A("clam1 clam2", { anchor: "pelvis", props: [{ band: ["kneeN", "kneeF"], when: "clam2" }],
    frames: [F(side({ th: [90, 90], sh: [-90, -90], ft: [0, 0], len: { th: [0.55, 0.55], sh: [0.4, 0.4] } }), 600, 300, "膝蓋彎曲、腳跟貼著"),
      F(side({ th: [160, 90], sh: [-30, -90], ft: [0, 0], len: { th: [0.55, 0.55], sh: [0.4, 0.4] } }), 800, 500, "上面的膝蓋打開")] });
  A("legraise1", { anchor: "pelvis", frames: [F(side(), 600, 300), F(side({ th: [128, 92], sh: [128, 92], ft: [200, 180] }), 900, 400, "往上抬到約 45 度")] });
  const bw = (n, f, dx) => P({ view: "front", T: 0, th: [n, -f], sh: [-n / 2, f / 2], ft: [90, -90], ua: [30, -30], fa: [30, -30], dx });
  A("bandwalk2", { anchor: "pelvis", props: [{ band: ["kneeN", "kneeF"] }], frames: [F(bw(14, 14, 0), 400, 150, "微蹲"),
    F(bw(30, 14, 0), 450, 150, "往側邊踏一小步"), F(bw(14, 14, 16), 450, 150), F(bw(30, 14, 16), 450, 150), F(bw(14, 14, 32), 450, 300),
    F(bw(14, 30, 16), 450, 150, "再走回來"), F(bw(14, 14, 16), 450, 150), F(bw(14, 30, 0), 450, 150)] });
  const sqd = P({ T: 42, th: [82, 82], sh: [-38, -38], ua: [90, 90], fa: [90, 90] });
  A("squat1", { anchor: "ankle", frames: [F(stand({ ua: [90, 90], fa: [90, 90] }), 600, 200), F(sqd, 1000, 300, "屁股往後坐"), F(stand({ ua: [90, 90], fa: [90, 90] }), 800, 300)] });
  A("goblet2", { anchor: "ankle", props: [{ db: "chest" }], frames: [F(stand({ ua: [25, 25], fa: [170, 170] }), 600, 200, "啞鈴捧在胸前"),
    F(P({ T: 35, th: [82, 82], sh: [-38, -38], ua: [55, 55], fa: [175, 175] }), 1000, 300, "手肘在膝蓋內側"), F(stand({ ua: [25, 25], fa: [170, 170] }), 800, 300)] });
  const ssU = P({ th: [22, -22], sh: [0, -40], ft: [90, 30], ua: [5, -5], fa: [5, -5] });
  const ssD = P({ th: [85, -12], sh: [-8, -95], ft: [90, -30], ua: [5, -5], fa: [5, -5] });
  A("squat2", { anchor: "ankle", frames: [F(ssU, 600, 300), F(ssD, 1000, 300, "後膝快碰地"), F(ssU, 800, 300)] });
  A("squat3", { anchor: "ankle", props: [{ box: [-62, 24, 18] }], frames: [F(P({ th: [22, -30], sh: [0, -75], ft: [90, -90], ua: [5, -5], fa: [5, -5] }), 600, 300, "後腳背放椅子上"),
    F(P({ T: 12, th: [85, -5], sh: [-8, -110], ft: [90, -90], ua: [5, -5], fa: [5, -5] }), 1000, 300, "前腳往下蹲")] });
  A("lunge1", { anchor: "ankle", frames: [F(stand(), 600, 300), F(ssD, 1000, 300, "往後跨一大步"), F(stand(), 900, 300)] });
  A("lunge2", { anchor: "ankle", frames: [F(stand(), 600, 200), F(ssD, 900, 200, "往後跨"), F(stand({ th: [0, 90], sh: [0, 0], ...RA }), 800, 800, "後腳直接抬膝，站穩 1 秒")] });
  const box = { box: [-10, 30, 14] };
  const suS = P({ th: [62, 0], sh: [-22, 0], ua: [40, -40], fa: [40, -40] });
  A("stepup1", { anchor: "ankle", props: [box], frames: [F(suS, 600, 300, "一腳踩上台階"),
    F(P({ th: [0, 0], sh: [0, -40], lift: 14, ua: [10, -10], fa: [10, -10] }), 1000, 400, "用前腳的力量站上去"), F(suS, 900, 300)] });
  A("stepup2", { anchor: "ankle", props: [box], frames: [F(suS, 600, 300), F(P({ th: [0, 90], sh: [0, 0], lift: 14, ...RB }), 1000, 800, "後腳順勢抬膝"), F(suS, 900, 300)] });
  const gm = (T, th) => P({ T, th: [th, th], sh: [-6, -6], ua: [25, 25], fa: [150, 150] });
  A("hinge1", { anchor: "ankle", frames: [F(gm(0, 0), 600, 200), F(gm(80, 18), 1100, 300, "屁股往後推、背打直"), F(gm(0, 0), 900, 300)] });
  const rdl = (T, o = {}) => P({ T, th: [8, -(T * 0.95)], sh: [-4, -(T * 0.95)], ft: [90, T > 40 ? -10 : 90], ua: [T > 40 ? 0 : 6, T > 40 ? 0 : -6], fa: [T > 40 ? 0 : 14, T > 40 ? 0 : -2], ...o });
  A("hinge2", { anchor: "ankle", frames: [F(rdl(0), 600, 300), F(rdl(85), 1200, 400, "身體像 T 字"), F(rdl(0), 1000, 300)] });
  A("hinge3", { anchor: "ankle", props: [{ db: "F" }], frames: [F(rdl(0), 600, 300), F(rdl(80), 1200, 400, "對側手拿啞鈴"), F(rdl(0), 1000, 300)] });
  A("wallsit1", { anchor: "pelvis", props: [{ wall: -12 }], frames: [F(stand({ ua: [0, 0], fa: [0, 0] }), 600, 300, "背貼牆"),
    F(P({ th: [90, 90], sh: [0, 0], ua: [40, 40], fa: [80, 80] }), 1400, 2000, "滑到膝蓋約 90 度")] });
}

// ── 小腿與腳掌 ──
{
  const wall = { wall: 30 };
  const lean = { T: 6, ua: [75, 75], fa: [80, 80] };
  A("calf1", { anchor: "ankle", props: [wall], frames: [F(stand(lean), 500, 300), F(stand({ ...lean, ft: [30, 30] }), 700, 700, "踮到最高"), F(stand(lean), 900, 300, "慢慢放下")] });
  A("calf2", { anchor: "ankle", props: [wall], frames: [F(stand({ ...lean, th: [0, 20], sh: [0, -60] }), 500, 300, "單腳站"),
    F(stand({ ...lean, th: [0, 20], sh: [0, -60], ft: [30, 90] }), 700, 400), F(stand({ ...lean, th: [0, 20], sh: [0, -60] }), 2200, 300, "放下花 3 秒")] });
  A("calf3", { anchor: "ankle", ground: "toe", props: [{ box: [-6, 26, 12] }, wall], frames: [F(stand({ ...lean, ft: [35, 35], lift: 12 }), 600, 300, "雙腳踮起"),
    F(stand({ ...lean, th: [0, 20], sh: [0, -60], ft: [125, 35], lift: 12 }), 2400, 400, "換單腳慢慢放到低於台階")] });
  A("soleus1", { anchor: "ankle", props: [wall], frames: [F(stand({ ...lean, th: [28, 28], sh: [-28, -28] }), 500, 300, "膝蓋微彎"),
    F(stand({ ...lean, th: [28, 28], sh: [-28, -28], ft: [35, 35] }), 700, 500, "角度不變踮起"), F(stand({ ...lean, th: [28, 28], sh: [-28, -28] }), 900, 300)] });
  A("soleus2", { anchor: "ankle", props: [wall], frames: [F(stand({ ...lean, th: [28, 20], sh: [-28, -70] }), 500, 300),
    F(stand({ ...lean, th: [28, 20], sh: [-28, -70], ft: [35, 90] }), 700, 500, "單腳屈膝提踵"), F(stand({ ...lean, th: [28, 20], sh: [-28, -70] }), 900, 300)] });
  const tb = (up) => P({ T: -12, th: [14, 14], sh: [14, 14], ft: [up ? 135 : 90, up ? 135 : 90], ua: [-12, -12], fa: [-12, -12] });
  A("tib1", { anchor: "pelvis", props: [{ wall: -10 }], frames: [F(tb(false), 400, 200, "背靠牆、腳跟離牆一步"), F(tb(true), 500, 300, "腳尖往上勾")] });
  A("shortfoot1", { foot: "arch" });
  A("toeyoga1", { foot: "toes" });
  const sitLeg = (ft) => seat({ th: [80, 90], sh: [80, 0], ft: [ft, 90], ua: [-10, -10], fa: [20, 20] });
  A("alphabet1", { anchor: "pelvis", props: [{ chair: 0 }], frames: [F(sitLeg(150), 500, 100, "用大拇趾寫字母"), F(sitLeg(190), 500, 100), F(sitLeg(140), 500, 100),
    F(sitLeg(200), 500, 100), F(sitLeg(170), 500, 100)] });
  const fs = (ft) => floorSit({ th: [90, 90], sh: [90, 90], ft: [ft, 170], ua: [60, 60], fa: [80, 80] });
  A("ankle4way2", { anchor: "pelvis", props: [{ band: ["toeN", "wristN"] }], frames: [F(fs(170), 500, 200, "往上勾"), F(fs(110), 600, 200, "往下踩"),
    F(fs(170), 500, 200, "往內、往外各一輪")] });
}

// ── 單腳穩定 ──
{
  const sl = (o = {}) => stand({ th: [3, 60], sh: [-3, -10], ft: [90, 100], ua: [35, -35], fa: [40, -40], ...o });
  A("sls1", { anchor: "ankle", frames: [F(sl(), 500, 1600, "膝蓋微彎、骨盆水平"), F(sl({ ua: [45, -25], fa: [50, -30] }), 700, 1200)] });
  A("sls2", { anchor: "ankle", frames: [F(sl(), 500, 1400, "站好再閉眼"), F(sl({ T: 3, ua: [50, -45], fa: [55, -45] }), 800, 1000, "旁邊要有東西可以扶")] });
  A("sls3", { anchor: "ankle", props: [{ box: [-12, 26, 5], pad: true }], frames: [F(sl({ lift: 5 }), 500, 1400, "站在折起的毛巾上"),
    F(sl({ lift: 5, T: -3, ua: [55, -30], fa: [55, -30] }), 700, 1000, "膝蓋不要往內倒")] });
  const st = (o) => stand({ th: [14, 0], sh: [-14, 0], ua: [35, -35], fa: [35, -35], ...o });
  A("star1", { anchor: "ankle", frames: [F(st({ th: [14, 40], sh: [-14, 40], ft: [90, 60] }), 700, 300, "往前點地"), F(st({ th: [14, 10], sh: [-14, -40] }), 600, 100),
    F(st({ th: [14, -40], sh: [-14, -40], ft: [90, 20] }), 700, 300, "往後點地"), F(st({ th: [14, 10], sh: [-14, -40] }), 600, 100)] });
  A("star2", { anchor: "ankle", frames: [F(st({ th: [10, 10], sh: [-10, -40] }), 600, 300), F(P({ T: 70, th: [30, -50], sh: [-25, -55], ft: [90, -10], ua: [20, 5], fa: [15, 5] }), 1100, 400, "屈髖，手碰前方地面"),
    F(st({ th: [10, 10], sh: [-10, -40] }), 900, 300)] });
  A("runpose1", { anchor: "ankle", frames: [F(runA({ th: [3, 90], sh: [-3, 0] }), 600, 1400, "像跑步騰空的姿勢"), F(runA({ th: [3, 85], sh: [-3, -5], T: 3 }), 600, 1200)] });
  A("sitstand3", { anchor: "ankle", props: [{ chair: -26 }], frames: [F(stand({ th: [0, 40], sh: [0, 40], ua: [90, 90], fa: [90, 90] }), 600, 300, "單腳站"),
    F(P({ T: 40, th: [80, 80], sh: [-32, 80], ua: [90, 90], fa: [90, 90] }), 1700, 300, "慢慢坐下"), F(stand({ th: [0, 40], sh: [0, 40], ua: [90, 90], fa: [90, 90] }), 1100, 300, "再站起來")] });
}

// ── 動態活動度 ──
{
  const sw = (a, b) => stand({ th: [0, a], sh: [0, b], ua: [30, -30], fa: [30, -30] });
  A("swingf1", { anchor: "ankle", frames: [F(sw(65, 50), 550, 0, "放鬆前後擺"), F(sw(-40, -50), 650, 0)] });
  const sws = (a) => P({ view: "front", th: [2, a], sh: [-2, a], ft: [90, -90], ua: [60, -60], fa: [80, -80] });
  A("swings1", { anchor: "ankleN", frames: [F(sws(-35), 550, 0, "在身體前面左右擺"), F(sws(25), 650, 0)] });
  const hc = (th, sh) => stand({ th: [0, th], sh: [0, sh], ua: [30, -30], fa: [30, -30] });
  A("hipcircle1", { anchor: "ankle", frames: [F(hc(5, -20), 500, 0, "抬膝畫大圈"), F(hc(95, 10), 600, 0), F(hc(70, -80), 600, 0, "像跨過柵欄"), F(hc(-10, -60), 600, 0)] });
  const lunge = (o) => P({ T: 50, th: [85, -40], sh: [-8, -75], ft: [90, -60], ...o });
  A("wgs1", { anchor: "ankle", frames: [F(lunge({ ua: [10, 10], fa: [-25, 10] }), 900, 600, "手肘往下靠近腳踝"), F(lunge({ T: 30, ua: [5, 185], fa: [5, 185] }), 900, 900, "手打開往上、眼睛看手")] });
  A("catcow1", { anchor: "pelvis", frames: [F(quad({ curve: -7 }), 1400, 300, "吸氣，抬頭塌腰"), F(quad({ curve: 9 }), 1600, 300, "吐氣，拱背")] });
  const ob = (a) => P({ T: 270, th: [-5, -5], sh: [90, 90], ft: [180, 180], ua: [a, 0], fa: [a, 0] });
  A("openbook1", { anchor: "pelvis", floor: false, frames: [F(ob(0), 600, 300, "側躺，膝蓋彎曲"), F(ob(-90), 900, 0), F(ob(-180), 900, 800, "手往後打開，眼睛跟著手"), F(ob(-90), 900, 0)] });
  const nnR = P({ view: "front", T: 0, th: [90, -10], sh: [175, 90], ft: [90, 90], ua: [30, -30], fa: [30, -30], len: { th: [1, 0.35], sh: [0.4, 1] } });
  const nnUp = P({ view: "front", T: 0, th: [150, -150], sh: [20, -20], ft: [90, -90], ua: [30, -30], fa: [30, -30], len: { th: [0.8, 0.8], sh: [0.8, 0.8] } });
  const nnL = P({ view: "front", T: 0, th: [10, -90], sh: [-90, -175], ft: [-90, -90], ua: [30, -30], fa: [30, -30], len: { th: [0.35, 1], sh: [1, 0.4] } });
  A("ninety1", { anchor: "pelvis", frames: [F(nnR, 900, 600, "雙膝彎 90 度倒向同一邊"), F(nnUp, 800, 100, "膝蓋立起來"), F(nnL, 800, 600, "慢慢倒到另一邊"), F(nnUp, 800, 100)] });
  const ar = (k) => P({ T: 12, th: [40 + k, -25], sh: [15 + k, -25], ft: [90, 70], ua: [75, 75], fa: [80, 80] });
  A("anklerock1", { anchor: "ankle", props: [{ wall: 40 }], frames: [F(ar(0), 600, 200, "腳跟不離地"), F(ar(18), 800, 500, "膝蓋往前碰牆")] });
  const fold = P({ T: 155, th: [-8, -8], sh: [-2, -2], ua: [2, 2], fa: [2, 2] });
  A("inchworm2", { anchor: "ankle", frames: [F(stand(), 600, 200), F(fold, 1000, 200, "彎腰手掌碰地"), F(P({ T: 120, th: [-30, -30], sh: [-30, -30], ft: [30, 30], ua: [20, 20], fa: [20, 20] }), 700, 0, "手往前爬"),
    F(plankH(), 900, 600, "到棒式"), F(fold, 1300, 200, "腳走回手邊"), F(stand(), 1000, 300)] });
  A("armcircle1", { anchor: "ankle", frames: [F(stand({ ua: [0, 0], fa: [0, 0] }), 400, 0, "大範圍繞肩"), F(stand({ ua: [90, 90], fa: [90, 90] }), 400, 0),
    F(stand({ ua: [180, 180], fa: [180, 180] }), 400, 0), F(stand({ ua: [270, 270], fa: [270, 270] }), 400, 0), F(stand({ ua: [360, 360], fa: [360, 360] }), 400, 0),
    F(runA(), 400, 0, "再像跑步一樣擺臂"), F(runB(), 400, 0), F(runA(), 400, 0), F(runB(), 400, 0)] });
}

// ── 伸展 ──
{
  const kn = (T, b) => P({ T, th: [80, -25 - b], sh: [-5, -90], ft: [90, -90], ua: [30, 30], fa: [60, 60] });
  A("hipflex1", { anchor: "ankle", frames: [F(kn(0, 0), 600, 600, "單膝跪地"), F(kn(-8, 10), 1200, 2400, "骨盆往前推")] });
  const hm = (T) => P({ T, th: [0, 62], sh: [0, 62], ft: [90, 150], ua: [10 + T, 10 + T], fa: [10 + T, 10 + T] });
  A("ham1", { anchor: "ankle", props: [{ box: [34, 22, 22] }], frames: [F(hm(0), 600, 500, "腳跟放矮椅上"), F(hm(42), 1400, 2200, "背打直，從髖部往前傾")] });
  const cs = (k) => P({ T: 22, th: [35, -25 + k], sh: [12, -25 - k * 2], ft: [90, 65], ua: [72, 72], fa: [78, 78] });
  A("calfst1", { anchor: "ankleF", props: [{ wall: 52 }], frames: [F(cs(0), 600, 2200, "後腳伸直、腳跟踩地"), F(cs(8), 900, 2200, "再微彎膝蓋")] });
  const pg = (T, arm) => P({ T, th: [92, -92], sh: [-92, -92], ft: [-90, -90], ua: [arm, arm], fa: [arm, arm], len: { th: [1, 1], sh: [0.45, 1] } });
  A("pigeon1", { anchor: "pelvis", frames: [F(pg(8, 15), 700, 800, "前腳彎曲放身前"), F(pg(70, 100), 1500, 2200, "身體慢慢往前趴")] });
  const f4 = (T) => seat({ T, th: [65, 90], sh: [95, 0], ft: [170, 90], ua: [40 + T, 40 + T], fa: [70 + T, 70 + T], len: { th: [1, 1], sh: [0.8, 1] } });
  A("fig4_1", { anchor: "pelvis", props: [{ chair: 0 }], frames: [F(f4(0), 600, 600, "腳踝放到另一腳膝蓋上"), F(f4(32), 1400, 2200, "背打直往前傾")] });
  const ch = (T) => P({ T, th: [62, 62], sh: [-92, -92], ft: [-90, -90], ua: [95, 95], fa: [92, 92] });
  A("child1", { anchor: "pelvis", frames: [F(ch(102), 1800, 300, "慢慢吸氣"), F(ch(108), 1800, 300, "放鬆吐氣")] });
  const qd = (k) => stand({ T: -2, th: [0, -k], sh: [0, 172], ft: [90, 200], ua: [60, -25], fa: [80, 10] });
  A("quad1", { anchor: "ankle", props: [{ wall: 30 }], frames: [F(qd(0), 600, 1400, "手抓腳踝往屁股拉"), F(qd(10), 900, 2000, "膝蓋朝下、骨盆微微往前")] });
  const ad = (b, dx) => P({ view: "front", T: 0, th: [b, -55], sh: [-5, -55], ft: [90, -90], ua: [40, -40], fa: [60, -60], dx });
  A("adductor1", { anchor: "pelvis", frames: [F(ad(30, 0), 700, 400, "雙腳打開站"), F(ad(50, 10), 1100, 2200, "重心移到一側彎膝")] });
}

// ── 跑姿技術 ──
{
  const mA = (lift = 0) => runB({ th: [90, 0], sh: [0, 0], ft: [100, 90], lift });
  const mB = (lift = 0) => runA({ th: [0, 90], sh: [0, 0], ft: [90, 100], lift });
  A("amarch1", { anchor: "pelvis", frames: [F(mA(), 450, 150, "抬膝到髖部高度"), F(stand(), 350, 0), F(mB(), 450, 150, "腳掌落在身體正下方"), F(stand(), 350, 0)] });
  A("askip2", { anchor: "pelvis", frames: [F(mA(6), 260, 80, "踏步加小跳"), F(stand({ ft: [70, 70] }), 220, 0), F(mB(6), 260, 80), F(stand({ ft: [70, 70] }), 220, 0)] });
  A("bskip3", { anchor: "pelvis", frames: [F(mA(5), 260, 0, "抬膝"), F(runB({ th: [80, 0], sh: [70, 0], ft: [140, 90], lift: 5 }), 200, 0, "小腿往前伸"),
    F(stand({ th: [-10, 0], ft: [80, 70] }), 220, 0, "往後扒地"), F(mB(5), 260, 0), F(runA({ th: [0, 80], sh: [0, 70], ft: [90, 140], lift: 5 }), 200, 0),
    F(stand({ th: [0, -10], ft: [70, 80] }), 220, 0)] });
  const wm = (n, f) => P({ T: 42, th: [n, f], sh: [n ? -15 : -40, f ? -15 : -40], ft: [n ? 110 : 40, f ? 110 : 40], ua: [82, 82], fa: [88, 88] });
  A("wallmarch1", { anchor: "wristN", props: [{ wall: 0, atAnchor: true }], frames: [F(wm(0, 0), 400, 200, "推牆、身體一直線"), F(wm(60, 0), 400, 300, "抬膝"), F(wm(0, 0), 400, 100), F(wm(0, 60), 400, 300)] });
  A("wallmarch2", { anchor: "wristN", props: [{ wall: 0, atAnchor: true }], frames: [F(wm(60, 0), 160, 40, "快速換腳"), F(wm(0, 60), 160, 40)] });
  const ak = (n) => stand({ th: [n ? 12 : -6, n ? -6 : 12], sh: [n ? 2 : -10, n ? -10 : 2], ft: [n ? 100 : 60, n ? 60 : 100], ...(n ? RB : RA) });
  A("ankling1", { anchor: "pelvis", frames: [F(ak(true), 180, 0, "膝蓋幾乎不彎，腳踝彈"), F(ak(false), 180, 0)] });
  A("butt1", { anchor: "pelvis", frames: [F(runB({ th: [-5, 5], sh: [-165, 0], ft: [-120, 80], lift: 3 }), 260, 0, "腳跟往屁股收"),
    F(runA({ th: [5, -5], sh: [0, -165], ft: [80, -120], lift: 3 }), 260, 0)] });
  const cr = (n, f, dx) => P({ view: "front", th: [n, f], sh: [n, f], ft: [90, -90], ua: [60, -60], fa: [60, -60], dx });
  A("carioca1", { anchor: "pelvis", frames: [F(cr(10, -10, 0), 260, 0, "往旁邊移動"), F(cr(-25, -10, 6), 260, 0, "後腳從前面交叉"), F(cr(10, -10, 12), 260, 0),
    F(cr(-22, -12, 18), 260, 0, "再從後面交叉"), F(cr(10, -10, 24), 260, 0), F(cr(10, -10, 0), 900, 200)] });
  const asw = (n) => floorSit({ ua: n ? [40, -40] : [-40, 40], fa: n ? [130, 40] : [40, 130] });
  A("armswing1", { anchor: "pelvis", frames: [F(asw(true), 330, 0, "手肘 90 度前後擺"), F(asw(false), 330, 0)] });
  A("highknee2", { anchor: "pelvis", frames: [F(runB({ th: [95, 0], sh: [5, 0], ft: [100, 70], lift: 4 }), 190, 0, "快速抬膝"), F(runA({ th: [0, 95], sh: [0, 5], ft: [70, 100], lift: 4 }), 190, 0)] });
  const run = (n, lift = 0) => (n ? runB : runA)({ T: 8, th: n ? [60, -25] : [-25, 60], sh: n ? [10, -100] : [-100, 10], ft: n ? [100, -50] : [-50, 100], lift });
  A("strides3", { anchor: "pelvis", frames: [F(run(true, 2), 260, 0, "漸漸加速"), F(run(false, 6), 260, 0), F(run(true, 2), 260, 0), F(run(false, 6), 260, 0, "最後放鬆減速")] });
}

// ── 跳躍 ──
{
  const pd = P({ th: [6, 6], sh: [-6, -6], ft: [75, 75], ua: [20, 20], fa: [60, 60] });
  const pu = (lift, o = {}) => P({ th: [0, 0], sh: [0, 0], ft: [35, 35], ua: [20, 20], fa: [60, 60], lift, ...o });
  A("pogo1", { anchor: "pelvis", frames: [F(pd, 150, 0, "用腳踝彈"), F(pu(10), 160, 0, "落地要輕")] });
  A("pogo2", { anchor: "pelvis", frames: [F(pd, 150, 0, "前"), F(pu(9, { dx: 8 }), 160, 0), F(P({ ...pd, dx: 14 }), 150, 0), F(pu(9, { dx: 6 }), 160, 0, "後"), F(pd, 150, 0)] });
  const one = { th: [6, 30], sh: [-6, -70], ft: [75, 60] };
  A("pogo3", { anchor: "pelvis", frames: [F(P({ ...pd, ...one }), 160, 0, "單腳彈"), F(pu(8, { th: [0, 30], sh: [0, -70], ft: [35, 60] }), 170, 0)] });
  const jsD = P({ T: 38, th: [70, 70], sh: [-38, -38], ua: [-30, -30], fa: [-30, -30] });
  A("jumpsq2", { anchor: "pelvis", frames: [F(jsD, 500, 200, "蹲到一半"), F(P({ ft: [30, 30], ua: [150, 150], fa: [160, 160], lift: 13 }), 280, 60, "往上跳"),
    F(jsD, 320, 600, "屁股往後坐著地、停一下")] });
  const sk = (dir, air) => P({ view: "front", T: dir * 15, th: dir > 0 ? [20, -60] : [60, -20], sh: dir > 0 ? [-5, -10] : [10, 5],
    ft: [90, -90], ua: [dir * 60, dir * 60], fa: [dir * 70, dir * 70], dx: dir * 22, lift: air ? 14 : 0 });
  A("lathop2", { anchor: "pelvis", frames: [F(sk(1, false), 300, 700, "單腳落地停穩"), F(P({ view: "front", th: [10, -10], sh: [0, 0], ft: [90, -90], lift: 14 }), 260, 0),
    F(sk(-1, false), 260, 700), F(P({ view: "front", th: [10, -10], sh: [0, 0], ft: [90, -90], lift: 14 }), 260, 0)] });
  const spl = (n) => P({ th: n ? [85, -12] : [-12, 85], sh: n ? [-8, -95] : [-95, -8], ft: n ? [90, -30] : [-30, 90], ...(n ? RB : RA) });
  A("splitjump3", { anchor: "pelvis", frames: [F(spl(true), 400, 200, "弓箭步"), F(P({ th: [20, -20], sh: [-10, -30], lift: 14, ft: [40, 40] }), 260, 0, "空中換腳"),
    F(spl(false), 260, 300, "落地輕"), F(P({ th: [-20, 20], sh: [-30, -10], lift: 14, ft: [40, 40] }), 260, 0)] });
  A("rope1", { anchor: "pelvis", frames: [F(P({ ...pd, ua: [25, 25], fa: [70, 70] }), 170, 0, "手轉、腳小跳"), F(pu(7, { ua: [20, 20], fa: [100, 100] }), 170, 0),
    F(P({ ...pd, ua: [25, 25], fa: [130, 130] }), 170, 0), F(pu(7, { ua: [20, 20], fa: [40, 40] }), 170, 0)] });
}

// ── 恢復有氧 ──
{
  const w = (n) => (n ? runB : runA)({ th: n ? [25, -18] : [-18, 25], sh: n ? [15, -35] : [-35, 15], ft: n ? [100, 60] : [60, 100],
    ua: n ? [-20, 20] : [20, -20], fa: n ? [-5, 40] : [40, -5] });
  A("cardio_walk", { anchor: "pelvis", frames: [F(w(true), 500, 0, "可以講話的速度"), F(w(false), 500, 0)] });
  A("cardio_bike", { anchor: "pelvis", fixed: true, props: [{ bike: true }], ik: { crank: [14, 34], r: 9 },
    frames: [0, 90, 180, 270].map((a) => F(P({ T: 38, ua: [72, 72], fa: [78, 78], crank: a }), 260, 0, "輕檔位、踩快一點")) });
  const sw2 = (a, k) => P({ T: 92, th: [-90 + k, -90 - k], sh: [-90 + k * 1.5, -90 - k * 1.5], ft: [-90, -90], ua: [a, a + 180], fa: [a, a + 180] });
  A("cardio_swim", { anchor: "pelvis", fixed: true, props: [{ water: -8 }], frames: [F(sw2(100, 6), 400, 0, "放鬆地游"), F(sw2(10, -6), 400, 0), F(sw2(-80, 6), 400, 0),
    F(sw2(-170, -6), 400, 0)] });
}

// ───────────────────────────── 繪圖 ─────────────────────────────

const rad = (d) => (d * Math.PI) / 180;
const vec = (deg, len) => [Math.sin(rad(deg)) * len, Math.cos(rad(deg)) * len];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const lerpAng = (a, b, k) => { let d = ((b - a + 540) % 360) - 180; return a + d * k; };
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);

function mixPose(a, b, k) {
  const out = { view: k < 0.5 ? a.view : b.view, len: k < 0.5 ? a.len : b.len };
  for (const key of ["T", "lift", "dx", "dy", "curve", "crank"]) out[key] = key === "T" || key === "crank" ? lerpAng(a[key] || 0, b[key] || 0, k) : lerp(a[key] || 0, b[key] || 0, k);
  for (const key of ["th", "sh", "ft", "ua", "fa"]) out[key] = [0, 1].map((i) => lerpAng(a[key][i], b[key][i], k));
  if (a.len || b.len) {
    const la = a.len || {}, lb = b.len || {};
    out.len = {};
    for (const key of new Set([...Object.keys(la), ...Object.keys(lb)])) out.len[key] = [0, 1].map((i) => lerp((la[key] || [1, 1])[i], (lb[key] || [1, 1])[i], k));
  }
  return out;
}

// 兩節 IK（腳踏車）：給骨盆和踏板位置，算大腿、小腿角度（膝蓋朝前）
function legIK(hip, target, l1, l2) {
  const dx = target[0] - hip[0], dy = target[1] - hip[1];
  const d = Math.min(Math.hypot(dx, dy), l1 + l2 - 0.01);
  const base = (Math.atan2(dx, dy) * 180) / Math.PI;               // 我們的角度系統：0 = 下、90 = 前
  const a = (Math.acos((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)) * 180) / Math.PI;
  const th = base + a;                                              // 膝蓋往前
  const knee = add(hip, vec(th, l1));
  const sh = (Math.atan2(target[0] - knee[0], target[1] - knee[1]) * 180) / Math.PI;
  return [th, sh];
}

function joints(p, spec) {
  const L = (k, i) => SEG[k] * ((p.len && p.len[k]) ? p.len[k][i] : 1);
  const J = { pelvis: [0, 0] };
  const td = 180 - p.T;
  const dir = vec(td, 1);
  const perp = p.view === "front" ? [-dir[1], dir[0]] : [0, 0];
  const mid = (t) => add(J.pelvis, vec(td, SEG.torso * t));
  J.neck = mid(1);
  J.head = add(J.neck, vec(td, SEG.neck + SEG.head));
  J.torsoCtl = add(mid(0.5), [dir[1] * p.curve * 2.2, -dir[0] * p.curve * 2.2]);   // curve > 0：往背那側拱
  for (const [i, s] of [[0, "N"], [1, "F"]]) {
    const sgn = i === 0 ? 1 : -1;
    const hip = add(J.pelvis, [perp[0] * 6 * sgn, perp[1] * 6 * sgn]);
    const sho = add(J.neck, [perp[0] * 9 * sgn, perp[1] * 9 * sgn]);
    let th = p.th[i], sh = p.sh[i];
    if (spec && spec.ik && p.crank != null) {
      const c = spec.ik.crank, r = spec.ik.r, ang = rad(p.crank + i * 180);
      [th, sh] = legIK(hip, [c[0] + Math.cos(ang) * r, c[1] + Math.sin(ang) * r], L("th", i), L("sh", i));
    }
    J["hip" + s] = hip;
    J["knee" + s] = add(hip, vec(th, L("th", i)));
    J["ankle" + s] = add(J["knee" + s], vec(sh, L("sh", i)));
    J["toe" + s] = add(J["ankle" + s], vec(p.ft[i], L("ft", i)));
    J["shoulder" + s] = sho;
    J["elbow" + s] = add(sho, vec(p.ua[i], L("ua", i)));
    J["wrist" + s] = add(J["elbow" + s], vec(p.fa[i], L("fa", i)));
  }
  return J;
}

const ANCHOR_ALIAS = { ankle: "ankleN", toe: "toeN", knee: "kneeN", wrist: "wristN", ankleF: "ankleF" };

// 把一個姿勢放到畫面上：腳（或最低點）踩在地上、錨點固定在 ax
function place(p, spec, ref) {
  const J = joints(p, spec);
  const pts = Object.entries(J).filter(([k]) => k !== "torsoCtl");
  let shiftY;
  if (spec.fixed || spec.floor === false) shiftY = 78 - 0;
  else if (spec.ground === "toe") shiftY = DEMO_GY - 3 - J.toeN[1];
  else {
    let low = -Infinity;
    for (const [k, v] of pts) low = Math.max(low, v[1] + (k === "head" ? SEG.head : 0));
    shiftY = DEMO_GY - 3 - low;
  }
  shiftY -= p.lift || 0;
  const aKey = ANCHOR_ALIAS[spec.anchor] || spec.anchor || "ankleN";
  const ax = (spec.ax || DEMO_W / 2) + (p.dx || 0);
  const shiftX = ref ? ref.shiftX + (p.dx || 0) - (ref.dx || 0) : ax - J[aKey][0];
  const out = {};
  for (const [k, v] of Object.entries(J)) out[k] = [v[0] + shiftX, v[1] + shiftY + (p.dy || 0)];
  out._shiftX = shiftX;
  return out;
}

const pt = (p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;
const ln = (a, b, cls) => `<line class="${cls}" x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}"/>`;

function propsSvg(spec, J, id, back) {
  let s = "";
  const ax = spec.ax || DEMO_W / 2;
  for (const pr of spec.props || []) {
    if (pr.when && pr.when !== id) continue;
    if (back && (pr.wall != null)) {
      const x = pr.atAnchor ? ax + pr.wall + 2 : ax + pr.wall;
      s += `<rect class="dm-wall" x="${x}" y="20" width="6" height="${DEMO_GY - 20}"/>`;
    }
    if (back && pr.box) s += `<rect class="${pr.pad ? "dm-pad" : "dm-box"}" x="${ax + pr.box[0]}" y="${DEMO_GY - pr.box[2]}" width="${pr.box[1]}" height="${pr.box[2]}" rx="2"/>`;
    if (back && pr.chair != null) {
      const x = J.pelvis[0] - 12 + pr.chair;
      s += `<rect class="dm-box" x="${x}" y="${J.pelvis[1] + 3}" width="24" height="4"/>` + ln([x + 3, J.pelvis[1] + 7], [x + 3, DEMO_GY], "dm-leg") +
        ln([x + 21, J.pelvis[1] + 7], [x + 21, DEMO_GY], "dm-leg") + ln([x, J.pelvis[1] + 3], [x - 2, J.pelvis[1] - 28], "dm-leg");
    }
    if (back && pr.bike) {
      const c = J.pelvis, w1 = [c[0] - 26, c[1] + 40], w2 = [c[0] + 46, c[1] + 40], cr = [c[0] + 14, c[1] + 34];
      s += `<circle class="dm-wheel" cx="${w1[0]}" cy="${w1[1]}" r="15"/><circle class="dm-wheel" cx="${w2[0]}" cy="${w2[1]}" r="15"/>` +
        ln(w1, cr, "dm-frame") + ln(cr, [c[0] + 1, c[1] + 4], "dm-frame") + ln([c[0] + 1, c[1] + 4], [c[0] + 36, c[1] + 6], "dm-frame") +
        ln([c[0] + 36, c[1] + 6], w2, "dm-frame") + ln(cr, [c[0] + 36, c[1] + 6], "dm-frame") + ln([c[0] + 36, c[1] + 6], [c[0] + 40, c[1] - 8], "dm-frame") +
        ln([c[0] - 6, c[1] + 3], [c[0] + 6, c[1] + 3], "dm-frame") + `<circle class="dm-wheel" cx="${cr[0]}" cy="${cr[1]}" r="9"/>`;
    }
    if (back && pr.water != null) {
      const y = J.pelvis[1] + pr.water;
      s += `<path class="dm-water" d="M0 ${y} q 10 -4 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0"/>`;
    }
    if (!back && pr.band) {
      const a = typeof pr.band[0] === "string" ? J[pr.band[0]] : [ax + pr.band[0][0], DEMO_GY + pr.band[0][1]];
      const b = typeof pr.band[1] === "string" ? J[pr.band[1]] : [ax + pr.band[1][0], DEMO_GY + pr.band[1][1]];
      s += ln(a, b, "dm-band");
    }
    if (!back && pr.db) {
      const h = pr.db === "chest" ? J.wristN : pr.db === "F" ? J.wristF : J.wristN;
      s += `<rect class="dm-db" x="${(h[0] - 7).toFixed(1)}" y="${(h[1] - 2.5).toFixed(1)}" width="14" height="5" rx="2"/>`;
    }
  }
  return s;
}

function figureSvg(J, p) {
  const limb = (s, cls) => `<polyline class="${cls}" points="${pt(J["hip" + s])} ${pt(J["knee" + s])} ${pt(J["ankle" + s])} ${pt(J["toe" + s])}"/>` +
    `<polyline class="${cls}" points="${pt(J["shoulder" + s])} ${pt(J["elbow" + s])} ${pt(J["wrist" + s])}"/>`;
  const torso = p.view === "front"
    ? `<polyline class="dm-torso" points="${pt(J.hipN)} ${pt(J.pelvis)} ${pt(J.hipF)}"/><polyline class="dm-torso" points="${pt(J.shoulderN)} ${pt(J.neck)} ${pt(J.shoulderF)}"/>` +
      `<path class="dm-torso" d="M${pt(J.pelvis)} Q${pt(J.torsoCtl)} ${pt(J.neck)}"/>`
    : `<path class="dm-torso" d="M${pt(J.pelvis)} Q${pt(J.torsoCtl)} ${pt(J.neck)}"/>`;
  return limb("F", "dm-far") + torso + `<circle class="dm-head" cx="${J.head[0].toFixed(1)}" cy="${J.head[1].toFixed(1)}" r="${SEG.head}"/>` + limb("N", "dm-near");
}

// 腳掌特寫（短足運動、腳趾練習）
function footSvg(kind, k) {
  const kk = kind === "arch" ? Math.sin(Math.PI * Math.min(1, k * 1.6)) : 0;
  const arch = kind === "arch" ? 4 + 24 * kk : 6;
  const big = kind === "toes" ? (k < 0.5 ? -16 * Math.sin(Math.PI * k * 2) : 0) : 0;
  const small = kind === "toes" ? (k < 0.5 ? 0 : -16 * Math.sin(Math.PI * (k - 0.5) * 2)) : 0;
  const by = DEMO_GY - 4;
  const ball = kind === "arch" ? 150 - 8 * kk : 150;
  return `<path class="dm-foot" d="M40 ${by} Q 46 ${by - 30} 62 ${by - 34} L 82 ${by - 40} Q ${ball - 30} ${by - 30} ${ball} ${by - 8} L ${ball} ${by}
      Q ${(ball + 60) / 2} ${by - arch} 58 ${by} Z"/>
    <path class="dm-toe" d="M${ball} ${by - 6} q 14 ${-2 + small} 24 ${small}"/>
    <path class="dm-toe big" d="M${ball} ${by - 2} q 16 ${-2 + big} 30 ${big}"/>`;
}

function demoCaption(spec, idx) {
  for (let i = idx; i >= 0; i--) if (spec.frames[i].say) return spec.frames[i].say;
  return spec.frames[0].say || "";
}

// 一個時間點的畫面
function demoFrame(id, ms) {
  const spec = ANIM[id];
  if (!spec) return null;
  if (spec.foot) {
    const k = (ms % 3600) / 3600;
    const say = spec.foot === "arch" ? (k < 0.5 ? "足弓往上拱、腳掌變短" : "腳趾不要抓地，停 5 秒") : (k < 0.5 ? "只抬大拇趾" : "換其他四趾抬起");
    return { svg: `<line class="dm-ground" x1="10" y1="${DEMO_GY}" x2="${DEMO_W - 10}" y2="${DEMO_GY}"/>` + footSvg(spec.foot, k), say };
  }
  const fr = spec.frames;
  const total = fr.reduce((s, f) => s + f.t + f.hold, 0);
  let t = ms % total, i = 0;
  while (t > fr[i].t + fr[i].hold) { t -= fr[i].t + fr[i].hold; i++; }
  const prev = fr[(i - 1 + fr.length) % fr.length].p, cur = fr[i].p;
  const k = t >= fr[i].t ? 1 : ease(t / fr[i].t);
  const p = mixPose(prev, cur, k);
  const base = place(fr[0].p, spec);
  const J = place(p, spec, { shiftX: base._shiftX, dx: fr[0].p.dx || 0 });
  const floor = spec.floor === false || spec.fixed ? "" : `<line class="dm-ground" x1="6" y1="${DEMO_GY}" x2="${DEMO_W - 6}" y2="${DEMO_GY}"/>`;
  return { svg: floor + propsSvg(spec, J, id, true) + figureSvg(J, p) + propsSvg(spec, J, id, false), say: demoCaption(spec, i) };
}

const hasDemo = (id) => !!ANIM[id];

// 在 el 裡播放；回傳停止函式。el 從頁面移除後自動停。
function playDemo(el, id) {
  const svg = el.querySelector("svg"), cap = el.querySelector(".dm-say");
  const t0 = performance.now();
  let raf;
  const loop = (now) => {
    if (!el.isConnected) return;
    const f = demoFrame(id, now - t0);
    if (f) { svg.innerHTML = f.svg; if (cap && cap.textContent !== f.say) cap.textContent = f.say; }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  return () => cancelAnimationFrame(raf);
}

function demoHtml(id) {
  return `<div class="dm-box-wrap"><svg class="dm-svg" viewBox="0 0 ${DEMO_W} ${DEMO_H}" role="img" aria-label="動作示範動畫"></svg><p class="dm-say" aria-live="off"></p></div>`;
}

window.Demo = { ANIM, frame: demoFrame, play: playDemo, html: demoHtml, has: hasDemo };
})();

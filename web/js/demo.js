"use strict";
(() => {
// 動作示範：火柴人動畫（SVG）。每個動作是一串關鍵姿勢，中間自動補動作、循環播放。
//
// 角度一律用「絕對角度」：0 = 往下、90 = 往前（面向的方向，畫面右邊）、180 = 往上、-90 = 往後。
// T 是軀幹前傾角：0 = 直立、90 = 往前趴平、270 = 往後躺平（頭在左邊）。
// 陣列都是 [近側, 遠側]；離鏡頭近的畫深色、遠的畫淺色。

const DEMO_W = 220, DEMO_H = 150, DEMO_GY = 132;
const SEG = { torso: 34, neck: 4, head: 6.5, th: 22, sh: 22, ft: 8, ua: 15, fa: 14 };
const POSE0 = { T: 0, tw: 0, yaw: 0, roll: 0, th: [0, 0], sh: [0, 0], ft: [90, 90], ua: [6, -6], fa: [14, -2], tz: [0, 0], sz: [0, 0], uz: [0, 0], fz: [0, 0], lift: 0, dx: 0, dz: 0, dy: 0, curve: 0, len: null };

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
  A("catcow1", { anchor: "pelvis", frames: [F(quad({ curve: -7 }), 1400, 300, "吸氣，抬頭塌腰"), F(quad({ curve: 9 }), 1600, 300, "吐氣，拱背")] });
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
  A("jumpsq2", { anchor: "pelvis", frames: [F(jsD, 500, 200, "蹲到一半"), F(P({ ft: [30, 30], ua: [120, 120], fa: [130, 130], lift: 11 }), 280, 60, "往上跳"),
    F(jsD, 320, 600, "屁股往後坐著地、停一下")] });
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

// ───────────────────────────── 3D 版本：旋轉、側向的動作 ─────────────────────────────
// 這些動作從側面看不出重點，改成立體姿勢、鏡頭斜角（cam），畫面可以拖曳轉角度。
{
  // 弓步轉體伸展：手肘往下 → 胸口打開、手往天花板
  const lg = { T: 48, th: [85, -40], sh: [-8, -75], ft: [90, -60] };
  A("wgs1", { anchor: "ankle", cam: [-38, 14], frames: [
    F(P({ ...lg, ua: [8, 10], fa: [-20, 5], uz: [-10, 10] }), 900, 600, "手肘往下靠近腳踝"),
    F(P({ ...lg, T: 38, tw: -75, ua: [180, 5], uz: [25, 0], fa: [180, 5], fz: [25, 0] }), 1100, 1000, "胸口打開、手往上，眼睛看手")] });

  // 胸椎開書：側躺、膝蓋彎，上面的手像書一樣往後打開
  const ob = (uz, tw) => P({ T: 270, roll: -90, tw, th: [175, 175], sh: [95, 95], ft: [180, 180], ua: [180, 180], fa: [180, 180], uz: [uz, 0], fz: [uz, 0] });
  A("openbook1", { anchor: "pelvis", cam: [-20, 50], frames: [F(ob(0, 0), 600, 400, "側躺，膝蓋彎曲疊在一起"), F(ob(90, -25), 1000, 0, "上面的手往上打開"),
    F(ob(165, -60), 900, 1000, "打開到另一邊，眼睛跟著手"), F(ob(90, -25), 900, 0, "慢慢合起來")] });

  // 側躺：蚌殼式、側躺抬腿（roll -90：身體側躺，近側朝上）
  const sl = (o) => P({ T: 270, roll: -90, ua: [265, 95], fa: [300, 95], uz: [0, 25], ...o });
  const clamC = { th: [140, 140], sh: [50, 50], ft: [150, 150] };
  A("clam1 clam2", { anchor: "pelvis", cam: [-30, 30], props: [{ band: ["kneeN", "kneeF"], when: "clam2" }], frames: [
    F(sl({ ...clamC }), 600, 300, "膝蓋彎曲、腳跟貼著"),
    F(sl({ ...clamC, tz: [42, 0], sz: [-38, 0] }), 900, 500, "上面的膝蓋往上打開"), F(sl({ ...clamC }), 900, 300, "慢慢關回來")] });
  A("legraise1", { anchor: "pelvis", cam: [-30, 25], frames: [
    F(sl({ th: [92, 110], sh: [92, 70], ft: [180, 160] }), 600, 300, "下面的腳可以彎著"),
    F(sl({ th: [96, 110], sh: [96, 70], ft: [180, 160], tz: [40, 0], sz: [40, 0] }), 900, 400, "腳尖朝前，抬到約 45 度"),
    F(sl({ th: [92, 110], sh: [92, 70], ft: [180, 160] }), 900, 300)] });

  // 側棒式：整個人側翻（roll），鏡頭從正面看
  const spk = (roll, o = {}) => P({ roll, th: [0, 0], sh: [0, 0], ft: [90, 90], ua: [0, 5], uz: [90, 80], fa: [0, 90], fz: [90, 0], ...o });
  A("side2", { anchor: "toeF", cam: [-72, 14], frames: [F(spk(-82), 700, 300, "手肘在肩膀正下方"), F(spk(-68), 900, 1800, "髖部往上推，身體一直線")] });
  A("side1", { anchor: "kneeF", cam: [-72, 14], frames: [F(spk(-82, { sh: [-120, -120], ft: [-120, -120] }), 700, 300, "膝蓋著地"),
    F(spk(-66, { sh: [-120, -120], ft: [-120, -120] }), 900, 1800, "髖部推高，膝蓋到頭一直線")] });
  A("side3", { anchor: "toeF", cam: [-72, 14], frames: [F(spk(-68), 600, 300, "先撐穩側棒式"),
    F(spk(-68, { tz: [35, 0], sz: [35, 0] }), 800, 300, "上面的腳往上抬"), F(spk(-68), 800, 300)] });

  // 彈力帶側走：微蹲、往身體左側踏
  const bw = (n, f, dz) => P({ T: 12, th: [18, 18], sh: [-10, -10], tz: [n, f], ua: [20, 20], fa: [70, 70], dz });
  A("bandwalk2", { anchor: "pelvis", cam: [-62, 12], props: [{ band: ["kneeN", "kneeF"] }], frames: [
    F(bw(10, 10, 0), 400, 150, "微蹲"), F(bw(26, 10, 0), 450, 150, "往側邊踏一小步"), F(bw(12, 24, 8), 450, 100),
    F(bw(10, 10, 8), 400, 150, "另一腳跟上，不要靠攏"), F(bw(26, 10, 8), 450, 150), F(bw(12, 24, 16), 450, 100), F(bw(10, 10, 16), 400, 300),
    F(bw(10, 26, 16), 450, 150, "再走回來"), F(bw(24, 12, 8), 450, 100), F(bw(10, 10, 8), 400, 150), F(bw(10, 26, 8), 450, 150), F(bw(24, 12, 0), 450, 100)] });

  // 左右擺腿：遠側腳在身體前面左右擺
  const ss = (tz, th) => P({ th: [2, th], sh: [-2, th - 4], tz: [0, tz], sz: [0, tz], ua: [70, 30], fa: [80, 30], uz: [20, 0] });
  A("swings1", { anchor: "ankleN", cam: [-68, 10], frames: [F(ss(-28, 20), 550, 0, "在身體前面往內擺"), F(ss(38, 8), 650, 0, "再往外擺")] });

  // 站姿髖關節繞圈：抬膝 → 往外打開 → 往下放
  const hc = (th, sh, tz) => P({ th: [0, th], sh: [0, sh], tz: [0, tz], sz: [0, tz * 0.6], ua: [30, 70], fa: [30, 80], uz: [0, 20] });
  A("hipcircle1", { anchor: "ankle", cam: [-48, 14], frames: [F(hc(5, -10, 0), 500, 0, "抬膝"), F(hc(95, 5, 0), 600, 0),
    F(hc(88, 5, 70), 700, 0, "往外打開，像跨過柵欄"), F(hc(15, -60, 40), 700, 0, "往後放下")] });

  // 大腿內側伸展：雙腳打開，重心移到一側
  const ad = (b, dz) => P({ T: 14, th: [b, 2], sh: [-6, 2], tz: [22 - b / 5, 42], sz: [10, 42], ua: [60, 60], fa: [80, 80], dz });
  A("adductor1", { anchor: "pelvis", cam: [-64, 12], frames: [F(ad(8, 0), 700, 400, "雙腳打開約兩倍肩寬"), F(ad(50, 12), 1100, 2200, "重心移到一側彎膝，另一腳伸直")] });

  // 交叉步：往身體左側移動，遠側腳輪流從前面、後面交叉
  const cr = (th, tz, dz, tw) => P({ th: [5, th], sh: [-5, th - 10], tz: [10, tz], ua: [50, 50], uz: [60, 60], fa: [60, 60], tw, dz });
  A("carioca1", { anchor: "pelvis", cam: [-62, 12], frames: [F(cr(0, 10, 0, 0), 260, 0, "側身往左移動"), F(cr(30, -28, 6, -20), 260, 0, "後腳從前面交叉"),
    F(cr(0, 10, 12, 0), 260, 0), F(cr(-25, -28, 18, 20), 260, 0, "再從後面交叉"), F(cr(0, 10, 24, 0), 260, 0), F(cr(0, 10, 0, 0), 900, 200, "換方向再做")] });

  // 左右滑冰跳
  const sk = (side) => side > 0
    ? P({ T: 25, th: [40, -20], sh: [-25, -55], tz: [6, -30], sz: [0, -30], ua: [-30, 60], fa: [-20, 80], uz: [0, -40], dz: 22 })
    : P({ T: 25, th: [-20, 40], sh: [-55, -25], tz: [-30, 6], sz: [-30, 0], ua: [60, -30], fa: [80, -20], uz: [-40, 0], dz: -22 });
  const air = P({ T: 10, th: [10, 10], sh: [-20, -20], ft: [50, 50], lift: 12 });
  A("lathop2", { anchor: "pelvis", cam: [-62, 12], frames: [F(sk(1), 300, 700, "單腳落地停穩 1 秒"), F(air, 260, 0, "往另一邊跳"), F(sk(-1), 260, 700), F(air, 260, 0)] });

  // 90/90 髖部轉換：坐地上，雙膝倒向一邊再倒向另一邊
  const sit = { T: -8, ua: [-35, -35], fa: [-35, -35], uz: [15, 15] };
  const nR = P({ ...sit, th: [90, 90], tz: [40, 88], sh: [90, -90], sz: [-88, 0], ft: [180, -90] });
  const nUp = P({ ...sit, th: [140, 140], tz: [10, 10], sh: [30, 30], sz: [0, 0] });
  const nL = P({ ...sit, th: [90, 90], tz: [88, 40], sh: [-90, 90], sz: [0, -88], ft: [-90, 180] });
  A("ninety1", { anchor: "pelvis", cam: [-25, 48], frames: [F(nR, 900, 700, "兩腳都彎 90 度，倒向同一邊"), F(nUp, 800, 100, "膝蓋立起來"), F(nL, 800, 700, "慢慢倒到另一邊"), F(nUp, 800, 100)] });

  // 彈力帶抗旋轉推：帶子從側邊拉，身體不要被轉過去
  A("pallof2", { anchor: "ankle", cam: [-40, 14], props: [{ band: ["wristN", [8, 60, -75]] }], frames: [
    F(P({ th: [8, 8], sh: [-8, -8], tz: [8, 8], ua: [20, 20], fa: [160, 160], uz: [0, -15] }), 600, 300, "雙手握在胸前"),
    F(P({ th: [8, 8], sh: [-8, -8], tz: [8, 8], ua: [90, 90], fa: [90, 90], uz: [-12, 12] }), 900, 1800, "往前推直，身體不要被拉轉，停 2 秒")] });

  // 單腳星形觸點：前、側、後
  const st = (o) => P({ th: [14, 0], sh: [-14, 0], ua: [35, 35], uz: [40, 40], fa: [35, 35], ...o });
  A("star1", { anchor: "ankle", cam: [-45, 14], frames: [F(st({ th: [14, 40], sh: [-14, 40], ft: [90, 60] }), 700, 300, "往前點地"),
    F(st({ th: [14, 10], sh: [-14, -30] }), 500, 100), F(st({ th: [14, 5], sh: [-14, 5], tz: [0, 38], sz: [0, 38] }), 700, 300, "往側邊點地"),
    F(st({ th: [14, 10], sh: [-14, -30] }), 500, 100), F(st({ th: [14, -40], sh: [-14, -40], ft: [90, 20] }), 700, 300, "往後點地"),
    F(st({ th: [14, 10], sh: [-14, -30] }), 500, 100)] });

  // 腳踝寫字母：腳尖畫圈（用外開角表現左右）
  const al = (ft, fz) => seat({ th: [80, 90], sh: [80, 0], ft: [ft, 90], sz: [fz, 0], ua: [-10, -10], fa: [20, 20] });
  A("alphabet1", { anchor: "pelvis", cam: [-35, 14], props: [{ chair: 0 }], frames: [F(al(150, 0), 450, 100, "用大拇趾寫字母"), F(al(170, 25), 450, 100),
    F(al(200, 0), 450, 100), F(al(170, -25), 450, 100)] });
}

// ── 辦公室也能做的站姿核心 ──
{
  const wp = (o = {}) => P({ T: 40, th: [-40, -40], sh: [-40, -40], ft: [45, 45], ua: [88, 88], fa: [88, 88], ...o });
  A("wallplank1", { anchor: "pelvis", props: [{ wall: 52 }], cam: [-30, 10], frames: [F(wp(), 600, 1600, "身體斜成一直線"), F(wp({ T: 39 }), 600, 1600, "肚子收緊")] });
  A("wallplank2", { anchor: "pelvis", props: [{ wall: 52 }], cam: [-30, 10], frames: [F(wp(), 500, 300), F(wp({ th: [-62, -40], sh: [-62, -40] }), 700, 1400, "一腳往後抬 2 秒"),
    F(wp(), 500, 300), F(wp({ th: [-40, -62], sh: [-40, -62] }), 700, 1400)] });
  const sk = (up) => seat({ T: -18, th: up ? [125, 125] : [90, 90], sh: up ? [20, 20] : [0, 0], ua: [-40, -40], fa: [-5, -5] });
  A("seatknee1", { anchor: "pelvis", cam: [-30, 10], props: [{ chair: 0 }], frames: [F(sk(false), 500, 200, "坐椅子前半、上身微後靠"), F(sk(true), 700, 300, "吐氣，雙膝往胸口抬")] });
  const ct = (n) => P({ th: n ? [90, 0] : [0, 90], sh: n ? [0, 0] : [0, 0], tw: n ? -25 : 25, ua: n ? [10, 60] : [60, 10], fa: n ? [10, 20] : [20, 10],
    uz: n ? [10, -35] : [-35, 10] });
  A("crosstouch1", { anchor: "ankleF", cam: [-45, 10], frames: [F(stand({ ua: [150, 150], fa: [150, 150] }), 400, 100, "雙手舉起"), F(ct(true), 600, 300, "抬膝，對側手肘碰膝蓋"),
    F(stand({ ua: [150, 150], fa: [150, 150] }), 500, 100), F(ct(false), 600, 300)] });
}

// ───────────────────────────── 繪圖（3D） ─────────────────────────────
// 身體座標：x = 往前（面向）、y = 往上、z = 身體左側（靠近鏡頭的「近側」）。
// 四肢角度：th/sh/ft/ua/fa 是前後方向的角度（0 下、90 前、180 上）；tz/sz/uz/fz 是往身體外側打開的角度。
// tw：上半身扭轉（繞軀幹軸）；yaw：整個人轉向；roll：整個人繞前後軸側翻（側躺、側棒式）。dz：往身體左側移動。
// 鏡頭 cam = [水平角, 俯角]，可以拖曳改變。

const rad = (d) => (d * Math.PI) / 180;
const lerpAng = (a, b, k) => { const d = ((b - a + 540) % 360) - 180; return a + d * k; };
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
const v3 = { add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s] };
const ANG = ["T", "tw", "yaw", "roll", "crank"];
const NUM = ["lift", "dx", "dz", "dy", "curve"];
const LIMB = ["th", "sh", "ft", "ua", "fa", "tz", "sz", "uz", "fz"];

function mixPose(a, b, k) {
  const out = { len: k < 0.5 ? a.len : b.len };
  for (const key of ANG) out[key] = lerpAng(a[key] || 0, b[key] || 0, k);
  for (const key of NUM) out[key] = lerp(a[key] || 0, b[key] || 0, k);
  for (const key of LIMB) out[key] = [0, 1].map((i) => lerpAng((a[key] || [0, 0])[i], (b[key] || [0, 0])[i], k));
  if (a.len || b.len) {
    const la = a.len || {}, lb = b.len || {};
    out.len = {};
    for (const key of new Set([...Object.keys(la), ...Object.keys(lb)])) out.len[key] = [0, 1].map((i) => lerp((la[key] || [1, 1])[i], (lb[key] || [1, 1])[i], k));
  }
  return out;
}

// 前後角 th、外開角 phi、左右 s（近側 +1、遠側 -1）→ 方向向量
const dirOf = (th, phi, s) => {
  const t = rad(th), f = rad(phi || 0);
  return [Math.sin(t) * Math.cos(f), -Math.cos(t) * Math.cos(f), s * Math.sin(f)];
};
// 繞任意軸旋轉（Rodrigues）
function rotAxis(v, axis, deg) {
  const a = rad(deg), c = Math.cos(a), s = Math.sin(a);
  const [x, y, z] = axis, d = x * v[0] + y * v[1] + z * v[2];
  const cr = [y * v[2] - z * v[1], z * v[0] - x * v[2], x * v[1] - y * v[0]];
  return [v[0] * c + cr[0] * s + x * d * (1 - c), v[1] * c + cr[1] * s + y * d * (1 - c), v[2] * c + cr[2] * s + z * d * (1 - c)];
}
const rotX = (v, deg) => { const a = rad(deg), c = Math.cos(a), s = Math.sin(a); return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c]; };
const rotY = (v, deg) => { const a = rad(deg), c = Math.cos(a), s = Math.sin(a); return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]; };

// 兩節 IK（腳踏車）：在前後平面上算大腿、小腿角度（膝蓋朝前）
function legIK(hip, target, l1, l2) {
  const dx = target[0] - hip[0], dy = -(target[1] - hip[1]);
  const d = Math.min(Math.hypot(dx, dy), l1 + l2 - 0.01);
  const base = (Math.atan2(dx, dy) * 180) / Math.PI;
  const a = (Math.acos((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)) * 180) / Math.PI;
  const th = base + a;
  const kn = [hip[0] + Math.sin(rad(th)) * l1, hip[1] - Math.cos(rad(th)) * l1];
  const sh = (Math.atan2(target[0] - kn[0], -(target[1] - kn[1])) * 180) / Math.PI;
  return [th, sh];
}

// 身體座標的關節（還沒轉向、還沒放到地上）
function bodyJoints(p, spec) {
  const L = (k, i) => SEG[k] * (p.len && p.len[k] ? p.len[k][i] : 1);
  const t = [Math.sin(rad(p.T)), Math.cos(rad(p.T)), 0];                  // 軀幹方向（骨盆 → 頸）
  const n = [-Math.cos(rad(p.T)), Math.sin(rad(p.T)), 0];                 // 背的那一面
  const tw = (v) => (p.tw ? rotAxis(v, t, p.tw) : v);
  const J = { pelvis: [0, 0, 0] };
  J.neck = v3.mul(t, SEG.torso);
  J.head = v3.mul(t, SEG.torso + SEG.neck + SEG.head);
  J.torsoCtl = v3.add(v3.mul(t, SEG.torso / 2), v3.mul(n, p.curve * 2.2));
  for (const [i, s] of [[0, "N"], [1, "F"]]) {
    const sg = i === 0 ? 1 : -1;
    const hip = [0, 0, 6 * sg];
    let th = p.th[i], sh = p.sh[i];
    if (spec.ik && p.crank != null) {
      const c = spec.ik.crank, r = spec.ik.r, ang = rad(p.crank + i * 180);
      [th, sh] = legIK([0, 0], [c[0] + Math.cos(ang) * r, -(c[1] + Math.sin(ang) * r)], L("th", i), L("sh", i));
    }
    J["hip" + s] = hip;
    J["knee" + s] = v3.add(hip, v3.mul(dirOf(th, p.tz[i], sg), L("th", i)));
    J["ankle" + s] = v3.add(J["knee" + s], v3.mul(dirOf(sh, p.sz[i], sg), L("sh", i)));
    J["toe" + s] = v3.add(J["ankle" + s], v3.mul(dirOf(p.ft[i], p.sz[i], sg), L("ft", i)));
    const sho = v3.add(J.neck, tw([0, 0, 9 * sg]));
    J["shoulder" + s] = sho;
    J["elbow" + s] = v3.add(sho, v3.mul(tw(dirOf(p.ua[i], p.uz[i], sg)), L("ua", i)));
    J["wrist" + s] = v3.add(J["elbow" + s], v3.mul(tw(dirOf(p.fa[i], p.fz[i], sg)), L("fa", i)));
  }
  for (const k of Object.keys(J)) {                                        // 整個人側翻、轉向
    let v = J[k];
    if (p.roll) v = rotX(v, p.roll);
    if (p.yaw) v = rotY(v, p.yaw);
    J[k] = v;
  }
  return J;
}

const ANCHOR_ALIAS = { ankle: "ankleN", toe: "toeN", knee: "kneeN", wrist: "wristN" };

// 放到世界座標：最低點踩地（或指定錨點），錨點的水平位置固定在原點
function place(p, spec, ref) {
  const J = bodyJoints(p, spec);
  let shiftY;
  if (spec.fixed) shiftY = (spec.py ?? 60) - J.pelvis[1];
  else if (spec.ground === "toe") shiftY = 3 - J.toeN[1];
  else {
    let low = Infinity;
    for (const [k, v] of Object.entries(J)) if (k !== "torsoCtl") low = Math.min(low, v[1] - (k === "head" ? SEG.head : 0));
    shiftY = 3 - low;
  }
  shiftY += p.lift || 0;
  const aKey = ANCHOR_ALIAS[spec.anchor] || spec.anchor || "ankleN";
  const sx = ref ? ref.sx : -J[aKey][0], sz = ref ? ref.sz : -J[aKey][2];
  const out = {};
  for (const [k, v] of Object.entries(J)) out[k] = [v[0] + sx + (p.dx || 0), v[1] + shiftY + (p.dy || 0), v[2] + sz + (p.dz || 0)];
  out._ref = { sx, sz };
  return out;
}

// 鏡頭：先水平轉 yaw，再往下俯 pitch；正交投影
function camera(cam) {
  const [yaw, pitch] = cam;
  const cy = Math.cos(rad(yaw)), sy = Math.sin(rad(yaw)), cp = Math.cos(rad(pitch)), sp = Math.sin(rad(pitch));
  return (v) => {
    const x1 = v[0] * cy + v[2] * sy, z1 = -v[0] * sy + v[2] * cy;
    const y2 = v[1] * cp - z1 * sp, z2 = v[1] * sp + z1 * cp;
    return [DEMO_W / 2 + x1, DEMO_GY - 8 - y2, z2];
  };
}

const f1 = (n) => n.toFixed(1);
const P2 = (p) => `${f1(p[0])},${f1(p[1])}`;
const ln = (a, b, cls) => `<line class="${cls}" x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}"/>`;
const poly = (pts, cls) => `<polygon class="${cls}" points="${pts.map(P2).join(" ")}"/>`;

// 長方體：畫看得到的面（依深度排序）
function cuboid(pr, x0, x1, y0, y1, z0, z1, cls) {
  const c = (x, y, z) => pr([x, y, z]);
  const faces = [
    [c(x0, y1, z0), c(x1, y1, z0), c(x1, y1, z1), c(x0, y1, z1)],   // 上
    [c(x0, y0, z1), c(x1, y0, z1), c(x1, y1, z1), c(x0, y1, z1)],   // 靠鏡頭
    [c(x0, y0, z0), c(x1, y0, z0), c(x1, y1, z0), c(x0, y1, z0)],
    [c(x1, y0, z0), c(x1, y0, z1), c(x1, y1, z1), c(x1, y1, z0)],
    [c(x0, y0, z0), c(x0, y0, z1), c(x0, y1, z1), c(x0, y1, z0)],
  ];
  return faces.map((f) => ({ f, d: f.reduce((s, q) => s + q[2], 0) / 4 })).sort((a, b) => a.d - b.d).map(({ f }) => poly(f, cls)).join("");
}

function propsSvg(spec, W, pr, id, back) {
  let s = "";
  for (const prp of spec.props || []) {
    if (prp.when && prp.when !== id) continue;
    if (back && prp.wall != null) {
      const x = prp.wall;
      s += poly([pr([x, 0, -26]), pr([x, 0, 26]), pr([x, 104, 26]), pr([x, 104, -26])], "dm-wall");
    }
    if (back && prp.box) {
      const [x0, w, h] = prp.box;
      s += cuboid(pr, x0, x0 + w, 0, h, -14, 14, prp.pad ? "dm-pad" : "dm-box");
    }
    if (back && prp.chair != null) {
      const c = W.pelvis, x0 = c[0] - 12 + prp.chair, top = c[1] - 4;
      s += cuboid(pr, x0, x0 + 24, top - 3, top, -11, 11, "dm-box");
      for (const [x, z] of [[x0 + 2, -9], [x0 + 22, -9], [x0 + 2, 9], [x0 + 22, 9]]) s += ln(pr([x, 0, z]), pr([x, top - 3, z]), "dm-leg");
      s += cuboid(pr, x0 - 2, x0, top, top + 30, -11, 11, "dm-box");
    }
    if (back && prp.bike) {
      const c = W.pelvis, q = (dx, dy) => pr([c[0] + dx, c[1] + dy, 0]);
      const wheel = (cx) => { let d = ""; for (let a = 0; a <= 360; a += 30) d += `${a ? "L" : "M"}${P2(q(cx + Math.cos(rad(a)) * 15, -40 + Math.sin(rad(a)) * 15))} `; return `<path class="dm-wheel" d="${d}"/>`; };
      s += wheel(-26) + wheel(46) + ln(q(-26, -40), q(14, -34), "dm-frame") + ln(q(14, -34), q(1, -4), "dm-frame") + ln(q(1, -4), q(36, -6), "dm-frame") +
        ln(q(36, -6), q(46, -40), "dm-frame") + ln(q(14, -34), q(36, -6), "dm-frame") + ln(q(36, -6), q(40, 8), "dm-frame") + ln(q(-6, -3), q(6, -3), "dm-frame");
    }
    if (back && prp.water != null) {
      const y = W.pelvis[1] - prp.water;
      s += poly([pr([-110, y, -40]), pr([110, y, -40]), pr([110, y, 40]), pr([-110, y, 40])], "dm-water");
    }
    if (!back && prp.band) {
      const end = (e) => (typeof e === "string" ? pr(W[e]) : pr(e));
      s += ln(end(prp.band[0]), end(prp.band[1]), "dm-band");
    }
    if (!back && prp.db) {
      const h = pr(prp.db === "F" ? W.wristF : W.wristN);
      s += `<rect class="dm-db" x="${f1(h[0] - 7)}" y="${f1(h[1] - 2.5)}" width="14" height="5" rx="2"/>`;
    }
  }
  return s;
}

function figureSvg(W, pr) {
  const S = {};
  for (const [k, v] of Object.entries(W)) if (k[0] !== "_") S[k] = pr(v);
  const pd = S.pelvis[2];
  const segs = [];
  const seg = (a, b, w) => segs.push({ d: (S[a][2] + S[b][2]) / 2, svg: (cls) => ln(S[a], S[b], cls), w });
  for (const s of ["N", "F"]) {
    seg("hip" + s, "knee" + s, 1); seg("knee" + s, "ankle" + s, 1); seg("ankle" + s, "toe" + s, 1);
    seg("shoulder" + s, "elbow" + s, 1); seg("elbow" + s, "wrist" + s, 1);
    segs.push({ d: S["hip" + s][2], svg: () => ln(S.pelvis, S["hip" + s], "dm-torso") });
    segs.push({ d: S["shoulder" + s][2], svg: () => ln(S.neck, S["shoulder" + s], "dm-torso") });
  }
  segs.push({ d: (S.pelvis[2] + S.neck[2]) / 2, svg: () => `<path class="dm-torso" d="M${P2(S.pelvis)} Q${P2(S.torsoCtl)} ${P2(S.neck)}"/>` });
  segs.push({ d: S.head[2] + 0.01, svg: () => `<circle class="dm-head" cx="${f1(S.head[0])}" cy="${f1(S.head[1])}" r="${SEG.head}"/>` });
  segs.sort((a, b) => a.d - b.d);
  return segs.map((g) => g.svg(g.w ? (g.d < pd - 1.5 ? "dm-far" : "dm-near") : "")).join("");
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

const DEFAULT_CAM = [-14, 8];
const camOf = (id) => (ANIM[id] && ANIM[id].cam) || DEFAULT_CAM;
const cycleMs = (id) => { const s = ANIM[id]; return !s ? 2500 : s.foot ? 3600 : s.frames.reduce((a, f) => a + f.t + f.hold, 0); };

// 一個時間點的畫面。cam 不給就用動作預設的角度。
// 某個時間點的骨架（世界座標）。3D 人形和火柴人共用。
// ── 讓動作自然一點（所有動作共用，不用一個一個改）──
// 1. 先後順序：軀幹先動、腿跟著、手最後到（真人不會全身同時起動同時停）
const TORSO_KEYS = new Set(["T", "tw", "curve"]), ARM_KEYS = new Set(["ua", "fa", "uz", "fz"]);
const clamp01 = (x) => Math.max(0, Math.min(1, x));
function mixStaggered(a, b, u) {
  const kT = ease(clamp01(u / 0.85)), kL = ease(u), kA = ease(clamp01((u - 0.15) / 0.85));
  const p = mixPose(a, b, kL);
  if (u >= 1) return p;
  const pt = mixPose(a, b, kT), pa = mixPose(a, b, kA);
  for (const key of TORSO_KEYS) if (key in pt) p[key] = pt[key];
  for (const key of ARM_KEYS) p[key] = pa[key];
  return p;
}
// 站著做的動作才加（躺、趴、坐、扶牆、騎車、游泳都不動它）
const isUpright = (spec, p) => spec.anchor === "ankle" && !spec.fixed && !spec.upright && Math.abs(((p.T + 180) % 360) - 180) < 35 &&
  !(spec.props || []).some((pr) => pr.wall != null || pr.chair != null || pr.bike || pr.water);
const legH = (th, sh) => SEG.th * Math.cos(rad(th)) + SEG.sh * Math.cos(rad(sh));
function naturalize(p, spec, ms) {
  if (!isUpright(spec, p)) return p;
  const q = { ...p, ua: [...p.ua], fa: [...p.fa], uz: [...p.uz] };
  // 2. 往下蹲時身體自然前傾（動作本身沒寫前傾才加）
  const drop = clamp01((SEG.th + SEG.sh - Math.max(legH(p.th[0], p.sh[0]), legH(p.th[1], p.sh[1]))) / (SEG.th + SEG.sh));
  if (Math.abs(p.T) < 8) q.T = p.T + 24 * drop;
  // 3. 手自然垂著的時候：稍微離開身體、手肘微彎，兩腳前後分開時跟著反向擺
  const hanging = [0, 1].every((i) => Math.abs(p.ua[i]) < 18 && Math.abs(p.fa[i] - p.ua[i]) < 30 && Math.abs(p.uz[i]) < 8);
  if (hanging) {
    const swing = Math.max(-22, Math.min(22, (p.th[0] - p.th[1]) * 0.22));
    q.ua = [p.ua[0] - swing, p.ua[1] + swing];
    q.fa = [q.ua[0] + 14 + 10 * drop, q.ua[1] + 14 + 10 * drop];
    q.uz = [p.uz[0] + 7, p.uz[1] + 7];
  }
  // 4. 呼吸：很小的起伏，停住的時候也不會像靜止畫面
  q.T += 0.9 * Math.sin((ms / 3200) * Math.PI * 2);
  return q;
}

function demoPose(id, ms) {
  const spec = ANIM[id];
  if (!spec || spec.foot) return null;
  const total = cycleMs(id), loop = Math.floor(ms / total);
  const fr = spec.frames;
  let t = ms % total, i = 0;
  while (t > fr[i].t + fr[i].hold) { t -= fr[i].t + fr[i].hold; i++; }
  const prev = fr[(i - 1 + fr.length) % fr.length].p, cur = fr[i].p;
  const u = t >= fr[i].t ? 1 : t / fr[i].t;
  const p = naturalize(mixStaggered(prev, cur, u), spec, ms);
  const base = place(mixPose(fr[0].p, fr[0].p, 0), spec);
  return { spec, W: place(p, spec, base._ref), base, say: demoCaption(spec, i), loop };
}

function demoFrame(id, ms, cam) {
  const spec = ANIM[id];
  if (!spec) return null;
  if (spec.foot) {
    const k = (ms % 3600) / 3600, loop = Math.floor(ms / 3600);
    const say = spec.foot === "arch" ? (k < 0.5 ? "足弓往上拱、腳掌變短" : "腳趾不要抓地，停 5 秒") : (k < 0.5 ? "只抬大拇趾" : "換其他四趾抬起");
    return { svg: `<line class="dm-ground" x1="10" y1="${DEMO_GY}" x2="${DEMO_W - 10}" y2="${DEMO_GY}"/>` + footSvg(spec.foot, k), say, loop };
  }
  const { W, say, loop } = demoPose(id, ms);
  const pr = camera(cam || camOf(id));
  let floor = "";
  if (!spec.fixed && spec.floor !== false) {
    floor = poly([pr([-95, 0, -48]), pr([95, 0, -48]), pr([95, 0, 48]), pr([-95, 0, 48])], "dm-floor");
    const g = pr([W.pelvis[0], 0, W.pelvis[2]]);
    floor += `<ellipse class="dm-shadow" cx="${f1(g[0])}" cy="${f1(g[1])}" rx="24" ry="${f1(3 + 20 * Math.abs(Math.sin(rad((cam || camOf(id))[1]))))}"/>`;
  }
  return { svg: floor + propsSvg(spec, W, pr, id, true) + figureSvg(W, pr) + propsSvg(spec, W, pr, id, false), say, loop };
}

const hasDemo = (id) => !!ANIM[id];

// 在 el 裡播放。onLoop(n)：每跑完一輪呼叫一次（陪練數數用）。拖曳畫面可以轉視角。el 從頁面移除後自動停。
function playDemo(el, id, { onLoop } = {}) {
  const svg = el.querySelector("svg"), cap = el.querySelector(".dm-say");
  if (!ANIM[id]) {
    // 找不到這個動作的動畫（多半是手機還留著舊版的動畫檔）：不讓頁面壞掉，照固定節奏數
    if (cap) cap.textContent = "動畫還沒更新，重新整理就會出現";
    let n = 0;
    const iv = setInterval(() => { if (!el.isConnected) return clearInterval(iv); n += 1; onLoop?.(n); }, 2500);
    return { stop: () => clearInterval(iv), restart: () => { n = 0; }, resetCam: () => {} };
  }
  let t0 = performance.now(), lastLoop = 0, cam = [...camOf(id)], drag = null, raf, fig = null, stopped = false;
  const target = el;                                     // 拖曳整個畫面都可以轉
  if (!ANIM[id].foot) {
    target.style.touchAction = "none";
    target.onpointerdown = (e) => { drag = { x: e.clientX, y: e.clientY, cam: [...cam] }; target.setPointerCapture?.(e.pointerId); };
    target.onpointermove = (e) => {
      if (!drag) return;
      cam = [drag.cam[0] - (e.clientX - drag.x) * 0.6, Math.max(-5, Math.min(70, drag.cam[1] + (e.clientY - drag.y) * 0.4))];
    };
    target.onpointerup = target.onpointercancel = () => (drag = null);
    // 有 WebGL 就換成立體人形（載入失敗就繼續用火柴人）
    window.Demo3D?.create(el, id).then((f) => { if (stopped || !el.isConnected) return f && f.dispose(); if (f) { fig = f; svg.style.display = "none"; } });
  }
  const stop = () => { stopped = true; cancelAnimationFrame(raf); if (fig) { fig.dispose(); fig = null; } };
  const loop = (now) => {
    if (!el.isConnected) return stop();
    const ms = now - t0;
    let f;
    if (fig) {
      const ps = demoPose(id, ms);
      fig.render(ps.W, cam);
      f = { say: ps.say, loop: ps.loop };
    } else {
      f = demoFrame(id, ms, cam);
      if (f) svg.innerHTML = f.svg;
    }
    if (f) {
      if (cap && cap.textContent !== f.say) cap.textContent = f.say;
      if (f.loop > lastLoop) { lastLoop = f.loop; onLoop?.(f.loop); }
    }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  return { stop, restart: () => { t0 = performance.now(); lastLoop = 0; }, resetCam: () => (cam = [...camOf(id)]) };
}

function demoHtml() {
  return `<div class="dm-box-wrap"><svg class="dm-svg" viewBox="0 0 ${DEMO_W} ${DEMO_H}" role="img" aria-label="動作示範動畫，可以拖曳轉換角度"></svg><p class="dm-say" aria-live="off"></p></div>`;
}

// 一輪動畫裡左右各做一次的動作（數數時一輪算一下，不用換邊）
const ALT = new Set("wallplank2 crosstouch1 deadbug1 deadbug2 deadbug3 plank2 plank3 birddog1 march1 hollow1 amarch1 askip2 bskip3 wallmarch1 wallmarch2 ankling1 butt1 highknee2 armswing1 strides3 carioca1 lathop2 splitjump3 bandwalk2 swingf1 swings1 cardio_walk cardio_bike cardio_swim".split(" "));
window.Demo = { ANIM, alt: (id) => ALT.has(id), frame: demoFrame, pose: demoPose, camOf, play: playDemo, html: demoHtml, has: hasDemo, cycleMs, is3D: (id) => !!(ANIM[id] && ANIM[id].cam) };
})();

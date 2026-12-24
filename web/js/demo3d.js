"use strict";
// 動作示範的立體人形（Three.js）。骨架沿用 demo.js 算好的關節位置，這裡只負責「長出身體」。
// 有寫實人體模型（/models/xbot.glb，部署時由 update.ps1 下載，不放進 GitHub）就用它：
//   灰色人體、橘色上衣、黑短褲，骨頭跟著我們的骨架轉。
// 沒有模型就用自己畫的人偶：圓柱四肢、橢圓軀幹，會動的部位標金色。
// 沒有 WebGL 或載入失敗時，demo.js 繼續畫火柴人。
(() => {
  let loading = null;
  const loadThree = () => {
    if (!loading) {
      loading = Promise.all([
        import("/vendor/three.module.js"), import("/vendor/GLTFLoader.js"),
        import("/vendor/SkeletonUtils.js"), import("/vendor/RoomEnvironment.js"),
      ]).then(([THREE, G, SU, RE]) => ({ THREE, GLTFLoader: G.GLTFLoader, SkeletonUtils: SU, RoomEnvironment: RE.RoomEnvironment }))
        .catch((e) => { loading = null; throw e; });
    }
    return loading;
  };
  const MODEL_URL = "/models/xbot.glb";
  let humanLoading = null;
  const loadHuman = (lib) => {
    if (!humanLoading) {
      humanLoading = new lib.GLTFLoader().loadAsync(MODEL_URL).then((g) => paintHuman(lib.THREE, g.scene)).catch(() => null);
    }
    return humanLoading;
  };
  // 依綁定姿勢（T-pose，單位公尺）的位置上色：鞋子、短褲、上衣，其餘是灰色皮膚
  function paintHuman(THREE, root) {
    root.updateMatrixWorld(true);
    const SKIN = new THREE.Color(0x7a7c82), SHIRT = new THREE.Color(0xf26a1b), SHORTS = new THREE.Color(0x1d1f24),
      SHOE = new THREE.Color(0x2a2c31), SOLE = new THREE.Color(0xe9e9ea);
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0, envMapIntensity: 0.45 });
    root.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      const g = o.geometry, pos = g.attributes.position, joints = o.name.includes("Joints");
      const col = new Float32Array(pos.count * 3), p = new THREE.Vector3(), c = new THREE.Color();
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i); o.boneTransform(i, p); p.applyMatrix4(o.matrixWorld);
        const ax = Math.abs(p.x);
        if (p.y < 0.03) c.copy(SOLE);
        else if (p.y < 0.13) c.copy(SHOE);
        else if (p.y > 0.6 && p.y <= 1.0 && ax < 0.25) c.copy(SHORTS);
        else if (p.y > 1.0 && p.y < 1.49 && ax < 0.29 && !(ax < 0.07 && p.y > 1.45)) c.copy(SHIRT);
        else c.copy(SKIN).multiplyScalar(joints ? 0.82 : 1);
        c.convertSRGBToLinear();
        col.set([c.r, c.g, c.b], i * 3);
      }
      g.setAttribute("color", new THREE.BufferAttribute(col, 3));
      o.material = material;
    });
    return root;
  }
  const webglOK = () => {
    try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; }
  };

  const COL = { skin: 0xf1d3bd, shirt: 0x4b44c2, shorts: 0x1b1e3c, shoe: 0x2b2f55, hi: 0xf5b921, floor: 0xe3e5f6,
    wall: 0xcdd0e6, box: 0xcdd0e6, pad: 0xf5b921, band: 0xcf3b31, metal: 0x6b6f99, water: 0x1b66c9 };
  // 每一節：[起點, 終點, 半徑, 顏色]
  const LIMBS = [];
  for (const s of ["N", "F"]) {
    LIMBS.push([`hip${s}`, `knee${s}`, 4.3, "shorts"], [`knee${s}`, `ankle${s}`, 3.3, "skin"],
      [`shoulder${s}`, `elbow${s}`, 2.9, "shirt"], [`elbow${s}`, `wrist${s}`, 2.4, "skin"]);
  }
  const JOINTS = [];
  for (const s of ["N", "F"]) JOINTS.push([`hip${s}`, 4.5, "shorts"], [`knee${s}`, 3.6, "skin"], [`ankle${s}`, 2.9, "skin"],
    [`shoulder${s}`, 3.4, "shirt"], [`elbow${s}`, 2.7, "skin"], [`wrist${s}`, 2.6, "skin"]);

  // 掃過整個動作：每一節動多少（決定要不要標金色）、整個動作佔多大（決定鏡頭距離）
  function survey(id) {
    const total = Demo.cycleMs(id), N = 36;
    const min = {}, max = {};
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    let W0 = null;
    for (let k = 0; k < N; k++) {
      const W = Demo.pose(id, (total * k) / N).W;
      W0 = W0 || W;
      for (const [name, v] of Object.entries(W)) {
        if (name[0] === "_" || name === "torsoCtl") continue;
        min[name] = min[name] || [Infinity, Infinity, Infinity]; max[name] = max[name] || [-Infinity, -Infinity, -Infinity];
        for (let i = 0; i < 3; i++) {
          min[name][i] = Math.min(min[name][i], v[i]); max[name][i] = Math.max(max[name][i], v[i]);
          lo[i] = Math.min(lo[i], v[i]); hi[i] = Math.max(hi[i], v[i]);
        }
      }
    }
    const range = (j) => Math.hypot(max[j][0] - min[j][0], max[j][1] - min[j][1], max[j][2] - min[j][2]);
    return { range, lo, hi, W0 };
  }

  function create(el, id) {
    if (!webglOK() || !window.Demo || Demo.ANIM[id]?.foot) return Promise.resolve(null);
    return loadThree().then((lib) => loadHuman(lib).then((tpl) => build(lib, el, id, tpl))).catch(() => null);
  }

  function build(lib, el, id, tpl) {
    const THREE = lib.THREE;
    const spec = Demo.ANIM[id];
    const svg = el.querySelector("svg");
    const box = svg.getBoundingClientRect();
    const w = Math.max(200, Math.round(box.width || el.clientWidth || 320)), h = Math.round((w * 15) / 22);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if (tpl) {
      renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.9;
    }
    const canvas = renderer.domElement;
    canvas.className = "dm-canvas";
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "動作示範：立體人形，可以拖曳轉換角度");
    svg.parentNode.insertBefore(canvas, svg);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, w / h, 1, 2000);
    let pmrem = null;
    if (tpl) {
      pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new lib.RoomEnvironment(), 0.04).texture;
    }
    scene.add(new THREE.HemisphereLight(0xffffff, tpl ? 0xdddddd : 0xb9bde0, tpl ? 0.35 : 0.75));
    const sun = new THREE.DirectionalLight(0xffffff, tpl ? 1.1 : 0.75);
    sun.position.set(60, 160, 90);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    if (tpl) { sun.shadow.radius = 5; sun.shadow.bias = -0.0005; }
    Object.assign(sun.shadow.camera, { left: -130, right: 130, top: 130, bottom: -130, near: 10, far: 500 });
    scene.add(sun, sun.target);

    const mats = {};
    const mat = (key) => (mats[key] = mats[key] || new THREE.MeshStandardMaterial({ color: tpl ? new THREE.Color(COL[key]).convertSRGBToLinear() : COL[key], roughness: 0.75, metalness: 0 }));
    const hiMat = new THREE.MeshStandardMaterial({ color: COL.hi, roughness: 0.6, metalness: 0, emissive: 0x6a4a00, emissiveIntensity: 0.25 });
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 16);
    const sph = new THREE.SphereGeometry(1, 20, 14);
    const UP = new THREE.Vector3(0, 1, 0);
    const tmp = new THREE.Vector3();
    const basis = new THREE.Matrix4();
    const v = (a) => new THREE.Vector3(a[0], a[1], a[2]);
    const shadowed = (m) => { m.castShadow = true; return m; };
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
    const right = new THREE.Vector3(), up = new THREE.Vector3(), fwd = new THREE.Vector3();

    const sv = survey(id);
    // 只把動最多的部位標金色：動作幅度要夠大，而且是這個動作裡最明顯的那幾節
    const segRange = (a, b) => Math.max(sv.range(a), sv.range(b));
    const top = Math.max(...LIMBS.map(([a, b]) => segRange(a, b)));
    const moving = (a, b) => top > 14 && segRange(a, b) >= top * 0.7;

    const body = tpl ? humanBody(THREE, lib.SkeletonUtils.clone(tpl), scene) : mannequinBody();

    // ── 地板、道具 ──
    const flat = !spec.fixed && spec.floor !== false;
    if (flat) {
      const g = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), tpl ? new THREE.ShadowMaterial({ opacity: 0.16 })
        : new THREE.MeshStandardMaterial({ color: COL.floor, roughness: 1 }));
      g.rotation.x = -Math.PI / 2;
      g.receiveShadow = true;
      scene.add(g);
    }
    const W0 = sv.W0;
    const solid = (geo, key, x, y, z) => { const m = new THREE.Mesh(geo, mat(key)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
    const dyn = [];                                       // 每格要更新的道具（彈力帶、啞鈴）
    for (const pr of spec.props || []) {
      if (pr.when && pr.when !== id) continue;
      if (pr.wall != null) solid(new THREE.BoxGeometry(3, 104, 56), "wall", pr.wall + 1.5, 52, 0);
      if (pr.box) { const [x0, bw, bh] = pr.box; solid(new THREE.BoxGeometry(bw, bh, 30), pr.pad ? "pad" : "box", x0 + bw / 2, bh / 2, 0); }
      if (pr.chair != null) {
        const c = W0.pelvis, x0 = c[0] + pr.chair, top = c[1] - 4;
        solid(new THREE.BoxGeometry(24, 3, 24), "box", x0, top - 1.5, c[2]);
        for (const [dx, dz] of [[-10, -10], [10, -10], [-10, 10], [10, 10]]) solid(new THREE.CylinderGeometry(1, 1, top - 3, 8), "metal", x0 + dx, (top - 3) / 2, c[2] + dz);
        solid(new THREE.BoxGeometry(3, 30, 24), "box", x0 - 12, top + 15, c[2]);
      }
      if (pr.bike) {
        const c = W0.pelvis;
        for (const dx of [-26, 46]) {
          const wheel = new THREE.Mesh(new THREE.TorusGeometry(15, 1.3, 8, 32), mat("metal"));
          wheel.position.set(c[0] + dx, c[1] - 40, 0); wheel.castShadow = true; scene.add(wheel);
        }
        const tube = (a, b) => {
          const A = v([c[0] + a[0], c[1] + a[1], 0]), B = v([c[0] + b[0], c[1] + b[1], 0]);
          const m = new THREE.Mesh(cyl, mat("metal")); place(m, A, B, 1.2); scene.add(m);
        };
        tube([-26, -40], [14, -34]); tube([14, -34], [1, -4]); tube([1, -4], [36, -6]); tube([36, -6], [46, -40]); tube([14, -34], [36, -6]); tube([36, -6], [40, 8]);
        const g = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ color: COL.floor, roughness: 1 }));
        g.rotation.x = -Math.PI / 2; g.position.y = c[1] - 55; g.receiveShadow = true; scene.add(g);
      }
      if (pr.water != null) {
        const y = W0.pelvis[1] - pr.water;
        const wm = new THREE.Mesh(new THREE.PlaneGeometry(400, 200), new THREE.MeshStandardMaterial({ color: COL.water, transparent: true, opacity: 0.18, roughness: 0.3 }));
        wm.rotation.x = -Math.PI / 2; wm.position.y = y; scene.add(wm);
      }
      if (pr.band) {
        const m = new THREE.Mesh(cyl, mat("band")); scene.add(m);
        dyn.push((W) => {
          const end = (e) => (typeof e === "string" ? v(W[e]) : v(e));
          place(m, end(pr.band[0]), end(pr.band[1]), 0.8);
        });
      }
      if (pr.db) {
        const g = new THREE.Group();
        const bar = new THREE.Mesh(cyl, mat("metal")); bar.scale.set(0.8, 10, 0.8); bar.rotation.x = Math.PI / 2; g.add(bar);
        for (const z of [-5, 5]) { const b = new THREE.Mesh(sph, mat("shorts")); b.scale.setScalar(2.6); b.position.z = z; g.add(b); }
        g.traverse((o) => (o.castShadow = true));
        scene.add(g);
        dyn.push((W) => { const h = W[pr.db === "F" ? "wristF" : "wristN"]; g.position.set(h[0], h[1], h[2]); });
      }
    }

    // 把圓柱放在 A→B 之間
    function place(m, A, B, r) {
      tmp.subVectors(B, A);
      const len = Math.max(0.01, tmp.length());
      m.position.copy(A).addScaledVector(tmp, 0.5);
      m.quaternion.setFromUnitVectors(UP, tmp.normalize());
      m.scale.set(r, len, r);
    }
    // 橢圓體：中心 c、三個軸（右、上、前）與半徑
    function ellipsoid(m, c, right, up, fwd, rx, ry, rz) {
      basis.makeBasis(right, up, fwd);
      m.quaternion.setFromRotationMatrix(basis);
      m.position.copy(c);
      m.scale.set(rx, ry, rz);
    }

    // ── 自己畫的人偶 ──
    function mannequinBody() {
      const limbs = LIMBS.map(([a, b, r, c]) => {
        const m = shadowed(new THREE.Mesh(cyl, moving(a, b) ? hiMat : mat(c)));
        scene.add(m);
        return { a, b, r, m };
      });
      const joints = JOINTS.map(([j, r, c]) => {
        const near = LIMBS.filter(([a, b]) => a === j || b === j).some(([a, b]) => moving(a, b));
        const m = shadowed(new THREE.Mesh(sph, near ? hiMat : mat(c)));
        m.scale.setScalar(r);
        scene.add(m);
        return { j, m };
      });
      const ellip = (c) => { const m = shadowed(new THREE.Mesh(sph, mat(c))); scene.add(m); return m; };
      const chest = ellip("shirt"), belly = ellip("shirt"), hips = ellip("shorts");
      const neck = shadowed(new THREE.Mesh(cyl, mat("skin"))); scene.add(neck);
      const head = ellip("skin");
      const nose = ellip("skin");
      const hair = ellip("shorts");
      const hands = ["N", "F"].map(() => ellip("skin"));
      const feet = ["N", "F"].map(() => ellip("shoe"));

      return (W) => {
        for (const L of limbs) place(L.m, A.set(...W[L.a]), B.set(...W[L.b]), L.r);
        for (const J of joints) J.m.position.set(...W[J.j]);
        // 軀幹：骨盆 → 中段（彎曲的控制點）→ 頸
        const pel = v(W.pelvis), nk = v(W.neck), ctl = v(W.torsoCtl);
        const mid = new THREE.Vector3().addVectors(pel, nk).multiplyScalar(0.25).addScaledVector(ctl, 0.5);
        right.subVectors(v(W.shoulderN), v(W.shoulderF)).normalize();
        // 上半身
        up.subVectors(nk, mid).normalize();
        fwd.crossVectors(right, up).normalize(); right.crossVectors(up, fwd).normalize();
        ellipsoid(chest, C.addVectors(mid, nk).multiplyScalar(0.5), right, up, fwd, 10.5, nk.distanceTo(mid) * 0.62, 6.2);
        const headFwd = fwd.clone();
        // 下半身
        right.subVectors(v(W.hipN), v(W.hipF)).normalize();
        up.subVectors(mid, pel).normalize();
        fwd.crossVectors(right, up).normalize(); right.crossVectors(up, fwd).normalize();
        ellipsoid(belly, C.addVectors(pel, mid).multiplyScalar(0.5).addScaledVector(up, 2), right, up, fwd, 8.6, mid.distanceTo(pel) * 0.6, 5.8);
        ellipsoid(hips, C.copy(pel).addScaledVector(up, 1), right, up, fwd, 9.2, 5.6, 6.2);
        // 頸、頭（鼻子朝前）、頭髮
        const hd = v(W.head);
        place(neck, nk, hd, 2.4);
        const headUp = new THREE.Vector3().subVectors(hd, nk).normalize();
        head.position.copy(hd); head.scale.setScalar(6.6);
        nose.position.copy(hd).addScaledVector(headFwd, 6.2).addScaledVector(headUp, -0.8); nose.scale.setScalar(1.5);
        hair.position.copy(hd).addScaledVector(headUp, 1.6).addScaledVector(headFwd, -1.2); hair.scale.set(6.6, 5.4, 6.6);
        hair.quaternion.setFromUnitVectors(UP, headUp);
        // 手、腳掌
        ["N", "F"].forEach((s, i) => {
          hands[i].position.set(...W["wrist" + s]).add(new THREE.Vector3().subVectors(v(W["wrist" + s]), v(W["elbow" + s])).normalize().multiplyScalar(2.4));
          hands[i].scale.set(2.6, 2.6, 2.6);
          const an = v(W["ankle" + s]), to = v(W["toe" + s]);
          const f = new THREE.Vector3().subVectors(to, an);
          const len = f.length();
          f.normalize();
          const side = new THREE.Vector3().crossVectors(f, UP);
          if (side.lengthSq() < 1e-4) side.set(0, 0, 1);
          side.normalize();
          const fu = new THREE.Vector3().crossVectors(side, f).normalize();
          ellipsoid(feet[i], C.copy(an).addScaledVector(f, len * 0.45).addScaledVector(fu, -1.2), side, fu, f, 3.1, 2.2, len * 0.75 + 1.5);
        });
      };
    }

    // 鏡頭：看整個動作的範圍
    const lo = sv.lo, hi = sv.hi;
    const center = new THREE.Vector3((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
    const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 70);
    const dist = (size * 0.6) / Math.tan(THREE.MathUtils.degToRad(15)) + 30;

    function render(W, cam) {
      body(W);
      for (const d of dyn) d(W);
      // 鏡頭：跟火柴人一樣的 [水平角, 俯角]
      const yaw = THREE.MathUtils.degToRad(-cam[0]), pitch = THREE.MathUtils.degToRad(cam[1]);
      camera.position.set(center.x + dist * Math.sin(yaw) * Math.cos(pitch), center.y + dist * Math.sin(pitch), center.z + dist * Math.cos(yaw) * Math.cos(pitch));
      camera.lookAt(center);
      sun.target.position.copy(center);
      renderer.render(scene, camera);
    }

    function dispose() {
      canvas.remove();
      scene.traverse((o) => { if (!o.isSkinnedMesh) o.geometry?.dispose?.(); });   // 人體模型的幾何是共用的，不能丟
      Object.values(mats).forEach((m) => m.dispose()); hiMat.dispose();
      pmrem?.dispose(); scene.environment?.dispose();
      renderer.dispose();
      renderer.forceContextLoss?.();
    }
    return { render, dispose };
  }

  // ── 寫實人體：把我們骨架的每一節方向，套到模型對應的骨頭上 ──
  // 我們的座標：x 前、y 上、z 是 N 側；模型（公尺）：z 前、y 上、x 左。
  // 外層轉 90° 再縮放，模型就直接站在我們的座標裡；N 側對到模型的 Right 骨頭（模型左右對稱，看起來一樣）。
  const LEG_UNITS = 44;                                   // 我們的大腿＋小腿長度
  function humanBody(THREE, model, scene) {
    const bone = {};
    model.traverse((o) => {
      if (o.isBone) bone[o.name.replace("mixamorig", "")] = o;
      if (o.isSkinnedMesh) { o.castShadow = true; o.frustumCulled = false; }
    });
    model.updateMatrixWorld(true);
    const wp0 = (n) => bone[n].getWorldPosition(new THREE.Vector3());
    const S = wp0("LeftUpLeg").distanceTo(wp0("LeftFoot")) / LEG_UNITS;     // 每單位幾公尺
    const wrap = new THREE.Group();
    wrap.rotation.y = Math.PI / 2;
    wrap.scale.setScalar(1 / S);
    wrap.add(model);
    scene.add(wrap);
    wrap.updateMatrixWorld(true);

    const wpos = (b) => b.getWorldPosition(new THREE.Vector3());
    const wquat = (b) => b.getWorldQuaternion(new THREE.Quaternion());
    const rest = {};
    for (const [n, b] of Object.entries(bone)) rest[n] = { q: wquat(b), p: wpos(b), lq: b.quaternion.clone() };
    const dirOf = (a, b) => new THREE.Vector3().subVectors(rest[b].p, rest[a].p).normalize();
    const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
    const SIDE = { N: "Right", F: "Left" };
    const R = {
      hipsUp: dirOf("Hips", "Spine"), spine: dirOf("Spine", "Spine1"), spine1: dirOf("Spine1", "Spine2"), spine2: dirOf("Spine2", "Neck"),
      neck: dirOf("Neck", "Head"), head: dirOf("Head", "HeadTop_End"), legN: new THREE.Vector3().crossVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(-1, 0, 0)),
    };
    for (const s of ["N", "F"]) {
      const sd = SIDE[s];
      R["arm" + s] = dirOf(sd + "Arm", sd + "ForeArm"); R["fore" + s] = dirOf(sd + "ForeArm", sd + "Hand");
      R["armN" + s] = new THREE.Vector3().crossVectors(R["arm" + s], X).normalize();
      R["thigh" + s] = dirOf(sd + "UpLeg", sd + "Leg"); R["shin" + s] = dirOf(sd + "Leg", sd + "Foot");
      const f = dirOf(sd + "Foot", sd + "ToeBase"); f.y = 0; R["foot" + s] = f.normalize();
    }
    // 貼地用：每個可能碰地的部位離地多高（模型單位換成我們的單位）
    const CONTACT = { Foot: rest.LeftFoot.p.y, ToeBase: rest.LeftToeBase.p.y, Hand: 0.03 / S, Leg: 0.05 / S,
      ForeArm: 0.035 / S, Arm: 0.06 / S };
    const CONTACT_BONES = [];
    for (const sd of ["Left", "Right"]) for (const [k, r] of Object.entries(CONTACT)) CONTACT_BONES.push([bone[sd + k], r]);
    CONTACT_BONES.push([bone.Hips, 0.1 / S], [bone.Spine2, 0.11 / S], [bone.Head, 0.1 / S]);
    // CONTACT 裡腳和腳尖是綁定姿勢的世界高度（已經是我們的單位，因為 wrap 已經縮放）

    const basis = (a, b) => {
      const x = a.clone().normalize(), z = new THREE.Vector3().crossVectors(x, b).normalize(), y = new THREE.Vector3().crossVectors(z, x);
      return new THREE.Matrix4().makeBasis(x, y, z);
    };
    const align = (r1, r2, d1, d2) => new THREE.Quaternion().setFromRotationMatrix(basis(d1, d2).multiply(basis(r1, r2).invert()));
    function setWorld(name, q) {
      const b = bone[name];
      b.quaternion.copy(wquat(b.parent).invert().multiply(q));
      b.updateMatrixWorld(true);
    }
    function aim(name, r1, r2, d, n) {
      const dn = d.clone().normalize();
      const s0 = r2.clone().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(r1, dn));
      let sec = s0;
      if (n) {
        const w = Math.min(1, Math.max(0, (n.length() - 0.08) / 0.25));
        sec = s0.clone().lerp(n.clone().normalize(), w);
        if (sec.lengthSq() < 1e-6) sec = s0;
      }
      setWorld(name, align(r1, r2, dn, sec).multiply(rest[name].q));
    }
    const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);

    return (W) => {
      const v = {};
      for (const [k, a] of Object.entries(W)) if (Array.isArray(a)) v[k] = V(a);
      const sub = (a, b) => new THREE.Vector3().subVectors(v[b], v[a]);
      const bez = (t) => v.pelvis.clone().multiplyScalar((1 - t) ** 2).addScaledVector(v.torsoCtl, 2 * (1 - t) * t).addScaledVector(v.neck, t * t);
      const hipL = sub("hipF", "hipN").normalize(), shL = sub("shoulderF", "shoulderN").normalize();
      const lerpL = (t) => hipL.clone().lerp(shL, t).normalize();
      setWorld("Hips", align(R.hipsUp, Z, sub("pelvis", "torsoCtl"), hipL).multiply(rest.Hips.q));
      const pts = [0, 0.34, 0.67, 1].map(bez);
      setWorld("Spine", align(R.spine, Z, pts[1].clone().sub(pts[0]), lerpL(0.3)).multiply(rest.Spine.q));
      setWorld("Spine1", align(R.spine1, Z, pts[2].clone().sub(pts[1]), lerpL(0.65)).multiply(rest.Spine1.q));
      setWorld("Spine2", align(R.spine2, Z, pts[3].clone().sub(pts[2]), shL).multiply(rest.Spine2.q));
      setWorld("Neck", align(R.neck, Z, sub("neck", "head"), shL).multiply(rest.Neck.q));
      setWorld("Head", align(R.head, Z, sub("neck", "head"), shL).multiply(rest.Head.q));
      for (const s of ["N", "F"]) {
        const sd = SIDE[s];
        const cl = bone[sd + "Shoulder"]; cl.quaternion.copy(rest[sd + "Shoulder"].lq); cl.updateMatrixWorld(true);
        const ua = sub("shoulder" + s, "elbow" + s), fa = sub("elbow" + s, "wrist" + s);
        const n = new THREE.Vector3().crossVectors(ua.clone().normalize(), fa.clone().normalize());
        aim(sd + "Arm", R["arm" + s], R["armN" + s], ua, n);
        aim(sd + "ForeArm", R["fore" + s], R["armN" + s], fa, n.lengthSq() > 0.01 ? n : null);
        const th = sub("hip" + s, "knee" + s), sh = sub("knee" + s, "ankle" + s);
        const ln = new THREE.Vector3().crossVectors(th.clone().normalize(), sh.clone().normalize());
        aim(sd + "UpLeg", R["thigh" + s], R.legN, th, ln);
        aim(sd + "Leg", R["shin" + s], R.legN, sh, ln.lengthSq() > 0.01 ? ln : null);
        const knee = R.legN.clone().applyQuaternion(wquat(bone[sd + "Leg"]).multiply(rest[sd + "Leg"].q.clone().invert()));
        setWorld(sd + "Foot", align(R["foot" + s], R.legN, sub("ankle" + s, "toe" + s), knee).multiply(rest[sd + "Foot"].q));
      }
      // 骨盆放到我們的骨盆位置
      wrap.updateMatrixWorld(true);
      wrap.position.add(v.pelvis.clone().sub(wpos(bone.Hips)));
      wrap.updateMatrixWorld(true);
      // 高度：模型最低的部位，對齊我們骨架最低的地方（站在地上、箱子上、騎車都對得上，跳起來也保留離地）
      let ourMin = Infinity;
      for (const [k, a] of Object.entries(v)) if (k !== "torsoCtl") ourMin = Math.min(ourMin, a.y);
      ourMin = Math.max(0, ourMin - 3);
      let modMin = Infinity;
      for (const [b, r] of CONTACT_BONES) modMin = Math.min(modMin, wpos(b).y - r);
      wrap.position.y += ourMin - modMin;
      wrap.updateMatrixWorld(true);
    };
  }

  window.Demo3D = { create, loadThree, webglOK };
})();

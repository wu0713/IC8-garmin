"use strict";
// 動作示範的立體人形（Three.js）。骨架沿用 demo.js 算好的關節位置，這裡只負責「長出身體」：
// 四肢是圓柱加球形關節（像木頭人偶），軀幹是橢圓體，頭有鼻子看得出面向。
// 動作中「會動的部位」標成金色。沒有 WebGL 或載入失敗時，demo.js 繼續畫火柴人。
(() => {
  let loading = null;
  const loadThree = () => {
    if (window.THREE) return Promise.resolve(window.THREE);
    if (!loading) {
      loading = new Promise((ok, fail) => {
        const s = document.createElement("script");
        s.src = "/vendor/three.min.js";
        s.onload = () => (window.THREE ? ok(window.THREE) : fail(new Error("three")));
        s.onerror = fail;
        document.head.appendChild(s);
      }).catch((e) => { loading = null; throw e; });
    }
    return loading;
  };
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
    return loadThree().then((THREE) => build(THREE, el, id)).catch(() => null);
  }

  function build(THREE, el, id) {
    const spec = Demo.ANIM[id];
    const svg = el.querySelector("svg");
    const box = svg.getBoundingClientRect();
    const w = Math.max(200, Math.round(box.width || el.clientWidth || 320)), h = Math.round((w * 15) / 22);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const canvas = renderer.domElement;
    canvas.className = "dm-canvas";
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "動作示範：立體人形，可以拖曳轉換角度");
    svg.parentNode.insertBefore(canvas, svg);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, w / h, 1, 2000);
    scene.add(new THREE.HemisphereLight(0xffffff, 0xb9bde0, 0.75));
    const sun = new THREE.DirectionalLight(0xffffff, 0.75);
    sun.position.set(60, 160, 90);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -130, right: 130, top: 130, bottom: -130, near: 10, far: 500 });
    scene.add(sun, sun.target);

    const mats = {};
    const mat = (key) => (mats[key] = mats[key] || new THREE.MeshStandardMaterial({ color: COL[key], roughness: 0.75, metalness: 0 }));
    const hiMat = new THREE.MeshStandardMaterial({ color: COL.hi, roughness: 0.6, metalness: 0, emissive: 0x6a4a00, emissiveIntensity: 0.25 });
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 16);
    const sph = new THREE.SphereGeometry(1, 20, 14);
    const UP = new THREE.Vector3(0, 1, 0);
    const tmp = new THREE.Vector3();
    const basis = new THREE.Matrix4();
    const v = (a) => new THREE.Vector3(a[0], a[1], a[2]);
    const shadowed = (m) => { m.castShadow = true; return m; };

    const sv = survey(id);
    // 只把動最多的部位標金色：動作幅度要夠大，而且是這個動作裡最明顯的那幾節
    const segRange = (a, b) => Math.max(sv.range(a), sv.range(b));
    const top = Math.max(...LIMBS.map(([a, b]) => segRange(a, b)));
    const moving = (a, b) => top > 14 && segRange(a, b) >= top * 0.7;

    // ── 身體 ──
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

    // ── 地板、道具 ──
    const flat = !spec.fixed && spec.floor !== false;
    if (flat) {
      const g = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ color: COL.floor, roughness: 1 }));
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

    // 鏡頭：看整個動作的範圍
    const lo = sv.lo, hi = sv.hi;
    const center = new THREE.Vector3((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
    const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 70);
    const dist = (size * 0.6) / Math.tan(THREE.MathUtils.degToRad(15)) + 30;

    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
    const right = new THREE.Vector3(), up = new THREE.Vector3(), fwd = new THREE.Vector3();
    function render(W, cam) {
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
      scene.traverse((o) => { o.geometry?.dispose?.(); });
      Object.values(mats).forEach((m) => m.dispose()); hiMat.dispose();
      renderer.dispose();
      renderer.forceContextLoss?.();
    }
    return { render, dispose };
  }

  window.Demo3D = { create, loadThree, webglOK };
})();

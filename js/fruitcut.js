/* Cut any fruit open, in 3D: drag to turn it, cut it across or from stem to tip. Works for every crop on the crossing engine that
 * gives a model (see js/tomshape.js): at(P, v) the outside, paint(P, rip, v) its skin, inside(P, v, rip) what the knife shows. */
(function () {
  const T = window.THREE; if (!T || !window.PLANT3D || !PLANT3D._pod) return;
  const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), hash = (a, b) => CROSS.hash(a, b), HOT = { roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.12 };
  const SKIN = { fruit_tom: { roughness: 0.26, clearcoat: 0.75, clearcoatRoughness: 0.16 }, fruit_wax: { roughness: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.22 }, fruit_velvet: { roughness: 0.85, clearcoat: 0, sheen: 0.8 }, fruit_satin: { roughness: 0.44, clearcoat: 0.25 }, fruit_matte: { roughness: 0.75, clearcoat: 0 } };
  const lin = v => { v = clamp(v / 255, 0, 1); return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  function grid(n, m, fn, flip) { // fn(i, j) -> [x, y, z, r, g, b]
    const p = [], c = [], I = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const q = fn(i, j); p.push(q[0], q[1], q[2]); c.push(q[3], q[4], q[5]); }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; if (flip) I.push(a, b, a + 1, b, b + 1, a + 1); else I.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(p.length / 3 * 2), 2)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  const phys = o => new T.MeshPhysicalMaterial(Object.assign({ vertexColors: true, side: T.DoubleSide }, o));
  const O = { x: 0, y: 0, z: 0, ao: 1, n: 0.5 }, C = [0, 0, 0];
  function shell(M, P, v, rp, from, a0, a1) { // the skin from t = from down, between two angles
    const at = M.at(P, v), pt = M.paint(P, rp, v, { cracks: P.SK > 0.4 && rp > 0.6 ? P.SK * 0.5 : 0 }), full = a1 - a0 > 6.2, nA = full ? 128 : 72, nS = 80;
    const g = grid(nS, nA, (i, j) => { const u = i / nS, t = from + (1 - from) * (from > 0 ? u : (u * 0.55 + (0.5 - 0.5 * Math.cos(Math.PI * u)) * 0.45)), a = a0 + (a1 - a0) * (full && j === nA ? 0 : j / nA); at(t, a, O); pt(t, ((a / TAU) % 1 + 1) % 1, O.n, C); const k = 0.45 + 0.55 * O.ao; return [O.x, O.y, O.z, C[0] * k, C[1] * k, C[2] * k]; });
    if (full) { const n = g.attributes.normal, W = nA + 1; for (let i = 0; i <= nS; i++) { const a = i * W, b = a + nA, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); } }
    return new T.Mesh(g, phys(SKIN[M.skin(P)] || SKIN.fruit_satin));
  }
  function calyx(M, P, v, half) { // the leafy star and a stub of stalk
    const G = new T.Group(), k = M.sepal; if (!k) return G; const at = M.at(P, v), n = k.n + (hash(v, 61) < 0.3 ? 1 : 0), W = P.EL > 1 ? 1 / P.EL : 1, len = k.len(P) * Math.max(W, 0.42), c0 = [58, 104, 40].map(lin), c1 = [118, 156, 76].map(lin), mat = phys({ roughness: 0.6, clearcoat: 0.05 });
    at(0.0, 0, O); const y0 = O.y;
    for (let i = 0; i < n; i++) { const a = (i + (hash(v, 62 + i) - 0.5) * 0.3) / n * TAU + v; if (half && Math.sin(a) > 0.2) continue; const l = len * (0.8 + hash(v, 72 + i) * 0.4), up = 0.25 + hash(v, 82 + i) * 0.75, tw = (hash(v, 92 + i) - 0.5) * 0.7, ca = Math.cos(a), sa = Math.sin(a);
      G.add(new T.Mesh(grid(14, 6, (r, j) => { const u = r / 14, w = (j / 6 * 2 - 1) * k.w * len * 1.5 * Math.pow(Math.sin(Math.PI * (0.12 + u * 0.86)), 0.8), d = 0.03 + u * l, y = y0 + 0.05 + Math.sin(u * 2.6) * 0.16 * up * l + u * u * (up - 0.4) * 0.6 * l + Math.abs(w) * 0.5 + w * u * tw * 2, m = 0.35 + 0.65 * Math.exp(-w * w * 900); return [ca * d - sa * w, y, sa * d + ca * w, c0[0] + (c1[0] - c0[0]) * (1 - m * 0.6), c0[1] + (c1[1] - c0[1]) * (1 - m * 0.6), c0[2] + (c1[2] - c0[2]) * (1 - m * 0.6)]; }), mat)); }
    const sr = clamp(0.16 / P.L + 0.03, 0.045, 0.13); G.add(new T.Mesh(grid(10, 14, (i, j) => { const u = i / 10, a = j / 14 * TAU, r = sr * (1 - 0.25 * u) * (1 + 0.5 * Math.exp(-Math.pow((u - 0.72) * 8, 2))), b = u * u * 0.12, m = 0.4 + 0.3 * hash(j, i); return [Math.cos(a) * r + b, y0 + 0.02 + u * 0.36, Math.sin(a) * r, c1[0] * m + c0[0] * 0.4, c1[1] * m + c0[1] * 0.4, c1[2] * m + c0[2] * 0.4]; }), mat)); return G;
  }
  let seedG = null; const seedGeo = () => { if (seedG) return seedG; const g = new T.SphereGeometry(1, 16, 10), P = g.attributes.position; for (let i = 0; i < P.count; i++) { let x = P.getX(i), y = P.getY(i), z = P.getZ(i); y *= 0.72 * (1 - 0.3 * x); z *= 0.34; P.setXYZ(i, x, y, z); } g.computeVertexNormals(); return (seedG = g); }; // a flat teardrop
  function seedsOn(list, place, In) { // place(s) -> [position, x axis, normal]
    const G = new T.Group(); if (!list.length) return G; const m = new T.Matrix4(), col = new T.Color(), A = new T.InstancedMesh(seedGeo(), new T.MeshPhysicalMaterial({ roughness: 0.45, clearcoat: In.wetSeed ? 0.7 : 0.2 }), list.length), B = In.wetSeed ? new T.InstancedMesh(new T.SphereGeometry(1, 14, 9), new T.MeshPhysicalMaterial({ roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.04, transparent: true, opacity: 0.34, depthWrite: false }), list.length) : null;
    list.forEach((s, i) => { const [p, x, n] = place(s), y = new T.Vector3().crossVectors(n, x).normalize(), k = s.k * 0.5; m.makeBasis(x, y, n).scale(new T.Vector3(k, k, k)); m.setPosition(p); A.setMatrixAt(i, m); const q = 0.8 + 0.35 * hash(i, 5); col.setRGB(In.seedCol[0] * q, In.seedCol[1] * q, In.seedCol[2] * q); A.setColorAt(i, col); if (B) { m.makeBasis(x, y, n).scale(new T.Vector3(k * 1.45, k * 1.3, k * 0.95)); m.setPosition(p); B.setMatrixAt(i, m); col.setRGB(In.halo[0] * 1.3, In.halo[1] * 1.3, In.halo[2] * 1.3); B.setColorAt(i, col); } });
    G.add(A); if (B) G.add(B); return G;
  }
  function half(M, P, v, rp, way) {
    const G = new T.Group(), In = M.inside(P, v, rp), at = M.at(P, v), o = { c: C, h: 0, w: 0 }, V = (x, y, z) => new T.Vector3(x, y, z);
    if (way === 'across') {
      const tc = 0.5, N = 220, R = [], cen = [0, 0, 0]; for (let j = 0; j <= N; j++) { at(tc, j / N * TAU, O); R.push([O.x, O.y, O.z]); if (j < N) { cen[0] += O.x / N; cen[1] += O.y / N; cen[2] += O.z / N; } }
      G.add(shell(M, P, v, rp, tc, 0, TAU)); const pos = (q, a) => { const f = ((a / TAU) % 1 + 1) % 1 * N, i = Math.floor(f), u = f - i, A = R[i], B = R[Math.min(N, i + 1)]; return [cen[0] + (A[0] + (B[0] - A[0]) * u - cen[0]) * q, cen[1] + (A[1] + (B[1] - A[1]) * u - cen[1]) * q, cen[2] + (A[2] + (B[2] - A[2]) * u - cen[2]) * q]; };
      G.add(new T.Mesh(grid(96, N, (i, j) => { const q = i / 96, p = pos(q, j / N * TAU); In.across(q, j / N * TAU, o); return [p[0], p[1] + (q > 0.985 ? 0 : o.h), p[2], C[0], C[1], C[2]]; }), phys(HOT)));
      G.add(seedsOn(In.seeds('across'), s => { const p = pos(s.q, s.a); In.across(s.q, s.a, o); return [V(p[0], p[1] + Math.max(o.h, -0.3) + s.k * 0.05, p[2]), V(Math.cos(s.turn), 0, Math.sin(s.turn)), V(0, 1, 0)]; }, In)); G.userData.face = V(0, 1, 0);
    } else {
      const phi = 0, N = 120, K = 120, E = []; for (let i = 0; i <= N; i++) { const t = i / N; at(t, phi, O); const a = [O.x, O.y, O.z]; at(t, phi + Math.PI, O); E.push([a, [O.x, O.y, O.z]]); } const len = Math.abs(E[N][0][1]) || 1, Wm = P.EL > 1 ? 1 / P.EL : 1;
      G.add(shell(M, P, v, rp, 0, phi + Math.PI, phi + TAU)); const pos = (x, i) => { const [B, A] = E[i], u = (x + 1) / 2; return [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u, A[2] + (B[2] - A[2]) * u]; }, rad = i => Math.hypot(E[i][0][0] - E[i][1][0], E[i][0][2] - E[i][1][2]) / 2;
      const col = (x, s, i) => { In.along(x, s, o, Math.max(0.02, rad(i))); };
      G.add(new T.Mesh(grid(N, K, (i, j) => { const x = j / K * 2 - 1, p = pos(x, i), s = clamp(-p[1] / len, 0, 1); col(x, s, i); const e = Math.abs(x) > 0.985 || i < 2 || i > N - 2 ? 0 : o.h; return [p[0], p[1], p[2] + e, C[0], C[1], C[2]]; }), phys(HOT)));
      G.add(seedsOn(In.seeds('along'), s => { let i = 0; while (i < N && -(E[i][0][1] + E[i][1][1]) / 2 / len < s.s) i++; const p = pos(s.x, i); col(s.x, s.s, i); return [V(p[0], p[1], p[2] + Math.max(o.h, -0.3) + s.k * 0.05), V(Math.cos(s.turn), Math.sin(s.turn), 0), V(0, 0, 1)]; }, In)); G.add(calyx(M, P, v, true));
    }
    return G;
  }

  /* ---------- the view ---------- */
  let cur = null, cv = null; const kill = g => g.traverse(o => { if (o.geometry && o.geometry !== seedG) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  const mid = (g, k) => { g.scale.setScalar(k); g.updateMatrixWorld(true); const b = new T.Box3().setFromObject(g), c = b.getCenter(new T.Vector3()), s = b.getSize(new T.Vector3()), w = new T.Group(); g.position.sub(c); w.add(g); return { w, s }; };
  function whole(M, P, v, rp) { if (M.whole) return M.whole(P, v); /* leaf crops bring their own sprig */ const g = new T.Group(); g.add(shell(M, P, v, rp, 0, 0, TAU), calyx(M, P, v)); return g; }
  function lights(sc) { const k = new T.DirectionalLight(0xfff0dc, 1.35), hs = new T.HemisphereLight(0xeef4ff, 0x4a382c, 0.55), rim = new T.DirectionalLight(0xbfe2ff, 0.8), fill = new T.DirectionalLight(0xffe2c0, 0.4); k.position.set(-3, 6, 6); rim.position.set(5, 3, -5); fill.position.set(6, -1, 5); sc.add(k, hs, rim, fill); }
  function scene(o) {
    if (o.model.whole) return pairOf(o);
    const sc = new T.Scene(), M = o.model, a = o.fruit, b = o.mate, ac = o.way !== 'along'; lights(sc); const A = mid(half(M, a.P, a.v, o.rp, ac ? 'across' : 'along'), a.P.L / 2), B = mid(whole(M, b.P, b.v, o.rp), b.P.L / 2);
    const wA = Math.max(A.s.x, A.s.z), wB = Math.max(B.s.x, B.s.z), gap = 0.1 * Math.max(wA, wB), hA = ac ? Math.max(A.s.z, A.s.y) : A.s.y; A.w.position.x = -(wB + gap) / 2; B.w.position.x = (wA + gap) / 2; sc.add(A.w, B.w); return { sc, A: A.w, B: B.w, w: wA + wB + gap, h: Math.max(hA, B.s.y), d: wA, ac, ry: 0, rx: 0 };
  }
  function pairOf(o) { const sc = new T.Scene(), M = o.model, a = o.fruit, b = o.mate; lights(sc); const A = mid(whole(M, a.P, a.v), 1), B = mid(whole(M, b.P, b.v), 1), wA = A.s.x, wB = B.s.x, gap = 0.04 * Math.max(wA, wB); A.w.position.x = -(wB + gap) / 2; B.w.position.x = (wA + gap) / 2; sc.add(A.w, B.w); return { sc, A: A.w, B: B.w, w: wA + wB + gap, h: Math.max(A.s.y, B.s.y), d: wA, leaf: 1, ry: 0, rx: 0 }; }
  function draw() {
    if (!cur || !cv || !cv.width) return; const W = cv.width, H = cv.height, S = cur.S;
    if (S.leaf) { S.A.rotation.set(0.7 + S.rx, S.ry, 0.06); S.B.rotation.set(0.7 + S.rx, S.ry + 0.4, -0.06); } else S.A.rotation.set((S.ac ? 1.12 : 0.1) + S.rx, S.ac ? 0 : S.ry - 0.1, 0); if (S.ac) S.A.children[0].rotation.y = S.ry; if (!S.leaf) S.B.rotation.set(0.32 + S.rx, S.ry + 0.5, 0);
    const cam = new T.PerspectiveCamera(20, W / H, 0.1, 500), dist = Math.max(S.h / 2, S.w / 2 / (W / H)) * 1.06 / Math.tan(10 * Math.PI / 180) + S.d / 2; cam.position.set(0, 0, dist); cam.near = dist * 0.3; cam.far = dist * 3; cam.updateProjectionMatrix(); PLANT3D._pod.renderTo(cv, S.sc, cam);
  }
  function wire() {
    let on = null; const end = () => { on = null; }; cv.addEventListener('pointerdown', e => { on = [e.clientX, e.clientY]; try { cv.setPointerCapture(e.pointerId); } catch (x) { } });
    cv.addEventListener('pointermove', e => { if (!on || !cur) return; const S = cur.S; S.ry += (e.clientX - on[0]) * 0.012; S.rx = clamp(S.rx + (e.clientY - on[1]) * 0.008, -1.1, 1.1); on = [e.clientX, e.clientY]; if (!cur.raf) cur.raf = requestAnimationFrame(() => { if (cur) { cur.raf = 0; draw(); } }); }); cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  }
  // o = { key, model, fruit: {P, v}, mate: {P, v}, rp, way: 'across' | 'along' }. The same key keeps the picture and its angle as the panel redraws
  function mount(el, o) {
    if (!cv) { cv = document.createElement('canvas'); cv.className = 'podcut3d'; cv.style.cssText = 'display:block;width:100%;touch-action:none;cursor:grab'; wire(); }
    el.innerHTML = ''; el.appendChild(cv); const w = el.clientWidth || 320, h = Math.round(clamp(w * 0.66, 210, 400)), dpr = Math.min(2, window.devicePixelRatio || 1), nw = Math.round(w * dpr), nh = Math.round(h * dpr), same = cur && cur.key === o.key; cv.style.height = h + 'px';
    if (cv.width !== nw || cv.height !== nh) { cv.width = nw; cv.height = nh; } else if (same) return true; if (!same) { close(); cur = { key: o.key, S: scene(o) }; } draw(); return true;
  }
  function close() { if (cur) { if (cur.raf) cancelAnimationFrame(cur.raf); kill(cur.S.sc); cur = null; } }
  // a small still picture of one whole fruit, kept by key: trial rows and lists use it
  const shots = new Map();
  function photo(key, model, P, v, rp, size) {
    if (shots.has(key)) return shots.get(key); const c = document.createElement('canvas'), n = size || 160; c.width = c.height = n; const sc = new T.Scene(); lights(sc); const q = mid(whole(model, P, v, rp), 1); q.w.rotation.set(0.42, 0.5, 0); if (model.whole) { q.w.rotation.set(0.8, 0.3, 0.12); q.w.updateMatrixWorld(true); const bx = new T.Box3().setFromObject(q.w), z = bx.getSize(new T.Vector3()); q.w.position.sub(bx.getCenter(new T.Vector3())); q.w.scale.setScalar(1); const gz = 2.2 / Math.max(z.x, z.y, 0.01); q.w.scale.setScalar(gz); q.w.position.multiplyScalar(gz); } sc.add(q.w); const cam = new T.PerspectiveCamera(20, 1, 0.1, 50), d = 1.28 / Math.tan(10 * Math.PI / 180); cam.position.set(0, 0, d); cam.updateProjectionMatrix(); PLANT3D._pod.renderTo(c, sc, cam); kill(sc); if (shots.size > 90) shots.delete(shots.keys().next().value); shots.set(key, c); return c;
  }
  window.FRUITCUT = { mount, close, photo, key: () => cur && cur.key, turn: (ry, rx) => { if (cur) { cur.S.ry = ry; if (rx != null) cur.S.rx = rx; draw(); } }, _half: half, _whole: whole, _lights: lights, _mid: mid };
})();

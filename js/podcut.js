/* A pepper pod cut in half, in 3D: drag to turn it. Built from the same shape model as the pods on the plant
 * (podshape.js), so the half you open is the pod you picked. Heat lives in the white pith (the placenta and ribs), as in
 * real peppers, so hot pods show a fat core beaded with yellow and orange oil, and sweet ones a small clean core. */
(function () {
  const T = window.THREE; if (!T || !window.PODS || !window.PLANT3D || !PLANT3D._pod) return;
  const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), D = PLANT3D._pod;
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const lin = v => { v = clamp(v / 255, 0, 1); return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const L3 = c => [lin(c[0]), lin(c[1]), lin(c[2])];
  const sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // a mesh under construction: grids of points with a colour each
  function Mesh() { this.p = []; this.c = []; this.i = []; }
  Mesh.prototype.grid = function (n, m, fn, flip) { // fn(i, j) -> [x, y, z, colour]
    const o = this.p.length / 3;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const q = fn(i, j), c = q[3]; this.p.push(q[0], q[1], q[2]); this.c.push(c[0], c[1], c[2]); }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = o + i * (m + 1) + j, b = a + m + 1; if (flip) this.i.push(a, a + 1, b, b, a + 1, b + 1); else this.i.push(a, b, a + 1, b, b + 1, a + 1); }
  };
  Mesh.prototype.done = function (mat) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(this.p.length / 3 * 2), 2)); g.setIndex(this.i); g.computeVertexNormals(); return new T.Mesh(g, mat); };

  let seedG = null;
  function seedGeo() { // a flat, rounded seed with a notch where its stalk joined and a raised rim
    if (seedG) return seedG; const g = new T.SphereGeometry(1, 14, 10), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { let x = P.getX(i), y = P.getY(i), z = P.getZ(i); const r = Math.hypot(x, y), a = Math.atan2(y, x), n = 1 - 0.26 * Math.exp(-Math.pow((a - 1.57) / 0.4, 2)); x *= n; y *= n * 0.88; z *= 0.2 * (0.75 + 0.5 * sst(0.55, 0.85, r)); P.setXYZ(i, x, y, z); }
    g.computeVertexNormals(); return (seedG = g);
  }

  function half(P, v, rp) {
    const M = D.shape(P, v), W = P.W, grp = new T.Group(), h = k => PODS.hash(v * 613 + 29, k), G0 = CAPS.grade(P), PT = P.PT == null ? 0.5 : P.PT;
    const skin = CAPS.podColor(P, rp), ripe = sst(0.55, 0.95, rp), sup = P.shu >= 600000, oil = G0.oil * (0.2 + 0.8 * ripe);
    // the knife runs the way the pod bends, so the open face shows its whole outline
    let phi = 0, best = 1e9; for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI, f0 = M.frame(0), nx = -Math.sin(a), nz = Math.cos(a); let d = 0; for (let i = 4; i <= 24; i++) { const f = M.frame(i / 24); d += Math.abs((f[0] * f0[6] + f[1] * f0[7] + f[2] * f0[8]) * nx + (f[0] * f0[9] + f[1] * f0[10] + f[2] * f0[11]) * nz); } if (d < best - 1e-6) { best = d; phi = a; } }
    if (best < 0.02) phi = h(1) * Math.PI;
    const wt = clamp(P.WT, 0.05, 0.4) * Math.min(W, 0.95) * 0.62 + 0.014, purpleSkin = P.ck === 'purple' || (P.purple && rp < 0.8);
    const under = purpleSkin ? (ripe > 0.5 ? mix(P.base, [255, 236, 200], 0.25) : [150, 176, 92]) : skin, flesh = L3(mix(under, [255, 246, 222], ripe > 0.5 ? 0.24 : 0.4)), fleshIn = L3(mix(under, [255, 248, 230], ripe > 0.5 ? 0.42 : 0.58)), edge = L3(mix(skin, [0, 0, 0], 0.12)), cav = L3(mix(under, [255, 240, 210], 0.2)), cavD = L3(mix(under, [40, 16, 6], 0.35));
    const pith = L3(mix([244, 236, 214], [244, 222, 160], oil * 0.35)), pithD = L3(mix([214, 198, 156], [224, 176, 92], oil * 0.45)), pithG = L3([222, 230, 188]);
    const std = (o) => new T.MeshPhysicalMaterial(Object.assign({ vertexColors: true, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.3, side: T.DoubleSide }, o));
    const q = [], inn = (s, a) => { M.at(s, a, 1, 0, q); const r = M.o.r, w = Math.min(wt * (1 + 0.5 * sst(0.8, 1, s) + 0.6 * sst(0.1, 0, s)), r); return M.at(s, a, 1, w, q); }, innR = (s, a) => { M.at(s, a, 1, 0, q); return Math.max(0, M.o.r - wt); };
    const nS = 72, S = i => { const t = i / nS; return t < 0.12 ? t * 0.8 : t > 0.88 ? 1 - 0.14 * Math.pow((1 - t) / 0.12, 1.7) : 0.096 + (t - 0.12) * 0.764 / 0.76; };
    // the back half of the skin
    const src = D.podLoose(P, v, rp), keep = (m, nx) => { const g = m.geometry, I = g.index, nA = nx, out = []; const x = []; for (let k = 0; k < I.count; k += 6) { const j = (k / 6) % nA, a = (j + 0.5) / nA * TAU, d = ((a - phi) % TAU + TAU) % TAU; if (d > Math.PI) for (let e = 0; e < 6; e++) out.push(I.getX(k + e)); } g.setIndex(out); return x; };
    const cal = src.getObjectByName('calyx'), stalk = src.getObjectByName('stalk'); keep(cal, D.calA()); cal.position.y += 0.004; cal.material.emissive = new T.Color(0.03, 0.075, 0.015); grp.add(cal, stalk);
    const sk0 = src.getObjectByName('skin'), mat = sk0.material; mat.side = T.DoubleSide;
    const nA = 46, sg = new Mesh(), uv = [], wc = [1, 1, 1];
    sg.grid(nS, nA, (i, j) => { const s = S(i), a = phi + Math.PI + j / nA * Math.PI; M.at(s, a, 1, 0, q); const ao = clamp(1 + M.o.d * 2, 0.5, 1.12); uv.push(a / TAU * Math.max(1, Math.round(TAU * W / 2.2)), 1 - s); return [q[0], q[1], q[2], [ao, ao, ao]]; });
    const skM = sg.done(mat); skM.geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); grp.add(skM);
    // the cut wall, both sides: a dark skin line, flesh, and a paler lining
    const wall = new Mesh();
    for (const sd of [0, 1]) wall.grid(nS, 6, (i, j) => { const s = S(i), a = phi + sd * Math.PI, o = M.at(s, a, 1, 0, []), n = inn(s, a), t = [0, 0.05, 0.12, 0.4, 0.75, 0.93, 1][j], gr = 0.94 + 0.12 * PODS.hash(i * 31 + sd, j); return [o[0] + (n[0] - o[0]) * t, o[1] + (n[1] - o[1]) * t, o[2] + (n[2] - o[2]) * t, (j < 2 ? edge : j > 4 ? fleshIn : flesh).map(c => c * gr)]; }, sd === 1);
    const wm = wall.done(std({ roughness: 0.3, clearcoat: 0.6 })); // the wet, freshly cut face
    grp.add(wm);
    // inside the shell
    const nl = clamp(P.LC || 3, 2, 4), sep = []; for (let k = 0; k < Math.max(1, Math.round(nl / 2 + h(3) * 0.4)); k++) { const n = Math.max(1, Math.round(nl / 2 + h(3) * 0.4)); sep.push(phi + Math.PI * (1 + (k + 0.5 + (h(10 + k) - 0.5) * 0.35) / n)); }
    const shell = new Mesh(); shell.grid(nS, 40, (i, j) => { const s = S(i), a = phi + Math.PI + j / 40 * Math.PI; inn(s, a); let rb = 0; for (const x of sep) rb = Math.max(rb, Math.exp(-Math.pow((a - x) / 0.09, 2))); const dp = Math.sin(j / 40 * Math.PI); let c = mix(cav, cavD, 0.55 * dp + 0.25 * sst(0.75, 1, s)); c = mix(c, pith, rb * 0.7 * (1 - sst(0.75, 0.95, s))); return [q[0], q[1], q[2], c]; }, true);
    grp.add(shell.done(std({ roughness: 0.34, clearcoat: 0.5 })));
    // the core: a lumpy white mass hanging from the stalk, cut flat through the middle
    const plen = clamp(0.24 + PT * 0.42 + (W > 0.6 ? 0.06 : 0) + (h(4) - 0.5) * 0.08, 0.26, 0.86), nP = 34, lump = (s, a) => 1 + 0.34 * (PODS.vn(a / TAU * 6, s * 11, 6, v + 7) - 0.5) + 0.2 * (PODS.vn(a / TAU * 13, s * 26, 13, v + 9) - 0.5);
    const coreR = (t, a) => { const s = 0.012 + t * plen, room = innR(s, a), pf = Math.pow(Math.sin(Math.PI * clamp(0.2 + t * 0.8, 0, 1)), 0.7); let rb = 0; for (const x of sep) rb = Math.max(rb, Math.exp(-Math.pow((a - x) / 0.35, 2))); return Math.max(0.001, Math.min(room * 0.9, M.prof(Math.max(0.12, s)) * (0.15 + PT * 0.4) * (1 + rb * 0.25)) * pf * lump(s, a)); };
    const inPt = (s, a, r, up) => { const f = M.frame(s), c = Math.cos(a) * r, d = Math.sin(a) * r, u = up || 0; return [f[0] + f[6] * c + f[9] * d - f[3] * u, f[1] + f[7] * c + f[10] * d - f[4] * u, f[2] + f[8] * c + f[11] * d - f[5] * u]; };
    const nrm = s => { const f = M.frame(s), c = Math.cos(phi + Math.PI / 2), d = Math.sin(phi + Math.PI / 2); return [f[6] * c + f[9] * d, f[7] * c + f[10] * d, f[8] * c + f[11] * d]; };
    const core = new Mesh();
    core.grid(nP, 26, (i, j) => { const t = i / nP, a = phi + Math.PI + j / 26 * Math.PI, r = coreR(t, a), p = inPt(0.012 + t * plen, a, r); return [p[0], p[1], p[2], mix(pith, pithD, 0.35 + 0.4 * (1 - lump(0.012 + t * plen, a)))]; });
    core.grid(nP, 14, (i, j) => { const t = i / nP, s = 0.012 + t * plen, x = j / 14 * 2 - 1, a = x < 0 ? phi : phi + Math.PI, r = Math.abs(x) * coreR(t, a), p = inPt(s, a, r), n = nrm(s), e = 0.006 + W * (1 - x * x) * (0.02 + 0.09 * PODS.vn(j * 0.55, i * 0.42, 99, v)); let c = mix(pith, pithD, 0.5 * Math.pow(Math.abs(x), 3) + 0.75 * PODS.vn(j * 0.55 + 0.5, i * 0.42 + 0.5, 99, v + 3)); c = mix(c, pithG, 0.5 * (1 - sst(0, 0.22, t))); return [p[0] + n[0] * e, p[1] + n[1] * e, p[2] + n[2] * e, c]; });
    // the ribs: white walls from the core out to the flesh, sinking to a low ridge further down
    for (const a0 of sep) core.grid(40, 8, (i, j) => { const s = 0.02 + i / 40 * 0.86, a = a0 + 0.16 * Math.sin(s * 9 + a0), R = innR(s, a), t = (s - 0.012) / plen, ci = t < 1 ? coreR(t, a) * 0.6 : 0, low = R * (1 - (0.12 + 0.2 * PT) * (1 - sst(0.7, 0.9, s))), r0 = ci + (Math.max(ci, low) - ci) * sst(0.62, 1.02, t), k = j / 8, p = inPt(s, a + 0.05 * Math.sin(k * 5 + s * 14), r0 + (R + wt * 0.2 - r0) * k, 0); return [p[0], p[1], p[2], mix(pith, fleshIn, Math.pow(k, 5) * 0.6)]; });
    // ribs that the knife ran along show as white bands on the cut
    for (const sd of [0, 1]) if (h(20 + sd) < 0.45) { const a = phi + sd * Math.PI; core.grid(30, 3, (i, j) => { const s = 0.05 + i / 30 * 0.7, R = innR(s, a), w = Math.min(R * 0.6, W * (0.03 + PT * 0.07) * (0.7 + 0.6 * PODS.vn(i * 0.5, sd, 99, v + 13)) * (1 - sst(0.5, 0.75, s))), p = inPt(s, a, R + 0.01 - w * j / 3), n = nrm(s), e = 0.004; return [p[0] + n[0] * e, p[1] + n[1] * e, p[2] + n[2] * e, mix(fleshIn, pith, 0.4 + j * 0.2)]; }); }
    grp.add(core.done(std({ roughness: 0.38, clearcoat: 0.3 + oil * 0.5 })));

    /* ---- seeds and oil ---- */
    const m4 = new T.Matrix4(), X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3(), pos = new T.Vector3(), col = new T.Color();
    const black = P.grp === 'pubescens', nSeed = Math.round(clamp(G0.seeds * 0.95, 8, 90)), ssz = clamp(0.36 / P.L, 0.016, W * 0.24) * (P.L < 2 ? 0.7 : 1); // seeds stay about 4 mm across whatever the pod's size
    const seeds = new T.InstancedMesh(seedGeo(), new T.MeshPhysicalMaterial({ roughness: 0.5, clearcoat: 0.25, side: T.DoubleSide }), nSeed);
    for (let i = 0; i < nSeed; i++) {
      const rowed = h(400 + i) < 0.7, t = 0.06 + 0.86 * Math.pow((i + h(100 + i)) / nSeed, 0.85), s = 0.012 + t * plen, a = rowed ? phi + (i % 2 ? Math.PI - 0.05 - h(200 + i) * 0.5 : 0.05 + h(200 + i) * 0.5) : phi + Math.PI * (1.08 + 0.84 * h(200 + i)), r = coreR(t, a), room = innR(s, a), rr = Math.min(r * (rowed ? 0.82 : 1) + ssz * (0.4 + h(300 + i) * 0.9), Math.max(room - ssz * 0.3, r)), p = inPt(s, a, rr), f = M.frame(s), ca = Math.cos(a), sa = Math.sin(a);
      Y.set(-(f[6] * ca + f[9] * sa), -(f[7] * ca + f[10] * sa), -(f[8] * ca + f[11] * sa)); const fn = nrm(s); if (rowed) Z.set(fn[0], fn[1], fn[2]); else Z.set(f[3], f[4], f[5]).multiplyScalar(0.6 + h(500 + i)); Z.add(X.set(h(510 + i) - 0.5, h(520 + i) - 0.5, h(530 + i) - 0.5).multiplyScalar(rowed ? 1.5 : 1)).normalize(); // seeds at the cut lie mostly flat-on, the rest every which way
       X.crossVectors(Y, Z).normalize(); Z.crossVectors(X, Y);
      const k = ssz * (0.88 + h(540 + i) * 0.24); m4.makeBasis(X, Y, Z).scale(new T.Vector3(k, k, k)); m4.setPosition(p[0], p[1], p[2]); seeds.setMatrixAt(i, m4);
      const c = L3(black ? mix([44, 34, 30], [20, 16, 16], h(550 + i)) : mix([236, 208, 140], [206, 168, 92], h(550 + i))); col.setRGB(c[0], c[1], c[2]); seeds.setColorAt(i, col);
    }
    grp.add(seeds);
    const nO = oil <= 0.02 ? 0 : Math.round(4 + Math.pow(oil, 1.5) * (sup ? 330 : 170) * (0.55 + PT * 0.75));
    if (nO) {
      const drops = new T.InstancedMesh(new T.SphereGeometry(1, 9, 7), new T.MeshPhysicalMaterial({ roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 }), nO), OC = [[255, 226, 96], [252, 188, 40], [244, 142, 22], [226, 96, 16]];
      for (let i = 0; i < nO; i++) {
        const w = h(1000 + i), sz0 = (0.010 + 0.022 * Math.pow(h(1100 + i), 2.2) * (0.6 + oil)) * Math.sqrt(clamp(W, 0.12, 1)); let p, n;
        if (w < 0.4) { const t = 0.03 + h(1200 + i) * 0.94, s = 0.012 + t * plen, x = (h(1300 + i) * 2 - 1) * 0.97, a = x < 0 ? phi : phi + Math.PI; p = inPt(s, a, Math.abs(x) * coreR(t, a)); n = nrm(s); const e = 0.008 + 0.07 * W * (1 - x * x); p = p.map((c, k) => c + n[k] * e); }
        else if (w < 0.72 || !sup) { const t = 0.04 + h(1200 + i) * 0.94, s = 0.012 + t * plen, a = phi + Math.PI * (1 + h(1300 + i)); p = inPt(s, a, coreR(t, a) * 1.01); }
        else if (w < 0.86) { const s = 0.05 + h(1200 + i) * 0.7, a0 = sep[i % sep.length], a = a0 + 0.16 * Math.sin(s * 9 + a0) + (h(1310 + i) - 0.5) * 0.12; p = inPt(s, a, innR(s, a) * (0.55 + 0.44 * h(1300 + i))); }
        else { const s = 0.05 + h(1200 + i) * 0.75, a = phi + Math.PI * (1 + h(1300 + i)); p = inPt(s, a, innR(s, a) * 0.985); } // superhots sweat oil on the inner wall too
        m4.makeScale(sz0 * (0.8 + h(1400 + i) * 0.6), sz0 * (0.8 + h(1410 + i) * 0.7), sz0 * 0.8); m4.setPosition(p[0], p[1], p[2]); drops.setMatrixAt(i, m4);
        const c = L3(OC[Math.min(3, Math.floor(h(1500 + i) * (1.4 + oil * 2.6)))]); col.setRGB(c[0], c[1], c[2]); drops.setColorAt(i, col);
      }
      grp.add(drops);
    }
    // turn the cut face to the viewer
    const f = M.frame(0), n = nrm(0); const out = new T.Group(); grp.rotation.y = -Math.atan2(n[0], n[2]); out.add(grp);
    return out;
  }

  /* ---------- the view ---------- */
  let cur = null, cv = null;
  const kill = g => g.traverse(o => { if (o.geometry && o.geometry !== seedG) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  function scene(o) {
    const sc = new T.Scene(), a = o.pod, sz = a.P.L, k = new T.DirectionalLight(0xfff0dc, 1.45); k.position.set(-3, 5, 7); const hs = new T.HemisphereLight(0xeef4ff, 0x4a382c, 0.5), rim = new T.DirectionalLight(0xbfe2ff, 0.9); rim.position.set(5, 3, -5); const fill = new T.DirectionalLight(0xffe2c0, 0.5); fill.position.set(6, -1, 5); sc.add(hs, k, rim, fill);
    const L = half(a.P, a.v, o.rp); L.scale.setScalar(sz / 2); const R = D.podLoose(o.mate.P, o.mate.v, o.rp); R.scale.setScalar(o.mate.P.L / 2); const Rg = new T.Group(); Rg.add(R);
    // each pod turns about its own middle
    const mid = g => { g.updateMatrixWorld(true); const b = new T.Box3().setFromObject(g), c = b.getCenter(new T.Vector3()), s = b.getSize(new T.Vector3()); const w = new T.Group(); g.position.sub(c); w.add(g); return { w, s, r: Math.max(s.x, s.z) }; };
    const A = mid(L), B = mid(Rg), gap = 0.08 * Math.max(A.s.y, B.s.y), wA = A.s.x, wB = B.r; A.w.position.x = -(wB + gap) / 2; B.w.position.x = (wA + gap) / 2; B.w.position.y = (A.s.y - B.s.y) / 2 * 0.4; sc.add(A.w, B.w);
    return { sc, A: A.w, B: B.w, w: wA + wB + gap, h: Math.max(A.s.y, B.s.y), d: A.s.z, ry: 0.0, rx: 0.12 };
  }
  function draw() {
    if (!cur || !cv || !cv.width) return; const W = cv.width, H = cv.height, S = cur.S; S.A.rotation.set(S.rx, S.ry - 0.12, 0); S.B.rotation.set(S.rx, S.ry * 1.0 + 0.5, 0);
    const cam = new T.PerspectiveCamera(20, W / H, 0.1, 500), dist = Math.max(S.h / 2, S.w / 2 / (W / H)) * 1.03 / Math.tan(10 * Math.PI / 180) + S.d / 2; cam.position.set(0, 0, dist); cam.lookAt(0, 0, 0); cam.near = dist * 0.3; cam.far = dist * 3; cam.updateProjectionMatrix();
    PLANT3D._pod.renderTo(cv, S.sc, cam);
  }
  function wire() {
    let on = null; const end = () => { on = null; };
    cv.addEventListener('pointerdown', e => { on = [e.clientX, e.clientY]; try { cv.setPointerCapture(e.pointerId); } catch (x) { } });
    cv.addEventListener('pointermove', e => { if (!on || !cur) return; const S = cur.S; S.ry += (e.clientX - on[0]) * 0.012; S.rx = clamp(S.rx + (e.clientY - on[1]) * 0.008, -1.1, 1.1); on = [e.clientX, e.clientY]; if (!cur.raf) cur.raf = requestAnimationFrame(() => { if (cur) { cur.raf = 0; draw(); } }); });
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  }
  // put the view inside el; o = { key, pod: {P, v}, mate: {P, v}, rp }. The same key keeps the picture (and its angle) as the panel redraws.
  function mount(el, o) {
    if (!cv) { cv = document.createElement('canvas'); cv.className = 'podcut3d'; cv.style.cssText = 'display:block;width:100%;touch-action:none;cursor:grab'; wire(); }
    el.innerHTML = ''; el.appendChild(cv); const w = el.clientWidth || 320, h = Math.round(clamp(w * 0.72, 220, 420)), dpr = Math.min(2, window.devicePixelRatio || 1); cv.style.height = h + 'px'; const nw = Math.round(w * dpr), nh = Math.round(h * dpr), same = cur && cur.key === o.key;
    if (cv.width !== nw || cv.height !== nh) { cv.width = nw; cv.height = nh; } else if (same) return true;
    if (!same) { close(); cur = { key: o.key, S: scene(o) }; }
    draw(); return true;
  }
  function close() { if (cur) { if (cur.raf) cancelAnimationFrame(cur.raf); kill(cur.S.sc); cur = null; } }
  window.PODCUT = { mount, close, key: () => cur && cur.key, turn: (ry, rx) => { if (cur) { cur.S.ry = ry; if (rx != null) cur.S.rx = rx; draw(); } } };
})();

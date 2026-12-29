/* Roses and orchids in 3D. Everything is drawn from the traits in p.ph.bloom.t (js/blooms.js) and nothing else, so a crossed flower needs no new art.
 * Load after fruit3d.js and before plant3d.js, which calls BLOOM3D.init with its helpers.
 *   petal colour   one painted sheet per plant (petals side by side in cells), so markings are crisp close up and differ from petal to petal
 *   grow()         the flowers; plant() the leaves, bulbs, canes and roots of orchids (roses grow on plant3d's own clump of stems) */
window.BLOOM3D = { init(X, K) {
  const { T, hash, V, tube, bez, LOWMEM } = X, { blade, skin, bake, ball, M4, mk, mat, L, mx, ss, flat, leafy, stalk, stalkP, fuzz, geo, put, stamens, res, rnd, at0 } = K, BL = window.BLOOM, TAU = Math.PI * 2, UP = V(0, 1, 0), ID = new T.Matrix4();
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, r1 = (v, n) => Math.round(v * n) / n;
  let B = null, LV = 0;

  /* ==================== painting petals ==================== */
  const NZ = 256, noise = (() => { let N = null; return () => { if (N) return N; N = new Float32Array(NZ * NZ); const o = [[8, 0.5], [16, 0.28], [32, 0.16], [64, 0.06]]; // tileable value noise
    for (const [f, a] of o) for (let y = 0; y < NZ; y++) { const gy = y / NZ * f, y0 = gy | 0; let v = gy - y0; v = v * v * (3 - 2 * v); for (let x = 0; x < NZ; x++) { const gx = x / NZ * f, x0 = gx | 0; let u = gx - x0; u = u * u * (3 - 2 * u); const h = (i, j) => hash((i % f) + f * 71, (j % f) + 5); N[y * NZ + x] += a * lerp(lerp(h(x0, y0), h(x0 + 1, y0), u), lerp(h(x0, y0 + 1), h(x0 + 1, y0 + 1), u), v); } }
    return N; }; })();
  const nz = (N, x, y) => N[((y * NZ | 0) & 255) * NZ + ((x * NZ | 0) & 255)];
  const step = (a, b, x) => { x = (x - a) / (b - a); return x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x); };
  // a row of 64 shades from no red pigment to full, over one ground colour
  const pal = (hu, ca, gr) => { const o = new Float32Array(195); for (let i = 0; i <= 64; i++) { const c = BL.pigment(i / 64, hu, ca, gr); for (let k = 0; k < 3; k++) o[i * 3 + k] = c[k]; } return o; };
  /* one petal. q: the colour traits, plus sp (freckles), eye.. All markings follow the veins, which fan out from the foot */
  function cell(D, W, H, x0, w, q, sd) {
    const N = noise(), P = pal(q.hu, q.ca, q.gr), Pc = pal(q.hu, Math.max(q.ca, 0.45 * (q.claw > 0.05 ? 1 : 0)), q.gr + (q.claw > 0.3 ? 0.12 : 0)), Pe = pal(q.eyh, 0.05, 0), Ps = pal(q.an > 0.35 ? clamp(q.hu + 0.06, 0, 1) : q.hu < 0.2 ? 0.2 : q.hu, q.ca * 0.6, 0), Pt = pal(q.shu, 0.1, 0), Pw = q.dip > 0 || q.pli > 0 || q.chi > 0 ? pal(q.hu, q.pli > 0 ? q.ca : 0.05, 0) : P, Pg = q.obk > 0 || q.gre > 0 || q.thr > 0 ? pal(0.45, 0.25, 1) : P, Py = q.gold > 0 ? pal(0.1, 0.72, 0) : P, ox = hash(sd, 1), oy = hash(sd, 2);
    const ns = q.spt > 0 ? Math.round(lerp(15, 6, step(0.55, 1, q.spt))) : q.tes > 0 ? 9 : 0, C = []; for (let j = 0; j < ns * 2; j++) for (let i = 0; i < ns; i++) C.push((i + 0.1 + 0.8 * hash(i + sd * 7, j)) / ns, (j + 0.1 + 0.8 * hash(j + sd * 5, i + 90)) / ns, 0.35 + hash(i * 31 + j, sd + 4) * 0.85);
    for (let y = 0; y < H; y++) {
      const u = 1 - (y + 0.5) / H, fan = 0.55 + 0.45 * u;
      for (let x = 0; x < w; x++) {
        const v = (x + 0.5) / w * 2 - 1, av = v < 0 ? -v : v, n1 = nz(N, v * 0.42 * fan + ox, u * 0.5 + oy), n2 = nz(N, v * 1.7 * fan + oy, u * 0.16 + ox), n3 = nz(N, v * 0.9 + ox * 3, u * 1.9 + oy);
        // veins: main ones from the foot, forking once
        const vx = (v * fan * 6.5 + (n1 - 0.5) * 0.9), d1 = Math.abs(vx - Math.round(vx)), vy = vx * 2 + 0.5, d2 = Math.abs(vy - Math.round(vy)) * 0.5, ln = Math.max(1 - d1 * 7, u > 0.4 ? (1 - d2 * 11) * step(0.35, 0.7, u) * 0.8 : 0), vn = ln > 0 ? ln : 0;
        let a = q.an * (1 + q.grad * (u - 0.45) * 1.35 + (n1 - 0.5) * 0.22), P0 = P, k = 0, Pk = P;
        if (q.claw > 0) { k = q.claw * 1.25 * Math.exp(-u * u * 18 * (1 - q.claw * 0.6)); a *= 1 - Math.min(0.9, k); Pk = Pc; }
        if (q.mid > 0) a *= 1 - q.mid * 0.75 * Math.exp(-v * v * 260) * (1 - u * 0.3); // a pale line down the middle
        if (q.pli > 0) { const e = 1 - Math.min(1 - av, (1 - u) * 1.4) * lerp(3.6, 1.7, q.pli), st = step(0.05, 0.9, e + (n2 - 0.5) * 1.5 + vn * 0.5 - 0.3), hf = u < 0.4 ? vn * (1 - u / 0.4) * 0.6 : 0; P0 = P; a = Math.max(q.an * st, q.an * hf, 0.015); } // stitching: dots and dashes that thicken to the rim
        if (q.haf > 0) { const h = q.haf * step(0.62, 0.12, u) * step(0.3, 0.75, vn + (n3 - 0.5) * 0.4); a = lerp(a * (1 - 0.7 * q.haf * step(0.5, 0.1, u)), 0.72, h * 0.85); } // the veined throat of an iris
        if (q.chi > 0) a = lerp(0.02, 0.74, step(0.46, 0.3, av + (n1 - 0.5) * 0.12)) * (u > 0.04 ? 1 : 0.6);
        if (q.vein > 0) a += vn * q.vein * (q.an < 0.25 ? 0.62 : 0.3) * (q.vein > 0.35 ? 1 : Math.min(1, q.an * 7)) * (1 - 0.35 * av);
        if (q.edge) { const e = 1 - Math.min(1 - av, (1 - u) * 1.6) * 3.2 + (n3 - 0.5) * 0.7, ek = step(0.1, 0.95, e); if (q.edge > 0) a += q.edge * ek * 0.5; else a *= 1 + q.edge * ek * 0.95; }
        if (q.tes > 0) { const s = net(C, ns, (v + 1) / 2, u, 1); a = a * (1 - q.tes * 0.42) + q.tes * 0.4 * (1 - step(0.05, 0.3, s)); }
        if (q.str > 0) { const f = n2 + (n1 - 0.5) * 0.35 - (0.72 - q.str * 0.3); if (f > 0) { const g = step(0, 0.05, f); a = lerp(a, Math.min(0.82, q.an + 0.55), g * (0.75 + 0.25 * n3)); if (g > 0.5 && q.an < 0.4) P0 = Ps; } }
        if (q.spt > 0) { const big = step(0.6, 1, q.spt), s = net(C, ns, (v + 1) / 2 + (n3 - 0.5) * 0.05, u + (n1 - 0.5) * 0.05, 0), rr = (0.12 + q.spt * 0.42) * (big > 0.3 ? 1.12 + (n1 - 0.45) * 1.3 : 0.75 - 0.3 * u), g = 1 - step(rr * 0.8, rr, s); if (g > 0) { a = lerp(a, 0.68 + 0.2 * n1, g); if (g > 0.5) P0 = Ps; } }
        if (q.eye > 0) { let g = 1 - step(q.eye * 0.82, q.eye * 1.12, u + (n2 - 0.5) * 0.16 + av * av * 0.12); if (q.ein) g *= step(q.ein - 0.1, q.ein + 0.06, u); if (g > 0.02) { k = g; Pk = Pe; a = lerp(a, q.eya, g * (0.88 + 0.12 * n3)); } }
        if (q.spl > 0) { const g = step(1.02 - q.spl * 0.42, 1.12 - q.spl * 0.35, u + (n2 - 0.5) * 0.2 + (0.5 - av) * 0.16); if (g > 0) { k = g; Pk = Pt; a = lerp(a, q.san, g); } }
        if (q.dip > 0) { const g = q.dip * step(0.6, 0.76, u + (n2 - 0.5) * 0.18 - av * 0.05); if (g > 0) { k = g; Pk = Pw; a = lerp(a, 0.01, g); } }
        if (q.thr > 0) { const g = 1 - step(0.06 + q.thr * 0.12, 0.2 + q.thr * 0.2, u + av * 0.05); if (g > 0) { const z = g * (0.45 + 0.55 * q.thr); if (z > k * 0.6) { k = Math.max(k, z); Pk = Pg; } a *= 1 - g * 0.9; } }
        if (q.gold > 0 || q.gre > 0) { const w = q.gold > 0 ? 9 : 4.5, e = 1 - Math.min(1 - av, (1 - u) * 1.8) * w + (n3 - 0.5) * 0.8, g = step(0, 0.6, e) * Math.max(q.gold || 0, q.gre || 0); if (g > 0) { k = g; Pk = q.gold > 0 ? Py : Pg; a *= 1 - g * 0.85; } }
        a = a < 0 ? 0 : a > 0.999 ? 0.999 : a; const f = a * 64, i0 = (f | 0) * 3, fr = f - (f | 0), vel = 0.855 * (0.965 + 0.07 * n3) * (1 - 0.045 * vn) * (1 - 0.05 * Math.exp(-v * v * 900) * (1 - u)), o = (y * W + x0 + x) * 4;
        for (let c = 0; c < 3; c++) { let z = P0[i0 + c] + (P0[i0 + 3 + c] - P0[i0 + c]) * fr; if (k > 0) { const z2 = Pk[i0 + c] + (Pk[i0 + 3 + c] - Pk[i0 + c]) * fr; z += (z2 - z) * (k > 1 ? 1 : k); } D[o + c] = z * vel; } D[o + 3] = 255;
      }
    }
  }
  // distance to the nearest spot centre (0), or to the line between two cells (1), in cells
  function net(C, n, x, y, line) { const cx = x * n, cy = y * n, ci = Math.floor(cx), cj = Math.floor(cy); let a = 9, b = 9; for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) { if (i < 0 || j < 0 || i >= n || j >= n * 2) continue; const k = (j * n + i) * 3, dx = C[k] * n - cx, dy = C[k + 1] * n - cy, d = Math.sqrt(dx * dx + dy * dy) / (line ? 1 : C[k + 2]); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return line ? b - a : a; }

  const cache = new Map(), MAXT = LOWMEM ? 14 : 40;
  function keep(key, make) { let m = cache.get(key); if (m) { cache.delete(key); cache.set(key, m); return m; } m = make(); cache.set(key, m); if (cache.size > MAXT) { const [k0, m0] = cache.entries().next().value; cache.delete(k0); if (m0.map) m0.map.dispose(); m0.dispose(); } return m; } // a disposed one still on a plant is simply uploaded again
  const lin = c => L(c.map(v => Math.max(3, v)));
  let stub = null;
  // the petal material for one plant: cells = colour traits per cell. rev: how much paler the back is
  function petalMat(id, cells, q) {
    const cw = [LOWMEM ? 192 : 256, 128, 96, 48, 24][LV], ch = cw * 2, key = 'fp_bl' + id + '.' + cw, wax = q.wax || 0;
    if (cache.has(key)) return [key, keep(key)];
    const make = () => keep(key, () => {
      const cv = document.createElement('canvas'); cv.width = cw * cells.length; cv.height = ch; const g = cv.getContext('2d'), I = g.createImageData(cv.width, ch); cells.forEach((c, i) => cell(I.data, cv.width, ch, i * cw, cw, c, (q.sd || 1) + i * 17)); g.putImageData(I, 0, 0);
      const t = new T.CanvasTexture(cv); t.encoding = T.sRGBEncoding; t.anisotropy = 4; const m = new T.MeshStandardMaterial({ color: 0xffffff, map: t, roughness: wax ? 0.45 : 0.86, vertexColors: true, side: T.DoubleSide, bumpMap: mat('fp_petal').bumpMap, bumpScale: 0.0022 });
      m.userData.flesh = { g: wax ? 0.22 : 0.02, w: q.w == null ? (wax ? 0.6 : 0.8) : q.w, s: wax ? 0.45 : 0.12 }; m.envMapIntensity = 0.5; m.userData.under = q.under; return m; });
    const D = X.dry && X.dry(); if (D) { const lv = LV; D.push(() => { const o = LV; LV = lv; try { return { mat: make() }; } finally { LV = o; } }); D[D.length - 1].key = key; return [key, stub || (stub = new T.MeshStandardMaterial({ vertexColors: true }))]; }
    return [key, make()];
  }
  const underOf = (t, k) => { const a = lin(BL.pigment(t.an, t.hu, t.ca, t.gr)), b = lin(BL.pigment(t.an * (1 - 0.72 * k), t.hu, clamp(t.ca * (1 + 0.2 * k) + 0.06 * k, 0, 1), t.gr)); return [0, 1, 2].map(i => clamp(b[i] / a[i], 0.7, 7)); };
  const recell = (g, c, n) => { const U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, (c + 0.015 + 0.97 * clamp(U.getX(i), 0, 1)) / n, 0.004 + 0.992 * U.getY(i)); return g; };
  // any curved sheet: f(u along, v across -1..1, o) gives a point; front face is the side the across x along direction points to, flip swaps it
  function grid(f, nu, nv, n, flip) {
    const pos = [], uv = [], ao = [], fz = [], idx = [], o = { x: 0, y: 0, z: 0, ao: 1 };
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = i / nu, v = j / nv * 2 - 1; o.ao = 1; f(u, v, o); pos.push(o.x, o.y, o.z); uv.push(j / nv, u); ao.push(o.ao); fz.push(u, j / nv, n == null ? 0.5 : n); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; if (flip) idx.push(a, b, a + 1, b, b + 1, a + 1); else idx.push(a, a + 1, b, b, a + 1, b + 1); }
    return mk(pos, uv, ao, fz, idx);
  }
  // light in a flower: the texture carries the colour, this only shades: warm and deep towards the heart, each petal its own tone
  const shade = (deep, tint) => { const d = tint || [1, 1, 1]; return (t, a, n, o) => { const k = lerp(1 - deep, 1, ss(-0.1, 0.75, t)) * (0.93 + n * 0.12); o[0] = d[0] * k; o[1] = d[1] * k * (1 - deep * 0.05 * (1 - t)); o[2] = d[2] * k * (1 - deep * 0.04 * (1 - t)); }; };

  /* ==================== roses ==================== */
  const NC = 4;
  function roseGeo(t, st, v, side) { // st: 0 tight bud .. 4 blown. side: 0 all petals, 1 / 2 one half of a split flower
    const np0 = Math.round(t.np), fine = clamp(0.35 + t.sz * 0.6 - t.cl * 0.025, 0.5, 1), cap = [130, 80, 46, 24, 12][LV] * (t.cl > 4 ? 0.6 : 1), n = Math.min(np0, Math.round(cap)), hc = t.hc, qu = t.qu, cup = t.cup, op = st / 4, single = np0 < 9, q0 = single ? 1 : np0 < 20 ? 0.5 : np0 < 32 ? 0.22 : 0;
    const key = 'rs' + [n, r1(hc, 4), r1(qu, 3), r1(cup, 4), r1(t.ruf, 3), r1(t.pt, 3), st, v, side, r1(fine, 8), r1(t.prol, 1), t.gr > 0.5 ? 1 : 0].join();
    return geo(key, () => {
      const list = [], more = np0 / n, petalAt = (i, N, q, sc, y00) => {
        const sd = v * 211 + i * 7 + (sc < 1 ? 5000 : 0), j = k => hash(sd, k) - 0.5, th = single ? (i + j(1) * 0.16) / N * TAU : i * 2.399963 + j(1) * 0.35;
        if (side && (Math.sin(th + v) > 0) !== (side === 1)) return;
        const kO = ss((1 - q) * 0.5, (1 - q) * 0.5 + 0.55, op), blown = Math.max(0, op - 0.75) * 4, inQ = qu > 0.35 && q < 0.72 && !single;
        const fHC = lerp(0.05, 1.28, Math.pow(q, 1.25)), fCup = lerp(0.12, 0.8, q), fFlat = lerp(0.42, 1.2, Math.pow(q, 0.7)); let f = lerp(lerp(fHC, fFlat, clamp(qu * 0.8 + (1 - hc) * 0.25, 0, 1)), fCup, cup * 0.75); if (single) f = lerp(1.2, 0.8, cup); f += j(2) * 0.14;
        const ph = lerp(0.04 + 0.07 * q, f * (1 + blown * 0.18), kO), cu = cup * 0.55 + (1 - kO) * 0.2 + (single ? 0.1 : 0.12), p0 = ph * (1 + cu * 0.7), p1 = ph * (1 - cu * 0.9), rf = kO * (single ? 0.12 : lerp(0.2, 1.15, q) * lerp(0.35, 1, hc) * (1 - cup * 0.55)) + blown * 0.3 * q;
        const Lp = sc * (single ? 0.98 : lerp(lerp(0.74, 0.46, clamp(qu + (1 - hc) * 0.3, 0, 1)), 1.02, Math.pow(q, 0.8))) * (1 + j(3) * 0.12), Wd = sc * (single ? 0.52 : lerp(inQ ? 0.3 : 0.4, 0.6, q) * (np0 > 60 ? 0.86 : 1) * Math.min(1.35, Math.sqrt(more))) * (1 + j(4) * 0.14), r00 = sc * lerp(0.012, 0.15, q), y0 = (y00 || 0) + sc * lerp(0.09, 0, q);
        const qa = (i % 4) / 4 * TAU + 0.6 + v, qr = inQ ? sc * lerp(0.2, 0.1, q) * (0.4 + 0.6 * kO) : 0, cx = Math.cos(qa) * qr, cz = Math.sin(qa) * qr, flatK = q * kO, roll = kO * lerp(0.15, 1, q) * (0.35 + hc * 0.65), cs = Math.cos(th), sn = Math.sin(th), nu = res((LV ? 9 : 13) * fine, 3), nv = res((LV ? 8 : 12) * fine, 3), tip = single ? 0.42 : lerp(0.3, 0.5, t.pt);
        const C = []; { let r = r00, y = 0; C.push([r, y, p0]); for (let k = 1; k <= 24; k++) { const s = k / 24, a = lerp(p0, p1, s) + rf * ss(0.5, 1, s) * 1.15; r += Math.sin(a) * Lp / 24; y += Math.cos(a) * Lp / 24; C.push([r, y, a]); } }
        const g = grid((u0, vv, o) => {
          const av = Math.abs(vv), s = (1 - Math.pow(1 - u0, 1.25)) * (1 - tip * (1 - Math.sqrt(1 - 0.97 * vv * vv))), k = Math.min(23, s * 24 | 0), e = s * 24 - k, r = lerp(C[k][0], C[k + 1][0], e), y = lerp(C[k][1], C[k + 1][1], e), an = lerp(C[k][2], C[k + 1][2], e);
          const w = Wd * (0.3 + 0.7 * ss(-0.05, 0.6, s)) * (1 - 0.16 * ss(0.6, 1, s)) * (1 + (t.gr > 0.5 ? 0.12 * Math.sin(s * 40) * av : 0)), Rw = lerp(Math.max(0.05 * sc, r * 1.05 + 0.02), 1.7 * sc, flatK * 0.72), a = clamp(vv * w / Rw, -2.9, 2.9);
          const nt = (single || np0 < 20 ? 0.13 : 0.04) * ss(0.7, 1, s) * Math.pow(Math.max(0, 1 - av * 2.2), 1.5) * sc, back = roll * (0.16 * ss(0.5, 1, av) * ss(0.25, 0.9, s) + t.pt * 0.2 * av * av * ss(0.55, 1, s)) * sc, rl = t.ruf * 0.075 * sc * ss(0.35, 1, s) * (0.35 + av) * Math.sin(vv * 7.5 + s * 5 + sd) + j(5) * 0.05 * sc * Math.sin(s * 5 + vv * 3);
          const rad = r - Rw * (1 - Math.cos(a)) + a * 0.018 * sc + back * Math.cos(an) + rl * Math.cos(an) - nt * Math.sin(an), tx = -Rw * Math.sin(a); o.y = y0 + y - back * Math.sin(an) - rl * Math.sin(an) - nt * Math.cos(an);
          o.x = cx + cs * rad - sn * -tx; o.z = cz + sn * rad + cs * -tx; const dep = single ? 0.12 : 0.5 * (1 - 0.5 * q); o.ao = 1 - dep * Math.pow(1 - s, 1.3) - (kO < 0.5 ? 0.06 : 0);
        }, nu, nv, hash(sd, 9)); list.push([recell(g, i % NC, NC), null, hash(sd, 9)]);
      };
      for (let i = 0; i < n; i++) petalAt(i, n, single ? 1 : lerp(q0, 1, n > 1 ? Math.pow(i / (n - 1), 0.85) : 1), 1, 0);
      if (t.prol > 0.5 && st > 1) for (let i = 0; i < Math.min(26, n); i++) petalAt(i, 26, i / 25, 0.5, 0.62);
      return bake(list.length ? list : [[ball(4, 3), new T.Matrix4().makeScale(1e-4, 1e-4, 1e-4)]]);
    });
  }
  // which way round: colours of one rose at one age (0 fresh .. 2 old)
  const spec = (t, o) => Object.assign({ shu: t.lhu == null ? t.hu : t.lhu, san: t.lan || 0 }, t, o);
  function roseCol(t, age, half) {
    const c = Object.assign({}, t); if (t.age > 0.2) { const k = age / 2; c.an = lerp(t.an, 0.78, Math.pow(k, 1.2) * t.age); c.ca = lerp(t.ca, t.ca * 0.35, k * t.age); c.hu = lerp(t.hu, 0.45, k); } if (half) { if (t.half > 0) { c.an = clamp(t.half, 0, 0.95); c.hu = clamp(t.hu * 0.6 + 0.2, 0, 1); c.ca = t.ca * 0.4; } else { c.an = 0.05; c.ca = 0.25; } }
    return c;
  }
  const cid = t => ['an', 'hu', 'ca', 'gr', 'eye', 'eya', 'eyh', 'edge', 'str', 'vein', 'spt', 'grad', 'rev', 'tes', 'claw', 'lan', 'lhu', 'lca', 'spl', 'mid', 'pli', 'haf', 'chi', 'dip', 'thr', 'gold', 'gre', 'fan', 'fhu', 'fca', 'kan', 'khu', 'kca', 'half'].map(k => t[k] == null ? '' : Math.round(t[k] * 50)).join('.');
  function roseMat(t, sd, age, half) { const c = roseCol(t, age, half); if (LV > 2) { c.str = c.str > 0.4 ? c.str : 0; c.vein = 0; } return petalMat('r' + sd % 97 + '.' + cid(c), [0, 1, 2, 3].map(i => spec(c, { an: clamp(c.an * (1 + (i - 1.5) * 0.035), 0, 1) })), { sd: sd % 97, under: underOf(c, c.rev) }); }

  const thorn = () => geo('thorn', () => { const g = tube([V(0, 0, -0.1), V(0, 0.04, 0.45), V(0, -0.12, 0.85), V(0, -0.34, 1.12)], 0.42, 0.02, LV > 1 ? 4 : 7), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const z = P.getZ(i); P.setY(i, P.getY(i) * (z < 0.3 ? 1.5 : 1)); P.setX(i, P.getX(i) * 0.55); } g.computeVertexNormals(); return bake([[g, null, 0.5]]); });
  function thorns(c, t) {
    if (t.th < 0.06 || LV > 2) return; const pt = (a => (u, v, n, o) => mx(o, a[0], a[1], ss(0.1, 0.9, u) * 0.8 + n * 0.2))([L([124, 70, 52]), L([168, 96, 60])]), g = thorn(); let k = 0;
    for (const s of c.shoots) { if (!s.c || (s.r0 || 0) < 0.08) continue; const len = s.c.getLength(), n = Math.min(LV ? 10 : 26, Math.round(len * 0.42 * t.th)); for (let i = 0; i < n; i++) { k++; const u = (i + 0.2 + hash(k, 31) * 0.6) / n; if (u > 0.93) continue; const P = s.c.getPointAt(u), tg = s.c.getTangentAt(u), a = hash(k, 32) * TAU; let o = new T.Vector3().crossVectors(tg, Math.abs(tg.y) > 0.9 ? V(1, 0, 0) : UP).normalize().applyAxisAngle(tg, a); const r = lerp(s.r0, s.r1 || s.r0 * 0.4, u), z = clamp(0.36 + s.r0 * 0.5, 0.3, 0.75) * (0.5 + hash(k, 33) * 0.7) * (1 - u * 0.35); B.add('fp_seed', mat('fp_seed'), null, g, M4(P.clone().addScaledVector(o, r * 0.75), tg, o, z), pt); } }
  }
  const sepalG = (st, v, moss) => geo('rsep' + st + v + moss, () => { const l = []; for (let k = 0; k < 5; k++) { const a = (k + (hash(v * 9 + k, 3) - 0.5) * 0.2) / 5 * TAU, e = [1.42, 1.1, 0.25, -0.5, -0.9][st], d = V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)), up = V(-Math.cos(a) * Math.sin(e), Math.cos(e), -Math.sin(a) * Math.sin(e)); l.push([blade({ w: u => (u < 0.55 ? 0.17 * Math.sqrt(Math.max(0.12, Math.sin(Math.PI * (0.18 + u * 1.1)))) : 0.075 * (1.2 - u) + (u > 0.8 ? 0.02 : 0)), L: 0.7 + hash(v * 9 + k, 4) * 0.2, bend: st < 2 ? -0.25 : 0.5, cup: 0.2, nu: 8, nv: 4 }), M4(V(Math.cos(a) * 0.1, -0.03, Math.sin(a) * 0.1), d, up, 1), hash(k, v + 5)]); } return bake(l); });
  const hipG = () => geo('rhip', () => skin((u, a, o) => { const r = 0.13 * Math.sqrt(Math.sin(Math.PI * clamp(0.12 + u * 0.8, 0, 1))); o.x = Math.cos(a) * r; o.z = Math.sin(a) * r; o.y = 0.03 - 0.27 * u; }, res(7, 3), res(12, 5)));
  function rose(c, P, dir, t, st, z, i, sd, age) {
    const v = i % (LV ? 2 : 4), M = M4(P, dir, V(Math.cos(i * 2.4), 0, Math.sin(i * 2.4)), z), deep = t.np > 20 ? 0.4 : 0.2, green = leafy(0, [70, 112, 50], [120, 156, 84]);
    for (const h of t.half ? [1, 2] : [0]) { const [k, m] = roseMat(t, sd, t.age > 0.2 ? age : 0, h === 2); B.add(k, m, null, roseGeo(t, st, v, h), M, shade(deep)); }
    const moss = t.moss > 0.4 ? 1 : 0, sg = sepalG(st, v % 2, moss), out = [['fp_leaf', sg, green], ['fp_leaf', hipG(), green]];
    if (st > 1 && t.np < 24 && !(t.gr > 0.5)) { const nn = LV > 2 ? 14 : LV ? 40 : 80, a = 0.02, [f, an] = [0, 1].map(e => geo('rst' + v + e, () => stamens(nn, 0.05, 0.24, 0.2, a, v * 37, 0.007)[e] || at)); if (f && f.index) out.push(['fp_dust', f, flat([214, 190, 96])]); out.push(['fp_dust', an, flat(age > 1 ? [140, 96, 40] : [206, 158, 40], 0.4)]); out.push(['fp_seed', geo('rpis' + v, () => { const l = []; for (let k = 0; k < 14; k++) { const a1 = k * 2.4, r = 0.05 * Math.sqrt(k / 14); l.push([ball(5, 4), new T.Matrix4().makeScale(0.016, 0.05, 0.016).setPosition(Math.cos(a1) * r, 0.09, Math.sin(a1) * r), hash(k, 3)]); } return bake(l); }), flat([170, 176, 96])]); }
    else if (st > 2 && t.qu > 0.7) out.push(['fp_leaf', geo('rbtn', () => { const l = []; for (let k = 0; k < 12; k++) { const a = k * 2.4, e = 1.3 - k * 0.05; l.push([blade({ w: u => 0.05 * rnd(u, 0.3), L: 0.13, bend: -1.6, cup: 0.4, nu: 4, nv: 2 }), M4(V(Math.cos(a) * 0.035, 0.2, Math.sin(a) * 0.035), V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)), V(-Math.cos(a), 0.3, -Math.sin(a)), 1), hash(k, 8)]); } return bake(l); }), leafy(0, [128, 152, 78], [170, 184, 120])]);
    if (moss && LV < 3) out.push(['fp_hair', geo('rmoss' + st + v % 2, () => bake([[fuzz(sg, LV ? 500 : 1500, 0.11, 0.008, { both: 1, lie: 0.15, sd: 3 }), null], [fuzz(hipG(), LV ? 200 : 500, 0.1, 0.008, { lie: 0.1, sd: 5 }), null]])), (a => (u, w, n, o) => mx(o, a[0], a[1], ss(0.5, 1, u) * n * 1.4))([L([110, 140, 64]), L([150, 84, 60])])]);
    put(out, M);
  }
  function growRose(c) {
    const { p, S, R, tips, H, F } = c, b = BL.of(p, S), t = b.t, sd = Math.floor((p.ph.seed || 0.5) * 9973), ripe = c.fruiting ? p.ripe || 0 : 0, pre = c.fruiting ? 1 : clamp((p.stageH || 0) / 24 / (S.photo.setDays || 12), 0.05, 1); thorns(c, t);
    const top = tips.filter(q => q.c && q.c.getPoint(1).y > H * 0.35).sort((a, d) => d.c.getPoint(1).y - a.c.getPoint(1).y), n = clamp(Math.round(top.length * 0.75), 1, LV > 2 ? 9 : 16), z0 = F.size * 0.5, sp = t.moss > 0.4 ? [70, 0.13, [128, 130, 70], 0.1] : [16, 0.05, [170, 150, 90], 0.1], sc = stalkP([92, 134, 60], t.lred > 0.4 ? [130, 62, 56] : [120, 100, 60]);
    let id = 0; const small = z0 / 4.2;
    for (let i = 0; i < Math.min(n, top.length); i++) {
      const tp = top[i], A = tp.c.getPoint(1), tg = tp.c.getTangent(1).lerp(UP, 0.5).normalize(), nc = Math.max(1, Math.round(t.cl * (0.7 + R(711, i) * 0.6))), L0 = (nc > 1 ? 2.5 : 5.5) * (0.8 + R(712, i) * 0.6) * Math.sqrt(small) * lerp(0.4, 1, pre), E = A.clone().addScaledVector(tg, L0);
      const ph = R(713, i) * 0.7; stalk([A, A.clone().lerp(E, 0.5), E], 0.17 * Math.sqrt(small) + 0.03, 0.13 * Math.sqrt(small), sc, 6, nc > 1 ? null : sp);
      for (let k = 0; k < Math.min(nc, LV > 2 ? 5 : 12); k++) {
        id++; const a = k * 2.39996 + R(714, i) * 6, q = Math.sqrt(k / Math.max(1, nc)), kk = clamp(c.fruiting ? 0.18 + ripe * 0.95 - ph * 0.55 - (nc > 1 ? q * 0.4 : 0) : pre * 0.12 - ph * 0.1, 0, 1), st = Math.round(kk * 4), z = z0 * (0.9 + R(715, id) * 0.2) * (st ? 1 : lerp(0.45, 0.8, c.fruiting ? 1 : pre)), age = kk > 0.8 ? 2 : kk > 0.45 ? 1 : 0;
        let P = E, d = tg.clone().add(V((R(716, id) - 0.5) * 0.5, 0, (R(717, id) - 0.5) * 0.5)); if (st > 2) d.add(V(Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35)); d.normalize();
        if (nc > 1) { const rr = z0 * 1.3 * Math.sqrt(k) * (0.92 + R(718, id) * 0.16), sL = z0 * (2.1 + q * 0.2 + (R(719, id) - 0.5) * 0.7); P = E.clone().addScaledVector(tg, sL).add(V(Math.cos(a) * rr, 0, Math.sin(a) * rr)); d.add(V(Math.cos(a) * q * 0.8, 0, Math.sin(a) * q * 0.8)).normalize(); const Pb = P.clone().addScaledVector(d, -z * 0.24); stalk(bez(E, E.clone().addScaledVector(tg, sL * 0.45), Pb.clone().addScaledVector(d, -sL * 0.3), Pb).getPoints(LV > 2 ? 2 : 6), 0.1 * Math.sqrt(small) + 0.02, 0.08 * Math.sqrt(small) + 0.015, sc, 5, sp); }
        else P = E.clone().addScaledVector(d, z * 0.24);
        rose(c, P, d, t, st, z, id, sd, age);
      }
    }
    if (c.fruiting && ripe > 0.75 && LV < 3 && t.np > 8) { const [k, m] = roseMat(t, sd, 2, 0), g = geo('rfall', () => recell(blade({ w: u => 0.5 * (0.35 + 0.65 * ss(0, 0.6, u)) * rnd(u, 0.6), L: 1, bend: -0.7, cup: 0.35, nu: 7, nv: 6 }), 1, NC)); for (let i = 0; i < 5; i++) { const a = R(720, i) * TAU, r = c.potR * (0.25 + 0.5 * R(721, i)); B.add(k, m, null, g, M4(V(Math.cos(a) * r, 0.25, Math.sin(a) * r), V(Math.cos(a * 3), 0.05, Math.sin(a * 3)), UP, z0 * 0.8), shade(0.1)); } }
  }

  /* ==================== orchids: the flower ====================
   * Faces +z with its top at +y, about 1 long from heart to petal tip. Cells: 0 sepals, 1 and 2 petals, 3 lip. */
  const sh = (W, p, k, base) => u => W * Math.max(base ? base * (1 - u) : 0, Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(clamp(u, 0, 1), p))), k));
  const PHY = { // per kind: s sepal [half width, length], p petal [half width, length, angle from the top], ls angle of the lower sepals, e lean forward
    phal: { s: [0.33, 0.94], p: [0.52, 0.98, 1.42], ls: 2.45, sp: [0.72, 0.6], pp: [0.62, 0.42], e: 0.05, r: 1 }, catt: { s: [0.2, 1.05], p: [0.48, 1.05, 1.15], ls: 2.35, sp: [0.8, 0.75], pp: [0.62, 0.6], e: 0.08, r: 1 }, paph: { s: [0.5, 0.9], p: [0.17, 1.12, 1.72], ls: Math.PI, sp: [0.7, 0.55], pp: [0.75, 0.55], e: 0.12, r: 1 },
    vand: { s: [0.4, 0.86], p: [0.38, 0.84, 1.25], ls: 2.45, sp: [0.58, 0.5], pp: [0.52, 0.45], e: 0.08, r: 1 }, onci: { s: [0.1, 0.46], p: [0.14, 0.46, 1.1], ls: 2.2, sp: [0.7, 0.7], pp: [0.7, 0.6], e: 0, r: 1 }, dend: { s: [0.27, 0.95], p: [0.38, 0.95, 1.25], ls: 2.35, sp: [0.7, 0.65], pp: [0.7, 0.55], e: 0.12, r: 1 },
    cymb: { s: [0.27, 1], p: [0.25, 0.96, 1.05], ls: 2.2, sp: [0.8, 0.6], pp: [0.8, 0.62], e: 0.2, r: 1 }, drac: { s: [0.52, 2.1], p: [0.05, 0.14, 0.9], ls: 2.09, e: 0.32, r: 1 } };
  const dirA = (a, e) => V(Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), Math.sin(e));
  function orchGeo(kind, t, v, op) { // -> { pet, wax, extra parts }
    const k0 = 'or' + kind + [r1(t.pw, 6), r1(t.pru, 4), r1(t.rfx, 3), r1(t.twi, 2), r1(t.lsz, 5), r1(t.lruf, 3), r1(t.pel, 1), v, op].join(), Y = PHY[kind], j = (i, k) => hash(v * 77 + i * 13, k) - 0.5, cl = op === 1 ? 1 : 0, bk = t.rfx * 0.5;
    return { pet: geo(k0, () => {
      const l = [], add = (g, c, m, i) => l.push([recell(g, c, NC), m, hash(v * 31 + i, 6)]), nu = LV ? 14 : 28, nv = LV ? 8 : 14, el = cl ? 0.85 : 0;
      const part = (a, w, L1, c, i, q) => { const e = Y.e + el + (q.e || 0) + j(i, 1) * 0.12; add(blade(Object.assign({ w, L: L1 * (1 + j(i, 2) * 0.05), s: v * 5 + i * 3, nu, nv, ao: 0.62, bend: bk + 0.12 + (cl ? -0.7 : 0) + j(i, 3) * 0.2 }, q)), c, M4(V(Math.sin(a) * 0.035, Math.cos(a) * 0.035, q.z || 0), dirA(a + j(i, 4) * 0.06, e), V(0, 0, 1), 1), i); };
      if (kind === 'drac') { // three hairy sepals joined into a dish, each drawn out into a long tail
        const w = u => u < 0.42 ? 0.62 * Math.sqrt(1 - Math.pow(Math.max(0, u - 0.12) / 0.32, 2) * 0.9) * (0.75 + 0.25 * ss(0, 0.15, u)) : 0.62 * 0.315 * Math.pow(1 - (u - 0.42) / 0.58, 2.2) + 0.018; for (const [a, i] of [[0, 0], [Y.ls, 1], [-Y.ls, 2]]) part(a, u => w(u) * (u > 0.4 ? 1 : 1), 2.1, 0, i, { cup: 0.12, bend: 0.5 + j(i, 3) * 0.5, bp: 1.4, nu: LV ? 16 : 26, nv, z: -0.05 });
        const n = LV ? 10 : 20; add(grid((u, x, o) => { const a = x * 1.9, r = 0.05 + 0.27 * u * t.lsz * (1 - 0.12 * x * x); o.x = Math.sin(a) * r; o.y = -0.16 - Math.cos(a) * r * 0.75; o.z = 0.24 + 0.07 * Math.sin(u * Math.PI) + 0.018 * Math.cos(a * 13) * u - 0.05 * u * u; o.ao = 0.75 + 0.25 * u; }, res(8, 3), res(n * 2, 8), 0.7), 3, null, 9); // the mouth: a gilled fan like the underside of a mushroom
      } else {
        const sw = sh(Y.s[0], Y.sp[0], Y.sp[1], 0.3), pel = t.pel > 0.5, P = Y.p, pw = sh(P[0] * (kind === 'paph' ? 0.6 + 0.4 * t.pw : t.pw), Y.pp[0], Y.pp[1], 0.32), pf = { cup: kind === 'cymb' ? 0.12 : -0.06, ruf: t.pru * (kind === 'catt' ? 2.2 : 1.5), twist: t.twi * 2.2 + (kind === 'paph' ? 0.35 : 0) };
        if (kind === 'paph') { part(0, sw, Y.s[1], 0, 0, { cup: 0.2, fold: -0.08, bend: -0.2 + bk, ruf: t.pru }); part(Math.PI, sh(0.34, 0.6, 0.6, 0.3), 0.72, 0, 1, { cup: 0.15, z: -0.06, bend: -0.1 }); }
        else { part(0, sw, Y.s[1], 0, 0, { cup: 0.08, ruf: t.pru * 0.4, z: -0.03 }); for (const s of [1, -1]) part(s * Y.ls, sw, Y.s[1] * 0.98, 0, 1 + (s > 0 ? 1 : 0), { cup: 0.08, ruf: t.pru * 0.4, z: -0.03, twist: s * 0.12 }); }
        for (const s of [1, -1]) part(s * P[2], pel ? sh(P[0] * 0.62, 0.8, 0.6, 0.3) : pw, P[1] * (pel ? 0.72 : 1), pel ? 3 : s > 0 ? 1 : 2, 3 + (s > 0 ? 1 : 0), Object.assign({}, pf, { twist: s * pf.twist, ruf: pel ? 1 + t.lruf * 2 : pf.ruf, z: 0.02, e: pel ? 0.35 : kind === 'cymb' ? 0.14 : 0 }));
        const Z = t.lsz; // the lip
        if (kind === 'catt' || kind === 'dend') { const F = kind === 'catt' ? [0.13, 0.5, 0.95, 0.42] : [0.12, 0.34, 0.62, 0.2], s0 = v * 3; add(grid((u, x, o) => { const A = lerp(2.85, 2.25, u), a = x * A, fl = Math.pow(u, 2.4), rf = t.lruf * Math.pow(u, 5) * 0.12, r = (F[0] + F[1] * fl) * lerp(1, Z, u) + rf * Math.sin(x * 17 + s0) + 0.02 * Math.sin(u * 3); o.x = Math.sin(a) * r * 1.06; o.y = -0.02 - Math.cos(a) * r - F[3] * Math.pow(u, 2.2) * (1 - 0.4 * x * x) * Z; o.z = 0.02 + F[2] * (u - 0.32 * Math.pow(u, 4) * (1.25 - x * x)) * lerp(1, Z, 0.5) + rf * Math.cos(x * 13 + s0) * 1.2; o.ao = 0.55 + 0.45 * u; }, res(LV ? 14 : 20, 5), res(LV ? 26 : 44, 8), 0.6, true), 3, null, 8); }
        else if (kind === 'paph') add(skin((u, a, o) => { const f = Math.cos(a), y = u, r = 0.215 * (1 + 0.28 * Math.sin(Math.PI * Math.pow(y, 0.85))) * Math.sqrt(Math.max(0, 1 - Math.pow(y, 5))) * Z * (1 - 0.18 * Math.exp(-y * 16)), lip = (1 - ss(0, 0.25, u)); o.x = Math.sin(a) * r; o.z = 0.27 + f * r * 0.92 + 0.1 * y; o.y = -0.02 - 0.7 * y * Z + lip * (0.05 * f + 0.05 * Math.pow(Math.abs(Math.sin(a)), 3)); o.ao = 0.75 + 0.25 * y; }, res(LV ? 14 : 22, 5), res(LV ? 20 : 34, 8), 1, 1, true), 3, null, 8);
        else if (kind === 'onci') { const w = u => (u < 0.22 ? 0.1 + u * 0.35 : 0.18 + 0.52 * Math.pow(Math.sin(Math.PI * clamp((u - 0.2) / 0.86, 0, 1)), 0.55)) * Z * 0.82; add(blade({ w, L: 0.92 * Z, notch: 0.3, ruf: 0.25 + t.lruf, bend: 0.5, bp: 0.6, cup: -0.08, s: v * 5, nu, nv: 20, ao: 0.7 }), 3, M4(V(0, -0.03, 0.08), V(0, -0.86, 0.5).normalize(), V(0, 0.45, 0.9), 1), 8); for (const s of [1, -1]) add(blade({ w: sh(0.1, 0.8, 0.6, 0.3), L: 0.2, bend: 0.2, nu: 5, nv: 4 }), 3, M4(V(s * 0.05, -0.04, 0.08), V(s, 0.15, 0.3).normalize(), V(0, 0, 1), 1), 9); }
        else { const m = { phal: [0.21, 0.5, 0.5], vand: [0.13, 0.38, 0.7], cymb: [0.24, 0.6, 1.5] }[kind], mid = kind === 'phal' ? u => m[0] * Z * (u < 0.7 ? 0.35 + 0.65 * ss(0.1, 0.66, u) : 1 - ss(0.68, 1, u) * 0.86) : sh(m[0] * Z, 1.15, 0.6, 0.4);
          add(blade({ w: mid, L: m[1] * Z, bend: m[2], cup: 0.18, fold: -0.1, ruf: t.lruf * 2 + (kind === 'cymb' ? 0.8 : 0), s: v, nu: 10, nv: 8, ao: 0.7 }), 3, M4(V(0, -0.07, 0.1), V(0, -0.55, 0.85).normalize(), V(0, 0.85, 0.5), 1), 8);
          for (const s of [1, -1]) add(blade({ w: sh((kind === 'cymb' ? 0.17 : 0.15) * Z, 0.9, 0.55, 0.45), L: (kind === 'cymb' ? 0.42 : 0.36) * Z, bend: -0.9, cup: 0.25, nu: 8, nv: 6, ao: 0.7 }), 3, M4(V(s * 0.05, -0.05, 0.1), V(s * 0.62, kind === 'cymb' ? 0.1 : 0.3, 0.72).normalize(), V(-s * 0.7, 0.2, 0.55), 1), 9); }
      }
      return bake(l); }),
    wax: geo('ow' + kind + r1(t.lsz, 5) + v, () => { // column and cap, callus, tendrils, eyes: n tells them apart (0 column, 1 cap, 0.5 callus)
      const l = [], col = (pts, a, b) => l.push([skin((u, g, o) => { const i = Math.min(pts.length - 2, u * (pts.length - 1) | 0), e = u * (pts.length - 1) - i, r = lerp(a, b, u) * Math.sqrt(Math.sin(Math.PI * clamp(0.12 + u * 0.82, 0, 1))); o.x = Math.cos(g) * r; o.y = lerp(pts[i][0], pts[i + 1][0], e) + Math.sin(g) * r; o.z = lerp(pts[i][1], pts[i + 1][1], e); }, res(8, 3), res(10, 5)), null, 0]), cap = (y, z, r) => l.push([ball(res(12, 5), res(8, 4)), new T.Matrix4().makeScale(r, r * 0.85, r * 0.9).setPosition(0, y, z), 1]);
      if (kind === 'paph') { l.push([blade({ w: sh(0.13, 0.7, 0.45, 0.4), L: 0.22, bend: 0.5, cup: -0.35, notch: 0.05, nu: 7, nv: 6 }), M4(V(0, 0.1, 0.2), V(0, -0.75, 0.6).normalize(), V(0, 0.6, 0.8), 1), 0.5]); return bake(l); }
      if (kind === 'drac') { col([[0.06, 0], [0.1, 0.16], [0.02, 0.26]], 0.05, 0.05); cap(0.0, 0.28, 0.045); for (const s of [1, -1]) l.push([ball(res(10, 5), res(8, 4)), new T.Matrix4().makeScale(0.036, 0.05, 0.03).setPosition(s * 0.105, 0.1, 0.17), 0.25]); return bake(l); }
      const cl = { phal: [[0, 0], [0.03, 0.12], [0.02, 0.2]], catt: [[0, 0], [0.03, 0.2], [-0.01, 0.36]], vand: [[0, 0], [0.02, 0.08], [0.01, 0.14]], onci: [[0.02, 0], [0.05, 0.09], [0.04, 0.13]], dend: [[0, 0], [0.02, 0.08], [0, 0.15]], cymb: [[0.02, 0], [0.09, 0.2], [0.03, 0.4]] }[kind], r = kind === 'onci' ? 0.045 : 0.065; col(cl, r, r * 0.95); const e = cl[cl.length - 1]; cap(e[0], e[1] + 0.012, r * 0.72);
      if (kind === 'phal' || kind === 'vand' || kind === 'cymb') for (const s of [1, -1]) l.push([ball(res(8, 4), res(6, 3)), new T.Matrix4().makeScale(0.026, 0.024, 0.05).setPosition(s * 0.03, -0.06, 0.18), 0.5]);
      if (kind === 'onci') for (let k = 0; k < 9; k++) l.push([ball(5, 4), new T.Matrix4().makeScale(0.03, 0.026, 0.035).setPosition(((k % 3) - 1) * 0.045, -0.07 - (k / 3 | 0) * 0.045, 0.13 + (k / 3 | 0) * 0.02), 0.5]);
      if (kind === 'phal' && LV < 3) for (const s of [1, -1]) { const y = -0.07 - 0.36 * t.lsz, z = 0.1 + 0.29 * t.lsz; l.push([tube([V(s * 0.01, y, z), V(s * 0.06, y - 0.1, z + 0.02), V(s * 0.14, y - 0.09, z - 0.04), V(s * 0.13, y - 0.01, z - 0.07)], 0.013, 0.004, LV ? 4 : 6), null, 0.6]); }
      return bake(l); }) };
  }
  const budG = kind => geo('obud' + kind, () => skin((u, a, o) => { const r = 0.2 * Math.pow(Math.sin(Math.PI * clamp(0.04 + u * 0.96, 0, 1)), 0.7) * (1 + 0.05 * Math.cos(a * 3)); o.x = Math.cos(a) * r; o.z = Math.sin(a) * r; o.y = 0.62 * u; }, res(9, 4), res(12, 6)));
  const LIP = { cymb: { spt: 0.42, eye: 0 }, dend: { eye: 0.5, eya: 0.95, eyh: 0.55, claw: 0 }, onci: { spt: 0, eye: 0.16, eya: 0.6, eyh: 0.2 }, drac: { vein: 1, claw: 0 }, paph: { vein: 0.3, claw: 0.1 }, catt: { claw: 0.5, vein: 0.4 }, phal: { claw: 0.45, vein: 0.25 }, vand: { claw: 0.1 } };
  function orchMat(kind, t, sd) {
    const c = Object.assign({}, t); if (kind === 'phal') c.claw = t.claw * 0.4; const lipQ = Object.assign(spec(c), { an: t.lan, hu: t.lhu, ca: t.lca, gr: 0, str: 0, spt: t.spt > 0.6 ? 0.35 : 0, vein: 0.2, tes: 0, spl: 0, eye: 0, edge: 0, grad: 0.25 }, LIP[kind]); if (t.lan < 0.05) lipQ.eye = 0;
    const sep = spec(c, { spl: 0, an: c.an * (kind === 'catt' ? 0.92 : 1), gr: kind === 'paph' ? clamp(c.gr + 0.1, 0, 1) : c.gr, spt: kind === 'drac' ? 0.62 : c.spt, edge: kind === 'paph' && c.gr > 0.3 ? -0.9 : c.edge }), pet = spec(c, kind === 'paph' ? { gr: c.gr * 0.85, vein: c.vein * 0.3 } : {}); if (kind === 'drac') { sep.claw = 0.6; sep.vein = 0.4; }
    return petalMat(kind + sd % 97 + '.' + cid(c), [sep, pet, Object.assign({}, pet), lipQ], { sd: sd % 97, under: underOf(c, Math.max(0.25, c.rev)), wax: /cymb|paph|phal|vand/.test(kind), w: kind === 'paph' ? 0.2 : null });
  }
  function orchFl(c, P, face, up, z, i, op) { // op 0 bud, 1 opening, 2 open
    const { kind, t, sd } = c, v = i % (LV ? 2 : 4), M = M4(P, up, face, z), green = L([134, 158, 90]), body = lin(BL.pigment(t.an * 0.75, t.hu, t.ca, clamp(t.gr + 0.25, 0, 1)).map(q => q * 0.85));
    if (!op) { put([['fp_wax', budG(kind), (u, a, n, o) => mx(o, green, body, 0.35 + 0.5 * ss(0.1, 0.9, u))]], M4(P, face.clone().addScaledVector(up, -0.5).normalize(), up, z * (kind === 'drac' ? 1.6 : 1))); return; }
    const G = orchGeo(kind, t, v, op), [k, m] = orchMat(kind, t, sd); B.add(k, m, null, G.pet, M, shade(kind === 'drac' ? 0.25 : 0.3));
    const cc = lin(BL.pigment(kind === 'drac' ? 0.5 : t.an * 0.7, t.hu, t.ca * 0.5, t.gr * 0.4 + 0.03).map(q => q * 0.86)), cp = kind === 'drac' ? L([190, 150, 130]) : L([214, 208, 186]), call = kind === 'paph' ? lin(BL.pigment(clamp(t.an, 0.1, 0.7), t.hu, 0.4, 0.4 * (1 - t.an))) : L(t.lan < 0.05 && t.lca < 0.3 ? [206, 204, 150] : [214, 160, 40]), eye = L([24, 12, 14]);
    if (LV < 4) put([['fp_wax', G.wax, (u, a, n, o) => { const q = n < 0.1 ? cc : n > 0.9 ? cp : n < 0.3 ? eye : call; o[0] = q[0]; o[1] = q[1]; o[2] = q[2]; }]], M);
    if (kind === 'drac' && LV < 2) put([['fp_hair', geo('dhair' + v + op + r1(t.pw, 6), () => fuzz(G.pet, LV ? 700 : 2200, 0.07, 0.005, { lie: 0.35, sd: v })), flat([170, 120, 104], 0.5)]], M);
    if (kind === 'paph' && LV < 2) put([['fp_hair', geo('phair' + v + op + r1(t.pw, 6), () => fuzz(G.pet, LV ? 200 : 600, 0.035, 0.005, { lie: 0.2, sd: v })), flat([110, 70, 70], 0.5)]], M);
  }

  /* ==================== orchids: the plant ==================== */
  // leaf skins: near-white maps that the plant's own green is multiplied with. m: marbling 0-1
  function leafSkin(m, tk) {
    m = Math.round(m * 4) / 4; const key = 'oleaf' + m + (LV > 1 ? 's' : ''); return [key, keep(key, () => { const N = noise(), w = LV > 1 ? 64 : 128, h = LV > 1 ? 256 : 512, cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'), I = g.createImageData(w, h), D = I.data;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = (x + 0.5) / w * 2 - 1, u = y / h, f = nz(N, v * 0.5 + 3, u * 3), n = nz(N, v * 0.35 + 0.2, u * 0.9), rib = Math.exp(-v * v * 500), li = 0.5 + 0.5 * Math.cos(v * 62); let k = 200 * (0.9 + 0.08 * f + 0.035 * li) * (1 - rib * 0.2); let r = k, gg = k, b = k; if (m > 0) { const q = step(0.44, 0.58, n + (nz(N, v * 1.1, u * 4) - 0.5) * 0.35), pl = m * (1 - q); r *= 1 + pl * 0.75; gg *= 1 + pl * 0.42; b *= 1 + pl * 0.7; const dk = m * q * 0.4; r *= 1 - dk; gg *= 1 - dk; b *= 1 - dk; } const o = (y * w + x) * 4; D[o] = r; D[o + 1] = gg; D[o + 2] = b; D[o + 3] = 255; }
      g.putImageData(I, 0, 0); const t = new T.CanvasTexture(cv); t.encoding = T.sRGBEncoding; t.anisotropy = 4; const q = new T.MeshStandardMaterial({ map: t, roughness: 0.52, vertexColors: true, side: T.DoubleSide, bumpMap: mat('fp_petal').bumpMap, bumpScale: 0.012 }); q.userData.flesh = { g: 0.16, w: 0.25 }; q.envMapIntensity = 0.45; return q; })];
  }
  function plant(b, lv, c) {
    B = b; K.enter(b, lv); LV = lv; if (SET[c.S.bloom]) return SET[c.S.bloom].plant(b, lv, c); const { p, S, R, H, droop, OFF, col, tips, shoots } = c, kind = S.bkind, t = BL.of(p, S).t, age = p.ageH / 24, dead = p.health <= 0, seedG = S.start && !p.raw ? 1 : 0, m = clamp(0.32 + 0.68 * (seedG ? 0.55 + age / 120 : (age - 25) / 300), 0.14, 1), out = { kind, t, sd: Math.floor((p.ph.seed || 0.5) * 9973), m, sp: [] };
    const [lk0, lm] = leafSkin(t.mot * (kind === 'paph' ? 1 : 0.8), 0), red = clamp(t.lred, 0, 1); let nL = 0;
    const leaf = (O, d, up, Ln, W, bend, fold, i, frac, shape, twist) => { // one long leaf, its colour what the plant is living through
      const lk = 'R.' + nL++; if (OFF && OFF.has(lk)) return; const top = frac > 0.75, gc = L(col(frac, top)), v = 0.9 + R(731, i) * 0.2, wl = 1 + (R(733, i) - 0.5) * 0.2, bd = bend + droop * 0.7, bl = [1 + red * 0.35, 1 - red * 0.2, 1];
      const g = geo('ol' + shape + [r1(W / Ln, 60), r1(bd, 8), r1(fold, 8), i % 3, r1(twist || 0, 4)].join(), () => blade({ w: shape === 'strap' ? u => W / Ln * Math.min(1, 0.72 + u * 1.5) * Math.pow(Math.max(0, 1 - Math.pow(u, 7)), 0.8) * (1 - 0.25 * u) : shape === 'grass' ? u => W / Ln * Math.min(1, 0.6 + u * 2) * Math.pow(1 - Math.pow(u, 3.5), 0.9) : u => W / Ln * Math.pow(Math.sin(Math.PI * clamp(0.13 + u * 0.87, 0, 1)), 0.55), L: 1, bend: bd, bp: 1.2, fold, cup: 0, twist: twist || 0, ruf: 0.12, s: i % 3, nu: LV ? 14 : 24, nv: 6, ao: 0.6 }));
      B.add(lk0, lm, null, g, M4(O, d, up, Ln * wl), (u, a, n, o) => { const k = v * lerp(0.82, 1.06, u), e = Math.pow(Math.abs(a - 0.5) * 2, 6) * red * 0.5; o[0] = gc[0] * k * (1 + e * 1.6) * 1.55 * bl[0]; o[1] = gc[1] * k * (1 - e * 0.4) * 1.55 * bl[1]; o[2] = gc[2] * k * 1.55; }, { frac, kind: top ? 'top' : 'fan', lk });
    };
    const root = (pts, r, g) => stalk(bez(...pts).getPoints(LV > 2 ? 5 : 14), r, r * 0.75, (a => (u, w, n, o) => mx(o, a[0], a[1], u > 0.9 ? 1 : 0.12 * n))([L(dead ? [120, 104, 80] : [176, 182, 164]), L([126, 158, 84])]), 6), hz = a => V(Math.cos(a), 0, Math.sin(a)), a0 = R(730, 0) * TAU, cm = S.look.cm;
    const bulb = (P, d, h, w, i, fl) => put([['fruit_satin', geo('opb' + kind + fl + i % 2, () => skin((u, a, o) => { const r = Math.pow(Math.sin(Math.PI * clamp(0.1 + u * 0.88, 0, 1)), 0.75) * (kind === 'catt' ? 0.55 + 0.45 * u : 1.05 - 0.35 * u) * (1 + 0.05 * Math.cos(a * 7 + i)); o.x = Math.cos(a) * r; o.z = Math.sin(a) * r * fl; o.y = 1 - u; o.n = 0.5 + 0.5 * Math.cos(a * 7); }, res(14, 5), res(20, 7))), (q => (u, a, n, o) => mx(o, q[0], q[1], n * 0.4 + u * 0.3))([L(dead ? [130, 110, 70] : [112, 142, 66]), L([146, 160, 92])])]], M4(P, d, V(-d.y, d.x, 0.2), w, h, w));
    if (kind === 'phal' || kind === 'paph') { // leaves in two rows from a short neck
      const paph = kind === 'paph', n = Math.round(lerp(2, paph ? 9 : 7, m)), fans = paph ? Math.max(1, Math.round(m * 2.6)) : 1;
      for (let f = 0; f < fans; f++) { const O = fans > 1 ? hz(a0 + f * 2.2).multiplyScalar(3.4) : V(0, 0, 0), ax = a0 + f * 1.1, nn = paph ? Math.max(3, n - f * 2) : n; for (let i = 0; i < nn; i++) { const q = nn > 1 ? i / (nn - 1) : 0, sd = i % 2 ? Math.PI : 0, a = ax + sd + (R(732, i + f * 20) - 0.5) * 0.7, el = lerp(paph ? 0.5 : 0.35, paph ? 1.15 : 0.95, q) - droop * 0.35, d = hz(a).multiplyScalar(Math.cos(el)).add(V(0, Math.sin(el), 0)), Ln = cm * m * lerp(1, 0.72, q * q) * (paph ? 0.95 : 0.9) * (1 + (R(734, i + f * 9) - 0.5) * 0.2); leaf(O.clone().add(V(0, 0.4 + i * 0.35, 0)), d, V(-Math.cos(a) * Math.sin(el), Math.cos(el), -Math.sin(a) * Math.sin(el)), Ln, Ln * (paph ? 0.115 : 0.2), paph ? 1.05 : 1.15, paph ? 0.2 : 0.22, i + f * 20, q, paph ? 'strap' : 'oval'); }
        const ns = paph ? (f < Math.round(t.ns + 0.4) ? 1 : 0) : Math.round(t.ns); for (let s = 0; s < ns; s++) { const a = ax + (paph ? Math.PI / 2 : (s % 2 ? -1 : 1) * Math.PI / 2 + s * 0.5), A = O.clone().add(hz(a).multiplyScalar(0.8)).add(V(0, 1.6, 0)), h = (paph ? 24 : 40 + 6 * R(735, s)) * (0.5 + 0.5 * m) * (s ? 0.88 : 1); out.sp.push(paph ? { c: bez(A, A.clone().add(V(0, h * 0.4, 0)), A.clone().add(hz(a).multiplyScalar(h * 0.06)).add(V(0, h * 0.75, 0)), A.clone().add(hz(a).multiplyScalar(h * 0.1)).add(V(0, h, 0))), a, n: 1, one: 1, r: 0.2 } : { c: bez(A, A.clone().add(hz(a).multiplyScalar(h * 0.06)).add(V(0, h * 0.62, 0)), A.clone().add(hz(a).multiplyScalar(h * 0.12)).add(V(0, h * 1.16, 0)), A.clone().add(hz(a).multiplyScalar(h * 0.72)).add(V(0, h * 0.82, 0))), a, n: t.nf, u0: 0.42, r: 0.24, two: 1, br: t.br }); } }
      if (!paph) for (let i = 0; i < Math.round(5 * m) + 1; i++) { const a = a0 + i * 1.9 + 0.8, r = c.potR * (0.5 + 0.35 * R(736, i)); root([V(0, 0.9, 0), hz(a).multiplyScalar(r * 0.35).add(V(0, 2.6, 0)), hz(a + 0.3).multiplyScalar(r * 0.8).add(V(0, 1.6, 0)), hz(a + 0.45).multiplyScalar(r).add(V(0, 0.25, 0))], 0.26); }
    } else if (kind === 'vand') { // a tall stem with leaves in two rows and thick roots hanging free
      const h = lerp(5, 30, m), n = Math.round(lerp(4, 22, m)), C = bez(V(0, 0, 0), V(0.4, h * 0.35, 0.2), V(-0.5, h * 0.7, 0), V(0.2, h, 0)); stalk(C.getPoints(10), 0.6, 0.5, stalkP([112, 128, 84]), 7);
      for (let i = 0; i < n; i++) { const q = i / (n - 1), a = a0 + (i % 2 ? Math.PI : 0) + (R(732, i) - 0.5) * 0.25, el = lerp(0.35, 1.0, q * q) - droop * 0.3, Ln = cm * 0.9 * (0.55 + 0.45 * m) * (1 - 0.3 * q * q) * (0.9 + R(734, i) * 0.2); leaf(C.getPoint(0.12 + q * 0.88), hz(a).multiplyScalar(Math.cos(el)).add(V(0, Math.sin(el), 0)), V(-Math.cos(a) * Math.sin(el), Math.cos(el), -Math.sin(a) * Math.sin(el)), Ln, Ln * 0.062, 0.85, 0.85, i, q, 'strap'); }
      for (let i = 0; i < Math.round(2 + 6 * m); i++) { const a = a0 + Math.PI / 2 + i * 2.1, y = h * (0.1 + 0.45 * R(737, i)), r = 3 + 5 * R(738, i); root([C.getPoint(y / h), hz(a).multiplyScalar(r * 0.7).add(V(0, y + 1.5, 0)), hz(a + 0.2).multiplyScalar(r).add(V(0, y * 0.6, 0)), hz(a + 0.35).multiplyScalar(r * 0.95).add(V(0, 0.4, 0))], 0.34); }
      for (let s = 0; s < Math.round(t.ns); s++) { const a = a0 + (s % 2 ? -1 : 1) * Math.PI / 2, A = C.getPoint(0.6 - s * 0.12), hh = 24 * (0.5 + 0.5 * m); out.sp.push({ c: bez(A, A.clone().add(hz(a).multiplyScalar(hh * 0.25)).add(V(0, hh * 0.25, 0)), A.clone().add(hz(a).multiplyScalar(hh * 0.4)).add(V(0, hh * 0.65, 0)), A.clone().add(hz(a).multiplyScalar(hh * 0.5)).add(V(0, hh, 0))), a, n: t.nf, u0: 0.35, r: 0.24 }); }
    } else if (kind === 'dend') { // jointed canes with leaves up both sides, flowers from the joints of the older ones
      const n = Math.round(lerp(2, 9, m)); for (let k = 0; k < n; k++) { const old = k / Math.max(1, n - 1), a = a0 + k * 2.4, h = lerp(12, 38, m) * (0.72 + R(739, k) * 0.4) * (k === n - 1 ? 0.6 : 1), ln = 0.18 + R(740, k) * 0.22, O = hz(a).multiplyScalar(0.8 + 2.2 * Math.sqrt(old)), E = O.clone().add(hz(a).multiplyScalar(h * ln)).add(V(0, h, 0)), C = bez(O, O.clone().add(V(0, h * 0.4, 0)), E.clone().add(hz(a).multiplyScalar(-h * 0.08)).add(V(0, -h * 0.3, 0)), E), nn = Math.round(h / 2.3), bl = k < Math.round(t.ns + 1);
        for (let i = 0; i < nn; i++) { const P = C.getPoint(i / nn), Q = C.getPoint((i + 1) / nn), r = 0.42 * (0.75 + 0.5 * Math.sin(Math.PI * (i + 0.8) / (nn + 0.6))); stalk([P, P.clone().lerp(Q, 0.12), P.clone().lerp(Q, 0.6), Q], r * 0.82, r * 1.06, (q => (u, w, g, o) => mx(o, q[0], q[1], u < 0.12 ? 0.9 : 0.15))([L([128, 148, 78]), L([176, 172, 132])]), 7); }
        for (let i = 2; i < nn; i++) { if (bl && i < nn * 0.8) continue; const q = i / nn, P = C.getPoint(q), aa = a + (i % 2 ? 1 : -1) * 1.5 + (R(741, i + k * 30) - 0.5) * 0.4, el = 0.75 - droop * 0.4, Ln = cm * 0.42 * (1 - 0.3 * q); leaf(P, hz(aa).multiplyScalar(Math.cos(el)).add(V(0, Math.sin(el), 0)), V(-Math.cos(aa) * Math.sin(el), Math.cos(el), -Math.sin(aa) * Math.sin(el)), Ln, Ln * 0.13, 0.6, 0.35, i + k * 30, q, 'oval'); }
        if (bl) out.sp.push({ c: C, a, n: t.nf, u0: 0.3, cane: 1, r: 0 }); }
    } else { // bulbs in a row, each with a leaf or two on top (cattleya, oncidium, cymbidium) or a plain tuft (dracula)
      const nb = Math.round(lerp(2, kind === 'drac' ? 9 : kind === 'catt' ? 7 : 5, m)), sz = lerp(0.45, 1, m);
      for (let k = 0; k < nb; k++) {
        const a = a0 + k * 2.4, O = hz(a).multiplyScalar((kind === 'drac' ? 0.5 : 1.3) * Math.sqrt(k) * 1.7), la = a + (R(742, k) - 0.5), ln = (kind === 'catt' ? 0.16 : 0.1) + 0.12 * Math.sqrt(k / nb), d = hz(la).multiplyScalar(ln).add(V(0, 1, 0)).normalize(), nw = k >= nb - 1 ? 0.7 : 1;
        if (kind === 'catt') { const h = 11 * sz * nw * (0.85 + R(743, k) * 0.3); bulb(O, d, h, 0.95 * sz, k, 0.75); const tp = O.clone().addScaledVector(d, h * 0.97); for (let i = 0; i < (R(744, k) < 0.4 ? 2 : 1); i++) { const aa = la + i * Math.PI, el = 0.95 - i * 0.15 - droop * 0.4, Ln = cm * 0.82 * sz * nw; leaf(tp, hz(aa).multiplyScalar(Math.cos(el)).add(V(0, Math.sin(el), 0)), V(-Math.cos(aa) * Math.sin(el), Math.cos(el), -Math.sin(aa) * Math.sin(el)), Ln, Ln * 0.15, 0.45, 0.45, k * 3 + i, 0.5 + k / nb / 2, 'oval'); } if (k < Math.round(t.ns + 0.4)) out.sp.push({ c: bez(tp, tp.clone().add(V(0, 5 * sz, 0)), tp.clone().add(hz(la + 2.6).multiplyScalar(0.8)).add(V(0, 10 * sz, 0)), tp.clone().add(hz(la + 2.6).multiplyScalar(2)).add(V(0, 16 * sz, 0))), a: la + 2.6, n: t.nf, u0: 0.66, r: 0.26, head: 1 }); }
        else if (kind === 'drac') { for (let i = 0; i < 3; i++) { const aa = a + i * 2.1, el = 0.75 + R(745, k * 3 + i) * 0.45 - droop * 0.4, Ln = cm * 0.95 * sz * (0.75 + R(746, k * 3 + i) * 0.35); leaf(O.clone().add(V(0, 0.3, 0)), hz(aa).multiplyScalar(Math.cos(el)).add(V(0, Math.sin(el), 0)), V(-Math.cos(aa) * Math.sin(el), Math.cos(el), -Math.sin(aa) * Math.sin(el)), Ln, Ln * 0.08, 0.75, 0.35, k * 3 + i, i / 3, 'oval'); }
          if (k < Math.round(t.ns)) { const sa = a0 + 0.9 + k * 1.9, h = 17 * sz, A = hz(sa).multiplyScalar(1); out.sp.push({ c: bez(A, A.clone().add(hz(sa).multiplyScalar(h * 0.15)).add(V(0, h * 0.7, 0)), A.clone().add(hz(sa).multiplyScalar(h * 0.45)).add(V(0, h * 1.05, 0)), A.clone().add(hz(sa).multiplyScalar(h * 0.8)).add(V(0, h * 0.95, 0))), a: sa, n: 1, one: 1, r: 0.12 }); } }
        else { const cy = kind === 'cymb', h = (cy ? 6.5 : 7) * sz * nw; bulb(O, d, h, (cy ? 2.1 : 1.9) * sz, k, cy ? 0.85 : 0.45); const nl = cy ? 6 : 2; for (let i = 0; i < nl; i++) { const aa = la + (i % 2 ? Math.PI : 0) + (R(747, k * 9 + i) - 0.5) * 0.8, el = lerp(0.85, 1.35, i / nl) - droop * 0.35, Ln = cm * (cy ? 1.9 : 1.15) * sz * nw * (0.8 + R(748, k * 9 + i) * 0.3), A = O.clone().addScaledVector(d, cy && i < 4 ? h * 0.3 : h * 0.95).add(hz(aa).multiplyScalar(cy && i < 4 ? 1.7 * sz : 0.2)); leaf(A, hz(aa).multiplyScalar(Math.cos(el)).add(V(0, Math.sin(el), 0)), V(-Math.cos(aa) * Math.sin(el), Math.cos(el), -Math.sin(aa) * Math.sin(el)), Ln, Ln * (cy ? 0.026 : 0.055), cy ? 1.35 : 0.95, 0.4, k * 9 + i, i / nl, 'grass'); }
          if (k < Math.round(t.ns)) { const sa = la + 1.4, hh = (cy ? 46 : 44) * (0.45 + 0.55 * m), A = O.clone().add(hz(sa).multiplyScalar((cy ? 2 : 1.2) * sz)); out.sp.push({ c: bez(A, A.clone().add(hz(sa).multiplyScalar(hh * 0.08)).add(V(0, hh * 0.55, 0)), A.clone().add(hz(sa).multiplyScalar(hh * 0.2)).add(V(0, hh * 1.0, 0)), A.clone().add(hz(sa).multiplyScalar(hh * (cy ? 0.42 : 0.5))).add(V(0, hh * (cy ? 1.02 : 1), 0))), a: sa, n: t.nf, u0: cy ? 0.42 : 0.3, r: cy ? 0.3 : 0.14, br: kind === 'onci' ? 1 : 0 }); } }
      }
    }
    for (const s of out.sp) tips.push({ c: s.c, main: false, frac: 0.9 }); if (!tips.length) tips.push({ c: bez(V(0, 0, 0), V(0, 2, 0), V(0, 4, 0), V(0, 6, 0)), main: true, frac: 0.5 });
    return out;
  }
  function growOrchid(c) {
    const o = c.bl; if (!o) return; const { p, S, R, F } = c, { kind, t } = o, ripe = c.fruiting ? p.ripe || 0 : 0, pre = c.fruiting ? 1 : clamp((p.stageH || 0) / 24 / (S.photo.setDays || 26), 0.04, 1), z0 = F.size * 0.5 * lerp(0.75, 1, o.m), hz = a => V(Math.cos(a), 0, Math.sin(a)), ctx = { kind, t, sd: o.sd }, sc = stalkP([112, 142, 72], t.an > 0.3 || t.lred > 0.4 ? [116, 66, 74] : [120, 130, 70]); let id = 0;
    const fl = (A, P, face, q) => { id++; const kk = c.fruiting ? 0.2 + ripe * 1.5 - q * 0.75 : -1, op = kk > 0.42 ? 2 : kk > 0.22 ? 1 : 0, z = z0 * (op ? 0.94 + R(751, id) * 0.12 : lerp(0.35, 1, clamp(pre - q * 0.35 + (c.fruiting ? 0.1 : 0), 0, 1))), f = face.clone().add(V((R(752, id) - 0.5) * 0.24, (R(753, id) - 0.5) * 0.2, (R(754, id) - 0.5) * 0.24)).normalize(), up = UP.clone().addScaledVector(f, -f.y).add(V((R(755, id) - 0.5) * 0.14, 0, (R(756, id) - 0.5) * 0.14)).normalize();
      if (A) { const back = P.clone().addScaledVector(f, -z * 0.02); stalk(bez(A, A.clone().lerp(P, 0.45).add(V(0, z * 0.12, 0)), back.clone().addScaledVector(f, -z * 0.25), back).getPoints(LV > 2 ? 2 : 7), Math.max(0.05, z0 * 0.024), Math.max(0.05, z0 * 0.03), sc, 5); } orchFl(ctx, P, f, up, z, id, op); };
    for (const s of o.sp) {
      const n = Math.max(1, Math.round(s.n * lerp(0.55, 1, o.m) * (LV > 3 && s.n > 14 ? 0.6 : 1)));
      if (s.cane) { for (let i = 0; i < n; i++) { const q = i / Math.max(1, n - 1), u = lerp(1, s.u0, q), P0 = s.c.getPoint(u), a = s.a + i * 2.1 + R(757, i), d = hz(a), P = P0.clone().addScaledVector(d, z0 * 0.75).add(V(0, z0 * 0.25, 0)); fl(P0, P, d.clone().add(V(0, 0.1, 0)).normalize(), q * 0.6); } continue; }
      const grow = c.fruiting ? 1 : Math.pow(pre, 0.7), N = LV > 2 ? 8 : 26, pts = []; for (let i = 0; i <= N; i++) pts.push(s.c.getPoint(i / N * grow)); stalk(pts, s.r * 1.1, s.r * 0.6, sc, LV > 2 ? 4 : 7, kind === 'paph' ? [60, 0.16, [150, 110, 110], 0.1] : null); if (grow < 0.35) { put([['fp_leaf', budG(kind), leafy(0, [110, 140, 70], [150, 170, 100])]], M4(pts[N], s.c.getTangent(grow), V(1, 0, 0), 1.6)); continue; }
      if (LV < 3) for (let i = 1; i < 5; i++) { const u = i / 5 * (s.u0 || 0.9) * 0.95; if (u > grow) break; const P = s.c.getPoint(u), tg = s.c.getTangent(u); put([['fp_leaf', geo('obr', () => blade({ w: q => 0.34 * (1 - q * 0.9), L: 1, cup: 0.9, bend: 0.15, nu: 5, nv: 6 })), leafy(0.25, [120, 140, 80], [150, 164, 104])]], M4(P.clone().addScaledVector(tg, -0.05), tg, hz(s.a + i * 2.4).multiplyScalar(-1), 1.1 * Math.sqrt(s.r / 0.24))); } // bracts at the joints
      if (s.one) { const E = s.c.getPoint(grow), tg = s.c.getTangent(grow), f = kind === 'drac' ? hz(s.a).add(V(0, -0.25, 0)).normalize() : hz(s.a).add(V(0, 0.08, 0)).normalize(); fl(E, E.clone().addScaledVector(f, z0 * 0.3).add(V(0, kind === 'drac' ? -z0 * 0.35 : z0 * 0.12, 0)), f, 0); continue; }
      if (s.br > 0.5 && kind === 'onci') { const nb = Math.max(3, Math.round(n / 4)); for (let b = 0; b < nb; b++) { const q = b / (nb - 1 || 1), u = lerp(s.u0, 1, q) * grow, A = s.c.getPoint(u), a = s.a + b * 2.4, l = lerp(9, 3, q) * lerp(0.6, 1, o.m) * grow, E = A.clone().add(hz(a).multiplyScalar(l * 0.85)).add(V(0, l * 0.4, 0)), C = bez(A, A.clone().add(hz(a).multiplyScalar(l * 0.35)).add(V(0, l * 0.35, 0)), E.clone().add(hz(a).multiplyScalar(-l * 0.2)), E); stalk(C.getPoints(LV > 2 ? 3 : 7), 0.08, 0.05, sc, 4); const m = Math.max(2, Math.round(n / nb)); for (let i = 0; i < m; i++) { const w = (i + 0.6) / m, P0 = C.getPoint(w), da = a + (i % 2 ? 1 : -1) * 1.1, f = hz(da).multiplyScalar(0.6).add(hz(s.a).multiplyScalar(0.7)).normalize(); fl(P0, P0.clone().addScaledVector(f, z0 * 0.75).add(V(0, i % 2 ? z0 * 0.4 : -z0 * 0.2, 0)), f, w * 0.5 + q * 0.4); } } continue; }
      const runs = [[s.c, s.u0, n]]; if (s.two && s.br > 0.55) { const A = s.c.getPoint(0.36), a = s.a + 0.9, l = 16 * o.m; const C = bez(A, A.clone().add(V(0, l * 0.5, 0)).add(hz(a).multiplyScalar(l * 0.25)), A.clone().add(V(0, l * 0.8, 0)).add(hz(a).multiplyScalar(l * 0.6)), A.clone().add(V(0, l * 0.5, 0)).add(hz(a).multiplyScalar(l * 1.1))); if (grow > 0.7) { stalk(C.getPoints(10), s.r * 0.7, s.r * 0.45, sc, 6); runs.push([C, 0.35, Math.max(2, Math.round(n * 0.5))]); } }
      for (const [C, u0, m] of runs) for (let i = 0; i < m; i++) {
        const q = m > 1 ? i / (m - 1) : 0, u = Math.min(1, lerp(u0, 1, q)) * grow, P0 = C.getPoint(u), tg = C.getTangent(u);
        if (s.two) { const side = new T.Vector3().crossVectors(tg, UP).normalize(), sg = i % 2 ? 1 : -1, f = side.clone().multiplyScalar(sg * 0.38).add(hz(s.a).multiplyScalar(0.92)).add(V(0, -0.05, 0)).normalize(); fl(P0, P0.clone().addScaledVector(side, sg * z0 * 0.62).addScaledVector(f, z0 * 0.4).add(V(0, -z0 * 0.12, 0)), f, q); }
        else { const a = s.a + i * 2.39996 * (s.head ? 0.9 : 1), dv = hz(a).lerp(hz(s.a), s.head ? 0.15 : 0.3).normalize(); fl(P0, P0.clone().addScaledVector(dv, z0 * (s.head ? 0.85 : 0.7)).add(V(0, z0 * 0.15, 0)), dv.clone().add(V(0, 0.08, 0)).normalize(), q); }
      }
    }
  }
  const at = null, SET = window.BLOOMSET3D ? BLOOMSET3D.init(X, K, { petalMat, keep, spec, shade, grid, recell, underOf, cid, lin, nz, noise, step, pal, net }) : {}; // daylilies, irises and the rest (js/bloomset3d.js)
  function has(S) { return !!(BL && S.bloom); }
  function grow(b, lv, c) { B = b; LV = lv; K.enter(b, lv); if (SET[c.S.bloom]) SET[c.S.bloom].grow(b, lv, c); else if (c.S.bloom === 'rose') growRose(c); else growOrchid(c); return true; }
  return { has, grow, plant };
} };

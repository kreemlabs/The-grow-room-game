/* The shape, skin and inside of one strawberry, worked out from its genes (js/strawb.js). Numbers only: the berry on the plant
 * (fruit3d.js) and the one you cut open (fruitcut.js) are both drawn from this, so they always match.
 * at() is the skin with its pits, seeds() where every seed sits on it. o.n carries two things: below 0.5 a noise value, above it how deep in a pit. */
(function () {
  const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const hash = (a, b) => { let h = Math.imul((a | 0) ^ 0x5bd1e995, 2654435761) ^ Math.imul((b | 0) + 0x3c6ef372, 2246822519); h ^= h >>> 15; h = Math.imul(h, 3266489917); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
  const n3 = window.TOMS ? TOMS.n3 : () => 0.5, s2l = v => { v = clamp(v / 255, 0, 1); return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }, L = c => [s2l(c[0]), s2l(c[1]), s2l(c[2])];
  const mx = (o, a, b, t) => { t = clamp(t, 0, 1); o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; return o; };

  const count = P => Math.round((78 + 38 * Math.min(P.L, 5) + 16 * Math.max(0, P.L - 5)) * (0.62 + 0.76 * P.SD) * (P.FAN > 0.4 ? 1.15 : 1) * (P.mur ? 0.6 : 1));
  const seedK = P => clamp(0.128 / P.L, 0.017, 0.082); // half a seed's length: a seed is about 1.3 mm on any berry
  // the skin without its pits. Longest side = 2, stem at y = 0, hanging down
  function body(P, v) {
    const h = k => hash(v * 613 + 31, k), el = P.EL, W = el > 1 ? 1 / el : 1, H = el > 1 ? 2 : 2 * el, F = P.FAN, ir = P.IR, top = clamp(0.47 - 0.16 * P.SHO - 0.13 * P.TIP + 0.1 * P.NK, 0.16, 0.5), pk = Math.log(0.5) / Math.log(top), ex = lerp(lerp(0.52, 1.02, P.TIP), 0.36, clamp(F * 1.15, 0, 1)), sd = v * 7.31 % 97, pe = h(1) * TAU, ov = 0.015 + ir * 0.12 * h(2);
    const bx = (h(3) - 0.5) * (0.12 + ir * 0.5), bz = (h(4) - 0.5) * (0.12 + ir * 0.5), lu = 0.07 + ir * 0.26, cav = 0.11 * (1 - P.NK) * (0.6 + 0.6 * P.SHO), nF = 2 + Math.floor(h(5) * 2.4), fp = h(6) * TAU, nf = 3 + Math.floor(h(7) * 3), tilt = (h(8) - 0.5) * (0.06 + ir * 0.3), cf = Math.cos(pe), sf = Math.sin(pe), chin = h(9) < 0.12 + ir * 0.3 ? 0.1 + h(10) * 0.16 : 0, ca0 = h(11) * TAU, e0 = 0.06 * F;
    const raw = (t, a, o) => {
      const s = (1 - Math.cos(Math.PI * clamp(t, 0, 1))) / 2, c = Math.cos(a), q = Math.sin(a), mid = Math.sin(Math.PI * s); let r = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(s, pk))), ex);
      r *= 1 - 0.56 * P.NK * (1 - ss(0.05, 0.36, s)) * ss(0, 0.03, s); let k = 1 + ov * Math.cos(2 * (a - pe)) * mid + (n3(c * 1.25 + sd, s * H * 1.5, q * 1.25 + 7) - 0.5) * 2 * lu * mid + (n3(c * 3.1 + sd, s * H * 3.4, q * 3.1) - 0.5) * 0.05 * mid; o.ao = 1;
      if (P.FUR > 0.02) { const g = Math.pow(0.5 + 0.5 * Math.cos(nf * (a + 0.4 * Math.sin(a + fp)) + fp), 7) * P.FUR * ss(0.02, 0.2, s) * (1 - 0.55 * s); k *= 1 - 0.2 * g; o.ao -= 0.3 * g; }
      if (chin) { const da = Math.abs(((a - ca0) % TAU + TAU * 1.5) % TAU - Math.PI); k *= 1 + chin * Math.exp(-da * da * 1.6 - (s - 0.6) * (s - 0.6) * 16); }
      let u = c * r * W * k, w = q * r * W * k, y = -H * s; // u: along the fan
      if (F > 0.02) { const un = u / W, wide = 1 + F * 0.95 * ss(0.08, 0.72, s), g = 0.5 + 0.5 * Math.cos(un * nF * Math.PI + fp); u *= wide; w *= (1 - F * 0.3 * s) * (1 - F * 0.34 * (1 - g) * ss(0.15, 0.6, s)); y += F * 0.3 * H * (1 - g) * ss(0.35, 1, s) * (0.45 + 0.55 * h(12)); w += F * 0.16 * Math.sin(un * 2.1 + fp) * s; o.ao -= 0.25 * F * (1 - g) * ss(0.2, 0.7, s); u += e0 * s; }
      const rr = r * r; y -= cav * Math.exp(-rr * 6.5) * (1 - ss(0, 0.4, s)); y += (n3(c * 1.1 + sd, 3, q * 1.1) - 0.5) * 0.16 * r * (0.5 + ir) + tilt * u; const b = s * s;
      o.x = u * cf - w * sf + bx * b; o.z = u * sf + w * cf + bz * b; o.y = y;
    };
    const o = { x: 0, y: 0, z: 0, ao: 1 }; let x0 = 9, x1 = -9, y0 = 9, y1 = -9, z0 = 9, z1 = -9; for (let i = 0; i <= 16; i++) for (let j = 0; j < 14; j++) { raw(i / 16, j / 14 * TAU, o); if (o.x < x0) x0 = o.x; if (o.x > x1) x1 = o.x; if (o.y < y0) y0 = o.y; if (o.y > y1) y1 = o.y; if (o.z < z0) z0 = o.z; if (o.z > z1) z1 = o.z; }
    const k = 2 / Math.max(x1 - x0, y1 - y0, z1 - z0); return (t, a, q) => { raw(t, a, q); q.x *= k; q.y = (q.y - y1) * k; q.z *= k; };
  }
  // seeds along a golden spiral, evenly by area, a little out of step
  const memo = new Map(), key = P => [P.EL, P.TIP, P.SHO, P.NK, P.FAN, P.FUR, P.IR, P.SX].map(x => Math.round(x * 20)).join('_') + '_' + count(P) + (P.mur ? 'm' : '');
  function parts(P, v) {
    const id = key(P) + 'v' + v; let m = memo.get(id); if (m) return m; const at = body(P, v), n = count(P), K = 48, M = 10, A = [0], o = { x: 0, y: 0, z: 0 }, T0 = 0.07 + 0.16 * P.NK, T1 = 0.985, ring = i => { const t = lerp(T0, T1, i / K), r = []; for (let j = 0; j <= M; j++) { at(t, j / M * TAU, o); r.push([o.x, o.y, o.z]); } return r; };
    let pr = ring(0), tot = 0; for (let i = 1; i <= K; i++) { const c = ring(i); for (let j = 0; j < M; j++) { const a = pr[j], b = c[j], d = pr[j + 1], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = d[0] - a[0], wy = d[1] - a[1], wz = d[2] - a[2]; tot += Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx); } A.push(tot); pr = c; }
    const S = []; let k = 0; for (let i = 0; i < n; i++) { const w = (i + 0.5) / n * tot; while (k < K - 1 && A[k + 1] < w) k++; const t = clamp(lerp(T0, T1, (k + (w - A[k]) / Math.max(1e-6, A[k + 1] - A[k])) / K) + (hash(i, v + 1) - 0.5) * 0.5 / Math.sqrt(n), 0.004, 0.992), a = i * 2.399963 + (hash(i, v + 2) - 0.5) * 1.6 / Math.sqrt(n); at(t, a, o); S.push([t, a, o.x, o.y, o.z]); }
    S.sort((a, b) => a[0] - b[0]); m = { at, S, area: tot }; if (memo.size > 90) memo.delete(memo.keys().next().value); memo.set(id, m); return m;
  }
  function at(P, v) {
    const { at: f, S, area } = parts(P, v), sz = seedK(P), gap = Math.sqrt(area / Math.max(1, S.length)), dr = Math.min(sz * 2.25, gap * 0.46), dd = P.mur ? 0.006 : lerp(0.052, 0.006, P.SX) * clamp(dr / 0.085, 0.45, 1.2), i2 = 1 / (dr * dr), far = dr * 2.6, puff = lerp(0.35, 0.05, P.SX) * dd, sd = v * 5.17 % 71, H = 0.16;
    return (t, a, o) => {
      f(t, a, o); const x = o.x, y = o.y, z = o.z; let lo = 0, hi = S.length; const t0 = t - H; while (lo < hi) { const m = lo + hi >> 1; if (S[m][0] < t0) lo = m + 1; else hi = m; } let d2 = 1e9; for (; lo < S.length && S[lo][0] < t + H; lo++) { const s = S[lo], dy = s[3] - y; if (dy > far || dy < -far) continue; const dx = s[2] - x, dz = s[4] - z, d = dx * dx + dy * dy + dz * dz; if (d < d2) d2 = d; }
      const g = Math.exp(-d2 * i2), r = Math.max(0.3, Math.hypot(x, z)), k = 1 - (dd * g - puff * (1 - g) * ss(0, 0.1, t)) / r; o.x *= k; o.z *= k; o.ao = (o.ao == null ? 1 : o.ao) * (1 - 0.44 * g * (1 - P.SX * 0.75)) * (0.6 + 0.4 * ss(0, 0.16, t)); const n = n3(x * 1.7 + sd, y * 1.7, z * 1.7); o.n = lerp(n * 0.49, 1, g * g);
    };
  }
  const seeds = (P, v) => parts(P, v).S;

  /* ---------- skin ---------- */
  function ramp(st) { const n = st.length; return (x, o) => { if (x <= st[0][0]) return mx(o, st[0][1], st[0][1], 0); for (let i = 1; i < n; i++) if (x <= st[i][0]) return mx(o, st[i - 1][1], st[i][1], (x - st[i - 1][0]) / (st[i][0] - st[i - 1][0])); return mx(o, st[n - 1][1], st[n - 1][1], 0); }; }
  function paint(P, rip, v) { // green, then white, then a blush that starts at the tip and the sunny side; the shoulders colour last
    const h = k => hash(v * 331 + 11, k), ink = P.ink, pale = ink < 0.12, c = L(P.red || P.ripe), wh = L([240, 228, 190]), over = pale ? mx([0, 0, 0], c, L([232, 200, 150]), 0.45) : [c[0] * 0.55, c[1] * 0.55, c[2] * 0.6], blush = L(P.HU > 0.35 ? [246, 158, 110] : [236, 104, 112]), lime = L(P.lime), limeD = L([150, 176, 74]), halo = L(P.HU > 0.35 && !P.sr ? [236, 190, 96] : [226, 74, 84]), neck = L(pale ? [246, 244, 222] : [250, 214, 190]);
    const turn = mx([0, 0, 0], L(pale ? [246, 236, 206] : [240, 160, 118]), c, 0.25), g = ramp([[0, L([118, 152, 66])], [0.38, L([194, 206, 136])], [0.6, wh], [0.76, turn], [0.93, c], [1.25, over]]), sun = h(1), sh = 0.1 + h(2) * 0.16 + P.WS * 0.32, bl = P.BLU * (ink < 0.4 ? 1 - ink * 1.2 : 0), gp = P.gp, pinkP = pale && P.sr;
    return (t, a, n, o) => {
      const pit = ss(0.52, 1, n), nz = n < 0.5 ? n * 2 : 0.5, side = 0.5 + 0.5 * Math.cos((a - sun) * TAU), late = (1 - ss(sh * 0.15, sh, t + (nz - 0.5) * 0.1)), rp = ss(0.62, 0.96, rip); g(rip * 1.02 + side * 0.13 - 0.08 + (nz - 0.5) * 0.2 - late * 0.3 * (1.35 - rip) + t * 0.05, o);
      if (P.WS > 0.02) mx(o, o, neck, late * P.WS * 0.85 * rp); if (bl > 0.03) mx(o, o, blush, bl * rp * 0.78 * ss(0.3, 1, side * 0.75 + (nz - 0.5) * 0.5 + t * 0.15));
      if (gp) { const m = ink > 0.42 ? 1 - ss(0.24, 0.66, t + (nz - 0.5) * 0.3 + side * 0.08) : 0.88; mx(o, o, nz > 0.62 ? limeD : lime, m * ss(0.5, 0.8, rip) * (1 - bl * 0.5 * ss(0.55, 1, side))); }
      if (pit > 0) { if (pinkP) mx(o, o, halo, pit * rp * 0.55); else if (pale) mx(o, o, L0, pit * 0.25 * rp); else { const k = 1 - pit * 0.22; o[0] *= k; o[1] *= k; o[2] *= k; } }
      const f = 0.955 + 0.09 * hash(Math.floor(a * 311), Math.floor(t * 197) + v); o[0] *= f; o[1] *= f; o[2] *= f;
    };
  }
  const L0 = L([238, 206, 132]);
  // colour of a seed: green, then gold, or red where the gene says so, browning when over-ripe
  function seedInk(P, rip) { const gr = L([150, 160, 70]), au = L(P.ink > 0.88 ? [206, 140, 70] : [228, 186, 86]), rd = L(P.ink < 0.4 ? [196, 30, 38] : [172, 34, 28]), br = L([172, 60, 30]), a = ss(0.45, 0.85, rip); return (n, o) => { mx(o, gr, P.sr ? rd : au, a); if (!P.sr) mx(o, o, br, clamp((rip - 0.85) * 1.3, 0, 0.5) * (0.4 + n)); const k = 0.82 + 0.34 * n; o[0] *= k; o[1] *= k; o[2] *= k; return o; }; }

  /* ---------- the inside: a pale core, a ring of vessels round it, and one fine thread out to every seed ---------- */
  function inside(P, v, rip) {
    const h = k => hash(v * 877 + 5, k), sd = v * 5.3 % 83, rp = ss(0.55, 0.95, rip), fl = P.fl * rp, un = L([222, 226, 180]), wh = mx([0, 0, 0], un, L(P.gp ? [226, 234, 186] : P.HU > 0.35 && P.ink < 0.12 ? [252, 242, 196] : [252, 244, 230]), rp), red = L(P.ink > 0.8 ? [150, 14, 32] : P.ink < 0.12 ? [226, 62, 72] : [220, 44, 46]), skin = mx([0, 0, 0], L([150, 180, 90]), L(P.gp && P.ink < 0.42 ? P.lime : P.ripe), rp), cream = L([255, 246, 228]), dark = mx([0, 0, 0], wh, red, 0.25 + 0.6 * fl), hol = clamp((P.HOL - 0.22) / 0.5, 0, 1);
    dark[0] *= 0.42; dark[1] *= 0.38; dark[2] *= 0.38; const flesh = (o, d, q, g, g2) => { // d: 0 at the vessel ring .. 1 at the skin
      const k = clamp(fl * 1.15 - 0.12 + (d - 0.45) * lerp(0.35, 0.95, 1 - Math.abs(fl - 0.5) * 2) * (fl > 0.05 ? 1 : 0) + (g2 - 0.5) * 0.3 * fl, 0, 1); mx(o.c, wh, red, k); mx(o.c, o.c, cream, 0.12 * g); };
    const core = 0.33 + 0.07 * h(1) + 0.05 * P.HOL, nV = 26 + Math.floor(h(2) * 8), c0 = h(3) * TAU, wob = a => 1 + 0.16 * Math.sin(a * 2 + c0) + 0.1 * Math.sin(a * 3 + c0 * 2) + 0.05 * Math.sin(a * 7);
    const thread = (o, u, q, d, g) => { const f = Math.abs(((u % 1) + 1) % 1 - 0.5), w = 0.04 + 0.05 * (1 - d); mx(o.c, o.c, cream, (0.3 + 0.35 * fl) * ss(w * 2.4, w * 0.4, f) * ss(0, 0.1, d) * ss(1, 0.82, d) * (0.5 + 0.7 * g)); o.h += 0.004 * ss(w * 2, 0, f); };
    const across = (q, a, o) => {
      const x = Math.cos(a) * q, y = Math.sin(a) * q, g = n3(x * 22 + sd, 4, y * 22), g2 = n3(x * 5 + sd, 9, y * 5), cr = core * wob(a) * (1 + (g2 - 0.5) * 0.3), d = clamp((q - cr) / (1 - cr), 0, 1); o.h = 0.006 * (g - 0.5); o.w = 0.7;
      if (q < cr) { const e = q / cr; mx(o.c, wh, red, clamp(fl * 1.5 - 0.72, 0, 1) * (0.6 + 0.4 * g2)); mx(o.c, o.c, cream, 0.3 * g); const hr = hol * (0.45 + 0.5 * h(5)), ho = e - hr * (1 + 0.5 * (g2 - 0.5) + 0.25 * Math.sin(a * 3 + c0)); if (hr > 0.05) { const k = ss(0.05, -0.12, ho); mx(o.c, o.c, dark, k); o.h -= 0.22 * k * hol; mx(o.c, o.c, cream, 0.3 * ss(0.07, 0, Math.abs(ho))); } }
      else { flesh(o, d, q, g, g2); thread(o, a / TAU * nV + 0.35 * (g2 - 0.5) + 0.15 * Math.sin(d * 5 + a * 3), q, d, g); }
      mx(o.c, o.c, cream, (0.35 + 0.4 * fl) * ss(0.035, 0.006, Math.abs(q - cr))); mx(o.c, o.c, skin, ss(0.955, 0.985, q)); if (P.ink > 0.12) mx(o.c, o.c, skin, 0.5 * ss(0.86, 0.96, q));
    };
    // stem to tip: a carrot-shaped core hangs from the stem and the threads sweep out and down
    const end = 0.8 - 0.08 * h(6), cw = s => core * 1.05 * Math.pow(Math.max(0, 1 - s / end), 0.62) * (0.75 + 0.6 * ss(0, 0.22, s)) + 0.012;
    const along = (x, s, o) => {
      const q = Math.abs(x), sg = x < 0 ? 1 : 2, g = n3(x * 20 + sd, 4, s * 30), g2 = n3(x * 4 + sd, 9, s * 7), cr = s < end ? cw(s) * (1 + (g2 - 0.5) * 0.35) * (1 + 0.12 * Math.sin(s * 14 + sg * 2 + c0)) : 0, d = clamp((q - cr) / (1 - cr), 0, 1), low = ss(end - 0.05, 1, s); o.h = 0.006 * (g - 0.5); o.w = 0.7;
      if (q < cr) { const e = q / cr; mx(o.c, wh, red, clamp(fl * 1.5 - 0.72, 0, 1) * (0.6 + 0.4 * g2)); mx(o.c, o.c, cream, 0.3 * g); const hr = hol * (0.4 + 0.5 * h(5)) * ss(0.06, 0.24, s) * ss(end, end - 0.3, s), ho = e - hr * (1 + 0.6 * (g2 - 0.5)); if (hr > 0.05) { const k = ss(0.05, -0.12, ho); mx(o.c, o.c, dark, k); o.h -= 0.22 * k * hol; mx(o.c, o.c, cream, 0.3 * ss(0.07, 0, Math.abs(ho))); } }
      else { flesh(o, Math.max(d, low), q, g, g2); const u = (s - 0.42 * Math.pow(d, 1.35) * (1 - s * 0.55)) * 15 + 0.4 * (g2 - 0.5) + sg * 0.4; if (s < 0.97) thread(o, u, q, d, g); }
      if (s < end) mx(o.c, o.c, cream, (0.35 + 0.4 * fl) * ss(0.04, 0.006, Math.abs(q - cr))); mx(o.c, o.c, L([206, 216, 140]), 0.6 * ss(0.07, 0, s) * ss(0.5, 0.15, q)); if (P.WS > 0.2 || P.fl < 0.7) mx(o.c, o.c, wh, 0.35 * ss(0.2, 0.02, s)); mx(o.c, o.c, skin, ss(0.955, 0.985, q)); if (P.ink > 0.12) mx(o.c, o.c, skin, 0.5 * ss(0.86, 0.96, q));
    };
    return { across, along, seeds: () => [], seedCol: L([226, 186, 90]), halo: cream, wetSeed: 0 };
  }

  /* ---------- the outside dressing for the cut view: seeds, or the leafy coat ---------- */
  function frame(f, t, a) { const o = { x: 0, y: 0, z: 0 }, p = (u, b) => { f(clamp(u, 0, 1), b, o); return [o.x, o.y, o.z]; }, P = p(t, a), A = p(t + 0.012, a), B = p(t - 0.012, a), C = p(t, a + 0.05), D = p(t, a - 0.05), d = [A[0] - B[0], A[1] - B[1], A[2] - B[2]], u = [C[0] - D[0], C[1] - D[1], C[2] - D[2]]; const N = [u[1] * d[2] - u[2] * d[1], u[2] * d[0] - u[0] * d[2], u[0] * d[1] - u[1] * d[0]], l = Math.hypot(...N) || 1, m = Math.hypot(...d) || 1; return { P, N: N.map(x => x / l), D: d.map(x => x / m) }; }
  function dress(T, P, v, rp, from, a0, a1) {
    const G = new T.Group(), f = body0(P, v), all = a1 - a0 > 6.2, S = seeds(P, v).filter(s => { if (s[0] < from + 0.012) return false; if (all) return true; const a = ((s[1] - a0) % TAU + TAU) % TAU; return a > 0.05 && a < a1 - a0 - 0.05; }), sz = seedK(P), m = new T.Matrix4(), V = a => new T.Vector3(a[0], a[1], a[2]), col = new T.Color(), c = [0, 0, 0], q = [0, 0, 0], ink = seedInk(P, rp); if (!S.length) return G;
    const M = new T.InstancedMesh(new T.SphereGeometry(1, 10, 7), new T.MeshPhysicalMaterial({ roughness: 0.42, clearcoat: 0.35 }), S.length); S.forEach((s, i) => { const F = frame(f, s[0], s[1]), n = V(F.N), d = V(F.D), x = new T.Vector3().crossVectors(d, n).normalize(), k = sz * (0.88 + 0.26 * hash(i, v)); m.makeBasis(x, d, n).scale(new T.Vector3(k * 0.58, k, k * 0.42)); m.setPosition(V(F.P).addScaledVector(n, 0.012 * (0.4 + P.SX))); M.setMatrixAt(i, m); ink(hash(i, 9), c); col.setRGB(c[0], c[1], c[2]); M.setColorAt(i, col); }); G.add(M);
    if (P.mur) { const pos = [], cl = [], idx = [], g0 = L([86, 138, 52]), g1 = L([176, 200, 96]); S.forEach((s, i) => { const F = frame(f, s[0], s[1]), l = (0.17 + 0.13 * hash(i, v + 3)) * clamp(1.7 / P.L, 0.6, 1.15), side = [F.D[1] * F.N[2] - F.D[2] * F.N[1], F.D[2] * F.N[0] - F.D[0] * F.N[2], F.D[0] * F.N[1] - F.D[1] * F.N[0]], o = pos.length / 3; for (const [u, w] of [[0, 0.1], [0.4, 0.2], [0.75, 0.13], [1, 0]]) for (const k of [-1, 1]) { for (let e = 0; e < 3; e++) pos.push(F.P[e] + F.N[e] * u * l * 0.92 + F.D[e] * u * u * l * 0.5 + side[e] * w * l * 1.5 * k); mx(q, g0, g1, u * 0.8 + 0.2 * hash(i, 4)); cl.push(q[0], q[1], q[2]); } for (let r = 0; r < 3; r++) { const b = o + r * 2; idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); } });
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(cl, 3)); g.setIndex(idx); g.computeVertexNormals(); G.add(new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.6 }))); }
    return G;
  }
  const body0 = (P, v) => at(P, v);

  const skin = P => P.GLS > 0.42 ? 'fruit_wet' : 'fruit_satin', mesh = P => P.L < 2 ? [44, 48] : P.L > 5 || P.FAN > 0.4 ? [84, 100] : [64, 72];
  const model = { at, seeds, count, seedK, seedInk, paint, inside, key, skin, mesh, dress, fine: 1, sepal: { n: 10, len: P => (P.L < 2 ? 0.78 : 0.62) * (0.8 + 0.5 * P.CAL) * (P.EL > 1.6 ? 1.35 : 1), w: 0.1 } };
  window.STRAWS = model; if (window.CROSS && CROSS.crop('strawberry')) CROSS.crop('strawberry').model = model;
})();

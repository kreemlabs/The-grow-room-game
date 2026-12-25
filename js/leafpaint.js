/* What happens inside a leaf: how colour spreads through it, how it fades, and how it gets hurt.
 *
 * plant3d.js paints the healthy leaf (veins, grain, sheen); LEAFPAINT.apply then recolours that painting pixel by pixel. Each pixel knows how far it
 * is from the margin, from the midrib and from the nearest side vein, and noise bends every boundary, so nothing is ever a clean band or a round dot:
 *   - pigment (purple, red, near black) gathers at the margins and between the veins and thins out to a lighter shade, then green, in the leaf's centre
 *   - fading yellows from the margins and between the veins; the midrib, the veins and the foot of the leaf hold their green longest
 *   - dead tissue is papery tan inside with a dark, uneven rim and a yellowing halo, and grows in from the tips and margins or out from small flecks
 * The brightness of the painting underneath is kept, so veins and grain still show through every colour.
 *
 * fx: y fade, l light bleach, mg, ca, k, p shortages, pm mildew, burn feed burn, ht crisped margins (all 0..1), dead, v variant (which leaf this is),
 *     ps which plant, tone { st pattern (0 margins, 1 centre line, 2 surround, 3 solid, 4 coloured veins, 5 green veins, 6 from the tip, 7 marbled, 8 dark with gilded edges, 9 pale veins drawn on it, 10 a lime midrib), d deep colour, m the lighter shade toward the centre, g the green (or, on an old leaf, gold) underneath, v the shade of veins left standing, e gilded edge, tp tip, k how far it has spread, soft } */
(function () {
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x, sm = x => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };
  const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) ^ 0x5bd1e995; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const LAT = new Float32Array(4096); for (let i = 0; i < 4096; i++) LAT[i] = hash(i, 71);
  const vn = (x, y, s) => { // smooth value noise, 0..1
    const xi = Math.floor(x), yi = Math.floor(y); let u = x - xi, v = y - yi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const a = (yi * 67 + xi + s * 131) & 4095, b = a + 67 & 4095, p = LAT[a], q = LAT[b];
    return p + (LAT[a + 1 & 4095] - p) * u + (q + (LAT[b + 1 & 4095] - q) * u - p - (LAT[a + 1 & 4095] - p) * u) * v;
  };
  const cvOf = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const C = { lime: [142, 154, 70], gold: [176, 164, 84], amber: [146, 122, 68], bleach: [212, 206, 164], rim: [56, 40, 30], rust: [100, 72, 50], tan: [134, 112, 84], paper: [172, 156, 128], dark: [74, 56, 44], pm: [230, 233, 226], bronze: [86, 58, 62], olive: [92, 96, 62] };

  // g: the painted leaf (origin at its foot, tip at -L), b: its bump map. o: { L, Wd, Ww, Hh, prof(t) or null, lat: veins { n, slope } , col, seed }
  function apply(g, b, o, fx) { 
    const { L, Wd, Ww, Hh, col } = o, q = o.step || 2, w = Math.ceil(Ww / q), h = Math.ceil(Hh / q), n = w * h, sd = (o.seed || 0) + (fx.v || 0) * 37 + (fx.ps || 0) * 151 + 5, T = fx.tone;
    const R = k => hash(sd * 7 + 3, k), asp = L / Wd, y = fx.y || 0, mg = fx.mg || 0, ca = fx.ca || 0, kk = fx.k || 0, ps = fx.p || 0, pm = fx.pm || 0, burn = fx.burn || 0, ht = fx.ht || 0, li = fx.l || 0, dead = !!fx.dead;
    const nec = new Float32Array(n).fill(-9), wht = pm > 0.02 ? new Float32Array(n) : null; // nec: how deep inside dead tissue, in half leaf widths (below 0: how far outside)
    const wAt = t => t <= 0 || t >= 1 ? 0 : o.prof ? o.prof(t) : Math.sin(Math.PI * Math.pow(t, 0.7));
    const each = (cx, cy, r, f) => { // pixels within r (in half widths) of a point given in half widths from the midrib and along the leaf
      const px = (cx * Wd + Ww / 2) / q, py = (Hh - 4 - cy * Wd) / q, pr = r * Wd / q;
      for (let j = Math.max(0, Math.floor(py - pr)); j < Math.min(h, py + pr + 1); j++) for (let i = Math.max(0, Math.floor(px - pr)); i < Math.min(w, px + pr + 1); i++) f(j * w + i, (i + 0.5 - px) * q / Wd, (j + 0.5 - py) * q / Wd);
    };
    // flecks: a few clusters of many small ones and the odd big one, each with a ragged outline of its own
    const flecks = (amt, count, r0, r1, sk, low) => {
      const m = Math.round(count * amt), nc = 2 + Math.floor(R(sk) * 3);
      for (let i = 0; i < m; i++) {
        const c = Math.floor(R(sk + 9 + i) * nc), free = R(sk + 60 + i) < 0.4, t = clamp(free ? 0.08 + R(sk + 120 + i) * 0.86 : (low ? 0.15 : 0.2) + R(sk + c * 3 + 400) * 0.65 + (R(sk + 180 + i) + R(sk + 240 + i) - 1) * 0.24, 0.05, 0.96), ww = wAt(t);
        const x = (free ? R(sk + 300 + i) * 2 - 1 : clamp((R(sk + c * 3 + 401) * 1.5 - 0.75) + (R(sk + 360 + i) - 0.5) * 0.9, -0.97, 0.97)) * ww, r = (r0 + (r1 - r0) * Math.pow(R(sk + 420 + i), 3)) * (0.55 + 0.6 * amt), el = 0.65 + R(sk + 480 + i) * 0.7, an = R(sk + 540 + i) * 3.1, ca1 = Math.cos(an), sa1 = Math.sin(an), s2 = sd + i * 3;
        each(x, t * asp, r * 1.4 + 0.36, (id, dx, dy) => { const e1 = (dx * ca1 + dy * sa1) * el, e2 = (dy * ca1 - dx * sa1) / el, d = r * (0.62 + 0.76 * vn(dx / r * 1.7 + 9, dy / r * 1.7 + 9, s2)) - Math.hypot(e1, e2); if (d > nec[id]) nec[id] = d; });
      }
    };
    if (ca > 0.04) flecks(ca, 46, 0.03, 0.24, 1000, false);
    if (mg > 0.45) flecks((mg - 0.4) * 1.2, 22, 0.03, 0.14, 2000, true);
    if (ps > 0.3) flecks((ps - 0.2) * 1.1, 13, 0.08, 0.42, 3000, true);
    if (y > 0.5) flecks((y - 0.45) * 1.4, 16, 0.025, 0.13, 5000, true); // an old leaf freckles before it dries
    if (kk > 0.4) flecks((kk - 0.35), 14, 0.03, 0.12, 6000, true);
    if (wht) { // mildew: round, soft colonies of white dust that run into each other
      const m = 3 + Math.round(pm * 11);
      for (let i = 0; i < m; i++) { const t = 0.08 + R(4000 + i) * 0.8, x = (R(4050 + i) * 1.8 - 0.9) * wAt(t), r = (0.12 + 0.34 * R(4100 + i)) * (0.55 + pm * 0.9); each(x, t * asp, r * 1.5, (id, dx, dy) => { const d = 1 - Math.hypot(dx, dy) / r * (0.75 + 0.5 * vn(dx / r * 2 + 5, dy / r * 2 + 5, sd + i)); if (d > 0) wht[id] = 1 - (1 - wht[id]) * (1 - sm(d * 1.3)); }); }
    }
    // the pigment's own habits differ from leaf to leaf: a clear green centre, a pale flush all through, or one half further along than the other
    const vv = (fx.v || 0) % 3, coreV = vv === 0 ? 0.85 : vv === 1 ? 0.3 : 0.6, skew = vv === 2 ? (R(1) < 0.5 ? -0.3 : 0.3) : (R(1) - 0.5) * 0.16, sideY = (R(2) - 0.5) * 0.3;
    const lv = o.lat, cv = cvOf(w, h), cx = cv.getContext('2d'), id = cx.createImageData(w, h), D = id.data;
    const bv = cvOf(w, h), bx = bv.getContext('2d'), ib = bx.createImageData(w, h), E = ib.data; let anyNec = false;
    // no two leaves carry quite the same shade: some warmer, some cooler, some further on
    const wm = (R(3) - 0.35) * (T && !T.soft ? 22 : 7), dk = 1 + (R(4) - 0.5) * (T && !T.soft ? 0.3 : 0.12), tint = c => [clamp(c[0] * dk + wm, 0, 255), clamp(c[1] * dk, 0, 255), clamp(c[2] * dk - wm * 0.8, 0, 255)], Td = T && tint(T.d), Tm = T && tint(T.m), kv = T && !T.soft ? 0.7 + R(5) * 0.45 : 1;
    const tipK = burn * 0.44, edgeK = kk * 0.62, edgeB = burn * 0.3, edgeH = ht * 0.5;
    for (let j = 0; j < h; j++) {
      const t = (Hh - 4 - (j + 0.5) * q) / L; if (t < -0.02 || t > 1.02) continue; const ww = Math.max(0.02, wAt(t));
      for (let i = 0; i < w; i++) {
        const x = ((i + 0.5) * q - Ww / 2) / Wd, ax = Math.abs(x); if (ax > ww * 1.25 + 0.04) continue; const p = j * w + i, u = Math.min(1, ax / ww), ya = t * asp, ed = Math.max(0, ww - ax);
        const n1 = vn(x * 1.7 + 11, ya * 1.1 + 3, sd), n2 = vn(x * 5 + 31, ya * 4 + 7, sd + 1), n3 = vn(x * 17 + 51, ya * 14 + 17, sd + 2), nn = n1 * 0.6 + n2 * 0.4;
        // the nearest side vein: they leave the midrib and climb outward, so a pixel's place among them slides with its distance from the midrib
        let vd = 1; if (lv) { const f = (t - lv.slope * u * (1 - 0.18 * u) * ww) * lv.n + lv.off, fr = f - Math.floor(f); vd = clamp(Math.min(fr, 1 - fr) * 2 + (n2 - 0.5) * 0.35, 0, 1); }
        const vk = Math.max(lv ? (1 - sm(vd / 0.55)) * (1 - 0.45 * u) : 0, 1 - sm(ax / 0.13)); // 1 on a vein
        const core = (1 - u * u) * (1 - 0.75 * sm(t * 1.15)); // the middle and foot of the leaf
        let r = col[0], gg = col[1], bb = col[2], a = 0;
        const over = (c, k) => { if (k <= 0) return; if (k > 1) k = 1; const a2 = k + a * (1 - k); r = (c[0] * k + r * a * (1 - k)) / a2; gg = (c[1] * k + gg * a * (1 - k)) / a2; bb = (c[2] * k + bb * a * (1 - k)) / a2; a = a2; };
        if (ps > 0.03) { over([58, 80, 66], ps * 0.4); over(C.bronze, 0.78 * sm((ps * 0.95 + (nn - 0.5) * 2 + u * 0.25 - vk * 0.2 - 0.62) / 0.6)); }
        if (mg > 0.03) { const s = sm((mg * 1.5 + 0.35 * u + 0.3 * t + 0.5 * nn - 0.95 * vk - 0.62) / 0.5); over(mix(C.lime, C.gold, sm(mg * 1.3 - 0.4 + n2 * 0.5)), s * 0.88); }
        if (y > 0.03) {
          const s = sm((y * 2.05 + 0.3 * u + 0.18 * t + 0.75 * (n1 - 0.5) + sideY * Math.sign(x) * u + 0.35 * (n2 - 0.5) - 0.34 * vk * (1.25 - y) - 0.6 * core * (1.15 - y) - 0.34) / 0.95);
          over(mix(mix(C.lime, C.gold, sm(s * 1.4 - 0.35 + (n2 - 0.5) * 0.5)), C.amber, sm(y * 1.5 + u * 0.5 + n1 * 0.7 + n2 * 0.4 - 1.65)), s * (0.7 + 0.22 * y));
        }
        if (T) {
          const k = clamp(T.k * kv, 0, 1), N = 0.85 * (n1 - 0.5) + 0.25 * (n2 - 0.5), st = T.st || 0, foot = (1 - u) * (1 - sm(t * 3.2)); let s, deep, pale = 1; // s: how much pigment stands here, deep: how dark it is
          if (st === 1) { s = sm((k * 1.15 + 1.35 * (0.42 - u * (0.55 + 0.9 * n2)) + 0.75 * (lv ? 1 - sm(vd / 0.6) : 0) * (1 - 0.6 * u) + 0.8 * N - 0.3 * (1 - k) - 0.62) / 0.85); deep = sm(s * 1.25 - 0.55 + 0.35 * (0.5 - u) + 0.7 * (n2 - 0.5)); pale = 0.75; } // a flame down the middle, licking out along the veins
          else if (st === 2) { s = sm((k * 0.55 + 2.3 * (u - 0.8) + 0.75 * sm((t - 0.72) / 0.28) + 0.55 * (n2 - 0.5) + 0.25 * (n1 - 0.5) - 0.12 * vk + 0.1) / 0.42); deep = sm(s * 1.3 - 0.5 + 1.1 * (u - 0.7) + 0.4 * (n3 - 0.5)); } // a rim all the way round a clean green middle
          else if (st === 3) { s = sm((k * 1.9 + 0.35 * N - 0.55 * foot - 0.1) / 0.8); deep = sm(0.62 + 0.75 * N + 0.25 * (u - 0.5) - 0.25 * foot - 0.35 * (1 - k)); pale = 0.8; } // the whole leaf, deeper and lighter by turns
          else if (st === 4) { const rib = Math.max(lv ? (1 - sm(vd / (0.5 + 0.35 * n2))) * (1 - 0.35 * u) : 0, 1 - sm(ax / 0.2)); s = Math.max(rib * (0.55 + 0.6 * n1) * sm(k * 1.7 + 0.5 * N), 0.34 * k * sm(0.5 + 1.6 * N + 0.4 * (u - 0.5))); deep = sm(rib * 1.3 - 0.25 + 0.3 * (n2 - 0.5)); pale = 0; } // the veins themselves
          else if (st === 5) { s = sm((k * 1.55 + 0.2 * (u - 0.5) + 0.6 * N - (0.55 + 0.8 * n1) * vk * (1.35 - 0.6 * k) - 0.35 * foot - 0.2) / 0.85); deep = sm(s * 1.2 - 0.45 + 0.5 * (n2 - 0.5) + 0.3 * vd); pale = 0; } // the tissue between, with a net of green veins left standing
          else if (st === 6) { s = sm((k * 1.05 + 1.75 * (t - 0.62) + 0.5 * N + 0.15 * (u - 0.5) - 0.12 * vk - 0.05) / 0.75); deep = sm(s * 1.2 - 0.6 + 0.8 * (t - 0.45) + 0.4 * (n2 - 0.5)); } // washed down from the tip
          else if (st === 7) { s = sm((k * 0.8 + 2.3 * (0.42 * vn(x * 3.1 + 5, ya * 2.1 + 40, sd + 12) + 0.4 * n2 + 0.18 * n3 - 0.5) - 0.2 * vk - 0.14) / 0.85); deep = sm(s - 0.45 + 0.9 * (n1 - 0.5) + 0.5 * (n2 - 0.5)); } // marbled: broken patches of every size, held in by the veins
          else if (st === 8) { const rim = ed - (0.62 * n1 * n1 + 0.22 * n2 - 0.08 + 0.1 * (1 - vd)) * (0.5 + 0.8 * t); s = sm((k * 1.5 + 0.4 * N - 0.2) / 0.7) * sm(rim / 0.3 + 0.5 - 0.4 * (n3 - 0.5)); deep = sm(0.35 + rim * 1.1 + 0.6 * (n2 - 0.5) - 0.3 * (1 - k)); pale = 0.5; } // dark heart, light saw teeth
          else if (st === 9) { s = sm((k * 1.7 + 0.35 * N - 0.4 * foot - 0.1) / 0.8); deep = sm(0.35 + 0.8 * (vd - 0.35) + 0.7 * (n2 - 0.5) - 0.3 * (1 - k)); pale = 0; } // the tissue is dyed, the veins are not
          else if (st === 10) { s = sm((k * 1.8 + 0.3 * N - 0.75 * foot - 0.1) / 0.8); deep = sm(0.72 + 0.7 * N - 0.35 * foot - 0.35 * (1 - k)); pale = 0; }
          else { s = sm((k * 1.75 + 0.5 * (u - 0.45) + 0.32 * (t - 0.4) + N + skew * Math.sign(x) * Math.min(1, ax * 6) - 0.32 * vk * (1.3 - k) - core * coreV - 0.42) / (T.soft ? 1.25 : 0.72)); // in from the margins
            deep = sm(s * 1.35 - 0.72 + 0.65 * (u - 0.45) + 0.55 * (n2 - 0.5) + 0.35 * (n1 - 0.5) - 0.22 * vk - 0.45 * core * (1.2 - coreV)); }
          if (T.g) over(T.g, 0.75 * (1 - s) * (T.soft ? 0.95 : 1)); // where the pigment is thin the leaf's own green shows
          over(mix(Tm, Td, deep), s * (0.62 + 0.34 * deep) * (T.soft ? 1 : 0.55 + 0.45 * sm(k * 1.7))); // a leaf that only hints at colour stays a thin blush
          if (st === 8 && T.e) over(T.e, 0.85 * (1 - s) * sm(k * 1.6) * sm(1.1 - ed * 1.9));
          if (T.e && st !== 8) over(T.e, 0.7 * sm(1 - (ed - 0.34 * T.ew * n1 * (0.4 + 0.9 * t)) / 0.2) * (0.55 + 0.6 * n2) * (T.soft ? 1 : sm(k * 1.6))); // an edge of its own shade, wider here and thinner there
          if (T.tp) over(T.tp, 0.8 * sm((t - 0.86 + 0.16 * (n1 - 0.5) + 0.05 * u) / 0.16) * sm(k * 1.5));
          if (vk > 0.35 && !T.soft) over(mix(Tm, [226, 214, 190], 0.22), (vk - 0.35) * 0.42 * s * pale); // veins a paler shade of the same colour
          const vis = T.soft ? T.rk || 0 : sm(k * 1.8);
          if (T.v && lv) over(T.v, (1 - sm(vd / ((0.17 + 0.16 * n2) * (T.vw || 1)))) * (0.95 - (T.vf || 0.35) * u) * (0.45 + 0.4 * n1) * vis); // side veins drawn in their own colour, fading outward
          if (T.r) over(T.r, (1 - sm(ax / ((0.045 + 0.075 * (1 - t)) * (T.rw || 1) + (st === 10 ? 0.16 * foot : 0)))) * (0.72 + 0.28 * n1) * vis); // and the midrib in its own
        }
        if (T && !T.soft && a) { const rl = (lv ? 0.8 + 0.3 * sm(vd / 0.8) * (1 - 0.3 * u) : 1) * (0.93 + 0.14 * n3) * (1 - 0.16 * sm((u - 0.7) / 0.3)); r *= rl; gg *= rl; bb *= rl; } // the tissue swells up between the veins: without this a strong colour lies flat as paper
        if (li > 0.03) over(mix(C.gold, C.bleach, sm(li * 1.4 + n2 * 0.4 - 0.2)), 0.84 * sm((li * 1.4 + 0.45 * t + 0.8 * (nn - 0.5) - 0.7 * vk * (1.25 - li) - 0.45 * core - 0.5) / 0.7));
        // dead tissue
        if (dead) over(C.olive, 0.95);
        let s = nec[p]; const bite = vn(ya * 1.3 + 77, x > 0 ? 3.5 : 9.5, sd + 4), fr = (n2 - 0.5) * 0.18 + (n3 - 0.5) * 0.07;
        if (tipK > 0.01) s = Math.max(s, (tipK * (0.55 + 0.9 * vn(x * 3.2 + 60, 1.5, sd + 6)) - (1 - t)) * asp * 0.42 + fr * 0.8);
        const edge = edgeK * (0.35 + 1.1 * bite) * (0.12 + 1.05 * sm(t * 1.3)) + edgeB * (0.1 + 1.1 * bite * bite) * sm(t * 1.8 - 0.55) + edgeH * (0.15 + bite) * sm(t * 1.6 - 0.2);
        if (edge > 0.02) s = Math.max(s, (edge * (0.75 + 0.5 * n2) - ed * 1.25) * 0.8 + fr * 0.7 - 0.05);
        if (y > 0.62) s = Math.max(s, ((y - 0.6) * 1.25 * (0.3 + bite) - (1 - t) * 1.6 * (0.4 + n1) - ed * 0.25) * 0.8 + fr);
        if (dead) s = Math.max(s, (nn - 0.24) * 0.9 + 0.25 * u);
        if (s > -0.42 && !dead) { const hw = Math.min(0.34, 0.13 + 0.3 * (edge + tipK + ca * 0.12)), hk = sm(1 + s / hw); if (hk > 0) over(mix(C.gold, C.amber, sm(1.6 + s / hw * 2 - 0.8)), hk * (0.5 + 0.35 * n2) * (1 - 0.3 * vk) * (T && !T.soft ? 0.45 : 1)); } // the yellowing that runs ahead of it
        if (s > -0.012) {
          const din = s < 0 ? 0 : s, rim = 1 - sm((din - 0.012) / 0.05), pale = sm((din - 0.05) / 0.22) * (0.4 + 0.75 * n2), stk = 0.5 + 0.5 * vn(x * 9 + 4, ya * 2.2, sd + 8);
          let c = mix(mix(C.rust, C.tan, clamp(pale + (stk - 0.5) * 0.5, 0, 1)), C.paper, sm(pale * 1.3 - 0.55)); if (ps > 0.3 && ps >= ca && ps >= kk) c = mix(c, C.dark, 0.6);
          if (dead) c = mix(c, C.olive, 0.6 * sm(1.4 - nn * 2.2 + core * 0.5)); c = mix(c, C.rim, rim * (dead ? 0.35 : 0.72)); c = mix(c, C.rim, sm((n3 - 0.72) * 5) * 0.35);
          over(c, sm((s + 0.012) / 0.026) * 0.97); anyNec = true; const e = p * 4, z = 118 + (n3 - 0.5) * 150 + (n2 - 0.5) * 80 - rim * 40; E[e] = E[e + 1] = E[e + 2] = z; E[e + 3] = 170 * sm(s / 0.04);
        }
        if (wht && wht[p] > 0.01) { const gn = hash(p, sd); over(C.pm, wht[p] * (0.42 + 0.5 * pm) * (0.35 + 0.75 * n3 + 0.4 * (gn - 0.5))); }
        const e = p * 4; D[e] = r; D[e + 1] = gg; D[e + 2] = bb; D[e + 3] = a * 255;
      }
    }
    cx.putImageData(id, 0, 0);
    if (T && T.soft && !(y + mg + ca + kk + ps + pm + burn + ht + li) && !dead) { // a healthy green leaf: a light wash is enough, and it saves reading the painting back from the graphics chip
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.9; g.imageSmoothingEnabled = true; g.drawImage(cv, 0, 0, w * q, h * q); g.restore(); cv.width = cv.height = bv.width = bv.height = 0; return;
    }
    // lay it on: the new colour takes over, the light and dark of the painted veins and grain stay
    const up = cvOf(Ww, Hh), ux = up.getContext('2d', { willReadFrequently: true }); ux.imageSmoothingEnabled = true; ux.imageSmoothingQuality = 'high'; ux.drawImage(cv, 0, 0, w * q, h * q);
    const O = ux.getImageData(0, 0, Ww, Hh).data, im = g.getImageData(0, 0, Ww, Hh), I = im.data; let lum0 = 0, ln = 0; for (let e = 0; e < I.length; e += 52) if (I[e + 3] > 200) { lum0 += I[e] * 0.3 + I[e + 1] * 0.59 + I[e + 2] * 0.11; ln++; } lum0 = Math.max(12, lum0 / Math.max(1, ln));
    for (let e = 0; e < I.length; e += 4) {
      const a = O[e + 3] / 255; if (!a || !I[e + 3]) continue; const lr = clamp((I[e] * 0.3 + I[e + 1] * 0.59 + I[e + 2] * 0.11) / lum0, 0.5, 2.2), k = lr < 1 ? 1 + (lr - 1) * 0.75 : 1 + 0.42 * (1 - Math.exp((1 - lr) * 1.5)); // a pale rib stays pale, but never glows
      I[e] = I[e] + (O[e] * k - I[e]) * a; I[e + 1] = I[e + 1] + (O[e + 1] * k - I[e + 1]) * a; I[e + 2] = I[e + 2] + (O[e + 2] * k - I[e + 2]) * a;
    }
    g.putImageData(im, 0, 0);
    if (anyNec) { bx.putImageData(ib, 0, 0); b.save(); b.setTransform(1, 0, 0, 1, 0, 0); b.globalCompositeOperation = 'source-atop'; b.drawImage(bv, 0, 0, w * q, h * q); b.restore(); }
    for (const c of [cv, bv, up]) c.width = c.height = 0;
  }

  // a leaf colour that is not green (purple basil, red flush, plum bud leaves): the green it sits on and the lighter shade it passes through
  function toneOf(c, k, green) {
    const [r, g, b] = c, l = r * 0.3 + g * 0.59 + b * 0.11; if (l > 165 || !(r > g * 1.16 && (b > g * 0.62 || r > g * 1.4) || b > g * 1.06 && r > g * 0.85)) return null;
    return { d: c, m: lighter(c), g: green || mix([78, 108, 50], [l * 0.9, l * 1.2, l * 0.55], 0.45), k };
  }
  // purples lighten to lilac and rose, reds and browns to coral, copper and tan
  function lighter(c) { const [r, g, b] = c, l = r * 0.3 + g * 0.59 + b * 0.11, up = b > r * 0.78 ? [138, 90, 134] : b > g * 1.15 ? [164, 84, 82] : [176, 128, 84]; return mix(c, up, l < 45 ? 0.42 : 0.55); }
  /* The shades a coloured plant's leaves come in, drawn from photographs. d: the young top leaves, m: the lighter shade of it, mid and old: what it becomes on older leaves as
     the green underneath goes and yellow is left (purple over green is dusk, over yellow it is red, then orange), st: which patterns suit it, u: the underside */
  const WAYS = {
    violet: { d: [84, 32, 92], mid: [132, 46, 66], old: [186, 98, 54] },
    dusk: { d: [66, 46, 84], m: [122, 100, 136], mid: [146, 58, 62], old: [196, 110, 48], st: [3, 5, 6, 0] },
    tiger: { d: [74, 36, 66], m: [124, 84, 116], mid: [104, 46, 50], old: [150, 84, 50], v: [172, 178, 104], st: [9, 9, 5, 10] },
    slate: { d: [40, 46, 72], m: [82, 90, 112], mid: [92, 52, 72], old: [172, 104, 62], v: [112, 144, 92], u: [88, 56, 84], st: [9, 10, 3, 5] },
    magenta: { d: [122, 38, 86], m: [164, 96, 134], mid: [136, 44, 62], old: [196, 98, 62], tp: [158, 148, 132], st: [3, 6, 0, 3] },
    ink: { d: [36, 18, 42], m: [92, 58, 100], mid: [88, 34, 42], old: [158, 82, 44] },
    ember: { d: [44, 24, 38], m: [96, 54, 62], mid: [102, 44, 38], old: [176, 92, 40], v: [150, 104, 62], e: [200, 160, 58], st: [8, 8, 9, 3] },
    lacquer: { d: [26, 22, 30], m: [62, 56, 70], mid: [74, 40, 42], old: [152, 92, 46], v: [128, 160, 72], tp: [150, 130, 62], u: [74, 44, 60], st: [10, 3, 10, 9] },
    wine: { d: [96, 32, 32], mid: [142, 52, 38], old: [188, 104, 48] },
    rose: { d: [128, 58, 76], m: [172, 118, 124], mid: [150, 72, 62], old: [196, 122, 62], tp: [184, 104, 52], v: [186, 164, 112], st: [3, 9, 0, 6] },
    copper: { d: [118, 56, 34], m: [168, 112, 70], mid: [164, 78, 36], old: [196, 126, 50], v: [160, 164, 84], e: [190, 158, 66], st: [9, 8, 0, 5] },
    blush: { d: [118, 48, 62], mid: [156, 66, 46], old: [192, 116, 52], e: [196, 164, 66], st: [0, 8, 6, 5] },
    gold: { d: [156, 132, 52], m: [186, 166, 84], mid: [176, 140, 52], old: [190, 134, 54], st: [0, 6, 5, 2] },
  }, dim = (c, k) => c.map(v => v * k); // Inspect's lamps lift every colour a good deal, so the older shades are laid on darker than they should look
  /* No two plants wear a colourway alike. combo() takes one as a starting point. The midrib, side veins, edge and the path the old leaves take come from the plant's
     genes (parts, PHENO.leafGenes); the shade (blended toward a second colourway), the tips, the yellow underneath and the four patterns are this one plant's own. The parts multiply, so there is no list of looks. */
  const KIN = { violet: ['dusk', 'magenta', 'slate', 'tiger', 'ink'], dusk: ['violet', 'slate', 'rose', 'ink'], tiger: ['violet', 'wine', 'dusk'], slate: ['dusk', 'ink', 'violet'], magenta: ['violet', 'rose', 'wine'], ink: ['violet', 'slate', 'wine'], ember: ['ink', 'wine', 'copper'],
    lacquer: ['slate', 'ink', 'ember'], wine: ['magenta', 'copper', 'ink', 'rose'], rose: ['magenta', 'copper', 'dusk'], copper: ['wine', 'rose', 'ember'], blush: ['wine', 'rose', 'magenta', 'copper'], gold: ['gold'] };
  const LINE = { lime: [122, 154, 68], cream: [184, 176, 130], yellow: [182, 156, 66], purple: [90, 36, 92], ruby: [128, 32, 52], pink: [158, 86, 116], dark: [36, 18, 36] };
  const PATHS = { fire: [[146, 58, 62], [196, 110, 48]], peach: [[172, 92, 92], [208, 154, 108]], copper: [[122, 58, 38], [174, 102, 54]], pink: [[128, 54, 74], [178, 112, 80]], lemon: [[128, 104, 60], [192, 166, 70]], bronze: [[88, 50, 54], [130, 84, 54]], scarlet: [[150, 44, 40], [184, 70, 40]] };
  const UNDER = [[192, 166, 70], [184, 172, 112], [150, 158, 66], [190, 146, 62]];
  const draw = (list, u) => { let q = u * list.reduce((a, w) => a + w[1], 0); for (const w of list) if ((q -= w[1]) <= 0) return w[0]; return list[0][0]; };
  const COMBO = new Map();
  function combo(way, sd, parts) {
    const { rib, net, edge, path } = parts, id = [way, sd, rib, net, edge, path].join('.'); let W = COMBO.get(id); if (W) return W; if (COMBO.size > 300) COMBO.clear();
    const g = k => hash(sd, 900 + k), B = WAYS[way], kin = WAYS[KIN[way][Math.floor(g(1) * KIN[way].length)]], t = g(2) * 0.6, lt = 0.82 + g(3) * 0.4, green = way === 'gold';
    W = { id, d: mix(B.d, kin.d, t).map(v => v * lt), m: mix(B.m || lighter(B.d), kin.m || lighter(kin.d), t).map(v => v * (0.92 + g(4) * 0.2)), u: B.u || (!green && g(5) < 0.25 ? [88, 52, 84] : null), gold: UNDER[Math.floor(g(6) * UNDER.length)] };
    [W.mid, W.old] = PATHS[path] || [B.mid, B.old];
    const tip = draw([[null, 4], ['gold', 1], ['cream', 0.5], ['purple', green ? 0.6 : 0.9], ['burnt', 0.7], ['green', green ? 0 : 0.5]], g(12));
    W.rib = rib; W.net = net; W.edge = edge; W.r = rib && LINE[rib]; W.rw = 0.7 + g(13) * 0.9; W.v = net && LINE[net]; W.vw = 0.7 + g(14) * 0.7; W.vf = 0.25 + g(15) * 0.7; W.ew = 0.35 + g(16) * 1.1;
    W.e = edge && { gold: [200, 162, 60], lime: [132, 158, 70], purple: [74, 32, 78], ruby: [118, 32, 48], crimson: [122, 34, 40], cream: [188, 178, 130] }[edge]; W.tp = tip && { gold: [190, 150, 62], cream: [176, 168, 138], purple: [96, 40, 104], burnt: [150, 84, 48], green: [92, 118, 58] }[tip];
    // four patterns: about half from those that suit the colourway, the rest from the whole hat
    const all = [[0, 1], [1, 1], [2, 1], [3, 1.2], [4, 0.7], [5, 0.9], [6, 1], [7, 0.4], [8, 0.8], [9, 1], [10, 0.8]], st = []; for (let n = 0; n < 4; n++) { let s = B.st && g(20 + n) < 0.5 ? B.st[Math.floor(g(24 + n) * B.st.length)] : draw(all, g(28 + n)); if (st.includes(s)) s = draw(all.filter(a => !st.includes(a[0])), g(32 + n)); st.push(s); }
    if (st.includes(8) && !W.e) W.e = [200, 162, 60]; if (st.includes(9) && !W.v) { W.v = B.v || LINE[g(17) < 0.5 ? 'lime' : 'cream']; W.v9 = 1; } W.st = st; // the pattern of standing veins needs veins to show, the gilded one an edge
    COMBO.set(id, W); return W;
  }
  // the same plant while its leaves are still green: a purple, ruby or pink midrib (and veins, and edge) shows from early on, if it has one
  const early = W => { const a = n => n === 'purple' || n === 'ruby' || n === 'pink'; return a(W.rib) || a(W.net) ? { r: a(W.rib) ? W.r : null, v: a(W.net) ? W.v : null } : null; };
  // a leaf of that plant: its colourway (combo), how much colour it shows (k), how far it has turned (l 0..1), its own green
  function wayTone(W, k, l, green) {
    const mid = dim(W.mid, 0.74), old = dim(W.old, 0.72), W0 = dim(W.d, 0.9), d = l < 0.5 ? mix(W0, mid, l * 2) : mix(mid, old, l * 2 - 1), m = mix(dim(W.m, 0.76), mix(d, [160, 126, 58], 0.45), Math.min(1, l * 1.6)), t = { d, m, g: mix(green, dim(W.gold, 0.71), Math.min(1, l * 1.5)), k, w: W.id };
    const ln = c => dim(mix(c, [206, 182, 104], l * 0.45), 0.86); if (W.r) { t.r = ln(W.r); t.rw = W.rw; } if (W.v) { t.v = ln(W.v); t.vw = W.vw; t.vf = W.vf; } if (W.e) { t.e = dim(W.e, 0.74); t.ew = W.ew; } if (W.tp) t.tp = dim(W.tp, 0.76); if (W.u) t.u = mix(W.u, d, l * 0.7); return t;
  }
  // two leaves of one plant need not carry every part: odd ones go without the veins or the edge
  const thinOut = (t, v, W) => { if (v & 1) { if (W.v9 || hash(v, W.st[0]) < 0.5) { if (t.st !== 9) t.v = null; } else if (t.st !== 8) t.e = null; } else if (W.v9 && t.st !== 9) t.v = null; return t; };
  window.LEAFPAINT = { apply, toneOf, lighter, WAYS, wayTone, combo, early, thinOut };
})();

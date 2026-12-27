/* The shape, skin and inside of one tomato, worked out from its genes (js/tomato.js). Numbers only, no 3D library: the fruit on the
 * plant (fruit3d.js) and the one you cut open (fruitcut.js) are both drawn from this, so they always match.
 * A model for any crop on the crossing engine: { at(P, v), paint(P, rip, v), inside(P, v, rip), skin(P), key(P), mesh(P) }. */
(function () {
  const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const hash = (a, b) => { let h = Math.imul((a | 0) ^ 0x5bd1e995, 2654435761) ^ Math.imul((b | 0) + 0x3c6ef372, 2246822519); h ^= h >>> 15; h = Math.imul(h, 3266489917); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
  const h3 = (x, y, z) => hash(x + y * 157, z + y * 31 + 7);
  function n3(x, y, z) { const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z); let u = x - xi, v = y - yi, w = z - zi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w); return lerp(lerp(lerp(h3(xi, yi, zi), h3(xi + 1, yi, zi), u), lerp(h3(xi, yi + 1, zi), h3(xi + 1, yi + 1, zi), u), v), lerp(lerp(h3(xi, yi, zi + 1), h3(xi + 1, yi, zi + 1), u), lerp(h3(xi, yi + 1, zi + 1), h3(xi + 1, yi + 1, zi + 1), u), v), w); }
  const s2l = v => { v = clamp(v / 255, 0, 1); return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }, L = c => [s2l(c[0]), s2l(c[1]), s2l(c[2])];
  const mx = (o, a, b, t) => { t = clamp(t, 0, 1); o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; return o; };

  const flat = P => clamp((0.98 - P.EL) / 0.4, 0, 1); // how far towards a squat beefsteak
  const lobes = P => clamp(Math.round(P.trav ? 7 + P.LOC * 0.25 : P.LOC > 5 ? P.LOC * 0.8 : P.RIB > 0.5 && P.LOC < 5 ? 4 : P.LOC + 2), 3, 12);
  // the outside: at(t, a, o) with t from stem (0) to blossom end (1), a round the fruit. Longest side = 2, stem at y = 0, hanging down
  function at(P, v) {
    const h = k => hash(v * 613 + 29, k), W = P.EL > 1 ? 1 / P.EL : 1, H = P.EL > 1 ? 2 : 2 * P.EL, fl = flat(P), long = clamp((P.EL - 1.35) / 1, 0, 1), nR = lobes(P), pa = h(1) * TAU, ir = P.IR, sd = v * 7.31 % 97;
    const ext = P.TIP * (P.EL > 1.6 ? 0.2 : 0.16), HH = H - ext * 0.8, cav = (0.035 + 0.1 * fl + 0.14 * P.RIB) * (1 - P.NK) * (P.EL > 1.25 ? 0.35 : 1), oval = 0.012 + ir * 0.1 * h(2) + fl * 0.05 * h(3), op = h(4) * TAU, bend = long * (h(5) - 0.35) * 0.55 * (0.5 + ir) + (P.NK > 0.25 ? (h(5) - 0.5) * 0.25 : 0), bd = h(6) * TAU, lean = (h(7) - 0.5) * (0.06 + ir * 0.22), e0 = 1 - 0.32 * P.HOL - 0.2 * long;
    const odd = h(8), nose = odd < 0.06 && P.EL < 1.4 && P.L > 3.5 ? 0.22 + h(9) * 0.22 : 0, na = h(10) * TAU, nt = 0.4 + h(11) * 0.25, twin = P.LOC > 5 && odd > 0.93 ? 0.35 + h(12) * 0.3 : 0, ribD = P.trav ? 0.46 : 0.32 * P.RIB, tipN = P.TIP * 0.45 + long * P.TIP * 0.25;
    const lift = []; for (let k = 0; k < nR; k++) lift.push(h(40 + k));
    return (t, a, o) => {
      const th = Math.PI * t, s = (1 - Math.cos(th)) / 2, ca = Math.cos(a), sa = Math.sin(a); let r = Math.pow(Math.max(0, Math.sin(th)), e0);
      if (P.NK > 0.02) r *= 1 - P.NK * 0.95 * (1 - ss(0.1, 0.62, s)) * ss(-0.06, 0.12, s); if (P.HEART > 0.02) r *= 1 + P.HEART * (0.05 * (1 - s) - 0.5 * ss(0.3, 1, s)); if (tipN) r *= 1 - tipN * ss(0.5, 0.98, s);
      let k = 1, ao = 1, dy = 0; const w = 0.55 * (n3(ca * 1.1 + sd, 2.5, sa * 1.1) - 0.5), al = a + w * (P.RIB + (P.trav ? 1 : 0.4)) + pa, sn = Math.sin(nR * al / 2), c = Math.sqrt((sn * sn + 0.012) / 1.012);
      if (ribD > 0.004) { const g = Math.pow(1 - c, P.trav ? 1.5 : 1.7), f = P.trav ? 1 : lerp(1, 0.3, ss(0.25, 1, s)) * ss(0, 0.07, t); k *= 1 - ribD * 1.25 * g * f + ribD * 0.12 * f; ao *= 1 - (P.trav ? 0.62 : 0.5 * P.RIB) * Math.pow(1 - c, 3) * f; if (P.trav) { const li = lift[((Math.floor(nR * al / TAU) % nR) + nR) % nR]; dy = (li - 0.5) * 0.5 * c * r; k *= 0.82 + 0.3 * li * c; } }
      else if (P.LOC > 3) k *= 1 - 0.012 * (1 - c);
      const lum = n3(ca * 1.25 * r + sd, s * H * 1.3, sa * 1.25 * r + 9) - 0.5; k *= 1 + lum * (0.045 + ir * 0.26) + oval * Math.cos(2 * (a - op));
      if (twin) { const q = Math.cos(a - pa); k *= 1 + twin * 0.32 * q * q - twin * 0.5 * Math.exp(-q * q * 14) * (0.4 + 0.6 * s); ao *= 1 - 0.3 * twin * Math.exp(-q * q * 14); }
      const R = r * W * k; let x = ca * R, z = sa * R, y = -HH * s - ext * Math.pow(ss(0.62, 1, t), 2.4) + dy; const rr = r * 1.0;
      y -= cav * Math.exp(-rr * rr * 7) * (1 - s) * (1 + ribD * 1.2 * (1 - c)); if (fl > 0) y += 0.07 * fl * Math.exp(-rr * rr * 9) * s * (1 + ir * lum * 3);
      y += lean * x * (0.4 + s); if (bend) { const q = bend * s * s * (P.EL > 1 ? 1 : 0.4); x += Math.cos(bd) * q; z += Math.sin(bd) * q; }
      if (nose) { const da = Math.abs(((a - na) % TAU + TAU * 1.5) % TAU - Math.PI), g = Math.exp(-(da * da * 9 + (t - nt) * (t - nt) * 60)); x += ca * nose * g; z += sa * nose * g; y -= nose * 0.4 * g; }
      o.x = x; o.y = y; o.z = z; o.ao = ao * (0.62 + 0.38 * ss(0, 0.13, t)); o.n = n3(x * 2.6 + sd, y * 2.6, z * 2.6);
    };
  }

  /* ---------- skin ---------- */
  const ring = (a, t, f, q, sd) => n3(Math.cos(a) * f + sd, t * q, Math.sin(a) * f + 31);
  function stripeAt(a, t, sd) { // jagged flames that start at the stem, feather at the edges and break into flecks lower down
    const w = 0.16 * (ring(a, t, 9, 7, sd + 5) - 0.5) + 0.05 * (ring(a, t, 26, 22, sd) - 0.5), b = ring(a + w, t, 6.2, 1.1, sd + 11), f = ring(a, t, 17, 12, sd + 3); return ss(0.46, 0.56, b + (f - 0.5) * 0.34 - 0.1 * ss(0.75, 1, t) + 0.05 * (1 - t));
  }
  const OVER = L([124, 26, 14]);
  function paint(P, rip, v, x) {
    x = x || {}; const h = k => hash(v * 331 + 7, k), pale = /white|jade/.test(P.flesh0), green = /green|jade/.test(P.flesh0), black = P.flesh0 === 'black' || P.flesh0 === 'bronze';
    const un = L(pale ? [196, 208, 148] : P.fuzz ? [156, 178, 118] : [146, 178, 98]), dark = L(P.even ? [122, 160, 84] : [58, 104, 40]), mid = L(green ? [172, 186, 92] : black ? [156, 118, 58] : P.flesh0 === 'red' ? (P.clear ? [226, 158, 112] : [230, 142, 58]) : [214, 204, 104]), rc = L(P.ripe), lite = L(P.ripe.map(c => c + (255 - c) * 0.2));
    const shR = L(black ? [62, 70, 30] : green ? [92, 128, 44] : P.flesh0 === 'red' ? [150, 96, 30] : [186, 170, 62]), st = L(P.stripe || [0, 0, 0]), stU = L([62, 104, 42]), blush = L([214, 58, 46]), ink = L([18, 12, 30]), inkR = L([64, 20, 52]), star = L(green ? [184, 190, 104] : [226, 176, 96]), cork = L([176, 142, 92]), scarC = L([112, 82, 48]), fz = L([236, 224, 200]);
    const sd = v * 3.17 % 89, sun = h(1) * TAU, crackN = x.cracks != null ? x.cracks : 0, sepals = 5 + (h(2) < 0.35 ? 1 : 0), rosy = P.fuzz && P.flesh0 === 'yellow' ? 0.7 : P.flesh0 === 'green' && P.L > 7 ? 0.4 : 0, blend = [0, 0, 0], shoulder = P.SH * (P.even ? 0.2 : 1), catf = P.IR > 0.35 && P.LOC > 5 && h(3) < P.IR ? 0.05 + h(4) * 0.05 : 0, rk = hash(v, 71), rays = 18 + Math.floor(h(5) * 14);
    return (t, a01, n, o) => {
      const a = a01 * TAU, late = shoulder * 0.34 * ss(0.42, 0.02, t + (n - 0.5) * 0.22), r = rip + (t - 0.55) * 0.24 + (n - 0.5) * 0.12 - late;
      mx(o, un, dark, (P.even ? 0.3 : 0.85) * ss(0.5, 0.02, t + (n - 0.5) * 0.3) * (1 - ss(0.5, 0.9, r)));
      mx(o, o, mid, ss(0.3, 0.55, r)); mx(o, o, rc, ss(0.5, 0.86, r)); if (rip > 1) mx(o, o, OVER, (rip - 1) * (green || pale ? 0 : 0.35));
      const rp = ss(0.55, 0.92, rip); mx(o, o, lite, 0.45 * rp * (n - 0.3)); if (shoulder > 0.05) mx(o, o, shR, rp * shoulder * 0.9 * ss(0.36, 0.05, t + (n - 0.5) * 0.3));
      if (P.bi) { const f = ring(a, t, 2.6, 0.9, sd + 2), g = ring(a, t, 9, 3, sd + 6); mx(o, o, blush, rp * 0.92 * ss(0.36, 0.86, t * 0.72 + (f - 0.5) * 0.95 + (g - 0.5) * 0.4)); }
      if (rosy) mx(o, o, blush, rp * rosy * ss(0.42, 1.0, t + (n - 0.5) * 0.4 + 0.12 * Math.cos(a - sun)));
      // fine pale rays running out from the stem scar, and tiny flecks
      const fine = ring(a, t, rays / 3, 2.2, sd + 8); mx(o, o, lite, 0.35 * ss(0.3, 0.05, t) * ss(0.52, 0.7, fine)); const fk = 0.965 + 0.07 * hash(Math.floor(a01 * 997), Math.floor(t * 611) + v); o[0] *= fk; o[1] *= fk; o[2] *= fk;
      if (P.striped) { const s = stripeAt(a, t, sd) * P.striped; mx(blend, stU, st, ss(0.5, 0.9, rip)); mx(o, o, blend, 0.92 * s); }
      if (P.ind > 0.05) { // the blue pigment only forms where light lands: heavy on the shoulders and the sunny side, none under the sepals
        const lit = 0.62 * (1 - t) + 0.34 * (0.5 + 0.5 * Math.cos(a - sun)) + (n - 0.5) * 0.24, d = ss(0.95 - P.ind * 0.95, 1.12 - P.ind * 0.55, lit + 0.1), arm = Math.pow(Math.abs(Math.cos((a - sd) * sepals / 2)), 2.2), shade = ss(0.05 + 0.2 * arm + 0.03, 0.05 + 0.2 * arm - 0.02, t), k = d * (1 - shade * 0.94) * clamp(P.ind * 1.15, 0, 1);
        mx(o, o, inkR, Math.min(1, k * 1.5) * 0.8); mx(o, o, ink, ss(0.35, 1, k) * 0.94); if (shade > 0.05 && P.ind > 0.4) mx(o, o, star, shade * 0.4 * (1 - rp * 0.7)); }
      if (P.fuzz) mx(o, o, fz, 0.07 + 0.07 * n);
      if (crackN > 0) for (let q = 0; q < 4; q++) { if (hash(v + q, 81) > crackN) continue; if (q % 2) { const tq = 0.1 + hash(v + q, 82) * 0.16 + 0.012 * Math.sin(a * 5 + q), da = Math.abs(((a - hash(v + q, 83) * TAU) % TAU + TAU * 1.5) % TAU - Math.PI); mx(o, o, cork, 0.85 * ss(0.014, 0.004, Math.abs(t - tq)) * ss(0.9, 0.5, da)); } else { const da = Math.abs(((a - hash(v + q, 83) * TAU - 0.12 * (n - 0.5)) % TAU + TAU * 1.5) % TAU - Math.PI) * Math.max(0.15, Math.sin(Math.PI * t)); mx(o, o, cork, 0.85 * ss(0.035, 0.012, da) * ss(0.34, 0.2, t)); } }
      mx(o, o, cork, 0.75 * ss(0.05, 0.03, t)); mx(o, o, scarC, ss(1 - (0.012 + catf) - 0.012, 1 - (0.012 + catf) * 0.8, t + (n - 0.5) * catf * 0.9) * (catf ? 0.7 : 0.85));
      const rot = x.rot || 0; if (rot) mx(o, o, L([34, 25, 19]), 0.95 * ss(1 - rot - 0.03, 1 - rot + 0.02, t + (n - 0.5) * 0.05)); if (x.scald) { const da = Math.abs(((a01 - rk) % 1 + 1.5) % 1 - 0.5); mx(o, o, L([226, 212, 164]), 0.8 * ss(1, 0.6, Math.hypot(da / 0.1, (t - 0.36) / 0.13) + (n - 0.5) * 0.4)); }
    };
  }

  /* ---------- the inside ----------
     across(q, a, o): the cut across the middle, q = 0 centre .. 1 skin. along(x, s, o, r): the cut from stem to tip, x = -1..1, s = 0 top .. 1 bottom.
     Both set o.c (linear colour), o.h (height of the surface, in fruit units) and o.w (how wet it shines, 0-1). seeds(way): where the seeds lie */
  function inside(P, v, rip) {
    const h = k => hash(v * 877 + 3, k), sd = v * 5.3 % 83, n = Math.max(2, Math.round(P.LOC)), M = P.MEAT, rp = ss(0.45, 0.9, rip), hol = P.HOL > 0.6 ? (P.HOL - 0.6) / 0.4 : 0;
    const un = L([176, 200, 124]), fl = mx([0, 0, 0], un, L(P.flesh), rp), pal = mx([0, 0, 0], fl, L([255, 226, 196]), 0.2), vein = mx([0, 0, 0], fl, L([255, 240, 216]), 0.42), deep = mx([0, 0, 0], fl, L(P.ripe), 0.6), gel = mx([0, 0, 0], L([96, 142, 48]), L(P.gel), rp), gelD = mx([0, 0, 0], gel, [0.02, 0.03, 0.005], 0.45), skin = mx([0, 0, 0], L([110, 148, 70]), L(P.ind > 0.5 ? [40, 18, 40] : P.ripe), P.ind > 0.5 ? 1 : rp), red = L([206, 52, 44]), dark = mx([0, 0, 0], fl, [0.03, 0.015, 0.006], 0.45);
    const peri = (0.115 + 0.12 * M) * (P.L < 2 ? 1.05 : 1), sept = 0.035 + 0.085 * M, core = 0.12 + 0.17 * M + (n > 5 ? 0.06 : 0), walls = []; for (let k = 0; k < n; k++) walls.push((k + (h(k) - 0.5) * (n > 4 ? 0.55 : 0.2)) / n * TAU + h(90) * TAU);
    const inn = walls.map((_, k) => core + (n > 5 ? h(20 + k) * 0.24 : h(20 + k) * 0.06)), outw = walls.map((_, k) => peri + h(50 + k) * 0.05 + (n > 5 ? (h(60 + k) > 0.6 ? 0.14 * h(70 + k) : 0) : 0));
    const cell = a => { let b = 0, d1 = 1e9, d2 = 1e9; for (let k = 0; k < n; k++) { const d = ((a - walls[k]) % TAU + TAU) % TAU; if (d < d1) { d1 = d; b = k; } const e = TAU - d; if (e < d2) d2 = e; } if (n === 1) d2 = TAU - d1; return [b, d1, d2]; };
    const smin = (a, b, k) => { const q = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return lerp(b, a, q) - k * q * (1 - q); };
    const room = (q, a) => { const wv = 0.05 * (n3(Math.cos(a) * q * 4 + sd, 1, Math.sin(a) * q * 4) - 0.5), [k, d1, d2] = cell(a + wv * 2), side = Math.min(d1, d2) * q - sept * (0.7 + 0.5 * n3(q * 6, k, sd)); return [smin(smin(1 - outw[k] - q + wv, q - inn[k] + wv, 0.05), side, 0.05), k]; }; // above 0: inside a seed chamber
    const pulp = (o, q, x, y, d) => { // wall flesh: grainy, with pale strands and the darker line under the skin
      const g = n3(x * 26 + sd, 4, y * 26), g2 = n3(x * 7, 9 + sd, y * 7); mx(o.c, fl, pal, 0.35 * g + 0.35 * g2 * (1 - rp * 0.3) + 0.9 * ss(0.32, 0.05, q) * (0.35 + 0.65 * M)); mx(o.c, o.c, deep, 0.7 * ss(1 - peri * 0.42, 1, q)); mx(o.c, o.c, vein, 0.55 * ss(0.018, 0.004, Math.abs(q - (1 - peri * 0.5) - 0.012 * Math.sin(g2 * 9))) * ss(0.4, 0.62, g2 + 0.12)); mx(o.c, o.c, vein, 0.25 * ss(0.035, 0, Math.abs(d)));
      if (P.bi) mx(o.c, o.c, red, 0.85 * rp * ss(0.42, 0.72, 0.62 * (1 - q) + 0.62 * n3(x * 4.5 + sd, 7, y * 4.5))); mx(o.c, o.c, skin, ss(0.972, 0.986, q)); o.h = 0.006 * (g - 0.5); o.w = 0.55; };
    const jelly = (o, d, x, y) => { const g = n3(x * 9 + sd, 12, y * 9), k = ss(0, 0.05, d); if (hol) { mx(o.c, fl, dark, k * 0.95); o.h = -0.5 * ss(0, 0.09, d) * hol; o.w = 0.3; if (hol > 0.3) return; } mx(o.c, fl, gel, k); mx(o.c, o.c, gelD, k * (0.25 + 0.6 * g * ss(0.02, 0.12, d))); o.h = -0.035 * k + 0.05 * k * ss(0.03, 0.16, d) * (0.5 + 0.7 * g); o.w = 1; };
    const across = (q, a, o) => { const x = Math.cos(a) * q, y = Math.sin(a) * q, d = room(q, a)[0]; if (d > 0) jelly(o, d, x, y); else pulp(o, q, x, y, d); };
    // from stem to tip: a pale core hanging from the stem, a chamber either side
    const s0 = 0.13 + 0.06 * M, s1 = 0.9 - 0.05 * M - P.TIP * 0.1, side = [h(31), h(32)], cw = s => (core * 0.85 + 0.02) * (1 - 0.45 * ss(0.45, 0.95, s)) + 0.03 * Math.sin(s * 9 + sd);
    const wd = P.EL > 1 ? 1 / P.EL : 1, roomL = (x, s, r0) => { const r = r0 / wd, q = Math.abs(x), k = x < 0 ? 0 : 1, wv = 0.06 * (n3(x * 4 + sd, 3, s * 5 * Math.max(1, P.EL * 0.7)) - 0.5); return smin(smin((1 - q) * r - peri * (0.95 + side[k] * 0.4) + wv, q * r - cw(s) + wv, 0.05), Math.min(s - s0 - side[k] * 0.05, s1 - s) * (P.EL > 1 ? 1.7 * P.EL : 1.2), 0.06); };
    const along = (x, s, o, r) => { const q = Math.abs(x), d = roomL(x, s, r); if (d > 0) jelly(o, d, x, s * 2); else { pulp(o, Math.max(q, 0.35), x, s * 2, d); mx(o.c, o.c, vein, 0.75 * ss(cw(s) * 0.75, 0, q * r / wd) * ss(0.95, 0.3, s) * (0.4 + 0.6 * n3(x * 30, s * 3, sd))); mx(o.c, o.c, L([206, 200, 140]), 0.55 * ss(0.1, 0, s) * ss(0.45, 0.1, q)); } };
    const nS = clamp(P.LOC * (P.L < 2 ? 14 : 24) * (1.15 - M * 0.75), 14, 420);
    function seeds(way) { const out = [], sz = clamp(0.32 / P.L, 0.022, 0.17); // a seed is about 3 mm whatever the fruit
      const want = clamp(Math.round(nS * (P.L < 2 ? 0.6 : 0.3)), 8, 150); for (let i = 0, g = 0; i < want && g < want * 14; g++) { const u = hash(v + 5, g * 3 + 1), w = hash(v + 5, g * 3 + 2), c = hash(v + 5, g * 3 + 3);
        if (way === 'across') { const a = u * TAU, q = 0.12 + Math.pow(w, 0.8) * 0.8, [d, k] = room(q, a); if (d < sz * 0.42) continue; if (q > inn[k] + sz * 2.6 && c < 0.55) continue; if (out.some(s => Math.hypot(s.q * Math.cos(s.a) - q * Math.cos(a), s.q * Math.sin(s.a) - q * Math.sin(a)) < sz * 1.15)) continue; out.push({ q, a, k: sz * (0.85 + c * 0.3), turn: a + (c - 0.5) * 1.6 }); i++; }
        else { const x = u * 2 - 1, s = 0.1 + w * 0.82; if (roomL(x, s, 1 / Math.max(1, P.EL)) < sz * 0.4) continue; if (Math.abs(x) > 0.62 && c < 0.6) continue; if (out.some(t => Math.hypot((t.x - x) / Math.max(1, P.EL), (t.s - s) * 1.9) < sz * 1.15)) continue; out.push({ x, s, k: sz * (0.85 + c * 0.3), turn: (x < 0 ? Math.PI : 0) + (c - 0.5) * 1.5 }); i++; } }
      return out; }
    return { across, along, seeds, seedCol: mx([0, 0, 0], L([226, 204, 142]), L([206, 170, 98]), h(33) * 0.6), halo: gel, wetSeed: 1 };
  }

  const key = P => [P.EL, P.RIB, P.TIP, P.NK, P.HEART, P.HOL, P.IR].map(x => Math.round(x * 24)).join('_') + '_' + Math.round(P.LOC) + (P.trav ? 't' : '');
  const skin = P => P.fuzz ? 'fruit_velvet' : P.ind > 0.5 || P.flesh0 === 'black' ? 'fruit_wax' : 'fruit_tom';
  const mesh = P => { const fine = P.striped || P.ind > 0.4 || P.bi; if (P.L < 2.6 && fine) return [40, 60]; return [P.striped ? 64 : P.L < 2 ? 32 : 48, P.striped ? 104 : fine ? 84 : P.RIB > 0.4 || P.trav ? 88 : P.L < 2 ? 30 : P.L < 3 ? 40 : 60]; }; // rows and columns of points: patterns need more of them
  const model = { at, paint, inside, key, skin, mesh, flat, sepal: { n: 5, len: P => P.L < 3.5 ? 0.9 : P.L > 7 ? 0.58 : 0.72, w: 0.07 } };
  window.TOMS = Object.assign({ ss, n3 }, model);
  if (window.CROSS && CROSS.crop('tomato')) CROSS.crop('tomato').model = model;
})();

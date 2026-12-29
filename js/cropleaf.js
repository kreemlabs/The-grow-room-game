/* Leaves of the pumpkin family and of corn: outlines, painted veins and markings, and the bent surfaces they are painted on.
 * Load before plant3d.js, which adds LEAFSHAPES to its own leaf shapes. Leaf space: the stalk end at 0, the tip at -L, half width Wd. */
(function () {
  const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
  const hash = (a, b) => { const s = Math.sin(a * 127.1 + (b || 0) * 311.7) * 43758.5453; return s - Math.floor(s); };
  const css = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a == null ? 1 : a})`, mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  const HUB = 0.28; // where the stalk joins, in from the back edge
  // how far the edge lies from the hub, by angle from the tip: five lobes and a notch at the back. deep: how far the bays cut in
  const RHO = [[0, 0.71, 1], [0.5, 0.63, 0], [1.02, 0.61, 1], [1.5, 0.51, 0], [2.0, 0.52, 1], [2.45, 0.385, 0], [2.8, 0.3, 1], [3.03, 0.14, 0], [Math.PI, 0.03, 0]];
  const RHOC = [[0, 0.72, 1], [0.55, 0.5, 0], [0.96, 0.57, 1], [1.46, 0.43, 0], [1.96, 0.5, 1], [2.5, 0.4, 0], [2.8, 0.32, 1], [3.03, 0.14, 0], [Math.PI, 0.03, 0]], // cucumber: five points
    RHOM = [[0, 0.67, 1], [0.6, 0.61, 0], [1.1, 0.61, 1], [1.7, 0.54, 0], [2.1, 0.54, 1], [2.6, 0.45, 0], [2.85, 0.35, 1], [3.03, 0.14, 0], [Math.PI, 0.03, 0]], // melon: a round kidney
    RHOW = [[0, 0.72, 1], [0.4, 0.23, 0], [0.84, 0.6, 1], [1.36, 0.16, 0], [1.9, 0.5, 1], [2.42, 0.15, 0], [2.76, 0.33, 1], [3.03, 0.1, 0], [Math.PI, 0.03, 0]]; // watermelon: long lobes with round bays between
  const rho0 = (phi, deep, pow, RHO) => { phi = Math.abs(phi); let i = 1; while (i < RHO.length - 1 && RHO[i][0] < phi) i++; const A = RHO[i - 1], B = RHO[i], f = q => q[1] * (q[2] ? 1 : 1 - (q[0] < 2.6 ? deep : 0)); let t = clamp((phi - A[0]) / (B[0] - A[0]), 0, 1); t = A[2] ? Math.pow(t, pow) : 1 - Math.pow(1 - t, pow); return lerp(f(A), f(B), t * t * (3 - 2 * t) * 0.6 + t * 0.4); };
  const rho = (phi, deep, pow, tab, lob) => rho0(phi, deep, pow, tab || RHO) * (lob ? 1 + lob * Math.cos(phi * 13.6) * clamp(2.7 - Math.abs(phi), 0, 1) : 1);
  // draw once on a spare sheet, then lay it down softened: far cheaper than blurring every stroke
  const soft = (g, o, px, f) => { const c = document.createElement('canvas'); c.width = o.Ww; c.height = o.Hh; const q = c.getContext('2d'); q.translate(o.Ww / 2, o.Hh - 4); f(q); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.filter = `blur(${px.toFixed(1)}px)`; g.drawImage(c, 0, 0); g.restore(); };
  const VEINS0 = [0, 1.02, -1.02, 2.0, -2.0, 2.72, -2.72];
  function gourd(deep, pow, teeth, o9) { const { tab, lob, vein: VEINS = VEINS0, pale = 0 } = o9 || {};
    return { a: 0.52, deep, pow, serr: 0,
      path(g, L) { const n = 220; for (let i = 0; i <= n; i++) { const phi = -Math.PI + i / n * TAU, q = (phi * teeth) % 1, r = rho(phi, deep, pow, tab, lob) * L * (1 + 0.022 * (1 - 2 * Math.abs(((q + 1) % 1) - 0.5))) * 0.985; g.lineTo(Math.sin(phi) * r, -HUB * L - Math.cos(phi) * r); } g.closePath(); },
      paint(g, b, o) {
        const { col, L, Wd, Ww, Hh, sc, lk } = o, Y = -HUB * L, lite = mix(col, [168, 188, 112], 0.5), dark = mix(col, [22, 44, 20], 0.42), old = lk.seed || 0;
        let gr = g.createRadialGradient(0, Y, 0, 0, Y, L * 0.75); gr.addColorStop(0, css(mix(col, [140, 164, 86], 0.25), 0.9)); gr.addColorStop(0.5, css(col, 0.2)); gr.addColorStop(1, css(mix(col, [30, 58, 26], 0.4), 0.75)); g.fillStyle = gr; g.fillRect(-Ww, -Hh, Ww * 2, Hh * 2);
        for (let i = 0; i < 2600 * sc; i++) { const x = (hash(i, 3) - 0.5) * Ww, y = -hash(i, 5) * Hh, r = (0.8 + hash(i, 7) * 3) * sc; g.fillStyle = css(mix(col, hash(i, 9) < 0.5 ? dark : lite, 0.3), 0.16); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
        // the vein tree: ribs from the hub, side veins that fork, then a fine net. Each rib is walked once and drawn three ways (quilt shadow, pale vein, bump)
        const segs = [], fork = []; const walk = (x, y, a, len, w, d, id) => { const n = Math.max(3, Math.round(len / (9 * sc))), st = len / n; let px = x, py = y; for (let k = 1; k <= n; k++) { a += (hash(id * 7 + k, d + 11) - 0.5) * 0.1; const nx = px + Math.sin(a) * st, ny = py - Math.cos(a) * st, w1 = w * (1 - k / n * 0.75); segs.push([px, py, nx, ny, w1, d]); px = nx; py = ny; const every = d === 0 ? 3 : 3; if (d < 3 && k % every === 1 && k < n - 1) for (const s of d === 0 ? [-1, 1] : [(k >> 1) % 2 ? 1 : -1]) { const l2 = len * (d === 0 ? 0.42 : 0.38) * (1 - k / n * 0.55) * (0.8 + hash(id + k, s + 5) * 0.4); if (l2 > 5 * sc) { walk(px, py, a + s * (0.72 + hash(id + k, 9) * 0.25), l2, w1 * 0.5, d + 1, id * 3 + k + (s > 0 ? 40 : 0)); if (d < 2) fork.push([px, py, a + s * 0.42, d, l2]); } } } };
        VEINS.forEach((a, i) => walk(0, Y, a, rho(a, deep, pow, tab, lob) * L * 0.95, 5.2 * sc * (i > 4 ? 0.7 : 1), 0, i + 1));
        const draw = (c, f, min) => { c.lineCap = 'round'; for (let d = 3; d >= 0; d--) { if (d > min) continue; f(c, d); for (const s of segs) if (s[5] === d) { c.lineWidth = Math.max(0.7, s[4]); c.beginPath(); c.moveTo(s[0], s[1]); c.lineTo(s[2], s[3]); c.stroke(); } } };
        soft(g, o, 5 * sc, q => { q.strokeStyle = css(dark, 0.32); for (const s of segs) if (s[5] < 2) { q.lineWidth = s[4] * 5 + 6 * sc; q.beginPath(); q.moveTo(s[0], s[1]); q.lineTo(s[2], s[3]); q.stroke(); } });
        if (lk.silver) { // silver splashes: air pockets under the skin, in the angles where veins fork
          soft(g, o, 1.4 * sc, g => fork.forEach(([x, y, a, d, l], i) => { if (hash(i, 31) < (d ? 0.5 : 0.25)) return; const n = 3 + Math.floor(hash(i, 32) * 4), R = l * (d ? 0.34 : 0.42) * lk.silver; for (let k = 0; k < n; k++) { const q = (0.4 + k / n * 0.8) * R, e = (hash(i * 9 + k, 33) - 0.5) * 0.6; g.fillStyle = css([172, 188, 168], 0.2 + hash(i + k, 34) * 0.2); g.beginPath(); g.ellipse(x + Math.sin(a + e) * q, y - Math.cos(a + e) * q, R * (0.14 + hash(i + k, 35) * 0.16), R * (0.2 + hash(i + k, 36) * 0.2), a, 0, TAU); g.fill(); } })); }
        draw(g, (c, d) => { c.strokeStyle = css(d < 2 ? mix(lite, [206, 214, 150], 0.35 + pale * 0.5) : mix(lite, [206, 214, 170], pale * 0.6), [0.8, 0.5, 0.3, 0.22][d] * (1 + pale * 0.5)); }, 3);
        if (lk.spots) for (let i = 0; i < 46; i++) { const u = hash(i, 51), r = (u < 0.1 ? 16 : 3 + u * 6) * sc * (L / 260), x = (hash(i, 52) - 0.5) * Ww * 0.9, y = -hash(i, 53) * Hh; const G = g.createRadialGradient(x, y, 0, x, y, r); G.addColorStop(0, css([244, 222, 84], 0.95)); G.addColorStop(0.7, css([236, 214, 88], 0.8)); G.addColorStop(1, css([220, 210, 100], 0)); g.fillStyle = G; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } // moon and stars marks the leaves too
        b.fillStyle = '#969696'; b.beginPath(); this.path(b, L); b.fill(); soft(b, o, 2.2 * sc, q => { for (let i = 0; i < 1500 * sc; i++) { const v = 140 + hash(i, 41) * 40; q.fillStyle = `rgba(${v},${v},${v},.35)`; q.beginPath(); q.arc((hash(i, 42) - 0.5) * Ww, -hash(i, 43) * Hh, (1.5 + hash(i, 44) * 3) * sc, 0, TAU); q.fill(); } }); soft(b, o, 1.2 * sc, q => draw(q, (c, d) => { c.strokeStyle = ['#3a3a3a', '#585858', '#6e6e6e', '#7c7c7c'][d]; }, 3));
      } };
  }
  const RIB = [[206, 226, 178], [244, 240, 214], [232, 196, 188], [214, 120, 138], [150, 178, 96]]; // ribbon colours on striped corn: silver green, cream, blush, pink, lime
  const cornW = t => Math.min(1, 0.72 + t * 1.3) * Math.pow(Math.max(0, 1 - Math.pow(t, 2.1)), 0.85);
  const corn = { a: 0.052, prof: cornW, serr: 0, teeth: 0,
    paint(g, b, o) {
      const { col, L, Wd, Ww, Hh, sc, lk } = o, lite = mix(col, [176, 204, 110], 0.4), dark = mix(col, [20, 48, 20], 0.35), N = 26, line = (c, x0, w, st, y1) => { c.strokeStyle = st; c.lineWidth = w; c.beginPath(); for (let i = 0; i <= 24; i++) { const t = i / 24 * (y1 || 0.985); c.lineTo(x0 * cornW(t) * Wd, -t * L); } c.stroke(); };
      let gr = g.createLinearGradient(0, 0, 0, -L); gr.addColorStop(0, css(mix(col, [150, 176, 86], 0.35), 0.8)); gr.addColorStop(0.2, css(col, 0)); gr.addColorStop(0.8, css(dark, 0.25)); gr.addColorStop(1, css(mix(col, [150, 140, 70], 0.4), 0.7)); g.fillStyle = gr; g.fillRect(-Ww, -Hh, Ww * 2, Hh * 2);
      if (lk.stripe) for (let i = 0; i < N; i++) { const h = hash(i + (lk.sv || 0) * 31, 71); if (h < 0.42) continue; const k = h < 0.62 ? 1 : h < 0.76 ? 0 : h < 0.86 ? 2 : h < 0.94 ? 3 : 4, x = (i + 0.5) / N * 2 - 1; line(g, x, Wd * 2 / N * (0.7 + hash(i, 72) * 0.8), css(RIB[k], 0.86)); }
      if (lk.zebra) soft(g, o, 3 * sc, g => { for (let i = 0; i < 17; i++) { const y = -(i + 0.5 + hash(i, 74) * 0.4) / 17.5 * L; g.fillStyle = css([222, 228, 150], 0.62); g.fillRect(-Ww, y, Ww * 2, L * 0.022 * (0.7 + hash(i, 73) * 0.7)); } });
      for (let i = 1; i < N * 2; i++) { const x = i / (N * 2) * 2 - 1; line(g, x, Math.max(0.6, sc * (i % 4 ? 0.7 : 1.3)), css(i % 4 ? dark : lite, i % 4 ? 0.22 : 0.3)); }
      for (let i = 0; i < 500 * sc; i++) { const x = (hash(i, 3) - 0.5) * Ww, y = -hash(i, 5) * Hh; g.fillStyle = css(hash(i, 6) < 0.5 ? dark : lite, 0.12); g.fillRect(x, y, sc, (8 + hash(i, 7) * 30) * sc); }
      gr = g.createLinearGradient(-Wd * 0.13, 0, Wd * 0.13, 0); const mr = mix(col, [226, 232, 190], 0.72); gr.addColorStop(0, css(mr, 0)); gr.addColorStop(0.3, css(mr, 0.95)); gr.addColorStop(0.5, css(mix(mr, [255, 255, 235], 0.4), 1)); gr.addColorStop(0.7, css(mr, 0.95)); gr.addColorStop(1, css(mr, 0)); g.fillStyle = gr; g.beginPath(); g.moveTo(-Wd * 0.14, 0); g.lineTo(Wd * 0.14, 0); g.lineTo(Wd * 0.03, -L * 0.94); g.lineTo(-Wd * 0.03, -L * 0.94); g.fill();
      b.fillStyle = '#909090'; b.fillRect(-Wd, -L, Wd * 2, L); for (let i = 1; i < N; i++) line(b, i / N * 2 - 1, 1.6 * sc, '#828282'); b.fillStyle = '#3c3c3c'; b.beginPath(); b.moveTo(-Wd * 0.1, 0); b.lineTo(Wd * 0.1, 0); b.lineTo(0, -L * 0.95); b.fill();
    } };
  window.LEAFSHAPES = { gourd: gourd(0.05, 1, 5.3), gourdR: gourd(-0.04, 0.95, 5.6), gourdL: gourd(0.25, 0.85, 6.2), cuke: gourd(0.02, 0.78, 8.3, { tab: RHOC, pale: 0.15 }), melon: gourd(-0.03, 1.1, 9.2, { tab: RHOM, pale: 0.1 }), wmelon: gourd(0, 1.15, 0.6, { tab: RHOW, lob: 0.15, vein: [0, 0.84, -0.84, 1.9, -1.9, 2.72, -2.72], pale: 0.9 }), corn };

  const geos = new Map(), keep = (k, f) => { let g = geos.get(k); if (!g) geos.set(k, g = f()); return g; };
  const grid = (T, sx, sy, at) => { const g = new T.PlaneGeometry(1, 1, sx, sy), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const q = at(P.getX(i), P.getY(i) + 0.5); P.setXYZ(i, q[0], q[1], q[2]); } g.computeVertexNormals(); return g; };
  window.CROPLEAF = {
    HUB,
    // a pumpkin leaf: a shallow funnel at the hub, ribs lying in valleys, the rim rolling down and rippling. v picks one of eight individuals; sag 0-3 droops it. The hub is at the origin
    gourd: (T, v, sag, det) => keep(['g', v, sag, det].join(), () => { const n = [40, 22, 14, 8, 5][det], p1 = hash(v, 1) * 6, tw = (hash(v, 2) - 0.5) * 0.3, dr = 0.34 + sag * 0.16 + hash(v, 3) * 0.14, as = (hash(v, 4) - 0.5) * 0.4;
      return grid(T, n, n, (x0, y0) => { const x = x0 * 0.52 * 2.25, y = y0 - HUB, r = Math.hypot(x, y), f = Math.atan2(x, y); let rib = 9; for (const a of VEINS0) { const d = Math.abs(Math.atan2(Math.sin(f - a), Math.cos(f - a))); if (d < rib) rib = d; }
        const z = 0.24 * r - dr * r * r * (1 + as * Math.sin(f)) * 1.5 + Math.min(0.5, rib) * r * 0.2 + Math.sin(f * 7 + p1) * r * r * 0.1 + Math.sin(f * 13 + p1 * 2) * Math.pow(r, 3) * 0.12 + tw * x * y - (y > 0.35 ? (y - 0.35) * (y - 0.35) * (0.7 + sag * 0.4) : 0); return [x * (1 - r * 0.05), y * (1 - r * 0.06), z]; }); }),
    // a corn blade: leaves the stalk upright, arches over and hangs, with a gutter along the midrib and a rippled margin that is longer than the middle
    corn: (T, v, arch, det) => keep(['c', v, arch, det].join(), () => { const sy = [44, 26, 16, 9, 6][det], sx = [8, 6, 4, 2, 2][det], A = 0.7 + arch * 0.32, tw = (hash(v, 1) - 0.5) * 1.8, kn = 0.35 + hash(v, 2) * 0.3, ks = hash(v, 3) < 0.4 ? 0.5 + hash(v, 4) * 0.5 : 0, rp = 0.75 + hash(v, 5) * 0.6, ph = hash(v, 6) * 6, sw = (hash(v, 7) - 0.5) * 0.35, C = []; let y = 0, z = 0, X = 0, th = 0; const N = 60;
      for (let i = 0; i <= N; i++) { const u = i / N; C.push([y, z, th, X]); th = A * Math.pow(u, 1.25) + ks * 1 / (1 + Math.exp(-(u - kn) * 26)); y += Math.cos(th) / N; z -= Math.sin(th) / N; X += sw * u / N; }
      const g = grid(T, sx, sy, (x0, u) => { const k = clamp(u, 0, 1) * N, i = Math.min(N - 1, k | 0), t = k - i, q = C[i].map((c, j) => c + (C[i + 1][j] - c) * t), ax = Math.abs(x0) * 2, w = 0.052 * 2.25, a = tw * u * u, s = Math.sign(x0), gut = ax * (0.045 * (1 - u * 0.75)), wav = Math.pow(ax, 1.6) * 0.016 * rp * Math.sin(u * 34 * rp + ph + s * 1.7) * Math.min(1, u * 6) * (1 - u * 0.4), lx = x0 * w, lz = gut + wav + Math.pow(ax, 2) * 0.05 * Math.exp(-u * 26), x = lx * Math.cos(a) - lz * Math.sin(a), h = lz * Math.cos(a) + lx * Math.sin(a); return [q[3] + x, q[0] + h * Math.sin(q[2]), q[1] + h * Math.cos(q[2])]; });
      return g; }),
  };
})();

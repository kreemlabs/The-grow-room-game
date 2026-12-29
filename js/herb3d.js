/* How basil and mint leaves look in 3D: outline, painted face and bent surface, all from the plant's genes (P.lk in js/herbs.js).
 * plant3d.js asks look() for this one plant's habit, leaf and stem, shape() for the outline, paint() for the face and bend() for the surface.
 * whole() builds a loose sprig for the breeding screens. Load before plant3d.js. Leaf space: the stalk end at 0, the tip at -L, half width Wd. */
(function () {
  const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t), ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const hash = (a, b) => { const s = Math.sin(a * 127.1 + (b || 0) * 311.7) * 43758.5453; return s - Math.floor(s); };
  const css = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a == null ? 1 : a})`;
  const noise = (x, s) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(hash(i, s), hash(i + 1, s), u); };
  const CREAM = [240, 234, 200];

  /* ---------- outline ---------- */
  const q1 = (v, n) => Math.round(v * n) / n;
  function shape(k, SH) { // k: P.lk. Returns the name of a leaf outline made for these genes
    const a = q1(k.a, 40), to = q1(k.to, 8), rf = q1(k.rf, 5), rd = k.rd ? 1 : 0, big = k.t === 'b' && k.q > 0.68 ? 1 : 0, id = `hb${k.t}${a}_${to}_${rf}${rd}${big}`; if (SH[id]) return id;
    const e = rd ? 0.6 : k.t === 'm' ? 0.76 : lerp(0.78, 0.66, big), pw = rd ? 0.46 : big ? 0.54 : k.t === 'm' ? 0.72 : 0.7, tp = rd ? 0.12 : big ? 0.3 : 0.42, nT = k.t === 'm' ? rd ? 15 : 17 : rf > 0.5 ? 13 : 9, cut = k.t === 'm' ? lerp(0.05, 0.2, to) : lerp(0, 0.16, to);
    const prof = t => { let w = Math.pow(Math.sin(Math.PI * Math.pow(t, e)), pw) * (1 - tp * Math.pow(Math.max(0, (t - 0.62) / 0.38), 1.1)); if (rf > 0.3) w *= 1 - rf * (0.1 + 0.2 * Math.pow(noise(t * 13 + a * 50, 3), 2)) * ss(0.05, 0.2, t); return w; };
    SH[id] = { a, prof, serr: cut, teeth: cut > 0.012 ? nT : 0, n: 190, notch: rd || big ? 1 : 0, herb: 1 }; return id;
  }

  /* ---------- the painted face ---------- */
  // g: colour, b: bump. o = { L, Wd, Ww, Hh, sc, col, base, S (outline), k (P.lk), v (variant), y (young leaf), edge(ctx): traces the outline }
  function paint(g, b, o) {
    const { L, Wd, Ww, Hh, sc, S, k, v, y, edge } = o, m = k.t === 'm', sd = v * 37 + (y ? 11 : 0) + 5, sh = o.col.map((c, i) => c - o.base[i]), adj = c => { const v = c.map((x, i) => x + sh[i]), l = (v[0] * 2 + v[1] * 5 + v[2]) / 8, dk = 1 - 0.24 * ss(60, 150, l); return v.map(x => clamp((x + (l - x) * 0.1) * dk, 6, 250)); }; // leaves reflect less than their colour names suggest
    const G = adj(y ? mix(k.g, [168, 200, 92], k.gl ? 0.1 : 0.22) : k.g), P = adj(y ? mix(k.p, [34, 10, 34], 0.18) : k.p), full = k.pk >= 1, face = full && !k.mo ? P : k.pk && !k.mo ? mix(G, P, k.pk) : G, dark = mix(face, [12, 26, 16], 0.42), lite = mix(face, full ? [116, 58, 92] : [206, 220, 140], full ? 0.3 : 0.32);
    const wAt = t => Wd * S.prof(clamp(t, 0.001, 0.999)), nL = m ? 8 : 6, rise = clamp(S.a * (m ? 0.95 : 1.05), 0.12, 0.42), T0 = i => (i + 0.35) / (nL + 0.7) * 0.86, lat = (i, s) => { const t0 = T0(i), t = Math.min(0.985, t0 + rise * Math.pow(s, 1.35) * (1 - t0 * 0.45)); return [wAt(t) * s, -L * t]; };
    // blurred layers: drawn sharp on a small spare canvas, then blurred once as a whole (a blur per stroke is slow)
    const soft = (c, px, f) => { const r = px > 4 ? 0.25 : px > 1.8 ? 0.5 : 1, bl = Math.max(0.3, px * sc), q = (soft.c = soft.c || document.createElement('canvas')), k0 = c.getTransform(); q.width = Math.ceil(Ww * r); q.height = Math.ceil(Hh * r); const x = q.getContext('2d'); x.scale(r, r); x.translate(k0.e, k0.f); f(x); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.filter = `blur(${bl.toFixed(1)}px)`; c.drawImage(q, 0, 0, Ww, Hh); c.restore(); };
    g.fillStyle = css(face); g.fillRect(-Ww, -Hh, Ww * 2, Hh * 2);
    // patchy purple: panes between the veins, no two leaves alike
    if (k.mo) soft(g, 2.2, c => { for (const sg of [-1, 1]) for (let i = -1; i < nL; i++) { const r = hash(i * 7 + sg * 3 + sd, 71), u = r < 0.44 ? 1 : r < 0.62 ? 0.5 : 0; if (!u) continue; const s0 = r > 0.44 ? 0.25 + hash(i + sd, 72) * 0.4 : 0; c.fillStyle = css(P, 0.93); c.beginPath(); for (let q = 0; q <= 10; q++) { const s = lerp(s0, 1.15, q / 10), p = i < 0 ? [wAt(0.05 + s * 0.05) * s, 0] : lat(i, s); c.lineTo(sg * p[0], p[1] + (noise(q * 1.7 + i, 73) - 0.5) * L * 0.03); } for (let q = 10; q >= 0; q--) { const s = lerp(s0, 1.15, q / 10), p = i + 1 < nL ? lat(i + 1, s) : [0, -L]; c.lineTo(sg * p[0], p[1] + (noise(q * 1.9 + i, 74) - 0.5) * L * 0.03); } c.closePath(); c.fill(); } for (let i = 0; i < 46; i++) { const t = hash(i + sd, 75), x = (hash(i + sd, 76) - 0.5) * 1.9 * wAt(t); c.fillStyle = css(hash(i, 77) < 0.5 ? P : G, 0.7); c.beginPath(); c.ellipse(x, -L * t, (2 + hash(i, 78) * 7) * sc, (1.5 + hash(i, 79) * 4) * sc, hash(i, 80) * 3, 0, TAU); c.fill(); } });
    let gr = g.createLinearGradient(0, 0, 0, -L); gr.addColorStop(0, css(lite, 0.5)); gr.addColorStop(0.22, css(face, 0)); gr.addColorStop(0.8, css(dark, 0.12)); gr.addColorStop(1, css(dark, 0.4)); g.fillStyle = gr; g.fillRect(-Ww, -Hh, Ww * 2, Hh * 2);
    // purple settling into a green leaf: young tips and the edges first
    if (k.fl > 0.04) { const f = k.fl * (y ? 1.25 : 0.7), pc = adj([92, 34, 74]); soft(g, 9, c => { c.strokeStyle = css(pc, clamp(f, 0, 0.6)); c.lineWidth = Wd * 0.5; edge(c); c.stroke(); }); if (y) { g.fillStyle = css(pc, clamp(f * 0.4, 0, 0.26)); g.fillRect(-Ww, -Hh, Ww * 2, Hh * 2); } }
    if (full && !k.mo && !y && v) soft(g, 14, c => { c.fillStyle = css(mix(G, P, 0.45), 0.42); c.beginPath(); c.ellipse(Wd * 0.1, -L * 0.36, Wd * 0.5, L * 0.26, 0.2, 0, TAU); c.fill(); }); // an older purple leaf lets some green through
    for (let i = 0; i < 1500 * sc; i++) { const x = (hash(i, 3) - 0.5) * Ww, yy = -hash(i, 5) * Hh; g.fillStyle = css(hash(i, 9) < 0.5 ? dark : lite, 0.07); g.beginPath(); g.arc(x, yy, (0.6 + hash(i, 7) * 2.4) * sc, 0, TAU); g.fill(); }
    // tissue swells up between the veins and sinks along them
    const Q = 0.3 + k.q * 0.7, panes = (c, col, a, wd) => { c.strokeStyle = css(col, a); c.lineCap = 'round'; for (const sg of [-1, 1]) for (let i = 0; i < nL; i++) { c.lineWidth = wd * (1 - 0.35 * i / nL); c.beginPath(); for (let q = 1; q <= 8; q++) { const s = q / 8 * 0.86 + 0.06, p = lat(i + 0.5, s); c.lineTo(sg * p[0], p[1]); } c.stroke(); } };
    soft(g, 5, c => panes(c, lite, 0.34 * Q, L * 0.045)); soft(g, 3.4, c => vein(c, css(dark, 0.42 * Q), css(dark, 0.46 * Q), Wd * 0.13, Wd * 0.085));
    function vein(c, c1, c2, w1, w2, net) {
      c.lineCap = 'round'; c.strokeStyle = c2; for (const sg of [-1, 1]) for (let i = 0; i < nL; i++) { let px = 0, py = lat(i, 0)[1]; for (let q = 1; q <= 9; q++) { const p = lat(i, q / 9 * 0.95); c.lineWidth = Math.max(0.5, w2 * (1 - 0.7 * q / 9)); c.beginPath(); c.moveTo(sg * px, py); c.lineTo(sg * p[0], p[1]); c.stroke(); px = p[0]; py = p[1]; } }
      for (let q = 0; q < 12; q++) { c.strokeStyle = c1; c.lineWidth = Math.max(0.6, w1 * (1 - 0.82 * q / 12)); c.beginPath(); c.moveTo(0, -L * q / 12 * 0.98); c.lineTo(0, -L * (q + 1) / 12 * 0.98); c.stroke(); }
      if (net) { c.strokeStyle = net; c.lineWidth = Math.max(0.5, 0.9 * sc); for (const sg of [-1, 1]) for (let i = 0; i < nL; i++) for (let j = 1; j < 6; j++) { const A = lat(i, j / 6 + (hash(i * 9 + j, 21) - 0.5) * 0.08), B = lat(Math.min(nL - 0.2, i + 1), j / 6 - 0.06 + (hash(i * 9 + j, 22) - 0.5) * 0.1), mx = (A[0] + B[0]) / 2 + (hash(i * 9 + j, 23) - 0.5) * Wd * 0.12, my = (A[1] + B[1]) / 2; c.beginPath(); c.moveTo(sg * A[0], A[1]); c.quadraticCurveTo(sg * mx, my, sg * B[0], B[1]); c.stroke(); if (j < 5) { const N = lat(i + 0.5, j / 6 + 0.1); c.beginPath(); c.moveTo(sg * mx, my); c.lineTo(sg * N[0], N[1]); c.stroke(); } } }
    }
    const pv = adj(m ? [104, 38, 62] : [112, 30, 82]), vc = k.vn > 0.08 ? mix(lite, pv, clamp(k.vn * (full ? 0.6 : 1.05), 0, 0.95)) : mix(lite, [216, 226, 164], full ? 0 : 0.3);
    soft(g, 0.6, c => vein(c, css(vc, full ? 0.6 : 0.85), css(vc, full ? 0.24 : 0.4 + k.vn * 0.42), Math.max(1.6, Wd * 0.062), Math.max(0.9, Wd * 0.026), css(k.vn > 0.3 ? vc : lite, 0.2)));
    if (k.vn > 0.45 && !full) soft(g, 5, c => vein(c, css(pv, 0.34 * k.vn), css(pv, 0.3 * k.vn), Wd * 0.2, Wd * 0.12)); // purple veins bleed a little into the green
    if (k.gl) soft(g, 6, c => vein(c, css(adj([112, 146, 52]), 0.3), css(adj([112, 146, 52]), 0.26), Wd * 0.16, Wd * 0.09)); // gold leaves stay greenest beside the veins
    if (k.cm) { // a cream frame of uneven width, with a grey-green step inside it
      const cr = (full || k.pk ? mix(CREAM, [232, 150, 178], full ? 0.5 : 0.22) : CREAM).map(x => x * 0.86), band = (c, k0, col, a) => { c.fillStyle = css(col, a); c.beginPath(); edge(c, 1); const N = 60, w = (t, s) => wAt(t) * clamp(1 - k0 * (0.55 + 1.0 * noise(t * 9 + s * 40 + sd, 31)) - 0.05, 0.05, 0.97), top = 1 - 0.13 * k0 / 0.3; for (let i = 0; i <= N; i++) { const t = i / N * top; c[i ? 'lineTo' : 'moveTo'](w(t, 1), -L * t); } for (let i = N; i >= 0; i--) { const t = i / N * top; c.lineTo(-w(t, 2), -L * t); } c.closePath(); c.fill('evenodd'); };
      soft(g, 1.1, c => band(c, 0.4, mix(face, cr, 0.45), 0.75)); soft(g, 0.7, c => band(c, 0.29, cr, 0.96)); soft(g, 1.2, c => { c.strokeStyle = css(mix(cr, [200, 190, 130], 0.4), 0.5); c.lineWidth = Wd * 0.03; edge(c); c.stroke(); });
    } else soft(g, 1.4, c => { c.strokeStyle = css(k.vn > 0.3 || k.fl > 0.2 ? pv : dark, 0.5); c.lineWidth = Math.max(1, Wd * 0.05); edge(c); c.stroke(); });
    const nO = Math.round(900 * k.oi * sc * (Hh > 400 ? 1 : 0.4)); for (let i = 0; i < nO; i++) { const t = 0.03 + hash(i, 41) * 0.94, x = (hash(i, 43) * 2 - 1) * wAt(t) * 0.94, r = (0.5 + hash(i, 45) * 0.45) * sc; g.fillStyle = css(mix(face, [240, 236, 160], 0.5), 0.5); g.beginPath(); g.arc(x, -L * t, r, 0, TAU); g.fill(); } // oil glands
    if (k.gs > 0.3) soft(g, 12, c => { c.fillStyle = `rgba(255,255,255,${(0.09 * (k.gs - 0.3) * (full ? 1.5 : 1)).toFixed(3)})`; for (const sg of [-1, 1]) { c.beginPath(); c.ellipse(sg * Wd * 0.42, -L * 0.5, Wd * 0.24, L * 0.3, sg * 0.18, 0, TAU); c.fill(); } });
    if (k.hr > 0.18) { const h = k.hr, pale = mix(face, [236, 240, 226], 0.8); g.fillStyle = css(pale, 0.16 * h); g.fillRect(-Ww, -Hh, Ww * 2, Hh * 2); g.lineWidth = Math.max(0.5, 0.75 * sc); for (let i = 0; i < 3600 * h * h * Math.min(1, sc); i++) { const t = hash(i, 51), x = (hash(i, 53) * 2 - 1) * Wd, a = (hash(i, 55) - 0.5) * 1.6, l = (3 + hash(i, 57) * 6) * sc; g.strokeStyle = css(pale, 0.16 + hash(i, 59) * 0.3); g.beginPath(); g.moveTo(x, -L * t); g.lineTo(x + Math.sin(a) * l, -L * t - Math.cos(a) * l); g.stroke(); } }
    // relief
    b.fillStyle = '#8c8c8c'; b.fillRect(-Ww, -Hh, Ww * 2, Hh * 2); soft(b, 6, c => panes(c, [205, 205, 205], 0.75 * Q, L * 0.055)); soft(b, 2.2, c => vein(c, 'rgba(50,50,50,.85)', `rgba(60,60,60,${(0.4 + 0.45 * Q).toFixed(2)})`, Wd * 0.1, Wd * 0.055)); soft(b, 0.7, c => vein(c, 'rgba(70,70,70,.3)', 'rgba(70,70,70,.3)', 1, 1, `rgba(70,70,70,${(0.22 + 0.3 * Q).toFixed(2)})`));
    if (k.hr > 0.3) for (let i = 0; i < 1800 * k.hr * sc; i++) { const c = 90 + hash(i, 61) * 130; b.fillStyle = `rgba(${c},${c},${c},.35)`; b.fillRect((hash(i, 63) - 0.5) * Ww, -hash(i, 65) * Hh, 1.2 * sc, 2.6 * sc); }
  }

  /* ---------- the bent surface: spoon, swellings between the veins, frilled edges ---------- */
  const bendKey = (k, L) => `@${q1(k.q, 4)},${q1(k.rf, 5)},${k.t === 'm' ? 1 : 0},${q1(k.a, 20)},${L == null || L > 6 ? 0 : 1}`, parse = s => s.slice(1).split(',').map(Number);
  function bend(x, y, ax, asp, B) { // x across, y 0 at the stalk to 1 at the tip, ax 0-1 towards the edge
    const [q, rf, m, a] = B, side = x < 0 ? 1.7 : 0, nL = m ? 8 : 6, tv = (y / 0.86 - 0.05 - a * 1.1 * Math.pow(ax, 1.35)) * (nL + 0.7), up = Math.sin(Math.PI * clamp(y * 1.05, 0, 1));
    let z = -q * (m ? 0.05 : 0.13) * asp * 2 * Math.pow(ax, 2.2) * up; z += (0.25 + q) * (m ? 0.008 : 0.013) * (0.5 - 0.5 * Math.cos(tv * TAU)) * ss(0.02, 0.35, ax) * (1 - 0.6 * ax * ax);
    z += rf * asp * (0.13 * Math.sin(y * 19 + side) * Math.pow(ax, 2.4) + 0.075 * Math.sin(y * 43 + side * 2 + x * 9) * Math.pow(ax, 4)) * ss(0, 0.15, y); return z;
  }
  const mesh = (k, HI, small) => small ? [4, 8] : k[1] > 0.45 ? HI && !k[4] ? [10, 24] : [6, 16] : HI && !k[4] ? [8, 14] : [6, 10];

  /* ---------- one plant's looks for plant3d.js ---------- */
  const memo = new WeakMap();
  function look(p, S) {
    const P = p.ph && p.ph.fx; if (!P || !P.lk) return null; const had = memo.get(P); if (had) return had; const k = P.lk, m = k.t === 'm', L = P.L, dn = P.DN;
    const o = Object.assign({}, S.look, { hb: k, base: P.leafCol, stemC: P.stem, bendK: bendKey(k, L), small: L < 3.2 ? 1 : 0, cm: L * (m ? 1.1 : 1.14), a: k.a, gloss: 0.06 + k.gs * 0.5 - k.hr * 0.1, ruffle: 0, dicot: 1, hbId: 'hb' + [k.t, k.a, k.to, k.rf, k.q, k.hr, k.gs, k.vn, k.fl, k.cm, k.gl, k.mo, k.pk, k.oi].map(x => typeof x === 'number' ? q1(x, 10) : x).join(',') + k.g.concat(k.p).map(x => Math.round(x / 10)).join('.') });
    o.under = P.pu ? mix(P.leafCol, [120, 58, 92], 0.4) : mix(P.leafCol, P.HR > 0.5 ? [176, 186, 160] : k.fl > 0.35 ? [124, 104, 104] : [150, 176, 112], 0.32 + P.HR * 0.2); o.uk = 0.45;
    if (m) Object.assign(o, P.mat ? { habit: 'clump', stems: 34, mound: 1, estab: 24, spread: 1.15, rise: 0.8, nodeCm: 0.6, up: 1.2, side: 0.9, sideL: 1.3, axil: 0.3, bare: 0.02, sr: 0.45, fold: 0.1, droop: 0.02, pet: 0.2 } : { habit: 'clump', stems: Math.round(11 + dn * 8), mound: P.HT < 0.6 ? 0.75 : 0.45, estab: 32, spread: P.HT < 0.6 ? 0.55 : 0.34, rise: 0.45, nodeCm: clamp(L * 0.42, 1, 3.1) * (0.85 + P.HT * 0.2), up: 1.2, side: 0.8 + dn * 0.5, sideL: 0.95, axil: 0.2 + dn * 0.3, bare: 0.04, sr: 1.1, fold: 0.22 - k.rf * 0.1, droop: 0.2, pet: k.a > 0.36 ? 0.03 : 0.1 });
    else if (P.dw) Object.assign(o, { habit: 'clump', stems: 20, mound: 0.95, estab: 28, spread: 0.72, rise: 0.6, nodeCm: 1.15, up: 1.05, side: 1.3, sideL: 1.15, axil: 0.6, bare: 0.05, sr: 0.9, fold: 0.18, droop: 0.05, pet: 0.18 });
    else if (P.co) Object.assign(o, { habit: 'clump', stems: 10, mound: 0, estab: 30, spread: 0.13, rise: 0.25, nodeCm: 1.7, up: 0.95, side: 1.3, sideL: 0.8, axil: 0.7, bare: 0.05, sr: 1.4, fold: 0.22, droop: 0.05, pet: 0.18 });
    else Object.assign(o, { habit: 'clump', stems: Math.round(5 + dn * 5), mound: P.HT > 1.2 ? 0.3 : 0.55, estab: 30, spread: 0.42, rise: 0.5, nodeCm: clamp(L * 0.44, 1.5, 4.6) * (0.8 + P.HT * 0.22), up: 1.12, side: 0.9 + dn * 0.9, sideL: 1.25, axil: 0.5, bare: 0.1, sr: 1.7, fold: k.q > 0.6 ? 0.1 : 0.24, droop: clamp(L / 26, 0.1, 0.42), pet: 0.2 });
    memo.set(P, o); return o;
  }

  /* ---------- a loose sprig for the breeding screens ---------- */
  const T = window.THREE, tex = new Map();
  function face(P, y, n) { // painted once per look and size
    const L0 = PLANT3D._leaf, k = P.lk, id = [JSON.stringify(k), y ? 1 : 0, n].join('|'); if (tex.has(id)) return tex.get(id);
    const sh = shape(k, L0.SHAPES), S = L0.SHAPES[sh], Hh = n, Ww = Math.max(32, Math.round(Hh * S.a * 2.25 / 4) * 4), c = document.createElement('canvas'), d = document.createElement('canvas'); c.width = d.width = Ww; c.height = d.height = Hh; const g = c.getContext('2d'), b = d.getContext('2d'), L = Hh - 6, Wd = S.a * L; g.translate(Ww / 2, Hh - 3); b.translate(Ww / 2, Hh - 3); L0.outline(g, sh, L, Wd); g.clip();
    paint(g, b, { L, Wd, Ww, Hh, sc: Hh / 512, col: P.leafCol, base: P.leafCol, S, k, v: 0, y, edge: (q, more) => L0.outline(q, sh, L, Wd, more) });
    const map = new T.CanvasTexture(c), bump = new T.CanvasTexture(d); map.encoding = T.sRGBEncoding; map.anisotropy = 4; const r = { map, bump, asp: S.a * 2.25 }; if (tex.size > 48) { const [k0, o] = tex.entries().next().value; o.map.dispose(); o.bump.dispose(); tex.delete(k0); } tex.set(id, r); return r;
  }
  const lin3 = c => new T.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255).convertSRGBToLinear();
  function whole(P, v) {
    const k = P.lk, sd = (v || 0) + (L0 => L0 - Math.floor(L0))(P.L * 7.13 + P.AS * 31.7 + P.GR * 17.3) * 90, G = new T.Group(), n = whole.px || 512, h = i => hash(sd + 3, i), B = parse(bendKey(k)), V = (x, y, z) => new T.Vector3(x, y, z), up = V(0, 1, 0), L = P.L, pairs = P.dw || P.mat || L < 2.7 ? 6 : L > 11 ? 3 : 4, gap = clamp(L * 0.36, 0.5, 3.4) * (P.co || P.dw ? 0.75 : 1), len = gap * pairs, bow = (h(1) - 0.5) * len * 0.25;
    const at = t => V(Math.sin(t * 1.6) * bow, len * t, Math.sin(t * 2.3) * bow * 0.4), st = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([0, 0.3, 0.65, 1].map(at)), 24, clamp(L * 0.028, 0.05, 0.26), 6), new T.MeshStandardMaterial({ color: lin3(P.stem), roughness: 0.6 })); G.add(st);
    const mats = [0, 1].map(y => { const f = face(P, y, n); return [new T.MeshStandardMaterial({ color: 0xd2d2d2, map: f.map, bumpMap: f.bump, bumpScale: 0.012 * L, alphaTest: 0.45, side: T.DoubleSide, roughness: 0.84 - k.gs * 0.34 }), f.asp]; });
    const geos = {}, geo = (asp, j) => geos[j] || (geos[j] = (() => { const g = new T.PlaneGeometry(1, 1, 14, 34), q = g.attributes.position, bd = j > 90 ? 0.12 : 0.2 + (h(j + 9) - 0.3) * 0.22, fo = k.q > 0.6 ? 0.1 : 0.22; for (let i = 0; i < q.count; i++) { const x = q.getX(i) * asp, y = q.getY(i) + 0.5, ax = Math.min(1, Math.abs(x) / (asp / 2)); q.setXYZ(i, x, y * (1 - bd * 0.12), Math.abs(x) * fo - bd * y * y + bend(x, y, ax, asp, B)); } g.computeVertexNormals(); return g; })());
    const leaf = (O, d, z, y, j) => { const [mt, asp] = mats[y], M = new T.Mesh(geo(asp, j > 90 ? 95 : j % 3), mt), X = new T.Vector3().crossVectors(d, up).normalize(), Z = new T.Vector3().crossVectors(X, d).normalize(); M.matrixAutoUpdate = false; M.matrix.makeBasis(X.multiplyScalar(z), d.clone().multiplyScalar(z), Z.multiplyScalar(z)).setPosition(O); G.add(M); };
    for (let i = 0; i < pairs; i++) { const t = (i + 0.4) / pairs, tip = t > 0.66 ? 1 : 0, O = at(t), z = L * (1 - 0.62 * Math.pow(t, 2.4)) * (i ? 1 : 0.92), az = i * Math.PI / 2 + h(20) * 0.5 + 0.35; for (const e of [0, 1]) { const a = az + e * Math.PI + (h(30 + i * 2 + e) - 0.5) * 0.3, el = lerp(0.18, 0.75, t) + (h(40 + i * 2 + e) - 0.5) * 0.2, d = V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)); leaf(O, d, z * (0.92 + h(50 + i * 2 + e) * 0.16), tip, i * 2 + e); } }
    for (const e of [0, 1, 2, 3]) { const a = (e % 2) * Math.PI + (e > 1 ? Math.PI / 2 : 0) + pairs * Math.PI / 2 + h(20) * 0.5 + 0.35, el = e < 2 ? 0.75 : 1.05; leaf(at(1), V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)), L * (e < 2 ? 0.3 : 0.17), 1, e < 2 ? 0 : 95); }
    return G;
  }
  const model = { whole };
  if (window.CROSS) for (const id of ['basil', 'mint']) { const D = CROSS.crop(id); if (D) D.model = model; }
  window.HERB3D = { shape, paint, bend, parse, mesh, look, whole, model };
})();

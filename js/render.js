/* Canvas renderer: grow tent, fixtures, pots and procedurally drawn plants.
 * Plants are drawn into an offscreen canvas per plant and re-rendered only
 * when their visual state changes. */
(function () {
  const TAU = Math.PI * 2;
  const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) ^ 0x5bd1e995; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const mix = (c1, c2, t) => [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
  const rgb = (c, a) => a == null ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const shade = (c, k) => k > 0 ? mix(c, [255, 255, 255], k) : mix(c, [0, 0, 0], -k);

  let soilTex, mylar = null, fabric = null;
  function makeTextures() {
    mylar = document.createElement('canvas'); mylar.width = mylar.height = 512;
    let g = mylar.getContext('2d');
    g.fillStyle = '#8c9196'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9000; i++) {
      const x = hash(i, 1) * 540 - 14, y = hash(i, 2) * 540 - 14, r = 2 + hash(i, 3) * 7, a = hash(i, 4) * TAU;
      const l = 120 + hash(i, 5) * 110;
      g.fillStyle = `rgba(${l},${l + 2},${l + 5},${0.07 + hash(i, 6) * 0.12})`;
      g.beginPath(); g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      g.lineTo(x + Math.cos(a + 2.2) * r * 0.8, y + Math.sin(a + 2.2) * r * 0.8);
      g.lineTo(x + Math.cos(a + 4.1) * r, y + Math.sin(a + 4.1) * r); g.closePath(); g.fill();
    }
    for (let i = 0; i < 90; i++) { // long crease highlights
      const x = hash(i, 9) * 512, y = hash(i, 10) * 512;
      g.strokeStyle = `rgba(255,255,255,${0.05 + hash(i, 11) * 0.12})`; g.lineWidth = 0.6 + hash(i, 12);
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (hash(i, 13) - 0.5) * 60, y + 30 + hash(i, 14) * 90); g.stroke();
    }
    fabric = document.createElement('canvas'); fabric.width = fabric.height = 256;
    g = fabric.getContext('2d'); g.fillStyle = '#323436'; g.fillRect(0, 0, 256, 256);
    // non-woven felt: thousands of short fibres at random angles, then a faint weave grid
    for (let i = 0; i < 7000; i++) { const l = 28 + hash(i, 21) * 52, x = hash(i, 22) * 256, y = hash(i, 23) * 256, a = hash(i, 24) * TAU, r = 1.5 + hash(i, 25) * 4; g.strokeStyle = `rgba(${l},${l},${l + 3},${0.25 + hash(i, 26) * 0.35})`; g.lineWidth = 0.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.stroke(); }
    g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 1; for (let i = 0; i < 256; i += 4) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke(); }
    // coco / soil surface texture
    soilTex = document.createElement('canvas'); soilTex.width = soilTex.height = 128;
    g = soilTex.getContext('2d'); g.clearRect(0, 0, 128, 128);
    for (let i = 0; i < 1400; i++) { const x = hash(i, 31) * 128, y = hash(i, 32) * 128, a = hash(i, 33) * TAU, r = 1 + hash(i, 34) * 3.5, l = hash(i, 35); g.strokeStyle = l > 0.5 ? `rgba(255,220,180,${0.10 + l * 0.12})` : `rgba(0,0,0,${0.15 + l * 0.3})`; g.lineWidth = 0.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.5); g.stroke(); }
  }

  /* ---------- leaf primitives (drawn pointing along -y from origin) ---------- */
  function leafletPath(g, L, Wd, serr, teeth, shape) {
    const pts = [], n = teeth * 2;
    for (let side = -1; side <= 1; side += 2) {
      const row = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        let w = shape === 'oval' ? Math.sin(Math.PI * Math.pow(t, 0.85)) : Math.pow(Math.sin(Math.PI * Math.pow(t, 0.7)), 1.2) * (1 - t * 0.25);
        w *= Wd;
        if (serr && i % 2 === 1 && t > 0.08 && t < 0.96) w += serr * (0.6 + 0.4 * Math.sin(Math.PI * t));
        row.push([side * w, -L * t]);
      }
      pts.push(side < 0 ? row : row.reverse());
    }
    g.beginPath(); g.moveTo(0, 0);
    for (const row of pts) for (const [x, y] of row) g.lineTo(x, y);
    g.closePath();
  }

  /* ---------- early visual symptoms ----------
   * SYM holds 0..1 intensities computed per plant in drawPlant. They ramp in well
   * before the diagnose() thresholds, so a watchful grower can read the leaves first. */
  let SYM = {}, CURF = 0.5, LEAFN = 0;
  function symptoms(g, L, Wd) {
    // call with the leaf outline as the current path, in leaf-local space (tip at -L)
    const f = CURF, lower = 1 - f, n = LEAFN, r = (k) => hash(n * 131 + 7, k);
    const mg = SYM.ca * clamp(lower * 1.6 - 0.2, 0, 1);         // Mg: interveinal yellowing, older leaves
    const ca = SYM.ca * clamp((f - 0.55) * 3, 0, 1);              // Ca: rusty spots, new leaves
    const k = SYM.k * clamp(lower * 1.5 - 0.1, 0, 1);             // K: scorched margins, older leaves first
    const ps = SYM.p * clamp(lower * 1.8 - 0.4, 0, 1);            // P: bronze blotches low down
    const pm = SYM.pm;
    if (mg + ca + k + ps + pm < 0.04) return;
    g.save(); g.clip();
    if (k > 0.03) { // yellow then brown band hugging the edge
      g.lineJoin = 'round';
      g.strokeStyle = `rgba(206,184,70,${clamp(k * 0.9, 0, 0.85)})`; g.lineWidth = Wd * (0.25 + k * 0.55); g.stroke();
      g.strokeStyle = `rgba(122,78,34,${clamp((k - 0.25) * 1.2, 0, 0.9)})`; g.lineWidth = Wd * (0.08 + k * 0.3); g.stroke();
    }
    if (mg > 0.03) { // yellow between the veins, veins stay green
      g.fillStyle = `rgba(214,206,86,${clamp(mg * 0.75, 0, 0.7)})`; g.fillRect(-Wd * 1.5, -L * 1.05, Wd * 3, L * 1.05);
      g.strokeStyle = `rgba(52,98,40,${clamp(mg * 0.9, 0, 0.8)})`; g.lineWidth = Math.max(0.5, Wd * 0.09); g.beginPath();
      g.moveTo(0, 0); g.lineTo(0, -L * 0.95);
      const nv = Math.max(3, Math.min(9, Math.round(L / 5)));
      for (let i = 1; i <= nv; i++) { const t = i / (nv + 1), y0 = -L * t, ww = Wd * Math.sin(Math.PI * Math.min(1, t * 1.1)); g.moveTo(0, y0); g.lineTo(ww, y0 - L * 0.1); g.moveTo(0, y0); g.lineTo(-ww, y0 - L * 0.1); }
      g.stroke();
    }
    const spots = (amt, cnt, col, rad) => {
      const m = Math.round(cnt * amt);
      for (let i = 0; i < m; i++) {
        const t = 0.15 + r(i) * 0.75, x = (r(i + 40) - 0.5) * Wd * 1.6 * Math.sin(Math.PI * t), y = -L * t, rr = Math.max(0.5, Wd * rad * (0.6 + r(i + 80) * 0.8));
        const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, col(0.95)); gr.addColorStop(0.6, col(0.7)); gr.addColorStop(1, col(0));
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, rr, 0, TAU); g.fill();
      }
    };
    if (ca > 0.05) spots(ca, 10, (a) => `rgba(140,82,36,${a})`, 0.16);
    if (ps > 0.05) spots(ps, 7, (a) => `rgba(104,62,40,${a})`, 0.22);
    if (pm > 0.03) spots(pm, 14, (a) => `rgba(246,246,240,${a * 0.8})`, 0.16 + pm * 0.2);
    g.restore();
  }
  function fillLeaf(g, L, Wd, col, gloss) {
    const gr = g.createLinearGradient(-Wd, 0, Wd, 0);
    gr.addColorStop(0, rgb(shade(col, -0.35))); gr.addColorStop(0.45, rgb(shade(col, gloss ? 0.12 : 0.05)));
    gr.addColorStop(0.55, rgb(shade(col, gloss ? 0.18 : 0.08))); gr.addColorStop(1, rgb(shade(col, -0.2)));
    g.fillStyle = gr; g.fill();
    if (L > 7) { // depth: darker toward the petiole, a soft sheen near the tip
      g.save(); g.clip();
      const lg = g.createLinearGradient(0, 0, 0, -L); lg.addColorStop(0, 'rgba(0,0,0,0.28)'); lg.addColorStop(0.35, 'rgba(0,0,0,0)'); lg.addColorStop(0.8, `rgba(255,255,230,${gloss ? 0.12 : 0.06})`); lg.addColorStop(1, 'rgba(0,0,0,0.05)');
      g.fillStyle = lg; g.fillRect(-Wd * 1.6, -L * 1.05, Wd * 3.2, L * 1.1); g.restore();
    }
    g.strokeStyle = rgb(shade(col, -0.45), 0.55); g.lineWidth = Math.max(0.4, Wd * 0.06); g.stroke();
    symptoms(g, L, Wd); tacoRim(g, L, Wd);
    g.strokeStyle = rgb(shade(col, 0.35), 0.7); g.lineWidth = Math.max(0.5, Wd * 0.08);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -L * 0.95); g.stroke();
    if (L > 12) { // side veins
      g.strokeStyle = rgb(shade(col, 0.25), 0.35); g.lineWidth = Math.max(0.35, Wd * 0.04); g.beginPath();
      const n = Math.min(9, Math.round(L / 6));
      for (let k = 1; k <= n; k++) { const t = k / (n + 1), y0 = -L * t, ww = Wd * Math.sin(Math.PI * Math.min(1, t * 1.1)) * 0.8; g.moveTo(0, y0); g.quadraticCurveTo(ww * 0.5, y0 - L * 0.03, ww, y0 - L * 0.09); g.moveTo(0, y0); g.quadraticCurveTo(-ww * 0.5, y0 - L * 0.03, -ww, y0 - L * 0.09); }
      g.stroke();
    }
  }

  // heat: upper leaves fold up along the midrib ("taco"), showing their paler underside
  const tacoK = () => 1 - SYM.heat * 0.6 * clamp((CURF - 0.55) * 3, 0, 1);
  const clawK = () => SYM.salt * 0.8 + SYM.over * 0.4;
  function tacoRim(g, L, Wd) {
    const h = SYM.heat * clamp((CURF - 0.55) * 3, 0, 1);
    if (h < 0.05) return;
    g.save(); g.clip(); g.strokeStyle = `rgba(200,220,170,${clamp(h * 0.8, 0, 0.7)})`; g.lineWidth = Wd * 0.5 * h; g.stroke(); g.restore();
  }
  function tipBurn(g, L, Wd, amt) {
    if (amt <= 0.02) return;
    g.save(); g.clip();
    const gr = g.createLinearGradient(0, -L, 0, -L * (1 - 0.1 - 0.4 * amt));
    gr.addColorStop(0, `rgba(104,66,28,${clamp(0.5 + amt, 0, 0.97)})`); gr.addColorStop(0.55, `rgba(150,104,40,${clamp(0.3 + amt * 0.6, 0, 0.8)})`); gr.addColorStop(1, 'rgba(190,170,70,0)');
    g.fillStyle = gr; g.fillRect(-Wd * 2, -L * 1.1, Wd * 4, L * 0.6); g.restore();
  }

  function palmate(g, x, y, ang, size, count, col, burn, droop) {
    g.save(); g.translate(x, y); g.rotate(ang);
    const pet = size * 0.55;
    g.strokeStyle = rgb(mix(shade(col, -0.15), [130, 50, 100], clamp(SYM.p * 0.8 + SYM.cold * 0.6, 0, 0.8))); g.lineWidth = Math.max(0.8, size * 0.035);
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(pet * 0.1, -pet * 0.5, 0, -pet); g.stroke();
    g.translate(0, -pet);
    const hot = SYM.heat * clamp((CURF - 0.55) * 3, 0, 1);
    const spread = count === 1 ? 0 : Math.min(2.6, 0.55 * (count - 1)) * (1 - hot * 0.45);
    const order = [];
    for (let i = 0; i < count; i++) order.push(i);
    order.sort((a, b) => Math.abs(b - (count - 1) / 2) - Math.abs(a - (count - 1) / 2));
    for (const i of order) {
      const off = count === 1 ? 0 : (i / (count - 1) - 0.5);
      const a = off * spread + droop * off * 0.6;
      const L = size * (1 - Math.abs(off) * 1.1) * (count === 1 ? 0.7 : 1);
      if (L < 2) continue;
      g.save(); g.rotate(a + clawK() * off * -0.5);
      const tw = L * 0.16 * tacoK();
      leafletPath(g, L, tw, L * 0.04, 10, 'lance');
      fillLeaf(g, L, tw, col, false);
      leafletPath(g, L, tw, 0, 10, 'lance'); tipBurn(g, L, tw, burn);
      g.restore();
    }
    g.restore();
  }
  function pinnate(g, x, y, ang, size, col, burn, droop) {
    g.save(); g.translate(x, y); g.rotate(ang);
    g.strokeStyle = rgb(shade(col, -0.1)); g.lineWidth = Math.max(0.8, size * 0.03);
    const bend = 0.25 + droop * 0.6;
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(0, -size * 0.6, size * bend, -size * 0.95); g.stroke();
    const pairs = 3;
    for (let i = 0; i <= pairs; i++) {
      const t = 0.3 + i / pairs * 0.62;
      const px = size * bend * t * t, py = -size * (t * 0.95 + 0.02);
      const L = size * (i === pairs ? 0.38 : 0.3 - i * 0.02);
      for (const s of i === pairs ? [0] : [-1, 1]) {
        g.save(); g.translate(px, py); g.rotate(s * 1.1 + bend * t + (i === pairs ? 0.4 : 0));
        const tw = L * 0.32 * tacoK();
        leafletPath(g, L, tw, L * 0.08, 5, 'oval'); fillLeaf(g, L, tw, shade(col, s * 0.04), false);
        leafletPath(g, L, tw, 0, 5, 'oval'); tipBurn(g, L, tw, burn);
        g.restore();
      }
    }
    g.restore();
  }
  function ovate(g, x, y, ang, size, col, burn, gloss, cup) {
    g.save(); g.translate(x, y); g.rotate(ang);
    g.strokeStyle = rgb(shade(col, -0.1)); g.lineWidth = Math.max(0.6, size * 0.04);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -size * 0.25); g.stroke();
    g.translate(0, -size * 0.22);
    const tw = size * 0.3 * tacoK();
    leafletPath(g, size, tw * (cup || 1), 0, 6, 'oval'); fillLeaf(g, size, tw, col, gloss);
    leafletPath(g, size, size * 0.3, 0, 6, 'oval'); tipBurn(g, size, size * 0.3, burn);
    g.restore();
  }
  function trifoliate(g, x, y, ang, size, col, burn) {
    g.save(); g.translate(x, y); g.rotate(ang);
    g.strokeStyle = rgb(shade(col, 0.05)); g.lineWidth = Math.max(0.8, size * 0.04);
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(size * 0.15, -size * 0.6, 0, -size); g.stroke();
    g.translate(0, -size);
    for (const a of [-0.85, 0.85, 0]) {
      const L = size * (a === 0 ? 0.55 : 0.48);
      g.save(); g.rotate(a); leafletPath(g, L, L * 0.42, L * 0.06, 8, 'oval'); fillLeaf(g, L, L * 0.42, col, true);
      leafletPath(g, L, L * 0.42, 0, 8, 'oval'); tipBurn(g, L, L * 0.42, burn); g.restore();
    }
    g.restore();
  }
  function rosetteLeaf(g, x, y, ang, size, col, burn) {
    g.save(); g.translate(x, y); g.rotate(ang);
    g.beginPath(); g.moveTo(-size * 0.12, 0);
    const n = 22;
    for (let i = 0; i <= n; i++) {
      const t = i / n, a = Math.PI * (1 - t);
      const r = size * (0.62 + 0.06 * Math.sin(t * 40));
      g.lineTo(Math.cos(a) * r * 0.85, -size * 0.45 - Math.sin(a) * r * 0.8);
    }
    g.lineTo(size * 0.12, 0); g.closePath();
    const gr = g.createRadialGradient(0, -size * 0.3, size * 0.1, 0, -size * 0.5, size * 0.95);
    gr.addColorStop(0, rgb(shade(col, 0.35))); gr.addColorStop(0.6, rgb(col)); gr.addColorStop(1, rgb(shade(col, -0.25)));
    g.fillStyle = gr; g.fill(); g.strokeStyle = rgb(shade(col, -0.3), 0.5); g.lineWidth = 0.8; g.stroke();
    symptoms(g, size * 1.1, size * 0.55);
    g.strokeStyle = rgb(shade(col, 0.5), 0.6); g.lineWidth = Math.max(0.8, size * 0.04);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -size * 0.9); g.stroke();
    if (burn > 0.02) { g.strokeStyle = `rgba(120,80,30,${clamp(burn * 1.4, 0, 0.9)})`; g.lineWidth = size * 0.05; g.beginPath(); g.arc(0, -size * 0.45, size * 0.6, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
    g.restore();
  }

  /* ---------- flowers and fruit ---------- */
  function cola(g, x, y, len, wid, ripe, seed, ang) {
    g.save(); g.translate(x, y); g.rotate(ang || 0);
    const n = Math.max(4, Math.round(len / (wid * 0.32)));
    const calyx = mix([168, 196, 98], [190, 186, 120], clamp(ripe - 0.6, 0, 1));
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), yy = -t * len, w = wid * (0.55 + 0.45 * Math.sin(Math.PI * (0.15 + t * 0.75)));
      for (let k = 0; k < 3; k++) {
        const dx = (hash(seed + i, k) - 0.5) * w * 1.1, r = w * (0.38 + hash(seed + i, k + 7) * 0.2);
        const gr = g.createRadialGradient(dx - r * 0.3, yy - r * 0.3, r * 0.1, dx, yy, r);
        gr.addColorStop(0, rgb(shade(calyx, 0.35))); gr.addColorStop(1, rgb(shade(calyx, -0.3)));
        g.fillStyle = gr; g.beginPath(); g.ellipse(dx, yy, r * 0.8, r, 0, 0, TAU); g.fill();
      }
    }
    // sugar leaves
    for (let i = 0; i < n; i += 2) {
      const t = i / n, s = hash(seed, i) < 0.5 ? -1 : 1;
      g.save(); g.translate(s * wid * 0.35, -t * len); g.rotate(s * 0.9);
      leafletPath(g, wid * 0.7, wid * 0.12, wid * 0.03, 5, 'lance'); g.fillStyle = rgb(shade(calyx, -0.25), 0.9); g.fill(); g.restore();
    }
    // pistils: white then orange-brown
    const pc = mix([245, 240, 225], [196, 108, 48], clamp((ripe - 0.5) * 1.6, 0, 1));
    g.strokeStyle = rgb(pc, 0.9); g.lineWidth = Math.max(0.5, wid * 0.03);
    for (let i = 0; i < n * 4; i++) {
      const t = hash(seed + 31, i), yy = -t * len, dx = (hash(seed + 32, i) - 0.5) * wid * 1.1, a = (hash(seed + 33, i) - 0.5) * 2.4 - Math.PI / 2;
      const l = wid * (0.18 + hash(seed + 34, i) * 0.2);
      g.beginPath(); g.moveTo(dx, yy); g.quadraticCurveTo(dx + Math.cos(a) * l * 0.6, yy + Math.sin(a) * l * 0.4, dx + Math.cos(a) * l, yy + Math.sin(a) * l); g.stroke();
    }
    // trichome frost
    const frost = clamp(ripe * 1.1, 0, 1);
    g.fillStyle = `rgba(255,255,255,${0.35 + frost * 0.5})`;
    for (let i = 0; i < n * 10 * frost; i++) {
      const t = hash(seed + 51, i), dx = (hash(seed + 52, i) - 0.5) * wid * 1.05 * Math.sin(Math.PI * (0.1 + t * 0.85));
      g.fillRect(dx, -t * len, 0.9, 0.9);
    }
    g.restore();
  }
  function hopCones(g, x, y, w, ripe, seed) {
    const c = mix([160, 206, 110], [196, 190, 110], clamp(ripe - 0.8, 0, 1));
    for (let k = 0; k < 5; k++) {
      const cx = x + (hash(seed, k) - 0.5) * w * 2, cy = y + k * w * 0.5, L = w * 0.9;
      for (let i = 0; i < 6; i++) { g.fillStyle = rgb(shade(c, -i * 0.04)); g.beginPath(); g.ellipse(cx + (i % 2 ? 1 : -1) * L * 0.12, cy + i * L * 0.16, L * 0.26, L * 0.2, 0, 0, TAU); g.fill(); }
    }
  }
  function tomato(g, x, y, r, ripe, seed) {
    const c = ripe < 0.5 ? mix([94, 150, 60], [214, 170, 60], ripe * 2) : mix([214, 170, 60], [206, 40, 28], (ripe - 0.5) * 2);
    const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
    gr.addColorStop(0, rgb(shade(c, 0.45))); gr.addColorStop(0.5, rgb(c)); gr.addColorStop(1, rgb(shade(c, -0.4)));
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.ellipse(x - r * 0.35, y - r * 0.4, r * 0.18, r * 0.1, -0.6, 0, TAU); g.fill();
    g.strokeStyle = '#3d6a2a'; g.lineWidth = Math.max(0.6, r * 0.15);
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + seed; g.beginPath(); g.moveTo(x, y - r * 0.9); g.lineTo(x + Math.cos(a) * r * 0.45, y - r * 0.9 + Math.sin(a) * r * 0.25); g.stroke(); }
  }
  function pod(g, x, y, len, ripe, ang, cOver, wOver) {
    const c = cOver || (ripe < 0.6 ? mix([60, 120, 40], [90, 60, 30], ripe / 0.6 * 0.5) : mix([150, 60, 25], [196, 24, 18], (ripe - 0.6) / 0.4));
    g.save(); g.translate(x, y); g.rotate(ang);
    g.beginPath(); g.moveTo(-len * 0.09, 0);
    g.quadraticCurveTo(-len * 0.12, len * 0.6, len * 0.05, len); g.quadraticCurveTo(len * 0.1, len * 0.5, len * 0.09, 0); g.closePath();
    const gr = g.createLinearGradient(-len * 0.1, 0, len * 0.1, 0);
    gr.addColorStop(0, rgb(shade(c, -0.3))); gr.addColorStop(0.4, rgb(shade(c, 0.35))); gr.addColorStop(1, rgb(shade(c, -0.35)));
    g.fillStyle = gr; g.fill();
    g.fillStyle = '#3f6b2c'; g.fillRect(-len * 0.08, -len * 0.06, len * 0.16, len * 0.08);
    g.restore();
  }
  function berry(g, x, y, r, ripe, seed, cOver) {
    const c = cOver || mix([230, 236, 200], [200, 22, 34], clamp(ripe, 0, 1));
    g.save(); g.translate(x, y);
    g.beginPath(); g.moveTo(-r * 0.85, -r * 0.3); g.quadraticCurveTo(-r * 0.9, r * 0.7, 0, r * 1.25); g.quadraticCurveTo(r * 0.9, r * 0.7, r * 0.85, -r * 0.3); g.quadraticCurveTo(0, -r * 0.75, -r * 0.85, -r * 0.3);
    const gr = g.createRadialGradient(-r * 0.3, -r * 0.1, r * 0.1, 0, r * 0.2, r * 1.2);
    gr.addColorStop(0, rgb(shade(c, 0.35))); gr.addColorStop(1, rgb(shade(c, -0.35)));
    g.fillStyle = gr; g.fill();
    g.fillStyle = 'rgba(250,220,120,0.9)';
    for (let i = 0; i < 14; i++) g.fillRect((hash(seed, i) - 0.5) * r * 1.3, (hash(seed, i + 20) - 0.2) * r * 1.1, 0.9, 1.2);
    g.fillStyle = '#3c7a2c';
    for (let i = 0; i < 5; i++) { g.save(); g.rotate(-Math.PI / 2 + (i - 2) * 0.55); g.beginPath(); g.ellipse(r * 0.45, 0, r * 0.45, r * 0.13, 0, 0, TAU); g.fill(); g.restore(); }
    g.restore();
  }
  function smallFlower(g, x, y, r, col, petals) {
    g.fillStyle = col;
    for (let i = 0; i < petals; i++) { const a = i / petals * TAU; g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.55, r * 0.3, a, 0, TAU); g.fill(); }
    g.fillStyle = '#e8c23a'; g.beginPath(); g.arc(x, y, r * 0.3, 0, TAU); g.fill();
  }


  function lobed(g, x, y, ang, size, col, burn, droop) {
    g.save(); g.translate(x, y); g.rotate(ang);
    g.strokeStyle = rgb(shade(col, -0.05)); g.lineWidth = Math.max(0.8, size * 0.04);
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(size * 0.1, -size * 0.4, 0, -size * 0.55); g.stroke();
    g.translate(0, -size * 0.55); g.rotate(droop * 0.4);
    const R = size * 0.55;
    g.beginPath();
    for (let i = 0; i <= 60; i++) {
      const t = i / 60, a = -Math.PI * 0.95 + t * Math.PI * 1.9;
      const lobe = 0.72 + 0.28 * Math.pow(Math.abs(Math.cos(t * Math.PI * 2.5)), 0.6);
      const rr = R * lobe * (1 + 0.04 * Math.sin(t * 70));
      g.lineTo(Math.sin(a) * rr, -Math.cos(a) * rr * 0.9 - R * 0.35);
    }
    g.closePath();
    const gr = g.createRadialGradient(0, -R * 0.3, R * 0.1, 0, -R * 0.4, R * 1.1);
    gr.addColorStop(0, rgb(shade(col, 0.2))); gr.addColorStop(1, rgb(shade(col, -0.3)));
    g.fillStyle = gr; g.fill(); g.strokeStyle = rgb(shade(col, -0.4), 0.5); g.lineWidth = 0.7; g.stroke();
    g.save(); g.translate(0, R * 0.55); symptoms(g, R * 1.5, R * 0.8); g.restore();
    g.strokeStyle = rgb(shade(col, 0.35), 0.6); g.lineWidth = Math.max(0.5, size * 0.02);
    for (const a of [-1.2, -0.6, 0, 0.6, 1.2]) { g.beginPath(); g.moveTo(0, -R * 0.1); g.lineTo(Math.sin(a) * R * 0.85, -R * 0.35 - Math.cos(a) * R * 0.75); g.stroke(); }
    if (burn > 0.05) { g.strokeStyle = `rgba(120,80,30,${clamp(burn, 0, 0.8)})`; g.lineWidth = size * 0.05; g.beginPath(); g.arc(0, -R * 0.35, R * 0.85, -Math.PI * 0.9, -Math.PI * 0.1); g.stroke(); }
    g.restore();
  }
  function strap(g, x, y, ang, size, col, burn, stiff) {
    g.save(); g.translate(x, y); g.rotate(ang * 0.6);
    const L = size * 1.6, w = size * (stiff ? 0.14 : 0.07), bend = ang * L * 0.35;
    g.beginPath(); g.moveTo(-w, 0); g.quadraticCurveTo(-w * 0.8 + bend * 0.4, -L * 0.6, bend, -L); g.quadraticCurveTo(w * 0.8 + bend * 0.4, -L * 0.6, w, 0); g.closePath();
    const gr = g.createLinearGradient(-w, 0, w, 0); gr.addColorStop(0, rgb(shade(col, -0.25))); gr.addColorStop(0.5, rgb(shade(col, 0.2))); gr.addColorStop(1, rgb(shade(col, -0.3)));
    g.fillStyle = gr; g.fill();
    if (stiff) { g.strokeStyle = rgb(shade(col, 0.4), 0.7); g.lineWidth = 0.6; for (let i = 1; i < 8; i++) { const t = i / 8; g.beginPath(); g.moveTo(-w * (1 - t) + bend * t * t * 0.9, -L * t); g.lineTo(-w * (1 - t) * 1.4 + bend * t * t * 0.9, -L * t + 1.5); g.stroke(); } }
    if (burn > 0.05) { g.fillStyle = `rgba(150,110,50,${clamp(burn, 0, 0.9)})`; g.beginPath(); g.arc(bend, -L, w * 1.2, 0, TAU); g.fill(); }
    g.restore();
  }
  function fern(g, x, y, ang, size, col, burn) {
    g.save(); g.translate(x, y); g.rotate(ang);
    g.strokeStyle = rgb(col); g.lineWidth = Math.max(0.6, size * 0.025);
    const L = size * 1.1;
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(size * 0.15, -L * 0.5, size * 0.1, -L); g.stroke();
    g.lineWidth = Math.max(0.4, size * 0.012); g.strokeStyle = rgb(shade(col, 0.1));
    for (let i = 2; i < 14; i++) {
      const t = i / 14, px = size * 0.1 * t * t * 1.5, py = -L * t, l = size * 0.32 * (1 - t * 0.7);
      for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(px + sd * l * 0.5, py - l * 0.1, px + sd * l, py - l * 0.45); g.stroke(); for (let k = 1; k < 4; k++) { const qx = px + sd * l * k / 4, qy = py - l * 0.45 * k / 4; g.beginPath(); g.moveTo(qx, qy); g.lineTo(qx + sd * l * 0.12, qy - l * 0.18); g.stroke(); } }
    }
    g.restore();
  }
  function paddle(g, x, y, ang, size, col, burn) {
    g.save(); g.translate(x, y); g.rotate(ang * 0.8);
    const L = size * 2.1, W = size * 0.42;
    g.strokeStyle = rgb(shade(col, -0.05)); g.lineWidth = Math.max(1, size * 0.06);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -L * 0.3); g.stroke();
    g.translate(0, -L * 0.28);
    g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-W * 1.2, -L * 0.1, -W, -L * 0.6, 0, -L * 0.72); g.bezierCurveTo(W, -L * 0.6, W * 1.2, -L * 0.1, 0, 0);
    const gr = g.createLinearGradient(-W, 0, W, 0); gr.addColorStop(0, rgb(shade(col, -0.3))); gr.addColorStop(0.5, rgb(shade(col, 0.15))); gr.addColorStop(1, rgb(shade(col, -0.2)));
    g.fillStyle = gr; g.fill();
    g.strokeStyle = rgb(shade(col, 0.3), 0.5); g.lineWidth = 0.5;
    for (let i = 1; i < 12; i++) { const t = i / 12; g.beginPath(); g.moveTo(0, -L * 0.72 * t); g.lineTo(-W * Math.sin(Math.PI * t) * 0.95, -L * 0.72 * t + W * 0.2); g.moveTo(0, -L * 0.72 * t); g.lineTo(W * Math.sin(Math.PI * t) * 0.95, -L * 0.72 * t + W * 0.2); g.stroke(); }
    g.strokeStyle = rgb(shade(col, 0.4)); g.lineWidth = Math.max(0.8, size * 0.03); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -L * 0.7); g.stroke();
    if (burn > 0.05) { g.strokeStyle = `rgba(130,90,40,${clamp(burn, 0, 0.8)})`; g.lineWidth = size * 0.06; g.beginPath(); g.moveTo(-W * 0.6, -L * 0.3); g.quadraticCurveTo(0, -L * 0.85, W * 0.6, -L * 0.3); g.stroke(); }
    g.restore();
  }
  function cactusSeg(g, x, y, ang, size, col) {
    g.save(); g.translate(x, y); g.rotate(ang * 0.7);
    const L = size * 2.2, W = size * 0.18;
    g.beginPath(); g.moveTo(-W, 0);
    for (let i = 0; i <= 8; i++) { const t = i / 8; g.lineTo(-W * (1 + 0.25 * (i % 2)), -L * t); }
    for (let i = 8; i >= 0; i--) { const t = i / 8; g.lineTo(W * (1 + 0.25 * ((i + 1) % 2)), -L * t); }
    g.closePath();
    const gr = g.createLinearGradient(-W, 0, W, 0); gr.addColorStop(0, rgb(shade(col, -0.3))); gr.addColorStop(0.45, rgb(shade(col, 0.25))); gr.addColorStop(1, rgb(shade(col, -0.35)));
    g.fillStyle = gr; g.fill(); g.strokeStyle = rgb(shade(col, 0.4), 0.6); g.lineWidth = 0.8; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -L); g.stroke();
    g.restore();
  }
  function fruitShape(g, x, y, F, px, ripe, seed) {
    const r = Math.max(1, px / 2), rip = clamp(ripe, 0, 1.2);
    const un = F.unripe || [92, 150, 60];
    // green -> pale green -> warm blush (breaker) -> ripe colour, avoiding the muddy brown of a straight mix
    const pale = mix(un, [168, 186, 92], 0.7), blush = mix(F.color, [240, 196, 104], 0.45);
    const c = rip < 0.55 ? mix(un, pale, rip / 0.55) : rip < 0.8 ? mix(pale, blush, (rip - 0.55) / 0.25) : mix(blush, F.color, clamp((rip - 0.8) / 0.2, 0, 1));
    const ball = (cx, cy, rx, ry, col, rot) => { const gr = g.createRadialGradient(cx - rx * 0.35, cy - ry * 0.35, rx * 0.1, cx, cy, Math.max(rx, ry)); gr.addColorStop(0, rgb(shade(col, 0.4))); gr.addColorStop(0.55, rgb(col)); gr.addColorStop(1, rgb(shade(col, -0.45))); g.fillStyle = gr; g.beginPath(); g.ellipse(cx, cy, rx, ry, rot || 0, 0, TAU); g.fill(); };
    const sheen = (cx, cy, rx) => { g.fillStyle = 'rgba(255,255,255,0.45)'; g.beginPath(); g.ellipse(cx - rx * 0.35, cy - rx * 0.4, rx * 0.18, rx * 0.09, -0.6, 0, TAU); g.fill(); };
    const calyx = (cx, cy, rr) => { g.strokeStyle = '#3d6a2a'; g.lineWidth = Math.max(0.6, rr * 0.18); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + seed; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * rr * 0.5, cy + Math.sin(a) * rr * 0.25); g.stroke(); } };
    switch (F.shape) {
      case 'round': ball(x, y, r, r * 0.92, c); sheen(x, y, r); calyx(x, y - r * 0.85, r); break;
      case 'oval': ball(x, y + r * 0.4, r * 0.6, r, c); sheen(x, y + r * 0.2, r * 0.6); calyx(x, y - r * 0.55, r * 0.7); break;
      case 'long': case 'bean': { const L = px * (F.shape === 'bean' ? 1 : 0.9), w = F.shape === 'bean' ? L * 0.08 : L * 0.11; pod(g, x, y, L, rip, (hash(seed, 3) - 0.5) * 0.5, c, w); break; }
      case 'lantern': { g.save(); g.translate(x, y); const w = r * 0.9, h = r * 1.3; g.beginPath(); g.moveTo(-w, 0); g.bezierCurveTo(-w * 1.2, h * 0.6, -w * 0.3, h * 1.05, 0, h * 1.25); g.bezierCurveTo(w * 0.3, h * 1.05, w * 1.2, h * 0.6, w, 0); g.quadraticCurveTo(0, -h * 0.25, -w, 0); const gr = g.createLinearGradient(-w, 0, w, 0); gr.addColorStop(0, rgb(shade(c, -0.35))); gr.addColorStop(0.4, rgb(shade(c, 0.3))); gr.addColorStop(1, rgb(shade(c, -0.4))); g.fillStyle = gr; g.fill(); g.strokeStyle = rgb(shade(c, -0.3), 0.6); g.lineWidth = 0.6; g.beginPath(); g.moveTo(-w * 0.3, h * 0.1); g.quadraticCurveTo(-w * 0.35, h * 0.7, 0, h * 1.2); g.stroke(); g.fillStyle = '#3f6b2c'; g.fillRect(-w * 0.25, -h * 0.2, w * 0.5, h * 0.15); g.restore(); break; }
      case 'bell': {
        g.save(); g.translate(x, y + r * 0.1); const w = r * 1.05, h = r * 1.25;
        const body = () => { g.beginPath(); g.moveTo(-w * 0.2, 0); g.bezierCurveTo(-w * 0.75, -h * 0.05, -w * 1.02, h * 0.25, -w * 0.92, h * 0.7); g.bezierCurveTo(-w * 0.86, h * 1.02, -w * 0.5, h * 1.08, -w * 0.3, h * 0.94); g.quadraticCurveTo(0, h * 1.12, w * 0.3, h * 0.94); g.bezierCurveTo(w * 0.5, h * 1.08, w * 0.86, h * 1.02, w * 0.92, h * 0.7); g.bezierCurveTo(w * 1.02, h * 0.25, w * 0.75, -h * 0.05, w * 0.2, 0); g.closePath(); };
        const gr = g.createLinearGradient(-w, 0, w, 0); gr.addColorStop(0, rgb(shade(c, -0.45))); gr.addColorStop(0.32, rgb(shade(c, 0.15))); gr.addColorStop(0.55, rgb(c)); gr.addColorStop(1, rgb(shade(c, -0.5)));
        body(); g.fillStyle = gr; g.fill();
        g.strokeStyle = rgb(shade(c, -0.4), 0.6); g.lineWidth = Math.max(0.6, w * 0.06); for (const k of [-0.32, 0.32]) { g.beginPath(); g.moveTo(k * w * 0.6, h * 0.08); g.quadraticCurveTo(k * w * 1.1, h * 0.55, k * w, h * 0.98); g.stroke(); }
        g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.ellipse(-w * 0.45, h * 0.35, w * 0.09, h * 0.24, 0.15, 0, TAU); g.fill();
        g.fillStyle = '#3f6b2c'; g.beginPath(); g.ellipse(0, h * 0.02, w * 0.32, h * 0.08, 0, 0, TAU); g.fill(); g.fillRect(-w * 0.08, -h * 0.3, w * 0.16, h * 0.3);
        g.restore(); break;
      }
      case 'berry': berry(g, x, y, r, rip, seed, c); break;
      case 'berry_round': case 'cherry': ball(x, y, r, r, c); sheen(x, y, r); break;
      case 'cuke': { g.save(); g.translate(x, y); g.rotate((hash(seed, 4) - 0.5) * 0.3); const L = px, w = L * 0.13; g.beginPath(); g.ellipse(0, L * 0.5, w, L * 0.5, 0, 0, TAU); const gr = g.createLinearGradient(-w, 0, w, 0); gr.addColorStop(0, rgb(shade(c, -0.4))); gr.addColorStop(0.45, rgb(shade(c, 0.25))); gr.addColorStop(1, rgb(shade(c, -0.45))); g.fillStyle = gr; g.fill(); g.fillStyle = rgb(shade(c, 0.5), 0.5); for (let i = 0; i < 10; i++) g.fillRect((hash(seed, i) - 0.5) * w * 1.4, L * hash(seed, i + 9), 1, 1); g.restore(); break; }
      case 'melon': { ball(x, y + r * 0.4, r, r * 0.95, c); g.strokeStyle = rgb(shade(c, 0.45), 0.5); g.lineWidth = 0.6; for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(x, y + r * 0.4, r * (0.2 + i * 0.14), r * 0.95, 0, 0, TAU); g.stroke(); } break; }
      case 'durian': case 'spikyball': { const rr = F.shape === 'durian' ? r : r * 0.8; ball(x, y + rr * 0.5, rr * 0.85, rr, c); g.fillStyle = rgb(shade(c, F.shape === 'durian' ? -0.3 : 0.1)); const n = F.shape === 'durian' ? 46 : 30; for (let i = 0; i < n; i++) { const a = hash(seed, i) * TAU, d = Math.sqrt(hash(seed, i + 50)), sx = x + Math.cos(a) * rr * 0.78 * d, sy = y + rr * 0.5 + Math.sin(a) * rr * 0.92 * d, sp = rr * (F.shape === 'durian' ? 0.12 : 0.18); g.beginPath(); g.moveTo(sx - sp * 0.5, sy); g.lineTo(sx + Math.cos(a) * sp * 0.6, sy + Math.sin(a) * sp * 0.6 - sp * 0.5); g.lineTo(sx + sp * 0.5, sy); g.fill(); } g.strokeStyle = '#4b3a24'; g.lineWidth = Math.max(1, rr * 0.08); g.beginPath(); g.moveTo(x, y - rr * 0.45); g.lineTo(x, y - rr * 0.9); g.stroke(); break; }
      case 'banana': { for (let k = 0; k < 9; k++) { const a = -0.9 + (k % 3) * 0.6, row = Math.floor(k / 3); g.save(); g.translate(x, y + row * r * 0.5); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(r * 0.9, -r * 0.1, r * 1.1, -r * 0.8); g.quadraticCurveTo(r * 0.7, -r * 0.05, 0, r * 0.18); g.closePath(); g.fillStyle = rgb(shade(c, (k % 2) * 0.1 - 0.05)); g.fill(); g.restore(); } break; }
      case 'pineapple': { ball(x, y + r * 0.6, r * 0.7, r, c); g.strokeStyle = rgb(shade(c, -0.4), 0.6); g.lineWidth = 0.7; for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(x + i * r * 0.2 - r * 0.4, y - r * 0.2); g.lineTo(x + i * r * 0.2 + r * 0.4, y + r * 1.5); g.moveTo(x + i * r * 0.2 + r * 0.4, y - r * 0.2); g.lineTo(x + i * r * 0.2 - r * 0.4, y + r * 1.5); g.stroke(); } for (let i = 0; i < 9; i++) strap(g, x, y - r * 0.3, (i - 4) * 0.25, r * 0.5, [70, 120, 70], 0, true); break; }
      case 'dragon': { ball(x, y + r * 0.6, r * 0.75, r, c); g.fillStyle = rgb(mix(c, [120, 180, 60], 0.5)); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.6, y + r * 0.6 + Math.sin(a) * r * 0.8, r * 0.3, r * 0.12, a + 0.8, 0, TAU); g.fill(); } break; }
      case 'fig': { g.save(); g.translate(x, y); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-r * 1.1, r * 0.6, -r * 0.9, r * 1.8, 0, r * 1.8); g.bezierCurveTo(r * 0.9, r * 1.8, r * 1.1, r * 0.6, 0, 0); const gr = g.createRadialGradient(-r * 0.3, r * 1.0, r * 0.1, 0, r * 1.2, r * 1.2); gr.addColorStop(0, rgb(shade(c, 0.3))); gr.addColorStop(1, rgb(shade(c, -0.4))); g.fillStyle = gr; g.fill(); g.restore(); break; }
      case 'cacao': { g.save(); g.translate(x, y); const w = r * 0.55, h = r * 1.1; g.beginPath(); g.ellipse(0, h, w, h, 0, 0, TAU); const gr = g.createLinearGradient(-w, 0, w, 0); gr.addColorStop(0, rgb(shade(c, -0.35))); gr.addColorStop(0.45, rgb(shade(c, 0.25))); gr.addColorStop(1, rgb(shade(c, -0.4))); g.fillStyle = gr; g.fill(); g.strokeStyle = rgb(shade(c, -0.35), 0.7); g.lineWidth = 0.7; for (const k of [-0.5, 0, 0.5]) { g.beginPath(); g.moveTo(k * w, 0.15 * h); g.quadraticCurveTo(k * w * 1.4, h, k * w, 1.85 * h); g.stroke(); } g.restore(); break; }
      case 'daisy': { const pet = F.color, n = 14; for (let i = 0; i < n; i++) { const a = i / n * TAU; g.fillStyle = rgb(shade(pet, (i % 2) * 0.05)); g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.35, r * 0.5, r * 0.15, a, 0, TAU); g.fill(); } g.fillStyle = pet[0] > 200 && pet[2] > 200 ? '#e8b923' : '#8a4b2a'; g.beginPath(); g.ellipse(x, y, r * 0.3, r * 0.22, 0, 0, TAU); g.fill(); break; }
      case 'spikelet': { for (let k = 0; k < 7; k++) { g.fillStyle = rgb(shade(F.color, -k * 0.03)); g.beginPath(); g.ellipse(x, y - k * r * 0.45, r * 0.22, r * 0.3, 0, 0, TAU); g.fill(); } break; }
      case 'capsule': { if (rip < 0.15) { const pet = F.color; for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.4; g.fillStyle = rgb(shade(pet, i % 2 ? 0.1 : -0.05), 0.95); g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.3, r * 0.75, r * 0.5, a, 0, TAU); g.fill(); } g.fillStyle = '#2a1c2a'; g.beginPath(); g.arc(x, y, r * 0.25, 0, TAU); g.fill(); } else { const cc = mix([140, 170, 130], [190, 170, 120], clamp((rip - 0.6) / 0.6, 0, 1)); ball(x, y, r * 0.75, r * 0.65, cc); g.fillStyle = rgb(shade(cc, -0.2)); g.beginPath(); g.ellipse(x, y - r * 0.65, r * 0.55, r * 0.14, 0, 0, TAU); g.fill(); } break; }
      default: ball(x, y, r, r, c);
    }
  }

  /* ---------- plant drawing ---------- */
  function leafColor(S, p, frac, top) {
    let c = S.morph.leafColor.slice(); if (p.ph && p.ph.fx && p.ph.fx.woolly) c = [128, 148, 122]; if (p.ph && p.ph.fx && p.ph.fx.leafC) c = p.ph.fx.leafC.slice();
    const lower = 1 - frac;
    const fade = (p.stage === 'flower' && S.yield.part === 'flower') ? clamp(p.stageH / (S.photo.flowerDays * 24) - 0.6, 0, 0.6) : 0;
    // N is mobile: oldest leaves go evenly pale-yellow first, the line climbs as it worsens
    const nReach = clamp(lower - (1 - SYM.n * 1.15), 0, 1) * 2.2, y = clamp(SYM.n * 0.6 * lower + nReach * 0.6 + lower * fade * 1.2, 0, 0.88), li = top && SYM.light ? clamp(SYM.light * 0.8, 0, 0.85) : 0, cold = SYM.cold ? SYM.cold * 0.3 * (0.4 + lower) : 0;
    const nights = S.id === 'cannabis_photo' && p.stage === 'flower' && G_coldNights ? 0.25 * frac : 0;
    const rest = (c, pat) => { // pat: the leaf without its fade, bleach and cold flush, which the 3D leaves paint as patterns (leafpaint.js)
      if (!pat) c = mix(c, [206, 198, 84], y);
      if (SYM.p) c = mix(c, [44, 74, 70], SYM.p * 0.45);                       // P: dark, dull blue-green
      if (SYM.salt) c = mix(c, [36, 84, 40], SYM.salt * 0.3);                  // excess feed: very dark glossy green first
      if (SYM.over) c = mix(c, [40, 70, 38], SYM.over * 0.3);                  // soggy: dark, heavy leaves
      if (SYM.wilt) c = mix(c, [120, 136, 80], SYM.wilt * 0.2);               // thirsty: dull, greyish
      if (cold && !pat) c = mix(c, [92, 52, 104], cold);                       // cold: purple cast
      if (li && !pat) c = mix(c, [238, 236, 196], li);                         // bleached tops
      if (p.health < 60) c = mix(c, [130, 120, 70], (60 - p.health) / 100);
      if (p.health <= 0) c = [120, 98, 60];
      return nights && !pat ? mix(c, [90, 50, 110], nights) : c; };
    const c0 = c; c = rest(c0, false); c.pat = { c: rest(c0, true), y, l: li, cold: Math.min(1, (cold + nights) * 1.8) };
    c.frac = frac;
    return c;
  }
  function computeSym(p, S) {
    const env = SIM.stageEnv(p), st = p.st, ramp = (v, a, b) => clamp((a - v) / (a - b), 0, 1);
    const ec = SIM.rzEC(p), lim = env.ec[1] * 1.5 + 0.3, wf = p.rz && p.rz.cap ? p.rz.water / p.rz.cap : 0.5;
    const pp = p.lit ? p.ppfd / env.ppfd[2] : 0;
    SYM = {
      n: ramp(st.n, 0.96, 0.55), p: ramp(st.p, 0.95, 0.55), k: ramp(st.k, 0.95, 0.55), ca: ramp(st.ca, 0.95, 0.55),
      salt: p.rz && p.rz.water > 0.3 ? clamp((ec - env.ec[1] * 1.15) / (lim * 1.4 - env.ec[1] * 1.15), 0, 1) : 0,
      heat: p.leafT != null ? clamp((p.leafT - (env.temp[2] - 1.5)) / 5, 0, 1) : 0,
      cold: p.leafT != null ? clamp((env.temp[0] + 1 - p.leafT) / 6, 0, 1) : 0,
      light: clamp((pp - 0.85) / 0.5 + (p.lit && p.dist < 10 ? 0.8 : 0), 0, 1),
      wilt: p.mk === 'hydro' ? clamp((0.15 - wf) / 0.1, 0, 1) : clamp((0.32 - wf) / 0.22, 0, 1),
      over: clamp(((p.wetH || 0) - 24) / 60, 0, 1),
      pm: clamp((p.pm - 0.35) / 1.4, 0, 1),
    };
    if (p.health <= 0) for (const k in SYM) SYM[k] = 0;
    return SYM;
  }
  function symSig(p, S) { const o = computeSym(p, S); return Object.keys(o).map(k => Math.round(o[k] * 8)).join(''); }
  let G_coldNights = false, G_hour = 0;

  function drawPlant(g, p, S, s, cx, base) {
    const R = (k, i) => hash(p.id * 97 + k, i);
    const H = p.height * s, nodes = Math.max(1, p.nodes);
    const drought = p.stress.drought ? clamp(p.stress.drought, 0, 1) : 0;
    computeSym(p, S); LEAFN = 0;
    const droop = clamp(drought * 0.9 + SYM.wilt * 0.9 + (p.stress.overwater || 0) * 1.2 + SYM.over * 0.5 + (p.health < 40 ? 0.4 : 0) - SYM.heat * 0.35, -0.4, 1.2);
    const burn = clamp((p.stress.salt || 0) * 0.8 + SYM.salt * 0.75 + SYM.k * 0.25, 0, 1);
    const sizeK = clamp(Math.pow(p.biomass, 0.18) / 2.6, 0.25, 1.15);
    const leafSz = (S.morph.leaf === 'palmate' ? 15 : S.morph.leaf === 'pinnate' ? 17 : S.morph.leaf === 'rosette' ? 13 : S.morph.leaf === 'trifoliate' ? 10 : S.morph.leaf === 'lobed' ? 14 : S.morph.leaf === 'paddle' ? 18 : S.morph.leaf === 'strap' ? 14 : S.morph.leaf === 'cactus' ? 14 : S.morph.leaf === 'fern' ? 11 : 9) * s * sizeK * (S.morph.tree ? 0.8 : 1);
    let stemCol = S.morph.tree ? [104, 84, 62] : S.morph.leaf === 'palmate' ? [96, 128, 60] : [86, 120, 58];
    if (!S.morph.tree) stemCol = mix(stemCol, [118, 52, 92], clamp(SYM.p * 0.6 + SYM.cold * 0.5, 0, 0.7)); // purple stems / petioles
    const items = []; // deferred leaves for depth sort
    const flowers = [], overlays = [];
    const blooming = p.stage === 'flower' || p.stage === 'fruit' || p.stage === 'stretch' || p.stage === 'bolt';
    const t = S.yield.part === 'flower' && p.stage === 'flower' ? p.stageH / (S.photo.flowerDays * 24) : 0;

    const stem = (x0, y0, x1, y1, w, bend) => {
      g.strokeStyle = rgb(stemCol); g.lineWidth = Math.max(1, w); g.lineCap = 'round';
      g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + bend, (y0 + y1) / 2, x1, y1); g.stroke();
      g.strokeStyle = rgb(shade(stemCol, 0.3), 0.6); g.lineWidth = Math.max(0.5, w * 0.3);
      g.beginPath(); g.moveTo(x0 - w * 0.2, y0); g.quadraticCurveTo((x0 + x1) / 2 + bend - w * 0.2, (y0 + y1) / 2, x1 - w * 0.2, y1); g.stroke();
    };

    if (S.morph.phyllo === 'tray') {
      const n = 70, w = 28 * s, hh = Math.max(2 * s, H);
      for (let i = 0; i < n; i++) {
        const x = cx + (R(1, i) - 0.5) * w, hgt = hh * (0.75 + R(2, i) * 0.4), lean = (R(3, i) - 0.5) * 3 * s;
        const col = leafColor(S, p, 1, true);
        items.push({ z: R(4, i), f: () => {
          g.strokeStyle = rgb(mix(col, [230, 230, 200], 0.55)); g.lineWidth = Math.max(0.6, 0.35 * s);
          g.beginPath(); g.moveTo(x, base); g.quadraticCurveTo(x + lean * 0.3, base - hgt * 0.5, x + lean, base - hgt); g.stroke();
          const cs = (1.6 + Math.min(1.5, p.biomass * 0.3)) * s;
          for (const sd of [-1, 1]) { g.fillStyle = rgb(shade(col, sd * 0.06)); g.beginPath(); g.ellipse(x + lean + sd * cs * 0.6, base - hgt, cs * 0.7, cs * 0.38, sd * 0.4, 0, TAU); g.fill(); }
        } });
      }
    } else if (S.morph.phyllo === 'rosette' && S.morph.leaf !== 'rosette' && S.morph.leaf !== 'trifoliate') {
      const n = Math.min(20, 3 + nodes * 1.3);
      for (let i = 0; i < n; i++) {
        const frac = i / n, a = (R(1, i) - 0.5) * (S.morph.leaf === 'strap' ? 1.6 : 2.4);
        const sz = leafSz * (0.6 + Math.min(1, p.biomass / 20) * 0.6) * (0.75 + R(2, i) * 0.4) * (S.morph.leaf === 'paddle' ? 1 : 0.9);
        items.push({ z: R(3, i), f: () => leafAt(g, S, cx + a * 2 * s, base - (S.morph.leaf === 'paddle' ? H * 0.5 * frac : 0), a, sz, leafColor(S, p, frac, frac > 0.7), burn, droop, 6) });
      }
      if (S.morph.leaf === 'paddle') stem(cx, base, cx, base - H * 0.55, Math.max(3, Math.pow(p.biomass, 0.33) * 1.4 * s), 0);
      if ((p.stage === 'fruit' || p.stage === 'flower') && S.morph.fruit) {
        const F = S.morph.fruit, px = F.size * s * (p.stage === 'fruit' ? 0.6 + Math.min(1, p.ripe) * 0.4 : 0.4);
        flowers.push(() => fruitShape(g, cx + 4 * s, base - H * (S.morph.leaf === 'paddle' ? 0.55 : 0.3), F, px, p.stage === 'fruit' ? p.ripe : 0.05, p.id));
      }
    } else if (S.morph.phyllo === 'rosette') {
      // lettuce / strawberry crown
      if (S.morph.leaf === 'rosette') {
        const n = Math.min(26, 4 + nodes), headR = Math.min(40, 6 + Math.pow(p.yieldMass, 0.45) * 7) * s;
        const bolt = p.stage === 'bolt';
        if (bolt) stem(cx, base, cx, base - H * 0.9, 3 * s, 0);
        for (let i = 0; i < n; i++) {
          const frac = i / n, a = (R(1, i) - 0.5) * 2.6 * (1 - frac * 0.6);
          const sz = headR * (1.25 - frac * 0.6) * (0.85 + R(2, i) * 0.3);
          const yy = bolt ? base - H * frac * 0.85 : base - headR * 0.15 * frac;
          items.push({ z: frac, f: () => (CURF = frac, LEAFN++, rosetteLeaf)(g, cx + a * headR * 0.15, yy, a, sz, leafColor(S, p, frac, frac > 0.8), p.tipburn * (frac > 0.5 ? 1 : 0.3)) });
        }
      } else {
        const n = Math.min(18, 2 + nodes * 1.4);
        for (let i = 0; i < n; i++) {
          const frac = i / n, a = (R(1, i) - 0.5) * 2.4;
          const sz = (8 + p.height * 0.5) * s * (0.7 + R(2, i) * 0.4) * sizeK;
          items.push({ z: R(3, i), f: () => (CURF = frac, LEAFN++, trifoliate)(g, cx, base - 2 * s, a * (1 + droop * 0.3), sz, leafColor(S, p, frac, true), burn) });
        }
        if (p.stage === 'flower' || p.stage === 'fruit') {
          const nf = Math.min(10, 2 + Math.round(p.biomass / 2));
          for (let i = 0; i < nf; i++) {
            const a = (R(5, i) - 0.5) * 2.2, d = (14 + R(6, i) * 10) * s * sizeK;
            const x = cx + Math.sin(a) * d * 1.3, y = base - 4 * s - Math.cos(a) * d * 0.5 + (p.stage === 'fruit' ? d * 0.6 : 0);
            flowers.push(() => {
              g.strokeStyle = rgb(stemCol); g.lineWidth = Math.max(0.6, s * 0.4); g.beginPath(); g.moveTo(cx, base - 3 * s); g.quadraticCurveTo(x, y - d * 0.6, x, y); g.stroke();
              if (p.stage === 'fruit' && i < Math.ceil(nf * p.fruitSet)) { const F = S.morph.fruit || { shape: 'berry', size: 3, color: [200, 22, 34] }; fruitShape(g, x, y + 2 * s, F, F.size * s * (0.5 + Math.min(1, p.ripe) * 0.5) * 1.3, p.ripe, p.id + i); }
              else smallFlower(g, x, y, 2.4 * s, 'rgba(250,250,245,0.95)', 5);
            });
          }
        }
      }
    } else {
      // stemmed plants. Plant architecture follows the training actually done:
      // untrained = apical-dominant "christmas tree"; topped/FIM = 2/4/3-4 equal mains from a split;
      // mainline = 8 even colas off a low manifold; LST = branches tied out flat then turning up;
      // SCROG = many tops spread flat at the net; supercrop = kinked knuckle with the top laid over;
      // lollipop / pruning = bare lower stems; defoliation = fewer fan leaves.
      const T = p.train, palm = S.morph.leaf === 'palmate';
      const lst = !!T.lst, scrog = !!T.scrog, m8 = !!T.mainline;
      const pruneL = p.prune == null ? 1 : p.prune;
      const defolRecent = G_hour - (T.defolH || -9999) < 24 * 14;
      const bareBelow = Math.max(T.lollipop ? 0.38 : 0, m8 ? 0.2 : 0, pruneL === 2 ? 0.3 : pruneL === 3 ? 0.4 : 0);
      let mains = 1;
      if (m8) mains = 8;
      else {
        mains = Math.pow(2, Math.min(3, T.topped || 0));
        if (T.fim) mains = Math.min(8, mains * 3);
        if (!palm) mains = Math.max(mains, Math.min(8, Math.round(p.colas || 1)));
      }
      if (scrog) mains = Math.min(12, Math.max(mains * 2, 6));
      const trained = mains > 1 || lst || scrog;
      const width = H * (scrog ? 1.45 : lst ? 1.2 : m8 ? 0.95 : mains > 1 ? 0.62 : 0.45);
      const sc1 = T.supercrop && mains === 1 && !lst; // single-stem supercrop: kinked trunk, top laid over
      const splitY = base - H * (scrog ? 0.1 : lst ? 0.13 : m8 ? 0.16 : mains > 1 ? 0.34 : sc1 ? 0.72 : 1);
      const stemW = Math.max(1.2, Math.pow(p.biomass, 0.33) * 0.9 * s);
      const flop = p.flopped && !T.staked;
      const bz = (P, t) => { const u = 1 - t; return [u * u * u * P[0] + 3 * u * u * t * P[2] + 3 * u * t * t * P[4] + t * t * t * P[6], u * u * u * P[1] + 3 * u * u * t * P[3] + 3 * u * t * t * P[5] + t * t * t * P[7]]; };
      const stemC = (P, w) => {
        g.lineCap = 'round';
        g.strokeStyle = rgb(shade(stemCol, -0.25)); g.lineWidth = Math.max(1, w * 1.12); g.beginPath(); g.moveTo(P[0], P[1]); g.bezierCurveTo(P[2], P[3], P[4], P[5], P[6], P[7]); g.stroke();
        g.strokeStyle = rgb(stemCol); g.lineWidth = Math.max(0.8, w); g.stroke();
        g.strokeStyle = rgb(shade(stemCol, 0.35), 0.55); g.lineWidth = Math.max(0.4, w * 0.28); g.beginPath(); g.moveTo(P[0] - w * 0.2, P[1]); g.bezierCurveTo(P[2] - w * 0.2, P[3], P[4] - w * 0.2, P[5], P[6] - w * 0.2, P[7]); g.stroke();
      };
      const tie = (x, y) => { g.fillStyle = '#2f8a3e'; g.beginPath(); g.ellipse(x, y, 2.2 * s, 1.1 * s, 0.3, 0, TAU); g.fill(); g.strokeStyle = 'rgba(30,90,40,0.8)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (x > cx ? 1 : -1) * 4 * s, base - 1); g.stroke(); };
      const knuckle = (x, y, w) => { const gr = g.createRadialGradient(x - w * 0.4, y - w * 0.4, w * 0.1, x, y, w * 1.3); gr.addColorStop(0, rgb(shade(stemCol, 0.12))); gr.addColorStop(1, rgb(shade(stemCol, -0.3))); g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, w * 1.15, w * 0.9, 0.3, 0, TAU); g.fill(); g.strokeStyle = 'rgba(70,52,30,0.75)'; g.lineWidth = Math.max(0.6, w * 0.18); g.beginPath(); g.moveTo(x - w * 0.8, y - w * 0.15); g.quadraticCurveTo(x, y + w * 0.25, x + w * 0.8, y + w * 0.05); g.stroke(); };

      // trunk
      stemC([cx, base, cx, base - (base - splitY) * 0.3, cx, base - (base - splitY) * 0.7, cx, splitY], stemW);
      if (m8) { g.fillStyle = rgb(shade(stemCol, -0.1)); g.beginPath(); g.ellipse(cx, splitY, stemW * 1.6, stemW * 0.9, 0, 0, TAU); g.fill(); }
      const tips = [];
      for (let m = 0; m < mains; m++) {
        const off = mains === 1 ? 0 : (m / (mains - 1) - 0.5);
        let tx = cx + off * width + (R(7, m) - 0.5) * 4 * s;
        let ty = base - H * (trained ? (scrog || lst || m8 ? 0.97 + (R(17, m) - 0.5) * 0.04 : 1 - Math.abs(off) * 0.1) : 1);
        let P;
        if (mains === 1 && !lst) P = [cx, splitY, cx, splitY, cx, splitY, cx, splitY];
        else if (lst || scrog) P = [cx, splitY, cx + off * width * 0.95, splitY + 1.5 * s, tx, splitY - (splitY - ty) * 0.12, tx, ty];
        else if (m8) P = [cx, splitY, cx + off * width * 0.7, splitY - 2 * s, tx, splitY - (splitY - ty) * 0.25, tx, ty];
        else P = [cx, splitY, cx + off * width * 0.35, splitY - (splitY - ty) * 0.3, tx, ty + (splitY - ty) * 0.45, tx, ty];
        let kn = null;
        if (sc1) {
          const dir = R(18, 0) > 0.5 ? 1 : -1;
          kn = [cx, splitY];
          tips.push({ P: [cx, splitY, cx + dir * H * 0.14, splitY - 1 * s, cx + dir * H * 0.26, splitY - H * 0.03, cx + dir * H * 0.26, base - H * 0.92], main: true, sub: true });
        } else if (T.supercrop && (m % 2 === 0)) {
          // bent over at ~70% height: the top lies sideways then turns back up toward the light
          const dir = off === 0 ? (R(18, m) > 0.5 ? 1 : -1) : Math.sign(off);
          const ky = lerp(P[1], ty, 0.72), kx = lerp(P[0], tx, 0.72);
          kn = [kx, ky];
          ty = ky - H * 0.05; tx = kx + dir * H * 0.22;
          P = [P[0], P[1], P[2], P[3], kx, ky + 3 * s, kx, ky];
          tips.push({ P: [kx, ky, kx + dir * H * 0.12, ky + 1 * s, tx, ky, tx, ty], main: true, kn: null, sub: true });
        }
        if (flop && p.stage === 'flower') { const d = off === 0 ? 1 : Math.sign(off); P[6] += d * H * 0.12; P[7] += H * 0.1; P[4] += d * H * 0.1; }
        tips.push({ P, main: true, kn, tie: (lst || scrog) && mains > 1 ? bz(P, 0.35) : null });
      }
      // side branches (apical dominance: lower = longer). Mainlined plants are stripped below the hub.
      const nb = m8 || scrog ? 0 : Math.min(nodes - 1, palm ? 14 : 8) + (pruneL === 0 ? 3 : 0);
      const brScale = (S.morph.branchiness || 0.5) * (S.id === 'tomato_cherry' && p.train.suckerH > 0 && p.ageH - p.train.suckerH < 24 * 8 ? 0.2 : 1);
      const trunkTop = mains === 1 && !lst && !sc1 ? base - H : splitY;
      for (let i = 1; i <= nb && brScale > 0.05; i++) {
        const frac = i / (nb + 1);
        if (frac < bareBelow) continue;
        const y0 = lerp(base, mains === 1 && !lst ? base - H * 0.92 : splitY - (splitY - (base - H)) * 0.5, frac);
        const side = (i % 2 ? 1 : -1) * (S.morph.phyllo === 'opposite' && i % 4 > 1 ? -1 : 1);
        const len = H * (0.5 * (1 - frac) + 0.1) * brScale * (lst ? 1.15 : 1) * (pruneL === 0 && i > nb - 3 ? 0.5 : 1);
        let x1, y1, P;
        if (lst) { // tied-down side branches turn up into the canopy
          x1 = cx + side * Math.min(width * 0.5, len * 1.1); y1 = lerp(base - H * 0.85, y0, 0.25);
          P = [cx, y0, cx + side * len * 0.8, y0 + 1 * s, x1, y0 - (y0 - y1) * 0.2, x1, y1];
        } else {
          const ang = side * (0.55 + R(8, i) * 0.25);
          x1 = cx + Math.sin(ang) * len; y1 = y0 - Math.cos(ang) * len;
          P = [cx, y0, cx + (x1 - cx) * 0.45, y0 - (y0 - y1) * 0.15, x1 - side * len * 0.1, y1 + len * 0.15, x1, y1];
        }
        tips.push({ P, main: false, frac, w: Math.max(0.8, Math.pow(p.biomass, 0.28) * 0.5 * s * (1 - frac)), tie: lst ? bz(P, 0.4) : null });
      }
      for (const tp of tips) {
        if (!tp.P || (tp.P[0] === tp.P[6] && tp.P[1] === tp.P[7])) continue;
        stemC(tp.P, tp.w || (tp.sub ? stemW * 0.5 : mains > 1 ? Math.max(1, Math.pow(p.biomass, 0.3) * 0.6 * s) : stemW));
        if (tp.kn) { const k = tp.kn; overlays.push(() => knuckle(k[0], k[1], stemW * 0.75)); }
        if (tp.tie) { const k = tp.tie; overlays.push(() => tie(k[0], k[1])); }
      }
      if (scrog) { // the net itself, at canopy height
        const ny = base - H * 0.86;
        g.strokeStyle = 'rgba(235,235,225,0.55)'; g.lineWidth = 0.7;
        for (let x = cx - width * 0.62; x <= cx + width * 0.62; x += 8 * s) { g.beginPath(); g.moveTo(x, ny - 2.5 * s); g.lineTo(x + 3 * s, ny + 2.5 * s); g.stroke(); }
        g.beginPath(); g.moveTo(cx - width * 0.62, ny); g.lineTo(cx + width * 0.62, ny); g.stroke();
      }
      // fan leaves along the trunk
      const fanSkip = (k) => (defolRecent && R(31, k) < 0.4) || (pruneL === 3 && R(32, k) < 0.5) || (pruneL === 2 && R(33, k) < 0.2);
      for (let i = 0; i < nodes; i++) {
        const frac = (i + 0.5) / nodes, yy = lerp(base, trunkTop, frac * 0.98);
        if (frac < bareBelow) continue;
        const pairs = S.morph.phyllo === 'opposite' ? [-1, 1] : [i % 2 ? 1 : -1];
        for (const sd of pairs) {
          if (fanSkip(i * 2 + sd)) continue;
          const rot = sd * ((S.morph.leaf === 'ovate' ? 1.35 : 1.05) + droop * 0.6 + (R(9, i * 2 + sd) - 0.5) * 0.4) + (S.morph.phyllo === 'opposite' && i % 2 ? 0.25 * sd : 0);
          const sz = leafSz * (0.55 + Math.min(1, i / 4) * 0.55) * (1 - frac * 0.25) * (0.9 + R(10, i) * 0.2);
          const col = leafColor(S, p, frac, frac > 0.8);
          if (p.stage === 'flower' && S.yield.part === 'flower' && frac < 0.25 && t > 0.7) continue; // dropped fans
          items.push({ z: R(11, i * 3 + sd), f: () => leafAt(g, S, cx, yy, rot, sz, col, burn, droop, i) });
        }
      }
      // leaves along branches and tip clusters
      tips.forEach((tp, ti) => {
        const P = tp.P, n = tp.main ? 3 : 2;
        if (P[0] === P[6] && P[1] === P[7] && !tp.main) return;
        const single = P[0] === P[6] && P[1] === P[7];
        if (single && tp.kn) return;
        for (let k = 1; k <= (single ? 0 : n); k++) {
          const tt = k / (n + 0.4), [x, y] = bz(P, tt), [x2, y2] = bz(P, Math.min(1, tt + 0.05));
          for (const sd of [-1, 1]) {
            if (fanSkip(100 + ti * 10 + k * 2 + sd)) continue;
            const rot = Math.atan2(x2 - x, y - y2) + sd * (0.9 + droop * 0.5);
            const sz = leafSz * (tp.main ? 0.75 : 0.6) * (1 - tt * 0.3) * (pruneL === 0 ? 1.05 : 1);
            const col = leafColor(S, p, 0.6 + tt * 0.4, true);
            items.push({ z: 0.5 + R(12, k + ti * 7) * 0.5, f: () => leafAt(g, S, x, y, rot, sz, col, burn, droop, 6) });
          }
        }
        const tx = single ? cx : P[6], ty = single ? base - H : P[7];
        tp.x = tx; tp.y = ty; tp.x0 = single ? cx : bz(P, 0.6)[0]; tp.y0 = single ? base - H * 0.6 : bz(P, 0.6)[1];
        items.push({ z: 0.95, f: () => leafAt(g, S, tx, ty + 2 * s, (R(13, ti) - 0.5) * 0.5, leafSz * 0.45, leafColor(S, p, 1, true), burn * 0.5, 0, 3) });
      });
      if (mains === 1 && !lst && !sc1) { const tp = tips[0]; tp.x = cx; tp.y = base - H; tp.x0 = cx; tp.y0 = base - H * 0.6; }
      for (const tp of tips) if (tp.x == null) { tp.x = tp.P[6]; tp.y = tp.P[7]; tp.x0 = tp.P[0]; tp.y0 = tp.P[1]; }
      // supercropped mains continue from the knuckle: drop the pre-bend stub as a bud site
      for (let i = tips.length - 1; i >= 0; i--) if (tips[i].kn) tips.splice(i, 1);
      // flowers / fruit
      if (blooming && (S.morph.flower === 'cola' || S.morph.flower === 'cone')) {
        const share = Math.max(0.1, p.yieldMass);
        tips.forEach((tp, j) => {
          const w = tp.main ? 1 : clamp(1 - tp.frac * 1.2, 0.2, 0.7);
          const len = clamp(Math.pow(share / tips.length, 0.42) * 7.5 * s * w * (p.stage === 'stretch' ? 0.4 : 1), 2 * s, H * 0.45);
          const wid = clamp(len * 0.36, 2 * s, 12 * s);
          const ang = Math.atan2(tp.x - tp.x0, tp.y0 - tp.y) * 0.5;
          flowers.push(() => S.morph.flower === 'cone' ? hopCones(g, tp.x, tp.y + 4 * s, wid, clamp(t, 0, 1.3), p.id * 13 + j) : cola(g, tp.x, tp.y + len * 0.65, len, wid, clamp(t, 0, 1.3), p.id * 13 + j, ang));
        });
      }
      if (blooming && S.lifecycle === 'fruiting' && S.morph.fruit) {
        const F = S.morph.fruit, fruiting = p.stage === 'fruit';
        const unitG = clamp(0.35 * Math.pow(F.size, 2.3), 0.4, 2500);
        const count = fruiting ? clamp(Math.round(p.yieldMass * S.yield.fresh / unitG), 1, F.size > 12 ? 4 : 30) : Math.min(10, 3 + tips.length);
        const hangs = !/daisy|spikelet|capsule/.test(F.shape);
        for (let i = 0; i < count; i++) {
          const tp = tips[i % tips.length], tt = hangs ? 0.3 + R(14, i) * 0.6 : 1;
          const x = lerp(tp.x0, tp.x, tt) + (hangs ? (R(15, i) - 0.5) * 14 * s : 0), y = lerp(tp.y0, tp.y, tt) + (hangs ? 6 * s : -2 * s);
          const rip = clamp(p.ripe * (0.75 + R(16, i) * 0.5), 0, 1.2);
          flowers.push(() => {
            if (!fruiting && hangs) { smallFlower(g, x, y, 2.2 * s, S.family === 'Solanaceae' && S.id.includes('tomato') ? '#f2d43c' : S.family === 'Cucurbitaceae' ? '#f4c430' : S.id.includes('eggplant') ? '#a98bd6' : '#f4f2ea', S.id.includes('tomato') ? 6 : 5); return; }
            if (hangs) { g.strokeStyle = 'rgba(70,100,50,0.9)'; g.lineWidth = Math.max(0.5, s * 0.35); g.beginPath(); g.moveTo(x, y - 4 * s); g.lineTo(x, y); g.stroke(); }
            fruitShape(g, x, y, F, F.size * s * (fruiting ? 0.45 + Math.min(1, p.ripe) * 0.55 : 0.6), fruiting ? rip : 0.05, p.id * 7 + i);
          });
        }
      }
      if (blooming && S.morph.flower === 'spike') {
        tips.forEach((tp, j) => flowers.push(() => {
          for (let k = 0; k < 6; k++) { const y = tp.y - k * 2.6 * s; g.fillStyle = 'rgba(248,246,240,0.95)'; for (const d of [-1, 1]) { g.beginPath(); g.ellipse(tp.x + d * 1.6 * s, y, 1.4 * s, 0.9 * s, 0, 0, TAU); g.fill(); } }
          g.strokeStyle = rgb(stemCol); g.lineWidth = s * 0.5; g.beginPath(); g.moveTo(tp.x, tp.y + 2 * s); g.lineTo(tp.x, tp.y - 16 * s); g.stroke();
        }));
      }
    }
    if (S.morph.root && p.yieldMass > 0.3) {
      const Rt = S.morph.root, rr = clamp(Math.pow(p.yieldMass / S.photo.harvestMass, 0.5), 0.2, 1.4) * Rt.size * s * 0.5;
      const gr = g.createRadialGradient(cx - rr * 0.3, base - rr * 0.4, rr * 0.1, cx, base, rr * 1.2);
      gr.addColorStop(0, rgb(shade(Rt.color, 0.35))); gr.addColorStop(1, rgb(shade(Rt.color, -0.35)));
      g.fillStyle = gr; g.beginPath();
      if (Rt.shape === 'bulb') g.ellipse(cx, base - rr * 0.35, rr * 1.1, rr * 0.75, 0, Math.PI, 0);
      else if (Rt.shape === 'rhizome') { for (let k = -1; k <= 1; k++) { g.moveTo(cx + k * rr, base); g.ellipse(cx + k * rr, base - rr * 0.2, rr * 0.7, rr * 0.35, k * 0.3, 0, TAU); } }
      else g.ellipse(cx, base - rr * 0.25, rr * (Rt.shape === 'long' ? 0.55 : 0.9), rr * 0.5, 0, Math.PI, 0);
      g.fill();
    }
    items.sort((a, b) => a.z - b.z);
    const half = Math.floor(items.length * 0.45);
    for (let i = 0; i < half; i++) items[i].f();
    for (const f of flowers) f();
    for (let i = half; i < items.length; i++) items[i].f();
    for (const f of overlays) f();
    // canopy light: sun-side highlight on top, ambient occlusion low and inside the canopy
    if (H > 6 * s) {
      g.save(); g.globalCompositeOperation = 'source-atop';
      const lg = g.createLinearGradient(0, base - H - 15 * s, 0, base);
      lg.addColorStop(0, 'rgba(255,248,230,0.12)'); lg.addColorStop(0.4, 'rgba(0,0,0,0)'); lg.addColorStop(1, 'rgba(0,14,6,0.42)');
      g.fillStyle = lg; g.fillRect(0, 0, g.canvas.width, g.canvas.height);
      const rg = g.createRadialGradient(cx - H * 0.15, base - H * 0.75, H * 0.05, cx, base - H * 0.5, H * 1.05);
      rg.addColorStop(0, 'rgba(0,0,0,0)'); rg.addColorStop(1, 'rgba(0,8,4,0.3)');
      g.fillStyle = rg; g.fillRect(0, 0, g.canvas.width, g.canvas.height);
      g.restore();
    }
    if (p.pm > 1.5) { g.fillStyle = `rgba(240,240,235,${clamp((p.pm - 1.5) * 0.15, 0, 0.2)})`; g.globalCompositeOperation = 'source-atop'; g.fillRect(0, 0, g.canvas.width, g.canvas.height); g.globalCompositeOperation = 'source-over'; }
  }
  function leafAt(g, S, x, y, rot, sz, col, burn, droop, idx) {
    const L = S.morph.leaf;
    CURF = col.frac == null ? 0.6 : col.frac; LEAFN++;
    if (L === 'palmate') palmate(g, x, y, rot, sz, idx < 1 ? 1 : idx < 2 ? 3 : idx < 4 ? 5 : idx < 6 ? 7 : 9, col, burn, droop);
    else if (L === 'pinnate') pinnate(g, x, y, rot, sz, col, burn, droop);
    else if (L === 'ovate') ovate(g, x, y, rot, sz * (S.id === 'basil_genovese' ? 1.1 : 1), col, burn, true, S.id === 'basil_genovese' ? 1.2 : 0.8);
    else if (L === 'trifoliate') trifoliate(g, x, y, rot, sz, col, burn);
    else if (L === 'lobed') lobed(g, x, y, rot, sz * 1.1, col, burn, droop);
    else if (L === 'strap') strap(g, x, y, rot, sz, col, burn, S.id.includes('aloe') || S.id.includes('pineapple'));
    else if (L === 'fern') fern(g, x, y, rot, sz, col, burn);
    else if (L === 'paddle') paddle(g, x, y, rot, sz, col, burn);
    else if (L === 'cactus') cactusSeg(g, x, y, rot, sz, col);
    else rosetteLeaf(g, x, y, rot, sz, col, burn);
  }

  const cache = new Map();
  function lookKey(p, S) { return [Math.floor(p.ageH / 4), p.stage, Math.round(p.health / 8), Math.round(p.height), JSON.stringify(p.train), p.prune, p.flopped, Math.floor((G_hour - (p.train.defolH || -9999)) / 24 / 14), p.colas, Object.keys(p.stress).join(), symSig(p, S), p.harvests, (p.sexShown ? p.sex : '') + (p.reversed ? 'r' : '') + Math.round((p.seeded || 0) * 10)].join('|'); }
  function plantSprite(p, S, s, dpr) {
    const key = [Math.floor(p.ageH / 4), p.stage, Math.round(p.health / 8), Math.round(p.height), JSON.stringify(p.train), p.prune, p.flopped, Math.floor((G_hour - (p.train.defolH || -9999)) / 24 / 14), p.colas, Math.round(s * 100), dpr, Object.keys(p.stress).join(), symSig(p, S), p.harvests, (p.sexShown ? p.sex : '') + (p.reversed ? 'r' : '') + Math.round((p.seeded || 0) * 10)].join('|');
    const c = cache.get(p.id);
    if (c && c.key === key) return c;
    const P3 = window.PLANT3D && PLANT3D.ok && !render.flat;
    const now = performance.now();
    // realistic rebuilds are costly: at most one per frame, ~3 a second overall, and each plant at most every 1.2 s
    if (P3 && c && c.p3 && (render.p3Budget <= 0 || now - (render.p3Last || 0) < 300 || now - c.t < 1200)) return c;
    const w = Math.ceil(Math.max(120, p.height * 2.4 + 80) * s), h = Math.ceil((p.height + 60) * s);
    const cv = (c && c.cv) || document.createElement('canvas');
    if (P3) {
      render.p3Budget--;
      const padB = Math.ceil(14 * s), hh = h + padB;
      try {
        const img = PLANT3D.sprite(p, S, s, dpr, w, hh, padB);
        cv.width = img.width; cv.height = img.height; const g3 = cv.getContext('2d'); g3.setTransform(1, 0, 0, 1, 0, 0); g3.clearRect(0, 0, cv.width, cv.height); g3.drawImage(img, 0, 0);
        render.p3Last = performance.now();
        render.flatFails = 0;
        const out = { key, cv, w, h: hh, pad: padB, p3: true, t: render.p3Last };
        cache.set(p.id, out); return out;
      } catch (e) { console.warn('3D plant failed, flat art for a moment', e); render.flat = true; render.flatAt = performance.now(); render.flatFails = (render.flatFails || 0) + 1; }
    }
    cv.width = Math.min(4096, w * dpr); cv.height = Math.min(4096, h * dpr);
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    drawPlant(g, p, S, s, w / 2, h - 2);
    const out = { key, cv, w, h };
    cache.set(p.id, out);
    return out;
  }

  /* ---------- scene ---------- */
  function geom(W, H, G) {
    const NS = SIM.slots(G), TH = SIM.tent(G).h;
    const fx0 = 0, fx1 = W, ftop = 0, fbot = H;
    const inset = Math.min(W, H) * 0.16;
    const bx0 = inset, bx1 = W - inset, btop = H * 0.07, bbot = H * 0.8;
    const t = 0.32; // depth of pot row
    const floorY = lerp(fbot, bbot, t), ceilY = lerp(ftop, btop, t);
    const rowX0 = lerp(fx0, bx0, t), rowX1 = lerp(fx1, bx1, t);
    const s = Math.min((floorY - ceilY) / TH, (rowX1 - rowX0) * 0.8 / (Math.max(3, NS) * 42));
    return { fx0, fx1, ftop, fbot, bx0, bx1, btop, bbot, floorY, ceilY, rowX0, rowX1, s, ns: NS, th: TH };
  }
  function slotX(gm, i) { const pad = (gm.rowX1 - gm.rowX0) * 0.1; return gm.rowX0 + pad + (gm.rowX1 - gm.rowX0 - pad * 2) * (i + 0.5) / gm.ns; }

  function drawTent(g, gm, W, H, G) {
    // back wall
    g.save();
    g.fillStyle = g.createPattern(mylar, 'repeat'); g.fillRect(gm.bx0, gm.btop, gm.bx1 - gm.bx0, gm.bbot - gm.btop);
    let gr = g.createLinearGradient(0, gm.btop, 0, gm.bbot); gr.addColorStop(0, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0.25)');
    g.fillStyle = gr; g.fillRect(gm.bx0, gm.btop, gm.bx1 - gm.bx0, gm.bbot - gm.btop);
    // side walls
    const side = (x0, x1, dark) => {
      g.save(); g.beginPath(); g.moveTo(x0, gm.ftop); g.lineTo(x1, gm.btop); g.lineTo(x1, gm.bbot); g.lineTo(x0, gm.fbot); g.closePath(); g.clip();
      g.fillStyle = g.createPattern(mylar, 'repeat'); g.fillRect(Math.min(x0, x1), 0, Math.abs(x1 - x0), H);
      const lg = g.createLinearGradient(x0, 0, x1, 0); lg.addColorStop(0, `rgba(0,0,0,${dark})`); lg.addColorStop(1, `rgba(0,0,0,${dark * 0.4})`);
      g.fillStyle = lg; g.fillRect(Math.min(x0, x1), 0, Math.abs(x1 - x0), H); g.restore();
    };
    side(gm.fx0, gm.bx0, 0.45); side(gm.fx1, gm.bx1, 0.5);
    // ceiling
    g.beginPath(); g.moveTo(gm.fx0, gm.ftop); g.lineTo(gm.fx1, gm.ftop); g.lineTo(gm.bx1, gm.btop); g.lineTo(gm.bx0, gm.btop); g.closePath();
    g.fillStyle = g.createPattern(mylar, 'repeat'); g.fill(); g.fillStyle = 'rgba(0,0,0,0.55)'; g.fill();
    // floor: black tray
    g.beginPath(); g.moveTo(gm.fx0, gm.fbot); g.lineTo(gm.bx0, gm.bbot); g.lineTo(gm.bx1, gm.bbot); g.lineTo(gm.fx1, gm.fbot); g.closePath();
    gr = g.createLinearGradient(0, gm.bbot, 0, gm.fbot); gr.addColorStop(0, '#2a2c2e'); gr.addColorStop(1, '#141516'); g.fillStyle = gr; g.fill();
    g.fillStyle = 'rgba(140,150,160,0.06)';
    for (let i = 0; i < 40; i++) { g.beginPath(); g.ellipse(lerp(gm.bx0, gm.bx1, hash(i, 71)), lerp(gm.bbot, gm.fbot, hash(i, 72)), 4 + hash(i, 73) * 18, 2 + hash(i, 74) * 5, 0, 0, TAU); g.fill(); }
    // frame poles
    g.strokeStyle = '#1b1c1d'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(gm.bx0, gm.btop); g.lineTo(gm.bx1, gm.btop); g.lineTo(gm.bx1, gm.bbot); g.moveTo(gm.bx0, gm.btop); g.lineTo(gm.bx0, gm.bbot); g.stroke();
    // corner seams
    g.strokeStyle = 'rgba(30,30,30,0.6)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(gm.fx0, gm.ftop); g.lineTo(gm.bx0, gm.btop); g.moveTo(gm.fx1, gm.ftop); g.lineTo(gm.bx1, gm.btop); g.moveTo(gm.fx0, gm.fbot); g.lineTo(gm.bx0, gm.bbot); g.moveTo(gm.fx1, gm.fbot); g.lineTo(gm.bx1, gm.bbot); g.stroke();
    // ducting port + inline fan
    const F = SIM.byId(EQUIPMENT.fans, G.fan.id), fr = (F.cfm > 300 ? 17 : 13) * gm.s;
    const dx = gm.bx1 - fr * 2.4, dy = gm.btop + fr * 1.6;
    gr = g.createLinearGradient(dx - fr * 1.6, 0, dx + fr * 1.6, 0); gr.addColorStop(0, '#2b2b2b'); gr.addColorStop(0.5, '#565656'); gr.addColorStop(1, '#1f1f1f');
    g.fillStyle = gr; g.beginPath(); g.roundRect(dx - fr * 1.6, dy - fr, fr * 3.2, fr * 2, fr * 0.4); g.fill();
    g.fillStyle = '#111'; g.beginPath(); g.ellipse(dx - fr * 1.6, dy, fr * 0.35, fr, 0, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(dx - fr * 1.2, dy - fr * 0.8, fr * 2.4, fr * 0.25);
    // carbon filter
    g.fillStyle = '#1d1e1f'; g.beginPath(); g.roundRect(gm.bx0 + 10 * gm.s, gm.btop + 4 * gm.s, 22 * gm.s, 46 * gm.s, 4 * gm.s); g.fill();
    g.strokeStyle = '#2e3032'; g.lineWidth = 1; for (let i = 0; i < 9; i++) { const y = gm.btop + 8 * gm.s + i * 4.6 * gm.s; g.beginPath(); g.moveTo(gm.bx0 + 11 * gm.s, y); g.lineTo(gm.bx0 + 31 * gm.s, y); g.stroke(); }
    g.restore();
  }

  function drawFixture(g, gm, c, on, tnow, cx, coneW) {
    const L = SIM.lightModel(c); if (!L) return gm.ceilY;
    const y = gm.floorY - c.height * gm.s;
    const w = Math.min((L.kind === 'bars' ? (L.watts > 400 ? 105 : 85) : L.kind === 'tubes' ? 95 : L.kind === 'board' ? 46 + L.watts * 0.12 : 70) * gm.s, coneW * 0.9);
    const spec = L.spectrum, glowA = on ? c.dim / 100 : 0;
    // hangers
    g.strokeStyle = '#151515'; g.lineWidth = 1.5;
    for (const x of [cx - w * 0.4, cx + w * 0.4]) { g.beginPath(); g.moveTo(x, gm.ceilY); g.lineTo(x, y - 4 * gm.s); g.stroke(); g.fillStyle = '#2d2d2d'; g.fillRect(x - 2.5, y - 14 * gm.s, 5, 5 * gm.s); }
    // cone of light
    if (on) {
      // stacked trapezoids give the beam soft edges instead of a hard panel
      const gr = g.createLinearGradient(0, y, 0, gm.floorY);
      gr.addColorStop(0, rgb(spec, 0.05 * glowA)); gr.addColorStop(0.7, rgb(spec, 0.015 * glowA)); gr.addColorStop(1, rgb(spec, 0));
      g.globalCompositeOperation = 'screen'; g.fillStyle = gr;
      for (const k of [1.25, 1, 0.75, 0.5]) { g.beginPath(); g.moveTo(cx - w * 0.5 * Math.min(1, k), y); g.lineTo(cx + w * 0.5 * Math.min(1, k), y); g.lineTo(cx + coneW / 2 * k, gm.floorY); g.lineTo(cx - coneW / 2 * k, gm.floorY); g.closePath(); g.fill(); }
      g.globalCompositeOperation = 'source-over';
    }
    if (L.kind === 'bars') {
      const n = L.watts > 400 ? 8 : 6, bw = w / n * 0.62;
      g.fillStyle = '#26282a'; g.fillRect(cx - w / 2, y - 3 * gm.s, w, 3 * gm.s);
      for (let i = 0; i < n; i++) {
        const x = cx - w / 2 + (i + 0.5) * w / n - bw / 2;
        const gr = g.createLinearGradient(x, 0, x + bw, 0); gr.addColorStop(0, '#3a3d40'); gr.addColorStop(0.5, '#6b7075'); gr.addColorStop(1, '#2c2f31');
        g.fillStyle = gr; g.fillRect(x, y - 1.5 * gm.s, bw, 4.5 * gm.s);
        g.fillStyle = on ? rgb(shade(spec, 0.6), 0.95 * glowA + 0.05) : '#e8e2d8';
        for (let k = 0; k < 7; k++) g.fillRect(x + bw * (0.15 + 0.7 * (k % 2)) - 0.8, y + 3 * gm.s, 1.6, 1.2);
        if (on) { g.fillStyle = rgb(spec, 0.5 * glowA); g.fillRect(x, y + 2.6 * gm.s, bw, 1.6 * gm.s); }
      }
      g.fillStyle = '#1a1b1c'; g.beginPath(); g.roundRect(cx - 12 * gm.s, y - 9 * gm.s, 24 * gm.s, 6 * gm.s, 1.5 * gm.s); g.fill();
    } else if (L.kind === 'hood') {
      const gr = g.createLinearGradient(0, y - 12 * gm.s, 0, y + 6 * gm.s); gr.addColorStop(0, '#5d6266'); gr.addColorStop(1, '#2a2c2e');
      g.fillStyle = gr; g.beginPath(); g.moveTo(cx - w * 0.3, y - 10 * gm.s); g.lineTo(cx + w * 0.3, y - 10 * gm.s); g.lineTo(cx + w * 0.5, y + 4 * gm.s); g.lineTo(cx - w * 0.5, y + 4 * gm.s); g.closePath(); g.fill();
      g.fillStyle = on ? rgb(shade(spec, 0.5)) : '#bfb9ad'; g.beginPath(); g.ellipse(cx, y, w * 0.22, 2.2 * gm.s, 0, 0, TAU); g.fill();
      if (on) { const rg = g.createRadialGradient(cx, y, 1, cx, y, w * 0.6); rg.addColorStop(0, rgb(spec, 0.9 * glowA)); rg.addColorStop(1, rgb(spec, 0)); g.globalCompositeOperation = 'lighter'; g.fillStyle = rg; g.fillRect(cx - w * 0.6, y - w * 0.3, w * 1.2, w * 0.7); g.globalCompositeOperation = 'source-over'; }
    } else if (L.kind === 'board') {
      // quantum board / COB: aluminium heatsink panel, driver on top, diode grid underneath
      g.fillStyle = '#1b1c1e'; g.beginPath(); g.roundRect(cx - 9 * gm.s, y - 10 * gm.s, 18 * gm.s, 6 * gm.s, 1.5 * gm.s); g.fill();
      const gr = g.createLinearGradient(0, y - 4 * gm.s, 0, y + 2 * gm.s); gr.addColorStop(0, '#5a5f63'); gr.addColorStop(1, '#2b2e30');
      g.fillStyle = gr; g.fillRect(cx - w / 2, y - 4 * gm.s, w, 5 * gm.s);
      const cob = /COB/.test(L.name), n = cob ? 2 : Math.max(8, Math.round(w / (2.6 * gm.s)));
      if (cob) for (let i = 0; i < 2; i++) { const x = cx + (i ? 1 : -1) * w * 0.22; g.fillStyle = on ? rgb(shade(spec, 0.6), 0.95 * glowA + 0.05) : '#e9d9a6'; g.beginPath(); g.arc(x, y + 1.8 * gm.s, 2.6 * gm.s, 0, TAU); g.fill(); }
      else { g.fillStyle = on ? rgb(shade(spec, 0.65), 0.9 * glowA + 0.1) : '#efe9dc'; for (let i = 0; i < n; i++) g.fillRect(cx - w / 2 + (i + 0.5) * w / n - 0.7, y + 1 * gm.s, 1.4, 1.3); }
      if (on) { g.fillStyle = rgb(spec, 0.55 * glowA); g.fillRect(cx - w / 2, y + 1 * gm.s, w, 1.4 * gm.s); }
    } else {
      g.fillStyle = '#c9cdd1'; g.fillRect(cx - w / 2, y - 4 * gm.s, w, 4 * gm.s);
      for (let i = 0; i < 4; i++) { g.fillStyle = on ? rgb(shade(spec, 0.7), 0.95) : '#e9ebe8'; g.beginPath(); g.roundRect(cx - w / 2 + 3, y + i * 2 * gm.s * 0.6, w - 6, 1.6 * gm.s, 1); g.fill(); }
    }
    return y;
  }

  function drawPot(g, gm, x, p, S, sel) {
    const s = gm.s, base = gm.floorY, hydro = p.mk === 'hydro';
    const w = (hydro ? 30 : p.tray ? 46 : 32 * Math.cbrt(SIM.potL(p) / 19)) * s, h = SIM.potH(p) * s;
    if (p.tray) {
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.ellipse(x, base + 1, w * 0.6, w * 0.08, 0, 0, TAU); g.fill();
      const gr = g.createLinearGradient(0, base - h, 0, base); gr.addColorStop(0, '#2b2d2e'); gr.addColorStop(1, '#0e0f10');
      g.fillStyle = gr; g.beginPath(); g.moveTo(x - w / 2, base - h); g.lineTo(x + w / 2, base - h); g.lineTo(x + w * 0.47, base); g.lineTo(x - w * 0.47, base); g.closePath(); g.fill();
      const wf = p.rz.water / p.rz.cap; g.fillStyle = rgb(mix([150, 100, 64], [70, 44, 30], wf)); g.beginPath(); g.ellipse(x, base - h + 0.5 * s, w * 0.48, w * 0.05, 0, 0, TAU); g.fill();
      if (sel) { g.strokeStyle = 'rgba(160,230,120,0.9)'; g.lineWidth = 2; g.setLineDash([5, 4]); g.beginPath(); g.ellipse(x, base + 1, w * 0.7, w * 0.12, 0, 0, TAU); g.stroke(); g.setLineDash([]); }
      return;
    }
    // floor shadow
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.ellipse(x, base + 1, w * 0.62, w * 0.12, 0, 0, TAU); g.fill();
    if (hydro) {
      const gr = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0); gr.addColorStop(0, '#0d0d0e'); gr.addColorStop(0.35, '#3a3c3e'); gr.addColorStop(1, '#0b0b0c');
      g.fillStyle = gr; g.beginPath(); g.moveTo(x - w / 2, base - h); g.lineTo(x + w / 2, base - h); g.lineTo(x + w * 0.44, base); g.lineTo(x - w * 0.44, base); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.08)'; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(x - w * 0.48, base - h * i / 4); g.lineTo(x + w * 0.48, base - h * i / 4); g.stroke(); }
      g.fillStyle = '#1e1f20'; g.beginPath(); g.ellipse(x, base - h, w * 0.52, w * 0.1, 0, 0, TAU); g.fill();
      g.fillStyle = '#9b5a3c'; for (let i = 0; i < 12; i++) { g.beginPath(); g.arc(x + (hash(p.id, i) - 0.5) * w * 0.32, base - h - 1 + (hash(p.id, i + 9) - 0.5) * 3, 1.8 * s, 0, TAU); g.fill(); }
      // water level gauge
      const lvl = p.rz.water / p.rz.cap;
      g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(x + w * 0.3, base - h * 0.9, 2.5 * s, h * 0.8);
      g.fillStyle = lvl < 0.3 ? '#e2553f' : '#58a6d6'; g.fillRect(x + w * 0.3, base - h * 0.1 - h * 0.8 * lvl, 2.5 * s, h * 0.8 * lvl);
    } else {
      const top = base - h, rimH = 4.2 * s, ew = w * 0.5, eh = w * 0.1;
      // body: slightly bellied felt bag, lit from the lamp above
      const body = () => { g.beginPath(); g.moveTo(x - ew, top); g.bezierCurveTo(x - ew * 1.07, top + h * 0.35, x - ew * 1.02, base - h * 0.12, x - ew * 0.93, base); g.quadraticCurveTo(x, base + eh * 0.9, x + ew * 0.93, base); g.bezierCurveTo(x + ew * 1.02, base - h * 0.12, x + ew * 1.07, top + h * 0.35, x + ew, top); g.quadraticCurveTo(x, top + eh, x - ew, top); g.closePath(); };
      g.save(); body(); g.clip();
      g.fillStyle = g.createPattern(fabric, 'repeat'); g.fillRect(x - w, top - 6 * s, w * 2, h + 12 * s);
      let gr = g.createLinearGradient(x - ew, 0, x + ew, 0);
      gr.addColorStop(0, 'rgba(0,0,0,0.72)'); gr.addColorStop(0.28, 'rgba(0,0,0,0.18)'); gr.addColorStop(0.42, 'rgba(255,255,255,0.10)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.08)'); gr.addColorStop(1, 'rgba(0,0,0,0.78)');
      g.fillStyle = gr; g.fillRect(x - w, top - 6 * s, w * 2, h + 12 * s);
      gr = g.createLinearGradient(0, top, 0, base); gr.addColorStop(0, 'rgba(255,255,255,0.10)'); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.45)');
      g.fillStyle = gr; g.fillRect(x - w, top - 6 * s, w * 2, h + 12 * s);
      // soft vertical creases where the felt folds
      for (let i = 0; i < 5; i++) {
        const t = (i + 0.5) / 5 - 0.5, xx = x + t * ew * 1.9 + (hash(p.id, i) - 0.5) * 2 * s;
        g.strokeStyle = `rgba(0,0,0,${0.08 + hash(p.id, i + 9) * 0.1})`; g.lineWidth = (1.6 + hash(p.id, i + 11) * 2) * s; g.beginPath(); g.moveTo(xx, top + rimH); g.bezierCurveTo(xx + 2 * s, top + h * 0.35, xx - 2 * s, top + h * 0.7, xx + (hash(p.id, i + 3) - 0.5) * 3 * s, base); g.stroke();
        g.strokeStyle = 'rgba(255,255,255,0.03)'; g.lineWidth = 1 * s; g.beginPath(); g.moveTo(xx + 1.5 * s, top + rimH); g.bezierCurveTo(xx + 3.5 * s, top + h * 0.35, xx - 0.5 * s, top + h * 0.7, xx + 1.5 * s, base); g.stroke();
      }
      // rolled rim band with stitching
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.moveTo(x - ew * 1.02, top); g.quadraticCurveTo(x, top + eh * 1.6, x + ew * 1.02, top); g.lineTo(x + ew * 1.03, top + rimH); g.quadraticCurveTo(x, top + rimH + eh * 1.6, x - ew * 1.03, top + rimH); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(190,190,185,0.35)'; g.lineWidth = 0.8; g.setLineDash([2.2 * s, 1.6 * s]);
      g.beginPath(); g.moveTo(x - ew * 0.98, top + rimH + 1.2 * s); g.quadraticCurveTo(x, top + rimH + eh * 1.6 + 1.2 * s, x + ew * 0.98, top + rimH + 1.2 * s); g.stroke(); g.setLineDash([]);
      g.restore();
      // handles: stitched webbing loops
      for (const sd of [-1, 1]) {
        const hx = x + sd * ew * 1.0, hy = top + rimH * 0.4;
        g.fillStyle = '#1c1d1e'; g.beginPath(); g.moveTo(hx, hy); g.quadraticCurveTo(hx + sd * 7 * s, hy + 1 * s, hx + sd * 6.5 * s, hy + 6 * s); g.lineTo(hx + sd * 4.5 * s, hy + 6.5 * s); g.quadraticCurveTo(hx + sd * 4.5 * s, hy + 2.5 * s, hx - sd * 0.5 * s, hy + 3 * s); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(200,200,195,0.25)'; g.lineWidth = 0.6; g.setLineDash([1.4 * s, 1.2 * s]); g.stroke(); g.setLineDash([]);
      }
      // inside of the pot (back wall), then the medium surface with depth and texture
      g.fillStyle = '#151617'; g.beginPath(); g.ellipse(x, top + 0.5 * s, ew * 0.98, eh, 0, 0, TAU); g.fill();
      const wf = p.rz.water / p.rz.cap;
      const mc = p.mk === 'soil' ? mix([96, 74, 54], [40, 29, 21], wf) : p.medium === 'rockwool' ? mix([172, 164, 132], [112, 106, 86], wf) : p.medium === 'hydroton' ? [150, 80, 52] : mix([156, 106, 68], [80, 49, 32], wf);
      const sy = top + 2.2 * s;
      g.save(); g.beginPath(); g.ellipse(x, sy, ew * 0.93, eh * 0.86, 0, 0, TAU); g.clip();
      gr = g.createRadialGradient(x - ew * 0.15, sy - eh * 0.3, 1, x, sy, ew); gr.addColorStop(0, rgb(shade(mc, 0.16))); gr.addColorStop(0.7, rgb(mc)); gr.addColorStop(1, rgb(shade(mc, -0.45)));
      g.fillStyle = gr; g.fillRect(x - ew, sy - eh, ew * 2, eh * 2);
      if (p.medium !== 'hydroton' && p.medium !== 'rockwool') { g.save(); g.translate(x - ew, sy - eh); g.scale(Math.max(0.5, s * 0.6), Math.max(0.25, s * 0.3)); g.fillStyle = g.createPattern(soilTex, 'repeat'); g.fillRect(0, 0, ew * 2 / Math.max(0.5, s * 0.6), eh * 2 / Math.max(0.25, s * 0.3)); g.restore(); }
      // inner rim shadow
      g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 3 * s; g.beginPath(); g.ellipse(x, sy - eh * 0.35, ew * 0.93, eh * 0.86, 0, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
      g.restore();
      if (p.medium === 'hydroton') { for (let i = 0; i < 22; i++) { const bx = x + (hash(p.id, i + 40) - 0.5) * ew * 1.6, by = sy + (hash(p.id, i + 60) - 0.5) * eh * 1.2; const rg = g.createRadialGradient(bx - 0.6 * s, by - 0.6 * s, 0.2, bx, by, 2 * s); rg.addColorStop(0, '#d28a62'); rg.addColorStop(1, '#7a3f26'); g.fillStyle = rg; g.beginPath(); g.arc(bx, by, 1.9 * s, 0, TAU); g.fill(); } }
      if (p.mk !== 'hydro' && p.medium !== 'hydroton' && p.medium !== 'rockwool') { g.save(); g.beginPath(); g.ellipse(x, sy, ew * 0.94, eh * 0.9, 0, 0, TAU); g.clip(); const ps = Math.min(s, 1.4); for (let i = 0; i < 16; i++) { const a = hash(p.id, i + 40) * TAU, rr = Math.sqrt(hash(p.id, i + 60)) * 0.9, px = x + Math.cos(a) * ew * rr, py = sy + Math.sin(a) * eh * rr, r = (0.35 + hash(p.id, i + 80) * 0.45) * ps; g.fillStyle = 'rgba(232,228,214,0.7)'; g.beginPath(); g.arc(px, py, r, 0, TAU); g.fill(); } g.restore(); }
      if (wf > 0.85) { g.fillStyle = 'rgba(200,220,255,0.10)'; g.beginPath(); g.ellipse(x + ew * 0.2, sy, ew * 0.4, eh * 0.3, 0, 0, TAU); g.fill(); }
    }
    if (sel) { g.strokeStyle = 'rgba(160,230,120,0.9)'; g.lineWidth = 2; g.setLineDash([5, 4]); g.beginPath(); g.ellipse(x, base + 1, w * 0.75, w * 0.17, 0, 0, TAU); g.stroke(); g.setLineDash([]); }
  }

  function drawGear(g, gm, G, tnow) {
    const s = gm.s;
    const C = G.C || SIM.cap(G);
    if (C.air) {
      const x = gm.bx1 - 6 * s, y = gm.btop + 70 * s, r = 11 * s;
      g.fillStyle = '#d8d8d4'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      g.save(); g.translate(x, y); g.rotate(tnow * 0.03);
      g.fillStyle = 'rgba(70,70,70,0.55)'; for (let i = 0; i < 3; i++) { g.rotate(TAU / 3); g.beginPath(); g.ellipse(r * 0.45, 0, r * 0.45, r * 0.18, 0, 0, TAU); g.fill(); }
      g.restore();
      g.strokeStyle = '#bdbdb8'; g.lineWidth = 0.8; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(x, y, r * (0.3 + i * 0.13), 0, TAU); g.stroke(); }
      g.fillStyle = '#222'; g.fillRect(x + r * 0.6, y - 2, 8 * s, 4);
    }
    const floorItem = (i, draw) => { const x = gm.bx0 + 18 * s + i * 34 * s, y = gm.bbot - 2; draw(x, y); };
    let i = 0;
    if (C.dehum) floorItem(i++, (x, y) => { g.fillStyle = '#e8e8e6'; g.beginPath(); g.roundRect(x - 13 * s, y - 34 * s, 26 * s, 34 * s, 3 * s); g.fill(); g.fillStyle = '#9aa0a4'; for (let k = 0; k < 6; k++) g.fillRect(x - 9 * s, y - 30 * s + k * 3 * s, 18 * s, 1.2 * s); g.fillStyle = G.room.dehumOn ? '#4dd2ff' : '#555'; g.fillRect(x + 6 * s, y - 8 * s, 3 * s, 1.5 * s); });
    if (C.hum) floorItem(i++, (x, y) => { g.fillStyle = '#e9e9e6'; g.beginPath(); g.roundRect(x - 7 * s, y - 16 * s, 14 * s, 16 * s, 4 * s); g.fill(); g.fillStyle = '#9fb7c4'; g.fillRect(x - 5 * s, y - 13 * s, 10 * s, 6 * s); g.fillStyle = '#333'; g.beginPath(); g.arc(x, y - 16 * s, 2 * s, 0, TAU); g.fill(); if (G.room.humG > 5) { g.fillStyle = 'rgba(255,255,255,0.22)'; for (let k = 0; k < 6; k++) { const t = ((tnow * 0.02 + k * 0.16) % 1); g.beginPath(); g.arc(x + Math.sin(k + tnow * 0.01) * 4 * s, y - 18 * s - t * 40 * s, (2 + t * 6) * s, 0, TAU); g.fill(); } } });
    if (C.heat) floorItem(i++, (x, y) => { g.fillStyle = '#d9d7d1'; for (let k = 0; k < 6; k++) { g.beginPath(); g.roundRect(x - 13 * s + k * 4.4 * s, y - 24 * s, 3.6 * s, 22 * s, 1.5 * s); g.fill(); } g.fillStyle = G.room.heatW > 10 ? '#ff7a3c' : '#666'; g.fillRect(x - 13 * s, y - 2 * s, 3 * s, 2 * s); });
    if (C.co2) floorItem(i++, (x, y) => { const gr = g.createLinearGradient(x - 6 * s, 0, x + 6 * s, 0); gr.addColorStop(0, '#5b5f63'); gr.addColorStop(0.5, '#a7adb2'); gr.addColorStop(1, '#4a4e52'); g.fillStyle = gr; g.beginPath(); g.roundRect(x - 6 * s, y - 42 * s, 12 * s, 42 * s, 5 * s); g.fill(); g.fillStyle = '#222'; g.fillRect(x - 2 * s, y - 47 * s, 4 * s, 5 * s); });
    if (C.ac) floorItem(i++, (x, y) => { g.fillStyle = '#f0f0ee'; g.beginPath(); g.roundRect(x - 12 * s, y - 48 * s, 24 * s, 48 * s, 3 * s); g.fill(); g.fillStyle = '#cfd3d6'; for (let k = 0; k < 5; k++) g.fillRect(x - 9 * s, y - 44 * s + k * 3 * s, 18 * s, 1.5 * s); });
    // SCROG nets are drawn with each plant, at its canopy
  }

  function drawStake(g, gm, x, top, p) {
    const s = gm.s, h = Math.min(p.height * 0.85, 140) * s;
    const gr = g.createLinearGradient(x + 6 * s, 0, x + 9 * s, 0); gr.addColorStop(0, '#b89a5c'); gr.addColorStop(1, '#7d6436');
    g.fillStyle = gr; g.fillRect(x + 6 * s, top - h, 2.4 * s, h + 4 * s);
    g.fillStyle = '#5e4a26'; for (let k = 1; k < 5; k++) g.fillRect(x + 6 * s, top - h * k / 5, 2.4 * s, 0.8 * s);
    g.strokeStyle = 'rgba(40,110,60,0.9)'; g.lineWidth = 1.2; for (let k = 1; k < 4; k++) { const y = top - h * k / 4; g.beginPath(); g.moveTo(x + 6 * s, y); g.quadraticCurveTo(x + 2 * s, y + 2 * s, x - 3 * s, y); g.stroke(); }
  }
  function drawSupp(g, gm, G, on, tnow) {
    const s = gm.s, sp = G.supp || {};
    const uc = ['uc60', 'uc120', 'uc240'].filter(k => sp[k]);
    if (uc.length) {
      const n = Math.min(gm.ns + 1, 2 + uc.length * 2), y = gm.floorY - 46 * s;
      for (let i = 0; i < n; i++) {
        const x = lerp(gm.rowX0 + 12 * s, gm.rowX1 - 12 * s, n === 1 ? 0.5 : i / (n - 1));
        g.fillStyle = '#2a2c2e'; g.fillRect(x - 1.5 * s, y - 34 * s, 3 * s, 36 * s);
        if (on) {
          g.fillStyle = 'rgba(255,214,236,0.95)'; g.fillRect(x - 0.8 * s, y - 32 * s, 1.6 * s, 32 * s);
          const rg = g.createRadialGradient(x, y - 16 * s, 1, x, y - 16 * s, 34 * s); rg.addColorStop(0, 'rgba(255,190,225,0.35)'); rg.addColorStop(1, 'rgba(255,190,225,0)');
          g.globalCompositeOperation = 'screen'; g.fillStyle = rg; g.fillRect(x - 34 * s, y - 50 * s, 68 * s, 68 * s); g.globalCompositeOperation = 'source-over';
        } else { g.fillStyle = '#d9d2cc'; g.fillRect(x - 0.8 * s, y - 32 * s, 1.6 * s, 32 * s); }
      }
    }
    const fy = gm.floorY - (render.topH || 150) * s, cx = (gm.rowX0 + gm.rowX1) / 2;
    const extras = [['uva', [170, 90, 255]], ['uvb', [150, 110, 255]], ['fr', [200, 30, 40]]].filter(([k]) => sp[k]);
    extras.forEach(([k, c], i) => {
      const x = cx + (i % 2 ? 1 : -1) * (62 + Math.floor(i / 2) * 10) * s, y = fy + 2 * s;
      g.fillStyle = '#26282a'; g.fillRect(x - 14 * s, y - 2 * s, 28 * s, 3 * s);
      g.fillStyle = on ? rgb(c, 0.95) : '#3a3a3a'; g.fillRect(x - 13 * s, y + 1 * s, 26 * s, 1.4 * s);
      if (on) { const rg = g.createRadialGradient(x, y, 1, x, y, 40 * s); rg.addColorStop(0, rgb(c, 0.3)); rg.addColorStop(1, rgb(c, 0)); g.globalCompositeOperation = 'screen'; g.fillStyle = rg; g.fillRect(x - 40 * s, y - 20 * s, 80 * s, 70 * s); g.globalCompositeOperation = 'source-over'; }
    });
  }

  const back3d = n => Math.min(10000, 3000 * Math.pow(2, Math.max(0, (n || 1) - 1)));
  function render(cv, G0, tnow, opts) {
    opts = opts || {};
    /* focus = one pot under its own light, filling the view; otherwise the whole tent */
    const focus = opts.focus != null && opts.focus >= 0 && opts.focus < SIM.slots(G0) ? opts.focus : null;
    let G = G0, view = [];
    if (focus != null) {
      const T = SIM.tent(G0), a = Math.sqrt(SIM.cellArea(G0)), fp = G0.plants.find(q => q.slot === focus);
      const pv = fp ? Object.assign(Object.create(fp), { slot: 0 }) : null;
      G = Object.assign({}, G0, { _tent: Object.assign({}, T, { w: a, d: a, slots: 1 }), plants: pv ? [pv] : [] });
      view = [[0, focus]];
    } else for (let i = 0; i < SIM.slots(G0); i++) view.push([i, i]);
    render.focus = focus;
    // the 3D views render at up to 2x, so the scene canvas matches that instead of holding a bigger upscaled copy
    // v1.05: a 3D hiccup (a phone short on graphics memory, one plant that failed to build) used to switch the room, garden
    // and kitchen to the old flat pictures for good after a few tries. Now the 3D is always tried again, waiting a little
    // longer after each failure (3 s, 6 s, then every 10 s), and a good frame resets the wait.
    if (render.flat && performance.now() - (render.flatAt || 0) > back3d(render.flatFails)) render.flat = false;
    const coarseDevice = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
    const memGB = navigator.deviceMemory || 8;
    const plantLoad = G0.plants.length;
    // High-end phones retain crisp rendering; older phones and crowded late-flower rooms
    // lower render resolution before sacrificing the plant silhouette and close-up detail.
    const dprCap = coarseDevice ? (memGB >= 8 ? 1.75 : memGB >= 6 ? 1.5 : 1.25) : (memGB <= 4 ? 1.35 : 2);
    const loadScale = plantLoad > 28 ? 0.68 : plantLoad > 18 ? 0.78 : plantLoad > 10 ? 0.88 : 1;
    const dpr = Math.min(window.PLANT3D && PLANT3D.ok && !render.flat ? dprCap : Math.max(dprCap, 2), dprCap * loadScale, window.devicePixelRatio || 1);
    // the 3D image is only copied when it changed (it redraws ~15 times a second for sway, not every frame)
    const lastSig = render.lastSig; render.lastSig = '';
    const blit3 = (o) => { const sig = o.ver + '|' + cv.width + 'x' + cv.height; if (!o.ver || sig !== lastSig) { g.drawImage(o.canvas, 0, 0, W, H); } render.lastSig = o.ver ? sig : ''; };
    render.p3Budget = 1;
    const W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    if (!mylar) makeTextures();
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (opts.place === 'lab') {
      render.slotXY = () => [-9999, -9999]; render.plantBox = null; render.labAnchors = {};
      if (render.noLab3d && performance.now() - (render.noLab3dAt || 0) > back3d(render.lab3dFails)) render.noLab3d = false;
      if (window.PLANT3D && PLANT3D.ok && PLANT3D.lab && !render.flat && !render.noLab3d) {
        try { const lr = PLANT3D.lab(G0, W, H, Math.min(dpr, 2)); blit3(lr); render.labAnchors = lr.anchors; render.gm = { ns: 0 }; render.lab3dFails = 0; return; }
        catch (e) { console.warn('3D lab failed', e); render.noLab3d = true; render.noLab3dAt = performance.now(); render.lab3dFails = (render.lab3dFails || 0) + 1; }
      }
      if (lastSig && !render.flat && lastSig[0] === 'l' && lastSig.endsWith('|' + cv.width + 'x' + cv.height)) { render.lastSig = lastSig; return; }
      const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#2a2d2e'); gr.addColorStop(1, '#121414'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(255,255,255,.5)'; g.font = '600 16px "IBM Plex Sans", sans-serif'; g.textAlign = 'center'; g.fillText('Processing room', W / 2, H / 2); render.gm = { ns: 0 }; return;
    }
    if (render.noRoom3d && performance.now() - (render.noRoom3dAt || 0) > back3d(render.room3dFails)) render.noRoom3d = false;
    if (window.PLANT3D && PLANT3D.ok && PLANT3D.room && !render.flat && !render.noRoom3d) {
      try {
        G_hour = G0.hour;
        const keys = new Map(G0.plants.map(p => [p.id, lookKey(p, SIM.species(p.sp))]));
        const fullView = Array.from({ length: SIM.slots(G0) }, (_, i) => [i, i]);
        const rr = PLANT3D.room(G0, { G0, focus, view: fullView, keys, anim: !(G0.opt && G0.opt.still), snap: render.lastFocus3 !== focus && render.lastFocus3 === undefined }, W, H, Math.min(dpr, 2), tnow);
        render.lastFocus3 = focus;
        blit3(rr);
        // slow devices sway less often: time the draw including the copy, which waits for the GPU to finish
        if (rr.ver !== render.lastVer) { render.lastVer = rr.ver; PLANT3D.room.animEvery = Math.max(66, Math.min(1500, (performance.now() - (PLANT3D.room.t0 || 0)) * 6)); }
        render.gm = rr.gm; render.zoom = 1; render.toScreen = (x, y) => [x, y]; render.slotXY = rr.slotXY; render.plantBox = rr.plantBox; render.room3dFails = 0;
        return;
      } catch (e) { console.warn('3D room failed, using flat art', e); render.noRoom3d = true; render.noRoom3dAt = performance.now(); render.room3dFails = (render.room3dFails || 0) + 1; }
    }
    // while the 3D waits to try again, keep its last picture on screen rather than flashing the flat drawing
    if (lastSig && !render.flat && lastSig.endsWith('|' + cv.width + 'x' + cv.height) && lastSig[0] === (G0.outdoor ? 'g' : 'r')) { render.lastSig = lastSig; return; }
    render.slotXY = null; render.plantBox = null;
    if (G0.outdoor) { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#6f9fd0'); gr.addColorStop(0.7, '#b9d3ea'); gr.addColorStop(0.7, '#4d7a33'); gr.addColorStop(1, '#3c6128'); g.fillStyle = gr; g.fillRect(0, 0, W, H); render.gm = { ns: 4 }; render.slotXY = i => [W * (0.2 + 0.2 * i), H * 0.8]; return; }
    const gm = geom(W, H, G); render.gm = gm;
    const lit = view.map(([v, r]) => [v, r, SIM.cellOf(G0, r), SIM.cellOn(G0, r)]);
    const litOn = lit.filter(x => x[3]);
    const on = litOn.length > 0;
    const hung = lit.filter(x => x[2]);
    render.topH = hung.length ? Math.max(...hung.map(x => x[2].height)) : SIM.tent(G).h - 20;
    const avgDim = on ? litOn.reduce((a, x) => a + x[2].dim, 0) / litOn.length : 0;
    const spec0 = on ? SIM.lightModel(litOn[0][2]).spectrum : [255, 255, 255];
    G_coldNights = G.set.night < 18; G_hour = G.hour;
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#060707'; g.fillRect(0, 0, W, H);
    const fixY = gm.floorY - render.topH * gm.s - 20 * gm.s;
    const tallest = Math.max(0, ...G.plants.map(p => SIM.potH(p) + p.height));
    const want = focus != null
      ? clamp((H - 8) / (H - (gm.floorY - Math.max(tallest + 40, Math.min(render.topH + 16, Math.max(tallest + 70, 140))) * gm.s)), 1, 2.3)   // close-up: frame the pot and plant, the fixture may sit above the frame
      : clamp(Math.min((H - 8) / (H - fixY + 14), (H - 8) / (H - (gm.floorY - (tallest + 30) * gm.s))), 1, Math.min(1.45, (W * 0.96) / (gm.rowX1 - gm.rowX0)));
    if (render.lastFocus !== focus) { render.zoom = want; render.lastFocus = focus; }
    render.zoom = render.zoom ? lerp(render.zoom, want, 0.08) : want;
    const z = render.zoom, ox = W / 2, oy = H * 0.985;
    render.toScreen = (x, y) => [ox + (x - ox) * z, oy + (y - oy) * z];
    g.save(); g.translate(ox, oy); g.scale(z, z); g.translate(-ox, -oy);
    drawTent(g, gm, W, H, G);
    drawGear(g, gm, G, tnow);
    const cw = (gm.rowX1 - gm.rowX0 - (gm.rowX1 - gm.rowX0) * 0.2) / gm.ns;
    let fy = gm.ceilY;
    for (const [v, , c, cOn] of lit) if (c) fy = Math.max(fy, drawFixture(g, gm, c, cOn, tnow, slotX(gm, v), focus != null ? (gm.rowX1 - gm.rowX0) * 0.8 : cw * 1.05) || fy);
    // dark cells: a pot whose own light is off sits in shadow
    const ordered = G.plants.slice().sort((a, b) => a.slot - b.slot);
    for (const p of ordered) {
      const S = SIM.species(p.sp), x = slotX(gm, p.slot);
      drawPot(g, gm, x, p, S, focus == null && G.sel === p.id);
      const zq = (render.zoom || 1) > 1.7 ? 2 : (render.zoom || 1) > 1.25 ? 1.5 : 1;
      const sp = plantSprite(p, S, gm.s, dpr * zq);
      const top = gm.floorY - SIM.potH(p) * gm.s + (p.mk === 'hydro' ? -2 : 2) * gm.s;
      if (p.train.staked && p.height > 20) drawStake(g, gm, x, top, p);
      g.save();
      g.translate(x, top);
      if ((G.C || {}).air && opts.animate && p.health > 0) { const k = Math.sin(tnow * 0.0016 + p.id) * 0.018 * (1 - Math.min(1, p.height / 160) * 0.5); g.transform(1, 0, k, 1, 0, 0); }
      g.drawImage(sp.cv, -sp.w / 2, -sp.h + (sp.pad || 0), sp.w, sp.h);
      g.restore();
    }
    drawSupp(g, gm, G, on, tnow);
    g.restore();
    // lighting grade: the room is dark except where each lamp throws its light
    if (on) {
      g.globalCompositeOperation = 'multiply'; g.fillStyle = rgb(mix([255, 255, 255], spec0, 0.4 * avgDim / 100)); g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'source-over';
      if (!render.shade) render.shade = document.createElement('canvas');
      const sh = render.shade; if (sh.width !== cv.width || sh.height !== cv.height) { sh.width = cv.width; sh.height = cv.height; }
      const sg = sh.getContext('2d'); sg.setTransform(dpr, 0, 0, dpr, 0, 0); sg.globalCompositeOperation = 'source-over'; sg.clearRect(0, 0, W, H);
      sg.fillStyle = 'rgba(3,5,6,0.80)'; sg.fillRect(0, 0, W, H);
      sg.globalCompositeOperation = 'destination-out';
      const z = render.zoom || 1;
      for (const [v, , c, cOn] of lit) {
        if (!c || !cOn) continue;
        const ly = gm.floorY - c.height * gm.s, cx0 = slotX(gm, v);
        const [sx, sy] = render.toScreen(cx0, ly + (gm.floorY - ly) * 0.55), [, fyS] = render.toScreen(cx0, gm.floorY);
        const rx = (focus != null ? (gm.rowX1 - gm.rowX0) * 0.36 : cw * 0.85) * z, ry = Math.max(40, (fyS - render.toScreen(cx0, ly)[1]) * 0.95);
        const k = 0.55 + 0.45 * c.dim / 100;
        sg.save(); sg.translate(sx, sy); sg.scale(1, ry / rx);
        const rg = sg.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
        rg.addColorStop(0, `rgba(0,0,0,${k})`); rg.addColorStop(0.55, `rgba(0,0,0,${k * 0.6})`); rg.addColorStop(1, 'rgba(0,0,0,0)');
        sg.fillStyle = rg; sg.beginPath(); sg.arc(0, 0, rx, 0, TAU); sg.fill(); sg.restore();
      }
      g.drawImage(sh, 0, 0, W, H);
      // warm bloom right under each lamp
      g.globalCompositeOperation = 'screen';
      for (const [v, , c, cOn] of lit) {
        if (!c || !cOn) continue;
        const L = SIM.lightModel(c), [bx, by] = render.toScreen(slotX(gm, v), gm.floorY - c.height * gm.s + 6 * gm.s);
        const r = (focus != null ? 160 : 70) * (render.zoom || 1) * Math.max(0.6, gm.s);
        const bg = g.createRadialGradient(bx, by, 2, bx, by, r); bg.addColorStop(0, rgb(L.spectrum, 0.35 * c.dim / 100)); bg.addColorStop(1, rgb(L.spectrum, 0));
        g.fillStyle = bg; g.fillRect(bx - r, by - r, r * 2, r * 2);
      }
      g.globalCompositeOperation = 'source-over';
    } else {
      g.fillStyle = 'rgba(4,10,18,0.84)'; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'screen'; g.fillStyle = 'rgba(20,90,40,0.10)'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over';
    }
    // front door flaps (zipped open)
    for (const sd of [-1, 1]) {
      const x = sd < 0 ? 0 : W, fw = Math.max(10, W * 0.025);
      const gr = g.createLinearGradient(x, 0, x - sd * fw, 0); gr.addColorStop(0, '#0b0b0b'); gr.addColorStop(1, '#202122');
      g.fillStyle = gr; g.fillRect(sd < 0 ? 0 : W - fw, 0, fw, H);
      g.strokeStyle = '#3c3d3e'; g.setLineDash([2, 3]); g.lineWidth = 2; g.beginPath(); g.moveTo(sd < 0 ? fw - 2 : W - fw + 2, 0); g.lineTo(sd < 0 ? fw - 2 : W - fw + 2, H); g.stroke(); g.setLineDash([]);
    }
    const vg = g.createLinearGradient(0, 0, 0, H * 0.12); vg.addColorStop(0, '#0b0b0b'); vg.addColorStop(1, 'rgba(11,11,11,0)'); g.fillStyle = vg; g.fillRect(0, 0, W, H * 0.12);
  }

  function hitSlot(G, x, y) {
    const gm = render.gm; if (!gm) return -1;
    if (render.focus != null) return y > 60 ? render.focus : -1;
    if (render.slotXY) { let best = -1, bd = 1e9; for (let i = 0; i < gm.ns; i++) { const [sx, sy] = render.slotXY(i), dd = Math.hypot(x - sx, (y - sy) * 0.6); if (dd < bd) { bd = dd; best = i; } } return bd < Math.max(70, (gm.rowX1 - gm.rowX0) / 3) ? best : -1; }
    const z = render.zoom || 1;
    for (let i = 0; i < gm.ns; i++) { const sx = render.slotXY ? render.slotXY(i)[0] : render.toScreen(slotX(gm, i), 0)[0], half = (gm.rowX1 - gm.rowX0) / gm.ns / 2 * z; if (Math.abs(x - sx) < half && y > 60) return i; }
    return -1;
  }

  // used by plant3d.js so 3D leaves carry exactly the same symptoms as the flat renderer
  // old damage that stays after the cause is fixed: yellow bands, rust spots, scorched edges, burnt tips, bleached patches
  function scarPaint(g, L, Wd, sc, seed) {
    const keep = SYM, kf = CURF, kn = LEAFN, a = sc.l / 3, z = { n: 0, p: 0, k: 0, ca: 0, pm: 0, salt: 0, heat: 0, over: 0, wilt: 0, cold: 0, light: 0 };
    CURF = 0.1; LEAFN = seed + 5;
    if (sc.k === 'mg') { SYM = Object.assign({}, z, { ca: a * 0.8 }); symptoms(g, L, Wd); }
    else if (sc.k === 'ca') { // dry brown necrotic flecks, each with a faint yellow halo: small and dark, not bright blobs
      g.save(); g.clip();
      for (let i = 0, m = 5 + sc.l * 5; i < m; i++) { const t = 0.15 + hash(seed + i, 11) * 0.75, x = (hash(seed + i, 13) - 0.5) * Wd * 1.5 * Math.sin(Math.PI * t), y = -L * t, r = Math.max(0.5, Wd * (0.05 + hash(seed + i, 17) * 0.07));
        g.fillStyle = 'rgba(176,160,64,0.30)'; g.beginPath(); g.arc(x, y, r * 2.1, 0, TAU); g.fill();
        g.fillStyle = 'rgba(86,52,28,0.92)'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
      g.restore();
    }
    else if (sc.k === 'k') { SYM = Object.assign({}, z, { k: a * 0.85 }); symptoms(g, L, Wd); }
    else if (sc.k === 'p') { SYM = Object.assign({}, z, { p: a }); symptoms(g, L, Wd); }
    else if (sc.k === 'salt') tipBurn(g, L, Wd, a * 0.8);
    else if (sc.k === 'heat') tipBurn(g, L, Wd, a * 0.45);
    else if (sc.k === 'light') {
      g.save(); g.clip();
      for (let i = 0; i < 3 + sc.l * 3; i++) { const t = 0.35 + hash(seed + i, 3) * 0.6, x = (hash(seed + i, 5) - 0.5) * Wd * 1.2 * Math.sin(Math.PI * t), y = -L * t, r = Wd * (0.18 + hash(seed + i, 7) * 0.22), gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, `rgba(236,230,178,${0.45 + a * 0.4})`); gr.addColorStop(0.6, `rgba(214,200,130,${0.3 * a})`); gr.addColorStop(1, 'rgba(214,200,130,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
      g.restore();
    }
    SYM = keep; CURF = kf; LEAFN = kn;
  }
  function leafPaint(g, L, Wd, frac, seed, burn, scar) { CURF = frac; LEAFN = seed; symptoms(g, L, Wd); tipBurn(g, L, Wd, burn || 0); if (scar) scarPaint(g, L, Wd, scar, seed); CURF = frac; LEAFN = seed; }
  window.RENDER = { plantBox: p => render.plantBox ? render.plantBox(p) : null, labAnchors: () => render.labAnchors, render, sprite: plantSprite, computeSym, leafColor, leafPaint, sym: () => SYM, hitSlot, slotX: i => render.slotXY ? render.slotXY(i)[0] : render.toScreen(slotX(render.gm, i), 0)[0], slotY: i => render.slotXY ? render.slotXY(i)[1] : render.toScreen(0, render.gm.floorY)[1], floorY: () => render.toScreen(0, render.gm.floorY)[1], geom: () => render.gm };
})();

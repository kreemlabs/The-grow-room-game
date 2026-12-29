/* Realistic plant renderer.
 * Each plant is built as lit 3D geometry (three.js, bundled in js/vendor so it works offline)
 * with painted leaf textures, soft shadows and filmic tone mapping, then rendered into the
 * 2D scene's plant sprites. Also drives the full-screen Inspect view.
 * Falls back to the flat canvas renderer when WebGL is unavailable. */
(function () {
  const T = window.THREE;
  const OFF = { ok: false };
  if (!T) { window.PLANT3D = OFF; return; }
  let R;
  try {
    R = new T.WebGLRenderer({ canvas: document.createElement('canvas'), antialias: true, alpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
  } catch (e) { window.PLANT3D = OFF; return; }
  // Inspect's own film look: the same filmic curve as the rooms, but colours keep their strength into the lights and the darks go properly dark,
  // the way a macro photo looks. The plain filmic curve washes deep greens and rust-coloured hairs toward grey.
  T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',
    'vec3 CustomToneMapping( vec3 color ) { float l = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) ); color = max( vec3( 0.0 ), mix( vec3( l ), color, 1.22 ) ); color *= mix( 0.72, 1.0, smoothstep( 0.0, 0.22, l ) ); return ACESFilmicToneMapping( color ); }');
  const setupRenderer = (r) => {
    r.outputEncoding = T.sRGBEncoding; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 0.92;
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.setClearColor(0x000000, 0);
  };
  setupRenderer(R);

  const TAU = Math.PI * 2;
  const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) ^ 0x5bd1e995; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const mix = (c1, c2, t) => [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
  const shade = (c, k) => k > 0 ? mix(c, [255, 255, 255], k) : mix(c, [0, 0, 0], -k);
  const css = (c, a) => a == null ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const col3 = (c) => new T.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255).convertSRGBToLinear();
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const UP = V(0, 1, 0);

  /* ---------- leaf outlines (leaf-local: base at 0, tip at -L, half-width Wd) ---------- */
  // one side of a lobed leaflet: n lobes that point forward, cut to depth d at the base and less towards the tip
  function tomLeaf(t, n, d, pw) { const e = Math.pow(Math.sin(Math.PI * Math.pow(t, pw)), 0.8) * (1 - 0.42 * Math.pow(Math.max(0, (t - 0.6) / 0.4), 0.9)), f = (t * n + 0.12) % 1, l = f < 0.68 ? Math.pow(f / 0.68, 0.55) : 1 - Math.pow((f - 0.68) / 0.32, 1.4), k = d * Math.pow(1 - t, 0.75) + d * 0.12; return e * (1 - k * (1 - l)); }
  // half width of a strawberry leaflet: widest at m, n round-shouldered teeth from a third of the way up, each pointing forward
  function strawLeaf(t, m, n) { const e = t < m ? Math.pow(Math.sin(Math.PI / 2 * Math.pow(t / m, 0.82)), 0.9) : Math.pow(Math.max(0, 1 - Math.pow((t - m) / (1 - m), 2.3)), 0.56), u = Math.max(0, (t - 0.24) / 0.76), f = (u * n) % 1, tooth = f < 0.72 ? Math.sqrt(1 - Math.pow(1 - f / 0.72, 2)) : 1 - (f - 0.72) / 0.28; return e * (1 - (u > 0 ? 0.13 * Math.min(1, u * 7) * (1 - tooth) : 0)); }
  const SHAPES = {
    lance:   { a: 0.15, prof: t => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 1.15), serr: 0.16, teeth: 24 },
    oval:    { a: 0.34, prof: t => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.72)), 0.8), serr: 0.07, teeth: 9, lobe: 0.08 },
    ovate:   { a: 0.3,  prof: t => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.68)), 0.72), serr: 0, teeth: 0 },
    trif:    { a: 0.4,  prof: t => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.58)), 0.6), serr: 0.09, teeth: 13 },
    rosette: { a: 0.62, prof: t => Math.pow(Math.sin(Math.PI * 0.5 * Math.min(1, t * 1.25)), 0.75) * Math.pow(Math.max(0, 1 - Math.pow(t, 2.6)), 0.5), serr: 0.025, teeth: 11, wave: true },
    linear:  { a: 0.07, prof: t => Math.min(1, t * 6) * Math.pow(Math.max(0, 1 - t * t), 0.6), serr: 0, teeth: 0 },
    strap:   { a: 0.075, prof: t => Math.min(1, t * 9) * Math.pow(1 - Math.pow(t, 3), 0.7), serr: 0, teeth: 0 },
    paddle:  { a: 0.26, prof: t => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.9)), 0.35), serr: 0, teeth: 0 },
    lobed:   { a: 0.55, lobed: true },
    fern:    { a: 0.32, fern: true },
    cotyl:   { a: 0.42, prof: t => Math.pow(Math.sin(Math.PI * t), 0.6), serr: 0, teeth: 0 },
    bleaf:   { a: 0.098, prof: t => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.66)), 1.05), serr: 0.15, teeth: 12 }, // the slim little leaves among the flowers
    // species leaves (looks.js): elliptic with a drip tip, long lance, broad ovate, citrus, serrated, obovate, heart, 3-lobed
    ellip:   { a: 0.2,  prof: t => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.9)), 0.62) * (1 - 0.5 * Math.pow(Math.max(0, (t - 0.6) / 0.4), 0.9)), serr: 0, teeth: 0 },
    lanceo:  { a: 0.11, prof: t => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.82)), 0.75) * (1 - 0.35 * Math.pow(Math.max(0, (t - 0.65) / 0.35), 1)), serr: 0, teeth: 0 },
    broad:   { a: 0.31, prof: t => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.64)), 0.55) * (1 - 0.45 * Math.pow(Math.max(0, (t - 0.68) / 0.32), 0.9)), serr: 0, teeth: 0 },
    citrus:  { a: 0.24, prof: t => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.7), serr: 0.025, teeth: 14, wave: true },
    serr:    { a: 0.2,  prof: t => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.85)), 0.7) * (1 - 0.3 * Math.pow(Math.max(0, (t - 0.7) / 0.3), 1)), serr: 0.07, teeth: 22 },
    serrB:   { a: 0.3,  prof: t => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.7)), 0.6) * (1 - 0.35 * Math.pow(Math.max(0, (t - 0.7) / 0.3), 1)), serr: 0.06, teeth: 20 },
    obov:    { a: 0.22, prof: t => Math.pow(Math.sin(Math.PI * Math.pow(t, 1.45)), 0.65), serr: 0, teeth: 0 },
    obovS:   { a: 0.22, prof: t => Math.pow(Math.sin(Math.PI * Math.pow(t, 1.35)), 0.65), serr: 0.05, teeth: 12 },
    heart:   { a: 0.46, prof: t => Math.pow(Math.sin(Math.PI * (0.2 + 0.8 * t)), 0.62) * (1 - 0.3 * Math.pow(Math.max(0, (t - 0.7) / 0.3), 1)), serr: 0, teeth: 0, notch: true },
    lobed3:  { a: 0.5, lobed: true, lobes: 3 },
    // v0.81 herb leaves: rosemary and lavender needles (blunt tip, rolled edges), sage's long pebbly oblong, dill/chamomile threads
    needle:  { a: 0.075, prof: t => Math.min(1, t * 7) * Math.pow(Math.max(0, 1 - Math.pow(t, 4)), 0.45), serr: 0, teeth: 0 },
    oblong:  { a: 0.3, prof: t => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.72)), 0.42) * (1 - 0.25 * Math.pow(Math.max(0, (t - 0.75) / 0.25), 1.5)), serr: 0.03, teeth: 30, wave: true },
    thread:  { a: 0.38, fern: true, thin: true },
    // strawberry leaflets: broad towards the tip, wedge-shaped and plain at the foot, big rounded teeth. The side ones, the slim and the round leaf
    straw:   { a: 0.41, n: 150, prof: t => strawLeaf(t, 0.6, 9), serr: 0, teeth: 0, ribs: 9 },
    strawW:  { a: 0.5, n: 150, prof: t => strawLeaf(t, 0.52, 10), serr: 0, teeth: 0, ribs: 10 },
    strawN:  { a: 0.29, n: 150, prof: t => strawLeaf(t, 0.62, 9), serr: 0, teeth: 0, ribs: 9 },
    // tomato leaflets: deeply cut at the base and toothed, the plain-edged potato leaf, lacy carrot leaf, and thread-thin heart-type leaf
    tomat:   { a: 0.36, n: 150, prof: t => tomLeaf(t, 4.2, 0.56, 0.62), serr: 0.05, teeth: 21 },
    tomatB:  { a: 0.32, n: 150, prof: t => tomLeaf(t, 3.3, 0.48, 0.74), serr: 0.06, teeth: 16 },
    potat:   { a: 0.37, n: 110, prof: t => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.66)), 0.66) * (1 - 0.42 * Math.pow(Math.max(0, (t - 0.62) / 0.38), 0.9)) * (1 - 0.1 * Math.max(0, Math.sin(t * 7 - 0.6))), serr: 0, teeth: 0 },
    carro:   { a: 0.4, n: 170, prof: t => tomLeaf(t, 6.3, 0.9, 0.7), serr: 0.12, teeth: 26 },
    wisp:    { a: 0.17, n: 110, prof: t => tomLeaf(t, 2.6, 0.4, 0.8), serr: 0.04, teeth: 13 },
  };
  function outline(g, k, L, Wd) {
    const S = SHAPES[k];
    g.beginPath();
    if (S.lobed) {
      const Rr = L * 0.5;
      for (let i = 0; i <= 90; i++) {
        const t = i / 90, a = -Math.PI * 0.97 + t * Math.PI * 1.94;
        const nl = S.lobes || 5, fr = (t * nl + 0.5) % 1, tri = 1 - 2 * Math.abs(fr - 0.5); // pointed lobe tips, rounded sinuses
        const lobe = (nl === 3 ? 0.42 + 0.58 * Math.pow(tri, 1.1) : 0.66 + 0.34 * Math.pow(tri, 1.6)) + 0.06 * (1 - Math.abs(t - 0.5) * 2);
        const rr = Rr * lobe * (1 + 0.03 * (((t * 70) % 1) < 0.7 ? ((t * 70) % 1) / 0.7 : (1 - (t * 70) % 1) / 0.3));
        g.lineTo(Math.sin(a) * rr * (Wd / Rr), -Rr - Math.cos(a) * rr * 0.98);
      }
      g.closePath(); return;
    }
    if (S.fern && S.thin) { // finely cut: each pinna splits into thread-like segments (dill, chamomile, yarrow)
      const n = 11;
      for (let i = 0; i < n; i++) {
        const t = 0.05 + i / n * 0.92, y = -L * t, w = Wd * Math.sin(Math.PI * Math.min(1, t * 1.04)), th = Math.max(0.6, L * 0.0065);
        for (const sd of [-1, 1]) for (let q = 0; q < 3; q++) {
          const a = sd * (0.55 + q * 0.32), len = w * (1 - q * 0.18), x1 = Math.sin(a) * len, y1 = y - Math.cos(a) * len * 0.55;
          g.moveTo(0, y); g.lineTo(x1, y1); g.lineTo(x1 + th * sd * 0.4, y1 + th); g.lineTo(0, y + th * 1.6); g.closePath();
        }
      }
      g.moveTo(-L * 0.008, 0); g.lineTo(L * 0.008, 0); g.lineTo(L * 0.003, -L); g.lineTo(-L * 0.003, -L); g.closePath();
      return;
    }
    if (S.fern) { // a frond: rachis with many small pinnae, drawn as one silhouette
      const n = 16;
      g.moveTo(0, 0);
      for (let i = 0; i < n; i++) {
        const t = 0.06 + i / n * 0.9, y = -L * t, w = Wd * Math.sin(Math.PI * Math.min(1, t * 1.05)) * 1.0;
        for (const sd of [-1, 1]) { g.moveTo(0, y); g.ellipse(sd * w * 0.5, y - L * 0.018, w * 0.52, L * 0.022, sd * -0.35, 0, TAU); }
      }
      g.moveTo(-L * 0.01, 0); g.lineTo(L * 0.01, 0); g.lineTo(L * 0.004, -L); g.lineTo(-L * 0.004, -L); g.closePath();
      return;
    }
    const N = S.n || 90, pts = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      let w = S.prof(t);
      if (S.teeth) {
        const fr = (t * S.teeth) % 1;
        w *= S.wave ? 1 + S.serr * Math.sin(t * S.teeth * TAU) : 1 + S.serr * (fr < 0.8 ? fr / 0.8 : (1 - fr) / 0.2) - S.serr * 0.5;
      }
      if (S.lobe) w *= 1 - S.lobe * Math.max(0, Math.sin(t * Math.PI * 3));
      pts.push([Wd * Math.max(0, w), -L * t]);
    }
    g.moveTo(0, S.notch ? -L * 0.07 : 0);
    for (const [x, y] of pts) g.lineTo(-x, S.notch && y > -L * 0.12 ? y + L * 0.07 * (x / Math.max(1, Wd)) : y);
    for (let i = pts.length - 1; i >= 0; i--) g.lineTo(pts[i][0], S.notch && pts[i][1] > -L * 0.12 ? pts[i][1] + L * 0.07 * (pts[i][0] / Math.max(1, Wd)) : pts[i][1]);
    g.closePath();
  }

  /* ---------- painted leaf textures (albedo + bump), shared by every leaf of a kind/colour ---------- */
  const texCache = new Map();
  // Distinguish touch devices from genuinely constrained hardware: a modern phone should
  // retain high-quality leaves, while older/smaller devices get the lighter texture path.
  const COARSE_DEVICE = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
  const LOWMEM = (navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 6) <= 4 || (COARSE_DEVICE && Math.min(screen.width, screen.height) < 380);
  const TEX_MAX = LOWMEM ? 36 : COARSE_DEVICE ? 54 : 90;
  const lin = v => Math.pow(Math.max(4, v) / 255, 2.2);
  // Cannabis leaflets (v0.98): painted like the real leaf instead of one flat colour. A pale midrib that tapers to the
  // tip, a lateral vein running out to every serration tooth at an acute angle, a faint vein net between them, soft
  // chlorophyll blotches (some patches a touch yellower, some bluer), fine cell grain and the sandpaper speckle of the
  // leaf's tiny hairs, a paler rim along the teeth. The bump map quilts the tissue between the sunken veins.
  function noiseLayer(w, h, seed, fn) { // a small canvas of per-pixel values, drawn scaled up (smoothly) as blotches or grain
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), id = x.createImageData(w, h), d = id.data;
    for (let i = 0, n = w * h; i < n; i++) { const o = fn(hash(seed + i, 13), hash(seed + i, 17), i % w, (i / w) | 0); d[i * 4] = o[0]; d[i * 4 + 1] = o[1]; d[i * 4 + 2] = o[2]; d[i * 4 + 3] = o[3]; }
    x.putImageData(id, 0, 0); return c;
  }
  const freeCanvas = (...cs) => cs.forEach(c => { if (c) { c.width = 0; c.height = 0; } }); // iPhones cap total canvas memory and only free it late: hand scratch canvases back at once
  function cannaVeins(S, k, L, Wd) { // midrib taper plus one lateral per serration tooth, each side
    const teeth = S.teeth || 20, out = [];
    for (let i = 0; i < teeth; i++) {
      const t = (i + 0.8) / teeth; if (t > 0.93) break;
      const ww = Wd * Math.max(0, S.prof(t)) * (1 + S.serr * 0.5) * 0.97; if (ww < Wd * 0.12) continue;
      const t0 = t - ww / L * (k === 'bleaf' ? 1.0 : 1.25); if (t0 < 0.015) continue;
      out.push({ t, t0, ww });
    }
    return out;
  }
  function cannaPaint(g, b, k, col, L, Wd, Ww, Hh, sc, S, frost) {
    const sd = Math.round(col[0] * 7 + col[1] * 3 + col[2] + L), lat = cannaVeins(S, k, L, Wd);
    // soft blotches: a coarse grid of slightly different greens, smoothed by scaling up
    const cw = Math.max(4, Math.round(Ww / 22)), ch = Math.max(8, Math.round(Hh / 22));
    const yel = mix(col, [168, 176, 70], 0.32), blu = mix(col, [30, 84, 70], 0.3), drk = shade(col, -0.16), lgt = shade(col, 0.1);
    const blot = noiseLayer(cw, ch, sd, (a, c2) => { const q = a < 0.18 ? yel : a < 0.34 ? blu : a < 0.6 ? drk : a < 0.8 ? lgt : col; return [q[0], q[1], q[2], 70 + c2 * 90]; });
    g.imageSmoothingEnabled = true; g.globalAlpha = 0.7; g.drawImage(blot, -Ww / 2, -Hh + 4, Ww, Hh); g.globalAlpha = 1;
    // finer mottling, then per-pixel cell grain
    const mid = noiseLayer(Math.max(8, Math.round(Ww / 6)), Math.max(16, Math.round(Hh / 6)), sd + 77, a => { const v = 96 + a * 64; return [v, v, v, 255]; });
    g.globalCompositeOperation = 'soft-light'; g.globalAlpha = 0.55; g.drawImage(mid, -Ww / 2, -Hh + 4, Ww, Hh);
    const fine = noiseLayer(Math.round(Ww / 2), Math.round(Hh / 2), sd + 991, a => { const v = 100 + a * 56; return [v, v, v, 255]; });
    g.globalAlpha = 0.6; g.drawImage(fine, -Ww / 2, -Hh + 4, Ww, Hh); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    // base of the leaflet a little lighter and yellower, the tip deeper
    let gr = g.createLinearGradient(0, 0, 0, -L);
    gr.addColorStop(0, css(mix(col, [190, 200, 110], 0.28), 0.55)); gr.addColorStop(0.22, css(col, 0)); gr.addColorStop(0.75, css(col, 0)); gr.addColorStop(1, css(shade(col, -0.22), 0.5));
    g.fillStyle = gr; g.fillRect(-Ww, -Hh, Ww * 2, Hh * 2);
    // the two halves catch light differently (the leaflet is folded along the midrib)
    gr = g.createLinearGradient(-Wd, 0, Wd, 0);
    gr.addColorStop(0, css(shade(col, -0.2), 0.5)); gr.addColorStop(0.46, css(shade(col, 0.04), 0.1)); gr.addColorStop(0.54, css(shade(col, -0.06), 0.15)); gr.addColorStop(1, css(shade(col, -0.12), 0.45));
    g.fillStyle = gr; g.fillRect(-Ww, -Hh, Ww * 2, Hh * 2);
    const ribC = mix(col, [214, 222, 160], 0.5), latC = mix(col, [196, 210, 150], 0.3);
    const veins = (ctx, cMid, cLat, cNet, wk) => {
      // faint net between laterals: short, wandering links
      if (cNet) {
        ctx.strokeStyle = cNet; ctx.lineWidth = Math.max(0.5, 0.7 * sc * wk); ctx.beginPath();
        for (let i = 0; i < lat.length - 1; i++) {
          const A = lat[i], B2 = lat[i + 1];
          for (const s of [-1, 1]) for (let q = 0; q < 6; q++) {
            const u = 0.15 + hash(sd + i * 13 + q, s + 5) * 0.75, ta = A.t0 + (A.t - A.t0) * u, tb = B2.t0 + (B2.t - B2.t0) * u;
            const xa = s * A.ww * u, ya = -L * ta, xb = s * B2.ww * u, yb = -L * tb, mx = (xa + xb) / 2 + (hash(sd + q, i) - 0.5) * Wd * 0.06, my = (ya + yb) / 2;
            ctx.moveTo(xa, ya); ctx.quadraticCurveTo(mx, my, xb, yb);
          }
        }
        ctx.stroke();
      }
      // laterals: straight-ish, bowing slightly toward the tip, ending in the tooth
      ctx.strokeStyle = cLat; ctx.lineCap = 'round';
      for (const v of lat) {
        const w0 = Math.max(0.7, Wd * 0.022 * wk * (1.2 - v.t * 0.6));
        ctx.lineWidth = w0; ctx.beginPath();
        for (const s of [-1, 1]) { ctx.moveTo(s * Wd * 0.02, -L * v.t0); ctx.quadraticCurveTo(s * v.ww * 0.5, -L * (v.t0 + (v.t - v.t0) * 0.62), s * v.ww, -L * v.t); }
        ctx.stroke();
      }
      // midrib: wide and pale at the base, thinning to a hair at the tip
      ctx.fillStyle = cMid; ctx.beginPath();
      const w0 = Math.max(1.4, Wd * 0.07 * wk), w1 = Math.max(0.4, Wd * 0.008);
      ctx.moveTo(-w0, 0); ctx.quadraticCurveTo(-w0 * 0.55, -L * 0.5, -w1, -L * 0.985); ctx.lineTo(w1, -L * 0.985); ctx.quadraticCurveTo(w0 * 0.55, -L * 0.5, w0, 0); ctx.closePath(); ctx.fill();
    };
    g.filter = 'blur(' + (0.5 * sc).toFixed(1) + 'px)';
    veins(g, css(ribC, 0.9), css(latC, 0.5), css(shade(col, 0.12), 0.22), 1);
    g.filter = 'none';
    g.fillStyle = css(shade(ribC, 0.25), 0.5); g.beginPath(); g.moveTo(-Wd * 0.012, 0); g.lineTo(-0.3, -L * 0.9); g.lineTo(0.3, -L * 0.9); g.lineTo(Wd * 0.012, 0); g.fill(); // a glint down the middle of the rib
    // cystolith hairs: the fine sandpaper speckle on top of every cannabis leaf
    for (let i = 0; i < 2600 * sc; i++) { const x = (hash(sd + i, 31) - 0.5) * Wd * 2, y = -hash(sd + i, 33) * L, w = 200 + hash(i, 35) * 50; g.fillStyle = `rgba(${w},${w + 4},${w - 20},${0.1 + hash(i, 37) * 0.16})`; g.fillRect(x, y, 0.9 * sc, 0.9 * sc); }
    // a paler rim along the serrated edge, the tooth tips lightest
    g.strokeStyle = css(mix(col, [200, 214, 140], 0.38), 0.55); g.lineWidth = Math.max(1.2, 2.4 * sc); outline(g, k, L, Wd); g.stroke();
    // bump: tissue raised and quilted between sunken veins, with the cell grain on top
    b.save(); outline(b, k, L, Wd); b.clip();
    b.fillStyle = '#9a9a9a'; b.fillRect(-Ww, -Hh, Ww * 2, Hh * 2);
    b.globalCompositeOperation = 'overlay'; b.globalAlpha = 0.3; b.drawImage(mid, -Ww / 2, -Hh + 4, Ww, Hh); b.globalAlpha = 0.16; b.drawImage(fine, -Ww / 2, -Hh + 4, Ww, Hh); b.globalCompositeOperation = 'source-over'; b.globalAlpha = 1;
    b.filter = 'blur(' + (2.2 * sc).toFixed(1) + 'px)'; veins(b, '#5e5e5e', '#6c6c6c', 'rgba(118,118,118,0.8)', 1.5); b.filter = 'none';
    b.restore();
    freeCanvas(blot, mid, fine);
    return true;
  }
  /* Painting a plant's leaf textures (often 25 of them) and handing them to the graphics chip is most of the wait when a plant is built, and
     it used to happen in one go, right as the plant slid into view. softBuild spreads it out: the first try only notes which textures are
     missing (DRY), then each call paints and uploads one or two, and the plant is built once they are all there. Returns null until then. */
  let DRY = null; const warm = new Map();
  const stubTex = (key, aspect) => ({ key, aspect, mat: stubTex.m || (stubTex.m = new T.MeshBasicMaterial()), depth: null });
  function softBuild(id, sig, p, S, opt, rend) {
    let w = warm.get(id); if (!w || w.sig !== sig) warm.set(id, w = { sig, jobs: [], tries: 0 });
    if (w.jobs.length) {
      const t0 = performance.now();
      do { const t = w.jobs.shift()(); if (t && rend && rend.initTexture) w.jobs.unshift(() => { rend.initTexture(t.mat.map); }, () => { rend.initTexture(t.mat.bumpMap); }); } while (w.jobs.length && performance.now() - t0 < 5);
      return null;
    }
    if (w.tries++ > 2) { warm.delete(id); return build(p, S, opt); } // more textures than the cache holds: build it the old way
    let g, jobs; DRY = []; try { g = build(p, S, opt); } catch (e) { warm.delete(id); throw e; } finally { jobs = DRY; DRY = null; }
    if (g) { warm.delete(id); return g; }
    const seen = new Set(); w.jobs = jobs.filter(j => !seen.has(j.key) && seen.add(j.key)); return null;
  }
  function leafTex(k, col, frac, sig, fx, gloss, lk) { // fx: what goes on inside the leaf (leafpaint.js), with its key
    lk = lk || {};
    // coarse key: tiny colour shifts from day to day reuse the same texture instead of making a new one (each is several MB of GPU memory)
    const key = [HI ? 'H' : 'L', k, col.map(v => Math.round(v / 14) * 14).join(','), /\|mut:/.test(sig) ? (Math.round(frac * 10) / 10).toFixed(1) : '', sig, fx ? fx.key : '', lk.id || '', lk.cn ? (LEAF_HD ? 'cni' : 'cn') : ''].join('|');
    let t = texCache.get(key);
    if (t) { t.used = performance.now(); return t; }
    if (DRY) { const hi = HI, hd = LEAF_HD, far = FAR; DRY.push(() => { const o = [HI, LEAF_HD, FAR]; HI = hi; LEAF_HD = hd; FAR = far; try { return leafTex(k, col, frac, sig, fx, gloss, lk); } finally { [HI, LEAF_HD, FAR] = o; } }); DRY[DRY.length - 1].key = key; return stubTex(key, SHAPES[k].a * 2.25); }
    const S = SHAPES[k], Hh = HI ? (LOWMEM ? 512 : COARSE_DEVICE ? 768 : 1024) : (LOWMEM ? 256 : COARSE_DEVICE ? 384 : 512), Ww = Math.max(48, Math.round(Hh * S.a * 2.25 / 8) * 8), sc = Hh / 512;
    const cv = document.createElement('canvas'); cv.width = Ww; cv.height = Hh;
    const bv = document.createElement('canvas'); bv.width = Ww; bv.height = Hh;
    const g = cv.getContext('2d'), b = bv.getContext('2d');
    const L = Hh - 8, Wd = S.a * L;
    g.translate(Ww / 2, Hh - 4); b.translate(Ww / 2, Hh - 4);
    b.fillStyle = '#000'; b.fillRect(-Ww, -Hh, Ww * 2, Hh * 2);
    // albedo
    outline(g, k, L, Wd);
    const base = css(col);
    g.fillStyle = base; g.fill();
    g.save(); g.clip();
    const cn = !!lk.cn && (k === 'lance' || k === 'bleaf');
    if (cn) cannaPaint(g, b, k, col, L, Wd, Ww, Hh, sc, S); else {
    let gr = g.createLinearGradient(0, 0, 0, -L);
    gr.addColorStop(0, css(shade(col, 0.12), 0.6)); gr.addColorStop(0.25, css(col, 0)); gr.addColorStop(0.85, css(shade(col, -0.12), 0.35)); gr.addColorStop(1, css(shade(col, -0.2), 0.5));
    g.fillStyle = gr; g.fillRect(-Ww, -Hh, Ww * 2, Hh * 2);
    gr = g.createLinearGradient(-Wd, 0, Wd, 0);
    gr.addColorStop(0, css(shade(col, -0.18), 0.55)); gr.addColorStop(0.42, css(col, 0)); gr.addColorStop(0.5, css(shade(col, 0.1), 0.35)); gr.addColorStop(0.58, css(col, 0)); gr.addColorStop(1, css(shade(col, -0.18), 0.55));
    g.fillStyle = gr; g.fillRect(-Ww, -Hh, Ww * 2, Hh * 2);
    // cell mottling
    for (let i = 0; i < 1400 * sc; i++) {
      const x = (hash(i, 3) - 0.5) * Ww, y = -hash(i, 5) * Hh, r = (0.6 + hash(i, 7) * 2.2) * sc;
      g.fillStyle = css(shade(col, (hash(i, 9) - 0.5) * 0.16), 0.18); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    }
    // veins: midrib, laterals, faint net
    const vein = (ctx, c1, c2, w1, w2) => {
      ctx.strokeStyle = c1; ctx.lineWidth = w1; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -L * 0.97); ctx.stroke();
      if (S.fern || S.lobed) {
        if (S.lobed) for (const a of [-1.25, -0.62, 0.62, 1.25]) { ctx.beginPath(); ctx.moveTo(0, -L * 0.05); ctx.quadraticCurveTo(Math.sin(a) * Wd * 0.4, -L * 0.3, Math.sin(a) * Wd * 0.95, -L * 0.5 - Math.cos(a) * L * 0.42); ctx.stroke(); }
        return;
      }
      if (S.ribs) { // strawberry: straight side veins, one to each tooth, sunk so deep that the leaf looks pleated
        const rib = (dy, col, w) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); for (let i = 0; i < S.ribs - 1; i++) { const t1 = 0.24 + 0.76 * (i + 0.62) / S.ribs, t0 = 0.03 + 0.8 * Math.pow((i + 0.3) / S.ribs, 1.12), e = Wd * S.prof(Math.min(0.99, t1)) * 0.97; for (const s of [-1, 1]) { ctx.moveTo(0, -L * (t0 + dy)); ctx.quadraticCurveTo(s * e * 0.5, -L * (lerp(t0, t1, 0.55) + dy), s * e, -L * (t1 + dy)); } } ctx.stroke(); };
        if (ctx === g) { ctx.save(); ctx.filter = 'blur(' + (3.2 * sc).toFixed(1) + 'px)'; rib(0.034, css(shade(col, 0.13), 0.42), L * 0.034); rib(-0.02, css(shade(col, -0.24), 0.4), L * 0.028); ctx.restore(); } else { ctx.save(); ctx.filter = 'blur(' + (5 * sc).toFixed(1) + 'px)'; rib(0, '#828282', L * 0.03); ctx.restore(); return; }
        rib(0, c2, w2 * 1.3); return;
      }
      ctx.strokeStyle = c2; ctx.lineWidth = w2; ctx.beginPath();
      const nv = k === 'rosette' ? 6 : k === 'ovate' || k === 'cotyl' ? 7 : Math.round(clamp(L / 34, 6, 16) * (k === 'lance' || k === 'bleaf' ? 1.4 : 1));
      for (let i = 1; i <= nv; i++) {
        const t = i / (nv + 1), y0 = -L * t, ww = Wd * (S.prof ? S.prof(Math.min(1, t + 0.08)) : 1) * 0.94;
        ctx.moveTo(0, y0); ctx.quadraticCurveTo(ww * 0.45, y0 - L * 0.02, ww, y0 - L * 0.1);
        ctx.moveTo(0, y0); ctx.quadraticCurveTo(-ww * 0.45, y0 - L * 0.02, -ww, y0 - L * 0.1);
      }
      ctx.stroke();
    };
    g.filter = 'blur(' + (0.6 * sc).toFixed(1) + 'px)';
    if (lk.vein) vein(g, css(lk.vein, 0.95 * (lk.vk || 0.8)), css(lk.vein, 0.55 * (lk.vk || 0.8)), Math.max(2, Wd * 0.05), Math.max(1, Wd * 0.02)); // coloured veins (kratom's red, green and white vein)
    else vein(g, css(shade(col, 0.18), 0.55), css(shade(col, 0.1), lk.prom ? 0.4 : 0.22), Math.max(1.6, Wd * 0.045), Math.max(0.7, Wd * 0.014));
    g.filter = 'none';
    g.strokeStyle = css(shade(col, 0.12), 0.18); g.lineWidth = 0.8;
    for (let i = 0; i < 70; i++) { const x = (hash(i, 21) - 0.5) * Wd * 1.6, y = -hash(i, 23) * L; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (hash(i, 25) - 0.5) * 16, y - 6 - hash(i, 27) * 10); g.stroke(); }
    // bump: leaf body raised, veins sunk (drawn here, where vein() lives: v1.03 called it from outside this block, so every
    // leaf that isn't a cannabis leaflet threw and the whole room, garden and kitchen fell back to the flat drawings)
    b.save(); outline(b, k, L, Wd); b.fillStyle = '#9a9a9a'; b.fill();
    b.clip(); b.filter = 'blur(' + (1.4 * sc).toFixed(1) + 'px)'; if (S.ribs) b.filter = 'blur(' + (3.4 * sc).toFixed(1) + 'px)'; vein(b, S.ribs ? '#848484' : '#6a6a6a', '#888888', Math.max(2.4, Wd * (S.ribs ? 0.035 : 0.06)), Math.max(1, Wd * 0.02)); b.filter = 'none'; b.restore();
    }
    g.restore();
    // pigment, fading and damage recolour the painted leaf from within, before the resin goes on top
    if (fx && window.LEAFPAINT) LEAFPAINT.apply(g, b, { L, Wd, Ww, Hh, col, prof: S.prof ? t => S.prof(t) * (1 + (S.serr || 0) * 0.5) : null, seed: k.length * 11 + Math.round(S.a * 100), step: fx.tone && fx.tone.soft && !fx.hurt ? (fx.tone.rk ? 2 : 4) : HI ? 2 : 1.5,
      lat: S.fern || S.lobed || !S.prof ? null : cn ? { n: S.teeth, slope: Wd / L * (k === 'bleaf' ? 1 : 1.25), off: -0.8 } : { n: S.ribs ? S.ribs + 1 : (k === 'rosette' ? 6 : k === 'ovate' || k === 'cotyl' ? 7 : Math.round(clamp(L / 34, 6, 16) * (k === 'lance' || k === 'bleaf' ? 1.4 : 1))) + 1, slope: 0.1, off: 0 } }, fx);
    // Mutation patterns are painted within each blade, not as a whole-leaf colour swap.
    // This gives variegated/albino plants recognisable sectoring and webbed leaves their fused tissue detail.
    const mm = /\|mut:([^|]+)/.exec(sig), muts = new Set(mm ? mm[1].split(',') : []);
    if (muts.size && (muts.has('variegated') || muts.has('albino') || muts.has('webbed'))) {
      g.save(); outline(g, k, L, Wd); g.clip();
      const seed = Math.round(Wd * 17 + L * 3 + frac * 91), rnd = n => hash(seed + n * 13, seed + n * 29);
      if (muts.has('variegated')) {
        // Irregular pale chimera ribbons follow the midrib and lateral veins, with soft, broken edges.
        for (let q = 0; q < 4; q++) {
          const side = q % 2 ? -1 : 1, t0 = 0.12 + rnd(q + 1) * 0.62, span = 0.14 + rnd(q + 8) * 0.24;
          g.beginPath();
          for (let j = 0; j <= 12; j++) { const u = j / 12, y = -L * (t0 + u * span), x = side * Wd * (0.08 + 0.62 * Math.sin((u * 0.82 + 0.12) * Math.PI) + (rnd(q * 20 + j) - 0.5) * 0.08), w = Wd * (0.035 + 0.045 * Math.sin(u * Math.PI)); if (!j) g.moveTo(x, y); else g.lineTo(x, y); }
          for (let j = 12; j >= 0; j--) { const u = j / 12, y = -L * (t0 + u * span), x = side * Wd * (0.08 + 0.62 * Math.sin((u * 0.82 + 0.12) * Math.PI) + (rnd(q * 20 + j) - 0.5) * 0.08), w = Wd * (0.035 + 0.045 * Math.sin(u * Math.PI)); g.lineTo(x - side * w, y); }
          g.closePath(); g.fillStyle = `rgba(224,226,174,${0.24 + rnd(q + 30) * 0.22})`; g.fill();
        }
      }
      if (muts.has('albino')) {
        const side = rnd(77) > 0.5 ? 1 : -1; g.beginPath();
        g.moveTo(0, -L * (0.08 + rnd(78) * 0.2));
        for (let j = 0; j <= 18; j++) { const u = j / 18, y = -L * (0.12 + u * 0.76), x = side * Wd * (0.08 + 0.58 * Math.sin(Math.PI * u * 0.92)); g.lineTo(x, y); }
        g.lineTo(0, -L * 0.88); g.closePath(); g.fillStyle = 'rgba(239,238,208,0.48)'; g.fill();
      }
      if (muts.has('webbed')) {
        g.strokeStyle = 'rgba(35,76,43,0.42)'; g.lineWidth = Math.max(1.1, Wd * 0.018);
        for (let j = 1; j <= 5; j++) { const y = -L * (0.12 + j * 0.13), w = Wd * (0.18 + 0.68 * Math.sin(Math.PI * j / 7)); g.beginPath(); g.moveTo(-w, y + L * 0.045); g.quadraticCurveTo(0, y - L * 0.025, w, y + L * 0.045); g.stroke(); }
      }
      g.restore();
    }
    const fz = /^f([\d.]+)/.exec(sig);
    if (k === 'bleaf') { // bud leaves: margins a shade darker, then resin
      outline(g, k, L, Wd); g.save(); g.clip();
      g.filter = 'blur(' + (3 * sc).toFixed(1) + 'px)'; g.strokeStyle = css(mix(col, [46, 26, 34], 0.6), 0.35); g.lineWidth = Wd * 0.1; outline(g, k, L, Wd); g.stroke(); g.filter = 'none';
// resin lies thick where the leaf leaves the cola and thins out toward its tip. Inspect stands real heads on it, so there it is only a fine dust between them
      const fa = Math.min(1.5, fz ? +fz[1] || 0 : 0), pale = mix([222, 226, 214], col.map(v => v / Math.max(1, ...col) * 255), 0.22), n = LEAF_HD ? 5200 : 3400;
      if (fa) { const gr = g.createLinearGradient(0, 0, 0, -L); gr.addColorStop(0, css(pale, (LEAF_HD ? 0.2 : 0.4) * fa)); gr.addColorStop(0.3, css(pale, (LEAF_HD ? 0.11 : 0.24) * fa)); gr.addColorStop(0.7, css(pale, 0.03 * fa)); gr.addColorStop(1, css(pale, 0)); g.fillStyle = gr; g.fillRect(-Ww, -Hh, Ww * 2, Hh * 2); }
      for (let i = 0; i < n * fa; i++) {
        const t = hash(i, 41), q = hash(i, 43) * 2 - 1; if (hash(i, 45) > 1 - 0.85 * sm01((t - 0.15) / 0.7) + 0.25 * q * q) continue;
        const r = (LEAF_HD ? 0.3 + hash(i, 47) * 0.3 : 0.5 + hash(i, 47) * 0.5) * sc, k1 = 0.88 + hash(i, 49) * 0.24; g.fillStyle = css(pale.map(v => Math.min(255, v * k1)), 0.35 + hash(i, 51) * 0.35); g.beginPath(); g.arc(q * Wd, -t * L, r, 0, TAU); g.fill();
      }
      g.restore();
    }
    if (fz && k !== 'bleaf') { // late bloom: resin dusts the upper fan leaves, thickest along the midrib and near the stem
      const fa = Math.min(1.5, +fz[1] || 0); outline(g, k, L, Wd); g.save(); g.clip(); // capped: a frost level of 1 once ran into the symptom digits and froze the game
      for (let i = 0; i < 3000 * sc * fa; i++) { const t = Math.pow(hash(i, 61), 1.3), x = (hash(i, 63) - 0.5) * Wd * 2 * Math.pow(hash(i, 65), 0.7), y = -t * L; if (hash(i, 67) > 1.1 - t * 0.7) continue; const r = (0.2 + hash(i, 69) * 0.3) * sc, w = 200 + hash(i, 71) * 40; g.fillStyle = `rgba(${w},${w},${w - 16},${0.4 + hash(i, 73) * 0.4})`; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
      g.restore();
    }
    outline(g, k, L, Wd); g.strokeStyle = css(shade(col, -0.25), 0.35); g.lineWidth = 0.8 * sc; g.stroke();
    const map = new T.CanvasTexture(cv); map.encoding = T.sRGBEncoding; map.anisotropy = HI ? 8 : 4;
    const bump = new T.CanvasTexture(bv);
    const gl = lk.gloss != null ? lk.gloss : gloss ? 0.5 : 0.1;
    const mat = new T.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: (HI ? 0.35 : 0.55) * (cn ? (LEAF_HD ? 0.3 : 1.15) : 1), alphaTest: 0.45, alphaToCoverage: true, side: T.DoubleSide, roughness: cn ? (k === 'bleaf' ? 0.7 : 0.64) : 0.82 - gl * 0.4, metalness: 0, vertexColors: true }); // cannabis leaves have a soft satin sheen that shows the quilting
    // the underside: paler and duller on most leaves, gold-bronze on durian. Shaded in windify() via gl_FrontFacing
    const tu = fx && fx.tone && fx.tone.u, un = lk.under || tu || shade(col, 0.28), uk = lk.under ? (lk.uk || 0.6) : tu ? 0.15 + 0.35 * fx.tone.k : k === 'bleaf' ? 0.2 : 0.55;
    mat.userData.under = [0, 1, 2].map(i => clamp(1 + (Math.min(lin(un[i]) / lin(col[i]), lk.under ? 14 : 3.2) - 1) * uk, 0.4, 14));
    const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map, alphaTest: 0.45, side: T.DoubleSide });
    t = { key, mat, depth, aspect: S.a * 2.25, used: performance.now() };
    texCache.set(key, t);
    if (texCache.size > TEX_MAX) { // drop the least recently used
      const old = [...texCache.values()].sort((x, y) => x.used - y.used).slice(0, Math.ceil(TEX_MAX / 4));
      for (const o of old) { o.mat.map.dispose(); o.mat.bumpMap.dispose(); o.mat.dispose(); o.depth.dispose(); texCache.delete(o.key); }
    }
    return t;
  }

  /* ---------- leaf geometry: folded along the midrib, arched along its length ---------- */
  const geoCache = new Map();
  let HI = false; // level of detail: Inspect builds high, tent sprites low
  let LEAF_HD = false; // true while building for Inspect
  // How far off a plant is: 0 the full plant, 1 right beside the opened one, 2 a few steps back, 3 across the room, behind or off screen (see lodFor). The plant keeps
  // its shape, leaves, buds and colours; what shrinks is the number of triangles in parts too small to make out from there.
  let FAR = 0;
  const FARC = [ // cal: hop scales grow and thin out to cover the same cone; br: the same for cannabis bracts; frost: glints per calyx to match; hair: stigma width; sx, sy: leaf mesh
    { cal: 1, br: 1, frost: 1, hair: 1 }, { cal: 1.12, br: 1, frost: 1, hair: 1.1, sx: 6, sy: 12 }, { cal: 1.45, br: 1.15, frost: 1, hair: 1.4, sx: 4, sy: 8 }, { cal: 2.6, br: 1.5, frost: 1, hair: 2.2, sx: 2, sy: 4 }];
  let ROOM_BUDGET_SCALE = 1; // shared room-wide flower complexity budget; protects full late-flower rooms
  function leafGeo(aspect, fold, bend, ruffle, cannabis, morph, lite) {
    // Cannabis leaflets get a denser, genuinely cupped 3D surface in both the room and Inspect
    // views. The old low-detail plane could look like a paper cut-out when the camera moved.
    const key = [FAR ? 'f' + FAR : HI ? 'h' : 'l', cannabis ? (LEAF_HD ? 'ci' : 'c') : 'g', (morph || '') + (lite ? 'lt' : ''), aspect.toFixed(3), fold.toFixed(2), bend.toFixed(2), ruffle.toFixed(2)].join('|');
    let g = geoCache.get(key); if (g) return g;
    ruffle = Math.round(ruffle * 10) / 10;
    // the full 18 x 32 surface is for Inspect; at room distance 8 x 16 gives the same cupped shape for a fraction of the triangles
    const sx = FAR ? FARC[FAR].sx : cannabis ? (HI ? (LEAF_HD ? 18 : 8) : 6) : (HI ? (ruffle > 1 ? 22 : ruffle > 0.5 ? 12 : 6) : (ruffle > 1 ? 10 : ruffle > 0.5 ? 6 : 3));
    const sy = FAR ? FARC[FAR].sy : cannabis ? (HI ? (LEAF_HD ? 32 : 16) : 12) : (HI ? (ruffle > 1 ? 40 : ruffle > 0.5 ? 24 : 16) : (ruffle > 1 ? 18 : ruffle > 0.5 ? 10 : 6));
    g = lite && !FAR ? new T.PlaneGeometry(1, 1, 4, 8) : new T.PlaneGeometry(1, 1, sx, sy); // lite: leaflets a couple of cm long
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      let x = P.getX(i) * aspect; const y = P.getY(i) + 0.5, ax = Math.min(1, Math.abs(x) / Math.max(0.01, aspect / 2));
      // Mutation-specific leaflet architecture: webbed leaves broaden the tissue bridges; freak leaves
      // develop asymmetric, irregular margins and a wandering midrib instead of only changing colour.
      if (cannabis && morph === 'webbed') x *= 1 + 0.16 * Math.sin(y * Math.PI * 5) * Math.pow(ax, 1.4);
      if (cannabis && morph === 'freak') x += Math.sin(y * 19 + x * 11) * 0.035 * Math.pow(y, 0.7) + Math.sin(y * 7) * 0.018;
      // A raised midrib, shallow quilt between veins, cupped margins and a slight natural twist.
      // Keep this subtle: the painted vein map supplies the fine detail; geometry supplies the silhouette in light.
      const rib = cannabis ? Math.pow(1 - ax, 2.4) * Math.sin(Math.PI * y) * (morph === 'freak' ? 0.075 : 0.055) : 0;
      const quilt = cannabis ? Math.sin(y * (morph === 'webbed' ? 23 : 31) + ax * 8) * Math.pow(ax, 1.7) * (morph === 'webbed' ? 0.012 : LEAF_HD ? 0.0028 : 0.006) : 0;
      const edgeCurl = cannabis ? Math.pow(ax, 2.2) * (0.018 + 0.012 * Math.sin(y * 18 + x * 9)) : 0;
      const twist = cannabis ? Math.sin(y * Math.PI * 1.3) * x * 0.035 : 0;
      let z = Math.abs(x) * fold - bend * y * y + rib + quilt + edgeCurl + twist
        + ruffle * Math.sin(y * 15 + x * 7) * ax * ax * 0.1 - ruffle * ax * ax * 0.03
        + (ruffle > 0.9 ? (ruffle - 0.9) * Math.sin(y * 36 + x * 19) * ax * ax * ax * 0.16 : 0)
        + (morph === 'freak' ? Math.sin(y * 27 + x * 17) * ax * ax * 0.028 : 0)
        + (morph === 'webbed' ? Math.sin(y * 12) * ax * 0.012 : 0);
      P.setXYZ(i, x, y * (1 - bend * 0.12), z);
    }
    g.computeVertexNormals();
    if (HI && !FAR) { // the same leaf with fewer triangles over the same points, for Inspect while the whole plant is in view (merge, drawInspect)
      const h = sx / 2, st = h >= 9 && h % 3 === 0 ? 3 : h >= 6 ? 2 : 1, cl = []; for (let c = 0; c < h; c += st) cl.push(c); const cols = cl.concat(h, cl.map(c => sx - c).reverse()), ix = []; // always a column on the midrib, where the leaf folds
      for (let y = 0; y < sy; y += 2) for (let c = 0; c < cols.length - 1; c++) { const a = y * (sx + 1) + cols[c], b = (y + 2) * (sx + 1) + cols[c], d = (y + 2) * (sx + 1) + cols[c + 1], e = y * (sx + 1) + cols[c + 1]; ix.push(a, b, e, b, d, e); }
      g.userData.lo = ix;
    }
    geoCache.set(key, g); return g;
  }

  /* ---------- wind: plants sway gently; leaves flutter. One shared clock for every plant ---------- */
  const WIND = { t: { value: 0 }, amp: { value: 1 } };
  function windify(m, leafy, pts) {
    if (!m || m.userData.wind) return; m.userData.wind = 1;
    // Real plants mostly stand still: a slow swell bends the whole plant a little now and then, and each leaf
    // flaps on its own stalk at its own pace (wph: one random phase per leaf), tip more than base. No wave runs
    // through the canopy. Trichome glints (pts) ride the same bend so the frost stays stuck to the buds.
    m.onBeforeCompile = sh => {
      sh.uniforms.uWT = WIND.t; sh.uniforms.uWA = WIND.amp;
      sh.vertexShader = 'uniform float uWT;\nuniform float uWA;\n' + (leafy ? 'attribute float wph;\n' : '') + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          vec4 wo = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float ph = wo.x * 0.031 + wo.z * 0.027;
          float h = max(transformed.y, 0.0);
          float gust = 0.55 + 0.45 * sin(uWT * 0.31 + ph) * sin(uWT * 0.17 + ph * 0.7);
          float k = h * h * 0.000035 * uWA * gust;
          transformed.x += (sin(uWT * 0.9 + ph) + 0.3 * sin(uWT * 1.9 + ph * 1.7)) * k;
          transformed.z += cos(uWT * 0.7 + ph * 1.3) * k * 0.6;
          ${leafy ? 'if (wph >= 0.0) { float lp = wph * 6.2831; float fl = sin(uWT * (2.0 + wph * 1.8) + lp) * (0.55 + 0.45 * sin(uWT * 0.45 + lp * 1.3)); float lk = min(h * 0.03, 1.0) * uWA * (0.4 + gust * 0.6); transformed += objectNormal * fl * uv.y * uv.y * 0.32 * lk; }' : ''}
        }`);
      if (pts) { // resin heads are tiny glass balls: each one flashes when it faces you, so the frost sparkles as the view turns
        // (no time term, so a still view stays still and costs nothing). Far away they stay at least a pixel and a half,
        // so a frosty cola reads as glittering white; up close a head is a pin-prick of light, never a blob.
        sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
          vec3 gwp = (modelMatrix * vec4(position, 1.0)).xyz;
          vec3 gn = normalize(fract(sin(position * vec3(12.9898, 78.233, 37.719) + position.yzx * 4.1) * 43758.5453) * 2.0 - 1.0);
          float gsp = pow(abs(dot(gn, normalize(cameraPosition - gwp))), 6.0);
          vColor *= 0.72 + 0.6 * gsp;`).replace('#include <fog_vertex>', 'gl_PointSize = clamp(gl_PointSize * (0.7 + 1.1 * gsp), 1.8, 6.0);\n#include <fog_vertex>');
      }
    };
    const un = m.userData.under;
    if (un) {
      const ob = m.onBeforeCompile;
      m.onBeforeCompile = sh => {
        ob(sh);
        sh.uniforms.uUnder = { value: new T.Vector3(un[0], un[1], un[2]) };
        sh.fragmentShader = 'uniform vec3 uUnder;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          if (!gl_FrontFacing) diffuseColor.rgb *= uUnder;`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += diffuseColor.rgb * 0.035;`); // a little light always passes through a leaf
      };
    }
    if (m.userData.thin) { // bracts are thin leaf tissue: light from behind and from the side glows through, most where the skin turns away from you
      const ob = m.onBeforeCompile;
      m.onBeforeCompile = sh => {
        ob(sh); sh.uniforms.uVeil = { value: m.userData.veil || 0 }; sh.uniforms.uVeilC = { value: new T.Vector3(...m.userData.veilC) };
        // seen at a slant the resin heads overlap into a white bloom; seen square on, the green shows between them
        sh.fragmentShader = 'uniform float uVeil;\nuniform vec3 uVeilC;\n' + sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { float gz = 1.0 - saturate(dot(normal, normalize(vViewPosition))); diffuseColor.rgb = mix(diffuseColor.rgb, uVeilC * min(1.0, vColor.g * 1.15), min(0.6, uVeil * (0.04 + 0.2 * gz * gz + 0.85 * smoothstep(15.0, 170.0, vViewPosition.z)))); } // from further away the heads merge, so the bloom takes over from them`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          #if NUM_DIR_LIGHTS > 0
          {
            float edge = pow(1.0 - saturate(dot(geometry.normal, geometry.viewDir)), 2.0);
            vec3 thru = vec3(0.0);
            #pragma unroll_loop_start
            for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
              thru += directionalLights[i].color * pow(saturate(dot(-directionalLights[i].direction, normal) * 0.5 + 0.5), 2.0);
            }
            #pragma unroll_loop_end
            reflectedLight.directDiffuse += thru * diffuseColor.rgb * vec3(1.05, 1.06, 0.7) * (0.03 + 0.13 * edge);
          }
          #endif`);
      };
    }
    if (m.userData.flesh) { // fruit and petals: light soaks a little way round soft tissue, and the skin mirrors a soft window and the pale sky above (Inspect has no surroundings to reflect)
      const ob = m.onBeforeCompile, fl = m.userData.flesh;
      m.onBeforeCompile = sh => {
        ob(sh); sh.uniforms.uFS = { value: fl.s == null ? 1 : fl.s }; sh.uniforms.uFG = { value: fl.g }; sh.uniforms.uFW = { value: fl.w };
        sh.fragmentShader = 'uniform float uFS;\nuniform float uFG;\nuniform float uFW;\n' + sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          reflectedLight.directSpecular *= uFS; // velvet petals barely shine
          #if NUM_DIR_LIGHTS > 0
          { vec3 soak = vec3(0.0);
            #pragma unroll_loop_start
            for (int i = 0; i < NUM_DIR_LIGHTS; i++) { soak += directionalLights[i].color * (saturate((dot(normal, directionalLights[i].direction) + 0.6) / 1.6) - saturate(dot(normal, directionalLights[i].direction))); }
            #pragma unroll_loop_end
            reflectedLight.directDiffuse += soak * diffuseColor.rgb * mix(vec3(1.0), diffuseColor.rgb / max(0.02, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b))), 0.6) * uFW * 0.32; }
          #endif
          #if NUM_HEMI_LIGHTS > 0
          { vec3 gn = normalize(mix(geometryNormal, normal, 0.3)), rw = inverseTransformDirection(reflect(-geometry.viewDir, gn), viewMatrix);
            float fz = 0.04 + 0.3 * pow(1.0 - saturate(dot(gn, geometry.viewDir)), 5.0);
            float up = smoothstep(-0.35, 1.0, rw.y);
            vec3 w1 = normalize(vec3(0.62, 0.62, 0.48)); float d1 = dot(rw, w1); vec2 q1 = vec2(dot(rw, normalize(vec3(0.61, 0.0, -0.79))), dot(rw, vec3(-0.49, 0.78, -0.38))) / max(d1, 0.05);
            float box = step(0.0, d1) * smoothstep(0.34, 0.22, abs(q1.x)) * smoothstep(0.5, 0.34, abs(q1.y));
            vec3 w2 = normalize(vec3(-0.8, 0.25, 0.35)); float d2 = dot(rw, w2); float strip = step(0.0, d2) * smoothstep(0.2, 0.1, abs(dot(rw, normalize(vec3(0.4, 0.0, 0.92))) / max(d2, 0.05))) * smoothstep(0.9, 0.5, abs(rw.y - 0.2));
            reflectedLight.directSpecular += hemisphereLights[0].skyColor * fz * uFG * (up * 0.8 + box * 7.0 + strip * 2.4); }
          #endif`);
      };
    }
    if (m.userData.band) { // the same ridges painted on the skin: they carry the look where the heads are too small to draw, and darken the grooves between them
      const ob = m.onBeforeCompile;
      m.onBeforeCompile = sh => {
        ob(sh); sh.uniforms.uBand = { value: m.userData.band }; sh.uniforms.uBandC = { value: new T.Vector3(...m.userData.bandC) }; sh.uniforms.uBandD = { value: new T.Vector3(...m.userData.bandC.map(v => 0.5 * v * v * v)) }; sh.uniforms.uBandR = { value: m.map.repeat };
        sh.fragmentShader = 'uniform float uBand;\nuniform vec3 uBandC;\nuniform vec3 uBandD;\nuniform vec2 uBandR;\n' + bandGLSL + sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { float fb = frostBand(vUv / uBandR), fr = smoothstep(14.0, 60.0, vViewPosition.z); // close up the standing heads do the work
            diffuseColor.rgb = mix(mix(diffuseColor.rgb, diffuseColor.rgb * uBandD, uBand), uBandC * 0.56 * min(1.0, vColor.g * 1.2), fb * uBand * mix(0.12, 0.68, fr)); }`);
      };
    }
    m.customProgramCacheKey = () => (m.userData.thin ? 'thin' : '') + (m.userData.band ? 'band' : '') + (m.userData.flesh ? 'flesh' : '') + (leafy ? 'windL' : pts ? 'windP' : 'windS') + (un ? 'U' : '');
    m.needsUpdate = true;
  }

  /* ---------- batching: everything that shares a material merges into one mesh ---------- */
  function Batches() { this.m = new Map(); }
  Batches.prototype.add = function (key, mat, depth, geo, matrix, tint, info) {
    let b = this.m.get(key); if (!b) { b = { mat, depth, items: [] }; this.m.set(key, b); }
    const it = { geo, m: matrix, tint: tint || [1, 1, 1], info }; b.items.push(it); return it;
  };
  function merge(items) {
    let nv = 0, ni = 0;
    for (const it of items) { nv += it.geo.attributes.position.count; ni += it.geo.index ? it.geo.index.count : it.geo.attributes.position.count; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), C = new Float32Array(nv * 3), I = new Uint32Array(ni), WP = new Float32Array(nv);
    const v = new T.Vector3(), nm = new T.Matrix3();
    let vo = 0, io = 0, itn = 0; const pc = [0, 0, 0];
    for (const it of items) {
      const wp = it.info && it.info.still ? -1 : ((Math.sin(++itn * 12.9898 + nv * 0.013) * 43758.5453) % 1 + 1) % 1; // each part (leaf) its own wind phase; -1: a bud leaf, which moves only with its cola, so the frost stays on it
      const g = it.geo, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, ao = g.attributes.ao, tfA = g.attributes.tf, fzA = g.attributes.fz; // ao: baked crease shading (pods)
      nm.getNormalMatrix(it.m);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(it.m); P[(vo + i) * 3] = v.x; P[(vo + i) * 3 + 1] = v.y; P[(vo + i) * 3 + 2] = v.z;
        v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); N[(vo + i) * 3] = v.x; N[(vo + i) * 3 + 1] = v.y; N[(vo + i) * 3 + 2] = v.z;
        if (u) { U[(vo + i) * 2] = u.getX(i); U[(vo + i) * 2 + 1] = u.getY(i); }
        WP[vo + i] = wp;
        const o = ao ? ao.getX(i) : 1, tt = it.tint;
        if (typeof tt === 'function') { if (fzA) tt(fzA.getX(i), fzA.getY(i), fzA.getZ(i), pc); else tt(u ? u.getY(i) : 0, u ? u.getX(i) : 0, wp, pc); C[(vo + i) * 3] = pc[0] * o; C[(vo + i) * 3 + 1] = pc[1] * o; C[(vo + i) * 3 + 2] = pc[2] * o; } else // painted per vertex (fruit3d.js)
        if (tt.length === 6 && u) { const f = tfA ? tfA.getX(i) : u.getY(i); C[(vo + i) * 3] = (tt[0] + (tt[3] - tt[0]) * f) * o; C[(vo + i) * 3 + 1] = (tt[1] + (tt[4] - tt[1]) * f) * o; C[(vo + i) * 3 + 2] = (tt[2] + (tt[5] - tt[2]) * f) * o; } // base-to-tip shading of one leaflet
        else { C[(vo + i) * 3] = tt[0] * o; C[(vo + i) * 3 + 1] = tt[1] * o; C[(vo + i) * 3 + 2] = tt[2] * o; }
      }
      it.t0 = io / 3;
      if (g.index) for (let k = 0; k < g.index.count; k++) I[io + k] = g.index.getX(k) + vo;
      else for (let k = 0; k < p.count; k++) I[io + k] = vo + k;
      io += g.index ? g.index.count : p.count; vo += p.count; it.t1 = io / 3;
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.BufferAttribute(P, 3)); out.setAttribute('normal', new T.BufferAttribute(N, 3));
    out.setAttribute('uv', new T.BufferAttribute(U, 2)); out.setAttribute('color', new T.BufferAttribute(C, 3)); out.setAttribute('wph', new T.BufferAttribute(WP, 1));
    out.setIndex(new T.BufferAttribute(I, 1));
    if (LEAF_HD && items.some(it => it.geo.userData.lo)) {
      let n = 0; for (const it of items) n += it.geo.userData.lo ? it.geo.userData.lo.length : it.geo.index ? it.geo.index.count : it.geo.attributes.position.count;
      const J = new Uint32Array(n); let q = 0, v0 = 0;
      for (const it of items) { const g = it.geo, a = g.userData.lo || (g.index ? g.index.array : null), c = g.attributes.position.count; it.l0 = q; if (a) for (let k = 0; k < a.length; k++) J[q++] = a[k] + v0; else for (let k = 0; k < c; k++) J[q++] = v0 + k; it.l1 = q; v0 += c; }
      out.userData.lo = new T.BufferAttribute(J, 1);
    }
    out.computeBoundingSphere(); out.computeBoundingBox();
    return out;
  }
  let glintC = null; // a soft round trichome head with a bright core, so frost reads as sparkle, not square specks
  function glintTex() {
    if (glintC) return glintC;
    const N = 32, cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d');
    const gr = x.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2); gr.addColorStop(0, 'rgba(255,255,252,1)'); gr.addColorStop(0.3, 'rgba(250,252,246,0.95)'); gr.addColorStop(0.55, 'rgba(238,242,232,0.5)'); gr.addColorStop(0.8, 'rgba(230,234,224,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, N, N); glintC = new T.CanvasTexture(cv); return glintC;
  }
  Batches.prototype.dot = function (v, c) { (this.pts || (this.pts = [])).push(v.x, v.y, v.z); (this.pc || (this.pc = [])).push(c[0], c[1], c[2]); };
  let beadC = null; // a resin head seen through a lens: clear milky middle, darker belly, bright edge and one sharp glint
  function beadTex() {
    if (beadC) return beadC;
    const N = 64, cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d'), c = N / 2, R = N * 0.45;
    let g = x.createRadialGradient(c - R * 0.15, c - R * 0.25, R * 0.05, c, c, R);
    g.addColorStop(0, 'rgba(255,255,250,0.95)'); g.addColorStop(0.4, 'rgba(232,240,224,0.8)'); g.addColorStop(0.75, 'rgba(176,192,162,0.66)'); g.addColorStop(0.92, 'rgba(240,246,234,0.86)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.beginPath(); x.arc(c, c, R, 0, TAU); x.fill();
    g = x.createRadialGradient(c + R * 0.25, c + R * 0.45, 0, c + R * 0.25, c + R * 0.45, R * 0.5); g.addColorStop(0, 'rgba(255,255,250,0.55)'); g.addColorStop(1, 'rgba(255,255,250,0)'); x.fillStyle = g; x.beginPath(); x.arc(c, c, R * 0.9, 0, TAU); x.fill(); // light gathers on the far side of the bead
    g = x.createRadialGradient(c - R * 0.36, c - R * 0.42, 0, c - R * 0.36, c - R * 0.42, R * 0.3); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,0.95)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, N, N);
    beadC = new T.CanvasTexture(cv); return beadC;
  }
  Batches.prototype.toGroup = function () {
    const grp = new T.Group(); grp.userData.picks = [];
    if (this.frost) { const f = this.frost.group(); grp.add(f); grp.userData.frostG = f; }
    if (this.pts && this.pts.length) { // trichome frost as tiny glints
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.pts, 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.pc, 3));
      const pm = new T.Points(g, new T.PointsMaterial({ size: 0.13 * (this.gsz || 1), map: glintTex(), vertexColors: true, sizeAttenuation: true, transparent: true, opacity: 0.88, depthWrite: false, alphaTest: 0.03, toneMapped: false })); windify(pm.material, false, true); // not tone-mapped: a resin head catching the light is the brightest thing on the plant
      pm.userData.frost = true; grp.add(pm);
    }
    for (const [key, b] of this.m) {
      if (!b.items.length) continue;
      const geo = merge(b.items);
      const mesh = new T.Mesh(geo, b.mat); mesh.castShadow = true; mesh.receiveShadow = true;
      if (key !== 'post' && key !== 'root' && key !== 'net') windify(b.mat, !!b.depth);
      if (b.depth) mesh.customDepthMaterial = b.depth; // shadows are cast without the wind, so sway frames skip the shadow passes (plant3d shadowMode); if wind ever moves shadows, sway must set rNeed/gNeed
      if (/^fruit/.test(key)) mesh.userData.fruit = true;
      mesh.userData.key = key;
      mesh.userData.items = b.items.filter(it => it.info).map(it => ({ t0: it.t0, t1: it.t1, l0: it.l0, l1: it.l1, info: it.info }));
      grp.add(mesh);
    }
    return grp;
  };

  // orient a unit leaf (Y along the blade, +Z = upper surface) at origin O pointing along d
  const _x = new T.Vector3(), _y = new T.Vector3(), _z = new T.Vector3();
  function basis(O, d, up, L, Wscale) {
    _y.copy(d).normalize();
    _z.copy(up).addScaledVector(_y, -up.dot(_y)); if (_z.lengthSq() < 1e-6) _z.set(0, 0, 1); _z.normalize();
    _x.crossVectors(_y, _z).normalize();
    const m = new T.Matrix4().makeBasis(_x.clone().multiplyScalar(L * (Wscale || 1)), _y.clone().multiplyScalar(L), _z.clone().multiplyScalar(L));
    m.setPosition(O); return m;
  }

  /* ---------- stems: tapered tubes along a curve ---------- */
  function tube(pts, r0, r1, sides, vLen, irr) { // vLen: texture v runs with length (one repeat per vLen) instead of 0..1, and 'tf' keeps 0..1 for tints
    // irr { a, s, ov }: a living stem is never a perfect cone. It swells and narrows a little along its length (a), and its
    // cross-section is slightly flattened and lumpy rather than round (ov), turning as it goes. s seeds both.
    sides = sides || 7; if (HI) sides = Math.round(sides * 1.8); if (FAR) { sides = Math.min(FAR === 1 ? Math.round(sides * 1.3) : sides, [0, 10, 5, 4][FAR]); const st = FAR; if (st > 1 && pts.length > 4) pts = pts.filter((q, i) => i % st === 0 || i === pts.length - 1); }
    const n = pts.length, P = [], N = [], U = [], I = [], TF = [];
    const ia = irr ? irr.a || 0 : 0, ov = irr ? irr.ov || 0 : 0, is = irr ? irr.s || 0 : 0, f1 = 0.45 + hash(is, 401) * 0.5, f2 = 1.3 + hash(is, 402) * 1.2, p1 = hash(is, 403) * TAU, p2 = hash(is, 404) * TAU, po = hash(is, 405) * TAU, tw = (hash(is, 406) - 0.5) * 0.5;
    let prevN = null, run = 0;
    for (let i = 0; i < n; i++) {
      if (i) run += pts[i].distanceTo(pts[i - 1]);
      const t = i / (n - 1), tan = (i < n - 1 ? pts[i + 1].clone().sub(pts[i]) : pts[i].clone().sub(pts[i - 1])).normalize();
      const ref = prevN || (Math.abs(tan.y) < 0.9 ? UP : V(1, 0, 0));
      let nn = ref.clone().addScaledVector(tan, -ref.dot(tan));
      if (nn.lengthSq() < 1e-8) nn = V(0, 0, 1);
      nn.normalize(); prevN = nn;
      const bn = new T.Vector3().crossVectors(tan, nn);
      let r = lerp(r0, r1, Math.pow(t, 0.8));
      if (ia) r *= 1 + ia * (0.62 * Math.sin(run * f1 + p1) + 0.38 * Math.sin(run * f2 + p2)) * (0.4 + 0.6 * Math.min(1, t * 4)); // the flared base stays true
      const oa = po + run * tw;
      for (let k = 0; k <= sides; k++) {
        const a = k / sides * TAU, dir = nn.clone().multiplyScalar(Math.cos(a)).addScaledVector(bn, Math.sin(a));
        const q = pts[i].clone().addScaledVector(dir, ov ? r * (1 + ov * Math.cos(2 * (a - oa)) + ov * 0.45 * Math.cos(3 * a + p2 + run * 0.2)) : r);
        P.push(q.x, q.y, q.z); N.push(dir.x, dir.y, dir.z); U.push(k / sides, vLen ? run / vLen : t); if (vLen) TF.push(t);
      }
    }
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) {
      const a = i * (sides + 1) + k, b = a + sides + 1;
      I.push(a, a + 1, b, b, a + 1, b + 1); // facing out
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2));
    if (vLen) g.setAttribute('tf', new T.Float32BufferAttribute(TF, 1));
    g.setIndex(I); g.userData.r0 = r0; return g;
  }
  const bez = (a, b, c, d) => new T.CubicBezierCurve3(a, b, c, d);
  const ID = new T.Matrix4();
  const keyN = s => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 99991; return h; };

  /* ---------- hand training: bending a stem ---------- */
  // A stem can't stretch. From the point where it still gives (woody bases stay put, b.f) it arches so that the tied spot, b.s cm up
  // the stem, sits at b.q (measured from the base of this stem). handArc finds the arch with exactly the right length.
  function handArc(P, t, Q, l) {
    const D = Q.clone().sub(P); if (D.length() > l * 0.97) { D.setLength(l * 0.97); Q = P.clone().add(D); }
    const at = (h, k) => { const u = k / 14, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u; return V(P.x * a + (P.x + t.x * h) * b + Q.x * c, P.y * a + (P.y + t.y * h) * b + Q.y * c, P.z * a + (P.z + t.z * h) * b + Q.z * c); };
    let lo = 0, hi = l * 1.4, pts = null;
    for (let n = 0; n < 14; n++) { const h = (lo + hi) / 2; pts = []; let L = 0; for (let k = 0; k <= 14; k++) { pts.push(at(h, k)); if (k) L += pts[k].distanceTo(pts[k - 1]); } if (L > l) hi = h; else lo = h; }
    const e = pts[14].clone().sub(pts[13]).normalize(); return { pts, t: e, Q };
  }
  // how hard a bend is on the stem: 1 is where it creases. Young stems fold right over, woody ones hardly
  function handStrain(P, t, Q, l, r, wood) { const A = handArc(P, t, Q, l), th = Math.acos(clamp(t.dot(A.t), -1, 1)); return Math.max(th / lerp(2.35, 1.2, wood), th * (1.5 + r * 5) / Math.max(0.5, l)); }
  function handCurve(c0, L, bd, hr) {
    const pts = [], B0 = c0.getPoint(0); let s0 = 0, P = B0.clone(), t = c0.getTangent(0), last = null;
    bd.forEach((b, j) => {
      const s = Math.min(b.s, L * 0.98); if (s <= s0 + 0.5) return;
      if (!j) { const sF = s * b.f, n = Math.max(1, Math.round(sF / 1.5)); for (let i = 0; i < n; i++) pts.push(c0.getPointAt(sF * i / n / L)); P = c0.getPointAt(sF / L); t = c0.getTangentAt(sF / L); s0 = sF; }
      const A = handArc(P, t, B0.clone().add(V(b.q[0], b.q[1], b.q[2])), s - s0); pts.push(...A.pts.slice(j ? 1 : 0)); P = A.pts[14]; t = A.t; s0 = s; last = b;
    });
    if (!last) return c0;
    const r = L - s0, w = clamp((hr - last.h) / 24 / 3, 0, 1), n = Math.max(3, Math.min(24, Math.round(r / 1.2))), dir = t.clone(), goal = V(t.x * 0.12, 1, t.z * 0.12).normalize(); // past the tie the soft tip turns back up to the light over about three days
    if (r > 0.4) for (let i = 1; i <= n; i++) { const d = i / n * r, k = w * (1 - Math.exp(-d / Math.max(2.5, Math.min(9, r * 0.3)))); dir.copy(t).lerp(goal, k).normalize(); P = P.clone().addScaledVector(dir, r / n); if (P.y < 0.8) P.y = 0.8; pts.push(P); }
    const c = new T.CatmullRomCurve3(pts, false, 'centripetal'); c.arcLengthDivisions = clamp(pts.length * 5, 60, 160); return c;
  }

  // stem bark/skin texture: fine vertical striations
  let stemTexCache = null;
  function stemTex() {
    if (stemTexCache) return stemTexCache;
    // six ridges and grooves running up the stem, with fine hairs
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 256; const g = cv.getContext('2d');
    const bv = document.createElement('canvas'); bv.width = 128; bv.height = 256; const b = bv.getContext('2d');
    for (let x = 0; x < 128; x++) {
      const ph = (x / 128) * 6 % 1, ridge = Math.pow(Math.sin(Math.PI * ph), 0.7);
      const v = Math.round(206 + ridge * 40);
      g.fillStyle = `rgb(${v},${v},${Math.round(v * 0.96)})`; g.fillRect(x, 0, 1, 256);
      const bb = Math.round(110 + ridge * 90); b.fillStyle = `rgb(${bb},${bb},${bb})`; b.fillRect(x, 0, 1, 256);
    }
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(255,255,255,${0.12 + hash(i, 6) * 0.2})`; g.fillRect(hash(i, 5) * 128, hash(i, 7) * 256, 1, 2 + hash(i, 8) * 3); }
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(40,30,20,${0.05 + hash(i, 9) * 0.08})`; g.fillRect(hash(i, 10) * 128, hash(i, 11) * 256, 1 + hash(i, 12) * 2, 20 + hash(i, 13) * 60); }
    const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(1, 3); t.encoding = T.sRGBEncoding;
    const bt = new T.CanvasTexture(bv); bt.wrapS = bt.wrapT = T.RepeatWrapping; bt.repeat.set(1, 3);
    stemTexCache = { t, bt }; return stemTexCache;
  }
  // cannabis stem skin: a soft-angled, grooved stem (lighter ribs, darker channels), long fibres running up it,
  // faint mottling, and a fuzz of fine hairs that catch the light. v repeats every few cm along the stem (tube vLen).
  let cStemC = null;
  function cannaStemTex() {
    if (cStemC) return cStemC;
    const W = 128, Hh = 256, cv = document.createElement('canvas'); cv.width = W; cv.height = Hh; const g = cv.getContext('2d');
    const bv = document.createElement('canvas'); bv.width = W; bv.height = Hh; const b = bv.getContext('2d');
    for (let x = 0; x < W; x++) { // six ribs round the stem: pale ridges, darker grooves between
      const ph = (x / W) * 6 % 1, ridge = Math.pow(Math.sin(Math.PI * ph), 0.55), v = Math.round(204 + ridge * 34 + (hash(x, 31) - 0.5) * 8);
      g.fillStyle = `rgb(${v},${Math.round(v * 1.01)},${Math.round(v * 0.93)})`; g.fillRect(x, 0, 1, Hh);
      const bb = Math.round(100 + ridge * 110); b.fillStyle = `rgb(${bb},${bb},${bb})`; b.fillRect(x, 0, 1, Hh);
    }
    for (let i = 0; i < 260; i++) { // long fibres: thin light and dark threads running up the stem
      const x = hash(i, 32) * W, y = hash(i, 33) * Hh, L = 30 + hash(i, 34) * 140, lt = hash(i, 35) < 0.55, a = 0.06 + hash(i, 36) * 0.1;
      g.strokeStyle = lt ? `rgba(255,255,235,${a})` : `rgba(50,40,24,${a})`; g.lineWidth = 0.6 + hash(i, 37) * 0.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (hash(i, 38) - 0.5) * 2, y + L); g.stroke();
      if (y + L > Hh) { g.beginPath(); g.moveTo(x, y - Hh); g.lineTo(x, y + L - Hh); g.stroke(); } // wraps so the repeat has no seam
      b.strokeStyle = lt ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.18)'; b.lineWidth = 0.8; b.beginPath(); b.moveTo(x, y); b.lineTo(x, y + L); b.stroke();
    }
    for (let i = 0; i < 26; i++) { // soft mottling: patches a little warmer or paler
      const x = hash(i, 39) * W, y = hash(i, 40) * Hh, r = 8 + hash(i, 41) * 22, gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, hash(i, 42) < 0.5 ? 'rgba(120,80,40,0.08)' : 'rgba(255,255,230,0.08)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 700; i++) { // fine hairs, angled up the stem, bright tips
      const x = hash(i, 43) * W, y = hash(i, 44) * Hh, L = 2 + hash(i, 45) * 4, a = (hash(i, 46) - 0.5) * 1.1;
      g.strokeStyle = `rgba(250,252,240,${0.22 + hash(i, 47) * 0.3})`; g.lineWidth = 0.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * L, y - Math.cos(a) * L); g.stroke();
      b.fillStyle = 'rgba(255,255,255,0.35)'; b.fillRect(x, y - L, 1, L);
    }
    const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.encoding = T.sRGBEncoding; t.anisotropy = 4;
    const bt = new T.CanvasTexture(bv); bt.wrapS = bt.wrapT = T.RepeatWrapping;
    cStemC = { t, bt }; return cStemC;
  }
  // bark: rough (fissured plates: durian, mango, avocado) or smooth (grey-brown with lenticels: citrus, coffee, kratom)
  const barkTexC = {};
  function barkTex(kind) {
    if (barkTexC[kind]) return barkTexC[kind];
    const N = 256, cv = document.createElement('canvas'), bv = document.createElement('canvas'); cv.width = bv.width = 128; cv.height = bv.height = N;
    const g = cv.getContext('2d'), b = bv.getContext('2d');
    g.fillStyle = '#d0ccc4'; g.fillRect(0, 0, 128, N); b.fillStyle = '#9a9a9a'; b.fillRect(0, 0, 128, N);
    for (let i = 0; i < 2200; i++) { const v = 180 + hash(i, 3) * 60 | 0; g.fillStyle = `rgba(${v},${v - 6},${v - 14},0.35)`; g.fillRect(hash(i, 4) * 128, hash(i, 5) * N, 1 + hash(i, 6) * 3, 1 + hash(i, 7) * 3); }
    if (kind === 'rough') {
      for (let i = 0; i < 46; i++) { // long fissures between bark plates
        let x = hash(i, 8) * 128, y = hash(i, 9) * N; const len = 30 + hash(i, 10) * 110, w = 1.5 + hash(i, 11) * 3;
        g.strokeStyle = 'rgba(40,30,22,0.75)'; b.strokeStyle = '#2a2a2a'; g.lineWidth = w; b.lineWidth = w + 1;
        g.beginPath(); b.beginPath(); g.moveTo(x, y); b.moveTo(x, y);
        for (let k = 0; k < 8; k++) { x += (hash(i * 9 + k, 12) - 0.5) * 9; y += len / 8; g.lineTo(x, y); b.lineTo(x, y); }
        g.stroke(); b.stroke();
      }
      for (let i = 0; i < 260; i++) { const x = hash(i, 13) * 128, y = hash(i, 14) * N; g.fillStyle = `rgba(255,250,240,${0.08 + hash(i, 15) * 0.12})`; g.fillRect(x, y, 3 + hash(i, 16) * 6, 6 + hash(i, 17) * 14); }
    } else {
      for (let i = 0; i < 120; i++) { const x = hash(i, 18) * 128, y = hash(i, 19) * N, w = 2 + hash(i, 20) * 5; g.fillStyle = 'rgba(90,80,70,0.45)'; g.fillRect(x, y, w, 1.2); b.fillStyle = '#7a7a7a'; b.fillRect(x, y, w, 1.5); } // lenticels
      for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(150,160,130,${0.08 + hash(i, 21) * 0.1})`; g.beginPath(); g.arc(hash(i, 22) * 128, hash(i, 23) * N, 3 + hash(i, 24) * 8, 0, TAU); g.fill(); } // lichen and old leaf scars
    }
    const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(2, 5); t.encoding = T.sRGBEncoding;
    const bt = new T.CanvasTexture(bv); bt.wrapS = bt.wrapT = T.RepeatWrapping; bt.repeat.set(2, 5);
    return (barkTexC[kind] = { t, bt });
  }
  const matCache = new Map();
  function solid(key, make) { let m = matCache.get(key); if (!m) { m = make(); matCache.set(key, m); } return m; }

  /* ---------- the plant ---------- */
  const LEAF_KIND = { palmate: 'lance', pinnate: 'oval', ovate: 'ovate', trifoliate: 'trif', rosette: 'rosette', strap: 'strap', paddle: 'paddle', lobed: 'lobed', fern: 'fern', micro: 'cotyl' };
  const LEAF_CM = { palmate: 15, pinnate: 17, rosette: 13, trifoliate: 10, lobed: 14, paddle: 18, strap: 14, cactus: 14, fern: 11 };

  function fruitColor(F, rip) {
    const un = F.unripe || [92, 150, 60], pale = mix(un, [176, 198, 104], 0.6), blush = F.color[0] > 150 && F.color[1] < 120 ? mix(F.color, [244, 170, 80], 0.5) : mix(F.color, [240, 196, 104], 0.45);
    return rip < 0.55 ? mix(un, pale, rip / 0.55) : rip < 0.8 ? mix(pale, blush, (rip - 0.55) / 0.25) : mix(blush, F.color, clamp((rip - 0.8) / 0.2, 0, 1));
  }
  // simple lathe profiles for fruit
  const fruitGeoCache = new Map();
  function fruitGeo(shape) {
    let g = fruitGeoCache.get(shape); if (g) return g;
    const pts = [], n = 18;
    for (let i = 0; i <= n; i++) {
      const t = i / n, a = t * Math.PI; let r = Math.sin(a), y = -Math.cos(a);
      if (shape === 'long') { r = Math.sin(a) * (1 - t * 0.55) * 0.42; y = -Math.cos(a) * 1.3 + 0.2; }
      else if (shape === 'cuke') { r = Math.pow(Math.sin(a), 0.35) * 0.3; y = -Math.cos(a) * 1.4; }
      else if (shape === 'bean') { r = Math.pow(Math.sin(a), 0.3) * 0.12; y = -Math.cos(a) * 1.5; }
      else if (shape === 'oval') { r = Math.sin(a) * 0.78; y = -Math.cos(a) * 1.05; }
      else if (shape === 'berry') { r = Math.pow(Math.sin(a), 0.8) * (0.55 + 0.45 * t); y = -Math.cos(a) * 0.9; }
      else if (shape === 'melon') { r = Math.sin(a) * 1.02; y = -Math.cos(a) * 0.95; }
      else if (shape === 'banana') { r = Math.pow(Math.sin(a), 0.4) * 0.22; y = -Math.cos(a) * 1.5; }
      else if (shape === 'round' || shape === 'cherry' || shape === 'berry_round' || shape === 'spikyball') { r = Math.sin(a) * (1 + 0.04 * Math.sin(a * 6)); y = -Math.cos(a) * 0.9; }
      else if (shape === 'bell') { r = Math.pow(Math.sin(a), 0.45) * 0.85 * (1 - 0.15 * t); y = -Math.cos(a) * 0.95; }
      else if (shape === 'lantern') { r = Math.pow(Math.sin(a), 0.7) * 0.75 * (1 - 0.3 * Math.pow(1 - t, 2)); y = -Math.cos(a) * 0.85; }
      else if (shape === 'durian' || shape === 'pineapple' || shape === 'dragon') { r = Math.sin(a) * 0.8; y = -Math.cos(a) * (shape === 'pineapple' ? 1.25 : 1.05); }
      else if (shape === 'fig') { r = Math.pow(Math.sin(a), 0.8) * (0.35 + 0.65 * (1 - t)) ; y = -Math.cos(a) * 0.95; }
      else if (shape === 'cacao') { r = Math.sin(a) * 0.55; y = -Math.cos(a) * 1.2; }
      else if (shape === 'capsule') { r = Math.pow(Math.sin(a), 0.7) * 0.8; y = -Math.cos(a) * 0.75; }
      pts.push(new T.Vector2(Math.max(0.001, r), y));
    }
    g = new T.LatheGeometry(pts, 28);
    // surface relief by shape: lobes, wrinkles, spikes, scales, ribs
    const P = g.attributes.position, relief = {
      bell: (a, t) => 1 + 0.1 * Math.cos(a * 4) * Math.sin(Math.PI * t),
      lantern: (a, t) => 1 + 0.12 * Math.cos(a * 5) * Math.sin(Math.PI * t) + 0.03 * Math.sin(a * 17 + t * 20),
      durian: (a, t) => 1 + 0.28 * Math.pow(Math.max(0, Math.cos(a * 10) * Math.cos(t * Math.PI * 9)), 6) * Math.sin(Math.PI * t),
      pineapple: (a, t) => 1 + 0.06 * Math.pow(Math.abs(Math.cos(a * 7 + t * 14)), 3),
      dragon: (a, t) => 1 + 0.16 * Math.pow(Math.max(0, Math.cos(a * 6 + t * 7)), 8) * Math.sin(Math.PI * t),
      cacao: (a, t) => 1 + 0.08 * Math.cos(a * 10),
      melon: (a, t) => 1 + 0.015 * Math.sin(a * 40) * Math.sin(t * 50),
      cuke: (a, t) => 1 + 0.035 * Math.cos(a * 8 + t * 30) + 0.04 * Math.pow(Math.max(0, Math.sin(a * 5) * Math.sin(t * 40)), 6),
    }[shape];
    if (relief) {
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i), z = P.getZ(i), y = P.getY(i), a = Math.atan2(z, x), t = clamp((y + 1.5) / 3, 0, 1), k = relief(a, t);
        P.setX(i, x * k); P.setZ(i, z * k);
      }
    }
    g.computeVertexNormals(); fruitGeoCache.set(shape, g); return g;
  }
  const sphere = new T.SphereGeometry(1, 10, 8);
  const mkBract = (n, sides) => { const pts = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push(new T.Vector2(Math.max(0.001, Math.sin(Math.PI * Math.pow(t, 0.7)) * (1 - t * 0.55)), t * 2 - 1)); } const g = new T.LatheGeometry(pts, sides); g.computeVertexNormals(); return g; };
  const bractHi = mkBract(5, 6), bractLo = mkBract(3, 4);
  // calyx: a swollen teardrop with a pointed tip (where the pistils come out). Four shape variants per detail
  // level, each with its own belly, lean and lumpiness, so neighbouring calyxes never match.
  function mkCalyx(rings, sides, v) {
    const pts = [];
    for (let i = 0; i <= rings; i++) { const t = i / rings; pts.push(new T.Vector2(Math.max(0.001, Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(t, [0.66, 0.58, 0.74, 0.62][v]))), 0.75) * Math.pow(1 - t * 0.94, [0.6, 0.7, 0.55, 0.75][v]) * 1.08), t * 2 - 1)); }
    const g = new T.LatheGeometry(pts, sides), P = g.attributes.position;
    const belly = [0.12, -0.08, 0.2, 0.05][v], lean = [0.06, 0.14, -0.04, 0.1][v], ph = v * 1.9;
    for (let i = 0; i < P.count; i++) {
      let x = P.getX(i), y = P.getY(i), z = P.getZ(i); const t = (y + 1) / 2, a = Math.atan2(z, x);
      const k = 1 + belly * Math.cos(a) * Math.sin(Math.PI * t) + 0.07 * Math.sin(a * 2 + ph) * Math.sin(Math.PI * t);
      x = x * k + lean * t * t; z *= k * (0.86 + 0.03 * v);
      P.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals(); return g;
  }
  const calHi = [0, 1, 2, 3].map(v => mkCalyx(9, 14, v)), calMid = [0, 1, 2, 3].map(v => mkCalyx(6, 9, v)), calLo = [0, 1, 2, 3].map(v => mkCalyx(4, 6, v)); // Hi: Inspect, Mid: a full-detail plant in the room, Lo: crowded rooms
  // v1.54, drawn from a macro photo of a ripe cola: a bract is one small leaf folded shut round its flower. Fat and low in the belly, a keel
  // down the back that faces you, faint ribs, one margin lapped over the other, a drawn-out tip, and a slit up the inside where the stigmas
  // come out. Base at the origin, tip at y = 1, +z is the keel side (faces out of the cluster).
  // w half width, b belly (higher = lower), sh how drawn out the tip is, k keel, cv tip lean (+ out), lp lapped margin, fl depth against width, rb ribs, wb how crooked it grew
  const BRACTS = [
    { w: 0.25, b: 0.76, sh: 0.32, k: 0.16, cv: 0.08, lp: 0.16, fl: 0.82, rb: 0.07, wb: 0.05 },   // 0 the usual plump teardrop
    { w: 0.2, b: 0.82, sh: 0.38, k: 0.22, cv: 0.16, lp: 0.12, fl: 0.88, rb: 0.08, wb: 0.07 },    // 1 slim, tip turned out
    { w: 0.29, b: 0.7, sh: 0.24, k: 0.08, cv: -0.03, lp: 0.18, fl: 0.88, rb: 0.06, wb: 0.05 },   // 2 swollen and ripe
    { w: 0.25, b: 0.8, sh: 0.42, k: 0.26, cv: -0.14, lp: 0.12, fl: 0.74, rb: 0.08, wb: 0.06 },   // 3 hooded: the tip leans over the flower
    { w: 0.22, b: 0.74, sh: 0.52, k: 0.18, cv: 0.24, lp: 0.18, fl: 0.82, rb: 0.09, wb: 0.08 },   // 4 beaked
    { w: 0.27, b: 0.88, sh: 0.28, k: 0.12, cv: 0.04, lp: 0.24, fl: 0.84, rb: 0.07, wb: 0.07 },   // 5 broad with a heavy lap
    { w: 0.28, b: 0.7, sh: 0.18, k: 0.12, cv: 0.05, lp: 0.2, fl: 0.88, rb: 0.1, wb: 0.06, ex: 0.6 },   // 6 full, with a soft blunt tip
    { w: 0.2, b: 0.62, sh: 0.05, k: 0.12, cv: -0.08, lp: 0.2, fl: 0.9, rb: 0.1, wb: 0.07, ex: 0.55 },   // 7 a crooked, blunt pod
  ];
  const sm01 = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  function mkFold(rows, sides, v, Q0) {
    const Q = Q0 || BRACTS[v], rn = Q.rn || 5, W = sides + 1, back = -Math.PI / 2, pos = [], uv = [], ao = [], idx = [], dA = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b)), ph = v * 1.7, sd = v % 2 ? -1 : 1;
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= sides; j++) {
      const u = Math.pow(i / rows, 0.92), a = back + j / sides * TAU, df = dA(a, Math.PI / 2), db = dA(a, back), mid = Math.sin(Math.PI * u);
      let w = Q.w * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(u, Q.b))), Q.ex || 0.8) * (1 - Q.sh * sm01((u - 0.45) / 0.55));
      if (Q.nib) w *= 1 - Q.nib * sm01((u - Q.nb) / (Q.ns || 0.34)) * (1 - 0.25 * sm01((u - 0.85) / 0.15)); if (i === rows) w = 0;
      const e = dA(a, Math.PI / 2 + sd * (0.95 - u * 0.75)) * sd, lap = sm01((e + 0.22) / 0.3) * (1 - sm01((e - 0.05) / 1.3)), slit = Math.exp(-db * db * 9) * sm01((u - 0.35) / 0.2) * (1 - sm01((u - 0.9) / 0.1));
      const r = w * (1 + Q.k * Math.exp(-df * df * 7) * mid + Q.lp * lap * mid + Q.rb * (sides < rn * 2.3 ? 0.4 : 1) * Math.cos(a * rn + ph + u * 0.8) * mid + 0.06 * Math.sin(a * 2 + ph + u * 2.5) * mid + 0.05 * Math.sin(u * 11 + a * 3 + ph) * mid - 0.5 * slit);
      pos.push(Math.cos(a) * r + 0.05 * Math.sin(ph) * u * u + Q.wb * Math.sin(u * 5 + ph) * mid, u, Math.sin(a) * r * Q.fl + Q.cv * u * u * u + 0.03 * mid + Q.wb * 0.7 * Math.sin(u * 6.5 + ph * 2) * mid);
      uv.push(j / sides, u); ao.push((0.3 + 0.7 * sm01(u * 2.1)) * (1 - 0.3 * Math.exp(-Math.pow((e + 0.3) * 5, 2)) * mid) * (1 - 0.75 * slit) * (1 - Math.min(0.5, Q.rb * 1.7) * (0.5 - 0.5 * Math.cos(a * rn + ph + u * 0.8)) * mid));
    }
    for (let i = 0; i < rows; i++) for (let j = 0; j < sides; j++) { const a = i * W + j, b = a + W; if (i) idx.push(a, b, a + 1); if (i < rows - 1) idx.push(b, b + 1, a + 1); }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('ao', new T.Float32BufferAttribute(ao, 1)); g.setIndex(idx);
    g.computeVertexNormals();
    const N = g.attributes.normal; for (let i = 0; i <= rows; i++) { const a = i * W, b = a + sides, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); } // no seam
    for (let j = 0; j <= sides; j++) N.setXYZ(rows * W + j, 0, 1, 0);
    return g;
  }
  // Open bracts (v1.61): the flower inside is awake, so the fold has parted into a mouth with a rolled lip, and the stigmas grow out of it. Same
  // placing as mkFold: base at the origin, +z faces out of the cluster (the mouth side), the tall back lip on the far side.
  // w half width, h height, b belly (higher = lower), e fullness, nk how far the neck pinches in under the lip, tp height of the mouth in front, sh how
  // narrow the back lip is, cl back lip leans over the mouth (+) or away, nt split down the front, tw second lip in front, fl flare of the lip, rb ribs, wb crooked
  const LIPS = [
    { w: 0.3, h: 0.95, b: 0.7, e: 0.62, nk: 0.36, tp: 0.55, sh: 1.5, cl: -0.02, nt: 0.08, tw: 0, fl: 0.07, rb: 0.05, wb: 0.05 },    // 0 open teardrop
    { w: 0.36, h: 0.8, b: 0.8, e: 0.46, nk: 0.55, tp: 0.7, sh: 1.2, cl: 0, nt: 0.05, tw: 0, fl: 0.07, rb: 0.07, wb: 0.05 },         // 1 fat, small puckered mouth
    { w: 0.3, h: 0.9, b: 0.66, e: 0.6, nk: 0.12, tp: 0.46, sh: 1, cl: -0.1, nt: 0.12, tw: 0.04, fl: 0.09, rb: 0.05, wb: 0.07 },     // 2 gaping
    { w: 0.29, h: 1, b: 0.7, e: 0.6, nk: 0.34, tp: 0.5, sh: 1.8, cl: 0.12, nt: 0.05, tw: 0, fl: 0.06, rb: 0.08, wb: 0.08 },         // 3 the back lip hoods the mouth
    { w: 0.32, h: 0.9, b: 0.72, e: 0.55, nk: 0.26, tp: 0.72, sh: 1.2, cl: -0.04, nt: 0.4, tw: 0, fl: 0.08, rb: 0.06, wb: 0.06 },    // 4 split down the front
    { w: 0.37, h: 0.7, b: 0.84, e: 0.42, nk: 0.3, tp: 0.6, sh: 1, cl: 0, nt: 0.08, tw: 0.04, fl: 0.06, rb: 0.08, wb: 0.05 },        // 5 squat cup
    { w: 0.29, h: 0.95, b: 0.64, e: 0.62, nk: 0.26, tp: 0.5, sh: 1.6, cl: -0.08, nt: 0.03, tw: 0.14, fl: 0.09, rb: 0.05, wb: 0.07 }, // 6 two lips, like an open beak
    { w: 0.24, h: 1.1, b: 0.54, e: 0.8, nk: 0.36, tp: 0.6, sh: 2.4, cl: -0.1, nt: 0.04, tw: 0, fl: 0.06, rb: 0.07, wb: 0.07 },      // 7 long-necked
  ];
  function mkLip(nOut, nIn, sides, v, Q0) {
    const Q = Q0 || LIPS[v], lph = Q.wv % 2 ? 0 : Math.PI, lob = a => Math.pow(Math.abs(Math.cos((a - Math.PI / 2 + 0.16 * Math.sin(a * 2 + v)) * Q.lb / 2)), 0.6) * (0.78 + 0.22 * Math.sin(a * 1 + v * 2.1)),  front = Math.PI / 2, back = -front, W = sides + 1, pos = [], uv = [], ao = [], idx = [], dA = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b)), ph = v * 1.37 + 0.6, sd = v % 2 ? -1 : 1;
    const pt = (q, a) => { // q: 0 base .. 1 rim, up the outside
      const df = dA(a, front), db = dA(a, back), lip = Math.pow((1 + Math.cos(db)) / 2, Q.sh), lp2 = Math.pow((1 + Math.cos(df)) / 2, 4), mid = Math.sin(Math.PI * q);
      const top = Q.tp + (1 - Q.tp) * lip + Q.tw * lp2 - Q.nt * Math.exp(-df * df * 4) + 0.035 * Math.sin(a * 3 + ph * 2) - (Q.ld ? Q.ld * (1 - lob(a)) : 0) + (Q.wv ? 0.06 * Math.cos((a - front) * Q.wv + 1.3) : 0);
      const e = dA(a, front + sd * (0.85 - q * 0.7)) * sd, lap = sm01((e + 0.22) / 0.3) * (1 - sm01((e - 0.05) / 1.3));
      let r = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(q, Q.b) * 0.86)), Q.e); r *= 1 - Q.nk * sm01((q - 0.42) / 0.5) * (1 - 0.2 * lip); r += Q.fl * sm01((q - (Q.fs || 0.84)) / (1 - (Q.fs || 0.84))) * 1.1 * (1 + (Q.ld ? 0.5 * lob(a) - 0.3 : 0) + (Q.wv ? 0.4 * Math.cos((a - front) * Q.wv + lph) : 0));
      r *= Q.w * (1 + 0.1 * lap * mid + Q.rb * Math.cos(a * 5 + ph + q) * mid + 0.06 * Math.sin(a * 2 + ph + q * 2.5) * mid + 0.04 * Math.sin(q * 11 + a * 3 + ph) * mid);
      return [Math.cos(a) * r + 0.05 * Math.sin(ph) * q * q + Q.wb * Math.sin(q * 5 + ph) * mid, Q.h * top * q, Math.sin(a) * r * 0.9 + Q.cl * lip * q * q * q + 0.02 * mid, (e + 0.3) * 5];
    };
    const ax = pt(1, back), f = pt(1, front), cx = 0.05 * Math.sin(ph), cz = (ax[2] + f[2]) / 2, low = f[1] * 0.62;
    for (let i = 0; i <= nOut + nIn; i++) for (let j = 0; j <= sides; j++) {
      const a = back + j / sides * TAU;
      if (i <= nOut) { // uv.y stops short of the bare zone, then jumps past 1 on the rim: the frost ridges read that as the lip (bandAt)
        const q = 1 - Math.pow(1 - i / nOut, 1.3), P = pt(q, a); pos.push(P[0], P[1], P[2]); uv.push(j / sides, i === nOut ? 1.06 : q * 0.8);
        ao.push(i === nOut ? 1.12 : (0.3 + 0.7 * sm01(q * 2.1)) * (1 - 0.3 * Math.exp(-P[3] * P[3]) * Math.sin(Math.PI * q)));
      } else { // in over the lip and down the throat, into shadow
        const P = pt(1, a), near = nIn > 1 && i === nOut + 1, k = near ? 0.74 : 0.4; pos.push(cx + (P[0] - cx) * k, near ? P[1] - 0.05 : low, cz + (P[2] - cz) * k); uv.push(j / sides, near ? 1.3 : 1.45); ao.push(near ? 0.55 : 0.24);
      }
    }
    for (let i = 0; i < nOut; i++) for (let j = 0; j < sides; j++) { const a = i * W + j, b = a + W; if (i) idx.push(a, b, a + 1); idx.push(b, b + 1, a + 1); }
    const nSkin = idx.length / 3;
    for (let i = nOut; i < nOut + nIn; i++) for (let j = 0; j < sides; j++) { const a = i * W + j, b = a + W; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    for (let j = 1; j < sides - 1; j++) { const o = (nOut + nIn) * W; idx.push(o, o + j + 1, o + j); }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('ao', new T.Float32BufferAttribute(ao, 1)); g.setIndex(idx); g.computeVertexNormals();
    const N = g.attributes.normal; for (let i = 0; i <= nOut + nIn; i++) { const a = i * W, b = a + sides, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); } // no seam
    g.userData.nSkin = nSkin; g.userData.rim = [nOut * W, sides]; g.userData.mouth = [cx, f[1] * 0.8 + ax[1] * 0.1, cz]; // resin stands outside and along the lip, stigmas come out of the mouth
    return g;
  }
  // Curled bracts (curly foxtails only): long, keeled, and rolled over from the middle up, like a claw or a ram's horn. cu: how far it turns, tw: how much it twists as it goes
  const CURLS = [
    { w: 0.22, b: 0.76, sh: 0.4, k: 0.3, cv: 0, lp: 0.2, fl: 0.7, rb: 0.1, wb: 0.05, cu: 1.5, tw: 0.3 },
    { w: 0.19, b: 0.8, sh: 0.48, k: 0.24, cv: 0, lp: 0.16, fl: 0.74, rb: 0.1, wb: 0.06, cu: 2.3, tw: -0.7 },
    { w: 0.24, b: 0.7, sh: 0.3, k: 0.34, cv: 0, lp: 0.26, fl: 0.68, rb: 0.12, wb: 0.07, cu: -1.1, tw: 0.8 }], CURL0 = BRACTS.length + LIPS.length;
  const mkCurl = (rows, sides, v, Q0) => { const Q = Q0 || CURLS[v], g = mkFold(rows + 2, sides, v, Q), A = g.attributes.position, n = 40, cy = [0], cz = [0], th = [0];
    for (let i = 1; i <= n; i++) { th.push(Q.cu * Math.pow(i / n, 1.7)); cy.push(cy[i - 1] + Math.cos(th[i]) / n); cz.push(cz[i - 1] + Math.sin(th[i]) / n); }
    for (let i = 0; i < A.count; i++) { const y = clamp(A.getY(i), 0, 1), k = Math.round(y * n), t = Q.tw * y * y, x0 = A.getX(i), z0 = A.getZ(i), x = x0 * Math.cos(t) - z0 * Math.sin(t), z = x0 * Math.sin(t) + z0 * Math.cos(t); A.setXYZ(i, x + clamp(0.12 * Q.tw, -0.12, 0.12) * y * y, cy[k] - z * Math.sin(th[k]), cz[k] + z * Math.cos(th[k])); }
    g.computeVertexNormals(); const N = g.attributes.normal, W = sides + 1; for (let i = 0; i <= rows + 2; i++) { const a = i * W, b = a + sides, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); } // no seam
    return g; };
  // Own shapes (v1.74): most plants grow the bracts above; some carry genes for a calyx of their own, and then nearly every bract on them is of that one kind. Each row belongs to
  // one family in CFORM. nib: how far the top pinches in to a thin neck, from height nb; rn: how many ribs; cu, tw: rolled over and wrung round (mkCurl); lip: an open one (mkLip); pr: a grown-together pair
  const OWN = [
    { w: 0.34, b: 0.6, sh: 0.1, k: 0.07, cv: 0.05, lp: 0.16, fl: 0.95, rb: 0.05, wb: 0.03, ex: 0.62, nib: 0.74, nb: 0.4 }, { w: 0.31, b: 0.64, sh: 0.1, k: 0.1, cv: 0.2, lp: 0.2, fl: 0.92, rb: 0.07, wb: 0.05, ex: 0.62, nib: 0.72, nb: 0.46 }, { w: 0.35, b: 0.58, sh: 0.05, k: 0.05, cv: -0.12, lp: 0.12, fl: 0.95, rb: 0.05, wb: 0.05, ex: 0.6, nib: 0.8, nb: 0.36, ns: 0.28 }, // 19-21 onions: a round belly drawn into a thin neck
    { w: 0.15, b: 0.7, sh: 0.32, k: 0.2, cv: 0.1, lp: 0.12, fl: 0.9, rb: 0.07, wb: 0.05 }, { w: 0.165, b: 0.8, sh: 0.45, k: 0.24, cv: 0.24, lp: 0.12, fl: 0.86, rb: 0.08, wb: 0.07 }, { w: 0.14, b: 0.64, sh: 0.25, k: 0.16, cv: -0.1, lp: 0.16, fl: 0.92, rb: 0.08, wb: 0.08 }, // 22-24 spears
    { w: 0.22, b: 0.86, sh: 0.5, k: 0.36, cv: 0, lp: 0.14, fl: 0.8, rb: 0.08, wb: 0.03, cu: 1.5, tw: 0.1 }, { w: 0.2, b: 0.8, sh: 0.46, k: 0.3, cv: 0, lp: 0.14, fl: 0.84, rb: 0.08, wb: 0.04, cu: 1.15, tw: -0.35 }, { w: 0.23, b: 0.9, sh: 0.56, k: 0.34, cv: 0, lp: 0.18, fl: 0.78, rb: 0.08, wb: 0.04, cu: 2, tw: 0.25 }, // 25-27 claws: the tip hooks out and down
    { w: 0.26, b: 0.72, sh: 0.32, k: 0.55, cv: 0, lp: 0.16, fl: 0.72, rb: 0.06, wb: 0.03, ex: 0.74, cu: -1.05, tw: 0 }, { w: 0.24, b: 0.76, sh: 0.38, k: 0.6, cv: 0, lp: 0.18, fl: 0.7, rb: 0.07, wb: 0.04, ex: 0.74, cu: -0.8, tw: 0.25 }, { w: 0.27, b: 0.68, sh: 0.26, k: 0.5, cv: 0, lp: 0.14, fl: 0.76, rb: 0.06, wb: 0.05, ex: 0.7, cu: -1.3, tw: -0.2 }, // 28-30 hoods: a keeled back that bows over the flower
    { lip: 1, w: 0.3, h: 1.05, b: 0.6, e: 0.62, nk: 0.55, tp: 0.74, sh: 0.7, cl: -0.14, nt: 0.14, tw: 0.02, fl: 0.34, rb: 0.07, wb: 0.04 }, { lip: 1, w: 0.33, h: 0.95, b: 0.66, e: 0.55, nk: 0.5, tp: 0.66, sh: 0.8, cl: -0.2, nt: 0.24, tw: 0.05, fl: 0.4, rb: 0.08, wb: 0.05 }, { lip: 1, w: 0.27, h: 1.15, b: 0.54, e: 0.7, nk: 0.5, tp: 0.78, sh: 0.9, cl: -0.08, nt: 0.08, tw: 0, fl: 0.3, rb: 0.08, wb: 0.07 }, // 31-33 trumpets: a waist, then a wide flared lip
    { w: 0.28, b: 0.7, sh: 0.25, k: 0.05, cv: 0.05, lp: 0.05, fl: 0.95, rb: 0.32, rn: 4, wb: 0.03, ex: 0.66 }, { w: 0.25, b: 0.74, sh: 0.34, k: 0.05, cv: 0.14, lp: 0.05, fl: 0.92, rb: 0.34, rn: 4, wb: 0.05, ex: 0.7 }, { w: 0.3, b: 0.66, sh: 0.15, k: 0.05, cv: -0.06, lp: 0.04, fl: 0.95, rb: 0.28, rn: 5, wb: 0.04, ex: 0.62 }, // 34-36 ridged pods
    { w: 0.24, b: 0.72, sh: 0.3, k: 0, cv: 0, lp: 0.04, fl: 0.98, rb: 0.34, rn: 3, wb: 0.03, ex: 0.7, cu: 0.2, tw: 3 }, { w: 0.22, b: 0.76, sh: 0.38, k: 0, cv: 0, lp: 0.04, fl: 0.98, rb: 0.36, rn: 3, wb: 0.04, ex: 0.72, cu: 0.5, tw: 2.4 }, { w: 0.24, b: 0.66, sh: 0.2, k: 0, cv: 0, lp: 0.04, fl: 0.98, rb: 0.32, rn: 3, wb: 0.05, ex: 0.7, cu: -0.2, tw: 3.6 }, // 37-39 wrung round like a barley twist
    { w: 0.25, b: 0.5, sh: 0, k: 0.14, cv: 0, lp: 0.18, fl: 0.86, rb: 0.06, wb: 0.03, ex: 0.7, nib: 0.78, nb: 0.22, cu: 0.9, tw: 0.5 }, { w: 0.23, b: 0.52, sh: 0, k: 0.18, cv: 0, lp: 0.16, fl: 0.84, rb: 0.07, wb: 0.05, ex: 0.72, nib: 0.76, nb: 0.26, cu: 1.6, tw: -0.8 }, { w: 0.26, b: 0.48, sh: 0, k: 0.12, cv: 0, lp: 0.2, fl: 0.88, rb: 0.06, wb: 0.06, ex: 0.7, nib: 0.8, nb: 0.2, cu: -0.7, tw: 0.9 }, // 40-42 whiskers: a small body and a long, thin, wandering tip
    { w: 0.4, b: 0.68, sh: 0.3, k: 0.18, cv: 0, lp: 0.26, fl: 0.42, rb: 0.05, wb: 0.02, ex: 0.62, cu: -0.5, tw: 0 }, { w: 0.37, b: 0.74, sh: 0.4, k: 0.24, cv: 0, lp: 0.3, fl: 0.44, rb: 0.06, wb: 0.03, ex: 0.64, cu: -0.75, tw: 0.12 }, { w: 0.42, b: 0.62, sh: 0.2, k: 0.14, cv: 0, lp: 0.24, fl: 0.4, rb: 0.05, wb: 0.03, ex: 0.6, cu: -0.35, tw: -0.12 }, // 43-45 scales: broad and flat, laid like roof tiles
    { w: 0.23, b: 0.64, sh: 0.4, k: 0.12, cv: 0.06, lp: 0.12, fl: 0.95, rb: 0.05, wb: 0.02, ex: 0.72 }, { w: 0.25, b: 0.6, sh: 0.3, k: 0.1, cv: 0.02, lp: 0.16, fl: 0.92, rb: 0.05, wb: 0.03, ex: 0.68, nib: 0.5, nb: 0.6 }, // 46-47 grains
    { w: 0.2, b: 0.72, sh: 0.3, k: 0.14, cv: 0.06, lp: 0.14, fl: 0.92, rb: 0.07, wb: 0.03, ex: 0.72, pr: 0.34 }, { w: 0.18, b: 0.76, sh: 0.4, k: 0.18, cv: 0.14, lp: 0.12, fl: 0.92, rb: 0.08, wb: 0.05, ex: 0.74, pr: 0.55 }], OWN0 = CURL0 + CURLS.length; // 48-49 twins: two grown together at the foot, tips apart
  OWN.push( // v1.75: round ones, curled ones and new openings, with no point to them at all. mk: the builder below
    { mk: 'tail', w: 0.3, by: 0.72, n: 1.45, cr: 0.11, up: 0.42 }, { mk: 'tail', w: 0.27, by: 0.76, n: 1.9, cr: 0.085, up: 0.52 }, { mk: 'tail', w: 0.32, by: 0.68, n: 1.15, cr: 0.14, up: 0.28 }, // 50-52 pig's tails: a round belly, its tip wound into a corkscrew
    { mk: 'scroll', w: 0.37, n: 1.75, h: 0.84, dm: 0.05 }, { mk: 'scroll', w: 0.33, n: 1.45, h: 0.94, dm: 0.1 }, { mk: 'scroll', w: 0.4, n: 2.1, h: 0.76, dm: -0.03 }, // 53-55 rolled up like a rosebud: from the top you look into a round spiral
    { mk: 'coil', w: 0.21, n: 1.3, az: 0.9, k: 2.3 }, { mk: 'coil', w: 0.19, n: 1.6, az: -1.2, k: 2.5 }, { mk: 'coil', w: 0.23, n: 1.05, az: 1.7, k: 2 }, // 56-58 snails: the whole bract coils up on itself like a young fern
    { mk: 'swirl', w: 0.33, rn: 5, tw: 1.4, pk: 0 }, { mk: 'swirl', w: 0.3, rn: 4, tw: -1.7, pk: 0.1 }, { mk: 'swirl', w: 0.35, rn: 6, tw: 1.1, pk: -0.08 }, // 59-61 buns: round, the top gathered into swirling pleats round a pinhole
    { lip: 1, w: 0.27, h: 0.95, b: 0.6, e: 0.62, nk: 0.42, tp: 1, sh: 0, cl: 0, nt: 0, tw: 0, fl: 0.34, fs: 0.66, lb: 5, ld: 0.2, rb: 0.07, wb: 0.05 }, { lip: 1, w: 0.29, h: 0.9, b: 0.64, e: 0.58, nk: 0.4, tp: 1, sh: 0, cl: 0, nt: 0, tw: 0, fl: 0.4, fs: 0.62, lb: 4, ld: 0.24, rb: 0.07, wb: 0.06 }, { lip: 1, w: 0.26, h: 1, b: 0.58, e: 0.64, nk: 0.46, tp: 1, sh: 0, cl: 0, nt: 0, tw: 0, fl: 0.28, fs: 0.7, lb: 5, ld: 0.17, rb: 0.07, wb: 0.07 }, // 62-64 stars: the mouth splits into lobes that fold back like petals
    { lip: 1, w: 0.31, h: 0.85, b: 0.72, e: 0.5, nk: 0.36, tp: 1, sh: 0, cl: 0, nt: 0, tw: 0, fl: 0.3, fs: 0.7, wv: 5, rb: 0.07, wb: 0.05 }, { lip: 1, w: 0.33, h: 0.75, b: 0.76, e: 0.46, nk: 0.42, tp: 0.86, sh: 0.6, cl: -0.04, nt: 0, tw: 0, fl: 0.36, fs: 0.66, wv: 4, rb: 0.07, wb: 0.06 }, // 65-66 bells: round below, a wide ruffled rim
    { mk: 'clam', w: 0.38, sl: 0.13, ty: 0.03 }, { mk: 'clam', w: 0.35, sl: 0.17, ty: -0.045 }, { mk: 'clam', w: 0.41, sl: 0.11, ty: 0.05 }, // 67-69 split shells: a round pod parted down the front between two rolled lips
    { lip: 1, w: 0.33, h: 1.15, b: 0.86, e: 0.46, nk: 0.5, tp: 0.62, sh: 1.5, cl: 0.36, nt: 0.03, tw: 0.04, fl: 0.14, rb: 0.07, wb: 0.05 }, { lip: 1, w: 0.36, h: 1.05, b: 0.9, e: 0.44, nk: 0.56, tp: 0.66, sh: 1.3, cl: 0.3, nt: 0.03, tw: 0.06, fl: 0.17, rb: 0.08, wb: 0.07 }); // 70-71 pitchers: a fat jug with a lid arched over its mouth
  // A mesh from a grid of points: f(i, j) gives [x, y, z, shade, uv.x, uv.y], i going up, j going round. The first and last column are the same place, so the seam is smoothed over
  function gridGeo(R, C, f, seam) {
    const pos = [], uv = [], ao = [], idx = [], W = C + 1;
    for (let i = 0; i <= R; i++) for (let j = 0; j <= C; j++) { const p = f(i, j); pos.push(p[0], p[1], p[2]); ao.push(p[3]); uv.push(p[4] == null ? j / C : p[4], p[5] == null ? i / R * 0.74 : p[5]); }
    for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) { const a = i * W + j, b = a + W; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('ao', new T.Float32BufferAttribute(ao, 1)); g.setIndex(idx); g.computeVertexNormals();
    const N = g.attributes.normal; if (seam) for (let i = 0; i <= R; i++) { const a = i * W, b = a + C, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); }
    return g;
  }
  const along = (P, s) => { const x = clamp(s, 0, 1) * (P.length - 1), i = Math.min(P.length - 2, Math.floor(x)), t = x - i, q = t * t * (3 - 2 * t) * 0.4 + t * 0.6; return P[i].map((v, k) => v + (P[i + 1][k] - v) * q); };
  // a round section swept along a bent line: C(t) the line, r(t) how thick
  function sweepGeo(R, sides, C, r, sh, ts) {
    const P = [], TN = [], NN = []; for (let i = 0; i <= R; i++) P.push(C(ts(i / R)));
    for (let i = 0; i <= R; i++) { TN.push(P[Math.min(R, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize()); const n = i ? NN[i - 1].clone() : V(0, 0, 1); n.addScaledVector(TN[i], -n.dot(TN[i])).normalize(); NN.push(n); }
    return gridGeo(R, sides, (i, j) => { const a = -Math.PI / 2 + j / sides * TAU, t = ts(i / R), k = i === R ? 0 : r(t, a), B = new T.Vector3().crossVectors(TN[i], NN[i]), q = P[i].clone().addScaledVector(B, Math.cos(a) * k).addScaledVector(NN[i], Math.sin(a) * k * 0.94); return [q.x, q.y, q.z, sh(t, a), j / sides, t * 0.9]; }, true);
  }
  const ROUND = {
    // a fat little bract whose drawn-out tip has wound itself into a loose corkscrew: the belly keeps its keel and its lapped margin, the tail is thin, uneven and dries out at the end
    tail(Q, q) { const ts = x => x < 0.32 ? x / 0.32 * Q.by : Q.by + (x - 0.32) / 0.68 * (1 - Q.by), f = t => clamp((t - Q.by) / (1 - Q.by), 0, 1), ph = Q.n * 5, g0 = t => clamp(t / Q.by, 0, 1);
      const C = t => { const u = f(t), a = u * Q.n * TAU * (0.8 + 0.2 * u), k = Q.cr * sm01(u * 2.6) * (1 - 0.35 * u + 0.16 * Math.sin(u * 9 + ph)); return V(Math.sin(a) * k + 0.05 * Math.sin(g0(t) * 2.6 + ph) + u * 0.1 * Math.sin(ph), Math.min(t, Q.by) + Q.up * (u * 0.75 + 0.25 * sm01(u * 4)), (Math.cos(a) - 1) * k * 0.9 + 0.8 * Q.cr * sm01(u * 2.6) + 0.04 * g0(t)); };
      const r = (t, a) => { if (t >= Q.by) { const u = f(t); return lerp(0.18 * Q.w, 0.011, Math.pow(u, 0.75)) * (1 + 0.2 * Math.sin(a + u * 14)); }
        const u = g0(t), mid = Math.sin(Math.PI * u), df = Math.atan2(Math.cos(a), Math.sin(a)), e = df + 0.75 - u * 0.6, lap = sm01((e + 0.22) / 0.3) * (1 - sm01((e - 0.05) / 1.3)); // df: angle from the keel side
        return Q.w * Math.pow(Math.max(0.0001, Math.sin(Math.PI * Math.pow(u, 0.64) * 0.955)), 0.9) * (1 + (0.12 * Math.exp(-df * df * 7) + 0.17 * lap + 0.06 * Math.cos(a * 5 + ph + u) + 0.05 * Math.sin(a * 2 + ph + u * 3)) * mid); };
      return sweepGeo([7, 9, 12, 19, 32][q], [3, 5, 6, 8, 12][q], C, r, (t, a) => { const u = f(t), v = g0(t), df = Math.atan2(Math.cos(a), Math.sin(a)); return (0.3 + 0.7 * sm01(v * 2.2)) * (t < Q.by ? 1 - 0.3 * Math.exp(-Math.pow((df + 1.05 - v * 0.6) * 5, 2)) * Math.sin(Math.PI * v) : 1 - 0.3 * u); }, ts); },
    // the whole bract hooks over like a young fern: fat at the foot, thinning all the way to a tucked-in tip
    coil(Q, q) { const n = 60, L = [V(0, 0, 0)]; let th = 0; for (let i = 0; i < n; i++) { const t = i / n, st = Q.k / n * (1 - 0.72 * t); th += Q.n * TAU / n * (0.35 + 1.3 * t) * sm01((t - 0.06) / 0.25) * (1 + 0.14 * Math.sin(t * 9 + Q.k)); L.push(L[i].clone().add(V(Math.sin(th) * Math.sin(Q.az) * st, Math.cos(th) * st, Math.sin(th) * Math.cos(Q.az) * st)).add(V(Math.cos(Q.az), 0, -Math.sin(Q.az)).multiplyScalar(0.34 * t / n))); }
      const C = t => { const x = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(x)); return L[i].clone().lerp(L[i + 1], x - i); };
      return sweepGeo([6, 8, 10, 15, 24][q], [3, 5, 6, 7, 11][q], C, (t, a) => Q.w * (0.3 + 0.7 * sm01(t / 0.2)) * (1 - 0.88 * Math.pow(t, 0.9)) * (1 + 0.14 * Math.exp(-Math.pow(Math.atan2(Math.cos(a), Math.sin(a)), 2) * 6) + 0.08 * Math.cos(a * 4 + t * 3) + 0.06 * Math.sin(a * 2 + t * 8)), (t, a) => (0.32 + 0.68 * sm01(t * 3.2)) * (0.92 - 0.12 * Math.cos(a * 4 + t * 3)) * (1 - 0.2 * t), x => x); },
    // a full bract with its top drawn together in soft, uneven folds that turn a little on their way in
    swirl(Q, q) { const rn = Q.rn, sides = q > 1 ? rn * (q > 3 ? 4 : 2) : 6 + q * 2, per = q > 3 ? 4 : 2, R = [3, 4, 5, 6, 11][q], M = [[0, 0], [0.6, 0.06], [0.94, 0.22], [1, 0.4], [0.88, 0.6], [0.62, 0.78], [0.36, 0.9 + Q.pk * 0.5], [0.2, 0.96 + Q.pk], [0.05, 0.9 + Q.pk]];
      const g = gridGeo(R, sides, (i, j) => { const s = i / R, [r0, y] = along(M, s), top = sm01((s - 0.3) / 0.45), k = Math.floor(j / per) % rn, dp = 0.35 + 0.65 * Math.abs(Math.sin(k * 2.7 + rn)), gr = q ? (j % per === 0 ? 1 : per > 2 && j % per !== 2 ? 0.3 : 0) * dp : 0, a = -Math.PI / 2 + j / sides * TAU + Q.tw * Math.pow(s, 2) + 0.12 * Math.sin(j / sides * TAU * 2 + rn), r = Q.w * r0 * (1 - 0.2 * gr * top) * (1 + 0.07 * Math.sin(a * 2 + rn) + 0.05 * Math.sin(s * 9 + a * 3));
        return [Math.cos(a) * r + 0.07 * Math.sin(rn) * s * s, y + 0.03 * Math.sin(a + rn) * top, Math.sin(a) * r * 0.92 + 0.05 * s * s, (0.3 + 0.7 * sm01(s * 2.4)) * (1 - 0.42 * gr * top) * (i === R ? 0.35 : 1), j / sides, s * 0.72]; }, true); g.userData.mouth = [0.07 * Math.sin(rn), 0.9 + Q.pk, 0.05]; return g; },
    scroll(Q, q) { // a bract that never closed: below it is an ordinary fat teardrop, on top its long margin lies rolled inside itself. The walls are thin and uneven, the rim dips and rises, and the outer edge still ends in a soft tip
      const per = [4, 6, 7, 9, 15][q], n = Q.n, C = Math.round(per * n), M = [[0, 0], [0.66, 0.05], [0.97, 0.22], [1, 0.4], [0.88, 0.62], [0.72, 0.82], [0.68, 1]], up = [1, 2, 3, 3, 6][q], R = up + 2, ph = n * 4;
      const g = gridGeo(R, C, (i, j) => { const t = 1 - j / C, a = -Math.PI / 2 - t * n * TAU + 0.6, k = (1 - 0.84 * Math.pow(t, 0.8)) * (1 + 0.07 * Math.sin(a * 2 + ph) + 0.035 * Math.sin(a * 5 + ph * 2)), tip = Math.exp(-Math.pow((t - 0.13) / 0.09, 2)), rim = Q.h + Q.dm * t + 0.17 * tip - 0.16 * sm01((0.07 - t) / 0.07) + 0.035 * Math.sin(a * 3 + ph) + 0.03 * Math.sin(t * 17 + ph), s = Math.min(1, i / up); let [r0, y] = along(M, s), sh = 0.3 + 0.7 * sm01(s * 2.2); y *= rim;
        if (t > 0.5) { y = lerp(rim * 0.5, rim, s); r0 = lerp(0.74, 0.68, s); sh = 0.22 + 0.7 * s * s; } let r = Q.w * r0 * k * (1 + 0.05 * Math.cos(a * 5 + ph + s) * Math.sin(Math.PI * s)); const th = 0.05 * Q.w * (1 - 0.4 * t); if (i === up) { r += th * (1.1 + 1.6 * tip); sh = 1.02 - 0.16 * tip; } if (i === up + 1) { r -= th * 0.7; y -= 0.015; sh = 0.62; } if (i === up + 2) { r -= th * 1.2; y = rim * 0.6; sh = 0.14; }
        return [Math.cos(a) * r + 0.06 * Math.sin(ph) * s * s, y, Math.sin(a) * r * 0.94 + 0.05 * s * s, sh, j / C * 1.4, i < up ? s * 0.72 : i === up ? 0.86 : 1.3]; }); g.userData.nSkin = up * C * 2; g.userData.mouth = [0.06 * Math.sin(ph), Q.h + Q.dm * 0.6, 0.05]; return g; },
    clam(Q, q) { const sides = [6, 8, 8, 10, 14][q], R = [3, 4, 5, 6, 8][q], f = Math.PI / 2; // the parting runs over the crown, from the front of the pod to the back, between two rolled lips
      const g = gridGeo(R, sides, (i, j) => { const u = Math.pow(i / R, 0.85), v = j / sides * 4 - 2, h = Math.round(v / 2) * 2, w = v - h, a = f + (h + Math.sign(w) * Math.pow(Math.abs(w), 1.6)) * Math.PI / 2, r = Q.w * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(u, 0.84))), 0.55);
        const x = Math.cos(a) * r, z = Math.sin(a) * r * 1.08, up = sm01((u - 0.34) / 0.3), d = Math.abs(x + Q.ty * Math.sin(z * 9)) / Q.w, sl = Math.exp(-Math.pow(d / Q.sl, 2)) * up, lp = Math.exp(-Math.pow((d - Q.sl * 2.6) / 0.2, 2)) * up;
        return [x * (1 + 0.16 * lp), u * 0.86 + 0.09 * lp - 0.2 * sl, z * (1 - 0.18 * sl), (0.3 + 0.7 * sm01(u * 2.4)) * (1 - 0.8 * sl) * (1 + 0.16 * lp), j / sides, u * 0.72]; }, true); g.userData.mouth = [0, 0.72, Q.w * 0.25]; return g; } };
  // two bracts from one foot, one a little taller; pr: how far their tips part
  const mkTwin = (rows, sides, v, Q) => { const L = [-1, 1].map(d => { const g = mkFold(rows, Math.max(5, sides - 2), v + (d + 1) / 2, Q); g.scale(1, d < 0 ? 1 : 0.88, 1); g.rotateZ(-d * Q.pr / 2); g.translate(d * Q.w * 0.5, 0, d * 0.03); return g; }), g = new T.BufferGeometry();
    for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2], ['ao', 1]]) g.setAttribute(k, new T.Float32BufferAttribute([...L[0].attributes[k].array, ...L[1].attributes[k].array], n));
    const o = L[0].attributes.position.count; g.setIndex([...L[0].index.array, ...Array.from(L[1].index.array, i => i + o)]); return g; };
  const mkOwn = (r, n, o, v, fine) => { const Q = OWN[v]; if (Q.mk) return ROUND[Q.mk](Q, o > 4 ? 4 : fine ? 3 : Math.max(0, o - 2)); const hi = o > 4, lb = Q.lb || Q.wv; if (lb) n = Math.max(n, lb * (hi ? 4 : o > 3 ? 2 : 1)); const s = hi && n >= 8 && Q.rn ? Math.max(n, Q.rn * 3) : n; if (!hi && Q.cu != null) r = Math.max(2, r - 1); return Q.lip ? mkLip(o, 1, n, v, Q) : Q.pr ? mkTwin(r, n, v, Q) : Q.cu != null ? mkCurl(r, s, v, Q) : mkFold(Q.nib ? r + 1 : r, s, v, Q); };
  // Which shapes a kind of calyx (PHENO.CALYX) is made of and how it sits. c closed ones, o open ones, k share of open ones; sz size, len and wid against the usual, n bracts to a cluster,
  // h how far the cluster is drawn out, ln how much further they lean out, th thickness, st turn from one to the next, tip and foot: shade of the ends
  const CF0 = { sz: 1, len: 1, wid: 1, n: 1, h: 1, ln: 0, roll: 1, up: 0.72 }, CFORM = {
    classic: { c: [0, 1, 5, 0], o: [8, 11, 14], k: 0.42 },
    plump: { c: [2, 6, 2], o: [9, 13, 9], k: 0.38, sz: 1.2, wid: 1.2, len: 1, n: 0.9 },
    spear: { c: [22, 23, 24, 22], o: [15], k: 0.1, sz: 0.92, len: 1.56, wid: 0.8, h: 1.4, ln: -0.24 },
    claw: { c: [25, 26, 27, 25], o: [14], k: 0.06, sz: 1.08, len: 1.44, wid: 0.92, n: 0.95, ln: 0.5 },
    onion: { c: [19, 20, 21, 19], o: [9], k: 0.1, sz: 1.14, len: 1.32, wid: 0.94, n: 0.9, ln: 0.1 },
    hood: { c: [28, 29, 30, 28], o: [11], k: 0.06, sz: 1.08, len: 1.16, wid: 1.04, n: 1, h: 1.2, ln: -0.1 },
    scale: { c: [43, 44, 45, 43], o: [], k: 0, sz: 1.06, len: 1.02, wid: 1.12, n: 1.15, h: 1.5, ln: -0.28, roll: 0.3 },
    whisker: { c: [40, 41, 42, 40], o: [15], k: 0.06, sz: 0.98, len: 2.15, wid: 0.54, ln: 0.16 },
    trumpet: { c: [0, 7], o: [31, 32, 33, 31], k: 0.88, sz: 1.2, len: 1.16, wid: 1, n: 0.92, ln: 0.34 },
    ridged: { c: [34, 35, 36, 34], o: [9], k: 0.06, sz: 1.18, len: 1.14, wid: 1.08, n: 1 },
    grain: { c: [46, 47, 46], o: [], k: 0, sz: 0.68, len: 0.94, wid: 1, n: 1.4, h: 1.5 },
    twist: { c: [37, 38, 39, 37], o: [], k: 0, sz: 1.08, len: 1.5, wid: 0.86, n: 1, ln: 0.04 },
    twin: { c: [48, 49, 48], o: [10], k: 0.06, sz: 1.14, len: 1.14, wid: 1, n: 0.8, ln: 0.12 },
    // the round and curled kinds sit in clusters that face you, so that you look at their tops (up: how far the cluster still points up the stem)
    pigtail: { c: [50, 51, 52, 50], o: [], k: 0, sz: 0.98, len: 1.18, wid: 1, n: 1, ln: 0, up: 0.3 },
    rosebud: { c: [53, 54, 55, 53], o: [], k: 0, sz: 0.96, len: 0.92, wid: 1.1, n: 1, ln: -0.06, up: 0.2 },
    snail: { c: [56, 57, 58, 56], o: [], k: 0, sz: 0.96, len: 1, wid: 1.1, n: 1.1, ln: 0.1, roll: 3, up: 0.4 },
    bun: { c: [59, 60, 61, 59], o: [], k: 0, sz: 0.94, len: 0.92, wid: 1.1, n: 1.05, ln: -0.06, up: 0.15 },
    star: { c: [62, 63, 64, 62], o: [], k: 0, sz: 1, len: 1.1, wid: 1.04, n: 1, ln: 0, up: 0.25 },
    bell: { c: [65, 66, 65], o: [], k: 0, sz: 0.98, len: 1.04, wid: 1.08, n: 0.95, ln: 0, up: 0.25 },
    shell: { c: [67, 68, 69, 67], o: [], k: 0, sz: 0.94, len: 1.08, wid: 0.92, n: 1.1, ln: 0.12, roll: 0.8, up: 0.3 },
    pitcher: { c: [70, 71, 70], o: [], k: 0, sz: 1.02, len: 1.1, wid: 1, n: 1, ln: 0.05, roll: 0.8, up: 0.35 } };
  const foldSet = (r, n, o, fine) => { const L = [], mk = [...BRACTS.map((_, v) => () => mkFold(r, n, v)), ...LIPS.map((_, v) => () => mkLip(o, 1, n, v)), ...CURLS.map((_, v) => () => mkCurl(r, n, v)), ...OWN.map((_, v) => () => mkOwn(r, n, o, v, fine))]; // each made the first time a plant needs it
    mk.forEach((f, v) => Object.defineProperty(L, v, { enumerable: true, configurable: true, get() { const value = f(); Object.defineProperty(L, v, { value, enumerable: true }); return value; } })); return L; };
  const foldHi = LOWMEM ? foldSet(5, 8, 4) : COARSE_DEVICE ? foldSet(6, 9, 5) : foldSet(7, 11, 6), foldMid = foldSet(6, 9, 4), foldIn = foldSet(6, 9, 4, true), foldLo = foldSet(5, 7, 3), foldFar = foldSet(3, 5, 2); // rows, sides, rows up to the lip of an open one
  // Where resin heads stand on a mesh: points spread evenly over the skin (each new one goes in the widest gap), so any first n of them is an
  // even coat. Flat array of x y z nx ny nz shade. Made once per shape, the first time Inspect needs it.
  const SMP = 7, FROST_N = LOWMEM ? 260 : COARSE_DEVICE ? 460 : 640, FROST_L = FROST_N * 2; // heads on a bract, on a bud leaf
  // On a very resinous plant the coat is not even: heads crowd into pale ridges that run up the bract from its base (one down the keel, one along
  // each rib), while the grooves between them and the drawn-out tip stay nearly bare. x: round the bract (uv.x, keel at 0.5), y: up it. Returns
  // 0 bare .. 1 crowded. An open bract's lip (y just past 1) carries a line of its own. bandGLSL is the same pattern for the painted skin, so the lines hold together from across the room to a macro shot.
  const bandAt = (x, y) => { const w = 0.5 + 0.5 * Math.cos(TAU * (5 * (x - 0.5) + 0.22 * Math.sin(y * 7 + x * TAU) + 0.1 * Math.sin(y * 17 - x * 2 * TAU))); return (0.1 + 0.9 * sm01((w - 0.22) / 0.5)) * (1 - 0.92 * sm01((y - 0.74) / 0.18)) + 0.9 * sm01((y - 0.94) / 0.08) * (1 - sm01((y - 1.08) / 0.1)); };
  const bandGLSL = `float frostBand(vec2 p) { float w = 0.5 + 0.5 * cos(6.28318 * (5.0 * (p.x - 0.5) + 0.22 * sin(p.y * 7.0 + p.x * 6.28318) + 0.1 * sin(p.y * 17.0 - p.x * 12.56637))); return (0.1 + 0.9 * smoothstep(0.22, 0.72, w)) * (1.0 - 0.92 * smoothstep(0.74, 0.92, p.y)) + 0.9 * smoothstep(0.94, 1.02, p.y) * (1.0 - smoothstep(1.08, 1.18, p.y)); }\n`;
  function evenPoints(cand, n, wt) { // wt: how crowded each candidate's spot should be // cand: flat candidates, picked in order
    const m = cand.length / SMP, d = new Float32Array(m).fill(1e9), out = new Float32Array(n * SMP); let c = 0;
    for (let i = 0; i < n; i++) {
      out.set(cand.subarray(c * SMP, c * SMP + SMP), i * SMP); const x = cand[c * SMP], y = cand[c * SMP + 1], z = cand[c * SMP + 2]; let best = -1, bi = 0;
      for (let k = 0; k < m; k++) { const o = k * SMP, q = (cand[o] - x) ** 2 + (cand[o + 1] - y) ** 2 + (cand[o + 2] - z) ** 2; if (q < d[k]) d[k] = q; const e = wt ? d[k] * wt[k] : d[k]; if (e > best) { best = e; bi = k; } }
      c = bi;
    }
    return out;
  }
  function skinPoints(g, lv) { // lv 0 an even coat, 1 leaning into ridges, 2 thick ridges (heads per square cm between ridge and groove go with the square of wt)
    lv = lv || 0; const S = g.userData.smp || (g.userData.smp = []); if (S[lv]) return S[lv];
    const wt = lv ? [] : null, U = g.attributes.uv, P = g.attributes.position, N = g.attributes.normal, A = g.attributes.ao, I = g.index.array, nT = g.userData.nSkin || I.length / 3, cum = new Float32Array(nT), a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0); let t = 0;
    for (let i = 0; i < nT; i++) { a.fromBufferAttribute(P, I[i * 3]); b.fromBufferAttribute(P, I[i * 3 + 1]).sub(a); c.fromBufferAttribute(P, I[i * 3 + 2]).sub(a); t += b.cross(c).length(); cum[i] = t; }
    const M = 4200, cand = new Float32Array(M * SMP);
    for (let k = 0; k < M; k++) {
      const q = (k + hash(k, 3)) / M * t; let lo = 0, hi = nT - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < q) lo = m + 1; else hi = m; }
      let u = hash(k, 5), w = hash(k, 7); if (u + w > 1) { u = 1 - u; w = 1 - w; } const i0 = I[lo * 3], i1 = I[lo * 3 + 1], i2 = I[lo * 3 + 2], z = 1 - u - w, L = (B, f) => B[f](i0) * z + B[f](i1) * u + B[f](i2) * w;
      cand.set([L(P, 'getX'), L(P, 'getY'), L(P, 'getZ'), L(N, 'getX'), L(N, 'getY'), L(N, 'getZ'), L(A, 'getX')], k * SMP);
      if (wt) wt.push(lerp(1, 0.06 + 0.94 * bandAt(L(U, 'getX'), L(U, 'getY')), lv / 2));
    }
    const out = evenPoints(cand, FROST_N, wt), rim = g.userData.rim, stp = [9, 7, 6][lv];
    if (rim) for (let i = 4, e = 0; i < FROST_N; i += stp, e++) { // an open bract wears a fringe of resin along its lip
      const f = ((e * 0.618034) % 1) * rim[1], j = Math.floor(f), u = f - j, A0 = rim[0] + j, q = (B, k) => B.array[A0 * 3 + k] * (1 - u) + B.array[A0 * 3 + 3 + k] * u;
      out.set([q(P, 0), q(P, 1), q(P, 2), q(N, 0), q(N, 1) + 0.5 + hash(e, 23) * 0.6, q(N, 2), 1], i * SMP);
    }
    return S[lv] = out;
  }
  // Bud leaves: the small leaves that push out between the bract clusters. Slim, folded down the middle, margins rolled, no two bent the same way.
  // fd fold, bd bend over the length (+ tip curls back down), tw twist, rl rolled margins (+ up), wv wavy margins
  const BLEAF = [
    { fd: 0.55, bd: 0.5, tw: 0.25, rl: 0.2, wv: 0.1 }, { fd: 0.3, bd: 1.5, tw: -0.5, rl: -0.5, wv: 0.14 }, { fd: 0.8, bd: -0.5, tw: 0.7, rl: 0.5, wv: 0.08 }, { fd: 0.4, bd: 0.9, tw: -0.9, rl: -0.8, wv: 0.2 },
    { fd: 0.95, bd: 0.2, tw: 0.4, rl: 0.1, wv: 0.12 }, { fd: 0.35, bd: 2.3, tw: 0.3, rl: -0.6, wv: 0.1 }, { fd: 0.6, bd: -1.0, tw: -0.6, rl: 0.7, wv: 0.16 }, { fd: 0.45, bd: 0.7, tw: 1.3, rl: -0.4, wv: 0.18 }];
  const bleafC = new Map();
  function budLeafGeo(v, sx, sy) {
    const key = v + '|' + sx + '|' + sy; let g = bleafC.get(key); if (g) return g;
    const Q = BLEAF[v], S = SHAPES.bleaf, asp = S.a * 2.25, W = sx + 1, pos = [], uv = [], ao = [], idx = [], st = 24;
    // the midrib first, as a bent line; cross-sections hang on it
    const cy = [0], cz = [0], th = []; for (let i = 0; i <= st; i++) { const y = i / st; th.push(-Q.bd * Math.pow(y, 1.4)); if (i) { cy.push(cy[i - 1] + Math.cos(th[i - 1]) / st); cz.push(cz[i - 1] + Math.sin(th[i - 1]) / st); } }
    const at = (A, y) => { const f = clamp(y, 0, 1) * st, i = Math.min(st - 1, Math.floor(f)); return A[i] + (A[i + 1] - A[i]) * (f - i); };
    for (let i = 0; i <= sy; i++) for (let j = 0; j <= sx; j++) {
      const y = i / sy, q = j / sx * 2 - 1, s = Math.abs(q), hw = Math.max(0.006, S.a * 1.1 * S.prof(clamp(y, 0.001, 0.999))), x0 = q * hw;
      let lift = s * hw * Q.fd + Q.rl * hw * Math.pow(Math.max(0, s - 0.5) * 2, 2) * 0.5 + Q.wv * hw * s * s * Math.sin(y * 17 + v * 2 + (q > 0 ? 1.8 : 0)) + 0.05 * hw * Math.sin(y * 34 + s * 5) * s
        // plump, not paper: each half swells up from the sunken midrib, puffs between its side veins, and its margin turns softly down
        + hw * (0.35 * Math.sin(Math.PI * Math.pow(s, 0.75)) + (sy > 16 ? 0.08 : 0) * Math.sin(y * 44 - s * 4.5) * Math.sin(Math.PI * s) - 0.42 * Math.pow(Math.max(0, s - 0.62) / 0.38, 2)) * Math.min(1, y * 5) * (1 - y * y * 0.5);
      const xr = x0 / Math.sqrt(1 + Q.fd * Q.fd * 0.6) * (1 - Math.abs(Q.rl) * 0.16 * Math.max(0, s - 0.5) * 2), tw = Q.tw * y, x = xr * Math.cos(tw) - lift * Math.sin(tw), n = xr * Math.sin(tw) + lift * Math.cos(tw), a = at(th, y);
      pos.push(x + 0.04 * Math.sin(y * 3 + v) * y, at(cy, y) - Math.sin(a) * n, at(cz, y) + Math.cos(a) * n); uv.push(0.5 + x0 / asp, 0.008 + y * 0.984); ao.push(0.35 + 0.65 * sm01(y * 3));
    }
    for (let i = 0; i < sy; i++) for (let j = 0; j < sx; j++) { const a = i * W + j, b = a + W; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('ao', new T.Float32BufferAttribute(ao, 1)); g.setIndex(idx); g.computeVertexNormals();
    g.userData.sx = sx; g.userData.sy = sy; bleafC.set(key, g); return g;
  }
  // On a leaf the resin is as thick as on the bracts where the leaf comes out of the cola, and thins toward the tip. It covers both faces, and a
  // bristle of it stands out all along the margin. A long leaf needs more heads than a short one, a fan leaflet fewer: only its foot is frosted.
  const LEAF_N = { s: FROST_L, l: Math.round(FROST_L * 3.2), f: Math.round(FROST_L * 0.6) };
  function leafSet(g, lv, kind) {
    lv = lv || 0; const S = g.userData['smp' + kind] || (g.userData['smp' + kind] = []); if (S[lv]) return S[lv];
    const fan = kind === 'f', n = LEAF_N[kind], eN = [19, 15, 12][lv]; // of every 25 heads, how many stand on the face: the rest fringe the margin
    const P = g.attributes.position.array, N = g.attributes.normal.array, sh = fan ? SHAPES.lance : SHAPES.bleaf, { sx, sy } = fan ? g.parameters && { sx: g.parameters.widthSegments, sy: g.parameters.heightSegments } : g.userData, W = sx + 1;
    // q -1..1 across the leaf, y 0..1 along it. A bud leaf's mesh follows its outline; a fan leaflet's is a sheet with the outline cut out of it
    const get = (q, y, A) => { const fx = (fan ? 0.5 + q * sh.prof(clamp(y, 0.001, 0.999)) / 2.25 : (q + 1) / 2) * sx, fy = (fan ? 1 - y : y) * sy, i = Math.min(sy - 1, Math.floor(fy)), j = Math.min(sx - 1, Math.floor(fx)), u = fx - j, w = fy - i, a = i * W + j; return [0, 1, 2].map(k => { const p = n => A[n * 3 + k]; return (p(a) * (1 - u) + p(a + 1) * u) * (1 - w) + (p(a + W) * (1 - u) + p(a + W + 1) * u) * w; }); };
    const M = fan ? 2000 : kind === 'l' ? 8000 : 3800, cand = new Float32Array(M * SMP), wt = []; let m = 0;
    for (let k = 0; m < M; k++) {
      const y = 0.02 + hash(k, 11) * (fan ? 0.7 : 0.96); if (hash(k, 13) > sh.prof(y)) continue; const q = (hash(k, 15) * 2 - 1) * 0.88, dn = hash(k, 17) < 0.45 ? -1 : 1, p = get(q, y, P), n = get(q, y, N); cand.set([p[0], p[1], p[2], n[0] * dn, n[1] * dn, n[2] * dn, 1], m++ * SMP);
      const far = fan ? 1 - sm01(y / 0.62) : 1 - 0.9 * sm01((y - 0.15) / 0.65), rib = Math.max(sm01((Math.abs(q) - 0.5) / 0.35), Math.exp(-q * q * 40)); // on the frostiest plants it gathers along the midrib and margins, like the ridges on the bracts
      wt.push(Math.max(0.02, far) * lerp(1, 0.14 + 0.86 * rib, lv / 2));
    }
    const nF = Math.round(n * eN / 25), nE = n - nF, face = new Float32Array(nF * SMP), parts = kind === 'l' ? 5 : 2, out = new Float32Array(n * SMP); let f = 0, e = 0;
    for (let k = 0; k < parts; k++) { // dealt into a few smaller coats laid over each other: far quicker to work out than one big one
      const c = new Float32Array(Math.floor(M / parts) * SMP), w = [], m1 = Math.ceil(nF / parts); for (let i = 0; i < c.length / SMP; i++) { const o = (i * parts + k) * SMP; c.set(cand.subarray(o, o + SMP), i * SMP); w.push(wt[i * parts + k]); }
      const q = evenPoints(c, m1, w); for (let i = 0; i < m1 && i * parts + k < nF; i++) face.set(q.subarray(i * SMP, i * SMP + SMP), (i * parts + k) * SMP);
    }
    for (let i = 0; i < n; i++) {
      if (i % 25 < eN && f < nF || e >= nE) { out.set(face.subarray(f * SMP, ++f * SMP), i * SMP); continue; }
      const y = 0.03 + Math.pow((e * 0.618034) % 1, 1.45) * (fan ? 0.55 : 0.96), sd = e++ % 2 ? 1 : -1, p = get(sd * 0.9, y, P), p0 = get(sd * 0.7, y, P), n = get(sd * 0.9, y, N), ou = V(p[0] - p0[0], p[1] - p0[1], p[2] - p0[2]).normalize();
      out.set([p[0], p[1], p[2], ou.x + n[0] * (hash(e, 21) - 0.4), ou.y + n[1] * (hash(e, 21) - 0.4), ou.z + n[2] * (hash(e, 21) - 0.4), 1], i * SMP);
    }
    return S[lv] = out;
  }
  const leafPoints = (g, lv) => leafSet(g, lv, 's'), leafLong = (g, lv) => leafSet(g, lv, 'l'), leafFan = (g, lv) => leafSet(g, lv, 'f'); leafPoints.n = LEAF_N.s; leafLong.n = LEAF_N.l; leafFan.n = LEAF_N.f;
  // ---------- leaves lie on what they touch ----------
  // A leaf that would run through a cola, a stem or another leaf gives way the way a real one does: it bends along its length in three stretches,
  // each into the next, and rolls about its midrib, until it rests on the thing it met. The bend is four numbers k (angle gained in each stretch, then
  // the roll), so the resin on the leaf can be bent the very same way on the graphics card (layGLSL). Lengths are in leaf lengths, y runs along it.
  const LAY_Y = [0.04, 0.34, 0.64, 1], LAY_N = 12;
  function layAt(k, x, y, z, a, b, c, o) { // place x, y, z and normal a, b, c on the flat plan of the leaf, bent; o[6] is how far the leaf has turned there
    const w = k[3] * sm01(y / 0.3), cw = Math.cos(w), sw = Math.sin(w), x1 = x * cw - z * sw, z1 = x * sw + z * cw, a1 = a * cw - c * sw, c1 = a * sw + c * cw; let th = 0, py = Math.min(y, LAY_Y[0]), pz = 0;
    for (let i = 0; i < 3 && y > LAY_Y[i]; i++) { const l = LAY_Y[i + 1] - LAY_Y[i], u = Math.min(l, y - LAY_Y[i]), t = k[i] * u / l; if (Math.abs(t) > 1e-3) { const r = u / t; py += r * (Math.sin(th + t) - Math.sin(th)); pz += r * (Math.cos(th) - Math.cos(th + t)); } else { py += u * Math.cos(th); pz += u * Math.sin(th); } th += t; }
    const C = Math.cos(th), S = Math.sin(th); if (y > 1) { py += (y - 1) * C; pz += (y - 1) * S; }
    o[0] = x1; o[1] = py - z1 * S; o[2] = pz + z1 * C; o[3] = a1; o[4] = b * C - c1 * S; o[5] = b * S + c1 * C; o[6] = th; return o;
  }
  const layGLSL = `void lay(vec4 k, inout vec3 p, inout vec3 n) {
      float w = k.w * smoothstep(0.0, 0.3, p.y), c = cos(w), s = sin(w), y = p.y; p.xz = vec2(p.x * c - p.z * s, p.x * s + p.z * c); n.xz = vec2(n.x * c - n.z * s, n.x * s + n.z * c);
      float th = 0.0; vec2 q = vec2(min(y, ${LAY_Y[0]}), 0.0);
      ${[0, 1, 2].map(i => { const l = (LAY_Y[i + 1] - LAY_Y[i]).toFixed(4); return `{ float u = clamp(y - ${LAY_Y[i].toFixed(4)}, 0.0, ${l}), t = k.${'xyz'[i]} * u / ${l}; if (abs(t) > 0.001) q += u / t * vec2(sin(th + t) - sin(th), cos(th) - cos(th + t)); else q += u * vec2(cos(th), sin(th)); th += t; }`; }).join('\n      ')}
      c = cos(th); s = sin(th); q += max(0.0, y - 1.0) * vec2(c, s); p.yz = q + p.z * vec2(-s, c); n.yz = n.y * vec2(c, s) + n.z * vec2(-s, c);
    }`;
  function layRows(g, sh) { // left edge, midrib and right edge of a leaf shape in LAY_N steps. A bud leaf's mesh follows its outline, any other leaf is a sheet with the outline cut out of it
    if (g.userData.rows) return g.userData.rows; const P = g.attributes.position.array, own = g.userData.sx > 0, sx = own ? g.userData.sx : g.parameters.widthSegments, sy = own ? g.userData.sy : g.parameters.heightSegments, W = sx + 1, out = new Float32Array(LAY_N * 9);
    for (let i = 0; i < LAY_N; i++) for (let j = 0; j < 3; j++) { const y = 0.03 + 0.95 * i / (LAY_N - 1), q = (j - 1) * 0.92, fx = (own ? (q + 1) / 2 : 0.5 + q * sh.prof(y) / 2.25) * sx, fy = (own ? y : 1 - y) * sy, r = Math.min(sy - 1, Math.floor(fy)), c = Math.min(sx - 1, Math.floor(fx)), u = fx - c, w = fy - r, a = r * W + c;
      for (let e = 0; e < 3; e++) { const p = n => P[n * 3 + e]; out[(i * 3 + j) * 3 + e] = (p(a) * (1 - u) + p(a + 1) * u) * (1 - w) + (p(a + W) * (1 - u) + p(a + W + 1) * u) * w; } }
    return g.userData.rows = out;
  }
  function Layer(fine) { this.fine = fine; // fine: Inspect. Across a room only fan leaves are laid, and only off colas and stems
    this.near = new Map(); this.far = 0; this.balls = []; this.head = new Int32Array(1 << 17); this.next = [0, 0]; this.eggs = []; this.rods = []; }
  const layCell = (x, y, z) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & 131071, LAY_C = 1.6, layGap = 0.035; // bracts are found by the little cube (LAY_C to a cm) they reach into
  // what a leaf can meet: ball = part of a bract (small, pushes out of the cola along n), egg = a nug of cola number j, rod = a stretch of stem
  Layer.prototype.ball = function (P, r, n) {
    const e = r + layGap, i = this.balls.push(P.x, P.y, P.z, e, n.x, n.y, n.z) - 7, c = v => Math.floor(v * LAY_C), x1 = c(P.x + e), y1 = c(P.y + e), z1 = c(P.z + e);
    for (let x = c(P.x - e); x <= x1; x++) for (let y = c(P.y - e); y <= y1; y++) for (let z = c(P.z - e); z <= z1; z++) { const h = layCell(x, y, z); this.next.push(i, this.head[h]); this.head[h] = this.next.length - 2; } // next: ball, then the place of the next one in the same cube
  };
  Layer.prototype.egg = function (c, d, r, e, j) { this.eggs.push({ x: c.x, y: c.y, z: c.z, dx: d.x, dy: d.y, dz: d.z, r, e, j, R: Math.max(r, r * e) }); };
  Layer.prototype.rod = function (a, b, r) { const d = b.clone().sub(a), l = d.length(); if (l > 1e-4) this.rods.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2, dx: d.x / l, dy: d.y / l, dz: d.z / l, l: l / 2, r: r + layGap, R: l / 2 + r }); };
  const LAY_G = 7, layBox = (x, y, z) => ((x + 512) * 1024 + y + 512) * 1024 + z + 512;
  Layer.prototype.around = function (x, y, z, r) { // the leaves already lying near a spot
    const out = [], c = v => Math.floor(v / LAY_G), e = r + this.far, x1 = c(x + e), y1 = c(y + e), z1 = c(z + e); for (let i = c(x - e); i <= x1; i++) for (let j = c(y - e); j <= y1; j++) for (let k = c(z - e); k <= z1; k++) { const l = this.near.get(layBox(i, j, k));
      if (l) for (const q of l) { if (q.gone) continue; const X = q.x - x, Y = q.y - y, Z = q.z - z, d = q.R + r; if (X * X + Y * Y + Z * Z < d * d) out.push(q); } }
    return out;
  };
  const layAxis = (P, o) => { // the straight line from foot to tip, and how far the leaf strays from it
    const a = 3, b = LAY_N * 9 - 6; let x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], l = Math.sqrt(x * x + y * y + z * z) || 1e-6, r = 0; x /= l; y /= l; z /= l;
    for (let i = 0; i < P.length; i += 3) { const X = P[i] - P[a], Y = P[i + 1] - P[a + 1], Z = P[i + 2] - P[a + 2], t = X * x + Y * y + Z * z, d = X * X + Y * Y + Z * Z - t * t; if (d > r) r = d; } o[0] = P[a]; o[1] = P[a + 1]; o[2] = P[a + 2]; o[3] = x; o[4] = y; o[5] = z; o[6] = l; o[7] = Math.sqrt(r) + layGap; return o; };
  const layApart = (a, b) => { // two such lines further apart than both leaves stray: they can't touch
    const X = b[0] - a[0], Y = b[1] - a[1], Z = b[2] - a[2], d = a[3] * b[3] + a[4] * b[4] + a[5] * b[5], p = X * a[3] + Y * a[4] + Z * a[5], q = X * b[3] + Y * b[4] + Z * b[5], den = 1 - d * d; let s = den > 1e-6 ? clamp((p - d * q) / den, 0, a[6]) : 0, t = s * d - q; if (t < 0) { t = 0; s = clamp(p, 0, a[6]); } else if (t > b[6]) { t = b[6]; s = clamp(p + t * d, 0, a[6]); }
    const x = X + b[3] * t - a[3] * s, y = Y + b[4] * t - a[4] * s, z = Z + b[5] * t - a[5] * s, r = a[7] + b[7]; return x * x + y * y + z * z > r * r; };
  const layStep = (a, x, y, z) => { const X = x - a[0], Y = y - a[1], Z = z - a[2], t = X * a[3] + Y * a[4] + Z * a[5]; return X * X + Y * Y + Z * Z - t * t > a[7] * a[7] || t < -a[7] || t > a[6] + a[7] ? -1 : clamp(Math.round(t / a[6] * (LAY_N - 1)), 0, LAY_N - 1); }; // the step along the leaf this point is beside, or -1 when it is clear of it
  const LAY_P = LAY_N * 3, _lo = new Float64Array(7), _lp = new Float64Array(LAY_P * 3), _ll = new Float64Array(LAY_P * 3), _lt = new Float64Array(LAY_P), _la = new Float64Array(16), _lb = new Float64Array(4), _lh = new Float64Array(LAY_P * 5), _lj = new Float64Array(4), _ls = new Float64Array(12), _lax = new Float64Array(8);
  // Lays one leaf down and gives back its bend, or null when it touches nothing. kind 0 a fan leaflet, 1 a long bud leaf, 2 a short one between the bracts
  Layer.prototype.place = function (g, m, sh, kind) {
    const E = m.elements, F = layRows(g, sh), P = _lp, loc = _ll, th = _lt, k = [0, 0, 0, 0], ox = E[12], oy = E[13], oz = E[14], L = Math.sqrt(E[4] * E[4] + E[5] * E[5] + E[6] * E[6]), mu = 0.05 * L * L;
    const pose = () => {
      if (!k[0] && !k[1] && !k[2] && !k[3]) for (let a = 0; a < LAY_P * 3; a += 3) { const x = F[a], y = F[a + 1], z = F[a + 2]; loc[a] = x; loc[a + 1] = y; loc[a + 2] = z; th[a / 3] = 0; P[a] = ox + E[0] * x + E[4] * y + E[8] * z; P[a + 1] = oy + E[1] * x + E[5] * y + E[9] * z; P[a + 2] = oz + E[2] * x + E[6] * y + E[10] * z; }
      else for (let i = 0; i < LAY_P; i++) { const a = i * 3, q = layAt(k, F[a], F[a + 1], F[a + 2], 0, 0, 1, _lo), x = q[0], y = q[1], z = q[2]; loc[a] = x; loc[a + 1] = y; loc[a + 2] = z; th[i] = q[6]; P[a] = ox + E[0] * x + E[4] * y + E[8] * z; P[a + 1] = oy + E[1] * x + E[5] * y + E[9] * z; P[a + 2] = oz + E[2] * x + E[6] * y + E[10] * z; }
      for (let s = 0; s < 3; s++) { let q = layAt(k, 0, LAY_Y[s], 0, 0, 0, 1, _lo); _ls[s * 4] = q[1]; _ls[s * 4 + 1] = q[2]; q = layAt(k, 0, (LAY_Y[s] + LAY_Y[s + 1]) / 2, 0, 0, 0, 1, _lo); _ls[s * 4 + 2] = q[1]; _ls[s * 4 + 3] = q[2]; } };
    pose(); const mid = (LAY_N >> 1) * 9 + 3, cx = P[mid], cy = P[mid + 1], cz = P[mid + 2], Rl = L * 0.62, hit = q => { const x = q.x - cx, y = q.y - cy, z = q.z - cz, r = q.R + Rl; return x * x + y * y + z * z < r * r; };
    const eggs = this.eggs.filter(hit), rods = this.rods.filter(hit), near = this.fine ? this.around(cx, cy, cz, Rl) : [], away = new Map(); const sum = _lc; let any = false, only = false, lim = 1e9; // sum[0]: how badly it is in things; only: just adding up what it is in, on half the points; lim: a way to lean that costs more than this is given up
    const A = _la, B = _lb, J = _lj, push = (i, nx, ny, nz, d) => { // each joint turns as far as it carries point i along n; the bends add up, and the leaf's own stiffness pulls them back
      const a = i * 3, y = F[a + 1], py = loc[a + 1], pz = loc[a + 2], ly = nx * E[4] + ny * E[5] + nz * E[6], lz = nx * E[8] + ny * E[9] + nz * E[10]; any = true; sum[0] += d * d; if (only) return; // the columns of E carry the leaf's length, so these are cm per radian
      for (let s = 0; s < 3; s++) { if (y <= LAY_Y[s]) { J[s] = 0; continue; } const f = Math.min(1, (y - LAY_Y[s]) / (LAY_Y[s + 1] - LAY_Y[s])), c = s * 4, qy = f < 1 ? (_ls[c] + py) / 2 : _ls[c + 2], qz = f < 1 ? (_ls[c + 1] + pz) / 2 : _ls[c + 3]; J[s] = f * ((py - qy) * lz - (pz - qz) * ly); }
      J[3] = F[a] * (Math.cos(th[i]) * lz - Math.sin(th[i]) * ly) * sm01(y / 0.3); for (let r = 0; r < 4; r++) { B[r] += J[r] * d; for (let c = 0; c < 4; c++) A[r * 4 + c] += J[r] * J[c]; } };
    let best = 1e9, bk = null, hN = 0; const H = _lh, fr = new Array(LAY_N), ax = _lax, meet = () => { // everything the leaf is in, as it lies now
      sum[0] = 0; any = false; A.fill(0); B.fill(0); fr.fill(null); layAxis(P, ax);
      if (!kind) for (const q of eggs) { // out of a cola, all of the leaf to the side it is mostly on. One that comes out of the cola itself has its foot in there
        let ex = 0, ey = 0, ez = 0; hN = 0; for (let i = 0; i < LAY_P; i++) { const x = P[i * 3] - q.x, y = P[i * 3 + 1] - q.y, z = P[i * 3 + 2] - q.z, a = x * q.dx + y * q.dy + z * q.dz, bx = x - a * q.dx, by = y - a * q.dy, bz = z - a * q.dz, u2 = (bx * bx + by * by + bz * bz + a * a / (q.e * q.e)) / (q.r * q.r); if (u2 >= 1) continue;
          const al = a / (q.e * q.e), vx = bx + al * q.dx, vy = by + al * q.dy, vz = bz + al * q.dz, vl = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1, h = hN++ * 5; H[h] = i; H[h + 1] = vx / vl; H[h + 2] = vy / vl; H[h + 3] = vz / vl; H[h + 4] = (1 - Math.sqrt(u2)) * q.r; ex += vx / vl; ey += vy / vl; ez += vz / vl; }
        if (!hN) continue; const foot = H[0] < 3; let e = away.get(q.j); if (!e) { if (foot) { ex += E[4] / L * 9; ey += E[5] / L * 9; ez += E[6] / L * 9; } const l = Math.hypot(ex, ey, ez) || 1; away.set(q.j, e = [ex / l, ey / l, ez / l]); }
        for (let c = 0; c < hN; c++) { const h = c * 5, i = H[h], f = foot ? sm01((F[i * 3 + 1] - 0.12) / 0.4) : 1; if (f <= 0) continue; const x = H[h + 1] * 0.7 + e[0], y = H[h + 2] * 0.7 + e[1], z = H[h + 3] * 0.7 + e[2], l = Math.sqrt(x * x + y * y + z * z) || 1; push(i, x / l, y / l, z / l, Math.min(H[h + 4], L * 0.3) * f); } }
      if (eggs.length && this.fine) for (let i = kind ? 9 : 3; i < LAY_P; i += only && kind ? 2 : 1) { // the bracts themselves: the leaf rests on their backs
        const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], N = this.next, K = this.balls; let l = this.head[layCell(Math.floor(x * LAY_C), Math.floor(y * LAY_C), Math.floor(z * LAY_C))], bd = 0, bb = -1; for (; l; l = N[l + 1]) { const q = N[l], X = x - K[q], Y = y - K[q + 1], Z = z - K[q + 2], r = K[q + 3], d2 = X * X + Y * Y + Z * Z; if (d2 < r * r) { const d = r - Math.sqrt(d2); if (d > bd) { bd = d; bb = q; } } }
        if (bb >= 0) push(i, K[bb + 4], K[bb + 5], K[bb + 6], bd * (kind ? sm01((F[i * 3 + 1] - 0.15) / 0.3) : 1)); }
      if (sum[0] > lim) return; for (const q of rods) { let ex = 0, ey = 0, ez = 0; hN = 0; for (let i = 3; i < LAY_P; i++) { const x = P[i * 3] - q.x, y = P[i * 3 + 1] - q.y, z = P[i * 3 + 2] - q.z, a = clamp(x * q.dx + y * q.dy + z * q.dz, -q.l, q.l), bx = x - a * q.dx, by = y - a * q.dy, bz = z - a * q.dz, l2 = bx * bx + by * by + bz * bz; if (l2 >= q.r * q.r) continue; const l = Math.sqrt(l2) || 1e-6, h = hN++ * 5; H[h] = i; H[h + 1] = bx / l; H[h + 2] = by / l; H[h + 3] = bz / l; H[h + 4] = q.r - l; ex += bx; ey += by; ez += bz; }
        if (hN) { const l = Math.hypot(ex, ey, ez) || 1; for (let c = 0; c < hN; c++) { const h = c * 5, x = H[h + 1] * 0.6 + ex / l, y = H[h + 2] * 0.6 + ey / l, z = H[h + 3] * 0.6 + ez / l, v = Math.hypot(x, y, z) || 1; push(H[h], x / v, y / v, z / v, H[h + 4]); } } }
      for (const q of near) { if (sum[0] > lim) return; // over or under another leaf, whichever side of it this one starts on
        const sib = Math.abs(q.ox - ox) + Math.abs(q.oy - oy) + Math.abs(q.oz - oz) < 1e-3, W = q.rows; if (layApart(ax, q.ax)) continue;
        for (let j = 0; j < 3; j += only && kind > 1 ? 2 : 1) { let s = 0; for (let i = sib ? 3 : 1; i < LAY_N; i++) { const a = (i * 3 + j) * 3, x = P[a], y = P[a + 1], z = P[a + 2], g = layStep(q.ax, x, y, z); if (g < 0) continue;
          let b = 1e9, r = 0; for (let w = Math.max(0, g - 3) * 17, w1 = Math.min(LAY_N - 1, g + 3) * 17; w <= w1; w += 17) { const X = x - W[w], Y = y - W[w + 1], Z = z - W[w + 2], d = X * X + Y * Y + Z * Z; if (d < b) { b = d; r = w; } }
          const dx = x - W[r], dy = y - W[r + 1], dz = z - W[r + 2], u = dx * W[r + 6] + dy * W[r + 7] + dz * W[r + 8], e = r + (u < 0 ? 12 : 14); if (Math.abs(u) > W[e] || Math.abs(dx * W[r + 3] + dy * W[r + 4] + dz * W[r + 5]) > W[r + 16]) continue;
          const h = dx * W[r + 9] + dy * W[r + 10] + dz * W[r + 11] - Math.abs(u) / W[e] * W[e + 1]; if (!s) { s = h < 0 ? -1 : 1; continue; } const d = layGap - h * s; if (d > 0) push(i * 3 + j, W[r + 9] * s, W[r + 10] * s, W[r + 11] * s, Math.min(d, L * 0.25)); } }
        const Q = q.edge; for (let j = 0; j < 3; j += only && kind > 1 ? 2 : 1) { let s = 0; for (let i = sib ? 3 : 1; i < LAY_N; i++) { const a = (i * 3 + j) * 3, x = Q[a], y = Q[a + 1], z = Q[a + 2], g = layStep(ax, x, y, z); if (g < 0) continue; // and the other way about: does its tip or edge come up through this one?
          let b = 1e9, r = 0; for (let w = Math.max(0, g - 3), w1 = Math.min(LAY_N - 1, g + 3); w <= w1; w++) { const c = w * 9 + 3, X = x - P[c], Y = y - P[c + 1], Z = z - P[c + 2], d = X * X + Y * Y + Z * Z; if (d < b) { b = d; r = w; } } if (sib && r < 3) continue;
          if (!fr[r]) { const c = r * 9, a0 = Math.max(0, r - 1) * 9 + 3, a1 = Math.min(LAY_N - 1, r + 1) * 9 + 3, tx = P[a1] - P[a0], ty = P[a1 + 1] - P[a0 + 1], tz = P[a1 + 2] - P[a0 + 2], tl = Math.sqrt(tx * tx + ty * ty + tz * tz), wx = P[c + 6] - P[c], wy = P[c + 7] - P[c + 1], wz = P[c + 8] - P[c + 2], wl = Math.sqrt(wx * wx + wy * wy + wz * wz) / 2, nx = wy * tz - wz * ty, ny = wz * tx - wx * tz, nz = wx * ty - wy * tx, nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; fr[r] = [tx / tl, ty / tl, tz / tl, wx / wl / 2, wy / wl / 2, wz / wl / 2, nx / nl, ny / nl, nz / nl, wl, tl * (r && r < LAY_N - 1 ? 0.3 : 0.6)]; }
          const f = fr[r], c = r * 9 + 3, dx = x - P[c], dy = y - P[c + 1], dz = z - P[c + 2], u = dx * f[3] + dy * f[4] + dz * f[5]; if (Math.abs(u) > f[9] || Math.abs(dx * f[0] + dy * f[1] + dz * f[2]) > f[10]) continue;
          const e = u < 0 ? c - 3 : c + 3, lift = (P[e] - P[c]) * f[6] + (P[e + 1] - P[c + 1]) * f[7] + (P[e + 2] - P[c + 2]) * f[8], h = dx * f[6] + dy * f[7] + dz * f[8] - Math.abs(u) / f[9] * lift; if (!s) { s = h < 0 ? -1 : 1; continue; } const d = layGap - h * s; if (d > 0) push(r * 3 + (u < -f[9] / 2 ? 0 : u > f[9] / 2 ? 2 : 1), -f[6] * s, -f[7] * s, -f[8] * s, Math.min(d, L * 0.25)); } } }
    };
    const E0 = Array.from(E); only = true; meet(); const ok = mu * (kind === 2 ? 0.08 : 0.03); if (sum[0] > ok) { // first the whole leaf leans over at its foot, to whichever side is clearest; the rest is up to the bend
      const wx = Math.sqrt(E0[0] * E0[0] + E0[1] * E0[1] + E0[2] * E0[2]); let b0 = sum[0], bm = E0;
      const way = (u, v, sc) => { // u nod, v swing, sc: a bud leaf with no way out stays shorter
        const M = _fm.makeRotationAxis(_fv.set(E0[0] / wx, E0[1] / wx, E0[2] / wx), u).multiply(_lm.makeRotationAxis(_lv.set(E0[8] / L, E0[9] / L, E0[10] / L), v)).elements, C = E0.slice(); for (let c = 0; c < 9; c += 4) for (let r = 0; r < 3; r++) C[c + r] = (M[r] * E0[c] + M[4 + r] * E0[c + 1] + M[8 + r] * E0[c + 2]) * sc;
        lim = b0; m.fromArray(C); pose(); away.clear(); meet(); const w = sum[0] + mu * 0.25 * (u * u + v * v + 1 - sc); if (w < b0) { b0 = w; bm = C; bu = u; bv = v; } return b0 < ok; };
      let bu = 0, bv = 0; if (!way(0.25, 0, 1) && !way(-0.25, 0, 1) && !way(0, 0.3, 1) && !way(0, -0.3, 1)) { // small steps first, then further the way that helped
        for (let t = 0, u, v; t < (kind > 1 ? 1 : 3) && b0 > ok; t++) { u = bu; v = bv; if (t && u === bu && v === bv && t > 1) break; const f = 0.3 / (1 + t), hit = way(u + (u < 0 ? -f : f), v, 1) || way(u, v + (v < 0 ? -f : f), 1) || way(u + f, v - f, 1) || way(u - f, v + f, 1); if (hit) break; }
        if (b0 > ok && kind) way(bu, bv, 0.7) || way(bu, bv, 0.45); }
      m.fromArray(bm); pose(); away.clear(); }
    only = false; lim = 1e9;
    if (kind < 2) for (let t = 0; t < 7; t++) { // a short leaf between the bracts only leans
      meet(); if (!t && !any) break;
      sum[0] += 0.35 * mu * (k[0] * k[0] + k[1] * k[1] + k[2] * k[2] + k[3] * k[3]); const was = best; if (sum[0] < best * 0.98) { best = sum[0]; bk = k.slice(); } else if (t > 2) break;
      if (t === 6 || !any || t > 2 && sum[0] > was * 0.93 || sum[0] < ok * 0.3) break;
      for (let r = 0; r < 4; r++) { B[r] -= mu * k[r] * 0.3; A[r * 5] += mu; } // four little equations, worked out by elimination
      for (let c = 0; c < 4; c++) { const p = 1 / A[c * 5]; for (let r = c + 1; r < 4; r++) { const f = A[r * 4 + c] * p; if (f) { for (let e = c; e < 4; e++) A[r * 4 + e] -= f * A[c * 4 + e]; B[r] -= f * B[c]; } } }
      for (let r = 3; r >= 0; r--) { let v = B[r]; for (let c = r + 1; c < 4; c++) v -= A[r * 4 + c] * J[c]; J[r] = v / A[r * 5]; } for (let r = 0; r < 4; r++) k[r] = clamp(k[r] + J[r], r < 3 ? -1.1 : -0.8, r < 3 ? 1.1 : 0.8); pose();
    }
    const left = kind < 2 && best < 1e9 ? best : sum[0], bent = bk && (bk[0] || bk[1] || bk[2] || bk[3]) ? bk : null; for (let r = 0; r < 4; r++) k[r] = bent ? bent[r] : 0; pose();
    if (kind < 2 && this.fine) { // remember where it lies, for the leaves that come after it: per step the midrib, along, across, up, and both edges
      const W = new Float32Array(LAY_N * 17); let x = 0, y = 0, z = 0, R = 0;
      for (let i = 0; i < LAY_N; i++) { const a = i * 9, w = i * 17, a0 = Math.max(0, i - 1) * 9 + 3, a1 = Math.min(LAY_N - 1, i + 1) * 9 + 3; let tx = P[a1] - P[a0], ty = P[a1 + 1] - P[a0 + 1], tz = P[a1 + 2] - P[a0 + 2]; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
        let wx = P[a + 6] - P[a], wy = P[a + 7] - P[a + 1], wz = P[a + 8] - P[a + 2]; const d = wx * tx + wy * ty + wz * tz; wx -= d * tx; wy -= d * ty; wz -= d * tz; const wl = Math.hypot(wx, wy, wz) || 1; wx /= wl; wy /= wl; wz /= wl; const nx = wy * tz - wz * ty, ny = wz * tx - wx * tz, nz = wx * ty - wy * tx, dt = (j, x, y, z) => (P[a + j] - P[a + 3]) * x + (P[a + j + 1] - P[a + 4]) * y + (P[a + j + 2] - P[a + 5]) * z;
        W.set([P[a + 3], P[a + 4], P[a + 5], tx, ty, tz, wx, wy, wz, nx, ny, nz, Math.abs(dt(0, wx, wy, wz)) + 0.01, dt(0, nx, ny, nz), dt(6, wx, wy, wz) + 0.01, dt(6, nx, ny, nz), tl / (i && i < LAY_N - 1 ? 2 : 1) * 0.6], w); x += P[a + 3] / LAY_N; y += P[a + 4] / LAY_N; z += P[a + 5] / LAY_N; }
      for (let i = 0; i < LAY_P; i++) R = Math.max(R, Math.hypot(P[i * 3] - x, P[i * 3 + 1] - y, P[i * 3 + 2] - z)); const c = layBox(Math.floor(x / LAY_G), Math.floor(y / LAY_G), Math.floor(z / LAY_G)), q = { rows: W, edge: Float32Array.from(P), ax: layAxis(P, new Float64Array(8)), x, y, z, R, ox, oy, oz }, l = this.near.get(c); if (l) l.push(q); else this.near.set(c, [q]); this.far = Math.max(this.far, R); this.last = q; q.bad = left > ok * 2;
    }
    return bent;
  };
  const _lm = new T.Matrix4(), _lv = V(0, 0, 0), _lc = new Float64Array(1);
  function flipGeo(G) { // the same leaf with its painting turned left to right
    if (G.userData.flip) return G.userData.flip; const u = G.attributes.uv.array, w = new Float32Array(u.length), g = new T.BufferGeometry(); for (let i = 0; i < u.length; i += 2) { w[i] = 1 - u[i]; w[i + 1] = u[i + 1]; }
    for (const n in G.attributes) g.setAttribute(n, G.attributes[n]); g.setAttribute('uv', new T.BufferAttribute(w, 2)); g.setIndex(G.index); g.parameters = G.parameters; g.userData = Object.assign({}, G.userData); return G.userData.flip = g;
  }
  function layGeo(G, k) { // the mesh itself, bent
    const P = G.attributes.position.array, N = G.attributes.normal.array, p = new Float32Array(P.length), q = new Float32Array(P.length), g = new T.BufferGeometry(); for (let i = 0; i < P.length; i += 3) { const o = layAt(k, P[i], P[i + 1], P[i + 2], N[i], N[i + 1], N[i + 2], _lo); p[i] = o[0]; p[i + 1] = o[1]; p[i + 2] = o[2]; q[i] = o[3]; q[i + 1] = o[4]; q[i + 2] = o[5]; }
    for (const n in G.attributes) g.setAttribute(n, G.attributes[n]); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(q, 3)); g.setIndex(G.index); g.userData = Object.assign({}, G.userData, { prof: null }); return g;
  }
  // ---------- Inspect frost: glassy resin heads on hair-thin stalks ----------
  // A big plant carries tens of millions of heads, far too many to store. So each bract and leaf shape keeps one even set of places where heads
  // stand (skinPoints, leafPoints), and the graphics card plants that set on every bract of that shape. Close up a bract gets the full set; further
  // off it gets the first third or tenth of it, a little bigger, which is the same even coat to the eye. What is off screen costs nothing.
  const STUDIO = (o => { for (const k in o) { const l = Math.hypot(...o[k]); o[k] = o[k].map(x => x / l); } return o; })({ key: [1.25, 1.55, 0.7], rim: [-1.5, 0.75, 0.25], back: [-0.35, 0.7, -1.6], fill: [0.3, 0.2, 1.5] }); // the Inspect lights (rig): directions from the plant to each light
  const FROST_CM = 0.021, FROST_D = 560, FROST_T = [[1, 1, 2.2], [0.34, 1.5, 0.9], [0.1, 2.3, 0]]; // head width in cm; heads per square cm; tiers: share of the heads, how much bigger, from what width on screen (px)
  const frostU = { uPx: { value: 1000 }, uMap: { value: null }, uLd: { value: [STUDIO.key, STUDIO.rim, STUDIO.back].map(a => new T.Vector3(...a)) }, uLc: { value: [0, 0, 0].map(() => new T.Vector3()) }, uLa: { value: 0.035 }, uRim: { value: 0 } }; // uLd, uLc: where Inspect's three main lights are and how strongly each lights the resin (lookLights)
  const frostVS = (line, leaf) => `${leaf ? layGLSL : ''}
    attribute vec3 nrm; attribute vec3 rnd; attribute float ao; ${line ? 'attribute float end;' : ''}
    attribute vec4 m0; attribute vec4 m1; attribute vec4 m2; attribute vec4 inf; attribute vec4 tint;
    uniform vec3 uTint; uniform float uBand; uniform float uPx; uniform float uBig; uniform float uCm; uniform vec3 uAge; uniform float uWT; uniform float uWA;
    varying vec3 vC; varying float vA; varying float vG;
    uniform vec3 uLd[3]; uniform vec3 uLc[3]; uniform float uLa; uniform float uRim;
    vec3 v3(vec3 a) { return vec3(max(0.0, dot(a, uLd[0]) * 0.86 + 0.14), max(0.0, dot(a, uLd[1]) * 0.86 + 0.14), max(0.0, dot(a, uLd[2]) * 0.86 + 0.14)); }
    void main() {
      vec3 p0 = position, n0 = nrm; ${leaf ? 'if (dot(tint, tint) > 0.0) lay(tint, p0, n0);' : ''}
      vec4 p4 = vec4(p0, 1.0); vec3 P = vec3(dot(m0, p4), dot(m1, p4), dot(m2, p4)), N = normalize(vec3(dot(m0.xyz, n0), dot(m1.xyz, n0), dot(m2.xyz, n0)));
      vec3 r = fract(rnd + inf.y * vec3(1.0, 1.618, 2.414));
      float hs = uCm * (0.7 + 0.6 * r.x) * inf.z * (1.0 - 0.34 * uBand); // a crowded coat is finer: small heads on tall stalks
      vec3 up = normalize(N + (r - 0.5) * 0.7);
      P += up * hs * (0.9 + 1.9 * r.y * r.y) * (1.0 + 1.5 * uBand) ${line ? '* end' : ''};
      { vec4 wo = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0); float ph = wo.x * 0.031 + wo.z * 0.027, h = max(P.y, 0.0), gust = 0.55 + 0.45 * sin(uWT * 0.31 + ph) * sin(uWT * 0.17 + ph * 0.7), k = h * h * 0.000035 * uWA * gust; // the same sway as the plant (windify)
        P.x += (sin(uWT * 0.9 + ph) + 0.3 * sin(uWT * 1.9 + ph * 1.7)) * k; P.z += cos(uWT * 0.7 + ph * 1.3) * k * 0.6; }
      vec4 mv = modelViewMatrix * vec4(P, 1.0); gl_Position = projectionMatrix * mv;
      vec3 L = v3(N), view = normalize(-mv.xyz), nv = normalize(normalMatrix * N); float slant = 1.0 - abs(dot(nv, view));
      L.yz *= mix(1.0, 0.12 + 1.3 * slant * sqrt(slant), uRim);
      vec3 lit = vec3(uLa) + L.x * uLc[0] + L.y * uLc[1] + L.z * uLc[2];
      lit += 0.13 * uBand; lit *= inf.x * (0.2 + 0.8 * ao) * (0.7 + 0.5 * r.z) * (0.8 + 0.45 * slant * slant);
      // every head ages on its own clock (h; heads on one bract run a little ahead or behind together): clear as glass, then milky, then amber, then brown
      float h = clamp(fract(rnd.x * 5.31 + rnd.y * 3.17 + inf.y * 9.7) * 0.86 + inf.y * 0.14, 0.0, 1.0), amb = smoothstep(0.0, 0.16, uAge.y - h), brn = smoothstep(0.0, 0.2, uAge.z - h);
      vG = inf.w > 0.0 ? 1.0 - smoothstep(0.0, 0.14, uAge.x - h) : 0.0;
      if (inf.w > 0.0) lit *= mix(mix(mix(vec3(1.06, 1.06, 1.0), vec3(1.0, 0.68, 0.27), amb), vec3(0.5, 0.25, 0.09), brn), vec3(0.8, 0.88, 0.84), vG) * mix(uTint, vec3(1.0), 0.7 * amb);
      else lit = tint.rgb * (0.25 + lit * 1.3); // the fuzz on a stigma takes the stigma's colour
      if (inf.w > 0.0 && fract(rnd.z * 7.31) > inf.w) gl_Position = vec4(0.0, 0.0, 9.0, 1.0); // a head this plant hasn't grown
      vC = lit;
      vC *= 1.0 - 0.38 * uBand * smoothstep(50.0, 180.0, -mv.z); // far off, heads drawn at their smallest size would bleach a crowded bud
      float px = hs * uPx / -mv.z;
      ${line ? 'if (inf.w > 0.0) vC *= mix(mix(vec3(0.5, 0.58, 0.42), vec3(0.6) * uTint, uBand), vec3(0.8, 0.84, 0.74), end); vA = mix(0.75, 0.95, uBand) * smoothstep(1.2 - 0.7 * uBand, 5.0 - 3.2 * uBand, px);'
        : `float w = px * uBig${leaf ? '' : ' * tint.a'}; gl_PointSize = clamp(w * 1.12, 1.4, 60.0); vA = min(1.0, w * w / 1.96 + 0.25);`}
    }`;
  const frostMat = (line, big, age, cm, band, tint, leaf) => new T.ShaderMaterial({
    uniforms: { uTint: { value: new T.Vector3(...tint) }, uBand: { value: band }, uPx: frostU.uPx, uMap: frostU.uMap, uLd: frostU.uLd, uLc: frostU.uLc, uLa: frostU.uLa, uRim: frostU.uRim, uBig: { value: big }, uCm: { value: cm }, uAge: { value: age }, uWT: WIND.t, uWA: WIND.amp }, transparent: true, depthWrite: !line, toneMapped: false, vertexShader: frostVS(line, leaf),
    fragmentShader: line ? 'varying vec3 vC; varying float vA;\nvoid main() { gl_FragColor = vec4(vC, vA);\n#include <encodings_fragment>\n}'
      : 'uniform sampler2D uMap; varying vec3 vC; varying float vA; varying float vG;\nvoid main() { vec4 t = texture2D(uMap, gl_PointCoord); if (t.a < 0.3) discard; float e = smoothstep(0.5, 0.92, length(gl_PointCoord - 0.5) * 2.0), s = smoothstep(0.93, 1.0, t.g); gl_FragColor = vec4(vC * t.rgb * (1.0 + 0.5 * vG * max(e, s)), t.a * vA * mix(1.0, 0.22 + 0.78 * max(e, s), vG)); // a clear head: you look through it, its rim and highlight catch the light\n#include <encodings_fragment>\n}' });
  function Frost(gsz, age, share, band, tint) { this.band = band || 0; this.tint = tint || [1, 1, 1]; // band 0..1: how far the coat has built up into ridges; tint: glassy heads pick up a little of the bud's own colour
    this.gsz = gsz; this.age = age; this.share = share; // age: the share of the heads that are past clear, past milky and past amber, the same numbers the loupe shows (SIM.harvestInfo). share: how much of a full coat this plant wears, from a dusting in early flower to all of it
    this.k = new Map(); }
  Frost.prototype.add = function (key, geo, pts, m, len, area, shade, id, part, lay) { // lay: a leaf's bend (Layer), null on a leaf that is not bent; part: how much of the plant's full coat this piece wears; area: skin in square cm, times how frosty this plant is
    let s = this.k.get(key); if (!s) this.k.set(key, s = { geo, pts, a: [], leaf: lay !== undefined });
    const E = m.elements, want = area * FROST_D; s.a.push(E[0], E[4], E[8], E[12], E[1], E[5], E[9], E[13], E[2], E[6], E[10], E[14], shade, hash(id, 77), clamp(Math.sqrt(want / (pts.n || FROST_N)), 0.7, 1.15), this.share * (part == null ? 1 : part), ...(lay === undefined ? [1, 1, 1, 1] : lay || [0, 0, 0, 0]), len); // a set has a fixed number of heads: on a small bract they are smaller, on a big one bigger
  };
  // the fine fuzz that makes a stigma look like chenille: each stretch of it is a short tube with hairs standing out all round
  const FUZZ_N = COARSE_DEVICE ? 26 : 44;
  let fuzzP = null; const fuzzPoints = () => { if (fuzzP) return fuzzP; fuzzP = new Float32Array(FUZZ_N * SMP); for (let i = 0; i < FUZZ_N; i++) { const a = i * 2.39996, c = Math.cos(a), s = Math.sin(a); fuzzP.set([c * 0.8, (i + 0.5) / FUZZ_N, s * 0.8, c, 0.25, s, 1], i * SMP); } return fuzzP; };
  Frost.prototype.fuzz = function (a, b, r, rgb, id) {
    const E = _fm.compose(a, _fq.setFromUnitVectors(UP, _fv.copy(b).sub(a).normalize()), _fv.set(r, b.distanceTo(a), r)).elements; let s = this.k.get('fuzz'); if (!s) this.k.set('fuzz', s = { geo: null, pts: fuzzPoints, a: [], near: true });
    s.a.push(E[0], E[4], E[8], E[12], E[1], E[5], E[9], E[13], E[2], E[6], E[10], E[14], 1, hash(id, 78), clamp(r / 0.045, 0.5, 1.3), 0, rgb[0], rgb[1], rgb[2], 0.2, _fv.y);
  };
  const _fm = new T.Matrix4(), _fq = new T.Quaternion(), _fv = V(0, 0, 0);
  // a few resin heads that flash like cut glass as the plant turns. Each candidate has its own tiny mirror facet and only lights up while that facet
  // throws a lamp at the camera, so it takes one small draw call and nothing has to be worked out between frames.
  const SPARK_N = COARSE_DEVICE ? 12000 : 18000, sparkU = { uOn: { value: 1 }, uSz: { value: 10 }, uTight: { value: 200 } };
  const sparkMat = new T.ShaderMaterial({
    uniforms: { uLd: frostU.uLd, uLc: frostU.uLc, uWT: WIND.t, uWA: WIND.amp, uOn: sparkU.uOn, uSz: sparkU.uSz, uTight: sparkU.uTight }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false,
    vertexShader: `attribute vec3 nrm; attribute vec3 rnd; uniform vec3 uLd[3]; uniform vec3 uLc[3]; uniform float uWT; uniform float uWA; uniform float uOn; uniform float uSz; uniform float uTight; varying vec3 vC;
    void main() {
      vec3 P = position;
      { vec4 wo = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0); float ph = wo.x * 0.031 + wo.z * 0.027, h = max(P.y, 0.0), gust = 0.55 + 0.45 * sin(uWT * 0.31 + ph) * sin(uWT * 0.17 + ph * 0.7), k = h * h * 0.000035 * uWA * gust; // the same sway as the plant (windify)
        P.x += (sin(uWT * 0.9 + ph) + 0.3 * sin(uWT * 1.9 + ph * 1.7)) * k; P.z += cos(uWT * 0.7 + ph * 1.3) * k * 0.6; }
      vec4 w = modelMatrix * vec4(P, 1.0); vec3 V = normalize(cameraPosition - w.xyz), F = normalize(nrm + (rnd - 0.5) * 1.5); float g = 0.0; vec3 c = vec3(0.0);
      for (int i = 0; i < 3; i++) { float q = pow(max(0.0, dot(F, normalize(V + uLd[i]))), uTight); g += q; c += q * uLc[i]; }
      g = min(1.0, g) * step(0.0, dot(nrm, V)) * uOn;
      vC = mix(c / max(0.001, max(c.r, max(c.g, c.b))), vec3(1.0), 0.55) * sqrt(g);
      gl_Position = projectionMatrix * viewMatrix * w; gl_Position.z -= 0.0015 * gl_Position.w; gl_PointSize = uSz * (0.45 + 0.55 * rnd.x) * (0.4 + 0.6 * g);
      if (g < 0.06) gl_Position = vec4(0.0, 0.0, 9.0, 1.0);
    }`,
    fragmentShader: `varying vec3 vC;
    void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = length(q), a = exp(-r * r * 22.0) * 1.3 + (exp(-abs(q.x) * 26.0) * exp(-abs(q.y) * 3.6) + exp(-abs(q.y) * 26.0) * exp(-abs(q.x) * 3.6)) * 0.5; a *= smoothstep(1.0, 0.55, r); gl_FragColor = vec4(vC * a, 1.0);
    #include <encodings_fragment>
    }` });
  Frost.prototype.sparks = function () {
    const sets = [...this.k.values()].filter(s => !s.near && s.a.length), tot = sets.reduce((a, s) => a + s.a.length / 21, 0); if (!tot || this.share < 0.15) return null;
    const n = Math.round(SPARK_N * clamp(this.share, 0.3, 1)), p = new Float32Array(n * 3), q = new Float32Array(n * 3), r = new Float32Array(n * 3); let i = 0;
    sets.forEach((s, si) => { const P = s.pts(s.geo, Math.round(this.band * 2)), m = P.length / SMP, cnt = s.a.length / 21, want = si === sets.length - 1 ? n - i : Math.min(n - i, Math.round(n * cnt / tot));
      for (let j = 0; j < want; j++, i++) { const o = Math.floor(hash(i, 601) * cnt) * 21, h = Math.floor(hash(i, 602) * m) * SMP, A = s.a, up = FROST_CM * this.gsz * 4, B = s.leaf ? layAt(A.slice(o + 16, o + 20), P[h], P[h + 1], P[h + 2], P[h + 3], P[h + 4], P[h + 5], _lo) : P.subarray(h, h + 6); let nx = 0, ny = 0, nz = 0;
        const row = (k, w, x) => A[o + k] * B[x] + A[o + k + 1] * B[x + 1] + A[o + k + 2] * B[x + 2] + w * A[o + k + 3]; nx = row(0, 0, 3); ny = row(4, 0, 3); nz = row(8, 0, 3); const l = Math.hypot(nx, ny, nz) || 1;
        p.set([row(0, 1, 0) + nx / l * up, row(4, 1, 0) + ny / l * up, row(8, 1, 0) + nz / l * up], i * 3); q.set([nx / l, ny / l, nz / l], i * 3); r.set([hash(i, 603), hash(i, 604), hash(i, 605)], i * 3); } });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('nrm', new T.BufferAttribute(q, 3)); g.setAttribute('rnd', new T.BufferAttribute(r, 3));
    const o = new T.Points(g, sparkMat); o.frustumCulled = false; o.raycast = () => { }; o.renderOrder = 3; o.userData.frost = o.userData.spark = true; return o;
  };
  Frost.prototype.group = function () {
    const grp = new T.Group(), sets = []; frostU.uMap.value = beadTex(); const mats = FROST_T.map(t => [false, true, 0, 1].map(l => frostMat(!!l, t[1], this.age, FROST_CM * this.gsz, this.band, this.tint, typeof l === 'number')));
    for (const s of this.k.values()) {
      const P = s.pts(s.geo, Math.round(this.band * 2)), n = P.length / SMP, st = 21, cnt = s.a.length / st, A = Float32Array.from(s.a);
      const mk = two => { const k = two ? 2 : 1, p = new Float32Array(n * 3 * k), q = new Float32Array(n * 3 * k), r = new Float32Array(n * 3 * k), o = new Float32Array(n * k), e = new Float32Array(n * k);
        for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const d = i * k + j; for (let c = 0; c < 3; c++) { p[d * 3 + c] = P[i * SMP + c]; q[d * 3 + c] = P[i * SMP + 3 + c]; r[d * 3 + c] = hash(i, 31 + c); } o[d] = P[i * SMP + 6]; e[d] = j; }
        return { position: new T.BufferAttribute(p, 3), nrm: new T.BufferAttribute(q, 3), rnd: new T.BufferAttribute(r, 3), ao: new T.BufferAttribute(o, 1), end: two ? new T.BufferAttribute(e, 1) : null }; };
      const hd = mk(false), ln = mk(true), tiers = (s.near ? FROST_T.slice(0, 2) : FROST_T).map((t, ti) => {
        const ib = new T.InstancedInterleavedBuffer(new Float32Array(cnt * 20), 20); ib.setUsage(T.DynamicDrawUsage);
        const make = (at, line) => { const g = new T.InstancedBufferGeometry(); for (const k in at) if (at[k]) g.setAttribute(k, at[k]); ['m0', 'm1', 'm2', 'inf', 'tint'].forEach((k, i) => g.setAttribute(k, new T.InterleavedBufferAttribute(ib, 4, i * 4))); g.instanceCount = 0; g.setDrawRange(0, Math.ceil(n * t[0]) * (line ? 2 : 1));
          const o = line ? new T.LineSegments(g, mats[ti][s.leaf ? 3 : 1]) : new T.Points(g, mats[ti][s.leaf ? 2 : 0]); o.frustumCulled = false; o.raycast = () => { }; o.renderOrder = line ? 1 : 2; o.userData.frost = true; o.visible = false; grp.add(o); return o; };
        return { ib, objs: ti < 2 ? [make(hd, false), make(ln, true)] : [make(hd, false)], n: 0 }; });
      sets.push({ A, st, cnt, tiers });
    }
    const sp = grp.userData.spark = this.sparks(); if (sp) grp.add(sp);
    grp.userData.sets = sets; grp.userData.cm = FROST_CM * this.gsz; return grp;
  };
  // sort every bract into its tier for this camera; only runs when the camera has moved
  function frostStep(grp, cam, H) {
    const U = grp.userData, M = cam.matrixWorldInverse.elements, y0 = grp.parent.position.y, tn = Math.tan(cam.fov * Math.PI / 360), px = H / 2 / tn, cz = 1 / Math.cos(Math.atan(tn)), tx = tn * cam.aspect, cxs = Math.sqrt(1 + tx * tx), vo = cam.view && cam.view.enabled ? cam.view : null, ox = vo ? Math.abs(vo.offsetX / vo.fullWidth) * 2 * tx : 0, oy = vo ? Math.abs(vo.offsetY / vo.fullHeight) * 2 * tn : 0;
    const k = Array.from(M).map(x => x.toFixed(3)).join() + H + ox + '|' + oy; if (U.k === k) return; U.k = k; frostU.uPx.value = px;
    for (const s of U.sets) {
      for (const t of s.tiers) t.n = 0;
      for (let i = 0; i < s.cnt; i++) {
        const o = i * s.st, A = s.A, len = A[o + 20], x = A[o + 3] + A[o + 1] * 0.5, y = A[o + 7] + A[o + 5] * 0.5 + y0, z = A[o + 11] + A[o + 9] * 0.5; // the middle of the bract
        const vz = -(M[2] * x + M[6] * y + M[10] * z + M[14]); if (vz < -len) continue; const vx = M[0] * x + M[4] * y + M[8] * z + M[12], vy = M[1] * x + M[5] * y + M[9] * z + M[13], r = len * 0.7;
        if (Math.abs(vx) - vz * (tx + ox) > r * cxs || Math.abs(vy) - vz * (tn + oy) > r * cz) continue; // off screen
        const w = U.cm * A[o + 14] * px / Math.max(1, vz - r), t = s.tiers[w > FROST_T[0][2] ? 0 : w > FROST_T[1][2] ? 1 : 2]; if (t) t.ib.array.set(A.subarray(o, o + 20), t.n++ * 20);
      }
      for (const t of s.tiers) { t.ib.updateRange.count = t.n * 20; t.ib.needsUpdate = true; for (const o of t.objs) { o.geometry.instanceCount = t.n; o.visible = t.n > 0; } }
    }
  }
  // a closed male flower: five sepals folded into a ridged, slightly pointed bead (base at -y, tip at +y)
  function mkSac(rings, sides, v) {
    const pts = [];
    for (let i = 0; i <= rings; i++) { const t = i / rings; pts.push(new T.Vector2(Math.max(0.001, Math.pow(Math.sqrt(Math.max(0, 1 - Math.pow(2 * t - 1, 2))), 0.85) * (1 - 0.3 * t * t) * (1 + 0.08 * Math.sin(Math.PI * t) * (v - 1))), t * 2 - 1)); }
    const g = new T.LatheGeometry(pts, sides), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.atan2(z, x) + v * 0.4, t = (y + 1) / 2;
      const k = 1 - 0.14 * Math.sin(Math.PI * t) * (1 - Math.pow(Math.abs(Math.sin(2.5 * a)), 0.6)); // five seams where the sepals meet
      P.setXYZ(i, x * k, y, z * k);
    }
    g.computeVertexNormals(); return g;
  }
  const sacHi = [0, 1, 2].map(v => mkSac(8, 15, v)), sacLo = [0, 1].map(v => mkSac(4, 10, v));
  // one sepal of an open male flower: a narrow, cupped, pointed petal that curls back
  function mkSepal(curl) {
    const g = new T.PlaneGeometry(1, 1, 4, 7), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const y = P.getY(i) + 0.5, w = Math.pow(Math.sin(Math.PI * Math.min(1, y * 0.92 + 0.04)), 0.75) * (1 - 0.35 * y) * 0.42, x = P.getX(i) * w * 2;
      P.setXYZ(i, x, y * (1 - curl * 0.15), Math.abs(x) * 0.9 - curl * y * y * 0.7);
    }
    g.computeVertexNormals(); return g;
  }
  const sepalG = [mkSepal(0.6), mkSepal(1.1)]; // 4x7 grid
  const antherG = (() => { const g = new T.SphereGeometry(1, 7, 5), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 - 0.22 * Math.pow(Math.max(0, 1 - Math.abs(x) * 4), 2); P.setXYZ(i, x * k, y, z); } g.computeVertexNormals(); return g; })(); // two pollen sacs side by side with a groove between
  // trichome frost: a speckled texture (stalked resin heads) used as colour and bump on calyxes
  const budTexM = {};
  function budTex(lv) { // lv 0 normal .. 3 diamond: denser, bigger, whiter resin heads
    lv = lv | 0; if (budTexM[lv]) return budTexM[lv]; let budTexC;
    // stalked capitate trichomes: a carpet of tiny glassy heads, each with a shadow ring (bump) and a bright cap
    const N = LOWMEM ? 256 : 512, k = N / 256, cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d');
    const bv = document.createElement('canvas'); bv.width = bv.height = N; const b = bv.getContext('2d');
    x.fillStyle = ['#a9ada4', '#abafa6', '#adb1a8', '#afb3aa'][lv]; x.fillRect(0, 0, N, N); b.fillStyle = '#5a5a5a'; b.fillRect(0, 0, N, N);
    // separate resin heads on a jittered grid: an even coat, never a solid crust, each head with its own shadow and glint
    const cnt = [2600, 3200, 3900, 4600][lv] * k * k, cell = N / Math.sqrt(cnt), nc = Math.round(N / cell), cs = N / nc;
    for (let gy = 0; gy < nc; gy++) for (let gx = 0; gx < nc; gx++) {
      if (Math.random() < 0.18) continue;
      const r = (0.7 + Math.random() * (0.6 + lv * 0.12)) * k, px = (gx + 0.5) * cs + (Math.random() - 0.5) * (cs - r * 2), py = (gy + 0.5) * cs + (Math.random() - 0.5) * (cs - r * 2), w = 222 + Math.random() * 33;
      for (const ox of [0, px < 4 * k ? N : px > N - 4 * k ? -N : 0]) for (const oy of [0, py < 4 * k ? N : py > N - 4 * k ? -N : 0]) { // wrap at the edges so the tile repeats cleanly
        const X = px + ox, Y = py + oy;
        b.fillStyle = 'rgba(25,25,25,0.6)'; b.beginPath(); b.arc(X + r * 0.35, Y + r * 0.45, r * 1.25, 0, TAU); b.fill();
        const bw = 220 + Math.random() * 35 | 0; b.fillStyle = `rgb(${bw},${bw},${bw})`; b.beginPath(); b.arc(X, Y, r, 0, TAU); b.fill();
        x.fillStyle = 'rgba(48,60,40,0.2)'; x.beginPath(); x.arc(X + r * 0.3, Y + r * 0.4, r * 1.15, 0, TAU); x.fill(); // a soft contact shadow keeps each head distinct without turning the skin scaly
        const g = x.createRadialGradient(X - r * 0.3, Y - r * 0.35, r * 0.1, X, Y, r); g.addColorStop(0, `rgba(255,255,253,0.98)`); g.addColorStop(0.6, `rgba(${w},${w},${w - 4},0.92)`); g.addColorStop(1, `rgba(${w - 40},${w - 34},${w - 44},0.85)`);
        x.fillStyle = g; x.beginPath(); x.arc(X, Y, r, 0, TAU); x.fill();
      }
    }
    const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.encoding = T.sRGBEncoding; t.repeat.set(4, 3);
    const bt = new T.CanvasTexture(bv); bt.wrapS = bt.wrapT = T.RepeatWrapping; bt.repeat.set(4, 3); // finer resin heads: a frosted velvet up close
    const tc = t.clone(), btc = bt.clone(); tc.repeat.set(11, 8); btc.repeat.set(11, 8); tc.needsUpdate = btc.needsUpdate = true; // same resin scale on the big bud body as on a calyx
    budTexC = { t, bt, tc, btc }; budTexM[lv] = budTexC; return budTexC;
  }
  // Inspect calyx skin (v1.42): soft green tissue with faint lengthwise veins and a scatter of short resin heads painted at their true size.
  // The heads that stand up on stalks are real points (Batches.stalk), so this only has to fill in between them.
  const skinM = [];
  function skinCal(lv) {
    lv = lv | 0; if (skinM[lv]) return skinM[lv];
    const rnd = (i, s) => { const q = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return q - Math.floor(q); };
    const N = LOWMEM ? 256 : 512, k = N / 512, mk = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c; }, cv = mk(), bv = mk(), x = cv.getContext('2d'), b = bv.getContext('2d');
    x.fillStyle = '#cfd6c6'; x.fillRect(0, 0, N, N); b.fillStyle = '#808080'; b.fillRect(0, 0, N, N);
    const wrap = (px, py, r, f) => { for (const ox of [0, px < r ? N : px > N - r ? -N : 0]) for (const oy of [0, py < r ? N : py > N - r ? -N : 0]) f(px + ox, py + oy); };
    for (let i = 0; i < 70; i++) { const r = (30 + rnd(i, 71) * 60) * k, d = rnd(i, 74) < 0.5; wrap(rnd(i, 72) * N, rnd(i, 73) * N, r, (X, Y) => { const g = x.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, d ? 'rgba(150,170,132,0.22)' : 'rgba(238,240,214,0.2)'); g.addColorStop(1, 'rgba(200,210,190,0)'); x.fillStyle = g; x.fillRect(X - r, Y - r, r * 2, r * 2); }); } // soft mottling
    for (let i = 0; i < 11; i++) { // veins run base to tip (v): a few strong ones with faint ones between, and fine side branches that lose themselves in the skin
      const x0 = (i + 0.5 + (rnd(i, 75) - 0.5) * 0.7) / 11 * N, w = 2 * Math.PI * (1 + i % 2) / N, am = 7 * k, st = i % 3 === 0 ? 1 : 0.35 + rnd(i, 79) * 0.25, at = y => x0 + Math.sin(y * w + i * 2) * am;
      for (const [c, rgb, al, lw] of [[x, '238,244,206', 0.42, 3 * k], [b, '196,196,196', 0.55, 6 * k]]) {
        const go = (f, n, W, A) => { c.strokeStyle = `rgba(${rgb},${A})`; c.lineWidth = W; c.beginPath(); for (let q = 0; q <= n; q++) { const [X, Y] = f(q / n); q ? c.lineTo(X, Y) : c.moveTo(X, Y); } c.stroke(); };
        go(t => [at(t * (N + 8 * k) - 4 * k), t * (N + 8 * k) - 4 * k], 60, lw * (0.6 + 0.4 * st), al * st);
        for (let j = 0; j < 7; j++) { const y0 = rnd(i * 9 + j, 80) * N, sd = rnd(i * 9 + j, 81) < 0.5 ? -1 : 1, L = (24 + rnd(i * 9 + j, 82) * 34) * k; for (const oy of [0, N, -N]) go(t => [at(y0) + sd * L * 0.55 * Math.sin(t * 1.4), y0 + oy - L * 1.6 * t], 8, lw * 0.5, al * 0.4); }
      }
    }
    const cnt = [620, 780, 950, 1150][lv];
    for (let i = 0; i < cnt; i++) {
      const r = (2.2 + rnd(i, 76) * 2 + lv * 0.25) * k;
      wrap(rnd(i, 77) * N, rnd(i, 78) * N, r * 3, (X, Y) => {
        let g = x.createRadialGradient(X + r * 0.5, Y + r * 0.7, 0, X + r * 0.5, Y + r * 0.7, r * 1.7); g.addColorStop(0, 'rgba(70,88,56,0.16)'); g.addColorStop(1, 'rgba(52,70,40,0)'); x.fillStyle = g; x.fillRect(X - r * 2.5, Y - r * 2.5, r * 5, r * 5);
        g = x.createRadialGradient(X - r * 0.35, Y - r * 0.4, r * 0.05, X, Y, r); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(244,248,238,0.85)'); g.addColorStop(0.75, 'rgba(206,216,196,0.7)'); g.addColorStop(1, 'rgba(240,246,234,0.75)'); x.fillStyle = g; x.beginPath(); x.arc(X, Y, r, 0, TAU); x.fill();
        g = b.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, 'rgba(235,235,235,0.9)'); g.addColorStop(1, 'rgba(128,128,128,0)'); b.fillStyle = g; b.beginPath(); b.arc(X, Y, r, 0, TAU); b.fill();
      });
    }
    const T2 = (c, col) => { const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; if (col) t.encoding = T.sRGBEncoding; t.repeat.set(2, 1.15); t.anisotropy = 4; return t; };
    return skinM[lv] = { t: T2(cv, true), bt: T2(bv) };
  }
  function mkCore(v, lo) {
    // Flower core: overlapping rounded bract/calyx shoulders rather than a smooth, generic berry.
    // The low-frequency lobes keep the silhouette organic; finer ridges catch side light in Inspect.
    const g = new T.SphereGeometry(1, lo || 24, lo ? lo - 2 : 18), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      const a = Math.atan2(z, x), lat = Math.acos(clamp(y, -1, 1));
      const shoulder = Math.sin(a * (5 + (v % 2)) + y * 2.4 + v * 1.7);
      const lobe = Math.cos(a * 7 + y * 3.2 + v * 2.1);
      const seam = Math.exp(-Math.pow(Math.sin(a * 3.5 + y * 1.8 + v) * 5.5, 2));
      const k = 1
        + 0.105 * Math.sin(x * 3.1 + v * 2) * Math.sin(z * 2.7 + y * 1.3)
        + 0.075 * Math.sin(y * 4.3 + x * 2 + v)
        + 0.045 * Math.sin(z * 5.2 - y * 3.7 + v * 3)
        + 0.035 * shoulder * Math.sin(lat)
        + 0.022 * lobe * Math.sin(lat * 1.4)
        - 0.018 * seam * Math.sin(lat);
      P.setXYZ(i, x * k, y * (1 + 0.018 * Math.sin(a * 4 + v)), z * k);
    }
    g.computeVertexNormals(); return g;
  }
  const coreG = [0, 1, 2].map(v => mkCore(v)), coreMid = [0, 1, 2].map(v => mkCore(v, 12)), coreFar = [0, 1, 2].map(v => mkCore(v, 7));
  let coreTexC = null;
  function coreTex() {
    if (coreTexC) return coreTexC;
    const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d');
    const bv = document.createElement('canvas'); bv.width = bv.height = N; const b = bv.getContext('2d');
    x.fillStyle = '#4a5a40'; x.fillRect(0, 0, N, N); b.fillStyle = '#202020'; b.fillRect(0, 0, N, N);
    for (let i = 0; i < 260; i++) { // packed calyx bumps, tiled so the texture repeats seamlessly
      const px = Math.random() * N, py = Math.random() * N, rx = 6 + Math.random() * 7, ry = rx * (1.2 + Math.random() * 0.5), a = (Math.random() - 0.5) * 0.9;
      for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) {
        const cx = px + ox, cy = py + oy; if (cx < -20 || cx > N + 20 || cy < -20 || cy > N + 20) continue;
        x.save(); x.translate(cx, cy); x.rotate(a); x.scale(1, ry / rx);
        let gr = x.createRadialGradient(-rx * 0.25, -rx * 0.3, 0, 0, 0, rx); const l = 150 + Math.random() * 50;
        gr.addColorStop(0, `rgb(${l},${l + 8},${l - 14})`); gr.addColorStop(0.7, `rgb(${l * 0.66 | 0},${l * 0.74 | 0},${l * 0.56 | 0})`); gr.addColorStop(1, 'rgba(50,62,42,0)');
        x.fillStyle = gr; x.beginPath(); x.arc(0, 0, rx, 0, TAU); x.fill(); x.restore();
        b.save(); b.translate(cx, cy); b.rotate(a); b.scale(1, ry / rx);
        gr = b.createRadialGradient(0, 0, 0, 0, 0, rx); gr.addColorStop(0, '#d8d8d8'); gr.addColorStop(1, 'rgba(32,32,32,0)');
        b.fillStyle = gr; b.beginPath(); b.arc(0, 0, rx, 0, TAU); b.fill(); b.restore();
      }
    }
    for (let i = 0; i < 4200; i++) { const px = Math.random() * N, py = Math.random() * N, r = 0.35 + Math.random() * 0.6, w = 200 + Math.random() * 55; x.fillStyle = `rgba(${w},${w},${w - 6},0.8)`; x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill(); }
    const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.encoding = T.sRGBEncoding; t.repeat.set(6, 4);
    const bt = new T.CanvasTexture(bv); bt.wrapS = bt.wrapT = T.RepeatWrapping; bt.repeat.set(6, 4);
    coreTexC = { t, bt }; return coreTexC;
  }
  const lowSphere = new T.SphereGeometry(1, 7, 5), hiSphere = new T.SphereGeometry(1, 16, 12);

  function fruitGeoVar(shape, irr, curl, v) {
    const ib = Math.round(clamp(irr, 0, 1) * 3), cb = Math.round(clamp(curl, 0, 1) * 3), key = shape + '|' + ib + '|' + cb + '|' + v;
    if (!ib && !cb) return fruitGeo(shape);
    let g = fruitGeoCache.get(key); if (g) return g;
    g = fruitGeo(shape).clone(); const P = g.attributes.position, ph = v * 1.7, lobes = 4 + (v % 3), long = /long|cuke|bean|banana/.test(shape);
    for (let i = 0; i < P.count; i++) {
      let x = P.getX(i), z = P.getZ(i), y = P.getY(i); const a = Math.atan2(z, x), t = clamp((y + 1.5) / 3, 0, 1);
      if (!long && ib) { // heirloom ribs and lobes, a flatter squat shape, one shoulder bigger than the other
        const tl = clamp((y + 0.95) / 1.9, 0, 1), k = 1 + ib * 0.035 * Math.pow(0.5 + 0.5 * Math.cos(a * lobes + ph), 1.5) * (0.4 + tl) * Math.sin(Math.PI * Math.min(1, tl * 1.15)) + ib * 0.02 * Math.cos(a + ph);
        x *= k; z *= k; y *= 1 - ib * 0.035;
      }
      if (long && (ib || cb)) { // pods bend and twist: some straight, some hooked or wrinkled
        const bend = (cb * 0.12 + ib * 0.03) * (y + 1.5) * (y + 1.5);
        x += Math.cos(ph) * bend; z += Math.sin(ph) * bend;
        const k = 1 + ib * 0.04 * Math.sin(a * 3 + y * 6 + ph); x *= k; z *= k;
      }
      P.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals(); g.computeBoundingBox(); fruitGeoCache.set(key, g); return g;
  }
  /* ---------- chilli pods from their genes (capsicum.js): stem end at y=0, pod hangs down to y=-2 ----------
     W radius, SH shoulder, TIP blunt/pointed/stinger, LOB lobes, WR wrinkles, BU pimples, CR crown wings, RD round, curl */
  const podCache = new Map();
  // the genes, rounded a little so near-identical plants share the same meshes
  const PODQ = { W: 0.04, SH: 0.1, TIP: 0.05, LOB: 0.1, WR: 0.1, BU: 0.1, CR: 0.1, RD: 0.1, CU: 0.1, PL: 0.1, NK: 0.1, TW: 0.1, IR: 0.1 };
  function podSpec(P, v) { const q = {}; let key = v + '|'; for (const k in PODQ) { const n = Math.round(clamp(P[k] == null ? (k === 'IR' ? 0.5 : 0) : P[k], -2, 3) / PODQ[k]); q[k] = n * PODQ[k]; key += n + ','; } return { q, key }; }
  const podShape = (P, v) => PODS.get(podSpec(P, v).q, v);
  const podKeep = (key, g) => { if (podCache.size > (LOWMEM ? 90 : 200)) podCache.delete(podCache.keys().next().value); podCache.set(key, g); return g; };
  function podGeo(P, v) {
    const sp = podSpec(P, v), Pq = sp.q, key = 'pod' + sp.key + (HI ? 'h' : FAR); let g = podCache.get(key); if (g) return g;
    const M = PODS.get(Pq, v), blis = Pq.BU > 0.35 || Pq.PL > 0.4, rough = Pq.WR > 0.3 || Pq.CR > 0.3 || Pq.W > 0.8;
    const [nS, nA] = HI ? (blis ? (LOWMEM ? [72, 68] : [92, 84]) : rough ? (LOWMEM ? [52, 46] : [64, 54]) : [46, 36]) : FAR > 2 ? [12, 10] : FAR > 1 ? (blis ? [22, 20] : [16, 12]) : blis ? [46, 42] : rough ? [32, 28] : [26, 18];
    const ur = Math.max(1, Math.round(TAU * Pq.W / 2.2)), pos = [], uv = [], idx = [], ao = [], tf = [], pt = [];
    for (let i = 0; i <= nS; i++) {
      const t = i / nS, s = clamp(t < 0.12 ? t * 0.8 : t > 0.88 ? 1 - 0.14 * Math.pow((1 - t) / 0.12, 1.7) : 0.096 + (t - 0.12) * 0.764 / 0.76, 0, 1); // more rings at the shoulder and the tip, where the curve is tight
      for (let j = 0; j <= nA; j++) {
        if (j === nA) { const k = pos.length / 3 - nA; pos.push(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]); uv.push(ur, 1 - s); ao.push(ao[k]); tf.push(tf[k]); continue; }
        M.at(s, j / nA * TAU, 1, 0, pt); const o = M.o;
        pos.push(pt[0], pt[1], pt[2]); uv.push(j / nA * ur, 1 - s); ao.push(clamp(1 + o.d * 2 + (o.pim ? (o.pim - 0.35) * 0.12 : 0), 0.5, 1.12) * (0.72 + 0.28 * Math.min(1, s * 14))); tf.push(o.rip); // creases sit in shadow
      }
    }
    for (let i = 0; i < nS; i++) for (let j = 0; j < nA; j++) { const a = i * (nA + 1) + j, b = a + nA + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('ao', new T.Float32BufferAttribute(ao, 1)); g.setAttribute('tf', new T.Float32BufferAttribute(tf, 1)); g.setIndex(idx);
    g.computeVertexNormals(); podSeam(g, nS, nA); g.computeBoundingBox();
    return podKeep(key, g);
  }
  // join the lighting across the seam where the skin meets itself
  function podSeam(g, nS, nA) { const n = g.attributes.normal; for (let i = 0; i <= nS; i++) { const a = i * (nA + 1), b = a + nA, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); } }
  // the calyx hugs this pod's own shoulder, with teeth on the rim and a collar that runs up into the stalk
  function podCal(P, v) {
    const sp = podSpec(P, v), key = 'cal' + sp.key + (HI ? 'h' : FAR); let g = podCache.get(key); if (g) return g;
    const M = PODS.get(sp.q, v), C = M.cal, nR = HI ? 9 : 4, nA = HI ? 40 : FAR > 1 ? 10 : 20, pos = [], uv = [], ao = [], idx = [], pt = [], col = C.r * 0.3 + 0.012, hgt = 0.05 + C.r * 0.34;
    for (let i = 0; i <= nR; i++) for (let j = 0; j <= nA; j++) {
      const q = i / nR, a = (j % nA) / nA * TAU, th = Math.pow(Math.abs(Math.cos((a * C.n + C.p) / 2 + 0.5 * Math.sin(a))), 1.6), reach = C.s * (0.72 + 0.62 * th), t = clamp((q - 0.3) / 0.7, 0, 1);
      M.at(Math.max(0.004, t * reach), a, 1, -(0.012 + C.r * 0.05 + (i === nR ? -C.r * 0.02 : 0)), pt); let x = pt[0], y = pt[1] + 0.012 + C.r * (0.07 - 0.05 * t), z = pt[2];
      if (q < 0.42) { const k = fadeS(q / 0.42), r = col * (0.62 + 0.38 * k) * (1 + 0.07 * Math.cos(a * 5)); x = Math.cos(a) * r * (1 - k) + x * k; z = Math.sin(a) * r * (1 - k) + z * k; y = hgt * (1 - k) + y * k; }
      pos.push(x, y, z); uv.push(j / nA, q); ao.push((0.78 + 0.22 * th) * (0.85 + 0.3 * q) * (i === nR ? 0.8 : 1));
    }
    for (let i = 0; i < nR; i++) for (let j = 0; j < nA; j++) { const a = i * (nA + 1) + j, b = a + nA + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('ao', new T.Float32BufferAttribute(ao, 1)); g.setIndex(idx);
    g.computeVertexNormals(); podSeam(g, nR, nA); g.computeBoundingBox(); return podKeep(key, g);
  }
  const fadeS = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  // a mark that lies on the skin (sunscald, corking, blossom-end rot) instead of floating beside it
  function podPatch(P, v, s0, a0, ds, da, lift) {
    const M = podShape(P, v), n = 7, pos = [], uv = [], idx = [], pt = [];
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { let x = i / n * 2 - 1, y = j / n * 2 - 1; const m = Math.max(Math.abs(x), Math.abs(y)), l = Math.hypot(x, y) || 1, k = m / l * (0.86 + 0.28 * hash(i * 13 + j, v + 5)); x *= k; y *= k; M.at(clamp(s0 + x * ds, 0.01, 0.995), a0 + y * da, 1, -(lift || 0.012) * (m > 0.99 ? -0.3 : 1), pt); pos.push(pt[0], pt[1], pt[2]); uv.push(i / n, j / n); }
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, b = a + n + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  const lin1 = v => { v = clamp(v / 255, 0, 1); return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  // tint that takes a pod from its own colour to a second one where the skin is patchy (greener shoulders, dark sun blush)
  const podTint = (c, c2, b) => { const f = c.map((x, i) => clamp((lin1(c2[i]) + 0.002) / (lin1(x) + 0.002), 0, 30)); return [b[0], b[1], b[2], b[0] * f[0], b[1] * f[1], b[2] * f[2]]; };
  // the second colour of a pod: what its slower patches still look like
  function podCol2(P, rp, c, rainbow) {
    if (rp < 0.55) return P.purple ? mix(c, P.pf ? [70, 40, 66] : [58, 92, 46], 0.4) : mix(c, [44, 34, 40], 0.42); // green pods blush dark in strong light
    if (rp < 0.97) return podCol(P, Math.max(0.3, rp - 0.3), rainbow);
    return mix(c, mix(c, [70, 30, 10], 0.5), 0.55);
  }
  // one loose pod with its calyx, for the cut-open view and test renders
  function podLoose(P, v, rp) { const h0 = HI, f0 = FAR; HI = true; FAR = 0; try { return podLoose0(P, v, rp); } finally { HI = h0; FAR = f0; } }
  // draw a small studio scene onto a plain canvas with the shared sprite renderer, so the cut view needs no graphics context of its own
  function podRender(cv, sc, cam) {
    const s = R.getSize(new T.Vector2()), pr = R.getPixelRatio(), sh = R.shadowMap.enabled, ex = R.toneMappingExposure; R.shadowMap.enabled = false; R.toneMappingExposure = 0.95;
    R.setPixelRatio(1); R.setSize(cv.width, cv.height, false); R.setClearColor(0x000000, 0); R.render(sc, cam);
    const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); g.drawImage(R.domElement, 0, 0);
    R.shadowMap.enabled = sh; R.toneMappingExposure = ex; R.setPixelRatio(pr); R.setSize(s.x, s.y, false);
  }
  function podLoose0(P, v, rp) {
    const grp = new T.Group(), rb = P.rainbow, c = podCol(P, rp, rb), sk = podSkin(P), t = skinTex(sk), stc = P.striped ? (rp < 0.55 ? [226, 220, 160] : P.ripe2) : P.varieg && rp < 0.78 ? [228, 222, 168] : null;
    const col = (g0, tt) => { const g = g0.clone(), ao = g.attributes.ao, tf = g.attributes.tf, C = new Float32Array(ao.count * 3); for (let i = 0; i < ao.count; i++) for (let k = 0; k < 3; k++) C[i * 3 + k] = ao.getX(i) * (tt.length === 6 ? tt[k] + (tt[k + 3] - tt[k]) * (tf ? tf.getX(i) : 0) : tt[k]); g.setAttribute('color', new T.BufferAttribute(C, 3)); return g; };
    const skin = new T.Mesh(col(podGeo(P, v), stc ? [1, 1, 1] : podTint(c, podCol2(P, rp, c, rb), [1, 1, 1])), new T.MeshPhysicalMaterial({ color: stc ? 0xffffff : col3(c), roughness: t.rough, clearcoat: t.cc, clearcoatRoughness: 0.15, map: stc ? stripeTex(c, stc, v % 2) : t.t, bumpMap: t.bt, bumpScale: t.bs, vertexColors: true, side: T.DoubleSide })); skin.name = 'skin'; grp.add(skin);
    const cal = new T.Mesh(col(podCal(P, v), [1, 1, 1]), new T.MeshStandardMaterial({ color: col3(podCalCol(P, rp, c)), roughness: 0.55, side: T.DoubleSide, vertexColors: true })); cal.name = 'calyx'; grp.add(cal);
    const C = podShape(P, v).cal, h0 = 0.05 + C.r * 0.34, r = C.r * 0.19 + 0.008, L = 0.35 + C.r * 0.5, bx = L * 0.3;
    const st = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([V(0, h0 - 0.05, 0), V(0, h0 + L * 0.35, 0), V(bx * 0.4, h0 + L * 0.7, 0), V(bx, h0 + L, 0)]), 14, r, 8), new T.MeshStandardMaterial({ color: col3(podCalCol(P, rp, c)), roughness: 0.6 })); st.name = 'stalk'; grp.add(st);
    return grp;
  }
  const podSkin = P => P.BU > 0.4 || P.PL > 0.45 ? 'pepb' : P.WR > 0.4 ? 'pepw' : 'pep';
  function podCalCol(P, rp, c) { const bl = P.BL > 0.25 ? clamp((rp - 0.7) / 0.3, 0, 1) * P.BL : 0; return bl > 0.05 ? mix([66, 104, 44], mix(c, [0, 0, 0], 0.15), bl * 0.85) : P.pf && P.purple ? [62, 78, 44] : [66, 104, 44]; } // Bubblegum types: the colour bleeds into the calyx
  // two-colour striped pod skins: irregular streaks running stem to tip, as on Fish, Candy Cane and Stripey pods
  const stripeCache = new Map();
  function stripeTex(c, st, v) {
    const key = c.map(x => (x / 8) | 0).join() + '|' + st.map(x => (x / 12) | 0).join() + '|' + v; let t = stripeCache.get(key); if (t) return t;
    const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d'), rnd = k => hash(v * 31 + 7, k);
    g.fillStyle = `rgb(${c.join(',')})`; g.fillRect(0, 0, N, N); g.filter = 'blur(1.5px)';
    // broad, ragged stripes of uneven width that fade out towards the stem, a few thin pinstripes, and splashes
    const n = 3 + Math.floor(rnd(1) * 4);
    for (let i = 0; i < n + 3; i++) {
      const thin = i >= n, x0 = (i + rnd(i + 3) * 0.8) / (thin ? 3 : n) * N, w0 = thin ? 2 + rnd(i + 30) * 4 : 10 + rnd(i + 30) * 30, end = 0.45 + rnd(i + 90) * 0.55;
      g.fillStyle = `rgba(${st.join(',')},${0.8 + rnd(i + 120) * 0.2})`;
      const L = [], Rr = [], K = 18;
      for (let k = 0; k <= K; k++) { const t = k / K, y = N - t * end * N, taper = Math.pow(Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.85)), 0.6), cx = x0 + Math.sin(t * 5 + i) * 7 + (rnd(i * 40 + k, 7) - 0.5) * 5, w = w0 * taper * (0.7 + rnd(i * 40 + k, 8) * 0.6); L.push([cx - w / 2, y]); Rr.push([cx + w / 2, y]); }
      for (const ox of [-N, 0, N]) { g.beginPath(); L.forEach(([x, y], k) => k ? g.lineTo(x + ox, y) : g.moveTo(x + ox, y)); Rr.reverse().forEach(([x, y]) => g.lineTo(x + ox, y)); Rr.reverse(); g.closePath(); g.fill(); }
    }
    for (let i = 0; i < 26; i++) { const x = rnd(i + 700) * N, y = N * (0.25 + rnd(i + 720) * 0.75), r = 1.5 + rnd(i + 740) * 5; g.fillStyle = `rgba(${st.join(',')},0.85)`; for (const ox of [-N, 0, N]) { g.beginPath(); g.ellipse(x + ox, y, r * 0.7, r * 1.6, 0, 0, TAU); g.fill(); } }
    g.filter = 'none';
    for (let i = 0; i < 160; i++) { g.fillStyle = 'rgba(255,255,255,0.05)'; g.beginPath(); g.arc(rnd(i + 200) * N, rnd(i + 400) * N, 3 + rnd(i + 600) * 8, 0, TAU); g.fill(); }
    t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.encoding = T.sRGBEncoding; t.anisotropy = 4;
    if (stripeCache.size > 48) stripeCache.delete(stripeCache.keys().next().value);
    stripeCache.set(key, t); return t;
  }
  // pod colour by ripeness: unripe, a dark or pale "breaker" stage, then the ripe colour
  function podCol(P, rp, rainbow) {
    if (rainbow) { const st = [[62, 30, 70], [236, 228, 186], [240, 150, 30], P.ripe]; const x = clamp(rp, 0, 1) * 3, i = Math.min(2, Math.floor(x)); return mix(st[i], st[i + 1], x - i); }
    const brk = /red|brown|caramel/.test(P.ck) ? (P.purple ? [92, 34, 34] : [104, 62, 26]) : P.ck === 'orange' ? [176, 128, 34] : /yellow|olive/.test(P.ck) ? [190, 192, 70] : [220, 222, 168];
    return rp < 0.55 ? P.un.slice() : rp < 0.8 ? mix(P.un, brk, (rp - 0.55) / 0.25) : mix(brk, P.ripe, clamp((rp - 0.8) / 0.2, 0, 1));
  }
  // Fruit skins: a near-white detail map (multiplied by the fruit's colour) and a bump map, painted per kind.
  // u runs round the fruit, v from blossom end to stem.
  const skinCache = new Map();
  function skinTex(kind) {
    let t = skinCache.get(kind); if (t) return t;
    const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d');
    const bv = document.createElement('canvas'); bv.width = bv.height = N; const b = bv.getContext('2d');
    const rnd = (i, k) => hash(i * 13 + kind.length * 101, k);
    g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, N, N); b.fillStyle = '#808080'; b.fillRect(0, 0, N, N);
    const dot = (ctx, x, y, r, c) => { ctx.fillStyle = c; for (const ox of [-N, 0, N]) { ctx.beginPath(); ctx.arc(x + ox, y, r, 0, TAU); ctx.fill(); } };
    const mottle = (n, a) => { for (let i = 0; i < n; i++) { const v = 225 + rnd(i, 1) * 30 | 0; dot(g, rnd(i, 2) * N, rnd(i, 3) * N, 3 + rnd(i, 4) * 10, `rgba(${v},${v},${v},${a})`); } };
    let rough = 0.35, cc = 0.6, bs = 0.3;
    if (kind === 'tom' || kind === 'pep' || kind === 'egg' || kind === 'gloss') { // glossy: faint mottling, tiny pores, star-burst lines round the stem on tomatoes
      mottle(220, 0.25); for (let i = 0; i < 900; i++) dot(b, rnd(i, 5) * N, rnd(i, 6) * N, 0.6, 'rgba(110,110,110,0.5)');
      if (kind === 'tom') { g.strokeStyle = 'rgba(200,200,190,0.35)'; for (let i = 0; i < 26; i++) { const x = i / 26 * N; g.lineWidth = 1; g.beginPath(); g.moveTo(x, N); g.lineTo(x + (rnd(i, 7) - 0.5) * 8, N * (0.72 + rnd(i, 8) * 0.12)); g.stroke(); } }
      rough = kind === 'egg' ? 0.22 : 0.26; cc = 0.9; bs = 0.15;
    } else if (kind === 'pepstr') { // variegated pods: cream streaks along the length (tinted brighter to make up for the darker base)
      g.fillStyle = '#9c9c9c'; g.fillRect(0, 0, N, N); g.filter = 'blur(2px)';
      for (let i = 0; i < 9; i++) { g.fillStyle = 'rgba(255,255,250,0.95)'; const x = (i + rnd(i, 20) * 0.6) / 9 * N, w = 3 + rnd(i, 21) * 9; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 6, N * 0.3, x - 6, N * 0.7, x + rnd(i, 22) * 8, N); g.lineTo(x + w, N); g.bezierCurveTo(x + w - 6, N * 0.7, x + w + 6, N * 0.3, x + w, 0); g.fill(); }
      g.filter = 'none'; for (let i = 0; i < 900; i++) dot(b, rnd(i, 5) * N, rnd(i, 6) * N, 0.6, 'rgba(110,110,110,0.5)'); rough = 0.26; cc = 0.9; bs = 0.15;
    } else if (kind === 'pepb') { // superhot skin: tight pebbled blisters, glossy on top, dull in the seams
      mottle(260, 0.2);
      for (let i = 0; i < 1700; i++) { const x = rnd(i, 30) * N, y = rnd(i, 31) * N, r = 3 + rnd(i, 32) * 5.5; for (const ox of [-N, 0, N]) { const gr = b.createRadialGradient(x + ox, y - r * 0.2, 0, x + ox, y, r); gr.addColorStop(0, 'rgba(200,200,200,0.55)'); gr.addColorStop(0.7, 'rgba(150,150,150,0.25)'); gr.addColorStop(1, 'rgba(90,90,90,0)'); b.fillStyle = gr; b.fillRect(x + ox - r, y - r, r * 2, r * 2); } }
      for (let i = 0; i < 260; i++) { const v = 205 + rnd(i, 33) * 25 | 0; dot(g, rnd(i, 34) * N, rnd(i, 35) * N, 1 + rnd(i, 36) * 2.5, `rgba(${v},${v},${v},0.35)`); }
      rough = 0.32; cc = 0.75; bs = 0.2;
    } else if (kind === 'pepw') { // habanero-type: glossy but crinkled
      mottle(200, 0.22); b.strokeStyle = 'rgba(70,70,70,0.35)'; b.filter = 'blur(3px)';
      for (let i = 0; i < 70; i++) { b.lineWidth = 1 + rnd(i, 9) * 2; b.beginPath(); const x = rnd(i, 10) * N, y = rnd(i, 11) * N; b.moveTo(x, y); b.bezierCurveTo(x + 10, y + 12, x - 8, y + 26, x + rnd(i, 12) * 10, y + 40); b.stroke(); }
      b.filter = 'none'; rough = 0.28; cc = 0.85; bs = 0.35;
    } else if (kind === 'straw') { // achenes sitting in little pits, in staggered rows
      for (let r = 0; r < 18; r++) for (let c = 0; c < 22; c++) {
        const x = (c + (r % 2) * 0.5) / 22 * N + (rnd(r * 31 + c, 13) - 0.5) * 4, y = (r + 0.5) / 18 * N + (rnd(r * 31 + c, 14) - 0.5) * 4;
        dot(b, x, y, 3.2, 'rgba(70,70,70,0.8)'); dot(b, x, y - 0.4, 1.3, 'rgba(200,200,200,1)');
        dot(g, x, y + 0.5, 2.6, 'rgba(150,140,120,0.3)'); dot(g, x, y, 1.25, `rgba(${230 + rnd(c, r) * 25 | 0},${200 + rnd(c, r + 1) * 40 | 0},120,1)`);
      }
      rough = 0.4; cc = 0.5; bs = 0.7;
    } else if (kind === 'cuke' || kind === 'zuke') { // pale stripes down the length, warts and spines
      for (let i = 0; i < 10; i++) { const x = i / 10 * N + rnd(i, 15) * 8; const gr = g.createLinearGradient(x - 9, 0, x + 9, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, `rgba(255,255,235,${kind === 'zuke' ? 0.25 : 0.55})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x - 9, 0, 18, N); }
      for (let i = 0; i < (kind === 'cuke' ? 160 : 900); i++) { const x = rnd(i, 16) * N, y = rnd(i, 17) * N; if (kind === 'cuke') { for (const ox of [-N, 0, N]) { const gr = b.createRadialGradient(x + ox, y, 0, x + ox, y, 3.4); gr.addColorStop(0, 'rgba(210,210,210,0.9)'); gr.addColorStop(1, 'rgba(128,128,128,0)'); b.fillStyle = gr; b.fillRect(x + ox - 4, y - 4, 8, 8); } dot(g, x, y, 0.9, 'rgba(255,255,240,0.9)'); } else dot(g, x, y, 0.9, 'rgba(255,255,220,0.6)'); }
      rough = 0.42; cc = 0.4; bs = 0.8;
    } else if (kind === 'net' || kind === 'netl') { // cantaloupe netting: a raised corky web
      g.fillStyle = '#d6dccb'; g.fillRect(0, 0, N, N); g.strokeStyle = 'rgba(250,246,226,0.95)'; b.strokeStyle = 'rgba(230,230,230,1)';
      const n = kind === 'net' ? 300 : 120, pts = [];
      for (let i = 0; i < n; i++) pts.push([rnd(i, 18) * N, rnd(i, 19) * N]);
      for (let i = 0; i < n; i++) {
        const [x, y] = pts[i], near = pts.map((q, k) => { let dx = q[0] - x; if (dx > N / 2) dx -= N; if (dx < -N / 2) dx += N; return [dx * dx + (q[1] - y) ** 2, dx, q[1] - y, k]; }).filter(q => q[3] !== i).sort((p, q) => p[0] - q[0]).slice(0, 3);
        for (const [, dx, dy] of near) for (const ctx of [g, b]) for (const ox of [-N, 0, N]) { ctx.lineWidth = 1.2 + rnd(i, 22) * 1.6; ctx.beginPath(); ctx.moveTo(x + ox, y); ctx.quadraticCurveTo(x + ox + dx * 0.5 + dy * 0.12, y + dy * 0.5 - dx * 0.12, x + ox + dx, y + dy); ctx.stroke(); }
      }
      if (kind === 'netl') { g.strokeStyle = 'rgba(120,150,100,0.5)'; for (let i = 0; i < 10; i++) { g.lineWidth = 2; g.beginPath(); g.moveTo(i / 10 * N, 0); g.lineTo(i / 10 * N, N); g.stroke(); } }
      rough = 0.8; cc = 0; bs = 1.4;
    } else if (kind === 'wmelon') { // dark irregular stripes
      for (let i = 0; i < 9; i++) { const x0 = i / 9 * N; g.fillStyle = 'rgba(40,60,30,0.75)'; g.beginPath(); g.moveTo(x0, 0); for (let y = 0; y <= N; y += 16) g.lineTo(x0 + Math.sin(y * 0.08 + i) * 6 + (rnd(i, y) - 0.5) * 6, y); for (let y = N; y >= 0; y -= 16) g.lineTo(x0 + 11 + Math.sin(y * 0.07 + i * 2) * 6 + (rnd(i + 9, y) - 0.5) * 6, y); g.fill(); }
      rough = 0.4; cc = 0.5; bs = 0.1;
    } else if (kind === 'matte') { mottle(260, 0.3); for (let i = 0; i < 400; i++) dot(g, rnd(i, 23) * N, rnd(i, 24) * N, 0.8, 'rgba(255,255,230,0.6)'); rough = 0.62; cc = 0.1; bs = 0.2; }
    else if (kind === 'banana') { // five faint ridges down the length, sugar-spot specks
      for (let i = 0; i < 5; i++) { const x = i / 5 * N; for (const [ctx, c] of [[g, 'rgba(160,150,90,0.35)'], [b, 'rgba(200,200,200,1)']]) { ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, N); ctx.stroke(); } }
      for (let i = 0; i < 160; i++) dot(g, rnd(i, 25) * N, rnd(i, 26) * N, 0.8 + rnd(i, 27) * 1.5, 'rgba(90,70,40,0.5)');
      rough = 0.5; cc = 0.2; bs = 0.6;
    } else if (kind === 'pine') { // hexagonal fruitlets, each with a spiny eye
      g.fillStyle = '#d8c890'; g.fillRect(0, 0, N, N);
      for (let r = 0; r < 12; r++) for (let c = 0; c < 9; c++) {
        const x = (c + (r % 2) * 0.5) / 9 * N, y = (r + 0.5) / 12 * N, rr = N / 9 * 0.55;
        for (const [ctx, c1, c2] of [[g, 'rgba(255,240,190,1)', 'rgba(150,110,50,1)'], [b, 'rgba(235,235,235,1)', 'rgba(40,40,40,1)']]) {
          for (const ox of [-N, 0, N]) { const gr = ctx.createRadialGradient(x + ox, y, rr * 0.15, x + ox, y, rr); gr.addColorStop(0, c2); gr.addColorStop(0.3, c1); gr.addColorStop(1, c2); ctx.fillStyle = gr; ctx.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + 0.5; ctx.lineTo(x + ox + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.9); } ctx.fill(); }
        }
        dot(g, x, y, 2.2, 'rgba(70,60,30,1)');
      }
      rough = 0.7; cc = 0.1; bs = 1.8;
    } else if (kind === 'pod') { // pods: seeds swell the wall in a row, fine fuzz
      for (let i = 0; i < 7; i++) { const y = (i + 0.5) / 7 * N; for (const ox of [0, N / 2]) { const gr = b.createRadialGradient(ox + N / 4, y, 2, ox + N / 4, y, N / 7); gr.addColorStop(0, 'rgba(220,220,220,1)'); gr.addColorStop(1, 'rgba(128,128,128,0)'); b.fillStyle = gr; b.fillRect(0, y - N / 7, N, N / 3.5); } }
      for (let i = 0; i < 1500; i++) dot(g, rnd(i, 28) * N, rnd(i, 29) * N, 0.5, 'rgba(255,255,255,0.4)');
      rough = 0.6; cc = 0.1; bs = 1.0;
    } else if (kind === 'bloom') { for (let i = 0; i < 2600; i++) dot(g, rnd(i, 30) * N, rnd(i, 31) * N, 0.7 + rnd(i, 32), 'rgba(235,240,255,0.45)'); rough = 0.85; cc = 0; bs = 0.1; } // the dusty bloom on blueberries and plums
    else if (kind === 'dragon' || kind === 'durian' || kind === 'cacao' || kind === 'fig') {
      mottle(200, 0.3); for (let i = 0; i < 600; i++) dot(b, rnd(i, 33) * N, rnd(i, 34) * N, 1 + rnd(i, 35) * 1.5, 'rgba(60,60,60,0.5)');
      if (kind === 'fig') { g.strokeStyle = 'rgba(255,255,240,0.25)'; for (let i = 0; i < 14; i++) { g.lineWidth = 2; g.beginPath(); g.moveTo(i / 14 * N, 0); g.lineTo(i / 14 * N, N); g.stroke(); } }
      rough = kind === 'dragon' ? 0.35 : 0.7; cc = kind === 'dragon' ? 0.5 : 0; bs = kind === 'durian' ? 1.6 : 0.8;
    } else { mottle(200, 0.25); for (let i = 0; i < 300; i++) dot(g, rnd(i, 36) * N, rnd(i, 37) * N, 0.7, 'rgba(255,250,220,0.6)'); } // lenticels: mango, papaya, citrus-like
    const tx = new T.CanvasTexture(cv); tx.wrapS = tx.wrapT = T.RepeatWrapping; tx.encoding = T.sRGBEncoding; tx.anisotropy = 4;
    const bt = new T.CanvasTexture(bv); bt.wrapS = bt.wrapT = T.RepeatWrapping;
    if (/^net/.test(kind)) { tx.repeat.set(4, 3); bt.repeat.set(4, 3); } // melon netting is fine-meshed
    t = { t: tx, bt, rough, cc, bs }; skinCache.set(kind, t); return t;
  }
  function skinKind(S, F) {
    const id = S.id;
    if (/tomato/.test(id)) return 'tom';
    if (/^pepper/.test(id)) return F.shape === 'lantern' ? 'pepw' : 'pep';
    if (F.shape === 'berry') return 'straw';
    if (/eggplant/.test(id)) return 'egg';
    if (/watermelon/.test(id)) return 'wmelon';
    if (/honeydew/.test(id)) return 'matte';
    if (/charentais/.test(id)) return 'netl';
    if (/melon/.test(id)) return 'net';
    if (/squash|zucchini/.test(id)) return 'zuke';
    if (F.shape === 'cuke') return 'cuke';
    return { banana: 'banana', pineapple: 'pine', bean: 'pod', berry_round: 'bloom', dragon: 'dragon', durian: 'durian', cacao: 'cacao', fig: 'fig', cherry: 'gloss', round: 'gloss' }[F.shape] || 'lent';
  }
  const FR3 = window.FRUIT3D && FRUIT3D.init({ T, hash, V, tube, basis, bez, LOWMEM }); // fruits and blossoms (js/fruit3d.js)
  const BL3 = FR3 && window.BLOOM3D && window.BLOOM ? BLOOM3D.init({ T, hash, V, tube, basis, bez, LOWMEM, dry: () => DRY }, FR3.kit) : null; // roses, orchids (js/bloom3d.js)
  const roomLo = () => { const g = window.GAME && GAME.get && GAME.get(); return !!(g && g.opt && g.opt.roomLo); };
  const STAT = { n: 0, a: 0 }; // debug: leaf blades and rough leaf area of the last build
  function build(p, S, opt) {
    opt = opt || {};
    const INSP = LEAF_HD = !!opt.inspect; FAR = INSP ? 0 : opt.far || 0; HI = !!opt.hi && !FAR; const FC = FARC[FAR], BH = !!opt.hi; // BH: this room draws its plants rich, so the lighter version carries the same frost, hairs and leaves
    STAT.n = 0; STAT.a = 0;
    const sym = window.RENDER && RENDER.computeSym ? RENDER.computeSym(p, S) : {};
    if (window.PHENO && !(p.ph && p.ph.form)) PHENO.ensure(p, S);
    const SD = p.ph && p.ph.seed != null ? Math.floor(p.ph.seed * 999983) : p.id * 97;
    const R = (k, i) => hash(SD + k * 7, i);
    const M = S.morph, dead = p.health <= 0, LK = S.look || {};
    const LKT = { id: LK.leaf || LK.vein || LK.under || LK.gloss != null ? S.id.slice(0, 18) : '', vein: LK.vein, vk: LK.vk, gloss: LK.gloss, under: LK.under, uk: LK.uk, prom: LK.prom };
    const LKC = Object.assign({}, LKT, { cn: 1 }); // cannabis: the detailed leaflet painting
    const CN = M.flower === 'cola' && M.leaf === 'palmate';
    const GS = window.SIM && SIM.growthStage ? SIM.growthStage(p) : p.stage; // seed, germ, sprout or the sim stage
    // training takes time to show: a cut tip leaves a stub and the new shoots grow out over about two weeks; tied-down
    // limbs turn their tips back up to the light over a few days. Old saves without the times show as fully grown.
    const TRG = (() => { const t = p.train || {}, hr = p.hrNow != null ? p.hrNow : (window.GAME && GAME.get && GAME.get().hour) || p.ageH, cutH = t.cutH != null ? t.cutH : t.topAt ? t.topAt.h : t.lastPinch != null ? t.lastPinch : null;
      const g = cutH == null ? 1 : clamp((hr - cutH) / 24 / 14, 0, 1); return { cut: g * g * (3 - 2 * g), lst: t.lstH == null ? 1 : clamp((hr - t.lstH) / 24 / 4, 0, 1) }; })();
    const colas0 = p.train && p.train.hand && p.train.hand.c0 != null ? p.train.hand.c0 : p.colas; // once shaped by hand, new tops are real stems of their own
    const colasV = colas0 > 1 ? Math.max(1, Math.round(colas0 * (0.5 + 0.5 * TRG.cut))) : colas0;
    // FM: this individual's growth habit (pheno.js rollForm); HX: how it has been grown (sim.js p.hx)
    const FM = Object.assign({ shape: 'tree', inter: 1, brLen: 1, brAng: 1, skip: 0, tilt: 0.03, tiltAz: 0, asym: 0, asymAz: 0, spread: 1, pet: 1, droop: 0, size: 1, leafMax: 0, twist: 0 }, (p.ph && p.ph.form) || {});
    const HX = p.hx || { n: 0, lit: 0, rel: 0, hot: 0, hiL: 0, cold: 0, rh: 0, swing: 0, ema: 1, uv: 0 };
    const CARE = {
      light: HX.lit > 24 ? HX.rel / HX.lit : clamp(HX.ema, 0.3, 1.6), // average light in bloom vs the ideal for the stage
      heat: HX.n > 24 ? clamp(HX.hot / HX.n * 9, 0, 1.5) : 0, // late-flower heat is what foxtails buds
      burn: HX.n > 24 ? clamp(HX.hiL / HX.n * 2.2, 0, 1.2) : 0,
      cold: HX.n > 24 ? clamp(HX.cold / (HX.n / 24) * 0.35, 0, 1.2) : 0,
      swing: HX.n > 24 ? clamp(HX.swing / (HX.n / 24) * 1.4, 0, 1.5) : 0,
      pray: clamp((HX.ema - 0.85) * 1.4, -0.3, 0.45),
    };
    const HD = p.train && p.train.hand && window.SIM && SIM.handH ? p.train.hand : null, PJ = opt.proj || { dH: 0, days: 0 }; // hand training (cuts, ties and leaves taken off one by one in Inspect); PJ: the same plant a while from now
    const H = Math.max(1.2, (HD ? SIM.handH(p) : p.height) + PJ.dH), nodes = Math.max(1, p.nodes); // a hand-shaped plant is drawn at the size it would have reached untrained, then cut and bent
    const shoots = [], SKEL = !!opt.skel; // every stem by name, so a cut or a tie finds the same stem again as the plant grows. skel: only work out the stems, draw nothing
    // Defoliation is remembered by which part of the plant existed when it was done (f = share of today's nodes
    // and height grown by then). Leaves on that old growth stay stripped for good, whatever training reshapes later;
    // only growth made since then is leafy. Small axillary leaves push back over about two weeks, as real side shoots do.
    const DEFOLS = (() => {
      const T0 = p.train || {}, hr = p.hrNow != null ? p.hrNow : (window.GAME && GAME.get && GAME.get().hour) || p.ageH;
      let L = T0.defols; if (!L && T0.defolH != null && T0.defolH > -900) L = [{ h: T0.defolH }]; // saves from before v0.70
      if (!L) return [];
      const nH = Math.max(1.2, p.natH || p.height);
      return L.filter(d => d.h <= hr).map(d => {
        const ageAt = p.ageH - (hr - d.h);
        let f = d.n != null ? d.n / nodes : ageAt / Math.max(1, p.ageH);
        if (d.H) f = Math.min(f, d.H / nH);
        return { f: clamp(f, 0, 1), days: (hr - d.h) / 24 };
      });
    })();
    const defolGone = (b, id, top, kind) => { 
      for (let i = 0; i < DEFOLS.length; i++) {
        const D = DEFOLS[i]; if (b >= D.f + 0.02) continue; // grown after this defoliation
        const q = kind === 'axil' ? 0.6 * (1 - clamp(D.days / 14, 0, 1) * 0.85) : kind === 'regrow' ? 0.42 * (1 - clamp(D.days / 21, 0, 1) * 0.8) : (top || b > D.f * 0.82 ? 0.4 : 0.85);
        if (R(31 + i * 11, id) < q) return true;
      }
      return false;
    };
    // v0.81: leaves picked for harvest leave gaps among the mature leaves that fill in over about two weeks
    const PICKS = (() => { const hr = (window.GAME && GAME.get && GAME.get().hour) || p.ageH; return (p.picks || []).map(k => ({ f: k.f, days: (hr - k.h) / 24 })).filter(k => k.days >= 0 && k.days < 14); })();
    const picked = (id, young) => { if (young || !PICKS.length) return false; for (let i = 0; i < PICKS.length; i++) if (R(520 + i * 7, id) < PICKS[i].f * (1 - PICKS[i].days / 14)) return true; return false; };
    const drought = p.stress.drought ? clamp(p.stress.drought, 0, 1) : 0;
    const droop = clamp(FM.droop - CARE.pray * 0.5 + drought * 0.9 + (sym.wilt || 0) * 0.9 + (p.stress.overwater || 0) * 1.2 + (sym.over || 0) * 0.5 + (p.health < 40 ? 0.4 : 0) - (sym.heat || 0) * 0.35, -0.4, 1.2);
    const burn = clamp((p.stress.salt || 0) * 0.8 + (sym.salt || 0) * 0.75 + (sym.k || 0) * 0.25, 0, 1);
    const heat = sym.heat || 0;
    const sizeK = clamp(Math.pow(p.biomass, 0.18) / 2.6, 0.25, 1.15);
    const leafSz = (LK.cm || LEAF_CM[M.leaf] || 9) * sizeK * (M.tree ? 0.8 : 1) * FM.size * (CARE.light < 0.7 ? 1.12 : 1); // shade leaves grow bigger and thinner
    let stemCol = M.tree ? (LK.bark ? mix(LK.bark, [96, 116, 62], 0.35) : [112, 90, 66]) : M.leaf === 'palmate' ? [108, 138, 72] : [104, 146, 70];
    if (!M.tree) stemCol = mix(stemCol, [124, 56, 98], clamp((sym.p || 0) * 0.6 + (sym.cold || 0) * 0.5, 0, 0.7));
    if (dead) stemCol = [112, 96, 66];
    const gloss = M.leaf === 'ovate' || M.leaf === 'trifoliate';
    const B = SKEL ? { add() { } } : new Batches();
    const kindOf = LK.leaf || LEAF_KIND[M.leaf] || 'ovate';
    // phenotype: each seed grows a little differently (leaf size and width, colour, posture, branch angle)
    const ty = (S.traits && S.traits.type) || '';
    const PH = {
      leaf: 0.88 + R(201, 1) * 0.26,
      wide: (/Indica/.test(ty) ? 1.18 : /Sativa/.test(ty) ? 0.78 : 1) * (0.9 + R(202, 1) * 0.2),
      tint: [0.95 + R(203, 1) * 0.08, 0.96 + R(204, 1) * 0.08, 0.92 + R(205, 1) * 0.12],
      perk: (R(206, 1) - 0.5) * 0.3, br: (R(207, 1) - 0.5) * 0.3, purple: M.leaf === 'palmate' && R(208, 1) < 0.3 ? 0.15 + R(209, 1) * 0.25 : 0,
    };
    const GP = p.ph; // phenotype rolled at planting (pheno.js)
    if (GP) {
      if (GP.leafW) PH.wide = (M.leaf === 'palmate' ? GP.leafW * (FM.lw || 1) : 1) * (0.94 + R(202, 1) * 0.12);
      if (GP.leafW && M.leaf !== 'palmate') PH.leaf *= Math.sqrt(GP.leafW);
      if (GP.tint) PH.tint = GP.tint;
      if (GP.colour) PH.purple = GP.colour === 'purple' || GP.colour === 'black' ? 0.25 + R(209, 1) * 0.2 : 0;
      if (FM.leafTone === 'redstem') PH.redstem = 0.55 + R(210, 1) * 0.25; else if (FM.leafTone === 'purple' || FM.leafTone === 'black') PH.purple = Math.max(PH.purple, 0.35);
      if (GP.colour === 'lime') PH.tint = [1.04, 1.08, 0.86];
      if (GP.lean === 's') PH.br += 0.12; if (GP.lean === 'i') PH.br -= 0.08;
      if (M.leaf === 'palmate') PH.leaf *= GP.lean === 's' ? 1.12 : GP.lean === 'i' ? 0.92 : 1;
      if (FM.leafSz) PH.leaf *= FM.leafSz;
    }
    const MU = new Set((GP && GP.mut) || []), young = p.stage === 'seedling' && p.stageH < 24 * 6; // mutations show once true leaves form
    if (!young) { if (MU.has('giant')) { PH.leaf *= 1.3; PH.tint = [PH.tint[0] * 0.9, PH.tint[1] * 0.92, PH.tint[2] * 0.9]; } if (MU.has('webbed')) PH.wide *= 1.9; }
    const PD0 = /^pepper/.test(S.id) && GP && GP.pod && !young ? GP.pod : null; // chilli genes: purple foliage, purple nodes
    if (PD0 && PD0.pf) stemCol = mix(stemCol, [46, 24, 50], 0.78); else if (PD0 && PD0.purple) stemCol = mix(stemCol, [112, 52, 102], 0.38);
    if (PH.purple && !M.tree) stemCol = mix(stemCol, [130, 60, 110], PH.purple);
    if (PH.redstem && !M.tree) stemCol = mix(stemCol, [160, 44, 56], PH.redstem);
    const CST = CN && !M.tree && !dead; // cannabis stems: fibrous, hairy, shaded from a woody base to a fresh green tip
    const stemMat = CST ? solid((INSP ? 'cstemI' : 'cstem') + stemCol.map(v => v | 0).join(','), () => new T.MeshStandardMaterial({ color: col3(INSP ? mix(stemCol, [84, 98, 66], 0.55) : stemCol), map: cannaStemTex().t, bumpMap: cannaStemTex().bt, bumpScale: INSP ? 0.1 : HI ? 0.9 : 1.4, roughness: 0.7, vertexColors: true }))
      : solid('stem' + stemCol.map(v => v | 0).join(','), () => new T.MeshStandardMaterial({ color: col3(stemCol), map: stemTex().t, bumpMap: stemTex().bt, bumpScale: HI ? 0.6 : 1.2, roughness: 0.62, vertexColors: true }));
    // some phenos blush red or purple up the stems and leaf stalks, strongest low down and at the nodes
    const blush = !CST ? 0 : PH.redstem ? 0.75 : PH.purple ? 0.6 : R(216, 1) < 0.3 ? 0.2 + R(217, 1) * 0.4 : 0.05 + R(217, 1) * 0.1;
    const blushC = PH.purple && !PH.redstem ? [1.3, 0.66, 1.18] : [1.38, 0.7, 0.84];
    const stemGrad = (tint, woody, i) => { // base and tip tints for one stretch of stem
      const v = 0.92 + R(218, i) * 0.14, hu = (R(219, i) - 0.5) * 0.08, bl = blush * (0.6 + R(220, i) * 0.8);
      const b0 = [tint[0] * v * (1 + hu), tint[1] * v, tint[2] * v * (1 - hu)].map((x, k) => x * (1 + (blushC[k] - 1) * Math.min(1, bl)) * [1 + woody * 0.1, 1 - woody * 0.06, 1 - woody * 0.22][k]);
      const t0 = [tint[0] * v * 0.98, tint[1] * v * 1.04, tint[2] * v * 0.96].map((x, k) => x * (1 + (blushC[k] - 1) * Math.min(1, bl * 0.35)));
      return b0.concat(t0); };
    let stemN = 0;
    const tints = (k, i) => { const v = 0.93 + R(k, i) * 0.12; let t = [v * PH.tint[0], v * (0.98 + R(k + 1, i) * 0.04) * PH.tint[1], v * PH.tint[2]];
      if (!young && MU.has('variegated') && R(k + 7, i) < 0.45) t = mix(t, [1.5, 1.45, 0.95], 0.35 + R(k + 8, i) * 0.4);
      if (!young && MU.has('albino') && R(k + 9, (i / 9) | 0) < 0.18) t = [1.9, 1.85, 1.5];
      return t; };

    let colOver = null, budW = null; // budW: the plant's own colourway on the bud leaf being drawn
    const leafFrost = M.flower === 'cola' && p.stage === 'flower' && p.sex !== 'm' ? clamp(p.stageH / (S.photo.flowerDays * 24) * 0.9, 0, 1) * ((FM.bud || {}).frost || 1) : 0;
    // leaf colour phenos: dark, lime, blue from the start; purple and black fan leaves colour up late in flower
    const flP = S.yield.part === 'flower' && p.stage === 'flower' ? clamp(p.stageH / (S.photo.flowerDays * 24), 0, 1.3) : 0;
    const leafTone = c => {
      const tn = FM.leafTone, K = FM.toneK || 1, late = clamp((flP - 0.45) * 2.2, 0, 1) * clamp(0.75 + CARE.cold * 0.5, 0, 1.2), m = (a, b, t) => mix(a, b, clamp(t * K, 0, 0.92));
      if (tn === 'dark') c = m(c, [22, 56, 40], 0.42); else if (tn === 'emerald') c = m(c, [34, 100, 38], 0.42); else if (tn === 'lime') c = m(c, [124, 172, 62], 0.45);
      else if (tn === 'yellow') c = m(c, [160, 168, 54], 0.42); else if (tn === 'blue') c = m(c, [34, 76, 88], 0.42); else if (tn === 'grey') c = m(c, [96, 116, 104], 0.45);
      else if (tn === 'purple') c = m(mix(c, [70, 60, 80], 0.15), [96, 36, 110], late * 0.7);
      else if (tn === 'black') c = m(m(c, [20, 30, 26], 0.5), [38, 14, 44], late * 0.75);
      else if (tn === 'red') c = m(c, [130, 36, 40], late * 0.65);
      return c.map(v => Math.round(v / 6) * 6);
    };
    /* What one leaf shows (leafpaint.js), from where it sits on the plant, what the plant is short of now, old scars, and its own luck: neighbours are never
       hit equally hard. Everything is rounded to a few steps, and leaves with nothing to show share one texture whatever their height. */
    const VAR = FAR > 2 ? 1 : LOWMEM || !INSP ? 2 : 3, DST = INSP ? 4 : 3, /* the room gets fewer paintings per plant than Inspect: each one costs time and a draw call */ tnF = FM.leafTone, tnMix = clamp(FM.toneK || 1, 0.6, 1.3);
    // how colour sits in the leaves (leafpaint.js styles): every plant draws its own four from the hat, with one clear favourite
    const PAT = (() => { const w = [1.2, 0.8, 1.1, 1, 0.6, 0.6, 1, 0.4], out = []; for (let n = 0; n < 4; n++) { let u = R(51, n) * w.reduce((a, b) => a + b, 0), i = 0; while (i < 7 && (u -= w[i]) > 0) i++; while (!w[i]) i = (i + 1) % 8; out.push(i); w[i] = 0; } return out; })(), CP = CN && !dead && window.PHENO && PHENO.colourPlan ? PHENO.colourPlan(p) : null, WAY = CP && window.LEAFPAINT ? LEAFPAINT.combo(CP.way, CP.sd, CP.parts) : null, ERL = WAY && LEAFPAINT.early(WAY), VT = FAR > 2 ? 2 : LOWMEM || !INSP ? 3 : 4, PSD = Math.floor(R(52, 1) * 4);
    const FINE = INSP && !COARSE_DEVICE; // phones make do with fewer steps of turning and of painted resin: every step is a painting of its own (two maps, several MB)
    const ERK = p.stage === 'flower' ? 1 : p.stage === 'stretch' ? 0.8 : 0.6; // coloured midribs deepen with age
    let dmg = 0; // how much of the last leaf asked for is dead, so blade() can let it curl
    const leafFx = (k, frac, top, c, pat, sc, tone) => {
      const v = Math.min((k === 'bleaf' ? Math.min(2, VAR) : VAR) - 1, Math.floor((leafKey != null ? 0.55 * R(47, strN(leafKey)) + 0.45 * R(49, leafN) : R(49, leafN)) * VAR)), luck = VAR > 1 ? [0.72, 1.18, 1][v] : 1, low = 1 - frac, up = clamp((frac - 0.55) * 3, 0, 1), s = sc ? sc.l / 3 : 0, was = n => sc && sc.k === n ? s : 0;
      const q = (x, m) => Math.min(1, Math.round(clamp(x * (m || 1), 0, 1) * DST) / DST), sy = n => sym[n] || 0;
      if (dead) { dmg = 1; return { key: 'dead' + v, dead: 1, v, hurt: 1 }; }
      const f = { v, y: q(Math.max(pat ? pat.y : 0, 0) + was('n') * 0.2, luck), l: q(Math.max(pat && top ? pat.l : 0, was('light') * 0.85), 1), mg: q(Math.max(sy('ca') * clamp(low * 1.6 - 0.2, 0, 1), was('mg') * 0.8), luck), ca: q(Math.max(sy('ca') * up, was('ca') * 0.9), luck),
        k: q(Math.max(sy('k') * clamp(low * 1.5 - 0.1, 0, 1), was('k') * 0.85), luck), p: q(Math.max(sy('p') * clamp(low * 1.8 - 0.4, 0, 1), was('p')), luck), pm: q(sy('pm'), luck), burn: q(Math.max(burn * (top ? 0.6 : 1), was('salt') * 0.8), luck), ht: q(Math.max(was('heat') * 0.7, M.leaf === 'rosette' ? (p.tipburn || 0) * (frac > 0.5 ? 1 : 0.3) : 0), luck) };
      dmg = Math.max(f.burn, f.k, f.ht, f.ca * 0.6, f.p * 0.6, f.y > 0.6 ? f.y - 0.3 : 0);
      if (tone) f.tone = tone;
      if (tone && !tone.soft) { const u = leafKey != null ? 0.86 * R(53, strN(leafKey)) + 0.14 * R(54, leafN) : R(54, leafN); f.v = Math.min(k === 'bleaf' ? 1 : VT - 1, u < 0.4 ? 0 : u < 0.64 ? 1 : u < 0.84 ? 2 : 3); f.ps = PSD; if (tone.l) f.v = Math.min(f.v, 1); /* leaves on the turn differ enough by themselves */ tone.st = (tone.W ? tone.W.st : PAT)[f.v]; if (tone.W) LEAFPAINT.thinOut(tone, f.v, tone.W); } // a whole leaf keeps one pattern
      else if (tone) tone.st = [0, 5, 1][v]; const hurt = f.hurt = f.y + f.l + f.mg + f.ca + f.k + f.p + f.pm + f.burn + f.ht; if (!tone && !hurt) return null;
      if (!hurt && COARSE_DEVICE && tone.soft) { f.v = v % 2; tone.st = [0, 5][f.v]; } // phones: a healthy leaf makes do with two paintings
      f.key = f.v + (f.ps ? 'p' + f.ps : '') + (tone ? 't' + tone.st : '') + '.' + [f.y, f.l, f.mg, f.ca, f.k, f.p, f.pm, f.burn, f.ht].map(x => Math.round(x * 12).toString(16)).join('') + (tone ? '|' + [tone.d, tone.g || []].map(c => c.map(x => Math.round(x / 14)).join('.')).join('/') + '/' + Math.round(tone.k * 5) + (tone.soft ? 's' + (tone.rk ? 'r' + tone.rk + WAY.id : '') : '') + (tone.w || '') : ''); if (tone) tone.k = Math.round(tone.k * 5) / 5;
      return f; };
    const strN = s => { let h = 0; s = String(s); for (let i = 0; i < s.length; i++) h = Math.imul(h, 31) + s.charCodeAt(i) | 0; return h & 65535; };
    const leafMat = (k, frac, top) => {
      const fb = Math.round(clamp(frac, 0, 1) * 4) / 4, r6 = c => c.map(v => Math.round(v / 6) * 6);
      const lc = !colOver && window.RENDER ? RENDER.leafColor(S, p, fb, top) : null, pat = lc && lc.pat; let c = colOver || (pat ? pat.c : lc) || M.leafColor, tone = null;
      if (!colOver && PD0 && PD0.pf && k !== 'cotyl') { const g0 = c; c = r6(mix(c, [38, 20, 44], 0.74)); tone = { d: c, m: [104, 66, 104], g: mix(g0, c, 0.25), k: 0.84 }; }
      if (!colOver && M.flower === 'cola') { // real fan leaves are a deep, matte green
        c = mix(c, [30, 50, 18], 0.68); c = mix(c, [54, 64, 46], 0.08);
        if (k !== 'cotyl') {
          const g0 = c, rise = clamp((flP - 0.45) * 2.2, 0, 1), late = (CP ? CP.leaf : 1) * rise * clamp(0.75 + CARE.cold * 0.5, 0, 1.2) , cp = GP && (GP.colour === 'purple' || GP.colour === 'black') ? 1 : 0; c = leafTone(c);
          const own = tnF === 'purple' || tnF === 'black' || tnF === 'red', mine = own && late > 0.1;
          // the oldest leaves turn first: from the plant's own shade through red and orange to gold, no two neighbours quite in step
          const lad = !CP ? 0 : Math.round(clamp((CP.fall * (own ? 1.25 : 1.05) - 0.2) * clamp((flP - 0.55) * 2.6, 0, 1) * (1.2 - 1.15 * fb + (R(56, leafKey != null ? strN(leafKey) : leafN) - 0.5) * 0.5), 0, 1) * (FINE ? 4 : 3)) / (FINE ? 4 : 3);
          if (own) c = r6(tnF === 'black' ? mix(g0, [20, 30, 26], 0.4) : g0);
          if (CP && window.LEAFPAINT && (mine || lad > 0.2)) { // the colour comes in as the plant ripens (late), as far as this plant shows it at all, over the leaf's own green
            const g1 = c, kk = mine ? Math.max(clamp(late * tnMix * 0.86, 0, 1), 0.55 * lad) : 0.3 + 0.35 * lad; tone = LEAFPAINT.wayTone(WAY, kk, lad, g1); tone.W = WAY; tone.l = lad; if (pat && !sym.n) pat.y = 0; // this is its fade
            c = r6(mix(tone.g, tone.d, tone.k * 0.6));
          } else {
            const cold = pat ? pat.cold : 0, tinge = Math.max(cold * 0.8, cp * late * (top || fb > 0.6 ? 0.36 : 0.2)); // cold nights, or purple buds nearby, flush the margins of a green leaf
            tone = tinge > 0.1 ? { d: [92, 46, 98], m: [148, 100, 140], g: g0, k: tinge } : { d: mix(c, [16, 34, 20], 0.3), m: c, g: mix(mix(c, g0, 0.35), [128, 156, 66], tnF === 'lime' || tnF === 'yellow' ? 0.4 : 0.44), k: 0.58, soft: 1 }; if (ERL && tone.soft && !young) Object.assign(tone, ERL, { rk: ERK, rw: WAY.rw, vw: WAY.vw, vf: Math.max(0.6, WAY.vf) }); // green leaves: fresher in the middle, deeper at the margins
          }
        }
      } else if (budW && k === 'bleaf') { tone = LEAFPAINT.wayTone(budW.W, budW.k, budW.l, c); tone.W = budW.W; c = r6(mix(tone.g, tone.d, tone.k * 0.6));
      } else if (!tone && window.LEAFPAINT && !dead) { tone = LEAFPAINT.toneOf(c, k === 'bleaf' ? 0.74 : 0.62, colOver ? null : pat && pat.g); if (!tone && pat && pat.cold > 0.15) tone = { d: [92, 52, 104], m: [146, 104, 140], g: c, k: pat.cold * 0.8 }; }
      const fr = k === 'bleaf' ? Math.round(clamp(leafFrost * 1.1, 0, 1.5) * 4) / 4 : !colOver && leafFrost > 0 && (top || frac > 0.55) ? (f => FINE ? Math.round(f * 4) / 4 : INSP ? Math.round(f / 0.75) * 0.75 : Math.round(f * 2) / 2)(Math.min(1.5, leafFrost * 1.5 * clamp((frac - 0.45) * 2.2, 0, 1))) : 0; // leaves up among the colas carry real resin
      const sc = k === 'cotyl' || !window.SIM || !SIM.scarAt ? null : SIM.scarAt(p, frac); // old damage that has not healed: only leaves that were there at the time
      const mutMark = CN && !young ? [...MU].sort().join(',') : '', fx = window.LEAFPAINT ? leafFx(k, fb, top, c, pat, sc, tone) : null;
      return leafTex(k, c, fb, (fr ? 'f' + fr + '|' : '') + (mutMark ? '|mut:' + mutMark : ''), fx, gloss, k === 'cotyl' ? null : CN ? LKC : LKT);
    };
    let leafRed = null; // tint of the leaf being drawn
    let leafN = 0, leafKey = null; // leafKey: the name of the fan leaf being drawn, so one leaf can be taken off by hand
    // Cannabis leaves wait here until everything they could touch stands; layLeaves then lays them down one by one, the lowest first
    const LY = CN && !SKEL && FAR < 2 ? new Layer(INSP) : null; let lyQ = [];
    const layLeaves = () => { if (!LY || !lyQ.length || DRY && DRY.length) return; // (textures still to paint: this round is thrown away)
      if (!LY.rods.length) for (const w of shoots) if (w.c && (w.r0 || 0) > 0.2) { const m = clamp(Math.round(w.c.getLength() / 4), 3, 16); let A = w.c.getPoint(0); for (let i = 1; i <= m; i++) { const Z = w.c.getPoint(i / m); LY.rod(A, Z, lerp(w.r0, w.r1 || w.r0 * 0.5, (i - 0.5) / m)); A = Z; } }
      lyQ.sort((a, b) => (a.bud - b.bud) || a.y - b.y); for (const f of lyQ) { f.k = LY.place(f.g, f.at, SHAPES[f.shape], f.bud); f.lies = LY.last; }
      if (INSP) for (const f of lyQ) if (f.bud < 2 && f.lies.bad) { f.lies.gone = true; f.k = LY.place(f.g, f.at, SHAPES[f.shape], f.bud); f.lies = LY.last; } // those still caught in something look again, now that every leaf has its place
      for (const f of lyQ) if (f.k) f.it.geo = layGeo(f.g, f.k); lyQ = []; };
    const fanLf = []; // Inspect: the fan leaflets, so the ones that come out of a cola can be frosted at the foot once the colas stand (flowerColas)
    // one blade
    const blade = (k, O, d, up, L, frac, top, fold, bend, ruffle, info, own, wide) => {
      if (L < 0.25) return;
      const vg = !young && ((MU.has('variegated') && R(67, leafN) < 0.42) || (MU.has('albino') && R(68, (leafN / 9) | 0) < 0.16)), prevC = colOver;
      if (vg) { const base = window.RENDER ? RENDER.leafColor(S, p, Math.round(clamp(frac, 0, 1) * 4) / 4, top) : M.leafColor; colOver = mix(base, MU.has('variegated') ? [232, 226, 160] : [240, 240, 220], MU.has('variegated') ? 0.45 + R(69, leafN % 3) * 0.2 : 0.8).map(v => Math.round(v / 6) * 6); }
      const t = leafMat(k, frac, top); colOver = prevC;
      const hot = heat * clamp((frac - 0.55) * 3, 0, 1), dry = own ? 0 : Math.round(dmg * 3) / 3 * (0.5 + 0.5 * Math.round(R(48, leafN) * 2) / 2); // dead margins shrink, so the leaf folds, curls down and crimps
      const fk = !young && MU.has('freak') && R(61, leafN) < 0.82, wm = !young && MU.has('webbed'), morph = fk ? 'freak' : wm ? 'webbed' : ''; let g = own || leafGeo(t.aspect * (fk ? 0.62 + R(62, leafN) * 0.9 : wm ? 1.12 : 1), clamp((fold || 0.22) + hot * 1.1 + dry * 0.35 + (fk ? (R(63, leafN) - 0.3) * 1.2 : 0) + (wm ? 0.12 : 0), -1.2, 1.6), clamp((bend || 0.2) + dry * 0.38 + (fk ? (R(64, leafN) - 0.5) * 0.9 : 0), -0.6, 1.4), (ruffle || 0) + dry * 0.35 + (fk ? 0.75 : wm ? 0.16 : 0), CN && k === 'lance', morph, k === 'tomatB' && !morph);
      if (!own && R(55, leafN) < 0.5) g = flipGeo(g); // every second leaf wears its painting mirrored
      const rxz = Math.hypot(O.x, O.z) + L * 0.5, ao = clamp(0.42 + 0.45 * rxz / Math.max(6, H * 0.4) + 0.3 * O.y / H, 0.42, 1.04);
      const ln = leafN, tn = tints(40, leafN++);
      STAT.n++; STAT.a += L * L * (t.aspect || 0.5);
      let tc = [tn[0] * ao, tn[1] * ao, tn[2] * ao]; if (leafRed) tc = tc.map((x, i) => x * leafRed[i]);
      if (CN && k !== 'cotyl') { // every cannabis leaflet its own shade: a slight warm or cool cast, and a tip lighter or darker than its base
        const hv = (R(41, ln) - 0.5) * 0.16, tip = 1 + (R(42, ln) - 0.5) * 0.28, ag = clamp(0.4 - frac, 0, 0.4) * (0.5 + R(43, ln)) * 0.25; // older, lower leaflets a touch yellower
        const b0 = [tc[0] * (1 + hv + ag), tc[1] * (1 + ag * 0.5), tc[2] * (1 - hv * 1.2 - ag)];
        tc = b0.concat([b0[0] * tip * (1 + hv * 0.5), b0[1] * tip, b0[2] * tip * (1 - hv * 0.4)]);
      }
      const at = basis(O, d, up, L * (own ? 1 : PH.leaf), M.leaf === 'palmate' ? (own ? Math.sqrt(PH.wide) : PH.wide * 0.86) : wide || 1);
      info = info || { frac, kind: top ? 'top' : 'fan' };
      const q = { g, at, L: L * PH.leaf, O, info, id: ln, k: null, shape: k, y: O.y, bud: k !== 'bleaf' ? 0 : L > 2.6 ? 1 : 2 }; if (INSP && CN && k === 'lance' && !morph && leafFrost > 0) { q.info = info = Object.assign({}, info); fanLf.push(q); }
      q.it = B.add(t.key, t.mat, t.depth, g, at, tc, info); if (LY && (k === 'lance' || INSP && k === 'bleaf')) lyQ.push(q); return q;
    };
    let tubeN = 0; const irrOf = () => { const k = tubeN++; return { a: 0.07 + R(410, k) * 0.07, s: SD + k * 13, ov: (CN ? 0.07 : 0.045) + R(411, k) * 0.05 }; };
    const stemTube = (curve, r0, r1, segs, sides, tint, woody, info) => { if (SKEL) return; const pts = curve.getPoints(Math.round(clamp(Math.max(segs || 10, curve.getLength() / (HI ? 0.6 : 1.2)), 4, HI ? Math.max(56, segs > 39 ? Math.min(150, curve.getLength() / 1.8) : 0) : 28)));
      if (!CST) return B.add('stem', stemMat, null, tube(pts, r0, r1, sides, 0, irrOf()), ID, tint || [1, 1, 1], info);
      B.add('stem', stemMat, null, tube(pts, r0, r1, sides, 9, irrOf()), ID, stemGrad(tint || [1, 1, 1], woody || 0, stemN++), info); };
    // gnarl: real stems and branches are never one smooth, even arc. Each run between nodes is nearly straight and the
    // stem changes direction a little at a node (a zig-zag), it bows and wanders a little on the way, and no two plants or
    // branches do it alike. The kinks are laid out by distance from the base, so a growing stem keeps the kinks it has
    // and adds new ones at the tip. Everything placed along a stem (nodes, leaves, branches, colas) uses the returned
    // curve, so it all stays on the stem. amt ~1 = a herb or cannabis branch; lower for thick, stiff main stems.
    const GN = 0.65 + R(400, 1) * 0.75; // this plant's own wobbliness
    const gnarl = (c, key, amt) => {
      c.arcLengthDivisions = 40; const L = c.getLength(); if (!(amt > 0) || L < 2) return c;
      amt *= GN; const ks = SD + key * 37 + 11, kh = (i, j) => hash(ks + j * 5, i);
      const sp0 = clamp(L / 14, 1.6, 6) * (0.85 + kh(0, 1) * 0.4); // spacing of kinks, roughly the internode length
      const ss = [0], ox = [0], oy = [0];
      for (let k = 1, s = 0; k < 40 && s < L; k++) { s += sp0 * (0.6 + kh(k, 2) * 0.8); ss.push(s); const m = amt * 0.15 * sp0 * (0.35 + kh(k, 3) * 1.1); ox.push((kh(k, 4) - 0.5) * 2 * m); oy.push((kh(k, 5) - 0.5) * 2 * m); }
      const bowA = amt * 0.04 * L * (0.35 + kh(0, 6)), bowP = kh(0, 7) * TAU, bowF = (0.7 + kh(0, 8) * 1.1) * Math.PI, bowR = kh(0, 9) * TAU;
      const us = new Set(); const nS = clamp(Math.round(L / 1.4), 6, HI ? 44 : 26);
      for (let i = 0; i <= nS; i++) us.add(i / nS);
      for (const s of ss) if (s > 0 && s < L) us.add(s / L);
      const U = [...us].sort((a, b) => a - b), base = U.map(u => c.getPoint(u)), pts = []; let prevN = null; // parametric samples: a cubic's speed is near enough even, and it is far cheaper than arc-length lookups
      for (let i = 0; i < U.length; i++) {
        const u = U[i], P = base[i], tan = base[Math.min(U.length - 1, i + 1)].clone().sub(base[Math.max(0, i - 1)]).normalize(), s = u * L;
        const ref = prevN || (Math.abs(tan.y) < 0.9 ? UP : V(1, 0, 0)); let nA = ref.clone().addScaledVector(tan, -ref.dot(tan)); if (nA.lengthSq() < 1e-8) nA = V(0, 0, 1); nA.normalize(); prevN = nA;
        const nB = new T.Vector3().crossVectors(tan, nA);
        let k = 1; while (k < ss.length - 1 && ss[k] < s) k++;
        const s0 = ss[k - 1], s1 = ss[k], f = s1 > s0 ? clamp((s - s0) / (s1 - s0), 0, 1) : 0;
        const env = clamp(s / Math.max(0.8, Math.min(3, L * 0.12)), 0, 1), e = env * env * (3 - 2 * env);
        const b = Math.sin(u * bowF + bowP) - Math.sin(bowP); // 0 at the base
        const dx = (lerp(ox[k - 1], ox[k], f) + bowA * b * Math.cos(bowR)) * e, dy = (lerp(oy[k - 1], oy[k], f) + bowA * b * Math.sin(bowR)) * e;
        pts.push(P.clone().addScaledVector(nA, dx).addScaledVector(nB, dy));
      }
      const out = new T.CatmullRomCurve3(pts, false, 'centripetal'); out.arcLengthDivisions = clamp(pts.length * 4, 48, 120); return out;
    };
    const rotAround = (v, axis, a) => v.clone().applyAxisAngle(axis.clone().normalize(), a);

    // compound / simple leaves at a point O heading d
    const leafAt = (O, d, size, idx, frac, top) => {
      if (SKEL) return;
      d = d.clone().normalize();
      const side = new T.Vector3().crossVectors(d, UP); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize();
      const up = new T.Vector3().crossVectors(side, d).normalize(); // perpendicular to d, mostly upward
      const lkS = leafKey ? { kind: 'stem', lk: leafKey } : undefined, info = { frac, kind: top ? 'top' : 'fan' }; if (leafKey) { info.lk = leafKey; leafN = keyN(leafKey) * 40; } // each leaf keeps its own shade whatever happens to its neighbours
      if (M.leaf === 'palmate') {
        let count = idx < 1 ? 1 : idx < 2 ? 3 : idx < 4 ? 5 : idx < 6 ? 7 : idx < 8 ? 9 : idx < 10 ? 11 : 13;
        count = Math.min(count, FM.leafMax || 9);
        if (!young && MU.has('mono')) count = 1; else if (!young && MU.has('webbed')) count = Math.min(count, 3); else if (!young && MU.has('freak') && R(65, idx * 31 + leafN) < 0.5) count = Math.max(1, count + Math.round((R(66, leafN) - 0.5) * 4)) | 1;
        const pet = size * (M.flower === 'cola' ? 0.4 : 0.55) * FM.pet, pd = rotAround(d, side, -0.12 - droop * 0.25);
        const Q = O.clone().addScaledVector(pd, pet);
        stemTube(bez(O, O.clone().addScaledVector(d, pet * 0.4), Q.clone().addScaledVector(pd, -pet * 0.3).addScaledVector(UP, pet * 0.05), Q), Math.max(0.06, size * 0.022), Math.max(0.04, size * 0.012), 5, 5, null, 0, lkS);
        const spread = count === 1 ? 0 : Math.min(2.9, 0.56 * (count - 1) * FM.spread * (count > 9 ? 0.82 : 1)) * (1 - heat * 0.4 * clamp((frac - 0.55) * 3, 0, 1));
        for (let i = 0; i < count; i++) {
          const off = count === 1 ? 0 : i / (count - 1) - 0.5;
          const L = size * (1 - Math.abs(off) * (count > 9 ? 1.25 : 1.15)) * (count === 1 ? 0.7 : 1) * (0.94 + R(240, leafN + i) * 0.12);
          let dir = rotAround(pd, up, off * spread);
          dir = rotAround(dir, new T.Vector3().crossVectors(dir, up), -(0.12 + droop * 0.35 + Math.abs(off) * 0.25));
          blade('lance', Q, dir, up, L, frac, top, 0.18, 0.28 + droop * 0.5 + Math.abs(off) * 0.15, 0, info);
        }
      } else if (M.leaf === 'pinnate') {
        // each leaf stalk arches and twists its own way: higher or flatter, kinked a little to one side, never the same S-curve twice
        const ln = leafN, arch = 0.04 + R(412, ln) * 0.24, sw = new T.Vector3().crossVectors(d, UP); if (sw.lengthSq() < 1e-4) sw.set(1, 0, 0); sw.normalize();
        const end = O.clone().addScaledVector(d, size).addScaledVector(UP, -size * (0.08 + R(413, ln) * 0.16 + droop * 0.35)).addScaledVector(sw, (R(414, ln) - 0.5) * 0.22 * size);
        const c = bez(O, O.clone().addScaledVector(d, size * (0.3 + R(415, ln) * 0.2)).addScaledVector(UP, size * arch).addScaledVector(sw, (R(416, ln) - 0.5) * 0.2 * size), end.clone().addScaledVector(d, -size * (0.15 + R(417, ln) * 0.2)).addScaledVector(sw, (R(418, ln) - 0.5) * 0.16 * size), end);
        stemTube(c, Math.max(0.06, size * 0.02), Math.max(0.03, size * 0.01), 6, 5, null, 0, lkS);
        const TX = GP && GP.fx && GP.fx.crop === 'tomato' ? GP.fx : null, seedy = idx < 3;
        if (TX) { // a real tomato leaf: big stalked leaflets that hang and curl, small ones on their stalks, tiny ones in the gaps between
          const po = TX.leaf === 'potato', ca = TX.leaf === 'carrot', wi = !po && !ca && TX.LFW < 0.76, k0 = po ? 'potat' : ca ? 'carro' : wi ? 'wisp' : 'tomat', kB = po || ca || wi ? k0 : 'tomatB', np = seedy ? 1 : po ? 2 : ca ? 4 : 3, cu = TX.CUR, wd = clamp(TX.LFW, 0.75, 1.25) * (TX.hab.startsWith('dwarf') ? 1.12 : 1), ruf = TX.hab.startsWith('dwarf') ? 0.75 : 0.28 + cu * 0.3, F1 = 0.2 + cu * 0.3;
          const lf = (kk, Q, dir, L, bd) => blade(kk, Q, dir, up, L, frac, top, F1, bd + (R(421, leafN) - 0.4) * 0.3, ruf, info, null, wd), full = FAR < 2;
          for (let i = 0; i <= np; i++) {
            const t = 0.3 + i / np * 0.68, P0 = c.getPoint(Math.min(1, t)), tan = c.getTangent(Math.min(1, t)), jr = () => 0.88 + R(420, leafN) * 0.26;
            if (i === np) { lf(k0, P0, rotAround(tan, side, -0.2 - cu * 0.4 - droop * 0.4), size * (po ? 0.46 : ca ? 0.32 : 0.4) * jr(), 0.4 + cu * 0.6 + droop * 0.3); continue; }
            const Lb = size * (po ? 0.36 : ca ? 0.26 : 0.35) * (i === 0 ? 0.86 : 1) * (seedy ? 0.8 : 1);
            for (const sd of [-1, 1]) {
              const L = Lb * jr(), ga = sd * (0.98 + (R(422, leafN) - 0.5) * 0.35), tj = Math.min(1, Math.max(0.24, t + (R(423, leafN + 3) - 0.5) * 0.06)), A = c.getPoint(tj); let dir = rotAround(tan, up, ga); dir = rotAround(dir, new T.Vector3().crossVectors(dir, up), -0.32 - cu * 0.55 - droop * 0.4);
              const pl = L * (po ? 0.12 : 0.24), Q = A.clone().addScaledVector(dir, pl); if (HI && L > 2) stemTube(bez(A, A.clone().addScaledVector(dir, pl * 0.4).addScaledVector(up, pl * 0.12), Q.clone().addScaledVector(dir, -pl * 0.2), Q), Math.max(0.035, size * 0.007), Math.max(0.03, size * 0.005), 3, 4, null, 0, lkS);
              lf(k0, Q, dir, L, 0.42 + cu * 0.7 + droop * 0.3);
              if (full && !po && !seedy && size > 9 && i < 2) for (const s2 of [-1, 1]) lf(kB, A.clone().addScaledVector(dir, pl * (0.55 + 0.3 * R(424, leafN))), rotAround(dir, up, s2 * 0.95), L * (0.2 + R(425, leafN) * 0.14), 0.3); // leaflets on the leaflet's own stalk
            }
            if (full && !seedy && !(po && i)) for (const [dt, z] of [[0.075, 0.24], [0.135, 0.15]]) for (const sd of [-1, 1]) { if (t + dt > 0.95) continue; lf(kB, c.getPoint(t + dt), rotAround(tan, up, sd * (1.15 + (R(426, leafN) - 0.5) * 0.5)), Lb * z * (0.7 + R(427, leafN) * 0.8), 0.25); }
          }
          return;
          }
        if (S.bloom) { // roses: two or three pairs of toothed leaflets and one at the end, the youngest leaves flushed red
          const np = LK.pairs || 2, bt = GP && GP.bloom && GP.bloom.t, rd = top && bt ? clamp(bt.lred, 0, 1) : 0; if (rd) leafRed = [1 + rd * 2.1, 1 - rd * 0.55, 1 + rd * 0.35];
          for (let i = 0; i <= np; i++) { const t = 0.42 + i / np * 0.58, P0 = c.getPoint(Math.min(1, t)), tan = c.getTangent(Math.min(1, t)), L = size * (i === np ? 0.5 : 0.36 + i * 0.05); if (i === np) { blade('serrB', P0, tan, up, L, frac, top, 0.25, 0.28 + droop * 0.4, 0.1, info); continue; }
            for (const sd of [-1, 1]) { let dir = rotAround(tan, up, sd * 1.12); dir = rotAround(dir, new T.Vector3().crossVectors(dir, up), -0.12 - droop * 0.35); blade('serrB', P0, dir, up, L, frac, top, 0.25, 0.24 + droop * 0.4, 0.1, info); } }
          leafRed = null; return;
        }
        const pairs = 3;
        for (let i = 0; i <= pairs; i++) {
          const t = 0.32 + i / pairs * 0.66, P0 = c.getPoint(Math.min(1, t)), tan = c.getTangent(Math.min(1, t));
          const L = size * (i === pairs ? 0.4 : 0.32 - i * 0.02);
          if (i === pairs) { blade('oval', P0, tan, up, L, frac, top, 0.2, 0.25 + droop * 0.3, 0.3, info); continue; }
          for (const sd of [-1, 1]) {
            let dir = rotAround(tan, up, sd * 1.0); dir = rotAround(dir, new T.Vector3().crossVectors(dir, up), -0.2 - droop * 0.3);
            blade('oval', P0, dir, up, L, frac, top, 0.2, 0.2 + droop * 0.3, 0.3, info);
          }
          // tiny interstitial leaflets
          if (i < pairs) for (const sd of [-1, 1]) blade('oval', c.getPoint(t + 0.08), rotAround(tan, up, sd * 1.2), up, L * 0.35, frac, top, 0.1, 0.1, 0, info);
        }
      } else if (M.leaf === 'trifoliate') {
        const SX = GP && GP.fx && GP.fx.crop === 'strawberry' ? GP.fx : null; if (SX) { // a long hairy stalk, then three leaflets on short stalks of their own, the side ones lopsided; one or five where the genes say so
          const ln = leafN, sw = side.clone().multiplyScalar((R(414, ln) - 0.5) * 0.3 * size), T3 = O.clone().addScaledVector(d, size * (0.62 + R(413, ln) * 0.2)).addScaledVector(UP, size * (0.5 + R(412, ln) * 0.24)).add(sw), kk = SX.LFW < 0.87 ? 'strawN' : SX.LFW > 1.12 || SX.leaf === 'one' ? 'strawW' : 'straw', cup = 0.3 + 0.35 * R(415, ln);
          stemTube(bez(O, O.clone().addScaledVector(UP, size * 0.42).addScaledVector(d, size * 0.08), T3.clone().addScaledVector(d, -size * 0.2).addScaledVector(UP, -size * 0.03), T3), Math.max(0.07, size * 0.018), Math.max(0.05, size * 0.012), 8, 6, PH.redstem ? null : [1.02, 0.98, 0.9], 0, lkS);
          const A = SX.leaf === 'one' ? [[0, 0.72, 0]] : SX.leaf === 'five' ? [[0, 0.5, 0.05], [-0.82, 0.46, 0.03], [0.82, 0.46, 0.03], [-1.75, 0.27, 0.02], [1.75, 0.27, 0.02]] : [[0, 0.56, 0.05], [-1.12, 0.51, 0.02], [1.12, 0.51, 0.02]];
          for (const [a, l, st] of A) { let dir = rotAround(d, up, a + (R(416, leafN) - 0.5) * 0.16); dir = rotAround(dir, new T.Vector3().crossVectors(dir, up), -0.12 - R(417, leafN) * 0.24 - droop * 0.45); const Q = T3.clone().addScaledVector(dir, size * st); if (st && HI && FAR < 2) stemTube(bez(T3, T3.clone().addScaledVector(dir, size * st * 0.4), Q.clone().addScaledVector(dir, -size * st * 0.3), Q), Math.max(0.05, size * 0.01), Math.max(0.045, size * 0.008), 3, 5, null, 0, lkS);
            blade(kk, Q, dir, up, size * l * (0.94 + R(418, leafN) * 0.12), frac, top, cup, 0.12 + 0.25 * R(419, leafN) + droop * 0.4, 0.28, info); }
          return; }
        const top3 = O.clone().addScaledVector(d, size * 0.7).addScaledVector(UP, size * 0.6);
        stemTube(bez(O, O.clone().addScaledVector(UP, size * 0.4), top3.clone().addScaledVector(d, -size * 0.2), top3), Math.max(0.06, size * 0.03), Math.max(0.04, size * 0.02), 6, 5, null, 0, lkS);
        for (const a of [-0.95, 0, 0.95]) {
          let dir = rotAround(d, up, a); dir = rotAround(dir, new T.Vector3().crossVectors(dir, up), -0.25 - droop * 0.4);
          blade('trif', top3, dir, up, size * (a === 0 ? 0.55 : 0.48), frac, top, 0.25, 0.15 + droop * 0.4, 0.2, info);
        }
      } else if (M.leaf === 'lobed') {
        const Q = O.clone().addScaledVector(d, size * 0.5);
        stemTube(bez(O, O.clone().addScaledVector(d, size * 0.2).addScaledVector(UP, size * 0.1), Q.clone().addScaledVector(d, -size * 0.1), Q), Math.max(0.06, size * 0.025), Math.max(0.04, size * 0.015), 5, 5, null, 0, lkS);
        blade('lobed', Q, rotAround(d, side, -0.2 - droop * 0.5), up, size * 1.1, frac, top, 0.15, 0.25 + droop * 0.4, 0.15, info);
      } else {
        const k = M.narrow ? 'linear' : LK.leaf || (M.leaf === 'ovate' ? 'ovate' : kindOf);
        if (M.narrow) size *= 0.8;
        const hang = LK.droop || 0, pet = size * (LK.pet != null ? LK.pet : 0.22), pd = rotAround(d, side, -hang * 0.5), Q = O.clone().addScaledVector(pd, pet);
        if (pet > 0.05) stemTube(bez(O, O.clone().addScaledVector(d, pet * 0.5), Q.clone().addScaledVector(pd, -pet * 0.2), Q), Math.max(0.05, size * 0.02), Math.max(0.03, size * 0.015), 3, 5, null, 0, lkS);
        const lf = LK.fold != null ? LK.fold : LK.leaf ? (k === 'broad' ? 0.26 : k === 'lanceo' ? 0.34 : 0.22) : k === 'ovate' ? (/basil/.test(S.id) ? 0.32 : 0.3) : 0.2;
        blade(k, Q, rotAround(pd, side, -0.15 - droop * 0.5 - hang * 0.6), up, size, frac, top, lf, 0.22 + droop * 0.5 + hang * 0.45, LK.ruffle != null ? LK.ruffle : S.id === 'basil_genovese' ? 0.3 : 0, info);
      }
    };

    const tips = [], nodeSites = [];
    /* ---------- hand training on every plant (v1.59) ----------
       hStem: one named stem of a tree, shrub, vine or clump of herbs with whatever the player did to it: taken off (null), cut short, tied down.
       What hangs on it is placed at u = where it sat before / f, and left out when that is above the cut.
       regrow: the shoots that take over below a cut; cb(stem, length, radius) draws each one. */
    const OFF = HD && HD.off.length ? new Set(HD.off) : null, hourP = ((window.GAME && GAME.get && GAME.get().hour) || p.ageH) + PJ.days * 24;
    function hStem(id, c, r0, r1, o) {
      const ct = HD && HD.cut[id], bd = HD && HD.bend[id], L0 = c.getLength();
      if (ct && ct.off) { if (!SKEL) { const Q = c.getPointAt(Math.min(1, Math.max(0.4, r0 * 1.5) / L0)); B.add('stem', stemMat, null, tube([c.getPoint(0), Q], r0 * 0.9, r0 * 0.8, 7), ID, [0.8, 0.7, 0.5]); } return null; }
      let L = L0; if (ct) { L = Math.min(ct.s, L0 * 0.97); r1 = lerp(r0, r1, Math.pow(L / L0, 0.8)); const pts = []; for (let i = 0; i <= 24; i++) pts.push(c.getPointAt(i / 24 * L / L0)); c = new T.CatmullRomCurve3(pts, false, 'centripetal'); c.arcLengthDivisions = 72; }
      const c0 = c; if (bd) c = handCurve(c, L, bd, hourP);
      const LL = ct ? ct.L : L0, m = o.marks || Math.round(clamp(LL / 5, 3, 12)), at = Array.from({ length: m }, (_, i) => LL * (o.m0 || 0.12) + LL * (0.94 - (o.m0 || 0.12)) * i / m);
      shoots.push({ id, c, L, L0: LL, n: m, r0, r1, main: !!o.main, depth: o.depth || 0, cut: !!ct, fixed: !!o.fixed, nb: !!o.nb, free: true, from: o.from, bd, at: at.filter(q => q < L * 0.985), c0 });
      if (!SKEL) {
        if (bd) bd.forEach(b => { if (!b.u) tieAt(c, Math.min(b.s, L * 0.98) / L, lerp(r0, r1, b.s / L)); if (b.cr) { const u = Math.min(0.95, Math.max(0.03, b.f * b.s / L + 0.06)), kr = lerp(r0, r1, u) * 1.5; B.add('stem', stemMat, null, HI ? hiSphere : lowSphere, new T.Matrix4().compose(c.getPointAt(u), new T.Quaternion().setFromUnitVectors(UP, c.getTangentAt(u)), V(kr, kr * 1.9, kr)), [0.92, 0.84, 0.66]); } });
        if (ct) { const e = c.getPoint(1), tt = c.getTangent(1), sb = e.clone().addScaledVector(tt, Math.max(0.2, r1 * 1.5)); B.add('stem', stemMat, null, tube([e, sb], Math.max(0.05, r1 * 0.9), Math.max(0.045, r1 * 0.75), 6), ID, [0.82, 0.72, 0.52]); const cp = new T.Matrix4().makeScale(r1 * 0.76, r1 * 0.25, r1 * 0.76); cp.setPosition(sb); B.add('stem', stemMat, null, lowSphere, cp, [0.7, 0.58, 0.4]); }
      }
      return { id, c, L, L0, f: L / L0, r0, r1, ct, bd };
    }
    function regrow(hs, o, cb) {
      const ct = hs.ct; if (!ct) return;
      const P = hs.c.getPoint(1), tt = hs.c.getTangent(1), kd = clamp((hourP - ct.h) / 24 / 9, 0, 1), grew = Math.max(0, H - ct.H), up = tt.clone().lerp(UP, 0.65).normalize(), hk = keyN(hs.id) % 991, az1 = (hk % 7) / 7 * TAU;
      for (let m = 0; m < ct.k; m++) {
        const az = az1 + (m + (R(330, hk + m) - 0.5) * 0.35) * TAU / ct.k, ev = ct.p ? 0.62 + R(331, hk + m) * 0.38 : 0.9 + R(331, hk + m) * 0.1, oo = V(Math.cos(az), 0, Math.sin(az)), kid = hs.id + 'abcd'[m], kc = HD.cut[kid];
        const len = (grew * (o.main ? 0.95 : 0.6) + Math.min(12, ct.H * 0.1) * kd * (2 - kd)) * ev * (ct.k > 2 ? 0.88 : 1), LL = Math.max(len, kc && !kc.off ? kc.L : 0);
        if (LL < 1.4) { leafKey = null; for (const g of [0, 1]) leafAt(P.clone(), oo.clone().multiplyScalar(0.7).addScaledVector(up, 0.6 + g * 0.5), leafSz * (0.24 - g * 0.06), 1, 1, true); tips.push({ c: bez(P, P.clone().addScaledVector(up, 0.3), P.clone().addScaledVector(up, 0.6), P.clone().addScaledVector(up, 1)), main: !!o.main, frac: 0.6 }); continue; }
        const out = Math.min(LL * 0.42, 3 + LL * 0.22 + hs.r1 * 3), E = P.clone().addScaledVector(oo, out).addScaledVector(up, LL * 0.9), th = clamp(LL / Math.max(6, H * 0.35), 0.25, 1), rk = Math.max(0.05, hs.r1 * (0.62 + 0.3 * th));
        const k0 = o.curve ? o.curve(P, az, LL, m) : gnarl(bez(P.clone().addScaledVector(tt, -hs.r1 * 0.5), P.clone().addScaledVector(oo, out * 0.62).addScaledVector(up, LL * 0.2), E.clone().addScaledVector(up, -LL * 0.42).addScaledVector(oo, -out * 0.05), E), 700 + keyN(kid) % 997, 0.9);
        const h2 = hStem(kid, k0, rk, Math.max(0.045, rk * 0.35), { main: o.main, depth: 1, from: [hs.id, hs.L], nb: o.nb }); if (!h2) continue;
        if (!h2.ct) tips.push({ c: h2.c, main: !!o.main, frac: clamp(P.y / H, 0, 1) });
        cb(h2, LL, rk); regrow(h2, o, cb);
      }
    }
    // a soft tie round the stem and a line down to the pot rim (a peg in the soil for a plant in the ground)
    function tieAt(c, u, r) {
      const Q = c.getPointAt(u), tm = solid('tie', () => new T.MeshStandardMaterial({ color: col3([60, 140, 70]), roughness: 0.6 }));
      const lp = new T.TorusGeometry(r + 0.16, 0.13, 6, 16), m = new T.Matrix4().compose(Q, new T.Quaternion().setFromUnitVectors(V(0, 0, 1), c.getTangentAt(u)), V(1, 1, 1)); B.add('post', tm, null, lp, m, [1, 1, 1]);
      const rad = p.ground ? Math.max(6, Math.hypot(Q.x, Q.z) * 0.9) : Math.max(8, (SIM.potH ? SIM.potH(p) : 25) * 0.62) * 1.02, a = Math.atan2(Q.z, Q.x), A = V(Math.cos(a) * rad, p.ground ? 0 : 1.5, Math.sin(a) * rad);
      const D = A.clone().sub(Q); if (D.length() > 1.2) B.add('post', tm, null, tube([Q.clone().addScaledVector(D.clone().normalize(), r), Q.clone().addScaledVector(D, 0.5).add(V(0, -Math.min(0.6, D.length() * 0.03), 0)), A], 0.09, 0.09, 5), ID, [1, 1, 1]);
      B.add('post', tm, null, lowSphere, new T.Matrix4().makeScale(0.42, 0.3, 0.42).setPosition(A), [1, 1, 1]);
    }

    const blooming = p.stage === 'flower' || p.stage === 'fruit' || p.stage === 'stretch' || p.stage === 'bolt';
    const tFlower = S.yield.part === 'flower' && p.stage === 'flower' ? p.stageH / (S.photo.flowerDays * 24) : 0;

    let bloomP = null; // an orchid's flower spikes, from BL3.plant
    if (GS === 'seed' || GS === 'germ' || GS === 'sprout') {
      seedling0();
    } else if (LK.habit === 'bloom' && BL3) {
      if (!SKEL) bloomP = BL3.plant(B, FAR ? FAR + 1 : INSP ? 0 : HI ? 1 : 2, { p, S, R, H, droop, OFF, tips, shoots, potR: Math.max(8, (window.SIM && SIM.potH ? SIM.potH(p) : 25) * 0.62), col: (frac, top) => { const q = window.RENDER ? RENDER.leafColor(S, p, Math.round(clamp(frac, 0, 1) * 4) / 4, top) : M.leafColor; return dead ? [126, 104, 60] : q; } });
    } else if (LK.habit === 'vine' || LK.habit === 'cane') {
      buildHabit();
    } else if (LK.habit === 'clump') {
      buildClump();
    } else if (M.phyllo === 'tray') {
      for (let i = 0; i < 150; i++) {
        const x = (R(1, i) - 0.5) * 26, z = (R(2, i) - 0.5) * 11, h = Math.max(0.8, H) * (0.5 + R(3, i) * 0.35), lean = (R(4, i) - 0.5) * 2.5;
        const top = V(x + lean, h, z + (R(5, i) - 0.5));
        B.add('stem', solid('micro', () => new T.MeshStandardMaterial({ color: col3([206, 214, 168]), roughness: 0.6, vertexColors: true })), null, tube([V(x, 0, z), V(x + lean * 0.3, h * 0.5, z), top], 0.13, 0.1, 5), ID, [1, 1, 1]);
        const cs = (1.2 + Math.min(1.2, p.biomass * 0.25)) * (S.id.includes('sunflower') || S.id.includes('pea') ? 1.5 : 1);
        for (const sd of [-1, 1]) blade('cotyl', top, V(sd, 0.35, (R(6, i) - 0.5) * 0.6), UP, cs, 1, true, 0.25, 0.05, 0, { frac: 1, kind: 'top' });
      }
    } else if (M.leaf === 'cactus' && /dragon/.test(S.id)) {
      // dragon fruit: three-winged, scalloped climbing stems tied to a post, arching over at the top
      const mat = solid('dragonstem', () => new T.MeshStandardMaterial({ color: col3([104, 148, 90]), roughness: 0.55, vertexColors: true }));
      const wood = solid('post', () => new T.MeshStandardMaterial({ color: col3([96, 74, 52]), roughness: 0.9, map: stemTex().t }));
      const postH = Math.max(24, H * 0.95);
      const pg = new T.CylinderGeometry(1.1, 1.3, postH + 4, 8); pg.translate(0, postH / 2 - 2, 0);
      B.add('post', wood, null, pg, ID, [1, 1, 1]);
      const r = clamp(2 + Math.pow(p.biomass, 0.3) * 0.4, 2.2, 3.6);
      const winged = (curve, rad) => {
        const len = curve.getLength(), segs = Math.round(clamp(len / 0.7, 8, 90)), A = 30;
        const fr = curve.computeFrenetFrames(segs, false), pos = [], idx = [];
        for (let i = 0; i <= segs; i++) {
          const t = i / segs, P = curve.getPointAt(t), N = fr.normals[i], Bn = fr.binormals[i];
          let tap = 1 - 0.2 * t; if (t > 0.94) tap *= Math.sqrt(Math.max(0.02, (1 - t) / 0.06));
          if (t < 0.03) tap *= 0.75 + t * 8;
          const scal = 0.8 + 0.2 * Math.abs(Math.sin(t * len / (rad * 1.7) * Math.PI));
          for (let j = 0; j < A; j++) {
            const a = j / A * TAU, w = Math.pow((1 + Math.cos(3 * a)) / 2, 3.2), rr = rad * tap * (0.3 + 0.7 * w * scal);
            pos.push(P.x + (N.x * Math.cos(a) + Bn.x * Math.sin(a)) * rr, P.y + (N.y * Math.cos(a) + Bn.y * Math.sin(a)) * rr, P.z + (N.z * Math.cos(a) + Bn.z * Math.sin(a)) * rr);
          }
        }
        for (let i = 0; i < segs; i++) for (let j = 0; j < A; j++) { const a0 = i * A + j, a1 = i * A + (j + 1) % A, b0 = a0 + A, b1 = a1 + A; idx.push(a0, b0, a1, a1, b0, b1); }
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
        B.add('cactus', mat, null, g, ID, [0.95 + R(3, len | 0) * 0.1, 1, 1]);
      };
      const topY = Math.min(H * 0.9, postH);
      const main = bez(V(2.4, 0, 0), V(2.6, topY * 0.35, 0.6), V(2.0, topY * 0.7, -0.4), V(2.2, topY, 0.3));
      winged(main, r); shoots.push({ id: 'T', c: main, L: main.getLength(), L0: main.getLength(), n: 1, r0: r, r1: r, main: true, depth: 0, fixed: true, nb: true, at: [], c0: main });
      const arms = Math.round(clamp(H / 16 + ((p.train || {}).topped || 0) * 2, 1, 9));
      for (let k = 0; k < arms; k++) {
        const az = k / Math.max(1, arms) * TAU + R(5, k), o = V(Math.cos(az), 0, Math.sin(az)), L = clamp(H * 0.45, 8, 50) * (0.8 + R(6, k) * 0.4);
        const S0 = main.getPoint(0.86 + k * 0.03), E = S0.clone().addScaledVector(o, L * 0.75).addScaledVector(UP, -L * 0.45);
        E.y = Math.max(E.y, topY * 0.35);
        const c = bez(S0, S0.clone().addScaledVector(UP, L * 0.35).addScaledVector(o, L * 0.15), E.clone().addScaledVector(UP, L * 0.55).addScaledVector(o, -L * 0.1), E);
        if (!hStem('A' + k, c, r * 0.5, r * 0.4, { from: ['T', main.getLength() * 0.86], nb: true, depth: 1 })) continue;
        winged(c, r * 0.85);
        tips.push({ c: bez(S0, S0.clone().addScaledVector(UP, L * 0.35).addScaledVector(o, L * 0.15), S0.clone().addScaledVector(o, L * 0.4).addScaledVector(UP, L * 0.35), S0.clone().addScaledVector(o, L * 0.55).addScaledVector(UP, L * 0.2)), main: false, frac: 0.9 });
      }
      if (!arms) tips.push({ c: main, main: true, frac: 0 });
    } else if (M.leaf === 'cactus') {
      const segs = Math.max(1, Math.min(4, Math.round(H / 14)));
      const mat = solid('cactus' + M.leafColor.join(), () => new T.MeshStandardMaterial({ color: col3(M.leafColor), roughness: 0.55, vertexColors: true }));
      for (let k = 0; k < segs; k++) {
        const ang = k === 0 ? 0 : (R(1, k) - 0.5) * 1.6, r = Math.max(1.2, H * 0.14) * (k ? 0.75 : 1), x0 = k ? (R(2, k) - 0.5) * r * 2 : 0;
        const pts = []; for (let i = 0; i <= 10; i++) pts.push(new T.Vector2(r * Math.pow(Math.sin(Math.min(1, i / 10 + 0.05) * Math.PI * 0.5 + 0.0001), 0.3) * (1 - Math.pow(i / 10, 6) * 0.6), i / 10 * H * (k ? 0.55 : 1)));
        const g = new T.LatheGeometry(pts, 24), P = g.attributes.position;
        for (let i = 0; i < P.count; i++) { const a = Math.atan2(P.getZ(i), P.getX(i)), f = 1 + 0.09 * Math.cos(a * 9); P.setX(i, P.getX(i) * f); P.setZ(i, P.getZ(i) * f); }
        g.computeVertexNormals();
        const m = new T.Matrix4().makeRotationZ(ang); m.setPosition(x0, k ? H * 0.3 : 0, 0);
        B.add('cactus', mat, null, g, m, [1, 1, 1]);
      }
    } else if (M.phyllo === 'rosette' && M.leaf === 'rosette') {
      // lettuce-type head: broad soft leaves on a short core. Outer leaves lie open and curl back at the tip,
      // inner leaves stand up, cup hard and fold over the heart.
      const LF = FM.leafy || { frill: 0.4, tight: 1, red: 1 };
      const n = Math.min(40, 6 + nodes * 1.25), headR = Math.min(26, 4 + Math.pow(p.yieldMass, 0.45) * 4.6) * (1.12 - LF.tight * 0.12);
      const bolt = p.stage === 'bolt';
      if (bolt) stemTube(bez(V(0, 0, 0), V(0, H * 0.3, 0), V(0, H * 0.7, 0), V(0, H * 0.95, 0)), 0.9, 0.4, 10, 8);
      for (let i = 0; i < n; i++) {
        if (OFF && OFF.has('R.' + i)) continue;
        const frac = i / n, az = i * 2.39996 + R(3, i) * 0.3, el = lerp(0.1, 1.38 * clamp(LF.tight, 0.6, 1.2) / 1.0, Math.pow(frac, 1.35 / LF.tight)) - droop * 0.35;
        const size = headR * (1.22 - frac * 0.55) * (0.88 + R(2, i) * 0.24);
        const y = bolt ? H * frac * 0.85 : 0.4 + frac * headR * 0.1;
        const ce = Math.cos(el), se = Math.sin(el);
        const d = V(Math.cos(az) * ce, se, Math.sin(az) * ce);
        const face = V(-Math.cos(az) * se, ce, -Math.sin(az) * se); // the leaf's upper surface faces the heart
        const O = V(Math.cos(az) * 0.5 * (1 - frac), y, Math.sin(az) * 0.5 * (1 - frac));
        const inner = clamp((frac - 0.45) / 0.55, 0, 1);
        blade('rosette', O, d, face, size, frac, frac > 0.75, (0.3 + inner * 0.9) * clamp(LF.tight, 0.5, 1.3), lerp(0.22, -0.55 * LF.tight, inner) + droop * 0.5, (0.55 - inner * 0.3) * (0.5 + LF.frill * 1.6), { frac, kind: frac > 0.75 ? 'top' : 'fan', lk: 'R.' + i });
      }
    } else if (M.phyllo === 'rosette') {
      if (M.leaf === 'trifoliate') {
        const n = Math.min(18, 2 + nodes * 1.4);
        for (let i = 0; i < n; i++) {
          const frac = i / n, az = i * 2.39996 + (R(3, i) - 0.5) * 0.6, d = V(Math.cos(az), 0.05 + frac * 0.85 + (R(4, i) - 0.5) * 0.35, Math.sin(az)).normalize(); // old leaves lie low, young ones stand up in the middle
          const sz = (8 + p.height * 0.5) * (0.62 + R(2, i) * 0.55) * sizeK;
          if (OFF && OFF.has('R.' + i)) continue;
          leafKey = 'R.' + i; leafAt(V(0, 1, 0), d, sz, 6, frac, true); leafKey = null;
          tips.push({ c: bez(V(0, 1, 0), V(0, 3, 0), V(d.x * sz * 0.6, sz * 0.5, d.z * sz * 0.6), V(d.x * sz, sz * 0.4, d.z * sz)), main: false, frac });
        }
        // runners: thin red stolons arch out over the rim, each with a baby plant at a node; cutting them clears them for a while
        const hr = (window.GAME && GAME.get && GAME.get().hour) || p.ageH, since = (hr - ((p.train || {}).runnerH || -9999)) / 24, grownD = Math.min(p.ageH / 24 - 25, since);
        const rnK = GP && GP.fx && GP.fx.run != null ? GP.fx.run : /alpine|vesca/.test(S.id) ? 0 : 0.7, nr = rnK ? Math.min(Math.round(1 + rnK * 5), Math.floor(grownD / (9 - rnK * 5))) : 0;
        const runM = solid('runner', () => new T.MeshStandardMaterial({ color: col3([150, 70, 60]), roughness: 0.5, vertexColors: true }));
        for (let k = 0; k < nr; k++) {
          const az = R(130, k) * TAU, o = V(Math.cos(az), 0, Math.sin(az)), L = 14 + Math.min(16, (grownD - k * 6) * 1.2) + R(131, k) * 6;
          const E = o.clone().multiplyScalar(L).add(V(0, -2, 0)), c = bez(V(o.x, 1.5, o.z), o.clone().multiplyScalar(L * 0.3).add(V(0, 7, 0)), o.clone().multiplyScalar(L * 0.75).add(V(0, 5, 0)), E);
          B.add('runner', runM, null, tube(c.getPoints(14), 0.16, 0.12, 5), ID, [1, 1, 1]);
          const bs = Math.min(1, (grownD - k * 6) / 14) * 5 * sizeK + 1.2;
          for (let q = 0; q < 3; q++) { const a2 = az + q * 2.1; leafAt(E.clone().add(V(0, 0.3, 0)), V(Math.cos(a2), 0.2, Math.sin(a2)), bs, 6, 0.9, true); }
        }
      } else {
        const n = Math.min(22, 3 + nodes * 1.3), paddle = M.leaf === 'paddle';
        const palmTrunk = paddle || /papaya/.test(S.id), crownY = palmTrunk ? H * (paddle ? 0.62 : 0.7) : 0;
        const Trr = p.train || {}, hr = (window.GAME && GAME.get && GAME.get().hour) || p.ageH;
        const trR = Math.max(1.5, Math.pow(p.biomass, 0.33) * (paddle ? 0.8 : 0.62), palmTrunk ? H * (paddle ? 0.055 : 0.05) : 0);
        const crowns = /papaya/.test(S.id) && Trr.topped ? Math.min(3, 1 + Trr.topped) : 1, cro = [];
        if (palmTrunk && crowns > 1) { // topped papaya: the trunk is cut and two or three new trunks grow from below the cut
          const cy0 = crownY * 0.55; stemTube(bez(V(0, 0, 0), V(0, cy0 * 0.4, 0), V(0, cy0 * 0.8, 0), V(0, cy0, 0)), trR, trR * 0.85, 10, 10);
          const cp = new T.Matrix4().makeScale(trR * 0.8, trR * 0.25, trR * 0.8); cp.setPosition(0, cy0 + 0.3, 0); B.add('stem', stemMat, null, lowSphere, cp, [0.7, 0.6, 0.45]);
          for (let k = 0; k < crowns; k++) { const az = R(132, k) * 0.6 + k * TAU / crowns, o = V(Math.cos(az), 0, Math.sin(az)), E = o.clone().multiplyScalar(H * 0.16).add(V(0, crownY * 1.05, 0)); stemTube(bez(V(o.x * trR * 0.6, cy0 - 1, o.z * trR * 0.6), o.clone().multiplyScalar(trR * 2.5).add(V(0, cy0 + 3, 0)), E.clone().add(V(0, -crownY * 0.2, 0)), E), trR * 0.55, trR * 0.45, 10, 9); cro.push(E); }
        } else { if (palmTrunk) stemTube(bez(V(0, 0, 0), V(0, crownY * 0.4, 0), V(0, crownY * 0.8, 0), V(0, crownY, 0)), trR, trR * (paddle ? 0.62 : 0.45), 10, 12); cro.push(V(0, crownY, 0)); }
        if (paddle && p.ageH > 24 * 100) { // banana pups (suckers) come up around the mother: sword suckers with narrow leaves
          const since = (hr - (Trr.suckerH || -9999)) / 24, np = Math.min(3, Math.floor(Math.min(p.ageH / 24 - 100, since) / 25));
          for (let k = 0; k < np; k++) { const az = R(133, k) * TAU, o = V(Math.cos(az), 0, Math.sin(az)), base = o.clone().multiplyScalar(trR * 2.2 + 3), ph2 = 6 + Math.min(30, since - k * 25) * 0.6;
            stemTube(bez(base, base.clone().add(V(0, ph2 * 0.4, 0)), base.clone().add(V(0, ph2 * 0.8, 0)), base.clone().add(V(0, ph2, 0))), 0.9, 0.6, 8, 8);
            for (let q = 0; q < 4; q++) { const a2 = az + q * 2.39996, el = 1.25 - q * 0.12; blade('strap', base.clone().add(V(0, ph2, 0)), V(Math.cos(a2) * Math.cos(el), Math.sin(el), Math.sin(a2) * Math.cos(el)), UP, ph2 * 0.9, 0.5, true, 0.45, 0.15, 0, { frac: 0.6, kind: 'top' }); } }
        }
        for (const C0 of cro) for (let i = 0; i < n; i++) {
          const lk = 'R.' + i + (cro.length > 1 ? '.' + cro.indexOf(C0) : ''); if (OFF && OFF.has(lk)) continue;
          if (M.leaf !== 'strap' && DEFOLS.some(D => i / n < D.f * 0.4)) continue; // old outer leaves cut off stay gone; new ones come from the centre
          const frac = i / n, az = i * 2.39996;
          const el = M.leaf === 'strap' ? lerp(0.5, 1.35, frac) : paddle ? lerp(0.55, 1.42, frac) : palmTrunk ? lerp(-0.25, 0.95, frac) : lerp(0.15, 1.0, frac); // papaya: old leaves hang, young ones stand up
          const d = V(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
          let sz = leafSz * (0.6 + Math.min(1, p.biomass / 20) * 0.6) * (0.75 + R(2, i) * 0.4) * (paddle ? 2.2 : 1.1);
          if (palmTrunk) sz = Math.min(sz, H * (paddle ? 0.5 : 0.3) * (0.8 + R(3, i) * 0.3)); // crown in proportion to the trunk
          const k = kindOf === 'cotyl' ? 'ovate' : kindOf;
          if (M.leaf === 'ovate' || M.leaf === 'pinnate' || M.leaf === 'lobed') { leafKey = lk; leafAt(C0, d, sz * (crowns > 1 ? 0.75 : 1), 6, frac, frac > 0.7); leafKey = null; }
          else blade(k, C0, d, UP, sz, frac, frac > 0.7, M.leaf === 'strap' ? 0.6 : 0.2, M.leaf === 'strap' ? 0.4 + droop * 0.4 : 0.35 + droop * 0.4, 0, { frac, kind: frac > 0.7 ? 'top' : 'fan', lk });
        }
        tips.push({ c: bez(V(0, crownY, 0), V(0, crownY + 2, 0), V(3, crownY + 4, 0), V(4, crownY + 6, 0)), main: true, frac: 0 });
      }
    } else {
      buildStemmed();
    }

    function buildTree() {
      // A young fruit tree: a woody trunk and leader, a few scaffold limbs at wide angles, side shoots off
      // each limb, and the foliage packed along the outer two thirds of every shoot, densest at the tips.
      const trunkR = Math.max(0.5, Math.pow(p.biomass, 0.33) * 0.3), clear = H * 0.3;
      const wob = (k) => (R(70, k) - 0.5) * H * 0.04;
      const trunk = gnarl(bez(V(0, 0, 0), V(wob(1), clear * 0.6, wob(2)), V(wob(3), H * 0.6, wob(4)), V(wob(5) * 0.5, H * 0.9, wob(6) * 0.5)), 1, 0.7);
      stemTube(trunk, trunkR, trunkR * 0.16, 16, 12, [1, 0.93, 0.84]);
      const flare = new T.Matrix4().makeScale(trunkR * 1.5, trunkR * 0.9, trunkR * 1.5); B.add('stem', stemMat, null, lowSphere, flare, [0.9, 0.85, 0.78]);
      const nScaf = Math.round(clamp(3 + Math.pow(p.biomass, 0.25) * 0.6, 3, 6)), az0 = R(1, 1) * TAU;
      const twigs = [];
      for (let s = 0; s < nScaf; s++) {
        const u = 0.34 + s / nScaf * 0.42 + (R(71, s) - 0.5) * 0.05, P = trunk.getPoint(u), fy = P.y / H;
        const az = az0 + s * 2.39996, o = V(Math.cos(az), 0, Math.sin(az));
        const L = H * (0.5 - fy * 0.3) * (0.85 + R(72, s) * 0.3) * (M.branchiness || 1);
        const ang = 0.8 + R(73, s) * 0.25 - fy * 0.25 + droop * 0.15;
        const E = P.clone().addScaledVector(o, Math.sin(ang) * L).addScaledVector(UP, Math.cos(ang) * L);
        const c = gnarl(bez(P, P.clone().addScaledVector(o, L * 0.3).addScaledVector(UP, L * 0.18), E.clone().addScaledVector(o, -L * 0.12).addScaledVector(UP, -L * 0.04), E), 20 + s, 1.25);
        const rS = trunkR * lerp(0.55, 0.32, fy);
        stemTube(c, rS, Math.max(0.06, rS * 0.18), 10, 8);
        twigs.push({ c, fy, j: s * 11 });
        for (let k = 0; k < 3; k++) {
          const t = 0.3 + k * 0.22, Q = c.getPoint(t), tan = c.getTangent(t), sd = k % 2 ? 1 : -1;
          const d2 = rotAround(tan, UP, sd * (0.8 + R(74, s * 5 + k) * 0.4)).addScaledVector(UP, 0.35).normalize();
          const L2 = L * 0.42 * (1 - t * 0.35);
          const c2 = gnarl(bez(Q, Q.clone().addScaledVector(d2, L2 * 0.35), Q.clone().addScaledVector(d2, L2 * 0.75).addScaledVector(UP, L2 * 0.12), Q.clone().addScaledVector(d2, L2).addScaledVector(UP, L2 * 0.22)), 60 + s * 5 + k, 1.35);
          stemTube(c2, Math.max(0.06, rS * 0.42), 0.05, 6, 6);
          twigs.push({ c: c2, fy: Q.y / H, j: s * 11 + k + 1 });
        }
      }
      const lt = trunk.getPoint(0.62), lead = bez(lt, trunk.getPoint(0.74), trunk.getPoint(0.86), trunk.getPoint(1));
      twigs.push({ c: lead, fy: 0.9, j: 99 });
      for (const tw of twigs) {
        const len = tw.c.getLength(), nL = Math.round(clamp(len / (leafSz * 0.32), 3, 16));
        for (let q = 0; q < nL; q++) {
          const t = 0.32 + 0.68 * q / nL, P = tw.c.getPoint(t), tan = tw.c.getTangent(t);
          let out = new T.Vector3().crossVectors(tan, UP); if (out.lengthSq() < 1e-4) out.set(1, 0, 0); out.normalize();
          out = rotAround(out, tan, q * 2.39996 + tw.j);
          if (out.y < -0.5) out.y = -0.5;
          const d = out.multiplyScalar(0.85).addScaledVector(tan, 0.45).addScaledVector(UP, 0.2).normalize();
          leafAt(P, d, leafSz * (0.8 + R(75, tw.j * 31 + q) * 0.35) * (0.8 + t * 0.3), 6, P.y / H, P.y / H > 0.8);
        }
        const tip = tw.c.getPoint(1), tt = tw.c.getTangent(1);
        for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + tw.j; leafAt(tip, tt.clone().multiplyScalar(0.8).add(V(Math.cos(a) * 0.6, 0.3, Math.sin(a) * 0.6)), leafSz * 0.55, 2, 1, true); }
        tips.push({ c: tw.c, main: false, frac: tw.fy });
      }
      tips.push({ c: trunk, main: true, frac: 0, trunk: true });
    }

    // ---------- from seed: the seed on the soil, the root and shoot breaking out, then seed leaves opening ----------
    function seedling0() {
      const sd = LK.seed || { k: 'tear', cm: 0.35, col: [150, 120, 80] }, sy = 0.3, sph = HI ? hiSphere : lowSphere;
      const seedMat = solid('seed' + sd.col.join(), () => new T.MeshStandardMaterial({ color: col3(sd.col), roughness: sd.gl ? 0.32 : 0.62, vertexColors: true }));
      const pale = solid('hypo', () => new T.MeshStandardMaterial({ color: col3([226, 222, 190]), roughness: 0.5, vertexColors: true }));
      const rootM = solid('radicle', () => new T.MeshStandardMaterial({ color: col3([240, 236, 222]), roughness: 0.45, vertexColors: true }));
      const g = p.germ == null ? 1 : p.germ, gk = clamp((g - 0.55) / 0.45, 0, 1), a = GS === 'sprout' ? clamp(p.ageH / 72, 0, 1) : 0;
      const up = GS === 'sprout', cm = sd.cm;
      const ell = (x, y, z, sx, sy2, sz, rx, rz, mat, tint) => { const m = new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx || 0, R(90, 1) * TAU, rz || 0)), V(sx, sy2, sz)); B.add(mat === pale ? 'hypo' : mat === rootM ? 'radicle' : 'seed' + sd.col.join(), mat, null, sph, m, tint || [1, 1, 1]); };
      const sw = 1 + Math.min(g, 0.55) * 0.25; // seeds swell as they drink
      const piece = (x, z) => { // what you sowed, sitting in the soil
        const c = cm * sw, k = sd.k;
        if (k === 'flat') ell(x, sy + c * 0.05, z, c * 0.5, c * 0.12, c * (sd.long ? 0.28 : 0.42), 0.1, 0.15, seedMat, [0.95 + R(91, 1) * 0.1, 1, 1]);
        else if (k === 'round') ell(x, sy + c * 0.2, z, c * 0.5, c * 0.48, c * 0.5, 0, 0, seedMat);
        else if (k === 'kidney' || k === 'bean') ell(x, sy + c * 0.12, z, c * 0.5, c * 0.3, c * 0.36, 0.1, 0.2, seedMat);
        else if (k === 'big') ell(x, sy + c * 0.12, z, c * 0.5, c * (sd.round ? 0.46 : 0.36), c * (sd.round ? 0.48 : 0.36), 0.15, 0.2, seedMat);
        else if (k === 'husk') ell(x, sy + c * 0.04, z, c * 0.5, c * 0.14, c * 0.3, 0.05, 0.05, seedMat);
        else if (k === 'wing') { ell(x, sy + 0.2, z, c * 0.18, c * 0.16, c * 0.18, 0, 0, seedMat); for (let w = 0; w < 3; w++) { const az = w / 3 * TAU; ell(x + Math.cos(az) * c * 0.3, sy + 0.12, z + Math.sin(az) * c * 0.3, c * 0.28, 0.03, c * 0.16, 0, 0, seedMat, [1.3, 1.25, 1.1]); } }
        else if (k === 'clove') ell(x, sy - c * 0.2, z, c * 0.24, c * 0.5, c * 0.2, 0.08, 0.12, seedMat);
        else if (k === 'bulb' || k === 'corm') { ell(x, sy - c * 0.15, z, c * 0.5, c * 0.4, c * 0.5, 0, 0, seedMat); ell(x, sy + c * 0.2, z, c * 0.14, c * 0.22, c * 0.14, 0, 0, seedMat, [0.85, 0.8, 0.75]); }
        else if (k === 'tuber') { ell(x, sy - c * 0.22, z, c * 0.5, c * 0.32, c * 0.36, 0.1, 0.1, seedMat); }
        else if (k === 'rhizome') for (let e = 0; e < 4; e++) ell(x + (e - 1.5) * c * 0.22, sy - c * 0.06, z + (R(94, e) - 0.5) * c * 0.3, c * 0.2, c * 0.13, c * 0.15, 0, (R(95, e) - 0.5), seedMat); // rhizome pieces lie just under the surface
        else if (k === 'cutting') { const cg = tube([V(x, -1, z), V(x, cm * 0.5, z), V(x + 0.2, cm, z)], sd.cactus ? 1.3 : 0.35, sd.cactus ? 1.2 : 0.3, sd.cactus ? 3 : 7); B.add('seed' + sd.col.join(), seedMat, null, cg, ID, [1, 1, 1]); }
        else if (k === 'crown' && !(p.seedType === 'bred' || window.STRAWB && /^strawberry/.test(S.id) && !STRAWB.preset(S).clone)) { const n = 7 + Math.round(a * 4); for (let i = 0; i < n; i++) { const az = i * 2.39996, el = lerp(0.35, 1.2, i / n); blade(M.leaf === 'trifoliate' ? 'trif' : 'strap', V(x, sy, z), V(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)), UP, cm * (0.5 + 0.5 * (1 - i / n)), 0.5, true, 0.5, 0.3, 0, { frac: 0.5, kind: 'top' }); } }
        else ell(x, sy + c * 0.15, z, c * 0.36, c * 0.3, c * 0.5, 0.25, 0.1, seedMat, sd.mot ? [0.9 + R(96, 1) * 0.2, 0.95, 0.9] : [1, 1, 1]); // teardrop
      };
      const tray = M.phyllo === 'tray';
      const spots = tray ? 150 : 1;
      for (let i = 0; i < spots; i++) {
        const x = tray ? (R(1, i) - 0.5) * 26 : 0, z = tray ? (R(2, i) - 0.5) * 11 : 0;
        const keep = !up || LK.hypo || LK.shoot || a < 0.3;
        if (keep && (!tray || !up)) piece(x, z);
        if (!up && gk <= 0) continue;
        // the root breaks out first and turns down into the soil
        if (!LK.shoot && gk > 0 && !up) B.add('radicle', rootM, null, tube([V(x, sy + cm * 0.1, z), V(x + cm * 0.4, sy, z + 0.1), V(x + cm * 0.5, sy - 0.4 - gk, z)], Math.max(0.05, cm * 0.07), 0.03, 5), ID, [1, 1, 1]);
        const big = clamp(cm * 2.4, 0.6, 3.2) * (LK.big ? 1 + 0.4 * LK.big : 1);
        if (LK.shoot || LK.mono) { // a green spear or shoot straight up from the clove, tuber or cutting
          const hh = up ? 1.5 + a * 6 : gk * 1.2, base = V(x, sy + (sd.k === 'cutting' ? cm * 0.9 : cm * 0.3), z);
          if (hh > 0.05) {
            if (LK.mono) blade('strap', base, V(0.08, 1, 0.04), V(0, 0, 1), hh * 1.4, 0.4, true, 0.55, 0.06, 0, { frac: 1, kind: 'top' });
            else { const top = base.clone().add(V(0.2, hh, 0)); stemTube(bez(base, base.clone().add(V(0, hh * 0.4, 0)), top.clone().add(V(-0.2, -hh * 0.3, 0)), top), 0.18, 0.12, 6, 6, [0.8, 0.7, 0.8]); if (up) for (let k = 0; k < 2; k++) blade(kindOf === 'cotyl' ? 'ovate' : kindOf, top, V(k ? 0.7 : -0.7, 0.7, 0.1), UP, 0.8 + a * 1.6, 0.9, true, 0.35, 0.1, 0, { frac: 1, kind: 'top' }); }
          }
          continue;
        }
        if (LK.hypo) { // big seeds stay put; the shoot comes up through the soil with folded young leaves
          const hh = up ? 1.2 + a * 7 : gk * 1.2, base = V(x + cm * 0.2, sy + cm * 0.2, z);
          if (hh > 0.05) {
            const top = base.clone().add(V(0, hh, 0));
            stemTube(bez(base, base.clone().add(V(0.2, hh * 0.4, 0)), top.clone().add(V(up ? 0 : 0.6, up ? -hh * 0.3 : -hh * 0.2, 0)), up ? top : top.clone().add(V(0.6, -hh * 0.4, 0))), 0.16, 0.1, 6, 6);
            if (up && a > 0.3) { const pc = colOver; colOver = LK.flush || [150, 96, 70]; for (let k = 0; k < 2; k++) blade(kindOf === 'cotyl' ? 'ovate' : kindOf, top, V(k ? 0.4 : -0.4, 0.9, 0.1), UP, (a - 0.3) * leafSz * 0.5 + 0.6, 1, true, 0.6, 0.05, 0, { frac: 1, kind: 'top' }); colOver = pc; }
          }
          continue;
        }
        // epigeal: a pale hook pushes up, straightens, and opens the two seed leaves
        const hs = up ? Math.max(p.height * 0.9, 0.5 + a * (tray ? 2.5 : 2.2) * (LK.big ? 1 + 0.8 * LK.big : 1)) : gk * 0.9 * (tray ? 0.8 : 1);
        if (hs < 0.05) continue;
        const straight = up ? clamp(a * 4, 0, 1) : 0;
        const base = V(x + (tray ? 0 : cm * 0.2), sy, z), topP = base.clone().add(V(lerp(0.45 * hs, 0, straight), hs * lerp(0.75, 1, straight), 0));
        const hk = bez(base, base.clone().add(V(0, hs * 0.6, 0)), topP.clone().add(V(lerp(-0.4 * hs, 0, straight), lerp(0.25 * hs, -0.2 * hs, straight), 0)), topP);
        const stM = solid('hypoG', () => new T.MeshStandardMaterial({ color: col3(mix(stemCol, [226, 222, 190], 0.45)), roughness: 0.5, vertexColors: true }));
        B.add('hypoG', stM, null, tube(hk.getPoints(10), Math.max(0.05, big * 0.06), Math.max(0.04, big * 0.045), 6), ID, [1, 1, 1]);
        const open = up ? clamp((a - 0.12) * 2.2, 0, 1) : 0, cs = big * (0.5 + 0.6 * a) * (tray ? 0.7 : 1);
        if (open <= 0) { ell(topP.x, topP.y + 0.1, topP.z, cs * 0.18, cs * 0.12, cs * 0.3, 0.6, 0, pale, [0.9, 1.05, 0.8]); if (!tray) ell(topP.x, topP.y + cs * 0.2, topP.z, cm * 0.4, cm * 0.3, cm * 0.45, 0.3, 0, seedMat); continue; }
        const az = R(97, i) * TAU, el = lerp(1.35, 0.3, open);
        for (const sg of [-1, 1]) blade('cotyl', topP, V(Math.cos(az) * sg * Math.cos(el), Math.sin(el), Math.sin(az) * sg * Math.cos(el)), UP, cs, 1, true, 0.3, 0.08, 0, { frac: 1, kind: 'top' });
        if (!tray && open < 0.5 && !/flat|round/.test(sd.k)) ell(topP.x + Math.cos(az) * cs * 0.7, topP.y + 0.2, topP.z + Math.sin(az) * cs * 0.7, cm * 0.35, cm * 0.25, cm * 0.4, 0.2, 0, seedMat); // the empty seed coat hangs on a leaf tip for a while
      }
    }

    // ---------- trees and shrubs by habit (looks.js): each species grows its own architecture ----------
    function buildHabit() {
      const hb = LK.habit, arr = LK.arr || 'spiral', dens = LK.dens || 1, crown = LK.crown || 0.6, br = LK.brAng || 1.1;
      if (hb === 'vine') { // a climber twining up a moss pole, leaves held out on alternate sides
        const pole = solid('mosspole', () => new T.MeshStandardMaterial({ color: col3([92, 78, 52]), roughness: 1, map: stemTex().t, bumpMap: stemTex().bt, bumpScale: 2 }));
        const ph = Math.max(30, H * 1.05), pg = new T.CylinderGeometry(2.2, 2.4, ph + 4, 10); pg.translate(0, ph / 2 - 2, 0); B.add('post', pole, null, pg, ID, [1, 1, 1]);
        const Tv = p.train || {}, turns = Math.max(1, H / 28) * (Tv.lst ? 1.8 : 1), rr = 3;
        const vines = Math.min(3, 1 + (Tv.topped || 0)), vs = [];
        for (let v = 0; v < vines; v++) { const pts = [], ph0 = R(1, 1) * TAU + v * Math.PI * 0.9, hv = v ? H * (0.9 - v * 0.05) : H;
          for (let i = 0; i <= 60; i++) { const t = i / 60, a = t * turns * TAU + ph0; pts.push(V(Math.cos(a) * rr, (v ? H * 0.35 : 0) + t * (hv - (v ? H * 0.35 : 0)), Math.sin(a) * rr)); }
          const hs = hStem('V' + v, new T.CatmullRomCurve3(pts), (LK.vr || 0.35) * (v ? 0.8 : 1), 0.2, { main: true, nb: true, from: ['base', 0], marks: 8, m0: 0.2 }); if (!hs) continue; stemTube(hs.c, hs.r0, hs.r1, 40, 7); vs.push(hs);
          regrow(hs, { main: true, nb: true, curve: (P, az, LL, m) => { const a0 = Math.atan2(P.z, P.x), q = []; for (let i = 0; i <= 24; i++) { const t = i / 24, a = a0 + t * LL / 28 * TAU + m * 0.9 * Math.min(1, t * 5); q.push(V(Math.cos(a) * rr, P.y + t * LL * 0.85, Math.sin(a) * rr)); } return new T.CatmullRomCurve3(q); } }, h2 => { stemTube(h2.c, h2.r0, h2.r1, 24, 7); vs.push(h2); }); }
        if (vines > 1 && vs[0]) { const P = vs[0].c.getPoint(0.35 * 0.98); const cp = new T.Matrix4().makeScale(0.4, 0.3, 0.4); cp.setPosition(P); B.add('stem', stemMat, null, lowSphere, cp, [0.7, 0.6, 0.45]); }
        for (const hs of vs) { const c = hs.c;
        const n = Math.max(2, Math.round(c.getLength() / (leafSz * 0.45)));
        for (let q = 0; q < n; q++) { const t = (q + 0.6) / n, P = c.getPoint(t), out = V(P.x, 0, P.z).normalize(), side = rotAround(out, UP, (q % 2 ? 0.5 : -0.5)); leafKey = hs.id + '.f' + q; if (!(OFF && OFF.has(leafKey))) leafAt(P, side.add(V(0, 0.15, 0)).normalize(), leafSz * (t > 0.9 ? 0.6 : 0.9 + R(80, q) * 0.25), 6, t, t > 0.85); leafKey = null;
          if (LK.aerial && q % 2 === 0) { const r0 = P.clone(), r1 = P.clone().addScaledVector(out, -1.6).add(V(0, -1.5, 0)); B.add('radicle', solid('aroot', () => new T.MeshStandardMaterial({ color: col3([170, 160, 130]), roughness: 0.6, vertexColors: true })), null, tube([r0, r0.clone().lerp(r1, 0.5).add(V(0, 0.2, 0)), r1], 0.12, 0.08, 4), ID, [1, 1, 1]); } }
        if (!hs.ct && /^V\d$/.test(hs.id)) tips.push({ c, main: true, frac: 0, trunk: true }); }
        return;
      }
      if (hb === 'cane') { // several jointed canes from the base, swollen nodes, heart leaves on long stalks
        const nc = Math.round(clamp(2 + p.biomass / 25, 2, 6)), cm2 = solid('cane', () => new T.MeshStandardMaterial({ color: col3(LK.caneCol || [70, 96, 52]), roughness: 0.55, vertexColors: true }));
        for (let k = 0; k < nc; k++) {
          const az = k * 2.39996 + R(1, k), lean = 0.08 + R(2, k) * 0.2, hh = H * (0.65 + R(3, k) * 0.35), o = V(Math.cos(az), 0, Math.sin(az));
          const c1 = bez(V(o.x, 0, o.z), V(o.x * 2, hh * 0.35, o.z * 2), o.clone().multiplyScalar(Math.sin(lean) * hh * 0.7).add(V(0, hh * 0.7, 0)), o.clone().multiplyScalar(Math.sin(lean) * hh).add(V(0, hh, 0)));
          const hs = hStem('C' + k, c1, 0.55, 0.3, { main: true, from: ['base', 0], m0: 0.2 }); if (!hs) continue;
          const cane = (h, hh, t0) => { const c = h.c; B.add('cane', cm2, null, tube(c.getPoints(16), h.r0, h.r1, 8), ID, [1, 1, 1]);
          const nn = Math.max(2, Math.round(hh / (leafSz * 0.5)));
          for (let q = 1; q <= nn; q++) { const t = q / (nn + 0.3), P = c.getPoint(t), m = new T.Matrix4().makeScale(0.8, 0.5, 0.8); m.setPosition(P); B.add('cane', cm2, null, lowSphere, m, [0.85, 0.8, 0.85]); leafKey = h.id + '.f' + q;
            if (t > t0 && !(OFF && OFF.has(leafKey))) { const az2 = az + q * 2.39996; leafAt(P, V(Math.cos(az2), 0.25, Math.sin(az2)).normalize(), leafSz * (0.8 + R(4, k * 9 + q) * 0.3), 6, t, t > 0.85); } leafKey = null; } };
          cane(hs, hh * hs.f, 0.3 / hs.f); regrow(hs, { main: true }, (h2, LL) => cane(h2, LL, 0.1));
          if (!hs.ct) tips.push({ c: hs.c, main: k === 0, frac: 0 });
        }
        return;
      }
      const bark = LK.bark || [112, 90, 66], bk = LK.barkT || 'smooth', bt = barkTex(bk);
      const barkMat = solid('bark' + bark.join() + bk, () => new T.MeshStandardMaterial({ color: col3(bark), map: bt.t, bumpMap: bt.bt, bumpScale: bk === 'rough' ? 2.2 : 0.8, roughness: 0.92, vertexColors: true }));
      const green = H < 30, wood = (c, r0, r1, segs, sides) => green ? stemTube(c, r0, r1, 10, sides || 7) : SKEL ? 0 : B.add('bark' + bark.join() + bk, barkMat, null, tube(c.getPoints(Math.round(clamp(c.getLength() / (HI ? 0.8 : 1.6), 4, HI ? 48 : 24))), r0, r1, sides || 8, 0, irrOf()), ID, [0.94 + R(98, segs | 0) * 0.1, 1, 1]);
      const trunkR = Math.max(0.35, Math.pow(p.biomass, 0.33) * (hb === 'bush' ? 0.18 : 0.28));
      const wob = (k) => (R(70, k) - 0.5) * H * 0.03;
      const sp = Math.max(0.5, leafSz * 0.25 / Math.sqrt(dens)); // spacing of leaves along a twig
      const flushTw = (j) => LK.flush && R(99, j) < 0.35;
      // how it has been grown: topped or pinched tips, tied-down limbs, a recent defoliation, a seedling not yet branching
      const Tr = p.train || {}, cuts = Math.min(3, Math.max(0, (Tr.topped || 0) + (Tr.pinched || 0) + (Tr.fim ? 1 : 0) - (TRG.cut < 0.3 ? 1 : 0))), tied = !!Tr.lst;
      const seedl = p.germ != null && (p.stage === 'seedling' || p.ageH < 24 * 24); let lfN = 0; // only young sown plants are single whips: by the time it is established it branches like the real plant
      const leafH0 = (P, d, sz, idx, frac, top) => { lfN++; if (!top && DEFOLS.length && defolGone(clamp(frac, 0, 1), 121 + lfN, false, 'regrow')) return; leafAt(P, d, sz, idx, frac, top); };
      const tieM = solid('tie', () => new T.MeshStandardMaterial({ color: col3([60, 140, 70]), roughness: 0.6 }));
      const tieTo = (P) => { // a soft garden tie from a limb down to the pot rim
        const o = V(P.x, 0, P.z); if (o.lengthSq() < 0.01) o.set(1, 0, 0); o.normalize();
        const E = o.clone().multiplyScalar(Math.max(13, Math.hypot(P.x, P.z) * 1.3)).add(V(0, 1.2, 0));
        B.add('post', tieM, null, tube([P, P.clone().lerp(E, 0.5).add(V(0, -0.4, 0)), E], 0.07, 0.07, 3), ID, [1, 1, 1]);
        const m = new T.Matrix4().makeScale(0.35, 0.3, 0.35); m.setPosition(P); B.add('post', tieM, null, lowSphere, m, [1, 1, 1]);
      };
      const cutStub = (P, r, dir) => { // where a tip was cut: a short healed stub
        const stub = P.clone().addScaledVector(dir || UP, Math.max(0.3, r * 1.4));
        B.add('stem', stemMat, null, tube([P, stub], Math.max(0.08, r * 0.85), Math.max(0.06, r * 0.7), 6), ID, [0.82, 0.72, 0.52]);
        const cp = new T.Matrix4().makeScale(Math.max(0.07, r * 0.72), Math.max(0.03, r * 0.25), Math.max(0.07, r * 0.72)); cp.setPosition(stub); B.add('stem', stemMat, null, lowSphere, cp, [0.7, 0.58, 0.4]);
      };
      // leaves along a twig, arranged like the real plant
      function foliage(c, t0, j, mul, vertical, key, cutOff) { // key names the leaves of this stem; cutOff: the tip is gone, so nothing grows from its end
        if (SKEL) return; t0 = Math.min(0.92, t0);
        const len = c.getLength(), n = Math.max(1, Math.round(len * (1 - t0) / (arr === 'opp' ? sp * 1.5 : arr === 'dist' ? sp * 1.1 : sp)));
        const fl = flushTw(j), pc = colOver;
        const leafH = (P, d, sz, idx, frac, top, lk) => { leafKey = key + '.f' + lk; if (!(OFF && OFF.has(leafKey))) leafH0(P, d, sz, idx, frac, top); else lfN++; leafKey = null; };
        if (arr === 'tip' && !cutOff) { // a rosette of leaves at the end of the shoot, a few scattered behind
          const tip = c.getPoint(1), tt = c.getTangent(1), m = Math.round(clamp(6 * dens + R(81, j) * 4, 4, 14));
          if (fl) colOver = LK.flush;
          for (let k = 0; k < m; k++) { const az = k * 2.39996 + j, rad = V(Math.cos(az), 0, Math.sin(az)); const d = tt.clone().multiplyScalar(0.55).addScaledVector(rad, 0.85).add(V(0, 0.15 - (LK.droop || 0) * 0.4 - (fl ? 0.5 : 0), 0)).normalize(); leafH(tip, d, leafSz * mul * (0.75 + R(82, j * 17 + k) * 0.4) * (k < 3 ? 0.7 : 1), 6, tip.y / H, true, 'r' + k); }
          colOver = pc;
          for (let q = 1; q <= 2; q++) { const t = 1 - q * 0.22; if (t < t0) break; const P = c.getPoint(t), tan = c.getTangent(t), az = q * 2.39996 + j; leafH(P, tan.clone().multiplyScalar(0.4).add(V(Math.cos(az), -0.1, Math.sin(az))).normalize(), leafSz * mul * 0.8, 6, P.y / H, false, 's' + q); }
          return;
        }
        for (let q = 0; q < n; q++) {
          const t = t0 + (1 - t0) * (q + 0.5) / n, P = c.getPoint(t), tan = c.getTangent(t);
          let side = new T.Vector3().crossVectors(tan, UP); if (side.lengthSq() < 0.02) side = V(Math.cos(j + q * 1.57), 0, Math.sin(j + q * 1.57)); side.normalize();
          let outs;
          if (arr === 'opp') { const sd2 = vertical ? rotAround(side, tan, (q % 2) * Math.PI / 2) : side; outs = [sd2, sd2.clone().negate()]; }
          else if (arr === 'dist') outs = [side.clone().multiplyScalar(q % 2 ? 1 : -1)];
          else outs = [rotAround(side, tan, q * 2.39996 + j)];
          const young = t > 0.82, isFl = fl && young;
          if (isFl) colOver = LK.flush;
          for (const [oi, o] of outs.entries()) {
            const d = o.clone().multiplyScalar(0.9).addScaledVector(tan, 0.4).add(V(0, 0.12 - (isFl ? 0.6 : 0), 0)).normalize();
            leafH(P.clone().addScaledVector(o, 0.15), d, leafSz * mul * (young ? 0.65 + (1 - t) * 1.5 : 0.85 + R(83, j * 31 + q) * 0.3), 6, P.y / H, young, q + '.' + oi);
          }
          colOver = pc;
        }
        if (cutOff) return; const tip = c.getPoint(1), tt = c.getTangent(1); leafH(tip, tt.clone().add(V(0, 0.4, 0)).normalize(), leafSz * mul * 0.4, 2, 1, true, 't'); // the terminal bud's newest leaf
      }
      // a limb from P heading out along az at `ang` from vertical; ends sag (durian, cacao) or rise (kratom)
      const sprout = (j, mul) => (h2, LL, rk) => { // a new shoot below a cut, branching once it is long enough
        wood(h2.c, rk, h2.r1, j, 6); foliage(h2.c, 0.12, keyN(h2.id) % 997, mul * 0.92, false, h2.id, !!h2.ct);
        if (LL > leafSz * 2.4) for (let k = 0; k < 2; k++) { const u = (0.35 + k * 0.25) / h2.f; if (u > 0.95) continue; const Q = h2.c.getPoint(u), tan = h2.c.getTangent(u); limb(Q, Math.atan2(tan.z, tan.x) + (k ? 1 : -1) * 0.9, clamp(Math.acos(clamp(tan.y, -1, 1)) + 0.5, 0.3, 1.5), LL * 0.36, rk * 0.45, 0.02, keyN(h2.id) % 997 + k + 1, 0, mul * 0.9, 1, h2.id + '.' + k, [h2.id, u * h2.L]); }
      };
      function limb(P, az, ang, L, r0, sag, j, kids, mul, lvl, id, from, main) {
        const o = V(Math.cos(az), 0, Math.sin(az));
        if (tied && !lvl) { ang = Math.max(ang, 1.38); sag = Math.min(sag, 0.02); L *= 1.12; } // LST: limbs tied out level to open the centre
        const E = P.clone().addScaledVector(o, Math.sin(ang) * L).addScaledVector(UP, Math.cos(ang) * L - sag * L);
        let c = gnarl(bez(P, P.clone().addScaledVector(o, L * 0.35 * Math.sin(ang)).addScaledVector(UP, L * 0.35 * Math.cos(ang) + L * 0.05), E.clone().addScaledVector(o, -L * 0.2).addScaledVector(UP, sag * L * 0.4), E), 400 + j, lvl ? 1.35 : 1.15);
        const hs = hStem(id, c, r0, Math.max(0.05, r0 * 0.2), { from, depth: (lvl || 0) + 1, main }); if (!hs) return null; c = hs.c;
        wood(c, r0, hs.r1, j, 6);
        if (!hs.ct) tips.push({ c, main: false, frac: P.y / H });
        if (tied && !lvl && L > 6 && !hs.ct && !hs.bd) tieTo(c.getPoint(0.7));
        for (let k = 0; k < (kids || 0); k++) {
          const t = 0.3 + k / Math.max(1, kids) * 0.55, u = t / hs.f; if (u > 0.96) continue; const Q = c.getPoint(u), tan = c.getTangent(u), sd2 = k % 2 ? 1 : -1;
          const az2 = Math.atan2(tan.z, tan.x) + sd2 * (0.7 + R(84, j * 7 + k) * 0.4), L2 = L * (0.42 - t * 0.15);
          const sub = limb(Q, az2, clamp(Math.acos(clamp(tan.y, -1, 1)) + (hb === 'dome' || hb === 'bush' ? -0.25 : 0.05) - (tied ? 0.5 : 0), 0.3, 1.7), L2, r0 * 0.45, sag * 0.6, j * 7 + k + 1, 0, mul * 0.95, 1, id + '.' + k, [id, u * hs.L]);
          if (sub) foliage(sub.c, 0.15 / sub.f, j * 7 + k + 1, mul * 0.95, false, id + '.' + k + '.g', !!sub.ct);
        }
        foliage(c, (arr === 'tip' ? 0.5 : 0.25) / hs.f, j, mul, false, id, !!hs.ct); regrow(hs, { main }, sprout(j, mul));
        return hs;
      }
      const top = V(wob(5) * 0.4, H, wob(6) * 0.4);
      if (hb === 'bush') {
        const ns = LK.stems || 3, forkY = (LK.fork || 0) * H;
        let base = V(0, 0, 0);
        if (forkY > 2) { const tc = gnarl(bez(V(0, 0, 0), V(wob(1), forkY * 0.4, wob(2)), V(wob(3), forkY * 0.8, wob(4)), V(wob(3), forkY, wob(4))), 2, 0.6); hStem('T', tc, trunkR * 1.3, trunkR * 1.05, { fixed: true, main: true }); wood(tc, trunkR * 1.3, trunkR * 1.05, 1, 9); base = tc.getPoint(1); }
        let nsm = Math.max(ns, forkY > 2 ? 3 : 1); const az0 = R(1, 1) * TAU;
        if (seedl) nsm = Math.min(nsm, cuts ? 1 + cuts * 2 : H > 70 ? 2 : 1); // from seed: one stem, until it is pinched or old enough to sucker
        else if (cuts) nsm = Math.min(9, nsm + cuts * 2);
        for (let s2 = 0; s2 < nsm; s2++) {
          const az = az0 + s2 * 2.39996, lean = (nsm === 1 ? 0.05 : 0.22 + R(85, s2) * 0.2) + (tied && nsm > 1 ? 0.45 : 0), hh = (H - base.y) * (0.82 + R(86, s2) * 0.18) * (cuts && s2 === 0 && seedl ? 0.55 : 1);
          const o = V(Math.cos(az), 0, Math.sin(az)), E = base.clone().addScaledVector(o, Math.sin(lean) * hh * 0.9).add(V(0, hh, 0));
          const c1 = gnarl(bez(base, base.clone().addScaledVector(o, hh * 0.1).add(V(0, hh * 0.35, 0)), E.clone().addScaledVector(o, -hh * 0.12).add(V(0, -hh * 0.3, 0)), E), 90 + s2, 0.9);
          const id = 'S' + s2, hs = hStem(id, c1, trunkR * (nsm > 1 ? 0.7 : 1), 0.08, { main: true, from: ['base', 0] }); if (!hs) continue; const c = hs.c;
          wood(c, hs.r0, hs.r1, s2, 7);
          if (!hs.ct) tips.push({ c, main: s2 === 0, frac: 0, trunk: s2 === 0 });
          if (tied && nsm > 1 && !hs.bd) tieTo(c.getPoint(0.55));
          if (cuts && s2 === 0 && seedl && nsm > 1 && !hs.ct) cutStub(c.getPoint(1), trunkR * 0.5, c.getTangent(1));
          const nb = seedl && H < 28 ? 0 : Math.round(clamp(hh / (leafSz * 1.3), 1, 9)) - (seedl && H < 60 ? Math.round(clamp(hh / (leafSz * 1.3), 1, 9) / 2) : 0);
          for (let k = 0; k < nb; k++) {
            const u = (0.25 + 0.7 * k / nb) / hs.f; if (u > 0.96) continue; const Q = c.getPoint(u), fy = Q.y / H, L2 = H * crown * 0.42 * Math.pow(1 - fy * (LK.flat ? 0.5 : 0.85), 0.8) * (0.7 + R(87, s2 * 13 + k) * 0.5);
            limb(Q, az + k * 2.39996 + R(88, k), 0.95 + R(89, k) * 0.35, L2, trunkR * 0.32, LK.flat ? -0.05 : 0.04, s2 * 13 + k + 3, L2 > leafSz * 2 ? 2 : 0, 0.95, 0, id + '.' + k, [id, u * hs.L]);
          }
          foliage(c, (seedl && H < 40 ? 0.1 : 0.35) / hs.f, s2 * 101, 1, true, id, !!hs.ct); regrow(hs, { main: true }, sprout(s2 * 13 + 1, 1));
        }
        return;
      }
      // topped or pinched single-leader trees: the leader ends in a healed cut and two to four new leaders take over
      if (cuts) {
        const cutY = H * (hb === 'dome' && H >= 40 ? 0.42 : H < 40 ? 0.62 : 0.72), cutTop = V(wob(3), cutY, wob(4));
        const ld = gnarl(bez(V(0, 0, 0), V(wob(1), cutY * 0.35, wob(2)), V(wob(3), cutY * 0.7, wob(4)), cutTop), 1, 0.7);
        hStem('T', ld, trunkR, trunkR * 0.55, { fixed: true, main: true }); wood(ld, trunkR, trunkR * 0.55, 0, 10); tips.push({ c: ld, main: true, frac: 0, trunk: true });
        cutStub(cutTop, trunkR * 0.5, UP);
        const az0 = R(1, 1) * TAU;
        if ((hb === 'cone' || hb === 'pole' || hb === 'tier') && H >= 35) { // tiers below the cut stay
          const y0 = H * (hb === 'tier' ? 0.14 : hb === 'pole' ? 0.3 : 0.16), step = Math.max(4, leafSz * (hb === 'pole' ? 1.4 : 0.55));
          for (let i = 0; y0 + i * step < cutY * 0.92; i++) { const P = ld.getPoint(clamp((y0 + i * step) / cutY, 0, 1)), fy = P.y / H, az = az0 + i * (arr === 'opp' || hb === 'tier' ? Math.PI / 2 : 2.39996);
            limb(P, az, clamp(br - fy * 0.35, 0.5, 1.5), (H * crown * Math.pow(1 - fy, 0.8) + leafSz * 0.4) * (0.85 + R(86, i) * 0.3), trunkR * lerp(0.45, 0.25, fy), hb === 'pole' ? -0.05 : 0.1, i * 3, 0, 1, 0, 'T.' + i, ['T', P.y]); }
        } else foliage(ld, 0.25, 503, 0.9, true, 'T');
        const nl = Math.min(4, 1 << cuts), up2 = H - cutY;
        for (let k = 0; k < nl; k++) {
          const az = az0 + k * TAU / nl + (R(122, k) - 0.5) * 0.4, ang = tied ? 1.15 : (H < 45 ? 0.6 : 0.34) + R(123, k) * 0.2;
          const L = Math.max(4, up2 / Math.max(0.35, Math.cos(ang)) * (tied ? 0.55 : 1.05)) + (tied ? H * 0.25 : 0);
          const lm = limb(cutTop.clone().add(V(0, -trunkR * 0.6, 0)), az, ang, L, trunkR * 0.42, tied ? -0.35 : -0.04, 700 + k, L > leafSz * 2.2 ? 2 : 0, 1, 1, 'M' + k, ['T', cutY], true);
          if (tied && lm && !lm.bd) tieTo(lm.c.getPoint(0.45));
        }
        return;
      }
      // a single leader
      const clear = hb === 'dome' ? H * 0.3 : hb === 'jorq' && H > 70 ? H * 0.55 : H;
      const leadTop = hb === 'dome' ? V(wob(3), clear, wob(4)) : hb === 'jorq' && H > 70 ? V(wob(3), clear, wob(4)) : top;
      let lead = gnarl(bez(V(0, 0, 0), V(wob(1), leadTop.y * 0.35, wob(2)), V(wob(3), leadTop.y * 0.7, wob(4)), leadTop), 1, 0.7);
      if (tied && leadTop === top) { // LST on a young leader: the stem is bent over in an arc and tied, its tip turning back up
        const az = R(124, 1) * TAU, o = V(Math.cos(az), 0, Math.sin(az)), reach = H * 0.75;
        lead = gnarl(bez(V(0, 0, 0), V(0, H * 0.45, 0), o.clone().multiplyScalar(reach * 0.75).add(V(0, H * 0.55, 0)), o.clone().multiplyScalar(reach).add(V(0, H * 0.75, 0))), 1, 0.7);
        if (!(HD && (HD.cut.T || HD.bend.T))) tieTo(lead.getPoint(0.62));
      }
      const hT = hStem('T', lead, trunkR, hb === 'dome' || (hb === 'jorq' && H > 70) ? trunkR * 0.75 : Math.max(0.08, trunkR * 0.12), { main: true }), whole = lead; lead = hT.c;
      wood(lead, trunkR, hT.r1, 0, 10); regrow(hT, { main: true }, sprout(1, 1));
      if (trunkR > 0.8 && !green) { const fl2 = new T.Matrix4().makeScale(trunkR * 1.45, trunkR * 0.8, trunkR * 1.45); B.add('bark' + bark.join() + bk, barkMat, null, lowSphere, fl2, [0.9, 0.85, 0.8]); }
      if (!hT.ct) tips.push({ c: lead, main: true, frac: 0, trunk: true });
      const az0 = R(1, 1) * TAU;
      if (hb === 'cone' || hb === 'pole' || hb === 'tier') {
        const y0 = H * (hb === 'tier' ? 0.14 : hb === 'pole' ? 0.3 : 0.16);
        const step = hb === 'tier' ? Math.max(3, leafSz * 0.5) : hb === 'pole' ? Math.max(6, leafSz * 1.4) : Math.max(4, leafSz * 0.55 / Math.sqrt(dens));
        const nb = H < 35 ? 0 : Math.floor((H * 0.94 - y0) / step);
        for (let i = 0; i < nb; i++) {
          const fy = (y0 + i * step) / H, u = fy / hT.f; if (hT.ct && u > 0.97) break; const P = lead.getPoint(clamp(u, 0, 1));
          if (hb === 'pole' && R(85, i) < 0.2) continue; // kratom: limbs at only some nodes
          const L = (H * crown * Math.pow(1 - fy, hb === 'tier' ? 0.6 : 0.85) + leafSz * 0.4) * (0.85 + R(86, i) * 0.3);
          const azs = arr === 'opp' || hb === 'tier' ? [az0 + i * Math.PI / 2, az0 + i * Math.PI / 2 + Math.PI] : [az0 + i * 2.39996];
          azs.forEach((az, k) => limb(P, az + (R(87, i * 2 + k) - 0.5) * 0.3, hb === 'tier' ? 1.3 + fy * -0.3 : clamp(br - fy * 0.35, 0.4, 1.6), L, trunkR * lerp(0.45, 0.25, fy), hb === 'tier' ? 0.12 : hb === 'cone' ? 0.1 + (LK.droop || 0) * 0.15 : -0.05, i * 3 + k, hb === 'cone' && L > leafSz * 2.2 ? 2 + (R(88, i) < 0.5 ? 1 : 0) : hb === 'pole' && L > leafSz * 2.5 ? 1 : 0, 1, 0, 'T.' + i + '.' + k, ['T', clamp(u, 0, 1) * hT.L]));
        }
        // leaves along the leader itself: all the way on a young tree, near the top on an old one
        const l0 = hb === 'pole' ? 0.12 : nb ? 0.7 : 0.08; if (hT.ct || hT.bd) { if (l0 / hT.f < 0.95) foliage(lead, l0 / hT.f, 501, 1, true, 'T', !!hT.ct); return; }
        const lc = bez(lead.getPoint(l0), lead.getPoint(lerp(l0, 1, 0.33)), lead.getPoint(lerp(l0, 1, 0.66)), lead.getPoint(1));
        const keep = arr; if (arr === 'dist') { foliage(lc, 0, 501, 1, true, 'T'); } else foliage(lc, 0, 501, 1, true, 'T');
        return;
      }
      if (hb === 'jorq') {
        if (H <= 70 || hT.ct) { foliage(lead, 0.15 / hT.f, 501, 1, true, 'T', !!hT.ct); return; } // before the fan forms it is one straight stem
        const n = 3 + Math.round(R(85, 1) * 2);
        for (let i = 0; i < n; i++) limb(lead.getPoint(1), az0 + i * TAU / n + (R(86, i) - 0.5) * 0.4, 0.95 + R(87, i) * 0.25, (H - clear) * 1.25, trunkR * 0.55, 0.12, i * 5, 3, 1, 0, 'J' + i, ['T', hT.L]);
        return;
      }
      // dome: wide scaffolds from a short trunk, forking twice, foliage packed on the outside of the crown
      const ns = Math.round(clamp(3 + Math.pow(p.biomass, 0.2) * 0.5, 3, 6));
      const LT = lead.getPoint(1), topStem = (c, r, t0) => { // the leader above the first forks
        const hs = hStem('U', c, r, 0.08, { main: true, from: ['T', hT.L], depth: 1 }); if (!hs) return;
        wood(hs.c, r, hs.r1, 9, 7); foliage(hs.c, t0 / hs.f, 502, 1, true, 'U', !!hs.ct); regrow(hs, { main: true }, sprout(9, 1)); };
      if (H < 40) { foliage(lead, 0.2 / hT.f, 501, 1, true, 'T', !!hT.ct); if (!hT.ct) topStem(bez(LT, LT.clone().add(V(0, (H - clear) * 0.3, 0)), LT.clone().add(V(0, (H - clear) * 0.7, 0)), hT.bd ? LT.clone().add(V(0, H - clear, 0)) : top), trunkR * 0.75, 0); return; }
      for (let i = 0; i < ns + 2; i++) {
        const u = clamp(0.8 + i * 0.04, 0, 1) / hT.f; if (hT.ct && u > 0.97) continue; const P = lead.getPoint(clamp(u, 0, 1)), az = az0 + i * 2.39996, inner = i >= ns;
        limb(P, az, inner ? 0.35 + R(85, i) * 0.2 : 0.7 + R(85, i) * 0.35, (H - clear) * crown * (inner ? 0.8 : 1.15) * (0.85 + R(86, i) * 0.3), trunkR * 0.55, 0.04 + (LK.droop || 0) * 0.08, i * 9, 4, 1, 0, 'D' + i, ['T', clamp(u, 0, 1) * hT.L]);
      }
      if (hT.ct) return;
      const tp2 = hT.bd ? LT.clone().add(V(0, (H - clear) * 0.8, 0)) : V(top.x, clear + (H - clear) * 0.8, top.z); topStem(bez(LT, LT.clone().add(V(wob(7), (H - clear) * 0.3, 0)), LT.clone().add(V(0, (H - clear) * 0.6, wob(8))), tp2), trunkR * 0.6, 0.3);
    }

    /* v0.81 herbs that grow as a clump of stems from the base, as the real plants do:
       shrub mode  rosemary, lavender, thyme, sage (woody bases) and oregano, mints, lemon balm, stevia (soft stems);
       basal mode  parsley, cilantro, gotu kola: leaf stalks straight from the crown, no main stem;
       grass mode  chives (hollow tubes) and lemongrass (arching blades from fat stalks).
       After a cut-back harvest (p.cut) the old stems stop at the cut with a healed stub and new shoots grow from below it. */
    function buildClump() {
      const cl = LK.cl || 'shrub', age = p.ageH / 24, lowQ = LOWMEM && !INSP;
      const n0 = LK.stems || 6, estab = LK.estab || 50;
      let ns = Math.round(clamp(1 + (n0 - 1) * clamp((age - 12) / estab, 0, 1), 1, n0));
      if (colasV > 1) ns = Math.min(Math.round(n0 * 1.35) + 1, ns + colasV - 1); // cut or pinched: extra shoots from the base
      const heavy = LOWMEM && LK.mound && n0 >= 15 && (LK.nodeCm || 2) < 1; // fine-leaved mounds (lavender, rosemary, thyme) carry thousands of leaves
      if (heavy && cl === 'shrub') ns = Math.min(ns, Math.ceil(n0 * (lowQ ? 0.5 : 0.6))); // phones in the room view: a mounded bush keeps its shape with fewer, slightly leafier stems
      const az0 = R(1, 1) * TAU;
      if (cl === 'grass') {
        const nl = Math.round(clamp(4 + age * 0.45, 4, LK.blades || 40) * (lowQ ? 0.7 : 1));
        const tubeMat = solid('chivetube' + (LK.col || [60, 120, 50]).join(), () => new T.MeshStandardMaterial({ color: col3(LK.col || [60, 120, 50]), roughness: 0.42, vertexColors: true }));
        const cutY = p.cut ? Math.min(H, p.cut.at) : 0, sinceCut = p.cut ? H - cutY : H;
        for (let i = 0; i < nl; i++) {
          const lk = 'R.' + i; if (OFF && OFF.has(lk)) continue;
          const az = az0 + i * 2.39996, rr = 0.4 + Math.sqrt(i / nl) * Math.min(5, 1 + age * 0.05), o = V(Math.cos(az), 0, Math.sin(az));
          const b0 = o.clone().multiplyScalar(rr).add(V(0, 0.2, 0)), young = i > nl * 0.8;
          const hh = (LK.tube ? H : H * 0.95) * (young ? 0.55 + R(3, i) * 0.3 : 0.75 + R(3, i) * 0.3), lean = (LK.tube ? 0.1 : 0.22) + R(4, i) * (LK.tube ? 0.18 : 0.35) + (i / nl) * 0.05;
          if (LK.tube) { // chives: hollow round leaves, upright, a little splayed, tips taper
            const E = b0.clone().addScaledVector(o, Math.sin(lean) * hh).add(V(0, Math.cos(lean) * hh, 0));
            const c = bez(b0, b0.clone().add(V(0, hh * 0.4, 0)), E.clone().addScaledVector(o, -hh * 0.12).add(V(0, -hh * 0.12, 0)), E.clone().add(V(0, -hh * 0.02 * droop, 0)));
            B.add('chivetube' + (LK.col || [60, 120, 50]).join(), tubeMat, null, tube(c.getPoints(10), 0.26, 0.06, 6), ID, tints(40, i), { frac: i / nl, kind: young ? 'top' : 'fan', lk });
            if (cutY && R(6, i) < 0.5) { const m = new T.Matrix4().makeScale(0.28, 0.06, 0.28); m.setPosition(b0.clone().add(V(0, Math.min(3, cutY), 0))); B.add('stem', stemMat, null, lowSphere, m, [0.8, 0.75, 0.55]); }
          } else { // lemongrass: a fat pale stalk, then long arching blades
            const st = Math.min(hh * 0.3, 22), S0 = b0.clone().add(V(0, st, 0));
            if (i % 3 === 0) stemTube(bez(b0, b0.clone().add(V(0, st * 0.4, 0)), S0.clone().add(V(0, -st * 0.3, 0)), S0), 0.75, 0.55, 6, 7, [1.1, 1.05, 0.85]);
            const d = o.clone().multiplyScalar(Math.sin(lean)).add(V(0, Math.cos(lean), 0)).normalize();
            blade('strap', S0, d, UP, hh * 0.9, i / nl, young, 0.5, 0.12 + lean * 0.35 + droop * 0.4, 0.1, { frac: i / nl, kind: young ? 'top' : 'fan', lk });
          }
        }
        tips.push({ c: bez(V(0, 0, 0), V(0, H * 0.3, 0), V(0, H * 0.6, 0), V(0, H, 0)), main: true, frac: 0 });
        return;
      }
      if (cl === 'basal') { // leaf stalks from the crown: outer ones lean out, inner ones stand up
        const nl = Math.round(clamp(4 + age * 0.5, 4, LK.blades || 24) * (lowQ ? 0.75 : 1));
        const k = LK.leaf || 'lobed3';
        for (let i = 0; i < nl; i++) {
          const frac = i / nl, id = 900 + i;
          const lk = 'R.' + i, inf = { frac, kind: frac > 0.75 ? 'top' : 'fan', lk }; if (picked(id, frac > 0.75) || (OFF && OFF.has(lk))) continue;
          const az = az0 + i * 2.39996, o = V(Math.cos(az), 0, Math.sin(az)), el = lerp(0.75, 1.4, frac) - droop * 0.3 + (R(5, i) - 0.5) * 0.2;
          const L = H * (0.55 + R(3, i) * 0.4) * (frac > 0.8 ? 0.7 : 1), b0 = o.clone().multiplyScalar(0.4);
          const E = b0.clone().addScaledVector(o, Math.cos(el) * L).add(V(0, Math.sin(el) * L, 0));
          const c = bez(b0, b0.clone().add(V(0, L * 0.35, 0)), E.clone().addScaledVector(o, -L * 0.2), E);
          stemTube(c, Math.max(0.1, 0.06 + L * 0.006), 0.07, 8, 5, null, 0, { kind: 'stem', lk });
          const tt = c.getTangent(1), sz = leafSz * (0.75 + R(4, i) * 0.4) * (frac > 0.8 ? 0.7 : 1);
          if (LK.cmpd) { // parsley, cilantro: a terminal leaflet and two side pairs, each three-lobed and toothed
            const side = new T.Vector3().crossVectors(tt, UP); if (side.lengthSq() < 1e-3) side.set(1, 0, 0); side.normalize();
            blade(k, E, tt.clone().lerp(o, 0.4).normalize(), UP, sz * 0.8, frac, frac > 0.75, 0.15, 0.2 + droop * 0.3, 0.2, inf);
            for (let q = 0; q < 3; q++) { const P = c.getPoint(0.9 - q * 0.1); for (const sd of [-1, 1]) { const d = side.clone().multiplyScalar(sd).addScaledVector(tt, 0.5).add(V(0, 0.15, 0)).normalize(); B.add('stem', stemMat, null, tube([P, P.clone().addScaledVector(d, sz * 0.1)], 0.06, 0.04, 4), ID, [1, 1, 1], { kind: 'stem', lk }); blade(k, P.clone().addScaledVector(d, sz * 0.1), d, UP, sz * (0.68 - q * 0.12), frac, false, 0.15, 0.2 + droop * 0.3, 0.2, inf); } }
          } else { // gotu kola: one round, scalloped leaf held flat on top of its stalk
            const d = o.clone().multiplyScalar(0.85).add(V(0, 0.3, 0)).normalize();
            blade(k, E, d, UP, sz, frac, frac > 0.75, 0.08, 0.1 + droop * 0.3, 0.15, inf);
          }
          tips.push({ c, main: false, frac });
        }
        return;
      }
      // shrub mode
      const mound = (LK.mound || 0) * clamp((age - 15) / 45, 0.3, 1); // young plants are still upright; they spread into a mound as stems are added
      const woody = LK.woody || 0, k = LK.leaf || 'ovate', nodeCm = LK.nodeCm || 2, upA = LK.up != null ? LK.up : 1.0, sideP = LK.side || 0.2;
      const bark = LK.bark || [120, 100, 82], bt = barkTex('smooth');
      const barkMat = solid('bark' + bark.join() + 'h', () => new T.MeshStandardMaterial({ color: col3(bark), map: bt.t, bumpMap: bt.bt, bumpScale: 0.8, roughness: 0.92, vertexColors: true }));
      const rs = Math.max(0.08, Math.pow(Math.max(0.05, p.biomass), 0.3) * 0.05 * (LK.sr || 1));
      const woodyNow = woody * clamp((age - 20) / 90, 0, 1); // stems turn woody from the base up as the plant ages
      const blooming2 = p.stage === 'flower' || p.stage === 'fruit';
      const cut = p.cut && p.cut.at > 0 && p.cut.from > p.cut.at ? p.cut : null, cutF = cut ? clamp(cut.at / Math.max(H, cut.at), 0.08, 1) : 1;
      const sinceCut = p.cut ? ((window.GAME && GAME.get && GAME.get().hour) || p.ageH) - p.cut.h : 1e9;
      let lfN = 0;
      const stemPts = (c, n) => c.getPoints(n);
      const drawStem = (c, r0, r1, wFrac) => { if (SKEL) return; // woody lower part in bark, green above
        const pts = stemPts(c, 14);
        if (wFrac > 0.05) { const cutAt = Math.max(2, Math.round(14 * clamp(wFrac, 0, 1))); B.add('bark' + bark.join() + 'h', barkMat, null, tube(pts.slice(0, cutAt + 1), r0, lerp(r0, r1, cutAt / 14), 6), ID, [1, 1, 1]); if (cutAt < 14) B.add('stem', stemMat, null, tube(pts.slice(cutAt), lerp(r0, r1, cutAt / 14), r1, 5), ID, [1, 1, 1]); }
        else B.add('stem', stemMat, null, tube(pts, r0, r1, 5), ID, [1, 1, 1]);
      };
      // leaves along one stem: opposite pairs turning a quarter turn per node (decussate), smaller toward the tip
      const leafStem = (c, len, j, t0, t1, mul, bareTo, key) => {
        if (SKEL) return;
        const nn = Math.max(2, Math.min(lowQ ? 32 : 120, Math.round(len * (t1 - t0) / nodeCm)));
        const baseAz = R(40, j) * TAU;
        for (let i = 0; i < nn; i++) {
          const t = t0 + (t1 - t0) * (i + 0.5) / nn; if (t < bareTo) continue;
          const P = c.getPointAt(t), tan = c.getTangentAt(t), tipness = clamp((t - 0.82) / 0.18, 0, 1);
          let side = new T.Vector3().crossVectors(tan, UP); if (side.lengthSq() < 0.02) side = V(1, 0, 0); side.normalize();
          const az = baseAz + i * (Math.PI / 2) + (R(41, j * 131 + i) - 0.5) * 0.3, pair = LK.whorl || 2;
          for (let q = 0; q < pair; q++) {
            const id = j * 977 + i * 5 + q; lfN++;
            leafKey = key + '.f' + i + '.' + q; if (picked(id, tipness > 0.3) || (OFF && OFF.has(leafKey))) { leafKey = null; continue; }
            const o2 = rotAround(side, tan, az + q * TAU / pair);
            const ua = upA + (R(42, id) - 0.5) * 0.3 + (1 - tipness) * (LK.open || 0);
            const d = tan.clone().multiplyScalar(Math.cos(ua)).addScaledVector(o2, Math.sin(ua)).normalize();
            const sz = leafSz * mul * (lowQ && heavy ? 1.12 : 1) * (1 - tipness * 0.6) * (t < 0.15 ? 0.8 : 1) * (0.85 + R(43, id) * 0.3);
            leafAt(P.clone().addScaledVector(o2, rs * 0.6), d, sz, 1, P.y / Math.max(1, H), tipness > 0.4); leafKey = null;
          }
          if (LK.axil && t > 0.2 && t < 0.88 && R(44, j * 131 + i) < LK.axil * (lowQ ? 0.5 : 1)) { // a tuft of small leaves from the axil (rosemary, thyme)
            const o3 = rotAround(side, tan, az + Math.PI / 4), d = tan.clone().multiplyScalar(0.75).addScaledVector(o3, 0.6).normalize();
            for (let q = 0; q < 2; q++) { leafKey = key + '.x' + i + (q ? 'b' : ''); if (!(OFF && OFF.has(leafKey))) leafAt(P.clone().addScaledVector(o3, rs), d.clone().addScaledVector(o3, q ? 0.3 : -0.1).normalize(), leafSz * mul * 0.5, 1, P.y / Math.max(1, H), false); } leafKey = null;
          }
        }
      };
      const stalkFrom = (c, L2, r, j) => { // a bare, nearly upright flower stalk from a shoot tip; the spike sits on its end
        const S0 = c.getPoint(1), tt = c.getTangent(1), d = tt.clone().multiplyScalar(0.35).add(V(0, 1, 0)).normalize();
        const E2 = S0.clone().addScaledVector(d, L2).add(V((R(54, j) - 0.5) * L2 * 0.12, 0, (R(55, j) - 0.5) * L2 * 0.12));
        const st = bez(S0, S0.clone().addScaledVector(tt, L2 * 0.12).add(V(0, L2 * 0.3, 0)), E2.clone().add(V(0, -L2 * 0.3, 0)), E2);
        B.add('stem', stemMat, null, tube(st.getPoints(lowQ ? 5 : 8), Math.max(0.05, r), 0.04, lowQ ? 3 : 4), ID, [1, 1, 1]);
        tips.push({ c: st, main: false, frac: 0.9 });
      };
      let stalkL = 0;
      const shoot = (c, len, j, r0, mul, t0, bareTo, kids, id, from) => {
        const hs = hStem(id, c, r0, Math.max(0.04, r0 * 0.35), { main: true, from, marks: 5, m0: 0.3 }); if (!hs) return null; c = hs.c; const len0 = len; len *= hs.f;
        drawStem(c, r0, hs.r1, woodyNow * (1 - t0) / hs.f);
        leafStem(c, len, j, t0 || 0, 1, mul, (bareTo || 0) / hs.f, id);
        regrow(hs, { main: true }, (h2, LL, rk) => { drawStem(h2.c, rk, h2.r1, 0); leafStem(h2.c, h2.L, keyN(h2.id) % 997, 0.05, 1, mul * 0.92, 0, h2.id); if (!h2.ct) leafAt(h2.c.getPoint(1), h2.c.getTangent(1).add(V(0, 0.3, 0)).normalize(), leafSz * mul * 0.35, 1, 1, true); });
        const tip = c.getPoint(1), tt = c.getTangent(1);
        if (!hs.ct) leafAt(tip, tt.clone().add(V(0, 0.3, 0)).normalize(), leafSz * mul * 0.35, 1, 1, true); // the growing tip
        if (kids) for (let q = 0; q < kids; q++) { // short side shoots from the middle of the stem
          const t = (mound ? 0.18 : 0.3) + R(50, j * 7 + q) * (mound ? 0.62 : 0.45), u = t / hs.f; if (u > 0.96) continue; const P = c.getPointAt(u), tan = c.getTangentAt(u), az = R(51, j * 7 + q) * TAU;
          let side = new T.Vector3().crossVectors(tan, UP); if (side.lengthSq() < 0.02) side = V(1, 0, 0); side.normalize();
          const o2 = rotAround(side, tan, az), L2 = len0 * (0.18 + R(52, j * 7 + q) * 0.22) * (1 - t * 0.5) * (LK.sideL || 1);
          if (L2 < 1.2) continue;
          const d = tan.clone().multiplyScalar(0.55).addScaledVector(o2, 0.8).normalize(), E = P.clone().addScaledVector(d, L2).add(V(0, L2 * 0.25, 0));
          const kid = id + '.' + q, h3 = hStem(kid, gnarl(bez(P, P.clone().addScaledVector(d, L2 * 0.4), E.clone().add(V(0, -L2 * 0.1, 0)), E), 300 + j * 7 + q, 1.3), Math.max(0.05, r0 * 0.45), 0.04, { from: [id, u * hs.L], depth: 1 }); if (!h3) continue; const c2 = h3.c;
          drawStem(c2, h3.r0, h3.r1, 0);
          leafStem(c2, L2 * h3.f, j * 31 + q + 500, 0.05, 1, mul * 0.85, 0, kid);
          if (h3.ct) { regrow(h3, {}, (h4, LL, rk) => { drawStem(h4.c, rk, h4.r1, 0); leafStem(h4.c, h4.L, keyN(h4.id) % 997, 0.05, 1, mul * 0.8, 0, h4.id); }); continue; }
          if (stalkL) stalkFrom(c2, stalkL * (0.75 + R(53, j * 7 + q) * 0.3), r0 * 0.25, j * 7 + q); // lavender: every side shoot sends up its own flower stalk
          else tips.push({ c: c2, main: false, frac: P.y / Math.max(1, H) });
        }
        return hs;
      };
      for (let s0 = 0; s0 < ns; s0++) {
        const az = az0 + s0 * 2.39996 + (R(2, s0) - 0.5) * 0.5, o = V(Math.cos(az), 0, Math.sin(az));
        const sprawl = LK.spread || 0.4;
        let lean0 = (s0 === 0 && ns > 2 ? 0.35 : 1) * sprawl * (0.55 + R(3, s0) * 0.7), lean1 = lean0 * (LK.rise != null ? LK.rise : 0.6);
        let hFrac = (s0 === 0 ? 1 : 0.72 + R(4, s0) * 0.3) * (s0 >= n0 ? 0.6 : 1);
        if (mound && ns > 2) { // a mounded bush: centre stems stand up, each ring further out leans further over, so the tips trace a dome
          const f = Math.sqrt(s0 / (ns - 1));
          lean0 = lerp(sprawl * 0.3, sprawl + mound * 0.85, f) * (0.86 + R(3, s0) * 0.28); lean1 = lean0 * (LK.rise != null ? LK.rise : 0.6);
          hFrac = lerp(1, 1 - mound * 0.5, f * f) * (0.88 + R(4, s0) * 0.14) * (s0 >= n0 ? 0.75 : 1);
        }
        const meanL = (lean0 + lean1) / 2; let len = H * hFrac / Math.max(0.5, Math.cos(meanL));
        const b0 = o.clone().multiplyScalar(0.3 + Math.sqrt(s0 / Math.max(1, ns)) * Math.min(4, 0.6 + age * 0.03)).add(V(0, 0.2, 0));
        const d0 = o.clone().multiplyScalar(Math.sin(lean0)).add(V(0, Math.cos(lean0), 0)), d1 = o.clone().multiplyScalar(Math.sin(lean1)).add(V(0, Math.cos(lean1), 0));
        const side = V(-o.z, 0, o.x), wob = (R(5, s0) - 0.5) * 0.18 * len;
        let E = b0.clone().addScaledVector(o, Math.sin(meanL) * len).add(V(0, Math.cos(meanL) * len, 0)).addScaledVector(side, wob);
        let full = gnarl(bez(b0, b0.clone().addScaledVector(d0, len * 0.38), E.clone().addScaledVector(d1, -len * 0.3), E), 200 + s0, 1.1);
        const mf = mound && ns > 2 ? Math.sqrt(s0 / (ns - 1)) : 0;
        if (mf) { // outer stems run out low over the pot rim, then turn up at the tip: the foliage fills a dome down to the soil
          const reach = H * (0.15 + mound * 0.6) * mf * (0.8 + R(8, s0 + 40) * 0.35), ht = H * hFrac;
          E = b0.clone().addScaledVector(o, reach).add(V(0, ht, 0)).addScaledVector(side, wob * 0.5);
          full = gnarl(bez(b0, b0.clone().addScaledVector(o, reach * 0.6).add(V(0, ht * 0.14, 0)), E.clone().addScaledVector(o, -reach * 0.1).add(V(0, -ht * 0.42, 0)), E), 200 + s0, 1.1);
          len = (reach + ht) * 0.82;
        }
        const r0 = rs * (s0 === 0 ? 1 : 0.8 + R(6, s0) * 0.2), bare = (LK.bare || 0.08) * clamp(age / 120, 0.3, 1.4) * (1 - mf * 0.85);
        const kids = Math.round(sideP * (2 + R(7, s0) * 3) * clamp(age / 60, 0, 1) * (1 + mound * (heavy ? 0.3 : 0.6)) * (lowQ ? 0.5 : 1)); // phones in the room view: fewer side shoots
        if (!cut) {
          if (blooming2 && LK.stalk) { // lavender: the leafy shoot, then a long bare flower stalk above the mound
            const lf = 0.62;
            const leafy = gnarl(bez(b0, b0.clone().addScaledVector(d0, len * lf * 0.38), E.clone().lerp(b0, 1 - lf).addScaledVector(d1, -len * lf * 0.3), E.clone().lerp(b0, 1 - lf)), 200 + s0, 1.1);
            stalkL = len * LK.stalk * clamp((age - 10) / 70, 0.5, 1); // young plants carry short stalks
            const hs = shoot(leafy, len * lf, s0, r0, 1, 0, bare, kids, 'S' + s0, ['base', 0]);
            if (hs && !hs.ct) stalkFrom(hs.c, stalkL, r0 * 0.3, s0 + 900);
            stalkL = 0;
          } else {
            const hs = shoot(full, len, s0, r0, 1, 0, bare, kids, 'S' + s0, ['base', 0]);
            if (hs && !hs.ct) tips.push({ c: hs.c, main: false, frac: 0.5 });
          }
          continue;
        }
        // cut back: the old stem ends at the cut in a healed stub; one or two fresh shoots grow from the nodes below it
        const oldLen = len * cutF, oldE = full.getPointAt(cutF), oldC = gnarl(bez(b0, b0.clone().addScaledVector(d0, oldLen * 0.38), oldE.clone().addScaledVector(d1, -oldLen * 0.3), oldE), 200 + s0, 1.1);
        drawStem(oldC, r0, r0 * 0.6, Math.max(woodyNow, 0.5));
        const kq = 'Q' + s0; hStem(kq, oldC, r0, r0 * 0.6, { fixed: true }); leafStem(oldC, oldLen, s0 + 300, Math.max(bare, 0.1), 0.97, 0.9, 0, kq); // cut just above a leaf pair: the leaves below the cut stay
        { const tt = oldC.getTangent(1), stub = oldE.clone().addScaledVector(tt, Math.max(0.3, r0 * 1.2)); B.add('stem', stemMat, null, tube([oldE, stub], r0 * 0.6, r0 * 0.55, 6), ID, [0.82, 0.72, 0.52]);
          const cp = new T.Matrix4().makeScale(r0 * 0.6, r0 * 0.2, r0 * 0.6); cp.setPosition(stub); B.add('stem', stemMat, null, lowSphere, cp, [0.72, 0.62, 0.44]); }
        const grow = H - cut.at, nNew = R(8, s0) < 0.55 ? 2 : 1;
        for (let q = 0; q < nNew; q++) {
          const t = 0.8 - q * 0.1, P = oldC.getPointAt(t), tan = oldC.getTangentAt(t), az2 = az + (q ? Math.PI * 0.8 : -0.3) + (R(9, s0 * 3 + q) - 0.5) * 0.6, o2 = V(Math.cos(az2), 0, Math.sin(az2));
          const L2 = Math.max(0.6, grow * (q ? 0.8 : 1) / Math.max(0.6, Math.cos(lean1)) + 0.8), dd = tan.clone().multiplyScalar(0.6).addScaledVector(o2, 0.45).add(V(0, 0.3, 0)).normalize();
          const E2 = P.clone().addScaledVector(dd, L2 * 0.35).add(V(0, L2 * 0.75, 0));
          const c2 = gnarl(bez(P, P.clone().addScaledVector(dd, L2 * 0.4), E2.clone().add(V(0, -L2 * 0.25, 0)), E2), 700 + s0 * 3 + q, 1.2);
          if (sinceCut < 48 && L2 < 1.5) { leafAt(P, dd, leafSz * 0.3, 1, P.y / Math.max(1, H), true); continue; } // just cut: only a pair of buds swelling
          const hs = shoot(c2, L2, s0 * 3 + q + 700, r0 * 0.5, 0.95, 0, 0, L2 > 12 ? Math.round(kids * 0.5) : 0, kq + '.' + q, [kq, t * oldLen]);
          if (hs && !hs.ct) tips.push({ c: hs.c, main: false, frac: 0.6 });
        }
      }
    }
    function buildStemmed() {
      if (M.tree) return LK.habit ? buildHabit() : buildTree();
      if (LK.habit === 'clump') return buildClump();
      // Real shoot architecture: the stem is a chain of nodes. Each node carries a leaf (or an opposite
      // pair) and, in the leaf's axil, a side branch. Lower branches are longer (apical dominance), so an
      // untrained plant grows into a Christmas tree; topping, LST, SCROG and mainlining reshape the mains.
      const Tr = p.train, palm = M.leaf === 'palmate', opp = M.phyllo === 'opposite';
      const lst = !!Tr.lst, scrog = !!Tr.scrog, m8 = !!Tr.mainline;
      const pruneL = p.prune == null ? 1 : p.prune;
      const G_hour = (window.GAME && GAME.get && GAME.get().hour) || p.ageH;
      const bareBelow = Math.max(Tr.lollipop ? 0.27 : 0, m8 ? 0.2 : 0, pruneL === 2 ? 0.3 : pruneL === 3 ? 0.4 : 0);
      let mains = 1;
      if (m8) mains = 8;
      else { mains = Math.pow(2, Math.min(3, Tr.topped || 0)); if (Tr.fim) mains = Math.min(8, mains * 3); if (!palm) mains = Math.max(mains, Math.min(8, Math.round(colasV || 1))); }
      if (scrog) mains = Math.min(18, Math.max(mains * 2, 10));
      // trained plants trade height for width: the canopy spreads to the size the plant would have reached untrained
      // (natH), held inside its own tent site so neighbours don't grow into each other
      const NH = Math.max(H, p.natH || H);
      let width = Math.max(H * (scrog ? 1.45 : lst ? 1.2 : m8 ? 0.95 : mains > 1 ? 0.62 : 0.45), NH * (scrog ? 1.05 : lst ? 0.85 : m8 ? 0.72 : mains > 1 ? 0.55 : 0));
      { const Gm = window.GAME && GAME.get && GAME.get(); if (Gm && Gm.plants && Gm.plants.includes(p) && window.SIM) width = Math.min(width, Math.max(H * 0.62, Math.sqrt(SIM.cellArea(Gm)) * 100 * 1.15)); }
      const NK = palm ? 1.35 : 1; // a real cannabis stem has more, closer nodes than the sim counts: tighter nodes fill the canopy
      const single = mains === 1 && !lst;
      // a plain topped plant splits where it was cut: topped late, the trunk below the cut keeps its old nodes and branches
      const topSplit = Tr.topAt && Tr.topAt.n ? clamp(Tr.topAt.n / nodes * 0.92, 0.34, 0.72) : 0.34;
      const splitH = H * (scrog ? 0.1 : lst ? 0.13 : m8 ? 0.16 : mains > 1 ? topSplit : 1);
      const stemR = Math.max(0.14, Math.pow(p.biomass, 0.33) * 0.2);
      const flop = p.flopped && !Tr.staked && p.stage === 'flower';
      const flowering = p.stage === 'flower' || p.stage === 'fruit';
      const suckD = Tr.suckerH > 0 ? (G_hour - Tr.suckerH) / 24 : 99, brScale = (M.branchiness || 0.5) * (suckD < 8 ? 0.2 : suckD < 20 ? 0.2 + (suckD - 8) / 12 * 0.8 : 1) * (M.tree ? 1.2 : 1) * (palm && single ? 1.2 : 1); // untrained cannabis grows a fuller, bushier frame; pruned suckers regrow over a couple of weeks
      const fanSkip = (k) => (pruneL === 3 && R(32, k) < 0.5) || (pruneL === 2 && R(33, k) < 0.2);
      const knot = (P, r, dir, el, lo) => { // non-cannabis species retain their subtle node swelling
        // Cannabis nodes are expressed by the continuous stem, leaf/branch attachment and local stem shading.
        // Do not add a separate sphere here: even a scaled-down sphere reads as a bead or watermelon bump,
        // especially when repeated down the main stem and at every branch collar. The branch tubes already
        // overlap the parent stem and provide the attachment silhouette without a detached-looking joint.
        if (CST) return;
        const q = new T.Quaternion().setFromUnitVectors(UP, (dir || UP).clone().normalize()), m = new T.Matrix4().compose(P, q, V(r * 1.04, r * (el || 2.4), r * 1.04));
        B.add('stem', stemMat, null, HI && !lo ? hiSphere : lowSphere, m, [0.98, 0.99, 0.96]); };

      function axis(curve, n, r0, r1, sizeMul, isMain, depth, az0, cut, b0, b1, hs) {
        const cy0 = curve.getPoint(0).y, cy1 = curve.getPoint(1).y;
        if (b0 == null) { b0 = 0; b1 = 1; } // b: when along the plant's life this stretch of stem grew (0 first node, 1 today's tip)
        stemTube(curve, r0, r1, 12, isMain ? 10 : 7, depth === 0 && isMain && p.ageH > 24 * 40 ? [1.06, 0.95, 0.78] : [1, 1, 1], clamp(p.ageH / 24 / 70, 0, 1) * (isMain ? (depth ? 0.6 : 1) : 0.35));
        for (let i = 0; i < n; i++) {
          const u = hs.ct ? nodeU(i, hs.ct.n, isMain, depth) * hs.ct.L / hs.ct.s : nodeU(i, n, isMain, depth);
          if (u > 0.985) break; // this node was above the cut
          const P = curve.getPointAt(u), tan = curve.getTangentAt(u), fy = clamp((hs.c0 ? hs.c0.getPointAt(u).y + hs.lift : P.y) / H, 0, 1), rHere = lerp(r0, r1, u), bN = b0 + (b1 - b0) * (isMain && depth ? Math.min(u, clamp((P.y - cy0) / Math.max(0.5, cy1 - cy0), 0, 1)) : u); // trained leaders: the old part is what was bent down low, new growth rises
          if (isMain && fy < bareBelow) continue; // lollipopped / stripped: bare lower stems
          if (isMain) knot(P, rHere * (CST ? 1.1 : 1), tan, CST ? 2 : null);
          else if (CST && HI && i < n - 1) knot(P, rHere * 1.12, tan, 1.7, true); // side branches swell at their nodes too
          // opposite pairs rotate roughly a quarter turn per node, but never exactly: the stem twists, each pair is
          // a little off true opposite, and cannabis drifts to alternate (spiral) nodes higher up, as real plants do
          const jz = (R(303, depth * 131 + i) - 0.5) * 0.7 + i * (FM.twist || 0) * 0.3, up = HD && HD.alt && HD.alt[hs.id], alt = palm && opp && (up != null && isMain ? i >= up : HD && isMain ? depth ? i > 2 : Math.pow((i + 1) / (HD.n0 * NK + 0.7), 0.9) > 0.45 : isMain ? fy > 0.45 : i > 1) && R(304, depth * 17 + i) < 0.75;
          if (opt.alt && isMain && fy > 0.45 && opt.alt[hs.id] == null) opt.alt[hs.id] = i;
          const az1 = az0 + i * (Math.PI / 2 + (R(305, depth) - 0.5) * 0.35) + jz;
          const azs = opp ? (alt ? [az0 + i * 2.39996 + jz] : [az1, az1 + Math.PI + (R(306, depth * 131 + i) - 0.5) * 0.6]) : [az0 + i * 2.39996 + jz * 0.5];
          azs.forEach((az, k) => {
            const id = depth * 997 + i * 7 + k + Math.round(az * 13);
            const out = V(Math.cos(az), 0, Math.sin(az)); out.addScaledVector(tan, -out.dot(tan)).normalize();
            nodeSites.push({ P: P.clone().addScaledVector(out, rHere * 0.9).addScaledVector(UP, rHere * 0.6), out: out.clone(), tan: tan.clone(), fy, u, isMain, depth, r: rHere });
            // the leaf
            leafKey = hs.id + '.' + i + '.' + k; const lost = OFF && OFF.has(leafKey);
            const dropped = flowering && S.yield.part === 'flower' && fy < 0.3 && tFlower > 0.6 && R(34, id) < 0.6;
            if (!dropped && !fanSkip(id) && !(DEFOLS.length && defolGone(bN, id, fy > 0.85, 'fan')) && !picked(id, u > 0.82)) {
              const budZone = palm && flowering && S.yield.part === 'flower' && tFlower > 0.12 && (isMain ? fy > 0.8 : u > 0.58);
              const sag = palm && flowering && S.yield.part === 'flower' ? clamp(tFlower * 2, 0, 1) * (Tr.lollipop ? 0.16 : 0.1) : 0;
              const el = (isMain ? 0.02 + fy * 0.55 : 0.25 + u * 0.35) - droop * 0.6 + (R(10, id) - 0.5) * 0.25 - sag - (budZone ? 0.3 : 0);
              const d = out.clone().multiplyScalar(Math.cos(el)).addScaledVector(UP, Math.sin(el));
              const age = 1 - u;
              const sz = leafSz * sizeMul * (isMain ? 0.55 + 0.6 * Math.sin(Math.PI * clamp(0.2 + age * 0.8, 0, 1)) : 0.58 + age * 0.5) * (0.9 + R(11, id) * 0.2) * (flowering && fy > 0.75 ? 0.75 : 1) * (budZone ? 0.62 : 1);
              const idx = Math.round((isMain ? (depth === 0 ? i : i + 3) : i + 2) / (isMain ? NK : 1)); // leaflet count rises with node number
              if (!lost) leafAt(P.clone().addScaledVector(out, rHere * 0.8), d, sz, budZone ? Math.min(idx, 2 + (R(12, id) < 0.5 ? 1 : 0)) : palm && flowering && fy > 0.8 ? Math.min(idx, 3) : idx, fy, fy > 0.8 || budZone); leafKey += 'x'; // the small leaf beside it has its own name and stays when the big one is taken
              // real peppers, eggplants, basils and mints carry a smaller leaf (an axillary shoot) beside the main one at most nodes: it is what makes them look full
              if (((!palm && (M.leaf === 'ovate' || M.leaf === 'lobed' || M.leaf === 'fern')) || (palm && !budZone && !(flowering && fy > 0.78))) && !(isMain && fy < 0.12) && R(36, id) < (palm ? 0.9 : 0.85) * (LOWMEM && !INSP ? 0.6 : 1) && !(DEFOLS.length && defolGone(bN, id + 5, false, 'axil')) && !(OFF && OFF.has(leafKey))) { // fewer on weak phones in the room view
                const d2 = out.clone().multiplyScalar(0.7).addScaledVector(tan, 0.55).addScaledVector(UP, 0.15).normalize();
                leafAt(P.clone().addScaledVector(out, rHere * 0.8).addScaledVector(tan, Math.max(0.3, sz * 0.12)), d2, sz * (palm ? 0.42 + R(37, id) * 0.16 : 0.38 + R(37, id) * 0.14), palm ? 3 : 1, fy, false); // cannabis: the small fan leaves that sprout from each node's axil
              }
            }
            leafKey = null;
            // the side branch in the leaf's axil
            if (isMain && depth < 2 && !m8 && !scrog && i < n - 1 && brScale > 0.05 && !(R(301, id) < FM.skip * (palm && single ? 0.75 : 1) + (FM.shape === 'lanky' ? 0.15 : 0))) {
              const prof = FM.shape === 'candle' ? 1.2 * Math.pow(1 - fy, 0.45) : FM.shape === 'bush' ? 0.95 * Math.pow(1 - fy, 0.4) : FM.shape === 'lanky' ? 0.8 * Math.pow(1 - fy, 0.9) : FM.shape === 'spread' ? 1.12 * Math.pow(1 - fy, 0.7) : Math.pow(1 - fy, 0.85);
              const side1 = 1 + FM.asym * Math.cos(az - FM.asymAz);
              let bl = H * (palm ? 0.47 : 0.55) * brScale * prof * side1 * FM.brLen * (0.72 + R(302, id) * 0.5) * clamp(fy * 5, 0.12, 1) * (depth && fy < 0.6 ? 0.55 + fy * 0.75 : 1) * (!depth && fy < 0.3 ? 0.62 + fy * 1.25 : 1) * (depth ? 0.55 : 1) * (lst ? 1.1 * Math.min(1.6, NH / H) : 1) * (pruneL === 0 ? 1.1 : 1);
              if (hs.bd) bl = Math.min(bl + clamp(1 - tan.y, 0, 1) * Math.min(H * 0.35, Math.max(0, H - hs.bd[0].H) * 0.45), Math.max(H * 0.12, (H * 0.76 * (0.92 + R(312, id) * 0.16) - P.y) * 1.15)); // tied over, the tip no longer holds its side shoots back: they climb
              const cid = hs.id + '.' + i + '.' + k, cc0 = HD && HD.cut[cid]; if (cc0 && !cc0.off) bl = Math.max(bl, cc0.L);
              if (bl > 1.5 && fy >= bareBelow) {
                const o2 = V(Math.cos(az + 0.3), 0, Math.sin(az + 0.3));
                const S0 = P.clone().addScaledVector(o2, rHere * 0.4).addScaledVector(UP, rHere * 0.8);
                let E, c;
                if (lst) { E = S0.clone().addScaledVector(o2, bl * 0.9); E.y = Math.max(S0.y + bl * 0.3, H * 0.78); c = gnarl(bez(S0, S0.clone().addScaledVector(o2, bl * 0.65), E.clone().addScaledVector(UP, -bl * 0.45), E), 1000 + id, 0.8); }
                else {
                  const ang = (0.5 + R(8, id) * 0.3 + 0.1 * (1 - fy)) * FM.brAng * (FM.shape === 'candle' ? 0.62 : FM.shape === 'spread' ? 1.3 : FM.shape === 'bush' ? 1.08 : 1) + droop * 0.15; // angle from vertical
                  // real side branches leave the stem at an angle and run fairly straight, curving up a little toward the tip.
                  // How much they bend, wander sideways and how long they get differs branch to branch.
                  const bend = 0.08 + R(310, id) * 0.4, a1 = ang + bend * 0.45, a2 = Math.max(0.05, ang - bend * 0.7);
                  const d1 = o2.clone().multiplyScalar(Math.sin(a1)).addScaledVector(UP, Math.cos(a1)), d2 = o2.clone().multiplyScalar(Math.sin(a2)).addScaledVector(UP, Math.cos(a2));
                  const side = V(-o2.z, 0, o2.x);
                  E = S0.clone().addScaledVector(o2, Math.sin(ang) * bl).addScaledVector(UP, Math.cos(ang) * bl + bl * 0.08).addScaledVector(side, (R(311, id) - 0.5) * 0.22 * bl);
                  c = gnarl(bez(S0, S0.clone().addScaledVector(d1, bl * 0.36), E.clone().addScaledVector(d2, -bl * 0.3), E), 1000 + id, depth ? 1.35 : 1.1);
                }
                if (CST) knot(S0, Math.max(0.07, rHere * 0.62), c.getTangent(0), 1.6, !HI); // the branch collar: a swollen joint where it leaves the stem
                const bn = Math.max(1, Math.round(bl / (palm ? 3.1 * sizeK + 1.5 : 3.8 * sizeK + 1.9)));
                shoot(cid, c, bn, Math.max(0.07, rHere * (palm ? 0.6 : 0.5)), palm && flowering ? Math.max(0.09, stemR * 0.22) : 0.05, 0.62, false, depth + 1, az + Math.PI / 2, false, bN, 1, { main: false, frac: fy }, hs.lift + (hs.c0 ? hs.c0.getPointAt(u).y - P.y : 0), [hs.id, u * hs.L]); // bud-laden branches thicken
              }
            }
          });
        }
        // the growing tip: a tight crown of young leaves, or a healed cut where it was topped
        const tip = curve.getPoint(1), tt = curve.getTangent(1);
        if (cut) {
          knot(tip, r1 * 1.1, tt, 0.9);
          const stub = tip.clone().addScaledVector(tt, r1 * 1.6); if (SKEL) return;
          B.add('stem', stemMat, null, tube([tip, stub], r1 * 0.85, r1 * 0.7, 7), ID, [0.82, 0.72, 0.52]);
          const cap = new T.Matrix4().makeScale(r1 * 0.72, r1 * 0.25, r1 * 0.72); cap.setPosition(stub); B.add('stem', stemMat, null, lowSphere, cap, [0.7, 0.58, 0.4]);
          return;
        }
        if (palm && flowering && S.yield.part === 'flower' && tFlower > 0.12) return;
        const nt = opp ? 4 : 3;
        for (let k = 0; k < nt; k++) {
          const az = az0 + k * (TAU / nt) + R(13, depth * 31 + k) * 0.4, d = V(Math.cos(az) * 0.5, 0.86, Math.sin(az) * 0.5);
          leafAt(tip.clone().addScaledVector(tt, -0.3), d, leafSz * sizeMul * (k < 2 ? 0.42 : 0.28), k < 2 ? 2 : 1, 1, true);
        }
      }

      const nodeU = (i, n, isMain, depth) => Math.min(0.97, Math.max(0.02, Math.pow((i + 1) / (n + 0.7), (isMain ? 0.9 : 1) / Math.sqrt(FM.inter)) + (R(300, depth * 131 + i) - 0.5) * 0.05 * FM.inter));
      // One stem, with whatever the player did to it by hand: cut short at ct.s cm from its base, tied down at one or more points (bd).
      // Below a cut nothing moves: ct keeps the length and node count of that day, and the new shoots grow from the cut node.
      function shoot(id, c, n, r0, r1, sizeMul, isMain, depth, az0, stub, b0, b1, tip, lift, from) {
        const ct = HD && HD.cut[id], bd = HD && HD.bend[id];
        const L0 = c.getLength();
        if (ct && ct.off) { if (!SKEL) { const Q = c.getPointAt(Math.min(1, Math.max(0.4, r0 * 1.5) / L0)); B.add('stem', stemMat, null, tube([c.getPoint(0), Q], r0 * 0.9, r0 * 0.8, 7), ID, [0.8, 0.7, 0.5]); } return; } // pruned off at the base: a small healed stump
        let L = L0;
        if (ct) { L = Math.min(ct.s, L0 * 0.99); r1 = lerp(r0, r1, Math.pow(L / L0, 0.8)); const pts = []; for (let i = 0; i <= 24; i++) pts.push(c.getPointAt(i / 24 * L / L0)); c = new T.CatmullRomCurve3(pts, false, 'centripetal'); c.arcLengthDivisions = 72; }
        const c0 = bd || lift ? c : null;
        const whole = c; if (bd) c = handCurve(c, L, bd, G_hour + PJ.days * 24);
        const nn = ct ? ct.n : n; shoots.push({ id, c, L, L0: ct ? ct.L : L0, n: nn, r0, r1, main: isMain, depth, cut: !!ct, fixed: !!stub, from, bd, at: Array.from({ length: nn }, (_, i) => nodeU(i, nn, isMain, depth) * (ct ? ct.L : L0)).filter(s => s < L * 0.985), c0: whole });
        axis(c, nn, r0, r1, sizeMul, isMain, depth, az0, stub || !!ct, b0, b1, { id, ct, c0, lift, bd, L });
        if (bd && !SKEL) bd.forEach(b => { if (!b.u) tieAt(c, Math.min(b.s, L * 0.98) / L, lerp(r0, r1, b.s / L)); if (b.cr) { const u = Math.min(0.95, Math.max(0.03, b.f * b.s / L + 0.06)), kr = lerp(r0, r1, u) * 1.5, m = new T.Matrix4().compose(c.getPointAt(u), new T.Quaternion().setFromUnitVectors(UP, c.getTangentAt(u)), V(kr, kr * 1.9, kr)); B.add('stem', stemMat, null, HI ? hiSphere : lowSphere, m, [0.92, 0.84, 0.66]); } }); // a creased stem heals into a thick knuckle
        if (!ct) { if (tip) tips.push(Object.assign({ c }, tip)); return; }
        // the shoots that take over below the cut: a short burst from the buds already waiting there, then as fast as the plant grows
        const P = c.getPoint(1), tt = c.getTangent(1), kd = clamp((G_hour + PJ.days * 24 - ct.h) / 24 / 9, 0, 1), grew = Math.max(0, H - ct.H), lf = lift + (c0 ? c0.getPoint(1).y - P.y : 0), up = tt.clone().lerp(UP, 0.65).normalize(), az1 = az0 + (keyN(id) % 7) / 7 * TAU, hk = keyN(id) % 991;
        for (let m = 0; m < ct.k; m++) {
          const az = az1 + (m + (R(330, hk + m) - 0.5) * 0.35) * TAU / ct.k, ev = ct.p ? 0.62 + R(331, hk + m) * 0.38 : 0.9 + R(331, hk + m) * 0.1; // a pinched tip grows back less evenly than a clean cut
          const len = (grew * (isMain ? 0.95 : 0.6) + Math.min(6, ct.H * 0.09) * kd * (2 - kd)) * ev * (ct.k > 2 ? 0.88 : 1), oo = V(Math.cos(az), 0, Math.sin(az)), kid = id + 'abcd'[m], kc = HD.cut[kid], LL = Math.max(len, kc && !kc.off ? kc.L : 0);
          if (LL < 1.4) { leafKey = null; for (const g of [0, 1]) leafAt(P.clone(), oo.clone().multiplyScalar(0.7).addScaledVector(up, 0.6 + g * 0.5), leafSz * (0.24 - g * 0.06), 1, 1, true); if (tip && (!flowering || !CN)) tips.push(Object.assign({}, tip, { c: bez(P, P.clone().addScaledVector(up, 0.3), P.clone().addScaledVector(up, 0.6), P.clone().addScaledVector(up, 1)), main: isMain, trunk: false })); continue; }
          const out = Math.min(LL * 0.42, 5 + LL * 0.2 + stemR * 4), E = P.clone().addScaledVector(oo, out).addScaledVector(up, LL * 0.9);
          const k0 = gnarl(bez(P.clone().addScaledVector(tt, -r1 * 0.5), P.clone().addScaledVector(oo, out * 0.62).addScaledVector(up, LL * 0.2), E.clone().addScaledVector(up, -LL * 0.42).addScaledVector(oo, -out * 0.05), E), 700 + keyN(kid) % 997, 0.9);
          const nk = Math.max(1, Math.round(LL / (isMain ? Math.max(1.6, ct.L / Math.max(2, ct.n)) : 3.1 * sizeK + 1.5))), thick = clamp(LL / Math.max(6, H * 0.35), 0.25, 1), rk = r1 * (0.62 + 0.3 * thick);
          shoot(kid, k0, nk, rk, Math.max(0.05, Math.min(rk * 0.6, stemR * 0.2)), sizeMul * (0.6 + 0.4 * thick), isMain, isMain ? 1 : depth, az + Math.PI / 2, false, b1, 1, isMain ? { main: true, frac: 0 } : Object.assign({}, tip, { trunk: false }), lf, [id, L]);
        }
      }
      const trunkTop = single ? H : splitH;
      const wob = (k) => (R(70, k) - 0.5) * H * (0.02 + FM.tilt * 0.25);
      const lx = Math.cos(FM.tiltAz) * FM.tilt * H, lz = Math.sin(FM.tiltAz) * FM.tilt * H; // a gentle lean or bow, different on every plant
      const trunk = gnarl(bez(V(0, 0, 0), V(wob(1) + lx * 0.25, trunkTop * 0.33, wob(2) + lz * 0.25), V(wob(3) + lx * 0.7, trunkTop * 0.66, wob(4) + lz * 0.7), V((flop ? H * 0.12 : 0) + lx * (single ? 0.6 : 0.9), trunkTop * (flop ? 0.92 : 1), lz * (single ? 0.6 : 0.9))), 1, palm ? 0.6 : 0.75);
      const az0 = R(1, 1) * TAU;
      if (single) {
        let tc = trunk;
        if (Tr.supercrop) { const k0 = trunk.getPoint(0.62), kd = V(Math.cos(az0), 0, Math.sin(az0)), k1 = k0.clone().addScaledVector(kd, H * 0.14).add(V(0, H * 0.02, 0)); tc = new T.CatmullRomCurve3([trunk.getPoint(0), trunk.getPoint(0.35), k0, k1, k1.clone().add(V(0, H * 0.24, 0)).addScaledVector(kd, H * 0.03)]); knot(k0, stemR * 0.6, kd, 1.8); }
        shoot('T', tc, Math.round(nodes * NK), stemR, stemR * 0.2, 1, true, 0, az0, false, 0, 1, { main: true, frac: 0, trunk: true }, 0);
      }
      else {
        shoot('T', trunk, Math.max(1, Math.round(nodes * NK * splitH / H)), stemR, stemR * 0.75, 1, true, 0, az0, true, 0, splitH / H, null, 0);
        const sp = trunk.getPoint(1).addScaledVector(trunk.getTangent(1), -stemR * 0.6), mn = Math.max(2, Math.round(nodes * NK * (1 - splitH / H) * 0.8));
        knot(sp, stemR * 0.82, UP, 2);
        const gl = scrog || !(m8 || Tr.topped || Tr.fim || Tr.pinched) ? 1 : ((Tr.topped || 0) > 1 || (Tr.fim && Tr.topped) ? 0.55 : 0.06) + ((Tr.topped || 0) > 1 || (Tr.fim && Tr.topped) ? 0.45 : 0.94) * TRG.cut; // a re-cut plant keeps most of its old leaders
        const mnG = Math.max(1, Math.round(mn * (0.15 + 0.85 * gl))); // and the new shoots carry only the nodes they have had time to grow
        // training layouts vary from plant to plant: a star, a flat fan along one line, or a spiral
        const lay = Math.floor(R(220, 1) * 3);
        if (scrog) { // the trellis screen the tops are woven through: white mesh squares at canopy height
          const netM = solid('scrognet', () => new T.MeshStandardMaterial({ color: 0xcfd2c8, roughness: 0.8 })), half = width * 0.56, cell = 6, y = H * 0.7;
          for (let a = -half; a <= half + 0.01; a += cell) {
            B.add('net', netM, null, tube([V(a, y, -half), V(a, y, 0), V(a, y, half)], 0.05, 0.05, 3), ID, [1, 1, 1]);
            B.add('net', netM, null, tube([V(-half, y, a), V(0, y, a), V(half, y, a)], 0.05, 0.05, 3), ID, [1, 1, 1]);
          }
        }
        for (let m = 0; m < mains; m++) {
          let az = m / mains * TAU + R(7, m) * 0.4 + az0, rr = width * 0.5 * (0.75 + R(8, m) * 0.25);
          if ((lst || scrog) && lay === 1) { az = az0 + (m % 2) * Math.PI + (R(7, m) - 0.5) * 0.7; rr = width * 0.5 * (0.35 + 0.65 * (Math.floor(m / 2) + 1) / Math.ceil(mains / 2)); }
          if ((lst || scrog) && lay === 2) { az = az0 + m * 2.39996; rr = width * 0.5 * (0.4 + 0.6 * Math.sqrt((m + 1) / mains)); }
          if (scrog) { az = az0 + m * 2.39996 + (R(7, m) - 0.5) * 0.25; rr = width * 0.5 * (0.22 + 0.78 * Math.sqrt((m + 0.5) / mains)); } // woven through the net: tops spread evenly over the whole screen
          if (!lst && !scrog && !m8) az += PH.br;
          let ty = H * (scrog ? 0.86 + (R(17, m) - 0.5) * 0.04 : lst || m8 ? 0.95 + (R(17, m) - 0.5) * 0.06 * (2 - Math.min(1.5, CARE.light)) : 0.88 + R(18, m) * 0.12 * FM.brLen);
          rr *= 1 + FM.asym * 0.6 * Math.cos(az - FM.asymAz);
          if (gl < 1 || (lst && TRG.lst < 1)) { ty = sp.y + (ty - sp.y) * gl * (lst ? 0.3 + 0.7 * TRG.lst : 1); rr *= 0.3 + 0.7 * gl; } // fresh shoots still short; tied tips still turning up
          const tip = V(Math.cos(az) * rr, ty, Math.sin(az) * rr), oo = V(Math.cos(az), 0, Math.sin(az));
          const netY = H * 0.7;
          const c = gnarl(scrog ? bez(sp, sp.clone().addScaledVector(oo, rr * 0.55).add(V(0, (netY - sp.y) * 0.55, 0)), V(tip.x * 0.96, netY * 0.97, tip.z * 0.96), tip) // runs out under the screen, then turns straight up through it
            : lst ? bez(sp, sp.clone().addScaledVector(oo, rr * 0.9).add(V(0, 1.5, 0)), V(tip.x, sp.y + (ty - sp.y) * 0.2, tip.z), tip)
            : m8 ? bez(sp, sp.clone().addScaledVector(oo, rr * 0.7).add(V(0, 1, 0)), V(tip.x, sp.y + (ty - sp.y) * 0.3, tip.z), tip)
              : bez(sp, sp.clone().addScaledVector(oo, rr * 0.35).add(V(0, (ty - sp.y) * 0.3, 0)), V(tip.x, ty - (ty - sp.y) * 0.45, tip.z), tip), 50 + m, scrog ? 0.55 : 0.85);
          let cc = c;
          if (Tr.supercrop && R(230, m) < 0.6) { // bent over at a knuckle, the top grows back up
            const k0 = c.getPoint(0.55), kd = V(Math.cos(az), 0, Math.sin(az));
            const k1 = k0.clone().addScaledVector(kd, H * 0.12).add(V(0, H * 0.02, 0));
            cc = new T.CatmullRomCurve3([c.getPoint(0), c.getPoint(0.3), k0, k1, k1.clone().add(V(0, H * 0.18, 0)).addScaledVector(kd, H * 0.03)]);
            knot(k0, stemR * 0.5, c.getTangent(0.55), 1.8);
          }
          shoot('M' + m, cc, mnG, stemR * (0.6 - 0.25 * (1 - gl)), stemR * 0.16, 0.92 * (0.55 + 0.45 * gl), true, 1, az + Math.PI / 2, false, splitH / H, 1, { main: true, frac: 0 }, 0, ['T', splitH]);
        }
      }
    }

    // seed leaves stay under the first true leaves for the first couple of weeks, yellowing as they are used up
    if (LK.dicot && p.germ != null && GS !== 'seed' && GS !== 'germ' && GS !== 'sprout' && p.ageH < 24 * 21 && M.phyllo !== 'tray') {
      const age = p.ageH / (24 * 21), cy = M.phyllo === 'rosette' ? 0.4 : clamp(H * 0.08, 0.6, 3), cs = clamp((LK.seed ? LK.seed.cm : 0.35) * 2.4, 0.6, 3.2) * (LK.big ? 1 + 0.4 * LK.big : 1) * 1.1;
      const pc = colOver; colOver = mix(window.RENDER ? RENDER.leafColor(S, p, 0.2, false) : M.leafColor, [196, 186, 96], clamp(age * 1.3 - 0.3, 0, 0.8));
      const az = R(97, 0) * TAU;
      for (const sg of [-1, 1]) blade('cotyl', V(0, cy, 0), V(Math.cos(az) * sg, 0.25 - age * 0.4, Math.sin(az) * sg), UP, cs, 0.1, false, 0.25, 0.1 + age * 0.3, 0, { frac: 0.1, kind: 'fan' });
      colOver = pc;
    }
    if (LK.hypo && p.germ != null && p.stage === 'seedling' && GS !== 'seed' && GS !== 'germ' && GS !== 'sprout' && LK.seed) {
      const sd = LK.seed, c = sd.cm, sm = solid('seed' + sd.col.join(), () => new T.MeshStandardMaterial({ color: col3(sd.col), roughness: sd.gl ? 0.32 : 0.62, vertexColors: true }));
      const m = new T.Matrix4().compose(V(c * 0.2, 0.3 + c * 0.1, 0), new T.Quaternion().setFromEuler(new T.Euler(0.15, R(90, 1) * TAU, 0.2)), V(c * 0.5, c * (sd.round ? 0.46 : sd.k === 'husk' ? 0.14 : 0.36), c * (sd.k === 'husk' ? 0.3 : 0.4)));
      B.add('seed' + sd.col.join(), sm, null, lowSphere, m, [0.8, 0.75, 0.7]);
    }
    // a white plant label pushed into the pot while it is a seed or seedling
    if (p.germ != null && (GS === 'seed' || GS === 'germ' || GS === 'sprout' || p.stage === 'seedling') && M.phyllo !== 'tray' && !p.ground) {
      const lm = solid('label', () => new T.MeshStandardMaterial({ color: col3([236, 236, 230]), roughness: 0.5 }));
      const lg = new T.BoxGeometry(1.6, 7, 0.12); lg.translate(0, 2.2, 0); lg.rotateZ(-0.12); lg.rotateY(0.5); lg.translate(5.2, 0, 3.2);
      B.add('post', lm, null, lg, ID, [1, 1, 1]);
    }
    if (SKEL) return { shoots, tips, H, stemR: Math.max(0.14, Math.pow(p.biomass, 0.33) * 0.2) };
    /* ---------- flowers and fruit ---------- */
    const BR = window.BREED && BREED.dio(S) && p.sex && BREED.shows(p) ? { kind: BREED.kind(S), ph: BREED.phase(p, S), male: p.sex === 'm', mp: BREED.maleProg(p, S), rev: !!p.reversed, sd: clamp(p.seeded || 0, 0, 1) } : null;
    const seedAge = p.seeded ? (((window.GAME && GAME.get && GAME.get().hour) || p.ageH) - (p.pollH || 0)) / 24 : 0;
    if (blooming && (M.flower === 'cola' || M.flower === 'cone') && !(BR && BR.male)) {
      // A cola is a chain of nugs (calyx clusters) along the branch tip. How the nugs are shaped, spaced and
      // packed comes from this plant's genes (bud type, calyx size, stacking, leaf-to-calyx ratio, pistil
      // colour, frost) and from how it was grown: strong light packs them hard, weak light leaves them airy
      // and larfy low down, late heat or light stress throws foxtail spires, cold nights bring out purple
      // in plants that carry it, calyxes swell in the last weeks.
      const share = Math.max(0.1, p.yieldMass), rip = clamp(tFlower, 0, 1.3), hop = M.flower === 'cone';
      const BF = Object.assign({ type: 'spear', len: 1, wid: 1, gap: 0.65, calyx: 1, tight: 1, l2c: 1, pist: 1, pistRGB: [206, 98, 36], frost: 1, fox: 0.08, swell: 1 }, FM.bud || {});
      // Stable visual signature per seed: plants from one line can still express different flower
      // architecture, but an individual plant keeps the same silhouette every time it is rebuilt.
      // These are presentation-only modifiers; they do not alter yield, timing or simulation values.
      const flowerSig = {
        stack: 0.91 + R(161, 1) * 0.18,
        fullness: 0.9 + R(162, 1) * 0.2,
        calyxForm: 0.92 + R(163, 1) * 0.16,
        spacing: 0.88 + R(164, 1) * 0.24,
        hair: 0.88 + R(165, 1) * 0.24
      };
      BF.len *= flowerSig.stack;
      BF.wid *= flowerSig.fullness;
      BF.calyx *= flowerSig.calyxForm;
      BF.gap *= flowerSig.spacing;
      BF.pist *= flowerSig.hair;
      if (window.PHENO && GP) { const rs = PHENO.hidden(p, S).resin; if (rs != null) BF.frost *= [0.8, 1, 1.18, 1.36][rs]; }
      const type = hop ? 'hop' : BF.type;
      const curlFox = !hop && R(176, 1) < (BF.fox > 0.3 ? 0.35 : 0.025); // a few plants grow curly foxtails even without heat
      const tailFox = !hop && (BF.fox > 0.3 || curlFox || R(188, 1) < 0.03); // and some grow proper foxtails: long spires of stacked calyxes standing out of the cola
      const fox = hop ? 0 : clamp(Math.max(BF.fox * 0.8, curlFox ? 0.45 : 0, tailFox ? 0.5 : 0) + CARE.heat * 0.9 + CARE.burn * 0.6, 0, 1.4) * clamp((rip - 0.3) * 2, 0, 1);
      const dens0 = clamp(0.5 + 0.42 * Math.min(1.25, CARE.light) - fox * 0.15, 0.3, 1.15) * BF.tight * (p.health < 50 ? 0.85 : 1);
      let calyx = hop ? mix([150, 200, 110], [196, 190, 110], clamp(rip - 0.8, 0, 1)) : mix([132, 178, 78], [170, 168, 104], clamp(rip - 0.65, 0, 1));
      if (!hop) calyx = mix(calyx, [214, 222, 200], clamp(rip * 0.26 * BF.frost, 0, 0.34)); // trichome frost whitens the buds week by week
      const frostAmt = hop ? 0 : clamp((0.25 + rip * 0.8) * BF.frost, 0, 1.2);
      const frostK = BF.frost * (1 + Math.min(0.3, (HX.uv || 0) / 600));
      if (!hop) B.gsz = clamp(0.85 + (frostK - 1) * 0.6 + rip * 0.25, 0.8, 1.5); // resin heads swell with ripeness and the resin gene
      const hvF = hop ? 0 : clamp((frostK - 0.95) / 0.95, 0, 1) * clamp((rip - 0.35) / 0.5, 0, 1), fLv = hvF > 0.75 ? 3 : hvF > 0.45 ? 2 : hvF > 0.15 ? 1 : 0; // heavy-frost phenos: sugared white buds
      let calBase = hop ? calyx : mix([84, 124, 58], [150, 160, 96], clamp(rip - 0.75, 0, 0.5)).map((v, i) => Math.min(255, v * 1.18));
      // bud colour phenos: purple, black and red come in from mid flower (deeper with cool nights), lime turns gold late,
      // ghost and frosty are pale from the start. Each calyx takes the colour a little differently, so colas look mottled.
      const BUDC = { purple: [96, 34, 142], black: [34, 14, 44], red: [178, 44, 70], ghost: [232, 236, 214], lime: [150, 214, 56], frosty: [196, 210, 186] };
      const gcol = GP && GP.colour, CPL = !hop && CP, dyed = CPL && (gcol === 'purple' || gcol === 'black' || gcol === 'red');
      if (dyed && gcol !== 'black') { // the same gene comes out in many shades, from blue-violet to plum, orchid and magenta, or from ruby to rose and coral
        const H = gcol === 'purple' ? [[62, 44, 122], [96, 34, 142], [96, 24, 120], [128, 62, 160], [158, 24, 130]] : [[142, 30, 48], [178, 44, 70], [186, 74, 96], [184, 80, 62]], u = CPL.hue * (H.length - 1), i = Math.min(H.length - 2, Math.floor(u)); BUDC[gcol] = mix(H[i], H[i + 1], u - i); }
      const bc = !hop && BUDC[gcol];
      const ccAmt = !bc ? 0 : gcol === 'ghost' || gcol === 'frosty' ? clamp(0.25 + rip * 0.6, 0, 0.8) * (gcol === 'frosty' ? 0.45 : 1) : gcol === 'lime' ? clamp(0.3 + rip * 0.4, 0, 0.7)
        : clamp((rip - 0.32) * 1.9, 0, 1) * clamp(0.72 + CARE.cold * 0.45 + (sym.cold || 0) * 0.3, 0, 1.15) * (CPL ? CPL.bud : 1), bStyle = dyed ? CPL.bs : 0;
      if (bc) { calBase = mix(calBase, bc, ccAmt * (gcol === 'purple' || gcol === 'black' || gcol === 'red' ? 0.78 : 0.62)); if (gcol === 'lime') calBase = mix(calBase, [206, 184, 84], clamp((rip - 0.75) * 1.6, 0, 0.45)); calBase = calBase.map(v => Math.round(v / 4) * 4); }
      if (!hop) calBase = mix(calBase, [228, 232, 222], clamp(rip * 0.12 * BF.frost * (1 + Math.min(0.3, (HX.uv || 0) / 600)), 0, 0.12) + hvF * 0.05).map(v => Math.round(v / 4) * 4); // the resin coat greys the buds toward white
      const bcR = bc ? [0, 1, 2].map(i => clamp(bc[i] / Math.max(8, calBase[i]), 0.3, 2.4)) : null;
      // Under the resin a bract is a soft mid green, lighter than the leaves. The white comes from the heads standing on it, never from the skin.
      let brC = mix([92, 114, 66], [116, 122, 74], clamp(rip - 0.75, 0, 0.5));
      if (bc) brC = mix(brC, bc, clamp(ccAmt, 0, 1) * (gcol === 'ghost' ? 0.7 : gcol === 'frosty' ? 0.4 : [0.74, 0.08, 0.36, 0.1][bStyle])); if (gcol === 'lime') brC = mix(brC, [206, 184, 84], clamp((rip - 0.75) * 1.6, 0, 0.45));
      if (dead) { brC = mix(brC, [104, 84, 56], 0.75); calBase = mix(calBase, [112, 92, 62], 0.75); } // a dead plant's flower dries brown with its leaves
      brC = brC.map(v => Math.round(v / 4) * 4); if (!hop) B.tint = bc ? mix(brC, bc, 0.5 * clamp(ccAmt, 0, 1)) : brC;
      // the frostiest plants wear their resin in pale ridges over a dark skin (bandAt): 0 none .. 1 every bract outlined from across the room
      const band = hop || dead ? 0 : Math.round(clamp((frostK - 1.1) / 0.65, 0, 1) * clamp((rip - 0.35) / 0.45, 0, 1) * 4) / 4, bt = bc ? mix([1, 1, 1], bc.map(v => v / Math.max(...bc)), (dyed ? 0.56 : 0.42) * clamp(ccAmt, 0, 1)) : [1, 1, 1];
      const mk = brC.join() + '|' + Math.round(frostAmt * 10) + 'f' + fLv + 'b' + band * 4;
      const calMat = hop ? solid('calyx' + calyx.map(v => v | 0).join(), () => new T.MeshStandardMaterial({ color: col3(calyx), roughness: 0.5, vertexColors: true }))
        : INSP ? solid('budI' + mk + 'v' + Math.round(rip * 10), () => { const m = new T.MeshStandardMaterial({ color: col3(brC), roughness: 0.5, map: skinCal(fLv).t, bumpMap: skinCal(fLv).bt, bumpScale: 0.014, vertexColors: true }); m.userData.thin = 1; m.userData.veil = clamp(rip * (0.16 + (frostK - 1) * 0.4) + hvF * 0.25, 0, 1); m.userData.veil *= (1 - 0.6 * band) * (dyed ? 1 - 0.45 * clamp(ccAmt, 0, 1) : 1); m.userData.veilC = bc ? mix([0.56, 0.66, 0.36], bt.map(v => v * 0.62), clamp(ccAmt, 0, 1)) : [0.56, 0.66, 0.36]; m.userData.band = band; m.userData.bandC = bt; return m; })
        : solid('bud' + mk, () => new T.MeshPhysicalMaterial({ color: col3(mix(brC, [176, 192, 134], clamp(frostAmt * 0.34, 0, 0.42) + hvF * 0.06)), /* from across the room the heads blur into the green */ roughness: 0.6 - hvF * 0.14, map: budTex(fLv).t, bumpMap: budTex(fLv).bt, bumpScale: BH ? 0.1 : 0.3, sheen: Math.min(0.75, frostAmt * 0.55 + hvF * 0.2), sheenColor: new T.Color(0xf2f6ea), sheenRoughness: 0.45, vertexColors: true, userData: { band, bandC: bt } })); // resin sheen: a silvery rim that brightens as trichomes fill
      const coreMat = hop ? calMat : solid('bcore' + mk, () => new T.MeshStandardMaterial({ color: col3(brC), roughness: 0.95, map: coreTex().t, bumpMap: coreTex().bt, bumpScale: 0.12, vertexColors: true })); // the dark heart of the cola, seen only down the gaps between clusters
      const CALG = INSP ? calHi : HI ? calMid : calLo, MG = INSP ? foldHi : HI ? foldMid : FAR > 2 ? foldFar : foldLo, CORE = FAR > 1 ? coreFar : coreMid;
      // which bract shapes this plant grows. Its genes give it one kind of calyx (CFORM), so its bracts look like each other and unlike the next plant's: a few shapes of that kind, one of
      // them the favourite, and on some plants a few of a second kind (CX2). cPick draws a shape: k is how likely it stands open
      const CXP = !hop && window.PHENO && PHENO.calyxForm ? PHENO.calyxForm(p) : { k: 'classic' }, CX = CFORM[CXP.k] || CFORM.classic, CX2 = CXP.k2 && CFORM[CXP.k2] || null,
        // an odd kind rarely takes over the whole flower: sh of the bracts wear it, the rest are of the everyday kind CXP.b (PHENO.calyxForm). The cluster as a whole sits between the two
        shr = CXP.b && CFORM[CXP.b] ? clamp(CXP.sh, 0, 1) : 1, CXB = shr < 1 ? CFORM[CXP.b] : CX, sF = Object.assign({}, CF0, CX), eF = Object.assign({}, CF0, CXB), round = sF.up < 0.5, cF = {}, cT = L => L.reduce((a, v) => a + MG[v].index.count, 0) / L.length, cK = F => cT(F.c) * (1 - F.k) + (F.o.length ? cT(F.o) * F.k : 0);
      for (const k in CF0) cF[k] = lerp(eF[k], sF[k], shr); const cost = hop ? 1 : cF.n * lerp(cK(CXB), cK(CX), shr) / cT([0, 1, 5]); // cost: triangles per cluster against the usual kind, so a dear shape doesn't make a dear plant
      if (!INSP) { cF.n = Math.min(cF.n, 1.1); cF.sz = Math.max(cF.sz, round && shr > 0.6 ? 1.1 : 0.86); } // across the room a fine grain only has to look finer
      const own = CX.c.concat(CXP.k === 'classic' && rip > 0.75 ? [2] : [], [CX.c[Math.floor(R(170, 1) * CX.c.length) % CX.c.length]]), ownB = CXB === CX ? own : CXB.c.concat([CXB.c[Math.floor(R(170, 2) * CXB.c.length) % CXB.c.length]]), cPick = (F, L, u, k) => { k = F.o.length ? clamp(k, 0, 0.88) : 0; return u < k ? F.o[Math.floor(u / k * 0.9999 * F.o.length)] : L[Math.floor((u - k) / (1 - k) * 0.9999 * L.length)]; };
      const lipK = CX.k * (0.75 + R(174, 1) * 0.5), plump = 0.86 + R(175, 1) * 0.3, slimL = 0.92 + R(186, 1) * 0.18, lipB = CXB === CX ? lipK : CXB.k * (0.75 + R(174, 1) * 0.5), mPick = u => cPick(CXB, ownB, u, 0), bPick = (u, k) => cPick(CX, own, u, k), ePick = (u, k) => cPick(CXB, ownB, u, k);
      const lipVar = new T.Matrix4(); // each bract also grows a little bent and flattened its own way, so two of one shape never match
      // Inspect: every bract and bud leaf is handed to the frost field (Frost), which stands resin heads on it as the camera comes near
      const amb = clamp((rip - 0.88) / 0.45, 0, 0.7), age = new T.Vector3(clamp((rip - 0.55) / 0.45, 0, 1) * 0.9 + amb, amb, clamp((rip - 1.05) / 0.5, 0, 0.5)), headN = clamp(0.25 + rip * 0.9, 0, 1.1) * clamp(0.55 + frostK * 0.45, 0.6, 1.5) * (1 + hvF * 0.3);
      const frost = INSP && !hop && !dead && rip > 0.08 && !(DRY && DRY.length) ? (B.frost = new Frost(B.gsz, age, clamp((rip - 0.05) * 1.9, 0.06, 1) * clamp(0.35 + frostK * 0.6, 0.45, 1), band, bt)) : null;
      const foxStyle = curlFox ? 3 : Math.floor(R(172, 1) * 3); // 0 stacked tower, 1 twisted rope, 2 open plume, 3 curls: the spire bends over like a horn and its bracts curl with it
      const hairK = /pink|magenta|purple|red/.test(BF.pistCol || '') && !dead ? 0.35 + R(177, 1) * 0.35 : 0; // some plants grow pink, red or violet hairs among the orange ones
      const pist = mix([248, 244, 230], BF.pistRGB, clamp((rip - 0.45) * 1.7, 0, 1));
      const pistMat = solid('pistW', () => new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, vertexColors: true }));
      const pistNew = mix([250, 248, 236], BF.pistRGB, 0.15); // foxtail spires keep pushing fresh white hairs
      const pistNewMat = solid('pist' + pistNew.map(v => v | 0).join(), () => new T.MeshStandardMaterial({ color: col3(pistNew), roughness: 0.6, vertexColors: true }));
      const leafBase = window.RENDER ? RENDER.leafColor(S, p, 1, true) : M.leafColor;
      const budWay = CPL && !dead && window.LEAFPAINT ? (() => { const r = clamp((flP - 0.4) * 2.2, 0, 1), lf = CPL.own ? CPL.leaf : 0, k = Math.round(clamp(r * Math.max(lf * tnMix, dyed ? CPL.bud * (CPL.own ? 0.6 : 0.42) : 0), 0, 1) * 5) / 5, l = CPL.fall > 0.6 && flP > 0.85 ? 0.25 : 0; return k > 0.15 ? { W: CPL.own ? WAY : LEAFPAINT.combo(gcol === 'red' ? 'wine' : gcol === 'black' ? 'ink' : 'violet', CPL.sd, CPL.parts), k, l } : null; })() : null;
      let sugarCol = mix(mix(leafBase, [52, 92, 40], 0.7), [196, 214, 180], clamp((0.02 + rip * 0.08) * frostK, 0, 0.14 + hvF * 0.1)); // dark sugar leaves, dusted with resin (the resin heads are painted on, so the leaf stays green underneath)
      let sugarTip = mix(leafBase, [178, 176, 84], clamp(rip - 0.75, 0, 0.35)); // tips yellow as harvest nears
      if (bc && !budWay && gcol !== 'frosty' && gcol !== 'lime') { const dk = gcol === 'ghost' ? bc : bc.map(v => v * 0.7); sugarCol = mix(sugarCol, dk, ccAmt * 0.6).map(v => Math.round(v / 6) * 6); sugarTip = mix(sugarTip, dk, ccAmt * 0.45).map(v => Math.round(v / 6) * 6); }
      const tr = p.train || {};
      const rN = (t, k, j) => {
        const q = R(96, j * 131 + k);
        switch (type) {
          case 'chunky': return (1 - t * 0.3) * (0.9 + q * 0.2);
          case 'golf': return (0.8 + q * 0.3) * (1 - t * 0.15);
          case 'tower': return (1.12 - t * 0.78) * (k % 2 ? 0.84 : 1.06);
          case 'popcorn': return (0.42 + q * 0.45) * (1 - t * 0.25);
          case 'fox': return (0.85 - t * 0.45) * (0.88 + q * 0.24);
          case 'hop': return 1;
          default: return (1 - t * 0.6) * (0.92 + q * 0.16);
        }
      };
      const elongOf = type === 'spear' || type === 'fox' ? 1.35 : type === 'tower' ? 0.85 : type === 'hop' ? 1.5 : type === 'chunky' ? 1.15 : 1;
      // pass 1: lay out every cola's nugs
      const topY = HD ? Math.max(1, ...tips.map(t => t.c.getPoint(1).y)) : H; // a hand-shaped canopy is measured against its own top: a side shoot brought up level with it gets the same light
      const mainsN = p.train && (p.train.scrog || HD) ? tips.filter(t => t.main).length : 0; // SCROG tops share the screen: shorter colas
      const colas = tips.map((tp, j) => {
        const tip = tp.c.getPoint(1), low = clamp(tip.y / topY, 0, 1);
        const w = tp.main ? HD ? 0.6 + 0.4 * low : 1 : HD ? clamp(0.2 + low * low * 0.7, 0.25, 0.92) : clamp(1 - tp.frac * 1.1, 0.25, 0.75);
        const larf = tp.main || hop ? 0 : clamp((0.62 - low) * 1.8, 0, 1) * (tr.lollipop ? 0.25 : 1) * (CARE.light < 0.85 ? 1.3 : 0.85);
        const dens = clamp(dens0 * (1 - larf * 0.5), 0.25, 1.2);
        const len = clamp(Math.pow(share / tips.length, 0.42) * 7.5 * w * (tp.main ? (mainsN >= 6 ? 1.0 : 1.5) : 1) * (p.stage === 'stretch' ? 0.4 : 1), 1.5, H * (mainsN >= 6 ? 0.26 : 0.45)) * (hop ? 0.5 : BF.len * (1 + fox * 0.12));
        let wid = clamp(len * 0.5, 1.8, 11) * (tp.main && !hop ? 1.1 : 1) * (hop ? 1.2 : BF.wid * (0.72 + 0.28 * dens) * (1 - larf * 0.25));
        if (!hop && wid > 7) wid = 7 + (wid - 7) * 0.45; // even a fat cola is hardly wider than a hand
        const cal = clamp(wid * 0.058, 0.17, 0.34) * BF.calyx * (0.92 + 0.3 * clamp(rip - 0.55, 0, 0.6) * BF.swell);
        const gap = hop ? 2 : BF.gap * (1.25 - dens * 0.3) * (1 + larf * 0.6);
        const dir = tp.c.getTangent(1).lerp(UP, 0.7).normalize();
        const side0 = new T.Vector3().crossVectors(dir, V(0, 0, 1)); if (side0.lengthSq() < 1e-4) side0.set(1, 0, 0); side0.normalize();
        const side1 = new T.Vector3().crossVectors(dir, side0).normalize();
        const base = tip.clone().addScaledVector(dir, -len * 0.85);
        const cLen = tp.c.getLength(), tipDir = tp.c.getTangent(1).lerp(UP, 0.55).normalize();
        const along = (cy) => { // position and heading at distance cy above the cola base
          const back = len * 0.85 - cy;
          if (back <= 0) return { c: tip.clone().addScaledVector(tipDir, -back), d: tipDir.clone() };
          const u = clamp(1 - back / Math.max(1, cLen), 0, 1), P = tp.c.getPointAt(u), dd = tp.c.getTangentAt(u).lerp(UP, 0.35 + 0.3 * u).normalize();
          if (cy < 0) return { c: P, d: dd, u }; // bud sites down the branch sit on the branch itself, never on a straight line out in the air
          if (back > cLen) P.addScaledVector(tp.c.getTangent(0), -(back - cLen));
          return { c: P.lerp(base.clone().addScaledVector(dir, cy), 0.35 * clamp(cy / Math.max(0.5, len * 0.3), 0, 1)), d: dd.lerp(dir, 0.4).normalize(), u }; // the cola's foot grows out of the branch tip
        };
        const nugs = []; let s = 0, est = 0;
        for (let k = 0; k < 40 && s < len; k++) {
          const t = s / len, r = Math.max(cal * 1.6, rN(t, k, j) * wid * 0.5), e = elongOf * (0.92 + R(97, j * 77 + k) * 0.16);
          const cy = s + r * e; if (k > 0 && cy > len + r * 0.4) break;
          const jit = type === 'popcorn' || larf > 0.4 ? r * 0.7 : r * 0.12, ja = R(98, j * 53 + k) * TAU;
          const at = along(cy), c = at.c.addScaledVector(side0, Math.cos(ja) * jit).addScaledVector(side1, Math.sin(ja) * jit);
          const n = Math.max(5, Math.round(4 * Math.PI * r * r * Math.pow(e, 0.6) / (cal * cal * 2.4) * (0.55 + dens * 0.5) * (hop ? 0.7 : 1)));
          nugs.push({ t, r, e, c, n, d: at.d, cy }); est += n;
          s = cy + r * e * (2 * gap - 1);
        }
        // a tapered crown on top, so colas end in a point instead of a ball
        if (!hop && type !== 'popcorn' && type !== 'golf' && nugs.length) {
          const lt = nugs[nugs.length - 1], r = Math.max(cal * 1.4, lt.r * 0.52), e = elongOf * 1.3, cy = lt.cy + lt.r * lt.e * 0.8 + r * e * 0.5, at = along(cy);
          const n = Math.max(5, Math.round(4 * Math.PI * r * r * Math.pow(e, 0.6) / (cal * cal * 2.4) * (0.55 + dens * 0.5)));
          nugs.push({ t: 1, r, e, c: at.c, n, d: at.d, cy, crown: true }); est += n;
        }
        // side lobes: smaller calyx clusters bulging out of each nug on a spiral, which breaks up the round
        // silhouette into a lumpy, stacked cola the way real buds grow
        const sats = [];
        if (!hop && type !== 'popcorn') nugs.forEach((ng, k) => {
          if (ng.crown || ng.r < cal * 2.2) return;
          const nS = Math.round((type === 'chunky' || type === 'tower' ? 2.6 : type === 'golf' ? 1.2 : 1.8) * (0.6 + R(140, j * 17 + k) * 0.8) * (0.6 + dens * 0.45));
          for (let q = 0; q < nS; q++) {
            const sid = j * 131 + k * 7 + q, az = k * 2.39996 + q * TAU / Math.max(1, nS) + R(141, sid) * 0.9, radial = side0.clone().applyAxisAngle(ng.d, az);
            const r = ng.r * (0.4 + R(142, sid) * 0.22), e = ng.e * (0.8 + R(143, sid) * 0.25);
            const c = ng.c.clone().addScaledVector(radial, ng.r * (0.58 + R(144, sid) * 0.12)).addScaledVector(ng.d, (R(145, sid) - 0.45) * ng.r * ng.e * 0.8);
            const n = Math.max(5, Math.round(4 * Math.PI * r * r * Math.pow(e, 0.6) / (cal * cal * 2.4) * (0.5 + dens * 0.5) * 0.7));
            sats.push({ t: ng.t, r, e, c, n, d: radial.clone().multiplyScalar(0.35).add(ng.d).normalize(), sat: true, par: ng }); est += n;
          }
        });
        // bud sites further down the branch: smaller nugs at the nodes below the cola, so flowers run down the
        // stem the way they do on a real plant instead of one bud perched on a bare stick
        if (!hop && nugs.length) {
          const step = Math.max(cal * 7, len * 0.26) * (1 + larf * 0.4), nb = Math.min(4, Math.floor(cLen * 0.75 / step));
          for (let m = 0; m < nb; m++) {
            const cy = -step * (m + 0.8 + R(135, j * 7 + m) * 0.3), sz = (0.42 - m * 0.07) * (0.75 + R(136, j * 7 + m) * 0.5);
            if (sz < 0.12) break;
            const r = Math.max(cal * 1.7, wid * 0.5 * sz), at = along(cy), ja = R(137, j * 5 + m) * TAU;
            if (at.u < 0.12) break; // no further down than the branch reaches
            const c = at.c.addScaledVector(side0, Math.cos(ja) * r * 0.3).addScaledVector(side1, Math.sin(ja) * r * 0.3);
            const n = Math.max(5, Math.round(4 * Math.PI * r * r / (cal * cal * 2.4) * (0.5 + dens * 0.4)));
            nugs.unshift({ t: 0, r, e: 0.95, c, n, d: at.d, site: true }); est += n;
          }
        }
        nugs.forEach((ng, k) => { ng.pv = nugs[k - 1]; ng.nx = nugs[k + 1]; });
        sats.forEach(sg => { sg.pv = sg.par; sg.nx = null; });
        return { tp, j, len, wid, cal, gap, dir, side0, base, nugs: nugs.concat(sats), est, larf, dens, top: tip };
      });
      B.colas = colas.map(c => { const n = c.nugs.find(q => q.crown) || c.nugs[0]; return { c: (n ? n.c.clone().addScaledVector(n.d, n.r * n.e + 0.6) : c.top).toArray(), d: c.dir.toArray(), w: c.wid, l: c.len, main: !!c.tp.main }; }); // where the flowers are, for the film camera
      const total = colas.reduce((a, c) => a + c.est, 0), budget = (INSP ? (LOWMEM ? 9000 : 17000) : BH ? (LOWMEM ? 2600 : 3400) : 900) * (INSP ? clamp(Math.sqrt(total / 9000), 1, LOWMEM ? 1.5 : 2.2) : ROOM_BUDGET_SCALE), kS = Math.min(1, budget / Math.max(1, total)), cScale = Math.min(1.2, 1 / Math.sqrt(kS));
      // pass 2: build them
      if (hop) colas.forEach(cl => { // hop cones: papery scales shingled over a round heart
        const { j, side0, nugs } = cl, cal0 = cl.cal * cScale * (INSP ? (COARSE_DEVICE ? 0.78 : 0.74) : 1), cal = cal0 * FC.cal, last = nugs[nugs.length - 1];
        if (last) B.add('stem', stemMat, null, tube([cl.tp.c.getPointAt(clamp(1 - cl.len / Math.max(1, cl.tp.c.getLength()), 0, 0.9)), ...nugs.map(n => n.c)], Math.max(0.12, cal0 * 0.55), Math.max(0.06, cal0 * 0.25), 5), ID, [0.95, 1, 0.92]);
        nugs.forEach((ng, k) => {
          const dir = ng.d, ck = 0.8 * (0.94 + R(131, j * 19 + k) * 0.12), core = basis(ng.c, dir, side0, 1, 1); core.scale(V(ng.r * ck, ng.r * ng.e * ck, ng.r * ck * (0.9 + R(132, j + k) * 0.2)));
          B.add('core', coreMat, null, sphere, core, [0.44 + R(133, k) * 0.06, 0.47, 0.42]);
          const prev = ng.pv, next = ng.nx, nCal = Math.max(5, Math.round(ng.n * kS * 1.35 / (FC.cal * FC.cal))), nCl = Math.max(2, Math.round(nCal / 3.2), Math.round(4 * ng.r * ng.r * Math.pow(ng.e, 0.6) / ((INSP ? 1.05 : 1.25) * cal * cal) * (0.82 + R(155, j * 17 + k) * 0.36))), ph = R(91, j * 17 + k) * TAU;
          for (let q = 0; q < nCl; q++) {
            const id0 = j * 7919 + k * 613 + q * 11, id = id0 * 7, y = clamp(1 - 2 * (q + 0.2 + R(110, id0) * 0.6) / nCl, -1, 1), rad = Math.sqrt(Math.max(0, 1 - y * y)), az = q * 2.39996 + ph + (R(111, id0) - 0.5) * 1.3, radial = side0.clone().applyAxisAngle(dir, az);
            const bulge = (0.88 + R(112, id0) * 0.24 + 0.1 * Math.sin(az * 2 + y * 3 + k)) * 0.94, Cc = ng.c.clone().addScaledVector(radial, rad * ng.r * bulge * 0.88).addScaledVector(dir, y * ng.r * ng.e * bulge * 0.88);
            if (prev && Cc.distanceTo(prev.c) < prev.r * Math.max(1, prev.e * 0.8) * 0.85) continue; // buried in the one below
            if (next && Cc.distanceTo(next.c) < next.r * Math.max(1, next.e * 0.8) * 0.85) continue;
            const out = radial.clone().multiplyScalar(rad).addScaledVector(dir, y / ng.e).normalize(), tng = new T.Vector3().crossVectors(out, dir); if (tng.lengthSq() < 1e-4) tng.copy(side0); tng.normalize();
            const r = cal * (0.7 + R(114, id0) * 0.85), a = (R(115, id) - 0.5) * 0.8;
            const C = Cc.clone().addScaledVector(tng, Math.sin(a) * r * 0.85).addScaledVector(dir, (Math.cos(a) - 0.6) * r * 0.5 + (R(117, id) - 0.5) * r * 0.4), bd = out.clone().multiplyScalar(0.35 + R(118, id) * 0.65).addScaledVector(dir, 0.72 + R(119, id) * 0.45).addScaledVector(tng, Math.sin(a) * 0.45).normalize();
            const m = basis(C, bd, out, 1, 1); m.scale(V(r * 1.5, r * 1.2, r * 0.45));
            const v = (0.76 + R(89, id) * 0.34) * (0.8 + 0.2 * bulge) * 1.06, hueY = (R(92, id) - 0.5) * 0.14;
            B.add('calyx', calMat, null, lowSphere, m, [v * (1 + hueY), v * (1 - Math.abs(hueY) * 0.3), v * (0.92 - hueY * 0.5)]);
          }
        });
      });
      else flowerColas();
      function flowerColas() {
        // A cannabis cola is a stack of flower clusters round a stem. Each cluster is a little pinecone of five to nine bracts, upright in the
        // middle and leaning out round the edge, with dark gaps between one cluster and the next. Bud leaves push out from under the clusters,
        // and the stigmas come in tufts from their tops. The nugs from pass 1 only set the outline the clusters sit on.
        const lin3 = c => c.map(x => Math.pow(x / 255, 2.2)), grow = 0.72 + 0.28 * clamp(rip / 0.55, 0, 1);
        const pureOf = id => bcR && !bStyle ? clamp(ccAmt, 0, 1) * (R(123, id) * 0.9 - 0.35) : 0; // each cluster wears the bud colour a little more or less than its neighbours
        // the dye on one bract, against the colour the whole flower already has: how much at its foot and at its tip. Style 1 keeps the feet green and dips the tips, 2 colours some clusters and leaves others
        // tips take a second shade of their own. Style 3 is the other way round: coloured feet, green tips
        const BC2 = dyed ? mix(bc, [[96, 34, 142], [158, 24, 130], [128, 62, 160], [178, 44, 70], [62, 44, 122], [34, 14, 44], [186, 74, 96]][Math.floor(CPL.hue2 * 6.999)], gcol === 'black' ? 0.45 : 0.75) : null, rOf = c => [0, 1, 2].map(i => clamp(Math.pow(c[i] / Math.max(10, brC[i]), 2.2), 0.06, 3.2)), dyT = dyed ? rOf(BC2) : null;
        const dyR = dyed ? [0, 1, 2].map(i => clamp(Math.pow(bc[i] / Math.max(10, brC[i]), 2.2), 0.06, 3.2)) : null, dyA = clamp(ccAmt, 0, 1);
        const dye = (c, id, bi) => { if (!dyR) return c; const cu = R(123, id), a = bStyle === 0 ? [0, 0.6 * R(125, bi)] : bStyle === 3 ? [0.9, 0.1 + 0.3 * cu] : bStyle === 1 ? [0.3 * cu, 0.75 + 0.25 * R(125, bi)] : (x => [x * 0.75, x])(clamp((cu - 0.38) * 5, 0, 1) * (0.75 + 0.25 * R(125, bi))); return c.map((x, q) => x * (1 + ((q < 3 ? dyR : dyT)[q % 3] - 1) * a[q < 3 ? 0 : 1] * dyA)); };
        const sizeOf = cl => clamp(cl.wid * 0.075, 0.34, 0.62) * clamp(clamp(BF.calyx, 0.75, 1.3) * cF.sz, 0.6, Math.max(1.2, clamp(BF.calyx, 0.75, 1.3))) * grow; // a real bract is five to seven millimetres long however big the cola: a bigger cola has more of them
        const perNug = (ng, bl, cl) => Math.max(ng.sat ? 2 : 3, Math.round(4 * Math.PI * ng.r * ng.r * Math.pow(ng.e, 0.6) / (Math.PI * bl * bl * 0.56) * (0.62 + 0.4 * cl.dens) * (ng.sat ? 0.85 : 1)));
        let want = 0; colas.forEach(cl => cl.nugs.forEach(ng => { want += perNug(ng, sizeOf(cl), cl) * 5.5 * Math.max(1, cost) * (1 + (tailFox ? fox * 0.36 * (3 + fox * 5) * (INSP ? 2.3 : 1.6) / 8 : 0)); })); // foxtails count too
        const cap = INSP ? (LOWMEM ? 11000 : COARSE_DEVICE ? 27000 : 52000) : (BH ? (LOWMEM ? 3600 : 5200) : 1800) * ROOM_BUDGET_SCALE, over = want * (1 / (FC.br * FC.br)) / cap;
        const up = clamp(Math.sqrt(over), 1, INSP ? (COARSE_DEVICE && round ? clamp(1.6 + (over - 20) / 150 * shr, 1.6, 1.8) : 1.6) /* a rolled bract is dear: the bushiest plants grow fewer, bigger ones on a phone */ : 2.6), thin = clamp(cap / Math.max(1, want / (FC.br * FC.br) / (up * up)), 0.3, 1); // over budget: fewer, bigger bracts first, then fewer per cluster
        // in early flower the tips are little brushes: a dense ball of cream stigmas with hardly a bract to be seen
        const brushOf = ng => clamp(1.15 - rip * 2.2, 0, 1) * (ng.crown ? 1 : ng.site ? 0.7 : ng.t > 0.6 ? 0.8 : 0.35);
        const leafD = (bigger => bigger * bigger)(up * FC.br * Math.min(1, cF.sz)); // fewer, larger clusters: more of them carry a leaf, so the cola keeps its leaves
        const budF = []; let lead = false, outG = MG, inG = foldLo; // outG, inG: meshes for the bracts outside and deep in the cola. The round kinds are dear, so only the three biggest colas get them at their finest
        const bestC = new Set(colas.filter(c => c.tp.main).sort((a, b) => b.wid * b.len - a.wid * a.len).slice(0, 3));
        // budF: bud leaves waiting for their resin until they lie still; lead: a main cola: its stigmas get the smoothest curves and their fuzz
        colas.forEach(cl => {
          lead = !!cl.tp.main; const rnd = INSP && round, best = lead && bestC.has(cl); outG = !rnd || best ? MG : lead && !COARSE_DEVICE ? foldIn : foldMid; inG = !INSP ? MG : foldLo; const { j, side0, nugs } = cl, bl = sizeOf(cl) * up * FC.br, main = nugs.filter(n => !n.site && !n.sat), sats = nugs.filter(n => n.sat);
          const airy = clamp((0.92 - cl.dens) / 0.5 + cl.larf * 0.5, 0, 1); // 0 rock-hard .. 1 open, larfy flowers
          if (main.length) B.add('stem', stemMat, null, tube([cl.tp.c.getPointAt(clamp(1 - cl.len / Math.max(1, cl.tp.c.getLength()), 0, 0.9)), ...main.map(n => n.c)], Math.max(0.12, bl * 0.16), Math.max(0.06, bl * 0.08), 5), ID, [0.8, 0.86, 0.76]);
          nugs.forEach((ng, k) => {
            const dir = ng.d, key = j * 64 + (k >> 1), ck = 0.4 - airy * 0.12, core = basis(ng.c, dir, side0, 1, 1); core.scale(V(ng.r * ck, ng.r * ng.e * ck, ng.r * ck));
            if (!INSP && ng.r > bl * 1.1) B.add('core', coreMat, null, CORE[(j + k) % 3], core, [0.3, 0.33, 0.23]);
            if (ng.site && CST && (BH || R(149, j * 13 + k) < 0.5)) { // a bud site down the branch sits in a leaf axil: a small fan leaf on its stalk below it
              const az = R(156, j * 13 + k) * TAU, o = side0.clone().applyAxisAngle(dir, az), ld = o.clone().multiplyScalar(0.8).addScaledVector(UP, 0.35).normalize();
              leafAt(ng.c.clone().addScaledVector(dir, -ng.r * ng.e * 0.75).addScaledVector(o, ng.r * 0.2), ld, clamp(cl.wid, 4, 8) * (0.55 + R(157, j * 13 + k) * 0.5), R(158, j * 13 + k) < 0.5 ? 1 : 2, 0.85, false);
            }
            // single bracts deep between the clusters, so a gap shows more flower in the shade and never the bare heart
            if (!ng.sat && ng.r > bl * 1.1) for (let q = 0, n = Math.round(4 * Math.PI * ng.r * ng.r * Math.pow(ng.e, 0.6) * (INSP ? 0.6 : 0.34) / (bl * bl * 0.9) * thin); q < n; q++) {
              const id = 40009 + j * 7919 + k * 613 + q, y = 1 - 2 * (q + 0.5) / n, rad = Math.sqrt(1 - y * y), radial = side0.clone().applyAxisAngle(dir, q * 2.39996 + R(131, id)), o = radial.clone().multiplyScalar(rad).addScaledVector(dir, y / ng.e).normalize(), d = o.clone().multiplyScalar(0.7).addScaledVector(dir, 0.7).normalize(), len = bl * (1.3 + R(132, id) * 0.5), v = mPick(R(133, id));
              const m = basis(ng.c.clone().addScaledVector(radial, rad * ng.r * 0.42).addScaledVector(dir, y * ng.r * ng.e * 0.5), d, o, 1, 1), t = 0.5 + R(134, id) * 0.16, pu = pureOf(id); m.scale(V(len, len, len));
              B.add('calyx', calMat, null, inG[v], m, [t, t, t * 0.9].map((x, i) => bcR ? x * clamp(1 + (bcR[i] - 1) * pu, 0.3, 1.8) : x));
              if (frost) frost.add('i' + v, inG[v], skinPoints, m, len, 1.5 * len * len * headN, 0.4, id);
            }
            const nC = Math.max(ng.sat ? 2 : 3, Math.round(perNug(ng, bl, cl))), ph = R(91, j * 17 + k) * TAU;
            for (let q = 0; q < nC; q++) {
              const id = j * 7919 + k * 613 + q * 11, y = ng.crown && q === 0 ? 1 : clamp(1 - 2 * (q + 0.15 + R(110, id) * 0.7) / nC, -1, 1), rad = Math.sqrt(Math.max(0, 1 - y * y)), az = q * 2.39996 + ph + (R(111, id) - 0.5) * 0.8;
              if (airy > 0.15 && R(130, id) < airy * 0.3) continue; // open gaps in airy flowers
              const radial = side0.clone().applyAxisAngle(dir, az), bulge = 0.66 + R(112, id) * 0.34, P = ng.c.clone().addScaledVector(radial, rad * ng.r * bulge).addScaledVector(dir, y * ng.r * ng.e * bulge);
              const inside = o => o && P.distanceTo(o.c) < o.r * Math.max(1, o.e * 0.8) * 0.72; if (inside(ng.pv) || inside(ng.nx) || (!ng.sat && sats.some(o => P.distanceTo(o.c) < o.r * Math.max(1, o.e * 0.8) * 0.5))) continue; // buried in its neighbour
              const out = radial.clone().multiplyScalar(rad).addScaledVector(dir, y / ng.e).normalize(), ax = out.clone().multiplyScalar(0.95).addScaledVector(dir, upOf(id, ng.crown && q === 0) + (R(113, id) - 0.5) * 0.5).addScaledVector(side0.clone().applyAxisAngle(dir, az + 1.57), (R(103, id) - 0.5) * 0.7).normalize();
              const top = ng.crown && q === 0, spire = fox > 0.1 && ng.t > 0.15 && y > -0.2 && R(102, id) < fox * (curlFox ? 0.42 : tailFox ? 0.4 : 0.3) * (0.5 + ng.t);
              cluster({ P: P.addScaledVector(ax, -bl * 0.45), brush: brushOf(ng), ax, out, bl: bl * (0.78 + 0.62 * Math.min(1, Math.pow(cF.len * cF.wid * cF.sz, -2)) * R(114, id) * R(114, id) * (round ? 1 - 0.5 * shr : 1)), id, key, airy, top, spire, dir });
              // bud leaves
              const foot = clamp(1 - ng.t * 3.5, 0, 1), dl = leafD * (BF.l2c * 0.8 + airy * 0.4 + cl.larf * 0.5) * (0.7 + 0.6 * (1 - Math.abs(y))) * (1 + foot);
              if (!top && R(99, id) < clamp(0.075 * dl, 0, 0.5)) budLeaf(P, dir, out, bl, id, key, ng, false, cl.wid * (1 + foot * 0.5)); // a long one, reaching well past the flower
              else if (!top && R(98, id) < clamp(0.32 * dl, 0.08, 0.6)) budLeaf(P, dir, out, bl, id, key, ng, true, 0); // a short one, only its tip showing between the bracts
            }
          });
        });
        if (LY) colas.forEach((cl, j) => { const bl = sizeOf(cl) * up * FC.br; for (const n of cl.nugs) LY.egg(n.c, n.d, n.r * 0.8 + bl * (INSP ? 0.35 : 0.8), n.e, j); });
        layLeaves(); for (const f of budF) frost.add(f.key, f.g, f.pts, f.at, f.L, f.area, 1.08, f.fid, 1, f.k);
        if (frost) for (const f of fanLf) { // the nearer the foot of a leaflet sits to the flower, the thicker its resin; a leaf out on its own stalk stays green
          let gap = 1e9; for (const cl of colas) { if (cl.nugs[0] && cl.nugs[0].c.distanceTo(f.O) > cl.len + cl.wid + 12) continue; for (const n of cl.nugs) gap = Math.min(gap, n.c.distanceTo(f.O) - n.r); }
          const near = clamp(1 - gap / 4.5, 0, 1); if (near < 0.12) continue;
          f.info.still = true; frost.add('F' + f.g.uuid, f.g, leafFan, f.at, f.L, 0.1 * f.L * f.L * 2 * headN, 1.05, f.id, near, f.k); // it moves only with the plant, so the frost stays on it
        }
        // how much of one cluster wears the odd kind: some clusters hardly any, some most of it. A round kind turns the clusters that carry it to face you
        function oddOf(id, top) { return shr >= 1 ? 1 : clamp(Math.max(shr * lerp(0.15 + 2.1 * Math.pow(R(191, id), 1.25), 1, sm01((shr - 0.5) / 0.35)), top ? shr * 1.5 : 0), 0, 0.92); }
        function upOf(id, top) { return round ? lerp(eF.up, sF.up, clamp(oddOf(id, top) * 1.8, 0, 1)) : cF.up; }
        function cluster({ P, brush, ax, out, bl, id, key, airy, top, spire, dir }) {
          let nB = Math.round((5.5 + R(120, id) * 4 - airy * 1.5) * cF.n * Math.max(0.55, thin) * (rip < 0.25 ? 0.7 : 1)); if (FAR > 2) nB = Math.min(nB, 5); if (nB < 3) nB = 3; if (spire) nB += Math.round((3 + fox * 5) * (tailFox && FAR < 3 ? (INSP ? 1.7 : 1.2) + R(189, id) * (INSP ? 1.3 : 0.8) : 1));
          const s0 = new T.Vector3().crossVectors(ax, out); if (s0.lengthSq() < 1e-4) s0.crossVectors(ax, V(0, 0, 1)); if (s0.lengthSq() < 1e-4) s0.set(1, 0, 0); s0.normalize();
          const ph = R(121, id) * TAU, H1 = bl * (spire ? (foxStyle === 3 ? 0.25 : 0.28) * nB : 0.8 * cF.h), odd = oddOf(id, top), themeO = bPick(R(156, id), lipK), themeE = ePick(R(156, id), lipB), mouths = [], ownSt = [], pu = pureOf(id), v0 = 0.86 + R(89, id) * 0.28, hu = (R(92, id) - 0.5) * 0.14, cold = bc ? 0 : Math.min(1, ((sym.cold || 0) * 0.4 + CARE.cold * 0.12) * (0.65 + R(123, id) * 0.7));
          const curl = spire && foxStyle === 3, lean1 = spire ? [0.4, 0.5, 0.95, 0.62][foxStyle] : 0.68 + airy * 0.4 + cF.ln, step = spire && foxStyle === 1 ? Math.PI * 0.5 + 0.35 : 2.39996; let apex = null;
          // a curly spire's stem: it leaves the cola straight, then winds over to one side. cAt(f): where it is and which way it heads, f 0 foot .. 1 tip
          const cA = curl ? (1.1 + R(178, id) * 1.7) : 0, cS = curl ? s0.clone().applyAxisAngle(ax, R(179, id) * TAU) : null, cT = curl ? (R(180, id) - 0.5) * 1.6 : 0, cPts = [];
          if (curl) { const Q = P.clone(), D = ax.clone(), S0 = cS.clone(); for (let i = 0; i <= 12; i++) { cPts.push([Q.clone(), D.clone()]); Q.addScaledVector(D, H1 / 12); S0.applyAxisAngle(ax, cT / 12); D.applyAxisAngle(S0, cA * (0.3 + 1.4 * i / 12) / 12).normalize(); } }
          const cAt = f => { const x = clamp(f, 0, 1) * 12, i = Math.min(11, Math.floor(x)); return [cPts[i][0].clone().lerp(cPts[i + 1][0], x - i), cPts[i][1].clone().lerp(cPts[i + 1][1], x - i).normalize()]; };
          if (spire && INSP && nB > 6) B.add('stem', stemMat, null, tube(curl ? cPts.filter((_, i) => i % 3 === 0).map(x => x[0]) : [P, P.clone().addScaledVector(ax, H1 * 0.5), P.clone().addScaledVector(ax, H1 * 0.97)], Math.max(0.05, bl * 0.1), bl * 0.05, 4), ID, [0.8, 0.86, 0.76]); // the thin stem its bracts sit on
          for (let i = 0; i < nB; i++) { // from the tip down
            const bi = id * 23 + i, l = nB > 1 ? i / (nB - 1) : 0, a = ph + i * step + (R(115, bi) - 0.5) * 0.5, st = curl ? cAt(Math.pow(1 - l, 0.9)) : null, axl = st ? st[1] : ax, rd = s0.clone().applyAxisAngle(ax, a); if (st) rd.addScaledVector(axl, -rd.dot(axl)).normalize(); const facing = rd.dot(out);
            if (!spire && l > 0.3 && facing < -0.62) continue; // it would point straight into the cola
            const alt = CX2 && R(187, bi) < 0.08, wear = !alt && R(190, bi) < odd * lerp(1.25 - 0.5 * l, 1.08, sm01((odd - 0.5) / 0.35)), kF = wear ? sF : eF, v = curl && R(155, bi) < (wear && shr < 1 ? 0.35 : 0.8) ? CURL0 + Math.floor(R(154, bi) * 2.999) : alt ? cPick(CX2, CX2.c, R(154, bi), CX2.k) : R(155, bi) < 0.22 ? (wear ? themeO : themeE) : wear ? bPick(R(154, bi), lipK * (1.25 - 0.5 * l)) : ePick(R(154, bi), lipB * (1.25 - 0.5 * l)), geo = (wear ? outG : MG)[v], open = !!geo.userData.mouth; // an open one leans out and turns its mouth to the light
            const lean = 0.1 + lean1 * Math.pow(l, 0.75) * (0.85 + R(116, bi) * 0.3) + (open && !spire ? 0.1 + R(160, bi) * 0.3 : 0), len = 1.2 * bl * (spire ? curl ? 0.62 + 0.42 * l : 0.72 : 0.72 + 0.34 * Math.sin(Math.PI * (0.25 + l * 0.6))) * (0.76 + 0.42 * Math.pow(R(117, bi), 1.4) + 0.06) * (shr < 1 ? kF.len * kF.sz / cF.sz * (wear ? 0.86 : 1) : cF.len) * slimL;
            const d = axl.clone().multiplyScalar(Math.cos(lean)).addScaledVector(rd, Math.sin(lean)).normalize(), B0 = (st ? st[0] : P.clone().addScaledVector(ax, H1 * Math.pow(1 - l, 0.9))).addScaledVector(rd, bl * 0.14 * Math.sqrt(l));
            const roll = (R(118, bi) - 0.5) * (open ? 0.7 : 1.1 * kF.roll), face = rd.clone().applyAxisAngle(d, roll), seedy = BR && BR.sd > 0 && seedAge > 4 && R(150, bi) < BR.sd * 0.4 ? 1 + clamp((seedAge - 4) / 24, 0, 1) * 0.28 : 1; // a bract swelling round a seed
            const w = len * kF.wid * (0.74 + R(122, bi) * 0.34) * plump * flowerSig.calyxForm * (1 - airy * 0.12) * seedy, m = basis(B0, d, face, 1, 1); m.scale(V(w, len, w * (0.82 + R(157, bi) * 0.32)));
            m.multiply(lipVar.set(1, (R(158, bi) - 0.5) * 0.42, 0, 0, 0, 1, 0, 0, 0, (R(159, bi) - 0.42) * 0.36, 1, 0, 0, 0, 0, 1));
            if (wear && round && INSP && open && facing > -0.1 && R(193, bi) < 0.14 * BF.pist) ownSt.push({ p: V(...geo.userData.mouth).applyMatrix4(m), d: d.clone().addScaledVector(face, 0.3).normalize(), i: bi });
            else if (open && facing > -0.25) mouths.push({ p: V(...geo.userData.mouth).applyMatrix4(m), d: d.clone().addScaledVector(face, 0.45).normalize() });
            // deeper in the cluster and on the side against the cola it is dark; tips and outer faces catch the light
            const shade = clamp(0.7 + 0.35 * Math.max(0, facing + (1 - l)), 0.6, 1), vv = v0 * (0.9 + R(119, bi) * 0.2) * shade;
            let c = [vv * (1 + hu + cold * 0.12), vv * (1 - Math.abs(hu) * 0.3) * (1 - cold * 0.5), vv * (0.9 - hu * 0.5) * (1 + cold * 0.3)]; if (bcR) c = c.map((x, q) => x * clamp(1 + (bcR[q] - 1) * pu, 0.3, 1.8));
            const tp = 0.9 + R(174, bi) * 0.3; c = [c[0] * (INSP ? 0.6 : 0.72), c[1] * (INSP ? 0.68 : 0.79), c[2] * (INSP ? 0.54 : 0.66), c[0] * tp * 1.3, c[1] * tp * 1.24, c[2] * tp * 1.04]; c = dye(c, id, bi);
            B.add('calyx', calMat, null, geo, m, c); if (!apex) apex = { B0, d, len };
            if (LY && INSP && facing > -0.3 && !(DRY && DRY.length)) { LY.ball(B0.clone().addScaledVector(d, len * 0.38), w * 0.34, out); LY.ball(B0.clone().addScaledVector(d, len * 0.78), w * 0.17, out); }
            if (frost) frost.add((geo === MG[v] ? 'b' : 'c') + v, geo, skinPoints, m, len, 1.5 * len * len * headN, 0.35 + 0.65 * shade, bi);
            else if (!INSP && rip > 0.2) for (let q = 0, n = Math.round(rip * (BH ? 1.1 : 0.6) * FC.br * FC.br * frostK * (1 + hvF) * Math.min(1.4, bl * bl * 1.6) * (0.6 + R(58, bi) * 0.8)); q < n; q++) { // glinting heads, each on a corner of this very mesh so none hides inside it
              const gp = geo.attributes.position, gn = geo.attributes.normal, gi = bi * 9 + q; let vi = Math.floor(R(94, gi) * gp.count) % gp.count; for (let t = 0; t < 3 && gn.getZ(vi) < -0.15; t++) vi = Math.floor(R(57 + t, gi) * gp.count) % gp.count;
              B.dot(V(gp.getX(vi) + gn.getX(vi) * 0.025, gp.getY(vi) + gn.getY(vi) * 0.025, gp.getZ(vi) + gn.getZ(vi) * 0.025).applyMatrix4(m), mix([0.56, 0.62, 0.48], [0.62, 0.5, 0.32], clamp((rip - 0.85) * 2, 0, 0.6) * R(59, gi)));
            }
            if (seedy > 1.15 && seedAge > 24 && R(151, bi) < 0.12) { // the seed splits its bract: grey-brown, half in and half out
              const sm = solid('seedB', () => new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, vertexColors: true })), sg = basis(B0.clone().addScaledVector(d, len * 0.62).addScaledVector(face, w * 0.2), d.clone().addScaledVector(face, 0.5).normalize(), face, 1, 1);
              sg.scale(V(len * 0.15, len * 0.22, len * 0.14)); B.add('seedB', sm, null, CALG[bi % 4], sg, lin3(mix([150, 132, 104], [92, 74, 58], R(152, bi))));
            }
            if (BR && (p.hermie || BR.rev) && rip > 0.25 && R(153, bi) < (BR.rev ? 0.05 : 0.02)) { // nanners: bare yellow anthers poking out of the buds
              const nm = solid('nanner', () => new T.MeshStandardMaterial({ color: col3([226, 210, 112]), roughness: 0.5, vertexColors: true })), a0 = B0.clone().addScaledVector(d, len * 0.7), a1 = a0.clone().addScaledVector(face, len * 0.35).addScaledVector(d, len * 0.2);
              B.add('nanner', nm, null, tube([a0, a1, a1.clone().addScaledVector(face, len * 0.2).addScaledVector(dir, -len * 0.12)], len * 0.09, len * 0.05, 5), ID, [1, 1, 0.95]);
            }
          }
          for (const o of ownSt) for (let h = 0; h < 2; h++) stigma(o.p, o.d.clone().addScaledVector(s0, h ? 0.35 : -0.35).normalize(), bl * 0.8, R(192, o.i + h) > clamp((rip - 0.3) * 1.5, 0, 0.8), o.i * 5 + h + 7, key, spire); // an odd bract is awake too: a pair of hairs out of its own mouth
          // stigmas: a tuft from the top of some clusters, a stray pair from others
          const early = clamp(1 - rip / 0.5, 0, 1), tuft = top || curl || R(93, id) < clamp((0.54 + early * 0.4) * BF.pist + brush, 0.12, 0.97), n = tuft ? Math.round((3 + R(94, id) * 4 + (top ? 2 : 0) + brush * 8) * (INSP ? 1 : FAR > 2 ? 0.4 : FAR > 1 ? 0.6 : 0.8) * Math.sqrt(BF.pist)) : R(95, id) < 0.45 * BF.pist ? 2 : 0;
          for (let h = 0; h < n; h++) {
            const hid = id * 17 + h, a = ph + h * 2.1 + R(128, hid) * 1.2, rd = s0.clone().applyAxisAngle(ax, a), off = tuft ? 0.1 + R(129, hid) * 0.16 : 0.24;
            const fresh = R(124, hid) > clamp((rip - 0.3) * 1.7 + (BR && seedAge > 3 ? BR.sd * 0.8 : 0), 0, top ? 0.6 : 0.86); // pollinated stigmas shrivel within days
            const mo = mouths.length && h % 6 < 4 ? mouths[(h >> 1) % mouths.length] : null; // pairs come out of the open mouths first, the rest from the top of the cluster
            if (mo) stigma(mo.p, mo.d.clone().addScaledVector(rd, (R(127, hid) - 0.5) * 0.7).normalize(), bl * (0.9 + brush * 0.45), fresh, hid, key, spire);
            else { const e = curl ? cAt(1 - 0.9 * R(181, hid) * (h ? 1 : 0)) : null, ea = e ? e[1] : ax; stigma((e ? e[0] : P.clone().addScaledVector(ax, H1)).addScaledVector(ea, bl * (tuft ? 0.42 : 0.2)).addScaledVector(rd, bl * off), ea.clone().multiplyScalar(0.8).addScaledVector(out, 0.35).addScaledVector(rd, 0.3 + R(127, hid) * 0.9).normalize(), bl * (1 + brush * 0.45), fresh, hid, key, spire); }
          }
        }
        function stigma(P0, d0, bl, fresh, id, key, young) {
          if (DRY && DRY.length) return; // this round is only finding out which textures are missing
          const early = clamp(1 - rip / 0.5, 0, 1), segs = INSP ? (!lead || LOWMEM ? 5 : COARSE_DEVICE ? 8 : 11) : FAR > 2 ? 2 : FAR ? 3 : 5, late = clamp((rip - 0.4) * 2, 0, 1), L = bl * (fresh ? 1.25 : 1.6) * (0.7 + R(106, id) * 0.75) * (1 - CARE.heat * 0.2) * (young ? foxStyle === 3 ? 0.95 : 0.7 : 1), ring = young && foxStyle === 3; // curly plants: hairs in loose ringlets
          const r0 = (INSP ? bl * (fresh ? (0.04 + 0.018 * late) * (1 + early * 0.35) : 0.042) : Math.max(0.045, bl * 0.045) * FC.hair) * (0.85 + R(107, id) * 0.3), hook = ring ? 2 + R(108, id) * 2.6 : fresh ? 1.4 + late * 2.4 * R(108, id) : 0.5 + R(108, id) * 1.6, cu = new T.Vector3().crossVectors(d0, UP).applyAxisAngle(d0, R(109, id) * TAU); if (cu.lengthSq() < 1e-4) cu.set(1, 0, 0); cu.normalize();
          const pts = [P0.clone().addScaledVector(d0, -bl * 0.3), P0]; let d = d0.clone(), Q = P0;
          for (let s = 1; s <= segs; s++) { // a fresh one curls over in one smooth hook; a spent one dries kinked, every few steps in a new direction
            d.applyAxisAngle(cu, hook / segs * (fresh || ring ? 0.5 + s / segs : 1)); if (!fresh || ring) { const kk = (ring ? 0.75 : INSP ? 0.95 : 1) * Math.sqrt(8 / segs); d.x += (R(141, id * 13 + s) - 0.5) * kk; d.y += (R(142, id * 13 + s) - 0.5) * kk; d.z += (R(143, id * 13 + s) - 0.5) * kk; d.normalize(); }
            Q = Q.clone().addScaledVector(d, L / segs); pts.push(Q);
          }
          const rgb = fresh ? mix(mix([242, 234, 190], [220, 202, 128], R(125, id)), [226, 208, 116], late * (0.5 + R(125, id) * 0.5)) : mix(mix(BF.pistRGB, [158, 92, 0], 0.7 + R(125, id) * 0.3), [92, 48, 4], 0.15 + R(215, id) * 0.5), dyeH = hairK > 0 && R(217, id >> 1) < hairK, c = lin3(dyeH ? mix(rgb, BF.pistRGB, fresh ? 0.35 + 0.55 * late : 0.85) : rgb), c1 = lin3(dyeH ? mix(BF.pistRGB, [120, 50, 30], fresh ? 0 : 0.35) : fresh ? mix(rgb, BF.pistRGB, late * 0.35) : mix(rgb, [104, 52, 6], 0.35));
          B.add('pist', pistMat, null, tube(pts, r0, r0 * (fresh ? 0.35 : 0.25), 3, 0, INSP ? { a: 0.22, s: id, ov: 0.25 } : null), ID, c.concat(c1));
          if (frost && lead && !LOWMEM) for (let s = 1; s < pts.length - 1; s++) frost.fuzz(pts[s], pts[s + 1], r0 * (1 - 0.65 * s / pts.length), c.map(x => Math.min(1, x * 1.5 + 0.03)), id * 13 + s);
        }
        function budLeaf(P, dir, out, bl, id, key, ng, wrap, wid) {
          const v = Math.floor(R(160, id) * BLEAF.length) % BLEAF.length, tw = new T.Vector3().crossVectors(dir, out).normalize(), L = (wrap ? bl * (2 + R(162, id) * 1.6) : clamp(wid, 3, 10) * (0.32 + R(162, id) * 0.5)) * (0.8 + BF.l2c * 0.25) * (ng.crown ? 0.65 : 1);
          const d = out.clone().multiplyScalar(wrap ? 0.7 : 0.95).addScaledVector(dir, wrap ? 0.75 : 0.1 + R(163, id) * 0.75).addScaledVector(tw, (R(164, id) - 0.5) * (wrap ? 1.2 : 0.8)).normalize(), upv = dir.clone().addScaledVector(tw, (R(165, id) - 0.5) * 0.9); // the upper face looks up the stem
          colOver = R(166, id) < 0.7 ? sugarCol : mix(sugarCol, sugarTip, 0.4); budW = budWay;
          const g = budLeafGeo(v, FAR > 1 ? 2 : FAR || !HI || wrap ? 4 : INSP ? (COARSE_DEVICE ? 6 : 8) : 4, FAR > 2 ? 4 : FAR || !HI ? 7 : INSP ? (wrap ? 10 : COARSE_DEVICE ? 14 : 28) : 9), m = blade('bleaf', P.clone().addScaledVector(out, -bl * 0.5), d, upv, L, 1, true, 0, 0, 0, { frac: 1, kind: 'bud', still: true }, g); colOver = budW = null;
          if (m && frost) { const lg = L > 2.6; m.key = (lg ? 'L' : 'l') + v + g.userData.sx; m.pts = lg ? leafLong : leafPoints; m.area = 0.17 * L * L * 3.2 * headN; m.fid = id; m.L = L; budF.push(m); }
        }
      }
    }

    /* ---------- sex: pre-flowers at the nodes, male flower clusters, a reversed female's male flowers ---------- */
    if (BR && !dead) {
      const lin = c => c.map(x => Math.pow(x / 255, 2.2)); // vertex colours are linear
      const flMat = k => solid(k, () => new T.MeshStandardMaterial({ color: 0xffffff, roughness: k === 'msac' ? 0.58 : 0.5, side: k === 'msep' ? T.DoubleSide : T.FrontSide, vertexColors: true }));
      const sacM = flMat('msac'), sepM = flMat('msep'), antM = flMat('manther'), pedM = flMat('mped');
      const SACG = HI ? sacHi : sacLo;
      const sk0 = clamp(Math.pow(p.biomass, 0.12) / 1.9, 0.75, 1.15), sk = sk0; // flowers barely change size with the plant
      const stemC = lin(stemCol.map(v => v * 1.05));
      // pre-flowers: at the upper nodes before (or as) flowering starts
      if (BR.kind === 'canna' && M.leaf === 'palmate') if (BR.ph === 'pre' || (BR.ph === 'f' && (p.stage === 'veg' || (p.stage === 'stretch' && p.stageH < 24 * 4)))) {
        const pre = nodeSites.filter(n => n.isMain && n.fy > 0.3).sort((a, b) => b.fy - a.fy).slice(0, BR.male ? 10 : 8);
        const sk = sk0 * 1.55, prOut = n => n.P.clone().addScaledVector(n.out, n.r * 0.55 + 0.15);
        pre.forEach((n0, k) => {
          const n = Object.assign({}, n0, { P: prOut(n0) }), id = 7000 + k, d = n.out.clone().multiplyScalar(0.55).addScaledVector(UP, 0.8).normalize(), side = new T.Vector3().crossVectors(d, n.out).normalize();
          if (BR.male) { // little "balls" on short stalks: the first closed male flowers
            const nb = 1 + Math.floor(R(400, id) * 2.6);
            for (let q = 0; q < nb; q++) {
              const a = (q - (nb - 1) / 2) * 0.7 + (R(401, id * 3 + q) - 0.5) * 0.4, dd = d.clone().applyAxisAngle(n.tan, a * 0.6).addScaledVector(side, a * 0.5).normalize();
              const st = n.P.clone().addScaledVector(dd, 0.28 * sk), sz = (0.13 + R(402, id * 3 + q) * 0.05) * sk;
              B.add('mped', pedM, null, tube([n.P, n.P.clone().addScaledVector(dd, 0.14 * sk), st], 0.035, 0.028, 4), ID, stemC);
              const m = basis(st.clone().addScaledVector(dd, sz), dd, n.out, 1, 1); m.scale(V(sz * 0.82, sz, sz * 0.82));
              B.add('msac', sacM, null, SACG[(id + q) % SACG.length], m, lin(mix([118, 160, 78], [140, 172, 92], R(403, id + q))));
            }
          } else { // a single tear-drop calyx with two white hairs: the first sign of a female
            const cm = flMat('fpre'), c0 = n.P.clone().addScaledVector(d, 0.22 * sk), m = basis(n.P, d, n.out, 1, 1); m.scale(V(0.5 * sk, 0.62 * sk, 0.5 * sk));
            B.add('fpre', cm, null, (HI ? foldMid : foldLo)[k % 2], m, lin([112, 158, 72]));
            const tip = c0.clone().addScaledVector(d, 0.12 * sk);
            for (const sg of [-1, 1]) { const dd = d.clone().addScaledVector(side, sg * 0.6).normalize(); B.add('mped', pedM, null, tube([tip, tip.clone().addScaledVector(dd, 0.35 * sk).addScaledVector(UP, 0.08), tip.clone().addScaledVector(dd, 0.62 * sk).addScaledVector(n.out, 0.1)], 0.026, 0.012, 3), ID, lin([250, 248, 238])); }
          }
        });
      }
      // male flowers: loose, hanging panicles at every branch tip and clusters in the upper leaf axils
      const malePanicles = BR.male && (BR.kind === 'canna' || BR.kind === 'hops') && (BR.ph === 'sacs' || BR.ph === 'open' || BR.ph === 'spent' || (BR.kind === 'hops' && p.stage === 'flower'));
      const revK = BR.rev && p.stage === 'flower' ? clamp((tFlower - 0.12) / 0.15, 0, 1) : 0;
      if (malePanicles || revK > 0) {
        const mp = BR.male ? BR.mp : 0.3 + tFlower * 1.15, grow = clamp(mp / 0.42, 0.3, 1);
        const sites = [];
        if (BR.male) tips.forEach((tp, j) => { const tip = tp.c.getPoint(1); sites.push({ P: tip, d: tp.c.getTangent(1).lerp(UP, 0.5).normalize(), out: V(tip.x, 0, tip.z).normalize(), size: (tp.main ? 1 : 0.7) * (0.85 + R(410, j) * 0.3), term: true, j }); });
        nodeSites.forEach((n, k) => { if (BR.male ? (n.isMain ? n.fy > 0.42 : n.u > 0.3) && R(411, k) < 0.85 : (n.isMain ? n.fy > 0.55 : n.u > 0.55) && R(411, k) < 0.3) sites.push({ P: n.P, d: n.out.clone().multiplyScalar(0.7).addScaledVector(UP, 0.75).normalize(), out: n.out, size: (BR.male ? 0.5 : 0.3) * (n.isMain ? 1 : 0.8) * (0.7 + R(412, k) * 0.5), term: false, j: 50 + k }); });
        // keep the triangle count in budget: fewer flowers per cluster on big plants
        const want = sites.reduce((a, s0) => a + (s0.term ? 110 : 34) * s0.size, 0), budget = (INSP ? 3200 : HI ? (LOWMEM ? 900 : 1400) : 320) * (INSP ? 1 : ROOM_BUDGET_SCALE), fk = Math.min(1, budget / Math.max(1, want));
        const sacCol = [mix([120, 164, 80], [158, 176, 98], clamp((mp - 0.3) * 1.5, 0, 1)), [110, 150, 74]];
        const sepCol = mix([214, 214, 160], [150, 126, 78], clamp((mp - 0.95) * 2.2, 0, 1)), antCol = mix([236, 214, 120], [180, 150, 90], clamp((mp - 0.95) * 2.5, 0, 1));
        sites.forEach(s0 => {
          const L = (s0.term ? 9 : 3.2) * s0.size * grow * sk * (s0.term ? clamp(H / 90, 0.8, 1.6) : 1), j = s0.j;
          const side0 = new T.Vector3().crossVectors(s0.d, s0.out); if (side0.lengthSq() < 1e-4) side0.set(1, 0, 0); side0.normalize();
          const end = s0.P.clone().addScaledVector(s0.d, L), mid = s0.P.clone().addScaledVector(s0.d, L * 0.5).addScaledVector(s0.out, L * 0.08);
          B.add('mped', pedM, null, tube([s0.P, mid, end], s0.term ? 0.09 : 0.06, 0.035, 4), ID, stemC);
          if (s0.term && HI) { const n0 = Math.round(2 + s0.size * 2); for (let q = 0; q < n0; q++) { const az = q * 2.39996 + j, dd = side0.clone().applyAxisAngle(s0.d, az).multiplyScalar(0.8).addScaledVector(s0.d, 0.5).normalize(); leafAt(s0.P.clone().addScaledVector(s0.d, L * (0.25 + q / n0 * 0.6)), dd, leafSz * 0.32, q % 2 ? 1 : 2, 1, true); } } // small leaves mixed into the flower spray
          const nR = Math.max(2, Math.round((s0.term ? 11 : 4) * Math.sqrt(s0.size) * (0.8 + R(413, j) * 0.4)));
          for (let q = 0; q < nR; q++) {
            const rid = j * 31 + q, t = s0.term ? 0.12 + 0.88 * (q / Math.max(1, nR - 1)) : 0.3 + 0.7 * (q / Math.max(1, nR - 1));
            const base = s0.P.clone().lerp(end, t), az = q * 2.39996 + R(414, rid) * 0.8 + j;
            const rad = side0.clone().applyAxisAngle(s0.d, az), rl = (0.5 + R(415, rid) * 0.9) * (s0.term ? 1.1 - t * 0.5 : 0.8) * grow * sk;
            const r1 = base.clone().addScaledVector(rad, rl * 0.7).addScaledVector(s0.d, rl * 0.35), r2 = r1.clone().addScaledVector(rad, rl * 0.4).addScaledVector(UP, -rl * 0.25);
            B.add('mped', pedM, null, tube([base, r1, r2], 0.035, 0.022, 3), ID, stemC);
            const nF = Math.max(2, Math.round((5 + R(416, rid) * 7) * fk * (s0.term ? 1 : 0.85)));
            for (let f = 0; f < nF; f++) {
              const fid = rid * 13 + f, ft = nF > 1 ? f / (nF - 1) : 1, at = r1.clone().lerp(r2, ft * 0.9);
              const pa = az + (R(417, fid) - 0.5) * 2.4, pd = side0.clone().applyAxisAngle(s0.d, pa).multiplyScalar(0.55).addScaledVector(UP, -0.85 + R(418, fid) * 0.4).normalize(); // pedicels nod under the weight of the flower
              const pl = (0.22 + R(419, fid) * 0.22) * sk, fp = at.clone().addScaledVector(pd, pl);
              const fo = 0.43 + R(420, fid) * 0.42 - (1 - t) * 0.06 + ft * 0.04; // each flower opens on its own day over about three weeks, lower ones first
              if (mp > fo + 0.55 && R(421, fid) < 0.8) { B.add('mped', pedM, null, tube([at, at.clone().addScaledVector(pd, pl * 0.5)], 0.02, 0.015, 3), ID, lin([150, 140, 90])); continue; } // dropped after shedding
              B.add('mped', pedM, null, tube([at, at.clone().addScaledVector(pd, pl * 0.6).addScaledVector(UP, 0.03), fp], 0.022, 0.018, 3), ID, stemC);
              const sz = (0.16 + R(422, fid) * 0.06) * sk, pdU = pd.clone(), sideF = new T.Vector3().crossVectors(pdU, UP); if (sideF.lengthSq() < 1e-4) sideF.set(1, 0, 0); sideF.normalize();
              const open = clamp((mp - fo) / 0.07, 0, 1) * (mp > fo + 0.45 ? 0.85 : 1);
              if (open < 0.35 || !HI && open < 0.7) { // closed bead, swelling and paling toward opening
                const m = basis(fp.clone().addScaledVector(pd, sz * 0.95), pd, sideF, 1, 1), sw = 0.78 + open * 0.3;
                m.scale(V(sz * sw, sz * (1 + open * 0.15), sz * sw * 0.94));
                B.add('msac', sacM, null, SACG[fid % SACG.length], m, lin(mix(sacCol[0], sacCol[1], R(423, fid) * 0.5).map(v => v * (0.92 + R(424, fid) * 0.14))));
                continue;
              }
              // open flower: five pale sepals peel back, five anthers dangle on fine filaments and shed pollen
              const cen = fp.clone().addScaledVector(pd, sz * 0.25), back = pd.clone().negate();
              for (let e = 0; e < 5; e++) {
                const ea = e / 5 * TAU + R(425, fid) * 1.2, rr = sideF.clone().applyAxisAngle(pd, ea);
                const sd = rr.clone().multiplyScalar(0.55 + open * 0.35).addScaledVector(pd, 0.65 - open * 0.75).addScaledVector(back, open * 0.25).normalize();
                B.add('msep', sepM, null, sepalG[open > 0.8 ? 1 : 0], basis(cen, sd, rr.clone().addScaledVector(pd, -1).normalize(), sz * 2.1, 1), lin(sepCol.map(v => v * (0.92 + R(426, fid * 5 + e) * 0.12))));
              }
              for (let e = 0; e < 5; e++) {
                const ea = (e + 0.5) / 5 * TAU + R(427, fid) * 0.8, rr = sideF.clone().applyAxisAngle(pd, ea);
                const fl = sz * (0.9 + R(428, fid * 5 + e) * 0.6), hang = rr.clone().multiplyScalar(0.28).addScaledVector(UP, -1).normalize();
                const a0 = cen.clone().addScaledVector(rr, sz * 0.15), a1 = a0.clone().addScaledVector(hang, fl);
                B.add('mped', pedM, null, tube([a0, a0.clone().addScaledVector(pd, fl * 0.4).addScaledVector(hang, fl * 0.3), a1], 0.012, 0.01, 3), ID, lin([226, 220, 186]));
                const am = basis(a1.clone().addScaledVector(hang, sz * 0.55), hang, rr, 1, 1); am.scale(V(sz * 0.32, sz * 0.62, sz * 0.24));
                B.add('manther', antM, null, antherG, am, lin(antCol.map(v => v * (0.94 + R(429, fid * 5 + e) * 0.1))));
                if (BR.ph !== 'spent' && R(430, fid * 5 + e) < 0.55 * (INSP ? 1 : 0.5)) for (let d0 = 0; d0 < (INSP ? 3 : 1); d0++) { // pollen dust on and below the anthers
                  const dp = a1.clone().addScaledVector(hang, sz * (0.6 + R(431, fid * 9 + e + d0) * 1.8)).add(V((R(432, fid + d0 * 7 + e) - 0.5) * sz * 2, -R(433, fid + e + d0) * sz * 3, (R(434, fid * 3 + e + d0) - 0.5) * sz * 2));
                  B.dot(dp, [1, 0.9, 0.45]);
                }
              }
            }
          }
        });
      }
    }
    const SPR = (() => { // sprays of small flowers on a stalk: separate-sex plants and herb flower spikes share it
      const lin = c => c.map(x => Math.pow(x / 255, 2.2));
      const flMat = k => solid(k, () => new T.MeshStandardMaterial({ color: 0xffffff, roughness: k === 'msac' ? 0.58 : 0.5, side: k === 'msep' ? T.DoubleSide : T.FrontSide, vertexColors: true }));
      const sacM = flMat('msac'), sepM = flMat('msep'), antM = flMat('manther'), pedM = flMat('mped'), SACG = HI ? sacHi : sacLo, stemC = lin(stemCol.map(v => v * 1.05));
      /* ---------- the other separate-sex plants ---------- */
      // one spray of small flowers along a stalk: closed beads and open five-petal flowers, pendant or upright
      const spray = (P0, d, L, o) => {
        const side0 = new T.Vector3().crossVectors(d, Math.abs(d.y) > 0.9 ? V(1, 0, 0) : UP).normalize();
        const pts = o.pendant ? [P0, P0.clone().addScaledVector(d, L * 0.25).addScaledVector(UP, L * 0.05), P0.clone().addScaledVector(d, L * 0.45).addScaledVector(UP, -L * 0.35), P0.clone().addScaledVector(d, L * 0.5).addScaledVector(UP, -L * 0.95)]
          : [P0, P0.clone().addScaledVector(d, L * 0.5), P0.clone().addScaledVector(d, L)];
        const cv = new T.CatmullRomCurve3(pts);
        B.add('mped', pedM, null, tube(cv.getPoints(o.pendant ? 14 : 6), o.r || 0.08, (o.r || 0.08) * 0.5, 5), ID, stemC);
        for (let c = 0; c < o.n; c++) {
          const cid = o.id * 97 + c, t = o.from + (1 - o.from) * (o.n > 1 ? c / (o.n - 1) : 1), C = cv.getPointAt(Math.min(1, t)), tg = cv.getTangentAt(Math.min(1, t));
          const nf = Math.max(1, Math.round(o.per * (0.7 + R(450, cid) * 0.6)));
          for (let q = 0; q < nf; q++) {
            const fid = cid * 11 + q, az = q * 2.39996 + R(451, fid), rad = side0.clone().applyAxisAngle(tg, az);
            const pd = rad.clone().multiplyScalar(0.8).addScaledVector(o.pendant ? UP : tg, o.pendant ? -0.5 : 0.4).normalize(), sz = o.sz * (0.8 + R(452, fid) * 0.4);
            const at = C.clone().addScaledVector(rad, sz * 0.4), fp = at.clone().addScaledVector(pd, sz * o.ped);
            if (o.ped > 0.3) B.add('mped', pedM, null, tube([at, fp], 0.02 * o.sz / 0.2, 0.015 * o.sz / 0.2, 3), ID, stemC);
            const open = o.open > 0 && R(453, fid) < o.open;
            if (!open) { const m = basis(fp.clone().addScaledVector(pd, sz * o.el * 0.9), pd, rad, 1, 1); m.scale(V(sz * 0.8, sz * o.el, sz * 0.8)); B.add('msac', sacM, null, SACG[fid % SACG.length], m, lin(mix(o.bud, o.bud2 || o.bud, R(454, fid)))); continue; }
            const tubeL = sz * o.el * 1.2, cen = fp.clone().addScaledVector(pd, tubeL); // a short corolla tube, then five petals opening flat
            const tm = basis(fp.clone().addScaledVector(pd, tubeL * 0.5), pd, rad, 1, 1); tm.scale(V(sz * 0.45, tubeL * 0.55, sz * 0.45)); B.add('msac', sacM, null, SACG[fid % SACG.length], tm, lin(o.petal));
            for (let e = 0; e < 5; e++) { const rr = rad.clone().applyAxisAngle(pd, e / 5 * TAU + R(455, fid)), sd = rr.clone().multiplyScalar(0.9).addScaledVector(pd, 0.35).normalize(); B.add('msep', sepM, null, sepalG[0], basis(cen, sd, pd.clone().negate(), sz * o.pet, 1.3), lin(o.petal.map(v => v * (0.93 + R(456, fid * 5 + e) * 0.1)))); }
            if (o.anther) for (let e = 0; e < (HI ? 4 : 2); e++) { const am = basis(cen.clone().addScaledVector(pd, sz * 0.25), pd, rad, 1, 1); am.scale(V(sz * 0.12, sz * 0.3, sz * 0.12)); B.add('manther', antM, null, antherG, am, lin(o.anther)); if (R(457, fid + e) < 0.4) B.dot(cen.clone().add(V((R(458, fid + e) - 0.5) * sz, -sz * (0.5 + R(459, fid + e)), (R(460, fid + e) - 0.5) * sz)), [1, 0.9, 0.5]); }
          }
        }
      };
      return spray;
    })();
    if (BR && !dead) {
      const lin = c => c.map(x => Math.pow(x / 255, 2.2));
      const flMat = k => solid(k, () => new T.MeshStandardMaterial({ color: 0xffffff, roughness: k === 'msac' ? 0.58 : 0.5, side: k === 'msep' ? T.DoubleSide : T.FrontSide, vertexColors: true }));
      const sacM = flMat('msac'), sepM = flMat('msep'), antM = flMat('manther'), pedM = flMat('mped'), SACG = HI ? sacHi : sacLo, stemC = lin(stemCol.map(v => v * 1.05));
      /* ---------- the other separate-sex plants ---------- */
      const spray = SPR;
      if (BR.kind === 'papaya' && (p.stage === 'flower' || p.stage === 'fruit') && BR.male) {
        // male papaya: long, dangling flower stalks from the leaf bases under the crown, clusters of creamy trumpets at the ends
        const crownY = H * 0.55, n = 5 + Math.floor(R(470, 1) * 4), L = clamp(H * 0.38, 14, 80);
        for (let k = 0; k < n; k++) { const az = k * 2.39996 + R(471, k), d = V(Math.cos(az), 0, Math.sin(az)), P0 = V(d.x * 1.4, crownY - 1.5 - k * 0.9, d.z * 1.4); spray(P0, d, L * (0.7 + R(472, k) * 0.5), { id: k, pendant: true, n: 5 + Math.floor(R(473, k) * 4), from: 0.55, per: 4, sz: 0.55, el: 1.6, ped: 0.4, open: 0.55, bud: [214, 222, 170], bud2: [180, 204, 140], petal: [246, 242, 220], pet: 2.2, anther: [236, 200, 90], r: 0.18 }); }
      }
      if (BR.kind === 'rambutan' && BR.male && (p.stage === 'flower' || p.stage === 'fruit')) {
        // male rambutan: upright panicles of tiny greenish-yellow flowers at the branch ends
        tips.filter(tp => tp.c.getPoint(1).y > H * 0.35).slice(0, 40).forEach((tp, j) => { const tip = tp.c.getPoint(1); spray(tip, tp.c.getTangent(1).lerp(UP, 0.6).normalize(), 6 + R(474, j) * 5, { id: j, n: 7, from: 0.15, per: 6, sz: 0.14, el: 1, ped: 0.5, open: 0.6, bud: [170, 186, 110], petal: [214, 210, 140], pet: 1.4, anther: [232, 214, 120], r: 0.07 }); });
      }
      if (BR.kind === 'spinach' && p.stage === 'bolt') {
        // spinach: males carry tassels of tiny yellow-green pollen flowers up the stalk tops; females hold tight green clusters in the leaf axils
        const base = H * 0.55, top = base + clamp(p.stageH / 24 * 2.2, 8, 46), steps = 6 + Math.round(R(475, 1) * 3); // the seed stalk climbs out of the head
        B.add('mped', pedM, null, tube([V(0, base * 0.4, 0), V(0.3, (base + top) / 2, -0.2), V(0, top, 0)], 0.5, 0.2, 6), ID, lin(stemCol));
        for (let k = 0; k < steps; k++) {
          const y = base + (top - base) * (0.12 + 0.88 * k / (steps - 1)), az = k * 2.39996, d = V(Math.cos(az), 0.4, Math.sin(az)).normalize(), P0 = V(Math.cos(az) * 0.3, y, Math.sin(az) * 0.3);
          if (HI) { const lm = basis(P0, d.clone().lerp(UP, 0.2).normalize(), UP, 6 - 3 * k / steps, 2.6 - 1.2 * k / steps); B.add('mped', pedM, null, sepalG[1], lm, lin([58, 112, 52])); } // small stalk leaves
          if (BR.male) spray(P0, d.clone().lerp(UP, 0.55).normalize(), 3 + (k / steps) * 3, { id: k, n: 5, from: 0.2, per: 8, sz: 0.18, el: 1, ped: 0.25, open: clamp((BR.mp - 0.35) * 1.4, 0, 0.8), bud: [150, 180, 92], petal: [200, 204, 120], pet: 1.1, anther: [232, 214, 110], r: 0.06 });
          else spray(P0, d, 0.8, { id: k, n: 2, from: 0.5, per: 9, sz: 0.24, el: 0.9, ped: 0.1, open: 0, bud: [86, 140, 64], bud2: [110, 156, 76], r: 0.05 });
        }
        if (BR.male) spray(V(0, top, 0), UP, 6, { id: 99, n: 7, from: 0.1, per: 9, sz: 0.18, el: 1, ped: 0.25, open: clamp((BR.mp - 0.35) * 1.4, 0, 0.8), bud: [150, 180, 92], petal: [200, 204, 120], pet: 1.1, anther: [232, 214, 110], r: 0.08 });
      }
    }
    if (blooming && S.lifecycle === 'fruiting' && M.fruit) {
      const PD = /^pepper/.test(S.id) && GP && GP.pod ? GP.pod : null; // this chilli's own pod genes
      const F = PD ? Object.assign({}, M.fruit, { shape: 'pod', size: PD.L, color: PD.ripe, unripe: PD.un }) : GP && GP.fx && GP.fx.L ? Object.assign({}, M.fruit, { size: GP.fx.L, color: GP.fx.ripe }) : GP && GP.fruitCol ? Object.assign({}, M.fruit, { color: GP.fruitCol }) : M.fruit, fruiting = p.stage === 'fruit'; if (fruiting && p.ripe > 0.45 && Array.isArray(F.color)) B.tint = F.color;
      const unitG = PD ? clamp(0.3 * Math.pow(PD.L, 3) * PD.W * PD.W * (1 - PD.RD * 0.3), 0.25, 400) : clamp(0.35 * Math.pow(F.size, 2.3), 0.4, 2500);
      const daisyLike = F.shape === 'daisy' || F.shape === 'spikelet';
      const podCap = PD ? Math.round((unitG > 100 ? 6 : unitG > 25 ? 14 : 30) * (PD.cluster ? 1.6 : 1)) : 0;
      const podSet = PD && fruiting ? Math.round(podCap * (PD.pods || 1) * clamp(p.nodes / 22, 0.35, 1) * clamp((p.stageH / 24 + 4) / 24, 0, 1) * clamp(p.health / 90, 0.4, 1)) : 0; // a chilli sets most of its pods in the first three weeks, long before they gain their full weight
      const count = BR && BR.male ? 0 : daisyLike ? (LK.stalk && LK.habit === 'clump' ? clamp(tips.length, 3, HI ? (LOWMEM ? 48 : 90) : LOWMEM ? 20 : 36) : clamp(Math.round(tips.length * (fruiting ? 1.2 + Math.min(1, p.ripe || 0) * 0.8 : 0.8)), 3, HI ? 36 : 16)) : fruiting ? clamp(Math.max(podSet, Math.round(p.yieldMass * S.yield.fresh / unitG)), 1, PD ? podCap : F.size > 12 ? 4 : F.size > 6 ? 8 : F.size < 2 && GP && GP.fx ? 70 : 30) : Math.min(10, 3 + tips.length);
      const hangs = !/daisy|spikelet|capsule/.test(F.shape);
      const flowerCol = PD ? PD.flw : S.id.includes('tomato') ? [242, 212, 60] : S.family === 'Cucurbitaceae' ? [244, 196, 48] : S.id.includes('eggplant') ? [169, 139, 214] : [244, 242, 234];
      const branches = tips.filter(t => !t.trunk), pool = branches.length ? branches : tips;
      let DPOOL = null;
      // fruiting sites: nodes along branches (or the stem on a single-stem plant)
      const site = (i, minY) => {
        const trunk = S.family === 'Cucurbitaceae' && tips.find(x => x.trunk);
        const tp = trunk || pool[i % pool.length];
        let t = trunk ? 0.3 + ((i * 0.618 + 0.2) % 1) * 0.55 : tp.trunk ? 0.4 + R(14, i) * 0.5 : 0.45 + R(14, i) * 0.5;
        let P = tp.c.getPoint(t);
        if (P.y < minY) { t = 0.95; P = tp.c.getPoint(t); } // hang high enough to clear the soil
        const tan = tp.c.getTangent(t);
        let out = V(P.x, 0, P.z); if (trunk || out.lengthSq() < 0.5) out = V(Math.cos(i * 2.4), 0, Math.sin(i * 2.4)); out.normalize();
        return { P, tan, out, tp };
      };
      const truss = S.id.includes('tomato') && fruiting;
      const perTruss = truss ? clamp(Math.round((F.size > 5 ? 2 + R(30, 1) * 2 : 7 + R(30, 1) * 5) * ((FM.fruit && FM.fruit.truss) || 1)), 2, F.size > 5 ? 9 : 14) : 1; // v1.45: cherry trusses carry about 7 to 12 fruit // beefsteaks set two to four per truss
      const FF = FM.fruit || { spread: 0.2, irreg: 0.3, truss: 1, curl: 0.3, lean: 0, ripen: 1 };
      const tom = S.id.includes('tomato'), pep = /^pepper/.test(S.id), beef = tom && F.size > 5, SK = skinKind(S, F), straw = F.shape === 'berry', cuc = S.family === 'Cucurbitaceae';
      const scarMat = (k, c) => solid(k, () => new T.MeshStandardMaterial({ color: col3(c), roughness: 0.95, vertexColors: true }));
      const podNV = HI ? (LOWMEM ? 8 : 12) : 5, podBase = Math.floor(R(261, 0) * 6) * 20, podV = i => podBase + Math.floor(R(263, i) * podNV); // which individual shape this pod grew into
      const podAt = (Ctop, i, size, rip, up) => {
        const own = fruiting && i % 5 === 0 && i / 5 < CAPS.NPICK ? CAPS.podPick(p, i / 5) : null, PD = own ? own.P : GP.pod; // the six pods you can pick, cut and test hang here as they are
        if (own) size = up ? size * own.size : Math.max(Math.min(size, size * own.size), Math.min(size * own.size, (Ctop.y - 1.5) / 2.1)); else size *= 1 + (R(260, i) - 0.5) * 2 * FF.spread * 0.6; // no two pods the same size
        const rbw = PD.rainbow && fruiting ? R(288, i) : -1, rp = rbw >= 0 ? clamp(rbw * 1.15 * Math.min(1, rip + 0.3), 0, 1) : fruiting ? rip : 0.04;
        let c = podCol(PD, rp, rbw >= 0);
        if (MU.has('striped') && fruiting && rp > 0.6 && i % 2) c = mix(c, [250, 190, 50], 0.45);
        const stc = PD.striped ? (rp < 0.55 ? [226, 220, 160] : rp < 0.85 ? mix(c, [236, 196, 70], 0.55) : PD.ripe2) : PD.varieg && rp < 0.78 ? [228, 222, 168] : null;
        const sk = podSkin(PD), v = own ? own.v : podV(i);
        const key = 'fruitpod' + sk + c.map(v => (v / 8) | 0).join() + (stc ? 's' + stc.map(v => (v / 12) | 0).join() + (i % 2) : '');
        const fmat = solid(key, () => { const t = skinTex(sk); if (stc) { const st = stripeTex(c, stc, i % 2); return new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: t.rough, clearcoat: t.cc, clearcoatRoughness: 0.15, map: st, bumpMap: t.bt, bumpScale: t.bs * (HI ? 1 : 1.6), vertexColors: true, side: T.DoubleSide, shadowSide: T.BackSide }); } return new T.MeshPhysicalMaterial({ color: col3(c), roughness: t.rough, clearcoat: t.cc, clearcoatRoughness: 0.15, map: t.t, bumpMap: t.bt, bumpScale: t.bs * (HI ? 1 : 1.6), vertexColors: true, side: T.DoubleSide, shadowSide: T.BackSide }); });
        const g = podGeo(PD, v), fat = 1 + (R(268, i) - 0.5) * 0.3 * (0.5 + (PD.IR == null ? 0.5 : PD.IR)); // some pods fill out, some stay slim
        const rot = new T.Matrix4().makeRotationFromEuler(new T.Euler((up ? Math.PI : 0) + (R(20, i) - 0.5) * (up ? 0.5 : 0.45), R(21, i) * TAU, (R(22, i) - 0.5) * 0.45));
        const bod = FR3 && FAR < 3 ? FR3.prof(g) : null, w = bod ? Math.max(...bod.r) * fat : PD.W, box = { P: Ctop, d: V(0, -1, 0).applyMatrix4(rot).normalize(), s: size, w, l: bod ? bod.h * bod.n : 2.1 };
        box.go = () => { // drawn once the pods have pushed each other aside
        const lift = MU.has('fasciated') && i < 2 ? 1.5 : 1, m = rot.clone().scale(V(size * lift * fat, size, size * lift * fat)); m.setPosition(Ctop);
        const br = 1, tb = [br * (0.96 + R(264, i) * 0.08), br * (0.96 + R(265, i) * 0.08), br * (0.96 + R(266, i) * 0.06)];
        B.add(key, fmat, null, g, m, stc ? tb : podTint(c, podCol2(PD, rp, c, rbw >= 0), tb));
        if (MU.has('conjoined') && i % 5 === 1) { const m2 = m.clone(); m2.setPosition(Ctop.clone().add(V(size * PD.W * 1.3, -size * 0.1, 0))); B.add(key, fmat, null, g, m2, [0.95, 0.95, 0.95]); }
        const cc = podCalCol(PD, fruiting ? rp : 0, c), ck = 'pcalyx' + cc.map(v => (v / 16) | 0).join(), cm = solid(ck, () => new T.MeshStandardMaterial({ color: col3(cc), roughness: 0.55, side: T.DoubleSide, vertexColors: true }));
        B.add(ck, cm, null, podCal(PD, v), m, fruiting && rip > 0.95 ? [0.96, 0.9, 0.74] : [1, 1.02, 0.95]);
        if (!fruiting || up || FAR > 1) return;
        if ((p.ber || 0) > 0.05 && PD.TIP < 0.4 && R(267, i) < p.ber * 1.6) B.add('ber', scarMat('ber', [44, 30, 20]), null, podPatch(PD, v, 0.9, R(269, i) * TAU, 0.09 + R(287, i) * 0.08, 1.3 + R(287, i), 0.012), m, [1, 1, 1]); // blossom-end rot: a sunken leathery patch at the tip
        if (PD.W > 0.3 && PD.TIP < 0.35 && PD.W < 0.6 && CARE.swing > 0.3 && R(281, i) < CARE.swing * 0.8) { // corking: fine tan stretch marks on jalapeño-type pods
          const ckm = scarMat('cork', [170, 140, 96]);
          for (let k = 0; k < 5 + Math.floor(R(282, i) * 8); k++) B.add('cork', ckm, null, podPatch(PD, v, 0.2 + R(283, i * 7 + k) * 0.6, R(284, i * 7 + k) * TAU, 0.05 + R(285, i * 7 + k) * 0.07, 0.03, 0.008), m, [1, 1, 1]);
        }
        if (CARE.burn > 0.45 && R(272, i) < (CARE.burn - 0.4) * 0.6) B.add('scald', scarMat('pscald', [214, 196, 150]), null, podPatch(PD, v, 0.4 + R(274, i) * 0.2, R(273, i) * TAU, 0.13, 0.42, 0.008), m, [1, 1, 1]);
        };
        return box;
      };
      const fruitAt = (Ctop, i, size, rip) => {
        size *= 1 + (R(260, i) - 0.5) * 2 * FF.spread; // no two fruits the same size
        let c = fruitColor(F, fruiting ? rip : 0.05);
        if (MU.has('striped') && fruiting && rip > 0.6 && i % 2) c = mix(c, [250, 190, 50], 0.5);
        const fas = MU.has('fasciated') && i < 2, twin = MU.has('conjoined') && i % 5 === 1;
        const key = 'fruit' + SK + c.map(v => (v / 8) | 0).join();
        const fmat = solid(key, () => { const sk = skinTex(SK); return new T.MeshPhysicalMaterial({ color: col3(c), roughness: sk.rough, clearcoat: sk.cc, clearcoatRoughness: 0.18, map: sk.t, bumpMap: sk.bt, bumpScale: sk.bs * (HI ? 1 : 1.6), vertexColors: true }); });
        const irr = (beef ? 0.35 + FF.irreg * 0.65 : tom ? FF.irreg * 0.35 : straw ? 0.15 + FF.irreg * 0.4 : FF.irreg * 0.6) * (0.6 + R(261, i) * 0.8) + (tom && CARE.cold > 0.25 ? CARE.cold * 0.5 : 0) + (straw ? (CARE.heat + CARE.cold) * 0.5 * R(274, i) : 0); // poorly pollinated berries go lumpy
        const g = fruitGeoVar(F.shape, irr, pep || /long|bean/.test(F.shape) ? FF.curl * (0.4 + R(262, i) * 0.9) : F.shape === 'cuke' ? clamp(FF.curl * 0.5 + CARE.swing * 0.5 + (p.stress.drought || 0) * 0.6, 0, 1) * R(262, i) : 0, i % 4); if (!g.boundingBox) g.computeBoundingBox();
        const flip = /long|cuke|bean|banana|cacao/.test(F.shape); // narrow tip hangs down
        const top = flip ? -g.boundingBox.min.y : g.boundingBox.max.y;
        const m = new T.Matrix4().makeRotationFromEuler(new T.Euler((flip ? Math.PI : 0) + (R(20, i) - 0.5) * 0.35, R(21, i) * TAU, (R(22, i) - 0.5) * 0.35));
        const elong = /long|bean|cuke/.test(F.shape) ? 0.8 + R(263, i) * 0.45 : 1, fat = 1 / Math.sqrt(elong);
        if (fas) { size *= 1.7; m.scale(V(size * 1.3, size * 0.78, size * 1.15)); } else m.scale(V(size * fat, size * elong, size * fat)); m.setPosition(Ctop.clone().add(V(0, -top * size * elong, 0)));
        B.add(key, fmat, null, g, m, [0.96 + R(264, i) * 0.08, 0.96 + R(265, i) * 0.08, 0.96 + R(266, i) * 0.06]);
        // disorders you can see on the fruit, from how the plant was grown
        if (fruiting && (tom || pep) && !flip) {
          const bot = Ctop.clone().add(V(0, -top * size + g.boundingBox.min.y * size, 0)), mid = Ctop.clone().add(V(0, -top * size, 0));
          if ((p.ber || 0) > 0.05 && R(267, i) < p.ber * 1.6) { // blossom end rot: a sunken leathery brown patch at the base
            const sev = 0.6 + R(287, i) * 0.6, bm = new T.Matrix4().makeScale(size * 0.46 * sev, size * 0.1, size * 0.46 * sev); bm.setPosition(bot.clone().add(V(0, size * 0.07, 0))); B.add('ber2', scarMat('ber2', [128, 96, 54]), null, sphere, bm, [1, 1, 1]); const bm2 = new T.Matrix4().makeScale(size * 0.3 * sev, size * 0.09, size * 0.3 * sev); bm2.setPosition(bot.clone().add(V(0, size * 0.045, 0))); B.add('ber', scarMat('ber', [44, 30, 20]), null, sphere, bm2, [1, 1, 1]);
          }
          if (tom && CARE.swing > 0.35 && R(268, i) < (CARE.swing - 0.3) * 0.9 && rip > 0.4) { // cracking after uneven watering: concentric or radial splits round the shoulder
            const cm = scarMat('crack', [150, 110, 64]);
            if (R(269, i) < 0.5) { const tg = new T.TorusGeometry(size * 0.38, size * 0.025, 4, 18); tg.rotateX(Math.PI / 2); tg.translate(mid.x, mid.y + size * 0.62, mid.z); B.add('crack', cm, null, tg, ID, [1, 1, 1]); }
            else for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + i; const a0 = mid.clone().add(V(Math.cos(a) * size * 0.2, size * 0.86, Math.sin(a) * size * 0.2)); B.add('crack', cm, null, tube([a0, a0.clone().add(V(Math.cos(a) * size * 0.35, -size * 0.22, Math.sin(a) * size * 0.35)), a0.clone().add(V(Math.cos(a) * size * 0.62, -size * 0.6, Math.sin(a) * size * 0.62))], size * 0.03, size * 0.015, 3), ID, [1, 1, 1]); }
          }
          if (tom && CARE.cold > 0.3 && R(270, i) < CARE.cold * 0.6) { // catfacing from cold during flowering: a corky scar across the base
            const cm = new T.Matrix4().makeScale(size * 0.36, size * 0.08, size * 0.18); cm.premultiply(new T.Matrix4().makeRotationY(R(271, i) * TAU)); cm.setPosition(bot.clone().add(V(0, size * 0.1, 0))); B.add('cat', scarMat('cat', [160, 128, 80]), null, sphere, cm, [1, 1, 1]);
          }
          if (CARE.burn > 0.25 && R(272, i) < CARE.burn * 0.7) { // sunscald: a pale bleached patch on the side facing the light
            const sm = new T.Matrix4().makeScale(size * 0.3, size * 0.3, size * 0.1); sm.premultiply(new T.Matrix4().makeRotationY(R(273, i) * TAU)); sm.setPosition(mid.clone().add(V(0, size * 0.25, size * 0.75))); B.add('scald', scarMat('scald', [236, 226, 180]), null, sphere, sm, [1, 1, 1]);
          }
        }
        if (twin) { const m2 = m.clone(); m2.setPosition(Ctop.clone().add(V(size * 0.62, -top * size * 1.05, size * 0.2))); B.add(key, fmat, null, g, m2, [0.95, 0.95, 0.95]); }
        const C = Ctop.clone().add(V(0, -top * size * 0.5, 0));
        if (F.shape === 'spikyball') for (let k = 0; k < 40; k++) { const a = R(25, k) * TAU, b = Math.acos(2 * R(26, k) - 1), n0 = V(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)); const a0 = C.clone().addScaledVector(n0, size * 0.85); B.add(key, fmat, null, tube([a0, a0.clone().addScaledVector(n0, size * 0.3), a0.clone().addScaledVector(n0, size * 0.45).add(V(0, size * 0.12, 0))], size * 0.05, size * 0.01, 3), ID, [1, 1, 1]); }
        const cm = solid('fcalyx', () => new T.MeshStandardMaterial({ color: col3([66, 108, 44]), roughness: 0.6, side: T.DoubleSide, vertexColors: true }));
        const cTop = Ctop.clone().add(V(0, -size * 0.06, 0)), dryC = fruiting && rip > 0.9 ? [0.9, 0.86, 0.7] : [1, 1, 1];
        if (tom) { // five to seven thin sepals, curling back as the fruit ripens, and a short knuckled stalk
          const ns = 5 + Math.floor(R(275, i) * 3);
          for (let k = 0; k < ns; k++) { const a = k / ns * TAU + i + R(276, i * 9 + k) * 0.4; B.add('fcalyx', cm, null, leafGeo(0.16, 0.25, 0.5 + rip * 0.4, 0.2), basis(cTop, V(Math.cos(a), -0.1 + (R(277, k + i) - 0.5) * 0.5 + rip * 0.25, Math.sin(a)), UP, size * (0.42 + R(278, k + i) * 0.2), 1), dryC); }
        } else if (pep || SK === 'egg') { // a fleshy cup over the shoulder; eggplants carry a big prickly cap
          const big = SK === 'egg', bb = g.boundingBox, cyL = (bb.max.y + bb.min.y) / 2, hy = (bb.max.y - bb.min.y) / 2 * size * elong * 1.03, hx = (bb.max.x - bb.min.x) / 2 * size * fat * 1.04;
          const cg = new T.SphereGeometry(1, 14, 6, 0, TAU, 0, Math.PI * (big ? 0.24 : 0.14));
          const cmx = new T.Matrix4().makeScale(hx, hy, hx); cmx.setPosition(Ctop.clone().add(V(0, -top * size * elong + (flip ? -cyL : cyL) * size * elong, 0)));
          B.add('fcalyx', cm, null, cg, cmx, [0.95, 1, 0.9]);
          if (big) for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + i; B.add('fcalyx', cm, null, leafGeo(0.4, 0.2, 0.6, 0.15), basis(Ctop.clone().add(V(Math.cos(a) * size * 0.25, -size * 0.18, Math.sin(a) * size * 0.25)), V(Math.cos(a), -1.1, Math.sin(a)), UP, size * 0.62, 1), [0.9, 0.95, 0.85]); }
        } else if (straw) { // a flat green ruff of eight to ten sepals
          for (let k = 0; k < 9; k++) { const a = k / 9 * TAU + i; B.add('fcalyx', cm, null, leafGeo(0.3, 0.1, -0.1, 0.2), basis(cTop, V(Math.cos(a), 0.05 + R(279, k + i) * 0.25, Math.sin(a)), UP, size * (0.5 + R(280, k + i) * 0.15), 1), [1, 1, 1]); }
        } else if (F.shape === 'pineapple') { // the crown: a rosette of stiff, toothed straps
          const crown = Ctop.clone().add(V(0, size * 0.1, 0));
          for (let k = 0; k < 18; k++) { const a = k * 2.4, up = 0.9 + (k / 18) * 1.6; B.add('fcalyx', cm, null, leafGeo(0.08, 0.35, 0.15, 0), basis(crown, V(Math.cos(a), up, Math.sin(a)), UP, size * (0.9 - k * 0.025), 1), [0.85, 0.95, 0.9]); }
        } else if (F.shape === 'berry_round') {
          const bot = Ctop.clone().add(V(0, -size * 1.75, 0)), rg = new T.TorusGeometry(size * 0.18, size * 0.05, 4, 10); rg.rotateX(Math.PI / 2); rg.translate(bot.x, bot.y, bot.z); B.add(key, fmat, null, rg, ID, [0.7, 0.7, 0.75]);
        } else if (!cuc && !/banana|bean|cuke|melon|dragon|durian|cacao/.test(F.shape)) {
          for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + i; B.add('fcalyx', cm, null, leafGeo(0.35, 0.15, 0.35, 0), basis(cTop, V(Math.cos(a), -0.35, Math.sin(a)), UP, size * 0.45, 1), [1, 1, 1]); }
        }
        if (F.shape === 'dragon') for (let k = 0; k < 14; k++) { // fleshy bracts, pink with green-tipped points
          const a = k * 2.4 + i, h = 0.15 + (k / 14) * 0.75, rr = Math.sin(Math.PI * h) * 0.8 * size;
          const P = Ctop.clone().add(V(Math.cos(a) * rr, -size * 2.1 * (1 - h), Math.sin(a) * rr));
          B.add('fcalyx', cm, null, leafGeo(0.32, 0.3, -0.3, 0), basis(P, V(Math.cos(a), 0.9, Math.sin(a)), UP, size * 0.55, 1), [1.4, 0.9, 0.9]);
        }
        if (fruiting && pep && /long/.test(F.shape) && CARE.swing > 0.3 && R(281, i) < CARE.swing * 0.8) { // corking: fine tan scars across jalapeño-type pods
          const ckm = scarMat('cork', [170, 140, 96]);
          for (let k = 0; k < 4 + Math.floor(R(282, i) * 5); k++) { const y = -size * (0.4 + R(283, i * 7 + k) * 1.4), a = R(284, i * 7 + k) * TAU, w = size * 0.32; const a0 = Ctop.clone().add(V(Math.cos(a) * w, y, Math.sin(a) * w)); B.add('cork', ckm, null, tube([a0, a0.clone().add(V(Math.cos(a + 1.4) * size * 0.14, size * 0.08, Math.sin(a + 1.4) * size * 0.14)), a0.clone().add(V(Math.cos(a + 1.6) * size * 0.26, size * 0.05, Math.sin(a + 1.6) * size * 0.26))], size * 0.012, size * 0.006, 3), ID, [1, 1, 1]); }
        }
        if (fruiting && cuc && /melon/.test(F.shape) && CARE.swing > 0.35 && R(285, i) < (CARE.swing - 0.3)) { // melons split after a flood following dry spells
          const crm = scarMat('mcrack', [196, 170, 110]), a = R(286, i) * TAU;
          const a0 = Ctop.clone().add(V(Math.cos(a) * size * 0.95, -size * 0.6, Math.sin(a) * size * 0.95)); B.add('mcrack', crm, null, tube([a0, a0.clone().add(V(Math.cos(a + 1.57) * size * 0.3, -size * 0.35, Math.sin(a + 1.57) * size * 0.3)), a0.clone().add(V(Math.cos(a + 1.57) * size * 0.45, -size * 0.8, Math.sin(a + 1.57) * size * 0.45))], size * 0.04, size * 0.02, 3), ID, [1, 1, 1]);
        }
      };
      const G3 = BL3 && BL3.has(S) ? BL3 : FR3, by3 = G3 && !PD && G3.has(S) && (dead || (BR && BR.male) || G3.grow(B, FAR ? FAR + 1 : INSP ? 0 : HI ? 1 : 2, { p, S, F, R, H, FF, FM, CARE, MU, GP, tips, shoots, pool, site, count, fruiting, bl: bloomP, potR: Math.max(8, (window.SIM && SIM.potH ? SIM.potH(p) : 25) * 0.62), stemMat, LK }));
      let made = 0; const podsUp = [];
      for (let i = 0; !by3 && made < count && pool.length && i < 60; i++) {
        const rip = clamp(p.ripe * (1 + (R(16, i) - 0.5) * 0.5 * ((FM.fruit && FM.fruit.ripen) || 1)), 0, 1.2);
        if (daisyLike) { // flower heads ride on stalks at the shoot ends, the highest tips first, never down by the soil
          const dp = DPOOL || (DPOOL = (() => { const hiT = tips.filter(t => t.c.getPoint(1).y > H * 0.45).sort((a, b) => b.c.getPoint(1).y - a.c.getPoint(1).y); return hiT.length ? hiT : tips.slice().sort((a, b) => b.c.getPoint(1).y - a.c.getPoint(1).y); })());
          const tp = dp[i % dp.length], lap = Math.floor(i / dp.length), from = tp.c.getPoint(lap ? clamp(0.92 - lap * 0.12, 0.5, 0.92) : 1), tg = tp.c.getTangent(1).lerp(UP, 0.7).normalize();
          const sideA = R(15, i) * TAU, reach = F.shape === 'spikelet' ? 4 + R(19, i) * 3 : 2 + R(19, i) * 2.5 + lap * 1.2;
          const top = from.clone().addScaledVector(tg, reach).add(V(Math.cos(sideA) * (lap ? 1.6 : 0.5), 0, Math.sin(sideA) * (lap ? 1.6 : 0.5)));
          B.add('stem', stemMat, null, tube([from, from.clone().lerp(top, 0.55).add(V(Math.cos(sideA) * 0.3, 0, Math.sin(sideA) * 0.3)), top], 0.1, 0.07, 4), ID, [1, 1, 1]);
          const pc = (GP && GP.petal) || F.color || [240, 240, 236], open = fruiting ? clamp(0.4 + p.ripe * 0.6, 0, 1) : 0.3;
          if (F.shape === 'daisy') {
            const pm = solid('petal' + pc.join(), () => new T.MeshStandardMaterial({ color: col3(pc), roughness: 0.55, side: T.DoubleSide, vertexColors: true }));
            const sz = (F.size || 2) * 0.5;
            for (let k = 0; k < 16; k++) { const a = k / 16 * TAU + i; B.add('petal' + pc.join(), pm, null, leafGeo(0.28, 0.15, -0.1 + (1 - open) * 0.6, 0), basis(top, V(Math.cos(a), 0.15 + (1 - open) * 1.4, Math.sin(a)), UP, sz, 1), [1, 1, 1]); }
            const cm = solid('dcenter', () => new T.MeshStandardMaterial({ color: col3([214, 160, 40]), roughness: 0.8, vertexColors: true }));
            const m = new T.Matrix4().makeScale(sz * 0.35, sz * 0.22, sz * 0.35); m.setPosition(top); B.add('dcenter', cm, null, sphere, m, [1, 1, 1]);
          } else {
            // lavender: whorls of tiny tubular flowers in woolly purple calyxes up a square spike, the lowest open first
            const sk = LK.stalk ? clamp(H / 50, 0.8, 1.7) : 1, skw = Math.sqrt(sk); // spikes in proportion to the bush: longer and plumper on big plants
            SPR(top.clone().addScaledVector(tg, -0.4), tg, (3.2 + R(24, i) * 1.6) * sk,
              { id: 700 + i, n: HI ? Math.round(9 * (LOWMEM ? 1 : skw)) : 6, from: 0.08, per: HI ? (LK.stalk && LOWMEM ? 5 : 7) : LK.stalk && LOWMEM ? 3 : 4, sz: 0.2 * skw, el: 1.5, ped: 0.05, open: clamp(open * 0.7, 0.1, 0.7), bud: pc.map(v => v * 0.62), bud2: pc.map(v => v * 0.78), petal: pc.map(v => Math.min(255, v * 1.12)), pet: 1.2, r: 0.07 * skw });
          }
          made++; continue;
        }
        let size = F.size * (fruiting ? (PD ? 0.4 + 0.6 * clamp(rip * 1.8, 0, 1) : 0.45 + Math.min(1, p.ripe) * 0.55) : 0.6) * 0.5; // chilli pods swell to full size green, then colour
        if (F.shape === 'cuke') size *= 0.72; // the cuke mesh is 2.8 long: keep fruit at its real length
        const longF = /long|cuke|bean|banana|cacao/.test(F.shape) ? 2.6 : 2;
        const st = site(i, size * longF + 2);
        if (hangs && !(PD && PD.erect) && st.P.y < size * longF + 2) size = Math.max(0.4, (st.P.y - 2) / longF);
        if (!fruiting && hangs) { // open flowers nodding on short stalks
          const fm = solid('flw' + flowerCol.join(), () => new T.MeshStandardMaterial({ color: col3(flowerCol), roughness: 0.5, side: T.DoubleSide, vertexColors: true }));
          const O = st.P.clone().addScaledVector(st.out, 1.5).add(V(0, -0.8, 0));
          B.add('stem', stemMat, null, tube([st.P, st.P.clone().addScaledVector(st.out, 1).add(V(0, 0.2, 0)), O], 0.06, 0.04, 3), ID, [1, 1, 1]);
          for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + i, m = basis(O, V(Math.cos(a), -0.55, Math.sin(a)), UP, 1.0, 1); B.add('flw' + flowerCol.join(), fm, null, leafGeo(0.55, 0.1, -0.15, 0), m, [1, 1, 1]); }
          if (PD) { const am = solid('anth' + PD.anth.join(), () => new T.MeshStandardMaterial({ color: col3(PD.anth), roughness: 0.6, vertexColors: true })); for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + i + 0.6, mm = new T.Matrix4().makeScale(0.07, 0.2, 0.07); mm.setPosition(O.clone().add(V(Math.cos(a) * 0.12, -0.28, Math.sin(a) * 0.12))); B.add('anth' + PD.anth.join(), am, null, sphere, mm, [1, 1, 1]); } }
          made++; continue;
        }
        if (truss) { // a zig-zag truss arching out and down, fruit on short pedicels
          const n = Math.min(perTruss, count - made), L = 2.5 + n * size * 1.15;
          const A = st.P, Bp = A.clone().addScaledVector(st.out, L * 0.45).add(V(0, L * 0.12, 0)), Cp = A.clone().addScaledVector(st.out, L * 0.85).add(V(0, -L * 0.25, 0)), Dp = A.clone().addScaledVector(st.out, L).add(V(0, -L * 0.55, 0));
          const tc = bez(A, Bp, Cp, Dp);
          B.add('stem', stemMat, null, tube(tc.getPoints(10), 0.16, 0.08, 5), ID, [1, 1, 1]);
          const sd = new T.Vector3().crossVectors(st.out, UP).normalize();
          for (let k = 0; k < n; k++) {
            const q = tc.getPoint(0.35 + 0.65 * (k / Math.max(1, n - 1))), off = sd.clone().multiplyScalar((k % 2 ? 1 : -1) * size * 1.0);
            const ped = q.clone().add(off).add(V(0, -0.8, 0));
            B.add('stem', stemMat, null, tube([q, q.clone().add(off.clone().multiplyScalar(0.6)), ped], 0.06, 0.05, 3), ID, [1, 1, 1]);
            fruitAt(ped, made * 7 + k, size * (0.85 + R(27, made + k) * 0.3), clamp(rip + (n - k) * 0.06 - 0.15, 0, 1.2)); // the truss ripens from its base
          }
          made += n; continue;
        }
        if (PD) { // pods hang from short stalks, or stand up above the leaves; clustered types carry two or three per node
          const n = PD.cluster ? 2 + (R(289, i) < 0.5 ? 1 : 0) : 1;
          for (let k = 0; k < n && made < count + 2; k++) {
            const off = st.out.clone().applyAxisAngle(UP, (k - (n - 1) / 2) * 0.7), reach = 0.6 + size * (0.15 + Math.min(1, PD.W) * 0.22) + k * 0.3;
            const ped = st.P.clone().addScaledVector(off, reach).add(V(0, PD.erect ? 0.9 + size * 0.1 : -1.0 - size * 0.12, 0));
            const pod = podAt(ped, i * 5 + k, size * (1 - k * 0.08), clamp(rip + (k ? (R(290, i + k) - 0.5) * 0.2 : 0), 0, 1.2), PD.erect), body = pod.go;
            pod.go = () => { B.add('pstalk', solid('pstalk', () => new T.MeshStandardMaterial({ color: col3([78, 116, 48]), roughness: 0.6, vertexColors: true })), null, tube(bez(st.P, st.P.clone().addScaledVector(off, reach * 0.55).add(V(0, PD.erect ? 0.1 : 0.4 + size * 0.1, 0)), ped.clone().add(V(0, (PD.erect ? -1 : 1) * (0.5 + size * 0.2), 0)), ped).getPoints(FAR > 1 ? 3 : HI ? 9 : 5), Math.max(0.07, size * clamp(PD.W * 0.1, 0.03, 0.075)), Math.max(0.08, size * clamp(PD.W * 0.125, 0.04, 0.095)), HI ? 7 : 5), ID, [1, 1, 1]); // a stalk as stout as its pod, thickening into the calyx
            body(); }; podsUp.push(pod);
          }
          made += n; continue;
        }
        if (hangs) {
          const reach = S.family === 'Cucurbitaceae' ? 2.6 + size * 0.22 : 0.6 + size * 0.2;
          const ped = st.P.clone().addScaledVector(st.out, reach).add(V(0, -1.2 - size * 0.15, 0));
          B.add('stem', stemMat, null, tube([st.P, st.P.clone().addScaledVector(st.out, reach * 0.8).add(V(0, 0.4, 0)), ped], Math.max(0.1, size * 0.06), Math.max(0.08, size * 0.05), 4), ID, [1, 1, 1]);
          fruitAt(ped, i, size, rip);
        } else fruitAt(st.tp.c.getPoint(1).add(V(0, size * 1.6, 0)), i, size, rip);
        made++;
      }
      if (podsUp.length) { if (FR3 && FAR < 3) FR3.settle(podsUp, 0, { p, H, shoots, LK }); for (const q of podsUp) q.go(); }
    }
    const spk = blooming && M.flower === 'spike' && !dead; if (spk && !(FR3 && FR3.spikes(B, FAR ? FAR + 1 : INSP ? 0 : HI ? 1 : 2, { p, S, R, H, MU, CARE, GP, tips, LK }))) {
      // herb flower spikes on real stalks: basil whorls, cilantro and dill umbels, tobacco trumpets. Each grows out of a shoot tip over a few weeks.
      const prog = clamp((p.stage === 'stretch' ? 0.3 : 1) * (p.stageH / 24 + 3) / 22, 0.15, 1), lin2 = c => c.map(x => Math.pow(x / 255, 2.2));
      const umbel = /cilantro|dill|coriander|fennel/.test(S.id), tob = /tobacco/.test(S.id);
      const top = tips.slice().sort((a, b) => b.c.getPoint(1).y - a.c.getPoint(1).y).slice(0, HI ? (umbel ? 7 : 10) : (umbel ? 4 : 5));
      const stalkC = lin2(/thai|purple|holy/.test(S.id) ? [118, 70, 96] : stemCol);
      const pedM = solid('mped', () => new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, vertexColors: true }));
      if (umbel) {
        const dill = /dill|fennel/.test(S.id), fc = lin2(dill ? [226, 204, 62] : [246, 244, 236]), fm = solid('floret', () => new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, vertexColors: true }));
        top.forEach((tp, j) => {
          const tip = tp.c.getPoint(1), d = tp.c.getTangent(1).lerp(UP, 0.75).normalize(), Ls = (dill ? 9 : 6) * prog * (0.7 + R(480, j) * 0.6);
          const cap = tip.clone().addScaledVector(d, Ls).add(V((R(481, j) - 0.5) * 1.2, 0, (R(482, j) - 0.5) * 1.2));
          B.add('mped', pedM, null, tube([tip, tip.clone().lerp(cap, 0.5).add(V(0.25, 0, -0.2)), cap], dill ? 0.16 : 0.12, 0.08, 5), ID, stalkC);
          const nr = dill ? 12 : 6, rl = (dill ? 4.5 : 1.8) * (0.5 + prog * 0.5);
          for (let r = 0; r < nr; r++) { // rays fan out from one point and end level, like an umbrella
            const az = r * 2.39996 + R(483, j * 31 + r), ry = V(Math.cos(az) * 0.85, 0.6, Math.sin(az) * 0.85).normalize(), e = cap.clone().addScaledVector(ry, rl * (0.8 + R(484, j * 31 + r) * 0.3));
            B.add('mped', pedM, null, tube([cap, cap.clone().lerp(e, 0.6).add(V(0, rl * 0.06, 0)), e], 0.045, 0.03, 3), ID, stalkC);
            const nf = HI ? 9 : 5, ur = dill ? 0.55 : 0.4;
            for (let f = 0; f < nf; f++) { // the umbellet: tiny florets on short stalks, a little dome
              const fa = f * 2.39996 + R(485, r * 13 + f), fr = ur * Math.sqrt((f + 0.5) / nf), fp = e.clone().add(V(Math.cos(fa) * fr, 0.25 + (ur - fr) * 0.4, Math.sin(fa) * fr));
              if (HI) B.add('mped', pedM, null, tube([e, fp], 0.018, 0.014, 3), ID, stalkC);
              const m = new T.Matrix4().makeScale(dill ? 0.11 : 0.14, dill ? 0.08 : 0.06, dill ? 0.11 : 0.14); m.setPosition(fp.x, fp.y, fp.z);
              B.add('floret', fm, null, HI ? sphere : lowSphere, m, fc.map(v => v * (0.9 + R(486, r * 13 + f) * 0.15)));
            }
          }
        });
      } else {
        const pet = tob ? (/rustica|mapacho/.test(S.id) ? [214, 222, 150] : [236, 156, 186]) : /purple/.test(S.id) ? [222, 180, 226] : /thai/.test(S.id) ? [196, 150, 214] : /holy|tulsi/.test(S.id) ? [230, 196, 228] : /cinnamon/.test(S.id) ? [232, 206, 228] : [248, 246, 238];
        const bud = tob ? [150, 176, 104] : /purple|thai/.test(S.id) ? [120, 76, 110] : [118, 152, 86];
        top.forEach((tp, j) => {
          const tip = tp.c.getPoint(1), d = tp.c.getTangent(1).lerp(UP, 0.8).normalize();
          const L = tob ? 6 + 14 * prog : 2 + 11 * prog * (0.75 + R(487, j) * 0.5);
          SPR(tip, d, L, tob ? { id: 600 + j, n: 4 + Math.round(prog * 3), from: 0.35, per: 3, sz: 0.55, el: 3.2, ped: 0.5, open: clamp(prog * 1.1 - 0.15, 0, 0.85), bud, petal: pet, pet: 1.6, r: 0.22 }
            : { id: 600 + j, n: Math.max(3, Math.round(L / 1.1)), from: 0.05, per: HI ? 6 : 4, sz: 0.2, el: 1.2, ped: 0.15, open: clamp(prog * 1.3, 0.2, 0.9), bud, petal: pet, pet: 1.3, r: 0.1 });
        });
      }
    }
    if (M.root && p.yieldMass > 0.3) {
      const Rt = M.root, rr = clamp(Math.pow(p.yieldMass / S.photo.harvestMass, 0.5), 0.2, 1.4) * Rt.size * 0.5;
      const rm = solid('root' + Rt.color.join(), () => new T.MeshStandardMaterial({ color: col3(Rt.color), roughness: 0.55, vertexColors: true }));
      const m = new T.Matrix4().makeScale(rr, rr * (Rt.shape === 'bulb' ? 0.8 : 0.5), rr); m.setPosition(0, 0, 0);
      B.add('root', rm, null, sphere, m, [1, 1, 1]);
    }
    if (p.train && p.train.staked && !(LK.habit === 'vine') && !(M.leaf === 'cactus')) {
      const bam = solid('bamboo', () => new T.MeshStandardMaterial({ color: col3([196, 172, 118]), roughness: 0.55 }));
      const sh = Math.max(20, H * 0.95), sx = Math.max(1.6, H * 0.03);
      const sg = new T.CylinderGeometry(0.45, 0.55, sh + 6, 10); sg.translate(sx, sh / 2 - 6, -sx * 0.4); B.add('post', bam, null, sg, ID, [1, 1, 1]);
      const tie = solid('tie', () => new T.MeshStandardMaterial({ color: col3([60, 140, 70]), roughness: 0.6 }));
      for (const f of [0.35, 0.6, 0.85]) { const tg = new T.TorusGeometry(sx * 0.7, 0.18, 6, 16); tg.rotateX(Math.PI / 2); tg.translate(sx * 0.45, sh * f, -sx * 0.2); B.add('post', tie, null, tg, ID, [1, 1, 1]); }
    }
    if ((p.capBag || p.capX) && /^pepper/.test(S.id) && tips.length) { // an organza isolation bag over one branch, a paper tag on a hand-crossed flower
      const bt = tips.filter(t => !t.trunk), pick = k => (bt.length ? bt : tips)[k % (bt.length || tips.length)];
      if (p.capBag) {
        const tp = pick(1), P0 = tp.c.getPoint(0.82), r = clamp(H * 0.07, 2.2, 5);
        const bm = solid('organza', () => new T.MeshStandardMaterial({ color: 0xf6f3ea, roughness: 0.95, transparent: true, opacity: 0.42, side: T.DoubleSide, depthWrite: false }));
        const g = new T.SphereGeometry(1, 16, 12), Pp = g.attributes.position;
        for (let i = 0; i < Pp.count; i++) { const y = Pp.getY(i), k = y > 0.6 ? 0.35 + (1 - y) * 1.6 : 1 + 0.06 * Math.sin(Math.atan2(Pp.getZ(i), Pp.getX(i)) * 7 + y * 5); Pp.setX(i, Pp.getX(i) * k); Pp.setZ(i, Pp.getZ(i) * k); }
        g.computeVertexNormals();
        const m = new T.Matrix4().makeScale(r, r * 1.35, r); m.setPosition(P0.clone().add(V(0, -r * 0.35, 0))); B.add('organza', bm, null, g, m, [1, 1, 1]);
        const tie = solid('bagtie', () => new T.MeshStandardMaterial({ color: col3([236, 230, 214]), roughness: 0.8 })), tg = new T.TorusGeometry(r * 0.3, 0.09, 5, 14); tg.rotateX(Math.PI / 2); tg.translate(P0.x, P0.y + r * 0.95, P0.z); B.add('bagtie', tie, null, tg, ID, [1, 1, 1]);
      }
      if (p.capX && !p.capX.done) {
        const tp = pick(2), P0 = tp.c.getPoint(0.7), tm = solid('ptag', () => new T.MeshStandardMaterial({ color: col3([238, 232, 210]), roughness: 0.9, side: T.DoubleSide })), th = solid('pthread', () => new T.MeshStandardMaterial({ color: col3([200, 40, 36]), roughness: 0.8 }));
        const T0 = P0.clone().add(V(0.6, -2.2, 0.3)); B.add('pthread', th, null, tube([P0, P0.clone().add(V(0.4, -1, 0.2)), T0], 0.04, 0.04, 3), ID, [1, 1, 1]);
        const pg = new T.BoxGeometry(1.1, 1.6, 0.05); pg.translate(T0.x, T0.y - 0.8, T0.z); B.add('ptag', tm, null, pg, ID, [1, 1, 1]);
      }
    }
    if (DRY && DRY.length) return null; // textures still to paint: softBuild comes back when they are ready
    if (LY && lyQ.length) layLeaves();
    if (FR3 && !SKEL) FR3.declip(B, FAR ? FAR + 1 : INSP ? 0 : 1, { p, H, shoots, potR: Math.max(8, (window.SIM && SIM.potH ? SIM.potH(p) : 25) * 0.62), LK });
    const grp = B.toGroup();
    if (p.health <= 0) grp.traverse(o => { if (o.isPoints || o.isLineSegments) o.visible = false; }); // dead resin is dull, no glints
    grp.userData.shoots = shoots; grp.userData.H = H; grp.userData.tint = B.tint || LK.col || null; grp.userData.colas = B.colas || null; // the colour Inspect's backdrop picks up
    return grp;
  }

  /* ---------- lighting rig ---------- */
  // Inspect is lit like a macro studio (STUDIO, up by the frost): a warm key from high on one side, cool light raking in from the other and from
  // behind, and very little from the front, so every bract has a bright side and a dark one.
  function rig(scene, studio) {
    const hemi = new T.HemisphereLight(0xe4eeff, 0x1c1810, studio ? 0.22 : 0.55); scene.add(hemi);
    const key = new T.DirectionalLight(studio ? 0xffecd0 : 0xfff3e2, studio ? 2.1 : 2.0); key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.04; key.shadow.radius = 4;
    scene.add(key, key.target);
    const rim = new T.DirectionalLight(studio ? 0xe6f0f2 : 0xd2e8ff, studio ? 1.15 : 0.9); scene.add(rim, rim.target);
    const fill = new T.DirectionalLight(0xfff8f0, studio ? 0.3 : 0.22); scene.add(fill, fill.target);
    const back = studio ? new T.DirectionalLight(0xe6f0f2, 0.95) : null; if (back) scene.add(back, back.target);
    return { hemi, key, rim, back, fill, aimed: null, aim(c, r) {
      this.aimed = { c: c.clone(), r };
      key.position.set(c.x + r * 0.35, c.y + r * 2.4, c.z + r * 1.0); key.target.position.copy(c);
      const sc = key.shadow.camera; sc.left = -r * 1.4; sc.right = r * 1.4; sc.top = r * 1.4; sc.bottom = -r * 1.4; sc.near = 0.1; sc.far = r * 8; sc.updateProjectionMatrix();
      rim.position.set(c.x - r * 1.2, c.y + r * 0.9, c.z - r * 1.6); rim.target.position.copy(c);
      fill.position.set(c.x + r * 1.4, c.y + r * 0.2, c.z + r * 1.6); fill.target.position.copy(c);
      if (studio) for (const [l, d] of [[key, STUDIO.key], [rim, STUDIO.rim], [back, STUDIO.back], [fill, STUDIO.fill]]) { l.position.set(c.x + d[0] * r * 2.6, c.y + d[1] * r * 2.6, c.z + d[2] * r * 2.6); l.target.position.copy(c); }
    } };
  }
  const scene = new T.Scene();
  const lights = rig(scene);
  const ocam = new T.OrthographicCamera(-1, 1, 1, -1, 1, 6000);
  const PITCH = 0.2;

  function disposeGroup(grp) { grp.traverse(o => { if (o.isMesh || o.isPoints || o.isLineSegments) { if (o.geometry) o.geometry.dispose(); if ((o.isPoints || o.isLineSegments) && o.material) o.material.dispose(); } }); }

  /* Render a plant into a canvas sized like the flat sprite. Base of the stem sits at (w/2, h - padB). */
  const out2d = document.createElement('canvas');
  function sprite(p, S, s, dpr, w, h, padB, opt) {
    ROOM_BUDGET_SCALE = 1;
    const grp = build(p, S, opt);
    grp.traverse(o => { if (o.isPoints) { o.material.size = clamp(0.09 * s * dpr, 1, 3); o.material.sizeAttenuation = false; } });
    scene.add(grp);
    const bb = new T.Box3().setFromObject(grp), c = bb.getCenter(new T.Vector3()), r = Math.max(4, bb.getSize(new T.Vector3()).length() * 0.5);
    lights.aim(c, r);
    ocam.position.set(0, Math.sin(PITCH) * 2000, Math.cos(PITCH) * 2000); ocam.lookAt(0, 0, 0);
    ocam.left = -w / 2 / s; ocam.right = w / 2 / s; ocam.bottom = -padB / s; ocam.top = (h - padB) / s; ocam.updateProjectionMatrix();
    const W = Math.min(4096, Math.round(w * dpr)), Hh = Math.min(4096, Math.round(h * dpr));
    R.setPixelRatio(1); R.setSize(W, Hh, false);
    R.render(scene, ocam);
    scene.remove(grp); disposeGroup(grp);
    out2d.width = W; out2d.height = Hh;
    out2d.getContext('2d').drawImage(R.domElement, 0, 0);
    return out2d;
  }

  /* ---------- Inspect: full-screen, orbit, zoom, tap a leaf ---------- */
  let IR = null, iscene, ilights, icam, igrp, ipot, state = null, raf = 0;
  /* v1.55 Inspect looks (Settings > Inspect looks): rim light, backdrop, frost sparkle, slow reveal, light moods and camera blur.
     Everything but the blur works through the lights, the backdrop picture and one small draw call, so it costs next to nothing per frame. */
  let look = { rim: true, back: true, spark: true, reveal: true, mood: 'studio', blur: 'off' };
  // per mood: light colour and strength (hemi, key, rim, back, fill), and f: how the key, rim and back light the resin heads. lift: extra strength for the outline
  const MOODS = {
    studio: { hemi: [0xe4eeff, 0x1c1810, 0.22], key: [0xffecd0, 2.1], rim: [0xe6f0f2, 1.15], back: [0xe6f0f2, 0.95], fill: [0xfff8f0, 0.3], f: [[1.3, 1.235, 1.066], [0.893, 0.931, 0.912], [0.658, 0.686, 0.672]], a: 0.035, dir: STUDIO.key, glow: null },
    golden: { hemi: [0xffe6d0, 0x241408, 0.2], key: [0xffcb94, 2.3], rim: [0xffc890, 0.85], back: [0xff9a4a, 1.5], fill: [0xb8c8ff, 0.26], f: [[1.42, 1.12, 0.76], [0.74, 0.58, 0.42], [1.0, 0.64, 0.36]], a: 0.03, dir: norm3([1.5, 0.8, 0.55]), glow: [126, 66, 24] },
    grow: { hemi: [0xb890ff, 0x180828, 0.3], key: [0xe08cff, 2.3], rim: [0x5a6cff, 1.6], back: [0xff4fd0, 1.3], fill: [0xffd8f4, 0.42], f: [[1.12, 0.74, 1.36], [0.42, 0.5, 1.2], [1.0, 0.4, 0.9]], a: 0.04, dir: norm3([0.5, 1.8, 0.5]), glow: [78, 26, 120] },
  };
  function norm3(a) { const l = Math.hypot(...a); return a.map(x => x / l); }
  function inspectLook(o) { look = Object.assign({}, look, o); if (!MOODS[look.mood]) look.mood = 'studio'; if (state && igrp) { lookApply(); state.vkL = ''; } }
  // the colour the backdrop glow picks up: the flower or fruit if there is one, otherwise the leaves
  function glowOf() {
    const M = MOODS[look.mood]; if (M.glow) return M.glow;
    const t = (igrp && igrp.userData.tint) || [70, 110, 70], c = new T.Color(t[0] / 255, t[1] / 255, t[2] / 255), h = c.getHSL({});
    let hue = h.h; if (hue > 0.14 && hue < 0.45) hue = 0.46; // green on green would swallow the plant, so greens get a deep teal behind them
    const g = new T.Color().setHSL(hue, clamp(h.s * 1.2, 0.35, 0.62), 0.21); return [g.r * 255, g.g * 255, g.b * 255];
  }
  // Rim light only counts on surfaces turning away from the camera, so it draws an outline instead of whitening every stem. Only Inspect's renderer
  // compiles with this version of the light loop, and only while the rim light is on (the front fill lamp is then off, leaving three lamps).
  const LOOP0 = T.ShaderChunk.lights_fragment_begin, LOOP1 = LOOP0.replace('getDirectionalLightInfo( directionalLight, geometry, directLight );', `$&
		#if NUM_DIR_LIGHTS == 3
			if ( dot( directLight.direction, geometry.viewDir ) < 0.0 ) directLight.color *= 1.5 * pow( 1.0 - saturate( abs( dot( geometry.normal, geometry.viewDir ) ) ), 1.8 );
			#ifdef SOFT_RIM
				if ( dot( directLight.direction, geometry.viewDir ) < 0.0 ) directLight.color *= 0.15;
			#endif
		#endif`);
  function drawInspect() {
    const lo = []; // whole plant in view: lighter leaf triangles, swapped back straight after so taps and marks always read the full mesh
    if (igrp && state && state.home && icam.position.distanceTo(state.target) > state.home.d * 0.6) for (const m of igrp.children) if (m.isMesh && m.geometry.userData.lo) { lo.push([m.geometry, m.geometry.index]); m.geometry.setIndex(m.geometry.userData.lo); }
    try { drawInspect0(); } finally { for (const [g, i] of lo) g.setIndex(i); }
  }
  function drawInspect0() { T.ShaderChunk.lights_fragment_begin = LOOP1; try { IR.render(iscene, icam); } finally { T.ShaderChunk.lights_fragment_begin = LOOP0; } }
  let backKey = '';
  function lookApply() {
    if (!iscene) return;
    const M = MOODS[look.mood], L = ilights; L.fill.visible = !look.rim; frostU.uRim.value = look.rim ? 1 : 0; const set = (l, a) => { l.color.set(a[0]); l.userData.i = a[a.length - 1]; };
    L.hemi.color.set(M.hemi[0]); L.hemi.groundColor.set(M.hemi[1]); L.hemi.userData.i = M.hemi[2]; for (const k of ['key', 'rim', 'back', 'fill']) set(L[k], M[k]);
    if (L.aimed) { const { c, r } = L.aimed; L.key.position.set(c.x + M.dir[0] * r * 2.6, c.y + M.dir[1] * r * 2.6, c.z + M.dir[2] * r * 2.6); IR.shadowMap.needsUpdate = true; }
    frostU.uLd.value[0].set(...M.dir); frostU.uLa.value = M.a;
    const g = look.back ? glowOf() : null, k = g ? g.map(v => Math.round(v / 6) * 6).join() : 'plain';
    if (k !== backKey || !iscene.background) { if (iscene.background) iscene.background.dispose(); iscene.background = stageBack(g); backKey = k; }
    const F = igrp && igrp.userData.frostG, sp = F && F.userData.spark; if (sp) sp.visible = look.spark;
  }
  // a dark studio wall behind the plant. With a colour it becomes a soft pool of light darkest at the edges
  function stageBack(c) {
    const W = c ? 384 : 256, H = W * 2, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
    g.fillStyle = '#05090c'; g.fillRect(0, 0, W, H);
    const pool = (x, y, r, col, a) => { const q = g.createRadialGradient(x * W, y * H, 0, x * W, y * H, r * W); for (let i = 0; i <= 8; i++) { const t = i / 8; q.addColorStop(t, `rgba(${col.map(v => Math.round(v)).join()},${(a * Math.pow(Math.cos(t * Math.PI / 2), 2)).toFixed(3)})`); } g.fillStyle = q; g.fillRect(0, 0, W, H); };
    if (!c) { const a = g.createRadialGradient(128, 215, 10, 128, 215, 250); a.addColorStop(0, 'rgba(18,44,50,0.8)'); a.addColorStop(0.45, 'rgba(9,22,27,0.6)'); a.addColorStop(1, 'rgba(5,9,12,0)'); g.fillStyle = a; g.fillRect(0, 0, 256, 512); }
    else {
      const lt = c.map(v => Math.min(255, v * 1.35 + 8)), sh = [c[2] * 0.5 + c[0] * 0.5, c[1] * 0.75, c[0] * 0.3 + c[2] * 0.8];
      pool(0.5, 0.45, 1.1, c, 0.75); pool(0.72, 0.36, 0.72, lt, 0.5); pool(0.2, 0.52, 0.7, sh, 0.6);
      const im = g.getImageData(0, 0, W, H), D = im.data; for (let i = 0; i < D.length; i += 4) { const n = (Math.random() - 0.5) * 3; D[i] += n; D[i + 1] += n; D[i + 2] += n; } g.putImageData(im, 0, 0); // a grain of noise, so the dark fade shows no steps
    }
    const t = new T.CanvasTexture(cv); t.encoding = T.sRGBEncoding; t.generateMipmaps = false; t.minFilter = T.LinearFilter; return t;
  }
  // the lights for this frame. Rim light: two lamps behind the plant that travel with the camera, so the outline glows from every side
  const _lf = new T.Vector3(), _lr = new T.Vector3(), _lu = new T.Vector3(), _ld = new T.Vector3();
  function lookLights(s) {
    const L = ilights, M = MOODS[look.mood], q = s.rv, up = (a, b) => { const t = clamp((q - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, kB = 0.35 + 0.65 * up(0, 0.35), kK = 0.1 + 0.9 * up(0.2, 0.85); // reveal: the outline lights first, then the front
    const lift = look.rim ? [2.6, 4.2] : [1, 1], dim = look.rim ? 1.5 : 1, pow = { key: kK * (look.rim ? 1.04 : 1), fill: kK * dim, rim: kB * lift[0], back: kB * lift[1] };
    L.hemi.intensity = L.hemi.userData.i * kK * dim; for (const k in pow) L[k].intensity = L[k].userData.i * pow[k];
    const U = frostU.uLd.value, C = frostU.uLc.value; C[0].set(...M.f[0]).multiplyScalar(kK * (look.rim ? 0.95 : 1)); C[1].set(...M.f[1]).multiplyScalar(kB * (look.rim ? 1.35 : 1)); C[2].set(...M.f[2]).multiplyScalar(kB * (look.rim ? 1.9 : 1));
    if (look.rim) {
      icam.matrixWorld.extractBasis(_lr, _lu, _lf); // _lf points from the plant to the camera
      U[1].copy(_lr).multiplyScalar(-1).addScaledVector(_lf, -1.15); U[1].y += 0.2; U[1].normalize();
      U[2].copy(_lr).multiplyScalar(0.75).addScaledVector(_lf, -1.3); U[2].y += 0.5; U[2].normalize();
    } else { U[1].set(...STUDIO.rim); U[2].set(...STUDIO.back); }
    if (L.aimed) { const { c, r } = L.aimed; L.rim.position.copy(c).addScaledVector(U[1], r * 2.6); L.back.position.copy(c).addScaledVector(U[2], r * 2.6); }
    const z = (s.home ? s.home.d : s.dist) / s.dist; sparkU.uOn.value = kB; sparkU.uSz.value = clamp(15 + z * 1.8, 17, 28) * IR.getPixelRatio(); sparkU.uTight.value = clamp(170 / z, 14, 170); // closer in there are fewer candidates in view, so each one stays lit for longer
    iplat.userData.disc.material.opacity = kB;
  }
  // Camera blur, like a macro lens: draw to a picture that keeps its depth, blur a half-size copy by how far each point is from the focus, and lay it back
  let DF = null;
  function dofFree() { if (!DF) return; for (const k of ['full', 'half', 'soft']) { if (DF[k].depthTexture) DF[k].depthTexture.dispose(); DF[k].dispose(); } for (const k of ['mA', 'mB', 'mC']) DF[k].dispose(); DF.quad.geometry.dispose(); DF = null; }
  function dofInit() {
    const rt = (o) => new T.WebGLRenderTarget(4, 4, Object.assign({ depthBuffer: false, generateMipmaps: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter }, o));
    const full = rt({ depthBuffer: true, samples: LOWMEM ? 0 : 4, encoding: T.sRGBEncoding }); full.depthTexture = new T.DepthTexture(4, 4, T.UnsignedIntType);
    const half = rt({}), soft = rt({}), U = { tC: { value: full.texture }, tD: { value: full.depthTexture }, tB: { value: null }, uNF: { value: new T.Vector2() }, uF: { value: new T.Vector2() }, uD: { value: 1 }, uK: { value: 1 }, uDz: { value: 0.12 }, uM: { value: 1 }, uPx: { value: new T.Vector2() }, uBl: { value: 0 }, uRk: { value: 1 } };
    // focus: the nearest surface around the point the camera is looking at; if there is only air there, the distance to that point
    const vs = `uniform sampler2D tD; uniform vec2 uNF; uniform vec2 uF; uniform vec2 uPx; uniform float uD; uniform float uRk; varying vec2 vUv; varying float vF;
      float lz(float d) { return uNF.x * uNF.y / (uNF.y - (uNF.y - uNF.x) * d); }
      void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); float a = 0.0, w = 0.0;
        for (int i = 0; i < 24; i++) { float f = float(i), r = 0.055 * sqrt((f + 0.5) / 24.0), t = f * 2.39996; float z = lz(texture2D(tD, uF + r * vec2(cos(t) * uPx.x / uPx.y, sin(t))).r); if (z < uD * 1.6) { float k = exp(-3.0 * z / uD); a += z * k; w += k; } }
        vF = (w > 0.0 ? a / w : uD) * uRk; }`;
    const fc = `uniform sampler2D tC; uniform sampler2D tD; uniform sampler2D tB; uniform vec2 uNF; uniform vec2 uPx; uniform float uK; uniform float uDz; uniform float uM; uniform float uBl; varying vec2 vUv; varying float vF;
      float coc(vec2 u) { float d = texture2D(tD, u).r, z = uNF.x * uNF.y / (uNF.y - (uNF.y - uNF.x) * d), e = abs(z - vF); return min(uM, uK * max(0.0, e - vF * uDz) / (z * vF)) / uM; }`;
    const mk = f => new T.ShaderMaterial({ uniforms: U, vertexShader: vs, fragmentShader: fc + f, depthTest: false, depthWrite: false, toneMapped: false });
    DF = { full, half, soft, U, mA: mk(`void main() { vec2 o = uPx * 0.8; float m = min(coc(vUv), min(min(coc(vUv + o), coc(vUv - o)), min(coc(vUv + vec2(o.x, -o.y)), coc(vUv + vec2(-o.x, o.y))))); gl_FragColor = vec4(pow(texture2D(tC, vUv).rgb, vec3(0.4545)), m); }`),
      mB: mk(`void main() { vec4 c = texture2D(tB, vUv); vec3 s = pow(c.rgb, vec3(2.2)); float w = 1.0, a = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 0.25;
        for (int i = 0; i < 40; i++) { float f = float(i), r = sqrt((f + 0.5) / 40.0), t = f * 2.39996 + a; vec4 q = texture2D(tB, vUv + vec2(cos(t), sin(t)) * r * uM * uPx); vec3 p = pow(q.rgb, vec3(2.2)); float k = smoothstep(r - 0.12, r + 0.05, q.a) * smoothstep(r - 0.12, r + 0.05, max(c.a, q.a)) * smoothstep(0.1, 0.3, q.a) * (1.0 + 0.8 * dot(p, vec3(0.333))); s += p * k; w += k; }
        gl_FragColor = vec4(pow(s / w, vec3(0.4545)), c.a); }`),
      mC: mk(`void main() { vec3 a = texture2D(tC, vUv).rgb, b = pow(texture2D(tB, vUv).rgb, vec3(2.2)); float k = smoothstep(0.03, 0.22, max(coc(vUv), texture2D(tB, vUv).a * 0.6)) * uBl; gl_FragColor = vec4(mix(a, b, k), 1.0);
      #include <encodings_fragment>
      }`), quad: new T.Mesh(new T.PlaneGeometry(2, 2), null), cam: new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc: new T.Scene() };
    DF.quad.frustumCulled = false; DF.sc.add(DF.quad);
  }
  function lookRender(s, el, dt) {
    const k = `${icam.position.x.toFixed(2)},${icam.position.y.toFixed(2)},${icam.position.z.toFixed(2)},${s.sx.toFixed(3)},${s.sy.toFixed(3)}`; s.held = k === s.vkL ? s.held + dt : 0; s.vkL = k;
    const want = look.blur === 'on' ? 1 : look.blur === 'still' && s.held > 160 ? 1 : 0; s.dof = look.blur === 'on' ? 1 : clamp(s.dof + (want ? dt / 350 : -dt / 90), 0, 1);
    if (look.blur === 'off' || s.dof <= 0) { if (look.blur === 'off' && DF) dofFree(); drawInspect(); return; }
    const W = el.width, H = el.height, hw = Math.ceil(W / 2), hh = Math.ceil(H / 2);
    if (!DF) dofInit(); if (DF.full.width !== W || DF.full.height !== H) { DF.full.setSize(W, H); DF.half.setSize(hw, hh); DF.soft.setSize(hw, hh); }
    const U = DF.U, f = _ld.copy(s.target).project(icam); U.uF.value.set(clamp((f.x + 1) / 2, 0.05, 0.95), clamp((f.y + 1) / 2, 0.05, 0.95)); U.uD.value = icam.position.distanceTo(s.target); U.uNF.value.set(icam.near, icam.far);
    U.uK.value = 0.5 * H / 2 / Math.tan(icam.fov * Math.PI / 360) / 2; U.uM.value = Math.max(4, H * 0.007); U.uPx.value.set(1 / hw, 1 / hh); U.uBl.value = s.dof; U.uDz.value = 0.12 + 0.3 * clamp((s.dist / ((s.home && s.home.d) || s.dist) - 0.35) / 0.5, 0, 1); // uDz: how much stays sharp around the focus; standing back, that is the whole plant. uK: the lens opening (0.5 cm) turned into half-size pixels; uM: the widest blur
    U.uRk.value = s.rack || 1; if (s.lens) U.uM.value *= s.lens;
    const pass = (m, src, to) => { U.tB.value = src; DF.quad.material = m; IR.setRenderTarget(to); IR.render(DF.sc, DF.cam); };
    IR.setRenderTarget(DF.full); drawInspect(); pass(DF.mA, null, DF.half); pass(DF.mB, DF.half.texture, DF.soft); pass(DF.mC, DF.soft.texture, null);
  }
  function feltTex() {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const g = cv.getContext('2d');
    const bv = document.createElement('canvas'); bv.width = 512; bv.height = 256; const b = bv.getContext('2d');
    g.fillStyle = '#2b2c2d'; g.fillRect(0, 0, 512, 256); b.fillStyle = '#808080'; b.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 26000; i++) { // matted fibres
      const x = hash(i, 1) * 512, y = hash(i, 2) * 256, a = hash(i, 3) * TAU, l = 2 + hash(i, 4) * 6, v = 28 + hash(i, 5) * 46;
      g.strokeStyle = `rgba(${v},${v},${v + 2},0.55)`; g.lineWidth = 0.7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
      const bb = 100 + hash(i, 6) * 80; b.strokeStyle = `rgba(${bb},${bb},${bb},0.5)`; b.lineWidth = 0.8; b.beginPath(); b.moveTo(x, y); b.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); b.stroke();
    }
    for (let k = 0; k < 9; k++) { // soft vertical creases
      const x = hash(k, 7) * 512, w = 6 + hash(k, 8) * 14;
      const gr = g.createLinearGradient(x - w, 0, x + w, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - w, 0, w * 2, 256);
      const br = b.createLinearGradient(x - w, 0, x + w, 0); br.addColorStop(0, 'rgba(128,128,128,0)'); br.addColorStop(0.5, 'rgba(40,40,40,0.6)'); br.addColorStop(1, 'rgba(128,128,128,0)');
      b.fillStyle = br; b.fillRect(x - w, 0, w * 2, 256);
    }
    // stitched seam just under the rolled rim
    g.strokeStyle = 'rgba(150,150,145,0.75)'; g.lineWidth = 1.6; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(0, 30); g.lineTo(512, 30); g.stroke(); g.setLineDash([]);
    const t = new T.CanvasTexture(cv); t.wrapS = T.RepeatWrapping; t.repeat.set(3, 1); t.encoding = T.sRGBEncoding; t.anisotropy = 4;
    const bt = new T.CanvasTexture(bv); bt.wrapS = T.RepeatWrapping; bt.repeat.set(3, 1);
    return { t, bt };
  }
  let fadeTex = null; // the studio floor melts into the backdrop instead of ending in a hard horizon
  function floorFade() { if (fadeTex) return fadeTex; const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d'), a = g.createRadialGradient(128, 128, 30, 128, 128, 126); a.addColorStop(0, '#fff'); a.addColorStop(0.5, '#777'); a.addColorStop(1, '#000'); g.fillStyle = a; g.fillRect(0, 0, 256, 256); return fadeTex = new T.CanvasTexture(cv); }
  let feltCache = null;
  function potMesh(p, noFloor) {
    const grp = new T.Group();
    const potH = (window.SIM && SIM.potH ? SIM.potH(p) : 25), rad = Math.max(8, potH * 0.62);
    const felt = feltCache || (feltCache = feltTex());
    const fm = new T.MeshStandardMaterial({ map: felt.t, bumpMap: felt.bt, bumpScale: 2.5, roughness: 1, color: col3([200, 200, 200]), emissive: noFloor ? 0x000000 : 0x5f7a80, emissiveMap: noFloor ? null : felt.t }); // Inspect: a touch of light from the dial, so the pot is not a black hole
    if (!noFloor) fm.defines.SOFT_RIM = 1; // the felt's rough weave would catch the rim light as white streaks
    // fabric bag: soft belly, slight sag, a rolled lip folding over the top
    const pts = [];
    for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new T.Vector2(rad * (0.95 + 0.045 * Math.sin(Math.PI * Math.min(1, t * 1.15)) - 0.02 * t), -potH + t * (potH - 1.6))); }
    for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + i / 8 * Math.PI * 1.15; pts.push(new T.Vector2(rad * 0.97 + 0.8 + Math.cos(a) * 0.8, -0.8 + Math.sin(a) * 0.8)); }
    pts.push(new T.Vector2(rad * 0.94, -2.8));
    const lg = new T.LatheGeometry(pts, 64), P = lg.attributes.position;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), a = Math.atan2(z, x), y = P.getY(i), k = 1 + 0.018 * Math.sin(a * 7 + y * 0.3) + 0.012 * Math.sin(a * 13); P.setX(i, x * k); P.setZ(i, z * k); }
    lg.computeVertexNormals();
    const body = new T.Mesh(lg, fm); body.castShadow = body.receiveShadow = true; grp.add(body);
    // webbing handles
    const hm = new T.MeshStandardMaterial({ color: col3([34, 34, 36]), roughness: 0.9 });
    for (const sd of [-1, 1]) {
      const hc = new T.CatmullRomCurve3([V(sd * rad * 0.98, -3.2, -3.5), V(sd * (rad + 2.2), -1.4, -2.6), V(sd * (rad + 2.8), -0.6, 0), V(sd * (rad + 2.2), -1.4, 2.6), V(sd * rad * 0.98, -3.2, 3.5)]);
      const hg = new T.TubeGeometry(hc, 24, 0.5, 6, false), hp = hg.attributes.position;
      for (let i = 0; i < hp.count; i++) hp.setY(i, hp.getY(i)); // keep
      const h = new T.Mesh(hg, hm); h.scale.set(1, 1, 1); h.castShadow = true; grp.add(h);
    }
    // living soil / coco: crumbly, damp, with perlite
    const sc = document.createElement('canvas'); sc.width = sc.height = 512; const sg = sc.getContext('2d');
    const wf = p.rz && p.rz.cap ? p.rz.water / p.rz.cap : 0.5;
    const soil = p.mk === 'soil' ? mix([92, 70, 50], [42, 31, 23], wf) : p.mk === 'hydro' ? [150, 80, 52] : mix([118, 78, 50], [62, 38, 25], wf);
    sg.fillStyle = css(soil); sg.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 14000; i++) { const r = 0.6 + hash(i, 8) * 2.6; sg.fillStyle = css(shade(soil, (hash(i, 5) - 0.55) * 0.6), 0.85); sg.beginPath(); sg.arc(hash(i, 6) * 512, hash(i, 7) * 512, r, 0, TAU); sg.fill(); }
    if (p.mk === 'coco') for (let i = 0; i < 900; i++) { const x = hash(i, 20) * 512, y = hash(i, 21) * 512, a = hash(i, 22) * TAU, l = 4 + hash(i, 23) * 9; sg.strokeStyle = css(shade(soil, 0.15), 0.6); sg.lineWidth = 0.8; sg.beginPath(); sg.moveTo(x, y); sg.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); sg.stroke(); }
    if (p.mk !== 'hydro') for (let i = 0; i < 160; i++) { const x = hash(i, 10) * 512, y = hash(i, 11) * 512, r = 1.6 + hash(i, 12) * 3; sg.fillStyle = 'rgba(238,236,228,0.95)'; sg.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU, rr = r * (0.7 + hash(i * 6 + k, 13) * 0.5); sg.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } sg.fill(); sg.fillStyle = 'rgba(0,0,0,0.25)'; sg.beginPath(); sg.arc(x + r * 0.3, y + r * 0.4, r * 0.5, 0, TAU); sg.fill(); }
    if (p.mk === 'hydro') for (let i = 0; i < 260; i++) { // expanded clay pebbles
      const x = hash(i, 30) * 512, y = hash(i, 31) * 512, r = 9 + hash(i, 32) * 9, c = shade([150, 78, 48], (hash(i, 33) - 0.5) * 0.3);
      const gr = sg.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r); gr.addColorStop(0, css(shade(c, 0.25))); gr.addColorStop(0.7, css(c)); gr.addColorStop(1, css(shade(c, -0.5)));
      sg.fillStyle = gr; sg.beginPath(); sg.ellipse(x, y, r, r * (0.8 + hash(i, 34) * 0.2), hash(i, 35) * 3, 0, TAU); sg.fill();
    }
    const st = new T.CanvasTexture(sc); st.encoding = T.sRGBEncoding; st.anisotropy = 4;
    const sgeo = new T.CircleGeometry(rad * 0.95, 64, 0, TAU), sp = sgeo.attributes.position;
    for (let i = 0; i < sp.count; i++) { const x = sp.getX(i), y = sp.getY(i); sp.setZ(i, (hash(Math.round(x * 3) + 500, Math.round(y * 3) + 500) - 0.5) * 0.5 + 0.4 * Math.sin(x * 0.4) * Math.cos(y * 0.5)); }
    sgeo.computeVertexNormals();
    const soilM = new T.Mesh(sgeo, new T.MeshStandardMaterial({ map: st, roughness: 0.97, metalness: 0, color: col3([150, 150, 150]) }));
    soilM.rotation.x = -Math.PI / 2; soilM.position.y = -1.4; soilM.receiveShadow = true; grp.add(soilM);
    const floor = new T.Mesh(new T.CircleGeometry(260, 64), new T.MeshLambertMaterial({ color: col3([16, 17, 19]), transparent: true, alphaMap: floorFade(), depthWrite: false }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -potH; floor.receiveShadow = true; if (!noFloor) grp.add(floor);
    return grp;
  }
  /* v1.39 the Inspect stage: a dark studio glow behind the plant and a projected dial on the floor under the pot, with one scan ring that sweeps up the plant */
  let iplat = null;
  function holoStage() {
    const N = 1024, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d'), C = N / 2;
    const arc = (r, w, a0, a1, al) => { g.strokeStyle = `rgba(63,243,255,${al})`; g.lineWidth = w; g.beginPath(); g.arc(C, C, r, a0, a1); g.stroke(); };
    const gl = g.createRadialGradient(C, C, 120, C, C, 500); gl.addColorStop(0, 'rgba(63,243,255,0.16)'); gl.addColorStop(1, 'rgba(63,243,255,0)'); g.fillStyle = gl; g.fillRect(0, 0, N, N);
    arc(300, 2, 0, TAU, 0.45); arc(470, 2, 0, TAU, 0.3);
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; arc(330, 9, a, a + 1.1, 0.75); arc(446, 4, a + 0.5, a + 2.0, 0.5); }
    for (let i = 0; i < 72; i++) { const a = i / 72 * TAU, l = i % 6 ? 10 : 26; g.strokeStyle = `rgba(63,243,255,${i % 6 ? 0.35 : 0.8})`; g.lineWidth = i % 6 ? 2 : 4; g.beginPath(); g.moveTo(C + Math.cos(a) * 470, C + Math.sin(a) * 470); g.lineTo(C + Math.cos(a) * (470 - l), C + Math.sin(a) * (470 - l)); g.stroke(); }
    const t = new T.CanvasTexture(cv); t.encoding = T.sRGBEncoding; t.anisotropy = 4;
    const mat = (o, side) => new T.MeshBasicMaterial({ map: t, transparent: true, opacity: o, depthWrite: false, blending: T.AdditiveBlending, fog: false, toneMapped: false, side });
    const grp = new T.Group(), disc = new T.Mesh(new T.PlaneGeometry(2, 2), mat(1, T.FrontSide)); disc.rotation.x = -Math.PI / 2;
    const ring = new T.Mesh(new T.RingGeometry(0.9, 0.935, 96), new T.MeshBasicMaterial({ color: 0x3ff3ff, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, fog: false, toneMapped: false, side: T.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.visible = false;
    grp.add(disc, ring); grp.userData = { disc, ring, scan: -1 }; return grp;
  }
  function inspectScan() { if (state && state.wait) { state.scan = true; return; } if (iplat && state && !state.still) iplat.userData.scan = 0; }
  // points on the plant the HUD pins its readouts to: the top flower or leaf, a ring of outer leaves to choose from as it turns, the crown and the soil line
  function inspectMarks(p) {
    const leaves = []; let top = null, ty = -1e9;
    igrp.updateMatrixWorld(true);
    igrp.children.forEach(m => {
      const its = m.userData.items; if (!its || !m.geometry.index) return; const P = m.geometry.attributes.position, I = m.geometry.index;
      its.forEach(it => {
        const k = it.info && it.info.kind; if (k === 'stem') return;
        const v = V(0, 0, 0), q = V(0, 0, 0), a = it.t0 * 3, b = it.t1 * 3; for (let i = 0; i < 6; i++) v.add(q.fromBufferAttribute(P, I.getX(a + Math.floor((b - a - 1) * i / 5)))); v.multiplyScalar(1 / 6).applyMatrix4(m.matrixWorld);
        const sc = v.y + (k === 'bud' ? 2 : 0); if (sc > ty) { ty = sc; top = v.clone(); }
        if (k !== 'bud') leaves.push(v);
      });
    });
    const bb = new T.Box3().setFromObject(igrp), hr = Math.max(1, Math.hypot(Math.max(-bb.min.x, bb.max.x), Math.max(-bb.min.z, bb.max.z)) * 0.8), outer = [];
    for (let i = 0; i < 16; i++) { // the outermost mid-height leaf in each direction
      const a0 = i / 16 * TAU; let best = null, bs = -1e9;
      leaves.forEach(v => { const f = (v.y - bb.min.y) / Math.max(1, bb.max.y - bb.min.y); const s = Math.cos(Math.atan2(v.x, v.z) - a0) * 2 + Math.hypot(v.x, v.z) / hr - Math.abs(f - 0.6) * 2; if (s > bs) { bs = s; best = v; } });
      if (best && !outer.includes(best)) outer.push(best);
    }
    const potH = window.SIM && SIM.potH ? SIM.potH(p) : 25;
    return { top: top || V(0, bb.max.y, 0), leaves: outer, crown: bb.max.y, hr, potH, rad: Math.max(8, potH * 0.62), leaf: null };
  }
  // one update per moved frame: where each mark is on screen (CSS px). fn gets nothing while the camera is still
  function inspectTrack(fn) { if (state) { state.track = fn; state.tk = ''; } }
  function inspectShift(x, y) { if (state) { state.sx1 = x; state.sy1 = y; if (state.still) { state.sx = x; state.sy = y; } } }
  function inspectPicked(on) { if (state && !on) { state.pick = null; state.tk = ''; } }
  function trackStep(w, h) {
    const s = state, M = s.trk; if (!M || !s.track) return;
    const cd = V(Math.sin(s.yaw), 0, Math.cos(s.yaw)), rt = V(Math.cos(s.yaw), 0, -Math.sin(s.yaw));
    const proj = v => { const q = v.clone().project(icam); return { x: (q.x + 1) / 2 * w, y: (1 - q.y) / 2 * h, on: q.z < 1 && Math.abs(q.x) < 0.98 && Math.abs(q.y) < 0.98 }; };
    const good = v => v.dot(cd) > -0.15 * M.hr && v.dot(rt) > 0.1 * M.hr;
    if (M.leaves.length && (!M.want || !good(M.want))) { let b = null, bs = -1e9; M.leaves.forEach(v => { const q = v.dot(rt) + v.dot(cd) * 0.6; if (q > bs) { bs = q; b = v; } }); M.want = b; }
    let moving = false; if (M.want) { if (!M.leaf) M.leaf = M.want.clone(); else if (M.leaf.distanceTo(M.want) > 0.05) { M.leaf.lerp(M.want, s.still ? 1 : 0.16); moving = true; } }
    const k = [s.yaw.toFixed(3), s.pitch.toFixed(3), s.dist.toFixed(2), s.target.x.toFixed(2), s.target.y.toFixed(2), s.target.z.toFixed(2), s.sx.toFixed(3), s.sy.toFixed(3), w, h].join();
    if (k === s.tk && !moving) return; s.tk = k;
    s.track({ w, h, up: s.p.height >= 1.5, yaw: s.yaw, zoom: s.home.d / s.dist, top: proj(M.top), leaf: proj(M.leaf || M.top), pot: proj(cd.clone().multiplyScalar(M.rad * 0.92).addScaledVector(rt, -M.rad * 0.35).setY(-M.potH * 0.22)), base: proj(V(0, 0, 0)), crown: proj(V(0, M.crown, 0)), side: proj(rt.clone().multiplyScalar(-M.hr)), pick: s.pick ? proj(s.pick) : null, box: inspectBox() });
  }
  function inspectInit() {
    if (IR && IR.getContext().isContextLost()) { try { IR.dispose(); } catch (e) { } IR = null; dofFree(); }
    if (!IR) {
      try { IR = new T.WebGLRenderer({ antialias: true, alpha: false }); } catch (e) { return false; }
      setupRenderer(IR); IR.toneMapping = T.CustomToneMapping; IR.toneMappingExposure *= 1.18; IR.setClearColor(0x0b0d0f, 1); IR.shadowMap.autoUpdate = false; // the key light's shadow only changes when the plant is rebuilt (wind runs in the shader)
      iscene = new T.Scene(); iscene.fog = new T.Fog(0x0b0d0f, 250, 700);
      ilights = rig(iscene, true);
      icam = new T.PerspectiveCamera(35, 1, 0.5, 1500);
      iplat = holoStage(); iscene.add(iplat);
    }
    return true;
  }
  function inspectOpen(host, p, S, onPick, opt) {
    if (!inspectInit()) return false;
    host.appendChild(IR.domElement);
    IR.domElement.style.cssText = 'width:100%;height:100%;display:block;touch-action:none';
    state = { p, S, host, onPick, yaw: 0.5, pitch: 0.28, dist: 0, target: V(0, 0, 0), key: '', pointers: new Map(), moved: 0, ptsDist: 0, anim: null, sx: 0, sy: 0, sx1: 0, sy1: 0, pick: null, trk: null, still: !!(opt && opt.still), rv: look.reveal && !(opt && opt.still) ? 0 : 1, now: 0, dof: 0, held: 0 };
    if (igrp) { iscene.remove(igrp); disposeGroup(igrp); igrp = null; } if (ipot) { iscene.remove(ipot); ipot = null; }
    handClear(true); iplat.visible = false; state.wait = true; state.job = { sig: 'open' + Math.random(), reset: true }; lookApply(); // the stage opens at once; the plant steps in, whole, when it is ready (inspectPrep)
    bindInput(IR.domElement);
    const loop = () => { raf = requestAnimationFrame(loop); if (!state) return; stepInspect(); };
    cancelAnimationFrame(raf); loop();
    return true;
  }
  function inspectPrep() { // called every frame while a plant is on its way in, or its next look is being prepared behind the current one
    const s = state, j = s.job, g = softBuild('inspect', j.sig, s.p, s.S, { hi: true, inspect: true }, IR); if (!g) return;
    s.job = null; rebuildInspect(j.reset, g); if (!s.wait) return;
    s.wait = false; iplat.visible = true; s.now = 0; if (s.scan) inspectScan(); const f = s.then; s.then = null; if (f) f();
  }
  function rebuildInspect(reset, g) {
    const { p } = state;
    if (igrp) { iscene.remove(igrp); disposeGroup(igrp); }
    if (ipot) { iscene.remove(ipot); }
    igrp = g; igrp.position.y = -1.7; iscene.add(igrp); lookApply(); // stem base sits just under the soil surface
    ipot = potMesh(p); iscene.add(ipot); handSync(); state.trk = inspectMarks(p); state.tk = '';
    { const M = state.trk, R0 = Math.max(M.rad * 1.6, Math.min(M.hr * 1.05, M.rad * 2.4)), U = iplat.userData; iplat.position.y = -M.potH + 0.35; U.disc.scale.set(R0, R0, 1); U.R = Math.max(M.hr * 1.1, M.rad * 1.15); U.y1 = M.crown + M.potH + 4; }
    const bb = new T.Box3().setFromObject(igrp), c = bb.getCenter(new T.Vector3()), r = Math.max(p.height < 3 ? 4 : 10, bb.getSize(new T.Vector3()).length() * 0.5);
    ilights.aim(c, r * 1.2); IR.shadowMap.needsUpdate = true;
    if (reset) { state.target.copy(c); state.dist = r * 2.9; state.home = { t: c.clone(), d: r * 2.9, v: r * 2.9 };
      { const el = state.host, as = (el.clientWidth || 1) / (el.clientHeight || 1); if (as < 0.9) { const d = clamp(Math.max(state.trk.hr, state.trk.rad) * 2.15 / (2 * Math.tan(35 * Math.PI / 360) * as), r * 2.9, r * 4.6); state.home.d = d; state.dist = d; } } // tall phone screens: step back until the whole width fits
      state.minD = 6; state.maxD = r * 6.5; }
    if (iscene && iscene.fog) { iscene.fog.near = Math.max(250, r * 5.5); iscene.fog.far = Math.max(700, r * 14); icam.far = Math.max(1500, r * 16); icam.updateProjectionMatrix(); } // big plants were fading into the fog
  }
  function stepInspect() {
    const s = state, el = IR.domElement, w = el.clientWidth || 300, h = el.clientHeight || 300;
    if (el.width !== Math.round(w * Math.min(2, devicePixelRatio)) || el.height !== Math.round(h * Math.min(2, devicePixelRatio))) { IR.setPixelRatio(Math.min(2, devicePixelRatio)); IR.setSize(w, h, false); icam.aspect = w / h; icam.updateProjectionMatrix(); }
    if (s.anim) { s.anim.k += 0.06; const k = Math.min(1, s.anim.k), e = 1 - Math.pow(1 - k, 3); s.target.lerpVectors(s.anim.t0, s.anim.t1, e); s.dist = lerp(s.anim.d0, s.anim.d1, e); if (s.anim.y1 != null) { s.yaw = lerp(s.anim.y0, s.anim.y1, e); s.pitch = lerp(s.anim.p0, s.anim.p1, e); } if (k >= 1) s.anim = null; }
    if (s.job) { try { inspectPrep(); } catch (e) { console.warn('Inspect build failed, trying again shortly', e); s.job.sig += '.'; if ((s.job.bad = (s.job.bad || 0) + 1) > 3) { s.job = null; handSync(); } } }
    if (s.wait) { icam.updateMatrixWorld(); drawInspect(); return; }
    s.pitch = clamp(s.pitch, -0.1, 1.35);
    const now = performance.now(), dt = s.now ? Math.min(50, now - s.now) : 0; s.now = now;
    if (s.rv < 1) s.rv = Math.min(1, s.rv + dt / 2600);
    const re = Math.pow(1 - s.rv, 3), yaw = s.yaw - 0.75 * re, pit = clamp(s.pitch - 0.16 * re, -0.1, 1.35), dist = s.dist * (1 + 0.5 * re), cp = Math.cos(pit); // slow reveal: the camera glides in on top of wherever it is headed, so a drag or a view button during it still works
    icam.position.set(s.target.x + Math.sin(yaw) * cp * dist, s.target.y + Math.sin(pit) * dist, s.target.z + Math.cos(yaw) * cp * dist);
    icam.lookAt(s.target);
    const nr = clamp(s.dist * 0.04, 0.4, 2); if (Math.abs(icam.near - nr) > 0.05) { icam.near = nr; icam.updateProjectionMatrix(); } // keep the near plane tiny so nothing in front of the camera gets sliced away
    if (s.sx !== s.sx1 || s.sy !== s.sy1) { for (const a of ['sx', 'sy']) { s[a] = lerp(s[a], s[a + '1'], 0.14); if (Math.abs(s[a] - s[a + '1']) < 0.002) s[a] = s[a + '1']; } }
    { const vk = `${w},${h},${s.sx.toFixed(4)},${s.sy.toFixed(4)}`; if (s.vk !== vk) { s.vk = vk; if (s.sx || s.sy) icam.setViewOffset(w, h, s.sx * w, s.sy * h, w, h); else icam.clearViewOffset(); } } // slide the plant clear of an open readout
    { const U = iplat.userData; if (!s.still) U.disc.rotation.z = performance.now() / 26000; if (U.scan >= 0) { U.scan += 0.013; const k = Math.min(1, U.scan); U.ring.visible = k < 1; U.ring.position.y = U.y1 * k; U.ring.scale.set(U.R, U.R, 1); U.ring.material.opacity = Math.sin(k * Math.PI) * 0.8; if (k >= 1) U.scan = -1; } }
    icam.updateMatrixWorld(); trackStep(w, h);
    WIND.t.value = performance.now() / 1000; WIND.amp.value = clamp(s.dist / ((s.home && s.home.d) || s.dist || 1), 0.2, 1) * 0.8; // close up, the camera rides with the plant: far less sway in the frame
    if (s.hand) handLight();
    lookLights(s);
    if (igrp.userData.frostG) frostStep(igrp.userData.frostG, icam, el.height);
    lookRender(s, el, dt);
  }
  function flyTo(t1, d1) { state.anim = { k: 0, t0: state.target.clone(), t1, d0: state.dist, d1 }; }
  function bindInput(el) {
    if (el._bound) return; el._bound = true;
    el.addEventListener('pointerdown', e => { if (!state) return; el.setPointerCapture(e.pointerId); state.pointers.set(e.pointerId, [e.clientX, e.clientY]); state.moved = 0; if (state.hand) { if (state.pointers.size > 1) handDrop(); else if (state.hand.tool === 'bend') handGrab(e); } state.down = [e.clientX, e.clientY, performance.now()]; if (state.pointers.size === 2) { const [a, b] = [...state.pointers.values()]; state.ptsDist = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
    el.addEventListener('pointermove', e => {
      if (!state || !state.pointers.has(e.pointerId)) return;
      const prev = state.pointers.get(e.pointerId), dx = e.clientX - prev[0], dy = e.clientY - prev[1];
      state.pointers.set(e.pointerId, [e.clientX, e.clientY]); state.moved += Math.abs(dx) + Math.abs(dy);
      if (state.hand && state.hand.grab) { const h = state.hand; handMove(e); if (h.grab.moved) h.cb({ type: 'bend', strain: h.grab.strain }); return; }
      if (state.pointers.size === 1) { state.yaw -= dx * 0.008; state.pitch += dy * 0.006; state.anim = null; }
      else if (state.pointers.size === 2) { const [a, b] = [...state.pointers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (state.ptsDist) state.dist = clamp(state.dist * state.ptsDist / d, state.minD, state.maxD); state.ptsDist = d; state.anim = null; }
    });
    const up = e => {
      if (!state) return;
      const was = state.pointers.size; state.pointers.delete(e.pointerId);
      if (state.hand && state.hand.grab) { const mv = state.hand.grab.moved; handDrop(); if (mv) return; }
      if (was === 1 && state.moved < 8 && state.down && performance.now() - state.down[2] < 400) { if (state.hand) handTap(e); else pick(e); }
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', e => { if (!state) return; e.preventDefault(); state.dist = clamp(state.dist * Math.exp(e.deltaY * 0.0012), state.minD, state.maxD); state.anim = null; }, { passive: false });
    el.addEventListener('dblclick', () => { if (state && state.home) flyTo(state.home.t.clone(), state.home.d); });
  }
  const ray = new T.Raycaster();
  function hitAt(x, y, fn) { // the part of the plant at this spot on the screen
    if (!igrp) return null;
    const el = IR.domElement, r = el.getBoundingClientRect();
    ray.setFromCamera({ x: (x - r.left) / r.width * 2 - 1, y: -((y - r.top) / r.height) * 2 + 1 }, icam); ray.near = icam.near;
    const hits = ray.intersectObjects(igrp.children, false);
    for (const h of hits) {
      // respect the alpha cut-out of leaf textures
      const m = h.object.material;
      if (m.map && h.uv && m.map.image) { const img = m.map.image, px = Math.floor(h.uv.x * img.width), py = Math.floor((1 - h.uv.y) * img.height); try { if (img.getContext('2d').getImageData(px, py, 1, 1).data[3] < 110) continue; } catch (err) { /* ignore */ } }
      const it = (h.object.userData.items || []).find(q => h.faceIndex >= q.t0 && h.faceIndex < q.t1);
      if (fn) fn(it, h.point); return it || { info: { kind: 'stem' } };
    }
    return null;
  }
  function pick(e) {
    if (hitAt(e.clientX, e.clientY, (it, P) => { flyTo(P.clone(), Math.max(state.minD * 2, Math.min(state.dist, 28))); state.pick = P.clone(); state.tk = ''; if (state.onPick) state.onPick(it ? it.info : { kind: 'stem' }, P); })) return;
    state.pick = null; state.tk = '';
    if (state.onPick) state.onPick(null);
  }
  /* ---------- hand training in Inspect (v1.57) ----------
     inspectHand(tool, cb) turns it on: 'top', 'pinch' and 'prune' light up the places that can be cut, 'leaf' takes off the leaf that is tapped,
     'bend' lets the player drag a stem. While a stem is being dragged a light version of the plant stands in, bending live; the full plant is
     built again once the stem is tied (ui.js calls SIM.hand with the op, then inspectUpdate). cb gets { type: 'sel' | 'bend' | 'held' | 'leaf' | 'none', op, ... } */
  let hgrp = null, markTex = null; const lineMat = {};
  const HY = -1.7; // the plant stands this far down in its pot
  const topOf = sh => { let y = 1; sh.forEach(q => { for (let i = 0; i <= 8; i++) y = Math.max(y, q.c.getPoint(i / 8).y); }); return y; };
  // what a hand-shaped plant gains: main tops and side shoots near the top of the canopy, two weeks on, against the same plant never touched
  function handInfo(p, S) {
    const H = SIM.handH(p), pj = { dH: Math.max(15, H * 0.35), days: 14 }, now = build(p, S, { skel: true }), then = build(p, S, { skel: true, proj: pj });
    const p0 = Object.assign({}, p, { height: H, colas: p.train.hand && p.train.hand.c0 || p.colas, train: Object.assign({}, p.train, { hand: null }) }), bare = build(p0, S, { skel: true, proj: pj }), bare0 = build(p0, S, { skel: true });
    const lit = b => { const t = b.tips.map(x => [x.c.getPoint(1).y, x.main ? 1 : 0.65]), y = Math.max(1, ...t.map(x => x[0])); return t.reduce((a, x) => a + x[1] * clamp((x[0] / y - 0.65) / 0.3, 0, 1), 0); };
    const wide = b => { const t = b.tips.map(x => x.c.getPoint(1)), y = Math.max(1, ...t.map(q => q.y)), u = t.filter(q => q.y > y * 0.65); let a = 0, n = 0; u.forEach((q, i) => u.forEach((o, j) => { if (j > i) { a += Math.hypot(q.x - o.x, q.z - o.z); n++; } })); return n ? a / n / (H + pj.dH) : 0; }; // how far apart those tops stand: crowded ones shade each other
    const a = Math.max(0.5, lit(then)), b = Math.max(0.5, lit(bare)), t0 = H * topOf(now.shoots) / topOf(bare0.shoots), t1 = (H + pj.dH) * topOf(then.shoots) / topOf(bare.shoots); // heights on the same scale as the untouched plant's
    return { top: t0, r: clamp((t1 - t0) / pj.dH, 0.05, 1.1), k: Math.round(clamp(0.05 * Math.log2(Math.max(1, now.tips.filter(x => x.main).length)) + 0.09 * Math.log2(a / b) + Math.max(-0.05, 0.6 * (wide(then) - wide(bare))), 0, 0.3) * 1000) / 1000, lit: Math.round(a * 10) / 10, lit0: Math.round(b * 10) / 10, mains: now.tips.filter(x => x.main).length };
  }
  const hourNow = p => (window.GAME && GAME.get && GAME.get().hour) || p.ageH;
  function handClear(all) { if (!hgrp) return; for (const c of [...hgrp.children]) if (all || !c.userData.light) { hgrp.remove(c); disposeGroup(c); } }
  function handSync() { // after every rebuild and tool change: the stems as they are now, and the places this tool can work on
    const s = state, h = s && s.hand; if (!hgrp) { hgrp = new T.Group(); hgrp.position.y = HY; } if (iscene && hgrp.parent !== iscene) iscene.add(hgrp);
    if (s && s.job) return; // the next look is still being prepared: what is on screen stays until it is swapped in (rebuildInspect calls this again)
    handClear(true); if (igrp) igrp.visible = true; if (!h || !igrp) return;
    h.sel = h.pend = h.grab = null; const sh = h.sh = (igrp.userData.shoots || []), M = h.marks = [], add = (q, s1) => M.push({ q, s: s1, P: q.c.getPointAt(clamp(s1 / q.L, 0, 1)) });
    const lv = new Set(); igrp.children.forEach(m => (m.userData.items || []).forEach(it => { if (it.info && it.info.lk) lv.add(it.info.lk); })); h.leaves = lv.size;
    const many = sh.length > 60; // a big bush: rings on its main stems only, though any branch can still be dragged
    for (const q of sh) {
      if (q.fixed) continue;
      if (h.tool === 'top' && q.main) q.at.forEach((a, i) => { const nx = i + 1 < q.at.length ? q.at[i + 1] : q.L, c = a + Math.min(1.2, (nx - a) * 0.4); if (i >= (q.id === 'T' ? 2 : 1) && c < q.L - (q.cut ? 2 : 0.4)) add(q, c); });
      if (h.tool === 'pinch' && !q.cut && q.L > 3.5 && (!many || q.main)) { const a = q.at[q.at.length - 1] || 0; add(q, a > q.L * 0.6 && a < q.L - 0.5 ? a + (q.L - a) * 0.35 : q.L * 0.95); }
      if (h.tool === 'prune' && q.from && sh.some(o => !o.cut && !o.fixed && !handOver(sh, q.id, 0).some(x => x[0] === o))) add(q, Math.min(2, q.L * 0.25));
      if (h.tool === 'bend' && q.L > 6 && !q.nb && (!many || q.main || q.bd)) { if (q.bd) q.bd.forEach(b => { if (!b.u) M.push({ q, s: b.s, P: q.c.getPointAt(Math.min(1, b.s / q.L)), tie: 1 }); }); else add(q, q.L * 0.8); }
    }
    handDots();
  }
  // everything that comes off with a cut at s on stem id: [stem, from where]
  function handOver(sh, id, s) { const out = [], q = sh.find(x => x.id === id); if (!q) return out; out.push([q, s]); sh.forEach(x => { if (x.from && x.from[0] === id && x.from[1] >= s - 0.01) out.push(...handOver(sh, x.id, 0)); }); return out; }
  function handDots() {
    handClear(); const h = state.hand; if (!h || !h.marks.length) return;
    if (!markTex) { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'); g.fillStyle = 'rgba(2,12,16,0.55)'; g.beginPath(); g.arc(32, 32, 24, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.arc(32, 32, 22, 0, TAU); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(32, 32, 8, 0, TAU); g.fill(); markTex = new T.CanvasTexture(cv); }
    for (const kind of [0, 1, 2]) { // plain, tie, chosen
      const L = h.marks.filter(m => (m === h.sel ? 2 : m.tie ? 1 : 0) === kind); if (!L.length) continue;
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(L.flatMap(m => [m.P.x, m.P.y, m.P.z]), 3));
      const pt = new T.Points(g, new T.PointsMaterial({ size: (kind === 2 ? 30 : 20) * IR.getPixelRatio(), sizeAttenuation: false, map: markTex, color: [0x3ff3ff, 0x7dff9a, 0xffffff][kind], transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); pt.renderOrder = 20; hgrp.add(pt);
    }
    if (h.sel && !h.sel.tie) for (const [q, s] of handOver(h.sh, h.sel.q.id, h.sel.s)) handLine(q, s, 0xff5a4d);
  }
  function handLine(q, s0, col) { const pts = []; for (let i = 0; i <= 16; i++) pts.push(q.c.getPointAt(clamp(lerp(s0 / q.L, 1, i / 16), 0, 1))); const m = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 24, q.r0 + 0.22, 6), lineMat[col] || (lineMat[col] = new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.6, depthTest: false, fog: false, toneMapped: false }))); m.renderOrder = 19; hgrp.add(m); return m; }
  const scr = v => { const el = IR.domElement, q = v.clone().setY(v.y + HY).project(icam); return q.z < 1 ? [(q.x + 1) / 2 * el.clientWidth, (1 - q.y) / 2 * el.clientHeight] : [-1e4, -1e4]; };
  function inspectHand(tool, cb) { if (!state) return; state.hand = tool ? { tool, cb, marks: [], sh: [] } : null; state.pick = null; state.tk = ''; if (tool) state.rv = 1; handSync(); } // no slow reveal while working
  function handTap(e) {
    const h = state.hand, b = IR.domElement.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; if (h.pend || state.job) return;
    if (h.tool === 'leaf') {
      for (const [dx, dy] of [[0, 0], [7, 0], [-7, 0], [0, 7], [0, -7]]) { const it = hitAt(e.clientX + dx, e.clientY + dy), k = it && it.info && it.info.lk; if (!k) continue;
        igrp.children.forEach(m => { let ch = false; (m.userData.items || []).forEach(q => { if (q.info && q.info.lk === k) { m.geometry.index.array.fill(0, q.t0 * 3, q.t1 * 3); const lo = m.geometry.userData.lo; if (lo) { lo.array.fill(0, q.l0, q.l1); lo.needsUpdate = true; } ch = true; } }); if (ch) m.geometry.index.needsUpdate = true; }); IR.shadowMap.needsUpdate = true; // gone at once, without building the plant again
        h.cb({ type: 'leaf', op: { t: 'leaf', key: k, share: 0.9 / Math.max(6, h.leaves--) } }); return; }
      h.cb({ type: 'none' }); return;
    }
    let best = null, bd = 34; for (const m of h.marks) { const q = scr(m.P), d = Math.hypot(q[0] - x, q[1] - y); if (d < bd) { bd = d; best = m; } }
    if (h.tool === 'bend' && best && !best.tie) best = null;
    h.sel = best; handDots(); if (!best) { h.cb({ type: 'none' }); return; }
    const q = best.q, len = L => L.reduce((a, [o, s]) => a + Math.max(0, o.L - s) * (o.main ? 1 : 0.6), 0);
    if (best.tie) { h.cb({ type: 'sel', tie: 1, op: { t: 'untie', id: q.id }, set: hourNow(state.p) - q.bd[0].h >= 120 }); return; }
    const loss = clamp(len(handOver(h.sh, q.id, best.s)) / Math.max(1, len(h.sh.map(o => [o, 0]))), 0, 1);
    h.cb({ type: 'sel', free: q.free, left: Math.max(1, Math.round(q.at.filter(a => a < best.s).length * (q.id === 'T' ? Math.min(1, state.p.nodes / q.n) : 1))), loss, main: q.main, op: { t: h.tool, id: q.id, s: Math.round(best.s * 100) / 100, L: Math.round(q.L0 * 100) / 100, n: q.n, main: q.main ? 1 : 0, loss: Math.round(loss * 1000) / 1000 } });
  }
  function handGrab(e) { // the stem under the finger, if any
    const h = state.hand, b = IR.domElement.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let hit = null, bd = e.pointerType === 'mouse' ? 18 : 32; if (state.job) return false;
    if (h.pend) { const q = scr(h.pend.Q), d = Math.hypot(q[0] - x, q[1] - y); if (d > 60) return false; h.pend.pl.setFromNormalAndCoplanarPoint(icam.getWorldDirection(V(0, 0, 0)), h.pend.Q.clone().setY(h.pend.Q.y + HY)); h.grab = h.pend; return true; } // not tied yet: take hold of it again
    for (const q of h.sh) { if (q.fixed || q.nb || q.L < 6) continue; const n = Math.ceil(q.L / 1.5); for (let i = 0; i <= n; i++) { const s = q.L * i / n; if (s < Math.max(3.5, q.L * 0.25)) continue; const P = q.c.getPointAt(Math.min(1, s / q.L)), w = scr(P), d = Math.hypot(w[0] - x, w[1] - y) - (q.main ? 3 : 0); if (d < bd) { bd = d; hit = { q, s: Math.min(s, q.L * 0.96), Q: P }; } } }
    if (!hit) return false;
    const { q, s } = hit, p = state.p, age = p.ageH / 24, ct = q.from && /[a-d]$/.test(q.id) && p.train.hand && p.train.hand.cut[q.from[0]], wood = ct ? clamp(((hourNow(p) - ct.h) / 24 - 14) / 60, 0, 0.7) : clamp((age - 22) / 60, 0, 0.8) * (q.main ? 1 : 0.6), f = wood * 0.55;
    const lo = (q.bd || []).filter(b => b.s < s - q.L * 0.12).pop(), sF = lo ? lo.s : s * f, src = lo ? q.c : q.c0;
    h.sel = null; h.grab = h.pend = Object.assign(hit, { wood, f, sF, l: s - sF, P: src.getPointAt(clamp(sF / q.L, 0, 1)), t: src.getTangentAt(clamp(sF / q.L, 0, 1)), B: q.c.getPoint(0), Q0: hit.Q.clone(), r: lerp(q.r0, q.r1, s / q.L), pl: new T.Plane().setFromNormalAndCoplanarPoint(icam.getWorldDirection(V(0, 0, 0)), hit.Q.clone().setY(hit.Q.y + HY)), moved: false });
    return true;
  }
  function handMove(e) {
    const g = state.hand.grab, b = IR.domElement.getBoundingClientRect(), X = V(0, 0, 0); ray.setFromCamera({ x: (e.clientX - b.left) / b.width * 2 - 1, y: -((e.clientY - b.top) / b.height) * 2 + 1 }, icam); if (!ray.ray.intersectPlane(g.pl, X)) return; X.y -= HY;
    if (!g.moved && X.distanceTo(g.Q0) < g.l * 0.04) return; g.moved = true;
    const cd = V(Math.sin(state.yaw), 0, Math.cos(state.yaw)), v = X.sub(g.P), d = v.length(), mn = g.l * 0.72; if (v.y + g.P.y < 1) v.y = 1 - g.P.y;
    if (d < mn) { const bq = v.dot(cd), cq = v.lengthSq() - mn * mn; v.addScaledVector(cd, -bq + Math.sqrt(Math.max(0, bq * bq - cq))); } // pushed down toward its own base, a stem swings out to the side: toward the player
    if (v.length() > g.l * 0.96) v.setLength(g.l * 0.96); if (v.y + g.P.y < 1) v.y = 1 - g.P.y;
    let Q = g.P.clone().add(v), st = handStrain(g.P, g.t, Q, g.l, g.r, g.wood); const LIM = 1.25;
    if (st > LIM) { const A = g.t.clone().multiplyScalar(g.l * 0.96), W = v.clone(), n0 = W.length(); let lo = 0, hi = 1; for (let i = 0; i < 9; i++) { const k = (lo + hi) / 2, u = A.clone().lerp(W, k).setLength(lerp(g.l * 0.96, n0, k)); if (handStrain(g.P, g.t, g.P.clone().add(u), g.l, g.r, g.wood) > LIM) hi = k; else lo = k; } Q = g.P.clone().add(A.lerp(W, lo).setLength(lerp(g.l * 0.96, n0, lo))); st = LIM; } // the stem will not give any further
    g.Q = Q; g.strain = st; g.dirty = true;
  }
  let lightMs = 0;
  function handLight() { // the stand-in: the whole plant, light, with the stem where the finger holds it
    const h = state.hand, g = h && h.pend; if (!g || !g.dirty) return; g.skip = (g.skip || 0) + 1; if (g.skip < lightMs / 22) return; g.skip = 0; g.dirty = false; // slow phones: every second or third frame
    const p = state.p, t0 = performance.now(), hd = p.train.hand ? JSON.parse(JSON.stringify(p.train.hand)) : SIM.handNew(p), op = handOp(g);
    hd.bend[g.q.id] = (hd.bend[g.q.id] || []).filter(b => Math.abs(b.s - g.s) > op.L * 0.12).concat([{ s: g.s, q: op.q, f: g.f, H: SIM.handH({ train: { hand: hd }, natH: p.natH }), h: hourNow(p) }]).sort((a, b) => a.s - b.s).slice(-3);
    const m = build(Object.assign({}, p, { train: Object.assign({}, p.train, { hand: hd }) }), state.S, { far: 3 }); m.userData.light = true;
    handClear(true); hgrp.add(m); igrp.visible = false; const q = m.userData.shoots.find(x => x.id === g.q.id); if (q) handLine(q, 0, g.strain > 1 ? 0xff5a4d : g.strain > 0.8 ? 0xffb547 : 0x7dff9a);
    lightMs = lerp(lightMs || 20, performance.now() - t0, 0.4); IR.shadowMap.needsUpdate = true;
  }
  const handOp = g => ({ t: 'bend', id: g.q.id, s: Math.round(g.s * 100) / 100, L: g.q.L, q: [g.Q.x - g.B.x, g.Q.y - g.B.y, g.Q.z - g.B.z].map(v => Math.round(v * 100) / 100), f: Math.round(g.f * 100) / 100, strain: Math.round((g.strain || 0) * 100) / 100 });
  function handDrop() { const h = state.hand, g = h.grab; h.grab = null; if (!g) return; if (!g.moved) { h.pend = null; return; } h.cb({ type: 'held', op: handOp(g), strain: g.strain }); }
  const inspectHandBusy = () => !!(state && state.hand && state.hand.pend);
  function inspectHandCancel() { if (state && state.hand) handSync(); }
  function inspectUpdate(p) { if (!state) return; state.p = p; state.job = { sig: 'up' + Math.random(), reset: state.wait }; }
  function inspectClose() { cancelAnimationFrame(raf); state = null; handClear(true); if (IR && IR.domElement.parentNode) IR.domElement.parentNode.removeChild(IR.domElement); if (IR) { try { IR.setSize(1, 1, false); IR.renderLists.dispose(); } catch (e) { } } dofFree(); if (igrp) { iscene.remove(igrp); disposeGroup(igrp); igrp = null; } }
  // where the plant sits on screen (CSS px inside the Inspect canvas), so Inspect can float its aroma round it; zoomed in, it is the visible part
  const _bb = new T.Box3(), _pv = new T.Vector3();
  function inspectBox() {
    if (!state || !igrp || !icam) return null;
    const el = IR.domElement, w = el.clientWidth, h = el.clientHeight; if (!w || !h) return null;
    if (!igrp.userData.bb) igrp.userData.bb = new T.Box3().setFromObject(igrp);
    const b = igrp.userData.bb; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < 8; i++) { _pv.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(icam); if (_pv.z > 1) continue; const x = (_pv.x + 1) / 2 * w, y = (1 - _pv.y) / 2 * h; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (x0 > x1) return null;
    return { x0: Math.max(0, x0), y0: Math.max(0, y0), x1: Math.min(w, x1), y1: Math.min(h, y1), w, h };
  }

  /* ---------- the film camera (js/reel.js): Inspect's stage, lights and lens, but every frame is asked for by hand at its own time,
     so a shared video is smooth however slow the device is ---------- */
  let FILM = null;
  function filmOpen(o) {
    if (state && !FILM) inspectClose(); if (!inspectInit()) return false; cancelAnimationFrame(raf);
    if (!FILM) FILM = { look }; look = Object.assign({}, FILM.look, { rim: true, back: true, spark: true, reveal: false, blur: 'on', mood: MOODS[o.mood] ? o.mood : 'studio' });
    const w = o.w, h = o.h, keep = state && state.film && igrp && state.w === w && state.h === h;
    IR.setPixelRatio(1); IR.setSize(w, h, false); icam.aspect = w / h; icam.clearViewOffset(); icam.updateProjectionMatrix(); FILM.w = w; FILM.h = h;
    if (!keep) state = { film: 1, w, h, p: null, S: null, host: { clientWidth: w, clientHeight: h }, yaw: 0, pitch: 0, dist: 1, target: V(0, 0, 0), pointers: new Map(), anim: null, sx: 0, sy: 0, sx1: 0, sy1: 0, pick: null, trk: null, still: true, rv: 1, now: 0, dof: 1, held: 0 };
    handClear(true); lookApply(); return true;
  }
  async function filmLoad(p, S) { // builds the plant a slice at a time and answers with what there is to point the camera at
    if (!FILM || !state) return null; const s = state, sig = 'film' + Math.random(); s.p = p; s.S = S; let g = null, bad = 0;
    while (!g) { try { g = softBuild('film', sig, p, S, { hi: true, inspect: true }, IR); } catch (e) { if (++bad > 2) throw e; } if (!g) await new Promise(q => setTimeout(q, 0)); if (state !== s) return null; }
    for (const m of g.children) if (m.userData.key === 'post' && p.stage === 'seedling' && p.height < 45) m.visible = false; // the seedling's plastic name tag would fill the frame
    rebuildInspect(true, g); iplat.visible = true; iplat.userData.scan = -1; iplat.userData.ring.visible = false; igrp.updateMatrixWorld(true);
    const M = s.trk, arr = v => v.toArray(), H = igrp.userData.H || 10, bb = new T.Box3().setFromObject(igrp), out = { H, top: arr(M.top), leaves: M.leaves.map(arr), crown: M.crown, wide: M.hr, potH: M.potH, home: { t: arr(s.home.t), d: s.home.d }, box: [arr(bb.min), arr(bb.max)], hero: [] };
    const cl = (igrp.userData.colas || []).slice().sort((a, b) => b.c[1] - a.c[1] || b.w - a.w), hi = cl.length ? cl[0].c[1] : 0;
    out.hero = cl.filter(c => c.c[1] > hi * 0.55).sort((a, b) => (b.main - a.main) || b.w * b.l - a.w * a.l).slice(0, 4).map(c => ({ k: 'cola', c: [c.c[0], c.c[1] - 1.7, c.c[2]], d: c.d, r: c.w / 2, l: c.l }));
    if (!out.hero.length) out.hero = filmFruit(); if (!out.hero.length) out.hero = filmFlower();
    return out;
  }
  // loose parts of a mesh: every fruit is its own island of triangles. Best seen from the front first
  function filmFruit() {
    const L = [], ms = [], v = V(0, 0, 0);
    igrp.traverse(o => {
      if (!o.isMesh || !o.geometry.index) return; ms.push(o); if (!o.userData.fruit) return; const P = o.geometry.attributes.position, I = o.geometry.index, p = new Int32Array(P.count); for (let i = 0; i < p.length; i++) p[i] = i;
      const f = x => { while (p[x] !== x) x = p[x] = p[p[x]]; return x; }; for (let q = 0; q < I.count; q += 3) { const a = f(I.getX(q)); p[f(I.getX(q + 1))] = a; p[f(I.getX(q + 2))] = a; }
      const M = new Map(); for (let i = 0; i < P.count; i++) { const k = f(i); let m = M.get(k); if (!m) M.set(k, m = { b: new T.Box3(), n: 0 }); m.n++; m.b.expandByPoint(v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld)); }
      for (const m of M.values()) if (m.n > 20) L.push({ c: m.b.getCenter(V(0, 0, 0)), r: m.b.getSize(V(0, 0, 0)).length() / 2 });
    });
    if (!L.length) return []; const R = Math.max(...L.map(f => f.r)), d = V(Math.sin(0.6), 0.1, Math.cos(0.6)).normalize(), rc = new T.Raycaster();
    const C = L.filter(f => f.r > R * 0.6).sort((a, b) => b.c.dot(d) + b.r - a.c.dot(d) - a.r).slice(0, 10);
    C.forEach(f => { rc.set(f.c.clone().addScaledVector(d, f.r * 14), d.clone().negate()); rc.far = f.r * 12.6; f.s = rc.intersectObjects(ms, false).length ? 0 : 1; });
    return C.sort((a, b) => b.s - a.s || b.r - a.r).slice(0, 4).map(f => ({ k: 'fruit', c: f.c.toArray(), r: f.r }));
  }
  function filmFlower() { // petals: the flower heads that sit highest and nearest the camera
    const pts = [], v = V(0, 0, 0); igrp.traverse(o => { if (!o.isMesh || !/^(petal|fp_petal|flw|floret|dcenter|cat|fcalyx|msac)/.test(o.userData.key || '')) return; const P = o.geometry.attributes.position, st = Math.max(1, Math.floor(P.count / 1500)); for (let i = 0; i < P.count; i += st) pts.push(v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld).clone()); });
    if (pts.length < 12) return []; const H = igrp.userData.H || 20, d = V(Math.sin(0.6) * 0.5, 1, Math.cos(0.6) * 0.5), out = [], R = clamp(H * 0.06, 1.2, 4);
    let left = pts.sort((a, b) => b.dot(d) - a.dot(d)); while (left.length > 8 && out.length < 4) { const s = left[0], near = left.filter(q => q.distanceTo(s) < R * 1.8), b = new T.Box3().setFromPoints(near), c = b.getCenter(V(0, 0, 0)); out.push({ k: 'flower', c: c.toArray(), r: Math.max(0.8, b.getSize(V(0, 0, 0)).length() / 2) }); left = left.filter(q => q.distanceTo(c) > R * 3); }
    return out;
  }
  // one frame: t seconds; at [x,y,z]; dist, yaw, pitch; rack: focus distance (1 = on the subject); lens: blur size; rv: how far the lights are up; grow: size of the plant against its built size
  function filmFrame(o, pins) {
    const s = state; if (!s || !s.film || !igrp) return null;
    if (o.grow && igrp.scale.x !== o.grow) { igrp.scale.setScalar(o.grow); IR.shadowMap.needsUpdate = true; } igrp.updateMatrixWorld(true);
    s.yaw = o.yaw; s.pitch = o.pitch; s.dist = o.dist; s.target.set(...o.at); s.rv = o.rv == null ? 1 : o.rv; s.rack = o.rack || 1; s.lens = o.lens || 1.4;
    const cp = Math.cos(s.pitch); icam.position.set(s.target.x + Math.sin(s.yaw) * cp * s.dist, s.target.y + Math.sin(s.pitch) * s.dist, s.target.z + Math.cos(s.yaw) * cp * s.dist); icam.lookAt(s.target);
    icam.near = clamp(s.dist * 0.04, 0.4, 2); icam.updateProjectionMatrix(); icam.updateMatrixWorld();
    iplat.userData.disc.rotation.z = o.t / 26; WIND.t.value = 40 + o.t; WIND.amp.value = clamp(s.dist / s.home.d, 0.2, 1) * 0.8;
    lookLights(s); iplat.visible = o.dial !== false; if (igrp.userData.frostG) frostStep(igrp.userData.frostG, icam, s.h); lookRender(s, IR.domElement, 1000);
    return (pins || []).map(a => { const q = V(...a).multiplyScalar(1).project(icam); return { x: (q.x + 1) / 2, y: (1 - q.y) / 2, on: q.z < 1 && Math.abs(q.x) < 0.96 && Math.abs(q.y) < 0.96 }; });
  }
  function filmClose() { if (!FILM) return; look = FILM.look; FILM = null; if (state) { state.rack = 1; } inspectClose(); }
  function inspectHome(turn) { if (!state || !state.home) return; const a = turn && state.anim; flyTo(state.home.t.clone(), state.home.d); if (a) Object.assign(state.anim, { y0: a.y0, y1: a.y1, p0: a.p0, p1: a.p1 }); }

  // camera control for scripted views: dist is a fraction of the home distance, ty a fraction of plant height
  function inspectView(yaw, pitch, dist, ty, animate) {
    if (!state) return; if (state.wait) { state.then = () => inspectView(yaw, pitch, dist, ty, animate); return; } const t1 = V(state.home.t.x, (igrp.userData.H || 30) * ty, state.home.t.z), d1 = (dist >= 1 ? state.home.d : state.home.v) * dist;
    if (!animate) { state.anim = null; state.yaw = yaw; state.pitch = pitch; state.dist = d1; state.target.copy(t1); return; }
    state.anim = { k: 0, t0: state.target.clone(), t1, d0: state.dist, d1, y0: state.yaw, y1: yaw, p0: state.pitch, p1: pitch };
  }

  // frame the fruit: aim at where the fruit actually hangs, close enough to see skins and calyxes
  function inspectFruit(animate) {
    if (state && state.wait) { state.then = () => inspectFruit(animate); return true; }
    if (!state || !igrp) return false;
    const bb = new T.Box3(); let n = 0; igrp.updateMatrixWorld(true);
    igrp.traverse(o => { if (o.userData && o.userData.fruit) { bb.expandByObject(o); n++; } });
    if (!n || bb.isEmpty()) return false;
    const c = bb.getCenter(new T.Vector3()), sz = bb.getSize(new T.Vector3()), d1 = clamp(Math.max(sz.x, sz.y, sz.z) * 1.15, 14, state.home.d * 0.7);
    if (!animate) { state.anim = null; state.yaw = 0.9; state.pitch = 0.12; state.dist = d1; state.target.copy(c); return true; }
    state.anim = { k: 0, t0: state.target.clone(), t1: c, d0: state.dist, d1, y0: state.yaw, y1: 0.9, p0: state.pitch, p1: 0.12 }; return true;
  }

  /* ---------- the grow room itself, in 3D ----------
   * The whole tent (reflective walls, frame, LED fixtures with their own spotlights, fan, filter,
   * ducting, gear, fabric pots and the plants) is a real lit scene. It renders only when something
   * changes and is drawn into the 2D canvas, which keeps the HUD overlays working unchanged. */
  let rLost = false;
  const camOK = c => c && isFinite(c.t.x + c.t.y + c.t.z + c.p.x + c.p.y + c.p.z);
  let RR = null, rscene = null, rcam = null, rstat = null, rdyn = null, roomKeyS = '', roomKeyD = '', envRT = null;
  let rSway = false, gSway = false, shadowMode = ''; // shadowMode: which view (room, garden, lab) last drew on RR
  const rplants = new Map(); let rLastBuild = 0, rCam = null, rNeed = true, rDims = '';

  let mylarMat = null, frameMat = null, blackMat = null, alMat = null, darkMat = null, whiteMat = null;
  function mylarTextures() {
    const N = 512, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d');
    const bv = document.createElement('canvas'); bv.width = bv.height = N; const b = bv.getContext('2d');
    g.fillStyle = '#c3c8cc'; g.fillRect(0, 0, N, N); b.fillStyle = '#808080'; b.fillRect(0, 0, N, N);
    // diamond-embossed film
    const dd = 16;
    for (let y = 0; y < N; y += dd) for (let x = 0; x < N; x += dd) {
      const ox = (y / dd) % 2 ? dd / 2 : 0, cx = x + ox, cy = y;
      b.fillStyle = `rgb(${150 + hash(x, y) * 30 | 0},${150 + hash(x, y) * 30 | 0},${150 + hash(x, y) * 30 | 0})`;
      b.beginPath(); b.moveTo(cx, cy - dd * 0.45); b.lineTo(cx + dd * 0.45, cy); b.lineTo(cx, cy + dd * 0.45); b.lineTo(cx - dd * 0.45, cy); b.closePath(); b.fill();
    }
    // big soft creases where the film hangs
    for (let i = 0; i < 26; i++) {
      const x = hash(i, 1) * N, w = 6 + hash(i, 2) * 30, a = 0;
      for (const [ctx, c0, c1] of [[g, 'rgba(255,255,255,0.10)', 'rgba(0,0,0,0.12)'], [b, 'rgba(200,200,200,0.35)', 'rgba(40,40,40,0.35)']]) {
        ctx.save(); ctx.translate(x, N / 2); ctx.rotate(a);
        const gr = ctx.createLinearGradient(-w, 0, w, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.45, c0); gr.addColorStop(0.55, c1); gr.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = gr; ctx.fillRect(-w, -N, w * 2, N * 2); ctx.restore();
      }
    }
    for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(${hash(i, 9) > 0.5 ? '255,255,255' : '0,0,0'},0.05)`; g.fillRect(hash(i, 7) * N, hash(i, 8) * N, 2, 2); }
    const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.encoding = T.sRGBEncoding; t.anisotropy = 8;
    const bt = new T.CanvasTexture(bv); bt.wrapS = bt.wrapT = T.RepeatWrapping; bt.anisotropy = 8;
    return { t, bt };
  }
  function makeEnv() {
    // a soft studio-like environment so metal (mylar, aluminium) has something to reflect
    const es = new T.Scene();
    const room = new T.Mesh(new T.BoxGeometry(10, 6, 10), new T.MeshBasicMaterial({ color: 0x2a2d30, side: T.BackSide })); room.position.y = 2; es.add(room);
    const panel = (w, h, x, y, z, rx, ry, c) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: c, side: T.DoubleSide })); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); es.add(m); };
    panel(5, 3, 0, 4.9, 0, Math.PI / 2, 0, 0xfff4e6);
    panel(2, 4, -4.9, 2, 0, 0, Math.PI / 2, 0x8a9096); panel(2, 4, 4.9, 2, 0, 0, -Math.PI / 2, 0x6b7176);
    panel(10, 2, 0, 0.2, -4.9, 0, 0, 0x101214);
    const pm = new T.PMREMGenerator(RR); envRT = pm.fromScene(es, 0.03); pm.dispose();
    return envRT.texture;
  }
  // the shared room/garden/kitchen renderer; rebuilt from scratch if the phone drops the graphics context and never gives it back
  function rrRefresh() { try { const t = makeEnv(); if (rscene) rscene.environment = t; if (lscene) lscene.environment = t; if (gscene) gscene.environment = t; } catch (e) { } roomKeyS = ''; roomKeyD = ''; gKeyS = ''; gKeyD = ''; lKey = null; rDims = ''; gDims = ''; lDims = ''; rNeed = gNeed = lNeed = true; }
  let rLostT = 0;
  function makeRR() {
    const R0 = RR;
    RR = new T.WebGLRenderer({ antialias: !LOWMEM || (navigator.deviceMemory || 8) > 4, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); // edge smoothing on every phone with the memory for it (iPhones included); leaf edges also blend through alphaToCoverage
    setupRenderer(RR); RR.setClearColor(0x050606, 1); RR.toneMappingExposure = 1.0; RR.shadowMap.autoUpdate = false; // shadow maps redraw only when something other than the wind changed (see swayOnly)
    if (LOWMEM) RR.shadowMap.type = T.PCFShadowMap;
    const me = RR;
    RR.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); if (RR !== me) return; rLost = true; clearTimeout(rLostT); rLostT = setTimeout(() => { if (rLost && RR === me) { rLost = false; try { makeRR(); rrRefresh(); } catch (er) { rLost = true; } } }, 2500); }, false);
    RR.domElement.addEventListener('webglcontextrestored', () => { if (RR !== me) return; clearTimeout(rLostT); rLost = false; rrRefresh(); }, false);
    if (R0) { try { R0.dispose(); } catch (e) { } }
  }
  function roomInit() {
    makeRR();
    rscene = new T.Scene(); rscene.environment = makeEnv();
    rcam = new T.PerspectiveCamera(36, 1, 2, 4000);
    const mt = mylarTextures();
    mylarMat = new T.MeshStandardMaterial({ map: mt.t, bumpMap: mt.bt, bumpScale: 0.5, metalness: 0.6, roughness: 0.42, color: col3([222, 226, 230]), envMapIntensity: 0.8 });
    frameMat = new T.MeshStandardMaterial({ color: col3([26, 27, 29]), metalness: 0.4, roughness: 0.55 });
    blackMat = new T.MeshStandardMaterial({ color: col3([18, 19, 20]), metalness: 0.1, roughness: 0.85 });
    alMat = new T.MeshStandardMaterial({ color: col3([150, 154, 158]), metalness: 0.85, roughness: 0.32 });
    darkMat = new T.MeshStandardMaterial({ color: col3([34, 36, 38]), metalness: 0.5, roughness: 0.45 });
    whiteMat = new T.MeshStandardMaterial({ color: col3([226, 228, 226]), metalness: 0.05, roughness: 0.55 });
  }
  const box = (w, h, d, mat, x, y, z, parent) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const cyl = (r0, r1, h, mat, x, y, z, parent, seg, rx, rz) => { const m = new T.Mesh(new T.CylinderGeometry(r0, r1, h, seg || 20), mat); m.position.set(x, y, z); if (rx) m.rotation.x = rx; if (rz) m.rotation.z = rz; m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const rod = (a, b, r, mat, parent) => { const d = b.clone().sub(a), L = d.length(), m = new T.Mesh(new T.CylinderGeometry(r, r, L, 8), mat); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(UP, d.normalize()); m.castShadow = true; parent.add(m); return m; };
  function perfTex() {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256; const g = cv.getContext('2d');
    g.fillStyle = '#1a1b1c'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#050505';
    for (let y = 4; y < 256; y += 8) for (let x = (y / 8 % 2) * 4 + 4; x < 256; x += 8) { g.beginPath(); g.arc(x, y, 2.1, 0, TAU); g.fill(); }
    const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(4, 2); t.encoding = T.sRGBEncoding; return t;
  }
  let perfT = null;
  function ductCurve(pts, r, parent) { // ribbed flexible aluminium duct
    const c = new T.CatmullRomCurve3(pts), g = new T.TubeGeometry(c, 60, r, 16, false), P = g.attributes.position, n = g.attributes.normal;
    const segs = 61, rings = 17;
    for (let i = 0; i < P.count; i++) { const k = Math.floor(i / rings), f = 1 + 0.06 * Math.cos(k * 1.9); P.setXYZ(i, P.getX(i) + n.getX(i) * r * (f - 1), P.getY(i) + n.getY(i) * r * (f - 1), P.getZ(i) + n.getZ(i) * r * (f - 1)); }
    g.computeVertexNormals();
    const m = new T.Mesh(g, alMat); m.castShadow = true; parent.add(m); return m;
  }
  function fixtureMesh(c, on, cellW, parent, x, z, ceilY, oy) {
    const L = SIM.lightModel(c); if (!L) return null;
    const y = Math.min(c.height + (oy || 0), ceilY - 8), pro = L.tier === 'Pro', spec = L.spectrum, glow = on ? clamp(c.dim / 100, 0.05, 1) : 0;
    const emi = new T.MeshStandardMaterial({ color: col3([238, 232, 222]), map: L.kind === 'bars' || L.kind === 'board' ? ledTex() : null, emissive: col3(mix(spec, [255, 255, 255], 0.45)), emissiveMap: L.kind === 'bars' || L.kind === 'board' ? ledTex() : null, emissiveIntensity: on ? 0.6 + glow * 2.4 : 0, roughness: 0.4 });
    const grp = new T.Group(); grp.position.set(x, y, z); parent.add(grp);
    let fw = Math.min(cellW * 0.86, L.kind === 'bars' ? (pro ? 100 + Math.min(30, (L.watts - 600) * 0.04) : L.watts > 400 ? 105 : 88) : L.kind === 'tubes' ? 95 : L.kind === 'board' ? 46 + L.watts * 0.12 : 60), fd = fw * (L.kind === 'tubes' ? 0.5 : L.kind === 'hood' ? 0.7 : 0.9);
    if (L.kind === 'bars') {
      const n = pro ? (L.watts >= 1000 ? 12 : 10) : L.watts > 400 ? 8 : 6, bw = fw / n * 0.55, barM = pro ? whiteMat : alMat;
      box(fw, 2.2, 3, darkMat, 0, 3, -fd / 2 + 1.5, grp); box(fw, 2.2, 3, darkMat, 0, 3, fd / 2 - 1.5, grp);
      for (let i = 0; i < n; i++) { const bx = -fw / 2 + (i + 0.5) * fw / n; box(bw, 2.4, fd, barM, bx, 1.2, 0, grp); box(bw * 0.7, 0.4, fd * 0.96, emi, bx, -0.1, 0, grp); for (let k = 0; k < 6; k++) box(bw * 0.9, 0.5, 0.25, darkMat, bx, 2.6, -fd / 2 + (k + 0.5) * fd / 6, grp); }
      if (pro) { box(fw * 0.5, 6, 14, whiteMat, 0, 7, 0, grp); box(fw * 0.42, 0.8, 0.6, new T.MeshBasicMaterial({ color: on ? 0x3cf0c8 : 0x224a44 }), 0, 7, 7.4, grp); for (const e of [-1, 1]) box(fw, 1.4, 1.4, new T.MeshBasicMaterial({ color: on ? 0x3cf0c8 : 0x1c3a36 }), 0, 2.6, e * (fd / 2 + 1), grp); }
      else lightDriver(grp, 0, 6.5, 0, 22, 12);
    } else if (L.kind === 'board') {
      box(fw, 2, fd, alMat, 0, 1, 0, grp); box(fw * 0.96, 0.3, fd * 0.96, emi, 0, -0.05, 0, grp);
      for (let k = 0; k < 9; k++) box(fw * 0.98, 1.4, 0.4, darkMat, 0, 2.6, -fd / 2 + (k + 0.5) * fd / 9, grp);
      lightDriver(grp, 0, 5.5, 0, 18, 10);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(0.9, 0.9, 1.2, alMat, sx * fw * 0.44, 2.2, sz * fd * 0.44, grp, 8);
    } else if (L.kind === 'hood') {
      const h = new T.Mesh(new T.CylinderGeometry(fw * 0.22, fw * 0.5, 14, 4, 1, true), new T.MeshStandardMaterial({ color: col3([210, 214, 218]), metalness: 0.9, roughness: 0.25, side: T.DoubleSide })); h.rotation.y = Math.PI / 4; h.position.y = 4; h.scale.z = 0.75; h.castShadow = true; grp.add(h);
      const bulb = cyl(2.2, 2.2, fw * 0.55, emi, 0, 2, 0, grp, 12, 0, Math.PI / 2); bulb.castShadow = false;
      box(16, 7, 10, blackMat, 0, 14, 0, grp);
    } else {
      box(fw, 3, fd, whiteMat, 0, 2, 0, grp);
      for (let k = 0; k < 4; k++) { const t = cyl(1.1, 1.1, fw * 0.94, emi, 0, -0.2, -fd / 2 + (k + 0.5) * fd / 4, grp, 10, 0, Math.PI / 2); t.castShadow = false; }
    }
    // power cord looping from the driver to the tent pole
    cable(parent, [V(x + 8, y + 7, z + 2), V(x + 20, y + 14, z + 6), V(x + cellW * 0.42, ceilY - 6, z + 10)], 0.35);
    // ratchet hangers up to the crossbar
    for (const sx of [-1, 1]) {
      const a = V(x + sx * fw * 0.32, y + 7, z), b = V(x + sx * fw * 0.24, ceilY - 2, z);
      rod(a, b, 0.18, blackMat, parent);
      box(1.6, 4, 1.2, blackMat, b.x, b.y - (b.y - a.y) * 0.4, z, parent);
    }
    return { y, fw, fd, glow, spec };
  }
  // Joins still parts that look alike into one mesh each. A full room of LED bars was about 1,800 separate boxes and rods, each its own draw call every frame.
  function bakeStatic(grp) {
    const sets = new Map(); grp.updateMatrixWorld(true); const inv = grp.matrixWorld.clone().invert();
    grp.traverse(o => { if (!o.isMesh || !o.visible || Array.isArray(o.material)) return; const m = o.material, hex = c => c ? c.getHexString() : '';
      const k = [m.type, hex(m.color), hex(m.emissive), m.emissiveIntensity, m.map && m.map.uuid, m.emissiveMap && m.emissiveMap.uuid, m.bumpMap && m.bumpMap.uuid, m.normalMap && m.normalMap.uuid, m.metalness, m.roughness, m.envMapIntensity, m.side, m.transparent, m.opacity, m.vertexColors, o.castShadow, o.receiveShadow].join('|');
      let s = sets.get(k); if (!s) sets.set(k, s = { o, list: [] }); s.list.push(o); });
    const out = [];
    for (const { o, list } of sets.values()) {
      let nv = 0, ni = 0; for (const m of list) { const g = m.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
      const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), I = new Uint32Array(ni), M = new T.Matrix4(), NM = new T.Matrix3(), v = new T.Vector3(); let a = 0, b = 0;
      for (const m of list) { const g = m.geometry, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; M.multiplyMatrices(inv, m.matrixWorld); NM.getNormalMatrix(M);
        for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(M).toArray(P, (a + i) * 3); v.fromBufferAttribute(n, i).applyMatrix3(NM).normalize().toArray(N, (a + i) * 3); if (u) { U[(a + i) * 2] = u.getX(i); U[(a + i) * 2 + 1] = u.getY(i); } }
        if (g.index) for (let i = 0; i < g.index.count; i++) I[b++] = g.index.getX(i) + a; else for (let i = 0; i < p.count; i++) I[b++] = a + i;
        a += p.count; }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('uv', new T.BufferAttribute(U, 2)); g.setIndex(new T.BufferAttribute(I, 1));
      const mesh = new T.Mesh(g, o.material); mesh.castShadow = o.castShadow; mesh.receiveShadow = o.receiveShadow; out.push(mesh);
    }
    grp.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); while (grp.children.length) grp.remove(grp.children[0]);
    for (const m of out) grp.add(m);
  }
  function potFor(p) {
    const potH = SIM.potH(p), g = potMesh(p, true); g.position.y = potH;
    const rad = Math.max(8, potH * 0.62), want = 16 * Math.cbrt(SIM.potL(p) / 19) * (p.mk === 'hydro' ? 1 : 1);
    const k = clamp(want / rad, 0.6, 1.6); g.scale.set(k, 1, k);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }
  /* ---------- gear details ---------- */
  const gtxC = {};
  function gearLabel(a, b, bg, fg) { const k = a + b + bg + fg; return gtxC[k] || (gtxC[k] = canvasTex(256, (g, N) => { g.fillStyle = bg; g.fillRect(0, 0, N, N); g.fillStyle = fg; g.font = '700 46px sans-serif'; g.textAlign = 'center'; g.fillText(a, N / 2, N * 0.45); g.font = '600 22px sans-serif'; g.fillText(b, N / 2, N * 0.66); g.fillRect(N * 0.2, N * 0.74, N * 0.6, 3); }, [1, 1])); }
  function ledTex() { return gtxC.led || (gtxC.led = canvasTex(128, (g, N) => { g.fillStyle = '#d8d4cc'; g.fillRect(0, 0, N, N); for (let y = 4; y < N; y += 8) for (let x = 4; x < N; x += 8) { g.fillStyle = (x + y) % 24 === 0 ? '#ffd9b0' : '#fff8ec'; g.beginPath(); g.arc(x, y, 2.4, 0, TAU); g.fill(); g.strokeStyle = 'rgba(0,0,0,.25)'; g.stroke(); } }, [3, 3])); }
  function slatTex(col, dark) { const k = 'slat' + col + dark; return gtxC[k] || (gtxC[k] = canvasTex(128, (g, N) => { g.fillStyle = col; g.fillRect(0, 0, N, N); for (let y = 0; y < N; y += 8) { g.fillStyle = dark; g.fillRect(4, y + 2, N - 8, 3.5); } }, [1, 1])); }
  function lcdTex(txt, col) { const k = 'lcd' + txt + col; return gtxC[k] || (gtxC[k] = canvasTex(128, (g, N) => { g.fillStyle = '#0a0d0e'; g.fillRect(0, 0, N, N); g.fillStyle = col; g.font = '700 54px monospace'; g.textAlign = 'center'; g.fillText(txt, N / 2, N * 0.62); }, [1, 1])); }
  function cable(parent, pts, r) { const c = new T.CatmullRomCurve3(pts), m = new T.Mesh(new T.TubeGeometry(c, 40, r || 0.45, 6, false), blackMat); m.castShadow = true; parent.add(m); return m; }
  function lightDriver(grp, x, y, z, w, dd) { // finned driver box with a label and a dimmer knob
    box(w, 4, dd, blackMat, x, y, z, grp);
    for (let k = 0; k < 7; k++) box(w * 0.94, 2.4, 0.5, darkMat, x, y + 3, z - dd / 2 + (k + 0.5) * dd / 7, grp);
    const lb = new T.Mesh(new T.PlaneGeometry(w * 0.5, 2.6), new T.MeshStandardMaterial({ map: gearLabel('DRIVER', 'DIMMABLE 0-10V', '#d8d8d4', '#111'), roughness: 0.6 })); lb.position.set(x, y, z + dd / 2 + 0.05); grp.add(lb);
    cyl(1.3, 1.3, 1.6, alMat, x + w / 2 - 3, y, z + dd / 2 + 0.6, grp, 12, Math.PI / 2);
  }
  function gearDehum(grp, x, z) {
    const g = new T.Group(); g.position.set(x, 0, z); grp.add(g); const W = 26, H = 44, D = 22;
    box(W, H - 4, D, whiteMat, 0, (H - 4) / 2 + 2, 0, g); box(W - 2, 3, D - 2, whiteMat, 0, H - 0.5, 0, g);
    const gr = new T.Mesh(new T.PlaneGeometry(W - 6, 12), new T.MeshStandardMaterial({ map: slatTex('#e6e6e2', '#3a3c3e'), roughness: 0.5 })); gr.position.set(0, H - 9, D / 2 + 0.05); g.add(gr);
    const lcd = new T.Mesh(new T.PlaneGeometry(8, 4.5), new T.MeshBasicMaterial({ map: lcdTex('55%', '#3cf0c8') })); lcd.position.set(-4, H - 19, D / 2 + 0.06); g.add(lcd);
    for (let i = 0; i < 3; i++) { const b = new T.Mesh(new T.CircleGeometry(1, 12), new T.MeshStandardMaterial({ color: col3([60, 64, 68]) })); b.position.set(4 + i * 3, H - 19, D / 2 + 0.06); g.add(b); }
    const tank = new T.Mesh(new T.PlaneGeometry(W - 8, 12), new T.MeshStandardMaterial({ color: col3([150, 190, 210]), transparent: true, opacity: 0.55, roughness: 0.1 })); tank.position.set(0, 10, D / 2 + 0.06); g.add(tank);
    box(10, 1.6, 1.2, darkMat, 0, 17.5, D / 2 + 0.4, g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(1.6, 1.6, 2, blackMat, sx * (W / 2 - 3), 1, sz * (D / 2 - 3), g, 10);
  }
  function gearHum(grp, x, z) {
    const g = new T.Group(); g.position.set(x, 0, z); grp.add(g);
    cyl(8, 9, 10, whiteMat, 0, 5, 0, g, 28);
    const tank = cyl(7.6, 7.8, 14, new T.MeshStandardMaterial({ color: col3([140, 200, 230]), transparent: true, opacity: 0.45, roughness: 0.05 }), 0, 17, 0, g, 28); tank.castShadow = false;
    cyl(7, 7.6, 2, whiteMat, 0, 25, 0, g, 28); cyl(2.4, 3, 4, whiteMat, 2, 28, 0, g, 16);
    const lcd = new T.Mesh(new T.PlaneGeometry(5, 2.6), new T.MeshBasicMaterial({ map: lcdTex('62', '#7fd8ff') })); lcd.position.set(0, 6, 8.95); g.add(lcd);
    const mist = new T.MeshStandardMaterial({ color: col3([255, 255, 255]), transparent: true, opacity: 0.18, depthWrite: false, roughness: 1 });
    for (let i = 0; i < 5; i++) { const m = new T.Mesh(new T.SphereGeometry(2.5 + i * 1.6, 10, 8), mist); m.position.set(2 + i * 0.8, 32 + i * 4, i * 0.6); m.castShadow = false; g.add(m); }
  }
  function gearHeater(grp, x, z) {
    const g = new T.Group(); g.position.set(x, 0, z); grp.add(g); const n = 7;
    const fm = new T.MeshStandardMaterial({ color: col3([232, 232, 228]), roughness: 0.35, metalness: 0.2 });
    for (let k = 0; k < n; k++) { const fx = -12 + k * 4; box(3, 22, 9, fm, fx, 15, 0, g); cyl(1.5, 1.5, 9, fm, fx, 26, 0, g, 10, Math.PI / 2); cyl(1.5, 1.5, 9, fm, fx, 4, 0, g, 10, Math.PI / 2); }
    box(n * 4, 4, 9.5, fm, 3 + n * 2 - 14, 16, 0, g).scale.set(0.12, 1, 1);
    box(6, 10, 9.4, darkMat, 16, 15, 0, g); cyl(1.4, 1.4, 1, alMat, 16, 18, 5, g, 12, Math.PI / 2); cyl(1.4, 1.4, 1, alMat, 16, 13, 5, g, 12, Math.PI / 2);
    const lamp = new T.Mesh(new T.SphereGeometry(0.7, 8, 6), new T.MeshBasicMaterial({ color: 0xff6a3a })); lamp.position.set(16, 9.5, 4.9); g.add(lamp);
    for (const sx of [-10, 10]) { box(2, 2, 14, blackMat, sx, 1, 0, g); for (const sz of [-6, 6]) cyl(1.2, 1.2, 1.4, blackMat, sx, 0.7, sz, g, 8); }
  }
  function gearCO2(grp, x, z, h) {
    const g = new T.Group(); g.position.set(x, 0, z); grp.add(g);
    const tm = new T.MeshStandardMaterial({ color: col3([52, 92, 70]), metalness: 0.6, roughness: 0.35 });
    cyl(7, 7, 54, tm, 0, 27, 0, g, 24); const dome = new T.Mesh(new T.SphereGeometry(7, 24, 12, 0, TAU, 0, Math.PI / 2), tm); dome.position.y = 54; g.add(dome);
    const lb = new T.Mesh(new T.CylinderGeometry(7.05, 7.05, 10, 24, 1, true, -0.7, 1.4), new T.MeshStandardMaterial({ map: gearLabel('CO2', 'FOOD GRADE · 20 LB', '#f2f2ee', '#1b1d1f'), roughness: 0.6 })); lb.rotation.y = Math.PI; lb.position.y = 34; g.add(lb);
    cyl(2, 2, 4, alMat, 0, 63, 0, g, 12); box(4, 4, 4, LMb(), 0, 67, 0, g);
    for (const sx of [-1, 1]) { cyl(2.6, 2.6, 1.6, alMat, sx * 4, 68, 1, g, 18, Math.PI / 2); const face = new T.Mesh(new T.CircleGeometry(2.1, 18), new T.MeshBasicMaterial({ color: 0xf4f4ee })); face.position.set(sx * 4, 68, 1.85); g.add(face); rod(V(sx * 4, 68, 1.9), V(sx * 4 + 1.2, 69, 1.9), 0.12, blackMat, g); }
    box(3, 5, 3, blackMat, 0, 72, 0, g);
    cable(g, [V(0, 74, 0), V(4, 90, 4), V(10, h - 30, 6), V(18, h - 14, 10)], 0.5);
  }
  function LMb() { return gtxC.brassM || (gtxC.brassM = new T.MeshStandardMaterial({ color: col3([200, 160, 80]), metalness: 1, roughness: 0.3 })); }
  function gearAC(grp, x, z, d) {
    const g = new T.Group(); g.position.set(x, 0, z); grp.add(g); const W = 26, H = 62, D = 26;
    box(W, H, D, whiteMat, 0, H / 2 + 2, 0, g);
    const top = new T.Mesh(new T.PlaneGeometry(W - 6, D - 8), new T.MeshStandardMaterial({ map: slatTex('#e8e8e4', '#4a4c4e'), roughness: 0.5 })); top.rotation.x = -Math.PI / 2; top.position.set(0, H + 2.06, 0); g.add(top);
    const lcd = new T.Mesh(new T.PlaneGeometry(9, 4.5), new T.MeshBasicMaterial({ map: lcdTex('22°', '#7fd8ff') })); lcd.position.set(0, H - 8, D / 2 + 0.06); g.add(lcd);
    const gr = new T.Mesh(new T.PlaneGeometry(W - 6, 24), new T.MeshStandardMaterial({ map: slatTex('#dedfdb', '#9a9c9e'), roughness: 0.6 })); gr.position.set(0, 22, D / 2 + 0.06); g.add(gr);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(1.8, 1.8, 2, blackMat, sx * (W / 2 - 3), 1, sz * (D / 2 - 3), g, 10);
    ductCurve([V(0, 30, -D / 2), V(0, 34, -D / 2 - 4), V(4, 60, -D / 2 - 2), V(10, H + 20, -D / 2 + 1)], 5, g);
  }
  function powerStrip(grp, x, z, w) { // timer and power strip on the tent floor, front right
    const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = Math.PI / 2; grp.add(g);
    box(30, 3, 7, whiteMat, 0, 1.5, 0, g);
    for (let i = 0; i < 5; i++) { const so = new T.Mesh(new T.PlaneGeometry(3.2, 3.2), new T.MeshStandardMaterial({ color: col3([40, 42, 44]) })); so.rotation.x = -Math.PI / 2; so.position.set(-11 + i * 5, 3.05, 0); g.add(so); }
    const sw = new T.Mesh(new T.PlaneGeometry(2.6, 2), new T.MeshBasicMaterial({ color: 0xff4a3a })); sw.rotation.x = -Math.PI / 2; sw.position.set(13, 3.06, 0); g.add(sw);
    box(9, 9, 6, whiteMat, -9, 7, 0, g); const dial = new T.Mesh(new T.CircleGeometry(3.4, 24), new T.MeshStandardMaterial({ map: lcdTex('24h', '#ffbe5a') })); dial.position.set(-9, 7.5, 3.05); g.add(dial);
    cable(g, [V(15, 1, 0), V(24, 0.6, 4), V(40, 0.6, -10)], 0.5);
  }
  function canvasMat0() { return gtxC.cvm || (gtxC.cvm = new T.MeshStandardMaterial({ color: col3([20, 21, 22]), roughness: 0.92 })); }
  function buildStatic(G, view, Tn, opt) {
    opt = opt || {}; let grp;
    if (opt.parent) { grp = new T.Group(); grp.position.x = opt.x || 0; opt.parent.add(grp); }
    else { if (rstat) { rscene.remove(rstat); rstat.traverse(o => { if (o.isMesh && o.geometry) o.geometry.dispose(); }); } grp = rstat = new T.Group(); rscene.add(grp); }
    const w = Tn.w * 100, d = Tn.d * 100, h = Tn.h;
    const mt = mylarMat.map; mt.repeat.set(w / 60, h / 60); mylarMat.bumpMap.repeat.copy(mt.repeat);
    const wall = (W, H, x, y, z, ry, rx) => { const m = new T.Mesh(new T.PlaneGeometry(W, H, 1, 1), mylarMat); m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, 0); m.receiveShadow = true; grp.add(m); return m; };
    wall(w, h, 0, h / 2, -d / 2, 0); wall(d, h, -w / 2, h / 2, 0, Math.PI / 2); wall(d, h, w / 2, h / 2, 0, -Math.PI / 2); wall(w, d, 0, h, 0, 0, Math.PI / 2);
    // floor: black spill tray over mylar
    const fl = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshStandardMaterial({ color: col3([22, 23, 24]), roughness: 0.62, metalness: 0.2 })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; grp.add(fl);
    box(w, 3, 1.2, blackMat, 0, 1.5, d / 2 - 0.6, grp); box(1.2, 3, d, blackMat, -w / 2 + 0.6, 1.5, 0, grp); box(1.2, 3, d, blackMat, w / 2 - 0.6, 1.5, 0, grp);
    // frame: corner poles, top rails, two crossbars for the lights
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(1.3, 1.3, h, frameMat, sx * (w / 2 + 3), h / 2, sz * (d / 2 + 3), grp, 10);
    for (const sz of [-1, 1]) cyl(1.3, 1.3, w, frameMat, 0, h - 1.3, sz * (d / 2 - 1.3), grp, 10, 0, Math.PI / 2);
    for (const sx of [-1, 1]) cyl(1.3, 1.3, d, frameMat, sx * (w / 2 - 1.3), h - 1.3, 0, grp, 10, Math.PI / 2);
    for (const zz of [-d * 0.18, d * 0.18]) cyl(1.2, 1.2, w, frameMat, 0, h - 4, zz, grp, 10, 0, Math.PI / 2);
    // the outside of the tent: black canvas, standing in a dim room
    const shellMat = new T.MeshStandardMaterial({ color: col3([24, 25, 27]), roughness: 0.88, metalness: 0.05 });
    const sh = (W2, H2, x, y, z, ry, rx) => { const m = new T.Mesh(new T.PlaneGeometry(W2, H2), shellMat); m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, 0); m.castShadow = true; m.receiveShadow = true; grp.add(m); };
    sh(w + 3, h + 3, 0, h / 2, -d / 2 - 1.5, Math.PI); sh(d + 3, h + 3, -w / 2 - 1.5, h / 2, 0, -Math.PI / 2); sh(d + 3, h + 3, w / 2 + 1.5, h / 2, 0, Math.PI / 2); sh(w + 3, d + 3, 0, h + 1.5, 0, 0, -Math.PI / 2);
    for (const sx of [-1, 1]) { const strip = box(1, h - 20, 0.6, new T.MeshStandardMaterial({ color: col3([60, 62, 64]), roughness: 0.6 }), sx * (w / 2 + 1.7), h / 2, d / 2 - 8, grp); strip.rotation.y = Math.PI / 2; }
    if (!opt.parent) {
    const roomFloor = new T.Mesh(new T.PlaneGeometry(1600, 1600), new T.MeshStandardMaterial({ color: col3([46, 44, 42]), roughness: 0.78, metalness: 0.0 })); roomFloor.rotation.x = -Math.PI / 2; roomFloor.position.y = -0.3; roomFloor.receiveShadow = true; grp.add(roomFloor);
    const roomWall = new T.Mesh(new T.PlaneGeometry(1600, 600), new T.MeshStandardMaterial({ color: col3([40, 42, 45]), roughness: 0.92 })); roomWall.position.set(0, 300, -d / 2 - 70); roomWall.receiveShadow = true; grp.add(roomWall);
    const sideWall = new T.Mesh(new T.PlaneGeometry(1600, 600), new T.MeshStandardMaterial({ color: col3([34, 36, 39]), roughness: 0.92 })); sideWall.position.set(-w / 2 - 90, 300, 0); sideWall.rotation.y = Math.PI / 2; sideWall.receiveShadow = true; grp.add(sideWall);
    const skirt = box(1600, 10, 1.5, new T.MeshStandardMaterial({ color: col3([70, 72, 74]), roughness: 0.6 }), 0, 5, -d / 2 - 69, grp); skirt.castShadow = false;
    }
    // zips down the door edges, a vent sock on the side, a hygrometer clipped to the front pole
    for (const sx of [-1, 1]) box(0.8, h - 10, 0.6, new T.MeshStandardMaterial({ color: col3([90, 92, 94]), metalness: 0.6, roughness: 0.4 }), sx * (w / 2 + 0.2), h / 2, d / 2 + 2.2, grp);
    { const sock = cyl(9, 9, 10, canvasMat0(), -w / 2 - 6, h * 0.25, -d * 0.2, grp, 20, 0, Math.PI / 2); const tie = new T.Mesh(new T.TorusGeometry(6, 0.6, 6, 20), blackMat); tie.rotation.y = Math.PI / 2; tie.position.set(-w / 2 - 10, h * 0.25, -d * 0.2); grp.add(tie); }
    { const hy = new T.Group(); hy.position.set(-w / 2 + 6, h * 0.55, d / 2 - 4); grp.add(hy); box(7, 8, 2, whiteMat, 0, 0, 0, hy); const sc = new T.Mesh(new T.PlaneGeometry(5.6, 4.6), new T.MeshBasicMaterial({ map: lcdTex('24.1°', '#c8f0ff') })); sc.position.set(0, 0.6, 1.05); hy.add(sc); }
    // open front: black canvas edges and the rolled-up door
    const canvasMat = new T.MeshStandardMaterial({ color: col3([20, 21, 22]), roughness: 0.92 });
    box(6, h, 2, canvasMat, -w / 2 - 2, h / 2, d / 2 + 1, grp); box(6, h, 2, canvasMat, w / 2 + 2, h / 2, d / 2 + 1, grp);
    cyl(5, 5, w * 0.92, canvasMat, 0, h - 5, d / 2 + 4, grp, 16, 0, Math.PI / 2);
    // inline fan + carbon filter hanging at the back, ducted out through the top
    const C = G.C || SIM.cap(G), F = SIM.byId(EQUIPMENT.fans, (G.fan || {}).id) || { cfm: 205 }, fr = F.cfm > 600 ? 13 : F.cfm > 300 ? 10.5 : 8;
    perfT = perfT || perfTex();
    const filtMat = new T.MeshStandardMaterial({ map: perfT, metalness: 0.6, roughness: 0.5, color: col3([150, 150, 150]) });
    const fz = -d / 2 + fr * 1.6, fy = h - fr * 2.2;
    const flen = Math.min(w * 0.4, 52 + fr * 1.5), fx0 = -w / 2 + 6 + flen / 2;
    cyl(fr * 1.25, fr * 1.25, flen, filtMat, fx0, fy, fz, grp, 28, 0, Math.PI / 2);
    for (const e of [-1, 1]) { cyl(fr * 1.3, fr * 1.3, 1.6, blackMat, fx0 + e * flen / 2, fy, fz, grp, 28, 0, Math.PI / 2); cyl(fr * 1.32, fr * 1.32, 0.6, alMat, fx0 + e * (flen / 2 - 1.2), fy, fz, grp, 28, 0, Math.PI / 2); }
    { const lb = new T.Mesh(new T.CylinderGeometry(fr * 1.255, fr * 1.255, flen * 0.34, 28, 1, true, -0.9, 1.8), new T.MeshStandardMaterial({ map: gearLabel('CARBON', 'FILTER · ' + Math.round(F.cfm) + ' CFM', '#e8e8e2', '#1b1d1f'), roughness: 0.6 })); lb.rotation.z = Math.PI / 2; lb.rotation.x = Math.PI; lb.position.set(fx0, fy, fz); grp.add(lb); }
    for (const sx of [fx0 - flen * 0.3, fx0 + flen * 0.3]) { const strap = new T.Mesh(new T.TorusGeometry(fr * 1.27, 0.5, 6, 32), blackMat); strap.rotation.y = Math.PI / 2; strap.position.set(sx, fy, fz); grp.add(strap); }
    const fanX = fx0 + flen / 2 + 14;
    cyl(fr * 0.65, fr * 0.65, 6, alMat, fx0 + flen / 2 + 4, fy, fz, grp, 20, 0, Math.PI / 2);
    cyl(fr * 1.1, fr * 1.1, 22, blackMat, fanX + 4, fy, fz, grp, 28, 0, Math.PI / 2);
    for (const e of [-1, 1]) cyl(fr * 1.15, fr * 1.15, 2, darkMat, fanX + 4 + e * 10, fy, fz, grp, 28, 0, Math.PI / 2);
    { const lb = new T.Mesh(new T.CylinderGeometry(fr * 1.105, fr * 1.105, 12, 28, 1, true, -0.8, 1.6), new T.MeshStandardMaterial({ map: gearLabel('INLINE', 'EC FAN', '#121314', '#3cf0c8'), roughness: 0.5 })); lb.rotation.z = Math.PI / 2; lb.rotation.x = Math.PI; lb.position.set(fanX + 4, fy, fz); grp.add(lb); }
    for (const cx of [fx0 + flen / 2 + 4, fanX + 15]) { const cl = new T.Mesh(new T.TorusGeometry(fr * 0.68, 0.7, 6, 24), alMat); cl.rotation.y = Math.PI / 2; cl.position.set(cx, fy, fz); grp.add(cl); }
    // speed controller hanging on the back wall, cord down to the floor strip
    { const sc = box(10, 14, 4, blackMat, fanX + 4, fy - fr * 1.1 - 14, -d / 2 + 2.5, grp); const dial = cyl(2.6, 2.6, 1.4, alMat, fanX + 4, fy - fr * 1.1 - 12, -d / 2 + 5, grp, 16, Math.PI / 2); dial.castShadow = false;
      const scr = new T.Mesh(new T.PlaneGeometry(6, 2.4), new T.MeshBasicMaterial({ color: 0x3cf0c8 })); scr.position.set(fanX + 4, fy - fr * 1.1 - 18, -d / 2 + 4.6); grp.add(scr);
      cable(grp, [V(fanX + 4, fy - fr * 1.1 - 21, -d / 2 + 3), V(fanX + 6, fy * 0.4, -d / 2 + 2), V(fanX + 10, 1, -d / 2 + 4), V(w / 2 - 8, 1, -d * 0.05 - 16)]); }
    for (const sx of [fx0 - flen * 0.3, fx0 + flen * 0.3, fanX + 4]) rod(V(sx, fy + fr * 1.2, fz), V(sx, h - 2, fz), 0.18, blackMat, grp);
    ductCurve([V(fanX + 15, fy, fz), V(fanX + 34, fy, fz), V(fanX + 46, fy + fr * 0.8, fz), V(fanX + 50, h + 2, fz)], fr * 0.62, grp);
    // circulation fan clipped to the front-right pole
    if (C.air) {
      const cf = new T.Group(); cf.position.set(w / 2 - 12, h * 0.62, d / 2 - 12); cf.rotation.y = -Math.PI * 0.78; cf.rotation.x = 0.25; grp.add(cf);
      const r = 11;
      const grill = new T.Mesh(new T.TorusGeometry(r, 0.5, 6, 32), whiteMat); cf.add(grill);
      for (let i = 1; i < 5; i++) { const ring = new T.Mesh(new T.TorusGeometry(r * i / 5, 0.25, 4, 28), whiteMat); ring.position.z = 2; cf.add(ring); }
      const bm = new T.MeshStandardMaterial({ color: col3([206, 208, 210]), side: T.DoubleSide, roughness: 0.35 });
      for (let i = 0; i < 5; i++) { const sh = new T.Shape(); sh.moveTo(0, 0); sh.bezierCurveTo(r * 0.25, r * 0.15, r * 0.7, r * 0.2, r * 0.82, r * 0.02); sh.bezierCurveTo(r * 0.7, -r * 0.18, r * 0.3, -r * 0.2, 0, 0); const bl = new T.Mesh(new T.ShapeGeometry(sh, 8), bm); bl.rotation.z = i * TAU / 5; bl.rotation.x = 0.25; cf.add(bl); }
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; rod(V(0, 0, 2.2), V(Math.cos(a) * r, Math.sin(a) * r, 0.4), 0.18, whiteMat, cf); }
      { const clip = box(5, 3, 8, blackMat, 0, -r - 5, -3, cf); const jaw = box(5, 1.2, 9, blackMat, 0, -r - 7.5, -2.5, cf); }
      cyl(3, 3, 6, whiteMat, 0, 0, -3, cf, 16, Math.PI / 2);
      box(4, 6, 4, blackMat, 0, -r - 2, -3, cf);
    }
    // floor gear along the back wall
    if (opt.noGear) return grp;
    let gx = -w / 2 + 16;
    const floorGear = (wd, ht, dp, mat, extra) => { const m = box(wd, ht, dp, mat, gx + wd / 2, ht / 2, -d / 2 + dp / 2 + 3, grp); if (extra) extra(gx + wd / 2, ht, -d / 2 + dp / 2 + 3); gx += wd + 6; return m; };
    const gz = -d / 2 + 3;
    if (C.dehum) { gearDehum(grp, gx + 13, gz + 11); gx += 32; }
    if (C.hum) { gearHum(grp, gx + 9, gz + 9); gx += 24; }
    if (C.heat) { gearHeater(grp, gx + 15, gz + 6); gx += 36; }
    if (C.co2) { gearCO2(grp, gx + 8, gz + 8, h); gx += 24; }
    if (C.ac) { gearAC(grp, gx + 14, gz + 13, d); gx += 34; }
    powerStrip(grp, w / 2 - 7, -d * 0.05, w);
    return grp;
  }
  /* ---------- bigger spaces: a spare room with two tents, pro rooms on benches, a warehouse bay ---------- */
  function layoutOf(Tn, ns) {
    const w = Tn.w * 100, d = Tn.d * 100, st = Tn.style || 'tent';
    if (st === 'multi') { const pos = []; for (let t = 0; t < 2; t++) for (let i = 0; i < 4; i++) pos.push([(t ? 1 : -1) * 82 + (i % 2 ? 28 : -28), (i < 2 ? 27 : -27)]); return { st, y: 0, pos, cellW: 54, tents: [-82, 82] }; }
    if (st === 'room' || st === 'bench' || st === 'warehouse') {
      const rows = st === 'room' ? 2 : st === 'bench' ? 2 : 4, per = Math.ceil(ns / rows), pitch = Math.min(st === 'room' ? 82 : st === 'bench' ? 110 : 135, (w - 40) / per);
      const rowZ = st === 'room' ? [42, -42] : st === 'bench' ? [95, -95] : [210, 70, -70, -210], pairs = st === 'room' ? 1 : 2;
      const pos = []; for (let i = 0; i < ns; i++) { const r = Math.floor(i / per), c = i % per; pos.push([(c - (per - 1) / 2) * pitch, rowZ[r]]); }
      const zs = st === 'room' ? [0] : st === 'bench' ? [95, -95] : [210, 70, -70, -210];
      return { st, y: 14, pos, cellW: Math.min(pitch, st === 'room' ? 84 : 120) * 0.92, benches: zs.map(z => ({ z, len: per * pitch + 30, wd: st === 'room' ? 170 : 104 })), per, pitch, pairs };
    }
    const cols = ns <= 3 ? ns : Math.ceil(Math.sqrt(ns)), rows = Math.ceil(ns / cols), cwid = w * 0.94 / cols, cdep = d * 0.92 / rows;
    const pos = []; for (let i = 0; i < ns; i++) { const c = i % cols, r = Math.floor(i / cols); pos.push([-w * 0.47 + cwid * (c + 0.5), d * 0.46 - cdep * (r + 0.5)]); }
    return { st: 'tent', y: 0, pos, cellW: Math.min(cwid, cdep), cwid };
  }
  let proT = null;
  function proTex() {
    if (proT) return proT;
    const panel = canvasTex(256, (g, N) => { g.fillStyle = '#e9eced'; g.fillRect(0, 0, N, N); g.strokeStyle = 'rgba(120,130,136,0.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(N / 2, 0); g.lineTo(N / 2, N); g.moveTo(0, 0); g.lineTo(0, N); g.stroke(); for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.03})`; g.fillRect(Math.random() * N, Math.random() * N, 2, 2); } }, [1, 1]);
    const floor = canvasTex(512, (g, N) => { g.fillStyle = '#b9c2c6'; g.fillRect(0, 0, N, N); for (let i = 0; i < 12000; i++) { g.fillStyle = `rgba(${Math.random() > 0.5 ? '255,255,255' : '60,70,75'},${Math.random() * 0.07})`; g.fillRect(Math.random() * N, Math.random() * N, 2, 2); } g.fillStyle = 'rgba(240,200,40,0.85)'; g.fillRect(0, 0, N, 10); }, [1, 1]);
    const mesh = canvasTex(128, (g, N) => { g.fillStyle = '#d7dcde'; g.fillRect(0, 0, N, N); g.strokeStyle = '#8f999e'; g.lineWidth = 2; for (let x = 0; x <= N; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, N); g.stroke(); g.beginPath(); g.moveTo(0, x); g.lineTo(N, x); g.stroke(); } }, [1, 1]);
    const sign = txt => { const t = canvasTex(512, (g, N) => { g.fillStyle = '#10161a'; g.fillRect(0, 0, N, N); g.fillStyle = '#3cf0c8'; g.font = '700 70px sans-serif'; g.textAlign = 'center'; g.fillText(txt, N / 2, N / 2 + 24); g.fillRect(N * 0.2, N / 2 + 50, N * 0.6, 6); }); t.wrapS = t.wrapT = T.ClampToEdgeWrapping; return t; };
    return (proT = { panel, floor, mesh, sign });
  }
  function envShell(grp, cx, cz, W, D, H, wallCol, floorMat) {
    const fl = new T.Mesh(new T.PlaneGeometry(W, D), floorMat); fl.rotation.x = -Math.PI / 2; fl.position.set(cx, -0.3, cz); fl.receiveShadow = true; grp.add(fl);
    const wm = wallCol.isMaterial ? wallCol : new T.MeshStandardMaterial({ color: col3(wallCol), roughness: 0.85 });
    const bw = new T.Mesh(new T.PlaneGeometry(W, H), wm); bw.position.set(cx, H / 2, cz - D / 2); bw.receiveShadow = true; grp.add(bw);
    const lw = new T.Mesh(new T.PlaneGeometry(D, H), wm); lw.position.set(cx - W / 2, H / 2, cz); lw.rotation.y = Math.PI / 2; lw.receiveShadow = true; grp.add(lw);
    return { bw, lw };
  }
  function buildMulti(G, Tn, lay) {
    if (rstat) { rscene.remove(rstat); rstat.traverse(o => { if (o.isMesh && o.geometry) o.geometry.dispose(); }); }
    const grp = rstat = new T.Group(); rscene.add(grp);
    const W = Tn.w * 100 + 140, D = Tn.d * 100 + 160, H = Tn.h + 60;
    envShell(grp, 0, -20, W, D, H, [196, 198, 196], new T.MeshStandardMaterial({ color: col3([120, 112, 104]), roughness: 0.7 }));
    box(W, 10, 1.5, new T.MeshStandardMaterial({ color: col3([235, 235, 232]) }), 0, 5, -20 - D / 2 + 0.8, grp).castShadow = false;
    lay.tents.forEach((x, i) => buildStatic(G, null, { w: 1.2, d: 1.2, h: 200 }, { parent: grp, x, noGear: i > 0 }));
    // shared gear along the back wall between the tents, a wall controller
    const C = G.C || SIM.cap(G); let gx = -30;
    if (C.dehum) { box(26, 42, 22, whiteMat, gx, 21, -20 - D / 2 + 14, grp); gx += 32; }
    if (C.ac) { box(80, 26, 20, whiteMat, 0, H - 40, -20 - D / 2 + 11, grp); box(70, 2, 1, darkMat, 0, H - 50, -20 - D / 2 + 21.2, grp); }
    const ctl = box(24, 30, 3, darkMat, -W / 2 + 2, 140, -40, grp); ctl.rotation.y = Math.PI / 2;
    const scr = box(18, 12, 0.6, new T.MeshBasicMaterial({ map: screenTex('#3cf0c8') }), -W / 2 + 3.8, 146, -40, grp); scr.rotation.y = Math.PI / 2; scr.castShadow = false;
    return grp;
  }
  function buildPro(G, Tn, lay) {
    if (rstat) { rscene.remove(rstat); rstat.traverse(o => { if (o.isMesh && o.geometry) o.geometry.dispose(); }); }
    const grp = rstat = new T.Group(); rscene.add(grp);
    const tx = proTex(), wh = lay.st === 'warehouse', w = Tn.w * 100, d = Tn.d * 100, h = Tn.h;
    const W = w + (wh ? 260 : 120), D = d + (wh ? 200 : 110), Y = lay.y;
    const steel = new T.MeshStandardMaterial({ color: col3([196, 202, 206]), roughness: 0.32, metalness: 0.75 });
    const teal = new T.MeshStandardMaterial({ color: col3([30, 220, 180]), emissive: col3([30, 220, 180]), emissiveIntensity: 1.3 });
    const white = new T.MeshStandardMaterial({ color: col3([240, 242, 243]), roughness: 0.4, metalness: 0.05 });
    const floorT = tx.floor.clone(); floorT.needsUpdate = true; floorT.repeat.set(W / 300, D / 300);
    const panT = tx.panel.clone(); panT.needsUpdate = true; panT.repeat.set(W / 120, 1);
    const panT2 = tx.panel.clone(); panT2.needsUpdate = true; panT2.repeat.set(D / 120, 1);
    const fm = new T.MeshStandardMaterial({ map: floorT, roughness: 0.22, metalness: 0.12 });
    const { lw } = envShell(grp, 0, 0, W, D, h, new T.MeshStandardMaterial({ map: panT, roughness: 0.55 }), fm);
    lw.material = new T.MeshStandardMaterial({ map: panT2, roughness: 0.55 });
    box(W, 6, 2, teal, 0, h - 3, -D / 2 + 1, grp).castShadow = false; box(2, 6, D, teal, -W / 2 + 1, h - 3, 0, grp).castShadow = false; // light coves
    box(W, 12, 3, steel, 0, 6, -D / 2 + 1.5, grp).castShadow = false;
    // rolling benches: steel frames, mesh tops, wheels, teal edge strip, irrigation line with drippers
    const meshT = tx.mesh.clone(); meshT.needsUpdate = true;
    for (const b of lay.benches) {
      const mt = meshT.clone(); mt.needsUpdate = true; mt.repeat.set(b.len / 20, b.wd / 20);
      box(b.len, 2, b.wd, new T.MeshStandardMaterial({ map: mt, roughness: 0.5, metalness: 0.5 }), 0, Y - 1, b.z, grp);
      box(b.len, 6, 2, steel, 0, Y - 3, b.z + b.wd / 2, grp); box(b.len, 6, 2, steel, 0, Y - 3, b.z - b.wd / 2, grp);
      box(b.len, 0.8, 0.8, teal, 0, Y - 4, b.z + b.wd / 2 + 1.2, grp).castShadow = false;
      for (let x = -b.len / 2 + 15; x <= b.len / 2 - 15; x += 90) for (const sz of [-1, 1]) { box(3, Y - 4, 3, steel, x, (Y - 4) / 2, b.z + sz * (b.wd / 2 - 6), grp); cyl(2, 2, 2, darkMat, x, 2, b.z + sz * (b.wd / 2 - 6), grp, 10, 0, Math.PI / 2); }
      cyl(0.8, 0.8, b.len, new T.MeshStandardMaterial({ color: col3([20, 22, 24]), roughness: 0.6 }), 0, Y + 2, b.z, grp, 6, 0, Math.PI / 2);
    }
    for (const [x, z] of lay.pos) rod(V(x, Y + 2, lay.benches.reduce((a, b) => Math.abs(b.z - z) < Math.abs(a.z - z) ? b : a).z), V(x + 6, Y + 26, z + 4), 0.3, darkMat, grp);
    // control wall: three screens and the climate controller
    const cx0 = -W / 2 + (wh ? 140 : 70);
    box(110, 70, 4, darkMat, cx0 + 40, 150, -D / 2 + 2, grp);
    for (let i = 0; i < 3; i++) { const s = box(32, 22, 0.6, new T.MeshBasicMaterial({ map: screenTex(['#3cf0c8', '#ff9bd2', '#ffd36b'][i]) }), cx0 + 6 + i * 34, 160, -D / 2 + 4.4, grp); s.castShadow = false; }
    box(100, 3, 1, teal, cx0 + 40, 118, -D / 2 + 4.4, grp).castShadow = false;
    const sg = new T.Mesh(new T.PlaneGeometry(90, 90), new T.MeshBasicMaterial({ map: tx.sign(wh ? 'BAY 01' : lay.st === 'bench' ? 'FLOWER 01' : 'ROOM 01') })); sg.position.set(W / 2 - 120, h * 0.72, -D / 2 + 1); grp.add(sg);
    // HVAC: mini-splits on the side wall, ceiling dehumidifiers, CO2 bank; ducting and diffusers in the warehouse
    const nAC = lay.st === 'room' ? 1 : wh ? 3 : 2;
    for (let i = 0; i < nAC; i++) { const z = -D / 2 + (i + 0.5) * D / nAC; const u = box(22, 30, wh ? 110 : 90, white, -W / 2 + 11, h - 40, z, grp); box(1, 3, (wh ? 110 : 90) * 0.85, darkMat, -W / 2 + 22.4, h - 50, z, grp); box(0.6, 1.2, 4, teal, -W / 2 + 22.4, h - 30, z + 30, grp).castShadow = false; }
    if (lay.st !== 'room') for (let i = 0; i < (wh ? 4 : 2); i++) { const x = (i - ((wh ? 4 : 2) - 1) / 2) * (w / (wh ? 4 : 2)); box(60, 30, 40, white, x, h - 30, 0, grp); for (const sx of [-1, 1]) rod(V(x + sx * 25, h - 15, 0), V(x + sx * 25, h, 0), 0.4, steel, grp); box(40, 1, 24, darkMat, x, h - 45.5, 0, grp); }
    const nT = wh ? 6 : lay.st === 'bench' ? 3 : 1;
    for (let i = 0; i < nT; i++) cyl(10, 10, 140, new T.MeshStandardMaterial({ color: col3([70, 74, 80]), metalness: 0.7, roughness: 0.35 }), W / 2 - 30 - i * 24, 70, -D / 2 + 18, grp, 20);
    if (wh) {
      for (let x = -W / 2 + 100; x < W / 2; x += 300) { box(14, 40, D * 0.45, steel, x, h - 20, -D * 0.275, grp).castShadow = false; }
      for (const z of [-D * 0.3]) { box(W - 80, 60, 60, steel, 0, h - 80, z, grp); for (let x = -W / 2 + 120; x < W / 2 - 80; x += 160) box(40, 6, 40, white, x, h - 113, z, grp); }
      box(360, h * 0.7, 6, new T.MeshStandardMaterial({ color: col3([170, 176, 180]), metalness: 0.6, roughness: 0.4 }), W / 2 - 300, h * 0.35, -D / 2 + 3, grp);
      for (let y = 20; y < h * 0.7; y += 18) box(360, 1.2, 1, darkMat, W / 2 - 300, y, -D / 2 + 6.3, grp).castShadow = false;
      for (let x = -W / 2 + 80; x < W / 2 - 40; x += 70) box(4, 2, D * 0.9, new T.MeshStandardMaterial({ color: col3([240, 200, 40]), roughness: 0.5 }), x * 0 + x, 0.2, 0, grp).visible = false;
    } else {
      box(W, 4, 4, steel, 0, h - 2, -D / 2 + 30, grp).castShadow = false;
    }
    return grp;
  }
  /* ---------- Halcyon: a white, hyper-clean vertical-farm hangar around your grow station ---------- */
  let hangT = null;
  function hangarTex() {
    if (hangT) return hangT;
    const floor = canvasTex(512, (g, N) => { g.fillStyle = '#e4e8ea'; g.fillRect(0, 0, N, N); for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${Math.random() > 0.5 ? '255,255,255' : '120,130,135'},${Math.random() * 0.06})`; g.fillRect(Math.random() * N, Math.random() * N, 2, 2); } g.strokeStyle = 'rgba(150,160,165,0.35)'; g.lineWidth = 2; g.strokeRect(0, 0, N, N); g.fillStyle = 'rgba(40,200,170,0.5)'; g.fillRect(0, N * 0.5 - 3, N, 6); }, [40, 40]);
    const sign = canvasTex(1024, (g, N) => { g.fillStyle = '#f1f4f5'; g.fillRect(0, 0, N, N); g.fillStyle = '#18a88c'; g.font = '600 150px sans-serif'; g.textAlign = 'center'; g.fillText('HALCYON', N / 2, N * 0.55); g.fillStyle = '#8a969c'; g.font = '500 44px sans-serif'; g.fillText('MEDICINAL PLANTS  ·  BAY 07', N / 2, N * 0.68); g.fillStyle = '#18a88c'; g.beginPath(); g.ellipse(N / 2 - 30, N * 0.3, 26, 60, -0.5, 0, TAU); g.ellipse(N / 2 + 30, N * 0.3, 26, 60, 0.5, 0, TAU); g.fill(); });
    sign.wrapS = sign.wrapT = T.ClampToEdgeWrapping;
    const panel = canvasTex(256, (g, N) => { g.fillStyle = '#eef1f2'; g.fillRect(0, 0, N, N); g.strokeStyle = 'rgba(140,150,155,0.45)'; g.lineWidth = 3; g.strokeRect(2, 2, N - 4, N - 4); g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillRect(8, 8, N - 16, 30); }, [30, 4]);
    return (hangT = { floor, sign, panel });
  }
  function buildHangar(G, Tn) {
    if (rstat) { rscene.remove(rstat); rstat.traverse(o => { if (o.isMesh && o.geometry) o.geometry.dispose(); }); }
    const grp = rstat = new T.Group(); rscene.add(grp);
    const w = Tn.w * 100, d = Tn.d * 100, h = Tn.h, tx = hangarTex();
    const white = new T.MeshStandardMaterial({ color: col3([238, 241, 242]), roughness: 0.35, metalness: 0.05 });
    const steel = new T.MeshStandardMaterial({ color: col3([205, 210, 214]), roughness: 0.3, metalness: 0.7 });
    const teal = new T.MeshStandardMaterial({ color: col3([30, 210, 175]), emissive: col3([30, 210, 175]), emissiveIntensity: 1.2 });
    const glass = new T.MeshStandardMaterial({ color: col3([220, 238, 240]), roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.18, depthWrite: false, side: T.DoubleSide });
    const ledMat = new T.MeshStandardMaterial({ color: col3([255, 240, 248]), emissive: col3([255, 214, 236]), emissiveIntensity: 1.6 });
    const ceilLight = new T.MeshStandardMaterial({ color: col3([255, 255, 255]), emissive: col3([240, 248, 255]), emissiveIntensity: 1.4 });
    // epoxy floor, slightly glossy so the lights streak across it
    const fl = new T.Mesh(new T.PlaneGeometry(9000, 9000), new T.MeshStandardMaterial({ map: tx.floor, roughness: 0.2, metalness: 0.15, color: col3([196, 204, 208]) })); fl.rotation.x = -Math.PI / 2; fl.position.y = -0.3; fl.receiveShadow = true; grp.add(fl);
    // hangar shell: far wall with the Halcyon sign, arched ceiling with light strips
    const HZ = -4200, HH = 1100;
    const far = new T.Mesh(new T.PlaneGeometry(9000, HH), new T.MeshStandardMaterial({ map: tx.panel, roughness: 0.6, color: col3([235, 239, 240]) })); far.position.set(0, HH / 2, HZ); grp.add(far);
    const sg = new T.Mesh(new T.PlaneGeometry(900, 900), new T.MeshBasicMaterial({ map: tx.sign, color: col3([255, 255, 255]) })); sg.position.set(0, 620, HZ + 2); grp.add(sg);
    const ceil = new T.Mesh(new T.PlaneGeometry(9000, 9000), new T.MeshStandardMaterial({ color: col3([226, 230, 232]), roughness: 0.8, side: T.DoubleSide })); ceil.rotation.x = Math.PI / 2; ceil.position.y = HH; grp.add(ceil);
    for (let z = 400; z > HZ; z -= 420) { box(6000, 24, 18, steel, 0, HH - 30, z, grp).castShadow = false; box(5000, 3, 26, ceilLight, 0, HH - 44, z - 140, grp).castShadow = false; }
    for (const x of [-1300, -650, 650, 1300]) box(14, 30, 9000, steel, x, HH - 60, 0, grp).castShadow = false;
    // rows of multi-tier racks receding into the haze, each tier lit and full of plants
    const rowsX = [], tiers = [28, 88, 148, 208], zFront = 120, zBack = HZ + 300, len = zFront - zBack;
    for (let k = 0; k < 6; k++) { rowsX.push(-(w / 2 + 210 + k * 230)); rowsX.push(w / 2 + 330 + k * 230); }
    // v1.45: each plant on the racks is a small ruffled rosette of leaves (about 40 triangles, cheaper than the old blob), not a green disc
    const plantG = (() => {
      const pos = [], L = 5.6, add = (a, b2, c) => pos.push(a[0], a[1], a[2], b2[0], b2[1], b2[2], c[0], c[1], c[2]);
      const ring = (n, tilt, len, wid, rise, off) => { for (let i = 0; i < n; i++) {
        const th = (i / n) * TAU + off, ct = Math.cos(tilt), st = Math.sin(tilt), dx = Math.cos(th), dz = Math.sin(th), px = -dz, pz = dx;
        const at = (u, v, lift) => { const r = u * len; return [dx * r * ct + px * v * wid, r * st + lift, dz * r * ct + pz * v * wid]; };
        const bse = at(0, 0, 0), l1 = at(0.5, -1, 0), m1 = at(0.55, 0, rise), r1 = at(0.5, 1, 0), tip = at(1, 0, -rise * 0.4);
        add(bse, l1, m1); add(bse, m1, r1); add(l1, tip, m1); add(m1, tip, r1);
      } };
      ring(7, 0.34, L, 2.3, 0.7, 0); ring(5, 0.78, L * 0.72, 1.7, 0.6, 0.45); ring(3, 1.15, L * 0.45, 1.2, 0.4, 0.2);
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
    })();
    const plantM = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, flatShading: true, side: T.DoubleSide });
    const per = Math.floor(len / 15), nInst = rowsX.length * tiers.length * per * 2;
    const inst = new T.InstancedMesh(plantG, plantM, nInst), M4 = new T.Matrix4(), Q = new T.Quaternion(), S3 = new T.Vector3(), P3 = new T.Vector3(), C3 = new T.Color();
    let n = 0;
    rowsX.forEach((x, ri) => {
      for (const ty of tiers) {
        box(90, 2.5, len, white, x, ty, zFront - len / 2, grp).castShadow = false; // shelf
        box(60, 1.2, len, ledMat, x, ty + 56, zFront - len / 2, grp).castShadow = false; // light bar above
        box(70, 6, len, white, x, ty - 3.5, zFront - len / 2, grp).castShadow = false; // channel
        for (let i = 0; i < per; i++) for (const sx of [-1, 1]) {
          const r = hash(ri * 97 + ty, i * 2 + (sx > 0)), s = 0.7 + r * 0.6;
          P3.set(x + sx * 17, ty + 2.6, zFront - 8 - i * 15); S3.set(s * 1.05, s * (0.7 + r * 0.3), s * 1.05); Q.setFromAxisAngle(UP, r * 6);
          M4.compose(P3, Q, S3); inst.setMatrixAt(n, M4); if (hash(ri * 31 + ty, i * 5 + (sx > 0)) > 0.86) C3.setRGB(0.42 + r * 0.15, 0.1 + r * 0.08, 0.16 + r * 0.08); else C3.setRGB(0.12 + r * 0.1, 0.42 + r * 0.25, 0.14 + r * 0.06); C3.convertSRGBToLinear(); inst.setColorAt(n, C3); n++;
        }
      }
      for (let z = zFront; z > zBack; z -= 300) for (const sx of [-1, 1]) box(4, 270, 4, steel, x + sx * 44, 135, z, grp).castShadow = false; // uprights
      box(92, 10, 6, teal, x, 6, zFront + 2, grp).castShadow = false; // row end light
    });
    inst.count = n; inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true; grp.add(inst);
    // your grow station: white gantry, frosted glass sides, lit plinth
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(5, h, 5, white, sx * (w / 2 + 6), h / 2, sz * (d / 2 + 6), grp);
    box(w + 22, 8, d + 22, white, 0, h + 2, 0, grp);
    for (const zz of [-d * 0.18, d * 0.18]) box(w + 10, 2.4, 2.4, steel, 0, h - 4, zz, grp);
    const pl = box(w + 30, 6, d + 30, white, 0, -2, 0, grp); pl.castShadow = false;
    box(w + 30, 1.2, 1.2, teal, 0, 1.4, d / 2 + 15.5, grp).castShadow = false;
    const gs = (W2, H2, x, z, ry) => { const m = new T.Mesh(new T.PlaneGeometry(W2, H2), glass); m.position.set(x, H2 / 2 + 4, z); m.rotation.y = ry; grp.add(m); };
    gs(w + 10, h - 8, 0, -d / 2 - 6, 0); gs(d + 10, h - 8, -w / 2 - 6, 0, Math.PI / 2);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(1, h - 10, 1, teal, sx * (w / 2 + 3.2), h / 2, sz * (d / 2 + 8.6), grp).castShadow = false;
    box(w + 22, 1, 1, teal, 0, h - 2.2, d / 2 + 11.2, grp).castShadow = false;
    const dark = new T.MeshStandardMaterial({ color: col3([40, 46, 50]), roughness: 0.4, metalness: 0.5 });
    box(w + 14, 3, 3, dark, 0, h + 7, d / 2 + 10, grp); box(30, 10, 14, dark, 0, h + 11, 0, grp);
    // status tablet on the front post
    const tab = box(22, 15, 1.2, new T.MeshBasicMaterial({ map: screenTex('#3cf0c8') }), -w / 2 - 6, 112, d / 2 + 9, grp); tab.rotation.y = 0.4; tab.castShadow = false;
    box(1.5, 112, 1.5, steel, -w / 2 - 6, 56, d / 2 + 8, grp);
    // a white clean-room trolley with nutrient bottles
    box(40, 4, 26, white, -w / 2 - 95, 70, d / 2 - 10, grp); box(40, 4, 26, white, -w / 2 - 95, 25, d / 2 - 10, grp);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(2, 72, 2, steel, -w / 2 - 95 + sx * 18, 36, d / 2 - 10 + sz * 11, grp);
    [[30, 190, 160], [240, 120, 60], [120, 90, 200], [230, 230, 235]].forEach((c, i) => cyl(3.2, 3.2, 14, new T.MeshStandardMaterial({ color: col3(c), roughness: 0.3 }), -w / 2 - 109 + i * 9, 79, d / 2 - 10, grp, 14));
    if ((G.C || SIM.cap(G)).air) { const cf = new T.Group(); cf.position.set(w / 2 - 8, h * 0.66, d / 2 - 8); cf.rotation.y = -Math.PI * 0.78; cf.rotation.x = 0.25; grp.add(cf); const r = 10; cf.add(new T.Mesh(new T.TorusGeometry(r, 0.5, 6, 32), white)); for (let i = 1; i < 5; i++) { const ring = new T.Mesh(new T.TorusGeometry(r * i / 5, 0.25, 4, 28), white); ring.position.z = 2; cf.add(ring); } cyl(3, 3, 6, white, 0, 0, -3, cf, 16, Math.PI / 2); }
    return grp;
  }
  function roomPlantsKey(G, keys) { return G.plants.map(p => p.id + ':' + p.slot + ':' + (keys.get(p.id) || '')).join(','); }
  /* opts: { G0, focus, keys: Map(id->look key), slotX3(i) } */
  // trichome glints are unlit points: fade them with the light that actually falls on the plant
  function glint(o, lv) {
    if (!o.pts) { o.pts = []; o.grp.traverse(m => { if (m.isPoints && m.visible) o.pts.push(m); }); }
    const q = Math.round(lv * 20) / 20; if (o.lv === q) return false; o.lv = q;
    for (const m of o.pts) { m.material.opacity = 0.95 * q; m.visible = q > 0.04; }
    return true;
  }
  // sideways pan in the overview when the scene is wider than the screen (portrait phones)
  const PAN = { room: 0, garden: 0, lab: 0 }, PANW = { room: 1, garden: 1, lab: 1 };
  function panShift(kind, target, pos, yaw, half, lo, hi) {
    PANW[kind] = half;
    const s = PAN[kind] = lo > hi ? 0 : clamp(PAN[kind], lo, hi);
    if (!s) return;
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    target.x += rx * s; target.z += rz * s; pos.x += rx * s; pos.z += rz * s;
  }
  /* ---------- detail by distance ----------
     Drawing every calyx of 24 flowering plants took about 90 million triangles, nearly all of them smaller than a pixel. Each plant now
     gets the detail that can be seen from where the camera is heading: 0 in full, 1 close by, 2 a few steps back, 3 across the room. With one
     plant opened, plants behind it drop a level and plants outside the picture go to 3. px = screen pixels per cm at the plant. */
  const LOD_PX = [14, 5.5, 2.6]; // at or above the first: 0, the second: 1, the third: 2
  function lodFor(o, foc, x, y, z, hgt, target, pos, vf, aspect, Hpx) {
    const f = target.clone().sub(pos).normalize(), v = V(x, y + hgt * 0.5, z).sub(pos), dep = v.dot(f), dist = v.length(), tv = Math.tan(vf / 2);
    let out = false, behind = false;
    if (foc) {
      const rt = f.clone().cross(UP).normalize(), sx = v.dot(rt), sy = v.dot(rt.clone().cross(f)), rad = Math.max(35, hgt * 0.6);
      out = dep < -rad || Math.abs(sx) - rad > Math.max(1, dep) * tv * aspect || Math.abs(sy) - rad > Math.max(1, dep) * tv; // not in the picture
      const dT = target.clone().sub(pos).dot(f); behind = dep > dT + 30 && Math.abs(sx) * dT / dep < 45; // hidden behind the opened plant
    }
    if (out) return { lv: 3, out };
    const px = Hpx / (2 * tv * Math.max(20, Math.min(dist, dep > 20 ? dep : dist))), was = o ? o.far : -1; // a 10% dead band, so a growing plant doesn't flip back and forth
    let lv = 0; while (lv < 3 && px < LOD_PX[lv] * (was < 0 ? 1 : was <= lv ? 0.9 : 1.1)) lv++;
    if (behind) lv = Math.min(3, lv + 1);
    return { lv, out };
  }
  const lodStat = {}; // debug: how many plants sit at each level
  /* Brings each plant to its look (key) and level. One build per frame at most, the opened plant first. Every plant keeps its far mesh
     once it has one, so stepping back out is a swap and not a rebuild. c: { map, scene, sig(p), at(p), far(p, o), opt(p), prep(grp), moving, last, need } */
  const seenAt = {}, shapeOf = p => JSON.stringify(p.train) + '|' + p.prune + '|' + p.harvests; // when each scene was last drawn; how a plant has been cut and tied
  function syncPlants(G, focus, c) {
    const back = performance.now() - (seenAt[c.id] || 0) > 400; seenAt[c.id] = performance.now(); // back: this view was hidden (Inspect, another area) until now
    const now = performance.now(), every = room.animEvery || 66; let need = false, last = c.last, built = false;
    for (const [id, o] of c.map) if (!G.plants.some(p => p.id === id)) { c.scene.remove(o.grp); disposeGroup(o.grp); if (o.alt && o.alt !== o.grp) disposeGroup(o.alt); c.map.delete(id); warm.delete(c.id + id); need = true; }
    const put = (p, o, grp, lv) => { const [x, y, z] = c.at(p); grp.position.set(x, y, z); if (o.grp !== grp) { c.scene.remove(o.grp); if (o.grp !== o.alt) disposeGroup(o.grp); } o.grp = grp; o.far = lv; o.pts = null; o.lv = -1; c.scene.add(grp); need = true; };
    const list = focus == null ? G.plants : G.plants.slice().sort((a, b) => (b.slot === focus) - (a.slot === focus));
    for (const p of list) {
      const o = c.map.get(p.id), want = c.far(p, o), k = c.sig(p), [x, y, z] = c.at(p);
      if (o && (o.grp.position.x !== x || o.grp.position.y !== y || o.grp.position.z !== z)) { o.grp.position.set(x, y, z); need = true; }
      let lv = want.lv; const shp = shapeOf(p);
      if (o && o.shape !== shp && (back || p.slot !== focus)) { // trained while the view was hidden, or while another plant was open: it is never shown in its old shape first
        const v1 = Math.max(1, want.out ? 3 : want.lv), op = c.opt(p, v1); op.far = v1;
        try { const grp = build(p, SIM.species(p.sp), op); c.prep(grp); if (o.alt && o.alt !== o.grp) disposeGroup(o.alt); o.alt = v1 === 3 ? grp : null; put(p, o, grp, v1); o.key = k + '|f' + c.tier(p); o.shape = shp; if (v1 === 3) { o.altKey = o.key; o.altShape = shp; o.altH = p.height; } o.t = now; warm.delete(c.id + p.id); } catch (e) { console.warn('3D plant build failed, trying again shortly', e); }
      }
      if (o && lv > o.far) { // step down only once the camera has arrived, so nothing is seen to change on the way
        if (c.moving) lv = o.far; else if (lv === 3 && o.alt && o.altShape === shp && Math.abs(o.altH - p.height) < 1 + p.height * 0.08) { put(p, o, o.alt, 3); o.key = o.altKey; o.shape = shp; }
      }
      if (o && lv === 0 && o.far > 1 && p.slot === focus) lv = 1; // the opened plant sharpens in two steps: nearly full at once, from leaves already painted, then full
      const key = k + '|' + (lv ? 'f' : '') + c.tier(p);
      if (o && o.key === key && o.far === lv) continue;
      if (o && want.out && o.far === 3 && o.shape === shp) continue; // out of the picture: refreshed when it comes back into view
      if (o && c.moving && o.key) continue; // nothing is built while the camera travels: that was the stutter as a plant slid in
      const closer = o && lv < o.far && p.slot === focus; // the plant just opened doesn't wait its turn
      if (o && (built || (!closer && (now - last < Math.max(300, every * 4) || now - o.t < Math.max(1200, every * 10))))) continue;
      let grp; const op = c.opt(p, lv); op.far = lv; built = true;
      try { grp = o ? softBuild(c.id + p.id, key + lv, p, SIM.species(p.sp), op, RR) : build(p, SIM.species(p.sp), op); } catch (e) { console.warn('3D plant build failed, trying again shortly', e); if (o) o.t = now; else c.map.set(p.id, { key: '', far: 3, grp: new T.Group(), t: now }); last = now; continue; } // one plant that fails to build never takes the whole 3D scene down
      if (!grp) break; // its leaves are being painted, a texture or two a frame
      last = now;
      c.prep(grp); const n = o || { grp: null }; if (!o) { n.grp = grp; c.map.set(p.id, n); }
      if (lv === 3) { const old = n.alt; n.alt = grp; n.altKey = key; n.altShape = shp; n.altH = p.height; if (old && old !== n.grp) disposeGroup(old); }
      put(p, n, grp, lv); n.key = key; n.shape = shp; n.t = now;
    }
    lodStat.n = [0, 0, 0, 0]; for (const o of c.map.values()) lodStat.n[o.far]++;
    return { need, last };
  }
  function panBy(kind, dx, W) { if (!(kind in PAN)) return; PAN[kind] -= dx * (2 * (PANW[kind] || 1)) / Math.max(1, W); }
  function room(G, opts, W, H, dpr, tnow) {
    if (!RR) roomInit();
    if (opts.G0 && opts.G0.outdoor && window.GARDEN) return garden(opts.G0, opts, W, H, dpr, tnow);
    const Tn = SIM.tent(G), w = Tn.w * 100, d = Tn.d * 100, h = Tn.h, ns = SIM.slots(G), G0 = opts.G0;
    // Adaptive room quality: keep close inspection rich, but spend less geometry and GPU work
    // when a full canopy of flowering plants is on screen.
    const plantCount = G.plants.length;
    const flowerCount = G.plants.reduce((n, p) => n + (p.stage === 'flower' || p.stage === 'fruit' ? 1 : 0), 0);
    const memGB = navigator.deviceMemory || 8, cores = navigator.hardwareConcurrency || 6;
    const weakDevice = memGB <= 4 || cores <= 4;
    const roomTier = roomLo() ? 'low'
      : (plantCount > 22 || flowerCount > 15 || (weakDevice && plantCount > 8)) ? 'low'
      : (plantCount > 10 || flowerCount > 7 || (weakDevice && plantCount > 4)) ? 'medium' : 'high';
    // v1.36: opening one plant lifts only that plant to full detail; the others keep their build, so tapping a pot never rebuilds the whole room
    const tierOf = p => opts.focus === p.slot && !roomLo() ? 'high' : roomTier;
    let roomScale = clamp(1 / (1 + Math.max(0, plantCount - 5) * 0.035 + flowerCount * 0.025), 0.42, 1);
    if (roomTier === 'medium') roomScale *= 0.84;
    if (roomTier === 'low') roomScale *= 0.66;
    // sites sit on a grid like a real tent (2 x 2 in a 4 x 4), site 1 at the front left
    const lay = layoutOf(Tn, ns), LY = lay.y, cwid = lay.cwid || lay.cellW;
    const slotPos = i => lay.pos[i] || [0, 0];
    const slotX3 = i => slotPos(i)[0], slotZ3 = i => slotPos(i)[1];
    // static shell: tent, frame, fan, filter, gear
    const C = G0.C || SIM.cap(G0);
    const lab = !!(G0.story && G0.story.ch === 'lab');
    const sKey = [w, d, h, ns, (G0.fan || {}).id, C.air, C.dehum, C.hum, C.heat, C.co2, C.ac, lab, lay.st].join('|');
    if (sKey !== roomKeyS) {
      roomKeyS = sKey; if (lab) buildHangar(G0, Tn); else if (lay.st === 'multi') buildMulti(G0, Tn, lay); else if (lay.st !== 'tent') buildPro(G0, Tn, lay); else buildStatic(G0, null, Tn); rNeed = true; roomKeyD = '';
      rscene.background = lab ? col3([226, 233, 236]) : null; rscene.fog = lab ? new T.Fog(col3([226, 233, 236]), 700, 4600) : null;
    }
    // lights and pots
    const view = opts.view;
    const dKey = view.map(([v, r]) => { const c = SIM.cellOf(G0, r); return c ? [v, c.id, Math.round(c.height), c.dim, SIM.cellOn(G0, r) ? 1 : 0].join(':') : v + ':-'; }).join(',') + '|' + G.plants.map(p => p.id + ':' + p.slot + ':' + p.pot + ':' + p.mk + ':' + Math.round(p.rz.water / p.rz.cap * 4)).join(',') + '|q:' + roomTier;
    if (dKey !== roomKeyD) {
      roomKeyD = dKey; rNeed = true;
      if (rdyn) { rscene.remove(rdyn); rdyn.traverse(o => { if (o.isMesh && o.geometry) o.geometry.dispose(); if (o.isLight && o.shadow && o.shadow.map) o.shadow.map.dispose(); }); }
      rdyn = new T.Group(); rscene.add(rdyn);
      const cellW = lay.cellW;
      let anyOn = false, nShadow = 0, spec0 = [255, 255, 255], dimSum = 0;
      const lamps = new T.Group(); rdyn.add(lamps);
      for (const [v, r] of view) {
        const c = SIM.cellOf(G0, r); if (!c) continue;
        const on = SIM.cellOn(G0, r), fx = fixtureMesh(c, on, cellW, lamps, slotX3(v), slotZ3(v), lay.st === 'multi' ? 196 : h - 4, LY);
        if (!fx || !on) continue;
        anyOn = true; spec0 = fx.spec; dimSum += fx.glow;
        const sp = new T.SpotLight(col3(mix(fx.spec, [255, 255, 255], 0.55)), 2.2 + fx.glow * 3.2, 0, clamp(Math.atan((cellW * 0.9) / Math.max(30, fx.y)), 0.55, 1.15), 0.85, 0);
        sp.position.set(slotX3(v), fx.y - 1, slotZ3(v)); sp.target.position.set(slotX3(v), LY, slotZ3(v));
        if (roomTier === 'high' && nShadow < 2) { sp.castShadow = true; sp.shadow.mapSize.set(768, 768); sp.shadow.bias = -0.0006; sp.shadow.normalBias = 0.6; sp.shadow.radius = 5; sp.shadow.camera.near = 5; sp.shadow.camera.far = fx.y + 10; nShadow++; }
        rdyn.add(sp, sp.target);
        // a faint beam of light in the air under the lamp
        const bh = fx.y - 2 - LY, br = Math.min(cellW * 0.55, Math.tan(sp.angle) * bh * 0.8);
        const beamG = new T.CylinderGeometry(fx.fw * 0.45, br, bh, 32, 1, true); beamG.translate(0, -bh / 2, 0);
        const bc = beamG.attributes.position, colA = [];
        for (let i = 0; i < bc.count; i++) { const t = (bc.getY(i) + bh) / bh; colA.push(t, t, t); }
        beamG.setAttribute('color', new T.Float32BufferAttribute(colA, 3));
        const beam = new T.Mesh(beamG, new T.MeshBasicMaterial({ color: col3(mix(fx.spec, [255, 255, 255], 0.5)), transparent: true, opacity: 0.05 + fx.glow * 0.06, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, vertexColors: true }));
        beam.position.set(slotX3(v), fx.y - 1, slotZ3(v)); rdyn.add(beam);
        const glowL = new T.PointLight(col3(fx.spec), 0.25 + fx.glow * 0.35, w * 1.2, 1.5); glowL.position.set(slotX3(v), fx.y - 12, slotZ3(v) + 10); rdyn.add(glowL);
      }
      bakeStatic(lamps);
      if (lab) { const hl = new T.HemisphereLight(col3([250, 252, 255]), col3([150, 158, 164]), 0.55); rdyn.add(hl); const sun = new T.DirectionalLight(col3([255, 250, 244]), 0.55); sun.position.set(300, 900, 500); sun.target.position.set(0, 0, 0); vshadow(sun, 260, 1024); rdyn.add(sun, sun.target); }
      const hemi = new T.HemisphereLight(anyOn ? col3(mix(spec0, [255, 255, 255], 0.6)) : col3([60, 80, 110]), col3([12, 12, 14]), anyOn ? 0.18 + dimSum / Math.max(1, view.length) * 0.22 : 0.07);
      rdyn.add(hemi);
      const roomL = new T.SpotLight(col3([255, 226, 190]), anyOn ? 0.35 : 0.5, 0, 0.9, 1, 0); roomL.position.set(w * 0.9, h * 2.2, d * 2.2); roomL.target.position.set(0, h * 0.3, 0);
      roomL.castShadow = roomTier === 'high' && plantCount <= 10; roomL.shadow.mapSize.set(roomTier === 'high' ? 768 : 512, roomTier === 'high' ? 768 : 512); roomL.shadow.bias = -0.0005; roomL.shadow.radius = 6; rdyn.add(roomL, roomL.target);
      if (window.ROOMDBG) { hemi.intensity = 1.2; }
      if (!anyOn) { const moon = new T.PointLight(col3([90, 140, 255]), 0.25, 0, 0); moon.position.set(0, h * 0.8, d * 1.5); rdyn.add(moon); } // a dim room-light leak through the door
      mylarMat.envMapIntensity = anyOn ? 0.9 : 0.15;
      for (const p of G.plants) { const pot = potFor(p); pot.position.x = slotX3(p.slot); pot.position.z = slotZ3(p.slot); pot.position.y += LY; rdyn.add(pot); }
    }
    // camera: whole tent, or framed on one pot
    const aspect = W / H, vf = 36 * Math.PI / 180, hf = Math.atan(Math.tan(vf / 2) * aspect) * 2;
    let target, pos;
    if (opts.focus != null) {
      // fly in close to one site inside the same tent
      const p = G.plants.find(q => q.slot === opts.focus), top = p ? SIM.potH(p) + p.height : 40;
      const fh = clamp(Math.max(top + 30, 95), 0, h), fwid = Math.max(cwid * 1.5, fh * 0.75);
      const dist = Math.max((fh * 0.55) / Math.tan(vf / 2), (fwid / 2) / Math.tan(hf / 2));
      const fx = slotX3(opts.focus), fz = slotZ3(opts.focus), yaw = 0.12;
      const fl = lab ? Math.max(fh, h + 10) : fh, dl = dist * (lab ? 1.75 : 1), ya = lab ? 0.5 : yaw; target = V(fx, fl * (lab ? 0.5 : 0.45), fz); pos = V(fx + Math.sin(ya) * dl, fl * (lab ? 0.5 : 0.45) + dl * (lab ? 0.2 : 0.16), fz + Math.cos(ya) * dl);
    } else {
      // frame from the floor to just above the highest lamp (or the tallest plant), not the empty roof
      let topY = 90; for (const [, r] of view) { const c = SIM.cellOf(G0, r); if (c) topY = Math.max(topY, Math.min(h, c.height + 22)); }
      for (const p of G.plants) topY = Math.max(topY, Math.min(h, SIM.potH(p) + p.height + 30));
      const vis = Math.min(h, topY);
      // three-quarter view from the front right: you see into the open door and along the tent's side
      const wf = lay.benches ? Math.min(w, lay.benches[0].len + 40) : lay.st === 'multi' ? w * 0.95 : w, df = lay.benches ? Math.min(d, Math.abs(lay.benches[0].z - lay.benches[lay.benches.length - 1].z) + 120) : d;
      const yaw = aspect > 1.1 ? 0.42 : 0.22, r = 0.5 * Math.hypot(wf * 1.1, vis * 1.05) + df * 0.12;
      const dist = r / Math.sin(Math.min(vf, hf) / 2) * (aspect > 1.1 ? 0.76 : 0.9) * (lab ? 1.7 : 1);
      target = V(w * 0.06, vis * (lab ? 0.4 : 0.47), d * 0.05); pos = V(target.x + Math.sin(yaw) * dist, vis * 0.47 + dist * (lab ? 0.42 : 0.17), target.z + Math.cos(yaw) * dist);
      { const half = dist * Math.tan(hf / 2) * 0.92, ext = Math.max(wf, df * 0.6) / 2 + 20 - half; panShift('room', target, pos, yaw, half, -ext - w * 0.06, ext - w * 0.06); }
    }
    // plants: rebuilt one at a time, at most ~3 per second, each in the detail its distance calls for
    { const mv = !!rCam && !opts.snap && camOK(rCam) && rCam.t.distanceTo(target) + rCam.p.distanceTo(pos) > 4;
      const q = syncPlants(G, opts.focus, { id: 'r', map: rplants, scene: rscene, moving: mv, last: rLastBuild, sig: p => opts.keys.get(p.id) || '', tier: tierOf,
        at: p => [slotX3(p.slot), SIM.potH(p) + (p.mk === 'hydro' ? 1 : -1.5) + LY, slotZ3(p.slot)],
        far: (p, o) => opts.focus === p.slot ? { lv: 0 } : lodFor(o, opts.focus != null, slotX3(p.slot), SIM.potH(p) + LY, slotZ3(p.slot), p.height, target, pos, vf, aspect, H * dpr),
        opt: p => { ROOM_BUDGET_SCALE = tierOf(p) === 'high' && opts.focus === p.slot ? 1 : roomScale; return { hi: tierOf(p) !== 'low' }; },
        prep: grp => grp.traverse(m => { if (m.isMesh) { m.castShadow = roomTier === 'high' && plantCount <= 10; m.receiveShadow = false; } if (m.isPoints) { m.material.size = 1.4 * clamp(dpr * 0.8, 1, 2); m.material.sizeAttenuation = false; } }) });
      rLastBuild = q.last; if (q.need) rNeed = true; }
    for (const p of G.plants) { const o = rplants.get(p.id); if (o && glint(o, p.health > 0 ? (p.lit ? 1 : 0.06) : 0)) rNeed = true; }
    // wind: gentle sway, stronger with a circulation fan; re-render about 15 times a second
    if (opts.anim && G.plants.length) { const tA = performance.now(); if (tA - (room.lastAnim || 0) > (room.animEvery || 66)) { room.lastAnim = tA; WIND.t.value = tA / 1000; WIND.amp.value = (G0.C && G0.C.air ? 1.3 : 0.5) * (opts.focus != null ? 0.8 : 1); rSway = true; } }
    if (!rCam || opts.snap || !camOK(rCam)) rCam = { t: target.clone(), p: pos.clone() };
    const dt = rCam.t.distanceTo(target) + rCam.p.distanceTo(pos);
    if (dt > 0.05) { rCam.t.lerp(target, 0.16); rCam.p.lerp(pos, 0.16); rSway = true; }
    const dims = [W, H, dpr].join('x');
    if (dims !== rDims) { rDims = dims; rSway = true; }
    if (shadowMode !== 'room') rSway = true; // the tent, garden and lab share one renderer and one canvas: redraw after another view used it
    if ((rNeed || rSway) && !rLost && !RR.getContext().isContextLost()) {
      // wind sway runs in the vertex shader only, so the shadow maps (cast without it) stay valid: skip those passes
      RR.shadowMap.needsUpdate = rNeed || shadowMode !== 'room'; shadowMode = 'room'; rNeed = rSway = false; room.fresh = (room.fresh || 0) + 1;
      const Wp = Math.round(W * dpr), Hp = Math.round(H * dpr);
      room.t0 = performance.now(); // render.js times the draw plus its copy to pace the sway
      RR.setPixelRatio(1); RR.setSize(Wp, Hp, false);
      rcam.aspect = aspect; rcam.fov = 36; rcam.updateProjectionMatrix();
      rcam.position.copy(rCam.p); rcam.lookAt(rCam.t); rcam.updateMatrixWorld();
      RR.render(rscene, rcam);
    }
    const proj = (x, y, z) => { const v = V(x, y, z).project(rcam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; };
    const a = proj(-w / 2, 0, 0), b = proj(w / 2, 0, 0), top = proj(0, h, 0);
    const s = (b[0] - a[0]) / w;
    const slotXY = i => { const j = opts.focus != null ? opts.focus : i; return proj(slotX3(j), 0, slotZ3(j) + 17); };
    // where a plant actually sits on screen: pot rim, plant top and a half-width, for HUD frames that follow the plant
    const plantBox = p => { const x = slotX3(p.slot), z = slotZ3(p.slot), y = SIM.potH(p) + LY, b = proj(x, y, z), t = proj(x, y + Math.max(4, p.height), z), f = proj(x, LY, z), e = proj(x + Math.max(10, (p.natH || p.height) * 0.35), y + p.height * 0.5, z); return { x: b[0], rim: b[1], top: t[1], floor: f[1], half: Math.abs(e[0] - b[0]) }; };
    return { canvas: RR.domElement, ver: 'r' + (room.fresh || 0), slotXY, plantBox, gm: { floorY: a[1], ceilY: top[1], rowX0: a[0], rowX1: b[0], s, ns, th: h, fx0: 0, fx1: W, ftop: 0, fbot: H, bx0: a[0], bx1: b[0], btop: top[1], bbot: a[1] }, proj };
  }


  /* ---------- the outdoor garden: patio pots under the real sun ---------- */
  const GR = (k, i) => hash(k * 131 + 7, i);
  let gscene = null, gstat = null, gdyn = null, gKeyS = '', gKeyD = '', gCam = null, gNeed = true, gDims = '', gRain = null, gSky = '';
  const gplants = new Map(); let gLastBuild = 0, gExp = 1;
  function gardenInit() {
    gscene = new T.Scene(); gscene.environment = rscene.environment;
  }
  function paverTex() {
    return canvasTex(512, (g, N) => {
      g.fillStyle = '#6f6a62'; g.fillRect(0, 0, N, N);
      const s = N / 4;
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { const v = 150 + Math.random() * 40 | 0, w = (Math.random() - 0.5) * 14; g.fillStyle = `rgb(${v + 8 + w},${v + w},${v - 10 + w})`; g.fillRect(c * s + 3, r * s + 3, s - 6, s - 6); for (let k = 0; k < 300; k++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},.06)`; g.fillRect(c * s + 3 + Math.random() * (s - 6), r * s + 3 + Math.random() * (s - 6), 2, 2); } }
    }, [2, 2]);
  }
  function soilTex() {
    return canvasTex(512, (g, N) => {
      g.fillStyle = '#3b2a1e'; g.fillRect(0, 0, N, N);
      for (let i = 0; i < 9000; i++) { const v = 30 + Math.random() * 50 | 0, r = 0.6 + Math.random() * 2.2; g.fillStyle = `rgba(${v + 22},${v + 8},${v - 6},0.75)`; g.beginPath(); g.arc(Math.random() * N, Math.random() * N, r, 0, Math.PI * 2); g.fill(); }
      for (let i = 0; i < 260; i++) { const v = 120 + Math.random() * 60 | 0; g.fillStyle = `rgba(${v},${v - 10},${v - 30},0.5)`; g.fillRect(Math.random() * N, Math.random() * N, 2 + Math.random() * 3, 2 + Math.random() * 2); }
    }, [3, 2]);
  }
  function plankTex() {
    return canvasTex(512, (g, N) => {
      const n = 8, w = N / n;
      for (let i = 0; i < n; i++) { const v = 120 + Math.random() * 30 | 0; g.fillStyle = `rgb(${v + 20},${v - 8},${v - 40})`; g.fillRect(i * w, 0, w - 3, N); for (let k = 0; k < 40; k++) { g.strokeStyle = `rgba(60,35,15,${0.08 + Math.random() * 0.1})`; g.beginPath(); const x = i * w + Math.random() * w; g.moveTo(x, 0); g.bezierCurveTo(x + 4, N * 0.3, x - 4, N * 0.6, x + 2, N); g.stroke(); } g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(i * w + w - 3, 0, 3, N); }
    }, [3, 1]);
  }
  function skyTex(el, cloud, raining) {
    const day = clamp(Math.sin(el) * 3, 0, 1), dusk = clamp(1 - Math.abs(el) * 6, 0, 1) * (el > -0.15 ? 1 : 0), grey = clamp(cloud * 0.8 + (raining ? 0.3 : 0), 0, 1);
    const top = mix(mix([10, 14, 30], [70, 130, 210], day), [120, 128, 138], grey * day), hor = mix(mix(mix([20, 26, 44], [175, 210, 238], day), [255, 170, 110], dusk * 0.8), [170, 175, 180], grey * day);
    return canvasTex(256, (g, N) => { const gr = g.createLinearGradient(0, 0, 0, N); gr.addColorStop(0, `rgb(${top.map(v => v | 0)})`); gr.addColorStop(0.75, `rgb(${hor.map(v => v | 0)})`); gr.addColorStop(1, `rgb(${hor.map(v => v | 0)})`); g.fillStyle = gr; g.fillRect(0, 0, N, N);
      if (cloud > 0.2 && el > -0.1) for (let i = 0; i < 60 * cloud; i++) { const x = Math.random() * N, y = Math.random() * N * 0.6, r = 10 + Math.random() * 30; const cg = g.createRadialGradient(x, y, 0, x, y, r); const cv = raining ? 150 : 245 * (0.4 + day * 0.6); cg.addColorStop(0, `rgba(${cv},${cv},${cv + 5},${0.25 * cloud})`); cg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = cg; g.fillRect(x - r, y - r, r * 2, r * 2); } });
  }
  /* landscaped garden set: porcelain terrace, striped lawn, clipped hedges, a charcoal feature wall with a hardwood screen,
     a layered border of box, lavender and grasses, multi-stem olives, a reflecting pool with a water blade and low lighting.
     Textures are built once and shared, so rebuilding the set never leaks GPU memory. */
  const GTX = {}, gtx = (k, f) => GTX[k] || (GTX[k] = f());
  const GN = LOWMEM ? 256 : 512;
  const gnoise = (x, y, z, s) => Math.sin(x * 0.071 + s) * Math.sin(y * 0.083 + s * 1.7) * Math.sin(z * 0.067 + s * 2.3) + 0.5 * Math.sin(x * 0.19 + z * 0.13 + s * 3.1) * Math.sin(y * 0.21 + s) + 0.3 * Math.sin(x * 0.47 + y * 0.39 + z * 0.43 + s * 5);
  let gWash = [];
  function lawnTex() {
    return gtx('lawn', () => canvasTex(GN, (g, N) => {
      for (let s = 0; s < 2; s++) { g.fillStyle = s ? '#3d5a2b' : '#476932'; g.fillRect(0, s * N / 2, N, N / 2); } // two mowing stripes per tile
      const n = N * N / 9, u = N / 512;
      for (let i = 0; i < n; i++) { const x = Math.random() * N, y = Math.random() * N, dk = y > N / 2, l = (dk ? 19 : 24) + Math.random() * 17, h = 76 + Math.random() * 24; g.strokeStyle = `hsla(${h},${30 + Math.random() * 22}%,${l}%,.5)`; g.lineWidth = u; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 3 * u, y - u * (2 + Math.random() * 4)); g.stroke(); }
    }, [10, 10]));
  }
  function slabTex() { // large-format porcelain in a half bond, 120 x 60 cm, hairline joints
    return gtx('slab', () => canvasTex(GN, (g, N) => {
      g.fillStyle = '#77736c'; g.fillRect(0, 0, N, N);
      const sw = N / 2, sh = N / 4, j = Math.max(1, N / 300);
      for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
        const x = c * sw - (r % 2 ? sw / 2 : 0), y = r * sh, v = 200 + (hash(c + r * 7, 5) - 0.5) * 12;
        g.fillStyle = `rgb(${v + 3 | 0},${v | 0},${v - 7 | 0})`; g.fillRect(x + j, y + j, sw - 2 * j, sh - 2 * j);
        for (let k = 0; k < 700; k++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '96,90,82' : '255,255,250'},${0.03 + Math.random() * 0.05})`; g.fillRect(x + j + Math.random() * (sw - 2 * j), y + j + Math.random() * (sh - 2 * j), 1.5, 1.5); }
      }
    }));
  }
  function renderTex() { // smooth charcoal render
    return gtx('render', () => canvasTex(GN, (g, N) => { g.fillStyle = '#4a4c4f'; g.fillRect(0, 0, N, N); for (let i = 0; i < N * 40; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '20,20,22' : '200,200,205'},${0.025 + Math.random() * 0.03})`; g.fillRect(Math.random() * N, Math.random() * N, 2, 2); } }));
  }
  function cortenTex() { // weathered steel: deep rust with darker blooms
    return gtx('corten', () => canvasTex(GN, (g, N) => {
      g.fillStyle = '#62301a'; g.fillRect(0, 0, N, N);
      for (let i = 0; i < 160; i++) { const x = Math.random() * N, y = Math.random() * N, r = N * (0.02 + Math.random() * 0.08), c = [[146, 72, 32], [92, 44, 24], [62, 34, 24], [170, 92, 44]][i % 4], gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${c},.35)`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
      for (let i = 0; i < N * 30; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '40,20,10' : '200,110,60'},.12)`; g.fillRect(Math.random() * N, Math.random() * N, 1.5, 1.5); }
    }));
  }
  function gravelTex() {
    return gtx('gravel', () => canvasTex(GN, (g, N) => { g.fillStyle = '#a49c8e'; g.fillRect(0, 0, N, N); for (let i = 0; i < N * 22; i++) { const v = 120 + Math.random() * 110 | 0, r = N / 512 * (0.8 + Math.random() * 1.8); g.fillStyle = `rgb(${v + 6},${v},${v - 10})`; g.beginPath(); g.ellipse(Math.random() * N, Math.random() * N, r * 1.3, r, Math.random() * 3, 0, TAU); g.fill(); } }, [4, 4]));
  }
  function barkMulchTex() {
    return gtx('mulch', () => canvasTex(GN, (g, N) => { g.fillStyle = '#2a1d15'; g.fillRect(0, 0, N, N); for (let i = 0; i < N * 9; i++) { const v = 40 + Math.random() * 45 | 0; g.fillStyle = `rgba(${v + 25},${v + 8},${v - 6},.85)`; g.save(); g.translate(Math.random() * N, Math.random() * N); g.rotate(Math.random() * 3); g.fillRect(0, 0, N / 512 * (3 + Math.random() * 6), N / 512 * (1.2 + Math.random() * 2)); g.restore(); } }, [3, 1]));
  }
  function leafMassTex(k, base, lo, hi) { // dense clipped foliage: thousands of small overlapping leaves
    return gtx('lm' + k, () => canvasTex(GN, (g, N) => {
      g.fillStyle = `rgb(${base})`; g.fillRect(0, 0, N, N);
      const n = N * N / 55, u = N / 512;
      for (let i = 0; i < n; i++) {
        const t = i / n, c = mix(lo, hi, Math.min(1, t * 0.7 + Math.random() * 0.5)), x = Math.random() * N, y = Math.random() * N, a = Math.random() * TAU, L = u * (3.2 + Math.random() * 2.6);
        g.save(); g.translate(x, y); g.rotate(a);
        g.fillStyle = `rgba(0,0,0,.25)`; g.beginPath(); g.ellipse(u * 0.8, u * 0.8, L, L * 0.48, 0, 0, TAU); g.fill();
        g.fillStyle = `rgb(${c.map(v => v | 0)})`; g.beginPath(); g.ellipse(0, 0, L, L * 0.48, 0, 0, TAU); g.fill();
        g.fillStyle = 'rgba(255,255,240,.10)'; g.beginPath(); g.ellipse(-L * 0.2, -L * 0.12, L * 0.55, L * 0.2, 0, 0, TAU); g.fill();
        g.restore();
      }
    }));
  }
  const yewMat = () => gtx('m_yew', () => { const t = leafMassTex('yew', [18, 34, 18], [24, 48, 24], [70, 104, 50]); return new T.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 1.4, roughness: 0.85 }); });
  const boxMat = () => gtx('m_box', () => { const t = leafMassTex('box', [26, 46, 20], [36, 66, 28], [96, 132, 58]); return new T.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 1.2, roughness: 0.75 }); });
  const cypMat = () => gtx('m_cyp', () => { const t = leafMassTex('cyp', [16, 30, 20], [22, 44, 28], [58, 86, 52]); return new T.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 1.6, roughness: 0.9 }); });
  function roundBox(w, h, d, r, amp, seed, us) { // rounded box with a clipped-hedge wobble and world-scale uvs
    r = Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01); us = us || 60;
    const g = new T.BoxGeometry(w, h, d, Math.min(60, Math.max(2, Math.round(w / 10))), Math.min(30, Math.max(2, Math.round(h / 10))), Math.min(30, Math.max(2, Math.round(d / 10))));
    const P = g.attributes.position, Nn = g.attributes.normal, U = g.attributes.uv, hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r, v = new T.Vector3(), c = new T.Vector3(), n = new T.Vector3();
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); c.set(clamp(v.x, -hx, hx), clamp(v.y, -hy, hy), clamp(v.z, -hz, hz));
      n.subVectors(v, c); if (n.lengthSq() < 1e-8) n.fromBufferAttribute(Nn, i); n.normalize();
      const q = amp ? gnoise(v.x, v.y, v.z, seed) * amp * (v.y < -h / 2 + 2 ? 0 : 1) : 0;
      v.copy(c).addScaledVector(n, r + q); P.setXYZ(i, v.x, v.y, v.z); Nn.setXYZ(i, n.x, n.y, n.z);
      const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
      if (ay > ax && ay > az) U.setXY(i, v.x / us, v.z / us); else if (ax > az) U.setXY(i, v.z / us, v.y / us); else U.setXY(i, v.x / us, v.y / us);
    }
    return g;
  }
  function blob(rx, ry, rz, amp, seed, taper) { // clipped topiary ball or cypress column
    const g = new T.SphereGeometry(1, 36, 28), P = g.attributes.position, U = g.attributes.uv, v = new T.Vector3();
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); const t = (v.y + 1) / 2, k = taper ? 1 - taper * Math.pow(t, 1.6) : 1;
      const n = v.clone(), q = 1 + gnoise(v.x * rx, v.y * ry, v.z * rz, seed) * amp;
      P.setXYZ(i, n.x * rx * k * q, n.y * ry * q, n.z * rz * k * q);
      U.setXY(i, U.getX(i) * TAU * rx / 60, U.getY(i) * Math.PI * ry / 60);
    }
    g.computeVertexNormals(); return g;
  }
  function uvScale(g, su, sv) { const U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * su, U.getY(i) * sv); return g; }
  function gmesh(geo, mat, x, y, z, parent, cast) { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.receiveShadow = true; m.castShadow = cast !== false; parent.add(m); return m; }
  function clumpGeo(kind) { // one clump of blades as a single mesh with vertex colours
    return gtx('cg' + kind, () => {
      const pos = [], col = [], R = (i, k) => hash(i * 17 + k, kind === 'grass' ? 3 : 9);
      const blade = (x0, z0, a, H, lean, wb, colf, i, wf) => {
        const segs = 5, dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx; let prev = null;
        for (let s = 0; s <= segs; s++) {
          const t = s / segs, r = lean * t * t * H, y = H * (t - 0.18 * lean * t * t), wd = wb * (wf ? wf(t) : 1 - t * 0.92), cx = x0 + dx * r, cz = z0 + dz * r; let c = colf(t);
          const L = [cx - px * wd, y, cz - pz * wd], Rr = [cx + px * wd, y, cz + pz * wd];
          c = c.map(v => Math.pow(v, 2.2)); // vertex colours are linear
          if (prev) { pos.push(...prev[0], ...prev[1], ...L, ...prev[1], ...Rr, ...L); col.push(...prev[2], ...prev[2], ...c, ...prev[2], ...c, ...c); }
          prev = [L, Rr, c];
        }
      };
      if (kind === 'grass') { // feather-reed style grass: upright, arching tips, straw-green with buff plumes
        for (let i = 0; i < 70; i++) { const a = R(i, 1) * TAU, rr = R(i, 2) * 9, H = 60 + R(i, 3) * 45, lean = 0.3 + R(i, 4) * 0.6, g0 = mix([50, 74, 34], [78, 98, 46], R(i, 5)); blade(Math.cos(a) * rr, Math.sin(a) * rr, a, H, lean, 0.9, t => mix(mix([30, 46, 22], g0, Math.min(1, t * 2.5)), [138, 132, 92], Math.max(0, t - 0.7) * 1.4).map(v => v / 255), i); }
        for (let i = 0; i < 12; i++) { const a = R(i, 6) * TAU, rr = R(i, 7) * 6, H = 95 + R(i, 8) * 30; blade(Math.cos(a) * rr, Math.sin(a) * rr, a, H, 0.08 + R(i, 9) * 0.15, 1.2, t => (t < 0.7 ? [104, 100, 70] : [150, 134, 104]).map(v => v / 255), i, t => t < 0.7 ? 0.25 : 1.4 * (1 - (t - 0.7) / 0.3) + 0.2); }
      } else { // lavender: grey-green tufts with violet spikes
        for (let i = 0; i < 60; i++) { const a = R(i, 1) * TAU, rr = R(i, 2) * 12, H = 18 + R(i, 3) * 14; blade(Math.cos(a) * rr, Math.sin(a) * rr, a, H, 0.5 + R(i, 4) * 0.6, 0.7, t => mix([92, 112, 86], [140, 156, 130], t).map(v => v / 255), i); }
        for (let i = 0; i < 46; i++) { const a = R(i, 6) * TAU, rr = R(i, 7) * 13, H = 40 + R(i, 8) * 16, c0 = mix([96, 70, 160], [130, 96, 190], R(i, 9)); blade(Math.cos(a) * rr, Math.sin(a) * rr, a, H, 0.12 + R(i, 5) * 0.25, 1.1, t => (t < 0.62 ? [100, 120, 90] : c0).map(v => v / 255), i, t => t < 0.62 ? 0.28 : 1 - (t - 0.62) * 1.4); }
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
      return g;
    });
  }
  const clumpMat = () => gtx('m_clump', () => new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.8 }));
  function clumps(parent, kind, pts) {
    const im = new T.InstancedMesh(clumpGeo(kind), clumpMat(), pts.length), M4 = new T.Matrix4(), q = new T.Quaternion(), s = new T.Vector3();
    pts.forEach(([x, z, k], i) => { q.setFromAxisAngle(UP, hash(i, x | 0) * TAU); s.setScalar(k || 1); M4.compose(V(x, 0, z), q, s); im.setMatrixAt(i, M4); });
    im.castShadow = true; im.receiveShadow = true; parent.add(im); im.userData.shared = true; return im;
  }
  /* companion plants: low-poly but botanically faithful clumps (leaf shapes, flower forms, real colours) as one
     vertex-coloured mesh per species, built once and shared; placed with InstancedMesh so phones stay fast */
  function compGeo(kind) {
    return gtx('cpg' + kind + (LOWMEM ? 'L' : ''), () => {
      const pos = [], col = [], DK = LOWMEM ? 0.65 : 1, nn = n => Math.max(1, Math.round(n * DK));
      let sd = 1; const r = () => hash(sd++, 77 + kind.length * 13 + kind.charCodeAt(0));
      const lin = c => [Math.pow(clamp(c[0], 0, 255) / 255, 2.2), Math.pow(clamp(c[1], 0, 255) / 255, 2.2), Math.pow(clamp(c[2], 0, 255) / 255, 2.2)];
      const tri = (a, b, c, ca, cb, cc) => { pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); const A = lin(ca), B = lin(cb || ca), C = lin(cc || cb || ca); col.push(...A, ...B, ...C); };
      const ad = (p, d, k) => [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k];
      const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
      const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      const sh = (c, k) => { const f = 1 - k / 2 + r() * k; return [c[0] * f, c[1] * f, c[2] * f]; };
      const dirOf = (yaw, el) => [Math.cos(el) * Math.cos(yaw), Math.sin(el), Math.cos(el) * Math.sin(yaw)];
      const basis = n => { const a = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u = nrm(crs(n, a)); return [u, crs(n, u)]; };
      // a leaf, petal or blade: a folded ribbon along a drooping spine; o.shape picks the outline
      function leaf(p0, d, L, Wd, o) {
        o = o || {}; const segs = o.segs || 4, droop = o.droop || 0, fold = o.fold == null ? 0.18 : o.fold, c0 = o.c0, c1 = o.c1 || o.c0, cm = o.cm || mix(c0, [235, 240, 210], 0.18);
        let sd2 = nrm(crs(d, [0, 1, 0])); if (!isFinite(sd2[0]) || Math.hypot(...crs(d, [0, 1, 0])) < 0.05) sd2 = [1, 0, 0];
        if (o.roll) { const [u, v] = [sd2, nrm(crs(sd2, d))]; sd2 = nrm(ad(u.map(x => x * Math.cos(o.roll)), v, Math.sin(o.roll))); }
        const nv = nrm(crs(sd2, d));
        const wf = t => o.shape === 'blade' ? 1 - t * 0.9 : o.shape === 'lance' ? Math.pow(Math.sin(Math.PI * t), 1.1) : o.shape === 'heart' ? Math.pow(Math.sin(Math.PI * Math.pow(t, 0.62)), 0.8) : o.shape === 'petal' ? Math.pow(Math.sin(Math.PI * Math.pow(t, 0.55)), 0.6) : o.shape === 'point' ? Math.sin(Math.PI * Math.pow(t, 0.7)) * (1 - t * 0.2) : Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.75);
        let prev = null;
        for (let s = 0; s <= segs; s++) {
          const t = s / segs, c = ad(ad(p0, d, L * t), [0, -1, 0], droop * L * t * t), w = Wd * wf(t) / 2, f = fold * w, cc = mix(c0, c1, t);
          const Lp = ad(ad(c, sd2, -w), nv, -f), Rp = ad(ad(c, sd2, w), nv, -f), M = c;
          const ce = mix(cc, [0, 0, 0], 0.12), cv = mix(cc, cm, 0.6);
          if (prev) { tri(prev[0], prev[1], Lp, prev[3], prev[4], ce); tri(prev[1], M, Lp, prev[4], cv, ce); tri(prev[1], prev[2], M, prev[4], prev[3], cv); tri(prev[2], Rp, M, prev[3], ce, cv); }
          prev = [Lp, M, Rp, ce, cv];
        }
      }
      function stem(a, b, rad, c0, c1) { // three-sided stalk
        const d = nrm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), [u, v] = basis(d), P = [], Q = [];
        for (let i = 0; i < 3; i++) { const an = i * TAU / 3, o = ad(u.map(x => x * Math.cos(an)), v, Math.sin(an)); P.push(ad(a, o, rad)); Q.push(ad(b, o, rad * 0.75)); }
        for (let i = 0; i < 3; i++) { const j = (i + 1) % 3, k0 = mix(c0, [0, 0, 0], i * 0.08); tri(P[i], P[j], Q[i], k0, k0, c1 || c0); tri(P[j], Q[j], Q[i], k0, c1 || c0, c1 || c0); }
      }
      const curve = (a, d, L, lean, n) => { const pts = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([a[0] + d[0] * L * t + lean[0] * t * t * L, a[1] + L * t * (1 - 0.15 * t * Math.hypot(lean[0], lean[2])), a[2] + d[2] * L * t + lean[2] * t * t * L]); } return pts; };
      const stalk = (pts, r0, c0, c1) => { for (let i = 1; i < pts.length; i++) stem(pts[i - 1], pts[i], r0 * (1 - 0.5 * i / pts.length), mix(c0, c1, (i - 1) / pts.length), mix(c0, c1, i / pts.length)); };
      function star(c, rad, n, nv, col, k) { // a tiny flower: n petal triangles round a centre
        const [u, v] = basis(nv), a0 = r() * TAU;
        for (let i = 0; i < n; i++) { const a = a0 + i * TAU / n, b = a + TAU / n * (k || 0.5); const P = ad(ad(c, u, Math.cos(a) * rad), v, Math.sin(a) * rad), Q = ad(ad(c, u, Math.cos(b) * rad * 0.35), v, Math.sin(b) * rad * 0.35); const Qb = ad(ad(c, u, Math.cos(a - (b - a)) * rad * 0.35), v, Math.sin(a - (b - a)) * rad * 0.35); tri(c, Qb, P, mix(col, [255, 240, 150], 0.3), col, col); tri(c, P, Q, mix(col, [255, 240, 150], 0.3), col, col); }
      }
      function bloom(c, nv, n, L, Wd, o) { // a flower of n real petals, cupped by o.cup, with a small cone centre
        const [u, v] = basis(nv), a0 = r() * TAU;
        for (let i = 0; i < n; i++) { const a = a0 + i * TAU / n, d = nrm(ad(ad(u.map(x => x * Math.cos(a)), v, Math.sin(a)), nv, o.cup || 0)); leaf(ad(c, nv, 0.05), d, L * (0.9 + r() * 0.2), Wd, { shape: o.shape || 'petal', c0: o.c0, c1: o.c1, cm: o.c1, fold: o.fold == null ? -0.08 : o.fold, segs: o.segs || 3, droop: o.droop || 0 }); }
        if (o.cc) { const cr = o.cr || L * 0.25, k = 6, tip = ad(c, nv, cr * (o.ch || 0.5)), R0 = []; for (let i = 0; i < k; i++) { const a = i * TAU / k; R0.push(ad(ad(ad(c, u, Math.cos(a) * cr), v, Math.sin(a) * cr), nv, 0.15)); } for (let i = 0; i < k; i++) tri(R0[i], R0[(i + 1) % k], tip, o.cc, o.cc, mix(o.cc, [255, 230, 120], 0.25)); }
      }
      function pinnate(p0, d, L, n, lw, o) { // compound leaf: a rachis with paired leaflets
        leaf(p0, d, L, lw * 0.25, { shape: 'blade', c0: o.c0, droop: o.droop || 0.15, fold: 0, segs: 2 });
        for (let i = 1; i <= n; i++) { const t = i / (n + 1), at = ad(ad(p0, d, L * t), [0, -1, 0], (o.droop || 0.15) * L * t * t), sd2 = nrm(crs(d, [0, 1, 0])); for (const s of [-1, 1]) { const dd = nrm(ad(ad(d, sd2, s * 1.4), [0, 1, 0], 0.15)); leaf(at, dd, L * (o.k || 0.3) * (1 - t * 0.5), lw, { shape: o.shape || 'lance', c0: sh(o.c0, 0.15), c1: o.c1, segs: 2, fold: 0.1, droop: 0.2 }); } }
      }
      const G = [74, 120, 52];
      if (kind === 'marigold') { // French marigold: a dark, finely cut mound under bicolour pompoms
        for (let s = 0; s < nn(12); s++) { const a = s / 12 * TAU + r(), el = 1.15 + r() * 0.3, H = 13 + r() * 10, pts = curve([Math.cos(a) * 2, 0, Math.sin(a) * 2], [Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35], H, [Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3], 3); stalk(pts, 0.35, [70, 90, 40], [90, 80, 40]);
          for (let k = 0; k < 7; k++) { const t = 0.1 + k * 0.12, p = pts[Math.min(3, Math.round(t * 3))], ya = a + k * 2.4; pinnate(p, dirOf(ya, -0.15 + r() * 0.6), 7 + r() * 3, 5, 1.15, { c0: [34, 66, 30], c1: [54, 90, 40], k: 0.4 }); }
          const top = pts[3]; for (let ring = 0; ring < 3; ring++) bloom(ad(top, [0, 1, 0], ring * 0.35), [0, 1, 0], [14, 12, 9][ring], [2.6, 2.0, 1.4][ring], [1.9, 1.6, 1.2][ring], { cup: [0.15, 0.7, 1.4][ring], c0: ring ? [235, 120, 20] : [140, 36, 18], c1: ring ? [250, 175, 30] : [228, 120, 24], fold: -0.15, segs: 2 }); }
      } else if (kind === 'nasturtium') { // round, pale-veined shield leaves on long stalks; orange trumpet flowers
        for (let i = 0; i < nn(30); i++) { const a = r() * TAU, L = 6 + r() * 16, el = 0.5 + r() * 0.7, d = dirOf(a, el), tip = ad(ad([0, 0, 0], d, L), [0, -1, 0], L * 0.2);
          stem([0, 0, 0], ad(tip, [0, -1, 0], 0.5), 0.22, [110, 140, 70]); const rad = 2.8 + r() * 2.8, nv = nrm([Math.cos(a) * 0.35 * (r() - 0.3), 1, Math.sin(a) * 0.35]), [u, v] = basis(nv), n = 10, c = sh([72, 128, 58], 0.2), rim = [];
          for (let k = 0; k < n; k++) { const an = k * TAU / n; rim.push(ad(ad(ad(tip, u, Math.cos(an) * rad), v, Math.sin(an) * rad), nv, rad * 0.12)); }
          for (let k = 0; k < n; k++) tri(tip, rim[k], rim[(k + 1) % n], mix(c, [200, 215, 170], 0.5), c, mix(c, [0, 0, 0], 0.1)); }
        for (let i = 0; i < nn(6); i++) { const a = r() * TAU, L = 10 + r() * 8, p = ad(dirOf(a, 0.6), [0, 1, 0], 0).map(x => x * L), hue = [[235, 110, 20], [205, 40, 20], [240, 180, 40]][i % 3]; stem([0, 0, 0], p, 0.18, [110, 140, 70]); bloom(p, nrm([Math.cos(a), 0.9, Math.sin(a)]), 5, 2.4, 2.0, { cup: 0.35, c0: mix(hue, [120, 20, 10], 0.3), c1: hue, cc: [200, 140, 30], cr: 0.4 }); }
      } else if (kind === 'basilc') { // Genovese basil: square stems with glossy, cupped leaf pairs and white flower spikes
        for (let s = 0; s < nn(7); s++) { const a = r() * TAU, H = 24 + r() * 12, lean = [Math.cos(a) * 0.25, 0, Math.sin(a) * 0.25], pts = curve([Math.cos(a) * 1.5, 0, Math.sin(a) * 1.5], [0, 0, 0], H, lean, 4); stalk(pts, 0.4, [90, 130, 60], [110, 150, 70]);
          const nodes = Math.round(H / 4); for (let k = 1; k <= nodes; k++) { const t = k / (nodes + 1), p = ad(ad([pts[0][0], 0, pts[0][2]], lean, t * t * H), [0, 1, 0], H * t), ya = a + k * Math.PI / 2, Ls = 7 * (1 - t * 0.5) + r();
            for (const sg of [0, Math.PI]) leaf(p, dirOf(ya + sg, 0.3 - t * 0.2), Ls, Ls * 0.62, { shape: 'ovate', c0: [52, 120, 36], c1: [78, 150, 46], fold: -0.35, droop: 0.35, segs: 4 }); }
          const tp = pts[4]; for (let k = 0; k < 6; k++) star(ad(tp, [0, 1, 0], k * 0.7), 0.45, 5, [Math.cos(k * 2), 0.3, Math.sin(k * 2)], [238, 236, 226]); }
      } else if (kind === 'borage') { // hairy grey-green rosette, branched stems, nodding sky-blue stars with dark cones
        for (let i = 0; i < nn(11); i++) { const a = i / 11 * TAU + r() * 0.5; leaf([0, 1, 0], dirOf(a, 0.35 + r() * 0.3), 13 + r() * 6, 6 + r() * 2, { shape: 'ovate', c0: [54, 86, 48], c1: [86, 114, 72], cm: [120, 140, 104], fold: 0.25, droop: 0.55, segs: 5 }); }
        for (let s = 0; s < 3; s++) { const a = s * 2.1 + r(), H = 40 + r() * 15, pts = curve([0, 0, 0], [Math.cos(a) * 0.15, 0, Math.sin(a) * 0.15], H, [Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3], 4); stalk(pts, 0.6, [110, 100, 70], [100, 120, 70]);
          for (let k = 1; k < 4; k++) for (const sg of [0, 2.6]) leaf(pts[k], dirOf(a + k * 2.2 + sg, 0.2), 10 - k * 1.5, 4.2, { shape: 'ovate', c0: [60, 92, 52], c1: [90, 118, 76], droop: 0.4 });
          for (let f = 0; f < nn(13); f++) { const fa = r() * TAU, base = pts[4 - (f % 3 === 2 ? 1 : 0)], p = ad(ad(base, dirOf(fa, -0.1 + r() * 0.5), 1.2 + r() * 2), [0, -1, 0], 0.6); stem(base, p, 0.1, [120, 90, 80]); bloom(p, nrm([Math.cos(fa) * 0.8, -0.6, Math.sin(fa) * 0.8]), 5, 1.6, 0.9, { shape: 'point', cup: -0.1, c0: [80, 110, 210], c1: [120, 160, 240], cc: [34, 26, 40], cr: 0.35, ch: 1.6 }); } }
      } else if (kind === 'alyssum') { // a low silvery mat foaming with honey-scented white flower domes
        for (let i = 0; i < nn(110); i++) { const a = r() * TAU, rr = r() * 16; leaf([Math.cos(a) * rr * 0.5, 1 + r() * 5, Math.sin(a) * rr * 0.5], dirOf(a, 0.1 + r() * 0.5), 3 + r() * 2, 0.7, { shape: 'lance', c0: [86, 112, 72], c1: [110, 130, 92], fold: 0, segs: 2 }); }
        for (let i = 0; i < nn(44); i++) { const a = r() * TAU, rr = Math.sqrt(r()) * 17, c = [Math.cos(a) * rr, 7 + r() * 5 - rr * 0.22, Math.sin(a) * rr], tint = r() < 0.15 ? [236, 214, 228] : [244, 244, 238];
          for (let k = 0; k < 16; k++) { const b = r() * TAU, q = r() * 2.4; star(ad(c, [Math.cos(b) * q, 1 - q * 0.35, Math.sin(b) * q], 1), 0.6, 4, [Math.cos(b) * q * 0.4, 1, Math.sin(b) * q * 0.4], sh(tint, 0.06)); } }
      } else if (kind === 'dill') { // dill and bronze fennel: hollow blue-green stems, thread-fine foliage, flat yellow umbels
        for (let s = 0; s < 4; s++) { const a = s * 1.6 + r(), H = 65 + r() * 25, pts = curve([Math.cos(a) * 2, 0, Math.sin(a) * 2], [0, 0, 0], H, [Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12], 5), bronze = s === 3; stalk(pts, 0.55, [100, 128, 96], [120, 140, 100]);
          for (let k = 1; k < 5; k++) for (let j = 0; j < nn(26); j++) { const ya = r() * TAU; leaf(ad(pts[k], [0, 1, 0], r() * 6), dirOf(ya, -0.2 + r() * 0.9), 7 + r() * 6 - k, 0.32, { shape: 'blade', c0: bronze ? [96, 74, 54] : [76, 116, 70], c1: bronze ? [120, 90, 60] : [104, 140, 90], fold: 0, segs: 3, droop: 0.4 }); }
          const top = pts[5]; for (let u = 0; u < (s < 2 ? 2 : 1); u++) { const ctr = u ? ad(pts[4], dirOf(a + 1.5, 0.6), 10) : top; if (u) stem(pts[4], ctr, 0.25, [110, 134, 96]);
            for (let k = 0; k < nn(14); k++) { const ya = k / 14 * TAU, tip = ad(ctr, dirOf(ya, 0.55), 5 + r()); stem(ctr, tip, 0.08, [140, 150, 80]); for (let m = 0; m < 4; m++) star(ad(tip, [r() - 0.5, 0.3, r() - 0.5], 0.8), 0.35, 5, [0, 1, 0], [218, 196, 44]); } } }
      } else if (kind === 'chivesc') { // garlic chives: flat strap leaves and white starry umbels on firm scapes
        for (let i = 0; i < nn(64); i++) { const a = r() * TAU, rr = r() * 4; leaf([Math.cos(a) * rr, 0, Math.sin(a) * rr], dirOf(a, 1.2 + r() * 0.3), 24 + r() * 10, 0.85, { shape: 'blade', c0: [52, 96, 44], c1: [86, 136, 60], fold: 0.3, droop: 0.25 + r() * 0.3, segs: 5 }); }
        for (let i = 0; i < nn(6); i++) { const a = r() * TAU, top = [Math.cos(a) * 3, 34 + r() * 8, Math.sin(a) * 3]; stem([Math.cos(a), 0, Math.sin(a)], top, 0.2, [90, 130, 70]);
          for (let k = 0; k < nn(18); k++) { const ya = r() * TAU, el = 0.2 + r() * 1.2, tip = ad(top, dirOf(ya, el), 1.8 + r() * 0.4); stem(top, tip, 0.05, [120, 150, 90]); star(tip, 0.55, 6, dirOf(ya, el), [240, 240, 232], 0.5); } }
      } else if (kind === 'phacelia') { // ferny hairy leaves and curled fiddlenecks of lavender-blue bells
        for (let s = 0; s < 4; s++) { const a = s * 1.6 + r(), H = 40 + r() * 15, pts = curve([0, 0, 0], [Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2], H, [Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2], 4); stalk(pts, 0.45, [100, 110, 70], [110, 120, 80]);
          for (let k = 0; k < 4; k++) for (const sg of [0, 3]) pinnate(pts[k], dirOf(a + k * 2.3 + sg, 0.1 + r() * 0.3), 11 - k * 1.5, 6, 1.5, { c0: [66, 104, 54], c1: [92, 126, 70], k: 0.28, shape: 'ovate' });
          for (let c = 0; c < 3; c++) { const ca = a + c * 2.1, base = pts[4]; let prevP = base; for (let k = 0; k < nn(14); k++) { const t = k / 14, ang = Math.pow(t, 2.2) * 3.2, p = ad(ad(base, dirOf(ca, 0), 6 * t - (t > 0.6 ? Math.pow((t - 0.6) / 0.4, 2) * 1.6 : 0)), [0, 1, 0], 5 * Math.sin(Math.min(ang, Math.PI * 0.75)) * (1 - t * 0.3) + 0.5); stem(prevP, p, 0.12, [110, 110, 90]); prevP = p; for (const sg of [1.6, -1.6]) star(ad(p, dirOf(ca + sg, 0), 0.6), 0.75 - t * 0.3, 5, dirOf(ca + sg, 0.3), sh([136, 126, 212], 0.12)); } } }
      } else if (kind === 'sunflower') { // two tall stalks with big heart leaves and heavy faces turned to the light
        for (let s = 0; s < 2; s++) { const x0 = s ? 8 : -6, H = 140 + r() * 40 - s * 25, pts = curve([x0, 0, s * 4], [0, 0, 0], H, [0.02, 0, 0.05], 6); stalk(pts, 1.5, [90, 118, 50], [110, 130, 60]);
          for (let k = 1; k <= 8; k++) { const t = k / 9, p = ad(ad([x0, 0, s * 4], [0.02, 0, 0.05], t * t * H), [0, 1, 0], H * t), ya = k * 2.4 + s, Ls = 22 * (1 - t * 0.45); const pt = ad(p, dirOf(ya, 0.3), 5); stem(p, pt, 0.35, [96, 120, 56]); leaf(pt, dirOf(ya, 0.15), Ls, Ls * 0.8, { shape: 'heart', c0: [54, 96, 38], c1: [76, 118, 46], fold: 0.25, droop: 0.5, segs: 5 }); }
          const top = pts[6], face = nrm([0.1, -0.3, 1]), [u, v] = basis(face), dr = 7 - s, rings = [[dr, [96, 70, 30]], [dr * 0.7, [70, 46, 22]], [dr * 0.4, [46, 30, 16]]];
          for (const [rr, cc] of rings) { const n = 18, ctr = ad(top, face, 2.2 + (dr - rr) * 0.2); for (let k = 0; k < n; k++) { const a1 = k * TAU / n, a2 = (k + 1) * TAU / n; tri(ctr, ad(ad(ctr, u, Math.cos(a1) * rr), v, Math.sin(a1) * rr), ad(ad(ctr, u, Math.cos(a2) * rr), v, Math.sin(a2) * rr), sh(cc, 0.1), cc, cc); } }
          for (let k = 0; k < nn(16); k++) { const a = k / 16 * TAU, d = nrm(ad(ad(u.map(x => x * Math.cos(a)), v, Math.sin(a)), face, -0.5)); leaf(ad(top, face, 1.2), d, 3.5, 1.6, { shape: 'point', c0: [70, 100, 44], segs: 2 }); }
          bloom(ad(top, face, 2.1), face, nn(24), 7.5, 2.4, { cup: 0.12, c0: [236, 168, 24], c1: [250, 206, 52], fold: -0.2, segs: 3, droop: 0.12 }); }
      } else if (kind === 'lemongrassc') { // tall arching blue-green blades from cream, pink-flushed bases
        for (let i = 0; i < nn(56); i++) { const a = r() * TAU, rr = r() * 4; leaf([Math.cos(a) * rr, 0, Math.sin(a) * rr], dirOf(a, 1.2 + r() * 0.3), 70 + r() * 35, 1.4, { shape: 'blade', c0: [150, 158, 112], c1: [96, 136, 88], cm: [140, 170, 120], fold: 0.25, droop: 0.55 + r() * 0.4, segs: 7 }); }
      } else if (kind === 'tansy') { // dark ferny leaves under flat clusters of golden buttons
        for (let s = 0; s < 5; s++) { const a = s * 1.3 + r(), H = 55 + r() * 20, pts = curve([Math.cos(a) * 2, 0, Math.sin(a) * 2], [0, 0, 0], H, [Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1], 4); stalk(pts, 0.45, [80, 96, 50], [96, 104, 60]);
          for (let k = 0; k < 4; k++) for (const sg of [0, 3]) pinnate(pts[k], dirOf(a + k * 2.4 + sg, 0.1 + r() * 0.3), 12 - k * 1.8, 7, 1.3, { c0: [38, 76, 34], c1: [56, 96, 44], k: 0.3 });
          const top = pts[4]; for (let k = 0; k < nn(20); k++) { const b = r() * TAU, q = Math.sqrt(r()) * 5, p = ad(top, [Math.cos(b) * q, 1.5 - q * 0.15, Math.sin(b) * q], 1); stem(top, p, 0.08, [96, 104, 60]); bloom(p, [0, 1, 0], 0, 1, 1, { cc: sh([226, 178, 28], 0.1), cr: 0.9, ch: 0.9 }); bloom(ad(p, [0, -1, 0], 0.3), [0, -1, 0], 0, 1, 1, { cc: [150, 130, 30], cr: 0.9, ch: 0.3 }); } }
      } else if (kind === 'buckwheat') { // red-flushed stems, arrow-shaped leaves, frothy white-pink racemes
        for (let s = 0; s < 9; s++) { const a = s * 0.7 + r(), H = 40 + r() * 15, pts = curve([Math.cos(a) * 3, 0, Math.sin(a) * 3], [0, 0, 0], H, [Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2], 4); stalk(pts, 0.26, [150, 74, 62], [104, 128, 70]);
          for (let k = 1; k < 4; k++) leaf(pts[k], dirOf(a + k * 2.5, 0.25), 9 - k, 6.5, { shape: 'heart', c0: [62, 112, 46], c1: [86, 136, 56], droop: 0.35, segs: 4 });
          for (let c = 0; c < 3; c++) { const p0 = ad(pts[4], dirOf(a + c * 2.1, 0.8), 2.5); stem(pts[4], p0, 0.1, [150, 80, 70]); for (let k = 0; k < nn(18); k++) star(ad(p0, [r() - 0.5, r() * 1.4, r() - 0.5], 2), 0.55, 5, [0, 1, 0], r() < 0.3 ? [238, 204, 210] : [246, 240, 236]); } }
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
      return g;
    });
  }
  const COMP_TALL = { sunflower: 1, lemongrassc: 1, dill: 1, borage: 1, tansy: 1, phacelia: 1, buckwheat: 1 };
  function compPlant(G, w, d, LY, sx, sz, cwid, cdep, parent) { // companions you own, planted around the patio and beside each plant
    const own = GARDEN.owned(G, 'companion'); if (!own.length) return;
    const ids = own.map(x => x.id.replace('comp_', '')), tall = ids.filter(i => COMP_TALL[i]), low = ids.filter(i => !COMP_TALL[i]);
    const pts = {}, put = (id, x, y, z, k, yaw) => (pts[id] = pts[id] || []).push([x, y, z, k, yaw]);
    const cort = gtx('m_corten', () => new T.MeshStandardMaterial({ map: cortenTex(), roughness: 0.85, metalness: 0.15 })), soilM = gtx('m_soil', () => new T.MeshStandardMaterial({ map: soilTex(), roughness: 1 }));
    const trough = (cx, cz, lx, lz, h) => { const t = 1.6; box(lx, h, t, cort, cx, h / 2, cz + lz / 2, parent); box(lx, h, t, cort, cx, h / 2, cz - lz / 2, parent); box(t, h, lz, cort, cx + lx / 2, h / 2, cz, parent); box(t, h, lz, cort, cx - lx / 2, h / 2, cz, parent); const so = new T.Mesh(new T.BoxGeometry(lx - 2 * t, h - 2, lz - 2 * t), soilM); so.position.set(cx, (h - 2) / 2, cz); so.receiveShadow = true; parent.add(so); };
    const run = (list, x0, x1, z0, z1, h, step, k0) => { // a planted row in drifts of two or three of a kind
      const n = Math.max(1, Math.floor(Math.hypot(x1 - x0, z1 - z0) / step)); let j = 0, left = 0, id = null;
      for (let i = 0; i < n; i++) { if (!left) { id = list[j++ % list.length]; left = 2 + (hash(j, 41) < 0.4 ? 1 : 0); } left--; const t = n > 1 ? i / (n - 1) : 0.5; put(id, x0 + (x1 - x0) * t + (hash(i, 42) - 0.5) * 5, h - 1, z0 + (z1 - z0) * t + (hash(i, 43) - 0.5) * 5, k0 * (0.85 + hash(i, 44) * 0.3), id === 'sunflower' ? (hash(i, 45) - 0.5) * 0.8 : hash(i, 45) * TAU); }
    };
    if (LY.id !== 'plot') { // slim corten planters edging the patio: low flowers along the front and side, tall ones screening the back
      const tx1 = w / 2 + 50, tz0 = -d / 2 - 50, tz1 = d / 2 + 50, tw = 26, th = 16, fx0 = -w / 2 - 40, fx1 = tx1 - 4, fz = tz1 - tw / 2 - 3, bz = tz0 + tw / 2 + 3, rx = tx1 - tw / 2 - 3;
      trough((fx0 + fx1) / 2, fz, fx1 - fx0, tw, th); run(low.length ? low : ids, fx0 + 14, fx1 - 14, fz, fz, th, 24, low.length ? 0.9 : 0.55);
      trough((fx0 + fx1) / 2, bz, fx1 - fx0, tw, th + 6); run(tall.length ? tall : ids, fx0 + 18, fx1 - 18, bz, bz, th + 6, 34, 1);
      const rz0 = bz + tw / 2 + 4, rz1 = fz - tw / 2 - 4; trough(rx, (rz0 + rz1) / 2, tw, rz1 - rz0, th); run(low.length ? low : ids, rx, rx, rz0 + 14, rz1 - 14, th, 26, low.length ? 0.9 : 0.55);
    }
    for (const p of G.plants) { // beside each plant: the companions that help it most
      const best = GARDEN.compFor(G, p).filter(c => c.rel === 'help' && !/sunflower|lemongrass/.test(c.id)).slice(0, LY.id === 'pots' ? 1 : 2); if (!best.length) continue;
      const x = sx(p.slot), z = sz(p.slot), id0 = best[0].id.replace('comp_', '');
      if (LY.id === 'pots') { const px = x + cwid * 0.38, pz = z + cdep * 0.3; trough(px, pz, 24, 24, 18); put(id0, px, 17, pz, COMP_TALL[id0] ? 0.55 : 0.7, hash(p.id, 46) * TAU); }
      else best.forEach((c, j) => { const id = c.id.replace('comp_', ''); put(id, x + (j ? -1 : 1) * cwid * 0.34, (LY.bedH || 0) - 1, z + cdep * 0.3, COMP_TALL[id] ? 0.6 : 0.8, hash(p.id + j, 47) * TAU); });
    }
    const M4 = new T.Matrix4(), q = new T.Quaternion(), s = new T.Vector3();
    for (const id in pts) {
      const geo = id === 'lavenderc' ? clumpGeo('lav') : compGeo(id), list = pts[id], im = new T.InstancedMesh(geo, clumpMat(), list.length);
      list.forEach(([x, y, z, k, yaw], i) => { q.setFromAxisAngle(UP, yaw); s.setScalar(k * (id === 'lavenderc' ? 0.55 : 1)); M4.compose(V(x, y, z), q, s); im.setMatrixAt(i, M4); });
      im.castShadow = true; im.receiveShadow = true; im.userData.shared = true; im.userData.comp = id; parent.add(im);
    }
  }
  function oliveLeafTex() { // a twig of narrow silver-green leaves on a transparent card
    return gtx('olive', () => { const t = canvasTex(256, (g, N) => {
      g.clearRect(0, 0, N, N);
      for (let s = 0; s < 5; s++) {
        const a = -Math.PI / 2 + (s - 2) * 0.45, x0 = N / 2, y0 = N * 0.95, L = N * (0.55 + hash(s, 3) * 0.3);
        g.strokeStyle = '#5b5040'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + Math.cos(a) * L, y0 + Math.sin(a) * L); g.stroke();
        for (let k = 0; k < 9; k++) {
          const t = 0.2 + k / 9 * 0.8, x = x0 + Math.cos(a) * L * t, y = y0 + Math.sin(a) * L * t, side = k % 2 ? 1 : -1, la = a + side * (0.6 + hash(s * 9 + k, 4) * 0.4), ll = N * 0.13;
          const top = hash(s * 9 + k, 7) < 0.7; g.fillStyle = top ? `rgb(${56 + hash(k, s) * 16 | 0},${70 + hash(k, s) * 14 | 0},${48})` : '#77806b';
          g.save(); g.translate(x + Math.cos(la) * ll * 0.5, y + Math.sin(la) * ll * 0.5); g.rotate(la); g.beginPath(); g.ellipse(0, 0, ll * 0.5, ll * 0.09, 0, 0, TAU); g.fill(); g.restore();
        }
      }
    }); t.wrapS = t.wrapT = T.ClampToEdgeWrapping; return t; });
  }
  function oliveTree(parent, x, z, k, seed) { // multi-stem olive: gnarled grey trunks and an airy silver canopy of leaf cards
    const g = new T.Group(); g.position.set(x, 0, z); g.scale.setScalar(k); parent.add(g);
    const bark = gtx('m_obark', () => new T.MeshStandardMaterial({ color: col3([112, 106, 96]), roughness: 1 }));
    const tips = [];
    for (let s = 0; s < 3; s++) {
      const a = seed + s * 2.1, lean = 0.3 + hash(s, seed * 7 | 0) * 0.25, H = 190 + hash(s, 5) * 60, pts = [];
      for (let i = 0; i <= 5; i++) { const t = i / 5; pts.push(V(Math.cos(a) * lean * H * t * 0.6 + Math.sin(t * 5 + s) * 6, H * t, Math.sin(a) * lean * H * t * 0.6 + Math.cos(t * 4 + s) * 6)); }
      const tube = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 16, 5.2 - s * 0.7, 7), bark); tube.castShadow = tube.receiveShadow = true; g.add(tube);
      tips.push(pts[5], pts[3]);
    }
    const n = LOWMEM ? 160 : 380, mat = gtx('m_oleaf', () => new T.MeshStandardMaterial({ map: oliveLeafTex(), alphaTest: 0.45, side: T.DoubleSide, roughness: 0.85 }));
    const im = new T.InstancedMesh(gtx('g_card', () => new T.PlaneGeometry(38, 38)), mat, n), M4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), c = new T.Color();
    for (let i = 0; i < n; i++) {
      const tp = tips[i % tips.length], r1 = hash(i, 11), r2 = hash(i, 12), r3 = hash(i, 13), big = i % tips.length % 2 === 0;
      const rad = (big ? 70 : 45) * Math.cbrt(r1), th = r2 * TAU, ph = Math.acos(2 * r3 - 1);
      const p = V(tp.x + Math.sin(ph) * Math.cos(th) * rad, tp.y + Math.cos(ph) * rad * 0.55 + (big ? 10 : 0), tp.z + Math.sin(ph) * Math.sin(th) * rad);
      e.set(-0.6 + hash(i, 14) * 1.2, hash(i, 15) * TAU, hash(i, 16) * 0.8); q.setFromEuler(e); M4.compose(p, q, V(1, 1, 1).multiplyScalar(0.8 + hash(i, 17) * 0.5)); im.setMatrixAt(i, M4);
      c.setRGB(0.75 + hash(i, 18) * 0.2, 0.8 + hash(i, 19) * 0.2, 0.75 + hash(i, 20) * 0.2); im.setColorAt(i, c);
    }
    im.castShadow = true; im.receiveShadow = true; g.add(im); im.userData.shared = true;
  }
  function pool(parent, x, z, lx, lz, blade, h) { // basalt-edged pool or flush rill with a stainless water blade
    const g = new T.Group(); g.position.set(x, 0, z); parent.add(g); h = h || 30;
    const st = gtx('m_basalt', () => new T.MeshStandardMaterial({ color: col3([58, 58, 60]), roughness: 0.55, map: renderTex() })), t = Math.min(12, lz * 0.22);
    const wall = (W, D, px, pz) => box(W, h, D, st, px, h / 2, pz, g);
    wall(lx, t, 0, lz / 2 - t / 2); wall(lx, t, 0, -lz / 2 + t / 2); wall(t, lz - 2 * t, lx / 2 - t / 2, 0); wall(t, lz - 2 * t, -lx / 2 + t / 2, 0);
    const cap = gtx('m_cope', () => new T.MeshStandardMaterial({ color: col3([196, 192, 184]), roughness: 0.6, map: slabTex() })), c = t + 4;
    for (const [W, D, px, pz] of [[lx + 4, c, 0, lz / 2 - t / 2], [lx + 4, c, 0, -lz / 2 + t / 2], [c, lz - 2 * t - 2, lx / 2 - t / 2, 0], [c, lz - 2 * t - 2, -lx / 2 + t / 2, 0]]) box(W, 3, D, cap, px, h + 1.5, pz, g);
    const water = new T.Mesh(new T.PlaneGeometry(lx - 2 * t, lz - 2 * t), gtx('m_water', () => new T.MeshPhysicalMaterial({ color: col3([10, 18, 20]), roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 0.45 })));
    water.rotation.x = -Math.PI / 2; water.position.y = h - 3; water.receiveShadow = true; g.add(water);
    if (blade) {
      const ss = gtx('m_steel', () => new T.MeshStandardMaterial({ color: col3([200, 202, 204]), metalness: 0.9, roughness: 0.25 }));
      const bz = -lz / 2 + 4; box(Math.min(60, lx * 0.5), 70, 14, st, 0, h + 35, bz - 4, g); box(Math.min(44, lx * 0.38), 2, 12, ss, 0, h + 52, bz + 8, g);
      const sheet = new T.Mesh(new T.PlaneGeometry(Math.min(42, lx * 0.36), 22, 1, 6), gtx('m_sheet', () => new T.MeshStandardMaterial({ color: col3([210, 228, 236]), transparent: true, opacity: 0.42, roughness: 0.05, metalness: 0.1, side: T.DoubleSide, depthWrite: false })));
      const P = sheet.geometry.attributes.position; for (let i = 0; i < P.count; i++) { const t = (11 - P.getY(i)) / 22; P.setZ(i, t * t * 9); } sheet.geometry.computeVertexNormals();
      sheet.position.set(0, h + 40, bz + 14); sheet.castShadow = false; g.add(sheet);
    }
  }
  function lounge(parent, x, z, ry) { // low teak sofa with stone-coloured cushions and a concrete coffee table
    const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = ry; parent.add(g);
    const teak = gtx('m_teak', () => new T.MeshStandardMaterial({ map: plankTex(), color: col3([176, 128, 92]), roughness: 0.6 })), cush = gtx('m_cush', () => new T.MeshStandardMaterial({ color: col3([214, 208, 196]), roughness: 0.95 })), dk = gtx('m_cush2', () => new T.MeshStandardMaterial({ color: col3([70, 74, 78]), roughness: 0.95 }));
    gmesh(roundBox(210, 26, 88, 3, 0, 0), teak, 0, 22, 0, g); for (const sx of [-1, 1]) gmesh(roundBox(10, 50, 88, 3, 0, 0), teak, sx * 100, 30, 0, g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(6, 10, 6, teak, sx * 98, 5, sz * 38, g);
    for (const sx of [-1, 0, 1]) { gmesh(roundBox(62, 16, 72, 6, 0, 0), cush, sx * 64, 43, 6, g); gmesh(roundBox(60, 44, 16, 7, 0, 0), cush, sx * 64, 62, -34, g); }
    gmesh(roundBox(38, 30, 12, 6, 0, 0), dk, -60, 62, -22, g).rotation.z = 0.15; gmesh(roundBox(38, 30, 12, 6, 0, 0), cush, 64, 62, -22, g).rotation.z = -0.12;
    const conc = gtx('m_conc', () => new T.MeshStandardMaterial({ color: col3([190, 186, 178]), roughness: 0.7, map: slabTex() }));
    gmesh(roundBox(90, 32, 60, 2, 0, 0), conc, 0, 16, 95, g);
    cyl(7, 5, 22, gtx('m_vase', () => new T.MeshStandardMaterial({ color: col3([30, 30, 32]), roughness: 0.4 })), 22, 43, 92, g, 18);
  }
  function bollard(parent, x, z) {
    const bm = gtx('m_boll', () => new T.MeshStandardMaterial({ color: col3([34, 35, 37]), metalness: 0.5, roughness: 0.45 })), lm = gtx('m_bollL', () => new T.MeshStandardMaterial({ color: col3([255, 226, 180]), emissive: col3([255, 196, 130]), emissiveIntensity: 1.6 }));
    box(10, 55, 10, bm, x, 27.5, z, parent); box(10.4, 6, 10.4, lm, x, 48, z, parent).castShadow = false; box(12, 2, 12, bm, x, 55, z, parent);
  }
  function cubePlanter(parent, x, z, s) { // charcoal fibreclay cube with a clipped box ball
    box(s, s, s, gtx('m_fibre', () => new T.MeshStandardMaterial({ color: col3([52, 54, 56]), roughness: 0.7, map: renderTex() })), x, s / 2, z, parent);
    gmesh(blob(s * 0.5, s * 0.46, s * 0.5, 0.05, x * 0.1), boxMat(), x, s + s * 0.38, z, parent);
  }
  function gardenStatic(G, w, d) {
    if (gstat) { gscene.remove(gstat); gstat.traverse(o => { if (o.isMesh && o.geometry && !(o.userData.shared)) o.geometry.dispose(); }); }
    const grp = gstat = new T.Group(); gscene.add(grp); gWash = [];
    const LY = GARDEN.layoutOf(G), zb = -d / 2 - 230;
    const lawn = new T.Mesh(new T.PlaneGeometry(3000, 3000), gtx('m_lawn', () => new T.MeshStandardMaterial({ map: lawnTex(), roughness: 0.95 }))); lawn.rotation.x = -Math.PI / 2; lawn.position.y = -1; lawn.receiveShadow = true; grp.add(lawn);
    const slabM = gtx('m_slab', () => new T.MeshStandardMaterial({ map: slabTex(), roughness: 0.55 })), steel = gtx('m_edge', () => new T.MeshStandardMaterial({ color: col3([40, 40, 42]), metalness: 0.6, roughness: 0.5 }));
    const cort = gtx('m_corten', () => new T.MeshStandardMaterial({ map: cortenTex(), roughness: 0.85, metalness: 0.15 })), soilM = gtx('m_soil', () => new T.MeshStandardMaterial({ map: soilTex(), roughness: 1 }));
    // terrace: porcelain slabs, extended to the left for the lounge
    const tx0 = -w / 2 - 240, tx1 = w / 2 + 50, tz0 = -d / 2 - 50, tz1 = d / 2 + 50;
    if (LY.id !== 'plot') { const geo = uvScale(new T.BoxGeometry(tx1 - tx0, 4, tz1 - tz0), (tx1 - tx0) / 240, (tz1 - tz0) / 240); gmesh(geo, slabM, (tx0 + tx1) / 2, -2, (tz0 + tz1) / 2, grp, false); }
    else { const geo = uvScale(new T.BoxGeometry(260, 4, tz1 - tz0), 260 / 240, (tz1 - tz0) / 240); gmesh(geo, slabM, -w / 2 - 150, -2, 0, grp, false); }
    const cBed = (cx, cz, bw, bd, bh) => { // corten raised bed filled with dark mix
      const t = 2.5; box(bw, bh, t, cort, cx, bh / 2, cz + bd / 2, grp); box(bw, bh, t, cort, cx, bh / 2, cz - bd / 2, grp); box(t, bh, bd, cort, cx + bw / 2, bh / 2, cz, grp); box(t, bh, bd, cort, cx - bw / 2, bh / 2, cz, grp);
      const so = new T.Mesh(uvScale(new T.BoxGeometry(bw - 2 * t, bh - 2, bd - 2 * t), 2, 1), soilM); so.position.set(cx, (bh - 2) / 2, cz); so.receiveShadow = true; grp.add(so);
    };
    if (LY.id === 'bed') cBed(0, 0, w * 0.98, d * 0.96, LY.bedH);
    if (LY.id === 'estate') { // front bed, a gravel court with a square water basin, two long beds behind
      for (const [zc, dd] of [[d * 0.36, d * 0.2], [-d * 0.12, d * 0.17], [-d * 0.36, d * 0.17]]) cBed(0, zc, w * 0.98, dd, LY.bedH);
      const gr = new T.Mesh(new T.BoxGeometry(w * 0.98, 1.2, d * 0.16), gtx('m_gravel', () => new T.MeshStandardMaterial({ map: gravelTex(), roughness: 1 }))); gr.position.set(0, 0, d * 0.12); gr.receiveShadow = true; grp.add(gr);
      pool(grp, -w * 0.32, d * 0.12, 70, 64, true);
    }
    if (LY.id === 'plot') { // two dug rows edged in steel, with a fine gravel path between
      for (const zr of [d * 0.23, -d * 0.23]) {
        const g = new T.BoxGeometry(w * 0.98, LY.bedH, d * 0.4, 24, 1, 6), pos = g.attributes.position; for (let k = 0; k < pos.count; k++) if (pos.getY(k) > 0) pos.setY(k, pos.getY(k) - Math.pow(Math.abs(pos.getZ(k)) / (d * 0.2), 2) * LY.bedH * 0.6 + Math.sin(pos.getX(k) * 0.08) * 0.6); g.computeVertexNormals(); const m = new T.Mesh(g, soilM); m.position.set(0, LY.bedH / 2 - 1, zr); m.receiveShadow = true; grp.add(m);
        for (const ez of [zr + d * 0.2, zr - d * 0.2]) box(w * 0.99, 8, 0.8, steel, 0, 2, ez, grp);
        for (const ex of [w * 0.495, -w * 0.495]) box(0.8, 8, d * 0.4, steel, ex, 2, zr, grp);
      }
      const path = new T.Mesh(new T.BoxGeometry(w * 0.98, 1.5, d * 0.06), gtx('m_gravel', () => new T.MeshStandardMaterial({ map: gravelTex(), roughness: 1 }))); path.receiveShadow = true; grp.add(path);
    }
    // feature wall: charcoal render, stone coping, three hardwood slat screens with wall-washers below
    const L = 1300, wh = 210, renderM = gtx('m_render', () => new T.MeshStandardMaterial({ map: renderTex(), roughness: 0.92 }));
    gmesh(uvScale(new T.BoxGeometry(L, wh, 22), L / 200, wh / 200), renderM, 0, wh / 2, zb - 11, grp);
    gmesh(uvScale(new T.BoxGeometry(L + 6, 5, 30), L / 240, 0.2), gtx('m_cope', () => new T.MeshStandardMaterial({ color: col3([196, 192, 184]), roughness: 0.6, map: slabTex() })), 0, wh + 2.5, zb - 11, grp);
    const slatM = gtx('m_slat', () => new T.MeshStandardMaterial({ map: plankTex(), color: col3([168, 118, 80]), roughness: 0.55 }));
    for (const px of [-w / 2 - 130, 0, w / 2 + 170]) {
      const pw = 230; for (let i = 0; i < 15; i++) { const s = new T.Mesh(uvScale(new T.BoxGeometry(pw, 6.5, 3), 0.15, 2), slatM); s.rotation.z = Math.PI / 2; s.rotation.z = 0; s.position.set(px, 34 + i * 10, zb + 2); s.castShadow = s.receiveShadow = true; grp.add(s); }
      gWash.push([px - 60, zb], [px + 60, zb]);
    }
    // layered border in front of the wall: bark mulch, steel edge, box ribbon, lavender, tall grasses and two olives
    const bz0 = zb + 2, bz1 = zb + 120, bx0 = -L / 2 + 20, bx1 = L / 2 - 20;
    { const m = new T.Mesh(new T.BoxGeometry(bx1 - bx0, 4, bz1 - bz0), gtx('m_mulch', () => new T.MeshStandardMaterial({ map: barkMulchTex(), roughness: 1 }))); m.position.set((bx0 + bx1) / 2, 0.5, (bz0 + bz1) / 2); m.receiveShadow = true; grp.add(m); box(bx1 - bx0, 6, 0.8, steel, (bx0 + bx1) / 2, 2, bz1, grp); }
    gmesh(roundBox(bx1 - bx0 - 20, 36, 30, 9, 2.2, 1), boxMat(), (bx0 + bx1) / 2, 18, bz1 - 22, grp);
    const olives = [[-w / 2 - 150, zb + 62], [w / 2 + 230, zb + 62]], nearTree = x => olives.some(o => Math.abs(o[0] - x) < 70);
    const lav = [], grs = [];
    for (let x = bx0 + 30; x < bx1 - 20; x += 46) if (!nearTree(x)) lav.push([x + (hash(x | 0, 1) - 0.5) * 10, bz1 - 58 + (hash(x | 0, 2) - 0.5) * 8, 0.9 + hash(x | 0, 3) * 0.3]);
    for (let x = bx0 + 40; x < bx1 - 30; x += 62) if (!nearTree(x)) grs.push([x + (hash(x | 0, 4) - 0.5) * 16, zb + 26, 0.9 + hash(x | 0, 5) * 0.35]);
    clumps(grp, 'lav', lav); clumps(grp, 'grass', grs);
    olives.forEach(([x, z], i) => oliveTree(grp, x, z, 1 + i * 0.12, 0.7 + i * 1.9));
    // Italian cypress columns behind the wall and a tall clipped yew hedge down the left side
    for (let i = 0, x = -L / 2 + 40; x < L / 2; x += 120 + hash(i, 9) * 30, i++) { const H = 430 + hash(i, 8) * 110; gmesh(blob(36 + hash(i, 7) * 8, H / 2, 36 + hash(i, 7) * 8, 0.06, i * 1.3, 0.75), cypMat(), x, H / 2 - 10, zb - 70 - hash(i, 6) * 30, grp); }
    gmesh(roundBox(70, 190, 900, 14, 3, 2), yewMat(), -w / 2 - 300, 95, zb + 450, grp);
    gmesh(roundBox(70, 190, 560, 14, 3, 3), yewMat(), L / 2 + 10, 95, zb + 280, grp);
    // lounge, reflecting pool, planters and low lights
    lounge(grp, -w / 2 - 205, -10, Math.PI / 2);
    if (LY.id !== 'estate') pool(grp, (tx0 + w / 2 + 160) / 2, -d / 2 - 82, w / 2 + 160 - tx0, 36, false, 7); // a flush black rill along the border
    cubePlanter(grp, tx0 + 32, tz0 + 32, 46);
    for (const [bx, bzz] of [[tx0 - 18, tz1 + 18], [tx1 + 18, tz0 + 14]]) bollard(grp, bx, bzz);
    return grp;
  }
  function glightMesh(G, w, d, LY, sz, nrow, ncol, parent) { // the garden light in use: bulb strings, floods on posts or LED bars on poles
    const GL = GARDEN.glightOf(G); if (!GL) return;
    const id = GL.x.id, lit = GARDEN.glAt(G, G.hour).ppfd > 0, dark = !(G.wx && G.wx.el > 0);
    const steel = gtx('m_glpole', () => new T.MeshStandardMaterial({ color: col3([34, 35, 37]), metalness: 0.6, roughness: 0.45 }));
    const glow = (c, on) => gtx('m_glow' + c + on, () => new T.MeshStandardMaterial({ color: col3(on ? c : [60, 60, 58]), emissive: col3(c), emissiveIntensity: on ? 4 : 0, roughness: 0.3 }));
    let top = 120; for (const p of G.plants) top = Math.max(top, SIM.potH(p) + p.height + (LY.bedH || 0));
    const rowsZ = Array.from({ length: nrow }, (_, r) => sz(r * ncol));
    if (/nightbreak/.test(id)) { // a festoon line over each row between two slim posts, warm filament bulbs
      const H = top + 45, bulbM = glow([255, 186, 110], lit), capM = steel;
      for (const z of rowsZ) {
        const x0 = -w / 2 - 14, x1 = w / 2 + 14; for (const x of [x0, x1]) cyl(1.6, 2, H + 8, steel, x, (H + 8) / 2, z, parent, 8);
        const pts = []; for (let i = 0; i <= 20; i++) { const t = i / 20; pts.push(V(x0 + (x1 - x0) * t, H - Math.sin(Math.PI * t) * 18, z)); } cable(parent, pts, 0.35);
        for (let i = 1; i < 10; i++) { const t = i / 10, x = x0 + (x1 - x0) * t, y = H - Math.sin(Math.PI * t) * 18; cyl(0.7, 0.7, 2.2, capM, x, y - 1.6, z, parent, 8); const b = new T.Mesh(gtx('g_bulb', () => { const g = new T.LatheGeometry([[0, -4.2], [1.5, -3.6], [2.1, -2], [1.6, 0], [0.8, 0.6], [0, 0.6]].map(([a, c]) => new T.Vector2(a, c)), 12); g.userData = { shared: true }; return g; }), bulbM); b.position.set(x, y - 2.6, z); b.userData.shared = true; parent.add(b); }
        if (lit && dark) { const pl = new T.PointLight(col3([255, 180, 110]), 1.1, 420, 1.4); pl.position.set(0, H - 25, z); parent.add(pl); }
      }
    } else if (/floodext/.test(id)) { // two floods on posts at the back corners, aimed across the beds
      for (const sx of [-1, 1]) {
        const x = sx * (w / 2 + 22), z = -d / 2 - 14, H = Math.max(200, top + 50); cyl(2.4, 2.8, H, steel, x, H / 2, z, parent, 10);
        const head = new T.Group(); head.position.set(x, H + 4, z); head.lookAt(V(0, 0, d * 0.15)); parent.add(head);
        box(22, 15, 6, steel, 0, 0, -1, head); for (let k = 0; k < 6; k++) box(21, 0.6, 3, steel, 0, -6 + k * 2.4, -5.5, head);
        const lens = new T.Mesh(new T.PlaneGeometry(19, 12), glow([235, 240, 255], lit)); lens.position.z = 2.05; head.add(lens);
        if (lit && dark) { const sp = new T.SpotLight(col3([235, 242, 255]), 4.5, 1400, 0.8, 0.6, 1); sp.position.set(x, H + 4, z); sp.target.position.set(0, 0, d * 0.15); parent.add(sp, sp.target); }
      }
    } else { // full-spectrum LED bars on a gantry above each row
      const H = top + 38, span = w + 30;
      for (const z of rowsZ) {
        for (const sx of [-1, 1]) cyl(2.6, 3, H + 10, steel, sx * span / 2, (H + 10) / 2, z, parent, 10);
        box(span + 6, 4, 4, steel, 0, H + 8, z, parent);
        for (const dz of [-14, 0, 14]) { box(span * 0.86, 2.2, 5.5, steel, 0, H, z + dz, parent); const strip = new T.Mesh(new T.PlaneGeometry(span * 0.84, 4.2), glow([255, 236, 226], lit)); strip.rotation.x = Math.PI / 2; strip.position.set(0, H - 1.15, z + dz); parent.add(strip); }
        if (lit && dark) { const sp = new T.SpotLight(col3([255, 238, 228]), 5, 700, 1.15, 0.65, 1); sp.position.set(0, H - 2, z); sp.target.position.set(0, 0, z); parent.add(sp, sp.target); }
      }
    }
  }
  /* garden gear you own, in the scene: fans, wire cages over the pots, an electric fence, an owl decoy, a sprinkler, bee hotel, bird bath, rain barrel and weather station */
  function wireTex(hex) { const k = 'wire' + hex; return gtxC[k] || (gtxC[k] = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d'); g.strokeStyle = hex ? 'rgba(200,204,206,1)' : 'rgba(150,156,160,1)'; g.lineWidth = hex ? 3 : 3.4;
    if (hex) { for (let y = 0; y < 128; y += 22) for (let x = 0; x < 128; x += 26) { const o = (y / 22) % 2 ? 13 : 0; g.beginPath(); for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI * 2 + Math.PI / 6; g.lineTo(x + o + Math.cos(a) * 12, y + Math.sin(a) * 12); } g.stroke(); } }
    else { for (let i = 0; i <= 128; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 128); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(128, i); g.stroke(); } }
    const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.encoding = T.sRGBEncoding; return t; })()); }
  function gardenGear(G, w, d, LY, sx, sz, cwid, cdep, parent) {
    const own = id => GARDEN.own(G, id) && !GARDEN.isOff(G, id);
    const steel = gtx('m_glpole', () => new T.MeshStandardMaterial({ color: col3([34, 35, 37]), metalness: 0.6, roughness: 0.45 }));
    const white = gtx('m_gwhite', () => new T.MeshStandardMaterial({ color: col3([226, 228, 224]), roughness: 0.5 }));
    const wood = gtx('m_gwood', () => new T.MeshStandardMaterial({ color: col3([126, 88, 56]), roughness: 0.8 }));
    // a fan head: wire guard front and back, a rim, three blades and a small motor behind; it faces the plants
    const fanHead = (x, z, H, yaw, r) => { const g = new T.Group(); g.position.set(x, H, z); g.rotation.y = yaw == null ? Math.atan2(-x, -z) : yaw; parent.add(g);
      const guard = gtx('m_fguard', () => new T.MeshStandardMaterial({ map: (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const q = cv.getContext('2d'); q.strokeStyle = '#e8eae6'; q.lineWidth = 2; for (let k = 1; k <= 6; k++) { q.beginPath(); q.arc(64, 64, k * 10.5, 0, 7); q.stroke(); } for (let k = 0; k < 24; k++) { const a = k / 24 * 7; q.beginPath(); q.moveTo(64 + Math.cos(a) * 8, 64 + Math.sin(a) * 8); q.lineTo(64 + Math.cos(a) * 63, 64 + Math.sin(a) * 63); q.stroke(); } const t = new T.CanvasTexture(cv); t.encoding = T.sRGBEncoding; return t; })(), transparent: true, alphaTest: 0.3, side: T.DoubleSide, metalness: 0.5, roughness: 0.4 }));
      for (const zz of [r * 0.22, -r * 0.18]) { const f = new T.Mesh(new T.CircleGeometry(r, 28), guard); f.position.z = zz; g.add(f); }
      const rim = new T.Mesh(new T.TorusGeometry(r, r * 0.04, 6, 32), white); g.add(rim); rim.position.z = r * 0.02;
      const bladeM = gtx('m_fblade', () => new T.MeshStandardMaterial({ color: col3([200, 214, 222]), transparent: true, opacity: 0.85, roughness: 0.3, side: T.DoubleSide }));
      for (let k = 0; k < 3; k++) { const bl = new T.Mesh(new T.CircleGeometry(r * 0.8, 10, k * 2.094, 0.75), bladeM); bl.position.z = r * 0.02; g.add(bl); }
      const hub = new T.Mesh(new T.SphereGeometry(r * 0.14, 12, 8), white); hub.position.z = r * 0.12; g.add(hub);
      const mot = new T.Mesh(new T.CylinderGeometry(r * 0.22, r * 0.26, r * 0.4, 16), white); mot.rotation.x = Math.PI / 2; mot.position.z = -r * 0.4; g.add(mot); return g; };
    const front = d / 2 + 30;
    if (own('air_pedestal')) { const x = -w / 2 - 10, z = front - 10; cyl(14, 16, 2, steel, x, 1, z, parent, 20); cyl(1.4, 1.4, 105, steel, x, 53, z, parent, 8); fanHead(x, z, 112, null, 20); }
    if (own('air_mistfan')) { const x = w / 2 + 12, z = front - 10; cyl(16, 18, 3, white, x, 1.5, z, parent, 20); cyl(2, 2, 95, white, x, 50, z, parent, 8); const mh = fanHead(x, z, 102, null, 22); const ring = new T.Mesh(new T.TorusGeometry(24, 0.8, 6, 30), steel); ring.position.z = 6; mh.add(ring); for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2, nz = new T.Mesh(new T.CylinderGeometry(0.8, 0.8, 2.5, 6), steel); nz.rotation.x = Math.PI / 2; nz.position.set(Math.cos(a) * 24, Math.sin(a) * 24, 7); mh.add(nz); } }
    if (own('air_clip_solar')) { for (const s of [-1, 1]) { const x = s * (w / 2 - 8), z = front - 25; cyl(0.8, 0.8, 70, steel, x, 35, z, parent, 6); fanHead(x, z, 70, null, 9); } const pnl = box(30, 1.2, 20, gtx('m_solar', () => new T.MeshStandardMaterial({ color: col3([20, 30, 60]), metalness: 0.4, roughness: 0.2 })), -w / 2 + 10, 74, front - 25, parent); pnl.rotation.x = -0.5; }
    if ((own('air_haf') || own('air_exhaust')) && GARDEN.structOf(G)) { const h = 200; if (own('air_haf')) for (const s of [-1, 1]) fanHead(s * w * 0.3, 0, h, s > 0 ? Math.PI / 2 : -Math.PI / 2, 18); if (own('air_exhaust')) { fanHead(0, -d / 2 - 22, 150, 0, 30); } }
    // wire cages over each pot: chicken wire (hexagonal) or hardware cloth (square)
    const cageId = own('wild_hardware') ? 'h' : own('wild_chicken_wire') ? 'c' : '';
    if (cageId) { const mat = gtx('m_cage' + cageId, () => new T.MeshStandardMaterial({ map: wireTex(cageId === 'c'), transparent: true, alphaTest: 0.35, side: T.DoubleSide, metalness: 0.7, roughness: 0.35, color: col3(cageId === 'c' ? [210, 214, 216] : [170, 174, 176]) }));
      for (const p of G.plants) { if (p.health <= 0) continue; const r = 18 * Math.cbrt(SIM.potL(p) / 19) + 4, top = SIM.potH(p) + Math.min(110, p.height + 14), y0 = p.ground ? (LY.bedH || 0) : SIM.potH(p) - 4, x = sx(p.slot), z = sz(p.slot);
        const c = new T.Mesh(new T.CylinderGeometry(r * 0.92, r, top - y0, 20, 1, true), mat); c.position.set(x, y0 + (top - y0) / 2, z); c.material.map.repeat.set(cageId === 'c' ? 14 : 18, Math.max(2, (top - y0) / (cageId === 'c' ? 9 : 7))); parent.add(c);
        const lid = new T.Mesh(new T.CircleGeometry(r * 0.92, 20), mat); lid.rotation.x = -Math.PI / 2; lid.position.set(x, top, z); parent.add(lid); }
    }
    if (own('wild_efence')) { const W2 = w / 2 + 40, D2 = d / 2 + 40, posts = [[-W2, D2 * 0.6], [-W2, -D2], [W2, -D2], [W2, D2 * 0.6]], tape = gtx('m_etape', () => new T.MeshStandardMaterial({ color: col3([230, 236, 240]), roughness: 0.6 }));
      for (const [x, z] of posts) { cyl(1, 1, 80, gtx('m_epost', () => new T.MeshStandardMaterial({ color: col3([240, 240, 236]), roughness: 0.5 })), x, 40, z, parent, 6); }
      for (let i = 0; i < 3; i++) { const [x0, z0] = posts[i], [x1, z1] = posts[i + 1], L = Math.hypot(x1 - x0, z1 - z0); for (const y of [18, 42, 66]) { const m = box(L, 0.6, 0.3, tape, (x0 + x1) / 2, y, (z0 + z1) / 2, parent); m.rotation.y = -Math.atan2(z1 - z0, x1 - x0); } }
      box(14, 10, 6, steel, -W2 + 8, 60, -D2, parent); const pv = box(16, 1, 12, gtx('m_solar', () => new T.MeshStandardMaterial({ color: col3([20, 30, 60]), metalness: 0.4, roughness: 0.2 })), -W2 + 8, 68, -D2 + 3, parent); pv.rotation.x = -0.5; }
    const back = -d / 2 - 40;
    if (own('wild_owl')) { cyl(1.5, 1.5, 120, wood, w / 2 + 20, 60, back + 10, parent, 8); const o = new T.Group(); o.position.set(w / 2 + 20, 128, back + 10); parent.add(o); const brown = gtx('m_owl', () => new T.MeshStandardMaterial({ color: col3([110, 84, 60]), roughness: 0.8 })); const bd = new T.Mesh(new T.SphereGeometry(8, 14, 10), brown); bd.scale.set(1, 1.4, 0.9); o.add(bd); const hd = new T.Mesh(new T.SphereGeometry(6.5, 14, 10), brown); hd.position.y = 13; o.add(hd); for (const s of [-1, 1]) { const e = new T.Mesh(new T.SphereGeometry(1.8, 8, 6), gtx('m_owleye', () => new T.MeshStandardMaterial({ color: col3([230, 170, 40]), roughness: 0.3 }))); e.position.set(s * 2.6, 14, 5.6); o.add(e); } }
    if (own('wild_sprinkler_pir')) { const x = w / 2 + 8, z = back + 30; cyl(1, 1, 30, steel, x, 15, z, parent, 6); box(5, 4, 5, gtx('m_pir', () => new T.MeshStandardMaterial({ color: col3([40, 120, 60]), roughness: 0.5 })), x, 33, z, parent); }
    if (own('wild_beehotel')) { const x = -w / 2 - 50, z = back + 15; cyl(1.6, 1.6, 100, wood, x, 50, z, parent, 8); const hb = box(26, 30, 14, wood, x, 112, z, parent); const tubes = gtx('m_tubes', () => new T.MeshStandardMaterial({ map: canvasTex(64, (g, N) => { g.fillStyle = '#7a5a3a'; g.fillRect(0, 0, N, N); for (let y = 4; y < N; y += 8) for (let x2 = 4; x2 < N; x2 += 8) { g.fillStyle = '#2a1c10'; g.beginPath(); g.arc(x2, y, 2.6, 0, 7); g.fill(); } }), roughness: 0.9 })); const f = new T.Mesh(new T.PlaneGeometry(24, 28), tubes); f.position.set(x, 112, z + 7.1); parent.add(f); }
    if (own('wild_birdbath')) { const x = -w / 2 - 80, z = 10; const stone = gtx('m_bstone', () => new T.MeshStandardMaterial({ color: col3([190, 184, 172]), roughness: 0.85 })); cyl(8, 12, 60, stone, x, 30, z, parent, 16); cyl(26, 18, 8, stone, x, 64, z, parent, 24); const wt = new T.Mesh(new T.CircleGeometry(23, 24), gtx('m_bwater', () => new T.MeshStandardMaterial({ color: col3([120, 150, 170]), metalness: 0.2, roughness: 0.05 }))); wt.rotation.x = -Math.PI / 2; wt.position.set(x, 68.2, z); parent.add(wt); }
    if (own('water_barrel200') || own('water_ibc1000')) { const x = w / 2 + 50, z = back + 20; if (own('water_ibc1000')) { box(100, 100, 120, gtx('m_ibc', () => new T.MeshStandardMaterial({ color: col3([226, 226, 220]), transparent: true, opacity: 0.85, roughness: 0.4 })), x + 30, 55, z, parent); for (let k = 0; k < 4; k++) box(102, 2, 2, steel, x + 30, 15 + k * 28, z + 61, parent); } else { cyl(28, 26, 90, gtx('m_barrel', () => new T.MeshStandardMaterial({ color: col3([38, 70, 52]), roughness: 0.6 })), x, 45, z, parent, 24); cyl(1.5, 1.5, 160, steel, x - 20, 110, z - 20, parent, 6); } }
    if (own('tool_station')) { const x = w / 2 + 95, z = back + 10; cyl(1.2, 1.2, 150, steel, x, 75, z, parent, 6); for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2; const cup = new T.Mesh(new T.SphereGeometry(3, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), white); cup.position.set(x + Math.cos(a) * 9, 160, z + Math.sin(a) * 9); cup.rotation.z = Math.PI / 2; parent.add(cup); cyl(0.4, 0.4, 9, steel, x + Math.cos(a) * 4.5, 160, z + Math.sin(a) * 4.5, parent, 4, 0, Math.PI / 2).rotation.y = -a; } box(12, 16, 8, white, x, 138, z, parent); }
  }
  function structMesh(W, w, d, parent) {
    const st = GARDEN.structOf(W); if (!st) return;
    const glass = new T.MeshStandardMaterial({ color: col3([220, 235, 240]), transparent: true, opacity: 0.12, roughness: 0.1, metalness: 0, depthWrite: false, side: T.DoubleSide });
    const al = new T.MeshStandardMaterial({ color: col3([200, 204, 208]), metalness: 0.7, roughness: 0.35 });
    const id = st.id, W2 = w + 50, D2 = d + 50;
    if (/polytunnel|hoophouse/.test(id)) {
      const r = W2 / 2, tun = new T.Mesh(new T.CylinderGeometry(r, r, D2, 40, 1, true, -Math.PI / 2, Math.PI), glass); tun.rotation.z = Math.PI / 2; tun.rotation.y = Math.PI / 2; tun.position.y = 0; parent.add(tun);
      for (let k = -2; k <= 2; k++) { const hoop = new T.Mesh(new T.TorusGeometry(r, 1.2, 6, 40, Math.PI), al); hoop.position.z = k * D2 / 4; parent.add(hoop); }
    } else if (/rain_shelter|umbrella|hail/.test(id)) {
      const h = 230, roof = new T.Mesh(new T.BoxGeometry(W2, 1.5, D2), glass); roof.position.y = h; roof.rotation.z = 0.06; parent.add(roof);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(2.5, 2.5, h, al, sx * W2 / 2, h / 2, sz * D2 / 2, parent, 8);
    } else {
      const h = /coldframe|cloche/.test(id) ? 70 : /minigh/.test(id) ? 170 : 230;
      const bx = new T.Mesh(new T.BoxGeometry(W2, h, D2), glass); bx.position.y = h / 2; parent.add(bx);
      const ridge = new T.Mesh(new T.CylinderGeometry(0.1, W2 / 2 * 1.15, 50, 4, 1, true), glass); ridge.rotation.y = Math.PI / 4; ridge.scale.set(1, 1, D2 / W2); ridge.position.y = h + 25; if (h > 100) parent.add(ridge);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(1.5, 1.5, h, al, sx * W2 / 2, h / 2, sz * D2 / 2, parent, 6);
      for (const sz of [-1, 1]) cyl(1.2, 1.2, W2, al, 0, h, sz * D2 / 2, parent, 6, 0, Math.PI / 2);
    }
  }
  function garden(G, opts, W, H, dpr, tnow) {
    ROOM_BUDGET_SCALE = 1;
    if (!gscene) gardenInit();
    const Tn = SIM.tent(G), w = Tn.w * 100, d = Tn.d * 100, LY = GARDEN.layoutOf(G), ncol = LY.cols, wx = G.wx || GARDEN.wxHour(G, G.hour);
    const nrow = LY.rows || 2, cwid = w * 0.94 / ncol, cdep = d * 0.92 / nrow;
    const slotPos = i => { const c = i % ncol, r = Math.floor(i / ncol); return [-w * 0.47 + cwid * (c + 0.5), (LY.id === 'estate' ? [d * 0.36, -d * 0.12, -d * 0.36][r] : d * 0.46 - cdep * (r + 0.5))]; };
    const slotX3 = i => slotPos(i)[0], slotZ3 = i => slotPos(i)[1];
    if (gKeyS !== 'g' + w + LY.id) { gKeyS = 'g' + w + LY.id; gardenStatic(G, w, d); gNeed = true; }
    // sky follows the sun every in-game hour
    const skyKey = [Math.round(wx.el * 20), Math.round(wx.cloud * 5), wx.raining ? 1 : 0].join(':');
    if (skyKey !== gSky) { gSky = skyKey; if (gscene.background && gscene.background.dispose) gscene.background.dispose(); gscene.background = skyTex(wx.el, wx.cloud, wx.raining); const fc = mix([20, 26, 44], [175, 205, 230], clamp(Math.sin(wx.el) * 3, 0, 1)); gscene.fog = new T.Fog(col3(fc), 900, 3200); gNeed = true; }
    const E = GARDEN.effects(G);
    const dKey = [Math.round(wx.el * 30), Math.round(wx.az * 10), Math.round(wx.cloud * 6), wx.raining ? 1 : 0, G.struct || '', G.cells.map(c => (c.shade || '') + (c.mulch || '')).join(','), G.plants.map(p => p.id + ':' + p.slot + ':' + p.pot + ':' + p.mk + ':' + Math.round(p.height / 20)).join(','), LY.id, GARDEN.owned(G, 'companion').map(x => x.id).join('.'), GARDEN.owned(G).filter(x => /^(air|wild|water|tool)_/.test(x.id) && !GARDEN.isOff(G, x.id)).map(x => x.id).join('.'), JSON.stringify(G.glight || 0) + (GARDEN.glAt(G, G.hour).ppfd > 0 ? 'L' : '')].join('|');
    if (dKey !== gKeyD) {
      gKeyD = dKey; gNeed = true;
      if (gdyn) { gscene.remove(gdyn); gdyn.traverse(o => { if (o.isInstancedMesh && o.dispose) o.dispose(); if (o.isMesh && o.geometry && !o.userData.shared) o.geometry.dispose(); if (o.isLight && o.shadow && o.shadow.map) o.shadow.map.dispose(); }); }
      gdyn = new T.Group(); gscene.add(gdyn);
      const el = wx.el, up = el > 0, sunK = up ? clamp(Math.sin(el) * 1.6, 0.15, 1) * (1 - 0.6 * wx.cloud) : 0;
      const warm = mix([255, 170, 110], [255, 246, 232], clamp(Math.sin(el) * 2.5, 0, 1));
      if (up) {
        const sun = new T.DirectionalLight(col3(warm), 0.5 + sunK * 2.6);
        const dist = 1200; sun.position.set(-Math.sin(wx.az) * Math.cos(el) * dist, Math.sin(el) * dist, Math.cos(wx.az) * Math.cos(el) * dist);
        sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = -320; sc.right = 320; sc.top = 320; sc.bottom = -320; sc.near = 100; sc.far = 2600; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.8; sun.shadow.radius = 3 + wx.cloud * 8;
        gdyn.add(sun, sun.target);
      }
      const hemi = new T.HemisphereLight(col3(up ? mix([150, 190, 235], [190, 195, 200], wx.cloud) : [74, 100, 160]), col3(up ? [70, 90, 50] : [22, 28, 34]), up ? 0.55 + sunK * 0.35 : 0.4);
      gdyn.add(hemi);
      if (!up) { const moon = new T.DirectionalLight(col3([150, 180, 255]), 0.5); moon.position.set(300, 700, 400); gdyn.add(moon); const zb = -d / 2 - 230; // warm wall-washers graze the feature wall; low terrace glow
        for (const x of [-w / 2 - 130, w / 2 + 170]) { const pl = new T.PointLight(col3([255, 196, 130]), 1.3, 560, 1.6); pl.position.set(x, 30, zb + 40); gdyn.add(pl); }
        const tg = new T.PointLight(col3([255, 205, 150]), 0.35, 600, 1.6); tg.position.set(-w / 2 - 150, 90, 60); gdyn.add(tg);
        const wm = gtx('m_wash', () => new T.MeshBasicMaterial({ map: canvasTex(128, (g, N) => { const gr = g.createRadialGradient(N / 2, N, 0, N / 2, N, N); gr.addColorStop(0, 'rgba(255,200,140,.85)'); gr.addColorStop(0.45, 'rgba(255,180,110,.25)'); gr.addColorStop(1, 'rgba(255,160,90,0)'); g.fillStyle = gr; g.fillRect(0, 0, N, N); }), transparent: true, blending: T.AdditiveBlending, depthWrite: false })), wg = gtx('g_wash', () => new T.PlaneGeometry(90, 200));
        for (const [x, z] of gWash) { const m = new T.Mesh(wg, wm); m.position.set(x, 100, z + 0.6); m.userData.shared = true; gdyn.add(m); } }
      gscene.environment = up ? rscene.environment : null; gExp = up ? 0.95 : 0.8; // v1.43: nights read as moonlit, not black
      for (const p of G.plants) { if (p.ground) continue; const pot = potFor(p); pot.position.x = slotX3(p.slot); pot.position.z = slotZ3(p.slot); gdyn.add(pot); }
      // mulch disc on top of each mulched pot
      G.cells.forEach((c, i) => { if (!c.mulch) return; const p = G.plants.find(q => q.slot === i); if (!p) return; const col = /black|silver|red|bio/.test(c.mulch) ? (/silver/.test(c.mulch) ? [200, 205, 210] : /red/.test(c.mulch) ? [150, 30, 30] : [25, 25, 25]) : /straw|rice/.test(c.mulch) ? [200, 170, 100] : /bark|wood|cocoa|coir/.test(c.mulch) ? [110, 70, 45] : /pine/.test(c.mulch) ? [150, 95, 50] : /gravel/.test(c.mulch) ? [160, 155, 145] : /clover/.test(c.mulch) ? [70, 130, 50] : [70, 55, 40]; const r = 16 * Math.cbrt(SIM.potL(p) / 19); const m = new T.Mesh(new T.CylinderGeometry(r * 0.95, r * 0.95, 1.2, 28), new T.MeshStandardMaterial({ color: col3(col), roughness: /silver/.test(c.mulch) ? 0.3 : 0.95, metalness: /silver/.test(c.mulch) ? 0.6 : 0 })); m.position.set(slotX3(i), SIM.potH(p) - 0.6, slotZ3(i)); m.receiveShadow = true; gdyn.add(m); });
      // shade cloth on a frame of four posts over each shaded pot
      G.cells.forEach((c, i) => {
        if (!c.shade) return; const x = GARDEN.ITEM(c.shade); if (!x) return;
        const p = G.plants.find(q => q.slot === i), top = Math.max(110, (p ? SIM.potH(p) + p.height : 60) + 35), hw = cwid * 0.46, hd = cdep * 0.46;
        const colr = /black/.test(x.id) ? [20, 20, 20] : /green/.test(x.id) ? [30, 80, 40] : /white/.test(x.id) ? [235, 235, 230] : /alu/.test(x.id) ? [200, 205, 210] : /red/.test(x.id) ? [170, 40, 40] : [230, 228, 220];
        const cloth = new T.Mesh(new T.PlaneGeometry(hw * 2.1, hd * 2.1, 6, 6), new T.MeshStandardMaterial({ color: col3(colr), transparent: true, opacity: 0.55 + x.eff.shade * 0.45, side: T.DoubleSide, roughness: 0.8, metalness: /alu/.test(x.id) ? 0.6 : 0, depthWrite: false }));
        const pos = cloth.geometry.attributes.position; for (let k = 0; k < pos.count; k++) pos.setZ(k, -Math.pow(1 - Math.abs(pos.getX(k)) / hw, 1) * Math.pow(1 - Math.abs(pos.getY(k)) / hd, 1) * 4); cloth.geometry.computeVertexNormals();
        cloth.rotation.x = -Math.PI / 2; cloth.position.set(slotX3(i), top, slotZ3(i)); cloth.castShadow = true; gdyn.add(cloth);
        const pm = new T.MeshStandardMaterial({ color: col3([60, 62, 64]), metalness: 0.5, roughness: 0.5 });
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(1, 1, top, pm, slotX3(i) + sx * hw, top / 2, slotZ3(i) + sz * hd, gdyn, 6);
      });
      compPlant(G, w, d, LY, slotX3, slotZ3, cwid, cdep, gdyn);
      glightMesh(G, w, d, LY, slotZ3, nrow, ncol, gdyn);
      structMesh(G, w, d, gdyn);
      gardenGear(G, w, d, LY, slotX3, slotZ3, cwid, cdep, gdyn);
      // rain: streaks that fall a little further each frame
      gRain = null;
      if (wx.raining) { const n = Math.round(Math.min(2600, 600 + wx.mm * 120)), pos = new Float32Array(n * 6); for (let k = 0; k < n; k++) { const x = (Math.random() - 0.5) * 900, y = Math.random() * 600, z = (Math.random() - 0.5) * 700 + 100; pos.set([x, y, z, x + 2, y - 14, z], k * 6); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); gRain = new T.LineSegments(g, new T.LineBasicMaterial({ color: 0xc8d4e0, transparent: true, opacity: 0.35 })); gdyn.add(gRain); }
    }
    // camera
    const aspect = W / H, vf = 36 * Math.PI / 180, hf = Math.atan(Math.tan(vf / 2) * aspect) * 2;
    let target, pos;
    if (opts.focus != null) {
      const p = G.plants.find(q => q.slot === opts.focus), top = p ? SIM.potH(p) + p.height : 40;
      const fh = Math.max(top + 30, 95), fwid = Math.max(cwid * 1.5, fh * 0.75);
      const dist = Math.max((fh * 0.55) / Math.tan(vf / 2), (fwid / 2) / Math.tan(hf / 2));
      const fx = slotX3(opts.focus), fz = slotZ3(opts.focus), yaw = 0.18;
      target = V(fx, fh * 0.45, fz); pos = V(fx + Math.sin(yaw) * dist, fh * 0.45 + dist * 0.2, fz + Math.cos(yaw) * dist);
    } else {
      let vis = 120; for (const p of G.plants) vis = Math.max(vis, SIM.potH(p) + p.height + 40);
      const yaw = aspect > 1.1 ? 0.5 : 0.25, r = 0.5 * Math.hypot(w * 1.2, vis * 1.1) + d * 0.15;
      const dist = r / Math.sin(Math.min(vf, hf) / 2) * (aspect > 1.1 ? 0.8 : 0.95);
      target = V(0, vis * 0.42, 0); pos = V(Math.sin(yaw) * dist, vis * 0.42 + dist * 0.28, Math.cos(yaw) * dist);
      { const half = dist * Math.tan(hf / 2) * 0.92; panShift('garden', target, pos, yaw, half, Math.min(0, -w / 2 - 270 + half), Math.max(0, w / 2 + 190 - half)); } // drag across the whole set: lounge on the left to the olive on the right
    }
    // plants: rebuilt one at a time, like the tent, each in the detail its distance calls for
    { const mv = !!gCam && !opts.snap && camOK(gCam) && gCam.t.distanceTo(target) + gCam.p.distanceTo(pos) > 4;
      const q = syncPlants(G, opts.focus, { id: 'g', map: gplants, scene: gscene, moving: mv, last: gLastBuild, sig: p => opts.keys.get(p.id) || '', tier: () => roomLo() ? 'L' : 'H',
        at: p => [slotX3(p.slot), SIM.potH(p) + (p.mk === 'hydro' ? 1 : -1.5), slotZ3(p.slot)],
        far: (p, o) => opts.focus === p.slot ? { lv: 0 } : lodFor(o, opts.focus != null, slotX3(p.slot), SIM.potH(p), slotZ3(p.slot), p.height, target, pos, vf, aspect, H * dpr),
        opt: () => ({ hi: !roomLo() }),
        prep: grp => grp.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } if (m.isPoints) { m.material.size = 1.4 * clamp(dpr * 0.8, 1, 2); m.material.sizeAttenuation = false; } }) });
      gLastBuild = q.last; if (q.need) gNeed = true; }
    { const wx = G.wx || {}, lv = wx.el > 0 ? clamp(Math.sin(wx.el) * 2.5, 0.1, 1) * (1 - 0.5 * (wx.cloud || 0)) : 0.05; for (const p of G.plants) { const o = gplants.get(p.id); if (o && glint(o, p.health > 0 ? lv : 0)) gNeed = true; } }
    // wind sways plants with the real breeze; rain keeps falling
    if (opts.anim) { const tA = performance.now(); if (tA - (garden.lastAnim || 0) > (room.animEvery || 66)) { garden.lastAnim = tA; WIND.t.value = tA / 1000; WIND.amp.value = 0.6 + clamp(((G.room && G.room.wind) || 1) / 3, 0, 2.2) * (opts.focus != null ? 0.8 : 1); if (gRain) gRain.position.y = -((tA / 4) % 600) + 300; if (G.plants.length || gRain) gSway = true; } }
    if (!gCam || opts.snap || !camOK(gCam)) gCam = { t: target.clone(), p: pos.clone() };
    const dt = gCam.t.distanceTo(target) + gCam.p.distanceTo(pos);
    if (dt > 0.3) { gCam.t.lerp(target, 0.16); gCam.p.lerp(pos, 0.16); gSway = true; } else if (dt > 0) { gCam.t.copy(target); gCam.p.copy(pos); }
    const dims = [W, H, dpr].join('x');
    if (dims !== gDims) { gDims = dims; gSway = true; }
    if (shadowMode !== 'garden') gSway = true;
    if ((gNeed || gSway) && !rLost && !RR.getContext().isContextLost()) {
      RR.shadowMap.needsUpdate = gNeed || shadowMode !== 'garden'; shadowMode = 'garden'; gNeed = gSway = false; garden.fresh = (garden.fresh || 0) + 1;
      const Wp = Math.round(W * dpr), Hp = Math.round(H * dpr); room.t0 = performance.now();
      RR.setPixelRatio(1); RR.setSize(Wp, Hp, false);
      rcam.aspect = aspect; rcam.fov = 36; rcam.near = 2; rcam.far = 5000; rcam.updateProjectionMatrix();
      rcam.position.copy(gCam.p); rcam.lookAt(gCam.t); rcam.updateMatrixWorld();
      RR.toneMappingExposure = gExp; RR.render(gscene, rcam);
      RR.toneMappingExposure = 1.0;
      rDims = ''; rSway = true; // the tent must redraw next time it is shown
    }
    const proj = (x, y, z) => { const v = V(x, y, z).project(rcam.position.distanceTo(gCam.p) < 1 ? rcam : rcam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; };
    const a = proj(-w / 2, 0, 0), b = proj(w / 2, 0, 0), top = proj(0, 200, 0);
    const s = Math.abs(b[0] - a[0]) / w;
    const slotXY = i => { const j = opts.focus != null ? opts.focus : i; return proj(slotX3(j), 0, slotZ3(j) + 17); };
    const plantBox = p => { const x = slotX3(p.slot), z = slotZ3(p.slot), y = SIM.potH(p), b = proj(x, y, z), t = proj(x, y + Math.max(4, p.height), z), f = proj(x, 0, z), e = proj(x + Math.max(10, (p.natH || p.height) * 0.35), y + p.height * 0.5, z); return { x: b[0], rim: b[1], top: t[1], floor: f[1], half: Math.abs(e[0] - b[0]) }; };
    return { canvas: RR.domElement, ver: 'g' + (garden.fresh || 0), slotXY, plantBox, gm: { floorY: a[1], ceilY: top[1], rowX0: a[0], rowX1: b[0], s, ns: LY.slots, th: 200, fx0: 0, fx1: W, ftop: 0, fbot: H, bx0: a[0], bx1: b[0], btop: top[1], bbot: a[1] }, proj };
  }

  /* ---------- processing room: tiled kitchen-lab with stainless benches and the machines you own ---------- */
  let lscene = null, lstat = null, ldyn = null, lKey = null, lDynKey = '', lCam = null, lNeed = true, lDims = '', lAnch = {}, lLed = {}, lGeo = null, LED_GEO = null, CRATE_GEO = null;
  // free everything a set made: geometry, its own materials and textures, and light shadow maps (shared LM materials stay)
  function disposeDeep(root) {
    const keep = new Set(Object.values(LM)), keepT = new Set(); for (const m of keep) for (const k in m) if (m[k] && m[k].isTexture) keepT.add(m[k]);
    if (LED_GEO) keepT.add(LED_GEO); if (CRATE_GEO) keepT.add(CRATE_GEO);
    root.traverse(o => {
      if (o.geometry && !keepT.has(o.geometry)) o.geometry.dispose();
      if (o.material) for (const m of [].concat(o.material)) { if (keep.has(m)) continue; for (const k in m) if (m[k] && m[k].isTexture && !keepT.has(m[k])) m[k].dispose(); m.dispose(); }
      if (o.isLight && o.shadow && o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; }
    });
  }
  const LM = {};
  function canvasTex(N, draw, rep) { const cv = document.createElement('canvas'); cv.width = cv.height = N; draw(cv.getContext('2d'), N); const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.encoding = T.sRGBEncoding; t.anisotropy = 8; if (rep) t.repeat.set(rep[0], rep[1]); return t; }
  function labInit() {
    if (!RR) roomInit();
    lscene = new T.Scene(); lscene.environment = envRT.texture; lscene.background = col3([18, 19, 20]);
    const tiles = canvasTex(512, (g, N) => {
      g.fillStyle = '#9a9c98'; g.fillRect(0, 0, N, N);
      const tw = N / 4, th = N / 8;
      for (let r = 0; r < 8; r++) for (let c = -1; c < 5; c++) {
        const x = c * tw + (r % 2 ? tw / 2 : 0), y = r * th, k = hash(c + 9, r + 3);
        const gr = g.createLinearGradient(x, y, x, y + th); const b = 236 + k * 10 | 0;
        gr.addColorStop(0, `rgb(${b},${b},${b - 4})`); gr.addColorStop(1, `rgb(${b - 14},${b - 14},${b - 17})`);
        g.fillStyle = gr; g.fillRect(x + 2, y + 2, tw - 4, th - 4);
      }
    }, [1, 1]);
    LM.tile = new T.MeshStandardMaterial({ map: tiles, roughness: 0.18, metalness: 0.0, envMapIntensity: 0.6 });
    LM.paint = new T.MeshStandardMaterial({ color: col3([206, 208, 204]), roughness: 0.92 });
    const brushed = canvasTex(256, (g, N) => { g.fillStyle = '#bfc3c6'; g.fillRect(0, 0, N, N); for (let i = 0; i < 900; i++) { const y = hash(i, 4) * N; g.fillStyle = `rgba(${hash(i, 5) > 0.5 ? '255,255,255' : '40,40,40'},${0.04 + hash(i, 6) * 0.06})`; g.fillRect(0, y, N, 1); } }, [3, 1]);
    LM.steel = new T.MeshStandardMaterial({ map: brushed, color: col3([214, 218, 222]), metalness: 0.9, roughness: 0.3, envMapIntensity: 1.1 });
    LM.steelD = new T.MeshStandardMaterial({ color: col3([150, 154, 158]), metalness: 0.85, roughness: 0.38 });
    LM.chrome = new T.MeshStandardMaterial({ color: col3([230, 232, 235]), metalness: 1, roughness: 0.12 });
    LM.copper = new T.MeshStandardMaterial({ color: col3([196, 118, 66]), metalness: 1, roughness: 0.28, envMapIntensity: 1.2 });
    LM.glass = new T.MeshStandardMaterial({ color: col3([220, 235, 235]), metalness: 0, roughness: 0.04, transparent: true, opacity: 0.28, envMapIntensity: 1.4, depthWrite: false });
    LM.amber = new T.MeshStandardMaterial({ color: col3([120, 58, 14]), metalness: 0, roughness: 0.08, transparent: true, opacity: 0.86, envMapIntensity: 1.2 });
    LM.white = new T.MeshStandardMaterial({ color: col3([238, 238, 234]), roughness: 0.42 });
    LM.black = new T.MeshStandardMaterial({ color: col3([22, 23, 25]), roughness: 0.5, metalness: 0.2 });
    LM.blackGl = new T.MeshStandardMaterial({ color: col3([8, 8, 10]), roughness: 0.08, metalness: 0.2, envMapIntensity: 1.2 });
    LM.enamel = new T.MeshStandardMaterial({ color: col3([30, 44, 80]), roughness: 0.22, metalness: 0.1 });
    LM.stone = new T.MeshStandardMaterial({ color: col3([196, 168, 124]), roughness: 0.35 });
    LM.stoneTop = new T.MeshStandardMaterial({ color: col3([112, 70, 40]), roughness: 0.25 });
    LM.wood = new T.MeshStandardMaterial({ color: col3([150, 108, 68]), roughness: 0.7 });
    LM.granite = new T.MeshStandardMaterial({ color: col3([120, 120, 124]), roughness: 0.6 });
    LM.led = new T.MeshBasicMaterial({ color: col3([120, 255, 140]) });
    LM.ledOff = new T.MeshBasicMaterial({ color: col3([60, 70, 64]) });
    const conc = canvasTex(512, (g, N) => { g.fillStyle = '#5d6062'; g.fillRect(0, 0, N, N); for (let i = 0; i < 9000; i++) { const v = 70 + hash(i, 11) * 40 | 0; g.fillStyle = `rgba(${v},${v},${v + 2},0.25)`; g.fillRect(hash(i, 12) * N, hash(i, 13) * N, 2 + hash(i, 14) * 3, 2); } }, [4, 4]);
    LM.floor = new T.MeshStandardMaterial({ map: conc, roughness: 0.34, metalness: 0.12, envMapIntensity: 0.7 });
    // the starter kitchen: sage zellige tiles, cream walls, oak floor and a butcher-block top
    const zel = canvasTex(512, (g, N) => {
      g.fillStyle = '#d8d2c2'; g.fillRect(0, 0, N, N); const t = N / 6;
      for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) { const k = hash(c + 31, r + 17), x = c * t, y = r * t, gr = g.createRadialGradient(x + t * (0.3 + k * 0.4), y + t * 0.35, 2, x + t / 2, y + t / 2, t * 0.75);
        gr.addColorStop(0, `rgb(${150 + k * 26 | 0},${176 + k * 20 | 0},${150 + k * 16 | 0})`); gr.addColorStop(1, `rgb(${104 + k * 20 | 0},${134 + k * 18 | 0},${110 + k * 12 | 0})`);
        g.fillStyle = gr; g.fillRect(x + 2.5, y + 2.5, t - 5, t - 5); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x + 6, y + 5, t * 0.35, 3); }
    }, [1, 1]);
    LM.wtile = new T.MeshStandardMaterial({ map: zel, roughness: 0.16, envMapIntensity: 0.7 });
    LM.cream = new T.MeshStandardMaterial({ color: col3([238, 226, 204]), roughness: 0.92 });
    const oak = canvasTex(512, (g, N) => { const n = 6, w = N / n; for (let i = 0; i < n; i++) { const v = 150 + hash(i, 41) * 30 | 0; g.fillStyle = `rgb(${v + 30},${v - 2},${v - 46})`; g.fillRect(i * w, 0, w - 2, N); for (let k = 0; k < 50; k++) { g.strokeStyle = `rgba(90,52,20,${0.06 + hash(k, i) * 0.1})`; g.beginPath(); const x = i * w + hash(k, i + 7) * w; g.moveTo(x, 0); g.bezierCurveTo(x + 5, N * 0.3, x - 5, N * 0.7, x + 2, N); g.stroke(); } g.fillStyle = 'rgba(40,20,8,.45)'; g.fillRect(i * w + w - 2, 0, 2, N); for (let j = 0; j < 3; j++) { g.fillStyle = 'rgba(40,20,8,.35)'; g.fillRect(i * w, hash(i, j + 50) * N, w, 1.5); } } }, [6, 6]);
    LM.oak = new T.MeshStandardMaterial({ map: oak, roughness: 0.55, envMapIntensity: 0.5 });
    const block = canvasTex(256, (g, N) => { const n = 10, w = N / n; for (let i = 0; i < n; i++) { const v = 160 + hash(i, 61) * 40 | 0; g.fillStyle = `rgb(${v + 26},${v - 10},${v - 56})`; g.fillRect(i * w, 0, w, N); g.fillStyle = 'rgba(60,30,10,.3)'; g.fillRect(i * w, 0, 1, N); } }, [4, 1]);
    LM.block = new T.MeshStandardMaterial({ map: block, roughness: 0.45, envMapIntensity: 0.5 });
    LM.cab = new T.MeshStandardMaterial({ color: col3([110, 136, 120]), roughness: 0.5 });
    LM.brass = new T.MeshStandardMaterial({ color: col3([200, 160, 80]), metalness: 1, roughness: 0.3 });
    LM.terra = new T.MeshStandardMaterial({ color: col3([180, 98, 62]), roughness: 0.85 });
    LM.leaf = new T.MeshStandardMaterial({ color: col3([58, 120, 52]), roughness: 0.6, side: T.DoubleSide });
  }
  const lbox = (w, h, d, m, x, y, z, p) => box(w, h, d, m, x, y, z, p);
  const lathe = (pts, m, p, x, y, z, seg) => { const g = new T.LatheGeometry(pts.map(([r, h]) => new T.Vector2(r, h)), seg || 32); const o = new T.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
  // each builder adds the machine at the origin of its group, front facing +z; returns [width, height]
  const EQB = {
    dehydrator: g => { lbox(46, 34, 40, LM.white, 0, 17, 0, g); const door = lbox(40, 26, 0.8, new T.MeshStandardMaterial({ color: col3([30, 32, 34]), roughness: 0.1, transparent: true, opacity: 0.75 }), 0, 15, 20.2, g); door.castShadow = false; for (let i = 0; i < 5; i++) lbox(38, 0.6, 30, LM.steelD, 0, 5 + i * 5, 2, g); lbox(46, 4, 2, LM.black, 0, 31, 20.6, g); return [46, 34]; },
    dehydrator_pro: g => { lbox(62, 110, 58, LM.steel, 0, 55, 0, g); lbox(56, 92, 1, LM.steelD, 0, 52, 29.3, g); rod(V(24, 30, 31), V(24, 80, 31), 0.8, LM.chrome, g); for (let i = 0; i < 6; i++) lbox(40, 1, 1, LM.black, 0, 104 - i * 1.6, 29.6, g); return [62, 110]; },
    freezedryer: g => { lbox(52, 76, 60, LM.steelD, 0, 38, 0, g); lbox(42, 46, 1, LM.steel, 0, 42, 30.4, g); const w = new T.Mesh(new T.CircleGeometry(12, 32), new T.MeshStandardMaterial({ color: col3([20, 26, 30]), roughness: 0.05, metalness: 0.3 })); w.position.set(0, 44, 31.2); g.add(w); const ring = new T.Mesh(new T.TorusGeometry(12.5, 1.2, 10, 40), LM.steelD); ring.position.set(0, 44, 31.2); g.add(ring); lbox(8, 4, 1, LM.blackGl, 0, 70, 30.6, g); lbox(28, 22, 18, LM.black, 42, 11, 0, g); return [80, 76]; },
    stove: g => { lbox(60, 1.6, 50, LM.blackGl, 0, 0.8, 0, g); for (const [x, z, r] of [[-15, 8, 11], [15, -8, 9]]) { const t = new T.Mesh(new T.TorusGeometry(r, 0.25, 4, 40), new T.MeshBasicMaterial({ color: col3([70, 70, 74]) })); t.rotation.x = -Math.PI / 2; t.position.set(x, 1.7, z); g.add(t); } lathe([[0, 0], [15, 0], [15.5, 1], [15.5, 26], [16.2, 26.5]], LM.steel, g, -15, 1.6, 8); cyl(16.5, 16.5, 1.2, LM.steel, -15, 28.6, 8, g, 32); cyl(2, 2, 2.5, LM.black, -15, 30.5, 8, g, 12); return [60, 31]; },
    canner: g => { lathe([[0, 0], [19, 0], [20, 2], [20, 28], [20.8, 28.6]], LM.enamel, g); lathe([[20.8, 0], [18, 3], [10, 6], [2, 7], [0, 7]], LM.enamel, g, 0, 28.6, 0); cyl(1.6, 1.6, 2.5, LM.black, 0, 36.5, 0, g, 12); for (let i = 0; i < 3; i++) { cyl(4, 4, 10, LM.glass, 26 + (i % 2) * 9, 5, -6 + i * 7, g, 20); cyl(4.2, 4.2, 1.2, new T.MeshStandardMaterial({ color: col3([200, 160, 60]), metalness: 0.9, roughness: 0.3 }), 26 + (i % 2) * 9, 10.6, -6 + i * 7, g, 20); } return [62, 37]; },
    crock: g => { for (const x of [-17, 17]) { lathe([[0, 0], [13, 0], [15, 6], [15.5, 26], [13.5, 32], [12, 33]], LM.stone, g, x, 0, 0); lathe([[12.5, 0], [14.5, 1], [14.5, 3], [11, 3.4]], LM.stoneTop, g, x, 31, 0); lathe([[0, 3], [10, 3], [11, 5], [6, 8], [0, 8.5]], LM.stoneTop, g, x, 31, 0); } return [66, 40]; },
    blender: g => { lbox(18, 14, 18, LM.black, 0, 7, 0, g); lathe([[6.5, 0], [8.5, 26], [9, 26]], LM.glass, g, 0, 14, 0); cyl(9.4, 9.4, 2, LM.black, 0, 41, 0, g, 24); lbox(4, 3, 1, LM.chrome, 0, 7, 9.2, g); return [22, 42]; },
    sealer: g => { lbox(40, 8, 16, LM.black, 0, 4, 0, g); lbox(36, 1, 4, LM.steelD, 0, 8.4, 3, g); return [40, 9]; },
    teakit: g => { lbox(22, 3, 22, LM.steel, -10, 1.5, 0, g); cyl(9, 9, 0.8, LM.chrome, -10, 3.6, 0, g, 32); [[180, 60, 50], [60, 110, 70], [200, 170, 80]].forEach((c, i) => { const m = new T.MeshStandardMaterial({ color: col3(c), metalness: 0.5, roughness: 0.35 }); cyl(5, 5, 12, m, 8 + i * 8, 6, -4 + (i % 2) * 6, g, 24); cyl(5.2, 5.2, 1, LM.chrome, 8 + i * 8, 12.4, -4 + (i % 2) * 6, g, 24); }); return [44, 13]; },
    distiller: g => {
      cyl(13, 15, 6, LM.black, -16, 3, 0, g, 24);
      lathe([[0, 0], [14, 0], [19, 8], [19, 16], [14, 26], [7, 30], [7, 32]], LM.copper, g, -16, 6, 0);
      lathe([[7.5, 0], [11, 4], [11.5, 9], [8, 16], [3, 22], [1.5, 26], [0, 27]], LM.copper, g, -16, 38, 0);
      const neck = new T.CatmullRomCurve3([V(-16, 62, 0), V(-6, 66, 0), V(10, 58, 0), V(22, 46, 0)]);
      const nk = new T.Mesh(new T.TubeGeometry(neck, 40, 1.6, 12, false), LM.copper); nk.castShadow = true; g.add(nk);
      cyl(13, 13, 34, LM.copper, 26, 17, 0, g, 28); cyl(13.6, 13.6, 1.6, LM.copper, 26, 34, 0, g, 28);
      const coil = []; for (let i = 0; i <= 80; i++) { const a = i / 80 * TAU * 4; coil.push(V(26 + Math.cos(a) * 9, 34 - i / 80 * 26, Math.sin(a) * 9)); }
      const cl = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(coil), 200, 0.7, 8, false), LM.copper); g.add(cl);
      lathe([[0, 0], [6, 0.5], [7, 5], [5, 10], [2, 12], [2, 17], [2.4, 17]], LM.glass, g, 44, 0, 8);
      lathe([[0, 0], [5.6, 0.6], [6.4, 4], [0, 4]], new T.MeshStandardMaterial({ color: col3([230, 200, 120]), transparent: true, opacity: 0.8, roughness: 0.1 }), g, 44, 0.4, 8);
      return [76, 66];
    },
    distiller_pro: g => { for (const [x, z] of [[-18, -18], [18, -18], [-18, 18], [18, 18]]) rod(V(x, 0, z), V(x * 0.8, 30, z * 0.8), 1.2, LM.steelD, g); lathe([[0, 0], [24, 2], [26, 10], [26, 70], [20, 82], [7, 86]], LM.steel, g, 0, 28, 0); cyl(6, 6, 50, LM.steel, 0, 138, 0, g, 20); const tb = new T.CatmullRomCurve3([V(0, 162, 0), V(10, 168, 0), V(30, 150, 0), V(34, 120, 0)]); g.add(new T.Mesh(new T.TubeGeometry(tb, 30, 2, 12, false), LM.steel)); cyl(7, 7, 50, LM.steel, 36, 95, 0, g, 20); lbox(14, 10, 1, LM.blackGl, 0, 70, 26.5, g); return [80, 170]; },
    tincture: g => { [[ -14, 0, [90, 120, 60]], [-1, -4, [110, 90, 50]], [12, 1, [140, 110, 40]]].forEach(([x, z, c]) => { cyl(7, 7, 20, LM.glass, x, 10, z, g, 24); cyl(6.2, 6.2, 15, new T.MeshStandardMaterial({ color: col3(c), roughness: 0.6, transparent: true, opacity: 0.85 }), x, 7.8, z, g, 24); cyl(7.3, 7.3, 2, LM.chrome, x, 21, z, g, 24); }); for (let i = 0; i < 4; i++) { lathe([[0, 0], [2.6, 0], [2.6, 7], [1, 8.4], [1, 10]], LM.amber, g, 24 + (i % 2) * 6, 0, -4 + Math.floor(i / 2) * 7); cyl(1.2, 1.2, 1.6, LM.black, 24 + (i % 2) * 6, 10.8, -4 + Math.floor(i / 2) * 7, g, 10); } return [62, 23]; },
    roaster: g => { lbox(40, 22, 34, LM.black, 0, 11, 0, g); cyl(11, 11, 30, LM.steelD, 0, 32, 0, g, 28, 0, Math.PI / 2); cyl(11.5, 11.5, 1.5, LM.black, 15.5, 32, 0, g, 28, 0, Math.PI / 2); cyl(10, 3, 12, LM.steel, -4, 49, 0, g, 24); cyl(14, 14, 3, LM.steel, 6, 1.5, 24, g, 32); return [44, 55]; },
    melanger: g => { lbox(30, 10, 30, LM.black, 0, 5, 0, g); lathe([[0, 0], [13, 0], [14, 1], [14, 18], [14.6, 18.4]], LM.steel, g, 0, 10, 0); for (const x of [-5, 5]) cyl(5.5, 5.5, 6, LM.granite, x, 15, 0, g, 24, 0, Math.PI / 2); cyl(13, 13, 2, new T.MeshStandardMaterial({ color: col3([66, 38, 24]), roughness: 0.25 }), 0, 12, 0, g, 32); return [32, 29]; },
    garlicpot: g => { lathe([[0, 0], [13, 0], [14, 3], [14, 18], [12, 21]], LM.white, g); lathe([[12.2, 0], [10, 3], [5, 5], [0, 5.5]], LM.white, g, 0, 21, 0); lbox(6, 3, 1, LM.blackGl, 0, 12, 14, g); return [30, 27]; },
    curejars: g => { for (let i = 0; i < 5; i++) { const x = -16 + i * 8; lathe([[0, 0], [3.4, 0], [3.4, 14], [2.8, 15.2], [2.8, 16.6]], LM.glass, g, x, 0, 0, 20); cyl(3, 3, 9, new T.MeshStandardMaterial({ color: col3([108, 120, 60]), roughness: 0.8 }), x, 4.6, 0, g, 16); cyl(2.9, 2.9, 1.4, LM.chrome, x, 17.4, 0, g, 16); } return [44, 19]; },
    siftscreens: g => { for (let i = 0; i < 3; i++) { const y = 2 + i * 4.2; lbox(30, 4, 30, LM.wood, 0, y, 0, g).scale.set(1, 1, 1); const mesh = new T.Mesh(new T.PlaneGeometry(27, 27), new T.MeshStandardMaterial({ color: col3([60, 62, 60]), metalness: 0.6, roughness: 0.4, transparent: true, opacity: 0.6 })); mesh.rotation.x = -Math.PI / 2; mesh.position.set(0, y + 2.05, 0); g.add(mesh); } return [32, 14]; },
    rosinpress: g => { lbox(30, 4, 24, LM.black, 0, 2, 0, g); for (const x of [-11, 11]) rod(V(x, 4, 0), V(x, 44, 0), 1.6, LM.chrome, g); lbox(30, 5, 24, LM.black, 0, 46, 0, g); lbox(16, 3, 13, LM.steelD, 0, 30, 0, g); lbox(16, 3, 13, LM.steelD, 0, 22, 0, g); lbox(10, 12, 10, LM.black, 0, 10, 0, g); rod(V(12, 10, 6), V(30, 26, 14), 0.8, LM.chrome, g); return [36, 49]; },
    infuser: g => { cyl(10, 10.5, 20, LM.white, 0, 10, 0, g, 32); const d = new T.Mesh(new T.SphereGeometry(9.4, 28, 14, 0, TAU, 0, Math.PI / 2), LM.glass); d.position.y = 20; g.add(d); cyl(10.6, 10.6, 1.5, LM.steelD, 0, 0.75, 0, g, 32); lbox(5, 2, 1, LM.blackGl, 0, 12, 10.2, g); return [24, 30]; },
    preroll: g => { lbox(32, 12, 24, LM.black, 0, 6, 0, g); for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { const c = cyl(0.9, 0.3, 8, LM.white, -10 + i * 4, 16, -6 + j * 4, g, 8); c.castShadow = false; } return [32, 20]; },
    winekit: g => { [[-12, [120, 20, 40]], [12, [220, 190, 90]]].forEach(([x, c]) => { lathe([[0, 0], [11, 0], [12, 4], [12, 26], [8, 34], [3, 38], [3, 42]], LM.glass, g, x, 0, 0, 28); lathe([[0, 0], [10.6, 0], [11.4, 4], [11.4, 22], [0, 22]], new T.MeshStandardMaterial({ color: col3(c), transparent: true, opacity: 0.85, roughness: 0.15 }), g, x, 0.6, 0, 24); cyl(2.4, 2.4, 3, LM.stone, x, 43, 0, g, 12); cyl(1.2, 1.2, 6, LM.glass, x, 47, 0, g, 10); }); return [50, 50]; },
    brewkit: g => { cyl(17, 17, 34, LM.steel, -12, 17, 0, g, 32); cyl(17.6, 17.6, 1.5, LM.steelD, -12, 34, 0, g, 32); for (const s of [-1, 1]) lbox(4, 2, 2, LM.black, -12 + s * 18, 30, 0, g); cyl(1, 1, 8, LM.chrome, -12, 4, 17, g, 8, Math.PI / 2); cyl(11, 12, 30, LM.white, 20, 15, 0, g, 28); cyl(11.4, 11.4, 2, LM.white, 20, 31, 0, g, 28); cyl(1.2, 1.2, 7, LM.glass, 20, 35, 0, g, 10); return [64, 38]; },
    kombuchakit: g => { [-10, 10].forEach((x, i) => { lathe([[0, 0], [8, 0], [8.5, 2], [8.5, 22], [8, 23]], LM.glass, g, x, 0, 0, 24); cyl(8, 8, 18, new T.MeshStandardMaterial({ color: col3(i ? [190, 130, 60] : [160, 100, 40]), transparent: true, opacity: 0.85, roughness: 0.2 }), x, 9.5, 0, g, 24); cyl(8.6, 8.6, 1.2, new T.MeshStandardMaterial({ color: col3([230, 220, 200]), roughness: 0.9 }), x, 23.4, 0, g, 24); }); return [40, 26]; },
    spiritstill: g => { cyl(24, 26, 10, LM.black, 0, 5, 0, g, 28); lathe([[0, 0], [24, 0], [30, 14], [30, 34], [22, 50], [10, 56], [9, 62]], LM.copper, g, 0, 10, 0); cyl(8, 8, 60, LM.copper, 0, 102, 0, g, 24); for (let i = 0; i < 4; i++) { const w = new T.Mesh(new T.CircleGeometry(4, 20), LM.glass); w.position.set(0, 80 + i * 13, 8.2); g.add(w); } const arm = new T.CatmullRomCurve3([V(0, 132, 0), V(14, 138, 0), V(34, 126, 0), V(46, 100, 0)]); g.add(new T.Mesh(new T.TubeGeometry(arm, 30, 2, 10, false), LM.copper)); cyl(12, 12, 60, LM.copper, 50, 70, 0, g, 24); lathe([[0, 0], [6, 0.5], [7, 5], [5, 10], [2, 12], [2, 17]], LM.glass, g, 66, 0, 10); return [90, 140]; },
    extractor: g => { lbox(70, 90, 50, LM.white, 0, 45, 0, g); lbox(60, 40, 1, LM.glass, 0, 60, 25.3, g); for (const x of [-18, 0, 18]) { cyl(5, 5, 34, LM.glass, x, 60, 10, g, 18); cyl(4.4, 4.4, 14 + x * 0.3, new T.MeshStandardMaterial({ color: col3([255, 220, 140]), transparent: true, opacity: 0.8, emissive: col3([120, 80, 10]), emissiveIntensity: 0.3 }), x, 50, 10, g, 16); } const scr = new T.Mesh(new T.PlaneGeometry(24, 14), new T.MeshBasicMaterial({ color: col3([40, 220, 200]) })); scr.position.set(0, 25, 25.4); g.add(scr); lbox(70, 4, 50, LM.steelD, 0, 92, 0, g); return [70, 96]; },
  };
  // extra detail layered on the kitchen machines: knobs, handles, labels, displays
  // v0.83 curing gear
  EQB.curebags = g => { const m = new T.MeshStandardMaterial({ color: col3([196, 186, 150]), roughness: 0.55, metalness: 0.15 }); for (let i = 0; i < 3; i++) { const b = lbox(11, 18 - i * 2, 4, m, -12 + i * 12, (18 - i * 2) / 2, (i % 2) * 2, g); b.rotation.z = (i - 1) * 0.08; lbox(11.2, 1.6, 4.4, LM.black, -12 + i * 12, 17 - i * 2, (i % 2) * 2, g); } return [36, 18]; };
  EQB.humipacks = g => { const m = new T.MeshStandardMaterial({ color: col3([220, 232, 240]), roughness: 0.7 }); lbox(16, 6, 10, LM.wood, 0, 3, 0, g); for (let i = 0; i < 4; i++) lbox(6, 0.8, 8, m, -4.5 + (i % 2) * 9, 6.4 + Math.floor(i / 2) * 0.9, 0, g); return [16, 8]; };
  EQB.curecab = g => { lbox(56, 150, 52, LM.steel, 0, 75, 0, g); const gl = new T.Mesh(new T.PlaneGeometry(44, 118), LM.glass); gl.position.set(0, 86, 26.2); g.add(gl); for (let i = 0; i < 5; i++) { lbox(48, 1.2, 44, LM.chrome, 0, 34 + i * 24, 0, g); for (let j = 0; j < 4; j++) { lathe([[0, 0], [3.6, 0], [3.6, 13], [2.8, 15]], LM.glass, g, -16 + j * 10.6, 35 + i * 24, 6, 14); } } const lcd = new T.Mesh(new T.PlaneGeometry(16, 5), new T.MeshBasicMaterial({ map: lcdTex('60%', '#3cf0c8') })); lcd.position.set(0, 14, 26.3); g.add(lcd); return [56, 150]; };
  const EQX = {
    stove: g => { lbox(60, 3, 8, LM.black, 0, 1.5, 25, g); for (let i = 0; i < 4; i++) { const k = new T.Mesh(new T.CircleGeometry(1.4, 14), new T.MeshBasicMaterial({ color: i === 0 ? 0xff5a3a : 0x6a6a70 })); k.rotation.x = -Math.PI / 2; k.position.set(-18 + i * 6, 3.05, 25); g.add(k); }
      const lcd = new T.Mesh(new T.PlaneGeometry(9, 2.6), new T.MeshBasicMaterial({ map: lcdTex('7', '#ff5a3a') })); lcd.rotation.x = -Math.PI / 2; lcd.position.set(14, 3.06, 25); g.add(lcd);
      for (const e of [-1, 1]) { const h = new T.Mesh(new T.TorusGeometry(3, 0.7, 6, 14, Math.PI), LM.black); h.position.set(-15 + e * 16.4, 22, 8); h.rotation.y = e * Math.PI / 2; g.add(h); } },
    canner: g => { for (const e of [-1, 1]) { const h = new T.Mesh(new T.TorusGeometry(4, 0.9, 6, 16, Math.PI), LM.black); h.position.set(e * 21, 24, 0); h.rotation.set(0, e * Math.PI / 2, -Math.PI / 2); g.add(h); }
      const tag = new T.Mesh(new T.PlaneGeometry(12, 6), new T.MeshStandardMaterial({ map: gearLabel('JAM', 'STRAWBERRY', '#f4ecd8', '#a8322a'), roughness: 0.7 })); tag.position.set(26, 5, 1.2); g.add(tag); },
    crock: g => { for (const x of [-17, 17]) { const tag = new T.Mesh(new T.CylinderGeometry(15.3, 15.3, 7, 24, 1, true, -0.5, 1), new T.MeshStandardMaterial({ map: gearLabel(x < 0 ? 'KRAUT' : 'KIMCHI', 'DAY 3', '#efe6cf', '#4a3a26'), roughness: 0.8 })); tag.position.set(x, 16, 0); g.add(tag); const wv = new T.Mesh(new T.TorusGeometry(13.2, 0.8, 6, 30), new T.MeshStandardMaterial({ color: col3([120, 160, 180]), roughness: 0.05, transparent: true, opacity: 0.7 })); wv.rotation.x = -Math.PI / 2; wv.position.set(x, 33.4, 0); g.add(wv); } },
    teakit: g => { const lcd = new T.Mesh(new T.PlaneGeometry(10, 2.4), new T.MeshBasicMaterial({ map: lcdTex('250g', '#9aff6a') })); lcd.position.set(-10, 1.6, 11.05); g.add(lcd); for (let i = 0; i < 3; i++) { const t = new T.Mesh(new T.CylinderGeometry(5.05, 5.05, 4, 20, 1, true, -0.6, 1.2), new T.MeshStandardMaterial({ map: gearLabel(['CHAI', 'MINT', 'SLEEP'][i], 'LOOSE LEAF', '#f2ead6', '#2a2a2a'), roughness: 0.7 })); t.position.set(8 + i * 8, 6, -4 + (i % 2) * 6); g.add(t); } },
    dehydrator: g => { const d = cyl(2.4, 2.4, 1.2, LM.steelD, 16, 31, 21.2, g, 16, Math.PI / 2); d.castShadow = false; const lcd = new T.Mesh(new T.PlaneGeometry(8, 2.4), new T.MeshBasicMaterial({ map: lcdTex('57°', '#ffbe5a') })); lcd.position.set(-6, 31, 21.7); g.add(lcd); for (const e of [-1, 1]) lbox(2, 3, 4, LM.black, e * 21, 2, 16, g); },
    blender: g => { for (let i = 0; i < 3; i++) { const b = new T.Mesh(new T.CircleGeometry(1.1, 12), new T.MeshBasicMaterial({ color: i === 1 ? 0x3cf0c8 : 0x55585c })); b.position.set(-5 + i * 5, 4, 9.05); g.add(b); } const h = new T.Mesh(new T.TorusGeometry(6, 1, 6, 14, Math.PI), LM.black); h.position.set(10, 28, 0); h.rotation.set(0, Math.PI / 2, -Math.PI / 2); g.add(h); },
    sealer: g => { const lcd = new T.Mesh(new T.PlaneGeometry(10, 2), new T.MeshBasicMaterial({ map: lcdTex('SEAL', '#3cf0c8') })); lcd.position.set(10, 5, 8.05); g.add(lcd); },
    winekit: g => { for (const x of [-12, 12]) { const tag = new T.Mesh(new T.CylinderGeometry(12.05, 12.05, 6, 24, 1, true, -0.5, 1), new T.MeshStandardMaterial({ map: gearLabel(x < 0 ? 'MERLOT' : 'MEAD', 'BATCH 1', '#f4ecd8', '#5a1a2a'), roughness: 0.7 })); tag.position.set(x, 14, 0); g.add(tag); } },
    curejars: g => { for (let i = 0; i < 5; i++) { const hy = new T.Mesh(new T.CircleGeometry(1.4, 14), new T.MeshBasicMaterial({ map: lcdTex('62', '#c8f0ff') })); hy.position.set(-16 + i * 8, 11, 3.5); g.add(hy); } },
  };
  for (const k in EQX) { const base = EQB[k]; if (base) EQB[k] = g => { const r = base(g); try { EQX[k](g); } catch (e) { } return r; }; }
  const FLOOR_EQ = { curecab: 1, dehydrator_pro: 1, freezedryer: 1, crock: 1, distiller_pro: 1, spiritstill: 1, extractor: 1 };
  function produceColor(it) {
    const S = SIM.species(it.sp), f = S.morph && S.morph.fruit;
    if (it.prod) { const m = { pickle: [150, 160, 70], ferment: [180, 170, 110], kimchi: [190, 70, 40], hotsauce: [190, 40, 20], fruithot: [230, 120, 30], jam: [150, 30, 50], passata: [180, 40, 30], pesto: [70, 120, 40], herboil: [200, 170, 60], eo: [220, 190, 120], hydrosol: [220, 230, 230], tincture: [110, 70, 30], tea: [130, 140, 80], chocolate: [70, 40, 25], nibs: [90, 55, 35], roastcoffee: [60, 38, 25], greencoffee: [150, 160, 110], blackgarlic: [30, 25, 20], cured: [100, 120, 60], rosin: [220, 170, 60], kief: [180, 170, 120], cannoil: [190, 160, 60], gummies: [220, 80, 90] }; return m[it.prod] || (f && f.color) || [140, 130, 90]; }
    return (f && f.color) || (S.morph && S.morph.leafColor) || [90, 130, 60];
  }
  // starter-kitchen charm: trailing plant, cookbooks, fruit bowl, bread board, garlic braid, sleeping cat, kettle
  function homely(grp, W, D, Hh, bx0, bx1, bz, top, xUsed, rx) {
    // trailing pothos hanging from a ceiling hook near the window
    const px = -W / 2 + 40, pz = D * 0.1 + 70;
    rod(V(px, Hh, pz), V(px, 205, pz), 0.3, LM.black, grp); lathe([[0, 0], [9, 0], [11, 12], [11.5, 13]], LM.terra, grp, px, 192, pz, 20);
    for (let v = 0; v < 6; v++) { const a = v / 6 * TAU, L = 22 + hash(v, 70) * 40; let prev = V(px + Math.cos(a) * 8, 204, pz + Math.sin(a) * 8);
      for (let k = 1; k <= 7; k++) { const t = k / 7, p = V(px + Math.cos(a) * (8 + t * 6), 204 - t * L, pz + Math.sin(a) * (8 + t * 6)); rod(prev, p, 0.25, LM.leaf, grp); const lf = new T.Mesh(new T.CircleGeometry(2.6, 8), LM.leaf); lf.position.copy(p); lf.rotation.set(hash(v, k) * 3, a, 0.4); lf.scale.y = 1.4; grp.add(lf); prev = p; } }
    // cookbooks at the right end of the wall shelf
    const bc = [[150, 60, 50], [60, 90, 120], [210, 170, 90], [70, 110, 80], [120, 70, 110]];
    let bxp = bx0 + (bx1 - bx0) * 0.93;
    bc.forEach((c, i) => { const th = 3 + hash(i, 72) * 2, hh = 20 + hash(i, 73) * 6; lbox(th, hh, 17, new T.MeshStandardMaterial({ color: col3(c), roughness: 0.8 }), bxp, 177.3 + hh / 2, -D / 2 + 12, grp); bxp -= th + 0.4; });
    // garlic braid and a copper ladle by the window
    for (let i = 0; i < 7; i++) { const b = new T.Mesh(new T.SphereGeometry(3.4, 10, 8), new T.MeshStandardMaterial({ color: col3([236, 228, 212]), roughness: 0.7 })); b.scale.y = 0.85; b.position.set(-W / 2 + 4, 220 - i * 6, D * 0.1 - 75 + (i % 2) * 3); grp.add(b); }
    rod(V(-W / 2 + 3, 232, D * 0.1 - 75), V(-W / 2 + 3, 176, D * 0.1 - 75), 0.4, LM.wood, grp);
    // fruit bowl and bread board at the free end of the bench
    if (xUsed < bx1 - 70) {
      const fx = bx1 - 34; lathe([[0, 0], [8, 0], [15, 6], [16, 7]], LM.white, grp, fx, top, bz + 6, 24);
      [[230, 150, 40], [200, 40, 40], [240, 210, 60], [120, 170, 60], [230, 120, 30]].forEach((c, i) => { const f = new T.Mesh(new T.SphereGeometry(3.6, 12, 10), new T.MeshStandardMaterial({ color: col3(c), roughness: 0.5 })); f.position.set(fx + Math.cos(i * 1.3) * 6, top + 6 + (i > 3 ? 4 : 0), bz + 6 + Math.sin(i * 1.3) * 6); f.castShadow = true; grp.add(f); });
      const bb = lbox(34, 2.4, 22, LM.wood, bx1 - 34, top + 1.2, bz - 18, grp); bb.rotation.y = 0.15;
      const loaf = new T.Mesh(new T.SphereGeometry(8, 14, 10), new T.MeshStandardMaterial({ color: col3([190, 130, 70]), roughness: 0.8 })); loaf.scale.set(1.5, 0.75, 1); loaf.position.set(bx1 - 36, top + 7, bz - 18); loaf.castShadow = true; grp.add(loaf);
    }
    // enamel kettle on the lower shelf corner and a basket of onions
    lathe([[0, 0], [9, 0], [10, 6], [8, 14], [3, 17], [1, 19]], new T.MeshStandardMaterial({ color: col3([210, 60, 50]), roughness: 0.3 }), grp, bx1 - 20, 18.8, bz + 6, 24);
    lathe([[0, 0], [12, 0], [15, 12], [15.5, 13]], new T.MeshStandardMaterial({ color: col3([170, 130, 80]), roughness: 0.95 }), grp, rx - 20, 0, -D / 2 + 70, 18);
    for (let i = 0; i < 6; i++) { const o = new T.Mesh(new T.SphereGeometry(4, 10, 8), new T.MeshStandardMaterial({ color: col3([170, 100, 50]), roughness: 0.6 })); o.position.set(rx - 20 + Math.cos(i) * 6, 13, -D / 2 + 70 + Math.sin(i) * 6); grp.add(o); }
    // a ginger cat asleep on the rug
    const fur = new T.MeshStandardMaterial({ color: col3([214, 130, 60]), roughness: 0.95 }), cg = new T.Group(); cg.position.set(70, 0, -D / 2 + 120); cg.rotation.y = -0.6; grp.add(cg);
    const body = new T.Mesh(new T.SphereGeometry(13, 18, 12), fur); body.scale.set(1.3, 0.62, 1); body.position.y = 8; body.castShadow = true; cg.add(body);
    const head = new T.Mesh(new T.SphereGeometry(6.5, 14, 10), fur); head.position.set(14, 6.5, 6); head.scale.set(1, 0.85, 1); cg.add(head);
    for (const e of [-1, 1]) { const ear = new T.Mesh(new T.ConeGeometry(2.2, 4.5, 6), fur); ear.position.set(15, 12, 6 + e * 3.4); ear.rotation.z = -0.3; cg.add(ear); }
    const tail = new T.Mesh(new T.TorusGeometry(10, 2.2, 8, 20, Math.PI * 1.1), fur); tail.rotation.x = Math.PI / 2; tail.position.set(0, 3, 4); cg.add(tail);
  }
  function buildLab(G, W, D, Hh) {
    if (lstat) { lscene.remove(lstat); disposeDeep(lstat); } if (ldyn) { lscene.remove(ldyn); disposeDeep(ldyn); ldyn = null; }
    const grp = lstat = new T.Group(); lscene.add(grp); lAnch = {}; lLed = {};
    // a homely kitchen to start; it turns into a steel production kitchen once you own pro gear (or four mid-range machines)
    const ownT = t => PROC.EQ.filter(e => PROC.owned(G, e.id) && e.tier === t).length, pro = ownT('Pro') >= 1 || ownT('Mid-range') >= 4;
    const M = pro ? { floor: LM.floor, tile: LM.tile, paint: LM.paint, top: LM.steel, shelf: LM.steelD, leg: LM.steelD, wshelf: LM.steel, rack: LM.chrome, rackS: LM.steelD } : { floor: LM.oak, tile: LM.wtile, paint: LM.cream, top: LM.block, shelf: LM.oak, leg: LM.cab, wshelf: LM.oak, rack: LM.wood, rackS: LM.oak };
    const fl = new T.Mesh(new T.PlaneGeometry(1400, 1400), M.floor); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; grp.add(fl);
    const tileH = 150;
    const wall = (w, h, mat, x, y, z, ry, rep) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), mat.clone()); if (rep && m.material.map) { m.material.map = m.material.map.clone(); m.material.map.needsUpdate = true; m.material.map.repeat.set(rep[0], rep[1]); } m.position.set(x, y, z); m.rotation.y = ry || 0; m.receiveShadow = true; grp.add(m); return m; };
    wall(W, tileH, M.tile, 0, tileH / 2, -D / 2, 0, [W / 60, tileH / 60]); wall(W, Hh - tileH, M.paint, 0, tileH + (Hh - tileH) / 2, -D / 2);
    wall(D, tileH, M.tile, -W / 2, tileH / 2, 0, Math.PI / 2, [D / 60, tileH / 60]); wall(D, Hh - tileH, M.paint, -W / 2, tileH + (Hh - tileH) / 2, 0, Math.PI / 2);
    const ceil = new T.Mesh(new T.PlaneGeometry(W, D), M.paint); ceil.rotation.x = Math.PI / 2; ceil.position.y = Hh; grp.add(ceil);
    // window on the left wall
    const win = new T.Mesh(new T.PlaneGeometry(110, 80), new T.MeshBasicMaterial({ color: col3([196, 214, 232]) })); win.rotation.y = Math.PI / 2; win.position.set(-W / 2 + 0.6, 190, D * 0.1); grp.add(win);
    for (const [w, h, y, z] of [[4, 88, 190, D * 0.1 - 57], [4, 88, 190, D * 0.1 + 57], [4, 4, 148, D * 0.1], [4, 4, 232, D * 0.1]]) lbox(5, h === 4 ? 4 : h, h === 4 ? 118 : 4, LM.white, -W / 2 + 2.5, y, z, grp);
    // stainless bench along the back wall
    const bx0 = -W / 2 + 6, bx1 = W / 2 - 104, bl = bx1 - bx0, bcx = (bx0 + bx1) / 2, bz = -D / 2 + 33, top = 90;
    lbox(bl, pro ? 4 : 6, 66, M.top, bcx, top - (pro ? 2 : 3), bz, grp); if (pro) lbox(bl, 12, 1.5, LM.steel, bcx, top + 6, -D / 2 + 0.8, grp);
    lbox(bl, 1.5, 60, M.shelf, bcx, 18, bz, grp);
    if (pro) { for (const x of [bx0 + 4, bcx, bx1 - 4]) for (const z of [bz - 28, bz + 28]) cyl(2, 2, top - 4, LM.steelD, x, (top - 4) / 2, z, grp, 12); }
    else { // painted end panels and a centre post, a skirting kick, brass rail with tea towel
      for (const x of [bx0 + 2, bcx, bx1 - 2]) lbox(4, top - 6, 62, M.leg, x, (top - 6) / 2, bz, grp);
      lbox(bl, 8, 2, M.leg, bcx, 4, bz + 30, grp);
      rod(V(bx0 + 10, top - 12, bz + 34), V(bx0 + bl * 0.3, top - 12, bz + 34), 0.7, LM.brass, grp);
      const towel = lbox(22, 26, 0.6, new T.MeshStandardMaterial({ map: canvasTex(64, (g, N) => { g.fillStyle = '#f2ece0'; g.fillRect(0, 0, N, N); g.fillStyle = '#b8483a'; for (let i = 0; i < N; i += 16) { g.fillRect(i, 0, 4, N); g.fillRect(0, i, N, 4); } }, [1, 1]), roughness: 0.9 }), bx0 + bl * 0.18, top - 25, bz + 34.6, grp); towel.castShadow = false;
    }
    // wall shelf with product jars
    lbox(bl * 0.9, pro ? 2.5 : 4, 26, M.wshelf, bcx, pro ? 176 : 175.3, -D / 2 + 13, grp);
    if (!pro) for (const x of [bcx - bl * 0.4, bcx, bcx + bl * 0.4]) { lbox(2, 14, 2, LM.brass, x, 167, -D / 2 + 1, grp); rod(V(x, 161, -D / 2 + 1), V(x, 172, -D / 2 + 20), 0.6, LM.brass, grp); }
    // wire rack with produce crates at the back right
    const rx = W / 2 - 52;
    for (const x of [rx - 44, rx + 44]) for (const z of [-D / 2 + 2, -D / 2 + 46]) { if (pro) cyl(1.2, 1.2, 185, M.rack, x, 92.5, z, grp, 10); else lbox(3.4, 185, 3.4, M.rack, x, 92.5, z, grp); }
    const shelfY = [16, 66, 116, 166];
    for (const y of shelfY) lbox(90, pro ? 1.4 : 3, 46, M.rackS, rx, y, -D / 2 + 24, grp);
    lGeo = { rx, shelfY, D, bx0, bl };
    // machines: small ones on the bench left to right, big ones on the floor along the left wall
    const run = new Set((G.batches || []).flatMap(b => b.eq));
    let x = bx0 + 6, xu = bx0 + 6, fz = -D / 2 + 110;
    const own = PROC.EQ.filter(e => PROC.owned(G, e.id) && EQB[e.id]);
    own.sort((a, b) => (run.has(b.id) ? 1 : 0) - (run.has(a.id) ? 1 : 0));
    for (const e of own) {
      const m = new T.Group(); const [w, h] = EQB[e.id](m); grp.add(m);
      m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      let ax, ay, az;
      if (FLOOR_EQ[e.id]) { m.position.set(-W / 2 + 46, 0, fz); m.rotation.y = Math.PI / 2; ax = -W / 2 + 46; ay = h + 6; az = fz; fz += w + 18; }
      else if (x + w <= bx1 - 4 || h > 62) { m.position.set(x + w / 2, top, bz + 2); ax = x + w / 2; ay = top + h + 6; az = bz + 2; x += w + 7; }
      else { m.position.set(xu + w / 2, 18.8, bz + 4); ax = xu + w / 2; ay = 18.8 + h + 6; az = bz + 4; xu += w + 6; }
      const led = new T.Mesh(LED_GEO || (LED_GEO = new T.SphereGeometry(1.3, 12, 8)), LM.ledOff); led.position.set(0, h * 0.75, 0); m.add(led); lLed[e.id] = led;
      if (FLOOR_EQ[e.id]) led.position.set(0, h * 0.8, w * 0.32); else led.position.set(w * 0.35, Math.max(4, h * 0.3), 22);
      lAnch[e.id] = [ax, ay, az];
    }
    // character: herb pots on the sill, a drying rail of herbs and chillies, copper pans, chalkboard, clock and a runner rug
    const terra = new T.MeshStandardMaterial({ color: col3([176, 96, 62]), roughness: 0.85 }), leafM = new T.MeshStandardMaterial({ color: col3([62, 122, 52]), roughness: 0.7 });
    lbox(14, 3, 124, LM.white, -W / 2 + 7, 146.5, D * 0.1, grp);
    for (let i = 0; i < 3; i++) { const z = D * 0.1 - 38 + i * 38; lathe([[0, 0], [5, 0], [6.5, 11], [7, 12]], terra, grp, -W / 2 + 8, 148, z, 18); for (let j = 0; j < 7; j++) { const l = new T.Mesh(new T.IcosahedronGeometry(3 + hash(j, i) * 1.5, 0), leafM); l.position.set(-W / 2 + 8 + (hash(j, i + 3) - 0.5) * 8, 162 + hash(j, i + 6) * 7, z + (hash(j, i + 9) - 0.5) * 8); grp.add(l); } }
    const railX0 = bx0 + 20, railX1 = bx0 + bl * 0.42;
    rod(V(railX0, 236, -D / 2 + 8), V(railX1, 236, -D / 2 + 8), 0.9, LM.wood, grp);
    const dry = [[110, 120, 60], [150, 130, 70], [90, 110, 60], [190, 40, 30]];
    for (let i = 0; i < 9; i++) {
      const hx = railX0 + 8 + i * (railX1 - railX0 - 16) / 8, c = dry[i % 4], len = 20 + hash(i, 33) * 10;
      rod(V(hx, 236, -D / 2 + 8), V(hx, 226, -D / 2 + 8), 0.25, LM.black, grp);
      if (i % 4 === 3) for (let j = 0; j < 6; j++) { const ch = new T.Mesh(new T.ConeGeometry(1.4, 8, 6), new T.MeshStandardMaterial({ color: col3(c), roughness: 0.5 })); ch.position.set(hx + (j % 2 - 0.5) * 3, 222 - j * 4.5, -D / 2 + 8); ch.rotation.x = Math.PI; grp.add(ch); }
      else { const hm = new T.MeshStandardMaterial({ color: col3(c), roughness: 0.95 }), hm2 = new T.MeshStandardMaterial({ color: col3(mix(c, [40, 60, 30], 0.3)), roughness: 0.95 }); for (let j = 0; j < 7; j++) { const a = j / 7 * TAU, sl = len * (0.75 + hash(i, j) * 0.35), bn = new T.Mesh(new T.ConeGeometry(2.2 + hash(j, i) * 1.4, sl, 5), j % 2 ? hm : hm2); bn.position.set(hx + Math.cos(a) * 2.4, 224 - sl / 2, -D / 2 + 9 + Math.sin(a) * 2.4); bn.rotation.set(Math.PI + Math.sin(a) * 0.18, 0, Math.cos(a) * 0.18); grp.add(bn); } cyl(2.6, 2.6, 2, LM.wood, hx, 225, -D / 2 + 9, grp, 10); }
    }
    const cbx = bx0 + bl * 0.68;
    lbox(74, 46, 2, LM.wood, cbx, 230, -D / 2 + 1, grp);
    const cb = new T.Mesh(new T.PlaneGeometry(68, 40), new T.MeshStandardMaterial({ map: canvasTex(256, (g, N) => { g.fillStyle = '#1f2622'; g.fillRect(0, 0, N, N); g.fillStyle = 'rgba(240,240,230,.85)'; g.font = 'bold 30px sans-serif'; g.fillText('TODAY', 18, 52); g.font = '22px sans-serif'; ['jam · 4 jars', 'kimchi day 3', 'dry basil', 'oil ✓'].forEach((t, i) => g.fillText(t, 22, 100 + i * 34)); g.strokeStyle = 'rgba(240,240,230,.4)'; g.lineWidth = 2; g.beginPath(); g.moveTo(18, 64); g.lineTo(150, 62); g.stroke(); }, [1, 1]), roughness: 0.95 }));
    cb.position.set(cbx, 230, -D / 2 + 2.2); grp.add(cb);
    const cx = W / 2 - 52, clock = cyl(14, 14, 3, LM.white, cx, 228, -D / 2 + 2, grp, 32, Math.PI / 2); clock.castShadow = false;
    const face = new T.Mesh(new T.CircleGeometry(12.5, 32), new T.MeshBasicMaterial({ color: col3([240, 238, 230]) })); face.position.set(cx, 228, -D / 2 + 3.6); grp.add(face);
    const hr = new Date().getHours() % 12, mn = new Date().getMinutes();
    for (const [a, L, wd] of [[(hr + mn / 60) / 12, 7, 1.4], [mn / 60, 10.5, 0.9]]) { const hand = new T.Mesh(new T.PlaneGeometry(wd, L), new T.MeshBasicMaterial({ color: col3([20, 20, 20]) })); hand.geometry.translate(0, L / 2, 0); hand.position.set(cx, 228, -D / 2 + 3.8); hand.rotation.z = -a * TAU; grp.add(hand); }
    const copper = new T.MeshStandardMaterial({ color: col3([196, 110, 70]), metalness: 0.9, roughness: 0.28 });
    rod(V(-W / 2 + 3, 238, -D / 2 + 30), V(-W / 2 + 3, 238, -D / 2 + 120), 0.8, LM.black, grp);
    [[13, -D / 2 + 42], [10, -D / 2 + 72], [8, -D / 2 + 100]].forEach(([r, z]) => { const pan = cyl(r, r * 0.85, r * 0.6, copper, -W / 2 + 4 + r * 0.3, 220 - r, z, grp, 24, 0, Math.PI / 2); pan.castShadow = false; cyl(1, 1, r * 1.3, copper, -W / 2 + 4, 236 - r * 0.3, z, grp, 8); });
    const rug = new T.Mesh(new T.PlaneGeometry(200, 80), new T.MeshStandardMaterial({ roughness: 1, map: canvasTex(256, (g, N) => { g.fillStyle = '#6b2f28'; g.fillRect(0, 0, N, N); const cs = ['#c9a25a', '#2e4a52', '#e8dcc0', '#8a3a2e']; for (let i = 0; i < 16; i++) { g.fillStyle = cs[i % 4]; g.fillRect(0, i * 16 + 4, N, i % 4 === 0 ? 6 : 2); } g.strokeStyle = '#e8dcc0'; g.lineWidth = 6; g.strokeRect(8, 8, N - 16, N - 16); }, [1, 1]) }));
    rug.rotation.x = -Math.PI / 2; rug.position.set(20, 0.3, -D / 2 + 115); rug.receiveShadow = true; grp.add(rug);
    if (!pro) homely(grp, W, D, Hh, bx0, bx1, bz, top, x, rx);
    // lights: daylight through the window, warm pendants over the bench, soft fill
    const sun = new T.DirectionalLight(col3([220, 232, 255]), 0.9); sun.position.set(-W * 1.6, 300, D * 0.3); sun.target.position.set(0, 60, -D * 0.2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = -W; sc.right = W; sc.top = 300; sc.bottom = -100; sc.near = 10; sc.far = 1200; sun.shadow.bias = -0.0005; sun.shadow.radius = 4; grp.add(sun, sun.target);
    const pend = [bx0 + bl * 0.2, bcx, bx0 + bl * 0.8];
    pend.forEach((px, i) => {
      rod(V(px, Hh, bz + 6), V(px, 212, bz + 6), 0.25, LM.black, grp);
      lathe(pro ? [[2, 0], [14, -12], [15, -13]] : [[2, 0], [7, -3], [12, -10], [13, -14]], pro ? LM.black : LM.brass, grp, px, 212, bz + 6, 28);
      const bulb = new T.Mesh(new T.CircleGeometry(12, 28), new T.MeshBasicMaterial({ color: col3([255, 236, 200]) })); bulb.rotation.x = Math.PI / 2; bulb.position.set(px, 199.5, bz + 6); grp.add(bulb);
      const sp = new T.SpotLight(col3([255, 226, 186]), 1.3, 0, 0.95, 0.6, 1.2); sp.position.set(px, 198, bz + 6); sp.target.position.set(px, top, bz + 10);
      if (i !== 1) { sp.castShadow = true; sp.shadow.mapSize.set(1024, 1024); sp.shadow.bias = -0.0006; sp.shadow.radius = 4; sp.shadow.camera.near = 20; sp.shadow.camera.far = 260; }
      grp.add(sp, sp.target);
    });
    grp.add(new T.HemisphereLight(col3([210, 220, 235]), col3([60, 58, 54]), 0.45));
    const fill = new T.PointLight(col3([255, 240, 220]), 0.35, 0, 0); fill.position.set(W * 0.4, 220, D * 0.9); grp.add(fill);
  }
  /* v0.83: things that change often (stock on the shelves, product jars, machine lights) live in their own small group,
     so starting a batch or selling no longer rebuilds the whole kitchen. Rebuilding it each time leaked GPU memory
     (shadow maps, materials, textures) and added or removed lights, which recompiles every shader: phones froze or crashed. */
  function buildLabDyn(G) {
    if (ldyn) { lscene.remove(ldyn); disposeDeep(ldyn); }
    const grp = ldyn = new T.Group(); lscene.add(grp);
    const { rx, shelfY, D, bx0, bl } = lGeo;
    const run = new Set((G.batches || []).flatMap(b => b.eq));
    for (const id in lLed) lLed[id].material = run.has(id) ? LM.led : LM.ledOff;
    const st = (G.stock || []).filter(i => i.g > 0);
    st.filter(i => !i.prod).slice(0, 8).forEach((it, k) => {
      const y = shelfY[Math.floor(k / 2)] + 0.7, x = rx - 21 + (k % 2) * 42, z = -D / 2 + 24;
      const cr = new T.Group(); cr.position.set(x, y, z); grp.add(cr);
      for (const [w, h, d, xx, zz] of [[38, 14, 1.4, 0, 15], [38, 14, 1.4, 0, -15], [1.4, 14, 30, 18.3, 0], [1.4, 14, 30, -18.3, 0], [38, 1.4, 30, 0, 0]]) lbox(w, h, d, LM.wood, xx, w === 38 && d === 30 ? 0.7 : 7, zz, cr);
      const c = produceColor(it), cm = [0, 0.12, 0.24].map(d => new T.MeshStandardMaterial({ color: col3(mix(c, [0, 0, 0], d)), roughness: 0.45 })); for (let i = 0; i < 14; i++) { const b = new T.Mesh(CRATE_GEO || (CRATE_GEO = new T.SphereGeometry(1, 10, 8)), cm[i % 3]); b.scale.setScalar(3.2 + hash(i, k) * 1.4); b.position.set(-14 + (i % 5) * 7, 11 + hash(i, 2) * 2, -9 + Math.floor(i / 5) * 8); b.castShadow = true; cr.add(b); }
    });
    st.filter(i => i.prod).slice(0, 14).forEach((it, k) => {
      const x = bx0 + 18 + k * Math.min(22, (bl * 0.85) / 14), z = -D / 2 + 13, y = 177.3, c = produceColor(it), tall = it.unit === 'mL';
      if (tall) { lathe([[0, 0], [3, 0], [3, 9], [1.2, 11], [1.2, 13]], LM.amber, grp, x, y, z); cyl(1.4, 1.4, 2, LM.black, x, y + 14, z, grp, 10); }
      else { lathe([[0, 0], [5, 0], [5, 12], [4.4, 13]], LM.glass, grp, x, y, z, 20); cyl(4.6, 4.6, 10, new T.MeshStandardMaterial({ color: col3(c), roughness: 0.5 }), x, y + 5.4, z, grp, 18); cyl(4.6, 4.6, 1.6, new T.MeshStandardMaterial({ color: col3([200, 160, 60]), metalness: 0.9, roughness: 0.3 }), x, y + 13.6, z, grp, 18); }
    });
  }
  function lab(G, W, H, dpr) {
    if (!lscene) labInit();
    const RW = 540, RD = 330, RH = 270;
    const key = Object.entries(G.procEq || {}).filter(e => e[1]).map(e => e[0] + (e[1] > 1 ? 'x' + e[1] : '')).sort().join(',');
    if (key !== lKey) { lKey = key; lDynKey = ''; buildLab(G, RW, RD, RH); lNeed = true; }
    const dk = [(G.batches || []).map(b => b.eq.join('+')).join(','), (G.stock || []).filter(i => i.g > 0).map(i => i.u).slice(0, 40).join(',')].join('|');
    if (dk !== lDynKey) { lDynKey = dk; buildLabDyn(G); lNeed = true; }
    const aspect = W / H, wide = aspect > 1.1, vf = wide ? 38 : 50, vfr = vf * Math.PI / 180, hf = 2 * Math.atan(Math.tan(vfr / 2) * aspect);
    const fitW = wide ? 500 : 290, dist = Math.min(900, Math.max((fitW / 2) / Math.tan(hf / 2), 120 / Math.tan(vfr / 2)));
    const yaw = wide ? 0.3 : 0.16, target = V(wide ? -20 : -50, wide ? 98 : 112, -RD / 2 + 80);
    const pos = V(target.x + Math.sin(yaw) * dist, 98 + dist * (wide ? 0.2 : 0.07), target.z + Math.cos(yaw) * dist);
    { const half = Math.max(1, dist - 60) * Math.tan(hf / 2), ext = RW / 2 - 25 - half; panShift('lab', target, pos, yaw, half, -ext - target.x, ext - target.x); }
    if (!lCam || !camOK(lCam)) lCam = { t: target.clone(), p: pos.clone() };
    if (lCam.t.distanceTo(target) + lCam.p.distanceTo(pos) > 0.3) { lCam.t.lerp(target, 0.2); lCam.p.lerp(pos, 0.2); lNeed = true; }
    const dims = [W, H, dpr].join('x'); if (dims !== lDims) { lDims = dims; lNeed = true; lCam = { t: target.clone(), p: pos.clone() }; }
    if (shadowMode !== 'lab') lNeed = true;
    if (lNeed && !rLost && !RR.getContext().isContextLost()) {
      lNeed = false; RR.shadowMap.needsUpdate = true; shadowMode = 'lab'; lab.fresh = (lab.fresh || 0) + 1;
      const Wp = Math.round(W * dpr), Hp = Math.round(H * dpr);
      RR.setPixelRatio(1); RR.setSize(Wp, Hp, false);
      rcam.aspect = aspect; rcam.fov = vf; rcam.near = 5; rcam.far = 4000; rcam.updateProjectionMatrix();
      rcam.position.copy(lCam.p); rcam.lookAt(lCam.t); rcam.updateMatrixWorld();
      RR.render(lscene, rcam);
      const anchors = {}; for (const id in lAnch) { const [x, y, z] = lAnch[id], v = V(x, y, z).project(rcam); anchors[id] = [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; }
      lab.anchors = anchors;
      rSway = true; rDims = ''; // the tent must redraw when we go back
    }
    return { canvas: RR.domElement, ver: 'l' + (lab.fresh || 0), anchors: lab.anchors || {} };
  }


  /* ---------- visits: other people's grow rooms as real 3D sets for cut scenes ----------
     visitOpen(host, { kind, plants: [{ p, S }] })  builds the set around the host's plant and starts a render loop
     visitShot(name)  'wide' | 'plant' | 'close' | 'low' | 'out' : a slow camera move, cut-scene style
     visitClose()  stops the loop and frees the set */
  let VR = null, vscene = null, vcam = null, vraf = 0, vst = null, venvRT = null;
  const vmat = (c, r, m, em, ei) => { const o = { color: col3(c), roughness: r == null ? 0.7 : r, metalness: m || 0 }; if (em) { o.emissive = col3(em); o.emissiveIntensity = ei == null ? 1 : ei; } return new T.MeshStandardMaterial(o); };
  const vplane = (w, h, mat, x, y, z, rx, ry, par) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, 0); m.receiveShadow = true; par.add(m); return m; };
  const vfloor = (w, d, mat, x, z, par) => vplane(w, d, mat, x || 0, 0, z || 0, -Math.PI / 2, 0, par);
  function vshadow(L, r, sz) { L.castShadow = true; L.shadow.mapSize.set(sz || 1024, sz || 1024); L.shadow.bias = -0.0005; L.shadow.normalBias = 0.5; L.shadow.radius = 4; if (L.isDirectionalLight) { const c = L.shadow.camera; c.left = -r; c.right = r; c.top = r; c.bottom = -r; c.near = 10; c.far = r * 8; } else { L.shadow.camera.near = 10; L.shadow.camera.far = r * 4; } }
  function noiseTex(base, amt, n, rep) { return canvasTex(256, (g, N) => { g.fillStyle = `rgb(${base.join(',')})`; g.fillRect(0, 0, N, N); for (let i = 0; i < (n || 5000); i++) { const k = (Math.random() - 0.5) * amt; g.fillStyle = `rgba(${k > 0 ? '255,255,255' : '0,0,0'},${Math.abs(k)})`; g.fillRect(Math.random() * N, Math.random() * N, 1 + Math.random() * 2, 1 + Math.random() * 2); } }, rep || [4, 4]); }
  function gradTex(stops, h) { const cv = document.createElement('canvas'); cv.width = 4; cv.height = h || 256; const g = cv.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, cv.height); stops.forEach(([o, c]) => gr.addColorStop(o, c)); g.fillStyle = gr; g.fillRect(0, 0, 4, cv.height); const t = new T.CanvasTexture(cv); t.encoding = T.sRGBEncoding; return t; }
  function windowsTex(lit) { return canvasTex(128, (g, N) => { g.fillStyle = '#000'; g.fillRect(0, 0, N, N); for (let y = 4; y < N; y += 10) for (let x = 3; x < N; x += 8) { if (Math.random() > lit) continue; const w = 200 + Math.random() * 55 | 0; g.fillStyle = Math.random() < 0.2 ? `rgb(${w * 0.7 | 0},${w * 0.85 | 0},${w})` : `rgb(${w},${w * 0.78 | 0},${w * 0.5 | 0})`; g.fillRect(x, y, 5, 6); } }); }
  function screenTex(col) { return canvasTex(256, (g, N) => { g.fillStyle = '#021014'; g.fillRect(0, 0, N, N); g.strokeStyle = col; g.globalAlpha = 0.9; g.lineWidth = 2; for (let k = 0; k < 3; k++) { g.beginPath(); for (let x = 0; x <= N; x += 8) { const y = N * (0.25 + k * 0.25) + Math.sin(x * 0.05 + k * 2) * 14 + (Math.random() - 0.5) * 8; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); } g.globalAlpha = 0.35; for (let x = 0; x < N; x += 32) g.fillRect(x, 0, 1, N); for (let y = 0; y < N; y += 32) g.fillRect(0, y, N, 1); g.globalAlpha = 1; g.fillStyle = col; g.font = 'bold 22px monospace'; g.fillText('RH 58%  24.1C', 12, 26); }); }
  function clayPot(p) {
    const grp = new T.Group(), H = SIM.potH(p), R = Math.max(10, H * 0.66);
    const pts = [[R * 0.72, 0], [R * 0.74, 0.6], [R * 0.98, H - 5], [R * 1.08, H - 4.6], [R * 1.1, H], [R * 0.98, H], [R * 0.95, H - 3]].map(([r, y]) => new T.Vector2(r, y));
    const m = new T.Mesh(new T.LatheGeometry(pts, 48), new T.MeshStandardMaterial({ map: noiseTex([176, 92, 60], 0.18, 6000, [3, 1]), roughness: 0.85, side: T.DoubleSide })); m.castShadow = m.receiveShadow = true; grp.add(m);
    const s = new T.Mesh(new T.CircleGeometry(R * 0.95, 40), new T.MeshStandardMaterial({ map: soilTex(), roughness: 1 })); s.rotation.x = -Math.PI / 2; s.position.y = H - 2.4; s.receiveShadow = true; grp.add(s);
    return grp;
  }
  function vfan(par, x, y, z, ry, r) {
    const f = new T.Group(); f.position.set(x, y, z); f.rotation.y = ry || 0; par.add(f); const wm = vmat([210, 212, 214], 0.45);
    f.add(new T.Mesh(new T.TorusGeometry(r, 0.6, 6, 32), wm)); for (let i = 1; i < 5; i++) { const g = new T.Mesh(new T.TorusGeometry(r * i / 5, 0.25, 4, 28), wm); g.position.z = 2; f.add(g); }
    const bl = new T.Group(); for (let i = 0; i < 3; i++) { const b = new T.Mesh(new T.CircleGeometry(r * 0.5, 12, 0, 1.1), vmat([190, 192, 196], 0.4)); b.material.side = T.DoubleSide; b.rotation.z = i * TAU / 3; bl.add(b); } f.add(bl); f.userData.spin = bl;
    return f;
  }
  // the sets: each returns where the host's plant stands, extra plant spots, lights and the establishing move
  const SETS = {
    balcony(g, top) { // Jun: a city balcony at golden hour
      vscene.background = gradTex([[0, '#1d2b4f'], [0.45, '#6b6a8f'], [0.75, '#f19a6b'], [1, '#ffd6a0']]); vscene.fog = new T.Fog(0x9a8aa8, 2500, 11000);
      vfloor(560, 300, new T.MeshStandardMaterial({ map: paverTex(), roughness: 0.8 }), 0, -40, g);
      const glass = new T.MeshStandardMaterial({ color: col3([180, 210, 220]), transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.5, depthWrite: false });
      vplane(560, 105, glass, 0, 52, -150, 0, 0, g).receiveShadow = false; box(560, 4, 7, vmat([150, 154, 158], 0.3, 0.85), 0, 106, -150, g);
      vplane(300, 105, glass, 280, 52, 0, 0, -Math.PI / 2, g).receiveShadow = false; box(4, 4, 300, vmat([150, 154, 158], 0.3, 0.85), 280, 106, 0, g);
      for (let x = -270; x <= 270; x += 90) box(2.5, 105, 2.5, vmat([140, 144, 148], 0.35, 0.8), x, 52, -150, g);
      vplane(300, 320, vmat([196, 186, 170], 0.9), -280, 160, -10, 0, Math.PI / 2, g); // divider wall to the neighbour
      // planter box along the rail with herbs
      const wood = new T.MeshStandardMaterial({ map: plankTex(), roughness: 0.75 }); box(300, 36, 34, wood, -40, 18, -125, g);
      const soil = new T.MeshStandardMaterial({ map: soilTex(), roughness: 1 }); vplane(292, 28, soil, -40, 34.5, -125, -Math.PI / 2, 0, g);
      // the skyline beyond
      const bm = new T.MeshStandardMaterial({ color: col3([40, 42, 58]), roughness: 0.9, emissiveMap: windowsTex(0.4), emissive: col3([255, 214, 160]), emissiveIntensity: 0.75 });
      for (let i = 0; i < 60; i++) { const w = 300 + Math.random() * 700, h = 1500 + Math.random() * 5000, x = (Math.random() - 0.5) * 16000, z = -3500 - Math.random() * 6000; const m = new T.Mesh(new T.BoxGeometry(w, h, w), bm.clone()); m.material.emissiveMap = bm.emissiveMap.clone(); m.material.emissiveMap.needsUpdate = true; m.material.emissiveMap.repeat.set(w / 700, h / 900); m.position.set(x, h / 2 - 4200, z); g.add(m); }
      const sun = new T.DirectionalLight(col3([255, 186, 120]), 2.6); sun.position.set(-500, 260, -700); vshadow(sun, 420, 2048); g.add(sun, sun.target);
      g.add(new T.HemisphereLight(col3([150, 170, 230]), col3([120, 90, 70]), 0.55));
      const door = new T.PointLight(col3([255, 200, 140]), 0.6, 900, 1.5); door.position.set(-60, 160, 320); g.add(door);
      return { base: 0, pot: 'clay', extras: [[-150, 34, -125, Math.min(1, 40 / Math.max(18, top))], [-60, 34, -125, Math.min(.95, 36 / Math.max(18, top))], [40, 34, -125, Math.min(1, 42 / Math.max(18, top))], [-170, 0, 30, Math.max(.7, Math.min(1.3, 70 / Math.max(18, top))), 'clay'], [150, 0, -60, Math.max(.62, Math.min(1.2, 62 / Math.max(18, top))), 'clay']], wind: 1.5,
        wide: [V(-200, 175, 360), V(0, 70, -80), V(130, 150, 320), V(0, 80, -50)], motes: [255, 210, 160], label: 'Balcony · 14th floor' };
    },
    shelf(g, top) { // Priya: a spare room full of chilies on wire shelving
      vscene.background = new T.Color(0x0b0a0c); vscene.fog = null;
      vfloor(460, 340, new T.MeshStandardMaterial({ map: plankTex(), roughness: 0.6 }), 0, -30, g);
      const paint = vmat([118, 110, 104], 0.92); vplane(460, 300, paint, 0, 150, -200, 0, 0, g); vplane(340, 300, paint, -230, 150, -30, 0, Math.PI / 2, g); vplane(340, 300, paint, 230, 150, -30, 0, -Math.PI / 2, g);
      const chrome = vmat([200, 204, 208], 0.25, 0.9);
      const rx = -135, rz = -165; for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(1, 1, 185, chrome, rx + sx * 60, 92, rz + sz * 22, g, 8);
      const shelfY = [12, 72, 132, 184]; const ex = [];
      shelfY.forEach((y, i) => { box(122, 1.5, 46, chrome, rx, y, rz, g); for (let k = -5; k <= 5; k++) box(0.5, 2, 46, chrome, rx + k * 11, y + 1, rz, g);
        if (i < 3) { const ly = shelfY[i + 1] - 2; box(110, 1.2, 5, vmat([30, 30, 30], 0.4, 0, [255, 214, 236], 2.2), rx, ly, rz, g); const pl = new T.PointLight(col3([255, 220, 240]), 0.45, 120, 2); pl.position.set(rx, ly - 6, rz + 10); g.add(pl);
          for (let k = -1; k <= 1; k++) ex.push([rx + k * 38, y + 1, rz, Math.min(1.1, 46 / Math.max(18, top)) * (0.9 + Math.random() * 0.2)]); } });
      const bc = [[200, 30, 20], [240, 110, 20], [60, 120, 40], [150, 20, 30], [250, 170, 30]]; for (let k = 0; k < 9; k++) { const c = bc[k % 5]; cyl(2.6, 2.6, 13, vmat(c, 0.15, 0.1), rx - 50 + k * 12, 191, rz + (k % 2 ? 6 : -4), g, 12); cyl(1.4, 1.4, 4, vmat([20, 20, 20], 0.5), rx - 50 + k * 12, 199.5, rz + (k % 2 ? 6 : -4), g, 8); }
      // bar light over the main plant
      const fy = Math.min(250, top + 45); box(90, 2.5, 34, vmat([150, 154, 158], 0.3, 0.85), 0, fy, 0, g); box(86, 0.5, 30, vmat([240, 230, 230], 0.4, 0, [255, 236, 245], 2.4), 0, fy - 1.4, 0, g);
      for (const sx of [-30, 30]) rod(V(sx, fy + 1, 0), V(sx, 300, 0), 0.2, vmat([20, 20, 20], 0.5), g);
      const sp = new T.SpotLight(col3([255, 240, 245]), 3.2, 0, 1.0, 0.7, 0); sp.position.set(0, fy - 2, 0); sp.target.position.set(0, 0, 0); vshadow(sp, fy); g.add(sp, sp.target);
      vplane(90, 120, vmat([10, 20, 40], 0.4, 0, [30, 50, 110], 0.6), 120, 170, -199, 0, 0, g); for (let k = 0; k < 10; k++) box(92, 1.2, 1.5, vmat([200, 200, 196], 0.6), 120, 115 + k * 12, -197, g);
      vfan(g, 170, 140, -60, -0.9, 16); cyl(1.2, 1.2, 130, vmat([30, 30, 30], 0.5), 170, 65, -63, g, 8); cyl(14, 14, 2, vmat([30, 30, 30], 0.5), 170, 1, -63, g, 20);
      g.add(new T.HemisphereLight(col3([160, 150, 170]), col3([40, 30, 25]), 0.25));
      return { base: 0, pot: 'fabric', extras: ex, wind: 0.9, wide: [V(220, 170, 330), V(-50, 90, -80), V(70, 150, 300), V(-30, 80, -50)], motes: [255, 225, 240], label: 'Spare room · chili lab' };
    },
    closet(g, top) { // Sam: a small tent in a bedroom at night
      vscene.background = new T.Color(0x05060a); vscene.fog = null;
      vfloor(500, 360, vmat([62, 66, 80], 1), 0, -20, g);
      const paint = vmat([46, 50, 66], 0.95); vplane(500, 300, paint, 0, 150, -180, 0, 0, g); vplane(360, 300, paint, -250, 150, 0, 0, Math.PI / 2, g); vplane(360, 300, paint, 250, 150, 0, 0, -Math.PI / 2, g);
      const tw = 100, th = Math.max(170, top + 60), my = new T.MeshStandardMaterial({ color: col3([214, 218, 222]), metalness: 0.75, roughness: 0.32 }), shell = vmat([22, 23, 25], 0.9);
      vplane(tw, th, my, 0, th / 2, -tw / 2, 0, 0, g); vplane(tw, th, my, -tw / 2, th / 2, 0, 0, Math.PI / 2, g); vplane(tw, th, my, tw / 2, th / 2, 0, 0, -Math.PI / 2, g); vplane(tw, tw, my, 0, th, 0, Math.PI / 2, 0, g);
      vplane(tw + 2, th + 2, shell, 0, th / 2, -tw / 2 - 1, 0, Math.PI, g); vplane(tw + 2, th + 2, shell, -tw / 2 - 1, th / 2, 0, 0, -Math.PI / 2, g); vplane(tw + 2, th + 2, shell, tw / 2 + 1, th / 2, 0, 0, Math.PI / 2, g); vplane(tw + 2, tw + 2, shell, 0, th + 1, 0, -Math.PI / 2, 0, g);
      box(tw, 3, tw, vmat([20, 20, 22], 0.6), 0, 1.5, 0, g); cyl(5, 5, tw * 0.9, shell, 0, th - 4, tw / 2 + 4, g, 14, 0, Math.PI / 2); box(5, th, 2, shell, -tw / 2 - 2, th / 2, tw / 2 + 1, g); box(5, th, 2, shell, tw / 2 + 2, th / 2, tw / 2 + 1, g);
      const ly = th - 14; box(52, 2, 52, vmat([150, 154, 158], 0.3, 0.85), 0, ly, 0, g); box(50, 0.4, 50, vmat([240, 236, 226], 0.4, 0, [255, 244, 225], 2.6), 0, ly - 1.2, 0, g);
      const sp = new T.SpotLight(col3([255, 244, 228]), 3.4, 0, 0.95, 0.6, 0); sp.position.set(0, ly - 2, 0); sp.target.position.set(0, 0, 0); vshadow(sp, ly); g.add(sp, sp.target);
      const glow = new T.PointLight(col3([255, 240, 220]), 0.5, 400, 1.6); glow.position.set(0, th * 0.5, tw * 0.7); g.add(glow);
      // bed, desk, monitor, posters, LED strip
      box(110, 40, 200, vmat([40, 40, 46], 0.8), -180, 20, -60, g); box(108, 12, 150, vmat([70, 78, 110], 0.95), -180, 46, -30, g); box(60, 14, 36, vmat([200, 200, 205], 0.95), -180, 47, -140, g);
      box(120, 4, 60, vmat([30, 28, 26], 0.6), 170, 74, -140, g); for (const sx of [-55, 55]) box(4, 74, 56, vmat([24, 24, 26], 0.6), 170 + sx, 37, -140, g);
      box(66, 38, 2, vmat([10, 10, 12], 0.3), 170, 102, -160, g); vplane(62, 34, new T.MeshBasicMaterial({ map: screenTex('#5cc6ff') }), 170, 102, -158.9, 0, 0, g).receiveShadow = false;
      const mon = new T.PointLight(col3([90, 170, 255]), 0.5, 260, 2); mon.position.set(170, 105, -120); g.add(mon);
      box(320, 1.2, 1.5, vmat([10, 10, 10], 0.5, 0, [183, 139, 255], 3), 60, 250, -179, g); const strip = new T.PointLight(col3([183, 139, 255]), 0.5, 500, 1.8); strip.position.set(60, 240, -150); g.add(strip);
      [[-120, 180, '#ff3d5e'], [110, 200, '#3ff3ff']].forEach(([x, y, c]) => vplane(56, 76, new T.MeshStandardMaterial({ map: canvasTex(128, (q, N) => { const gr = q.createLinearGradient(0, 0, N, N); gr.addColorStop(0, c); gr.addColorStop(1, '#111'); q.fillStyle = gr; q.fillRect(0, 0, N, N); q.fillStyle = 'rgba(255,255,255,.8)'; q.font = 'bold 18px sans-serif'; q.fillText('GROW', 10, N - 14); }), roughness: 0.6 }), x, y, -179, 0, 0, g));
      g.add(new T.HemisphereLight(col3([70, 80, 130]), col3([15, 12, 20]), 0.18));
      return { base: 3, pot: 'fabric', extras: [], wind: 0.6, wide: [V(-170, 150, 330), V(0, 85, -20), V(110, 130, 290), V(0, 90, 0)], motes: [255, 240, 220], label: 'Bedroom · closet tent' };
    },
    facility(g, top) { // Mara: a clean research room with rolling benches
      vscene.background = new T.Color(0xe8eef0); vscene.fog = new T.Fog(0xdfe8ea, 700, 1800);
      vfloor(1300, 1000, new T.MeshStandardMaterial({ color: col3([150, 156, 158]), roughness: 0.22, metalness: 0.15, envMapIntensity: 1.1 }), 0, -250, g);
      const wh = vmat([232, 236, 236], 0.85), ch = Math.max(360, top + 200);
      vplane(1300, ch, wh, 0, ch / 2, -700, 0, 0, g); vplane(1000, ch, wh, -620, ch / 2, -250, 0, Math.PI / 2, g); vplane(1000, ch, wh, 620, ch / 2, -250, 0, -Math.PI / 2, g); vplane(1300, 1000, wh, 0, ch, -250, Math.PI / 2, 0, g);
      vplane(500, 110, new T.MeshBasicMaterial({ color: col3([170, 230, 230]) }), -200, 170, -699, 0, 0, g); box(500, 4, 4, vmat([60, 64, 68], 0.4, 0.6), -200, 225, -697, g); box(500, 4, 4, vmat([60, 64, 68], 0.4, 0.6), -200, 115, -697, g);
      box(90, 56, 3, vmat([20, 24, 28], 0.3, 0.4), 250, 150, -697, g); vplane(84, 50, new T.MeshBasicMaterial({ map: screenTex('#38ffb0') }), 250, 150, -695.4, 0, 0, g).receiveShadow = false;
      cyl(22, 22, 1200, vmat([200, 204, 206], 0.35, 0.8), 0, ch - 40, -560, g, 24, 0, Math.PI / 2);
      const metal = vmat([170, 176, 180], 0.35, 0.8), ex = [], by = 80;
      for (const bx of [-230, 0, 230]) { box(150, 6, 340, metal, bx, by - 3, -150, g); for (const sx of [-68, 68]) for (const sz of [-160, 160]) box(4, by - 6, 4, metal, bx + sx, (by - 6) / 2, -150 + sz, g);
        const fy = Math.min(ch - 20, by + top + 50); box(120, 3, 300, vmat([60, 64, 68], 0.4, 0.6), bx, fy + 2, -150, g); box(116, 0.5, 296, vmat([240, 240, 240], 0.4, 0, [255, 250, 245], 2.2), bx, fy, -150, g);
        const sp = new T.SpotLight(col3([255, 250, 246]), bx === 0 ? 2.6 : 1.8, 0, 1.1, 0.8, 0); sp.position.set(bx, fy - 2, bx === 0 ? -20 : -150); sp.target.position.set(bx, 0, bx === 0 ? -20 : -150); if (bx === 0) vshadow(sp, fy + 50); g.add(sp, sp.target);
        for (let z = 0; z >= -280; z -= 70) if (!(bx === 0 && z === 0)) ex.push([bx, by, z, 0.82 + Math.random() * 0.24]); }
      g.add(new T.HemisphereLight(col3([240, 248, 255]), col3([120, 126, 130]), 0.7));
      return { base: by, pot: 'fabric', extras: ex, wind: 0.8, wide: [V(-300, 280, 460), V(0, 120, -170), V(200, 230, 400), V(0, 130, -110)], motes: [230, 250, 255], label: 'Research room · bench B' };
    },
    window(g, top) { // Ines: a bright apartment, one tree by a big window
      vscene.background = new T.Color(0xcfd8de); vscene.fog = null;
      vfloor(640, 440, new T.MeshStandardMaterial({ map: plankTex(), roughness: 0.55 }), 0, -40, g);
      const wall = vmat([226, 220, 210], 0.92), wy0 = 50, wy1 = 270, ww = 320;
      vplane(640, wy0, wall, 0, wy0 / 2, -200, 0, 0, g); vplane(640, 320 - wy1, wall, 0, (320 + wy1) / 2, -200, 0, 0, g); vplane((640 - ww) / 2, wy1 - wy0, wall, -(ww / 2 + (640 - ww) / 4), (wy0 + wy1) / 2, -200, 0, 0, g); vplane((640 - ww) / 2, wy1 - wy0, wall, ww / 2 + (640 - ww) / 4, (wy0 + wy1) / 2, -200, 0, 0, g);
      vplane(440, 320, wall, -320, 160, -20, 0, Math.PI / 2, g); vplane(440, 320, wall, 320, 160, -20, 0, -Math.PI / 2, g);
      const view = canvasTex(256, (q, N) => { const gr = q.createLinearGradient(0, 0, 0, N); gr.addColorStop(0, '#9cc8ec'); gr.addColorStop(0.6, '#dcecf6'); gr.addColorStop(1, '#f4f2ea'); q.fillStyle = gr; q.fillRect(0, 0, N, N); for (let i = 0; i < 40; i++) { const x = Math.random() * N, r = 14 + Math.random() * 26; q.fillStyle = `rgba(${70 + Math.random() * 30 | 0},${110 + Math.random() * 40 | 0},${60 + Math.random() * 20 | 0},.85)`; q.beginPath(); q.arc(x, N * 0.78 + Math.random() * 20, r, 0, 7); q.fill(); } });
      view.wrapS = view.wrapT = T.ClampToEdgeWrapping; view.repeat.set(1, 1); vplane(ww + 40, wy1 - wy0 + 40, new T.MeshBasicMaterial({ map: view }), 0, (wy0 + wy1) / 2, -240, 0, 0, g).receiveShadow = false;
      const fr = vmat([244, 244, 240], 0.5); box(ww + 8, 6, 12, fr, 0, wy0, -198, g); box(ww + 8, 6, 12, fr, 0, wy1, -198, g); for (const x of [-ww / 2, 0, ww / 2]) box(6, wy1 - wy0, 12, fr, x, (wy0 + wy1) / 2, -198, g);
      const sheer = new T.MeshStandardMaterial({ color: col3([250, 248, 244]), transparent: true, opacity: 0.6, roughness: 0.9, side: T.DoubleSide, depthWrite: false });
      for (const sx of [-1, 1]) { const cg = new T.PlaneGeometry(90, 290, 40, 1), P = cg.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, Math.sin(P.getX(i) * 0.28) * 4); cg.computeVertexNormals(); const c = new T.Mesh(cg, sheer); c.position.set(sx * (ww / 2 + 30), 150, -188); g.add(c); }
      box(ww + 120, 2, 2, vmat([60, 60, 60], 0.4, 0.7), 0, 296, -186, g);
      const sun = new T.DirectionalLight(col3([255, 246, 228]), 2.8); sun.position.set(-160, 380, -700); sun.target.position.set(0, 0, 0); vshadow(sun, 300, 2048); g.add(sun, sun.target);
      g.add(new T.HemisphereLight(col3([220, 232, 245]), col3([150, 120, 90]), 0.75));
      const fill = new T.PointLight(col3([255, 236, 214]), 0.35, 900, 1.2); fill.position.set(120, 200, 300); g.add(fill);
      vplane(240, 170, vmat([200, 186, 160], 1), 0, 0.3, 0, -Math.PI / 2, 0, g);
      const fab = vmat([74, 112, 116], 0.95); box(96, 42, 210, fab, -230, 21, 40, g); box(24, 50, 210, fab, -270, 60, 40, g); box(96, 22, 20, fab, -230, 52, -55, g); box(96, 22, 20, fab, -230, 52, 135, g);
      box(50, 52, 50, vmat([90, 64, 44], 0.6), 190, 26, -60, g); box(30, 6, 22, vmat([150, 40, 40], 0.7), 186, 55, -60, g); box(28, 5, 20, vmat([40, 70, 120], 0.7), 188, 60, -58, g); cyl(4, 3.6, 10, vmat([240, 240, 236], 0.3), 200, 57, -48, g, 16);
      return { base: 0, pot: 'clay', extras: [], wind: 0.5, wide: [V(230, 150, 360), V(-20, 100, -90), V(-70, 140, 330), V(0, 105, -60)], motes: [255, 246, 220], label: 'Apartment · south window' };
    },
    warehouse(g, top) { // Dex: a dark warehouse, rows of plants under hard light
      vscene.background = new T.Color(0x040405); vscene.fog = new T.FogExp2(0x0a0808, 0.0011);
      vfloor(1700, 1300, new T.MeshStandardMaterial({ map: noiseTex([70, 70, 72], 0.25, 9000, [8, 6]), roughness: 0.7, metalness: 0.1 }), 0, -350, g);
      const corr = canvasTex(256, (q, N) => { for (let x = 0; x < N; x += 16) { const gr = q.createLinearGradient(x, 0, x + 16, 0); gr.addColorStop(0, '#2a2b2e'); gr.addColorStop(0.5, '#4a4c50'); gr.addColorStop(1, '#232427'); q.fillStyle = gr; q.fillRect(x, 0, 16, N); } }, [20, 2]);
      const wm = new T.MeshStandardMaterial({ map: corr, roughness: 0.6, metalness: 0.5 }); vplane(1700, 700, wm, 0, 350, -1000, 0, 0, g); vplane(1300, 700, wm, -850, 350, -350, 0, Math.PI / 2, g); vplane(1300, 700, wm, 850, 350, -350, 0, -Math.PI / 2, g);
      for (let z = -950; z <= 200; z += 230) box(1700, 10, 10, vmat([40, 40, 44], 0.5, 0.7), 0, 560, z, g);
      box(1500, 3, 3, vmat([10, 10, 10], 0.5, 0, [255, 61, 94], 3.2), 0, 60, -995, g); const red = new T.PointLight(col3([255, 61, 94]), 0.9, 900, 1.6); red.position.set(0, 80, -900); g.add(red);
      vfan(g, -840, 260, -300, Math.PI / 2, 60).userData.big = true; vfan(g, 840, 260, -500, -Math.PI / 2, 60);
      const ex = [];
      for (const rx of [-280, 0, 280]) { const fy = Math.min(520, top + 60); box(110, 4, 640, vmat([40, 42, 46], 0.4, 0.6), rx, fy + 3, -280, g); box(104, 0.5, 630, vmat([250, 240, 220], 0.4, 0, [255, 236, 200], 2.6), rx, fy, -280, g);
        const sp = new T.SpotLight(col3([255, 236, 210]), rx === 0 ? 3.4 : 2.4, 0, 1.15, 0.7, 0); sp.position.set(rx, fy - 2, rx === 0 ? -40 : -260); sp.target.position.set(rx, 0, rx === 0 ? -40 : -260); if (rx === 0) vshadow(sp, fy + 60); g.add(sp, sp.target);
        for (let z = 0; z >= -560; z -= 95) if (!(rx === 0 && z === 0)) ex.push([rx + (Math.random() - 0.5) * 8, 0, z, 0.86 + Math.random() * 0.22]); }
      g.add(new T.HemisphereLight(col3([90, 80, 80]), col3([10, 8, 8]), 0.2));
      return { base: 0, pot: 'fabric', extras: ex, wind: 1.2, wide: [V(-340, 300, 480), V(0, 100, -300), V(220, 230, 400), V(0, 110, -200)], motes: [255, 220, 200], label: 'Warehouse · unit 7' };
    },
  };
  function vclear() { if (!vscene) return; while (vscene.children.length) { const o = vscene.children.pop(); o.traverse(m => { if (m.geometry) m.geometry.dispose(); if (m.material) { const ms = Array.isArray(m.material) ? m.material : [m.material]; ms.forEach(q => { if (q.map) q.map.dispose(); if (q.emissiveMap) q.emissiveMap.dispose(); q.dispose(); }); } if (m.isLight && m.shadow && m.shadow.map) m.shadow.map.dispose(); }); } vscene.background = null; vscene.fog = null; }
  function visitOpen(host, spec) {
    if (VR && VR.getContext().isContextLost()) { try { VR.dispose(); } catch (e) { } VR = null; }
    if (!VR) {
      try { VR = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' }); } catch (e) { return false; }
      setupRenderer(VR); VR.setClearColor(0x000000, 1); VR.toneMappingExposure = 1.0;
      vscene = new T.Scene(); vcam = new T.PerspectiveCamera(40, 1, 2, 9000);
      const es = new T.Scene(); es.add(new T.Mesh(new T.BoxGeometry(10, 6, 10), new T.MeshBasicMaterial({ color: 0x3a3d40, side: T.BackSide })));
      const pn = new T.Mesh(new T.PlaneGeometry(5, 3), new T.MeshBasicMaterial({ color: 0xfff4e6, side: T.DoubleSide })); pn.position.y = 2.9; pn.rotation.x = Math.PI / 2; es.add(pn);
      const pm = new T.PMREMGenerator(VR); venvRT = pm.fromScene(es, 0.03); pm.dispose();
    }
    vclear(); vscene.environment = venvRT.texture;
    const set = SETS[spec.kind] || SETS.closet, P = spec.plants[0];
    const g = new T.Group(); vscene.add(g);
    const tall = SIM.potH(P.p) + P.p.height;
    const L = set(g, tall + (set === SETS.facility ? 80 : 0));
    const potOf = (kind) => { const o = new T.Group(); o.add(kind === 'clay' ? clayPot(P.p) : potFor(P.p)); o.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; } }); return o; };
    const pk = clamp((P.p.height + 25) / 110, 0.5, 1); // small plants get a smaller pot so the plant reads first
    const place = (grp, x, y, z, s, ry, kind) => { const w = new T.Group(); const pot = potOf(kind || L.pot); pot.scale.multiplyScalar(pk); w.add(pot); grp.position.y = SIM.potH(P.p) * pk + (P.p.mk === 'hydro' ? 1 : -1.5); w.add(grp); w.position.set(x, y, z); w.scale.setScalar(s); w.rotation.y = ry; g.add(w); return w; };
    const main = build(P.p, P.S, { hi: true });
    main.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; } if (m.isPoints) { m.material.size = 1.4; m.material.sizeAttenuation = false; } });
    const mw = place(main, 0, L.base, 0, 1, 0.3);
    if (L.extras.length) {
      const lo = build(P.p, P.S, { hi: false }); lo.traverse(m => { if (m.isMesh) { m.castShadow = false; m.receiveShadow = true; } if (m.isPoints) m.visible = false; });
      L.extras.forEach(([x, y, z, s, kind], i) => place(i ? lo.clone() : lo, x, y, z, s, hash(i, 77) * TAU, kind));
    }
    // dust drifting in the light
    const N = 320, pos = new Float32Array(N * 3); for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 300; pos[i * 3 + 1] = Math.random() * 240; pos[i * 3 + 2] = (Math.random() - 0.5) * 300; }
    const mg = new T.BufferGeometry(); mg.setAttribute('position', new T.BufferAttribute(pos, 3));
    const motes = new T.Points(mg, new T.PointsMaterial({ color: col3(L.motes), size: 0.9, transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false })); motes.position.y = L.base; g.add(motes);
    g.updateMatrixWorld(true); const bb = new T.Box3().setFromObject(mw), bp = new T.Box3().setFromObject(main), c = bb.getCenter(new T.Vector3()), r = Math.max(45, bb.getSize(new T.Vector3()).length() * 0.5);
    vst = { host, L, g, motes, mw, c, pc: bp.getCenter(new T.Vector3()), r, top: bp.max.y, cur: null, t0: 0, dur: 9000, every: 33, lastR: 0, slow: 0, fans: [] };
    g.traverse(o => { if (o.userData && o.userData.spin) vst.fans.push(o.userData.spin); });
    host.appendChild(VR.domElement); VR.domElement.style.cssText = 'width:100%;height:100%;display:block';
    visitShot('wide');
    const loop = (t) => { vraf = requestAnimationFrame(loop); if (!vst || t - vst.lastR < vst.every) return; vst.lastR = t; vstep(t); };
    cancelAnimationFrame(vraf); vraf = requestAnimationFrame(loop);
    return { label: L.label };
  }
  function visitShot(name) {
    const s = vst; if (!s) return; const { r, top } = s, c = s.pc, Wd = s.L.wide;
    const orb = (yaw, pitch, dist, ty) => ({ p: V(c.x + Math.sin(yaw) * Math.cos(pitch) * dist, ty + Math.sin(pitch) * dist, c.z + Math.cos(yaw) * Math.cos(pitch) * dist), t: V(c.x, ty, c.z) });
    const ty = Math.max(lerp(s.c.y, c.y, 0.6), s.L.base + 30);
    const sh = {
      wide: [{ p: Wd[0], t: Wd[1] }, { p: Wd[2], t: Wd[3] }],
      plant: [orb(-0.4, 0.14, r * 2.6, ty), orb(0.3, 0.2, r * 2.3, ty)],
      close: [orb(0.35, 0.42, r * 1.2, top - r * 0.28), orb(-0.05, 0.3, r * 0.92, top - r * 0.22)],
      low: [orb(-0.6, 0.04, r * 2.1, ty * 0.9), orb(-0.25, 0.08, r * 1.9, ty)],
      out: [orb(0.1, 0.3, r * 1.2, top - r * 0.3), { p: Wd[2], t: Wd[3] }],
    }[name] || null;
    if (!sh) return;
    s.cur = sh; s.t0 = performance.now(); s.dur = name === 'out' ? 6000 : 9000;
  }
  function vstep(t) {
    const s = vst, el = VR.domElement, w = s.host.clientWidth || innerWidth, h = s.host.clientHeight || innerHeight;
    const dpr = s.slow > 2 ? 1 : Math.min(1.6, devicePixelRatio || 1);
    if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) { VR.setPixelRatio(dpr); VR.setSize(w, h, false); vcam.aspect = w / h; vcam.fov = w / h < 0.8 ? 52 : 40; vcam.updateProjectionMatrix(); }
    const k = clamp((t - s.t0) / s.dur, 0, 1), e = k * k * (3 - 2 * k), [A, B] = s.cur;
    const pp = A.p.clone().lerp(B.p, e), tt = A.t.clone().lerp(B.t, e);
    // portrait screens: pull back so the plant still fits the narrow frame
    if (w / h < 0.8) { const d = pp.clone().sub(tt); pp.copy(tt).addScaledVector(d, 1 + (0.8 - w / h) * 0.9); }
    pp.x += Math.sin(t * 0.00051) * 1.2; pp.y += Math.sin(t * 0.00073) * 0.8; // a hand-held drift
    vcam.position.copy(pp); vcam.lookAt(tt);
    WIND.t.value = t / 1000; WIND.amp.value = s.L.wind;
    s.motes.rotation.y = t * 0.00002; s.motes.position.x = Math.sin(t * 0.00009) * 10;
    for (const f of s.fans) f.rotation.z = t * 0.012;
    const t0 = performance.now(); VR.render(vscene, vcam); const dt = performance.now() - t0;
    if (dt > 28) { s.slow++; s.every = 50; } else if (s.slow > 0 && dt < 10) s.slow = Math.max(0, s.slow - 0.05);
  }
  function visitClose() { cancelAnimationFrame(vraf); vst = null; if (VR && VR.domElement.parentNode) VR.domElement.parentNode.removeChild(VR.domElement); if (VR) { try { VR.setSize(1, 1, false); VR.renderLists.dispose(); } catch (e) { } } vclear(); }

  const memInfo = () => ({ R: R && Object.assign({}, R.info.memory), RR: RR && Object.assign({}, RR.info.memory, { prog: RR.info.programs ? RR.info.programs.length : 0 }), IR: IR && Object.assign({}, IR.info.memory), VR: VR && Object.assign({}, VR.info.memory) });
  const loseCtx = () => { const x = RR && RR.getContext().getExtension('WEBGL_lose_context'); if (x) x.loseContext(); return !!x; };
  // where each main stem of an untouched plant goes from paired to single branches: kept when hand training starts, so the first leaf or cut never rearranges the plant
  function altOf(p) { const alt = {}; try { build(Object.assign({}, p, { train: Object.assign({}, p.train, { hand: null }) }), SIM.species(p.sp), { skel: true, alt }); } catch (e) { return null; } return alt; }
  window.PLANT3D = { ok: true, altOf, inspectLook, lookHeavy: LOWMEM, _bract: foldHi, _mem: () => RR ? Object.assign({ programs: (RR.info.programs || []).length }, RR.info.memory) : null, _comp: { compGeo, clumpGeo, clumpMat }, _stat: STAT, _pod: { shape: podShape, calA: () => 40, renderTo: podRender, podSpec, podGeo, podCol, podLoose, podPreview: podLoose, skinTex, stripeTex, hi: v => { HI = !!v; } }, memInfo, lodStat, loseCtx, panBy, sprite, build, room, lab, inspectOpen, inspectUpdate, inspectClose, inspectHome, inspectBox, inspectTrack, inspectShift, inspectPicked, inspectScan, inspectView, inspectFruit, filmOpen, filmLoad, filmFrame, filmClose, filmCanvas: () => IR && IR.domElement, visitOpen, visitShot, visitClose, handInfo, inspectHand, inspectHandBusy, inspectHandCancel, _hand: () => state && state.hand && { job: !!state.job, marks: state.hand.marks.map(m => ({ id: m.q.id, s: m.s, tie: m.tie, at: scr(m.P) })), stem: (id, u) => { const q = state.hand.sh.find(x => x.id === id); return q && scr(q.c.getPointAt(u)); }, ids: state.hand.sh.map(q => q.id), ms: lightMs } };
})();

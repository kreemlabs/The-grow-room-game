/* Mini-games for the processing room. Every machine has a hands-on game drawn on a canvas and played by
 * touch or mouse: no quiz questions. The score (0..1) sets batch quality (0.5 = auto run, no bonus).
 * Mechanics (each themed per machine through cfg):
 *   heat   - drag the heat (or fan) slider; the temperature lags behind, the batch and the room push it around
 *            scenes: pot, melange, oil, cooker, fan, wort (boil-over + hop drops), roast (first crack + dump)
 *   still  - run the heat and switch jars as the run changes colour (spirit still)
 *   steam  - keep the steam steady, then drain the water off the oil at the right moment (essential oil still)
 *   sep    - shake, let it settle, drain the bottom layer to the line (extractor)
 *   press  - drag the lever down to build pressure as the material yields; mode 'tabs' presses one tab at a time
 *   pump   - pump the handle in strokes to hold a vacuum against leaks (freeze dryer)
 *   crock  - push floating pieces back under the brine and skim off film (ferment crock)
 *   siphon - keep the siphon tip between the wine surface and the sediment (wine racking)
 *   pour   - hold to pour, release on the line; mode 'fizz' (foam rises after) or 'scale' (weigh a blend)
 *   lift   - lift each jar out of the boiling bath when its timer is green, slowly enough not to slosh
 *   burp   - open and close curing jars to keep each hygrometer in the band
 *   shake  - shake the screen at the right intensity (dry sift)
 *   circle - turn in circles at a steady speed; mode 'press' (tincture screw press) or 'stir' (mixing pot)
 *   flip   - turn dehydrator trays so both halves dry evenly
 *   tamp   - tap to pack each cone to the line
 * Drug and spirit processes stay abstract: colours, gauges and motions, never real settings or chemistry. */
(function () {
  const $ = s => document.querySelector(s);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const lerp = (a, b, t) => a + (b - a) * t;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const credit = (v, lo, hi, soft) => v >= lo && v <= hi ? 1 : Math.max(0, 1 - (v < lo ? lo - v : v - hi) / (soft || 0.08));
  const tick = s => { if (window.SFX) try { SFX.play(s || 'tick'); } catch (e) { } };
  const FONT = (w, s) => `${w} ${s}px "Chakra Petch", ui-monospace, Menlo, monospace`;
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  const mix = (h1, h2, t) => { const a = parseInt(h1.slice(1), 16), b = parseInt(h2.slice(1), 16); const ch = s => Math.round(lerp((a >> s) & 255, (b >> s) & 255, clamp(t, 0, 1))); return `rgb(${ch(16)},${ch(8)},${ch(0)})`; };

  /* ---------- machine -> game ---------- */
  const G = {
    dehydrator: { g: 'flip', t: 'Turn the trays', goal: 'The back runs hot. Tap a tray to turn it so both halves dry evenly.', col: '#ffbe5a' },
    dehydrator_pro: { g: 'heat', scene: 'fan', knob: 'Fan', t: 'Airflow balance', goal: 'Set the fan. Too fast hardens the outside, too slow invites mould.', col: '#ffbe5a', lo: 0.46, hi: 0.62 },
    freezedryer: { g: 'pump', t: 'Hold the vacuum', goal: 'Pump the handle down in strokes. Keep the gauge in the band while the ice leaves.', col: '#7fd8ff' },
    stove: { g: 'heat', scene: 'pot', t: 'Hold the simmer', goal: 'Drag the heat. The pot lags behind: keep a gentle simmer.', col: '#ff8a5a', lo: 0.48, hi: 0.62, liq: '#b8323a' },
    canner: { g: 'lift', t: 'Lift the jars', goal: 'Drag each jar out when its ring is green. Lift slowly or it sloshes.', col: '#ffd36b' },
    crock: { g: 'crock', t: 'Keep it under', goal: 'Tap pieces that float up to push them under. Swipe away any film.', col: '#b6f06b' },
    blender: null, sealer: null,
    teakit: { g: 'pour', mode: 'scale', t: 'Weigh the blend', goal: 'Hold to pour each part. Let go on its mark.', col: '#c8f06b', parts: [['Base leaf', '#5f9a4a'], ['Flowers', '#e98ac0'], ['Spice', '#d9923a']] },
    distiller: { g: 'steam', t: 'Steam and separate', goal: 'Keep the steam steady, then drain the water off the oil.', col: '#ffd36b', lo: 0.52, hi: 0.68 },
    distiller_pro: { g: 'steam', t: 'Steam and separate', goal: 'Keep the steam steady, then drain the water off the oil.', col: '#ffd36b', lo: 0.52, hi: 0.68 },
    tincture: { g: 'circle', mode: 'press', t: 'Screw press', goal: 'Turn the handle in slow, steady circles to press the herbs dry.', col: '#c08aff', lo: 0.45, hi: 1.0 },
    roaster: { g: 'heat', scene: 'roast', t: 'Drum roast', goal: 'Run the heat, listen for the first crack, tap the drum to drop the beans on target.', col: '#c88a5a', lo: 0.55, hi: 0.8 },
    melanger: { g: 'heat', scene: 'melange', t: 'Keep the conche warm', goal: 'Drag the heat. Keep the chocolate warm for a glossy snap.', col: '#c88a5a', lo: 0.5, hi: 0.64 },
    garlicpot: { g: 'heat', scene: 'cooker', t: 'Slow heat', goal: 'Four weeks of low heat. Keep it steady as the days pass.', col: '#9a7aff', lo: 0.34, hi: 0.48 },
    curejars: { g: 'burp', t: 'Burp the jars', goal: 'Tap a jar to open or close it. Keep every hygrometer in the green.', col: '#6bf0b0' },
    siftscreens: { g: 'shake', t: 'Shake the screen', goal: 'Swipe side to side. Steady shaking: too hard pushes green bits through.', col: '#6bf0b0' },
    rosinpress: { g: 'press', t: 'Press it out', goal: 'Drag down to press. It gives as it flows, so keep pushing. Too hard and the bag bursts.', col: '#ffd36b' },
    infuser: { g: 'heat', scene: 'oil', t: 'Infusion heat', goal: 'Drag the heat. Low and steady keeps the oil clean.', col: '#6bf0b0', lo: 0.36, hi: 0.5 },
    preroll: { g: 'tamp', t: 'Pack the cones', goal: 'Tap to tamp each cone to the line before it moves on.', col: '#6bf0b0' },
    winekit: { g: 'siphon', t: 'Rack the wine', goal: 'Drag the siphon tip. Stay in the wine, just above the sediment.', col: '#ff6b9a' },
    brewkit: { g: 'heat', scene: 'wort', t: 'Brew day boil', goal: 'Keep a rolling boil without boiling over. Tap the pot when hops are called.', col: '#ffd36b', lo: 0.6, hi: 0.76, liq: '#b8782a' },
    spiritstill: { g: 'still', t: 'Make the cuts', goal: 'Run the heat steady. Tap to switch jars each time the run changes colour.', col: '#3cf0c8', lo: 0.55, hi: 0.72, bands: [['First', '#ff5a6b'], ['Heart', '#3cf0c8'], ['Last', '#ffbe5a']] },
    extractor: { g: 'sep', t: 'Separate the layers', goal: 'Swipe to shake, let it settle, then hold to drain the bottom layer to the line.', col: '#7fd8ff' },
    soapkit: { g: 'pour', mode: 'scale', t: 'Weigh the bars', goal: 'Hold to pour each part. Let go on its mark.', col: '#f3c6e0', parts: [['Soap base', '#efe3c8'], ['Plant', '#7fae5a'], ['Scent', '#c08aff']] },
    kombuchakit: { g: 'pour', mode: 'fizz', t: 'Bottle it', goal: 'Hold to fill each bottle. It foams up after, so let go a little early.', col: '#ffbe5a' }
  };
  const forEq = ids => { for (const id of ids || []) if (id && G[id]) return Object.assign({ id }, G[id]); return null; };

  /* ---------- styles (kept here so the game needs no page CSS changes) ---------- */
  function css() {
    if ($('#minicss')) return;
    const s = document.createElement('style'); s.id = 'minicss';
    s.textContent = `#mini .mcv{display:block;width:100%;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;border:1px solid color-mix(in srgb,var(--mk) 35%,transparent);background:#041015}
#mini .mhud{display:flex;align-items:center;gap:10px;min-height:18px}#mini .mtip{flex:1;font:600 11px/1.3 var(--mono,monospace);letter-spacing:.08em;text-transform:uppercase;color:#bfe3ec}
#mini .mtm{width:34%;height:5px;background:rgba(255,255,255,.1)}#mini .mtm b{display:block;height:100%;width:0;background:var(--mk)}
#mini .mhd p{margin-bottom:8px}#mini .mplay{min-height:0;gap:8px}`;
    document.head.appendChild(s);
  }

  /* ---------- shell ---------- */
  let st = null;
  function shell(cfg, title) {
    css();
    let el = $('#mini');
    if (!el) { el = document.createElement('div'); el.id = 'mini'; document.body.appendChild(el); }
    el.style.setProperty('--mk', cfg.col || '#3cf0c8');
    const lb = st && st.o && st.o.learn ? `<div class="mlearn">Learner bonus: +${Math.round(st.o.learn * 100)} on your score (practice run ${(st.o.tries || 0) + 1} of 2)</div>` : '';
    el.innerHTML = `<div class="mbox"><div class="mhd"><small>${esc(title || '')}</small><b>${esc(cfg.t)}</b><p>${esc(cfg.goal)}</p></div>${lb}<div class="mplay"></div><div class="mft"><button class="mauto">Auto run · no bonus</button><button class="mstart">Start</button></div></div>`;
    el.hidden = false; requestAnimationFrame(() => el.classList.add('on'));
    el.querySelector('.mauto').onclick = () => finish(0.5, true);
    return el.querySelector('.mplay');
  }
  function finish(score, auto) {
    if (!st) return; const s = st; st = null; cancelAnimationFrame(s.raf); if (s.off) s.off();
    const el = $('#mini'), raw = clamp(score, 0, 1), learn = !auto && s.o && s.o.learn || 0, sc = clamp(raw + learn, 0, 1);
    if (!auto) {
      const pct = Math.round(sc * 100), qd = Math.round((sc - 0.5) * 24);
      el.querySelector('.mplay').innerHTML = `<div class="mres"><b>${pct}%</b><small>${pct >= 85 ? 'Excellent' : pct >= 65 ? 'Good' : pct >= 40 ? 'Fair' : 'Rough'} run</small>${learn ? `<p class="mlb">You scored ${Math.round(raw * 100)}% · learner bonus +${Math.round(learn * 100)}</p>` : ''}<p>Quality ${qd >= 0 ? '+' : ''}${qd}%</p><button class="mgo">Start the batch</button></div>`;
      el.querySelector('.mauto').hidden = true; const sb = el.querySelector('.mstart'); if (sb) sb.hidden = true;
      el.querySelector('.mgo').onclick = () => close(s, sc);
      tick(pct >= 65 ? 'buy' : 'tick');
    } else { s.played = false; close(s, sc); }
  }
  function close(s, sc) { const el = $('#mini'); el.classList.remove('on'); setTimeout(() => { if (!st) { el.hidden = true; el.innerHTML = ''; } }, 250); if (s.cb) s.cb(sc, !!s.played); }


  /* ---------- demonstrations: a ghost finger plays the move, with numbered steps ----------
     path(k, W, H) gives the finger at phase k (0..1 of one loop): [x, y, pressed] */
  const sl = (W, H, k, a, b) => [W - 26, H - 22 - (H - 44) * lerp(a, b, k), true];
  const DEMO = {
    heat: { P: 3, steps: ['Drag the handle on the right up or down', 'The gauge follows slowly: ease off early', 'Keep the needle in the green band'], path: (k, W, H) => k < 0.15 ? [W - 26, H * 0.75, false] : k < 0.55 ? sl(W, H, (k - 0.15) / 0.4, 0.2, 0.8) : k < 0.8 ? sl(W, H, (k - 0.55) / 0.25, 0.8, 0.55) : [W - 26, H * 0.45, false] },
    still: { P: 3.4, steps: ['Drag the heat handle to hold a steady run', 'Watch the colour of the run', 'Tap the jars to switch when the colour changes'], path: (k, W, H) => k < 0.5 ? sl(W, H, k / 0.5, 0.3, 0.65) : [W * 0.5, H * 0.6, k > 0.65 && k < 0.75] },
    steam: { P: 3.6, steps: ['Drag the steam handle up and hold it in the band', 'When it says drain, hold the screen to open the tap', 'Let go when the water reaches the line'], path: (k, W, H) => k < 0.45 ? sl(W, H, k / 0.45, 0.2, 0.6) : [W * 0.58, H * 0.7, k > 0.55 && k < 0.9] },
    sep: { P: 3.6, steps: ['Swipe side to side to shake', 'Wait while the layers settle', 'Hold to drain the bottom layer to the line'], path: (k, W, H) => k < 0.45 ? [W * (0.35 + 0.3 * Math.sin(k * 40)), H * 0.5, true] : [W * 0.5, H * 0.7, k > 0.65 && k < 0.95] },
    press: { P: 2.6, steps: ['Press and drag down to build pressure', 'It gives as it flows: keep pushing gently', 'Too hard and the bag bursts'], path: (k, W, H) => [W * 0.5, H * (0.25 + 0.45 * clamp(k * 1.4, 0, 1)), k < 0.75] },
    pump: { P: 1.6, steps: ['Drag the handle down in strokes', 'Each stroke pulls the gauge back up', 'Keep the needle in the band'], path: (k, W, H) => [W * 0.5, H * (0.3 + 0.4 * Math.sin(k * Math.PI)), true] },
    crock: { P: 2.6, steps: ['Tap pieces that float up to push them under', 'Swipe across white film to skim it off'], path: (k, W, H) => k < 0.4 ? [W * 0.42, H * 0.45, k > 0.2] : [W * (0.3 + (k - 0.4) * 0.8), H * 0.35, k > 0.55] },
    siphon: { P: 3, steps: ['Hold the siphon tip and drag it', 'Keep it in the wine, just above the sediment', 'Follow the level down as it drops'], path: (k, W, H) => [W * 0.5, H * (0.3 + 0.35 * k), k > 0.1] },
    pour: { P: 2.4, steps: ['Hold anywhere to pour', 'Let go on the mark', 'It keeps rising a little after you let go'], path: (k, W, H) => [W * 0.5, H * 0.6, k > 0.15 && k < 0.7] },
    lift: { P: 2.6, steps: ['Wait for a jar ring to turn green', 'Drag that jar up slowly', 'Fast lifts slosh and lose points'], path: (k, W, H) => [W * 0.3, H * (0.75 - 0.45 * clamp((k - 0.2) / 0.6, 0, 1)), k > 0.2 && k < 0.85] },
    burp: { P: 3, steps: ['Each jar has a humidity dial', 'Tap a jar to open it when the dial runs high', 'Tap again to close it once it is back in the green'], path: (k, W, H) => { const i = Math.floor(k * 4) % 4, f = k * 4 % 1; return [10 + (W - 20) / 4 * (i + 0.5), H * 0.55, f > 0.4 && f < 0.6]; } },
    shake: { P: 2, steps: ['Hold and swipe side to side', 'Steady, medium shakes work best', 'Too hard pushes green bits through'], path: (k, W, H) => [W * (0.5 + 0.22 * Math.sin(k * Math.PI * 4)), H * 0.5, true] },
    circle: { P: 2.4, steps: ['Hold and turn in circles', 'Keep a slow, steady speed'], path: (k, W, H) => [W * 0.5 + Math.cos(k * 6.283) * W * 0.18, H * 0.5 + Math.sin(k * 6.283) * H * 0.22, true] },
    flip: { P: 2.6, steps: ['The back of each tray runs hot', 'Tap a tray to turn it around', 'Turn each one before it browns'], path: (k, W, H) => { const i = Math.floor(k * 3) % 3, f = k * 3 % 1; return [W * 0.5, H * (0.3 + i * 0.22), f > 0.4 && f < 0.6]; } },
    tamp: { P: 1.6, steps: ['Tap to tamp the cone', 'Stop when it reaches the line', 'Then wait for the next cone'], path: (k, W, H) => [W * 0.5, H * 0.45, (k * 3 % 1) > 0.4 && (k * 3 % 1) < 0.6] },
    tap: { P: 2, steps: ['Follow the hint under the picture'], path: (k, W, H) => [W * 0.5, H * 0.5, k > 0.4 && k < 0.6] }
  };
  function demoDraw(g, c, D, t) {
    const { W, H } = g, k = (t % D.P) / D.P;
    c.fillStyle = 'rgba(2,10,14,.35)'; c.fillRect(0, 0, W, H);
    // trail
    c.strokeStyle = rgba('#ffffff', 0.35); c.lineWidth = 3; c.lineCap = 'round'; c.beginPath();
    for (let i = 0; i <= 10; i++) { const kk = k - i * 0.02; if (kk < 0) break; const q = D.path(kk, W, H); if (!q[2]) break; i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }
    c.stroke(); c.lineWidth = 1;
    const [x, y, dn] = D.path(k, W, H);
    if (dn) { const r = 16 + 8 * Math.sin(t * 9); c.strokeStyle = rgba(g.mk, 0.7); c.lineWidth = 2; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.lineWidth = 1; }
    c.fillStyle = dn ? rgba('#ffffff', 0.92) : rgba('#ffffff', 0.55); c.beginPath(); c.arc(x, y, dn ? 10 : 12, 0, 7); c.fill();
    c.strokeStyle = '#031014'; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, dn ? 10 : 12, 0, 7); c.stroke(); c.lineWidth = 1;
    // steps
    const n = D.steps.length, cur = Math.floor(t / D.P) % n; c.fillStyle = 'rgba(2,10,14,.88)'; c.fillRect(8, H - 26 - n * 17, Math.min(W - 16, 300), n * 17 + 18);
    D.steps.forEach((s, i) => txt(c, `${i + 1}. ${s}`, 16, H - 16 - (n - 1 - i) * 17, { s: 11, w: i === cur ? 700 : 500, c: i === cur ? '#ffffff' : '#8fb6c2' }));
    c.fillStyle = 'rgba(2,10,14,.92)'; c.fillRect(0, 0, W, 24);
    txt(c, 'HOW TO PLAY · TAP START WHEN READY', W / 2, 16, { s: 10, w: 700, a: 'center', c: g.mk });
  }
  /* ---------- canvas engine ---------- */
  function run(box, cfg, spec) {
    box.innerHTML = `<canvas class="mcv"></canvas><div class="mhud"><span class="mtip"></span><i class="mtm"><b></b></i></div>`;
    const cv = box.querySelector('canvas'), tipEl = box.querySelector('.mtip'), tmEl = box.querySelector('.mtm b');
    const W = Math.max(260, Math.round(cv.getBoundingClientRect().width || box.clientWidth || 320));
    const H = Math.round(clamp(W * 0.74, 230, 310)), dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr; cv.style.height = H + 'px';
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const g = { W, H, c, cfg, t: 0, T: spec.T || 14, mk: cfg.col || '#3cf0c8', p: { x: W / 2, y: H / 2, down: false, vx: 0, vy: 0, dx: 0, dy: 0 }, msg: null, done: false, timed: spec.timed !== false };
    g.say = (s, t) => { g.msg = { s, t: t || 1.6 }; };
    g.tip = s => { if (tipEl.textContent !== s) tipEl.textContent = s; };
    g.end = sc => { if (g.done) return; g.done = true; finish(sc); };
    const pos = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height }; };
    let lastT = 0;
    const down = e => { e.preventDefault(); if (g.demo) { begin(); return; } try { cv.setPointerCapture(e.pointerId); } catch (x) { } const q = pos(e); Object.assign(g.p, q, { down: true, vx: 0, vy: 0, dx: 0, dy: 0 }); lastT = performance.now(); spec.down && spec.down(g, g.p); };
    const move = e => { if (g.demo) return; const q = pos(e), now = performance.now(), dt = Math.max(0.008, (now - lastT) / 1000); lastT = now; g.p.dx = q.x - g.p.x; g.p.dy = q.y - g.p.y; g.p.vx = lerp(g.p.vx, g.p.dx / dt, 0.5); g.p.vy = lerp(g.p.vy, g.p.dy / dt, 0.5); g.p.x = q.x; g.p.y = q.y; spec.move && spec.move(g, g.p); };
    const up = e => { if (!g.p.down) return; g.p.down = false; spec.up && spec.up(g, g.p); };
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    st.off = () => { cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); cv.removeEventListener('pointercancel', up); };
    spec.init && spec.init(g); MINI._g = g;
    let t0 = performance.now();
    // v0.83: a short demonstration first. A ghost finger shows the move over the real machine; nothing counts until Start.
    const D = DEMO[cfg.g] || DEMO.tap, sb = $('#mini .mstart');
    g.demo = true; g.dt0 = 0; const tip0 = tipEl.textContent;
    const begin = () => { if (!g.demo) return; g.demo = false; st.played = true; if (sb) sb.hidden = true; g.tip(tip0 || ''); t0 = performance.now(); };
    if (sb) sb.onclick = begin;
    const loop = t => {
      if (!st || g.done) return;
      if (g.demo) {
        const dt = Math.min(0.05, (t - t0) / 1000); t0 = t; g.dt0 += dt;
        bg(g); spec.draw(g, c); demoDraw(g, c, D, g.dt0);
        st.raf = requestAnimationFrame(loop); return;
      }
      const dt = Math.min(0.05, (t - t0) / 1000); t0 = t; g.t += dt;
      if (!g.p.down) { g.p.vx *= 0.8; g.p.vy *= 0.8; }
      spec.step(g, dt);
      if (g.done) return;
      bg(g); spec.draw(g, c);
      if (g.msg) { g.msg.t -= dt; const a = clamp(g.msg.t * 2, 0, 1); c.globalAlpha = a; c.font = FONT(700, 14); const w = c.measureText(g.msg.s).width + 24; c.fillStyle = 'rgba(2,10,14,.85)'; c.fillRect(W / 2 - w / 2, 8, w, 26); c.strokeStyle = g.mk; c.strokeRect(W / 2 - w / 2 + .5, 8.5, w - 1, 25); txt(c, g.msg.s, W / 2, 26, { s: 14, w: 700, c: '#fff', a: 'center' }); c.globalAlpha = 1; if (g.msg.t <= 0) g.msg = null; }
      tmEl.style.width = clamp((spec.prog ? spec.prog(g) : g.t / g.T) * 100, 0, 100) + '%';
      if (g.timed && g.t >= g.T) return g.end(spec.score(g));
      st.raf = requestAnimationFrame(loop);
    };
    st.raf = requestAnimationFrame(loop);
  }
  function bg(g) {
    const { c, W, H } = g; const gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#0a1e26'); gr.addColorStop(1, '#03090c'); c.fillStyle = gr; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(120,220,240,.05)'; c.lineWidth = 1; c.beginPath(); for (let x = 0; x < W; x += 20) { c.moveTo(x + .5, 0); c.lineTo(x + .5, H); } for (let y = 0; y < H; y += 20) { c.moveTo(0, y + .5); c.lineTo(W, y + .5); } c.stroke();
  }
  /* ---------- drawing helpers ---------- */
  function txt(c, s, x, y, o) { o = o || {}; c.font = FONT(o.w || 600, o.s || 11); c.fillStyle = o.c || '#8fb6c2'; c.textAlign = o.a || 'left'; c.textBaseline = 'alphabetic'; c.fillText(s, x, y); }
  function rr(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); }
  function gauge(c, x, y, w, h, v, lo, hi, mk, lbl) {
    rr(c, x, y, w, h, 3); c.fillStyle = '#0b1c22'; c.fill(); c.strokeStyle = 'rgba(255,255,255,.18)'; c.stroke();
    const Y = u => y + h - u * h;
    c.fillStyle = rgba(mk, 0.22); c.fillRect(x + 1, Y(hi), w - 2, (hi - lo) * h); c.fillStyle = mk; c.fillRect(x, Y(hi) - 1, w, 2); c.fillRect(x, Y(lo) - 1, w, 2);
    const f = c.createLinearGradient(0, y + h, 0, y); f.addColorStop(0, '#2f7dff'); f.addColorStop(0.55, '#ffbe5a'); f.addColorStop(1, '#ff4a5a');
    c.fillStyle = f; c.globalAlpha = 0.55; c.fillRect(x + w * 0.3, Y(v), w * 0.4, v * h); c.globalAlpha = 1;
    const ok = v >= lo && v <= hi; c.fillStyle = ok ? '#fff' : '#ff6b6b'; c.shadowColor = ok ? mk : '#ff6b6b'; c.shadowBlur = 10; c.fillRect(x - 5, Y(v) - 2, w + 10, 4); c.shadowBlur = 0;
    if (lbl) txt(c, lbl, x + w / 2, y + h + 13, { s: 9, a: 'center' });
  }
  function slider(g, name) {
    const s = { v: 0, grab: false, off: false };
    const X = () => g.W - 26, y0 = 22, y1 = () => g.H - 22;
    const set = p => { s.v = clamp((y1() - p.y) / (y1() - y0), 0, 1); };
    s.down = p => { if (s.off || p.x < g.W - 66) return false; s.grab = true; set(p); return true; };
    s.move = p => { if (s.grab) set(p); };
    s.up = () => { s.grab = false; };
    s.draw = c => {
      if (s.off) return; const x = X(), Y1 = y1(), h = Y1 - y0, hy = Y1 - s.v * h;
      rr(c, x - 5, y0, 10, h, 5); c.fillStyle = '#0e2630'; c.fill();
      const f = c.createLinearGradient(0, Y1, 0, y0); f.addColorStop(0, '#ffbe5a'); f.addColorStop(1, '#ff4a3a'); c.fillStyle = f; rr(c, x - 5, hy, 10, Y1 - hy, 5); c.fill();
      c.fillStyle = s.grab ? '#fff' : g.mk; c.shadowColor = g.mk; c.shadowBlur = s.grab ? 16 : 8; rr(c, x - 19, hy - 10, 38, 20, 4); c.fill(); c.shadowBlur = 0;
      c.fillStyle = '#031014'; for (let i = -1; i <= 1; i++) c.fillRect(x - 9, hy + i * 4 - .5, 18, 1.5);
      txt(c, (name || 'Heat').toUpperCase(), x, 14, { s: 9, a: 'center', c: '#bfe3ec' });
    };
    return s;
  }
  const flame = (c, x, y, w, k, t) => { if (k <= 0.02) return; for (let i = 0; i < 5; i++) { const fx = x - w / 2 + (i + 0.5) * w / 5, fh = 6 + k * 16 * (0.8 + 0.3 * Math.sin(t * 13 + i * 2)); const gr = c.createLinearGradient(0, y, 0, y - fh); gr.addColorStop(0, 'rgba(80,140,255,.9)'); gr.addColorStop(1, 'rgba(255,170,60,0)'); c.fillStyle = gr; c.beginPath(); c.moveTo(fx - 4, y); c.quadraticCurveTo(fx, y - fh * 1.3, fx + 4, y); c.fill(); } };
  const steel = (c, x, y, w, h) => { const gr = c.createLinearGradient(x, 0, x + w, 0); gr.addColorStop(0, '#5d6b72'); gr.addColorStop(0.3, '#c7d2d6'); gr.addColorStop(0.55, '#8a979d'); gr.addColorStop(1, '#3c474c'); return gr; };
  const glass = (c, path) => { c.fillStyle = 'rgba(180,230,245,.06)'; path(); c.fill(); c.strokeStyle = 'rgba(200,240,255,.45)'; c.lineWidth = 1.5; path(); c.stroke(); c.lineWidth = 1; };

  /* ---------- heat: a lagging temperature you steer with a slider ---------- */
  function mHeat(cfg) {
    const sc = cfg.scene || 'pot', lo = cfg.lo, hi = cfg.hi;
    const parts = [];
    return {
      T: sc === 'roast' ? 34 : 15, timed: true,
      init(g) {
        g.sl = slider(g, cfg.knob || 'Heat'); g.sl.v = 0.25; g.el = 0.2; g.temp = 0.18; g.gain = 1; g.gt = rnd(0.85, 1.15); g.off = 0; g.offT = 0; g.acc = 0; g.n = 0; g.nextEv = rnd(3, 5);
        g.foam = 0; g.boils = 0; g.hops = [3.5, 8, 11.5].map(t => ({ t: t + rnd(-0.5, 0.5), st: 0 })); g.r = 0; g.scorch = 0; g.crack = 0; g.tgt = rnd(0.66, 0.82);
        g.tip(sc === 'roast' ? 'Heat up, watch the colour' : sc === 'fan' ? 'Drag the fan slider' : 'Drag the heat slider');
      },
      down(g, p) { if (g.sl.down(p)) return; if (sc === 'wort') { const h = g.hops.find(h => h.st === 1); if (h) { h.st = 2; tick('buy'); g.say('Hops in'); } } if (sc === 'roast' && g.r > 0.2 && p.x < g.W - 66) { tick('harvest'); g.end(score(g)); } },
      move(g, p) { g.sl.move(p); }, up(g) { g.sl.up(); },
      step(g, dt) {
        g.el += (g.sl.v - g.el) * dt / 1.1;                            // element warms toward the knob
        if (Math.random() < dt * 0.3) g.gt = rnd(0.82, 1.18); g.gain += (g.gt - g.gain) * dt * 0.5;
        g.nextEv -= dt; if (g.nextEv <= 0) { g.nextEv = rnd(3.5, 5.5); const ev = EVT[sc] || EVT.pot; const e = ev[Math.floor(Math.random() * ev.length)]; g.off = e[1]; g.offT = 2.4; g.say(e[0]); }
        if (g.offT > 0) { g.offT -= dt; if (g.offT <= 0) g.off = 0; }
        g.temp += (clamp(g.el * g.gain + g.off, 0, 1.05) - g.temp) * dt / 1.5;
        g.acc += credit(g.temp, lo, hi) * dt; g.n += dt;
        if (sc === 'wort') {
          g.foam = clamp(g.foam + (g.temp > hi ? (g.temp - hi) * 5 : -0.5) * dt, 0, 1.2);
          if (g.foam >= 1) { g.boils++; g.foam = 0.2; g.temp -= 0.15; g.say('Boil-over!'); tick('water'); }
          for (const h of g.hops) { if (h.st === 0 && g.t >= h.t) { h.st = 1; h.left = 2.2; g.tip('Tap the pot: add hops'); tick('tick'); } else if (h.st === 1) { h.left -= dt; if (h.left <= 0) { h.st = 3; g.say('Missed the hops'); } } }
          if (!g.hops.some(h => h.st === 1)) g.tip('Rolling boil, no boil-over');
        }
        if (sc === 'roast') {
          g.r += Math.max(0, g.temp - 0.3) * dt * 0.16; g.scorch += Math.max(0, g.temp - hi) * dt;
          if (g.r >= 0.55 && !g.crack) { g.crack = 1; g.say('First crack!'); g.tip('Tap the drum to drop the beans'); }
          if (g.crack && g.crack < 40 && Math.random() < dt * 6) { g.crack++; tick('snip'); }
          if (g.r >= 1) { g.say('Burnt'); return g.end(score(g)); }
        }
        // particles: bubbles / smoke / steam
        const heat = g.temp;
        if (sc !== 'fan' && sc !== 'roast' && Math.random() < dt * (heat - 0.25) * 40) parts.push({ x: rnd(-1, 1), y: 0, v: rnd(20, 50) * heat, life: 1, k: heat > hi + 0.05 ? 'big' : 'b' });
        for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.life -= dt * 1.6; q.y += q.v * dt; if (q.life <= 0) parts.splice(i, 1); }
      },
      draw(g, c) {
        const { W, H } = g, cx = (40 + W - 60) / 2, cy = H * 0.56, t = g.t, hz = g.temp;
        gauge(c, 12, 22, 18, H - 52, clamp(hz, 0, 1), lo, hi, g.mk, sc === 'fan' ? 'DRY RATE' : 'TEMP');
        g.sl.draw(c);
        const ok = hz >= lo && hz <= hi;
        if (sc === 'pot' || sc === 'wort') {
          const w = Math.min(150, W * 0.42), top = cy - 44, bot = cy + 50;
          c.fillStyle = '#111'; c.fillRect(cx - w / 2 - 14, bot + 4, w + 28, 10); c.strokeStyle = `rgba(255,90,40,${0.2 + g.el * 0.8})`; c.lineWidth = 3; c.beginPath(); c.ellipse(cx, bot + 9, w * 0.38, 3, 0, 0, 7); c.stroke(); c.lineWidth = 1;
          c.fillStyle = steel(c, cx - w / 2, top, w, bot - top); c.fillRect(cx - w / 2, top, w, bot - top);
          c.fillStyle = '#2b3438'; c.fillRect(cx - w / 2 - 12, top + 10, 12, 6); c.fillRect(cx + w / 2, top + 10, 12, 6);
          const ly = top + 10 - (sc === 'wort' ? g.foam * 12 : 0);
          c.fillStyle = cfg.liq || '#b8323a'; c.beginPath(); c.ellipse(cx, top + 10, w / 2 - 3, 9, 0, 0, 7); c.fill();
          if (sc === 'wort' && g.foam > 0.05) { c.fillStyle = 'rgba(245,232,200,.95)'; c.beginPath(); c.ellipse(cx, ly, w / 2 - 2, 9 + g.foam * 4, 0, 0, 7); c.fill(); if (g.foam > 0.7) txt(c, 'FOAM RISING', cx, top - 22, { s: 10, a: 'center', c: '#ff6b6b', w: 700 }); }
          c.strokeStyle = '#d7e0e3'; c.beginPath(); c.ellipse(cx, top, w / 2, 9, 0, 0, 7); c.stroke();
          for (const q of parts) { const x = cx + q.x * (w / 2 - 12), y = top + 10 - q.y * 0.25; c.fillStyle = `rgba(255,240,220,${q.life * 0.7})`; c.beginPath(); c.arc(x, y, q.k === 'big' ? 3.5 : 1.8, 0, 7); c.fill(); if (q.k === 'big') { c.fillStyle = `rgba(230,240,245,${q.life * 0.25})`; c.beginPath(); c.arc(x + q.x * 10, y - q.y, 8 + q.y * 0.2, 0, 7); c.fill(); } }
          if (sc === 'wort') for (const h of g.hops) if (h.st === 1) { const pulse = 1 + 0.12 * Math.sin(t * 12); c.save(); c.translate(cx, top - 44); c.scale(pulse, pulse); hop(c); c.restore(); txt(c, 'TAP', cx, top - 18, { s: 10, w: 700, a: 'center', c: '#c8f06b' }); }
        } else if (sc === 'melange') {
          const R = Math.min(78, H * 0.3); c.fillStyle = steel(c, cx - R - 8, 0, 2 * R + 16, 0); c.beginPath(); c.arc(cx, cy, R + 8, 0, 7); c.fill();
          const ch = mix('#5a3018', '#3a1d0e', hz); c.fillStyle = ch; c.beginPath(); c.arc(cx, cy, R, 0, 7); c.fill();
          const a = t * 2.2; for (let k = 0; k < 2; k++) { const an = a + k * Math.PI; c.save(); c.translate(cx + Math.cos(an) * R * 0.45, cy + Math.sin(an) * R * 0.45); c.rotate(an); c.fillStyle = '#8a8f93'; rr(c, -R * 0.3, -9, R * 0.6, 18, 5); c.fill(); c.fillStyle = 'rgba(255,255,255,.2)'; c.fillRect(-R * 0.3, -9, R * 0.6, 4); c.restore(); }
          c.strokeStyle = 'rgba(255,220,180,.25)'; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(cx, cy, R * (0.3 + i * 0.22), a * 0.6 + i, a * 0.6 + i + 1.4); c.stroke(); }
          if (ok) { c.fillStyle = 'rgba(255,240,220,.18)'; c.beginPath(); c.ellipse(cx - R * 0.3, cy - R * 0.4, R * 0.35, R * 0.12, -0.4, 0, 7); c.fill(); }
          if (hz < lo - 0.04) txt(c, 'GRAINY · SEIZING', cx, cy + R + 26, { s: 10, a: 'center', c: '#7fd8ff' }); else if (hz > hi + 0.04) { txt(c, 'SCORCHING', cx, cy + R + 26, { s: 10, a: 'center', c: '#ff6b6b' }); smoke(c, parts, cx, cy - R, R); } else txt(c, 'GLOSSY', cx, cy + R + 26, { s: 10, a: 'center', c: g.mk });
        } else if (sc === 'oil') {
          const w = Math.min(96, W * 0.28), top = cy - 70, bot = cy + 56;
          c.fillStyle = '#2a3236'; rr(c, cx - w / 2 - 14, bot, w + 28, 22, 4); c.fill(); c.fillStyle = `rgba(255,120,60,${g.el})`; c.fillRect(cx - 12, bot + 8, 24, 4);
          const oc = mix('#d9b84a', '#8a6a1a', clamp((hz - hi) * 4, 0, 1));
          c.fillStyle = rgba('#d9b84a', 0.7); c.fillStyle = oc; c.globalAlpha = 0.75; c.fillRect(cx - w / 2, top + 18, w, bot - top - 18); c.globalAlpha = 1;
          for (let i = 0; i < 18; i++) { const an = t * (0.6 + hz * 2) + i * 2.1, rx = Math.sin(an) * (w / 2 - 8), ry = ((i * 37 + t * 20 * hz) % (bot - top - 26)); c.fillStyle = '#3d6a2a'; c.fillRect(cx + rx, bot - 6 - ry, 4, 2.5); }
          glass(c, () => { c.beginPath(); c.rect(cx - w / 2, top, w, bot - top); });
          c.fillStyle = '#20292d'; c.fillRect(cx - w / 2 - 4, top - 10, w + 8, 12);
          if (hz > hi + 0.04) { smoke(c, parts, cx, top - 10, w / 2); txt(c, 'TOO HOT · BITTER', cx, top - 22, { s: 10, a: 'center', c: '#ff6b6b' }); }
          if (hz > lo) for (let i = 0; i < 4; i++) { c.strokeStyle = `rgba(255,255,255,${0.08 + hz * 0.1})`; c.beginPath(); const yy = top + 30 + i * 20 + Math.sin(t * 4 + i) * 4; c.moveTo(cx - w / 2 + 6, yy); c.quadraticCurveTo(cx, yy - 6, cx + w / 2 - 6, yy); c.stroke(); }
        } else if (sc === 'cooker') {
          const w = Math.min(150, W * 0.42), top = cy - 50, bot = cy + 56, day = Math.min(28, 1 + Math.floor(g.t / g.T * 28));
          c.fillStyle = '#d9dcd8'; rr(c, cx - w / 2, top, w, bot - top, 24); c.fill(); c.fillStyle = '#b8bcb6'; rr(c, cx - w / 2 + 6, top - 12, w - 12, 18, 9); c.fill();
          c.fillStyle = '#0d1418'; rr(c, cx - w * 0.36, top + 18, w * 0.72, 44, 8); c.fill();
          const prog = g.t / g.T; for (let i = 0; i < 5; i++) { const bx = cx - w * 0.28 + i * w * 0.14, by = top + 44; c.fillStyle = mix('#efe6d6', '#1b1410', prog); c.beginPath(); c.ellipse(bx, by, 9, 10, 0, 0, 7); c.fill(); c.strokeStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.moveTo(bx, by - 10); c.lineTo(bx, by + 8); c.stroke(); }
          for (let i = 0; i < 10; i++) { c.fillStyle = `rgba(200,230,255,${0.15 + (hz > hi ? 0.35 : 0)})`; c.beginPath(); c.arc(cx - w * 0.33 + (i * 23 % (w * 0.66)), top + 22 + (i * 13 % 36), 1.6, 0, 7); c.fill(); }
          c.fillStyle = ok ? g.mk : '#ff8a5a'; c.fillRect(cx - 18, bot - 22, 36, 8);
          txt(c, `DAY ${day} / 28`, cx, bot + 18, { s: 12, w: 700, a: 'center', c: '#e6f4f8' });
          if (hz > hi + 0.04) txt(c, 'DRYING OUT', cx, top - 20, { s: 10, a: 'center', c: '#ff6b6b' }); else if (hz < lo - 0.04) txt(c, 'TOO COOL · STALLED', cx, top - 20, { s: 10, a: 'center', c: '#7fd8ff' });
        } else if (sc === 'fan') {
          const w = Math.min(170, W * 0.48), top = cy - 76, bot = cy + 66;
          c.fillStyle = steel(c, cx - w / 2, top, w, bot - top); c.fillRect(cx - w / 2, top, w, bot - top); c.fillStyle = '#0c171b'; c.fillRect(cx - w / 2 + 8, top + 8, w - 16, bot - top - 16);
          for (let i = 0; i < 5; i++) { const y = top + 22 + i * 24; c.fillStyle = '#5c666b'; c.fillRect(cx - w / 2 + 10, y + 8, w - 20, 2); for (let k = 0; k < 6; k++) { const col = hz > hi + 0.03 ? '#8a4a1a' : hz < lo - 0.03 ? '#7aa060' : '#d99a4a'; c.fillStyle = col; c.beginPath(); c.ellipse(cx - w / 2 + 24 + k * (w - 40) / 5, y + 5, 8, 3.5, 0, 0, 7); c.fill(); } if (hz < lo - 0.05) { c.fillStyle = 'rgba(230,240,230,.5)'; c.beginPath(); c.arc(cx - w / 4 + i * 9, y + 3, 2.5, 0, 7); c.fill(); } }
          c.strokeStyle = rgba('#bfe3ec', 0.35); const sp = 60 + g.el * 260; for (let i = 0; i < 8; i++) { const y = top + 16 + i * 16, x = cx - w / 2 + 10 + ((t * sp + i * 41) % (w - 30)); c.beginPath(); c.moveTo(x, y); c.lineTo(x + 14 + g.el * 14, y); c.stroke(); }
          txt(c, hz > hi + 0.03 ? 'CASE HARDENING' : hz < lo - 0.03 ? 'TOO DAMP · MOULD RISK' : 'EVEN DRYING', cx, bot + 18, { s: 10, a: 'center', c: ok ? g.mk : '#ff8a5a' });
        } else if (sc === 'roast') {
          const R = Math.min(64, H * 0.24), dy = cy - 14;
          c.fillStyle = '#20282c'; rr(c, cx - R - 22, dy + R - 6, 2 * R + 44, 26, 4); c.fill(); flame(c, cx, dy + R + 2, R * 1.4, g.el, t);
          c.fillStyle = steel(c, cx - R, 0, 2 * R, 0); c.beginPath(); c.arc(cx, dy, R + 6, 0, 7); c.fill(); c.fillStyle = '#0b0f11'; c.beginPath(); c.arc(cx, dy, R, 0, 7); c.fill();
          const bc = g.r < 0.35 ? mix('#8fa45a', '#c9a46a', g.r / 0.35) : g.r < 0.7 ? mix('#c9a46a', '#6a3a1c', (g.r - 0.35) / 0.35) : mix('#6a3a1c', '#120a06', (g.r - 0.7) / 0.3);
          for (let i = 0; i < 26; i++) { const an = t * 2.4 + i * 0.9, rr2 = R * (0.35 + (i % 5) * 0.12); const x = cx + Math.cos(an) * rr2 * 0.9, y = dy + R * 0.35 + Math.abs(Math.sin(an * 0.5)) * R * 0.45 - (i % 3) * 6; c.fillStyle = bc; c.beginPath(); c.ellipse(x, y, 5, 3.4, an, 0, 7); c.fill(); c.strokeStyle = 'rgba(0,0,0,.4)'; c.beginPath(); c.moveTo(x - 3, y); c.lineTo(x + 3, y); c.stroke(); }
          for (let i = 0; i < 4; i++) { const an = t * 2.4 + i * Math.PI / 2; c.strokeStyle = '#5a666b'; c.lineWidth = 3; c.beginPath(); c.moveTo(cx, dy); c.lineTo(cx + Math.cos(an) * R, dy + Math.sin(an) * R); c.stroke(); } c.lineWidth = 1;
          if (g.crack && g.crack < 40 && Math.random() < 0.4) { c.fillStyle = '#ffd36b'; c.beginPath(); c.arc(cx + rnd(-R, R) * 0.6, dy + rnd(0, R * 0.6), 2, 0, 7); c.fill(); }
          if (g.temp > hi + 0.04) smoke(c, parts, cx, dy - R, R * 0.6);
          // colour strip with target band
          const sx = 46, sw = W - 46 - 70, sy = H - 26; const gr = c.createLinearGradient(sx, 0, sx + sw, 0); gr.addColorStop(0, '#8fa45a'); gr.addColorStop(0.35, '#c9a46a'); gr.addColorStop(0.7, '#6a3a1c'); gr.addColorStop(1, '#120a06'); c.fillStyle = gr; c.fillRect(sx, sy, sw, 10);
          c.strokeStyle = g.mk; c.lineWidth = 2; c.strokeRect(sx + sw * (g.tgt - 0.04), sy - 3, sw * 0.08, 16); c.lineWidth = 1; c.fillStyle = '#fff'; c.fillRect(sx + sw * clamp(g.r, 0, 1) - 1.5, sy - 6, 3, 22);
          txt(c, 'GREEN', sx, sy - 6, { s: 9 }); txt(c, 'TARGET', sx + sw * g.tgt, sy - 6, { s: 9, a: 'center', c: g.mk }); txt(c, 'BURNT', sx + sw, sy - 6, { s: 9, a: 'right' });
        }
      },
      score: g => score(g)
    };
    function score(g) {
      const stab = g.n ? g.acc / g.n : 0;
      if (sc === 'roast') return clamp(credit(g.r, g.tgt - 0.04, g.tgt + 0.04, 0.16) * 0.7 + stab * 0.15 + (1 - Math.min(1, g.scorch * 1.5)) * 0.15, 0, 1);
      if (sc === 'wort') { const hp = g.hops.filter(h => h.st === 2).length / 3; return clamp(stab * 0.7 * 1.08 + hp * 0.3 - g.boils * 0.15, 0, 1); }
      return clamp(stab * 1.08, 0, 1);
    }
  }
  const EVT = {
    pot: [['Fruit added: it cools', -0.16], ['Sugar dissolving', -0.1], ['It thickens and catches', 0.12]],
    wort: [['Cold water top-up', -0.15], ['Lid steam trapped', 0.12]],
    melange: [['Cold nibs tipped in', -0.15], ['Friction heat building', 0.12]],
    oil: [['Fresh herbs added', -0.12], ['Room warming up', 0.1]],
    cooker: [['Cold night', -0.12], ['Hot afternoon', 0.1]],
    fan: [['Humid day', -0.12], ['Dry wind outside', 0.1]],
    roast: [['Batch tumbling: heat drops', -0.12], ['Drum heats up', 0.1]]
  };
  function hop(c) { c.fillStyle = '#9bd25a'; for (let i = 0; i < 4; i++) { c.beginPath(); c.ellipse(0, -8 + i * 5, 9 - i * 1.6, 5, 0, 0, 7); c.fill(); c.strokeStyle = '#5a8a2a'; c.stroke(); } }
  function smoke(c, parts, x, y, w) { for (let i = 0; i < 4; i++) { const k = (performance.now() / 1000 * 0.6 + i / 4) % 1; c.fillStyle = `rgba(160,160,160,${0.25 * (1 - k)})`; c.beginPath(); c.arc(x + Math.sin(i * 3 + k * 4) * w * 0.4, y - k * 40, 8 + k * 14, 0, 7); c.fill(); } }

  /* ---------- spirit still: run the heat, switch jars on the colour changes ---------- */
  function mStill(cfg) {
    const lo = cfg.lo, hi = cfg.hi, bands = cfg.bands;
    return {
      T: 34,
      init(g) { g.sl = slider(g); g.sl.v = 0.3; g.el = 0.25; g.temp = 0.2; g.v = 0; g.jar = 0; g.taps = []; g.b = [rnd(0.12, 0.2), rnd(0.62, 0.74)]; g.acc = 0; g.n = 0; g.smear = 0; g.drops = []; g.tip('Bring it up to a steady run'); g.nextEv = rnd(4, 6); g.off = 0; g.offT = 0; },
      down(g, p) { if (g.sl.down(p)) return; if (g.jar < 2 && g.v > 0.02) { g.taps.push(g.v); g.jar++; tick('buy'); g.say(`Jar ${g.jar + 1}: ${bands[g.jar][0]}`); } },
      move(g, p) { g.sl.move(p); }, up(g) { g.sl.up(); },
      step(g, dt) {
        g.el += (g.sl.v - g.el) * dt / 1.1;
        g.nextEv -= dt; if (g.nextEv <= 0) { g.nextEv = rnd(4, 6); const e = [['Cooling water warms', 0.1], ['Draught from the door', -0.12]][Math.floor(Math.random() * 2)]; g.off = e[1]; g.offT = 2.2; g.say(e[0]); }
        if (g.offT > 0) { g.offT -= dt; if (g.offT <= 0) g.off = 0; }
        g.temp += (clamp(g.el + g.off, 0, 1.05) - g.temp) * dt / 1.6;
        const rate = Math.max(0, g.temp - 0.42) * 0.42; g.v += rate * dt;
        if (rate > 0) { g.acc += credit(g.temp, lo, hi) * dt; g.n += dt; if (g.temp > hi) g.smear += (g.temp - hi) * dt; }
        if (Math.random() < rate * dt * 260) g.drops.push({ y: 0, c: bands[g.v < g.b[0] ? 0 : g.v < g.b[1] ? 1 : 2][1] });
        for (let i = g.drops.length - 1; i >= 0; i--) { g.drops[i].y += dt * 140; if (g.drops[i].y > 60) g.drops.splice(i, 1); }
        if (rate > 0 && g.n > 0.3) g.tip(g.temp > hi ? 'Too hot: the run smears' : g.temp < lo ? 'Barely running' : 'Watch the colour, tap to switch');
        if (g.v >= 1) g.end(this.score(g));
      },
      prog: g => g.v,
      draw(g, c) {
        const { W, H } = g, t = g.t; gauge(c, 12, 22, 18, H - 52, clamp(g.temp, 0, 1), lo, hi, g.mk, 'HEAT'); g.sl.draw(c);
        const bx = 62, by = H * 0.62, R = Math.min(30, H * 0.12);
        flame(c, bx, by + R + 14, R * 1.4, g.el, t);
        c.fillStyle = '#b8743a'; c.beginPath(); c.arc(bx, by, R, 0, 7); c.fill(); c.fillStyle = 'rgba(255,220,180,.25)'; c.beginPath(); c.arc(bx - R * 0.35, by - R * 0.35, R * 0.35, 0, 7); c.fill();
        c.fillStyle = '#9a5e2e'; c.fillRect(bx - 7, 30, 14, by - R - 26); c.fillStyle = '#c88a4a'; c.beginPath(); c.arc(bx, 34, 13, 0, 7); c.fill();
        const jw = 32, gap = 7, jc = (bx + R + W - 56) / 2 + 6, jarX = i => jc + (i - 1) * (jw + gap), sx = jarX(g.jar); c.strokeStyle = '#b8743a'; c.lineWidth = 5; c.beginPath(); c.moveTo(bx + 10, 34); c.lineTo(sx, 44); c.lineTo(sx, 70); c.stroke(); c.lineWidth = 1;
        c.fillStyle = '#5d6b72'; c.fillRect(bx + 40, 38, sx - bx - 40, 10);
        for (const d of g.drops) { c.fillStyle = d.c; c.beginPath(); c.arc(sx, 72 + d.y, 2.4, 0, 7); c.fill(); }
        // jars
        const jy = H - 28;
        for (let i = 0; i < 3; i++) {
          const x = jarX(i), fill = i < g.jar ? (i === 0 ? g.taps[0] : g.taps[1] - g.taps[0]) : i === g.jar ? g.v - (g.taps[g.jar - 1] || 0) : 0;
          const hgt = Math.min(1, fill / 0.6) * 46; const col = i === 0 ? bands[0][1] : i === 1 ? bands[1][1] : bands[2][1];
          c.fillStyle = rgba(col.startsWith('#') ? col : '#3cf0c8', 0.55); c.fillRect(x - jw / 2 + 2, jy - hgt, jw - 4, hgt);
          glass(c, () => { c.beginPath(); c.rect(x - jw / 2, jy - 50, jw, 50); });
          txt(c, bands[i][0].toUpperCase(), x, jy + 12, { s: 9, a: 'center', c: i === g.jar ? '#fff' : '#6f8f99' });
        }
        txt(c, 'TAP TO SWITCH JAR', (bx + sx) / 2 + 10, H * 0.42, { s: 10, a: 'center', c: rgba(g.mk, 0.7) });
      },
      score(g) { const d0 = g.taps[0] == null ? 0.25 : Math.abs(g.taps[0] - g.b[0]), d1 = g.taps[1] == null ? 0.25 : Math.abs(g.taps[1] - g.b[1]); const cuts = (Math.max(0, 1 - d0 * 7) + Math.max(0, 1 - d1 * 7)) / 2; const stab = g.n ? g.acc / g.n : 0; return clamp(cuts * 0.6 + stab * 0.4 - g.smear * 0.4, 0, 1); }
    };
  }

  /* ---------- separating funnel (shared by the steam still and the extractor) ---------- */
  // a cone: volume ~ h², so the level falls faster near the tap
  function funnelDraw(c, g, x, top, h, w, vol, ifc, cTop, cBot, haze, line) {
    const lvl = v => Math.sqrt(clamp(v, 0, 1)); // 0..1 height from tip
    const tipY = top + h; const wAt = u => w * u; const Y = u => tipY - u * h;
    const path = () => { c.beginPath(); c.moveTo(x, tipY); c.lineTo(x - w / 2, top); c.lineTo(x + w / 2, top); c.closePath(); };
    const L = lvl(vol), I = lvl(Math.min(ifc, vol));
    c.save(); path(); c.clip();
    c.fillStyle = cTop; c.fillRect(x - w, Y(L), 2 * w, (L - I) * h);
    c.fillStyle = cBot; c.fillRect(x - w, Y(I), 2 * w, I * h);
    if (haze > 0) { c.fillStyle = `rgba(240,240,230,${haze * 0.5})`; c.fillRect(x - w, Y(L), 2 * w, L * h); }
    c.restore();
    glass(c, path);
    if (L > 0) { c.strokeStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.moveTo(x - wAt(I) / 2, Y(I)); c.lineTo(x + wAt(I) / 2, Y(I)); c.stroke(); }
    if (line != null) { const ly = Y(lvl(line)); c.setLineDash([4, 3]); c.strokeStyle = g.mk; c.beginPath(); c.moveTo(x - w / 2 - 10, ly); c.lineTo(x + w / 2 + 10, ly); c.stroke(); c.setLineDash([]); }
    c.fillStyle = '#5d6b72'; c.fillRect(x - 3, tipY, 6, 18); c.fillStyle = '#2b3438'; c.fillRect(x - 10, tipY + 6, 20, 6);
    return tipY + 24;
  }
  function drainStep(g, dt, open) { // returns drained volume this frame
    if (!open || g.vol <= 0) return 0; const d = Math.min(g.vol, dt * 0.16); g.vol -= d; g.ifc = Math.max(0, g.ifc - d); return d;
  }
  function mSteam(cfg) {
    const lo = cfg.lo, hi = cfg.hi;
    return {
      T: 30,
      init(g) { g.sl = slider(g, 'Steam'); g.sl.v = 0.3; g.el = 0.25; g.temp = 0.2; g.acc = 0; g.n = 0; g.oil = 0; g.haze = 0; g.ph = 1; g.vol = 0.05; g.ifc = 0.05; g.held = false; g.relT = 0; g.lost = 0; g.tip('Bring the steam up and hold it'); g.off = 0; g.offT = 0; g.nextEv = rnd(3, 4); },
      down(g, p) { if (g.ph === 1) { g.sl.down(p); return; } if (g.ph === 2) { g.held = true; tick('water'); } },
      move(g, p) { g.sl.move(p); },
      up(g) { g.sl.up(); if (g.ph === 2 && g.held) { g.held = false; if (g.vol < g.v0 - 0.02) { g.ph = 3; g.relT = 0.6; } } },
      step(g, dt) {
        if (g.ph === 1) {
          g.el += (g.sl.v - g.el) * dt / 1.1;
          g.nextEv -= dt; if (g.nextEv <= 0) { g.nextEv = rnd(3.5, 5); const e = [['Plant charge packs down', 0.12], ['Fresh water added', -0.14]][Math.floor(Math.random() * 2)]; g.off = e[1]; g.offT = 2.2; g.say(e[0]); }
          if (g.offT > 0) { g.offT -= dt; if (g.offT <= 0) g.off = 0; }
          g.temp += (clamp(g.el + g.off, 0, 1.05) - g.temp) * dt / 1.5;
          const cr = credit(g.temp, lo, hi); g.acc += cr * dt; g.n += dt;
          const flow = Math.max(0, g.temp - 0.35); g.vol = Math.min(0.92, g.vol + flow * dt * 0.09);
          g.oil += cr * dt * 0.012; if (g.temp > hi + 0.04) g.haze = Math.min(1, g.haze + dt * 0.35); else g.haze = Math.max(0, g.haze - dt * 0.15);
          g.ifc = Math.max(0.02, g.vol - g.oil);
          if (g.t >= 13) { g.ph = 2; g.sl.off = true; g.v0 = g.vol; g.line = g.vol - g.ifc; g.ifc0 = g.ifc; g.say('Drain the water'); g.tip('Hold to open the tap. Let go on the line'); }
        } else if (g.ph === 2) { const before = g.ifc; drainStep(g, dt, g.held); if (g.held && before <= 0) g.lost += dt * 0.16; }
        else if (g.ph === 3) { g.relT -= dt; if (g.relT <= 0) g.end(this.score(g)); }
      },
      draw(g, c) {
        const { W, H } = g, t = g.t;
        if (g.ph === 1) { gauge(c, 12, 22, 18, H - 52, clamp(g.temp, 0, 1), lo, hi, g.mk, 'STEAM'); g.sl.draw(c); }
        const bx = 76, by = H * 0.6, bw = 64;
        flame(c, bx, by + 50, bw, g.ph === 1 ? g.el : 0, t);
        c.fillStyle = '#b8743a'; rr(c, bx - bw / 2, by - 30, bw, 76, 10); c.fill(); c.fillStyle = 'rgba(255,220,180,.2)'; c.fillRect(bx - bw / 2 + 6, by - 24, 8, 60);
        for (let i = 0; i < 9; i++) { c.fillStyle = '#4a7a3a'; c.fillRect(bx - bw / 2 + 10 + (i * 17 % (bw - 20)), by - 20 + (i * 11 % 50), 9, 3); }
        const fx = W * 0.58, ftop = 46, fh = H * 0.5, fw = Math.min(110, W * 0.3);
        c.strokeStyle = '#b8743a'; c.lineWidth = 5; c.beginPath(); c.moveTo(bx, by - 30); c.lineTo(bx, 30); c.lineTo(fx, 30); c.lineTo(fx, ftop - 6); c.stroke(); c.lineWidth = 1;
        if (g.ph === 1 && g.temp > 0.35) for (let i = 0; i < 4; i++) { const k = (t * (0.5 + g.temp) + i / 4) % 1; c.fillStyle = `rgba(230,245,255,${0.35 * (1 - k)})`; c.beginPath(); c.arc(bx + (fx - bx) * k, 30, 4, 0, 7); c.fill(); }
        const ty = funnelDraw(c, g, fx, ftop, fh, fw, g.vol, g.ifc, 'rgba(255,205,80,.9)', 'rgba(110,180,255,.45)', g.haze, g.ph >= 2 ? g.line : null);
        if (g.ph >= 2 && g.held) { c.fillStyle = 'rgba(110,180,255,.7)'; c.fillRect(fx - 2, ty - 6, 4, H - ty); }
        txt(c, 'OIL', fx + fw / 2 + 8, ftop + 14, { s: 9, c: '#ffd36b' }); txt(c, 'WATER', fx + fw / 2 + 8, ftop + 30, { s: 9, c: '#7fb6ff' });
        if (g.ph === 1 && g.haze > 0.2) txt(c, 'TOO HARD · MILKY', fx, ftop - 14, { s: 10, a: 'center', c: '#ff6b6b' });
        if (g.ph === 2 && !g.held) txt(c, 'HOLD TO DRAIN', fx, H - 8, { s: 11, w: 700, a: 'center', c: g.mk });
      },
      score(g) { const stab = g.n ? g.acc / g.n : 0, d = g.ph >= 2 ? Math.abs(g.ifc - 0) + g.lost * 3 : 0.3; const drain = g.ph >= 2 ? Math.max(0, 1 - d / Math.max(0.05, g.ifc0) * 1.2) : 0; return clamp(stab * 0.45 * 1.08 + (1 - g.haze) * 0.15 + drain * 0.4, 0, 1); }
    };
  }
  function mSep(cfg) {
    return {
      T: 40,
      init(g) { g.pass = 0; g.res = []; g.reset = () => { g.ph = 0; g.mixv = 0; g.settle = 0; g.vol = 0.8; g.ifc = rnd(0.42, 0.55); g.ifc0 = g.ifc; g.held = false; g.lost = 0; g.tip('Swipe side to side to shake'); }; g.reset(); },
      down(g) { if (g.ph === 2) { g.held = true; tick('water'); } },
      move(g, p) { if (g.ph === 0 && p.down) { g.mixv = Math.min(1, g.mixv + Math.abs(p.dx) / g.W * 0.35); g.tilt = clamp(p.vx / 1600, -0.25, 0.25); } },
      up(g) { if (g.ph === 2 && g.held) { g.held = false; if (g.vol < 0.78) { const d = g.ifc > 0 ? g.ifc : g.lost * 2; g.res.push(Math.max(0, 1 - d / g.ifc0 * 1.4)); g.pass++; tick(d < 0.05 ? 'buy' : 'tick'); g.say(d < 0.04 ? 'Clean cut' : g.ifc > 0 ? 'Some bottom layer left' : 'Lost some top layer'); if (g.pass >= 2) { g.ph = 3; g.wait = 0.8; } else { g.ph = 4; g.wait = 0.9; } } } },
      step(g, dt) {
        g.tilt = (g.tilt || 0) * 0.9;
        if (g.ph === 0) { g.mixv = Math.max(0, g.mixv - dt * 0.05); if (g.mixv >= 1) { g.ph = 1; g.settle = 0; g.say('Let it settle'); g.tip('Layers separating…'); } }
        else if (g.ph === 1) { g.settle += dt / 1.6; if (g.settle >= 1) { g.ph = 2; g.tip('Hold to drain. Let go when the line reaches the tap'); } }
        else if (g.ph === 2) { const before = g.ifc; drainStep(g, dt, g.held); if (g.held && before <= 0) g.lost += dt * 0.16; }
        else if (g.ph === 4) { g.wait -= dt; if (g.wait <= 0) { g.reset(); g.say('Second wash'); } }
        else if (g.ph === 3) { g.wait -= dt; if (g.wait <= 0) g.end(this.score(g)); }
      },
      prog: g => (g.pass + (g.ph >= 2 ? 0.6 : g.ph === 1 ? 0.4 : g.mixv * 0.3)) / 2,
      draw(g, c) {
        const { W, H } = g, fx = W / 2, ftop = 30, fh = H * 0.62, fw = Math.min(150, W * 0.42);
        c.save(); c.translate(fx, ftop + fh / 2); c.rotate(g.tilt || 0); c.translate(-fx, -(ftop + fh / 2));
        const mixed = g.ph === 0 ? 1 : g.ph === 1 ? 1 - g.settle : 0;
        const ty = funnelDraw(c, g, fx, ftop, fh, fw, g.vol, g.ph <= 1 ? lerp(g.ifc, g.vol, mixed * 0.5) : g.ifc, mixed > 0.3 ? 'rgba(170,200,160,.75)' : 'rgba(200,230,150,.7)', mixed > 0.3 ? 'rgba(150,190,170,.7)' : 'rgba(80,140,230,.55)', 0, g.ph === 2 ? 0 : null);
        c.restore();
        if (g.held) { c.fillStyle = 'rgba(80,140,230,.7)'; c.fillRect(fx - 2, ty - 6, 4, H - ty); }
        if (g.ph === 0) { c.fillStyle = '#0b1c22'; c.fillRect(30, H - 22, W - 60, 8); c.fillStyle = g.mk; c.fillRect(30, H - 22, (W - 60) * g.mixv, 8); txt(c, 'SHAKE', 30, H - 28, { s: 9 }); }
        if (g.ph === 2 && !g.held) txt(c, 'HOLD TO DRAIN', fx, H - 8, { s: 11, w: 700, a: 'center', c: g.mk });
        txt(c, `WASH ${Math.min(2, g.pass + 1)} / 2`, 12, 18, { s: 10 });
      },
      score(g) { const r = g.res.length ? g.res.reduce((a, b) => a + b, 0) / 2 : 0; return clamp(r * 1.05, 0, 1); }
    };
  }

  /* ---------- press: drag the lever, the material yields ---------- */
  function mPress(cfg) {
    const tabs = cfg.mode === 'tabs', lo = tabs ? 0.6 : 0.55, hi = tabs ? 0.74 : 0.72;
    return {
      T: tabs ? 18 : 14,
      init(g) { g.lev = 0; g.yld = 0; g.pr = 0; g.acc = 0; g.n = 0; g.burst = 0; g.flow = 0; g.tab = 0; g.hold = 0; g.tabSc = []; g.tabAcc = 0; g.tip('Drag down to press'); },
      move(g, p) { if (p.down) g.lev = clamp(g.lev + p.dy / (g.H * 0.9), 0, 1); },
      step(g, dt) {
        if (tabs) {
          g.pr = clamp((g.lev - 0.15) * 1.6 + Math.sin(g.t * 9) * 0.012, 0, 1);
          if (g.pr > 0.92) { g.tabSc.push(0); g.say('Cracked'); tick('snip'); next(g); }
          else if (g.pr >= lo && g.pr <= hi) { g.hold += dt; g.tabAcc += credit(g.pr, lo + 0.03, hi - 0.03, 0.05) * dt; if (g.hold >= 0.9) { g.tabSc.push(g.tabAcc / g.hold); tick('buy'); g.say(`Tab ${g.tab + 1} done`); next(g); } }
          else if (g.hold > 0) { g.hold = Math.max(0, g.hold - dt * 2); g.tabAcc = Math.max(0, g.tabAcc - dt * 2); }
          if (g.tab >= 5) g.end(this.score(g));
          g.tip(g.pr < lo ? 'Press down into the band' : g.pr > hi ? 'Ease off' : 'Hold it…');
        } else {
          g.pr = clamp((g.lev - g.yld) * 2.3, 0, 1);
          g.yld += g.pr * dt * 0.045; g.flow += Math.max(0, g.pr - 0.3) * dt;
          if (g.pr > 0.93) { g.burst++; g.yld += 0.25; g.say('Bag blew out!'); tick('snip'); }
          g.acc += credit(g.pr, lo, hi) * dt; g.n += dt;
          g.tip(g.pr < lo ? 'Push further: it is giving' : g.pr > hi ? 'Too much pressure' : 'Good pressure, keep it there');
        }
      },
      draw(g, c) {
        const { W, H } = g, cx = W * 0.55; gauge(c, 12, 22, 18, H - 52, g.pr, lo, hi, g.mk, 'PRESSURE');
        const frameT = 20, base = H - 40, gap = 70 - (tabs ? g.lev * 40 : (g.lev - g.yld * 0.6) * 46);
        c.fillStyle = '#2b3438'; c.fillRect(cx - 80, frameT, 10, base - frameT + 14); c.fillRect(cx + 70, frameT, 10, base - frameT + 14); c.fillRect(cx - 80, frameT, 160, 12);
        const plate = base - 16 - clamp(gap, 6, 80);
        c.fillStyle = steel(c, cx - 64, 0, 128, 0); c.fillRect(cx - 64, plate - 14, 128, 14); c.fillRect(cx - 6, frameT + 12, 12, plate - frameT - 26);
        c.fillStyle = steel(c, cx - 64, 0, 128, 0); c.fillRect(cx - 64, base - 2, 128, 14);
        if (g.pr > 0.05 && !tabs) { c.fillStyle = `rgba(255,${120 + g.pr * 80},60,.25)`; c.fillRect(cx - 64, plate - 2, 128, 2); c.fillRect(cx - 64, base - 4, 128, 2); }
        if (tabs) {
          const th = clamp(base - 2 - plate, 4, 40); c.fillStyle = g.pr > 0.85 ? '#ff8a8a' : '#f2ede2'; rr(c, cx - 20, base - 2 - th, 40, th, 4); c.fill();
          for (let i = 0; i < 5; i++) { const s = g.tabSc[i]; c.fillStyle = s == null ? '#1a2a30' : s === 0 ? '#ff5a6b' : g.mk; c.beginPath(); c.arc(W - 60 + (i % 3) * 18, 28 + Math.floor(i / 3) * 18, 6, 0, 7); c.fill(); }
          if (g.hold > 0) { c.strokeStyle = g.mk; c.lineWidth = 3; c.beginPath(); c.arc(cx, frameT + 40, 14, -Math.PI / 2, -Math.PI / 2 + g.hold / 0.9 * Math.PI * 2); c.stroke(); c.lineWidth = 1; }
        } else {
          const th = clamp(base - 2 - plate, 3, 40); c.fillStyle = '#d8d0b8'; c.fillRect(cx - 34, base - 2 - th, 68, th);
          const pud = Math.min(56, g.flow * 26); c.fillStyle = 'rgba(255,190,60,.9)'; c.beginPath(); c.ellipse(cx - 34 - pud * 0.3, base - 1, pud * 0.5, 3, 0, 0, 7); c.ellipse(cx + 34 + pud * 0.3, base - 1, pud * 0.5, 3, 0, 0, 7); c.fill();
        }
        // lever handle
        const ly = 40 + g.lev * (H - 110); c.strokeStyle = '#8a979d'; c.lineWidth = 6; c.beginPath(); c.moveTo(cx + 80, frameT + 20); c.lineTo(W - 34, ly); c.stroke(); c.lineWidth = 1;
        c.fillStyle = g.pr > hi ? '#ff6b6b' : g.mk; c.beginPath(); c.arc(W - 34, ly, 13, 0, 7); c.fill(); txt(c, '↕', W - 34, ly + 4, { s: 12, w: 700, a: 'center', c: '#031014' });
      },
      score(g) { if (tabs) return clamp(g.tabSc.reduce((a, b) => a + b, 0) / 5 * 1.05, 0, 1); return clamp((g.n ? g.acc / g.n : 0) * 1.1 - g.burst * 0.18, 0, 1); }
    };
    function next(g) { g.tab++; g.hold = 0; g.tabAcc = 0; g.lev = 0; }
  }

  /* ---------- pump: strokes against a leak ---------- */
  function mPump(cfg) {
    const lo = 0.6, hi = 0.78;
    return {
      T: 15,
      init(g) { g.v = 0.1; g.h = 0; g.acc = 0; g.n = 0; g.leak = 1; g.leakT = 0; g.ice = 1; g.next = rnd(4, 6); g.tip('Drag the handle down, then up again'); },
      move(g, p) { if (!p.down) return; const nh = clamp(g.h + p.dy / (g.H * 0.55), 0, 1); if (nh > g.h) g.v = Math.min(1, g.v + (nh - g.h) * 0.2); g.h = nh; },
      step(g, dt) {
        g.next -= dt; if (g.next <= 0) { g.next = rnd(4, 6); g.leak = 2.6; g.leakT = 2; g.say('Seal hissing'); }
        if (g.leakT > 0) { g.leakT -= dt; if (g.leakT <= 0) g.leak = 1; }
        g.v = Math.max(0, g.v - dt * (0.045 + g.v * 0.08) * g.leak);
        const cr = credit(g.v, lo, hi); g.acc += cr * dt; g.n += dt; g.ice = Math.max(0, g.ice - cr * dt / 12);
        if (g.v > 0.9) g.tip('Too deep: ease off'); else if (g.v < lo) g.tip('Pump more'); else g.tip('Hold it there');
        if (!g.p.down) g.h = Math.max(0, g.h - dt * 2);
      },
      draw(g, c) {
        const { W, H } = g; gauge(c, 12, 22, 18, H - 52, g.v, lo, hi, g.mk, 'VACUUM');
        const cx = W * 0.42, cy = H * 0.52, R = Math.min(70, H * 0.28);
        c.fillStyle = '#d9dcd8'; rr(c, cx - R - 18, cy - R - 18, 2 * R + 36, 2 * R + 36, 12); c.fill(); c.fillStyle = '#0b1418'; c.beginPath(); c.arc(cx, cy, R, 0, 7); c.fill();
        for (let i = 0; i < 3; i++) { const y = cy - R * 0.5 + i * R * 0.5; c.fillStyle = '#5d6b72'; c.fillRect(cx - R * 0.75, y + 8, R * 1.5, 2); for (let k = 0; k < 4; k++) { const x = cx - R * 0.55 + k * R * 0.37; c.fillStyle = '#e8507a'; c.beginPath(); c.arc(x, y + 3, 7, 0, 7); c.fill(); c.fillStyle = `rgba(235,250,255,${g.ice * 0.85})`; c.beginPath(); c.arc(x, y + 3, 7.5, 0, 7); c.fill(); } }
        glass(c, () => { c.beginPath(); c.arc(cx, cy, R, 0, 7); });
        txt(c, `ICE ${Math.round(g.ice * 100)}%`, cx, cy + R + 32, { s: 10, a: 'center', c: '#bfe3ec' });
        const px = W - 44, top = 30, hy = top + 20 + g.h * (H - 110);
        c.fillStyle = '#2b3438'; c.fillRect(px - 10, top + 30, 20, H - 70); c.strokeStyle = '#8a979d'; c.lineWidth = 3; c.beginPath(); c.moveTo(px, hy); c.lineTo(px, top + 30); c.stroke(); c.lineWidth = 1;
        c.strokeStyle = '#5d6b72'; c.lineWidth = 3; c.beginPath(); c.moveTo(px - 10, H - 50); c.quadraticCurveTo(cx + R + 40, H - 20, cx + R + 18, cy); c.stroke(); c.lineWidth = 1;
        c.fillStyle = g.mk; rr(c, px - 26, hy - 9, 52, 18, 5); c.fill(); txt(c, '↕', px, hy + 4, { s: 12, w: 700, a: 'center', c: '#031014' });
      },
      score: g => clamp((g.n ? g.acc / g.n : 0) * 1.12, 0, 1)
    };
  }

  /* ---------- crock: keep it under the brine ---------- */
  function mCrock() {
    return {
      T: 15,
      init(g) { g.pcs = Array.from({ length: 9 }, (_, i) => ({ x: 0.12 + (i % 5) * 0.19 + rnd(-0.04, 0.04), d: rnd(0.25, 0.85), v: 0, r: rnd(9, 13), exp: 0, a: rnd(0, 6) })); g.film = []; g.bad = 0; g.next = 1.2; g.nextF = 3; g.tip('Tap floating pieces · swipe film'); },
      down(g, p) { this.hit(g, p); },
      move(g, p) { if (!p.down) return; const L = this.lay(g); for (const f of g.film) if (Math.abs(p.y - L.surf) < 22 && Math.abs(p.x - (L.x0 + f.x * L.w)) < f.w * 0.6 + 10) { f.a -= Math.abs(p.dx) / 40; } },
      hit(g, p) { const L = this.lay(g); let best = null, bd = 1e9; for (const q of g.pcs) { const x = L.x0 + q.x * L.w, y = L.surf + q.d * L.h; const d = Math.hypot(p.x - x, p.y - y); if (d < q.r * 2.4 && d < bd) { bd = d; best = q; } } if (best) { best.v = 0; best.d = Math.min(0.9, best.d + 0.45); tick('tick'); } },
      lay(g) { const w = Math.min(220, g.W * 0.7), x0 = (g.W - w) / 2, surf = 64, h = g.H - surf - 30; return { w, x0, surf, h }; },
      step(g, dt) {
        g.next -= dt; if (g.next <= 0) { g.next = rnd(0.9, 1.6); const q = g.pcs[Math.floor(Math.random() * g.pcs.length)]; if (q.v <= 0) q.v = rnd(0.12, 0.22); }
        g.nextF -= dt; if (g.nextF <= 0) { g.nextF = rnd(2.8, 4); g.film.push({ x: rnd(0.15, 0.85), w: rnd(26, 44), a: 1 }); }
        for (const q of g.pcs) { q.d -= q.v * dt; if (q.d < -0.03) { q.d = -0.03; q.exp += dt; g.bad += dt; } }
        for (let i = g.film.length - 1; i >= 0; i--) { const f = g.film[i]; if (f.a <= 0) { g.film.splice(i, 1); tick('tick'); continue; } g.bad += dt * 0.6; f.w = Math.min(70, f.w + dt * 3); }
      },
      draw(g, c) {
        const { W, H } = g, L = this.lay(g);
        c.fillStyle = '#6b4a32'; rr(c, L.x0 - 14, L.surf - 26, L.w + 28, L.h + 46, 16); c.fill(); c.fillStyle = '#7d5a3e'; c.fillRect(L.x0 - 14, L.surf - 26, L.w + 28, 10);
        c.fillStyle = 'rgba(210,200,120,.38)'; c.fillRect(L.x0, L.surf, L.w, L.h); c.fillStyle = 'rgba(40,30,20,.6)'; c.fillRect(L.x0, L.surf - 16, L.w, 16);
        for (const q of g.pcs) { const x = L.x0 + q.x * L.w, y = L.surf + q.d * L.h; c.fillStyle = q.d < 0 ? (q.exp > 1.5 ? '#9a9a7a' : '#c8d88a') : '#a8c860'; c.save(); c.translate(x, y); c.rotate(q.a); c.beginPath(); c.ellipse(0, 0, q.r * 1.3, q.r * 0.6, 0, 0, 7); c.fill(); c.strokeStyle = 'rgba(255,255,255,.3)'; c.beginPath(); c.moveTo(-q.r, 0); c.lineTo(q.r, 0); c.stroke(); c.restore(); if (q.d < 0.02) { c.strokeStyle = '#ff6b6b'; c.beginPath(); c.arc(x, y, q.r * 1.7, 0, 7); c.stroke(); } }
        for (const f of g.film) { c.fillStyle = `rgba(245,245,235,${0.75 * f.a})`; c.beginPath(); c.ellipse(L.x0 + f.x * L.w, L.surf + 1, f.w * 0.6, 4, 0, 0, 7); c.fill(); }
        c.strokeStyle = 'rgba(255,255,255,.4)'; c.beginPath(); c.moveTo(L.x0, L.surf); c.lineTo(L.x0 + L.w, L.surf); c.stroke(); txt(c, 'BRINE LINE', L.x0 + L.w + 4, L.surf - 4, { s: 8, c: '#bfe3ec' });
        // exposure meter
        const m = clamp(g.bad / 10, 0, 1); txt(c, 'AIR EXPOSURE', 12, 18, { s: 9 }); c.fillStyle = '#0b1c22'; c.fillRect(12, 24, 90, 6); c.fillStyle = m > 0.5 ? '#ff6b6b' : g.mk; c.fillRect(12, 24, 90 * m, 6);
      },
      score: g => clamp(1.05 - g.bad / 10, 0, 1)
    };
  }

  /* ---------- siphon: rack the wine off the sediment ---------- */
  function mSiphon() {
    return {
      T: 18,
      init(g) { g.lvl = 0.92; g.sed = 0.12; g.tipY = 0.6; g.cloud = 0; g.flowing = true; g.got = 0; g.tip('Drag the tip down as the level drops'); },
      down(g, p) { this.set(g, p); }, move(g, p) { if (p.down) this.set(g, p); },
      set(g, p) { const L = this.lay(g); g.tipY = clamp((L.bot - p.y) / L.h, 0, 1); },
      lay(g) { const h = g.H - 60, bot = g.H - 22; return { h, bot, x: g.W * 0.42, w: Math.min(150, g.W * 0.42) }; },
      step(g, dt) {
        const air = g.tipY > g.lvl, inSed = g.tipY < g.sed + 0.015;
        if (air) { if (g.flowing) { g.flowing = false; g.say('Air in the line'); } } else if (!g.flowing) g.flowing = true;
        if (g.flowing) { const d = Math.min(g.lvl - g.sed, dt * 0.075); g.lvl -= d; if (inSed) { g.cloud += d * 6; } else g.got += d; }
        if (g.tipY < g.sed + 0.05 && !air) g.sedPuff = Math.min(1, (g.sedPuff || 0) + dt * (inSed ? 2 : 0.4)); else g.sedPuff = Math.max(0, (g.sedPuff || 0) - dt);
        g.tip(air ? 'Dip the tip back in' : inSed ? 'In the sediment! Lift a little' : 'Follow the level down');
        if (g.lvl - g.sed < 0.012) g.end(this.score(g));
      },
      draw(g, c) {
        const { W, H } = g, L = this.lay(g), Y = u => L.bot - u * L.h;
        const path = () => { c.beginPath(); c.moveTo(L.x - L.w / 2, L.bot); c.lineTo(L.x - L.w / 2, Y(0.85)); c.quadraticCurveTo(L.x - L.w / 2, Y(1), L.x - 14, Y(1.02)); c.lineTo(L.x + 14, Y(1.02)); c.quadraticCurveTo(L.x + L.w / 2, Y(1), L.x + L.w / 2, Y(0.85)); c.lineTo(L.x + L.w / 2, L.bot); c.closePath(); };
        c.save(); path(); c.clip();
        c.fillStyle = 'rgba(150,20,50,.85)'; c.fillRect(0, Y(g.lvl), W, (g.lvl - g.sed) * L.h);
        c.fillStyle = '#5a3a2a'; c.fillRect(0, Y(g.sed), W, g.sed * L.h);
        if (g.sedPuff > 0) { c.fillStyle = `rgba(120,80,60,${g.sedPuff * 0.6})`; c.fillRect(0, Y(g.sed + 0.08), W, 0.08 * L.h); }
        c.restore(); glass(c, path);
        const tx = L.x + 12, ty = Y(g.tipY);
        c.strokeStyle = 'rgba(230,240,245,.85)'; c.lineWidth = 4; c.beginPath(); c.moveTo(tx, ty); c.lineTo(tx, 22); c.quadraticCurveTo(tx, 10, tx + 30, 10); c.lineTo(W - 70, 10); c.lineTo(W - 70, H - 70); c.stroke(); c.lineWidth = 1;
        if (g.flowing) { c.strokeStyle = 'rgba(150,20,50,.9)'; c.lineWidth = 2; c.beginPath(); c.moveTo(tx, ty); c.lineTo(tx, 22); c.stroke(); c.lineWidth = 1; }
        c.fillStyle = '#fff'; c.beginPath(); c.arc(tx, ty, 5, 0, 7); c.fill(); c.strokeStyle = g.mk; c.lineWidth = 2; c.beginPath(); c.arc(tx, ty, 14, 0, 7); c.stroke(); c.lineWidth = 1;
        // receiving carboy
        const rx = W - 70, rh = Math.min(1, g.got / 0.8) * 60; c.fillStyle = mix('#961432', '#6a4a3a', clamp(g.cloud, 0, 1)); c.fillRect(rx - 26, H - 22 - rh, 52, rh); glass(c, () => { c.beginPath(); c.rect(rx - 26, H - 86, 52, 64); });
        txt(c, g.cloud > 0.1 ? 'CLOUDY' : 'CLEAR', rx, H - 8, { s: 9, a: 'center', c: g.cloud > 0.1 ? '#ff8a5a' : g.mk });
      },
      score: g => clamp(g.got / 0.8 * (1 - Math.min(0.7, g.cloud)) * 1.05, 0, 1)
    };
  }

  /* ---------- pour: hold to pour, let go on the line ---------- */
  function mPour(cfg) {
    const scale = cfg.mode === 'scale', N = scale ? 3 : 5;
    return {
      T: scale ? 22 : 24,
      init(g) {
        g.i = 0; g.lvl = 0; g.got = []; g.held = false; g.hT = 0; g.res = []; g.slide = 0; g.foam = 0; g.fz = 0; g.settle = 0;
        if (scale) { const a = rnd(0.42, 0.58), b = rnd(0.18, 0.3); g.lines = [a, a + b, 0.92]; } else g.line = 0.82;
        g.tip('Hold anywhere to pour');
      },
      down(g) { if (g.slide > 0 || g.settle > 0) return; g.held = true; g.hT = 0; tick('water'); },
      up(g) { if (!g.held) return; g.held = false; if (scale) { g.got.push(g.lvl); const err = Math.abs(g.lvl - g.lines[g.i]); g.res.push(Math.max(0, 1 - err * 7)); g.say(err < 0.03 ? 'Spot on' : err < 0.08 ? 'Close' : 'Off the mark'); g.i++; if (g.i >= N) { g.slide = 0.7; } } else { g.fz = rnd(0.03, 0.08); g.settle = 0.9; } },
      step(g, dt) {
        if (g.held) { g.hT += dt; const rate = (scale ? 0.09 : 0.12) * (1 + Math.min(1.6, g.hT * 0.9)); g.lvl += rate * dt; if (!scale && g.lvl > 1.02) { g.held = false; g.res.push(0); g.say('Overflow!'); g.lvl = 1.02; g.settle = 0.01; g.fz = 0; } if (scale && g.lvl > 1) this.up(g); }
        if (!scale && g.settle > 0) { g.settle -= dt; g.foam = g.fz * Math.sin(clamp(1 - g.settle / 0.9, 0, 1) * Math.PI) + g.fz * 0.4 * clamp(1 - g.settle / 0.9, 0, 1); if (g.settle <= 0) { if (g.res.length <= g.i) { const fin = g.lvl + g.fz * 0.4; const err = Math.abs(fin - g.line); g.res.push(fin > 1 ? 0 : Math.max(0, 1 - err * 9)); g.say(fin > 1 ? 'Foamed over' : err < 0.03 ? 'Perfect fill' : err < 0.07 ? 'Close' : 'Off the line'); } g.slide = 0.6; } }
        if (g.slide > 0) { g.slide -= dt; if (g.slide <= 0) { if (scale) return g.end(this.score(g)); g.i++; g.lvl = 0; g.foam = 0; if (g.i >= N) return g.end(this.score(g)); } }
        g.tip(scale ? (g.i < N ? `Pour: ${cfg.parts[g.i][0]}` : 'Done') : `Bottle ${Math.min(N, g.i + 1)} of ${N}`);
      },
      prog: g => g.i / N,
      draw(g, c) {
        const { W, H } = g, cx = W / 2;
        if (scale) {
          const bw = Math.min(200, W * 0.6), bx = cx - bw / 2, by = H - 40;
          c.fillStyle = '#2b3438'; rr(c, bx - 10, by, bw + 20, 22, 4); c.fill(); txt(c, `${Math.round(g.lvl * 250)} g`, cx, by + 16, { s: 12, w: 700, a: 'center', c: '#9effc8' });
          c.fillStyle = '#c9b48a'; c.beginPath(); c.ellipse(cx, by - 4, bw * 0.38, 10, 0, 0, 7); c.fill();
          // stacked bar
          const sx = 30, sw = W - 60, sy = 18; c.fillStyle = '#0b1c22'; c.fillRect(sx, sy, sw, 14);
          for (let k = 0; k <= Math.min(g.i, N - 1); k++) { const a = k ? g.got[k - 1] : 0, b = k < g.i ? g.got[k] : g.lvl; c.fillStyle = cfg.parts[k][1]; c.fillRect(sx + a * sw, sy, Math.max(0, b - a) * sw, 14); }
          for (let k = 0; k < N; k++) { const x = sx + g.lines[k] * sw; c.fillStyle = k === g.i ? '#fff' : 'rgba(255,255,255,.4)'; c.fillRect(x - 1, sy - 5, 2, 24); if (k === g.i) txt(c, cfg.parts[k][0].toUpperCase(), clamp(x, sx + 30, sx + sw - 30), sy + 32, { s: 10, w: 700, a: 'center', c: '#fff' }); }
          if (g.i < N) {
            const jx = cx, jy = 70; c.save(); c.translate(jx, jy); c.rotate(g.held ? 0.9 : 0.2); c.fillStyle = 'rgba(180,230,245,.12)'; c.strokeStyle = 'rgba(200,240,255,.5)'; rr(c, -18, -22, 36, 44, 5); c.fill(); c.stroke(); c.fillStyle = cfg.parts[g.i][1]; c.fillRect(-15, -4, 30, 23); c.restore();
            if (g.held) for (let k = 0; k < 14; k++) { c.fillStyle = cfg.parts[g.i][1]; c.fillRect(jx + 18 + Math.sin(k * 7 + g.t * 20) * 4, 86 + ((k * 13 + g.t * 160) % (by - 100)), 3, 3); }
          }
        } else {
          const off = g.slide > 0 ? (1 - g.slide / 0.6) * W * 0.6 : 0, bx = cx + off, bw = 52, bh = H * 0.56, by = H - 30;
          c.fillStyle = '#2b3438'; c.fillRect(0, by, W, 8); for (let x = (g.t * 40) % 20; x < W; x += 20) { c.fillStyle = '#1a2328'; c.fillRect(x, by + 2, 10, 4); }
          const path = () => { c.beginPath(); c.moveTo(bx - bw / 2, by); c.lineTo(bx - bw / 2, by - bh * 0.7); c.quadraticCurveTo(bx - bw / 2, by - bh * 0.82, bx - 10, by - bh * 0.9); c.lineTo(bx - 10, by - bh); c.lineTo(bx + 10, by - bh); c.lineTo(bx + 10, by - bh * 0.9); c.quadraticCurveTo(bx + bw / 2, by - bh * 0.82, bx + bw / 2, by - bh * 0.7); c.lineTo(bx + bw / 2, by); c.closePath(); };
          c.save(); path(); c.clip(); const ly = by - Math.min(1.02, g.lvl) * bh; c.fillStyle = 'rgba(230,150,60,.75)'; c.fillRect(0, ly, W, by - ly);
          if (g.foam > 0 || g.held) { const fh = (g.foam + (g.held ? 0.025 : 0)) * bh; c.fillStyle = 'rgba(255,245,225,.9)'; c.fillRect(0, ly - fh, W, fh); } c.restore();
          glass(c, path);
          const lyy = by - g.line * bh; c.strokeStyle = g.mk; c.lineWidth = 2; c.beginPath(); c.moveTo(bx - bw / 2 - 12, lyy); c.lineTo(bx - bw / 2 - 2, lyy); c.moveTo(bx + bw / 2 + 2, lyy); c.lineTo(bx + bw / 2 + 12, lyy); c.stroke(); c.lineWidth = 1;
          c.fillStyle = '#5d6b72'; c.fillRect(cx - 30, 10, 60, 14); c.fillRect(cx - 4, 24, 8, 12); if (g.held) { c.fillStyle = 'rgba(230,150,60,.85)'; c.fillRect(cx - 2, 36, 4, by - bh - 36 + 4); }
          for (let k = 0; k < 5; k++) { const s = g.res[k]; c.fillStyle = s == null ? '#1a2a30' : s < 0.3 ? '#ff5a6b' : g.mk; c.beginPath(); c.arc(16 + k * 16, 20, 5, 0, 7); c.fill(); }
        }
      },
      score: g => clamp(g.res.reduce((a, b) => a + b, 0) / N * 1.05, 0, 1)
    };
  }

  /* ---------- lift: jars out of the canner ---------- */
  function mLift() {
    return {
      T: 18,
      init(g) { const sp = [rnd(5.5, 7), rnd(8, 10), rnd(10.5, 13)].sort(() => Math.random() - 0.5); g.jars = sp.map((s, i) => ({ i, k: 0, sp: 1 / s, st: 0, x: 0, y: 0, sl: 0, sc: null })); g.grab = null; g.tip('Drag a jar up when its ring is green'); },
      lay(g) { const w = Math.min(240, g.W * 0.72), x0 = (g.W - w) / 2, rim = g.H * 0.42; return { w, x0, rim, bot: g.H - 24 }; },
      home(g, j) { const L = this.lay(g); return { x: L.x0 + (j.i + 0.5) * L.w / 3, y: L.bot - 34 + Math.sin(g.t * 3 + j.i) * 2 }; },
      down(g, p) { for (const j of g.jars) { if (j.st) continue; const h = this.home(g, j); if (Math.abs(p.x - h.x) < 34 && Math.abs(p.y - h.y) < 50) { g.grab = j; j.x = h.x; j.y = h.y; tick('tick'); return; } } },
      move(g, p) { const j = g.grab; if (!j) return; j.x = p.x; j.y = p.y; const sp = Math.hypot(p.vx, p.vy); if (sp > 950) { j.sl += 0.02; if (!g.msg) g.say('Easy! It sloshes'); } },
      up(g) { const j = g.grab; if (!j) return; g.grab = null; const L = this.lay(g); if (j.y < L.rim - 10) { j.st = 1; j.sc = Math.max(0, credit(j.k, 0.75, 0.95, 0.2) - j.sl); g.say(j.k < 0.7 ? 'Too early' : j.k > 1 ? 'Overcooked' : j.sl > 0.1 ? 'Sloshed a bit' : 'Sealed well'); tick(j.sc > 0.7 ? 'buy' : 'tick'); if (g.jars.every(q => q.st)) g.end(this.score(g)); } },
      step(g, dt) { for (const j of g.jars) if (!j.st) j.k += j.sp * dt; },
      draw(g, c) {
        const { W, H } = g, L = this.lay(g);
        c.fillStyle = '#20282c'; c.fillRect(L.x0 - 10, L.bot, L.w + 20, 8);
        c.fillStyle = steel(c, L.x0 - 8, 0, L.w + 16, 0); c.fillRect(L.x0 - 8, L.rim, L.w + 16, L.bot - L.rim);
        c.fillStyle = 'rgba(140,200,230,.45)'; c.fillRect(L.x0, L.rim + 12, L.w, L.bot - L.rim - 14);
        for (let i = 0; i < 16; i++) { c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.arc(L.x0 + ((i * 47 + g.t * 30) % L.w), L.rim + 14 + ((i * 29) % 60) * (1 - ((g.t * 1.5 + i * 0.3) % 1)), 2, 0, 7); c.fill(); }
        c.fillStyle = '#20282c'; c.fillRect(20, 56, W - 40, 4); txt(c, 'RACK', W - 22, 52, { s: 9, a: 'right' });
        let ri = 0; for (const j of g.jars) {
          const h = j.st ? { x: 50 + ri++ * 50, y: 32 } : g.grab === j ? { x: j.x, y: j.y } : this.home(g, j);
          const x = h.x, y = h.y + (j.st ? 0 : 0);
          c.fillStyle = 'rgba(200,230,240,.25)'; rr(c, x - 18, y - 24, 36, 48, 6); c.fill(); c.strokeStyle = 'rgba(220,245,255,.6)'; c.stroke();
          c.fillStyle = '#d24a3a'; c.fillRect(x - 15, y - 10, 30, 32); c.fillStyle = '#c9b46a'; c.fillRect(x - 16, y - 28, 32, 6);
          if (!j.st) { const k = clamp(j.k, 0, 1.2), col = j.k < 0.75 ? '#ffbe5a' : j.k <= 0.95 ? '#5cff9a' : '#ff5a6b'; c.strokeStyle = '#1a2a30'; c.lineWidth = 5; c.beginPath(); c.arc(x, y - 44, 11, 0, 7); c.stroke(); c.strokeStyle = col; c.beginPath(); c.arc(x, y - 44, 11, -Math.PI / 2, -Math.PI / 2 + Math.min(1, k) * Math.PI * 2); c.stroke(); c.lineWidth = 1; }
          else { c.fillStyle = j.sc > 0.7 ? '#5cff9a' : j.sc > 0.35 ? '#ffbe5a' : '#ff5a6b'; c.beginPath(); c.arc(x, y + 34, 4, 0, 7); c.fill(); }
        }
      },
      score: g => clamp(g.jars.reduce((a, j) => a + (j.sc == null ? 0.15 : j.sc), 0) / 3 * 1.05, 0, 1)
    };
  }

  /* ---------- burp: curing jars ---------- */
  function mBurp(cfg) {
    const slow = (cfg && cfg.slow) || 1;
    const lo = 58, hi = 65;
    return {
      T: 16,
      init(g) { g.jars = Array.from({ length: 4 }, () => ({ rh: rnd(61, 70), r: rnd(0.45, 1.25), open: false, ot: 0 })); g.acc = 0; g.n = 0; g.ot = 0; g.tip('Tap a jar to open · tap again to close'); },
      down(g, p) { const w = (g.W - 20) / 4; const i = Math.floor((p.x - 10) / w); const j = g.jars[i]; if (j) { j.open = !j.open; tick(j.open ? 'open' : 'tick'); } },
      step(g, dt) {
        let s = 0; for (const j of g.jars) { if (j.open) { j.rh -= dt * 2.6; g.ot += dt; } else { j.rh += dt * j.r * slow * (1 + 0.5 * Math.sin(g.t * 0.7 + j.r * 9)); } j.rh = clamp(j.rh, 45, 80); s += credit(j.rh, lo, hi, 4); }
        g.acc += s / 4 * dt; g.n += dt;
      },
      draw(g, c) {
        const { W, H } = g, w = (W - 20) / 4;
        g.jars.forEach((j, i) => {
          const x = 10 + i * w + w / 2, bot = H - 24, jh = H * 0.52, jw = Math.min(62, w - 12);
          c.fillStyle = 'rgba(180,230,245,.08)'; rr(c, x - jw / 2, bot - jh, jw, jh, 8); c.fill(); c.strokeStyle = 'rgba(200,240,255,.45)'; c.stroke();
          for (let k = 0; k < 7; k++) { c.fillStyle = mix('#6a8a3a', '#8aa04a', k / 7); c.beginPath(); c.ellipse(x - jw / 2 + 12 + (k * 13 % (jw - 22)), bot - 12 - Math.floor(k / 3) * 14, 9, 7, k, 0, 7); c.fill(); }
          c.save(); c.translate(x - jw / 2 - 2, bot - jh - 2); c.rotate(j.open ? -0.9 : 0); c.fillStyle = '#c9b46a'; c.fillRect(0, -8, jw + 4, 9); c.restore();
          if (j.open) for (let k = 0; k < 3; k++) { const q = (g.t * 0.8 + k / 3) % 1; c.fillStyle = `rgba(200,255,200,${0.3 * (1 - q)})`; c.beginPath(); c.arc(x + Math.sin(k * 3 + q * 5) * 8, bot - jh - 10 - q * 30, 4 + q * 6, 0, 7); c.fill(); }
          // hygrometer
          const hy = bot - jh * 0.6, ok = j.rh >= lo && j.rh <= hi; c.fillStyle = '#0b1418'; c.beginPath(); c.arc(x, hy, 15, 0, 7); c.fill(); c.strokeStyle = ok ? g.mk : j.rh > hi ? '#ffbe5a' : '#7fd8ff'; c.lineWidth = 2; c.stroke(); c.lineWidth = 1;
          const an = Math.PI * 0.75 + (j.rh - 45) / 35 * Math.PI * 1.5; c.strokeStyle = 'rgba(92,255,154,.6)'; c.lineWidth = 3; c.beginPath(); c.arc(x, hy, 11, Math.PI * 0.75 + (lo - 45) / 35 * Math.PI * 1.5, Math.PI * 0.75 + (hi - 45) / 35 * Math.PI * 1.5); c.stroke(); c.lineWidth = 1.5; c.strokeStyle = '#fff'; c.beginPath(); c.moveTo(x, hy); c.lineTo(x + Math.cos(an) * 12, hy + Math.sin(an) * 12); c.stroke(); c.lineWidth = 1;
          txt(c, `${Math.round(j.rh)}%`, x, hy + 28, { s: 11, w: 700, a: 'center', c: ok ? '#e6f4f8' : j.rh > hi ? '#ffbe5a' : '#7fd8ff' });
          txt(c, j.open ? 'OPEN' : 'SEALED', x, bot + 14, { s: 9, a: 'center', c: j.open ? g.mk : '#6f8f99' });
        });
        txt(c, `TARGET ${lo}–${hi}% RH`, 12, 16, { s: 9 });
      },
      score: g => clamp((g.n ? g.acc / g.n : 0) * 1.1 - g.ot * 0.004, 0, 1)
    };
  }

  /* ---------- shake: dry sift ---------- */
  function mShake() {
    const lo = 0.35, hi = 0.62;
    return {
      T: 13,
      init(g) { g.I = 0; g.off = 0; g.acc = 0; g.n = 0; g.kief = 0; g.green = 0; g.dust = []; g.tip('Swipe side to side'); },
      move(g, p) { if (p.down) g.off = clamp(g.off + p.dx, -40, 40); },
      step(g, dt) {
        const raw = g.p.down ? Math.abs(g.p.vx) / (g.W * 3.2) : 0; g.I += (clamp(raw, 0, 1) - g.I) * dt * 4; g.off *= 0.9;
        g.acc += credit(g.I, lo, hi, 0.12) * dt; g.n += dt; g.kief += Math.min(g.I, hi) * dt * 0.12; if (g.I > hi) g.green += (g.I - hi) * dt;
        if (Math.random() < g.I * dt * 70) g.dust.push({ x: rnd(-1, 1), y: 0, gr: g.I > hi && Math.random() < 0.5 });
        for (let i = g.dust.length - 1; i >= 0; i--) { g.dust[i].y += dt * 90; if (g.dust[i].y > 90) g.dust.splice(i, 1); }
        g.tip(g.I < lo ? 'Shake faster' : g.I > hi ? 'Too hard: green is coming through' : 'Steady, keep that rhythm');
      },
      draw(g, c) {
        const { W, H } = g, cx = W / 2 + g.off, sw = Math.min(220, W * 0.66), sy = 50;
        gauge(c, 12, 22, 18, H - 52, g.I, lo, hi, g.mk, 'SHAKE');
        c.fillStyle = '#6b4a32'; c.fillRect(cx - sw / 2 - 8, sy - 8, sw + 16, 34); c.fillStyle = '#1a2328'; c.fillRect(cx - sw / 2, sy, sw, 18);
        c.strokeStyle = 'rgba(200,220,220,.35)'; for (let x = -sw / 2; x < sw / 2; x += 4) { c.beginPath(); c.moveTo(cx + x, sy); c.lineTo(cx + x, sy + 18); c.stroke(); }
        for (let k = 0; k < 9; k++) { c.fillStyle = '#5a8a3a'; c.beginPath(); c.ellipse(cx - sw / 2 + 18 + k * (sw - 36) / 8, sy - 2, 11, 7, k, 0, 7); c.fill(); }
        for (const d of g.dust) { c.fillStyle = d.gr ? '#4a8a2a' : '#e8d9a0'; c.fillRect(W / 2 + d.x * sw * 0.45, sy + 22 + d.y, 2, 2); }
        const tx = W / 2, ty = H - 24, pile = Math.min(1, g.kief) * 30, pur = 1 - Math.min(1, g.green * 2);
        c.fillStyle = '#20282c'; c.fillRect(tx - sw / 2, ty, sw, 6); c.fillStyle = mix('#6a8a3a', '#e8d9a0', pur); c.beginPath(); c.ellipse(tx, ty, sw * 0.3 * Math.min(1, 0.3 + g.kief), pile * 0.5 + 1, 0, Math.PI, 0); c.fill();
        txt(c, `PURITY ${Math.round(pur * 100)}%`, W - 14, H - 8, { s: 9, a: 'right', c: pur > 0.8 ? g.mk : '#ffbe5a' });
      },
      score(g) { const pur = 1 - Math.min(1, g.green * 2), st = g.n ? g.acc / g.n : 0; return clamp(st * 0.6 * 1.1 + pur * 0.4, 0, 1); }
    };
  }

  /* ---------- circle: turn at a steady speed ---------- */
  function mCircle(cfg) {
    const press = cfg.mode === 'press';
    return {
      T: 15,
      init(g) { g.lo = cfg.lo || 0.5; g.hi = cfg.hi || 1.1; g.w = 0; g.ang = 0; g.prog = 0; g.acc = 0; g.n = 0; g.over = 0; g.shift = false; g.drops = []; g.tip(press ? 'Turn the handle in circles' : 'Stir in circles'); },
      ctr(g) { return { x: g.W * 0.5, y: g.H * (press ? 0.32 : 0.52) }; },
      move(g, p) { if (!p.down) return; const o = this.ctr(g); const a1 = Math.atan2(p.y - o.y, p.x - o.x), a0 = Math.atan2(p.y - p.dy - o.y, p.x - p.dx - o.x); let d = a1 - a0; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; if (Math.hypot(p.x - o.x, p.y - o.y) < 12) return; g.turn = (g.turn || 0) + Math.abs(d); g.ang += press ? Math.abs(d) : d; },
      step(g, dt) {
        const rev = (g.turn || 0) / (2 * Math.PI) / Math.max(dt, 0.001); g.turn = 0; g.w += (rev - g.w) * Math.min(1, dt * 3);
        if (!g.shift && g.t > 7) { g.shift = true; if (press) { g.lo *= 0.7; g.hi *= 0.75; g.say('Herbs nearly dry: go slower'); } else { g.lo *= 1.25; g.hi *= 1.2; g.say('It thickens: stir harder'); } }
        g.acc += credit(g.w, g.lo, g.hi, 0.35) * dt; g.n += dt; if (g.w > g.hi * 1.35) g.over += dt;
        if (press) { g.prog = Math.min(1, g.prog + Math.min(g.w, g.hi) * dt * 0.09); if (Math.random() < g.w * dt * 8) g.drops.push({ y: 0, bad: g.w > g.hi * 1.3 }); }
        for (let i = g.drops.length - 1; i >= 0; i--) { g.drops[i].y += dt * 120; if (g.drops[i].y > 70) g.drops.splice(i, 1); }
        g.tip(g.w < g.lo ? (press ? 'Turn a bit faster' : 'Too slow: it separates') : g.w > g.hi ? (press ? 'Too fast: pulp squirts through' : 'Too fast: it splashes') : 'Steady, keep going');
      },
      draw(g, c) {
        const { W, H } = g, o = this.ctr(g); const sp = clamp(g.w / (g.hi * 1.5), 0, 1);
        gauge(c, 12, 22, 18, H - 52, sp, g.lo / (g.hi * 1.5), 1 / 1.5, g.mk, 'SPEED');
        if (press) {
          const plateY = o.y + 40 + g.prog * 40;
          c.fillStyle = '#2b3438'; c.fillRect(o.x - 70, o.y + 18, 10, H - o.y - 30); c.fillRect(o.x + 60, o.y + 18, 10, H - o.y - 30); c.fillRect(o.x - 70, o.y + 18, 140, 10);
          c.fillStyle = steel(c, o.x - 5, 0, 10, 0); c.fillRect(o.x - 4, o.y, 8, plateY - o.y);
          for (let i = 0; i < 10; i++) { c.strokeStyle = 'rgba(0,0,0,.35)'; const y = o.y + 30 + ((i * 8 + g.ang * 6) % (plateY - o.y - 30)); c.beginPath(); c.moveTo(o.x - 4, y); c.lineTo(o.x + 4, y + 3); c.stroke(); }
          c.fillStyle = steel(c, o.x - 50, 0, 100, 0); c.fillRect(o.x - 50, plateY, 100, 8);
          const bh = Math.max(6, H - 70 - plateY); c.fillStyle = '#6a5a3a'; c.fillRect(o.x - 44, plateY + 8, 88, bh); c.strokeStyle = 'rgba(200,180,140,.5)'; c.strokeRect(o.x - 46, plateY + 8, 92, bh + 4);
          for (const d of g.drops) { c.fillStyle = d.bad ? '#7a6a3a' : '#a04ac0'; c.beginPath(); c.arc(o.x + (d.bad ? 8 : 0), H - 62 + d.y * 0.5, 2.5, 0, 7); c.fill(); }
          const bt = Math.min(1, g.prog) * 30; c.fillStyle = 'rgba(150,60,180,.7)'; c.fillRect(o.x - 14, H - 22 - bt, 28, bt); glass(c, () => { c.beginPath(); c.rect(o.x - 16, H - 56, 32, 34); });
          const hx = o.x + Math.cos(g.ang) * 46, hy = o.y + Math.sin(g.ang) * 10; c.strokeStyle = '#8a979d'; c.lineWidth = 5; c.beginPath(); c.moveTo(o.x - Math.cos(g.ang) * 46, o.y - Math.sin(g.ang) * 10); c.lineTo(hx, hy); c.stroke(); c.lineWidth = 1;
          c.fillStyle = g.mk; c.beginPath(); c.arc(hx, hy, 9, 0, 7); c.fill();
          c.strokeStyle = rgba(g.mk, 0.35); c.setLineDash([3, 4]); c.beginPath(); c.ellipse(o.x, o.y, 56, 56, 0, 0, 7); c.stroke(); c.setLineDash([]);
          txt(c, `PRESSED ${Math.round(g.prog * 100)}%`, W - 12, H - 8, { s: 9, a: 'right' });
        } else {
          const R = Math.min(84, H * 0.34); c.fillStyle = steel(c, o.x - R - 8, 0, 2 * R + 16, 0); c.beginPath(); c.arc(o.x, o.y, R + 8, 0, 7); c.fill();
          const sep = clamp((g.lo - g.w) / g.lo, 0, 1); c.fillStyle = '#7a3a6a'; c.beginPath(); c.arc(o.x, o.y, R, 0, 7); c.fill();
          for (let i = 0; i < 5; i++) { c.strokeStyle = `rgba(255,${200 - sep * 120},${230 - sep * 160},${0.2 + sep * 0.5})`; c.lineWidth = 3 + sep * 6; c.beginPath(); c.arc(o.x, o.y, R * (0.2 + i * 0.16), g.ang + i, g.ang + i + 1.2 + (1 - sep) * 2); c.stroke(); } c.lineWidth = 1;
          if (sep > 0.3) { c.fillStyle = `rgba(230,200,90,${sep * 0.6})`; c.beginPath(); c.arc(o.x + R * 0.3, o.y - R * 0.2, R * 0.35, 0, 7); c.fill(); }
          if (g.w > g.hi) for (let i = 0; i < 6; i++) { const a = g.ang * 2 + i; c.fillStyle = '#b04a8a'; c.beginPath(); c.arc(o.x + Math.cos(a) * (R + 14 + i * 3), o.y + Math.sin(a) * (R + 14 + i * 3), 3, 0, 7); c.fill(); }
          const sx = o.x + Math.cos(g.ang) * R * 0.6, sy = o.y + Math.sin(g.ang) * R * 0.6; c.strokeStyle = '#c9b48a'; c.lineWidth = 6; c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + 14, sy - 34); c.stroke(); c.lineWidth = 1; c.fillStyle = g.mk; c.beginPath(); c.arc(sx, sy, 6, 0, 7); c.fill();
        }
      },
      score(g) { const st = g.n ? g.acc / g.n : 0; return clamp((press ? st * 0.65 + g.prog * 0.35 : st) * 1.08 - g.over * 0.03, 0, 1); }
    };
  }

  /* ---------- flip: dehydrator trays ---------- */
  function mFlip() {
    return {
      T: 15,
      init(g) { g.tr = Array.from({ length: 5 }, (_, i) => ({ m: [1, 1], rot: 0, f: 1 + 0.12 * i + rnd(-0.06, 0.06) })); g.tip('Tap a tray to turn it around'); },
      down(g, p) { const L = this.lay(g); const i = Math.floor((p.y - L.top) / L.th); const t = g.tr[i]; if (t && t.rot <= 0) { t.m.reverse(); t.rot = 0.3; tick('tick'); } },
      lay(g) { const w = Math.min(230, g.W * 0.68), x0 = (g.W - w) / 2 - 8, top = 26, th = (g.H - 50) / 5; return { w, x0, top, th }; },
      step(g, dt) { for (const t of g.tr) { t.rot = Math.max(0, t.rot - dt); t.m[0] = Math.max(0, t.m[0] - dt * 0.03 * t.f); t.m[1] = Math.max(0, t.m[1] - dt * 0.088 * t.f); } },
      draw(g, c) {
        const { W, H } = g, L = this.lay(g);
        c.fillStyle = '#20282c'; c.fillRect(L.x0 - 8, L.top - 8, L.w + 16, L.th * 5 + 14);
        c.fillStyle = 'rgba(255,120,60,.18)'; c.fillRect(L.x0 + L.w, L.top - 8, 22, L.th * 5 + 14); txt(c, 'HEAT', L.x0 + L.w + 11, L.top + L.th * 2.5, { s: 9, a: 'center', c: '#ff8a5a' });
        for (let k = 0; k < 6; k++) { const y = L.top + ((g.t * 50 + k * 30) % (L.th * 5)); c.strokeStyle = 'rgba(255,140,80,.35)'; c.beginPath(); c.moveTo(L.x0 + L.w + 20, y); c.lineTo(L.x0 + L.w + 4, y); c.stroke(); }
        g.tr.forEach((t, i) => {
          const y = L.top + i * L.th, sq = t.rot > 0 ? Math.abs(Math.cos((0.3 - t.rot) / 0.3 * Math.PI)) : 1;
          c.save(); c.translate(L.x0 + L.w / 2, y + L.th / 2); c.scale(sq, 1);
          c.fillStyle = '#3a454a'; c.fillRect(-L.w / 2, L.th / 2 - 6, L.w, 3);
          for (let h = 0; h < 2; h++) for (let k = 0; k < 4; k++) { const m = t.m[h]; const col = m > 0.25 ? mix('#d9923a', '#5f9a4a', (m - 0.25) / 0.75) : mix('#6a3a1c', '#d9923a', m / 0.25); c.fillStyle = col; c.beginPath(); c.ellipse(-L.w / 2 + 16 + (h * 4 + k) * (L.w - 32) / 7, L.th / 2 - 12, 9 - (1 - m) * 2, 5 - (1 - m), 0, 0, 7); c.fill(); }
          c.restore();
          for (let h = 0; h < 2; h++) { const m = t.m[h], ok = m <= 0.22 && m >= 0.04, x = L.x0 + (h ? L.w * 0.75 : L.w * 0.25); c.fillStyle = '#0b1c22'; c.fillRect(x - 20, y + 3, 40, 4); c.fillStyle = m < 0.04 ? '#ff5a6b' : ok ? g.mk : '#7fd8ff'; c.fillRect(x - 20, y + 3, 40 * m, 4); }
        });
        txt(c, 'MOISTURE: AIM LOW, NOT ZERO', 12, H - 8, { s: 9 });
      },
      score(g) { let s = 0; for (const t of g.tr) for (const m of t.m) s += credit(m, 0.04, 0.22, 0.25); return clamp(s / 10 * 1.05, 0, 1); }
    };
  }

  /* ---------- tamp: pack cones ---------- */
  function mTamp() {
    const N = 6, D = 2.5, lo = 0.62, hi = 0.78;
    return {
      T: N * D + 0.3,
      init(g) { g.i = 0; g.d = 0.15; g.ct = 0; g.res = []; g.squish = 0; g.tip('Tap to tamp'); },
      down(g) { if (g.i >= N) return; g.d = Math.min(1.05, g.d + rnd(0.08, 0.15) * (1 - g.d * 0.35)); g.squish = 1; tick('tick'); },
      step(g, dt) {
        g.ct += dt; g.squish = Math.max(0, g.squish - dt * 6);
        if (g.ct >= D) { const s = g.d > 0.95 ? 0 : credit(g.d, lo, hi, 0.15); g.res.push(s); g.say(g.d > 0.95 ? 'Too tight' : g.d < lo - 0.05 ? 'Too loose' : s > 0.9 ? 'Perfect pack' : 'Close'); g.i++; g.ct = 0; g.d = rnd(0.1, 0.22); if (g.i >= N) g.end(this.score(g)); }
      },
      draw(g, c) {
        const { W, H } = g, cx = W / 2, slide = g.ct < 0.25 ? (0.25 - g.ct) * W * 2 : 0, x = cx + slide, base = H - 30, ch = H * 0.62;
        c.fillStyle = '#2b3438'; c.fillRect(0, base, W, 6);
        const top = base - ch, wTop = 34, wBot = 12;
        const path = () => { c.beginPath(); c.moveTo(x - wBot / 2, base); c.lineTo(x - wTop / 2, top); c.lineTo(x + wTop / 2, top); c.lineTo(x + wBot / 2, base); c.closePath(); };
        c.save(); path(); c.clip(); const fillTop = base - ch * (1.02 - g.d * 0.25); c.fillStyle = mix('#8aa04a', '#4a6a2a', g.d); c.fillRect(0, fillTop, W, base - fillTop); c.restore();
        c.fillStyle = 'rgba(245,240,228,.35)'; path(); c.fill(); c.strokeStyle = '#f0ead8'; path(); c.stroke();
        const lyLo = base - ch * (1.02 - lo * 0.25), lyHi = base - ch * (1.02 - hi * 0.25); c.fillStyle = rgba(g.mk, 0.25); c.fillRect(x - 40, lyHi, 80, lyLo - lyHi); c.strokeStyle = g.mk; c.strokeRect(x - 40, lyHi, 80, lyLo - lyHi);
        const rod = top - 30 + g.squish * 22; c.fillStyle = '#c9b48a'; c.fillRect(x - 3, rod - 40, 6, 46);
        // density meter
        gauge(c, 12, 22, 18, H - 52, clamp(g.d, 0, 1), lo, hi, g.mk, 'PACK');
        for (let k = 0; k < N; k++) { const s = g.res[k]; c.fillStyle = s == null ? '#1a2a30' : s < 0.4 ? '#ff5a6b' : g.mk; c.beginPath(); c.arc(W - 16 - k * 14, 18, 4.5, 0, 7); c.fill(); }
        c.fillStyle = '#0b1c22'; c.fillRect(W - 100, 30, 86, 4); c.fillStyle = '#ffbe5a'; c.fillRect(W - 100, 30, 86 * (1 - g.ct / D), 4);
      },
      prog: g => (g.i + g.ct / D) / N,
      score: g => clamp(g.res.reduce((a, b) => a + b, 0) / N * 1.05, 0, 1)
    };
  }

  const MECH = { heat: mHeat, still: mStill, steam: mSteam, sep: mSep, press: mPress, pump: mPump, crock: mCrock, siphon: mSiphon, pour: mPour, lift: mLift, burp: mBurp, shake: mShake, circle: mCircle, flip: mFlip, tamp: mTamp };

  // o: { learn: bonus added to the score on practice runs, tries: practice runs so far }
  function play(cfg, title, cb, o) {
    if (!cfg || !MECH[cfg.g]) { cb(0.5, false); return; }
    if (window.__noMini) { cb(0.5, false); return; }
    if (st) { const s = st; st = null; cancelAnimationFrame(s.raf); if (s.off) s.off(); }
    st = { cb, raf: 0, o: o || {} };
    const box = shell(cfg, title);
    requestAnimationFrame(() => { if (st && st.cb === cb) run(box, cfg, MECH[cfg.g](cfg)); });
  }
  const qualMul = s => 0.88 + 0.24 * clamp(s == null ? 0.5 : s, 0, 1);
  // EV is kept (empty) so older add-ons that write MINI.EV.x still load; no game asks questions any more.
  window.MINI = { play, forEq, qualMul, GAMES: G, EV: {}, MECH, DEMO };
})();

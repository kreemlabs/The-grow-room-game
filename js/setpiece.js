/* Playable story moments (v1.52): short scenes you act out yourself between cut scenes. Full-screen canvas, one thumb
   or the space bar, about half a minute each. SETP.play(id, onEnd) calls onEnd(score 0..1, played).
     sneak  - carry the seed tin out of Halcyon: hold to walk, let go behind a rack to hide from the torches
     tower  - the same moves in Verdant's tower, with ceiling cameras and faster guards
     spores - slide the microscope over a sick leaf and hold it on each spore cluster
     storm  - the power is out: drag the sheet to keep roof leaks off the plants
     speech - tap as each word reaches the microphone
   A bad run never blocks the story: you can try again or carry on. window.__noMini skips them in tests. */
(function () {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, TAU = Math.PI * 2;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const snd = k => { if (window.SFX) try { SFX.play(k); } catch (e) { } };
  const mood = m => { if (window.SFX && SFX.mood) try { SFX.mood(m); } catch (e) { } };
  const F = (w, s) => `${w} ${s}px "Chakra Petch", ui-monospace, Menlo, monospace`;
  let el = null, S = null;

  function root() {
    if (el) return el;
    const st = document.createElement('style');
    st.textContent = `#setp{position:fixed;inset:0;z-index:205;background:#03060a;opacity:0;transition:opacity .45s;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;--k:#3ff3ff}
#setp[hidden]{display:none}#setp.on{opacity:1}#setp canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
#setp .sp-top{position:absolute;left:14px;right:14px;top:calc(12px + env(safe-area-inset-top,0px));display:flex;gap:12px;align-items:flex-start;pointer-events:none}
#setp .sp-t{flex:1;min-width:0}#setp .sp-t b{display:block;font:700 17px 'Chakra Petch',sans-serif;letter-spacing:.08em;color:#eaffff}
#setp .sp-t span{display:block;margin-top:3px;font:500 14px/1.35 'Chakra Petch',sans-serif;color:#b9d6e0;text-shadow:0 1px 6px #000}
#setp .sp-skip{pointer-events:auto;min-height:40px;padding:0 14px;font:600 13px 'Chakra Petch',sans-serif;color:#a8c4ce;background:rgba(0,10,15,.7);border:1px solid rgba(63,243,255,.3);cursor:pointer}
#setp .sp-bar{height:3px;margin-top:8px;background:rgba(255,255,255,.12)}#setp .sp-bar i{display:block;height:100%;width:0;background:var(--k)}
#setp .sp-mid{position:absolute;inset:0;display:grid;place-items:center;padding:20px;background:rgba(2,6,10,.62)}#setp .sp-mid[hidden]{display:none}
#setp .sp-box{width:min(380px,100%);padding:20px;text-align:center;background:rgba(4,14,20,.96);border:1px solid var(--k);clip-path:polygon(14px 0,100% 0,100% calc(100% - 14px),calc(100% - 14px) 100%,0 100%,0 14px)}
#setp .sp-box h2{margin:0 0 8px;font:700 26px 'Chakra Petch',sans-serif;color:#eaffff}#setp .sp-box p{margin:0 0 16px;font:500 15.5px/1.45 'Chakra Petch',sans-serif;color:#b9d6e0}
#setp .sp-box button{width:100%;min-height:48px;margin-top:8px;font:700 15px 'Chakra Petch',sans-serif;color:#eaffff;background:rgba(63,243,255,.07);border:1px solid rgba(63,243,255,.35);cursor:pointer}
#setp .sp-box button.pri{background:var(--k);border-color:var(--k);color:#021014}`;
    document.head.appendChild(st);
    el = document.createElement('div'); el.id = 'setp'; el.hidden = true;
    el.innerHTML = `<canvas></canvas><div class="sp-top"><div class="sp-t"><b></b><span></span><div class="sp-bar"><i></i></div></div><button class="sp-skip">Skip</button></div><div class="sp-mid" hidden></div>`;
    document.body.appendChild(el);
    const cv = el.querySelector('canvas');
    const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const dn = (x, y) => { if (!S || !S.live) return; S.hold = true; S.px = x; S.py = y; if (S.g.tap) S.g.tap(S); };
    cv.addEventListener('pointerdown', e => { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) { } dn(...at(e)); });
    cv.addEventListener('pointermove', e => { if (!S || !S.live) return; [S.px, S.py] = at(e); });
    for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => { if (S) S.hold = false; });
    addEventListener('keydown', e => { if (!S) return; const go = e.code === 'Space' || e.code === 'ArrowRight'; if (go || e.code === 'ArrowLeft') e.preventDefault(); if (!S.live || e.repeat) return; if (e.code === 'ArrowLeft') S.key = -1; else if (e.code === 'ArrowRight') S.key = 1; if (go) dn(S.px, S.py); });
    addEventListener('keyup', e => { if (!S) return; if (/Arrow/.test(e.code)) S.key = 0; if (e.code === 'Space' || e.code === 'ArrowRight') S.hold = false; });
    addEventListener('resize', () => { if (S) size(); });
    el.querySelector('.sp-skip').onclick = () => done(0.5, false);
    return el;
  }
  function size() { const cv = el.querySelector('canvas'), d = Math.min(2, devicePixelRatio || 1); S.W = innerWidth; S.H = innerHeight; cv.width = S.W * d; cv.height = S.H * d; S.c = cv.getContext('2d'); S.c.setTransform(d, 0, 0, d, 0, 0); if (S.g.size) S.g.size(S); }
  const hint = t => { const s = el.querySelector('.sp-t span'); if (s.textContent !== t) s.textContent = t; };
  function panel(h, p, btns) {
    const m = el.querySelector('.sp-mid'); m.hidden = false; m.innerHTML = `<div class="sp-box"><h2></h2><p></p></div>`; m.querySelector('h2').textContent = h; m.querySelector('p').textContent = p;
    btns.forEach(([t, f, pri]) => { const b = document.createElement('button'); b.textContent = t; if (pri) b.className = 'pri'; b.onclick = () => { m.hidden = true; f(); }; m.firstChild.appendChild(b); });
  }
  function begin() { const s = S; Object.assign(s, { t: 0, live: true, over: false, hold: false, key: 0, score: 0 }); s.g.init(s); hint(s.g.hint); s.last = performance.now(); }
  function finish(sc) { if (!S || S.over) return; const s = S; s.over = true; s.live = false; s.hold = false; s.score = clamp(sc, 0, 1); s.best = Math.max(s.best, s.score);
    const good = s.score >= 0.5; snd(good ? 'harvest' : 'tick');
    setTimeout(() => { if (S !== s) return; panel(good ? s.g.win[0] : s.g.lose[0], good ? s.g.win[1] : s.g.lose[1], good ? [['Continue', () => done(s.best, true), 1]] : [['Try again', begin, 1], ['Carry on', () => done(s.best, true)]]); }, 650); }
  function done(sc, played) { if (!S) return; const s = S; S = null; cancelAnimationFrame(s.raf); el.classList.remove('on'); setTimeout(() => { if (!S) el.hidden = true; }, 450); mood(null); document.body.classList.remove('cine-on'); if (s.cb) s.cb(sc, played); }
  function frame(t) {
    if (!S) return; const s = S, dt = Math.min(0.05, (t - s.last) / 1000); s.last = t; s.T += dt;
    if (s.live) { s.t += dt; s.g.step(s, dt); }
    if (S !== s) return; s.g.draw(s, s.c); el.querySelector('.sp-bar i').style.width = clamp(s.g.prog(s), 0, 1) * 100 + '%';
    s.raf = requestAnimationFrame(frame);
  }
  function play(id, cb) {
    const g = GAMES[id]; if (!g || window.__noMini || window.__noCel) { if (cb) cb(0.7, false); return; }
    root(); S = { g, cb, T: 0, t: 0, best: 0, live: false, px: innerWidth / 2, py: innerHeight / 2, key: 0, last: performance.now() };
    el.style.setProperty('--k', g.col); el.querySelector('.sp-t b').textContent = g.t; hint('');
    el.hidden = false; document.body.classList.add('cine-on'); size(); g.init(S); requestAnimationFrame(() => el.classList.add('on')); mood(g.mood || 'tense');
    panel(g.t, g.how, [['Start', begin, 1]]); S.raf = requestAnimationFrame(frame);
  }

  /* ---------- drawing helpers ---------- */
  function rainOn(c, W, H, t, a) { c.strokeStyle = `rgba(160,215,255,${a})`; c.lineWidth = 1; c.beginPath(); for (let i = 0; i < 70; i++) { const x = (i * 97.3) % (W + 60), y = ((i * 53.7 + t * (620 + i % 7 * 40)) % (H + 40)) - 20; c.moveTo(x, y); c.lineTo(x - 4, y + 17); } c.stroke(); }
  function person(c, x, y, h, o) { // a side-on figure: x at the feet, facing dir, walk phase
    const d = o.dir || 1, w = o.walk || 0, cr = o.crouch || 0; c.save(); c.translate(x, y); c.scale(d * h / 100, h / 100); if (cr) { c.translate(0, 0); c.scale(1.08, 1 - cr * 0.34); }
    const l = Math.sin(w) * 15, l2 = -l, b = Math.abs(Math.cos(w)) * 2; c.lineCap = 'round'; c.lineJoin = 'round';
    const leg = (q, col) => { c.strokeStyle = col; c.lineWidth = 9; c.beginPath(); c.moveTo(0, -47 - b); c.lineTo(q * 0.55 + 3, -24); c.lineTo(q, -3); c.stroke(); c.lineWidth = 6; c.beginPath(); c.moveTo(q - 2, -2); c.lineTo(q + 8, -2); c.stroke(); };
    leg(l2, o.dark); leg(l, o.body);
    c.fillStyle = o.body; c.beginPath(); c.moveTo(-10, -46 - b); c.quadraticCurveTo(-14, -78 - b, -3, -82 - b); c.quadraticCurveTo(11, -82 - b, 11, -66 - b); c.lineTo(9, -46 - b); c.closePath(); c.fill();
    c.strokeStyle = o.rim; c.lineWidth = 1.6; c.beginPath(); c.moveTo(11, -46 - b); c.quadraticCurveTo(14, -76 - b, 3, -82 - b); c.stroke();
    c.strokeStyle = o.body; c.lineWidth = 7; c.beginPath(); c.moveTo(1, -75 - b); c.lineTo(9, -60 - b); c.lineTo(o.arm ? 25 : 18, -61 - b); c.stroke();
    c.fillStyle = o.skin; c.beginPath(); c.ellipse(4, -91 - b, 7.5, 9, 0.1, 0, TAU); c.fill(); c.fillStyle = o.hair; c.beginPath(); c.ellipse(1.5, -95 - b, 9, 7.5, -0.25, 0, TAU); c.fill();
    if (o.cap) { c.fillRect(1, -96 - b, 16, 3); }
    if (o.item) { c.fillStyle = '#d8b45a'; c.fillRect(17, -69 - b, 13, 13); c.fillStyle = '#7a5b1e'; c.fillRect(17, -65 - b, 13, 2); c.fillStyle = 'rgba(255,214,122,.18)'; c.beginPath(); c.arc(23, -62 - b, 22, 0, TAU); c.fill(); }
    c.restore();
  }
  function bush(c, x, y, s, a, b) { for (let i = 0; i < 9; i++) { const an = -Math.PI * (0.08 + i * 0.105), l = s * (0.72 + ((i * 37) % 10) / 30); c.fillStyle = i % 2 ? a : b; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(an) * l * 0.5 - Math.sin(an) * s * 0.2, y + Math.sin(an) * l * 0.5 - s * 0.1, x + Math.cos(an) * l, y + Math.sin(an) * l); c.quadraticCurveTo(x + Math.cos(an) * l * 0.5 + Math.sin(an) * s * 0.2, y + Math.sin(an) * l * 0.5 + s * 0.12, x, y); c.fill(); } }

  /* ---------- stealth: Halcyon at night, and Verdant's tower ---------- */
  function stealth(o) {
    const GAP = 250, N = o.covers, END = GAP * (N + 0.7), LEN = 215;
    const covers = Array.from({ length: N }, (_, i) => GAP * (i + 0.55));
    const hid = s => s.w <= 0 && covers.some(x => Math.abs(s.x - x) < 44);
    return {
      t: o.t, how: o.how, hint: 'Hold to walk. Let go behind a rack to hide.', col: o.col, win: o.win, lose: o.lose, prog: s => s.x / END, mood: 'tense',
      size(s) { s.k = clamp(s.H / 620, 0.85, 1.35); s.fy = Math.round(s.H * 0.72); },
      init(s) { Object.assign(s, { x: 14, w: 0, ph: 0, al: 0, hits: 0, cp: 14, fl: 0, stepT: 0 }); this.size(s);
        s.gs = o.guards.map(([a, b, v], i) => ({ a: covers[a] - 40, b: covers[b] + 40, x: lerp(covers[a], covers[b], i % 2 ? 0.8 : 0.5), d: i % 2 ? -1 : 1, v, wait: 0, ph: i }));
        s.cams = (o.cams || []).map(([i, sp, off]) => ({ x: covers[i] + GAP / 2, sp, off })); },
      beam: (s, m) => m.x + Math.sin(s.T * m.sp + m.off) * 105,
      step(s, dt) {
        s.w = s.hold ? 1 : 0; if (s.w) { s.x += 118 * dt; s.ph += dt * 9.5; s.stepT -= dt; if (s.stepT < 0) { s.stepT = 0.34; snd('step'); } }
        for (const c0 of covers) if (hid(s) && Math.abs(s.x - c0) < 44) s.cp = Math.max(s.cp, c0);
        let seen = false; const h = hid(s);
        for (const g of s.gs) { if (g.wait > 0) { g.wait -= dt; if (g.wait <= 0) g.d *= -1; } else { g.x += g.d * g.v * dt; g.ph += dt * 6; if ((g.d > 0 && g.x > g.b) || (g.d < 0 && g.x < g.a)) g.wait = 0.7; }
          const q = (s.x - g.x) * g.d; if (!h && ((q > 0 && q < LEN) || Math.abs(s.x - g.x) < 20)) seen = true; }
        for (const m of s.cams) if (!h && Math.abs(this.beam(s, m) - s.x) < 34) seen = true;
        s.al = clamp(s.al + (seen ? dt * o.eye : -dt * 1.6), 0, 1); s.fl = Math.max(0, s.fl - dt);
        hint(seen ? 'They see something!' : h ? 'Hidden. Wait for the light to turn away.' : 'Hold to walk. Let go behind a rack to hide.');
        if (s.al >= 1) { s.hits++; s.al = 0; s.fl = 0.8; snd('alarm'); s.hold = false; if (s.hits >= 3) { finish(0.2); return; } s.x = s.cp; for (const g of s.gs) if (Math.abs(g.x - s.x) < 200) { g.x = g.x < s.x ? g.a : g.b; g.d = g.x < s.x ? -1 : 1; } }
        if (s.x >= END) finish(1 - s.hits * 0.2);
      },
      draw(s, c) {
        const { W, H, k, fy } = s, cx = clamp(s.x - W / k * 0.34, -40, END - W / k * 0.7), X = x => (x - cx) * k, t = s.T;
        let g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, o.sky[0]); g.addColorStop(1, o.sky[1]); c.fillStyle = g; c.fillRect(0, 0, W, H);
        // windows with the city and rain behind
        const wt = fy - 330 * k, wh = 190 * k; for (let i = -1; i < 14; i++) { const x = X(i * 190 - cx * -0.35 - 0), ww = 150 * k; if (x > W || x + ww < 0) continue; c.save(); c.beginPath(); c.rect(x, wt, ww, wh); c.clip(); g = c.createLinearGradient(0, wt, 0, wt + wh); g.addColorStop(0, '#0a1830'); g.addColorStop(1, o.glow); c.fillStyle = g; c.fillRect(x, wt, ww, wh);
          for (let b = 0; b < 5; b++) { const bh = (50 + ((i * 7 + b * 31) & 63) * 1.4) * k, bx = x + b * 32 * k; c.fillStyle = '#060d1a'; c.fillRect(bx, wt + wh - bh, 27 * k, bh); c.fillStyle = 'rgba(255,212,130,.75)'; for (let q = 0; q < 9; q++) if ((i * 13 + b * 5 + q * 7) % 4 === 0) c.fillRect(bx + (4 + q % 3 * 8) * k, wt + wh - bh + (8 + Math.floor(q / 3) * 13) * k, 3 * k, 5 * k); }
          c.translate(x, wt); rainOn(c, ww, wh, t, 0.3); c.restore(); c.strokeStyle = '#0a1016'; c.lineWidth = 5 * k; c.strokeRect(x, wt, ww, wh); }
        c.fillStyle = o.floor; c.fillRect(0, fy, W, H - fy); g = c.createLinearGradient(0, fy, 0, fy + 90 * k); g.addColorStop(0, 'rgba(160,220,255,.13)'); g.addColorStop(1, 'rgba(160,220,255,0)'); c.fillStyle = g; c.fillRect(0, fy, W, 90 * k);
        // exit
        { const x = X(END); c.fillStyle = 'rgba(56,255,176,.12)'; c.fillRect(x - 6 * k, fy - 150 * k, 80 * k, 150 * k); c.strokeStyle = '#38ffb0'; c.lineWidth = 2; c.strokeRect(x - 6 * k, fy - 150 * k, 80 * k, 150 * k); c.font = F(700, 15 * k); c.fillStyle = '#38ffb0'; c.textAlign = 'center'; c.fillText(o.exit, x + 34 * k, fy - 160 * k); }
        // guards and beams behind the racks
        for (const q of s.gs) { const x = X(q.x), y = fy - 62 * k, L = LEN * k * q.d; if (x < -LEN * k || x > W + LEN * k) continue; g = c.createLinearGradient(x, 0, x + L, 0); g.addColorStop(0, 'rgba(255,244,205,.62)'); g.addColorStop(1, 'rgba(255,244,205,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(x + 18 * k * q.d, y - 3 * k); c.lineTo(x + L, y - 58 * k); c.lineTo(x + L, fy + 6 * k); c.lineTo(x + 18 * k * q.d, y + 4 * k); c.fill();
          person(c, x, fy, 118 * k, { dir: q.d, walk: q.wait > 0 ? 0 : q.ph, body: '#1b2230', dark: '#10151f', rim: o.col, skin: '#c89878', hair: '#0c1018', cap: 1, arm: 1 }); }
        for (const m of s.cams) { const x = X(m.x), y = fy - 330 * k, b = X(this.beam(s, m)); g = c.createLinearGradient(0, y, 0, fy); g.addColorStop(0, 'rgba(255,80,110,.5)'); g.addColorStop(1, 'rgba(255,80,110,.1)'); c.fillStyle = g; c.beginPath(); c.moveTo(x, y); c.lineTo(b - 36 * k, fy); c.lineTo(b + 36 * k, fy); c.fill(); c.fillStyle = '#ff506e'; c.beginPath(); c.arc(x, y, 5 * k, 0, TAU); c.fill(); }
        const h = hid(s), me = () => person(c, X(s.x), fy, 112 * k, { dir: 1, walk: s.w ? s.ph : 0, crouch: h ? 1 : 0, body: '#27475a', dark: '#17303f', rim: '#3ff3ff', skin: '#b07a55', hair: '#121212', item: o.item }); if (!h) me();
        for (const x0 of covers) { const x = X(x0), w = 104 * k; if (x > W + w || x < -w) continue; 
          const rackH = 88 * k; c.fillStyle = o.rack; c.fillRect(x - w / 2, fy - rackH * 0.62, w, rackH * 0.62 + 5 * k); c.fillStyle = 'rgba(255,255,255,.09)'; c.fillRect(x - w / 2, fy - rackH * 0.62, w, 3 * k); c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(x - w / 2 + 6 * k, fy - rackH * 0.3, w - 12 * k, 2 * k);
          for (let i = 0; i < 4; i++) bush(c, x - w / 2 + (15 + i * 25) * k, fy - rackH * 0.6, 32 * k, '#1f5a3a', '#2e7a4a'); c.fillStyle = o.lamp; c.globalAlpha = 0.6; c.fillRect(x - w / 2, fy - rackH * 0.62 - 44 * k, w, 3 * k); c.globalAlpha = 0.07; c.beginPath(); c.moveTo(x - w / 2, fy - rackH * 0.62 - 41 * k); c.lineTo(x + w / 2, fy - rackH * 0.62 - 41 * k); c.lineTo(x + w * 0.62, fy); c.lineTo(x - w * 0.62, fy); c.fill(); c.globalAlpha = 1; if (h && Math.abs(s.x - x0) < 44) { c.globalAlpha = 0.5; me(); c.globalAlpha = 1; } } // you can still make yourself out behind the rack
        g = c.createRadialGradient(W / 2, H * 0.6, H * 0.2, W / 2, H * 0.6, Math.max(W, H) * 0.75); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.75)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
        if (s.al > 0.02) { const x = X(s.x), y = fy - 150 * k; c.strokeStyle = 'rgba(255,255,255,.25)'; c.lineWidth = 4; c.beginPath(); c.arc(x, y, 13, 0, TAU); c.stroke(); c.strokeStyle = '#ff506e'; c.beginPath(); c.arc(x, y, 13, -Math.PI / 2, -Math.PI / 2 + TAU * s.al); c.stroke(); c.font = F(700, 16); c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText('!', x, y + 6); }
        if (s.fl > 0) { c.fillStyle = `rgba(255,40,70,${s.fl * 0.4})`; c.fillRect(0, 0, W, H); }
        c.textAlign = 'left'; for (let i = 0; i < 3; i++) { c.fillStyle = i < 3 - s.hits ? '#3ff3ff' : 'rgba(255,255,255,.15)'; c.fillRect(16 + i * 26, H - 34, 20, 6); }
      }
    };
  }
  const GAMES = {
    sneak: stealth({ t: 'The last night', how: 'Carry the seed tin out of Halcyon. Hold anywhere to walk, and let go behind a rack to hide from the torches.', col: '#38ffb0', covers: 6, guards: [[1, 2, 62], [3, 5, 78]], eye: 2.4, item: 1, exit: 'WAY OUT', sky: ['#050b12', '#0a1a20'], glow: '#14404a', floor: '#0b161b', rack: '#16262d', lamp: '#ffd9f0', win: ['You are out', 'Rain on your face, the tin under your coat.'], lose: ['Caught in the light', 'The guard walks you to the door. He never looks inside your coat.'] }),
    tower: stealth({ t: 'Verdant tower', how: 'Reach the records room. Hold to walk, let go behind the planters to hide. Red cameras see you too.', col: '#b78bff', covers: 7, guards: [[1, 3, 84], [4, 6, 92]], cams: [[0, 1.1, 0], [3, 1.35, 2]], eye: 2.7, item: 0, exit: 'RECORDS', sky: ['#080612', '#150f26'], glow: '#3a2468', floor: '#100c1c', rack: '#231c38', lamp: '#d9c8ff', win: ['The records room', 'The door clicks shut behind you.'], lose: ['Alarm', 'You run for the stairs with nothing in your hands.'] }),

    /* ---------- microscope ---------- */
    spores: {
      t: 'Under the lens', how: 'Drag the lens across the leaf. Amber clusters are spores: hold still on each one until it is logged. Blue beads are only water.', hint: 'Drag the lens. Hold it on the amber clusters.', col: '#ffc23d', mood: 'mystery',
      win: ['Every sample matches', 'The same spore, again and again.'], lose: ['Not enough samples', 'You logged a few. Mara can work with it, or look again.'], prog: s => s.got / 6,
      size(s) { const w = Math.min(s.W * 0.92, 720), h = Math.min(s.H * 0.62, 460); s.r = { x: (s.W - w) / 2, y: (s.H - h) / 2 + 28, w, h }; s.R = clamp(Math.min(w, h) * 0.24, 62, 105); this.tex(s); },
      tex(s) { // the leaf is drawn once at three times size; the lens shows it at full scale
        const Z = 3, q = document.createElement('canvas'), w = q.width = Math.round(s.r.w * Z / 1.5), h = q.height = Math.round(s.r.h * Z / 1.5), c = q.getContext('2d'); s.tx = q; s.z = w / s.r.w;
        const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#1f5a2c'); g.addColorStop(0.5, '#2f7a38'); g.addColorStop(1, '#19481f'); c.fillStyle = g; c.fillRect(0, 0, w, h);
        for (let i = 0; i < 1500; i++) { const x = rnd(0, w), y = rnd(0, h), r = rnd(6, 13); c.strokeStyle = `rgba(150,220,120,${rnd(0.04, 0.13)})`; c.lineWidth = 1.2; c.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU, d = r * (0.8 + ((i + k * 3) % 5) / 10); k ? c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d) : c.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } c.closePath(); c.stroke(); }
        const vein = (x, y, a, l, wd) => { if (l < 26) return; c.strokeStyle = 'rgba(170,225,130,.36)'; c.lineWidth = wd; c.beginPath(); c.moveTo(x, y); const x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l; c.quadraticCurveTo(x + Math.cos(a + 0.12) * l * 0.5, y + Math.sin(a + 0.12) * l * 0.5, x2, y2); c.stroke(); vein(x2, y2, a + 0.5, l * 0.5, wd * 0.6); vein(x2, y2, a - 0.45, l * 0.52, wd * 0.6); };
        c.strokeStyle = 'rgba(190,235,150,.5)'; c.lineWidth = 11; c.beginPath(); c.moveTo(0, h * 0.62); c.quadraticCurveTo(w * 0.5, h * 0.5, w, h * 0.4); c.stroke(); for (let i = 0; i < 8; i++) { const x = w * (0.06 + i * 0.125), y = h * (0.61 - i * 0.026); vein(x, y, -0.95, h * 0.27, 5); vein(x + 24, y, 0.95, h * 0.25, 5); }
        for (const p of s.pts || []) { const x = p.x * w, y = p.y * h, gg = c.createRadialGradient(x, y, 2, x, y, 46); gg.addColorStop(0, p.bad ? 'rgba(96,66,20,.62)' : 'rgba(120,200,255,.12)'); gg.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gg; c.fillRect(x - 46, y - 46, 92, 92); } },
      init(s) { s.pts = []; const cells = [[0.15, 0.22], [0.5, 0.16], [0.84, 0.24], [0.13, 0.76], [0.42, 0.82], [0.72, 0.7], [0.92, 0.82], [0.32, 0.45], [0.66, 0.42]].sort(() => Math.random() - 0.5); cells.forEach(([x, y], i) => s.pts.push({ x: clamp(x + rnd(-0.05, 0.05), 0.08, 0.92), y: clamp(y + rnd(-0.05, 0.05), 0.1, 0.9), bad: i < 6, f: 0, sd: i * 13 })); s.got = 0; s.lx = 0.5; s.ly = 0.5; this.size(s); },
      step(s, dt) { const r = s.r; if (s.hold) { s.lx = lerp(s.lx, clamp((s.px - r.x) / r.w, 0, 1), 0.35); s.ly = lerp(s.ly, clamp((s.py - r.y) / r.h, 0, 1), 0.35); }
        s.near = null; for (const p of s.pts) { const d = Math.hypot((p.x - s.lx) * r.w, (p.y - s.ly) * r.h); if (d < s.R * 0.42 && p.bad && p.f < 1) { p.f = Math.min(1, p.f + dt / 0.85); s.near = p; if (p.f >= 1) { s.got++; snd('buy'); } } else if (p.f < 1) p.f = Math.max(0, p.f - dt); }
        hint(s.near ? 'Hold it there' : `Clusters logged: ${s.got} of 6 · ${Math.max(0, Math.ceil(42 - s.t))} s`); if (s.got >= 6) finish(1); else if (s.t > 42) finish(s.got / 6 * 0.95); },
      draw(s, c) { const { W, H, r, R } = s, X = r.x + s.lx * r.w, Y = r.y + s.ly * r.h, z = 2.3; c.fillStyle = '#04080a'; c.fillRect(0, 0, W, H); let g = c.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, Math.max(W, H) * 0.6); g.addColorStop(0, 'rgba(255,194,61,.09)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
        c.save(); c.beginPath(); c.moveTo(r.x, r.y + r.h * 0.55); c.bezierCurveTo(r.x + r.w * 0.12, r.y - r.h * 0.1, r.x + r.w * 0.8, r.y - r.h * 0.12, r.x + r.w, r.y + r.h * 0.42); c.bezierCurveTo(r.x + r.w * 0.85, r.y + r.h * 1.1, r.x + r.w * 0.15, r.y + r.h * 1.14, r.x, r.y + r.h * 0.55); c.clip(); c.globalAlpha = 0.72; c.drawImage(s.tx, r.x, r.y, r.w, r.h); c.restore();
        c.save(); c.beginPath(); c.arc(X, Y, R, 0, TAU); c.clip(); c.fillStyle = '#0a1a0e'; c.fillRect(X - R, Y - R, R * 2, R * 2); c.drawImage(s.tx, X - s.lx * r.w * z, Y - s.ly * r.h * z, r.w * z, r.h * z);
        for (const p of s.pts) { const x = X + (p.x - s.lx) * r.w * z, y = Y + (p.y - s.ly) * r.h * z; if (Math.hypot(x - X, y - Y) > R + 60) continue; for (let i = 0; i < (p.bad ? 26 : 9); i++) { const a = i * 2.4 + p.sd, d = Math.sqrt(i) * (p.bad ? 6.5 : 9), sx = x + Math.cos(a) * d, sy = y + Math.sin(a) * d + Math.sin(s.T * 2 + i) * 0.6, q = p.bad ? 4.4 : 7; g = c.createRadialGradient(sx - q * 0.3, sy - q * 0.4, 0.4, sx, sy, q); if (p.bad) { g.addColorStop(0, '#fff0c0'); g.addColorStop(0.45, '#ffb43a'); g.addColorStop(1, '#7a3a08'); } else { g.addColorStop(0, '#fff'); g.addColorStop(0.5, 'rgba(120,200,255,.55)'); g.addColorStop(1, 'rgba(60,140,220,.25)'); } c.fillStyle = g; c.beginPath(); c.ellipse(sx, sy, q, p.bad ? q * 0.72 : q, a, 0, TAU); c.fill(); } }
        g = c.createRadialGradient(X, Y, R * 0.55, X, Y, R); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.6)'); c.fillStyle = g; c.fillRect(X - R, Y - R, R * 2, R * 2); c.restore();
        c.strokeStyle = '#10181c'; c.lineWidth = 9; c.beginPath(); c.arc(X, Y, R + 3, 0, TAU); c.stroke(); c.strokeStyle = 'rgba(255,194,61,.75)'; c.lineWidth = 1.5; c.beginPath(); c.arc(X, Y, R + 8, 0, TAU); c.stroke(); if (s.near) { c.strokeStyle = '#ffc23d'; c.lineWidth = 6; c.beginPath(); c.arc(X, Y, R + 3, -Math.PI / 2, -Math.PI / 2 + TAU * s.near.f); c.stroke(); }
        for (const p of s.pts) if (p.f >= 1) { const x = r.x + p.x * r.w, y = r.y + p.y * r.h; c.strokeStyle = '#ffc23d'; c.lineWidth = 2; c.strokeRect(x - 11, y - 11, 22, 22); c.beginPath(); c.moveTo(x - 5, y); c.lineTo(x - 1, y + 4); c.lineTo(x + 6, y - 5); c.stroke(); } }
    },

    /* ---------- storm ---------- */
    storm: {
      t: 'Storm night', how: 'The power is out and the roof leaks. Drag the sheet left and right to catch the water before it hits your plants.', hint: 'Drag to move the sheet. Watch the roof for the next leak.', col: '#7fd8ff', win: ['The lights come back', 'Wet floor, dry plants.'], lose: ['Soaked', 'The plants took a beating, but the roots held.'], prog: s => s.t / 32,
      init(s) { Object.assign(s, { dr: [], nx: 0.8, ok: 0, bad: 0, sx: s.W / 2, bolt: 0, nb: 3, hurt: [0, 0, 0, 0, 0], sp: [] }); },
      step(s, dt) { const { W, H } = s, fy = H * 0.84, y0 = H * 0.2, sw = clamp(W * 0.2, 78, 150); s.sw = sw; const tx = s.key ? s.sx + s.key * 700 * dt : s.px; s.sx = clamp(s.key ? tx : lerp(s.sx, tx, 1 - Math.pow(0.0005, dt)), sw / 2, W - sw / 2); if (s.key) s.px = s.sx;
        s.nx -= dt; if (s.nx < 0 && s.t < 29) { s.nx = lerp(1.15, 0.52, s.t / 30); const px = s.dr.length ? s.dr[s.dr.length - 1].x : W / 2; s.dr.push({ x: clamp(px + rnd(-1, 1) * W * 0.42, 24, W - 24), y: y0, wait: 0.55, v: 0 }); }
        const sy = H * 0.6; for (const d of s.dr) { if (d.wait > 0) { d.wait -= dt; continue; } d.v = Math.min(H * 0.95, d.v + H * 1.1 * dt); const o = d.y; d.y += d.v * dt; if (o <= sy && d.y >= sy && Math.abs(d.x - s.sx) < sw / 2 + 5) { d.end = 1; s.ok++; snd('drop'); for (let i = 0; i < 7; i++) s.sp.push({ x: d.x, y: sy, vx: rnd(-90, 90), vy: rnd(-150, -40), t: 0.5 }); } else if (d.y > fy - 46) { d.end = 1; s.bad++; s.hurt[clamp(Math.floor(d.x / W * 5), 0, 4)] = 1; snd('tick'); for (let i = 0; i < 9; i++) s.sp.push({ x: d.x, y: fy - 46, vx: rnd(-120, 120), vy: rnd(-170, -50), t: 0.5 }); } }
        s.dr = s.dr.filter(d => !d.end); for (const p of s.sp) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 520 * dt; p.t -= dt; } s.sp = s.sp.filter(p => p.t > 0); s.hurt = s.hurt.map(h => Math.max(0, h - dt)); s.bolt = Math.max(0, s.bolt - dt * 1.7); s.nb -= dt; if (s.nb < 0) { s.nb = rnd(4, 7); s.bolt = 1; snd('thunder'); }
        hint(`Caught ${s.ok} · missed ${s.bad}`); if (s.t > 32) finish(s.ok / Math.max(1, s.ok + s.bad)); },
      draw(s, c) { const { W, H } = s, fy = H * 0.84, y0 = H * 0.2, sw = s.sw || 90, L = s.over && s.score >= 0.5 ? 1 : 0, b = Math.max(s.bolt * (Math.sin(s.T * 45) > -0.3 ? 1 : 0.35), 0); let g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#060b12'); g.addColorStop(1, '#0c151d'); c.fillStyle = g; c.fillRect(0, 0, W, H);
        const wx = W * 0.5 - 110, ww = 220; c.save(); c.beginPath(); c.rect(wx, y0 + 34, ww, 130); c.clip(); c.fillStyle = b > 0.2 ? `rgba(190,215,255,${0.35 + b * 0.5})` : '#0b1a2e'; c.fillRect(wx, y0 + 34, ww, 130); c.translate(wx, y0 + 34); rainOn(c, ww, 130, s.T, 0.5); if (b > 0.35) { c.strokeStyle = '#fff'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(130, 0); c.lineTo(112, 36); c.lineTo(134, 52); c.lineTo(104, 100); c.stroke(); } c.restore(); c.strokeStyle = '#1b2833'; c.lineWidth = 6; c.strokeRect(wx, y0 + 34, ww, 130); c.beginPath(); c.moveTo(W / 2, y0 + 34); c.lineTo(W / 2, y0 + 164); c.stroke();
        c.fillStyle = '#141f28'; c.fillRect(0, y0 - 16, W, 16); c.fillStyle = '#1f2e3a'; for (let x = 0; x < W; x += 46) c.fillRect(x, y0 - 16, 3, 16); c.fillStyle = '#0d171e'; c.fillRect(0, fy, W, H - fy); g = c.createLinearGradient(0, fy, 0, H); g.addColorStop(0, 'rgba(140,200,240,.16)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, fy, W, H - fy);
        for (let i = 0; i < 5; i++) { const x = W * (0.1 + i * 0.2), h = s.hurt[i], sh = Math.sin(s.T * 30) * h * 4; c.fillStyle = '#23303a'; c.beginPath(); c.moveTo(x - 24, fy - 26); c.lineTo(x + 24, fy - 26); c.lineTo(x + 18, fy + 8); c.lineTo(x - 18, fy + 8); c.fill(); const lit = L ? 1 : Math.max(b * 0.8, clamp(1 - Math.abs(x - s.sx) / (sw * 1.1), 0, 1) * 0.75); bush(c, x + sh, fy - 24, clamp(W * 0.085, 40, 74), `rgb(${26 + lit * 50},${58 + lit * 104},${42 + lit * 44})`, `rgb(${20 + lit * 36},${46 + lit * 82},${36 + lit * 34})`); }
        g = c.createRadialGradient(s.sx, H * 0.6, 8, s.sx, H * 0.6, sw * 2.1); g.addColorStop(0, 'rgba(255,236,190,.22)'); g.addColorStop(1, 'rgba(255,236,190,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
        for (const d of s.dr) { if (d.wait > 0) { c.fillStyle = `rgba(127,216,255,${0.9 - d.wait})`; c.beginPath(); c.arc(d.x, y0 + 3, 3 + (0.55 - d.wait) * 9, 0, Math.PI); c.fill(); continue; } c.fillStyle = '#a9e4ff'; c.beginPath(); c.moveTo(d.x, d.y - 19); c.quadraticCurveTo(d.x + 9, d.y - 1, d.x, d.y + 5); c.quadraticCurveTo(d.x - 9, d.y - 1, d.x, d.y - 19); c.fill(); }
        const sy = H * 0.6; c.fillStyle = '#3f6f8a'; c.strokeStyle = '#a9e4ff'; c.lineWidth = 2; c.beginPath(); c.moveTo(s.sx - sw / 2, sy - 5); c.quadraticCurveTo(s.sx, sy + 22, s.sx + sw / 2, sy - 5); c.lineTo(s.sx + sw / 2 - 5, sy + 9); c.quadraticCurveTo(s.sx, sy + 36, s.sx - sw / 2 + 5, sy + 9); c.closePath(); c.fill(); c.stroke();
        c.fillStyle = '#c9efff'; for (const p of s.sp) c.fillRect(p.x, p.y, 2.5, 2.5); if (b > 0.05) { c.fillStyle = `rgba(210,228,255,${b * 0.22})`; c.fillRect(0, 0, W, H); } if (L) { g = c.createLinearGradient(0, y0, 0, H); g.addColorStop(0, 'rgba(255,240,205,.5)'); g.addColorStop(1, 'rgba(255,240,205,.06)'); c.fillStyle = g; c.fillRect(0, y0, W, H - y0); } }
    },

    /* ---------- the hearing ---------- */
    speech: {
      t: 'Your turn to speak', how: 'The room is watching. Tap when each word reaches the ring to land it.', hint: 'Tap as the word meets the ring', col: '#9ad1ff', mood: 'hope', win: ['The room is on its feet', 'Even the inspector is smiling.'], lose: ['Your voice cracks', 'A few people clap anyway. You said it.'], prog: s => s.i / WORDS.length,
      init(s) { let t = 1.8; s.ws = WORDS.map((w, i) => { const q = { w, at: t, r: null }; t += /[.]$/.test(w) ? 1.75 : i > 9 ? 0.92 : 1.12; return q; }); s.end = t + 0.6; s.i = 0; s.up = 0; s.pts = 0; s.pu = 0; s.say = ''; s.st = 0; },
      tap(s) { const w = s.ws[s.i]; if (!w) return; const d = Math.abs(w.at - s.t); if (d > 0.42) return; w.r = d < 0.13 ? 1 : d < 0.27 ? 0.7 : 0.25; s.pts += w.r; s.i++; s.pu = 1; s.say = w.r === 1 ? 'Clear' : w.r > 0.5 ? 'Good' : 'Rushed'; s.st = 0.7; snd(w.r > 0.5 ? 'buy' : 'tick'); },
      step(s, dt) { const w = s.ws[s.i]; if (w && s.t > w.at + 0.27) { w.r = 0; s.i++; s.say = 'Missed'; s.st = 0.7; } s.up = lerp(s.up, s.i ? s.pts / s.i : 0, dt * 2); s.pu = Math.max(0, s.pu - dt * 2.4); s.st = Math.max(0, s.st - dt); if (s.t > s.end) finish(s.pts / WORDS.length); },
      draw(s, c) { const { W, H } = s, X = W * 0.5, Y = H * 0.46, V = Math.min(W * 0.36, 210); let g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0c111b'); g.addColorStop(1, '#05080d'); c.fillStyle = g; c.fillRect(0, 0, W, H);
        for (let i = 0; i < 9; i++) { c.fillStyle = 'rgba(154,209,255,.05)'; c.fillRect(W * (i + 0.2) / 9, H * 0.14, W / 15, H * 0.3); } g = c.createRadialGradient(X, Y, 10, X, Y, H * 0.42); g.addColorStop(0, `rgba(255,226,170,${0.17 + s.pu * 0.2})`); g.addColorStop(1, 'rgba(255,226,170,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
        c.strokeStyle = 'rgba(154,209,255,.55)'; c.lineWidth = 1.5; c.beginPath(); for (let x = 0; x <= W; x += 4) { const a = (6 + s.pu * 46) * Math.exp(-Math.pow((x - X) / (W * 0.3), 2)); const y = Y + Math.sin(x * 0.07 + s.T * 14) * a * Math.sin(x * 0.023 + s.T * 3); x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
        c.strokeStyle = '#9ad1ff'; c.lineWidth = 3 + s.pu * 5; c.beginPath(); c.arc(X, Y, 42 + s.pu * 12, 0, TAU); c.stroke(); c.textAlign = 'center'; c.textBaseline = 'middle';
        for (const w of s.ws) { const d = w.at - s.t; if (d > 3 || d < -0.9) continue; const x = X + Math.max(d, w.r != null ? 0 : -1) * V, a = w.r != null ? clamp(0.9 + d, 0, 1) : clamp(3 - d, 0, 1); c.globalAlpha = a; c.font = F(700, w.r ? 25 : 21); c.fillStyle = w.r == null ? '#eaffff' : w.r > 0.5 ? '#38ffb0' : w.r > 0 ? '#ffc23d' : '#5c6c78'; c.fillText(w.w.toUpperCase().replace('.', ''), x, w.r != null ? Y + (w.r ? -1 : 1) * Math.min(1, -d + 0.3) * 62 : Y); c.globalAlpha = 1; }
        if (s.st > 0) { c.globalAlpha = Math.min(1, s.st * 2); c.font = F(600, 15); c.fillStyle = '#b9d6e0'; c.fillText(s.say, X, Y + 72); c.globalAlpha = 1; } c.textBaseline = 'alphabetic';
        for (let r = 0; r < 3; r++) { const n = Math.ceil(W / 58) + 1, y = H * (0.8 + r * 0.095); for (let i = 0; i < n; i++) { const up = clamp((s.up * 1.35 - ((i * 7 + r * 5) % 11) / 11) * 3, 0, 1), x = (i + (r % 2) * 0.5) * 58, yy = y - up * 34 + Math.sin(s.T * 3 + i) * up * 3, q = 1 + r * 0.16; c.fillStyle = ['#18202e', '#111824', '#0a0f18'][r]; c.beginPath(); c.arc(x, yy - 26 * q, 11 * q, 0, TAU); c.fill(); c.beginPath(); c.ellipse(x, yy + 22 * q, 23 * q, 36 * q, 0, Math.PI, 0); c.fill(); c.fillRect(x - 23 * q, yy + 21 * q, 46 * q, H); if (up > 0.6) { c.strokeStyle = c.fillStyle; c.lineWidth = 8 * q; c.lineCap = 'round'; c.beginPath(); c.moveTo(x + 15 * q, yy + 4); c.lineTo(x + 21 * q, yy - 38 * q); c.stroke(); } c.strokeStyle = `rgba(154,209,255,${0.12 + up * 0.35})`; c.lineWidth = 1.5; c.beginPath(); c.arc(x, yy - 26 * q, 11 * q, -2.6, -0.5); c.stroke(); } } }
    }
  };
  const WORDS = ['Small', 'growers', 'feed', 'this', 'city.', 'From', 'balconies', 'and', 'back', 'rooms.', 'We', 'did', 'not', 'make', 'this', 'blight.', 'Let', 'us', 'grow.'];
  window.SETP = { play, GAMES, busy: () => !!S, _s: () => S };
})();

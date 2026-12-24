/* Cut scenes, holo calls and chapter cards for the story campaign.
   CINE.play(beats, opts)  in-engine cut scene: letterbox, slow camera move on the live 3D view, one short line at a time.
   CINE.call(who, lines)   small holo video call during play; lines advance on tap or by themselves.
   CINE.card(kicker, title, sub)  full-screen chapter title card.
   A beat: { who, line, cam: { focus, zoom, x, y }, fx: 'rain' | 'flash' | 'glitch', choice: [[label, value], ...] } */
(function () {
  const CAST = {
    mara: { name: 'Mara Okafor', role: 'Medical horticulturist', col: '#38ffb0', hair: 'bun' },
    dex: { name: 'Dex Varga', role: 'Rival grower', col: '#ff3d5e', hair: 'short' },
    ines: { name: 'Ines Halloran', role: 'Herb and produce broker', col: '#ffc23d', hair: 'long' },
    verdant: { name: 'R. Kessler', role: 'Verdant Pharma', col: '#b78bff', hair: 'slick' },
    you: { name: 'You', role: '', col: '#3ff3ff', hair: 'short' },
    jun: { name: 'Jun', role: 'Neighbour · balcony grower', col: '#7dff6a', hair: 'short' },
    priya: { name: 'Priya', role: 'Friend · chili fanatic', col: '#ff8a3d', hair: 'long' },
    sam: { name: 'Sam', role: 'Cousin · weekend grower', col: '#5cc6ff', hair: 'slick' },
    nadia: { name: 'Nadia', role: 'Night-shift driver', col: '#7f9cff', hair: 'bun' },
    omar: { name: 'Omar', role: 'Baker · up at three', col: '#ffb86b', hair: 'short' },
    bea: { name: 'Bea', role: 'Street singer', col: '#ff7ac0', hair: 'long' },
    quan: { name: 'Mr Quan', role: 'Retired · chess in the park', col: '#c9d48a', hair: 'slick' },
    kit: { name: 'Kit', role: 'Painter · odd hours', col: '#4ff0d8', hair: 'short' },
    sys: { name: 'HALCYON OS', role: 'System', col: '#3ff3ff', hair: 'none' },
  };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // holo bust drawn in SVG: head, neck, shoulders, a hair shape, scan lines
  function portrait(who, expr) {
    if (window.COMIC && COMIC.LOOK && COMIC.LOOK[who] && COMIC.face) return COMIC.face(who, expr);
    const c = CAST[who] || CAST.sys, k = c.col;
    if (c.hair === 'none') return `<svg viewBox="0 0 100 100" class="pt"><circle cx="50" cy="50" r="30" fill="none" stroke="${k}" stroke-width="2"/><circle cx="50" cy="50" r="18" fill="none" stroke="${k}" stroke-width="1" stroke-dasharray="3 4"/><circle cx="50" cy="50" r="6" fill="${k}"/><path d="M50 8v12M50 80v12M8 50h12M80 50h12" stroke="${k}" stroke-width="1.5"/></svg>`;
    const hair = { bun: `<circle cx="50" cy="20" r="9"/><path d="M30 42c0-16 9-24 20-24s20 8 20 24c-4-8-12-12-20-12s-16 4-20 12z"/>`, short: `<path d="M31 40c0-15 8-22 19-22s19 7 19 22c-3-5-8-9-19-9s-16 4-19 9z"/>`, long: `<path d="M29 44c0-17 9-26 21-26s21 9 21 26v22c-3-4-5-10-6-18-3-7-8-11-15-11s-12 4-15 11c-1 8-3 14-6 18z"/>`, slick: `<path d="M31 38c1-13 9-20 19-20 11 0 18 6 19 18-6-6-14-8-22-7-7 1-12 4-16 9z"/>` }[c.hair];
    return `<svg viewBox="0 0 100 100" class="pt"><defs><pattern id="sl-${who}" width="4" height="3" patternUnits="userSpaceOnUse"><rect width="4" height="1.4" fill="${k}" opacity=".55"/></pattern><linearGradient id="fd-${who}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${k}" stop-opacity=".5"/><stop offset="1" stop-color="${k}" stop-opacity="0"/></linearGradient></defs>
      <g fill="url(#sl-${who})" stroke="${k}" stroke-width="1.2"><path d="M14 100c2-20 16-30 36-30s34 10 36 30z"/><path d="M43 62h14v10H43z"/><ellipse cx="50" cy="44" rx="17" ry="21"/></g>
      <g fill="${k}" opacity=".85">${hair}</g><path d="M14 100c2-20 16-30 36-30s34 10 36 30z" fill="url(#fd-${who})"/></svg>`;
  }
  let el = null, st = null;
  function root() {
    if (el) return el;
    el = document.createElement('div'); el.id = 'cine'; el.hidden = true;
    el.innerHTML = `<div class="cart"></div><div class="cbar top"></div><div class="cbar bot"></div><div class="cfx"></div><div class="cshow" hidden></div><div class="csub"><div class="cpt"></div><div class="ctx"><div class="cpips"></div><b class="cwho"></b><p class="cline"></p><div class="cch"></div></div></div><div class="cbtns"><button class="cauto" title="Play lines by themselves">Auto</button><button class="cskip">Skip ▸▸</button></div><div class="ctap">tap to continue</div>`;
    document.body.appendChild(el);
    el.addEventListener('click', e => {
      if (e.target.closest('.cskip')) { skip(); return; }
      if (e.target.closest('.cauto')) { auto = !auto; try { localStorage.setItem('growroom.cauto', auto ? '1' : ''); } catch (x) { } el.classList.toggle('auto', auto); if (auto && st && !st.typing) arm(); return; }
      const ch = e.target.closest('[data-cc]'); if (ch) { pick(ch.dataset.cc); return; }
      if (st && st.beats[st.i] && st.beats[st.i].choice) return;
      if (st && st.typing) { st.typing = false; return; }
      next();
    });
    return el;
  }
  function type(p, txt) {
    st.typing = true; el.classList.add('talk'); let n = 0; p.textContent = ''; const tok = st.tok = (st.tok || 0) + 1, me = st;
    // the whole line is laid out from the start (the untyped rest is invisible), so the box never jumps or reflows while typing
    const vis = document.createElement('span'), rest = document.createElement('span'); rest.className = 'tw'; p.textContent = ''; p.append(vis, rest); rest.textContent = txt;
    const put = k => { vis.textContent = txt.slice(0, k); rest.textContent = txt.slice(k); };
    const tick = () => { if (!st || st !== me || st.tok !== tok) return; if (!st.typing) { put(txt.length); el.classList.remove('talk'); arm(); return; } n += 2; put(n); if (n % 6 === 0 && me.beats[me.i] && me.beats[me.i].who && window.SFX && SFX.voice) SFX.voice(me.beats[me.i].who); if (n < txt.length) setTimeout(tick, 22); else { st.typing = false; arm(); setTimeout(() => { if (st === me && !st.typing) el.classList.remove('talk'); }, 260); } };
    tick();
  }
  // illustrated scene behind the subtitles: crossfades when the set changes; when only the people change,
  // they walk in, slide to new spots and change expression in place. The speaker is lit, the others dim.
  const SVGNS = 'http://www.w3.org/2000/svg';
  function fit(sc, port) { // narrow screens: pull people toward the middle so nobody is cut off
    const n = (sc.chars || []).length; if (!port || n < 2) return sc;
    const k = n >= 3 ? .58 : .74, ks = n >= 3 ? .84 : .94;
    return Object.assign({}, sc, { chars: sc.chars.map(([w, x, e, o]) => [w, 200 + (x - 200) * k, e, Object.assign({}, o, { s: ((o && o.s) || .86) * ks })]) });
  }
  function syncChars(svg, sc) {
    const P = svg.dataset.p, g = svg.querySelector('.chs'); if (!g) return;
    const want = sc.chars || [], seen = new Set();
    want.forEach(([who, x, e, o], i) => {
      seen.add(who); let n = g.querySelector(`.ch[data-who="${who}"]`); const tmp = document.createElementNS(SVGNS, 'svg');
      tmp.innerHTML = COMIC.charG(who, x, e, o, P, i); const fresh = tmp.firstElementChild;
      if (!n) { fresh.classList.add('enter'); fresh.dataset.e = e || ''; g.appendChild(fresh); return; }
      n.classList.remove('leave'); n.style.transform = fresh.style.transform;
      if ((n.dataset.e || '') !== (e || '')) { n.replaceChild(fresh.firstElementChild, n.firstElementChild); n.dataset.e = e || ''; }
    });
    g.querySelectorAll('.ch').forEach(n => { if (!seen.has(n.dataset.who) && !n.classList.contains('leave')) { n.classList.add('leave'); setTimeout(() => n.remove(), 600); } });
  }
  function art(b) {
    const box = el.querySelector('.cart');
    if (b.scene === null) { st.scene = null; } else if (b.scene) st.scene = b.scene;
    const sc0 = st.scene; el.classList.toggle('art', !!sc0);
    if (!sc0 || !window.COMIC) { box.innerHTML = ''; st.sKey = st.bKey = ''; return; }
    const W = el.clientWidth || innerWidth, H = el.clientHeight || innerHeight, kc = Math.max(W / 400, H / 240);
    const port = W / H < 1.2, k = port ? Math.min(kc, W / (sc0.bg === 'screen' ? 330 : 230)) : kc, /* a terminal close-up holds text: show all of it */ sw = 400 * k, sh = 240 * k, sc = fit(sc0, port);
    const sp = (sc.chars || []).find(q => q[0] === b.who), fx = sc.fx_x != null ? sc.fx_x : sp ? sp[1] : 200;
    const left = Math.max(W - sw, Math.min(0, W / 2 - fx * k)), top = port ? Math.max(0, (H - sh) / 2 - H * .07) : (H - sh) / 2;
    box.style.setProperty('--bgk', kc / k * 1.25);
    const key = JSON.stringify(sc), bKey = JSON.stringify(Object.assign({}, sc, { chars: null }));
    let L = box.lastElementChild;
    if (bKey !== st.bKey || !L) {
      st.bKey = bKey; L = document.createElement('div'); L.className = 'cl'; const svg = COMIC.panelSVG(sc); L.innerHTML = (port ? `<div class="clbg">${COMIC.panelSVG(Object.assign({}, sc, { chars: [] }))}</div>` : '') + svg;
      L.querySelectorAll(':scope > svg .ch').forEach(n => { n.classList.add('enter'); n.dataset.e = ((sc.chars || []).find(q => q[0] === n.dataset.who) || [])[2] || ''; });
      L.style.cssText = `width:${sw}px;height:${sh}px;transform:translate(${left}px,${top}px)`; box.appendChild(L);
      requestAnimationFrame(() => L.classList.add('in'));
      const old = [...box.children].slice(0, -1); setTimeout(() => old.forEach(o => o.remove()), 900);
    } else {
      if (key !== st.sKey) syncChars(L.querySelector(':scope > svg'), sc);
      L.style.transform = `translate(${left}px,${top}px)`;
    }
    st.sKey = key;
    const inScene = !!sp;
    L.querySelectorAll(':scope > svg .ch').forEach(n => { const me = n.dataset.who === b.who; n.classList.toggle('spk', me); n.classList.toggle('dim', inScene && !me); });
  }
  function show() {
    const b = st.beats[st.i], c = CAST[b.who] || CAST.sys;
    art(b);
    if (b.cam && st.opts.cam) st.opts.cam(b.cam);
    if (b.do) try { b.do(); } catch (e) { }
    // v1.52: the score follows the scene, and the place can be heard (rain, a crowd, a cafe)
    if (window.SFX && SFX.mood) { if (b.mood) SFX.mood(b.mood); const sc = st.scene || {}; SFX.scene(/rain/.test((b.fx || '') + (sc.fx || '') + (sc.bg || '')) ? 'rain' : /cafe|market|hall|lobby|warehouse/.test(sc.bg || '') ? 'crowd' : sc.bg ? 'room' : null); if (b.sfx) SFX.play(b.sfx); }
    el.style.setProperty('--ck', c.col);
    const ex = ((st.scene && st.scene.chars) || []).find(q => q[0] === b.who);
    const pk = b.who ? b.who + '|' + (ex ? ex[2] : b.expr || '') : '', pt = el.querySelector('.cpt'); if (pt.dataset.k !== pk) { pt.dataset.k = pk; pt.innerHTML = b.who ? portrait(b.who, ex ? ex[2] : b.expr) : ''; }
    const n = st.beats.length; el.querySelector('.cpips').innerHTML = n > 1 ? Array.from({ length: Math.min(n, 16) }, (_, j) => `<i class="${j < Math.round((st.i + 1) / n * Math.min(n, 16)) ? 'on' : ''}"></i>`).join('') : '';
    el.querySelector('.csub').classList.toggle('nar', !b.who);
    el.querySelector('.cwho').innerHTML = b.who ? `${esc(c.name)}<small>${esc(c.role)}</small>` : '';
    const sh = el.querySelector('.cshow');
    if (b.show) { sh.hidden = false; sh.style.setProperty('--sk', (CAST[b.show.who] || c).col); sh.classList.toggle('noimg', !b.show.img); sh.classList.toggle('vs', !!b.show.vs); sh.classList.remove('in'); sh.innerHTML = showCard(b.show); requestAnimationFrame(() => sh.classList.add('in')); }
    else if (!b.keepShow) { sh.hidden = true; sh.innerHTML = ''; sh.classList.remove('in'); }
    const fx = el.querySelector('.cfx'); fx.className = 'cfx ' + (b.fx || st.opts.fx || '');
    el.querySelector('.cch').innerHTML = b.choice ? `<small class="cdk">DECISION</small>` + b.choice.map(([l, v, h], j) => `<button data-cc="${esc(v)}" style="--d:${j * 90}ms"><b>${esc(l)}</b>${h ? `<small>${esc(h)}</small>` : ''}</button>`).join('') : '';
    el.classList.toggle('choosing', !!b.choice);
    el.querySelector('.ctap').hidden = !!b.choice;
    type(el.querySelector('.cline'), b.line || '');
    if (window.SFX) try { SFX.play('tick'); } catch (e) { }
  }
  const row = ([k, v, t]) => { const m = /^(\d+(?:\.\d+)?)%$/.exec(String(v)); return `<span class="${t || ''}"><em>${esc(k)}</em>${esc(v)}${m ? `<i class="shm" style="--v:${Math.min(100, +m[1])}%"></i>` : ''}</span>`; };
  function showCard(o) {
    const one = (q, cls) => `<div class="shc ${cls || ''}" style="--sk:${(CAST[q.who] || CAST.sys).col}">${q.img ? `<div class="shimg"><img src="${q.img}" alt=""><i class="shscan"></i><i class="shbase"></i></div>` : ''}<div class="shtx"><small>${esc(q.kicker || '')}</small><b>${esc(q.title || '')}</b>${(q.rows || []).map(row).join('')}${q.note ? `<p class="shnote">${esc(q.note)}</p>` : ''}</div></div>`;
    return o.vs ? `<div class="shvs">${one(o, 'a')}<em class="vsx">VS</em>${one(o.vs, 'b')}</div>` : one(o);
  }
  // auto mode: once a line has finished typing, move on after a pause that scales with its length
  let auto = false; try { auto = localStorage.getItem('growroom.cauto') === '1'; } catch (x) { }
  function arm() { if (!st) return; clearTimeout(st.at); const b = st.beats[st.i]; if (!auto || !b || b.choice) return; const me = st, i = st.i; st.at = setTimeout(() => { if (st === me && st.i === i && !st.typing) next(); }, 1300 + (b.line || '').length * 32 + (b.show ? 1500 : 0)); }
  function pick(v) { const b = st.beats[st.i]; st.choice = v; st.choices[b.key || 'choice'] = v; if (b.branch && b.branch[v]) st.beats.splice(st.i + 1, 0, ...b.branch[v]); if (window.SFX) try { SFX.play('buy'); } catch (e) { } next(); }
  // skip jumps to the next decision, so a choice is never skipped by accident
  function skip() { if (!st) return; const j = st.beats.findIndex((b, k) => k > st.i && b.choice); if (j < 0) { end(true); return; } let sc; for (let k = st.i + 1; k <= j; k++) if (st.beats[k].scene !== undefined) sc = st.beats[k].scene; for (let k = j; k >= 0 && sc === undefined; k--) if (st.beats[k].scene !== undefined) sc = st.beats[k].scene; st.i = j; if (sc !== undefined && !st.beats[j].scene) st.beats[j] = Object.assign({}, st.beats[j], { scene: sc }); st.typing = false; show(); }
  function next() { if (!st) return; clearTimeout(st.at); st.i++; if (st.i >= st.beats.length) end(false); else show(); }
  function end(skipped) {
    if (!st) return; const s = st; clearTimeout(s.at); st = null; el.classList.remove('on', 'choosing');
    setTimeout(() => { if (!st) el.hidden = true; }, 450);
    document.body.classList.remove('cine-on'); if (window.SFX && SFX.mood) { SFX.mood(null); SFX.scene(null); }
    if (s.opts.cam) s.opts.cam(null);
    if (s.opts.onEnd) s.opts.onEnd({ skipped, choice: s.choice, choices: s.choices });
  }
  function play(beats, opts) {
    root(); st = { beats: beats.slice(), opts: opts || {}, i: 0, typing: false, choice: null, choices: {}, scene: null, sKey: '' }; el.querySelector('.cart').innerHTML = ''; el.querySelector('.cpt').dataset.k = ''; el.classList.toggle('auto', auto);
    el.hidden = false; document.body.classList.add('cine-on'); requestAnimationFrame(() => el.classList.add('on'));
    show();
  }
  /* holo call: a small panel in the corner, no letterbox, game keeps running behind it */
  let cl = null, clT = 0;
  function call(who, lines, onEnd) {
    if (!cl) { cl = document.createElement('div'); cl.id = 'hcall'; cl.hidden = true; document.body.appendChild(cl); }
    const c = CAST[who] || CAST.sys; let i = 0;
    const draw = () => { cl.style.setProperty('--ck', c.col); cl.innerHTML = `<div class="hpt">${portrait(who)}<i class="hrec">● LIVE</i></div><div class="htx"><b>${esc(c.name)}<small>${esc(c.role)}</small></b><p>${esc(lines[i])}</p><span>${i + 1}/${lines.length} · tap</span></div>`; cl.classList.add('talk'); clearTimeout(cl._t); cl._t = setTimeout(() => cl.classList.remove('talk'), Math.min(2600, 400 + lines[i].length * 28)); };
    const adv = () => { clearTimeout(clT); i++; if (i >= lines.length) { cl.classList.remove('on'); setTimeout(() => { cl.hidden = true; }, 350); cl.onclick = null; if (onEnd) onEnd(); return; } draw(); clT = setTimeout(adv, 6500); };
    draw(); cl.hidden = false; requestAnimationFrame(() => cl.classList.add('on')); cl.onclick = adv; clearTimeout(clT); clT = setTimeout(adv, 6500);
    if (window.SFX) try { SFX.play('open'); } catch (e) { }
  }
  function card(kicker, title, sub, onEnd, x) { // x: { n, i } chapter pips, place: where you live now, recap: last choice
    const c = document.createElement('div'); c.className = 'ccard'; x = x || {};
    c.innerHTML = `<div class="cck">${esc(kicker)}</div><h1>${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}<i class="ccl"></i>${x.n ? `<div class="ccp">${Array.from({ length: x.n }, (_, j) => `<i class="${j < x.i ? 'd' : j === x.i ? 'on' : ''}"></i>`).join('')}</div>` : ''}${x.place ? `<div class="cch2"><small>HOME</small>${esc(x.place)}</div>` : ''}${x.recap ? `<div class="ccr">${esc(x.recap)}</div>` : ''}`;
    document.body.appendChild(c); requestAnimationFrame(() => c.classList.add('on'));
    let done = false; const fin = () => { if (done) return; done = true; c.classList.remove('on'); setTimeout(() => c.remove(), 500); if (onEnd) onEnd(); };
    c.addEventListener('click', fin); setTimeout(fin, x.recap || x.place ? 4200 : 3200);
  }
  window.CINE = { CAST, portrait, play, call, card, busy: () => !!st, cover: () => !!(st && el && el.classList.contains('art')) };
})();

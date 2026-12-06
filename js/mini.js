/* Mini-games for the processing room. Each major machine has its own short puzzle; the score (0..1) sets the
 * batch quality (0.5 = an auto run with no bonus). Seven mechanics, themed per machine:
 *   stop  - stop a moving marker in the target band (3 rounds, band shrinks)
 *   hold  - hold to raise a drifting needle and keep it in the green zone
 *   cuts  - switch the collecting vessel as each fraction band passes (abstract colour bands)
 *   spot  - tap the flawed items before time runs out
 *   events- three things go wrong: pick the best response each time
 *   pump  - pump a gauge into the target zone and hold it there without overshooting
 *   blend - set three sliders to match a target profile
 * Processes that involve drugs or spirits are abstract here: colours, gauges and choices, never real settings. */
(function () {
  const $ = s => document.querySelector(s);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- each machine's puzzle ---------- */
  const EV = {
    ferment: [
      ['A white film forms on the brine.', [['Skim it off and top up the brine', 1], ['Stir it back in', 0.2], ['Leave it and hope', 0.5]]],
      ['Vegetables poke above the brine.', [['Press them down under a weight', 1], ['Add more salt on top', 0.5], ['Ignore it', 0.1]]],
      ['Bubbling has slowed on day 6.', [['Taste: if sour enough, move it to the cold', 1], ['Add sugar to restart it', 0.3], ['Seal it tight and warm it', 0.4]]],
      ['The kitchen hit 30 °C overnight.', [['Move the crock somewhere cooler', 1], ['Add more salt to slow it', 0.6], ['Carry on as normal', 0.3]]],
      ['It smells strongly yeasty, not sour.', [['Check salt level and press down', 1], ['Shake the crock', 0.2], ['Add vinegar', 0.4]]]
    ],
    wine: [
      ['Fermentation stalls with sweetness left.', [['Warm it slightly and stir in more yeast nutrient', 1], ['Bottle it now', 0.1], ['Add more sugar', 0.3]]],
      ['A thick layer of sediment builds up.', [['Rack it off into a clean carboy', 1], ['Stir the sediment back in', 0.2], ['Leave it for months', 0.5]]],
      ['The airlock stops bubbling.', [['Take a gravity reading before deciding', 1], ['Open it and sniff', 0.3], ['Assume it is finished', 0.5]]],
      ['A faint vinegar smell appears.', [['Top up to cut the headspace and keep it sealed', 1], ['Leave the lid off to air it', 0.1], ['Add fruit', 0.3]]],
      ['It tastes harsh and young.', [['Age it a few more weeks', 1], ['Sweeten heavily', 0.4], ['Sell it now', 0.5]]]
    ],
    brew: [
      ['The boil is about to foam over.', [['Cut the heat until it settles', 1], ['Put the lid on', 0.1], ['Ignore it', 0.3]]],
      ['When do the aroma hops go in?', [['At the end of the boil', 1], ['At the very start', 0.4], ['Before mashing', 0.2]]],
      ['The wort is still hot.', [['Chill it fast before adding yeast', 1], ['Pitch the yeast now', 0.2], ['Leave it overnight open', 0.3]]],
      ['Fermentation is very vigorous.', [['Fit a blow-off tube', 1], ['Seal the airlock tighter', 0.2], ['Shake it', 0.3]]],
      ['Ready to bottle.', [['Add a measured priming sugar', 1], ['Add sugar by eye', 0.4], ['No sugar at all', 0.5]]]
    ],
    tincture: [
      ['The herbs float to the top.', [['Shake the jar daily so everything stays wet', 1], ['Leave it alone', 0.5], ['Pour some off', 0.2]]],
      ['Week two: colour is pale.', [['Give it the full steeping time', 1], ['Strain it now', 0.4], ['Heat the jar', 0.2]]],
      ['Pressing time.', [['Press slowly and squeeze the herb dry', 1], ['Just pour it off', 0.4], ['Blend it all', 0.3]]],
      ['Sediment in the bottles.', [['Let it settle and decant', 1], ['Shake before selling', 0.4], ['Leave it', 0.5]]]
    ],
    kombucha: [
      ['The new culture has brown strands.', [['Normal yeast strands: carry on', 1], ['Throw it all out', 0.2], ['Scrub the culture', 0.3]]],
      ['Day 8 and it is still sweet.', [['Give it a few more days', 1], ['Bottle it now', 0.4], ['Add more sugar', 0.2]]],
      ['Time to flavour it.', [['Bottle with fruit for a second ferment', 1], ['Add fruit to the big jar', 0.5], ['Skip flavouring', 0.6]]],
      ['Fuzzy dry spots on top.', [['That is mould: discard the batch', 1], ['Scrape them off', 0.1], ['Ignore them', 0]]]
    ],
    cure: [
      ['The jar hygrometer reads 70%.', [['Open the jars to let moisture out', 1], ['Seal them tighter', 0.1], ['Add a humidity pack', 0.3]]],
      ['A faint hay smell after a week.', [['Keep curing slowly; it fades', 1], ['Dry it in the oven', 0.1], ['Sell it now', 0.4]]],
      ['Jars read 58% and smell rich.', [['Keep them closed and burp weekly', 1], ['Open them all day', 0.3], ['Freeze them', 0.4]]],
      ['One jar smells of ammonia.', [['Spread that batch out to dry more', 1], ['Mix it with the others', 0.1], ['Seal it and wait', 0.2]]]
    ],
    garlic: [
      ['Day 10: cloves are turning tan.', [['Keep the heat steady and wait', 1], ['Turn the heat up', 0.3], ['Open it to check daily', 0.4]]],
      ['Condensation drips inside.', [['Wrap the bulbs so they stay moist, not wet', 1], ['Leave the lid open', 0.3], ['Ignore it', 0.5]]],
      ['Week 4: soft and black.', [['Dry them a few days before packing', 1], ['Pack them straight away', 0.5], ['Keep going another month', 0.4]]]
    ],
    extract: [
      ['The two layers will not separate.', [['Let it settle longer', 1], ['Shake it again', 0.2], ['Pour it all together', 0.1]]],
      ['The crystals look cloudy.', [['Run a second clean-up pass', 1], ['Sell them as they are', 0.5], ['Crush them finer', 0.3]]],
      ['The rig alarm flags a seal warning.', [['Stop and reseal before going on', 1], ['Carry on', 0.1], ['Turn the alarm off', 0]]]
    ]
  };
  // machine id -> game. Themes give each machine its own goal, look and wording.
  const G = {
    dehydrator: { g: 'spot', t: 'Tray check', goal: 'Tap the trays that are done (brittle and pale) before they over-dry.', item: 'tray', bad: 'Done', col: '#ffbe5a' },
    dehydrator_pro: { g: 'hold', t: 'Airflow balance', goal: 'Hold to boost the fan. Keep the drying rate in the green band: too fast case-hardens, too slow invites mould.', col: '#ffbe5a', lo: 0.42, hi: 0.62 },
    freezedryer: { g: 'hold', t: 'Vacuum hold', goal: 'Hold to pump. Keep the vacuum gauge in the green band while the ice sublimates.', col: '#7fd8ff', lo: 0.6, hi: 0.78 },
    stove: { g: 'hold', t: 'Hold the simmer', goal: 'Hold for heat. Keep the pot at a gentle simmer: boil over and it scorches, too low and it never sets.', col: '#ff8a5a', lo: 0.45, hi: 0.62 },
    canner: { g: 'spot', t: 'Seal check', goal: 'Tap every jar whose lid has not popped down. A bad seal spoils on the shelf.', item: 'jar', bad: 'Unsealed', col: '#ffd36b' },
    crock: { g: 'events', t: 'Tend the crock', goal: 'Things change in the crock over the weeks. Choose the right fix each time.', ev: 'ferment', col: '#b6f06b' },
    blender: null, sealer: null,
    teakit: { g: 'blend', t: 'Match the blend', goal: 'Set the three parts to match the target profile.', parts: ['Base leaf', 'Flowers', 'Spice'], col: '#c8f06b' },
    distiller: { g: 'cuts', t: 'Separate the oil', goal: 'Tap to switch vessels when the oil band starts and when it ends. Keep oil out of the hydrosol and water out of the oil.', bands: [['Water', '#3c86ff'], ['Oil', '#ffd36b'], ['Water', '#3c86ff']], col: '#ffd36b' },
    distiller_pro: { g: 'cuts', t: 'Separate the oil', goal: 'Tap when the oil band starts and when it ends.', bands: [['Water', '#3c86ff'], ['Oil', '#ffd36b'], ['Water', '#3c86ff']], col: '#ffd36b' },
    tincture: { g: 'events', t: 'Steep and press', goal: 'A few weeks in the jar. Choose well when it needs you.', ev: 'tincture', col: '#c08aff' },
    roaster: { g: 'stop', t: 'Hit the roast', goal: 'Stop the roast in the target band. Three batches, each target is tighter.', col: '#c88a5a', label: ['Light', 'Medium', 'Dark'] },
    melanger: { g: 'hold', t: 'Keep the conche warm', goal: 'Hold for heat. Keep the chocolate in the green band for a glossy snap.', col: '#c88a5a', lo: 0.5, hi: 0.66 },
    garlicpot: { g: 'events', t: 'Watch the bulbs', goal: 'Four weeks of slow heat. Make the right call.', ev: 'garlic', col: '#9a7aff' },
    curejars: { g: 'events', t: 'Tend the cure', goal: 'Slow curing in jars. Read the jars and respond.', ev: 'cure', col: '#6bf0b0' },
    siftscreens: { g: 'stop', t: 'Sift timing', goal: 'Stop shaking at the peak of clean resin. Too long and plant matter comes through.', col: '#6bf0b0', label: ['Light', 'Clean', 'Green'] },
    rosinpress: { g: 'pump', t: 'Press pressure', goal: 'Tap to build pressure. Reach the green zone and hold it there. Overshoot and the bag bursts.', col: '#ffd36b' },
    infuser: { g: 'hold', t: 'Infusion heat', goal: 'Hold for heat. Keep it low and steady in the green band.', col: '#6bf0b0', lo: 0.35, hi: 0.52 },
    preroll: { g: 'spot', t: 'Cone QC', goal: 'Tap the badly packed cones before they ship.', item: 'cone', bad: 'Loose', col: '#6bf0b0' },
    winekit: { g: 'events', t: 'Nurse the wine', goal: 'Weeks in the carboy. Make the right call when it needs you.', ev: 'wine', col: '#ff6b9a' },
    brewkit: { g: 'events', t: 'Brew day', goal: 'From boil to bottle. Choose the right move each time.', ev: 'brew', col: '#ffd36b' },
    spiritstill: { g: 'cuts', t: 'Make the cuts', goal: 'Tap to switch jars as each band arrives: set the first band aside, keep the heart, stop before the last.', bands: [['First', '#ff5a6b'], ['Heart', '#3cf0c8'], ['Last', '#ffbe5a']], col: '#3cf0c8' },
    extractor: { g: 'pump', t: 'Pull the vacuum', goal: 'Tap to pull the vacuum. Hold it in the green zone without overshooting.', col: '#7fd8ff', ev2: 'extract' },
    kombuchakit: { g: 'events', t: 'Tend the culture', goal: 'A living culture. Respond to what you see.', ev: 'kombucha', col: '#ffbe5a' }
  };
  const forEq = ids => { for (const id of ids || []) if (id && G[id]) return Object.assign({ id }, G[id]); return null; };

  /* ---------- shell ---------- */
  let st = null;
  function shell(cfg, title) {
    let el = $('#mini');
    if (!el) { el = document.createElement('div'); el.id = 'mini'; document.body.appendChild(el); }
    el.style.setProperty('--mk', cfg.col || '#3cf0c8');
    el.innerHTML = `<div class="mbox"><div class="mhd"><small>${esc(title || '')}</small><b>${esc(cfg.t)}</b><p>${esc(cfg.goal)}</p></div><div class="mplay"></div><div class="mft"><span class="mscore"></span><button class="mauto">Auto run · no bonus</button></div></div>`;
    el.hidden = false; requestAnimationFrame(() => el.classList.add('on'));
    el.querySelector('.mauto').onclick = () => finish(0.5, true);
    return el.querySelector('.mplay');
  }
  function finish(score, auto) {
    if (!st) return; const s = st; st = null; cancelAnimationFrame(s.raf); clearTimeout(s.to);
    const el = $('#mini'), sc = clamp(score, 0, 1);
    if (!auto) {
      const pct = Math.round(sc * 100), qd = Math.round((sc - 0.5) * 24);
      el.querySelector('.mplay').innerHTML = `<div class="mres"><b>${pct}%</b><small>${pct >= 85 ? 'Excellent' : pct >= 65 ? 'Good' : pct >= 40 ? 'Fair' : 'Rough'} run</small><p>Quality ${qd >= 0 ? '+' : ''}${qd}%</p><button class="mgo">Start the batch</button></div>`;
      el.querySelector('.mauto').hidden = true;
      el.querySelector('.mgo').onclick = () => close(s, sc);
    } else close(s, sc);
  }
  function close(s, sc) { const el = $('#mini'); el.classList.remove('on'); setTimeout(() => { el.hidden = true; el.innerHTML = ''; }, 250); if (s.cb) s.cb(sc); }
  const tick = s => { if (window.SFX) try { SFX.play(s || 'tick'); } catch (e) { } };

  /* ---------- mechanics ---------- */
  function gStop(box, cfg) {
    let round = 0, total = 0, pos = 0, dir = 1, sp = 0.55, band;
    const newBand = () => { const w = [0.22, 0.15, 0.09][round]; const c = rnd(0.2 + w / 2, 0.8 - w / 2); band = [c - w / 2, c + w / 2]; };
    newBand();
    box.innerHTML = `<div class="mbar"><i class="mband"></i><i class="mmark"></i></div><div class="mlbl">${(cfg.label || []).map(l => `<span>${esc(l)}</span>`).join('')}</div><p class="mround"></p><button class="mbig">Stop</button>`;
    const B = box.querySelector('.mband'), M = box.querySelector('.mmark'), R = box.querySelector('.mround');
    const draw = () => { B.style.left = band[0] * 100 + '%'; B.style.width = (band[1] - band[0]) * 100 + '%'; M.style.left = pos * 100 + '%'; R.textContent = `Batch ${round + 1} of 3`; };
    let t0 = performance.now();
    const loop = t => { const dt = Math.min(0.05, (t - t0) / 1000); t0 = t; pos += dir * sp * dt; if (pos > 1) { pos = 1; dir = -1; } if (pos < 0) { pos = 0; dir = 1; } draw(); st.raf = requestAnimationFrame(loop); };
    st.raf = requestAnimationFrame(loop);
    box.querySelector('.mbig').onclick = () => {
      const c = (band[0] + band[1]) / 2, w = (band[1] - band[0]) / 2, d = Math.abs(pos - c);
      const s = d <= w ? 1 - 0.3 * d / w : Math.max(0, 0.7 - (d - w) * 4); total += s; tick(s > 0.7 ? 'buy' : 'tick');
      round++; sp *= 1.3; if (round >= 3) return finish(total / 3); newBand();
    };
  }
  function gHold(box, cfg) {
    let v = 0.3, vel = 0, held = false, inZ = 0, tot = 0, T = 12;
    box.innerHTML = `<div class="mgauge"><i class="mzone" style="bottom:${cfg.lo * 100}%;height:${(cfg.hi - cfg.lo) * 100}%"></i><i class="mneedle"></i></div><div class="mtime"><i></i></div><button class="mbig">Hold</button>`;
    const N = box.querySelector('.mneedle'), TM = box.querySelector('.mtime i'), btn = box.querySelector('.mbig');
    const on = e => { e.preventDefault(); held = true; btn.classList.add('dn'); }, off = () => { held = false; btn.classList.remove('dn'); };
    btn.addEventListener('pointerdown', on); window.addEventListener('pointerup', off); btn.addEventListener('pointerleave', off);
    let t0 = performance.now(), gust = 0;
    const loop = t => {
      const dt = Math.min(0.05, (t - t0) / 1000); t0 = t; tot += dt;
      if (Math.random() < dt * 0.8) gust = rnd(-0.5, 0.5);
      vel += ((held ? 0.9 : -0.7) + gust) * dt; vel *= 0.94; v = clamp(v + vel * dt * 1.2, 0, 1); if (v === 0 || v === 1) vel = 0;
      if (v >= cfg.lo && v <= cfg.hi) inZ += dt;
      N.style.bottom = v * 100 + '%'; N.classList.toggle('ok', v >= cfg.lo && v <= cfg.hi); TM.style.width = Math.min(100, tot / T * 100) + '%';
      if (tot >= T) { window.removeEventListener('pointerup', off); return finish(clamp(inZ / T * 1.15, 0, 1)); }
      st.raf = requestAnimationFrame(loop);
    };
    st.raf = requestAnimationFrame(loop);
  }
  function gCuts(box, cfg) {
    // three bands scroll past the spout; tap at each boundary
    const L = [rnd(0.18, 0.3), rnd(0.32, 0.45)], bounds = [L[0], L[0] + L[1]], taps = [];
    let pos = 0, sp = 0.085;
    box.innerHTML = `<div class="mflow"><div class="mstrip">${cfg.bands.map((b, i) => `<i style="background:${b[1]};flex:${i === 0 ? L[0] : i === 1 ? L[1] : 1 - L[0] - L[1]}"><span>${esc(b[0])}</span></i>`).join('')}</div><i class="mspout"></i></div><p class="mround">Vessel: ${esc(cfg.bands[0][0])}</p><button class="mbig">Switch vessel</button>`;
    const S = box.querySelector('.mstrip'), R = box.querySelector('.mround');
    let t0 = performance.now();
    const loop = t => { const dt = Math.min(0.05, (t - t0) / 1000); t0 = t; pos += sp * dt; S.style.transform = `translateX(${-pos * 100}%)`; if (pos >= 1) return done(); st.raf = requestAnimationFrame(loop); };
    const done = () => { let s = 0; for (let i = 0; i < 2; i++) { const d = taps[i] == null ? 0.2 : Math.abs(taps[i] - bounds[i]); s += Math.max(0, 1 - d * 9); } finish(s / 2); };
    box.querySelector('.mbig').onclick = () => { if (taps.length >= 2) return; taps.push(pos); tick('buy'); R.textContent = `Vessel: ${cfg.bands[taps.length][0]}`; if (taps.length === 2) { sp *= 3; } };
    st.raf = requestAnimationFrame(loop);
  }
  function gSpot(box, cfg) {
    const n = 12, bad = new Set(); while (bad.size < 4) bad.add(Math.floor(Math.random() * n));
    let hits = 0, miss = 0, left = 9;
    box.innerHTML = `<div class="mgrid">${Array.from({ length: n }, (_, i) => `<button class="mcell ${cfg.item}" data-i="${i}"><i></i></button>`).join('')}</div><div class="mtime"><i></i></div><p class="mround">Find 4 · ${esc(cfg.bad)}</p>`;
    const TM = box.querySelector('.mtime i'), cells = box.querySelectorAll('.mcell');
    [...bad].forEach((i, k) => setTimeout(() => { if (st) cells[i].classList.add('flaw'); }, 400 + k * rnd(900, 1700))); // flaws develop one by one
    box.querySelector('.mgrid').onclick = e => { const b = e.target.closest('.mcell'); if (!b || b.disabled) return; b.disabled = true; if (bad.has(+b.dataset.i) && b.classList.contains('flaw')) { hits++; b.classList.add('hit'); tick('buy'); } else { miss++; b.classList.add('miss'); tick('tick'); } if (hits >= 4) end(); };
    const end = () => finish(clamp(hits / 4 - miss * 0.12 + (hits >= 4 ? left / 9 * 0.15 : 0), 0, 1));
    let t0 = performance.now();
    const loop = t => { const dt = (t - t0) / 1000; t0 = t; left -= dt; TM.style.width = Math.max(0, left / 9 * 100) + '%'; if (left <= 0) return end(); st.raf = requestAnimationFrame(loop); };
    st.raf = requestAnimationFrame(loop);
  }
  function gEvents(box, cfg) {
    const pool = (EV[cfg.ev] || EV.ferment).slice().sort(() => Math.random() - 0.5).slice(0, 3);
    let i = 0, sc = 0;
    const show = () => {
      const [q, opts] = pool[i]; const o = opts.slice().sort(() => Math.random() - 0.5);
      box.innerHTML = `<p class="mround">Moment ${i + 1} of ${pool.length}</p><div class="mev"><b>${esc(q)}</b>${o.map(([t, v]) => `<button class="mopt" data-v="${v}">${esc(t)}</button>`).join('')}</div>`;
      box.querySelectorAll('.mopt').forEach(b => b.onclick = () => { const v = +b.dataset.v; sc += v; tick(v >= 1 ? 'buy' : 'tick'); box.querySelectorAll('.mopt').forEach(x => { x.disabled = true; x.classList.add(+x.dataset.v >= 1 ? 'best' : 'meh'); }); setTimeout(() => { i++; if (i >= pool.length) finish(sc / pool.length); else show(); }, 650); });
    };
    show();
  }
  function gPump(box, cfg) {
    let v = 0, inZ = 0, tot = 0, burst = false; const lo = rnd(0.55, 0.65), hi = lo + 0.13, T = 10;
    box.innerHTML = `<div class="mgauge wide"><i class="mzone" style="bottom:${lo * 100}%;height:${(hi - lo) * 100}%"></i><i class="mneedle"></i><i class="mred"></i></div><div class="mtime"><i></i></div><button class="mbig">Pump</button>`;
    const N = box.querySelector('.mneedle'), TM = box.querySelector('.mtime i');
    box.querySelector('.mbig').onclick = () => { v = Math.min(1, v + 0.075); tick('tick'); };
    let t0 = performance.now();
    const loop = t => {
      const dt = Math.min(0.05, (t - t0) / 1000); t0 = t; tot += dt; v = Math.max(0, v - dt * (0.1 + v * 0.12));
      if (v >= 0.95 && !burst) { burst = true; v = 0.2; inZ = Math.max(0, inZ - 2); }
      if (v >= lo && v <= hi) inZ += dt;
      N.style.bottom = v * 100 + '%'; N.classList.toggle('ok', v >= lo && v <= hi); TM.style.width = Math.min(100, tot / T * 100) + '%';
      if (tot >= T) return finish(clamp(inZ / (T * 0.7), 0, 1) * (burst ? 0.75 : 1));
      st.raf = requestAnimationFrame(loop);
    };
    st.raf = requestAnimationFrame(loop);
  }
  function gBlend(box, cfg) {
    const tgt = [rnd(40, 70), rnd(10, 35)]; tgt.push(100 - tgt[0] - tgt[1]);
    const val = [34, 33, 33];
    const draw = () => { const sum = val.reduce((a, b) => a + b, 0) || 1; const pc = val.map(x => x / sum * 100); box.querySelector('.mmix').innerHTML = pc.map((p, i) => `<i style="width:${p}%;background:${['#3cf0c8', '#ff9bd2', '#ffbe5a'][i]}"></i>`).join(''); const err = pc.reduce((a, p, i) => a + Math.abs(p - tgt[i]), 0); box.querySelector('.mround').textContent = `Match ${Math.max(0, Math.round(100 - err * 1.6))}%`; return err; };
    box.innerHTML = `<p class="msub">Target</p><div class="mmix tgt">${tgt.map((p, i) => `<i style="width:${p}%;background:${['#3cf0c8', '#ff9bd2', '#ffbe5a'][i]}"></i>`).join('')}</div><p class="msub">Your blend</p><div class="mmix"></div>${cfg.parts.map((p, i) => `<label class="msl"><span>${esc(p)}</span><input type="range" min="0" max="100" value="${val[i]}" data-i="${i}"></label>`).join('')}<p class="mround"></p><button class="mbig">Blend it</button>`;
    box.querySelectorAll('input').forEach(r => r.oninput = () => { val[+r.dataset.i] = +r.value; draw(); });
    draw();
    box.querySelector('.mbig').onclick = () => finish(clamp(1 - draw() / 60, 0, 1));
  }
  const MECH = { stop: gStop, hold: gHold, cuts: gCuts, spot: gSpot, events: gEvents, pump: gPump, blend: gBlend };

  function play(cfg, title, cb) {
    if (!cfg || !MECH[cfg.g]) { cb(0.5); return; }
    if (window.__noMini) { cb(0.5); return; }
    st = { cb, raf: 0 };
    const box = shell(cfg, title);
    MECH[cfg.g](box, cfg);
  }
  const qualMul = s => 0.88 + 0.24 * clamp(s == null ? 0.5 : s, 0, 1);
  window.MINI = { play, forEq, qualMul, GAMES: G, EV };
})();

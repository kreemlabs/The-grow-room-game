/* Breeding screens for every crop on the crossing engine (cross.js): the panel on the Harvest tab, the cut view, the odds of a cross,
 * pollen, naming a line, and trial rows. ui.js hands over its helpers once through CROSSUI.make and calls act() for data-act="x...". */
window.CROSSUI = { make(U) {
  const { ic, esc, row, pill, money, sheetHead, openSheet, closeSheet, renderSheet, live, toast, snd, sel, G, MAIN, hard, save } = U, C = window.CROSS, F1 = x => x < 3 ? x.toFixed(1) : x < 10 ? x.toFixed(1) : String(Math.round(x));
  const S = p => SIM.species(p.sp), rgb = c => `rgb(${c.map(Math.round).join(',')})`, dot = (c, on) => `<i class="xdot${on ? ' in' : ''}" style="background:${rgb(c)}"></i>`;
  const btn = (act, label, why, cls, extra) => `<button class="btn ${cls || ''} wide" data-act="${act}" ${extra || ''} ${why ? 'disabled' : ''}>${label}</button>${why ? `<p class="sub">${esc(why)}</p>` : ''}`;
  let jCut = 0, way = 'across', nameN = 0, oddsOf = null, trial = null, one = null;

  function panel(p, S0) {
    if (p.health <= 0) return ''; const D = C.of(S0), P = p.ph.fx || C.attach(p, S0), cs = C.crossState(G(), p), out = [], W = G(), fr = D.fruits, dud = D.leaf && C.sterile(p);
    out.push(dud ? `<div class="big"><b>✿ Sterile hybrid</b><span>${hard() ? 'It flowers but sets no seed.' : 'Its two sets of chromosomes come from different species and can\'t pair up, so it flowers but sets no seed. Cuttings copy it. Doubled in a lab, it can breed, and pass on whatever it has been keeping to itself.'}</span></div>` : `<div class="big"><b>✿ ${p.fxBag ? 'Flowers bagged' : esc(D.selfTxt || 'Open-pollinated')}</b><span>${p.fxBag ? `The ${D.leaf ? 'flowers' : fr} under the bag give pure seed of this plant.` : `About ${Math.round(C.openRate(W, D) * 100)}% of pollen comes from other plants ${W.outdoor ? 'out here' : 'in here'}. Bagged flowers give pure seed.`} Seed line: ${C.stabWord(P.stab)} (${Math.round(P.stab * 100)}% of genes fixed).</span></div>`);
    if (cs) out.push(`<p class="sub">${esc(cs.txt)}</p>`);
    if (D.model) out.push(btn('xcut', `${ic('leaf')} Pick a ${esc(D.fruit)} to ${D.leaf ? 'look at and taste' : `cut${D.test ? ' and test' : ''}`}`, D.leaf ? C.canPick(p) ? null : 'Still too small.' : p.stage === 'fruit' ? null : `No ${fr} yet.`, 'ghost'));
    if (dud) out.push(btn('xdouble', `${ic('flask')} Double its chromosomes · $${D.double.cost}`, C.canDouble(W, p), 'pri'));
    out.push(btn('xsave', `${ic('sprout')} Save seeds`, C.canSave(W, p), dud ? 'ghost' : 'pri')); out.push(p.fxBag ? btn('xunbag', 'Take the bag off', null, 'ghost') : btn('xbag', `Bag some flowers · $${C.BAG_COST}`, C.canBag(W, p), 'ghost')); out.push(btn('xcoll', `${ic('drop')} Collect pollen`, C.canCollect(W, p), 'ghost'));
    if (p.ph.gx.tested) { const c = C.carriers(D, p.ph.gx); out.push(`<p class="sub">Gene test: ${c.length ? 'carries hidden ' + esc(c.join(', ')) : 'no hidden traits'}.</p>`); } else out.push(btn('xtest', `${ic('search')} Gene test · $${C.TEST_COST}`, C.canTest(W, p), 'ghost'));
    if (p.ph.cross) out.push(p.ph.cross.named ? `<p class="sub">Your own line: <b>${esc(p.ph.cross.line)}</b>.</p>` : btn('xname', `${ic('star')} Name this line`, C.canName(p), 'ghost'));
    const why = C.canCross(W, p), pol = C.pollenFor(MAIN(), D, p);
    if (!why) out.push(`<h4 class="lh">Cross by hand with</h4>${pol.length ? `<div class="list tight">${pol.map(e => { const k = C.compat(D, C.gof(D, p, S0), e.src.grp), Q = C.pheno(D, e.src.gx); return `<div class="lrow">${dot(Q.ripe)}<span class="ltx"><b>${esc(e.src.strain)}</b><small>${esc(D.short(Q))} · ${e.g} dose${e.g === 1 ? '' : 's'}${k < 0.6 ? ` · ${k === 0 ? D.leaf ? 'will not cross' : 'will not cross this way round' : k < 0.1 ? 'almost never takes' : 'other species, may not take'}` : ''}</small></span><button class="btn sm ghost" data-act="xodds" data-pid="${e.id}">Odds</button><button class="btn sm pri" data-act="xcross" data-pid="${e.id}" ${e.g >= 1 && k > 0 ? '' : 'disabled'}>Cross</button></div>`; }).join('')}</div>` : `<p class="sub">No ${esc(D.noun)} pollen yet. Collect it from another flowering plant, or buy some.</p>`}`); else if (!cs) out.push(`<p class="sub">${esc(why)}</p>`);
    if (D.swap) out.push(`<button class="btn ghost wide" data-act="xswap" data-crop="${D.id}">${ic('box')} Buy ${esc(D.noun)} pollen</button>`);
    return `<h3>Seeds and breeding</h3><div class="card">${out.join('')}</div>`;
  }

  /* ---------- cut one open ---------- */
  function cutSheet() {
    const p = sel(), S0 = p && S(p), D = C.of(S0); if (!D || !p.ph || !p.ph.fx) return sheetHead('leaf', 'Cut one open', 'Nothing to cut.');
    const rp = D.leaf ? 1 : Math.min(1, p.ripe || 0), ripe = rp >= 0.9, bk = C.book(p), L = Array.from({ length: C.NPICK }, (_, j) => C.pick(p, j)); jCut = (jCut + L.length) % L.length; if (!bk.cut.includes(jCut)) bk.cut.push(jCut);
    const o = L[jCut], P = o.P, tested = bk.t.includes(jCut), T = D.test, gr = T && T.grade ? T.grade(P).g : '', tone = g => g === 'S' || g === 'A' ? 'good' : g === 'D' ? 'bad' : 'warn', base = p.ph.fx, df = T ? P[T.key] - base[T.key] : 0, name = D.fruit === 'fruit' ? 'Fruit' : D.fruit[0].toUpperCase() + D.fruit.slice(1);
    return `${sheetHead('leaf', D.leaf ? 'Six sprigs · ' + esc(D.short(p.ph.fx)) : 'Cut open · ' + (D.leaf ? '' : esc(PHENO.nameOf(p, S0))), esc(S0.name) + (ripe ? '' : ' · not fully ripe yet'))}
      <div class="podpick" role="group" aria-label="Pick one">${L.map((x, j) => `<button class="btn ghost sm${j === jCut ? ' on' : ''}" data-act="xcut2" data-j="${j}" aria-pressed="${j === jCut}"><b>${name} ${j + 1}</b><small>${x.P.L ? F1(x.P.L) + ' cm' : ''}${bk.t.includes(j) && T.grade ? ' · ' + T.grade(x.P).g : bk.cut.includes(j) && !D.leaf ? ' · cut' : ''}</small></button>`).join('')}</div>
      ${D.leaf ? '' : `<div class="seg xway"><button data-act="xway" data-way="across" class="${way === 'across' ? 'on' : ''}">Cut across</button><button data-act="xway" data-way="along" class="${way === 'along' ? 'on' : ''}">Stem to tip</button></div>`}
      <div class="card podbox" data-xcut="${p.id}|${jCut}|${bk.f}|${Math.round(rp * 20)}|${D.leaf ? 'whole' : way}"></div><p class="sub podhint">Drag to turn them. ${name} ${(jCut + 1) % L.length + 1} is ${D.leaf ? 'on the right' : 'beside it, uncut'}.</p>
      <div class="list tight podinfo">${T ? row({ icon: 'drop', title: tested ? `${T.title}: grade ${gr}` : D.leaf ? T.title : `${T.title}: not tested`, sub: tested ? `${T.txt(P)}${Math.abs(df) > 0.25 ? `. ${df > 0 ? 'Above' : 'Below'} this plant's usual ${base[T.key].toFixed(1)}` : ''}` : ripe ? T.untold : D.leaf ? 'Too young to taste yet.' : 'Too green to test yet.', right: tested ? pill(gr, tone(gr)) : `<button class="btn sm pri" data-act="xtaste" ${ripe ? '' : 'disabled'}>${T.verb} · $${T.cost}</button>` }) : ''}
        ${(D.inside ? D.inside(P) : []).map(([i, t, s]) => row({ icon: i, title: esc(t), sub: esc(s) })).join('')}</div>
      <button class="btn ${bk.seed === jCut ? 'pri' : 'ghost'} wide" data-act="xpick" aria-pressed="${bk.seed === jCut}" ${p.fxX ? 'disabled' : ''}>${bk.seed === jCut ? `Seeds will come from this ${D.leaf ? 'stem' : esc(D.fruit)}` : `Choose this ${D.leaf ? 'stem' : esc(D.fruit)} for seeds`}</button>
      <p class="sub">${p.fxX ? `This plant carries a hand cross, so its seeds come from the tagged ${esc(D.spike || D.fruit)}.` : `Some seedlings take after the ${D.leaf ? 'stem' : esc(D.fruit)} you choose: its ${D.leaf ? 'leaf size, shape and oil' : 'size, shape and sugar'}.`}</p>`;
  }
  function photos(root) { // paint the small fruit pictures a few at a time, so the panel opens at once
    const L = [...root.querySelectorAll('canvas[data-xph]')].filter(c => !c._d); if (!L.length || !window.FRUITCUT) return; const step = () => { const t0 = performance.now(); while (L.length && performance.now() - t0 < 14) { const c = L.shift(); if (!c.isConnected) return; c._d = 1; try { const q = shot(c.dataset.xph); if (q) { c.width = q.width; c.height = q.height; c.getContext('2d').drawImage(q, 0, 0); } } catch (e) { console.warn('fruit picture', e); } } if (L.length) requestAnimationFrame(step); }; requestAnimationFrame(step);
  }
  function shot(k) { // 't|row|plant' a plant in a trial row, 'e|entry|mom' a parent of a seed lot, 'p|vial|mom' of a pollen vial
    const [a, b, c] = k.split('|'); let D, P, v = 3; if (a === 't') { const t = C.trials(MAIN()).find(x => x.id === +b); if (!t) return null; D = C.crop(t.crop); P = C.trialPlant(t, +c).ph.fx; v = Math.floor(t.list[+c].s * 400); } else if (a === 'm') { const p = sel(); D = p && C.of(S(p)); if (!D || !p.ph.fx) return null; P = p.ph.fx; v = 5; } else { const e = (a === 'e' ? BREED.bank(MAIN()) : BREED.pollen(MAIN())).find(x => x.id === +b), q = e && (a === 'p' ? e.src : e[c]); if (!q) return null; D = C.crop(e.gx); P = C.pheno(D, q.gx); v = q.id % 97; }
    return D && D.model ? FRUITCUT.photo(k + '|' + (P.L || 0), D.model, P, v, 1, 168) : null;
  }
  function mounted() { // after every panel redraw
    const root = document.querySelector('#sheetbody'); if (!root) return; photos(root); const el = root.querySelector('[data-xcut]'); if (!el) { if (window.FRUITCUT) FRUITCUT.close(); return; } if (!window.FRUITCUT) { el.innerHTML = '<p class="sub">The 3D view can\'t run here.</p>'; return; }
    const p = sel(), D = p && C.of(S(p)); if (!D || !D.model) return; const [, j, , , w] = el.dataset.xcut.split('|'), go = () => { if (!el.isConnected) return; try { FRUITCUT.mount(el, { key: el.dataset.xcut, model: D.model, fruit: C.pick(p, +j), mate: C.pick(p, (+j + 1) % C.NPICK), rp: D.leaf ? 1 : Math.min(1, p.ripe || 0), way: w }); } catch (e) { console.warn('cut view', e); } }; if (FRUITCUT.key() === el.dataset.xcut) go(); else requestAnimationFrame(() => setTimeout(go, 0));
  }

  /* ---------- odds of a cross ---------- */
  const pic = k => `<canvas class="xph" data-xph="${k}" width="168" height="168"></canvas>`;
  function oddsHtml(D, a, b) { // a, b: genes
    const o = C.odds(D, a, b), f1 = o.cols.length === 1 && o.cols[0].pc > 96;
    return `<h4 class="lh">${D.leaf ? 'Leaf colour' : 'Ripe colour'} <small>from 60 imaginary seedlings</small></h4><div class="xbar">${o.cols.map(c => `<i style="flex:${c.pc};background:${rgb(c.c)}" title="${esc(c.k)}"></i>`).join('')}</div><div class="xkeys">${o.cols.slice(0, 8).map(c => `<span>${dot(c.c)}${esc(c.k)} <b>${c.pc}%</b></span>`).join('')}</div>
      <div class="gnotes">${o.nose.length ? `<div class="gnote"><em>Smell</em><b>${o.nose.slice(0, 5).map(s => `${esc(s.k)} ${s.pc}%`).join(', ')}</b></div>` : ''}<div class="gnote"><em>${D.leaf ? 'Leaf' : 'Shape'}</em><b>${o.shapes.slice(0, 4).map(s => `${esc(s.k)} ${s.pc}%`).join(', ')}</b></div>${o.size ? `<div class="gnote"><em>${D.sizeWord || 'Size'}</em><b>${F1(o.size[0])} to ${F1(o.size[1])} cm</b></div>` : ''}${o.both.length ? `<div class="gnote"><em>Both hide</em><b>${esc(o.both.join(', '))}</b><small>about 1 seedling in 4 shows each one</small></div>` : ''}${o.rare.length ? `<div class="gnote"><em>Rare finds</em><b>${o.rare.reduce((s, r) => s + r.pc, 0)}% of seedlings</b><small>could be something with a name of its own</small></div>` : ''}</div>
      ${f1 && !hard() ? '<p class="sub">A first cross hides the recessive half. Grow its own seed on and the colours' + (D.leaf ? ' and smells' : '') + ' split apart.</p>' : ''}`;
  }
  const parents = (k, A, B, D) => `<div class="glin">${[[A, 'mom'], [B, 'dad']].map(([x, w], i) => `<div class="gpar">${pic(k[i])}<b>${esc(x.strain)}</b><small>${esc(x.gx ? D.short(C.pheno(D, x.gx)) : x.name)}</small></div>`).join('<span class="gxx">×</span>')}</div>`;
  function oddsSheet() {
    const p = sel(), e = oddsOf && BREED.pollen(MAIN()).find(x => x.id === oddsOf), D = p && C.of(S(p)); if (!p || !e || !D) return sheetHead('sprout', 'Odds', 'No pollen.'); const A = C.snap(p, S(p));
    return `${sheetHead('sprout', 'If you cross these', esc(`${A.strain} × ${e.src.strain}`))}<div class="glin"><div class="gpar">${pic('m|' + p.id)}<b>${esc(A.strain)}</b><small>${esc(D.short(p.ph.fx))}</small></div><span class="gxx">×</span><div class="gpar">${pic('p|' + e.id)}<b>${esc(e.src.strain)}</b><small>${esc(D.short(C.pheno(D, e.src.gx)))}</small></div></div>${oddsHtml(D, p.ph.gx, e.src.gx)}<button class="btn pri wide" data-act="xcross" data-pid="${e.id}" ${C.canCross(G(), p) || e.g < 1 ? 'disabled' : ''}>Make this cross</button>`;
  }
  function seedInfo(e) { const D = C.crop(e.gx); if (!D) return ''; const cut = e.kind === 'cut'; return `${cut ? `<div class="glin"><div class="gpar">${pic(`e|${e.id}|mom`)}<b>${esc(e.mom.name)}</b><small>${esc(D.short(C.pheno(D, e.mom.gx)))}</small></div></div><p class="sub">Rooted cuttings. Each one is the same plant again.</p>` : parents([`e|${e.id}|mom`, `e|${e.id}|dad`], e.mom, e.dad, D) + oddsHtml(D, e.mom.gx, e.dad.gx)}${cut ? '' : trialStart(e)}`; }
  function trialStart(e) { const D = C.crop(e.gx); return `<h4 class="lh">Trial row</h4><p class="sub">Sow a batch on a friend's allotment and see every plant${D.leaf ? ' side by side' : `'s ${esc(D.fruits)}`} in about ${C.trialDays(D)} days. Keep cuttings or seed from the best.</p><div class="row">${C.SIZES.map(n => { const w = C.canTrial(MAIN(), e, n); return `<button class="btn ghost" data-act="xsow" data-eid="${e.id}" data-n="${n}" ${w ? 'disabled' : ''}>${n} plants<br><small>$${C.rowCost(n)}</small></button>`; }).join('')}</div>${C.canTrial(MAIN(), e, C.SIZES[0]) ? `<p class="sub">${esc(C.canTrial(MAIN(), e, C.SIZES[0]))}</p>` : ''}`; }

  /* ---------- trial rows ---------- */
  function trialCard() {
    const M = MAIN(), L = C.trials(M), seed = BREED.bank(M).filter(e => e.gx && e.kind !== 'cut' && e.n >= C.SIZES[0]); if (!L.length && !seed.length) return '';
    return `<h3>Trial rows <small>see a whole family at once</small></h3><div class="list">${L.map(t => { const f = C.trialAt(M, t), D = C.crop(t.crop); return row({ icon: 'sprout', title: esc(t.name), sub: f >= 1 ? `${t.list.length} plants ${D.leaf ? 'grown' : 'in fruit'}` : `${t.list.length} plants, about ${Math.ceil((1 - f) * C.trialDays(D))} days to go`, right: f >= 1 ? pill('Ready', 'good') : pill(Math.round(f * 100) + '%'), data: { act: 'xrow', tid: t.id } }); }).join('')}${seed.slice(0, 4).map(e => row({ icon: 'box', title: `Sow ${esc(e.name)}`, sub: `${e.n} seeds, ${C.vaultSub(e)}`, data: { seedv: e.id, seedctx: '' } })).join('')}</div>`;
  }
  function rowSheet() {
    const M = MAIN(), t = C.trials(M).find(x => x.id === trial); if (!t) return sheetHead('sprout', 'Trial row', 'Cleared.'); const D = C.crop(t.crop), f = C.trialAt(M, t);
    if (f < 1) return `${sheetHead('sprout', 'Trial row', esc(t.name))}<div class="big"><b>Day ${Math.floor(f * C.trialDays(D)) + 1} of ${C.trialDays(D)}</b><span>${t.list.length} plants are ${f < 0.25 ? 'coming up' : f < 0.55 ? 'growing' : D.leaf ? 'filling out' : f < 0.75 ? 'in flower' : 'setting ' + esc(D.fruits)}.</span></div>`;
    const N = t.list.length, C0 = t.list.map((x, i) => C.trialPlant(t, i)); let det = '';
    if (one != null && C0[one]) { const q = C0[one], P = q.ph.fx, x = t.list[one], R = q.ph.rare && PHENO.RARE.find(r => r.k === q.ph.rare), T = D.test, left = C.KEEP - t.list.filter(y => y.cut).length;
      det = `<div class="card xone"><div class="xonetop">${pic(`t|${t.id}|${one}`)}<div><b>${R ? '★ ' + esc(R.name) : 'Plant ' + (one + 1)}</b><p>${esc(D.short(P)[0].toUpperCase() + D.short(P).slice(1))}</p><small>${P.L ? F1(P.L) + ' cm · ' : ''}${esc(D.shape(P))} · ${Math.round(P.stab * 100)}% fixed</small></div></div>${R ? `<p class="sub">${esc(R.txt)}</p>` : ''}
        ${T ? x.t ? `<p>${esc(T.txt(P))}${T.grade ? ` · grade ${T.grade(P).g}` : ''}</p>` : `<button class="btn ghost wide" data-act="xrtaste">${ic('drop')} ${T.verb} · $${T.cost}</button>` : ''}
        <div class="row"><button class="btn pri" data-act="xkeep" data-how="cut" ${x.cut || left < 1 ? 'disabled' : ''}>${x.cut ? 'Cuttings taken' : `Take cuttings (${left} left)`}</button><button class="btn ghost" data-act="xkeep" data-how="seed" ${x.seed ? 'disabled' : ''}>${x.seed ? 'Seed saved' : 'Save its seed'}</button></div></div>`; }
    return `${sheetHead('sprout', 'Trial row', `${esc(t.name)} · ${N} plants`)}${det || '<p class="sub">Tap a plant to look closer.</p>'}<div class="xgrid">${C0.map((q, i) => `<button data-act="xone" data-i="${i}" class="${i === one ? 'on' : ''}${q.ph.rare ? ' rare' : ''}" aria-label="Plant ${i + 1}: ${esc(D.short(q.ph.fx))}">${pic(`t|${t.id}|${i}`)}<small>${q.ph.fx.L ? F1(q.ph.fx.L) + ' cm' : i + 1}${t.list[i].cut || t.list[i].seed ? ' ✓' : ''}</small></button>`).join('')}</div><button class="btn ghost wide" data-act="xend">Clear this row</button>`;
  }

  function nameSheet() { const p = sel(), D = p && C.of(S(p)); if (!D) return sheetHead('star', 'Name a line', ''); return `${sheetHead('star', 'Name your line', 'A stable line you bred. Seeds saved from it carry this name.')}<input id="xname" class="search" maxlength="28" value="${esc(C.suggestName(p, nameN))}" autocomplete="off"><div class="row"><button class="btn ghost" data-act="xnamesug">Suggest another</button><button class="btn pri" data-act="xnamesave">Save name</button></div><p class="sub">${esc(p.ph.name)} · ${Math.round(p.ph.fx.stab * 100)}% of genes fixed</p>`; }
  let swapCrop = 'tomato';
  function swapSheet() {
    const D = C.crop(swapCrop), L = C.swap(D), mine = C.pollenFor(MAIN(), D); return `${sheetHead('drop', `${D.noun[0].toUpperCase() + D.noun.slice(1)} pollen`, 'Seed-swap vials of 3 doses. Brush onto a flowering plant by hand.')}<div class="list">${L.map(s => { const S1 = SIM.species(s.sp), b = C.brings(S1), R = D.preset(S1); return row({ icon: 'drop', title: esc(s.name), sub: esc(b.slice(0, 2).map(x => x.txt.split(':')[0]).join(', ')), right: money(s.cost), rtone: 'price', data: { act: 'xbuy', sp: s.sp } }); }).join('')}</div>${mine.length ? `<h4 class="lh">In your fridge</h4><div class="list tight">${mine.map(e => row({ icon: 'drop', title: esc(e.src.strain), sub: `${e.g} dose${e.g === 1 ? '' : 's'}` })).join('')}</div>` : ''}${D.traits && !hard() ? `<details class="ssec"><summary>How ${esc(D.noun)} traits pass on</summary>${D.traits.map(([a, b]) => `<p class="sub"><b>${esc(a)}:</b> ${esc(b)}</p>`).join('')}</details>` : ''}`;
  }

  /* ---------- taps ---------- */
  function act(a, d) {
    const p = sel(), W = G(), M = MAIN(), say = (r, ok, s) => { if (typeof r === 'string') { toast(r, 'bad'); return false; } snd(s || 'snip'); if (ok) toast(ok, 'good'); return true; }, D = p && C.of(S(p));
    switch (a) {
      case 'xcut': jCut = 0; openSheet(cutSheet); break; case 'xcut2': jCut = +d.j || 0; snd('snip'); renderSheet(true); break; case 'xway': way = d.way; snd('snip'); renderSheet(true); break;
      case 'xtaste': if (p) { say(C.testFruit(W, p, jCut), '', 'tap'); renderSheet(true); live(); } break; case 'xpick': if (p) { const b = C.book(p); b.seed = b.seed === jCut ? null : jCut; snd('tap'); renderSheet(true); } break;
      case 'xsave': if (p) { const r = C.saveSeeds(W, p, W); say(r, `Saved ${r.n} seeds to your seed vault.`); live(); } break;
      case 'xbag': if (p) { say(C.bag(W, p), 'Bagged. Those flowers will give pure seed.'); live(); } break; case 'xunbag': if (p) { C.unbag(W, p); live(); } break;
      case 'xcoll': if (p) { const r = C.collect(W, p); say(r, `Collected pollen: ${r.g} doses in the fridge.`); live(); } break;
      case 'xtest': if (p) { const r = C.test(W, p); say(r, r.length ? `Carries hidden ${Array.isArray(r) ? r.join(', ') : ''}.` : 'No hidden traits.', 'buy'); live(); } break;
      case 'xdouble': if (p) { say(C.double(W, p), 'Doubled. It can set seed now.', 'buy'); live(); } break;
      case 'xodds': oddsOf = +d.pid; openSheet(oddsSheet); break; case 'xcross': if (p) { if (say(C.cross(W, p, +d.pid), `Crossed and tagged. ${D.leaf ? 'Seed takes about a month to fill' : `Watch for the ${D.fruit} to swell`}.`)) closeSheet(); live(); } break;
      case 'xswap': swapCrop = d.crop || swapCrop; openSheet(swapSheet); break; case 'xbuy': { const r = C.buyPollen(W, d.sp); say(r, `Bought ${r.label}.`, 'buy'); renderSheet(true); live(); } break;
      case 'xname': openSheet(nameSheet); break; case 'xnamesug': nameN++; renderSheet(true); break; case 'xnamesave': { const i = document.querySelector('#xname'); if (p && i && say(C.nameLine(W, p, i.value), '', 'harvest')) { toast(`Named: ${p.ph.cross.line}`, 'good'); closeSheet(); live(); } } break;
      case 'xsow': { const r = C.startTrial(M, +d.eid, +d.n); if (say(r, `${d.n} seedlings went in. They ${r.crop && C.crop(r.crop).leaf ? 'are ready to judge' : 'fruit'} in about ${r.crop ? C.trialDays(C.crop(r.crop)) : 45} days.`, 'buy')) { closeSheet(); } live(); } break;
      case 'xrow': trial = +d.tid; one = null; openSheet(rowSheet); break; case 'xone': one = one === +d.i ? null : +d.i; snd('tap'); renderSheet(true); { const b = document.querySelector('#sheetbody'); if (b && one != null) b.scrollTop = 0; } break;
      case 'xrtaste': say(C.trialTaste(M, trial, one), '', 'tap'); renderSheet(true); break; case 'xkeep': { const r = C.trialKeep(M, trial, one, d.how); say(r, d.how === 'cut' ? '3 rooted cuttings are in your seed vault.' : `Saved ${r.n} seeds to your seed vault.`); renderSheet(true); } break;
      case 'xend': C.trialEnd(M, trial); closeSheet(); live(); break; default: return false;
    }
    if (save) save(); return true;
  }
  return { panel, act, mounted, seedInfo, trialCard };
} };

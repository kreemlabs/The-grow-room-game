/* Blend bench: teas, tinctures and balms made from the plants you grew, and the people who need them.
 * One plant leads and the others support it. Every plant carries one note (calming, warming, THC-rich...), and the
 * pair lead + helper decides what the blend does. Swapping the lead changes the result. Resting a blend for four nights
 * clears its side effects, but the strange effects fade as well.
 * Strength: drops, an extract among the plants and each time you reduce the blend all concentrate it. One step is
 * stronger medicine. From two steps a remedy tips over into something dizzy and strange, and from three only that is left.
 * Two kinds of effect: remedies follow real traditional or medical uses (each has an honest note on the evidence);
 * strange ones are invented, and so are the pairs that make them. Controlled plants are never accepted here.
 * State lives in M.bl. Requests are normal entries in M.orders with type 'blend'.
 * Loads after process.js and orders.js, before ui.js. */
(function () {
  const H = 24, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const NOTES = {
    thc: ['THC-rich', '#6ff08a'], cbd: ['CBD-rich', '#9fe0c0'], calm: ['Calming', '#b9a5ff'], sleepy: ['Sleepy', '#7f8cff'], bright: ['Lively', '#ffd84a'],
    warm: ['Warming', '#ff8a4a'], cool: ['Cooling', '#5fd8ff'], mend: ['Soothing', '#ffb3c7'], sweet: ['Sweet', '#ff7ac0'], deep: ['Earthy', '#d0a070'], green: ['Fresh', '#b6f06b'],
  };
  // first match wins; plants that match nothing have no note and stay off the bench
  const NOTE_OF = [
    [/hops|valerian/, 'sleepy'],
    [/^hemp|charlotte|acdc|harlequin|cannatonic|ringo|pennywise|sour_tsunami|remedy|harle_tsu|valentine|cbd/, 'cbd'],
    [/^cannabis/, 'thc'],
    [/lemon_balm|chamomile|lavender|passionflower|st_john|holy_basil|bloom_rose/, 'calm'],
    [/peppermint|spearmint|lemongrass|cucumber|feverfew/, 'cool'],
    [/calendula|aloe|yarrow|gotu_kola|echinacea|leafy_herb_(sage|thyme|oregano)|cornflower/, 'mend'],
    [/camellia|coffee|yerba|ginseng|meyer_lemon|calamansi|kumquat|key_lime|yuzu|rosemary/, 'bright'],
    [/^pepper|root_ginger|turmeric|garlic|onion|cinnamon|mustard/, 'warm'],
    [/ashwagandha|damiana|saffron|beet|potato|carrot|radish|turnip/, 'deep'],
    [/strawberry|melon|mango|papaya|banana|pineapple|dragon|passionfruit|blueberry|fig_|rambutan|mangosteen|durian|miracle|vanilla|cacao|stevia/, 'sweet'],
    [/basil|parsley|chives|cilantro|dill|moringa|lettuce|kale|chard|arugula|mizuna|collard|watercress|microgreens|spinach|bok_choy|cabbage/, 'green'],
  ];
  const cache = new Map();
  function noteOf(id) {
    if (cache.has(id)) return cache.get(id);
    const S = SIM.species(id); let n = null;
    if (S && S.id === id && !PROC.tagsOf(S).has('nopro') && !/tobacco/.test(id)) { const m = NOTE_OF.find(x => x[0].test(id)); n = m ? m[1] : null; }
    cache.set(id, n); return n;
  }

  // k: h = real remedy, s = strange. on: which forms carry it (t tea, d drops, b balm)
  const FX = {
    sleep: { n: 'Sound sleep', k: 'h', on: 'td', txt: 'Out before the kettle cools.', real: 'Valerian, chamomile and hops are traditional sleep herbs. Studies are mixed, and most find a small effect.' },
    nerves: { n: 'Settled nerves', k: 'h', on: 'td', txt: 'The shoulders come down from the ears.', real: 'Lavender, lemon balm and ashwagandha lowered anxiety scores in small trials.' },
    focus: { n: 'Quiet focus', k: 'h', on: 'td', txt: 'One thing at a time, and it gets done.', real: 'Tea holds caffeine and L-theanine together. Trials show steadier attention than caffeine alone.' },
    stomach: { n: 'Settled stomach', k: 'h', on: 'td', txt: 'No more churning.', real: 'Peppermint oil has good evidence for cramps in IBS, and ginger has good evidence against nausea.' },
    head: { n: 'Easier head', k: 'h', on: 'tb', txt: 'The tight band round the head lets go.', real: 'Peppermint oil on the temples eased tension headaches in trials. Feverfew has modest evidence for preventing migraine.' },
    muscles: { n: 'Looser muscles', k: 'h', on: 'b', txt: 'Heat goes in, the knot comes out.', real: 'Capsaicin creams from chillies are used for joint and nerve pain.' },
    skin: { n: 'Soothed skin', k: 'h', on: 'b', txt: 'Red and itchy turns quiet.', real: 'Calendula and aloe are traditional for sore skin and minor burns, with small studies behind them.' },
    throat: { n: 'Easier throat', k: 'h', on: 'td', txt: 'Swallowing stops being a project.', real: 'Sage and thyme are traditional for sore throats and coughs, with a few small trials.' },
    nausea: { n: 'Nausea eased', k: 'h', on: 'td', txt: 'The room stops rolling.', real: 'Cannabis-based medicines are prescribed for nausea from chemotherapy when other medicines fail.' },
    appetite: { n: 'Appetite back', k: 'h', on: 'td', txt: 'Hungry, for the first time in weeks.', real: 'Dronabinol, a man-made THC, is approved for appetite loss in people with AIDS.' },
    pain: { n: 'Pain turned down', k: 'h', on: 'tdb', txt: 'Still there, but in the next room.', real: 'Reviews find cannabis gives some people a modest easing of long-term pain.' },
    spasm: { n: 'Fewer spasms', k: 'h', on: 'td', txt: 'The leg stays where you put it.', real: 'A THC and CBD mouth spray is prescribed in many countries for stiff muscles in multiple sclerosis.' },
    giggles: { n: 'Giggles', k: 's', on: 'td', txt: 'Everything is funny. The spoon is the funniest.' },
    float: { n: 'Floating', k: 's', on: 'td', txt: 'The hair lifts first. Then the rest of you.' },
    trails: { n: 'Colour trails', k: 's', on: 'td', txt: 'Every move leaves a ribbon behind it.' },
    slow: { n: 'Slow time', k: 's', on: 'td', txt: 'A minute takes an afternoon.' },
    melt: { n: 'Melting walls', k: 's', on: 'd', txt: 'The room goes soft at the edges.' },
    echo: { n: 'Echo voice', k: 's', on: 'td', txt: 'You hear yourself a moment later.' },
    whisper: { n: 'Plants talking', k: 's', on: 'td', txt: 'The basil has opinions.' },
    glow: { n: 'Glowing cheeks', k: 's', on: 'tdb', txt: 'You could read by them.' },
    dream: { n: 'Waking dream', k: 's', on: 'td', txt: 'Awake, with the dream still running.' },
  };
  const SIDE = {
    foggy: ['Foggy morning', 'Wakes up behind a cloud.'], jitters: ['Jitters', 'Hands like a phone on silent.'], flushed: ['Hot flush', 'Red from the collar up.'],
    hiccups: ['Hiccups', 'Every nine seconds, all evening.'], dizzy: ['Light-headed', 'Stood up too fast, for two hours.'],
    medclash: ['Clashes with medicine', 'St John\'s wort weakens many medicines, including blood thinners, the pill and antidepressants.'],
  };
  const FORMS = {
    t: { n: 'Tea', eq: ['teakit'], helpers: 2, ic: 'pot', sub: 'Two helpers' },
    d: { n: 'Drops', eq: ['tincture'], helpers: 3, ic: 'drop', sub: 'Three helpers, stronger' },
    b: { n: 'Balm', eq: ['stove', 'infuser'], helpers: 2, ic: 'box', sub: 'For skin, muscles and aches' },
  };

  /* ---------- lead > helper ---------- */
  const LINK = {};
  const both = (a, b, fx) => { LINK[a + '>' + b] = fx; LINK[b + '>' + a] = fx; }, one = (a, b, fx) => { LINK[a + '>' + b] = fx; };
  // remedies: these follow real uses
  both('calm', 'sleepy', 'sleep'); both('sleepy', 'warm', 'sleep'); both('thc', 'sleepy', 'sleep'); both('cbd', 'sleepy', 'sleep');
  both('calm', 'deep', 'nerves'); both('calm', 'green', 'nerves'); both('cbd', 'calm', 'nerves'); both('cbd', 'green', 'nerves');
  both('calm', 'bright', 'focus'); both('bright', 'green', 'focus'); both('cbd', 'bright', 'focus');
  both('warm', 'cool', 'stomach'); both('calm', 'cool', 'stomach'); both('cool', 'green', 'stomach');
  both('cool', 'bright', 'head'); one('cool', 'mend', 'head'); both('cbd', 'cool', 'head');
  both('warm', 'deep', 'muscles'); one('warm', 'mend', 'muscles'); one('warm', 'green', 'muscles');
  both('mend', 'calm', 'skin'); one('mend', 'cool', 'skin'); both('mend', 'green', 'skin'); one('mend', 'cbd', 'skin');
  one('mend', 'warm', 'throat'); both('mend', 'sweet', 'throat');
  one('thc', 'cool', 'nausea'); one('thc', 'warm', 'nausea'); one('warm', 'thc', 'nausea'); one('thc', 'sweet', 'appetite'); one('thc', 'green', 'appetite');
  both('thc', 'cbd', 'pain'); one('thc', 'mend', 'pain'); one('cbd', 'mend', 'pain'); both('cbd', 'warm', 'pain'); both('cbd', 'deep', 'spasm');
  // strange: invented
  one('sweet', 'bright', 'giggles'); one('sweet', 'calm', 'giggles'); one('green', 'sweet', 'giggles'); one('sweet', 'thc', 'giggles'); one('sweet', 'cbd', 'giggles');
  one('calm', 'sweet', 'float'); one('cool', 'sweet', 'float'); one('cool', 'thc', 'float');
  one('bright', 'sweet', 'trails'); one('cool', 'deep', 'trails'); one('thc', 'bright', 'trails');
  one('deep', 'sweet', 'slow'); one('sleepy', 'cool', 'slow'); one('thc', 'deep', 'slow'); one('green', 'thc', 'slow');
  one('deep', 'bright', 'melt'); one('warm', 'bright', 'melt'); one('deep', 'thc', 'melt');
  one('sweet', 'cool', 'echo'); one('deep', 'cool', 'echo'); one('cool', 'sleepy', 'echo'); one('bright', 'thc', 'echo');
  one('sweet', 'green', 'whisper'); one('sweet', 'deep', 'whisper'); both('deep', 'green', 'whisper');
  both('sweet', 'warm', 'glow'); one('bright', 'warm', 'glow'); one('bright', 'deep', 'glow');
  both('sleepy', 'sweet', 'dream'); both('sleepy', 'deep', 'dream'); both('thc', 'calm', 'dream');
  const STRANGE = Object.keys(FX).filter(k => FX[k].k === 's');

  // what tempers a side effect: add a helper with this note
  const FIX = { foggy: 'green', jitters: 'deep', flushed: 'cool', hiccups: 'mend', dizzy: 'cbd' };
  // what a remedy turns into when it is made too strong
  const TIP = { sleep: 'dream', nerves: 'float', focus: 'trails', stomach: 'whisper', head: 'echo', throat: 'echo', nausea: 'slow', appetite: 'giggles', pain: 'melt', spasm: 'slow' };
  const CONC = ['Gentle', 'Strong', 'Heady', 'Overwhelming', 'Overwhelming'];
  // the core: notes in, effects out. ns[0] is the lead. o.conc: how many steps it was concentrated.
  function mix(form, ns, rest, o) {
    o = o || {}; const n = k => ns.filter(x => x === k).length, L = ns[0], C = o.conc || 0, heady = C >= 2 && form !== 'b';
    const links = ns.slice(1).map(h => { const fx = LINK[L + '>' + h] || null, off = !!fx && !FX[fx].on.includes(form); return { k: L + '>' + h, h, fx, off, same: L === h, faded: !!fx && !off && FX[fx].k === (rest && !heady ? 's' : C >= 3 && heady ? 'h' : '-') }; });
    const fx = [...new Set(links.filter(l => l.fx && !l.off && !l.faded).map(l => l.fx))];
    if (heady) for (const l of links) { const t = l.fx && !l.off && TIP[l.fx]; if (t && !fx.includes(t)) { fx.push(t); l.tip = t; } }
    if (o.sig && !fx.includes(o.sig)) fx.push(o.sig);
    let side = [];
    if (form !== 'b' && !rest) {
      if (n('sleepy') > 1 || (n('sleepy') && n('calm')) || (n('sleepy') && n('thc'))) side.push('foggy');
      if (n('bright') > 1 || (n('bright') && n('sweet'))) side.push('jitters');
      if (n('sweet') > 1 || (n('sweet') && n('cool'))) side.push('hiccups');
      if (n('thc') > 1 || (n('thc') && n('bright')) || (form === 'd' && n('thc'))) side.push('dizzy');
    }
    if (heady && !side.includes('dizzy')) side.push('dizzy');
    if (!rest && (n('warm') > 1 || (n('warm') && n('bright')) || (n('warm') && C >= 2))) side.push('flushed');
    side = side.filter(s => !n(FIX[s]));
    if (o.stj && form !== 'b') side.push('medclash');
    return { links, fx, side };
  }
  const sigOf = ph => { let h = 7; for (const c of String(ph)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return STRANGE[h % STRANGE.length]; };

  /* ---------- state and stock ---------- */
  function S(M) { const b = M.bl || (M.bl = {}); b.known = b.known || {}; b.seen = b.seen || {}; b.book = b.book || {}; b.fans = b.fans || {}; b.rev = b.rev || []; b.tasteD = b.tasteD || {}; b.pend = b.pend || []; b.happy = b.happy || 0; b.made = b.made || 0; b.n = b.n || 0; return b; }
  const CONCS = /^(eo|tincture|kief|rosin|hash|capsaicin|caffeine|menthol)$/;
  const PRODS = /^(eo|tincture|kief|rosin|hash|capsaicin|caffeine|menthol|dryherb|drychili|dryfruit|freezefruit|rootpowder|roastcoffee|nibs|vanilla|tea|premtea|cured)$/;
  const fits = (M, it) => it.g > 0.01 && !it.street && !it.pre && (!it.prod || PRODS.test(it.prod)) && !!noteOf(it.sp) && PROC.fresh(M, it) > 0;
  const stacks = M => PROC.stacks(M, (M.stock || []).filter(it => fits(M, it)));
  const dryIt = it => !!(it.dry || (it.prod && it.prod !== 'freezefruit'));
  // grams of each plant in one jar. Heavy, watery produce goes in fresh by the handful; dried plants by the spoon.
  const perJar = (it, lead) => (CONCS.test(it.prod || '') ? ({ tincture: 2, eo: 0.2, kief: 0.4, rosin: 0.3, hash: 0.4 })[it.prod] || 0.2 : dryIt(it) ? 2 : 6) * (lead ? 2 : 1);
  const keyOf = (form, lead, helpers, rest, sig, conc) => [form, lead, helpers.slice().sort().join('+'), rest ? 1 : 0, conc || 0, sig || ''].join('|');
  const shortSp = id => SIM.species(id).name.replace(/\s*\(.*\)$/, '');
  function maxJars(M, sel) {
    const L = stacks(M), g = u => { const s = L.find(x => x.lots.some(i => i.u === u)); return s ? [s, s.g] : null; };
    const use = {}; const add = (u, lead) => { const s = g(u); if (!s) return false; const k = s[0].k; (use[k] = use[k] || { g: s[1], n: 0 }).n += perJar(s[0].lots[0], lead) * (1 + (sel.red || 0)); return true; };
    if (sel.lead == null || !add(sel.lead, true)) return 0; for (const h of sel.helpers) if (!add(h, false)) return 0;
    return Math.min(12, ...Object.values(use).map(x => Math.floor(x.g / x.n + 1e-6)));
  }
  function plan(M, sel, jars) { // sel: { form, lead: stock id, helpers: [stock ids], rest, red: times reduced (each pass uses the same plants again) }
    const all = stacks(M), st = u => all.find(x => x.lots.some(i => i.u === u)), ls = st(sel.lead), hs = sel.helpers.map(st);
    if (!ls || hs.some(x => !x)) return null;
    const lead = ls.lots[0], sps = hs.map(h => h.lots[0].sp), ns = [lead.sp].concat(sps).map(noteOf);
    const sig = lead.rare && lead.phName ? sigOf(lead.phName) : null, stj = [lead.sp].concat(sps).some(s => /st_john/.test(s));
    const red = sel.red || 0, ext = [ls].concat(hs).some(s => CONCS.test(s.lots[0].prod || '')), conc = (sel.form === 'd' ? 1 : 0) + (ext ? 1 : 0) + red;
    const r = mix(sel.form, ns, sel.rest, { sig, stj, conc }), q = (s, w) => [s.lots.reduce((a, i) => a + i.q * Math.sqrt(PROC.fresh(M, i)) * i.g, 0) / Math.max(1e-9, s.g), w];
    const parts = [q(ls, 2)].concat(hs.map(h => q(h, 1))), str = clamp(parts.reduce((a, p) => a + p[0] * p[1], 0) / parts.reduce((a, p) => a + p[1], 0) * (1 + 0.08 * conc), 0, 1);
    const need = [[ls, perJar(lead, true) * (1 + red)]].concat(hs.map(h => [h, perJar(h.lots[0], false) * (1 + red)]));
    const raw = need.reduce((a, [s, g]) => { const i = s.lots[0]; return a + PROC.unitValue(M, i) * g; }, 0);
    return Object.assign(r, { ns, sps, lead, sig, conc, ext, str, need, jars, price: raw * 1.25 + 1 + 1.2 * r.fx.length, key: keyOf(sel.form, lead.sp, sps, sel.rest, sig, conc), hours: (sel.rest ? 96 : 24) + 12 * red });
  }
  const eqOf = (M, form) => FORMS[form].eq.find(id => PROC.owned(M, id) && !PROC.busy(M, id)) || FORMS[form].eq.find(id => PROC.owned(M, id)) || null;

  const N1 = { h: ['Quiet', 'Kind', 'Long', 'Easy', 'Slow', 'Sunday', 'Porch', 'Little'], s: ['Velvet', 'Neon', 'Upside', 'Moon', 'Sideways', 'Paper', 'Seventh', 'Loose'] };
  const N2 = { sleep: 'Pillow', nerves: 'Harbour', focus: 'Margin', stomach: 'Anchor', head: 'Window', muscles: 'Hinge', skin: 'Linen', throat: 'Chorus', nausea: 'Shore', appetite: 'Table', pain: 'Volume', spasm: 'River', giggles: 'Spoon', float: 'Kite', trails: 'Ribbon', slow: 'Clock', melt: 'Candle', echo: 'Canyon', whisper: 'Hedge', glow: 'Lantern', dream: 'Projector' };
  function autoName(key, fx) { let h = 3; for (const c of key) h = (h * 33 + c.charCodeAt(0)) >>> 0; const k = fx && fx[0], A = N1[k && FX[k].k === 's' ? 's' : 'h']; return k ? `${A[h % A.length]} ${N2[k]}` : `Trial ${1 + h % 99}`; }

  function start(M, sel, jars, score) {
    const b = S(M), eq = eqOf(M, sel.form); if (!eq) return 'You need the equipment first.'; if (PROC.busy(M, eq)) return `The ${PROC.eq(eq).name.toLowerCase()} is busy with another batch.`;
    if (!sel.helpers.length) return 'Add at least one helper plant.';
    jars = Math.min(jars, maxJars(M, sel)); if (!(jars >= 1)) return 'Not enough of those plants for one jar.';
    const P = plan(M, sel, jars); if (!P) return 'Those plants are gone from your store.';
    const q = clamp(P.str * (score != null && window.MINI ? MINI.qualMul(score) : 1), 0.05, 1); let g1 = 0;
    for (const [s, g] of P.need) { let left = g * jars; g1 += left; for (const it of s.lots) { const t = Math.min(it.g, left); it.g -= t; left -= t; if (left <= 1e-6) break; } }
    M.stock = M.stock.filter(x => x.g > 0.01);
    const all = [P.lead.sp].concat(P.sps), canna = all.find(id => /^(thc|cbd)$/.test(noteOf(id)));
    const B = b.book[P.key] || (b.book[P.key] = { key: P.key, id: ++b.n, name: 'New blend', form: sel.form, lead: P.lead.sp, helpers: P.sps, rest: sel.rest ? 1 : 0, red: sel.red || 0, conc: P.conc, sig: P.sig || null, fx: P.fx, side: P.side, tried: 0, sideK: 0, made: 0 });
    b.made++; B.made += jars; B.last = M.hour;
    const it = { sp: canna || P.lead.sp, src: 'Blend', prod: 'blend', bk: P.key, fx: P.fx, side: P.side, parts: P.need.map(([s, g]) => ({ sp: s.lots[0].sp, g: +g.toFixed(2) })), name: B.name, unit: 'jars', g: jars, q, shelf: 365, price: P.price, dry: 0, tags: ['blend'], game: 0 };
    (M.batches = M.batches || []).push({ id: (M.stockUid = (M.stockUid || 0) + 1), rid: 'blend', name: `${FORMS[sel.form].n} blend`, eq: [eq], start: M.hour, done: M.hour + P.hours, outs: [it], g1, from: shortSp(P.lead.sp), lots: 1, score: score == null ? null : Math.round(score * 100) });
    return { B, P };
  }
  const recOf = (M, it) => it && it.prod === 'blend' ? S(M).book[it.bk] || null : null;
  function rename(M, key, name) { const B = S(M).book[key]; if (!B) return; B.name = name; B.named = 1; for (const it of M.stock || []) if (it.bk === key) it.name = name; for (const x of M.batches || []) for (const o of x.outs) if (o.bk === key) o.name = name; }

  // learn what a blend does. Returns the effects nobody had seen before.
  function learn(M, B, sides) {
    const b = S(M), fresh = [], form = B.form, L = noteOf(B.lead);
    B.tried = 1; for (const h of B.helpers) b.known[L + '>' + noteOf(h)] = 1;
    for (const k of B.fx) if (!b.seen[k]) { b.seen[k] = 1; fresh.push(k); }
    if (sides) B.sideK = 1;
    if (!B.named) rename(M, B.key, autoName(B.key, B.fx)), delete B.named;
    return fresh;
  }
  const canTaste = (M, who) => (S(M).tasteD[who] == null ? -1 : S(M).tasteD[who]) < Math.floor(M.hour / H);
  function taste(M, u, who) {
    const it = (M.stock || []).find(x => x.u === u), B = recOf(M, it); if (!B) return 'That jar is gone.';
    if (!canTaste(M, who)) return 'One tasting a day is enough for anyone.';
    it.g -= 1; if (it.g < 0.5) M.stock = M.stock.filter(x => x !== it);
    const b = S(M); b.tasteD[who] = Math.floor(M.hour / H);
    if (!B.sideK) b.pend.push({ key: B.key, who, at: (Math.floor((M.hour + 8) / H) + (((M.hour + 8) % H) < 8 ? 0 : 1)) * H + 8 });
    return { B, fresh: learn(M, B, false), it };
  }

  /* ---------- the people ---------- */
  // cast entries are added to CINE.CAST and COMIC.LOOK by ui.js. need: how many happy customers before they hear about you
  const PEOPLE = {
    nadia: { name: 'Nadia', role: 'Night-shift driver', need: 0 }, omar: { name: 'Omar', role: 'Baker · up at three', need: 0 }, bea: { name: 'Bea', role: 'Street singer', need: 1 },
    quan: { name: 'Mr Quan', role: 'Retired · chess in the park', need: 2 }, kit: { name: 'Kit', role: 'Painter · odd hours', need: 3 },
  };
  // [who, id, wanted effects, must avoid, form or null, what they say]
  const ASK = [
    ['nadia', 'n1', ['sleep'], ['foggy'], null, 'I drive nights and sleep days. Knock me out at noon, but I can\'t wake up in a fog.'],
    ['nadia', 'n2', ['focus'], ['jitters'], null, 'Four a.m., empty road. I need to stay sharp without shaking hands on the wheel.'],
    ['nadia', 'n3', ['head'], [], 'b', 'Oncoming headlights, eight hours straight. My head is in a vice. Something to rub on, not drink.'],
    ['omar', 'o1', ['muscles'], ['flushed'], 'b', 'Forty kilos of dough before sunrise. My shoulders are finished. And it\'s hot enough in there already.'],
    ['omar', 'o2', ['stomach'], [], null, 'I taste everything I bake. My stomach has started writing complaints.'],
    ['omar', 'o3', ['skin'], [], 'b', 'Oven burns, flour, more oven burns. My hands need a holiday.'],
    ['bea', 'b1', ['throat'], ['hiccups'], null, 'Three sets a night and my voice is going. And please, nothing that gives me hiccups on stage.'],
    ['bea', 'b2', ['nerves'], [], null, 'Festival slot on Saturday. Big crowd. I can\'t feel my knees.'],
    ['bea', 'b3', ['echo'], [], null, 'The venue took away my reverb. Got anything for that?'],
    ['bea', 'b4', ['glow'], ['flushed'], null, 'The lighting guy quit. Could I be the lighting?'],
    ['quan', 'l1', ['focus'], ['medclash'], 't', 'There is a man at the next table who plays the Sicilian. I need a clear head. I take blood thinners, so mind what goes in.'],
    ['quan', 'l2', ['nerves'], ['medclash'], 't', 'My wife had a garden. The mornings are too quiet now. Something steady, please. I am on tablets for my heart.'],
    ['quan', 'l3', ['whisper'], ['medclash'], null, 'I have a bonsai. Forty years, and it has never once answered me.'],
    ['kit', 'k1', ['trails'], [], null, 'I\'ve run out of colours. I need to see some new ones.'],
    ['kit', 'k2', ['slow'], ['jitters'], null, 'The show opens Friday. Can you make Thursday longer?'],
    ['kit', 'k3', ['melt'], [], 'd', 'Everything I paint has corners. Take the corners away for an evening.'],
    ['kit', 'k4', ['dream', 'float'], [], null, 'I had it in a dream and lost it on waking. Send me back, gently, feet off the floor.'],
  ];
  const askOf = id => ASK.find(a => a[1] === id);
  const AVOID = Object.fromEntries(Object.entries(SIDE).map(([k, v]) => [k, ['No ' + ({ medclash: 'St John\'s wort', foggy: 'foggy morning', jitters: 'jitters', flushed: 'hot flush', hiccups: 'hiccups', dizzy: 'light head' })[k], v[1]]]));

  // does this mix satisfy the ask? hit, weak, side (it works, but), part (some of it), miss
  function judge(A, form, r, str) {
    const got = A[2].filter(k => r.fx.includes(k)); if (!got.length || (A[4] && A[4] !== form)) return { v: 'miss', got: [], bad: null };
    const trip = !A[2].some(k => FX[k].k === 's') && r.fx.some(f => FX[f].k === 's' && f !== 'glow'); // someone who came for help did not ask for a trip
    const bad = A[3].find(k => r.side.includes(k)) || (trip ? 'strange' : null);
    return { v: bad ? 'side' : got.length < A[2].length ? 'part' : str < 0.42 ? 'weak' : 'hit', got, bad };
  }
  const judgeB = (o, B, q) => judge(askOf(o.ask), B.form, { fx: B.fx, side: B.side }, q);
  // stock that you already know will please them (used for "ready" marks, so it never gives away an untested jar)
  function lots(M, o) { return (M.stock || []).filter(it => { const B = recOf(M, it); return B && B.tried && B.sideK && it.g >= o.grams - 0.01 && judgeB(o, B, it.q).v === 'hit'; }); }

  // can the player answer this with the plants they hold (now) or grow (soon)?
  function solvable(A, notes) {
    const N = [...notes], forms = A[4] ? [A[4]] : ['t', 'd', 'b'];
    for (const f of forms) for (const rest of [0, 1]) for (const conc of f === 'd' ? [1, 2] : [0]) for (const l of N) for (const a of N) for (const c of [null].concat(N)) {
      const ns = [l, a].concat(c ? [c] : []); if (judge(A, f, mix(f, ns, rest, { conc }), 1).v === 'hit') return true;
    }
    return false;
  }
  function notesIn(M) {
    const now = new Set((M.stock || []).filter(it => fits(M, it)).map(it => noteOf(it.sp))), soon = new Set(now);
    for (const w of [M, M.garden, M.nursery]) for (const p of (w && w.plants) || []) { const n = p.health > 0 && noteOf(p.sp); if (n) soon.add(n); }
    return [now, soon];
  }
  function offer(M, force) {
    const b = S(M), [now, soon] = notesIn(M);
    const pool = ASK.filter(a => { const P = PEOPLE[a[0]]; return b.happy >= P.need && a[1] !== b.lastAsk && !(M.orders || []).some(o => o.who === a[0]); }); if (!pool.length) return null;
    const near = pool.filter(a => solvable(a, now)), mid = pool.filter(a => solvable(a, soon)), pick = L => L[Math.floor(Math.random() * L.length)];
    const from = near.length && Math.random() < 0.7 ? near : mid.length && Math.random() < 0.85 ? mid : pool, A = typeof force === 'string' ? askOf(force) : pick(from); if (!A) return null;
    const P = PEOPLE[A[0]], days = near.includes(A) ? 12 : mid.includes(A) ? 40 : 75, jars = 1 + Math.floor(Math.random() * 3), fan = b.fans[A[0]] || 0;
    const st = A[2].some(k => FX[k].k === 's'), pay = Math.round((jars * (20 + 9 * A[2].length + 6 * A[3].length + (st ? 5 : 0)) + 10) * (1 + 0.08 * Math.min(5, fan)));
    const o = { id: (M.ordN = (M.ordN || 0) + 1), type: 'blend', who: A[0], ask: A[1], buyer: P.name, kind: 'blend', sp: null, name: 'a blend', unit: 'jars', grams: jars, grade: 'C', pay, xp: 25 + 8 * A[3].length, rep: 2, made: M.hour, due: M.hour + days * H, fit: 1 };
    (M.orders = M.orders || []).push(o); b.lastAsk = A[1];
    return o;
  }
  // what they pay: the agreed sum, or 30% over the market when the jars are worth more than that, so helping always beats selling
  const worth = (M, o, it) => Math.max(o.pay, PROC.unitValue(M, it) * o.grams * 1.3);
  // hand over a jar. The person tries it and you see what happens.
  function serve(M, id, u) {
    const o = (M.orders || []).find(x => x.id === id), it = (M.stock || []).find(x => x.u === u), B = recOf(M, it); if (!o || !B) return 'That is no longer available.';
    if (it.g < o.grams - 0.01) return `${o.buyer} needs ${o.grams} jars.`;
    const b = S(M), J = judgeB(o, B, it.q), take = J.v === 'miss' ? 1 : o.grams, fan = b.fans[o.who] || 0;
    const k = { hit: 1 + Math.max(0, it.q - 0.5) * 0.5, weak: 0.7, part: 0.6, side: 0.5, miss: 0 }[J.v], pay = Math.round(worth(M, o, it) * k);
    it.g -= take; if (it.g < 0.5) M.stock = M.stock.filter(x => x !== it);
    const fresh = learn(M, B, true);
    M.money += pay; M.earned = (M.earned || 0) + pay; M.sold = (M.sold || 0) + pay;
    M.orders = M.orders.filter(x => x !== o);
    if (J.v === 'hit') { b.happy++; b.fans[o.who] = fan + 1; M.rep = Math.min(100, (M.rep || 0) + o.rep); M.ordDone = (M.ordDone || 0) + 1; B.loved = (B.loved || 0) + 1; }
    else if (J.v === 'miss') M.rep = Math.max(0, (M.rep || 0) - 1);
    const stars = { hit: 5, weak: 3, part: 3, side: 2, miss: 1 }[J.v];
    b.rev.unshift({ who: o.who, h: M.hour, stars, key: B.key, v: J.v, bad: J.bad }); b.rev.length = Math.min(b.rev.length, 12);
    b.next = M.hour + H * (3 + Math.floor(Math.random() * 3));
    SIM.log(M, `${o.buyer} tried ${B.name}: ${{ hit: 'exactly right', weak: 'right, but faint', part: 'only half of it worked', side: `it worked, with ${J.bad === 'strange' ? 'something strange on top' : SIDE[J.bad] ? SIDE[J.bad][0].toLowerCase() : 'a catch'}`, miss: 'not what they needed' }[J.v]}.${pay ? ` Paid $${pay}.` : ''}`, J.v === 'hit' ? 'good' : J.v === 'miss' ? 'warn' : 'info');
    return { o, B, J, pay, fresh, regular: J.v === 'hit' && fan + 1 === 3, xp: J.v === 'hit' ? o.xp : Math.round(o.xp / 3), stars };
  }
  // hourly: new requests, late ones, and what the tasters found the morning after
  function tick(M) {
    if (!M.bl || !M.bl.made) return; const b = S(M);
    for (const o of (M.orders || []).slice()) if (o.type === 'blend' && M.hour >= o.due) { M.orders = M.orders.filter(x => x !== o); SIM.log(M, `${o.buyer} found help somewhere else. No hard feelings.`, 'info'); b.next = M.hour + 48; }
    for (const p of b.pend.slice()) if (M.hour >= p.at) {
      b.pend = b.pend.filter(x => x !== p); const B = b.book[p.key]; if (!B || B.sideK) continue; B.sideK = 1; (b.news = b.news || []).push({ key: p.key, who: p.who }); if (b.news.length > 6) b.news.shift();
      SIM.log(M, `The morning after ${B.name}: ${B.side.length ? B.side.map(s => SIDE[s][0].toLowerCase()).join(' and ') : 'no side effects'}.`, B.side.length ? 'warn' : 'good');
    }
    const open = (M.orders || []).filter(o => o.type === 'blend').length;
    if (b.next == null) b.next = M.hour + 24;
    if (open < ((M.rep || 0) >= 30 ? 2 : 1) && M.hour >= b.next && M.hour % H === 10) { const o = offer(M); b.next = M.hour + H * 4; if (o) { b.newAsk = o.id; SIM.log(M, `${o.buyer} is asking for a blend. See Market › Orders.`, 'info'); } }
  }
  // a nudge towards an effect nobody has seen yet: who leads and in what form, not the helper
  function hint(M, k) { if (FX[k].k === 's' && Object.values(TIP).includes(k) && FX[k].on === 'd') return 'Make something for pain, far too strong.'; const e = Object.entries(LINK).find(([p, f]) => f === k && !/thc|cbd/.test(p)) || Object.entries(LINK).find(([, f]) => f === k); if (!e) return ''; const on = FX[k].on; return `Lead with something ${NOTES[e[0].split('>')[0]][0].toLowerCase()}${on.length === 1 ? `, as ${on === 'b' ? 'a balm' : on === 'd' ? 'drops' : 'a tea'}` : ''}${FX[k].k === 's' ? ', and serve it young' : ''}.`; }

  // for other parts of the game: what a blend, or any single product, does. s is how clearly it comes through (0 to 1)
  const SOLO = { calm: ['nerves'], sleepy: ['sleep'], warm: ['stomach'], cool: ['stomach', 'head'], bright: ['focus'], mend: ['throat'], deep: ['nerves'], thc: ['nausea', 'pain'], cbd: ['pain'] };
  const SLEEPERS = /chamomile|passionflower|lavender/; // calming flowers that people also take for sleep, on their own
  const conc = it => { const B = it && it.bk && window.GAME && GAME.get() ? (S(GAME.get()).book[it.bk] || {}) : null; return B ? B.conc || 0 : it && CONCS.test(it.prod || '') ? 1 : 0; };
  function of(it) {
    if (!it) return []; if (it.prod === 'blend') return (it.fx || []).map((id, i) => ({ id, s: +clamp(it.q * (i ? 0.85 : 1), 0, 1).toFixed(2) }));
    if (it.street || it.pre) return []; const n = noteOf(it.sp), p = it.prod || '';
    const ids = p === 'salve' || p === 'aloegel' ? (n === 'mend' || n === 'calm' ? ['skin'] : []) : p && !PRODS.test(p) && !/^(sleeptea|digesttea|goldenblend)$/.test(p) ? [] : p === 'sleeptea' ? ['sleep', 'nerves'] : p === 'digesttea' ? ['stomach'] : p === 'eo' ? (n === 'cool' ? ['head'] : n === 'calm' ? ['nerves'] : []) : /pepper/.test(it.sp) ? [] : SLEEPERS.test(it.sp) ? ['sleep', 'nerves'] : SOLO[n] || [];
    return ids.map((id, i) => ({ id, s: +clamp(it.q * (i ? 0.4 : 0.6) * (CONCS.test(p) ? 1.2 : 1), 0, 1).toFixed(2) })); // one plant alone is milder than a good blend
  }
  const sides = it => (it && it.prod === 'blend' ? it.side || [] : it && /st_john/.test(it.sp) ? ['medclash'] : []);
  const EFFECTS = Object.fromEntries(Object.entries(FX).map(([k, v]) => [k, { name: v.n, kind: v.k === 's' ? 'strange' : 'help', real: v.real || '' }]));

  window.BLEND = { EFFECTS, SIDES: SIDE, of, sides, conc, CONC, CONCS, TIP, NOTES, FX, SIDE, FORMS, LINK, FIX, PEOPLE, ASK, AVOID, askOf, noteOf, mix, plan, maxJars, perJar, stacks, start, S, recOf, rename, learn, canTaste, taste, judge, judgeB, worth, lots, offer, serve, tick, hint, eqOf, sigOf, solvable, shortSp, dryIt };
})();

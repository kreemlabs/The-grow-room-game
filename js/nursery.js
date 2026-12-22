/* Nursery: a propagation shelf for seedlings and cuttings.
 * Gear: cell trays, humidity domes (sealed or vented), a heat mat, a seedling light and a small seedling tent.
 * Seeds sprout in plugs; cuttings taken from tent or garden plants root under a dome. When roots fill the plug,
 * transplant into the tent or the garden (hardening off outdoors). The shelf shares money, time and the log with the main game. */
(function () {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const GEAR = [
    { id: 'cups', slot: 'tray', name: 'Seed-starting cups (4)', cost: 0, cap: 4, desc: 'Four small cups of seed mix on a windowsill. Free to start with.' },
    { id: 'tray6', slot: 'tray', name: '6-cell tray with peat plugs', cost: 12, cap: 6, desc: 'A drip tray with six cells. Water from below so seedlings never sit in a puddle.' },
    { id: 'tray24', slot: 'tray', name: '24-cell tray with stone wool cubes', cost: 28, cap: 12, desc: 'Room for a dozen starts at once. Stone wool holds air and water evenly, which cuttings love.' },
    { id: 'cloner', slot: 'tray', name: 'Aeroponic cloner, 12 sites', cost: 95, cap: 12, aero: 1, desc: 'Sprays the bare stems with a fine mist. Cuttings root up to twice as fast and rarely rot, even without a dome.' },
    { id: 'dome', slot: 'dome', name: 'Clear humidity dome', cost: 8, vent: 0, desc: 'Traps humidity around seedlings and cuttings (about 90% RH). Lift it now and then or mould sets in.' },
    { id: 'dome_vent', slot: 'dome', name: 'Tall dome with twist vents', cost: 16, vent: 1, desc: 'Open the vents a little each day to wean cuttings and seedlings down to room humidity.' },
    { id: 'mat', slot: 'mat', name: 'Heat mat with thermostat', cost: 30, desc: 'Keeps the root zone at about 25 °C. Seeds sprout faster and cuttings root much better when roots are warm.' },
    { id: 't5', slot: 'light', name: '2 ft T5 fluorescent, 24 W', cost: 38, ppfd: 170, desc: 'Cool, gentle light: about 170 PPFD at 15 cm. Perfect for seedlings and cuttings.' },
    { id: 'ledbar', slot: 'light', name: 'Dimmable LED seedling bar, 40 W', cost: 75, ppfd: 360, dim: 1, desc: 'Up to about 360 PPFD with a dimmer. Run it low for cuttings and higher for older seedlings.' },
    { id: 'stent', slot: 'tent', name: 'Seedling tent 60 × 60 cm', cost: 65, desc: 'A small light-tight tent: steady warmth, a little more humidity, reflective walls (about 15% more light) and no stray daylight.' },
    { id: 'gel', slot: 'gel', name: 'Rooting gel (10 dips)', cost: 12, uses: 10, desc: 'Dip each cut stem before it goes in. Roots form faster and more cuttings take.' },
  ];
  const GI = id => GEAR.find(g => g.id === id);
  const SHARED = ['money', 'xp', 'earned', 'spent', 'sold', 'made', 'kwh', 'nutSpend', 'stock', 'stockUid', 'batches', 'procEq', 'goals', 'opt', 'log', 'harvests', 'hour', 'story', 'nextId', 'nut', 'notes'];

  function link(MAIN) {
    const N = MAIN.nursery; if (!N) return null;
    for (const k of SHARED) Object.defineProperty(N, k, { get: () => MAIN[k], set: v => { MAIN[k] = v; }, enumerable: false, configurable: true });
    Object.defineProperty(N, 'main', { value: MAIN, enumerable: false, configurable: true, writable: true });
    N._tent = { id: 'nursery', name: 'Nursery shelf', w: 0.6, d: 0.6, h: 60, slots: cap(N), cost: 0 };
    N.nurs = true;
    return N;
  }
  function create(MAIN) {
    MAIN.nursery = {
      v: 1, plants: [], sel: null, own: { cups: 1 }, tray: 'cups', dome: null, mat: false, light: null, tent: false, gel: 0,
      domeMode: 'off', vent: 0.3, hours: 18, dimP: 60, cells: [],
      room: { t: 23, ah: 10, rh: 50, co2: 420, fan: 0, vpd: 1, on: false }, gear: {}, supp: {}, fan: { id: 'fan4', mode: 'auto', speed: 0 }, set: { day: 24, night: 22, rh: 60, co2: 420 },
    };
    return link(MAIN);
  }
  function get(MAIN) { if (!MAIN.nursery) create(MAIN); else if (!MAIN.nursery.main) link(MAIN); const N = MAIN.nursery; N._tent.slots = cap(N); if (!N.C) N.C = SIM.cap(N); return N; }
  function cap(N) { return (GI(N.tray) || GI('cups')).cap; }
  const owns = (N, id) => !!(N.own && N.own[id]);

  /* the shelf's climate this hour */
  function env(N, h) {
    const hod = ((h % 24) + 24) % 24, day = hod >= 7 && hod < 19;
    const Lt = N.light && GI(N.light);
    const on = Lt ? (hod >= 6 && hod < 6 + N.hours) || N.hours >= 24 : false;
    let ppfd = 0;
    if (Lt) ppfd = on ? Lt.ppfd * (Lt.dim ? N.dimP / 100 : 1) * (N.tent ? 1.15 : 1) : 0;
    if (!N.tent) ppfd = Math.max(ppfd, day ? 90 * Math.sin(Math.PI * (hod - 7) / 12) : 0); // windowsill daylight
    let t = 23 + (day ? 1.2 : -1.2) + (on ? 1 : 0) + (N.tent ? 0.8 : 0);
    if (N.mat) t = Math.max(t, 24.5);
    const dm = N.dome && N.domeMode !== 'off' ? N.domeMode : 'off';
    let rh = N.tent ? 58 : 50;
    if (dm === 'on') { rh = 92; t += on || day ? 1.5 : 0.3; }
    else if (dm === 'vent') rh = 92 - N.vent * (92 - rh);
    return { t, rh, ppfd, on: ppfd > 5, dome: dm };
  }

  function cloneDays(S) {
    const id = S.id || '', c = S.category || '';
    if (/micro|lettuce|root|carrot|beet|radish|onion|garlic|bean|pea|corn|squash|melon|cucumber|zucchini|pumpkin|spinach/i.test(id + ' ' + c) || S.lifecycle === 'micro' || S.lifecycle === 'head') return 0;
    if (/basil|mint|tomato|stevia|oregano|lemon_balm/.test(id)) return 7;
    if (/cannabis/.test(id)) return 10;
    if (/pepper|eggplant|rosemary|lavender|sage|thyme/.test(id)) return 16;
    if (/fig|dragon|vanilla|cacao|coffee|citrus|lemon|lime|banana|durian|mango|tea/.test(id)) return 28;
    return 12;
  }

  function step(MAIN) {
    const N = MAIN.nursery; if (!N || !N.plants.length) return;
    if (!N.main) link(MAIN);
    const e = env(N, MAIN.hour), R = N.room;
    R.t = e.t; R.rh = e.rh; R.on = e.on; R.co2 = 420; R.ah = 0; R.wind = 0;
    N.C = N.C || SIM.cap(N);
    N.cells = N.plants.map(() => ({ id: 'shelf', hours: N.light ? N.hours : 13, on: 6, dim: 100, height: 9999 }));
    while (N.cells.length < cap(N)) N.cells.push({ id: 'shelf', hours: N.light ? N.hours : 13, on: 6, dim: 100, height: 9999 });
    for (const p of N.plants) {
      if (p.health <= 0) continue;
      const S = SIM.species(p.sp);
      p.ppfdOut = e.ppfd; p.lit = e.on;
      // bottom-watered trays keep plugs evenly moist
      if (p.rz.water / p.rz.cap < 0.45) { p.rz.water = p.rz.cap * 0.85; const want = 0.5 * p.rz.water; for (const x of ['n', 'k']) p.rz[x] = Math.max(p.rz[x], want * 0.3); p.rz.p = Math.max(p.rz.p, want * 0.1); p.rz.ca = Math.max(p.rz.ca, want * 0.2); }
      // a sealed dome left on too long breeds damping-off and mould
      if (e.dome === 'on' && (p.cut ? p.root > 0.85 : p.ageH > 24 * 10)) p.damp = (p.damp || 0) + 1; else p.damp = Math.max(0, (p.damp || 0) - 0.5);
      if (p.damp > 72) { p.health -= 0.35; if (!p.dampLog) { p.dampLog = 1; SIM.log(N, `Nursery: ${S.name} is damping off under the sealed dome. Vent it or take the dome off.`, 'bad'); } }
      if (p.cut) { cutHour(N, p, S, e); continue; }
      SIM.stepPlant(N, p, e.on, 0);
      const rootCap = 60 * SIM.potL(p);
      if (p.biomass > rootCap * 0.55 && !p.readyLog) { p.readyLog = 1; SIM.log(N, `Nursery: ${S.name} has filled its plug with roots. Transplant it into the tent or the garden.`, 'good'); }
    }
  }
  function cutHour(N, p, S, e) {
    p.ageH++; p.stageH++;
    const aero = (GI(N.tray) || {}).aero;
    const fRH = aero ? 1 : e.rh >= 85 ? 1 : e.rh >= 72 ? 0.65 : e.rh >= 60 ? 0.3 : 0.1;
    const fT = Math.exp(-(((e.t + (N.mat ? 1.5 : 0) - 25) / 6) ** 2));
    const fL = e.ppfd < 5 ? 0.35 : e.ppfd > 320 ? 0.6 : e.ppfd < 60 ? 0.75 : 1;
    const days = p.cutDays || 12;
    p.root = Math.min(1, (p.root || 0) + fRH * fT * fL * (p.gelled ? 1.35 : 1) * (aero ? 1.8 : 1) / (days * 24) * (0.85 + 0.3 * (p.seed || 0.5)));
    // unrooted cuttings wilt in dry air; too much light burns them
    if (!aero && e.rh < 70) p.health -= (70 - e.rh) * 0.012 * (1 - p.root);
    if (e.ppfd > 320) p.health -= 0.05;
    if (e.t < 18) p.health -= 0.03;
    p.health = Math.min(100, p.health + (e.rh > 80 ? 0.02 : 0));
    p.leaf = Math.max(0.05, p.leaf * (e.rh < 65 && !aero ? 0.999 : 1));
    if (p.root >= 1) { p.cut = false; p.stage = 'veg'; p.stageH = 0; SIM.tlEv(N, p, 'Cutting rooted', 'stage'); p.recoverH = 24; SIM.log(N, `Nursery: the ${S.name} cutting has rooted. Wean it off the dome over a few days, then transplant.`, 'good'); }
    if (p.health <= 0) { p.health = 0; SIM.log(N, `Nursery: the ${S.name} cutting wilted and died before it rooted. Cuttings need a dome or a cloner.`, 'bad'); }
  }

  /* ---------- actions ---------- */
  function buy(MAIN, id) {
    const N = get(MAIN), g = GI(id); if (!g) return 'Unknown item';
    if (g.slot !== 'gel' && owns(N, id)) { equip(N, id); return null; }
    if (MAIN.money < g.cost) return 'Not enough money';
    MAIN.money -= g.cost; MAIN.spent = (MAIN.spent || 0) + g.cost;
    if (g.slot === 'gel') { N.gel = (N.gel || 0) + g.uses; return null; }
    N.own[id] = 1; equip(N, id); return null;
  }
  function equip(N, id) {
    const g = GI(id); if (!g || !owns(N, id)) return 'Buy it first';
    if (g.slot === 'tray') { if (N.plants.length > g.cap) return `That holds ${g.cap}. Transplant some starts first.`; N.tray = id; }
    if (g.slot === 'dome') { N.dome = id; if (N.domeMode === 'off') N.domeMode = 'on'; }
    if (g.slot === 'mat') N.mat = !N.mat;
    if (g.slot === 'light') N.light = N.light === id ? null : id;
    if (g.slot === 'tent') N.tent = !N.tent;
    N._tent.slots = cap(N); N.C = null;
    return null;
  }
  function freeSlot(W, n) { for (let i = 0; i < n; i++) if (!W.plants.some(q => q.slot === i)) return i; return -1; }
  function plug(p, L) { // shrink a fresh plant's root zone to a small plug
    const k = L / p.rz.cap; p.potL = L; p.pot = null; p.tray = false;
    for (const x of ['water', 'cap', 'n', 'p', 'k', 'ca']) p.rz[x] *= k;
  }
  function sow(MAIN, spId, seed) {
    const N = get(MAIN), slot = freeSlot(N, cap(N));
    if (slot < 0) return 'The tray is full. Transplant some starts or get a bigger tray.';
    const S = SIM.species(spId); if (!S) return 'Unknown plant';
    const before = MAIN.money;
    const sc = window.BREED ? BREED.seedCost(MAIN, S, seed) : S.seedCost;
    if (before < sc + 0.5) return 'Not enough money';
    const p = SIM.plant(N, spId, N.tray === 'tray24' || N.tray === 'cloner' ? 'rockwool' : 'peat', slot, 'plastic_nursery_pot_3_gal', seed);
    if (typeof p === 'string') return p;
    MAIN.money = before - sc - 0.5; // seed plus one plug
    plug(p, 0.3); p.nurs = 1; N.log[0].text = `Nursery: sowed ${S.name} (cell ${slot + 1}).`;
    N.sel = p.id;
    return p;
  }
  // a free young plant that takes no tray cell (pheno finds go to their own shelf, see hunt.js)
  function start(MAIN, spId) {
    const N = get(MAIN), money = MAIN.money, spent = MAIN.spent, sel = N.sel;
    MAIN.money = 1e9;
    const p = SIM.plant(N, spId, 'peat', 0, 'plastic_nursery_pot_3_gal', 'reg');
    MAIN.money = money; MAIN.spent = spent; N.plants = N.plants.filter(q => q !== p); N.log.shift(); N.sel = sel;
    plug(p, 0.5); p.nurs = 1; delete p.slot;
    return p;
  }
  function canCut(W, p) {
    const S = SIM.species(p.sp), d = cloneDays(S);
    if (!d) return `${S.name} doesn't grow well from cuttings. Start it from seed.`;
    if (p.health <= 20) return 'Too weak to take cuttings from.';
    if (p.cut || p.stage === 'seedling' || p.biomass < 6) return 'Too small: let it grow a few more nodes first.';
    if (p.stage === 'flower' || p.stage === 'fruit' || p.stage === 'stretch') return 'Cuttings from flowering plants root slowly and flower straight away. Take them in veg (keep a mother plant in veg).';
    return null;
  }
  function cut(MAIN, W, parent) {
    const N = get(MAIN), why = canCut(W, parent); if (why) return why;
    const slot = freeSlot(N, cap(N)); if (slot < 0) return 'The tray is full. Transplant some starts or get a bigger tray.';
    const S = SIM.species(parent.sp), before = MAIN.money;
    const p = SIM.plant(N, parent.sp, N.tray === 'tray24' || N.tray === 'cloner' ? 'rockwool' : 'peat', slot, 'plastic_nursery_pot_3_gal');
    if (typeof p === 'string') return p;
    MAIN.money = before - 0.5;
    plug(p, 0.3); p.nurs = 1;
    // a clone carries the mother's genetics; small differences in how it grows still come from its own history
    if (parent.ph) p.ph = JSON.parse(JSON.stringify(parent.ph));
    for (const k of ['sex', 'sexShown', 'seedType', 'reversed', 'tag']) if (parent[k] != null) p[k] = parent[k]; // a cutting is the same sex as its parent
    if (p.sex) p.sexAt = 0;
    p.mutHidden = parent.mutHidden; p.motherId = parent.id; p.gen = (parent.gen || 0) + 1;
    delete p.germ; delete p.germH; p.cut = true; p.root = 0; p.cutDays = cloneDays(S); p.stage = 'veg'; p.stageH = 0;
    p.biomass = 0.5; p.leaf = 0.3; p.height = Math.min(14, 6 + parent.height * 0.1); p.baseH = p.height; p.natH = p.height; p.nodes = 3; p.nodeProg = 3;
    p.ageH = 24 * 21; // a cutting is as mature as its mother: photoperiod clones flower as soon as days shorten
    if (N.gel > 0) { N.gel--; p.gelled = true; }
    parent.biomass = Math.max(1, parent.biomass - 0.5); parent.leaf = Math.max(0.5, parent.leaf - 0.3); parent.recoverH = Math.max(parent.recoverH || 0, 12);
    N.log[0].text = `Nursery: took a cutting from ${S.name} (cell ${slot + 1})${p.gelled ? ', dipped in rooting gel' : ''}. Expect roots in about ${p.cutDays} days under a dome.`;
    N.sel = p.id;
    return p;
  }
  /* move a nursery start into the tent or garden, potting it up */
  function transplant(MAIN, p, toW, medium, potId, want) {
    const N = get(MAIN);
    if (p.cut) return 'No roots yet: wait until the cutting has rooted.';
    const n = SIM.slots(toW), slot = want != null && want < n && !toW.plants.some(q => q.slot === want) ? want : freeSlot(toW, n); if (slot < 0) return toW.outdoor ? 'All garden spots are taken.' : 'Every tent site is taken. Harvest or remove a plant first.';
    let M = SIM.byId(EQUIPMENT.media, medium); if (!M || M.kind === 'hydro') { medium = 'coco'; M = SIM.byId(EQUIPMENT.media, medium); }
    if (!potId || !SIM.byId(EQUIPMENT.pots, potId)) potId = (EQUIPMENT.pots.find(x => /5_gal/.test(x.id)) || EQUIPMENT.pots[0]).id;
    const before = MAIN.money, tmp = SIM.plant(toW, p.sp, medium, slot, potId, 'reg');
    if (typeof tmp === 'string') return tmp;
    const S = SIM.species(p.sp);
    MAIN.money = Math.min(before, MAIN.money + (window.BREED ? BREED.seedCost(MAIN, S, 'reg') : S.seedCost)); // no new seed: pay only for the pot and mix
    toW.plants = toW.plants.filter(q => q !== tmp); toW.log.shift();
    for (const k of ['medium', 'mk', 'potL', 'tray', 'pot', 'rz']) p[k] = tmp[k];
    p.lastFeed = tmp.lastFeed; p.slot = slot; delete p.nurs; delete p.readyLog; delete p.damp; delete p.dampLog;
    p.recoverH = Math.max(p.recoverH || 0, 36); // transplant shock: a day or two of slow growth
    if (toW.outdoor) { p.sunH = 0; p.harden = true; if (window.GARDEN) GARDEN.ground(toW, p); }
    N.plants = N.plants.filter(q => q !== p); if (N.sel === p.id) N.sel = null;
    if (window.HUNT && p.hunt) HUNT.drop(MAIN, p);
    toW.plants.push(p); toW.sel = p.id; N.done = (N.done || 0) + 1;
    SIM.tlEv(toW, p, toW.outdoor ? 'Transplanted into the garden' : 'Transplanted into the tent', 'move');
    SIM.log(toW, `Transplanted ${S.name}${p.tag ? ' ' + p.tag : ''} from the nursery into ${toW.outdoor ? `garden spot ${slot + 1}. Hardening off: it goes out by day and comes in at night for about two weeks` : `tent site ${slot + 1}`}.`, 'good');
    return p;
  }
  /* move a growing plant between the tent and the garden */
  function move(MAIN, p, fromW, toW) {
    if (p.mk === 'hydro') return 'Water-culture buckets are plumbed into the tent. Only potted plants can move.';
    if (p.ground) return 'It is planted in the ground now. Take a cutting to bring its genetics indoors.';
    const slot = freeSlot(toW, SIM.slots(toW)); if (slot < 0) return toW.outdoor ? 'All 4 garden spots are taken.' : 'Every tent site is taken.';
    const S = SIM.species(p.sp);
    fromW.plants = fromW.plants.filter(q => q !== p); if (fromW.sel === p.id) fromW.sel = null;
    p.slot = slot; toW.plants.push(p); toW.sel = p.id;
    p.recoverH = Math.max(p.recoverH || 0, 6);
    SIM.tlEv(toW, p, toW.outdoor ? 'Moved outdoors' : 'Moved indoors', 'move');
    if (toW.outdoor && window.GARDEN && GARDEN.layoutOf(toW).L) { GARDEN.ground(toW, p, true); p.recoverH = 48; }
    if (toW.outdoor) { if ((p.sunH || 0) < 200) p.harden = true; SIM.log(toW, `Moved ${S.name} out to garden spot ${slot + 1}.${p.harden ? ' It has grown under lamps, so it is hardening off: part shade by day and in at night for about two weeks.' : ''}`); }
    else { p.harden = false; p.sunH = (p.sunH || 0) * 0.6; p.ppfdOut = 0; SIM.log(toW, `Moved ${S.name} into tent site ${slot + 1}.${SIM.cellOf(toW, slot) ? '' : ' That site has no light yet.'}`, SIM.cellOf(toW, slot) ? 'info' : 'warn'); }
    return p;
  }
  function remove(MAIN, p) { const N = get(MAIN); N.plants = N.plants.filter(q => q !== p); if (N.sel === p.id) N.sel = null; }
  function status(N, p) {
    const S = SIM.species(p.sp);
    if (p.health <= 0) return { txt: 'Dead', lvl: 'bad' };
    if (p.cut) return { txt: `Rooting ${Math.round((p.root || 0) * 100)}%`, lvl: 'info' };
    const rootCap = 60 * SIM.potL(p);
    if (p.biomass > rootCap * 0.55) return { txt: 'Ready to transplant', lvl: 'good' };
    if (p.stage === 'seedling') return { txt: p.ageH < 72 ? 'Germinating' : `Seedling · day ${Math.floor(p.ageH / 24) + 1}`, lvl: 'info' };
    return { txt: `${p.motherId ? 'Rooted clone' : 'Young plant'} · day ${Math.floor((p.ageH - (p.motherId ? 24 * 21 : 0)) / 24) + 1}`, lvl: 'info' };
  }
  function advice(N) {
    const e = env(N, N.main ? N.main.hour : 12), out = [], cuts = N.plants.filter(p => p.cut && p.health > 0), seeds = N.plants.filter(p => !p.cut && p.health > 0);
    if (cuts.length && !(GI(N.tray) || {}).aero && e.rh < 80) out.push(['warn', 'Cuttings need humidity', 'Without roots, cuttings can only drink through their leaves. Put a dome on (or use a cloner) until they root.']);
    if (cuts.length && cuts.every(p => p.root > 0.85) && e.dome === 'on') out.push(['info', 'Start venting', 'Roots are showing. Open the dome vents a bit more each day so the clones harden to room air.']);
    if (seeds.some(p => p.ageH > 24 * 10) && e.dome === 'on') out.push(['warn', 'Dome on too long', 'Seedlings older than about a week want fresh air. Vent or remove the dome or they damp off.']);
    if (!N.light && N.plants.length) out.push(['info', 'Windowsill light', 'A windowsill gives only about 90 PPFD for part of the day. Seedlings stretch tall and thin reaching for it. A T5 or LED bar fixes that.']);
    if (N.tent && !N.light) out.push(['bad', 'Dark tent', 'The seedling tent blocks daylight. Add a seedling light.']);
    if (cuts.length && !N.mat && e.t < 23) out.push(['info', 'Warm the roots', 'Cuttings root fastest with a 24–26 °C root zone. A heat mat helps a lot.']);
    if (e.ppfd > 320 && cuts.length) out.push(['warn', 'Too bright for cuttings', 'Cuttings want gentle light (100–200 PPFD). Dim the bar.']);
    return out;
  }

  window.NURSERY = { GEAR, GI, get, create, link, step, env, buy, equip, sow, start, cut, canCut, cloneDays, transplant, move, remove, status, advice, cap, owns };
})();

/* Sex and breeding.
 * Cannabis is dioecious: a regular seed grows into a female (buds) or a male (pollen sacs), about half and half.
 * Feminized seeds are all female. Sex shows at the pre-flowers (week 3-6 from seed, or when flowering starts).
 * Males open their sacs a couple of weeks into flower and shed pollen; pollen drifts through the whole tent or
 * garden and seeds every female that is in flower. You can also collect a male's pollen and pollinate a chosen
 * female by hand. Seeds ripen in about five weeks and land in your seed vault, carrying genes from both parents.
 * A female sprayed with reversal spray grows male flowers too: its pollen gives feminized seeds.
 * Everything here is game mechanics; no real-world chemistry. */
(function () {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const DAY = 24;
  const mainOf = G => (G && G.main) || G;
  const sp = id => window.SIM ? SIM.species(id) : null;
  /* plants that have separate male and female individuals in real life:
     cannabis and hemp; hops (bought as female rhizomes, or grown from seed); spinach (males bolt first);
     papaya (female, male or hermaphrodite trees: the pheno roll decides); rambutan (seedlings are male or
     hermaphrodite; fruiting trees are grafted). Melons, cucumbers and squash carry male and female flowers on
     one plant, so they are not here. */
  function kind(S) {
    if (!S) return null;
    if (/hops/.test(S.id)) return 'hops';
    if (S.category === 'Cannabis') return 'canna';
    if (/spinach/.test(S.id)) return 'spinach';
    if (/papaya/.test(S.id)) return 'papaya';
    if (/rambutan/.test(S.id)) return 'rambutan';
    return null;
  }
  const dio = S => !!kind(S);
  const budKind = k => k === 'canna' || k === 'hops'; // flowers are the crop: pollen means seeded buds
  const fruitKind = k => k === 'papaya' || k === 'rambutan'; // fruit trees: males never fruit

  /* ---------- seeds you can buy or plant ---------- */
  function seedOpts(S) {
    const k = kind(S);
    if (k === 'canna' && S.wild) return [{ k: 'reg', name: 'Regular', cost: S.seedCost, txt: 'Wild seed is never feminized: about half grow into males, and a few females throw male flowers late.' }];
    if (k === 'canna') return [
      { k: 'reg', name: 'Regular', cost: S.seedCost, txt: 'About half grow into males. Needed for breeding.' },
      { k: 'fem', name: 'Feminized', cost: Math.ceil(S.seedCost * 1.5), txt: 'All female: every plant makes buds.' }
    ];
    if (k === 'hops') return [
      { k: 'rhizome', name: 'Female rhizome', cost: S.seedCost, txt: 'A cutting of a named female: true to type, always cones.', sex: 'f' },
      { k: 'reg', name: 'Seed', cost: Math.max(2, Math.round(S.seedCost * 0.4)), txt: 'Half grow into males. For breeding new hops.' }
    ];
    if (k === 'rambutan') return [
      { k: 'reg', name: 'Seed', cost: (S.raw || {}).cost || 3, raw: true, txt: `Sow it yourself: about half grow into male trees that never fruit. First flowers in about ${yrs(S.raw.days)}.` },
      { k: 'graft', name: 'Grafted tree', cost: S.seedCost, txt: 'A clone of a fruiting hermaphrodite tree. Flowers in about ' + yrs(S.photo.flowerAtDay) + '.', sex: 'h' }
    ];
    if (S.start && S.raw) { // long-lived crops: start it yourself (slow) or buy nursery stock (fast)
      const r = S.raw, what = S.bloom ? 'first flowers' : S.lifecycle === 'fruiting' ? 'first fruit' : S.lifecycle === 'leafy' ? 'first pick' : 'harvest';
      const base = S.lifecycle === 'fruiting' ? S.photo.flowerAtDay : S.lifecycle === 'leafy' ? S.photo.harvestFromDay : S.photo.minDays;
      return [
        { k: 'raw', name: r.kind === 'seed' ? 'Seed' : cap1(r.kind), cost: r.cost, raw: true, txt: `${r.note ? r.note + ' ' : ''}Starts from nothing: ${what} in about ${yrs(r.days)}.` },
        { k: 'stock', name: cap1(S.start), cost: S.seedCost, txt: `Nursery stock, already growing: ${what} in about ${yrs(base)}.` }
      ];
    }
    return null;
  }
  const cap1 = t => t.charAt(0).toUpperCase() + t.slice(1);
  const yrs = d => d >= 540 ? `${Math.round(d / 365 * 2) / 2} years` : d >= 70 ? `${Math.round(d / 30)} months` : `${Math.round(d)} days`;
  // does this planting start from a seed (or bare cutting) rather than nursery stock?
  function isRaw(G, S, seed) {
    if (!S.start) return true;
    if (bankEntry(G, seed)) return true;
    const o = (seedOpts(S) || []).find(x => x.k === seed);
    return !!(o && o.raw) || seed === 'raw';
  }
  function bank(G) { const M = mainOf(G); return (M.seeds = M.seeds || []); }
  function pollen(G) { const M = mainOf(G); const now = M.hour || 0; M.pollen = (M.pollen || []).filter(x => x.g > 0 && now - x.h < DAY * 120); return M.pollen; }
  function bankEntry(G, seed) { if (typeof seed !== 'string' || !/^bank:/.test(seed)) return null; const id = +seed.slice(5); return bank(G).find(e => e.id === id && e.n > 0) || null; }
  function seedCost(G, S, seed) {
    if (bankEntry(G, seed) || window.STRAINS && STRAINS.freeOf(G, S, seed)) return 0; // your own seed, or a friend's gift
    const o = seedOpts(S); if (!o) return S.seedCost;
    return (o.find(x => x.k === seed) || o[0]).cost;
  }

  /* ---------- sex at planting ---------- */
  function assign(G, p, S, seed) {
    const k = kind(S); if (!k) return;
    const e = bankEntry(G, seed), o = (seedOpts(S) || []).find(x => x.k === seed) || (k === 'hops' ? seedOpts(S)[0] : k === 'rambutan' ? seedOpts(S)[1] : null);
    const fem = e ? e.fem : seed === 'fem';
    if (k === 'papaya') { const n = (p.ph && p.ph.name) || ''; p.sex = /^Male/.test(n) ? 'm' : /^Female/.test(n) ? 'f' : 'h'; }
    else if (k === 'rambutan') p.sex = o && o.sex ? o.sex : Math.random() < 0.5 ? 'm' : 'h';
    else p.sex = fem ? 'f' : o && o.sex ? o.sex : (Math.random() < 0.5 ? 'm' : 'f');
    p.seedType = e ? 'bred' : fem ? 'fem' : o && o.sex ? o.k : 'reg';
    if (k === 'canna' && p.sex === 'f' && !e && S.wild && Math.random() < (S.wild.herm || 0)) p.hermAt = 0.35 + Math.random() * 0.3; // an unstable wild female: male flowers partway through bloom
    // canna pre-flowers show at the node axils: autos early, photoperiods from about week 4; the others show when they flower
    p.sexAt = k === 'canna' ? Math.round(DAY * (S.lifecycle === 'auto' ? 16 + Math.random() * 7 : 25 + Math.random() * 12)) : 1e9;
    if (o && o.sex && k !== 'canna') p.sexShown = true; // a named rhizome or a grafted tree: you know what you bought
    if (e) { inherit(p, S, e); e.n--; if (e.n <= 0) { const B = bank(G); B.splice(B.indexOf(e), 1); } }
  }
  const shows = p => !!p.sex && (p.sexShown || p.ageH >= (p.sexAt || 0) || p.stage === 'stretch' || p.stage === 'flower' || p.stage === 'fruit' || p.stage === 'bolt');

  /* ---------- male flower timeline: 0 pre-flowers .. 0.45 sacs open .. 1 spent ---------- */
  function maleProg(p, S) {
    const k = kind(S);
    if (k === 'spinach') return p.stage === 'bolt' ? clamp(0.3 + p.stageH / (DAY * 18), 0.3, 1.3) : 0;
    if (fruitKind(k)) return p.stage === 'flower' || p.stage === 'fruit' ? 0.62 + 0.18 * Math.sin(p.stageH / (DAY * 9)) : 0; // tree males flower in flushes, on and on
    if (p.stage === 'stretch') return clamp(p.stageH / (DAY * (S.photo.stretchDays || 14)), 0, 1) * 0.3;
    if (p.stage === 'flower') return 0.3 + p.stageH / (DAY * (S.photo.flowerDays || 60)) * 1.15;
    return 0;
  }
  // how much pollen a plant is shedding right now, 0..1
  function shedding(p, S) {
    if (p.health <= 0 || !dio(S)) return 0;
    const k = kind(S);
    if (!budKind(k)) { const fl = p.stage === 'flower' || p.stage === 'fruit' || p.stage === 'bolt'; return !fl ? 0 : p.sex === 'm' ? (k === 'spinach' ? clamp((maleProg(p, S) - 0.4) / 0.15, 0, 1) : 1) : p.sex === 'h' ? 0.5 : 0; }
    if (p.sex === 'm') { const m = maleProg(p, S); return m < 0.42 ? 0 : m < 0.55 ? (m - 0.42) / 0.13 : m < 0.95 ? 1 : m < 1.15 ? (1.15 - m) / 0.2 : 0; }
    if (p.stage !== 'flower') return 0;
    const t = p.stageH / (DAY * (S.photo.flowerDays || 60));
    const win = t > 0.22 && t < 0.75 ? 1 : 0;
    if (p.reversed) return win * clamp((t - 0.22) / 0.1, 0, 1) * 0.7;
    if (p.hermie) return win * 0.18;
    return 0;
  }
  // a female that can still take pollen: from late stretch to late flower
  function receptive(p, S) {
    if (p.health <= 0 || !dio(S) || p.sex === 'm') return false;
    const k = kind(S);
    if (fruitKind(k)) return p.sex === 'f' && p.stage === 'flower';
    if (k === 'spinach') return p.sex === 'f' && p.stage === 'bolt';
    if (p.stage === 'stretch') return p.stageH > DAY * 5;
    if (p.stage === 'flower') return p.stageH / (DAY * (S.photo.flowerDays || 60)) < 0.8;
    return false;
  }
  function phase(p, S) {
    if (!p.sex || !shows(p)) return null;
    if (p.sex === 'f') return p.reversed && p.stage === 'flower' ? 'rev' : 'f';
    if (p.sex === 'h') return 'h';
    if (!budKind(kind(S))) return maleProg(p, S) > 0 ? 'open' : 'pre';
    const m = maleProg(p, S);
    return m === 0 ? 'pre' : m < 0.42 ? 'sacs' : m < 1.05 ? 'open' : 'spent';
  }

  /* ---------- genetics: a snapshot of a parent, and a child that mixes two ---------- */
  function snap(p, S) {
    if (window.PHENO) PHENO.hidden(p, S); // fills ph.hid so vigour, size, resin and potency are inherited
    if (window.GENES && GENES.is(S)) GENES.attach(p, S); // cannabis: the real genome (genes.js)
    const ph = JSON.parse(JSON.stringify(p.ph || {})); delete ph.par;
    return { sp: p.sp, strain: (ph.cross && (ph.cross.line || ph.cross.name)) || S.name, name: window.PHENO ? PHENO.nameOf(p, S) : S.name, ph, gen: (ph.cross && ph.cross.gen) || 0, fem: p.sex !== 'm' };
  }
  const SKIP = new Set(['seed', 'drift', 'x', 'mut', 'rare', 'cross', 'name', 'traits', 'keeper', 'gn', 'par', 'coa']);
  function blend(a, b, fresh, rnd, depth) {
    if (b == null) return a;
    if (typeof a === 'number' && typeof b === 'number') {
      if (Number.isInteger(a) && Number.isInteger(b) && Math.abs(a) < 12 && Math.abs(b) < 12) return rnd() < 0.5 ? a : b; // levels (resin 0-3 and so on) come from one parent
      const v = a + (b - a) * rnd(), n = 1 + (rnd() - 0.5) * 0.1;
      return +(v * n).toFixed(4);
    }
    if (Array.isArray(a) || typeof a !== 'object' || a === null) return rnd() < 0.5 ? a : b;
    const out = {};
    for (const k of new Set(Object.keys(a).concat(Object.keys(b)))) {
      if (depth === 0 && SKIP.has(k)) continue;
      if (fresh && fresh[k] != null && rnd() < 0.1) { out[k] = fresh[k]; continue; } // now and then a trait from further back in the line shows up
      out[k] = k in a ? (k in b ? blend(a[k], b[k], fresh && fresh[k], rnd, depth + 1) : a[k]) : b[k];
    }
    return out;
  }
  function inherit(p, S, e) {
    if (!p.ph || !e.mom || !e.dad) return;
    if (!e.mom.ph || !e.dad.ph) { p.ph.cross = { name: e.line || e.name || `${e.mom.strain} × ${e.dad.strain}`, mom: e.mom.strain, dad: e.dad.strain, gen: e.gen || 1, line: e.line || null }; p.bred = e.id; return; } // very old seeds kept only the parent names
    if (window.GENES && GENES.is(S) && GENES.child(p, S, e)) return; // cannabis: Mendelian genes from both parents
    const fresh = p.ph, rnd = Math.random, mom = e.mom.ph, dad = e.dad.ph;
    const ph = blend(mom, dad, fresh, rnd, 0);
    // linked traits travel together from one parent (or, now and then, from further back in the line)
    for (const grp of [['aroma', 'name'], ['lean', 'leanTxt', 'leafW', 'stretch'], ['density', 'densTxt']]) {
      const q = rnd(), src = q < 0.45 ? mom : q < 0.9 ? dad : fresh;
      if (src[grp[0]] == null) continue;
      for (const k of grp) if (src[k] != null) ph[k] = JSON.parse(JSON.stringify(src[k]));
    }
    if (ph.hid && ph.hid.pot) for (const k of ['thc', 'cbd']) if (ph.hid.pot[k] != null) ph.hid.pot[k] = +(+ph.hid.pot[k]).toFixed(1);
    ph.seed = fresh.seed; ph.drift = fresh.drift; ph.x = fresh.x || 2; ph.mut = fresh.mut || [];
    ph.keeper = !!(mom.keeper && dad.keeper) || (!!(mom.keeper || dad.keeper) && rnd() < 0.4);
    const rr = [mom.rare, dad.rare].filter(Boolean); ph.rare = rr.length && rnd() < 0.5 ? rr[Math.floor(rnd() * rr.length)] : fresh.rare || null;
    if (ph.hid) { if (e.mom.strain !== e.dad.strain && e.gen <= 1) ph.hid.vig = +(ph.hid.vig * 1.05).toFixed(3); ph.hid.size = clamp(ph.hid.size, 0.6, 1.5); } // hybrid vigour in a first cross
    ph.traits = (ph.aroma && window.PHENO ? [`Aroma: ${(PHENO.TERP.find(t => t.k === ph.aroma[0]) || {}).note || ''}`] : []).concat([`Bred from ${e.mom.strain} × ${e.dad.strain}`]);
    ph.cross = { name: e.name, mom: e.mom.strain, dad: e.dad.strain, gen: e.gen };
    p.ph = ph; p.bred = e.id;
  }
  function crossName(a, b) {
    const s = x => x.strain.replace(/ Auto$/, '');
    if (s(a) !== s(b)) return `${s(a)} × ${s(b)}`;
    return a.name && b.name && a.name !== b.name && !/^Stud/.test(b.name) ? `${s(a)} (${a.name} × ${b.name})` : `${s(a)} (own seed)`;
  }

  /* ---------- the hourly tick: sex showing, pollen drifting through each space ---------- */
  function tickWorld(W, M) {
    if (!W || !W.plants || !W.plants.length) return;
    let src = null, amt = 0;
    for (const p of W.plants) {
      const S = sp(p.sp); if (!dio(S)) continue;
      if (p.hermAt && !p.hermie && p.stage === 'flower' && S.photo && p.stageH >= p.hermAt * DAY * (S.photo.flowerDays || 60)) {
        p.hermie = true; SIM.log(W, `${S.name} in ${W.outdoor ? 'garden spot' : W.nurs ? 'nursery cell' : 'site'} ${p.slot + 1} is throwing male flowers (bananas) among its buds: wild genetics, not your care. Its pollen will seed it and its neighbours. Pull it, or keep the seed.`, 'warn');
        if (SIM.tlEv) SIM.tlEv(W, p, 'Turned hermie', 'bad');
      }
      if (p.sex === 'h' || (p.sex && !budKind(kind(S)) && p.sexShown)) { const s0 = shedding(p, S); if (s0 > amt) { amt = s0; src = p; } if (p.sexShown) continue; }
      if (p.sex && !p.sexShown && shows(p)) {
        p.sexShown = true;
        const where = W.outdoor ? `garden spot ${p.slot + 1}` : W.nurs ? `nursery cell ${p.slot + 1}` : `site ${p.slot + 1}`;
        if (!budKind(kind(S))) SIM.log(W, `${S.name} in ${where} is ${p.sex === 'm' ? `a MALE: ${fruitKind(kind(S)) ? 'it will flower but never fruit' : 'tassels of pollen flowers, and it bolts early'}` : p.sex === 'h' ? 'a hermaphrodite: it pollinates itself' : `female${fruitKind(kind(S)) ? ': it needs pollen from a male or hermaphrodite to set a full crop' : ''}`}.`, p.sex === 'm' ? 'warn' : 'good');
        else if (p.sex === 'm') { SIM.log(W, `${S.name} in ${where} is a MALE: pollen sacs at the nodes. Cull it, move it away, or keep it for pollen. Once its sacs open (about ${S.lifecycle === 'auto' ? 2 : 3} weeks after flowering starts) it seeds every flowering female nearby.`, 'warn'); if (window.SIM && SIM.tlEv) SIM.tlEv(W, p, 'Showed male', 'bad'); }
        else { SIM.log(W, `${S.name} in ${where} is female: white pistils at the nodes.`, 'good'); if (window.SIM && SIM.tlEv) SIM.tlEv(W, p, 'Showed female', 'good'); }
      }
      const s = shedding(p, S); if (s > amt) { amt = s; src = p; }
    }
    if (!src || amt <= 0) return;
    // filters scrub smell, not pollen: a running fan spreads it further
    const air = W.outdoor ? 1.3 : (W.room && W.room.fan > 0.2 ? 1.25 : 1);
    const S0 = sp(src.sp);
    for (const p of W.plants) {
      const S = sp(p.sp); if (!receptive(p, S) || kind(S) !== kind(S0)) continue;
      const self = p === src;
      if (!budKind(kind(S))) { if (fruitKind(kind(S))) p.pollen = clamp((p.pollen || 0) + 0.006 * amt, 0, 1); else p.seeded = clamp((p.seeded || 0) + 0.004 * amt, 0, 1); continue; } // fruit trees: pollen sets fruit
      const k = 0.0045 * amt * air * (self ? 0.6 : 1);
      if (k <= 0) continue;
      if (!p.seeded) {
        p.pollH = M.hour; p.dad = snap(src, S0); p.dadFem = src.sex !== 'm';
        SIM.log(W, `${S.name} in ${W.outdoor ? 'garden spot' : 'site'} ${p.slot + 1} is being pollinated by ${self ? 'its own male flowers' : `the ${src.sex === 'm' ? 'male' : 'hermaphrodite'} in ${W.outdoor ? 'spot' : 'site'} ${src.slot + 1}`}. Its buds will fill with seeds.`, 'warn');
      }
      p.seeded = clamp((p.seeded || 0) + k, 0, 1);
    }
  }
  function tick(M) {
    tickWorld(M, M);
    if (M.garden) tickWorld(M.garden, M);
    if (M.nursery) tickWorld(M.nursery, M);
    if (window.GENES) GENES.tick(M); // lab results landing
    if (window.HUNT) HUNT.tick(M); // pheno hunt bench
    if (window.CROSS) CROSS.tick(M); // trial rows
  }

  /* ---------- actions ---------- */
  function canCollect(G, p) {
    const S = sp(p.sp); if (!dio(S) || p.health <= 0) return 'No pollen to collect.';
    if (shedding(p, S) <= 0.05) { const ph = phase(p, S); return ph === 'spent' ? 'The sacs are spent and dropping.' : p.sex === 'm' || p.reversed ? 'The pollen sacs have not opened yet.' : 'No male flowers on this plant.'; }
    if ((G.hour || mainOf(G).hour) - (p.pollCH || -999) < DAY * 2) return 'Collected recently: give the sacs two days to drop more.';
    return null;
  }
  function collect(G, p) {
    const why = canCollect(G, p); if (why) return why;
    const S = sp(p.sp), M = mainOf(G), P = pollen(G);
    const g = Math.max(2, Math.round((p.sex === 'm' ? 3 + p.biomass / 25 : 2 + p.biomass / 60) * shedding(p, S)));
    const sn = snap(p, S); sn.fem = p.sex !== 'm';
    let e = P.find(x => x.seed === p.id);
    if (e) { e.g += g; e.h = M.hour; } else { M.pollenUid = (M.pollenUid || 0) + 1; e = { id: M.pollenUid, seed: p.id, g, h: M.hour, src: sn, label: `${sn.fem ? '♀ Feminized pollen' : '♂ Pollen'} · ${sn.strain}` }; P.push(e); }
    p.pollCH = M.hour;
    SIM.log(G, `Collected ${g} doses of ${sn.fem ? 'feminized ' : ''}pollen from ${S.name}. Stored dry and cold, it keeps for a few months.`, 'good');
    if (SIM.tlEv) SIM.tlEv(G, p, 'Pollen collected', 'act');
    return e;
  }
  function canPollinate(G, p) {
    const S = sp(p.sp);
    if (!dio(S)) return 'This plant is not grown for seed.';
    if (p.sex === 'm') return 'Males give pollen; pollinate a female.';
    if (!receptive(p, S)) return fruitKind(kind(S)) ? (p.sex === 'h' ? 'Hermaphrodite flowers pollinate themselves.' : 'Wait for open female flowers.') : p.stage === 'flower' ? 'Too late: the pistils have closed up.' : 'Wait for the white pistils: from the end of the stretch to mid flower.';
    if (kind(S) === 'spinach') return 'Spinach is grown for leaves; let it go to seed on its own.';
    return null;
  }
  function pollinate(G, p, pid, whole) {
    const why = canPollinate(G, p); if (why) return why;
    const e = pollen(G).find(x => x.id === pid); if (!e) return 'No pollen.';
    const need = whole ? 3 : 1; if (e.g < need) return `Need ${need} doses.`;
    const S = sp(p.sp), M = mainOf(G);
    if (kind(sp(e.src.sp)) !== kind(S)) return `${e.src.strain} pollen can't pollinate ${S.name}.`;
    e.g -= need;
    if (fruitKind(kind(S))) { p.pollen = clamp((p.pollen || 0) + (whole ? 0.8 : 0.3), 0, 1); SIM.log(G, `${S.name}: hand-pollinated ${whole ? 'every open flower' : 'a few flowers'} with a brush.`, 'good'); return null; }
    if (!p.seeded || !p.dad) { p.pollH = M.hour; p.dad = e.src; p.dadFem = e.src.fem; }
    else if (whole) { p.dad = e.src; p.dadFem = e.src.fem; }
    p.seeded = clamp(Math.max(p.seeded || 0, whole ? 0.9 : 0.12) + (whole ? 0 : 0.05), 0, 1);
    p.handPoll = true;
    SIM.log(G, `${S.name}: brushed ${whole ? 'the whole plant' : 'one lower branch'} with ${e.src.fem ? 'feminized ' : ''}pollen from ${e.src.strain}. Seeds ripen in about five weeks; keep it flowering until then.`, 'good');
    if (SIM.tlEv) SIM.tlEv(G, p, whole ? 'Pollinated (whole plant)' : 'Pollinated (one branch)', 'act');
    return null;
  }
  const REV_COST = 28;
  function canReverse(G, p) {
    const S = sp(p.sp);
    if (kind(S) !== 'canna' || p.sex === 'm') return 'Only a cannabis female can be reversed.';
    if (!shows(p)) return 'Wait until it shows female pre-flowers.';
    if (p.reversed) return 'Already sprayed.';
    if (p.stage === 'flower' && p.stageH > DAY * 10) return 'Too late: spray before buds set, from late veg to the first days of flower.';
    if (p.stage !== 'veg' && p.stage !== 'stretch' && p.stage !== 'flower') return 'Too young.';
    if (mainOf(G).money < REV_COST) return `Costs $${REV_COST}.`;
    return null;
  }
  function reverse(G, p) {
    const why = canReverse(G, p); if (why) return why;
    const M = mainOf(G); M.money -= REV_COST; M.spent = (M.spent || 0) + REV_COST;
    p.reversed = true;
    SIM.log(G, `${sp(p.sp).name}: sprayed with reversal spray. It will grow male flowers among its buds; their pollen makes feminized seeds. It can seed other females in the same space.`, 'info');
    if (SIM.tlEv) SIM.tlEv(G, p, 'Reversal spray', 'act');
    return null;
  }
  // stud pollen you can buy: a curated list of famous photoperiod fathers
  function studs(M) {
    const L = (window.PLANTS || []).filter(s => s.category === 'Cannabis' && /^cannabis_photo/.test(s.id) && !/hops|hemp/.test(s.id) && (!window.STRAINS || !M || STRAINS.open(M, s)));
    return L.slice().sort((a, b) => (b.yield.price || 0) - (a.yield.price || 0)).slice(0, 10).map(s => ({ sp: s.id, name: s.name, cost: 30 + Math.round(s.seedCost * 2) }));
  }
  function buyPollen(G, spId) {
    const st = studs().find(x => x.sp === spId); if (!st) return 'Not sold.';
    const M = mainOf(G); if (M.money < st.cost) return 'Not enough money';
    const S = sp(spId);
    // a stud male the seller selected: roll his genes as if he had been grown out
    const tmp = { id: -1, sp: spId, sex: 'm', ageH: 0, stage: 'veg', stageH: 0, seed: Math.random() };
    if (window.PHENO) PHENO.assign(tmp, S);
    if (window.GENES && GENES.is(S)) { GENES.attach(tmp, S); tmp.ph.gn.tested = 1; } // the seller's gene card comes with the vial
    const sn = snap(tmp, S); sn.fem = false; sn.name = `Stud male #${Math.floor(tmp.seed * 900 + 100)}`;
    M.money -= st.cost; M.spent = (M.spent || 0) + st.cost;
    M.pollenUid = (M.pollenUid || 0) + 1;
    const e = { id: M.pollenUid, seed: 'stud' + M.pollenUid, g: 4, h: M.hour, src: sn, label: `♂ Pollen · ${S.name} (stud)` };
    pollen(G).push(e);
    SIM.log(G, `Bought a vial of ${S.name} stud pollen (4 doses).`, 'good');
    return e;
  }

  /* ---------- harvest: seeds out of seeded buds ---------- */
  function seedYield(G, p, grams) {
    if (!p.seeded || !p.dad) return null;
    const M = mainOf(G), age = (M.hour - (p.pollH || M.hour)) / DAY;
    const ripe = clamp((age - 18) / 17, 0, 1); // seeds need about five weeks to darken and harden
    const n = Math.round(p.seeded * Math.max(20, grams * 2.4) * (p.handPoll && p.seeded < 0.3 ? 0.8 : 1) * ripe);
    return { n, ripe, age };
  }
  function harvestSeeds(G, p, S, grams) {
    const y = seedYield(G, p, grams); if (!y || y.n < 1) return y;
    const mom = snap(p, S), dad = p.dad, M = mainOf(G);
    const fem = mom.fem && dad.fem;
    const gen = Math.max(mom.gen || 0, dad.gen || 0) + 1;
    M.seedUid = (M.seedUid || 0) + 1;
    const e = { id: M.seedUid, sp: p.sp, name: crossName(mom, dad), mom, dad, n: y.n, fem, gen, h: M.hour };
    if (p.ph && p.ph.cross && p.ph.cross.line && mom.strain === dad.strain) e.line = p.ph.cross.line; // your named line, kept pure
    bank(G).unshift(e);
    SIM.log(G, `Seeds: ${y.n} ${fem ? 'feminized ' : ''}seeds of ${e.name} (F${gen}) went into your seed vault. Plant them from the seed list.`, 'good');
    return Object.assign({ entry: e }, y);
  }

  /* ---------- text ---------- */
  function sexLabel(p, S) {
    if (!dio(S) || !p.sex) return null;
    if (!shows(p)) return { k: '?', txt: p.seedType === 'fem' ? 'Female (feminized)' : 'Sex not showing yet', tone: '' };
    const ph = phase(p, S);
    if (p.sex === 'h') return { k: '⚥', txt: 'Hermaphrodite', tone: 'good' };
    if (p.sex === 'm' && !budKind(kind(S))) return { k: '♂', txt: fruitKind(kind(S)) ? 'Male · no fruit' : 'Male · bolts early', tone: 'bad' };
    if (p.sex === 'm') return { k: '♂', txt: ph === 'open' ? 'Male · shedding pollen' : ph === 'spent' ? 'Male · spent' : ph === 'sacs' ? 'Male · sacs forming' : 'Male', tone: 'bad' };
    return { k: '♀', txt: p.reversed ? 'Female · reversed' : p.seeded > 0.02 ? `Female · ${p.seeded > 0.6 ? 'seeded' : 'some seeds'}` : 'Female', tone: p.seeded > 0.02 ? 'warn' : 'good' };
  }
  function diag(G, p, S, add) {
    if (!dio(S) || !p.sex) return;
    if (!budKind(kind(S))) {
      if (!shows(p)) return;
      if (p.sex === 'm') add(fruitKind(kind(S)) ? 'warn' : 'info', fruitKind(kind(S)) ? 'Male tree' : 'Male spinach', fruitKind(kind(S)) ? 'Long sprays of male flowers and no fruit, ever. Keep it as a pollen source for female trees, or replace it.' : 'Males bolt first and make fewer leaves. Pick it now.');
      if (p.sex === 'f' && fruitKind(kind(S)) && p.stage === 'flower') add('info', 'Female tree', 'Fruit sets well only with pollen from a male or hermaphrodite nearby, or by hand.');
      return;
    }
    if (!shows(p)) { if (p.seedType !== 'fem' && p.stage !== 'seedling') add('info', 'Sex not showing yet', `Regular seed: it could be male or female. Check the nodes for pre-flowers from about week ${S.lifecycle === 'auto' ? 3 : 4}.`); return; }
    const ph = phase(p, S);
    if (p.sex === 'm') {
      if (ph === 'pre' || ph === 'sacs') add('warn', 'Male plant', 'Small balls on short stalks at the nodes: pollen sacs. Pull it, move it away from flowering females, or keep it to collect pollen when the sacs open.');
      if (ph === 'open') add('bad', 'Male shedding pollen', 'Sacs are open and dropping pollen. Every flowering female in this space is getting seeded. Collect the pollen, then pull it.');
      if (ph === 'spent') add('info', 'Spent male', 'The flowers are finished. Pull it to free the site.');
      return;
    }
    if (p.reversed && p.stage === 'flower') add('info', 'Reversed female', 'Male flowers among the buds. Collect its feminized pollen once the sacs open.');
    if (p.seeded > 0.02) { const y = seedYield(G, p, p.yieldMass || 10), d = Math.max(0, Math.ceil(35 - y.age)); add(p.handPoll ? 'info' : 'warn', p.handPoll ? 'Pollinated' : 'Seeded by stray pollen', `${Math.round(p.seeded * 100)}% of flowers are making seeds.${d > 0 ? ` Seeds need about ${d} more days to ripen.` : ' Seeds are ripe.'} Seeded buds yield and sell less.`); }
  }

  window.BREED = { crossName, isRaw, kind, budKind, fruitKind, dio, seedOpts, seedCost, bank, pollen, bankEntry, assign, shows, maleProg, shedding, receptive, phase, snap, inherit, tick, canCollect, collect, canPollinate, pollinate, canReverse, reverse, REV_COST, studs, buyPollen, seedYield, harvestSeeds, sexLabel, diag };
})();

/* Pheno hunt bench: sow up to 100 cannabis seeds (bought packs, or your own from the seed vault) in plugs
 * on a rack. A batch can mix up to six strains; each extra strain adds a rising mixing fee. They grow on their own for four weeks with no care from you. The bench shows only what four
 * weeks of veg can show a real grower: vigour, size, frame, leaf shape, mutations, sex, a stem-rub hint of
 * the nose and any purple in the stems. Aroma, bud colour, frost and potency still need a real grow-out,
 * so the bench saves the boring culling, not the payoff: keep the few that stand out and flower them. */
(function () {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const DAY = 24, DAYS = 28, HOLD = 14, BENCH_COST = 200, PLUG = 0.5, TEST = 6;
  const SIZES = [5, 10, 25, 50, 100], PACK = { 5: 5, 10: 8, 25: 18, 50: 32, 100: 55 }; // pack price in single seeds: bulk is cheaper per seed
  const CAP = 100, MAX_LOTS = 6, MIX = 25; // the bench holds 100 plugs; each extra strain costs more than the last to label, zone and keep apart
  const sp = id => SIM.species(id);
  const get = M => (M.hunt = M.hunt || { bench: 0, cur: null, done: 0 });
  /* ---------- the finds shelf (v1.46): keepers live here, off the nursery tray, until they are planted out ----------
     They idle in small pots (no ageing, no care), so a full tray or a missed deadline can't lose them. */
  const SHELF = 24, AUTO = 3;
  const tagOf = (id, i) => `#${id > 1 ? id + '-' : ''}${i + 1}`; // #12 in the first hunt, #2-12 in the second
  function shelf(M) {
    const H = get(M);
    if (!H.shelf) { // older saves: keepers sat unmarked among the nursery starts, and could damp off under a sealed dome
      H.shelf = [];
      const N = M.nursery, old = N && N.plants ? N.plants.filter(p => p.hunt && !p.cut) : [];
      if (old.length) {
        N.plants = N.plants.filter(p => !old.includes(p));
        for (const p of old) { if (p.health < 60) p.health = 100; delete p.damp; delete p.dampLog; delete p.readyLog; p.tag = tagOf(p.hunt.id, p.hunt.i); H.shelf.push(p); }
        H.unseen = old.length;
      }
    }
    return H.shelf;
  }
  const find = (M, id) => shelf(M).find(p => p.id === id);
  function drop(M, p) { const H = get(M); H.shelf = shelf(M).filter(q => q !== p); }
  const packPrice = (S, n, fem) => Math.round(S.seedCost * (fem ? 1.5 : 1) * (PACK[n] || n));
  const cost = (S, n, fem, vault) => (vault ? 0 : packPrice(S, n, fem)) + Math.round(n * PLUG);
  // mixing fee: 2nd strain +$25, 3rd +$50, 4th +$75 ... (separate drip zones, tags and sorting)
  const mixFee = k => { let f = 0; for (let j = 2; j <= k; j++) f += MIX * (j - 1); return f; };
  const nextMix = k => k >= 1 ? MIX * k : 0; // what adding one more strain would add
  const lotsOf = o => o.lots ? o.lots : o.sp ? [{ sp: o.sp, n: o.n, fem: o.fem, vault: o.vault }] : [];
  const lotKey = l => l.vault ? 'v' + l.vault : l.sp + (l.fem ? ':f' : ':r');
  function batchCost(lots) { let c = 0; for (const l of lots) { const S = sp(l.sp); if (S) c += cost(S, l.n, l.fem, l.vault); } return c + mixFee(lots.length); }
  function buyBench(M) {
    const H = get(M); if (H.bench) return 'You already have a bench.';
    if (M.money < BENCH_COST) return 'Not enough money';
    M.money -= BENCH_COST; M.spent = (M.spent || 0) + BENCH_COST; H.bench = 1;
    SIM.log(M, 'Set up a pheno hunt bench: a rack of 100 plugs under a cheap light, on a timer and a drip line.', 'good');
    return null;
  }
  function strains() { return (window.PLANTS || []).filter(s => window.GENES && GENES.is(s) && !/hemp/.test(s.id)); }
  function canStart(M, o) {
    const H = get(M); if (!H.bench) return 'Set up a bench first.';
    if (H.cur) return 'A hunt is already on the bench.';
    const lots = lotsOf(o); if (!lots.length) return 'Pick some seeds first.';
    if (lots.length > MAX_LOTS) return `The bench takes up to ${MAX_LOTS} strains at once.`;
    const keys = new Set(); let tot = 0;
    for (const l of lots) {
      const S = sp(l.sp); if (!S || !GENES.is(S)) return 'Pick a cannabis strain.';
      if (!SIZES.includes(l.n)) return 'Pick a pack size.';
      if (keys.has(lotKey(l))) return `${S.name} is in the batch twice.`; keys.add(lotKey(l));
      if (l.vault) { const e = BREED.bank(M).find(x => x.id === l.vault); if (!e || e.sp !== S.id) return 'Seed not found.'; if (e.n < l.n) return `Only ${e.n} seeds of that cross.`; }
      tot += l.n;
    }
    if (tot > CAP) return `The bench holds ${CAP} plugs: this batch is ${tot}.`;
    if (M.money < batchCost(lots)) return 'Not enough money';
    return null;
  }
  function start(M, o) {
    const why = canStart(M, o); if (why) return why;
    const H = get(M), lots = lotsOf(o), c = batchCost(lots);
    M.money -= c; M.spent = (M.spent || 0) + c;
    const list = [], L = [];
    lots.forEach((l, li) => {
      const S = sp(l.sp); let e = null;
      if (l.vault) {
        const B = BREED.bank(M); e = B.find(x => x.id === l.vault);
        const mg = e.mom.ph.gn || GENES.attach({ ph: e.mom.ph, seed: e.mom.ph.seed || 0.31, id: -11 }, S), dg = e.dad.ph.gn || GENES.attach({ ph: e.dad.ph, seed: e.dad.ph.seed || 0.67, id: -12 }, sp(e.dad.sp) || S);
        for (let i = 0; i < l.n; i++) list.push({ l: li, s: Math.random(), sex: e.fem ? 'f' : Math.random() < 0.5 ? 'm' : 'f', gn: GENES.cross(mg, dg), up: Math.random() < 0.9 });
        e = JSON.parse(JSON.stringify(e)); const left = B.find(x => x.id === l.vault); left.n -= l.n; if (left.n <= 0) B.splice(B.indexOf(left), 1);
      } else for (let i = 0; i < l.n; i++) list.push({ l: li, s: Math.random(), sex: l.fem ? 'f' : Math.random() < 0.5 ? 'm' : 'f', up: Math.random() < (l.fem ? 0.9 : 0.93) });
      L.push({ sp: S.id, n: l.n, fem: !!(l.fem || (e && e.fem)), e: e ? { id: e.id, name: e.name, mom: e.mom, dad: e.dad, gen: e.gen, fem: e.fem, line: e.line } : null, name: e ? e.name : S.name });
    });
    const n = list.length, one = L.length === 1;
    H.uid = (H.uid || 0) + 1;
    H.cur = { id: H.uid, v: 3, n, h0: M.hour || 0, list, lots: L, sp: L[0].sp, fem: L.every(x => x.fem), e: one ? L[0].e : null, name: one ? L[0].name : `${L.length}-strain mix` };
    SIM.log(M, `Pheno hunt: sowed ${n} seeds in plugs on the bench (${L.map(x => `${x.n} ${x.name}`).join(', ')}${one ? '' : `, mixing fee $${mixFee(L.length)}`}). In ${DAYS} days you can pick the ones worth growing out.`, 'good');
    return H.cur;
  }
  // which lot a seedling came from (old saves had one strain per hunt)
  const lotAt = (C, x) => (C.lots && C.lots[x.l || 0]) || { sp: C.sp, n: C.n, fem: C.fem, e: C.e, name: C.name };
  /* ---------- the seedlings: rebuilt from their seed (and stored genes) whenever they are looked at ---------- */
  const cache = new Map();
  function model(M, i) {
    const H = get(M), C = H.cur; if (!C) return null;
    const key = C.id + ':' + i; if (cache.has(key)) return cache.get(key);
    const x = C.list[i], Lt = lotAt(C, x), S = sp(Lt.sp);
    const p = { id: -(7000 + C.id * 200 + i), sp: Lt.sp, seed: x.s, ageH: DAY * DAYS, stage: 'veg', stageH: DAY * 18, health: 100, biomass: 2, nodes: 5, sex: x.sex }; if (!C.v) p.od = 1; if ((C.v || 0) < 3) p.ov = 1; // sown before v1.77: same seedlings as before
    PHENO.assign(p, S);
    if (x.gn) { p.ph.gn = JSON.parse(JSON.stringify(x.gn)); GENES.express(p, S); const E = Lt.e; if (E) { p.ph.par = { mom: GENES.sumOf(E.mom.ph, E.mom.strain, E.mom.name, true), dad: GENES.sumOf(E.dad.ph, E.dad.strain, E.dad.name, E.dad.fem) }; p.ph.cross = { name: E.line || E.name, mom: E.mom.strain, dad: E.dad.strain, gen: E.gen, line: E.line || null }; p.ph.drift = 'high'; } }
    else GENES.attach(p, S);
    if (x.t) p.ph.gn.tested = 1;
    cache.set(key, p); return p;
  }
  const hash = (s, k) => { let h = Math.imul((Math.floor(s * 4294967295) | 0) ^ (k * 2654435761), 2246822519); h ^= h >>> 15; h = Math.imul(h, 3266489917); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  const VIS_MUT = { freak: 'Freak leaves', webbed: 'Webbed leaves', mono: 'Single-blade leaves', whorled: 'Three branches a node', dwarf: 'Dwarf', albino: 'White sectors', variegated: 'Marbled leaves', twin: 'Twin stems', giant: 'Giant thick leaves' };
  // what a grower can see on day d (0..28+) of the hunt
  function look(M, i) {
    const C = get(M).cur, x = C.list[i];
    if (!x.up) return { i, l: x.l || 0, dead: true, moved: !!x.moved, tier: 'none' };
    const Lt = lotAt(C, x), p = model(M, i), h = PHENO.hidden(p, sp(Lt.sp)), ph = p.ph, d = ((M.hour || 0) - C.h0) / DAY;
    const o = { i, l: x.l || 0, strain: Lt.name, keep: !!x.k, tested: !!x.t, sex: null, vig: null, size: null, notes: [], tier: 'avg' };
    if (d >= 10) o.vig = h.vig;
    if (d >= 18) {
      o.size = h.size;
      o.notes.push(ph.lean === 's' ? 'narrow leaves' : ph.lean === 'i' ? 'broad leaves' : 'medium leaves');
      const f = ph.form || {}; if (f.lw < 0.37) o.notes.push('needle leaflets'); if (f.lw > 1.85) o.notes.push('paddle leaflets');
      for (const k of ph.mut || []) if (VIS_MUT[k]) o.notes.push(VIS_MUT[k]);
      if (ph.rare === 'champion') o.notes.push('★ Champion: outgrows every sibling');
    }
    if (d >= DAYS - 2) {
      o.sex = lotAt(C, x).fem ? 'f' : x.sex;
      const pur = ph.colour === 'purple' || ph.colour === 'black';
      if ((pur && hash(x.s, 3) < 0.65) || (!pur && hash(x.s, 4) < 0.06)) o.notes.push('purple in the stems');
      const r = hash(x.s, 5), a = r < 0.65 ? ph.aroma[0] : r < 0.9 ? ph.aroma[1] : GENES.TERP_DOM[Math.floor(hash(x.s, 6) * 10)];
      o.rub = ((PHENO.TERP.find(t => t.k === a) || {}).name || a).toLowerCase();
    }
    if (x.t) { o.chemo = GENES.chemo(ph.gn).name; o.carry = GENES.carriers(ph.gn); }
    return o;
  }
  function looks(M) {
    const C = get(M).cur; if (!C) return [];
    const L = C.list.map((_, i) => look(M, i)), live = L.filter(o => !o.dead), d = ((M.hour || 0) - C.h0) / DAY;
    if (d < 10) return L;
    const sc = o => (o.vig || 1) * 0.6 + (o.size || 1) * 0.4 + (o.notes.some(n => /Champion/.test(n)) ? 0.2 : 0);
    const ss = live.map(sc).sort((a, b) => b - a), at = f => ss[Math.min(ss.length - 1, Math.max(0, Math.round(ss.length * f) - 1))] || 1;
    const cut = at(0.03), hi = at(0.25), lo = at(0.8); // tiers are relative to this batch, like a real hunt
    for (const o of live) {
      const s = sc(o), odd = o.notes.some(n => Object.values(VIS_MUT).includes(n) || /needle|paddle/.test(n));
      o.score = s;
      o.tier = o.notes.some(n => /Champion/.test(n)) || (d >= 18 && s >= cut && s > 1.04) ? 'special' : odd ? 'strange' : s >= hi ? 'strong' : s < lo ? 'weak' : 'avg';
    }
    return L;
  }
  const TIERS = [['special', 'Special'], ['strong', 'Strong'], ['strange', 'Strange'], ['avg', 'Average'], ['weak', 'Weak']];
  function summary(M) {
    const L = looks(M), c = {}; for (const o of L) if (!o.dead) c[o.tier] = (c[o.tier] || 0) + 1;
    const C = get(M).cur, lots = (C && C.lots && C.lots.length > 1) ? C.lots.map((lt, li) => { const g = L.filter(o => !o.dead && o.l === li); return { name: lt.name, n: lt.n, up: g.length + L.filter(o => o.moved && o.l === li).length, special: g.filter(o => o.tier === 'special').length, strong: g.filter(o => o.tier === 'strong').length }; }) : null;
    return { counts: c, lots, dead: L.filter(o => o.dead && !o.moved).length, moved: L.filter(o => o.moved).length, text: TIERS.filter(([k]) => c[k]).map(([k, n]) => `${c[k]} ${n.toLowerCase()}`).join(' · ') };
  }
  const dayOf = M => { const C = get(M).cur; return C ? ((M.hour || 0) - C.h0) / DAY : 0; };
  const ready = M => dayOf(M) >= DAYS;
  function toggle(M, i) { const C = get(M).cur; if (!C || !C.list[i] || !C.list[i].up) return 'Nothing there.'; if (!ready(M)) return `Wait until day ${DAYS}: sex and structure aren't clear yet.`; C.list[i].k = !C.list[i].k; return null; }
  function test(M, i) {
    const C = get(M).cur; if (!C || !C.list[i] || !C.list[i].up) return 'Nothing there.';
    if (C.list[i].t) return 'Already tested.';
    if (dayOf(M) < 10) return 'Too small for a leaf punch.';
    if (M.money < TEST) return `Costs $${TEST}.`;
    M.money -= TEST; M.spent = (M.spent || 0) + TEST; C.list[i].t = 1; const p = model(M, i); if (p) p.ph.gn.tested = 1;
    return null;
  }
  // move the keepers into nursery cells as real plants (four weeks old, in veg)
  function move(M) {
    const C = get(M).cur; if (!C) return 'No hunt on the bench.';
    if (!ready(M)) return `Wait until day ${DAYS}.`;
    const keep = C.list.map((x, i) => [x, i]).filter(([x]) => x.k && x.up);
    if (!keep.length) return 'Tap the seedlings you want to keep first.';
    const free = SHELF - shelf(M).length;
    if (free < keep.length) return `The finds shelf has room for ${Math.max(0, free)} more: plant some out or discard some first.`;
    const moved = store(M, keep);
    SIM.log(M, `Pheno hunt: ${moved.length} keeper${moved.length > 1 ? 's' : ''} of ${C.name} (${moved.map(p => p.tag).join(', ')}) moved to your finds shelf in the Nursery. Transplant them into the tent or garden to see aroma, colour, frost and potency.`, 'good');
    return moved;
  }
  // turn bench seedlings into real plants on the finds shelf
  function store(M, keep) {
    const C = get(M).cur, L = looks(M), moved = [];
    for (const [x, i] of keep) {
      const Lt = lotAt(C, x), S = sp(Lt.sp), o = L[i];
      const p = NURSERY.start(M, Lt.sp); // the seed was paid for in the pack
      const m = model(M, i), h = PHENO.hidden(m, S);
      p.seed = x.s; p.ph = JSON.parse(JSON.stringify(m.ph)); p.sex = Lt.fem ? 'f' : x.sex; p.seedType = Lt.e ? 'bred' : Lt.fem ? 'fem' : 'reg'; p.sexAt = DAY * 25; p.sexShown = true;
      if (Lt.e) p.bred = Lt.e.id;
      delete p.germ; delete p.germH; delete p.hLeft;
      const v = h.vig || 1, z = h.size || 1;
      p.stage = 'veg'; p.ageH = DAY * DAYS; p.stageH = DAY * 18;
      p.biomass = +(1.4 * v * v * z).toFixed(2); p.leaf = +(p.biomass * 0.6).toFixed(2); p.height = +(8 * v * z * (p.ph.lean === 's' ? 1.15 : p.ph.lean === 'i' ? 0.88 : 1)).toFixed(1);
      p.baseH = p.height; p.natH = p.height; p.nodes = Math.max(3, Math.round(4.5 * v)); p.nodeProg = p.nodes;
      p.hunt = { id: C.id, i }; p.tag = tagOf(C.id, i); p.find = { tier: o.tier, notes: o.notes.slice(0, 3), rub: o.rub || null };
      x.k = false; x.up = false; x.moved = 1;
      shelf(M).push(p); moved.push(p);
    }
    return moved;
  }
  function end(M, why) {
    const H = get(M), C = H.cur; if (!C) return [];
    // nothing worth keeping is thrown away: ticked seedlings are always saved, and if time ran out unattended so are the best few
    let keep = C.list.map((x, i) => [x, i]).filter(([x]) => x.k && x.up);
    const auto = why && !keep.length && !C.list.some(x => x.moved);
    if (auto) keep = looks(M).filter(o => !o.dead).sort((a, b) => (b.sex === 'f') - (a.sex === 'f') || (b.score || 0) - (a.score || 0)).slice(0, AUTO).map(o => [C.list[o.i], o.i]);
    const saved = keep.length ? store(M, keep) : [];
    if (saved.length && why) H.unseen = (H.unseen || 0) + saved.length;
    const left = C.list.filter(x => x.up).length;
    H.cur = null; H.done = (H.done || 0) + 1; for (const k of [...cache.keys()]) if (k.startsWith(C.id + ':')) cache.delete(k);
    SIM.log(M, `Pheno hunt of ${C.name} closed${why ? ` (${why})` : ''}: ${saved.length ? `${auto ? 'the best ' : ''}${saved.length} (${saved.map(p => p.tag).join(', ')}) saved to your finds shelf in the Nursery, ` : ''}${left} seedling${left === 1 ? '' : 's'} culled.`, saved.length ? 'good' : 'info');
    return saved;
  }
  function tick(M) {
    const H = M.hunt; if (!H) return;
    shelf(M); if (!H.cur) return;
    const d = dayOf(M);
    if (d >= DAYS && !H.cur.told) { H.cur.told = 1; SIM.log(M, `Pheno hunt of ${H.cur.name} is ready: open the bench in the Nursery and pick your keepers. The bench holds them for ${HOLD} days, then saves your picks (or the best ${AUTO}).`, 'good'); }
    if (d >= DAYS + HOLD) end(M, 'the plugs got root-bound');
  }
  window.HUNT = { DAYS, HOLD, SHELF, AUTO, tagOf, shelf, find, drop, BENCH_COST, TEST, SIZES, CAP, MAX_LOTS, MIX, get, packPrice, cost, mixFee, nextMix, batchCost, lotKey, lotAt, buyBench, strains, canStart, start, model, look, looks, summary, TIERS, dayOf, ready, toggle, test, move, end, tick };
})();

/* Mother and father room: a small, self-managing room that keeps chosen plants in veg forever.
   Each slot holds a rooted cutting of the plant you keep. The room waters, feeds and trims it.
   Mothers give cuttings into the nursery tray and (cannabis) feminized pollen.
   Fathers never pollinate anything on their own: the room flowers a cutting of him in a sealed
   box when you ask, and you collect the pollen. */
(function () {
  const DAY = 24;
  const TIERS = [
    { n: 2, cost: 350, name: 'Mother cabinet', desc: 'A sealed veg cabinet for two keepers.' },
    { n: 4, cost: 700, name: 'Mother room', desc: 'Four sites on auto-feed and timers.' },
    { n: 8, cost: 1500, name: 'Mother and father suite', desc: 'Eight sites, with a sealed pollen box for fathers.' }
  ];
  const UPKEEP = 0.6, CUT_CD = 3, POLL_CD = 10, FEM_DAYS = 21, FEM_DOSES = 3, DAD_DOSES = 4;
  const sp = id => SIM.species(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function get(M) { if (!M.mroom) M.mroom = { tier: -1, slots: [], uid: 0 }; return M.mroom; }
  function tier(M) { const R = get(M); return R.tier >= 0 ? TIERS[R.tier] : null; }
  function cap(M) { const t = tier(M); return t ? t.n : 0; }
  function nextTier(M) { return TIERS[get(M).tier + 1] || null; }
  function upgradeCost(M) { const nx = nextTier(M), t = tier(M); return nx ? nx.cost - (t ? t.cost : 0) : 0; }
  function buy(M) {
    const nx = nextTier(M); if (!nx) return 'Already the biggest room.';
    const c = upgradeCost(M); if (M.money < c) return `Costs ${'$' + c}.`;
    M.money -= c; M.spent = (M.spent || 0) + c; get(M).tier++;
    SIM.log(M, `${nx.name} set up: ${nx.n} sites that look after themselves.`, 'good');
    return null;
  }
  const role = p => p.sex === 'm' ? 'father' : 'mother';
  function canKeep(M, p) {
    const S = sp(p.sp);
    if (!tier(M)) return 'Set up a mother room first (Nursery).';
    if (p.health <= 20) return 'Too weak to keep.';
    if (!NURSERY.cloneDays(S)) return `${S.name} doesn't grow well from cuttings.`;
    if (BREED.dio(S) && !p.sexShown) return 'Wait until its sex shows.';
    if (p.cut || p.stage === 'seedling' || p.biomass < 6) return 'Too small: let it grow a few more nodes.';
    if (get(M).slots.some(s => s.from === p.id)) return 'Already kept in the mother room.';
    if (get(M).slots.length >= cap(M)) return 'Every site is taken. Remove one or upgrade the room.';
    return null;
  }
  // a cleaned-up copy of the plant: young, healthy, in veg, no flowers or seeds
  function model(M, p, id) {
    const q = JSON.parse(JSON.stringify(p));
    for (const k of Object.keys(q)) if (k !== 'ph' && k !== 'rz' && JSON.stringify(q[k] || 0).length > 1500) delete q[k];
    const h = clamp(p.natH || p.height || 30, 28, 55);
    Object.assign(q, { id, slot: 0, stage: 'veg', stageH: DAY * 30, height: h, baseH: h, natH: h, hLeft: 0, health: 100, seeded: 0, pollen: 0, dad: null, handPoll: 0, bred: 0, sexShown: true, yieldMass: 0, pests: null, pestDmg: 0, mold: 0, pm: 0, rootRot: 0, recoverH: 0, cut: false, nurs: 0, germ: 1, dead: false });
    if (q.stress) for (const k in q.stress) q.stress[k] = 0;
    if (q.st) for (const k in q.st) if (typeof q.st[k] === 'number') q.st[k] = 1;
    delete q.hx; q.lit = false; q.ppfd = 0; q.leafT = null; q.wetH = 0; q.tipburn = 0; q.sym = null; q.dmg = 0; q.burnt = 0;
    q.biomass = Math.max(q.biomass || 0, 40); q.leaf = Math.max(q.leaf || 0, 20); q.nodes = Math.max(q.nodes || 0, 8); q.ageH = Math.max(q.ageH || 0, DAY * 40);
    return q;
  }
  const nm = (p, S) => { const n = window.PHENO ? PHENO.nameOf(p, S) : S.name; const m = n.match(/Pheno #(\w+)/); return m ? S.name + " #" + m[1] : n; };
  function keep(M, W, p) {
    const why = canKeep(M, p); if (why) return why;
    const R = get(M), S = sp(p.sp), id = 'mr' + (++R.uid), fl = p.stage === 'flower' || p.stage === 'stretch' || p.stage === 'fruit' || p.stage === 'bolt';
    const days = NURSERY.cloneDays(S) + 7 + (fl ? 14 : 0); // root, grow to size; a flowering plant re-vegs first
    const s = { id, from: p.id, sp: p.sp, role: role(p), name: nm(p, S), at: M.hour, readyH: M.hour + days * DAY, cutH: -1e9, pollH: -1e9, femAt: null, pl: model(M, p, id) };
    R.slots.push(s);
    p.biomass = Math.max(1, p.biomass - 0.5); p.recoverH = Math.max(p.recoverH || 0, 12);
    SIM.log(M, `Mother room: a cutting of ${S.name} is rooting as a ${s.role}. Ready in about ${days} days${fl ? ' (it has to re-veg first)' : ''}.`, 'good');
    return s;
  }
  const ready = (M, s) => M.hour >= s.readyH;
  const daysTo = (M, h) => Math.max(1, Math.ceil((h - M.hour) / DAY));
  function canCut(M, s) {
    if (!ready(M, s)) return `Rooting: ready in ${daysTo(M, s.readyH)} day${daysTo(M, s.readyH) > 1 ? 's' : ''}.`;
    if (M.hour - s.cutH < CUT_CD * DAY) return `Regrowing tips: next cutting in ${daysTo(M, s.cutH + CUT_CD * DAY)} day${daysTo(M, s.cutH + CUT_CD * DAY) > 1 ? 's' : ''}.`;
    return null;
  }
  function cut(M, i) {
    const s = get(M).slots[i]; if (!s) return 'Not found';
    const why = canCut(M, s); if (why) return why;
    const keepB = { biomass: s.pl.biomass, leaf: s.pl.leaf, recoverH: 0 };
    const r = NURSERY.cut(M, M, s.pl);
    Object.assign(s.pl, keepB);
    if (typeof r === 'string') return r;
    r.fromMom = s.id; s.cutH = M.hour;
    return r;
  }
  function canFem(M, s) {
    if (s.role !== 'mother' || BREED.kind(sp(s.sp)) !== 'canna') return 'Only cannabis mothers.';
    if (!ready(M, s)) return 'Still rooting.';
    if (s.femAt) return `Making pollen: ready in ${daysTo(M, s.femAt)} days.`;
    if (M.money < BREED.REV_COST) return `Costs $${BREED.REV_COST}.`;
    return null;
  }
  function fem(M, i) {
    const s = get(M).slots[i]; if (!s) return 'Not found';
    const why = canFem(M, s); if (why) return why;
    M.money -= BREED.REV_COST; M.spent = (M.spent || 0) + BREED.REV_COST; s.femAt = M.hour + FEM_DAYS * DAY;
    SIM.log(M, `Mother room: a cutting of ${s.name} is flowering in the sealed box with reversal spray. Feminized pollen in about ${FEM_DAYS} days.`, 'info');
    return null;
  }
  function canPoll(M, s) {
    if (s.role !== 'father') return 'Only fathers.';
    if (!ready(M, s)) return 'Still rooting.';
    if (M.hour - s.pollH < POLL_CD * DAY) return `Next batch in ${daysTo(M, s.pollH + POLL_CD * DAY)} days.`;
    return null;
  }
  function addPollen(M, s, g, femP) {
    const S = sp(s.sp), P = BREED.pollen(M), sn = BREED.snap(s.pl, S); sn.fem = femP;
    const key = s.id + (femP ? 'f' : 'm');
    let e = P.find(x => x.seed === key);
    if (e) { e.g += g; e.h = M.hour; } else { M.pollenUid = (M.pollenUid || 0) + 1; e = { id: M.pollenUid, seed: key, g, h: M.hour, src: sn, label: `${femP ? '♀ Feminized pollen' : '♂ Pollen'} · ${sn.strain}` }; P.push(e); }
    return e;
  }
  function poll(M, i) {
    const s = get(M).slots[i]; if (!s) return 'Not found';
    const why = canPoll(M, s); if (why) return why;
    s.pollH = M.hour;
    const e = addPollen(M, s, DAD_DOSES, false);
    SIM.log(M, `Mother room: collected ${DAD_DOSES} doses of pollen from ${s.name}. It stays sealed in the fridge until you brush it on.`, 'good');
    return e;
  }
  function remove(M, i) { const R = get(M); const s = R.slots[i]; if (s) { R.slots.splice(i, 1); SIM.log(M, `Mother room: ${s.name} removed.`, 'info'); } }
  function status(M, s) {
    if (!ready(M, s)) return { txt: `Rooting · ${daysTo(M, s.readyH)} d`, lvl: 'info' };
    if (s.femAt) return { txt: `♀ pollen in ${daysTo(M, s.femAt)} d`, lvl: 'info' };
    if (s.role === 'father') return canPoll(M, s) ? { txt: 'Father · resting', lvl: '' } : { txt: 'Pollen ready', lvl: 'good' };
    return canCut(M, s) ? { txt: 'Mother · regrowing', lvl: '' } : { txt: 'Cuttings ready', lvl: 'good' };
  }
  function tick(M) {
    const R = M.mroom; if (!R || R.tier < 0) return;
    for (const s of R.slots) {
      if (s.readyH && M.hour === s.readyH) SIM.log(M, `Mother room: ${s.name} has rooted and is ready as a ${s.role}.`, 'good');
      if (s.femAt && M.hour >= s.femAt) { s.femAt = null; addPollen(M, s, FEM_DOSES, true); SIM.log(M, `Mother room: ${FEM_DOSES} doses of feminized pollen from ${s.name} are in the fridge.`, 'good'); }
    }
    if (M.hour % DAY === 0 && R.slots.length) { const c = R.slots.length * UPKEEP; M.money -= c; M.spent = (M.spent || 0) + c; }
  }
  window.MROOM = { TIERS, UPKEEP, CUT_CD, POLL_CD, FEM_DAYS, get, tier, cap, nextTier, upgradeCost, buy, canKeep, keep, ready, canCut, cut, canFem, fem, canPoll, poll, remove, status, tick };
})();

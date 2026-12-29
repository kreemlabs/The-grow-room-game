/* Grow diary and hall of fame: every plant you bring in is kept, with its whole story.
 * One entry per plant (repeat pickings add to the same entry): species, phenotype and its traits, parents,
 * how it was grown, its height and health curve, harvests and grades, and the seeds it left in your vault.
 * Loads after sim.js, breed.js and capsicum.js; wraps SIM.harvest, BREED.harvestSeeds and CAPS.saveSeeds. */
(function () {
  const H = 24;
  const mainOf = W => (W && W.main) || W;
  const where = W => W.outdoor ? 'Garden' : W.nurs ? 'Nursery' : 'Tent';
  const key = (W, p) => { if (p.dk) return p.dk; const M = mainOf(W); M.dkN = (M.dkN || 0) + 1; p.dk = M.dkN; return p.dk; };
  const book = M => (M.diary = M.diary || []);
  const GR = { D: 0, C: 1, B: 2, A: 3, 'A+': 4 };

  // everything worth remembering about a plant, read before it leaves the world
  function facts(W, p) {
    const S = SIM.species(p.sp), ph = p.ph || {}, out = {};
    out.sp = S.id; out.spName = S.name; out.cat = S.category; out.w = where(W);
    out.name = window.PHENO ? PHENO.nameOf(p, S) : S.name;
    out.strain = (ph.cross && ph.cross.name) || S.name;
    out.ageD = Math.round((p.ageH || 0) / H); out.hCm = Math.round(p.height || 0); out.natH = Math.round(p.natH || p.height || 0);
    out.health = Math.round(p.health || 0);
    const M = (EQUIPMENT.media || []).find(m => m.id === p.medium); out.medium = M ? M.name : p.medium || '';
    out.potL = p.potL || null;
    if (ph.cross) out.parents = { mom: ph.cross.mom, dad: ph.cross.dad, gen: ph.cross.gen || 1 };
    if (p.bred) out.lot = p.bred;
    if (p.motherId) out.clone = true;
    if (p.sex) out.sex = p.sex === 'f' ? (p.seedType === 'fem' ? 'Female (feminized seed)' : 'Female') : p.sex === 'h' ? 'Hermaphrodite' : 'Male';
    const t = p.train || {}, tr = [];
    if (t.topped) tr.push(t.topped > 1 ? `topped ×${t.topped}` : 'topped'); if (t.pinched) tr.push(`pinched ×${t.pinched}`);
    if (t.byHand) tr.push('shaped by hand'); if (t.lst) tr.push('low-stress trained'); if (t.scrog) tr.push('SCROG net'); if (t.lollipop) tr.push('lollipopped'); if (t.mainline) tr.push('mainlined');
    out.train = tr;
    if (window.PHENO && p.ph) {
      try {
        const c = PHENO.card(p, S); out.traits = (c.traits || []).slice(0, 10); out.drift = c.drift;
        if (c.rare) out.rare = { name: c.rare.name, txt: c.rare.txt };
        if (c.muts && c.muts.length) out.muts = c.muts.map(m => m.name);
        out.hidden = (PHENO.hiddenList(p, S) || []).filter(x => x.seen).map(x => [x.k, x.v]).slice(0, 8);
        if (S.category !== 'Cannabis' || true) out.aroma = PHENO.aromaText(p, S, W);
      } catch (e) { }
    }
    // height and health curve: up to 40 points across its life
    const tl = p.tl || []; if (tl.length) { const n = Math.min(40, tl.length), st = (tl.length - 1) / Math.max(1, n - 1); out.curve = Array.from({ length: n }, (_, i) => { const r = tl[Math.round(i * st)]; return [r[0], r[1], r[2]]; }); }
    out.events = (p.tlE || []).filter(e => e[2] !== 'auto').slice(-14);
    return out;
  }

  function record(W, p, res, how) {
    const M = mainOf(W); if (!M) return null;
    const k = key(W, p), B = book(M); let e = B.find(x => x.k === k);
    const f = facts(W, p);
    if (!e) { e = { k, h0: M.hour - (p.ageH || 0), hv: [], g: 0, value: 0, seeds: [] }; B.unshift(e); }
    Object.assign(e, f, { h: M.hour, how: how || e.how || 'harvest' });
    if (res) {
      e.hv.push({ h: M.hour, g: Math.round(res.grams * 10) / 10, grade: res.grade, v: Math.round(res.value), mode: res.mode || null });
      if (e.hv.length > 30) e.hv.splice(0, e.hv.length - 30);
      e.g += res.grams; e.value += res.value; e.unit = SIM.species(p.sp).yield.unit || 'g';
      if (!e.best || GR[res.grade] > GR[e.best]) e.best = res.grade;
    }
    e.live = W.plants.includes(p) && p.health > 0; // perennials and re-picked herbs stay in the ground
    if (B.length > 300) B.length = 300;
    return e;
  }

  // seeds left in the vault point back to the plant that carried them
  function tagSeeds(W, p, out) {
    const list = [].concat(out || []).map(x => x && (x.entry || x)).filter(x => x && x.id != null);
    if (!list.length) return;
    const k = key(W, p), M = mainOf(W), e = book(M).find(x => x.k === k);
    for (const s of list) { s.src = k; if (e && !e.seeds.includes(s.id)) e.seeds.push(s.id); }
  }

  function install() {
    if (!window.SIM || SIM.__diary) return; SIM.__diary = true;
    const hv0 = SIM.harvest;
    SIM.harvest = function (W, p, o) {
      if (!p) return hv0.apply(this, arguments);
      const k = key(W, p), last = window.REEL && REEL.before(W, p), r = hv0.apply(this, arguments);
      if (r && r.grams > 0) {
        const e = record(W, p, r);
        if (last) REEL.keep(W, p, last, r);
        if (e && r.seeds && r.seeds.entry) tagSeeds(W, p, r.seeds.entry);
        const M = mainOf(W);
        for (const s of (M.seeds || [])) if (s.h === M.hour && s.src == null && s.mom && s.sp === p.sp) { s.src = k; if (e && !e.seeds.includes(s.id)) e.seeds.push(s.id); }
      }
      return r;
    };
    if (window.BREED && BREED.harvestSeeds) { const f0 = BREED.harvestSeeds; BREED.harvestSeeds = function (W, p) { const r = f0.apply(this, arguments); if (r && r.entry) r.entry.src = key(W, p); return r; }; }
    if (window.CAPS && CAPS.saveSeeds) { const f0 = CAPS.saveSeeds; CAPS.saveSeeds = function (G, p, W) { const M = mainOf(G), n0 = (M.seeds || []).length; const r = f0.apply(this, arguments); const add = (M.seeds || []).slice(0, Math.max(0, (M.seeds || []).length - n0)); for (const s of add) s.src = key(W || G, p); return r; }; }
    if (window.CROSS) { const f0 = CROSS.saveSeeds; CROSS.saveSeeds = function (G, p, W) { const r = f0.apply(this, arguments); if (r && r.id) r.src = key(W || G, p); return r; }; }
  }

  // seeds in your vault that came from this plant, from its strain line, or from its parents
  function related(M, e) {
    const S = (M.seeds || []).filter(s => s.n > 0);
    const exact = S.filter(s => s.src === e.k || (e.seeds || []).includes(s.id));
    const line = S.filter(s => !exact.includes(s) && s.sp === e.sp && s.mom && (s.mom.strain === e.strain || s.mom.name === e.name || (s.dad && (s.dad.strain === e.strain || s.dad.name === e.name))));
    const lot = e.lot ? S.find(s => s.id === e.lot && !exact.includes(s) && !line.includes(s)) : null;
    return { exact, line, lot };
  }
  // the standouts: heaviest, best grade, rarest, oldest, most valuable
  function fame(M) {
    const B = book(M).filter(e => e.hv && e.hv.length); if (B.length < 2) return [];
    const used = new Set(), pick = (t, fn, txt) => { const b = B.slice().sort(fn).find(e => !used.has(e.k)); if (!b) return null; used.add(b.k); return [t, b, txt(b)]; };
    const out = [
      pick('Heaviest', (a, b) => b.g - a.g, e => `${Math.round(e.g).toLocaleString()} ${e.unit || 'g'}`),
      pick('Best grade', (a, b) => (GR[b.best] || 0) - (GR[a.best] || 0) || b.value - a.value, e => `grade ${e.best}`),
      pick('Most valuable', (a, b) => b.value - a.value, e => '$' + Math.round(e.value).toLocaleString()),
      pick('Tallest', (a, b) => b.hCm - a.hCm, e => `${e.hCm} cm`),
    ];
    const rare = B.find(e => (e.rare || (e.muts && e.muts.length)) && !used.has(e.k)); if (rare) out.push(['Rarest', rare, rare.rare ? rare.rare.name : rare.muts.join(', ')]);
    return out.filter(Boolean);
  }

  window.DIARY = { install, record, facts, related, fame, book, key };
  install();
})();

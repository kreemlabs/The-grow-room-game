/* Buyer orders, reputation, daily streak and badges: the reward loop.
   Orders ask for a crop, an amount and a minimum grade by a deadline. Deliver from the store for a premium,
   cash, XP and reputation. Higher reputation brings bigger, better-paying buyers. */
(function () {
  const H = 24;
  const hash = (s, k) => { let h = 2166136261 ^ k; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 100000) / 100000; };
  // fictional buyers by product kind; tier = reputation needed
  const BUYERS = {
    food: [['Corner café', 0], ['Night market stall', 0], ['Family restaurant', 10], ['Farm-to-table bistro', 25], ['Organic grocer', 40], ['Hotel kitchen', 60], ['Fine-dining chef', 80]],
    herb: [['Tea shop', 0], ['Home cook down the road', 0], ['Herbalist', 15], ['Apothecary', 35], ['Spa and wellness', 55], ['Natural remedies brand', 75]],
    cannabis: [['Licensed dispensary', 0], ['Medical clinic (licensed)', 20], ['Craft dispensary', 45], ['Connoisseur club (licensed)', 70]],
  };
  // friends and neighbours ask small favours for everyday produce: little money, goodwill and reputation
  const FRIENDS = ['Aunt Rosa', 'Jun next door', 'Mike from the gym', 'Your landlord', 'Priya from book club', 'Old Tan at the market', 'Your cousin Sam', 'Lena (street food stall)', 'Coach Ravi', 'Mrs Lim upstairs'];
  // raw plant material that holds value on its own; everything else sells to businesses as a made product
  const VALUABLE = /cannabis|hemp|kratom|kava|tobacco|mapacho|coca|saffron|vanilla|ginseng|hops|coffee|cacao/;
  const valuable = S => VALUABLE.test(S.id) || (S.yield && (S.yield.real != null ? S.yield.real : S.yield.price) >= 0.5);
  // cannabis never goes to ordinary buyers: only patients and Dr Noor's clinic (clinic.js) ask for it
  const clinicOnly = S => !!S && /cannabis/i.test(S.category || '');
  function prodRecipes(S) {
    if (!window.PROC || !PROC.R) return [];
    const fake = { sp: S.id, prod: null, tags: [...PROC.tagsOf(S)], q: 0.8, g: 1000 };
    return PROC.R.filter(r => { try { return !!r.in(fake); } catch (e) { return false; } });
  }
  const yOf = (r, S) => { const y = typeof r.y === 'function' ? r.y(S) : r.y; return y > 0 ? y : 0.2; };
  const kindOf = S => /cannabis/i.test(S.category) ? 'cannabis' : S.category === 'Herbs' || S.category === 'Medicinal & ethnobotanical' || S.yield.part === 'leaf' && S.category !== 'Leafy greens' ? 'herb' : 'food';
  const GRADES = [['C', 0.45], ['B', 0.65], ['A', 0.8], ['A+', 0.9]];
  const gradeQ = g => (GRADES.find(x => x[0] === g) || GRADES[0])[1];
  const repTier = r => r >= 80 ? 'Renowned' : r >= 55 ? 'Trusted' : r >= 30 ? 'Known' : r >= 10 ? 'Local' : 'Newcomer';

  function state(G) {
    G.orders = G.orders || []; G.buyers = G.buyers || {}; G.rep = G.rep || 0; G.ordN = G.ordN || 0; G.ordDone = G.ordDone || 0; G.ordStreak = G.ordStreak || 0;
    return G;
  }
  // how long a fresh sowing takes to reach harvest (rough, days)
  function cropDays(S) {
    if (window.TIMING && TIMING[S.id]) return Math.max(12, Math.min(220, TIMING[S.id])); // measured under good care (timing.js)
    const st = S.stages || {}, ph = S.photo || {};
    let d = (st.seedling && st.seedling.days || 14) + 21;
    if (S.lifecycle === 'shortday') d = 14 + 28 + (ph.stretchDays || 14) + (S.flowerDays || 56);
    else if (S.lifecycle === 'auto') d = (ph.flowerAtDay || 30) + (ph.stretchDays || 14) + 45;
    else if (S.lifecycle === 'fruiting') d = (ph.flowerAtDay || 50) + (ph.setDays || 10) + (ph.ripenDays || 40);
    else if (S.lifecycle === 'micro') d = 12;
    else if (S.lifecycle === 'head') d = 60;
    return Math.max(12, Math.min(220, d));
  }
  // a typical harvest: your own past harvests of this crop if you have any, else a sensible size per crop type
  function typicalGrams(G, S) {
    const past = (G.harvests || []).filter(h => h.id === S.id).slice(0, 5);
    if (past.length) return past.reduce((a, h) => a + h.grams, 0) / past.length;
    return { flower: 140, fruit: 1400, leaf: 160, head: 320, root: 600, micro: 80 }[S.yield.part] || 300;
  }

  // every live plant of a crop, anywhere: tent, garden or nursery
  function growing(G, spId) {
    const W = [G].concat(G.garden ? [G.garden] : [], G.nursery ? [G.nursery] : []);
    return W.flatMap(w => (w.plants || []).map(p => [w, p])).filter(([, p]) => p.sp === spId && p.health > 0 && p.sex !== 'm');
  }
  // days until a growing plant is ready to harvest (good care), 0 if it is ready now
  function daysToCrop(p, S, W) {
    if (W && SIM.harvestInfo) { try { if (SIM.harvestInfo(W, p).can) return 0; } catch (e) { } } // ready to pick now
    if ((p.ripe || 0) >= 0.95 || (p.harvests || 0) > 0 && S.yield.part !== 'flower') return Math.max(0, Math.round((1 - (p.ripe || 0)) * 20));
    const d = Math.max(0, Math.round(cropDays(S) - (p.ageH || 0) / H));
    if (d === 0 && W && SIM.harvestInfo) { try { if (!SIM.harvestInfo(W, p).can) return 5; } catch (e) { } } // past the usual time but not ready yet
    return d;
  }
  // a deadline that always leaves time to grow it: from the soonest plant you already have, or a fresh sowing, plus slack
  function leadDays(G, S, k, add) {
    const g = growing(G, S.id), soon = g.length ? Math.min(...g.map(([w, p]) => daysToCrop(p, S, w))) : null;
    const base = soon != null ? Math.max(10, soon) : cropDays(S);
    return Math.min(260, Math.round(base * k + add));
  }
  // how an order can be filled, step by step, and whether there is time
  function plan(G, o) {
    const S = SIM.species(o.sp), left = (o.due - G.hour) / H, hv = have(G, o), r = o.type === 'prod' && window.PROC ? PROC.recipe(o.prod) : null;
    const procD = r ? Math.ceil((r.hrs || 24) / 24) : 0;
    const eqOk = !r || (PROC.eqFor(G, r) || []).every(Boolean), eqMiss = r ? r.eq.filter((g, i) => !(PROC.eqFor(G, r) || [])[i]).map(g => PROC.eq(g[0])) : [];
    const rawIn = r ? (G.stock || []).filter(it => !it.prod && it.sp === o.sp && PROC.fresh(G, it) > 0).reduce((a, it) => a + it.g, 0) : 0;
    const needRaw = r ? o.grams / Math.max(0.01, yOf(r, S)) : o.grams;
    const g = growing(G, S.id).map(([w, p]) => ({ w, p, d: daysToCrop(p, S, w) })).sort((a, b) => a.d - b.d);
    const fresh = cropDays(S);
    let st, eta;
    if (hv >= o.grams - 0.01) { st = 'ready'; eta = 0; }
    else if (r && rawIn >= needRaw * 0.9) { eta = procD; st = !eqOk ? 'machine' : eta <= left ? 'make' : 'late'; }
    else if (g.length) { eta = g[0].d + procD; st = eta <= left ? 'growing' : 'late'; }
    else { eta = fresh + procD; st = eta <= left ? 'sow' : 'late'; }
    return { S, left, have: hv, r, procD, eqOk, eqMiss, rawIn, needRaw, g, fresh, st, eta, spare: left - eta };
  }
  // candidates: what you are growing now (most likely), what you have grown, then anything easy
  function pickSpecies(G, n) {
    const W = [G].concat(G.garden ? [G.garden] : []);
    const growing = W.flatMap(w => w.plants || []).filter(p => p.health > 0).map(p => p.sp);
    const grown = (G.harvests || []).map(h => h.id).filter(Boolean);
    const pool = [...new Set(growing.concat(grown))].filter(id => !clinicOnly(SIM.species(id)));
    const r = hash(G.seedO || 1, n);
    if (pool.length && r < 0.75) return pool[Math.floor(hash(G.seedO || 1, n + 7) * pool.length)];
    const all = window.PLANTS.filter(S => S.lifecycle !== 'micro' && S.yield && S.yield.price > 0 && !clinicOnly(S) && (!window.STRAINS || STRAINS.open(G, S))); // nobody orders what you can't sow yet
    return all[Math.floor(hash(G.seedO || 1, n + 13) * all.length)].id;
  }
  /* ---------- buyers remember you: every delivery, its quality and every missed deadline ---------- */
  const rec = (G, name) => (G.buyers || {})[name] || null;
  function trust(G, name) { const b = rec(G, name); if (!b) return 0; return Math.round(Math.max(0, Math.min(100, 12 * Math.min(b.n, 6) + Math.max(0, b.q - 0.6) * 60 - 18 * (b.late || 0)))); }
  const trustTier = t => t >= 75 ? 'Loyal' : t >= 45 ? 'Regular' : t >= 15 ? 'Returning' : 'New';
  const qGrade = q => q > 0.9 ? 'A+' : q > 0.8 ? 'A' : q > 0.65 ? 'B' : q > 0.45 ? 'C' : 'D';
  // a returning business buyer: they come back if they trust you, more often the more they trust you
  function regular(G, kind, n) {
    const known = (BUYERS[kind] || []).filter(b => b[1] <= G.rep && trust(G, b[0]) >= 15 && !G.orders.some(o => o.buyer === b[0]));
    if (!known.length) return null; const best = known.sort((a, b) => trust(G, b[0]) - trust(G, a[0]))[0];
    return hash(G.seedO, n + 31) < 0.3 + trust(G, best[0]) / 200 ? best : null;
  }
  function make(G) {
    state(G); G.seedO = G.seedO || Math.floor(Math.random() * 1e9);
    const n = ++G.ordN, S = SIM.species(pickSpecies(G, n)); if (!S || clinicOnly(S)) return null;
    const kind = kindOf(S), list = BUYERS[kind].filter(b => b[1] <= G.rep);
    const recs = prodRecipes(S), rt = hash(G.seedO, n + 21), val = valuable(S);
    const type = val ? (recs.length && rt > 0.6 ? 'prod' : 'raw') : (recs.length && rt > 0.55 ? 'prod' : 'favour');
    const buyer = type === 'favour' ? [FRIENDS[Math.floor(hash(G.seedO, n + 3) * FRIENDS.length)]] : regular(G, kind, n) || list[Math.floor(hash(G.seedO, n + 3) * list.length)];
    if (type === 'favour') return makeFavour(G, n, S, buyer[0]);
    if (type === 'prod') return loyal(G, makeProd(G, n, S, buyer[0], kind, recs[Math.floor(hash(G.seedO, n + 22) * recs.length)]));
    const W = [G].concat(G.garden ? [G.garden] : []), growingNow = W.flatMap(w => w.plants || []).find(p => p.sp === S.id && p.health > 0);
    const repK = 1 + G.rep / 100;
    const tg = typicalGrams(G, S) * (0.3 + hash(G.seedO, n + 4) * 0.5) * repK, grams = tg > 50 ? Math.round(tg / 10) * 10 : Math.max(5, Math.round(tg));
    const gi = Math.min(3, Math.floor(hash(G.seedO, n + 5) * (1.5 + G.rep / 30)));
    const grade = GRADES[gi][0];
    const days = leadDays(G, S, 1.2, 10);
    const prem = 1.5 + gi * 0.2 + hash(G.seedO, n + 6) * 0.4; // buyers pay over market for a reliable, graded supply
    const pay = Math.round(grams * S.yield.price * (0.4 + 0.9 * GRADES[gi][1]) * prem + 20 + gi * 15 + G.rep * 0.6);
    const o = { id: n, buyer: buyer[0], kind, sp: S.id, name: S.name, unit: S.yield.unit || 'g', grams, grade, pay, xp: 15 + gi * 10 + Math.round(grams / 40), rep: 2 + gi, made: G.hour, due: G.hour + days * H };
    G.orders.push(o);
    return loyal(G, o);
  }
  // a buyer who trusts you orders more, pays a loyalty premium, and asks for the grade you usually deliver
  function loyal(G, o) {
    if (!o) return o; const t = trust(G, o.buyer), b = rec(G, o.buyer); if (!t) return o;
    const k = 1 + t / 200, step = o.grams > 50 ? 10 : 1; o.grams = Math.max(step, Math.round(o.grams * k / step) * step); o.pay = Math.round(o.pay * k * (1 + t / 400)); o.trust = t; o.loyal = Math.round(t / 4);
    const gi = GRADES.findIndex(g => g[0] === o.grade), want = Math.max(0, GRADES.findIndex(g => g[0] === qGrade(b.q)) - 1);
    if (want > gi) { o.grade = GRADES[Math.min(3, want)][0]; o.pay = Math.round(o.pay * (1 + 0.12 * (want - gi))); o.wants = qGrade(b.q); }
    return o;
  }
  function remember(G, name, q, late) {
    G.buyers = G.buyers || {}; const b = G.buyers[name] || (G.buyers[name] = { n: 0, q: 0, late: 0, first: G.hour });
    if (late) { b.late = (b.late || 0) + 1; return b; }
    b.q = b.n ? b.q * 0.6 + q * 0.4 : q; b.n++; b.last = G.hour; if (b.late && b.n % 3 === 0) b.late--; // three good deliveries make up for a miss
    return b;
  }
  function makeFavour(G, n, S, who) {
    const typ = typicalGrams(G, S), g0 = Math.min(typ * 0.35, 600) * (0.5 + hash(G.seedO, n + 4) * 0.7), grams = g0 > 50 ? Math.round(g0 / 10) * 10 : Math.max(5, Math.round(g0));
    const days = leadDays(G, S, 1.15, 10), cash = Math.round(grams * S.yield.price * 0.6 + 5);
    const o = { id: n, type: 'favour', buyer: who, kind: 'friend', sp: S.id, name: S.name, unit: S.yield.unit || 'g', grams, grade: 'C', pay: cash, xp: 12 + Math.round(grams / 50), rep: 1, made: G.hour, due: G.hour + days * H };
    G.orders.push(o); return o;
  }
  function makeProd(G, n, S, who, kind, r) {
    const repK = 1 + G.rep / 100, y = yOf(r, S), out = typicalGrams(G, S) * y * (0.35 + hash(G.seedO, n + 4) * 0.5) * repK;
    const amt = out > 50 ? Math.round(out / 10) * 10 : Math.max(r.unit === 'g' ? 5 : 1, Math.round(out));
    const gi = Math.min(3, Math.floor(hash(G.seedO, n + 5) * (1.5 + G.rep / 30))), grade = GRADES[gi][0];
    const unitP = S.yield.price / y * (r.mult || 1.5), prem = 1.35 + gi * 0.15 + hash(G.seedO, n + 6) * 0.3;
    const pay = Math.round(amt * unitP * (0.4 + 0.9 * GRADES[gi][1]) * prem + 30 + gi * 20 + G.rep * 0.8);
    const days = leadDays(G, S, 1.2, 10 + Math.ceil((r.hrs || 24) / 24));
    const o = { id: n, type: 'prod', prod: r.id, prodName: r.name, buyer: who, kind, sp: S.id, name: r.name + ' · ' + S.name, unit: r.unit || 'g', grams: amt, grade, pay, unitP, xp: 25 + gi * 12 + Math.round(amt / 40), rep: 3 + gi, made: G.hour, due: G.hour + days * H };
    G.orders.push(o); return o;
  }
  // store lots that can fill an order (raw produce of that crop, fresh, good enough)
  function lots(G, o) { if (o.type === 'blend') return window.BLEND ? BLEND.lots(G, o) : []; return (G.stock || []).filter(it => (o.type === 'prod' ? it.prod === o.prod : !it.prod) && it.sp === o.sp && it.q >= gradeQ(o.grade) - 0.001 && window.PROC && PROC.fresh(G, it) > 0); }
  function have(G, o) { return lots(G, o).reduce((a, it) => a + it.g, 0); }
  function canDeliver(G, o) { return have(G, o) >= o.grams - 0.01; }
  function deliver(G, id) {
    state(G); const o = G.orders.find(x => x.id === id); if (!o) return 'That order is gone.';
    if (o.type === 'blend') return 'Pick which jar to hand over.';
    if (!canDeliver(G, o)) return `You need ${o.grams} ${o.unit} of grade ${o.grade} or better in the store.`;
    let need = o.grams, qs = 0;
    for (const it of lots(G, o).sort((a, b) => a.q - b.q)) { const take = Math.min(it.g, need); it.g -= take; need -= take; qs += take * it.q; if (need <= 0.01) break; }
    G.stock = G.stock.filter(it => it.g > 0.01);
    const qAvg = qs / Math.max(0.001, o.grams), t0 = trust(G, o.buyer), extra = o.type === 'favour' ? 0 : Math.min(0.15, Math.max(0, qAvg - gradeQ(o.grade) - 0.05)); // better than asked: they notice and tip
    if (o.type !== 'favour') remember(G, o.buyer, qAvg);
    if (o.type !== 'favour') G.ordStreak++; const bonus = o.type === 'favour' ? 0 : Math.min(0.25, (G.ordStreak - 1) * 0.05), pay = Math.round(o.pay * (1 + bonus + extra)); if (o.type === 'favour') G.favours = (G.favours || 0) + 1;
    G.money += pay; G.earned = (G.earned || 0) + pay; G.sold = (G.sold || 0) + pay;
    G.rep = Math.min(100, G.rep + o.rep); if (o.type !== 'favour') G.ordDone++;
    G.orders = G.orders.filter(x => x !== o);
    SIM.log(G, `${o.type === 'favour' ? 'Favour done for' : 'Order delivered to'} ${o.buyer}: ${o.grams} ${o.unit} of ${o.name}. Paid ${'$' + pay}${bonus ? ` (${Math.round(bonus * 100)}% streak bonus)` : ''}. Reputation +${o.rep}.`, 'good');
    return { pay, xp: o.xp, bonus, o, extra, qAvg, grade: qGrade(qAvg), t0, t1: o.type === 'favour' ? 0 : trust(G, o.buyer) };
  }
  function decline(G, id) { state(G); const o = G.orders.find(x => x.id === id); if (!o) return; G.orders = G.orders.filter(x => x !== o); if (o.type !== 'favour' && o.type !== 'blend') { G.rep = Math.max(0, G.rep - 1); G.ordStreak = 0; } G.nextOrderH = G.hour + 12; }
  // hourly: expire late orders, offer new ones (up to 3, one every ~2 days)
  function tick(G) {
    state(G); if (window.BLEND) BLEND.tick(G);
    if (window.PROC && PROC.newsTick) { const e = PROC.newsTick(G); if (e) { SIM.log(G, `Market news: ${e.txt}. ${e.mul > 1 ? 'Prices up' : 'Prices down'} about ${Math.round(Math.abs(e.mul - 1) * 100)}% for ${e.b - e.a + 1} days.`, e.mul > 1 ? 'good' : 'warn'); G.mkt.fresh = e.id; } }
    if (G.orders.some(o => o.sp && clinicOnly(SIM.species(o.sp)))) G.orders = G.orders.filter(o => !o.sp || !clinicOnly(SIM.species(o.sp))); // older saves: legal buyers no longer ask for cannabis
    for (const o of G.orders) if (!o.fit) { o.fit = 1; const S = SIM.species(o.sp), need = G.hour + leadDays(G, S, 1.1, 7) * H; if (o.due < need) o.due = need; } // v0.95: older orders get enough time to grow the crop
    for (const o of G.orders.slice()) if (G.hour >= o.due) { G.orders = G.orders.filter(x => x !== o); if (o.type === 'favour') { SIM.log(G, `${o.buyer} found ${o.name} somewhere else. No hard feelings.`, 'info'); continue; } G.rep = Math.max(0, G.rep - 3); G.ordStreak = 0; remember(G, o.buyer, 0, true); SIM.log(G, `Order from ${o.buyer} expired: ${o.grams} ${o.unit} of ${o.name} not delivered. Reputation −3.`, 'warn'); }
    const max = 3 + (G.rep >= 50 ? 1 : 0);
    if (G.orders.filter(o => o.type !== 'blend').length < max && G.hour >= (G.nextOrderH || 0) && (G.hour % H) === 8) {
      const o = make(G); G.nextOrderH = G.hour + H * (1 + Math.floor(hash(G.seedO, G.ordN + 9) * 2));
      if (o) SIM.log(G, `${o.type === 'favour' ? 'Favour asked' : 'New order'}: ${o.buyer} wants ${o.grams} ${o.unit} of ${o.name}, grade ${o.grade} or better, within ${Math.round((o.due - G.hour) / H)} days. Pays $${o.pay}.`, 'info');
    }
  }

  /* ---------- daily streak (real calendar days you open the game) ---------- */
  function daily(G) {
    const today = new Date().toISOString().slice(0, 10), d = G.daily || (G.daily = { last: null, streak: 0, best: 0 });
    if (d.last === today) return null;
    const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
    d.streak = d.last === y ? d.streak + 1 : 1; d.best = Math.max(d.best || 0, d.streak); d.last = today;
    const day7 = ((d.streak - 1) % 7) + 1, cash = [50, 75, 100, 150, 200, 250, 500][day7 - 1], xp = 10 + day7 * 5;
    G.money += cash;
    return { streak: d.streak, day7, cash, xp };
  }

  /* ---------- badges ---------- */
  const BADGES = [
    ['first', 'First harvest', 'Bring in your first crop', G => (G.harvests || []).length >= 1],
    ['aplus', 'Top shelf', 'Harvest an A+ grade crop', G => (G.harvests || []).some(h => h.grade === 'A+')],
    ['kilo', 'Kilo club', 'Harvest 1 kg in total', G => (G.harvests || []).reduce((a, h) => a + (h.unit === 'g' || !h.unit ? h.grams : 0), 0) >= 1000],
    ['ten', 'Ten crops', 'Harvest 10 times', G => (G.harvests || []).length >= 10],
    ['order1', 'First customer', 'Deliver a buyer order', G => (G.ordDone || 0) >= 1],
    ['order10', 'Regular supplier', 'Deliver 10 orders', G => (G.ordDone || 0) >= 10],
    ['streak3', 'Reliable', 'Deliver 3 orders in a row on time', G => (G.ordStreak || 0) >= 3],
    ['rep50', 'Trusted grower', 'Reach 55 reputation', G => (G.rep || 0) >= 55],
    ['daily7', 'Week of care', 'Open the game 7 days in a row', G => (G.daily && G.daily.best || 0) >= 7],
    ['garden', 'Green fingers', 'Harvest from the garden', G => (G.harvests || []).some(h => h.w === 'g')],
    ['clone', 'Same again', 'Harvest a clone', G => (G.harvests || []).some(h => h.clone)],
    ['variety', 'Variety', 'Harvest 5 different crops', G => new Set((G.harvests || []).map(h => h.id)).size >= 5],
    ['pheno', 'Pheno hunter', 'Harvest a plant with a standout phenotype', G => (G.harvests || []).some(h => h.ph)],
    ['rich', 'In the black', 'Earn $10,000 in sales', G => (G.earned || 0) >= 10000],
    ['proc', 'Value added', 'Sell $1,000 of goods from the store', G => (G.sold || 0) >= 1000],
  ];
  function badges(G) { // returns newly earned badges
    G.badges = G.badges || {};
    const fresh = [];
    for (const b of BADGES) if (!G.badges[b[0]] && b[3](G)) { G.badges[b[0]] = Math.floor(G.hour / H) + 1; fresh.push(b); }
    return fresh;
  }

  window.ORDERS = { plan, growing, daysToCrop, leadDays, trust, trustTier, qGrade, remember, makeFavour, clinicOnly, FRIENDS, valuable, prodRecipes, BUYERS, GRADES, gradeQ, repTier, state, make, lots, have, canDeliver, deliver, decline, tick, daily, BADGES, badges, cropDays };
})();

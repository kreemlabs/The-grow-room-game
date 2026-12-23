/* Daily goals: three small jobs each game day (fresh at 06:00), picked from what your grow needs right now,
   so there is always a next step. v0.77: a game day passes in 20 seconds of Play, so the goals are guidance, not
   income: single goals pay 1-2 XP and finishing all three pays a small bonus ($5 growing to $10 with a streak, +3 XP). Progress is counted by wrapping the game's own actions (water, train, sell...). */
(function () {
  const H = 24;
  const dayOf = G => Math.floor((G.hour - 6) / H);
  const M = () => (window.GAME && GAME.get && GAME.get()) || null;
  // count only the player's own worlds, never the friend and test rooms the game simulates on the side
  const mine = W => { const m = M(); return !!m && !!W && (W === m || W === m.garden || W === m.nursery || W.main === m); };
  function bump(k, n, W) {
    const m = M(); if (!m || (W && !mine(W))) return;
    const d = m.today; if (!d || d.day !== dayOf(m)) return;
    d.t[k] = (d.t[k] || 0) + (n == null ? 1 : n);
  }

  /* ---------- the pool: when a job makes sense, and how much of it is needed ---------- */
  const worlds = m => [m].concat(m.garden && window.GARDEN ? [m.garden] : []);
  const live = m => worlds(m).flatMap(W => (W.plants || []).filter(p => p.health > 0).map(p => [W, p]));
  const legalStock = m => (m.stock || []).filter(it => it.g > 0 && window.PROC && !PROC.backOnly(it) && PROC.fresh(m, it) > 0);
  const stockVal = m => legalStock(m).reduce((a, it) => a + PROC.value(m, it), 0);
  const POOL = [
    { k: 'water', key: ['water', 'gwater'], icon: 'drop', go: 'tent', cash: 20, xp: 10, easy: 1,
      ok: m => live(m).some(([, p]) => p.mk !== 'hydro'), need: m => Math.min(3, live(m).filter(([, p]) => p.mk !== 'hydro').length), t: n => n > 1 ? `Water or feed ${n} plants` : 'Water or feed a plant' },
    { k: 'inspect', key: ['inspect'], icon: 'search', go: 'tent', cash: 15, xp: 10, easy: 1,
      ok: m => live(m).length > 0, need: () => 1, t: () => 'Look a plant over up close in Inspect' },
    { k: 'train', key: ['train'], icon: 'scissors', go: 'train', cash: 30, xp: 15,
      ok: m => live(m).some(([W, p]) => (p.stage === 'veg' || p.stage === 'seedling' && p.ageH > 24 * 10) && Object.keys(SIM.TRAIN).some(a => a !== 'pollinate' && SIM.TRAIN[a].ok(p, W))), need: () => 1, t: () => 'Train a plant: top, tie down, prune or pinch' },
    { k: 'pollinate', key: ['pollinate'], icon: 'bloom', go: 'train', cash: 30, xp: 15,
      ok: m => live(m).some(([W, p]) => { const S = SIM.species(p.sp); return S.lifecycle === 'fruiting' && p.stage === 'flower' && p.pollen < 0.9 && !/none|self/.test(S.photo.pollination || 'buzz'); }), need: () => 1, t: () => 'Hand-pollinate a flowering plant' },
    { k: 'harvest', key: ['harvest'], icon: 'leaf', go: 'harvest', cash: 50, xp: 20,
      ok: m => live(m).some(([W, p]) => { const h = SIM.harvestInfo(W, p); return h.can && !h.dead && !h.male; }), need: () => 1, t: () => 'Harvest a ripe crop' },
    { k: 'plant', key: ['plant'], icon: 'sprout', go: 'plant', cash: 25, xp: 10,
      ok: m => (m.plants || []).length < SIM.slots(m) || (m.garden && window.GARDEN && m.garden.plants.length < SIM.slots(GARDEN.get ? GARDEN.get(m) : m.garden)), need: () => 1, t: () => 'Plant something new' },
    { k: 'sell', key: ['sold'], icon: 'star', go: 'store', cash: 35, xp: 15,
      ok: m => stockVal(m) >= 40, need: m => Math.max(25, Math.round(Math.min(stockVal(m) * 0.5, 60 + (m.xp || 0) / 20) / 5) * 5), t: n => `Sell $${n} of goods at the market`, money: 1 },
    { k: 'goodsell', key: ['goodsell'], icon: 'gauge', go: 'store', cash: 40, xp: 15,
      ok: m => legalStock(m).some(it => PROC.market(m, it) >= 1.05), need: () => 1, t: () => 'Sell something while its price is above normal' },
    { k: 'deliver', key: ['deliver'], icon: 'box', go: 'orders', cash: 60, xp: 25,
      ok: m => window.ORDERS && (m.orders || []).some(o => ORDERS.canDeliver(m, o)), need: () => 1, t: () => 'Deliver an order' },
    { k: 'make', key: ['make'], icon: 'flask', go: 'make', cash: 50, xp: 20,
      ok: m => window.PROC && PROC.R.some(r => !r.street && !r.hid && PROC.inputs(m, r).length && PROC.eqFor(m, r).every(id => id && !PROC.busy(m, id))), need: () => 1, t: () => 'Start a batch in the kitchen' },
    { k: 'transplant', key: ['transplant'], icon: 'tray', go: 'nurs', cash: 35, xp: 15,
      ok: m => window.NURSERY && m.nursery && (m.nursery.plants || []).some(p => p.health > 0 && !p.cut && NURSERY.status(NURSERY.get(m), p).txt === 'Ready to transplant'), need: () => 1, t: () => 'Move a nursery start into the tent or garden' },
    { k: 'garden', key: ['gwater'], icon: 'leaf', go: 'garden', cash: 25, xp: 10,
      ok: m => m.garden && (m.garden.plants || []).some(p => p.health > 0 && p.rz && p.rz.water / p.rz.cap < 0.6), need: () => 1, t: () => 'Water the garden' },
  ];
  const byK = k => POOL.find(x => x.k === k);
  const hash = (s, k) => { let h = 2166136261 ^ k; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
  const safe = (f, m) => { try { return !!f(m); } catch (e) { return false; } };

  function pick(m, day, skip) {
    const seed = (m.seedO || 7) + ':' + day, el = POOL.filter(x => !(window.MODES && MODES.hard() && /^(water|harvest|transplant|pollinate|garden|train)$/.test(x.k)) && !(skip || []).includes(x.k) && safe(x.ok, m));
    // the useful jobs first (harvest, deliver, transplant...), then a mix; at most one of the easy ones
    const sc = x => hash(seed, x.k.length * 31 + x.k.charCodeAt(0)) + (x.easy ? 0 : 0.35) + ({ harvest: 0.6, deliver: 0.6, transplant: 0.4, pollinate: 0.3 }[x.k] || 0);
    const out = []; let easy = 0;
    for (const x of el.sort((a, b) => sc(b) - sc(a))) { if (out.length >= 3) break; if (x.easy && easy) continue; if (x.easy) easy++; out.push(x); }
    for (const k of ['inspect', 'water']) if (out.length < 3 && !out.some(x => x.k === k) && safe(byK(k).ok, m)) out.push(byK(k));
    return out;
  }
  const mk = (m, x) => { let n = 1; try { n = Math.max(1, x.need(m)); } catch (e) { } const rk = 1 + Math.min(0.6, (m.rep || 0) / 160);
    return { k: x.k, n, t: x.t(n), cash: 0, xp: x.easy ? 1 : 2, done: false }; }; // v0.77: no cash per goal and a token 1-2 XP (x.cash/x.xp kept for reference)

  // today's three goals (rolls over at 06:00); returns null when there is nothing to grow yet
  function today(m) {
    if (!m) return null; const day = dayOf(m);
    if (m.today && m.today.day === day) return m.today;
    const prev = m.today, st = m.dstreak || (m.dstreak = { n: 0, best: 0 });
    if (prev && !prev.all && prev.day === day - 1) st.n = 0; else if (prev && prev.day < day - 1) st.n = 0;
    const list = pick(m, day).map(x => mk(m, x));
    m.today = { day, t: {}, list, all: false, swaps: 1 };
    return m.today;
  }
  const prog = (d, g) => (byK(g.k) || { key: [] }).key.reduce((a, k) => a + (d.t[k] || 0), 0);
  // swap one goal for another (once a day), for when a job no longer fits
  function swap(m, k) {
    const d = today(m); if (!d || d.swaps < 1) return false;
    const i = d.list.findIndex(g => g.k === k && !g.done); if (i < 0) return false;
    const nx = pick(m, d.day + 1000 + d.swaps, d.list.map(g => g.k))[0]; if (!nx) return false;
    d.list[i] = mk(m, nx); d.swaps--; return true;
  }
  // called often by the UI: marks finished goals and returns what to award (each goal, then the full-day bonus)
  function check(m) {
    const d = today(m); if (!d) return null; const out = [];
    for (const g of d.list) if (!g.done && prog(d, g) >= g.n - 0.001) { g.done = true; out.push(g); }
    if (!d.all && d.list.length && d.list.every(g => g.done)) {
      d.all = true; const st = m.dstreak || (m.dstreak = { n: 0, best: 0 }); st.n++; st.best = Math.max(st.best, st.n);
      const mul = 1 + Math.min(0.5, (st.n - 1) * 0.1);
      out.push({ bonus: true, cash: Math.round(5 + Math.min(5, st.n - 1)), xp: 3, streak: st.n }); void mul;
    }
    return out.length ? out : null;
  }

  /* ---------- count the player's actions ---------- */
  function install() {
    if (install.done || !window.SIM) return; install.done = true;
    const w = (obj, name, after) => { const f = obj[name]; if (typeof f !== 'function') return; obj[name] = function () { const a = arguments, before = name === 'train' ? (SIM.TRAIN[a[2]] && SIM.TRAIN[a[2]].ok(a[1], a[0])) : null; const r = f.apply(this, a); try { after(r, a, before); } catch (e) { } return r; }; };
    w(SIM, 'water', (r, [W, p, rec]) => { if (!rec || !rec.flush) bump(W && W.outdoor ? 'gwater' : 'water', 1, W); });
    w(SIM, 'train', (r, [W, p, act], ok) => { if (ok) bump(act === 'pollinate' ? 'pollinate' : 'train', 1, W); });
    w(SIM, 'harvest', (r, [W]) => { if (r && r.grams > 0) bump('harvest', 1, W); });
    w(SIM, 'plant', (r, [W]) => { if (r && typeof r === 'object' && !(W && W.nurs)) bump('plant', 1, W); });
    if (window.PROC) {
      w(PROC, 'start', (r, [W]) => { if (r == null) bump('make', 1, W); });
      const sell0 = PROC.sell; PROC.sell = function (W, u) { const it = (W.stock || []).find(x => x.u === u), hi = it && PROC.market(W, it) >= 1.05; const v = sell0.apply(this, arguments); if (v > 0) { bump('sold', v, W); if (hi) bump('goodsell', 1, W); } return v; };
    }
    if (window.ORDERS) w(ORDERS, 'deliver', (r, [W]) => { if (r && typeof r === 'object') bump('deliver', 1, W); });
    if (window.NURSERY) w(NURSERY, 'transplant', (r) => { if (r && typeof r === 'object') bump('transplant'); });
  }
  install();

  window.DAILY = { today, check, swap, bump, prog: (m, g) => prog(today(m), g), POOL, byK, install };
})();

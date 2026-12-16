/* Your own web shop: a storefront you design (name, look, colours, what you sell) that sells to the public,
 * day by day, while you grow. List products and produce from the store, whole plants (they leave the grow space
 * and stack as stock), cuttings, and seed packs from your vault. Legal goods only: no cannabis, nothing from the
 * back room. Sales depend on price, quality, reviews, range and how well the look fits what you sell.
 * Loads after process.js, breed.js and diary.js, before ui.js. */
(function () {
  const H = 24, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const OPEN_COST = 250, FEE = 0.08;
  // looks: each is a whole page layout; fit says which kinds of goods it flatters
  const STYLES = [
    { k: 'botanical', name: 'Botanical', sub: 'Pressed leaves, cream paper, serif headings', fit: ['plants', 'cuttings', 'seeds', 'tea', 'body'] },
    { k: 'minimal', name: 'Clean minimal', sub: 'White space, thin lines, big photos', fit: ['body', 'drinks', 'pantry', 'tea'] },
    { k: 'market', name: 'Farmers market', sub: 'Chalkboard, kraft paper, hand lettering', fit: ['produce', 'pantry', 'plants', 'seeds'] },
    { k: 'luxe', name: 'Luxury', sub: 'Dark background, gold type, slow reveal', fit: ['drinks', 'body', 'tea'] },
    { k: 'neon', name: 'Street neon', sub: 'Bold type, bright colours, stickers', fit: ['pantry', 'drinks', 'seeds'] },
    { k: 'retro', name: 'Seed catalogue', sub: 'Vintage seed-packet art and stamps', fit: ['seeds', 'plants', 'cuttings', 'produce'] },
  ];
  const PALETTES = [
    { k: 'sage', name: 'Sage', c: ['#f4f1e8', '#3f5d45', '#a7c09a', '#c9874b'] },
    { k: 'forest', name: 'Forest', c: ['#11211a', '#e9f0e3', '#5fae6e', '#e2b14a'] },
    { k: 'clay', name: 'Terracotta', c: ['#fbf3ea', '#7a3b26', '#d9875e', '#4c6b4f'] },
    { k: 'night', name: 'Midnight gold', c: ['#0d0f14', '#f2e6c4', '#c9a54a', '#7d6bd6'] },
    { k: 'pop', name: 'Pop', c: ['#fff6fb', '#1b1b2b', '#ff4f8b', '#2ec4b6'] },
    { k: 'sky', name: 'Sky', c: ['#f1f7fb', '#18324a', '#5aa9e6', '#f2b134'] },
    { k: 'chilli', name: 'Chilli', c: ['#1a0f0d', '#fbe9de', '#e2462c', '#f2a03d'] },
    { k: 'lilac', name: 'Lilac', c: ['#f7f3fb', '#3b2e52', '#b49ad9', '#7fb685'] },
  ];
  // what you can sell, by kind
  const CATS = [
    ['body', 'Soaps & body', 'Soap bars, bath soaks, salves, essential oils, aloe gel'],
    ['drinks', 'Drinks & spirits', 'Wine, ale, kombucha, brandy, liqueurs, juice'],
    ['pantry', 'Pantry', 'Hot sauce, jam, pesto, pickles, ferments, dried goods, coffee, chocolate'],
    ['tea', 'Teas & herbs', 'Loose tea, herbal blends, dried herbs, tinctures'],
    ['produce', 'Fresh produce', 'Fruit, vegetables, fresh herbs (they spoil, so sell quickly)'],
    ['plants', 'Whole plants', 'Potted plants from your tent, garden or nursery'],
    ['cuttings', 'Cuttings', 'Fresh cuttings taken from your best plants'],
    ['seeds', 'Seeds', 'Seed packs from your vault, including your own crosses'],
  ];
  const GRP_CAT = { 'Soap & bath': 'body', 'Distilling & tinctures': 'tea', 'Teas & blends': 'tea', 'Wine, beer & spirits': 'drinks', 'Kitchen': 'pantry', 'Jars & ferments': 'pantry', 'Drying': 'pantry', 'Coffee, cacao & vanilla': 'pantry', 'Plant extracts': 'body' };
  const PROD_CAT = { salve: 'body', aloegel: 'body', eo: 'body', juice: 'drinks', dryherb: 'tea', tincture: 'tea' };

  function W(M) {
    const w = M.web || (M.web = { open: false, name: '', style: 'botanical', pal: 'sage', cats: { body: 1, pantry: 1, plants: 1 }, general: false, tag: '', list: [], rev: [], log: [], sold: 0, orders: 0, visits: 0, n: 0, day: null, daily: [] });
    w.list = w.list || []; w.rev = w.rev || []; w.log = w.log || []; w.daily = w.daily || []; w.cats = w.cats || {};
    return w;
  }
  const S_ = id => SIM.species(id);
  const banned = sp => { const S = S_(sp); return !S || /cannabis/i.test(S.category || '') || (window.PROC && PROC.tagsOf(S).has('nopro')); };
  // which category a store item belongs to
  function catOf(it) {
    if (it.street || (window.PROC && PROC.backOnly && PROC.backOnly(it))) return null;
    if (it.prod) { const r = PROC.recipe(it.prod); if (!r || r.street || r.hid) return null; if (banned(it.sp)) return null; return PROD_CAT[it.prod] || GRP_CAT[r.grp] || 'pantry'; }
    if (banned(it.sp)) return null;
    return 'produce';
  }
  const allowed = (w, cat) => !!cat && (w.general || !!w.cats[cat]);
  // pack size for a listing: what one online order buys
  function packOf(it) {
    const u = it.unit || 'g';
    if (/pcs/.test(u)) return 1;
    if (/mL/.test(u)) return it.prod && /eo|tincture|vanillaext/.test(it.prod) ? 10 : 250;
    if (it.prod) { if (/eo|capsaicin|caffeine|menthol/.test(it.prod)) return 5; if (/hotsauce|fruithot|pesto|herboil/.test(it.prod)) return 150; if (/jam|passata|pickle|ferment|kimchi|tempoyak/.test(it.prod)) return 300; if (/tea|blend|provence|dryherb|digest|sleep/.test(it.prod)) return 50; if (/bathsoak/.test(it.prod)) return 250; return 100; }
    const S = S_(it.sp); return S && S.yield && S.yield.part === 'fruit' ? 500 : 150;
  }
  // a fair online price for one unit of a listing, before your markup
  function baseOf(M, L) {
    if (L.kind === 'stock') { const it = L.it; return it ? PROC.unitValue(M, it) * L.pack * 1.25 : 0; } // direct to customer: a little over trade price
    if (L.kind === 'plant') return L.base;
    if (L.kind === 'cut') return L.base;
    if (L.kind === 'seed') return L.base;
    return 0;
  }
  function plantBase(p, S) {
    const age = (p.ageH || 0) / H, seed = Math.max(1.5, S.seedCost || 3), tree = S.morph && S.morph.tree;
    const k = (tree ? 2.4 : 1.4) * (1 + Math.min(age, 150) / 35) * (0.45 + (p.health || 0) / 180);
    const rare = p.ph && p.ph.rare ? 1.5 : 1;
    return Math.round(clamp(seed * 2.2 * k * rare + 4, 6, 400));
  }
  // a whole plant leaves the grow space and goes on the shelf. Same crop and look stack into one listing.
  function listPlant(M, Wd, p) {
    const w = W(M), S = S_(p.sp); if (!w.open) return 'Open your web shop first.';
    if (banned(p.sp)) return 'Cannabis and controlled plants can\'t be sold online.';
    if (!allowed(w, 'plants')) return 'Turn on Whole plants in your shop\'s range first.';
    if (p.health <= 0) return 'That plant is dead.';
    if (p.sprout || (p.germ != null && p.germ < 1)) return 'Wait until it has sprouted.';
    const name = (window.PHENO ? PHENO.nameOf(p, S) : S.name), base = plantBase(p, S), ageD = Math.round((p.ageH || 0) / H);
    Wd.plants = Wd.plants.filter(x => x !== p); Wd.sel = null;
    if (window.DIARY) DIARY.record(Wd, p, null, 'Sold online as a whole plant');
    const cm = Math.round(p.height || 0), sz = cm < 20 ? 'Seedling' : cm < 60 ? 'Young plant' : 'Mature plant';
    let L = w.list.find(x => x.kind === 'plant' && x.sp === p.sp && x.name === name && x.sz === sz);
    if (L) { L.base = Math.round((L.base * L.n + base) / (L.n + 1)); L.n++; L.q = (L.q * (L.n - 1) + p.health / 100) / L.n; }
    else { L = { id: ++w.n, kind: 'plant', sp: p.sp, name, sz, n: 1, base, mul: 1.2, q: p.health / 100, h: M.hour, cm, ageD, unit: 'plant', pack: 1 }; w.list.unshift(L); }
    SIM.log(Wd, `${name} (${cm} cm, day ${ageD}) went to your web shop as a ${sz.toLowerCase()}. Its spot is free.`, 'good');
    return L;
  }
  // cuttings: 2 to 4 tips from a healthy plant in veg. The plant needs a couple of weeks before the next round.
  function cutState(p, S) {
    if (p.health < 60) return 'It needs to be healthier (60%+) first.';
    if ((p.ageH || 0) < 21 * H) return 'Too young: wait until it is three weeks old.';
    if (S.lifecycle === 'micro' || S.morph && S.morph.phyllo === 'rosette') return 'This crop doesn\'t root from cuttings.';
    if (p.stage === 'flower' || p.stage === 'fruit') return 'Take cuttings in veg: flowering tips root badly.';
    if (p.cutTk && p.cutTk > (p.ageH || 0) - 14 * H) return `Let it regrow: next round in ${Math.ceil((p.cutTk + 14 * H - p.ageH) / H)} days.`;
    return null;
  }
  function listCuttings(M, Wd, p) {
    const w = W(M), S = S_(p.sp); if (!w.open) return 'Open your web shop first.';
    if (banned(p.sp)) return 'Cannabis and controlled plants can\'t be sold online.';
    if (!allowed(w, 'cuttings')) return 'Turn on Cuttings in your shop\'s range first.';
    const why = cutState(p, S); if (why) return why;
    const n = clamp(Math.round(2 + (p.height || 20) / 40), 2, 4);
    p.leaf = Math.max(0.05, p.leaf * (1 - 0.05 * n)); p.biomass = Math.max(p.leaf + 0.02, p.biomass * (1 - 0.03 * n)); p.recoverH = Math.max(p.recoverH || 0, 36); p.cutTk = p.ageH;
    if (SIM.tlEv) SIM.tlEv(Wd, p, `${n} cuttings taken for the web shop`, 'act');
    const name = (window.PHENO ? PHENO.nameOf(p, S) : S.name), base = Math.round(clamp(Math.max(2, (S.seedCost || 3)) * 1.6 * (p.ph && p.ph.rare ? 1.6 : 1) + 3, 4, 60));
    let L = w.list.find(x => x.kind === 'cut' && x.sp === p.sp && x.name === name);
    if (L) { L.n += n; L.h = M.hour; } else { L = { id: ++w.n, kind: 'cut', sp: p.sp, name, n, base, mul: 1.2, q: p.health / 100, h: M.hour, unit: 'cutting', pack: 1, shelf: 10 }; w.list.unshift(L); }
    return L;
  }
  // seed packs: 5 seeds a pack from a vault lot
  function listSeeds(M, id, packs) {
    const w = W(M); if (!w.open) return 'Open your web shop first.';
    if (!allowed(w, 'seeds')) return 'Turn on Seeds in your shop\'s range first.';
    const e = (M.seeds || []).find(x => x.id === id); if (!e || e.n < 5) return 'You need at least 5 seeds in that lot.';
    if (banned(e.sp)) return 'Cannabis seeds can\'t be sold in your legal shop.';
    const n = Math.min(packs || 1, Math.floor(e.n / 5)); e.n -= n * 5;
    const S = S_(e.sp), own = (e.gen || 0) >= 1, base = Math.round(clamp(Math.max(1.5, S.seedCost || 3) * 5 * (own ? 1.4 : 0.9) * (e.fem ? 1.3 : 1) + 2, 4, 120));
    let L = w.list.find(x => x.kind === 'seed' && x.lot === id);
    if (L) L.n += n; else { L = { id: ++w.n, kind: 'seed', sp: e.sp, lot: id, name: e.name + (own ? ` F${e.gen}` : ''), n, base, mul: 1.2, q: 0.85, h: M.hour, unit: 'pack of 5', pack: 1 }; w.list.unshift(L); }
    return L;
  }
  // store goods: move an amount from the store onto the shop's shelf
  function listStock(M, u, amt) {
    const w = W(M); if (!w.open) return 'Open your web shop first.';
    const it = (M.stock || []).find(x => x.u === u); if (!it) return 'That is gone from your store.';
    const cat = catOf(it); if (!cat) return 'That can\'t be sold online.';
    if (!allowed(w, cat)) return `Turn on ${CATS.find(c => c[0] === cat)[1]} in your shop's range first.`;
    const pack = packOf(it), take = Math.min(it.g, amt == null ? it.g : amt); if (take < pack - 0.01) return `Not enough for one ${fmtPack(pack, it.unit)} pack.`;
    const packs = Math.floor(take / pack + 0.001), used = packs * pack;
    const copy = Object.assign({}, it, { g: used }); it.g -= used; M.stock = M.stock.filter(x => x.g > 0.01);
    let L = w.list.find(x => x.kind === 'stock' && x.it && x.it.name === copy.name && Math.abs(x.it.q - copy.q) < 0.03 && x.it.prod === copy.prod);
    if (L) { L.it.g += used; L.n += packs; L.it.made = Math.min(L.it.made, copy.made); }
    else { L = { id: ++w.n, kind: 'stock', cat, it: copy, sp: copy.sp, name: copy.name, n: packs, pack, unit: fmtPack(pack, copy.unit), mul: 1.2, q: copy.q, h: M.hour }; w.list.unshift(L); }
    return L;
  }
  const fmtPack = (n, u) => `${n} ${String(u || 'g').split(' ')[0]}`;
  // take a listing back off the shop (store goods go back to the store; plants and cuttings can't be re-potted here)
  function unlist(M, id) {
    const w = W(M), L = w.list.find(x => x.id === id); if (!L) return null;
    if (L.kind === 'stock' && L.it && L.it.g > 0.01) { M.stock = M.stock || []; M.stockUid = (M.stockUid || 0) + 1; L.it.u = M.stockUid; M.stock.push(L.it); }
    if (L.kind === 'seed') { const e = (M.seeds || []).find(x => x.id === L.lot); if (e) e.n += L.n * 5; }
    w.list = w.list.filter(x => x !== L);
    return L;
  }
  const catKey = L => L.kind === 'plant' ? 'plants' : L.kind === 'cut' ? 'cuttings' : L.kind === 'seed' ? 'seeds' : L.cat || 'pantry';
  // how much the look suits what is on the shelf, 0.8 to 1.2
  function fit(w) {
    const st = STYLES.find(s => s.k === w.style) || STYLES[0], ks = [...new Set(w.list.filter(L => L.n > 0).map(catKey))];
    if (!ks.length) return 1; const hit = ks.filter(k => st.fit.includes(k)).length / ks.length;
    return 0.8 + hit * 0.4;
  }
  function rating(w) { const r = w.rev.slice(0, 40); return r.length ? r.reduce((a, x) => a + x.s, 0) / r.length : 0; }
  const NAMES = ['Ana', 'Ben', 'Chloe', 'Dev', 'Eli', 'Fatima', 'Gus', 'Hana', 'Ivan', 'Jade', 'Kofi', 'Lou', 'Maya', 'Nico', 'Omar', 'Pia', 'Quinn', 'Rosa', 'Sol', 'Tariq', 'Uma', 'Vik', 'Wren', 'Yuki', 'Zoe'];
  const GOOD = { plant: ['Arrived healthy and already putting out new leaves.', 'Packed so well. Bigger than I expected.', 'Thriving on my windowsill.'], cut: ['Rooted in ten days. Vigorous!', 'Fresh, well wrapped, all took.'], seed: ['Great germination rate.', 'Every seed came up. Interesting plants.', 'Love the packet art.'], stock: ['Tastes like it was made yesterday.', 'Gorgeous packaging, will order again.', 'Better than anything in the shops.', 'Smells amazing.'] };
  const MEH = { plant: ['A bit leggy on arrival.', 'Fine, but smaller than the photo.'], cut: ['Two of four rooted.'], seed: ['Germination was patchy.'], stock: ['Okay, nothing special.', 'Arrived a little past its best.'] };
  // one day of trade: visitors come in, some buy. Runs at 20:00 game time.
  function day(M) {
    const w = W(M); if (!w.open) return null;
    const d = Math.floor(M.hour / H); if (w.day === d) return null; w.day = d;
    // goods age on the shelf: fresh produce and cuttings spoil
    for (const L of w.list.slice()) {
      if (L.kind === 'stock' && L.it && PROC.fresh(M, L.it) <= 0) { w.log.unshift({ h: M.hour, t: `${L.name} spoiled on the shelf and was thrown out.`, bad: 1 }); w.list = w.list.filter(x => x !== L); }
      if (L.kind === 'cut' && M.hour - L.h > (L.shelf || 10) * H) { w.log.unshift({ h: M.hour, t: `Your ${L.name} cuttings wilted before they sold.`, bad: 1 }); w.list = w.list.filter(x => x !== L); }
    }
    const live = w.list.filter(L => L.n > 0); if (!live.length) { w.daily.unshift({ d, v: 0, o: 0, $: 0 }); w.daily.length = Math.min(w.daily.length, 30); return null; }
    const rt = rating(w), range = Math.min(1.4, 0.7 + new Set(live.map(catKey)).size * 0.12 + Math.min(live.length, 12) * 0.03);
    const age = Math.min(1, (M.hour - (w.since || M.hour)) / (H * 30)); // word spreads over the first month
    const visits = Math.round((8 + 30 * age + (rt ? (rt - 3) * 10 : 0) + w.orders * 0.15) * range * fit(w) * (0.75 + Math.random() * 0.5));
    let orders = 0, cash = 0; const sold = [];
    for (let i = 0; i < visits; i++) {
      const L = live[Math.floor(Math.random() * live.length)]; if (!L || L.n <= 0) continue;
      const pr = L.mul, conv = 0.11 * Math.pow(1.25 / Math.max(0.5, pr), 2.2) * (0.6 + L.q * 0.6) * (rt ? 0.75 + rt / 10 : 1) * fit(w);
      if (Math.random() > conv) continue;
      const k = L.kind === 'stock' ? Math.min(L.n, Math.random() < 0.2 ? 2 : 1) : Math.min(L.n, Math.random() < 0.25 ? 2 : 1);
      const unit = baseOf(M, L) * pr, gross = unit * k, net = gross * (1 - FEE);
      L.n -= k; if (L.kind === 'stock' && L.it) L.it.g = Math.max(0, L.it.g - k * L.pack);
      cash += net; orders++; sold.push([L.name, k]);
      // a review now and then
      if (Math.random() < 0.3) {
        const fresh = L.kind === 'stock' && L.it ? PROC.fresh(M, L.it) : 1, val = clamp(1.4 - pr * 0.35, 0, 1), s = clamp(Math.round(2.2 + L.q * 2.4 + val * 0.9 + (fresh < 1 ? -1 : 0) + (Math.random() - 0.5) * 1.2), 1, 5);
        const kk = L.kind === 'stock' ? 'stock' : L.kind; const pool = s >= 4 ? GOOD[kk] : MEH[kk];
        w.rev.unshift({ h: M.hour, s, who: NAMES[Math.floor(Math.random() * NAMES.length)], t: pool[Math.floor(Math.random() * pool.length)], item: L.name }); if (w.rev.length > 60) w.rev.length = 60;
      }
    }
    w.list = w.list.filter(L => L.n > 0);
    M.money += cash; M.earned = (M.earned || 0) + cash; M.sold = (M.sold || 0) + cash; w.sold += cash; w.orders += orders; w.visits += visits;
    w.daily.unshift({ d, v: visits, o: orders, $: Math.round(cash) }); if (w.daily.length > 30) w.daily.length = 30;
    if (orders) { w.log.unshift({ h: M.hour, t: `${orders} online order${orders > 1 ? 's' : ''}: ${sold.slice(0, 3).map(([n, k]) => `${k} × ${n}`).join(', ')}${sold.length > 3 ? '…' : ''}. +$${Math.round(cash)}.` }); SIM.log(M, `Web shop: ${orders} order${orders > 1 ? 's' : ''} from ${visits} visitors, $${Math.round(cash)} after fees.`, 'good'); }
    if (w.log.length > 40) w.log.length = 40;
    return { visits, orders, cash };
  }
  function tick(M) { if (M && M.web && M.web.open && M.hour % H === 20) day(M); }
  function open(M) {
    const w = W(M); if (w.open) return null;
    if (M.money < OPEN_COST) return `You need $${OPEN_COST} for the domain, hosting and photos.`;
    if (!w.name.trim()) return 'Give your shop a name first.';
    M.money -= OPEN_COST; M.spent = (M.spent || 0) + OPEN_COST; w.open = true; w.since = M.hour;
    SIM.log(M, `Your web shop "${w.name}" is live. Put goods on the shelf and orders come in each evening.`, 'good');
    return null;
  }

  window.ESHOP = { STYLES, PALETTES, CATS, OPEN_COST, FEE, W, catOf, allowed, packOf, baseOf, plantBase, listPlant, cutState, listCuttings, listSeeds, listStock, unlist, catKey, fit, rating, day, tick, open, banned };
})();

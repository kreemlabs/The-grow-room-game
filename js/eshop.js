/* Your label and living goods. Until v1.66 this was a web shop with its own tab, shelf and nightly orders. v1.67 folded
 * it into Market > Sell: whole plants, cuttings and seed packs sell there on the spot, next to the store. What is left
 * of the shop is the brand the player designed (name, tagline, look, colours), kept in MAIN.web for their blends.
 * fold() closes a shop in an older save and gives everything back. Legal goods only: no cannabis, nothing controlled.
 * Loads after process.js, breed.js and diary.js, before ui.js. */
(function () {
  const H = 24, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const OPEN_COST = 250; // what launching the old web shop cost: fold() pays it back
  // label looks
  const STYLES = [
    { k: 'botanical', name: 'Botanical', sub: 'Pressed leaves, cream paper, serif headings' },
    { k: 'minimal', name: 'Clean minimal', sub: 'White space, thin lines' },
    { k: 'market', name: 'Farmers market', sub: 'Chalkboard, kraft paper, hand lettering' },
    { k: 'luxe', name: 'Luxury', sub: 'Dark background, gold type' },
    { k: 'neon', name: 'Street neon', sub: 'Bold type, bright colours, stickers' },
    { k: 'retro', name: 'Seed catalogue', sub: 'Vintage seed-packet art and stamps' },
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

  function W(M) { return M.web || (M.web = { name: '', tag: '', style: 'botanical', pal: 'sage', folded: 1 }); }
  const S_ = id => SIM.species(id);
  const banned = sp => { const S = S_(sp); return !S || /cannabis/i.test(S.category || '') || (window.PROC && PROC.tagsOf(S).has('nopro')); };

  /* ---------- what living goods fetch ---------- */
  // Selling a lot of one crop pushes its price down; it recovers about 12% a day (the same pace as the store market).
  const glut = (M, sp) => { const g = M.glut && M.glut[sp]; return g ? g[0] * Math.pow(0.88, Math.max(0, M.hour / H - g[1])) : 0; };
  const demand = (M, sp) => 1 / (1 + 0.35 * glut(M, sp));
  function pay(M, sp, v, per) {
    (M.glut = M.glut || {})[sp] = [glut(M, sp) + v / per, M.hour / H];
    M.money += v; M.earned = (M.earned || 0) + v; M.sold = (M.sold || 0) + v;
    if (window.DAILY) DAILY.bump('sold', v, M);
  }
  // A plant is worth the days you put into it, always less than a good harvest, so buying to resell never pays.
  function plantPrice(M, p) {
    const S = S_(p.sp), seed = S.seedCost || 3, days = Math.min(150, (p.ageH || 0) / H);
    const v = seed * (p.stock ? 0.5 : 0.1) + days * clamp(0.5 + seed * 0.02, 0.5, 1.6);
    return Math.max(1, Math.round(v * (0.3 + 0.7 * clamp((p.health || 0) / 100, 0, 1)) * (p.ph && p.ph.rare ? 1.5 : 1) * demand(M, p.sp)));
  }
  const cutPrice = (M, p) => Math.max(1, Math.round(clamp((S_(p.sp).seedCost || 3) * 0.5 + 2, 2, 10) * (p.ph && p.ph.rare ? 1.6 : 1) * demand(M, p.sp)));
  const cutCount = p => clamp(Math.round(2 + (p.height || 20) / 40), 2, 4);
  // one pack of 5. Your own crosses are worth more than resold shop seed.
  const packPrice = (M, e) => Math.max(1, Math.round((S_(e.sp).seedCost || 3) * 5 * ((e.gen || 0) >= 1 ? 0.7 : 0.4) * (e.fem ? 1.2 : 1) * demand(M, e.sp)));

  function plantState(p) {
    if (banned(p.sp)) return 'That can\'t be sold here.';
    if (p.health <= 0) return 'That plant is dead.';
    if (p.sprout || (p.germ != null && p.germ < 1)) return 'Not sprouted yet.';
    return null;
  }
  // a whole plant leaves the grow space for good
  function sellPlant(M, Wd, p) {
    const why = plantState(p); if (why) return why;
    const v = plantPrice(M, p);
    Wd.plants = Wd.plants.filter(x => x !== p); Wd.sel = null;
    if (window.DIARY) DIARY.record(Wd, p, null, 'Sold as a whole plant');
    pay(M, p.sp, v, 200);
    SIM.log(Wd, `Sold ${p.nick || S_(p.sp).name} as a whole plant (${Math.round(p.height || 0)} cm, day ${Math.round((p.ageH || 0) / H)}) for $${v}. Its spot is free.`, 'good');
    return { v };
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
  function sellCuttings(M, Wd, p) {
    if (banned(p.sp)) return 'That can\'t be sold here.';
    const S = S_(p.sp), why = cutState(p, S); if (why) return why;
    const n = cutCount(p), v = cutPrice(M, p) * n;
    p.leaf = Math.max(0.05, p.leaf * (1 - 0.05 * n)); p.biomass = Math.max(p.leaf + 0.02, p.biomass * (1 - 0.03 * n)); p.recoverH = Math.max(p.recoverH || 0, 36); p.cutTk = p.ageH;
    if (SIM.tlEv) SIM.tlEv(Wd, p, `${n} cuttings taken and sold`, 'act');
    pay(M, p.sp, v, 60);
    return { n, v };
  }
  // seed packs: 5 seeds a pack from a vault lot; each pack sold lowers the price of the next a little
  function sellSeeds(M, id, packs) {
    const e = (M.seeds || []).find(x => x.id === id); if (!e || e.n < 5) return 'You need at least 5 seeds in that lot.';
    if (banned(e.sp)) return 'Those can\'t be sold here.';
    const n = Math.min(packs || 1, Math.floor(e.n / 5)); let v = 0;
    for (let i = 0; i < n; i++) { const x = packPrice(M, e); pay(M, e.sp, x, 60); e.n -= 5; v += x; }
    return { name: e.name, n, v };
  }

  /* ---------- close the web shop in an older save (once) ---------- */
  // Store goods go back to the store, seeds to the vault. Potted plants and cuttings have no spot to go back to, so they
  // are bought at the shop's usual price with no fee. The launch cost comes back too. The brand stays.
  function fold(M) {
    const w = M && M.web; if (!w || w.folded) return null;
    const back = { cash: 0, refund: 0, goods: 0, seeds: 0, plants: 0, cuts: 0 };
    for (const L of w.list || []) {
      if (!(L.n > 0)) continue;
      if (L.kind === 'stock') { if (L.it && L.it.g > 0.01) { M.stockUid = (M.stockUid || 0) + 1; L.it.u = M.stockUid; (M.stock = M.stock || []).push(L.it); back.goods++; } continue; }
      const e = L.kind === 'seed' && (M.seeds || []).find(x => x.id === L.lot);
      if (e) { e.n += L.n * 5; back.seeds += L.n * 5; continue; }
      back.cash += (L.base || 0) * L.n * clamp(L.mul || 1.2, 1.2, 1.5);
      if (L.kind === 'plant') back.plants += L.n; else if (L.kind === 'cut') back.cuts += L.n;
    }
    back.cash = Math.round(back.cash);
    if (w.open) { back.refund = OPEN_COST; M.spent = Math.max(0, (M.spent || 0) - OPEN_COST); }
    M.money += back.cash + back.refund; M.earned = (M.earned || 0) + back.cash; M.sold = (M.sold || 0) + back.cash;
    const was = w.open; w.open = false; w.list = []; w.folded = 1;
    if (was) { w.back = back; SIM.log(M, `Your web shop is now part of Market > Sell. ${backTxt(w)}`, 'good'); }
    return was ? back : null;
  }
  // one line on what came back, for the log and the note in Sell
  function backTxt(w) {
    const b = w.back || {}, live = [b.plants && `${b.plants} plant${b.plants > 1 ? 's' : ''}`, b.cuts && `${b.cuts} cutting${b.cuts > 1 ? 's' : ''}`].filter(Boolean).join(' and ');
    return [b.refund && `Your $${b.refund} launch cost is refunded.`, b.cash && `${live ? `What was on the shelf (${live})` : 'What was on the shelf'} sold for $${b.cash}.`,
      b.goods && `${b.goods} product${b.goods > 1 ? 's are' : ' is'} back in your store.`, b.seeds && `${b.seeds} seeds are back in your vault.`, w.name && 'Your shop name and design are saved as your label.'].filter(Boolean).join(' ');
  }

  window.ESHOP = { STYLES, PALETTES, W, banned, demand, plantPrice, cutPrice, cutCount, packPrice, plantState, cutState, sellPlant, sellCuttings, sellSeeds, fold, backTxt };
})();

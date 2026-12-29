/* Competitions: after a few harvests you get invited to shows. Each invite names a class (giant fruit, superhot chilli,
   sweetest fruit, best plant, herb fair, new variety; the medical cup opens once you have harvested cannabis),
   a judging day far enough away to grow for it, an entry fee and prize money. You enter, choose the plant type you will
   grow for it, prep the plant (thin to one fruit, dry back for heat, groom), then submit it before judging.
   Scores come from the plant itself: genetics (pheno, breeding, rare traits), care (health) and your prep.
   ui.js plays the invites and the judging as cut scenes and shows everything under Notebook > Shows. */
(function () {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const hashF = (n) => { let x = (n | 0) * 2654435761 >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13; return (x >>> 0) / 4294967295; };
  const back = S => window.ORDERS && ORDERS.clinicOnly ? ORDERS.clinicOnly(S) : S.category === 'Cannabis';
  const fruitSet = p => (p.yieldMass || 0) > 0 && (p.stage === 'fruit' || p.stage === 'flower') && (p.fruitSet || 0) > 0 || p.stage === 'fruit';
  const GROUPS = [['tomato', 'Tomato'], ['pepper', 'Pepper'], ['melon', 'Melon'], ['gourd', 'Pumpkin'], ['squash', 'Zucchini'], ['cucumber', 'Cucumber'], ['eggplant', 'Aubergine'], ['strawberr', 'Strawberry']];
  const SWEET = [['tomato', 'Tomato', 6], ['strawberr', 'Strawberry', 8], ['melon', 'Melon', 11], ['blueberr', 'Blueberry', 12], ['fig', 'Fig', 16], ['grape', 'Grape', 17]];
  const inGroup = (S, k) => k === 'gourd' ? !!S.gourd && !S.zuc : k === 'squash' && S.gourd ? !!S.zuc : S.id.includes(k) || S.name.toLowerCase().includes(k);

  /* ---------- what each class measures ---------- */
  function fruitG(p, S, raw) { // the heaviest single fruit on the plant, in grams
    const F = (S.morph && S.morph.fruit) || { size: 3, shape: 'round' }; const pod = p.ph && p.ph.pod, fx = !raw && p.ph && p.ph.fx;
    if (S.gourd && window.GOURDS && !raw) return Math.max(0, ...GOURDS.weights(p, S).map(x => x.kg)) * 1000; // a pumpkin goes on the scales as it is
    if (S.melo && window.MELONS) return raw ? MELONS.C[S.melo].preset(S).kg * 1000 : Math.max(0, ...MELONS.weights(p, S).map(x => x.kg)) * 1000; // so does a melon
    let L = pod && pod.L ? pod.L : fx && fx.L ? fx.L : F.size, g;
    if (pod) g = 0.5 * L * Math.pow(Math.max(0.12, pod.W || 0.18) * L, 2) * 0.55; // hollow pod
    else if (fx && fx.EL) { const w = fx.EL > 1 ? L / fx.EL : L, t = fx.EL > 1 ? L : L * fx.EL; g = 0.52 * w * w * t * (1 - (fx.HOL || 0) * 0.45); }
    else if (/long|cuke|bean|banana/.test(F.shape)) g = 0.6 * L * Math.pow(L * 0.28, 2);
    else g = 0.52 * Math.pow(L, 3) * 0.95;
    if (raw) return g;
    const form = (p.ph && p.ph.form && p.ph.form.size) || 1, hid = (p.ph && p.ph.hid && p.ph.hid.size) || 1;
    const care = 0.55 + 0.45 * clamp(p.health / 100, 0, 1), best = 1 + 0.3 * hashF(p.id * 7 + 3);
    return g * form * hid * care * best * (1 - (p.ber || 0)) * ((p.comp && p.comp.prep === 'thin') ? 1.7 : 1);
  }
  function shu(p) { const pod = p.ph && p.ph.pod; if (!pod) return 0; return Math.round(pod.shu * (0.85 + 0.15 * clamp(p.health / 100, 0, 1)) * ((p.comp && p.comp.prep === 'heat') ? 1.2 : 1) / 100) * 100; }
  function brix(p, S) {
    const row = SWEET.find(([k]) => inGroup(S, k)), base = row ? row[2] : 8, cherry = /cherry|grape/i.test(S.name) ? 1.35 : 1;
    const form = (p.ph && p.ph.keeper) ? 1.08 : 1, light = clamp(0.7 + 0.4 * ((p.hx && p.hx.lit) ? p.hx.rel / p.hx.lit : 0.75), 0.75, 1.15);
    if (p.ph && p.ph.fx && p.ph.fx.BX) return +(p.ph.fx.BX * form * light * (0.75 + 0.3 * clamp(p.health / 100, 0, 1)) * (0.94 + 0.12 * hashF(p.id * 13 + 1)) + ((p.comp && p.comp.prep === 'dry') ? 1.5 : 0)).toFixed(1); // sugar is in the genes here
    return +(base * cherry * form * light * (0.75 + 0.3 * clamp(p.health / 100, 0, 1)) * (0.92 + 0.16 * hashF(p.id * 13 + 1)) + ((p.comp && p.comp.prep === 'dry') ? 1.5 : 0)).toFixed(1);
  }
  function looks(p) { // judges' points for a plant on the table
    const ph = p.ph || {}, issues = (p.issues || []).length;
    let s = p.health * 0.62 + clamp((p.ageH || 0) / 24 / 90, 0, 1) * 10 + (ph.keeper ? 5 : 0) + (ph.rare ? 8 : 0) + Math.min(10, (ph.mut || []).length * 5) - Math.min(12, issues * 4);
    s += ((p.comp && p.comp.prep === 'groom') ? 6 : 0) + 8 * hashF(p.id * 31 + 5);
    return clamp(Math.round(s), 0, 100);
  }
  function novelty(p) {
    const ph = p.ph || {}, c = ph.cross; if (!c || c.self) return 0;
    let s = 44 + Math.min(15, (c.gen || 1) * 5) + (ph.rare ? 14 : 0) + Math.min(12, (ph.mut || []).length * 6) + (ph.keeper ? 8 : 0) + p.health * 0.12;
    if (ph.pod && ph.pod.shu > 0 && ph.cap && ph.cap.ref && ph.pod.shu > ph.cap.ref.shu * 1.5) s += 6;
    s += ((p.comp && p.comp.prep === 'notes') ? 6 : 0) + 6 * hashF(p.id * 17 + 9);
    return clamp(Math.round(s), 0, 100);
  }
  function cup(p, S) {
    const ph = p.ph || {}, hid = ph.hid || {}, done = S.photo && S.photo.flowerDays ? clamp(p.stageH / 24 / S.photo.flowerDays, 0, 1) : 0.7;
    let s = p.health * 0.45 + done * 18 + ((hid.resin || 1) - 0.8) * 30 + ((hid.terp || 1) - 0.8) * 25 + (ph.rare ? 8 : 0) + (ph.keeper ? 5 : 0) + (ph.colour && ph.colour !== 'green' ? 3 : 0);
    s += ((p.comp && p.comp.prep === 'cure') ? 7 : 0) + 6 * hashF(p.id * 23 + 2);
    return clamp(Math.round(s), 0, 100);
  }

  /* ---------- the classes ---------- */
  const TYPES = {
    show: { name: 'Best plant in show', icon: '★', host: 'jun', unit: 'pts', lead: 40, minDays: 30, elig: S => !back(S) && S.lifecycle !== 'micro', ready: p => p.ageH >= 24 * 30, need: '30+ days old', metric: (p) => looks(p),
      prep: ['groom', 'Groom and stake for show', 'Clean leaves, neat stakes, the pot wiped down. Judges notice. +6 points.'], top: [76, 85, 92], tip: 'Health is most of the score. Rare phenos, mutations and a keeper add points; open problems cost points.' },
    giant: { name: 'Giant fruit', icon: '⚖', host: 'ines', unit: 'g', group: true, minDays: 70, elig: (S, cls) => !back(S) && S.yield && S.yield.part === 'fruit' && inGroup(S, cls), ready: p => fruitSet(p), need: 'fruit set on the plant', metric: (p, S) => Math.round(fruitG(p, S)), rel: true,
      prep: ['thin', 'Thin to one fruit', 'Remove every fruit but the best one so it gets all the sugar. Heaviest single fruit grows about 70% bigger; the rest of this crop is lost.'], top: [1.4, 2.0, 2.6], tip: 'Big-fruited genetics, top health, calcium (no blossom-end rot) and thinning to one fruit win this.' },
    superhot: { name: 'Superhot chilli', icon: '♨', host: 'priya', unit: 'SHU', minDays: 90, elig: S => !!(window.CAPS && CAPS.is(S)), ready: p => fruitSet(p) && !!(p.ph && p.ph.pod && p.ph.pod.shu > 0), need: 'pods set on the plant', metric: p => shu(p),
      prep: ['heat', 'Dry back for heat', 'Let it run a little dry while the pods ripen. Pods test about 20% hotter; costs the plant a little health.'], top: [280000, 800000, 1600000], tip: 'Heat is mostly genetics: chinense lines, then breed and select the hottest pods (Inferno phenos). Dry back before judging.' },
    flavour: { name: 'Sweetest fruit', icon: '◆', host: 'ines', unit: '°Bx', group: 'sweet', minDays: 70, elig: (S, cls) => !back(S) && S.yield && S.yield.part === 'fruit' && inGroup(S, cls), ready: p => fruitSet(p), need: 'fruit set on the plant', metric: (p, S) => brix(p, S), rel: true,
      prep: ['dry', 'Cut water before picking', 'Less water in the last days concentrates sugar: about +1.5 °Bx. A little stress on the plant.'], top: [1.12, 1.3, 1.5], tip: 'Sweet genetics (cherry types, keepers), strong light and health, then cut back water before picking.' },
    herb: { name: 'Herb and greens fair', icon: '❦', host: 'jun', unit: 'pts', minDays: 30, elig: S => !back(S) && (S.category === 'Herbs' || S.lifecycle === 'leafy'), ready: p => p.ageH >= 24 * 21, need: '21+ days old', metric: p => looks(p),
      prep: ['groom', 'Trim and mist for the table', 'Pick off tired leaves and mist it before judging. +6 points.'], top: [74, 84, 91], tip: 'Lush, healthy and problem-free wins. A rare leaf pheno helps.' },
    newvar: { name: 'New variety showcase', icon: '✚', host: 'mara', unit: 'pts', minDays: 90, elig: S => !back(S), ready: p => !!(p.ph && p.ph.cross && !p.ph.cross.self) && p.ageH >= 24 * 30, need: 'a plant from your own cross, 30+ days old', metric: p => novelty(p),
      prep: ['notes', 'Write up the breeding notes', 'A clear pedigree and what you selected for. +6 points.'], top: [70, 80, 90], tip: 'Only plants from your own crosses count. Later generations, rare traits and mutations score highest.' },
    cup: { name: 'Medical Cup', icon: '♛', host: 'noor', unit: 'pts', minDays: 100, med: true, elig: S => S.category === 'Cannabis', ready: p => p.stage === 'flower' && p.stageH >= 24 * 35, need: 'in flower, 5+ weeks in', metric: (p, S) => cup(p, S),
      prep: ['cure', 'Hand-trim and slow cure the sample', 'A careful trim and a slow jar cure for the judges\' sample. +7 points.'], top: [72, 82, 91], tip: 'Resin and terpene genetics, full health and a proper finish win cups. Hunt phenos and keep the best mother.' }
  };
  const TIERS = [
    { k: 'local', name: 'Local', fee: 20, prize: [220, 100, 45], lv: 0, xp: 60 },
    { k: 'regional', name: 'Regional', fee: 80, prize: [750, 320, 140], lv: 3, xp: 140 },
    { k: 'national', name: 'National', fee: 220, prize: [2200, 900, 350], lv: 6, xp: 300 }
  ];
  const HOSTS = { show: 'Riverside Grow Show', giant: 'County Heavyweights', superhot: 'Scorch Fest', flavour: 'Sweet Bench Awards', herb: 'Green Market Fair', newvar: 'Breeders\' Showcase', cup: 'The Back Room Cup' };
  const RIVALS = ['Big Al Ferreira', 'Mags Odell', 'Ravi Shah', 'the Petrov twins', 'Hollis Bay Growers', 'June Kwame', 'Tomasz Nowak', 'Bea Lindqvist', 'Captain Chilli', 'Old Man Ruiz', 'Sunrise Co-op', 'Noor Haddad', 'Fergus Dunne', 'Lotte de Vries', 'Kenji Mori'];

  function S0(M) { return M.comps || (M.comps = { list: [], next: 0, n: 0, wins: 0, trophies: [], invited: false }); }
  const clsName = (T, cls) => { if (!T.group) return ''; const g = (T.group === 'sweet' ? SWEET : GROUPS).find(x => x[0] === cls); return g ? g[1] : cls; };
  function title(c) { const T = TYPES[c.type], t = TIERS[c.tier]; return `${t.name} ${HOSTS[c.type]}${T.group ? ` · ${clsName(T, c.cls)}` : ''}`; }
  function eligible(c, S) { const T = TYPES[c.type]; return !!T && T.elig(S, c.cls); }
  // the typical value for a class, so rivals are set against what that crop normally does
  function typical(c, PL) {
    const T = TYPES[c.type]; if (!T.rel) return 1;
    if (c.type === 'giant' && c.cls === 'gourd') return [3200, 7000, 11500][c.tier]; // local tables see 4 kg pumpkins; at the national weigh-off only the giants place
    const pool = PL.filter(S => eligible(c, S)); if (!pool.length) return 1;
    if (c.type === 'giant') { const v = pool.map(S => fruitG({ id: 0, health: 100 }, S, true)).sort((a, b) => a - b); return v[Math.floor(v.length * 0.85)]; } // set against the big-fruited types: a cherry tomato can't win a heavyweight class
    const row = SWEET.find(([k]) => k === c.cls); return row ? row[2] : 8;
  }
  function rivals(c, PL) {
    const T = TYPES[c.type], top = T.top[c.tier] * (0.97 + 0.06 * hashF(c.id * 5 + 1)), typ = typical(c, PL), out = [];
    const names = RIVALS.slice().sort((a, b) => hashF(c.id * 3 + a.length) - hashF(c.id * 3 + b.length));
    for (let i = 0; i < 5; i++) { const k = i === 0 ? 1 : 0.96 - i * 0.06 - 0.05 * hashF(c.id * 11 + i); let v = top * k * typ; out.push({ who: names[i], v: T.unit === 'SHU' ? Math.round(v / 1000) * 1000 : T.unit === 'g' ? Math.round(v) : T.unit === '°Bx' ? +v.toFixed(1) : Math.round(v) }); }
    return out;
  }
  // which classes can be offered right now, and a judging date far enough out to grow for it
  function offer(M, o) {
    o = o || {}; const C = S0(M), PL = o.plants || window.PLANTS || [], lv = o.level || 1, und = !!o.med;
    const taken = new Set(C.list.filter(c => !c.done).map(c => c.type + (c.cls || '')));
    const kinds = Object.keys(TYPES).filter(k => (!TYPES[k].med || und) && !taken.has(k));
    const pick = o.type || kinds[Math.floor((o.rnd || Math.random)() * kinds.length)]; if (!pick) return null;
    const T = TYPES[pick]; let cls = null;
    if (T.group) { const list = (T.group === 'sweet' ? SWEET : GROUPS).filter(([k]) => PL.some(S => T.elig(S, k)) && !taken.has(pick + k)); if (!list.length) return null; cls = list[Math.floor((o.rnd || Math.random)() * list.length)][0]; }
    const wins = C.trophies.filter(t => t.place === 1); let tier = 0;
    if (lv >= TIERS[2].lv || wins.some(t => t.tier === 1)) tier = (o.rnd || Math.random)() < 0.5 ? 2 : 1; else if (lv >= TIERS[1].lv || wins.length) tier = (o.rnd || Math.random)() < 0.6 ? 1 : 0;
    if (o.tier != null) tier = o.tier;
    // time to grow: the fastest eligible crop's days to harvest plus three weeks of slack
    const days = PL.filter(S => T.elig(S, cls)).map(S => (window.TIMING && TIMING[S.id]) || 100);
    const lead = Math.round(Math.max(T.minDays, Math.min(150, (days.length ? Math.min(...days) : 90) + 21)));
    const c = { id: ++C.n, type: pick, cls, tier, open: M.hour, judge: M.hour + lead * 24, entered: false, sp: null, entry: null, done: false };
    C.list.push(c); return c;
  }
  function enter(M, id, sp) {
    const c = S0(M).list.find(x => x.id === id); if (!c || c.done) return 'Not open.';
    const t = TIERS[c.tier]; if (!c.entered) { if (M.money < t.fee) return `The entry fee is $${t.fee}.`; M.money -= t.fee; M.spent = (M.spent || 0) + t.fee; }
    c.entered = true; c.sp = sp || c.sp; return null;
  }
  function withdraw(M, id) { const C = S0(M); const c = C.list.find(x => x.id === id); if (!c) return; c.done = true; c.withdrawn = true; }
  function score(c, p, S) { const T = TYPES[c.type]; return T.metric(p, S); }
  function canSubmit(c, p, S) { const T = TYPES[c.type]; if (!eligible(c, S)) return 'Wrong class for this plant.'; if (p.health <= 0) return 'This plant is gone.'; if (!T.ready(p)) return `Needs ${T.need}.`; return null; }
  function submit(M, id, p, S) {
    const c = S0(M).list.find(x => x.id === id); if (!c || c.done || !c.entered) return 'Enter first.';
    const why = canSubmit(c, p, S); if (why) return why;
    c.entry = { pid: p.id, sp: S.id, name: S.name, v: score(c, p, S), h: M.hour, prep: !!(p.comp && p.comp.prep), ph: p.ph && window.PHENO ? PHENO.nameOf(p, S) : null };
    return null;
  }
  function prep(M, p, S, kind, W) {
    const T = Object.values(TYPES).find(x => x.prep[0] === kind); if (!T) return 'Unknown.';
    if (p.comp && p.comp.prep) return 'Already prepped.';
    if (kind === 'thin') { if (!fruitSet(p)) return 'Wait for fruit to set.'; if (S.gourd && window.GOURDS) { p.yieldMass *= GOURDS.count(p, S) > 1 ? 0.72 : 1; GOURDS.thin(p); } else if (S.melo && window.MELONS) { p.yieldMass *= MELONS.count(p, S) > 1 ? 0.72 : 1; MELONS.thin(p); } else p.yieldMass *= 0.4; }
    if (kind === 'heat' || kind === 'dry') { if (!fruitSet(p)) return 'Wait for fruit to set.'; p.health = Math.max(1, p.health - (kind === 'heat' ? 3 : 2)); if (p.rz) p.rz.water = Math.min(p.rz.water, p.rz.cap * 0.35); }
    if (kind === 'cure' && !(p.stage === 'flower' && p.stageH >= 24 * 35)) return 'Do this in late flower.';
    if (kind === 'notes' && !(p.ph && p.ph.cross && !p.ph.cross.self)) return 'Only for plants from your own crosses.';
    p.comp = { prep: kind, h: M.hour };
    return null;
  }
  // judging: your entry against the field. Returns the table, your place and the prize.
  function judge(M, id, PL, best) {
    const C = S0(M), c = C.list.find(x => x.id === id); if (!c || c.done) return null;
    if (best && (!c.entry || best.v > c.entry.v)) c.entry = best;
    const T = TYPES[c.type], t = TIERS[c.tier], field = rivals(c, PL);
    const table = field.concat(c.entry ? [{ who: 'You', v: c.entry.v, you: true, name: c.entry.name }] : []).sort((a, b) => b.v - a.v);
    const place = c.entry ? table.findIndex(r => r.you) + 1 : 0, prize = place >= 1 && place <= 3 ? t.prize[place - 1] : 0;
    c.done = true; c.place = place; c.prize = prize; c.table = table;
    if (place >= 1 && place <= 3) C.trophies.unshift({ h: M.hour, type: c.type, cls: c.cls, tier: c.tier, place, v: c.entry.v, unit: T.unit, name: c.entry.name, title: title(c) });
    if (place === 1) C.wins++;
    M.money += prize; M.earned = (M.earned || 0) + prize;
    return { c, T, t, table, place, prize, xp: place ? Math.round(t.xp * (place === 1 ? 1 : place === 2 ? 0.6 : place === 3 ? 0.4 : 0.15)) : 0 };
  }
  // judges' notes: why you placed where you did, and what would move you up
  function notes(r) {
    const { c, T, table } = r, me = table.find(x => x.you), top = table[0], out = [];
    if (!me) return ['No entry reached the table. Submit a plant before judging day.'];
    if (!c.entry.prep) out.push(`No show prep. ${T.prep[1]} next time: ${T.prep[2].split('.')[0].toLowerCase()}.`);
    if (!me.you || top !== me) { const gap = top.v - me.v; out.push(`${top.who} won with ${fmtV(top.v, T.unit)}, ${fmtV(gap, T.unit)} ahead of you.`); }
    out.push(T.tip);
    return out;
  }
  const fmtV = (v, u) => u === 'SHU' ? (v >= 1e6 ? (v / 1e6).toFixed(2) + 'M SHU' : Math.round(v / 1000) + 'k SHU') : u === 'g' ? (v >= 1000 ? (v / 1000).toFixed(2) + ' kg' : Math.round(v) + ' g') : u === '°Bx' ? (+v).toFixed(1) + ' °Bx' : Math.round(v) + ' pts';
  function open(M) { return S0(M).list.filter(c => !c.done); }
  window.COMPS = { TYPES, TIERS, HOSTS, S: S0, offer, enter, withdraw, submit, canSubmit, score, prep, judge, notes, open, title, eligible, rivals, fmtV, fruitG, shu, brix, looks, typical, clsName };
})();

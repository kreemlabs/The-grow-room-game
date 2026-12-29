/* Crossing engine: real two-copy genetics for any crop. A crop file (js/tomato.js is the first) describes its genes, what each
 * variety carries and what the genes look like; everything else lives here once: rolling bought seed, selfing, bagging, collecting
 * and buying pollen, hand crosses, saving seed, the seed vault, gene tests, picking single fruit, trial rows and naming a line.
 *
 * Add a crop with CROSS.add({ ... }) from a file loaded after this one. Fields (see js/tomato.js for a full example):
 *   id, noun, fruit, fruits     'tomato', 'tomato', 'fruit', 'fruits' (words used in messages)
 *   is(S)                       does this plant belong to the crop
 *   group(S), latin{}, compat(momGroup, dadGroup)   species groups and how readily they cross, 0-1. Leave out for a single species
 *   QL { K: [wild type 0/1, 'carrier text', drift] }  one-gene traits. 1 is dominant, 0 recessive. drift: how often bought seed hides a copy
 *   QM { K: ['ORATW', 'O', 0.02, text] }  a gene with more than two forms: letters strongest first, the usual one, how often store seed hides a weaker
 *                               copy, and the carrier text (or a function of the letter). preset().g gives 'O' or both copies, 'OA'. In pheno: h.show(K)
 *   roll(p, S, G, r)            optional last say on a bought seed's genes, r(k) = this seed's own 0-1 numbers
 *   QN { K: [lo, hi, default, drift] }     many-gene traits: two numbers, one from each parent, usually averaged
 *   AROMA [{ k, txt, w, dom... }]          first in the list wins when a plant carries two
 *   preset(S)                   { q, g, ar, f1 }: what this variety carries. Anything left out takes the default
 *   pheno(G, h)                 genes to a phenotype object P. h = { dom(k), rec(k), avg(k) }. P must hold every QN key plus cname, ripe [rgb]
 *   apply(p, S, P, G)           optional: write P onto the plant (size, yield, leaf). ph.fx is already set
 *   short(P), shape(P)          a short name ("Striped pink heart") and a longer shape phrase
 *   card(p, S, P, G, gate)      pheno card lines, each gate(level, text, label)
 *   RARES [{ k, name, val, rv, txt }], rare(G, P)   named finds that come from gene combinations
 *   size                        the QN key for fruit size, on a log2 scale
 *   looks [K], lookAmp {K: x}   QN keys that differ a little between fruit on one plant, and by how much (share of the range, usually 0.028)
 *   test { key, cost, verb, sd, txt(P), grade(P), tip }   the number you can only learn by testing a fruit
 *   ripeDays(S), nodes          days from cross to seed; nodes needed before flowers can be bagged
 *   swap /re/                   names sold as pollen vials
 *   names(P) [[first], [second]]   words for suggested line names
 *   val(P, S)                   price multiplier
 *   brings(S) [{ txt, how }], tier(S) 1-4   what a variety adds to a cross, and how hard it is to work with. Read them with CROSS.brings and CROSS.tier
 *   inside(P) [[icon, title, sub]], traits [[head, list]]   lines for the cut view, and which traits are dominant or recessive
 *   cut(kit, o)                 the 3D cut view (js/fruitcut.js has the kit; js/tomshape.js an example)
 * Crops picked for their leaves (js/herbs.js): leaf: 1, spike 'flower spike'. Seed then comes from the flower spikes, tests are done on a growing plant, and:
 *   smell(P)                    the whole scent as text, when it is more than AROMA      nose(P) a one or two word scent for the odds
 *   kin(momGroup, dadGroup)     the group of the children, when a cross makes a new one (sterile hybrids)
 *   double { cost, can(G), to } a lab doubles the chromosomes of a sterile hybrid: which groups, and what they become
 *   model { whole(P, v) }       a 3D group to look at and to photograph, in place of a fruit to cut
 * On a plant: p.ph.gx = its genes, p.ph.fx = what they look like. */
(function () {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), DAY = 24, mainOf = G => (G && G.main) || G;
  const L = [], byCrop = {};
  const of = S => S ? L.find(D => D.is(S)) || null : null;
  const sp = id => window.SIM ? SIM.species(id) : (window.PLANTS || []).find(s => s.id === id);
  function hashN(a, b) { let h = Math.imul((a | 0) ^ 0x9e3779b9, 2654435761) ^ Math.imul((b | 0) + 0x7f4a7c15, 2246822519); h ^= h >>> 15; h = Math.imul(h, 3266489917); h ^= h >>> 13; h = Math.imul(h, 668265263); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
  const seedInt = p => Math.floor((p.seed || 0.5) * 4294967295) | 0;
  const grp = (D, S) => D.group ? D.group(S) : 'x', gof = (D, p, S) => (p.ph && p.ph.gx && p.ph.gx.grp) || grp(D, S), /* a hybrid can belong to another group than its mother's variety */ compat = (D, a, b) => D.compat ? D.compat(a, b) : 1;

  function add(D) {
    D.kq = Object.keys(D.QN); D.kg = Object.keys(D.QL); D.QM = D.QM || {}; D.km = Object.keys(D.QM); D.ka = D.kg.concat(D.km); D.fruit = D.fruit || 'fruit'; D.fruits = D.fruits || 'fruits'; D.looks = D.looks || []; D.RARES = D.RARES || [];
    byCrop[D.id] = D; L.push(D);
    if (window.PHENO && PHENO.RARE) for (const r of D.RARES) if (!PHENO.RARE.some(x => x.k === r.k)) PHENO.RARE.push(Object.assign({ w: 0, who: () => false }, r)); // never rolled at random: only the genes make them
    return D;
  }

  /* ---------- genes ---------- */
  function fill(D, G) { // genes added after a save was made get the wild type
    G.q = G.q || {}; G.g = G.g || {};
    for (const k of D.kq) if (!G.q[k]) G.q[k] = [D.QN[k][2], D.QN[k][2]];
    for (const k of D.kg) if (!G.g[k]) G.g[k] = [D.QL[k][0], D.QL[k][0]];
    for (const k of D.km) if (!G.g[k]) G.g[k] = [D.QM[k][1], D.QM[k][1]];
    if (!G.ar) { const a = D.AROMA[D.AROMA.length - 1].k; G.ar = [a, a]; }
    return G;
  }
  const cl = (D, k, v) => +clamp(v, D.QN[k][0], D.QN[k][1]).toFixed(3);
  function full(D, S) { const P = D.preset(S), q = {}, g = {}; for (const k of D.kq) q[k] = P.q && P.q[k] != null ? P.q[k] : D.QN[k][2]; for (const k of D.kg) g[k] = P.g && P.g[k] != null ? P.g[k] : D.QL[k][0]; for (const k of D.km) g[k] = P.g && P.g[k] || D.QM[k][1]; return Object.assign({}, P, { q, g, ar: P.ar || D.AROMA[D.AROMA.length - 1].k }); }
  // a bought seed: true to type apart from small differences and the odd hidden copy. An F1 hybrid carries two different sets
  function roll(D, p, S) {
    const P = full(D, S), sd = seedInt(p), r = k => hashN(sd, 6000 + k), gs = k => Math.sqrt(-2 * Math.log(Math.max(1e-6, r(k)))) * Math.cos(6.2832 * r(k + 1));
    const G = { c: D.id, q: {}, g: {}, ar: [P.ar, P.ar2 || P.ar], grp: grp(D, S) }, wide = P.f1 ? 1 : 0; if (P.f1) G.f1 = 1;
    D.kq.forEach((k, i) => { const [lo, hi, , dr] = D.QN[k], s = (hi - lo) * (dr == null ? 0.03 : dr), h = wide ? (hashN(k.charCodeAt(0) * 31 + (k.charCodeAt(1) || 0), S.id.length * 7 + S.id.charCodeAt(S.id.length - 1)) - 0.5) * (hi - lo) * 0.16 : 0; const a = P.q[k] + gs(i * 7) * s, b = r(i * 7 + 3) < 0.6 ? P.q[k] + gs(i * 7 + 4) * s : a; G.q[k] = [cl(D, k, a + h), cl(D, k, b - h)]; });
    D.kg.forEach((k, i) => { const v = P.g[k], dr = D.QL[k][2] == null ? 0.02 : D.QL[k][2], het = P.het && P.het.includes(k) || r(400 + i) < dr * (wide ? 3 : 1); G.g[k] = het ? (v ? [1, 0] : [0, D.QL[k][0] ? 0 : 1]) : [v, v]; if (het && !v && !(P.het && P.het.includes(k))) G.g[k] = [v, v]; }); // a store seed can hide a recessive copy, never lose its own look
    D.km.forEach((k, i) => { const [al, , dr] = D.QM[k], s = String(P.g[k]), a = s[0], b = s[1] || a, w = al.slice(al.indexOf(a) + 1); G.g[k] = a === b && w && r(600 + i) < (dr || 0) * (wide ? 3 : 1) ? [a, w[Math.floor(r(640 + i) * w.length)]] : [a, b]; });
    if (r(500) < 0.05) G.ar[1] = D.AROMA[Math.floor(r(501) * D.AROMA.length)].k;
    if (D.roll) D.roll(p, S, G, r);
    return G;
  }
  function gamete(D, G, rnd) { fill(D, G); const o = { q: {}, g: {} }; for (const k of D.kq) o.q[k] = G.q[k][rnd() < 0.5 ? 0 : 1]; for (const k of D.ka) o.g[k] = G.g[k][rnd() < 0.5 ? 0 : 1]; o.ar = G.ar[rnd() < 0.5 ? 0 : 1]; return o; }
  function child(D, mom, dad, rnd) {
    const a = gamete(D, mom, rnd), b = gamete(D, dad, rnd), G = { c: D.id, q: {}, g: {}, ar: [a.ar, b.ar], grp: D.kin ? D.kin(mom.grp, dad.grp) : mom.grp };
    for (const k of D.kq) { const s = (D.QN[k][1] - D.QN[k][0]) * 0.012; G.q[k] = [cl(D, k, a.q[k] + (rnd() - 0.5) * s), cl(D, k, b.q[k] + (rnd() - 0.5) * s)]; }
    for (const k of D.kg) { G.g[k] = [a.g[k], b.g[k]]; if (rnd() < 0.0015) G.g[k][rnd() < 0.5 ? 0 : 1] ^= 1; } // a rare spontaneous mutation
    for (const k of D.km) { G.g[k] = [a.g[k], b.g[k]]; if (rnd() < 0.0015) { const al = D.QM[k][0].replace(G.g[k][0], ''); G.g[k][0] = al[Math.floor(rnd() * al.length)] || G.g[k][0]; } }
    return G;
  }
  // share of genes where both copies match: how true the plant breeds if you self it
  function stability(D, G) { let n = 1, s = G.ar[0] === G.ar[1] ? 1 : 0; for (const k of D.ka) { n++; if (G.g[k][0] === G.g[k][1]) s++; } for (const k of D.kq) { n++; if (Math.abs(G.q[k][0] - G.q[k][1]) <= (D.QN[k][1] - D.QN[k][0]) * 0.045) s++; } return s / n; }
  function pheno(D, G) {
    fill(D, G); const h = { dom: k => G.g[k][0] || G.g[k][1] ? 1 : 0, rec: k => !G.g[k][0] && !G.g[k][1], avg: k => (G.q[k][0] + G.q[k][1]) / 2, both: k => G.g[k][0] && G.g[k][1] ? 1 : 0, show: k => { const al = D.QM[k][0], [a, b] = G.g[k]; return al.indexOf(a) <= al.indexOf(b) ? a : b; } };
    const P = {}; for (const k of D.kq) P[k] = h.avg(k); const ia = D.AROMA.findIndex(a => a.k === G.ar[0]), ib = D.AROMA.findIndex(a => a.k === G.ar[1]); P.aroma = G.ar[ia <= ib ? 0 : 1]; P.aroma2 = ia === ib ? null : G.ar[ia <= ib ? 1 : 0]; P.grp = G.grp; P.crop = D.id; P.stab = stability(D, G);
    return Object.assign(P, D.pheno(G, h, P));
  }
  const aro = (D, k) => D.AROMA.find(a => a.k === k) || D.AROMA[D.AROMA.length - 1];
  const smell = (D, P) => D.smell ? D.smell(P) : aro(D, P.aroma).txt + (P.aroma2 ? `, with a hint of ${aro(D, P.aroma2).w}` : '');
  const cap1 = s => s ? s[0].toUpperCase() + s.slice(1) : s;

  function attach(p, S) { const D = of(S); if (!D || !p.ph) return null; if (!p.ph.gx) p.ph.gx = roll(D, p, S); return apply(p, S); }
  function apply(p, S) {
    const D = of(S), ph = p.ph, G = ph.gx, P = pheno(D, G); ph.fx = P;
    const rk = D.rare ? D.rare(G, P) : null; if (rk) ph.rare = rk; else if (ph.rare && D.RARES.some(r => r.k === ph.rare)) ph.rare = null;
    ph.fruitCol = P.ripe; ph.smell = smell(D, P); ph.name = cap1(D.short(P)); ph.leafW = 1;
    if (window.PHENO) { const h = PHENO.hidden(p, S); if (h.vig0 == null) h.vig0 = h.vig; const het = ph.cross ? 1 - P.stab : G.f1 ? 0.5 : 0; h.vig = +(h.vig0 * (1 + 0.14 * clamp(het, 0, 0.8))).toFixed(3); } // hybrid vigour: the more the two sets of genes differ, the faster it grows
    if (D.apply) D.apply(p, S, P, G);
    return P;
  }
  const phOf = (p, S) => { if (!p.ph && window.PHENO) PHENO.assign(p, S); return (p.ph && p.ph.fx) || attach(p, S); };

  /* ---------- one plant's fruit: six you can pick, cut and test ---------- */
  const NPICK = 6, flushSeed = p => seedInt(p) ^ Math.imul((p.harvests || 0) + 1, 7919);
  function pick(p, j) {
    const S = sp(p.sp), D = of(S), P = phOf(p, S), sd = flushSeed(p), h = k => hashN(sd + j * 131, 7100 + k), z = k => (h(k) + h(k + 40) + h(k + 80)) * 2 - 3, odd = Math.floor(hashN(sd, 7050) * NPICK) === j ? 1 : 0; // z: about -2 to 2. One fruit in six strays further than its siblings
    const look = {}, Q = Object.assign({}, P), put = (k, d) => { look[k] = d; Q[k] = cl(D, k, P[k] + d); };
    D.looks.forEach((k, i) => { const [lo, hi, d0] = D.QN[k]; if (Math.abs(P[k] - lo) > (hi - lo) * 0.05 || d0 > lo) put(k, z(10 + i) * (hi - lo) * (D.lookAmp && D.lookAmp[k] || 0.028) * (1 + odd * 1.2)); });
    if (D.size) put(D.size, z(1) * (0.1 + odd * 0.12)); let dT = 0; if (D.test) { dT = z(2) * D.test.sd * (1 + odd * 0.6); Q[D.test.key] = cl(D, D.test.key, P[D.test.key] + dT); }
    if (D.fruitOf) D.fruitOf(Q, P); return { j, P: Q, look, dT, v: 12 * Math.floor(hashN(sd, 7090) * 40) + Math.floor(h(6) * 12) };
  }
  const canPick = p => p.health > 0 && p.stage !== 'seedling' && (p.nodes || 0) >= 4; // leaf crops: big enough to take a sprig from
  const book = p => { const f = p.harvests || 0; if (!p.fxB || p.fxB.f !== f) p.fxB = { f, cut: [], t: [] }; return p.fxB; };
  function testFruit(G, p, j) {
    const M = mainOf(G), D = of(sp(p.sp)), b = book(p); if (D.leaf ? !canPick(p) : (p.ripe || 0) < 0.9) return D.leaf ? 'Too young: let it grow a few pairs of leaves first.' : 'Too green to test: wait for full colour.'; if (b.t.includes(j)) return 'Already tested.'; if ((M.money || 0) < D.test.cost) return `Costs $${D.test.cost}.`;
    M.money -= D.test.cost; b.t.push(j); return null;
  }

  /* ---------- pollen, bags and crosses ---------- */
  const inFlower = p => p.health > 0 && (p.stage === 'flower' || p.stage === 'fruit'), copy = o => JSON.parse(JSON.stringify(o));
  const strainOf = (p, S) => (p.ph && p.ph.cross && p.ph.cross.line) || S.name;
  function snap(p, S) { phOf(p, S); const c = p.ph.cross; return { sp: p.sp, strain: strainOf(p, S), name: window.PHENO ? PHENO.nameOf(p, S) : S.name, gx: copy(p.ph.gx), grp: gof(of(S), p, S), gen: (c && c.gen) || 0, id: p.id }; }
  const pollen = G => window.BREED ? BREED.pollen(G) : (mainOf(G).pollen = mainOf(G).pollen || []), bank = G => window.BREED ? BREED.bank(G) : (mainOf(G).seeds = mainOf(G).seeds || []);
  const pollenFor = (G, D, p) => pollen(G).filter(e => e.gx === D.id && (!p || e.seed !== p.id));
  const spend = (M, c) => { M.money -= c; M.spent = (M.spent || 0) + c; }, tl = (G, p, t) => { if (SIM.tlEv) SIM.tlEv(G, p, t, 'act'); };
  const BAG = 2, TEST = 15;
  function canBag(G, p) { const D = of(sp(p.sp)); if (!D || p.health <= 0) return 'Not this plant.'; if (p.fxBag) return 'Already bagged.'; if (p.stage === 'seedling' || p.stage === 'veg' && p.nodes < (D.nodes || 6)) return D.leaf ? 'Too small: bag a flower spike once buds form.' : 'Too small: bag a flower truss once buds form.'; if (mainOf(G).money < BAG) return `Costs $${BAG}.`; return null; }
  function bag(G, p) { const why = canBag(G, p); if (why) return why; const M = mainOf(G), D = of(sp(p.sp)); spend(M, BAG); p.fxBag = { h: M.hour }; SIM.log(G, `${sp(p.sp).name}: tied a fine mesh bag over some flowers. No bee gets in, so their ${D.fruits} give pure seed of this plant.`, 'good'); tl(G, p, 'Bagged flowers'); return null; }
  function unbag(G, p) { if (!p.fxBag) return 'No bag on.'; delete p.fxBag; SIM.log(G, `${sp(p.sp).name}: took the mesh bag off.`); return null; }
  function canCollect(G, p) { if (!of(sp(p.sp))) return 'Not this plant.'; if (!inFlower(p)) return 'No open flowers yet.'; if ((mainOf(G).hour || 0) - (p.fxPollH == null ? -999 : p.fxPollH) < DAY) return 'Collected today: new flowers open tomorrow.'; return null; }
  function vial(G, D, id, sn, g) { const M = mainOf(G), P = pollen(G); let e = P.find(x => x.seed === id); if (e) { e.g += g; e.h = M.hour; e.src = sn; return e; } M.pollenUid = (M.pollenUid || 0) + 1; e = { id: M.pollenUid, seed: id, g, h: M.hour, src: Object.assign(sn, { fem: true }), gx: D.id, label: `✿ ${cap1(D.noun)} pollen · ${sn.name}` }; P.push(e); return e; }
  function collect(G, p) { const why = canCollect(G, p); if (why) return why; const S = sp(p.sp), D = of(S), g = 2 + Math.min(3, Math.round(p.biomass / 40)), e = vial(G, D, p.id, snap(p, S), g); p.fxPollH = mainOf(G).hour; SIM.log(G, `${D.collectTxt || 'Tapped pollen off the open flowers into a vial'}: ${g} doses of ${strainOf(p, S)}. Kept cool and dry it lasts for months.`, 'good'); tl(G, p, 'Pollen collected'); return e; }
  function canCross(G, p) { if (!of(sp(p.sp))) return 'Not this plant.'; if (p.health <= 0) return 'Dead plant.'; if (!inFlower(p)) return 'Wait for flower buds: cross a bud just before it opens.'; if (p.fxX) return 'A cross is already ripening on this plant.'; return null; }
  // hand cross: open a bud before its own pollen is ripe, take the anthers out, brush on the other pollen, tag it
  function cross(G, p, pid) {
    const why = canCross(G, p); if (why) return why; const S = sp(p.sp), D = of(S), M = mainOf(G), e = pollen(G).find(x => x.id === pid && x.gx === D.id);
    if (!e) return `Choose ${D.noun} pollen.`; if (e.src.id === p.id) return 'That is this plant\'s own pollen: bag some flowers to self it instead.'; if (e.g < 1) return 'That vial is empty.';
    const k = compat(D, gof(D, p, S), e.src.grp), rare = !!D.leaf && k > 0 && k < 0.1; e.g -= 1; const ok = Math.random() < (k === 0 ? 0 : rare ? k * 3 : 0.35 + 0.6 * k); // rare: a sterile hybrid or a very distant relative, a seed or two if you are lucky
    p.fxX = { h: M.hour, dad: copy(e.src), ok, k, n: ok ? rare ? 1 + Math.floor(Math.random() * 3) : Math.round(6 + 16 * k + Math.random() * 10) : 0 };
    SIM.log(G, `${strainOf(p, S)}: opened a bud, took out its anthers and brushed on pollen from ${e.src.name}, then tied on a tag. ${k === 0 ? 'These two species don\'t cross this way round: it will drop.' : rare ? 'These two almost never set seed together. Worth a try, but expect to repeat it.' : k < 0.6 ? 'Different species: the cross may not take.' : D.leaf ? 'If it takes, small seeds fill in the tagged flower cups over the next month.' : `If it takes, the tagged ${D.fruit} swells in a week or two.`}`, 'good'); tl(G, p, `Hand-crossed with ${e.src.name}`); return null;
  }
  function crossState(G, p) {
    const X = p.fxX; if (!X) return null; const S = sp(p.sp), D = of(S), d = ((mainOf(G).hour || 0) - X.h) / DAY, need = Math.round(D.ripeDays ? D.ripeDays(S) : ((S.photo && S.photo.ripenDays) || 50) * 0.8 + 10);
    if (d < 7) return { k: 'wait', txt: `Tagged ${Math.floor(d)} day${Math.floor(d) === 1 ? '' : 's'} ago: waiting to see if it sets.` };
    if (!X.ok) return { k: 'fail', txt: 'The tagged flower dropped: the cross did not take. Try again on a fresh bud.' };
    if (d < need) return { k: 'grow', txt: `The tagged ${D.spike || D.fruit} is ${D.leaf ? 'setting seed' : 'swelling'}: about ${Math.ceil(need - d)} days until its seed is ripe.` };
    return { k: 'ripe', txt: `The tagged ${D.spike || D.fruit} is ripe: save its seeds.` };
  }

  /* ---------- saving seed ---------- */
  const openRate = (W, D) => (W && W.outdoor ? 0.2 : W && W.room && W.room.fan > 0.2 ? 0.05 : 0.03) * ((D && D.outcross) || 1);
  const SPIKE = 28 * DAY, AGAIN = 21 * DAY; // leaf crops: seed is ripe four weeks into flower, and a new lot every three weeks after
  const sterile = p => !!(p.ph && p.ph.fx && p.ph.fx.sterile);
  function leafSave(G, p, D, cs) {
    if (sterile(p)) return 'A sterile hybrid: it flowers but sets no seed. Take cuttings, or have its chromosomes doubled.'; if (p.stage !== 'flower') return cs && cs.k !== 'fail' ? cs.txt : `No ${D.spike}s yet. Let it flower for about four weeks.`;
    if (p.stageH < SPIKE) return `The ${D.spike}s are still filling: about ${Math.ceil((SPIKE - p.stageH) / DAY)} days until the seed is ripe.`; const w = p.fxSavH == null ? 0 : AGAIN - ((mainOf(G).hour || 0) - p.fxSavH); return w > 0 ? `Seed saved. The next lot ripens in about ${Math.ceil(w / DAY)} days.` : null;
  }
  function canSave(G, p) {
    const D = of(sp(p.sp)); if (!D) return 'Not this plant.'; const cs = crossState(G, p); if (cs && cs.k === 'ripe') return null; if (D.leaf) return leafSave(G, p, D, cs); if (p.stage !== 'fruit') return cs && cs.k !== 'fail' ? cs.txt : `No ripe ${D.fruits} yet.`;
    if ((p.ripe || 0) < 0.9) return `Seeds need fully ripe ${D.fruits}: wait for full colour.`; if ((p.fxSaved == null ? -1 : p.fxSaved) === (p.harvests || 0)) return 'Seed already saved from this flush.'; return null;
  }
  function store(G, e) { const M = mainOf(G); M.seedUid = (M.seedUid || 0) + 1; Object.assign(e, { id: M.seedUid, h: M.hour, fem: true }); bank(G).unshift(e); return e; }
  // picking a fruit for seed: part of what set it apart sits on one gene copy, so some seedlings carry it and some don't
  function starred(D, mom, st) { const q = fill(D, mom.gx).q; for (const k in st.look) q[k][1] = cl(D, k, q[k][1] + st.look[k] * 0.85); if (D.test) q[D.test.key][1] = cl(D, D.test.key, q[D.test.key][1] + st.dT * 0.7); }
  function saveSeeds(G, p, W) {
    const why = canSave(G, p); if (why) return why; const S = sp(p.sp), D = of(S), mom = snap(p, S), cs = crossState(G, p); let e;
    if (cs && cs.k === 'ripe') { const dad = p.fxX.dad; e = store(G, { gx: D.id, sp: p.sp, name: dad.strain === mom.strain ? `${mom.strain} (sib cross)` : `${mom.strain} × ${dad.strain}`, mom, dad, n: p.fxX.n, gen: Math.max(mom.gen, dad.gen || 0) + 1, kind: 'cross' }); delete p.fxX; }
    else {
      p.fxSaved = p.harvests || 0; if (D.leaf) p.fxSavH = mainOf(G).hour; else p.yieldMass *= 0.95; const n = Math.round(14 + Math.min(26, (p.yieldMass || 10) * 0.4)), bagged = !!p.fxBag, b = p.fxB && p.fxB.f === (p.harvests || 0) ? p.fxB : null, star = b && b.seed != null ? pick(p, b.seed) : null;
      const nb = bagged ? [] : (W && W.plants || []).filter(q => q !== p && inFlower(q) && of(sp(q.sp)) === D && compat(D, gof(D, p, S), gof(D, q, sp(q.sp))) > 0.3).slice(0, 4), op = nb.map(q => ({ src: snap(q, sp(q.sp)), w: openRate(W, D) / nb.length }));
      if (star) starred(D, mom, star); e = store(G, { gx: D.id, sp: p.sp, name: `${mom.strain}${star ? ` · picked ${D.fruit}` : ''}${bagged ? ' · bagged' : ' · open-pollinated'}`, mom, dad: mom, op, n, gen: mom.gen + 1, kind: bagged ? 'self' : 'op' });
    }
    SIM.log(G, e.kind === 'cross' ? `Seeds: ${e.n} seeds of ${e.name} (F${e.gen}) went into your seed vault. First-cross plants look alike; grow their seeds on (F2) to see every mix.` : e.kind === 'self' ? `Seeds: ${e.n} pure seeds of ${mom.strain} from the bagged ${D.leaf ? 'flowers' : D.fruits}.` : `Seeds: ${e.n} seeds saved.${e.op.length ? ` Open-pollinated: about ${Math.round(openRate(W, D) * 100)}% may be crossed with your other flowering plants of the same kind. Bag some flowers next time for pure seed.` : ''}`, 'good'); tl(G, p, 'Seeds saved'); return e;
  }
  const crossInfo = (e, dad, strayed) => { const self = dad.id === e.mom.id && !strayed; return { mom: e.mom.strain, dad: strayed ? dad.strain + ' (stray pollen)' : dad.strain, self, gen: e.gen, line: self ? e.mom.strain : dad.strain === e.mom.strain ? e.mom.strain : `${e.mom.strain} × ${dad.strain}` }; };
  function seedling(D, e, rnd) { let dad = e.dad; if (e.op && e.op.length) { let r = rnd(); for (const o of e.op) { if (r < o.w) { dad = o.src; break; } r -= o.w; } } return { G: child(D, e.mom.gx, dad.gx, rnd), cross: crossInfo(e, dad, dad !== e.dad) }; }
  // planting from the vault: a seedling gets its genes from both parents, a cutting is the same plant again
  function assign(G, p, S, seed) {
    const D = of(S); if (!D || typeof seed !== 'string' || !/^bank:/.test(seed)) return; const id = +seed.slice(5), B = bank(G), e = B.find(x => x.id === id && x.n > 0 && x.gx === D.id); if (!e) return;
    if (!p.ph && window.PHENO) PHENO.assign(p, S); const k = e.kind === 'cut' ? { G: copy(e.mom.gx), cross: e.cross ? copy(e.cross) : null } : seedling(D, e, Math.random);
    p.ph.gx = k.G; p.ph.rare = null; if (k.cross) p.ph.cross = k.cross; p.ph.drift = 'high'; p.bred = e.id; p.seedType = e.kind === 'cut' ? 'cut' : 'bred'; if (e.fs != null) p.seed = e.fs; apply(p, S);
    if (e.kind === 'cut') { delete p.germ; delete p.germH; Object.assign(p, { stage: 'veg', stageH: 0, ageH: 24 * 21, biomass: 1.2, leaf: 0.6, height: 10, baseH: 10, natH: 10, nodes: 4, nodeProg: 4 }); } // a rooted cutting: no seedling stage
    e.n--; if (e.n <= 0) B.splice(B.indexOf(e), 1);
  }
  const swap = D => !D.swap ? [] : (window.PLANTS || []).filter(s => D.is(s) && D.swap.test(s.name) && (!window.STRAINS || !STRAINS.open || STRAINS.open((window.GAME && GAME.main && GAME.main()) || (window.GAME && GAME.get && GAME.get()), s))).map(s => ({ sp: s.id, name: s.name, cost: 6 + Math.round((s.seedCost || 3) * 2) }));
  function buyPollen(G, spId) {
    const S = sp(spId), D = of(S), st = D && swap(D).find(x => x.sp === spId); if (!st) return 'Not sold.'; const M = mainOf(G); if (M.money < st.cost) return 'Not enough money'; spend(M, st.cost);
    const t = { id: -1 - Math.floor(Math.random() * 1e6), sp: spId, seed: Math.random(), stage: 'veg', ageH: 0, stageH: 0, health: 100, biomass: 10 }; PHENO.assign(t, S); const sn = snap(t, S); sn.name = S.name; const e = vial(G, D, 'swap' + ((M.pollenUid || 0) + 1), sn, 3); SIM.log(G, `Bought a vial of ${S.name} pollen from a seed swap (3 doses).`, 'good'); return e;
  }

  /* ---------- trial rows ----------
     The part of breeding home gardens have no room for: sow a whole family at once, look at every fruit, keep the best.
     A neighbour's allotment grows them; you get back what each one looked like, and take cuttings or seed from the ones you want. */
  const SIZES = [6, 12, 24], ROW = 3;
  const trials = M => (M.trials = M.trials || []), rowCost = n => 10 + n * ROW, trialDays = D => D.trialDays || 45;
  function canTrial(G, e, n) { const M = mainOf(G), D = byCrop[e.gx]; if (!D || e.kind === 'cut') return 'Needs seed.'; if (trials(M).filter(t => !t.done).length >= 2) return 'Both trial rows are in use. Finish one first.'; if (e.n < n) return `Only ${e.n} seeds.`; if (M.money < rowCost(n)) return `Costs $${rowCost(n)}.`; return null; }
  function startTrial(G, eid, n) {
    const M = mainOf(G), B = bank(G), e = B.find(x => x.id === eid); if (!e) return 'Seed not found.'; const why = canTrial(G, e, n); if (why) return why; const D = byCrop[e.gx]; spend(M, rowCost(n)); const list = [];
    for (let i = 0; i < n; i++) { const k = seedling(D, e, Math.random); list.push({ gx: k.G, x: k.cross, s: +Math.random().toFixed(6) }); } e.n -= n; if (e.n <= 0) B.splice(B.indexOf(e), 1);
    M.trialUid = (M.trialUid || 0) + 1; const t = { id: M.trialUid, crop: D.id, sp: e.sp, name: e.name, gen: e.gen, h: M.hour, list }; trials(M).unshift(t); SIM.log(M, `Trial row: ${n} seedlings of ${e.name} went into the allotment. They ${D.leaf ? 'are ready to judge' : 'fruit'} in about ${trialDays(D)} days.`, 'good'); return t;
  }
  const trialAt = (G, t) => clamp(((mainOf(G).hour || 0) - t.h) / DAY / trialDays(byCrop[t.crop]), 0, 1);
  function trialPlant(t, i) { // one plant of a row, as a plant the rest of the game understands
    const o = t.list[i], S = sp(t.sp), D = byCrop[t.crop], p = { id: 900000 + t.id * 100 + i, sp: t.sp, seed: o.s, stage: D.leaf ? 'veg' : 'fruit', ripe: 1, nodes: 12, ageH: 9999, stageH: 999, health: 100, biomass: 100, harvests: 0 }; PHENO.assign(p, S); p.ph.gx = copy(o.gx); p.ph.rare = null; p.ph.cross = o.x; attach(p, S); return p;
  }
  const KEEP = 3;
  function trialKeep(G, tid, i, how) {
    const M = mainOf(G), t = trials(M).find(x => x.id === tid); if (!t || trialAt(G, t) < 1) return 'Not ripe yet.'; const o = t.list[i]; if (!o) return 'Not found.'; if (o[how]) return how === 'cut' ? 'You already took cuttings of this one.' : 'You already saved its seed.';
    if (how === 'cut' && t.list.filter(x => x.cut).length >= KEEP) return `You can take cuttings from ${KEEP} plants in a row.`;
    const S = sp(t.sp), D = byCrop[t.crop], p = trialPlant(t, i), mom = snap(p, S), nm = window.PHENO ? PHENO.nameOf(p, S) : D.short(p.ph.fx); o[how] = 1;
    const e = how === 'cut' ? store(G, { gx: D.id, sp: t.sp, name: `${nm} · cuttings`, mom, dad: mom, n: 3, gen: t.gen, kind: 'cut', cross: o.x, fs: o.s }) : store(G, { gx: D.id, sp: t.sp, name: `${mom.strain} · ${nm}`, mom, dad: mom, op: [], n: 16, gen: t.gen + 1, kind: 'self' });
    SIM.log(M, how === 'cut' ? `Took 3 cuttings of plant ${i + 1}, ${nm}. Each grows into the same plant.` : `Saved 16 seeds from plant ${i + 1}, ${nm}.`, 'good'); return e;
  }
  function trialTaste(G, tid, i) { const M = mainOf(G), t = trials(M).find(x => x.id === tid), D = t && byCrop[t.crop]; if (!t || !D.test || !t.list[i]) return 'Not found.'; if (t.list[i].t) return 'Already tasted.'; if ((M.money || 0) < D.test.cost) return `Costs $${D.test.cost}.`; spend(M, D.test.cost); t.list[i].t = 1; return null; }
  function trialEnd(G, tid) { const M = mainOf(G); M.trials = trials(M).filter(t => t.id !== tid); }
  function tick(M) { for (const t of M.trials || []) if (!t.told && trialAt(M, t) >= 1) { t.told = 1; SIM.log(M, `Trial row ripe: ${t.list.length} plants of ${t.name} are ready to judge.`, 'good'); } }

  /* ---------- breeder's tools ---------- */
  const carriers = (D, G) => { fill(D, G); return D.kg.filter(k => D.QL[k][1] && G.g[k][0] + G.g[k][1] === 1 && D.QL[k][0] === 1).map(k => D.QL[k][1]).concat(D.km.map(k => { const [al, , , txt] = D.QM[k], [a, b] = G.g[k]; if (a === b || !txt) return ''; const w = al.indexOf(a) > al.indexOf(b) ? a : b; return typeof txt === 'function' ? txt(w) : txt; }).filter(Boolean)); };
  function canTest(G, p) { if (!p.ph || !p.ph.gx) return 'Not this plant.'; if (p.ph.gx.tested) return 'Already tested.'; if (p.stage === 'seedling' && p.stageH < 24 * 5) return 'Too small to take a leaf punch.'; if (mainOf(G).money < TEST) return `Costs $${TEST}.`; return null; }
  function test(G, p) { const why = canTest(G, p); if (why) return why; const S = sp(p.sp), D = of(S); spend(mainOf(G), TEST); p.ph.gx.tested = 1; const c = carriers(D, p.ph.gx); SIM.log(G, `Gene test back for ${strainOf(p, S)}: ${c.length ? 'hidden copies of ' + c.join(', ') + '. They can show up in its seedlings.' : 'no hidden traits. What you see is what it passes on.'}`, 'good'); return c; }
  // a sterile hybrid has two sets of chromosomes that can't pair up. Doubled, each finds a partner and the plant sets seed again
  function canDouble(G, p) { const D = of(sp(p.sp)); if (!D || !D.double || !p.ph || !p.ph.gx || p.ph.gx.db || !D.double.can(p.ph.gx)) return 'Not needed.'; if (!canPick(p)) return 'Too small: it needs a strong shoot first.'; if (mainOf(G).money < D.double.cost) return `Costs $${D.double.cost}.`; return null; }
  function double(G, p) { const why = canDouble(G, p); if (why) return why; const S = sp(p.sp), D = of(S), X = p.ph.gx; spend(mainOf(G), D.double.cost); X.db = 1; X.grp = D.double.to[X.grp] || X.grp; apply(p, S); SIM.log(G, `${strainOf(p, S)}: the lab doubled the chromosomes of a growing tip, and the new growth took over. Its leaves come in larger and thicker, and its flowers can set seed.`, 'good'); tl(G, p, 'Chromosomes doubled'); return null; }
  // grow 60 imaginary seedlings and count what comes up
  function odds(D, mom, dad) {
    let x = 12345; const rnd = () => { x = (x * 1103515245 + 12345) & 0x7fffffff; return x / 0x7fffffff; }, col = {}, shp = {}, ns = {}, sz = [], N = 60, find = {};
    for (let i = 0; i < N; i++) { const G = child(D, mom, dad, rnd), P = pheno(D, G); if (D.nose) { const q = D.nose(P); ns[q] = (ns[q] || 0) + 1; } (col[P.cname] = col[P.cname] || { n: 0, c: P.ripe }).n++; const s = (D.kind || D.short)(P); shp[s] = (shp[s] || 0) + 1; if (D.size) sz.push(P[D.size]); const r = D.rare && D.rare(G, P); if (r) find[r] = (find[r] || 0) + 1; }
    sz.sort((a, b) => a - b); const top = o => Object.entries(o).sort((a, b) => b[1] - a[1]), a = carriers(D, mom), b = carriers(D, dad);
    return { nose: top(ns).map(([k, n]) => ({ k, pc: Math.round(n / N * 100) })), cols: Object.entries(col).map(([k, v]) => ({ k, c: v.c, pc: Math.max(1, Math.round(v.n / N * 100)) })).sort((p, q) => q.pc - p.pc), shapes: top(shp).map(([k, n]) => ({ k, pc: Math.round(n / N * 100) })), size: sz.length ? [Math.pow(2, sz[3]), Math.pow(2, sz[N - 4])] : null, both: a.filter(k => b.includes(k)), rare: top(find).map(([k, n]) => ({ k, pc: Math.round(n / N * 100) })) };
  }
  const cm = v => v < 3 ? v.toFixed(1) : String(Math.round(v));
  function preview(D, mom, dad) { const o = odds(D, mom, dad); return `${o.cols.slice(0, 3).map(c => (c.pc > 96 ? '' : c.pc + '% ') + c.k).join(', ')} · ${(o.nose.length ? o.nose : o.shapes).slice(0, 2).map(s => s.k).join(' or ')}${o.size ? ` · ${cm(o.size[0])} to ${cm(o.size[1])} cm` : ''}${o.both.length ? ` · both carry ${o.both.join(', ')}` : ''}`; }
  function suggestName(p, n) { const D = of(sp(p.sp)), P = p.ph.fx, w = D.names(P), r = k => hashN(p.id * 7 + (n || 0) * 131, k), one = l => l[Math.floor(r(l.length) * l.length)]; return `${one(w[0])} ${one(w[1])}`; }
  function canName(p) { const P = p.ph && p.ph.fx; if (!P || !p.ph.cross) return 'Only plants you bred can found a line.'; if (p.ph.cross.named) return null; if (P.stab < 0.85) return `Not stable yet (${Math.round(P.stab * 100)}% of genes fixed). Self it a few more generations, keeping the best each time.`; return null; }
  function nameLine(G, p, name) { const why = canName(p); if (why) return why; name = String(name || '').replace(/[<>&"]/g, '').trim().slice(0, 28); if (name.length < 2) return 'Give it a name.'; const M = mainOf(G), D = of(sp(p.sp)); p.ph.cross.line = name; p.ph.cross.named = true; (M.lines = M.lines || []).push({ name, sp: p.sp, h: M.hour, look: D.short(p.ph.fx) }); SIM.log(G, `You named a new ${D.noun} line: ${name}. Seeds you save from it carry the name.`, 'good'); return null; }

  /* ---------- words other parts of the game ask for ---------- */
  const stabWord = s => s > 0.93 ? 'breeds true' : s > 0.8 ? 'mostly stable' : s > 0.6 ? 'still segregating: seedlings will vary' : 'very mixed: seedlings will all differ';
  function cardLines(p, S, gate) { const D = of(S), P = phOf(p, S), G = p.ph.gx, c = p.ph.cross; gate(0, `Seed line: ${c ? `${c.mom} × ${c.dad}${c.self ? ' (own seed)' : ''}, F${c.gen || 1}` : G.f1 ? 'store F1 hybrid: its own seed won\'t come true' : 'store seed, true to type'} · ${stabWord(P.stab)}`, 'seed line'); D.card(p, S, P, G, gate); if (G.tested) { const k = carriers(D, G); gate(0, `Gene test: ${k.length ? 'carries hidden ' + k.join(', ') : 'no hidden traits'}`, 'genes'); } }
  function nameOf(p, S, rv) { const D = of(S), P = phOf(p, S); if (D.leaf) return rv < 1 ? null : cap1(D.short(P)); /* leaves show and smell of what they are from the first weeks */ return rv < 3 ? null : cap1(rv >= 4 ? D.short(P) : D.shape(P)); }
  const val = p => { const S = sp(p.sp), D = of(S); return D && D.val && p.ph && p.ph.fx ? +D.val(p.ph.fx, S).toFixed(3) : 1; };
  const vaultSub = e => { const D = byCrop[e.gx]; return `${e.kind === 'cross' ? 'F' + e.gen + ' hand cross' : e.kind === 'cut' ? 'rooted cuttings: exact copies' : e.kind === 'self' ? 'pure seed, F' + e.gen : 'open-pollinated'}${D ? ' · ' + ((D.latin && D.latin[e.mom.grp]) || D.noun) : ''}`; };
  const unit = e => e.kind === 'cut' ? 'cutting' : 'seed';
  function diag(G, p, S, add) { const D = of(S); if (!D) return; const cs = crossState(G, p); if (cs) add(cs.k === 'fail' ? 'warn' : 'info', 'Hand cross', cs.txt); if (p.fxBag && !canSave(G, p) && !(cs && cs.k === 'ripe')) add('info', `Bagged ${D.leaf ? 'flowers' : D.fruits} ripe`, D.leaf ? 'The seed in the bagged flower spikes is ripe: save it before you cut the plant back.' : `The ${D.fruits} under the bag are ripe: save their seeds before you pick.`); }
  // the tagged or bagged fruit are kept for seed when the plant is harvested
  function onHarvest(G, p) { if (!of(sp(p.sp))) return; const cs = crossState(G, p); if ((cs && cs.k === 'ripe') || (p.fxBag && !canSave(G, p))) CROSS.saveSeeds(G, p, G); }

  const brings = S => { const D = of(S); return D && D.brings ? D.brings(S) : []; }, tier = S => { const D = of(S); return D && D.tier ? D.tier(S) : 1; };

  window.CROSS = { brings, tier, add, of, crop: id => byCrop[id], list: L, attach, apply, pheno, child, roll, full, stability, fill, hash: hashN, pick, book, testFruit, NPICK, snap, canBag, bag, unbag, BAG_COST: BAG, canCollect, collect, pollenFor, canCross, cross, crossState, openRate, canSave, saveSeeds, assign, swap, buyPollen, compat, grp,
    trials, SIZES, rowCost, trialDays, canTrial, startTrial, trialAt, trialPlant, trialKeep, trialTaste, trialEnd, tick, KEEP, carriers, canTest, test, TEST_COST: TEST, odds, preview, suggestName, canName, nameLine, stabWord, cardLines, nameOf, val, vaultSub, unit, diag, onHarvest, aro, smell, gof, canPick, sterile, canDouble, double };
})();

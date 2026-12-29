/* Cannabis genetics: a simple diploid genome under every cannabis plant.
 * Each plant carries two copies (alleles) of every gene, one from each parent. Qualitative genes follow
 * dominant / recessive rules (purple and the rare looks are recessive, gas aroma dominates sweet fruit,
 * leaf shape blends, the THC and CBD synthase genes are co-dominant). Quantitative traits (vigour, size,
 * frost, potency, yield and so on) are the average of the two copies, so first crosses of two different
 * lines come out even and the next generation (F2) spreads out.
 * Bought seeds get a genome that matches what they show, plus hidden carrier copies; a gene panel at the
 * lab reveals those. Lab results (COA) are fictional but realistic numbers worked out from the genes.
 * Everything here is game mechanics; no real-world chemistry or procedures. */
(function () {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const DAY = 24;
  const mainOf = G => (G && G.main) || G;
  const sp = id => window.SIM ? SIM.species(id) : null;
  const r3 = v => +(+v).toFixed(3);
  const is = S => !!(S && window.BREED && BREED.kind(S) === 'canna');
  function rng(seed) { let x = (Math.floor((seed || 0.5) * 4294967295) | 0) ^ 0x6d2b79f5; return () => { x = x + 0x6d2b79f5 | 0; let t = Math.imul(x ^ x >>> 15, 1 | x); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  /* ---------- the genes ---------- */
  // dominance ladders: the earlier in the list, the more dominant
  const TERP_DOM = ['gas', 'skunk', 'earth', 'spice', 'pine', 'citrus', 'haze', 'fruit', 'dessert', 'floral'];
  const PIST_DOM = ['orange', 'rust', 'amber', 'cream', 'pink', 'red', 'white', 'magenta', 'purple'];
  const BUD_DOM = ['tower', 'chunky', 'spear', 'golf', 'fox', 'popcorn'];
  const domOf = (L, a, b) => L.indexOf(a) <= L.indexOf(b) ? a : b;
  // simple two-allele genes: k, the recessive (or dominant) allele, what it does
  const COL = [ // colour genes, highest priority first: a higher one masks the rest (epistasis)
    { k: 'GH', a: 'g', col: 'ghost', name: 'ghost (pale)', rec: 1 },
    { k: 'PU', a: 'p', col: 'purple', name: 'purple', rec: 1 },
    { k: 'RD', a: 'r', col: 'red', name: 'red', rec: 1 },
    { k: 'LM', a: 'l', col: 'lime', name: 'lime', rec: 1 },
    { k: 'FT', a: 'f', col: 'frosty', name: 'frost-white', rec: 1 },
  ];
  const BK = { k: 'BK', a: 'B', name: 'dark (black) modifier' }; // dominant: turns purple into near-black, darkens leaves
  const MUTG = [ // heritable leaf and branching mutations
    { k: 'WB', a: 'w', mut: 'webbed', rec: 1, name: 'webbed leaf' },
    { k: 'MO', a: 'n', mut: 'mono', rec: 1, name: 'single-blade leaf' },
    { k: 'WH', a: 'h', mut: 'whorled', rec: 1, name: 'whorled branching' },
    { k: 'DW', a: 'k', mut: 'dwarf', rec: 1, name: 'dwarf' },
    { k: 'AL', a: 'x', mut: 'albino', rec: 1, name: 'albino sectors' },
    { k: 'FK', a: 'F', mut: 'freak', rec: 0, name: 'freak leaf' },
  ];
  // leaf colour genes, two copies each; a ladder runs from the most dominant copy down, and '+' is the plain copy. A leaf shade, coloured side veins, a coloured edge and autumn
  // colours hide behind a plain copy, so they need one from both parents; a purple or ruby midrib shows with a single copy
  const LEAFG = {
    lc: { name: 'Leaf shade', L: ['+', 'ink', 'ember', 'lacquer', 'wine', 'copper', 'violet', 'dusk', 'slate', 'tiger', 'magenta', 'rose'] }, mr: { name: 'Midrib', of: 'rib', L: ['purple', 'ruby', '+', 'dark', 'lime', 'cream', 'yellow', 'pink'] },
    vn: { name: 'Side veins', of: 'net', L: ['+', 'purple', 'ruby', 'dark', 'lime', 'cream', 'yellow', 'pink'] }, eg: { name: 'Leaf edge', of: 'edge', L: ['+', 'purple', 'crimson', 'gold', 'lime', 'cream'] }, au: { name: 'Autumn colour', of: 'path', L: ['+', 'fire', 'scarlet', 'bronze', 'copper', 'peach', 'pink', 'lemon'] } };
  const LGK = Object.keys(LEAFG), leafOf = (gn, k) => { const v = gn[k]; if (!v) return null; const x = domOf(LEAFG[k].L, v[0], v[1]); return x === '+' ? null : x; }, wayW = k => k ? (window.PHENO && PHENO.WAYT[k]) || k : 'green', copyW = (k, v) => v === '+' ? 'plain' : k === 'lc' ? wayW(v) : v;
  // read them off a plant that has none written down yet (bought seed, old saves)
  function leafIn(gn, p) {
    if (!gn || gn.lc || !p.ph || !PHENO.leafGenes) return gn;
    const X = PHENO.leafGenes(p), R = rng((p.ph.seed || p.seed || 0.5) * 0.377 + 0.19), c = { never: 0.03, rare: 0.15, some: 0.3, known: 0.35, wild: 0.5 }[X.pal.k], ways = Object.values(X.pal.ways).flat(), any = L => L.length ? L[Math.floor(R() * L.length)] : null;
    const hide = L => R() < c && any(L) || '+';
    gn.lc = X.way ? [X.way, X.way] : [hide(ways), '+'];
    for (const [k, v, L] of [['mr', X.rib, X.pal.rib], ['vn', X.net, X.pal.net], ['eg', X.edge, X.pal.edge], ['au', X.path, X.pal.path]]) { const lad = LEAFG[k].L, plain = lad.indexOf('+'); if (!v) { const h = hide(L); gn[k] = [lad.indexOf(h) >= plain ? h : '+', '+']; } else gn[k] = [v, lad.indexOf(v) < plain && R() < 0.6 ? '+' : v]; }
    const near = (v, a) => { const d = a * (R() - 0.5); return [r3(clamp(v + d, 0, 1)), r3(clamp(v - d, 0, 1))]; }; gn.q.fall = near(X.fall, 0.3); gn.q.show = near(X.way ? PHENO.leafShow(p) : 0.2 + R() * 0.5, 0.3);
    return gn;
  }
  // the kind of calyx (PHENO.CALYX): two copies on a ladder like the leaf shades, the everyday kinds on top
  const cxOf = gn => gn.cx ? PHENO.calyxDom(gn.cx[0], gn.cx[1]) : 'classic', cxIn = (gn, p) => { if (gn && (!gn.cx || gn.cxv !== 3 && !p.ph.cx) && p.ph && window.PHENO && PHENO.calyxKind) { const c = PHENO.calyxKind(p); gn.cx = [c.k, c.k2 || c.k]; gn.cxv = 3; } return gn; /* cxv: raised when kinds are added or dealt again (v1.76), so a bought seed is read again once */ };
  // rare phenos: most are recessive (need a copy from both parents); a few show with one copy
  const RDOM = { diamond: 'semi', gasbomb: 'dom', champion: 'dom', monster: 'rec', potent: 'rec', obsidian: 'rec', ruby: 'rec', rainbow: 'rec', ghost: 'rec' };
  const RDOM_TXT = { rec: 'recessive: it shows only with a copy from both parents', dom: 'dominant: one copy is enough', semi: 'partly dominant: one copy gives a taste of it, two copies give the full effect' };
  // minor cannabinoids. Varin (propyl) genes push part of the THC/CBD pool into THCV/CBDV: VR is the main gene
  // (each copy adds more), VP a recessive booster that only matters next to VR. Two copies of both make a
  // THCV-dominant plant. CBC and the CBG left over in THC/CBD plants are polygenic (q.cbc, q.cbg). CBN is not
  // genetic: it forms as THC ages. Shown only by the paid lab test (COA); the gene panel shows the copies.
  const VR = { k: 'VR', a: 'v', name: 'varin gene (THCV/CBDV)' }, VP = { k: 'VP', a: 'b', name: 'varin booster' };
  const VBASE = [0.005, 0.025, 0.09], VBASE_B = [0.005, 0.12, 0.38];
  function varFrac(gn) { // share of the THC/CBD pool made as the varin form
    const g = gn.g || {}, n = ((g.VR || '++').match(/v/g) || []).length, bb = hom(g.VP, 'b');
    return clamp((bb ? VBASE_B : VBASE)[n] * mean(gn.q.tv || [1, 1]), 0.001, 0.75);
  }
  const poolCut = f => 1 - 0.6 * Math.max(0, f - 0.1); // a plant pushed hard into varins builds a smaller pool overall
  function varCopies(gn) { const g = gn.g || {}; return { n: ((g.VR || '++').match(/v/g) || []).length, b: ((g.VP || '++').match(/b/g) || []).length }; }
  // the genes for a seed-bank strain, from its typical THCV (or CBDV) %: pick the copies, then tune the polygenic part
  function minorGenes(S, ph, R, g, q, thc, cbd) {
    const T = S.traits || {}, net = Math.max(thc, cbd, 0.5), tvT = T.tv, sat = ph.lean === 's';
    const f = tvT ? tvT / (net + tvT) : null;
    let n = f == null ? (R() < (sat ? 0.06 : 0.02) ? 1 : 0) : f > 0.07 ? 2 : f > 0.013 ? 1 : 0;
    g.VR = n === 2 ? 'vv' : n === 1 ? 'v+' : (f != null && R() < 0.3 ? 'v+' : '++');
    if (f == null && n === 0 && g.VR === '++' && R() < 0.02) g.VR = 'v+';
    g.VP = T.vb ? (T.vb >= 2 ? 'bb' : 'b+') : R() < (tvT ? 0.25 : sat ? 0.04 : 0.01) ? 'b+' : '++';
    const nn = (g.VR.match(/v/g) || []).length, base = (hom(g.VP, 'b') ? VBASE_B : VBASE)[nn];
    const tq = f != null && nn === n ? clamp(f / base, 0.4, 1.7) : sat ? 0.8 + R() * 0.6 : 0.4 + R() * 0.5;
    const pr = (v, a) => { const d = v * a * (0.3 + R() * 1.4); return [r3(v + d), r3(v - d)]; };
    q.tv = pr(tq, 0.08);
    const cbcT = T.cbc ? clamp((T.cbc / clamp((net + (tvT || 0)) / 18, 0.6, 1.3) - 0.06) / 0.18, 0.4, 3) : sat ? 0.9 + R() * 0.6 : 0.6 + R() * 0.6;
    q.cbc = pr(cbcT, 0.1); q.cbg = pr(0.7 + R() * 0.6, 0.1);
    return f;
  }
  // old saves: genomes made before the minor genes
  function upgrade(gn, p, S) {
    if (gn && !gn.lc) leafIn(gn, p);
    cxIn(gn, p);
    if (!gn || gn.g.VR) return gn;
    const R = rng((p.seed || 0.5) * 0.531 + 0.07), q = {};
    minorGenes(S, p.ph || {}, R, gn.g, q, gn.base.thc, gn.base.cbd);
    for (const k of ['tv', 'cbc', 'cbg']) gn.q[k] = q[k];
    return gn;
  }
  const LWN = { s: 0.62, b: 0.97, i: 1.4 }; // typical leaflet width by frame: the lw gene is a factor on top
  const QK = ['vig', 'size', 'root', 'mould', 'frost', 'calyx', 'l2c', 'inter', 'leafSz', 'lw', 'pt', 'tp', 'rs', 'y', 'tv', 'fox', 'cbc', 'cbg', 'fall', 'show'];
  const QNAME = { vig: 'Vigour', size: 'Size', root: 'Roots', mould: 'Mould risk', frost: 'Frost', calyx: 'Calyx size', l2c: 'Leaf to calyx', inter: 'Node spacing', leafSz: 'Fan leaf size', lw: 'Leaflet width', pt: 'Potency', tp: 'Aroma strength', rs: 'Resin', y: 'Yield', tv: 'Varin strength', fox: 'Foxtailing', cbc: 'CBC', cbg: 'CBG carry-over', fall: 'Autumn turn', show: 'Leaf colour strength' }, QDEF = { fall: [0.3, 0.3], show: [0.4, 0.4] };

  /* ---------- a genome that matches a plant's look (bought seed, clones, old saves) ---------- */
  function attach(p, S) {
    if (!is(S)) return null;
    const ph = window.PHENO ? PHENO.ensure(p, S) : p.ph; if (!ph) return null;
    if (ph.gn) return upgrade(ph.gn, p, S);
    const h = PHENO.hidden(p, S), f = ph.form || {}, b = f.bud || {}, R = rng((p.seed || ph.seed || 0.5) * 0.7131 + 0.11);
    const name = (S.name + ' ' + ((S.notes || [])[0] || '')).toLowerCase(); // only the strain's own note: the general cannabis notes mention purple, which made every strain a likely carrier
    const g = {}, W = !!S.wild; // a wild lot hides far more: carriers everywhere, two different copies of most genes
    // colour: the shown colour is homozygous; genes above it in priority are not; the rest may hide carriers
    const shown = ph.colour || 'green', bias = W ? { GH: 0.12, PU: 0.38, RD: 0.3, LM: 0.32, FT: 0.32 } : { GH: 0.05, PU: /purple|grape|blue|punch|granddaddy|black|dark|cookies|gsc/.test(name) ? 0.45 : 0.14, RD: /cherry|red|strawberr|ruby|pink|watermelon/.test(name) ? 0.35 : 0.08, LM: 0.15, FT: 0.18 };
    if (/^(rainbow zest|chewy fruit)/.test(name)) Object.assign(bias, { PU: 0.6, RD: 0.55, LM: 0.45 }); // the candy-colour parents
    let above = true;
    for (const L of COL) {
      const isIt = L.col === shown || (shown === 'black' && L.col === 'purple');
      if (isIt) { g[L.k] = L.a + L.a; above = false; continue; }
      const carrier = R() < bias[L.k];
      g[L.k] = carrier ? L.a + '+' : '++';
      if (above && g[L.k] === L.a + L.a) g[L.k] = L.a + '+';
    }
    g.BK = shown === 'black' ? (R() < 0.5 ? 'BB' : 'B+') : f.leafTone === 'black' || f.leafTone === 'dark' ? (R() < 0.6 ? 'B+' : '++') : R() < 0.12 ? 'B+' : '++';
    if (shown !== 'black' && g.PU === 'pp') g.BK = '++';
    // chemotype: THC and CBD synthase are co-dominant; 'o' is a broken copy that lets CBG build up
    const thc = (S.traits && S.traits.thc) || 18, cbd = (S.traits && S.traits.cbd) || 0.1;
    g.CH = (S.traits && S.traits.cbg >= 5) ? 'oo' : cbd >= 6 && thc < 3 ? (R() < 0.15 ? 'Do' : 'DD') : cbd >= 3 && thc >= 3 ? 'TD' : R() < 0.05 ? 'To' : R() < 0.03 ? 'TD' : 'TT';
    if (g.CH === 'TD' && !(cbd >= 3 && thc >= 3)) g.CH = 'TT'; // a THC strain that shows THC
    const q0 = {}, vf = minorGenes(S, ph, R, g, q0, thc, cbd);
    // leaf shape and frame: incomplete dominance
    g.LN = ph.lean === 's' ? 'SS' : ph.lean === 'i' ? 'II' : 'SI';
    g.DN = ph.density === 'dense' ? (R() < 0.5 ? 'dd' : 'dm') : ph.density === 'airy' ? (R() < 0.5 ? 'aa' : 'am') : (R() < 0.5 ? 'mm' : 'da');
    // mutations
    const mut = ph.mut || [];
    for (const M of MUTG) g[M.k] = mut.includes(M.mut) ? (M.rec ? M.a + M.a : (R() < 0.3 ? M.a + M.a : M.a + '+')) : (M.rec && R() < (W ? 0.1 : 0.02) ? M.a + '+' : '++');
    const VA = mut.includes('variegated') ? 1 : 0; // plastid trait: passes only through the mother
    // aroma: the dominant copy shows; the other copy can hide something sweeter
    const [a1, a2] = ph.aroma || ['earth', 'pine'];
    const under = (top) => { if (W) return R() < 0.15 ? top : TERP_DOM[Math.floor(R() * TERP_DOM.length)]; if (!(ph.cross && ph.cross.gen) && R() < 0.75) return top; const i = TERP_DOM.indexOf(top), pool = TERP_DOM.slice(i); return pool[Math.floor(R() * pool.length)]; }; // a stable seed-bank line mostly carries two copies of its own smell
    const ar = [a1, under(a1)], ar2 = [a2, under(a2)];
    const pc = [b.pistCol || 'orange', under2(PIST_DOM, b.pistCol || 'orange', R)], bt = [b.type || 'tower', under2(BUD_DOM, b.type || 'tower', R)];
    // rares
    let ra = ['+', '+'];
    if (ph.rare && RDOM[ph.rare]) ra = RDOM[ph.rare] !== 'dom' ? [ph.rare, ph.rare] : (R() < 0.35 ? [ph.rare, ph.rare] : [ph.rare, '+']);
    else if (R() < (W ? 0.3 : 0.12)) { const ks = Object.keys(RDOM).filter(k => RDOM[k] === 'rec'); ra = [ks[Math.floor(R() * ks.length)], '+']; }
    // quantitative: the shown value is the average of two copies that differ more in a mixed seed line
    const amp = W ? 0.2 : { none: 0.02, low: 0.05, moderate: 0.08, high: 0.12 }[ph.drift] || 0.1;
    const pair = v => { const d = v * amp * (0.3 + R() * 1.4); return [r3(v + d), r3(v - d)]; };
    const q = {
      vig: pair(h.vig || 1), size: pair(h.size || 1), root: pair(h.root || 1), mould: pair(h.mould || 1),
      frost: pair(b.frost || 1), calyx: pair(b.calyx || 1), l2c: pair(b.l2c || 1), inter: pair(f.inter || 1), leafSz: pair(f.leafSz || 1), lw: pair((f.lw || 1) / LWN[ph.lean || 'b']),
      pt: pair(h.pot && thc ? h.pot.thc / thc / (0.88 + (h.resin || 1) * 0.05) : 1), tp: pair(h.terp == null ? 1 : h.terp + 0.01), rs: pair(h.resin == null ? 1 : h.resin + 0.01),
      y: pair(ph.yieldMul || 1), tv: q0.tv, fox: pair(b.fox || 0.1), cbc: q0.cbc, cbg: q0.cbg,
    };
    // base is the whole pool before the varin share is split off, so crosses pass on the real capacity
    const vfs = vf || VBASE[0] * mean(q0.tv), cut = poolCut(vfs), cbgB = (S.traits && S.traits.cbg) || 0;
    ph.gn = { g, q, ar, ar2, pc, bt, ra, VA, base: { thc: r3(thc / (1 - vfs) / cut), cbd: r3(cbd / (1 - vfs) / cut), cbg: cbgB, strain: S.name }, gen: (ph.cross && ph.cross.gen) || 0 };
    if (W) ph.gn.wild = 1;
    leafIn(ph.gn, p); cxIn(ph.gn, p);
    return ph.gn;
  }
  function under2(L, top, R) { const i = Math.max(0, L.indexOf(top)), pool = L.slice(i); return pool[Math.floor(R() * pool.length)]; }

  /* ---------- crossing: one copy of every gene from each parent ---------- */
  const pick2 = (x, R) => x[R() < 0.5 ? 0 : 1];
  function gamete(gn, R) {
    const o = { g: {}, q: {} };
    for (const k in gn.g) o.g[k] = gn.g[k][R() < 0.5 ? 0 : 1];
    for (const k of QK) { const v = gn.q[k] || QDEF[k] || [1, 1]; o.q[k] = pick2(v, R) * (1 + (R() - 0.5) * 0.04); } // a little new variation every generation
    o.ar = pick2(gn.ar, R); o.ar2 = pick2(gn.ar2, R); o.pc = pick2(gn.pc, R); o.bt = pick2(gn.bt, R); o.ra = pick2(gn.ra, R); for (const k of LGK) o[k] = pick2(gn[k] || ['+', '+'], R); o.cx = pick2(gn.cx || ['classic', 'classic'], R);
    return o;
  }
  const ord = (a, b, first) => first.includes(b) && !first.includes(a) ? b + a : a + b; // keep the dominant/marked allele first for display
  function cross(momGn, dadGn, R) {
    R = R || Math.random;
    const m = gamete(momGn, R), d = gamete(dadGn, R), g = {}, q = {};
    for (const k of new Set(Object.keys(momGn.g).concat(Object.keys(dadGn.g)))) { const a = m.g[k] || '+', b = d.g[k] || '+'; g[k] = a === '+' ? b + a : a + b; }
    if (g.CH) g.CH = g.CH.split('').sort((a, b) => 'TDo'.indexOf(a) - 'TDo'.indexOf(b)).join('');
    if (g.LN) g.LN = g.LN.split('').sort().reverse().join(''); // SI, SS, II
    for (const k of QK) q[k] = [r3(m.q[k]), r3(d.q[k])];
    const base = { thc: r3((momGn.base.thc + dadGn.base.thc) / 2), cbd: r3((momGn.base.cbd + dadGn.base.cbd) / 2), cbg: r3(((momGn.base.cbg || 0) + (dadGn.base.cbg || 0)) / 2), strain: momGn.base.strain === dadGn.base.strain ? momGn.base.strain : momGn.base.strain + ' × ' + dadGn.base.strain };
    const lf = {}; for (const k of LGK) lf[k] = [m[k], d[k]];
    return { g, q, ...lf, cx: [m.cx, d.cx], ar: [m.ar, d.ar], ar2: [m.ar2, d.ar2], pc: [m.pc, d.pc], bt: [m.bt, d.bt], ra: [m.ra, d.ra], VA: momGn.VA || 0, base, gen: Math.max(momGn.gen || 0, dadGn.gen || 0) + 1, unrelated: momGn.base.strain !== dadGn.base.strain, wild: momGn.wild || dadGn.wild ? 1 : 0 };
  }

  /* ---------- reading a genome: what the plant shows ---------- */
  const hom = (s, a) => s && s[0] === a && s[1] === a;
  const has = (s, a) => !!s && s.indexOf(a) >= 0;
  const mean = v => (v[0] + v[1]) / 2;
  function het(gn) { // share of genes with two different copies
    let n = 0, h = 0;
    for (const k in gn.g) { n++; if (gn.g[k][0] !== gn.g[k][1]) h++; }
    for (const k of QK) { const v = gn.q[k]; if (!v) continue; n++; if (Math.abs(v[0] - v[1]) / Math.max(0.05, Math.abs(mean(v))) > 0.05) h++; }
    for (const k of ['ar', 'ar2', 'pc', 'bt', 'ra', 'cx', ...LGK]) { if (!gn[k]) continue; n++; if (gn[k][0] !== gn[k][1]) h++; }
    return n ? h / n : 0;
  }
  const stability = gn => 1 - het(gn);
  function colourOf(g) {
    if (hom(g.GH, 'g')) return 'ghost';
    if (hom(g.PU, 'p')) return has(g.BK, 'B') ? 'black' : 'purple';
    if (hom(g.RD, 'r')) return 'red';
    if (hom(g.LM, 'l')) return 'lime';
    if (hom(g.FT, 'f')) return 'frosty';
    return 'green';
  }
  function rareOf(ra) {
    const [a, b] = ra;
    if (a !== '+' && a === b) return { k: a, full: 1 };
    for (const x of [a, b]) if (x !== '+' && (RDOM[x] === 'dom' || RDOM[x] === 'semi')) return { k: x, full: RDOM[x] === 'dom' ? 1 : 0.5 };
    return null;
  }
  function chemo(gn) {
    const c = gn.g.CH || 'TT', T = (c.match(/T/g) || []).length, D = (c.match(/D/g) || []).length;
    return T === 2 ? { k: 'thc', name: 'THC-dominant (type I)' } : T === 1 && D === 1 ? { k: 'bal', name: 'Balanced THC:CBD (type II)' } : D === 2 ? { k: 'cbd', name: 'CBD-dominant (type III)' } : T === 1 ? { k: 'thcg', name: 'THC-dominant with extra CBG' } : D === 1 ? { k: 'cbdg', name: 'CBD-dominant with extra CBG' } : { k: 'cbg', name: 'CBG-dominant (type IV)' };
  }
  // potency in % from the genes: base strain level, potency genes, resin, chemotype
  function potOf(gn, resin) {
    const vf = varFrac(gn), cut = poolCut(vf), Q = k => mean(gn.q[k] || [1, 1]);
    const ck = chemo(gn).k, X = gn.base.thc * Q('pt') * (0.88 + resin * 0.05) * cut, C = gn.base.cbd * cut;
    const o = { thc: X, cbd: Math.max(0.05, C * 0.6), cbg: (0.3 + resin * 0.12) * Q('cbg') };
    if (ck === 'bal') { const rich = C > X * 1.1; o.thc = rich ? X * 0.95 : X * 0.46; o.cbd = rich ? C * 0.95 : X * 0.52; } // a CBD-leaning line (Harlequin, Pennywise) makes what its packet says; it used to read a quarter of it
    if (ck === 'cbd') { o.thc = Math.min(0.9, X * 0.04); o.cbd = Math.max(X, C) * 0.82; }
    if (ck === 'thcg') { o.thc = X * 0.86; o.cbg = 1.2 + X * 0.06; }
    if (ck === 'cbdg') { o.cbd = Math.max(X, C) * 0.7; o.thc = Math.min(0.9, X * 0.04); o.cbg = 1.2 + X * 0.06; }
    if (ck === 'cbg') { o.thc = 0.3; o.cbd = 0.2; o.cbg = Math.max(X * 0.62, (gn.base.cbg || 0) * Q('pt') * cut); }
    // the varin share comes out of the THC and CBD made (THCV and CBDV), a little out of CBG (CBGV)
    o.thcv = o.thc * vf; o.cbdv = o.cbd * vf; o.cbgv = o.cbg * vf * 0.4; o.thc *= 1 - vf; o.cbd *= 1 - vf; if (o.thcv > 5) o.thcv = 5 + (o.thcv - 5) * 0.4; // the best varin lines top out around 5-6%
    o.cbc = (0.06 + 0.18 * Q('cbc')) * clamp((X + C) / 18, 0.6, 1.3); if (o.cbc > 0.8) o.cbc = 0.8 + (o.cbc - 0.8) * 0.4;
    for (const k in o) o[k] = +o[k].toFixed(k === 'thc' || k === 'cbd' ? 1 : 2);
    return o;
  }
  // write the phenotype from the genome onto a plant whose ph came from PHENO.assign (that keeps the small
  // developmental differences: tilt, twist, leaf counts, so no two plants look the same)
  function express(p, S) {
    const ph = p.ph, gn = ph.gn, f = ph.form || (ph.form = {}), b = f.bud, g = gn.g, T = PHENO.TERP, B = PHENO.BUDS;
    const Q = k => mean(gn.q[k] || [1, 1]);
    ph.colour = colourOf(g);
    const A1 = domOf(TERP_DOM, gn.ar[0], gn.ar[1]); let A2 = domOf(TERP_DOM, gn.ar2[0], gn.ar2[1]);
    if (A2 === A1) A2 = gn.ar2[0] === A1 ? gn.ar2[1] : gn.ar2[0];
    if (A2 === A1) A2 = gn.ar[0] === A1 ? gn.ar[1] : gn.ar[0];
    if (A2 === A1) A2 = TERP_DOM[(TERP_DOM.indexOf(A1) + 3) % TERP_DOM.length];
    ph.aroma = [A1, A2];
    const tA = T.find(x => x.k === A1) || T[0], tB = T.find(x => x.k === A2) || T[1];
    const ln = g.LN === 'SS' ? 's' : g.LN === 'II' ? 'i' : 'b';
    ph.lean = ln; ph.leanTxt = ln === 's' ? 'narrow-leaf, tall (sativa-leaning)' : ln === 'i' ? 'broad-leaf, squat (indica-leaning)' : 'balanced';
    ph.leafW = ln === 'i' ? 1.2 : ln === 's' ? 0.75 : 1; ph.stretch = ln === 's' ? 1.35 : ln === 'i' ? 0.75 : 1;
    const dsc = (g.DN || 'mm').split('').reduce((a, c) => a + (c === 'd' ? 1 : c === 'a' ? -1 : 0), 0);
    ph.density = dsc >= 1 ? 'dense' : dsc <= -1 ? 'airy' : 'medium';
    ph.densTxt = { dense: 'rock-hard, dense', medium: 'medium', airy: 'airy and foxtailing' }[ph.density];
    f.inter = r3(Q('inter')); f.leafSz = r3(clamp(Q('leafSz'), 0.5, 1.7)); f.lw = r3(clamp(LWN[ln] * Q('lw'), 0.3, 2));
    if (has(g.BK, 'B') && ph.colour !== 'black' && (f.leafTone === 'std' || f.leafTone === 'lime')) f.leafTone = 'dark';
    // leaves: their own genes, apart from the flower's
    const way = leafOf(gn, 'lc'), fam = way && PHENO.famOf(way); if (fam) f.leafTone = fam; else if (PHENO.famOf && /^(purple|black|red)$/.test(f.leafTone)) f.leafTone = has(g.BK, 'B') ? 'dark' : 'std';
    ph.lk = { way, rib: leafOf(gn, 'mr'), net: leafOf(gn, 'vn'), edge: leafOf(gn, 'eg'), path: leafOf(gn, 'au'), fall: r3(clamp(mean(gn.q.fall || QDEF.fall), 0, 1)), show: r3(clamp(mean(gn.q.show || QDEF.show), 0, 1)) };
    if (gn.cx) { const k = cxOf(gn), o = gn.cx.find(x => x !== k); ph.cx = { k, k2: o || null }; }
    if (b) {
      const bt = domOf(BUD_DOM, gn.bt[0], gn.bt[1]), old = B[b.type] || B.tower, nw = B[bt] || B.tower;
      b.len = r3(b.len / old.len * nw.len); b.wid = r3(b.wid / old.wid * nw.wid); b.gap = r3(b.gap / old.gap * nw.gap);
      b.type = bt; b.typeTxt = nw.name;
      const pc = domOf(PIST_DOM, gn.pc[0], gn.pc[1]); b.pistCol = pc; b.pistRGB = PHENO.PISTIL[pc];
      b.frost = r3(clamp(Q('frost') * (ph.colour === 'frosty' ? 1.12 : 1), 0.4, 1.9)); b.calyx = r3(Q('calyx')); b.l2c = r3(Q('l2c')); b.fox = r3(clamp(Q('fox'), 0, 0.85));
      b.tight = r3((b.tight || 1) * (ph.density === 'dense' ? 1.08 : ph.density === 'airy' ? 0.9 : 1));
    }
    // mutations: heritable ones from the genes, the rest (twins, giant cells, stress oddities) are this plant's own
    const own = (ph.mut || []).filter(k => !MUTG.some(M => M.mut === k) && k !== 'variegated');
    const mut = own.concat(MUTG.filter(M => M.rec ? hom(g[M.k], M.a) : has(g[M.k], M.a)).map(M => M.mut));
    if (gn.VA) mut.push('variegated');
    if (mut.includes('mono') && mut.includes('webbed')) mut.splice(mut.indexOf('webbed'), 1);
    ph.mut = mut;
    const rr = rareOf(gn.ra); ph.rare = rr ? rr.k : null; ph.rareHalf = rr && rr.full < 1 ? 1 : 0;
    // hidden traits
    const H = het(gn), heter = gn.gen > 0 ? clamp(1 + (gn.unrelated ? 0.14 : 0.08) * (H - 0.4), 0.9, 1.08) : 1; // hybrid vigour, or inbreeding depression
    const resin = clamp(Math.round(Q('rs')), 0, 3), terp = clamp(Math.round(Q('tp')), 0, 2);
    const vig = r3(clamp(Q('vig') * heter, 0.6, 1.4)), size = r3(clamp(Q('size') * (heter > 1 ? 1 + (heter - 1) * 0.6 : 1), 0.55, 1.55));
    ph.hid = { vig, size, root: r3(Q('root')), mould: r3(Q('mould')), resin, terp, pot: potOf(gn, resin), qMul: [0.95, 1, 1.04, 1.08][resin] * [0.98, 1, 1.03][terp], heter: r3(heter) };
    ph.yieldMul = r3(clamp(Q('y') * (heter > 1 ? heter : 1), 0.6, 1.5));
    ph.keeper = vig > 1.05 && resin >= 2 && terp >= 1 && ph.yieldMul > 1;
    ph.name = `${tA.name} pheno`;
    ph.traits = [`Aroma: ${tA.note}, with a background of ${tB.note}`, `Structure: ${ph.leanTxt}`, `Buds: ${ph.densTxt}`];
    if (rr && PHENO.applyRare) { const R0 = PHENO.rareOf(rr.k); if (rr.full < 1 && R0 && R0.fx && R0.fx.frost && b) b.frost = r3(Math.max(b.frost, (b.frost + R0.fx.frost) / 2)); else PHENO.applyRare(p, S); if (rr.full < 1) ph.hid.resin = Math.max(ph.hid.resin, 2); }
    if (R0fx(ph.rare, 'resin')) ph.hid.resin = Math.max(ph.hid.resin, R0fx(ph.rare, 'resin'));
    if (R0fx(ph.rare, 'terp')) ph.hid.terp = Math.max(ph.hid.terp, R0fx(ph.rare, 'terp'));
    if (R0fx(ph.rare, 'pot') && ph.hid.pot) for (const k of ['thc', 'cbd', 'cbg', 'thcv', 'cbdv', 'cbc']) if (ph.hid.pot[k] != null) ph.hid.pot[k] = +(ph.hid.pot[k] * R0fx(ph.rare, 'pot')).toFixed(1);
    return ph;
  }
  const R0fx = (k, f) => { const R0 = k && PHENO.rareOf(k); return R0 && R0.fx && R0.fx[f] || 0; };

  /* ---------- a short summary of a parent for the lineage card ---------- */
  function sumOf(ph, strain, name, fem) {
    const gn = ph.gn, b = ph.form && ph.form.bud;
    return { strain, name, fem: fem !== false, colour: ph.colour || 'green', aroma: (ph.aroma || [])[0] || null, aroma2: (ph.aroma || [])[1] || null, lean: ph.lean || 'b', density: ph.density || 'medium', bud: b && b.type, cx: gn && gn.cx ? cxOf(gn) : null, pist: b && b.pistCol, rare: ph.rare || null, mut: (ph.mut || []).slice(), chemo: gn && gn.tested ? chemo(gn).name : null, leaf: gn ? leafOf(gn, 'lc') || 'green' : null, rib: gn ? leafOf(gn, 'mr') || 'plain' : null, vig: ph.hid && ph.hid.vig, size: ph.hid && ph.hid.size, gen: (ph.cross && ph.cross.gen) || 0, tested: !!(gn && gn.tested) };
  }
  // planting a vault seed: the child gets its genome from the two parents and shows what the genes say
  function child(p, S, e) {
    if (!is(S) || !e || !e.mom || !e.dad) return false;
    const momPh = e.mom.ph, dadPh = e.dad.ph;
    if (momPh.gn) upgrade(momPh.gn, { ph: momPh, seed: momPh.seed, sp: e.mom.sp || S.id }, S); if (dadPh.gn) upgrade(dadPh.gn, { ph: dadPh, seed: dadPh.seed, sp: e.dad.sp || S.id }, sp(e.dad.sp) || S);
    const mg = momPh.gn || attach({ ph: momPh, seed: momPh.seed || 0.31, id: -11, sp: e.mom.sp || S.id }, S), dg = dadPh.gn || attach({ ph: dadPh, seed: dadPh.seed || 0.67, id: -12, sp: e.dad.sp || S.id }, sp(e.dad.sp) || S);
    if (!mg || !dg) return false;
    p.ph.gn = e.gnFixed ? JSON.parse(JSON.stringify(e.gnFixed)) : cross(mg, dg);
    p.ph.gn.tested = false;
    express(p, S);
    p.ph.par = { mom: sumOf(momPh, e.mom.strain, e.mom.name, true), dad: sumOf(dadPh, e.dad.strain, e.dad.name, e.dad.fem) };
    p.ph.cross = { name: e.line || e.name, mom: e.mom.strain, dad: e.dad.strain, gen: e.gen, line: e.line || null, self: e.mom.strain === e.dad.strain && e.mom.name === e.dad.name };
    p.ph.drift = 'high'; p.bred = e.id;
    return true;
  }

  /* ---------- what a cross is likely to give: 400 imaginary seedlings ---------- */
  // a parent nobody has tested: we only know what it shows, so its hidden copies are unknown.
  // 'low' assumes it hides nothing, 'high' assumes it carries everything it could
  function publicGn(gn, mode) {
    if (gn.tested) return gn;
    const o = JSON.parse(JSON.stringify(gn)), g = o.g;
    const fix = (k, a) => { const s = g[k]; if (!s) return; if (hom(s, a)) return; g[k] = mode === 'high' ? a + '+' : '++'; };
    for (const L of COL) fix(L.k, L.a);
    for (const M of MUTG.filter(M => M.rec)) fix(M.k, M.a);
    for (const k of LGK) if (o[k] && o[k][0] !== o[k][1]) { const d = leafOf(o, k) || '+'; o[k] = [d, LEAFG[k].L.indexOf(d) < LEAFG[k].L.indexOf('+') ? '+' : d]; } // hidden leaf copies stay unknown too
    if (o.cx) o.cx = [cxOf(o), cxOf(o)];
    if (g.CH && /o/.test(g.CH) && g.CH !== 'oo') g.CH = g.CH.replace('o', g.CH[0]); // a broken copy hides behind a working one
    if (mode === 'high' && g.CH && !/o/.test(g.CH) && g.CH[0] === g.CH[1]) g.CH = g.CH[0] + 'o';
    if (!gn.coaSeen) { if (g.VR) g.VR = mode === 'high' && g.VR !== 'vv' ? 'v+' : mode === 'high' ? 'vv' : '++'; if (g.VP) g.VP = mode === 'high' && g.VP !== 'bb' ? 'b+' : mode === 'high' ? 'bb' : '++'; }
    else if (g.VP && !hom(g.VP, 'b')) g.VP = mode === 'high' ? 'b+' : '++'; // a lab certificate shows the varin level, not a hidden booster
    const shownRare = rareOf(o.ra);
    if (!shownRare) o.ra = mode === 'high' ? ['?', '+'] : ['+', '+'];
    return o;
  }
  function tally(mg, dg, n) {
    const R = rng(0.4242), out = { col: {}, ar: {}, lean: {}, chemo: {}, rare: {}, mut: {}, dens: {}, vig: [], frost: [], vr: {}, leaf: {}, rib: {} };
    const inc = (o, k) => { o[k] = (o[k] || 0) + 1; };
    for (let i = 0; i < n; i++) {
      const c = cross(mg, dg, R), g = c.g;
      inc(out.col, colourOf(g));
      inc(out.leaf, leafOf(c, 'lc') || 'green'); inc(out.rib, leafOf(c, 'mr') || 'plain');
      inc(out.ar, domOf(TERP_DOM, c.ar[0], c.ar[1]));
      inc(out.lean, g.LN === 'SS' ? 's' : g.LN === 'II' ? 'i' : 'b');
      inc(out.chemo, chemo(c).k);
      if (g.VR) { const f = varFrac(c); inc(out.vr, f >= 0.3 ? 'dom' : f >= 0.06 ? 'high' : f >= 0.015 ? 'some' : 'none'); }
      const rr = rareOf(c.ra.map(x => x === '?' ? 'any' : x)); if (rr) inc(out.rare, rr.k);
      for (const M of MUTG) if (M.rec ? hom(g[M.k], M.a) : has(g[M.k], M.a)) inc(out.mut, M.mut);
      const dsc = (g.DN || 'mm').split('').reduce((a, ch) => a + (ch === 'd' ? 1 : ch === 'a' ? -1 : 0), 0); inc(out.dens, dsc >= 1 ? 'dense' : dsc <= -1 ? 'airy' : 'medium');
    }
    return out;
  }
  const COLW = { green: 'green', purple: 'purple', black: 'near-black', red: 'red', lime: 'lime', frosty: 'frost-white', ghost: 'ghost-pale' };
  const LEANW = { s: 'sativa-leaning', b: 'hybrid', i: 'indica-leaning' };
  const CHEMW = { thc: 'THC-type', bal: 'balanced THC:CBD', cbd: 'CBD-type', thcg: 'THC-type, extra CBG', cbdg: 'CBD-type, extra CBG', cbg: 'CBG-type' };
  const VRW = { none: 'little THCV', some: 'some THCV (landrace level)', high: 'THCV-rich', dom: 'THCV close to or above THC' };
  const pct = (x, n) => Math.round(x / n * 100);
  // lines of text: "Purple buds: 25%" or "Purple buds: 0–25% (untested parent)"
  function preview(momGn, dadGn) {
    const n = 400, lo = tally(publicGn(momGn, 'low'), publicGn(dadGn, 'low'), n);
    const both = momGn.tested && dadGn.tested, lines = [];
    const keys = o => Object.keys(o).sort((a, b) => o[b] - o[a]);
    const list = (o, name) => keys(o).filter(k => o[k] >= n * 0.01).map(k => `${name(k)} ${pct(o[k], n)}%`).join(' · ');
    lines.push({ k: 'Bud colour', v: list(lo.col, c => COLW[c]) });
    lines.push({ k: 'Leaf colour', v: list(lo.leaf, wayW) }); if (Object.keys(lo.rib).some(k => k !== 'plain')) lines.push({ k: 'Midribs', v: list(lo.rib, k => k) });
    lines.push({ k: 'Leading aroma', v: list(lo.ar, a => (PHENO.TERP.find(t => t.k === a) || {}).name || a) });
    lines.push({ k: 'Frame', v: list(lo.lean, k => LEANW[k]) });
    lines.push({ k: 'Bud density', v: list(lo.dens, k => k) });
    lines.push({ k: 'Chemotype', v: list(lo.chemo, k => CHEMW[k]) });
    if (Object.keys(lo.vr).some(k => k !== 'none')) lines.push({ k: 'THCV (varin genes)', v: list(lo.vr, k => VRW[k]) });
    if (keys(lo.rare).length) lines.push({ k: 'Rare', v: list(lo.rare, k => (PHENO.rareOf(k) || {}).name || k) });
    if (keys(lo.mut).length) lines.push({ k: 'Mutations', v: list(lo.mut, k => (PHENO.mutOf(k) || {}).name || k) });
    const sameLine = momGn.base.strain === dadGn.base.strain;
    lines.push({ k: 'Vigour', v: sameLine ? 'same line: no hybrid boost, and each inbred generation loses a little vigour' : 'two different lines: expect hybrid vigour in the first generation' });
    if (!both) lines.push({ k: 'Hidden copies', v: `Odds count only what the parents show${momGn.tested || dadGn.tested ? ' (and the tested parent\'s panel)' : ''}. An untested parent can hide recessive copies (purple, ghost, leaf colours, CBG, varin for THCV, rare genes) that turn up as surprises. A gene panel shows them.` });
    return lines;
  }

  /* ---------- the breeder's notebook: why this plant looks the way it does ---------- */
  const TN = k => ((PHENO.TERP.find(t => t.k === k) || {}).name || k || '').toLowerCase();
  function notes(p, S) {
    const ph = p.ph, gn = ph && ph.gn, P = ph && ph.par; if (!gn || !P) return [];
    const rv = PHENO.reveal(p, S), out = [], M = P.mom, D = P.dad, g = gn.g;
    const add = (lvl, k, v, why) => out.push(rv >= lvl ? { k, v, why, seen: true } : { k, v: 'Not showing yet', why: '', seen: false, lvl });
    // frame (incomplete dominance)
    const LW = { s: 'narrow sativa leaves', b: 'medium hybrid leaves', i: 'broad indica leaves' };
    add(1, 'Frame', LW[ph.lean], M.lean === D.lean ? (ph.lean === M.lean ? 'Same as both parents.' : 'Both parents carried a different leaf gene each: it split this time.') : ph.lean === 'b' ? `Leaf shape blends: half-way between Mom's ${LW[M.lean]} and Dad's ${LW[D.lean]} (incomplete dominance).` : `Takes after ${ph.lean === M.lean ? 'Mom' : 'Dad'}: it got the same leaf gene from both sides.`);
    // vigour
    const hv = ph.hid && ph.hid.heter || 1;
    const vw = ph.hid.vig > 1.04 ? 'fast' : ph.hid.vig < 0.96 ? 'slow' : 'average', pv = [M.vig, D.vig].filter(x => x != null), pa = pv.length ? pv.reduce((x, y) => x + y, 0) / pv.length : 1;
    add(1, 'Vigour', `${vw}: you can see it in its size`, `Vigour is the average of many genes from both parents (theirs: ${pv.map(x => x > 1.04 ? 'fast' : x < 0.96 ? 'slow' : 'average').join(' and ') || 'unknown'}).${hv > 1.02 ? ` Hybrid vigour from crossing two different lines adds a boost${vw === 'slow' ? ', but this one drew the slow copies' : ''}.` : hv < 0.98 ? ' Inbreeding within one line costs a little vigour.' : ''}`);
    // aroma (dominance ladder)
    const A = ph.aroma[0];
    const aWhy = A === M.aroma && A === D.aroma ? 'Both parents lead with it, so it holds.' : A === M.aroma || A === D.aroma ? `Like ${A === M.aroma ? 'Mom' : 'Dad'}. ${TERP_DOM.indexOf(A) < TERP_DOM.indexOf(A === M.aroma ? D.aroma : M.aroma) ? `${cap(TN(A))} tends to dominate ${TN(A === M.aroma ? D.aroma : M.aroma)}, so most of this cross smells this way.` : `This time the sweeter copy won: the other parent passed a hidden copy.`}` : `Neither parent leads with ${TN(A)}: it came from a hidden copy both sides carried (it was recessive in them).`;
    add(2, 'Aroma', `${TN(A)}, with ${TN(ph.aroma[1])}`, aWhy);
    // colour (recessive, with a masking order)
    const C = ph.colour, CM = M.colour, CD = D.colour, cw = c => COLW[c] || c;
    let cWhy;
    if (C === 'green') cWhy = CM !== 'green' || CD !== 'green' ? `Colour genes are recessive: one copy from ${CM !== 'green' ? 'Mom' : 'Dad'} is hidden in this plant. Its own seeds (F2) can throw ${cw(CM !== 'green' ? CM : CD)} again.` : 'Both parents were green.';
    else if (C === CM && C === CD) cWhy = `Both parents were ${cw(C)}, so every seed gets two copies.`;
    else if (C === CM || C === CD) cWhy = `${cw(C)} is recessive: it shows only with two copies. ${C === CM ? 'Mom' : 'Dad'} gave one and ${C === CM ? 'Dad' : 'Mom'} must have been a hidden carrier.`;
    else cWhy = C === 'black' ? 'Purple from both sides plus a dark modifier gene turned it near-black.' : `A surprise: neither parent showed ${cw(C)}. Both carried a hidden copy, a one-in-four chance.`;
    add(4, 'Bud colour', cw(C), cWhy);
    if (gn.lc) {
      const lw = leafOf(gn, 'lc'), k = lw || 'green', from = M.leaf === k && D.leaf === k ? 'Both parents show it.' : M.leaf === k || D.leaf === k ? `Like ${M.leaf === k ? 'Mom' : 'Dad'}.` : 'Neither parent showed it: it came from hidden copies.';
      add(4, 'Leaf colour', wayW(lw), `${from} ${lw ? 'Coloured leaves are recessive: this plant got a copy from both sides.' : gn.tested && gn.lc.some(x => x !== '+') ? `It hides one copy of ${gn.lc.filter(x => x !== '+').map(wayW).join('')}: cross it back or self it to bring it out.` : 'A plain copy from either side is enough to keep leaves green.'} How strongly it shows is part breeding, part luck, and cool nights help.`);
      const rb = leafOf(gn, 'mr'); if (rb) add(2, 'Midribs', rb, rb === 'purple' || rb === 'ruby' ? 'Purple and ruby midribs are dominant: one copy is enough.' : 'A pale or pink midrib is recessive: it needs a copy from both parents.');
    }
    const b = ph.form && ph.form.bud;
    if (b) {
      add(3, 'Bud shape', b.typeTxt, b.type === M.bud || b.type === D.bud ? `From ${b.type === M.bud && b.type === D.bud ? 'both parents' : b.type === M.bud ? 'Mom' : 'Dad'}.` : 'A shape neither parent showed: it came from a hidden copy.');
      if (gn.cx) { const k = cxOf(gn), n = PHENO.calyxOf(k).name, same = gn.cx[0] === gn.cx[1]; add(3, 'Calyxes', n, `${M.cx === k || D.cx === k ? `From ${M.cx === k && D.cx === k ? 'both parents' : M.cx === k ? 'Mom' : 'Dad'}.` : 'Neither parent showed this shape: it came from hidden copies.'} ${/classic|plump|spear/.test(k) ? 'Everyday calyx shapes dominate the odd ones, so one copy is enough.' : same ? 'An odd shape like this needs a copy from both parents.' : 'It wins over the even rarer shape it hides.'}`); }
      add(3, 'Pistils', b.pistCol, b.pistCol === M.pist || b.pistCol === D.pist ? `From ${b.pistCol === M.pist && b.pistCol === D.pist ? 'both parents' : b.pistCol === M.pist ? 'Mom' : 'Dad'}. Orange and rust pistils dominate the rarer pink, white and purple.` : 'Neither parent had this pistil colour: a hidden recessive copy showed up.');
      const mf = mean(gn.q.frost);
      add(4, 'Frost', mf > 1.3 ? 'heavy' : mf > 0.9 ? 'good' : 'light', 'Frost is polygenic: many genes add up, so it lands near the parents\' average, with some luck either way.');
    }
    add(2, 'Density', ph.densTxt, ph.density === M.density && ph.density === D.density ? 'Same as both parents.' : ph.density === 'medium' && M.density !== D.density ? 'Density blends: between a dense and an airy parent.' : `Like ${ph.density === M.density ? 'Mom' : ph.density === D.density ? 'Dad' : 'neither parent: hidden copies combined'}.`);
    if (ph.rare) { const R0 = PHENO.rareOf(ph.rare), dm = RDOM[ph.rare] || 'rec'; add(R0 ? (R0.rvOf ? R0.rvOf(S) : R0.rv) : 4, 'Rare', R0 ? R0.name : ph.rare, `${cap(RDOM_TXT[dm])}. ${M.rare === ph.rare && D.rare === ph.rare ? 'Both parents showed it.' : M.rare === ph.rare || D.rare === ph.rare ? `${M.rare === ph.rare ? 'Mom' : 'Dad'} showed it${dm === 'rec' ? `, and ${M.rare === ph.rare ? 'Dad' : 'Mom'} carried a hidden copy` : ''}.` : dm === 'rec' ? 'Neither parent showed it: both were carriers. A breeder\'s jackpot.' : 'It came from a hidden copy.'}${ph.rareHalf ? ' One copy only: a partial version.' : ''}`); }
    for (const k of ph.mut || []) { const m = PHENO.mutOf(k), G0 = MUTG.find(x => x.mut === k); if (!m) continue; add(1, 'Mutation', m.name, k === 'variegated' ? 'Variegation lives in the chloroplasts, so it passes only through the mother.' : G0 ? (G0.rec ? 'A recessive gene: both parents passed a copy.' : 'A dominant gene: one copy from either parent is enough.') : 'This plant\'s own oddity: not from the parents\' genes.'); }
    if (g.CH) add(gn.tested || ph.coa ? 0 : 9, 'Chemotype', chemo(gn).name, gn.tested || ph.coa ? 'THC and CBD synthase genes are co-dominant: one copy of each gives a balanced plant. A broken copy lets CBG build up.' : '');
    const mc = minorCoa(p);
    if (g.VR || mc) add(mc ? 0 : 9, 'Minor cannabinoids', mc ? minorLine(mc.minor, mc.totalTHC) : '', mc ? minorWhy(gn, mc, P) : '');
    return out.map(x => x.seen ? x : Object.assign(x, { v: x.lvl >= 9 ? 'Needs a lab test' : 'Not showing yet' }));
  }
  const cap = t => t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
  // the latest lab certificate that is back (minor cannabinoids show only through it)
  function minorCoa(p) { const L = p && p.lab, c = L && L.coa; return c && c.kind === 'canna' && c.minor && L.coaSeen ? c : null; }
  // how a level compares with cannabis in general
  function minorRank(k, v, thc) {
    if (k === 'thcv') return thc > 0.05 && v >= thc * 0.85 ? 'THCV-dominant' : v >= 2.5 ? 'exceptional' : v >= 1 ? 'high' : v >= 0.3 ? 'landrace level' : 'typical';
    if (k === 'cbdv') return v >= 1.5 ? 'exceptional' : v >= 0.5 ? 'high' : v >= 0.15 ? 'above average' : 'typical';
    if (k === 'cbg') return v >= 5 ? 'CBG-type' : v >= 1.5 ? 'high' : v >= 0.9 ? 'above average' : 'typical';
    if (k === 'cbc') return v >= 0.7 ? 'high' : v >= 0.4 ? 'above average' : 'typical';
    return 'typical';
  }
  const MINW = { thcv: 'THCV', cbdv: 'CBDV', cbg: 'CBG', cbc: 'CBC' };
  function minorLine(m, thc) { return ['thcv', 'cbg', 'cbc', 'cbdv'].filter(k => k !== 'cbdv' || m.cbdv >= 0.05).map(k => `${MINW[k]} ${m[k] < 0.01 ? '<0.01' : m[k]}%`).join(' · '); }
  function minorWhy(gn, c, P) {
    const m = c.minor, r = minorRank('thcv', m.thcv, c.totalTHC);
    const tv = r === 'THCV-dominant' ? 'THCV is at or above THC: two varin copies plus two booster copies, a line only a breeder makes.' : r === 'exceptional' || r === 'high' ? 'High THCV: this plant carries varin genes (more copies, more THCV). Cross it with another varin plant and grow the seeds on to push it higher.' : r === 'landrace level' ? 'Landrace-level THCV, like the African sativas: likely one varin copy.' : 'Normal THCV for cannabis (under 0.3%).';
    return `${tv} CBG and CBC add up from many small genes. CBN isn't bred: it builds up as THC ages, so harvest on time and store cool.`;
  }
  // buyers pay a little more for lab-certified minor cannabinoids
  function minorMul(G, p) {
    if (!coaReady(G, p)) return { mul: 1, tag: null };
    const c = p.lab.coa; if (c.kind !== 'canna' || !c.minor) return { mul: 1, tag: null };
    const m = c.minor, dom = c.totalTHC > 0.05 && m.thcv >= c.totalTHC * 0.85;
    let mul = 1 + clamp((m.thcv - 0.6) * 0.1, 0, 0.3) + clamp((m.cbdv - 0.4) * 0.1, 0, 0.15) + (chemo(p.ph.gn).k === 'cbg' ? 0 : clamp((m.cbg - 1.2) * 0.04, 0, 0.12)) + clamp((m.cbc - 0.5) * 0.15, 0, 0.06);
    mul = clamp(mul + (dom ? 0.1 : 0), 1, 1.45);
    const tag = dom ? 'THCV-dominant' : m.thcv >= 1 ? 'THCV-rich' : m.cbdv >= 0.5 ? 'CBDV-rich' : m.cbg >= 1.5 && chemo(p.ph.gn).k !== 'cbg' ? 'high CBG' : null;
    return { mul: +mul.toFixed(3), tag };
  }

  /* ---------- the lab: a gene panel (leaf punch) and a full certificate of analysis (buds) ---------- */
  const PANEL_COST = 25, COA_COST = 45, LAB_DAYS = 2, LAB = 'Verdant Analytical (fictional lab)';
  const labOf = p => (p.lab = p.lab || {});
  function canPanel(G, p) {
    const S = sp(p.sp); if (!is(S)) return 'Gene panels are for cannabis.';
    attach(p, S);
    if (p.ph.gn.tested) return 'Already tested.';
    if (labOf(p).panelAt) return 'Sample is at the lab.';
    if (p.stage === 'seedling' && (p.stageH || 0) < DAY * 7) return 'Too small: take a leaf punch once it has a few true leaves.';
    if (mainOf(G).money < PANEL_COST) return `Costs $${PANEL_COST}.`;
    return null;
  }
  function panel(G, p) {
    const why = canPanel(G, p); if (why) return why;
    const M = mainOf(G); M.money -= PANEL_COST; M.spent = (M.spent || 0) + PANEL_COST;
    labOf(p).panelAt = (M.hour || 0) + DAY * LAB_DAYS;
    SIM.log(G, `${sp(p.sp).name}: punched a leaf disc and posted it to the lab for a gene panel. Results in about ${LAB_DAYS} days.`, 'info');
    if (SIM.tlEv) SIM.tlEv(G, p, 'Leaf sent for a gene panel', 'act');
    return null;
  }
  function canCOA(G, p) {
    const S = sp(p.sp); if (!S) return 'Unknown plant.';
    if (!is(S) && !(window.CAPS && CAPS.is(S)) && !/hops/.test(S.id)) return 'The lab tests cannabis, hops and peppers.';
    if (p.health <= 0) return 'Dead plant.';
    const L = labOf(p);
    if (L.coaAt && (mainOf(G).hour || 0) < L.coaAt) return 'A sample is at the lab.';
    if (p.sex === 'm') return 'Males make almost no resin: send a leaf for a gene panel instead.';
    const rv = window.PHENO ? PHENO.reveal(p, S) : 0;
    if (window.CAPS && CAPS.is(S)) { if (p.stage !== 'fruit' || (p.ripe || 0) < 0.5) return 'Send a pod once they start to colour.'; }
    else if (rv < 3) return 'Send buds from mid flower on: before that there is too little resin to measure.';
    if (mainOf(G).money < COA_COST) return `Costs $${COA_COST}.`;
    return null;
  }
  function coa(G, p) {
    const why = canCOA(G, p); if (why) return why;
    const M = mainOf(G), S = sp(p.sp); M.money -= COA_COST; M.spent = (M.spent || 0) + COA_COST;
    const L = labOf(p); L.coaAt = (M.hour || 0) + DAY * LAB_DAYS; L.coa = report(p, S, M); L.n = (L.n || 0) + 1;
    SIM.log(G, `${S.name}: sent a sample to the lab for a full analysis (cannabinoids, terpenes, safety). Results in about ${LAB_DAYS} days.`, 'info');
    if (SIM.tlEv) SIM.tlEv(G, p, 'Sample sent to the lab', 'act');
    return null;
  }
  // lab results land when their time comes: unlock what they show
  function labTick(G, p) {
    const L = p.lab; if (!L) return;
    const now = mainOf(G).hour || 0;
    if (L.panelAt && now >= L.panelAt) { delete L.panelAt; if (p.ph && p.ph.gn) p.ph.gn.tested = 1; L.panelH = now; SIM.log(G, `Gene panel back for ${sp(p.sp).name}: open its Genetics card to see what it carries.`, 'good'); }
    if (L.coaAt && now >= L.coaAt && !L.coaSeen) { L.coaSeen = L.n; if (p.ph) { p.ph.coa = 1; if (p.ph.gn) p.ph.gn.coaSeen = 1; } SIM.log(G, `Lab results back for ${sp(p.sp).name}: open its Genetics card to read the certificate.`, 'good'); }
    if (L.coaSeen && L.coaSeen !== L.n && now >= L.coaAt) { L.coaSeen = L.n; }
  }
  function tick(M) { for (const W of [M, M.garden, M.nursery]) if (W && W.plants) for (const p of W.plants) if (p.lab) labTick(M, p); }
  const coaReady = (G, p) => { const L = p.lab; return !!(L && L.coa && (mainOf(G).hour || 0) >= L.coaAt); };

  // the certificate: fictional but realistic figures worked out from the genes, ripeness and care
  const TPROF = { // terpene profile by aroma family (shares of the total)
    fruit: { 'β-Myrcene': 0.38, 'Ocimene': 0.18, 'Linalool': 0.06, 'β-Caryophyllene': 0.1, 'Limonene': 0.1 },
    citrus: { 'Limonene': 0.42, 'β-Caryophyllene': 0.14, 'β-Myrcene': 0.14, 'Linalool': 0.06, 'α-Pinene': 0.04 },
    gas: { 'β-Caryophyllene': 0.3, 'Limonene': 0.2, 'β-Myrcene': 0.18, 'α-Humulene': 0.1, 'Linalool': 0.04 },
    pine: { 'α-Pinene': 0.34, 'β-Pinene': 0.14, 'β-Myrcene': 0.2, 'β-Caryophyllene': 0.1, 'Limonene': 0.06 },
    earth: { 'β-Myrcene': 0.42, 'α-Humulene': 0.14, 'β-Caryophyllene': 0.18, 'Linalool': 0.04, 'α-Bisabolol': 0.04 },
    spice: { 'β-Caryophyllene': 0.44, 'α-Humulene': 0.16, 'Limonene': 0.1, 'β-Myrcene': 0.12 },
    floral: { 'Linalool': 0.32, 'β-Myrcene': 0.16, 'β-Caryophyllene': 0.12, 'Geraniol': 0.06, 'α-Bisabolol': 0.06 },
    haze: { 'Terpinolene': 0.42, 'Ocimene': 0.14, 'β-Myrcene': 0.14, 'β-Caryophyllene': 0.08, 'α-Pinene': 0.06 },
    skunk: { 'β-Myrcene': 0.3, 'β-Caryophyllene': 0.2, 'Limonene': 0.12, 'α-Humulene': 0.08, 'Ocimene': 0.06 },
    dessert: { 'β-Caryophyllene': 0.3, 'Limonene': 0.24, 'Linalool': 0.1, 'β-Myrcene': 0.1, 'α-Humulene': 0.08 },
  };
  function report(p, S, M) {
    const R = rng((p.seed || 0.5) * 0.37 + (M.hour || 0) / 1e5), day = Math.floor((M.hour || 0) / 24) + 1;
    const head = { lab: LAB, id: `VA-${String(p.id).padStart(4, '0')}-${(Math.floor(R() * 9000) + 1000)}`, day, sample: '' };
    if (window.CAPS && CAPS.is(S) && p.ph && p.ph.pod) {
      const P = p.ph.pod, shu = Math.max(0, P.shu || 0), tot = shu / 16.1; // mg/kg (ppm) of capsaicinoids
      const sh = { c: 0.62 + R() * 0.1, d: 0.22 + R() * 0.06, n: 0.06 + R() * 0.03, h: 0.02 + R() * 0.02 };
      const sum = sh.c + sh.d + sh.n + sh.h;
      return Object.assign(head, { kind: 'pepper', sample: 'whole ripe pod, dried', shu: Math.round(shu), rows: [['Capsaicin', tot * sh.c / sum], ['Dihydrocapsaicin', tot * sh.d / sum], ['Nordihydrocapsaicin', tot * sh.n / sum], ['Homocapsaicin', tot * sh.h / sum]].map(([k, v]) => [k, +(v / 1000).toFixed(3)]), total: +(tot / 1000).toFixed(3), brix: +(5 + R() * 4 + (P.shu < 1000 ? 2 : 0)).toFixed(1), moist: +(8 + R() * 3).toFixed(1) });
    }
    if (/hops/.test(S.id)) {
      const a = 4 + R() * 9;
      return Object.assign(head, { kind: 'hops', sample: 'dried cones', rows: [['Alpha acids', a], ['Beta acids', a * (0.4 + R() * 0.3)], ['Cohumulone (of alpha)', 20 + R() * 15], ['Total oil (mL/100 g)', 0.8 + R() * 1.6]].map(([k, v]) => [k, +v.toFixed(2)]) });
    }
    attach(p, S);
    const gn = p.ph.gn, h = PHENO.hidden(p, S), t = p.stage === 'flower' ? p.stageH / (S.photo.flowerDays * 24) : 1;
    const ripe = clamp(0.5 + t * 0.55, 0.5, 1.02) * clamp(0.75 + p.health / 400, 0.75, 1) * clamp(1 + Math.min(0.06, (p.uv || 0) / 24 / 20 * 0.06), 1, 1.06);
    const pot = h.pot || potOf(gn, h.resin || 1), mp = potOf(gn, h.resin || 1), jit = () => 0.94 + R() * 0.12, vf = varFrac(gn);
    const thcTot = pot.thc * ripe * jit(), cbdTot = (pot.cbd || 0.05) * ripe * jit(), cbgTot = (pot.cbg || mp.cbg) * ripe * jit();
    const acid = 0.9 + R() * 0.05; // most of it is still in the acid form in raw flower
    // varins: bred plants carry them in pot; bought seed works them out from the genes against its THC/CBD
    const thcv = (pot.thcv != null ? pot.thcv * ripe : thcTot * vf / (1 - vf)) * jit(), cbdv = (pot.cbdv != null ? pot.cbdv * ripe : cbdTot * vf / (1 - vf)) * jit();
    const cbgv = cbgTot * vf * 0.4, cbc = (pot.cbc != null ? pot.cbc : mp.cbc) * ripe * jit();
    const cbn = 0.02 + Math.max(0, t - 0.9) * 0.6 + R() * 0.03; // creeps up as the resin ambers and ages
    const canna = [
      ['THCa', thcTot * acid / 0.877], ['Δ9-THC', thcTot * (1 - acid)], ['CBDa', cbdTot * 0.95 / 0.877], ['CBD', cbdTot * 0.05],
      ['CBGa', cbgTot * 0.9 / 0.878], ['CBG', cbgTot * 0.1], ['THCVa', thcv * acid / 0.87], ['THCV', thcv * (1 - acid)], ['CBDVa', cbdv * 0.95 / 0.87], ['CBDV', cbdv * 0.05], ['CBGVa', cbgv],
      ['CBCa', cbc * 0.9 / 0.877], ['CBC', cbc * 0.1], ['CBN', cbn],
    ].map(([k, v]) => [k, Math.max(0, +v.toFixed(2))]);
    const row = k => (canna.find(r => r[0] === k) || [0, 0])[1];
    const minor = { thcv: +(row('THCVa') * 0.87 + row('THCV')).toFixed(2), cbdv: +(row('CBDVa') * 0.87 + row('CBDV')).toFixed(2), cbg: +(row('CBGa') * 0.878 + row('CBG')).toFixed(2), cbc: +(row('CBCa') * 0.877 + row('CBC')).toFixed(2), cbn: row('CBN') };
    const terpTot = clamp((0.9 + (h.terp == null ? 1 : h.terp) * 0.8 + (h.resin || 1) * 0.35) * ripe * jit() * (p.ph.rare === 'gasbomb' ? 1.3 : 1), 0.5, 5.2);
    const prof = {}, addP = (k, w) => { for (const [n, s] of Object.entries(TPROF[k] || TPROF.earth)) prof[n] = (prof[n] || 0) + s * w; };
    addP(p.ph.aroma[0], 0.65); addP(p.ph.aroma[1], 0.3);
    for (const k of ['Nerolidol', 'α-Terpineol', 'Fenchol', 'Valencene']) prof[k] = (prof[k] || 0) + R() * 0.025;
    const sumP = Object.values(prof).reduce((a, b) => a + b, 0);
    const terps = Object.entries(prof).map(([k, v]) => [k, +(v / sumP * terpTot * (0.9 + R() * 0.2)).toFixed(3)]).sort((a, b) => b[1] - a[1]);
    const vsc = /gas|skunk/.test(p.ph.aroma[0]) ? Math.round((40 + R() * 260) * (p.ph.rare === 'gasbomb' ? 2 : 1)) : Math.round(R() * 18); // ng/g of the skunky sulfur compound
    const totalTHC = +(canna[0][1] * 0.877 + canna[1][1]).toFixed(2), totalCBD = +(canna[2][1] * 0.877 + canna[3][1]).toFixed(2);
    const totalCann = +canna.reduce((a, [, v]) => a + v, 0).toFixed(2);
    const mould = (p.mold || 0) > 1.5 || (p.pm || 0) > 1;
    const avg = S.traits && S.traits.thc;
    return Object.assign(head, {
      kind: 'canna', sample: p.stage === 'flower' && t < 0.95 ? `top bud, ${Math.round(t * 100)}% through flower (results as dry weight)` : 'ripe top bud (results as dry weight)',
      canna, totalTHC, totalCBD, totalCann, minor, thcvRatio: totalTHC > 0.05 ? +(minor.thcv / totalTHC).toFixed(2) : null, terps, terpTot: +terps.reduce((a, [, v]) => a + v, 0).toFixed(2), vsc,
      chemo: chemo(gn).name, moist: +(10.5 + R() * 2.5).toFixed(1), aw: +(0.55 + R() * 0.07).toFixed(2),
      micro: mould ? 'FAIL: yeast and mould above limits' : 'Pass', pest: 'None detected', metals: 'Pass',
      vsAvg: avg ? Math.round((totalTHC / avg - 1) * 100) : null,
    });
  }

  /* ---------- gene panel readout ---------- */
  function panelLines(gn) {
    const g = gn.g, out = [], cw = s => s.replace(/\+/g, '+');
    out.push(['Chemotype', `${chemo(gn).name} · ${({ T: 'THC', D: 'CBD', o: 'null' }[g.CH[0]])} / ${({ T: 'THC', D: 'CBD', o: 'null' }[g.CH[1]])}`]);
    for (const L of COL) { const s = g[L.k]; out.push([cap(L.name), hom(s, L.a) ? 'shows it (2 copies)' : has(s, L.a) ? 'carrier (1 hidden copy)' : 'no copy']); }
    out.push([cap(BK.name), hom(g.BK, 'B') ? '2 copies' : has(g.BK, 'B') ? '1 copy' : 'no copy']);
    if (g.VR) { const n = varCopies(gn); out.push(['Varin genes (THCV)', `${n.n ? n.n + ' cop' + (n.n > 1 ? 'ies' : 'y') : 'no copy'}${n.b ? ` · booster ${n.b === 2 ? '2 copies' : '1 hidden copy'}` : ''}`]); }
    out.push(['Aroma copies', gn.ar.map(TN).join(' / ') + ' · ' + gn.ar2.map(TN).join(' / ')]);
    out.push(['Pistil copies', gn.pc.join(' / ')]); out.push(['Bud-shape copies', gn.bt.map(k => (PHENO.BUDS[k] || {}).name || k).join(' / ')]); if (gn.cx) out.push(['Calyx copies', gn.cx.map(k => PHENO.calyxOf(k).name).join(' / ')]);
    const rr = gn.ra.filter(x => x !== '+'); out.push(['Rare genes', rr.length ? rr.map(k => (PHENO.rareOf(k) || {}).name || k).join(' + ') + (gn.ra[0] === gn.ra[1] ? ' (2 copies)' : ' (1 copy)') : 'none']);
    for (const k of LGK) if (gn[k]) out.push([LEAFG[k].name + ' copies', gn[k].map(v => copyW(k, v)).join(' / ')]);
    const ms = MUTG.filter(M => has(g[M.k], M.a)); out.push(['Mutation genes', ms.length ? ms.map(M => `${M.name} (${hom(g[M.k], M.a) ? '2 copies' : '1 copy'})`).join(', ') : 'none']);
    out.push(['Line stability', `${Math.round(stability(gn) * 100)}% of genes fixed`]);
    return out;
  }
  function carriers(gn) {
    const g = gn.g, out = [];
    for (const L of COL) if (has(g[L.k], L.a) && !hom(g[L.k], L.a)) out.push(L.name);
    for (const M of MUTG.filter(M => M.rec)) if (has(g[M.k], M.a) && !hom(g[M.k], M.a)) out.push(M.name);
    const rr = rareOf(gn.ra); for (const x of gn.ra) if (x !== '+' && !(rr && rr.k === x)) out.push((PHENO.rareOf(x) || {}).name || x);
    if (gn.lc) for (const v of gn.lc) if (v !== '+' && leafOf(gn, 'lc') !== v) out.push(wayW(v) + ' leaves');
    if (gn.cx) for (const k of gn.cx) if (k !== cxOf(gn)) out.push(PHENO.calyxOf(k).name);
    if (/o/.test(g.CH) && g.CH !== 'oo') out.push('CBG (broken synthase)');
    if (has(g.VR, 'v')) out.push(hom(g.VR, 'v') ? 'varin x2 (THCV)' : 'varin (THCV)');
    if (has(g.VP, 'b') && !hom(g.VP, 'b')) out.push('varin booster');
    return [...new Set(out)];
  }

  /* ---------- naming your own line ---------- */
  function canName(p) { if (!p.ph || !p.ph.cross || !p.ph.gn) return 'Only plants you bred can found a line.'; return null; }
  const SYL = ['Moon', 'Velvet', 'Ember', 'Frost', 'Nova', 'Hollow', 'Saint', 'Glacier', 'Cobalt', 'Wild', 'Echo', 'Ivory', 'Rogue', 'Silk', 'Thunder', 'Opal'];
  const SYL2 = ['Runtz', 'Haze', 'Cake', 'Kush', 'Gelato', 'Fuel', 'Bloom', 'Dream', 'Mints', 'Sorbet', 'Crown', 'Tusk', 'Cookies', 'Glue', 'Zest', 'Unicorn'];
  function suggestName(p, n) { const R = rng(((p.seed || 0.5) * 7.3 + (n || 0) * 0.137) % 1); return `${SYL[Math.floor(R() * SYL.length)]} ${SYL2[Math.floor(R() * SYL2.length)]}`; }
  function nameLine(G, p, name) {
    const why = canName(p); if (why) return why;
    name = String(name || '').replace(/[<>&"]/g, '').trim().slice(0, 28); if (name.length < 2) return 'Give it a name.';
    p.ph.cross.line = name; p.ph.cross.name = name; p.ph.gn.base.strain = name;
    SIM.log(G, `You named your line "${name}". Seeds and pollen from this plant carry the name.`, 'good');
    return null;
  }


  // styles for the genetics card, lab certificate and hunt bench
  if (typeof document !== 'undefined' && !document.getElementById('gxcss')) {
    const st = document.createElement('style'); st.id = 'gxcss';
    st.textContent = `.glin{display:flex;gap:6px;align-items:stretch;margin:2px 0 6px}.gpar{flex:1;min-width:0;padding:8px;border-radius:12px;background:rgba(127,184,200,.07);border:1px solid rgba(127,184,200,.18)}.gpar b{display:block;font-size:13px;line-height:1.2}.gpar small{display:block;color:var(--dim);font-size:11px;margin:1px 0 4px}.gsex{display:block;font:600 9.5px/1.2 var(--mono,monospace);letter-spacing:.1em;text-transform:uppercase;color:#7fb8c8;margin-bottom:2px}.gxx{align-self:center;color:var(--dim);font-size:18px}.gchips{display:flex;flex-wrap:wrap;gap:3px}.gchips i{font-style:normal;font-size:10.5px;padding:2px 6px;border-radius:9px;background:rgba(255,255,255,.07);color:var(--ink)}
.gnotes{display:grid;grid-template-columns:1fr;gap:5px;margin:0 0 8px}.gnote{padding:7px 9px;border-radius:10px;background:rgba(255,255,255,.035);border-left:2px solid rgba(143,209,106,.55)}.gnote em{display:block;font:600 9.5px/1.2 var(--mono,monospace);letter-spacing:.12em;text-transform:uppercase;color:#7fb8c8;font-style:normal}.gnote b{display:block;font-size:13px;margin:2px 0;font-weight:600}.gnote small{display:block;font-size:11.5px;color:var(--dim);line-height:1.4}.gnote.unk{border-left-color:rgba(255,255,255,.15)}.gnote.unk b{opacity:.55;font-weight:500}
.gpanel{display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-bottom:8px}.gpanel div{padding:6px 8px;border-radius:9px;background:rgba(240,166,255,.06)}.gpanel em{display:block;font:600 9px/1.2 var(--mono,monospace);letter-spacing:.1em;text-transform:uppercase;color:#d9a6e6;font-style:normal}.gpanel b{display:block;font-size:12px;font-weight:600;margin-top:2px}.gxcard .btn.wide{margin-top:6px}.gxn{color:#f0a6ff;font-weight:600}
.coa{background:#f4f1e8;color:#1d2326;border-radius:12px;padding:10px 12px;margin:4px 0 8px}.coa .sub{color:#4d5a5e}.coa .lh{color:#1d2326}.coa .lh small{color:#6b777a}.ctiles{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:6px 0}.ctile{background:#fff;border:1px solid #d9d4c6;border-radius:9px;padding:6px}.ctile small{display:block;font-size:9.5px;text-transform:uppercase;letter-spacing:.08em;color:#6b777a}.ctile b{display:block;font-size:15px;margin-top:2px}.ctile em{display:block;font-style:normal;font-size:10px;color:#2f7d4f}
.coat{width:100%;border-collapse:collapse;font-size:12px;margin:2px 0 6px}.coat th{text-align:left;font-size:10px;text-transform:uppercase;letter-spacing:.06em;color:#6b777a;border-bottom:1px solid #cfc9b9;padding:3px 4px}.coat td{padding:3px 4px;border-bottom:1px solid #e6e1d4}.coat td:not(:first-child),.coat th:not(:first-child){text-align:right;font-variant-numeric:tabular-nums}.coat td.good{color:#2f7d4f}.coat td.bad{color:#b23a2a;font-weight:600}
.cterp div{display:grid;grid-template-columns:118px 1fr 52px;align-items:center;gap:6px;font-size:12px;margin:2px 0}.cterp i{display:block;height:7px;border-radius:4px;background:linear-gradient(90deg,#5aa36f,#b8d46a)}.cterp b{text-align:right;font-weight:600;font-variant-numeric:tabular-nums}
.hgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:6px}.hcard{display:flex;flex-direction:column;border-radius:12px;border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.03);overflow:hidden}.hcard.special{border-color:rgba(240,166,255,.55);box-shadow:0 0 16px -8px #f0a6ff}.hcard.strong{border-color:rgba(143,209,106,.45)}.hcard.strange{border-color:rgba(233,196,106,.5)}.hn.hstr{color:#8fe3f0;opacity:.85;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.hcard.keep{background:rgba(143,209,106,.13);border-color:#8fd16a}
.hmain{all:unset;cursor:pointer;display:flex;flex-direction:column;gap:3px;padding:7px 8px;color:var(--ink)}.hmain[disabled]{cursor:default}.htop{display:flex;gap:6px;align-items:center}.htop em{font-style:normal;font:600 10px var(--mono,monospace);color:var(--dim)}.hsex.m{color:#7fb8ff}.hsex.f{color:#f0a6ff}.hk{margin-left:auto;color:#8fd16a;font-size:11px}.hbar{display:grid;grid-template-columns:46px 1fr;align-items:center;gap:4px}.hbar small{font-size:10px;color:var(--dim)}.hbar i{display:block;height:5px;border-radius:3px;background:#8fd16a}.hn{font-size:10.5px;color:var(--dim);line-height:1.3}.hn.lab{color:#d9a6e6}.htest{all:unset;cursor:pointer;font-size:10.5px;text-align:center;padding:4px;border-top:1px solid rgba(255,255,255,.06);color:#7fb8c8}.htest[disabled]{opacity:.4}`;
    (document.head || document.documentElement).appendChild(st);
  }
  window.GENES = { leafOf, LEAFG, varFrac, varCopies, minorMul, minorRank, minorLine, minorCoa, upgrade, is, attach, cross, express, child, preview, notes, panelLines, carriers, chemo, stability, colourOf, potOf, publicGn, report, canPanel, panel, canCOA, coa, coaReady, tick, labTick, PANEL_COST, COA_COST, LAB, canName, nameLine, suggestName, COLW, RDOM, RDOM_TXT, TERP_DOM, MUTG, COL, sumOf, rng, het };
})();

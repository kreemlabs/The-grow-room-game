/* Phenotypes and the grower's senses.
 * Seed-grown plants that are not genetically uniform drift: siblings from one packet differ in colour,
 * aroma, structure and vigour. Clones, grafts, runners, rhizomes and offsets are copies of one plant and
 * do not drift. Each plant gets its phenotype when it is planted (stored on p.ph).
 * PHENO.senses() describes what you would notice up close: smell, soil moisture, leaf feel, density. */
(function () {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) ^ 0x5bd1e995; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const pick = (list, r) => { const tot = list.reduce((a, x) => a + (x.w || 1), 0); let t = r * tot; for (const x of list) { t -= (x.w || 1); if (t <= 0) return x; } return list[list.length - 1]; };

  /* ---------- cannabis: terpene and volatile-sulfur chemotypes ---------- */
  const TERP = [
    { k: 'fruit', name: 'Sweet fruit', words: /berry|grape|fruit|mango|tropical|candy|cherry|strawberr|pineapple|blueberr/i, note: 'ripe berries and mango', chem: 'myrcene and ocimene', rub: 'sweet and jammy' },
    { k: 'citrus', name: 'Citrus zest', words: /lemon|citrus|tangerine|orange|zest|lime/i, note: 'lemon peel and tangerine', chem: 'limonene', rub: 'sharp lemon peel' },
    { k: 'gas', name: 'Gas and fuel', words: /diesel|fuel|gas|chem/i, note: 'diesel, rubber and sour fuel', chem: 'volatile sulfur compounds (prenylthiol) over caryophyllene', rub: 'pungent fuel that clings to your fingers' },
    { k: 'pine', name: 'Pine and forest', words: /pine|wood|cedar|forest/i, note: 'pine needles and cedar', chem: 'alpha-pinene and myrcene', rub: 'fresh, resinous pine' },
    { k: 'earth', name: 'Earth and hash', words: /earth|hash|sandalwood|kush|musk|coffee|chocolate/i, note: 'damp earth, hash and sandalwood', chem: 'myrcene, humulene and caryophyllene', rub: 'musky and earthy' },
    { k: 'spice', name: 'Pepper and spice', words: /pepper|spic|anise|clove/i, note: 'cracked black pepper and clove', chem: 'beta-caryophyllene', rub: 'peppery and warm' },
    { k: 'floral', name: 'Floral', words: /floral|lavender|flower/i, note: 'lavender and violets', chem: 'linalool', rub: 'soft and flowery' },
    { k: 'haze', name: 'Haze and incense', words: /haze|incense|terpinolene/i, note: 'sharp herbs, tea tree and incense', chem: 'terpinolene', rub: 'bright, sharp and herbal' },
    { k: 'skunk', name: 'Skunk funk', words: /skunk|cheese|funk/i, note: 'skunk and sharp cheese', chem: 'volatile sulfur compounds', rub: 'loud, sour funk' },
    { k: 'dessert', name: 'Dessert', words: /vanilla|cream|cake|cookie|dessert|toffee|caramel|sweet/i, note: 'vanilla, dough and caramel', chem: 'caryophyllene with limonene and esters', rub: 'sweet bakery' },
  ];
  // the smell a strain is known for: its lead family, its usual second, and one that sometimes stands in
  const COMPAT = { fruit: ['dessert', 'citrus', 'floral', 'gas'], citrus: ['pine', 'fruit', 'haze', 'gas', 'dessert'], gas: ['earth', 'skunk', 'citrus', 'pine', 'spice'], pine: ['citrus', 'earth', 'spice', 'haze'], earth: ['pine', 'spice', 'gas', 'dessert'], spice: ['earth', 'pine', 'citrus', 'gas'], floral: ['fruit', 'citrus', 'dessert', 'haze'], haze: ['citrus', 'spice', 'pine', 'floral'], skunk: ['gas', 'earth', 'spice', 'fruit'], dessert: ['fruit', 'citrus', 'spice', 'earth', 'gas'] };
  const strHash = t => { let h = 7; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0; return h; };
  function house(S, txt) {
    if (S.nose) return S.nose; if (S.kin) return house(S.kin, S.kin.name + ' ' + ((S.kin.notes || [])[0] || ''));
    const hs = strHash(S.id || S.name || '') % 99991, hr = k => hash(hs, 900 + k);
    const m = TERP.map((t, i) => ({ k: t.k, n: (txt.match(new RegExp(t.words.source, 'gi')) || []).length, i })).filter(x => x.n > 0).sort((x, y) => y.n - x.n || x.i - y.i).map(x => x.k);
    const lead = m[0] || TERP[Math.floor(hr(1) * TERP.length)].k;
    const opts = COMPAT[lead], second = m.find(k => k !== lead) || opts[Math.floor(hr(2) * opts.length)];
    const rest = opts.filter(k => k !== second), alt = rest[Math.floor(hr(3) * rest.length)] || second;
    return [lead, second, alt];
  }
  /* What colours a strain has in its genes. Close to half the seed-bank strains stay green however they are grown (k 'never'); others show colour now and then, and a few are
     known for it. Each has its own short list of leaf shades, midribs, veins, edges and autumn colours, so strains differ, and crossing brings the lists together. */
  const FAM = { purple: ['violet', 'dusk', 'tiger', 'slate', 'magenta'], black: ['ink', 'ember', 'lacquer'], red: ['wine', 'rose', 'copper'] }, RIBS = ['purple', 'purple', 'ruby', 'ruby', 'lime', 'lime', 'cream', 'yellow', 'pink', 'dark'], EDGES = ['gold', 'lime', 'purple', 'crimson', 'cream'], AUTUMN = ['fire', 'peach', 'copper', 'pink', 'lemon', 'bronze', 'scarlet'];
  const famOf = way => Object.keys(FAM).find(k => FAM[k].includes(way)) || null, PALS = new Map();
  function strainPal(S) {
    const id = S ? S.name.replace(/ \(?auto(flower)?\)?$/i, '') : '', old = PALS.get(id); if (old) return old;
    const hs = strHash('leaf ' + id) | 0, h = k => hash(hs, k), W = !S || S.wild, red = !W && /cherry|red|strawberr|ruby|pink|watermelon/i.test(id), candy = !W && /rainbow zest|chewy fruit/i.test(id), known = red || candy || !W && /purple|grape|blue|gsc|cookies|biscuit|punch|granddaddy|black|dark/i.test(id), u = h(1), k = W ? 'wild' : known ? 'known' : u < 0.45 ? 'never' : u < 0.75 ? 'rare' : 'some';
    const some = (L, n, q) => { const o = []; for (let i = 0; i < n; i++) { const x = L[Math.floor(h(q + i) * L.length)]; if (!o.includes(x)) o.push(x); } return o; }, none = k === 'never', all = W || candy; // Rainbow Zest and its child carry every colour family
    const P = { k, red, n: { never: 0, rare: 1, some: 2, known: 2, wild: 2 }[k], ways: {}, rib: all ? RIBS : none ? [] : some(RIBS, 1 + (h(2) < 0.6), 10), net: all ? RIBS : none ? [] : some(RIBS, 1, 20), edge: all ? EDGES : none ? [] : some(EDGES, 1 + (h(3) < 0.4), 30), path: all ? AUTUMN : none ? [] : some(AUTUMN, 1 + (h(4) < 0.5), 40) };
    for (const f in FAM) P.ways[f] = all ? FAM[f] : some(FAM[f], 2, 50 + f.length * 5); PALS.set(id, P); return P;
  }
  /* What kind of calyx a plant grows. It is in the genes: a strain has a kind of its own (and a second one that turns up in some of its seeds), so one plant's calyxes match and two strains'
     don't. Listed from the most dominant copy down: the first three are what most cannabis shows, the odd ones further down need a copy from both parents. w: how common, s and i: in sativas and indicas */
  const CALYX = [
    { k: 'classic', name: 'plump teardrop calyxes', w: 12 }, { k: 'plump', name: 'fat, swollen calyxes', w: 8, i: 13, s: 3 }, { k: 'spear', name: 'long, slim, spear-shaped calyxes', w: 7, s: 13, i: 2 },
    { k: 'claw', name: 'hooked calyxes, tips curled out like claws', w: 2.5 }, { k: 'scale', name: 'broad, flat calyxes laid like roof tiles', w: 2, i: 3.5 }, { k: 'onion', name: 'onion-shaped calyxes with a thin neck', w: 2 },
    { k: 'hood', name: 'keeled calyxes bowed over like hoods', w: 2 }, { k: 'whisker', name: 'small calyxes with long, wandering tips', w: 1.5, s: 3 }, { k: 'trumpet', name: 'open calyxes with flared, trumpet lips', w: 0.4 },
    { k: 'ridged', name: 'deeply ridged, pod-like calyxes', w: 0.33 }, { k: 'grain', name: 'tiny, tightly packed calyxes, like grain', w: 0.28 }, { k: 'twist', name: 'calyxes twisted like barley sugar', w: 0.23 }, { k: 'twin', name: 'twin calyxes, grown together in pairs', w: 0.23 },
    { k: 'pigtail', name: 'round calyxes with a corkscrew pig\'s tail', w: 0.5 }, { k: 'bun', name: 'round calyxes, tops gathered into a swirl', w: 0.5, i: 0.75 }, { k: 'rosebud', name: 'calyxes rolled into a spiral like rosebuds', w: 0.5 }, { k: 'snail', name: 'calyxes coiled up like snails', w: 0.4 },
    { k: 'shell', name: 'round calyxes split open like shells', w: 0.45 }, { k: 'pitcher', name: 'jug-shaped calyxes with a lid', w: 0.35 }, { k: 'bell', name: 'round calyxes with ruffled bell mouths', w: 0.4 }, { k: 'star', name: 'calyxes that open into little stars', w: 0.4 }];
  // PLAIN: what most cannabis shows. MILD: a little out of the ordinary. Everything else is a rare expression (v1.76): about one bought seed in seven, more in the wild lots
  const PLAIN = new Set(['classic', 'plump', 'spear']), MILD = new Set(['claw', 'scale', 'onion', 'hood', 'whisker']), calyxRoll = (u, t, rare, not) => { const W = c => (c[t] || c.w) * (PLAIN.has(c.k) || MILD.has(c.k) ? 1 : rare), L = CALYX.filter(c => c.k !== not); u *= L.reduce((a, c) => a + W(c), 0); for (const c of L) if ((u -= W(c)) <= 0) return c.k; return L[0].k; };
  const calyxOf = k => CALYX.find(c => c.k === k) || CALYX[0], calyxDom = (a, b) => CALYX.indexOf(calyxOf(a)) <= CALYX.indexOf(calyxOf(b)) ? a : b, CLXS = new Map();
  // so that every rare kind can be found somewhere: strains known for one, and strains that hide one in some of their seeds
  const SHOWN = { 'OG Kush': 'rosebud', Blueberry: 'pigtail', 'Skunk #1': 'snail' }, HIDDEN = { Gelato: 'pigtail', 'Granddaddy Purple': 'rosebud', 'Purple Haze': 'star', 'Do-Si-Dos': 'bell', Trainwreck: 'grain', 'White Widow': 'ridged', Chemdawg: 'pitcher', 'Strawberry Cough': 'twin', 'Jack Herer': 'twist', 'Bubba Kush': 'bun', 'Hindu Kush': 'shell', 'Thai Stick': 'trumpet' };
  function strainCalyx(S) {
    const id = S ? S.name.replace(/ \(?auto(flower)?\)?$/i, '') : '', old = CLXS.get(id); if (old) return old;
    const hs = strHash('calyx ' + id) | 0, ty = (S && S.traits && S.traits.type) || '', t = /sativa/i.test(ty) ? 's' : /indica/i.test(ty) ? 'i' : 'w';
    // the second kind is the one a pheno hunt turns up, so it is odd more often
    const main = SHOWN[id] || calyxRoll(hash(hs, 1), t, 1), o = { main, alt: HIDDEN[id] || calyxRoll(hash(hs, 2), t, 2.5, main) }; CLXS.set(id, o); return o;
  }
  // k: the kind this plant shows; k2: a second kind that turns up on a few of its calyxes (the hidden copy leaking through), or null
  // b, sh: an odd kind seldom takes over the whole flower. sh of the calyxes wear it and the rest are of the everyday kind b; now and then a plant wears it nearly all over
  function calyxForm(p) {
    const f = calyxKind(p); if (PLAIN.has(f.k)) return f; const S = p.sp && window.SIM ? SIM.species(p.sp) : null, C = strainCalyx(S), sd = seedOf(p), u = hash(sd, 853), v = hash(sd, 854);
    const b = PLAIN.has(C.main) ? C.main : PLAIN.has(C.alt) ? C.alt : hash(sd, 855) < 0.6 ? 'classic' : (p.ph || {}).lean === 's' ? 'spear' : 'plump', sh = u > 0.93 ? 0.85 + 0.1 * v : MILD.has(f.k) ? 0.35 + 0.35 * v : 0.26 + 0.34 * Math.pow(v, 1.3);
    return { k: f.k, k2: f.k2, b, sh };
  }
  // how it reads on the plant's card
  const calyxTxt = p => { const f = calyxForm(p), n = calyxOf(f.k).name; return !f.sh ? n : f.sh > 0.8 ? n + ' all over the flower' : f.sh > 0.36 ? n + ' among ordinary ones' : 'a few ' + n + ' among ordinary ones'; };
  function calyxKind(p) {
    const ph = p.ph || {}; if (ph.cx) return ph.cx;
    const S = p.sp && window.SIM ? SIM.species(p.sp) : null, sd = seedOf(p), u = hash(sd, 850), any = calyxRoll(hash(sd, 851), 'w', S && S.wild ? 3 : 1), C = strainCalyx(S);
    const k = !S || S.wild || u > 0.94 ? any : u < 0.78 ? C.main : C.alt, b = hash(sd, 852) < 0.35 ? (k === C.main ? C.alt : C.main) : null;
    return { k, k2: b && b !== k && calyxDom(k, b) === k ? b : null };
  }
  function cannaPheno(S, r, old, set) {
    const txt = (S.name + ' ' + (S.notes || []).join(' ') + ' ' + (S.traits ? S.traits.type : '')).toLowerCase();
    // v1.02: a seed-bank strain is a stable line, so its seeds keep the strain's known smell. Wild mixes come from breeding.
    const [hk, hk2, alt] = house(S, (S.name + ' ' + ((S.notes || [])[0] || '')).replace(/_/g, ' ')), byK = k => TERP.find(t => t.k === k);
    let roll = r(1), a = byK(roll < 0.94 ? hk : hk2), b = byK(roll < 0.82 ? hk2 : roll < 0.94 ? alt : hk);
    // v1.78: modern dessert hybrids and landraces are mixed lines, so part of a pack leans to another family (strains.js, S.loose)
    if (S.loose && !set && r(61) < S.loose[0]) { const to = S.loose[1].filter(k => k !== hk), was = a; a = byK(to[Math.floor(r(62) * to.length)]); if (b === a) b = was; }
    const W = S.wild; // v1.22: wild lots (landrace seed, seed-swap mixes) are not stable lines, so every seed rolls its own nose
    if (W) {
      const cue = k => (W.cues || []).includes(k) ? 3 : 1;
      a = byK(pick(TERP.map(t => ({ k: t.k, w: cue(t.k) })), r(1)).k);
      b = byK(pick(TERP.filter(t => t.k !== a.k).map(t => ({ k: t.k, w: cue(t.k) * (COMPAT[a.k].includes(t.k) ? 1.6 : 1) })), r(2)).k);
    }
    const ty = (S.traits && S.traits.type) || 'Hybrid';
    const lean = pick([{ k: 'i', name: 'broad-leaf, squat (indica-leaning)', w: /Indica/.test(ty) ? 6 : 2 }, { k: 'b', name: 'balanced', w: 4 }, { k: 's', name: 'narrow-leaf, tall (sativa-leaning)', w: /Sativa/.test(ty) ? 6 : 2 }], r(3));
    const pal = strainPal(S), purpleBias = old ? (W ? 0.24 : pal.k === 'known' && !pal.red ? 0.6 : [0, 0.08, 0.22][pal.n]) : W ? 0.14 : pal.k === 'known' && !pal.red ? (/rainbow zest|chewy/i.test(S.name) ? 0.2 : /purple|grape|granddaddy|black/i.test(S.name) ? 0.6 : 0.25) : [0, 0.03, 0.08][pal.n]; // many strains never colour by themselves: it has to be bred in. old: the odds before v1.77
    const blackBias = /black|dark|obsidian|night/i.test(S.name) ? 0.55 : 0.2, redBias = old ? (W ? 0.14 : pal.red ? 0.45 : [0, 0.05, 0.12][pal.n]) : W ? 0.08 : /rainbow zest|chewy/i.test(S.name) ? 0.16 : pal.red ? 0.3 : [0, 0.02, 0.05][pal.n];
    const colour = r(4) < purpleBias ? (r(12) < blackBias ? 'black' : 'purple') : r(13) < redBias ? 'red' : r(5) < 0.22 ? 'lime' : r(6) < 0.33 ? 'frosty' : 'green';
    const dens = pick([{ k: 'dense', name: 'rock-hard, dense', w: lean.k === 'i' ? 5 : 2 }, { k: 'medium', name: 'medium', w: 4 }, { k: 'airy', name: 'airy and foxtailing', w: lean.k === 's' ? 4 : 1 }], r(7));
    const keeper = r(8) < 0.16; // a standout plant
    return {
      name: `${a.name} pheno`, aroma: [a, b], lean: lean.k, leanTxt: lean.name, colour, density: dens.k, densTxt: dens.name,
      leafW: lean.k === 'i' ? 1.2 : lean.k === 's' ? 0.75 : 1, stretch: lean.k === 's' ? 1.35 : lean.k === 'i' ? 0.75 : 1,
      yieldMul: (dens.k === 'dense' ? 1.04 : dens.k === 'airy' ? 0.94 : 1) * (keeper ? 1.08 : 1) * (0.94 + r(9) * 0.1), keeper,
      traits: [`Aroma: ${a.note}, with a background of ${b.note}`, `Structure: ${lean.name}`, `Buds: ${dens.name}`].concat(keeper ? ['A standout "keeper": vigorous, heavy and loud'] : [])
    };
  }

  /* ---------- the rest of the plant kingdom ---------- */
  // [test on species id, drift level, why, list of phenotypes [name, weight, {aroma, fruitCol, petal, leafW, tint, yieldMul, heat, traits}]]
  const NONE = (why, aroma) => ({ drift: 'none', why, list: [['True to type', 1, { aroma }]] });
  const BASIL_CH = {
    linalool: 'sweet, floral, like lavender and bay', eugenol: 'warm clove', anise: 'liquorice and anise (methyl chavicol)', citral: 'lemon sherbet (citral)', cinnamon: 'cinnamon and spice (methyl cinnamate)'
  };
  const RULES = [
    [/^cannabis_photo_hops/, () => NONE('Hops are grown from rhizome cuttings of a named female plant, so every plant is a copy of the same genetics.', null)],
    [/^leaf_shrub_(kratom|coca|salvia|kanna)|wild_dagga|poppy/, () => ({ drift: 'none', why: 'Usually grown from cuttings, so plants are copies of one parent.', list: [['True to type', 1, {}]] })],
    [/^basil_genovese_.*basil|^leafy_herb_.*mint/, S => ({ drift: 'moderate', why: S.origin === 'Wild' || S.origin === 'Landrace' ? 'Local and wild seed: every plant leans its own way in scent, leaf and habit.' : 'Seed is mostly true to its packet, with small differences in scent, leaf and size. Some plants carry a hidden trait.', list: [['Typical', 1, {}]] })],
    [/basil_genovese_purple/, () => ({ drift: 'high', why: 'Purple basil from seed is famously unstable: many seedlings revert, showing green blotches or turning fully green.', list: [['Deep purple', 5, { aroma: BASIL_CH.linalool, tint: [1.0, 0.8, 1.05] }], ['Purple with green blotches', 3, { aroma: BASIL_CH.linalool }], ['Reverted to green', 2, { aroma: BASIL_CH.linalool + ', a little sharper', tint: [0.95, 1.08, 0.95] }]] })],
    [/holy_basil/, () => ({ drift: 'moderate', why: 'Tulsi seed is diverse; aroma ranges from clove to lemony.', list: [['Clove-forward (eugenol)', 5, { aroma: BASIL_CH.eugenol }], ['Lemony', 2, { aroma: 'lemon and mint' }], ['Purple-stemmed Krishna type', 2, { aroma: BASIL_CH.eugenol + ' and pepper', tint: [1, 0.9, 1] }]] })],
    [/basil_genovese_thai/, () => ({ drift: 'low', why: 'Thai basil seed is fairly uniform.', list: [['Anise-forward', 1, { aroma: BASIL_CH.anise }]] })],
    [/basil_genovese_lemon/, () => ({ drift: 'low', why: 'Lemon basil seed is fairly uniform.', list: [['Lemon', 1, { aroma: BASIL_CH.citral }]] })],
    [/basil_genovese_cinnamon/, () => ({ drift: 'low', why: 'Fairly uniform from seed.', list: [['Cinnamon', 1, { aroma: BASIL_CH.cinnamon }]] })],
    [/^basil_genovese$/, () => ({ drift: 'moderate', why: 'Basil cross-pollinates readily, so seed-grown plants vary in the balance of aroma oils (chemotype) and leaf size.', list: [['Sweet and floral (linalool)', 5, { aroma: BASIL_CH.linalool + ', with clove' }], ['Clove-heavy (eugenol)', 3, { aroma: BASIL_CH.eugenol + ', peppery' }], ['Anise-leaning', 1, { aroma: BASIL_CH.anise }], ['Big-leaf lettuce type', 1, { aroma: 'mild and sweet', leafW: 1.2 }]] })],
    [/cilantro|dill/, () => ({ drift: 'low', why: 'Self-pollinating seed, mostly uniform. Some plants bolt sooner than others.', list: [['Typical', 1, { aroma: null }]] })],
    [/peppermint/, () => NONE('Peppermint is a sterile hybrid; it can only be grown from cuttings or runners, so every plant is identical.', 'cooling menthol')],
    [/spearmint/, () => ({ drift: 'low', why: 'Usually grown from cuttings; seed-grown spearmint varies a little.', list: [['Sweet spearmint (carvone)', 1, { aroma: 'sweet, gum-like spearmint (carvone)' }]] })],
    [/oregano/, () => ({ drift: 'high', why: 'Seed-grown oregano is notoriously variable. Only some seedlings carry the strong carvacrol flavour; others are bland.', list: [['Pungent Greek type (carvacrol)', 4, { aroma: 'hot, pungent pizza-herb (carvacrol)', yieldMul: 1.0 }], ['Thyme-like (thymol)', 2, { aroma: 'thyme-like and medicinal (thymol)' }], ['Mild and bland', 3, { aroma: 'faint and grassy', yieldMul: 0.85 }]] })],
    [/thyme/, () => ({ drift: 'moderate', why: 'Seed-grown thyme varies in oil content and habit.', list: [['Thymol-rich', 4, { aroma: 'warm, sharp thymol' }], ['Mild', 2, { aroma: 'soft and woody' }]] })],
    [/stevia/, () => ({ drift: 'moderate', why: 'Seedlings vary widely in sweetness (steviol glycoside content); commercial growers use clones.', list: [['Very sweet', 2, { aroma: 'leaf tastes intensely sweet', yieldMul: 1.15 }], ['Average', 4, { aroma: 'sweet with a liquorice finish' }], ['Bitter, low sweetness', 2, { aroma: 'sweet then bitter', yieldMul: 0.8 }]] })],
    [/lemon_balm/, () => ({ drift: 'low', why: 'Mostly uniform from seed.', list: [['Lemony', 1, { aroma: 'soft lemon and mint (citral, citronellal)' }]] })],
    [/rosemary|lemongrass|chives|parsley|sage/, (S) => NONE(/rosemary|lemongrass|chives/.test(S.id) ? 'Usually propagated from cuttings or division, so plants match the parent.' : 'Seed is uniform and stable.', /rosemary/.test(S.id) ? 'resinous pine and camphor' : /lemongrass/.test(S.id) ? 'strong lemon (citral)' : /sage/.test(S.id) ? 'musky, camphor-like' : /chives/.test(S.id) ? 'mild onion' : 'fresh, green and grassy')],
    [/lavender_grosso/, () => NONE('Grosso is a sterile hybrid lavandin, only grown from cuttings.', 'sharp lavender with camphor')],
    [/lavender_munstead/, () => ({ drift: 'moderate', why: 'Lavender from seed is variable: flower colour, plant size and oil scent differ between seedlings.', list: [['Violet-blue', 6, { aroma: 'sweet lavender (linalool, linalyl acetate)' }], ['Pale pink', 1, { aroma: 'sweet, soft lavender', petal: [214, 160, 200] }], ['White', 1, { aroma: 'light lavender', petal: [240, 238, 244] }], ['Deep purple, compact', 2, { aroma: 'rich, sweet lavender', petal: [100, 70, 170] }]] })],
    [/calendula/, () => ({ drift: 'moderate', why: 'Calendula seed gives a range of petal colours and resin content.', list: [['Deep orange', 5, { aroma: 'resinous and slightly musky', petal: [240, 120, 20] }], ['Bright yellow', 3, { aroma: 'resinous', petal: [250, 210, 40] }], ['Apricot', 2, { aroma: 'resinous and honeyed', petal: [250, 170, 110] }]] })],
    [/echinacea/, () => ({ drift: 'moderate', why: 'Coneflower seedlings vary in petal colour.', list: [['Purple-pink', 7, { aroma: 'faint honey', petal: [200, 90, 150] }], ['Pale pink', 2, { aroma: 'faint honey', petal: [230, 160, 190] }], ['White', 1, { aroma: 'faint honey', petal: [240, 240, 236] }]] })],
    [/yarrow/, () => ({ drift: 'moderate', why: 'Wild-type seed, variable.', list: [['White', 6, { aroma: 'bitter, camphor-like' }], ['Pink', 3, { aroma: 'bitter, camphor-like', petal: [230, 150, 180] }]] })],
    [/chamomile/, () => ({ drift: 'low', why: 'Fairly uniform from seed.', list: [['Typical', 1, { aroma: 'sweet apple and honey' }]] })],
    [/passionflower/, () => ({ drift: 'moderate', why: 'Grown from seed, so vigour and flower colour vary.', list: [['Lavender-fringed', 3, { aroma: 'sweet, grassy' }], ['Deep purple', 1, { aroma: 'sweet, grassy', petal: [120, 80, 190] }]] })],
    [/flower_herb/, () => ({ drift: 'low', why: 'Mostly uniform from seed.', list: [['Typical', 1, { aroma: 'herbal' }]] })],
    [/pepper_chinense/, (S) => ({ drift: 'high', why: 'Capsicum chinense lines, especially superhots, are often not fully stable and cross easily. Siblings differ in heat, pod shape, colour and aroma.', list: [['True to type', 5, { aroma: 'fruity apricot and tropical (esters)' }], ['Extra-hot', 2, { aroma: 'fruity with a harsh, burning edge', heat: 1.35 }], ['Mild', 1, { aroma: 'fruity and floral, little burn', heat: 0.55 }], ['Off-colour pods', 2, { aroma: 'fruity', fruitCol: S.morph && S.morph.fruit ? [Math.min(255, S.morph.fruit.color[0] + 30), Math.max(0, S.morph.fruit.color[1] - 60), S.morph.fruit.color[2]] : null }], ['Smoky-floral', 1, { aroma: 'smoky, floral and fruity' }]] })],
    [/pepper_baccatum/, () => ({ drift: 'moderate', why: 'Aji peppers are open-pollinated and cross readily.', list: [['Citrus-fruity', 4, { aroma: 'citrus and fruit' }], ['Hotter', 1, { aroma: 'citrus and fruit, hotter', heat: 1.25 }]] })],
    [/pepper_pubescens/, () => ({ drift: 'low', why: 'Rocotos are fairly stable from seed.', list: [['Typical', 1, { aroma: 'apple-crisp and fruity' }]] })],
    [/pepper_/, (S) => ({ drift: 'low', why: S.traits && S.traits.shu === 0 ? 'Sweet peppers are mostly F1 hybrids or stable open-pollinated lines.' : 'Open-pollinated chilies are mostly stable, with the odd cross.', list: [['Typical', 9, { aroma: S.traits && S.traits.shu === 0 ? 'green and grassy (bell pepper pyrazine)' : 'green, grassy heat' }], ['Hotter off-type', 1, { aroma: 'grassy heat with a bite', heat: 1.3 }]] })],
    [/tomato/, (S) => ({ drift: 'low', why: 'Tomatoes self-pollinate, so heirloom seed is mostly true. The odd off-type appears from crossing.', list: [['True to type', 9, { aroma: /cherokee|krim/.test(S.id) ? 'smoky, rich and savoury' : 'sweet-tart' }], ['Potato-leaf off-type', 1, { aroma: 'sweet-tart', leafW: 1.25 }]] })],
    [/lettuce|kale|chard|arugula|mizuna|collard|cucumber|squash|bean_|pea_|okra|eggplant/, (S) => ({ drift: 'low', why: /lettuce|bean|pea/.test(S.id) ? 'Self-pollinating seed is very uniform.' : 'Commercial seed is uniform (often F1 hybrids).', list: [['True to type', 1, {}]] })],
    [/melon/, () => ({ drift: 'low', why: 'Mostly uniform seed; sweetness varies more with growing than genetics.', list: [['True to type', 1, { aroma: 'sweet, musky' }]] })],
    [/^micro_/, () => NONE('Microgreens are cut in days, long before genetic differences show.', null)],
    [/garlic|onion|ginger|turmeric|potato|sweet_potato|saffron/, () => NONE('Grown from cloves, sets, rhizomes, tubers or corms: each plant is a copy of its parent.', null)],
    [/carrot|beet|radish|turnip/, () => ({ drift: 'low', why: 'Open-pollinated root seed is mostly uniform; the odd root differs in colour or shape.', list: [['True to type', 9, {}], ['Off-colour root', 1, {}]] })],
    [/ashwagandha|valerian|ginseng/, () => ({ drift: 'low', why: 'Wild-type seed, modestly variable.', list: [['Typical', 1, {}]] })],
    [/papaya/, () => ({ drift: 'moderate', why: 'Papaya seedlings segregate for sex (female, male or hermaphrodite) and flesh colour.', list: [['Hermaphrodite, red flesh', 6, { aroma: 'musky-sweet' }], ['Female, yellow flesh', 3, { aroma: 'sweet', fruitCol: [240, 200, 70] }], ['Male (few fruit)', 1, { aroma: 'sweet flowers', yieldMul: 0.25 }]] })],
    [/cacao/, () => ({ drift: 'high', why: 'Cacao seedlings are very diverse: pod colour, bean colour and flavour vary from tree to tree.', list: [['Red pods, fruity', 3, { aroma: 'fruity and floral', fruitCol: [180, 50, 40] }], ['Yellow pods, nutty', 3, { aroma: 'nutty and mild', fruitCol: [220, 180, 50] }], ['Green pods, earthy', 2, { aroma: 'earthy and bitter', fruitCol: [100, 150, 60] }]] })],
    [/passionfruit/, () => ({ drift: 'moderate', why: 'Seed-grown vines vary in vigour and fruit size.', list: [['Typical', 3, { aroma: 'intensely tropical' }], ['Large-fruited', 1, { aroma: 'intensely tropical', yieldMul: 1.15 }]] })],
    [/coffee/, () => ({ drift: 'low', why: 'Arabica self-pollinates, so seed is fairly true.', list: [['Typical', 1, { aroma: 'jasmine-scented flowers; cherries sweet' }]] })],
    [/tea_camellia/, () => ({ drift: 'moderate', why: 'Seed-grown tea bushes vary; named cultivars are cuttings.', list: [['Fine-leaf, floral', 2, { aroma: 'fresh-cut grass; floral when withered' }], ['Broad-leaf, brisk', 2, { aroma: 'grassy and brisk', leafW: 1.15 }]] })],
    [/tobacco/, () => ({ drift: 'low', why: 'Self-pollinating seed is mostly uniform.', list: [['Typical', 1, { aroma: 'green hay; sweet when cured' }]] })],
    [/durian/, (S) => NONE('Named durians are grafted clones of one mother tree.', /musang|d197/.test(S.id) ? 'bittersweet custard with a sulfurous punch' : /red_prawn|d175/.test(S.id) ? 'sweet, sticky and mild' : /black_thorn|d200/.test(S.id) ? 'rich, bittersweet and creamy' : 'sweet, custardy and sulfurous')],
    [/^tree_|^herb_tropical|strawberry|blueberry|aloe|moringa|yerba|gotu|damiana/, (S) => NONE(/strawberry/.test(S.id) && !/alpine/.test(S.id) ? 'Strawberries are propagated from runners, so each plant is a clone.' : /alpine/.test(S.id) ? 'Alpine strawberries come true from seed.' : 'Grown from grafts, cuttings, suckers or offsets, so plants match the parent.', null)],
  ];


  /* ---------- mutations: rare genetic oddities (and a few stress-triggered ones) ---------- */
  // k, name, who can get it, chance at planting, effects, what you see, why
  const MUT = [
    { k: 'variegated', name: 'Variegated', who: S => !/^micro_/.test(S.id), p: 0.012, yieldMul: 0.85, seen: 'Leaves streaked and marbled with cream and pale yellow.', why: 'A chimera: some cell layers cannot make chlorophyll. Beautiful, but the plant photosynthesises less, so it grows slower.' },
    { k: 'freak', name: 'Freak leaf ("Frankenstein")', who: S => S.category === 'Cannabis', p: 0.03, yieldMul: 0.97, seen: 'Twisted, crinkled leaves with uneven, fused and extra leaflets.', why: 'A heritable leaf-development mutation, prized by collectors. Freak traits often pass to offspring.' },
    { k: 'webbed', name: 'Webbed leaf ("duck foot")', who: S => S.category === 'Cannabis', p: 0.015, yieldMul: 0.95, seen: 'Leaflets fused into broad, webbed fans like a duck\'s foot.', why: 'A recessive gene stops the leaflets from separating. Stable webbed lines exist and are used for camouflage outdoors.' },
    { k: 'mono', name: 'Single-blade leaves', who: S => S.category === 'Cannabis', p: 0.008, yieldMul: 0.92, seen: 'Every leaf is a single serrated blade instead of a fan of fingers.', why: 'Monophyllous mutation: the leaf never divides into leaflets.' },
    { k: 'whorled', name: 'Whorled phyllotaxy', who: S => S.category === 'Cannabis', p: 0.02, yieldMul: 1.06, seen: 'Three branches and leaves come out at every node instead of two: a dense, bushy plant.', why: 'A natural change in branching pattern. More tops, more yield.' },
    { k: 'giant', name: 'Polyploid-like giant leaves', who: S => !/^micro_|tree_/.test(S.id), p: 0.01, yieldMul: 1.02, leaf: 1.3, seen: 'Thick, oversized, dark leaves on a slower, sturdier plant.', why: 'Doubled chromosome sets make bigger cells: larger leaves and flowers, slower growth.' },
    { k: 'dwarf', name: 'Dwarf', who: S => !/^micro_|tree_/.test(S.id), p: 0.012, yieldMul: 0.8, height: 0.62, seen: 'Short internodes and a compact, stocky frame.', why: 'A mutation in gibberellin (growth hormone) signalling keeps the stems short.' },
    { k: 'twin', name: 'Twin seedling (polyembryony)', who: S => S.category === 'Cannabis' || /pepper|citrus|mango/.test(S.id), p: 0.004, yieldMul: 1.05, seen: 'Two stems came out of one seed and grow side by side.', why: 'One seed held two embryos. Rare; the twins can even differ genetically.' },
    { k: 'albino', name: 'Albino sectors', who: S => S.category === 'Cannabis' || /tomato|basil/.test(S.id), p: 0.004, yieldMul: 0.75, seen: 'Whole branches come out white or pale yellow.', why: 'Sectors with no chlorophyll at all. Those branches live off the rest of the plant.' },
    { k: 'fasciated', name: 'Fasciation (megabloom)', who: S => /tomato|pepper|strawberr|squash|zucchini|melon/.test(S.id), p: 0.025, yieldMul: 1.03, seen: 'The first flowers fused into one "megabloom", giving huge, ridged, lumpy fruit.', why: 'Fused growing tips. In tomatoes it is often set off by cold nights while the first trusses form.' },
    { k: 'conjoined', name: 'Conjoined fruit', who: S => /tomato|pepper|strawberr|cucumber|eggplant|papaya/.test(S.id), p: 0.015, yieldMul: 1, seen: 'Some fruits grow as fused doubles.', why: 'Two ovaries develop together in one flower.' },
    { k: 'striped', name: 'Striped fruit sport', who: S => /tomato|pepper|eggplant|squash/.test(S.id), p: 0.01, yieldMul: 1, seen: 'Fruit ripens with irregular stripes and blotches of a second colour.', why: 'A sectorial chimera: part of the plant carries a pigment mutation, the way striped heirlooms began.' },
    { k: 'crested', name: 'Crested stems', who: S => /basil|mint|oregano|celosia|flower_herb|cactus|aloe/.test(S.id), p: 0.015, yieldMul: 1, seen: 'Stems flattened into wavy, fan-shaped crests.', why: 'Fasciation of the stem tips.' },
  ];
  const mr = (p, i) => { let h = Math.imul((p.id * 2654435761 + 97) ^ (i * 40503 + 0x9e3779b9), 2246822519); h ^= h >>> 15; h = Math.imul(h, 3266489917); h ^= h >>> 16; h = Math.imul(h ^ ((p.seed || 0) * 1e6 | 0), 668265263); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
  function rollMut(p, S, r) {
    if (S.bloom) return []; // their surprises are in blooms.js
    const out = [], k = S.category !== 'Cannabis' ? 1.4 : p.od ? 2.2 : S.wild ? 1.2 : 0.6; // about one bought cannabis seed in fifteen, twice that in a wild lot
    let sh = 0; for (const ch of S.id) sh = (sh * 31 + ch.charCodeAt(0)) % 100003;
    MUT.forEach((m, i) => { if (m.who(S) && mr(p, i + sh * 13) < m.p * k) out.push(m.k); });
    if (out.includes('mono')) { const j = out.indexOf('webbed'); if (j >= 0) out.splice(j, 1); }
    return out;
  }
  const mutOf = k => MUT.find(m => m.k === k);
  // a few oddities are set off by conditions while the plant grows
  function daily(G, p, S) {
    const ph = ensure(p, S); ph.mut = ph.mut || [];
    if (/tomato/.test(S.id) && !ph.mut.includes('fasciated') && (p.stage === 'seedling' || p.stage === 'veg') && p.ageH < 24 * 40 && G.room && G.room.t < 14 && hash(p.id, Math.floor(p.ageH / 24)) < 0.08) { ph.mut.push('fasciated'); ph.mutNew = 'fasciated'; return `${S.name}: cold nights during early growth fused some flower buds. Expect a few huge, lumpy "megabloom" fruits.`; }
    if (S.category === 'Cannabis' && !ph.mut.includes('freak') && p.stress && (p.stress.heat || p.stress.light) && hash(p.id * 3, Math.floor(p.ageH / 24)) < 0.004) { ph.mut.push('freak'); ph.mutNew = 'freak'; return `${S.name}: stressed new growth is coming out twisted and crinkled (freak leaves).`; }
    return null;
  }

  function profile(S) {
    if (S.category === 'Cannabis' && S.wild) return { drift: 'high', why: 'A wild lot: open-pollinated seed with no fixed line, so every seed is its own plant. Sisters differ in smell, frame, colour, buds and flowering, and some carry hidden traits (colours, mutations, rares) that only show when two carriers meet.', canna: true, wild: true };
    if (S.category === 'Cannabis') return { drift: /^hemp/.test(S.id) ? 'moderate' : 'high', why: /^hemp/.test(S.id) ? 'Hemp seed is open-pollinated, so plants differ in aroma and structure.' : 'Cannabis seed is a mix of its parents\' genes. Sisters from one packet can differ in aroma (terpenes and sulfur compounds), leaf shape, height, colour and bud density. Growers "pheno hunt" to find a keeper, then clone it.', canna: true };
    if (S.bloom) return { drift: 'high', why: S.bloom === 'rose' ? 'Garden roses are crosses of crosses. A bush from the nursery is a copy, but every seed is a new rose.' : 'Orchid hybrids carry many species in their family tree. A division is a copy, but every seedling from a flask is new.', list: [['Its own flower', 1, {}]] };
    for (const [re, fn] of RULES) if (re.test(S.id)) return fn(S);
    return { drift: 'low', why: 'Mostly uniform from seed.', list: [['True to type', 1, {}]] };
  }
  /* ---------- form: how this individual grows (structure, buds, fruit, leaves) ----------
   * Rolled from the plant's own random seed. Even clones and uniform seed lines differ a little
   * (development is noisy); open-pollinated and hybrid seed differ a lot. What you do to the plant
   * (light, heat, cold nights, watering, feeding, training) then shapes it further: see p.hx in sim.js. */
  const BUDS = {
    spear: { name: 'long tapering spears', len: 1.15, wid: 0.85, gap: 0.62 },
    chunky: { name: 'fat, chunky colas', len: 0.95, wid: 1.3, gap: 0.55 },
    golf: { name: 'round golf-ball nugs', len: 0.95, wid: 1.0, gap: 1.2 },
    tower: { name: 'stacked "Christmas tree" colas', len: 1.1, wid: 1.12, gap: 0.82 },
    popcorn: { name: 'loose popcorn nugs', len: 0.85, wid: 0.72, gap: 1.45 },
    fox: { name: 'foxtailing sativa spires', len: 1.2, wid: 0.75, gap: 0.7 },
  };
  const PISTIL = { orange: [214, 104, 34], rust: [168, 64, 30], pink: [226, 118, 150], cream: [236, 214, 170], amber: [200, 130, 52], red: [196, 38, 34], magenta: [196, 44, 130], purple: [128, 56, 168], white: [246, 242, 232] };
  const BUDCOL = { green: 'deep green', lime: 'bright lime green, turning gold late', frosty: 'pale, frost-white', purple: 'purple: calyxes and sugar leaves turn violet as it ripens (deeper with cool nights)', black: 'near-black: deep purple calyxes that go almost black in the last weeks', red: 'ruby red: calyxes blush red-pink as it ripens', ghost: 'ghostly pale cream-green, almost white' };
  // Purple, black or red leaf genes are only a chance of colour: about a fifth of the plants that carry them stay green, a third show light signs,
  // and only some colour right up. Cold nights in bloom bring more of it out. 0 none .. 1 full
  function leafShow(p) {
    const ph = p.ph || {}, sd = Math.floor((ph.seed != null ? ph.seed : (p.id || 1) * 0.0137 % 1) * 4294967295) | 0, u = hash(sd, 811), hx = p.hx, cold = hx && hx.n > 24 ? Math.max(0, Math.min(1.2, hx.cold / (hx.n / 24) * 0.35)) : 0;
    if (ph.rare && !ph.lk) return Math.min(1, 0.8 + cold * 0.2); // the named rare phenos are known for it
    const e0 = u < 0.2 ? 0 : u < 0.55 ? 0.2 + (u - 0.2) / 0.35 * 0.2 : u < 0.82 ? 0.42 + (u - 0.55) / 0.27 * 0.3 : 0.75 + (u - 0.82) / 0.18 * 0.25, e = ph.lk ? e0 * 0.5 + ph.lk.show * 0.5 : e0; // a bred plant's parents count for half, its own luck for the rest
    return Math.min(1, e + cold * (u < 0.2 ? 0.2 : 0.35));
  }
  // Where a plant puts its colour, rolled once per seed: some wear it in the flower while the leaves stay mostly green, some the other way round, some all over.
  // leaf, bud: how much shows in each (0..1); fall: how far the old leaves turn through red and orange to gold before harvest (cool nights bring it on);
  // way: the shades the leaves wear (LEAFPAINT.WAYS); hue: the shade in the flower; bs: how it sits there (0 all over, 1 the calyx tips, 2 some clusters and not others, 3 the calyx feet); hue2: a second shade for the tips
  // The leaf colours a plant's genes give it. A bred plant has them written down (ph.lk, GENES.express); one grown from a bought seed draws from its strain's list
  function leafGenes(p) {
    const ph = p.ph || {}, f = ph.form || {}, sd = seedOf(p), g = k => hash(sd, k), S = p.sp && window.SIM ? SIM.species(p.sp) : null, own = !!FAM[f.leafTone], P = strainPal(S), dr = (L, k, none) => { const u = g(k) * (L.length ? 1 : 0); return L.length && u > none ? L[Math.floor(Math.min(0.999, (u - none) / (1 - none)) * L.length)] : null; };
    const lk = ph.lk || { rib: dr(P.rib, 830, 0.35), net: dr(P.net, 831, 0.5), edge: dr(P.edge, 832, 0.5), path: dr(P.path, 833, 0.3), way: null, fall: (v => v < 0.4 ? v * 0.4 : v < 0.75 ? 0.25 + (v - 0.4) : 0.65 + (v - 0.75) * 1.4)(g(823)) };
    const W = own ? P.ways[f.leafTone] : null;
    return { rib: lk.rib, net: lk.net, edge: lk.edge, path: lk.path, fall: lk.fall, way: !own ? null : lk.way && famOf(lk.way) === f.leafTone ? lk.way : W[Math.floor(g(825) * W.length)], pal: P };
  }
  const seedOf = p => Math.floor((p.ph && p.ph.seed != null ? p.ph.seed : (p.id || 1) * 0.0137 % 1) * 4294967295) | 0;
  function colourPlan(p) {
    const ph = p.ph || {}, sd = seedOf(p), g = k => hash(sd, k), hx = p.hx, cold = hx && hx.n > 24 ? Math.max(0, Math.min(1.2, hx.cold / (hx.n / 24) * 0.35)) : 0, L = leafGenes(p);
    const own = !!L.way, dyed = !!FAM[ph.colour], u = g(821), lead = ph.rare || !(own && dyed) ? 'both' : u < 0.4 ? 'flower' : u < 0.65 ? 'leaf' : 'both';
    const leaf = leafShow(p) * (lead === 'flower' ? 0.35 : 1), bud = ph.rare ? 1 : Math.min(1, (lead === 'leaf' ? 0.3 : 0.62 + g(822) * 0.38) + cold * 0.15);
    return { leaf, bud, fall: Math.min(1, L.fall + cold * 0.35), lead, own, way: L.way || (dyed || L.path ? 'blush' : 'gold'), parts: { rib: L.rib, net: L.net, edge: L.edge, path: L.path }, sd, hue: g(826), hue2: g(828), bs: Math.floor(g(827) * 4) };
  }
  const WAYT = { violet: 'purple', dusk: 'dusky violet', tiger: 'plum', slate: 'slate blue, purple underneath', magenta: 'magenta', ink: 'purple-black', ember: 'smoky black', lacquer: 'near-black', wine: 'burgundy', rose: 'dusty rose', copper: 'copper red' };
  // what is drawn on the leaves of this very plant: midrib, veins, edge
  const partsTxt = c => { const W = window.LEAFPAINT && LEAFPAINT.combo ? LEAFPAINT.combo(c.way, c.sd, c.parts) : null; if (!W) return ''; const o = []; if (W.rib) o.push(`${W.rib} midribs`); if (W.net && W.net !== W.rib) o.push(`${W.net} veins`); if (W.edge) o.push(`${W.edge} edges`); return o.length ? ', with ' + o.join(' and ') : ''; };
  const showTxt = p => { const c = colourPlan(p), w = WAYT[c.way] || 'purple'; return c.leaf < 0.1 ? 'fan leaves staying green this time (the colour is in its genes)' : c.leaf < 0.42 ? `light signs of ${w} in the fan leaves late in flower` : `fan leaves turn ${w} late in flower${partsTxt(c)}`; };
  const budTxt = p => { const ph = p.ph, c = colourPlan(p), n = { purple: 'purple', black: 'purple-black', red: 'ruby red' }[ph.colour]; return n && c.bud < 0.45 ? `mostly green, only touched with ${n}` : BUDCOL[ph.colour] || BUDCOL.green; };
  const LEAFT = { std: null, dark: 'dark blue-green leaves', emerald: 'rich emerald leaves', lime: 'pale lime leaves', yellow: 'golden yellow-green leaves', blue: 'blue-tinged leaves', grey: 'silvery grey-green leaves', purple: 'fan leaves turn purple late in flower', black: 'very dark leaves that turn purple-black late', red: 'leaves blush red and burgundy late in flower', redstem: 'red-purple stems and leaf stalks' };
  const SHAPES3 = { tree: 'Christmas-tree', candle: 'candelabra (strong side branches racing the top)', bush: 'bushy and even', lanky: 'lanky with long gaps between nodes', spread: 'wide and open' };
  function rollForm(p, S, drift) {
    const sd = Math.floor(p.ph.seed * 4294967295) | 0, g = k => hash(sd, k * 7 + 3);
    const amt = { none: 0.4, low: 0.6, moderate: 0.85, high: 1 }[drift] || 0.7;
    const bell = (k, a, b) => { const m = (a + b) / 2, v = ((g(k) + g(k + 50) + g(k + 90)) / 3 - 0.5) * 2; return m + v * (b - a) / 2 * amt * 1.5; };
    const canna = S.category === 'Cannabis', M = S.morph || {}, lean = p.ph.lean || 'b';
    const shape = pick([{ k: 'tree', w: lean === 'i' ? 2.5 : 3 }, { k: 'candle', w: lean === 's' ? 3 : 1.5 }, { k: 'bush', w: lean === 'i' ? 5 : 1.5 }, { k: 'lanky', w: lean === 's' ? 4 : lean === 'i' ? 0.3 : 1.2 }, { k: 'spread', w: lean === 'i' ? 2.5 : 2 }], g(1)).k;
    const f = {
      // sativas: long gaps between nodes, tall and airy; indicas: short, tight nodes and a fat, bushy frame; hybrids in between
      shape, inter: bell(2, 0.62, 1.5) * (shape === 'lanky' ? 1.15 : shape === 'bush' ? 0.9 : 1) * (canna ? (lean === 's' ? 1.3 : lean === 'i' ? 0.74 : 1) : 1),
      brLen: bell(3, 0.62, 1.45) * (canna ? (lean === 's' ? 0.92 : lean === 'i' ? 1.15 : 1) : 1), brAng: bell(4, 0.62, 1.42) * (canna && lean === 'i' ? 1.1 : 1), skip: g(5) < 0.45 ? g(6) * 0.3 * amt : 0,
      tilt: Math.abs(bell(7, -0.1, 0.1)), tiltAz: g(8) * 6.283, asym: Math.abs(bell(9, -0.35, 0.35)), asymAz: g(10) * 6.283,
      spread: bell(11, 0.75, 1.3) * (canna ? (lean === 'i' ? 1.15 : lean === 's' ? 0.9 : 1) : 1), pet: bell(12, 0.75, 1.3), droop: bell(13, -0.18, 0.18), size: bell(14, 0.84, 1.18),
      leafMax: canna ? pick([{ k: 5, w: lean === 'i' ? 1.5 : 0.2 }, { k: 7, w: lean === 'i' ? 5 : 2 }, { k: 9, w: lean === 's' ? 2 : 5 }, { k: 11, w: lean === 's' ? 5 : 1 }, { k: 13, w: lean === 's' ? 2 : 0.3 }], g(15)).k : 0,
      serr: bell(16, 0.6, 1.4), twist: bell(17, -0.25, 0.25),
      leafSz: g(18) < 0.05 ? 0.6 : g(18) > 0.95 ? 1.55 : bell(19, 0.75, 1.35), // leaf size: tiny to huge
    };
    if (canna && /^cannabis/.test(S.id) && !/hops/.test(S.id)) {
      const dens = p.ph.density || 'medium';
      const type = pick([
        { k: 'spear', w: 3 + (lean === 's' ? 2 : 0) }, { k: 'chunky', w: lean === 'i' ? 4 : 1.5 }, { k: 'golf', w: lean === 'i' ? 2.5 : 1.2 },
        { k: 'tower', w: 3 }, { k: 'popcorn', w: dens === 'airy' ? 2 : 0.6 }, { k: 'fox', w: lean === 's' ? 3 : dens === 'airy' ? 2 : 0.4 }], g(20)).k;
      const dk = p.ph.colour === 'purple' || p.ph.colour === 'black';
      const pc = pick([{ k: 'orange', w: 4 }, { k: 'rust', w: 2 }, { k: 'amber', w: 1.8 }, { k: 'pink', w: 1 + (p.ph.colour === 'red' ? 1.5 : 0) }, { k: 'cream', w: p.ph.colour === 'lime' ? 3 : 0.6 }, { k: 'red', w: 0.9 + (p.ph.colour === 'red' ? 2 : 0) }, { k: 'magenta', w: 0.5 + (dk ? 0.8 : 0) }, { k: 'purple', w: 0.35 + (dk ? 1.2 : 0) }, { k: 'white', w: 0.4 + (p.ph.colour === 'frosty' ? 1 : 0) }], g(21)).k;
      f.bud = {
        type, typeTxt: BUDS[type].name, len: BUDS[type].len * bell(22, 0.85, 1.18), wid: BUDS[type].wid * bell(23, 0.85, 1.18), gap: BUDS[type].gap * bell(24, 0.85, 1.18),
        calyx: bell(25, 0.75, 1.35) * (dens === 'dense' ? 1.05 : 1), tight: bell(26, 0.7, 1.25) * (dens === 'dense' ? 1.15 : dens === 'airy' ? 0.8 : 1),
        l2c: bell(27, 0.45, 1.6), pist: bell(28, 0.6, 1.5), pistCol: pc, pistRGB: PISTIL[pc], frost: bell(29, 0.55, 1.6) * (p.ph.colour === 'frosty' ? 1.35 : 1) * (S.frostK && !p.ov ? S.frostK : 1),
        fox: type === 'fox' ? 0.45 + g(30) * 0.35 : dens === 'airy' ? g(31) * 0.3 : g(32) * 0.12, swell: bell(33, 0.85, 1.2),
      };
    }
    if (canna && !/hops/.test(S.id)) {
      const c = p.ph.colour, pn = strainPal(S).n, lk = [1e-6, 0.7, 1.3][pn];
      f.leafTone = pick([{ k: 'std', w: 5 }, { k: 'dark', w: lean === 'i' ? 3 : 1.2 }, { k: 'emerald', w: 1.2 }, { k: 'lime', w: 1 + (c === 'lime' ? 2 : 0) }, { k: 'yellow', w: 0.5 }, { k: 'blue', w: 0.8 }, { k: 'grey', w: 0.4 }, { k: 'purple', w: 0.8 * lk + (c === 'purple' ? 6 : 0) }, { k: 'black', w: 0.4 * lk + (c === 'black' ? 6 : 0) }, { k: 'red', w: 0.5 * lk + (c === 'red' ? 5 : 0) }, { k: 'redstem', w: 1 + (c === 'red' ? 1.5 : 0) }], g(60)).k;
      f.toneK = bell(64, 0.6, 1.4); // how strongly the tone shows on this plant
      // leaflet width by type: sativa thin and long, indica broad and short, hybrids in between (a rare needle-leaf on top)
      f.lw = g(61) < 0.05 ? 0.36 : g(61) > 0.96 ? 1.9 : lean === 's' ? bell(62, 0.42, 0.82) : lean === 'i' ? bell(62, 1.1, 1.7) : bell(62, 0.7, 1.25);
    }
    if (S.lifecycle === 'fruiting' && M.fruit) f.fruit = { spread: bell(40, 0.12, 0.42), irreg: clamp(bell(41, 0, 1), 0, 1), truss: bell(42, 0.75, 1.3), curl: bell(43, 0, 1), lean: bell(44, -0.4, 0.4), ripen: bell(45, 0.6, 1.4) };
    if (M.leaf === 'rosette') f.leafy = { frill: clamp(bell(50, 0.2, 1) + (/lollo|frill|oak|curl|frisee|endive|salad_bowl/i.test(S.id) ? 0.6 : 0), 0, 1.4), tight: bell(51, 0.6, 1.3), red: bell(52, 0.7, 1.3) };
    return f;
  }
  /* ---------- rare phenos: the jackpot plants. Rolled at planting, revealed only when the plant is old enough to show
     them (rv: 0 seedling, 1 veg, 2 early flower, 3 mid flower / fruit set, 4 late flower / colouring fruit, 5 ripe). val multiplies sale price. */
  const RARE = [
    { k: 'diamond', name: 'Diamond Frost', canna: 1, w: 3, val: 1.3, rv: 4, txt: 'Buds glitter white: an extreme trichome coat, sugar leaves frosted solid.', fx: { frost: 1.95, resin: 3 } },
    { k: 'obsidian', name: 'Obsidian', canna: 1, w: 2, val: 1.35, rv: 4, txt: 'Calyxes go almost black under the frost, with dark fan leaves.', fx: { colour: 'black', leafTone: 'black', pist: 'amber' } },
    { k: 'ruby', name: 'Ruby', canna: 1, w: 2, val: 1.25, rv: 4, txt: 'Calyxes blush ruby red with blood-red pistils.', fx: { colour: 'red', pist: 'red' } },
    { k: 'rainbow', name: 'Rainbow', canna: 1, w: 1.2, val: 1.4, rv: 4, txt: 'Violet calyxes, hot pink pistils and lime leaves on one plant.', fx: { colour: 'purple', pist: 'pink', leafTone: 'lime' } },
    { k: 'ghost', name: 'Ghost', canna: 1, w: 1.5, val: 1.3, rv: 4, txt: 'Pale, almost white buds with snow-white pistils.', fx: { colour: 'ghost', pist: 'white', frost: 1.5 } },
    { k: 'gasbomb', name: 'Gas Bomb', canna: 1, w: 2, val: 1.2, rv: 2, txt: 'A nose so loud it fills the building: pure fuel and funk.', fx: { terp: 2, aroma: 'gas' } },
    { k: 'monster', name: 'Monster Cola', canna: 1, w: 2, val: 1.1, yieldMul: 1.2, rv: 3, txt: 'Colas stack into fat, heavy towers far bigger than its sisters.', fx: { bud: 'chunky', wid: 1.22 } },
    { k: 'potent', name: 'Lab Record', canna: 1, w: 1.5, val: 1.3, rv: 5, txt: 'Tests far above the strain average: a breeder\'s dream.', fx: { pot: 1.2, resin: 2 } },
    { k: 'champion', name: 'Champion', w: 3, val: 1.05, yieldMul: 1.22, rv: 1, txt: 'Outgrows every sibling: thick stems, big leaves, heavy cropper.' },
    { k: 'gourmet', name: 'Gourmet', w: 2.5, val: 1.3, rv: 4, txt: 'Exceptional flavour and aroma: chefs pay a premium.', rvOf: S => S.lifecycle === 'fruiting' ? 4 : 1 },
    { k: 'show', name: 'Show Winner', w: 1.5, val: 1.25, rv: 4, who: S => S.lifecycle === 'fruiting', txt: 'Flawless, even, vividly coloured produce: show-bench quality.' },
  ];
  const rareOf = k => RARE.find(x => x.k === k);
  function rollRare(p, S, pr) {
    if (S.bloom || pr.drift === 'none' && !pr.canna) return null;
    const r = k => hash(Math.floor(p.seed * 4294967295) | 0, 700 + k * 29);
    const chance = pr.canna ? (p.od ? (pr.wild ? 0.2 : 0.16) : pr.wild ? 0.1 : 0.05) : ({ low: 0.04, moderate: 0.07, high: 0.1 }[pr.drift] || 0.04);
    if (r(1) >= chance) return null;
    return pick(RARE.filter(x => (!!x.canna === !!pr.canna || (pr.canna && x.k === 'champion')) && (!x.who || x.who(S))), r(2)).k;
  }
  // apply a rare's looks onto the rolled phenotype (also used to upgrade old saves)
  function applyRare(p, S) {
    const ph = p.ph, R0 = ph.rare && rareOf(ph.rare); if (!R0) return;
    const fx = R0.fx || {}, b = ph.form && ph.form.bud;
    if (fx.colour) ph.colour = fx.colour;
    if (fx.aroma && ph.aroma && ph.aroma[0] !== fx.aroma) ph.aroma = [fx.aroma, ph.aroma[0] === fx.aroma ? ph.aroma[1] : ph.aroma[0]];
    if (ph.form && fx.leafTone) ph.form.leafTone = fx.leafTone;
    if (b) { if (fx.pist) { b.pistCol = fx.pist; b.pistRGB = PISTIL[fx.pist]; } if (fx.frost) b.frost = Math.max(b.frost, fx.frost); if (fx.bud) { b.type = fx.bud; b.typeTxt = BUDS[fx.bud].name; } if (fx.wid) b.wid *= fx.wid; }
    if (R0.yieldMul) ph.yieldMul = (ph.yieldMul || 1) * R0.yieldMul;
  }
  // p.ov: a hunt sown before v1.78 keeps its strain's set smell
  // p.od: roll with the odds from before v1.77 (a hunt that was already on the bench keeps the seedlings it had)
  function assign(p, S) {
    if (p.seed == null) p.seed = Math.random();
    const r = k => hash(Math.floor(p.seed * 4294967295) | 0, k * 17 + 11);
    const pr = profile(S);
    if (pr.canna) { p.ph = Object.assign({ drift: pr.drift, seed: p.seed }, cannaPheno(S, r, p.od, p.ov)); p.ph.aroma = p.ph.aroma.map(a => a.k); p.ph.mut = rollMut(p, S, r); p.ph.form = rollForm(p, S, pr.drift); p.ph.rare = rollRare(p, S, pr); p.ph.x = 2; applyRare(p, S); return p.ph; }
    const [name, , fx] = pick(pr.list.map(x => Object.assign([x[0], x[1], x[2]], { w: x[1] })), r(1));
    p.ph = { drift: pr.drift, name, leafW: fx.leafW || 1, tint: fx.tint || null, petal: fx.petal || null, fruitCol: fx.fruitCol || null, yieldMul: (fx.yieldMul || 1) * (pr.drift === 'none' ? 1 : 0.95 + r(2) * 0.1), heat: fx.heat || 1, smell: fx.aroma || null, mut: rollMut(p, S, r), seed: p.seed };
    p.ph.form = rollForm(p, S, pr.drift); p.ph.rare = rollRare(p, S, pr); p.ph.x = 2; applyRare(p, S);
    if (window.CAPS && CAPS.is(S)) CAPS.attach(p, S); // chillies: real colour, heat and pod-shape genes (capsicum.js)
    if (window.CROSS && CROSS.of(S)) CROSS.attach(p, S); // crops on the crossing engine (cross.js)
    if (window.BLOOM && BLOOM.is(S)) BLOOM.attach(p, S); // roses, orchids: petal colour, markings and form (blooms.js)
    return p.ph;
  }
  const ensure = (p, S) => {
    if (!p.ph) return assign(p, S);
    if (!p.ph.form) { if (p.ph.seed == null) p.ph.seed = p.seed = Math.random(); p.ph.form = rollForm(p, S, p.ph.drift); }
    if (!p.ph.x) { // saves from before v0.47: add leaf tones, new pistils and rare phenos
      const pr = profile(S), f = rollForm(p, S, p.ph.drift);
      if (f.leafTone) { p.ph.form.leafTone = f.leafTone; p.ph.form.lw = f.lw; }
      if (f.bud && p.ph.form.bud) { p.ph.form.bud.pistCol = f.bud.pistCol; p.ph.form.bud.pistRGB = f.bud.pistRGB; }
      p.ph.rare = rollRare(p, S, pr); p.ph.x = 2; applyRare(p, S); delete p.ph.hid;
    }
    if (!p.ph.cap && window.CAPS && CAPS.is(S)) CAPS.attach(p, S); // saves from before the chilli genes
    if (!p.ph.gx && window.CROSS && CROSS.of(S)) CROSS.attach(p, S);
    if (!p.ph.bloom && window.BLOOM && BLOOM.is(S)) BLOOM.attach(p, S);
    return p.ph;
  };
  /* ---------- how far along the plant is, for revealing traits: -1 seed, 0 seedling, 1 veg, 2 early flower, 3 mid flower / fruit set, 4 late flower / colouring, 5 ripe ---------- */
  function reveal(p, S) {
    if (p.germ != null && p.germ < 1) return -1;
    if (window.__devReveal) return 5; // developer mode: show every trait now
    if ((p.harvests || 0) > 0) return 5;
    const st = p.stage;
    if (st === 'seedling') return 0;
    if (st === 'stretch') return 2;
    if (st === 'flower' && S.yield && S.yield.part === 'flower' && S.photo && S.photo.flowerDays) { const t = p.stageH / (S.photo.flowerDays * 24); return t < 0.35 ? 2 : t < 0.65 ? 3 : t < 0.9 ? 4 : 5; }
    if (st === 'flower' || st === 'bolt') return 2;
    if (st === 'fruit') { const r = p.ripe || 0; return r < 0.4 ? 3 : r < 0.9 ? 4 : 5; }
    return 1;
  }
  const tagOf = p => { const n = Math.floor((p.seed || 0.5) * 46655); return n.toString(36).toUpperCase().padStart(3, '0'); };
  function nameOf(p, S) {
    const ph = ensure(p, S), rv = reveal(p, S), R0 = ph.rare && rareOf(ph.rare);
    const rOk = R0 && rv >= (R0.rvOf ? R0.rvOf(S) : R0.rv);
    let base;
    if (ph.aroma && S.category === 'Cannabis') { const sc = rv >= 4 && window.SCENT ? SCENT.of(p, S) : null; base = sc && sc.blend ? sc.blend[0].toUpperCase() + sc.blend.slice(1) + ' pheno' : rv >= 2 ? (TERP.find(x => x.k === ph.aroma[0]) || {}).name + ' pheno' : `Pheno #${tagOf(p)}`; }
    else if (ph.cap && window.CAPS && CAPS.is(S)) base = CAPS.nameOf(p, S, rv) || `Pheno #${tagOf(p)}`;
    else if (ph.gx && window.CROSS && CROSS.of(S)) base = CROSS.nameOf(p, S, rv) || `Pheno #${tagOf(p)}`;
    else if (ph.bloom && window.BLOOM) base = BLOOM.nameOf(p, S, rv) || `Pheno #${tagOf(p)}`;
    else base = rv >= ((ph.fruitCol || ph.petal || (ph.heat && ph.heat !== 1)) ? 3 : 1) ? ph.name : `Pheno #${tagOf(p)}`;
    return rOk ? `${R0.name} · ${base}` : base;
  }

  /* ---------- what you notice ---------- */
  function aromaText(p, S, G) {
    const ph = ensure(p, S), t = S.yield.part === 'flower' && p.stage === 'flower' ? p.stageH / (S.photo.flowerDays * 24) : 0;
    if (ph.aroma && S.category === 'Cannabis') {
      const [a, b] = ph.aroma.map(k => TERP.find(x => x.k === k));
      if (p.stage === 'seedling') return 'Barely any smell yet; a faint green, grassy note when you brush the leaves.';
      if (p.stage === 'veg') return 'Rub a stem: green and herbal, with something sharper underneath. The real aroma shows once it flowers.';
      const sc = window.SCENT ? SCENT.live(SCENT.of(p, S), t) : null;
      if (p.stage === 'stretch') return `The first resin is forming. A gentle squeeze of a top gives a hint of ${sc ? sc.nose[0] : a.note}.`;
      const loud = t < 0.4 ? 'faint' : t < 0.7 ? 'clear' : t < 1 ? 'loud' : 'very loud, filling the tent';
      const Lo = sc && SCENT.loud ? SCENT.loud(p, S, t) : null; // v1.23: strength from the plant's own genes, said in pictures
      if (sc && Lo) return `${Lo.word}. ${SCENT.paint(sc, Lo, 'live')}${sc.brk.length ? ` Squeeze a bud: ${sc.brk[0]}.` : ''}${sc.blend ? ` Reads like ${sc.blend}.` : ''}${G && !G.outdoor && t > 0.7 && Lo.lv >= 3 ? ' The carbon filter is doing real work now.' : G && G.outdoor && Lo.lv >= 3 ? ' Outdoors, the neighbours will notice.' : ''}`;
      if (sc) return `${loud[0].toUpperCase() + loud.slice(1)}: ${SCENT.line(sc)}.${sc.brk.length ? ` Squeezed: ${sc.brk[0]}.` : ''}${sc.blend ? ` Reads like ${sc.blend}.` : ''}${G && G.C && !G.C.co2 && t > 0.7 ? ' A carbon filter is doing real work now.' : ''}`;
      return `${loud[0].toUpperCase() + loud.slice(1)}: ${a.note}, with ${b.note} underneath. Chemistry: mostly ${a.chem}.${G && G.C && !G.C.co2 && t > 0.7 ? ' A carbon filter is doing real work now.' : ''}`;
    }
    if (/^cannabis_photo_hops/.test(S.id)) return p.stage === 'flower' ? (/cascade/.test(S.id) ? 'Cones smell of grapefruit and flowers (myrcene, linalool, geraniol); sticky yellow lupulin inside.' : 'Cones smell herbal, spicy and earthy (humulene, farnesene).') : 'Leaves smell faintly green and bitter.';
    if (ph.bloom && window.BLOOM) return BLOOM.smell(p, S);
    const sm = ph.smell;
    if (S.category === 'Tomatoes') return `Brush the stems: the sharp, green "tomato vine" smell (2-isobutylthiazole) is strong.${p.stage === 'fruit' ? ` Ripe fruit: ${sm || 'sweet-tart'}.` : ''}`;
    if (S.category === 'Peppers') return `Leaves smell faintly green.${p.stage === 'fruit' ? ` Cut a ripe pod: ${window.SCENT && SCENT.of(p, S).kind === 'chilli' ? SCENT.joinW(SCENT.of(p, S).nose) : sm || 'grassy'}${ph.heat > 1.2 ? '; even the fumes catch your throat' : ph.heat < 0.7 ? '; surprisingly mild' : ''}.` : ''}`;
    const so = window.SCENT && SCENT.of(p, S);
    if (so && so.kind === 'other' && (p.stage !== 'seedling' || p.stageH > 120) && SCENT.loud) { const Lo = SCENT.loud(p, S); return `${Lo.word}. ${SCENT.paint(so, Lo, 'live')}${so.brk.length ? ` ${so.lab.brk}: ${SCENT.joinW(so.brk)}.` : ''}`; }
    if (so && so.kind === 'other' && (p.stage !== 'seedling' || p.stageH > 120)) return `${so.lab.brk}: ${SCENT.joinW(so.nose)}${so.brk.length ? `; up close, ${SCENT.joinW(so.brk)}` : ''}.`;
    if (sm) return `Crush a leaf or flower: ${sm}.`;
    if (S.category === 'Leafy greens') return p.stage === 'bolt' || p.stage === 'flower' ? 'Sap is milky and bitter now that it is bolting.' : 'Clean and green; leaves snap crisply.';
    if (S.category === 'Microgreens') return /radish|mustard|arugula/.test(S.id) ? 'Peppery mustard-oil bite (glucosinolates).' : 'Fresh, sweet and green.';
    if (S.category === 'Roots & tubers') return /garlic|onion/.test(S.id) ? 'Sulfurous allium sting when a leaf is crushed.' : /ginger|turmeric/.test(S.id) ? 'Leaves smell faintly of ginger; the rhizome is where the aroma is.' : 'Earthy, green tops.';
    return 'A faint green, earthy smell.';
  }
  const HC = () => !!(window.MODES && MODES.hard()); // Hardcore: what your hands feel, no advice
  function moisture(p) {
    const wf = p.rz.water / p.rz.cap;
    if (p.mk === 'hydro') return wf < 0.3 ? 'The reservoir is low; roots near the top are exposed.' : `Roots are ${p.rootRot > 1 ? 'brown and slimy' : 'white and fuzzy'} in the water.`;
    const m = p.mk === 'coco' ? 'coco' : 'soil';
    return wf < 0.15 ? `Bone dry: the ${m} has pulled away from the pot edge and the pot feels feather-light.` : wf < 0.3 ? `Dry two knuckles down; the pot is light.${HC() ? '' : ' Water soon.'}` : wf < 0.6 ? `Moist below the surface, like a wrung-out sponge. Pot has some weight.` : wf < 0.85 ? `Wet and cool to the touch; the pot is heavy.` : `Soggy: water beads up when squeezed${p.wetH > 40 ? ', and it smells sour' : ''}.`;
  }
  function leafFeel(p, S) {
    const s = p.stress || {}, sym = window.RENDER && RENDER.computeSym ? RENDER.computeSym(p, S) : {};
    if (p.health <= 0) return 'Dry, brown and crumbles between your fingers.';
    if (s.drought || sym.wilt > 0.3) return 'Limp and soft; leaves hang from the stems.';
    if (sym.over > 0.3) return 'Heavy, plump and drooping, but not dry.';
    if (sym.heat > 0.3) return 'Top leaves are cupped upward and feel papery and warm.';
    if (sym.salt > 0.3) return 'Leaf tips are crispy and the leaves feel stiff and dark.';
    if (sym.n > 0.3) return 'Lower leaves are thin and soft, yellowing.';
    if (sym.pm > 0.2) return 'A chalky film rubs off on your fingers.';
    return S.morph && S.morph.leaf === 'ovate' ? `Glossy, firm and cool${HC() ? '' : ': well-watered and healthy'}.` : `Firm, upright and springy${HC() ? '' : ': healthy turgor'}.`;
  }
  function density(p, S) {
    const ph = ensure(p, S);
    if (S.yield.part === 'flower' && p.stage === 'flower') {
      const t = p.stageH / (S.photo.flowerDays * 24), d = ph.density || 'medium';
      if (t < 0.3) return 'Small clusters of white hairs; nothing to squeeze yet.';
      const firm = d === 'dense' ? 'rock-hard and tight' : d === 'airy' ? 'loose, with foxtails stacking on the tips' : 'firm with a little give';
      const sticky = t > 0.6 ? ' Sticky resin coats your fingers.' : '';
      const purple = t > 0.6 ? ({ purple: ' Sugar leaves and calyxes are turning purple.', black: ' Calyxes are going a deep purple-black.', red: ' Calyxes are blushing red.', ghost: ' The buds are pale, almost white.' }[ph.colour] || '') : '';
      return `Buds feel ${firm}.${sticky}${purple}${p.mold > 1 ? ` Some inner buds feel damp${HC() ? '' : ': check for grey mould'}.` : ''}`;
    }
    if (ph.bloom && window.BLOOM && p.stage === 'fruit') return BLOOM.feel(p, S);
    if (p.stage === 'fruit') { const r = p.ripe || 0; return r < 0.5 ? 'Fruit is hard and unripe.' : r < 0.9 ? 'Fruit is starting to colour and soften.' : r <= 1.1 ? 'Fruit is ripe: full colour, gives slightly when pressed.' : 'Overripe: soft, some splitting.'; }
    if (S.yield.part === 'leaf' || S.lifecycle === 'head') return p.tipburn > 0.2 ? 'Inner leaves have brown, papery edges' + (HC() ? '.' : ' (tipburn).') : 'Leaves are crisp and full.';
    return 'Stems are firm.';
  }
  function stem(p) {
    const t = p.train || {};
    if (t.supercrop) return 'A hard knuckle has formed where you bent the stem; it is thicker and stronger than before.';
    if (p.stage === 'flower' && p.yieldMass > 60 && !t.staked) return `Branches bow under the weight${HC() ? '' : '; staking would help'}.`;
    return p.biomass > 30 ? 'Thick, woody main stem.' : 'Green, flexible stem.';
  }
  function senses(p, S, G) {
    const ms = (ensure(p, S).mut || []).map(mutOf).filter(Boolean);
    return (ms.length ? [['Unusual', ms.map(m => m.seen).join(' ')]] : []).concat([['Smell', aromaText(p, S, G)], ['Soil and roots', moisture(p)], ['Leaves', leafFeel(p, S)], [S.yield.part === 'flower' ? 'Buds' : S.bloom ? 'Flowers' : S.lifecycle === 'fruiting' ? 'Fruit' : 'Growth', density(p, S)], ['Stem', stem(p)]]);
  }
  const STAGE_TXT = ['once true leaves form', 'in veg', 'in early flower', 'from mid flower', 'late in flower', 'at harvest'];
  function card(p, S) {
    const ph = ensure(p, S), pr = profile(S), rv = reveal(p, S), canna = !!(ph.aroma && S.category === 'Cannabis');
    const f = ph.form, extra = [], later = [];
    const items = []; // every trait this plant shows now, keyed, so Inspect can announce each one the first time it appears
    const gate = (lvl, txt, what) => { if (rv >= lvl) { if (txt) { extra.push(txt); items.push({ k: what || txt, t: txt, lvl }); } } else later.push([lvl, what]); };
    let traits = [];
    if (canna) {
      const [a, b] = ph.aroma.map(k => TERP.find(x => x.k === k)), bud = f && f.bud;
      gate(1, `Type: ${ph.lean === 's' ? 'sativa-leaning: thin, long leaflets, tall and stretchy' : ph.lean === 'i' ? 'indica-leaning: broad, short leaflets, squat frame' : 'hybrid: medium leaflets, balanced frame'}`, 'type');
      if (f && f.leafTone) gate(1, `Leaves: ${f.lw < 0.55 ? 'needle-thin leaflets' : f.lw < 0.8 ? 'narrow leaflets' : f.lw > 1.2 ? 'broad, paddle leaflets' : 'medium leaflets'}${f.leafMax ? `, up to ${f.leafMax} fingers` : ''}${f.leafSz > 1.25 ? ', huge fans' : f.leafSz < 0.8 ? ', small fans' : ''}${f.leafTone !== 'std' && f.leafTone !== 'purple' && f.leafTone !== 'black' && f.leafTone !== 'red' ? ', ' + LEAFT[f.leafTone] : ''}`, 'leaves');
      const tF = p.stage === 'flower' && S.photo && S.photo.flowerDays ? p.stageH / (S.photo.flowerDays * 24) : 1, sc = window.SCENT ? SCENT.live(SCENT.of(p, S), tF) : null;
      gate(2, sc ? `Aroma: ${SCENT.line(sc)}${sc.blend ? ` (reads like ${sc.blend})` : ''}` : `Aroma: ${a.note}, with a background of ${b.note}`, 'aroma');
      if (bud) gate(3, `Bud structure: ${bud.typeTxt}, ${calyxTxt(p)}, ${bud.calyx > 1.12 ? 'big swollen calyxes' : bud.calyx < 0.88 ? 'small tight calyxes' : 'medium calyxes'}, ${bud.l2c > 1.2 ? 'leafy (more trimming)' : bud.l2c < 0.7 ? 'low leaf-to-calyx (easy trim)' : 'average leaf-to-calyx'}${bud.fox > 0.4 ? ', foxtails by nature' : ''}`, 'bud structure');
      if (bud) gate(3, `Pistils: ${bud.pistCol}`, 'pistil colour');
      gate(4, `Bud colour: ${budTxt(p)}${f && (f.leafTone === 'purple' || f.leafTone === 'black' || f.leafTone === 'red') ? '; ' + showTxt(p) : ''}`, 'bud colour');
      const er = f && S.category === 'Cannabis' && !/hops/.test(S.id) && window.LEAFPAINT && LEAFPAINT.combo ? (c => LEAFPAINT.combo(c.way, c.sd, c.parts))(colourPlan(p)) : null; if (er && LEAFPAINT.early(er)) gate(2, `Leaf veins: ${/purple|ruby|pink/.test(er.rib) ? er.rib + ' midribs' : er.net + ' side veins'} on the green leaves`, 'leaf veins');
      if (f && S.category === 'Cannabis' && !/hops/.test(S.id) && colourPlan(p).fall > 0.55) gate(5, `Autumn colours: the older leaves turn ${colourPlan(p).way === 'gold' ? 'gold and amber' : 'red, orange and gold'} before harvest`, 'autumn colours');
      const fr = bud ? bud.frost * [0.8, 1, 1.18, 1.36][hidden(p, S).resin == null ? 1 : hidden(p, S).resin] : 0;
      if (bud) gate(4, `Frost: ${fr > 1.75 ? 'diamond-level, buds look sugared' : fr > 1.3 ? 'heavy white frost' : fr > 0.9 ? 'good frost' : 'light frost'}`, 'frost');
      gate(2, `Buds: ${ph.densTxt}`, 'density');
      if (ph.keeper) gate(5, 'A standout "keeper": vigorous, heavy and loud', 'keeper potential');
    } else if (ph.cap && window.CAPS && CAPS.is(S)) {
      CAPS.cardLines(p, S, gate);
      if (ph.yieldMul > 1.05 || ph.yieldMul < 0.9) gate(3, ph.yieldMul > 1.05 ? 'Heavy cropper: sets more pods than its sisters' : 'Shy cropper: sets fewer pods', 'pod set');
    } else if (ph.bloom && window.BLOOM) {
      BLOOM.cardLines(p, S, gate);
    } else if (ph.gx && window.CROSS && CROSS.of(S)) {
      CROSS.cardLines(p, S, gate); if (rv >= 3 && ph.smell && !CROSS.of(S).leaf) gate(5, `Aroma: ${ph.smell}`, 'aroma');
      if (ph.yieldMul > 1.08 || ph.yieldMul < 0.9) gate(3, ph.yieldMul > 1.08 ? 'Heavy cropper' : 'Shy cropper: fewer fruit than usual', 'crop size');
    } else {
      const late = ph.fruitCol || ph.petal || (ph.heat && ph.heat !== 1) ? 3 : 1;
      traits = [ph.smell ? `Aroma: ${ph.smell}` : null, ph.petal ? 'Flower colour differs from the usual' : null, ph.fruitCol ? 'Fruit colour differs from the usual' : null, ph.heat && ph.heat !== 1 ? `Heat: ${ph.heat > 1 ? 'hotter' : 'milder'} than typical` : null, ph.yieldMul > 1.05 ? 'Vigorous, above-average yield' : ph.yieldMul < 0.9 ? 'Weaker than average' : null].filter(Boolean);
      if (rv < late && traits.length) { later.push([late, late > 1 ? 'pheno type' : 'aroma and vigour']); traits = []; }
      if (f && !(S.morph && (S.morph.phyllo === 'tray' || S.morph.leaf === 'cactus'))) {
        if (f.fruit) gate(3, `Fruit: ${f.fruit.spread > 0.3 ? 'very uneven sizes' : f.fruit.spread < 0.18 ? 'even sizes' : 'mixed sizes'}${f.fruit.irreg > 0.6 ? ', irregular shapes' : ''}`, 'fruit shape');
        if (f.leafy) gate(1, `Leaves: ${f.leafy.frill > 0.9 ? 'deeply frilled' : f.leafy.frill > 0.5 ? 'wavy' : 'smooth'}, ${f.leafy.tight > 1.1 ? 'tight head' : f.leafy.tight < 0.85 ? 'loose and open' : 'semi-open'}`, 'leaf form');
      }
    }
    if (f && !(S.morph && (S.morph.phyllo === 'tray' || S.morph.leaf === 'cactus' || S.morph.phyllo === 'rosette'))) gate(1, `Growth habit: ${SHAPES3[f.shape]}${f.inter > 1.15 ? ', stretchy' : f.inter < 0.85 ? ', tight nodes' : ''}${f.asym > 0.25 ? ', leans to one side' : ''}`, 'growth habit');
    const R0 = ph.rare && rareOf(ph.rare), rLvl = R0 ? (R0.rvOf ? R0.rvOf(S) : R0.rv) : 9;
    const rare = R0 && rv >= rLvl ? { k: R0.k, name: R0.name, txt: R0.txt, val: R0.val } : null;
    if (R0 && !rare) later.push([rLvl, 'something unusual']);
    const nxt = later.length ? Math.min(...later.map(x => x[0])) : null;
    const hiddenTxt = later.length ? `Not showing yet: ${[...new Set(later.map(x => x[1]))].join(', ')}. Next reveal ${STAGE_TXT[Math.max(0, nxt)]}.` : '';
    const muts = (ph.mut || []).map(mutOf).filter(Boolean);
    traits.forEach(t => items.push({ k: t.split(':')[0].toLowerCase(), t, lvl: 1 }));
    const lock = later.map(([lvl, what]) => ({ k: what, lvl, when: STAGE_TXT[Math.max(0, lvl)] }));
    return { name: nameOf(p, S), drift: pr.drift, why: pr.why, traits: traits.concat(extra), muts, rare, hiddenTxt, rv, items, lock };
  }
  /* ---------- hidden traits: the things that make one plant different from its siblings ----------
     vigour (shows in the first weeks), root strength (shows when you pot up), mould resistance, resin and
     terpene loudness (flower crops), potency (cannabis). Rolled from the plant's own seed, so old saves get them too. */
  const AMP = { none: 0, low: 0.35, moderate: 0.65, high: 1 };
  function hidden(p, S) {
    const ph = ensure(p, S); if (ph.hid && ph.hid.size != null) return ph.hid;
    const pr = profile(S), canna = !!pr.canna, a = canna ? 1 : AMP[pr.drift] || 0;
    const r = k => hash(Math.floor((p.seed || 0.5) * 4294967295) | 0, 900 + k * 13);
    const R0 = ph.rare && rareOf(ph.rare), big = R0 && (R0.k === 'champion' || R0.k === 'monster');
    const vig = +((1 + (r(1) - 0.5) * 0.6 * a) * (big ? 1.12 : 1)).toFixed(3); // growth speed: some sisters race ahead, some crawl
    const size = +((1 + (r(8) - 0.5) * 0.7 * a) * (big ? 1.15 : 1) * (S.category === 'Cannabis' && r(9) < 0.06 ? 1.3 : 1)).toFixed(3); // how big it wants to get (height and node count)
    const root = +(1 + (r(2) - 0.5) * 0.7 * Math.max(a, 0.4)).toFixed(3);
    const mould = +(1 + (r(3) - 0.5) * 0.9 * Math.max(a, 0.3)).toFixed(3);
    const flower = S.yield && S.yield.part === 'flower';
    let resin = null, terp = null, pot = null;
    if (flower) {
      const fx = (ph.rare && rareOf(ph.rare) || {}).fx || {};
      const rr = Math.min(0.999, r(4) * (ph.colour === 'frosty' ? 0.55 : 1) + (ph.colour === 'frosty' ? 0.45 : 0) + (ph.keeper ? 0.15 : 0));
      resin = Math.max(fx.resin || 0, rr < 0.2 ? 0 : rr < 0.62 ? 1 : rr < 0.9 ? 2 : 3);
      terp = Math.max(fx.terp || 0, r(5) < 0.25 ? 0 : r(5) < 0.75 ? 1 : 2);
      if (canna && S.traits && S.traits.thc != null) { const m = (0.88 + resin * 0.05 + (r(6) - 0.5) * 0.08) * (fx.pot || 1); pot = { thc: +(S.traits.thc * m).toFixed(1), cbd: S.traits.cbd != null ? +(S.traits.cbd * (0.9 + r(7) * 0.2)).toFixed(1) : null }; }
    }
    return (ph.hid = { vig, size, root, mould, resin, terp, pot, qMul: resin == null ? 1 : [0.95, 1, 1.04, 1.08][resin] * (terp == null ? 1 : [0.98, 1, 1.03][terp]) });
  }
  const RESIN = ['Light resin: thin frost, sugar leaves stay green', 'Average resin', 'Heavy resin: frosted sugar leaves, sticky to the touch', 'Greasy resin: buds look wet with trichomes, scissors gum up fast'];
  const TERPW = ['Mild nose: quiet, easy to keep discreet', 'Typical nose', 'Loud nose: fills the room, needs a good carbon filter'];
  /* each trait with when you can see it on the plant: seen now, or a likely read from the seed until that stage */
  function hiddenList(p, S) {
    const h = hidden(p, S), pr = profile(S), out = [], rv = reveal(p, S), early = rv < 1;
    const inFl = rv >= 2, late = rv >= 4;
    const lvl = (v, lo, hi, a, b, c) => v < lo ? a : v > hi ? c : b;
    if (pr.drift !== 'none' || pr.canna) {
      out.push({ k: 'Vigour', v: lvl(h.vig, 0.96, 1.04, 'slower than its siblings', 'average growth rate', 'fast grower, outpaces its siblings'), seen: !early, when: 'shows from the first true leaves', tone: h.vig > 1.04 ? 'good' : h.vig < 0.96 ? 'warn' : '' });
      out.push({ k: 'Size', v: lvl(h.size, 0.88, 1.12, 'compact: stays small and tight', 'average size', h.size > 1.3 ? 'giant: keeps stacking nodes and gets huge' : 'big: grows tall with lots of nodes'), seen: rv >= 1 && p.ageH > 24 * 21, when: 'shows after a few weeks of veg', tone: h.size > 1.12 ? 'good' : '' });
      out.push({ k: 'Roots', v: lvl(h.root, 0.88, 1.12, 'sensitive roots: potting up sets it back longer', 'average roots', 'strong roots: shrugs off potting up'), seen: !!p.potUps, when: 'shows when you pot it up', tone: h.root > 1.12 ? 'good' : h.root < 0.88 ? 'warn' : '' });
      out.push({ k: 'Mould resistance', v: lvl(h.mould, 0.9, 1.1, 'tough: resists bud rot and mildew', 'average', 'prone to mould: keep humidity low late in flower'), seen: late || (p.mold || 0) > 0.5, when: 'shows late in flower or in a humid spell', tone: h.mould < 0.9 ? 'good' : h.mould > 1.1 ? 'warn' : '' });
    }
    if (h.resin != null) out.push({ k: 'Resin', v: RESIN[h.resin], seen: late, when: 'frost builds up late in flower', tone: h.resin >= 2 ? 'good' : h.resin === 0 ? 'warn' : '' });
    if (h.terp != null) out.push({ k: 'Aroma strength', v: TERPW[h.terp], seen: inFl, when: 'shows once flowers form', tone: '' });
    if (h.pot) out.push({ k: 'Potency', v: `THC about ${h.pot.thc}%${h.pot.cbd ? ` · CBD about ${h.pot.cbd}%` : ''}`, seen: late, when: 'a good estimate once the resin is up', tone: '' });
    for (const t of out) if (!t.seen) { t.v = 'Not showing yet'; t.tone = ''; }
    return out;
  }
  const valOf = p => { const R0 = p.ph && p.ph.rare && rareOf(p.ph.rare); return (R0 ? R0.val : 1) * (p.ph && p.ph.cap && window.CAPS ? CAPS.val(p) : 1) * (p.ph && p.ph.bloom && window.BLOOM ? BLOOM.val(p) : 1) * (p.ph && p.ph.gx && window.CROSS ? CROSS.val(p) : 1); };
  const mulOf = (p, key) => (p.ph && p.ph.mut || []).reduce((a, k) => { const m = mutOf(k); return a * (m && m[key] || 1); }, 1);
  /* what drifts off the plant into the air now: words, a colour and how loud (0 none .. 1 fills the room) */
  const TCOL = { fruit: '#ee8fbf', citrus: '#f2d14b', gas: '#b9a8e0', pine: '#86cf92', earth: '#c19a6b', spice: '#e08a52', floral: '#cfa6f2', haze: '#9fdccc', skunk: '#cfd06a', dessert: '#f3cf9e' };
  function airNotes(p, S) {
    const ph = ensure(p, S), rv = reveal(p, S), h = hidden(p, S), loudK = h.terp == null ? 1 : [0.7, 1, 1.35][h.terp];
    if (rv < 0 || p.health <= 0) return null;
    const split = t => String(t).split(/,\s*|\s+and\s+|\s+with\s+|;\s*/).map(x => x.trim()).filter(x => x && x.length < 28);
    if (ph.aroma && S.category === 'Cannabis') {
      const [a, b] = ph.aroma.map(k => TERP.find(x => x.k === k));
      if (rv < 2) return { words: rv < 1 ? ['fresh green'] : ['green stems', 'grassy', 'herbal'], col: '#9fcf8f', loud: rv < 1 ? 0.12 : 0.22, k: 'green' };
      const t = S.photo && S.photo.flowerDays && p.stage === 'flower' ? p.stageH / (S.photo.flowerDays * 24) : 1;
      const sc = window.SCENT ? SCENT.live(SCENT.of(p, S), t) : null;
      if (sc) return { words: sc.nose, second: sc.brk.concat(sc.blend ? [sc.blend] : []).concat(sc.brk.length ? [] : sc.nose), col: TCOL[a.k] || '#ddd', col2: TCOL[b.k] || '#ddd', loud: SCENT.loud ? clamp(SCENT.loud(p, S, t).s, 0.15, 1) : clamp((0.3 + t * 0.7) * loudK, 0.2, 1), k: a.k, name: a.name, chem: a.chem, rub: sc.brk.length ? `${sc.brk[0]}, ${a.rub}` : a.rub };
      return { words: split(a.note).concat(split(b.note).slice(0, 1)), second: split(b.note), col: TCOL[a.k] || '#ddd', col2: TCOL[b.k] || '#ddd', loud: clamp((0.3 + t * 0.7) * loudK, 0.2, 1), k: a.k, name: a.name, chem: a.chem, rub: a.rub };
    }
    const so = window.SCENT && SCENT.of(p, S);
    if (ph.pod && ph.pod.aroma && p.stage === 'fruit') return { words: so && so.kind === 'chilli' ? so.nose.concat(so.brk) : [ph.pod.aroma, 'fresh chilli', 'green pepper'].concat(ph.pod.aroma2 ? [ph.pod.aroma2] : []), col: '#e38a5a', loud: 0.35 * loudK };
    if (so && so.kind === 'other' && rv >= 1) return { words: so.nose, second: so.brk, col: '#bfe3a0', col2: '#e6d9a8', loud: SCENT.loud ? clamp(SCENT.loud(p, S).s * 0.85, 0.12, 0.9) : 0.3 * loudK };
    if (S.category === 'Tomatoes') return { words: ['tomato vine', 'green', 'sharp leaf'].concat(p.stage === 'fruit' && ph.smell ? split(ph.smell) : []), col: '#a6d07a', loud: 0.35 };
    if (ph.smell) return { words: split(ph.smell), col: '#bfe3a0', loud: 0.3 * loudK };
    if (/basil|mint|oregano|thyme|rosemary|sage|lavender|lemon_balm|dill|cilantro|chamomile/.test(S.id)) return { words: [/basil/.test(S.id) ? 'sweet clove' : /mint/.test(S.id) ? 'cool menthol' : /lavender/.test(S.id) ? 'lavender' : /rosemary/.test(S.id) ? 'pine resin' : /lemon/.test(S.id) ? 'lemon' : /dill/.test(S.id) ? 'dill seed' : /cilantro/.test(S.id) ? 'citrus leaf' : /chamomile/.test(S.id) ? 'apple and hay' : 'warm herb', 'green'], col: '#b9e08f', loud: 0.3 };
    return p.stage === 'flower' || p.stage === 'fruit' ? { words: ['soft green', 'earthy'], col: '#a9c99a', loud: 0.12 } : null;
  }
  window.PHENO = { CALYX, calyxOf, calyxDom, calyxForm, calyxKind, calyxTxt, strainCalyx, leafShow, colourPlan, leafGenes, strainPal, famOf, WAYT, applyRare, airNotes, TCOL, RARE, rareOf, valOf, reveal, nameOf, PISTIL, hidden, hiddenList, BUDS, SHAPES3, rollForm, profile, assign, ensure, senses, aromaText, card, TERP, MUT, mutOf, daily, mulOf };
})();

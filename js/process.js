/* Processing room: turn harvests into products and sell them.
 * Food, herb and essential-oil methods use real-world yields, times, shelf lives and
 * effects. Cannabis products are game abstractions only (machine + flower -> product);
 * no methods, settings or solvents are modelled.
 * Loads after sim.js and before ui.js. */
(function () {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const H = 24;

  /* ---------- equipment: [id, name, cost, tier, description, batch capacity (g of input)] ---------- */
  const EQ = [
    ['dehydrator', 'Food dehydrator, 6 trays', 90, 'Budget', 'Warm moving air dries herbs, fruit, chilies and roots slowly, so colour and aroma survive.', 1500],
    ['dehydrator_pro', 'Commercial dehydrator, 16 trays', 420, 'Pro', 'Stainless cabinet with four times the tray space and even airflow.', 6000],
    ['freezedryer', 'Home freeze dryer', 2800, 'Pro', 'Freezes food, then pulls the ice off under vacuum. Keeps colour, shape and vitamins far better than heat drying.', 1500],
    ['stove', 'Induction hob and stockpot', 110, 'Budget', 'For jams, sauces, salves and blanching.', 4000],
    ['canner', 'Water-bath canner and jars', 70, 'Budget', 'Seals jars of high-acid food (pickles, jam, tomato sauce) so they keep for a year on the shelf.', 4000],
    ['crock', 'Fermentation crocks, 2 × 10 L', 85, 'Budget', 'Water-sealed stoneware for sauerkraut, kimchi, hot-sauce mash, coffee and cacao ferments, and tempoyak.', 8000],
    ['blender', 'Commercial blender', 150, 'Mid-range', 'Purées sauces, pesto, juice and aloe gel.', 3000],
    ['sealer', 'Vacuum sealer', 80, 'Budget', 'Packs dried goods airtight. Owning one doubles the shelf life of dry products and adds 10% to their price.', 0],
    ['teakit', 'Tea blending and bagging kit', 60, 'Budget', 'Scales, a mixing drum and pyramid bags for loose-leaf and herbal teas.', 3000],
    ['distiller', 'Copper alembic steam still, 10 L', 380, 'Mid-range', 'Steam carries the aromatic oils out of the plant; in the condenser they separate from the water as essential oil and hydrosol.', 1500],
    ['distiller_pro', 'Stainless steam distiller, 50 L', 1400, 'Pro', 'Five times the charge of the copper still.', 7500],
    ['tincture', 'Tincture jars, press and amber bottles', 95, 'Budget', 'Herbs steep in alcohol for weeks, then are pressed and bottled.', 2000],
    ['roaster', 'Small-batch drum roaster', 320, 'Mid-range', 'Roasts green coffee and cacao beans.', 2000],
    ['melanger', 'Stone melanger', 450, 'Mid-range', 'Granite wheels grind roasted nibs and sugar for days into smooth chocolate.', 2000],
    ['garlicpot', 'Black garlic fermenter', 120, 'Budget', 'Holds whole bulbs warm and humid for weeks until they turn black, soft and sweet.', 3000],
    ['curejars', 'Curing jars and hygrometers', 45, 'Budget', 'A set of glass jars with hygrometers for a slow cure of flower, hops and tobacco, and for sweating vanilla. Each set cures one batch of up to 3 kg; buy more sets to cure more at once.', 3000, 8],
    ['curebags', 'Terp-lock curing bags, 10 pack', 60, 'Budget', 'Thick bags with a one-way humidity film. No burping and no mini-game, so they suit big lots, but the cure is a little flatter than well-tended jars. Each pack cures one batch of up to 2.5 kg.', 2500, 8],
    ['humipacks', 'Two-way humidity packs', 25, 'Budget', 'Salt packs that hold a sealed cure near 60% humidity. Owning them adds 4% to every cure and slows how fast jars drift in the burping game.', 0],
    ['curecab', 'Climate curing cabinet', 1600, 'Pro', 'A fridge-sized cabinet that holds 18 °C and 60% humidity by itself. Cures up to 15 kg at once with the best finish, and needs no burping.', 15000, 2],
    ['siftscreens', 'Dry-sift screens', 40, 'Budget', 'Stacked mesh screens that collect kief from dried flower.', 1000],
    ['rosinpress', 'Rosin press', 650, 'Mid-range', 'Heat-and-pressure press for solventless rosin.', 500],
    ['infuser', 'Herbal infusion machine', 220, 'Mid-range', 'Countertop machine that infuses herbs into oil or butter.', 1000],
    ['preroll', 'Pre-roll cone filler', 130, 'Mid-range', 'Fills and packs pre-roll cones.', 1000],
    ['winekit', 'Wine carboys and airlocks', 75, 'Budget', 'Glass carboys with airlocks, a hydrometer and a siphon. Fruit becomes wine in about a month.', 6000],
    ['brewkit', 'Homebrew kettle and fermenter', 260, 'Mid-range', 'A 30 L kettle, a wort chiller and a fermenter. Turns your hops into ale.', 400],
    ['kombuchakit', 'Kombucha jars and culture', 40, 'Budget', 'Wide glass jars with a living culture (SCOBY). Sweet tea becomes tangy kombucha.', 1000],
    ['spiritstill', 'Copper pot still', 950, 'Mid-range', 'A copper pot still for fruit brandy and botanical spirits (licensed distillery in the game). Your skill at making the cuts sets the quality.', 20000],
    ['soapkit', 'Soap moulds and curing rack', 85, 'Budget', 'Melt-and-pour soap base, silicone moulds and a drying rack. Herbs and flowers go into the bars; bath soaks are mixed here too.', 3000],
    ['extractor', 'Botanical extraction rig', 3200, 'Pro', 'A sealed lab rig that pulls single compounds out of plants: caffeine, capsaicin, menthol. Game mechanic only.', 2000],
  ].map(([id, name, cost, tier, desc, cap, stack]) => ({ id, name, cost, tier, desc, cap, stack: stack || 1 }));
  const eq = id => EQ.find(e => e.id === id);
  const lvlFor = e => e.tier === 'Pro' ? 5 : e.tier === 'Mid-range' ? 3 : 1;

  /* ---------- what kind of produce a plant gives ---------- */
  const BLOCK = /kratom|coca|salvia_divinorum|kanna|wild_dagga|poppy|kava/;
  const tagCache = new Map();
  function tagsOf(S) {
    if (tagCache.has(S.id)) return tagCache.get(S.id);
    const id = S.id, t = new Set(), c = S.category;
    const has = re => re.test(id);
    if (has(BLOCK)) t.add('nopro');
    else {
      if (has(/hops/)) t.add('hops');
      else if (c === 'Cannabis') t.add(has(/^hemp/) ? 'hemp' : 'cannabis');
      if (has(/tobacco/)) t.add('tobacco');
      if (c === 'Peppers') { t.add('pepper'); t.add(S.traits && S.traits.shu === 0 ? 'sweetpep' : 'chili'); }
      if (c === 'Tomatoes') t.add('tomato');
      if (has(/cucumber/)) t.add('cuke');
      if (S.gourd) t.add(S.zuc ? 'veg' : 'pumpkin'); if (S.melo === 'melon' && S.photo.harvests > 1) t.add('cuke'); // snake melons are eaten as cucumbers
      if (S.maize) { const v = window.MAIZE && MAIZE.VARS.find(x => x[0] === S.name), k = v && v[2].kind; t.add(k === 'sweet' ? 'sweetcorn' : 'corn'); if (k === 'pop') t.add('popcorn'); }
      if (!S.gourd && !S.maize && has(/eggplant|squash|bean_|pea_|okra/)) t.add('veg');
      if (c === 'Leafy greens') t.add('greens');
      if (c === 'Microgreens') t.add('micro');
      if (c === 'Herbs' || has(/holy_basil/)) t.add('herb');
      if (has(/peppermint|spearmint|lemon_balm|rosemary|thyme|lemongrass|basil|sage|oregano|lavender|chamomile/)) t.add('aromatic');
      if (has(/mint|lemon_balm/)) t.add('mint');
      if (S.template === 'flower_herb' || S.bloom === 'rose') t.add('flowerherb');
      if (has(/carrot|beet|radish|turnip|potato/)) t.add('root');
      if (has(/garlic|onion/)) t.add('allium');
      if (has(/garlic/)) t.add('garlic');
      if (has(/ginger|turmeric/)) t.add('spiceroot');
      if (has(/ashwagandha|valerian|ginseng/)) t.add('medroot');
      if (has(/strawberry|blueberry|mango|papaya|banana|pineapple|dragon|passion|rambutan|mangosteen|fig|melon|miracle/)) t.add('fruit');
      if (has(/meyer_lemon|key_lime|calamansi|kumquat|yuzu/)) { t.add('citrus'); t.add('fruit'); }
      if (has(/durian/)) t.add('durian');
      if (has(/coffee/)) t.add('coffee');
      if (has(/cacao/)) t.add('cacao');
      if (has(/vanilla/)) t.add('vanilla');
      if (has(/camellia/)) t.add('tea');
      if (has(/moringa|yerba|gotu|damiana/)) t.add('tealeaf');
      if (has(/aloe/)) t.add('aloe');
      if (has(/avocado/)) t.add('avocado');
    }
    if (/dry/.test(S.yield.unit)) t.add('dry');
    tagCache.set(S.id, t); return t;
  }

  /* fresh shelf life in days, by kind */
  function rawShelf(S) {
    const t = tagsOf(S);
    if (S.zuc) return 14; if (S.melo === 'watermelon') return 30; if (S.melo === 'melon' && !t.has('cuke')) return S.brings && MELONS.C.melon.preset(S).g.SL === 'kk' ? 45 : 9; if (t.has('pumpkin')) return 120; if (t.has('corn')) return 365; if (t.has('sweetcorn')) return 5;
    if (t.has('dry')) return t.has('cannabis') || t.has('hemp') ? 240 : 365;
    if (t.has('coffee')) return 3; if (t.has('durian')) return 4; if (t.has('micro')) return 5;
    if (t.has('greens') || t.has('herb') || t.has('veg') || t.has('avocado')) return 7;
    if (t.has('citrus')) return 30; if (t.has('fruit')) return 7;
    if (t.has('tomato') || t.has('cuke')) return 10; if (t.has('pepper')) return 14;
    if (t.has('vanilla')) return 10; if (t.has('cacao') || t.has('aloe')) return 14;
    if (t.has('allium')) return 150; if (t.has('root') || t.has('spiceroot')) return 60; if (t.has('medroot')) return 30;
    return 10;
  }

  /* ---------- essential oils: yield (fraction of input weight) and bulk price per mL ---------- */
  const EO = [
    [/lavender_munstead/, 0.012, 0.12, 'True lavender (L. angustifolia): sweet and floral. Inhaled, it has modest evidence for easing anxiety and helping sleep.'],
    [/lavender_grosso/, 0.025, 0.045, 'Lavandin: twice the oil of true lavender but sharper, with more camphor. The workhorse of soaps and detergents.'],
    [/peppermint/, 0.004, 0.045, 'Menthol makes it cooling. Rubbed on the temples it helps tension headaches; in coated capsules it eases IBS.'],
    [/spearmint/, 0.004, 0.04, 'Carvone gives the softer, sweet mint of chewing gum and toothpaste.'],
    [/rosemary/, 0.008, 0.035, 'Cineole and camphor: sharp and stimulating. Popular in hair and scalp products.'],
    [/lemongrass/, 0.006, 0.03, 'Citral gives a strong lemon smell; used in soaps and as an insect repellent.'],
    [/holy_basil/, 0.002, 0.2, 'Tulsi oil is rich in eugenol, which smells clove-like.'],
    [/basil/, 0.0015, 0.12, 'Linalool and methyl chavicol: sweet, green and anise-like. Very low yield.'],
    [/thyme/, 0.006, 0.15, 'Thymol is strongly antiseptic (it is in Listerine); it irritates skin undiluted.'],
    [/sage/, 0.006, 0.12, 'Contains thujone, so it is used in small amounts.'],
    [/oregano/, 0.005, 0.12, 'Carvacrol is strongly antimicrobial in the lab; it is harsh on skin.'],
    [/lemon_balm/, 0.0003, 8, 'Melissa gives almost no oil (about 0.03%), which makes the pure oil one of the most expensive and most faked.'],
    [/chamomile_german/, 0.006, 1.4, 'Chamazulene, formed in the still, turns the oil deep blue. Used on irritated skin.'],
    [/yuzu/, 0.003, 1.0, 'Prized Japanese citrus oil; cold-pressed peel oil is the usual form.'],
    [/meyer_lemon|key_lime|calamansi|kumquat/, 0.003, 0.05, 'Citrus peel oils are mostly limonene: bright and fresh, but they oxidise within a year.'],
  ];
  const eoOf = S => EO.find(e => e[0].test(S.id));

  /* ---------- tincture herbs: real traditional uses and evidence ---------- */
  const TINC = [
    [/echinacea/, 0.15, 'Taken at the first sign of a cold. Trials show a small drop in colds at best.'],
    [/valerian/, 0.15, 'Traditional sleep aid; some studies show slightly faster sleep onset.'],
    [/st_john/, 0.14, 'Good evidence for mild to moderate depression, but it weakens many drugs, including the pill, antidepressants and blood thinners.'],
    [/chamomile/, 0.12, 'Mildly calming; its apigenin binds weakly to the same receptors as anti-anxiety drugs.'],
    [/calendula/, 0.12, 'Mostly used on skin for minor cuts and rashes.'],
    [/ashwagandha/, 0.16, 'An adaptogen: several trials show lower stress scores and cortisol.'],
    [/ginseng/, 0.4, 'Some evidence for less fatigue and fewer colds.'],
    [/lemon_balm/, 0.14, 'Calming; small trials show better mood and calm.'],
    [/holy_basil/, 0.14, 'An Ayurvedic adaptogen; small studies on stress.'],
    [/passionflower/, 0.14, 'Mild anti-anxiety effect in small trials.'],
    [/feverfew/, 0.13, 'Used to prevent migraines; modest evidence.'],
    [/yarrow/, 0.12, 'Traditional wound herb; bitter.'],
    [/gotu_kola/, 0.14, 'Traditional for memory and for skin healing.'],
  ];
  const tincOf = S => TINC.find(e => e[0].test(S.id));

  /* ---------- recipes ----------
   * in:   which stock fits (fn(item) -> bool) and in2: an optional or required second input
   * y:    output per unit of main input (number or fn(S))
   * pf:   output price per unit: max(raw price / y * mult, floor), or a fn
   * eq:   groups of equipment; you need one item from each group
   * hrs:  batch time; shelf: days; extra: ingredient cost per g of main input */
  const isRaw = (it, ...tags) => !it.prod && tags.some(t => it.tags.includes(t));
  const isProd = (it, ...ps) => it.prod && ps.includes(it.prod);
  const R = [];
  const rec = o => { o.eq = o.eq || []; o.unit = o.unit || 'g'; o.extra = o.extra || 0; o.mult = o.mult || 1.5; o.floor = o.floor || 0; R.push(o); };

  // drying
  rec({ id: 'dryherb', name: 'Dried herbs', grp: 'Drying', eq: [['dehydrator', 'dehydrator_pro', 'freezedryer']], in: it => isRaw(it, 'herb') && !it.tags.includes('dry'), y: S => /rosemary|thyme|sage|oregano/.test(S.id) ? 0.3 : 0.15, hrs: 10, shelf: 365, mult: 1.6, floor: 0.04, dry: 1,
    how: 'Dried at about 35 °C until the leaves crumble. Fresh leafy herbs are 80–90% water, so 1 kg makes about 150 g (woody herbs about 300 g).', fx: 'Oregano, thyme and rosemary keep their flavour dried; basil loses most of its aroma.' });
  rec({ id: 'drychili', name: 'Dried chilies and flakes', grp: 'Drying', eq: [['dehydrator', 'dehydrator_pro', 'freezedryer']], in: it => isRaw(it, 'chili'), y: 0.12, hrs: 14, shelf: 365, mult: 1.5, floor: 0.03, dry: 1,
    how: 'Split and dried until brittle; chilies are about 88% water.', fx: 'Drying keeps the capsaicin, so the heat stays the same weight for weight and concentrates by mass.' });
  rec({ id: 'dryfruit', name: 'Dried fruit', grp: 'Drying', eq: [['dehydrator', 'dehydrator_pro']], in: it => isRaw(it, 'fruit') && !it.tags.includes('citrus'), y: S => /banana|fig/.test(S.id) ? 0.25 : /strawberry|melon/.test(S.id) ? 0.1 : 0.16, hrs: 12, shelf: 365, mult: 1.6, floor: 0.02, dry: 1,
    how: 'Sliced thin and dried at 55–60 °C until leathery.', fx: 'Concentrated sugar and fibre; some vitamin C is lost to heat.' });
  rec({ id: 'drytom', name: 'Sun-dried style tomatoes', grp: 'Drying', eq: [['dehydrator', 'dehydrator_pro']], in: it => isRaw(it, 'tomato'), y: 0.1, hrs: 12, shelf: 365, mult: 1.7, floor: 0.03, dry: 1,
    how: 'Halved, salted and dried. Tomatoes are about 94% water, so 10 kg makes 1 kg.', fx: 'Intense, savoury flavour: drying concentrates glutamate.' });
  rec({ id: 'rootpowder', name: 'Root powder', grp: 'Drying', eq: [['dehydrator', 'dehydrator_pro']], in: it => isRaw(it, 'spiceroot', 'medroot'), y: 0.22, hrs: 18, shelf: 730, mult: 1.6, floor: 0.02, dry: 1,
    how: 'Sliced, dried until it snaps, then milled.', fx: S => /turmeric/.test(S.id) ? 'Turmeric: curcumin is poorly absorbed alone; black pepper raises absorption about 20-fold.' : /ginger/.test(S.id) ? 'Ginger: good evidence against nausea, including morning and motion sickness.' : /ashwagandha/.test(S.id) ? 'Ashwagandha: trials show lower stress and cortisol.' : 'Sold by herbalists by weight.' });
  rec({ id: 'freezefruit', name: 'Freeze-dried fruit', grp: 'Drying', eq: [['freezedryer']], in: it => isRaw(it, 'fruit', 'durian'), y: S => /durian/.test(S.id) ? 0.35 : 0.14, hrs: 30, shelf: 730, mult: 2.6, floor: 0.08, dry: 1, q: 1.08,
    how: 'Frozen solid, then the ice is pulled straight to vapour under vacuum over about 30 hours.', fx: S => /durian/.test(S.id) ? 'Crunchy and much less smelly: freeze-dried durian is a big export snack from Malaysia and Thailand.' : 'Keeps most of the vitamins and the original shape; light and crunchy.' });

  // jars and ferments
  rec({ id: 'pickle', name: 'Pickles', grp: 'Jars & ferments', eq: [['canner']], in: it => isRaw(it, 'cuke', 'veg', 'pepper', 'root', 'allium', 'sweetcorn', 'pumpkin'), y: 1.5, extra: 0.003, hrs: 48, shelf: 365, mult: 1.5, floor: 0.012,
    how: 'Packed in jars with hot vinegar brine (at least 5% acidity) and water-bath processed. Jars come out about 60% vegetable, 40% brine.', fx: 'Vinegar keeps the pH under 4.6, which stops botulism; that is why tested recipes matter.' });
  rec({ id: 'ferment', name: 'Lacto-fermented vegetables', grp: 'Jars & ferments', eq: [['crock']], in: it => isRaw(it, 'greens', 'cuke', 'root', 'veg', 'sweetpep'), y: 0.95, extra: 0.0005, hrs: 7 * H, shelf: 180, mult: 2.2, floor: 0.014,
    how: 'Salted at about 2% of the weight and kept under brine. Lactic acid bacteria turn sugars into acid over 1–4 weeks.', fx: 'Sour and tangy, with live lactic acid bacteria. Store cold.' });
  rec({ id: 'kimchi', name: 'Kimchi', grp: 'Jars & ferments', eq: [['crock']], in: it => isRaw(it, 'greens'), in2: { fit: it => isRaw(it, 'chili') || isProd(it, 'drychili'), r: 0.08, label: 'chili' }, y: 1.0, extra: 0.004, hrs: 5 * H, shelf: 120, mult: 2.4, floor: 0.02,
    how: 'Salted greens rubbed with chili, garlic, ginger and fish sauce, then fermented.', fx: 'Spicy, sour and umami; full of lactic acid bacteria.' });
  rec({ id: 'tempoyak', name: 'Tempoyak', grp: 'Jars & ferments', eq: [['crock']], in: it => isRaw(it, 'durian'), y: 0.9, extra: 0.0004, hrs: 7 * H, shelf: 60, mult: 1.4, floor: 0.02,
    how: 'Durian flesh with a little salt, sealed for a week or more.', fx: 'Malay fermented durian: sour and pungent. The base of gulai tempoyak curry.' });
  rec({ id: 'blackgarlic', name: 'Black garlic', grp: 'Jars & ferments', eq: [['garlicpot']], in: it => isRaw(it, 'garlic'), y: 0.65, hrs: 21 * H, shelf: 180, mult: 3, floor: 0.04,
    how: 'Whole bulbs held at about 60–75 °C in high humidity for three weeks.', fx: 'Maillard browning, not true fermentation: sweet, balsamic and soft, with more S-allyl cysteine than raw garlic.' });

  // kitchen
  rec({ id: 'hotsauce', name: 'Fermented hot sauce', grp: 'Kitchen', eq: [['crock'], ['blender']], in: it => isRaw(it, 'chili'), y: 1.2, extra: 0.002, hrs: 14 * H, shelf: 365, mult: 2.5, floor: 0.03,
    how: 'Chilies ferment as a 3% salt mash for two weeks, then are blended with vinegar and bottled.', fx: 'The pepper sets the heat, so superhot sauces sell for more. Fermenting adds depth and lowers the pH for safe storage.' });
  rec({ id: 'fruithot', name: 'Fruit hot sauce', grp: 'Kitchen', eq: [['crock'], ['blender']], in: it => isRaw(it, 'chili'), in2: { fit: it => isRaw(it, 'fruit'), r: 1, label: 'fruit' }, y: 2.0, extra: 0.002, hrs: 14 * H, shelf: 365, mult: 2.4, floor: 0.04,
    how: 'Chili mash fermented, then blended with an equal weight of fruit such as mango, pineapple or passion fruit.', fx: 'Fruit sugars soften the burn; a classic Caribbean style.' });
  rec({ id: 'jam', name: 'Jam and marmalade', grp: 'Kitchen', eq: [['stove'], ['canner']], in: it => isRaw(it, 'fruit'), y: 1.3, extra: 0.0025, hrs: 3, shelf: 365, mult: 1.5, floor: 0.012,
    how: 'Boiled with about 3 parts sugar to 4 parts fruit until it sets, then jarred.', fx: 'About 65% sugar preserves it; fruit pectin and acid set the gel. Low-pectin fruit like strawberry needs lemon.' });
  rec({ id: 'passata', name: 'Tomato passata', grp: 'Kitchen', eq: [['stove'], ['canner']], in: it => isRaw(it, 'tomato'), y: S => /san_marzano|roma|amish/.test(S.id) ? 0.75 : 0.6, extra: 0.001, hrs: 4, shelf: 365, mult: 1.6, floor: 0.008,
    how: 'Cooked, sieved, acidified with lemon juice and water-bath canned.', fx: 'Paste tomatoes (San Marzano, Roma) give a thicker sauce with less boiling. Cooking makes lycopene easier to absorb.' });
  rec({ id: 'puree', name: 'Pumpkin puree', grp: 'Kitchen', eq: [['stove'], ['blender']], in: it => isRaw(it, 'pumpkin'), y: S => /spaghetti|howden|carving|atlantic|crown/.test(S.id) ? 0.4 : 0.6, extra: 0.0006, hrs: 4, shelf: 180, mult: 1.5, floor: 0.009,
    how: 'Halved, roasted until the skin slumps, scooped, blended smooth and frozen in tubs. Low-acid, so it is never water-bath canned.', fx: S => /kuri|kabocha|buttercup|honeynut|butternut|sugar|provence|cheese|lakota|futsu/.test(S.id) ? 'Dense, sweet flesh: the kind good pie is made of. Rich in beta-carotene.' : 'Wetter, paler flesh: drain it overnight or it makes a soggy pie.' });
  rec({ id: 'pepitas', name: 'Roasted pumpkin seeds', grp: 'Drying', eq: [['dehydrator', 'dehydrator_pro']], in: it => isRaw(it, 'pumpkin'), y: S => /styrian/.test(S.id) ? 0.045 : 0.022, extra: 0.0002, hrs: 14, shelf: 240, mult: 1.25, floor: 0.03, dry: 1,
    how: 'Seeds rinsed free of the strings, salted, dried and toasted. A pumpkin gives 2 to 4% of its weight in seeds.', fx: S => /styrian/.test(S.id) ? 'Dark green, with no hulls at all. Rich in magnesium and zinc.' : 'Crisp, nutty and full of magnesium. The hulls are fine to eat.' });
  rec({ id: 'seedoil', name: 'Pumpkin seed oil', grp: 'Kitchen', unit: 'mL', eq: [['rosinpress']], in: it => isProd(it, 'pepitas') && /styrian/.test(it.sp), y: 0.42, hrs: 3, shelf: 300, mult: 1.7, floor: 0.06, q: 1.02,
    how: 'Hull-less seeds are ground, warmed gently and pressed. About 2.5 kg of seed makes a litre.', fx: 'So green it looks black, red at the edges, and tastes of toasted nuts. Small trials show a gentle benefit for an enlarged prostate.' });
  rec({ id: 'popcorn', name: 'Popcorn', grp: 'Kitchen', eq: [['stove']], in: it => isRaw(it, 'popcorn'), y: 0.82, extra: 0.004, hrs: 1, shelf: 20, mult: 1.7, floor: 0.025,
    how: 'Kernels at 13 to 14% moisture hit hot fat. The water inside turns to steam and the hull bursts at about 180 \u00b0C.', fx: S => /glass_gem/.test(S.id) ? 'The colours stay on the scraps of hull: every one pops white.' : 'A whole grain with plenty of fibre. Kernels that dried too far never pop.' });
  rec({ id: 'cornmeal', name: 'Fresh-ground cornmeal', grp: 'Drying', eq: [['blender']], in: it => isRaw(it, 'corn'), y: 0.9, hrs: 3, shelf: 180, mult: 1.7, floor: 0.012, dry: 1,
    how: 'Bone-dry kernels milled in short bursts so they never warm up, then sifted.', fx: S => /hopi|blue|aztec/.test(S.id) ? 'Blue meal: nutty, a little sweet, with more protein than yellow corn. Lime water turns it bluer still.' : /oaxacan|green/.test(S.id) ? 'Green meal, the old choice for green-dough tamales.' : /butcher/.test(S.id) ? 'Pink-flecked meal with a deep, sweet corn flavour.' : /kculli/.test(S.id) ? 'Violet flour that stains everything it touches.' : 'Fresh-ground meal keeps its germ, so it tastes of corn and goes stale sooner.' });
  rec({ id: 'purplecorn', name: 'Spiced purple corn drink', grp: 'Kitchen', unit: 'mL', eq: [['stove']], in: it => isRaw(it, 'corn') && /kculli|aztec|dakota/.test(it.sp), y: 6, extra: 0.004, hrs: 3, shelf: 7, mult: 1.6, floor: 0.004,
    how: 'Dark ears simmered with pineapple peel, cinnamon and clove, strained, then sharpened with lime. The lime flips it from violet to ruby.', fx: 'An old drink from the Andes. Purple corn is packed with anthocyanins; small trials show slightly lower blood pressure.' });
  rec({ id: 'silktea', name: 'Corn silk tea', grp: 'Teas & blends', eq: [['dehydrator', 'dehydrator_pro'], ['teakit']], in: it => isRaw(it, 'corn', 'sweetcorn'), y: 0.02, hrs: 10, shelf: 365, mult: 1.4, floor: 0.09, dry: 1,
    how: 'The silks are pulled from the ears, dried in the shade and cut fine.', fx: 'Mild, sweet and grassy. A folk remedy for the bladder in Korea, China and Mexico; it is a gentle diuretic, though trials are small.' });
  rec({ id: 'pesto', name: 'Pesto', grp: 'Kitchen', eq: [['blender']], in: it => isRaw(it, 'herb') && /basil/.test(it.sp), y: 2.2, extra: 0.012, hrs: 1, shelf: 10, mult: 1.3, floor: 0.03,
    how: 'Basil blended with olive oil, pine nuts, garlic and cheese. Basil is about 45% of the jar.', fx: 'Browns fast once cut; a film of oil on top slows it. Keep cold.' });
  rec({ id: 'herboil', name: 'Infused cooking oil', grp: 'Kitchen', eq: [['stove', 'infuser']], in: it => isRaw(it, 'herb', 'chili', 'allium') || isProd(it, 'dryherb', 'drychili'), y: 4, extra: 0.008, hrs: 3, shelf: 90, mult: 1.3, floor: 0.02,
    how: 'Gently warmed in olive oil, then strained.', fx: 'Fresh garlic or herbs in oil can grow botulism at room temperature: keep it cold and use within a week, or infuse dried herbs.' });
  rec({ id: 'juice', name: 'Cold-pressed juice', grp: 'Kitchen', eq: [['blender']], in: it => isRaw(it, 'fruit', 'micro', 'greens'), y: 0.55, hrs: 1, shelf: 3, mult: 1.4, floor: 0.012,
    how: 'Blended and pressed through a fine bag.', fx: 'Fresh vitamins, but most of the fibre stays in the pulp. Lasts about three days cold.' });
  rec({ id: 'aloegel', name: 'Aloe gel', grp: 'Kitchen', eq: [['blender']], in: it => isRaw(it, 'aloe'), y: 0.35, hrs: 1, shelf: 14, mult: 2, floor: 0.02,
    how: 'The clear inner fillet is cut out, rinsed and blended.', fx: 'Soothes minor burns and sunburn. The yellow latex under the skin (aloin) is a strong laxative and must be drained off.' });
  // v0.95 soaps and bath: melt-and-pour base, so no lye handling in the game
  rec({ id: 'soap', name: 'Herbal soap bars', grp: 'Soap & bath', unit: 'pcs', eq: [['soapkit']], in: it => isRaw(it, 'herb', 'flowerherb', 'citrus'), y: 0.08, extra: 0.09, hrs: 48, shelf: 540, pf: (S, rp, y) => Math.max(5.5, rp / y * 1.4), q: 1.02,
    how: 'Fresh leaves, petals or zest stirred into melted soap base, poured into moulds and left to set and dry for two days. About 12 g of plant per 100 g bar.', fx: S => /lavender|chamomile|calendula/.test(S.id) ? 'A calming, gentle bar: flower soaps are the best sellers online.' : /citrus|lemon|lime|orange/.test(S.id) ? 'A bright citrus bar. Zest gives colour and a fresh scent.' : 'A green, herby bar with flecks of leaf.' });
  rec({ id: 'bathsoak', name: 'Herbal bath soak', grp: 'Soap & bath', eq: [['soapkit']], in: it => isProd(it, 'dryherb', 'tea', 'sleeptea'), y: 4, extra: 0.006, hrs: 2, shelf: 540, pf: (S, rp, y) => Math.max(0.04, rp / y * 1.7),
    how: 'Dried herbs and flowers mixed with bath salts and bagged. 1 g of herbs makes about 4 g of soak.', fx: 'Sold in 250 g jars. Lavender and chamomile soaks sell best.' });
  rec({ id: 'salve', name: 'Herbal salve', grp: 'Kitchen', eq: [['stove', 'infuser']], in: it => it.tags.includes('flowerherb') && /calendula|chamomile|lavender|st_john|yarrow/.test(it.sp), y: 8, extra: 0.03, hrs: 4, shelf: 730, mult: 1.5, floor: 0.05,
    how: 'Dried flowers infused in olive oil, strained and set with beeswax.', fx: S => /calendula/.test(S.id) ? 'Calendula is a traditional skin healer; small studies support it for minor wounds and radiation skin burns.' : 'A soothing balm for dry or irritated skin.' });

  // teas and blends
  const teaIn = it => (isRaw(it, 'flowerherb', 'tealeaf', 'tea') && it.tags.includes('dry')) || isProd(it, 'dryherb');
  rec({ id: 'tea', name: 'Loose-leaf herbal tea', grp: 'Teas & blends', eq: [['teakit']], in: teaIn, y: 1, hrs: 2, shelf: 540, mult: 1.5, floor: 0.04, dry: 1,
    how: 'Graded, blended and bagged.', fx: S => /chamomile/.test(S.id) ? 'Chamomile: a mild calming tea.' : /mint/.test(S.id) ? 'Peppermint relaxes the gut and helps indigestion.' : /camellia/.test(S.id) ? 'Real tea: caffeine plus L-theanine for calm focus.' : /yerba/.test(S.id) ? 'Yerba mate has about as much caffeine as coffee.' : /moringa/.test(S.id) ? 'Moringa leaf is high in protein, iron and vitamin A.' : 'A caffeine-free herbal infusion.' });
  rec({ id: 'sleeptea', name: 'Sleep tea blend', grp: 'Teas & blends', eq: [['teakit']], in: it => teaIn(it) && /chamomile/.test(it.sp), in2: { fit: it => teaIn(it) && /lemon_balm|lavender|valerian|passionflower/.test(it.sp), r: 0.5, label: 'lemon balm, lavender or passionflower' }, y: 1.5, hrs: 2, shelf: 540, mult: 1.9, floor: 0.07, dry: 1,
    how: 'Two parts chamomile to one part lemon balm, lavender or passionflower.', fx: 'All traditional calming herbs; a gentle aid to winding down, not a sleeping pill.' });
  rec({ id: 'digesttea', name: 'Digestive tea blend', grp: 'Teas & blends', eq: [['teakit']], in: it => isProd(it, 'dryherb') && /mint/.test(it.sp), in2: { fit: it => isProd(it, 'rootpowder') && /ginger/.test(it.sp), r: 0.3, label: 'dried ginger' }, y: 1.3, hrs: 2, shelf: 540, mult: 1.9, floor: 0.07, dry: 1,
    how: 'Peppermint with dried ginger.', fx: 'Peppermint relaxes gut muscle; ginger has good evidence against nausea.' });
  rec({ id: 'goldenblend', name: 'Golden milk blend', grp: 'Teas & blends', eq: [['teakit']], in: it => isProd(it, 'rootpowder') && /turmeric/.test(it.sp), in2: { fit: it => isProd(it, 'rootpowder') && /ginger/.test(it.sp), r: 0.4, label: 'ginger powder' }, y: 1.45, extra: 0.004, hrs: 1, shelf: 540, mult: 2, floor: 0.06, dry: 1,
    how: 'Turmeric and ginger with cinnamon and black pepper.', fx: 'Black pepper\'s piperine raises curcumin absorption about 20-fold.' });
  rec({ id: 'provence', name: 'Herbes de Provence', grp: 'Teas & blends', eq: [['teakit']], in: it => isProd(it, 'dryherb') && /thyme|rosemary|oregano|sage/.test(it.sp), in2: { fit: it => (isRaw(it, 'flowerherb') && /lavender/.test(it.sp)) || (isProd(it, 'dryherb') && /thyme|rosemary|oregano|sage/.test(it.sp)), r: 0.5, label: 'lavender or a second dried herb' }, y: 1.5, hrs: 1, shelf: 540, mult: 1.9, floor: 0.07, dry: 1,
    how: 'Thyme, rosemary and oregano, often with a little lavender.', fx: 'The classic southern French blend for grilled meat and vegetables.' });
  rec({ id: 'premtea', name: 'Hand-finished tea', grp: 'Teas & blends', eq: [['stove'], ['teakit']], in: it => isRaw(it, 'tea'), y: 0.95, hrs: 6, shelf: 540, mult: 2, floor: 0.12, dry: 1,
    how: 'Leaves withered, pan-fired in a wok to stop oxidation, rolled and dried.', fx: 'Green, oolong and black teas are the same plant; only the oxidation differs.' });

  // coffee, cacao, vanilla
  rec({ id: 'greencoffee', name: 'Green coffee (washed)', grp: 'Coffee, cacao & vanilla', eq: [['crock'], ['dehydrator', 'dehydrator_pro']], in: it => isRaw(it, 'coffee'), y: 0.18, hrs: 10 * H, shelf: 365, mult: 1.3, floor: 0.008, dry: 1,
    how: 'Cherries are pulped, fermented a day to loosen the mucilage, washed and dried to 11% moisture. 1 kg of cherry gives about 180 g of beans.', fx: 'Green beans keep for a year; roasting is what makes the flavour.' });
  rec({ id: 'roastcoffee', name: 'Roasted coffee', grp: 'Coffee, cacao & vanilla', eq: [['roaster']], in: it => isProd(it, 'greencoffee'), y: 0.84, hrs: 1, shelf: 90, mult: 1.6, floor: 0.03, dry: 1,
    how: 'Roasted 10–15 minutes; beans lose about 16% of their weight as water and gases.', fx: 'About 1–2% caffeine. Light roasts keep the fruit acids; dark roasts taste of the roast.' });
  rec({ id: 'cacaobeans', name: 'Fermented cacao beans', grp: 'Coffee, cacao & vanilla', eq: [['crock'], ['dehydrator', 'dehydrator_pro']], in: it => isRaw(it, 'cacao'), y: 0.1, hrs: 12 * H, shelf: 365, mult: 1.3, floor: 0.008, dry: 1,
    how: 'Beans and pulp ferment for about six days, then dry. A pod gives roughly a tenth of its weight in dry beans.', fx: 'Fermentation creates the chocolate flavour precursors; unfermented beans taste bitter and flat.' });
  rec({ id: 'nibs', name: 'Cacao nibs', grp: 'Coffee, cacao & vanilla', eq: [['roaster']], in: it => isProd(it, 'cacaobeans'), y: 0.8, hrs: 1, shelf: 365, mult: 1.5, floor: 0.025, dry: 1,
    how: 'Roasted, cracked and winnowed to blow away the shells.', fx: 'Theobromine, a gentle stimulant, and plenty of flavanols.' });
  rec({ id: 'chocolate', name: 'Dark chocolate, 70%', grp: 'Coffee, cacao & vanilla', eq: [['melanger']], in: it => isProd(it, 'nibs'), y: 1.43, extra: 0.0006, hrs: 48, shelf: 365, mult: 1.8, floor: 0.06, dry: 1,
    how: 'Nibs ground with 30% sugar for two days, then tempered into bars.', fx: 'Tempering lines up the cocoa butter crystals for snap and shine.' });
  rec({ id: 'vanilla', name: 'Cured vanilla beans', grp: 'Coffee, cacao & vanilla', eq: [['curejars', 'curecab']], in: it => isRaw(it, 'vanilla'), y: 0.22, hrs: 90 * H, shelf: 730, mult: 1.3, floor: 0.4, dry: 1,
    how: 'Blanched, sweated in wraps, then slowly dried over about three months. Beans lose nearly 80% of their weight.', fx: 'Vanillin only forms during curing; green pods hardly smell of vanilla.' });

  // still and tinctures
  rec({ id: 'eo', name: 'Essential oil', grp: 'Distilling & tinctures', unit: 'mL', eq: [['distiller', 'distiller_pro']], in: it => !it.prod && !!eoOf({ id: it.sp }), y: S => (eoOf(S) || [0, 0.003])[1] / 0.9, pf: (S, rp, y) => Math.max((eoOf(S) || [0, 0, 0.05])[2], rp / y * 1.4), hydrosol: 1, hrs: 3, shelf: 1095,
    how: 'Steam passes through the plant charge for 1–3 hours; the oil floats on the condensed water and is drawn off. The water is sold as hydrosol.', fx: S => (eoOf(S) || [])[3] || 'A concentrated aromatic oil.' });
  rec({ id: 'tincture', name: 'Herbal tincture', grp: 'Distilling & tinctures', unit: 'mL', eq: [['tincture']], in: it => !it.prod && !!tincOf({ id: it.sp }), y: S => /dry/.test(S.yield.unit) ? 4.5 : 1.8, pf: (S, rp, y) => Math.max((tincOf(S) || [0, 0.12])[1], (rp + 0.05) / y * 1.3), extra: 0.05, hrs: 28 * H, shelf: 1825,
    how: 'Steeped in 40–60% alcohol for four weeks (1 part dried herb to 5 parts, or fresh root 1 to 2), then pressed and bottled.', fx: S => (tincOf(S) || [])[2] || 'A traditional herbal extract.' });

  // cannabis, hemp, hops, tobacco: game mechanics only
  const flower = it => isRaw(it, 'cannabis', 'hemp') || isProd(it, 'cured');
  rec({ id: 'cured', name: 'Cured flower', grp: 'Flower products', eq: [['curejars', 'curecab', 'curebags']], in: it => isRaw(it, 'cannabis', 'hemp', 'hops', 'tobacco'), y: 0.97, hrs: 14 * H, shelf: 365, mult: 1.35, q: 1.05, dry: 1, game: 1, bulk: 'Cure all flower', cure: 1,
    how: 'A slow cure in sealed jars for a couple of weeks.', fx: 'Smoother and more aromatic than fresh-dried flower, so it sells for more.' });
  rec({ id: 'kief', name: 'Kief', grp: 'Flower products', eq: [['siftscreens']], in: flower, y: 0.06, hrs: 2, shelf: 365, mult: 1.5, dry: 1, game: 1, keep: 0.94,
    how: 'Game mechanic: sift dried flower; the sifted flower goes back to your store.', fx: 'A dusty, concentrated product.' });
  rec({ id: 'rosin', name: 'Rosin', grp: 'Flower products', eq: [['rosinpress']], in: flower, y: 0.15, hrs: 2, shelf: 365, mult: 1.6, game: 1,
    how: 'Game mechanic: press flower in the rosin press.', fx: 'A solventless concentrate, which sells well above flower per gram.' });
  rec({ id: 'cannoil', name: 'Infused oil', grp: 'Flower products', unit: 'mL', eq: [['infuser']], in: flower, y: 10, extra: 0.01, hrs: 3, shelf: 180, mult: 1.35, game: 1,
    how: 'Game mechanic: run flower through the infusion machine with oil.', fx: S => /^hemp/.test(S.id) ? 'Sold as CBD oil where hemp products are legal.' : 'Sold to licensed edible makers.' });
  rec({ id: 'gummies', name: 'Infused fruit gummies', grp: 'Flower products', unit: 'pcs', eq: [['infuser'], ['stove']], in: it => isProd(it, 'cannoil'), in2: { fit: it => isRaw(it, 'fruit') || isProd(it, 'jam', 'juice'), r: 4, label: 'fruit, jam or juice' }, y: 2, extra: 0.04, hrs: 4, shelf: 180, mult: 1.6, game: 1,
    how: 'Game mechanic: combine infused oil with fruit and set into gummies.', fx: 'A combination product: fruit adds value on top of the oil.' });
  rec({ id: 'preroll', name: 'Pre-rolls', grp: 'Flower products', unit: 'pcs', eq: [['preroll']], in: flower, y: 1, extra: 0.15, hrs: 1, shelf: 180, mult: 1.25, game: 1,
    how: 'Game mechanic: the cone filler packs 1 g pre-rolls.', fx: 'Convenience sells: a small premium over loose flower.' });

  /* ---------- stock ---------- */
  function newItem(G, o) {
    G.stockUid = (G.stockUid || 0) + 1;
    return Object.assign({ u: G.stockUid, made: G.hour, q: 0.7 }, o);
  }
  function addRaw(G, S, grams, q) {
    if (grams <= 0) return null;
    G.stock = G.stock || [];
    const it = newItem(G, { sp: S.id, name: S.yield.label + (S.yield.label.toLowerCase().includes(shortSp(S).toLowerCase()) ? '' : ' · ' + shortSp(S)), src: S.name, prod: null, unit: 'g', g: grams, q, shelf: rawShelf(S), price: S.yield.price, dry: tagsOf(S).has('dry') ? 1 : 0, tags: [...tagsOf(S)] });
    G.stock.push(it); return it;
  }
  const shortSp = S => S.name.replace(/\s*\(.*\)/, '');
  // freshness 1 until half the shelf life, then falls to 0.3 at the end; 0 means spoiled
  function fresh(G, it) {
    const sh = it.shelf * (it.dry && G.procEq && G.procEq.sealer ? 2 : 1), age = (G.hour - it.made) / H;
    if (age >= sh) return 0;
    return age < sh * 0.5 ? 1 : 1 - (age - sh * 0.5) / (sh * 0.5) * 0.7;
  }
  // daily market swings, different for each kind of product
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 1000) / 1000; }
  function marketKey(it) { return it.prod || (it.tags.find(t => t !== 'dry' && t !== 'aromatic') || 'produce'); }
  // a living market: each product has its own slow trend, weekly swing and noise, plus a dip when you flood it.
  // Values are deterministic per day, so history can be drawn for any past day without storing it.
  function noise(k, d) { const i = Math.floor(d), f = d - i, a = hash(k + 'n' + i) - 0.5, b = hash(k + 'n' + (i + 1)) - 0.5, t = f * f * (3 - 2 * f); return a + (b - a) * t; }
  function press(G, k, d) { const p = (G.press || {})[k]; if (!p) return 0; return d < p[1] ? 0 : p[0] * Math.pow(0.88, d - p[1]); }
  function marketAt(G, k, d) {
    const a = hash(k) * 6.28, b = hash(k + 'b') * 6.28, c = hash(k + 'c') * 6.28;
    const base = 1 + 0.12 * Math.sin(d * 6.283 / 23 + a) + 0.06 * Math.sin(d * 6.283 / 7 + b) + 0.08 * Math.sin(d * 6.283 / 61 + c) + 0.05 * noise(k, d);
    return Math.max(0.4, base * evMul(G, k, d) / (1 + 0.35 * press(G, k, d)));
  }
  /* market news: now and then a shortage, a craze or a glut moves one product hard for a few days.
     Events are stored with their dates, so price history stays the same when you look back. */
  const NEWS_UP = [['Shortage: storms up north cut the {n} harvest', 1.35], ['Restaurant week: chefs are buying {n}', 1.25], ['A food video made {n} go viral', 1.4], ['Festival season: stalls want {n}', 1.3], ['A hotel chain wants local {n}', 1.22]];
  const NEWS_DN = [['Glut: big farms flooded the market with {n}', 0.72], ['A cheap import shipment of {n} landed', 0.8], ['Slow week: {n} buyers are holding off', 0.86]];
  function evMul(G, k, d) {
    const L = G.mkt && G.mkt.ev; if (!L || !L.length) return 1; let m = 1;
    for (const e of L) if (e.k === k && d > e.a - 1 && d < e.b + 1) { const f = d < e.a ? d - (e.a - 1) : d > e.b ? e.b + 1 - d : 1; m *= 1 + (e.mul - 1) * clamp(f, 0, 1); }
    return m;
  }
  function news(G, d) { d = d == null ? G.hour / H : d; return ((G.mkt && G.mkt.ev) || []).filter(e => d >= e.a - 1 && d < e.b + 1); }
  function newsTick(G) {
    if (G.hour % H !== 7) return null; const d = Math.floor(G.hour / H), M = G.mkt || (G.mkt = { ev: [], next: d + 3, n: 0 });
    M.ev = M.ev.filter(e => e.b > d - 120); // keep four months of history for the charts
    if (d < M.next) return null;
    const ks = keysInPlay(G).filter(k => k !== 'cannabis' && !M.ev.some(e => e.k === k && e.b >= d)); if (!ks.length) return null;
    const k = ks[Math.floor(Math.random() * ks.length)], up = Math.random() < 0.62, T = (up ? NEWS_UP : NEWS_DN)[Math.floor(Math.random() * (up ? NEWS_UP : NEWS_DN).length)];
    const len = 4 + Math.floor(Math.random() * 6), e = { id: ++M.n, k, mul: T[1] * (0.95 + Math.random() * 0.1), a: d + 1, b: d + len, txt: T[0].replace('{n}', keyInfo(k)[0].toLowerCase()) };
    M.ev.push(e); M.next = d + 4 + Math.floor(Math.random() * 5);
    return e;
  }
  function market(G, it) { return marketAt(G, marketKey(it), G.hour / H); }
  function hist(G, k, n, step) { const d1 = G.hour / H; step = step || 1; return Array.from({ length: n }, (_, i) => marketAt(G, k, d1 - (n - 1 - i) * step)); }
  const KEY_NAME = { cannabis: ['Cannabis flower', 'CNB'], hemp: ['Hemp flower', 'HMP'], hops: ['Hops', 'HOP'], tobacco: ['Tobacco leaf', 'TBC'], pepper: ['Peppers', 'PEP'], chili: ['Chillies', 'CHL'], sweetpep: ['Sweet peppers', 'SWP'], tomato: ['Tomatoes', 'TOM'], pumpkin: ['Pumpkins & squash', 'PMK'], corn: ['Dry corn', 'CRN'], sweetcorn: ['Sweetcorn', 'SWC'], popcorn: ['Popcorn', 'POP'], cuke: ['Cucumbers', 'CUK'], veg: ['Vegetables', 'VEG'], greens: ['Salad greens', 'GRN'], micro: ['Microgreens', 'MCR'], herb: ['Fresh herbs', 'HRB'], mint: ['Mint', 'MNT'], flowerherb: ['Herbal flowers', 'FLH'], root: ['Root veg', 'ROT'], allium: ['Onions & garlic', 'ALM'], garlic: ['Garlic', 'GRL'], spiceroot: ['Ginger & turmeric', 'SPR'], medroot: ['Medicinal roots', 'MDR'], fruit: ['Fruit', 'FRT'], citrus: ['Citrus', 'CIT'], durian: ['Durian', 'DUR'], coffee: ['Coffee', 'COF'], cacao: ['Cacao', 'CAC'], vanilla: ['Vanilla', 'VAN'], tea: ['Tea', 'TEA'], tealeaf: ['Herbal tea leaf', 'HTL'], produce: ['Produce', 'PRD'], blend: ['Your blends', 'BLD'] };
  function keyInfo(k) { const r = R.find(x => x.id === k); if (r) { const w = r.name.replace(/[^A-Za-z ]/g, '').split(' ').filter(Boolean); return [r.name, (w.length > 1 ? w.slice(0, 3).map(x => x[0]).join('') : w[0].slice(0, 3)).toUpperCase()]; } return KEY_NAME[k] || [k, k.slice(0, 3).toUpperCase()]; }
  function keyOfSp(S) { return [...tagsOf(S)].find(x => x !== 'dry' && x !== 'aromatic' && x !== 'nopro') || 'produce'; }
  function keysInPlay(G) {
    const ks = new Set((G.stock || []).map(marketKey));
    for (const o of G.orders || []) { const S = o.sp && window.SIM && SIM.species(o.sp); if (S) ks.add(keyOfSp(S)); }
    for (const w of [G].concat(G.garden ? [G.garden] : [])) for (const p of w.plants || []) ks.add(keyOfSp(SIM.species(p.sp)));
    for (const k of ['tomato', 'chili', 'herb', 'greens', 'fruit', 'pepper']) if (ks.size < 8) ks.add(k);
    ks.delete('nopro'); return [...ks];
  }
  function unitValue(G, it) {
    const seal = (it.dry && G.procEq && G.procEq.sealer && it.prod ? 1.1 : 1) * (it.tasted ? 1.03 : 1); // tasting notes on the label sell a little better
    return it.price * (0.4 + 0.9 * it.q) * fresh(G, it) * market(G, it) * seal;
  }
  function value(G, it, amt) { return unitValue(G, it) * (amt == null ? it.g : amt); }
  // no open market for anything made from cannabis (hemp stays legal): it goes to patients and the clinic (clinic.js)
  const clinicOnly = it => !!(it && it.sp && window.SIM && /cannabis/i.test((SIM.species(it.sp) || {}).category || ''));
  function sell(G, u, amt) {
    const it = (G.stock || []).find(x => x.u === u); if (!it) return 0;
    if (clinicOnly(it)) return 0;
    amt = amt == null ? it.g : Math.min(it.g, amt);
    const v = value(G, it, amt);
    { const k = marketKey(it), d = G.hour / H; G.press = G.press || {}; G.press[k] = [press(G, k, d) + v / 3000, d]; } // selling a lot at once pushes the price down for a while (v0.77: game prices are higher, so it takes more)
    G.money += v; G.earned = (G.earned || 0) + v; G.sold = (G.sold || 0) + v;
    it.g -= amt; if (it.g <= 0.01) G.stock = G.stock.filter(x => x !== it);
    return v;
  }

  /* ---------- recipes in play ---------- */
  const recipe = id => R.find(r => r.id === id);
  const owned = (G, id) => !!(G.procEq && G.procEq[id]);
  // v0.83: some gear stacks (more jar sets cure more lots at once). procEq[id] is true (one) or a count.
  const count = (G, id) => { const v = G.procEq && G.procEq[id]; return v === true ? 1 : +v || 0; };
  const using = (G, id) => (G.batches || []).filter(b => b.eq.includes(id)).length;
  const free = (G, id) => count(G, id) - using(G, id);
  function eqFor(G, r) { // the owned item used from each group (a free one first), or null for a missing group
    return r.eq.map(grp => grp.find(id => owned(G, id) && free(G, id) > 0) || grp.find(id => owned(G, id)) || null);
  }
  const busy = (G, id) => free(G, id) <= 0;
  /* ---------- wine, beer, spirits, kombucha, sauces, plant extracts ---------- */
  rec({ id: 'fruitwine', name: 'Fruit wine', grp: 'Wine, beer & spirits', unit: 'mL', eq: [['winekit']], in: it => isRaw(it, 'fruit') && !it.tags.includes('citrus'), y: 0.65, extra: 0.0015, hrs: 30 * H, shelf: 1095, mult: 1.8, floor: 0.012,
    how: 'Crushed fruit, sugar and wine yeast ferment under an airlock for 2–3 weeks, then the wine is racked off the sediment and aged.', fx: 'About 11–13% alcohol. Strawberry, mango and passion fruit make the most aromatic wines.' });
  rec({ id: 'citruswine', name: 'Citrus liqueur', grp: 'Wine, beer & spirits', unit: 'mL', eq: [['tincture']], in: it => isRaw(it, 'citrus'), y: 2.2, extra: 0.02, hrs: 21 * H, shelf: 1825, mult: 1.6, floor: 0.03,
    how: 'Zest steeped in neutral spirit for a few weeks, then sweetened with syrup (limoncello-style).', fx: 'Bright, sweet and strong. Yuzu and calamansi make prized versions.' });
  rec({ id: 'ale', name: 'Hoppy pale ale', grp: 'Wine, beer & spirits', unit: 'mL', eq: [['brewkit']], in: it => isRaw(it, 'hops') || isProd(it, 'cured') && /hop/i.test(it.src || ''), y: 220, extra: 0.22, hrs: 18 * H, shelf: 180, mult: 1.3, floor: 0.007,
    how: 'Malt is mashed and boiled; your hops go in for bitterness and again at the end for aroma. The wort is chilled, fermented for two weeks and bottle-conditioned.', fx: 'About 5% alcohol. Fresh homegrown hops give a juicier aroma than old pellets.' });
  rec({ id: 'kombucha', name: 'Kombucha', grp: 'Wine, beer & spirits', unit: 'mL', eq: [['kombuchakit']], in: it => isRaw(it, 'tea', 'tealeaf') || isProd(it, 'tea'), y: 45, extra: 0.03, hrs: 10 * H, shelf: 60, mult: 1.4, floor: 0.006,
    how: 'Sweet tea is fermented by a culture of yeast and bacteria for 7–12 days, then bottled.', fx: 'Tangy and lightly fizzy, with a trace of alcohol (under 0.5%).' });
  rec({ id: 'brandy', name: 'Fruit brandy', grp: 'Wine, beer & spirits', unit: 'mL', eq: [['spiritstill']], in: it => isProd(it, 'fruitwine'), y: 0.16, hrs: 8, shelf: 3650, mult: 2.4, floor: 0.06, q: 1.02,
    how: 'Game mechanic: wine is run through the pot still and the cuts decide what makes it into the bottle.', fx: 'A clear, fragrant spirit that carries the fruit. Ages well.' });
  rec({ id: 'botanical', name: 'Botanical spirit (gin-style)', grp: 'Wine, beer & spirits', unit: 'mL', eq: [['spiritstill']], in: it => isRaw(it, 'aromatic', 'citrus', 'spiceroot') || isProd(it, 'dryherb'), y: 6, extra: 0.04, hrs: 6, shelf: 3650, mult: 1.8, floor: 0.05,
    how: 'Game mechanic: your herbs flavour a neutral spirit in the still. Your cuts set how clean it tastes.', fx: 'Juniper is traditional, but basil, lemongrass, yuzu and rosemary make signature gins.' });
  rec({ id: 'chilivodka', name: 'Chili-infused vodka', grp: 'Wine, beer & spirits', unit: 'mL', eq: [['tincture']], in: it => isRaw(it, 'chili') || isProd(it, 'drychili'), y: 8, extra: 0.03, hrs: 4 * H, shelf: 1825, mult: 1.4, floor: 0.03,
    how: 'Chilies steep in vodka for a few days and are strained out once the heat is right.', fx: 'Hotter chilies need hours, not days. Great in a Bloody Mary.' });
  rec({ id: 'herbliqueur', name: 'Herbal liqueur', grp: 'Wine, beer & spirits', unit: 'mL', eq: [['tincture']], in: it => isRaw(it, 'herb', 'mint', 'flowerherb'), y: 3, extra: 0.035, hrs: 21 * H, shelf: 1825, mult: 1.6, floor: 0.035,
    how: 'Herbs macerate in spirit, then the liquid is sweetened and rested.', fx: 'Mint, lemon balm and chamomile liqueurs are classic digestifs.' });
  rec({ id: 'caffeine', name: 'Caffeine crystals', grp: 'Plant extracts', eq: [['extractor']], in: it => isRaw(it, 'coffee', 'tea') || isProd(it, 'greencoffee', 'roastcoffee'), y: 0.015, extra: 0.02, hrs: 6, shelf: 1825, mult: 2.5, floor: 0.6, game: 1,
    how: 'Game mechanic: the extraction rig separates caffeine from the beans or leaves as fine white crystals.', fx: 'Sold to drinks makers. Coffee is about 1–2% caffeine, tea leaf 2–4%.' });
  rec({ id: 'capsaicin', name: 'Capsaicin extract', grp: 'Plant extracts', eq: [['extractor']], in: it => isRaw(it, 'chili') || isProd(it, 'drychili'), y: 0.03, extra: 0.02, hrs: 6, shelf: 1825, mult: 2.5, floor: 0.5, game: 1,
    how: 'Game mechanic: the rig pulls the heat compounds out of the pods as a dark red oleoresin.', fx: 'Used in hot sauces and pain-relief creams. Hotter peppers yield far more.' });
  rec({ id: 'menthol', name: 'Menthol crystals', grp: 'Plant extracts', eq: [['extractor']], in: it => isRaw(it, 'mint') || isProd(it, 'dryherb') && /mint/i.test(it.src || ''), y: 0.008, extra: 0.02, hrs: 6, shelf: 1825, mult: 3, floor: 0.4, game: 1,
    how: 'Game mechanic: the rig draws menthol from the mint and it crystallises as it cools.', fx: 'Peppermint is richest in menthol. Used in balms, sweets and cosmetics.' });
  rec({ id: 'vanillaext', name: 'Vanilla extract', grp: 'Plant extracts', unit: 'mL', eq: [['tincture']], in: it => isProd(it, 'vanilla'), y: 8, extra: 0.03, hrs: 60 * H, shelf: 1825, mult: 1.5, floor: 0.06,
    how: 'Split cured pods steep in spirit for a couple of months.', fx: 'Pure extract sells for many times the price of imitation vanilla.' });
  rec({ id: 'hash', name: 'Pressed hash', grp: 'Flower products', eq: [['rosinpress']], in: it => isProd(it, 'kief'), y: 0.95, hrs: 1, shelf: 730, mult: 1.25, game: 1,
    how: 'Game mechanic: kief is pressed into dense blocks.', fx: 'Keeps longer than loose kief and sells a little higher.' });

  function capFor(G, r) { const ids = eqFor(G, r).filter(Boolean); return ids.length ? Math.min(...ids.map(id => eq(id).cap || 99999)) : 0; }
  function yieldOf(r, S) { return typeof r.y === 'function' ? r.y(S) : r.y; }
  function priceOf(r, S, srcPrice) {
    if (r.pf) return r.pf(S, srcPrice, yieldOf(r, S));
    return Math.max(srcPrice / yieldOf(r, S) * r.mult, r.floor);
  }
  const txt = (v, S) => typeof v === 'function' ? v(S) : v;
  function inputs(G, r) { return (G.stock || []).filter(it => fresh(G, it) > 0 && r.in(it)); }
  function inputs2(G, r) { return r.in2 ? (G.stock || []).filter(it => fresh(G, it) > 0 && r.in2.fit(it)) : []; }
  /* v1.21: identical lots stack. Lots of the same item (same plant, product, name and pheno) pool into one batch;
     the oldest (least fresh) are used first, and quality, freshness and price blend by weight, so pooling never
     raises quality above the lots that go in. */
  const stackKey = it => [it.sp, it.prod || '', it.unit, it.name, it.phName || '', it.street ? 1 : 0, it.pre ? 1 : 0, it.from || ''].join('|');
  function stacks(G, list, u) { // identical lots grouped, least fresh first; with u, the stack holding that lot
    const m = new Map();
    for (const it of list) { const k = stackKey(it); let s = m.get(k); if (!s) m.set(k, s = { k, lots: [], g: 0 }); s.lots.push(it); s.g += it.g; }
    const ss = [...m.values()].map(s => { s.lots.sort((a, b) => fresh(G, a) - fresh(G, b) || a.made - b.made); s.u = s.lots[0].u; s.name = s.lots[0].name; s.unit = s.lots[0].unit; return s; });
    return u == null ? ss : ss.find(s => s.lots.some(i => i.u === +u)) || null;
  }
  function draw(lots, grams) { // take grams from the lots in order
    const parts = []; let left = grams;
    for (const it of lots) { if (left <= 1e-9) break; const g = Math.min(it.g, left); if (g > 0) { parts.push([it, g]); left -= g; } }
    return parts;
  }
  // preview a batch: main item (or a stack of identical lots), grams of it, optional second item
  function plan(G, r, it, grams, it2) {
    const lots = Array.isArray(it) ? it : [it]; if (!lots.length) return null;
    const S = SIM.species(lots[0].sp), y = yieldOf(r, S), tot = lots.reduce((a, i) => a + i.g, 0);
    let g1 = Math.min(grams, tot), g2 = 0;
    if (r.in2) { if (!it2) return null; g2 = Math.min(it2.g, g1 * r.in2.r); g1 = Math.min(g1, g2 / r.in2.r); }
    const parts = draw(lots, g1), pg = parts.reduce((a, p) => a + p[1], 0);
    const wavg = f => pg > 0 ? parts.reduce((a, [i, g]) => a + f(i) * g, 0) / pg : f(lots[0]);
    const qIn = wavg(i => i.q * fresh(G, i) ** 0.5), q2 = it2 ? it2.q * fresh(G, it2) ** 0.5 : qIn;
    const ids0 = eqFor(G, r), tierQ = (ids0.some(id => id && eq(id).tier === 'Pro') ? 1.04 : 1) * (r.cure && owned(G, 'humipacks') ? 1.04 : 1) * (r.cure && ids0.includes('curebags') ? 0.98 : 1);
    const q = clamp((r.in2 ? (qIn * 0.6 + q2 * 0.4) : qIn) * (r.q || 1) * tierQ, 0, 1);
    const srcPrice = wavg(i => i.price) + (it2 ? it2.price * r.in2.r : 0);
    const out = g1 * y, price = priceOf(r, S, srcPrice), cost = g1 * r.extra;
    const valueIn = parts.reduce((a, [i, g]) => a + value(G, i, g), 0) + (it2 ? value(G, it2, g2) : 0);
    return { g1, g2, out, price, q, cost, hours: r.hrs, valueOut: price * (0.4 + 0.9 * q) * out, valueIn, hydro: r.hydrosol ? g1 * 1 : 0, parts, lots: parts.length };
  }
  // u is one stock id or a list of ids of identical lots (a stack)
  function start(G, rid, u, grams, u2, score) {
    const us = Array.isArray(u) ? u : [u], r = recipe(rid), it2 = u2 != null ? (G.stock || []).find(x => x.u === u2) : null;
    const lots = us.map(id => (G.stock || []).find(x => x.u === +id)).filter(Boolean), it = lots[0];
    if (!r || !it) return 'Nothing to process.';
    const ids = eqFor(G, r);
    if (ids.some(x => !x)) return 'You need the equipment first.';
    const b0 = ids.find(id => busy(G, id)); if (b0) return `The ${eq(b0).name.toLowerCase()} is busy with another batch.`;
    const cap = capFor(G, r); grams = Math.min(grams, cap || grams);
    const P = plan(G, r, lots, grams, it2); if (!P || P.g1 <= 0) return 'Not enough to make a batch.';
    if (score != null && window.MINI) { P.q = clamp(P.q * MINI.qualMul(score), 0, 1); P.out *= 0.97 + 0.06 * score; }
    if (G.money < P.cost) return `You need $${Math.ceil(P.cost)} for ingredients.`;
    const S = SIM.species(it.sp), main = P.parts.reduce((a, p) => p[1] > a[1] ? p : a, P.parts[0])[0]; // aroma and scent come from the biggest lot
    G.money -= P.cost; G.spent = (G.spent || 0) + P.cost;
    for (const [lot, g] of P.parts) { lot.g -= g; if (r.keep) lot.g += g * r.keep; } // sifted flower goes back
    if (it2) it2.g -= P.g2;
    G.stock = G.stock.filter(x => x.g > 0.01);
    const pid = r.as || r.id, pname = r.as ? recipe(r.as).name : r.name;
    const outs = [{ aroma: main.aroma || null, scent: main.scent || null, run: score == null ? null : Math.round(score * 100), from: it.prod || null, sp: S.id, src: S.name, prod: pid, name: pname + ' · ' + shortSp(S) + (it2 ? ' + ' + shortSp(SIM.species(it2.sp)) : ''), unit: r.unit, g: P.out, q: P.q, shelf: r.shelf, price: P.price, dry: r.dry || 0, tags: [pid], game: r.game || 0 }];
    if (P.hydro) outs.push({ sp: S.id, src: S.name, prod: 'hydrosol', name: 'Hydrosol · ' + shortSp(S), unit: 'mL', g: P.hydro, q: P.q, shelf: 365, price: 0.012, tags: ['hydrosol'] });
    G.batches = G.batches || [];
    G.batches.push({ id: (G.stockUid = (G.stockUid || 0) + 1), rid: r.id, name: r.name, eq: ids, start: G.hour, done: G.hour + Math.max(1, r.hrs), outs, g1: P.g1, from: it.name, lots: P.parts.length, score: score == null ? null : Math.round(score * 100) });
    return null;
  }
  function tick(G) {
    if (G.batches && G.batches.length) {
      const done = G.batches.filter(b => G.hour >= b.done);
      for (const b of done) {
        G.stock = G.stock || [];
        for (const o of b.outs) G.stock.push(newItem(G, o));
        G.batches = G.batches.filter(x => x !== b);
        G.log.unshift({ h: G.hour, text: `${b.name} ready: ${b.outs.map(o => `${o.unit === 'jars' ? Math.round(o.g) : o.g < 10 ? o.g.toFixed(1) : Math.round(o.g)} ${o.unit} ${o.name.split(' · ')[0].toLowerCase()}`).join(' and ')}. It's in your store.`, level: 'good' });
        G.made = (G.made || 0) + 1;
      }
    }
    if (G.hour % H === 0 && G.stock && G.stock.length) {
      const gone = G.stock.filter(it => fresh(G, it) <= 0);
      if (gone.length) { G.stock = G.stock.filter(it => !gone.includes(it)); G.log.unshift({ h: G.hour, text: `Spoiled and thrown out: ${gone.map(i => i.name.split(' · ')[0].toLowerCase()).join(', ')}. Sell or process fresh produce sooner.`, level: 'warn' }); }
    }
  }
  function buyEq(G, id) {
    const e = eq(id), n = count(G, id); if (!e || n >= (e.stack || 1) || G.money < e.cost) return false;
    G.money -= e.cost; G.spent = (G.spent || 0) + e.cost; (G.procEq = G.procEq || {})[id] = n ? n + 1 : true; return true;
  }
  // v0.83: start as many batches as free machines allow, using every input that fits (cure all flower at once)
  function startAll(G, rid, score) {
    const r = recipe(rid); if (!r) return { n: 0, g: 0, err: 'Nothing to process.' };
    let n = 0, g = 0, err = null;
    for (let guard = 0; guard < 40; guard++) {
      const ids = eqFor(G, r); if (ids.some(x => !x)) { err = 'You need the equipment first.'; break; }
      if (ids.some(id => busy(G, id))) break;
      const it = inputs(G, r).sort((a, b) => b.q - a.q)[0]; if (!it) break;
      const before = it.g, e = start(G, rid, it.u, it.g, null, score); if (e) { err = e; break; }
      n++; g += before - ((G.stock || []).includes(it) ? it.g : 0);
    }
    const left = inputs(G, r).reduce((a, i) => a + i.g, 0);
    return { n, g, left, err: n ? null : err || 'Nothing to process.' };
  }
  // what is left to do for a recipe: grams waiting and free machines
  function bulkInfo(G, r) {
    const ins = inputs(G, r), grams = ins.reduce((a, i) => a + i.g, 0), lots = ins.length;
    const slots = r.eq.length === 1 ? r.eq[0].reduce((a, id) => a + Math.max(0, free(G, id)), 0) : 0;
    const capAll = r.eq.length === 1 ? r.eq[0].reduce((a, id) => a + Math.max(0, free(G, id)) * (eq(id).cap || 0), 0) : 0;
    return { grams, lots, slots, capAll };
  }


  /* ---------- v0.83 tasting: try a little of anything you made and get an honest evaluation ----------
     Game-level descriptions only: flavour, aroma, smoothness and a strength feel, never doses or real effects. */
  const DRINK = /fruitwine|citruswine|ale|kombucha|juice|brandy|botanical|tea|sleeptea|digesttea|goldenblend|premtea|roastcoffee|tincture/;
  const SMELL = /^(eo|hydrosol|salve|aloegel)$/;
  function tasteMode(it) {
    if (it.street || it.pre || it.prod === 'blend') return null; // blends are tried by people, on the blend bench
    const t = it.tags || [], p = it.prod || '';
    if (SMELL.test(p)) return { v: 'smell', verb: p === 'salve' || p === 'aloegel' ? 'Rub a little on your hand' : 'Smell it', use: p === 'eo' ? 0.2 : p === 'hydrosol' ? 5 : 1 };
    if (/^(cured|kief|rosin|preroll)$/.test(p) || (!p && t.some(x => /cannabis|hemp|tobacco/.test(x)))) return { v: 'smoke', verb: 'Smoke a little', use: p === 'preroll' ? 1 : p === 'rosin' || p === 'kief' ? 0.1 : 0.5 };
    if (!p && t.includes('hops')) return { v: 'smell', verb: 'Rub and smell a cone', use: 1 };
    if (DRINK.test(p)) return { v: 'drink', verb: p === 'tincture' ? 'Taste a few drops' : /tea|golden/.test(p) ? 'Brew a cup' : 'Taste a glass', use: it.unit === 'mL' ? (p === 'tincture' ? 1 : 50) : 3 };
    return { v: 'eat', verb: 'Taste some', use: it.unit === 'pcs' ? 1 : it.dry ? 5 : 30 };
  }
  function taste(G, u) {
    const it = (G.stock || []).find(x => x.u === u); if (!it) return 'It is gone.';
    const m = tasteMode(it); if (!m) return 'Back-room goods are for contacts, not for testing on yourself.';
    const use = Math.min(it.g, m.use), S = window.SIM && SIM.species(it.sp), fr = fresh(G, it), q = it.q;
    const p = it.prod || '', run = it.run, cured = p === 'cured' || it.from === 'cured', canna = (it.tags || []).some(x => /cannabis|hemp|tobacco/.test(x)) || (S && /Cannabis/.test(S.category));
    const jit = k => (hash(it.u + k) - 0.5) * 0.8; // the same lot always tastes the same
    const sc = v => Math.round(clamp(v, 1, 10) * 10) / 10;
    const base = 2 + q * 7.4;
    const flav = sc(base * (0.55 + 0.45 * fr) + (cured ? 0.6 : 0) + (run != null ? (run - 50) / 60 : 0) + jit('f'));
    const arom = sc(base * (0.5 + 0.5 * fr) + (it.aroma ? 0.5 : 0) + (it.rare ? 0.8 : 0) + (it.scent && it.scent.ls != null ? (it.scent.ls - 0.5) * 2 : 0) + jit('a'));
    const smooth = sc(base + (m.v === 'smoke' ? (cured ? 1.2 : -1.6) : 0) + (run != null ? (run - 50) / 40 : 0) + jit('s'));
    const strength = m.v === 'smoke' || /brandy|botanical|tincture|eo|rosin|kief/.test(p) ? sc(3 + q * 6 + (/rosin|kief|eo/.test(p) ? 1.5 : 0) + jit('p')) : null;
    const parts = [['Flavour', flav], ['Aroma', arom], [m.v === 'smoke' ? 'Smoothness' : m.v === 'smell' ? 'Purity' : 'Texture', smooth]].concat(strength != null ? [['Strength', strength]] : []);
    const overall = sc(parts.reduce((a, x) => a + x[1], 0) / parts.length + (it.rare ? 0.3 : 0));
    const notes = [];
    const what = (it.name || '').split(' · ')[0].toLowerCase();
    const scN = it.scent && window.SCENT ? SCENT.tasting(it.scent, m.v, cured, it.u) : [];
    if (!scN.length && it.aroma) notes.push(`${m.v === 'smoke' || m.v === 'smell' ? 'Nose' : 'Comes through'}: ${it.aroma}.`);
    if (it.phName) notes.push(`From your ${it.phName}: you can taste why it stood out.`);
    if (m.v === 'smoke') notes.push(cured ? 'Smooth, even burn with clean white ash. The cure did its job.' : 'A little harsh on the throat and grassy. A slow cure in jars would smooth it out and lift the aroma.');
    if (m.v === 'smoke' && strength != null) notes.push(strength >= 8 ? 'Strong: it creeps up after a few minutes and stays.' : strength >= 6 ? 'Solid, pleasant strength.' : 'Mild and easy.');
    if (m.v === 'drink' && /fruitwine|brandy|ale/.test(p)) notes.push(flav >= 7.5 ? 'Clean and balanced, no off-flavours.' : 'A hint of off-flavour: a better run next time would clean it up.');
    if (m.v === 'eat' && /hotsauce|fruithot|drychili/.test(p)) notes.push(S && S.traits && S.traits.shu > 300000 ? 'Brutal heat that builds for minutes. Chilli-heads will love it.' : S && S.traits && S.traits.shu > 50000 ? 'Proper heat, with fruit behind it.' : 'Friendly heat, lots of flavour.');
    if (fr < 0.6) notes.push('Past its best: the flavour is going flat. Sell or use it soon.');
    else if (fr >= 0.99 && !it.dry) notes.push('Fresh and bright.');
    if (run != null) notes.push(run >= 80 ? `Your ${run}% run shows: clean and well made.` : run < 45 ? `The rough run (${run}%) shows a little. Practice the mini-game for better batches.` : `A decent run (${run}%).`);
    if (q < 0.5) notes.push('The raw crop was weak, and it carries through. Better grows make better products.');
    const tier = overall >= 8.5 ? 'Outstanding' : overall >= 7.2 ? 'Excellent' : overall >= 6 ? 'Good' : overall >= 4.5 ? 'Fair' : 'Poor';
    const first = !it.tasted;
    it.g -= use; it.tasted = { o: overall, h: G.hour }; if (it.g <= 0.01) G.stock = G.stock.filter(x => x !== it);
    const rec = { h: G.hour, name: it.name, verb: m.verb, mode: m.v, use, unit: it.unit, parts, overall, tier, notes, first, what, scent: it.scent || null, sn: scN };
    (G.tastings = G.tastings || []).unshift({ h: G.hour, name: it.name, o: overall }); G.tastings.length = Math.min(G.tastings.length, 40);
    return rec;
  }
  window.PROC = { news, newsTick, evMul, clinicOnly, keyOfSp, marketKey, marketAt, hist, keyInfo, keysInPlay, EQ, eq, lvlFor, R, recipe, tagsOf, addRaw, fresh, market, unitValue, value, sell, eqFor, busy, capFor, inputs, inputs2, stacks, stackKey, plan, start, startAll, bulkInfo, taste, tasteMode, count, free, tick, buyEq, owned, txt, yieldOf, rawShelf };
})();

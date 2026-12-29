/* Extended plant library: templates for each crop family plus cultivar rows.
 * A cultivar inherits everything from its template and overrides only what
 * differs (timing, size, yield, fruit look, chemistry). Add a row to add a plant.
 * Environment numbers are typical controlled-environment ranges; cultivars vary. */
(function () {
  const E = (temp, night, rh, vpd, ppfd, ec, npk) => ({ temp, night, rh, vpd, ppfd, ec, npk: { n: npk[0], p: npk[1], k: npk[2], ca: npk[3] } });
  const clone = o => o === undefined ? undefined : JSON.parse(JSON.stringify(o));
  const isObj = o => o && typeof o === 'object' && !Array.isArray(o);
  function merge(a, b) { for (const k in b) { if (isObj(b[k]) && isObj(a[k])) merge(a[k], b[k]); else a[k] = clone(b[k]); } return a; }
  const T = {};
  const base = id => T[id] || PLANTS.find(p => p.id === id);
  const slug = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  // varieties renamed away from other companies' trademarks keep their old ids, so saves still load
  const KEEP_ID = {
    'cannabis_photo|Scout Biscuit': 'cannabis_photo_gsc_girl_scout_cookies', 'cannabis_photo|GG4': 'cannabis_photo_gorilla_glue_4',
    'cannabis_photo|Rainbow Zest': 'cannabis_photo_zkittlez', 'cannabis_photo|Chewy Fruit': 'cannabis_photo_runtz',
    'cannabis_photo|Silk Web': 'cannabis_photo_charlotte_s_web', 'cannabis_auto|GG4 Auto': 'cannabis_auto_gorilla_glue_auto',
    'cannabis_auto|Rainbow Zest Auto': 'cannabis_auto_zkittlez_auto', 'cannabis_auto|Silk Web Auto': 'cannabis_auto_cbd_charlotte_auto',
    'pepper_chinense|Carolina Stinger': 'pepper_chinense_carolina_reaper', 'pepper_chinense|Carolina Stinger (yellow)': 'pepper_chinense_carolina_reaper_yellow',
    'pepper_chinense|Chocolate Stinger': 'pepper_chinense_chocolate_reaper', 'pepper_chinense|Inferno X': 'pepper_chinense_pepper_x',
    'corn|Corn: Strawberry Popcorn': 'corn_corn_ruby_popcorn' // 'strawberry' in an id means the fruit
  };
  function add(tplId, name, over, cat) {
    const s = merge(clone(base(tplId)), over || {});
    s.id = s.id && over && over.id ? over.id : KEEP_ID[tplId + '|' + name] || slug(tplId + '_' + name);
    s.name = name; s.template = tplId;
    if (cat) s.category = cat;
    if (over && over.note) s.notes = [over.note].concat(base(tplId).notes || []);
    delete s.note;
    PLANTS.push(s);
    return s;
  }

  // categories for the original seven
  const cats = { cannabis_photo: 'Cannabis', cannabis_auto: 'Cannabis', tomato_cherry: 'Tomatoes', pepper_cayenne: 'Peppers', basil_genovese: 'Herbs', lettuce_butter: 'Leafy greens', strawberry_dn: 'Fruit' };
  PLANTS.forEach(p => { p.category = cats[p.id]; p.morph.fruit = p.morph.fruit || ({ tomato_cherry: { shape: 'round', size: 2.6, color: [206, 40, 28] }, pepper_cayenne: { shape: 'long', size: 12, color: [196, 24, 18] }, strawberry_dn: { shape: 'berry', size: 3, color: [200, 22, 34] } })[p.id]; });
  base('tomato_cherry').photo.pollination = 'buzz';
  base('pepper_cayenne').photo.pollination = 'self';
  base('strawberry_dn').photo.pollination = 'buzz';

  /* ================= templates ================= */
  T.hemp = merge(clone(base('cannabis_photo')), { latin: 'Cannabis sativa L. (hemp, <0.3% THC)', seedCost: 4, footprint: 0.6, yield: { label: 'Dried CBD flower', price: 1.6 }, growth: { heightA: 10, stretch: 2.2 }, photo: { flowerDays: 60 }, notes: ['Legally defined by THC under 0.3%. Grown for CBD flower, fibre or grain.', 'Tall and vigorous; stretches harder than drug-type cannabis.'] });

  T.pepper_chinense = merge(clone(base('pepper_cayenne')), {
    latin: 'Capsicum chinense', seedCost: 5,
    photo: { flowerAtNodes: 13, setDays: 24, ripenDays: 75 },
    stages: { seedling: { days: 30, temp: [23, 28, 33], night: 22 }, veg: { temp: [22, 28, 33], night: 21 }, flower: { temp: [22, 27, 32], night: 20 }, fruit: { temp: [22, 27, 32], night: 20 } },
    growth: { lue: 0.42, internodeHours: 90, heightA: 11.5 },
    yield: { label: 'Ripe superhots', price: 0.07 },
    morph: { fruit: { shape: 'lantern', size: 4.5, color: [236, 110, 20] } },
    notes: ['Needs heat: germinates slowly below 26 °C and sulks under 20 °C nights.', 'Long season; the hottest cultivars take 100–150 days from transplant to ripe fruit.']
  });
  T.pepper_baccatum = merge(clone(base('pepper_cayenne')), { latin: 'Capsicum baccatum', seedCost: 4, photo: { flowerAtNodes: 14, ripenDays: 80 }, growth: { heightA: 15 }, morph: { fruit: { shape: 'long', size: 10, color: [244, 180, 30] } }, notes: ['South American ají peppers: tall, fruity, citrusy. Long season.'] });
  T.pepper_pubescens = merge(clone(base('pepper_cayenne')), {
    latin: 'Capsicum pubescens', seedCost: 6, photo: { flowerAtNodes: 15, ripenDays: 85 },
    stages: { seedling: { temp: [17, 23, 29], night: 16 }, veg: { temp: [14, 21, 27], night: 13 }, flower: { temp: [14, 20, 26], night: 12 }, fruit: { temp: [14, 20, 26], night: 12 } },
    growth: { heightA: 16, internodeHours: 95 }, morph: { leafColor: [64, 112, 52], fruit: { shape: 'round', size: 5, color: [212, 30, 20] } },
    notes: ['Highland pepper: likes it cool (nights 10–14 °C). Hairy leaves, purple flowers, black seeds.', 'Flowers drop in heat above about 28 °C.']
  });
  T.pepper_frutescens = merge(clone(base('pepper_cayenne')), { latin: 'Capsicum frutescens', photo: { flowerAtNodes: 12, ripenDays: 60 }, morph: { fruit: { shape: 'long', size: 4, color: [214, 26, 18] } }, notes: ['Small upright pods held above the foliage.'] });

  T.tomato_det = merge(clone(base('tomato_cherry')), { latin: 'Solanum lycopersicum (determinate)', photo: { flowerAtNodes: 7, harvests: 1 }, growth: { maxNodes: 16, heightA: 10 }, training: ['pollinate', 'defoliate'], notes: ['Determinate: bushy, sets most fruit at once, then stops. Do not prune suckers; they carry the crop.'] });
  T.tomato_dwarf = merge(clone(base('tomato_cherry')), { latin: 'Solanum lycopersicum (dwarf)', footprint: 0.12, photo: { flowerAtNodes: 6, ripenDays: 40, harvests: 2 }, growth: { maxNodes: 11, heightA: 5.5, heightB: 0.35 }, training: ['pollinate'], notes: ['Dwarf: 15–30 cm tall, fits a small pot under modest light.'] });
  T.tomato_beef = merge(clone(base('tomato_cherry')), { latin: 'Solanum lycopersicum (large-fruited)', seedCost: 4, photo: { flowerAtNodes: 10, ripenDays: 55, setDays: 20 }, yield: { hi: 0.6, price: 0.008 }, morph: { fruit: { shape: 'round', size: 9 } }, risks: { ber: 1.3 }, notes: ['Big fruit = heavy calcium demand; the most blossom-end-rot-prone type.'] });

  T.eggplant = {
    id: 'eggplant', name: 'Eggplant', latin: 'Solanum melongena', family: 'Solanaceae', lifecycle: 'fruiting', category: 'Fruiting veg',
    photo: { flowerAtNodes: 10, setDays: 18, ripenDays: 30, pollination: 'buzz' }, seedCost: 3, footprint: 0.5,
    stages: { seedling: E([21, 26, 32], 20, [60, 75], [0.5, 0.9], [150, 250, 600], [0.8, 1.3], [1, 0.7, 1, 0.8]), veg: E([21, 27, 32], 20, [55, 70], [0.7, 1.1], [300, 550, 1000], [1.8, 2.6], [1.3, 0.6, 1.2, 1]), flower: E([21, 26, 31], 19, [55, 70], [0.8, 1.2], [400, 650, 1100], [2, 3], [0.9, 0.9, 1.7, 1.2]), fruit: E([21, 26, 31], 19, [55, 70], [0.8, 1.2], [400, 700, 1100], [2, 3], [0.8, 0.8, 1.9, 1.2]) },
    ph: { soil: [6.0, 6.8], coco: [5.8, 6.3], hydro: [5.8, 6.3] },
    growth: { lue: 0.5, isat: 950, sla: 0.03, heightA: 10, heightB: 0.4, stretch: 1, internodeHours: 85, maxNodes: 20 },
    yield: { part: 'fruit', label: 'Eggplants', hi: 0.55, unit: 'g fresh', fresh: 13, price: 0.006 },
    risks: { botrytis: 0.4, mildew: 0.5, tipburn: 0, ber: 0.4 }, training: ['top', 'pollinate', 'defoliate'],
    morph: { leaf: 'ovate', phyllo: 'alternate', leafColor: [70, 100, 60], flower: 'pod', branchiness: 0.8, fruit: { shape: 'oval', size: 18, color: [62, 22, 70] } },
    notes: ['Heat lover: growth crawls below 18 °C.', 'Purple star flowers; buzz or shake for good set.']
  };
  T.cucumber = {
    id: 'cucumber', name: 'Cucumber', latin: 'Cucumis sativus', family: 'Cucurbitaceae', lifecycle: 'fruiting', category: 'Fruiting veg',
    photo: { flowerAtNodes: 6, setDays: 6, ripenDays: 12, pollination: 'none', harvests: 6 }, seedCost: 2, footprint: 0.5,
    stages: { seedling: E([20, 25, 30], 20, [65, 80], [0.4, 0.8], [150, 250, 600], [1.0, 1.6], [1, 0.7, 1, 0.9]), veg: E([20, 25, 30], 19, [65, 80], [0.5, 0.9], [300, 500, 900], [1.7, 2.4], [1.3, 0.6, 1.2, 1.1]), flower: E([20, 25, 30], 19, [65, 80], [0.5, 1.0], [350, 600, 1000], [2, 2.6], [1, 0.7, 1.6, 1.2]), fruit: E([20, 25, 30], 19, [65, 80], [0.5, 1.0], [350, 650, 1000], [2, 2.8], [0.9, 0.7, 1.8, 1.2]) },
    ph: { soil: [6.0, 6.8], coco: [5.6, 6.2], hydro: [5.5, 6.0] },
    growth: { lue: 0.6, isat: 900, sla: 0.04, heightA: 14, heightB: 0.45, stretch: 1, internodeHours: 40, maxNodes: 30 },
    yield: { part: 'fruit', label: 'Cucumbers', hi: 0.6, unit: 'g fresh', fresh: 25, price: 0.004 },
    risks: { botrytis: 0.4, mildew: 1.2, tipburn: 0, ber: 0 }, training: ['sucker', 'defoliate'],
    morph: { leaf: 'lobed', phyllo: 'alternate', leafColor: [66, 128, 50], flower: 'pod', branchiness: 0.4, fruit: { shape: 'cuke', size: 20, color: [56, 110, 46], unripe: [90, 150, 60] } },
    notes: ['Greenhouse (parthenocarpic) types set fruit without pollination.', 'The classic powdery mildew magnet: keep air moving.', 'Very fast: first fruit about 50 days from seed.']
  };
  T.squash = merge(clone(T.cucumber), { latin: 'Cucurbita pepo', photo: { flowerAtNodes: 7, setDays: 5, ripenDays: 8, pollination: 'insect', harvests: 5 }, footprint: 0.8, growth: { heightA: 9, heightB: 0.36, maxNodes: 20 }, yield: { label: 'Zucchini', fresh: 22, price: 0.004 }, training: ['pollinate', 'defoliate'], morph: { branchiness: 0.1, fruit: { shape: 'cuke', size: 22, color: [44, 84, 40] } }, notes: ['Separate male and female flowers; indoors you must hand-pollinate.', 'Huge leaves; one plant fills a 1 m² footprint.'] });
  T.melon = merge(clone(T.cucumber), { latin: 'Cucumis melo', photo: { flowerAtNodes: 9, setDays: 8, ripenDays: 40, pollination: 'insect', harvests: 1 }, footprint: 0.8, yield: { label: 'Melons', hi: 0.55, fresh: 12, price: 0.004 }, training: ['pollinate', 'sucker'], stages: { fruit: { temp: [22, 28, 33], night: 20, rh: [50, 65] } }, morph: { fruit: { shape: 'melon', size: 15, color: [210, 184, 110], unripe: [90, 130, 60] } }, notes: ['Needs hand pollination and support slings for the fruit.', 'Cut back water as fruit ripens to concentrate sugar.'] });
  // Pumpkins, winter squash and corn: the varieties and their genes live in gourds.js and maize.js
  T.squash_maxima = merge(clone(T.squash), { latin: 'Cucurbita maxima', seedCost: 4, footprint: 0.9, photo: { flowerAtNodes: 10, setDays: 8, ripenDays: 55, pollination: 'insect', harvests: 1 }, growth: { heightA: 5.4, maxNodes: 34, internodeHours: 40 }, yield: { label: 'Pumpkins', hi: 0.6, fresh: 36, price: 0.004 }, risks: { mildew: 1.1 }, training: ['pollinate', 'defoliate'], morph: { fruit: { shape: 'melon', size: 25, color: [224, 108, 20], unripe: [200, 190, 100] } }, notes: ['A vine: it runs over the rim of the pot and lies on the floor, with the fruit beside it.', 'Male flowers open first. Hand-pollinate the females (the ones with a tiny fruit behind the flower) indoors.', 'Fewer fruit means bigger fruit. Leave the stem on when you pick, and cure it warm and dry.'] });
  T.squash_moschata = merge(clone(T.squash_maxima), { latin: 'Cucurbita moschata', stages: { veg: { temp: [21, 27, 34] }, flower: { temp: [21, 27, 34] }, fruit: { temp: [20, 27, 34] } }, risks: { mildew: 0.7 }, notes: ['Loves heat and shrugs off vine borers and mildew better than other squash.', 'Ripe when the green has gone from the skin and a thumbnail no longer marks it.'] });
  T.squash_pepo = merge(clone(T.squash_maxima), { latin: 'Cucurbita pepo', seedCost: 3, footprint: 0.75, photo: { flowerAtNodes: 8, ripenDays: 46 }, growth: { maxNodes: 28 }, notes: ['Quicker than other pumpkins, but the first to catch mildew: keep air moving.', 'The five-sided stem is prickly. Cut it long and never carry the fruit by it.'] });
  T.corn = {
    id: 'corn', name: 'Corn', latin: 'Zea mays', family: 'Poaceae', lifecycle: 'fruiting', category: 'Pumpkins & corn',
    photo: { flowerAtNodes: 13, setDays: 8, ripenDays: 42, pollination: 'wind', harvests: 1 }, seedCost: 2, footprint: 0.35,
    stages: { seedling: E([18, 26, 34], 20, [50, 70], [0.6, 1.1], [250, 400, 900], [1.0, 1.6], [1, 0.8, 0.9, 0.7]), veg: E([18, 28, 35], 20, [50, 70], [0.8, 1.4], [450, 800, 1500], [1.8, 2.6], [1.6, 0.7, 1, 0.8]), flower: E([18, 27, 33], 19, [50, 70], [0.8, 1.4], [500, 900, 1600], [1.8, 2.6], [1.4, 0.9, 1.3, 0.8]), fruit: E([17, 26, 33], 18, [45, 65], [0.8, 1.5], [500, 900, 1600], [1.6, 2.4], [1.1, 0.9, 1.5, 0.8]) },
    ph: { soil: [5.8, 7.0], coco: [5.8, 6.4], hydro: [5.8, 6.3] },
    growth: { lue: 0.75, isat: 1400, sla: 0.022, heightA: 14, heightB: 0.48, stretch: 1, internodeHours: 62, maxNodes: 16 },
    yield: { part: 'fruit', label: 'Ears', hi: 0.55, unit: 'g', fresh: 1.35, price: 0.02 },
    risks: { botrytis: 0.3, mildew: 0.2, tipburn: 0, ber: 0 }, training: ['pollinate'],
    morph: { leaf: 'strap', phyllo: 'alternate', leafColor: [66, 118, 44], flower: 'pod', branchiness: 0, fruit: { shape: 'long', size: 18, color: [236, 190, 70], unripe: [210, 214, 150] } },
    notes: ['The tassel at the top drops pollen onto the silks. Each silk leads to one kernel, so every bare patch on the ear is a silk that caught nothing.', 'One plant alone pollinates poorly: grow a few together, run a fan, or shake the tassel over the silks.', 'Hungry for nitrogen and strong light.']
  };
  T.bean = {
    id: 'bean', name: 'Bush bean', latin: 'Phaseolus vulgaris', family: 'Fabaceae', lifecycle: 'fruiting', category: 'Fruiting veg',
    photo: { flowerAtNodes: 6, setDays: 6, ripenDays: 12, pollination: 'self', harvests: 4 }, seedCost: 1, footprint: 0.2,
    stages: { seedling: E([18, 24, 30], 18, [55, 70], [0.6, 1.0], [150, 250, 600], [0.8, 1.2], [0.7, 0.8, 1, 0.8]), veg: E([18, 24, 30], 17, [55, 70], [0.7, 1.1], [300, 500, 900], [1.2, 1.8], [0.8, 0.7, 1.1, 0.9]), flower: E([18, 24, 29], 17, [55, 70], [0.7, 1.1], [350, 550, 950], [1.4, 2], [0.7, 0.9, 1.4, 1]), fruit: E([18, 24, 29], 17, [55, 70], [0.7, 1.1], [350, 550, 950], [1.4, 2], [0.7, 0.9, 1.5, 1]) },
    ph: { soil: [6.0, 7.0], coco: [5.8, 6.4], hydro: [5.8, 6.3] },
    growth: { lue: 0.55, isat: 900, sla: 0.035, heightA: 8, heightB: 0.38, stretch: 1, internodeHours: 55, maxNodes: 14 },
    yield: { part: 'fruit', label: 'Green beans', hi: 0.45, unit: 'g fresh', fresh: 10, price: 0.008 },
    risks: { botrytis: 0.5, mildew: 0.7, tipburn: 0, ber: 0 }, training: [],
    morph: { leaf: 'trifoliate', phyllo: 'alternate', leafColor: [64, 126, 48], flower: 'pod', branchiness: 0.6, fruit: { shape: 'bean', size: 12, color: [70, 140, 50], unripe: [110, 170, 80] } },
    notes: ['Legume: fixes some of its own nitrogen, so feed lighter on N.', 'Self-pollinating; flowers drop above about 30 °C.']
  };
  T.pea = merge(clone(T.bean), { latin: 'Pisum sativum', stages: { seedling: { temp: [10, 18, 24], night: 12 }, veg: { temp: [10, 18, 24], night: 12 }, flower: { temp: [10, 17, 24], night: 11 }, fruit: { temp: [10, 17, 24], night: 11 } }, morph: { leaf: 'pinnate', leafColor: [86, 140, 90], fruit: { shape: 'bean', size: 8, color: [92, 160, 70] } }, yield: { label: 'Snap peas', price: 0.012 }, notes: ['Cool-season legume: stops flowering above about 25 °C.'] });
  T.okra = merge(clone(T.eggplant), { latin: 'Abelmoschus esculentus', family: 'Malvaceae', photo: { flowerAtNodes: 8, setDays: 3, ripenDays: 5, pollination: 'self', harvests: 8 }, growth: { heightA: 14 }, yield: { label: 'Okra pods', hi: 0.4, fresh: 9, price: 0.01 }, morph: { leaf: 'lobed', leafColor: [60, 110, 50], fruit: { shape: 'long', size: 9, color: [80, 140, 60] } }, notes: ['Pick pods at 7–10 cm, every 2 days, before they turn woody.'] });

  T.micro = {
    id: 'micro', name: 'Microgreens', latin: '', family: '', lifecycle: 'micro', category: 'Microgreens',
    photo: { harvestDay: 10 }, seedCost: 4, footprint: 0.1,
    stages: { seedling: E([18, 22, 26], 18, [50, 70], [0.4, 0.9], [100, 200, 450], [0, 0.8], [1, 0.5, 0.8, 0.6]), veg: E([18, 22, 26], 18, [50, 70], [0.4, 0.9], [100, 220, 450], [0, 0.8], [1, 0.5, 0.8, 0.6]) },
    ph: { soil: [6.0, 7.0], coco: [5.8, 6.5], hydro: [5.8, 6.5] },
    growth: { lue: 0.5, isat: 400, sla: 0.06, heightA: 6, heightB: 0.4, stretch: 1, internodeHours: 48, maxNodes: 3, startMass: 1.5 },
    yield: { part: 'micro', label: 'Microgreens', hi: 1, unit: 'g fresh', fresh: 14, price: 0.05 },
    risks: { botrytis: 0.8, mildew: 0, tipburn: 0, ber: 0 }, training: [],
    morph: { leaf: 'micro', phyllo: 'tray', leafColor: [110, 170, 70], flower: 'none', branchiness: 0 },
    notes: ['Dense tray sown heavily; harvested at the cotyledon or first true leaf stage.', 'Damping-off mould spreads fast in still, wet air: bottom-water and run a fan.']
  };
  T.root = {
    id: 'root', name: 'Root crop', latin: '', family: '', lifecycle: 'head', category: 'Roots & tubers',
    photo: { harvestMass: 6, boltAboveHours: 18, boltTemp: 27 }, seedCost: 1, footprint: 0.08,
    stages: { seedling: E([12, 18, 24], 12, [55, 75], [0.5, 0.9], [120, 200, 500], [0.6, 1.0], [0.9, 0.8, 1, 0.7]), veg: E([12, 18, 24], 12, [55, 75], [0.6, 1.0], [200, 350, 700], [1.2, 1.8], [0.8, 0.8, 1.5, 0.8]), flower: E([12, 18, 24], 12, [55, 75], [0.6, 1.0], [200, 350, 700], [1.2, 1.8], [0.8, 0.8, 1.5, 0.8]) },
    ph: { soil: [6.0, 7.0], coco: [5.8, 6.4], hydro: [5.8, 6.3] },
    growth: { lue: 0.55, isat: 700, sla: 0.035, heightA: 7, heightB: 0.3, stretch: 1.8, internodeHours: 40, maxNodes: 14 },
    yield: { part: 'root', label: 'Roots', hi: 0.6, unit: 'g fresh', fresh: 9, price: 0.004 },
    risks: { botrytis: 0.2, mildew: 0.3, tipburn: 0, ber: 0 }, training: [],
    morph: { leaf: 'rosette', phyllo: 'rosette', leafColor: [70, 130, 56], flower: 'none', branchiness: 0, root: { color: [210, 60, 70], shape: 'round', size: 4 } },
    notes: ['Potassium drives root bulking; go easy on nitrogen once roots start to swell.']
  };
  T.tree_tropical = {
    id: 'tree_tropical', name: 'Tropical fruit tree', latin: '', family: '', lifecycle: 'fruiting', category: 'Fruit & trees',
    photo: { flowerAtDay: 700, setDays: 21, ripenDays: 100, pollination: 'insect', harvests: 99 }, seedCost: 60, footprint: 1.2,
    stages: { seedling: E([22, 28, 35], 23, [70, 85], [0.5, 1.0], [200, 400, 900], [0.8, 1.4], [1, 0.6, 1, 0.8]), veg: E([22, 29, 35], 23, [70, 85], [0.6, 1.1], [300, 600, 1300], [1.2, 1.8], [1.2, 0.6, 1.2, 1]), flower: E([22, 28, 34], 22, [60, 80], [0.7, 1.2], [400, 700, 1400], [1.4, 2.0], [0.9, 0.9, 1.6, 1.1]), fruit: E([22, 28, 34], 22, [65, 85], [0.6, 1.1], [400, 700, 1400], [1.5, 2.2], [0.8, 0.8, 1.9, 1.1]) },
    ph: { soil: [5.5, 6.5], coco: [5.5, 6.2], hydro: [5.5, 6.2] },
    growth: { lue: 0.25, isat: 1000, sla: 0.012, heightA: 10, heightB: 0.3, stretch: 1, internodeHours: 200, maxNodes: 40, startMass: 120 },
    yield: { part: 'fruit', label: 'Fruit', hi: 0.4, unit: 'g fresh', fresh: 5, price: 0.01 },
    risks: { botrytis: 0.3, mildew: 0.4, tipburn: 0, ber: 0 }, training: ['top', 'pollinate', 'defoliate'],
    morph: { leaf: 'ovate', phyllo: 'alternate', leafColor: [40, 92, 38], flower: 'pod', branchiness: 1, tree: true, fruit: { shape: 'round', size: 10, color: [230, 170, 40] } },
    notes: ['Starts as a grafted nursery tree; the timer to first flowers counts from planting.', 'Prune hard every year or it will outgrow any tent.']
  };
  T.tree_subtrop = merge(clone(T.tree_tropical), { stages: { veg: { temp: [16, 24, 32], night: 15, rh: [50, 70] }, flower: { temp: [15, 22, 30], night: 13, rh: [50, 70] }, fruit: { temp: [15, 23, 31], night: 14, rh: [50, 70] } }, ph: { soil: [6.0, 7.0] }, photo: { flowerAtDay: 300, ripenDays: 150 }, notes: ['Subtropical: tolerates cooler nights; many need cool nights to trigger bloom.'] });
  T.herb_tropical = {
    id: 'herb_tropical', name: 'Tropical herbaceous fruit', latin: '', family: '', lifecycle: 'fruiting', category: 'Fruit & trees',
    photo: { flowerAtDay: 280, setDays: 10, ripenDays: 90, pollination: 'none', harvests: 3 }, seedCost: 30, footprint: 1,
    stages: clone(T.tree_tropical.stages), ph: { soil: [5.5, 6.5], coco: [5.5, 6.2], hydro: [5.5, 6.2] },
    growth: { lue: 0.45, isat: 1000, sla: 0.02, heightA: 11, heightB: 0.34, stretch: 1, internodeHours: 120, maxNodes: 30, startMass: 20 },
    yield: { part: 'fruit', label: 'Fruit', hi: 0.45, unit: 'g fresh', fresh: 6, price: 0.006 },
    risks: { botrytis: 0.3, mildew: 0.3, tipburn: 0, ber: 0 }, training: ['defoliate'],
    morph: { leaf: 'paddle', phyllo: 'rosette', leafColor: [60, 130, 50], flower: 'pod', branchiness: 0, fruit: { shape: 'banana', size: 14, color: [236, 210, 60], unripe: [90, 140, 50] } },
    notes: ['Grown from a sucker or tissue-culture plantlet.']
  };
  T.leaf_shrub = {
    id: 'leaf_shrub', name: 'Leaf shrub', latin: '', family: '', lifecycle: 'leafy', category: 'Medicinal & ethnobotanical',
    photo: { harvestFromDay: 120, boltAboveHours: 99, boltAge: 9999 }, seedCost: 25, footprint: 0.6,
    stages: { seedling: E([20, 26, 32], 21, [65, 85], [0.4, 0.9], [100, 250, 700], [0.6, 1.0], [1, 0.6, 0.9, 0.7]), veg: E([20, 27, 33], 21, [65, 85], [0.6, 1.0], [250, 500, 1100], [1.0, 1.6], [1.4, 0.5, 1, 0.9]), flower: E([20, 27, 33], 21, [65, 85], [0.6, 1.0], [250, 500, 1100], [1.0, 1.6], [1.2, 0.7, 1.1, 0.9]) },
    ph: { soil: [5.5, 6.5], coco: [5.5, 6.2], hydro: [5.5, 6.2] },
    growth: { lue: 0.4, isat: 800, sla: 0.018, heightA: 11, heightB: 0.36, stretch: 1, internodeHours: 110, maxNodes: 30, startMass: 6 },
    yield: { part: 'leaf', label: 'Dried leaf', hi: 0.5, unit: 'g dry', fresh: 1, price: 0.15 },
    risks: { botrytis: 0.2, mildew: 0.4, tipburn: 0, ber: 0 }, training: ['pinch'],
    morph: { leaf: 'ovate', phyllo: 'opposite', leafColor: [38, 96, 40], flower: 'none', branchiness: 1, tree: true },
    notes: ['Started from a rooted cutting. Leaves are picked repeatedly once the plant is established.']
  };
  T.flower_herb = {
    id: 'flower_herb', name: 'Flowering herb', latin: '', family: '', lifecycle: 'fruiting', category: 'Medicinal & ethnobotanical',
    photo: { flowerAtNodes: 8, setDays: 4, ripenDays: 8, pollination: 'none', harvests: 6 }, seedCost: 2, footprint: 0.2,
    stages: { seedling: E([15, 21, 27], 14, [45, 65], [0.6, 1.0], [150, 250, 600], [0.6, 1.0], [1, 0.6, 0.9, 0.7]), veg: E([15, 22, 28], 14, [40, 60], [0.8, 1.3], [300, 500, 1000], [1.0, 1.6], [1.1, 0.6, 1, 0.8]), flower: E([15, 22, 28], 14, [40, 60], [0.9, 1.4], [350, 600, 1100], [1.0, 1.6], [0.8, 1, 1.3, 0.8]), fruit: E([15, 22, 28], 14, [40, 60], [0.9, 1.4], [350, 600, 1100], [1.0, 1.6], [0.8, 1, 1.3, 0.8]) },
    ph: { soil: [6.0, 7.5], coco: [5.8, 6.5], hydro: [5.8, 6.5] },
    growth: { lue: 0.5, isat: 900, sla: 0.03, heightA: 8, heightB: 0.38, stretch: 1, internodeHours: 60, maxNodes: 16 },
    yield: { part: 'fruit', label: 'Dried flowers', hi: 0.3, unit: 'g dry', fresh: 1, price: 0.08 },
    risks: { botrytis: 0.4, mildew: 0.6, tipburn: 0, ber: 0 }, training: ['pinch'],
    morph: { leaf: 'fern', phyllo: 'alternate', leafColor: [80, 128, 60], flower: 'pod', branchiness: 1, fruit: { shape: 'daisy', size: 2.5, color: [250, 250, 240] } },
    notes: ['Pick flowers as they open; frequent picking keeps new flowers coming.']
  };
  T.leafy_herb = merge(clone(base('basil_genovese')), { photo: { boltAboveHours: 99 }, notes: [] });
  T.green = merge(clone(base('lettuce_butter')), {});

  /* ================= cultivars ================= */
  // Cannabis: [name, type, flowerDays, THC%, CBD%, heightMul, yieldMul, terpene/notes]
  const weed = [
    ['OG Kush', 'h', 60, 22, 0.2, 1.0, 1.0, 'Fuel, pine and lemon. Myrcene/limonene. Classic West Coast hybrid.'],
    ['Blue Dream', 'h', 65, 19, 0.2, 1.25, 1.2, 'Sweet berry. Sativa-leaning, tall and heavy-yielding.'],
    ['Scout Biscuit', 'h', 63, 25, 0.1, 0.9, 0.85, 'Sweet, earthy. Caryophyllene. Dense, purple-tinged buds.'],
    ['GG4', 'h', 60, 26, 0.1, 1.05, 1.15, 'Diesel and chocolate. Extremely resinous.'],
    ['Northern Lights', 'i', 50, 18, 0.1, 0.8, 1.05, 'Earthy, sweet. Fast, forgiving, compact. Beginner favourite.'],
    ['White Widow', 'h', 58, 20, 0.2, 1.0, 1.05, 'Earthy, woody. Heavily frosted. Mould-resistant.'],
    ['Sour Diesel', 's', 77, 22, 0.2, 1.4, 1.05, 'Pungent diesel. Long, stretchy sativa.'],
    ['Jack Herer', 's', 63, 20, 0.1, 1.2, 1.0, 'Pine and spice. Terpinolene. Sativa-dominant.'],
    ['Granddaddy Purple', 'i', 58, 20, 0.1, 0.85, 1.1, 'Grape and berry. Purples with cool nights (anthocyanins).'],
    ['Durban Poison', 's', 60, 19, 0.2, 1.35, 0.95, 'Sweet anise. Pure South African sativa.'],
    ['Gelato', 'h', 58, 24, 0.1, 0.9, 0.95, 'Dessert-sweet, citrus. Limonene/caryophyllene.'],
    ['Wedding Cake', 'h', 60, 25, 0.1, 0.95, 1.1, 'Vanilla, pepper. Dense, heavy colas.'],
    ['Rainbow Zest', 'i', 56, 19, 0.1, 0.85, 0.95, 'Tropical candy. Indica-dominant.'],
    ['Super Lemon Haze', 's', 70, 21, 0.1, 1.3, 1.1, 'Zesty lemon. Terpinolene. Tall.'],
    ['AK-47', 'h', 60, 19, 0.5, 1.0, 1.05, 'Earthy, floral. Short flowering for a sativa-leaner.'],
    ['Amnesia Haze', 's', 75, 22, 0.1, 1.4, 1.15, 'Citrus and earth. Long-flowering haze.'],
    ['Skunk #1', 'h', 55, 17, 0.2, 1.0, 1.1, 'Pungent skunk. Stable and vigorous.'],
    ['Hindu Kush', 'i', 52, 18, 0.2, 0.75, 0.95, 'Hash and sandalwood. Landrace from the Hindu Kush mountains.'],
    ['Afghani', 'i', 52, 17, 0.4, 0.75, 1.0, 'Earthy hash. Broad leaves, fast finish.'],
    ['Critical Mass', 'i', 52, 19, 0.6, 0.9, 1.3, 'Sweet, skunky. Huge yields; colas so heavy they need support. Prone to bud rot.'],
    ['Bubba Kush', 'i', 58, 18, 0.1, 0.8, 0.95, 'Coffee and chocolate. Squat and dense.'],
    ['Pineapple Express', 'h', 60, 20, 0.1, 1.05, 1.05, 'Pineapple and cedar.'],
    ['Strawberry Cough', 's', 63, 19, 0.1, 1.2, 0.95, 'Sweet strawberry.'],
    ['Trainwreck', 's', 60, 20, 0.1, 1.3, 1.1, 'Lemon and pine. Fast-growing sativa.'],
    ['Purple Haze', 's', 63, 18, 0.1, 1.2, 0.95, 'Earthy, sweet berry. Purple hues.'],
    ['Chemdawg', 'h', 63, 22, 0.1, 1.1, 0.95, 'Diesel, chemical. Parent of Sour Diesel and OG lines.'],
    ['Mimosa', 'h', 58, 22, 0.1, 1.0, 1.05, 'Citrus and tropical. Limonene.'],
    ['Chewy Fruit', 'h', 58, 24, 0.1, 0.9, 0.9, 'Sweet fruity candy.'],
    ['Big Bud', 'i', 55, 17, 0.2, 0.9, 1.35, 'Sweet, earthy. Bred for sheer weight.'],
    ['Blueberry', 'i', 60, 18, 0.2, 0.85, 1.0, 'Blueberry. Purples late in flower.'],
    ['Cheese', 'i', 60, 17, 0.2, 0.9, 1.05, 'Sharp cheesy funk. UK Skunk #1 phenotype.'],
    ['Malawi Gold', 's', 105, 18, 0.2, 1.6, 1.0, 'Spicy sweet. African landrace; very long flowering, very mould-resistant.'],
    ['Thai Stick', 's', 98, 17, 0.1, 1.6, 0.85, 'Tropical, citrus. Long-flowering landrace.'],
    ['Acapulco Gold', 's', 70, 19, 0.1, 1.3, 1.0, 'Toffee, burnt caramel. Mexican landrace.'],
    ['Tangie', 's', 63, 19, 0.1, 1.2, 1.0, 'Tangerine.'],
    ['Do-Si-Dos', 'i', 60, 25, 0.1, 0.85, 0.95, 'Earthy, minty. Very frosty.'],
    ['Ice Cream Cake', 'i', 56, 23, 0.1, 0.8, 1.0, 'Vanilla, creamy.'],
    ['Purple Punch', 'i', 56, 19, 0.1, 0.8, 1.0, 'Grape candy. Turns deep purple.'],
    ['MAC (Miracle Alien Cookies)', 'h', 63, 23, 0.1, 1.0, 0.9, 'Citrus, floral. Sticky.'],
    ['Lemon Cherry Gelato', 'h', 60, 25, 0.1, 0.95, 0.95, 'Sour cherry and lemon.']
  ];
  weed.forEach(([n, t, fd, thc, cbd, h, y, note]) => add('cannabis_photo', n, {
    photo: { flowerDays: fd }, growth: { heightA: 9 * h, stretch: t === 's' ? 2.3 : t === 'i' ? 1.5 : 1.9 },
    yield: { hi: 0.62 * Math.min(1.2, y), price: 3.8 + (thc - 17) * 0.15 }, traits: { thc, cbd, type: { i: 'Indica-dominant', s: 'Sativa-dominant', h: 'Hybrid' }[t] },
    morph: { leafColor: t === 'i' ? [48, 104, 40] : t === 's' ? [84, 140, 54] : [62, 118, 44] }, risks: { botrytis: n.includes('Critical') ? 1.4 : n.includes('Malawi') || n.includes('Widow') ? 0.6 : 1 }, note
  }, 'Cannabis'));
  // Medicinal CBD cultivars
  const cbd = [
    ['Silk Web', 63, 0.3, 15, 'Bred for very high CBD and almost no THC. Hemp-legal.'],
    ['ACDC', 63, 1, 19, 'About 20:1 CBD:THC. Grown for medicinal use where clear-headedness matters.'],
    ['Harlequin', 63, 5, 10, 'About 2:1 CBD:THC. Sativa-leaning, mango and earth.'],
    ['Cannatonic', 60, 6, 12, 'Balanced CBD:THC; one of the first deliberately bred CBD strains.'],
    ["Ringo's Gift", 63, 1, 15, 'High-CBD cross of ACDC and Harle-Tsu.'],
    ['Pennywise', 60, 7, 10, '1:1 THC:CBD. Earthy, peppery.'],
    ['Sour Tsunami', 60, 7, 11, 'Bred specifically for medicinal CBD content.'],
    ['Remedy', 56, 1, 15, 'Indica-dominant high-CBD; lemon-pine.'],
    ['Harle-Tsu', 63, 1, 19, 'Very high CBD, low THC.'],
    ['Valentine X', 63, 0.5, 21, '25:1 CBD:THC phenotype of ACDC.']
  ];
  cbd.forEach(([n, fd, thc, cb, note]) => add('cannabis_photo', n, { photo: { flowerDays: fd }, yield: { price: 3.2, label: 'Dried CBD-rich flower' }, traits: { thc, cbd: cb, type: 'Medicinal CBD' }, note }, 'Cannabis'));
  // Lines bred for minor cannabinoids (fictional names). THCV and CBDV come from varin genes, CBG-type plants from a
  // broken THC/CBD synthase. tv = typical THCV (or CBDV) %, vb = varin booster copies the line carries, cbg = CBG %
  add('cannabis_photo', 'Veld Varin', { photo: { flowerDays: 63 }, growth: { heightA: 9 * 1.3, stretch: 2.3 }, yield: { hi: 0.62 * 0.85, price: 4.4 }, traits: { thc: 13, cbd: 0.1, tv: 2, vb: 1, cbc: 0.4, type: 'Sativa-dominant' }, morph: { leafColor: [84, 140, 54] }, note: 'Bred from African sativas for THCV, usually about 2%, with less THC than most. It carries a hidden varin booster: grow its seeds on and a few can turn THCV-dominant.' }, 'Cannabis');
  add('cannabis_photo', 'Pale Gold CBG', { photo: { flowerDays: 60 }, yield: { price: 3.2, label: 'Dried CBG-rich flower' }, traits: { thc: 0.3, cbd: 0.2, cbg: 11, type: 'Medicinal CBG' }, note: 'CBG-type: both THC and CBD synthase copies are broken, so the resin stays as CBG (about 11%). Hemp-legal.' }, 'Cannabis');
  add('cannabis_photo', 'Himal Varin CBD', { photo: { flowerDays: 63 }, yield: { price: 3.4, label: 'Dried CBD-rich flower' }, traits: { thc: 0.5, cbd: 9, tv: 1.4, cbc: 0.45, type: 'Medicinal CBD' }, note: 'CBD-type with two varin copies, so part of its CBD comes out as CBDV (about 1.4%).' }, 'Cannabis');
  // v1.22 wild lots: open-pollinated seed with no fixed line (fictional names). Every seed is a different plant:
  // smell, frame, colour and hidden carriers all vary. Regular seed only, lower average yield, and a few throw male flowers.
  // [name, lean, flowerDays, thc, cbd, height, yield, seed $, hermie chance, aroma cues, tv, note]
  const wildLots = [
    ['Highland Wild Lot', 'i', 58, 15, 0.4, 0.8, 0.8, 9, 0.05, ['earth', 'pine', 'spice', 'gas'], 0, 'Seed collected from mountain hash farms. Short, broad-leaf and hardy, mostly earthy and resinous, but any sister can surprise you.'],
    ['Valley Wild Lot', 'h', 70, 16, 0.3, 1.05, 0.85, 9, 0.06, [], 0, 'Open-pollinated farm seed from a river valley where many types grow side by side. Anything can come out of this pack.'],
    ['Coastal Wild Lot', 's', 95, 14, 0.2, 1.5, 0.75, 9, 0.07, ['citrus', 'haze', 'fruit', 'spice'], 0.45, 'Tall tropical sativa seed from a coastal village. Very long flowering, airy and mould-resistant, with bright, unpredictable smells.'],
    ['Seed Swap Mix', 'h', 63, 17, 0.2, 1.0, 0.9, 4, 0.14, [], 0, 'Seeds traded between growers: parents unknown, often stray seeds from a pollinated crop. Cheap and wild, but more of them turn hermaphrodite.'],
  ];
  wildLots.forEach(([n, t, fd, thc, cbd, h, y, cost, herm, cues, tv, note]) => add('cannabis_photo', n, {
    photo: { flowerDays: fd }, growth: { heightA: 9 * h, stretch: t === 's' ? 2.4 : t === 'i' ? 1.5 : 1.9 }, seedCost: cost,
    yield: { hi: 0.62 * y, price: 3.8 + (thc - 17) * 0.15 }, traits: Object.assign({ thc, cbd, type: { i: 'Wild lot (indica-leaning)', s: 'Wild lot (sativa-leaning)', h: 'Wild lot (mixed)' }[t] }, tv ? { tv, cbc: 0.3 } : {}),
    morph: { leafColor: t === 'i' ? [48, 104, 40] : t === 's' ? [84, 140, 54] : [62, 118, 44] }, risks: { botrytis: t === 's' ? 0.65 : t === 'i' ? 0.9 : 1 },
    wild: { cues, herm }, note
  }, 'Cannabis'));
  // typical THCV (and CBC) for seed-bank lines known for it: African and Asian landrace sativas
  const MINOR = { 'Durban Poison': { tv: 0.7, cbc: 0.3 }, 'Malawi Gold': { tv: 0.5, cbc: 0.35 }, 'Thai Stick': { tv: 0.35, cbc: 0.3 }, 'Acapulco Gold': { tv: 0.2 }, 'Jack Herer': { tv: 0.15 }, 'Tangie': { tv: 0.12 } };
  for (const S of PLANTS) if (MINOR[S.name] && S.traits) Object.assign(S.traits, MINOR[S.name]);
  [['Hemp: Cherry Wine', 'CBD hemp; cherry and pepper.'], ['Hemp: Lifter', 'CBD hemp; funky cheese.'], ['Hemp: Suver Haze', 'CBD hemp; tall, sweet.'], ['Hemp: Finola (grain)', 'Short autoflowering grain hemp.']].forEach(([n, note]) => add('hemp', n, { traits: { thc: 0.25, cbd: 14, type: 'Hemp' }, note }, 'Cannabis'));
  const autos = [['Northern Lights Auto', 70, 17, 0.9], ['GG4 Auto', 75, 20, 1.05], ['Amnesia Haze Auto', 85, 19, 1.0], ['Blue Dream Auto', 80, 18, 1.05], ['Gelato Auto', 75, 21, 0.95], ['Wedding Cake Auto', 75, 21, 1.0], ['Critical Auto', 65, 16, 1.1], ['Lowryder', 60, 13, 0.6], ['Silk Web Auto', 70, 0.5, 0.85], ['Rainbow Zest Auto', 70, 18, 0.9], ['Purple Punch Auto', 70, 18, 0.9], ['Sour Diesel Auto', 85, 18, 1.0]];
  autos.forEach(([n, total, thc, y]) => add('cannabis_auto', n, { photo: { flowerAtDay: Math.round(total * 0.32), flowerDays: Math.round(total * 0.55) }, yield: { hi: 0.6 * y }, traits: { thc, cbd: n.includes('CBD') || n.includes('Silk') ? 15 : 0.2, type: 'Autoflower' } }, 'Cannabis'));

  // Peppers: [name, template, SHU, ripenDays, heightMul, yieldMul, shape, size cm, ripe colour, note]
  const R = [196, 24, 18], Y = [240, 200, 40], O = [236, 120, 24], C = [96, 52, 30], P = [90, 30, 70], G = [70, 130, 50];
  const peps = [
    ['Jalapeño', 'pepper_cayenne', 5000, 60, 0.9, 1.1, 'long', 7, R, 'Usually picked green; ripens red. Corking (stretch marks) is normal.'],
    ['Serrano', 'pepper_cayenne', 15000, 65, 1.0, 1.1, 'long', 5, R, ''],
    ['Poblano / Ancho', 'pepper_cayenne', 1500, 70, 1.1, 1.2, 'bell', 11, C, 'Dried, it becomes ancho.'],
    ['Anaheim', 'pepper_cayenne', 1000, 70, 1.1, 1.1, 'long', 17, R, ''],
    ['California Wonder bell', 'pepper_cayenne', 0, 75, 1.0, 1.4, 'bell', 10, R, 'Sweet bell; heavy calcium demand.'],
    ['Golden bell', 'pepper_cayenne', 0, 80, 1.0, 1.3, 'bell', 10, Y, ''],
    ['Orange bell', 'pepper_cayenne', 0, 80, 1.0, 1.3, 'bell', 10, O, ''],
    ['Purple Beauty bell', 'pepper_cayenne', 0, 75, 0.9, 1.2, 'bell', 9, P, ''],
    ['Shishito', 'pepper_cayenne', 100, 55, 0.9, 1.0, 'long', 8, G, 'Picked green; about one in ten is hot.'],
    ['Padrón', 'pepper_cayenne', 1000, 55, 0.9, 1.0, 'long', 5, G, ''],
    ['Hungarian Wax', 'pepper_cayenne', 6000, 65, 0.9, 1.1, 'long', 12, Y, ''],
    ['Banana pepper', 'pepper_cayenne', 300, 60, 0.9, 1.1, 'long', 13, Y, ''],
    ['Cubanelle', 'pepper_cayenne', 500, 65, 1.0, 1.1, 'long', 15, Y, ''],
    ['Espelette', 'pepper_cayenne', 3500, 75, 1.1, 1.0, 'long', 9, R, 'Basque AOC pepper, dried for powder.'],
    ['Kashmiri', 'pepper_cayenne', 2000, 75, 1.0, 1.0, 'long', 10, R, 'Grown for colour more than heat.'],
    ['Guajillo (Mirasol)', 'pepper_cayenne', 4000, 80, 1.0, 1.0, 'long', 11, [140, 30, 24], ''],
    ['Pasilla (Chilaca)', 'pepper_cayenne', 1500, 85, 1.1, 1.0, 'long', 18, C, ''],
    ['Thai bird\'s eye', 'pepper_frutescens', 75000, 70, 1.0, 1.0, 'long', 3, R, ''],
    ['Tabasco', 'pepper_frutescens', 40000, 80, 1.2, 1.0, 'long', 3.5, R, 'Juicy pods; the sauce pepper.'],
    ['Piri Piri', 'pepper_frutescens', 100000, 75, 1.0, 0.9, 'long', 2.5, R, ''],
    ['Chiltepin', 'pepper_cayenne', 80000, 80, 1.2, 0.6, 'round', 0.8, R, 'Wild bird pepper; tiny round pods.'],
    ['Habanero (orange)', 'pepper_chinense', 250000, 75, 1.0, 1.0, 'lantern', 4.5, O, ''],
    ['Chocolate habanero', 'pepper_chinense', 400000, 85, 1.0, 0.95, 'lantern', 4.5, C, ''],
    ['Scotch Bonnet', 'pepper_chinense', 250000, 80, 0.9, 1.0, 'lantern', 4, Y, 'Caribbean bonnet-shaped pod.'],
    ['Madame Jeanette', 'pepper_chinense', 225000, 80, 1.0, 1.0, 'lantern', 7, Y, ''],
    ['Fatalii', 'pepper_chinense', 300000, 80, 1.0, 0.95, 'long', 7, Y, 'Citrusy Central African chinense.'],
    ['Datil', 'pepper_chinense', 200000, 85, 1.0, 0.9, 'long', 7, Y, ''],
    ['Bhut Jolokia (Ghost)', 'pepper_chinense', 1000000, 100, 1.2, 0.85, 'long', 7, R, 'Needs a long, hot season.'],
    ['Naga Morich', 'pepper_chinense', 1000000, 100, 1.1, 0.85, 'long', 6, R, ''],
    ['7 Pot Douglah', 'pepper_chinense', 1800000, 110, 1.1, 0.8, 'lantern', 5, C, 'Brown superhot from Trinidad.'],
    ['Trinidad Moruga Scorpion', 'pepper_chinense', 2000000, 110, 1.1, 0.8, 'lantern', 5, R, 'Scorpion-tailed pod.'],
    ['Carolina Stinger', 'pepper_chinense', 1600000, 110, 1.1, 0.8, 'lantern', 5, R, 'Bumpy pod with a stinger tail.'],
    ['Aji Charapita', 'pepper_chinense', 50000, 90, 1.2, 0.6, 'round', 0.8, Y, 'Tiny wild Peruvian berry pepper.'],
    ['Aji Amarillo', 'pepper_baccatum', 40000, 90, 1.3, 1.0, 'long', 11, O, 'The staple of Peruvian cooking.'],
    ['Aji Lemon Drop', 'pepper_baccatum', 25000, 85, 1.2, 1.1, 'long', 6, Y, 'Citrus aroma.'],
    ['Bishop\'s Crown', 'pepper_baccatum', 15000, 85, 1.3, 1.0, 'lantern', 6, R, 'Three-lobed flying-saucer pod.'],
    ['Sugar Rush Peach', 'pepper_baccatum', 50000, 95, 1.4, 1.1, 'long', 8, [242, 172, 120], ''],
    ['Rocoto (red)', 'pepper_pubescens', 50000, 90, 1.0, 1.0, 'round', 5, R, ''],
    ['Rocoto (yellow)', 'pepper_pubescens', 50000, 90, 1.0, 1.0, 'round', 5, Y, ''],
    ['Manzano', 'pepper_pubescens', 30000, 90, 1.0, 1.0, 'round', 4.5, O, ''],
    // superhots
    ['Inferno X', 'pepper_chinense', 2690000, 120, 1.1, 0.7, 'lantern', 6, [214, 196, 52], 'The record holder: gnarled, deeply creased yellow pods.'],
    ['7 Pot Primo', 'pepper_chinense', 1470000, 110, 1.1, 0.8, 'lantern', 5, R, 'Bumpy pod with a long, thin tail.'],
    ['7 Pot Brain Strain', 'pepper_chinense', 1350000, 110, 1.1, 0.8, 'lantern', 5, R, 'Convoluted skin like a brain.'],
    ['7 Pot Barrackpore', 'pepper_chinense', 1000000, 105, 1.2, 0.85, 'lantern', 6, R, ''],
    ['Yellow 7 Pot', 'pepper_chinense', 1000000, 105, 1.1, 0.85, 'lantern', 5, Y, ''],
    ['Trinidad Scorpion Butch T', 'pepper_chinense', 1460000, 110, 1.1, 0.8, 'lantern', 5, R, ''],
    ['Apocalypse Scorpion', 'pepper_chinense', 1200000, 110, 1.1, 0.8, 'lantern', 5, R, 'Italian-bred scorpion with a hooked tail.'],
    ['Death Spiral', 'pepper_chinense', 1500000, 115, 1.1, 0.75, 'long', 7, R, 'Twisted, spiralling pods.'],
    ['Chocolate Bhutlah', 'pepper_chinense', 1500000, 115, 1.1, 0.75, 'long', 8, C, 'Bhut Jolokia × Douglah: long, wrinkled and brown.'],
    ['Chocolate Ghost', 'pepper_chinense', 1000000, 105, 1.2, 0.85, 'long', 7, C, ''],
    ['Peach Ghost', 'pepper_chinense', 1000000, 105, 1.2, 0.85, 'long', 7, [242, 172, 120], ''],
    ['Purple Bhut Jolokia', 'pepper_chinense', 1000000, 105, 1.2, 0.8, 'long', 6, [70, 26, 64], 'Purple-black ghost pods on dark leaves.'],
    ['Black Naga', 'pepper_chinense', 1000000, 105, 1.2, 0.8, 'long', 6, [64, 22, 54], ''],
    ['Trinidad Perfume', 'pepper_chinense', 500, 80, 1.0, 1.0, 'lantern', 4, Y, 'Habanero aroma with almost no heat.'],
    ['Habanada', 'pepper_chinense', 0, 80, 1.0, 1.0, 'lantern', 5, O, 'Heatless habanero: all the fruit, none of the fire.'],
    ['Pimenta Biquinho', 'pepper_chinense', 1000, 80, 1.0, 1.2, 'round', 2, R, 'Little drops with a beak, sweet and mild.'],
    ['Aji Charapita (yellow)', 'pepper_chinense', 50000, 90, 1.2, 0.6, 'round', 0.8, Y, ''],
    // aji (baccatum)
    ['Aji Cristal', 'pepper_baccatum', 30000, 85, 1.3, 1.1, 'long', 8, [236, 226, 178], 'Waxy, pale pods; used fresh in Chile.'],
    ['Aji Mango', 'pepper_baccatum', 15000, 90, 1.3, 1.1, 'long', 8, O, ''],
    ['Aji Pineapple', 'pepper_baccatum', 10000, 90, 1.3, 1.1, 'long', 7, Y, ''],
    ['Aji Habanero', 'pepper_baccatum', 20000, 90, 1.3, 1.1, 'long', 7, [244, 200, 120], 'Not a habanero: a mild, fruity aji.'],
    ['Aji Panca', 'pepper_baccatum', 1000, 95, 1.3, 1.0, 'long', 10, C, 'Dark, smoky Peruvian pepper.'],
    ['Aji Omnicolor', 'pepper_baccatum', 30000, 90, 1.3, 1.0, 'long', 5, R, 'Pods pass through purple, yellow and orange to red.'],
    ['Brazilian Starfish', 'pepper_baccatum', 15000, 90, 1.3, 1.0, 'lantern', 5, R, 'Flattened five-armed star.'],
    ['Sugar Rush Stripey', 'pepper_baccatum', 50000, 95, 1.4, 1.0, 'long', 8, [242, 172, 120], 'Peach pods with red stripes.'],
    // striped, purple and ornamental
    ['Fish pepper', 'pepper_cayenne', 5000, 75, 1.0, 1.0, 'long', 5, R, 'Heirloom with cream-marbled leaves and striped pods.'],
    ['Candy Cane', 'pepper_cayenne', 0, 75, 0.9, 1.1, 'long', 9, R, 'Sweet snack pepper striped green and cream, then red.'],
    ['Black Pearl', 'pepper_cayenne', 20000, 75, 0.7, 0.8, 'round', 1.6, R, 'Black leaves and glossy black pods that ripen red.'],
    ['Purple UFO', 'pepper_cayenne', 30000, 80, 0.7, 0.8, 'lantern', 3, [70, 26, 64], 'Little purple flying saucers.'],
    ['Pimenta de Neyde', 'pepper_cayenne', 50000, 85, 1.0, 0.9, 'long', 4, [64, 22, 54], 'Purple everything: leaves, stems and pods.'],
    ['Black Hungarian', 'pepper_cayenne', 2000, 70, 1.0, 1.0, 'long', 9, [70, 26, 64], ''],
    ['Purple Jalapeño', 'pepper_cayenne', 5000, 65, 0.9, 1.0, 'long', 7, [70, 26, 64], ''],
    ['Lemon Spice Jalapeño', 'pepper_cayenne', 5000, 70, 0.9, 1.0, 'long', 7, Y, ''],
    ['Bulgarian Carrot', 'pepper_cayenne', 10000, 70, 0.9, 1.0, 'long', 9, O, ''],
    ['Bolivian Rainbow', 'pepper_cayenne', 15000, 75, 0.8, 0.9, 'long', 2, R, 'Purple plant with upright pods in every colour.'],
    ['NuMex Twilight', 'pepper_cayenne', 30000, 75, 0.7, 0.9, 'long', 2.5, R, ''],
    ['Sweet Pickle', 'pepper_cayenne', 0, 75, 0.7, 1.0, 'long', 4, R, 'Upright egg-shaped pods in purple, yellow, orange and red.'],
    ['Medusa', 'pepper_cayenne', 0, 75, 0.6, 0.9, 'long', 5, R, 'Snaking, upright mild pods.'],
    // round 3: uncommon shapes and stripes
    ['Aji Fantasy', 'pepper_baccatum', 10000, 90, 1.3, 1.1, 'lantern', 4.5, Y, 'Squat little yellow hats: sweet, fruity and mild.'],
    ['Aji Fantasy Sparkly White', 'pepper_baccatum', 10000, 90, 1.3, 1.1, 'lantern', 4.5, [238, 232, 200], 'A near-white Fantasy.'],
    ['Aji Fantasy Stripey', 'pepper_baccatum', 10000, 90, 1.3, 1.0, 'lantern', 4.5, [238, 226, 178], 'Cream hats striped orange.'],
    ['Peppapeach Stripey', 'pepper_baccatum', 30000, 95, 1.3, 1.0, 'long', 7, [242, 172, 120], 'Peach pods streaked and spotted red.'],
    ['Tangerine Tiger', 'pepper_baccatum', 30000, 95, 1.3, 1.0, 'long', 7, O, 'Orange pods with bold gold stripes.'],
    ['Brazilian Pumpkin', 'pepper_baccatum', 15000, 90, 1.3, 1.0, 'lantern', 4, O, 'Ribbed little orange pumpkins.'],
    ['Monkey Face', 'pepper_chinense', 1000000, 110, 1.1, 0.8, 'lantern', 6, R, 'Gnarled, deeply folded pods with a tail.'],
    ['Bubblegum 7 Pot', 'pepper_chinense', 1000000, 110, 1.1, 0.8, 'lantern', 5, R, 'The red bleeds up into the calyx and stem.'],
    ['Jay\'s Peach Ghost Scorpion', 'pepper_chinense', 1000000, 110, 1.2, 0.8, 'long', 7, [242, 172, 120], 'Wrinkled peach ghost pods with a scorpion tail.'],
    ['Carolina Stinger (yellow)', 'pepper_chinense', 1500000, 110, 1.1, 0.8, 'lantern', 5, Y, ''],
    ['Chocolate Stinger', 'pepper_chinense', 1500000, 115, 1.1, 0.8, 'lantern', 5, C, ''],
    // v1.58: from Pete's photos, plus some odd shapes worth growing
    ['Devil\'s Tongue', 'pepper_chinense', 300000, 95, 1.1, 0.9, 'long', 6, O, 'Slim golden pods folded down one side, with a pointed tongue of a tip.'],
    ['White Ghost', 'pepper_chinense', 800000, 105, 1.2, 0.8, 'long', 6, [240, 234, 204], 'Smoother than the red ghost, ripening from pale green to ivory.'],
    ['Peruvian White Habanero', 'pepper_chinense', 250000, 95, 0.9, 1.0, 'long', 3, [240, 234, 200], 'Small ivory bullets, hot out of proportion to their size.'],
    ['Jamaican Hot Chocolate', 'pepper_chinense', 200000, 95, 1.0, 1.0, 'lantern', 4.5, C, 'Squat, ribbed and glossy: a little chocolate pumpkin with a smoky smell.'],
    ['Tombstone Ghost', 'pepper_chinense', 1000000, 110, 1.2, 0.8, 'long', 9, R, 'A long, bent, crocodile-skinned ghost.'],
    ['Viper Naga', 'pepper_chinense', 1300000, 110, 1.1, 0.8, 'long', 7, [130, 18, 22], 'Dark red and heavily folded, often kinked in the middle.'],
    ['Wyrm\'s Breath', 'pepper_chinense', 2100000, 115, 1.0, 0.7, 'lantern', 3, R, 'A small, deeply ribbed pod with a puckered nub for a tail.'],
    ['Purple Jigsaw', 'pepper_chinense', 1100000, 115, 1.1, 0.7, 'lantern', 5, P, 'Folded like crumpled leather, purple-black, with a tail.'],
    ['Peach 7 Pot', 'pepper_chinense', 1000000, 110, 1.2, 0.9, 'lantern', 6, [242, 172, 120], 'Hangs in heavy bunches of dimpled peach lanterns.'],
    ['Aji Cachucha Purple', 'pepper_chinense', 1000, 90, 1.0, 1.1, 'lantern', 4, [226, 96, 48], 'A mild little cap with a wavy brim, purple before it turns.'],
    ['Cambuci', 'pepper_baccatum', 500, 90, 1.3, 1.0, 'lantern', 6, R, 'A crown like the bishop\'s, but rounder and sweet.'],
    ['Cherry Hot', 'pepper_cayenne', 5000, 70, 0.8, 1.1, 'round', 3, R, 'Thick-walled little cherries, the classic for stuffing and pickling.'],
    ['Cascabel', 'pepper_cayenne', 2500, 75, 0.9, 1.0, 'round', 3, [150, 30, 20], 'Dried, the seeds rattle inside like a bell.'],
    ['White Thai', 'pepper_frutescens', 60000, 70, 1.0, 1.0, 'long', 6, [238, 224, 160], 'Upright, creamy and very hot.'],
    ['Thai Long Red', 'pepper_cayenne', 60000, 70, 0.9, 1.1, 'long', 7, R, 'Slim, glossy and heavy-cropping.'],
    ['Italian Bull\'s Horn', 'pepper_cayenne', 0, 80, 1.1, 1.2, 'long', 20, R, 'Big sweet frying peppers, curved like a horn.'],
    ['Goat Horn', 'pepper_cayenne', 5000, 75, 1.0, 1.0, 'long', 14, R, 'Wrinkled and curled right round on itself.'],
    ['Elephant\'s Trunk', 'pepper_cayenne', 500, 80, 1.1, 1.1, 'long', 18, R, 'Long, folded and drooping. No two hang the same way.'],
    ['Hungarian Tomato Pepper', 'pepper_cayenne', 0, 80, 0.9, 1.2, 'bell', 6, R, 'Flat, ribbed and sweet, with very thick walls.'],
    ['Pimento', 'pepper_cayenne', 200, 75, 0.9, 1.1, 'bell', 8, R, 'Heart-shaped, sweet and thick-walled.'],
    ['Yellow Mushroom', 'pepper_chinense', 100000, 95, 1.0, 1.0, 'lantern', 4, Y, 'A hot little toadstool with a crumpled cap.'],
    ['Ember Bush', 'pepper_cayenne', 30000, 75, 0.6, 0.9, 'long', 2.5, R, 'Dark dwarf plant, upright purple pods that turn cream, orange and red.']
  ];
  peps.forEach(([n, t, shu, rd, h, y, shape, size, col, note]) => add(t, n, { photo: { ripenDays: rd }, growth: { heightA: base(t).growth.heightA * h }, yield: { hi: base(t).yield.hi * y, price: shu > 500000 ? 0.09 : shu > 100000 ? 0.06 : shu === 0 ? 0.008 : 0.025, label: shu === 0 ? 'Sweet peppers' : 'Ripe chilies' }, morph: { fruit: { shape, size, color: col } }, traits: { shu }, note: note || undefined }, 'Peppers'));

  // Tomatoes: [name, template, ripenDays, fruit size cm, colour, heightMul, yieldMul, note]
  const RD = [206, 40, 28], YE = [244, 196, 40], BK = [110, 40, 36], GR = [130, 170, 60], OR = [240, 140, 30], PK = [228, 110, 110];
  const toms = [
    ['Sungold', 'tomato_cherry', 40, 2.4, OR, 1.2, 1.1, 'Very sweet orange cherry; splits if watering swings.'],
    ['Sweet 100', 'tomato_cherry', 42, 2.2, RD, 1.2, 1.15, ''],
    ['Black Cherry', 'tomato_cherry', 45, 2.6, BK, 1.2, 1.0, ''],
    ['Yellow Pear', 'tomato_cherry', 45, 2.6, YE, 1.2, 1.05, ''],
    ['Matt\'s Wild Cherry', 'tomato_cherry', 40, 1.4, RD, 1.3, 0.9, 'Near-wild type; disease-tough.'],
    ['Gardener\'s Delight', 'tomato_cherry', 45, 2.6, RD, 1.1, 1.05, ''],
    ['Juliet (grape)', 'tomato_cherry', 45, 3.2, RD, 1.1, 1.1, ''],
    ['Brandywine', 'tomato_beef', 60, 11, PK, 1.2, 0.9, 'Potato-leaf heirloom; legendary flavour, shy yields.'],
    ['Cherokee Purple', 'tomato_beef', 58, 10, [130, 60, 60], 1.1, 0.95, 'Smoky dusky-purple heirloom.'],
    ['Black Krim', 'tomato_beef', 55, 9, BK, 1.0, 0.95, 'Crimean heirloom; darkens with heat and sun.'],
    ['Mortgage Lifter', 'tomato_beef', 60, 12, PK, 1.2, 1.0, ''],
    ['Big Rainbow', 'tomato_beef', 62, 12, [240, 170, 60], 1.2, 0.95, 'Bicolour yellow-red marbling.'],
    ['Kellogg\'s Breakfast', 'tomato_beef', 60, 10, OR, 1.1, 0.95, ''],
    ['Paul Robeson', 'tomato_beef', 55, 9, BK, 1.0, 0.95, ''],
    ['Pineapple', 'tomato_beef', 62, 12, [240, 180, 60], 1.2, 0.9, ''],
    ['Better Boy', 'tomato_beef', 52, 9, RD, 1.1, 1.15, 'Hybrid vigour; reliable.'],
    ['Moneymaker', 'tomato_cherry', 50, 5, RD, 1.1, 1.15, 'Classic greenhouse round tomato.'],
    ['Ailsa Craig', 'tomato_cherry', 50, 5, RD, 1.1, 1.05, ''],
    ['Green Zebra', 'tomato_cherry', 50, 5, GR, 1.0, 1.0, 'Ripe when it turns yellow-green with a slight give.'],
    ['Japanese Black Trifele', 'tomato_cherry', 52, 6, BK, 1.0, 1.0, 'Pear-shaped dark heirloom.'],
    ['San Marzano', 'tomato_det', 55, 7, RD, 1.0, 1.1, 'Plum/paste tomato for sauce. BER-prone.'],
    ['Roma', 'tomato_det', 50, 6, RD, 0.9, 1.1, 'Determinate paste tomato.'],
    ['Amish Paste', 'tomato_det', 55, 8, RD, 1.0, 1.0, ''],
    ['Celebrity', 'tomato_det', 50, 8, RD, 0.9, 1.15, ''],
    ['Early Girl', 'tomato_det', 42, 6, RD, 0.9, 1.05, 'Fast to first ripe fruit.'],
    ['Glacier', 'tomato_det', 40, 4, RD, 0.8, 1.0, 'Cold-tolerant early tomato.'],
    ['Stupice', 'tomato_det', 42, 4, RD, 0.9, 1.0, 'Czech potato-leaf; sets in cool conditions.'],
    ['Principe Borghese', 'tomato_det', 50, 3, RD, 0.9, 1.0, 'Drying tomato.'],
    ['Micro Tom', 'tomato_dwarf', 35, 2, RD, 0.7, 0.8, 'The smallest tomato: about 15 cm tall. Used in plant science labs.'],
    ['Tiny Tim', 'tomato_dwarf', 38, 2, RD, 1.0, 0.9, ''],
    ['Red Robin', 'tomato_dwarf', 38, 2.2, RD, 1.0, 0.9, ''],
    ['Tumbling Tom Yellow', 'tomato_dwarf', 40, 2.5, YE, 1.1, 1.0, 'Cascading basket tomato.'],
    // v1.78: breeding stock with colours, skins and shapes of its own (genes in js/tomato.js)
    ['Indigo Rose', 'tomato_det', 52, 4.2, [120, 26, 40], 1.0, 1.0, 'Bred for the blue pigment in blueberries. Skin goes blue-black wherever the sun hits it.'],
    ['Black Beauty', 'tomato_beef', 60, 9, [60, 26, 44], 1.0, 0.9, 'Among the darkest tomatoes: near-black skin, deep red-brown flesh.'],
    ['Lucid Gem', 'tomato_beef', 60, 8, [236, 160, 50], 1.1, 0.9, 'Black shoulders over a glowing yellow-orange base.'],
    ['Red Zebra', 'tomato_cherry', 50, 4.6, RD, 1.1, 1.05, 'Red with gold flames.'],
    ['Black Zebra', 'tomato_cherry', 52, 4.6, BK, 1.1, 1.0, 'Dusky purple with green stripes.'],
    ['Pink Tie-Dye', 'tomato_beef', 55, 8, [150, 70, 70], 1.0, 0.95, 'Wine-pink with metallic green stripes.'],
    ['Speckled Roman', 'tomato_cherry', 55, 10, RD, 1.0, 1.05, 'Long paste tomato with jagged gold stripes.'],
    ['Banana Legs', 'tomato_det', 50, 10, YE, 0.9, 1.05, 'Long yellow fruit on wispy, drooping leaves.'],
    ['Green Sausage', 'tomato_det', 52, 9, GR, 0.8, 1.0, 'Stubby bush with green and yellow striped sausages.'],
    ['Jersey Devil', 'tomato_cherry', 58, 12, RD, 1.1, 1.0, 'Long and pointed like a chilli, with almost no seeds.'],
    ['Andean Horned', 'tomato_cherry', 62, 14, RD, 1.2, 0.95, 'Horn-shaped paste tomato from the Andes.'],
    ['Oxheart (pink)', 'tomato_beef', 60, 11, PK, 1.2, 0.95, 'Solid, heart-shaped fruit on droopy, thread-like leaves.'],
    ['Costoluto Genovese', 'tomato_beef', 58, 8, RD, 1.15, 1.0, 'Deeply ribbed Italian heirloom: slices look like flowers.'],
    ['Zapotec Pleated', 'tomato_beef', 60, 9, PK, 1.15, 0.9, 'Pleated like a skirt. From Oaxaca.'],
    ['Purple Calabash', 'tomato_beef', 60, 8, [120, 50, 60], 1.1, 0.9, 'Dark, squashed and ruffled, with a taste like red wine.'],
    ['Yellow Stuffer', 'tomato_beef', 58, 8, YE, 1.2, 0.95, 'Hollow, like a sweet pepper: made to be filled.'],
    ['Reisetomate', 'tomato_cherry', 55, 6, RD, 1.05, 0.85, 'The traveller tomato: a cluster of lobes you pull apart by hand.'],
    ['Garden Peach', 'tomato_cherry', 52, 5, YE, 1.1, 1.0, 'Yellow with a pink blush and real fuzz. Keeps for weeks.'],
    ['Angora', 'tomato_cherry', 52, 5, RD, 1.05, 0.95, 'Silver, woolly leaves and stems, fuzzy red fruit.'],
    ['Great White', 'tomato_beef', 58, 10, [244, 232, 190], 1.15, 0.95, 'Ivory beefsteak, mild and melon-like.'],
    ['Snow White cherry', 'tomato_cherry', 45, 2.6, [244, 232, 180], 1.2, 1.05, 'Ivory cherry that turns pale yellow when ripest.'],
    ['Aunt Ruby\'s German Green', 'tomato_beef', 58, 10, GR, 1.15, 0.9, 'Stays green when ripe, with a rose blush at the base.'],
    ['Persimmon', 'tomato_beef', 58, 9.5, OR, 1.1, 0.95, 'Deep orange, looks just like the fruit it is named after.'],
    ['Barry\'s Crazy Cherry', 'tomato_cherry', 45, 2.2, YE, 1.15, 1.1, 'Branching trusses with dozens of pointed yellow fruit.'],
    ['Red Currant (wild)', 'tomato_cherry', 40, 1.1, RD, 1.45, 0.75, 'The wild ancestor: pea-sized, intense, unstoppable.'],
    ['Galápagos Gold (wild)', 'tomato_cherry', 45, 1.3, OR, 1.35, 0.7, 'Orange wild tomato from the Galápagos shore, with lacy leaves.'],
    ['Hairy wild tomato', 'tomato_cherry', 60, 1.8, GR, 1.5, 0.55, 'Mountain relative with sticky hairs and striped green fruit. Only works as the pollen parent.'],
    ['Silvery Fir Tree', 'tomato_det', 48, 7, RD, 0.85, 1.0, 'Lacy, silver-green leaves like a carrot top.'],
    ['Variegated', 'tomato_cherry', 50, 5, RD, 1.0, 0.9, 'Cream-splashed leaves. The splashes hold best in cool weather.'],
    ['Delicious Giant', 'tomato_beef', 66, 14, RD, 1.25, 0.95, 'Grown for the scales: record-size beefsteak genes.'],
    ['New Big Dwarf', 'tomato_dwarf', 60, 7.5, PK, 1.4, 1.0, 'Full-size pink fruit on a knee-high plant. From 1909.'],
    ['Long Keeper', 'tomato_det', 62, 6.5, [226, 122, 62], 0.95, 1.0, 'Pale fruit that keeps on the shelf for months.']
  ];
  toms.forEach(([n, t, rd, size, col, h, y, note]) => add(t, n, { photo: { ripenDays: rd }, growth: { heightA: base(t).growth.heightA * h }, yield: { hi: base(t).yield.hi * y, price: t === 'tomato_beef' ? 0.01 : 0.014 }, morph: { fruit: { shape: 'round', size, color: col } }, note: note || undefined }, 'Tomatoes'));

  // Fruiting veg cultivars
  [['Eggplant: Black Beauty', 'eggplant', { morph: { fruit: { shape: 'oval', size: 18, color: [50, 20, 60] } } }],
   ['Eggplant: Ping Tung Long', 'eggplant', { morph: { fruit: { shape: 'long', size: 28, color: [120, 60, 130] } } }],
   ['Eggplant: Fairy Tale', 'eggplant', { growth: { heightA: 7 }, morph: { fruit: { shape: 'oval', size: 9, color: [150, 90, 160] } } }],
   ['Eggplant: Thai Green', 'eggplant', { morph: { fruit: { shape: 'round', size: 4, color: [120, 170, 90] } } }],
   ['Bean: Provider', 'bean', {}], ['Bean: Blue Lake (pole)', 'bean', { growth: { heightA: 14 }, photo: { harvests: 6 } }],
   ['Bean: Yardlong', 'bean', { stages: { veg: { temp: [20, 28, 34] } }, morph: { fruit: { size: 40 } } }],
   ['Pea: Sugar Snap', 'pea', {}], ['Pea: Oregon Sugar Pod', 'pea', {}],
   ['Okra: Clemson Spineless', 'okra', {}], ['Okra: Red Burgundy', 'okra', { morph: { fruit: { color: [140, 30, 50] } } }]
  ].forEach(([n, t, o]) => add(t, n, o, 'Fruiting veg'));

  // Melons, watermelons and cucumbers: the varieties and their genes live in melons.js
  if (window.MELONS) for (const c in MELONS.C) { const K = MELONS.C[c]; for (const [n, o, x, tier, note] of K.VARS) { const P = K.pheno({ q: Object.fromEntries(Object.entries(K.preset({ id: K.idOf(n) }).q).map(([k, v]) => [k, [v, v]])), g: Object.fromEntries(Object.entries(K.preset({ id: K.idOf(n) }).g).map(([k, v]) => [k, v.split('')])) }), w = c === 'watermelon', cu = c === 'cucumber';
    const s = add(cu ? 'cucumber' : 'melon', n, Object.assign({ id: K.idOf(n) }, w ? { latin: 'Citrullus lanatus', growth: { heightA: 5.4, maxNodes: 34 } } : {}, { photo: Object.assign({ ripenDays: x.d }, x.harv ? { harvests: x.harv, setDays: 6 } : {}, cu ? { pollination: x.bee ? 'insect' : 'none' } : {}), yield: Object.assign({ fresh: x.fresh || (w ? 40 : cu ? 25 : x.unit ? 22 : 20) }, w ? { label: 'Watermelons' } : {}), morph: { fruit: { shape: P.AS > 2.2 ? 'cuke' : P.AS < 1.3 && cu ? 'round' : 'melon', size: +Math.max(2, P.L).toFixed(1), color: P.c1, unripe: P.un } }, note }, x.fp ? { footprint: x.fp } : {}), 'Melons & cucumbers');
    if (x.seed) s.seedCost = x.seed; if (w) s.notes = s.notes.filter(t => !/slings/.test(t)).concat('A vine that runs over the floor. Male flowers open first: brush their pollen onto the females, the ones with a tiny melon behind the petals.', 'Ripe when the curl of tendril beside the fruit is dry and the pale patch underneath has turned butter yellow.'); s.melo = c; s.tier = tier; } }

  // Pumpkins, squash and corn
  if (window.GOURDS) for (const [n, sp, o, x, note] of GOURDS.VARS) { const P = GOURDS.pheno(GOURDS.preset({ id: GOURDS.idOf(sp, n) })), m = GOURDS.MORE[n] || [2, ''];
    const s = add('squash_' + sp, n, { id: GOURDS.idOf(sp, n), photo: Object.assign({ ripenDays: x.d }, x.harv ? { harvests: x.harv } : {}), growth: P.bush ? { maxNodes: 20 } : {}, yield: Object.assign({ label: n.split(':')[0] === 'Pumpkin' ? 'Pumpkins' : n.split(':')[0] === 'Gourd' ? 'Gourds' : n.split(':')[0] === 'Zucchini' ? 'Zucchini' : 'Squash', hi: 0.6 * (x.y || 1) }, x.fresh ? { fresh: x.fresh } : {}), footprint: x.fp || base('squash_' + sp).footprint * (P.bush ? 0.75 : 1), morph: { fruit: { size: Math.round(10 * Math.cbrt(P.KG * 1.9)), color: P.c1, unripe: P.un } }, note }, 'Pumpkins & corn');
    if (x.seed) s.seedCost = x.seed; s.gourd = 1; s.tier = m[0]; if (x.zuc) { s.zuc = 1; s.yield.fresh = 22; s.notes = [note, 'Pick them young, every two or three days: the plant stops flowering once one fruit is left to grow old.', 'Male and female flowers on one plant. Indoors, pick a male, peel back its petals and dab the females.', 'Huge, prickly leaves: one plant fills a square metre.']; } }
  if (window.MAIZE) for (const [n, o, x, note] of MAIZE.VARS) { const G = MAIZE.preset({ id: KEEP_ID['corn|' + n] || slug('corn_' + n) }), m = MAIZE.MORE[n] || [2, ''], sw = x.kind === 'sweet';
    const s = add('corn', n, { photo: { ripenDays: x.d }, growth: { heightA: 14 * (o.HT || 1) }, yield: { hi: 0.55 * (x.y || 1), fresh: sw ? 8 : 1.6 }, morph: { fruit: { size: o.EL || 17, color: MAIZE.pheno(G).pal[0].c.map(Math.round) } }, note }, 'Pumpkins & corn');
    s.maize = 1; s.tier = m[0]; if (sw) s.notes.unshift('Sweet corn: pick it when the silks turn brown and a kernel squirts milk.'); else s.notes.unshift('Dry corn: leave the ears on until the husks are papery.'); }

  // Strawberries
  [['Albion', 1, 3.2], ['Seascape', 1, 3.0], ['San Andreas', 1.05, 3.3], ['Mara des Bois', 0.85, 2.4], ['Alpine (Fragaria vesca)', 0.6, 1.4]].forEach(([n, y, sz]) => add('strawberry_dn', 'Strawberry: ' + n, { yield: { hi: 0.4 * y, price: n.includes('Alpine') || n.includes('Mara') ? 0.04 : 0.02 }, morph: { fruit: { shape: 'berry', size: sz, color: [200, 22, 34] } } }, 'Fruit'));

  // Herbs and greens
  [['Thai basil', [90, 120, 60]], ['Purple basil (Dark Opal)', [90, 40, 70]], ['Lemon basil', [110, 160, 70]], ['Holy basil (Tulsi)', [80, 120, 60]], ['Cinnamon basil', [80, 120, 70]]].forEach(([n, c]) => add('basil_genovese', n, { morph: { leafColor: c }, category: n.includes('Tulsi') ? 'Medicinal & ethnobotanical' : 'Herbs' }));
  const herbs = [
    ['Peppermint', 'Mentha × piperita', 'Lamiaceae', 'opposite', [56, 112, 56], 'Spreads aggressively; give it its own pot.'],
    ['Spearmint', 'Mentha spicata', 'Lamiaceae', 'opposite', [72, 136, 60], ''],
    ['Lemon balm', 'Melissa officinalis', 'Lamiaceae', 'opposite', [96, 150, 70], 'Calming tea herb.'],
    ['Oregano', 'Origanum vulgare', 'Lamiaceae', 'opposite', [70, 112, 60], 'Flavour concentrates under bright, dry conditions.'],
    ['Thyme', 'Thymus vulgaris', 'Lamiaceae', 'opposite', [80, 110, 70], 'Hates wet roots; let it dry between waterings.'],
    ['Rosemary', 'Salvia rosmarinus', 'Lamiaceae', 'opposite', [60, 96, 70], 'Woody; slow from seed.'],
    ['Sage', 'Salvia officinalis', 'Lamiaceae', 'opposite', [120, 140, 110], ''],
    ['Parsley', 'Petroselinum crispum', 'Apiaceae', 'alternate', [50, 120, 40], 'Biennial: no bolting in its first year.'],
    ['Chives', 'Allium schoenoprasum', 'Amaryllidaceae', 'rosette', [60, 120, 50], 'Cut-and-come-again; regrows from the base.'],
    ['Stevia', 'Stevia rebaudiana', 'Asteraceae', 'opposite', [80, 130, 60], 'Sweetness peaks just before flowering.'],
    ['Lemongrass', 'Cymbopogon citratus', 'Poaceae', 'rosette', [110, 160, 80], 'Tropical grass; loves heat.']
  ];
  herbs.forEach(([n, latin, fam, phy, col, note]) => add('leafy_herb', n, { latin, family: fam, morph: { phyllo: phy, leafColor: col, leaf: n === 'Chives' || n === 'Lemongrass' ? 'strap' : n === 'Parsley' ? 'fern' : 'ovate', flower: 'none' }, yield: { label: 'Fresh herbs', price: 0.03 }, note: note || undefined }, 'Herbs'));
  add('basil_genovese', 'Cilantro', { latin: 'Coriandrum sativum', family: 'Apiaceae', photo: { boltAboveHours: 13, boltAge: 30 }, stages: { veg: { temp: [12, 19, 25] } }, morph: { leaf: 'fern', phyllo: 'alternate', leafColor: [70, 140, 60] }, note: 'Bolts quickly with long days or heat. Sow every 2–3 weeks.' }, 'Herbs');
  add('basil_genovese', 'Dill', { latin: 'Anethum graveolens', family: 'Apiaceae', photo: { boltAboveHours: 14, boltAge: 40 }, morph: { leaf: 'fern', phyllo: 'alternate', leafColor: [90, 140, 80] } }, 'Herbs');
  const greens = [
    ['Lettuce: Romaine (Parris Island)', 1.2, [80, 150, 60], 'head'], ['Lettuce: Lollo Rosso', 0.8, [150, 60, 60], 'head'], ['Lettuce: Oakleaf', 0.9, [100, 160, 60], 'head'],
    ['Lettuce: Iceberg', 1.4, [150, 200, 110], 'head'], ['Lettuce: Little Gem', 0.6, [90, 160, 70], 'head'],
    ['Spinach: Bloomsdale', 0.7, [40, 100, 40], 'head'], ['Bok choy', 1.3, [90, 160, 80], 'head'], ['Napa cabbage', 2.5, [170, 210, 130], 'head'],
    ['Kale: Lacinato (Dinosaur)', 1.2, [40, 76, 60], 'leaf'], ['Kale: Red Russian', 1.0, [80, 100, 80], 'leaf'], ['Swiss chard: Bright Lights', 1.1, [50, 110, 50], 'leaf'],
    ['Arugula', 0.5, [60, 120, 50], 'leaf'], ['Mizuna', 0.6, [70, 140, 60], 'leaf'], ['Collard greens', 1.3, [50, 96, 70], 'leaf'], ['Watercress', 0.4, [40, 110, 40], 'leaf']
  ];
  greens.forEach(([n, m, c, kind]) => {
    if (kind === 'head') add('lettuce_butter', n, { photo: { harvestMass: 12 * m, boltTemp: n.includes('Spinach') ? 22 : 24, boltAboveHours: n.includes('Spinach') ? 14 : 16 }, growth: { lue: 0.55 * ({ 'Napa cabbage': 1.45, 'Bok choy': 1.4 }[n] || 1) }, morph: { leafColor: c } }, 'Leafy greens');
    else add('basil_genovese', n, { latin: 'Brassica / Beta spp.', family: 'Brassicaceae', stages: { seedling: base('lettuce_butter').stages.seedling, veg: base('lettuce_butter').stages.veg, flower: base('lettuce_butter').stages.flower }, photo: { boltAboveHours: n.includes('Arugula') || n.includes('Mizuna') ? 14 : 99, harvestFromDay: 30 }, morph: { leaf: 'rosette', phyllo: 'rosette', leafColor: c, flower: 'none' }, yield: { label: 'Fresh greens', price: 0.012 }, training: [] }, 'Leafy greens');
  });

  // Microgreens: [name, harvest day, colour, price per g, note]
  const micro = [['Radish', 8, [120, 170, 80], 0.04, 'Spicy; pink stems on some varieties.'], ['Broccoli', 10, [90, 150, 70], 0.06, 'High in sulforaphane.'], ['Sunflower', 10, [110, 170, 60], 0.04, 'Soak seed first; nutty crunch.'], ['Pea shoots', 12, [80, 150, 70], 0.04, ''], ['Wheatgrass', 9, [100, 170, 60], 0.03, ''], ['Red amaranth', 14, [170, 40, 70], 0.08, 'Slow and delicate; magenta stems.'], ['Mustard', 9, [110, 160, 70], 0.05, ''], ['Kale', 10, [80, 130, 80], 0.05, ''], ['Beet (Bull\'s Blood)', 14, [150, 40, 50], 0.07, ''], ['Cilantro', 18, [90, 150, 70], 0.09, 'Slow germinator.'], ['Basil', 16, [90, 150, 60], 0.09, ''], ['Arugula', 9, [90, 150, 70], 0.05, ''], ['Red cabbage', 10, [110, 90, 140], 0.05, 'Purple cotyledons.'], ['Kohlrabi (purple)', 10, [120, 100, 140], 0.05, ''], ['Mizuna', 10, [100, 160, 70], 0.05, ''], ['Chia', 10, [100, 160, 70], 0.06, 'Mucilaginous seed; grow on a mat.'], ['Buckwheat', 9, [110, 170, 70], 0.04, ''], ['Popcorn shoots', 9, [236, 220, 120], 0.06, 'Grown in the dark: sweet yellow shoots.'], ['Leek', 16, [90, 140, 80], 0.08, ''], ['Fenugreek', 10, [100, 160, 70], 0.05, ''], ['Shiso (red)', 18, [130, 40, 70], 0.1, '']];
  micro.forEach(([n, d, c, price, note]) => add('micro', 'Microgreens: ' + n, { photo: { harvestDay: d }, morph: { leafColor: c }, yield: { price }, note: note || undefined }, 'Microgreens'));

  // Roots and tubers
  const roots = [
    ['Radish: Cherry Belle', 'Raphanus sativus', 25, 3, [210, 40, 60], 'round', 3, 'rosette', 'Ready in under 4 weeks. Gets pithy if left.'],
    ['Radish: French Breakfast', 'Raphanus sativus', 25, 3, [220, 80, 100], 'long', 5, 'rosette', ''],
    ['Carrot: Nantes', 'Daucus carota', 70, 8, [236, 120, 30], 'long', 15, 'fern', 'Needs deep, loose medium.'],
    ['Carrot: Paris Market', 'Daucus carota', 60, 6, [236, 120, 30], 'round', 4, 'fern', 'Round carrot for shallow pots.'],
    ['Beet: Detroit Dark Red', 'Beta vulgaris', 55, 10, [120, 20, 40], 'round', 6, 'rosette', ''],
    ['Turnip: Purple Top', 'Brassica rapa', 50, 12, [210, 200, 220], 'round', 7, 'rosette', ''],
    ['Potato: Yukon Gold', 'Solanum tuberosum', 90, 50, [214, 180, 110], 'round', 6, 'pinnate', 'Hill up stems; tubers form along buried stem. Long nights encourage tuberisation.'],
    ['Potato: Purple Majesty', 'Solanum tuberosum', 95, 45, [80, 40, 90], 'round', 6, 'pinnate', ''],
    ['Garlic (hardneck)', 'Allium sativum', 210, 8, [236, 230, 220], 'bulb', 5, 'strap', 'Needs about 6 weeks of cold (vernalisation) to split into cloves.'],
    ['Onion: Walla Walla', 'Allium cepa', 120, 20, [214, 170, 110], 'bulb', 8, 'strap', 'Long-day onion: bulbs once days pass about 14 h.'],
    ['Ginger', 'Zingiber officinale', 240, 30, [214, 180, 120], 'rhizome', 8, 'strap', 'Tropical rhizome; warm, humid and shaded.'],
    ['Turmeric', 'Curcuma longa', 270, 35, [236, 140, 30], 'rhizome', 8, 'paddle', 'Rhizome harvested when leaves die back. A traditional medicinal spice.'],
    ['Sweet potato: Beauregard', 'Ipomoea batatas', 110, 60, [200, 100, 60], 'long', 12, 'ovate', 'Heat-loving vine; roots bulk in warm media.'],
    ['Ashwagandha', 'Withania somnifera', 160, 12, [200, 170, 130], 'long', 12, 'ovate', 'Ayurvedic adaptogen; roots harvested at 150–180 days.'],
    ['Valerian', 'Valeriana officinalis', 200, 15, [190, 160, 120], 'rhizome', 6, 'fern', 'Root used as a traditional sleep aid; earthy-smelling.'],
    ['Ginseng (American)', 'Panax quinquefolius', 400, 6, [230, 210, 170], 'long', 8, 'palmate', 'Deep-shade forest plant: PPFD under 200. Roots take 4–6 years from seed, so growers plant 3-year rootlets.'],
    ['Kava', 'Piper methysticum', 400, 60, [190, 160, 110], 'rhizome', 15, 'ovate', 'Pacific shrub grown for its root; harvested after 3+ years, so start from an established rooted cutting. Shade and high humidity.'],
    ['Saffron crocus', 'Crocus sativus', 75, 1, [140, 60, 160], 'bulb', 3, 'strap', 'Grown from corms. Each flower gives 3 red stigmas; about 150 flowers per gram of saffron.']
  ];
  // growth-rate calibration so quick roots hit their real days to harvest under good care (measured with GAME.growTest)
  const RATE = { 'Radish': 2.15, 'Turnip': 1.8, 'Beet': 1.3 };
  roots.forEach(([n, latin, days, mass, col, shape, size, leaf, note]) => {
    const rk = Object.keys(RATE).find(k => n.startsWith(k)), stock = /Ginseng|Kava/.test(n);
    const shade = n.includes('Ginseng') ? 0.25 : n.includes('Kava') ? 0.5 : 1;
    const hot = /Ginger|Turmeric|Sweet potato|Kava|Ashwagandha/.test(n);
    add('root', n, {
      latin, photo: { harvestMass: mass, minDays: Math.round(days * 0.75), boltAboveHours: n.includes('Radish') ? 15 : 99, boltTemp: hot ? 40 : 27 }, footprint: mass > 20 ? 0.4 : 0.1,
      stages: hot ? { seedling: { temp: [20, 27, 33], night: 21, rh: [65, 85] }, veg: { temp: [20, 27, 33], night: 21, rh: [65, 85], ppfd: [150 * shade, 400 * shade, 900 * shade] }, flower: { temp: [20, 27, 33], night: 21 } } : shade < 1 ? { veg: { ppfd: [60, 150, 300] } } : {},
      growth: { internodeHours: Math.max(30, Math.min(160, days * 0.8)), lue: stock ? 0.3 : 0.55 * (rk ? RATE[rk] : 1), startMass: stock ? 10 : 0.06 }, start: stock ? (n.includes('Kava') ? 'rooted cutting' : 'rootlet') : null,
      yield: { label: n.includes('Saffron') ? 'Saffron (dried stigmas)' : 'Roots', fresh: n.includes('Saffron') ? 0.05 : 9, unit: n.includes('Saffron') ? 'g dry' : 'g fresh', price: n.includes('Saffron') ? 600 : n.includes('Ginseng') ? 0.3 : n.includes('Kava') ? 0.05 : /Ashwagandha|Valerian|Turmeric/.test(n) ? 0.03 : 0.004 },
      morph: { leaf, root: { color: col, shape, size } }, category: /Ashwagandha|Valerian|Ginseng|Kava|Turmeric/.test(n) ? 'Medicinal & ethnobotanical' : 'Roots & tubers', note: note || undefined
    });
  });

  // Fruit trees and tropicals: [name, template, latin, juvenile days, ripen days, fruit shape, size cm, colour, price/g, note]
  const trees = [
    ['Durian: Musang King (D197)', 'tree_tropical', 'Durio zibethinus', 1460, 110, 'durian', 22, [150, 150, 60], 0.025, 'Malaysia\'s most prized durian: bitter-sweet golden flesh. Grafted trees fruit in 4–5 years. Flowers open at night and are bat-pollinated.'],
    ['Durian: D24 (Sultan)', 'tree_tropical', 'Durio zibethinus', 1460, 105, 'durian', 20, [140, 150, 70], 0.015, 'Classic creamy, bittersweet Malaysian clone.'],
    ['Durian: Black Thorn (D200)', 'tree_tropical', 'Durio zibethinus', 1600, 115, 'durian', 20, [120, 130, 60], 0.035, 'Orange-red flesh; the tip of each spike is black.'],
    ['Durian: Monthong', 'tree_tropical', 'Durio zibethinus', 1460, 120, 'durian', 26, [160, 160, 70], 0.008, 'Thai export durian: mild, large, meaty.'],
    ['Durian: Red Prawn (D175)', 'tree_tropical', 'Durio zibethinus', 1460, 100, 'durian', 18, [150, 140, 60], 0.02, 'Sweet, reddish-orange flesh.'],
    ['Mangosteen', 'tree_tropical', 'Garcinia mangostana', 2500, 110, 'round', 6, [80, 30, 60], 0.02, 'Notoriously slow: 7+ years from seed. Needs constant warmth.'],
    ['Rambutan', 'tree_tropical', 'Nephelium lappaceum', 1100, 100, 'spikyball', 5, [210, 40, 40], 0.015, ''],
    ['Mango (dwarf Pickering)', 'tree_tropical', 'Mangifera indica', 730, 110, 'oval', 10, [240, 170, 50], 0.006, 'Dwarf cultivar suited to containers. Dry, cool spell triggers flowering.'],
    ['Papaya: Red Lady', 'herb_tropical', 'Carica papaya', 270, 140, 'oval', 18, [240, 150, 50], 0.004, 'Fast tropical "tree" with a single trunk; fruits under 1 year.'],
    ['Banana: Dwarf Cavendish', 'herb_tropical', 'Musa acuminata (AAA)', 300, 90, 'banana', 15, [236, 210, 60], 0.003, 'One bunch per stem; the stem is cut after harvest and a sucker replaces it.'],
    ['Banana: Super Dwarf Cavendish', 'herb_tropical', 'Musa acuminata (AAA)', 280, 90, 'banana', 12, [236, 210, 60], 0.003, 'About 1 m tall; ideal for a tent.'],
    ['Banana: Dwarf Red', 'herb_tropical', 'Musa acuminata (AAA)', 360, 100, 'banana', 14, [170, 50, 50], 0.006, ''],
    ['Pineapple: MD2', 'herb_tropical', 'Ananas comosus', 450, 150, 'pineapple', 16, [220, 170, 50], 0.004, 'One fruit per plant after 15–24 months; ethylene can force flowering.'],
    ['Dragon fruit (white flesh)', 'herb_tropical', 'Selenicereus undatus', 400, 35, 'dragon', 10, [214, 40, 110], 0.012, 'Climbing cactus; flowers open for one night. Hand-pollinate for big fruit.'],
    ['Dragon fruit (red flesh)', 'herb_tropical', 'Selenicereus costaricensis', 420, 35, 'dragon', 9, [200, 30, 100], 0.015, ''],
    ['Meyer lemon', 'tree_subtrop', 'Citrus × meyeri', 365, 200, 'round', 7, [244, 210, 40], 0.006, 'The easiest indoor citrus. Needs acidic feed with extra iron.'],
    ['Calamansi', 'tree_subtrop', 'Citrus × microcarpa', 365, 180, 'round', 3, [240, 160, 30], 0.01, ''],
    ['Kumquat (Nagami)', 'tree_subtrop', 'Citrus japonica', 400, 200, 'oval', 3.5, [244, 140, 30], 0.01, 'Eat skin and all.'],
    ['Key lime', 'tree_subtrop', 'Citrus × aurantiifolia', 365, 170, 'round', 4, [180, 200, 60], 0.008, ''],
    ['Yuzu', 'tree_subtrop', 'Citrus junos', 600, 200, 'round', 6, [240, 200, 40], 0.03, 'Prized Japanese aromatic citrus.'],
    ['Fig: Brown Turkey', 'tree_subtrop', 'Ficus carica', 180, 75, 'fig', 5, [110, 60, 70], 0.012, 'Common figs set fruit without pollination.'],
    ['Fig: Chicago Hardy', 'tree_subtrop', 'Ficus carica', 180, 70, 'fig', 4, [90, 50, 70], 0.012, ''],
    ['Avocado: Hass', 'tree_subtrop', 'Persea americana', 1100, 240, 'oval', 9, [50, 60, 40], 0.006, 'Grafted trees fruit in 3–4 years; seedlings take 10+.'],
    ['Coffee: Arabica (Typica)', 'tree_subtrop', 'Coffea arabica', 1000, 240, 'cherry', 1.4, [180, 30, 30], 0.03, 'Understory shrub: likes 400–700 PPFD and 18–24 °C. Self-fertile.'],
    ['Coffee: Geisha', 'tree_subtrop', 'Coffea arabica', 1100, 250, 'cherry', 1.4, [180, 30, 30], 0.12, 'Elongated leaves; the most expensive coffee in the world.'],
    ['Cacao: Criollo', 'tree_tropical', 'Theobroma cacao', 1100, 160, 'cacao', 18, [200, 140, 40], 0.01, 'Flowers grow straight from the trunk (cauliflory). Tiny midges pollinate; hand-pollinate indoors.'],
    ['Blueberry: Top Hat', 'tree_subtrop', 'Vaccinium corymbosum hybrid', 300, 60, 'berry_round', 1.2, [60, 70, 140], 0.03, 'Dwarf blueberry. Needs very acidic media (pH 4.5–5.5) and ammonium nitrogen.'],
    ['Miracle fruit', 'tree_tropical', 'Synsepalum dulcificum', 900, 40, 'cherry', 2, [200, 30, 30], 0.2, 'Makes sour foods taste sweet. Needs acidic media.'],
    ['Passionfruit (purple)', 'herb_tropical', 'Passiflora edulis', 300, 80, 'round', 6, [80, 30, 60], 0.01, 'Vigorous vine; carpenter bees pollinate, so hand-pollinate indoors.'],
    ['Vanilla orchid', 'herb_tropical', 'Vanilla planifolia', 1100, 270, 'bean', 18, [60, 50, 30], 0.6, 'Climbing orchid. Each flower must be hand-pollinated the morning it opens; pods cure for months.']
  ];
  /* Long-lived crops are bought as nursery stock, the way growers really start them: a grafted tree near bearing age,
     a banana sucker, a pineapple crown, a rooted cutting. These are the days from planting that stock to first flowers
     (a seedling would take years). Papaya is the exception: it is grown from seed and fruits in its first year. */
  const STOCK = { 'Durian': [300, 'grafted tree'], 'Mangosteen': [420, 'grafted tree'], 'Rambutan': [240, 'grafted tree'], 'Mango': [120, 'grafted tree'], 'Papaya': [150, null],
    'Banana: Dwarf Cavendish': [240, 'sucker'], 'Banana: Super Dwarf Cavendish': [210, 'sucker'], 'Banana: Dwarf Red': [300, 'sucker'], 'Pineapple': [270, 'crown'], 'Dragon fruit': [200, 'rooted cutting'],
    'Meyer lemon': [45, 'grafted tree'], 'Calamansi': [45, 'grafted tree'], 'Kumquat': [60, 'grafted tree'], 'Key lime': [45, 'grafted tree'], 'Yuzu': [150, 'grafted tree'], 'Fig': [30, 'rooted cutting'],
    'Avocado': [240, 'grafted tree'], 'Coffee: Arabica': [180, 'nursery plant'], 'Coffee: Geisha': [210, 'nursery plant'], 'Cacao': [240, 'grafted tree'], 'Blueberry': [30, 'nursery plant'], 'Miracle fruit': [90, 'nursery plant'],
    'Passionfruit': [150, 'rooted cutting'], 'Vanilla': [365, 'rooted cutting'] };
  const stockOf = n => { const k = Object.keys(STOCK).filter(k => n.startsWith(k)).sort((a, b) => b.length - a.length)[0]; return k ? STOCK[k] : null; };
  trees.forEach(([n, t, latin, juv, rd, shape, size, col, price, note]) => {
    const st = stockOf(n); if (st) juv = st[0];
    const acid = /Blueberry|Miracle|lemon|Calamansi|Kumquat|lime|Yuzu/i.test(n);
    add(t, n, {
      latin, photo: { flowerAtDay: juv, ripenDays: rd, pollination: /Fig|Banana|Pineapple|Coffee|lemon|Calamansi|Kumquat|lime|Yuzu|Blueberry|Papaya/.test(n) ? 'self' : 'insect', harvests: /Banana|Pineapple/.test(n) ? 1 : 99 },
      ph: acid ? { soil: [4.8, 5.8], coco: [5.0, 5.8], hydro: [5.0, 5.8] } : {},
      yield: { price, label: n.split(':')[0].split(' (')[0] }, morph: { leaf: /Banana|Papaya/.test(n) ? (n.includes('Papaya') ? 'lobed' : 'paddle') : n.includes('Pineapple') ? 'strap' : n.includes('Dragon') ? 'cactus' : /Fig/.test(n) ? 'lobed' : 'ovate', fruit: { shape, size, color: col } },
      category: /Miracle/.test(n) ? 'Medicinal & ethnobotanical' : 'Fruit & trees', note, start: st ? st[1] : null
    });
  });

  // Medicinal and ethnobotanical leaf/flower crops
  const leafy = [
    ['Kratom: Red Vein', 'leaf_shrub', 'Mitragyna speciosa', 'Rubiaceae', 180, 0.12, [60, 90, 40], 'Southeast Asian tree in the coffee family. Huge glossy leaves; loves heat, humidity and rich soil. Red/green/white "vein" refers to leaf maturity at harvest.'],
    ['Kratom: Green Vein', 'leaf_shrub', 'Mitragyna speciosa', 'Rubiaceae', 180, 0.12, [50, 100, 40], ''],
    ['Kratom: White Vein', 'leaf_shrub', 'Mitragyna speciosa', 'Rubiaceae', 160, 0.12, [70, 120, 50], ''],
    ['Coca', 'leaf_shrub', 'Erythroxylum coca', 'Erythroxylaceae', 540, 0.1, [60, 110, 50], 'Andean shrub; leaves traditionally chewed or brewed as mate de coca. Leaves picked 3–4 times a year after about 18 months. Controlled in most countries.'],
    ['Tea: Camellia sinensis var. sinensis', 'leaf_shrub', 'Camellia sinensis', 'Theaceae', 730, 0.08, [40, 80, 40], 'Pluck "two leaves and a bud". Strongly acid-loving (pH 4.5–5.5).'],
    ['Tea: Camellia sinensis var. assamica', 'leaf_shrub', 'Camellia sinensis', 'Theaceae', 600, 0.08, [50, 90, 40], 'Large-leaf Assam tea; more heat-tolerant.'],
    ['Moringa', 'leaf_shrub', 'Moringa oleifera', 'Moringaceae', 60, 0.04, [80, 140, 60], 'Extremely fast tropical tree; nutrient-dense leaves.'],
    ['Yerba mate', 'leaf_shrub', 'Ilex paraguariensis', 'Aquifoliaceae', 900, 0.05, [40, 90, 40], ''],
    ['Damiana', 'leaf_shrub', 'Turnera diffusa', 'Passifloraceae', 120, 0.08, [80, 120, 60], 'Aromatic Mexican shrub used in traditional teas.'],
    ['Salvia divinorum', 'leaf_shrub', 'Salvia divinorum', 'Lamiaceae', 90, 0.2, [70, 140, 60], 'Mazatec sage. Grown from cuttings, rarely sets seed. Wants shade, humidity over 70% and soft water. Controlled in many places.'],
    ['Kanna', 'leaf_shrub', 'Sceletium tortuosum', 'Aizoaceae', 150, 0.15, [110, 150, 90], 'South African succulent groundcover; leaves are traditionally fermented. Hates wet roots.'],
    ['Aloe vera', 'leaf_shrub', 'Aloe barbadensis miller', 'Asphodelaceae', 365, 0.01, [100, 150, 110], 'Succulent; harvest outer leaves. Let media dry fully.'],
    ['Gotu kola', 'leaf_shrub', 'Centella asiatica', 'Apiaceae', 45, 0.04, [70, 140, 50], ''],
    ['Tobacco: Virginia Gold', 'leaf_shrub', 'Nicotiana tabacum', 'Solanaceae', 50, 0.02, [100, 150, 70], 'Top the flower head and remove suckers to push size into the leaves. Air- or flue-cured.'],
    ['Tobacco: Burley', 'leaf_shrub', 'Nicotiana tabacum', 'Solanaceae', 50, 0.02, [110, 160, 80], ''],
    ['Tobacco: Mapacho (N. rustica)', 'leaf_shrub', 'Nicotiana rustica', 'Solanaceae', 45, 0.03, [80, 130, 60], 'Short, strong Amazonian tobacco used ceremonially.']
  ];
  // perennial leaf shrubs arrive as rooted cuttings or potted plants; the day is when they are settled enough for a first pick
  const SHRUB = { 'Kratom': 75, 'Coca': 150, 'Tea: Camellia sinensis var. sinensis': 180, 'Tea: Camellia sinensis var. assamica': 150, 'Yerba mate': 180, 'Damiana': 60, 'Salvia divinorum': 45, 'Kanna': 60, 'Aloe vera': 60 };
  leafy.forEach(([n, t, latin, fam, harvestDay, price, col, note]) => {
    const acid = /Tea|Yerba/.test(n), dry = /Kanna|Aloe/.test(n), shade = /Salvia|Gotu|Tea/.test(n), annual = /Tobacco|Gotu|Moringa/.test(n);
    const sk = Object.keys(SHRUB).find(k => n.startsWith(k)); if (sk && !annual) harvestDay = SHRUB[sk];
    add(t, n, {
      latin, family: fam, photo: { harvestFromDay: harvestDay, boltAboveHours: n.includes('Tobacco') ? 0 : 99, boltAge: n.includes('Tobacco') ? 70 : 9999 },
      ph: acid ? { soil: [4.5, 5.5], coco: [4.8, 5.6], hydro: [4.8, 5.6] } : {},
      stages: dry ? { veg: { rh: [35, 55] } } : shade ? { veg: { ppfd: [120, 300, 600] } } : {},
      growth: annual ? { startMass: 0.06, lue: 0.6, internodeHours: 50, sla: 0.035 } : {},
      seedCost: annual ? 2 : 25, yield: { price, label: n.includes('Aloe') ? 'Aloe leaves (fresh)' : 'Dried leaf', fresh: n.includes('Aloe') ? 20 : 1, unit: n.includes('Aloe') ? 'g fresh' : 'g dry' },
      morph: { leaf: n.includes('Aloe') ? 'strap' : n.includes('Kanna') ? 'ovate' : n.includes('Moringa') ? 'pinnate' : n.includes('Gotu') ? 'rosette' : 'ovate', phyllo: n.includes('Aloe') ? 'rosette' : /Kratom|Salvia|Coca|Tea/.test(n) ? 'opposite' : 'alternate', leafColor: col, flower: n.includes('Tobacco') ? 'spike' : 'none', tree: !annual && !n.includes('Aloe') },
      training: n.includes('Tobacco') ? ['deflower', 'sucker'] : ['pinch'], category: 'Medicinal & ethnobotanical', note: note || undefined,
      start: annual ? null : n.includes('Aloe') ? 'potted plant' : 'rooted cutting'
    });
  });
  const flw = [
    ['Chamomile (German)', 'Matricaria chamomilla', [250, 250, 240], 2, 0.15, 'Tea flowers picked when petals are flat; relaxing apigenin-rich tea.'],
    ['Calendula', 'Calendula officinalis', [244, 150, 30], 5, 0.08, 'Resinous orange flowers used in skin salves.'],
    ['Echinacea purpurea', 'Echinacea purpurea', [200, 90, 150], 9, 0.1, 'Coneflower; aerial parts and roots used traditionally for colds.'],
    ['Lavender: Munstead', 'Lavandula angustifolia', [140, 110, 200], 1.2, 0.12, 'Dry roots, lean media, full sun. Overwatering kills it.'],
    ['Lavender: Grosso', 'Lavandula × intermedia', [130, 100, 200], 1.5, 0.08, 'Lavandin; very high oil yield.'],
    ['St John\'s wort', 'Hypericum perforatum', [244, 210, 40], 2, 0.1, 'Flowering tops harvested at full bloom.'],
    ['Feverfew', 'Tanacetum parthenium', [250, 250, 240], 1.6, 0.08, 'Traditionally used for migraines.'],
    ['Yarrow', 'Achillea millefolium', [240, 240, 230], 4, 0.06, ''],
    ['Passionflower (maypop)', 'Passiflora incarnata', [170, 130, 210], 7, 0.1, 'Vine; leaves and flowers brewed as a calming tea.'],
    ['Wild dagga', 'Leonotis leonurus', [240, 110, 30], 4, 0.1, 'Lion\'s tail: orange whorled flowers on tall stems.'],
    ['Blue cornflower', 'Centaurea cyanus', [70, 100, 220], 3, 0.1, ''],
    ['Breadseed poppy (Hens and Chicks)', 'Papaver somniferum', [210, 120, 160], 9, 0.05, 'Grown for culinary poppy seed and ornamental pods. Cool-season, long-day annual; hates transplanting. Product here: dried seed heads. Cultivation of this species is restricted in some countries.'],
    ['Hops: Cascade', 'Humulus lupulus', [170, 210, 110], 3, 0.06, 'Cannabaceae vine: short-day flowering cones, like its cousin cannabis.'],
    ['Hops: Saaz', 'Humulus lupulus', [170, 210, 110], 2.5, 0.07, 'Noble Czech aroma hop.']
  ];
  flw.forEach(([n, latin, col, size, price, note]) => {
    const isPoppy = n.includes('poppy'), isHop = n.includes('Hops'), lav = n.includes('Lavender');
    if (isHop) { add('cannabis_photo', n, { latin, family: 'Cannabaceae', yield: { label: 'Dried hop cones', price, hi: 0.4 }, growth: { heightA: 11, stretch: 1.6 }, morph: { leaf: 'lobed', leafColor: [70, 120, 50], flower: 'cone' }, photo: { flowerDays: 50 }, traits: undefined, category: 'Medicinal & ethnobotanical', note }); return; }
    add('flower_herb', n, {
      latin, photo: isPoppy ? { flowerAtNodes: 10, setDays: 5, ripenDays: 30, harvests: 1 } : {},
      stages: isPoppy ? { veg: { temp: [10, 18, 25], night: 10 }, flower: { temp: [10, 18, 25], night: 10 }, fruit: { temp: [10, 19, 26], night: 10 } } : lav ? { veg: { rh: [35, 55] }, flower: { rh: [35, 50] } } : {},
      ph: lav ? { soil: [6.5, 7.5] } : {},
      morph: { leaf: /Echinacea|Passion|dagga|Feverfew|St John|Cornflower/.test(n) ? 'ovate' : isPoppy ? 'ovate' : 'fern', leafColor: isPoppy ? [120, 150, 130] : lav ? [116, 140, 106] : [80, 128, 60], narrow: lav || undefined, fruit: { shape: isPoppy ? 'capsule' : lav ? 'spikelet' : 'daisy', size, color: col } },
      yield: { price, label: isPoppy ? 'Dried seed heads' : 'Dried flowers' }, note
    }, 'Medicinal & ethnobotanical');
  });

  PLANTS.forEach(p => { p.category = p.category || 'Other'; });
  // training options that real growers use on each group
  const addT = (p, list) => { p.training = (p.training || []).slice(); for (const t of list) if (!p.training.includes(t)) p.training.push(t); };
  PLANTS.forEach(p => {
    if (p.category === 'Peppers') addT(p, ['top', 'lst', 'defoliate', 'stake']);
    else if (p.category === 'Tomatoes') addT(p, ['sucker', 'defoliate', 'stake']);
    else if (p.category === 'Fruiting veg' && p.lifecycle === 'fruiting') addT(p, ['stake']);
    else if (p.category === 'Fruit & trees') addT(p, ['top', 'lst', 'stake']);
    else if (p.category === 'Cannabis' && p.lifecycle === 'shortday') addT(p, ['top', 'fim', 'mainline', 'lst', 'supercrop', 'scrog', 'defoliate', 'lollipop', 'stake']);
    else if (p.category === 'Cannabis') addT(p, ['lst', 'supercrop', 'defoliate', 'stake']);
  });
  /* Starting from scratch. Every long-lived crop can also be started the slow way: a seed you sow yourself, or for
     varieties that never come true (or never set seed) the bare piece growers start from, an unrooted cutting, a crown
     top, a corm bit or a pup. raw.days is the days from sowing to first flowers (fruit), first pick (leaf) or harvest
     (root), at real-world pace; the nursery stock above stays the fast option. */
  const RAW = {
    'Durian': [2900, 'seed', 'Seedling durians take 7 to 10 years to flower and may not be true to the variety.'],
    'Mangosteen': [3300, 'seed', 'Mangosteen seeds are clones of the mother (they form without pollination), so seedlings are true to type, but take 8 to 10 years.'],
    'Rambutan': [1800, 'seed'], 'Mango': [2200, 'seed', 'Most seedling mangoes fruit in 5 to 8 years.'],
    'Banana: Dwarf Cavendish': [330, 'corm bit', 'Cavendish bananas have no seeds. You start a corm bit with one eye, which roots and sends up a shoot.'],
    'Banana: Super Dwarf Cavendish': [300, 'corm bit', 'No seeds: a corm bit with one eye roots and sends up a shoot.'],
    'Banana: Dwarf Red': [400, 'corm bit', 'No seeds: a corm bit with one eye roots and sends up a shoot.'],
    'Pineapple': [540, 'crown top', 'Twist the leafy top off a fruit, let it dry, and it roots. First fruit in about 18 months.'],
    'Dragon fruit': [330, 'cutting', 'An unrooted stem segment. It calluses, roots in a few weeks and climbs.'],
    'Meyer lemon': [1500, 'seed'], 'Calamansi': [1100, 'seed'], 'Kumquat': [1800, 'seed'], 'Key lime': [1200, 'seed', 'Key lime seeds are mostly true to type.'],
    'Yuzu': [3000, 'seed', 'Seedling yuzu is famously slow: often 8 years or more before it fruits.'],
    'Fig': [300, 'cutting', 'Common figs set fruit without wasps, so their seeds are hollow. Growers root a hardwood cutting.'],
    'Avocado': [3300, 'seed', 'A pit grows fast but takes 8 to 13 years to fruit, and the fruit is rarely like the parent.'],
    'Coffee: Arabica': [1100, 'seed', 'A coffee seed lifts its parchment shell on a hook (the "soldier"), opens two round seed leaves, and fruits in 3 to 4 years.'],
    'Coffee: Geisha': [1150, 'seed'], 'Cacao': [900, 'seed', 'Cacao seeds must be sown fresh. Seedlings flower in 2 to 3 years.'],
    'Blueberry': [800, 'seed', 'Tiny seeds; seedlings fruit in 2 to 3 years and vary from the parent.'], 'Miracle fruit': [1300, 'seed'],
    'Passionfruit': [400, 'seed'], 'Vanilla': [1100, 'cutting', 'Vanilla seed needs a lab to germinate, so growers root a vine cutting.'],
    'Kratom': [300, 'seed', 'Tiny, short-lived seeds with low germination. Seedlings grow fast once going.'],
    'Coca': [540, 'seed'], 'Tea: Camellia sinensis var. sinensis': [1000, 'seed', 'Tea seed is big and round; the bush is ready for regular plucking in about 3 years.'],
    'Tea: Camellia sinensis var. assamica': [900, 'seed'], 'Yerba mate': [1400, 'seed', 'Slow and erratic to germinate; first harvest after about 4 years.'],
    'Damiana': [180, 'seed'], 'Salvia divinorum': [100, 'cutting', 'It almost never sets viable seed, so you root a stem cutting in water or moist mix.'],
    'Kanna': [300, 'seed'], 'Aloe vera': [300, 'pup', 'A pup pulled from the base of a mother plant.'],
    'Ginseng (American)': [1800, 'seed', 'Stratified seed sprouts after months; roots take 4 to 6 years to reach harvest size.'],
    'Kava': [520, 'cutting', 'Kava is sterile: a node cutting of the cane roots and sprouts.']
  };
  PLANTS.forEach(p => {
    if (!p.start) return;
    const k = Object.keys(RAW).filter(k => p.name.startsWith(k)).sort((a, b) => b.length - a.length)[0]; if (!k) return;
    const [days, kind, note] = RAW[k], ph = p.photo || {};
    const base = p.lifecycle === 'fruiting' ? ph.flowerAtDay : p.lifecycle === 'leafy' ? ph.harvestFromDay : ph.minDays;
    p.raw = { kind, days, add: Math.max(0, days - (base || 0)), cost: Math.max(2, Math.round((p.seedCost || 10) * (kind === 'seed' ? 0.12 : 0.3))), note: note || null };
  });
  /* Real size. Measured under good care in a 5-gallon pot, most plants came out far smaller than the real thing
     (a papaya fruiting at 60 cm, cucumbers and pole beans at 20-35 cm). These multiply the height curve so each one
     reaches about its real container height by harvest: indeterminate tomatoes ~1.8 m, cucumbers and pole beans
     ~2 m on a stake, papaya ~1.7 m, dwarf banana ~1.8 m. Fruit trees reach 1-1.5 m by first fruit and keep growing. */
  const HMUL = [
    [/^cannabis_photo_hops/, 2.4], [/^cannabis_photo|^hemp/, 1.3], [/^cannabis_auto/, 1.3],
    [/^tomato_dwarf/, 1.45], [/^tomato_det/, 1.7], [/^tomato_/, 1.55],
    [/^pepper_pubescens/, 1.25], [/^pepper_baccatum/, 1.15], [/^pepper_/, 1.2],
    [/^eggplant/, 1.6], [/^cucumber/, 3.6], [/^squash_(maxima|moschata|pepo|zucchini)/, 1.6], [/^melon_watermelon/, 1.6], [/^corn_/, 2.2], [/^squash/, 3.2], [/^melon/, 2.8], [/^okra/, 3],
    [/bean_provider/, 2.5], [/^bean_/, 5], [/pea_sugar_snap/, 5], [/^pea_/, 3.8],
    [/thyme/, 1.2], [/chives/, 1.3], [/lemongrass/, 4], [/stevia/, 2.8], [/rosemary/, 2.6], [/lemon_balm/, 2.3], [/dill/, 3.5],
    [/^basil_genovese_(kale|collard)/, 2.3], [/^basil_genovese_swiss_chard/, 1.9], [/^basil_genovese_(arugula|mizuna)/, 1.25], [/watercress/, 1],
    [/^basil_genovese_cilantro/, 1.9], [/^basil_genovese/, 1.8], [/^leafy_herb/, 1.9],
    [/papaya/, 2.2], [/banana_super_dwarf/, 1.6], [/banana_dwarf_red/, 2.8], [/banana/, 2.4], [/pineapple/, 1.15], [/dragon/, 2.1],
    [/passionfruit/, 3.6], [/vanilla/, 3], [/blueberry/, 1.25], [/miracle/, 1.9],
    [/meyer_lemon|calamansi|kumquat|key_lime|yuzu/, 1.9], [/fig_/, 2.5], [/coffee/, 2.3], [/cacao|avocado|durian|mangosteen|rambutan|mango/, 2.6],
    [/kratom/, 2.4], [/moringa/, 3.5], [/tobacco/, 3.2], [/damiana/, 1.6], [/coca|tea_|yerba/, 1.4], [/gotu|kanna/, 0.5],
    [/chamomile|calendula|lavender|feverfew/, 2.3], [/echinacea|yarrow|st_john/, 3.2], [/cornflower/, 3.3], [/passionflower/, 6], [/wild_dagga/, 6], [/poppy/, 2.8]
  ];
  PLANTS.forEach(p => { if (/^bean_bean_(blue_lake|yardlong)|pea_sugar_snap/.test(p.id) && p.growth) p.growth.maxNodes = Math.max(p.growth.maxNodes || 0, 32); });
  PLANTS.forEach(p => { const m = HMUL.find(([re]) => re.test(p.id)); if (m && p.growth && p.growth.heightA) { p.growth.heightA *= m[1]; p.growth.hMul = m[1]; } });
  // training that fits the plant: no topping a banana or a pineapple
  PLANTS.forEach(p => {
    if (/^herb_tropical_(banana|pineapple)/.test(p.id)) p.training = (p.training || []).filter(t => !['top', 'lst'].includes(t));
    if (/^herb_tropical_dragon/.test(p.id)) p.training = (p.training || []).filter(t => t !== 'lst');
    if (/^herb_tropical_banana/.test(p.id) && !p.training.includes('sucker')) p.training.push('sucker');
  });
  window.PLANT_CATEGORIES = ['Peppers', 'Tomatoes', 'Fruiting veg', 'Melons & cucumbers', 'Pumpkins & corn', 'Leafy greens', 'Herbs', 'Microgreens', 'Roots & tubers', 'Fruit', 'Fruit & trees', 'Flowers', 'Medicinal & ethnobotanical', 'Cannabis'];
})();

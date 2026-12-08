/* Plant database.
 * Every number here drives the simulation. To add a plant, copy an entry with the
 * same `lifecycle` and change the data; no code changes are needed.
 *
 * Units: temperature °C, RH %, VPD kPa, PPFD µmol/m²/s, DLI mol/m²/day,
 * EC mS/cm, heights cm, masses grams (dry unless the yield says fresh).
 *
 * env per stage:
 *   temp  [min, optimum, max] day air temperature
 *   night optimum night temperature
 *   rh    [low, high] target band
 *   vpd   [low, high] target band
 *   ppfd  [min, optimum, damage] at canopy (damage rises with CO2)
 *   ec    [low, high] root-zone target
 *   npk   relative uptake demand {n,p,k,ca}
 *
 * Values are typical horticultural ranges from extension-service and
 * controlled-environment-agriculture literature; cultivars vary.
 */
window.PLANTS = [
  {
    id: 'cannabis_photo',
    name: 'Cannabis (photoperiod hybrid)',
    latin: 'Cannabis sativa L.',
    family: 'Cannabaceae',
    lifecycle: 'shortday',
    photo: { critical: 12.5, minVegDays: 14, stretchDays: 14, flowerDays: 56, revegAbove: 14 },
    seedCost: 12,
    footprint: 0.72,
    stages: {
      seedling: { days: 14, temp: [20, 25, 30], night: 22, rh: [65, 75], vpd: [0.4, 0.8], ppfd: [150, 300, 650], ec: [0.4, 0.8], npk: { n: 1, p: 0.6, k: 0.8, ca: 0.6 } },
      veg:      { temp: [20, 26, 30], night: 21, rh: [55, 70], vpd: [0.8, 1.2], ppfd: [300, 600, 1000], ec: [1.0, 1.6], npk: { n: 1.4, p: 0.6, k: 1.0, ca: 0.8 } },
      stretch:  { temp: [20, 25, 29], night: 20, rh: [50, 60], vpd: [1.0, 1.4], ppfd: [500, 800, 1200], ec: [1.4, 1.9], npk: { n: 1.0, p: 1.0, k: 1.3, ca: 0.9 } },
      flower:   { temp: [19, 24, 28], night: 19, rh: [40, 55], vpd: [1.2, 1.5], ppfd: [600, 950, 1300], ec: [1.5, 2.2], npk: { n: 0.6, p: 1.3, k: 1.6, ca: 0.8 } }
    },
    ph: { soil: [6.0, 7.0], coco: [5.8, 6.2], hydro: [5.5, 6.1] },
    growth: { lue: 0.48, isat: 1600, sla: 0.052, heightA: 9, heightB: 0.38, stretch: 1.9, internodeHours: 60, maxNodes: 22 },
    yield: { part: 'flower', label: 'Dried flower', hi: 0.62, unit: 'g dry', price: 4.5 },
    risks: { botrytis: 1.0, mildew: 0.8, tipburn: 0, ber: 0 },
    training: ['top', 'fim', 'mainline', 'lst', 'supercrop', 'scrog', 'defoliate', 'lollipop', 'stake'],
    morph: { leaf: 'palmate', phyllo: 'opposite', leafColor: [62, 118, 44], flower: 'cola', branchiness: 1.0 },
    notes: [
      'Short-day plant: flowering starts when the dark period exceeds about 11.5 hours, so 12/12 is the standard flip.',
      'Expect the plant to stretch to about 1.5–2× its height in the first two weeks of 12/12.',
      'Dense colas are prone to Botrytis (bud rot) above about 60% RH late in flower.',
      'Harvest when trichomes are mostly cloudy with 10–20% amber.'
    ]
  },
  {
    id: 'cannabis_auto',
    name: 'Cannabis (autoflower)',
    latin: 'Cannabis sativa × ruderalis',
    family: 'Cannabaceae',
    lifecycle: 'auto',
    photo: { flowerAtDay: 24, stretchDays: 10, flowerDays: 45 },
    seedCost: 10,
    footprint: 0.5,
    stages: {
      seedling: { days: 10, temp: [20, 25, 30], night: 22, rh: [65, 75], vpd: [0.4, 0.8], ppfd: [150, 300, 650], ec: [0.4, 0.8], npk: { n: 1, p: 0.6, k: 0.8, ca: 0.6 } },
      veg:      { temp: [20, 26, 30], night: 21, rh: [55, 70], vpd: [0.8, 1.2], ppfd: [300, 600, 1000], ec: [0.9, 1.4], npk: { n: 1.3, p: 0.6, k: 1.0, ca: 0.8 } },
      stretch:  { temp: [20, 25, 29], night: 20, rh: [50, 60], vpd: [1.0, 1.4], ppfd: [500, 750, 1150], ec: [1.2, 1.7], npk: { n: 1.0, p: 1.0, k: 1.3, ca: 0.9 } },
      flower:   { temp: [19, 24, 28], night: 19, rh: [40, 55], vpd: [1.2, 1.5], ppfd: [600, 900, 1250], ec: [1.3, 1.9], npk: { n: 0.6, p: 1.3, k: 1.6, ca: 0.8 } }
    },
    ph: { soil: [6.0, 7.0], coco: [5.8, 6.2], hydro: [5.5, 6.1] },
    growth: { lue: 0.46, isat: 1500, sla: 0.052, heightA: 8, heightB: 0.37, stretch: 1.5, internodeHours: 54, maxNodes: 16 },
    yield: { part: 'flower', label: 'Dried flower', hi: 0.6, unit: 'g dry', price: 4.5 },
    risks: { botrytis: 0.9, mildew: 0.8, tipburn: 0, ber: 0 },
    training: ['lst', 'supercrop', 'defoliate', 'stake'],
    morph: { leaf: 'palmate', phyllo: 'opposite', leafColor: [74, 128, 48], flower: 'cola', branchiness: 0.8 },
    notes: [
      'Flowers by age, not light. Most finish 70–85 days from sprout.',
      'Run 18/6 or 20/4 for the whole grow; 12/12 just wastes light.',
      'Topping is risky: the plant has a fixed clock and little time to recover. Use LST instead.'
    ]
  },
  {
    id: 'tomato_cherry',
    name: 'Cherry tomato (indeterminate)',
    latin: 'Solanum lycopersicum var. cerasiforme',
    family: 'Solanaceae',
    lifecycle: 'fruiting',
    photo: { flowerAtNodes: 9, setDays: 18, ripenDays: 45 },
    seedCost: 3,
    footprint: 0.5,
    stages: {
      seedling: { days: 18, temp: [18, 24, 29], night: 18, rh: [60, 75], vpd: [0.5, 0.9], ppfd: [150, 250, 600], ec: [0.8, 1.4], npk: { n: 1, p: 0.7, k: 1, ca: 0.9 } },
      veg:      { temp: [18, 24, 30], night: 17, rh: [60, 75], vpd: [0.6, 1.0], ppfd: [300, 500, 1000], ec: [1.8, 2.6], npk: { n: 1.2, p: 0.6, k: 1.2, ca: 1.2 } },
      flower:   { temp: [18, 24, 30], night: 17, rh: [60, 75], vpd: [0.6, 1.0], ppfd: [400, 650, 1100], ec: [2.0, 3.0], npk: { n: 0.9, p: 0.8, k: 1.7, ca: 1.4 } },
      fruit:    { temp: [18, 24, 30], night: 17, rh: [60, 75], vpd: [0.7, 1.1], ppfd: [400, 700, 1100], ec: [2.2, 3.5], npk: { n: 0.8, p: 0.7, k: 2.0, ca: 1.5 } }
    },
    ph: { soil: [6.2, 6.8], coco: [5.8, 6.3], hydro: [5.6, 6.2] },
    growth: { lue: 0.5, isat: 950, sla: 0.036, heightA: 18, heightB: 0.4, stretch: 1.0, internodeHours: 70, maxNodes: 30 },
    yield: { part: 'fruit', label: 'Ripe tomatoes', hi: 0.55, unit: 'g fresh', fresh: 14, price: 0.012 },
    risks: { botrytis: 0.6, mildew: 0.4, tipburn: 0, ber: 1.0 },
    training: ['sucker', 'top', 'pollinate', 'defoliate', 'stake'],
    morph: { leaf: 'pinnate', phyllo: 'alternate', leafColor: [58, 112, 46], flower: 'truss', branchiness: 0.7 },
    notes: [
      'Day-neutral: flowers form once the plant reaches about 8–10 leaf nodes, whatever the photoperiod.',
      'Pollen goes sterile above about 32 °C or with nights under 10 °C; flowers drop instead of setting fruit.',
      'Indoors there is no wind or bees: shake trusses or run a fan or fruit set suffers.',
      'Low calcium or swinging moisture causes blossom-end rot on fruit.'
    ]
  },
  {
    id: 'pepper_cayenne',
    name: 'Chili pepper (cayenne)',
    latin: 'Capsicum annuum',
    family: 'Solanaceae',
    lifecycle: 'fruiting',
    photo: { flowerAtNodes: 11, setDays: 20, ripenDays: 55 },
    seedCost: 3,
    footprint: 0.4,
    stages: {
      seedling: { days: 24, temp: [21, 26, 31], night: 20, rh: [60, 75], vpd: [0.5, 0.9], ppfd: [150, 250, 600], ec: [0.6, 1.2], npk: { n: 1, p: 0.7, k: 0.9, ca: 0.8 } },
      veg:      { temp: [20, 27, 31], night: 19, rh: [55, 70], vpd: [0.7, 1.1], ppfd: [300, 550, 1000], ec: [1.4, 2.2], npk: { n: 1.2, p: 0.6, k: 1.1, ca: 1.0 } },
      flower:   { temp: [20, 26, 30], night: 18, rh: [55, 70], vpd: [0.8, 1.2], ppfd: [400, 650, 1100], ec: [1.8, 2.6], npk: { n: 0.9, p: 0.9, k: 1.6, ca: 1.2 } },
      fruit:    { temp: [20, 26, 30], night: 18, rh: [55, 70], vpd: [0.8, 1.2], ppfd: [400, 700, 1100], ec: [1.8, 2.8], npk: { n: 0.8, p: 0.8, k: 1.8, ca: 1.2 } }
    },
    ph: { soil: [6.0, 6.8], coco: [5.8, 6.3], hydro: [5.8, 6.3] },
    growth: { lue: 0.45, isat: 900, sla: 0.032, heightA: 12.5, heightB: 0.38, stretch: 1.0, internodeHours: 80, maxNodes: 24 },
    yield: { part: 'fruit', label: 'Ripe chilies', hi: 0.45, unit: 'g fresh', fresh: 9, price: 0.03 },
    risks: { botrytis: 0.4, mildew: 0.5, tipburn: 0, ber: 0.6 },
    training: ['top', 'pollinate'],
    morph: { leaf: 'ovate', phyllo: 'alternate', leafColor: [52, 104, 40], flower: 'pod', branchiness: 0.9 },
    notes: [
      'Slow starter: seedlings sulk below 21 °C root-zone temperature.',
      'Flowers abort with days above about 32 °C or nights under 15 °C.',
      'Topping once at 5–6 nodes gives a bushier plant with more fruiting sites.'
    ]
  },
  {
    id: 'basil_genovese',
    name: 'Sweet basil (Genovese)',
    latin: 'Ocimum basilicum',
    family: 'Lamiaceae',
    lifecycle: 'leafy',
    photo: { harvestFromDay: 28, boltAboveHours: 14, boltAge: 45 },
    seedCost: 2,
    footprint: 0.25,
    stages: {
      seedling: { days: 12, temp: [18, 25, 30], night: 20, rh: [60, 70], vpd: [0.5, 0.9], ppfd: [120, 200, 500], ec: [0.6, 1.0], npk: { n: 1, p: 0.6, k: 0.9, ca: 0.6 } },
      veg:      { temp: [18, 25, 30], night: 19, rh: [50, 65], vpd: [0.8, 1.2], ppfd: [200, 400, 800], ec: [1.0, 1.6], npk: { n: 1.4, p: 0.5, k: 1.0, ca: 0.8 } },
      flower:   { temp: [18, 25, 30], night: 19, rh: [50, 65], vpd: [0.8, 1.2], ppfd: [200, 400, 800], ec: [1.0, 1.6], npk: { n: 1.0, p: 0.8, k: 1.2, ca: 0.8 } }
    },
    ph: { soil: [6.0, 7.0], coco: [5.8, 6.3], hydro: [5.5, 6.5] },
    growth: { lue: 0.5, isat: 600, sla: 0.045, heightA: 8.5, heightB: 0.42, stretch: 1.2, internodeHours: 72, maxNodes: 16 },
    yield: { part: 'leaf', label: 'Fresh basil', hi: 0.5, unit: 'g fresh', fresh: 10, price: 0.04 },
    risks: { botrytis: 0.3, mildew: 1.0, tipburn: 0, ber: 0 },
    training: ['pinch', 'deflower'],
    morph: { leaf: 'ovate', phyllo: 'opposite', leafColor: [70, 140, 52], flower: 'spike', branchiness: 1.0 },
    notes: [
      'Long photoperiods (14 h+) push basil to flower; flowering makes leaves bitter and growth stalls.',
      'Pinch the top above a leaf pair once it has 3 pairs; each cut doubles the growing tips.',
      'Below 10 °C basil gets chilling injury: blackened leaves.',
      'Downy mildew thrives in still, humid air.'
    ]
  },
  {
    id: 'lettuce_butter',
    name: 'Butterhead lettuce',
    latin: 'Lactuca sativa var. capitata',
    family: 'Asteraceae',
    lifecycle: 'head',
    photo: { harvestMass: 12, boltAboveHours: 16, boltTemp: 24 },
    seedCost: 1,
    footprint: 0.12,
    stages: {
      seedling: { days: 10, temp: [15, 20, 24], night: 16, rh: [60, 75], vpd: [0.4, 0.8], ppfd: [100, 180, 450], ec: [0.5, 0.9], npk: { n: 1, p: 0.6, k: 0.9, ca: 0.8 } },
      veg:      { temp: [15, 20, 24], night: 15, rh: [50, 70], vpd: [0.6, 1.0], ppfd: [150, 250, 500], ec: [0.8, 1.2], npk: { n: 1.4, p: 0.5, k: 1.1, ca: 1.2 } },
      flower:   { temp: [15, 20, 24], night: 15, rh: [50, 70], vpd: [0.6, 1.0], ppfd: [150, 250, 500], ec: [0.8, 1.2], npk: { n: 1.0, p: 0.7, k: 1.1, ca: 1.0 } }
    },
    ph: { soil: [6.0, 7.0], coco: [5.6, 6.2], hydro: [5.6, 6.2] },
    growth: { lue: 0.55, isat: 450, sla: 0.06, heightA: 6, heightB: 0.3, stretch: 2.2, internodeHours: 30, maxNodes: 30 },
    yield: { part: 'head', label: 'Lettuce heads', hi: 0.9, unit: 'g fresh', fresh: 20, price: 0.012 },
    risks: { botrytis: 0.3, mildew: 0.4, tipburn: 1.0, ber: 0 },
    training: [],
    morph: { leaf: 'rosette', phyllo: 'rosette', leafColor: [120, 176, 70], flower: 'none', branchiness: 0 },
    notes: [
      'Cool-season crop: above about 24 °C growth slows and bolting risk climbs.',
      'Long days plus heat trigger bolting: the head elongates and turns bitter.',
      'Tipburn is calcium failing to reach fast-growing inner leaves; it needs airflow and moderate humidity.',
      'A DLI of about 14–17 is plenty. More light does little.'
    ]
  },
  {
    id: 'strawberry_dn',
    name: 'Strawberry (day-neutral)',
    latin: 'Fragaria × ananassa',
    family: 'Rosaceae',
    lifecycle: 'fruiting',
    photo: { flowerAtNodes: 7, setDays: 10, ripenDays: 30 },
    seedCost: 6,
    footprint: 0.15,
    stages: {
      seedling: { days: 21, temp: [15, 21, 26], night: 14, rh: [60, 75], vpd: [0.5, 0.9], ppfd: [150, 250, 550], ec: [0.6, 1.0], npk: { n: 1, p: 0.6, k: 1, ca: 0.8 } },
      veg:      { temp: [15, 21, 26], night: 13, rh: [60, 75], vpd: [0.6, 1.0], ppfd: [200, 400, 800], ec: [1.0, 1.5], npk: { n: 1.2, p: 0.6, k: 1.2, ca: 1.0 } },
      flower:   { temp: [15, 21, 26], night: 12, rh: [60, 70], vpd: [0.7, 1.0], ppfd: [250, 450, 850], ec: [1.2, 1.6], npk: { n: 0.8, p: 0.8, k: 1.6, ca: 1.2 } },
      fruit:    { temp: [15, 21, 26], night: 12, rh: [60, 70], vpd: [0.7, 1.0], ppfd: [250, 450, 850], ec: [1.2, 1.8], npk: { n: 0.7, p: 0.8, k: 1.8, ca: 1.2 } }
    },
    ph: { soil: [5.8, 6.5], coco: [5.6, 6.2], hydro: [5.5, 6.2] },
    growth: { lue: 0.45, isat: 700, sla: 0.035, heightA: 6, heightB: 0.25, stretch: 1.0, internodeHours: 90, maxNodes: 14 },
    yield: { part: 'fruit', label: 'Ripe strawberries', hi: 0.4, unit: 'g fresh', fresh: 12, price: 0.02 },
    risks: { botrytis: 1.0, mildew: 0.7, tipburn: 0, ber: 0 },
    training: ['runners', 'pollinate'],
    morph: { leaf: 'trifoliate', phyllo: 'rosette', leafColor: [48, 108, 42], flower: 'berry', branchiness: 0 },
    notes: [
      'Day-neutral cultivars flower in any photoperiod once established.',
      'Cool nights (10–13 °C) improve sugar content and fruit size.',
      'Grey mould (Botrytis) on fruit is the main indoor loss; keep RH under 70% when fruiting.',
      'Pinch runners so the crown puts energy into fruit.'
    ]
  }
];

/* Equipment catalog. Light efficacy in µmol/J; heat is the share of wattage
 * that ends up as sensible heat inside the tent. */
window.EQUIPMENT = {
  lights: [
    { id: 't5', name: 'T5 HO fluorescent, 4 × 54 W', watts: 216, eff: 1.0, heat: 0.95, radiant: 0.2, spectrum: [215, 235, 255], cost: 120, kind: 'tubes' },
    { id: 'led320', name: 'LED bar fixture, 320 W', watts: 320, eff: 2.7, heat: 0.92, radiant: 0.3, spectrum: [255, 214, 236], cost: 450, kind: 'bars' },
    { id: 'cmh315', name: 'Ceramic metal halide, 315 W', watts: 315, eff: 1.9, heat: 0.97, radiant: 1.3, spectrum: [240, 240, 255], cost: 330, kind: 'hood' },
    { id: 'hps600', name: 'HPS, 600 W (single-ended)', watts: 600, eff: 1.7, heat: 0.98, radiant: 2.6, spectrum: [255, 188, 110], cost: 260, kind: 'hood' },
    { id: 'led650', name: 'LED bar fixture, 650 W', watts: 650, eff: 2.8, heat: 0.92, radiant: 0.5, spectrum: [255, 222, 240], cost: 950, kind: 'bars' }
  ],
  fans: [
    { id: 'fan4', name: '4" inline fan, 205 CFM', cfm: 205, cost: 110 },
    { id: 'fan6', name: '6" inline fan, 402 CFM', cfm: 402, cost: 230 }
  ],
  gear: [
    { id: 'clipfan', name: 'Clip-on circulation fan', cost: 25, desc: 'Moves air through the canopy. Cuts mould risk, strengthens stems, helps pollination.' },
    { id: 'humidifier', name: 'Ultrasonic humidifier (300 mL/h)', cost: 60, desc: 'Raises humidity to the setpoint. Seedlings and clones love it.' },
    { id: 'dehumidifier', name: 'Dehumidifier (14 L/day)', cost: 220, desc: 'Pulls humidity down to the setpoint. Adds about 280 W of heat.' },
    { id: 'heater', name: 'Oil-filled heater (400 W)', cost: 55, desc: 'Keeps the tent warm when lights are off.' },
    { id: 'ac', name: 'Portable AC (2.6 kW)', cost: 420, desc: 'Cools to the setpoint. Lets you run hot lights in summer.' },
    { id: 'co2', name: 'CO₂ tank and regulator', cost: 300, desc: 'Enriches to the setpoint while lights are on. Needs a sealed room, so it only works with the exhaust fan at 30% or lower.' },
    { id: 'phpen', name: 'Digital pH pen', cost: 40, desc: 'Reads root-zone pH to 0.1. Without it you only have test drops (±0.5).' },
    { id: 'ecmeter', name: 'EC meter', cost: 40, desc: 'Reads root-zone EC. Without it you are guessing at nutrient strength.' },
    { id: 'airpump', name: 'Air pump and stones', cost: 30, desc: 'Required for deep water culture. Roots drown without dissolved oxygen.' },
    { id: 'net', name: 'SCROG trellis net', cost: 20, desc: 'Screen of green: weave branches into an even canopy.' },
    { id: 'drip', name: 'Drip irrigation timer', cost: 90, desc: 'Waters each plant with its last recipe when the medium dries to about 40% (tops up DWC reservoirs).' },
    { id: 'loupe', name: '60× jeweller\'s loupe', cost: 15, desc: 'Lets you read trichome colour to time a cannabis harvest.' }
  ],
  media: [
    { id: 'soil', name: 'Living soil, 19 L fabric pot', cost: 25, holdL: 7.5, buffer: 0.75 },
    { id: 'coco', name: 'Coco coir and perlite (70/30), 19 L fabric pot', cost: 22, holdL: 8.5, buffer: 0.25 },
    { id: 'hydro', name: 'Deep water culture bucket, 19 L', cost: 45, holdL: 15, buffer: 0.05 }
  ]
};

/* Nutrient lines. Fractions of the EC each element contributes. */
window.FORMULAS = {
  grow:  { name: 'Grow (3-1-2 + Ca)', n: 0.38, p: 0.12, k: 0.3, ca: 0.2 },
  bloom: { name: 'Bloom (1-3-4 + Ca)', n: 0.14, p: 0.3, k: 0.4, ca: 0.16 },
  veg_fruit: { name: 'Fruiting veg (2-1-4 + Ca)', n: 0.24, p: 0.12, k: 0.4, ca: 0.24 },
  calmag: { name: 'Cal-Mag only', n: 0.15, p: 0, k: 0, ca: 0.85 }
};

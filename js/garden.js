/* Outdoor garden: four pots under the real sun.
 * The garden is its own small world (plants, sun "cells", air) that shares money, store, XP and the clock with the main game.
 * Sun position comes from latitude and day of year; weather is rolled per day from monthly climate normals.
 * Hundreds of outdoor items (shade cloth, covers, mulch, organic feeds, pest control, irrigation, supports, tools,
 * companion plants) change light, temperature, water, pests and disease. */
(function () {
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const svp = t => 0.6108 * Math.exp(17.27 * t / (t + 237.3));
  const satAH = t => 6.112 * Math.exp(17.67 * t / (t + 243.5)) * 100 * 2.1674 / (273.15 + t);
  const RAD = Math.PI / 180;

  /* ---------- climates: monthly mean highs/lows (°C), rain days per month, dew-point gap, cloudiness, wind, pests ---------- */
  const CLIMATES = [
    { id: 'kl', name: 'Kuala Lumpur, Malaysia', short: 'Tropical lowland', lat: 3.1, hi: [32, 33, 33, 33, 33, 33, 32, 32, 32, 32, 32, 32], lo: [23, 23, 24, 24, 24, 24, 24, 24, 24, 24, 24, 23], rain: [14, 14, 17, 20, 17, 12, 12, 14, 17, 21, 23, 19], dew: 1, cloud: 0.55, wind: 1.8, storm: 'afternoon', pests: { aphid: 0.7, cat: 1, mite: 0.8, whitefly: 1, thrips: 0.9, slug: 0.9, bird: 0.8, fly: 1.2, mammal: 0.6 }, note: 'Hot and humid all year, about 12 hours of daylight every day, heavy afternoon thunderstorms. Short-day plants such as cannabis flower almost at once here. Mould, mildew and fruit flies are the big threats; the sun is fierce, so shade cloth is often a must for leafy greens.' },
    { id: 'highland', name: 'Cameron Highlands, Malaysia', short: 'Tropical highland', lat: 4.5, hi: [22, 23, 24, 24, 24, 23, 23, 23, 23, 23, 22, 22], lo: [14, 14, 15, 15, 16, 15, 15, 15, 15, 15, 15, 15], rain: [12, 11, 16, 21, 19, 12, 13, 15, 18, 23, 23, 18], dew: 1, cloud: 0.66, wind: 2, storm: 'afternoon', pests: { aphid: 0.9, cat: 0.8, mite: 0.4, whitefly: 0.6, thrips: 0.6, slug: 1.3, bird: 0.6, fly: 0.4, mammal: 0.4 }, note: 'Cool and misty at 1,500 m. Famous for strawberries, lettuce and tea. Rain and slugs are constant; a rain shelter pays for itself.' },
    { id: 'med', name: 'Seville, Spain', short: 'Mediterranean', lat: 37.4, hi: [16, 18, 22, 24, 28, 33, 36, 36, 32, 26, 20, 17], lo: [6, 7, 9, 11, 14, 18, 20, 20, 18, 14, 10, 7], rain: [6, 6, 5, 6, 4, 1, 0, 1, 2, 6, 6, 7], dew: 4, cloud: 0.28, wind: 3, storm: 'any', pests: { aphid: 0.8, cat: 0.8, mite: 1.2, whitefly: 0.7, thrips: 0.9, slug: 0.4, bird: 0.7, fly: 0.6, mammal: 0.4 }, note: 'Mild wet winters, scorching dry summers. Long summer days give huge outdoor cannabis and tomatoes; spider mites love the dry heat.' },
    { id: 'temperate', name: 'London, UK', short: 'Temperate maritime', lat: 51.5, hi: [8, 9, 12, 15, 18, 21, 23, 23, 20, 16, 11, 8], lo: [2, 2, 4, 6, 9, 12, 14, 14, 11, 8, 5, 3], rain: [15, 12, 13, 12, 12, 11, 10, 11, 11, 14, 15, 14], dew: 1.5, cloud: 0.62, wind: 4, storm: 'any', pests: { aphid: 1, cat: 0.7, mite: 0.3, whitefly: 0.4, thrips: 0.4, slug: 1.4, bird: 0.9, fly: 0.2, mammal: 0.6 }, note: 'Cool, cloudy and damp. Summer days last 16+ hours, winter only 8. Frost from November to March; plant tender crops out in late May.' },
    { id: 'arid', name: 'Phoenix, USA', short: 'Hot desert', lat: 33.4, hi: [19, 21, 25, 29, 34, 40, 41, 40, 37, 31, 24, 19], lo: [8, 9, 12, 15, 20, 25, 29, 28, 25, 18, 11, 7], rain: [4, 4, 3, 1, 1, 0, 4, 5, 3, 2, 2, 4], dew: 12, cloud: 0.14, wind: 3, storm: 'monsoon', pests: { aphid: 0.5, cat: 0.6, mite: 1.4, whitefly: 1, thrips: 0.8, slug: 0.1, bird: 0.8, fly: 0.3, mammal: 0.5 }, note: 'Searing dry summers over 40 °C and very low humidity. Grow in the cool season, use 40–50% shade in summer, and mulch hard: pots dry out in hours.' },
    { id: 'subtrop', name: 'Brisbane, Australia', short: 'Humid subtropical', lat: -27.5, hi: [30, 29, 28, 26, 23, 21, 21, 22, 25, 27, 28, 29], lo: [21, 21, 19, 16, 13, 11, 9, 10, 13, 16, 18, 20], rain: [13, 14, 14, 11, 9, 7, 6, 5, 6, 8, 10, 12], dew: 2, cloud: 0.4, wind: 3, storm: 'afternoon', pests: { aphid: 0.8, cat: 1, mite: 0.8, whitefly: 0.9, thrips: 0.8, slug: 0.8, bird: 1, fly: 1, mammal: 0.6 }, note: 'Southern hemisphere: summer is December to February. Warm humid summers with storms, mild dry winters.' },
  ];
  const climate = W => CLIMATES.find(c => c.id === (W && W.climate)) || CLIMATES[0];

  /* ---------- pests ---------- */
  const PESTS = {
    aphid: { name: 'Aphids', seen: 'Clusters of tiny green or black insects under leaves and on new tips; sticky honeydew.', hit: 'leaf', cats: { 'Leafy greens': 1.2, Peppers: 1.1, Tomatoes: 0.8, Cannabis: 0.6, Herbs: 0.6 } },
    cat: { name: 'Caterpillars', seen: 'Ragged holes in leaves and green droppings; in flower, brown rotting spots inside buds or holes in fruit.', hit: 'leaf', cats: { 'Leafy greens': 1.4, Tomatoes: 1.2, Cannabis: 1.1, Peppers: 0.7, Herbs: 0.7 } },
    mite: { name: 'Spider mites', seen: 'Fine pale speckling on leaves, then fine webbing at the tips.', hit: 'leaf', cats: { Cannabis: 1.3, Herbs: 0.9, Tomatoes: 0.8, Peppers: 0.8, 'Leafy greens': 0.6 } },
    whitefly: { name: 'Whitefly', seen: 'Clouds of tiny white moths fly up when you brush the plant.', hit: 'leaf', cats: { Tomatoes: 1.3, Peppers: 1.1, Herbs: 0.6, Cannabis: 0.5, 'Leafy greens': 0.7 } },
    thrips: { name: 'Thrips', seen: 'Silvery streaks and black specks on leaves.', hit: 'leaf', cats: { Cannabis: 1, Peppers: 1, Tomatoes: 0.8, 'Leafy greens': 0.7 } },
    slug: { name: 'Slugs and snails', seen: 'Holes eaten from leaf edges overnight and silvery slime trails.', hit: 'leaf', cats: { 'Leafy greens': 1.6, Microgreens: 1.5, Herbs: 0.8, Strawberries: 0.7, Tomatoes: 0.5 } },
    bird: { name: 'Birds', seen: 'Pecked fruit and missing seedlings.', hit: 'fruit', cats: { Strawberries: 1.4, Tomatoes: 1, Peppers: 0.6, Microgreens: 1 } },
    fly: { name: 'Fruit flies', seen: 'Tiny sting marks on fruit that soften and rot from inside.', hit: 'fruit', cats: { Strawberries: 1.4, Tomatoes: 1.2, Peppers: 1.1 } },
    mammal: { name: 'Rats, squirrels and monkeys', seen: 'Fruit stolen overnight; stems snapped.', hit: 'fruit', cats: { Strawberries: 1.3, Tomatoes: 0.8 } },
  };
  const PKEYS = Object.keys(PESTS);

  /* ---------- the item catalog ---------- */
  // fictional brands, each with a colour so the shop can badge them
  const BR = {
    verde: ['Verdana Garden', '#5fbf6b'], terra: ['TerraPro', '#c98a4b'], aqua: ['AquaFlow', '#4ba3d9'], shade: ['Solara Shade', '#e3b23c'], bio: ['BioGuard', '#8dc63f'],
    hort: ['Hortex', '#9b7bd4'], field: ['FieldCraft', '#b0794a'], kiwi: ['Kiwi Organics', '#7fc241'], fort: ['Fortis Structures', '#8fa3b1'], natur: ['NaturaBug', '#e06c75'], steel: ['IronLeaf Tools', '#a0a7ad'], eco: ['EcoRoot', '#56b38a'],
  };
  const ITEMS = [];
  const add = (o) => { ITEMS.push(Object.assign({ tier: 1, uses: 0 }, o)); };
  const CATS = [
    ['shade', 'Shade cloth', 'sun'], ['cover', 'Covers & structures', 'tent'], ['air', 'Fans & airflow', 'wind'], ['light', 'Garden lighting', 'sun'],
    ['water', 'Irrigation', 'drop'], ['mulch', 'Mulch', 'layers'], ['bed', 'Beds & drainage', 'layers'], ['feed', 'Organic feeds & soil', 'flask'],
    ['pest', 'Pest & disease control', 'bug'], ['bene', 'Beneficial insects', 'bug'], ['guard', 'Animal guards', 'shield'], ['wild', 'Pollinators & frost gear', 'shield'],
    ['support', 'Supports & ties', 'ruler'], ['tool', 'Tools & meters', 'scissors'], ['companion', 'Companion plants', 'sprout'],
  ];
  // the garden shop in four groups, so each list stays short: weather, soil and water, pests and animals, plants and tools
  const GROUPS = [['weather', 'Weather', 'sun', ['shade', 'cover', 'air', 'light']], ['soil', 'Soil & water', 'drop', ['water', 'mulch', 'bed', 'feed']], ['pests', 'Pests & animals', 'bug', ['pest', 'bene', 'guard', 'wild']], ['plants', 'Plants & tools', 'scissors', ['support', 'tool', 'companion']]];
  const groupOf = cat => (GROUPS.find(g => g[3].includes(cat)) || GROUPS[0])[0];
  // shade cloth: density x colour x brand; installed per pot
  const SHADE_COL = [
    ['black', 'Black knitted HDPE', 0, 1, 'Absorbs heat; leaf temperature drops with the light but the cloth itself gets hot.'],
    ['green', 'Green knitted HDPE', 0.3, 1, 'Blends in; same cooling as black.'],
    ['white', 'White', 0.9, 1.15, 'Reflects heat and scatters light, so lower leaves get more. Cooler under the cloth.'],
    ['alu', 'Aluminised reflective', 1.4, 1.2, 'Reflects most of the heat: the coolest shade cloth, up to 5–8 °C cooler at the leaf.'],
    ['red', 'Red photoselective', 0.5, 1.08, 'Shifts light toward red and far-red: denser, faster vegetative growth.'],
    ['pearl', 'Pearl diffusing', 0.8, 1.25, 'Spreads hard sun into soft diffuse light that reaches deeper into the canopy.'],
  ];
  for (const d of [20, 30, 40, 50, 60, 70, 80]) for (const [k, n, cool, diff, why] of SHADE_COL) {
    if ((k === 'red' || k === 'pearl') && (d < 30 || d > 50)) continue;
    const br = k === 'alu' ? 'shade' : k === 'red' || k === 'pearl' ? 'hort' : d % 20 ? 'verde' : 'field';
    add({ id: `shade_${k}_${d}`, cat: 'shade', brand: br, name: `${n} shade cloth ${d}%`, cost: Math.round((14 + d * 0.25) * (cool > 1 ? 2.1 : diff > 1.1 ? 1.6 : 1)), slot: true, eff: { shade: d / 100, cool: cool * d / 50, diffuse: diff },
      desc: `Blocks about ${d}% of sunlight. ${why} ${d <= 30 ? 'Light shade: takes the edge off midday for fruiting crops in hot climates.' : d <= 50 ? 'Medium shade: standard for lettuce, herbs and seedlings in strong sun.' : 'Heavy shade: for shade-lovers, cuttings and heat waves; too dark for fruiting crops.'}` });
  }
  // structures and covers
  const COVERS = [
    ['cloche_glass', 'Glass bell cloche', 'fort', 24, { heat: 4, frost: 3, rain: 1, wind: 1, light: 0.9, pest: { slug: 0.6, bird: 1 } }, 'A glass dome over a seedling: a mini greenhouse. Vent on hot days or it cooks.'],
    ['cloche_plastic', 'Plastic cloche (set of 4)', 'verde', 12, { heat: 3, frost: 2, rain: 1, wind: 0.8, light: 0.88, pest: { slug: 0.4, bird: 1 } }, 'Cheap, light domes for seedlings.'],
    ['fleece_17', 'Horticultural fleece 17 g/m²', 'verde', 9, { frost: 2, heat: 0.5, light: 0.88, wind: 0.3, pest: { cat: 0.6, bird: 0.8, aphid: 0.3 } }, 'Thin spun fabric laid over plants: about 2 °C of frost protection and keeps insects off.'],
    ['fleece_30', 'Frost cloth 30 g/m²', 'verde', 14, { frost: 3, heat: 1, light: 0.8, wind: 0.4, pest: { cat: 0.6, bird: 0.8 } }, 'Medium frost blanket, about 3 °C of protection.'],
    ['fleece_50', 'Heavy frost blanket 50 g/m²', 'field', 22, { frost: 4.5, heat: 1.5, light: 0.65, wind: 0.5 }, 'Heavy frost blanket, 4–5 °C. Take it off by day: it blocks a third of the light.'],
    ['rain_umbrella', 'Garden rain umbrella', 'shade', 30, { rain: 0.7, light: 0.9 }, 'A clear canopy on a pole over the pots. Keeps rain off buds and fruit.'],
    ['rain_shelter', 'Clear polycarbonate rain shelter', 'fort', 180, { rain: 0.95, heat: 1, light: 0.88, wind: 0.3 }, 'A clear roof with open sides: no rain on the plants, full airflow. The best defence against bud rot in the tropics.', 2],
    ['coldframe', 'Cedar cold frame', 'fort', 120, { heat: 5, frost: 4, rain: 1, wind: 1, light: 0.82, pest: { slug: 0.3 } }, 'A low box with a glass lid. For hardening off seedlings and winter greens.'],
    ['minigh', 'Mini lean-to greenhouse (4 tier)', 'verde', 70, { heat: 4, frost: 2.5, rain: 1, wind: 0.8, light: 0.8 }, 'PVC cover over shelves against a wall. Cheap season extension; blows over in storms.'],
    ['polytunnel', 'Polytunnel 3 × 6 m', 'fort', 650, { heat: 7, frost: 4, rain: 1, wind: 1, light: 0.85, humid: 8, pest: { bird: 1, mammal: 0.6 } }, 'A walk-in plastic hoop house. Big warmth gain; vent the doors or humidity and heat build up.', 3],
    ['hoophouse', 'Steel hoop house with roll-up sides', 'fort', 1400, { heat: 6, frost: 4, rain: 1, wind: 1, light: 0.88, vent: 1, pest: { bird: 1, mammal: 0.8 } }, 'Commercial hoop house with roll-up sides for ventilation: warm nights, cool days.', 5],
    ['gh_poly', 'Hobby greenhouse 6 × 8 ft, twin-wall polycarbonate', 'fort', 900, { heat: 8, frost: 6, rain: 1, wind: 1, light: 0.82, humid: 5, pest: { bird: 1, mammal: 1, slug: 0.5 } }, 'Diffuse, insulated walls. Holds heat well at night.', 3],
    ['gh_glass', 'Glass greenhouse 8 × 10 ft with auto vents', 'fort', 2200, { heat: 8, frost: 5, rain: 1, wind: 1, light: 0.9, vent: 1, humid: 4, pest: { bird: 1, mammal: 1, slug: 0.5 } }, 'The classic. Best light transmission, wax-cylinder roof vents open automatically.', 5],
    ['insect_mesh', 'Insect mesh tunnel 0.6 mm', 'bio', 45, { light: 0.9, wind: 0.4, pest: { cat: 0.95, whitefly: 0.85, aphid: 0.7, thrips: 0.5, bird: 1, fly: 0.9 } }, 'Fine mesh keeps butterflies, moths, whitefly and fruit flies off. Pollinators are kept out too: hand-pollinate fruiting crops.', 2],
    ['bird_net', 'Bird netting', 'field', 15, { pest: { bird: 0.95, mammal: 0.3 } }, 'Coarse netting over fruit.'],
    ['butterfly_net', 'Butterfly netting 7 mm', 'field', 22, { pest: { cat: 0.85, bird: 0.95 } }, 'Stops cabbage white butterflies and birds; lets bees through.'],
    ['hail_net', 'Anti-hail net', 'fort', 60, { light: 0.92, hail: 0.9, wind: 0.4 }, 'Takes the hit from hail and heavy tropical rain drops.'],
    ['windbreak_mesh', 'Windbreak mesh 50%', 'field', 35, { wind: 0.55 }, 'Halves wind speed for a distance of about 10 times its height.'],
    ['windbreak_fence', 'Slatted timber windbreak fence', 'fort', 140, { wind: 0.65, light: 0.97 }, 'Permanent slatted fence. 50% porosity breaks wind without the turbulence a solid wall makes.', 2],
    ['wall_o_water', 'Water-filled plant protectors (6)', 'verde', 28, { frost: 4, heat: 2, wind: 0.8 }, 'Tubes of water around a young plant soak up sun by day and release heat at night.'],
  ];
  for (const [id, name, br, cost, eff, desc, tier] of COVERS) add({ id, cat: 'cover', brand: br, name, cost, eff, desc, tier: tier || 1 });
  // mulch: applied per pot from a bag
  const MULCH = [
    ['straw', 'Barley straw', 'field', 8, { evap: 0.45, soilT: -1.5, splash: 0.6, slug: 1.15 }, 'Cheap and clean; keeps soil cool and stops rain splashing soil (and disease) onto leaves. Slugs like to hide under it.'],
    ['bark', 'Pine bark nuggets', 'field', 12, { evap: 0.5, soilT: -1, splash: 0.7, ph: -0.05 }, 'Long-lasting, slightly acidifying.'],
    ['woodchip', 'Arborist wood chips', 'eco', 6, { evap: 0.5, soilT: -1.2, splash: 0.7 }, 'Free from tree surgeons, great for paths and around shrubs.'],
    ['pine', 'Pine needles', 'eco', 9, { evap: 0.4, soilT: -0.8, splash: 0.6, ph: -0.08, slug: 0.85 }, 'Light and airy; slightly acidifying, liked by blueberries and strawberries.'],
    ['leafmould', 'Leaf mould', 'kiwi', 10, { evap: 0.4, soilT: -1, splash: 0.4, feed: [0.02, 0.005, 0.01, 0.01] }, 'Rotted leaves: feeds soil life and holds moisture.'],
    ['compost_m', 'Garden compost mulch', 'kiwi', 11, { evap: 0.35, soilT: -0.6, splash: 0.3, feed: [0.05, 0.02, 0.03, 0.02] }, 'Feeds as it breaks down.'],
    ['grass', 'Dried grass clippings', 'eco', 2, { evap: 0.35, soilT: -0.8, splash: 0.5, feed: [0.06, 0.005, 0.03, 0.01] }, 'Free nitrogen. Use thin layers so it does not go slimy.'],
    ['cocoa', 'Cocoa shell mulch', 'terra', 18, { evap: 0.45, soilT: -1, splash: 0.6, feed: [0.03, 0.01, 0.04, 0.01] }, 'Smells of chocolate for weeks. Toxic to dogs.'],
    ['coir_m', 'Coir chips', 'terra', 13, { evap: 0.5, soilT: -1, splash: 0.7 }, 'Coconut husk chips; holds water, lasts a season.'],
    ['rice_hull', 'Rice hulls', 'eco', 7, { evap: 0.35, soilT: -0.8, splash: 0.6 }, 'Common in Asia, light and silica-rich.'],
    ['black_film', 'Black plastic film', 'verde', 6, { evap: 0.8, soilT: 3, splash: 0.9 }, 'Warms the soil a lot and stops weeds. Great in cool climates, too hot in the tropics.'],
    ['silver_film', 'Silver reflective film', 'hort', 14, { evap: 0.8, soilT: -0.5, splash: 0.9, reflect: 0.06, pest: { aphid: 0.45, thrips: 0.4, whitefly: 0.35 } }, 'Bounces light up into the canopy and confuses aphids and thrips.'],
    ['red_film', 'Red plastic mulch (SRM)', 'hort', 12, { evap: 0.8, soilT: 2, splash: 0.9, reflect: 0.03, yield: 0.05 }, 'Reflects far-red light; trials show a small yield bump for tomatoes.'],
    ['bio_film', 'Biodegradable starch film', 'eco', 15, { evap: 0.7, soilT: 1.5, splash: 0.9 }, 'Breaks down in the soil after a season.'],
    ['gravel', 'Gravel top dressing', 'field', 10, { evap: 0.3, soilT: 1, splash: 0.8, slug: 0.6 }, 'For succulents and Mediterranean herbs: keeps the crown dry.'],
    ['clover', 'Living mulch: white clover', 'kiwi', 5, { evap: 0.2, soilT: -1, splash: 0.6, feed: [0.04, 0, 0, 0], pest: { aphid: 0.1 } }, 'A living ground cover that fixes nitrogen and hosts beneficial insects.'],
  ];
  for (const [id, name, br, cost, eff, desc] of MULCH) add({ id: 'mulch_' + id, cat: 'mulch', brand: br, name, cost, eff, desc, slot: true, uses: 4 });
  // organic feeds and soil amendments: top-dressed per pot, release slowly (grams of N,P,K,Ca-equivalent per pot over days)
  const FEEDS = [
    ['worm', 'Worm castings', 'kiwi', 1, 0.5, 0.5, 0.5, 30, 14, 'Gentle, full of microbes. Hard to overdo.', { microbes: 1 }],
    ['mushroom', 'Spent mushroom compost', 'kiwi', 0.8, 0.4, 1, 1.5, 35, 9, 'Slightly alkaline, lots of calcium.', { ph: 0.1 }],
    ['chicken', 'Pelleted chicken manure 4-2-2', 'terra', 4, 2, 2, 2, 25, 10, 'Strong nitrogen. Burns if overused.'],
    ['cow', 'Composted cow manure', 'terra', 1, 0.6, 1, 1, 40, 8, 'Mild, bulky, improves soil.'],
    ['horse', 'Well-rotted horse manure', 'field', 0.8, 0.5, 0.8, 0.8, 40, 7, 'Mild; must be well rotted.'],
    ['bat_hi_n', 'Bat guano 10-3-1', 'hort', 10, 3, 1, 0.5, 18, 22, 'Fast nitrogen for veg.'],
    ['bat_hi_p', 'Bat guano 0.5-7-0 (bloom)', 'hort', 0.5, 7, 0.2, 2, 25, 22, 'Slow phosphorus for flowering.'],
    ['seabird', 'Seabird guano 12-11-2', 'hort', 12, 11, 2, 2, 20, 26, 'Balanced and strong.'],
    ['blood', 'Blood meal 12-0-0', 'terra', 12, 0, 0, 0, 14, 13, 'Fast nitrogen. Can burn seedlings.'],
    ['bone', 'Bone meal 3-15-0', 'terra', 3, 15, 0, 22, 60, 11, 'Very slow phosphorus and calcium.'],
    ['fish', 'Fish bone meal 4-12-0', 'kiwi', 4, 12, 0, 10, 40, 15, 'Medium-speed phosphorus and calcium.'],
    ['feather', 'Feather meal 12-0-0', 'eco', 12, 0, 0, 0, 90, 12, 'Very slow nitrogen.'],
    ['kelp', 'Kelp meal 1-0-2', 'kiwi', 1, 0, 2, 1, 30, 14, 'Trace minerals and growth hormones.', { kelp: 1 }],
    ['alfalfa', 'Alfalfa meal 3-1-2', 'kiwi', 3, 1, 2, 1, 30, 10, 'Contains triacontanol, a growth stimulant.'],
    ['neemcake', 'Neem seed cake 5-1-1', 'bio', 5, 1, 1, 1, 40, 14, 'Feeds and suppresses soil pests and nematodes.', { pest: { slug: 0.2 } }],
    ['crab', 'Crab shell meal', 'kiwi', 2, 3, 0, 12, 60, 16, 'Chitin feeds bacteria that fight fungal disease.'],
    ['langbein', 'Langbeinite 0-0-22', 'terra', 0, 0, 22, 0, 40, 13, 'Potassium, magnesium and sulfur.'],
    ['greensand', 'Greensand', 'terra', 0, 0, 3, 1, 120, 12, 'Very slow potassium and iron.'],
    ['rockphos', 'Rock phosphate', 'terra', 0, 3, 0, 20, 150, 10, 'Very slow phosphorus.'],
    ['gypsum', 'Gypsum', 'field', 0, 0, 0, 22, 45, 8, 'Calcium without changing pH; helps blossom-end rot.'],
    ['dolomite', 'Dolomite lime', 'field', 0, 0, 0, 30, 60, 7, 'Raises pH and adds calcium and magnesium.', { ph: 0.4 }],
    ['sulfur_s', 'Elemental sulfur', 'field', 0, 0, 0, 0, 60, 9, 'Lowers soil pH slowly, for blueberries.', { ph: -0.5 }],
    ['biochar', 'Biochar (charged)', 'eco', 0.5, 0.3, 0.5, 0.5, 120, 20, 'Charcoal soaked in compost tea: holds water and nutrients for years.', { microbes: 1, whc: 0.08 }],
    ['myco', 'Mycorrhizal fungi inoculant', 'eco', 0, 0, 0, 0, 1, 18, 'Root fungi that extend the root system: better water and phosphorus uptake.', { microbes: 1, myco: 1 }],
    ['tricho', 'Trichoderma inoculant', 'bio', 0, 0, 0, 0, 1, 16, 'A friendly fungus that protects roots from rot.', { microbes: 1, rot: 0.5 }],
    ['osmo_14', 'Slow-release prills 14-14-14 (3–4 months)', 'hort', 14, 14, 14, 2, 100, 16, 'Resin-coated pellets that release with warmth and water.', null, 2],
    ['osmo_19', 'Slow-release prills 19-6-12 (veg)', 'hort', 19, 6, 12, 2, 100, 17, 'High-nitrogen controlled release.', null, 2],
    ['osmo_10', 'Slow-release prills 10-10-20 (fruit)', 'hort', 10, 10, 20, 2, 100, 17, 'High-potassium controlled release for fruiting.', null, 2],
    ['tomatofeed', 'Organic tomato feed 4-3-6 (granular)', 'verde', 4, 3, 6, 4, 30, 12, 'Balanced for fruiting veg.'],
    ['allpurpose', 'Organic all-purpose 5-5-5', 'verde', 5, 5, 5, 3, 30, 11, 'Middle of the road.'],
    ['citrus', 'Citrus and fruit tree food 6-4-6', 'verde', 6, 4, 6, 4, 45, 14, 'With iron and magnesium for fruit trees.'],
    ['acid', 'Acid-lover food 4-3-4', 'verde', 4, 3, 4, 2, 40, 13, 'For blueberries and tea.', { ph: -0.2 }],
    ['bloomorg', 'Organic bloom booster 2-8-4', 'kiwi', 2, 8, 4, 3, 30, 15, 'Phosphorus and potassium for flowering.'],
    ['compost_tea', 'Compost tea brew (bucket)', 'kiwi', 0.3, 0.1, 0.3, 0.2, 5, 6, 'Aerated tea: a quick shot of microbes. Brew and use the same day.', { microbes: 1 }],
    ['fpj', 'Fermented plant juice (KNF)', 'eco', 0.5, 0.2, 0.6, 0.2, 7, 5, 'Korean natural farming: fermented fast-growing tips with brown sugar.', { microbes: 1 }],
    ['wca', 'Water-soluble calcium (KNF eggshell)', 'eco', 0, 0, 0, 3, 7, 5, 'Eggshells dissolved in vinegar; calcium for fruit set.'],
  ];
  for (const [id, name, br, n, pp, k, ca, days, cost, desc, fx, tier] of FEEDS) add({ id: 'feed_' + id, cat: 'feed', brand: br, name, cost, desc: `${desc} Releases over about ${days} days.`, slot: true, uses: 6, tier: tier || 1, eff: { npk: [n, pp, k, ca], days, fx: fx || {} } });
  // sprays and controls: consumables, protect the whole garden for some days
  const SPRAYS = [
    ['neem', 'Cold-pressed neem oil', 'bio', 14, 7, { aphid: 0.6, mite: 0.6, whitefly: 0.6, thrips: 0.4, cat: 0.3 }, { pm: 0.3 }, 'Repels and disrupts insect growth; mild fungicide. Spray at dusk, never on buds or open flowers.', 0],
    ['soap', 'Insecticidal potassium soap', 'bio', 9, 3, { aphid: 0.8, mite: 0.6, whitefly: 0.7, thrips: 0.5 }, {}, 'Kills soft-bodied insects on contact. No residue.', 0],
    ['hortoil', 'Horticultural mineral oil', 'hort', 12, 5, { mite: 0.7, aphid: 0.6, whitefly: 0.6 }, { pm: 0.2 }, 'Smothers mites and eggs.', 1],
    ['pyrethrin', 'Natural pyrethrin', 'natur', 16, 2, { aphid: 0.9, cat: 0.8, whitefly: 0.8, thrips: 0.8, mite: 0.3 }, {}, 'Fast knockdown from chrysanthemum flowers. Also harms bees: spray at dusk.', 1],
    ['spinosad', 'Spinosad', 'natur', 22, 7, { cat: 0.95, thrips: 0.9, fly: 0.5 }, {}, 'From a soil bacterium. Excellent on caterpillars, thrips and leaf miners.', 1],
    ['bt', 'Bt (Bacillus thuringiensis kurstaki)', 'bio', 15, 7, { cat: 0.95 }, {}, 'A bacterium that only kills caterpillars. Safe for everything else, even right up to harvest.', 0],
    ['de', 'Diatomaceous earth', 'eco', 8, 5, { slug: 0.6, aphid: 0.3, thrips: 0.3 }, {}, 'Fossil powder that cuts soft bodies. Useless once wet.', 0],
    ['sulfurdust', 'Wettable sulfur', 'field', 10, 7, { mite: 0.5 }, { pm: 0.8 }, 'Classic mildew preventer. Never within two weeks of an oil spray, and not above 32 °C.', 2],
    ['copper', 'Copper fungicide', 'field', 14, 10, {}, { pm: 0.4, mold: 0.5, blight: 0.8 }, 'Protects against blight and leaf spots. Builds up in soil if overused.', 3],
    ['bicarb', 'Potassium bicarbonate', 'bio', 11, 5, {}, { pm: 0.75 }, 'Changes leaf pH so mildew cannot grow. Fine in flower if used early.', 0],
    ['bsub', 'Bacillus subtilis biofungicide', 'bio', 19, 7, {}, { pm: 0.6, mold: 0.55, blight: 0.5 }, 'Live bacteria that outcompete mildew and grey mould.', 0],
    ['bamy', 'Bacillus amyloliquefaciens biofungicide', 'natur', 24, 7, {}, { pm: 0.65, mold: 0.6, blight: 0.55 }, 'Another protective bacterium; rotate with B. subtilis.', 0],
    ['milk', 'Milk spray (1:9)', 'eco', 2, 4, {}, { pm: 0.5 }, 'Home remedy with real trial support against powdery mildew.', 0],
    ['garlic', 'Garlic and chilli spray', 'eco', 3, 3, { aphid: 0.4, cat: 0.3, mammal: 0.3 }, {}, 'Repellent. Smells strong for a day.', 0],
    ['kaolin', 'Kaolin clay particle film', 'hort', 20, 10, { fly: 0.7, thrips: 0.4, bird: 0.2 }, {}, 'A white clay coat that hides fruit from fruit flies and reflects heat. Wash fruit after harvest.', 0],
    ['slugpellet', 'Iron phosphate slug pellets', 'natur', 9, 10, { slug: 0.85 }, {}, 'Wildlife-safe slug bait.', 0],
    ['beer', 'Beer traps (set of 4)', 'eco', 5, 6, { slug: 0.5 }, {}, 'Slugs crawl in and drown.', 0],
    ['flytrap', 'Fruit-fly bait traps (methyl eugenol)', 'natur', 18, 21, { fly: 0.7 }, {}, 'Lures and kills male fruit flies. Standard in Malaysian orchards.', 0],
    ['yellowcard', 'Yellow sticky cards (20)', 'bio', 7, 21, { whitefly: 0.4, aphid: 0.25, thrips: 0.2 }, {}, 'Catch flying pests and show you what is around.', 0],
    ['bluecard', 'Blue sticky cards (20)', 'bio', 7, 21, { thrips: 0.45 }, {}, 'Thrips prefer blue.', 0],
    ['pheromone', 'Moth pheromone traps', 'natur', 15, 30, { cat: 0.45 }, {}, 'Catches male moths so fewer eggs are laid.', 0],
    ['bagfruit', 'Fruit protection bags (50)', 'field', 8, 40, { fly: 0.9, bird: 0.8, mammal: 0.4 }, {}, 'Paper or mesh bags slipped over young fruit: the traditional Asian answer to fruit flies.', 0],
  ];
  for (const [id, name, br, cost, days, pest, dis, desc, phi] of SPRAYS) add({ id: 'spray_' + id, cat: 'pest', brand: br, name, cost, uses: 5, spray: true, eff: { days, pest, dis }, phi, desc: desc + (phi ? ` Wait ${phi * 3} days after spraying before harvest.` : '') });
  // beneficial insects: release once, stay for weeks
  const BENE = [
    ['ladybug', 'Ladybird beetles (1,500)', 'natur', 30, 21, { aphid: 0.75, whitefly: 0.2 }, 'Each eats about 50 aphids a day. Release at dusk on damp plants so they stay.'],
    ['lacewing', 'Green lacewing larvae (1,000)', 'natur', 32, 25, { aphid: 0.7, thrips: 0.4, whitefly: 0.4, mite: 0.2, cat: 0.15 }, 'Voracious "aphid lions".'],
    ['persimilis', 'Phytoseiulus persimilis (2,000)', 'natur', 38, 28, { mite: 0.85 }, 'Predatory mite that eats spider mites, eggs and all. Needs humidity over 60%.'],
    ['californicus', 'Neoseiulus californicus (2,000)', 'natur', 34, 35, { mite: 0.65, thrips: 0.2 }, 'Tougher predatory mite: copes with heat and low humidity.'],
    ['swirskii', 'Amblyseius swirskii (25,000)', 'natur', 36, 35, { thrips: 0.7, whitefly: 0.7 }, 'Predatory mite for thrips and whitefly; loves warmth.'],
    ['cucumeris', 'Neoseiulus cucumeris sachets', 'natur', 25, 40, { thrips: 0.6 }, 'Slow-release sachets of thrips predators.'],
    ['encarsia', 'Encarsia formosa wasps', 'natur', 30, 30, { whitefly: 0.75 }, 'Tiny wasps that lay eggs in whitefly scales.'],
    ['aphidius', 'Aphidius colemani wasps', 'natur', 30, 30, { aphid: 0.7 }, 'Parasitic wasps that turn aphids into bronze "mummies".'],
    ['trichogramma', 'Trichogramma egg cards', 'natur', 22, 20, { cat: 0.6 }, 'Wasps that parasitise moth eggs before the caterpillars hatch.'],
    ['nematode_s', 'Beneficial nematodes (Steinernema)', 'natur', 28, 45, { slug: 0.3, thrips: 0.25, cat: 0.15 }, 'Watered into the soil: kills grubs, fungus gnat larvae and thrips pupae.'],
    ['nematode_p', 'Slug nematodes (Phasmarhabditis)', 'natur', 26, 42, { slug: 0.75 }, 'Microscopic worms that kill slugs underground.'],
    ['mantis', 'Praying mantis egg cases (3)', 'natur', 18, 60, { cat: 0.25, aphid: 0.1 }, 'Fun generalist predators. They eat good bugs too.'],
    ['hoverfly', 'Hoverfly attractant strip', 'eco', 12, 60, { aphid: 0.35 }, 'Flowers whose nectar feeds hoverflies, whose larvae eat aphids.'],
  ];
  for (const [id, name, br, cost, days, pest, desc] of BENE) add({ id: 'bene_' + id, cat: 'bene', brand: br, name, cost, uses: 1, spray: true, bene: true, eff: { days, pest, dis: {} }, desc: desc + ' Do not combine with insecticide sprays.' });
  // irrigation
  const WATER = [
    ['can5', 'Watering can 5 L', 'verde', 8, {}, 'Basic. You water by hand from the Feed tab.'],
    ['can10', 'Galvanised watering can 10 L with rose', 'steel', 28, {}, 'A fine rose stops the soil from washing out.'],
    ['hose', 'Garden hose 25 m with spray gun', 'aqua', 30, {}, 'Faster hand watering.'],
    ['soaker', 'Soaker hose 15 m', 'aqua', 22, { auto: 0.5, leafwet: 0 }, 'Weeps water at the soil: dry leaves mean less disease. Needs you to turn the tap on, or a timer.'],
    ['drip_grav', 'Gravity drip kit with 20 L bucket', 'aqua', 35, { auto: 0.7 }, 'Waters slowly from a raised bucket. Refill weekly.'],
    ['drip_kit', 'Pressure-compensating drip kit (4 pots)', 'aqua', 55, { auto: 0.85 }, 'One emitter per pot, even flow. Pair with a timer for full automation.', 2],
    ['timer_mech', 'Mechanical tap timer', 'aqua', 18, { timer: 0.8 }, 'Turns water off after a set time. Combine with soaker or drip.'],
    ['timer_smart', 'Smart Wi-Fi water timer with rain delay', 'aqua', 65, { timer: 1, rainskip: 1 }, 'Skips watering when rain is forecast. Combine with soaker or drip.', 2],
    ['moist_sensor', 'Soil moisture sensor for timer', 'aqua', 40, { timer: 1, rainskip: 1, sense: 1 }, 'Waters only when the pot is actually dry.', 3],
    ['barrel200', 'Rain barrel 200 L with diverter', 'eco', 60, { rainwater: 1 }, 'Soft rainwater, no chlorine and pH about 6. Free water.'],
    ['ibc1000', 'IBC rain tank 1,000 L', 'eco', 180, { rainwater: 1 }, 'Holds enough for a dry month.', 2],
    ['olla', 'Terracotta ollas (4)', 'terra', 32, { auto: 0.5 }, 'Unglazed clay pots buried in the soil seep water to the roots. An ancient method.'],
    ['spikes', 'Self-watering bottle spikes (8)', 'verde', 9, { auto: 0.3 }, 'Upturned bottles: a few days of backup when you are away.'],
    ['wick', 'Wicking reservoir trays (4)', 'verde', 40, { auto: 0.6 }, 'Pots sit over a water reservoir and drink from below.'],
    ['mister', 'Misting line with nozzles', 'aqua', 45, { mist: 1 }, 'Fine mist cools the air by 3–6 °C on dry, hot afternoons. Raises mildew risk in humid climates.', 2],
  ];
  for (const [id, name, br, cost, eff, desc, tier] of WATER) add({ id: 'water_' + id, cat: 'water', brand: br, name, cost, eff, desc, tier: tier || 1 });
  // supports
  const SUP = [
    ['bamboo', 'Bamboo canes 1.8 m (20)', 'field', 8, { stake: 1 }, 'The classic stake.'],
    ['cage', 'Tomato cages (4)', 'steel', 24, { stake: 1, cage: 1 }, 'Cone cages hold bushy plants upright.'],
    ['spiral', 'Spiral steel stakes (4)', 'steel', 20, { stake: 1 }, 'Wind the main stem up the spiral, no ties needed.'],
    ['trellis', 'Trellis net 1.5 × 5 m', 'field', 14, { net: 1 }, 'A horizontal or vertical net: SCROG outdoors, or climbing beans and cucumbers.'],
    ['obelisk', 'Steel obelisk', 'steel', 45, { stake: 1 }, 'Decorative climbing frame.'],
    ['panel', 'Cattle panel arch', 'fort', 90, { stake: 1, net: 1 }, 'A bent welded panel: a tunnel for squash and beans.', 2],
    ['velcro', 'Velcro plant tape', 'verde', 6, { ties: 1 }, 'Soft, reusable ties.'],
    ['twist', 'Soft rubber twist ties', 'verde', 7, { ties: 1 }, 'For LST and bending.'],
    ['clips', 'Trellis clips (50)', 'verde', 6, { ties: 1 }, 'Clip stems to strings.'],
    ['yoyo', 'Plant yo-yos (8)', 'hort', 16, { ties: 1, stake: 1 }, 'Spring-loaded hangers that hold up heavy colas.'],
  ];
  const SUPKIT = { bamboo: { sup: 'stake' }, cage: { sup: 'cage' }, spiral: { sup: 'spiral' }, trellis: { sup: 'trellis' }, obelisk: { sup: 'frame' }, panel: { sup: 'frame' }, velcro: { tie: 'velcro' }, twist: { tie: 'twist' }, clips: { tie: 'clips' }, yoyo: { sup: 'yoyo', tie: 'clips' } };
  for (const [id, name, br, cost, eff, desc, tier] of SUP) add(Object.assign({ kit: SUPKIT[id] }, { id: 'sup_' + id, cat: 'support', brand: br, name, cost, eff, desc, tier: tier || 1 }));
  // tools and meters
  const TOOLS = [
    ['snips', 'Micro-tip pruning snips', 'steel', 14, { snips: 1 }, 'Precise cuts for trimming and harvesting.'],
    ['secateurs', 'Bypass secateurs', 'steel', 35, { snips: 1 }, 'Clean scissor cuts that heal fast.'],
    ['loppers', 'Bypass loppers', 'steel', 40, { snips: 1 }, 'For woody stems.'],
    ['saw', 'Folding pruning saw', 'steel', 28, {}, 'For fruit tree branches.'],
    ['trowel', 'Stainless trowel', 'steel', 12, {}, 'For planting and top-dressing.'],
    ['horihori', 'Hori-hori knife', 'steel', 30, {}, 'Japanese digging knife.'],
    ['sprayer1', 'Hand sprayer 1 L', 'verde', 6, { sprayer: 1 }, 'For small spray jobs.'],
    ['sprayer5', 'Pump sprayer 5 L', 'verde', 25, { sprayer: 1.2 }, 'Even coverage; sprays last a little longer.'],
    ['sprayer16', 'Backpack sprayer 16 L', 'field', 70, { sprayer: 1.3 }, 'Pro coverage under leaves too.', 2],
    ['soilthermo', 'Soil thermometer', 'steel', 9, { soilT: 1 }, 'Shows root-zone temperature.'],
    ['phpen', 'Soil pH meter', 'hort', 25, { ph: 1 }, 'Read root-zone pH.'],
    ['ecpen', 'Soil EC / salinity probe', 'hort', 45, { ec: 1 }, 'Read root-zone salts.'],
    ['testkit', 'Soil NPK test kit', 'hort', 20, { ph: 1 }, 'Colour tests for N, P, K and pH.'],
    ['rain', 'Rain gauge', 'field', 7, { gauge: 1 }, 'Shows how much rain fell.'],
    ['minmax', 'Min/max thermometer', 'field', 15, { minmax: 1 }, 'Records the coldest night and hottest day.'],
    ['station', 'Wi-Fi weather station', 'aqua', 140, { forecast: 5, gauge: 1, minmax: 1 }, 'Wind, rain, temperature, humidity and a 5-day forecast.', 2],
    ['luxmeter', 'Quantum PAR meter', 'hort', 180, { par: 1 }, 'Real sunlight PPFD readings.', 3],
    ['brix', 'Brix refractometer', 'hort', 30, { brix: 1 }, 'Measures sugar in fruit sap: a quality guide.'],
    ['loupe', '60× jeweller\'s loupe', 'steel', 8, { loupe: 1 }, 'See trichomes and tiny pests.'],
    ['scope', 'USB digital microscope', 'hort', 45, { loupe: 1, scope: 1 }, 'Spots mites and eggs early.', 2],
    ['basket', 'Harvest trug', 'field', 18, {}, 'Wide basket: fruit does not bruise.'],
    ['gloves', 'Nitrile garden gloves', 'verde', 5, {}, 'Essential for superhot peppers.'],
    ['kneeler', 'Garden kneeler', 'verde', 15, {}, 'Your knees will thank you.'],
  ];
  const TOOLKIT = { snips: { cut: 'snips' }, secateurs: { cut: 'secateurs' }, loppers: { cut: 'loppers' }, saw: { cut: 'saw' } };
  for (const [id, name, br, cost, eff, desc, tier] of TOOLS) add({ kit: TOOLKIT[id], id: 'tool_' + id, cat: 'tool', brand: br, name, cost, eff, desc, tier: tier || 1 });
  // companion plants
  const COMP = [
    ['marigold', 'French marigold border', 6, { whitefly: 0.3, aphid: 0.1 }, 'Root exudates deter nematodes; the smell confuses whitefly.'],
    ['nasturtium', 'Nasturtium trap crop', 5, { aphid: 0.35, cat: 0.2 }, 'Aphids and cabbage whites go for it first: sacrifice it to save the main crop.'],
    ['basilc', 'Basil interplant', 4, { thrips: 0.2, fly: 0.15, whitefly: 0.15 }, 'Strong oils mask tomatoes and peppers from some pests.'],
    ['borage', 'Borage', 4, { pollin: 0.3, cat: 0.1 }, 'Bee magnet: better fruit set.'],
    ['lavenderc', 'Lavender edging', 9, { pollin: 0.25, aphid: 0.1 }, 'Pollinators all summer.'],
    ['alyssum', 'Sweet alyssum', 4, { aphid: 0.3, pollin: 0.15 }, 'Feeds hoverflies and tiny parasitic wasps.'],
    ['dill', 'Dill and fennel patch', 4, { aphid: 0.25, cat: 0.15 }, 'Umbrella flowers feed lacewings and ladybirds.'],
    ['chivesc', 'Garlic chives border', 4, { aphid: 0.2, mammal: 0.1 }, 'Allium smell keeps aphids and some mammals away.'],
    ['phacelia', 'Phacelia', 4, { pollin: 0.3, aphid: 0.15 }, 'Bees love it; also a green manure.'],
    ['sunflower', 'Sunflower screen', 5, { pollin: 0.2, bird: -0.2, windc: 0.15 }, 'Pollinators and a light windbreak, but attracts birds.'],
    ['lemongrassc', 'Lemongrass clumps', 6, { fly: 0.1, mammal: 0.05 }, 'Citronella-scented; popular around Malaysian gardens.'],
    ['tansy', 'Tansy', 4, { aphid: 0.15, cat: 0.1 }, 'Old-fashioned insect repellent herb.'],
    ['buckwheat', 'Buckwheat strip', 3, { pollin: 0.2, aphid: 0.15 }, 'Flowers in 4 weeks: fast food for beneficials.'],
  ];
  for (const [id, name, cost, eff, desc] of COMP) { const pest = {}, e = {}; for (const k in eff) (PESTS[k] ? pest : e)[k] = eff[k]; add({ id: 'comp_' + id, cat: 'companion', brand: 'kiwi', name, cost, eff: Object.assign(e, { pest }), desc }); }
  // garden lighting: keeps short-day plants (cannabis, chrysanthemum-type crops) in veg outdoors, and the brighter ones add growing light
  const GLIGHT = [
    ['nightbreak', 'Night-break bulb string', 'verde', 35, { mode: 'break', ppfd: 4, watts: 40 }, 'Warm LED bulbs strung over the beds that come on for an hour at midnight. Breaking up the long night keeps cannabis and other short-day plants in veg. Too dim to help growth.', 1],
    ['floodext', 'Weatherproof LED floods', 'aqua', 140, { mode: 'extend', ppfd: 45, watts: 200 }, 'Two IP65 floods on posts. They switch on at sunset and stretch the day to your target, which holds veg and adds a little light.', 1],
    ['polebar', 'IP66 LED grow bars on poles', 'hort', 520, { mode: 'extend', ppfd: 230, watts: 960 }, 'Full-spectrum bars on steel poles above each row. They hold veg and give real growing light after dusk, so plants keep building in short-day seasons.', 2],
  ];
  for (const [id, name, br, cost, eff, desc, tier] of GLIGHT) add({ id: 'glight_' + id, cat: 'light', brand: br, name, cost, eff, desc, tier: tier || 1 });
  // fans and airflow: dry the leaves after rain and on still nights, so less mould and mildew. They also dry the pots and cost power.
  const FANS = [
    ['clip_solar', 'Solar clip fans (pair)', 'verde', 28, { air: 0.5, solar: 1, watts: 0 }, 'Two small fans clipped to the pot frames, run by their own solar panel. Free to run, but they only spin in sunshine, so they do nothing on wet nights.'],
    ['pedestal', 'Outdoor pedestal fan, IP44', 'aqua', 65, { air: 1, watts: 55, dry: 0.12 }, 'A weatherproof standing fan aimed through the pots. Dries leaves after rain and moves the still, muggy air that brings mildew.'],
    ['mistfan', 'Misting fan', 'aqua', 120, { air: 0.9, watts: 70, mistcool: 4, dry: 0.05 }, 'A fan with a ring of fine misting nozzles. Cools the plants by up to 4 °C on hot, dry afternoons, but in humid weather it only wets the leaves.', 2],
    ['haf', 'Greenhouse circulation fans (2 × HAF)', 'hort', 150, { air: 1.2, watts: 90, under: 1.6, humidCut: 0.5, pollin: 0.12 }, 'Horizontal airflow fans hung in a greenhouse or tunnel. They keep the air turning so the damp layer around the leaves never settles. Weak in the open air.', 2],
    ['exhaust', 'Greenhouse exhaust fan with louvre and thermostat', 'fort', 280, { air: 0.8, watts: 160, under: 1.4, humidCut: 0.8, heatCut: 0.5 }, 'Pulls hot, wet air out of a greenhouse or tunnel when it gets warm, so it never cooks or sweats. Only does something under a cover.', 3],
  ];
  for (const [id, name, br, cost, eff, desc, tier] of FANS) add({ id: 'air_' + id, cat: 'air', brand: br, name, cost, eff, desc, tier: tier || 1 });
  // wildlife and weather guards
  const WILD = [
    ['coppertape', 'Copper slug tape', 'eco', 9, { pest: { slug: 0.55 } }, 'Slugs get a tiny shock crossing copper.'],
    ['chicken_wire', 'Chicken wire cages', 'field', 20, { pest: { mammal: 0.5, bird: 0.6 }, guard: 0.8 }, 'Galvanised wire cages over each pot. Keeps most animals from digging up seedlings, stealing fruit or dragging small plants away. Rats can chew through and monkeys can lift a loose cage.'],
    ['hardware', 'Hardware cloth cages', 'steel', 35, { pest: { mammal: 0.75, bird: 0.7 }, guard: 0.95 }, 'Rat-proof 6 mm welded steel mesh, pegged down. Almost nothing gets in, but you lift a cage every time you water, prune or pick.'],
    ['efence', 'Solar electric fence', 'fort', 160, { pest: { mammal: 0.85 }, guard: 0.9 }, 'Stops monkeys, deer, boar and rabbits around the whole garden. Rats and squirrels still slip under the bottom wire.', 3],
    ['scaretape', 'Bird scare tape', 'field', 5, { pest: { bird: 0.3 } }, 'Shiny tape that flashes and hums in the wind. Birds get used to it.'],
    ['owl', 'Owl decoy with moving head', 'field', 25, { pest: { bird: 0.35, mammal: 0.1 }, guard: 0.1 }, 'Move it every few days or the birds learn it is fake.'],
    ['ultrasonic', 'Ultrasonic animal repeller', 'aqua', 40, { pest: { mammal: 0.35 }, guard: 0.3 }, 'Motion-activated; works on some animals some of the time, and they get used to it.'],
    ['sprinkler_pir', 'Motion-activated sprinkler', 'aqua', 60, { pest: { mammal: 0.6, bird: 0.3 }, guard: 0.55, water: 1 }, 'A burst of water scares off monkeys, cats and birds. It also splashes the pots, so leaves stay wetter.', 2],
    ['beehotel', 'Solitary bee hotel', 'eco', 25, { pollin: 0.25 }, 'Home for mason and leafcutter bees.'],
    ['bumble', 'Bumblebee hive (60 workers)', 'natur', 90, { pollin: 0.6 }, 'Buzz pollination: tomatoes and peppers set much better.', 2],
    ['stingless', 'Stingless bee (kelulut) log hive', 'natur', 120, { pollin: 0.55 }, 'Native Malaysian stingless bees: gentle pollinators, plus a little honey.', 2],
    ['birdbath', 'Bird bath', 'field', 20, { pest: { cat: 0.15, bird: -0.1 } }, 'Insect-eating birds visit (but they may peck fruit too).'],
    ['batbox', 'Bat box', 'eco', 30, { pest: { cat: 0.2 } }, 'Bats eat thousands of moths a night.'],
    ['frost_alarm', 'Frost alarm', 'aqua', 25, { alarm: 1 }, 'Warns you before a frost night so you can cover plants.'],
    ['lights_c9', 'Old-style incandescent string lights', 'verde', 20, { frost: 1 }, 'Old bulbs give off enough heat under a frost cloth to save a night.'],
    ['heatcable', 'Soil heating cable', 'hort', 45, { soilheat: 4 }, 'Keeps roots warm in cold climates.', 2],
    ['thermal', 'Water barrels for thermal mass', 'eco', 30, { frost: 1, heat: -0.5 }, 'Black barrels soak up the day\'s heat and release it at night.'],
  ];
  const GUARDS = ['coppertape', 'chicken_wire', 'hardware', 'efence', 'scaretape', 'owl', 'ultrasonic', 'sprinkler_pir'];
  for (const [id, name, br, cost, eff, desc, tier] of WILD) add({ id: 'wild_' + id, cat: GUARDS.includes(id) ? 'guard' : 'wild', brand: br, name, cost, eff, desc, tier: tier || 1 });
  // beds and drainage (garden-wide)
  const BEDS = [
    ['potfeet', 'Pot feet (12)', 'terra', 8, { drain: 0.3 }, 'Lifts pots off the patio so water drains and roots breathe.'],
    ['saucers', 'Pot saucers', 'terra', 10, { drain: -0.2, auto: 0.15 }, 'Catch runoff (and hold water a little longer). Empty them in the rainy season.'],
    ['caddy', 'Rolling plant caddies (4)', 'steel', 40, { drain: 0.3, move: 1 }, 'Roll pots into shade or under cover on bad days.'],
    ['raised_cedar', 'Cedar raised bed 1.2 × 2.4 m', 'fort', 180, { drain: 0.5, soilT: 1, rootRoom: 1.15 }, 'Pots sit sunk into a raised bed: steadier moisture and temperature.', 2],
    ['raised_steel', 'Galvanised steel raised bed', 'fort', 150, { drain: 0.5, soilT: 1.5, rootRoom: 1.15 }, 'Modular metal bed; warms quickly in spring.', 2],
    ['perlite_bag', 'Perlite 100 L', 'terra', 18, { drain: 0.35 }, 'Mix into heavy soil so it drains in monsoon rain.'],
    ['pumice', 'Pumice 50 L', 'terra', 22, { drain: 0.35 }, 'Heavier than perlite, does not float.'],
    ['gravelbase', 'Gravel drainage base', 'field', 12, { drain: 0.2 }, 'A gravel pad under the pots.'],
  ];
  for (const [id, name, br, cost, eff, desc, tier] of BEDS) add({ id: 'bed_' + id, cat: 'bed', brand: br, name, cost, eff, desc, tier: tier || 1 });
  const ITEM = id => ITEMS.find(x => x.id === id);
  /* ---------- pluses and minuses: every item helps with something and costs you something, as in real gardens ---------- */
  const PM = {
    cloche_glass: [['A mini greenhouse for one seedling', 'Stops slugs and birds getting at it'], ['Cooks the plant on hot, sunny days', 'Only fits seedlings']],
    cloche_plastic: [['Cheap warmth for seedlings'], ['Blows away in storms', 'Overheats in strong sun']],
    fleece_17: [['Light frost cover that keeps insects off'], ['Blocks 12% of the light: take it off on warm days']],
    fleece_30: [['About 3 °C of frost protection'], ['Blocks 20% of the light']],
    fleece_50: [['The most frost protection you can lay on a plant'], ['Blocks a third of the light: daytime growth suffers if left on']],
    rain_umbrella: [['Keeps rain off buds and fruit', 'Cheap and quick to put up'], ['Sideways rain still gets in', 'Shades the plants a little']],
    rain_shelter: [['No rain on the plants with full airflow', 'The best answer to bud rot in the tropics'], ['Costly', 'Roof cuts 12% of the light']],
    coldframe: [['Strong frost and wind protection', 'Ideal for hardening off'], ['Low: tall plants do not fit', 'Overheats unless you open the lid']],
    minigh: [['Cheap season extension'], ['Blows over in storms', 'Passes only 80% of the light']],
    polytunnel: [['Big warmth gain, frost-free nights', 'Keeps most animals out'], ['Humid inside: mould and mildew unless fans or vents move the air', 'Very hot on sunny days in warm climates']],
    hoophouse: [['Roll-up sides vent heat and damp', 'Keeps animals out'], ['Expensive']],
    gh_poly: [['Holds heat well at night', 'Diffuse light reaches the lower leaves'], ['Humid inside without fans', 'Cooks plants in tropical heat']],
    gh_glass: [['Best light of any greenhouse', 'Auto vents open on hot days'], ['The most expensive cover']],
    insect_mesh: [['Keeps moths, whitefly and fruit flies off'], ['Keeps bees out too: hand-pollinate fruit crops', 'Cuts airflow a little']],
    bird_net: [['Cheap fruit protection from birds'], ['Animals tear it; it only slows them down']],
    butterfly_net: [['Stops caterpillar moths and birds, lets bees in'], ['Small insects get through']],
    hail_net: [['Takes the hit from hail and heavy drops'], ['Slight shade']],
    windbreak_mesh: [['Halves wind, so fewer snapped stems'], ['Still air holds more damp: watch for mildew']],
    windbreak_fence: [['Permanent wind shelter without turbulence'], ['Costly', 'Still air behind it holds damp']],
    wall_o_water: [['Strong frost protection for single young plants'], ['Only for small plants', 'Fiddly to fill']],
    air_clip_solar: [['Free to run, no wiring'], ['Only works in sunshine', 'Weak airflow']],
    air_pedestal: [['Strong airflow: leaves dry fast after rain', 'Tougher stems that stand up to storms'], ['Uses power', 'Pots dry out about 12% faster']],
    air_mistfan: [['Cools plants by up to 4 °C on hot, dry days'], ['In humid weather it only wets the leaves: more mildew', 'Uses power']],
    air_haf: [['Keeps greenhouse air moving: far less mould under cover', 'Moves pollen in a closed house'], ['Uses power', 'Weak outside a greenhouse or tunnel']],
    air_exhaust: [['Stops a greenhouse cooking or sweating', 'Removes damp air under cover'], ['Uses the most power', 'Does nothing in the open air']],
    wild_coppertape: [['Slugs will not cross it'], ['Only slugs']],
    wild_chicken_wire: [['Stops most animals stealing fruit or digging up plants', 'Cheap'], ['Rats chew through it', 'Monkeys can lift a loose cage']],
    wild_hardware: [['Almost nothing gets in', 'Rat-proof'], ['You lift the cage every time you tend the plant']],
    wild_efence: [['Protects the whole garden from monkeys, deer and boar'], ['Rats and squirrels slip under it', 'Expensive']],
    wild_scaretape: [['Very cheap'], ['Birds get used to it in days']],
    wild_owl: [['Scares birds for a while'], ['Animals soon learn it is fake']],
    wild_ultrasonic: [['No mess, no cages'], ['Only works on some animals, some of the time']],
    wild_sprinkler_pir: [['A real fright for monkeys, cats and birds'], ['Wets the leaves at night: more mildew']],
    wild_beehotel: [['More pollination for fruit crops'], ['Takes a season to fill up']],
    wild_bumble: [['Buzz pollination: tomatoes and peppers set much better'], ['Colony lasts about 8 weeks']],
    wild_birdbath: [['Insect-eating birds visit'], ['Birds also peck fruit']],
    wild_heatcable: [['Warm roots in cold soil'], ['Uses power']],
    water_soaker: [['Water goes to the soil, leaves stay dry'], ['Needs a timer to be automatic']],
    water_drip_kit: [['Even water to every pot'], ['Clogs without a filter']],
    water_mister: [['Cools the air on hot, dry afternoons'], ['Raises mildew risk in humid climates']],
    water_olla: [['Waters slowly for days with no power'], ['Only for big pots and beds']],
    bed_saucers: [['Pots hold water longer'], ['Waterlogged roots in the rainy season']],
    bed_caddy: [['Roll pots under cover on bad days'], ['Wheels rust and jam']],
    sup_bamboo: [['Cheap single stake'], ['Holds one main stem only']],
    sup_cage: [['Holds bushy tomatoes, peppers and aubergines without ties', 'Fruit stays off the ground'], ['Too short for tall vines']],
    sup_spiral: [['No ties: wind the stem up the spiral'], ['Only for single-stem plants']],
    sup_trellis: [['SCROG outdoors, and climbing vines go up it'], ['Branches are woven in for good: hard to move the pot']],
    sup_velcro: [['Gentle and reusable: never cuts into stems'], ['Holds a little less firmly']],
    sup_twist: [['Strong grip for bending and supercropping'], ['Can bruise soft stems if pulled tight']],
    sup_clips: [['Quick to clip vines to strings'], ['Weak for bending branches down']],
    sup_yoyo: [['Holds heavy colas and trusses up into the light'], ['Needs something above to hang from']],
    tool_snips: [['Clean cuts on soft stems: fast healing'], ['Too fine for woody branches']],
    tool_secateurs: [['Clean cuts on woody stems'], ['Crushes very soft stems a little']],
    tool_loppers: [['Thick woody branches'], ['Useless on soft plants']],
    glight_nightbreak: [['Cheap way to hold veg'], ['Too dim to add any growth']],
    glight_floodext: [['Holds veg and adds a little light'], ['Uneven light, uses power']],
    glight_polebar: [['Real growing light after dusk'], ['Expensive to buy and run']],
  };
  const fmtP = v => Math.round(v);
  function prosCons(x) {
    const e = x.eff || {}, pm = PM[x.id] || PM[x.id.replace(/^(mulch|feed|spray|bene|comp)_/, '')] || [[], []], P = pm[0].slice(), M = (pm[1] || []).slice();
    const has = (L, re) => L.some(t => re.test(t));
    if (e.light && e.light < 0.95 && !has(M, /light/i)) M.push(`Blocks ${fmtP((1 - e.light) * 100)}% of the light`);
    if (e.watts && !has(M, /power/i)) M.push(`Uses ${e.watts} W`);
    if (e.humid && !has(M, /humid/i)) M.push('Traps humidity: more mould and mildew unless the air is moved');
    if (e.drain < 0 && !has(M, /water/i)) M.push('Holds water: soggy roots in wet weather');
    if (e.pest) { for (const k in e.pest) if (e.pest[k] < 0 && PESTS[k]) M.push(`Draws in ${PESTS[k].name.toLowerCase()}`); }
    if (x.cat === 'mulch') { if (e.soilT >= 2) P.push('Warms cold soil'); if (e.soilT >= 2) M.push('Too hot around roots in tropical sun'); if (e.evap >= 0.45) P.push('Holds moisture: less watering'); if (e.feed) P.push('Feeds the soil as it rots'); if (e.slug > 1) M.push('Slugs hide under it'); }
    if (x.cat === 'feed') { const n = e.npk || [0, 0, 0, 0]; if (n[0] >= 4) M.push('Strong nitrogen: burns young plants if overdone'); if (e.days >= 60) P.push('Feeds for months from one dose'); if (e.days <= 15) M.push('Used up fast'); if ((e.fx || {}).ph > 0) M.push('Raises pH'); if ((e.fx || {}).ph < 0) M.push('Lowers pH'); }
    if (x.spray && !x.bene) { if (x.phi) M.push(`Wait ${x.phi * 3} days before harvest`); if (/pyrethrin|spinosad|soap|hortoil/.test(x.id)) M.push('Kills beneficial insects you released'); }
    if (x.bene) M.push('Insecticide sprays kill them');
    if (!P.length) { const ks = Object.keys(e.pest || {}).filter(k => PESTS[k] && e.pest[k] > 0).sort((a, b) => e.pest[b] - e.pest[a]); if (ks.length) P.push('Protects against ' + ks.slice(0, 3).map(k => PESTS[k].name.toLowerCase()).join(', ')); }
    return [P, M];
  }

  /* ---------- the garden world ---------- */
  const SHARED = ['money', 'xp', 'earned', 'spent', 'sold', 'made', 'kwh', 'nutSpend', 'stock', 'stockUid', 'batches', 'procEq', 'goals', 'opt', 'log', 'harvests', 'hour', 'story', 'nextId', 'nut', 'notes'];
  function link(MAIN) {
    const W = MAIN.garden; if (!W) return null;
    for (const k of SHARED) Object.defineProperty(W, k, { get: () => MAIN[k], set: v => { MAIN[k] = v; }, enumerable: false, configurable: true });
    Object.defineProperty(W, 'main', { value: MAIN, enumerable: false, configurable: true, writable: true });
    applyLayout(W);
    W.outdoor = true;
    return W;
  }
  /* ---------- layouts: patio pots, a raised bed, an in-ground plot in rows ---------- */
  const LAYOUTS = {
    pots: { id: 'pots', name: 'Patio pots', short: 'Pots', slots: 4, cols: 2, w: 2.4, d: 2.4, cost: 0, lvl: 1, bedH: 0, desc: 'Four pots on the patio. Easy to move, quick to dry out, roots limited by the pot.' },
    bed: { id: 'bed', name: 'Raised bed 3 × 1.6 m', short: 'Raised bed', slots: 6, cols: 3, w: 3.0, d: 1.6, cost: 120, lvl: 2, bedH: 30, L: 160, desc: 'A cedar box filled with rich mix: six spots in two rows, warm soil, good drainage, and roots that can spread.' },
    plot: { id: 'plot', name: 'In-ground plot 4 × 2 m', short: 'Plot', slots: 8, cols: 4, w: 4.0, d: 2.0, cost: 250, lvl: 4, bedH: 6, L: 320, native: true, desc: 'Dig two long rows into your own ground: eight spots, the deepest roots and the most water, on whatever soil your climate gives you. Build it up with compost.' },
    estate: { id: 'estate', name: 'Deep garden with back beds 5 × 4.5 m', short: 'Deep garden', slots: 12, cols: 4, rows: 3, w: 5.0, d: 4.5, cost: 650, lvl: 6, bedH: 30, L: 200, desc: 'Your garden opened up to the back: a front raised bed plus two long flower beds behind it around a stone water feature. Twelve spots in three rows, with the back rows a little shadier.' },
  };
  // native soil in each climate, for in-ground plots
  const SOILS = {
    kl: { name: 'Red laterite clay', ph: 5.2, whc: 0.36, drain: 0.7, om: 2, fert: 0.5, note: 'Acid, iron-rich tropical clay. Drains well once dug, but locks up phosphorus; lime and compost help a lot.' },
    highland: { name: 'Dark volcanic loam', ph: 5.8, whc: 0.42, drain: 0.6, om: 6, fert: 0.9, note: 'Cool, crumbly and rich. Hard to beat for vegetables.' },
    med: { name: 'Alkaline clay loam', ph: 7.9, whc: 0.4, drain: 0.45, om: 1.5, fert: 0.7, note: 'Chalky and limey. Iron and manganese can run short; acid-loving plants struggle.' },
    temperate: { name: 'Heavy London clay', ph: 6.8, whc: 0.46, drain: 0.3, om: 3, fert: 0.8, note: 'Holds water and food well but stays cold and soggy in spring. Compost opens it up.' },
    arid: { name: 'Desert sand', ph: 8.1, whc: 0.22, drain: 0.95, om: 0.5, fert: 0.3, note: 'Drains in minutes and holds almost nothing. Compost, mulch and drip watering are a must.' },
    subtrop: { name: 'Sandy loam', ph: 6.2, whc: 0.32, drain: 0.75, om: 2.5, fert: 0.6, note: 'Easy to work, drains freely, needs regular feeding.' },
  };
  const layoutOf = W => LAYOUTS[W.layout || 'pots'] || LAYOUTS.pots;
  const soilOf = W => SOILS[W.climate] || SOILS.temperate;
  function applyLayout(W) {
    const L = layoutOf(W);
    W._tent = { id: 'garden', name: L.name, w: L.w, d: L.d, h: 260, slots: L.slots, cost: 0 };
    W.cells = W.cells || []; while (W.cells.length < L.slots) W.cells.push(sunCell()); if (W.cells.length > L.slots) W.cells.length = L.slots;
    if (L.native && W.om == null) W.om = soilOf(W).om;
    W.hist = W.hist || {};
  }
  function setLayout(W, id) {
    const L = LAYOUTS[id]; if (!L) return 'Unknown layout';
    if (W.plants.length) return 'Harvest or move the garden plants first.';
    W.layouts = W.layouts || { pots: 1 };
    if (!W.layouts[id]) { if (W.money < L.cost) return 'Not enough money'; W.money -= L.cost; W.spent = (W.spent || 0) + L.cost; W.layouts[id] = 1; }
    W.layout = id; W.om = null; applyLayout(W); W._fx = null; W.C = null;
    return null;
  }
  /* plant into the bed or plot: no pot, a big root run, and the soil you have */
  function ground(W, p, keepCost) {
    const L = layoutOf(W); if (!L.L) return p;
    const S = window.SIM.species(p.sp), M = window.SIM.byId(EQUIPMENT.media, p.medium), P = p.pot ? window.SIM.byId(EQUIPMENT.pots, p.pot) : null;
    if (!keepCost) W.money += (M ? M.cost : 0) + (P ? P.cost : 0); // no bag of mix or pot needed
    const soil = L.native ? soilOf(W) : { name: 'Raised-bed mix (compost, loam, grit)', ph: 6.5, whc: 0.45, drain: 0.6, om: 7, fert: 1.0 };
    const om = L.native ? (W.om || soil.om) : soil.om, whc = soil.whc + Math.min(0.08, om * 0.008);
    const cap = L.L * whc, wf = p.rz.water / p.rz.cap, conc = { n: 0.24, p: 0.08, k: 0.2, ca: 0.22 }, ec = soil.fert * (1 + om * 0.06);
    p.ground = true; p.bedH = L.bedH; p.pot = null; p.tray = false; p.potL = L.L; p.mk = 'soil'; p.groundName = soil.name;
    p.rz.cap = cap; p.rz.water = cap * Math.max(0.5, wf); for (const x in conc) p.rz[x] = p.rz.water * ec * conc[x];
    p.rz.ph = soil.ph; p.soilDrain = soil.drain;
    // crop rotation: the same family in the same spot builds up its pests and diseases; beans leave nitrogen behind
    const h = W.hist[p.slot] || [], last = h[h.length - 1];
    if (last && last.fam === S.family && S.family) { p.rotPen = 1; window.SIM.log(W, `${S.name} follows another ${S.family} crop in spot ${p.slot + 1}. Same-family crops share soil pests and diseases: rotate families between spots.`, 'warn'); }
    if (last && last.fam === 'Fabaceae' && S.family !== 'Fabaceae') { p.rz.n += p.rz.water * 0.25; window.SIM.log(W, `${S.name} follows beans or peas in spot ${p.slot + 1}: their roots left nitrogen in the soil.`, 'good'); }
    h.push({ fam: S.family || '', sp: p.sp, h: W.hour }); W.hist[p.slot] = h.slice(-4);
    return p;
  }
  function compost(W) {
    const L = layoutOf(W); if (!L.L) return 'Compost goes into a bed or a plot.';
    if (W.money < 15) return 'Not enough money';
    W.money -= 15; W.spent = (W.spent || 0) + 15;
    if (L.native) W.om = Math.min(9, (W.om || soilOf(W).om) + 0.5);
    for (const p of W.plants) if (p.ground && p.health > 0) { p.rz.n += p.rz.water * 0.05; p.rz.p += p.rz.water * 0.02; p.rz.k += p.rz.water * 0.04; p.rz.ca += p.rz.water * 0.03; p.rz.ph += (6.6 - p.rz.ph) * 0.08; }
    window.SIM.log(W, `Garden: spread a barrow of compost${L.native ? `. Soil organic matter is now about ${W.om.toFixed(1)}%` : ''}.`, 'good');
    return null;
  }
  // the usual time to start a garden in each climate (day of year): after the last frost, or at the start of the cool season in the desert
  const START = { kl: null, highland: null, med: 75, temperate: 135, arid: 274, subtrop: 244 };
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function setStart(W, month) { // start the garden on the 10th of a month, counted from today's game day
    const d = Math.round(month * 30.42 + 9); W.doy0 = d - dayOf(W); W.days = {}; W.wx = wxHour(W, W.hour); W._fx = null;
  }
  /* planting calendar: which months a crop can go out and finish without frost, killing cold or burning heat */
  function cropDays(S) {
    const P = S.photo || {};
    if (S.lifecycle === 'micro') return 14;
    if (S.lifecycle === 'leafy') return (P.harvestFromDay || 30) + 40;
    if (S.lifecycle === 'head') return P.minDays || 60;
    if (S.lifecycle === 'auto') return Math.round((P.flowerAtDay || 30) + (P.stretchDays || 14) + (P.flowerDays || 50));
    if (S.lifecycle === 'shortday') return 60 + (P.flowerDays || 60);
    if (S.lifecycle === 'fruiting') { if (P.flowerAtDay > 365) return 999; return Math.round((P.flowerAtDay || (P.flowerAtNodes || 9) * 6) + (P.setDays || 14) + (P.ripenDays || 40) + 20); }
    return 90;
  }
  function monthFit(C, S, m) {
    const env = S.stages.veg || S.stages.seedling, [tmin, , tmax] = env.temp, hardy = window.SIM && SIM.frostHardy ? SIM.frostHardy(S) : 0;
    const hi = C.hi[m], lo = C.lo[m], mean = (hi + lo) / 2;
    if (lo - 4 < -hardy && lo < (hardy ? 1 - hardy : 3)) return 'frost';
    if (mean < tmin - 7) return 'cold';
    if (hi > tmax + 9) return 'hot';
    if (S.lifecycle === 'head' && S.photo && S.photo.boltTemp && hi > S.photo.boltTemp + 7) return 'bolt';
    return 'ok';
  }
  function season(W, S, dOfYear) {
    const C = climate(W), d = dOfYear == null ? doy(W) : dOfYear, m0 = monthOf(d), days = cropDays(S);
    const fits = Array.from({ length: 12 }, (_, m) => monthFit(C, S, m));
    const span = days >= 999 ? 12 : Math.max(1, Math.min(12, Math.ceil(days / 30.4)));
    const goodFrom = m => { for (let i = 0; i < span; i++) if (fits[(m + i) % 12] !== 'ok') return fits[(m + i) % 12]; return 'ok'; };
    const starts = Array.from({ length: 12 }, (_, m) => fits[m] === 'ok' && goodFrom(m) === 'ok');
    const why = { frost: 'frost', cold: 'cold weather', hot: 'fierce heat', bolt: 'heat that makes it bolt' }, whyN = { frost: 'frost', cold: 'cold', hot: 'heat', bolt: 'heat (it bolts)' };
    const nameRange = () => { const ms = starts.map((v, i) => v ? i : -1).filter(i => i >= 0); if (ms.length === 12) return 'any month'; if (!ms.length) return ''; const runs = []; let a = ms[0], b = ms[0]; for (let i = 1; i < ms.length; i++) { if (ms[i] === b + 1) b = ms[i]; else { runs.push([a, b]); a = b = ms[i]; } } runs.push([a, b]); if (runs.length > 1 && runs[0][0] === 0 && runs[runs.length - 1][1] === 11) { runs[0][0] = runs.pop()[0]; } return runs.map(([x, y]) => x === y ? MONTHS[x].slice(0, 3) : MONTHS[x].slice(0, 3) + '–' + MONTHS[y].slice(0, 3)).join(', '); };
    const range = nameRange();
    if (starts[m0]) return { lvl: 'good', tag: 'In season', txt: `Good time to plant. Outdoors here it goes in ${range}.`, starts, fits, range };
    if (fits[m0] === 'ok') { const bad = goodFrom(m0); let k = 0; for (let i = 0; i < span; i++) if (fits[(m0 + i) % 12] !== 'ok') { k = i; break; } return { lvl: 'warn', tag: 'Risky', txt: `It would grow for now, but it needs about ${Math.round(days / 30.4)} months and meets ${why[bad]} in ${MONTHS[(m0 + k) % 12]}.${range ? ` Best planted ${range}.` : ' Plan to cover it or bring it indoors.'}`, starts, fits, range }; }
    if (!range) { const worst = fits.includes('hot') ? 'hot' : fits.includes('bolt') ? 'bolt' : fits.includes('cold') ? 'cold' : 'frost'; return { lvl: 'bad', tag: 'Not here', txt: `Too much ${whyN[worst]} here for a full season in the open. Grow it in the tent, a greenhouse, or start it in the nursery and protect it.`, starts, fits, range }; }
    let next = 0; for (let i = 1; i <= 12; i++) if (starts[(m0 + i) % 12]) { next = (m0 + i) % 12; break; }
    return { lvl: 'bad', tag: `Wait: ${MONTHS[next].slice(0, 3)}`, txt: `Now is too risky (${why[fits[m0]]}). Plant out from ${MONTHS[next]} (${range}), or start it early in the nursery.`, starts, fits, range };
  }
  function doyNow() { const d = new Date(), s = new Date(d.getFullYear(), 0, 0); return Math.floor((d - s) / 864e5); }
  function create(MAIN, climateId) {
    MAIN.garden = {
      v: 3, climate: climateId || 'kl', doy0: doyNow(), plants: [], sel: null, cells: [0, 1, 2, 3].map(() => sunCell()), spareLights: {}, layout: 'pots', layouts: { pots: 1 },
      room: { t: 26, ah: 18, rh: 75, co2: 420, fan: 0, vpd: 1, on: false }, gear: {}, supp: {}, fan: { id: 'fan4', mode: 'auto', speed: 0 }, set: { day: 26, night: 21, rh: 60, co2: 420 },
      items: {}, struct: null, wx: null, days: {}, seed: Math.floor(Math.random() * 1e6), rainToday: 0, tmin: 99, tmax: -99,
    };
    const W = link(MAIN), st = START[W.climate]; if (st != null) { W.doy0 = st - dayOf(W); }
    return W;
  }
  const sunCell = () => ({ id: 'sun', sun: 1, dim: 100, height: 9999, on: 6, hours: 12, shade: null, mulch: null });

  /* ---------- sun ---------- */
  function dayOf(W, h) { return Math.floor((h == null ? W.hour : h) / 24); }
  function doy(W, h) { return ((((W.doy0 || 1) + dayOf(W, h)) % 365) + 365) % 365; }
  function decl(d) { return 23.44 * Math.sin(2 * Math.PI * (284 + d) / 365) * RAD; }
  function dayLength(lat, d) { const x = -Math.tan(lat * RAD) * Math.tan(decl(d)); return x <= -1 ? 24 : x >= 1 ? 0 : 2 * Math.acos(x) / RAD / 15; }
  function sunAt(lat, d, hod) { // elevation and azimuth (radians) at solar time hod
    const dc = decl(d), H = (hod - 12) * 15 * RAD, la = lat * RAD;
    const se = Math.sin(la) * Math.sin(dc) + Math.cos(la) * Math.cos(dc) * Math.cos(H), el = Math.asin(clamp(se, -1, 1));
    const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(la) - Math.tan(dc) * Math.cos(la)); // 0 = south, + west
    return { el, az };
  }
  const clearPPFD = el => el <= 0 ? 0 : 2150 * Math.pow(Math.sin(el), 1.25);

  /* ---------- weather: rolled once per day from the climate ---------- */
  function monthOf(d) { return Math.min(11, Math.floor(d / 30.42)); }
  function norm(C, d, key) { // smooth monthly interpolation
    const m = d / 30.42 - 0.5, i = Math.floor(m), f = m - i, a = C[key][(i + 12) % 12], b = C[key][(i + 13) % 12];
    return a + (b - a) * f;
  }
  /* ---------- seasons, wet/dry spells and heat waves ---------- */
  // named seasons per climate, by month (0 = Jan). Southern hemisphere already flipped in the data.
  const SEASONS = {
    kl: ['Northeast monsoon', 'Northeast monsoon', 'Northeast monsoon', 'Inter-monsoon storms', 'Inter-monsoon storms', 'Southwest monsoon (drier)', 'Southwest monsoon (drier)', 'Southwest monsoon (drier)', 'Southwest monsoon (drier)', 'Inter-monsoon storms', 'Northeast monsoon', 'Northeast monsoon'],
    highland: ['Northeast monsoon', 'Northeast monsoon', 'Northeast monsoon', 'Inter-monsoon storms', 'Inter-monsoon storms', 'Southwest monsoon (drier)', 'Southwest monsoon (drier)', 'Southwest monsoon (drier)', 'Southwest monsoon (drier)', 'Inter-monsoon storms', 'Northeast monsoon', 'Northeast monsoon'],
    med: ['Mild wet winter', 'Mild wet winter', 'Spring', 'Spring', 'Spring', 'Dry summer', 'Dry summer', 'Dry summer', 'Dry summer', 'Autumn rains', 'Autumn rains', 'Mild wet winter'],
    temperate: ['Winter', 'Winter', 'Spring', 'Spring', 'Spring', 'Summer', 'Summer', 'Summer', 'Autumn', 'Autumn', 'Autumn', 'Winter'],
    arid: ['Mild winter', 'Mild winter', 'Mild winter', 'Dry heat', 'Dry heat', 'Dry heat', 'Monsoon storms', 'Monsoon storms', 'Monsoon storms', 'Autumn', 'Autumn', 'Mild winter'],
    subtrop: ['Wet season', 'Wet season', 'Wet season', 'Autumn', 'Autumn', 'Dry winter', 'Dry winter', 'Dry winter', 'Spring', 'Spring', 'Spring', 'Wet season'],
  };
  function seasonName(W, doy) { const C = climate(W); return (SEASONS[C.id] || SEASONS.temperate)[monthOf(doy == null ? curDoy(W) : doy)]; }
  function curDoy(W) { return ((((W.doy0 || 1) + Math.floor(W.hour / 24)) % 365) + 365) % 365; }
  // heat waves: a few days far above normal, likelier in the hottest months. Tropical heat waves are milder.
  function heatAt(W, dayIdx) {
    const C = climate(W), maxHi = Math.max(...C.hi), minHi = Math.min(...C.hi), trop = maxHi - minHi < 4;
    let best = 0;
    for (let w = Math.floor(dayIdx / 12) - 1; w <= Math.floor(dayIdx / 12); w++) {
      const d = ((((W.doy0 || 1) + w * 12) % 365) + 365) % 365, summer = norm(C, d, 'hi') >= maxHi - (trop ? 1 : 4);
      if (!summer || hash(W.seed + w * 977, 21) > (trop ? 0.12 : 0.3)) continue;
      const st = w * 12 + Math.floor(hash(W.seed + w * 977, 22) * 6), len = 3 + Math.floor(hash(W.seed + w * 977, 23) * 5);
      const amp = trop ? 1.8 + hash(W.seed + w * 977, 24) * 1.5 : 4 + hash(W.seed + w * 977, 24) * 4.5;
      if (dayIdx < st || dayIdx >= st + len) continue;
      const k = Math.sin(Math.PI * (dayIdx - st + 0.5) / len);
      best = Math.max(best, amp * Math.min(1, k * 1.4));
    }
    return best;
  }
  // wet and dry spells: weeks that run wetter or drier than the month's average
  function spellAt(W, dayIdx) { const r = hash(W.seed + Math.floor(dayIdx / 6) * 131, 25); return r < 0.16 ? 'dry' : r > 0.86 ? 'wet' : ''; }
  function wxDay(W, dayIdx) {
    W.days = W.days || {};
    if (W.days[dayIdx]) return W.days[dayIdx];
    const C = climate(W), d = ((((W.doy0 || 1) + dayIdx) % 365) + 365) % 365, r = k => hash(W.seed + dayIdx * 31, k);
    const hw = heatAt(W, dayIdx), spell = spellAt(W, dayIdx);
    const pr = norm(C, d, 'rain') / 30 * (spell === 'dry' ? 0.25 : spell === 'wet' ? 1.7 : 1) * (hw > 1 ? 0.35 : 1), wet = r(1) < pr;
    const cloud = clamp(C.cloud + (wet ? 0.25 : -0.1) + (r(2) - 0.5) * 0.5, 0.02, 1);
    const hi = norm(C, d, 'hi') + (r(3) - 0.5) * 3.5 - (cloud - C.cloud) * 4 + hw, lo = norm(C, d, 'lo') + (r(4) - 0.5) * 3 + (cloud - C.cloud) * 2 + hw * 0.6;
    let rainStart = -1, rainHrs = 0, mm = 0;
    if (wet) { rainStart = C.storm === 'afternoon' || C.storm === 'monsoon' ? 13 + Math.floor(r(5) * 6) : Math.floor(r(5) * 24); rainHrs = 1 + Math.floor(r(6) * (C.storm === 'afternoon' ? 3 : 7)); mm = (C.storm === 'afternoon' || C.storm === 'monsoon' ? 8 : 3) + r(7) * (C.storm === 'afternoon' ? 35 : 14); }
    const storm = wet && mm > 25 && r(8) < 0.5;
    const wind = C.wind * (0.6 + r(9) * 0.9) * (storm ? 2.5 : 1);
    const o = { day: dayIdx, doy: d, hw, spell, season: (SEASONS[C.id] || SEASONS.temperate)[monthOf(d)], hi: Math.max(hi, lo + 2), lo, cloud, rainStart, rainHrs, mm, storm, wind, hail: storm && r(10) < 0.08 };
    W.days[dayIdx] = o;
    const keys = Object.keys(W.days).map(Number); if (keys.length > 14) for (const k of keys) if (k < dayIdx - 3) delete W.days[k];
    return o;
  }
  function wxHour(W, h) {
    const C = climate(W), di = Math.floor(h / 24), hod = ((h % 24) + 24) % 24, D = wxDay(W, di), Dn = wxDay(W, di + 1), Dp = wxDay(W, di - 1);
    // temperature: minimum near sunrise, maximum at 15:00
    const dl = dayLength(C.lat, D.doy), rise = 12 - dl / 2;
    let T;
    if (hod < rise) T = Dp.hi - (Dp.hi - D.lo) * clamp((hod + 24 - 15) / (rise + 24 - 15), 0, 1) ** 0.7;
    else if (hod < 15) T = D.lo + (D.hi - D.lo) * Math.sin((hod - rise) / (15 - rise) * Math.PI / 2);
    else T = D.hi - (D.hi - Dn.lo) * clamp((hod - 15) / (24 + rise - 15), 0, 1) ** 0.7;
    const raining = D.rainStart >= 0 && hod >= D.rainStart && hod < D.rainStart + D.rainHrs;
    const mm = raining ? D.mm / D.rainHrs : 0;
    if (raining) T -= 2.5;
    const Td = Math.min(T - 0.5, D.lo - C.dew + (raining ? 1.5 : 0));
    const rh = clamp(svp(Td) / svp(T) * 100, 8, raining ? 99 : 97);
    const s = sunAt(C.lat, D.doy, hod + 0.5);
    const cloud = raining ? 1 : D.cloud * (0.75 + 0.5 * hash(W.seed + h, 3));
    const ppfd = clearPPFD(s.el) * (1 - 0.75 * Math.pow(cloud, 1.6));
    const wind = D.wind * (0.6 + 0.6 * Math.sin(Math.PI * clamp((hod - 7) / 12, 0, 1))) * (raining && D.storm ? 2 : 1);
    return { T, rh, Td, mm, raining, ppfd, clear: clearPPFD(s.el), el: s.el, az: s.az, cloud, wind, storm: D.storm && raining, hail: D.hail && raining, dl, rise, hod };
  }

  /* ---------- effects of what you own ---------- */
  const own = (W, id) => (W.items || {})[id] > 0;
  // light covers (fleece, nets, umbrellas) and fans can be taken off or switched off without selling them
  const TOGGLE = x => x && (x.cat === 'air' || (x.cat === 'cover' && !((x.eff.heat || 0) >= 2.5 || (x.eff.rain || 0) >= 0.7 && !/umbrella/.test(x.id))));
  const isOff = (W, id) => !!(W.off && W.off[id]);
  function setOn(W, id, on) { W.off = W.off || {}; if (on) delete W.off[id]; else W.off[id] = 1; W._fx = null; }
  function owned(W, cat) { return ITEMS.filter(x => (!cat || x.cat === cat) && own(W, x.id)); }
  function structOf(W) { return W.struct && own(W, W.struct) ? ITEM(W.struct) : null; }
  function combine(list) { let keep = 1; for (const e of list) keep *= 1 - clamp(e, -0.5, 0.98); return 1 - keep; }
  function effects(W) { // whole-garden effects, cached per hour
    const fxN = JSON.stringify(W.items).length + (W.struct || '').length + JSON.stringify(W.sprays || {}).length + JSON.stringify(W.off || {});
    if (W._fx && W._fx.h === W.hour && W._fx.n === fxN) return W._fx;
    const st = structOf(W), E = { h: W.hour, n: fxN, fanAir: 0, solarAir: 0, fanW: 0, dry: 0, humidCut: 0, heatCut: 0, mistcool: 0, guard: 0, guardBy: [], fans: [], heat: 0, frost: 0, rain: 0, wind: 0, light: 1, humid: 0, vent: 0, hail: 0, pest: {}, dis: { pm: 0, mold: 0, blight: 0 }, auto: 0, timer: 0, rainskip: 0, rainwater: 0, mist: 0, drain: 0, pollin: 0, soilheat: 0, rootRoom: 1, C: {} };
    const pestL = {}; PKEYS.forEach(k => pestL[k] = []);
    const dL = { pm: [], mold: [], blight: [] };
    const takeTool = e => { for (const k of ['snips', 'ph', 'ec', 'par', 'loupe', 'scope', 'ties', 'stake', 'net']) if (e[k]) E.C[k] = Math.max(E.C[k] || 0, e[k]); };
    if (st) { const e = st.eff; E.heat = e.heat || 0; E.frost = e.frost || 0; E.rain = e.rain || 0; E.wind = e.wind || 0; E.light = e.light || 1; E.humid = e.humid || 0; E.vent = e.vent || 0; E.hail = e.hail || 0; for (const k in (e.pest || {})) pestL[k].push(e.pest[k]); }
    const guards = [];
    if (st && st.eff.pest && st.eff.pest.mammal >= 0.6) { guards.push(st.eff.pest.mammal * 0.9); E.guardBy.push(st.name); }
    for (const x of owned(W)) {
      const e = x.eff || {};
      if (isOff(W, x.id)) continue; // taken off or switched off in the Garden panel
      if (x.cat === 'air') { const k = st ? (e.under || 1) : (e.under ? 0.5 : 1); if (e.solar) E.solarAir += e.air * k; else E.fanAir += e.air * k; E.fanW += e.watts || 0; E.dry += e.dry || 0; if (st) { E.humidCut = Math.max(E.humidCut, e.humidCut || 0); E.heatCut = Math.max(E.heatCut, e.heatCut || 0); if (e.pollin) E.pollin += e.pollin; } E.mistcool = Math.max(E.mistcool, e.mistcool || 0); E.fans.push(x); continue; }
      if (e.guard) { guards.push(e.guard); E.guardBy.push(x.name); }
      if (x.cat === 'cover' && x.id !== W.struct) {
        // light covers (fleece, nets, windbreaks, umbrellas) stack with a structure
        if (/fleece|wall_o/.test(x.id)) { E.frost = Math.max(E.frost, (st ? st.eff.frost || 0 : 0) + (e.frost || 0) * 0.6); }
        else if (/net|mesh|windbreak|umbrella|hail/.test(x.id)) { E.wind = Math.max(E.wind, e.wind || 0); E.rain = Math.max(E.rain, e.rain || 0); E.hail = Math.max(E.hail, e.hail || 0); if (e.light) E.light *= e.light; for (const k in (e.pest || {})) pestL[k].push(e.pest[k]); }
        continue;
      }
      if (x.cat === 'water') { E.auto = Math.max(E.auto, e.auto || 0); E.timer = Math.max(E.timer, e.timer || 0); E.rainskip = Math.max(E.rainskip, e.rainskip || 0); E.rainwater = Math.max(E.rainwater, e.rainwater || 0); E.mist = Math.max(E.mist, e.mist || 0); }
      if (x.cat === 'support' || x.cat === 'tool') takeTool(e);
      if (x.cat === 'companion' || x.cat === 'wild' || x.cat === 'guard') { for (const k in (e.pest || {})) pestL[k].push(e.pest[k]); E.pollin += e.pollin || 0; E.frost = Math.max(E.frost, e.frost || 0); E.soilheat = Math.max(E.soilheat, e.soilheat || 0); if (e.windc) E.wind = Math.max(E.wind, e.windc); }
      if (x.cat === 'bed') { E.drain += e.drain || 0; E.rootRoom = Math.max(E.rootRoom, e.rootRoom || 1); E.auto = Math.max(E.auto, e.auto || 0); }
      if (x.id === 'tool_sprayer16' || x.id === 'tool_sprayer5' || x.id === 'tool_sprayer1') E.sprayer = Math.max(E.sprayer || 1, e.sprayer);
    }
    // active sprays and released beneficials
    for (const id in (W.sprays || {})) { const s = W.sprays[id]; if (s.until <= W.hour) continue; const x = ITEM(id); if (!x) continue; const fade = clamp((s.until - W.hour) / (x.eff.days * 24) * 1.4, 0.3, 1); for (const k in x.eff.pest) pestL[k].push(x.eff.pest[k] * fade); for (const k in x.eff.dis) dL[k].push(x.eff.dis[k] * fade); }
    for (const k of PKEYS) E.pest[k] = combine(pestL[k]);
    for (const k in dL) E.dis[k] = combine(dL[k]);
    E.pollin = Math.min(1, E.pollin);
    E.guard = combine(guards);
    if (st && E.humidCut) E.humid *= 1 - E.humidCut;
    E.drain = clamp(E.drain, -0.3, 0.9);
    E.auto = E.timer ? Math.max(E.auto, 0) : E.auto * 0.6; // a timer turns a soaker/drip into true automation
    W._fx = E;
    return E;
  }
  // the sim's capability object for the garden
  function cap(W) {
    const E = effects(W), MAIN = W.main || {}, mg = MAIN.gear || {};
    const C = { air: 1 + Math.min(1.5, (W.room && W.room.wind != null ? W.room.wind : W.wx ? W.wx.wind : 2) / 3) * (structOf(W) && !E.vent ? 0.4 : 1) + (W.fanAir || 0), hum: 0, dehum: 0, dehumW: 0, heat: 0, ac: 0, acEff: 2.8, co2: 0, co2heat: 0, ctrl: 0, ph: 0, ec: 0, par: 0, leaf: 0, loupe: 0, scope: 0, air_rz: 1, chill: 0, drip: E.auto >= 0.7 ? 1 : 0, soilsafe: E.drain >= 0.5 ? 1 : 0, net: 0, ties: 0, stake: 0, snips: 0, uc: 0, uv: 0, uvb: 0, fr: 0 };
    // hand tools you own for the tent work in the garden too
    for (const id in mg) { if (!mg[id]) continue; const g = window.EQUIPMENT && EQUIPMENT.gear.find(x => x.id === id); if (!g) continue; for (const k of ['ties', 'stake', 'snips', 'loupe', 'scope', 'ph', 'ec', 'net', 'leaf']) if (g.eff[k]) C[k] = Math.max(C[k], g.eff[k]); }
    for (const k in E.C) C[k] = Math.max(C[k] || 0, E.C[k]);
    C.garden = E;
    return C;
  }
  function shadeOf(W, slot) { const c = W.cells && W.cells[slot]; const x = c && c.shade && own(W, c.shade) ? ITEM(c.shade) : null; return x ? x.eff : null; }
  function mulchOf(W, slot) { const c = W.cells && W.cells[slot]; const x = c && c.mulch ? ITEM(c.mulch) : null; return x ? x.eff : null; }
  const potArea = L => 0.0099 * Math.pow(L || 19, 2 / 3); // m² of pot surface

  /* ---------- one hour outdoors ---------- */
  // taller neighbours shade shorter ones, more so in tight beds and when the sun is low
  function shadeBy(W, p) {
    const L = layoutOf(W), c = p.slot % L.cols, r = Math.floor(p.slot / L.cols), tight = L.id === 'pots' ? 0.4 : 1; let sh = 0;
    for (const q of W.plants) {
      if (q === p || q.health <= 0) continue; const qc = q.slot % L.cols, qr = Math.floor(q.slot / L.cols);
      if (Math.abs(qc - c) + Math.abs(qr - r) !== 1) continue;
      const hq = window.SIM.potH(q) + q.height, hp = window.SIM.potH(p) + p.height; if (hq <= hp) continue;
      sh += 0.16 * tight * clamp((hq - hp) / Math.max(40, hq), 0, 1) * clamp(q.leaf / 40, 0.2, 1);
    }
    p.shadeN = Math.min(0.45, sh); return p.shadeN;
  }
  const cellArea = W => { const L = layoutOf(W); return L.w * L.d / L.slots; };
  function step(MAIN) {
    const W = MAIN.garden; if (!W) return;
    if (!W.main) link(MAIN);
    const S0 = window.SIM, h = W.hour, wx = wxHour(W, h), E = effects(W), C = climate(W);
    W.wx = wx;
    const D = wxDay(W, Math.floor(h / 24));
    const dl = wx.dl, rise = 12 - dl / 2;
    const GL = glAt(W, h, dl); W.glit = GL.ppfd; // garden lights: longer sensed day, and extra light after dusk
    W.cells.forEach(c => { if (!c) return; c.on = Math.floor(rise); c.hours = Math.round(Math.max(dl, GL.hours) * 2) / 2; c.sun = 1; c.id = 'sun'; c.height = 9999; });
    if (GL.ppfd && W.main) { const kw = GL.x.eff.watts / 1000; W.main.kwh = (W.main.kwh || 0) + kw; W.money -= kw * 0.15; }
    // air the plants feel: a structure warms by day (with the sun) and holds some heat at night
    const sunK = clamp(wx.ppfd / 1500, 0, 1);
    // fans: solar ones turn with the sun, mains ones cost power every hour they run
    const fanAir = E.fanAir + E.solarAir * sunK; W.fanAir = fanAir;
    if (E.fanW && W.main) { const kw = E.fanW / 1000; W.main.kwh = (W.main.kwh || 0) + kw; W.money -= kw * 0.15; }
    let T = wx.T + E.heat * (0.35 + 0.65 * sunK) * (E.vent ? 0.6 : 1) * (1 - (wx.T > 22 ? E.heatCut : 0));
    if (E.mistcool && wx.rh < 65 && wx.T > 27) T -= E.mistcool * (1 - wx.rh / 100);
    if (wx.T < 4) T += E.frost * clamp((4 - wx.T) / 4, 0, 1);
    if (E.mist && wx.rh < 60 && wx.T > 28) T -= 3 * (1 - wx.rh / 100);
    const ahOut = satAH(wx.T) * wx.rh / 100, ah = ahOut + (E.humid ? E.humid * (W.plants.length ? 0.6 : 0.2) : 0) + (E.mist && wx.T > 28 ? 2 : 0) + (E.mistcool && wx.T > 27 ? 1.2 : 0);
    const R = W.room;
    R.t = T; R.ah = ah; R.rh = clamp(ah / satAH(T) * 100, 8, 99); R.co2 = 420; R.on = wx.ppfd + W.glit > 5; R.fan = Math.min(1, fanAir / 2); R.wind = wx.wind * (1 - E.wind); R.watts = E.fanW;
    W.C = cap(W);
    W.tmin = Math.min(W.tmin, T); W.tmax = Math.max(W.tmax, T);
    if (((h % 24) + 24) % 24 === 0) { if (W.tmin < 0 && W.plants.some(q => q.health > 0)) (W.flags = W.flags || {}).frost = 1; W.yday = { tmin: W.tmin, tmax: W.tmax, rain: W.rainToday }; W.tmin = 99; W.tmax = -99; W.rainToday = 0; }
    if (wx.mm) W.rainToday += wx.mm;
    for (const p of W.plants) {
      const S = S0.species(p.sp), sh = shadeOf(W, p.slot), mu = mulchOf(W, p.slot);
      const lightK = E.light * (sh ? 1 - sh.shade : 1);
      p.ppfdOut = wx.ppfd * lightK * (1 + (mu && mu.reflect || 0)) * (1 - shadeBy(W, p)) + W.glit * (sh ? 1 - sh.shade * 0.5 : 1);
      p.leafCool = (sh ? sh.cool : 0) + (R.wind > 1 ? Math.min(1.5, R.wind * 0.25) : 0);
      p.shadeK = sh ? sh.shade : 0;
      // hardening off: out in the day, back under cover at night, part shade at first; leaves toughen to full sun over about two weeks
      if (p.harden) {
        const raw = p.ppfdOut; p.ppfdOut *= 0.45 + 0.4 * Math.min(1, (p.sunH || 0) / 336);
        if (raw > 300) p.sunH = (p.sunH || 0) + 1;
        if (T < 14) p.leafCool = T - 14; // brought in for the night
        if ((p.sunH || 0) >= 336) { p.harden = false; (W.flags = W.flags || {}).hardened = 1; S0.log(W, `${S.name} is hardened off: it can stay out day and night in full sun now.`, 'good'); }
      } else if (p.ppfdOut > 300) p.sunH = (p.sunH || 0) + 1;
      else if (p.ppfdOut > 150 && sh) p.sunH = (p.sunH || 0) + 0.5; // under shade cloth they still toughen, slowly
      // rain into the pot, minus what covers keep off
      if (wx.mm && p.health > 0) {
        const into = wx.mm * (p.ground ? cellArea(W) * 0.6 : potArea(p.potL)) * (1 - E.rain) * (1 + 0.6 * (p.leaf > 5 ? 0.5 : 0));
        const r = p.rz;
        if (p.mk !== 'hydro' && into > 0) {
          // only the water that runs out the bottom carries food away; nitrate and potassium wash out, phosphorus and calcium mostly stay bound in soil
          const tot = r.water + into, over = Math.max(0, tot - r.cap) / tot; if (over > 0) p.leachedH = W.hour;
          const LK = { n: 0.3, k: 0.18, ca: 0.08, p: 0.04 }, org = (/soil|living|super|compost/.test(p.mk || '') ? 0.6 : 1) * (p.ground ? 0.5 + (p.soilDrain || 0.5) * 0.6 : 1);
          for (const x in LK) r[x] *= 1 - LK[x] * over * org;
          r.ph += (6.0 - r.ph) * Math.min(0.3, into / r.cap * 0.3);
          r.water = Math.min(r.cap, tot);
          
        }
        // rain on flowers and fruit raises rot; dense colas stay wet for hours
        if ((p.stage === 'flower' || p.stage === 'fruit') && E.rain < 0.5) p.mold = (p.mold || 0) + 0.05 * (S.risks && S.risks.botrytis || 0.5) * (1 - E.dis.mold) * (p.rotPen ? 1.4 : 1) / (1 + fanAir * 0.7); // fans dry wet buds and fruit faster
        if (!(mu && mu.splash > 0.5) && E.rain < 0.5 && S.risks && S.risks.mildew) p.pm = Math.min(3, (p.pm || 0) + 0.01 / (1 + fanAir));
      }
      // sun and wind dry pots far faster than a tent: extra surface evaporation, cut by mulch
      if (p.mk !== 'hydro' && p.health > 0) {
        const ev = (p.ground ? 0.012 * p.rz.cap / 19 : 0.025) * (p.rz.water / p.rz.cap) * (0.3 + sunK) * (1 + R.wind * 0.08 + E.dry) * (1 - (mu ? mu.evap : 0)) * (/fabric|air/.test(p.pot || '') ? 1.5 : 1);
        p.rz.water = Math.max(0, p.rz.water - ev);
        if (E.auto > 0 && E.auto < 0.7 && p.rz.water / p.rz.cap < 0.3 && !(E.rainskip && D.rainStart >= 0)) { p.rz.water += (p.rz.cap * 0.3) * E.auto; }
      }
      // slow-release organic feeds
      if (p.slow && p.slow.length) {
        for (const s of p.slow) { if (s.left <= 0) continue; const k = Math.min(s.left, 1) / s.hours, warm = clamp((T - 8) / 20, 0.1, 1.3), wet = clamp(p.rz.water / p.rz.cap * 2, 0.2, 1); const f = k * warm * wet; ['n', 'p', 'k', 'ca'].forEach((x, i) => p.rz[x] += s.npk[i] * f); if (s.ph) p.rz.ph += s.ph * f; s.left -= f; }
        p.slow = p.slow.filter(s => s.left > 0.01);
      }
      if (mu && mu.feed && p.health > 0) ['n', 'p', 'k', 'ca'].forEach((x, i) => p.rz[x] += mu.feed[i] * 0.004);
      if (p.ground && p.health > 0) { // soil life turns organic matter into plant food when it is warm and moist
        const om = layoutOf(W).native ? (W.om || soilOf(W).om) : 7, m = om * 0.00012 * p.rz.cap * clamp((T - 6) / 20, 0, 1.2) * clamp(p.rz.water / p.rz.cap * 2, 0.2, 1);
        p.rz.n += m * 0.45; p.rz.p += m * 0.12; p.rz.k += m * 0.3; p.rz.ca += m * 0.2; p.rz.ph += ((layoutOf(W).native ? soilOf(W).ph : 6.5) - p.rz.ph) * 0.002;
      }
      { let n = 0; for (const x of owned(W, 'companion')) if (compRel(x, S).clash) n++; p.compK = n ? Math.max(0.85, 1 - 0.06 * n) : 1; } // a clashing neighbour slows growth a little
      // pests build up from climate pressure, season and the plant's appeal; your defences knock them back
      p.pests = p.pests || {};
      const warm = clamp((T - 10) / 18, 0, 1.3), night = !R.on;
      for (const k of PKEYS) {
        const P = PESTS[k], sus = (P.cats[S.category] || 0.5) * (P.hit === 'fruit' ? (p.stage === 'fruit' || (p.stage === 'flower' && S.lifecycle === 'fruiting') ? 1 : 0.05) : 1);
        // pests arrive now and then (more in warm weather and in their season), then breed unless something stops them
        const fit = (k === 'slug' ? (night && wx.rh > 80 ? 3 : 0.2) : k === 'mite' ? (wx.rh < 50 ? 2 : wx.rh > 75 ? 0.4 : 1) : 1) * (wx.raining && k !== 'slug' ? 0.3 : 1);
        const v = p.pests[k] || 0, prot = E.pest[k];
        let arrive = (C.pests[k] || 0.5) * sus * warm * fit * 0.006 * (0.4 + hash(p.id * 13 + PKEYS.indexOf(k), 5) * 1.2) * (p.rotPen ? 1.4 : 1) * ((S0.DIFF[(W.opt || {}).diff || 'real'] || S0.DIFF.real).pest);
        if (k === 'mammal') arrive *= 0.3;
        const lands = hash(W.seed + h * 7 + p.id, PKEYS.indexOf(k) + 11) < arrive * (1 - prot) ? 0.12 : 0;
        // natural enemies (ladybirds, lacewings, wasps, birds) follow the pests and crash them, so outbreaks come in waves
        p.pred = p.pred || {}; const pr = p.pred[k] || 0;
        const eat = (k === 'mammal' || k === 'bird' ? 0 : pr * 0.012 * v);
        p.pred[k] = clamp(pr + v * 0.0011 * (1 + E.pollin * 0.5) * (k === 'slug' ? 0.6 : 1) - pr * 0.0035 - (prot > 0.5 && !/bene/.test(Object.keys(W.sprays || {}).join()) ? pr * 0.004 : 0), 0, 3);
        p.pests[k] = clamp(v + lands + v * 0.0026 * warm * fit * (1 - prot) * (1 - v / 2.4) - (0.0022 + prot * 0.03 + (wx.raining && k !== 'slug' ? 0.01 : 0)) * v - eat, 0, 3);
        if (p.pests[k] < 0.01) p.pests[k] = 0;
      }
      // what they cost the plant
      let dmg = 0, fruitHit = 0, leafHit = 0;
      for (const k of PKEYS) { const v = p.pests[k]; if (v < 0.4) continue; if (PESTS[k].hit === 'fruit') fruitHit += (v - 0.4) * 0.0012; else { leafHit += (v - 0.4) * 0.0005; dmg += (v - 0.4) * 0.05; } }
      if (leafHit) p.leaf = Math.max(0.01, p.leaf * (1 - leafHit));
      if (fruitHit && p.yieldMass > 0) p.yieldMass *= 1 - fruitHit;
      if (k_cat(S) === 'flower' && p.pests.cat > 0.8 && p.stage === 'flower') p.mold = (p.mold || 0) + 0.01; // budworm frass starts bud rot
      p.pestDmg = Math.min(0.5, dmg);
      // disease protection from sprays
      if (E.dis.pm) p.pm = Math.max(0, (p.pm || 0) - 0.01 * E.dis.pm);
      if (E.dis.mold) p.mold = Math.max(0, (p.mold || 0) - 0.02 * E.dis.mold);
      // wind and storms snap unsupported plants; hail shreds leaves
      if (wx.storm && R.wind > 8 && p.height > 50 && !(W.C.stake || p.train.staked) && hash(p.id, h) < 0.04 * (1 - Math.min(0.5, fanAir * 0.25))) { /* stems grown in moving air are thicker */ p.health -= 8; p.yieldMass *= 0.9; p.flopped = true; S0.log(W, `${S.name}: storm winds snapped branches. Stake tall plants and add a windbreak.`, 'bad'); }
      if (wx.hail && E.hail < 0.5 && E.rain < 0.9) { p.leaf *= 0.93; p.health -= 3; }
      // soil temperature
      p.soilT = T - 1.5 + (mu ? mu.soilT : 0) + (sunK * (/fabric/.test(p.pot || '') ? 2 : 5) * (mu ? 0.3 : 1)) + E.soilheat * (T < 15 ? 1 : 0);
    }
    if (((h % 24) + 24) % 24 === 3) raids(W, h, E, C);
    if (wx.storm && hash(W.seed, h) < 0.15) S0.log(W, `Thunderstorm in the garden: ${Math.round(wx.mm)} mm of rain this hour, gusts around ${Math.round(R.wind * 3.6)} km/h.`, 'warn');
    if (((h % 24) + 24) % 24 === 7) {
      const di = Math.floor(h / 24), td = wxDay(W, di), yd = wxDay(W, di - 1);
      if (td.hw > 1.5 && yd.hw <= 1.5) { let n = 0; while (n < 10 && wxDay(W, di + n).hw > 1.5) n++; S0.log(W, `Heat wave: about ${n} days up to ${Math.round(td.hi + 1)} °C or more. Water early, mulch, and put up shade cloth for the afternoons.`, 'warn'); }
      if (td.season !== yd.season) S0.log(W, `The season has turned: ${td.season}.`, 'info');
      if (td.spell === 'dry' && yd.spell !== 'dry') S0.log(W, 'A dry spell is setting in: expect little rain for about a week.', 'info');
      if (td.spell === 'wet' && yd.spell !== 'wet') S0.log(W, 'A wet spell is coming: more rain than usual this week. Watch for mould and slugs.', 'info');
    }
    if (((h % 24) + 24) % 24 === 18 && E.alarm !== false) { const n = wxDay(W, Math.floor(h / 24) + 1); if (n.lo < 2 && W.plants.length) S0.log(W, `Frost warning: tonight drops to about ${Math.round(n.lo)} °C. Cover tender plants with fleece or move them under cover.`, 'warn'); }
    for (const p of W.plants) p.lightK = wx.ppfd > 5 ? Math.max(0, p.ppfdOut - (W.glit || 0)) / wx.ppfd : (p.lightK || 1);
    for (const p of W.plants) { const c = W.cells[p.slot]; const lit = p.ppfdOut > 5; p.lit = lit; p.ppfd45 = 0; S0.stepPlant(W, p, lit, 0); }
  }
  /* ---------- night raids: animals steal fruit, dig up seedlings and drag off small plants unless something keeps them out ---------- */
  const RAIDERS = { kl: ['Long-tailed macaques', 'Rats', 'A palm civet'], highland: ['Wild boar', 'Rats', 'A porcupine'], med: ['Rabbits', 'Rats', 'A fox'], temperate: ['Grey squirrels', 'A fox', 'Deer'], arid: ['Javelinas', 'Pack rats', 'Rabbits'], subtrop: ['Possums', 'Rats', 'A brush turkey'] };
  function raids(W, h, E, C) {
    const S0 = window.SIM, MAIN = W.main || {}, away = !!MAIN.awayRun, d = Math.floor(h / 24), who = RAIDERS[C.id] || RAIDERS.kl, L = layoutOf(W);
    const DF = (S0.DIFF[(W.opt || {}).diff || 'real'] || S0.DIFF.real).pest;
    for (const p of W.plants.slice()) {
      if (p.health <= 0) continue;
      const S = S0.species(p.sp), part = S.yield && S.yield.part;
      const fruit = part === 'fruit' && (p.stage === 'fruit' || (p.ripe || 0) > 0.15) && p.yieldMass > 0;
      const young = p.stage === 'seedling' || p.height < 15 || sprouting(p);
      const leafy = part === 'leaf' || S.category === 'Leafy greens' || S.category === 'Microgreens';
      const appeal = fruit ? 1 : young ? 0.7 : leafy ? 0.6 : part === 'root' ? 0.5 : 0.18;
      const risk = (C.pests.mammal || 0.5) * appeal * 0.06 * DF * (away ? 1.6 : 1), roll = hash(W.seed + d * 31, p.id * 7 + 3);
      if (roll >= risk) continue;
      const a = who[Math.floor(hash(d, p.id) * who.length)], spot = `${L.id === 'pots' ? 'pot' : 'spot'} ${p.slot + 1}`;
      if (roll >= risk * (1 - E.guard)) { // the guard held: say so now and then, so you can see it working
        if (hash(d, p.id + 99) < 0.5) S0.log(W, `${a} came for the ${S.name} in ${spot} overnight, but the ${(E.guardBy[0] || 'guard').toLowerCase()} kept ${/^(A |Deer)/.test(a) ? 'it' : 'them'} out.`, 'good');
        continue;
      }
      const r2 = hash(d + 7, p.id), when = away ? ' while you were away' : ' overnight';
      p.raidH = h; W.raids = (W.raids || []).concat([{ h, slot: p.slot, sp: S.name, a }]).slice(-12);
      if (fruit) { const k = 0.3 + r2 * 0.35; p.yieldMass *= 1 - k; p.health -= 3; S0.log(W, `${a} raided the ${S.name} in ${spot}${when} and took about ${Math.round(k * 100)}% of the fruit. Chicken wire or hardware cloth cages keep them off.`, 'bad'); continue; }
      if (young && !p.ground && r2 < 0.5) { W.plants = W.plants.filter(q => q !== p); if (W.sel === p.id) W.sel = null; S0.log(W, `${a} dug up and carried off the young ${S.name} from ${spot}${when}. The pot is empty. Cage seedlings with chicken wire.`, 'bad'); continue; }
      if (!p.ground && p.height < 40 && !young && r2 < 0.25) { W.plants = W.plants.filter(q => q !== p); if (W.sel === p.id) W.sel = null; S0.log(W, `${a} knocked over the pot in ${spot}${when} and dragged the ${S.name} away. Chicken wire cages or an electric fence stop this.`, 'bad'); continue; }
      if (leafy || young) { p.leaf *= 0.55; p.health -= young ? 25 : 10; S0.log(W, `${a} ate the ${S.name} in ${spot} down to stubs${when}.`, 'bad'); continue; }
      if (part === 'root') { p.yieldMass *= 0.6; p.health -= 8; S0.log(W, `${a} dug into the ${S.name} in ${spot}${when} and ate some of the roots.`, 'bad'); continue; }
      p.health -= 10; p.leaf *= 0.85; S0.log(W, `${a} climbed through the ${S.name} in ${spot}${when} and snapped some branches.`, 'warn');
    }
  }
  const sprouting = p => window.SIM && SIM.sprouting ? SIM.sprouting(p) : false;
  // after the clock ticks: show this hour's sky and sunlight (plants grew on last hour's)
  function refresh(MAIN) {
    const W = MAIN.garden; if (!W) return; if (!W.main) link(MAIN);
    const wx = wxHour(W, W.hour); W.wx = wx; W.room.on = wx.ppfd > 5;
    if (!W.struct) { W.room.t = wx.T; W.room.rh = wx.rh; }
    const gl = glAt(W, W.hour, wx.dl).ppfd; W.glit = gl; if (gl > 5) W.room.on = true;
    for (const p of W.plants) { p.ppfdOut = p.ppfd = wx.ppfd * (p.lightK || 1) + gl; p.lit = wx.ppfd + gl > 5; }
  }
  const k_cat = S => S.yield && S.yield.part;

  /* ---------- actions ---------- */
  function buy(W, id) { const x = ITEM(id); if (!x) return 'Unknown item'; if (W.money < x.cost) return 'Not enough money'; W.money -= x.cost; W.spent = (W.spent || 0) + x.cost; W.items[id] = (W.items[id] || 0) + (x.uses || 1); if (x.cat === 'cover' && !W.struct && x.eff.heat >= 3) W.struct = id; W._fx = null; return null; }
  function use(W, id, slot) {
    const x = ITEM(id); if (!x || !own(W, id)) return 'You need to buy it first';
    const p = W.plants.find(q => q.slot === slot);
    if (x.cat === 'feed') { if (!p) return 'No plant in that pot'; p.slow = p.slow || []; const e = x.eff, L = p.potL || 19, scale = L / 19 * 0.6; p.slow.push({ id, npk: e.npk.map(v => v * scale * 0.35), hours: e.days * 24, left: 1, ph: (e.fx.ph || 0) * 0.4 }); if (e.fx.microbes) p.fx.microbes = Math.max(p.fx.microbes || 0, e.days * 24); if (e.fx.kelp) p.fx.kelp = 24 * 10; if (e.fx.rot) p.rootRot = Math.max(0, (p.rootRot || 0) - 0.5); W.items[id]--; return null; }
    if (x.cat === 'mulch') { W.cells[slot].mulch = id; W.items[id]--; W._fx = null; return null; }
    if (x.cat === 'shade') { W.cells[slot].shade = W.cells[slot].shade === id ? null : id; return null; }
    if (x.spray) { W.sprays = W.sprays || {}; const E = effects(W); const d = x.eff.days * 24 * (E.sprayer || (x.bene ? 1 : 0.85)); W.sprays[id] = { until: W.hour + Math.round(d) }; W.items[id]--; W._fx = null; if (x.phi) W.phiUntil = Math.max(W.phiUntil || 0, W.hour + x.phi * 72); if (!x.bene) for (const k in (W.sprays || {})) { const b = ITEM(k); if (b && b.bene && W.sprays[k].until > W.hour && /pyrethrin|spinosad|soap|hortoil/.test(id)) W.sprays[k].until = W.hour; } return null; }
    return 'Nothing to do with it';
  }
  function setStruct(W, id) { W.struct = id && own(W, id) ? id : null; W._fx = null; }
  function forecast(W, n) { const d0 = Math.floor(W.hour / 24); return Array.from({ length: n }, (_, i) => wxDay(W, d0 + i)); }
  function sunInfo(W) {
    const C = climate(W), d = doy(W), dl = dayLength(C.lat, d), noon = sunAt(C.lat, d, 12);
    let dli = 0; for (let h = 0; h < 24; h++) dli += clearPPFD(sunAt(C.lat, d, h + 0.5).el) * 0.0036;
    return { dl, noonEl: noon.el / RAD, clearDLI: dli, avgDLI: dli * (1 - 0.75 * Math.pow(C.cloud, 1.6)), month: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][monthOf(d)] };
  }
  function diag(W, p, add) {
    const S = SIM.species(p.sp), E = effects(W), wx = W.wx || {};
    for (const k of PKEYS) { const v = (p.pests || {})[k] || 0; if (v > 0.6) add(v > 1.5 ? 'bad' : 'warn', PESTS[k].name, `${PESTS[k].seen} ${fixFor(k)}`); }
    if (p.stage === 'flower' && S.category === 'Cannabis' && E.rain < 0.5 && (W.days && Object.values(W.days).some(d => d.mm > 10))) add('info', 'Rain on the buds', 'Wet colas rot from the inside within days in humid weather. A rain shelter or umbrella keeps them dry.');
    if (p.lit && p.shadeK === 0 && p.stress.light) add('warn', 'Sun scorch', `Full sun is ${Math.round(wx.ppfd || 0)} PPFD at midday, more than this plant handles. Add shade cloth from the garden panel.`);
    if (S.lifecycle === 'shortday' && p.stage === 'veg' && (W.cells[p.slot] || {}).hours <= S.photo.critical) add('info', 'Short days', `Days here are only ${fmt1((W.cells[p.slot] || {}).hours)} h, so short-day plants flower as soon as they are old enough.`);
    if (p.mk !== 'hydro' && W.hour - (p.leachedH || -999) < 72 && !(p.slow && p.slow.length) && Math.min(p.st.n, p.st.k) < 0.9) add('info', 'Rain is washing out food', 'Heavy rain flushes nutrients out of the pot. Top-dress a slow-release organic feed from the Garden panel, or feed a little stronger after storms.');
    if (p.raidH != null && W.hour - p.raidH < 96) add('bad', 'Raided by animals', `${(W.raids || []).filter(r => r.slot === p.slot).slice(-1).map(r => r.a)[0] || 'Animals'} got at this plant in the night. ${E.guard > 0.7 ? 'Your guards are up now.' : 'Chicken wire or hardware cloth cages (Shop › Garden › Animal guards) stop it happening again.'}`);
    if (E.fanAir + E.solarAir === 0 && structOf(W) && (structOf(W).eff.humid || 0) > 0 && (p.mold > 0.8 || p.pm > 0.8)) add('warn', 'Still, damp air under cover', 'The greenhouse traps the damp the plants breathe out. Circulation fans or an exhaust fan (Shop › Garden › Fans & airflow) keep the leaves dry.');
    if ((W.phiUntil || 0) > W.hour) add('info', 'Spray waiting period', `Do not harvest for ${Math.ceil((W.phiUntil - W.hour) / 24)} more day(s) after the last spray.`);
  }
  const fmt1 = v => (Math.round(v * 10) / 10).toString();
  function fixFor(k) {
    return { aphid: 'Fix: insecticidal soap, ladybirds or lacewings; silver mulch and alyssum help prevent them.', cat: 'Fix: Bt or spinosad; insect mesh or butterfly netting keeps moths off.', mite: 'Fix: predatory mites, neem or mineral oil; mites love hot, dry air.', whitefly: 'Fix: yellow sticky cards, Encarsia wasps, soap or neem.', thrips: 'Fix: blue sticky cards, spinosad or swirskii mites.', slug: 'Fix: iron phosphate pellets, copper tape, beer traps or slug nematodes.', bird: 'Fix: bird netting, fruit bags or scare tape.', fly: 'Fix: fruit bags, methyl eugenol traps, kaolin clay; pick fruit promptly.', mammal: 'Fix: hardware-cloth cages, an electric fence or a motion sprinkler.' }[k];
  }
  function pestText(p) { const out = []; for (const k of PKEYS) { const v = (p.pests || {})[k] || 0; if (v > 0.35) out.push(`${v > 1.5 ? 'Lots of' : v > 0.8 ? 'Some' : 'A few'} ${PESTS[k].name.toLowerCase()}: ${PESTS[k].seen.split(';')[0].toLowerCase()}`); } return out; }

  /* ---------- companions: which help or hurt each plant ---------- */
  // known clashes from real gardens, on top of the pest and pollinator effects
  const CLASH = {
    dill: { cats: ['Tomatoes', 'Peppers'], fams: ['Solanaceae'], why: 'Fennel roots hold back tomatoes, peppers and their kin' },
    sunflower: { cats: ['Leafy greens', 'Herbs', 'Microgreens', 'Roots & tubers'], why: 'Shades low crops and its roots release growth inhibitors' },
    chivesc: { fams: ['Fabaceae'], why: 'Alliums stunt beans and peas' },
  };
  const FRUIT_PESTS = { bird: 1, fly: 1, mammal: 1 };
  function compRel(x, S) { // one companion item vs one species: score and the reasons, biggest first
    const e = x.eff || {}, out = [], cat = S.category, fruity = S.lifecycle === 'fruiting';
    for (const k in (e.pest || {})) { const P = PESTS[k], w = P.cats[cat] || 0.5, v = e.pest[k] * w * (FRUIT_PESTS[k] && !fruity ? 0.15 : 1); if (Math.abs(v) > 0.02) out.push({ k, v, t: v > 0 ? `Keeps ${P.name.toLowerCase()} off` : `Draws ${P.name.toLowerCase()} in` }); }
    const pol = S.photo && S.photo.pollination; if (e.pollin && fruity && pol !== 'none' && cat !== 'Cannabis' && cat !== 'Microgreens') out.push({ k: 'pollin', v: e.pollin * 0.9, t: 'Brings bees: better fruit set' });
    if (e.windc) out.push({ k: 'wind', v: e.windc * 0.4, t: 'Breaks the wind' });
    const c = CLASH[x.id.replace('comp_', '')]; if (c && ((c.cats || []).includes(cat) || (c.fams || []).includes(S.family))) out.push({ k: 'clash', v: -0.35, t: c.why });
    out.sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
    const v = out.reduce((a, o) => a + o.v, 0);
    return { id: x.id, name: x.name, v, rel: v >= 0.2 ? 'help' : v <= -0.05 ? 'hurt' : 'neutral', why: out, clash: out.some(o => o.k === 'clash') };
  }
  const COMPS = () => ITEMS.filter(x => x.cat === 'companion');
  function compFor(W, p, all) { const S = window.SIM.species(p.sp); return (all ? COMPS() : owned(W, 'companion')).map(x => compRel(x, S)).sort((a, b) => b.v - a.v); }
  const CSHORT = { marigold: 'Marigold', nasturtium: 'Nasturtium', basilc: 'Basil', borage: 'Borage', lavenderc: 'Lavender', alyssum: 'Alyssum', dill: 'Dill & fennel', chivesc: 'Garlic chives', phacelia: 'Phacelia', sunflower: 'Sunflower', lemongrassc: 'Lemongrass', tansy: 'Tansy', buckwheat: 'Buckwheat' };
  const compShort = x => CSHORT[(x.id || x).replace('comp_', '')] || x.name;
  /* ---------- garden lights ---------- */
  function glightOf(W) { // the light in use and its schedule, or null
    const L = W.glight || {}, x = L.id && own(W, L.id) ? ITEM(L.id) : owned(W, 'light').sort((a, b) => b.eff.ppfd - a.eff.ppfd)[0];
    if (!x || !L.on) return null; return { x, hours: L.hours || 18 };
  }
  function glAt(W, h, dl) { // extra PPFD from the garden lights at hour h (0 when off), plus the photoperiod the plants sense
    const GL = glightOf(W); if (!GL) return { ppfd: 0, hours: 0, x: null };
    const e = GL.x.eff, hod = ((h % 24) + 24) % 24; if (dl == null) dl = dayLength(climate(W).lat, doy(W, h));
    if (e.mode === 'break') return { ppfd: hod === 0 ? e.ppfd : 0, hours: dl < 16 ? 18 : dl, x: GL.x }; // a broken night reads as a short one
    const end = 12 + dl / 2, stop = 12 - dl / 2 + GL.hours, on = GL.hours > dl && ((hod + 1 > end && hod < stop) || (stop > 24 && hod < stop - 24));
    return { ppfd: on ? e.ppfd : 0, hours: Math.max(dl, GL.hours), x: GL.x };
  }
  function setGlight(W, o) { W.glight = Object.assign({ id: null, on: false, hours: 18 }, W.glight || {}, o); }
  window.GARDEN = { GROUPS, groupOf, prosCons, PM, setOn, isOff, TOGGLE, RAIDERS, SEASONS, seasonName, curDoy, heatAt, spellAt, LAYOUTS, SOILS, layoutOf, soilOf, setLayout, ground, compost, shadeBy, refresh, START, MONTHS, setStart, season, cropDays, monthFit, CLIMATES, climate, ITEMS, ITEM, CATS, BR, PESTS, PKEYS, link, create, step, cap, effects, wxHour, wxDay, forecast, sunInfo, sunAt, dayLength, doy, own, owned, buy, use, setStruct, shadeOf, mulchOf, structOf, diag, pestText, potArea, compRel, compFor, compShort, CLASH, COMPS, glightOf, glAt, setGlight };
})();

/* Equipment and nutrient catalogs. Products are generated from realistic
 * product archetypes (wattage, efficacy, CFM, capacity, guaranteed analysis)
 * across fictional makers, from budget to commercial tier.
 * Light efficacy is µmol/J; heat is the share of power released as sensible heat in the tent. */
(function () {
  const E = window.EQUIPMENT;
  const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const round5 = x => Math.round(x / 5) * 5;

  /* ---------- tents ---------- */
  E.tents = [
    { id: 't60', name: '60 × 60 × 160 cm tent (2 × 2 ft)', w: 0.6, d: 0.6, h: 160, slots: 1, cost: 70 },
    { id: 't80', name: '80 × 80 × 180 cm tent', w: 0.8, d: 0.8, h: 180, slots: 1, cost: 95 },
    { id: 't90', name: '90 × 90 × 180 cm tent (3 × 3 ft)', w: 0.9, d: 0.9, h: 180, slots: 2, cost: 110 },
    { id: 't120', name: '120 × 120 × 200 cm tent (4 × 4 ft)', w: 1.2, d: 1.2, h: 200, slots: 4, cost: 160 },
    { id: 't150', name: '150 × 150 × 200 cm tent (5 × 5 ft)', w: 1.5, d: 1.5, h: 200, slots: 5, cost: 230 },
    { id: 't240', name: '120 × 240 × 200 cm tent (4 × 8 ft)', w: 2.4, d: 1.2, h: 200, slots: 6, cost: 320 },
    { id: 'r2x4', name: 'Spare room with two 4 × 4 tents', w: 3.0, d: 2.0, h: 240, slots: 8, cost: 950, style: 'multi', desc: 'Two 120 × 120 tents side by side in a spare room. A second extraction fan is included.', hv: { cfm: 400 } },
    { id: 'r300', name: 'Grow room 4 × 3 m, insulated', w: 4.0, d: 3.0, h: 240, slots: 10, cost: 1900, pro: true, style: 'room', desc: 'White insulated panel room, epoxy floor, two rolling benches for ten pots.' },
    { id: 'r460', name: 'Commercial flower room 6 × 4 m', w: 6.0, d: 4.0, h: 300, slots: 12, cost: 5600, pro: true, style: 'bench', desc: 'Two rolling benches, 12 sites, ceiling HVAC, dehumidifiers and a control wall included.', hv: { ac: 9000, acEff: 4, dehum: 2200, dehumW: 700, heat: 3000, cfm: 1400, air: 4, co2: 1, ctrl: 1 } },
    { id: 'r16', name: 'Flower room 8 × 4.5 m, two long benches', w: 8.0, d: 4.5, h: 300, slots: 16, cost: 9500, pro: true, style: 'bench', desc: 'Two long rolling benches, 16 sites, ceiling HVAC, dehumidifiers, CO₂ and a control wall included.', hv: { ac: 14000, acEff: 4, dehum: 3200, dehumW: 1000, heat: 4500, cfm: 2000, air: 5, co2: 1.4, ctrl: 1 } },
    { id: 'wh24', name: 'Warehouse bay 9 × 6 m', w: 9.0, d: 6.0, h: 450, slots: 24, cost: 14500, pro: true, style: 'warehouse', desc: 'Four bench rows, 24 sites, industrial HVAC with ducting, CO2 and a control station included.', hv: { ac: 24000, acEff: 4.5, dehum: 5500, dehumW: 1700, heat: 7000, cfm: 3600, air: 8, co2: 2, ctrl: 1 } }
  ];

  /* ---------- lights ---------- */
  const makers = ['Lumora', 'Photonix', 'Kestrel', 'Viridian', 'Helios Pro', 'Brightfield', 'Arcadia', 'Solenne'];
  const L = [];
  const pushL = o => { o.id = slug(o.name); L.push(o); };
  // budget quantum boards
  [[100, 2.3, 89], [150, 2.35, 119], [200, 2.4, 159], [300, 2.45, 229], [450, 2.5, 349]].forEach(([w, eff, cost], i) =>
    [0, 1].forEach(m => pushL({ name: `${makers[(i + m * 3) % 8]} QB-${w} quantum board`, watts: w, eff: +(eff + m * 0.05).toFixed(2), heat: 0.93, radiant: 0.35, spectrum: [255, 232, 220], cost: round5(cost * (1 + m * 0.12)), kind: 'board', tier: 'Budget' })));
  // mid bar fixtures
  [[240, 2.7, 329], [320, 2.7, 449], [480, 2.75, 649], [650, 2.8, 899], [720, 2.8, 999]].forEach(([w, eff, cost], i) =>
    [0, 1, 2].forEach(m => pushL({ name: `${makers[(i * 2 + m) % 8]} Bar ${w}${['', 'S', 'X'][m]}`, watts: w, eff: +(eff + m * 0.05).toFixed(2), heat: 0.92, radiant: 0.4, spectrum: m === 2 ? [255, 210, 230] : [255, 222, 238], cost: round5(cost * (1 + m * 0.15)), kind: 'bars', tier: 'Mid-range' })));
  // pro/commercial bars
  [[680, 2.95, 1450], [800, 3.0, 1700], [1000, 3.1, 2150], [1200, 3.1, 2600], [1500, 3.2, 3400]].forEach(([w, eff, cost], i) =>
    [0, 1].forEach(m => pushL({ name: `${['Helios Pro', 'Arcadia', 'Solenne', 'Kestrel'][(i + m) % 4]} Commercial ${w}${m ? ' Pro' : ''}`, watts: w, eff: +(eff + m * 0.05).toFixed(2), heat: 0.91, radiant: 0.45, spectrum: [255, 220, 236], cost: round5(cost * (1 + m * 0.18)), kind: 'bars', tier: 'Pro', dimmable: true })));
  // COB
  [[100, 2.1, 140], [200, 2.2, 260], [400, 2.25, 480]].forEach(([w, eff, cost], i) => pushL({ name: `${makers[i + 4]} COB ${w}`, watts: w, eff, heat: 0.93, radiant: 0.6, spectrum: [255, 240, 225], cost, kind: 'board', tier: 'Mid-range' }));
  // T5
  [[2, 108, 70], [4, 216, 120], [6, 324, 170], [8, 432, 220]].forEach(([n, w, cost]) => pushL({ name: `T5 HO fluorescent, ${n} × 54 W`, watts: w, eff: 1.0, heat: 0.95, radiant: 0.2, spectrum: [215, 235, 255], cost, kind: 'tubes', tier: 'Budget' }));
  // HID
  [[250, 1.4, 140, 'Metal halide 250 W', [235, 240, 255]], [400, 1.5, 170, 'Metal halide 400 W', [235, 240, 255]], [315, 1.9, 330, 'Ceramic metal halide 315 W', [240, 240, 255]], [630, 1.9, 620, 'Ceramic metal halide 2 × 315 W', [240, 240, 255]],
   [250, 1.5, 150, 'HPS 250 W', [255, 188, 110]], [400, 1.6, 190, 'HPS 400 W', [255, 188, 110]], [600, 1.7, 260, 'HPS 600 W single-ended', [255, 188, 110]], [1000, 1.75, 330, 'HPS 1000 W single-ended', [255, 188, 110]], [1000, 2.1, 520, 'HPS 1000 W double-ended (pro)', [255, 196, 120]]]
    .forEach(([w, eff, cost, n, spec]) => pushL({ name: n, watts: w, eff, heat: 0.98, radiant: w >= 600 ? 2.6 : 1.6, spectrum: spec, cost, kind: 'hood', tier: n.includes('pro') ? 'Pro' : 'Budget' }));
  E.lights = L;
  // under-canopy and supplemental
  E.supp = [
    { id: 'uc60', name: 'Under-canopy bars, 2 × 30 W', watts: 60, eff: 2.6, kind: 'under', cost: 120, desc: 'Side-lighting for lower bud sites. Adds light below the canopy.' },
    { id: 'uc120', name: 'Under-canopy bars, 4 × 30 W', watts: 120, eff: 2.6, kind: 'under', cost: 210, desc: 'Lights the lower third of big plants so lower sites fill out instead of staying airy.' },
    { id: 'uc240', name: 'Under-canopy bars, 8 × 30 W (pro)', watts: 240, eff: 2.7, kind: 'under', cost: 390, desc: 'Commercial inter-lighting for tall, dense canopies.' },
    { id: 'uva', name: 'UV-A supplement bar, 30 W (385 nm)', watts: 30, eff: 1.2, kind: 'uv', cost: 110, desc: 'UV-A in late flower can raise resin and anthocyanin. Overdo it and it stresses leaves.' },
    { id: 'uvb', name: 'UV-B supplement, 40 W (310 nm)', watts: 40, eff: 0.4, kind: 'uv', cost: 160, desc: 'Strong UV-B for the last 2–3 weeks. Small quality bump; burns if run all day.' },
    { id: 'fr', name: 'Far-red bar, 30 W (730 nm)', watts: 30, eff: 2.2, kind: 'fr', cost: 95, desc: 'Far-red at lights-off ("end of day") speeds the flowering response; on all day it boosts photosynthesis (Emerson effect) and stretch.' }
  ];

  /* ---------- fans ---------- */
  const F = [];
  [[4, 205, 110], [6, 402, 230], [8, 745, 330], [10, 1065, 450], [12, 1650, 620]].forEach(([d, cfm, cost]) => {
    F.push({ id: `fan${d}`, name: `${d}" inline fan, AC, ${cfm} CFM`, cfm, cost, tier: 'Budget' });
    F.push({ id: `fan${d}ec`, name: `${d}" inline fan, EC with controller, ${Math.round(cfm * 1.05)} CFM`, cfm: Math.round(cfm * 1.05), cost: round5(cost * 1.6), tier: 'Mid-range', ec: true });
    F.push({ id: `fan${d}pro`, name: `${d}" ${['Kestrel', 'Arcadia'][d % 2]} silent EC fan, ${Math.round(cfm * 1.1)} CFM`, cfm: Math.round(cfm * 1.1), cost: round5(cost * 2.3), tier: 'Pro', ec: true });
  });
  E.fans = F;

  /* ---------- climate, sensors, irrigation, training gear ---------- */
  const g = (id, name, cost, desc, eff) => ({ id, name, cost, desc, eff: eff || {} });
  E.gear = [
    // circulation
    g('clipfan', '6" clip-on fan', 25, 'Moves air through the canopy. Cuts mould risk, strengthens stems, helps pollination.', { air: 1 }),
    g('clipfan2', 'Pair of 6" clip fans', 45, 'Two clip fans for corner-to-corner flow.', { air: 1.6 }),
    g('oscfan', '16" wall-mount oscillating fan', 60, 'Strong whole-canopy airflow.', { air: 2.2 }),
    g('oscfan_pro', 'Pro 16" oscillating fan, 6 speeds', 110, 'Quiet, high-flow commercial wall fan.', { air: 2.8 }),
    // humidity
    g('humidifier', 'Ultrasonic humidifier (300 mL/h)', 60, 'Raises humidity to the setpoint. Seedlings and clones love it.', { hum: 300 }),
    g('humidifier_l', 'Cool-mist humidifier, 6 L/day', 95, 'Bigger tank, quieter.', { hum: 250 }),
    g('humidifier_xl', 'Commercial humidifier, 15 L/day', 280, 'Keeps a big room humid even with strong exhaust.', { hum: 625 }),
    g('humidifier_pro', 'Pro ultrasonic, 30 L/day, auto-fill', 650, 'Hooks to a water line; for full rooms.', { hum: 1250 }),
    g('dehumidifier_s', 'Dehumidifier, 7 L/day', 140, 'Small unit for 2 × 2 and 3 × 3 tents.', { dehum: 290, dehumW: 180 }),
    g('dehumidifier', 'Dehumidifier, 14 L/day', 220, 'Pulls humidity down to the setpoint. Adds about 280 W of heat.', { dehum: 580, dehumW: 280 }),
    g('dehumidifier_l', 'Dehumidifier, 33 L/day', 380, 'For 4 × 8 tents and late-flower humidity.', { dehum: 1370, dehumW: 600 }),
    g('dehumidifier_pro', 'Commercial dehumidifier, 73 L/day', 1650, 'Grow-room unit; the answer to Botrytis.', { dehum: 3040, dehumW: 900 }),
    // heating / cooling
    g('heater', 'Oil-filled heater (400 W)', 55, 'Keeps the tent warm when lights are off.', { heat: 400 }),
    g('heater_m', 'Ceramic heater (750 W) with thermostat', 70, '', { heat: 750 }),
    g('heater_l', 'Greenhouse heater (1500 W)', 120, '', { heat: 1500 }),
    g('ac_s', 'Portable AC, 8000 BTU (2.3 kW)', 330, 'Cools to the setpoint.', { ac: 2300 }),
    g('ac', 'Portable AC, 12000 BTU (3.5 kW)', 450, 'Lets you run hot lights in summer.', { ac: 3500 }),
    g('ac_split', 'Mini-split, 12000 BTU inverter', 1200, 'Efficient, quiet, sealed-room cooling.', { ac: 3500, acEff: 4 }),
    g('ac_split_l', 'Mini-split, 24000 BTU inverter (pro)', 2100, 'For full rooms with 1000 W+ of light.', { ac: 7000, acEff: 4 }),
    // CO2
    g('co2', 'CO₂ tank and regulator', 300, 'Enriches to the setpoint while lights are on. Only works with the exhaust at 30% or lower.', { co2: 1 }),
    g('co2_bag', 'Mushroom CO₂ bags (×2)', 40, 'Passive, weak: adds roughly 100–200 ppm in a small, sealed tent.', { co2: 0.25 }),
    g('co2_gen', 'Propane CO₂ generator, 4-burner', 520, 'Strong CO₂ for rooms; also adds heat.', { co2: 1.4, co2heat: 300 }),
    // controllers and sensors
    g('timer', 'Digital timer outlet', 15, 'Already built into the light schedule; adds nothing.', {}),
    g('controller', 'Environment controller', 160, 'Ramps fan, heater and humidity gear smoothly on temperature and humidity.', { ctrl: 1 }),
    g('controller_pro', 'Pro VPD controller', 480, 'Retargets humidity for the best VPD across every plant in the tent, weighted by size, keeping flowering buds below their mould limit. Can favour the selected plant.', { ctrl: 2 }),
    g('phpen', 'Digital pH pen', 40, 'Reads root-zone pH to 0.1. Without it you only have test drops (±0.5).', { ph: 1 }),
    g('ecmeter', 'EC meter', 40, 'Reads root-zone EC.', { ec: 1 }),
    g('combo_pro', 'Pro combo meter (pH, EC, temperature)', 260, 'Lab-grade pH and EC in one probe.', { ph: 1, ec: 1 }),
    g('parmeter', 'Quantum PAR meter', 220, 'Measures real PPFD at the canopy instead of an estimate.', { par: 1 }),
    g('irgun', 'Infrared leaf thermometer', 30, 'Reads leaf surface temperature for true leaf VPD.', { leaf: 1 }),
    g('loupe', '60× jeweller\'s loupe', 15, 'Lets you read trichome colour to time a cannabis harvest.', { loupe: 1 }),
    g('microscope', 'Digital microscope, 100×', 60, 'Sharper trichome reads, and spots pests early.', { loupe: 1, scope: 1 }),
    // root zone
    g('airpump', 'Air pump and stones', 30, 'Required for deep water culture. Roots drown without dissolved oxygen.', { air_rz: 1 }),
    g('airpump_pro', 'Commercial air pump, 8 outlets', 110, 'High dissolved oxygen; big buffer against root rot.', { air_rz: 1.6 }),
    g('chiller', 'Water chiller, 1/10 hp', 380, 'Holds hydro reservoirs at 18–20 °C. The best defence against Pythium.', { chill: 1 }),
    g('drip', 'Drip irrigation timer', 90, 'Waters each plant with its last recipe when the medium dries to about 40%.', { drip: 1 }),
    g('blumat', 'Blumat tension-sensing drippers', 70, 'Waters soil when it dries, never overwaters.', { drip: 1, soilsafe: 1 }),
    g('autopot', 'Gravity auto-pot system', 160, 'Valve-fed trays that keep coco evenly moist.', { drip: 1 }),
    // training
    g('net', 'SCROG trellis net', 20, 'Screen of green: weave branches into an even canopy.', { net: 1 }),
    g('ties', 'Soft plant ties and LST clips', 12, 'Needed for low-stress training and supercropping.', { ties: 1 }),
    g('yoyo', 'Yo-yo plant supports (8)', 18, 'Holds up heavy colas and fruit trusses so they don\'t snap.', { stake: 1 }),
    g('stakes', 'Bamboo stakes and twine', 8, 'Supports heavy branches.', { stake: 1 }),
    g('shears', 'Precision pruning snips', 14, 'Clean cuts heal faster (shorter recovery after topping and pruning).', { snips: 1 }),
    g('lstpegs', 'Pot-rim LST hooks (12)', 16, 'Hooks clip to the pot rim and hold branches flat. The flattest, most even canopy for low-stress training.', { ties: 1 }),
    g('twistties', 'Soft rubber twist ties', 7, 'A strong, cushioned grip: holds supercropped knuckles and hard bends firmly.', { ties: 1 }),
    g('plantwire', 'Plant wire roll, 50 m', 5, 'Cheap and strong, but it can bite into stems as they thicken.', { ties: 1 }),
    g('tcage', 'Tomato cages (4)', 24, 'Cone cages that hold up bushy tomatoes, peppers and aubergines and their fruit, no ties needed.', { stake: 1 })
  ];
  /* pluses and minuses for every piece of tent gear, so swapping one for another is a real choice */
  E.gearPM = {
    clipfan: [['Cheap, moves air through the canopy', 'Helps pollination and stem strength'], ['One spot only: corners stay still']],
    clipfan2: [['Corner-to-corner flow, no dead spots'], ['Two more motors humming']],
    oscfan: [['Strong whole-canopy airflow: lowest mould risk'], ['Too strong for seedlings: leaves claw and dry at the edges']],
    oscfan_pro: [['The most airflow, quiet, six speeds'], ['Windburns seedlings at full blast', 'Costs the most']],
    humidifier: [['Fast, cheap mist: seedlings and clones love it'], ['Tap water leaves white mineral dust on leaves']],
    humidifier_l: [['Bigger tank, quieter'], ['A little less output than the ultrasonic']],
    humidifier_xl: [['Keeps a big room humid with strong exhaust'], ['Overkill and costly in a small tent']],
    humidifier_pro: [['Plumbed in: never runs dry'], ['Expensive']],
    dehumidifier_s: [['Fits small tents'], ['Undersized for a full flowering tent', 'Adds heat']],
    dehumidifier: [['Pulls humidity down to the target'], ['Adds about 280 W of heat']],
    dehumidifier_l: [['Handles late flower in big tents'], ['Adds about 600 W of heat']],
    dehumidifier_pro: [['The answer to bud rot in big rooms'], ['Expensive and hot']],
    heater: [['Gentle, even heat for night time'], ['Slow to warm up']],
    heater_m: [['Fast heat with a thermostat'], ['Dries the air as it heats']],
    heater_l: [['Heats big spaces'], ['High power draw']],
    ac_s: [['Cools to the target, dries the air a little'], ['Uses a lot of power']],
    ac: [['Lets you run hot lights in summer'], ['Power-hungry and loud']],
    ac_split: [['Efficient and quiet', 'Cheapest cooling to run'], ['Costly to buy and fit']],
    ac_split_l: [['Cools full rooms with 1000 W+ of light'], ['Expensive']],
    co2: [['20–30% faster growth under strong light'], ['Only works with the exhaust at 30% or less', 'Refills cost money']],
    co2_bag: [['Cheap, no setup'], ['Weak: 100–200 ppm in a small sealed tent']],
    co2_gen: [['Strong CO₂ for rooms'], ['Adds heat and moisture']],
    controller: [['Smooth fan and climate control'], ['Needs climate gear to control']],
    controller_pro: [['Holds the ideal VPD for each stage by itself'], ['Expensive']],
    phpen: [['pH to 0.1'], ['Needs calibrating']],
    combo_pro: [['Lab-grade pH and EC in one'], ['Expensive']],
    airpump: [['Keeps hydro roots alive'], ['Weak buffer against root rot in warm water']],
    airpump_pro: [['High oxygen: big buffer against root rot'], ['Louder']],
    chiller: [['Holds reservoirs cool: the best defence against Pythium'], ['Adds heat to the room', 'High power']],
    drip: [['Waters each plant with its recipe when it dries'], ['Can overwater heavy soil']],
    blumat: [['Waters soil only when it dries, never overwaters'], ['Slower to refill a thirsty plant']],
    autopot: [['Keeps coco evenly moist'], ['Coco only, trays take space']],
    net: [['SCROG: an even canopy, every top in the light'], ['Plants are locked in: hard to move pots']],
    ties: [['Low-stress training and supercropping', 'Gentle on stems'], ['Average grip']],
    lstpegs: [['The flattest canopy: most tops in the light'], ['Pots only, not beds or the ground']],
    twistties: [['Strongest hold for bends and supercrops'], ['Can bruise very soft stems']],
    plantwire: [['Cheap and strong'], ['Bites into stems as they thicken']],
    yoyo: [['Holds heavy colas up into the light: a little more yield'], ['Needs something above to hang from']],
    stakes: [['Cheap support for heavy branches'], ['No yield gain, just no flopping']],
    tcage: [['Holds bushy plants and fruit without ties: a little more fruit'], ['Too short for tall vines']],
    shears: [['Clean cuts on soft stems: faster healing'], ['Too fine for woody stems']],
    loupe: [['See trichomes to time the harvest'], ['Hard to hold steady']],
    microscope: [['Sharp trichome reads and early pest spotting'], ['Needs a phone or laptop']],
  };

  /* ---------- pots and media ---------- */
  E.pots = [
    ['Starter cup 0.5 L', 0.5, 1], ['Plastic pot 1 gal (3.8 L)', 3.8, 3], ['Fabric pot 1 gal (3.8 L)', 3.8, 6], ['Plastic pot 2 gal (7.5 L)', 7.5, 4],
    ['Fabric pot 3 gal (11 L)', 11, 12], ['Fabric pot 5 gal (19 L)', 19, 15], ['Fabric pot 7 gal (26 L)', 26, 18], ['Fabric pot 10 gal (38 L)', 38, 22],
    ['Fabric pot 15 gal (57 L)', 57, 28], ['Fabric pot 25 gal (95 L)', 95, 40], ['Air-pruning pot 5 gal', 19, 25], ['Air-pruning pot 10 gal', 38, 34],
    ['Plastic nursery pot 3 gal', 11, 4], ['Plastic nursery pot 7 gal', 26, 7], ['Microgreen tray 10 × 20"', 4, 6], ['Ceramic glazed pot 30 L', 30, 45]
  ].map(([name, L, cost]) => ({ id: slug(name), name, L, cost, fabric: /Fabric|Air/.test(name), tray: name.includes('tray') }));
  E.media = [
    { id: 'soil', name: 'Living soil (amended super-soil)', cost: 25, whc: 0.4, buffer: 0.75, charge: 1.1, ph: 6.6, air: 0.8, kind: 'soil' },
    { id: 'soil_light', name: 'Light-mix potting soil (peat/perlite)', cost: 14, whc: 0.42, buffer: 0.6, charge: 0.7, ph: 6.3, air: 0.85, kind: 'soil' },
    { id: 'soil_organic', name: 'Organic soil with worm castings', cost: 22, whc: 0.42, buffer: 0.7, charge: 1.0, ph: 6.5, air: 0.8, kind: 'soil' },
    { id: 'peat', name: 'Peat-based mix (pro-grade)', cost: 18, whc: 0.48, buffer: 0.45, charge: 0.4, ph: 5.9, air: 0.9, kind: 'soil' },
    { id: 'coco', name: 'Coco coir and perlite (70/30)', cost: 22, whc: 0.45, buffer: 0.25, charge: 0.6, ph: 6.0, air: 1, kind: 'coco' },
    { id: 'coco_pure', name: 'Pure buffered coco coir', cost: 20, whc: 0.5, buffer: 0.25, charge: 0.5, ph: 6.0, air: 0.95, kind: 'coco' },
    { id: 'coco_chips', name: 'Coco chips/croutons (high air)', cost: 24, whc: 0.35, buffer: 0.2, charge: 0.4, ph: 6.0, air: 1, kind: 'coco' },
    { id: 'rockwool', name: 'Stone wool slab', cost: 16, whc: 0.55, buffer: 0.05, charge: 0, ph: 6.8, air: 1, kind: 'coco' },
    { id: 'hydroton', name: 'Expanded clay pebbles (ebb & flow)', cost: 26, whc: 0.25, buffer: 0.05, charge: 0, ph: 6.5, air: 1, kind: 'coco' },
    { id: 'hydro', name: 'Deep water culture (bucket)', cost: 45, res: 15, buffer: 0.05, charge: 0.3, ph: 5.9, air: 1, kind: 'hydro' },
    { id: 'rdwc', name: 'Recirculating DWC (pro, chilled-ready)', cost: 160, res: 40, buffer: 0.05, charge: 0.3, ph: 5.9, air: 1, kind: 'hydro' },
    { id: 'nft', name: 'NFT channel (leafy greens)', cost: 70, res: 8, buffer: 0.03, charge: 0.3, ph: 5.9, air: 1, kind: 'hydro' },
    { id: 'aero', name: 'High-pressure aeroponics (pro)', cost: 380, res: 20, buffer: 0.02, charge: 0.3, ph: 5.9, air: 1.4, kind: 'hydro' }
  ];

  /* ---------- nutrients ---------- */
  // frac: share of EC from each element group; ec: mS/cm added per mL/L
  const brands = ['Verdant Labs', 'Hydroforge', 'TerraMater', 'Nordic Root', 'Sunpeak', 'Aqua Botanica', 'BioKrafte', 'Coastal Kelp Co.', 'Mycora', 'Altitude Nutrients', 'Rhizome & Co.', 'Greenhaus'];
  const N = [];
  // oid keeps the save-game id of a product that was renamed
  const nut = (brand, name, type, ec, frac, price, extra) => { const x = Object.assign({}, extra || {}), oid = x.oid; delete x.oid; N.push(Object.assign({ id: slug(brand + ' ' + (oid || name)), brand, name, type, ec, frac, price }, x)); };
  brands.forEach((b, i) => {
    const v = 1 + ((i * 37) % 11 - 5) / 50; // small per-brand variation
    const org = /Terra|Bio|Coastal|Mycora|Rhizome/.test(b);
    if (!org) {
      // three-part
      nut(b, 'Micro (5-0-1 + Ca)', 'base', 0.22 * v, { n: 0.45, p: 0, k: 0.08, ca: 0.47 }, 0.02);
      nut(b, 'Grow (2-1-6)', 'base', 0.17 * v, { n: 0.25, p: 0.12, k: 0.5, ca: 0.13 }, 0.02);
      nut(b, 'Bloom (0-5-4)', 'base', 0.16 * v, { n: 0.02, p: 0.48, k: 0.42, ca: 0.08 }, 0.02);
      // two-part A/B
      nut(b, 'Coco A', 'base', 0.24 * v, { n: 0.5, p: 0, k: 0.1, ca: 0.4 }, 0.018, { coco: true });
      nut(b, 'Coco B', 'base', 0.2 * v, { n: 0.08, p: 0.35, k: 0.52, ca: 0.05 }, 0.018, { coco: true });
      nut(b, 'Hydro A', 'base', 0.25 * v, { n: 0.52, p: 0, k: 0.12, ca: 0.36 }, 0.017);
      nut(b, 'Hydro B', 'base', 0.21 * v, { n: 0.06, p: 0.38, k: 0.52, ca: 0.04 }, 0.017);
      // one-part
      nut(b, 'One-Part Veg (7-4-10)', 'base', 0.3 * v, { n: 0.37, p: 0.12, k: 0.33, ca: 0.18 }, 0.025);
      nut(b, 'One-Part Bloom (4-8-13)', 'base', 0.3 * v, { n: 0.15, p: 0.3, k: 0.43, ca: 0.12 }, 0.025);
      nut(b, 'Leafy Greens (8-4-12)', 'base', 0.32 * v, { n: 0.38, p: 0.1, k: 0.32, ca: 0.2 }, 0.022);
      nut(b, 'Tomato & Fruit (4-6-12)', 'base', 0.3 * v, { n: 0.2, p: 0.15, k: 0.45, ca: 0.2 }, 0.022);
      // additives
      nut(b, 'Cal-Mag', 'additive', 0.12, { n: 0.15, p: 0, k: 0, ca: 0.85 }, 0.02, { effect: 'calmag', oid: 'Cal-Mag Plus' });
      nut(b, 'PK bloom booster (0-13-14)', 'additive', 0.35, { n: 0, p: 0.48, k: 0.52, ca: 0 }, 0.04, { effect: 'pk', oid: 'PK 13/14 booster', note: 'Weeks 3–6 of flower only; too much locks out micronutrients.' });
      nut(b, 'Liquid silica', 'additive', 0.04, { n: 0, p: 0, k: 1, ca: 0 }, 0.03, { effect: 'silica', note: 'Thicker cell walls: more heat, light and pest tolerance. Add first; raises pH.' });
      nut(b, 'Enzyme root cleaner', 'additive', 0, null, 0.04, { effect: 'enzyme', note: 'Breaks down dead roots; lowers Pythium risk.' });
      nut(b, 'Root stimulator (B-vitamins)', 'additive', 0.02, { n: 1, p: 0, k: 0, ca: 0 }, 0.05, { effect: 'none', note: 'Marketing favourite. No measurable effect in trials.' });
      nut(b, 'pH Down (phosphoric 25%)', 'ph', 0.01, { n: 0, p: 1, k: 0, ca: 0 }, 0.01, { phShift: -0.5 });
      nut(b, 'pH Up (potassium hydroxide)', 'ph', 0.01, { n: 0, p: 0, k: 1, ca: 0 }, 0.01, { phShift: 0.5 });
    } else {
      nut(b, 'Fish emulsion (5-1-1)', 'organic', 0.12, { n: 0.7, p: 0.12, k: 0.12, ca: 0.06 }, 0.015, { org: true, note: 'Fast organic nitrogen. Smells exactly like you think.' });
      nut(b, 'Liquid bat guano (1-10-1)', 'organic', 0.1, { n: 0.1, p: 0.75, k: 0.1, ca: 0.05 }, 0.025, { org: true });
      nut(b, 'Kelp extract (0-0-1)', 'additive', 0.05, { n: 0.05, p: 0.05, k: 0.9, ca: 0 }, 0.03, { effect: 'kelp', note: 'Natural cytokinins and auxins; faster recovery from stress.' });
      nut(b, 'Compost tea concentrate', 'organic', 0.06, { n: 0.4, p: 0.2, k: 0.3, ca: 0.1 }, 0.02, { effect: 'microbes', org: true });
      nut(b, 'Mycorrhizal + Trichoderma inoculant', 'additive', 0, null, 0.08, { effect: 'microbes', note: 'Root fungi extend the root system; better uptake and disease suppression.' });
      nut(b, 'Humic & fulvic acid', 'additive', 0.02, { n: 0, p: 0, k: 1, ca: 0 }, 0.03, { effect: 'humic', note: 'Chelates nutrients; widens the usable pH window slightly.' });
      nut(b, 'Amino acid foliar', 'additive', 0.03, { n: 1, p: 0, k: 0, ca: 0 }, 0.05, { effect: 'kelp' });
      nut(b, 'Molasses (unsulphured)', 'additive', 0.04, { n: 0, p: 0, k: 1, ca: 0 }, 0.004, { effect: 'microbes', note: 'Feeds soil microbes in living soil.' });
      nut(b, 'Organic Veg (3-1-2)', 'base', 0.14, { n: 0.45, p: 0.15, k: 0.3, ca: 0.1 }, 0.02, { org: true });
      nut(b, 'Organic Bloom (1-3-4)', 'base', 0.13, { n: 0.12, p: 0.35, k: 0.45, ca: 0.08 }, 0.02, { org: true });
      nut(b, 'Worm casting tea', 'organic', 0.04, { n: 0.4, p: 0.2, k: 0.25, ca: 0.15 }, 0.015, { effect: 'microbes', org: true });
      nut(b, 'Gypsum (calcium sulphate) solution', 'additive', 0.1, { n: 0, p: 0, k: 0, ca: 1 }, 0.01, { effect: 'calmag' });
    }
  });
  // acid-loving and specialty lines
  nut('Greenhaus', 'Acid-Lover (ammonium, 4-3-6)', 'base', 0.25, { n: 0.45, p: 0.15, k: 0.3, ca: 0.1 }, 0.025, { phShift: -0.4, note: 'Ammonium-heavy, acidifying. For blueberries, tea and citrus.' });
  nut('Greenhaus', 'Citrus Gold (iron-rich)', 'base', 0.26, { n: 0.38, p: 0.12, k: 0.32, ca: 0.18 }, 0.03);
  nut('Sunpeak', 'Orchid & Vanilla (mild)', 'base', 0.18, { n: 0.33, p: 0.25, k: 0.32, ca: 0.1 }, 0.03);
  nut('Sunpeak', 'Microgreen Starter (very mild)', 'base', 0.2, { n: 0.4, p: 0.2, k: 0.25, ca: 0.15 }, 0.02);
  nut('Hydroforge', 'Lettuce & Herb Hydro (one-part)', 'base', 0.33, { n: 0.4, p: 0.1, k: 0.3, ca: 0.2 }, 0.02);
  E.nutrients = N;
})();

/* Grower's guide: the explanations behind every number, item and technique.
 * Written for the tap-to-explain cards. Horticulture only. */
window.GUIDE = {
  leaves: [
    ['Look before you are told', 'Plants show trouble in their leaves days before it becomes a warning. Zoom into a pot and check the oldest leaves at the bottom and the newest at the top: where a symptom starts tells you what it is.'],
    ['Lower leaves turn evenly pale yellow', 'Nitrogen running low. Nitrogen is mobile, so the plant strips it from old leaves to feed new ones. The yellow line climbs as it gets worse. Late in flower some fade is normal.'],
    ['Dark, dull blue-green leaves, purple stalks', 'Phosphorus running low, often locked out by cold roots or pH that is too low. Bronze blotches follow on the lower leaves.'],
    ['Yellow then brown leaf edges on older leaves', 'Potassium running low. The edges scorch and crisp while the centre stays green. Demand jumps in flower and fruit.'],
    ['Yellow between green veins, rusty spots up top', 'Magnesium (yellowing between the veins on older leaves) and calcium (rust-brown spots on new growth). Common in coco and with RO water, and when humid air slows transpiration.'],
    ['Very dark leaves with burnt, clawed tips', 'Too much feed. The leaves go deep glossy green first, then the tips brown and curl down. A drying pot concentrates salts, so thirsty plants show it too.'],
    ['Top leaves fold up like a taco', 'Heat. Upper leaflets fold along the midrib and show their paler undersides to shed heat. Raise or dim the light, or cool the tent.'],
    ['Bleached, pale tops', 'Too much light. The leaves nearest the lamp wash out to cream. Raise the fixture or dim it.'],
    ['Limp, hanging leaves', 'Either too dry (dull, greyish leaves and a light pot) or too wet (dark, heavy leaves and a soggy pot). Lift the pot or check moisture before you water.'],
    ['White powdery spots', 'Powdery mildew, from humid nights and still air. It spreads fast: lower night humidity and move air.'],
    ['Purple cast and purple stems', 'Cold. Growth slows and anthocyanin pigments show through. Warm the nights.'],
  ],
  stats: {
    temp: { title: 'Air temperature', unit: '°C',
      what: 'How warm the air in the tent is. Temperature sets the speed of every enzyme in the plant, so it is the throttle on growth.',
      why: 'Too hot and the plant closes its pores to save water, burns sugar faster than it makes it, and loses aroma. Too cold and growth crawls, stems purple and fruit fails to set.',
      how: 'Lights are the main heat source. The exhaust fan pulls hot air out; a heater or AC holds the setpoint when the fan alone can\'t. Keep nights 5–8 °C cooler than days: it keeps plants compact and colours up flowers.' },
    rh: { title: 'Relative humidity', unit: '%',
      what: 'How much water vapour the air holds compared with the most it could hold at this temperature. Warm air holds more, so the same moisture reads as a lower RH when it gets hotter.',
      why: 'Seedlings and clones have tiny roots and need humid air (65–75%). Flowering plants want it drier (40–50%) because dense buds and fruit trap moisture and grow grey mould.',
      how: 'Plants add water to the air as they transpire. A humidifier adds more; a dehumidifier or more exhaust removes it. A dehumidifier also adds heat.' },
    vpd: { title: 'VPD (vapour pressure deficit)', unit: 'kPa',
      what: 'The "drying power" of the air: the gap between how wet the inside of a leaf is and how wet the air is. It combines temperature and humidity in one number.',
      why: 'VPD drives transpiration, and transpiration carries calcium and other nutrients up from the roots. Too low (under 0.4) and the plant stops drinking, gets calcium problems and mould. Too high (over 1.6) and it closes its pores and wilts.',
      how: 'Targets: 0.4–0.8 for seedlings and clones, 0.8–1.2 in veg, 1.2–1.5 in flower. Raise humidity to lower VPD, or lower it to raise VPD. An infrared leaf thermometer gives true leaf VPD: LED-lit leaves run 1–2 °C cooler than the air.' },
    ppfd: { title: 'PPFD (light intensity)', unit: 'µmol/m²/s',
      what: 'How many photosynthetic photons land on each square metre of canopy every second. It\'s the number that actually feeds the plant, unlike watts or lumens.',
      why: 'More light means more growth, up to a point. Past the plant\'s limit the top leaves bleach white and yellow. Seedlings want 100–300, veg 300–600, flower 600–1000, and up to 1400 with added CO₂.',
      how: 'Change it with the dimmer or the hanging height. Light spreads out with distance, so dropping a light from 60 cm to 30 cm can almost double the PPFD at the tops. A PAR meter measures it exactly; otherwise you see an estimate.' },
    dli: { title: 'DLI (daily light integral)', unit: 'mol/m²/day',
      what: 'The total light a plant receives in a day: PPFD × hours of light × 0.0036.',
      why: 'Plants respond to the daily total, not only the peak. Lettuce is happy at 12–17, herbs at 15–20, tomatoes and peppers at 20–30, cannabis at 35–45.',
      how: 'Raise it with more intensity or longer days. For short-day plants such as cannabis in flower the day length is fixed at 12 hours, so only intensity can raise DLI.' },
    co2: { title: 'CO₂', unit: 'ppm',
      what: 'Carbon dioxide in the air, the raw material of photosynthesis. Outdoor air is about 420 ppm.',
      why: 'A dense canopy in a sealed tent can pull CO₂ below 350 ppm, which slows growth. Enriching to 1000–1200 ppm lifts growth 20–30%, but only under strong light (over 800 PPFD) with the exhaust mostly off.',
      how: 'Fresh air from the exhaust keeps CO₂ near ambient. A tank and regulator or a generator enriches; it only works when the fan runs at 30% or less.' },
    ec: { title: 'EC (electrical conductivity)', unit: 'mS/cm',
      what: 'How salty the water around the roots is: a direct measure of dissolved nutrient.',
      why: 'Too low and the plant goes hungry. Too high and water is pulled out of the roots (salt stress) and leaf tips burn. Lettuce likes 0.8–1.4; tomatoes and cannabis in flower 1.8–2.4.',
      how: 'If root EC climbs above what you feed, the plant is drinking more water than food: feed weaker or flush. If it falls, the plant is hungry: feed a little stronger. You need an EC meter to see it.' },
    ph: { title: 'pH', unit: '',
      what: 'How acidic the root zone is. pH controls which nutrients can dissolve and be taken up.',
      why: 'Out of range, nutrients are present but locked out. Low pH locks out calcium and magnesium; high pH locks out iron, manganese and phosphorus. Soil runs 6.2–7.0, coco 5.8–6.3, hydro 5.5–6.2.',
      how: 'Adjust the feed with pH up or down. Soil buffers pH strongly, coco a little, hydro not at all, so hydro drifts fastest. Without a pH pen you only have test drops, accurate to ±0.5.' },
    moisture: { title: 'Root-zone moisture', unit: '%',
      what: 'How full of water the medium (or reservoir) is.',
      why: 'Roots need water and oxygen. In soil, constant wetness drowns roots; let it dry to 30–40% between waterings. Coco holds air even when wet, so feed little and often and never let it dry out. Hydro roots sit in aerated water.',
      how: 'Water to about 10–20% runoff so old salts wash out. Drip timers or Blumat drippers water automatically.' },
    health: { title: 'Plant health', unit: '%',
      what: 'An overall measure of how stressed the plant has been. Health falls with heat, drought, salt, deficiency, pests and disease, and recovers slowly when conditions are good.',
      why: 'Health scales growth directly and lowers harvest quality. A plant that falls to zero dies.',
      how: 'Check the diagnosis list: every stress has a cause and a fix.' },
    dist: { title: 'Distance to light', unit: 'cm',
      what: 'Gap between the top of the plant and the fixture.',
      why: 'Too close bleaches tops (light burn) and, with HPS, cooks them. Too far and light is wasted on the walls.',
      how: 'LED bars: 30–45 cm in flower, 45–60 in veg, 60+ for seedlings or dim them. HPS: 50–70 cm because of radiant heat.' },
    n: { title: 'Nitrogen (N)', what: 'Builds leaves, stems and chlorophyll.', why: 'Short of it, the oldest leaves yellow from the bottom up. Too much in flower gives leafy, airy buds and slow ripening.', how: 'Veg feeds are nitrogen-heavy; bloom feeds cut it back.' },
    p: { title: 'Phosphorus (P)', what: 'Energy transfer, roots, flowering and fruit set.', why: 'Short of it, leaves turn dark, dull and purplish with stalled growth. Too much locks out zinc and iron.', how: 'Locked out below pH ~6.0 in soil and in cold roots. Bloom feeds and PK boosters raise it.' },
    k: { title: 'Potassium (K)', what: 'Water regulation, sugar transport and fruit and flower density.', why: 'Short of it, leaf edges brown and curl, starting on older leaves.', how: 'Demand rises sharply in flower and fruit.' },
    ca: { title: 'Calcium and magnesium', what: 'Calcium builds cell walls; magnesium sits at the heart of chlorophyll.', why: 'Calcium only moves with transpiration, so low VPD causes deficiency even when it\'s in the feed: rusty spots, tip burn on lettuce, blossom-end rot on tomatoes and peppers.', how: 'Coco binds calcium, so coco growers add Cal-Mag. RO water has none.' },
    biomass: { title: 'Dry biomass', what: 'Total dry weight of the plant.', why: 'Shows how much the plant has actually built. Yield is a share of it.', how: 'Bigger roots (bigger pots), more light and a good climate grow it faster.' },
    trich: { title: 'Trichomes', what: 'Tiny resin glands on cannabis and hop flowers. Under a loupe they turn from clear to milky (cloudy) to amber as they mature.', why: 'Harvest timing changes the effect and weight: mostly clear is early and light; mostly cloudy is peak; more amber is heavier and more sedative.', how: 'Most growers harvest at mostly cloudy with 10–20% amber.' },
    transp: { title: 'Transpiration', what: 'Water the plants release through their leaves, in grams per hour.', why: 'It cools the leaves, carries nutrients, and is the main source of humidity in a tent. A full flowering canopy can release several litres a day.', how: 'Size your dehumidifier to it: it has to remove at least as much water as the plants release.' },
    watts: { title: 'Power draw', what: 'Everything running right now: lights, fans, climate gear, pumps.', why: 'Power is the biggest running cost of indoor growing, and every watt ends up as heat in the room.', how: 'More efficient lights (higher µmol/J) give the same light for less power and heat.' }
  },

  stages: {
    seedling: 'Seedling: a few true leaves and a tiny root. Needs gentle light (100–300 PPFD), humid air and a light feed. Overwatering is the classic killer.',
    veg: 'Vegetative: building the frame of leaves, stems and roots. This is when to top, train and shape. Nitrogen-hungry. Long days keep short-day plants here.',
    stretch: 'Flower stretch: the first 2–3 weeks after flowering starts, when plants can double in height. Finish training and set the canopy now.',
    flower: 'Flowering: buds or flowers bulk up. Humidity down, phosphorus and potassium up, keep the canopy dry and moving air.',
    fruit: 'Fruiting: fruit swells and ripens. Steady water and calcium prevent splitting and blossom-end rot.',
    bolt: 'Bolting: a leaf crop has started flowering. Leaves turn bitter and tough; harvest now.'
  },

  train: {
    top: { what: 'Cut the main growing tip just above a node.', when: 'Veg, once the plant has 4–6 nodes. Not on autoflowers (no time to recover).', effect: 'The two shoots below become two equal main colas. Shorter, bushier plant; more tops in the light means more yield.', risk: 'About 3 days of slowed growth. Each extra topping doubles the tops but adds recovery.' },
    fim: { what: '"F*** I missed": pinch off about 80% of the newest tip instead of cutting cleanly.', when: 'Veg, 4+ nodes.', effect: 'Often 3–4 new tops from one cut with less stress than topping, though results are less predictable.', risk: '2 days of recovery. Uneven tops if it goes wrong.' },
    mainline: { what: 'Top to the 3rd node, strip everything below, then top again symmetrically to build a "manifold" hub with 8 identical colas.', when: 'Early veg, before any other topping. Needs a long veg (5–6 weeks).', effect: 'A perfectly even canopy: every cola gets the same light, so buds are uniform and dense.', risk: 'A week of recovery and a smaller plant for a while. Not worth it on short vegs.' },
    lst: { what: 'Low-stress training: bend branches outward and tie them down so the plant grows flat and wide.', when: 'Veg and early stretch. Works on autos too.', effect: 'Lower branches come up into the light. More, even tops; shorter plant.', risk: 'Almost none with proper ties. Garden string slips and can snap a branch; LST hooks give the flattest canopy, plant wire is cheap but can bite into stems.' },
    scrog: { what: 'Screen of green: weave every branch through a net so the whole canopy sits flat at one height.', when: 'Late veg into stretch, once the net is filled about 70%.', effect: 'The most efficient use of light: dozens of even tops. Big yields from few plants.', risk: 'Plants are locked in place; you can\'t move them. Needs a trellis net.' },
    supercrop: { what: 'Pinch a tall stem until the inner tissue softens, then bend it 90°. It heals into a thick knuckle.', when: 'Veg or early stretch, on stems that are too tall. Repeat after 5 days if needed.', effect: 'Knocks tall tops back into the even canopy, and the knuckle carries more water and nutrients.', risk: '2 days of recovery and a little health. Tie the bent top so it doesn\'t snap off. Needs plant ties.' },
    defoliate: { what: 'Strip big fan leaves that shade bud sites or block airflow.', when: 'End of veg and around day 21 of flower. Not more than every 10 days.', effect: 'More light reaches lower sites; better airflow cuts mould risk.', risk: 'One day of stress. Overdoing it starves the plant of the leaves that feed it.' },
    lollipop: { what: 'Remove all weak lower growth that sits in shade and never gets enough light.', when: 'Late veg or the first week of flower.', effect: 'Energy goes to the tops instead of airy "popcorn" buds; better airflow under the canopy.', risk: 'A day of recovery. Slightly fewer bud sites.' },
    stake: { what: 'Support heavy branches with bamboo stakes or yo-yo hangers.', when: 'Before flowering or fruiting gets heavy.', effect: 'Stops heavy colas and fruit trusses from flopping and kinking stems.', risk: 'None. Needs stakes or yo-yos.' },
    sucker: { what: 'Snap off the side shoots ("suckers") that grow in the leaf axils of tomatoes.', when: 'Weekly, all season.', effect: 'Keeps the plant to 1–2 stems so energy goes into fewer, bigger fruit and air moves through.', risk: 'Let it go and you get a jungle with small fruit.' },
    pollinate: { what: 'Shake trusses, tap flowers or use a buzzing toothbrush to release pollen.', when: 'While flowers are open, every couple of days.', effect: 'Indoors there are no bees or wind. Without pollination, tomatoes, peppers and strawberries set little or no fruit.', risk: 'None. A clip fan helps buzz-pollinated plants on its own.' },
    pinch: { what: 'Pinch out the top pair of leaves above a node.', when: 'Any time after 6 nodes.', effect: 'Doubles the tips and delays flowering in herbs, so you get a bushier, leafier plant.', risk: 'A day and a half of recovery.' },
    deflower: { what: 'Pinch off flower spikes as they appear.', when: 'As soon as you see them.', effect: 'Pushes herbs like basil back to leafy growth and keeps flavour sweet.', risk: 'None.' },
    trellis: { what: 'Clip the main vine to a trellis net, strings or a climbing frame as it grows, and tuck side shoots in.', when: 'From the first true leaves, then every few days as it climbs.', effect: 'The vine climbs instead of sprawling. Fruit hangs straight and clean, leaves get more light and air, and less fruit rots on the ground.', risk: 'You need a trellis net, a climbing frame or trellis clips. Woven vines are hard to move later.' },
    runners: { what: 'Snip the runners that strawberries send out.', when: 'Every few days once runners appear.', effect: 'The crown puts its energy into flowers and fruit instead of new plants.', risk: 'None.' }
  },

  prune: [
    'None: every leaf and shoot stays. The interior grows dense and lower buds stay small and airy. Highest mould risk, slightly less yield than light pruning.',
    'Light: only dead and yellow leaves come off. A safe default.',
    'Moderate: the lower third and interior suckers are cleared. Better airflow, energy goes to the tops, lower mould risk. Most commercial growers work here.',
    'Heavy ("schwazz"): most fan leaves stripped twice during flower. Lowest mould risk and the most light into the canopy, but a stressed plant if it isn\'t healthy and well fed.'
  ],

  gear: {
    air: 'Circulation fans move air through the canopy. They break up humid pockets around leaves (less mould and mildew), strengthen stems and help pollination.',
    hum: 'Humidifiers add water to the air. Needed for seedlings and clones, and in dry climates or with strong exhaust. Rated in grams of water per hour.',
    dehum: 'Dehumidifiers pull water out of the air. A flowering canopy can release several litres a day, so size the unit to the transpiration. They add heat while running.',
    heat: 'Heaters hold the night temperature. Cold nights below ~16 °C slow growth and stop fruit setting.',
    ac: 'Air conditioning removes heat that the exhaust can\'t, so you can run more light or grow in a hot room. Inverter mini-splits are the most efficient.',
    co2: 'CO₂ enrichment lifts growth 20–30% under strong light, but only in a sealed tent with the exhaust at 30% or lower.',
    ctrl: 'Controllers drive the fan and climate gear from sensors. A pro VPD controller retargets humidity automatically for the best VPD across every plant in the tent (weighted by size, buds kept safe from mould), or favours the selected plant if you ask.',
    ph: 'pH meters read root-zone pH to 0.1 instead of ±0.5 with drops. Essential in coco and hydro.',
    ec: 'EC meters read how strong the root-zone solution is, so you can see salt build-up or hunger before the leaves do.',
    par: 'A quantum PAR meter measures real PPFD at the canopy instead of an estimate.',
    leaf: 'An infrared thermometer reads leaf surface temperature for true leaf VPD.',
    loupe: 'Magnifiers let you read trichome colour to time a cannabis or hop harvest precisely.',
    scope: 'A digital microscope also spots pests early.',
    air_rz: 'Air pumps oxygenate hydro reservoirs. Roots in still water suffocate within days.',
    chill: 'Water chillers hold reservoirs at 18–20 °C. Warm water holds little oxygen and breeds Pythium root rot.',
    drip: 'Automatic irrigation waters each plant with its last recipe when the medium dries. No more daily watering.',
    soilsafe: 'Tension-sensing drippers only water when the soil is actually dry, so soil can never be overwatered.',
    net: 'A trellis net for SCROG training.',
    ties: 'Soft ties and clips for low-stress training and supercropping.',
    stake: 'Stakes and yo-yos hold up heavy colas and fruit.',
    snips: 'Sharp, clean cuts heal faster: shorter recovery after topping and pruning.'
  },

  lights: {
    bars: 'LED bar fixtures spread diodes across several bars for very even light. The most efficient option (2.7–3.2 µmol/J), with little radiant heat.',
    board: 'Quantum boards and COBs are compact LED panels. Cheaper, a bit less even and efficient than bars. Good for small tents.',
    tubes: 'T5 fluorescent tubes are soft, cool light. Fine for seedlings, clones, microgreens and greens; far too weak to flower big plants.',
    hood: 'HID lamps (HPS, metal halide, ceramic metal halide) are the old standard. Cheap to buy but less efficient, and they throw strong radiant heat, so they need distance and cooling.',
    eff: 'Efficacy (µmol/J) is how much usable light each watt makes. A 3.0 µmol/J fixture gives 75% more light than a 1.7 µmol/J HPS for the same power bill and heat.'
  },

  media: {
    soil: 'Soil buffers pH and holds nutrients, so mistakes happen slowly. Amended "living" soil feeds the plant on its own for the first weeks. Water when the pot feels light.',
    coco: 'Coco coir and other inert media hold air even when wet, so roots grow fast. They carry no food: feed every watering with Cal-Mag and water to runoff.',
    hydro: 'Hydroponics suspends roots in aerated nutrient solution. The fastest growth of all, but there is no buffer: pH and EC can swing in hours, and roots die quickly if the air pump or temperature fails.',
    pot: 'Pot size limits roots, and roots limit the plant. Rough guide: 11 L for autos and herbs, 19–26 L for photoperiod cannabis and tomatoes, 38 L+ for long vegs and fruit trees. Fabric pots air-prune roots and dry faster than plastic.'
  },

  nut: {
    base: 'Base nutrients carry the main elements. Multi-part lines (Micro/Grow/Bloom, or A+B) keep calcium and phosphate apart in the bottle so they don\'t form insoluble salts. Always add them to the water separately.',
    additive: 'Additives tune the feed: Cal-Mag, silica, PK boosters, enzymes, beneficial microbes, kelp and humic acids.',
    organic: 'Organic feeds release nutrients as soil life breaks them down. Great in soil, risky in hydro where they feed bacteria and clog lines.',
    ph: 'pH adjusters bring the solution into range after mixing. Add last.',
    effects: {
      calmag: 'Calcium and magnesium. Essential with RO water and in coco.',
      pk: 'Phosphorus-potassium booster for weeks 3–6 of flower. Used early or too strong, it locks out micronutrients.',
      silica: 'Strengthens cell walls: better tolerance of heat, light and pests. Add it first because it raises pH.',
      enzyme: 'Breaks down dead root material, which lowers root-rot risk.',
      microbes: 'Beneficial fungi and bacteria extend the root system, improve uptake and suppress root disease.',
      kelp: 'Natural growth hormones (cytokinins and auxins) that speed recovery from stress and training.',
      humic: 'Humic and fulvic acids chelate nutrients, widening the usable pH window slightly.',
      none: 'No proven effect in trials. Mostly marketing.'
    },
    water: 'RO water starts at EC 0 and pH ~6.8, so the label recipe is exact, but it has no calcium. Tap water adds about 0.35 EC of mostly calcium and starts alkaline (pH ~7.6).'
  },

  basics: [
    ['Time', 'The game only runs while it is open. Close it and the room is frozen exactly as it was, so nothing dies while you\'re away. It also pauses itself when a plant needs you (switch that off in the Log tab).'],
    ['Light', 'Seedlings want gentle light. Raise or dim the fixture, then bring it closer as plants grow. Watch the PPFD reading at the tops.'],
    ['Climate', 'Keep temperature, humidity and VPD in the green for the plant\'s stage. Lights add heat; the exhaust and climate gear take it away.'],
    ['Feeding', 'Mix a tank for each plant, aim for the target EC, and adjust pH for the medium. Check root EC and pH as plants drink.'],
    ['Training', 'Shape plants in veg: top, LST, SCROG and supercrop put more tops in the light. Each technique explains when and why.'],
    ['Harvest', 'Every crop tells you when it\'s ready. Cannabis by trichome colour, fruit by ripeness, greens by size.']
  ]
};

/* The back room: an underground side story. Friends ask for "something to take the edge off", then a friend of a
 * friend, then a supplier, then the boss of the east side. Every product, precursor and combination here is
 * FICTIONAL: invented names made from invented plant combinations. Nothing maps onto real chemistry, reagents,
 * conditions or yields. Lacing and cutting are stat modifiers only.
 * Loads after process.js and orders.js, before ui.js. */
(function () {
  const H = 24, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const isRaw = (it, ...t) => !it.prod && t.some(x => (it.tags || []).includes(x));
  const isProd = (it, ...ps) => it.prod && ps.includes(it.prod);
  const sp = it => window.SIM && SIM.species(it.sp);
  const isFlower = it => isProd(it, 'cured', 'kief', 'hash') && sp(it) && /Cannabis/.test(sp(it).category);

  /* ---------- gear ---------- */
  const EQX = [
    { id: 'backbench', name: 'Back-room mixing bench', cost: 600, tier: 'Mid-range', desc: 'A locked bench behind a false wall. Combine two things and see what happens. Fictional game mechanic.', cap: 2000, street: 1 },
    { id: 'tabpress', name: 'Tablet press', cost: 1800, tier: 'Pro', desc: 'Presses powders into stamped tablets. Fictional game mechanic.', cap: 2000, street: 1 },
  ];
  /* ---------- fictional recipes: hid until discovered ---------- */
  const NOTE = 'Fictional game product. Invented combination, not a real process.';
  const RX = [
    // precursors (two plant ingredients)
    { id: 'ember', name: 'Ember base', grp: 'Back room', eq: [['backbench']], in: it => isRaw(it, 'chili') || isProd(it, 'drychili'), in2: { fit: it => isRaw(it, 'citrus'), r: 0.5, label: 'citrus fruit' }, y: 0.25, hrs: 8, shelf: 120, pf: () => 1.6, pre: 1,
      how: 'Game mechanic: chillies and citrus worked together on the back-room bench into a red, glowing paste.', fx: 'A precursor. On its own nobody buys it.', hint: 'Something hot, something sour.' },
    { id: 'greyresin', name: 'Greywater resin', grp: 'Back room', eq: [['backbench']], in: isFlower, in2: { fit: it => isRaw(it, 'mint') || isProd(it, 'dryherb') && /mint/i.test(it.src || ''), r: 0.4, label: 'mint' }, y: 0.6, hrs: 6, shelf: 180, pf: () => 4, pre: 1,
      how: 'Game mechanic: cured flower and mint folded together into a grey, tacky resin.', fx: 'A precursor. Smells like a cold forest.', hint: 'Your best flower, and something that cools.' },
    { id: 'mothsalt', name: 'Moth salt', grp: 'Back room', eq: [['backbench']], in: it => isProd(it, 'rootpowder') || isRaw(it, 'medroot', 'spiceroot'), in2: { fit: it => isRaw(it, 'tobacco') || isProd(it, 'cured') && /tobacco/.test(it.sp) || isRaw(it, 'coffee') || isProd(it, 'roastcoffee', 'greencoffee'), r: 0.3, label: 'tobacco leaf or coffee' }, y: 0.3, hrs: 10, shelf: 365, pf: () => 2.5, pre: 1,
      how: 'Game mechanic: dusty roots and a dark leaf or bean ground into pale, powdery crystals.', fx: 'A precursor. Moths gather at the window when you make it.', hint: 'Something dug up, something dark and bitter.' },
    { id: 'nightsyrup', name: 'Nightbloom syrup', grp: 'Back room', eq: [['backbench']], in: it => isRaw(it, 'flowerherb') || isProd(it, 'tea', 'sleeptea'), in2: { fit: it => isProd(it, 'fruitwine', 'jam', 'citruswine'), r: 0.5, label: 'fruit wine or jam' }, y: 0.5, unit: 'mL', hrs: 12, shelf: 180, pf: () => 1.2, pre: 1,
      how: 'Game mechanic: night-scented flowers steeped into wine or jam until it turns violet.', fx: 'A precursor. Sweet, sticky, faintly glowing.', hint: 'Flowers you would brew at night, and something sweet from fruit.' },
    // products
    { id: 'velvet', cat: 'Downer', tier: 1, heatK: 0.8, hintS: 'Soft and grey, smells like a cold forest.', name: 'Velvet', grp: 'Back room', eq: [['backbench']], in: it => isProd(it, 'greyresin'), in2: { fit: it => isProd(it, 'nightsyrup'), r: 0.6, label: 'Nightbloom syrup' }, y: 0.9, hrs: 6, shelf: 240, pf: () => 14, st: 1,
      how: 'Game mechanic: Greywater resin rolled through Nightbloom syrup into soft grey pellets.', fx: 'Fictional lounge product. Rico\'s crowd loves it.' },
    { id: 'velvet_cut', as: 'velvet', name: 'Velvet (shortcut)', grp: 'Back room', eq: [['backbench']], in: isFlower, in2: { fit: it => isProd(it, 'nightsyrup'), r: 0.8, label: 'Nightbloom syrup' }, y: 0.5, hrs: 4, shelf: 120, pf: () => 14, q: 0.62, st: 1, skip: 1,
      how: 'Game mechanic: skip the resin step and roll flower straight through the syrup. Faster, rougher.', fx: 'Same product, lower grade. Buyers can tell.' },
    { id: 'static', cat: 'Stimulant', tier: 2, heatK: 1.1, hintS: 'Crackles on the tongue. Keeps the clubs loud.', name: 'Static', grp: 'Back room', eq: [['backbench']], in: it => isProd(it, 'ember'), in2: { fit: it => isProd(it, 'caffeine'), r: 0.3, label: 'caffeine crystals' }, y: 0.8, hrs: 8, shelf: 365, pf: () => 22, st: 1,
      how: 'Game mechanic: Ember base charged with caffeine crystals until it crackles.', fx: 'Fictional party product. Keeps Kos\'s clubs loud.' },
    { id: 'static_raw', as: 'static', name: 'Static (shortcut)', grp: 'Back room', eq: [['backbench']], in: it => isRaw(it, 'chili') || isProd(it, 'drychili'), in2: { fit: it => isProd(it, 'caffeine'), r: 0.15, label: 'caffeine crystals' }, y: 0.12, hrs: 6, shelf: 180, pf: () => 22, q: 0.6, st: 1, skip: 1,
      how: 'Game mechanic: skip the Ember step and charge raw chilli straight away. Messy, weak.', fx: 'Same product, lower grade.' },
    { id: 'drift', cat: 'Downer', tier: 2, heatK: 1, hintS: 'Blue flakes, cold and slow.', name: 'Drift', grp: 'Back room', eq: [['backbench']], in: it => isProd(it, 'mothsalt'), in2: { fit: it => isProd(it, 'menthol'), r: 0.25, label: 'menthol crystals' }, y: 0.9, hrs: 8, shelf: 365, pf: () => 26, st: 1,
      how: 'Game mechanic: Moth salt frosted with menthol crystals into blue flakes.', fx: 'Fictional product. Cold, slow, popular at the docks.' },
    { id: 'halo', cat: 'Stimulant', tier: 4, heatK: 1.2, hintS: 'Stamped with a ring. Sold by the hundred.', name: 'Halo tabs', grp: 'Back room', unit: 'pcs', eq: [['tabpress']], in: it => isProd(it, 'static'), in2: { fit: it => isProd(it, 'mothsalt'), r: 0.5, label: 'Moth salt' }, y: 4, hrs: 4, shelf: 540, pf: () => 9, st: 1,
      how: 'Game mechanic: Static and Moth salt pressed into tablets stamped with a ring.', fx: 'Fictional product. Mother Vee wants these by the hundred.' },
    { id: 'saint', cat: 'Premium', tier: 5, heatK: 1.4, hintS: 'Looks like stained glass. The rarest thing on the east side.', name: 'Glass Saint', grp: 'Back room', unit: 'pcs', eq: [['tabpress'], ['backbench']], in: it => isProd(it, 'halo'), in2: { fit: it => isProd(it, 'velvet'), r: 0.5, label: 'Velvet' }, y: 0.9, hrs: 10, shelf: 720, pf: () => 32, st: 1,
      how: 'Game mechanic: Halo tabs glazed in melted Velvet until they look like stained glass.', fx: 'Fictional top-shelf product. The rarest thing on the east side.' },
    // more precursors
    { id: 'frostbase', name: 'Frost base', grp: 'Back room', eq: [['backbench']], in: it => isProd(it, 'menthol'), in2: { fit: it => isRaw(it, 'citrus'), r: 2, label: 'citrus fruit' }, y: 1.2, hrs: 6, shelf: 240, pf: () => 6, pre: 1,
      how: 'Game mechanic: menthol crystals worked into citrus until it frosts over white.', fx: 'A precursor. Cold enough to fog the window.', hint: 'Something that cools, something sour.' },
    { id: 'sporedust', name: 'Spore dust', grp: 'Back room', eq: [['backbench']], in: it => isRaw(it, 'micro', 'greens'), in2: { fit: it => isProd(it, 'blackgarlic'), r: 0.3, label: 'black garlic' }, y: 0.2, hrs: 12, shelf: 180, pf: () => 5, pre: 1,
      how: 'Game mechanic: young greens buried in black garlic until a fine grey dust blooms.', fx: 'A precursor. Glows faintly under the UV bar.', hint: 'Tiny young leaves, and something black and sweet from the fermenter.' },
    { id: 'violetoil', name: 'Violet oil', grp: 'Back room', unit: 'mL', eq: [['backbench']], in: it => isProd(it, 'eo'), in2: { fit: it => isProd(it, 'kombucha'), r: 2, label: 'kombucha' }, y: 2, hrs: 8, shelf: 240, pf: () => 1.5, pre: 1,
      how: 'Game mechanic: an essential oil shaken into live kombucha until it turns violet.', fx: 'A precursor. Smells like a thunderstorm.', hint: 'A distilled oil, and something alive and fizzy.' },
    // more products: invented names that hint at a type
    { id: 'bluglass', cat: 'Stimulant', tier: 3, heatK: 1.6, hintS: 'Crystal blue, sharp as a razor. The night shift swears by it.', name: 'Blue Glass', grp: 'Back room', eq: [['backbench']], in: it => isProd(it, 'static'), in2: { fit: it => isProd(it, 'frostbase'), r: 0.5, label: 'Frost base' }, y: 0.7, hrs: 12, shelf: 540, pf: () => 40, st: 1,
      how: 'Game mechanic: Static cooled over Frost base until it sets into blue shards.', fx: 'Fictional stimulant crystal. Highest heat on the street.' },
    { id: 'snowline', cat: 'Stimulant', tier: 2, heatK: 1.4, hintS: 'White as fresh snow. Bankers and DJs both ask for it.', name: 'Snowline', grp: 'Back room', eq: [['backbench']], in: it => isProd(it, 'frostbase'), in2: { fit: it => isProd(it, 'caffeine'), r: 0.3, label: 'caffeine crystals' }, y: 0.6, hrs: 8, shelf: 365, pf: () => 32, st: 1,
      how: 'Game mechanic: Frost base and caffeine milled into a fine white powder.', fx: 'Fictional stimulant powder. Pricey, popular uptown.' },
    { id: 'rosie', cat: 'Empathogen', tier: 3, heatK: 1.1, hintS: 'Pink pills with a heart stamp. Everyone loves everyone.', name: 'Rosie', grp: 'Back room', unit: 'pcs', eq: [['tabpress']], in: it => isProd(it, 'nightsyrup'), in2: { fit: it => isProd(it, 'ember'), r: 0.4, label: 'Ember base' }, y: 3, hrs: 5, shelf: 540, pf: () => 12, st: 1,
      how: 'Game mechanic: Nightbloom syrup and Ember base pressed into pink heart tablets.', fx: 'Fictional party pill. Festival season doubles demand.' },
    { id: 'prism', cat: 'Psychedelic', tier: 3, heatK: 0.8, hintS: 'Little squares of paper with rainbow prints. Colours get loud.', name: 'Prism paper', grp: 'Back room', unit: 'pcs', eq: [['backbench']], in: it => isProd(it, 'sporedust'), in2: { fit: it => isProd(it, 'violetoil'), r: 2, label: 'Violet oil' }, y: 20, hrs: 10, shelf: 720, pf: () => 6, st: 1,
      how: 'Game mechanic: Spore dust suspended in Violet oil and dripped onto printed paper.', fx: 'Fictional psychedelic tabs. Light, cheap to move, low heat.' },
    { id: 'gnome', cat: 'Psychedelic', tier: 2, heatK: 0.6, hintS: 'Dried little caps that look like a fairy tale. Forest walks get strange.', name: 'Gnome caps', grp: 'Back room', eq: [['backbench']], in: it => isProd(it, 'sporedust'), in2: { fit: it => isProd(it, 'greyresin'), r: 0.5, label: 'Greywater resin' }, y: 0.8, hrs: 14, shelf: 365, pf: () => 10, st: 1,
      how: 'Game mechanic: Spore dust grown through Greywater resin into tiny caps.', fx: 'Fictional psychedelic. Students and artists buy it.' },
    { id: 'kitty', cat: 'Dissociative', tier: 3, heatK: 1.2, hintS: 'A horse-tranquilliser joke on the label. Rooms feel very far away.', name: 'Kitty dust', grp: 'Back room', eq: [['backbench']], in: it => isProd(it, 'mothsalt'), in2: { fit: it => isProd(it, 'frostbase'), r: 0.4, label: 'Frost base' }, y: 0.7, hrs: 8, shelf: 540, pf: () => 30, st: 1,
      how: 'Game mechanic: Moth salt frozen with Frost base and crushed.', fx: 'Fictional dissociative powder. Late-night club crowd.' },
    { id: 'quiet', cat: 'Downer', tier: 3, heatK: 1, hintS: 'Long white bars, scored in four. Everything goes quiet.', name: 'Quiet bars', grp: 'Back room', unit: 'pcs', eq: [['tabpress']], in: it => isProd(it, 'mothsalt'), in2: { fit: it => isProd(it, 'nightsyrup'), r: 0.4, label: 'Nightbloom syrup' }, y: 3, hrs: 5, shelf: 720, pf: () => 7, st: 1,
      how: 'Game mechanic: Moth salt and Nightbloom syrup pressed into scored bars.', fx: 'Fictional downer bars. Office workers and night owls.' },
    { id: 'lean', cat: 'Downer', tier: 2, heatK: 0.9, hintS: 'Purple, sweet, sipped slowly from a foam cup.', name: 'Violet lean', grp: 'Back room', unit: 'mL', eq: [['backbench']], in: it => isProd(it, 'nightsyrup'), in2: { fit: it => isProd(it, 'violetoil'), r: 0.2, label: 'Violet oil' }, y: 1.4, hrs: 6, shelf: 240, pf: () => 0.9, st: 1,
      how: 'Game mechanic: Nightbloom syrup cut with Violet oil into a purple sipping syrup.', fx: 'Fictional syrup. Rappers and their friends.' },
    { id: 'spice', cat: 'Synthetic', tier: 2, heatK: 1.3, hintS: 'Herbs sprayed with something. People stare at walls.', name: 'Zombie spice', grp: 'Back room', eq: [['backbench']], in: it => isProd(it, 'dryherb'), in2: { fit: it => isProd(it, 'static'), r: 0.1, label: 'Static' }, y: 1, hrs: 4, shelf: 365, pf: () => 12, st: 1,
      how: 'Game mechanic: dried herbs misted with dissolved Static.', fx: 'Fictional synthetic herb blend. Cheap and nasty: buyers complain.' },
    { id: 'breakthrough', cat: 'Psychedelic', tier: 4, heatK: 1, hintS: 'One deep breath and you meet the machine elves.', name: 'Breakthrough smoke', grp: 'Back room', eq: [['backbench']], in: it => isProd(it, 'sporedust'), in2: { fit: it => isProd(it, 'mothsalt'), r: 0.6, label: 'Moth salt' }, y: 0.3, hrs: 16, shelf: 540, pf: () => 45, st: 1,
      how: 'Game mechanic: Spore dust and Moth salt fused into amber crystals.', fx: 'Fictional psychedelic. Rare, prized by collectors.' },
  ].map(o => Object.assign({ unit: 'g', extra: 0.01, mult: 1, floor: 0, game: 1, street: 1, hid: 1 }, o));

  const GAMES = {
    backbench: { g: 'circle', mode: 'stir', t: 'Back-room mix', goal: 'Stir in steady circles. Too slow and it separates, too fast and it splashes.', col: '#ff3dd0', lo: 0.6, hi: 1.2 },
    tabpress: { g: 'press', mode: 'tabs', t: 'Press the tabs', goal: 'Drag down to press each tab into the band and hold it. Too hard cracks it.', col: '#ffd23d' },
  };

  /* ---------- the contacts ladder ---------- */
  const CAST = {
    rico: { c: { name: 'Rico', role: "Sam's friend · nightlife", col: '#ff9a3d', hair: 'short' }, l: { skin: '#c08560', hair: '#0d0d0d', style: 'undercut', top: 'jacket', c1: '#3a3a44', c2: '#111114', acc: '#ff9a3d', stubble: 1 } },
    kos: { c: { name: 'Kos', role: 'Supplier · the docks', col: '#ff3dd0', hair: 'slick' }, l: { skin: '#a8724e', hair: '#1a1a1a', style: 'slick', top: 'jacket', c1: '#1b1b1b', c2: '#0b0b0b', acc: '#ff3dd0' } },
    vee: { c: { name: 'Mother Vee', role: 'Runs the east side', col: '#ffd23d', hair: 'long' }, l: { skin: '#e2b08a', hair: '#e8e2d8', style: 'long', top: 'blazer', c1: '#5a1020', c2: '#f0e6d8', acc: '#ffd23d', fem: 1 } },
  };
  // stage -> who asks, what, how much, pay, days, grade, heat, recipes revealed
  const LADDER = [
    { who: 'sam', prod: 'cured', name: 'Cured flower', amt: 10, unit: 'g', pay: 160, days: 10, grade: 'C', heat: 3, reveal: [] },
    { who: 'rico', prod: 'velvet', name: 'Velvet', amt: 15, unit: 'g', pay: 650, days: 24, grade: 'C', heat: 6, reveal: ['velvet', 'velvet_cut'] },
    { who: 'kos', prod: 'static', name: 'Static', amt: 30, unit: 'g', pay: 2200, days: 24, grade: 'B', heat: 10, reveal: ['static', 'static_raw'] },
    { who: 'kos', prod: 'drift', name: 'Drift', amt: 40, unit: 'g', pay: 3000, days: 24, grade: 'B', heat: 12, reveal: ['drift'] },
    { who: 'vee', prod: 'halo', name: 'Halo tabs', amt: 120, unit: 'pcs', pay: 6500, days: 28, grade: 'A', heat: 16, reveal: ['halo'] },
    { who: 'vee', prod: 'saint', name: 'Glass Saint', amt: 60, unit: 'pcs', pay: 12000, days: 30, grade: 'A', heat: 20, reveal: ['saint'] },
  ];
  const GRADEQ = { C: 0.45, B: 0.65, A: 0.8 };
  // what each contact likes to buy on the side
  const TASTE = { sam: ['velvet', 'gnome', 'lean'], rico: ['velvet', 'rosie', 'prism', 'gnome', 'lean', 'kitty'], kos: ['static', 'snowline', 'bluglass', 'kitty', 'spice', 'drift', 'quiet'], vee: ['halo', 'saint', 'breakthrough', 'snowline', 'bluglass', 'quiet', 'rosie'] };
  // cannabis has no legal buyers in the game: every contact also asks you to grow flower for them
  const FLOWER = { id: 'cured', name: 'Cured flower', cat: 'Grow me some', tier: 1, unit: 'g', heatK: 0.6, pf: () => 11, flower: 1,
    hint: { sam: 'Mine ran dry. Your home-grown is better than anything round here.', rico: 'The club wants something green and honest. No tricks, just good flower.', kos: 'My boats want weed, not powder. Grow it heavy.', vee: 'My clients smoke only the best. Top shelf, sticky, cured right.' } };
  const prodR = id => id === 'cured' ? FLOWER : RX.find(r => r.id === id);
  function pickAsk(G) {
    const s = S(G), met = ['sam', 'rico', 'kos', 'vee'].filter((w, i) => LADDER.findIndex(l => l.who === w) < Math.max(1, s.stage)), top = Math.max(1, s.stage);
    const opts = met.flatMap(w => TASTE[w].filter(id => prodR(id).tier <= top).map(id => [w, id]).concat([[w, 'cured'], [w, 'cured']]));
    return opts.length ? opts[Math.floor(Math.random() * opts.length)] : null;
  }
  const CH = [['Do it', 'yes'], ['Just this once', 'once'], ['No. I\'m out', 'no']];

  const flowerGrade = w => ({ sam: 'C', rico: 'B', kos: 'B', vee: 'A' })[w] || 'C';
  function S(G) { return G.street || (G.street = { stage: 0, heat: 0, known: {}, deals: [], nextH: null, pending: null, stop: false, done: 0, rep: {}, log: [] }); }
  const on = G => !(G.opt && G.opt.nostreet);
  const visible = G => { const s = G.street; return !!s && (s.stage > 0 || s.deals.length > 0); };
  const known = (G, rid) => !!S(G).known[rid];
  const hidden = (G, r) => r.hid && !known(G, r.id);

  // conversation beats for each moment
  function talk(G, key) {
    const s = S(G), st = LADDER[s.stage], sc = (bg, who, ex) => ({ bg, fx: bg === 'city' ? 'rain' : undefined, chars: [['you', 85, 'neutral', { s: .64 }], [who, 270, ex || 'smirk', { s: .9 }]] });
    if (key === 'raid') return [
      { scene: { bg: 'city', fx: 'rain' }, line: 'Blue lights outside. Two officers at the building door.', fx: 'rain flash' },
      { who: 'sys', line: `Heat ${Math.round(s.heat)}. Someone has been talking.`, choice: [['Dump the back-room stock', 'dump'], ['Stay calm and bluff', 'bluff'], ['Call a lawyer ($)', 'lawyer']] }];
    if (key === 'back') return [
      { scene: sc('cafe', 'sam', 'smile'), who: 'sam', line: 'People keep asking about you. Rico says the offer still stands.' },
      { who: 'sam', line: 'No pressure. Want back in?', choice: [['Back in', 'yes'], ['Still out', 'no']] }];
    const L = {
      0: [{ scene: sc('room', 'sam', 'smile'), who: 'sam', line: 'Rough week. You still have some of that cured flower?' },
          { who: 'sam', line: 'Ten grams. I\'ll pay properly. Nobody else needs to know.', choice: CH }],
      1: [{ scene: sc('cafe', 'rico'), who: 'sam', line: 'My mate Rico wants a word. He liked what I shared.' },
          { who: 'rico', line: 'Flower is fine. My crowd wants Velvet. Soft, grey, smells like a cold forest.' },
          { who: 'rico', line: 'Flower and something cooling makes the resin. Night flowers in something sweet makes the syrup. Roll one through the other.' },
          { who: 'rico', line: 'You\'ll need a bench nobody sees. Fifteen grams. Deal?', choice: CH }],
      2: [{ scene: sc('city', 'kos'), who: 'rico', line: 'Someone at the docks heard about you. Be careful with this one.' },
          { who: 'kos', line: 'I\'m Kos. I move things. Your Velvet is cute. I want Static.' },
          { who: 'kos', line: 'Something hot, something sour, then charge it with pure caffeine. Grade B or don\'t bother.', choice: CH }],
      3: [{ scene: sc('city', 'kos'), who: 'kos', line: 'The clubs are happy. Now the boats want Drift.' },
          { who: 'kos', line: 'Dig up roots, grind them with dark leaf or bean. Frost the salt with menthol. Forty grams.', choice: CH }],
      4: [{ scene: sc('den', 'vee', 'neutral'), who: 'kos', line: 'You\'re invited upstairs. Don\'t keep her waiting.' },
          { who: 'vee', line: 'Mother Vee. I run the east side. I like growers who keep their mouth shut.' },
          { who: 'vee', line: 'Static and Moth salt, pressed and stamped. A hundred and twenty Halo tabs.', choice: CH }],
      5: [{ scene: sc('den', 'vee', 'smile'), who: 'vee', line: 'One more. The one nobody can make. Glass Saint.' },
          { who: 'vee', line: 'Halo tabs glazed in Velvet. Sixty of them, grade A. Then we talk about forever.', choice: CH }],
    }[s.stage];
    if (key === 'ask') { const a = s.ask || (s.ask = pickAsk(G)); if (!a) return null; const r = prodR(a[1]), bg = { sam: 'room', rico: 'cafe', kos: 'city', vee: 'den' }[a[0]];
      if (r.flower) { const g = flowerGrade(a[0]); return [{ scene: sc(bg, a[0]), who: a[0], line: r.hint[a[0]] }, { who: a[0], line: `Grow me some cannabis. Cured flower, grade ${g} or better. I pay cash.`, choice: [['Take it', 'yes'], ['Lie low this time', 'skip']] }]; }
      return [{ scene: sc(bg, a[0]), who: a[0], line: `${r.hintS}` }, { who: a[0], line: `I want ${r.name}. ${r.cat}, grade ${r.tier >= 4 ? 'A' : r.tier >= 3 ? 'B' : 'C'}. ${s.known[r.id] ? 'You know how.' : 'I\'ll tell you what goes in it.'}`, choice: [['Take it', 'yes'], ['Lie low this time', 'skip']] }]; }
    return L || null;
  }

  function makeDeal(G, st, k) {
    const s = S(G), amt = Math.round(st.amt * (k || 1)), pay = Math.round(st.pay * (k || 1));
    const d = { id: ++s.done + 1000 * (s.stage + 1), who: st.who, prod: st.prod, name: st.name, amt, unit: st.unit, pay, grade: st.grade, heat: st.heat, due: G.hour + st.days * H, stage: s.stage };
    s.deals.push(d); return d;
  }
  // a conversation finished with a choice
  function answer(G, key, ch) {
    const s = S(G); s.pending = null;
    if (key === 'raid') return raid(G, ch || 'bluff');
    if (key === 'back') { if (ch === 'no') { s.nextH = G.hour + 30 * H; return 'out'; } s.stop = false; s.nextH = G.hour + 2 * H; s.pendKey = null; return 'back'; }
    if (key === 'ask') { const a = s.ask; s.ask = null; if (!a || ch === 'skip') { s.heat = Math.max(0, s.heat - 8); s.nextH = G.hour + 5 * H; return 'skip'; }
      const r = prodR(a[1]);
      if (r.flower) { const big = { sam: 1, rico: 2, kos: 4, vee: 3 }[a[0]] || 1, amt = Math.round(big * (10 + Math.random() * 15) / 5) * 5, g = flowerGrade(a[0]);
        s.deals.push({ id: ++s.done + 9000, who: a[0], prod: 'cured', name: 'Cured flower', amt, unit: 'g', pay: Math.round(amt * r.pf() * (1 + 'CBA'.indexOf(g) * 0.35) * (0.85 + Math.random() * 0.3)), grade: g, heat: 2 + big, due: G.hour + (110 + big * 10) * H, stage: -1, grow: 1 });
        return 'deal'; }
      s.known[r.id] = 1; const k = 0.7 + Math.random() * 0.8, base = r.unit === 'pcs' ? 40 + r.tier * 30 : r.unit === 'mL' ? 250 + r.tier * 120 : 10 + r.tier * 8, amt = Math.round(base * k / 5) * 5 || 5;
      const d = { id: ++s.done + 9000, who: a[0], prod: r.id, name: r.name, amt, unit: r.unit, pay: Math.round(amt * r.pf() * (0.8 + Math.random() * 0.3)), grade: r.tier >= 4 ? 'A' : r.tier >= 3 ? 'B' : 'C', heat: Math.round((3 + r.tier * 3) * (r.heatK || 1)), due: G.hour + (18 + r.tier * 3) * H, stage: -1 };
      s.deals.push(d); return 'deal'; }
    const st = LADDER[s.stage]; if (!st) return null;
    if (ch === 'no') { s.stop = true; s.nextH = G.hour + 25 * H; s.pendKey = 'back'; return 'no'; }
    for (const r of st.reveal) s.known[r] = 1;
    if (ch === 'once') s.stop = true;
    makeDeal(G, st); return 'deal';
  }
  function raid(G, ch) {
    const s = S(G), street = (G.stock || []).filter(it => it.street || isPre(it));
    if (ch === 'dump') { G.stock = (G.stock || []).filter(it => !street.includes(it)); s.heat = Math.max(0, s.heat - 35); return `You flushed ${street.length} lot${street.length === 1 ? '' : 's'}. They found nothing. Heat drops.`; }
    if (ch === 'lawyer') { const fee = Math.min(G.money, Math.round(1500 + G.money * 0.08)); G.money -= fee; s.heat = Math.max(0, s.heat - 25); return `The lawyer cost $${fee}. They left without a search. Heat drops.`; }
    if (Math.random() < 0.55) { s.heat = Math.max(0, s.heat - 12); return 'You kept your cool. They took a look around and left.'; }
    const fine = Math.min(G.money, Math.round(2000 + G.money * 0.15)); G.money -= fine; G.stock = (G.stock || []).filter(it => !street.includes(it)); s.heat = Math.max(0, s.heat - 45); s.deals = [];
    return `They searched the back room. Stock seized, deals off and a $${fine} fine.`;
  }
  const isPre = it => { const r = it.prod && window.PROC && PROC.recipe(it.prod); return !!(r && r.street); };

  /* ---------- delivering ---------- */
  const lotsFor = (G, d) => (G.stock || []).filter(it => (d.prod === 'cured' ? isFlower(it) && it.prod === 'cured' : it.prod === d.prod) && it.q >= GRADEQ[d.grade] - 0.001 && PROC.fresh(G, it) > 0);
  const have = (G, d) => lotsFor(G, d).reduce((a, it) => a + it.g, 0);
  function deliver(G, id) {
    const s = S(G), d = s.deals.find(x => x.id === id); if (!d) return 'That deal is gone.';
    if (have(G, d) < d.amt - 0.01) return `You need ${d.amt} ${d.unit} of ${d.name}, grade ${d.grade} or better.`;
    let need = d.amt, laced = 0, cut = 0, n = 0;
    for (const it of lotsFor(G, d).sort((a, b) => a.q - b.q)) { const t = Math.min(it.g, need); it.g -= t; need -= t; n++; if (it.laced) laced = 1; if (it.cut) cut = Math.max(cut, it.cut); if (need <= 0.01) break; }
    G.stock = G.stock.filter(it => it.g > 0.01);
    let pay = d.pay, msg = '';
    if (laced) { pay = Math.round(pay * 1.25); if (Math.random() < 0.15) { pay = Math.round(pay * 0.5); s.heat += 10; msg = ' Someone had a bad night on the laced batch: half pay, and people are talking.'; } else msg = ' They loved the laced batch: +25%.'; }
    if (cut >= 2 && Math.random() < 0.6) { pay = Math.round(pay * 0.6); msg += ' They noticed it was cut. Paid 40% less.'; }
    G.money += pay; G.earned = (G.earned || 0) + pay; s.dealt = (s.dealt || 0) + pay;
    s.heat = clamp(s.heat + d.heat * (laced ? 1.6 : 1), 0, 100);
    s.deals = s.deals.filter(x => x !== d);
    if (d.stage === s.stage && s.stage < LADDER.length) s.stage++;
    s.nextH = G.hour + (s.stop ? 30 : 2 + Math.floor(Math.random() * 3)) * H; if (s.stop) s.pendKey = 'back';
    SIM.log(G, `Deal done with ${CAST[d.who] ? CAST[d.who].c.name : 'Sam'}: ${d.amt} ${d.unit} of ${d.name} for $${pay}.${msg}`, 'good');
    return { pay, d, msg };
  }
  function decline(G, id) { const s = S(G); s.deals = s.deals.filter(x => x.id !== id); s.stop = true; s.pendKey = 'back'; s.nextH = G.hour + 25 * H; }

  /* ---------- lacing and cutting (stat modifiers) ---------- */
  const lacers = (G, it) => (G.stock || []).filter(x => x !== it && x.g > 0 && (isProd(x, 'caffeine', 'capsaicin', 'menthol') || x.street && x.prod !== it.prod));
  function lace(G, u, u2) {
    const it = (G.stock || []).find(x => x.u === u), ad = (G.stock || []).find(x => x.u === u2); if (!it || !ad || !it.street) return 'Pick a back-room product and something to lace it with.';
    if (it.laced) return 'Already laced.';
    const need = it.g * 0.1; if (ad.g < need) return `You need ${need.toFixed(1)} ${ad.unit} of ${ad.name.split(' · ')[0]}.`;
    ad.g -= need; G.stock = G.stock.filter(x => x.g > 0.01);
    it.laced = ad.name.split(' · ')[0]; it.q = clamp(it.q + 0.08, 0, 1); it.price *= 1.25; it.name = it.name.split(' · ')[0] + ' · laced with ' + it.laced.toLowerCase();
    return null;
  }
  function cut(G, u) {
    const it = (G.stock || []).find(x => x.u === u); if (!it || !it.street) return 'Only back-room products can be cut.';
    const cost = Math.round(it.g * 0.3 * 0.05); if (G.money < cost) return 'Not enough money for filler.';
    G.money -= cost; it.g *= 1.3; it.q = clamp(it.q * 0.78, 0, 1); it.cut = (it.cut || 0) + 1;
    return null;
  }

  /* ---------- experimenting: find hidden combinations ---------- */
  function experiment(G, u1, u2) {
    if (!PROC.owned(G, 'backbench')) return { ok: false, msg: 'You need a back-room mixing bench.' };
    const a = (G.stock || []).find(x => x.u === u1), b = (G.stock || []).find(x => x.u === u2);
    if (!a || !b || a === b) return { ok: false, msg: 'Pick two different things.' };
    const s = S(G), fits = r => r.in2 && (r.in(a) && r.in2.fit(b) || r.in(b) && r.in2.fit(a));
    const hit = RX.filter(r => !r.as && fits(r))[0] || RX.filter(fits)[0];
    for (const it of [a, b]) it.g -= Math.min(it.g, 20, it.g * 0.05);
    G.stock = G.stock.filter(x => x.g > 0.01);
    if (hit) {
      if (s.known[hit.id]) return { ok: true, msg: `You already know this one: ${hit.name}.`, r: hit };
      s.known[hit.id] = 1; return { ok: true, fresh: true, msg: `New combination: ${hit.name}!`, r: hit };
    }
    const half = RX.some(r => r.in2 && (r.in(a) || r.in(b) || r.in2.fit(a) || r.in2.fit(b)));
    const fail = ['It turns into brown sludge.', 'It fizzes, then nothing.', 'It smells like a wet dog.', 'It sets like concrete.'][Math.floor(Math.random() * 4)];
    return { ok: false, msg: fail + (half ? ' One of those felt right, though.' : '') };
  }
  // hint list: what you know and the clues you have heard
  function clues(G) { const s = S(G), f = id => ({ prod: id, tags: [] }); return RX.filter(r => r.pre && !s.known[r.id] && RX.some(P => P.st && s.known[P.id] && (P.in(f(r.id)) || P.in2 && P.in2.fit(f(r.id))))).map(r => [r.name, r.hint, r.id]); }

  /* ---------- v0.95 hints: pay a contact to spell a clue out. Level 1 names the kind of ingredients and the
     machine; level 2 hands you the full combination (it becomes known). Prices rise with the product's tier. */
  const HINT_COST = r => { const t = r.tier || (r.pre ? 1 : 2); return [Math.round(30 + t * 20), Math.round(90 + t * 60)]; };
  const hintLv = (G, id) => ((S(G).hints || {})[id]) || (S(G).known[id] ? 2 : 0);
  function buyHint(G, id) {
    const r = RX.find(x => x.id === id); if (!r) return 'Nobody knows that one.';
    const s = S(G), lv = hintLv(G, id); if (lv >= 2) return 'You already know it.';
    const cost = HINT_COST(r)[lv]; if (G.money < cost) return `You need $${cost} for that.`;
    G.money -= cost; G.spent = (G.spent || 0) + cost; s.hints = s.hints || {}; s.hints[id] = lv + 1;
    if (lv + 1 >= 2) s.known[id] = 1;
    return null;
  }
  // what goes into a recipe, in plain words: the first input, the second input and the machine
  function parts(r) { return { a: r.inLabel || null, b: r.in2 ? r.in2.label : null, eq: r.eq.map(g => (PROC.eq(g[0]) || { name: g[0] }).name) }; }

  /* ---------- hourly tick ---------- */
  function tick(G) {
    if (!on(G) || G.outdoor || G.nurs || (G.story && G.story.ch !== 'own')) return;
    const s = S(G);
    if (G.hour % H === 0) {
      s.heat = Math.max(0, s.heat - (s.deals.length ? 1 : 2));
      for (const d of s.deals.slice()) if (G.hour >= d.due) { s.deals = s.deals.filter(x => x !== d); s.heat = Math.max(0, s.heat - 4); SIM.log(G, `${CAST[d.who] ? CAST[d.who].c.name : 'Sam'} stopped waiting for the ${d.name}.`, 'warn'); if (d.stage === s.stage) { s.stop = true; s.pendKey = 'back'; s.nextH = G.hour + 20 * H; } }
      if (!s.pending && s.heat >= 50 && Math.random() < (s.heat - 40) / 220) s.pending = 'raid';
    }
    if (s.pending || s.deals.length) return;
    if (s.nextH == null) { // the first ask comes once you have grown something and a few days have passed
      if ((G.harvests || []).length && G.hour > 6 * H) s.nextH = G.hour + 2 * H; return;
    }
    if (G.hour < s.nextH || G.hour % H !== 19) return;
    if (s.stop) { if (s.pendKey === 'back') s.pending = 'back'; return; }
    s.pending = s.stage < LADDER.length && !(s.stage >= 2 && Math.random() < 0.4) ? 'stage' : 'ask';
  }

  // a dim back-room lounge for the east-side bosses: velvet booths, a neon sign, smoke
  function den(P, o) {
    let s = `<defs><radialGradient id="${P}dl" cx=".5" cy=".3" r=".7"><stop offset="0" stop-color="#3a1030"/><stop offset="1" stop-color="#08040a"/></radialGradient><filter id="${P}dg"><feGaussianBlur stdDeviation="3"/></filter></defs><rect width="400" height="240" fill="url(#${P}dl)"/>`;
    for (let i = 0; i < 9; i++) s += `<rect x="${i * 46 - 6}" y="0" width="2" height="170" fill="#ffffff" opacity=".04"/>`;
    s += `<g filter="url(#${P}dg)"><text x="200" y="62" text-anchor="middle" font-family="Chakra Petch,sans-serif" font-weight="700" font-size="26" letter-spacing="6" fill="#ff3dd0">EAST SIDE</text></g><text x="200" y="62" text-anchor="middle" font-family="Chakra Petch,sans-serif" font-weight="700" font-size="26" letter-spacing="6" fill="#ffd6f4">EAST SIDE</text>`;
    s += `<path d="M0 170h400v70H0z" fill="#12070e"/><path d="M10 168q0-40 40-40h300q40 0 40 40v30H10z" fill="#5a1020" stroke="#14060c" stroke-width="2"/>`;
    for (let i = 0; i < 7; i++) s += `<path d="M${40 + i * 50} 132v56" stroke="#3a0814" stroke-width="2"/>`;
    s += `<ellipse cx="200" cy="214" rx="90" ry="12" fill="#1d0c14"/><rect x="186" y="196" width="28" height="18" fill="#c99a3a" opacity=".7"/><circle cx="160" cy="205" r="5" fill="#ffd23d" opacity=".8"/>`;
    s += `<g opacity=".18" fill="#ffffff" filter="url(#${P}dg)"><ellipse cx="120" cy="110" rx="60" ry="14"/><ellipse cx="290" cy="96" rx="70" ry="12"/></g>`;
    return s;
  }
  // wire into the processing module and mini-games
  function install() {
    if (!window.PROC) return;
    for (const e of EQX) if (!PROC.eq(e.id)) PROC.EQ.push(e);
    for (const r of RX) if (!PROC.recipe(r.id)) PROC.R.push(r);
    if (window.MINI) Object.assign(MINI.GAMES, GAMES);
    if (window.CINE) for (const k in CAST) CINE.CAST[k] = CAST[k].c;
    if (window.COMIC) { for (const k in CAST) COMIC.LOOK[k] = CAST[k].l; if (COMIC.BG && !COMIC.BG.den) COMIC.BG.den = den; }
  }
  install();
  window.STREET = { HINT_COST, hintLv, buyHint, parts, TASTE, pickAsk, LADDER, RX, CAST, S, on, visible, known, hidden, talk, answer, deliver, decline, have, lacers, lace, cut, experiment, clues, tick, install, isPre, GRADEQ };
})();

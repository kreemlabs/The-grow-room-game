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
  function cannaPheno(S, r) {
    const txt = (S.name + ' ' + (S.notes || []).join(' ') + ' ' + (S.traits ? S.traits.type : '')).toLowerCase();
    const weighted = TERP.map(t => Object.assign({}, t, { w: t.words.test(txt) ? 8 : 0.7 }));
    const a = pick(weighted, r(1)), b = pick(weighted.filter(t => t.k !== a.k), r(2));
    const ty = (S.traits && S.traits.type) || 'Hybrid';
    const lean = pick([{ k: 'i', name: 'broad-leaf, squat (indica-leaning)', w: /Indica/.test(ty) ? 6 : 2 }, { k: 'b', name: 'balanced', w: 4 }, { k: 's', name: 'narrow-leaf, tall (sativa-leaning)', w: /Sativa/.test(ty) ? 6 : 2 }], r(3));
    const purpleBias = /purple|grape|blue|gsc|cookies|punch|granddaddy/i.test(S.name) ? 0.65 : 0.12;
    const colour = r(4) < purpleBias ? 'purple' : r(5) < 0.25 ? 'lime' : r(6) < 0.35 ? 'frosty' : 'green';
    const dens = pick([{ k: 'dense', name: 'rock-hard, dense', w: lean.k === 'i' ? 5 : 2 }, { k: 'medium', name: 'medium', w: 4 }, { k: 'airy', name: 'airy and foxtailing', w: lean.k === 's' ? 4 : 1 }], r(7));
    const keeper = a.w > 1 && r(8) < 0.2; // a standout plant
    return {
      name: `${a.name} pheno`, aroma: [a, b], lean: lean.k, leanTxt: lean.name, colour, density: dens.k, densTxt: dens.name,
      leafW: lean.k === 'i' ? 1.2 : lean.k === 's' ? 0.75 : 1, stretch: lean.k === 's' ? 1.15 : lean.k === 'i' ? 0.88 : 1,
      yieldMul: (dens.k === 'dense' ? 1.04 : dens.k === 'airy' ? 0.94 : 1) * (keeper ? 1.08 : 1) * (0.94 + r(9) * 0.1), keeper,
      traits: [`Aroma: ${a.note}, with a background of ${b.note}`, `Structure: ${lean.name}`, `Bud colour: ${colour === 'purple' ? 'purple-capable (anthocyanins show with cool nights late in flower)' : colour === 'lime' ? 'bright lime green' : colour === 'frosty' ? 'heavy white trichome frost' : 'deep green'}`, `Buds: ${dens.name}`].concat(keeper ? ['A standout "keeper": vigorous, heavy and loud'] : [])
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
    const out = []; let sh = 0; for (const ch of S.id) sh = (sh * 31 + ch.charCodeAt(0)) % 100003;
    MUT.forEach((m, i) => { if (m.who(S) && mr(p, i + sh * 13) < m.p * (S.category === 'Cannabis' ? 1.5 : 1)) out.push(m.k); });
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
    if (S.category === 'Cannabis') return { drift: /^hemp/.test(S.id) ? 'moderate' : 'high', why: /^hemp/.test(S.id) ? 'Hemp seed is open-pollinated, so plants differ in aroma and structure.' : 'Cannabis seed is a mix of its parents\' genes. Sisters from one packet can differ in aroma (terpenes and sulfur compounds), leaf shape, height, colour and bud density. Growers "pheno hunt" to find a keeper, then clone it.', canna: true };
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
  const PISTIL = { orange: [214, 104, 34], rust: [168, 64, 30], pink: [222, 120, 140], cream: [236, 214, 170], amber: [200, 130, 52] };
  const SHAPES3 = { tree: 'Christmas-tree', candle: 'candelabra (strong side branches racing the top)', bush: 'bushy and even', lanky: 'lanky with long gaps between nodes', spread: 'wide and open' };
  function rollForm(p, S, drift) {
    const sd = Math.floor(p.ph.seed * 4294967295) | 0, g = k => hash(sd, k * 7 + 3);
    const amt = { none: 0.4, low: 0.6, moderate: 0.85, high: 1 }[drift] || 0.7;
    const bell = (k, a, b) => { const m = (a + b) / 2, v = ((g(k) + g(k + 50) + g(k + 90)) / 3 - 0.5) * 2; return m + v * (b - a) / 2 * amt * 1.5; };
    const canna = S.category === 'Cannabis', M = S.morph || {}, lean = p.ph.lean || 'b';
    const shape = pick([{ k: 'tree', w: 4 }, { k: 'candle', w: lean === 's' ? 3 : 1.5 }, { k: 'bush', w: lean === 'i' ? 4 : 2 }, { k: 'lanky', w: lean === 's' ? 3 : 1 }, { k: 'spread', w: 2 }], g(1)).k;
    const f = {
      shape, inter: bell(2, 0.72, 1.35) * (shape === 'lanky' ? 1.15 : shape === 'bush' ? 0.9 : 1),
      brLen: bell(3, 0.72, 1.32), brAng: bell(4, 0.72, 1.3), skip: g(5) < 0.45 ? g(6) * 0.3 * amt : 0,
      tilt: Math.abs(bell(7, -0.1, 0.1)), tiltAz: g(8) * 6.283, asym: Math.abs(bell(9, -0.35, 0.35)), asymAz: g(10) * 6.283,
      spread: bell(11, 0.8, 1.2), pet: bell(12, 0.75, 1.3), droop: bell(13, -0.18, 0.18), size: bell(14, 0.84, 1.18),
      leafMax: canna ? pick([{ k: 7, w: 2 }, { k: 9, w: 5 }, { k: 11, w: lean === 's' ? 3 : 1.5 }, { k: 13, w: 0.6 }], g(15)).k : 0,
      serr: bell(16, 0.6, 1.4), twist: bell(17, -0.25, 0.25),
    };
    if (canna && /^cannabis/.test(S.id) && !/hops/.test(S.id)) {
      const dens = p.ph.density || 'medium';
      const type = pick([
        { k: 'spear', w: 3 + (lean === 's' ? 2 : 0) }, { k: 'chunky', w: lean === 'i' ? 4 : 1.5 }, { k: 'golf', w: lean === 'i' ? 2.5 : 1.2 },
        { k: 'tower', w: 3 }, { k: 'popcorn', w: dens === 'airy' ? 2 : 0.6 }, { k: 'fox', w: lean === 's' ? 3 : dens === 'airy' ? 2 : 0.4 }], g(20)).k;
      const pc = pick([{ k: 'orange', w: 5 }, { k: 'rust', w: 2.5 }, { k: 'amber', w: 2 }, { k: 'pink', w: 0.8 }, { k: 'cream', w: p.ph.colour === 'lime' ? 3 : 0.6 }], g(21)).k;
      f.bud = {
        type, typeTxt: BUDS[type].name, len: BUDS[type].len * bell(22, 0.85, 1.18), wid: BUDS[type].wid * bell(23, 0.85, 1.18), gap: BUDS[type].gap * bell(24, 0.85, 1.18),
        calyx: bell(25, 0.75, 1.35) * (dens === 'dense' ? 1.05 : 1), tight: bell(26, 0.7, 1.25) * (dens === 'dense' ? 1.15 : dens === 'airy' ? 0.8 : 1),
        l2c: bell(27, 0.45, 1.6), pist: bell(28, 0.6, 1.5), pistCol: pc, pistRGB: PISTIL[pc], frost: bell(29, 0.65, 1.45) * (p.ph.colour === 'frosty' ? 1.3 : 1),
        fox: type === 'fox' ? 0.45 + g(30) * 0.35 : dens === 'airy' ? g(31) * 0.3 : g(32) * 0.12, swell: bell(33, 0.85, 1.2),
      };
    }
    if (S.lifecycle === 'fruiting' && M.fruit) f.fruit = { spread: bell(40, 0.12, 0.42), irreg: clamp(bell(41, 0, 1), 0, 1), truss: bell(42, 0.75, 1.3), curl: bell(43, 0, 1), lean: bell(44, -0.4, 0.4), ripen: bell(45, 0.6, 1.4) };
    if (M.leaf === 'rosette') f.leafy = { frill: clamp(bell(50, 0.2, 1) + (/lollo|frill|oak|curl|frisee|endive|salad_bowl/i.test(S.id) ? 0.6 : 0), 0, 1.4), tight: bell(51, 0.6, 1.3), red: bell(52, 0.7, 1.3) };
    return f;
  }
  function assign(p, S) {
    if (p.seed == null) p.seed = Math.random();
    const r = k => hash(Math.floor(p.seed * 4294967295) | 0, k * 17 + 11);
    const pr = profile(S);
    if (pr.canna) { p.ph = Object.assign({ drift: pr.drift, seed: p.seed }, cannaPheno(S, r)); p.ph.aroma = p.ph.aroma.map(a => a.k); p.ph.mut = rollMut(p, S, r); p.ph.form = rollForm(p, S, pr.drift); return p.ph; }
    const [name, , fx] = pick(pr.list.map(x => Object.assign([x[0], x[1], x[2]], { w: x[1] })), r(1));
    p.ph = { drift: pr.drift, name, leafW: fx.leafW || 1, tint: fx.tint || null, petal: fx.petal || null, fruitCol: fx.fruitCol || null, yieldMul: (fx.yieldMul || 1) * (pr.drift === 'none' ? 1 : 0.95 + r(2) * 0.1), heat: fx.heat || 1, smell: fx.aroma || null, mut: rollMut(p, S, r), seed: p.seed };
    p.ph.form = rollForm(p, S, pr.drift);
    return p.ph;
  }
  const ensure = (p, S) => { if (!p.ph) return assign(p, S); if (!p.ph.form) { if (p.ph.seed == null) p.ph.seed = p.seed = Math.random(); p.ph.form = rollForm(p, S, p.ph.drift); } return p.ph; };

  /* ---------- what you notice ---------- */
  function aromaText(p, S, G) {
    const ph = ensure(p, S), t = S.yield.part === 'flower' && p.stage === 'flower' ? p.stageH / (S.photo.flowerDays * 24) : 0;
    if (ph.aroma && S.category === 'Cannabis') {
      const [a, b] = ph.aroma.map(k => TERP.find(x => x.k === k));
      if (p.stage === 'seedling') return 'Barely any smell yet; a faint green, grassy note when you brush the leaves.';
      if (p.stage === 'veg') return `Rub a stem: ${a.rub}. The leaves smell green and herbal; the real aroma builds in flower.`;
      if (p.stage === 'stretch') return `The first resin is forming. A gentle squeeze of a top gives a hint of ${a.note}.`;
      const loud = t < 0.4 ? 'faint' : t < 0.7 ? 'clear' : t < 1 ? 'loud' : 'very loud, filling the tent';
      return `${loud[0].toUpperCase() + loud.slice(1)}: ${a.note}, with ${b.note} underneath. Chemistry: mostly ${a.chem}.${G && G.C && !G.C.co2 && t > 0.7 ? ' A carbon filter is doing real work now.' : ''}`;
    }
    if (/^cannabis_photo_hops/.test(S.id)) return p.stage === 'flower' ? (/cascade/.test(S.id) ? 'Cones smell of grapefruit and flowers (myrcene, linalool, geraniol); sticky yellow lupulin inside.' : 'Cones smell herbal, spicy and earthy (humulene, farnesene).') : 'Leaves smell faintly green and bitter.';
    const sm = ph.smell;
    if (S.category === 'Tomatoes') return `Brush the stems: the sharp, green "tomato vine" smell (2-isobutylthiazole) is strong.${p.stage === 'fruit' ? ` Ripe fruit: ${sm || 'sweet-tart'}.` : ''}`;
    if (S.category === 'Peppers') return `Leaves smell faintly green.${p.stage === 'fruit' ? ` Cut a ripe pod: ${sm || 'grassy'}${ph.heat > 1.2 ? '; even the fumes catch your throat' : ph.heat < 0.7 ? '; surprisingly mild' : ''}.` : ''}`;
    if (sm) return `Crush a leaf or flower: ${sm}.`;
    if (S.category === 'Leafy greens') return p.stage === 'bolt' || p.stage === 'flower' ? 'Sap is milky and bitter now that it is bolting.' : 'Clean and green; leaves snap crisply.';
    if (S.category === 'Microgreens') return /radish|mustard|arugula/.test(S.id) ? 'Peppery mustard-oil bite (glucosinolates).' : 'Fresh, sweet and green.';
    if (S.category === 'Roots & tubers') return /garlic|onion/.test(S.id) ? 'Sulfurous allium sting when a leaf is crushed.' : /ginger|turmeric/.test(S.id) ? 'Leaves smell faintly of ginger; the rhizome is where the aroma is.' : 'Earthy, green tops.';
    return 'A faint green, earthy smell.';
  }
  function moisture(p) {
    const wf = p.rz.water / p.rz.cap;
    if (p.mk === 'hydro') return wf < 0.3 ? 'The reservoir is low; roots near the top are exposed.' : `Roots are ${p.rootRot > 1 ? 'brown and slimy' : 'white and fuzzy'} in the water.`;
    const m = p.mk === 'coco' ? 'coco' : 'soil';
    return wf < 0.15 ? `Bone dry: the ${m} has pulled away from the pot edge and the pot feels feather-light.` : wf < 0.3 ? `Dry two knuckles down; the pot is light. Water soon.` : wf < 0.6 ? `Moist below the surface, like a wrung-out sponge. Pot has some weight.` : wf < 0.85 ? `Wet and cool to the touch; the pot is heavy.` : `Soggy: water beads up when squeezed${p.wetH > 40 ? ', and it smells sour' : ''}.`;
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
    return S.morph && S.morph.leaf === 'ovate' ? 'Glossy, firm and cool: well-watered and healthy.' : 'Firm, upright and springy: healthy turgor.';
  }
  function density(p, S) {
    const ph = ensure(p, S);
    if (S.yield.part === 'flower' && p.stage === 'flower') {
      const t = p.stageH / (S.photo.flowerDays * 24), d = ph.density || 'medium';
      if (t < 0.3) return 'Small clusters of white hairs; nothing to squeeze yet.';
      const firm = d === 'dense' ? 'rock-hard and tight' : d === 'airy' ? 'loose, with foxtails stacking on the tips' : 'firm with a little give';
      const sticky = t > 0.6 ? ' Sticky resin coats your fingers.' : '';
      const purple = ph.colour === 'purple' && t > 0.6 ? ' Sugar leaves and calyxes are turning purple.' : '';
      return `Buds feel ${firm}.${sticky}${purple}${p.mold > 1 ? ' Some inner buds feel damp: check for grey mould.' : ''}`;
    }
    if (p.stage === 'fruit') { const r = p.ripe || 0; return r < 0.5 ? 'Fruit is hard and unripe.' : r < 0.9 ? 'Fruit is starting to colour and soften.' : r <= 1.1 ? 'Fruit is ripe: full colour, gives slightly when pressed.' : 'Overripe: soft, some splitting.'; }
    if (S.yield.part === 'leaf' || S.lifecycle === 'head') return p.tipburn > 0.2 ? 'Inner leaves have brown, papery edges (tipburn).' : 'Leaves are crisp and full.';
    return 'Stems are firm.';
  }
  function stem(p) {
    const t = p.train || {};
    if (t.supercrop) return 'A hard knuckle has formed where you bent the stem; it is thicker and stronger than before.';
    if (p.stage === 'flower' && p.yieldMass > 60 && !t.staked) return 'Branches bow under the weight; staking would help.';
    return p.biomass > 30 ? 'Thick, woody main stem.' : 'Green, flexible stem.';
  }
  function senses(p, S, G) {
    const ms = (ensure(p, S).mut || []).map(mutOf).filter(Boolean);
    return (ms.length ? [['Unusual', ms.map(m => m.seen).join(' ')]] : []).concat([['Smell', aromaText(p, S, G)], ['Soil and roots', moisture(p)], ['Leaves', leafFeel(p, S)], [S.yield.part === 'flower' ? 'Buds' : S.lifecycle === 'fruiting' ? 'Fruit' : 'Growth', density(p, S)], ['Stem', stem(p)]]);
  }
  function card(p, S) {
    const ph = ensure(p, S), pr = profile(S);
    const traits = ph.traits || [ph.smell ? `Aroma: ${ph.smell}` : null, ph.petal ? 'Flower colour differs from the usual' : null, ph.fruitCol ? 'Fruit colour differs from the usual' : null, ph.heat && ph.heat !== 1 ? `Heat: ${ph.heat > 1 ? 'hotter' : 'milder'} than typical` : null, ph.yieldMul > 1.05 ? 'Vigorous, above-average yield' : ph.yieldMul < 0.9 ? 'Weaker than average' : null].filter(Boolean);
    const muts = (ph.mut || []).map(mutOf).filter(Boolean);
    const f = ph.form, extra = [];
    if (f && !(S.morph && (S.morph.phyllo === 'tray' || S.morph.leaf === 'cactus'))) {
      if (!(S.morph && S.morph.phyllo === 'rosette')) extra.push(`Growth habit: ${SHAPES3[f.shape]}${f.inter > 1.15 ? ', stretchy' : f.inter < 0.85 ? ', tight nodes' : ''}${f.asym > 0.25 ? ', leans to one side' : ''}`);
      if (f.leafMax) extra.push(`Fan leaves: up to ${f.leafMax} leaflets`);
      if (f.bud) extra.push(`Bud structure: ${f.bud.typeTxt}, ${f.bud.calyx > 1.12 ? 'big swollen calyxes' : f.bud.calyx < 0.88 ? 'small tight calyxes' : 'medium calyxes'}, ${f.bud.l2c > 1.2 ? 'leafy (more trimming)' : f.bud.l2c < 0.7 ? 'low leaf-to-calyx (easy trim)' : 'average leaf-to-calyx'}, ${f.bud.pistCol} pistils when ripe${f.bud.fox > 0.4 ? ', foxtails by nature' : ''}`);
      if (f.fruit) extra.push(`Fruit: ${f.fruit.spread > 0.3 ? 'very uneven sizes' : f.fruit.spread < 0.18 ? 'even sizes' : 'mixed sizes'}${f.fruit.irreg > 0.6 ? ', irregular shapes' : ''}`);
      if (f.leafy) extra.push(`Leaves: ${f.leafy.frill > 0.9 ? 'deeply frilled' : f.leafy.frill > 0.5 ? 'wavy' : 'smooth'}, ${f.leafy.tight > 1.1 ? 'tight head' : f.leafy.tight < 0.85 ? 'loose and open' : 'semi-open'}`);
    }
    return { name: ph.name, drift: pr.drift, why: pr.why, traits: traits.concat(extra), muts };
  }
  /* ---------- hidden traits: the things that make one plant different from its siblings ----------
     vigour (shows in the first weeks), root strength (shows when you pot up), mould resistance, resin and
     terpene loudness (flower crops), potency (cannabis). Rolled from the plant's own seed, so old saves get them too. */
  const AMP = { none: 0, low: 0.35, moderate: 0.65, high: 1 };
  function hidden(p, S) {
    const ph = ensure(p, S); if (ph.hid) return ph.hid;
    const pr = profile(S), canna = !!pr.canna, a = canna ? 1 : AMP[pr.drift] || 0;
    const r = k => hash(Math.floor((p.seed || 0.5) * 4294967295) | 0, 900 + k * 13);
    const vig = +(1 + (r(1) - 0.5) * 0.26 * a).toFixed(3);
    const root = +(1 + (r(2) - 0.5) * 0.7 * Math.max(a, 0.4)).toFixed(3);
    const mould = +(1 + (r(3) - 0.5) * 0.9 * Math.max(a, 0.3)).toFixed(3);
    const flower = S.yield && S.yield.part === 'flower';
    let resin = null, terp = null, pot = null;
    if (flower) {
      const rr = Math.min(0.999, r(4) * (ph.colour === 'frosty' ? 0.55 : 1) + (ph.colour === 'frosty' ? 0.45 : 0) + (ph.keeper ? 0.15 : 0));
      resin = rr < 0.2 ? 0 : rr < 0.62 ? 1 : rr < 0.9 ? 2 : 3;
      terp = r(5) < 0.25 ? 0 : r(5) < 0.75 ? 1 : 2;
      if (canna && S.traits && S.traits.thc != null) { const m = 0.88 + resin * 0.05 + (r(6) - 0.5) * 0.08; pot = { thc: +(S.traits.thc * m).toFixed(1), cbd: S.traits.cbd != null ? +(S.traits.cbd * (0.9 + r(7) * 0.2)).toFixed(1) : null }; }
    }
    return (ph.hid = { vig, root, mould, resin, terp, pot, qMul: resin == null ? 1 : [0.95, 1, 1.04, 1.08][resin] * (terp == null ? 1 : [0.98, 1, 1.03][terp]) });
  }
  const RESIN = ['Light resin: thin frost, sugar leaves stay green', 'Average resin', 'Heavy resin: frosted sugar leaves, sticky to the touch', 'Greasy resin: buds look wet with trichomes, scissors gum up fast'];
  const TERPW = ['Mild nose: quiet, easy to keep discreet', 'Typical nose', 'Loud nose: fills the room, needs a good carbon filter'];
  /* each trait with when you can see it on the plant: seen now, or a likely read from the seed until that stage */
  function hiddenList(p, S) {
    const h = hidden(p, S), pr = profile(S), out = [], st = p.stage, early = st === 'seedling';
    const inFl = st === 'flower' || st === 'fruit' || st === 'ripening', late = inFl && p.stageH > 24 * 21;
    const lvl = (v, lo, hi, a, b, c) => v < lo ? a : v > hi ? c : b;
    if (pr.drift !== 'none' || pr.canna) {
      out.push({ k: 'Vigour', v: lvl(h.vig, 0.96, 1.04, 'slower than its siblings', 'average growth rate', 'fast grower, outpaces its siblings'), seen: !early, when: 'shows from the first true leaves', tone: h.vig > 1.04 ? 'good' : h.vig < 0.96 ? 'warn' : '' });
      out.push({ k: 'Roots', v: lvl(h.root, 0.88, 1.12, 'sensitive roots: potting up sets it back longer', 'average roots', 'strong roots: shrugs off potting up'), seen: !!p.potUps, when: 'shows when you pot it up', tone: h.root > 1.12 ? 'good' : h.root < 0.88 ? 'warn' : '' });
      out.push({ k: 'Mould resistance', v: lvl(h.mould, 0.9, 1.1, 'tough: resists bud rot and mildew', 'average', 'prone to mould: keep humidity low late in flower'), seen: late || (p.mold || 0) > 0.5, when: 'shows in late flower or a humid spell', tone: h.mould < 0.9 ? 'good' : h.mould > 1.1 ? 'warn' : '' });
    }
    if (h.resin != null) out.push({ k: 'Resin', v: RESIN[h.resin], seen: late, when: 'frost shows from week 3 of flower', tone: h.resin >= 2 ? 'good' : h.resin === 0 ? 'warn' : '' });
    if (h.terp != null) out.push({ k: 'Aroma strength', v: TERPW[h.terp], seen: inFl || st === 'stretch', when: 'shows once flowers form', tone: '' });
    if (h.pot) out.push({ k: 'Potency', v: `THC about ${h.pot.thc}%${h.pot.cbd ? ` · CBD about ${h.pot.cbd}%` : ''}`, seen: late, when: 'a good estimate once the resin is up', tone: '' });
    return out;
  }
  const mulOf = (p, key) => (p.ph && p.ph.mut || []).reduce((a, k) => { const m = mutOf(k); return a * (m && m[key] || 1); }, 1);
  window.PHENO = { hidden, hiddenList, BUDS, SHAPES3, rollForm, profile, assign, ensure, senses, aromaText, card, TERP, MUT, mutOf, daily, mulOf };
})();

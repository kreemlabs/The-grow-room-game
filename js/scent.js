/* v0.94 scent and flavour vocabulary.
 * Every plant gets a layered profile built from its aroma genes (cannabis: the two TERP families from
 * pheno.js / genes.js, plus a hidden third accent) and its own seed, so sisters from one packet never read
 * alike. Layers follow how growers and tasters describe flower and produce:
 *   nose (jar / whole fruit) -> break (grind, crush or cut) -> inhale / first taste -> exhale / mid palate -> finish, plus mouthfeel.
 * Words are everyday smells and foods only (no brand names). Chemistry names are real compounds.
 * SCENT.of(p, S) gives the profile; SCENT.view(prof, t) trims it to what shows at flower progress t. */
(function () {
  const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) ^ 0x5bd1e995; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const L = (s, sep) => s.split(sep || ',').map(x => x.trim()).filter(Boolean);
  const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;

  /* ---------- cannabis: ten aroma families, each with a nose list, a taste list and finishes ---------- */
  const FAM = {
    fruit: {
      n: L('ripe mango, crushed blueberries, wild strawberry, grape skins, passion fruit, guava, lychee, papaya, pineapple chunks, cherry syrup, raspberry jam, blackcurrant, watermelon rind, peach fuzz, honeydew, red apple, pear drops, dried apricot, ripe fig, plum skin, pomegranate, sour cherry, kiwi, cranberry, boysenberry, candied mango, berry compote, fruit punch, fruit leather, overripe banana, nectarine, gooseberry, mulberry, red grape, tamarind, persimmon'),
      t: L('berry jam, grape juice, juicy mango, sweet cherry, fruit chews, tropical juice, stewed plum, strawberry candy, blueberry muffin, fruit gums, peach nectar, sour candy, red berry, pineapple juice, grape soda, fruit syrup'),
      f: L('jammy aftertaste; sweet fruit on the lips; long, sweet finish; tart fruit finish; juicy, mouth-watering finish', ';'),
      tp: [['myrcene', 5], ['ocimene', 3], ['linalool', 1.5], ['nerolidol', 1]] },
    citrus: {
      n: L('lemon peel, Meyer lemon, lime zest, pink grapefruit, blood orange, tangerine, clementine, yuzu, bergamot, kumquat, sweet orange oil, lemon sherbet, candied peel, grapefruit pith, lime leaf, citron, pomelo, lemon curd, orange marmalade, lime cordial, sour lemon drops, satsuma, calamansi, mandarin, lemon verbena, orange zest, lemonade'),
      t: L('lemon sherbet, sour lemon, orange juice, grapefruit, lime, tangerine, marmalade, lemon drops, citrus soda, lemon curd, zesty peel, sweet orange'),
      f: L('zesty, mouth-watering finish; sour pucker; clean citrus finish; bitter peel finish; bright, fizzy finish', ';'),
      tp: [['limonene', 7], ['valencene', 1.5], ['terpinene', 1], ['ocimene', 1]] },
    gas: {
      n: L('diesel, jet fuel, petrol forecourt, burnt rubber, tyre shop, sour fuel, solvent, fresh tarmac, gun oil, motor oil, lighter fluid, struck match, kerosene, rubber cement, permanent marker, varnish, industrial glue, metal shavings, creosote, paint thinner, two-stroke exhaust, hot brake pads, nail polish, propane'),
      t: L('diesel, sour fuel, chemical, rubbery, solvent, petrol fumes, tar, oily fuel, struck match, metallic'),
      f: L('fuel on the back of the throat; lingering chemical bite; rubbery finish; heavy diesel coating; numbing, metallic finish', ';'),
      tp: [['beta-caryophyllene', 5], ['humulene', 2], ['myrcene', 2], ['limonene', 1]], vsc: 1 },
    pine: {
      n: L('pine needles, fir sap, cedar chest, juniper berry, spruce tips, fresh-cut lumber, sawdust, cypress, pine resin, turpentine, forest floor, eucalyptus, bay leaf, rosemary sprig, birch bark, cedar shavings, Christmas tree, mountain air, green hops, camphor, larch, pine nut'),
      t: L('pine resin, woody, cedar, sap, juniper, eucalyptus, fresh pine, sharp wood, menthol pine, green hops'),
      f: L('cooling pine finish; dry, woody finish; resin that sticks to the palate; clean, crisp finish; menthol-cool aftertaste', ';'),
      tp: [['alpha-pinene', 5], ['beta-pinene', 2.5], ['myrcene', 1.5], ['borneol', 0.8], ['eucalyptol', 0.7]] },
    earth: {
      n: L('damp soil, forest loam, wet stone, petrichor, old hashish, sandalwood, cedar incense, leather, tobacco leaf, dark cocoa, espresso, mushroom, truffle, moss, peat, oak barrel, black tea, root beer, wet bark, musk, cellar, clay, hay bale, walnut skin, molasses, dried leaves'),
      t: L('hash, earthy, cocoa, coffee, woody, leather, black tea, nutty, dark chocolate, musky, tobacco, malt'),
      f: L('deep, hashy finish; dry cocoa finish; long woody finish; damp, musky aftertaste; smooth, earthy finish', ';'),
      tp: [['myrcene', 5], ['humulene', 2.5], ['beta-caryophyllene', 2], ['guaiol', 0.8], ['bisabolol', 0.6]] },
    spice: {
      n: L('black pepper, clove, cinnamon bark, star anise, cardamom, nutmeg, pink peppercorn, allspice, ginger root, fennel seed, cumin, Sichuan pepper, chai, cracked coriander, smoked paprika, mace, liquorice root, hot cinnamon, sumac, white pepper, curry leaf'),
      t: L('peppery, clove, cinnamon, anise, chai spice, ginger, hot pepper, warm spice, liquorice, nutmeg'),
      f: L('peppery tickle in the throat; warm clove finish; spicy tingle on the tongue; dry, peppery finish; warming finish', ';'),
      tp: [['beta-caryophyllene', 7], ['humulene', 2.5], ['farnesene', 0.8]] },
    floral: {
      n: L('lavender, violet, rose petal, jasmine, geranium, lilac, orange blossom, honeysuckle, elderflower, chamomile, iris, hibiscus, gardenia, magnolia, sweet pea, neroli, heather honey, lily, peony, freesia, cherry blossom, wisteria, lily of the valley'),
      t: L('floral, lavender, rose, violet sweets, honey, perfumed, jasmine tea, elderflower, hibiscus, soft and soapy'),
      f: L('perfumed finish; soft floral aftertaste; soapy-floral finish; honeyed finish; light, lingering finish', ';'),
      tp: [['linalool', 6], ['geraniol', 1.5], ['nerolidol', 1.5], ['bisabolol', 1]] },
    haze: {
      n: L('incense smoke, sharp herbs, tea tree, green apple skin, fresh basil, lemongrass, sage smudge, juniper, cut grass, temple incense, spiced citrus, cardamom pod, rosemary, minty herbs, thyme, dry hay, wildflower meadow, vetiver, anise, sweet fennel, green tea leaves'),
      t: L('herbal, incense, sharp citrus, tea tree, anise, green apple, spiced, sweet herbs, fresh hay, minty'),
      f: L('sharp herbal finish; incense on the breath long after; clean, heady finish; dry herbal finish; cooling, minty finish', ';'),
      tp: [['terpinolene', 6], ['ocimene', 2], ['alpha-pinene', 1.2], ['fenchol', 0.8]] },
    skunk: {
      n: L('skunk spray, sharp cheese, blue cheese, locker room, garlic, onion skin, sour milk, fermented funk, cheddar rind, parmesan, scallion, wild garlic, burnt coffee, body musk, fox den, sulfur, stale beer, compost heap, durian, ammonia, pickled onion'),
      t: L('skunky, cheesy, garlic, savoury, sour funk, onion, sharp, musky, umami, pungent'),
      f: L('sour funk that lingers; savoury, cheesy aftertaste; pungent finish that clings; garlicky breath', ';'),
      tp: [['myrcene', 4], ['beta-caryophyllene', 3], ['humulene', 1.5]], vsc: 1 },
    dessert: {
      n: L('vanilla bean, cookie dough, buttercream, caramel, toffee, birthday cake, frosting, fresh bread, pastry, waffle cone, brown sugar, marshmallow, gelato, sweet cream, butterscotch, honey, maple syrup, shortbread, custard, cake batter, cinnamon sugar, milk chocolate, nougat, burnt sugar, sugar cookie, cinnamon roll, malted milk'),
      t: L('vanilla, sweet cream, cookie, caramel, cake, toffee, buttery, sugary, dough, ice cream, fudge, honey'),
      f: L('creamy, buttery finish; vanilla on the lips; sweet, doughy finish; caramel aftertaste; smooth, sugary finish', ';'),
      tp: [['beta-caryophyllene', 4], ['limonene', 3], ['linalool', 2], ['humulene', 1]] },
  };
  // signature blends: what the two leading families read like together
  const BLEND = {
    'citrus|dessert': L('lemon meringue, orange and cream lolly, key lime pie, lemon drizzle cake'),
    'citrus|earth': L('orange peel on wet bark, lemon tea, bergamot and leather'),
    'citrus|floral': L('orange-blossom honey, lemon and lavender soap, neroli water'),
    'citrus|fruit': L('tropical punch, mango-lime sorbet, fruit cocktail, citrus fruit salad'),
    'citrus|gas': L('sour lemon diesel, citrus solvent, lemon-scented fuel'),
    'citrus|haze': L('lemon incense, zesty haze, citrus and tea tree'),
    'citrus|pine': L('lemon-pine cleaner, gin and tonic, grapefruit and fir'),
    'citrus|skunk': L('sour citrus funk, lemon cheese, orange skunk'),
    'citrus|spice': L('spiced orange, lemon and black pepper, ginger-lime'),
    'dessert|earth': L('chocolate fudge, coffee and cream, tiramisu, hash brownie'),
    'dessert|floral': L('rose macaron, lavender shortbread, violet sweets'),
    'dessert|fruit': L('berry cheesecake, strawberry shortcake, fruit tart, sherbet'),
    'dessert|gas': L('forecourt doughnut, vanilla fuel, cake and diesel'),
    'dessert|haze': L('honey and incense, spiced biscuit, herbal toffee'),
    'dessert|pine': L('maple and pine, pine-nut brittle, spruce toffee'),
    'dessert|skunk': L('cheesecake funk, sweet cheese pastry, garlic butter bread'),
    'dessert|spice': L('cinnamon bun, gingerbread, chai latte'),
    'earth|floral': L('violets in damp soil, rose and oud, iris root'),
    'earth|fruit': L('forest berries, plum and leather, fig and earth'),
    'earth|gas': L('old-school kush, damp garage, oiled leather'),
    'earth|haze': L('temple hash, incense and soil, sage and stone'),
    'earth|pine': L('forest floor, cedar hash, pine and moss'),
    'earth|skunk': L('musky funk, truffle and cheese, barnyard'),
    'earth|spice': L('hash spice, peppered leather, clove and soil'),
    'floral|fruit': L('rose and lychee, grape blossom, violet candy'),
    'floral|gas': L('perfumed fuel, lavender diesel, floral solvent'),
    'floral|haze': L('jasmine incense, lavender and tea tree, herbal bouquet'),
    'floral|pine': L('lavender and pine, juniper blossom, alpine meadow'),
    'floral|skunk': L('funky flowers, lilac and garlic, sour bouquet'),
    'floral|spice': L('rose and clove, saffron and jasmine, spiced lavender'),
    'fruit|gas': L('grape diesel, fruit-punch fuel, berry gas, cherry solvent'),
    'fruit|haze': L('tropical haze, mango incense, berry and tea tree'),
    'fruit|pine': L('blueberry and pine, mango and fir, berry forest'),
    'fruit|skunk': L('overripe fruit funk, durian-like, grape skunk'),
    'fruit|spice': L('spiced plum, mango chutney, mulled berries'),
    'gas|haze': L('chem haze, incense fuel, sharp solvent herbs'),
    'gas|pine': L('pine-tar fuel, pine solvent, turpentine rag'),
    'gas|skunk': L('chem funk, sour garbage, skunk fuel'),
    'gas|spice': L('peppery fuel, hot rubber and clove, spiced diesel'),
    'haze|pine': L('alpine haze, juniper incense, fresh-cut herbs'),
    'haze|skunk': L('funky haze, old-school skunk haze, sour incense'),
    'haze|spice': L('spiced incense, cardamom haze, chai haze'),
    'pine|skunk': L('forest funk, pine and cheese, wet woodland'),
    'pine|spice': L('juniper and pepper, spiced cedar, gin botanicals'),
    'skunk|spice': L('garlic and pepper, spicy funk, hot cheese'),
  };
  // rare accents: one odd, memorable note on about one plant in five
  const TWIST = L('wet pennies, pencil shavings, fresh laundry, cola, bubblegum, green tea, sea salt, cream soda, chalk, beeswax, tomato leaf, coconut, buttered popcorn, pistachio, wasabi, smoked salt, rhubarb, old books, olive brine, candle wax, fresh rain, matcha, black olive, sour beer, soy sauce, toasted sesame, menthol, white grape, cucumber skin, oyster shell, gunflint, pink lemonade');
  const FEEL = L('silky, creamy, crisp, smooth, buttery, dry, sharp, round, light, plush');
  // strain-name cues: these words are favoured when the plant carries that family
  const CUES = [
    [/lemon|limon/, L('lemon peel, lemon sherbet, lemon curd, sour lemon drops, lemonade')], [/lime|key/, L('lime zest, lime cordial, lime leaf')],
    [/grape|purple|granddaddy|punch|harle/, L('grape skins, red grape, plum skin, grape soda, grape juice')], [/blueberr|blue_dream|blue/, L('crushed blueberries, blueberry muffin, berry compote')],
    [/strawberr/, L('wild strawberry, strawberry candy')], [/cherry|valentine/, L('cherry syrup, sour cherry, sweet cherry')], [/pineapple/, L('pineapple chunks, pineapple juice')],
    [/mango|tangie|mimosa|orange|tsunami/, L('tangerine, blood orange, ripe mango, orange marmalade, clementine, orange juice')],
    [/diesel|chem|sour/, L('diesel, sour fuel, solvent, chemical, sour lemon')], [/cheese/, L('sharp cheese, cheddar rind, blue cheese, cheesy')], [/skunk/, L('skunk spray, skunky')],
    [/cookie|gsc|cake|wedding|do_si|gelato|ice_cream|runtz|mac/, L('cookie dough, birthday cake, gelato, frosting, sweet cream, buttercream, vanilla, cookie, ice cream')],
    [/zkittlez|runtz/, L('fruit chews, sour candy, fruit gums')], [/kush|afghani|hindu|bubba/, L('old hashish, sandalwood, damp soil, hash, cedar incense')],
    [/jack|durban|thai|malawi|acapulco|amnesia|haze/, L('sharp herbs, incense smoke, spiced citrus, anise, sweet fennel, incense')],
    [/northern|white_widow|critical|big_bud/, L('pine resin, forest floor, sweet cream, woody')], [/og|trainwreck/, L('pine needles, lemon peel, diesel')],
    [/gorilla|glue/, L('industrial glue, rubber cement, diesel, pine resin')], [/hemp|cbd|charlotte|acdc|cannatonic|ringo|remedy|pennywise/, L('hay bale, green hops, cut grass, dried leaves, black tea')],
  ];
  const famOrder = Object.keys(FAM);
  const TERP_NOTE = { 'myrcene': 'musky, ripe fruit', 'limonene': 'citrus peel', 'beta-caryophyllene': 'black pepper', 'alpha-pinene': 'pine', 'beta-pinene': 'pine and basil', 'linalool': 'lavender', 'terpinolene': 'fresh herbs', 'ocimene': 'sweet herbs', 'humulene': 'hops and wood', 'valencene': 'sweet orange', 'terpinene': 'lemon and wood', 'nerolidol': 'woody bark', 'geraniol': 'rose', 'bisabolol': 'chamomile', 'guaiol': 'pine wood', 'borneol': 'camphor', 'eucalyptol': 'eucalyptus', 'fenchol': 'basil and lime', 'farnesene': 'green apple' };

  function rng(p) { const s = Math.floor(((p && p.seed) || 0.5) * 1e9) + 7; return k => hash(s, k); }
  function pickN(list, n, r, k0, pref, avoid) { // weighted, distinct, deterministic
    const out = [], av = new Set(avoid || []);
    let pool = list.filter(w => !av.has(w));
    for (let i = 0; i < n && pool.length; i++) {
      const ws = pool.map(w => pref && pref.has(w) ? 6 : 1), tot = ws.reduce((a, b) => a + b, 0);
      let t = r(k0 + i) * tot, j = 0; for (; j < pool.length - 1; j++) { t -= ws[j]; if (t <= 0) break; }
      out.push(pool[j]); pool = pool.filter((_, q) => q !== j);
    }
    return out;
  }
  const loudOf = p => { const h = p && p.ph && p.ph.hid; return h && h.terp != null ? h.terp : 1; };

  /* v1.01 themes: each plant reads from ONE specific theme per family (berries, not "fruit"), so its words belong together.
     [key, label used in blend names, nose words, taste words] */
  const T = (k, lab, n, t) => ({ k, lab, n: L(n), t: L(t) });
  const THEMES = {
    fruit: [T('berry', 'berries', 'wild strawberry, raspberry jam, crushed blueberries, blackcurrant, mulberry, boysenberry, berry compote', 'berry jam, ripe strawberry, blueberry, raspberry, mixed berries'),
      T('tropical', 'mango', 'ripe mango, passion fruit, guava, pineapple chunks, papaya, lychee, candied mango', 'juicy mango, pineapple juice, passion fruit, guava nectar'),
      T('stone', 'peach', 'ripe peach, apricot, nectarine, peach skin, dried apricot, ripe plum', 'peach nectar, apricot jam, juicy plum, stewed peach'),
      T('grape', 'grape', 'grape skins, red grape, dark grape jelly, plum skin, raisin', 'grape juice, grape soda, jammy grape, red wine'),
      T('cherry', 'cherry', 'black cherry, cherry syrup, sour cherry, morello cherry, cherry skin', 'sweet cherry, cherry cola, sour cherry, cherry syrup'),
      T('candy', 'fruit candy', 'fruit chews, pear drops, sour candy, fruit gums, candied fruit', 'fruit chews, sour candy, fruit gums, fruit punch')],
    citrus: [T('lemon', 'lemon', 'lemon peel, Meyer lemon, lemon zest, lemon curd, lemon sherbet, lemon verbena', 'sour lemon, lemon sherbet, lemon drops, lemonade'),
      T('orange', 'orange', 'tangerine, blood orange, clementine, sweet orange oil, orange marmalade, mandarin', 'orange juice, tangerine, marmalade, sweet orange'),
      T('grapefruit', 'grapefruit', 'pink grapefruit, grapefruit pith, pomelo, grapefruit zest', 'pink grapefruit, bitter peel, grapefruit juice'),
      T('lime', 'lime', 'lime zest, lime leaf, lime cordial, key lime, calamansi', 'lime, lime cordial, zesty lime'),
      T('bergamot', 'bergamot', 'bergamot, yuzu, orange blossom, citron, kumquat', 'bergamot, yuzu, floral citrus')],
    gas: [T('diesel', 'diesel', 'diesel, sour fuel, kerosene, petrol forecourt, two-stroke exhaust', 'diesel, sour fuel, petrol fumes, oily fuel'),
      T('rubber', 'burnt rubber', 'burnt rubber, tyre shop, rubber cement, hot brake pads', 'rubbery, burnt rubber, tar'),
      T('chem', 'chem', 'solvent, nail polish, permanent marker, paint thinner, industrial glue, varnish', 'chemical, solvent, sharp, metallic'),
      T('tar', 'tar', 'fresh tarmac, creosote, gun oil, motor oil, struck match', 'tar, oily, smoky, struck match')],
    pine: [T('pine', 'pine', 'pine needles, pine resin, Christmas tree, spruce tips, fir sap', 'pine resin, fresh pine, sap'),
      T('cedar', 'cedar', 'cedar chest, cedar shavings, sawdust, fresh-cut lumber, birch bark', 'cedar, woody, sawdust'),
      T('juniper', 'juniper', 'juniper berry, cypress, gin botanicals, bay leaf', 'juniper, gin-like, herbal pine'),
      T('euca', 'eucalyptus', 'eucalyptus, camphor, menthol pine, tea tree', 'menthol, eucalyptus, cooling pine')],
    earth: [T('hash', 'hash', 'old hashish, temple hash, sandalwood, cedar incense, musk', 'hash, musky, sandalwood'),
      T('soil', 'forest floor', 'damp soil, forest loam, petrichor, moss, wet bark, mushroom', 'earthy, mossy, woody'),
      T('coffee', 'coffee', 'espresso, dark cocoa, roasted coffee, cocoa nib, molasses', 'coffee, dark chocolate, cocoa, malt'),
      T('leather', 'leather', 'leather, tobacco leaf, oak barrel, black tea, dried leaves', 'leather, tobacco, black tea, oak')],
    spice: [T('pepper', 'black pepper', 'black pepper, white pepper, pink peppercorn, Sichuan pepper, cracked pepper', 'peppery, black pepper, tingly pepper'),
      T('warm', 'cinnamon', 'cinnamon bark, clove, nutmeg, allspice, mace', 'cinnamon, clove, warm spice'),
      T('anise', 'anise', 'star anise, fennel seed, liquorice root, sweet anise', 'anise, liquorice, fennel'),
      T('chai', 'chai', 'chai, cardamom, ginger root, cinnamon, clove', 'chai spice, ginger, cardamom')],
    floral: [T('lavender', 'lavender', 'lavender, lilac, violet, iris', 'lavender, violet sweets, floral'),
      T('rose', 'rose', 'rose petal, geranium, peony, hibiscus', 'rose, rosewater, floral'),
      T('white', 'jasmine', 'jasmine, honeysuckle, gardenia, orange blossom, neroli', 'jasmine tea, honeyed, perfumed'),
      T('meadow', 'elderflower', 'elderflower, chamomile, heather honey, wildflower meadow, sweet pea', 'elderflower, chamomile, honey')],
    haze: [T('incense', 'incense', 'temple incense, incense smoke, sage smudge, vetiver, spiced citrus', 'incense, spiced, smoky herbs'),
      T('herbs', 'herbs', 'sharp herbs, fresh basil, thyme, rosemary, cut grass, minty herbs', 'herbal, minty, fresh basil'),
      T('green', 'green apple', 'green apple skin, green tea leaves, sweet fennel, lemongrass, dry hay', 'green apple, green tea, sweet herbs')],
    skunk: [T('skunk', 'skunk', 'skunk spray, body musk, fox den, sulfur, wet fur', 'skunky, pungent, musky'),
      T('cheese', 'cheese', 'sharp cheese, cheddar rind, blue cheese, parmesan, sour milk', 'cheesy, sharp, savoury'),
      T('garlic', 'garlic', 'garlic, wild garlic, onion skin, scallion, pickled onion', 'garlic, onion, savoury')],
    dessert: [T('cream', 'cream', 'vanilla bean, sweet cream, gelato, custard, marshmallow', 'vanilla, sweet cream, ice cream, custard'),
      T('bakery', 'cookies', 'cookie dough, shortbread, fresh bread, pastry, waffle cone, sugar cookie', 'cookie, buttery pastry, dough, biscuit'),
      T('caramel', 'caramel', 'caramel, toffee, butterscotch, brown sugar, maple syrup, burnt sugar', 'caramel, toffee, butterscotch, maple'),
      T('cake', 'cake', 'birthday cake, frosting, buttercream, cake batter, cinnamon roll', 'cake, frosting, sugary, buttercream'),
      T('choc', 'chocolate', 'milk chocolate, fudge, malted milk, nougat, cocoa butter', 'milk chocolate, fudge, malted milk'),
      T('honey', 'honey', 'honey, honeycomb, beeswax, nougat', 'honey, honeycomb')],
  };
  // theme pairs that read wrong together, so a plant never gets them
  const AVOID = new Set(['garlic|cream', 'garlic|cake', 'garlic|candy', 'garlic|honey', 'garlic|caramel', 'garlic|choc', 'skunk|cream', 'skunk|candy', 'skunk|honey', 'skunk|cake', 'cheese|candy', 'cheese|choc', 'cheese|caramel', 'tar|candy', 'tar|cream', 'chem|honey', 'chem|cream', 'rubber|cream', 'rubber|honey', 'euca|choc', 'euca|caramel', 'soil|candy', 'soil|cake', 'garlic|berry', 'garlic|bakery', 'skunk|bakery', 'skunk|caramel', 'skunk|choc', 'cheese|cake', 'garlic|tropical', 'garlic|stone', 'garlic|cherry', 'garlic|lavender', 'garlic|rose', 'garlic|white', 'cheese|lavender', 'cheese|rose', 'cheese|white', 'chem|white', 'chem|rose']);
  const clash = (x, y) => AVOID.has(x + '|' + y) || AVOID.has(y + '|' + x);
  // signature names for theme pairs that have a real-world dish or drink; otherwise "<lead> and <second>"
  const NAMES = { 'berry|cream': 'berries and cream', 'berry|bakery': 'strawberry shortcake', 'berry|cake': 'berry cheesecake', 'berry|caramel': 'berry crumble', 'berry|choc': 'chocolate-dipped berries', 'berry|diesel': 'berry gas',
    'tropical|cream': 'mango lassi', 'tropical|bakery': 'pineapple tart', 'tropical|diesel': 'tropical fuel', 'tropical|incense': 'mango incense', 'tropical|white': 'mango and jasmine',
    'stone|cream': 'peaches and cream', 'stone|bakery': 'peach cobbler', 'stone|caramel': 'apricot tarte tatin', 'grape|diesel': 'grape diesel', 'grape|cream': 'grape sherbet', 'grape|lavender': 'grape blossom', 'grape|chem': 'grape solvent',
    'cherry|cream': 'cherry ice cream', 'cherry|bakery': 'cherry pie', 'cherry|choc': 'black forest gateau', 'cherry|rose': 'cherry blossom', 'cherry|diesel': 'cherry fuel', 'candy|cream': 'fruit sherbet', 'candy|cake': 'birthday sweets',
    'lemon|bakery': 'lemon drizzle cake', 'lemon|cream': 'lemon meringue', 'lemon|cake': 'lemon cheesecake', 'lemon|diesel': 'sour lemon diesel', 'lemon|pine': 'lemon pine', 'lemon|herbs': 'lemon thyme', 'lemon|incense': 'lemon incense', 'lemon|juniper': 'gin and tonic', 'lemon|honey': 'honey and lemon', 'lemon|pepper': 'lemon pepper',
    'orange|cream': 'orange and cream lolly', 'orange|choc': 'chocolate orange', 'orange|warm': 'spiced orange', 'orange|bakery': 'orange shortbread', 'orange|diesel': 'tangerine fuel',
    'grapefruit|pine': 'grapefruit and fir', 'lime|bakery': 'key lime pie', 'lime|juniper': 'gin and lime', 'lime|chai': 'ginger-lime', 'bergamot|leather': 'bergamot and leather', 'bergamot|white': 'neroli water',
    'diesel|skunk': 'skunk fuel', 'chem|cheese': 'chem cheese', 'diesel|hash': 'old-school kush', 'diesel|pine': 'pine-tar fuel', 'diesel|pepper': 'peppery fuel', 'chem|incense': 'chem haze',
    'pine|soil': 'forest floor', 'cedar|hash': 'cedar hash', 'juniper|pepper': 'gin botanicals', 'euca|herbs': 'alpine herbs',
    'hash|choc': 'hash brownie', 'coffee|cream': 'coffee and cream', 'coffee|bakery': 'tiramisu', 'coffee|choc': 'mocha', 'hash|warm': 'spiced hash', 'leather|warm': 'leather and clove', 'soil|lavender': 'violets in damp soil', 'hash|rose': 'rose and oud',
    'warm|bakery': 'cinnamon bun', 'chai|cream': 'chai latte', 'anise|caramel': 'liquorice toffee', 'warm|caramel': 'toffee apple spice',
    'lavender|bakery': 'lavender shortbread', 'rose|bakery': 'rose macaron', 'white|cream': 'jasmine milk tea', 'meadow|honey': 'meadow honey',
    'incense|pine': 'juniper incense', 'herbs|pine': 'alpine haze', 'green|lemon': 'lemongrass tea', 'incense|chai': 'chai haze', 'skunk|hash': 'musky funk', 'cheese|bakery': 'cheese pastry', 'cheese|cream': 'cheesecake' };
  const nameOfPair = (A, B) => NAMES[A.k + '|' + B.k] || NAMES[B.k + '|' + A.k] || `${A.lab} and ${B.lab}`;
  // one quiet accent in the grind, and a rare odd hint, chosen to suit the lead family
  const ACC = { fruit: L('rose petal, orange zest, vanilla, fresh mint, black pepper, honey'), citrus: L('fresh basil, pine needles, ginger, lemongrass, white pepper, honey'),
    gas: L('black pepper, damp soil, lemon peel, pine resin, struck flint'), pine: L('lemon peel, black pepper, sage, damp moss, juniper berry'), earth: L('clove, dark chocolate, pine needles, black pepper, dried fig'),
    spice: L('orange peel, cedar, vanilla, dried fruit, cocoa'), floral: L('honey, lemon zest, fresh berries, green tea, vanilla'), haze: L('lemon peel, pine, cardamom, lavender, green apple'),
    skunk: L('diesel, black pepper, damp earth, coffee, onion'), dessert: L('cinnamon, ripe berries, orange zest, toasted nuts, cocoa') };
  const TWISTS = { fruit: L('bubblegum, cream soda, fizzy sherbet, pink lemonade, white grape, coconut'), citrus: L('pink lemonade, fizzy sherbet, cucumber skin, green tea, sea salt'),
    gas: L('wet pennies, gunflint, smoked salt, black olive'), pine: L('pencil shavings, fresh rain, menthol, sea salt'), earth: L('old books, pencil shavings, beeswax, smoked salt, fresh rain'),
    spice: L('smoked salt, toasted sesame, cola, root beer'), floral: L('fresh laundry, green tea, white grape, cucumber skin'), haze: L('green tea, matcha, fresh rain, wet stone'),
    skunk: L('black olive, soy sauce, sour beer, smoked salt'), dessert: L('buttered popcorn, pistachio, coconut, toasted sesame, cream soda') };
  function pickTheme(fam, r, k, pref, not) {
    const list = THEMES[fam].filter(t => !not || !clash(t.k, not.k)), pool = list.length ? list : THEMES[fam];
    const ws = pool.map(t => t.n.concat(t.t).some(w => pref.has(w)) ? 25 : 1), tot = ws.reduce((a, b) => a + b, 0);
    let x = r(k) * tot; for (let i = 0; i < pool.length; i++) { x -= ws[i]; if (x <= 0) return pool[i]; } return pool[pool.length - 1];
  }
  function canna(p, S) {
    const r = rng(p), ph = p.ph || {}, [a, b] = (ph.aroma || ['earth', 'pine']).map(k => FAM[k] ? k : 'earth');
    const id = (S && S.id || ''), pref = new Set();
    for (const [re, ws] of CUES) if (re.test(id)) ws.forEach(w => pref.add(w));
    // v1.02 lineage: a seed-bank strain keeps its themes (seeded by the strain), F1 sisters share their cross's themes,
    // F2 and later of a cross between different strains shuffle per plant, and only those can throw clashing wild combos
    const gn = ph.gn, gen = gn ? gn.gen || 0 : (ph.cross && ph.cross.gen) || 0, line = gn && gn.base && gn.base.strain || (S && S.id) || '';
    const mixed = /×/.test(line), feral = !!((gn && gn.wild) || (S && S.wild)), wild = (gen >= 2 && mixed) || feral; // v1.22: wild lots and their seed are unfixed from the start
    let sh = 7; for (let i = 0; i < line.length; i++) sh = (sh * 31 + line.charCodeAt(i)) >>> 0;
    const rs = k => hash(sh % 99991, 500 + k), rt = wild ? r : rs, rt2 = rt === rs && r(6) < 0.12 ? r : rt; // a few sisters lean a little differently
    let TA = pickTheme(a, rt, 1, pref);
    if (!THEMES[b].some(t => !clash(t.k, TA.k))) TA = pickTheme(a, rt, 3, pref, { k: THEMES[b].map(t => t.k).find(k => THEMES[a].some(u => !clash(u.k, k))) || '' }); // lead theme that can sit with the second family
    const TB = wild && r(4) < 0.3 ? pickTheme(b, r, 2, pref) : pickTheme(b, rt2, 2, pref, TA);
    const nose = pickN(TA.n, 2, r, 10, pref).concat(pickN(TB.n, 1, r, 20, pref));
    const accent = ACC[a][Math.floor(r(3) * ACC[a].length)];
    const brk = pickN(TA.n, 1, r, 30, pref, nose).concat(pickN(TB.n, 1, r, 35, pref, nose)).concat(r(36) < 0.6 ? [accent] : []).slice(0, 2 + (r(37) < 0.4 ? 1 : 0));
    const inh = pickN(TA.t, 1, r, 40, pref).concat(pickN(TB.t, 1, r, 45, pref));
    const exh = pickN(TB.t, 1, r, 50, pref, inh).concat(pickN(TA.t, 1, r, 55, pref, inh));
    const A = FAM[a], B = FAM[b];
    const fin = pickN(r(60) < 0.6 ? A.f : B.f, 1, r, 61)[0];
    const blend = nameOfPair(TA, TB);
    const twist = wild && r(80) < 0.35 ? TWIST[Math.floor(r(81) * TWIST.length)] : r(80) < (gen ? 0.15 : 0.08) ? TWISTS[a][Math.floor(r(81) * TWISTS[a].length)] : null;
    const f = ph.form && ph.form.bud, dens = ph.density, hid = ph.hid || {};
    const feel = (hid.resin >= 2 ? 'oily, resinous' : dens === 'dense' ? 'thick, coating' : dens === 'airy' ? 'light and dry' : FEEL[Math.floor(r(90) * FEEL.length)]) + (f && f.frost > 1.3 && r(91) < 0.5 ? ', sticky' : '');
    const c = Object.keys(ACC).find(k => k !== a && k !== b && FAM[k].n.concat(FAM[k].t).includes(accent)) || null;
    return { kind: 'canna', fam: [a, b].concat(c ? [c] : []), theme: [TA.k, TB.k], wild: wild && clash(TA.k, TB.k), gen, lin: gen === 0 ? 'stable' : gen === 1 ? 'f1' : mixed ? 'wild' : 'line', nose, brk, inh, exh, fin, feel, blend, twist, vsc: !!(A.vsc || B.vsc), sd: Math.floor(r(99) * 1e6) + 1,
      lab: { nose: 'Jar', brk: 'Grind', inh: 'Inhale', exh: 'Exhale', fin: 'Finish' } };
  }

  /* ---------- everything else: groups matched on the species id, first match wins ---------- */
  // n nose, b crushed/cut, t taste, f finish, c compounds, x label for the crushed layer
  const G = (n, b, t, f, c, x) => ({ n: L(n), b: L(b), t: L(t), f: [f], c, x });
  const GROUPS = [
    [/^corn_(sweet|\w*(bantam|silver_queen|peaches|blue_jade))/, G('sweet milk, fresh hay, honey, green silk', 'milky juice', 'sweet, milky, buttery', 'clean, sugary finish', 'dimethyl sulfide (the smell of sweetcorn), sugars', 'Bite')],
    [/^corn_(pop|\w*popcorn)/, G('dry husk, warm grain, sweet hay', 'hard, glassy crack', 'nutty, buttery, toasted once popped', 'warm, buttery finish', '2-acetyl-1-pyrroline (the popcorn smell)', 'Popped')],
    [/^corn_(berry|\w*(kculli|aztec))/, G('dark berries, wet stone, dry husk', 'ink-purple dust', 'nutty, faint berry, earthy', 'dry, grape-skin finish', 'anthocyanins, 2-acetyl-1-pyrroline', 'Ground')],
    [/^corn_/, G('toasted nuts, warm bread, dry hay', 'soft white flour', 'nutty, toasted, faintly sweet', 'warm bread finish', '2-acetyl-1-pyrroline, ferulic acid', 'Ground')],
    [/^gourd_chestnut/, G('roast chestnut, warm butter, damp earth', 'dry, dense flesh', 'chestnut, sweet, floury', 'long, buttery finish', 'carotenes, maltol (after roasting)', 'Cut open')],
    [/^gourd_honey/, G('honey, vanilla, baked apple', 'silky flesh', 'sweet, honeyed, buttery', 'caramel finish', 'beta-ionone, sugars', 'Cut open')],
    [/^gourd_melon/, G('ripe melon, cucumber, wet leaves', 'juicy, fragrant flesh', 'sweet, melon, mild', 'clean, fruity finish', 'nonadienal, beta-ionone', 'Cut open')],
    [/^gourd_hazel/, G('hazelnut, brown sugar, forest floor', 'firm flesh', 'nutty, sweet, earthy', 'toasty finish', 'pyrazines (after roasting), carotenes', 'Cut open')],
    [/^gourd_corn/, G('sweetcorn, cream, cut grass', 'fine, starchy flesh', 'sweetcorn, creamy, mild', 'soft, sweet finish', 'dimethyl sulfide, sugars', 'Cut open')],
    [/^gourd_fresh/, G('cut grass, fresh cucumber, green stem', 'crisp, wet flesh', 'mild, green, faintly nutty', 'clean finish', 'hexenal, cucurbitin', 'Cut open')],
    [/^gourd_|^squash_(maxima|moschata|pepo)_/, G('damp earth, sweet squash, cucumber, green stem', 'stringy, wet pulp', 'earthy, sweet, mild', 'soft, earthy finish', 'beta-carotene, hexenal', 'Cut open')],
    [/hops_cascade/, G('pink grapefruit, pine needles, lychee, orange blossom, cut grass', 'sticky lupulin, spruce tips, grapefruit pith', 'bitter citrus, pine, floral', 'long, clean bitterness', 'myrcene, linalool, geraniol, humulene', 'Rub a cone')],
    [/hops_saaz/, G('hay, wildflowers, cracked pepper, cedar, mild earth', 'lupulin, white pepper, dry herbs', 'herbal, spicy, earthy', 'soft, dry bitterness', 'humulene, farnesene, caryophyllene', 'Rub a cone')],
    [/thai_basil/, G('star anise, liquorice, sweet clove, mint', 'anise oil, green pepper', 'anise, peppery, sweet', 'liquorice warmth', 'methyl chavicol (estragole), linalool, eucalyptol', 'Crushed leaf')],
    [/lemon_basil/, G('lemon sherbet, lime peel, sweet basil, lemongrass', 'lemon oil, green stem', 'lemony, sweet, herbal', 'bright lemon finish', 'citral, linalool', 'Crushed leaf')],
    [/cinnamon_basil/, G('cinnamon, sweet clove, warm spice, anise', 'cinnamon oil, green leaf', 'cinnamon, spicy, sweet', 'warm spice finish', 'methyl cinnamate, linalool', 'Crushed leaf')],
    [/holy_basil|tulsi/, G('clove, black pepper, camphor, mint, lemon', 'clove oil, peppery sap', 'peppery, clove, slightly bitter', 'warming, numbing tingle', 'eugenol, caryophyllene, methyl eugenol', 'Crushed leaf')],
    [/basil(?!.*(kale|chard|arugula|mizuna|collard|watercress|cilantro|dill))/, G('sweet clove, anise, warm pepper, mint edge, bay leaf, lemon', 'clove oil, green sap, liquorice', 'sweet, peppery, anise, clove', 'cool, peppery finish', 'linalool, eugenol, methyl chavicol', 'Crushed leaf')],
    [/peppermint/, G('cool menthol, peppermint, dark chocolate edge, camphor', 'icy menthol, green stem', 'cool, sharp mint, peppery', 'long cooling finish', 'menthol, menthone', 'Crushed leaf')],
    [/spearmint/, G('sweet spearmint, chewing gum, green leaf, caraway', 'sweet mint oil', 'sweet mint, soft, green', 'fresh, sweet finish', 'carvone, limonene', 'Crushed leaf')],
    [/lemon_balm/, G('soft lemon, honey, mint, lemon sherbet', 'lemon oil, green leaf', 'lemony, mild, minty', 'gentle lemon finish', 'citral, citronellal', 'Crushed leaf')],
    [/oregano/, G('hot pizza herb, thyme, camphor, dry hay, black pepper', 'pungent oil, peppery heat', 'pungent, peppery, bitter', 'numbing, peppery finish', 'carvacrol, thymol, p-cymene', 'Crushed leaf')],
    [/thyme/, G('warm thymol, lemon-thyme, wood smoke, honey, clove', 'resinous oil, woody stem', 'savoury, peppery, woody', 'medicinal, warm finish', 'thymol, p-cymene, linalool', 'Crushed leaf')],
    [/rosemary/, G('pine resin, camphor, eucalyptus, lemon pith, lavender', 'sticky resin, piney oil', 'piney, resinous, bitter', 'cooling, resinous finish', 'eucalyptol, camphor, alpha-pinene', 'Crushed needle')],
    [/sage/, G('camphor, musk, balsam, eucalyptus, sage brush', 'velvety leaf, camphor oil', 'savoury, bitter, musky', 'drying, woody finish', 'thujone, camphor, eucalyptol', 'Crushed leaf')],
    [/parsley/, G('green, celery leaf, mild pepper, cut grass', 'grassy sap, celery seed', 'fresh, green, slightly bitter', 'clean finish', 'myristicin, apiole', 'Crushed leaf')],
    [/chives/, G('mild onion, green grass, garlic breath', 'oniony sap', 'mild onion, fresh, green', 'soft garlic finish', 'sulfur compounds (allyl sulfides)', 'Snipped')],
    [/stevia/, G('green leaf, hay, faint liquorice', 'sweet sap', 'intensely sweet, liquorice', 'lingering sweet, slightly bitter finish', 'stevioside, rebaudioside A', 'Chewed leaf')],
    [/lemongrass/, G('lemon, ginger, rose, fresh grass, lime leaf', 'lemon oil, gingery stem', 'lemony, gingery, floral', 'clean citrus finish', 'citral (geranial, neral), myrcene', 'Bruised stem')],
    [/cilantro/, G('citrus leaf, green, lime, soap (to some people)', 'waxy aldehydes, green sap', 'citrusy, green, peppery', 'bright, clean finish', 'decenal and other aldehydes (the "soapy" ones), linalool', 'Crushed leaf')],
    [/dill/, G('caraway, anise, fresh hay, lemon, cucumber', 'feathery green oil', 'grassy, anise, lemony', 'fresh, cooling finish', 'carvone, limonene, dill ether', 'Crushed frond')],
    [/lavender_grosso/, G('sharp lavender, camphor, hay, rosemary', 'oily, resinous camphor', 'bitter, floral, soapy', 'perfumed finish', 'linalyl acetate, linalool, camphor', 'Crushed flower')],
    [/lavender/, G('sweet lavender, honey, hay, soft wood', 'floral oil', 'floral, sweet, slightly bitter', 'perfumed finish', 'linalool, linalyl acetate', 'Crushed flower')],
    [/chamomile/, G('apple, honey, hay, warm straw', 'sweet, waxy flower', 'honeyed, apple, slightly bitter', 'soft, sweet finish', 'bisabolol, chamazulene', 'Crushed flower')],
    [/calendula/, G('resin, musky honey, dry straw, carrot top', 'sticky resin', 'bitter, salty, earthy', 'drying finish', 'triterpenes, carotenoids', 'Crushed flower')],
    [/echinacea/, G('faint honey, hay, earth', 'tingly root', 'bitter, earthy, tingly', 'tongue-tingling finish', 'alkamides', 'Chewed petal')],
    [/yarrow/, G('bitter camphor, sage, chrysanthemum, hay', 'feathery resin', 'bitter, herbal', 'drying finish', 'camphor, eucalyptol, chamazulene', 'Crushed leaf')],
    [/feverfew/, G('sharp, bitter, camphor, chrysanthemum', 'pungent sap', 'very bitter, herbal', 'bitter finish', 'parthenolide, camphor', 'Crushed leaf')],
    [/st_john/, G('resinous, dry hay, faint lemon', 'red oil from the flower', 'bitter, astringent', 'drying finish', 'hypericin, hyperforin', 'Crushed flower')],
    [/passionflower/, G('sweet, grassy, faint vanilla', 'green sap', 'mild, grassy', 'soft finish', 'flavonoids', 'Crushed leaf')],
    [/bloom_rose/, G('damask rose, honey, clove, black tea', 'green sap, raspberry', 'soft, floral, faintly bitter', 'perfumed finish', 'phenylethyl alcohol, geraniol, citronellol', 'Crushed petal')],
    [/bloom_orchid/, G('lily, vanilla, green apple, clean soap', 'waxy green', 'watery, green', 'faint, clean finish', 'linalool, ocimene, eugenol', 'Up close')],
    [/cornflower|poppy|wild_dagga|flower_herb/, G('soft green, faint honey, hay, wildflower', 'green sap', 'mild, grassy, floral', 'soft finish', 'flavonoids', 'Crushed petal')],
    [/tobacco/, G('green hay, honey, cured leaf, raisin, cedar', 'sticky leaf, sweet hay', 'sweet hay, peppery, earthy', 'peppery finish', 'nicotine, solanone, damascenone', 'Crushed leaf')],
    [/kratom/, G('green tea, cut grass, bitter herb, hay', 'bitter green sap', 'very bitter, grassy, tea-like', 'drying, bitter finish', 'indole alkaloids', 'Crushed leaf')],
    [/coca/, G('green tea, hay, faint wintergreen', 'grassy sap', 'bitter, grassy, tea-like', 'faint numbing finish', 'methyl salicylate, alkaloids', 'Crushed leaf')],
    [/tea_camellia/, G('fresh-cut grass, seaweed, steamed greens, orchid, peach', 'green sap', 'brisk, vegetal, slightly sweet', 'brisk, drying finish', 'catechins, L-theanine, linalool', 'Rolled leaf')],
    [/moringa/, G('spinach, horseradish, cut grass', 'peppery sap', 'earthy, peppery, green', 'mustard-hot finish', 'glucosinolates', 'Crushed leaf')],
    [/yerba_mate/, G('grassy, smoky hay, green tobacco, oak', 'green sap', 'bitter, grassy, smoky', 'drying finish', 'caffeine, chlorogenic acids', 'Crushed leaf')],
    [/damiana/, G('fig, chamomile, dry herb, resin', 'sticky resin', 'bitter, herbal, sweet', 'warm finish', 'thymol, cineole', 'Crushed leaf')],
    [/salvia/, G('bitter green, mint family, faint camphor', 'bitter sap', 'very bitter', 'bitter finish', 'diterpenes', 'Crushed leaf')],
    [/kanna/, G('fermented hay, sour green, salt', 'juicy sap', 'salty, sour, green', 'tingly finish', 'alkaloids', 'Crushed leaf')],
    [/aloe/, G('green, raw cucumber, onion skin', 'cool gel, bitter yellow sap', 'bitter, watery, green', 'bitter finish', 'aloin, polysaccharides', 'Cut leaf')],
    [/gotu_kola/, G('green, parsley, bitter herb', 'green sap', 'bitter, grassy', 'mild bitter finish', 'asiaticoside', 'Crushed leaf')],
    [/turmeric/, G('earthy ginger, orange peel, warm musk, mustard', 'bright orange, peppery root', 'earthy, bitter, peppery', 'warm, drying finish', 'curcumin, ar-turmerone', 'Cut root')],
    [/ginger/, G('zingy lemon, fresh ginger, warm spice, pepper', 'juicy, hot root', 'hot, lemony, zingy', 'warming burn', 'gingerol, zingiberene, citral', 'Cut root')],
    [/ashwagandha/, G('earthy, musky, horse-stable (its name says so)', 'bitter root', 'bitter, earthy', 'drying finish', 'withanolides', 'Cut root')],
    [/valerian/, G('old socks, cheese, damp earth, musk', 'pungent root', 'bitter, earthy, sour', 'pungent finish', 'isovaleric acid, valerenic acid', 'Cut root')],
    [/ginseng/, G('earthy, sweet root, bitter herb, parsnip', 'firm root', 'bittersweet, earthy', 'lingering bitterness', 'ginsenosides', 'Cut root')],
    [/kava/, G('peppery, earthy, muddy root, soap', 'starchy root', 'peppery, bitter, earthy', 'numbing tongue and lips', 'kavalactones', 'Cut root')],
    [/garlic/, G('sulfur sting, sweet garlic, green onion', 'hot sap', 'pungent, hot, sweet when cooked', 'lingering garlic breath', 'allicin', 'Crushed clove')],
    [/onion/, G('sweet onion, sulfur, green', 'tear-jerking juice', 'sweet, sharp, juicy', 'sweet finish', 'propanethial S-oxide', 'Cut bulb')],
    [/radish/, G('peppery, earthy, mustard', 'crisp, hot juice', 'peppery, crisp, juicy', 'nose-tickling heat', 'glucosinolates', 'Bite')],
    [/carrot/, G('sweet, earthy, parsley top, faint pine', 'crisp, sweet juice', 'sweet, earthy, crisp', 'clean, sweet finish', 'terpinolene, falcarinol', 'Bite')],
    [/beet/, G('earthy, damp soil, sweet', 'staining juice', 'earthy, sweet', 'mineral finish', 'geosmin (that rain-on-soil smell)', 'Cut root')],
    [/turnip/, G('mild mustard, earthy, sweet', 'crisp juice', 'peppery, sweet', 'mild bite', 'glucosinolates', 'Bite')],
    [/potato/, G('damp earth, starch, raw nut', 'starchy juice', 'earthy, creamy when cooked', 'clean finish', 'pyrazines', 'Cut tuber')],
    [/sweet_potato/, G('earthy, sweet chestnut, caramel when roasted', 'sticky sap', 'sweet, nutty, buttery', 'caramel finish', 'maltol (after roasting)', 'Cut root')],
    [/saffron/, G('honey, hay, leather, metallic', 'red threads', 'honeyed, bitter, earthy', 'long, hay-like finish', 'safranal, picrocrocin', 'Threads')],
    [/strawberry_dn_strawberry_mara|alpine/, G('wild strawberry, rose, violet, forest floor', 'perfumed juice', 'intensely sweet, wild, floral', 'long perfumed finish', 'furaneol, methyl anthranilate', 'Bite')],
    [/strawberry/, G('strawberry jam, candy floss, rose, green stem', 'juicy flesh', 'sweet-tart, juicy', 'jammy finish', 'furaneol, mesifurane, esters', 'Bite')],
    [/sungold/, G('tropical fruit, apricot, tomato vine', 'juicy pop', 'very sweet, fruity, tangy', 'tropical finish', 'sugars, esters', 'Bite')],
    [/black|cherokee|krim|paul_robeson|trifele/, G('smoky, rich, wine, tomato vine', 'juicy, dark flesh', 'smoky, savoury, sweet, winey', 'long umami finish', 'glutamate, 2-isobutylthiazole', 'Bite')],
    [/green_zebra/, G('tangy lime, green vine, herbs', 'zingy juice', 'tart, zingy, bright', 'tart finish', 'citric acid', 'Bite')],
    [/san_marzano|roma|amish_paste|principe/, G('concentrated tomato, sun-dried, vine', 'meaty flesh', 'rich, sweet, low acid', 'savoury finish', 'glutamate', 'Bite')],
    [/tomato/, G('tomato vine, sweet-tart, green leaf, sun warmth', 'juicy gel', 'sweet-tart, juicy, savoury', 'umami finish', '2-isobutylthiazole, hexanal, glutamate', 'Bite')],
    [/melon_watermelon/, G('fresh watermelon, cucumber, green rind', 'crisp, watery', 'sweet, crisp, watery', 'clean finish', 'nonenal, sugars', 'Bite')],
    [/melon/, G('musky melon, honey, floral, ripe banana', 'juicy flesh', 'sweet, musky, floral', 'honeyed finish', 'esters', 'Bite')],
    [/cucumber/, G('cucumber, green melon, cool water', 'crisp juice', 'crisp, cool, mild', 'clean finish', 'nonadienal (cucumber aldehyde)', 'Bite')],
    [/eggplant|squash|zucchini|okra|bean|pea/, G('green, grassy, mild', 'crisp sap', 'mild, sweet, green', 'clean finish', 'hexenal (green leaf volatiles)', 'Bite')],
    [/kale|chard|collard|lettuce|spinach|bok_choy|cabbage|arugula|mizuna|watercress/, G('clean green, crisp leaf, fresh water', 'crisp leaf', 'fresh, sweet, slightly bitter', 'clean finish', 'hexenal, glucosinolates (brassicas)', 'Bite')],
    [/micro_.*(radish|mustard|arugula|kohlrabi|cabbage|kale|broccoli|mizuna)/, G('peppery mustard, green, fresh', 'hot sap', 'peppery, crisp, green', 'mustard-hot finish', 'glucosinolates', 'Bite')],
    [/micro_.*sunflower/, G('nutty, green, sunflower seed', 'crunchy stem', 'nutty, juicy, sweet', 'clean finish', 'lipids, chlorophyll', 'Bite')],
    [/micro_.*(pea|popcorn)/, G('sweet pea, green, fresh', 'juicy stem', 'sweet, green', 'clean finish', 'sugars', 'Bite')],
    [/micro_.*shiso/, G('mint, cumin, cinnamon, anise', 'perfumed leaf', 'minty, spicy, sweet', 'cooling finish', 'perillaldehyde', 'Bite')],
    [/micro_.*fenugreek/, G('maple syrup, curry, celery', 'bitter stem', 'bitter, maple, nutty', 'maple finish', 'sotolon', 'Bite')],
    [/micro_/, G('fresh green, mild', 'tender stem', 'fresh, mild, green', 'clean finish', 'chlorophyll', 'Bite')],
    [/durian/, G('custard, caramel, sulfur, onion, ripe cheese', 'creamy pulp', 'custard, almond, caramel, garlic', 'very long, oniony finish', 'ethanethiol, esters', 'Open pod')],
    [/mangosteen/, G('peach, strawberry, lychee, sweet-tart', 'juicy segments', 'sweet-tart, peachy, floral', 'clean finish', 'esters, hexenol', 'Open fruit')],
    [/rambutan/, G('lychee, grape, rose', 'juicy flesh', 'sweet, floral, grapey', 'clean finish', 'esters', 'Peel')],
    [/mango/, G('ripe mango, peach, pine resin, coconut', 'juicy flesh', 'sweet, tropical, resinous', 'long tropical finish', 'ocimene, lactones', 'Cut fruit')],
    [/papaya/, G('musky sweet, melon, mild', 'soft flesh', 'sweet, musky, buttery', 'soft finish', 'linalool, benzyl isothiocyanate', 'Cut fruit')],
    [/banana/, G('banana, clove, vanilla', 'soft flesh', 'sweet, creamy, banana', 'soft finish', 'isoamyl acetate', 'Peel')],
    [/pineapple_md2|tropical_pineapple/, G('pineapple, coconut, sweet-tart', 'juicy flesh', 'sweet, tart, tropical', 'tingling finish (bromelain)', 'esters, furaneol', 'Cut fruit')],
    [/dragon_fruit/, G('faint kiwi, pear, melon', 'crunchy seeds', 'mild, sweet, watery', 'clean finish', 'sugars', 'Cut fruit')],
    [/meyer_lemon/, G('sweet lemon, mandarin, herbs, floral', 'oily peel', 'sweet lemon, low acid', 'floral finish', 'limonene, citral', 'Zest')],
    [/calamansi/, G('lime, mandarin, sour', 'sharp juice', 'very sour, orange-lime', 'sour finish', 'limonene', 'Squeeze')],
    [/kumquat/, G('sweet peel, sour orange', 'oily peel', 'sweet peel, sour flesh', 'bitter-sweet finish', 'limonene', 'Bite whole')],
    [/key_lime/, G('lime, floral, sharp', 'oily peel', 'sour, aromatic', 'sharp finish', 'limonene, citral', 'Zest')],
    [/yuzu/, G('grapefruit, mandarin, pine, floral', 'perfumed peel', 'tart, floral, bitter peel', 'long perfumed finish', 'limonene, linalool, yuzunone', 'Zest')],
    [/fig/, G('honey, jam, coconut, green sap', 'sticky seeds', 'jammy, honeyed, berry', 'sweet finish', 'esters, benzaldehyde', 'Cut fruit')],
    [/avocado/, G('green, nutty, buttery', 'creamy flesh', 'buttery, nutty, grassy', 'clean finish', 'lipids, hexanal', 'Cut fruit')],
    [/coffee_geisha/, G('jasmine, bergamot, peach, honey', 'sweet cherry pulp', 'floral, tea-like, citrus', 'long, clean finish', 'linalool, geraniol, trigonelline', 'Cherry')],
    [/coffee/, G('jasmine blossom, cherry, brown sugar', 'sweet cherry pulp', 'sweet, fruity, mild', 'clean finish', 'trigonelline, chlorogenic acids', 'Cherry')],
    [/cacao/, G('tropical pulp, lychee, citrus, nuts', 'bitter bean, sweet pulp', 'tangy pulp, bitter bean', 'astringent finish', 'theobromine, linalool', 'Open pod')],
    [/blueberry/, G('blueberry, floral, faint pine', 'juicy pop', 'sweet-tart, floral', 'clean finish', 'linalool, esters', 'Bite')],
    [/passionfruit/, G('intensely tropical, guava, citrus, musk', 'jelly-like pulp', 'tart, tropical, sweet', 'long tart finish', 'esters, sulfur compounds', 'Cut fruit')],
    [/vanilla/, G('green bean, faint sweet', 'cured pod: vanilla, raisin, tobacco', 'sweet, creamy (once cured)', 'long sweet finish', 'vanillin (after curing)', 'Split pod')],
    [/miracle_fruit/, G('faint berry, mild', 'thin pulp', 'mild, slightly sweet', 'sour things taste sweet for a while', 'miraculin', 'Chew')],
  ];
  // chilli pods: from the pod aroma gene in capsicum.js
  const POD = {
    smoky: L('smoked paprika, dark raisin, tobacco, cocoa nib, dried plum, leather, coffee'),
    apricot: L('ripe apricot, passion fruit, papaya, mango, pineapple, guava, peach'),
    citrus: L('lemon zest, lime, lemongrass, grapefruit, green mandarin, orange peel'),
    floral: L('hibiscus, rose water, perfume, orange blossom, violet, jasmine'),
    apple: L('crisp apple, melon, cucumber, pear, green grape'),
    sweet: L('red berries, sweet tomato, cherry, plum, red pepper'),
    grassy: L('green bell pepper, cut grass, fresh pea, snap bean, green apple, celery'),
  };
  function heatOf(S, p) {
    const shu = (S.traits && S.traits.shu || 0) * ((p.ph && p.ph.heat) || 1), id = S.id || '';
    if (shu < 100) return 'no heat at all';
    if (shu < 5000) return 'gentle warmth on the lips';
    if (/pubescens/.test(id)) return 'heat that hits the lips and gums fast';
    if (/baccatum/.test(id)) return 'quick, bright sting at the front of the tongue';
    if (shu < 60000) return 'sharp tip-of-the-tongue heat that fades fast';
    if (shu < 400000) return 'building heat that blooms at the back of the throat';
    return 'scorching, slow-building burn that climbs for minutes';
  }

  function other(p, S) {
    const r = rng(p), ph = p.ph || {}, id = S.id || '';
    if (S.category === 'Peppers' && /^pepper_/.test(id)) {
      const pod = ph.pod || {}, k1 = POD[pod.aroma] ? pod.aroma : (S.traits && S.traits.shu === 0 ? 'grassy' : /chinense/.test(id) ? 'apricot' : /baccatum/.test(id) ? 'citrus' : /pubescens/.test(id) ? 'apple' : 'grassy');
      const k2 = pod.aroma2 && POD[pod.aroma2] ? pod.aroma2 : 'grassy';
      const nose = pickN(POD[k1], 2, r, 10).concat(k2 !== k1 ? pickN(POD[k2], 1, r, 15) : []);
      const brk = pickN(POD[k1], 1, r, 20, null, nose).concat(['fresh capsicum']);
      const heat = heatOf(S, p);
      return { kind: 'chilli', fam: [k1, k2], nose, brk, inh: pickN(POD[k1], 1, r, 30, null, nose).concat(['crisp flesh']), exh: [heat], fin: (S.traits && S.traits.shu > 300000) ? 'heat that keeps climbing after you swallow' : (S.traits && S.traits.shu) ? 'warm, lingering tingle' : 'sweet, clean finish', feel: S.traits && S.traits.shu > 300000 ? 'oily, fiery' : 'crisp, juicy', twist: null, blend: null,
        terps: [], sd: Math.floor(r(99) * 1e6) + 1, comp: 'capsaicin (heat), esters and pyrazines (aroma)', lab: { nose: 'Whole pod', brk: 'Cut open', inh: 'First bite', exh: 'Heat', fin: 'Finish' } };
    }
    const fx = ph.fx && window.CROSS && CROSS.of(S), gid = fx && fx.scentId ? fx.scentId(ph.fx) : id; // a bred plant smells of its own genes, not of its mother's variety
    const g = (GROUPS.find(([re]) => re.test(gid)) || [null, null])[1];
    const lab = { nose: 'Nose', brk: g ? g.x : 'Crushed', inh: 'First taste', exh: 'Mid palate', fin: 'Finish' };
    if (!g) return { kind: 'plain', fam: [], nose: ['soft green', 'earthy'], brk: ['green sap'], inh: ['mild'], exh: ['green'], fin: 'clean finish', feel: 'crisp', terps: [], lab, twist: null, blend: null };
    let own = ph.smell ? String(ph.smell).replace(/\s*\([^)]*\)/g, '').trim() : null; // this pheno's own chemotype leads
    if (own && own.length > 34) { const c0 = own.split(/,\s*|;\s*/)[0]; own = c0.split(' ').length >= 2 && c0.length <= 34 ? c0 : null; }
    if (own && own.toLowerCase() === 'typical') own = null;
    const ownL = (own || '').toLowerCase(), dup = own ? g.n.filter(w => w.toLowerCase().split(/[\s-]+/).some(x => x.length > 3 && ownL.includes(x))) : [];
    const nose = (own ? [own] : []).concat(pickN(g.n, own ? 2 : 3, r, 10, null, dup));
    const inh = pickN(g.t, 2, r, 30), exh = pickN(g.t, 1, r, 40, null, inh);
    return { kind: 'other', fam: [], nose, brk: pickN(g.b, Math.min(2, g.b.length), r, 20), inh, exh: exh.length ? exh : [g.f[0]], fin: pickN(g.f, 1, r, 50)[0], feel: null, terps: [], sd: Math.floor(r(99) * 1e6) + 1, comp: g.c, lab, twist: null, blend: null };
  }

  const isCanna = (p, S) => !!(p && p.ph && p.ph.aroma && S && S.category === 'Cannabis');
  function of(p, S) {
    if (!p || !S) return null;
    const key = (p.ph && p.ph.aroma ? p.ph.aroma.join('') : '') + '|' + (p.ph && p.ph.pod ? p.ph.pod.aroma + p.ph.pod.aroma2 : '') + '|' + (p.ph && p.ph.smell || '');
    if (p._sc && p._sc.k === key) return p._sc.v; // cached on the plant object (not saved: underscore fields are rebuilt)
    const v = isCanna(p, S) ? canna(p, S) : other(p, S);
    try { Object.defineProperty(p, '_sc', { value: { k: key, v }, writable: true, configurable: true, enumerable: false }); } catch (e) { }
    return v;
  }
  // how much of the profile shows at flower progress t (0..1+): the nose opens up as resin builds
  function view(prof, t) {
    if (!prof) return null;
    if (prof.kind !== 'canna' || t == null || t >= 0.7) return prof;
    const n = t < 0.25 ? 1 : t < 0.45 ? 2 : 3;
    return Object.assign({}, prof, { nose: prof.nose.slice(0, n), brk: t < 0.45 ? prof.brk.slice(0, 1) : prof.brk, twist: t < 0.55 ? null : prof.twist, blend: t < 0.45 ? null : prof.blend });
  }
  const joinW = ws => ws.length < 2 ? ws.join('') : ws.some(w => / and /.test(w)) ? ws.join(', ') : ws.slice(0, -1).join(', ') + ' and ' + ws[ws.length - 1];
  function line(prof) { // one short sentence for lists and labels
    if (!prof) return '';
    return cap(joinW(prof.nose)) + (prof.twist ? `, a hint of ${prof.twist}` : '');
  }
  // a compact copy stored on harvested stock, so tasting can read it later
  function pack(prof) { if (!prof) return null; const o = {}; ['kind', 'fam', 'theme', 'sd', 'ls', 'nose', 'brk', 'inh', 'exh', 'fin', 'feel', 'blend', 'twist', 'comp', 'lab'].forEach(k => { if (prof[k] != null) o[k] = prof[k]; }); return o; }
  // tasting lines for a stored lot; mode from PROC.tasteMode (smoke, drink, eat, smell)
  const CURE_UP = L('rounder, deeper, softer, richer, more layered');
  function tasting(sc, mode, cured, u) {
    if (!sc || !sc.nose) return [];
    const r = k => hash(Math.floor((u || 1) * 7919), k);
    const lab = sc.lab || {}, out = [];
    if (mode === 'smoke') {
      out.push(`${lab.nose || 'Jar'}: ${joinW(sc.nose)}${sc.twist ? `, and a hint of ${sc.twist}` : ''}.`);
      if (sc.brk && sc.brk.length) out.push(`${lab.brk || 'Grind'}: ${joinW(sc.brk)}.`);
      out.push(`Inhale: ${joinW(sc.inh || [])}${cured ? `, ${CURE_UP[Math.floor(r(1) * CURE_UP.length)]} after the cure` : ', with a green, grassy edge'}.`);
      out.push(`Exhale: ${joinW(sc.exh || [])}.`); out.push(`Finish: ${sc.fin || 'clean'}.`);
      if (sc.blend) out.push(`Reads like ${sc.blend}.`);
      if (sc.feel) out.push(`Feel: ${sc.feel}.`);
    } else if (mode === 'smell') {
      out.push(`Nose: ${joinW(sc.nose)}.`); if (sc.brk && sc.brk.length) out.push(`Underneath: ${joinW(sc.brk)}.`);
      if (sc.blend) out.push(`Reads like ${sc.blend}.`);
    } else {
      out.push(`Nose: ${joinW(sc.nose)}.`);
      out.push(`${mode === 'drink' ? 'First sip' : lab.inh || 'First taste'}: ${joinW(sc.inh || [])}.`);
      out.push(`${lab.exh === 'Heat' ? 'Heat' : 'Then'}: ${joinW(sc.exh || [])}.`);
      out.push(`Finish: ${sc.fin || 'clean'}.`);
    }
    const Lo = sc.ls != null ? fromS(sc.ls) : null; // v1.23: how loud it is, said in pictures
    if (Lo) {
      if (mode !== 'smell') out.push(paintTaste(sc, Lo, mode));
      if (mode !== 'eat' && mode !== 'drink') out.unshift(paint(sc, Lo, 'jar'));
      out.unshift(`Aroma strength: ${Lo.word}.`);
    }
    return out;
  }
  // terpene notes for an at-a-glance list: [[name, pct, note]]
  const terpNote = n => { const k = String(n).toLowerCase().replace('β-', 'beta-').replace('α-', 'alpha-').replace(/^(alpha|beta)-(myrcene|humulene|bisabolol)$/, '$2'); return TERP_NOTE[k] || (k === 'alpha-terpineol' ? 'lilac and pine' : ''); };
  const terpRows = prof => (prof && prof.terps || []).map(([n, v]) => [n, v, TERP_NOTE[n] || '']);
  const famName = k => window.PHENO && PHENO.TERP ? ((PHENO.TERP.find(t => t.k === k) || {}).name || k) : k;

  /* v0.98 what can be known, and when. Pete: jar, grind and taste only from a dried bud; terpenes only from a lab test.
     o = { t: flower progress (0..1+), dried: a dried bud has been tried, coa: lab terpene rows [[name, %]] or null, item: a harvested lot } */
  const WHY = {
    plant: 'The smell drifting off the living plant: mostly light top notes. It gets louder through flower.',
    squeeze: 'Pressing a bud bursts resin heads and lets out heavier oils. Shows from mid flower.',
    jar: 'Dried flower in a sealed jar. Drying loses some light notes and brings the base forward, so it can differ from the plant.',
    grind: 'Breaking a dry bud opens the inside, where the deepest notes sit.',
    inh: 'Flavour on the way in: the lighter, sweeter notes.',
    exh: 'Flavour on the way out: heat brings out heavier, spicier notes.',
    fin: 'What stays on the palate afterwards.',
    feel: 'Mouthfeel: smooth, coating, sharp or dry.',
    blend: 'What the whole nose reads like once it is fully expressed in late flower.',
    terps: 'Only a lab can measure terpenes. Send a bud for a lab test (COA) from the Genetics card.',
    nose: 'What you smell up close, before you touch it.', brk: 'Crush, cut or bite it and stronger oils come out.', taste: 'Shows once you taste a harvest.',
  };
  const DRY_WHEN = 'test-dry a bud in late flower, or try some from your harvest';
  function layers(prof, o) {
    o = o || {}; if (!prof) return null;
    const rows = [], t = o.t == null ? 1 : o.t, dried = !!o.dried;
    const R = (k, lab, v, lock) => rows.push({ k, lab, v: lock ? null : v, lock: lock || null, why: WHY[k] || '' });
    if (prof.kind === 'canna') {
      if (!o.item) { R('plant', 'On the plant', prof.nose.slice(0, t < 0.25 ? 1 : 2)); R('squeeze', 'Squeezed bud', prof.brk.slice(0, 1), t < 0.45 ? 'from mid flower' : null); }
      const L = prof.lab || {};
      R('jar', L.nose || 'Jar', (o.item ? prof.nose : [prof.nose[2], prof.nose[0]].filter(Boolean)).concat(prof.twist ? ['a hint of ' + prof.twist] : []), dried ? null : DRY_WHEN); // drying brings the base forward
      R('grind', L.brk || 'Grind', prof.brk, dried ? null : DRY_WHEN);
      const tq = o.item ? (o.tasted || o.known ? null : 'try a little to find out') : dried ? null : DRY_WHEN; // a harvested lot is already dry: you can smell it, but taste needs a try
      R('inh', 'Inhale', prof.inh, tq); R('exh', 'Exhale', prof.exh, tq); R('fin', 'Finish', prof.fin, tq); R('feel', 'Feel', prof.feel, tq);
      return { rows, blend: (t >= 0.7 || dried) ? prof.blend : null, blendLock: t < 0.7 && !dried ? 'late flower' : null,
        terps: o.coa && o.coa.length ? o.coa : null, terpTot: o.coaTot || null, terpLock: o.coa && o.coa.length ? null : 'paid lab test (COA)' };
    }
    const L = prof.lab || {};
    if (!o.item) { R('nose', L.nose || 'Nose', prof.nose); R('brk', L.brk || 'Crushed', prof.brk); }
    else R('nose', L.nose || 'Nose', prof.nose);
    const tasted = o.item ? !!(o.tasted || o.known) : dried;
    R('inh', L.inh || 'First taste', prof.inh, tasted ? null : 'when you taste a harvest');
    R('exh', L.exh || 'Then', prof.exh, tasted ? null : 'when you taste a harvest');
    R('fin', L.fin || 'Finish', prof.fin, tasted ? null : 'when you taste a harvest');
    return { rows, blend: null, terps: null, terpLock: null, comp: prof.comp || null };
  }
  // the live plant only gives away what drifts off it or comes out when squeezed
  function live(prof, t) {
    if (!prof || prof.kind !== 'canna') return prof;
    return Object.assign({}, prof, { nose: prof.nose.slice(0, t < 0.25 ? 1 : 2), brk: t < 0.45 ? [] : prof.brk.slice(0, 1), twist: null, blend: t >= 0.7 ? prof.blend : null });
  }

  /* ---------- v1.23 aroma loudness and painted descriptions ----------
     Pete: a plant with a loud aroma must be obvious, and the words should paint the picture.
     loud(p, S, t) -> { s 0..1, lv 0..4, word, hint }. Cannabis: the hidden terpene strength (hid.terp), resin and
     the skunk/fuel sulfur families, scaled by flower progress t. Other plants: how strongly that species smells, nudged per plant. */
  const LOUD_W = ['Faint', 'Soft', 'Clear', 'Loud', 'Room-filling'];
  const SP_LOUD = [[/^corn_|^squash_/, 0.3], [/durian|garlic|valerian/, 0.9], [/micro_|lettuce|kale|chard|collard|spinach|bok_choy|cabbage|arugula|mizuna|watercress|bean|_pea|squash|zucchini|eggplant|okra|potato|aloe|dragon_fruit|avocado|gotu_kola|passionflower|cornflower|wild_dagga|stevia|miracle/, 0.22],
    [/basil|mint|rosemary|lavender|oregano|thyme|sage|lemongrass|cilantro|dill|tulsi|hops|passionfruit|mango|ginger|yuzu|tomato|melon|alpine|chives|onion|lemon_balm|tobacco|coffee|jasmine|feverfew|yarrow|kava/, 0.64]];
  const lvOf = s => s < 0.2 ? 0 : s < 0.4 ? 1 : s < 0.6 ? 2 : s < 0.8 ? 3 : 4;
  function loud(p, S, t) {
    if (!p || !S) return null;
    const ph = p.ph || {}, h = ph.hid || {}, prof = of(p, S), r = rng(p);
    let s;
    if (prof && prof.kind === 'canna') {
      s = [0.3, 0.5, 0.72][h.terp == null ? 1 : h.terp] + ((h.resin == null ? 1 : h.resin) - 1) * 0.05 + (prof.vsc ? 0.08 : 0) + (r(97) - 0.5) * 0.06;
      if (t != null) s *= 0.35 + 0.65 * Math.min(1, Math.max(0, t));
    } else {
      const id = S.id || '', shu = S.traits && S.traits.shu || 0;
      const base = prof && prof.kind === 'chilli' ? (shu > 300000 ? 0.7 : shu > 30000 ? 0.5 : 0.36) : ((SP_LOUD.find(([re]) => re.test(id)) || [0, 0.42])[1]);
      s = base + (h.terp != null ? (h.terp - 1) * 0.14 : 0) + (r(97) - 0.5) * 0.12;
    }
    s = Math.max(0.04, Math.min(1, s));
    return { s, lv: lvOf(s), word: LOUD_W[lvOf(s)] };
  }
  const fromS = s => s == null ? null : { s, lv: lvOf(s), word: LOUD_W[lvOf(s)] };
  // one picture per scent theme, so the image fits the words it sits with
  const IMG = { berry: 'a punnet of ripe berries warming in the sun; a pot of jam just off the boil', tropical: 'slicing a ripe mango over the sink; a tropical fruit stall at noon',
    stone: 'biting into a peach so ripe it drips; a bowl of apricots on a warm windowsill', grape: 'a vineyard at harvest time; a freshly opened can of grape soda',
    cherry: 'pitting a bowl of black cherries; a glass of cherry cola', candy: 'tearing open a bag of fruit sweets; the pick-and-mix counter',
    lemon: 'zesting a lemon right under your nose; a jug of fresh lemonade', orange: 'peeling an orange in a closed car; a crate of tangerines in a warm shop',
    grapefruit: 'cutting a pink grapefruit in half; a glass of bitter grapefruit juice', lime: 'squeezing a fresh lime over ice; a key lime pie straight from the fridge',
    bergamot: 'a cup of earl grey tea; a citrus grove in blossom', diesel: 'standing at a petrol pump on a hot day; a fuel can left open in the shed',
    rubber: 'a tyre shop on a hot afternoon; burnt rubber after a skid', chem: 'a freshly opened permanent marker; a workshop full of glue and varnish',
    tar: 'a road crew laying fresh tarmac; a struck match in a dark garage', pine: 'snapping a fir branch in a cold forest; a Christmas tree just brought indoors',
    cedar: 'walking into a sawmill; opening an old cedar chest', juniper: 'a gin distillery; juniper berries crushed between your fingers',
    euca: 'a eucalyptus grove after rain; a steam room with eucalyptus oil', hash: 'an old hash pipe in a sandalwood box; a smoky temple in the hills',
    soil: 'turning over wet forest soil after rain; a mossy woodland floor', coffee: 'grinding fresh espresso beans; a café at opening time',
    leather: 'a saddlery full of old leather; a tobacco shop with oak shelves', pepper: 'cracking black pepper over a plate; a jar of mixed peppercorns',
    warm: 'a kitchen baking spiced buns; mulled wine on the stove', anise: 'a jar of liquorice sweets; fennel seeds crushed in a mortar',
    chai: 'a pot of chai on the boil; a spice market stall', lavender: 'a lavender field in July; a drawer full of lavender bags',
    rose: 'a rose garden at dusk; a bottle of rosewater', white: 'jasmine blooming on a warm night; a florist\'s cold room',
    meadow: 'a summer meadow at noon; a jar of wildflower honey', incense: 'a temple with incense burning; a smouldering sage bundle',
    herbs: 'rubbing a handful of fresh herbs; a herb garden just after watering', green: 'biting a sharp green apple; a cup of fresh green tea',
    skunk: 'a skunk crossing the road at night; a fox den in the woods', cheese: 'a cheese counter on a hot day; a wheel of aged cheese cut open',
    garlic: 'garlic crushed on a chopping board; onions just hitting hot oil', cream: 'a gelato shop on a summer day; a pan of warm custard',
    bakery: 'walking past a bakery at dawn; opening a tin of fresh cookies', caramel: 'caramel bubbling in a pan; a toffee shop',
    cake: 'a birthday cake just out of the oven; a bowl of cake batter', choc: 'a chocolatier\'s kitchen; unwrapping a bar of milk chocolate',
    honey: 'a beehive on a hot day; a jar of honeycomb' };
  // how the smell reaches you, by loudness. live = on the plant, jar = a harvested lot
  const OPEN = {
    held: [['Hold it right under your nose to find a faint {a}.', 'Quiet: a little {a} if you sniff hard.', 'Barely any smell until you cut it: then a hint of {a}.'],
      ['A soft {a} when you bring it close.', 'Gentle {a}, nice and easy.', 'Pick it up and a soft {a} comes off it.'],
      ['A clear {a} as soon as you pick it up.', 'Clear and honest: {a} the moment you handle it.', 'Cut it and {a} comes straight up.'],
      ['Strong: {a} fills your hands and hangs in the air.', 'Open the box and {a} jumps out at you.', '{A} reaches you before you even pick it up.'],
      ['The whole room knows it is here: {a}, thick and heavy.', 'So strong it fills the kitchen: {a}, and it stays on your hands all day.', 'A smell that takes over the room: {a}, heavy and unmistakable.']],
    live: [['You have to put your nose right up to it to catch {a}.', 'Barely there: a whisper of {a} when you lean right in.', 'Quiet. Only up close does a little {a} come through.'],
      ['Lean in and there is {a}, soft and polite.', 'A gentle {a} hangs round it if you get close.', 'Soft {a}, the kind you notice only when you look for it.'],
      ['A clear {a} rises off it.', 'Step close and {a} comes through clearly.', 'Brush a leaf and {a} answers straight away.'],
      ['{A} reaches you before you reach the plant.', 'This one announces itself: {a}, strong and sharp in the air.', 'Brush a branch and the air fills with {a}.'],
      ['The moment the door opens, {a} pours out, thick enough to taste.', 'This one shouts. {A} fills the whole space and spills out of the door.', 'A nose you smell from the next room: {a}, so strong it makes your eyes water.']],
    jar: [['Open the jar and you have to put your nose right in to find {a}.', 'A quiet jar: a faint {a} at the rim.', 'Little comes out of the jar at first; a hint of {a} if you sniff hard.'],
      ['Lift the lid and a soft {a} drifts out.', 'A gentle jar: {a}, polite and easy.', 'The lid comes off to a soft {a}.'],
      ['The lid comes off and {a} rises out clearly.', 'A clear, honest jar: {a} right away.', 'Open it and {a} comes up to meet you.'],
      ['Crack the lid and {a} jumps out at you.', '{A} hits the moment the seal breaks.', 'Pop the lid and {a} fills the space around you.'],
      ['Barely open the lid and {a} fills the room; keep this jar sealed tight.', 'A jar that shouts: {a} so strong it is all you can smell for a minute.', 'Break the seal and {a} rolls out, thick and sticky; anyone nearby will know.']],
  };
  const THEN = ['', '', ' {B} sits underneath.', ' {B} rolls in right behind it.', ' {B} clings to your fingers and clothes for hours.'];
  const LIKE = ['', '', 'A bit like {i}.', 'Like {i}.', 'Like {i}, only stronger.'];
  const ADJ = new Set(L('mild, sweet, strong, sharp, soft, spicy, peppery, lemony, fruity, intense, very, extra, less, more, and, bitter, sour, tart, rich, savoury, earthy, floral, musky, pungent, hot, gentle, faint, delicate, bold, heavy, light, grassy, herbal, minty, smoky, nutty, juicy, tangy, fresh, clean, subtle, typical, aromatic, sweeter, milder, stronger, extra-sweet, perfumed, resinous, zesty, rare, unusual, high, low, sweet-tart, sweet-sour, bittersweet, honeyed, winey, buttery, creamy', ','));
  const ADJ_ONLY = w => String(w).toLowerCase().split(/[\s,]+/).filter(Boolean).every(x => ADJ.has(x));
  function paint(prof, Lo, mode) {
    if (!prof || !Lo || !prof.nose || !prof.nose.length) return '';
    const sd = prof.sd || 1, r = k => hash(sd % 99991, 700 + k), lv = Lo.lv;
    const pk = list => list[Math.floor(r(lv * 3 + (mode === 'jar' ? 1 : 0)) * list.length)];
    const one = w => String(w).split(/,\s*|;\s*/)[0], noun = w => ADJ_ONLY(one(w)) ? `a ${one(w)} smell` : one(w); // "mild and sweet" alone is not a smell you can name
    const a = noun(prof.nose[0]), b0 = prof.nose[1] || (prof.brk && prof.brk[0] !== prof.nose[0] ? prof.brk[0] : null), b = b0 && !ADJ_ONLY(one(b0)) && one(b0) !== one(prof.nose[0]) ? one(b0) : null;
    if (mode === 'jar' && prof.kind !== 'canna') mode = 'held';
    let s = pk(OPEN[OPEN[mode] ? mode : 'live'][lv]).replace('{a}', a).replace('{A}', cap(a));
    if (b && lv >= 2) s += THEN[lv].replace('{B}', cap(b));
    const th = prof.theme && prof.theme[0], im = th && IMG[th] ? L(IMG[th], ';') : null;
    if (im && lv >= 2) s += ' ' + LIKE[lv].replace('{i}', im[Math.floor(r(40) * im.length)]);
    if (prof.twist && lv >= 3) s += ` Somewhere in there, ${prof.twist}.`;
    return s;
  }
  // flavour said the same way: a loud plant tastes loud too
  function paintTaste(prof, Lo, mode) {
    if (!prof || !Lo || !prof.inh || !prof.inh.length) return '';
    const i = joinW(prof.inh), e = joinW(prof.exh || []), f = String(prof.fin || '').replace(/^./, c => c.toLowerCase()), lv = Lo.lv;
    const way = prof.kind === 'canna' && mode !== 'eat' && mode !== 'drink' ? ['on the draw', 'on the way out'] : ['at first', 'after that'];
    const fin = f ? ` Finish: ${f}${lv >= 4 ? ', and it is still there minutes later' : ''}.` : '';
    if (lv <= 1) return `Gentle on the palate: ${i} ${way[0]}, fading to ${e}.` + fin;
    if (lv === 2) return `${cap(i)} ${way[0]}, ${e} ${way[1]}.` + fin;
    if (lv === 3) return `Big flavour: ${i} ${way[0]}, then ${e}, filling your whole mouth.` + fin;
    return `As loud on the tongue as on the nose: ${i} ${way[0]}, then ${e}, heavy and coating.` + fin;
  }
  const LOUD_HINT = { canna: ['easy to keep discreet', 'gentle; a fan clears it', 'a clear nose in the tent', 'fills the tent; the carbon filter earns its keep', 'smells through walls; filter it hard'],
    other: ['you have to look for it', 'soft and mild', 'a clear, honest smell', 'strong; you smell it as you walk past', 'fills the whole space around it'] };
  const LIN = { stable: 'Seed-bank strain: a stable line, so sisters smell much alike.', f1: 'First cross (F1): sisters mostly blend both parents.', wild: 'F2 or later from two different strains: genes shuffle, so sisters can smell wildly different. This is where rare combinations turn up.', line: 'Your own line, bred within one strain: fairly stable.' };
  window.SCENT = { loud, fromS, paint, paintTaste, LOUD_W, LOUD_HINT, IMG, LIN, THEMES, NAMES, terpNote, layers, live, WHY, of, view, line, pack, tasting, terpRows, famName, joinW, FAM, BLEND, TWIST, GROUPS, POD, TERP_NOTE, isCanna };
})();

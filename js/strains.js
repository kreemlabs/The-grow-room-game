/* Seeds as a collection: what you can grow now, what opens later and how, and what each variety adds to a breeding project.
 * Every category starts with a few easy ones and climbs by difficulty and a bit of coolness. Four ways to open a variety:
 *   grower level · a friend's gift (visits, favours, the seed swap) · Dr Noor, when a patient needs that plant · harvesting its parents
 * HOW A VARIETY SAYS WHERE IT BELONGS (all optional, on its row in library.js or anywhere before this file):
 *   S.unlock = { lv: 1-9, gift: ['priya', 1], from: ['Parent name', ...] }   lv 1 = a starter. gift = friend and hearts (0-3)
 *   S.cool   = 0-3      used only when there is no lv: the level is then worked out from S.diff (0-3) or the plant type, plus cool
 *   S.origin = 'Wild' | 'Landrace' | 'Heirloom'                              a small tag on its card
 *   S.brings = { tease, colour, nose, lab, cross }                           short, honest lines: "often", "can", never a promise
 * A category with fewer than three starters gets its easiest ones opened. Cannabis and pepper notes are read off the real
 * genes (a sample of seeds), so they always match what the game grows.
 * State: M.strains = { v, got: { id: { h, by } }, free: { id: n }, giftH: { who: hour } }. Saves without it, or with all: 1, have everything open. */
(function () {
  const L = window.PLANTS || [], byName = {}; L.forEach(S => { byName[S.name] = S; });
  const T = {
    Cannabis: [
      ['Highland Wild Lot', 'Valley Wild Lot', 'Coastal Wild Lot', 'Seed Swap Mix', 'Hindu Kush', 'Durban Poison', 'Hemp: Finola (grain)', 'Cannabis (autoflower)'],
      ['Afghani', 'Acapulco Gold', 'Skunk #1', 'Northern Lights', 'Cannabis (photoperiod hybrid)', 'Lowryder', 'Hemp: Cherry Wine', 'Silk Web'],
      ['Thai Stick', 'White Widow', 'Blueberry', 'Big Bud', 'AK-47', 'Northern Lights Auto', 'Silk Web Auto', 'Cannatonic', 'Hemp: Lifter', 'Hemp: Suver Haze'],
      ['Malawi Gold', 'OG Kush', 'Chemdawg', 'Cheese', 'Jack Herer', 'Critical Mass', 'Purple Haze', 'Harlequin', 'Critical Auto', 'Blue Dream Auto'],
      ['Sour Diesel', 'Blue Dream', 'Bubba Kush', 'Granddaddy Purple', 'Trainwreck', 'Strawberry Cough', 'Super Lemon Haze', 'ACDC', 'Pennywise', 'Sour Tsunami', 'GG4 Auto'],
      ['Amnesia Haze', 'Pineapple Express', 'Tangie', 'Scout Biscuit', 'GG4', 'Remedy', 'Harle-Tsu', "Ringo's Gift", 'Amnesia Haze Auto', 'Sour Diesel Auto'],
      ['Gelato', 'Wedding Cake', 'Purple Punch', 'Do-Si-Dos', 'Mimosa', 'Valentine X', 'Gelato Auto', 'Purple Punch Auto', 'Wedding Cake Auto', 'Rainbow Zest Auto'],
      ['Rainbow Zest', 'Ice Cream Cake', 'MAC (Miracle Alien Cookies)', 'Lemon Cherry Gelato', 'Chewy Fruit', 'Veld Varin', 'Pale Gold CBG', 'Himal Varin CBD']],
    Peppers: [
      ['Chili pepper (cayenne)', 'Jalapeño', 'Shishito', 'California Wonder bell', 'Banana pepper', 'Chiltepin'],
      ['Anaheim', 'Serrano', 'Padrón', 'Hungarian Wax', 'Cubanelle', 'Golden bell', 'Cherry Hot', 'Pimento', "Italian Bull's Horn", 'Poblano / Ancho', 'Cascabel', 'Goat Horn'],
      ['Orange bell', 'Purple Beauty bell', "Thai bird's eye", 'Espelette', 'Kashmiri', 'Guajillo (Mirasol)', 'Pasilla (Chilaca)', 'Tabasco', 'Piri Piri', 'Aji Lemon Drop', "Bishop's Crown", 'Bulgarian Carrot', 'Lemon Spice Jalapeño', "Elephant's Trunk", 'Hungarian Tomato Pepper', 'Thai Long Red', 'White Thai', 'Aji Fantasy'],
      ['Habanero (orange)', 'Habanada', 'Trinidad Perfume', 'Pimenta Biquinho', 'Aji Amarillo', 'Aji Mango', 'Aji Pineapple', 'Aji Cristal', 'Aji Habanero', 'Cambuci', 'Purple Jalapeño', 'Black Hungarian', 'Fish pepper', 'Candy Cane', 'Sweet Pickle', 'NuMex Twilight', 'Medusa', 'Ember Bush'],
      ['Scotch Bonnet', 'Chocolate habanero', 'Fatalii', 'Datil', 'Madame Jeanette', 'Peruvian White Habanero', 'Jamaican Hot Chocolate', "Devil's Tongue", 'Yellow Mushroom', 'Aji Cachucha Purple', 'Aji Charapita', 'Aji Charapita (yellow)', 'Aji Panca', 'Brazilian Starfish', 'Brazilian Pumpkin', 'Sugar Rush Peach', 'Rocoto (red)', 'Rocoto (yellow)', 'Manzano', 'Black Pearl', 'Bolivian Rainbow', 'Purple UFO'],
      ['Bhut Jolokia (Ghost)', 'Naga Morich', 'Yellow 7 Pot', '7 Pot Barrackpore', 'Chocolate Ghost', 'Peach Ghost', 'Aji Omnicolor', 'Sugar Rush Stripey', 'Pimenta de Neyde', 'Aji Fantasy Sparkly White', 'Aji Fantasy Stripey', 'Tangerine Tiger', 'Peppapeach Stripey'],
      ['7 Pot Douglah', 'Trinidad Moruga Scorpion', 'Trinidad Scorpion Butch T', '7 Pot Brain Strain', '7 Pot Primo', 'White Ghost', 'Purple Bhut Jolokia', 'Black Naga', 'Tombstone Ghost', 'Viper Naga', 'Monkey Face'],
      ['Carolina Stinger', 'Carolina Stinger (yellow)', 'Chocolate Stinger', 'Apocalypse Scorpion', 'Death Spiral', 'Chocolate Bhutlah', 'Peach 7 Pot', "Jay's Peach Ghost Scorpion", "Wyrm's Breath", 'Purple Jigsaw'],
      ['Inferno X', 'Bubblegum 7 Pot']],
    Tomatoes: [
      ['Cherry tomato (indeterminate)', "Matt's Wild Cherry", 'Roma', 'Moneymaker', 'Tiny Tim'], ['Sweet 100', "Gardener's Delight", 'Early Girl', 'Red Robin', 'Celebrity', 'Stupice', 'Glacier'],
      ['Sungold', 'Yellow Pear', 'Juliet (grape)', 'Ailsa Craig', 'San Marzano', 'Amish Paste', 'Better Boy', 'Tumbling Tom Yellow'], ['Black Cherry', 'Principe Borghese', 'Micro Tom', 'Green Zebra'],
      ['Brandywine', 'Cherokee Purple', 'Mortgage Lifter', 'Japanese Black Trifele'], ['Black Krim', "Kellogg's Breakfast", 'Paul Robeson'], ['Pineapple', 'Big Rainbow']],
    Herbs: [
      ['Sweet basil (Genovese)', 'Parsley', 'Chives', 'Spearmint', 'Cilantro'], ['Thyme', 'Dill', 'Peppermint', 'Sage', 'Oregano', 'Thai basil'],
      ['Rosemary', 'Lemon balm', 'Lemongrass', 'Lemon basil'], ['Purple basil (Dark Opal)', 'Cinnamon basil', 'Stevia']],
    'Leafy greens': [
      ['Butterhead lettuce', 'Lettuce: Oakleaf', 'Arugula', 'Kale: Red Russian'], ['Lettuce: Romaine (Parris Island)', 'Lettuce: Little Gem', 'Spinach: Bloomsdale', 'Bok choy', 'Mizuna', 'Collard greens'],
      ['Lettuce: Lollo Rosso', 'Kale: Lacinato (Dinosaur)', 'Lettuce: Iceberg'], ['Swiss chard: Bright Lights', 'Napa cabbage', 'Watercress']],
    Strawberries: [['Strawberry (day-neutral)', 'Strawberry: Alpine (Fragaria vesca)', 'Strawberry: Seascape'], ['Strawberry: Albion'], ['Strawberry: San Andreas'], ['Strawberry: Mara des Bois']],
    'Fruiting veg': [
      ['Bean: Provider', 'Cucumber: Marketmore 76', 'Zucchini: Black Beauty', 'Pea: Sugar Snap'], ['Bean: Blue Lake (pole)', 'Pea: Oregon Sugar Pod', 'Eggplant: Black Beauty', 'Zucchini: Golden', 'Cucumber: Diva', 'Cucumber: Persian (Beit Alpha)'],
      ['Eggplant: Fairy Tale', 'Okra: Clemson Spineless', 'Cucumber: Lemon', 'Cucumber: English Telegraph', 'Melon: Cantaloupe', 'Bean: Yardlong'], ['Eggplant: Ping Tung Long', 'Eggplant: Thai Green', 'Melon: Honeydew', 'Watermelon: Sugar Baby'], ['Melon: Charentais', 'Okra: Red Burgundy']],
    'Medicinal & ethnobotanical': [
      ['Chamomile (German)', 'Calendula', 'Holy basil (Tulsi)', 'Yarrow'], ['Lavender: Munstead', 'Feverfew', 'Aloe vera', 'Echinacea purpurea', 'Blue cornflower', "St John's wort"],
      ['Passionflower (maypop)', 'Valerian', 'Ashwagandha', 'Turmeric', 'Gotu kola', 'Moringa', 'Lavender: Grosso', 'Tobacco: Burley', 'Tobacco: Virginia Gold'],
      ['Tea: Camellia sinensis var. sinensis', 'Wild dagga', 'Damiana', 'Hops: Cascade', 'Tobacco: Mapacho (N. rustica)', 'Yerba mate'], ['Tea: Camellia sinensis var. assamica', 'Hops: Saaz', 'Kava', 'Kanna', 'Breadseed poppy (Hens and Chicks)'],
      ['Ginseng (American)', 'Kratom: Red Vein', 'Miracle fruit'], ['Kratom: Green Vein', 'Kratom: White Vein', 'Salvia divinorum'], ['Coca']],
    Microgreens: [
      ['Radish', 'Pea shoots', 'Sunflower', 'Mustard'], ['Broccoli', 'Kale', 'Wheatgrass', 'Arugula', 'Buckwheat'], ['Mizuna', 'Chia', 'Fenugreek', 'Red cabbage', 'Popcorn shoots'], ['Red amaranth', "Beet (Bull's Blood)", 'Kohlrabi (purple)', 'Basil', 'Cilantro', 'Leek'], ['Shiso (red)']].map(l => l.map(n => 'Microgreens: ' + n)),
    'Roots & tubers': [['Radish: Cherry Belle', 'Carrot: Nantes', 'Turnip: Purple Top'], ['Radish: French Breakfast', 'Beet: Detroit Dark Red', 'Carrot: Paris Market', 'Potato: Yukon Gold'], ['Onion: Walla Walla', 'Garlic (hardneck)', 'Sweet potato: Beauregard'], ['Potato: Purple Majesty', 'Ginger'], [], ['Saffron crocus']],
    'Fruit & trees': [
      ['Fig: Brown Turkey', 'Blueberry: Top Hat', 'Key lime'], ['Fig: Chicago Hardy', 'Passionfruit (purple)', 'Calamansi', 'Papaya: Red Lady'], ['Meyer lemon', 'Kumquat (Nagami)', 'Banana: Dwarf Cavendish', 'Dragon fruit (white flesh)'],
      ['Banana: Super Dwarf Cavendish', 'Pineapple: MD2', 'Dragon fruit (red flesh)', 'Mango (dwarf Pickering)', 'Coffee: Arabica (Typica)'], ['Banana: Dwarf Red', 'Avocado: Hass', 'Yuzu', 'Cacao: Criollo'], ['Rambutan', 'Durian: Monthong', 'Durian: D24 (Sultan)'],
      ['Vanilla orchid', 'Mangosteen', 'Durian: Red Prawn (D175)'], ['Coffee: Geisha', 'Durian: Musang King (D197)', 'Durian: Black Thorn (D200)']],
  };
  // what friends hand over, in order: [name, hearts]
  const GIFTS = {
    jun: [['Sungold', 0], ['Strawberry: Mara des Bois', 1], ['Black Cherry', 1], ['Cherokee Purple', 2], ['Brandywine', 2], ['Pineapple', 3]],
    priya: [["Thai bird's eye", 0], ['Habanero (orange)', 1], ['Scotch Bonnet', 1], ['Purple UFO', 2], ['Bhut Jolokia (Ghost)', 2], ['Carolina Stinger', 3]],
    sam: [['Skunk #1', 0], ['Blueberry', 1], ['Northern Lights Auto', 1], ['Blue Dream', 2], ['Gelato', 3]],
    mara: [['Thai Stick', 0], ['Malawi Gold', 1], ['Saffron crocus', 1], ['Veld Varin', 2], ['Vanilla orchid', 3]],
    ines: [['Meyer lemon', 0], ['Lemongrass', 1], ['Dragon fruit (red flesh)', 1], ['Yuzu', 2], ['Durian: Musang King (D197)', 3]],
    dex: [['Chemdawg', 0], ['Sour Diesel', 1], ['GG4', 2], ['Rainbow Zest', 3]],
  };
  // family trees: harvest every parent at grade B or better and the child opens early
  const FROM = {
    'Northern Lights': ['Afghani'], Blueberry: ['Afghani', 'Thai Stick'], 'AK-47': ['Afghani', 'Acapulco Gold', 'Thai Stick'], 'Big Bud': ['Afghani', 'Skunk #1'], 'Critical Mass': ['Afghani', 'Skunk #1'], Cheese: ['Skunk #1'], 'Jack Herer': ['Northern Lights', 'Skunk #1'],
    'OG Kush': ['Chemdawg', 'Hindu Kush'], 'Bubba Kush': ['OG Kush'], 'Sour Diesel': ['Chemdawg'], GG4: ['Chemdawg', 'Sour Diesel'], 'Scout Biscuit': ['OG Kush', 'Durban Poison'], Gelato: ['Scout Biscuit'], 'Wedding Cake': ['Scout Biscuit'], 'Do-Si-Dos': ['Scout Biscuit'], 'Purple Punch': ['Granddaddy Purple'],
    'Pineapple Express': ['Trainwreck'], 'Ice Cream Cake': ['Gelato', 'Wedding Cake'], 'Chewy Fruit': ['Gelato', 'Rainbow Zest'], 'Lemon Cherry Gelato': ['Gelato'], ACDC: ['Cannatonic'], 'Harle-Tsu': ['Harlequin', 'Sour Tsunami'], "Ringo's Gift": ['ACDC', 'Harle-Tsu'], 'Valentine X': ['ACDC'],
    'Chocolate Bhutlah': ['Bhut Jolokia (Ghost)', '7 Pot Douglah'], 'Carolina Stinger': ['Habanero (orange)', 'Naga Morich'], 'Aji Fantasy Stripey': ['Aji Fantasy'], 'Aji Fantasy Sparkly White': ['Aji Fantasy'], 'Sugar Rush Stripey': ['Sugar Rush Peach'], 'Purple Jalapeño': ['Jalapeño'], 'Chocolate Ghost': ['Bhut Jolokia (Ghost)'], 'Peach Ghost': ['Bhut Jolokia (Ghost)'],
  };
  const ORIGIN = { Wild: ['Highland Wild Lot', 'Valley Wild Lot', 'Coastal Wild Lot', 'Seed Swap Mix', 'Chiltepin', "Matt's Wild Cherry", 'Strawberry: Alpine (Fragaria vesca)', 'Yarrow', 'Aji Charapita'], Landrace: ['Hindu Kush', 'Durban Poison', 'Afghani', 'Acapulco Gold', 'Thai Stick', 'Malawi Gold'], Heirloom: ['Brandywine', 'Cherokee Purple', 'Black Krim', 'Mortgage Lifter', 'Fish pepper'] };
  // Dr Noor finds you the seed when a patient needs it
  const NEED = { sleep: ['Chamomile (German)', 'Valerian', 'Lavender: Munstead', 'Lemon balm'], nerves: ['Lemon balm', 'Passionflower (maypop)', 'Holy basil (Tulsi)'], muscles: ['Calendula', 'Aloe vera', 'Sage'], skin: ['Calendula', 'Aloe vera'], head: ['Feverfew', 'Peppermint'], throat: ['Thyme', 'Sage', 'Ginger'], stomach: ['Ginger', 'Peppermint'], nausea: ['Northern Lights', 'Ginger'], appetite: ['Northern Lights'], pain: ['Northern Lights', 'Turmeric'], cbd: ['Silk Web', 'Silk Web Auto'], spasm: ['Silk Web', 'Ashwagandha'], focus: ['Tea: Camellia sinensis var. sinensis', 'Rosemary', 'Ginseng (American)'], strange: ['Passionflower (maypop)'], dream: ['Passionflower (maypop)', 'Valerian'] };

  /* ---------- smell is a lean, not a rule ---------- */
  // Modern dessert hybrids and old landraces are mixed lines: part of a pack leans to another family. p: that share, to: where it leans
  const LOOSE = { Gelato: [0.42, ['citrus', 'fruit', 'gas', 'floral', 'earth']], 'Wedding Cake': [0.34, ['gas', 'earth', 'citrus', 'fruit']], 'Ice Cream Cake': [0.34, ['gas', 'fruit', 'earth']], 'Lemon Cherry Gelato': [0.4, ['fruit', 'dessert', 'gas', 'floral']], 'Rainbow Zest': [0.36, ['citrus', 'dessert', 'floral', 'gas']], 'Chewy Fruit': [0.4, ['dessert', 'gas', 'citrus']], 'MAC (Miracle Alien Cookies)': [0.4, ['gas', 'dessert', 'floral', 'earth']], Mimosa: [0.32, ['fruit', 'dessert', 'floral']], 'Do-Si-Dos': [0.36, ['dessert', 'floral', 'gas']], 'Scout Biscuit': [0.32, ['earth', 'spice', 'gas', 'pine']], 'Purple Punch': [0.25, ['dessert', 'earth', 'floral']], 'Blue Dream': [0.25, ['haze', 'pine', 'citrus']],
    'Hindu Kush': [0.3, ['pine', 'spice', 'floral']], Afghani: [0.3, ['spice', 'pine', 'skunk']], 'Durban Poison': [0.34, ['pine', 'haze', 'citrus']], 'Acapulco Gold': [0.34, ['spice', 'earth', 'citrus']], 'Thai Stick': [0.36, ['haze', 'spice', 'floral']], 'Malawi Gold': [0.36, ['haze', 'fruit', 'earth']] };

  // lines known for resin carry more of it, and pass it on (pheno.js multiplies the frost, genes.js copies it)
  const FROST = { 'White Widow': 1.2, GG4: 1.16, 'Do-Si-Dos': 1.18, 'MAC (Miracle Alien Cookies)': 1.15, 'Ice Cream Cake': 1.12, 'Highland Wild Lot': 1.1, 'Hindu Kush': 1.12 };

  // smells the packet note alone reads wrong: [lead, second, stand-in]. Autos take their photoperiod parent's.
  const NOSE = { 'OG Kush': ['gas', 'citrus', 'pine'], Mimosa: ['citrus', 'fruit', 'dessert'], 'White Widow': ['earth', 'pine', 'spice'], 'Pineapple Express': ['fruit', 'pine', 'citrus'] };

  /* ---------- the teasers ---------- */
  const TEASE = {
    'Highland Wild Lot': 'Mountain farm seed. Short, tough and frosty, and nobody has mapped what hides in it. Grow a few and keep the odd one out.', 'Valley Wild Lot': 'Anything can come out of this pack. It hides more colours, leaf shapes and rare looks than any seed-bank line.', 'Coastal Wild Lot': 'Tall, slow and airy, with bright smells and a chance of THCV. Good blood for a line that has gone stale.', 'Seed Swap Mix': 'Mystery seeds. Your next great parent could be in here. So could a hermie.',
    'Hindu Kush': 'Shrinks a tall cross and adds frost. What would it do to a lanky sativa?', Afghani: 'The backbone of a hundred hybrids: short, broad and quick. Use it to tame something wild.', 'Durban Poison': 'Height and spice, with a trace of THCV to chase. Cross two carriers and see how far it goes.', 'Acapulco Gold': 'Old gold. Stretch and warm, toasty notes for a cross that feels too heavy.', 'Thai Stick': 'Long, airy and slow. Patience goes in. What comes out has built half the classics.', 'Malawi Gold': 'The longest wait on the shelf. It can pass on slim leaves, height and a little THCV. As the mother it resists mould too.',
    'Skunk #1': 'Steady and loud. Skunk is a dominant smell, so its children tend to stink too. Can you bury it?', 'Northern Lights': 'The calming parent: compact, quick and forgiving. Pair it with a diva.', Blueberry: 'Berries and blue tones. Its odd corkscrew calyxes hide well, so look at the grandchildren.', 'White Widow': 'A frost parent: thicker resin than most. What would that coat look like on a purple bud?', 'Big Bud': 'Weight first, smell second. Use it as the mother and the big build comes along.', 'Critical Mass': 'Huge colas, and mould loves them. As the mother it passes on both, so choose a tough father.',
    'OG Kush': 'Fuel, lemon and pine, and rosebud calyxes in the family. Gas usually wins over sweet in a first cross.', Chemdawg: 'Where a lot of gas began. One copy is often enough to smell it.', 'Sour Diesel': 'Tall and sharp. It can drag any dessert strain toward the petrol station.', GG4: 'Sticky, heavy and gassy. A parent for people who own spare scissors.', 'Granddaddy Purple': 'Purple is recessive: a green first cross can still be hiding it. Will the grandchildren turn?', 'Purple Haze': 'A purple that grows tall. Rare company. Which half will your seedlings keep?', 'Purple Punch': 'Grape and deep colour in a small frame. Breed it back to a purple and stand well back.',
    'Blue Dream': 'Berries on a tall, generous plant. A friendly mother when you want size without the drama.', 'Super Lemon Haze': 'Lemon over sharp herbs. Citrus beats candy in the genes, so expect zest first.', Tangie: 'Orange peel, loud and clear. What happens when it meets a cake?', 'Strawberry Cough': 'Strawberry and a blush of red hiding in the line. Two carriers could turn that blush into a colour.', 'Bubba Kush': 'Coffee, cocoa and a squat frame. The cosy parent.', Cheese: 'Yes, it smells like that. And yes, its children probably will.',
    'Scout Biscuit': 'Dough, earth and dusky leaves. It sits behind half the dessert shelf. What will you put in front of it?', Gelato: 'Dessert is where most people meet it, but Gelato wanders: citrus, fruit, gas, even flowers. Grow a few and pick the one you want to breed.', 'Wedding Cake': 'Vanilla with a peppery edge, and dense, heavy tops. Some plants lean gassy instead.', 'Ice Cream Cake': 'Creamy, short and frosty. A quiet way to sweeten a loud line, if the loud line lets it.', 'Do-Si-Dos': 'Earthy, minty and thick with frost. A few hide bell-shaped calyxes.', 'MAC (Miracle Alien Cookies)': 'Frost and flowers, with sisters that rarely agree on a smell. One for people who like surprises.', Mimosa: 'Breakfast citrus with a soft, fruity side. Brightens almost anything.',
    'Rainbow Zest': 'The candy-colour parent. Purple, red and lime can all hide in this line, and they come out when both parents carry them. What colour will you get?', 'Chewy Fruit': 'Rainbow Zest met Gelato. Sweet, colourful and hard to predict. Cross two and see what falls out.', 'Lemon Cherry Gelato': 'Sour cherry, lemon and a chance of red. Which one will your keeper lean to?',
    'Veld Varin': 'The THCV parent. It also hides a booster, so its grandchildren can climb far past it. Only the lab will tell you how far.', 'Pale Gold CBG': 'Both main resin genes are switched off, so CBG stays put. Cross it out, then back, to build your own.', 'Himal Varin CBD': 'CBD with a CBDV twist. A rare door to open in a medicine line.', 'Silk Web': 'The gentle one: high CBD, almost no THC. Cross it with a THC plant for a balanced first generation.', Cannatonic: 'Already half and half. A good first step toward a balanced medicine.', Harlequin: 'Two parts CBD, one part THC. Handy when you want calm without losing the plant\'s character.', ACDC: 'Pulls a line hard toward CBD.', Lowryder: 'Tiny and in a hurry. It flowers by age, not by light.',
    Jalapeño: 'Thick, friendly pods. A solid mother for almost any first cross.', Chiltepin: 'The wild one. Tiny upright pods, and lots of them. What if a big pepper fruited like that?', "Thai bird's eye": 'Pods that point at the sky. Upright is recessive, so watch the second generation.', 'Fish pepper': 'Cream-marbled leaves and striped pods, both hidden until two copies meet. Stripes on what, though?', 'Purple UFO': 'Purple flying saucers. Shape and colour come apart in the grandchildren, so collect the odd ones.', 'Bolivian Rainbow': 'One plant, every colour. Which colours will yours pass through?', 'Bhut Jolokia (Ghost)': 'Serious heat and rough skin. Heat lands in between, then scatters.', 'Carolina Stinger': 'A tail, a snarl and frightening heat. Cross it with something fruity and brave the results.', 'Inferno X': 'The far end of the scale. Breeding past it is the dream.', 'Bubblegum 7 Pot': 'The colour bleeds up into the cap and stem. Can you put that on another pepper?', Habanada: 'All the habanero smell, no fire. Lend that perfume to something hot, or cool something down.', 'Pimenta de Neyde': 'Purple from leaf to ripe pod. Few parents paint a plant this thoroughly.', 'Candy Cane': 'Sweet, striped and marbled. Three hidden traits in one snack.', "Bishop's Crown": 'Winged pods. What would those wings look like on a superhot? They cross reluctantly, so try more than once.', 'Sugar Rush Peach': 'Peach skin and candy fruit with real heat behind it.',
  };

  /* ---------- write it all onto the plants ---------- */
  const clampL = v => Math.max(1, Math.min(9, Math.round(v)));
  const diffOf = S => S.diff != null ? S.diff : /kratom|vanilla|saffron|mangosteen|durian|ginseng|coca|salvia|kava|rambutan/i.test(S.id) ? 3 : S.lifecycle === 'micro' || S.lifecycle === 'leafy' || S.lifecycle === 'auto' || S.category === 'Herbs' ? 0 : S.category === 'Fruit & trees' || S.lifecycle === 'head' ? 2 : 1;
  const set = (n, f) => { const S = byName[n]; if (S) f(S.unlock = S.unlock || {}, S); };
  for (const c in T) T[c].forEach((l, i) => l.forEach(n => set(n, u => { if (u.lv == null) u.lv = i + 1; })));
  for (const w in GIFTS) GIFTS[w].forEach(([n, h]) => set(n, u => { if (!u.gift) u.gift = [w, h]; }));
  for (const n in FROM) set(n, u => { if (!u.from) u.from = FROM[n]; });
  for (const o in ORIGIN) ORIGIN[o].forEach(n => set(n, (u, S) => { S.origin = S.origin || o; }));
  for (const n in LOOSE) set(n, (u, S) => { S.loose = LOOSE[n]; const A = byName[n + ' Auto']; if (A) A.loose = LOOSE[n]; });
  for (const n in NOSE) set(n, (u, S) => { S.nose = NOSE[n]; });
  L.forEach(S => { const P = / Auto$/.test(S.name) && byName[S.name.replace(/ Auto$/, '')]; if (P) S.kin = P; });
  for (const n in FROST) set(n, (u, S) => { S.frostK = FROST[n]; });
  for (const n in TEASE) set(n, (u, S) => { S.brings = Object.assign({ tease: TEASE[n] }, S.brings); });
  L.forEach(S => { S.unlock = S.unlock || {}; if (S.unlock.lv == null) S.unlock.lv = clampL(1 + diffOf(S) * 2 + (S.cool || 0)); });
  for (const c of new Set(L.map(S => S.category))) { // never fewer than three starters in a category
    const P = L.filter(S => S.category === c).sort((a, b) => a.unlock.lv - b.unlock.lv || diffOf(a) - diffOf(b) || (a.seedCost || 0) - (b.seedCost || 0)); P.slice(0, 3).forEach(S => { S.unlock.lv = 1; });
  }
  // gifts declared on the plants themselves (new crops) join the friend's list
  L.forEach(S => { const g = S.unlock.gift; if (g && GIFTS[g[0]] && !GIFTS[g[0]].some(x => x[0] === S.name)) GIFTS[g[0]].push([S.name, g[1] || 0]); });
  for (const w in GIFTS) GIFTS[w].sort((a, b) => a[1] - b[1]);

  /* ---------- open or not ---------- */
  const mainOf = G => (G && G.main) || G;
  const API = window.STRAINS = { levelOf: () => 1 }; // ui.js supplies levelOf(M) from the XP curve
  const on = G => { const M = mainOf(G); return !!(M && M.strains && !M.strains.all && !(M.opt && M.opt.sandbox)); };
  function noorHas(M, S) { // plants the patients you have met need
    const C = window.CLINIC, c = M.clinic; if (!C || !c || !c.p) return null;
    for (const id in c.p) { const D = C.P[id]; if (!D) continue; for (let i = 0; i <= Math.min(c.p[id].i, D.v.length - 1); i++) if ((NEED[D.v[i].need] || []).includes(S.name)) return id; }
    return null;
  }
  const good = h => /^(A|B)/.test(h.grade || '');
  const bred = (M, S) => { const f = S.unlock.from; if (!f) return null; const done = f.map(n => { const P = byName[n]; return !!P && (M.harvests || []).some(h => h.id === P.id && good(h)); }); return { all: done.every(Boolean), done, from: f }; };
  function why(G, S) { // how it came open, or null while it is closed
    const M = mainOf(G); if (!on(M)) return 'all';
    if (S.unlock.lv <= API.levelOf(M)) return 'level';
    const g = M.strains.got && M.strains.got[S.id]; if (g) return g.by || 'gift';
    if (noorHas(M, S)) return 'noor';
    return null;
  }
  const open = (G, S) => !!S && !!why(G, S);
  function give(G, S, by, free) { // open it for good, with a few free seeds
    const M = mainOf(G), X = M.strains = M.strains || { v: 1, all: 1 }; X.got = X.got || {}; if (!X.got[S.id]) X.got[S.id] = { h: M.hour || 0, by };
    if (free) { X.free = X.free || {}; X.free[S.id] = (X.free[S.id] || 0) + (S.start && !S.raw ? 1 : free); } // a grafted tree comes as one plant, not a pack
  }
  const FREEK = k => !k || k === 'reg' || k === 'raw' || k === 'rhizome';
  const freeOf = (G, S, k) => { const M = mainOf(G); return M && M.strains && M.strains.free && FREEK(k) && !(S.start && S.raw && k !== 'raw') ? M.strains.free[S.id] || 0 : 0; };
  function used(G, S, k) { const n = freeOf(G, S, k); if (!n) return; const F = mainOf(G).strains.free; F[S.id] = n - 1; if (F[S.id] <= 0) delete F[S.id]; }
  // the next thing a friend would hand over at this friendship level, at most once every eight days each
  function nextGift(G, who, hearts) {
    const M = mainOf(G); if (!on(M)) return null; const at = (M.strains.giftH || {})[who]; if (at != null && M.hour - at < 24 * 8) return null;
    const x = (GIFTS[who] || []).find(([n, h]) => h <= hearts && byName[n] && !open(M, byName[n])); return x ? byName[x[0]] : null;
  }
  function gift(G, who, S) { const M = mainOf(G); M.strains.giftH = Object.assign({}, M.strains.giftH, { [who]: M.hour }); give(M, S, who, 3); }
  // a surprise from the seed swap: something you can't buy yet, not too far ahead
  function swapPick(G) { const M = mainOf(G), lv = API.levelOf(M), P = L.filter(S => !open(M, S) && S.unlock.lv <= lv + 2 && S.lifecycle !== 'micro' && !S.start); return P.length ? P[Math.floor(Math.random() * P.length)] : null; }
  // after a harvest: children whose parents you have now grown well
  function family(G) { const M = mainOf(G); if (!on(M)) return []; return L.filter(S => S.unlock.from && !open(M, S) && bred(M, S).all).map(S => { give(M, S, 'family', 3); return S; }); }
  function turnOn(M) { // an older save: keep everything it already grows, has grown or holds seed of
    M.strains = { v: 1, got: (M.strains || {}).got || {}, free: (M.strains || {}).free || {} };
    const ids = new Set([].concat(M.harvests || []).map(h => h.id)); for (const W of [M, M.garden, M.nursery]) for (const p of (W && W.plants) || []) ids.add(p.sp);
    for (const e of M.seeds || []) ids.add(e.sp); for (const s of (M.mroom && M.mroom.slots) || []) if (s && s.sp) ids.add(s.sp); for (const p of (M.hunt && M.hunt.shelf) || []) ids.add(p.sp);
    const B = M.hunt && M.hunt.cur; if (B) (B.lots || [{ sp: B.sp }]).forEach(l => ids.add(l.sp));
    ids.forEach(id => { const S = L.find(x => x.id === id); if (S) give(M, S, 'grown'); });
  }
  const newAt = lv => L.filter(S => S.unlock.lv === lv);
  const RANK = [[2, 'Common', 'c'], [4, 'Uncommon', 'u'], [6, 'Rare', 'r'], [7, 'Prized', 'p'], [9, 'Legendary', 'l']], rank = S => RANK.find(r => S.unlock.lv <= r[0]) || RANK[4];
  const FRIEND = { jun: 'Jun', priya: 'Priya', sam: 'Sam', mara: 'Mara', ines: 'Ines', dex: 'Dex' };
  function ways(G, S) { // every road to a closed variety: [text, done share]
    const u = S.unlock, o = [`Grower level ${u.lv}`];
    if (u.gift) o.push(`a gift from ${FRIEND[u.gift[0]] || u.gift[0]}${u.gift[1] ? ` at ${u.gift[1]} heart${u.gift[1] > 1 ? 's' : ''}` : ''}`);
    if (u.from) { const b = bred(mainOf(G), S); o.push(`harvest ${u.from.map((n, i) => (b.done[i] ? '✓ ' : '') + n).join(' and ')} at grade B or better`); }
    return o;
  }

  /* ---------- what it adds to a cross ---------- */
  const TERPS = { fruit: ['ripe berries', 'myrcene and ocimene'], citrus: ['citrus peel', 'limonene'], gas: ['fuel', 'caryophyllene, plus sulfur compounds'], pine: ['pine', 'pinene and myrcene'], earth: ['earthy hash', 'myrcene and humulene'], spice: ['pepper and spice', 'caryophyllene'], floral: ['flowers', 'linalool'], haze: ['sharp herbs', 'terpinolene'], skunk: ['skunk', 'myrcene, plus sulfur compounds'], dessert: ['sweet dough', 'caryophyllene and limonene'] };
  const ADJ = { fruit: 'fruity', citrus: 'citrus', gas: 'fuel', pine: 'pine', earth: 'earthy', spice: 'spicy', floral: 'floral', haze: 'sharp herbal', skunk: 'skunky', dessert: 'sweet dough' };
  const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  const cache = new Map();
  function cannabis(S) {
    const N = 160, A = {}, col = {}, car = {}, rare = {}, thc = [], cbd = [], tv = [], lean = {}; let copies = 0;
    for (let i = 0; i < N; i++) {
      const p = { id: -1, sp: S.id, seed: (i + 0.5) / N * 0.9973 + 0.001, ageH: 0, stage: 'seedling', stageH: 0, health: 100 }; PHENO.assign(p, S); const gn = GENES.attach(p, S), ph = p.ph, o = GENES.potOf(gn, 1 + (i % 2));
      A[ph.aroma[0]] = (A[ph.aroma[0]] || 0) + 1; A[ph.aroma[1]] = (A[ph.aroma[1]] || 0) + 0.45; col[ph.colour] = (col[ph.colour] || 0) + 1; lean[ph.lean] = (lean[ph.lean] || 0) + 1; if (ph.rare) rare[ph.rare] = (rare[ph.rare] || 0) + 1;
      for (const [k, a, n] of [['PU', 'p', 'purple'], ['RD', 'r', 'red'], ['LM', 'l', 'lime'], ['GH', 'g', 'ghost white']]) if ((gn.g[k] || '').includes(a)) car[n] = (car[n] || 0) + 1;
      if ((gn.g.VR || '').includes('v')) copies++; thc.push(o.thc); cbd.push(o.cbd); tv.push(o.thcv + o.cbdv);
    }
    const q = (v, f) => v.slice().sort((a, b) => a - b)[Math.floor(f * (v.length - 1))], rng = v => { const a = q(v, 0.12), b = q(v, 0.88), r = x => x < 3 ? +x.toFixed(1) : Math.round(x); return r(a) === r(b) ? `about ${r(a)}%` : `${r(a)} to ${r(b)}%`; };
    const fam = Object.entries(A).sort((a, b) => b[1] - a[1]), lead = fam[0][0], some = fam.slice(1).filter(x => x[1] / N > 0.16).map(x => x[0]).slice(0, 2), odd = fam.slice(1).filter(x => x[1] / N <= 0.16 && x[1] / N > 0.03 && !some.includes(x[0])).map(x => x[0]).slice(0, 3);
    const show = Object.entries(col).filter(([k, n]) => /purple|black|red|ghost/.test(k)).reduce((a, x) => a + x[1], 0) / N, hides = Object.entries(car).filter(x => x[1] / N > (x[0] === 'lime' ? 0.5 : 0.3)).sort((a, b) => b[1] - a[1]).map(x => x[0]);
    const D = GENES.TERP_DOM.indexOf(lead), mT = q(thc, 0.5), mC = q(cbd, 0.5), mV = q(tv, 0.5), cbg = (S.traits || {}).cbg;
    const nose = S.wild ? `No set smell: every seed rolls its own${(S.wild.cues || []).length ? `, a little more often ${list(S.wild.cues.slice(0, 3).map(k => TERPS[k][0]))}` : ''}.` : `Often ${TERPS[lead][0]}${some.length ? `, usually with ${list(some.map(k => TERPS[k][0]))}` : ''}.${odd.length ? ` Some plants wander to ${list(odd.map(k => TERPS[k][0]))}.` : ''} Usual terpenes: ${TERPS[lead][1]}.`;
    return {
      nose, lab: cbg ? `CBG is the main one, around ${cbg}%, with almost no THC or CBD.` : `${mT >= 2 ? `THC usually ${rng(thc)}` : 'Hardly any THC'}${mC >= 2 ? `, CBD usually ${rng(cbd)}` : ', only a trace of CBD'}.${mV >= 0.25 ? ` Known for ${mC > mT ? 'CBDV' : 'THCV'}, usually ${mV < 1 ? 'under 1%' : 'about ' + mV.toFixed(1) + '%'}, and it can be bred higher.` : copies / N > 0.04 ? ' Now and then a plant hides a THCV gene.' : ''}`,
      colour: `${show < 0.04 ? 'Mostly green.' : show < 0.2 ? 'Mostly green, with the odd coloured plant.' : `Colour shows on roughly ${Math.max(1, Math.round(show * 10))} in 10 plants.`}${hides.length ? ` It can hide ${list(hides)}: ${hides.length > 1 ? 'each needs' : 'that needs'} a copy from both parents to show.` : ''}`,
      cross: S.wild ? 'New genes for a tired line. First crosses vary more than usual.' : D <= 2 ? `Its ${ADJ[lead]} smell is dominant, so many first crosses will lean that way.` : D >= 7 ? `Its ${ADJ[lead]} smell gives way to stronger ones in a first cross. It can come back in the next generation.` : `Its ${ADJ[lead]} smell sits in the middle: it covers sweet smells and gives way to gas and skunk.`,
    };
  }
  function pepper(S) {
    const P = CAPS.preset(S), g = P.g, hid = [], show = [];
    if (!g.UP) hid.push('upright pods'); if (!g.ST) hid.push('stripes'); if (!g.VAR) hid.push('marbled leaves'); if (!g.CL) hid.push('chocolate colour'); if (!g.C2 && !g.Y) hid.push('peach colour'); else if (!g.C2) hid.push('orange colour'); else if (!g.Y) hid.push('yellow colour'); if (!g.AP) hid.push('pods that stay purple'); if (!g.RB) hid.push('pods in many colours'); if (!g.PUN) hid.push('sweetness (no heat)'); if (!g.FS) hid.push('clustered pods');
    if (g.A) show.push('purple young pods'); if (P.q.CR > 0.6) show.push('winged pods'); if (P.q.TIP > 0.9) show.push('a stinger tail'); if (P.q.BU > 0.5) show.push('bumpy skin'); if (P.q.PL > 0.6) show.push('deep folds'); if (P.q.TW > 0.6) show.push('a twist'); if (P.q.PODS > 1.3) show.push('a big pod count'); if (P.q.WT > 0.24) show.push('thick walls');
    const a = CAPS.AROMA.find(x => x.k === P.ar) || {};
    return { nose: `Usually ${a.txt || 'green and grassy'}. Single plants can drift from it.`, lab: P.shu ? `Heat usually near ${P.shu.toLocaleString()} SHU. First crosses often land between the parents, then scatter.` : 'No heat. The no-heat gene is recessive, so a cross with a hot pepper usually comes out hot.', colour: hid.length ? `Hides well: ${list(hid)}. These need a copy from both parents, so check the second generation.` : 'Plain red is dominant: it covers yellow, orange and chocolate in a first cross.', cross: show.length ? `Can pass on ${list(show)}.` : '' };
  }
  function other(S) {
    const pr = window.PHENO ? PHENO.profile(S) : null; if (!pr) return {};
    const L2 = (pr.list || []).filter(x => !/true to type|^typical/i.test(x[0])).map(x => x[0].toLowerCase());
    return { cross: pr.why || '', colour: L2.length > 1 ? `Seedlings can come up ${list(L2.slice(0, 4))}.` : '' };
  }
  // { tease, colour, nose, lab, cross }: a crop's own S.brings always wins over what is worked out here
  function brings(S) {
    if (cache.has(S.id)) return cache.get(S.id); let b = {};
    try { b = window.GENES && GENES.is(S) ? cannabis(S) : window.CAPS && CAPS.is(S) ? pepper(S) : other(S); } catch (e) { console.warn('strain notes', S.id, e); }
    const o = Object.assign({}, b, S.brings || (byName[S.name.replace(/ Auto$/, '')] || {}).brings); cache.set(S.id, o); return o;
  }
  Object.assign(API, { on, open, why, give, gift, nextGift, swapPick, family, freeOf, used, turnOn, newAt, rank, ways, brings, bred, GIFTS, NEED, FRIEND, byName, ORDER: S => S.unlock.lv });
})();

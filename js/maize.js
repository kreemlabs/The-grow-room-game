/* Corn: every variety, its genes, and the colour of every single kernel.
 * Load before library.js, which turns VARS into plants. cropgenes.js hands all this to the shared crossing engine (cross.js).
 *
 * A plant's genes: p.ph.gx = { q: { trait: [a, b] }, g: { locus: [a, b] } }.
 * Each kernel is a child of its own. The skin on the outside (pericarp) belongs to the mother and is the same all over the ear. The two layers underneath,
 * the thin aleurone and the endosperm, get two copies from the mother and one from the pollen grain that landed on that kernel's silk, so on a mixed ear
 * every kernel comes out in its own colour. kernel(genes, i) works that out for kernel i, always the same way for the same plant. */
(function () {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const hashN = (i, k) => { let x = Math.imul((i | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((k | 0) + 0x7f4a7c15, 0xc2b2ae35); x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d); x ^= x >>> 12; x = Math.imul(x, 0x297a2d39); x ^= x >>> 15; return (x >>> 0) / 4294967296; };
  const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  const is = S => !!(S && S.maize);

  const Q = {
    LZ: [2.2, 5.3, 'ear length, as a power of two of cm'], RW: [4, 24, 'rows of kernels'], KS: [0.6, 1.5, 'kernel size'], KT: [0, 1, 'dent in the crown'], PT: [0, 1, 'pointed kernels'], TP: [0, 1, 'taper'], IR: [0, 1, 'crooked rows'], HT: [0.4, 1.8, 'plant height'],
    EN: [1, 4, 'ears on a plant'], TS: [0.5, 1.6, 'tassel size'], SA: [0, 1, 'colour strength'], GL: [0, 1, 'glassiness'], LW: [0.6, 1.4, 'leaf width'], TI: [0, 3, 'side shoots'], KQ: [0, 100, 'what the kernels are worth in the kitchen'],
  };
  const D0 = { EL: 17, RW: 12, KS: 1, KT: 0.4, PT: 0, TP: 0.35, IR: 0.12, HT: 1, EN: 1.6, TS: 1, SA: 0.6, GL: 0.5, LW: 1, TI: 0.4, KQ: 55 };
  const SDV = { LZ: 0.1, RW: 1, KS: 0.05, KT: 0.08, PT: 0.05, TP: 0.09, IR: 0.06, HT: 0.07, EN: 0.35, TS: 0.12, SA: 0.09, GL: 0.08, LW: 0.08, TI: 0.35, KQ: 6 };

  /* ---------- switches, strongest copy first ----------
     in the kernel: Y endosperm (O orange, Y yellow, y white; they add up over three copies), I blocks aleurone colour, C aleurone colour on (c: off), PR purple/blue (r: red),
     AN how much of it (A full, l light, p pastel), BZ bronze (recessive b), JG jumping gene: speckles and slashes, SU starchy (s: sweet), FL glassy (f: floury)
     of the mother: PC skin (R red, K chinmark stripes, N amber, n clear), CB cob (R red, w white), HC husk (P purple, r red-striped, g green), SK silk (R wine, p pink, g pale green), ST stalk (P purple, R red, g green), JP striped leaves (recessive j), TU a husk round every kernel,
     and five that stay hidden until a plant has two copies: SR starred kernels, ZB zebra leaves, BP bear-paw ears, ZZ kernels in no rows at all, SM a taste for corn smut */
  const DOM = { Y: 'OYy', I: 'Ii', C: 'Cc', PR: 'Pr', AN: 'Alp', BZ: 'Bb', JG: 'Sn', SU: 'Fs', FL: 'Gf', PC: 'RKNn', CB: 'Rw', HC: 'Prg', SK: 'Rpg', ST: 'PRg', JP: 'Jj', TU: 'Tt', SR: 'Ns', ZB: 'Nz', BP: 'Nb', ZZ: 'Nz', SM: 'Nm' };
  const G0 = { Y: 'YY', I: 'ii', C: 'cc', PR: 'PP', AN: 'AA', BZ: 'BB', JG: 'nn', SU: 'FF', FL: 'GG', PC: 'nn', CB: 'ww', HC: 'gg', SK: 'gg', ST: 'gg', JP: 'JJ', TU: 'tt', SR: 'NN', ZB: 'NN', BP: 'NN', ZZ: 'NN', SM: 'NN' };
  const show = (k, a) => DOM[k].indexOf(a[0]) <= DOM[k].indexOf(a[1]) ? a[0] : a[1];

  /* [name, genes away from the default, plant { d ripening days, h height, y yield, eat: 'sweet' to pick young, 'pop', 'flour', kind }, note] */
  const VARS = [
    ['Corn: Glass Gem', { EL: 16, RW: 13, KS: 0.92, KT: 0.05, GL: 1, SA: 0.55, EN: 2.2, Y: 'Yy', C: 'Cc', PR: 'Pr', AN: 'lp', JG: 'Sn', FL: 'GG', PC: 'nn', SK: 'pg', CB: 'ww' }, { d: 45, kind: 'pop' }, 'Every kernel its own jewel: opal, rose, teal and gold on one ear. Bred by a Cherokee farmer in Oklahoma from old family lines. Let it dry on the stalk; it pops.'],
    ['Corn: Painted Mountain', { EL: 17, RW: 10, KS: 1.12, KT: 0.12, GL: 0.25, SA: 0.8, HT: 0.75, Y: 'Oy', C: 'Cc', PR: 'Pr', AN: 'Al', BZ: 'Bb', JG: 'nn', FL: 'fG', PC: 'Nn', CB: 'Rw', SK: 'Rp', ST: 'Rg', HC: 'rg', BP: 'Nb' }, { d: 38, kind: 'flour' }, 'From the cold valleys of Montana: short, tough and quick, in brick, rust, gold and slate. Grinds into soft flour.'],
    ['Corn: Bloody Butcher', { EL: 22, RW: 13, KS: 1.1, KT: 0.8, GL: 0.55, SA: 0.9, HT: 1.25, Y: 'Yy', C: 'cc', PC: 'RR', CB: 'RR', HC: 'rr', SK: 'RR', ST: 'Rg', BP: 'Nb' }, { d: 50, kind: 'flour' }, 'Ox-blood red, dented, on stalks taller than you. A Virginia settlers\' corn from the 1840s for bread and whiskey mash.'],
    ['Corn: Hopi Blue', { EL: 19, RW: 11, KS: 1.1, KT: 0.2, GL: 0.15, SA: 0.85, HT: 0.75, TI: 1.6, Y: 'yy', C: 'CC', PR: 'PP', AN: 'AA', FL: 'ff', PC: 'nn', SK: 'pg', SR: 'Ns' }, { d: 42, kind: 'flour' }, 'Smoky blue flour corn of the desert mesas. Sown deep, needs little water, and stays sweet and nutty in tortillas.'],
    ['Corn: Strawberry Popcorn', { EL: 6.5, RW: 14, KS: 0.72, KT: 0, PT: 0.75, TP: 0.85, GL: 0.9, SA: 0.9, HT: 0.6, EN: 3, Y: 'yy', C: 'cc', PC: 'RR', CB: 'ww', SK: 'Rp', HC: 'gg', KQ: 62 }, { d: 40, kind: 'pop' }, 'Fat little ears the shape and colour of strawberries. Ornamental first, then white popcorn from a red shell.'],
    ['Corn: Oaxacan Green', { EL: 18, RW: 11, KS: 1.08, KT: 0.75, GL: 0.45, SA: 0.6, Y: 'YY', C: 'CC', PR: 'PP', AN: 'pp', PC: 'nn', CB: 'wR', ZB: 'Nz' }, { d: 45, kind: 'flour' }, 'Emerald and jade dent corn grown by the Zapotec for green tamales. The green is blue laid over yellow.'],
    ['Corn: Golden Bantam', { EL: 16, RW: 8, KS: 1.15, KT: 0, GL: 0.75, SA: 0.55, HT: 0.75, EN: 2, Y: 'YY', SU: 'ss', SM: 'Nm', KQ: 58 }, { d: 20, kind: 'sweet' }, 'The sweet corn that made yellow corn respectable, in 1902. Eight broad rows of old-fashioned corn flavour.'],
    ['Corn: Silver Queen', { EL: 21, RW: 15, KS: 1, KT: 0, GL: 0.8, SA: 0.5, HT: 1.05, Y: 'yy', SU: 'ss', ZZ: 'Nz', KQ: 70 }, { d: 22, kind: 'sweet' }, 'Long, slim, snow-white ears, tender and sugary. The one people queue for at farm stands.'],
    ['Corn: Peaches and Cream', { EL: 19, RW: 15, KS: 1, KT: 0, GL: 0.8, SA: 0.5, Y: 'Yy', SU: 'ss', ZZ: 'Nz', KQ: 72 }, { d: 21, kind: 'sweet' }, 'Yellow and white kernels mixed on one ear, about three to one. That is a cross showing its working.'],
    ['Corn: Cherokee White Eagle', { EL: 19, RW: 10, KS: 1.15, KT: 0.7, GL: 0.4, SA: 0.8, HT: 1.05, Y: 'yy', C: 'Cc', PR: 'PP', AN: 'AA', JG: 'SS', CB: 'RR', SR: 'Ns' }, { d: 46, kind: 'flour' }, 'Blue and white on a red cob. Some kernels wear a white eagle where the colour switched off.'],
    ['Corn: Black Aztec', { EL: 17, RW: 9, KS: 1.12, KT: 0, GL: 0.6, SA: 1, HT: 0.85, Y: 'yy', C: 'CC', PR: 'PP', AN: 'AA', SU: 'sF', PC: 'nn' }, { d: 40, kind: 'flour' }, 'White and sweet when young, then jet black as it dries. Eat it early or grind it late.'],
    ['Corn: Japonica Striped', { EL: 12, RW: 12, KS: 0.9, KT: 0.1, GL: 0.7, SA: 0.9, HT: 0.75, LW: 1.15, Y: 'yy', C: 'CC', PR: 'rP', AN: 'AA', PC: 'RN', JP: 'jj', ST: 'RR', SK: 'RR', HC: 'rr', ZB: 'Nz' }, { d: 42, kind: 'pop' }, 'Grown for its leaves: green, white, cream and pink ribbons. The burgundy ears are a bonus.'],
    ['Corn: Kculli Purple', { EL: 15, RW: 10, KS: 1.15, KT: 0.25, GL: 0.4, SA: 1, HT: 0.95, Y: 'yy', C: 'CC', PR: 'PP', AN: 'AA', PC: 'RR', CB: 'RR', HC: 'PP', SK: 'RR', ST: 'PP', KQ: 64 }, { d: 55, kind: 'flour' }, 'Purple to the core: kernels, cob, husk and stalk. Peru has boiled it into chicha morada for thousands of years.'],
    ['Corn: Dakota Black', { EL: 15, RW: 14, KS: 0.72, KT: 0, PT: 0.35, GL: 1, SA: 1, HT: 0.85, EN: 2.4, Y: 'yy', C: 'CC', PR: 'rP', AN: 'AA', PC: 'RR', CB: 'wR', KQ: 78 }, { d: 42, kind: 'pop' }, 'Glossy black-maroon kernels that pop bright white with a nutty crunch.'],
    ['Corn: Pod Corn', { EL: 14, RW: 10, KS: 0.95, KT: 0.2, GL: 0.5, SA: 0.7, HT: 0.9, Y: 'Yy', C: 'Cc', PR: 'Pr', AN: 'Al', TU: 'TT', SK: 'pg', ST: 'Rg' }, { d: 46, kind: 'wild' }, 'An ancient oddity: every kernel sits in a papery husk of its own. Sacred to some, a puzzle to botanists.'],
    ['Corn: Wild Teosinte', { EL: 5, RW: 4, KS: 0.8, KT: 0, PT: 0.9, TP: 0.8, IR: 0.6, GL: 1, SA: 0.5, HT: 1.05, EN: 4, TI: 3, LW: 0.65, TS: 0.7, Y: 'yy', C: 'cC', PR: 'Pr', AN: 'lp', PC: 'KN', TU: 'Tt', ST: 'RP', SK: 'Rp', HC: 'rg', KQ: 12 }, { d: 46, kind: 'wild', y: 0.55 }, 'The wild grass that corn came from. Bushy, with finger-long ears of stony, mottled seeds. Poor to eat, priceless to breed with.'],
    ['Corn: Fiesta', { EL: 20, RW: 13, KS: 1.05, KT: 0.45, GL: 0.6, SA: 0.9, Y: 'Oy', C: 'Cc', PR: 'Pr', AN: 'Al', PC: 'KN', JG: 'nn', CB: 'Rw', HC: 'rP', SK: 'Rp', SM: 'Nm' }, { d: 44, kind: 'pop' }, 'The harvest-door corn: long ears in burnt orange, purple, straw and maroon, with red-striped husks.'],
    ['Corn: Blue Jade', { EL: 13, RW: 12, KS: 0.95, KT: 0, GL: 0.7, SA: 0.65, HT: 0.45, EN: 2.6, TI: 1, Y: 'yy', C: 'CC', PR: 'PP', AN: 'Al', SU: 'ss', PC: 'nn', KQ: 66 }, { d: 22, kind: 'sweet' }, 'A knee-high sweet corn for pots, steel blue when ripe and jade when boiled.'],
  ];
  /* how hard each one is (1 a good first go .. 4 for experts) and what it may hand on in a cross */
  const MORE = {
    'Corn: Glass Gem': [3, 'Every kernel colour going, in pastel, plus glassy skin. Cross it with anything and count the colours in the next ear.'], 'Corn: Painted Mountain': [2, 'Cold-hardy, quick plants and earthy colours, with bronze and amber hiding underneath.'], 'Corn: Bloody Butcher': [2, 'Red skin from the mother. It covers every kernel, so what is hidden below shows only when the skin gene is lost.'],
    'Corn: Hopi Blue': [2, 'Solid blue. Over a yellow parent it turns green; over white it stays blue.'], 'Corn: Strawberry Popcorn': [1, 'Tiny, plump ears and pointed kernels that pop.'], 'Corn: Oaxacan Green': [2, 'Green kernels: pale blue over yellow. Take the yellow away and they turn sky blue.'],
    'Corn: Golden Bantam': [1, 'The sweet gene and rich yellow. Sweetness needs both copies.'], 'Corn: Silver Queen': [1, 'Sweet, long white ears: a clean background for pink and blue.'], 'Corn: Peaches and Cream': [1, 'Already a cross. Save its seed and the yellow and white come apart again.'],
    'Corn: Cherokee White Eagle': [3, 'The jumping gene: speckles, slashes and half-coloured kernels.'], 'Corn: Black Aztec': [2, 'Black kernels with a hidden sweet gene.'], 'Corn: Japonica Striped': [3, 'Ribbon-striped leaves. Both copies are needed, so they skip a generation.'],
    'Corn: Kculli Purple': [4, 'Purple in every part: stalk, husk, cob and kernel. The strongest dye in the family.'], 'Corn: Dakota Black': [2, 'Glossy, near-black popping kernels, with red hidden behind.'], 'Corn: Pod Corn': [4, 'A husk round every kernel. One copy gives a light coat, and it always shows.'],
    'Corn: Wild Teosinte': [4, 'Wild genes: many small ears, side shoots, tough plants and flame-striped seeds.'], 'Corn: Fiesta': [2, 'Flame-striped skin, purple husks and a bit of every colour.'], 'Corn: Blue Jade': [1, 'Short plants for pots, and sweet blue kernels.'],
  };
  const slug = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const PRE = {}; for (const [name, o] of VARS) { const q = {}, g = {}; for (const k in Q) { const v = k === 'LZ' ? Math.log2(o.EL || D0.EL) : o[k] == null ? D0[k] : o[k]; q[k] = [v, v]; } for (const k in G0) g[k] = (o[k] || G0[k]).split(''); PRE[slug('corn_' + name).replace('strawberry', 'ruby')] = { q, g }; }
  const preset = S => JSON.parse(JSON.stringify(PRE[S.id] || PRE.corn_corn_glass_gem));

  /* ---------- the ways a seedling strays ---------- */
  const add = (G, k, d) => { G.q[k] = G.q[k].map(v => clamp(v + d, Q[k][0], Q[k][1])); }, mulq = (G, k, m) => { G.q[k] = G.q[k].map(v => clamp(v * m, Q[k][0], Q[k][1])); }, half = (G, k, a) => { G.g[k] = [a, show(k, G.g[k])]; }, both = (G, k, a) => { G.g[k] = [a, a]; };
  const HID = ['SR', 'ZB', 'BP', 'ZZ', 'SM'];
  const mixed = G => G.g.C[0] !== G.g.C[1] || G.g.PR[0] !== G.g.PR[1];
  const STRAY = [
    ['long-eared', 1, G => add(G, 'LZ', 0.38)], ['stubby', 0.9, G => { add(G, 'LZ', -0.56); add(G, 'RW', 3); }], ['fat-eared', 0.8, G => add(G, 'RW', 5)], ['eight-rowed', 0.7, G => { G.q.RW = [8, 8]; mulq(G, 'KS', 1.12); }], ['tapered', 0.8, G => add(G, 'TP', 0.4)],
    ['crooked-rowed', 0.8, G => add(G, 'IR', 0.45)], ['pointed-kernelled', 0.7, G => { add(G, 'PT', 0.55); G.q.KT = [0, 0]; }], ['dented', 0.7, G => add(G, 'KT', 0.5)], ['glassy', 0.8, G => { add(G, 'GL', 0.4); both(G, 'FL', 'G'); }], ['big-kernelled', 0.7, G => mulq(G, 'KS', 1.2)],
    ['pastel', 1.2, G => { both(G, 'AN', 'p'); half(G, 'C', 'C'); }, mixed], ['jewel-toned', 1.2, G => { G.g.AN = ['A', 'l']; add(G, 'SA', 0.25); }, mixed], ['mostly blue', 0.9, G => { both(G, 'PR', 'P'); both(G, 'C', 'C'); G.g.Y = ['y', 'y']; }, mixed], ['mostly rose', 0.9, G => { both(G, 'PR', 'r'); both(G, 'C', 'C'); }, mixed], ['sea-green', 0.9, G => { both(G, 'PR', 'P'); both(G, 'C', 'C'); both(G, 'Y', 'Y'); G.g.AN = ['l', 'p']; }, mixed],
    ['golden', 0.8, G => { G.g.Y = ['O', 'Y']; }], ['copper-flecked', 0.7, G => { G.g.BZ = ['b', 'b']; half(G, 'C', 'C'); }], ['splashed', 1, G => { half(G, 'JG', 'S'); half(G, 'C', 'C'); }], ['flame-striped', 0.9, G => { G.g.PC = ['K', G.g.PC[1]]; }, G => show('PC', G.g.PC) !== 'R'], ['red-skinned', 0.5, G => { G.g.PC = ['R', 'n']; }, G => show('PC', G.g.PC) !== 'R'], ['amber-skinned', 0.7, G => { G.g.PC = ['N', 'n']; }, G => show('PC', G.g.PC) === 'n'],
    ['purple-stalked', 0.9, G => half(G, 'ST', 'P')], ['wine-silked', 0.9, G => half(G, 'SK', 'R')], ['painted-husked', 0.8, G => half(G, 'HC', 'r')], ['tall', 0.8, G => mulq(G, 'HT', 1.22)], ['short', 0.8, G => mulq(G, 'HT', 0.74)], ['many-eared', 0.7, G => add(G, 'EN', 1.4)], ['tillering', 0.6, G => add(G, 'TI', 1.6)],
  ];
  // called by the crossing engine for every bought seed. r(k): this seed's own numbers
  function stray(p, S, G, r) {
    // the seed itself came off an open-pollinated ear: at a mixed locus it may have drawn two of a kind
    for (const [i, k] of Object.keys(G0).entries()) if (G.g[k][0] !== G.g[k][1] && !HID.includes(k)) { const u = r(700 + i), keep = /glass_gem|fiesta|painted|peaches/.test(S.id) && /^(C|PR|Y)$/.test(k) ? 0.86 : 0.62; if (u > keep) { const a = G.g[k][u > keep + (1 - keep) / 2 ? 1 : 0]; if (keep === 0.86 && a === 'c') continue; if (!/JG|TU/.test(k) || show(k, G.g[k]) === a) G.g[k] = [a, a]; } }
    G.sty = []; const u0 = r(900), n = u0 < 0.42 ? 0 : u0 < 0.84 ? 1 : 2;
    for (let i = 0; i < n; i++) { const L = STRAY.filter(s => !s[3] || s[3](G)), tot = L.reduce((a, s) => a + s[1], 0); let u = r(910 + i) * tot, j = 0; while (j < L.length - 1 && (u -= L[j][1]) > 0) j++; if (!G.sty.includes(L[j][0])) { L[j][2](G); G.sty.push(L[j][0]); } }
  }

  /* ---------- rare finds: only a meeting of genes makes them ---------- */
  const RARES = [
    { k: 'mz_opal', name: 'Fire Opal', val: 1.6, rv: 4, txt: 'Every kernel is glass, with two pastels swimming in it. Strong pastel colour in clear, glassy skin.' },
    { k: 'mz_star', name: 'Starfield', val: 1.55, rv: 4, txt: 'A white star on the crown of every dark kernel. Two copies of a gene that hides in old blue corns.' },
    { k: 'mz_jump', name: 'Jumping Gene', val: 1.5, rv: 4, txt: 'Colour that switches off and on as each kernel grows: freckles, slashes, half-moons. Two copies of the jumping gene and of dark colour, with blue and red both in the family.' },
    { k: 'mz_candy', name: 'Candy Cane', val: 1.45, rv: 2, txt: 'Pink and cream ribbons run through every leaf, on a red stalk. Striped leaves on a purple stalk, with red or purple husks.' },
    { k: 'mz_blackout', name: 'Blackout', val: 1.5, rv: 4, txt: 'Stalk, husk, silk, cob and kernel, all of it ink dark and shining like glass.' },
    { k: 'mz_paw', name: 'Bear Paw', val: 1.4, rv: 3, txt: 'The ear splits at the tip into a paw of small ears. Two copies of a hidden gene.' },
    { k: 'mz_zig', name: 'Shoepeg', val: 1.3, rv: 3, txt: 'No rows at all: slim kernels packed in any old way. Two copies of a hidden gene.' },
    { k: 'mz_gold', name: 'Gold Bar', val: 1.4, rv: 4, txt: 'Solid, glowing orange-gold, clear as amber. All its colour is in the heart of the kernel.' },
    { k: 'mz_zebra', name: 'Zebra', val: 1.35, rv: 1, txt: 'Pale bands cross every leaf like rungs on a ladder. Two copies of a hidden gene.' },
    { k: 'mz_huit', name: 'Huitlacoche', val: 1.5, rv: 4, txt: 'Silver-black smut swells out between the kernels. A farmer sighs; a Mexican cook cheers. This line catches it every time.' },
    { k: 'mz_giant', name: 'Jala Giant', val: 1.35, rv: 3, txt: 'Ears as long as your forearm. More than 29 cm.' },
    { k: 'mz_rainbow', name: 'Rainbow\'s End', val: 1.55, rv: 4, txt: 'Eleven colours or more on one ear, and no two ears alike.' },
  ];
  function rare(G, P) {
    const g = G.g, two = (k, a) => g[k][0] === a && g[k][1] === a, s = k => show(k, g[k]), on = two('C', 'C') && s('I') !== 'I', R = s('PC') === 'R';
    if (two('SM', 'm')) return 'mz_huit'; if (two('BP', 'b')) return 'mz_paw'; if (two('SR', 's') && s('C') === 'C' && !R) return 'mz_star'; if (two('JG', 'S') && on && !R && g.PR[0] !== g.PR[1] && s('AN') !== 'p') return 'mz_jump';
    if (P.japonica && s('HC') !== 'g' && s('ST') === 'P') return 'mz_candy'; if (s('ST') === 'P' && s('HC') === 'P' && R && two('C', 'C') && s('AN') === 'A' && P.GL > 0.7) return 'mz_blackout'; if (two('AN', 'p') && s('C') === 'C' && s('PC') === 'n' && P.GL > 0.92 && P.SA > 0.7 && s('FL') === 'G') return 'mz_opal';
    if (two('ZZ', 'z')) return 'mz_zig'; if (two('ZB', 'z')) return 'mz_zebra'; if (two('Y', 'O') && two('C', 'c') && !R && P.GL > 0.7) return 'mz_gold'; if (P.EL > 29) return 'mz_giant'; if (P.pal && P.pal.filter(x => x.f > 0.04).length >= 11) return 'mz_rainbow'; return null;
  }
  const XOF = { mz_opal: 'opal', mz_star: 'star', mz_jump: 'jump', mz_candy: 'candy', mz_paw: 'paw', mz_zig: 'zig', mz_zebra: 'zebra', mz_huit: 'huit' };

  /* ---------- one kernel ----------
     Colour is built the way it sits in the seed: endosperm at the back, the aleurone's pigment over it, the mother's skin over that. Blue over yellow reads green. */
  const END = [[241, 235, 217], [243, 226, 170], [238, 204, 104], [234, 182, 58]], ORG = [226, 134, 36];
  const ALE = { // [over white, over yellow, how much covers]
    PA: [[42, 42, 76], [36, 46, 50], 0.93], Pl: [[104, 92, 172], [66, 132, 118], 0.8], Pp: [[152, 182, 222], [158, 192, 136], 0.8],
    rA: [[112, 16, 44], [122, 26, 28], 0.92], rl: [[204, 62, 112], [214, 84, 62], 0.82], rp: [[240, 166, 188], [244, 174, 128], 0.8] };
  const BRZ = { P: [112, 70, 46], r: [198, 112, 54] };
  const CN = { PA: ['midnight blue', 'black-green'], Pl: ['violet', 'teal'], Pp: ['sky blue', 'sea green'], rA: ['ruby', 'garnet'], rl: ['rose', 'coral'], rp: ['pink', 'peach'] };
  // sd: which ear, x: a rare look, pol: genes of the pollen parent when it was another plant
  function kernel(G, i, sd, x, pol) {
    const h = k => hashN(sd + i * 53, 8500 + k), M = G.g, F = (pol || G).g, m = (l, k) => M[l][h(k) < 0.5 ? 0 : 1], f = (l, k) => F[l][h(k + 40) < 0.5 ? 0 : 1];
    const y1 = m('Y', 1), y2 = f('Y', 1), dose = (y1 !== 'y' ? 2 : 0) + (y2 !== 'y' ? 1 : 0), or = (y1 === 'O' ? 2 : 0) + (y2 === 'O' ? 1 : 0);
    let e = END[dose]; if (or) e = mix(e, ORG, or / 3 * 0.9);
    const on = show('C', [m('C', 2), f('C', 2)]) === 'C' && show('I', [m('I', 3), f('I', 3)]) !== 'I', pr = show('PR', [m('PR', 4), f('PR', 4)]), an = show('AN', [m('AN', 5), f('AN', 5)]), bz = show('BZ', [m('BZ', 6), f('BZ', 6)]) === 'b';
    const sw = show('SU', [m('SU', 7), f('SU', 7)]) === 's', fl = show('FL', [m('FL', 8), f('FL', 8)]) === 'f', jg = show('JG', [m('JG', 9), f('JG', 9)]) === 'S', sa = (G.q.SA[0] + G.q.SA[1]) / 2;
    let c = e, name = dose === 0 ? 'white' : or > 1 ? 'orange' : dose < 2 ? 'cream' : dose < 3 ? 'yellow' : 'gold', sp = 0, c2 = null, st = 0;
    if (on) { const K = ALE[pr + an], a = bz && an !== 'p' ? BRZ[pr] : mix(K[0], K[1], clamp(dose / 2.4, 0, 1)); c = mix(e, a, K[2] * (0.86 + 0.14 * sa)); name = bz && an !== 'p' ? (pr === 'P' ? 'bronze' : 'copper') : CN[pr + an][dose > 1 ? 1 : 0]; }
    if (on && (jg || x === 'jump') && h(10) < (x === 'jump' ? 0.94 : 0.55)) { sp = x === 'jump' ? 0.45 + h(11) * 0.55 : 0.2 + h(11) * 0.55; c2 = c; c = mix(e, c, 0.08); if (h(12) < 0.28) sp = 2 + h(13); } // colour switches back on in patches: fine freckles, or a whole sector (2+)
    if (x === 'star' && on) st = 0.8 + h(14) * 0.2;
    if (x === 'opal') { const o = [[242, 190, 206], [176, 206, 232], [186, 222, 196], [232, 222, 246], [250, 224, 190]]; c = mix(c, o[Math.floor(h(15) * 5)], 0.55); c2 = o[Math.floor(h(16) * 5)]; }
    // the mother's skin, the same on every kernel
    const pc = show('PC', M.PC); let ch = 0; if (pc === 'R') { c = mix(c, on && an === 'A' ? [44, 12, 22] : [136, 24, 20], 0.72 + 0.16 * sa); if (c2) c2 = mix(c2, [70, 14, 20], 0.8); name = on && an === 'A' ? 'black-maroon' : 'ox-blood'; } else if (pc === 'N') { c = mix(c, [198, 104, 34], 0.34 + 0.2 * sa); if (!on) name = 'amber'; else name = 'russet ' + name; } else if (pc === 'K') { ch = 0.5 + 0.5 * h(17); }
    const L = (h(18) - 0.5) * 0.2, w = (h(19) - 0.5) * 16; c = c.map((v, k) => clamp(v * (1 + L) + (k === 0 ? w : k === 2 ? -w : 0), 0, 255));
    if (fl) c = mix(c, [226, 218, 204], 0.12);
    return { c, c2, sp, st, ch, sw, fl, name, on };
  }
  function palette(G, x, n) { const o = {}; n = n || 90; for (let i = 0; i < n; i++) { const k = kernel(G, i * 7 + 3, 77, x); const e = o[k.name] || (o[k.name] = { n: 0, c: k.c, c2: k.c2, sp: 0, ch: k.ch, st: k.st, k: k.sp }); e.n++; if (k.sp) e.sp++; } return Object.entries(o).sort((a, b) => b[1].n - a[1].n).map(([k, e]) => ({ name: k, f: e.n / n, c: e.c.map(Math.round), c2: e.c2 && e.c2.map(Math.round), sp: +(e.sp / e.n).toFixed(2), ch: e.ch, st: e.st })); }

  const cache = new Map();
  function pheno(G) {
    const key = JSON.stringify([G.q, G.g]); let P = cache.get(key); if (P) return P;
    const v = {}; for (const k in Q) v[k] = (G.q[k][0] + G.q[k][1]) / 2; const s = {}; for (const k in G.g) s[k] = show(k, G.g[k]);
    v.EL = +Math.pow(2, v.LZ).toFixed(1); P = Object.assign({}, v, { L: v.EL, RW: Math.max(4, Math.round(v.RW / 2) * 2), pc: s.PC, sweet: s.SU === 's', floury: s.FL === 'f',
      cob: s.CB === 'R' ? [150, 50, 46] : [226, 212, 176], husk: s.HC, hc: s.HC === 'P' ? [84, 34, 66] : [128, 156, 74], silk: { R: [150, 34, 60], p: [226, 140, 150], g: [214, 218, 140] }[s.SK], sk: s.SK, stk: s.ST, stc: { P: [74, 30, 62], R: [150, 66, 58], g: [110, 146, 66] }[s.ST], japonica: s.JP === 'j', tunic: s.TU === 'T' });
    const k0 = rare(G, P); P.x = XOF[k0] || null; if (P.x === 'paw' || P.x === 'zig') P.RW = Math.min(24, P.RW + 4); if (P.x === 'zig') P.IR = 1; P.pal = palette(G, P.x); P.ripe = P.pal[0].c;
    P.kind = P.sweet ? 'sweet' : P.floury ? 'flour' : P.KT > 0.5 ? 'dent' : P.KS < 0.85 || P.PT > 0.3 ? 'popcorn' : 'flint';
    P.cname = colourName(P); if (cache.size > 200) cache.clear(); cache.set(key, P); return P;
  }
  function colourName(P) {
    if (P.x === 'opal') return 'opal'; const PALE = { cream: 'white', gold: 'yellow' }, a = []; for (const x of P.pal) { const e = PALE[x.name] ? P.pal.find(y => y.name === PALE[x.name] && y !== x) : null, k = e ? PALE[x.name] : x.name, q = a.find(y => y.name === k); if (q) q.f += x.f; else a.push({ name: k, f: x.f, sp: x.sp }); } a.sort((x, y) => y.f - x.f); const big = a.filter(x => x.f > 0.08); // cream next to white, or gold next to yellow, is one colour to the eye
    if (P.pc === 'K') return (big.length > 2 ? 'mixed ' : a[0].name + ' ') + 'flame-striped';
    const spk = a.reduce((t, x) => t + x.sp * x.f, 0) > 0.3 ? 'splashed ' : ''; if (big.length >= 4) return spk + 'rainbow'; if (big.length === 3) return spk + 'tricolour ' + a[0].name; if (big.length === 2) return `${spk}${a[0].name} and ${a[1].name}`; return spk + a[0].name;
  }
  // called by the crossing engine whenever a plant's genes are read
  function apply(p, S, P) { if (window.PHENO) { const h = PHENO.hidden(p, S); if (h.size0 == null) h.size0 = h.size || 1; h.size = +clamp(h.size0 * P.HT / preset(S).q.HT[0], 0.5, 1.7).toFixed(3); } }
  const of = p => { if (!p.ph || !p.ph.gx || !window.CROSS) return null; return p.ph.fx && p.ph.fx.pal ? p.ph.fx : CROSS.attach(p, SIM.species(p.sp)); };
  const cap1 = s => s[0].toUpperCase() + s.slice(1), KIND = { sweet: 'sweet corn', flour: 'flour corn', dent: 'dent corn', popcorn: 'popcorn', flint: 'flint corn' };
  const shortName = P => cap1(`${P.cname} ${P.tunic ? 'pod corn' : KIND[P.kind]}`);

  /* ---------- the ears on one plant ---------- */
  function count(p) { const P = of(p); return P ? clamp(Math.round(P.EN * clamp((p.health || 100) / 85, 0.5, 1)), 1, 5) : 1; }
  function pick(p, j) { // the j-th ear: the top one is the best, lower ones are smaller and less well filled
    const o = CROSS.pick(p, j), h = k => hashN(o.v * 7 + j, 8600 + k), z = k => h(k) + h(k + 40) + h(k + 80) - 1.5, set = clamp((p.fruitSet == null ? 1 : p.fruitSet) * (1 - j * 0.07) + z(1) * 0.05, 0.04, 1);
    return { j, P: Object.assign({}, o.P, { EL: o.P.EL * (1 - j * 0.1) }), set, bow: z(6) * 0.5, v: o.v, late: h(8) * 0.12 + j * 0.05 };
  }
  // the kernels of one ear, row by row: [colour...] or null where no pollen landed. Gaps gather at the tip and in patches.
  function ear(p, j, o) {
    o = o || pick(p, j); const P = o.P, G = p.ph.gx, pol = j === 0 && p.fxX && p.fxX.ok && p.fxX.dad.gx, per = Math.max(5, Math.round(P.EL / (0.44 * P.KS * (P.PT > 0.4 ? 0.85 : 1)))), K = [], sd = o.v;
    for (let r = 0; r < P.RW; r++) for (let k = 0; k < per; k++) { const t = (k + 0.5) / per, patch = hashN(Math.floor(r / 2.5) * 37 + Math.floor(k / 4) + sd, 8650), miss = hashN(r * 97 + k + sd, 8651); const okay = t < 0.03 + o.set * 1.02 - 0.1 * hashN(r + sd, 8652) && miss < 0.25 + o.set * 0.85 && (o.set > 0.8 || patch < o.set + 0.2); K.push(okay ? kernel(G, r * per + k, sd * 977 + j, P.x, pol) : null); }
    return { K, rows: P.RW, per, o, pol: pol ? p.fxX.dad.id : '' }; // the hand-crossed ear already shows the father's colours
  }

  function cardLines(p, S, P, G, gate) {
    if (G.sty && G.sty.length) gate(0, 'Not quite the plant on the packet: a stray', 'seed');
    gate(1, `Stalk: ${{ P: 'purple', R: 'flushed red', g: 'green' }[P.stk]}${P.TI > 1.4 ? ', with side shoots from the base' : ''}`, 'stalk colour');
    if (P.japonica) gate(1, 'Leaves: striped green, white, cream and pink', 'leaf stripes'); if (P.x === 'zebra') gate(1, 'Leaves: pale bands from edge to edge', 'leaf stripes');
    gate(2, `Silks: ${{ R: 'wine red', p: 'pink', g: 'pale green' }[P.sk]}`, 'silk colour');
    gate(3, `Ears: ${count(p)} on this plant, about ${Math.round(P.EL)} cm, ${P.RW} rows${P.IR > 0.6 ? ', very crooked' : P.IR > 0.35 ? ', a little crooked' : ''}`, 'ear shape');
    gate(3, `Husks: ${{ P: 'deep purple', r: 'red-striped', g: 'green' }[P.husk]}`, 'husk colour');
    gate(4, `Kernels: ${P.pal.slice(0, 6).map(x => `${x.name} ${Math.max(1, Math.round(x.f * 100))}%`).join(', ')}${P.pal.length > 6 ? ' and more' : ''}`, 'kernel colours');
    gate(4, `Type: ${KIND[P.kind]}${P.kind === 'popcorn' ? ': hard and glassy, it pops' : P.kind === 'flour' ? ': soft, grinds to fine meal' : P.kind === 'dent' ? ': dimpled crowns, for meal and masa' : P.kind === 'sweet' ? ': pick it while it is milky' : ': hard and glossy, keeps for years'}`, 'corn type');
    if (P.tunic) gate(3, 'Every kernel is wrapped in a husk of its own', 'pod corn');
  }
  const val = P => clamp(1 + (P.pal.filter(x => x.f > 0.05).length - 2) * 0.03 + (P.pc === 'K' ? 0.05 : 0) + (P.GL > 0.85 ? 0.03 : 0) + (P.KQ - 55) * 0.002, 0.95, 1.3);

  window.MAIZE = { is, VARS, MORE, Q, SDV, D0, DOM, G0, preset, stray, pheno, apply, of, show, kernel, palette, count, pick, ear, cardLines, shortName, val, RARES, rare, KIND, hashN, mix };
})();

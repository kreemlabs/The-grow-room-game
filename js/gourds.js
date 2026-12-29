/* Pumpkins and winter squash: every variety, its genes and what the genes look like.
 * Load before library.js, which turns VARS into plants. cropgenes.js hands all this to the shared crossing engine (cross.js).
 *
 * A plant's genes: p.ph.gx = { grp, q: { trait: [a, b] }, g: { locus: [a, b] } }. Traits in q are measured and add up (the plant shows the middle of
 * its two copies); loci in g are colours and switches, where the stronger copy shows. pheno(genes) turns them into P, the one description that the
 * 3D model (gourd3d.js), the cards, the scales and the shows all read. Nothing else decides how a fruit looks, so breeding only has to hand on genes. */
(function () {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const hashN = (i, k) => { let x = Math.imul((i | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((k | 0) + 0x7f4a7c15, 0xc2b2ae35); x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d); x ^= x >>> 12; x = Math.imul(x, 0x297a2d39); x ^= x >>> 15; return (x >>> 0) / 4294967296; };
  const mix = (a, b, t) => a.map((x, i) => Math.round(x + (b[i] - x) * t));
  const is = S => !!(S && S.gourd);

  /* ---------- measured traits: [low, high, what it is] ---------- */
  const Q = {
    LZ: [2.2, 7.3, 'length, as a power of two of cm'], AS: [0.35, 4, 'height against width'], RN: [0, 22, 'number of ribs'], RD: [0, 1, 'rib depth'], SC: [0, 1, 'hollow at the stem'], BC: [0, 1, 'hollow at the blossom end'],
    NK: [0, 1, 'neck'], BN: [0, 1, 'curve of the neck'], PO: [-1, 1, 'where it is widest'], PT: [0, 1, 'pointed ends'], WT: [0, 1, 'warts'], BL: [0, 1, 'blistered skin'], CK: [0, 1, 'corky peanuts'], WG: [0, 1, 'crown of horns'],
    LM: [0, 1, 'lumpiness'], BM: [0, 1, 'powdery bloom'], GL: [0, 1, 'shine'], TH: [0.08, 0.6, 'flesh thickness'], BX: [2, 18, 'sweetness'], VN: [0, 1, 'vine length'], SH: [-1, 1, 'skin shade'], HU: [-1, 1, 'skin hue'], ST: [0.5, 2, 'stem size'], PW: [0, 1, 'strength of the pattern'],
  };
  const D0 = { KG: 3, AS: 0.8, RN: 10, RD: 0.4, SC: 0.5, BC: 0.35, NK: 0, BN: 0, PO: 0, PT: 0, WT: 0, BL: 0, CK: 0, WG: 0, LM: 0.15, BM: 0.1, GL: 0.4, TH: 0.24, BX: 7, VN: 0.6, SH: 0, HU: 0, ST: 1, PW: 0.7 };
  const SDV = { LZ: 0.07, AS: 0.06, RN: 0.7, RD: 0.08, SC: 0.08, BC: 0.08, NK: 0.06, BN: 0.12, PO: 0.08, PT: 0.05, WT: 0.05, BL: 0.05, CK: 0.05, WG: 0.05, LM: 0.1, BM: 0.08, GL: 0.08, TH: 0.02, BX: 1, VN: 0.08, SH: 0.2, HU: 0.22, ST: 0.12, PW: 0.12 };

  /* ---------- switches, strongest copy first ----------
     CH green pigment in the ripe skin: K near-black, G green, S slate, B blue-grey, n none (the warm colours underneath show)
     CA warm pigment: O orange, R scarlet, A gold, T tan, M mahogany, P salmon pink, Y pale yellow, W white
     PA patterns (both copies show): S stripes in the grooves, F flames running from the stem, D speckles, M marbling, C two-tone, H green shoulders, N lacy net, Q every rib its own colour, n none
     P2 the colour of the pattern; TU turban button (recessive t); HL seeds without hulls (recessive h); BU bush plant (B); SL silver-splashed leaves (M); FL flesh: O orange, Y gold, W pale, G green */
  const DOM = { CH: 'KGSBn', CA: 'ORATMPYW', PA: 'QFSCMHDNn', P2: 'kgsbortymlpw', TU: 'Tt', HL: 'Hh', BU: 'Bv', SL: 'Mn', FL: 'OYGW' };
  const show = (k, a) => DOM[k].indexOf(a[0]) <= DOM[k].indexOf(a[1]) ? a[0] : a[1];
  const CH = { K: [30, 42, 30], G: [50, 78, 42], S: [70, 98, 102], B: [108, 142, 150] };
  const CA = { O: [224, 108, 20], R: [204, 52, 20], A: [232, 168, 40], T: [212, 166, 108], M: [146, 84, 44], P: [230, 142, 116], Y: [238, 212, 108], W: [238, 233, 216] };
  const P2 = { k: [32, 44, 30], g: [62, 98, 48], s: [86, 104, 96], b: [118, 148, 156], o: [226, 116, 30], r: [196, 48, 22], t: [212, 170, 116], y: [238, 206, 92], m: [126, 74, 44], l: [240, 232, 200], p: [228, 160, 134], w: [244, 241, 230] };
  const CNAME = { K: 'near-black green', G: 'deep green', S: 'slate', B: 'blue-grey', O: 'orange', R: 'scarlet', A: 'gold', T: 'tan', M: 'mahogany', P: 'salmon pink', Y: 'pale yellow', W: 'white' };
  const C2NAME = { k: 'black-green', g: 'green', s: 'slate', b: 'blue-grey', o: 'orange', r: 'red', t: 'tan', y: 'yellow', m: 'brown', l: 'cream', p: 'pink', w: 'white' };
  const FLESH = { O: [236, 140, 34], Y: [240, 190, 74], W: [240, 226, 176], G: [206, 214, 140] };

  /* ---------- varieties ----------
     [name, species, genes away from the default, plant { d: ripening days, h: plant height x, y: yield x, seed cost }, note]. Two letters for a locus = its two copies. */
  const VARS = [
    ['Pumpkin: Atlantic Giant', 'maxima', { KG: 45, AS: 0.72, RN: 11, RD: 0.3, SC: 0.35, BC: 0.25, LM: 0.75, GL: 0.35, TH: 0.2, BX: 4, VN: 1, ST: 1.9, CH: 'nn', CA: 'OA', PA: 'nn', PW: 0.4 }, { d: 85, y: 1.25, seed: 12, fp: 1.4, fresh: 200 }, 'The show giant. Leave one fruit on the vine, feed it hard and give it room: weight is everything. Slumps under its own load.'],
    ['Pumpkin: Cinderella (Rouge Vif d\'Etampes)', 'maxima', { KG: 6, AS: 0.42, RN: 14, RD: 0.62, SC: 0.85, BC: 0.6, GL: 0.7, BX: 6, CH: 'nn', CA: 'RR', PA: 'nn', P2: 'mr', SH: -0.1 }, { d: 60 }, 'Flat, deep-ribbed and scarlet: the coach from the fairy tale. An old Paris market pumpkin.'],
    ['Pumpkin: Jarrahdale', 'maxima', { KG: 5, AS: 0.5, RN: 13, RD: 0.7, SC: 0.8, BC: 0.55, BM: 0.45, GL: 0.25, TH: 0.34, BX: 9, CH: 'BB', CA: 'OO', PA: 'nn', P2: 'bw' }, { d: 58 }, 'Slate blue, deeply ribbed, thick sweet flesh. The powdery bloom rubs off on your fingers.'],
    ['Squash: Blue Hubbard', 'maxima', { KG: 7, AS: 1.35, RN: 8, RD: 0.1, SC: 0.02, BC: 0, PT: 0.8, WT: 0.35, LM: 0.5, BM: 0.6, GL: 0.15, TH: 0.36, BX: 10, CH: 'BB', CA: 'OO', PA: 'nn', P2: 'bb', ST: 1.3 }, { d: 65 }, 'A pebbled, blue-grey teardrop with pointed ends and a shell so hard it is cracked, not cut. Keeps for half a year.'],
    ['Squash: Red Kuri', 'maxima', { KG: 1.6, AS: 1.12, RN: 6, RD: 0.08, SC: 0.02, BC: 0.08, PT: 0.35, PO: -0.55, GL: 0.55, TH: 0.3, BX: 10, CH: 'nn', CA: 'RO', PA: 'nn', P2: 'rr', VN: 0.45 }, { d: 45 }, 'A small, smooth, red-orange onion of a squash that tastes of chestnuts. The skin is thin enough to eat.'],
    ['Squash: Turk\'s Turban', 'maxima', { KG: 2.2, AS: 0.7, RN: 10, RD: 0.18, SC: 0.35, BC: 0.1, LM: 0.3, GL: 0.6, WT: 0.05, BX: 7, CH: 'nn', CA: 'RO', PA: 'FM', P2: 'lg', TU: 'tt', PW: 0.85 }, { d: 55 }, 'A scarlet cap over a cream and green striped button, no two painted alike.'],
    ['Squash: Kabocha', 'maxima', { KG: 1.8, AS: 0.7, RN: 10, RD: 0.14, SC: 0.3, BC: 0.12, BL: 0.15, GL: 0.4, TH: 0.36, BX: 13, CH: 'KG', CA: 'OO', PA: 'SD', P2: 'bb', PW: 0.4, VN: 0.5 }, { d: 48 }, 'Dark green with pale grooves. Dry, dense and very sweet: the Japanese favourite.'],
    ['Pumpkin: Galeux d\'Eysines', 'maxima', { KG: 6, AS: 0.6, RN: 11, RD: 0.3, SC: 0.5, BC: 0.35, CK: 1, GL: 0.3, TH: 0.33, BX: 10, CH: 'nn', CA: 'PP', PA: 'nn' }, { d: 62 }, 'Salmon pink and crusted with corky "peanuts": sugar pushing out through the skin. The sweeter it is, the more it grows.'],
    ['Pumpkin: Marina di Chioggia', 'maxima', { KG: 5, AS: 0.58, RN: 10, RD: 0.4, SC: 0.5, BC: 0.2, BL: 1, WT: 0.25, LM: 0.35, BM: 0.25, GL: 0.25, TH: 0.34, BX: 11, CH: 'GS', CA: 'OO', PA: 'nn', TU: 'Tt' }, { d: 62 }, 'The bubbled, blue-green "sea pumpkin" of Venice. Ugly outside, the best gnocchi inside.'],
    ['Pumpkin: Queensland Blue', 'maxima', { KG: 5, AS: 0.62, RN: 11, RD: 0.9, SC: 0.65, BC: 0.7, BM: 0.35, GL: 0.25, TH: 0.36, BX: 10, CH: 'SB', CA: 'OO', PA: 'nn', P2: 'ss' }, { d: 62 }, 'Grey-blue with ribs so deep it looks folded. An Australian keeper.'],
    ['Pumpkin: Lumina', 'maxima', { KG: 5, AS: 0.82, RN: 10, RD: 0.3, SC: 0.45, BC: 0.35, GL: 0.55, BX: 6, CH: 'nn', CA: 'WW', PA: 'nn', P2: 'pp' }, { d: 55 }, 'Smooth and bone white, bright orange inside. Strong sun turns it cream, so give it some leaf shade.'],
    ['Squash: Buttercup', 'maxima', { KG: 1.6, AS: 0.68, RN: 10, RD: 0.1, SC: 0.12, BC: 0.05, GL: 0.4, TH: 0.36, BX: 13, CH: 'KG', CA: 'OO', PA: 'SD', P2: 'bl', TU: 'tt', PW: 0.35 }, { d: 50 }, 'Dark green with a small grey cap at the blossom end. Drier and sweeter than most.'],
    ['Squash: Candy Roaster', 'maxima', { KG: 5, AS: 2.3, RN: 8, RD: 0.14, SC: 0.03, BC: 0, PT: 0.45, BN: 0.25, GL: 0.45, LM: 0.3, TH: 0.32, BX: 12, CH: 'nn', CA: 'PT', PA: 'CC', P2: 'bb', PW: 0.8 }, { d: 60 }, 'A long pink banana with a blue-green tip, bred by the Cherokee in the Appalachian mountains.'],
    ['Squash: Boston Marrow', 'maxima', { KG: 5, AS: 1.25, RN: 9, RD: 0.14, SC: 0.02, BC: 0, PT: 0.5, WT: 0.12, LM: 0.35, GL: 0.5, BX: 7, CH: 'nn', CA: 'OR', PA: 'nn', P2: 'rr' }, { d: 55 }, 'The original pie squash: big, orange, lemon-shaped and older than any canned pumpkin.'],
    ['Squash: Waltham Butternut', 'moschata', { KG: 1.8, AS: 2.1, RN: 10, RD: 0.03, SC: 0.04, BC: 0.02, NK: 0.68, BN: 0.08, GL: 0.25, TH: 0.32, BX: 10, CH: 'nn', CA: 'TT', PA: 'nn' }, { d: 58 }, 'The classic tan bell. All the seeds sit in the bulb, so the neck is solid flesh.'],
    ['Squash: Honeynut', 'moschata', { KG: 0.42, AS: 2, RN: 10, RD: 0.05, SC: 0.05, BC: 0.03, NK: 0.62, GL: 0.35, TH: 0.36, BX: 15, CH: 'nn', CA: 'MT', PA: 'nn', SH: 0.15, VN: 0.4 }, { d: 50 }, 'A palm-sized butternut with twice the sugar. It turns from green to burnt orange when it is ready.'],
    ['Pumpkin: Musquée de Provence', 'moschata', { KG: 7, AS: 0.5, RN: 14, RD: 0.85, SC: 0.8, BC: 0.6, BM: 0.3, GL: 0.25, TH: 0.36, BX: 10, CH: 'nn', CA: 'MM', PA: 'HH', P2: 'gg', PW: 0.5 }, { d: 70 }, 'A wheel of deep lobes that ripens from forest green to milk chocolate. Sold by the slice in French markets.'],
    ['Pumpkin: Black Futsu', 'moschata', { KG: 1.4, AS: 0.55, RN: 13, RD: 0.8, SC: 0.7, BC: 0.5, BL: 0.75, WT: 0.3, BM: 0.6, GL: 0.12, TH: 0.36, BX: 11, CH: 'Kn', CA: 'MM', PA: 'nn', P2: 'om', VN: 0.45 }, { d: 55 }, 'Tiny, warty and black under a white frost. Tastes of hazelnuts. Turns chestnut in store.'],
    ['Pumpkin: Long Island Cheese', 'moschata', { KG: 4, AS: 0.5, RN: 12, RD: 0.4, SC: 0.7, BC: 0.55, BM: 0.25, GL: 0.2, TH: 0.33, BX: 9, CH: 'nn', CA: 'TT', PA: 'nn', P2: 'mm', SH: 0.15 }, { d: 62 }, 'Flat, buff and ribbed like a wheel of cheese. The pie pumpkin of old New York.'],
    ['Squash: Tromboncino', 'moschata', { KG: 1.6, AS: 3.8, RN: 8, RD: 0.04, SC: 0.01, BC: 0.02, NK: 0.95, BN: 0.85, GL: 0.4, TH: 0.4, BX: 5, CH: 'nn', CA: 'TY', PA: 'Sn', P2: 'gg', PW: 0.3, VN: 0.85, FL: 'WY' }, { d: 40 }, 'A curling Ligurian trumpet. Pick it young and green like a zucchini, or let it ripen to a tan horn.'],
    ['Pumpkin: Seminole', 'moschata', { KG: 1.8, AS: 0.92, RN: 10, RD: 0.25, SC: 0.25, BC: 0.15, PO: -0.25, BM: 0.3, GL: 0.25, TH: 0.32, BX: 12, CH: 'nn', CA: 'TP', PA: 'nn', VN: 0.95 }, { d: 60 }, 'Grown up trees in the Everglades for centuries. Shrugs off heat, wet and vine borers.'],
    ['Pumpkin: Howden (carving)', 'pepo', { KG: 8, AS: 0.95, RN: 12, RD: 0.36, SC: 0.5, BC: 0.35, GL: 0.5, TH: 0.17, BX: 4, CH: 'nn', CA: 'OO', PA: 'nn', P2: 'gg', ST: 1.4 }, { d: 55 }, 'The Halloween pumpkin: tall, ribbed, with a strong green handle and thin walls that carve well.'],
    ['Pumpkin: Small Sugar', 'pepo', { KG: 2.4, AS: 0.82, RN: 11, RD: 0.28, SC: 0.45, BC: 0.3, GL: 0.5, TH: 0.27, BX: 9, CH: 'nn', CA: 'OO', PA: 'nn', VN: 0.5 }, { d: 48 }, 'The pie pumpkin: small, round and sweet, with smooth flesh and no strings.'],
    ['Pumpkin: Baby Boo', 'pepo', { KG: 0.16, AS: 0.55, RN: 10, RD: 0.72, SC: 0.7, BC: 0.55, GL: 0.55, TH: 0.24, BX: 5, CH: 'nn', CA: 'WW', PA: 'nn', VN: 0.35, ST: 1.2 }, { d: 42 }, 'Ghost-white and small enough to sit in your palm. Sets a dozen on one vine.'],
    ['Pumpkin: Jack Be Little', 'pepo', { KG: 0.2, AS: 0.5, RN: 10, RD: 0.78, SC: 0.75, BC: 0.6, GL: 0.55, TH: 0.26, BX: 6, CH: 'nn', CA: 'OO', PA: 'nn', P2: 'oo', VN: 0.35, ST: 1.2 }, { d: 42 }, 'A pocket pumpkin, bright orange with deep ribs. Dries hard and keeps for a year.'],
    ['Squash: Acorn', 'pepo', { KG: 0.8, AS: 1.1, RN: 10, RD: 0.75, SC: 0.12, BC: 0, PT: 0.55, PO: -0.15, GL: 0.5, TH: 0.26, BX: 7, CH: 'KG', CA: 'OO', PA: 'nn', P2: 'ok', FL: 'YO', BU: 'Bv', VN: 0.2 }, { d: 42 }, 'Dark green, sharply ribbed and pointed. The orange patch marks the side that lay on the ground.'],
    ['Squash: Delicata', 'pepo', { KG: 0.55, AS: 2.35, RN: 10, RD: 0.28, SC: 0.1, BC: 0.1, GL: 0.5, TH: 0.26, BX: 12, CH: 'nn', CA: 'YY', PA: 'SD', P2: 'gg', FL: 'YY', VN: 0.4, PW: 0.9 }, { d: 44 }, 'Cream with green pinstripes in every groove. Thin skin you can eat, flesh like sweet corn.'],
    ['Squash: Spaghetti', 'pepo', { KG: 1.8, AS: 1.55, RN: 10, RD: 0.02, SC: 0.02, BC: 0.02, GL: 0.6, TH: 0.28, BX: 5, CH: 'nn', CA: 'YA', PA: 'nn', FL: 'YW' }, { d: 46 }, 'A smooth yellow barrel. The cooked flesh pulls apart into strands.'],
    ['Squash: Carnival', 'pepo', { KG: 0.8, AS: 0.9, RN: 10, RD: 0.6, SC: 0.25, BC: 0.05, PT: 0.25, GL: 0.55, TH: 0.27, BX: 10, CH: 'nn', CA: 'YW', PA: 'SQ', P2: 'go', FL: 'YO', BU: 'Bv', VN: 0.25, PW: 1 }, { d: 44 }, 'Cream, gold, green and orange in stripes and splashes. The colder the nights, the more orange it paints.'],
    ['Gourd: Crown of Thorns', 'pepo', { KG: 0.25, AS: 1.0, RN: 10, RD: 0.45, SC: 0.1, BC: 0, WG: 1, WT: 0.1, GL: 0.6, TH: 0.14, BX: 2, CH: 'nn', CA: 'YW', PA: 'SM', P2: 'go', VN: 0.5, PW: 0.85 }, { d: 44 }, 'An ornamental gourd with ten blunt horns closing over its tip. No two carry the same paint. Not for eating.'],
    ['Pumpkin: Styrian Oil', 'pepo', { KG: 4, AS: 0.85, RN: 11, RD: 0.24, SC: 0.35, BC: 0.3, GL: 0.45, TH: 0.2, BX: 4, CH: 'Gn', CA: 'OA', PA: 'SM', P2: 'go', HL: 'hh', FL: 'YO', PW: 0.7 }, { d: 55 }, 'Grown for its seeds. They have no hull, are dark green, and press into the thick black oil of Styria.'],
    ['Squash: Pattypan', 'pepo', { KG: 0.35, AS: 0.45, RN: 12, RD: 0.45, SC: 0.1, BC: 0, WG: 0.35, GL: 0.6, TH: 0.3, BX: 4, CH: 'nn', CA: 'WY', PA: 'nn', FL: 'WW', BU: 'BB', VN: 0.05 }, { d: 14, harv: 4 }, 'A little scalloped flying saucer. Pick it young, skin and all, and it keeps on setting.'],
    // zucchini and summer squash: the same species as acorn squash and carving pumpkins, picked young. zuc: grown and drawn as a bush with its fruit round the heart
    ['Zucchini: Black Beauty', 'pepo', { KG: 0.26, AS: 4.4, RN: 5, RD: 0.06, SC: 0, BC: 0.02, GL: 0.75, LM: 0.1, TH: 0.42, BX: 3.5, CH: 'KK', CA: 'OO', PA: 'DD', P2: 'gl', PW: 0.32, FL: 'WY', BU: 'BB', VN: 0.1 }, { d: 8, harv: 5, zuc: 1 }, 'Dark, glossy and generous to a fault. Turn your back for two days and it is a marrow.'],
    ['Zucchini: Golden', 'pepo', { KG: 0.24, AS: 4.6, RN: 5, RD: 0.05, SC: 0, BC: 0.02, GL: 0.75, LM: 0.08, TH: 0.42, BX: 4, CH: 'nn', CA: 'AA', PA: 'nn', P2: 'ly', HU: -0.5, FL: 'WY', BU: 'BB', VN: 0.1 }, { d: 8, harv: 5, zuc: 1 }, 'Bright yellow all the way to its green handle. Easy to spot under the leaves, so none get away.'],
    ['Zucchini: Cocozelle', 'pepo', { KG: 0.3, AS: 5, RN: 10, RD: 0.1, SC: 0, BC: 0.02, GL: 0.6, LM: 0.1, TH: 0.42, BX: 4.5, CH: 'GG', CA: 'YY', PA: 'SS', P2: 'll', PW: 0.75, FL: 'WG', BU: 'Bv', VN: 0.22 }, { d: 8, harv: 5, zuc: 1 }, 'Pinstriped in cream, from Naples. Firm, nutty and made for frying.'],
    ['Zucchini: Romanesco', 'pepo', { KG: 0.28, AS: 5.2, RN: 9, RD: 0.72, SC: 0, BC: 0.02, GL: 0.3, LM: 0.08, TH: 0.42, BX: 5, CH: 'SG', CA: 'YY', PA: 'SD', P2: 'gl', PW: 0.65, SH: 0.1, FL: 'WG', BU: 'BB', VN: 0.2, ST: 1.2 }, { d: 9, harv: 5, zuc: 1 }, 'Fluted like a Roman column, so every slice is a star. The flowers are the best for stuffing.'],
    ['Zucchini: Ronde de Nice', 'pepo', { KG: 0.28, AS: 0.92, RN: 10, RD: 0.05, SC: 0.05, BC: 0.03, GL: 0.5, TH: 0.4, BX: 4, CH: 'GG', CA: 'YY', PA: 'DD', P2: 'll', PW: 0.75, SH: 0.75, FL: 'WG', BU: 'BB', VN: 0.12 }, { d: 7, harv: 5, zuc: 1 }, 'Round, pale and speckled. Hollow it out, fill it, bake it.'],
    ['Zucchini: Eight Ball', 'pepo', { KG: 0.26, AS: 0.95, RN: 8, RD: 0.03, SC: 0.04, BC: 0.02, GL: 0.9, TH: 0.4, BX: 3.5, CH: 'KK', CA: 'OO', PA: 'nD', P2: 'gl', PW: 0.25, FL: 'WY', BU: 'BB', VN: 0.12 }, { d: 7, harv: 5, zuc: 1 }, 'A shiny black billiard ball that happens to be delicious.'],
    ['Zucchini: Golden Globe', 'pepo', { KG: 0.28, AS: 0.92, RN: 10, RD: 0.1, SC: 0.05, BC: 0.02, GL: 0.75, TH: 0.4, BX: 4.5, CH: 'nn', CA: 'AY', PA: 'nH', P2: 'gl', PW: 0.3, HU: -0.6, FL: 'WY', BU: 'BB', VN: 0.12 }, { d: 7, harv: 5, zuc: 1 }, 'Little suns round the heart of the plant.'],
    ['Zucchini: Lebanese (Cousa)', 'pepo', { KG: 0.18, AS: 2.4, RN: 8, RD: 0.03, SC: 0, BC: 0.02, PO: -0.6, GL: 0.55, TH: 0.42, BX: 5, CH: 'GG', CA: 'WY', PA: 'DD', P2: 'll', PW: 0.6, SH: 1, HU: -0.4, FL: 'WW', BU: 'BB', VN: 0.1 }, { d: 7, harv: 5, zuc: 1 }, 'Short, pale and club-shaped, with a sweet, thin skin. The one for stuffing with rice and mint.'],
    ['Zucchini: Trieste White', 'pepo', { KG: 0.2, AS: 3, RN: 8, RD: 0.03, SC: 0, BC: 0.02, PO: -0.35, GL: 0.5, TH: 0.42, BX: 5, CH: 'nn', CA: 'WW', PA: 'nn', P2: 'lg', HU: -0.8, FL: 'WG', BU: 'BB', VN: 0.12 }, { d: 7, harv: 5, zuc: 1 }, 'Almost white, with a breath of green. An old Adriatic favourite.'],
    ['Zucchini: Striata', 'pepo', { KG: 0.32, AS: 4.4, RN: 10, RD: 0.18, SC: 0, BC: 0.02, GL: 0.55, LM: 0.12, TH: 0.42, BX: 4.5, CH: 'GG', CA: 'YY', PA: 'SM', P2: 'lg', PW: 1, SH: 0.35, FL: 'WG', BU: 'Bv', VN: 0.25 }, { d: 8, harv: 5, zuc: 1 }, 'Broad, uneven stripes of dark and light, like wet paint.'],
    ['Zucchini: Tatume', 'pepo', { KG: 0.35, AS: 1.3, RN: 9, RD: 0.05, SC: 0, BC: 0.02, GL: 0.5, TH: 0.36, BX: 5.5, CH: 'GG', CA: 'YO', PA: 'DS', P2: 'll', PW: 0.6, SH: 0.4, FL: 'YW', BU: 'vv', VN: 0.7 }, { d: 9, harv: 5, zuc: 1 }, 'A Mexican landrace on a proper running vine. Shrugs off heat and borers.'],
    ['Squash: Yellow Crookneck', 'pepo', { KG: 0.2, AS: 2.7, RN: 8, RD: 0.04, SC: 0, BC: 0.02, NK: 0.6, BN: 0.65, WT: 0.7, GL: 0.55, TH: 0.36, BX: 5, CH: 'nn', CA: 'AY', PA: 'nn', P2: 'yl', HU: -0.5, FL: 'WY', BU: 'BB', VN: 0.12 }, { d: 7, harv: 5, zuc: 1 }, 'A warty yellow swan. Native growers had it long before anyone wrote it down.'],
    ['Squash: Two-Tone Straightneck', 'pepo', { KG: 0.2, AS: 3.4, RN: 6, RD: 0.03, SC: 0, BC: 0.02, PO: -0.5, GL: 0.65, TH: 0.42, BX: 5, CH: 'nn', CA: 'AY', PA: 'CC', P2: 'gg', PW: 0.95, SH: 0.2, HU: -0.7, FL: 'WY', BU: 'BB', VN: 0.12 }, { d: 7, harv: 5, zuc: 1, seed: 5 }, 'Yellow, dipped in lime green, with a line as clean as masking tape.'],
    ['Gourd: Lakota', 'maxima', { KG: 2.6, AS: 1.15, RN: 8, RD: 0.1, SC: 0.02, BC: 0.05, PO: -0.5, PT: 0.2, GL: 0.5, TH: 0.32, BX: 11, CH: 'nn', CA: 'RO', PA: 'SF', P2: 'kg', PW: 0.8 }, { d: 52 }, 'Scarlet painted with black-green flames. A Plains heirloom that was almost lost.'],
    ['Pumpkin: One Too Many', 'maxima', { KG: 7, AS: 0.85, RN: 11, RD: 0.28, SC: 0.45, BC: 0.35, GL: 0.5, BX: 5, CH: 'nn', CA: 'WW', PA: 'NF', P2: 'po', PW: 0.95 }, { d: 58 }, 'White, laced with pink and orange like bloodshot eyes. The more sun, the wilder the veins.'],
  ];
  /* how hard each one is (1 a good first go .. 4 for experts) and what it may hand on in a cross */
  const MORE = {
    'Pumpkin: Atlantic Giant': [4, 'Sheer size. Cross it with anything and the children get heavier, though walls get thinner and flesh blander.'], 'Pumpkin: Cinderella (Rouge Vif d\'Etampes)': [2, 'Scarlet skin and a flat, ribbed wheel shape. Red over a blue parent can throw mahogany and slate.'],
    'Pumpkin: Jarrahdale': [2, 'The blue-grey skin gene. It hides in the first cross and comes back in the next generation.'], 'Squash: Blue Hubbard': [3, 'Blue skin, pointed ends and a hard, warty shell that keeps for months.'], 'Squash: Red Kuri': [1, 'Red-orange skin, chestnut sweetness and an early, tidy vine.'],
    'Squash: Turk\'s Turban': [2, 'The turban button and wild flames. Both copies are needed for the button to show.'], 'Squash: Kabocha': [2, 'Dense, very sweet flesh and near-black skin.'], 'Pumpkin: Galeux d\'Eysines': [3, 'Pink skin and the corky peanuts. On a dark parent the crust stands out like lace.'],
    'Pumpkin: Marina di Chioggia': [3, 'Blistered, bubbled skin. Paired with warts it makes something out of a deep-sea film.'], 'Pumpkin: Queensland Blue': [3, 'The deepest ribs of all, in slate.'], 'Pumpkin: Lumina': [2, 'White skin: a blank canvas. Any stripe or lace gene shows up brilliantly on it.'],
    'Squash: Buttercup': [2, 'Sweetness, dark skin and a hidden turban gene.'], 'Squash: Candy Roaster': [3, 'Length, pink skin and a blue-dipped tip.'], 'Squash: Boston Marrow': [2, 'Size and a pointed barrel shape without giving up flavour.'], 'Squash: Waltham Butternut': [1, 'The solid neck and steady tan skin.'],
    'Squash: Honeynut': [2, 'The highest sugar here, in a small fruit.'], 'Pumpkin: Musquée de Provence': [3, 'Chocolate skin, deep lobes and green shoulders.'], 'Pumpkin: Black Futsu': [3, 'Black, frosted, warty skin on a palm-sized fruit.'], 'Pumpkin: Long Island Cheese': [2, 'A flat, buff wheel and good keeping.'],
    'Squash: Tromboncino': [2, 'Extreme length and curl. Crossed with a round one, expect gourds shaped like question marks.'], 'Pumpkin: Seminole': [2, 'Tough, heat-proof vines and hidden pink skin.'], 'Pumpkin: Howden (carving)': [1, 'The classic orange, upright shape and a strong handle.'], 'Pumpkin: Small Sugar': [1, 'Sweet, smooth flesh in a neat orange globe.'],
    'Pumpkin: Baby Boo': [1, 'White skin and tiny size: the start of a rainbow of pocket pumpkins.'], 'Pumpkin: Jack Be Little': [1, 'Deep ribs, small size and a dozen fruit on a vine.'], 'Squash: Acorn': [1, 'Dark skin, points and a bush habit that saves space.'], 'Squash: Delicata': [2, 'Pinstripes in the grooves and thin, sweet skin.'],
    'Squash: Spaghetti': [1, 'Stringy, pale flesh. Mostly passed on whether you want it or not.'], 'Squash: Carnival': [2, 'Many colours at once: stripes, speckles, green, gold and orange can all split out in its children.'], 'Gourd: Crown of Thorns': [2, 'The horns. Put them on a white or a black skin and see.'],
    'Zucchini: Black Beauty': [1, 'Glossy black skin and a steady crop. Dark is dominant, so other colours go into hiding first.'], 'Zucchini: Golden': [1, 'Yellow from the first day. What does a yellow pumpkin cross look like? Someone has to find out.'], 'Zucchini: Cocozelle': [2, 'Pinstripes on a long body. Stripes show with one copy.'], 'Zucchini: Romanesco': [3, 'The flutes. On a round partner they make something like a paper lantern.'],
    'Zucchini: Ronde de Nice': [2, 'A round, speckled ball. Cross it with a long one and expect eggs, clubs and pears.'], 'Zucchini: Eight Ball': [2, 'Round and black, with a mirror shine.'], 'Zucchini: Golden Globe': [2, 'Round and gold. Give it stripes and it becomes a lantern.'], 'Zucchini: Lebanese (Cousa)': [2, 'Sweetness and a pale, thin skin.'], 'Zucchini: Trieste White': [2, 'White skin under a hint of green. The palest canvas for any paint.'],
    'Zucchini: Striata': [2, 'Two patterns in one packet: broad stripes and marbling. They often part ways in the grandchildren.'], 'Zucchini: Tatume': [2, 'Vine vigour and heat proofing. Expect longer plants.'], 'Squash: Yellow Crookneck': [2, 'A bent neck and warts. On a dark skin it looks half swan, half dragon.'], 'Squash: Two-Tone Straightneck': [3, 'The dipped tip. It can dip any colour you like in green.'],
    'Pumpkin: Styrian Oil': [3, 'Hull-less seeds. It takes both copies, so look for them in the second generation.'], 'Squash: Pattypan': [1, 'Scalloped edges, white skin and a bush plant that crops early.'], 'Gourd: Lakota': [3, 'Black-green flames over scarlet.'], 'Pumpkin: One Too Many': [4, 'Pink and orange lace. On a blue or white partner, nobody knows what you will get.'],
  };
  // varieties are written down by weight in kg; the gene for size counts length, so that crosses land between their parents
  const cmOf = (kg, as) => 17 * Math.cbrt(kg) * (as > 1 ? Math.pow(as, 0.45) : 1), kgOf = (cm, as) => Math.pow(cm / 17 / (as > 1 ? Math.pow(as, 0.45) : 1), 3);
  const slug = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const OLD = { 'Zucchini: Black Beauty': 'squash_zucchini_black_beauty', 'Zucchini: Golden': 'squash_zucchini_golden' }, idOf = (sp, name) => OLD[name] || slug('squash_' + sp + '_' + name); // the first two zucchini keep their ids, so saves still load
  const PRE = {}; // species id -> genes
  for (const [name, sp, o] of VARS) {
    const q = {}, g = { CH: ['n', 'n'], CA: ['O', 'O'], PA: ['n', 'n'], P2: ['l', 'l'], TU: ['T', 'T'], HL: ['H', 'H'], BU: ['v', 'v'], SL: sp === 'moschata' ? ['M', 'M'] : sp === 'pepo' ? ['M', 'n'] : ['n', 'n'], FL: ['O', 'O'] };
    for (const k in Q) { const v = k === 'LZ' ? Math.log2(cmOf(o.KG || D0.KG, o.AS || D0.AS)) : o[k] == null ? D0[k] : o[k]; q[k] = [v, v]; } for (const k in g) if (o[k]) g[k] = o[k].split('');
    PRE[idOf(sp, name)] = { grp: sp, q, g };
  }
  const preset = S => { const P = PRE[S.id] || PRE.squash_pepo_pumpkin_small_sugar; return JSON.parse(JSON.stringify(P)); };

  /* ---------- the ways a seedling strays from its variety ----------
     About half the seeds in a packet come true. The rest carry one or two of these, so a tray of one variety is a tray of cousins. */
  const add = (G, k, d) => { G.q[k] = G.q[k].map(v => clamp(v + d, Q[k][0], Q[k][1])); }, mulq = (G, k, m) => { G.q[k] = G.q[k].map(v => clamp(v * m, Q[k][0], Q[k][1])); }, one = (G, k, a) => { G.g[k] = [a, G.g[k][0] === a ? G.g[k][1] : show(k, G.g[k])]; };
  const lowNeck = G => G.q.NK[0] < 0.4;
  const STRAY = [
    ['pancake', 1.2, G => { mulq(G, 'AS', 0.72); add(G, 'SC', 0.18); }], ['tall', 1.2, G => mulq(G, 'AS', 1.32)],
    ['pumpkin-ribbed', 1.2, G => { add(G, 'RD', 0.34); add(G, 'RN', 2); }], ['smooth', 1, G => { mulq(G, 'RD', 0.25); add(G, 'GL', 0.2); }],
    ['warty', 1, G => { add(G, 'WT', 0.5); }], ['blistered', 0.7, G => add(G, 'BL', 0.6)], ['peanut-crusted', 0.6, G => add(G, 'CK', 0.55), G => G.grp === 'maxima'],
    ['lopsided', 0.9, G => add(G, 'LM', 0.5)], ['pear-shaped', 0.9, G => add(G, 'PO', -0.6), lowNeck], ['top-heavy', 0.5, G => add(G, 'PO', 0.5), lowNeck], ['pointed', 0.6, G => { add(G, 'PT', 0.5); mulq(G, 'SC', 0.3); mulq(G, 'BC', 0.2); }, lowNeck],
    ['swan-necked', 0.9, G => { add(G, 'BN', 0.55); add(G, 'NK', 0.2); }, G => G.q.NK[0] > 0.4], ['short-necked', 0.8, G => { mulq(G, 'NK', 0.62); mulq(G, 'AS', 0.82); }, G => G.q.NK[0] > 0.4],
    ['green-shouldered', 1, G => { one(G, 'PA', 'H'); one(G, 'P2', 'g'); add(G, 'PW', 0.15); }], ['speckled', 1.1, G => { one(G, 'PA', 'D'); one(G, 'P2', 'l'); add(G, 'PW', 0.2); }], ['striped', 1.1, G => { one(G, 'PA', 'S'); add(G, 'PW', 0.15); }],
    ['flamed', 0.8, G => { one(G, 'PA', 'F'); add(G, 'PW', 0.15); }], ['marbled', 0.9, G => { one(G, 'PA', 'M'); add(G, 'PW', 0.1); }], ['two-tone', 0.8, G => { one(G, 'PA', 'C'); add(G, 'PW', 0.1); }], ['laced', 0.6, G => { one(G, 'PA', 'N'); add(G, 'PW', 0.1); }],
    ['frosted', 0.9, G => add(G, 'BM', 0.5)], ['glossy', 0.7, G => { add(G, 'GL', 0.5); mulq(G, 'BM', 0.2); }], ['pale', 1.1, G => add(G, 'SH', 0.75)], ['deep-coloured', 1.1, G => add(G, 'SH', -0.75)], ['warm-toned', 0.8, G => add(G, 'HU', 0.8)], ['cool-toned', 0.8, G => add(G, 'HU', -0.8)],
    ['oversized', 0.8, G => add(G, 'LZ', 0.18)], ['miniature', 0.8, G => add(G, 'LZ', -0.29)], ['thick-fleshed', 0.8, G => { add(G, 'TH', 0.1); add(G, 'BX', 1.5); }], ['sugary', 0.8, G => add(G, 'BX', 3)], ['bushy', 0.7, G => { G.g.BU[0] = 'B'; mulq(G, 'VN', 0.4); }], ['silver-leafed', 0.8, G => { G.g.SL = ['M', 'M']; }],
  ];
  // now and then a warm-skinned type throws a sister in another colour of the same family
  const SIB = { O: 'RA', R: 'O', A: 'OY', T: 'PM', M: 'T', P: 'TW', Y: 'WA', W: 'YP' };

  // called by the crossing engine for every bought seed. r(k): this seed's own numbers
  function stray(p, S, G, r) {
    G.sty = []; const u0 = r(900), n = u0 < 0.48 ? 0 : u0 < 0.86 ? 1 : 2;
    for (let i = 0; i < n; i++) { const L = STRAY.filter(s => !s[3] || s[3](G)), tot = L.reduce((a, s) => a + s[1], 0); let u = r(910 + i) * tot, j = 0; while (j < L.length - 1 && (u -= L[j][1]) > 0) j++; if (!G.sty.includes(L[j][0])) { L[j][2](G); G.sty.push(L[j][0]); } }
    if (r(920) < 0.12) { const s = SIB[show('CA', G.g.CA)]; if (s) { const a = s[Math.floor(r(921) * s.length)]; G.g.CA = [a, a]; } }
  }

  /* ---------- rare finds: only a meeting of genes makes them ---------- */
  const RARES = [
    { k: 'gd_ghost', name: 'Ghost', val: 1.45, rv: 4, txt: 'Bone white under a cold frost, stem and all. White skin with a heavy powdery bloom.' },
    { k: 'gd_midnight', name: 'Midnight', val: 1.5, rv: 4, txt: 'Black skin with embers of orange down in the grooves. Near-black skin with orange stripes.' },
    { k: 'gd_tiger', name: 'Tiger', val: 1.4, rv: 4, txt: 'Bold, torn stripes from stem to tip, on every fruit. Stripes and flames together, at full strength.' },
    { k: 'gd_harlequin', name: 'Harlequin', val: 1.7, rv: 4, txt: 'Every rib ripens to a colour of its own, like slices from different pumpkins. Two copies of a gene that hides in Carnival.' },
    { k: 'gd_galaxy', name: 'Galaxy', val: 1.55, rv: 4, txt: 'Midnight blue, spattered with cream stars. Near-black skin with pale speckles.' },
    { k: 'gd_ember', name: 'Ember', val: 1.5, rv: 4, txt: 'Dark red flames lick down from the stem over glowing gold. Flames with red paint, on gold or orange skin.' },
    { k: 'gd_witch', name: 'Witch\'s Warts', val: 1.4, rv: 3, txt: 'Knobs on knobs on knobs. Heavy warts over blistered or lumpy skin.' },
    { k: 'gd_bluemoon', name: 'Blue Moon', val: 1.45, rv: 4, txt: 'Powder blue and round as a moon. Blue skin, heavy bloom and hardly a rib.' },
    { k: 'gd_porcelain', name: 'Porcelain', val: 1.5, rv: 4, txt: 'Smooth, pale and glossy as glazed china. Pink or white skin, high shine, no ribs or marks.' },
    { k: 'gd_colossus', name: 'Colossus', val: 1.3, rv: 3, txt: 'It will not stop growing. Fruit that wants to pass 65 kg.' },
    { k: 'gd_crown', name: 'Horned Crown', val: 1.5, rv: 4, txt: 'Curved horns close over the tip, in a colour horns never came in. The horns on dark, blue, red or white skin.' },
    { k: 'gd_swan', name: 'Swan', val: 1.45, rv: 4, txt: 'A long, curling neck in white, blue or black. Neck and curl with any skin but tan.' },
    { k: 'gd_licorice', name: 'Liquorice Stick', val: 1.45, rv: 4, txt: 'A long black baton with deep flutes. Every slice is a black-edged star.' },
    { k: 'gd_candle', name: 'Candlestick', val: 1.45, rv: 4, txt: 'Long, pale and dipped in colour at the tip, like a candle standing in its own wax.' },
    { k: 'gd_disco', name: 'Glitterball', val: 1.45, rv: 4, txt: 'A small gold or white ball, spattered with bright flecks.' },
    { k: 'gd_opera', name: 'Sea Opera', val: 1.6, rv: 4, txt: 'Blisters, corky lace and a turban on one fruit. It looks grown on a reef.' },
  ];
  function rare(G, P) {
    const dark = P.ck === 'K', has = k => P.pats.includes(k), light = P.ck === 'W' || P.ck === 'P';
    if (P.har) return 'gd_harlequin'; if (P.turban && P.BL > 0.45 && P.CK > 0.35) return 'gd_opera'; if (dark && has('S') && P.PW > 0.55 && /[or]/.test(P.p2.join(''))) return 'gd_midnight'; if (dark && has('D') && P.PW > 0.62 && /[lwy]/.test(P.p2.join(''))) return 'gd_galaxy';
    if (has('S') && has('F') && P.PW > 0.93) return 'gd_tiger'; if (has('F') && P.p2[P.pats.indexOf('F') ? 1 : 0] === 'r' && /[AOY]/.test(P.ck) && P.PW > 0.55) return 'gd_ember'; if (P.WG > 0.55 && !/[YAO]/.test(P.ck)) return 'gd_crown';
    if (P.AS > 3.6 && P.NK < 0.4) { if (dark && P.RD > 0.5) return 'gd_licorice'; if (light && has('C') && P.PW > 0.6) return 'gd_candle'; } if (P.KG < 0.5 && P.AS < 1.15 && /[AW]/.test(P.ck) && has('D') && P.PW > 0.6) return 'gd_disco';
    if (P.NK > 0.7 && P.BN > 0.7 && /[WBKSR]/.test(P.ck)) return 'gd_swan'; if (P.ck === 'W' && P.BM > 0.5) return 'gd_ghost'; if (P.ck === 'B' && P.BM > 0.52 && P.RD < 0.32 && P.AS > 0.62 && P.AS < 1.25 && P.PT < 0.4) return 'gd_bluemoon';
    if (light && P.GL > 0.74 && P.RD < 0.3 && !P.pats.length && P.WT < 0.1 && P.BL < 0.1 && P.CK < 0.1) return 'gd_porcelain'; if (P.WT > 0.66 && P.BL + P.LM > 0.9) return 'gd_witch'; if (P.KG > 65) return 'gd_colossus'; return null;
  }

  /* ---------- genes -> looks ---------- */
  const tone = (c, sh, hu) => { let o = c.slice(); if (sh > 0) o = mix(o, [246, 238, 214], sh * 0.34); else o = mix(o, [36, 18, 8], -sh * 0.3); if (hu > 0) o = [Math.min(255, o[0] + 14 * hu), o[1] - 12 * hu, o[2] - 14 * hu]; else o = [o[0] + 14 * hu, o[1] - 3 * hu, Math.min(255, o[2] - 26 * hu)]; return o.map(v => Math.round(clamp(v, 0, 255))); };
  const size = P => { P.L = +Math.pow(2, P.LZ).toFixed(1); P.KG = +kgOf(P.L, P.AS).toFixed(3); }; // length and weight follow the size gene and the shape
  const cache = new Map();
  function pheno(G) {
    const key = JSON.stringify([G.grp, G.q, G.g]); let P = cache.get(key); if (P) return P;
    const v = {}; for (const k in Q) v[k] = (G.q[k][0] + G.q[k][1]) / 2;
    const s = {}; for (const k in G.g) s[k] = show(k, G.g[k]);
    const warm = tone(CA[s.CA], v.SH, v.HU), dark = s.CH !== 'n', c1 = dark ? tone(CH[s.CH], v.SH * 0.7, v.HU * 0.8) : warm;
    const har = G.g.PA[0] === 'Q' && G.g.PA[1] === 'Q', pats = har ? ['Q'] : [...new Set(G.g.PA)].filter(x => x !== 'n' && x !== 'Q'), c2 = tone(P2[G.g.P2[0]], v.SH * 0.5, 0), c3 = tone(P2[G.g.P2[1]], v.SH * 0.5, 0);
    P = Object.assign({}, v, {
      sp: G.grp, har, RN: v.RD < 0.02 ? 0 : Math.max(5, Math.round(v.RN)), ck: dark ? s.CH : s.CA, c1, c2, c3, warm, pats, p2: G.g.P2.slice(),
      un: G.grp === 'moschata' ? [58, 92, 48] : dark ? mix(c1, [70, 110, 52], 0.55) : /[WYP]/.test(s.CA) ? [196, 206, 140] : G.grp === 'maxima' ? [220, 196, 92] : [62, 104, 48],
      flesh: FLESH[s.FL], fk: s.FL, turban: s.TU === 't', hulless: s.HL === 'h', bush: s.BU === 'B', silver: s.SL === 'M',
      ripe: c1, cname: dark ? CNAME[s.CH] : CNAME[s.CA], c2name: C2NAME[G.g.P2[0]], stem: G.grp === 'maxima' ? 'cork' : G.grp === 'moschata' ? 'flare' : 'ridge',
    });
    P.shape = P.NK > 0.4 ? (P.BN > 0.5 ? 'curling trumpet' : 'long-necked bell') : P.WG > 0.6 ? 'horned crown' : P.turban ? 'turban' : P.AS > 3.2 ? 'slim baton' : P.AS > 1.8 ? 'long cylinder' : P.PT > 0.4 ? (P.AS > 1.2 ? 'pointed teardrop' : 'acorn') : P.PO < -0.4 ? 'pear' : P.AS < 0.55 ? 'flat wheel' : P.AS < 0.75 ? 'squat drum' : P.AS > 1.1 ? 'tall barrel' : 'round globe';
    size(P); P.x = { gd_ghost: 'ghost', gd_tiger: 'tiger', gd_galaxy: 'galaxy' }[rare(G, P)] || null;
    if (cache.size > 300) cache.clear(); cache.set(key, P); return P;
  }

  // called by the crossing engine whenever a plant's genes are read
  function apply(p, S, P) {
    const ph = p.ph, R = preset(S).q; if (!ph.yieldMul0) ph.yieldMul0 = ph.yieldMul || 1; ph.yieldMul = +(ph.yieldMul0 * clamp(Math.pow(P.KG / kgOf(Math.pow(2, R.LZ[0]), R.AS[0]), 0.45), 0.65, 1.7)).toFixed(3); // a plant that sets bigger fruit fills them a little better
  }
  const of = p => { if (!p.ph || !p.ph.gx || !window.CROSS) return null; return p.ph.fx && p.ph.fx.c1 ? p.ph.fx : CROSS.attach(p, SIM.species(p.sp)); };
  function shortName(P) {
    const pat = P.x === 'tiger' ? 'tiger' : P.pats.includes('Q') ? 'harlequin' : P.pats.includes('F') ? 'flamed' : P.pats.includes('S') ? 'striped' : P.pats.includes('C') ? 'two-tone' : P.pats.includes('N') ? 'laced' : P.pats.includes('M') ? 'marbled' : P.pats.includes('D') ? 'speckled' : P.pats.includes('H') ? 'green-shouldered' : '';
    const sk = P.WT > 0.55 ? 'warty' : P.CK > 0.5 ? 'crusted' : P.BL > 0.55 ? 'blistered' : P.BM > 0.55 ? 'frosted' : P.RD > 0.7 ? 'deep-ribbed' : '';
    const t = [sk, P.PW > 0.3 ? pat : '', P.cname, P.shape].filter(Boolean).join(' '); return t[0].toUpperCase() + t.slice(1);
  }

  /* ---------- the fruit on one plant ----------
     How many a vine carries follows from how much it has filled and how big its fruit want to be. Each is a sibling: a little bigger, flatter or lumpier. */
  const total = (p, S) => (p.yieldMass || 0) * S.yield.fresh / 1000; // kg on the vine
  function count(p, S) {
    const P = of(p); if (p.stage !== 'fruit') return 0; if (p.gdN && p.gdN.f === (p.harvests || 0) && p.gdN.thin) return 1;
    const pot = Math.max(total(p, S) / clamp(0.25 + 0.75 * clamp((p.ripe || 0) * 1.4, 0, 1), 0.25, 1), 0.01), top = P.KG > 20 ? 1 : P.KG > 4 ? 2 : P.KG > 1.2 ? 4 : P.KG > 0.5 ? 7 : 12;
    return clamp(Math.round(pot / (P.KG * 0.8)), 1, Math.max(1, Math.round(top * (P.bush ? 0.7 : 1))));
  }
  const thin = p => { p.gdN = { f: p.harvests || 0, thin: 1 }; }; // take off all but one: everything goes into it
  // the j-th fruit: the same ones the cut view offers, with its share of the weight
  function pick(p, j) { const o = CROSS.pick(p, j), h = k => hashN(o.v * 7 + j, 9500 + k); return { j, P: o.P, w: clamp(o.P.KG / of(p).KG * (0.92 + h(1) * 0.16) - j * 0.015, 0.4, 1.8), v: o.v, az: h(2), late: h(3) }; }
  // weight in kg of each fruit now
  function weights(p, S) { const n = count(p, S), L = Array.from({ length: n }, (_, j) => pick(p, j)), t = L.reduce((a, x) => a + x.w, 0) || 1, kg = total(p, S); for (const x of L) x.kg = kg * x.w / t; return L; }

  /* ---------- the pheno card ---------- */
  const PAT = { S: c => `${c} stripes down the grooves`, F: c => `${c} flames running from the stem`, D: c => `${c} speckles`, M: c => `marbled with ${c}`, C: c => `${c} towards the tip`, H: c => `${c} shoulders`, N: c => `laced with ${c} veins`, Q: () => 'every rib its own colour' };
  function cardLines(p, S, P, G, gate) {
    if (G.sty && G.sty.length) gate(0, 'Not quite the plant on the packet: a stray', 'seed');
    gate(1, `Habit: ${P.bush ? 'bush: stays in a tidy clump' : P.VN > 0.8 ? 'a long, rambling vine' : P.VN > 0.45 ? 'a running vine' : 'a short vine'}`, 'vine habit');
    gate(1, `Leaves: ${P.silver ? 'splashed with silver along the veins' : 'plain deep green'}`, 'leaf marks');
    gate(3, `Fruit: ${P.shape}${P.RN && P.RD > 0.12 ? `, ${P.RN} ${P.RD > 0.65 ? 'deep' : P.RD > 0.3 ? 'clear' : 'faint'} ribs` : ', no ribs'}`, 'fruit shape');
    { const R = preset(S).q, k0 = kgOf(Math.pow(2, R.LZ[0]), R.AS[0]); gate(3, `Size: ${wt(P.KG)} when it has the vine to itself${P.KG > k0 * 1.35 ? ', big for its variety' : P.KG < k0 * 0.68 ? ', small for its variety' : ''}`, 'fruit size'); }
    const sk = [P.WT > 0.55 ? 'covered in warts' : P.WT > 0.18 ? 'a few warts' : '', P.BL > 0.5 ? 'blistered all over' : P.BL > 0.12 ? 'lightly pebbled' : '', P.CK > 0.3 ? 'crusted with corky peanuts' : '', P.WG > 0.3 ? 'horned' : '', P.BM > 0.5 ? 'heavy powdery bloom' : P.BM > 0.22 ? 'a light bloom' : '', P.GL > 0.7 ? 'glossy' : ''].filter(Boolean);
    gate(3, `Skin: ${sk.length ? sk.join(', ') : 'smooth, satin'}`, 'skin');
    gate(4, `Ripe colour: ${P.cname}${P.PW > 0.25 && P.pats.length ? ', ' + P.pats.map((k, i) => PAT[k](C2NAME[P.p2[Math.min(1, i)]])).join(', ') : ''}`, 'ripe colour');
    gate(5, `Flesh: ${{ O: 'deep orange', Y: 'gold', W: 'pale cream', G: 'green-gold' }[P.fk]}, ${P.TH > 0.32 ? 'thick' : P.TH > 0.22 ? 'medium' : 'thin'} walls, ${sweet(P.BX)}`, 'flesh');
    if (P.hulless) gate(5, 'Seeds: dark green and without hulls, ready to roast or press', 'seeds');
  }
  const sweet = b => b > 13 ? 'very sweet' : b > 9 ? 'sweet' : b > 6 ? 'mild' : 'bland';
  const wt = kg => kg < 1 ? `about ${Math.round(kg * 100) * 10} g` : `about ${kg < 10 ? kg.toFixed(1) : Math.round(kg)} kg`;
  // what a buyer pays extra for: odd colours, patterns and skins, and sweet flesh
  const val = (P, S) => clamp(1 + (P.pats.length && P.PW > 0.5 ? 0.05 : 0) + (P.WT > 0.55 || P.CK > 0.55 || P.BL > 0.6 ? 0.05 : 0) + (P.BX - (S ? preset(S).q.BX[0] : 8)) * 0.02, 0.9, 1.25);

  window.GOURDS = { idOf, is, VARS, MORE, Q, SDV, D0, DOM, preset, stray, pheno, size, apply, of, show, count, thin, pick, weights, total, cardLines, shortName, val, RARES, rare, C2NAME, CNAME, wt, sweet, hashN, mix };
})();

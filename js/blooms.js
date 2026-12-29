/* Flowers and houseplants grown for their looks (roses, orchids and friends).
 *
 * How a bloom looks is written down as a short list of numbers, its traits: pigments, markings, petal count, form, size, leaves, thorns.
 *   SCHEMA[genus][trait] = { d: usual value, lo, hi, sd: how far one seedling strays, n: plain name }
 * Every variety below is just a set of trait values; every plant carries its own copy in p.ph.bloom.t, and js/bloom3d.js draws nothing but
 * those numbers. Breeding only has to hand over new numbers: BLOOM.set(p, S, traits). Colour is made the way petals make it, from pigments,
 * so mixing two parents gives sensible children: an = red-to-blue pigment (how much), hu = which one (0 scarlet, 0.5 crimson to magenta,
 * 1 blue-violet), ca = yellow pigment, gr = green left in the petal. Load after library.js and before looks.js. */
(function () {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, DAY = 24;
  const hash = (a, b) => { let h = Math.imul((a | 0) ^ 0x9e3779b9, 2654435761) ^ Math.imul((b | 0) + 0x7f4a7c15, 2246822519); h ^= h >>> 15; h = Math.imul(h, 3266489917); h ^= h >>> 13; h = Math.imul(h, 668265263); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  const T = (d, lo, hi, sd, n) => ({ d, lo, hi, sd, n });

  /* ---------- pigments to colour ---------- */
  const HU = [[0, [236, 78, 40]], [0.25, [222, 34, 34]], [0.45, [206, 18, 66]], [0.62, [212, 44, 138]], [0.8, [146, 58, 176]], [1, [84, 76, 196]]];
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  function hue(h) { h = clamp(h, 0, 1); for (let i = 1; i < HU.length; i++) if (h <= HU[i][0]) return mix(HU[i - 1][1], HU[i][1], (h - HU[i - 1][0]) / (HU[i][0] - HU[i - 1][0])); return HU[HU.length - 1][1]; }
  function pigment(an, hu, ca, gr) {
    let b = mix([243, 248, 251], [250, 196, 30], clamp(ca, 0, 1)); if (gr > 0) b = mix(b, [138, 186, 86], clamp(gr, 0, 1));
    an = clamp(an, 0, 1); const s = 1 - Math.pow(1 - an, 2.1), a = hue(hu), k = an > 0.7 ? 1 - (an - 0.7) * 2.35 : 1; // a little pigment tints, more saturates, a lot goes nearly black
    return [b[0] * lerp(1, a[0] / 255, s) * k, b[1] * lerp(1, a[1] / 255, s) * k, b[2] * lerp(1, a[2] / 255, s) * k];
  }
  function colourWord(an, hu, ca, gr) {
    if (an > 0.84) return hu > 0.7 ? 'black-violet' : 'black-red'; if (gr > 0.55 && an < 0.35) return 'green';
    if (an < 0.09) return ca > 0.6 ? 'golden yellow' : ca > 0.3 ? 'lemon' : ca > 0.12 ? 'cream' : gr > 0.25 ? 'greenish white' : 'pure white';
    if (ca > 0.45) return an > 0.6 ? 'flame red' : an > 0.32 ? (hu > 0.6 ? 'copper' : 'orange') : hu > 0.6 ? 'buff' : 'apricot';
    if (ca > 0.2 && an < 0.45) return hu > 0.6 ? 'dusky peach' : 'salmon';
    if (hu > 0.9) return an > 0.55 ? 'deep blue-violet' : an > 0.25 ? 'lavender blue' : 'ice blue'; if (hu > 0.72) return an > 0.55 ? 'royal purple' : an > 0.25 ? 'lilac' : 'pale mauve';
    if (hu > 0.53) return an > 0.55 ? 'magenta' : an > 0.25 ? 'rose pink' : 'shell pink'; if (hu > 0.33) return an > 0.6 ? 'crimson' : an > 0.3 ? 'cherry pink' : 'blush';
    return an > 0.55 ? 'scarlet' : an > 0.28 ? 'coral' : 'pale coral';
  }

  /* ---------- traits ---------- */
  const COL = { // shared by everything that has petals
    an: T(0.5, 0, 1, 0.17, 'red-blue pigment'), hu: T(0.5, 0, 1, 0.13, 'pigment shade'), ca: T(0.08, 0, 1, 0.13, 'yellow pigment'), gr: T(0, 0, 1, 0.04, 'green in the petal'),
    eye: T(0, 0, 0.8, 0.02, 'eye size'), eya: T(0.85, 0, 1, 0.1, 'eye depth'), eyh: T(0.55, 0, 1, 0.1, 'eye shade'), edge: T(0, -1, 1, 0.12, 'edge'), str: T(0, 0, 1, 0, 'stripes'), vein: T(0.12, 0, 1, 0.12, 'veining'),
    spt: T(0, 0, 1, 0, 'spots'), grad: T(0, -1, 1, 0.2, 'shading'), rev: T(0.15, 0, 1, 0.16, 'pale reverse'), tes: T(0, 0, 1, 0, 'netting'), claw: T(0.14, 0, 0.7, 0.1, 'glow at the base'),
    sc: T(0.4, 0, 1, 0.2, 'scent strength'), sn: T(0.5, 0, 1, 0.25, 'scent kind'), sz: T(1, 0.35, 2, 0.1, 'bloom size') };
  const SCHEMA = {
    rose: Object.assign({}, COL, {
      np: T(35, 5, 120, 9, 'petals'), hc: T(0.6, 0, 1, 0.22, 'high pointed centre'), qu: T(0, 0, 1, 0.14, 'quartered centre'), cup: T(0.4, 0, 1, 0.16, 'cupping'), ruf: T(0.25, 0, 1, 0.14, 'ruffle'), pt: T(0.35, 0, 1, 0.15, 'pointed petals'),
      cl: T(1.4, 1, 14, 0.9, 'blooms per stem'), th: T(0.6, 0, 1.6, 0.3, 'thorns'), moss: T(0, 0, 1, 0, 'mossy buds'), lred: T(0.35, 0, 1, 0.2, 'red new leaves'), age: T(0, 0, 1, 0, 'colour change with age'), half: T(0, 0, 1, 0, 'split colour'), prol: T(0, 0, 1, 0, 'bloom in bloom') }),
    orchid: Object.assign({}, COL, {
      lan: T(0.7, 0, 1, 0.16, 'lip pigment'), lhu: T(0.6, 0, 1, 0.12, 'lip shade'), lca: T(0.3, 0, 1, 0.18, 'lip yellow'), lsz: T(1, 0.5, 2, 0.14, 'lip size'), lruf: T(0.3, 0, 1, 0.14, 'lip ruffle'), pw: T(1, 0.35, 1.5, 0.1, 'petal width'), pru: T(0.15, 0, 1, 0.12, 'petal ruffle'), rfx: T(0, -1, 1, 0.16, 'reflex'), twi: T(0, 0, 1, 0.06, 'petal twist'),
      spl: T(0, 0, 1, 0, 'splash'), pel: T(0, 0, 1, 0, 'extra lips'), nf: T(8, 1, 40, 2, 'blooms per spike'), ns: T(1, 1, 4, 0.35, 'spikes'), br: T(0, 0, 1, 0.1, 'branching'), mot: T(0.1, 0, 1, 0.14, 'mottled leaves'), lred: T(0.15, 0, 1, 0.16, 'red leaf backs') }),
  };
  const def = (g, over) => { const o = {}; for (const k in SCHEMA[g]) o[k] = over && over[k] != null ? over[k] : SCHEMA[g][k].d; return o; };

  /* what a seedling may throw that its parents hid. p: chance per seed; f changes its traits; t: what you see */
  const r01 = (a, b, u) => a + (b - a) * u;
  const RARE = {
    rose: [
      { k: 'painter', n: 'Painter', p: 0.05, t: 'Every petal is brushed with its own broken stripes; no two are alike.', f: (t, u) => { t.str = r01(0.45, 0.9, u); t.an = Math.min(t.an, 0.1); } },
      { k: 'halo', n: 'Halo', p: 0.04, t: 'A dark ring burns at the heart of the flower, a trait from desert roses.', f: (t, u) => { t.eye = r01(0.34, 0.6, u); t.eya = 0.92; t.eyh = r01(0.4, 0.7, u); t.an *= 0.55; t.np = Math.min(t.np, 24); t.claw = 0; } },
      { k: 'midnight', n: 'Midnight', p: 0.025, t: 'So much pigment that the velvet petals read black until light comes through them.', f: t => { t.an = 0.95; t.hu = clamp(t.hu, 0.38, 0.6); t.ca = 0; t.grad = 0.2; t.rev = 0.1; t.lred = 0.9; } },
      { k: 'chameleon', n: 'Chameleon', p: 0.035, t: 'Opens yellow and blushes through coral to crimson as it ages, so one bush wears four colours at once.', f: (t, u) => { t.age = 1; t.ca = r01(0.6, 0.9, u); t.an = 0.06; t.hu = 0.32; } },
      { k: 'janus', n: 'Janus', p: 0.012, t: 'A chimera: each bloom is split down the middle, one colour on each side.', f: (t, u) => { t.half = r01(0.4, 0.95, u); if (t.an > 0.55) t.half = -t.half; } },
      { k: 'emerald', n: 'Emerald', p: 0.012, t: 'The petals have turned back into leaves: a green rose that lasts for weeks.', f: t => { t.gr = 1; t.an = 0.05; t.ca = 0.08; t.pt = 1; t.np = Math.max(40, t.np); t.edge = 0.35; t.ruf = 0.7; } },
      { k: 'moss', n: 'Mossback', p: 0.03, t: 'Buds and stalks are furred with sticky green moss that smells of pine when you rub it.', f: t => { t.moss = 1; t.th = Math.max(t.th, 1.1); } },
      { k: 'matryoshka', n: 'Matryoshka', p: 0.01, t: 'A second rose pushes up through the middle of the first.', f: t => { t.prol = 1; } },
      { k: 'silk', n: 'Silkstem', p: 0.04, t: 'Not one thorn from root to bud.', f: t => { t.th = 0; } },
      { k: 'thunder', n: 'Thundercloud', p: 0.02, t: 'Smoky lavender-grey with a brown edge, the closest a rose gets to blue.', f: t => { t.hu = 0.9; t.an = 0.34; t.ca = 0.16; t.edge = 0.5; t.sc = 0.9; } } ],
    orchid: [
      { k: 'alba', n: 'Alba', p: 0.03, t: 'No red pigment anywhere: pure white and green, down to the leaf backs.', f: t => { t.an = t.lan = 0; t.str = t.spt = t.spl = t.eye = t.tes = 0; t.gr = Math.max(t.gr, 0.18); t.lred = 0; t.lca = 0.4; } },
      { k: 'coerulea', n: 'Coerulea', p: 0.022, t: 'The rare blue form that collectors pay for.', f: t => { t.hu = t.lhu = 1; t.ca = 0; t.an = clamp(t.an, 0.25, 0.55); t.lan = 0.8; } },
      { k: 'harlequin', n: 'Harlequin', p: 0.035, t: 'Ink-dark blotches run together over a pale ground, different on every flower.', f: (t, u) => { t.spt = r01(0.75, 1, u); t.an = Math.min(t.an, 0.14); t.tes = 0; } },
      { k: 'peloric', n: 'Peloric', p: 0.02, t: 'The two petals are trying to be lips, so each flower has three.', f: (t, u) => { t.pel = r01(0.6, 1, u); } },
      { k: 'splash', n: 'Splash', p: 0.03, t: 'The petal tips are flared with the lip\'s own colour, like a brush pressed down.', f: (t, u) => { t.spl = r01(0.6, 1, u); if (t.lan < 0.5) t.lan = 0.7; } },
      { k: 'inkwell', n: 'Inkwell', p: 0.015, t: 'So dark it looks black, with a wine glow against the light.', f: t => { t.an = 0.96; t.hu = 0.55; t.ca = 0; t.gr = 0; t.lan = 0.93; } },
      { k: 'candy', n: 'Candycane', p: 0.03, t: 'Crisp stripes follow every vein from the heart to the rim.', f: (t, u) => { t.vein = 1; t.an = r01(0.1, 0.25, u); } },
      { k: 'cascade', n: 'Cascade', p: 0.025, t: 'Two or three branched spikes at once, bent low with flowers.', f: t => { t.ns = Math.max(3, t.ns); t.br = 1; t.nf *= 1.4; } },
      { k: 'giantlip', n: 'Big Lip', p: 0.02, t: 'A huge, flared lip takes over the flower.', f: t => { t.lsz = 1.75; t.lruf = 0.8; t.lan = Math.max(0.6, t.lan); } } ],
  };
  // smaller surprises: hidden traits that surface in some seedlings
  const THROW = { rose: [['str', 0.05, 0.3, 0.6], ['eye', 0.05, 0.2, 0.4], ['edge', 0.1, 0.45, 1], ['rev', 0.1, 0.6, 1], ['qu', 0.1, 0.5, 1], ['cl', 0.08, 4, 10], ['age', 0.04, 0.4, 0.7]],
    orchid: [['spt', 0.1, 0.25, 0.7], ['vein', 0.12, 0.5, 0.9], ['edge', 0.1, -1, -0.5], ['eye', 0.08, 0.2, 0.45], ['spl', 0.05, 0.35, 0.6], ['mot', 0.12, 0.5, 1]] };

  /* ---------- in words ---------- */
  const SCN = { rose: ['damask and honey', 'clove and old velvet', 'myrrh and pear', 'raspberry and wine', 'lemon zest and violet', 'tea leaf and apricot'], orchid: ['clean soap and lily', 'clove and pepper', 'green apple', 'jasmine and vanilla', 'cocoa and orange peel'] };
  const scent = (t, S) => { if (t.sc < 0.12) return null; const L = SCN[S.bloom]; return L[Math.min(L.length - 1, Math.floor(t.sn * L.length))]; };
  const cap1 = s => s.charAt(0).toUpperCase() + s.slice(1);
  const FORM = {
    rose: t => t.np < 9 ? 'single' : t.np < 20 ? 'semi-double' : t.qu > 0.5 ? (t.np > 90 ? 'packed rosette' : 'quartered cup') : t.hc > 0.6 ? 'high-pointed' : t.np > 70 ? 'full globe' : t.cup > 0.6 ? 'cupped' : 'loose double',
    orchid: t => t.pel > 0.4 ? 'three-lipped' : t.pw > 1.12 ? 'full, round' : t.pw < 0.8 ? 'starry' : 'open' };
  function marks(t) {
    const m = []; if (t.half) m.push('split half and half'); if (t.str > 0.2) m.push(t.str > 0.55 ? 'boldly striped' : 'flecked with stripes'); if (t.spt > 0.15) m.push(t.spt > 0.72 ? 'blotched' : 'freckled'); if (t.eye > 0.15) m.push('dark-eyed'); if (t.pli > 0.3) m.push('stitched round the edge'); if (t.chi > 0.4) m.push('pinwheel-striped'); if (t.obk > 0.3) m.push('green-edged'); if (t.dip > 0.4) m.push('white-tipped'); if (t.gold > 0.4) m.push('gold-edged'); if (t.tes > 0.4) m.push('netted'); if (t.spl > 0.3) m.push('splashed at the tips');
    if (t.vein > 0.65) m.push('striped along the veins'); else if (t.vein > 0.35) m.push('veined'); if (t.edge > 0.4) m.push('dark-edged'); else if (t.edge < -0.4) m.push('white-edged'); if (t.age > 0.3) m.push('changing colour as it ages'); if (t.rev > 0.65) m.push('pale behind'); return m;
  }

  /* ---------- the plants ---------- */
  const E = (temp, night, rh, vpd, ppfd, ec, npk) => ({ temp, night, rh, vpd, ppfd, ec, npk: { n: npk[0], p: npk[1], k: npk[2], ca: npk[3] } });
  const GENUS = {
    rose: {
      cat: 'Flowers', sim: { family: 'Rosaceae', lifecycle: 'fruiting', start: 'rooted bush', seedCost: 18, footprint: 0.3,
        photo: { flowerAtDay: 24, setDays: 13, ripenDays: 11, pollination: 'none', harvests: 12 },
        stages: { seedling: E([14, 21, 27], 15, [50, 70], [0.6, 1.0], [150, 280, 650], [0.7, 1.2], [1, 0.7, 0.9, 0.8]), veg: E([14, 22, 28], 15, [45, 65], [0.7, 1.2], [300, 550, 1100], [1.2, 1.8], [1.2, 0.6, 1, 0.9]), flower: E([13, 21, 28], 15, [40, 62], [0.8, 1.3], [350, 650, 1200], [1.4, 2.0], [0.9, 0.9, 1.4, 1]), fruit: E([13, 21, 28], 15, [40, 62], [0.8, 1.3], [350, 650, 1200], [1.4, 2.0], [0.9, 0.9, 1.4, 1]) },
        ph: { soil: [6.0, 6.8], coco: [5.7, 6.3], hydro: [5.6, 6.2] }, growth: { lue: 0.46, isat: 1000, sla: 0.026, heightA: 17, heightB: 0.36, stretch: 1, internodeHours: 60, maxNodes: 26, startMass: 14 },
        yield: { part: 'fruit', label: 'Cut roses', hi: 0.34, unit: 'g fresh', fresh: 6, price: 0.05 }, risks: { botrytis: 0.7, mildew: 1.3, tipburn: 0, ber: 0 }, training: ['pinch', 'defoliate', 'stake'],
        morph: { leaf: 'pinnate', phyllo: 'alternate', leafColor: [44, 92, 42], flower: 'bloom', branchiness: 1, fruit: { shape: 'daisy', size: 9, color: [200, 40, 70] } } },
      raw: { kind: 'seed', days: 62, cost: 3, note: 'Roses never come true from seed: every seedling is its own flower. That is how every named rose began.' },
      look: { habit: 'clump', stems: 6, estab: 60, spread: 0.42, rise: 0.4, woody: 0.55, bark: [112, 104, 72], sr: 1.9, leaf: 'serrB', pairs: 2, cm: 17, col: [40, 88, 42], under: [104, 136, 92], uk: 0.5, gloss: 0.55, droop: 0.2, nodeCm: 3.6, up: 1.1, side: 0.9, sideL: 1.7, bare: 0.12, whorl: 1, seed: { k: 'tear', cm: 0.4, col: [196, 160, 110] }, germ: 18, dicot: 1 },
      notes: ['Cut each bloom just above a leaf with five leaflets and the bush flowers again in about four weeks.', 'Black spot and mildew love still, wet air: keep a fan moving and water the soil, not the leaves.'] },
    orchid: {
      cat: 'Flowers', sim: { family: 'Orchidaceae', lifecycle: 'fruiting', start: 'grown division', seedCost: 32, footprint: 0.16,
        photo: { flowerAtDay: 40, setDays: 26, ripenDays: 12, pollination: 'none', harvests: 12 },
        stages: { seedling: E([19, 25, 31], 19, [60, 80], [0.4, 0.8], [50, 110, 300], [0.3, 0.6], [1, 0.8, 1, 0.8]), veg: E([18, 25, 31], 18, [55, 75], [0.5, 1.0], [80, 200, 480], [0.5, 1.0], [1.1, 0.8, 1, 0.8]), flower: E([16, 23, 30], 16, [50, 72], [0.5, 1.1], [90, 220, 500], [0.5, 1.0], [0.8, 1.1, 1.2, 0.8]), fruit: E([16, 23, 30], 16, [50, 72], [0.5, 1.1], [90, 220, 500], [0.5, 1.0], [0.8, 1.1, 1.2, 0.8]) },
        ph: { soil: [5.5, 6.5], coco: [5.5, 6.3], hydro: [5.5, 6.2] }, growth: { lue: 0.62, isat: 420, sla: 0.018, heightA: 2.75, heightB: 0.6, stretch: 1, internodeHours: 200, maxNodes: 12, startMass: 16 },
        yield: { part: 'fruit', label: 'Orchid sprays', hi: 0.5, unit: 'g fresh', fresh: 7, price: 0.4 }, risks: { botrytis: 0.6, mildew: 0.1, tipburn: 0, ber: 0 }, training: ['stake'],
        morph: { leaf: 'strap', phyllo: 'rosette', leafColor: [62, 112, 48], flower: 'bloom', branchiness: 0, fruit: { shape: 'daisy', size: 8, color: [220, 120, 190] } } },
      raw: { kind: 'seed', days: 540, cost: 6, note: 'Orchid seed is finer than dust and is raised in a sterile flask. It takes well over a year to flower, but every seedling is new.' },
      look: { habit: 'bloom', cm: 22, col: [62, 112, 48], gloss: 0.7, seed: { k: 'round', cm: 0.12, col: [226, 206, 150] }, germ: 21, mono: 1 },
      notes: ['Give bright shade, not direct sun: ordinary crop lighting burns the leaves.', 'Let the mix nearly dry between waterings. Cooler nights set the flower spikes.'] },
  };
  // [genus, id, name, latin, traits, note, extras]. Colours are pigments, so read them as an recipe.
  const R = (id, n, t, note, x) => ['rose', id, n, 'Rosa \u00d7 hybrida', t, note, x], O = (id, n, lat, kind, t, note, x) => ['orchid', id, n, lat, t, note, Object.assign({ kind }, x)];
  const LIST = [
    R('r01', 'Rose: Velvet Cassock', { an: 0.86, hu: 0.42, claw: 0, np: 38, hc: 0.95, cup: 0.3, pt: 0.5, sz: 1.1, sc: 0.8, sn: 0.1, lred: 0.7 }, 'Black-crimson velvet on long stems: a tall, pointed bud that opens slowly. Old damask scent.'),
    R('r02', 'Rose: Apricot Parasol', { an: 0.11, hu: 0.34, ca: 0.4, np: 85, hc: 0.05, qu: 0.95, cup: 0.8, ruf: 0.4, pt: 0.05, sz: 1.15, grad: -0.5, sc: 0.85, sn: 0.45, cl: 2.2 }, 'Deep, quartered cups packed with silk, apricot at the heart and cream at the rim.'),
    R('r03', 'Rose: Tiger Lantern', { an: 0.03, hu: 0.14, ca: 0.62, str: 0.6, np: 26, hc: 0.4, cup: 0.5, cl: 3.5, sz: 0.85, sc: 0.35, sn: 0.8 }, 'Flame stripes splashed over yellow. No two petals are painted the same.'),
    R('r04', 'Rose: Lilac Telegram', { an: 0.32, hu: 0.86, np: 32, hc: 0.85, pt: 0.4, rev: 0.4, sz: 1.05, sc: 0.95, sn: 0.75, edge: 0.3 }, 'Silver-lilac with a darker rim and a lemon scent you can smell across the room.'),
    R('r05', 'Rose: Moonwater', { an: 0.01, hu: 0.4, ca: 0.02, gr: 0.1, np: 45, hc: 0.7, cup: 0.5, sz: 1.2, sc: 0.3, sn: 0.3, lred: 0.05 }, 'Cool white with a breath of green in the folds.'),
    R('r06', 'Rose: Owl\'s Eye', { an: 0.26, hu: 0.6, eye: 0.42, eya: 0.93, eyh: 0.55, np: 8, hc: 0, cup: 0.35, cl: 4, sz: 0.75, claw: 0, sc: 0.2, sn: 0.5, ruf: 0.4 }, 'Nearly single, pale pink, with a dark plum eye round golden stamens.'),
    R('r07', 'Rose: Sunday Marmalade', { an: 0.55, hu: 0.08, ca: 0.8, rev: 0.95, np: 30, hc: 0.55, cl: 5, sz: 0.8, th: 0.9, sc: 0.4, sn: 0.8 }, 'Hot orange inside, butter yellow behind, in big jolly bunches.'),
    R('r08', 'Rose: Old Cathedral', { an: 0.6, hu: 0.7, np: 110, hc: 0, qu: 1, cup: 0.15, pt: 0, sz: 0.95, grad: 0.4, vein: 0.35, sc: 1, sn: 0.05, th: 0.35, cl: 2.5, lred: 0.15 }, 'A flat, packed rosette in stained-glass purple with a green button eye. The strongest scent here.', { latin: 'Rosa gallica' }),
    R('r09', 'Rose: Hedge Sweetheart', { an: 0.24, hu: 0.56, np: 5, hc: 0, cup: 0.2, claw: 0.45, sz: 0.62, cl: 3, th: 1.3, sc: 0.45, sn: 0.5, pt: 0, grad: 0.4 }, 'Five heart-shaped petals and a crown of gold: the wild rose of country lanes. Best parent for new blood.', { latin: 'Rosa canina' }),
    R('r10', 'Rose: Pocket Comet', { an: 0.7, hu: 0.25, edge: -0.95, np: 28, hc: 0.8, sz: 0.4, cl: 4.5, th: 0.3, pt: 0.5, sc: 0.1 }, 'A miniature no taller than a mug: scarlet petals dipped in white.', { small: 0.45 }),
    R('r11', 'Rose: Smoke Signal', { an: 0.3, hu: 0.8, ca: 0.5, np: 24, hc: 0.45, ruf: 0.75, edge: 0.65, sz: 1, sc: 0.6, sn: 0.35, grad: 0.35, vein: 0.3 }, 'Burnt copper and cocoa with a ruffled, darker edge. Looks antique the day it opens.'),
    R('r12', 'Rose: Ladder to Lisbon', { an: 0.36, hu: 0.5, np: 48, qu: 0.6, hc: 0.1, cup: 0.7, cl: 9, sz: 0.62, sc: 0.55, sn: 0.45, th: 0.8, grad: -0.35 }, 'A tall rambler that hangs its small pink pompoms in clusters. Give it a stake.', { tall: 1.5 }),
    O('o01', 'Moth orchid: Snow Moth', 'Phalaenopsis amabilis', 'phal', { an: 0, vein: 0, lan: 0.1, lca: 0.8, pw: 1.25, nf: 9, sz: 1.1, sc: 0.1 }, 'Broad white wings on an arching spike. The easiest orchid to keep happy.'),
    O('o02', 'Moth orchid: Sakura Moth', 'Phalaenopsis hybrid', 'phal', { an: 0.42, hu: 0.63, lan: 0.85, lhu: 0.58, lca: 0.2, pw: 1.25, vein: 0.4, nf: 10, edge: -0.4, lred: 0.6 }, 'Pink with a pale rim, fine veins and a magenta lip.'),
    O('o03', 'Moth orchid: Leopard Moth', 'Phalaenopsis hybrid', 'phal', { an: 0.05, hu: 0.36, ca: 0.6, spt: 0.5, lan: 0.75, lhu: 0.5, pw: 1.05, nf: 7, sz: 0.85, sc: 0.6, sn: 0.3 }, 'Yellow, freckled in dark red, with a spicy scent in the morning.'),
    O('o04', 'Moth orchid: Pyjama Moth', 'Phalaenopsis hybrid', 'phal', { an: 0.12, hu: 0.66, vein: 1, lan: 0.9, lhu: 0.6, pw: 1.15, nf: 9, sz: 0.95, lred: 0.4 }, 'White with crisp purple stripes along every vein.'),
    O('o05', 'Moth orchid: Spilled Ink', 'Phalaenopsis hybrid', 'phal', { an: 0.03, hu: 0.7, spt: 0.95, lan: 0.85, lhu: 0.7, lca: 0.4, pw: 1.2, nf: 8 }, 'A harlequin: great wine-dark blotches on white, never the same twice.'),
    O('o06', 'Cattleya: Carnival Queen', 'Cattleya labiata', 'catt', { an: 0.4, hu: 0.72, lan: 0.7, lhu: 0.62, lca: 0.6, lsz: 1.2, lruf: 0.95, pru: 0.7, pw: 1.2, nf: 3, sz: 1.5, sc: 0.85, sn: 0.7, vein: 0.2 }, 'The corsage orchid: huge, frilled and heavily scented.', { cost: 40 }),
    O('o07', 'Cattleya: Paint Factory', 'Cattleya hybrid', 'catt', { an: 0.03, hu: 0.6, ca: 0.7, spl: 0.9, lan: 0.72, lhu: 0.45, lca: 0.7, lruf: 0.6, pru: 0.35, nf: 4, sz: 1.05, sc: 0.5, sn: 0.8 }, 'Yellow petals with flares of crimson pressed into the tips.', { cost: 40 }),
    O('o08', 'Slipper orchid: Emerald Slipper', 'Paphiopedilum hybrid', 'paph', { an: 0.05, hu: 0.6, ca: 0.12, gr: 0.85, vein: 0.95, lan: 0.1, lca: 0.45, nf: 1, ns: 1.6, sz: 1.25, mot: 0.9, lsz: 1, pw: 0.7, sc: 0 }, 'A glossy pouch and a striped green sail over chequered leaves.', { cost: 38 }),
    O('o09', 'Slipper orchid: Midnight Slipper', 'Paphiopedilum hybrid', 'paph', { an: 0.88, hu: 0.5, vein: 0.6, lan: 0.92, lhu: 0.45, nf: 1, ns: 1.6, sz: 1.3, mot: 0.8, pw: 0.75, rfx: 0.2, sc: 0, lred: 0.7 }, 'Near-black wine from top to toe, polished like patent leather.', { cost: 44 }),
    O('o10', 'Vanda: Blue Lattice', 'Vanda coerulea', 'vand', { an: 0.44, hu: 0.94, tes: 0.9, lan: 0.9, lhu: 0.85, lsz: 0.75, pw: 1.15, nf: 9, sz: 1.2, sc: 0.1 }, 'Violet-blue netted with darker veins, on a plant that lives almost on air.', { cost: 46 }),
    O('o11', 'Oncidium: Dancing Skirts', 'Oncidium hybrid', 'onci', { an: 0.55, hu: 0.1, ca: 0.8, spt: 0.5, lan: 0.02, lca: 0.95, lsz: 1.3, nf: 30, br: 1, ns: 1.4, sz: 0.45, sc: 0.5, sn: 0.9 }, 'A cloud of tiny yellow ballgowns on wire-thin branches. Smells of chocolate.'),
    O('o12', 'Dendrobium: Bamboo Candy', 'Dendrobium nobile', 'dend', { an: 0.2, hu: 0.66, grad: 0.9, lan: 0.76, lhu: 0.6, lca: 0.35, pw: 1.05, nf: 16, ns: 2.5, sz: 0.8, sc: 0.5, sn: 0.7 }, 'Jointed canes that break into bloom from top to bottom, white dipped in violet.'),
    O('o13', 'Cymbidium: Mossbell', 'Cymbidium hybrid', 'cymb', { an: 0.02, hu: 0.45, ca: 0.08, gr: 0.72, lan: 0.35, lhu: 0.45, lca: 0.35, spt: 0.1, pw: 0.85, nf: 10, ns: 1.6, sz: 1.05, sc: 0.4, sn: 0.4 }, 'Waxy apple-green flowers with a freckled lip that last two months.', { cost: 38 }),
    O('o14', 'Dracula: Little Ape-Face', 'Dracula simia', 'drac', { an: 0.34, hu: 0.42, ca: 0.3, gr: 0.12, grad: 1, spt: 0.75, lan: 0.2, lca: 0.35, nf: 1, ns: 3, sz: 1.2, sc: 0.6, sn: 0.8, pru: 0.3 }, 'A tiny monkey face peers out of three long-tailed sepals. Loves cool, wet air; smells of ripe orange.', { cost: 60 }),
  ];
  /* For js/strains.js (unlocks): the level a variety opens at, how sought-after it is, who gives it, which parents open it early, and what it tends to do
   * in a cross. Colour and nose are worked out from the traits. */
  const EXTRA = {
    r01: { lv: 4, cool: 2, tease: 'So much red pigment that it often darkens whatever it meets. Cross it with something pale and see how deep a red you get.', cross: 'Often passes on dark colour and long, pointed buds.' },
    r02: { lv: 5, cool: 2, tease: 'Yellow pigment under a hint of pink. Its seedlings often glow peach or gold, and some come out packed with petals.', cross: 'Often passes on full, quartered flowers.' },
    r03: { lv: 4, cool: 2, tease: 'The stripes are a restless gene. Some seedlings come out brushed like paint, some plain. Which will yours be?', cross: 'Can pass on stripes, though they often hide for a generation.' },
    r04: { lv: 6, cool: 3, gift: ['mara', 2], tease: 'As near to blue as roses get, with a scent to match. Pair it with a white and you might get silver.', cross: 'Often passes on cool lilac tones and strong scent.' },
    r05: { lv: 1, tease: 'A clean white canvas. It often softens the other parent\'s colour, so any marking it carries stands out.', cross: 'Often lightens colour. Can hide pigment of its own.' },
    r06: { lv: 5, cool: 2, tease: 'A dark ring from desert roses. Some seedlings keep the eye on a brand new colour. What will yours look out from?', cross: 'Can pass on a dark eye, often on simpler flowers.' },
    r07: { lv: 1, tease: 'Two colours in one petal: hot inside, butter behind. Its seedlings often come in sunset shades.', cross: 'Often passes on yellow pigment, clusters and a pale reverse.' },
    r08: { lv: 7, cool: 3, origin: 'Heirloom', from: ['Rose: Velvet Cassock', 'Rose: Hedge Sweetheart'], tease: 'Old blood: over a hundred petals and the scent of a church in summer. Some seedlings are fuller than either parent.', cross: 'Often passes on petal count, purple and heavy scent.' },
    r09: { lv: 1, origin: 'Wild', tease: 'Untamed hedgerow blood. Its seedlings are tough and all over the place, and it can hide traits garden roses lost long ago.', cross: 'Often brings back simple flowers and thorns. Can hide almost anything.' },
    r10: { lv: 2, tease: 'Tiny, and proud of its white edge. Some seedlings keep the size, some the edge, a lucky few both.', cross: 'Often shrinks the bush and the blooms. Can pass on a white edge.' },
    r11: { lv: 6, cool: 3, tease: 'Purple and yellow in one petal make brown. Shift either one and you could land on copper, mauve or old gold.', cross: 'Often passes on ruffles and smoky, mixed colours.' },
    r12: { lv: 2, tease: 'Never one flower when nine will do. Give its clusters a new colour and see what hangs from the ladder.', cross: 'Often passes on big clusters and long, climbing stems.' },
    o01: { lv: 1, origin: 'Wild', tease: 'Pure white and very willing. It often gives its seedlings broad, round petals and leaves the colour to the other parent.', cross: 'Often passes on size and shape. Often lightens colour.' },
    o02: { lv: 2, tease: 'Pink, veined and rimmed in white. Cross it with a plain one and see which of the three comes through.', cross: 'Often passes on pink. Can pass on veins and a pale rim.' },
    o03: { lv: 3, cool: 1, tease: 'Freckles on yellow. Some seedlings spread the freckles, a few let them run together into blots.', cross: 'Often passes on spots and yellow, with a spicy scent in some plants.' },
    o04: { lv: 3, cool: 1, tease: 'Stripes along every vein. Paint them on a yellow or a pink and you might have something nobody else grows.', cross: 'Can pass on striped veins.' },
    o05: { lv: 6, cool: 3, from: ['Moth orchid: Snow Moth', 'Moth orchid: Leopard Moth'], tease: 'Its blotches never land the same way twice. Even sister seedlings can look unrelated.', cross: 'Can pass on big blotches, often larger or smaller than its own.' },
    o06: { lv: 5, cool: 2, gift: ['ines', 2], origin: 'Heirloom', tease: 'Frills, size and a scent that fills a room. How much of the ruffle will your seedling keep?', cross: 'Often passes on frilled petals, a big lip and strong scent.' },
    o07: { lv: 7, cool: 3, from: ['Cattleya: Carnival Queen', 'Moth orchid: Leopard Moth'], tease: 'The petals borrow the lip\'s colour at the tips. Some seedlings splash more, some less, some not at all.', cross: 'Can pass on splashed tips. Often passes on yellow.' },
    o08: { lv: 4, cool: 1, tease: 'Green, glossy and striped, on chequered leaves. Its seedlings often stay green, but a few surprise with wine-red stripes.', cross: 'Often passes on green petals and marbled leaves.' },
    o09: { lv: 8, cool: 3, gift: ['dex', 3], from: ['Slipper orchid: Emerald Slipper', 'Cattleya: Carnival Queen'], tease: 'Nearly black. With a pale partner the wine colour opens up, and with a dark one it could go darker still.', cross: 'Often passes on very dark pigment and red leaf backs.' },
    o10: { lv: 6, cool: 3, origin: 'Wild', tease: 'True blue tones and a net of darker veins. Collectors chase seedlings that keep both.', cross: 'Often shifts pink toward violet. Can pass on netted petals.' },
    o11: { lv: 2, tease: 'A cloud of yellow skirts that smells of chocolate. Some seedlings branch even more than it does.', cross: 'Often passes on many small flowers, branching and yellow.' },
    o12: { lv: 4, cool: 1, origin: 'Heirloom', tease: 'White dipped in violet. In its seedlings the dip can climb the whole petal or fade to a blush.', cross: 'Often passes on shaded tips and lots of flowers.' },
    o13: { lv: 3, cool: 1, tease: 'Cool green and long lasting. It often calms a loud partner down to lime, buff or old rose.', cross: 'Often passes on green and long flower life.' },
    o14: { lv: 9, cool: 3, origin: 'Wild', gift: ['mara', 3], tease: 'It has a face. Its seedlings have faces too, and no two wear the same expression.', cross: 'Often passes on long tails, spots and an orange scent.' },
  };
  const TALL = { phal: 2.6, catt: 1.7, paph: 1.9, vand: 3.4, onci: 2.9, dend: 2.9, cymb: 3, drac: 1.3 }; // height with the flower spikes, next to a bare tuft of leaves
  const clone = o => JSON.parse(JSON.stringify(o)), VAR = {};
  Object.assign(GENUS.rose, { tDays: 48, econ: 38, size: 8.5, hours: [16, 'Roses flower on new growth: 14\u201316 hours of strong light keeps the buds coming.'], why: 'Garden roses are crosses of crosses. A bush from the nursery is a copy, but every seed is a new rose.', feel: ['petals like soft cloth', 'petals drop when you brush them'] });
  Object.assign(GENUS.orchid, { tDays: 78, econ: 30.5, size: 8, hours: [13, 'Orchids live under trees: 12\u201314 hours of soft light. More burns the leaves.'], why: 'Orchid hybrids carry many species in their family tree. A division is a copy, but every seedling from a flask is new.', feel: ['petals waxy and firm', 'the oldest flowers are going thin and papery'] });
  // what a plant's colours are called; a genus can have its own way of saying it
  const word = (t, g) => GENUS[g] && GENUS[g].word ? GENUS[g].word(t) : colourWord(t.an, t.hu, t.ca, t.gr);
  const colour = (t, g) => GENUS[g].paint ? GENUS[g].paint(t) : pigment(t.an, t.hu, t.ca, t.gr);
  function build(list, extra) { for (const [g, id, name, latin, t, note, x] of list) {
    const Gn = GENUS[g], S = clone(Gn.sim), o = x || {}; S.id = `bloom_${g}_${id}`; S.name = name; S.latin = o.latin || latin; S.category = Gn.cat; S.template = 'bloom_' + g; S.bloom = g; S.bkind = o.kind || g; S.notes = [note].concat(Gn.notes);
    if (o.cost) S.seedCost = o.cost; if (o.tall) S.growth.heightA *= o.tall; if (Gn.tall) S.growth.heightA *= Gn.tall(def(g, t)); if (TALL[o.kind]) S.growth.heightA *= TALL[o.kind]; if (o.small) { S.growth.heightA *= o.small; S.footprint *= 0.4; S.growth.startMass *= 0.4; }
    const ex = extra[id]; if (ex) { S.unlock = { lv: ex.lv }; if (ex.gift) S.unlock.gift = ex.gift; if (ex.from) S.unlock.from = ex.from; S.cool = ex.cool || 0; if (ex.origin) S.origin = ex.origin; S.diff = ex.lv < 2 ? (Gn.easy ? 0 : 1) : ex.lv < 5 ? 1 + (g === 'orchid' ? 1 : 0) : ex.lv < 8 ? 2 : 3; }
    const tr = def(g, t), c = colour(tr, g), cw = word(tr, g), mk = marks(tr); S.morph.fruit.color = c.map(Math.round); S.morph.fruit.size = +(Gn.size * tr.sz).toFixed(1); S.traits = { bloom: tr }; S.traits.type = `${cap1(cw)}, ${FORM[g](tr)}`; S.tDays = Gn.tDays; S.econK = +((o.econ || (g === 'rose' && o.small ? 100 : Gn.econ)) * (1 + 0.04 * ((ex && ex.lv || 1) - 1))).toFixed(1); if (ex) S.brings = { tease: ex.tease, cross: ex.cross, colour: `Often ${cw}${mk.length ? '. Can carry on being ' + mk.slice(0, 2).join(' and ') : ''}.`, nose: scent(tr, S) ? `Often ${scent(tr, S)}.` : 'Hardly any scent.' };
    const r = Gn.raw; if (S.start) S.raw = { kind: r.kind, days: r.days, add: Math.max(0, r.days - S.photo.flowerAtDay), cost: r.cost, note: r.note };
    S.look = Object.assign({}, Gn.look, o.small ? { cm: Gn.look.cm * 0.42, stems: 9, nodeCm: 2.4, sr: 1.1 } : null, o.tall ? { stems: 5, sideL: 1.9 } : null, o.look); PLANTS.push(S); VAR[S.id] = S;
  } }
  build(LIST, EXTRA);

  /* ---------- one plant's own traits ---------- */
  const is = S => !!(S && S.bloom);
  const seedOf = p => Math.floor((p.seed != null ? p.seed : 0.5) * 4294967295) | 0;
  // seedlings scatter round their variety and may throw a rare; a division or bush from the nursery is a copy
  function roll(S, sd, fromSeed) {
    const g = S.bloom, Sc = SCHEMA[g], t = Object.assign({}, S.traits.bloom), k = fromSeed ? 1 : 0.12; let rare = null, i = 0;
    for (const key in Sc) { const q = Sc[key], n = (hash(sd, 1200 + i) + hash(sd, 1300 + i) + hash(sd, 1400 + i) - 1.5) / 0.5; i++; if (q.sd) t[key] = clamp(t[key] + n * q.sd * k, q.lo, q.hi); }
    if (fromSeed) {
      (THROW[g] || []).forEach(([key, p, a, b], j) => { if (hash(sd, 1500 + j) < p) t[key] = lerp(a, b, hash(sd, 1520 + j)); });
      let u = hash(sd, 1550); for (const r of RARE[g] || []) { if (u < r.p) { r.f(t, hash(sd, 1551)); rare = r.k; break; } u -= r.p; }
    }
    for (const key in t) t[key] = +clamp(t[key], key === 'half' ? -1 : Sc[key].lo, Sc[key].hi).toFixed(3);
    return { g, t, rare };
  }
  function attach(p, S) { const ph = p.ph; if (!ph.bloom) ph.bloom = roll(S, seedOf(p), !S.start || !!p.raw); dress(p, S); return ph.bloom; }
  function set(p, S, t, rare) { p.ph.bloom = { g: S.bloom, t: def(S.bloom, t), rare: rare || null, bred: 1 }; dress(p, S); return p.ph.bloom; } // for breeding
  function dress(p, S) { const t = p.ph.bloom.t; p.ph.petal = colour(t, S.bloom).map(Math.round); p.ph.smell = scent(t, S); }
  const of = (p, S) => (p.ph && p.ph.bloom || (p.ph ? attach(p, S) : roll(S, 7, false)));

  const nameOf = (p, S, rv) => { const b = of(p, S); if (rv < 3) return null; const m = marks(b.t), r = b.rare && rareOf(S, b.rare); return `${r ? r.n + ' \u00b7 ' : ''}${cap1(word(b.t, S.bloom))}${m.length ? ', ' + m[0] : ', ' + FORM[S.bloom](b.t)}`; };
  const rareOf = (S, k) => (RARE[S.bloom] || []).find(r => r.k === k);
  function cardLines(p, S, gate) {
    const b = of(p, S), t = b.t, r = b.rare && rareOf(S, b.rare), m = marks(t), rose = S.bloom === 'rose', Gn = GENUS[S.bloom];
    if (rose) { gate(1, `Stems: ${t.th < 0.08 ? 'smooth, no thorns' : t.th > 1 ? 'heavily thorned' : t.th < 0.35 ? 'a few small thorns' : 'thorned'}${t.moss > 0.4 ? ', mossy round the buds' : ''}`, 'thorns'); gate(1, `New leaves: ${t.lred > 0.55 ? 'wine red, turning green' : t.lred > 0.25 ? 'bronze, turning green' : 'fresh green'}`, 'young leaf colour'); }
    else if (Gn.leaves) gate(1, `Leaves: ${Gn.leaves(t)}`, 'leaves');
    else gate(1, `Leaves: ${t.mot > 0.45 ? 'marbled light and dark' : 'plain green'}${t.lred > 0.45 ? ', wine red underneath' : ''}`, 'leaves');
    if (r && r.t) gate(3, `Rare: ${r.n}. ${r.t}`, 'something unusual');
    gate(3, `Colour: ${word(t, S.bloom)}${m.length ? '; ' + m.join(', ') : ''}`, 'flower colour');
    if (Gn.lines) Gn.lines(t).forEach(([k, a, hid]) => gate(k, a, hid));
    else {
    gate(3, rose ? `Form: ${FORM.rose(t)}, about ${Math.round(t.np)} petals${t.ruf > 0.5 ? ', ruffled' : ''}` : `Form: ${FORM.orchid(t)}${t.lsz > 1.3 ? ', big lip' : ''}${t.pru > 0.45 ? ', frilled petals' : ''}; lip ${colourWord(t.lan, t.lhu, t.lca, 0)}`, 'flower form');
    gate(3, rose ? `Stems carry ${t.cl < 1.8 ? 'one bloom each' : t.cl < 5 ? 'small sprays' : 'big clusters'}` : `${Math.round(t.nf)} bloom${t.nf >= 1.5 ? 's' : ''} to a spike${t.ns > 1.5 ? `, ${Math.round(t.ns)} spikes at once` : ''}`, 'blooms per stem');
    }
    gate(4, `Scent: ${t.sc < 0.12 ? 'none to speak of' : (t.sc > 0.7 ? 'strong, ' : t.sc > 0.35 ? 'clear, ' : 'faint, ') + scent(t, S)}`, 'scent');
  }
  const val = p => { const b = p.ph && p.ph.bloom; if (!b) return 1; const t = b.t; return clamp((b.rare ? 1.5 : 1) * (0.92 + (t.sz - 1) * 0.15 + t.sc * 0.14), 0.7, 2); }; // what a florist pays, next to an ordinary one

  // what a grower notices in each stage; the sim calls the open stage 'fruit'
  const STG = { flower: 'In bud', fruit: 'In bloom' }, stage = (S, st) => is(S) ? STG[st] || null : null;
  const smell = (p, S) => { const t = of(p, S).t, sc = scent(t, S); if (p.stage !== 'fruit' || (p.ripe || 0) < 0.25) return p.stage === 'flower' ? 'The buds are still shut. Only a green, leafy smell.' : 'A faint green smell. The scent is in the flowers.'; return sc ? `${t.sc > 0.7 ? 'Strong' : t.sc > 0.35 ? 'Clear' : 'Faint'}: ${sc}.${t.sc > 0.7 ? ' You notice it from across the room.' : ''}` : 'Hardly any scent, even with your nose in the flower.'; };
  const feel = (p, S) => { const r = p.ripe || 0, f = GENUS[S.bloom].feel; return r < 0.3 ? 'Buds are firm, with colour showing.' : r < 0.9 ? 'The first flowers are open and cool to the touch.' : r <= 1.1 ? `Full bloom: ${f[0]}.` : `Past their best: ${f[1]}.`; };

  window.BLOOM = { stage, smell, feel, is, SCHEMA, RARE, THROW, VAR, def, roll, attach, set, of, rareOf, pigment, hue, colourWord, word, marks, FORM, scent, nameOf, cardLines, val, hash,
    // js/blooms2.js adds more genera with these
    GENUS, SCN, COL, T, E, build, r01 };
})();

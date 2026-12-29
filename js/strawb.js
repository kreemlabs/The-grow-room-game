/* Strawberry genes, on the shared crossing engine (cross.js). The one-gene traits are real ones: c (no red in the skin, as in white
 * and yellow strawberries), red or golden seeds, r (alpines that never send runners), day-neutral bearing, pink petals (brought in from
 * marsh cinquefoil), double flowers, the one-leaflet leaf found at Versailles in 1761, golden and splashed leaves, five leaflets,
 * the leafy "Plymouth" seed coat, and fruit that stays green when ripe (hill strawberry). Red skin shows its dose: one copy gives a
 * lighter, coral berry. Peach scent is a single strong gene; the rest of the flavour, size and colour depth comes from many small ones.
 * A garden strawberry is a clone, grown from runners, and carries two very different sets of genes: its own seed scatters.
 * Alpines come true from seed. js/strawshape.js draws the berry from what is worked out here. */
(function () {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, mix = (a, b, t) => a.map((v, i) => Math.round(lerp(v, b[i], t)));
  const hs = (s, k) => { let h = 2166136261 ^ (k * 7919); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; h = Math.imul(h, 3266489917); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

  // wild type first: 1 = the dominant copy is normal, 0 = the trait itself is dominant
  const QL = {
    C: [1, 'white fruit', 0.02], SR: [0, '', 0], GP: [1, 'green-ripe fruit', 0.004], RN: [1, 'no runners', 0.02], EB: [0, '', 0], PK: [0, '', 0], DB: [1, 'double flowers', 0.006],
    MO: [1, 'one-leaflet leaves', 0.004], FV: [1, 'five leaflets', 0.006], GL: [1, 'golden leaves', 0.004], VAR: [1, 'splashed leaves', 0.005], MUR: [1, 'leafy seeds', 0.003]
  };
  const QN = { // [lowest, highest, usual, spread in alpine seed]
    LZ: [-0.3, 3.25, 1.75, 0.015], EL: [0.72, 2.3, 1.22, 0.015], TIP: [0, 1, 0.45, 0.03], SHO: [0, 1, 0.4, 0.03], NK: [0, 1, 0.12, 0.02], FAN: [0, 1, 0.05, 0.01], FUR: [0, 1, 0.15, 0.03], IR: [0, 1, 0.25, 0.04],
    SD: [0, 1, 0.5, 0.03], SX: [0, 1, 0.25, 0.03], PIG: [0, 1, 0.5, 0.03], FL: [0, 1, 0.45, 0.04], BLU: [0, 1, 0.25, 0.05], HU: [-1, 1, 0, 0.04], WS: [0, 1, 0.2, 0.04], GLS: [0, 1, 0.6, 0.04],
    BX: [4, 17, 8.5, 0.03], AC: [0, 1, 0.5, 0.05], PER: [0, 1, 0.45, 0.05], FM: [0, 1, 0.5, 0.05], HOL: [0, 1, 0.12, 0.03], TR: [3, 26, 8, 0.03], DAYS: [22, 42, 30, 0.02], HB: [0.45, 1.7, 1, 0.03],
    RUN: [0, 1, 0.5, 0.05], CAL: [0, 1, 0.4, 0.05], LFW: [0.7, 1.35, 1, 0.03], LFG: [0, 1, 0.4, 0.05], PKS: [0, 1, 0.5, 0.05], PET: [0.6, 1.5, 1, 0.04],
    // size, sugar and pigment are each spread over four genes: the main one above and three small ones that add to it. Two equal parents can hold different
    // small ones, so their grandchildren can be bigger, sweeter or darker than either
LZa: [-0.2, 0.2, 0, 0.012], LZb: [-0.2, 0.2, 0, 0.012], LZc: [-0.2, 0.2, 0, 0.012], BXa: [-0.7, 0.7, 0, 0.02], BXb: [-0.7, 0.7, 0, 0.02], BXc: [-0.7, 0.7, 0, 0.02], PIa: [-0.1, 0.1, 0, 0.02], PIb: [-0.1, 0.1, 0, 0.02], PIc: [-0.1, 0.1, 0, 0.02]
  };
  const POLY = { LZ: ['LZa', 'LZb', 'LZc'], BX: ['BXa', 'BXb', 'BXc'], PIG: ['PIa', 'PIb', 'PIc'] };
  const AROMA = [
    { k: 'musk', w: 'muscat and honey', txt: 'muscat grape, honey, clove and warm musk' }, { k: 'peach', w: 'peach', txt: 'ripe peach, apricot and cream' }, { k: 'forest', w: 'wild strawberry', txt: 'wild strawberry, rose and violet' },
    { k: 'grape', w: 'grape candy', txt: 'purple grape candy and jam' }, { k: 'pine', w: 'pineapple', txt: 'pineapple, caramel and vanilla' }, { k: 'raspberry', w: 'raspberry', txt: 'raspberry, black cherry and rose petal' },
    { k: 'banana', w: 'banana', txt: 'white peach, banana and melon' }, { k: 'candy', w: 'candy floss', txt: 'candy floss, burnt sugar and ripe berry' }, { k: 'lime', w: 'lime', txt: 'green apple, lime and kiwi' }, { k: 'classic', w: 'strawberry jam', txt: 'fresh strawberry and jam' }
  ];

  /* ---------- what each variety carries: size comes from the species list (js/library.js) ----------
     name, numbers, genes that differ from wild type, aroma, extra { grp, seed: comes true from seed, het, ar2, lv, gift, from, origin } */
  const V = [], v = (n, q, g, ar, x) => V.push({ n, q, g: g ? g.split(' ') : [], ar: ar || 'classic', x: x || {} });
  v('Strawberry (day-neutral)', { EL: 1.2, TIP: 0.5, BX: 8.4 }, 'EB', 'classic', { het: ['C', 'EB'] });
  v('Albion', { EL: 1.42, TIP: 0.66, PIG: 0.58, FL: 0.55, BX: 9.6, AC: 0.45, FM: 0.8, GLS: 0.8, IR: 0.15 }, 'EB', 'classic', { ar2: 'candy' });
  v('Seascape', { EL: 1.26, TIP: 0.6, SHO: 0.55, PIG: 0.6, FL: 0.7, BX: 8.6, AC: 0.55, FM: 0.65 }, 'EB', 'classic', { het: ['EB'] });
  v('San Andreas', { EL: 1.2, TIP: 0.5, SHO: 0.5, PIG: 0.55, FL: 0.5, BX: 8.9, AC: 0.42, FM: 0.75, GLS: 0.75 }, 'EB', 'classic', { ar2: 'peach', het: ['C'] });
  v('Mara des Bois', { EL: 1.12, TIP: 0.4, SHO: 0.35, PIG: 0.62, FL: 0.4, BX: 11.2, AC: 0.5, PER: 0.95, FM: 0.25, TR: 11 }, 'EB', 'forest', { ar2: 'raspberry' });
  v('Alpine (Fragaria vesca)', { EL: 1.45, TIP: 0.8, SHO: 0.2, SX: 1, SD: 0.45, PIG: 0.6, FL: 0.1, BX: 10.8, AC: 0.45, PER: 0.95, FM: 0.1, TR: 9, HB: 0.8, GLS: 0.45, IR: 0.1, LFG: 0.2, CAL: 0.5 }, 'EB RN', 'forest', { grp: 'vesca', seed: 1 });
  // heirlooms and jam berries
  v('Royal Sovereign', { EL: 1.1, SHO: 0.8, TIP: 0.55, PIG: 0.48, HU: 0.4, FL: 0.3, BX: 10.2, AC: 0.5, PER: 0.75, FM: 0.25, FUR: 0.3 }, '', 'classic', { lv: 2, origin: 'Heirloom', ar2: 'pine' });
  v('Keens\' Seedling', { EL: 0.98, TIP: 0.3, SHO: 0.6, PIG: 0.8, HU: -0.3, FL: 0.7, BX: 9.8, PER: 0.7, FUR: 0.55, FM: 0.3, GLS: 0.9 }, '', 'raspberry', { lv: 4, origin: 'Heirloom', ar2: 'pine' });
  v('Mieze Schindler', { EL: 0.94, TIP: 0.25, PIG: 0.86, HU: -0.5, FL: 0.6, BX: 12, AC: 0.35, PER: 1, FM: 0.1, TR: 9 }, '', 'raspberry', { lv: 5, origin: 'Heirloom', gift: ['ines', 2] });
  v('Cambridge Favourite', { EL: 1.08, TIP: 0.45, SHO: 0.5, PIG: 0.42, HU: 0.35, FL: 0.25, BX: 8, TR: 12, HB: 1.1, FM: 0.45 }, '', 'classic', { lv: 1, origin: 'Heirloom', het: ['C'] });
  v('Sparkle', { EL: 1.02, TIP: 0.4, PIG: 0.74, FL: 0.8, BX: 9.8, AC: 0.65, PER: 0.7, GLS: 0.95, TR: 11, RUN: 0.85 }, '', 'candy', { lv: 2, origin: 'Heirloom' });
  v('Earliglow', { EL: 1.2, TIP: 0.6, PIG: 0.66, FL: 0.6, BX: 11, AC: 0.45, PER: 0.7, DAYS: 24, RUN: 0.8 }, '', 'candy', { lv: 3 });
  v('Senga Sengana', { EL: 1.04, TIP: 0.42, PIG: 0.8, FL: 1, BX: 9, AC: 0.6, PER: 0.65, FM: 0.35, TR: 11 }, '', 'classic', { lv: 3, origin: 'Heirloom', ar2: 'raspberry' });
  v('Gariguette', { EL: 1.72, TIP: 0.78, NK: 0.35, PIG: 0.42, HU: 0.6, FL: 0.45, BX: 10, AC: 0.72, PER: 0.85, FM: 0.25, GLS: 0.85, DAYS: 26 }, '', 'forest', { lv: 4, origin: 'Heirloom' });
  v('Fukuba', { EL: 1.6, TIP: 0.62, PIG: 0.58, FL: 0.5, BX: 10.4, AC: 0.38, PER: 0.65, TR: 6, HOL: 0.4, HB: 1.2 }, '', 'candy', { lv: 5, origin: 'Heirloom' });
  // whites, pinks and one black
  v('White Pine', { EL: 1.02, TIP: 0.35, PIG: 0.3, FL: 0.02, BLU: 0.35, BX: 10, AC: 0.42, PER: 0.85, FM: 0.2, SD: 0.35, SX: 0.1 }, 'C SR', 'pine', { lv: 4, gift: ['jun', 2] });
  v('Snow Giant', { EL: 1.18, TIP: 0.42, SHO: 0.55, PIG: 0.12, FL: 0, BLU: 0.04, BX: 12.2, AC: 0.18, PER: 0.5, TR: 5, SD: 0.4, HOL: 0.3, GLS: 0.75 }, 'C', 'pine', { lv: 7, from: ['White Pine', 'Fukuba'] });
  v('Blush Maiden', { EL: 1.24, TIP: 0.55, PIG: 0.03, FL: 0.05, BLU: 0.8, HU: -0.4, BX: 11.6, AC: 0.25, PER: 0.6, WS: 0.4 }, '', 'peach', { lv: 6, het: ['C'], from: ['White Pine', 'Royal Sovereign'] });
  v('Peach Perfume', { EL: 1.3, TIP: 0.55, PIG: 0.16, HU: 0.5, FL: 0.04, BLU: 0.5, BX: 11.2, AC: 0.3, PER: 0.95 }, '', 'peach', { lv: 5, het: ['C'] });
  v('Midnight Beauty', { EL: 1.2, TIP: 0.6, PIG: 1, HU: -0.5, FL: 0.95, BX: 11.6, AC: 0.4, PER: 0.7, GLS: 1, SD: 0.45 }, 'SR', 'raspberry', { lv: 7, from: ['Keens\' Seedling', 'Senga Sengana'] });
  v('Chilean White', { EL: 1.06, TIP: 0.35, SHO: 0.5, PIG: 0.2, FL: 0.03, BLU: 0.55, BX: 9.4, AC: 0.22, PER: 0.8, FM: 0.7, SX: 0.6, LFG: 1, RUN: 0.9, HB: 1.1, IR: 0.45, WS: 0.3 }, 'C SR', 'pine', { lv: 4, origin: 'Landrace', gift: ['mara', 2] });
  // shapes and sizes
  v('Goliath', { EL: 1.02, TIP: 0.3, SHO: 0.75, FUR: 0.5, FAN: 0.3, IR: 0.65, PIG: 0.52, FL: 0.4, BX: 8.4, AC: 0.45, TR: 3.5, HOL: 0.65, HB: 1.45, PET: 1.4 }, '', 'classic', { lv: 6 });
  v('Cockscomb', { EL: 0.86, FAN: 0.92, FUR: 0.55, IR: 0.6, SHO: 0.6, TIP: 0.2, PIG: 0.56, FL: 0.5, BX: 8.8, TR: 4, HB: 1.2 }, '', 'classic', { lv: 5, origin: 'Heirloom' });
  v('Red Finger', { EL: 2.15, TIP: 0.55, NK: 0.55, PIG: 0.6, FL: 0.55, BX: 10, AC: 0.45, TR: 6, HOL: 0.2, FM: 0.7 }, '', 'candy', { lv: 6, from: ['Gariguette', 'Fukuba'] });
  v('Sugar Bell', { EL: 1.34, TIP: 0.5, NK: 0.3, SHO: 0.3, PIG: 0.6, FL: 0.35, BX: 15.2, AC: 0.2, PER: 0.7, TR: 6, GLS: 0.9, HB: 0.85 }, '', 'candy', { lv: 7, from: ['Earliglow', 'Fukuba'] });
  v('Foxy Grape', { EL: 1.1, TIP: 0.42, PIG: 0.68, HU: -0.6, FL: 0.4, BX: 10.8, AC: 0.4, PER: 0.95, TR: 9 }, 'EB', 'grape', { lv: 5 });
  // flowers
  v('Rose Bloom', { EL: 1.12, PIG: 0.5, FL: 0.3, BX: 8.4, PKS: 0.35, PET: 1.25, TR: 8, RUN: 0.95 }, 'EB PK', 'classic', { lv: 3, het: ['PK'], gift: ['priya', 1] });
  v('Ruby Bloom', { EL: 1.3, TIP: 0.6, PIG: 0.66, FL: 0.45, BX: 9, PKS: 0.95, PET: 1.3, TR: 8, HB: 0.85 }, 'EB PK DB', 'classic', { lv: 6, from: ['Rose Bloom', 'Double Wood'] });
  // wild parents of the garden strawberry, and the bridge to the small wild ones
  v('Virginia Scarlet (wild)', { EL: 1.05, TIP: 0.3, NK: 0.4, PIG: 0.5, HU: 0.3, FL: 0.3, BX: 11.4, AC: 0.7, PER: 1, FM: 0.05, TR: 10, SX: 0.05, RUN: 1, HB: 0.75, DAYS: 24, LFW: 0.85 }, '', 'forest', { lv: 1, origin: 'Wild', het: ['FV', 'EB'], ar2: 'grape' });
  v('Little Scarlet', { EL: 1.1, TIP: 0.35, NK: 0.35, PIG: 0.62, FL: 0.6, BX: 12, AC: 0.65, PER: 1, FM: 0.15, TR: 12, SX: 0.05, RUN: 0.95, HB: 0.8, LFW: 0.85 }, '', 'forest', { lv: 3, origin: 'Heirloom', ar2: 'candy' });
  v('Beach Strawberry (wild)', { EL: 0.98, TIP: 0.25, PIG: 0.56, FL: 0.1, BX: 8, AC: 0.4, PER: 0.7, FM: 0.8, TR: 6, SX: 0.6, RUN: 1, LFG: 1, HB: 0.65, LFW: 1.2, PET: 1.35, CAL: 0.85 }, '', 'classic', { lv: 2, origin: 'Wild', ar2: 'pine' });
  v('Woodland Bridge', { EL: 1.25, TIP: 0.6, PIG: 0.62, FL: 0.3, BX: 11, AC: 0.45, PER: 0.95, FM: 0.2, TR: 12, SX: 0.6, HB: 1.25, RUN: 0.8 }, '', 'forest', { lv: 6, grp: 'vescana', het: ['RN', 'C'], from: ['Mara des Bois', 'Alpine (Fragaria vesca)'] });
  // musk, hill and Asian species
  v('Musk: Tortona', { EL: 1.1, TIP: 0.4, NK: 0.45, PIG: 0.7, HU: -0.5, FL: 0.08, BX: 11.8, AC: 0.35, PER: 1, FM: 0.05, TR: 11, SX: 0.75, HB: 1.35, RUN: 0.7, WS: 0.6, GLS: 0.3, LFG: 0.05 }, '', 'musk', { lv: 7, grp: 'moschata', origin: 'Landrace' });
  v('Hill Strawberry (wild)', { EL: 0.92, TIP: 0.2, PIG: 0.14, FL: 0, BLU: 0.7, BX: 9, AC: 0.75, PER: 0.7, FM: 0.9, TR: 6, SX: 0.1, CAL: 1, HB: 0.7, RUN: 0.4 }, 'GP', 'lime', { lv: 6, grp: 'viridis', seed: 1, origin: 'Wild' });
  v('Yunnan White (wild)', { EL: 0.88, TIP: 0.12, PIG: 0.1, FL: 0, BLU: 0.35, BX: 9.6, AC: 0.25, PER: 0.9, FM: 0.3, TR: 6, SX: 0.35, SD: 0.7, LFG: 0, HB: 0.9, LFW: 1.25, RUN: 0.8 }, 'C', 'banana', { lv: 7, grp: 'asian', seed: 1, origin: 'Wild' });
  v('Five-Leaf (wild)', { EL: 1.15, TIP: 0.4, NK: 0.4, PIG: 0.46, HU: 0.2, FL: 0, BLU: 0.3, BX: 8.6, AC: 0.4, PER: 0.7, TR: 5, SX: 0.2, HB: 0.75, LFW: 0.78, RUN: 0.8 }, 'FV SR', 'banana', { lv: 6, grp: 'asian', seed: 1, origin: 'Wild', het: ['C'] });
  // alpines and old wood strawberries: small, scented, true from seed
  const alp = (o) => Object.assign({ EL: 1.35, TIP: 0.7, SHO: 0.2, SX: 1, SD: 0.45, PIG: 0.6, FL: 0.08, BX: 10.4, AC: 0.42, PER: 0.95, FM: 0.1, TR: 9, HB: 0.8, GLS: 0.45, IR: 0.1, LFG: 0.2, CAL: 0.5 }, o), al = x => Object.assign({ grp: 'vesca', seed: 1 }, x);
  v('Wood Strawberry (wild)', alp({ EL: 1.05, TIP: 0.4, TR: 6, RUN: 0.9, HB: 0.7, BX: 10.8 }), '', 'forest', al({ lv: 1, origin: 'Wild' }));
  v('Baron Solemacher', alp({ EL: 1.5, TR: 12, HB: 0.9, PIG: 0.66 }), 'EB RN', 'forest', al({ lv: 2, origin: 'Heirloom' }));
  v('Yellow Wonder', alp({ HU: 0.8, PIG: 0.45, FL: 0, BX: 11.6, BLU: 0, AC: 0.3 }), 'C EB RN', 'pine', al({ lv: 3, origin: 'Heirloom' }));
  v('White Soul', alp({ HU: -0.1, PIG: 0.45, FL: 0, BX: 11.2, BLU: 0.1, EL: 1.25 }), 'C EB RN', 'forest', al({ lv: 4, origin: 'Heirloom' }));
  v('Golden Alpine', alp({ EL: 1.3 }), 'GL EB RN', 'forest', al({ lv: 5, origin: 'Heirloom' }));
  v('Versailles One-Leaf', alp({ EL: 1.2, LFW: 1.2 }), 'MO', 'forest', al({ lv: 6, origin: 'Heirloom' }));
  v('Double Wood', alp({ EL: 1.1, PET: 1.2, TR: 7, RUN: 0.7 }), 'DB', 'forest', al({ lv: 5, origin: 'Heirloom' }));
  v('Splashed Alpine', alp({ EL: 1.25, RUN: 0.6 }), 'VAR', 'forest', al({ lv: 5, origin: 'Heirloom' }));
  v('Plymouth Strawberry', alp({ EL: 1.1, TIP: 0.35, SD: 0.55, TR: 6 }), 'MUR', 'forest', al({ lv: 8, origin: 'Heirloom' }));

  const rowOf = S => { const n = S.name.replace(/^Strawberry: /, ''); return V.find(r => r.n === n); };
  const brOff = lz => 0.55 * (lz - 1.75); // a big berry thins out its sugar

  const cache = {}, WILD = /\(wild\)/;
  function preset(S) {
    if (cache[S.id]) return cache[S.id]; const r = rowOf(S) || V[0], F = (S.morph && S.morph.fruit) || { size: 3 }, q = Object.assign({}, r.q), g = {};
    for (const k in QL) g[k] = QL[k][0]; for (const k of r.g) g[k] = QL[k][0] ? 0 : 1; q.LZ = Math.log2(F.size); q.BX = (q.BX || 8.5) + brOff(q.LZ); if (q.DAYS == null) q.DAYS = (S.photo && S.photo.ripenDays) || 30;
    if (q.PIG == null) q.PIG = QN.PIG[2]; const t = Object.assign({}, q); Object.keys(POLY).forEach((m, i) => POLY[m].forEach((k, j) => { const w = QN[k][1], x = +((hs(S.id, 700 + i * 9 + j) - 0.5) * 1.5 * w).toFixed(3), y = q[m] - x; if (y >= QN[m][0] && y <= QN[m][1]) { q[k] = x; q[m] = +y.toFixed(3); } }));
    return (cache[S.id] = { t, q, g, ar: r.ar, ar2: r.x.ar2, het: r.x.het, grp: r.x.grp || 'ananassa', clone: !r.x.seed && !WILD.test(S.name), wild: WILD.test(S.name) });
  }
  // garden strawberries are one plant copied by runners, so every plant of a variety has the same genes, and its two sets differ a lot
  const clones = {};
  // a wild lot is seed gathered off a hillside: every plant differs in size, shade, sugar and scent, and some carry a hidden white, golden or odd-leaved copy
  const LOT = { LZ: 0.13, DAYS: 0.1, BX: 0.13, PIG: 0.17, HU: 0.14, HB: 0.16, EL: 0.13, FL: 0.1 }, HIDE = { C: 0.1, RN: 0.12, GL: 0.05, VAR: 0.05, DB: 0.06, FV: 0.05, MO: 0.04, MUR: 0.03 };
  function rollWild(R, G, r0) {
    let sd = Math.floor(r0(900) * 4294967296) ^ Math.floor(r0(901) * 65536); const r = () => { sd = (sd + 0x6D2B79F5) | 0; let t = Math.imul(sd ^ (sd >>> 15), 1 | sd); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    for (const k in QN) { const [lo, hi, d0] = QN[k], q = R.q[k] == null ? d0 : R.q[k], w = (LOT[k] || 0.18) * (hi - lo) * (k === 'LZ' ? 0.75 : k === 'PIG' && (!R.g.GP || !R.g.C) ? 0.14 : 1), n = () => (r() + r() + r() - 1.5) / 1.5, plant = n() * w * 1.25; G.q[k] = [0, 1].map(() => { let x = q + plant + n() * w * 1.1; if (x < lo) x = lo + (lo - x) * 0.4; if (x > hi) x = hi - (x - hi) * 0.4; return +clamp(x, lo, hi).toFixed(3); }); }
    for (const k in HIDE) if (QL[k][0] && G.g[k][0] && G.g[k][1] && r() < HIDE[k]) G.g[k] = [1, 0];
    const near = ['forest', 'musk', 'pine', 'raspberry', 'banana', 'candy', 'lime', 'peach'], a = () => r() < 0.62 ? R.ar : near[Math.floor(r() * near.length)]; G.ar = [r() < 0.8 ? R.ar : a(), a()];
  }
  function roll(p, S, G, r) {
    const R = preset(S); if (R.wild) return rollWild(R, G, r || Math.random); if (!R.clone) return; let c = clones[S.id];
    if (!c) { c = clones[S.id] = { q: {}, g: {}, ar: [R.ar, R.ar2 || R.ar] }; let i = 0;
      for (const k in QN) { const [lo, hi, d0] = QN[k], q = R.q[k] == null ? d0 : R.q[k], u = hs(S.id, ++i), d = Math.min((hi - lo) * (0.03 + 0.13 * hs(S.id, i + 200)) * (POLY[k] ? 0.4 : 1), q - lo, hi - q) * (u < 0.5 ? -1 : 1); c.q[k] = [+(q + d).toFixed(3), +(q - d).toFixed(3)]; }
      for (const k in QL) { const g = R.g[k], show = QL[k][0] !== g; c.g[k] = (R.het || []).includes(k) ? [1, 0] : show && !QL[k][0] ? (hs(S.id, ++i) < 0.5 ? [1, 0] : [1, 1]) : [g, g]; } }
    G.q = JSON.parse(JSON.stringify(c.q)); G.g = JSON.parse(JSON.stringify(c.g)); G.ar = c.ar.slice(); G.cl = 1; delete G.f1;
  }

  /* ---------- genes to looks ---------- */
  const RAMP = [[0, [250, 240, 222]], [0.2, [248, 206, 196]], [0.32, [244, 158, 146]], [0.44, [234, 88, 70]], [0.55, [220, 40, 34]], [0.66, [200, 20, 30]], [0.8, [156, 10, 28]], [0.92, [98, 8, 24]], [1, [54, 8, 20]]];
  const inkOf = x => { for (let i = 1; i < RAMP.length; i++) if (x <= RAMP[i][0]) return mix(RAMP[i - 1][1], RAMP[i][1], (x - RAMP[i - 1][0]) / (RAMP[i][0] - RAMP[i - 1][0])); return RAMP[RAMP.length - 1][1].slice(); };
  function pheno(G, h, P) {
    for (const m in POLY) P[m] = clamp(P[m] + POLY[m].reduce((x, k) => x + (P[k] || 0), 0), QN[m][0], QN[m][1]);
    const dose = G.g.C[0] + G.g.C[1], K = dose === 2 ? 1 : dose ? 0.72 : 0, ink = K * (0.26 + 0.74 * P.PIG), gp = h.rec('GP') ? 1 : 0, yel = P.HU > 0.35, o = { ink: +ink.toFixed(3), gp };
    let c = inkOf(ink); c = ink < 0.12 ? (yel ? mix(c, [246, 218, 120], clamp((P.HU - 0.1) * 1.2, 0, 1)) : c) : P.HU > 0 ? mix(c, [246, 112, 40], P.HU * 0.34 * (1 - ink)) : mix(c, [176, 14, 74], -P.HU * 0.3 * (1 - ink * 0.6));
    o.cname = ink < 0.12 ? (yel ? 'yellow' : P.BLU > 0.5 ? 'blushed white' : 'white') : ink < 0.27 ? 'pale pink' : ink < 0.38 ? (yel ? 'salmon' : 'pink') : ink < 0.52 ? (yel ? 'orange-red' : 'coral red') : ink < 0.7 ? (P.HU > 0.3 ? 'scarlet' : P.HU < -0.35 ? 'cherry red' : 'red') : ink < 0.83 ? 'crimson' : ink < 0.94 ? 'garnet' : 'black';
    if (gp) { if (ink < 0.42) { o.cname = 'lime green'; c = mix([186, 202, 108], c, 0.12); } else o.cname = 'lime and ' + o.cname; }
    o.ripe = c; o.red = c; o.lime = [180, 198, 98]; o.sr = h.dom('SR'); o.mur = h.rec('MUR') ? 1 : 0;
    const fl = clamp(P.FL * (ink < 0.12 ? 0.9 : 0.55 + 0.45 * ink / 0.6), 0, 1); o.fl = +fl.toFixed(3); o.flesh = gp && fl < 0.4 ? [222, 230, 176] : mix([250, 240, 220], ink > 0.6 ? mix([214, 34, 40], c, 0.35) : [226, 60, 56], fl);
    o.eb = h.dom('EB'); o.run = h.rec('RN') ? 0 : clamp(0.25 + P.RUN * 0.85, 0.25, 1); o.pk = h.dom('PK'); o.dbl = h.rec('DB') ? 1 : 0; o.flw = o.pk ? mix([246, 178, 200], [196, 28, 92], clamp(P.PKS * (G.g.PK[0] && G.g.PK[1] ? 1.15 : 0.85), 0, 1)) : [206, 206, 200];
    o.leaf = h.rec('MO') ? 'one' : h.rec('FV') ? 'five' : 'three'; o.gold = h.rec('GL') ? 1 : 0; o.varieg = h.rec('VAR') ? 1 : 0; o.leafC = o.gold ? [146, 170, 52] : mix([66, 122, 50], [30, 84, 36], P.LFG);
    o.L = +Math.pow(2, P.LZ).toFixed(2); o.BX = +clamp(P.BX - brOff(P.LZ), 3.5, 16.5).toFixed(1); o.days = P.DAYS; o.fruitS = o.L < 2.15 ? 1 : 0; o.upright = P.grp === 'vesca' || P.grp === 'moschata' || P.L < 1.6 ? 1 : 0;
    return o;
  }
  function apply(p, S, P, G) {
    const ph = p.ph, R = preset(S), load = (Math.pow(2, P.LZ * 2) * P.TR) / (Math.pow(2, R.t.LZ * 2) * (R.t.TR || 8)), eb0 = R.g.EB ? 1 : 0;
    ph.yieldMul = +((ph.yieldMul0 || (ph.yieldMul0 = ph.yieldMul || 1)) * clamp(Math.pow(load, 0.16), 0.7, 1.35) * (P.eb === eb0 ? 1 : P.eb ? 0.92 : 1.1)).toFixed(3); // one big flush, or a lighter crop that keeps coming sooner
    P.days = P.DAYS * (P.eb === eb0 ? 1 : P.eb ? 0.92 : 1.08) / ((S.photo && S.photo.ripenDays) || 30);
    if (window.PHENO) PHENO.hidden(p, S).size = +clamp(P.HB, 0.5, 1.6).toFixed(3);
    ph.mut = (ph.mut || []).filter(k => k !== 'variegated' || !G.vm); if (P.varieg && !ph.mut.includes('variegated')) { ph.mut.push('variegated'); G.vm = 1; } else if (!P.varieg) delete G.vm;
  }

  /* ---------- words ---------- */
  const form = P => P.FAN > 0.55 ? 'fan' : P.EL > 1.75 ? 'finger' : P.L < 1.35 ? 'bead' : P.NK > 0.48 && P.L > 2 ? 'bottle' : P.L > 6.3 ? 'giant' : P.EL < 0.97 ? 'globe' : P.TIP > 0.66 && P.EL > 1.25 ? 'cone' : P.SHO > 0.62 ? 'wedge' : P.EL > 1.45 ? 'long berry' : P.L < 2.2 ? 'thimble' : 'heart';
  const pre = P => `${P.mur ? 'spiky ' : ''}${P.sr && P.ink < 0.4 && !P.mur ? 'red-seeded ' : ''}`;
  const short = P => `${pre(P)}${P.cname} ${form(P)}`;
  const shape = P => `${P.FAN > 0.55 ? 'broad, folded fan' : P.EL > 1.75 ? 'long and slim' : P.EL < 0.97 ? 'round' : P.TIP > 0.66 ? 'pointed cone' : P.SHO > 0.62 ? 'broad-shouldered wedge' : P.EL > 1.4 ? 'long cone' : 'blunt cone'}${P.NK > 0.4 ? ', with a bare neck' : ''}${P.FUR > 0.45 ? ', furrowed' : ''}${P.mur ? ', covered in little green leaves' : ''}`;
  const cm = x => x < 3 ? x.toFixed(1) : String(Math.round(x));
  function flavour(P) { const s = P.BX, a = P.AC; return `${s > 12.8 ? 'candy-sweet' : s > 10.6 ? 'very sweet' : s > 8.6 ? 'sweet' : s > 7 ? 'mild' : 'watery'}${a > 0.68 ? ', sharp' : a > 0.5 ? ', bright' : a < 0.27 ? ', hardly any acid' : ''}${P.PER > 0.85 ? ', strongly perfumed' : P.PER > 0.65 ? ', fragrant' : ''}`; }
  const score = P => clamp(Math.round(clamp((P.BX - 5) * 7.6, 0, 62) + P.PER * 22 + 13 - Math.abs(P.AC - 0.42) * 18 + (P.aroma !== 'classic' ? 5 : 0)), 5, 100);
  function grade(P) { const s = score(P); return { s, g: s >= 88 ? 'S' : s >= 74 ? 'A' : s >= 60 ? 'B' : s >= 46 ? 'C' : 'D' }; }

  function card(p, S, P, G, gate) {
    gate(0, `Leaf: ${{ one: 'a single leaflet instead of three (recessive)', five: 'five leaflets (recessive)', three: P.LFG > 0.75 ? 'three thick, glossy leaflets' : P.LFW < 0.86 ? 'three slim leaflets' : 'three toothed leaflets' }[P.leaf]}${P.gold ? ', golden (recessive)' : ''}${P.varieg ? ', splashed with cream (recessive)' : ''}`, 'leaf type');
    gate(1, `Runners: ${!P.run ? 'none, it stays a neat clump (recessive)' : P.run > 0.85 ? 'many, it wants to travel' : P.run < 0.5 ? 'few' : 'a steady supply'}`, 'runners');
    gate(2, `Flowers: ${P.pk ? (P.PKS > 0.7 ? 'magenta' : 'pink') + ' (dominant)' : 'white'}${P.dbl ? ', double (recessive)' : ''}`, 'flowers'); gate(2, `Bearing: ${P.eb ? 'crops in waves all season (dominant)' : 'one big flush'}`, 'bearing');
    gate(3, `Shape: ${shape(P)}, about ${cm(P.L)} cm`, 'fruit shape'); gate(3, `Trusses: around ${Math.round(P.TR)} berries`, 'trusses'); gate(3, `Seeds: ${P.mur ? 'each grows a small green leaf (recessive)' : `${P.sr ? 'red' : 'golden'}, ${P.SX > 0.65 ? 'standing out from the skin' : P.SX < 0.2 ? 'sunk in deep pits' : 'level with the skin'}`}`, 'seeds');
    gate(4, `Colour: ${P.cname}${G.g.C[0] !== G.g.C[1] ? ' (one red copy, one white)' : ''}${P.BLU > 0.55 && P.ink < 0.4 ? ', pinker where the sun lands' : ''}`, 'ripe colour'); gate(5, `Inside: ${P.fl > 0.75 ? 'red to the core' : P.fl > 0.4 ? 'red with a pale heart' : P.gp && P.fl < 0.4 ? 'pale green' : 'white'}${P.HOL > 0.5 ? ', hollow in the middle' : ''}`, 'inside'); gate(5, `Taste: ${flavour(P)}`, 'taste');
  }

  const RARES = [
    { k: 'sember', name: 'Ember Heart', val: 1.7, rv: 5, txt: 'Snow white outside, glowing red when you bite. White skin over red flesh: two traits that rarely meet.' },
    { k: 'ssnowmoon', name: 'Snow Moon', val: 1.6, rv: 4, txt: 'A huge white berry freckled with red seeds. White skin, red seeds and size, all in one plant.' },
    { k: 'sthorn', name: 'Crown of Thorns', val: 1.7, rv: 4, txt: 'A garden-size berry bristling with green leaves. The old Plymouth gene in a berry over 2.6 cm.' },
    { k: 'swater', name: 'Watermelon Drop', val: 1.7, rv: 4, txt: 'Lime shoulders melting into red. The hill strawberry\'s green gene under full red skin.' },
    { k: 'sjade', name: 'Jade Lantern', val: 1.6, rv: 4, txt: 'Green when ripe, and big enough to share. The green-ripe gene in a berry over 3 cm.' },
    { k: 'sdragon', name: 'Dragon\'s Comb', val: 1.5, rv: 4, txt: 'A folded fan in a colour no fan should have. Cockscomb shape with white, pink or black skin.' },
    { k: 'sobsidian', name: 'Obsidian Fang', val: 1.55, rv: 4, txt: 'Long, black and glossy. Two full red copies, all the pigment genes, and length.' },
    { k: 'stitan', name: 'Titan', val: 1.5, rv: 4, txt: 'Over 8.2 cm. You need two hands to eat it politely.' },
    { k: 'shoney', name: 'Honey Boulder', val: 1.75, rv: 5, txt: 'As big as an egg and as sweet as candy. Size thins out sugar, so this takes generations of picking.' },
    { k: 'scrystal', name: 'Sugar Crystal', val: 1.55, rv: 5, txt: 'Sugar over 15.5 °Bx: every small sweetness gene lined up.' },
    { k: 'sperfume', name: 'Old Perfume', val: 1.6, rv: 5, txt: 'The lost scent of the musk strawberry in a berry you can actually serve. Musk aroma over 3.4 cm.' },
    { k: 'swindow', name: 'Rose Window', val: 1.45, rv: 3, txt: 'Pink pompoms over painted leaves. Pink, double flowers with golden or splashed leaves.' },
    { k: 'smoonlit', name: 'Moonlit Clover', val: 1.4, rv: 2, txt: 'A plant with golden leaves of an odd number. Gold leaf colour with one or five leaflets.' }
  ];
  function rare(G, P) {
    if (P.ink < 0.12 && P.fl > 0.66) return 'sember'; if (P.mur && P.L > 2.6) return 'sthorn'; if (P.gp && P.ink > 0.46) return 'swater'; if (P.gp && P.L > 3) return 'sjade'; if (P.aroma === 'musk' && P.L > 3.4) return 'sperfume'; if (P.L > 5.8 && P.BX > 13.8) return 'shoney';
    if (P.FAN > 0.8 && (P.ink < 0.38 || P.ink > 0.88)) return 'sdragon'; if (P.ink < 0.12 && P.sr && P.L > 4.6) return 'ssnowmoon'; if (P.ink > 0.88 && P.EL > 1.6) return 'sobsidian'; if (P.L > 8.2) return 'stitan'; if (P.BX > 15.5) return 'scrystal'; if (P.pk && P.dbl && (P.gold || P.varieg)) return 'swindow'; if (P.gold && P.leaf !== 'three') return 'smoonlit'; return null;
  }
  const val = P => clamp(0.86 + (score(P) - 52) / 180 + (P.ink < 0.12 || P.ink > 0.88 ? 0.12 : P.ink < 0.4 ? 0.09 : 0) + (P.sr && P.ink < 0.4 ? 0.04 : 0) + (P.gp ? 0.08 : 0) + (P.mur ? 0.12 : 0) + (P.L > 5 ? 0.06 : 0) + (P.pk ? 0.03 : 0), 0.8, 1.45);
  const names = P => [P.gp ? ['Lime', 'Jade', 'Clover', 'Fern'] : P.ink < 0.12 ? (P.HU > 0.35 ? ['Butter', 'Honey', 'Sunbeam', 'Primrose'] : ['Snow', 'Pearl', 'Frost', 'Moon']) : P.ink < 0.4 ? ['Blush', 'Petal', 'Rosy', 'Dawn'] : P.ink < 0.7 ? ['Ruby', 'Scarlet', 'Cherry', 'Summer'] : P.ink < 0.9 ? ['Garnet', 'Velvet', 'Claret', 'Wine'] : ['Midnight', 'Raven', 'Onyx', 'Eclipse'],
    P.mur ? ['Hedgehog', 'Thistle', 'Crown', 'Bramble'] : P.FAN > 0.55 ? ['Fan', 'Comb', 'Shell', 'Ruffle'] : P.EL > 1.7 ? ['Finger', 'Icicle', 'Lantern', 'Bell'] : P.L < 2 ? ['Beads', 'Thimble', 'Button', 'Charm'] : P.L > 5.5 ? ['Goliath', 'Queen', 'Matron', 'Moon'] : P.aroma === 'peach' ? ['Nectar', 'Sorbet', 'Orchard', 'Melba'] : ['Heart', 'Kiss', 'Jewel', 'Valentine']];

  /* what a variety is good for in a cross, in plain words, and how far along a grower should be before taking it on (1 easy to 4 wild) */
  if (window.TIMING) for (const S of window.PLANTS || []) if (/^strawberry/.test(S.id) && !TIMING[S.id]) TIMING[S.id] = 75; // measured with GAME.growTest: 74 to 76 days
  const rec = 'hides in the first cross, back in 1 in 4 grandchildren', half = 'shows in the first cross', mid = 'cross lands between the parents';
  function brings(S) {
    const R = preset(S), q = R.t, g = R.g, out = [], het = R.het || [], bx = q.BX - brOff(q.LZ), off = k => QL[k][0] ? !g[k] : !!g[k], add = (txt, how) => out.push({ txt, how });
    if (off('MUR')) add('Leafy, spiky berries', rec); if (off('GP')) add('Fruit that stays green', rec); if (off('C')) add('White skin', 'one copy turns red to coral, two give white: 1 in 4 grandchildren'); if (q.PIG > 0.9) add('Near-black colour', mid); if (off('SR')) add('Red seeds', half); if (off('PK')) add('Pink flowers', half); if (off('DB')) add('Double flowers', rec); if (off('MO')) add('Single-leaflet leaves', rec); if (off('FV')) add('Five leaflets', rec); if (off('GL')) add('Golden leaves', rec); if (off('VAR')) add('Cream-splashed leaves', rec);
    if (R.ar === 'musk') add('Musk perfume', 'the strongest scent gene: about half the seedlings or more'); if (R.ar === 'peach') add('Peach scent', 'one strong gene: often half the seedlings'); if (R.ar === 'grape') add('Grape-candy scent', 'shows over the plainer scents'); if (R.ar === 'raspberry') add('Raspberry scent', 'shows over the plainer scents');
    if ((q.FAN || 0) > 0.6) add('Folded fan shape', mid); if (q.LZ > 2.6) add('Size', mid); if (q.EL > 1.65) add('Length', mid); if (bx > 13) add('Sugar', mid); if ((q.FL || 0) > 0.9) add('Red to the core', mid); if (q.PER > 0.94 && !/musk|peach|grape|raspberry/.test(R.ar)) add('Wild perfume', mid); if (R.ar === 'pine' && out.length < 3) add('Pineapple scent', 'shows over the plainer scents'); if (off('RN')) add('Neat clumps without runners', rec); if ((q.TR || 0) > 10.5) add('Heavy trusses', mid); if (q.DAYS && q.DAYS < 27) add('Early ripening', mid); if (off('EB') && out.length < 3) add('Fruit all season', half);
    if ((q.RUN || 0) > 0.95) add('Runners everywhere', mid);
    if (het.includes('C') && !off('C')) add('A hidden white copy', 'crossed with a white, half the seedlings can be white'); if (!out.length) add('A steady, plain red parent', 'lets the other parent\'s hidden traits show clearly'); return out;
  }
  const tier = S => { const R = preset(S), g = R.g; return /moschata|viridis|asian/.test(R.grp) || !g.MUR ? 4 : R.grp === 'vescana' || !g.MO || R.t.PIG > 0.9 || g.PK && !g.DB || R.t.BX > 14 ? 3 : !g.C || !g.GL || !g.VAR || !g.DB || R.t.LZ > 2.3 || R.t.PIG < 0.2 ? 2 : 1; };

  const PLUS = [['Runners everywhere', 'Tough and salty-aired. Often passes on runners by the armful, so a good find can fill a bed by itself.'], ['Leafy, spiky berries', 'Can hide for a generation, then come back in spikes. What would it look like on a berry ten times the size?'], ['Fruit that stays green', 'Its green gene often hides. Under red skin it can melt from lime to scarlet, like a watermelon.'], ['Musk perfume', 'A scent most people have never smelled. Getting it into a garden strawberry is the hard part.'], ['Near-black colour', 'Often deepens a cross. Meet it with a white one and the grandchildren can land anywhere from snow to night.'], ['White skin', 'Turns red to coral in the first cross. After that: white, pink, coral, red. Which will you keep?'], ['Pink flowers', 'Often passes pink petals straight on. How dark can you take them?'], ['Double flowers', 'Can tuck extra petals into a flower, two generations on. Try it with pink.'], ['Single-leaflet leaves', 'A 1761 oddity. Its leaf hides, then may turn up on something nobody has seen.'], ['Five leaflets', 'Can add two leaflets to every leaf. Lucky, if you believe in that.'], ['Golden leaves', 'Can light up a whole plant. Red berries on gold, or white?'], ['Cream-splashed leaves', 'Can hide painted leaves for a generation.'], ['Peach scent', 'One strong gene, so the scent often comes through. What colour will your peach berry be?'], ['Grape-candy scent', 'Often gives a cross a purple smell. Does it taste of grape too? Bite one.'], ['Raspberry scent', 'Often adds a dark, raspberry note. Lovely in anything big and plain.'], ['Folded fan shape', 'Can fold a cross into fans. Imagine that in white.'], ['Size', 'Often brings size, though a first cross usually lands in between. Sugar is what you give up for it.'], ['Length', 'Often stretches a round berry into a finger.'], ['Sugar', 'Often adds sweetness. How sweet can a big one get?'], ['Red to the core', 'Can carry red right through a pale heart. Under white skin, that would be something.'], ['Wild perfume', 'Often brings the scent of the hedgerow. The berries shrink; the smell does not.'], ['Red seeds', 'Often passes on red seeds. They stand out best on a white berry.'], ['Neat clumps without runners', 'Can stop a cross from wandering, two generations on.'], ['Heavy trusses', 'Often fills out a shy cropper.'], ['Early ripening', 'Often brings the harvest forward.'], ['Pineapple scent', 'Can lend a tropical note.']];
  if (window.CROSS) for (const S of window.PLANTS || []) {
    if (!/^strawberry/.test(S.id)) continue; const r = rowOf(S), B = brings(S), t = (PLUS.find(([k]) => B.some(b => b.txt === k)) || [])[1], R = preset(S), one = k => (R.het || []).includes(k) ? [1, 0] : [R.g[k], R.g[k]], gg = {}; for (const k in QL) gg[k] = one(k);
    const q = {}; for (const k in QN) q[k] = R.q[k] == null ? QN[k][2] : R.q[k]; Object.assign(q, { grp: R.grp }); const P = Object.assign(q, pheno({ g: gg }, { dom: k => gg[k][0] || gg[k][1] ? 1 : 0, rec: k => !gg[k][0] && !gg[k][1] }, q));
    S.brings = Object.assign({ tease: (t || 'A plain, steady parent. It lets the other side\'s hidden colours show clearly.') + (R.wild ? ' Gathered in the wild, so no two seeds are quite alike.' : ''), nose: `Often ${(AROMA.find(a => a.k === R.ar) || {}).txt}.`, colour: `Usually ${pre(P)}${P.cname}.`, cross: B.slice(0, 3).map(b => `${b.txt}: ${b.how}.`).join(' ') }, S.brings || {});
    if (r) { if (r.x.origin && !S.origin) S.origin = r.x.origin; if (r.x.lv && !S.unlock) { S.unlock = { lv: r.x.lv }; if (r.x.gift) S.unlock.gift = r.x.gift; if (r.x.from) S.unlock.from = r.x.from.map(n => 'Strawberry: ' + n); } } if (S.cool == null) S.cool = tier(S) - 1;
  }

  // which species cross: the garden strawberry and its two American parents freely, the small wild ones hardly at all without a bridge
  const PAIR = { 'ananassa|vescana': 0.7, 'vesca|vescana': 0.42, 'vesca|viridis': 0.45, 'asian|vesca': 0.32, 'asian|viridis': 0.25, 'moschata|viridis': 0.3, 'moschata|vesca': 0.2, 'moschata|vescana': 0.3, 'vescana|viridis': 0.2, 'ananassa|vesca': 0.08, 'ananassa|moschata': 0.08 };
  window.STRAWB = { score, grade, flavour, form, preset, QL, QN, V };
  if (window.CROSS) CROSS.add({
    id: 'strawberry', trim: /^Strawberry: /, noun: 'strawberry', fruit: 'berry', fruits: 'berries', is: S => !!S && /^strawberry/.test(S.id), group: S => preset(S).grp, latin: { ananassa: 'garden strawberry', vesca: 'F. vesca, alpine', moschata: 'F. moschata, musk', viridis: 'F. viridis, hill', asian: 'Asian wild', vescana: 'F. × vescana, bridge' },
    compat: (a, b) => a === b ? 1 : PAIR[[a, b].sort().join('|')] || 0,
    swap: /(royal sovereign|mieze|senga|gariguette|fukuba|white pine|snow giant|blush maiden|peach perfume|midnight|chilean|goliath|cockscomb|red finger|sugar bell|foxy|rose bloom|ruby bloom|virginia|beach|woodland bridge|tortona|hill straw|yunnan|five-leaf|yellow wonder|golden alpine|versailles|double wood|splashed|plymouth|mara des bois)/i,
    selfTxt: 'Bees and wind pollinate strawberries', collectTxt: 'Brushed the open flowers over a dish', QL, QN, AROMA, preset, roll, pheno, apply, short, kind: P => form(P), shape, card, RARES, rare, names, val, brings, tier,
    size: 'LZ', looks: ['EL', 'TIP', 'SHO', 'NK', 'IR', 'FUR', 'FAN', 'BLU', 'WS'], lookAmp: { EL: 0.035, TIP: 0.06, SHO: 0.06, IR: 0.07, FUR: 0.05, FAN: 0.05, BLU: 0.06, WS: 0.06 }, nodes: 5, trialDays: 50, ripeDays: S => ((S.photo && S.photo.ripenDays) || 30) + 4,
    storeTxt: G => G.cl ? 'nursery runner: an exact copy of the variety, but its own seed won\'t come true' : null, cutTxt: 'potted runners: exact copies', selfSay: 'berries',
    clone: { label: 'Pot up its runners', txt: P => P.run ? `Peg the runner tips into small pots, cut them free once rooted. Each is the same plant again.` : 'No runners on this one. Split the clump instead: each piece is the same plant again.', n: P => P.run ? 1 + Math.round(P.run * 3) : 2, why: (p, P, h) => p.ageH < 24 * (P.run ? 40 : 60) ? 'Too young: wait until it is well grown.' : h < 24 * (P.run ? 12 : 24) ? 'Done recently. Give it time to make more.' : null, done: P => P.run ? 'potted up the runners' : 'split the clump', runners: P => P.run },
    scentId: P => 'strawnote_' + P.aroma, fruitOf: Q => { Q.L = +Math.pow(2, Q.LZ).toFixed(2); },
    test: { key: 'BX', cost: 3, sd: 0.55, title: 'Taste and sugar', verb: 'Taste', txt: P => `${P.BX.toFixed(1)} °Bx: ${flavour(P)}`, grade, untold: 'Colour doesn\'t tell you how sweet it is. Taste it.' },
    inside: P => [['layers', P.fl > 0.75 ? 'Red to the core' : P.fl > 0.4 ? 'Red with a pale heart' : P.gp ? 'Pale green flesh' : 'White flesh', P.HOL > 0.5 ? 'A hollow has opened in the middle, as in many big berries' : 'The fine lines feed each seed from the core'], ['sprout', `About ${window.STRAWS ? STRAWS.count(P) : 180} seeds, ${P.sr ? 'red' : 'golden'}`, P.mur ? 'Each one is wrapped in a small green leaf' : 'Each speck is a tiny dry fruit with one seed inside'], ['leaf', `${P.cname[0].toUpperCase()}${P.cname.slice(1)} skin`, P.FM > 0.7 ? 'Firm: travels well' : P.FM < 0.25 ? 'Very soft: eat it today' : 'Keeps a few days in the cool']],
    traits: [['Recessive (needs a copy from both parents)', 'white, green-ripe, leafy seeds, no runners, double flowers, one or five leaflets, golden or splashed leaves'], ['Dominant (one copy is enough)', 'red seeds, pink flowers, fruit all season; musk scent, then peach, over the others'], ['One copy shows halfway', 'red skin: two copies red, one coral, none white'], ['In between', 'size, length, fan shape, sugar, depth of colour, red flesh']]
  });
})();

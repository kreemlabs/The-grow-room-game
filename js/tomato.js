/* Tomato genes, on the shared crossing engine (cross.js). The one-gene traits are the real ones: r, t and B for flesh colour, gf for
 * the flesh that stays green under the red (every "black" tomato), y for clear skin (which turns red into pink), gs stripes, Aft with
 * atv for sun-blackened indigo skin, p peach fuzz, c potato leaf, sp, d, o pear shape, fas extra locules, s branching trusses. */
(function () {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, mix = (a, b, t) => a.map((v, i) => Math.round(lerp(v, b[i], t)));

  // wild type first: 1 = the dominant copy is normal, 0 = the trait itself is dominant
  const QL = {
    R: [1, 'yellow flesh', 0.03], T: [1, 'tangerine flesh', 0.015], B: [0, '', 0], WF: [1, 'white flesh', 0.01], GF: [1, 'black (green-flesh) genes', 0.025], Y: [1, 'clear skin (pink)', 0.05],
    GS: [1, 'stripes', 0.02], BI: [1, 'marbled flesh', 0.015], AFT: [0, '', 0], ATV: [1, 'half of the indigo pair', 0.015], U: [1, 'even ripening', 0.1],
    PE: [1, 'peach fuzz', 0.012], OV: [1, 'pear shape', 0.02], FAS: [1, 'many chambers', 0.04], S: [1, 'branching trusses', 0.015], TRV: [1, 'traveller lobes', 0.003], NOR: [1, 'long keeping', 0.01],
    C: [1, 'potato leaf', 0.04], SP: [1, 'bush habit', 0.05], D: [1, 'dwarf habit', 0.02], CL: [1, 'carrot leaf', 0.006], WO: [0, '', 0], VAR: [1, 'variegated leaves', 0.006]
  };
  const QN = { // [lowest, highest, usual, spread in store seed]
    LZ: [-0.4, 4.3, 2.3, 0.018], EL: [0.55, 3.8, 0.92, 0.012], RIB: [0, 1, 0.12, 0.03], LOC: [2, 14, 3, 0.02], TIP: [0, 1, 0.08, 0.02], NK: [0, 1, 0, 0.012], HOL: [0, 1, 0.05, 0.015], MEAT: [0, 1, 0.45, 0.04], HEART: [0, 1, 0, 0.015],
    BX: [2, 15, 5.5, 0.025], AC: [0, 1, 0.5, 0.05], UM: [0, 1, 0.45, 0.05], HB: [0.4, 1.7, 1, 0.03], BR: [0.4, 1.6, 1, 0.05], TR: [2, 34, 8, 0.02], DAYS: [28, 85, 50, 0.02], IR: [0, 1, 0.2, 0.05], SK: [0, 1, 0.3, 0.05],
    HU: [-1, 1, 0, 0.05], SH: [0, 1, 0.45, 0.06], STR: [0, 1, 0.5, 0.06], IND: [0, 1, 0.5, 0.05], CUR: [0, 1, 0.25, 0.05], LFW: [0.5, 1.5, 1, 0.04]
  };
  const AROMA = [
    { k: 'smoky', w: 'smoke', txt: 'smoky, rich and savoury' }, { k: 'tropical', w: 'passionfruit', txt: 'tropical fruit and apricot' }, { k: 'rose', w: 'rose', txt: 'rose, ripe peach and honey' },
    { k: 'citrus', w: 'lime', txt: 'lime zest and green herbs' }, { k: 'wine', w: 'red wine', txt: 'red wine, black plum and salt' }, { k: 'honey', w: 'melon', txt: 'melon, honey and pear' },
    { k: 'resin', w: 'pine resin', txt: 'pine resin and crushed vine' }, { k: 'classic', w: 'tomato vine', txt: 'sweet-tart and sun-warm vine' }
  ];

  /* ---------- what each variety carries: size is taken from the species list ----------
     [name, numbers, one-gene traits it shows, aroma, extra]. A letter code in the third column flips that gene from wild type */
  const V = [];
  const v = (re, q, g, ar, x) => V.push([re, q, g ? g.split(' ') : [], ar || 'classic', x || {}]);
  v(/^sungold/i, { EL: 0.96, BX: 9.6, AC: 0.5, TR: 15, SK: 0.75, HB: 1.2, MEAT: 0.2, LOC: 2, UM: 0.4 }, 'T', 'tropical', { f1: 1, het: ['R', 'SP'] });
  v(/^sweet 100/i, { EL: 0.98, BX: 8.2, AC: 0.55, TR: 26, SK: 0.65, HB: 1.25, MEAT: 0.15, LOC: 2 }, 'U', 'classic', { f1: 1, het: ['S'] });
  v(/^black cherry/i, { EL: 0.98, BX: 7.6, AC: 0.45, UM: 0.75, TR: 12, SK: 0.45, HB: 1.2, MEAT: 0.2, LOC: 2, SH: 0.7 }, 'GF Y', 'smoky');
  v(/^yellow pear/i, { EL: 1.4, NK: 0.45, BX: 5.6, AC: 0.25, TR: 14, SK: 0.3, HB: 1.25, MEAT: 0.2, LOC: 2 }, 'R OV', 'honey');
  v(/^matt's wild/i, { EL: 1, BX: 8.8, AC: 0.65, UM: 0.55, TR: 13, SK: 0.45, HB: 1.45, BR: 1.5, MEAT: 0.05, LOC: 2 }, '', 'classic', { grp: 'pimpinellifolium' });
  v(/^gardener's delight/i, { EL: 1, BX: 7.4, AC: 0.6, TR: 11, SK: 0.35, HB: 1.15, MEAT: 0.2, LOC: 2 }, 'U', 'classic');
  v(/^juliet/i, { EL: 1.62, BX: 6.6, AC: 0.5, TR: 14, SK: 0.05, HB: 1.15, MEAT: 0.6, LOC: 2 }, 'U', 'classic', { f1: 1 });
  v(/^brandywine/i, { EL: 0.68, RIB: 0.3, LOC: 7, BX: 6.1, AC: 0.45, UM: 0.75, TR: 3, SK: 0.55, HB: 1.25, MEAT: 0.7, SH: 0.6, IR: 0.45, DAYS: 60 }, 'Y FAS C', 'wine');
  v(/^cherokee purple/i, { EL: 0.7, RIB: 0.32, LOC: 6, BX: 6, AC: 0.35, UM: 0.8, TR: 4, SK: 0.55, HB: 1.05, MEAT: 0.65, SH: 0.85, IR: 0.4 }, 'GF Y FAS', 'smoky');
  v(/^black krim/i, { EL: 0.66, RIB: 0.42, LOC: 7, BX: 5.8, AC: 0.4, UM: 0.85, TR: 4, SK: 0.6, HB: 1, MEAT: 0.6, SH: 1, IR: 0.45, HU: 0.2 }, 'GF FAS', 'smoky');
  v(/^mortgage lifter/i, { EL: 0.66, RIB: 0.25, LOC: 8, BX: 5.3, AC: 0.35, UM: 0.55, TR: 4, SK: 0.45, HB: 1.2, MEAT: 0.8, IR: 0.4 }, 'Y FAS', 'rose');
  v(/^big rainbow/i, { EL: 0.62, RIB: 0.4, LOC: 9, BX: 6, AC: 0.2, UM: 0.35, TR: 3, SK: 0.6, HB: 1.2, MEAT: 0.8, IR: 0.5 }, 'R BI FAS', 'honey');
  v(/^kellogg's/i, { EL: 0.68, RIB: 0.24, LOC: 7, BX: 6, AC: 0.3, UM: 0.4, TR: 4, SK: 0.45, HB: 1.15, MEAT: 0.85, IR: 0.35 }, 'T FAS', 'tropical');
  v(/^paul robeson/i, { EL: 0.72, RIB: 0.28, LOC: 6, BX: 6.4, AC: 0.45, UM: 0.95, TR: 4, SK: 0.5, HB: 1, MEAT: 0.6, SH: 0.8, IR: 0.35 }, 'GF FAS', 'smoky');
  v(/^pineapple/i, { EL: 0.62, RIB: 0.48, LOC: 10, BX: 6.4, AC: 0.25, UM: 0.3, TR: 3, SK: 0.65, HB: 1.2, MEAT: 0.85, IR: 0.55 }, 'R BI FAS', 'tropical');
  v(/^better boy/i, { EL: 0.8, RIB: 0.14, LOC: 5, BX: 5, AC: 0.55, TR: 5, HB: 1.1, MEAT: 0.5, SK: 0.35 }, '', 'classic', { f1: 1, het: ['FAS', 'U'] });
  v(/^moneymaker/i, { EL: 0.9, RIB: 0.04, LOC: 3, BX: 4.6, AC: 0.5, UM: 0.3, TR: 8, HB: 1.1, MEAT: 0.4, IR: 0.08, SK: 0.25 }, 'U', 'classic');
  v(/^ailsa craig/i, { EL: 0.9, RIB: 0.05, LOC: 3, BX: 5.6, AC: 0.6, UM: 0.5, TR: 8, HB: 1.1, MEAT: 0.4, IR: 0.1, SH: 0.8 }, '', 'classic');
  v(/^green zebra/i, { EL: 0.86, RIB: 0.08, LOC: 4, BX: 5.8, AC: 0.9, UM: 0.35, TR: 7, MEAT: 0.45, STR: 0.75, SK: 0.3 }, 'R GF GS', 'citrus');
  v(/^japanese black trifele/i, { EL: 1.18, NK: 0.32, RIB: 0.18, LOC: 4, BX: 6, AC: 0.35, UM: 0.9, TR: 6, MEAT: 0.7, SH: 1, SK: 0.45 }, 'GF OV C', 'wine');
  v(/^san marzano/i, { EL: 2.35, NK: 0.18, TIP: 0.34, LOC: 2, BX: 5.6, AC: 0.3, UM: 0.75, TR: 7, MEAT: 0.95, SK: 0.1, HB: 1, IR: 0.2 }, 'SP', 'classic');
  v(/^roma/i, { EL: 1.5, NK: 0.06, TIP: 0.06, LOC: 2, BX: 4.8, AC: 0.4, UM: 0.55, TR: 7, MEAT: 0.9, SK: 0.1, HB: 0.95 }, 'SP U', 'classic');
  v(/^amish paste/i, { EL: 1.3, TIP: 0.3, HEART: 0.3, RIB: 0.16, LOC: 3, BX: 5.6, AC: 0.4, UM: 0.7, TR: 5, MEAT: 0.9, IR: 0.4 }, 'SP', 'classic');
  v(/^celebrity/i, { EL: 0.82, RIB: 0.08, LOC: 5, BX: 4.7, AC: 0.5, TR: 5, MEAT: 0.55, IR: 0.12 }, 'SP U', 'classic', { f1: 1 });
  v(/^early girl/i, { EL: 0.88, LOC: 4, BX: 5.2, AC: 0.6, TR: 6, MEAT: 0.45, IR: 0.12 }, 'SP', 'classic', { f1: 1 });
  v(/^glacier/i, { EL: 0.88, LOC: 3, BX: 5, AC: 0.6, TR: 8, HB: 0.85, MEAT: 0.35 }, 'SP C', 'classic');
  v(/^stupice/i, { EL: 0.9, RIB: 0.1, LOC: 3, BX: 5.8, AC: 0.6, UM: 0.5, TR: 8, HB: 0.95, MEAT: 0.35 }, 'SP C', 'classic');
  v(/^principe borghese/i, { EL: 1.18, TIP: 0.55, LOC: 2, BX: 5.4, AC: 0.45, UM: 0.7, TR: 13, MEAT: 0.8, SK: 0.1 }, 'SP', 'classic');
  v(/^micro tom/i, { EL: 0.96, LOC: 3, BX: 5.2, AC: 0.65, TR: 6, HB: 0.6, MEAT: 0.3, CUR: 0.6 }, 'SP D U', 'classic');
  v(/^tiny tim/i, { EL: 0.95, LOC: 2, BX: 5.6, AC: 0.65, TR: 8, HB: 0.95, MEAT: 0.25 }, 'SP D', 'classic');
  v(/^red robin/i, { EL: 0.94, LOC: 2, BX: 5.8, AC: 0.5, TR: 8, HB: 0.9, MEAT: 0.3 }, 'SP D U', 'classic');
  v(/^tumbling tom/i, { EL: 0.96, LOC: 2, BX: 6, AC: 0.4, TR: 10, HB: 1.1, BR: 1.5, MEAT: 0.2 }, 'R SP D', 'honey');
  // v1.78: colours, shapes and skins the first list had none of
  v(/^indigo rose/i, { EL: 0.95, LOC: 3, BX: 5.6, AC: 0.55, UM: 0.5, TR: 8, HB: 0.95, IND: 0.95, MEAT: 0.45 }, 'AFT ATV SP', 'wine');
  v(/^black beauty/i, { EL: 0.7, RIB: 0.4, LOC: 7, BX: 6.4, AC: 0.4, UM: 1, TR: 3, IND: 1, MEAT: 0.75, IR: 0.45, SK: 0.45 }, 'GF AFT ATV FAS', 'wine');
  v(/^red zebra/i, { EL: 0.9, LOC: 3, BX: 5.6, AC: 0.65, TR: 8, STR: 0.6, MEAT: 0.45 }, 'GS', 'classic');
  v(/^black zebra/i, { EL: 0.9, LOC: 3, BX: 6.2, AC: 0.5, UM: 0.85, TR: 8, STR: 0.8, MEAT: 0.45 }, 'GS GF Y', 'smoky');
  v(/^pink tie-dye/i, { EL: 0.72, RIB: 0.25, LOC: 6, BX: 6.4, AC: 0.45, UM: 0.8, TR: 4, STR: 0.85, MEAT: 0.65, IR: 0.35 }, 'GS GF Y FAS', 'wine');
  v(/^lucid gem/i, { EL: 0.74, RIB: 0.2, LOC: 6, BX: 6.6, AC: 0.3, UM: 0.4, TR: 4, IND: 0.6, MEAT: 0.7 }, 'R BI AFT ATV FAS', 'tropical');
  v(/^costoluto/i, { EL: 0.56, RIB: 0.95, LOC: 10, BX: 5.6, AC: 0.7, UM: 0.75, TR: 4, HB: 1.15, MEAT: 0.5, IR: 0.45, SK: 0.4 }, 'FAS', 'classic');
  v(/^zapotec/i, { EL: 0.6, RIB: 1, LOC: 10, BX: 5.4, AC: 0.4, UM: 0.5, TR: 4, HB: 1.15, HOL: 0.35, MEAT: 0.5, IR: 0.55 }, 'Y FAS', 'rose');
  v(/^purple calabash/i, { EL: 0.56, RIB: 0.9, LOC: 9, BX: 5.8, AC: 0.6, UM: 0.95, TR: 4, HB: 1.1, MEAT: 0.45, IR: 0.65, SK: 0.75, SH: 0.9 }, 'GF Y FAS', 'wine');
  v(/^yellow stuffer/i, { EL: 0.95, RIB: 0.55, LOC: 4, BX: 3.8, AC: 0.3, UM: 0.2, TR: 5, HB: 1.2, HOL: 1, MEAT: 0.6, SK: 0.1 }, 'R', 'honey');
  v(/^oxheart/i, { EL: 1.08, TIP: 0.3, HEART: 0.95, RIB: 0.16, LOC: 6, BX: 5.8, AC: 0.3, UM: 0.6, TR: 3, HB: 1.2, MEAT: 1, CUR: 0.9, LFW: 0.65, IR: 0.45 }, 'Y FAS', 'rose');
  v(/^banana legs/i, { EL: 2.9, TIP: 0.42, LOC: 2, BX: 5, AC: 0.25, TR: 8, HB: 0.9, MEAT: 0.85, STR: 0.25, CUR: 0.75, LFW: 0.7 }, 'R GS SP', 'honey');
  v(/^green sausage/i, { EL: 2.7, TIP: 0.36, LOC: 2, BX: 5.4, AC: 0.75, TR: 7, HB: 0.8, MEAT: 0.75, STR: 0.7, CUR: 0.8, LFW: 0.65 }, 'R GF GS SP', 'citrus');
  v(/^speckled roman/i, { EL: 2.3, TIP: 0.45, LOC: 2, BX: 5.8, AC: 0.4, UM: 0.75, TR: 6, HB: 1.1, MEAT: 0.95, STR: 0.75, CUR: 0.6 }, 'GS', 'classic');
  v(/^andean horned/i, { EL: 2.8, TIP: 0.95, LOC: 2, BX: 5.8, AC: 0.35, UM: 0.8, TR: 6, HB: 1.2, MEAT: 1, IR: 0.55, CUR: 0.7, LFW: 0.7 }, '', 'classic');
  v(/^reisetomate/i, { EL: 0.8, RIB: 0.6, LOC: 12, BX: 5, AC: 0.85, UM: 0.5, TR: 6, HB: 1.05, MEAT: 0.2, IR: 0.8 }, 'TRV FAS', 'classic');
  v(/^garden peach/i, { EL: 0.9, LOC: 3, BX: 5.8, AC: 0.25, TR: 7, HB: 1.1, MEAT: 0.45, HU: 0.6, SK: 0.1 }, 'R PE', 'rose');
  v(/^great white/i, { EL: 0.68, RIB: 0.25, LOC: 8, BX: 5.8, AC: 0.12, UM: 0.2, TR: 4, HB: 1.15, MEAT: 0.9, IR: 0.35 }, 'R WF Y FAS', 'honey');
  v(/^snow white/i, { EL: 0.98, LOC: 2, BX: 7.6, AC: 0.2, UM: 0.2, TR: 14, HB: 1.2, MEAT: 0.2, SK: 0.4 }, 'R WF', 'honey');
  v(/^aunt ruby/i, { EL: 0.66, RIB: 0.28, LOC: 7, BX: 6.4, AC: 0.5, UM: 0.45, TR: 4, HB: 1.15, MEAT: 0.7, IR: 0.4, HU: 0.4 }, 'R GF Y FAS', 'citrus');
  v(/^persimmon/i, { EL: 0.72, RIB: 0.14, LOC: 6, BX: 6.2, AC: 0.25, UM: 0.35, TR: 4, HB: 1.1, MEAT: 0.85, IR: 0.2, HU: 0.5 }, 'T FAS U', 'tropical');
  v(/^red currant/i, { EL: 1, BX: 9.4, AC: 0.7, UM: 0.6, TR: 24, HB: 1.5, BR: 1.6, MEAT: 0, LOC: 2, SK: 0.2, IR: 0.02, LFW: 0.75 }, '', 'classic', { grp: 'pimpinellifolium' });
  v(/^galápagos gold/i, { EL: 1, BX: 9.8, AC: 0.5, UM: 0.4, TR: 10, HB: 1.35, BR: 1.6, MEAT: 0, LOC: 2, SK: 0.1, IR: 0.02 }, 'B CL', 'honey', { grp: 'cheesmaniae' });
  v(/^hairy wild/i, { EL: 1, BX: 5.2, AC: 0.95, UM: 0.2, TR: 14, HB: 1.65, BR: 1.5, MEAT: 0.1, LOC: 2, SK: 0, IR: 0.1, STR: 0.35 }, 'R GF GS PE Y', 'resin', { grp: 'habrochaites' });
  v(/^barry's crazy/i, { EL: 1.2, TIP: 0.5, LOC: 2, BX: 7, AC: 0.3, TR: 32, HB: 1.15, MEAT: 0.25, SK: 0.2 }, 'R S Y', 'honey');
  v(/^silvery fir/i, { EL: 0.72, RIB: 0.2, LOC: 5, BX: 4.8, AC: 0.65, TR: 6, HB: 0.85, MEAT: 0.45 }, 'SP CL FAS', 'resin');
  v(/^variegated/i, { EL: 0.88, LOC: 3, BX: 5.4, AC: 0.55, TR: 7, HB: 1, MEAT: 0.4 }, 'VAR', 'classic');
  v(/^delicious giant/i, { EL: 0.62, RIB: 0.4, LOC: 13, BX: 5, AC: 0.45, UM: 0.55, TR: 2, HB: 1.25, MEAT: 0.85, IR: 0.75, SK: 0.55 }, 'FAS', 'classic');
  v(/^angora/i, { EL: 0.9, LOC: 4, BX: 5.6, AC: 0.45, UM: 0.4, TR: 6, HB: 1.05, MEAT: 0.5 }, 'WO PE', 'rose', { het: ['WO'] });
  v(/^new big dwarf/i, { EL: 0.72, RIB: 0.18, LOC: 6, BX: 5.6, AC: 0.45, UM: 0.6, TR: 3, HB: 1.25, MEAT: 0.65, IR: 0.3 }, 'Y FAS D', 'rose');
  v(/^long keeper/i, { EL: 0.84, LOC: 4, BX: 4.6, AC: 0.6, TR: 6, HB: 0.95, MEAT: 0.7, SK: 0.05, HU: -0.7 }, 'NOR U SP', 'classic');
  v(/^jersey devil/i, { EL: 2.5, TIP: 0.85, LOC: 2, BX: 5.8, AC: 0.3, UM: 0.7, TR: 7, HB: 1.1, MEAT: 0.95, IR: 0.35 }, '', 'classic');

  const brOff = lz => 0.45 * (lz - 1.3); // big fruit dilutes its sugar: this is why a sweet beefsteak is so hard to breed
  const cache = {};
  function preset(S) {
    if (cache[S.id]) return cache[S.id];
    const row = V.find(r => r[0].test(S.name)), F = (S.morph && S.morph.fruit) || { size: 3 }, q = {}, g = {}; for (const k in QL) g[k] = QL[k][0];
    q.LZ = Math.log2(F.size); q.DAYS = (S.photo && S.photo.ripenDays) || 50;
    if (row) { Object.assign(q, row[1]); for (const k of row[2]) g[k] = QL[k][0] ? 0 : 1; } else { q.TR = F.size > 6 ? 4 : F.size > 4 ? 7 : 12; if (/_det/.test(S.id)) g.SP = 0; if (/_dwarf/.test(S.id)) g.SP = g.D = 0; }
    q.BX = (q.BX || 5.5) + brOff(q.LZ); const x = row ? row[4] : {};
    if (F.size > 3.4 && (!row || row[1].IR == null)) q.IR = 0.25;
    return (cache[S.id] = { q, g, ar: row ? row[3] : 'classic', f1: x.f1, het: x.het, grp: x.grp || 'lycopersicum' });
  }

  /* ---------- genes to looks ---------- */
  const INK = { red: [[184, 22, 14], [198, 50, 58]], orange: [[240, 122, 22], [246, 146, 66]], beta: [[242, 138, 16], [248, 160, 58]], yellow: [[244, 192, 40], [246, 222, 112]], white: [[244, 228, 172], [246, 240, 214]], black: [[104, 40, 28], [122, 46, 56]], bronze: [[172, 88, 26], [182, 98, 48]], green: [[164, 160, 40], [142, 172, 72]], jade: [[190, 200, 116], [188, 210, 150]] };
  const SAY = { red: ['red', 'pink'], orange: ['orange', 'apricot'], beta: ['gold-orange', 'apricot'], yellow: ['yellow', 'lemon'], white: ['ivory', 'white'], black: ['black', 'purple'], bronze: ['bronze', 'copper'], green: ['green-gold', 'emerald'], jade: ['pale jade', 'pale jade'] };
  const FLESH = { red: [214, 54, 40], orange: [244, 132, 40], beta: [246, 146, 30], yellow: [246, 206, 86], white: [248, 238, 200], black: [140, 44, 38], bronze: [190, 104, 40], green: [150, 184, 84], jade: [206, 218, 160] };
  const GEL = { red: [200, 62, 30], orange: [240, 146, 40], beta: [242, 156, 36], yellow: [232, 200, 78], white: [226, 224, 160], black: [98, 92, 30], bronze: [150, 124, 36], green: [104, 160, 44], jade: [160, 190, 90] };
  function pheno(G, h, P) {
    const wf = h.rec('WF'), t = h.rec('T'), b = h.dom('B'), r = h.dom('R'), gf = h.rec('GF'), clear = h.rec('Y');
    const base = wf && !r ? 'white' : t ? 'orange' : b ? 'beta' : r ? 'red' : 'yellow', k = !gf ? base : base === 'red' ? 'black' : base === 'orange' || base === 'beta' ? 'bronze' : base === 'yellow' ? 'green' : 'jade';
    const o = { flesh0: k, clear, cname: SAY[k][clear ? 1 : 0] }; let c = INK[k][clear ? 1 : 0].slice();
    if (h.rec('NOR')) { if (k === 'red') { c = [226, 122, 62]; o.cname = 'pale apricot'; } o.keeps = 1; }
    const hu = P.HU; c = hu > 0 ? mix(c, k === 'green' ? [206, 168, 60] : k === 'orange' ? [236, 96, 22] : k === 'yellow' ? [246, 178, 60] : [150, 10, 22], hu * 0.35) : mix(c, [250, 140, 40], -hu * 0.25);
    o.ripe = c; o.flesh = FLESH[k]; o.gel = GEL[k];
    o.bi = h.rec('BI') && !r && !t && !b ? 1 : 0; if (o.bi) o.cname = gf ? 'green and rose marbled' : 'sunset marbled';
    o.striped = h.rec('GS') ? 0.45 + 0.55 * P.STR : 0; o.stripe = k === 'black' ? [56, 96, 40] : k === 'green' ? [44, 92, 34] : k === 'red' ? (clear ? [232, 176, 96] : [236, 170, 52]) : k === 'yellow' || k === 'white' ? [214, 176, 52] : [196, 70, 20];
    o.ind = h.dom('AFT') ? (h.rec('ATV') ? 0.6 + 0.4 * P.IND : 0.16 + 0.1 * P.IND) : 0; o.fuzz = h.rec('PE') ? 1 : 0; o.even = h.rec('U') ? 1 : 0; o.keeps = h.rec('NOR') ? 1 : 0; o.trav = h.rec('TRV') ? 1 : 0; o.comp = h.rec('S') ? 1 : 0;
    o.leaf = h.rec('CL') ? 'carrot' : h.rec('C') ? 'potato' : 'cut'; o.woolly = h.dom('WO'); o.varieg = h.rec('VAR') ? 1 : 0; o.hab = h.rec('D') ? (h.rec('SP') ? 'dwarf' : 'dwarf vine') : h.rec('SP') ? 'bush' : 'vine';
    if (h.rec('FAS')) { o.LOC = Math.max(P.LOC, 4) + 0.8; o.RIB = Math.min(1, P.RIB + 0.03); } else o.LOC = Math.min(P.LOC, 5); // the fas gene lets a beefsteak have many chambers; one good copy closes it back up
    if (h.rec('OV')) o.NK = Math.max(P.NK, 0.24) + 0.14; else o.NK = P.NK * 0.45;
    o.SH = o.even ? P.SH * 0.12 : P.SH; o.TR = o.comp ? Math.min(60, P.TR * 1.7) : P.TR; o.BX = +clamp(P.BX - brOff(P.LZ), 2.5, 13.5).toFixed(1);
    o.L = +Math.pow(2, P.LZ).toFixed(2); o.days = P.DAYS; o.keepDays = Math.round((o.keeps ? 70 : 8) * (0.7 + P.MEAT * 0.7));
    return o;
  }
  const HAB = { vine: 1, bush: 0.62, 'dwarf vine': 0.44, dwarf: 0.32 };
  function apply(p, S, P, G) {
    const ph = p.ph, R = preset(S), habS = !R.g.D ? (!R.g.SP ? 'dwarf' : 'dwarf vine') : !R.g.SP ? 'bush' : 'vine', load = (Math.pow(2, P.LZ * 3) * P.TR) / (Math.pow(2, R.q.LZ * 3) * (R.g.S ? 1 : 1.7) * (R.q.TR || 8));
    ph.yieldMul = +((ph.yieldMul0 || (ph.yieldMul0 = ph.yieldMul || 1)) * clamp(Math.pow(load, 0.14), 0.72, 1.35)).toFixed(3); P.days = P.DAYS / ((S.photo && S.photo.ripenDays) || 50);
    if (window.PHENO) PHENO.hidden(p, S).size = +clamp(P.HB / (R.q.HB || 1) * HAB[P.hab] / HAB[habS], 0.28, 2.4).toFixed(3);
    if (ph.form) { const f = ph.form; f.brLen = (f.brLen0 || (f.brLen0 = f.brLen)) * clamp(0.6 + P.BR * 0.4, 0.7, 1.25); }
    ph.mut = (ph.mut || []).filter(k => k !== 'variegated' || !G.vm); if (P.varieg && !ph.mut.includes('variegated')) { ph.mut.push('variegated'); G.vm = 1; } else if (!P.varieg) delete G.vm;
  }

  /* ---------- words ---------- */
  const form = P => P.trav ? 'traveller cluster' : P.TIP > 0.62 && P.EL > 1.7 ? 'horn' : P.EL > 2.1 ? 'sausage' : P.HOL > 0.6 ? 'lantern' : P.HEART > 0.5 ? 'heart' : P.RIB > 0.62 ? 'ruffle' : P.NK > 0.3 ? 'pear' : P.L < 1.6 ? 'currant' : P.EL > 1.22 ? (P.L < 4 ? 'grape' : 'plum') : P.TIP > 0.45 && P.L < 4.5 ? 'drop' : P.L < 3.6 ? 'cherry' : P.L > 13 ? 'giant' : P.L > 7.6 ? 'beefsteak' : P.L < 5.6 ? 'salad' : 'slicer';
  const skin = P => (P.ind > 0.5 ? 'indigo ' : '') + (P.striped ? 'striped ' : '') + (P.fuzz ? 'fuzzy ' : '');
  const short = P => `${skin(P)}${P.ind > 0.5 && !P.striped && !P.bi ? 'and ' : ''}${P.cname} ${form(P)}`.replace('indigo and', P.ind > 0.5 ? 'indigo and' : '');
  const shape = P => P.trav ? 'a cluster of separate lobes' : `${P.EL > 2 ? 'long' : P.EL > 1.25 ? 'oval' : P.EL < 0.72 ? 'flattened' : 'round'}${P.RIB > 0.55 ? ', deeply pleated' : P.RIB > 0.25 ? ', lightly ribbed' : ''}${P.HEART > 0.5 ? ', heart-shaped' : ''}${P.TIP > 0.5 ? ', pointed' : ''}${P.NK > 0.3 ? ', with a neck' : ''}${P.HOL > 0.6 ? ', hollow' : ''} fruit`;
  const cm = x => x < 3 ? x.toFixed(1) : String(Math.round(x));
  function flavour(P) { const s = P.BX, a = P.AC; const w = s > 8.5 ? 'candy-sweet' : s > 6.8 ? 'very sweet' : s > 5.4 ? 'sweet' : s > 4.4 ? 'mild' : 'watery'; return `${w}${a > 0.72 ? ', sharp' : a > 0.5 ? ', bright' : a < 0.25 ? ', low acid' : ''}${P.UM > 0.75 ? ', deeply savoury' : P.UM > 0.55 ? ', savoury' : ''}`; }
  const score = P => clamp(Math.round(clamp((P.BX - 3) * 8.5, 0, 62) + P.UM * 20 + 14 - Math.abs(P.AC - 0.5) * 16 + (P.aroma !== 'classic' ? 6 : 0)), 5, 100);
  function grade(P) { const s = score(P); return { s, g: s >= 88 ? 'S' : s >= 74 ? 'A' : s >= 60 ? 'B' : s >= 46 ? 'C' : 'D' }; }

  function card(p, S, P, G, gate) {
    gate(0, `Leaf: ${{ carrot: 'finely cut like a carrot top (recessive)', potato: 'broad, smooth-edged potato leaf (recessive)', cut: P.LFW < 0.75 ? 'narrow, wispy leaflets' : 'regular, toothed leaflets' }[P.leaf]}${P.woolly ? ', silver and woolly (dominant)' : ''}${P.varieg ? ', splashed with cream' : ''}`, 'leaf type');
    gate(1, `Habit: ${{ vine: 'vine: climbs and crops until you stop it', bush: 'bush: stops growing at a set height and crops together', 'dwarf vine': 'dwarf vine: thick stem, crinkled leaves, slow to climb', dwarf: 'dwarf: stays small enough for a windowsill' }[P.hab]}`, 'habit');
    gate(3, `Shape: ${shape(P)}, about ${cm(P.L)} cm`, 'fruit shape'); gate(3, `Trusses: ${P.comp ? 'branching sprays of up to ' : 'around '}${Math.round(P.TR)} fruit`, 'trusses');
    if (P.ind > 0.5) gate(3, 'Skin: the sunny side turns blue-black; the patch under the leafy star stays pale', 'skin'); else if (P.ind) gate(3, 'Skin: a violet blush on the shoulders in full sun', 'skin'); if (P.fuzz) gate(3, 'Skin: soft peach fuzz', 'skin');
    gate(4, `Colour: ${skin(P)}${P.cname}`, 'ripe colour'); gate(5, `Inside: ${Math.round(P.LOC)} chambers, ${P.HOL > 0.6 ? 'hollow, made for stuffing' : P.MEAT > 0.75 ? 'dense and meaty, few seeds' : P.MEAT < 0.3 ? 'thin walls, juicy gel' : 'an even mix of flesh and gel'}`, 'inside'); gate(5, `Taste: ${flavour(P)}`, 'taste');
    if (P.keeps) gate(5, `Keeps about ${P.keepDays} days after picking`, 'keeping');
  }

  const RARES = [
    { k: 'tnebula', name: 'Nebula', val: 1.7, rv: 4, txt: 'Blue-black shoulders melting into a marbled sunset, like deep space. Marbled yellow flesh with both indigo genes.' },
    { k: 'tgalaxy', name: 'Galaxy', val: 1.6, rv: 4, txt: 'Night-dark skin with glowing stripes under it. Stripes and both indigo genes in one plant.' },
    { k: 'tdragonegg', name: 'Dragon Egg', val: 1.6, rv: 4, txt: 'Matt, velvety skin with green scales of colour. Peach fuzz over striped green flesh.' },
    { k: 'tvelvet', name: 'Midnight Velvet', val: 1.6, rv: 4, txt: 'Dark fruit under a silver bloom of fuzz. Peach fuzz over black or indigo skin.' },
    { k: 'ttravel', name: 'Traveller\'s Cluster', val: 1.5, rv: 3, txt: 'A knot of little lobes you can pull apart by hand. Two copies of the traveller gene.' },
    { k: 'tlantern', name: 'Paper Lantern', val: 1.4, rv: 4, txt: 'Pleated and hollow, light in the hand. Deep ribs together with hollow fruit.' },
    { k: 'tcomet', name: 'Comet Shower', val: 1.45, rv: 3, txt: 'Huge branching sprays of tiny fruit, dozens on one stem. Branching trusses on tiny fruit.' },
    { k: 'tcandy', name: 'Candy Drop', val: 1.55, rv: 5, txt: 'So much sugar it sticks to your fingers. Sugar over 10.5 °Bx: many small sugar genes lined up.' },
    { k: 'tleviathan', name: 'Leviathan', val: 1.5, rv: 4, txt: 'One slice covers the plate. Fruit over 14 cm, with many chambers.' },
    { k: 'tfang', name: 'Dragon Fang', val: 1.45, rv: 4, txt: 'Long, curved and sharp at the tip. Long fruit, a strong tip and a colour other than red.' },
    { k: 'tsnow', name: 'Snowdrift', val: 1.4, rv: 4, txt: 'Milk-white from skin to core. White flesh under clear skin on ribbed or pointed fruit.' },
    { k: 'tbigsweet', name: 'Honey Giant', val: 1.7, rv: 5, txt: 'A beefsteak that eats like a cherry tomato. Big fruit thins out its sugar, so this takes generations of picking.' }
  ];
  function rare(G, P) {
    if (P.ind > 0.5 && P.bi) return P.L < 6.5 || P.HEART > 0.5 || P.RIB > 0.5 ? 'tnebula' : null;
    if (P.ind > 0.5 && P.striped) return 'tgalaxy'; if (P.fuzz && P.striped && /green|jade/.test(P.flesh0) && P.L > 3) return 'tdragonegg'; if (P.fuzz && (P.ind > 0.5 || P.flesh0 === 'black')) return 'tvelvet';
    if (P.trav && P.cname !== 'red') return 'ttravel'; if (P.HOL > 0.55 && P.RIB > 0.7) return 'tlantern'; if (P.comp && P.L < 2 && P.TR > 26) return 'tcomet'; if (P.L > 7 && P.BX > 7.6) return 'tbigsweet'; if (P.BX > 10.5) return 'tcandy'; if (P.L > 14.6) return 'tleviathan';
    if (P.TIP > 0.62 && P.EL > 1.9 && !/^red$/.test(P.cname)) return 'tfang'; if (P.flesh0 === 'white' && (P.RIB > 0.5 || P.TIP > 0.45 || P.HEART > 0.5)) return 'tsnow'; return null;
  }
  const val = P => clamp(0.86 + (score(P) - 45) / 170 + (P.ind > 0.5 ? 0.12 : 0) + (P.striped ? 0.06 : 0) + (P.cname !== 'red' ? 0.05 : 0) + (P.fuzz ? 0.05 : 0) + (P.RIB > 0.6 ? 0.05 : 0), 0.8, 1.45);
  const names = P => [P.ind > 0.5 ? ['Midnight', 'Raven', 'Eclipse', 'Obsidian'] : P.bi ? ['Sunset', 'Marble', 'Dusk', 'Firelight'] : { red: ['Ruby', 'Ember', 'Scarlet', 'Garnet'], orange: ['Amber', 'Marigold', 'Tangerine', 'Copper'], beta: ['Saffron', 'Amber', 'Honey', 'Marigold'], yellow: ['Golden', 'Lemon', 'Canary', 'Sunny'], white: ['Pearl', 'Ivory', 'Moon', 'Winter'], black: ['Smoky', 'Velvet', 'Mahogany', 'Plum'], bronze: ['Bronze', 'Rust', 'Autumn', 'Toffee'], green: ['Emerald', 'Jade', 'Moss', 'Absinthe'], jade: ['Jade', 'Mist', 'Celadon', 'Pistachio'] }[P.flesh0],
    P.striped ? ['Tiger', 'Comet', 'Zebra Queen', 'Lightning'] : P.TIP > 0.55 && P.EL > 1.6 ? ['Fang', 'Horn', 'Talon', 'Tusk'] : P.HEART > 0.5 ? ['Heart', 'Valentine', 'Sweetheart', 'Locket'] : P.RIB > 0.55 ? ['Ruffles', 'Crown', 'Skirt', 'Cathedral'] : P.L < 3 ? ['Drops', 'Beads', 'Marbles', 'Sparks'] : P.L > 8 ? ['Goliath', 'Matron', 'Steak', 'Moon'] : ['Globe', 'Lantern', 'Jewel', 'Orb']];

  /* what a variety is good for in a cross, in plain words, and how far along a grower should be before taking it on (1 easy to 4 wild) */
  function brings(S) {
    const R = preset(S), q = R.q, g = R.g, out = [], bx = q.BX - brOff(q.LZ), off = k => QL[k][0] ? !g[k] : !!g[k];
    const add = (txt, how) => out.push({ txt, how }), rec = 'hides in the first cross, back in 1 in 4 grandchildren';
    if (off('AFT') && off('ATV')) add('Blue-black skin', 'a blush in the first cross, the full colour in about 1 in 5 grandchildren'); if (off('BI')) add('Marbled sunset flesh', rec); if (off('GS')) add('Stripes', rec); if (off('PE')) add('Peach fuzz', rec); if (off('GF')) add(off('R') ? 'Green-when-ripe flesh' : 'Dark, smoky flesh', rec);
    if (off('B')) add('Deep orange', 'shows in the first cross'); if (off('T')) add('Tangerine flesh', rec); if (off('WF')) add('White flesh', rec); else if (off('R') && !off('GF')) add('Yellow flesh', rec); if (off('Y') && !off('GF')) add('Clear skin: turns red into pink', rec);
    if (off('WO')) add('Silver, woolly leaves', 'shows in half the seedlings'); if (off('CL')) add('Lacy carrot leaves', rec); if (off('VAR')) add('Cream-splashed leaves', rec); if (off('S')) add('Branching sprays of fruit', rec); if (off('TRV')) add('Pull-apart lobes', rec); if (off('D')) add('Windowsill size', rec); if (off('NOR')) add('Months on the shelf', rec);
    if (bx > 8) add('Sugar', 'cross lands between the parents'); if (q.UM > 0.8) add('Deep savoury taste', 'cross lands between the parents'); if (q.LZ > 3.3) add('Size', 'first cross often comes out smaller than you hope'); if (q.EL > 2) add('Length', 'cross lands between the parents'); if ((q.TIP || 0) > 0.6) add('A sharp tip', 'cross lands between the parents'); if ((q.RIB || 0) > 0.6) add('Pleats', 'cross lands between the parents'); if ((q.HOL || 0) > 0.6) add('Hollow fruit', 'cross lands between the parents'); if ((q.HEART || 0) > 0.6) add('Heart shape', 'cross lands between the parents'); if (q.HB > 1.3) add('Raw vigour', 'cross lands between the parents');
    if (!out.length) add('A steady, plain red parent', 'lets the other parent\'s hidden traits show clearly'); return out;
  }
  const tier = S => { const R = preset(S), g = R.g, F = Math.pow(2, R.q.LZ), odd = (g.AFT ? 1 : 0) + (g.PE ? 0 : 1) + (g.WO ? 1 : 0) + (g.TRV ? 0 : 1) + (g.BI ? 0 : 1) + (g.S ? 0 : 1) + (g.VAR ? 0 : 1) + (g.CL ? 0 : 1); return R.grp !== 'lycopersicum' && !/^matt/i.test(S.name) ? 4 : odd ? 3 : F > 7.5 || g.GS === 0 || g.WF === 0 ? 2 : 1; };

  // when the varieties added in v1.80 open: grower level, or a friend's gift, or harvesting their real parents. The older ones have their levels in js/strains.js
  const LV = {
    'Long Keeper': { lv: 2 }, 'Snow White cherry': { lv: 3 }, 'New Big Dwarf': { lv: 3 }, 'Persimmon': { lv: 4 }, 'Speckled Roman': { lv: 4, from: ['San Marzano', 'Amish Paste'] }, 'Costoluto Genovese': { lv: 4 }, 'Yellow Stuffer': { lv: 4 },
    'Red Zebra': { lv: 5, from: ['Green Zebra', 'Moneymaker'] }, 'Oxheart (pink)': { lv: 5, gift: ['ines', 2] }, 'Silvery Fir Tree': { lv: 5 }, 'Great White': { lv: 5 }, 'Andean Horned': { lv: 5 }, 'Purple Calabash': { lv: 5 }, 'Banana Legs': { lv: 5 }, 'Red Currant (wild)': { lv: 5, gift: ['mara', 1] },
    'Garden Peach': { lv: 6, gift: ['jun', 3] }, 'Black Zebra': { lv: 6, from: ['Green Zebra', 'Black Krim'] }, 'Jersey Devil': { lv: 6 }, 'Zapotec Pleated': { lv: 6 }, "Aunt Ruby's German Green": { lv: 6 }, 'Green Sausage': { lv: 6 }, "Barry's Crazy Cherry": { lv: 6 }, 'Indigo Rose': { lv: 6 },
    'Pink Tie-Dye': { lv: 7, from: ['Black Zebra', 'Brandywine'] }, 'Variegated': { lv: 7 }, 'Angora': { lv: 7 }, 'Delicious Giant': { lv: 7 }, 'Reisetomate': { lv: 7 }, 'Galápagos Gold (wild)': { lv: 8 }, 'Black Beauty': { lv: 8 }, 'Lucid Gem': { lv: 8, from: ['Black Beauty', 'Big Rainbow'] }, 'Hairy wild tomato': { lv: 9 },
  };
  // what the unlock list and plant cards read (js/strains.js): how special it is, where it comes from, and a hint of what it might add to a cross
  const FROM = [[/wild|matt's/i, 'Wild'], [/brandywine|cherokee|krim|mortgage|rainbow|kellogg|robeson|pineapple|yellow pear|trifele|san marzano|amish|borghese|costoluto|zapotec|calabash|oxheart|andean|reisetomate|peach|great white|ruby|persimmon|silvery|new big|speckled|banana/i, 'Heirloom']];
  const PLUS = [['Blue-black skin', 'Two genes make the night skin. Cross it with something striped or marbled and grow out the grandchildren. What sky will you get?'], ['Marbled sunset flesh', 'Often hides, then comes back in the grandchildren, as red flames through gold. No two marble alike.'], ['Stripes', 'Often carries stripes into any colour you cross it with. Which two colours will meet?'], ['Peach fuzz', 'Can put velvet on any tomato. Over dark skin it turns silver. Over stripes, who knows?'], ['Dark, smoky flesh', 'Often brings dusky colour and a deep, savoury taste. With clear skin it can turn purple.'], ['Green-when-ripe flesh', 'Green all the way through, even ripe. Over red it can turn brown, black or something odder.'], ['Branching sprays of fruit', 'Can turn a handful of fruit into a fountain of them. How small, how many?'], ['Silver, woolly leaves', 'About half its seedlings often come up silver and soft.'], ['Pull-apart lobes', 'A strange one. Its lobes hide for a generation, then may come back on something you have never seen.'], ['Sugar', 'Often adds sweetness. Getting it into a big fruit is the hard part: how sweet can you go?'], ['Tangerine flesh', 'Can turn reds into glowing orange, often with a fruity taste.'], ['White flesh', 'Can wash colour out to ivory. What would a white heart or a white ruffle look like?'], ['Pleats', 'Often passes on some of its ruffles. Cross it with a hollow one and see.'], ['Heart shape', 'Often adds weight and a pointed heart to a cross.'], ['A sharp tip', 'Often stretches a cross into horns and fangs. What colour will yours be?'], ['Hollow fruit', 'Can open up a fruit like a lantern.'], ['Length', 'Often stretches a round tomato into a sausage or plum.'], ['Windowsill size', 'Can shrink a giant vine to fit a shelf, two generations on.'], ['Clear skin: turns red into pink', 'Can turn red pink, and black purple.'], ['Yellow flesh', 'Opens the door to golds, whites and marbles.'], ['Lacy carrot leaves', 'Can give a cross fine, fern-like leaves.'], ['Cream-splashed leaves', 'Can hide cream-splashed leaves for a generation.'], ['Months on the shelf', 'Can add weeks to how long a cross keeps.'], ['Size', 'Often brings size, though a first cross usually lands in between.']];
  if (window.CROSS) for (const S of window.PLANTS || []) {
    if (!/^tomato/.test(S.id)) continue; const B = brings(S), t = (PLUS.find(([k]) => B.some(b => b.txt === k)) || [])[1], R = preset(S), F = FROM.find(([re]) => re.test(S.name)), P = pheno({ g: R.g }, { dom: k => R.g[k] ? 1 : 0, rec: k => !R.g[k], avg: k => R.q[k] == null ? QN[k][2] : R.q[k] }, Object.assign({}, ...Object.keys(QN).map(k => ({ [k]: R.q[k] == null ? QN[k][2] : R.q[k] }))));
    S.brings = Object.assign({ tease: t || 'A plain, steady parent. It lets the other side\'s hidden colours show clearly.', nose: `Often ${(AROMA.find(a => a.k === R.ar) || {}).txt}.`, colour: `Usually ${skin(P)}${P.cname}.`, cross: B.slice(0, 3).map(b => `${b.txt}: ${b.how}.`).join(' ') }, S.brings || {});
    if (F && !S.origin) S.origin = F[1]; if (S.cool == null) S.cool = tier(S) - 1; if (LV[S.name] && !S.unlock) S.unlock = LV[S.name];
  }

  window.TOMATO = { score, grade, flavour, form, preset, QL, QN };
  if (window.CROSS) CROSS.add({
    id: 'tomato', noun: 'tomato', fruit: 'fruit', fruits: 'fruit', is: S => !!S && /^tomato/.test(S.id), group: S => preset(S).grp || 'lycopersicum',
    latin: { lycopersicum: 'S. lycopersicum', pimpinellifolium: 'S. pimpinellifolium, wild currant', cheesmaniae: 'S. cheesmaniae, island wild', habrochaites: 'S. habrochaites, hairy wild' },
    compat: (mom, dad) => mom === dad ? 1 : mom === 'habrochaites' ? 0 : dad === 'habrochaites' ? 0.35 : 0.92, // the hairy wild one only works as the pollen parent, as in real breeding
    swap: /^(sungold|black cherry|matt's|brandywine|big rainbow|green zebra|san marzano|micro tom|indigo rose|black beauty|banana legs|andean|oxheart|costoluto|yellow stuffer|reisetomate|garden peach|great white|barry's|red currant|galápagos|hairy wild|silvery|variegated|delicious giant|angora)/i, selfTxt: 'Tomato flowers pollinate themselves', collectTxt: 'Buzzed the open flowers over a vial', QL, QN, AROMA, preset, pheno, apply, short, kind: P => `${P.striped ? 'striped ' : ''}${form(P)}`, shape, card, RARES, rare, names, val, size: 'LZ', looks: ['EL', 'RIB', 'TIP', 'NK', 'IR', 'HEART', 'STR', 'SK', 'IND'], lookAmp: { EL: 0.009, IND: 0.05, STR: 0.06, NK: 0.02 }, nodes: 7, trialDays: 60, ripeDays: S => ((S.photo && S.photo.ripenDays) || 50) * 0.9 + 8,
    brings, tier, scentId: P => ({ smoky: 'tomato_black', wine: 'tomato_black', tropical: 'tomato_sungold', citrus: 'tomato_green_zebra' })[P.aroma] || (P.MEAT > 0.8 ? 'tomato_roma' : 'tomato'), fruitOf: Q => { Q.L = +Math.pow(2, Q.LZ).toFixed(2); if (Q.striped) Q.striped = 0.45 + 0.55 * Q.STR; if (Q.ind > 0.5) Q.ind = 0.6 + 0.4 * Q.IND; },
    test: { key: 'BX', cost: 3, sd: 0.42, title: 'Taste and sugar', verb: 'Taste', txt: P => `${P.BX.toFixed(1)} °Bx: ${flavour(P)}`, grade, untold: 'Size and colour don\'t tell you. Taste it.' },
    inside: P => [['layers', `${Math.round(P.LOC)} chambers`, P.HOL > 0.6 ? 'Hollow, with a small seed core: a stuffing tomato' : P.MEAT > 0.75 ? 'Thick flesh, little gel: good for sauce' : P.MEAT < 0.3 ? 'Thin walls and lots of gel: bursts when you bite' : 'Even walls and gel'], ['sprout', `About ${Math.round(clamp(P.LOC * (P.L < 2 ? 14 : 24) * (1.15 - P.MEAT * 0.75), 14, 420))} seeds`, 'Each sits in its own drop of gel'], ['leaf', `${P.cname[0].toUpperCase()}${P.cname.slice(1)}${P.clear ? ', clear skin' : ', yellow skin'}`, P.clear ? 'Clear skin shows the flesh as it is' : 'Yellow skin warms the colour of the flesh']],
    traits: [['Recessive (needs a copy from both parents)', 'yellow, tangerine, white, black, pink, stripes, marbled, fuzz, pear, potato leaf, bush and dwarf habit'], ['Dominant (one copy is enough)', 'red, indigo blush, beta-orange, woolly leaves'], ['In between', 'size, length, ribs, sugar, days to ripe']]
  });
})();

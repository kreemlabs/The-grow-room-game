/* Pumpkins, squash and corn on the shared crossing engine (cross.js). The genes and what they look like live in gourds.js and maize.js;
 * here they are registered, with the words the breeding screens, the pheno card and the unlock list use. Load after cross.js. */
(function () {
  if (!window.CROSS) return;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), cap1 = s => s[0].toUpperCase() + s.slice(1);
  const qn = M => { const o = {}; for (const k in M.Q) { const [lo, hi] = M.Q[k]; o[k] = [lo, hi, M.D0[k] == null ? (lo + hi) / 2 : M.D0[k], +(M.SDV[k] / (hi - lo)).toFixed(4)]; } return o; };
  const gradeOf = s => ({ s, g: s >= 88 ? 'S' : s >= 74 ? 'A' : s >= 60 ? 'B' : s >= 46 ? 'C' : 'D' });
  const HIDES = 'often hides in the first cross and comes back in about 1 in 4 grandchildren', SHOWS = 'often shows in the first cross', MIDDLE = 'the first cross lands somewhere between its parents';

  /* ==================== pumpkins and squash ==================== */
  const U = window.GOURDS;
  if (U) {
    const cn = U.CNAME, pc = U.C2NAME, PATN = { S: 'stripes', F: 'flames', D: 'speckles', M: 'marbling', C: 'a dipped tip', H: 'green shoulders', N: 'lace', Q: 'a colour for every rib' };
    const QM = {
      CH: [U.DOM.CH, 'n', 0.02, l => l === 'n' ? 'warm skin with no green in it' : cn[l] + ' skin'], CA: [U.DOM.CA, 'O', 0.03, l => cn[l] + ' skin'], PA: [U.DOM.PA, 'n', 0.02, l => l === 'n' ? '' : PATN[l]], P2: [U.DOM.P2, 'l', 0.03, l => pc[l] + ' markings'],
      TU: [U.DOM.TU, 'T', 0.02, 'the turban button'], HL: [U.DOM.HL, 'H', 0.01, 'seeds without hulls'], BU: [U.DOM.BU, 'v', 0, l => l === 'v' ? 'a running vine' : ''], SL: [U.DOM.SL, 'n', 0, l => l === 'n' ? 'plain green leaves' : ''], FL: [U.DOM.FL, 'O', 0.02, l => ({ O: 'orange', Y: 'gold', W: 'pale', G: 'green' })[l] + ' flesh'],
    };
    const AROMA = [{ k: 'chestnut', w: 'roast chestnut', txt: 'roast chestnut and warm butter' }, { k: 'honey', w: 'honey', txt: 'honey, vanilla and baked apple' }, { k: 'melon', w: 'melon', txt: 'ripe melon and cucumber' }, { k: 'hazel', w: 'hazelnut', txt: 'hazelnut and brown sugar' }, { k: 'corn', w: 'sweetcorn', txt: 'sweetcorn and cream' }, { k: 'fresh', w: 'cut grass', txt: 'cut grass and fresh cucumber' }, { k: 'pumpkin', w: 'pumpkin', txt: 'earthy, sweet pumpkin' }];
    const AR = [[/Kuri|Kabocha|Buttercup/, 'chestnut'], [/Honeynut|Butternut|Candy|Provence|Lakota/, 'honey'], [/Marina|Cinderella|Eysines|Queensland/, 'melon'], [/Futsu|Acorn|Seminole|Hubbard/, 'hazel'], [/Delicata|Carnival|Jarrahdale/, 'corn'], [/Tromboncino|Pattypan|Spaghetti|Crown/, 'fresh']];
    const preset = S => { const P = U.preset(S), q = {}, g = {}; for (const k in P.q) q[k] = P.q[k][0]; for (const k in P.g) g[k] = P.g[k].join(''); return { q, g, grp: P.grp, ar: (AR.find(([re]) => re.test(S.name)) || [, 'pumpkin'])[1] }; };
    const score = P => clamp(Math.round((P.BX - 2) * 5.2 + P.TH * 60 + (P.aroma !== 'pumpkin' && P.aroma !== 'fresh' ? 6 : 0)), 5, 100);
    const flavour = P => `${U.sweet(P.BX)}, ${P.fk === 'O' ? 'dense orange' : P.fk === 'Y' ? 'golden' : P.fk === 'W' ? 'pale, mild' : 'greenish'} flesh`;
    const shape = P => `${P.shape}${P.RN && P.RD > 0.12 ? `, ${P.RD > 0.65 ? 'deeply' : 'lightly'} ribbed` : ', smooth'}${P.WT > 0.5 ? ', warty' : ''}`;
    function brings(S) {
      const R = preset(S), q = R.q, g = R.g, out = [], add = (txt, how) => out.push({ txt, how }), ch = g.CH[0], ca = g.CA[0], pats = [...new Set(g.PA)].filter(k => k !== 'n');
      if (ch === 'B' || ch === 'S') add('Blue-grey skin', 'often shows over warm colours, and hides under dark green'); else if (ch !== 'n') add('Dark skin', SHOWS); else if (ca !== 'O') add(cap1(cn[ca]) + ' skin', ca === 'W' || ca === 'Y' || ca === 'P' ? HIDES : 'can show or hide, depending on the partner');
      for (const k of pats) if (k !== 'Q') add(cap1(PATN[k]) + ' in ' + pc[g.P2[Math.min(1, pats.indexOf(k))]], 'often shows in at least half the first cross'); if (!pats.length && g.P2[0] !== 'l') add(`Hidden ${pc[g.P2[0]]} paint`, 'only shows once a pattern gene meets it');
      if (g.TU === 'tt') add('The turban button', HIDES); if (g.HL === 'hh') add('Hull-less seeds', HIDES); if (g.BU[0] === 'B') add('A tidy bush plant', SHOWS);
      for (const [k, v, t] of [['CK', 0.5, 'Corky peanuts'], ['BL', 0.5, 'Blisters'], ['WG', 0.3, 'Horns and scallops'], ['WT', 0.3, 'Warts'], ['RD', 0.7, 'Deep ribs'], ['BM', 0.45, 'Powdery bloom'], ['NK', 0.5, 'A long neck'], ['BN', 0.6, 'A curl'], ['BX', 11.5, 'Sugar'], ['TH', 0.36, 'Thick flesh']]) if (q[k] >= v) add(t, MIDDLE);
      if (q.LZ > 5.7) add('Sheer size', 'the first cross is often smaller than you hope'); else if (q.LZ < 3.6) add('Pocket size', MIDDLE); if (!out.length) add('A steady, plain orange parent', 'often lets the other side\'s colours show clearly'); return out;
    }
    const names = P => [({ K: ['Midnight', 'Raven', 'Coal', 'Witching'], G: ['Moss', 'Ivy', 'Forest', 'Jade'], S: ['Storm', 'Slate', 'Harbour', 'Thunder'], B: ['Blue', 'Frost', 'Moon', 'Glacier'], O: ['Harvest', 'Ember', 'Lantern', 'Amber'], R: ['Scarlet', 'Ruby', 'Dragon', 'Crimson'], A: ['Golden', 'Honey', 'Saffron', 'Sunny'], T: ['Biscuit', 'Fawn', 'Oat', 'Toffee'], M: ['Cocoa', 'Mahogany', 'Umber', 'Truffle'], P: ['Coral', 'Rose', 'Blush', 'Flamingo'], Y: ['Lemon', 'Butter', 'Primrose', 'Canary'], W: ['Ghost', 'Pearl', 'Snow', 'Ivory'] })[P.ck] || ['Autumn', 'Old'],
      P.turban ? ['Turban', 'Sultan', 'Mushroom', 'Cap'] : P.WG > 0.5 ? ['Crown', 'Star', 'Claw', 'Jester'] : P.NK > 0.4 ? ['Swan', 'Trumpet', 'Bell', 'Heron'] : P.WT > 0.5 || P.BL > 0.5 ? ['Toad', 'Barnacle', 'Reef', 'Ogre'] : P.KG > 20 ? ['Goliath', 'Mammoth', 'Titan', 'Whale'] : P.KG < 0.5 ? ['Button', 'Acorn', 'Pip', 'Thimble'] : P.RD > 0.6 ? ['Carriage', 'Cathedral', 'Bellows', 'Wheel'] : ['Moon', 'Globe', 'Lantern', 'Drum']];
    const D = CROSS.add({
      id: 'squash', noun: 'pumpkin', fruit: 'fruit', fruits: 'fruit', is: U.is, group: S => U.preset(S).grp, latin: { maxima: 'C. maxima', moschata: 'C. moschata', pepo: 'C. pepo' },
      compat: (a, b) => a === b ? 1 : a !== 'pepo' && b !== 'pepo' ? 0.42 : a === 'pepo' && b === 'pepo' ? 1 : a === 'moschata' || b === 'moschata' ? 0.25 : 0, // as in real breeding: moschata is the bridge, maxima and pepo refuse each other
      QL: {}, QN: qn(U), QM, AROMA, preset, roll: U.stray, pheno: G => U.pheno(G), apply: (p, S, P) => U.apply(p, S, P), fruitOf: U.size, short: P => U.shortName(P).toLowerCase(), kind: P => P.shape, shape, card: U.cardLines, RARES: U.RARES, rare: U.rare, names, val: (P, S) => U.val(P, S),
      size: 'LZ', looks: ['AS', 'RD', 'LM', 'BN', 'WT', 'CK', 'BL', 'PW', 'SH', 'HU', 'PO', 'GL', 'BM'], lookAmp: { AS: 0.008, BN: 0.05, PW: 0.06, SH: 0.05, HU: 0.05, PO: 0.02, LM: 0.05 }, nodes: 10, outcross: 3, trialDays: 75, ripeDays: S => ((S.photo && S.photo.ripenDays) || 50) * 0.9 + 12,
      swap: /./, selfTxt: 'Bees carry the pollen from flower to flower', collectTxt: 'Picked an open male flower and tapped it over a vial', brings, tier: S => S.tier || 1,
      test: { key: 'BX', cost: 3, sd: 0.5, title: 'Taste and sugar', verb: 'Taste', txt: P => `${P.BX.toFixed(1)} °Bx: ${flavour(P)}`, grade: P => gradeOf(score(P)), untold: 'The skin gives nothing away. Taste it.' },
      inside: P => [['layers', `${P.TH > 0.32 ? 'Thick' : P.TH > 0.22 ? 'Medium' : 'Thin'} ${{ O: 'orange', Y: 'gold', W: 'cream', G: 'green-gold' }[P.fk]} flesh`, P.TH > 0.32 ? 'Plenty to cook with' : P.TH < 0.2 ? 'Mostly hollow: made for carving, or for its seeds' : 'A fair share of flesh and hollow'], ['sprout', P.hulless ? 'Dark green seeds, no hulls' : 'Plump cream seeds', P.hulless ? 'Roast them as they are, or press them for oil' : 'Rinse off the strings and roast them'], ['box', U.wt(P.KG), `About ${P.L < 10 ? P.L.toFixed(1) : Math.round(P.L)} cm the long way`]],
      traits: [['Needs a copy from both parents', 'turban button, hull-less seeds, white skin, a colour for every rib'], ['One copy is enough', 'dark and blue skins, bush habit, silver leaves, and every pattern: stripes, flames, speckles, lace'], ['In between', 'size, length, ribs, warts, neck, sugar']],
      scentId: () => null,
    });
    const START = /Small Sugar|Jack Be Little|Squash: Acorn|Waltham/, OLD = /Seminole|Futsu|Marina|Tromboncino|Lakota|Candy Roaster/, NEW = /Atlantic|Honeynut|Lumina|Carnival|One Too|Baby Boo|Small Sugar|Howden|Jack Be/;
    const LOCK = { 'Pumpkin: Atlantic Giant': { lv: 8, from: ['Squash: Boston Marrow', 'Pumpkin: Howden (carving)'] }, 'Pumpkin: One Too Many': { lv: 9, from: ['Pumpkin: Lumina', 'Pumpkin: Cinderella (Rouge Vif d\'Etampes)'] }, 'Pumpkin: Cinderella (Rouge Vif d\'Etampes)': { lv: 4, gift: ['ines', 1] }, 'Squash: Honeynut': { lv: 4, from: ['Squash: Waltham Butternut'] }, 'Gourd: Lakota': { lv: 6, gift: ['mara', 2] }, 'Pumpkin: Marina di Chioggia': { lv: 6, gift: ['priya', 2] } };
    for (const S of window.PLANTS || []) if (U.is(S)) {
      const R = preset(S), P = CROSS.pheno(D, { grp: R.grp, q: Object.fromEntries(Object.entries(R.q).map(([k, v]) => [k, [v, v]])), g: Object.fromEntries(Object.entries(R.g).map(([k, v]) => [k, v.split('')])), ar: [R.ar, R.ar] }), B = brings(S), m = U.MORE[S.name];
      S.brings = { tease: m ? m[1] : '', nose: `The flesh often smells of ${AROMA.find(a => a.k === R.ar).txt}.`, colour: `Often ${U.shortName(P).toLowerCase()}. Some plants stray in shape, skin or colour.`, cross: B.slice(0, 3).map(b => `${b.txt}: ${b.how}.`).join(' ') };
      if (!S.origin && !NEW.test(S.name)) S.origin = OLD.test(S.name) ? 'Landrace' : 'Heirloom'; S.cool = (S.tier || 1) - 1; if (START.test(S.name)) S.unlock = { lv: 1 }; else if (LOCK[S.name]) S.unlock = LOCK[S.name];
    }
  }

  /* ==================== corn ==================== */
  const Z = window.MAIZE;
  if (Z) {
    const TXT = { Y: l => ({ O: 'orange', Y: 'yellow', y: 'white' })[l] + ' hearts', I: l => l === 'i' ? 'the colour switch' : '', C: l => l === 'c' ? 'uncoloured kernels' : '', PR: l => l === 'r' ? 'red and pink kernels' : '', AN: l => ({ l: 'lighter shades', p: 'pastel shades' })[l] || '', BZ: 'bronze kernels', JG: '', SU: 'the sweet gene', FL: 'soft, floury kernels', PC: l => ({ K: 'flame stripes', N: 'amber skin', n: 'clear skin' })[l] || '', CB: 'a white cob', HC: l => ({ r: 'red-striped husks', g: 'green husks' })[l] || '', SK: l => ({ p: 'pink silks', g: 'pale silks' })[l] || '', ST: '', JP: 'ribbon-striped leaves', TU: '', SR: 'starred kernels', ZB: 'zebra leaves', BP: 'bear-paw ears', ZZ: 'shoepeg kernels', SM: 'huitlacoche' };
    const QM = {}; for (const k in Z.DOM) QM[k] = [Z.DOM[k], Z.G0[k][0], /SR|ZB|BP|ZZ|SM/.test(k) ? 0.012 : /JG|TU|JP/.test(k) ? 0.004 : 0.02, TXT[k]];
    const AROMA = [{ k: 'violet', w: 'dark berries', txt: 'dark berries and wet stone' }, { k: 'toast', w: 'toasted nuts', txt: 'toasted nuts and warm bread' }, { k: 'honey', w: 'honey', txt: 'honey, milk and green silk' }, { k: 'popcorn', w: 'popcorn', txt: 'buttered popcorn' }, { k: 'hay', w: 'hay', txt: 'sweet hay and dry husk' }], AR = { sweet: 'honey', pop: 'popcorn', flour: 'toast', wild: 'hay' };
    const kindOf = S => (Z.VARS.find(v => v[0] === S.name) || [, , {}])[2].kind;
    const preset = S => { const P = Z.preset(S), q = {}, g = {}; for (const k in P.q) q[k] = P.q[k][0]; for (const k in P.g) g[k] = P.g[k].join(''); return { q, g, ar: /Kculli|Black Aztec/.test(S.name) ? 'violet' : AR[kindOf(S)] || 'hay' }; };
    const pop = P => Math.round(16 + P.KQ * 0.3), told = P => P.kind === 'sweet' ? `${(7 + P.KQ * 0.17).toFixed(1)} °Bx: ${P.KQ > 74 ? 'candy-sweet' : P.KQ > 55 ? 'very sweet' : 'sweet, with old-fashioned corn flavour'}` : P.kind === 'popcorn' ? `pops to ${pop(P)} times its size${P.KQ < 40 ? ', with plenty of old maids' : ''}` : `${(7.5 + P.KQ * 0.055).toFixed(1)}% protein: ${P.floury ? 'grinds soft as talc' : P.kind === 'dent' ? 'good for masa and meal' : 'grinds to a hard, bright meal'}`;
    const len = P => P.EL > 21 ? 'long' : P.EL < 9 ? 'tiny' : P.RW > 15 ? 'fat' : 'slim', shape = P => `${len(P)} ears, ${P.RW} rows${P.IR > 0.6 ? ', very crooked' : P.IR > 0.35 ? ', a little crooked' : ''}`;
    function brings(S) {
      const R = preset(S), g = R.g, q = R.q, out = [], add = (txt, how) => out.push({ txt, how }), two = (k, l) => g[k] === l + l, any = (k, l) => g[k].includes(l);
      if (g.C[0] !== g.C[1] || g.PR[0] !== g.PR[1]) add('Many colours on one ear', 'every kernel draws its own, so no two ears match'); else if (any('C', 'C')) add('Dark kernels', 'the first ears you cross already show it, kernel by kernel');
      if (any('AN', 'p')) add('Pastel shades', HIDES); if (any('JG', 'S')) add('The jumping gene: freckles and slashes', SHOWS); if (any('PC', 'R')) add('Red skin over every kernel', SHOWS + ', and covers what lies beneath'); if (any('PC', 'K')) add('Flame-striped skin', SHOWS); if (any('BZ', 'b')) add('Bronze and copper', HIDES);
      if (two('SU', 's')) add('Sweetness', HIDES); if (two('JP', 'j')) add('Ribbon-striped leaves', HIDES); if (any('TU', 'T')) add('A husk round every kernel', SHOWS); if (g.ST[0] === 'P') add('Purple stalks', SHOWS); if (any('Y', 'O')) add('Orange hearts', 'deepens yellow, kernel by kernel');
      if (['SR', 'ZB', 'BP', 'ZZ', 'SM'].some(k => /[a-z]/.test(g[k]))) add('Something hidden', 'some plants carry a secret that needs two copies to show'); if (q.EN > 2.5) add('Many ears', MIDDLE); if (q.LZ > 4.4) add('Long ears', MIDDLE); if (q.HT < 0.65) add('Short plants', MIDDLE); if (q.KQ > 68) add('Good eating', MIDDLE);
      if (!out.length) add('A clean, plain background', 'often lets the partner\'s colours show clearly'); return out;
    }
    const names = P => { const c = P.cname; return [/rainbow|tricolour|opal/.test(c) ? ['Carnival', 'Jewel', 'Kaleido', 'Confetti'] : /black|midnight/.test(c) ? ['Raven', 'Midnight', 'Obsidian', 'Night'] : /blue|violet|teal/.test(c) ? ['Storm', 'Violet', 'Twilight', 'Mesa'] : /ruby|rose|pink|blood|garnet|coral/.test(c) ? ['Ruby', 'Rose', 'Ember', 'Cherry'] : /green/.test(c) ? ['Jade', 'Emerald', 'Lagoon', 'Fern'] : /white|cream/.test(c) ? ['Pearl', 'Snow', 'Ivory', 'Moon'] : ['Golden', 'Amber', 'Sunrise', 'Honey'], P.kind === 'popcorn' ? ['Crackle', 'Pop', 'Sparks', 'Firework'] : P.kind === 'sweet' ? ['Sugar', 'Kiss', 'Syrup', 'Treat'] : P.kind === 'flour' ? ['Mill', 'Loaf', 'Hearth', 'Stone'] : P.EL > 22 ? ['Spear', 'Tower', 'Lance', 'Column'] : ['Glass', 'Beads', 'Gem', 'Mosaic']]; };
    const D = CROSS.add({
      id: 'corn', noun: 'corn', fruit: 'ear', fruits: 'ears', is: Z.is, QL: {}, QN: qn(Z), QM, AROMA, preset, roll: Z.stray, pheno: G => Z.pheno(G), apply: (p, S, P) => Z.apply(p, S, P), fruitOf: Q => { Q.EL = Q.L = +Math.pow(2, Q.LZ).toFixed(1); }, short: P => Z.shortName(P).toLowerCase(), kind: P => `${len(P)} ${Z.KIND[P.kind]}`, shape, card: Z.cardLines, RARES: Z.RARES, rare: Z.rare, names, val: P => Z.val(P),
      size: 'LZ', looks: ['TP', 'IR', 'KS', 'KT', 'PT'], lookAmp: { IR: 0.05, TP: 0.05 }, nodes: 8, outcross: 3.6, trialDays: 70, ripeDays: S => (S.photo && S.photo.ripenDays || 45) + 12, swap: /./, selfTxt: 'Pollen rides the wind from tassel to silk', collectTxt: 'Shook a tassel into a paper bag at mid-morning', brings, tier: S => S.tier || 1,
      test: { key: 'KQ', cost: 3, sd: 3.5, title: 'In the kitchen', verb: 'Try some', txt: P => cap1(told(P)), grade: P => gradeOf(Math.round(18 + P.KQ * 0.86)), untold: 'Pretty is not the same as tasty. Try a few kernels.' },
      inside: P => [['layers', `${P.RW} rows on a ${P.cob[0] < 200 ? 'red' : 'white'} cob`, `Kernels ${P.kind === 'dent' ? 'with a soft white core that dries to a dimple' : P.floury ? 'filled with soft white flour' : P.sweet ? 'full of sugar, wrinkled when dry' : 'hard and glassy through'}`], ['sprout', `About ${Math.round(P.RW * P.EL / (0.44 * P.KS) / 10) * 10} kernels`, 'Each is a seed with parents of its own'], ['leaf', P.pal.slice(0, 3).map(x => x.name).join(', '), P.pal.length > 3 ? `and ${P.pal.length - 3} more colour${P.pal.length > 4 ? 's' : ''}` : 'The colour sits in a layer thinner than paper']],
      traits: [['Needs a copy from both parents', 'sweet, white, red instead of blue, pastel, bronze, striped leaves, and five secrets'], ['One copy is enough', 'yellow, dark kernels, red skin, flame stripes, jumping gene, purple stalks, pod corn'], ['Kernel by kernel', 'colour inside the kernel comes from both parents, so a cross shows on the very same ear']],
      scentId: () => null,
    });
    const START = /Golden Bantam|Strawberry Popcorn/, LAND = /Hopi|Oaxacan|Kculli|Pod Corn|White Eagle|Glass Gem/, NEW = /Peaches|Silver Queen|Fiesta|Blue Jade|Painted/;
    const LOCK = { 'Corn: Glass Gem': { lv: 6, gift: ['mara', 2], from: ['Corn: Fiesta', 'Corn: Strawberry Popcorn'] }, 'Corn: Hopi Blue': { lv: 3, gift: ['sam', 1] }, 'Corn: Wild Teosinte': { lv: 8, gift: ['ines', 3] }, 'Corn: Japonica Striped': { lv: 6, gift: ['jun', 2] } };
    for (const S of window.PLANTS || []) if (Z.is(S)) {
      const B = brings(S), R = preset(S), m = Z.MORE[S.name]; S.brings = { tease: m ? m[1] : '', nose: `The dried ears often smell of ${AROMA.find(a => a.k === R.ar).txt}.`, colour: 'No two ears match. Kernel colours vary from plant to plant.', cross: B.slice(0, 3).map(b => `${b.txt}: ${b.how}.`).join(' ') };
      if (!S.origin && !NEW.test(S.name)) S.origin = /Teosinte/.test(S.name) ? 'Wild' : LAND.test(S.name) ? 'Landrace' : 'Heirloom'; S.cool = (S.tier || 1) - 1; if (START.test(S.name)) S.unlock = { lv: 1 }; else if (LOCK[S.name]) S.unlock = LOCK[S.name];
    }
  }
})();

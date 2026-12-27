/* Chilli and pepper genetics (Capsicum).
 * Every pepper plant carries two copies of each gene, one from each parent, like a real diploid plant.
 *  - Colour comes from real colour genes: y (red over yellow), c2 (orange), cl (chlorophyll kept on: brown and
 *    olive pods), A (purple unripe pods and flowers). Heat needs Pun1 (two broken copies = a sweet pepper), then
 *    many small genes decide how hot. Erect pods (up) and clustered pods (fs) are recessive.
 *  - Pod shape, size, shoulders, tail, lobes, wrinkles, pimples, crown wings, plant height and branching are
 *    many small additive genes: a cross lands in between, and its children (F2) scatter widely.
 * Peppers have perfect flowers and mostly pollinate themselves. Bees, wind and fans move some pollen between
 * plants, so open-pollinated seed is a lottery. Bag a branch (organza bag) for pure seed, or collect pollen and
 * cross two plants by hand. Saved seeds go to the seed vault; selfing a line for several generations fixes it.
 * Game mechanics only: real plant genetics, simplified. */
(function () {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const DAY = 24;
  const mainOf = G => (G && G.main) || G;
  const is = S => !!S && S.category === 'Peppers' && /^pepper_/.test(S.id);
  const groupOf = S => { const m = /^pepper_(cayenne|chinense|baccatum|pubescens|frutescens)/.exec(S.id); return m ? m[1] : 'cayenne'; };
  const LATIN = { cayenne: 'C. annuum', chinense: 'C. chinense', baccatum: 'C. baccatum', pubescens: 'C. pubescens', frutescens: 'C. frutescens' };
  const BASE_SHU = { cayenne: 30000, chinense: 300000, baccatum: 30000, pubescens: 50000, frutescens: 60000 };
  // how readily two species cross (seed set). Rocoto (pubescens) is cut off from the rest.
  const COMPAT = { 'chinense|frutescens': 0.95, 'cayenne|chinense': 0.45, 'cayenne|frutescens': 0.6, 'baccatum|cayenne': 0.2, 'baccatum|chinense': 0.25, 'baccatum|frutescens': 0.2 };
  function compat(a, b) { if (a === b) return 1; if (a === 'pubescens' || b === 'pubescens') return 0; return COMPAT[[a, b].sort().join('|')] || 0.15; }
  function hashN(a, b) { let h = Math.imul((a | 0) ^ 0x9e3779b9, 2654435761) ^ Math.imul((b | 0) + 0x7f4a7c15, 2246822519); h ^= h >>> 15; h = Math.imul(h, 3266489917); h ^= h >>> 13; h = Math.imul(h, 668265263); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
  const sp = id => window.SIM ? SIM.species(id) : (window.PLANTS || []).find(s => s.id === id);

  /* ---------- the genes ---------- */
  // qualitative loci: 1 = dominant allele, 0 = recessive
  const QL = ['Y', 'C2', 'CL', 'A', 'PUN', 'UP', 'FS', 'PF', 'VAR', 'RB', 'AP', 'ST'];
  const QL0 = { Y: 1, C2: 1, CL: 1, A: 0, PUN: 1, UP: 1, FS: 1, PF: 0, VAR: 1, RB: 1, AP: 1, ST: 1 }; // AP: ap ap keeps pods purple when ripe; ST: st st stripes the pods
  // quantitative: L pod length (cm), W width/length, SH shoulder, TIP 0 blunt .5 pointed 1 stinger, LOB lobes, WR wrinkle,
  // BU pimples, CR crown wings, RD roundness, CU curl, HT log10 heat, HB height, BR branching, PODS pod set, DAYS ripening, HUE shade
  const QN = ['L', 'W', 'SH', 'TIP', 'LOB', 'WR', 'BU', 'CR', 'RD', 'CU', 'HT', 'HB', 'BR', 'PODS', 'DAYS', 'HUE', 'PL', 'NK', 'TW', 'WT', 'LC', 'SD', 'BL', 'IR', 'PT'];
  const QN0 = { PL: 0, NK: 0, TW: 0, WT: 0.16, LC: 3, SD: 1, BL: 0, IR: 0.5, PT: 0.5 }; // PT: how much white pith fills the pod; IR: how irregular the pods grow; BL: ripe colour bleeding up into the calyx and stem (Bubblegum) // PL brain pleats, NK neck at the calyx, TW twist, WT wall thickness, LC chambers, SD seed load
  const QRANGE = { L: [0.5, 30], W: [0.08, 1.4], SH: [0, 1], TIP: [0, 1.1], LOB: [0, 1], WR: [0, 1], BU: [0, 1], CR: [0, 1.2], RD: [0, 1], CU: [0, 1], HT: [0, 6.6], HB: [0.45, 1.8], BR: [0.55, 1.5], PODS: [0.5, 1.8], DAYS: [0.7, 1.4], HUE: [-1, 1], PL: [0, 1.2], NK: [0, 1], TW: [0, 1.2], WT: [0.05, 0.4], LC: [2, 4.4], SD: [0.3, 1.6], BL: [0, 1], IR: [0, 1.2], PT: [0.1, 1.3] };
  const pithFor = ht => clamp(0.28 + (ht - 2.6) / 3.7 * 0.62, 0.22, 0.95); // hot lines carry more pith, because that's where the heat is made
  // saves from before a gene existed get the wild-type copies
  function fill(G) { if (!G) return G; G.q = G.q || {}; G.g = G.g || {}; if (!G.q.PT && G.q.HT) G.q.PT = G.q.HT.map(v => +pithFor(G.g.PUN && !(G.g.PUN[0] || G.g.PUN[1]) ? 2 : v).toFixed(3)); for (const k of QN) if (!G.q[k]) G.q[k] = [QN0[k] != null ? QN0[k] : 1, QN0[k] != null ? QN0[k] : 1]; for (const k of QL) if (!G.g[k]) G.g[k] = [QL0[k], QL0[k]]; if (!G.ar) G.ar = ['grassy', 'grassy']; return G; }
  const AROMA = [ // first in the list wins when a plant carries two
    { k: 'smoky', txt: 'smoky, earthy and dark-fruited', w: 'smoky' },
    { k: 'apricot', txt: 'tropical apricot and passion fruit', w: 'tropical' },
    { k: 'citrus', txt: 'bright lemon and lime zest', w: 'citrus' },
    { k: 'floral', txt: 'floral and perfumed, like hibiscus', w: 'floral' },
    { k: 'apple', txt: 'crisp apple and melon', w: 'crisp' },
    { k: 'sweet', txt: 'sweet, mellow and fruity', w: 'sweet' },
    { k: 'grassy', txt: 'green and grassy, a classic chilli bite', w: 'grassy' },
  ];
  const aro = k => AROMA.find(a => a.k === k) || AROMA[AROMA.length - 1];

  /* ---------- what a variety looks like: its gene values, read from the plant list ---------- */
  function preset(S) {
    const F = (S.morph && S.morph.fruit) || { shape: 'long', size: 8, color: [196, 24, 18] }, n = (S.name || '').toLowerCase(), grp = groupOf(S);
    const shu = S.traits && S.traits.shu != null ? S.traits.shu : BASE_SHU[grp];
    const q = { L: F.size, W: 0.18, SH: 0.45, TIP: 0.55, LOB: 0, WR: 0.1, BU: 0, CR: 0, RD: 0, CU: 0.3, HT: shu > 0 ? Math.log10(shu) : 2, HB: 1, BR: 1, PODS: 1, DAYS: 1, HUE: 0, PL: 0, NK: grp === 'chinense' ? 0.55 : 0, TW: 0, WT: F.shape === 'bell' ? 0.3 : grp === 'chinense' ? 0.11 : grp === 'pubescens' ? 0.26 : 0.16, LC: F.shape === 'bell' ? 3.8 : F.shape === 'lantern' ? 3.2 : 2.6, SD: 1, BL: 0, IR: grp === 'chinense' ? 0.75 : grp === 'baccatum' ? 0.6 : F.shape === 'bell' ? 0.6 : F.shape === 'round' || F.size <= 4 ? 0.3 : 0.5 };
    if (F.shape === 'bell') Object.assign(q, { W: 0.95, SH: 0.92, TIP: 0, LOB: 0.75, WR: 0.04, CU: 0, BR: 0.9 });
    else if (F.shape === 'lantern') Object.assign(q, { W: 0.74, SH: 0.7, TIP: 0.3, LOB: 0.55, WR: 0.4, CU: 0.1 });
    else if (F.shape === 'round') Object.assign(q, { W: 0.95, SH: 0.35, TIP: 0.15, LOB: 0.08, RD: 0.85, CU: 0, WR: 0.05 });
    else if (F.size <= 4) Object.assign(q, { W: 0.2, TIP: 0.6, CU: 0.15 }); // bird's eye and tabasco types
    else if (F.size >= 12) Object.assign(q, { W: 0.17, SH: 0.55, TIP: 0.45, CU: 0.45 });
    const set = o => Object.assign(q, o);
    if (/jalape/.test(n)) set({ W: 0.38, SH: 0.6, TIP: 0.12, CU: 0.08, WR: 0.02 });
    if (/serrano/.test(n)) set({ W: 0.25, TIP: 0.3, CU: 0.08 });
    if (/poblano/.test(n)) set({ W: 0.55, SH: 0.85, TIP: 0.45, LOB: 0.35, CU: 0.1 });
    if (/anaheim|cubanelle|banana|hungarian|pasilla|guajillo|kashmiri|espelette/.test(n)) set({ W: /banana|hungarian|cubanelle/.test(n) ? 0.24 : 0.18, TIP: 0.5, CU: 0.35, WR: /pasilla|guajillo/.test(n) ? 0.35 : 0.12 });
    if (/shishito|padr/.test(n)) set({ W: /padr/.test(n) ? 0.42 : 0.2, WR: 0.6, TIP: 0.3, CU: 0.4 });
    if (/scotch|bonnet/.test(n)) set({ W: 1.15, SH: 0.75, TIP: 0.06, LOB: 0.6, WR: 0.35 });
    if (/jeanette/.test(n)) set({ W: 0.62, LOB: 0.55, WR: 0.5, TIP: 0.25 });
    if (/fatalii|datil/.test(n)) set({ W: 0.32, SH: 0.65, TIP: 0.6, WR: 0.3, CU: 0.25 });
    if (/jolokia|naga|ghost/.test(n)) set({ W: 0.36, SH: 0.7, TIP: 0.55, WR: 0.75, BU: 0.38, LOB: 0.3, CU: 0.3 });
    if (/douglah|7 pot/.test(n)) set({ W: 0.8, TIP: 0.25, BU: 0.6, WR: 0.4, LOB: 0.85 });
    if (/scorpion/.test(n)) set({ W: 0.78, TIP: 0.95, BU: 0.6, WR: 0.35, LOB: 0.8 });
    if (/moruga/.test(n)) set({ W: 0.98, TIP: 0.45, BU: 0.8, WR: 0.3, LOB: 0.9 }); // a squat, ribbed little pumpkin with a puckered end
    if (/reaper|stinger/.test(n)) set({ W: 0.78, TIP: 1.05, BU: 0.85, WR: 0.4, LOB: 0.75, CU: 0.15 });
    if (/bishop/.test(n)) set({ W: 0.85, CR: 1, TIP: 0.3, LOB: 0.3, SH: 0.6 });
    if (/lemon drop|amarillo|sugar rush/.test(n)) set({ W: /lemon/.test(n) ? 0.24 : 0.2, WR: 0.35, TIP: 0.5 });
    if (/chiltepin|charapita/.test(n)) set({ RD: 0.95, W: 1, TIP: 0.1, L: Math.max(0.7, F.size), HB: 1.15, BR: 1.3, PODS: 1.6 });
    if (/pepper x|inferno x/.test(n)) set({ W: 0.74, SH: 0.7, TIP: 0.3, BU: 0.6, WR: 0.7, PL: 0.95, LOB: 0.65, CU: 0.2 });
    if (/primo/.test(n)) set({ W: 0.64, TIP: 1.1, BU: 0.75, WR: 0.45, LOB: 0.7 });
    if (/brain/.test(n)) set({ W: 0.8, TIP: 0.2, BU: 0.7, WR: 0.4, PL: 1.05, LOB: 0.7 });
    if (/barrackpore|yellow 7/.test(n)) set({ W: 0.72, TIP: 0.35, BU: 0.65, WR: 0.4, PL: 0.35, LOB: 0.8 });
    if (/butch/.test(n)) set({ W: 0.86, TIP: 0.95, BU: 0.45, WR: 0.2, PL: 0, LOB: 1 }); // smooth fat lobes curling under round a small stinger
    if (/apocalypse/.test(n)) set({ W: 0.74, TIP: 1.05, BU: 0.55, WR: 0.45, CU: 0.3 });
    if (/death spiral/.test(n)) set({ W: 0.42, TIP: 0.85, WR: 0.6, BU: 0.4, CU: 0.6, TW: 1.1 });
    if (/bhutlah/.test(n)) set({ W: 0.4, SH: 0.65, TIP: 0.7, WR: 0.85, BU: 0.6, PL: 0.6, CU: 0.4 });
    if (/purple bhut|black naga/.test(n)) set({ W: 0.32, TIP: 0.6, WR: 0.8, BU: 0.3, CU: 0.35 });
    if (/biquinho/.test(n)) set({ RD: 0.55, W: 0.75, TIP: 0.9, L: 2, LOB: 0, WR: 0 });
    if (/habanada|perfume/.test(n)) set({ WR: 0.35 });
    if (/cristal|mango|pineapple|aji habanero/.test(n)) set({ W: /cristal/.test(n) ? 0.28 : 0.3, WR: 0.3, TIP: 0.45, CU: 0.25 });
    if (/panca/.test(n)) set({ W: 0.24, WR: 0.4, TIP: 0.5, CU: 0.3, WT: 0.12 });
    if (/omnicolor/.test(n)) set({ W: 0.3, TIP: 0.4 });
    if (/starfish/.test(n)) set({ W: 1.0, CR: 1.15, TIP: 0.15, SH: 0.5, LC: 4.4 });
    if (/stripey/.test(n)) set({ W: 0.22, WR: 0.3 });
    if (/fish pepper/.test(n)) set({ W: 0.22, TIP: 0.5, CU: 0.3 });
    if (/candy cane/.test(n)) set({ W: 0.26, TIP: 0.4, CU: 0.15, WT: 0.22 });
    if (/black pearl/.test(n)) set({ RD: 0.9, W: 1, TIP: 0.1, HB: 0.75, BR: 1.2 });
    if (/purple ufo/.test(n)) set({ W: 1.05, CR: 0.75, TIP: 0.1, HB: 0.7, BR: 1.2 });
    if (/neyde/.test(n)) set({ W: 0.3, TIP: 0.45, CU: 0.15 });
    if (/black hungarian/.test(n)) set({ W: 0.36, TIP: 0.25, CU: 0.1, WT: 0.2 });
    if (/purple jalape|lemon spice/.test(n)) set({ W: 0.38, SH: 0.6, TIP: 0.12, CU: 0.08, WR: 0.02 });
    if (/bulgarian/.test(n)) set({ W: 0.2, TIP: 0.55, CU: 0.15 });
    if (/bolivian|twilight/.test(n)) set({ W: 0.42, TIP: 0.5, CU: 0.05, HB: 0.75, BR: 1.3, PODS: 1.5 });
    if (/sweet pickle/.test(n)) set({ W: 0.62, TIP: 0.2, RD: 0.4, HB: 0.75, BR: 1.2, PODS: 1.4 });
    if (/medusa/.test(n)) set({ W: 0.12, TIP: 0.6, CU: 0.85, TW: 0.4, HB: 0.6, BR: 1.3, PODS: 1.5 });
    if (/aji fantasy/.test(n)) set({ W: 1.25, SH: 0.9, TIP: 0.12, LOB: 0.85, WR: 0.8, BU: 0.12, CR: 0.4, RD: 0, CU: 0, WT: 0.2, LC: 3.6 });
    if (/pumpkin/.test(n)) set({ W: 1.38, SH: 0.95, TIP: 0.04, LOB: 1, RD: 0.4, WR: 0.12, CU: 0, LC: 4.4, WT: 0.22 });
    if (/monkey face/.test(n)) set({ W: 0.68, SH: 0.75, TIP: 0.6, BU: 0.55, WR: 1, PL: 0.95, LOB: 0.6, CU: 0.25 });
    if (/ghost scorpion/.test(n)) set({ W: 0.48, SH: 0.7, TIP: 0.95, WR: 0.85, BU: 0.5, LOB: 0.4, CU: 0.3 });
    if (/bubblegum/.test(n)) set({ W: 0.74, TIP: 0.3, BU: 0.75, WR: 0.35, LOB: 0.9, PL: 0.2, BL: 1 });
    if (/peppapeach|tangerine tiger/.test(n)) set({ W: 0.3, WR: 0.35, TIP: 0.5, CU: 0.3, TW: 0.25 });
    // v1.58: shapes of the newer varieties
    if (/devil/.test(n)) set({ W: 0.36, SH: 0.7, TIP: 0.55, WR: 0.7, LOB: 0.35, CU: 0.3 });
    if (/white ghost/.test(n)) set({ BU: 0.12, WR: 0.45, W: 0.36, TIP: 0.45 });
    if (/peruvian white/.test(n)) set({ W: 0.42, SH: 0.75, TIP: 0.18, WR: 0.12, LOB: 0.1, CU: 0.1, L: 3 });
    if (/jamaican hot chocolate/.test(n)) set({ W: 0.98, SH: 0.85, TIP: 0.08, WR: 0.12, LOB: 0.75, BU: 0, CR: 0, RD: 0.35 });
    if (/tombstone/.test(n)) set({ W: 0.27, WR: 0.9, BU: 0.42, TIP: 0.55, CU: 0.5, LOB: 0.3 });
    if (/viper/.test(n)) set({ W: 0.4, WR: 0.75, BU: 0.6, PL: 0.3, TIP: 0.7, CU: 0.3, LOB: 0.5 });
    if (/wyrm/.test(n)) set({ W: 0.95, TIP: 0.6, BU: 0.6, WR: 0.3, LOB: 1, PL: 0.15 });
    if (/jigsaw/.test(n)) set({ W: 0.68, TIP: 1.0, BU: 0.35, WR: 0.7, PL: 0.7, LOB: 0.65, CU: 0.3 });
    if (/peach 7 pot/.test(n)) set({ W: 0.62, TIP: 0.55, BU: 0.35, WR: 0.5, LOB: 0.7 });
    if (/cachucha/.test(n)) set({ W: 1.3, SH: 0.45, TIP: 0.1, CR: 0.55, LOB: 0.9, WR: 0.45, LC: 4 });
    if (/cambuci/.test(n)) set({ W: 1.05, SH: 0.6, TIP: 0.25, CR: 1.0, LOB: 0.5, WR: 0.2, LC: 4 });
    if (/cherry/.test(n)) set({ RD: 0.85, W: 1, TIP: 0.08, WR: 0, LOB: 0.12, CU: 0, WT: 0.26 });
    if (/cascabel/.test(n)) set({ RD: 0.9, W: 0.95, TIP: 0.12, WR: 0.08, CU: 0 });
    if (/bull's horn/.test(n)) set({ W: 0.27, SH: 0.8, TIP: 0.5, CU: 0.5, LOB: 0.25, WT: 0.24, IR: 0.7 });
    if (/goat horn/.test(n)) set({ W: 0.14, SH: 0.6, TIP: 0.55, CU: 1, WR: 0.45, TW: 0.35 });
    if (/elephant/.test(n)) set({ W: 0.3, SH: 0.7, TIP: 0.35, CU: 0.8, WR: 0.5, LOB: 0.3, IR: 0.8 });
    if (/tomato pepper/.test(n)) set({ W: 1.3, SH: 0.95, TIP: 0, LOB: 0.95, RD: 0.35, WR: 0.05, WT: 0.32, LC: 4.4, CU: 0 });
    if (/mushroom/.test(n)) set({ W: 1.2, SH: 0.45, TIP: 0.12, CR: 0.5, LOB: 0.75, WR: 0.4, NK: 0.5, IR: 0.85 });
    if (/pimento/.test(n)) set({ W: 0.8, SH: 0.85, TIP: 0.4, LOB: 0.12, WR: 0, WT: 0.32, CU: 0 }); // heart-shaped and thick-walled
    if (/white thai|thai long/.test(n)) set({ W: 0.16, TIP: 0.55, CU: 0.35 });
    if (/ember/.test(n)) set({ W: 0.38, TIP: 0.5, CU: 0.05, HB: 0.7, BR: 1.3, PODS: 1.5 });
    if (grp === 'pubescens') set({ RD: Math.max(q.RD, 0.7), HB: 1.2 });
    if (grp === 'frutescens' && F.size <= 4) set({ BR: 1.15, PODS: 1.35 });
    q.PT = pithFor(shu > 0 ? q.HT : 2);
    const rd = S.photo && S.photo.ripenDays || 70;
    // qualitative: from the ripe colour
    const c = F.color, warm = c[0] > 150, g = Object.assign({}, QL0, { PUN: shu > 0 ? 1 : 0 });
    if (c[0] < 120 && c[1] < 70 && c[2] < 50) g.CL = 0; // chocolate / brown
    if (c[0] < 120 && c[2] > 50) { g.A = 1; g.AP = 0; } // purple when ripe (purple bells, Neyde, purple ghosts)
    if (warm && c[1] > 150 && c[2] < 90) g.Y = 0; // yellow
    if (warm && c[1] > 95 && c[1] <= 150 && c[2] < 60) g.C2 = 0; // orange
    if (warm && c[1] > 150 && c[2] >= 90) { g.Y = 0; g.C2 = 0; if (c[1] < 200) q.HUE = 0.7; } // peach / cream
    if (c[1] > c[0]) { g.Y = 0; g.CL = 0; } // ripe green-gold (shishito-type picked green)
    if (/frutescens|chiltepin|charapita|thai|tabasco|piri/.test(S.id)) g.UP = 0; // pods held upright
    if (/tabasco/.test(n)) g.FS = 0;
    if (/black pearl|neyde|bolivian|purple bhut|black naga|ember/.test(n)) { g.A = 1; g.PF = 1; }
    if (/cachucha|jigsaw/.test(n)) g.A = 1;
    if (/ember|white thai|thai long/.test(n)) g.UP = 0;
    if (/black hungarian|purple jalape|purple ufo|twilight|sweet pickle|omnicolor/.test(n)) g.A = 1;
    if (/black pearl|bolivian|twilight|sweet pickle|omnicolor|medusa|purple ufo|neyde/.test(n)) g.UP = 0;
    if (/bolivian|twilight|sweet pickle|omnicolor|medusa|ember/.test(n)) g.RB = 0;
    if (/fish pepper/.test(n)) { g.VAR = 0; g.ST = 0; }
    if (/candy cane/.test(n)) { g.VAR = 0; g.ST = 0; }
    if (/stripey|tangerine tiger/.test(n)) g.ST = 0;
    if (/sugar rush|peppapeach/.test(n)) q.HUE = 0.7;
    if (/pepper x|inferno x/.test(n)) q.HUE = -0.5; // a mustardy, green-tinged yellow
    let ar = grp === 'chinense' ? 'apricot' : grp === 'baccatum' ? 'citrus' : grp === 'pubescens' ? 'apple' : 'grassy';
    if (/chocolate|douglah|cascabel|guajillo|pasilla|ancho|panca|bhutlah|brain/.test(n)) ar = 'smoky';
    if (/datil|cachucha|cambuci|mushroom|tomato pepper|pimento|bull's horn|elephant|scotch|jeanette|sugar|bell|cubanelle|banana|biquinho|candy|pickle|habanada|perfume|mango|pineapple/.test(n)) ar = /mango|pineapple|perfume|habanada/.test(n) ? 'apricot' : 'sweet';
    if (/fatalii|lemon/.test(n)) ar = 'citrus';
    if (/bishop|espelette|kashmiri/.test(n)) ar = 'floral';
    return { q, g, ar, shu, rd, grp };
  }

  /* ---------- rolling a store-bought seed: mostly true to type, with some carried variation ---------- */
  const DRIFT = { none: 0.02, low: 0.05, moderate: 0.1, high: 0.18 };
  function roll(p, S, drift) {
    const P = preset(S), sd = Math.floor((p.seed || Math.random()) * 4294967295) | 0, r = k => hashN(sd, 5000 + k);
    const d = DRIFT[drift] != null ? DRIFT[drift] : 0.06, sdv = d * 0.8 + 0.03;
    const gs = (k) => { const u = Math.max(1e-6, r(k)), v = r(k + 1); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2832 * v); };
    const G = { q: {}, g: {}, ar: [P.ar, P.ar], grp: P.grp, ref: { L: P.q.L, HT: P.q.HT, shu: P.shu, W: P.q.W, up: P.g.UP ? 0 : 1, fs: P.g.FS ? 0 : 1, pf: P.g.PF && P.g.A ? 1 : 0, rb: P.g.RB ? 0 : 1, var: P.g.VAR ? 0 : 1 }, v: 1 };
    QN.forEach((k, i) => {
      const base = P.q[k], R0 = QRANGE[k], span = R0[1] - R0[0];
      const a1 = k === 'L' ? base * (1 + gs(i * 7) * sdv) : k === 'HT' ? base + gs(i * 7) * sdv * 0.6 : base + gs(i * 7) * sdv * span * 0.18;
      const a2 = r(i * 7 + 3) < 0.5 + d ? (k === 'L' ? base * (1 + gs(i * 7 + 4) * sdv) : k === 'HT' ? base + gs(i * 7 + 4) * sdv * 0.6 : base + gs(i * 7 + 4) * sdv * span * 0.18) : a1;
      G.q[k] = [+clamp(a1, R0[0], R0[1]).toFixed(3), +clamp(a2, R0[0], R0[1]).toFixed(3)];
    });
    QL.forEach((k, i) => {
      const v = P.g[k], het = r(300 + i) < d * (k === 'PF' || k === 'VAR' || k === 'RB' ? 0.25 : k === 'PUN' ? 0.2 : k === 'Y' || k === 'C2' || k === 'CL' || k === 'AP' || k === 'ST' ? 0.12 : 0.4);
      G.g[k] = het ? [v, 1 - v] : [v, v];
    });
    if (r(400) < d) G.ar[1] = AROMA[Math.floor(r(401) * AROMA.length)].k;
    return G;
  }
  /* ---------- breeding: each parent passes one copy of every gene ---------- */
  function gamete(G, rnd) {
    fill(G);
    const o = { q: {}, g: {} };
    for (const k of QN) { const a = G.q[k] || [0, 0]; o.q[k] = a[rnd() < 0.5 ? 0 : 1]; }
    for (const k of QL) { const a = G.g[k] || [1, 1]; o.g[k] = a[rnd() < 0.5 ? 0 : 1]; }
    o.ar = G.ar[rnd() < 0.5 ? 0 : 1];
    return o;
  }
  function child(mom, dad, rnd) {
    const a = gamete(mom, rnd), b = gamete(dad, rnd), G = { q: {}, g: {}, ar: [a.ar, b.ar], grp: mom.grp, ref: Object.assign({}, mom.ref), v: 1 };
    for (const k of QN) {
      const R0 = QRANGE[k], n = () => k === 'L' ? 1 + (rnd() - 0.5) * 0.06 : 1;
      let x = a.q[k] * n(), y = b.q[k] * n();
      if (k !== 'L') { x += (rnd() - 0.5) * (R0[1] - R0[0]) * 0.012; y += (rnd() - 0.5) * (R0[1] - R0[0]) * 0.012; } // a little new variation every generation
      G.q[k] = [+clamp(x, R0[0], R0[1]).toFixed(3), +clamp(y, R0[0], R0[1]).toFixed(3)];
    }
    for (const k of QL) { G.g[k] = [a.g[k], b.g[k]]; if (rnd() < 0.0015) G.g[k][rnd() < 0.5 ? 0 : 1] ^= 1; } // a rare spontaneous mutation
    if (mom.grp !== dad.grp) G.ref = { L: (mom.ref.L + dad.ref.L) / 2, HT: Math.max(mom.ref.HT, dad.ref.HT) - 0.15, shu: Math.max(mom.ref.shu, dad.ref.shu), W: (mom.ref.W + dad.ref.W) / 2 };
    return G;
  }
  // share of genes where both copies match: how true the plant will breed if you self it
  function stability(G) {
    let n = 0, s = 0;
    for (const k of QL) { n++; if (G.g[k][0] === G.g[k][1]) s++; }
    for (const k of QN) { const R0 = QRANGE[k], a = G.q[k], tol = k === 'L' ? Math.max(a[0], a[1]) * 0.08 : k === 'HT' ? 0.08 : (R0[1] - R0[0]) * 0.035; n++; if (Math.abs(a[0] - a[1]) <= tol) s++; }
    n++; if (G.ar[0] === G.ar[1]) s++;
    return s / n;
  }

  /* ---------- from genes to the plant you see ---------- */
  const COL = {
    red: { rgb: [182, 20, 16], name: 'red' }, orange: { rgb: [236, 112, 18], name: 'orange' }, yellow: { rgb: [240, 196, 34], name: 'yellow' }, cream: { rgb: [238, 226, 178], name: 'cream-white' },
    brown: { rgb: [88, 44, 28], name: 'chocolate brown' }, caramel: { rgb: [152, 74, 30], name: 'caramel' }, olive: { rgb: [128, 128, 44], name: 'olive gold' }, lime: { rgb: [192, 204, 116], name: 'pale lime' },
    peach: { rgb: [244, 168, 118], name: 'peach' },
  };
  const dom = a => a[0] || a[1] ? 1 : 0, avg = a => (a[0] + a[1]) / 2;
  function pheno(G) {
    fill(G);
    const g = k => dom(G.g[k]), q = k => avg(G.q[k]);
    let ck = g('Y') ? (g('C2') ? 'red' : 'orange') : (g('C2') ? 'yellow' : 'cream');
    if (!g('CL')) ck = { red: 'brown', orange: 'caramel', yellow: 'olive', cream: 'lime' }[ck];
    if (ck === 'cream' && q('HUE') > 0.35) ck = 'peach';
    const hue = q('HUE');
    let ripe = COL[ck].rgb.slice();
    if (ck === 'yellow' && hue < -0.2) ripe = mix(ripe, [196, 196, 46], clamp(-hue * 1.4, 0, 1)); // mustard yellow with a green cast (Inferno X)
    ripe = hue > 0 ? mix(ripe, ck === 'red' ? [214, 30, 24] : ripe.map(v => Math.min(255, v + 18)), hue * 0.6) : mix(ripe, ripe.map(v => v * 0.72), -hue * 0.6);
    const purp = g('A'), pf = g('PF'), keepP = purp && !G.g.AP[0] && !G.g.AP[1];
    const base = ripe.slice(), baseName = COL[ck].name;
    if (keepP) { ripe = mix(ripe, pf ? [40, 14, 40] : [74, 22, 70], /yellow|cream|lime|peach|olive/.test(ck) ? 0.62 : 0.8); ck = 'purple'; }
    const un = purp ? (pf ? [30, 18, 34] : [62, 30, 70]) : !g('CL') ? [44, 82, 34] : ck === 'cream' || ck === 'lime' || ck === 'peach' ? [196, 204, 132] : [62, 122, 44];
    const ht = q('HT'), shu = g('PUN') ? Math.round(Math.pow(10, ht) / 100) * 100 : 0;
    const P = {
      L: q('L'), W: q('W'), SH: q('SH'), TIP: q('TIP'), LOB: q('LOB'), WR: q('WR'), BU: q('BU'), CR: q('CR'), RD: q('RD'), CU: q('CU'),
      hb: q('HB'), br: q('BR'), pods: q('PODS'), days: q('DAYS'),
      ck, cname: ck === 'purple' ? (pf ? 'purple-black' : /yellow|cream|lime|peach|olive/.test(baseName) ? 'violet-gold' : 'deep purple') : COL[ck].name, ripe, base, baseName, un, purple: !!purp, pf: !!pf, erect: !G.g.UP[0] && !G.g.UP[1], cluster: !G.g.FS[0] && !G.g.FS[1], varieg: !G.g.VAR[0] && !G.g.VAR[1], rainbow: !G.g.RB[0] && !G.g.RB[1], striped: !G.g.ST[0] && !G.g.ST[1],
      PL: q('PL'), NK: q('NK'), TW: q('TW'), WT: q('WT'), LC: Math.round(clamp(q('LC'), 2, 4)), SD: q('SD'), BL: q('BL'), IR: q('IR'), PT: q('PT'),
      shu, aroma: AROMA.findIndex(a => a.k === G.ar[0]) <= AROMA.findIndex(a => a.k === G.ar[1]) ? G.ar[0] : G.ar[1], aroma2: G.ar[0] === G.ar[1] ? null : (AROMA.findIndex(a => a.k === G.ar[0]) <= AROMA.findIndex(a => a.k === G.ar[1]) ? G.ar[1] : G.ar[0]),
      flw: G.grp === 'pubescens' ? [150, 92, 196] : purp ? [214, 186, 236] : G.grp === 'chinense' ? [236, 240, 214] : G.grp === 'baccatum' ? [246, 244, 230] : [248, 248, 244],
      flwSpot: G.grp === 'baccatum' ? [196, 190, 70] : null, anth: purp || G.grp === 'chinense' || G.grp === 'pubescens' ? [96, 76, 150] : [214, 196, 90],
      stab: stability(G), grp: G.grp,
      ripe2: ck === 'purple' ? base : /red|brown/.test(ck) ? [238, 150, 34] : ck === 'peach' ? [204, 42, 30] : ck === 'cream' ? [238, 128, 30] : ck === 'yellow' ? [236, 120, 24] : ck === 'orange' ? [244, 214, 60] : [230, 210, 120],
    };
    if (ck === 'yellow' && hue < -0.2) P.cname = 'mustard yellow';
    P.shape = shapeName(P); P.size = sizeName(P);
    return P;
  }
  function shapeName(P) {
    if (P.W > 1.1 && P.LOB > 0.75 && P.CR > 0.25 && P.CR < 0.6) return 'squat little hat with a crinkled brim';
    if (P.W > 1.2 && P.LOB > 0.9 && P.TIP < 0.15) return 'ribbed little pumpkin';
    if (P.PL > 0.75) return P.TIP > 0.6 ? 'gnarled, brain-creased pod with a tail' : 'brain-creased, convoluted pod';
    if (P.TW > 0.7) return 'twisted, spiralling pod';
    if (P.CR > 0.55) return 'bishop\'s crown, three flared wings';
    if (P.RD > 0.4 && P.TIP > 0.7 && P.L < 3.5) return 'little teardrop with a beak';
    if (P.TIP > 0.85 && P.BU > 0.5) return 'pimpled pod with a hooked stinger tail';
    if (P.TIP > 0.85) return 'scorpion pod with a pointed tail';
    if (P.RD > 0.6) return P.L < 1.6 ? 'tiny round berry' : 'round, apple-like';
    if (P.W > 1.02 && P.TIP < 0.3) return 'squat, flattened bonnet';
    if (P.W > 0.82 && P.TIP < 0.2 && P.SH > 0.7) return P.LOB > 0.5 ? 'blocky bell with four lobes' : 'blocky bell';
    if (P.W > 0.58) return P.BU > 0.55 ? 'lumpy, pimpled lantern' : P.WR > 0.45 ? 'crinkled lantern' : 'lantern';
    if (P.WR > 0.6 && P.W < 0.45) return 'long, deeply wrinkled pod';
    if (P.W > 0.32 && P.TIP < 0.25) return 'thick, blunt bullet';
    if (P.W < 0.22 && P.L > 9) return P.CU > 0.4 ? 'long, thin and curled' : 'long and thin';
    if (P.W < 0.26 && P.L < 4.5) return 'small slender spike';
    return P.CU > 0.45 ? 'tapered, curling pod' : 'tapered pod';
  }
  const sizeName = P => `${P.L < 1.5 ? P.L.toFixed(1) : Math.round(P.L)} cm`;
  const shuTxt = s => s === 0 ? 'no heat: a sweet pepper' : s >= 1e6 ? `about ${(s / 1e6).toFixed(1)} million SHU` : `about ${s >= 10000 ? Math.round(s / 1000) + ',000' : s.toLocaleString('en')} SHU`;
  const heatWord = s => s === 0 ? 'Sweet' : s < 2500 ? 'Mild' : s < 30000 ? 'Medium' : s < 100000 ? 'Hot' : s < 600000 ? 'Very hot' : 'Superhot';

  /* ---------- cut a pod open: a cross-section and a lengthwise cut, drawn from the genes ----------
     Heat lives in the placenta (the pale core the seeds hang from) and the ribs: on hot pods it carries
     glistening yellow-orange oil glands. Wall thickness, chamber count and seed load are genes too. */
  function podColor(P, rp) {
    const brk = /red|brown|caramel|purple/.test(P.ck) ? [104, 52, 26] : P.ck === 'orange' ? [176, 128, 34] : /yellow|olive/.test(P.ck) ? [190, 192, 70] : [220, 222, 168];
    return rp < 0.55 ? P.un.slice() : rp < 0.8 ? mix(P.un, brk, (rp - 0.55) / 0.25) : mix(brk, P.ripe, clamp((rp - 0.8) / 0.2, 0, 1));
  }
  const rgb = c => `rgb(${c.map(v => Math.round(clamp(v, 0, 255))).join(',')})`;
  function grade(P) {
    const oil = P.shu <= 0 ? 0 : clamp((Math.log10(P.shu) - 2.6) / 3.6, 0, 1);
    const pt = P.PT == null ? 0.5 : P.PT, g = P.shu === 0 ? 'Sweet' : P.shu < 2500 ? 'D' : P.shu < 30000 ? 'C' : P.shu < 150000 ? 'B' : P.shu < 600000 ? 'A' : P.shu < 1500000 ? 'S' : 'SS';
    const seeds = Math.round(clamp(P.SD, 0.3, 1.6) * (6 + P.L * Math.max(0.2, P.W) * 9) * (P.RD > 0.6 ? 0.7 : 1));
    return { oil, g, seeds, pith: pt > 0.95 ? 'packed: pith nearly fills the pod' : pt > 0.7 ? 'thick: a fat white core with heavy ribs' : pt > 0.42 ? 'a fair core with clear ribs' : 'thin: a small core, mostly hollow', oilTxt: oil > 0.75 ? 'dripping: the placenta glistens with orange oil glands' : oil > 0.5 ? 'heavy: oily yellow glands along the ribs' : oil > 0.25 ? 'some oil glands on the placenta' : oil > 0 ? 'barely any oil' : 'none: no capsaicin glands',
      wall: P.WT > 0.26 ? 'thick, juicy walls: good for stuffing and roasting' : P.WT < 0.12 ? 'paper-thin walls: dries fast, good for powder' : 'medium walls: good fresh or in sauce' };
  }
  function cutSVG(P, rp, v) {
    v = v || 0; rp = rp == null ? 1 : rp;
    // the pod's shape comes from podshape.js, the same as on the plant and in the 3D cut view
    const shape = PODS.get(P, v), podR = (_, s) => shape.prof(clamp(s, 0, 1)), relief = (_, s, a) => shape.round(clamp(s, 0, 1), a).r / Math.max(0.001, shape.prof(clamp(s, 0, 1))), bend = (_, s) => { const f = shape.frame(clamp(s, 0, 1)); return [f[0], f[2]]; };
    const skin = podColor(P, rp), ripeish = rp > 0.7, G0 = grade(P), oil = G0.oil * clamp((rp - 0.35) / 0.5, 0.15, 1), sup = P.shu >= 600000;
    const flesh = mix(skin, P.ck === 'purple' && ripeish ? [150, 30, 40] : [255, 250, 232], ripeish ? 0.2 : 0.34), fleshD = mix(skin, [0, 0, 0], 0.08), inner = mix(skin, [255, 255, 255], 0.28);
    const pithW = [250, 248, 238], pithC = mix([248, 240, 214], [250, 214, 120], oil * 0.25); // mostly white: the heat shows as glands, not a yellow core
    const seedC = P.grp === 'pubescens' ? [40, 32, 30] : [236, 220, 170], seedE = P.grp === 'pubescens' ? [12, 10, 10] : [192, 166, 104];
    const hsh = k => hashN(v * 977 + 13, k), uid = (cutSVG.n = (cutSVG.n || 0) + 1), f1 = x => x.toFixed(1);
    const GL = [[252, 232, 130], [248, 196, 52], [242, 150, 30], [226, 104, 22], [200, 70, 18]]; // gland colours, pale to deep
    const glandCol = i => { const t = clamp(hsh(i) * (0.55 + oil * 0.6) + (sup ? 0.2 : 0), 0, 0.999) * (GL.length - 1), k = Math.floor(t); return mix(GL[k], GL[k + 1], t - k); };
    // an irregular blob: oil glands are never perfect circles
    const blob = (x, y, r, k, el, rot) => { const n = 7, pts = []; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, rr = r * (0.72 + hsh(k * 13 + i) * 0.5); pts.push([Math.cos(a) * rr * (el || 1), Math.sin(a) * rr]); } const c = Math.cos(rot || 0), sn = Math.sin(rot || 0), q = pts.map(([px, py]) => [x + px * c - py * sn, y + px * sn + py * c]); let d = `M${f1((q[0][0] + q[n - 1][0]) / 2)} ${f1((q[0][1] + q[n - 1][1]) / 2)}`; for (let i = 0; i < n; i++) { const A = q[i], B = q[(i + 1) % n]; d += `Q${f1(A[0])} ${f1(A[1])} ${f1((A[0] + B[0]) / 2)} ${f1((A[1] + B[1]) / 2)}`; } return d + 'Z'; };
    const gland = (x, y, r, i, el, rot) => { const c = glandCol(i + 7); return `<path d="${blob(x, y, r, i, el, rot)}" fill="${rgb(c)}" stroke="${rgb(mix(c, [120, 40, 0], 0.35))}" stroke-width="0.35" opacity="${(0.82 + hsh(i + 3) * 0.18).toFixed(2)}"/><ellipse cx="${f1(x - r * 0.28)}" cy="${f1(y - r * 0.3)}" rx="${f1(r * 0.3)}" ry="${f1(r * 0.2)}" fill="#fffbe6" opacity="0.75"/>`; };
    const seed = (x, y, sz, ang, i) => { const r = ang * 57.3, d = `M${f1(x - sz)} ${f1(y)}C${f1(x - sz)} ${f1(y - sz * 0.95)} ${f1(x + sz)} ${f1(y - sz * 0.95)} ${f1(x + sz)} ${f1(y)}C${f1(x + sz)} ${f1(y + sz * 0.7)} ${f1(x + sz * 0.25)} ${f1(y + sz * 0.8)} ${f1(x)} ${f1(y + sz * 0.45)}C${f1(x - sz * 0.25)} ${f1(y + sz * 0.8)} ${f1(x - sz)} ${f1(y + sz * 0.7)} ${f1(x - sz)} ${f1(y)}Z`; return `<g transform="rotate(${r.toFixed(0)} ${f1(x)} ${f1(y)})"><path d="${d}" fill="url(#sd${uid})" stroke="${rgb(seedE)}" stroke-width="0.5"/><path d="M${f1(x - sz * 0.5)} ${f1(y - sz * 0.1)}Q${f1(x)} ${f1(y - sz * 0.75)} ${f1(x + sz * 0.55)} ${f1(y - sz * 0.05)}" fill="none" stroke="${rgb(mix(seedE, [255, 255, 255], 0.2))}" stroke-width="0.45" opacity="0.8"/></g>`; };
    const out = [];
    /* ---- across: cut a third of the way down ---- */
    const s0 = 0.3, n = 120, Rm = Math.max(0.05, podR(P, s0)), sc = 80 / Math.max(Rm * 1.25, 0.1), cx = 100, cy = 98, wt = clamp(P.WT, 0.05, 0.4);
    const rad = a => Math.max(0.01, podR(P, s0) * relief(P, s0, a, v)) * sc;
    const ring = (f, df) => { const pts = []; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, r = rad(a) * f - (df || 0); pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return 'M' + pts.map(p => p.map(f1).join(' ')).join('L') + 'Z'; };
    const iw = 1 - wt, R1 = Rm * sc * iw;
    out.push(`<path d="${ring(1)}" fill="${rgb(mix(skin, [0, 0, 0], 0.25))}"/><path d="${ring(1, 0.8)}" fill="${rgb(skin)}"/><path d="${ring(1, 1.8)}" fill="url(#fl${uid})"/>`);
    // flesh cells: fine radial grain through the wall
    let grain = ''; for (let i = 0; i < 150; i++) { const a = i / 150 * 6.2832 + hsh(i + 900) * 0.03, r0 = rad(a), ra = r0 * iw + 1, rb = r0 - 2.2; grain += `M${f1(cx + Math.cos(a) * ra)} ${f1(cy + Math.sin(a) * ra)}L${f1(cx + Math.cos(a) * rb)} ${f1(cy + Math.sin(a) * rb)}`; }
    out.push(`<path d="${grain}" stroke="${rgb(mix(flesh, [255, 255, 255], 0.5))}" stroke-width="0.5" opacity="0.35"/>`);
    out.push(`<path d="${ring(iw)}" fill="${rgb(inner)}"/><path d="${ring(iw, 1)}" fill="url(#cav${uid})"/>`);
    // oil on the inner wall: superhots weep glands onto the flesh between the ribs
    const nl = P.LC, off = v * 0.7 + 0.4;
    if (oil > 0.45) { const nw = Math.round((oil - 0.45) * 120 * (sup ? 1.4 : 1)); for (let i = 0; i < nw; i++) { const a = hsh(i + 1200) * 6.2832, d = rad(a) * iw - 1.2 - hsh(i + 1230) * 3, r = 0.7 + hsh(i + 1260) * (1.4 + oil * 1.6); out.push(gland(cx + Math.cos(a) * d, cy + Math.sin(a) * d, r, i + 1300, 1.3 + hsh(i + 1290), a + 1.57)); } }
    // the ribs (septa): white membranes from the core to the wall, pinched in the middle and flared where they join
    for (let k = 0; k < nl; k++) {
      const a = off + k / nl * 6.2832 + (hsh(k + 40) - 0.5) * 0.25, Rk = rad(a) * iw + 1, L = [], Rr = [], M = 16;
      for (let j = 0; j <= M; j++) { const t = j / M, w = (Rm * sc * (0.11 * Math.pow(1 - t, 1.6) + 0.022 + 0.07 * Math.pow(t, 5))) * (0.8 + hsh(k * 50 + j) * 0.4), d = t * Rk, px = -Math.sin(a), py = Math.cos(a), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d; L.push([x + px * w, y + py * w]); Rr.push([x - px * w, y - py * w]); }
      out.push(`<path d="M${L.concat(Rr.reverse()).map(p => p.map(f1).join(' ')).join('L')}Z" fill="url(#pl${uid})" opacity="0.96"/>`);
    }
    // the placenta: a lobed white core, one lobe running out along each rib
    const pr = Rm * sc * (0.2 + oil * 0.07 + (P.W > 0.6 ? 0.05 : 0)), pp = [];
    for (let i = 0; i < 72; i++) { const a = i / 72 * 6.2832, lob = Math.max(...Array.from({ length: nl }, (_, k) => Math.pow(Math.max(0, Math.cos(a - off - k / nl * 6.2832)), 6))), r = pr * (0.78 + 0.38 * lob + (hsh(i + 1500) - 0.5) * 0.08); pp.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    out.push(`<path d="M${pp.map(p => p.map(f1).join(' ')).join('L')}Z" fill="url(#pl${uid})" stroke="${rgb(mix(pithC, [180, 160, 110], 0.4))}" stroke-width="0.5"/>`);
    // seeds hang from the placenta on short stalks
    const ns = Math.min(34, Math.round(G0.seeds * 0.55)), ssz = clamp(2 + Rm * sc * 0.055, 2.2, 5.4);
    for (let i = 0; i < ns; i++) { const k = i % nl, a = off + k / nl * 6.2832 + (hsh(i + 300) - 0.5) * (6.2832 / nl) * 0.85, d = pr * (0.95 + hsh(i + 330) * 0.55) + ssz * 0.6, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d; out.push(`<path d="M${f1(cx + Math.cos(a) * pr * 0.85)} ${f1(cy + Math.sin(a) * pr * 0.85)}L${f1(x)} ${f1(y)}" stroke="${rgb(pithW)}" stroke-width="0.9"/>`, seed(x, y, ssz * (0.85 + hsh(i + 360) * 0.3), a + 1.57 + (hsh(i + 390) - 0.5) * 0.9, i)); }
    // oil glands: a few pale specks on mild pods; wild, crowded, multi-coloured blisters on superhots
    const ng = oil <= 0 ? 0 : Math.round(3 + Math.pow(oil, 1.4) * (sup ? 190 : 120));
    for (let i = 0; i < ng; i++) {
      const where = hsh(i + 2000), k = Math.floor(hsh(i + 2010) * nl), ka = off + k / nl * 6.2832;
      let a, d;
      if (where < 0.5) { a = hsh(i + 2020) * 6.2832; d = pr * (0.25 + hsh(i + 2030) * 0.85); }
      else { a = ka + (hsh(i + 2040) - 0.5) * 0.18 * (1 + oil); d = pr + hsh(i + 2050) * (R1 - pr) * 0.95; }
      const big = sup && hsh(i + 2060) < 0.12, r = (0.6 + hsh(i + 2070) * (1.1 + oil * 1.9)) * (big ? 1.9 : 1) * (Rm * sc > 60 ? 1.1 : 0.9);
      out.push(gland(cx + Math.cos(a) * d, cy + Math.sin(a) * d, r, i + 2100, 0.8 + hsh(i + 2080) * 0.8, hsh(i + 2090) * 3));
    }
    if (oil > 0.8) for (let i = 0; i < 4; i++) { const a = off + hsh(i + 2600) * 6.2832, d = pr * hsh(i + 2610) * 0.7; out.push(`<path d="${blob(cx + Math.cos(a) * d, cy + Math.sin(a) * d, pr * 0.32, i + 2620, 1.4, a)}" fill="rgb(240,150,30)" opacity="0.28"/>`); } // oil pooling on the core
    out.push(`<path d="${ring(1)}" fill="none" stroke="#fff" stroke-width="1.1" opacity="0.18" stroke-dasharray="${f1(Rm * sc * 1.6)} ${f1(Rm * sc * 5)}"/>`);
    /* ---- lengthwise ---- */
    const L0 = 230, top = 16, m = 80, side = [];
    for (let i = 0; i <= m; i++) { const t = i / m, b = bend(P, t, v, 0.4); side.push([t, podR(P, t) * relief(P, t, 0, v), podR(P, t) * relief(P, t, 3.1416, v), b[0]]); }
    const wsc = Math.min(88, 58 / Math.max(0.05, ...side.map(x => Math.max(x[1], x[2])))), Lh = Math.min(170, 2 * wsc * 0.97), ax = L0 + 50;
    const lpath = (f, df) => { const Lp = side.map(([t, r, r2, b]) => [ax + b * wsc * 0.5 - Math.max(0, r2 * f * wsc - (df || 0)), top + t * Lh]), Rp = side.slice().reverse().map(([t, r, r2, b]) => [ax + b * wsc * 0.5 + Math.max(0, r * f * wsc - (df || 0)), top + t * Lh]); return 'M' + Lp.concat(Rp).map(p => p.map(f1).join(' ')).join('L') + 'Z'; };
    out.push(`<path d="${lpath(1)}" fill="${rgb(mix(skin, [0, 0, 0], 0.25))}"/><path d="${lpath(1, 0.8)}" fill="${rgb(skin)}"/><path d="${lpath(1, 1.8)}" fill="url(#flL${uid})"/><path d="${lpath(iw)}" fill="${rgb(inner)}"/><path d="${lpath(iw, 1)}" fill="url(#cavL${uid})"/>`);
    const axAt = t => ax + side[Math.round(clamp(t, 0, 1) * m)][3] * wsc * 0.5, rAt = (t, sd) => side[Math.round(clamp(t, 0, 1) * m)][sd < 0 ? 2 : 1] * wsc;
    // a rib seen edge-on runs down the middle; the placenta is a white mass under the calyx
    const plen = clamp(0.32 + oil * 0.28 + (P.W > 0.6 ? 0.1 : 0), 0.3, 0.78), pw = Math.max(3.5, podR(P, 0.14) * wsc * 0.42);
    let rib = []; for (let i = 0; i <= 20; i++) { const t = 0.04 + i / 20 * 0.88; rib.push([axAt(t) - 1.1 - (i < 3 ? 1 : 0), top + t * Lh]); } const ribR = rib.slice().reverse().map(([x, y]) => [x + 2.2 + (hsh(Math.round(y) + 1700) - 0.5) * 0.6, y]);
    out.push(`<path d="M${rib.concat(ribR).map(p => p.map(f1).join(' ')).join('L')}Z" fill="${rgb(pithW)}" opacity="0.7"/>`);
    const pl = []; for (let i = 0; i <= 24; i++) { const t = i / 24, y = top + 5 + t * plen * Lh, w = pw * Math.pow(Math.sin(Math.PI * Math.min(1, 0.25 + t * 0.85)), 0.8) * (1 + (hsh(i + 1800) - 0.5) * 0.25); pl.push([axAt(5 / Lh + t * plen) - w, y]); } const plR = pl.slice().reverse().map(([x, y], i) => [2 * axAt((y - top) / Lh) - x + (hsh(i + 1850) - 0.5), y]);
    out.push(`<path d="M${pl.concat(plR).map(p => p.map(f1).join(' ')).join('L')}Z" fill="url(#pl${uid})" stroke="${rgb(mix(pithC, [180, 160, 110], 0.4))}" stroke-width="0.5"/>`);
    // seeds along the placenta, on stalks, thinning out towards its end
    const nsl = Math.min(26, Math.round(G0.seeds * 0.45)), sl = clamp(1.8 + wsc * 0.035, 2, 4.2);
    for (let i = 0; i < nsl; i++) { const t = Math.pow(hsh(i + 600), 1.4) * plen * 0.92 + 0.04, y = top + 5 + t * Lh, sd = i % 2 ? -1 : 1, x0 = axAt(t + 5 / Lh), wl = pw * Math.pow(Math.sin(Math.PI * Math.min(1, 0.25 + t / plen * 0.85)), 0.8), x = x0 + sd * (wl + sl * (0.6 + hsh(i + 640) * 0.9)); out.push(`<path d="M${f1(x0 + sd * wl * 0.7)} ${f1(y)}L${f1(x)} ${f1(y)}" stroke="${rgb(pithW)}" stroke-width="0.8"/>`, seed(x, y, sl * (0.85 + hsh(i + 660) * 0.3), sd * (1.2 + hsh(i + 680) * 0.6), i + 50)); }
    // glands on the placenta and down the rib; on superhots, streaks of them run down the inner walls too
    const ngl = oil <= 0 ? 0 : Math.round(2 + Math.pow(oil, 1.4) * (sup ? 110 : 60));
    for (let i = 0; i < ngl; i++) {
      const w0 = hsh(i + 3000); let t, x;
      if (w0 < 0.55) { t = 0.03 + hsh(i + 3010) * plen * 0.95; const wl = pw * Math.pow(Math.sin(Math.PI * Math.min(1, 0.25 + (t / plen) * 0.85)), 0.8); x = axAt(t + 5 / Lh) + (hsh(i + 3020) - 0.5) * 2 * wl * 0.9; }
      else if (w0 < 0.75 || oil < 0.5) { t = 0.05 + hsh(i + 3030) * 0.85; x = axAt(t) + (hsh(i + 3040) - 0.5) * 2.4; }
      else { t = 0.06 + hsh(i + 3050) * 0.8; const sd = hsh(i + 3060) < 0.5 ? -1 : 1; x = axAt(t) + sd * (rAt(t, sd) * iw - 1.5 - hsh(i + 3070) * 2.5); }
      const r = 0.55 + hsh(i + 3080) * (0.9 + oil * 1.5); out.push(gland(x, top + 5 + t * Lh, r, i + 3100, 0.7 + hsh(i + 3090) * 0.6, 1.57));
    }
    // calyx and stem
    const cw = Math.max(6, podR(P, 0.05) * wsc * 1.25), bl = (P.BL || 0) > 0.25 && rp > 0.8 ? P.BL * 0.8 : 0, calC = bl ? mix([74, 112, 50], skin, bl) : [74, 112, 50], stC = bl ? mix([92, 138, 58], skin, bl * 0.8) : [92, 138, 58];
    out.push(`<path d="M${f1(ax - cw)} ${top + 6}Q${f1(ax - cw * 0.7)} ${top - 3} ${ax} ${top - 4}Q${f1(ax + cw * 0.7)} ${top - 3} ${f1(ax + cw)} ${top + 6}L${f1(ax + cw * 0.75)} ${top + 3}L${f1(ax + cw * 0.45)} ${top + 7}L${f1(ax + cw * 0.15)} ${top + 3}L${f1(ax - cw * 0.2)} ${top + 7}L${f1(ax - cw * 0.5)} ${top + 3}L${f1(ax - cw * 0.8)} ${top + 7}Z" fill="${rgb(calC)}" stroke="${rgb(mix(calC, [0, 0, 0], 0.35))}" stroke-width="0.6"/><path d="M${ax - 1.8} ${top - 3}Q${ax - 3} ${top - 12} ${ax + 3} ${top - 16}L${ax + 5} ${top - 14}Q${ax + 0.5} ${top - 10} ${ax + 1.8} ${top - 3}Z" fill="${rgb(stC)}"/>`);
    out.push(`<path d="${lpath(1)}" fill="none" stroke="#fff" stroke-width="1" opacity="0.16" stroke-dasharray="40 400"/>`);
    const defs = `<defs>
<radialGradient id="cav${uid}" cx="0.45" cy="0.42"><stop offset="0" stop-color="${rgb(mix(inner, [0, 0, 0], 0.62))}"/><stop offset="0.8" stop-color="${rgb(mix(inner, [0, 0, 0], 0.4))}"/><stop offset="1" stop-color="${rgb(mix(inner, [0, 0, 0], 0.15))}"/></radialGradient>
<linearGradient id="cavL${uid}" x1="0" x2="1"><stop offset="0" stop-color="${rgb(mix(inner, [0, 0, 0], 0.22))}"/><stop offset="0.5" stop-color="${rgb(mix(inner, [0, 0, 0], 0.6))}"/><stop offset="1" stop-color="${rgb(mix(inner, [0, 0, 0], 0.22))}"/></linearGradient>
<radialGradient id="fl${uid}"><stop offset="0.5" stop-color="${rgb(mix(flesh, [255, 255, 255], 0.15))}"/><stop offset="1" stop-color="${rgb(fleshD)}"/></radialGradient>
<linearGradient id="flL${uid}" x1="0" x2="1"><stop offset="0" stop-color="${rgb(fleshD)}"/><stop offset="0.5" stop-color="${rgb(mix(flesh, [255, 255, 255], 0.15))}"/><stop offset="1" stop-color="${rgb(fleshD)}"/></linearGradient>
<radialGradient id="pl${uid}" cx="0.4" cy="0.4"><stop offset="0" stop-color="${rgb(pithW)}"/><stop offset="0.7" stop-color="${rgb(mix(pithW, pithC, 0.6))}"/><stop offset="1" stop-color="${rgb(pithC)}"/></radialGradient>
<radialGradient id="sd${uid}" cx="0.4" cy="0.35"><stop offset="0" stop-color="${rgb(mix(seedC, [255, 255, 255], 0.35))}"/><stop offset="1" stop-color="${rgb(seedC)}"/></radialGradient></defs>`;
    return `<svg viewBox="0 0 340 200" class="podcut" role="img" aria-label="Pod cut open">${defs}${out.join('')}<text x="100" y="196" text-anchor="middle" font-size="9" fill="#9fb">ACROSS</text><text x="280" y="196" text-anchor="middle" font-size="9" fill="#9fb">LENGTHWISE</text></svg>`;
  }

  /* ---------- rare chilli phenos (added to the shared rare list in pheno.js) ---------- */
  const RARES = [
    { k: 'inferno', name: 'Inferno', w: 1.6, val: 1.45, rv: 5, txt: 'Far hotter than its line: the pods test way off the chart.', who: is },
    { k: 'blackpearl', name: 'Midnight', w: 1.3, val: 1.3, rv: 1, txt: 'Near-black leaves and stems, glossy black pods that ripen red.', who: is },
    { k: 'rainbowpods', name: 'Rainbow Bush', w: 1.3, val: 1.3, rv: 4, txt: 'Pods ripen through purple, cream, orange and red, all on the plant at once.', who: is },
    { k: 'giantpod', name: 'Giant Pods', w: 1.6, val: 1.2, rv: 3, txt: 'Pods half again as long as the rest of its line.', who: is },
    { k: 'tiger', name: 'Tiger Stripe', w: 1.2, val: 1.3, rv: 1, txt: 'Cream-marbled leaves and pods striped green and cream until they colour.', who: is },
    { k: 'packed', name: 'Packed Core', w: 1.3, val: 1.35, rv: 5, txt: 'Pith fills the pod nearly wall to wall, and the oil comes with it.', who: is },
    { k: 'bouquet', name: 'Bouquet', w: 1.2, val: 1.15, rv: 3, txt: 'Clusters of upright pods held above the leaves like a bunch of flowers.', who: is },
  ];
  // force a rare's genes in (both copies), so the trait breeds on
  function rareGenes(G, k) {
    const both = (key, v) => { G.g[key] = [v, v]; };
    if (k === 'inferno') G.q.HT = G.q.HT.map(v => +(v + 0.45).toFixed(3)), both('PUN', 1);
    if (k === 'blackpearl') { both('PF', 1); both('A', 1); }
    if (k === 'rainbowpods') both('RB', 0);
    if (k === 'packed') { G.q.PT = G.q.PT.map(v => +clamp(v + 0.45, 1.05, 1.3).toFixed(3)); G.q.HT = G.q.HT.map(v => +(v + 0.12).toFixed(3)); }
    if (k === 'giantpod') G.q.L = G.q.L.map(v => +(v * 1.55).toFixed(3));
    if (k === 'tiger') both('VAR', 0);
    if (k === 'bouquet') { both('UP', 0); both('FS', 0); }
  }
  // which rare the genes now show (bred plants earn the label from their genes)
  function rareFromGenes(G, P) {
    if (P.shu > 0 && G.ref.shu > 0 && Math.log10(P.shu) >= G.ref.HT + 0.4) return 'inferno';
    if (P.pf && P.purple && !G.ref.pf) return 'blackpearl';
    if (P.rainbow && !G.ref.rb) return 'rainbowpods';
    if (P.varieg && !G.ref.var) return 'tiger';
    if (P.L >= G.ref.L * 1.45) return 'giantpod';
    if (P.PT >= 1.02) return 'packed';
    if (P.erect && P.cluster && !(G.ref.up && G.ref.fs)) return 'bouquet';
    return null;
  }
  const PEP_RARE = new Set(RARES.map(r => r.k));

  /* ---------- attach genes to a plant and show them ---------- */
  function attach(p, S) {
    const ph = p.ph; if (!ph) return;
    if (!ph.cap) {
      ph.cap = roll(p, S, ph.drift);
      const r = hashN(Math.floor((p.seed || 0.5) * 4294967295) | 0, 7777);
      // a few store seeds carry a jackpot: bump the odds a little over the generic rares
      if (!ph.rare && r < (ph.drift === 'high' ? 0.04 : 0.03)) ph.rare = RARES[Math.floor(hashN(r * 1e9 | 0, 7778) * RARES.length)].k;
      if (ph.rare && PEP_RARE.has(ph.rare)) rareGenes(ph.cap, ph.rare);
    }
    apply(p, S);
  }
  function apply(p, S) {
    const ph = p.ph, G = ph.cap, P = pheno(G);
    ph.pod = P;
    const gen = rareFromGenes(G, P);
    if (gen) ph.rare = gen; else if (ph.rare && PEP_RARE.has(ph.rare)) ph.rare = null;
    const ref = G.ref.shu || 0;
    ph.heat = ref > 0 ? +(P.shu / ref).toFixed(2) : P.shu > 0 ? 2 : 1;
    ph.fruitCol = P.ripe;
    ph.smell = `${aro(P.aroma).txt}${P.aroma2 ? `, with a hint of ${aro(P.aroma2).w}` : ''}`;
    ph.name = shortName(P);
    ph.yieldMul = +((ph.yieldMul0 || (ph.yieldMul0 = ph.yieldMul || 1)) * clamp(0.75 + P.pods * 0.25, 0.7, 1.4)).toFixed(3);
    // plant habit: height and branching
    if (window.PHENO) { const h = PHENO.hidden(p, S); h.size = +clamp(P.hb, 0.5, 1.7).toFixed(3); }
    if (ph.form) { ph.form.brLen = +(ph.form.brLen0 || (ph.form.brLen0 = ph.form.brLen)) * clamp(0.6 + P.br * 0.4, 0.7, 1.25); ph.form.spread = +(ph.form.spread0 || (ph.form.spread0 = ph.form.spread)) * clamp(0.5 + P.br * 0.5, 0.75, 1.3); }
    // variegation is a gene here, so it shows in the leaves (pheno.js mutation look)
    ph.mut = (ph.mut || []).filter(k => k !== 'variegated' || !ph.cap.vm);
    if (P.varieg && !ph.mut.includes('variegated')) { ph.mut.push('variegated'); G.vm = 1; } else if (!P.varieg) delete G.vm;
    return P;
  }
  function shortName(P) {
    const c = P.cname.replace('chocolate brown', 'chocolate').replace('cream-white', 'white');
    const s = P.CR > 0.55 ? 'crown' : P.RD > 0.4 && P.TIP > 0.7 && P.L < 3.5 ? 'drop' : P.TIP > 0.85 ? (P.BU > 0.5 ? 'stinger' : 'scorpion') : P.RD > 0.6 ? (P.L < 1.6 ? 'berry' : 'apple') : P.W > 1.02 && P.TIP < 0.3 ? 'bonnet' : P.W > 0.82 && P.TIP < 0.2 ? 'bell' : P.W > 0.58 ? 'lantern' : P.WR > 0.6 && P.W < 0.45 ? 'wrinkle' : P.W > 0.32 && P.TIP < 0.25 ? 'bullet' : P.L < 4.5 ? 'spike' : P.grp === 'baccatum' ? 'aji' : P.grp === 'chinense' ? 'pod' : 'cayenne';
    const s2 = P.PL > 0.75 ? 'brain' : P.TW > 0.7 ? 'spiral' : s;
    const c2 = (P.striped ? 'striped ' : '') + c;
    return `${c2[0].toUpperCase() + c2.slice(1)} ${s2}${P.erect ? ' (upright)' : ''}`;
  }

  /* ---------- pheno card lines, revealed by age (pheno.js gate levels) ---------- */
  function cardLines(p, S, gate) {
    const ph = p.ph, P = ph.pod || apply(p, S), G = ph.cap;
    const cross = ph.cross;
    gate(0, `Seed line: ${cross ? `${cross.mom} × ${cross.dad}${cross.self ? ' (own seed)' : ''}, ${cross.gen ? 'F' + cross.gen : 'first cross'}` : 'store seed, true to type'} · ${stabWord(P.stab)}`, 'seed line');
    gate(1, `Habit: ${P.hb > 1.25 ? 'tall' : P.hb < 0.8 ? 'compact, dwarf' : 'medium height'}, ${P.br > 1.15 ? 'very bushy' : P.br < 0.85 ? 'few branches, open' : 'well branched'}${P.purple && !P.pf ? ', purple nodes' : ''}`, 'habit');
    gate(1, `Leaves: ${P.pf ? 'near-black purple foliage' : P.varieg ? 'marbled green and cream (variegated)' : S.id.includes('pubescens') ? 'hairy, matte green' : 'green'}`, 'leaf colour');
    gate(2, `Flowers: ${P.flw[0] < 200 ? 'purple' : P.purple ? 'white flushed lilac' : P.flwSpot ? 'cream with gold-green spots' : P.flw[2] < 220 ? 'greenish white' : 'white'}, ${P.anth[2] > 120 ? 'blue-purple' : 'yellow'} anthers`, 'flowers');
    gate(3, `Pods: ${P.shape}, ${P.size}, held ${P.erect ? 'upright above the leaves' : 'hanging'}${P.cluster ? ', in clusters' : ''}`, 'pod shape');
    gate(3, `Unripe pods: ${P.pf ? 'glossy black' : P.purple ? 'deep purple' : P.un[0] > 150 ? 'pale ivory-green' : P.un[1] < 90 ? 'dark green' : 'green'}${P.varieg ? ', striped cream' : ''}`, 'unripe colour');
    gate(4, `Ripe colour: ${P.rainbow ? 'a rainbow of purple, cream, orange and ' + P.cname + ' at once' : P.cname}`, 'ripe colour');
    gate(5, `Heat: ${heatWord(P.shu)}, ${shuTxt(P.shu)}${G.ref.shu > 0 && P.shu > 0 ? ` (${P.shu > G.ref.shu * 1.25 ? 'hotter than' : P.shu < G.ref.shu * 0.75 ? 'milder than' : 'about'} the line's typical heat)` : ''}`, 'heat');
    if (G.tested) gate(0, `Gene test: ${carriers(G).length ? 'carries hidden ' + carriers(G).join(', ') : 'no hidden traits'}`, 'genes');
    gate(5, `Flavour: ${aro(P.aroma).txt}${P.aroma2 ? `, with a hint of ${aro(P.aroma2).w}` : ''}`, 'flavour');
  }
  const stabWord = s => s > 0.93 ? 'breeds true' : s > 0.8 ? 'mostly stable' : s > 0.6 ? 'still segregating: seedlings will vary' : 'very mixed: seedlings will all differ';
  // the name in the plant header
  function nameOf(p, S, rv) {
    const P = p.ph.pod || apply(p, S);
    if (rv < 3) return null;
    return rv >= 4 ? shortName(P) : `${P.shape[0].toUpperCase() + P.shape.slice(1)}`;
  }
  // sale value: hotter than the line, rare colours, show-sized pods
  function val(p) {
    const P = p.ph && p.ph.pod, G = p.ph && p.ph.cap; if (!P || !G) return 1;
    let v = 1;
    if (G.ref.shu > 0 && P.shu > G.ref.shu) v *= clamp(1 + Math.log10(P.shu / G.ref.shu) * 0.4, 1, 1.35);
    if (/brown|caramel|cream|peach|lime|olive/.test(P.ck)) v *= 1.08;
    if (P.rainbow || P.pf) v *= 1.05;
    return +v.toFixed(3);
  }

  /* ---------- pollen, bags and crosses ---------- */
  const inFlower = p => p.health > 0 && (p.stage === 'flower' || p.stage === 'fruit');
  /* ---------- one plant's pods ----------
     Pods on a plant are siblings: same type, small differences. Six of them can be picked to cut and test. How big or
     gnarled a pod grew says nothing about its heat; the pith inside is a hint, and only a test tells. */
  const NPICK = 6, POD_TEST = 5, LOOKS = ['W', 'WR', 'LOB', 'BU', 'CU', 'PL', 'CR'];
  const podSeed = p => (Math.floor((p.seed || 0.5) * 4294967295) | 0) ^ Math.imul((p.harvests || 0) + 1, 7919);
  function podPick(p, j) {
    const P = p.ph.pod, sd = podSeed(p), h = k => hashN(sd + j * 131, 7100 + k), z = k => (h(k) + h(k + 40) + h(k + 80)) * 2 - 3; // z: roughly -2 to 2, mostly near 0
    const odd = Math.floor(hashN(sd, 7050) * NPICK) === j ? 1 : 0; // one pod in six strays further than its siblings, in any direction
    const size = clamp(1 + z(1) * (0.09 + odd * 0.12), 0.68, 1.5), zp = z(2) * (1 + odd * 0.6), gn = z(3);
    const pt = clamp((P.PT == null ? 0.5 : P.PT) + zp * 0.13, 0.1, 1.3), mul = clamp(Math.exp(zp * 0.13 + z(4) * (0.17 + odd * 0.12)), 0.45, 2.1);
    // looks vary on their own too, and only in what this type already shows: a smooth bell doesn't sprout pimples
    const look = { IR: gn * 0.1 + odd * 0.12 }; LOOKS.forEach((k, i) => { if ((P[k] || 0) > 0.06) look[k] = z(10 + i) * (QRANGE[k][1] - QRANGE[k][0]) * (0.05 + odd * 0.04); });
    const Q = Object.assign({}, P); for (const k in look) Q[k] = clamp((P[k] == null ? 0.5 : P[k]) + look[k], QRANGE[k][0], QRANGE[k][1]);
    Object.assign(Q, { L: P.L * size, PT: pt, SD: P.SD * (0.75 + h(5) * 0.5), shu: Math.round(P.shu * mul / 100) * 100 });
    return { j, P: Q, size, mul, look, dPT: pt - (P.PT == null ? 0.5 : P.PT), v: 20 * Math.floor(hashN(sd, 7090) * 6) + Math.floor(h(6) * 12) };
  }
  const podBook = p => { const f = p.harvests || 0; if (!p.podB || p.podB.f !== f) p.podB = { f, cut: [], t: [] }; return p.podB; };
  function testPod(G, p, j) {
    const M = mainOf(G), b = podBook(p); if ((p.ripe || 0) < 0.9) return 'Too green to test: wait for full colour.';
    if (b.t.includes(j)) return 'Already tested.'; if ((M.money || 0) < POD_TEST) return `Costs $${POD_TEST}.`;
    M.money -= POD_TEST; b.t.push(j); return null;
  }
  function snap(p, S) {
    const ph = p.ph || {}; if (!ph.cap) attach(p, S);
    return { sp: p.sp, strain: (ph.cross && ph.cross.line) || S.name, name: (window.PHENO ? PHENO.nameOf(p, S) : S.name), cap: JSON.parse(JSON.stringify(ph.cap)), grp: groupOf(S), gen: (ph.cross && ph.cross.gen) || 0, id: p.id, caps: true };
  }
  const BAG_COST = 2;
  function canBag(G, p) {
    const S = sp(p.sp); if (!is(S) || p.health <= 0) return 'Only peppers.';
    if (p.capBag) return 'Already bagged.';
    if (p.stage === 'seedling' || p.stage === 'veg' && p.nodes < 6) return 'Too small: bag a branch once flower buds form.';
    if (mainOf(G).money < BAG_COST) return `Costs $${BAG_COST}.`;
    return null;
  }
  function bag(G, p) {
    const why = canBag(G, p); if (why) return why;
    const M = mainOf(G); M.money -= BAG_COST; M.spent = (M.spent || 0) + BAG_COST;
    p.capBag = { h: M.hour, set: p.stage === 'fruit' ? 0 : 1 };
    SIM.log(G, `${sp(p.sp).name}: tied an organza bag over a flowering branch. Bees and drifting pollen can't reach those flowers, so their pods give pure seed of this plant.`, 'good');
    if (SIM.tlEv) SIM.tlEv(G, p, 'Bagged a branch', 'act');
    return null;
  }
  function unbag(G, p) { if (!p.capBag) return 'No bag on.'; delete p.capBag; SIM.log(G, `${sp(p.sp).name}: took the isolation bag off.`); return null; }
  function canCollect(G, p) {
    const S = sp(p.sp); if (!is(S)) return 'Only peppers.';
    if (!inFlower(p)) return 'No open flowers yet.';
    if ((mainOf(G).hour || 0) - (p.capPollH || -999) < DAY) return 'Collected today: new flowers open tomorrow.';
    return null;
  }
  function collect(G, p) {
    const why = canCollect(G, p); if (why) return why;
    const S = sp(p.sp), M = mainOf(G), P = window.BREED ? BREED.pollen(G) : (M.pollen = M.pollen || []);
    const g = 2 + Math.min(3, Math.round(p.biomass / 40));
    const sn = snap(p, S); sn.fem = true;
    let e = P.find(x => x.seed === p.id);
    if (e) { e.g += g; e.h = M.hour; e.src = sn; }
    else { M.pollenUid = (M.pollenUid || 0) + 1; e = { id: M.pollenUid, seed: p.id, g, h: M.hour, src: sn, caps: true, label: `✿ Pepper pollen · ${sn.name}` }; P.push(e); }
    p.capPollH = M.hour;
    SIM.log(G, `Tapped ${g} doses of pollen off ${S.name}'s open flowers into a vial. Kept cool and dry it lasts for months.`, 'good');
    if (SIM.tlEv) SIM.tlEv(G, p, 'Pollen collected', 'act');
    return e;
  }
  function canCross(G, p) {
    const S = sp(p.sp); if (!is(S)) return 'Only peppers.';
    if (p.health <= 0) return 'Dead plant.';
    if (p.stage !== 'flower' && p.stage !== 'fruit') return 'Wait for flower buds: cross a bud just before it opens.';
    if (p.capX && !p.capX.done) return 'A cross is already ripening on this plant.';
    return null;
  }
  // hand cross: open a bud before its own pollen is ripe, pull the anthers, brush on the other pollen, tag it
  function cross(G, p, pid) {
    const why = canCross(G, p); if (why) return why;
    const P = window.BREED ? BREED.pollen(G) : mainOf(G).pollen || [], e = P.find(x => x.id === pid && x.caps);
    if (!e) return 'Choose pepper pollen.';
    if (e.src.id === p.id) return 'That is this plant\'s own pollen: bag a branch to self it instead.';
    if (e.g < 1) return 'That vial is empty.';
    const S = sp(p.sp), M = mainOf(G), k = compat(groupOf(S), e.src.grp);
    e.g -= 1;
    const ok = Math.random() < (k === 0 ? 0 : 0.35 + 0.6 * k);
    p.capX = { h: M.hour, dad: e.src, ok, k, done: false, n: ok ? Math.round(6 + 16 * k + Math.random() * 10) : 0 };
    SIM.log(G, `${S.name}: opened a bud, pulled its anthers and brushed on pollen from ${e.src.name}, then tied on a tag. ${k === 0 ? 'Rocotos don\'t cross with other peppers: this one will almost surely drop.' : k < 0.5 ? 'Different species: the cross may not take.' : 'If it takes, the tagged pod swells in a week or two.'}`, 'good');
    if (SIM.tlEv) SIM.tlEv(G, p, `Hand-crossed with ${e.src.name}`, 'act');
    return null;
  }
  // what the cross is doing now
  function crossState(G, p) {
    const X = p.capX; if (!X) return null;
    const d = ((mainOf(G).hour || 0) - X.h) / DAY, S = sp(p.sp), need = Math.round(((S.photo && S.photo.ripenDays) || 70) * 0.75 + 12);
    if (d < 8) return { k: 'wait', txt: `Tagged ${Math.floor(d)} day${Math.floor(d) === 1 ? '' : 's'} ago: waiting to see if it sets.` };
    if (!X.ok) return { k: 'fail', txt: 'The tagged flower dropped: the cross did not take. Try again on a fresh bud.' };
    if (d < need) return { k: 'grow', txt: `The tagged pod is swelling: about ${Math.ceil(need - d)} days until it is ripe enough for seed.` };
    return { k: 'ripe', txt: 'The tagged pod is ripe: save its seeds.' };
  }

  /* ---------- saving seed ---------- */
  function openRate(W) { return W && W.outdoor ? 0.25 : W && W.room && W.room.fan > 0.2 ? 0.08 : 0.04; } // share of flowers fertilised by a neighbour
  function canSave(G, p, W) {
    const S = sp(p.sp); if (!is(S)) return 'Only peppers.';
    const cs = crossState(G, p);
    if (cs && cs.k === 'ripe') return null;
    if (p.stage !== 'fruit') return cs && cs.k !== 'fail' ? cs.txt : 'No ripe pods yet.';
    if ((p.ripe || 0) < 0.9) return 'Seeds need fully ripe pods: wait for full colour.';
    if ((p.capSaved || -1) === (p.harvests || 0)) return 'Seed already saved from this flush.';
    return null;
  }
  function saveSeeds(G, p, W) {
    const why = canSave(G, p, W); if (why) return why;
    const S = sp(p.sp), M = mainOf(G), B = window.BREED ? BREED.bank(G) : (M.seeds = M.seeds || []), mom = snap(p, S), star = p.podB && p.podB.f === (p.harvests || 0) && p.podB.seed != null && podPick(p, p.podB.seed);
    const out = [];
    const cs = crossState(G, p);
    const put = (e) => { M.seedUid = (M.seedUid || 0) + 1; e.id = M.seedUid; e.h = M.hour; e.caps = true; e.fem = true; B.unshift(e); out.push(e); };
    if (cs && cs.k === 'ripe') {
      const dad = p.capX.dad, gen = Math.max(mom.gen, dad.gen || 0) + 1, same = dad.strain === mom.strain;
      put({ sp: p.sp, name: same ? `${mom.strain} (sib cross)` : `${mom.strain} × ${dad.strain}`, mom, dad, n: p.capX.n, gen, kind: 'cross' });
      p.capX.done = true; delete p.capX;
    } else {
      const flush = p.harvests || 0; p.capSaved = flush;
      p.yieldMass *= 0.94; // a few pods go to seed
      const n = Math.round(14 + Math.min(26, (p.yieldMass || 10) * 0.4));
      const nbrs = (W && W.plants || []).filter(q => q !== p && inFlower(q) && is(sp(q.sp)));
      const bagged = !!p.capBag;
      const op = bagged || !nbrs.length ? [] : nbrs.slice(0, 4).map(q => ({ src: snap(q, sp(q.sp)), w: openRate(W) / Math.min(4, nbrs.length) }));
      const gen = mom.gen + 1;
      if (star) { const q = fill(mom.cap).q, up = (k, f) => { q[k][1] = +clamp(f(q[k][1]), QRANGE[k][0], QRANGE[k][1]).toFixed(3); }; up('L', x => x * (1 + (star.size - 1) * 0.6)); up('PT', x => x + star.dPT * 0.7); for (const k in star.look) up(k, x => x + star.look[k] * 0.9); if (dom(mom.cap.g.PUN)) up('HT', x => x + Math.log10(star.mul) * 0.6); } // part of what set this pod apart sits on one copy, so seedlings vary: some carry it, some don't
      put({ sp: p.sp, name: `${mom.strain}${star ? ' · picked pod' : ''}${bagged ? ' · bagged' : ' · open-pollinated'}`, mom, dad: mom, op, n, gen, kind: bagged ? 'self' : 'op' });
    }
    const e = out[0];
    SIM.log(G, e.kind === 'cross' ? `Seeds: ${e.n} seeds of ${e.name} (F${e.gen}) from the tagged pod went into your seed vault. First-cross plants look alike; grow their seeds on (F2) to see every mix.` : e.kind === 'self' ? `Seeds: ${e.n} seeds from the bagged pods. Pure ${mom.strain}: only this plant's own pollen.` : `Seeds: ${e.n} seeds saved. Open-pollinated${e.op.length ? `: about ${Math.round(openRate(W) * 100)}% may be crossed with your other flowering peppers` : ''}. Bag a branch next time for pure seed.`, 'good');
    if (SIM.tlEv) SIM.tlEv(G, p, 'Seeds saved', 'act');
    return e;
  }
  // planting a vault seed: build its genes from the parents (and maybe a stray neighbour)
  function assign(G, p, S, seed) {
    if (!is(S) || typeof seed !== 'string' || !/^bank:/.test(seed)) return;
    const M = mainOf(G), id = +seed.slice(5), B = M.seeds || [], e = B.find(x => x.id === id && x.n > 0 && x.caps);
    if (!e) return;
    if (!p.ph && window.PHENO) PHENO.assign(p, S);
    const rnd = Math.random;
    let dad = e.dad;
    if (e.op && e.op.length) { let r = rnd(); for (const o of e.op) { if (r < o.w) { dad = o.src; break; } r -= o.w; } }
    const momG = e.mom.cap, dadG = dad.cap || momG;
    const Gk = child(momG, dadG, rnd);
    p.ph.cap = Gk; p.ph.rare = null;
    const strayed = dad !== e.dad;
    const self = dad.id === e.mom.id && !strayed;
    p.ph.cross = { mom: e.mom.strain, dad: strayed ? dad.strain + ' (stray pollen)' : dad.strain, self, gen: e.gen, line: e.kind === 'cross' ? `${e.mom.strain} × ${dad.strain}` : self ? e.mom.strain : `${e.mom.strain} × ${dad.strain}` };
    p.ph.drift = 'high'; p.bred = e.id; p.seedType = 'bred';
    apply(p, S);
    e.n--; if (e.n <= 0) B.splice(B.indexOf(e), 1);
  }
  // buyable pollen: a seed swap of named varieties
  function swap(M) {
    const want = /reaper|scorpion|chocolate habanero|bishop|lemon drop|purple beauty|jolokia|tabasco|rocoto \(red\)|jalape|scotch|sugar rush|charapita|7 pot/i;
    return (window.PLANTS || []).filter(s => is(s) && want.test(s.name) && (!window.STRAINS || !M || STRAINS.open(M, s))).map(s => ({ sp: s.id, name: s.name, cost: 8 + Math.round(s.seedCost * 3) }));
  }
  function buyPollen(G, spId) {
    const st = swap().find(x => x.sp === spId); if (!st) return 'Not sold.';
    const M = mainOf(G); if (M.money < st.cost) return 'Not enough money';
    const S = sp(spId), tmp = { id: -1 - Math.floor(Math.random() * 1e6), sp: spId, seed: Math.random(), stage: 'veg', ageH: 0, stageH: 0, health: 100, biomass: 10 };
    if (window.PHENO) PHENO.assign(tmp, S); else tmp.ph = { drift: 'low' };
    attach(tmp, S);
    const sn = snap(tmp, S); sn.name = S.name; sn.fem = true;
    M.money -= st.cost; M.spent = (M.spent || 0) + st.cost;
    M.pollenUid = (M.pollenUid || 0) + 1;
    const e = { id: M.pollenUid, seed: 'swap' + M.pollenUid, g: 3, h: M.hour, src: sn, caps: true, label: `✿ Pepper pollen · ${S.name}` };
    (window.BREED ? BREED.pollen(G) : (M.pollen = M.pollen || [])).push(e);
    SIM.log(G, `Bought a vial of ${S.name} pollen from a seed swap (3 doses).`, 'good');
    return e;
  }
  // vault row text for pepper seed
  function vaultSub(e) {
    return `${e.kind === 'cross' ? 'F' + e.gen + ' hand cross' : e.kind === 'self' ? 'pure, bagged' : 'open-pollinated'} · ${LATIN[e.mom.grp] || 'pepper'}`;
  }
  function diag(G, p, S, add) {
    if (!is(S)) return;
    const cs = crossState(G, p); if (cs) add(cs.k === 'fail' ? 'warn' : 'info', 'Hand cross', cs.txt);
    if (p.capBag && p.stage === 'fruit' && p.ripe > 0.9 && (p.capSaved || -1) !== (p.harvests || 0)) add('info', 'Bagged pods ripe', 'The pods under the bag are ripe: save their seeds before you pick.');
  }

  /* ---------- breeder's tools: a gene test, a cross preview, naming your own line ---------- */
  const CARRY = { Y: 'yellow pods', C2: 'orange pods', CL: 'chocolate (brown) pods', PUN: 'no heat (sweet)', UP: 'upright pods', FS: 'clustered pods', VAR: 'variegated leaves', RB: 'rainbow ripening', AP: 'purple-keeping pods', ST: 'striped pods' };
  const TEST_COST = 15;
  function carriers(G) { fill(G); return Object.keys(CARRY).filter(k => (G.g[k][0] ^ G.g[k][1]) === 1).map(k => CARRY[k]); }
  function canTest(Gm, p) { if (!p.ph || !p.ph.cap) return 'Only peppers.'; if (p.ph.cap.tested) return 'Already tested.'; if (p.stage === 'seedling' && p.stageH < 24 * 5) return 'Too small to take a leaf punch.'; if (mainOf(Gm).money < TEST_COST) return `Costs $${TEST_COST}.`; return null; }
  function test(Gm, p) {
    const why = canTest(Gm, p); if (why) return why;
    const M = mainOf(Gm); M.money -= TEST_COST; M.spent = (M.spent || 0) + TEST_COST; p.ph.cap.tested = 1;
    const c = carriers(p.ph.cap);
    SIM.log(Gm, `Gene test back for ${sp(p.sp).name}: ${c.length ? 'hidden copies of ' + c.join(', ') + '. They can show up in its seedlings.' : 'no hidden traits. What you see is what it passes on.'}`, 'good');
    return c;
  }
  // grow 40 imaginary seedlings from a cross and sum them up
  function preview(momG, dadG) {
    const rnd = (() => { let x = 12345; return () => { x = (x * 1103515245 + 12345) & 0x7fffffff; return x / 0x7fffffff; }; })();
    const cols = {}, shapes = {}, shus = [];
    for (let i = 0; i < 40; i++) { const P = pheno(child(momG, dadG, rnd)); cols[P.cname] = (cols[P.cname] || 0) + 1; const sh = shortName(P).split(' ').slice(-1)[0].replace(/[()]/g, ''); shapes[sh] = (shapes[sh] || 0) + 1; shus.push(P.shu); }
    shus.sort((a, b) => a - b);
    const top = o => Object.entries(o).sort((a, b) => b[1] - a[1]);
    const c = top(cols), sh = top(shapes), fmt = v => v === 0 ? '0' : v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : v >= 1000 ? Math.round(v / 1000) + 'k' : String(v);
    const hid = carriers(momG).filter(x => carriers(dadG).includes(x));
    return `Seeds: ${c.slice(0, 2).map(([k, n]) => `${n >= 38 ? '' : Math.round(n / 40 * 100) + '% '}${k}`).join(', ')} · ${sh[0][0]}${sh[1] ? ' or ' + sh[1][0] : ''} · ${fmt(shus[2])}–${fmt(shus[37])} SHU${hid.length ? ` · both carry ${hid.join(', ')}: watch for it in the next generation` : ''}`;
  }
  const NAME_A = { purple: ['Violet', 'Midnight', 'Amethyst'], red: ['Crimson', 'Ember', 'Scarlet'], orange: ['Sunset', 'Tangerine', 'Blaze'], yellow: ['Solar', 'Citrine', 'Golden'], cream: ['Ghost', 'Ivory', 'Pearl'], brown: ['Mocha', 'Cocoa', 'Bronze'], caramel: ['Copper', 'Toffee', 'Rust'], olive: ['Jade', 'Olive', 'Moss'], lime: ['Frost', 'Mint', 'Glacier'], peach: ['Peach', 'Coral', 'Apricot'] };
  function suggestName(p, n) {
    const P = p.ph.pod, r = hashN(p.id * 7 + (n || 0) * 131, 9), a = (NAME_A[P.ck] || NAME_A.red)[Math.floor(r * 3)];
    const b = P.PL > 0.75 ? 'Brain' : P.TIP > 0.85 ? (P.BU > 0.5 ? 'Stinger' : 'Scorpion') : P.CR > 0.55 ? 'Crown' : P.TW > 0.7 ? 'Spiral' : P.RD > 0.6 ? 'Pearl' : P.W > 0.82 ? 'Bell' : P.W > 0.58 ? 'Lantern' : P.WR > 0.6 ? 'Ghost' : 'Fang';
    return `${P.striped ? 'Tiger ' : ''}${a} ${b}${P.shu > 1e6 ? ' X' : ''}`;
  }
  function canName(p) { const P = p.ph && p.ph.pod; if (!P || !p.ph.cross) return 'Only plants you bred can found a line.'; if (p.ph.cross.named) return null; if (P.stab < 0.85) return `Not stable yet (${Math.round(P.stab * 100)}% of genes fixed). Self it a few more generations, keeping the best each time.`; return null; }
  function nameLine(Gm, p, name) {
    const why = canName(p); if (why) return why;
    name = String(name || '').replace(/[<>&"]/g, '').trim().slice(0, 28); if (name.length < 2) return 'Give it a name.';
    const M = mainOf(Gm); p.ph.cross.line = name; p.ph.cross.named = true;
    (M.lines = M.lines || []).push({ name, sp: p.sp, h: M.hour, shu: p.ph.pod.shu, look: shortName(p.ph.pod) });
    SIM.log(Gm, `You named a new chilli line: ${name}. Seeds you save from it carry the name.`, 'good');
    return null;
  }

  /* ---------- hook into the shared rare list ---------- */
  function install() {
    if (window.PHENO && PHENO.RARE && !PHENO.RARE.some(r => r.k === 'inferno')) PHENO.RARE.push(...RARES);
  }
  install();
  window.CAPS = { is, groupOf, compat, preset, roll, child, gamete, stability, pheno, attach, apply, cardLines, nameOf, val, shortName, shuTxt, heatWord, RARES, PEP_RARE,
    snap, canBag, bag, unbag, BAG_COST, canCollect, collect, canCross, cross, crossState, canSave, saveSeeds, assign, swap, buyPollen, vaultSub, diag, openRate, install, COL, AROMA, stabWord, fill, cutSVG, grade, podColor, podPick, podBook, testPod, NPICK, POD_TEST, carriers, canTest, test, TEST_COST, preview, suggestName, canName, nameLine };
})();

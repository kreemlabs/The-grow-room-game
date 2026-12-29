/* Grow-room simulation. One step = one simulated hour.
 * Room air is solved as a ventilated box (heat and moisture balance),
 * plants grow from intercepted light (light-use efficiency with saturation),
 * scaled by temperature, VPD, water, nutrients, CO2 and health. */
(function () {
  const AMB_T = 21, AMB_RH = 45, AMB_CO2 = 420, KWH = 0.15;
  const tent = G => G._tent || byId(EQUIPMENT.tents, G.tent || 't120');
  const area = G => { const t = tent(G); return t.w * t.d; };
  const slots = G => tent(G).slots;
  /* One pot, one light: every site is a light-sealed cell with its own fixture, height, dimmer and day length.
     Air (temperature, humidity, CO2) is shared by the whole tent. */
  const cellArea = G => area(G) / slots(G);
  const STARTER_LIGHT = 'lumora_qb_100_quantum_board';
  const newCell = (id, height) => ({ id: id || STARTER_LIGHT, dim: 50, height: height || 150, on: 6, hours: 18 });
  function syncCells(G) {
    const n = slots(G); G.cells = G.cells || []; G.spareLights = G.spareLights || {};
    while (G.cells.length < n) G.cells.push(null);
    while (G.cells.length > n) { const c = G.cells.pop(); if (c) G.spareLights[c.id] = (G.spareLights[c.id] || 0) + 1; }
    for (const c of G.cells) if (c) c.height = Math.min(c.height, tent(G).h);
    return G.cells;
  }
  const cellOf = (G, slot) => (G.cells && G.cells[slot]) || null;
  const lightModel = c => c && byId(EQUIPMENT.lights, c.id);
  const lightsOwned = (G, id) => (G.spareLights[id] || 0) + (G.cells || []).filter(c => c && c.id === id).length;
  const cellLive = (G, slot) => G.plants.some(p => p.slot === slot && p.health > 0);
  const cellOn = (G, slot, h) => { const c = cellOf(G, slot); return !!c && cellLive(G, slot) && isOn(c, h == null ? G.hour : h); };
  /* PPFD 45 cm under a cell's fixture at its current dimmer */
  const cellPPFD45 = (G, c, dim) => { const L = lightModel(c); return L ? L.watts * ((dim == null ? c.dim : dim) / 100) * L.eff * 0.9 / (cellArea(G) * 0.8) : 0; };
  const ppfdAt = (ppfd45, dist) => ppfd45 * clamp(Math.pow(45 / Math.max(dist, 8), 0.9), 0.15, 2.4);
  /* Capabilities from owned, switched-on gear */
  function cap(G) {
    if (G.outdoor && window.GARDEN) return GARDEN.cap(G);
    const C = { air: 0, hum: 0, dehum: 0, dehumW: 0, heat: 0, ac: 0, acEff: 2.8, co2: 0, co2heat: 0, ctrl: 0, ph: 0, ec: 0, par: 0, leaf: 0, loupe: 0, scope: 0, air_rz: 0, chill: 0, drip: 0, soilsafe: 0, net: 0, ties: 0, stake: 0, snips: 0, uc: 0, uv: 0, uvb: 0, fr: 0 };
    for (const id in G.gear) { if (!G.gear[id]) continue; const g = byId(EQUIPMENT.gear, id); if (!g) continue; const nG = (G.gearN && G.gearN[id]) || 1; for (const k in g.eff) C[k] = k === 'acEff' ? Math.max(C[k], g.eff[k]) : k === 'hum' || k === 'dehum' || k === 'heat' || k === 'ac' || k === 'air' || k === 'dehumW' || k === 'co2heat' ? C[k] + g.eff[k] * nG : Math.max(C[k], g.eff[k]); }
    { const hv = tent(G).hv; if (hv) for (const k in hv) { if (k === 'cfm') continue; C[k] = k === 'acEff' ? Math.max(C[k], hv[k]) : k === 'ctrl' ? Math.max(C[k], hv[k]) : C[k] + hv[k]; } }
    for (const id in (G.supp || {})) { if (!G.supp[id]) continue; const x = byId(EQUIPMENT.supp, id); if (!x) continue; if (x.kind === 'under') C.uc += x.watts * x.eff * ((G.suppN && G.suppN[id]) || 1); if (x.kind === 'uv') { C.uv += x.watts; if (id === 'uvb') C.uvb = 1; } if (x.kind === 'fr') C.fr += x.watts; }
    return C;
  }
  const byId = (list, id) => list.find(x => x.id === id);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const svp = t => 0.6108 * Math.exp(17.27 * t / (t + 237.3));            // kPa
  const satAH = t => 6.112 * Math.exp(17.67 * t / (t + 243.5)) * 100 * 2.1674 / (273.15 + t); // g/m³
  let spMap = null;
  const species = id => { if (!spMap || spMap.size !== PLANTS.length) spMap = new Map(PLANTS.map(p => [p.id, p])); return spMap.get(id) || PLANTS[0]; };
  const potL = p => p.potL || 19;
  const potH = p => (p && p.ground) ? (p.bedH || 0) : (p && (p.mk || p.medium) === 'hydro') ? 36 : (p && p.tray) ? 6 : 32 * Math.cbrt(potL(p) / 19);

  function newGame() {
    return {
      v: 3, econ: window.ECON ? ECON.v : 0, hour: 6, money: 650, kwh: 0, spent: 0, earned: 0,
      room: { t: 22, ah: satAH(22) * 0.55, rh: 55, co2: AMB_CO2, fan: 0.5, vpd: 1 },
      tent: 't120', supp: {}, nut: { owned: [] },
      cells: [newCell(), newCell(), newCell(), newCell()], spareLights: {},
      fan: { id: 'fan4', mode: 'auto', speed: 50 },
      set: { day: 26, night: 21, rh: 60, co2: 1000 },
      ownedFans: ['fan4'], ownedTents: ['t120'], ownedSupp: [],
      gear: { clipfan: true, loupe: true },
      plants: [], log: [], dli: 0, dliAcc: 0, harvests: [],
      sel: null, nextId: 1
    };
  }

  const isOn = (c, h) => { const hod = ((h % 24) + 24) % 24; const end = c.on + c.hours; return c.hours >= 24 || (hod >= c.on && hod < end) || (end > 24 && hod < end - 24); };

  function log(G, text, level) { if (window.MODES && MODES.hard()) { const q = MODES.plain(text, level); if (!q) return; [text, level] = q; } G.log.unshift({ h: G.hour, text, level: level || 'info', w: G.outdoor ? 'g' : G.nurs ? 'n' : 't' }); if (G.log.length > 120) G.log.length = 120; }

  function stageEnvKey(p) { return p.stage === 'bolt' ? 'flower' : p.stage; }
  function stageEnv(p) { const S = species(p.sp); return S.stages[stageEnvKey(p)] || S.stages.veg; }

  /* v0.77: pots, trays and buckets are kept. Each world remembers how many of each it owns (G.inv.pot) and how many
     lots of used mix are sitting in empty pots (G.inv.mix); planting reuses a free pot at no cost, and either the old
     mix (free, but its nutrients are spent, so feed sooner; living soil keeps most of its charge) or a fresh bag. */
  function invSync(G) {
    const inv = G.inv || (G.inv = { pot: {}, mix: {} }), np = {}, nm = {};
    for (const q of G.plants || []) { if (q.pot) np[q.pot] = (np[q.pot] || 0) + 1; if (q.medium) nm[q.medium] = (nm[q.medium] || 0) + 1; }
    for (const k in np) inv.pot[k] = Math.max(inv.pot[k] || 0, np[k]);
    for (const k in nm) inv.mix[k] = Math.max(inv.mix[k] || 0, nm[k]);
    return { inv, np, nm };
  }
  // what a planting costs with what you already own: { potFree, mixOld (used mix you could reuse), mixFree, potCost, mixCost }
  function kit(G, medium, potId, fresh) {
    const M = byId(EQUIPMENT.media, medium) || EQUIPMENT.media[0], P = M.kind === 'hydro' ? null : byId(EQUIPMENT.pots, potId);
    const { inv, np, nm } = invSync(G);
    const potFree = !P || (inv.pot[P.id] || 0) > (np[P.id] || 0), mixOld = (inv.mix[M.id] || 0) > (nm[M.id] || 0);
    const mixFree = mixOld && (!fresh || M.kind === 'hydro');
    return { M, P, potFree, mixOld, mixFree, potCost: P && !potFree ? P.cost : 0, mixCost: mixFree ? 0 : M.cost };
  }
  function plant(G, spId, medium, slot, potId, seed, o) {
    const S = species(spId), M = byId(EQUIPMENT.media, medium) || EQUIPMENT.media[0];
    const P = M.kind === 'hydro' ? null : byId(EQUIPMENT.pots, potId || (S.lifecycle === 'micro' ? 'microgreen_tray_10_20' : 'fabric_pot_5_gal_19_l')) || EQUIPMENT.pots[1];
    const K = kit(G, M.id, P && P.id, o && o.fresh);
    const cost = (window.BREED ? BREED.seedCost(G, S, seed) : S.seedCost) + K.mixCost + K.potCost;
    if (G.money < cost) return 'Not enough money';
    if (M.kind === 'hydro' && !cap(G).air_rz) log(G, 'Deep water culture without an air pump: roots will suffocate. Buy one in the shop.', 'warn');
    G.money -= cost; G.spent += cost;
    if (P && !K.potFree) G.inv.pot[P.id] = (G.inv.pot[P.id] || 0) + 1;
    if (!K.mixOld) G.inv.mix[M.id] = (G.inv.mix[M.id] || 0) + 1; // a fresh bag into an empty pot; a bag that replaces old mix leaves the count as it is
    const holdL = M.kind === 'hydro' ? M.res : P.L * M.whc;
    const water = holdL * 0.85;
    const startEc = M.charge;
    const fr = FORMULAS.grow;
    const p = {
      id: G.nextId++, sp: spId, medium, slot, ageH: 0, stage: 'seedling', stageH: 0,
      biomass: S.growth.startMass || 0.06, leaf: (S.growth.startMass || 0.06) * 0.55, yieldMass: 0, height: 4, baseH: 0, nodes: 1, nodeProg: 1,
      health: 100, mk: M.kind, potL: P ? P.L : M.res, tray: !!(P && P.tray), pot: P ? P.id : null, prune: 1, fx: {}, rz: { water, cap: holdL, n: startEc * water * fr.n, p: startEc * water * fr.p, k: startEc * water * fr.k, ca: startEc * water * fr.ca, ph: M.ph },
      st: { n: 1, p: 1, k: 1, ca: 1 }, stress: {}, wetH: 0, dryEvents: 0, rootRot: 0, mold: 0, pm: 0, tipburn: 0, ber: 0,
      train: { topped: 0, lst: false, scrog: false, defolH: -999, lollipop: false, pinched: 0, lastPinch: -999, suckerH: 0, runnerH: 0 },
      recoverH: 0, pollen: 0, setFail: 0, fruitSet: 0, ripe: 0, colas: 1, hermie: false,
      flowerHealth: 0, flowerHours: 0, lastFeed: { ec: M.kind === 'soil' ? 0 : 1.0, ph: M.kind === 'soil' ? 6.5 : 5.9, formula: 'grow' },
      ppfd: 0, dli: 0, dliAcc: 0, leafT: 22, vpd: 1, issues: [], harvests: 0, rev: 0
    };
    if (K.mixFree && M.kind !== 'hydro') { p.reusedMix = 1; const f = /^soil(_organic)?$/.test(M.id) ? 0.95 : 0.7; for (const k of ['n', 'p', 'k', 'ca']) p.rz[k] *= f; } // used mix is spent: feed sooner (living soil holds up)
    // every plant starts as a seed (or a clove, tuber or cutting) in the soil; only nursery stock (trees, suckers, rooted cuttings) arrives grown
    const raw = !S.start || (window.BREED && BREED.isRaw ? BREED.isRaw(G, S, seed) : seed === 'raw');
    if (raw) { sow(p, S); if (S.start && S.raw) { p.raw = S.raw.kind; p.juv = S.raw.add; } } else stock(p, S);
    if (window.PHENO) { PHENO.assign(p, S); if (p.ph.mut && p.ph.mut.length) p.mutHidden = true; }
    if (window.BREED) BREED.assign(G, p, S, seed); // regular seeds: male or female
    if (window.CAPS) CAPS.assign(G, p, S, seed); // saved chilli seed: genes from both parents
    if (window.CROSS) CROSS.assign(G, p, S, seed); // the same for every crop on the crossing engine
    G.plants.push(p);
    log(G, `Planted ${S.name} in ${P ? (K.potFree ? 'a reused ' : '') + P.name.toLowerCase() + ', ' : ''}${K.mixFree && M.kind !== 'hydro' ? 'reused ' : ''}${M.name.toLowerCase()} (slot ${slot + 1}).`);
    return p;
  }

  function sow(p, S) {
    const lk = S.look || {}, big = S.growth.startMass > 3;
    p.germ = 0; p.germH = 0; p.height = 0; p.natH = 0; p.baseH = 0; p.nodes = 0; p.nodeProg = 0.2;
    p.biomass = big ? 0.6 : 0.06; p.leaf = p.biomass * 0.55; // the seed's own reserve
    p.germDays = (lk.germ || 7) * (0.85 + Math.random() * 0.3);
  }
  // before it sprouts: the seed soaks up water and swells, the root breaks out, then the shoot pushes up through the soil
  function germHour(G, p, S) {
    p.germH++;
    const e = S.stages.seedling || S.stages.veg, T = G.room.t, wf = p.rz.water / p.rz.cap;
    const fT = clamp(1 - Math.pow((T - e.temp[1]) / Math.max(4, (T < e.temp[1] ? e.temp[1] - e.temp[0] : e.temp[2] - e.temp[1]) * 1.3), 2), 0, 1);
    const fW = p.mk === 'hydro' ? 1 : wf < 0.12 ? 0 : wf < 0.3 ? (wf - 0.12) / 0.18 : wf > 0.95 ? 0.6 : 1;
    p.germ = Math.min(1, p.germ + fT * fW / (p.germDays * 24));
    p.rz.water = Math.max(0, p.rz.water - (p.mk === 'hydro' ? 0.001 : 0.004 * wf) * (G.outdoor ? 1.6 : 1));
    if (p.germH > p.germDays * 24 * 4 && p.germ < 1) { p.health -= 0.25; if (p.health <= 0) { p.health = 0; log(G, `${S.name}: the seed rotted in the ground without sprouting. Seeds need warmth and moist (not soaked) soil.`, 'bad'); } }
    if (p.germ >= 1) { const gr = S.growth, stem = Math.max(0.01, p.biomass - p.leaf); p.baseH = gr.heightA * Math.pow(stem, gr.heightB); p.hLeft = 3.7 + p.baseH; p.hRate = p.hLeft / (24 * 8); p.ageH = 0; p.stageH = 0; p.height = 0.3; p.natH = 0.3; p.nodeProg = 0.5; tlEv(G, p, 'Sprouted', 'stage'); log(G, `${S.name} has sprouted${S.look && S.look.shoot ? ': a shoot is up' : ': the first seed leaves are breaking the soil'}.`, 'good'); }
  }
  // nursery stock: a grafted tree, sucker, crown or rooted cutting goes straight into veg with its own roots and leaves
  function stock(p, S) {
    const gr = S.growth, m = gr.startMass || 6; p.biomass = m; p.leaf = m * 0.55; p.stage = 'veg'; p.stageH = 0; p.stock = S.start;
    p.nodes = Math.min(gr.maxNodes || 20, Math.round(4 + Math.cbrt(m) * 1.6)); p.nodeProg = 0.3;
    p.baseH = gr.heightA * Math.pow(Math.max(0.01, m - p.leaf), gr.heightB); p.height = p.natH = p.baseH; p.recoverH = 48; // settling in after the move
  }
  const sprouting = p => p.germ != null && p.germ < 1;
  // finer stage for display: Seed, Sprouting, Seedling (cotyledons), Seedling, then the sim stages
  function growthStage(p) {
    if (sprouting(p)) return p.germ < 0.55 ? 'seed' : 'germ';
    if (p.stage === 'seedling' && p.germ != null && p.ageH < 72) return 'sprout';
    return p.stage;
  }

  function suppW(G) { let w = 0; for (const id in (G.supp || {})) if (G.supp[id]) { const x = byId(EQUIPMENT.supp, id); if (x) w += x.watts * (x.kind === 'under' ? (G.suppN && G.suppN[id]) || 1 : 1); } return w; }
  /* Pro VPD controller. v1.37: plants in one tent share one air, so the controller no longer chases only the selected pot
     (which ignored everyone else and jumped whenever you tapped another plant). It picks the humidity that keeps the most
     canopy inside its own VPD band, weighting each plant by its leaf area (flowering crops count a bit more), using each
     plant's real leaf temperature, and it won't push wet air onto flowering buds past their mould limit. G.set.vpdFocus
     'sel' still favours the selected plant (x4 weight) without abandoning the rest. The plan is kept on G.room.vplan. */
  function vpdPlan(G, on) {
    const R = G.room, T = R.t, sT = svp(T), focus = G.set.vpdFocus === 'sel' ? G.sel : null;
    const ps = G.plants.filter(p => p.health > 0 && !sprouting(p) && !p.dormant);
    if (!ps.length) return null;
    const L = ps.map(p => {
      const e = stageEnv(p), fl = p.stage === 'flower' || p.stage === 'fruit' || p.stage === 'stretch';
      const off = p.lit === on && p.leafT != null ? clamp(p.leafT - T, -3, 6) : on ? 0.5 : -0.3; // leaf temp vs air: warmer near the lamp
      const w = Math.sqrt(Math.max(0.05, p.leaf || 0.05)) * (fl ? 1.4 : 1) * (focus && p.id === focus ? 4 : 1);
      return { p, e, fl, sL: svp(T + off), w, mid: (e.vpd[0] + e.vpd[1]) / 2 };
    });
    let best = 60, bc = Infinity;
    for (let r = 35; r <= 85; r += 0.5) {
      let c = 0;
      for (const x of L) {
        const v = Math.max(0, x.sL - sT * r / 100), [v0, v1] = x.e.vpd, d = v < v0 ? v0 - v : v > v1 ? v - v1 : 0, [h0, h1] = x.e.rh;
        c += x.w * (d * d * 25 + (v - x.mid) ** 2);                              // in its band first, then as central as possible
        const rd = r < h0 ? h0 - r : r > h1 ? r - h1 : 0; c += x.w * (rd / 10) ** 2 * 0.5; // comfort band for the stage
        if (x.fl && r > h1) c += x.w * ((r - h1) / 5) ** 2 * 3;                   // wet air on buds and fruit = mould
      }
      if (c < bc - 1e-9) { bc = c; best = r; }
    }
    const rows = L.map(x => { const v = Math.max(0, x.sL - sT * best / 100), [v0, v1] = x.e.vpd; return { id: x.p.id, sp: x.p.sp, v, lo: v0, hi: v1, st: v < v0 - 0.02 ? 'wet' : v > v1 + 0.02 ? 'dry' : 'ok' }; });
    return { rh: Math.round(best), rows, n: rows.length, ok: rows.filter(r => r.st === 'ok').length, focus, hour: G.hour, on };
  }
  function rhTarget(G, on) {
    if (!G.C || G.C.ctrl < 2) return G.set.rh;
    const R = G.room; on = on == null ? !!R.on : on;
    if (window.MODES && MODES.hard()) return Math.round(clamp((svp(R.t - 1) - (G.set.vpd || 1)) / svp(R.t) * 100, 25, 92)); // Hardcore: the controller holds the VPD you dial in, it does not pick one
    let P = R.vplan;
    if (!P || P.hour !== G.hour || P.on !== on || P.focus !== (G.set.vpdFocus === 'sel' ? G.sel : null) || P.np !== G.plants.length) { P = vpdPlan(G, on); if (P) P.np = G.plants.length; R.vplan = P; }
    return P ? P.rh : G.set.rh;
  }
  /* ---------- room ---------- */
  function stepRoom(G) {
    syncCells(G);
    const C = cap(G), A = area(G); G.C = C;
    let lampW = 0, lampQ = 0, nOn = 0;
    G.cells.forEach((c, i) => { if (!cellOn(G, i)) return; const L = lightModel(c); nOn++; lampW += L.watts * c.dim / 100; lampQ += L.watts * c.dim / 100 * L.heat; });
    const on = nOn > 0, F = byId(EQUIPMENT.fans, G.fan.id);
    const R = G.room;
    const target = on ? G.set.day : G.set.night;
    const rhT = rhTarget(G, on);
    const gain = C.ctrl ? 0.3 : 0.22;
    let speed = G.fan.mode === 'auto'
      ? clamp((R.fan || 0.4) + (R.t - target) * gain * 0.35 + (R.rh > rhT ? (R.rh - rhT) * 0.012 : C.ctrl >= 2 && R.t < target + 0.3 ? (R.rh - rhT) * 0.005 : 0), C.ctrl ? 0.1 : 0.15, 1) // v1.37: a VPD controller also eases the fan off when the air is too dry and the temperature allows
      : G.fan.speed / 100;
    if (C.co2 && on && G.fan.mode === 'auto' && R.t < target + 2 && R.rh < rhT + 5) speed = Math.min(speed, 0.3);
    R.fan = speed;
    const flow = (F.cfm + ((tent(G).hv || {}).cfm || 0)) * 1.699 * speed * 0.72 + 5; // m³/h, carbon-filter losses + leaks
    const cond = 1206 * flow / 3600 + 6 * A + 1;     // W/K: ventilation + walls (scale with size)
    let Q = lampQ;
    Q += 25 * speed + C.air * 15 + (R.dehumOn ? C.dehumW : 0) + (on ? (C.uc + C.uv * 0.9 + C.fr * 0.9) * 0.0 + suppW(G) * 0.92 : 0) + (on && C.co2heat ? C.co2heat : 0);
    let Tss = AMB_T + Q / cond;
    let heatW = 0, acW = 0;
    if (C.heat && Tss < target - 0.3) { heatW = Math.min(C.heat, (target - Tss) * cond); Tss += heatW / cond; }
    if (C.ac && Tss > target + 0.3) { acW = Math.min(C.ac, (Tss - target) * cond); Tss -= acW / cond; }
    R.t += (Tss - R.t) * 0.65;

    // moisture: plant transpiration + pot evaporation computed last hour
    const transp = G.plants.reduce((s, p) => s + (p.transp || 0) + 2, 0);
    const ahAmb = satAH(AMB_T) * AMB_RH / 100;
    let ahSS = ahAmb + transp / flow;
    let humG = 0, dehG = 0;
    const ahSet = satAH(R.t) * rhT / 100;
    if (C.hum && ahSS < ahSet) { humG = Math.min(C.hum, (ahSet - ahSS) * flow); ahSS += humG / flow; }
    if (C.dehum && ahSS > ahSet) { dehG = Math.min(C.dehum, (ahSS - ahSet) * flow); ahSS -= dehG / flow; }
    R.dehumOn = dehG > C.dehum * 0.08;
    R.ah += (ahSS - R.ah) * 0.65;
    R.rh = clamp(R.ah / satAH(R.t) * 100, 15, 99);
    if (R.rh >= 99) R.ah = satAH(R.t) * 0.99;

    let co2 = AMB_CO2;
    if (on) co2 -= clamp(G.plants.reduce((s, p) => s + p.leaf, 0) * 0.6 / (flow / 50), 0, 120);
    if (C.co2 && on) { const seal = clamp((0.45 - speed) / 0.15, 0, 1) * Math.min(1, C.co2 / Math.max(0.5, A / 1.44)); co2 = co2 + (Math.min(G.set.co2, C.co2 < 0.5 ? 600 : 2000) - co2) * seal; }
    R.co2 = co2;
    R.on = on;
    R.heatW = heatW; R.acW = acW; R.humG = humG; R.dehG = dehG; R.rhT = rhT;
    // v1.37: say when the gear can't reach the humidity target (humidifier flat out, none owned, or dehumidifier maxed)
    R.rhShort = R.rh < rhT - 4 ? (C.hum ? (humG >= C.hum * 0.98 ? 'hum' : '') : 'nohum') : R.rh > rhT + 4 ? (C.dehum ? (dehG >= C.dehum * 0.98 ? 'dehum' : '') : 'nodehum') : '';

    const watts = lampW + (on ? suppW(G) : 0) + 8 + (F.cfm / 4) * speed ** 2.2 * (F.ec ? 0.6 : 1) + heatW + acW / C.acEff + (R.dehumOn ? C.dehumW : 0) + (humG ? 30 : 0) + C.air * 15 + (C.air_rz ? 5 : 0) + (C.chill ? 120 : 0);
    R.watts = watts;
    G.kwh += watts / 1000;
    G.money -= watts / 1000 * KWH;
    return on;
  }

  /* ---------- plant ---------- */
  function phAvail(p, x) {
    const S = species(p.sp), [lo0, hi0] = S.ph[p.mk], ph = p.rz.ph, hw = p.fx && p.fx.humic > 0 ? 0.15 : 0, lo = lo0 - hw, hi = hi0 + hw;
    let d = 0, sens = { n: 0.6, p: 1.1, k: 0.8, ca: 1.0 }[x];
    if (ph < lo) d = (lo - ph) * (x === 'ca' ? 1.7 : x === 'p' ? 1.2 : 1);
    if (ph > hi) d = (ph - hi) * (x === 'p' ? 1.5 : x === 'ca' ? 0.8 : 1);
    return clamp((1 - Math.max(0, d - 0.3) * 0.6 * sens) * (p.fx && p.fx.microbes > 0 && p.mk !== 'hydro' ? 1.08 : 1), 0.05, 1);
  }
  function rzEC(p) { const r = p.rz; return r.water > 0.05 ? (r.n + r.p + r.k + r.ca) / r.water : 9.9; }

  // degrees below zero a species survives without damage
  // difficulty: how hard damage hits, how fast plants bounce back, how many pests turn up
  const DIFF = { relaxed: { name: 'Relaxed', harm: 0.45, rec: 1.6, ceil: 0.6, pest: 0.6, desc: 'Plants forgive mistakes and recover fast. Good for learning.' }, real: { name: 'Real', harm: 1, rec: 1, ceil: 1, pest: 1, desc: 'Plants respond the way real ones do.' }, hard: { name: 'Harsh', harm: 1.5, rec: 0.7, ceil: 1.25, pest: 1.35, desc: 'Damage bites harder, recovery is slow and pests are bolder.' } };
  function frostHardy(S) {
    const id = S.id;
    if (/garlic|chive|kale|spinach|parsley|pea_|carrot|leek|onion|brassica|cabbage/.test(id)) return 5;
    if (/lettuce|strawberry|cilantro|mint|lemon_balm|chamomile|calendula|yarrow|lavender|feverfew|echinacea|thyme|sage|oregano|dill|blueberry|fig|hops|bloom_rose/.test(id)) return 3;
    if (/potato|cannabis|bean|beet/.test(id)) return 0.5;
    return 0;
  }
  /* ---------- plant timeline: daily snapshots + events, shown in Inspect ---------- */
  const STAGE_NAME = { seedling: 'Seedling', veg: 'Vegetative', stretch: 'Flower stretch', flower: 'Flowering', fruit: 'Fruiting', bolt: 'Bolting' };
  const TL_STRESS = { heat: 'Heat stress', cold: 'Cold stress', frost: 'Frost', light: 'Light bleaching', drought: 'Wilting (dry)', overwater: 'Overwatered', hypoxia: 'Roots short of air', rootrot: 'Root rot', salt: 'Nutrient burn', deficiency: 'Nutrient deficiency', mildew: 'Powdery mildew', pest: 'Pests', uv: 'UV stress' };
  function tlEv(G, p, txt, ty) { const e = p.tlE || (p.tlE = []); e.push([Math.floor(p.ageH / 24), txt, ty || 'act']); if (e.length > 120) e.shift(); }
  function tlHour(G, p) {
    const seen = p.tlS || (p.tlS = {});
    for (const k in p.stress) if (p.stress[k] > 0) { if (seen[k] == null || G.hour - seen[k] > 48) tlEv(G, p, TL_STRESS[k] || k, 'bad'); seen[k] = G.hour; }
    if (p.ageH % 24 === 0) { const t = p.tl || (p.tl = []); t.push([Math.floor(p.ageH / 24), Math.round(p.height), Math.round(p.health), Math.round(p.yieldMass || 0), p.stage]); if (t.length > 500) t.splice(0, t.length - 500); if (window.REEL) REEL.log(G, p); }
  }

  /* ---------- hardy perennials: outdoors they go dormant for winter and come back in spring ---------- */
  // [pattern, frost hardiness when dormant in °C below zero, 'herb' dies back to the roots / 'woody' keeps its frame]
  const PEREN = [[/^strawberry_dn/, 15, 'herb'], [/peppermint|spearmint|lemon_balm|oregano|chives/, 20, 'herb'], [/rosemary/, 7, 'woody'], [/thyme|sage|lavender/, 14, 'woody'],
    [/fig_chicago/, 20, 'woody'], [/fig_/, 9, 'woody'], [/blueberry|bloom_rose/, 25, 'woody'], [/echinacea|yarrow|feverfew/, 25, 'herb'], [/hops_/, 25, 'herb']];
  function perennial(S) { const m = PEREN.find(([re]) => re.test(S.id)); return m ? { hard: m[1], kind: m[2] } : null; }
  function dormancy(G, p, S, hours) { // returns true while the plant is resting
    const pe = G.outdoor && perennial(S); if (!pe) return false;
    p.tEma = p.tEma == null ? G.room.t : p.tEma + (G.room.t - p.tEma) / 120;
    if (p.rest && !p.dormant && ++p.restH > 24 * 150) { p.rest = false; } // frost-free climates: no winter, so it rests a while then grows on
    if (!p.dormant && p.ageH > 24 * 30 && p.tEma < 7 && hours < 11.5) {
      p.dormant = true; p.dormH = 0; p.leafPre = p.leaf; p.leaf *= pe.kind === 'woody' ? (/thyme|sage|rosemary|lavender/.test(S.id) ? 0.6 : 0.05) : 0.03;
      if (pe.kind === 'herb') { p.height *= 0.15; p.natH = p.height; p.baseH = p.height; delete p.train.hand; }
      const lost = p.yieldMass > 1; p.yieldMass = 0; p.ripe = 0; p.stage = 'veg'; p.stageH = 0; p.rest = false;
      tlEv(G, p, 'Went dormant for winter', 'stage');
      log(G, `${S.name} is going dormant: ${pe.kind === 'herb' ? 'the top dies back and the roots rest underground' : 'leaves drop and the frame rests'}. It can take about −${pe.hard} °C like this and will regrow in spring.${lost ? ' Unpicked crop was lost.' : ''}`, 'info');
    }
    if (!p.dormant) return false;
    p.dormH++;
    p.stress = {}; p.ppfd = 0;
    if (G.room.t < -pe.hard) { p.health -= (-pe.hard - G.room.t) * 0.4; p.stress = { frost: 1 }; }
    p.rz.water = Math.max(p.rz.water * 0.9995, 0);
    if (p.dormH > 24 * 30 && p.tEma > 9 && hours > 11) {
      p.dormant = false; p.leaf = Math.max(p.leaf, (p.leafPre || 1) * 0.3); p.recoverH = 48; p.harvests = 0; p.stage = 'veg'; p.stageH = 0; p.nodes = Math.max(3, Math.round(p.nodes * 0.5));
      tlEv(G, p, 'Woke up: spring growth', 'stage');
      log(G, `${S.name} is waking up: fresh shoots after winter. It crops again this season.`, 'good');
      return false;
    }
    return true;
  }

  /* ---------- permanent leaf damage ----------
   * Every 6 hours each 3 cm band of existing leaves records the worst damage it has had (nitrogen, magnesium, calcium,
   * potassium, phosphorus, feed burn, light bleach, heat). Fixing the cause stops new damage and the plant greens up,
   * but dead tissue never heals: those leaves keep their marks while new growth above comes in clean. */
  const SCARK = ['n', 'mg', 'ca', 'k', 'p', 'salt', 'light', 'heat'], SCARW = [0.55, 0.7, 1, 1, 1, 1, 1, 1]; // yellowing from N and Mg partly greens back; spots, scorch and bleach do not
  function scarTick(p, env, ec, ppfd, dist) {
    if (p.ageH % 6 !== 0 || p.height < 2 || !p.st) return;
    const ramp = (v, a, b) => clamp((a - v) / (a - b), 0, 1), st = p.st;
    const sn = ramp(st.n, 0.9, 0.5), sp = ramp(st.p, 0.9, 0.5), sk = ramp(st.k, 0.9, 0.5), sca = ramp(st.ca, 0.9, 0.5);
    const lim = env.ec[1] * 1.5 + 0.3, salt = p.rz && p.rz.water > 0.3 ? clamp((ec - env.ec[1] * 1.15) / (lim * 1.4 - env.ec[1] * 1.15), 0, 1) : 0;
    const light = clamp((ppfd / env.ppfd[2] - 0.9) / 0.5 + (dist < 10 && ppfd > 0 ? 0.8 : 0), 0, 1), heat = p.leafT != null ? clamp((p.leafT - (env.temp[2] - 1)) / 5, 0, 1) : 0;
    if (sn + sp + sk + sca + salt + light + heat < 0.16) return;
    const sc = p.scar || (p.scar = {}), nb = Math.min(80, Math.ceil(p.height / 3));
    for (let b = 0; b < nb; b++) {
      const f = clamp((b + 0.5) * 3 / p.height, 0, 1), lo = 1 - f;
      const v = [sn * clamp(lo * 1.4 + 0.1, 0, 1), sca * clamp(lo * 1.6 - 0.2, 0, 1), sca * clamp((f - 0.55) * 3, 0, 1), sk * clamp(lo * 1.5 - 0.1, 0, 1), sp * clamp(lo * 1.8 - 0.4, 0, 1), salt * 0.8, light * clamp((f - 0.7) * 3, 0, 1), heat * clamp((f - 0.55) * 3, 0, 1)];
      if (Math.max(...v) < 0.12) continue;
      const a = sc[b] || (sc[b] = [0, 0, 0, 0, 0, 0, 0, 0]);
      for (let i = 0; i < 8; i++) if (v[i] > a[i]) a[i] = Math.round(v[i] * 100) / 100;
    }
  }
  // the worst lasting mark on the leaves at this relative height, or null
  function scarAt(p, frac) {
    if (!p.scar) return null;
    const a = p.scar[Math.floor(clamp(frac, 0, 1) * Math.max(1.2, p.height) / 3)]; if (!a) return null;
    let bi = -1, bv = 0; for (let i = 0; i < 8; i++) { const v = a[i] * SCARW[i]; if (v > bv) { bv = v; bi = i; } }
    return bv < 0.14 ? null : { k: SCARK[bi], l: bv > 0.62 ? 3 : bv > 0.34 ? 2 : 1 };
  }
  function stepPlant(G, p, on, ppfd45) {
    const S = species(p.sp), env = stageEnv(p), R = G.room, cell = cellOf(G, p.slot) || newCell(null, 0), L = lightModel(cell) || { radiant: 0 };
    const gr = S.growth, C = G.C || cap(G), A = cellArea(G);
    if (p.health <= 0) return;
    if (sprouting(p)) { germHour(G, p, S); p.ppfd = 0; p.stress = {}; p.rev++; return; }
    p.ageH++; p.stageH++;
    if (dormancy(G, p, S, cell.hours || 12)) { tlHour(G, p); if (p.health <= 0) { tlEv(G, p, 'Died', 'bad'); log(G, `${S.name} died in the winter cold.`, 'bad'); } p.rev++; return; }
    const top = potH(p) + p.height;
    const out = !!G.outdoor;
    const nurs = !!G.nurs; // nursery shelf: the station sets each plant's light itself
    const dist = out || nurs ? 999 : Math.max(2, cell.height - 10 - top);
    p.dist = dist;
    const ppfd = out || nurs ? (p.ppfdOut || 0) : on ? ppfdAt(ppfd45, dist) : 0;
    p.ppfd = ppfd;
    p.dliAcc += ppfd * 0.0036;
    const leafT = nurs ? R.t + ppfd / 2000 * 1.5 - 0.3 : out ? R.t + ppfd / 2000 * 2.4 - (p.rz.water / p.rz.cap > 0.3 ? ppfd / 2000 * 1.2 : 0) - (p.leafCool || 0) - (on ? 0 : 0.6) : R.t + (on ? L.radiant * clamp(45 / Math.max(dist, 8), 0, 4) * 0.9 - 0.8 : -0.3);
    p.leafT = leafT;
    const vpd = Math.max(0, svp(leafT) - svp(R.t) * R.rh / 100);
    p.vpd = vpd;

    // response factors
    const [tmin, topt, tmax] = env.temp;
    const T = leafT;
    const w = (T < topt ? Math.max(topt - tmin, out ? 6 : 0) * 1.15 : Math.max(tmax - topt, out ? 6 : 0) * 1.15) * (out ? 1.6 : 1); // field plants keep growing across a wider band
    const fT = Math.exp(-(((T - topt) / w) ** 2));
    const [v0, v1] = env.vpd;
    const vd = vpd < v0 ? v0 - vpd : vpd > v1 ? vpd - v1 : 0;
    const fV = out ? clamp(1 - vd * 0.15, 0.8, 1) : clamp(1 - vd * 0.3, 0.6, 1); // field plants acclimate to swinging outdoor air
    const co2b = clamp((R.co2 - AMB_CO2) / 800, -0.1, 1);
    const fC = 1 + 0.3 * co2b;
    const wf = p.rz.water / p.rz.cap;
    const fW = p.mk === 'hydro' ? (wf > 0.15 ? 1 : wf / 0.15) : clamp((wf - 0.12) / 0.23, 0.05, 1);
    const nut = ['n', 'p', 'k', 'ca'];
    const fN = Math.pow(clamp(Math.min(...nut.map(x => p.st[x])), 0.05, 1), 0.7);
    const fH = 0.25 + 0.75 * p.health / 100;
    const recov = p.recoverH > 0 ? (p.recoverH--, 0.55) : 1;

    // training raises light capture during bloom (more tops in the sweet spot)
    let trainMul = 1;
    const blooming = p.stage === 'stretch' || p.stage === 'flower' || p.stage === 'fruit';
    if (blooming) trainMul = 1 + 0.07 * p.train.topped + (p.train.lst ? (p.train.lstK != null ? p.train.lstK : 0.1) : 0) + (p.train.supK || 0) + (p.train.trellis ? p.train.trellisK || 0.05 : 0) + (p.train.scrog ? 0.14 : 0) + (p.train.lollipop ? 0.05 : 0) + (p.train.supercrop ? 0.05 : 0) + (p.train.mainline ? 0.16 : 0) + (p.train.fim ? 0.08 : 0) + (p.train.hand ? p.train.hand.k || 0 : 0) + [-0.05, 0, 0.05, 0.02][p.prune == null ? 1 : p.prune] + (on ? Math.min(0.15, C.uc / A / 2400) * clamp(p.height / 60, 0, 1) : 0);
    if (S.id === 'tomato_cherry' && blooming && G.hour - p.train.suckerH > 24 * 9) trainMul *= 0.85;
    if (S.id === 'strawberry_dn' && p.ageH > 24 * 35 && G.hour - p.train.runnerH > 24 * 10) trainMul *= 0.85;

    const foot = Math.min(S.footprint * (p.tray ? 0.5 : 1), A);
    const rootCap = (p.mk === "hydro" ? 110 : 60) * potL(p);
    // a tiny root ball in a big, wet pot: roots sit in soggy mix and the start is slow. Small pots dry back faster.
    const rbr = p.biomass / rootCap, overPot = p.mk !== 'hydro' && !p.tray && !p.ground && rbr < 0.012 && p.rz.water / p.rz.cap > 0.55 ? 0.9 + 0.1 * rbr / 0.012 : 1;
    const fRoot = overPot / (1 + Math.pow(rbr, 2.5));
    const la = p.leaf * gr.sla * (1 + (out ? 0.6 : 0.12) * Math.exp(-p.biomass / 4) + 1.5 * Math.exp(-p.biomass / 1.5)); // young leaves are thin: seedlings spread more leaf per gram (v0.49: real seedlings grow 15-25% a day)
    const absA = foot * (1 - Math.exp(-0.85 * la / foot));
    // field canopies share sunlight through several leaf layers (plus diffuse skylight), so they saturate far later than a single leaf
    const isat = out ? gr.isat * (1 + Math.min(1.5, la / foot * 0.5)) : gr.isat;
    const eff = ppfd > 1 ? gr.lue * (isat / ppfd) * (1 - Math.exp(-ppfd / isat)) : 0;
    const gross = ppfd * 0.0036 * absA * eff * fT * fV * fC * fW * fN * fH * (p.fS || 1) * (G.outdoor ? p.compK || 1 : 1) * recov * trainMul * fRoot * (C.fr && on ? 1.04 : 1);
    const resp = 0.0003 * (p.leaf + 0.25 * (p.biomass - p.leaf)) * Math.pow(2, (R.t - 20) / 10);
    let net = gross - resp;
    if (window.__dbg && (window.__dbg.id === p.id || window.__dbg.id === 'any')) Object.assign(window.__dbg, { ppfd, la, absA, eff, fT, fV, fC, fW, fN, fH, fS: p.fS, recov, trainMul, fRoot, gross, resp, stage: p.stage });

    // allocation
    const fr = { leaf: 0.55, yield: 0 };
    if (p.stage === 'stretch') { fr.leaf = 0.4; fr.yield = 0.12; }
    if (p.stage === 'flower') {
      if (S.yield.part === 'flower') { const t = p.stageH / (S.photo.flowerDays * 24); fr.leaf = 0.12; fr.yield = S.yield.hi * clamp(0.5 + t, 0.5, 1.05); }
      else if (S.lifecycle === 'fruiting') { fr.leaf = 0.5; fr.yield = 0; }
      else { fr.leaf = 0.35; }
    }
    if (p.stage === 'fruit') { fr.leaf = 0.32; fr.yield = S.yield.hi * clamp(p.fruitSet, 0, 1); } // vines and bushes keep growing leaves while they crop
    if (p.stage === 'bolt') fr.leaf = 0.2;
    if (p.hermie) fr.yield *= 0.8;
    // vigour: how fast this individual races ahead of (or crawls behind) its siblings in the young stages.
    // It drives growth, new nodes and the first stretch of the sprout, so a slow pheno is visibly smaller in the 3D view
    const vg = window.PHENO && p.ph && (p.stage === 'seedling' || p.stage === 'veg') ? PHENO.hidden(p, S).vig || 1 : 1;
    if (net > 0 && vg !== 1) net *= Math.pow(vg, 1.6);
    p.biomass = Math.max(0.02, p.biomass + net);
    if (net > 0) { p.leaf += net * fr.leaf; p.yieldMass += net * fr.yield * (p.ph && p.ph.yieldMul || 1) * (p.ph && p.ph.mut && p.ph.mut.length && window.PHENO ? PHENO.mulOf(p, 'yieldMul') : 1); }
    else p.leaf = Math.max(0.01, p.leaf + net * 0.5);
    if (p.stage === 'flower' && S.yield.part === 'flower') p.leaf *= 1 - 0.0025 / 24 * (1 + (1 - p.st.n) * 6);
    if (S.lifecycle === 'head') p.yieldMass = p.biomass * S.yield.hi;
    if (S.lifecycle === 'leafy') p.yieldMass = p.leaf;

    // height and nodes
    const stem = Math.max(0.01, p.biomass - p.leaf - (S.yield.part === 'leaf' || S.yield.part === 'head' ? 0 : p.yieldMass));
    const base = gr.heightA * Math.pow(stem, gr.heightB);
    const dBase = Math.max(0, base - Math.max(p.baseH, p.baseHold || 0)); // after a cut-back the stem first regrows what was cut (hLeft), then height carries on
    p.baseH = base; if (p.baseHold && base >= p.baseHold) p.baseHold = 0;
    let coef = 1;
    if (p.stage === 'stretch') coef = (1 + (gr.stretch - 1) * 2.2) * (p.ph && p.ph.stretch || 1);
    if (p.stage === 'flower') coef = S.lifecycle === 'fruiting' ? 1 : 0.25;
    if (p.stage === 'bolt') coef = gr.stretch * 1.6;
    if (on && ppfd < env.ppfd[0]) coef *= 1 + 0.6 * (1 - ppfd / env.ppfd[0]); // shade avoidance
    // training spreads the plant sideways instead of up: track how tall it would have grown untrained (natH),
    // so the canopy keeps the plant's real size as width
    let tKeep = 1;
    if (p.train.lst) tKeep *= 0.85;
    if (p.train.scrog) tKeep *= 0.8;
    if (p.train.hand) tKeep = p.train.hand.keep * p.train.hand.r; // shaped by hand: how much of the growth still goes upward depends on the shape
    if (S.lifecycle === 'head') coef *= p.stage === 'bolt' ? 1 : 0.35;
    if (p.ph && p.ph.mut && p.ph.mut.length && window.PHENO) coef *= PHENO.mulOf(p, 'height');
    const gSize = window.PHENO && p.ph ? PHENO.hidden(p, S).size || 1 : 1;
    if (p.stage !== 'flower') coef *= gSize;
    if (p.stage === 'veg' && p.ph && p.ph.lean) coef *= p.ph.lean === 's' ? 1.2 : p.ph.lean === 'i' ? 0.84 : 1; // sativas shoot up, indicas stay squat
    if (p.natH == null) p.natH = p.height * (p.train.lst ? 1.5 : 1) * (p.train.scrog ? 1.4 : 1) / Math.pow(0.85, p.train.topped || 0);
    p.height += dBase * coef * tKeep; p.natH += dBase * coef;
    if (p.hLeft > 0) { const dh = Math.min(p.hLeft, p.hRate * fT * fH * vg); p.height += dh; p.natH += dh; p.hLeft -= dh; } // a new sprout stretches up over its first week
    if (p.stage !== 'flower' || S.lifecycle === 'fruiting') {
      p.nodeProg += fT * fH * vg * (on ? clamp(ppfd / env.ppfd[0], 0, 1) : G.outdoor ? 0.85 : 0) / gr.internodeHours * 1.4; // outdoors new nodes keep forming through the warm night (thermal time), so garden plants aren't leggy
      p.nodes = Math.min(Math.round(gr.maxNodes * gSize), Math.floor(p.nodeProg));
    }

    // water and nutrient uptake
    const cover = foot * (1 - Math.exp(-0.6 * la / foot)); // canopy transpires per ground area it covers, not per leaf layer
    const transp = cover * (on ? 330 : 30) * clamp(vpd, 0.1, 3) * clamp(fW * 1.2, 0.1, 1);
    p.transp = transp;
    const evap = p.mk === 'hydro' ? 0.002 : 0.003 * wf;
    const prevW = p.rz.water;
    p.rz.water = Math.max(0, p.rz.water - transp / 1000 - evap);
    const sumN = env.npk.n + env.npk.p + env.npk.k + env.npk.ca;
    for (const x of nut) {
      const dem = Math.max(0, net) * env.npk[x] * 0.1;
      const conc = p.rz.water > 0.05 ? p.rz[x] / p.rz.water : 0;
      const need = env.ec[0] * env.npk[x] / sumN * 0.7;
      const avail = clamp(conc / need, 0, 1) * phAvail(p, x) * (fW > 0.2 ? 1 : 0.3);
      const pa = phAvail(p, x);
      const up = Math.min(p.rz[x] * 0.3, Math.max(dem * avail * 1.05, transp / 1000 * conc * 0.8 * pa));
      p.rz[x] -= up;
      if (dem > 1e-4) p.st[x] += (clamp(up / dem, 0, 1.2) - p.st[x]) * 0.025;
      else if (on) p.st[x] += (clamp(avail, 0, 1.1) - p.st[x]) * 0.004;
    }
    // living soil mineralises nutrients for the first weeks
    if (p.mk === 'soil' && p.ageH < 24 * 70) { const m = 0.0055 * (1 - p.ageH / (24 * 70)); p.rz.n += m * 0.4; p.rz.p += m * 0.15; p.rz.k += m * 0.3; p.rz.ca += m * 0.15; }
    // pH drift
    const drift = p.mk === 'soil' ? (6.5 - p.rz.ph) * 0.004 : p.mk === 'coco' ? 0.0008 : 0.0045 * (net > 0 ? 1 : 0.2);
    p.rz.ph = clamp(p.rz.ph + drift, 3.5, 8.5);

    // drip irrigation
    if (C.drip && (p.mk === 'hydro' ? wf < 0.7 : wf < 0.42)) water(G, p, p.lastFeed, true);

    // ---------- stresses ----------
    const s = {};
    const ec = rzEC(p);
    if (T > tmax + 1 + (out ? 2 : 0)) s.heat = (T - tmax - 1 - (out ? 2 : 0)) / 6;
    if (T < tmin - (out ? 6 : 2)) s.cold = (tmin - (out ? 6 : 2) - T) / (out ? 10 : 5); // outdoor plants ride out cool nights
    const hardy = frostHardy(S); // greens, peas, alliums and strawberries ride out light frost
    if (T < -hardy) s.frost = 1.5 + (-hardy - T) * 0.6;
    if (p.pestDmg > 0.02) s.pest = p.pestDmg;
    const dmg = env.ppfd[2] * (1 + 0.3 * Math.max(0, co2b)) * (out ? 1.35 + 0.65 * Math.min(1, (p.sunH || 0) / 336) : 1); // sun-grown leaves harden off over about two weeks
    if (ppfd > dmg) s.light = Math.min(1, (ppfd / dmg - 1) * 2);
    if (on && dist < 8) s.light = (s.light || 0) + 1.2;
    if (p.mk !== 'hydro') {
      if (wf < 0.12) s.drought = 1.4; else if (wf < 0.22) s.drought = 0.35;
      if (prevW / p.rz.cap >= 0.22 && wf < 0.22) p.dryEvents++;
      if (p.mk === 'soil' && !C.soilsafe) {
        p.wetH = wf > (out ? (/fabric|air/.test(p.pot || '') ? 2 : 0.97) : 0.85) ? p.wetH + 1 : Math.max(0, p.wetH - 2);
        if (p.wetH > 60) s.overwater = clamp((p.wetH - 60) / 80, 0, 0.45);
      }
    } else {
      if (!C.air_rz) s.hypoxia = 0.6;
      if (wf < 0.1) s.drought = 1.4;
      const wt = C.chill ? 19 : R.t; p.rootRot = clamp(p.rootRot + (wt > 24 ? (wt - 24) * 0.006 / (p.fx.enzyme > 0 || p.fx.microbes > 0 ? 2 : 1) : -0.01) + (C.air_rz ? -0.004 * C.air_rz : 0.01), 0, 3);
      if (p.rootRot > 1) s.rootrot = (p.rootRot - 1) * 0.5;
    }
    if (ec > env.ec[1] * 1.5 + 0.3 && p.rz.water > 0.3) s.salt = clamp((ec / (env.ec[1] * 1.5 + 0.3) - 1) * 1.5, 0, 1.2);
    const defic = nut.filter(x => p.st[x] < 0.6);
    if (defic.length) s.deficiency = defic.reduce((a, x) => a + (0.6 - p.st[x]), 0) * 0.3;

    // disease and disorders
    const air = 1 / (1 + C.air * 1.4);
    const pruneMold = [1.3, 1, 0.8, 0.65][p.prune == null ? 1 : p.prune];
    const defol = (G.hour - p.train.defolH < 24 * 14 ? 0.7 : 1) * (p.train.trellis ? 0.8 : 1);
    if ((p.stage === 'flower' || p.stage === 'fruit') && S.risks.botrytis) {
      const dense = clamp(p.yieldMass / 40, 0.2, 1.5);
      p.mold += R.rh > 60 ? (R.rh - 60) / 100 * S.risks.botrytis * dense * air * defol * pruneMold * 0.6 * (window.PHENO ? PHENO.hidden(p, S).mould : 1) : -0.02;
      p.mold = Math.max(0, p.mold);
      if (p.mold > 3) { p.yieldMass *= 0.82; p.mold = 0.2; log(G, `${S.name}: grey mould (Botrytis) in the ${S.yield.part === 'flower' ? 'colas' : 'fruit'}. Lost about 18% of the crop. Drop RH below 55% and add airflow.`, 'bad'); }
    }
    if (S.risks.mildew) {
      const swing = R.rh > 62 && !on ? 1 : 0;
      p.pm = clamp(p.pm + (swing ? 0.012 * S.risks.mildew * air * clamp(la / 0.3, 0.3, 1.5) : -0.004), 0, 3);
      if (p.pm > 1.5) s.mildew = (p.pm - 1.5) * 0.15;
    }
    { const aD = C.air / Math.max(1, Math.sqrt(area(G) / 1.44)); if (!G.outdoor && aD > 2.4 && (p.stage === "seedling" || p.height < 12)) s.windburn = (aD - 2.4) * 0.3; } // a strong fan right on a seedling
    if (S.risks.tipburn && net > 0) {
      const t = (p.st.ca < 0.9 ? 1 : 0) + (R.rh > 78 ? 0.6 : 0) + (C.air ? 0 : 0.4) + (R.t > 24 ? 0.4 : 0);
      p.tipburn = clamp(p.tipburn + (t > 0.9 ? 0.004 * t : -0.001), 0, 1);
    }
    if (S.risks.ber && p.stage === 'fruit') {
      const t = (p.st.ca < 0.8 ? 1 : 0) + clamp(p.dryEvents / 8, 0, 1);
      p.ber = clamp(p.ber + 0.0015 * t * S.risks.ber, 0, 0.6);
    }
    p.stress = s;
    // growing history: how this plant has actually been treated. plant3d reads it to shape buds, fruit and leaves.
    const hx = p.hx || (p.hx = { n: 0, lit: 0, rel: 0, hot: 0, hiL: 0, cold: 0, rh: 0, swing: 0, lw: wf, ema: 1, vhot: 0, vn: 0, uv: 0 });
    const rel = on ? ppfd / Math.max(50, env.ppfd[1]) : 0;
    if (on) hx.ema = hx.ema * 0.996 + clamp(rel, 0, 2) * 0.004;
    if (p.stage === 'flower' || p.stage === 'fruit') {
      const late = S.photo && S.photo.flowerDays ? clamp(p.stageH / (S.photo.flowerDays * 24) - 0.4, 0, 1) : 0.5;
      hx.n++; if (on) { hx.lit++; hx.rel += clamp(rel, 0, 1.8); }
      hx.hot += Math.max(0, T - topt - 3) / 4 * (0.5 + late * 1.5);
      if (on && ppfd > env.ppfd[2] * 0.92 * (1 + 0.3 * Math.max(0, co2b))) hx.hiL += 0.5 + late;
      if (!on && T < topt - 5) hx.cold += (topt - 5 - T) / 4;
      if (R.rh > 62) hx.rh++;
      hx.swing += Math.abs(wf - hx.lw);
      if (C.uvb && on) hx.uv++;
    } else { hx.vn++; if (T > tmax) hx.vhot++; }
    hx.lw = wf;
    const total = Object.values(s).reduce((a, b) => a + b, 0);
    for (const k in p.fx) if (p.fx[k] > 0) p.fx[k]--;
    if (C.uvb && on && (p.stage === 'flower')) { p.uv = (p.uv || 0) + 1; if (cell.hours > 0 && p.uv > 24 * 25) s.uv = 0.05; }
    else if (C.uv && on && p.stage === 'flower') p.uv = (p.uv || 0) + 0.5;
    // Real plants slow down long before they die. Mild stress (a cool night, some pests, a deficiency, heat) cuts
    // growth and holds the plant's condition down; only severe or lethal stress (frost, drowning, drying out,
    // root rot, extreme heat or cold, a heavy infestation) actually damages it.
    const LETHAL = { frost: 1, rootrot: 1, hypoxia: 1, overwater: 1 };
    let mild = 0, harm = 0;
    for (const k in s) { const v = s[k]; if (LETHAL[k] || (k === 'drought' && v >= 1)) harm += v; else { mild += Math.min(v, 1); harm += Math.max(0, v - 1) * 0.8; } }
    const sil = p.fx.silica > 0 ? 0.8 : 1;
    harm *= sil; mild *= sil;
    p.fS = 1 / (1 + mild * 1.1); // growth multiplier next hour
    const DF = DIFF[(G.opt && G.opt.diff) || 'real'] || DIFF.real;
    const ceil = clamp(100 - mild * 55 * DF.ceil, 35, 100);
    if (harm > 0.02) p.health = Math.max(0, p.health - harm * 0.55 * DF.harm);
    else if (p.health > ceil) p.health = Math.max(ceil, p.health - 0.12);
    else p.health = Math.min(ceil, p.health + 0.18 * DF.rec * (p.fx.kelp > 0 ? 1.6 : 1));
    if (blooming) { p.flowerHealth += p.health; p.flowerHours++; }
    if (!p.flopped && !p.train.staked && !C.stake && !p.train.scrog && p.stage === 'flower' && p.yieldMass > 70 * Math.max(1, p.colas / 2)) { p.flopped = true; p.yieldMass *= 0.94; p.health -= 4; log(G, `${S.name}: heavy colas flopped over and some stems kinked. Stake them or use yo-yos. Lost about 6%.`, 'warn'); }
    tlHour(G, p);
    if (p.health <= 0) { tlEv(G, p, 'Died', 'bad'); }
    if (p.health <= 0) log(G, `${S.name} in slot ${p.slot + 1} has died. Check its last issues in the plant panel.`, 'bad');

    if (p.ageH % 24 === 0 && window.PHENO) { const m = PHENO.daily(G, p, S); if (m) log(G, m, 'info'); }
    scarTick(p, env, ec, ppfd, dist);
    stageMachine(G, p, S);
    if (G.hour % 24 === 0) { p.dli = p.dliAcc; p.dliAcc = 0; }
    p.rev++;
  }

  function stageMachine(G, p, S) {
    const env = S.stages, days = p.stageH / 24, age = p.ageH / 24, hours = (cellOf(G, p.slot) || { hours: 0 }).hours;
    const go = (st, msg) => { p.stage = st; p.stageH = 0; if (st === 'flower' && handShaped(p)) handMeasure(p); tlEv(G, p, 'Stage: ' + (window.BLOOM && BLOOM.stage(S, st) || STAGE_NAME[st] || st), 'stage'); if (msg) log(G, msg); };
    if (p.stage === 'seedling' && days >= (env.seedling.days || 14)) return go('veg', `${S.name} is in vegetative growth.`);
    if (S.lifecycle === 'shortday') {
      if (p.stage === 'veg' && !p.rest && hours <= S.photo.critical && days >= S.photo.minVegDays) return go('stretch', `${S.name} sensed long nights and started the flowering stretch.`);
      if ((p.stage === 'stretch' || p.stage === 'flower') && hours >= S.photo.revegAbove) {
        p.health -= 6; if (Math.random() < 0.3) p.hermie = true;
        return go('veg', `${S.name} re-vegged: the light period went back above ${S.photo.revegAbove} h. Flowering reset${p.hermie ? ', and stress made it throw male flowers' : ''}.`);
      }
      if (p.stage === 'stretch' && days >= S.photo.stretchDays) return go('flower', `${S.name} set its buds; bulking phase.`);
    }
    if (S.lifecycle === 'auto') {
      if (p.stage === 'veg' && age >= S.photo.flowerAtDay) return go('stretch', `${S.name} switched to flowering on its own clock (day ${Math.floor(age)}).`);
      if (p.stage === 'stretch' && days >= S.photo.stretchDays) return go('flower', `${S.name} is bulking its buds.`);
    }
    if (S.lifecycle === 'fruiting') {
      const pol = S.photo.pollination || 'buzz';
      const ready = S.photo.flowerAtDay ? age >= S.photo.flowerAtDay + (p.juv || 0) : p.nodes >= S.photo.flowerAtNodes;
      if (p.stage === 'veg' && ready && !p.rest) { p.pollen = pol === 'none' ? 1 : 0; p.setFail = 0; return go('flower', S.bloom ? `${S.name} is setting buds.` : `${S.name} is flowering.${pol === 'insect' ? ' Indoors there are no pollinators: hand-pollinate.' : pol === 'wind' ? ' The tassel sheds pollen onto the silks: it needs moving air, or a shake.' : pol === 'buzz' ? ' It needs vibration to pollinate: a fan or a shake.' : ''}`); }
      if (p.stage === 'flower') {
        const fan = (G.C || cap(G)).air > 0;
        const sx = window.BREED && BREED.fruitKind(BREED.kind(S)) ? p.sex : null; // separate-sex fruit trees
        if (sx === 'm') { p.pollen = 0; if (days >= S.photo.setDays) { p.stageH = 0; if (!p.maleNote) { p.maleNote = 1; log(G, `${S.name} is a male tree: it keeps flowering but sets no fruit.`, 'warn'); } } return; }
        p.pollen = clamp(p.pollen + (pol === 'none' ? 1 : pol === 'self' ? 0.02 : pol === 'buzz' || pol === 'wind' ? (fan ? 0.006 : 0.0012) : 0.0005) * (sx === 'f' ? 0.25 : 1), 0, 1); // a female needs pollen from another tree (or a brush)
        const fe = S.stages.flower || S.stages.veg;
        const night = !G.room.on, hot = G.room.t > fe.temp[2] + 2, cold = night && G.room.t < fe.temp[0] - 4;
        if (hot || cold) p.setFail++;
        if (days >= S.photo.setDays) {
          p.fruitSet = clamp(p.pollen, 0, 1) * clamp(1 - p.setFail / (S.photo.setDays * 24) * 1.6, 0, 1);
          if (S.bloom) return go('fruit', p.fruitSet < 0.5 ? `${S.name}: temperatures went outside what it tolerates, and many buds dropped.` : `${S.name}: the first buds are opening.`);
          return go('fruit', `${S.name}: ${Math.round(p.fruitSet * 100)}% of flowers set fruit.${p.fruitSet < 0.5 ? (p.setFail > 24 ? ' Poor set: temperatures went outside what the flowers tolerate.' : ' Poor set: pollinate by hand.') : ''}`);
        }
      }
      if (p.stage === 'fruit') p.ripe = clamp(days / (S.photo.ripenDays * ((p.ph && ((p.ph.pod && p.ph.pod.days) || (p.ph.fx && p.ph.fx.days))) || 1)), 0, 1.3);
    }
    if (S.lifecycle === 'leafy') {
      if (p.stage === 'veg' && hours >= S.photo.boltAboveHours && age >= S.photo.boltAge && G.hour - p.train.lastPinch > 24 * 7) return go('flower', `${S.name} is bolting: flower spikes forming. Leaves will turn bitter; pinch the spikes off.`);
    }
    if (S.lifecycle === 'head') {
      // bolting builds up over weeks of heat (hotter = faster), and young plants resist it
      const over = G.room.t - S.photo.boltTemp;
      p.heatH = Math.max(0, (p.heatH || 0) + (over > 0 ? 0.5 + over * 0.12 : -0.4) * (age < 14 ? 0.3 : 1) * (p.sex === 'm' ? 1.6 : p.sex === 'f' ? 0.85 : 1)); // male spinach bolts first
      if (p.stage === 'veg' && (p.heatH > 24 * 14 || (hours >= S.photo.boltAboveHours && age > 30 && p.heatH > 24 * 5))) return go('bolt', `${S.name} has bolted: the head is stretching into a seed stalk. Harvest now; it only gets more bitter.`);
    }
  }

  /* ---------- player actions ---------- */
  function water(G, p, recipe, auto) {
    const r = p.rz, M = { buffer: { soil: 0.7, coco: 0.25, hydro: 0.05 }[p.mk] }, f = recipe.mix || FORMULAS[recipe.formula] || FORMULAS.grow;
    const ec = recipe.ec, ph = recipe.ph;
    const c = { n: ec * f.n, p: ec * f.p, k: ec * f.k, ca: ec * f.ca };
    if (recipe.fx) for (const k of recipe.fx) p.fx[k] = 96;
    if (p.mk === 'hydro') {
      if (recipe.change || r.water < 0.2) { for (const x in c) r[x] = c[x] * r.cap; r.water = r.cap; r.ph = ph; }
      else { const add = r.cap - r.water; for (const x in c) r[x] += c[x] * add; r.ph = (r.ph * r.water + ph * add) / r.cap; r.water = r.cap; }
    } else {
      if (recipe.light) { // a small top-up dose: no runoff, so food goes in without drowning wet roots
        const V = Math.max(0.05, Math.min(r.cap * 0.25, r.cap - r.water));
        for (const x in c) r[x] += V * c[x];
        r.ph += ((r.ph * r.water + ph * V) / (r.water + V) - r.ph) * (1 - M.buffer);
        r.water = Math.min(r.cap, r.water + V); p.lastLitres = V;
        if (recipe.cost && G) { const cc = recipe.cost * V; G.money -= cc; G.nutSpend = (G.nutSpend || 0) + cc; }
        if (!auto) log(G, `${species(p.sp).name}: light feed, ${V.toFixed(1)} L at EC ${ec.toFixed(1)}.`);
        return;
      }
      const V = r.cap * (recipe.flush ? 3 : 1.25) - (recipe.flush ? 0 : r.water * 0.5);
      p.lastLitres = V;
      const tot = r.water + V, keep = Math.min(1, r.cap / tot);
      for (const x in c) r[x] = (r[x] + V * c[x]) * keep;
      const phMix = (r.ph * r.water + ph * V) / tot;
      r.ph = r.ph + (phMix - r.ph) * (1 - M.buffer);
      r.water = r.cap;
    }
    if (!recipe.flush && !recipe.change) p.lastFeed = Object.assign({}, recipe, { flush: false, change: false });
    if (recipe.cost && G) { const litres = p.mk === 'hydro' ? r.cap : (p.lastLitres || r.cap); const c = recipe.cost * litres; G.money -= c; G.nutSpend = (G.nutSpend || 0) + c; }
    if (!auto) log(G, `${species(p.sp).name}: ${recipe.flush ? 'flushed with plain water' : p.mk === 'hydro' ? (recipe.change ? 'reservoir changed' : 'reservoir topped up') : ec > 0 ? 'fed' : 'watered'}${ec > 0 && !recipe.flush ? ` at EC ${ec.toFixed(1)}` : ''}, pH ${ph.toFixed(1)}.`);
  }

  // more ways to train the plants growers really train: peppers and tomatoes get lollipopping and LST, vines climb a trellis
  (function moreTraining() {
    const add = (S, ks) => { S.training = S.training || []; for (const k of ks) if (!S.training.includes(k)) S.training.push(k); };
    for (const S of (window.PLANTS || [])) {
      const id = S.id, tr = S.training || [];
      if (S.category === 'Peppers') add(S, ['lollipop', 'scrog']);
      else if (S.category === 'Tomatoes' && tr.includes('top')) add(S, ['lst', 'lollipop', 'trellis']);
      else if (S.category === 'Tomatoes' && !/dwarf/.test(id)) add(S, ['lollipop']);
      else if (/^eggplant_/.test(id)) add(S, ['lst', 'lollipop']);
      if (/^(cucumber_|melon_|bean_|pea_)|passionfruit|dragon_fruit|vanilla/.test(id)) add(S, ['trellis']);
      if (S.category === 'Cannabis' && S.lifecycle === 'auto') add(S, ['lollipop', 'scrog']);
    }
  })();
  const TRAIN = {
    top:      { label: 'Top', desc: 'Cut the main tip above the 4th–5th node. Two main colas, shorter plant, 3 days of recovery.', ok: p => p.stage === 'veg' && p.nodes >= 5 && p.train.topped < 2 },
    lst:      { label: 'Low-stress train', desc: 'Tie branches outward and down. Flatter canopy, more tops in the light.', ok: p => (p.stage === 'veg' || p.stage === 'stretch') && !p.train.lst && p.nodes >= 4 },
    scrog:    { label: 'SCROG net', desc: 'Weave branches through a net for an even canopy. Needs the trellis net.', ok: (p, G) => (cap(G).net || hasKit(G, 'sup', ['trellis'])) && (p.stage === 'veg' || p.stage === 'stretch') && !p.train.scrog },
    defoliate:{ label: 'Defoliate', desc: 'Strip big fan leaves that shade bud sites. Better airflow; one day of stress.', ok: (p, G) => p.leaf > 2 && G.hour - p.train.defolH > 24 * 10 },
    fim:      { label: 'FIM', desc: '"F*** I missed": pinch about 80% of the newest tip. Often gives 3–4 new tops instead of 2, with less stress than topping.', ok: p => p.stage === 'veg' && p.nodes >= 4 && !p.train.fim },
    mainline: { label: 'Mainline / manifold', desc: 'Top to the 3rd node, strip below, then top again symmetrically: 8 even colas from one hub. Needs a long veg and a week of recovery.', ok: p => p.stage === 'veg' && p.nodes >= 6 && !p.train.mainline && p.train.topped === 0 },
    supercrop:{ label: 'Supercrop (bend)', desc: 'Pinch and bend tall stems 90° so the inner tissue gives. The knuckle heals thicker and the top drops back into the light. Needs plant ties.', ok: (p, G) => (cap(G).ties || Object.keys(tkit(G).tie).length) && (p.stage === 'veg' || p.stage === 'stretch') && G.hour - (p.train.superH || -999) > 24 * 5 },
    stake:    { label: 'Stake / yo-yo', desc: 'Support heavy colas or fruit so branches don\'t flop. Needs stakes or yo-yos.', ok: (p, G) => (cap(G).stake || Object.keys(tkit(G).sup).length) && !p.train.staked },
    lollipop: { label: 'Lollipop', desc: 'Remove weak lower growth that never gets light, so energy goes to the tops.', ok: p => (p.stage === 'veg' || p.stage === 'stretch' || (p.stage === 'flower' && p.stageH < 24 * 7)) && !p.train.lollipop && p.nodes >= 6 },
    sucker:   { label: 'Prune suckers', desc: 'Remove side shoots from leaf axils. Keeps a tomato to 1–2 stems with bigger fruit. Repeat weekly.', ok: (p, G) => p.stage !== 'seedling' && G.hour - p.train.suckerH > 24 * 3 },
    pollinate:{ label: 'Pollinate', desc: 'Shake trusses or buzz flowers to release pollen.', ok: p => p.stage === 'flower' },
    pinch:    { label: 'Pinch top', desc: 'Pinch above a leaf pair. Doubles the tips and delays flowering.', ok: p => p.stage !== 'seedling' && p.nodes >= 6 },
    deflower: { label: 'Remove flower spikes', desc: 'Pinch off flower spikes to push the plant back to leafy growth.', ok: p => p.stage === 'flower' },
    trellis:  { label: 'Train up a trellis', desc: 'Clip the vine to a net, strings or a frame as it climbs. Needs a trellis net, a climbing frame or trellis clips.', ok: (p, G) => p.stage !== 'seedling' && !p.train.trellis && (cap(G).net || hasKit(G, 'sup', ['trellis', 'frame']) || hasKit(G, 'tie', ['clips'])) },
    runners:  { label: 'Cut runners', desc: 'Snip runners so the crown puts energy into fruit.', ok: (p, G) => p.ageH > 24 * 20 && G.hour - p.train.runnerH > 24 * 3 }
  };

  /* ---------- the training kit: the tools you own change how each technique turns out ---------- */
  // cut: recovery multiplier on soft and woody stems. tie: extra tops in the light (yield in bloom), height kept, side risks. sup: what it holds up.
  const KIT = {
    cut: { none: { n: 'Fingers or kitchen scissors', soft: 1.3, wood: 1.6, tear: 0.15 }, snips: { n: 'Precision snips', soft: 0.75, wood: 1.15 }, secateurs: { n: 'Bypass secateurs', soft: 0.85, wood: 0.7 }, loppers: { n: 'Bypass loppers', soft: 1.25, wood: 0.6 }, saw: { n: 'Pruning saw', soft: 1.4, wood: 0.65 } },
    tie: { none: { n: 'Garden string', tops: 0.04, h: 0.94, snap: 0.15 }, ties: { n: 'Soft ties and LST clips', tops: 0.1, h: 0.88 }, velcro: { n: 'Velcro plant tape', tops: 0.1, h: 0.9, gentle: 1 }, twist: { n: 'Soft rubber twist ties', tops: 0.12, h: 0.87, heal: 0.6 }, clips: { n: 'Trellis clips', tops: 0.06, h: 0.91 }, pegs: { n: 'Pot-rim LST hooks', tops: 0.15, h: 0.82, pots: 1 }, wire: { n: 'Plant wire', tops: 0.12, h: 0.86, bite: 0.3 } },
    sup: { none: { n: 'No support' }, stake: { n: 'Stake' }, yoyo: { n: 'Yo-yo hangers', bloom: 0.05 }, cage: { n: 'Tomato cage', fruit: 0.05 }, spiral: { n: 'Spiral stake', fruit: 0.02 }, trellis: { n: 'Trellis net', vine: 0.08 }, frame: { n: 'Climbing frame', vine: 0.06 } }
  };
  const KIT_ORDER = { cut: ['snips', 'secateurs', 'loppers', 'saw'], tie: ['pegs', 'twist', 'ties', 'velcro', 'wire', 'clips'], sup: ['yoyo', 'cage', 'trellis', 'frame', 'spiral', 'stake'] };
  const TENT_KIT = { shears: ['cut', 'snips'], ties: ['tie', 'ties'], lstpegs: ['tie', 'pegs'], plantwire: ['tie', 'wire'], twistties: ['tie', 'twist'], yoyo: ['sup', 'yoyo'], stakes: ['sup', 'stake'], tcage: ['sup', 'cage'], net: ['sup', 'trellis'] };
  // hand tools go wherever you go: the tent's and the garden's both count
  function tkit(G) {
    const M = G.main || G, out = { cut: {}, tie: {}, sup: {} };
    for (const id in (M.gear || {})) { const m = TENT_KIT[id]; if (m) out[m[0]][m[1]] = byId(EQUIPMENT.gear, id).name; }
    const gi = (M.garden && M.garden.items) || {};
    if (window.GARDEN) for (const x of GARDEN.ITEMS) if (x.kit && gi[x.id] > 0) for (const k in x.kit) if (!out[k][x.kit[k]]) out[k][x.kit[k]] = x.name;
    return out;
  }
  const woody = S => S.category === 'Fruit & trees' || /^(tree_|leaf_shrub_)/.test(S.id) || !!perennial(S) && !/herb|basil|mint|thyme|oregano/.test(S.id);
  const KIT_USE = { top: 'cut', fim: 'cut', mainline: 'cut', lollipop: 'cut', defoliate: 'cut', sucker: 'cut', deflower: 'cut', runners: 'cut', pinch: 'cut', lst: 'tie', supercrop: 'tie', stake: 'sup', trellis: 'sup' };
  // the tool a technique will use: your pick if you own it, else the best you own
  function toolFor(G, p, act) {
    const slot = KIT_USE[act]; if (!slot) return null;
    const K = tkit(G)[slot], M = G.main || G, pick = (M.kitPick || {})[slot];
    let id = pick && K[pick] ? pick : KIT_ORDER[slot].find(k => K[k]) || 'none';
    if (slot === 'tie' && id === 'pegs' && p.ground) id = KIT_ORDER.tie.find(k => K[k] && k !== 'pegs') || 'none';
    if (act === 'trellis' && !['trellis', 'frame'].includes(id)) id = K.trellis ? 'trellis' : K.frame ? 'frame' : 'clips';
    return { slot, id, name: id === 'none' ? KIT[slot].none.n : K[id] || (KIT[slot][id] || {}).n, d: KIT[slot][id] || KIT[slot].none, own: K };
  }
  // what a technique will do with that tool, in plain words (the Train sheet shows this before you commit)
  function trainFx(G, p, act) {
    const S = species(p.sp), tl = toolFor(G, p, act), out = []; if (!tl) return { tool: null, lines: out };
    const d = tl.d, wd = woody(S);
    if (tl.slot === 'cut') {
      const k = act === 'pinch' && tl.id === 'none' ? 1 : wd ? d.wood : d.soft;
      out.push(k < 0.95 ? `Clean cut: heals about ${Math.round((1 - k) * 100)}% faster` : k > 1.05 ? `Ragged cut: heals about ${Math.round((k - 1) * 100)}% slower` : 'Normal healing');
      if (d.tear && act !== 'pinch') out.push(`${Math.round(d.tear * 100)}% chance of tearing the stem`);
      if (wd && tl.id === 'snips') out.push('Too fine for woody stems: secateurs suit this plant');
      if (!wd && /loppers|saw/.test(tl.id)) out.push('Too heavy for soft stems');
      return { tool: tl, lines: out, rec: k };
    }
    if (tl.slot === 'tie') {
      if (act === 'lst') { out.push(`+${Math.round(d.tops * 100)}% yield from tops spread into the light`, `Plant ${Math.round((1 - d.h) * 100)}% shorter`); if (d.snap) out.push(`${Math.round(d.snap * 100)}% chance a branch snaps`); if (d.bite) out.push(`${Math.round(d.bite * 100)}% chance the wire bites into a stem`); if (d.gentle) out.push('Never damages stems'); if (d.pots) out.push('Flattest canopy of all'); }
      if (act === 'supercrop') out.push(d.heal ? `Holds the bend firmly: knuckle heals ${Math.round((1 - d.heal) * 100)}% faster` : d.snap ? 'Slips: the bend may not hold' : 'Holds the bend while it heals');
      return { tool: tl, lines: out, tops: d.tops, h: d.h };
    }
    if (act === 'stake') { if (d.bloom) out.push(`+${Math.round(d.bloom * 100)}% yield: colas held up in the light`); if (d.fruit) out.push(`+${Math.round(d.fruit * 100)}% fruit: branches never sag or snap`); out.push('No more flopping in flower'); }
    if (act === 'trellis') out.push(`+${Math.round((d.vine || 0.05) * 100)}% fruit, straighter and cleaner`, 'Better airflow: less mould on fruit and leaves');
    return { tool: tl, lines: out };
  }
  const hasKit = (G, slot, ids) => { const K = tkit(G)[slot]; return ids.some(i => K[i]); };

  function train(G, p, act) {
    const S = species(p.sp), t = p.train, T = TRAIN[act];
    if (!T || !T.ok(p, G)) return;
    tlEv(G, p, T.label, 'act');
    const fx = trainFx(G, p, act), tl = fx.tool, snip = fx.rec || 1, rnd = hash01(p.id * 13 + (G.hour | 0), 7);
    if (tl) (t.tools = t.tools || {})[act] = tl.name;
    if (tl && tl.slot === 'cut' && tl.d.tear && act !== 'pinch' && rnd < tl.d.tear) { p.health -= 3; p.mold = (p.mold || 0) + 0.1; log(G, `${S.name}: the stem tore instead of cutting cleanly. Sharp snips or secateurs heal faster.`, 'warn'); }
    if (act === 'top' || act === 'fim' || act === 'mainline' || act === 'pinch') t.cutH = G.hour; // the 3D plant grows the new shoots out from this hour
    if (act === 'lst' && !t.lst) t.lstH = G.hour;
    if (act === 'top') { if (!t.topped) t.topAt = { n: p.nodes, h: G.hour }; t.topped++; p.colas *= 2; p.recoverH = Math.round((S.lifecycle === 'auto' ? 120 : 72) * snip); p.height *= 0.85; p.nodeProg -= 1; }
    if (act === 'lst') { const d = tl ? tl.d : KIT.tie.none; t.lst = true; t.lstK = d.tops; p.height *= d.h; if (d.snap && rnd < d.snap) { p.health -= 4; log(G, `${S.name}: the string slipped and a branch snapped. Proper ties hold better.`, 'warn'); } if (d.bite && rnd < d.bite) { p.health -= 5; log(G, `${S.name}: the plant wire is biting into a stem as it thickens. Softer ties avoid this.`, 'warn'); } }
    if (act === 'scrog') { t.scrog = true; p.height *= 0.9; }
    if (act === 'defoliate') { p.leaf *= 0.8; p.biomass -= p.leaf * 0.05; t.defolH = G.hour; t.defols = (t.defols || []).concat([{ h: G.hour, n: p.nodes, H: Math.round((p.natH || p.height) * 10) / 10 }]).slice(-4); /* which nodes were stripped: the 3D plant keeps them bare */ p.recoverH = Math.max(p.recoverH, Math.round(24 * snip)); }
    if (act === 'fim') { t.fim = true; p.colas = Math.min(16, p.colas * 3); p.recoverH = Math.round(48 * snip); p.height *= 0.92; }
    if (act === 'mainline') { t.mainline = true; t.topped = 3; p.colas = 8; p.recoverH = Math.round(168 * snip); p.height *= 0.6; p.leaf *= 0.75; p.biomass *= 0.85; }
    if (act === 'supercrop') { const d = tl ? tl.d : KIT.tie.none; t.supercrop = true; t.superH = G.hour; p.height *= 0.9; p.recoverH = Math.max(p.recoverH, Math.round(48 * (d.heal || (d.snap ? 1.3 : 1)))); p.health -= 2; }
    if (act === 'stake') { const d = tl ? tl.d : {}; t.staked = true; t.sup = tl ? tl.id : 'stake'; t.supK = (d.bloom && S.yield.part === 'flower' ? d.bloom : 0) + (d.fruit && S.yield.part === 'fruit' ? d.fruit : 0); }
    if (act === 'trellis') { const d = tl ? tl.d : {}; t.trellis = true; t.trellisK = d.vine || 0.05; t.staked = true; }
    if (act === 'lollipop') { t.lollipop = true; p.biomass *= 0.95; p.leaf *= 0.92; p.recoverH = Math.max(p.recoverH, Math.round(24 * snip)); }
    if (act === 'sucker') { t.suckerH = G.hour; p.leaf *= 0.95; }
    if (act === 'pollinate') p.pollen = clamp(p.pollen + 0.35, 0, 1);
    if (act === 'pinch') { t.pinched++; t.lastPinch = G.hour; p.colas = Math.min(16, p.colas * 2); p.height *= 0.88; p.recoverH = Math.round(36 * snip); if (S.lifecycle === 'fruiting') p.nodeProg -= 1; }
    if (act === 'deflower') { p.stage = 'veg'; p.stageH = 0; t.lastPinch = G.hour; p.leaf *= 0.95; }
    if (act === 'runners') t.runnerH = G.hour;
    if (t.hand && !handShaped(p)) Object.assign(t.hand, handNew(p), { off: t.hand.off }); // only leaves were taken off so far: measure again from the new shape
    log(G, `${S.name}: ${T.label.toLowerCase()}.`);
  }

  /* ---------- hand training (v1.56): cuts, ties and single leaves the player picks on the 3D plant in Inspect ----------
     t.hand = { H, N, keep: size when the shaping began, so handH() is how big the plant would be untrained; n0 nodes then;
       cut: { stem: { s cm from its base, L and n of the stem that day, k new shoots, p pinched, H, h } or { off: 1 } for a stem taken off whole };
       bend: { stem: [{ s cm from its base, q where that spot is tied (from the base of the stem), f share that stays stiff, H, h, cr creased, u tie taken off }] };
       off: [leaves taken off]; k: extra yield from tops brought into the light; r: share of new growth that still adds height }
     plant3d.js build() draws the plant from this and measures k and r (PLANT3D.handInfo). */
  // what can be done to a plant by hand: 'stem' plants take every tool, 'leaf' plants are all leaves from one crown, 'arm' is dragon fruit. null: trays of microgreens
  const isCanna = S => S.morph.flower === 'cola' && S.morph.leaf === 'palmate';
  const handKind = p => { const S = species(p.sp), M = S && S.morph, K = (S && S.look) || {}; if (!M || M.phyllo === 'tray' || K.habit === 'trail' || K.habit === 'maize') return null; return K.habit === 'clump' ? (K.cl === 'basal' || K.cl === 'grass' ? 'leaf' : 'stem') : K.habit === 'vine' || K.habit === 'climb' || K.habit === 'cane' ? 'stem' : M.leaf === 'cactus' ? 'arm' : M.phyllo === 'rosette' ? 'leaf' : 'stem'; };
  const handTools = p => /^(vine|climb)$/.test((species(p.sp).look || {}).habit) ? ['top', 'pinch', 'leaf'] : ({ stem: ['top', 'pinch', 'prune', 'leaf', 'bend'], leaf: ['leaf'], arm: ['prune'] })[handKind(p)] || []; // a vine wound round its pole can't be bent, and has no side branches to take off
  const handOk = p => { const k = handKind(p); return !!k && p.health > 0 && p.stage !== 'seedling' && !sprouting(p) && (k !== 'stem' || p.nodes >= 4 || !!p.train.hand || (!!(species(p.sp).look || {}).habit && (p.natH || p.height) >= 20)); }; // trees count few nodes: their size tells
  const handH = p => { const h = p.train.hand; return h.H + Math.max(0, (p.natH || h.N) - h.N) * h.keep; };
  const handShaped = p => { const h = p.train.hand; return !!h && (Object.keys(h.cut).length > 0 || Object.keys(h.bend).length > 0); };
  const anyTime = p => !isCanna(species(p.sp)); // only cannabis has to be shaped before its flowers set
  const HAND = { // tool: when it can be used
    top: p => anyTime(p) || p.stage === 'veg', pinch: p => anyTime(p) || p.stage === 'veg',
    prune: p => anyTime(p) || p.stage === 'veg' || p.stage === 'stretch' || (p.stage === 'flower' && p.stageH < 24 * 7),
    bend: p => anyTime(p) || p.stage === 'veg' || p.stage === 'stretch' || (p.stage === 'flower' && p.stageH < 24 * 14),
    leaf: () => true
  };
  const handNew = p => { const t = p.train, S = species(p.sp); return { H: p.height, N: p.natH || p.height, keep: (t.lst ? 0.85 : 1) * (t.scrog ? 0.8 : 1), n0: p.nodes, c0: p.colas, cut: {}, bend: {}, off: [], k: 0, r: 1, alt: S && S.morph.leaf === 'palmate' && window.PLANT3D && PLANT3D.altOf ? PLANT3D.altOf(p) : null }; };
  // op: { t: top | pinch | prune | bend | untie | leaf, id: stem, ... } straight from PLANT3D. Returns what happened, or null if it can't be done now
  function hand(G, p, op) {
    if (!handOk(p) || !handTools(p).includes(op.t === 'untie' ? 'bend' : op.t) || !HAND[op.t === 'untie' ? 'bend' : op.t] || !HAND[op.t === 'untie' ? 'bend' : op.t](p)) return null;
    const S = species(p.sp), t = p.train, had = !!t.hand, h = t.hand || (t.hand = handNew(p)), act = { top: 'top', pinch: 'pinch', prune: 'lollipop', bend: 'lst', leaf: 'defoliate', untie: 'lst' }[op.t], tl = toolFor(G, p, act), fx = trainFx(G, p, act), snip = fx.rec || 1, H = handH(p), out = { t: op.t };
    if (tl && op.t !== 'untie') (t.tools = t.tools || {})[act] = tl.name;
    const lose = f => { p.biomass = Math.max(0.05, p.biomass * (1 - 0.6 * f)); p.leaf = Math.max(0.05, p.leaf * (1 - 0.9 * f)); if (!isCanna(S) && p.yieldMass) p.yieldMass *= 1 - (S.yield.part === 'leaf' ? 0.9 : 0.6) * f; }; // leaves and fruit on a branch go with it
    const drop = id => { for (const q of ['cut', 'bend']) for (const k in h[q]) if (k !== id && k.startsWith(id) && /^[a-d.]/.test(k.slice(id.length))) delete h[q][k]; h.off = h.off.filter(k => !(k.startsWith(id) && /^[a-d]/.test(k.slice(id.length)))); };
    if (op.t === 'top' || op.t === 'pinch') {
      drop(op.id); const k = op.t === 'top' ? 2 : 2 + (hash01(p.id * 31 + (G.hour | 0), op.s * 10 | 0) < 0.6 ? 1 : 0) + (hash01(p.id * 37 + (G.hour | 0), op.s * 10 | 0) < 0.2 ? 1 : 0);
      h.cut[op.id] = Object.assign({ s: op.s, L: op.L, n: op.n, k, H, h: G.hour }, op.t === 'pinch' ? { p: 1 } : {}); lose(op.loss || 0); out.k = k;
      if (h.bend[op.id]) { h.bend[op.id] = h.bend[op.id].filter(b => b.s < op.s - 0.5); if (!h.bend[op.id].length) delete h.bend[op.id]; }
      if (op.main) p.colas = Math.min(16, p.colas + k - 1);
      p.recoverH = Math.max(p.recoverH, Math.round((op.t === 'top' ? (S.lifecycle === 'auto' ? 120 : 72) : 36) * (op.main ? 1 : 0.4) * snip));
      if (tl && tl.d.tear && op.t === 'top' && hash01(p.id * 13 + (G.hour | 0), 7) < tl.d.tear) { p.health -= 3; p.mold = (p.mold || 0) + 0.1; out.tear = 1; log(G, `${S.name}: the stem tore instead of cutting cleanly. Sharp snips or secateurs heal faster.`, 'warn'); }
      if (op.t === 'pinch' || !isCanna(S)) t.lastPinch = G.hour;
    } else if (op.t === 'prune') { drop(op.id); delete h.bend[op.id]; h.cut[op.id] = { off: 1 }; lose(op.loss || 0); p.recoverH = Math.max(p.recoverH, Math.min(48, p.recoverH + Math.round(8 * snip))); }
    else if (op.t === 'bend') {
      const L = (h.bend[op.id] || []).filter(b => Math.abs(b.s - op.s) > op.L * 0.12), b = { s: op.s, q: op.q, f: op.f, H, h: G.hour };
      if (op.strain > 1) { b.cr = 1; out.crease = 1; p.health -= 2; p.recoverH = Math.max(p.recoverH, 48); log(G, `${S.name}: a stem creased when it was bent. It heals as a thick knuckle over a couple of days.`, 'warn'); }
      if (tl) h.tie = Math.max(h.tie || 0, tl.d.tops || 0); h.bend[op.id] = L.concat([b]).sort((a, c) => a.s - c.s).slice(-3);
    } else if (op.t === 'untie') { // a stem tied for less than five days springs back; after that the wood has set in its new shape
      const L = h.bend[op.id] || []; if (!L.length) return null; out.set = G.hour - L[0].h >= 120;
      if (out.set) L.forEach(b => { b.u = 1; }); else delete h.bend[op.id];
    } else { h.off = h.off.filter(k => k !== op.key).concat([op.key]).slice(-500); const f = Math.min(0.2, op.share || 0.01); p.leaf = Math.max(0.05, p.leaf * (1 - f)); p.biomass = Math.max(0.05, p.biomass - p.leaf * f * 0.1); if (S.yield.part === 'leaf' && p.yieldMass) p.yieldMass *= 1 - f;
      if (G.hour - (h.lfH == null ? -999 : h.lfH) > 240) h.lf = 0; h.lfH = G.hour; h.lf = (h.lf || 0) + f; if (h.lf > 0.12) p.recoverH = Math.max(p.recoverH, Math.min(24, Math.round(h.lf * 80 * snip)));
      if (h.lf > 0.25) { t.defolH = G.hour; t.defols = t.defols || []; } } // enough leaves off to let air through
    if (op.t !== 'leaf') { t.byHand = true; tlEv(G, p, { top: 'Topped by hand', pinch: 'Pinched by hand', prune: 'Branch removed', bend: out.crease ? 'Stem tied down (creased)' : 'Stem tied down', untie: 'Tie removed' }[op.t], 'act'); log(G, `${S.name}: ${{ top: 'topped by hand', pinch: 'tip pinched', prune: 'branch taken off', bend: 'stem tied down', untie: 'tie taken off' }[op.t]}.`); }
    else if (!had || !(h.tl > G.hour - 24)) { h.tl = G.hour; tlEv(G, p, 'Leaves taken off by hand', 'act'); }
    if (op.t !== 'leaf') { const I = handMeasure(p); if (I) { p.height = Math.max(1.2, I.top); if (I.mains) p.colas = Math.min(16, I.mains); } }
    return out;
  }
  // the light the shape brings in: measured on the stems after every cut and tie, and again when flowering starts. Better ties hold tops better.
  function handMeasure(p) {
    if (!window.PLANT3D || !PLANT3D.handInfo) return null; const h = p.train.hand; let I; try { I = PLANT3D.handInfo(p, species(p.sp)); } catch (e) { console.warn('could not measure the shaped plant', e); return null; }
    let n = 0; for (const id in h.bend) n += /^(T|M\d)[a-d]*$/.test(id) ? 1 : 0.34; h.k = Math.min(0.34, I.k + Math.min(1, n) * (h.tie || 0)); h.r = I.r; h.lit = I.lit; return I;
  }
  // once a plant is being shaped stem by stem, the one-tap shapes can't be laid over it
  for (const k of ['top', 'fim', 'mainline', 'lst', 'scrog', 'supercrop', 'pinch']) { const ok = TRAIN[k].ok; TRAIN[k].ok = (p, G) => !handShaped(p) && ok(p, G); }

  const PRUNE = ['None', 'Light', 'Moderate', 'Heavy'];
  const PRUNE_DESC = ['No pruning: dense interior, lots of airy lower buds, highest mould risk.', 'Light: dead and yellow leaves only.', 'Moderate: clear the lower third and interior suckers. Better airflow, energy goes to the tops.', 'Heavy (schwazz-style): strip most fan leaves twice in flower. Lowest mould risk, but a stressed plant if overdone.'];
  function setPrune(G, p, lvl) { p.prune = lvl; tlEv(G, p, 'Pruning: ' + PRUNE[lvl].toLowerCase(), 'act'); if (lvl === 3) { p.leaf *= 0.85; p.recoverH = Math.max(p.recoverH, 24); } log(G, `${species(p.sp).name}: pruning set to ${PRUNE[lvl].toLowerCase()}.`); }
  function harvestInfo(G, p) {
    const S = species(p.sp);
    if (p.health <= 0) return { can: true, dead: true, grams: 0, label: 'Remove dead plant' };
    if (p.sex === 'm' && p.sexShown && window.BREED && (BREED.budKind(BREED.kind(S)) || BREED.fruitKind(BREED.kind(S)))) return { can: true, male: true, grams: 0, label: BREED.fruitKind(BREED.kind(S)) ? 'Remove the male tree' : 'Pull the male', why: BREED.fruitKind(BREED.kind(S)) ? 'Male trees flower but never fruit.' : 'Males make pollen, not buds.' };
    if (S.yield.part === 'flower') {
      if (p.stage !== 'flower') return { can: false, why: 'No buds yet.' };
      const t = p.stageH / (S.photo.flowerDays * 24);
      const cloudy = clamp((t - 0.55) / 0.45, 0, 1) * 0.9, amber = clamp((t - 0.88) / 0.45, 0, 0.7);
      const clear = Math.max(0, 1 - cloudy - amber);
      const ripeQ = t < 0.75 ? 0.55 : t < 0.95 ? 0.8 : t <= 1.15 ? 1 : t < 1.35 ? 0.85 : 0.65;
      const hq = p.flowerHours ? p.flowerHealth / p.flowerHours / 100 : p.health / 100;
      const q = clamp((window.PHENO ? PHENO.hidden(p, S).qMul : 1) * ripeQ * (0.4 + 0.6 * hq) * (p.hermie ? 0.7 : 1) * (1 + Math.min(0.08, (p.uv || 0) / 24 / 20 * 0.08)), 0, 1);
      const sd = clamp(p.seeded || 0, 0, 1); // seeded buds: energy goes into seeds, buyers pay less
      const grams = p.yieldMass * (t > 1.35 ? 0.9 : 1) * (1 - sd * 0.22);
      if (p.prune == null) p.prune = 1;
      return { can: t > 0.6, why: 'Too early: pistils still white, trichomes clear.', grams, q: q * (1 - sd * 0.3), seeded: sd, trich: { clear, cloudy: Math.min(cloudy, 1 - amber), amber }, t, label: 'Harvest, dry and cure' };
    }
    if (S.yield.part === 'fruit') {
      if (p.stage !== 'fruit') return { can: false, why: S.bloom ? (p.stage === 'flower' ? 'The buds are still closed.' : 'No flowers yet.') : p.stage === 'flower' ? 'Flowers still setting fruit.' : 'No fruit yet.' };
      const ripe = clamp(p.ripe, 0, 1);
      const grams = p.yieldMass * S.yield.fresh * ripe * (1 - p.ber) * (p.ripe > 1.15 ? 0.85 : 1);
      const q = clamp((p.flowerHours ? p.flowerHealth / p.flowerHours / 100 : 1) * (1 - p.ber), 0, 1);
      return { can: ripe > 0.5, why: S.bloom ? 'Too few flowers are open.' : 'Fruit still green.', grams, q, ripe, label: S.bloom ? 'Cut flowers' : 'Pick ripe fruit' };
    }
    if (S.yield.part === 'leaf') {
      const take = p.leaf * 0.55, pick = p.leaf * 0.3, ck = cutKind(S);
      const q = clamp((p.stage === 'flower' ? 0.6 : 1) * p.health / 100, 0, 1);
      const hfd = S.photo.harvestFromDay + (p.juv || 0);
      return { can: p.ageH / 24 >= hfd && p.leaf > 1.5, why: p.ageH / 24 < hfd ? `Let it establish (day ${hfd}+${p.juv ? ', grown from ' + (p.raw === 'seed' ? 'seed' : 'a ' + p.raw) : ''}).` : (p.stage === "flower" ? "It bolted and is putting energy into flowers: pinch the spikes off and let new leaves grow." : "Not enough leaf yet: let it bush out a little more."), grams: take * S.yield.fresh, q, take, leafy: true, ck, pick: { grams: pick * S.yield.fresh, take: pick, can: p.leaf > 1 }, label: CUT_LABEL[ck][0], pickLabel: CUT_LABEL[ck][1] };
    }
    if (S.lifecycle === 'micro') {
      const d = p.ageH / 24, hd = S.photo.harvestDay;
      const q = clamp((d < hd - 2 ? 0.6 : d <= hd + 3 ? 1 : 1 - (d - hd - 3) * 0.08) * p.health / 100, 0.1, 1);
      return { can: d >= hd - 3, why: `Cotyledons still opening (harvest around day ${hd}).`, grams: p.biomass * S.yield.fresh, q, label: 'Cut the tray' };
    }
    const target = S.photo.harvestMass, size = p.yieldMass / target;
    const md = (S.photo.minDays || 0) + (p.juv || 0);
    if (md && p.ageH / 24 < md) return { can: false, why: `Roots need about ${md} days to size up (day ${Math.floor(p.ageH / 24)} now).`, grams: p.yieldMass * S.yield.fresh };
    const q = clamp((p.stage === 'bolt' ? 0.5 : 1) * (1 - p.tipburn * 0.7) * p.health / 100, 0, 1);
    return { can: size > 0.4, why: 'Head still small.', grams: p.yieldMass * S.yield.fresh, q, size, label: 'Harvest head' };
  }

  /* v0.81: leaf crops can be picked (a share of the mature leaves, the plant keeps growing as it is) or cut back
     (stems cut to a few nodes above the base: the plant restarts from there and pushes new shoots, so it never
     snowballs into a bigger plant with doubled stems). cutKind says how each kind of plant is cut. */
  function cutKind(S) {
    const lk = S.look || {}, m = S.morph || {};
    if (m.tree || /bush|dome|pole|cone|tier|jorq/.test(lk.habit || '')) return 'shrub'; // tea, kratom, coca: pluck leaves or prune the frame back
    if (m.phyllo === 'rosette' || /tobacco/.test(S.id)) return /tobacco/.test(S.id) ? 'prime' : 'rosette'; // greens: outer leaves, or cut the whole head an inch above the crown
    return 'herb';
  }
  const CUT_LABEL = {
    herb: ['Cut the stems back', 'Pick leaves only'],
    shrub: ['Prune the frame back', 'Pluck leaves only'],
    rosette: ['Cut the whole head', 'Pick outer leaves'],
    prime: ['Cut the stalk', 'Prime the lower leaves'],
  };
  // stems most herbs end up with: the number of shoots a cut-back plant regrows from, never more
  function stemCap(S) { const lk = S.look || {}; return lk.stems || (/basil/.test(S.id) ? 4 : 3); }
  function cutBack(G, p, S, takeLeaf) {
    const ck = cutKind(S), gr = S.growth;
    const keep = ck === 'shrub' ? 0.72 : ck === 'rosette' ? 0.3 : ck === 'prime' ? 0.25 : 0.45; // share of the height left standing
    const stem0 = Math.max(0.01, p.biomass - p.leaf);
    const stemCut = ck === 'rosette' ? stem0 * 0.5 : stem0 * (1 - keep) * 0.8;
    p.leaf = Math.max(0.05, p.leaf - takeLeaf); p.biomass = Math.max(p.leaf + 0.02, p.biomass - takeLeaf - stemCut);
    const H0 = p.height;
    p.height = Math.max(1.5, p.height * keep); p.natH = Math.max(p.height, (p.natH || H0) * keep);
    p.baseHold = Math.max(p.baseHold || 0, gr.heightA * Math.pow(stem0, gr.heightB)); p.baseH = gr.heightA * Math.pow(Math.max(0.01, p.biomass - p.leaf), gr.heightB);
    // the new shoots grow back to about the old height over two to three weeks (faster in good conditions), then carry on as normal
    p.hLeft = Math.max(0, (H0 - p.height) * (ck === 'shrub' ? 0.85 : 0.92)); p.hRate = p.hLeft / (24 * (ck === 'shrub' ? 28 : 18));
    p.nodeProg = Math.max(2, p.nodeProg * keep + (ck === 'rosette' ? 1 : 0)); p.nodes = Math.max(1, Math.floor(p.nodeProg));
    if (ck === 'herb') p.colas = Math.min(stemCap(S), Math.max(2, (p.colas || 1) + 1)); // each cut stem pushes one or two shoots from the node below the cut, up to what the plant can carry
    p.train.lastPinch = G.hour; delete p.train.hand; p.train.defols = []; p.train.defolH = null; p.picks = [];
    p.cut = { h: G.hour, at: Math.round(p.height * 10) / 10, from: Math.round(H0 * 10) / 10, n: (p.cut ? p.cut.n || 1 : 0) + 1 };
    if (p.stage === 'flower') { p.stage = 'veg'; p.stageH = 0; } // the flower spikes went with the stems
    p.recoverH = Math.max(p.recoverH, ck === 'shrub' ? 72 : 48);
  }
  function pickLeaves(G, p, take) {
    p.leaf = Math.max(0.05, p.leaf - take); p.biomass = Math.max(p.leaf + 0.02, p.biomass - take);
    p.picks = (p.picks || []).concat([{ h: G.hour, f: 0.4 }]).slice(-3); // the 3D plant shows the gaps until new leaves fill in
    p.recoverH = Math.max(p.recoverH, 12);
  }

  // o: { mode: 'cut' | 'pick' for leaf crops, sell: true to sell straight away, false to keep in the store } (defaults follow the settings)
  // pull a plant out at any stage: nothing harvested, the pot and mix stay with you
  function remove(G, p) { invSync(G); const S = species(p.sp); tlEv(G, p, 'Pulled out', 'act'); G.plants = G.plants.filter(x => x !== p); if (G.sel === p.id) G.sel = null; log(G, `Pulled the ${S.name} out of ${G.outdoor ? 'the garden' : 'the tent'} and composted it.`); }
  function harvest(G, p, o) {
    invSync(G); // the pot and its mix stay with you when the plant goes
    if (typeof o === 'string') o = { mode: o };
    o = o || {};
    const S = species(p.sp), h0 = harvestInfo(G, p);
    if (!h0.can) return;
    const picking = h0.leafy && o.mode === 'pick';
    if (picking && !h0.pick.can) return;
    const h = picking ? Object.assign({}, h0, h0.pick) : h0;
    if (h.dead || h.male) { G.plants = G.plants.filter(x => x !== p); G.sel = null; if (h.male) log(G, `Pulled the male ${S.name} out of ${G.outdoor ? 'the garden' : 'the tent'}.`); return; }
    const grade = h.q > 0.9 ? 'A+' : h.q > 0.8 ? 'A' : h.q > 0.65 ? 'B' : h.q > 0.45 ? 'C' : 'D';
    const rv = window.PHENO && p.ph ? PHENO.valOf(p) : 1, rare = rv > 1 && PHENO.rareOf(p.ph.rare);
    const mm = window.GENES && GENES.minorMul && p.ph && p.ph.gn ? GENES.minorMul(G, p) : { mul: 1, tag: null }; // lab-certified THCV, CBDV, CBG, CBC
    const value = h.grams * S.yield.price * (0.4 + 0.9 * h.q) * rv * mm.mul;
    const store = window.PROC && (o.sell != null ? !o.sell : !(G.opt && G.opt.autosell));
    if (store) { const it = PROC.addRaw(G, S, h.grams, h.q); if (it) { const a = p.ph && p.ph.aroma; it.aroma = Array.isArray(a) && window.PHENO ? a.map(k => (PHENO.TERP.find(x => x.k === k) || {}).note).filter(Boolean).join(', over ') : p.ph && p.ph.smell || null; if (window.SCENT) { const sc = SCENT.of(p, S); if (sc && sc.kind !== 'plain') { it.scent = SCENT.pack(sc); delete it.scent.terps; delete it.scent.total; const Ld = SCENT.loud && SCENT.loud(p, S, 1); if (Ld) it.scent.ls = +Ld.s.toFixed(3); const Lb = p.lab, hr = G.hour || 0; if (Lb && Lb.coa && Lb.coa.terps && hr >= Lb.coaAt) { it.scent.coa = Lb.coa.terps.slice(0, 6); it.scent.coaTot = Lb.coa.terpTot; } if (p.ph && p.ph.dryAt && hr >= p.ph.dryAt) it.scent.known = 1; it.aroma = SCENT.line(SCENT.live(sc, 1)); } } if (p.ph && p.ph.rare) it.phName = PHENO.nameOf(p, S); } if (it && rare) { it.price *= rv; it.name += ' · ' + rare.name; it.rare = rare.k; } if (it && mm.mul > 1) { it.price *= mm.mul; if (mm.tag) it.name += ' · ' + mm.tag; it.minor = mm.tag || 1; } } else { G.money += value; G.earned += value; }
    G.harvests.unshift({ h: G.hour, sp: S.name, id: S.id, cat: S.category, grams: h.grams, unit: S.yield.unit, grade, value, ph: p.ph && p.ph.drift !== 'none' ? (window.PHENO ? PHENO.nameOf(p, S) : p.ph.name) : null, w: G.outdoor ? 'g' : 't', clone: !!p.motherId, ...(p.nine ? { nine: 1 } : {}) });
    if (window.PHENO && p.ph && p.ph.drift !== 'none') log(G, `Phenotype: ${PHENO.nameOf(p, S)}. ${PHENO.aromaText(p, S, G)}`);
    if (mm.mul > 1.02) log(G, `Lab-certified ${mm.tag || 'minor cannabinoids'}: buyers pay about ${Math.round((mm.mul - 1) * 100)}% more for this harvest.`, 'good');
    if (rare) log(G, `Rare pheno harvested: ${rare.name}. ${rare.txt} Sells for about ${Math.round((rv - 1) * 100)}% more. Clone it before it is gone.`, 'good');
    if (window.PHENO && p.ph && p.ph.mut && p.ph.mut.length) log(G, `Mutation harvested: ${p.ph.mut.map(k => PHENO.mutOf(k).name).join(', ')}. A collector's curiosity.`, 'good');
    log(G, `Harvested ${Math.round(h.grams)} ${S.yield.unit} of ${S.yield.label.toLowerCase()}, grade ${grade}. ${store ? `Moved to your store, worth about $${value.toFixed(0)} as it is. Sell it or process it in the Market tab (Make).` : `Sold for $${value.toFixed(0)}.`}`, 'good');
    const seeds = window.BREED && p.seeded ? BREED.harvestSeeds(G, p, S, h.grams) : null;
    if (window.CAPS && CAPS.is(S)) { const cs = CAPS.crossState(G, p); if ((cs && cs.k === 'ripe') || (p.capBag && !CAPS.canSave(G, p, G))) CAPS.saveSeeds(G, p, G); } // the tagged or bagged pods are kept for seed
    if (window.CROSS) CROSS.onHarvest(G, p);
    if (seeds && seeds.n < 1) log(G, `The seeds in these buds were still pale and soft: harvested ${Math.round(seeds.age)} days after pollination, they needed about five weeks.`, 'warn');
    p.harvests++;
    if (S.yield.part === 'leaf') { if (picking) pickLeaves(G, p, h.take); else cutBack(G, p, S, h.take); tlEv(G, p, picking ? 'Leaves picked' : 'Cut back for harvest', 'act'); }
    else if (S.yield.part === 'fruit' && p.health > 30 && p.harvests < (S.photo.harvests || 4)) { p.biomass -= p.yieldMass; p.yieldMass = 0; p.ripe = 0; p.ber = 0; p.flowerHealth = 0; p.flowerHours = 0; p.stage = 'flower'; p.stageH = 0; p.pollen = 0; p.setFail = 0; }
    else if (G.outdoor && perennial(S) && p.health > 30) {
      p.biomass = Math.max(p.leaf + 1, p.biomass - p.yieldMass); p.yieldMass = 0; p.ripe = 0; p.ber = 0; p.flowerHealth = 0; p.flowerHours = 0; p.stage = 'veg'; p.stageH = 0; p.rest = true; p.restH = 0;
      tlEv(G, p, 'Harvested; resting until next season', 'act');
      log(G, `${S.name} stays in the ground: a perennial. It rests now and crops again next season.`, 'good');
    }
    else { G.plants = G.plants.filter(x => x !== p); G.sel = null; }
    return { grams: h.grams, grade, value, stored: !!store, mode: h0.leafy ? (picking ? 'pick' : 'cut') : null, seeds: seeds && seeds.n > 0 ? seeds : null };
  }

  function step(G) {
    if (G.hour % 24 === 0) invSync(G);
    const on = stepRoom(G);
    for (const p of G.plants) { const c = cellOf(G, p.slot), lit = cellOn(G, p.slot); p.lit = lit; p.ppfd45 = lit ? cellPPFD45(G, c) : 0; stepPlant(G, p, lit, p.ppfd45); }
    if (G.garden && window.GARDEN) GARDEN.step(G);
    if (G.nursery && window.NURSERY) NURSERY.step(G);
    if (window.BREED) BREED.tick(G);
    if (window.MROOM && !G.main) MROOM.tick(G);
    G.hour++;
    if (G.garden && window.GARDEN) GARDEN.refresh(G);
    if (window.PROC) PROC.tick(G);
    if (window.ORDERS && !G.outdoor && !G.nurs && !(G.story && G.story.ch === 'lab')) ORDERS.tick(G);
    if (window.CLINIC && !G.outdoor && !G.nurs) CLINIC.tick(G);
    if (window.ESHOP && G.web && !G.web.folded) ESHOP.fold(G); // v1.67: a shop from an older save, e.g. a co-op game
  }

  /* ---------- diagnosis text for the plant panel ---------- */
  function diagnose(G, p) {
    const S = species(p.sp), env = stageEnv(p), out = [], s = p.stress, R = G.room, hrs = (cellOf(G, p.slot) || { hours: 0 }).hours;
    const add = (lvl, title, body) => out.push({ lvl, title, body });
    if (p.health <= 0) { add('bad', 'Dead', 'This plant is gone. Remove it to free the slot.'); return out; }
    if (sprouting(p)) { const wf = p.rz.water / p.rz.cap; add(wf < 0.3 ? 'warn' : 'info', p.germ < 0.55 ? 'Seed in the soil' : 'Sprouting', wf < 0.3 ? 'The mix is drying out: seeds stop sprouting when dry. Water lightly.' : `Swelling and rooting underground. Keep the mix moist and warm (${env.temp[0]}–${env.temp[2]} °C). About ${Math.max(1, Math.round((1 - p.germ) * p.germDays))} day(s) to go.`); return out; }
    if (p.dormant) { add('info', 'Dormant for winter', `Resting until days lengthen and the soil warms (about 9 °C). It survives down to about −${(perennial(S) || {}).hard || 0} °C. Little or no water needed.`); return out; }
    if (p.rest) add('info', 'Resting after harvest', 'A perennial: it keeps growing leaves but will not crop again until after its winter rest.');
    if (s.heat) add('bad', 'Heat stress', `Leaf surface is ${p.leafT.toFixed(1)} °C, above the ${env.temp[2]} °C limit. Leaves curl upward ("taco"). ${G.outdoor ? 'Give it afternoon shade cloth, mulch the pot, water early, or move it indoors.' : 'Raise the light, dim it, or vent harder.'}`);
    if (s.cold) add('warn', 'Cold stress', `${R.t.toFixed(1)} °C is below ${env.temp[0]} °C. Growth stalls; purple stems. ${G.outdoor ? 'Cover it with fleece at night, move it under a cloche or greenhouse, or bring it indoors.' : 'Add a heater or raise the night setpoint.'}`);
    if (s.light) add('bad', p.dist < 8 ? 'Light touching canopy' : 'Light bleaching', `PPFD at the tops is ${Math.round(p.ppfd)}, above the ${env.ppfd[2]} this stage tolerates. Upper leaves bleach white. ${G.outdoor ? 'Shade cloth over the hottest hours helps while it hardens to full sun.' : 'Raise the fixture or dim it.'}`);
    if (s.drought) add('bad', 'Wilting', 'The medium is nearly dry. Water now.');
    if (s.overwater) add('warn', 'Overwatered', `The soil has stayed soggy for days, so roots are short of oxygen. Leaves droop and feel heavy. Let it dry to about 40% before watering again.${G.outdoor ? ' Outside: skip watering until it dries, keep rain off with a rain umbrella or clear rain shelter, stand the pot on pot feet or a gravel base and empty any saucer. Perlite, pumice or a raised bed help heavy soil drain; fabric pots never stay waterlogged.' : ''}`);
    if (s.hypoxia) add('bad', 'Roots suffocating', 'Deep water culture needs an air pump and stones. Buy one in the shop.');
    if (s.rootrot) add('bad', 'Root rot (Pythium)', 'Warm reservoir water holds little oxygen. Roots are brown and slimy. Keep the room under 24 °C and run the air pump.');
    if (s.salt) { const hot = /soil/.test(p.medium || '') && byId(EQUIPMENT.media, p.medium) && /super|amended|organic|worm/i.test(byId(EQUIPMENT.media, p.medium).name); add('bad', 'Nutrient burn', `Root-zone EC is ${rzEC(p).toFixed(1)}, well above the ${env.ec[1]} target. Leaf tips burn brown and claw down. ${hot ? 'This soil is already loaded with food, so young plants need plain water only for the first weeks. ' : ''}Flush with plain water, then feed lighter.`); }
    const names = { n: 'Nitrogen', p: 'Phosphorus', k: 'Potassium', ca: 'Calcium/magnesium' };
    const symptom = { n: 'Lower leaves yellow from the bottom up.', p: 'Dark, dull leaves with purple petioles and slow flowering.', k: 'Leaf edges scorch brown and yellow.', ca: 'Rusty spots on new growth; weak stems.' };
    for (const x of ['n', 'p', 'k', 'ca']) {
      if (p.st[x] < 0.8) {
        const lock = phAvail(p, x) < 0.8, [lo, hi] = S.ph[p.mk];
        add(p.st[x] < 0.6 ? 'bad' : 'warn', `${names[x]} deficiency`, `${symptom[x]} ${lock ? `Root-zone pH ${p.rz.ph.toFixed(1)} is outside ${lo}–${hi} for ${p.mk}, so it's locked out: fix pH, don't add more food.` : `The root zone is running low. Feed at EC ${env.ec[0]}–${env.ec[1]}.`}`);
      }
    }
    if (p.mold > 1.5) add('bad', 'Botrytis risk high', `RH ${Math.round(R.rh)}% with dense ${S.yield.part === 'flower' ? 'colas' : 'fruit'}. ${G.outdoor ? 'Keep rain off with a cover, thin inner leaves for airflow, space the pots and cut out any grey buds.' : 'Bring RH under 55%, add a circulation fan, defoliate.'}`);
    if (s.mildew) add('warn', 'Powdery mildew', G.outdoor ? 'White powder on leaves, from humid nights and shade. Space the pots, prune for airflow, give it morning sun and spray milk or sulphur.' : 'White powder on leaves, from humid nights and still air. Lower night RH and move air.');
    if (s.windburn) add('warn', 'Windburn', 'A strong fan is blasting this seedling: leaves claw down and dry at the edges. Turn the oscillating fan off or swap to a clip fan until it has a few more nodes.');
    if (p.tipburn > 0.2) add('warn', 'Tipburn', 'Inner leaf edges browning: calcium can\'t reach fast-growing leaves. Add airflow and keep RH 50–70%.');
    if (p.ber > 0.05) add('warn', 'Blossom-end rot', `${Math.round(p.ber * 100)}% of fruit has black, sunken ends. Keep moisture even and calcium up.`);
    if (window.BREED) BREED.diag(G, p, S, add);
    if (window.CAPS) CAPS.diag(G, p, S, add);
    if (window.CROSS) CROSS.diag(G, p, S, add);
    if (p.hermie) add('warn', 'Hermaphrodite', 'Stress made this plant grow male flowers. Expect some seeds and lower quality.');
    if (G.outdoor && window.GARDEN) GARDEN.diag(G, p, add);
    if (s.frost) add('bad', 'Frost damage', 'Ice crystals burst the leaf cells: blackened, limp leaves. Cover with frost cloth or bring it under cover.');
    if (!G.outdoor && !cellOf(G, p.slot)) add('bad', 'No light over this pot', 'This site has no fixture, so the plant is in the dark. Hang a light from the Light tab.');
    if (!G.outdoor && p.lit && p.ppfd < env.ppfd[0] && p.stage !== 'seedling') add('warn', 'Not enough light', `PPFD ${Math.round(p.ppfd)} is under the ${env.ppfd[0]} minimum. The plant stretches and stays thin. Lower the light or turn it up.`);
    const vd = p.vpd < env.vpd[0] ? 'low' : p.vpd > env.vpd[1] ? 'high' : '';
    if (vd && G.room.on && !G.outdoor) add('info', `VPD ${vd}`, `Leaf VPD is ${p.vpd.toFixed(2)} kPa; this stage likes ${env.vpd[0]}–${env.vpd[1]}. ${vd === 'low' ? 'Air is too wet for its temperature: transpiration slows.' : 'Air is too dry: stomata close to save water.'}`);
    if (S.lifecycle === 'shortday' && p.stage === 'veg' && hrs <= S.photo.critical && p.stageH / 24 < S.photo.minVegDays) add('info', 'Too young to flower', 'Photoperiod plants need a juvenile phase before they respond to 12/12.');
    if (S.lifecycle === 'auto' && hrs <= 13) add('info', 'Wasted light', 'Autoflowers do not need 12/12. Run 18/6 or 20/4 for bigger yields.');
    if (S.lifecycle === 'fruiting' && p.stage === 'flower' && p.pollen < 0.5 && !G.outdoor && !(G.C && G.C.air)) add('info', 'Poor pollination', 'No airflow to move pollen. Pollinate by hand or buy a clip fan.');
    if (S.id === 'tomato_cherry' && p.stage !== 'seedling' && G.hour - p.train.suckerH > 24 * 9) add('info', 'Suckers running wild', 'Side shoots are stealing energy. Prune suckers weekly.');
    if (p.recoverH > 0) add('info', 'Recovering', `Healing from training: about ${Math.ceil(p.recoverH / 24)} day(s) of slower growth.`);
    if (!out.length) add('good', 'Thriving', 'Everything is in range for this stage.');
    return out;
  }

  /* pot up into a bigger container: more room for roots, at the cost of some transplant shock */
  // 1 = roots fill the pot and growth starts to slow, or the plant drinks the whole pot dry in about a day
  const rootFill = p => Math.max(p.biomass / ((p.mk === 'hydro' ? 110 : 60) * potL(p) * 0.45), p.mk === 'hydro' ? 0 : (p.transp || 0) * 0.016 / Math.max(0.05, p.rz.cap * 0.9));
  function potUp(G, p, potId) {
    const P = byId(EQUIPMENT.pots, potId), M = byId(EQUIPMENT.media, p.medium) || EQUIPMENT.media[0], S = species(p.sp);
    if (!P || p.mk === 'hydro' || p.ground || p.tray || P.tray) return 'This plant cannot be potted up.';
    if (P.L <= potL(p)) return 'Pick a bigger pot than the one it is in.';
    const cost = P.cost + Math.round(M.cost * clamp(P.L / 19, 0.3, 3));
    if (G.money < cost) return 'Not enough money';
    G.money -= cost; G.spent += cost;
    const fill = rootFill(p), oldCap = p.rz.cap, newCap = P.L * M.whc, add = newCap - oldCap, w = add * 0.6, fr = FORMULAS.grow;
    p.rz.cap = newCap; p.rz.water += w; p.rz.n += M.charge * w * fr.n; p.rz.p += M.charge * w * fr.p; p.rz.k += M.charge * w * fr.k; p.rz.ca += M.charge * w * fr.ca;
    p.potL = P.L; p.pot = P.id; p.potUps = (p.potUps || 0) + 1;
    const root = window.PHENO ? PHENO.hidden(p, S).root : 1, flowering = p.stage === 'flower' || p.stage === 'fruit';
    let shock = 30 / root * (fill > 0.8 ? 1.6 : fill < 0.15 ? 1.3 : 1) * (flowering ? 2.5 : 1);
    const bad = hash01(p.id * 7 + p.potUps, G.hour) < 0.12 / root * (p.health < 70 ? 1.8 : 1) * (flowering ? 2 : 1);
    if (bad) { shock += 36; p.health = Math.max(5, p.health - 6); }
    p.recoverH = Math.max(p.recoverH || 0, Math.round(shock));
    tlEv(G, p, `Potted up to ${P.name}`, 'move');
    log(G, `${S.name}: potted up into a ${P.name}${bad ? '. Some roots tore and it is drooping: give it a few days of gentle light' : fill > 0.8 ? '. It was root-bound, so expect a slow few days' : fill < 0.15 ? '. A small root ball in a big pot of wet mix: water lightly until roots spread' : '. Roots will fill the new space within days'}.`, bad ? 'warn' : 'good');
    return p;
  }
  const hash01 = (a, b) => { let h = (a * 374761393 + b * 668265263) ^ 0x5bd1e995; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  window.SIM = { hand, handNew, handOk, handKind, handTools, handH, handShaped, HAND, remove, KIT, tkit, toolFor, trainFx, woody, kit, invSync, scarAt, sow, stock, sprouting, growthStage, potUp, rootFill, DIFF, tlEv, perennial, STAGE_NAME, frostHardy, stepPlant, log, cellArea, cellOf, syncCells, newCell, lightModel, lightsOwned, cellOn, cellLive, cellPPFD45, ppfdAt, STARTER_LIGHT, PRUNE, PRUNE_DESC, setPrune, cap, area, slots, tent, rhTarget, vpdPlan, suppW, potL, newGame, step, plant, water, train, TRAIN, harvest, harvestInfo, cutKind, diagnose, isOn, species, rzEC, stageEnv, phAvail, svp, potH, byId, clamp };
})();

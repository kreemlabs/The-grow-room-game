/* Hired help: a grower who looks after your plants.
   You start with Kai, your friend who is between jobs. Kai knows the basics and gets better with every round of care,
   and paid courses raise how far Kai can go. Later you can hire other growers, each with their own pluses and minuses.
   The helper does rounds at 06:00 and 18:00: waters and feeds (mixing their own recipe from the whole catalogue as
   their skill grows), keeps the climate on target, treats garden pests, and can rescue a plant you fell behind on.
   ui.js wires it into the clock (helperTick) and the screens (Notebook > Helper). */
(function () {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // who you can hire. sk = starting skill 0-1, cap = how far they can grow without courses, wage = $ per game day.
  // traits change how they work: a plus and a minus each, so a swap is a real choice.
  const PEOPLE = {
    kai: { name: 'Kai', role: 'Your friend · between jobs', col: '#ffb347', sk: 0.35, cap: 0.6, wage: 3, learn: 1.4, friend: true,
      plus: ['Learns fast', 'Cheap: a friend rate'], minus: ['Forgets a round now and then', 'Heavy-handed with feed at first'],
      traits: { forget: 0.06, heavy: 1.12 }, bio: 'Lost the warehouse job in spring. Grew tomatoes with his gran as a kid. Keen, a bit chaotic, never late for food.',
      look: { skin: '#a8714c', hair: '#1a120c', style: 'curly', top: 'hoodie', c1: '#d0702a', c2: '#2a1e18', acc: '#ffb347' } },
    tash: { name: 'Tash', role: 'Horticulture student', col: '#ff7ad9', sk: 0.3, cap: 0.75, wage: 2, learn: 1.8, lv: 1,
      plus: ['Learns fastest of all', 'Cheapest help you can get'], minus: ['Only works weekdays', 'Nervous: waters a little early'],
      traits: { weekdays: 1, early: 0.05 }, bio: 'Second-year horticulture student. Reads every label twice.',
      look: { skin: '#e6b994', hair: '#5a2c7a', style: 'bangs', top: 'tee', c1: '#7a3a8a', c2: '#221a28', acc: '#ff7ad9', fem: 1 } },
    dee: { name: 'Dee Marsh', role: 'Retired market gardener', col: '#9bd56a', sk: 0.62, cap: 0.85, wage: 7, learn: 0.6, lv: 2,
      plus: ['Soil and garden expert: plants heal faster', 'Never misses a round'], minus: ['Distrusts hydro: slower with reservoirs', 'Won\'t use mineral additives in soil'],
      traits: { soil: 1.25, hydro: 0.8, green: 1, purist: 1 }, bio: 'Forty years of market gardening. Talks to the plants and they seem to listen.',
      look: { skin: '#d8a882', hair: '#c9c4bb', style: 'bun', top: 'flannel', c1: '#5a7a3a', c2: '#2a3020', acc: '#9bd56a', fem: 1 } },
    marco: { name: 'Marco Reyes', role: 'Hydro and coco tech', col: '#5cc6ff', sk: 0.66, cap: 0.88, wage: 9, learn: 0.7, lv: 3,
      plus: ['Coco and hydro expert', 'Tunes climate and VPD every round'], minus: ['Pushes feed a little hot', 'Expensive'],
      traits: { hydro: 1.25, coco: 1.2, climate: 1, heavy: 1.08 }, bio: 'Ran the irrigation in a commercial tomato glasshouse. Lives for a stable VPD.',
      look: { skin: '#b5835a', hair: '#141010', style: 'undercut', top: 'jacket', c1: '#2a5a7a', c2: '#161c22', acc: '#5cc6ff', stubble: 1 } },
    lin: { name: 'Dr. Wen Lin', role: 'Plant scientist', col: '#b78bff', sk: 0.82, cap: 1, wage: 16, learn: 0.5, lv: 5,
      plus: ['Uses the whole catalogue precisely', 'Diagnoses early: plants rarely slip'], minus: ['Very expensive', 'Takes two weeks off each season'],
      traits: { precise: 1, early: -0.02, leave: 1 }, bio: 'Left a crop-science lab to consult. Carries a pH pen like other people carry keys.',
      look: { skin: '#ecc8a6', hair: '#121212', style: 'long', top: 'coat', c1: '#e9eef0', c2: '#1e2a30', acc: '#b78bff', fem: 1 } }
  };
  // paid courses: the helper is away for some days, then comes back better (skill now, a higher ceiling, a new duty)
  const COURSES = [
    { id: 'nutri', name: 'Nutrient mixing', cost: 180, days: 3, sk: 0.08, cap: 0.08, txt: 'Additives, ratios and when to use them. Unlocks root starters, silica, kelp and humic in their recipes.' },
    { id: 'ipm', name: 'Pest and disease (IPM)', cost: 220, days: 3, sk: 0.05, cap: 0.05, unlock: 'pests', txt: 'Scouting, sprays and beneficial bugs. They treat garden pests on their rounds.' },
    { id: 'climate', name: 'Climate and VPD', cost: 280, days: 4, sk: 0.06, cap: 0.07, unlock: 'climate', txt: 'Reading VPD and setting day and night targets. They keep the room on target each round.' },
    { id: 'hydro', name: 'Hydro and coco', cost: 260, days: 4, sk: 0.06, cap: 0.06, txt: 'Reservoirs, run-off and high-frequency feeding. Fewer mistakes with inert media.' },
    { id: 'master', name: 'Master grower', cost: 900, days: 10, sk: 0.1, cap: 0.15, need: 3, txt: 'The full course. Needs three other courses first. Opens the top of the skill range.' }
  ];
  const DUTY = [
    ['water', 'Water and feed', 'drop', 'Checks every pot at 06:00 and 18:00 and waters when it needs it.'],
    ['feed', 'Write the feed recipes', 'flask', 'Mixes each plant\'s own recipe. Better skill = more of the catalogue, used at the right time.'],
    ['climate', 'Keep the climate on target', 'thermo', 'Sets day and night temperature and humidity for the plants\' stage, to keep VPD steady.'],
    ['pests', 'Treat garden pests', 'bug', 'Sprays or releases what you own when pests show up in the garden.'],
    ['away', 'Look after things while I\'m away', 'clock', 'Keeps doing rounds when the app is closed or you skip to the next morning.']
  ];
  const rank = sk => sk >= 0.9 ? 'Master' : sk >= 0.75 ? 'Expert' : sk >= 0.6 ? 'Skilled' : sk >= 0.45 ? 'Capable' : 'Beginner';

  function state(M) { return M.crew || null; }
  function hire(M, who) {
    const P = PEOPLE[who]; if (!P) return 'Unknown helper.';
    const old = M.crew; M.crewBench = M.crewBench || {};
    if (old) M.crewBench[old.who] = { sk: old.sk, cap: old.cap, xp: old.xp, courses: old.courses, rounds: old.rounds };
    const b = M.crewBench[who] || {};
    M.crew = { who, sk: b.sk || P.sk, cap: b.cap || P.cap, xp: b.xp || 0, courses: b.courses || [], rounds: b.rounds || 0, on: { water: 1, feed: 1, climate: P.traits.climate ? 1 : 0, pests: 0, away: 1 }, since: M.hour, paidDay: Math.floor(M.hour / 24), away: 0, rescueDay: -1, saves: 0, log: [] };
    if (b.courses && b.courses.includes('ipm')) M.crew.on.pests = 1;
    delete M.crewBench[who];
    return null;
  }
  function fire(M) { const c = M.crew; if (!c) return; M.crewBench = M.crewBench || {}; M.crewBench[c.who] = { sk: c.sk, cap: c.cap, xp: c.xp, courses: c.courses, rounds: c.rounds }; M.crew = null; }
  const wageOf = (c) => { const P = PEOPLE[c.who]; return Math.round((P.wage + (P.friend ? Math.max(0, (c.sk - P.sk) * 12) : 0)) * 10) / 10; };
  const can = (c, k) => { if (k === 'pests') return c.courses.includes('ipm') || c.sk >= 0.7; if (k === 'climate') return c.courses.includes('climate') || !!PEOPLE[c.who].traits.climate || c.sk >= 0.72; return true; };
  // feed knowledge 0-1, handed to the feed planner (expertFeed): basics below 0.5, additives from 0.5, the full kit from 0.8
  function feedLv(c) { const nut = c.courses.includes('nutri') ? 0.12 : 0; return clamp(c.sk + nut, 0, 1); }
  function onDuty(M) {
    const c = M.crew; if (!c) return false;
    if (c.away && M.hour < c.away) return false;
    const P = PEOPLE[c.who], d = Math.floor(M.hour / 24);
    if (P.traits.weekdays && d % 7 >= 5) return false;
    if (P.traits.leave && d % 91 >= 77) return false; // two weeks off a season
    return true;
  }
  function note(c, txt) { c.log.unshift({ h: c.lastH || 0, t: txt }); if (c.log.length > 30) c.log.length = 30; }
  function gain(c, n) { const P = PEOPLE[c.who]; c.xp += n; c.sk = Math.min(c.cap, c.sk + n * 0.0012 * P.learn * (1 - c.sk * 0.5)); }
  // one round of care across every area. ctx: { recipe(p, W, lv), water(W, p, r), light(p), climate(W, lv), spray(W) , rnd() }
  function round(M, worlds, ctx) {
    const c = M.crew; if (!c || !onDuty(M)) return null;
    const P = PEOPLE[c.who], T = P.traits, s = c.sk, rnd = ctx.rnd || Math.random, out = { watered: 0, fed: 0, missed: 0, fixed: [] };
    c.lastH = M.hour;
    if (T.forget && rnd() < T.forget * (1 - s)) { c.rounds++; note(c, 'Missed the round: overslept.'); out.missed = 1; return out; }
    for (const [W, where] of worlds) {
      if (!W) continue;
      for (const p of W.plants || []) {
        if (p.health <= 0 || !p.rz) continue;
        const wf = p.rz.water / p.rz.cap, hydro = p.mk === 'hydro';
        const med = hydro ? (T.hydro || 1) : p.mk === 'coco' ? (T.coco || 1) : (T.soil || 1), sk = clamp(s * med, 0, 1);
        if (c.on.water) {
          const thr = hydro ? 0.62 : 0.3 + 0.12 * sk + (T.early || 0);
          let go = wf < thr;
          if (go && rnd() < (1 - sk) * 0.18) { go = false; out.missed++; }
          if (!go && !hydro && wf > 0.7 && rnd() < (1 - sk) * 0.05) go = true; // a beginner sometimes waters a pot that is still wet
          if (go) { const r = ctx.recipe(p, W, c.on.feed ? feedLv(c) : null); if (T.heavy && r.ec) r.ec *= T.heavy - (sk - P.sk) * 0.2; ctx.water(W, p, r); out.watered++; if (r.ec > 0.3) out.fed++; }
        }
        if (T.green && p.health < 95 && p.health > 20) p.health = Math.min(100, p.health + 0.4);
      }
      if (c.on.pests && can(c, 'pests') && W.outdoor && ctx.spray) { const did = ctx.spray(W); if (did) out.fixed.push(did); }
    }
    if (c.on.climate && can(c, 'climate') && ctx.climate) { const did = ctx.climate(M, s); if (did) out.fixed.push(did); }
    c.rounds++; gain(c, 1 + out.watered * 0.3);
    const bits = [out.watered ? `watered ${out.watered}${out.fed ? ` (fed ${out.fed})` : ''}` : 'checked every pot', out.missed ? `missed ${out.missed}` : '', ...out.fixed].filter(Boolean);
    note(c, bits.join(' · '));
    return out;
  }
  // wages come out once a day. If you can't pay, they stop working until you can.
  function payday(M) {
    const c = M.crew; if (!c) return null; const d = Math.floor(M.hour / 24); if (d <= c.paidDay) return null;
    const days = d - c.paidDay; c.paidDay = d; const w = wageOf(c) * days;
    if (M.money < w) { c.unpaid = (c.unpaid || 0) + days; return { short: true, w }; }
    M.money -= w; M.spent = (M.spent || 0) + w; c.unpaid = 0; c.paid = (c.paid || 0) + w; return { w };
  }
  function course(M, id) {
    const c = M.crew, C = COURSES.find(x => x.id === id); if (!c || !C) return 'No helper.';
    if (c.courses.includes(id)) return 'Already done.';
    if (C.need && c.courses.length < C.need) return `Needs ${C.need} other courses first.`;
    if (c.away && M.hour < c.away) return 'They are away on a course already.';
    if (M.money < C.cost) return `Costs $${C.cost}.`;
    M.money -= C.cost; M.spent = (M.spent || 0) + C.cost; c.courses.push(id); c.away = M.hour + C.days * 24; c.cap = Math.min(1, c.cap + C.cap); c.sk = Math.min(c.cap, c.sk + C.sk);
    if (C.unlock) c.on[C.unlock] = 1;
    note(c, `Off to the ${C.name} course for ${C.days} days.`);
    return null;
  }
  window.CREW = { PEOPLE, COURSES, DUTY, rank, state, hire, fire, wageOf, can, feedLv, onDuty, round, payday, course, gain, note };
  // the cast for cut scenes and calls
  if (window.CINE) for (const k in PEOPLE) CINE.CAST[k] = CINE.CAST[k] || { name: PEOPLE[k].name, role: PEOPLE[k].role, col: PEOPLE[k].col, hair: 'short' };
  if (window.COMIC && COMIC.LOOK) for (const k in PEOPLE) COMIC.LOOK[k] = COMIC.LOOK[k] || PEOPLE[k].look;
})();

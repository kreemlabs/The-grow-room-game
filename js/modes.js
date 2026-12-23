/* v1.51 play modes. Story and Free play are the two ways to play; Free play is Guided or Hardcore.
   Guided:   every ideal range, plus early warnings that speak up before the plant is hurt (tips() below).
   Hardcore: readings and what your own eyes see, nothing else. The game never says what is wrong, what is short,
             when to water or when to pick. plain() rewrites the sim's own log lines so they don't give it away either.
   ui.js sets MODES.hard; it is only ever true in Free play. */
(function () {
  const f1 = v => (Math.round(v * 10) / 10).toString(), f0 = v => Math.round(v).toString();

  /* ---------- Hardcore: log lines become what you would actually notice ---------- */
  // [pattern, replacement or null to stay silent, level]
  const PLAIN = [
    [/^Deep water culture without an air pump/, null],
    [/^(.*?): the seed rotted in the ground.*$/, '$1: nothing ever came up. The seed is gone.', 'info'],
    [/^(.*?): grey mould \(Botrytis\) in the (\w+)\. Lost about 18% of the crop.*$/, '$1: part of the $2 went grey-brown and soft. You threw out about 18% of the crop.', 'info'],
    [/^(.*?): heavy colas flopped over.*$/, '$1: the tops fell over in the night and some stems kinked. About 6% was lost.', 'info'],
    [/^(.*? has died)\. Check its last issues.*$/, '$1.', 'bad'],
    [/is a male tree: it keeps flowering/, null],
    [/is (a MALE|female|a hermaphrodite)/, null],
    [/is throwing male flowers/, null],
    [/follows another .* crop in spot|follows beans or peas/, null],
    [/^(.*?): storm winds snapped branches.*$/, '$1: storm winds snapped branches.', 'warn'],
    [/^Heat wave: (about .*? or more)\..*$/, 'Forecast: $1.', 'info'],
    [/^Frost warning: (tonight drops to .*? °C)\..*$/, 'Forecast: $1.', 'info'],
    [/^(A wet spell is coming: .*?)\..*$/, '$1.', 'info'],
    [/^Nursery: (.*?) is damping off.*$/, 'Nursery: a $1 seedling has thinned and folded over at the soil line.', 'info'],
    [/^Nursery: .* has filled its plug/, null],
    [/^(Nursery: the .*? cutting has rooted)\..*$/, '$1.', 'good'],
    [/^(Nursery: the .*? cutting wilted and died) before.*$/, '$1.', 'bad'],
    [/^(.*? potted up into .*?)\. .*$/, '$1.', 'info'],
    [/^(.*?): planted out of season\..*$/, null],
    [/^(.*?): the stem tore instead of cutting cleanly\..*$/, '$1: the stem tore instead of cutting cleanly.', 'info'],
    [/^(.*?): the string slipped and a branch snapped\..*$/, '$1: the string slipped and a branch snapped.', 'info'],
    [/^(.*?): the plant wire is biting.*$/, null],
  ];
  // whole sentences that only exist to advise
  const ADVICE = /(chicken wire|hardware cloth|cage seedlings|electric fence|stop this|keeps? them off|you should|make sure|check (for|the)|\bneeds?\b|drop rh|add airflow|water early|put up shade|\bstake\b|buy (one|a)\b|wean it|vent it)/i;
  function plain(text, level) {
    for (const [re, to, lv] of PLAIN) if (re.test(text)) return to == null ? null : [text.replace(re, to), lv || 'info'];
    if (level === 'bad' || level === 'warn') { const keep = String(text).split(/(?<=[.!?])\s+/).filter(s => !ADVICE.test(s)); return keep.length ? [keep.join(' '), level] : null; }
    return [text, level];
  }

  /* ---------- Hardcore: a leaf tissue test, the way a real lab reports it (percent of dry weight, no verdict) ---------- */
  const TISSUE = { cost: 35, hours: 48, scale: { n: 4.4, p: 0.48, k: 3.4, ca: 2.1 }, name: { n: 'Nitrogen (N)', p: 'Phosphorus (P)', k: 'Potassium (K)', ca: 'Calcium + magnesium' } };
  function sample(p, hour) { const v = {}; for (const k in TISSUE.scale) v[k] = +(Math.min(1.25, p.st[k]) * TISSUE.scale[k]).toFixed(2); (p.tis = p.tis || []).push({ at: hour, due: hour + TISSUE.hours, day: Math.floor(p.ageH / 24) + 1, v }); if (p.tis.length > 6) p.tis.shift(); }
  const results = (p, hour) => (p.tis || []).filter(t => hour >= t.due);
  const pending = (p, hour) => (p.tis || []).find(t => hour < t.due) || null;

  /* ---------- Guided: warnings that come before the damage. Each is [level, title, text]; titles route to a fix (ui.js fixFor) ---------- */
  function tips(G, p, x) { // x: { S, env, C, lightDist, money }
    const out = [], S = x.S, env = x.env, C = x.C || {}, R = G.room, r = p.rz || {}, st = p.stress || {}, out2 = (l, t, b) => out.push([l, t, b]);
    if (p.health <= 0 || p.dormant || SIM.sprouting(p)) return out;
    const hyd = p.mk === 'hydro', wf = r.cap ? r.water / r.cap : 1, ec = SIM.rzEC(p), [plo, phi] = S.ph[p.mk], bloom = p.stage === 'flower' || p.stage === 'fruit', days = p.ageH / 24;
    const fine = ['n', 'p', 'k', 'ca'].every(k => p.st[k] >= 0.8);
    // roots: pH, salt and food are caught while the leaves still look perfect
    if (fine && r.ph != null && (r.ph < plo - 0.05 || r.ph > phi + 0.05)) out2('warn', 'Root pH out of range: food will lock out', `Root-zone pH is ${f1(r.ph)}; it feeds best at ${plo}–${phi}. Leaves still look fine, but a deficiency follows in a week or two. Set the feed to pH ${f1((plo + phi) / 2)} for the next few waterings.`);
    if (!st.salt && ec > env.ec[1] + 0.25 && !(p.mk === 'soil' && days < 30)) out2('warn', 'Salt is building up: nutrient burn next', `Root EC is ${f1(ec)}, over the ${env.ec[1]} it likes now. Give one plain watering to runoff, then feed a little weaker.`);
    const low = ['n', 'p', 'k', 'ca'].filter(k => p.st[k] >= 0.8 && p.st[k] < 0.9 && r.ph >= plo - 0.05 && r.ph <= phi + 0.05)[0];
    if (low) out2('info', `${{ n: 'Nitrogen', p: 'Phosphorus', k: 'Potassium', ca: 'Calcium and magnesium' }[low]} running down: deficiency ahead`, `Still healthy, but its reserve is at ${f0(p.st[low] * 100)}%. ${low === 'ca' ? 'Add Cal-Mag, and keep the air from getting too humid so it can drink.' : `Feed at EC ${env.ec[0]}–${env.ec[1]} next time.`}`);
    // water: too soon is as bad as too late
    if (!hyd && p.wetH > 24 && !st.overwater) out2('warn', 'Pot has stayed wet: overwatering ahead', `It has been soaked for about ${Math.round(p.wetH / 24 * 10) / 10} days. Hold off until it is near ${p.mk === 'coco' ? 60 : 40}%: roots need air as much as water.`);
    if (!hyd && !C.drip && x.dry > 0.0005 && wf >= 0.38 && wf < 0.7) { const h = (wf - 0.35) / x.dry; if (h > 1 && h < 36) out2('info', `Next watering in about ${h < 20 ? f0(h) + ' h' : 'a day'}`, `It is at ${f0(wf * 100)}% and drying about ${f0(x.dry * 2400)}% a day. Water at around 35%.`); }
    if (hyd && R && R.t > 25 && !C.chill) out2('warn', 'Warm reservoir: root rot risk', `The room is ${f1(R.t)} °C and the water follows it. Above about 24 °C it holds little oxygen. Cool the room or add a water chiller.`);
    if (!C.ph && (p.mk === 'coco' || hyd)) out2('info', 'Get a pH meter for the feed', `${hyd ? 'Hydro' : 'Coco'} has little buffer, so pH drifts fast, and test drops are only good to ±0.5.`);
    // light
    if (!G.outdoor && p.lit) {
      if (!st.light && p.dist > 0 && p.dist < 25) out2('warn', 'Light is very close to the tops', `Only ${f0(p.dist)} cm. It grows into the lamp from here: raise the light before the tops bleach.`);
      else if (!st.light && p.ppfd > env.ppfd[1] + 60) out2('info', 'Light is on the strong side', `${f0(p.ppfd)} PPFD; it likes ${env.ppfd[0]}–${env.ppfd[1]} at this stage and bleaches above ${env.ppfd[2]}.`);
      const T = SIM.tent(G); if (T && p.height + SIM.potH(p) > T.h - 55 && !p.train.scrog) out2('warn', 'Running out of headroom under the light', `The tops are ${f0(Math.max(0, T.h - p.height - SIM.potH(p)))} cm from the roof. Tie it down or bend the tallest tops now.`);
    }
    // air
    if (!G.outdoor && !C.air) out2('info', 'Still air in the tent: mildew risk', 'Damp pockets sit around the leaves. A clip fan or oscillating fan is cheap protection, and it thickens stems.');
    if (bloom && S.risks && S.risks.botrytis && p.mold > 0.6 && p.mold <= 1.5) out2('warn', 'Mould pressure is rising: dry the air', `The thick ${S.yield.part === 'flower' ? 'flowers' : 'fruit'} are staying damp. Get RH under 50%, move more air and thin the inside leaves this week.`);
    if (bloom && S.yield.part === 'flower' && !p.train.staked && !C.stake && !p.train.scrog && !p.flopped && p.yieldMass > 45 * Math.max(1, p.colas / 2)) out2('warn', 'Heavy tops: shape up some support', 'The colas are close to falling over. Stake them or hang them from yo-yos in the Train tab.');
    // what is coming
    const fd = S.photo && S.photo.flowerDays;
    if (p.stage === 'flower' && fd && S.yield.part === 'flower') { const left = fd - p.stageH / 24; if (left > 1 && left <= 12) out2('info', `Harvest window opens in about ${f0(left)} days`, `Ease the feed off now, keep RH near 45–50%${C.loupe ? ' and check the trichomes daily' : ', and get a loupe to read the trichomes'}.`); }
    const now = stageTip(p, S, env, G);
    if (now) out2('info', now[0], now[1]);
    return out;
  }
  function stageTip(p, S, env, G) {
    const t = `${env.temp[0]}–${env.temp[2]} °C`, rh = `${env.rh[0]}–${env.rh[1]}% RH`, ec = `EC ${env.ec[0]}–${env.ec[1]}`, air = G.outdoor ? '' : ` Hold ${t} and ${rh}.`;
    if (p.stage === 'veg') return ['This stage: build the frame', `${air.trim()} Feed ${ec}. Check the undersides of the lower leaves twice a week, and do any shaping before it flowers.`.trim()];
    if (p.stage === 'stretch') return ['This stage: it can double in height', `Finish training in the first 10 days, then leave it alone.${air} Move from grow feed to bloom feed.`];
    if (p.stage === 'flower' && S.yield.part === 'flower') return ['This stage: keep it dry and steady', `${air.trim()} Feed ${ec}. No hard pruning after week 3, and never interrupt the dark hours.`.trim()];
    if (p.stage === 'flower') return ['This stage: help it set fruit', `Even moisture matters most now: a dry spell drops flowers.${air} Feed ${ec}.`];
    if (p.stage === 'fruit') return ['This stage: feed the fruit', `Steady water and calcium stop black ends and splitting. Feed ${ec} with a fruit recipe, and pick ripe fruit often so more sets.`];
    return null;
  }

  window.MODES = { hard: () => false, plain, tips, TISSUE, sample, results, pending };
})();

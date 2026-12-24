/* Patients: you are a home medical horticulturist. People come to you through Dr Noor's clinic with a real complaint, you
   grow and make something for it, they try it for a few days and come back to say how it went.
   Data and rules only; ui.js draws the Patients tab and plays the scenes.
   What a remedy does comes from js/blend.js (BLEND.of / sides / conc), for blends and for single remedies alike.
   A visit: { need: effect id, say: [lines], no: side effects that would spoil it, g: lowest quality, ok / some: how they
   report back }. A patient never leaves angry and nothing expires: a remedy that misses means another try.
   Everything here follows real evidence at a gentle level: plants ease things beside a doctor's care, they don't cure. */
(function () {
  const H = 24;
  const col = (name, role, c, hair) => ({ name, role, col: c, hair });
  const CASTX = {
    noor: [col('Dr Noor Aziz', 'GP · Harbour Street Clinic', '#6fe0d0', 'long'), { skin: '#c08a62', hair: '#1d1512', style: 'long', top: 'coat', c1: '#eef3f2', c2: '#2c6f69', acc: '#6fe0d0', fem: 1 }],
    koh: [col('Grandad Koh', 'Jun\'s grandad · retired gardener', '#c9d38a', 'slick'), { skin: '#d8b08c', hair: '#dfe2e0', style: 'slick', top: 'flannel', c1: '#7a8450', c2: '#efe8d6', acc: '#c9d38a' }],
    ada: [col('Ada Okafor', 'Mara\'s daughter · baker', '#ffc98a', 'braid'), { skin: '#83553a', hair: '#1a120e', style: 'braid', top: 'tee', c1: '#f0e4d2', c2: '#3a2a20', acc: '#ffc98a', fem: 1 }],
    gus: [col('Gus Marlow', 'Night bus driver', '#8fb4ff', 'short'), { skin: '#e0b090', hair: '#7a6a5a', style: 'undercut', top: 'jacket', c1: '#2a3f6a', c2: '#c9d4e8', acc: '#8fb4ff', stubble: 1 }],
    ruth: [col('Ruth Adeyemi', 'Teacher · in chemotherapy', '#f2a0c8', 'bun'), { skin: '#6f4630', hair: '#c04a7a', style: 'bun', top: 'blazer', c1: '#a8486e', c2: '#f6ecf0', acc: '#f2a0c8', fem: 1 }],
    theo: [col('Theo Lindqvist', '19 · lives with epilepsy', '#a6b8ff', 'short'), { skin: '#ecc6a8', hair: '#c89a50', style: 'messy', top: 'hoodie', c1: '#46549a', c2: '#22284a', acc: '#a6b8ff' }],
    greta: [col('Greta Voss', 'Violin maker · arthritis', '#e0a070', 'long'), { skin: '#eac4a8', hair: '#d8d4cc', style: 'long', top: 'blazer', c1: '#6a4630', c2: '#f0e6d8', acc: '#e0a070', fem: 1 }],
    nell: [col('Nell Tan', 'Student nurse · exam year', '#9ee6a0', 'long'), { skin: '#e4ba94', hair: '#14100e', style: 'bangs', top: 'hoodie', c1: '#3f7a58', c2: '#1d3a2a', acc: '#9ee6a0', fem: 1 }],
    elias: [col('Elias Brandt', 'Former dancer · multiple sclerosis', '#d0a8ff', 'short'), { skin: '#c99a76', hair: '#2a1c14', style: 'curly', top: 'tee', c1: '#5a3f7a', c2: '#2a1c3a', acc: '#d0a8ff', stubble: 1 }],
    moth: [col('Moth', 'Poet · writes down dreams', '#ff9af0', 'messy'), { skin: '#d9b49a', hair: '#6a4ae0', style: 'messy', top: 'jacket', c1: '#3a1c4a', c2: '#ff9af0', acc: '#ff9af0', fem: 1 }],
  };
  if (window.CINE) for (const k in CASTX) CINE.CAST[k] = CASTX[k][0];
  if (window.COMIC && COMIC.LOOK) for (const k in CASTX) COMIC.LOOK[k] = CASTX[k][1];

  const THIN = [/ginger|turmeric|ginseng|feverfew|garlic/, 'takes a blood thinner. Ginger, turmeric, ginseng and feverfew can add to it.'];
  const SJ = [/st_john/, 'takes daily medicine. St John\'s wort stops many medicines from working.'];
  const DRIVE = 'drives for a living. Nothing that leaves the head foggy or dizzy.';
  /* ch: the story chapter (from 0) a patient arrives in. day: earliest day in a free game */
  const P = {
    koh: { ch: 2, day: 6, t: 'Grandad Koh hasn\'t slept', bg: 'home', avoid: [THIN, SJ], v: [
      { need: 'sleep', say: ['I wake at two. Then three. By four I am talking to the kettle.', 'My wife grew chamomile. I slept like a stone in those days.'], try: 'Chamomile, lemon balm, lavender or passionflower, as a tea or a blend.',
        ok: 'Six hours! Jun checked twice that I was breathing.', some: 'I still woke. But I went back. That is new.' },
      { need: 'nerves', say: ['Now I sleep, and I lie down worrying that I won\'t.', 'Something small for the evening. For the nerves, not the legs.'], try: 'Lemon balm, passionflower or holy basil. Gentle.',
        ok: 'I sat on the balcony and thought about nothing. Lovely nothing.', some: 'A bit quieter in here. The kettle misses me.' },
      { need: 'muscles', say: ['My knees want to visit the roof garden. The stairs disagree.', 'Something to rub in. My tablets stay as they are.'], try: 'A warming balm from the blend bench: chilli with calendula, aloe or sage. He is on a blood thinner, so check what goes in.',
        ok: 'I took the stairs. All of them. Tell Jun to stop crying.', some: 'Two floors before I had to sit. Last month it was none.' }],
      end: 'I grew medicine for forty years and forgot I could ask for some. Thank you.' },
    ada: { ch: 3, day: 10, t: 'A baker with burnt hands', bg: 'cafe', v: [
      { need: 'skin', say: ['Oven doors. Twenty trays a night. Look at these hands.', 'Nothing deep, the nurse checked. They just never get time to calm down.'], try: 'Calendula, aloe or chamomile, on the skin: a balm, a salve or a gel.',
        ok: 'They stopped stinging. I shaped four hundred rolls and didn\'t swear once.', some: 'Better by the weekend, worse by Monday. That\'s ovens for you.' },
      { need: 'sleep', say: ['I start at four, so I go to bed at seven. The sun is still up.', 'Something to switch me off without a heavy head at the oven.'], no: ['foggy'], try: 'Light calming flowers. She works beside hot ovens, so nothing that lingers.',
        ok: 'Out by half past seven. Up at three with a clear head.', some: 'I drift off, then the neighbours start. Closer, though.' }],
      end: 'You learned from my mother, didn\'t you? She used to smell like that balm. I should call her.' },
    gus: { ch: 4, day: 14, t: 'The driver with the headaches', bg: 'cafe', avoid: [[/kava|valerian/, DRIVE]], no: ['foggy', 'dizzy'], thc: 0, v: [
      { need: 'head', say: ['Every Thursday, like a nail behind the eye.', 'Dr Noor ruled out the bad stuff. I drive forty people home. I can\'t be drowsy.'], try: 'Feverfew or peppermint. He drives, so nothing foggy.',
        ok: 'Thursday came. The nail didn\'t.', some: 'Smaller nail. I\'ll take a smaller nail.' },
      { need: 'throat', say: ['New problem. "Move down inside please", nine hours a night.', 'My voice is gravel.'], try: 'Thyme or sage. Ginger or something sweet beside it does more.',
        ok: 'I announced every stop. Somebody clapped.', some: 'Still gravel, but finer gravel.' },
      { need: 'head', g: .65, say: ['The headaches are down to one a month. I want to keep it that way.', 'Same idea, your best batch.'], try: 'The same plants, grade B or better.',
        ok: 'Six weeks clear. My wife says I hum now.', some: 'One slipped through. I pulled over and it passed.' }],
      end: 'Ride free on the 41, any night you like. I mean it.' },
    ruth: { ch: 5, day: 20, t: 'Ruth can\'t keep food down', bg: 'home', avoid: [SJ], no: ['dizzy', 'strange'], doc: 'Her cancer team knows and agrees. They want a light hand with anything THC-rich.', v: [
      { need: 'stomach', say: ['Four rounds done, two to go. I teach nine-year-olds, I\'m tough.', 'But two days after each round, even water comes back up.'], try: 'Ginger and peppermint first. Good evidence, and gentle.',
        ok: 'Toast. I kept toast. I took a photo of the plate.', some: 'Half a slice stayed down. I\'m counting it.' },
      { need: 'nausea', say: ['The last round was worse. My team said to ask you about medical cannabis.', 'I need a clear head. I still mark homework.'], try: 'A cannabis remedy, not concentrated. Calm stomach, clear head.',
        ok: 'I got through round five and marked thirty books.', some: 'It took the edge off. That edge was sharp, so thank you.' },
      { need: 'appetite', say: ['I\'ve lost nine kilos and all interest in soup.', 'I want to want food again.'], try: 'A blend led by THC-rich cannabis, with something sweet or fresh beside it. Keep it light.',
        ok: 'I ate a whole curry. I cried. It was a very good curry.', some: 'I finished a yoghurt and thought about a second one.' }],
      end: 'The scan is clear. My class made you a card. There are thirty signatures and one drawing of a frog.' },
    theo: { ch: 6, day: 30, t: 'Eleven seizures in a month', bg: 'home', avoid: [SJ], thc: 0, doc: 'His hospital team is part of this. He keeps taking his medicine; the oil goes beside it, and they watch his bloods.', v: [
      { need: 'cbd', g: .45, say: ['I had eleven last month. My tablets stop most, not all.', 'The hospital said a CBD-rich plant might help. Almost no THC. It has to be clean.'], try: 'A CBD-rich plant with almost no THC, as an oil, gummies or a mild tincture. Cured flower is not for him.',
        ok: 'Seven. Seven this month. Mum wrote it on the fridge.', some: 'Nine. It\'s going the right way.' },
      { need: 'cbd', g: .65, say: ['Same again? They said keep every batch the same if you can.', 'I want to go back to college.'], try: 'The same kind of remedy, grade B or better. Steady matters most.',
        ok: 'Four! I sat through a whole lecture. It was boring. It was amazing.', some: 'Five. The doctor smiled at the chart.' },
      { need: 'cbd', g: .8, say: ['I\'ve got an exam in June. One more really good batch?', 'If it works I\'m taking up cooking. Knives and everything.'], try: 'Your cleanest batch: grade A.',
        ok: 'Two. Small ones. I made you a lasagne.', some: 'Three. And I passed the exam.' }],
      end: 'It didn\'t cure me. It gave me most of my days back. That\'s a lot of days.' },
    greta: { ch: 7, day: 26, t: 'The violin maker\'s hands', bg: 'home', v: [
      { need: 'muscles', say: ['Forty years carving maple. Now I can\'t open a jam jar.', 'A balm, please. I have enough pills to rattle.'], try: 'A blended balm. Warming chilli has real evidence for sore hands.',
        ok: 'I opened the jam. Then I opened every jar in the house.', some: 'My left hand says yes. The right is thinking about it.' },
      { need: 'pain', say: ['The mornings are the worst. An hour before my fingers bend.', 'My doctor is happy for me to try something stronger than a balm.'], try: 'CBD with a warming plant such as ginger or chilli, or turmeric.',
        ok: 'I held a chisel. I cut one perfect curl of maple.', some: 'Half an hour instead of an hour. I spent it in the garden.' },
      { need: 'nerves', say: ['I finished a violin. The first in three years.', 'They want me to play it in public. My hands are ready. I am not.'], try: 'Something calming that leaves her fingers sharp.', no: ['foggy', 'dizzy'],
        ok: 'I played. Badly. Everybody stood up.', some: 'I shook for the first page. Then the music took over.' }],
      end: 'There is a label inside the violin. It has your name on it, under mine.' },
    nell: { ch: 8, day: 18, t: 'Exam year', bg: 'cafe', avoid: [SJ], v: [
      { need: 'nerves', say: ['I know the anatomy. Then I sit down and forget my own name.', 'I read that St John\'s wort is good? I do take something every day.'], try: 'Lemon balm, passionflower or lavender. Not St John\'s wort: it clashes with her tablets.', no: ['foggy'],
        ok: 'I remembered all twelve cranial nerves. And my name.', some: 'My hands shook but the answers came.' },
      { need: 'focus', say: ['Night shifts on the ward, lectures at nine.', 'I need awake. Not buzzing. Awake.'], no: ['jitters'], try: 'Tea, rosemary or ginseng, with something calming or fresh. No jitters.',
        ok: 'I noticed a mistake on a chart. Me! They thanked me.', some: 'I only fell asleep on the bus. Progress.' }],
      end: 'I passed. When I\'m on the ward and someone asks about plants, I\'m sending them to you.' },
    elias: { ch: 9, day: 36, t: 'The dancer whose legs lock', bg: 'home', avoid: [SJ], no: ['dizzy'], doc: 'His neurologist already uses a cannabis medicine for this. He asked for the gentlest version.', v: [
      { need: 'spasm', say: ['My calves clench at night like they\'re still doing jumps.', 'I danced for twenty years. Now I count ceiling tiles.'], try: 'A blend of CBD-rich cannabis and an earthy plant such as ashwagandha. The cannabis part has the best evidence of anything here.',
        ok: 'They let go. I actually felt them let go.', some: 'Fewer. And shorter. I\'ve stopped dreading bedtime.' },
      { need: 'sleep', say: ['Legs are quieter. Now the head won\'t stop choreographing.'], try: 'A sleep remedy that won\'t leave him unsteady.',
        ok: 'Eight hours. I dreamed the whole second act.', some: 'Five hours, then tea, then two more.' },
      { need: 'spasm', g: .8, say: ['My students are putting on a show. I want to stand for the bow.', 'Ten seconds on my own legs. That\'s all.'], try: 'The same help, grade A.',
        ok: 'Forty seconds. I counted. I will always have counted.', some: 'Twelve seconds, and somebody\'s arm. I took it gladly.' }],
      end: 'They named the last dance after your street. It\'s a very odd title.' },
    lim: { ch: 11, day: 40, t: 'The inspector asks a favour', bg: 'cafe', v: [
      { need: 'stomach', say: ['This is not an inspection. I\'m off duty.', 'Three months of this bill and my stomach is a fist.'], try: 'Peppermint, ginger or chamomile.',
        ok: 'I ate lunch. Sitting down. Like a person.', some: 'The fist opened a little.' },
      { need: 'head', say: ['I read four hundred letters about the licence bill. From patients. Yours, mostly.', 'My head is splitting. I think that\'s partly shame.'], try: 'Peppermint or feverfew.',
        ok: 'Clear head. Clear enough to write a different report.', some: 'It\'s easing. The letters are still there. Good.' }],
      end: 'I can\'t accept gifts, so I paid. But I wanted you to know I kept the jar.' },
    moth: { ch: 4, day: 12, t: 'The poet who wants strange', bg: 'hangout', wild: 1, v: [
      { need: 'strange', say: ['I\'m not ill. I\'m stuck. Forty poems about rain.', 'Everyone brings you pain. I\'m bringing you boredom. Make me something odd.'], try: 'Concentrate a remedy twice or more on the blend bench, or find a strange pair. They asked for it, and they have the sofa ready.',
        ok: 'The rug explained time to me. I got six poems and an apology to my chair.', some: 'The lamp winked. Once. I\'ve written it down.' },
      { need: 'dream', say: ['I want to dream on purpose tonight. Notebook by the pillow.', 'A friend is staying over. I\'m wild, not stupid.'], try: 'A strange remedy that brings dreams.',
        ok: 'I flew over the docks and a heron read me my own ending.', some: 'I dreamed about queuing. It was a very vivid queue.' }],
      end: 'The book is called "What the Rug Said". You\'re on page one. No rain anywhere.' },
  };
  const ORDER = Object.keys(P);

  /* ---------- a remedy and a person ---------- */
  const plantsOf = it => [it.sp].concat((it.parts || []).map(x => x.sp)).filter(Boolean);
  const thcOf = id => { const S = window.SIM && SIM.species(id), t = S && S.traits; return S && /cannabis|hemp/i.test(S.id) && t && t.thc != null ? t : null; };
  const isCBD = id => /^hemp/.test(id) || (t => !!t && t.cbd >= 6 && t.thc <= 1.2)(thcOf(id));
  const hasTHC = it => plantsOf(it).some(id => { const t = thcOf(id); return t && !isCBD(id) && t.thc > 1.2; });
  // how much one course takes, by what it is
  const COURSE = { blend: 1, tea: 20, sleeptea: 20, digesttea: 20, goldenblend: 20, premtea: 20, dryherb: 20, tincture: 20, eo: 4, salve: 30, aloegel: 60, gummies: 10, cannoil: 30, cured: 6, preroll: 6, kief: 2, hash: 2, rosin: 2, rootpowder: 20, soap: 2, bathsoak: 100, herboil: 50 };
  const course = it => COURSE[it.prod] || 25;
  const MADE = it => !!it.prod && !!COURSE[it.prod];
  const fx = it => (window.BLEND && BLEND.of ? BLEND.of(it) : []) || [];
  const sides = it => (window.BLEND && BLEND.sides ? BLEND.sides(it) : []) || [];
  const strangeOf = it => fx(it).filter(e => BLEND.EFFECTS[e.id] && BLEND.EFFECTS[e.id].kind === 'strange').sort((a, b) => b.s - a.s);
  const needName = n => n === 'cbd' ? 'Fewer seizures' : n === 'strange' ? 'Something strange' : ((window.BLEND && BLEND.EFFECTS[n]) || {}).name || n;
  function strength(it, need) {
    const L = fx(it); if (need === 'strange') return strangeOf(it).reduce((m, e) => Math.max(m, e.s), 0);
    if (need === 'cbd') { const ids = plantsOf(it).filter(id => thcOf(id)); return ids.length && ids.every(isCBD) && /^(cannoil|gummies|tincture|blend)$/.test(it.prod) ? 0.9 : 0; }
    return L.filter(e => e.id === need).reduce((m, e) => Math.max(m, e.s), 0);
  }
  // why Dr Noor would stop this one, or '' (safety first: she always catches it, so nobody is ever hurt)
  function stop(id, it) {
    const D = P[id], ids = plantsOf(it);
    for (const [re, why] of D.avoid || []) if (ids.some(x => re.test(x)) || (re.test('st_john') && sides(it).includes('medclash'))) return `${CINE.CAST[id].name.split(' ')[0]} ${why}`;
    if (D.thc === 0 && hasTHC(it)) return id === 'gus' ? `${CINE.CAST[id].name.split(' ')[0]} ${DRIVE}` : 'THC can make seizures worse. It has to be a CBD-rich plant with almost no THC.';
    return '';
  }
  // great / some / none / strong (too much: the room turns odd for an hour, nobody is hurt)
  function judge(G, id, it) {
    const D = P[id], s = S(G).p[id], v = D.v[s.i]; if (!v) return { r: 'none', k: 0 };
    const q = it.q * Math.sqrt(PROC.fresh(G, it)), str = strength(it, v.need), k = str * (0.6 + 0.4 * q), no = (D.no || []).concat(v.no || []), sd = sides(it).filter(x => no.includes(x)), odd = strangeOf(it);
    if (!D.wild && (odd.length && odd[0].s >= 0.2 || sd.length)) return { r: 'strong', k, odd: odd[0], sd };
    if (k < 0.15) return { r: 'none', k };
    if (v.g && it.q < v.g - 0.001) return { r: 'some', k, low: 1 };
    return { r: k >= 0.34 ? 'great' : 'some', k };
  }

  /* ---------- state ---------- */
  function S(G) { const c = G.clinic || (G.clinic = { p: {}, help: 0, seen: 0, next: 0, q: [], ord: [], ordN: 0 }); return c; }
  const storyCh = G => { const c = G.camp; return c && c.lock && !c.done && G.play !== 'free' ? (c.seen ? c.ch : c.ch - 1) : null; };
  function open(G) { if (G.story && G.story.ch !== 'own') return false; const n = storyCh(G); return n != null ? n >= 2 : (G.harvests || []).length > 0 || G.hour > 5 * H; }
  function mayCome(G, id) {
    const D = P[id], n = storyCh(G); if (S(G).p[id]) return false;
    if (n != null) return D.ch <= n;
    return G.hour >= D.day * H || S(G).help >= 2 * ORDER.filter(k => P[k].day < D.day).length; // someone who helps quickly meets people sooner
  }
  const active = G => Object.entries(S(G).p).filter(([, s]) => s.st !== 'done');
  function tick(G) {
    if (G.street) migrate(G); // a co-op game that began before v1.69
    if (!open(G)) return; const c = S(G), h = G.hour % H;
    for (const [id, s] of active(G)) {
      if (s.st === 'try' && G.hour >= s.due && h >= 9 && h <= 20) { s.st = 'back'; c.q.push(['res', id]); }
      if (s.st === 'rest' && G.hour >= s.due && h >= 9 && h <= 20) { s.st = 'ask'; s.new = 1; SIM.log(G, `${CINE.CAST[id].name} is back: ${needName(P[id].v[s.i].need).toLowerCase()} this time. See Market › Patients.`, 'info'); }
    }
    if (h >= 9 && h <= 18 && G.hour >= (c.next || 0) && active(G).length < 4) {
      const id = ORDER.filter(k => mayCome(G, k) && !(k === 'lim' && storyCh(G) == null && G.rep < 10)).sort((a, b) => P[a].day - P[b].day)[0];
      if (id) { c.p[id] = { i: 0, st: 'ask', rel: 0, tries: 0, since: G.hour, log: [], new: 1 }; c.next = G.hour + (storyCh(G) != null ? 30 : 60 + 24 * Math.min(4, active(G).length)); c.q.push(['new', id]); SIM.log(G, `New patient: ${CINE.CAST[id].name}. ${P[id].t}.`, 'info'); }
    }
    if (h === 8) ordTick(G);
  }
  const lots = G => (G.stock || []).filter(it => MADE(it) && it.g >= course(it) - 0.01 && PROC.fresh(G, it) > 0);
  const fee = (G, id, it) => { const s = S(G).p[id]; return Math.round((40 + s.i * 25 + Math.min(60, G.rep || 0) * 0.6) * (0.5 + it.q)); };
  // hand a remedy over: they try it at home and come back in two days
  function give(G, id, u, free) {
    const c = S(G), s = c.p[id], it = (G.stock || []).find(x => x.u === +u); if (!s || s.st !== 'ask') return 'They are not waiting for a remedy right now.';
    if (!it || it.g < course(it) - 0.01) return 'There isn\'t enough of that for a full course.';
    const why = stop(id, it); if (why) return why;
    const j = judge(G, id, it), pay = free ? 0 : fee(G, id, it);
    s.st = 'try'; s.due = G.hour + 2 * H; s.res = { r: j.r, low: j.low || 0, odd: j.odd ? j.odd.id : '', side: (j.sd || [])[0] || '', it: it.name.split(' · ').slice(0, 2).join(' · '), free: free ? 1 : 0 }; delete s.new;
    it.g -= course(it); G.stock = G.stock.filter(x => x.g > 0.01);
    G.money += pay; G.earned = (G.earned || 0) + pay; G.sold = (G.sold || 0) + pay;
    SIM.log(G, `${CINE.CAST[id].name} took home ${s.res.it}${free ? ', free of charge' : ` for $${pay}`}. They'll tell you how it goes in two days.`, 'good');
    return { pay, name: s.res.it };
  }
  // they came back: apply the result, return what to show
  function settle(G, id) {
    const c = S(G), s = c.p[id], D = P[id]; if (!s || s.st !== 'back') return null;
    const R = s.res || { r: 'none' }, v = D.v[s.i], good = R.r === 'great' || R.r === 'some'; s.tries++; c.seen++;
    s.log.unshift({ i: s.i, r: R.r, it: R.it, h: G.hour }); s.res = null;
    if (!good) { s.st = 'ask'; return { R, v, i: s.i, done: false, good, rep: 0, xp: 5 }; }
    const i = s.i, rep = (R.r === 'great' ? 3 : 1) + (R.free ? 2 : 0), xp = R.r === 'great' ? 40 : 22; c.help++; if (R.r === 'great') c.great = (c.great || 0) + 1; if (R.free) c.free = (c.free || 0) + 1;
    s.rel += R.r === 'great' ? 1 : 0.6; s.i++; G.rep = Math.min(100, (G.rep || 0) + rep);
    const done = s.i >= D.v.length; if (done) { s.st = 'done'; s.doneH = G.hour; } else { s.st = 'rest'; s.due = G.hour + 2 * H; }
    return { R, v, i, done, good, rep, xp };
  }

  /* ---------- the clinic's own cannabis orders: the one legal place cannabis goes besides patients ---------- */
  const KIND = { cbd: ['CBD-rich', id => isCBD(id)], thc: ['THC-rich', id => !isCBD(id) && (thcOf(id) || {}).thc > 8], any: ['any strain', id => !!thcOf(id)] };
  const OPROD = { cured: ['cured flower', 'g', 11], cannoil: ['infused oil', 'mL', 1.5], gummies: ['infused gummies', 'pcs', 1.9] };
  function ordTick(G) {
    const c = S(G); c.ord = c.ord.filter(o => { if (G.hour < o.due) return true; SIM.log(G, 'The clinic found its cannabis order elsewhere. No hard feelings.', 'info'); return false; });
    if (G.hour < (c.ordH || 0) || c.ord.length >= 2) return;
    const live = [G, G.garden].flatMap(W => (W && W.plants) || []).filter(p => p.health > 0 && thcOf(p.sp)), has = (G.stock || []).some(it => thcOf(it.sp)); if (!live.length && !has) return; // only once you grow it
    const r = Math.random, cb = live.some(p => isCBD(p.sp)) || (G.stock || []).some(it => isCBD(it.sp)), th = live.some(p => !isCBD(p.sp)) || (G.stock || []).some(it => thcOf(it.sp) && !isCBD(it.sp));
    const kind = cb && th ? (r() < 0.5 ? 'cbd' : 'thc') : cb ? 'cbd' : r() < 0.6 ? 'any' : 'thc', pr = r() < 0.6 ? 'cured' : r() < 0.6 ? 'cannoil' : 'gummies', big = 1 + (G.rep || 0) / 40, amt = Math.round((pr === 'cured' ? 15 + r() * 25 : pr === 'cannoil' ? 100 + r() * 150 : 40 + r() * 60) * big / 5) * 5, gi = r() < 0.4 ? 0 : r() < 0.7 ? 1 : 2, grade = 'CBA'[gi];
    c.ord.push({ id: ++c.ordN, kind, prod: pr, amt, unit: OPROD[pr][1], grade, pay: Math.round(amt * OPROD[pr][2] * (1 + gi * 0.3) * (0.9 + r() * 0.25)), due: G.hour + 120 * H }); c.ordH = G.hour + (4 + Math.floor(r() * 4)) * H;
    SIM.log(G, `Dr Noor's clinic would like ${amt} ${OPROD[pr][1]} of ${OPROD[pr][0]}, ${KIND[kind][0]}. See Market › Patients.`, 'info');
  }
  const ordLots = (G, o) => (G.stock || []).filter(it => it.prod === o.prod && KIND[o.kind][1](it.sp) && it.q >= ORDERS.gradeQ(o.grade) - 0.001 && PROC.fresh(G, it) > 0);
  const ordHave = (G, o) => ordLots(G, o).reduce((a, it) => a + it.g, 0);
  function ordDeliver(G, id) {
    const c = S(G), o = c.ord.find(x => x.id === +id); if (!o) return 'That order is gone.'; if (ordHave(G, o) < o.amt - 0.01) return `The clinic needs ${o.amt} ${o.unit}, grade ${o.grade} or better.`;
    let need = o.amt; for (const it of ordLots(G, o).sort((a, b) => a.q - b.q)) { const t = Math.min(it.g, need); it.g -= t; need -= t; if (need <= 0.01) break; } G.stock = G.stock.filter(it => it.g > 0.01);
    G.money += o.pay; G.earned = (G.earned || 0) + o.pay; G.sold = (G.sold || 0) + o.pay; G.rep = Math.min(100, (G.rep || 0) + 2); c.ord = c.ord.filter(x => x !== o); c.sup = (c.sup || 0) + 1;
    SIM.log(G, `Delivered ${o.amt} ${o.unit} of ${OPROD[o.prod][0]} to the clinic for $${o.pay}.`, 'good'); return { pay: o.pay, o };
  }
  function ordDrop(G, id) { const c = S(G); c.ord = c.ord.filter(x => x.id !== +id); }

  /* ---------- saves from before v1.69: the back room is gone. Pay a fair price for what was in it. ---------- */
  function migrate(G) {
    const gone = /^(ember|greyresin|mothsalt|nightsyrup|velvet|static|drift|halo|saint|frostbase|sporedust|violetoil|bluglass|snowline|rosie|prism|gnome|kitty|quiet|lean|spice|breakthrough)(_\w+)?$/, bad = it => it.street || it.pre || gone.test(it.prod || '');
    let $ = 0; for (const it of G.stock || []) if (bad(it)) $ += (it.price || 0) * (0.4 + 0.9 * (it.q || 0)) * it.g;
    G.stock = (G.stock || []).filter(it => !bad(it));
    for (const b of G.batches || []) if (gone.test(b.rid)) for (const o of b.outs || []) $ += (o.price || 0) * (0.4 + 0.9 * (o.q || 0)) * o.g;
    G.batches = (G.batches || []).filter(b => !gone.test(b.rid));
    const E = G.procEq || {}; for (const [k, v] of [['backbench', 600], ['tabpress', 1800]]) if (E[k]) { $ += v; delete E[k]; }
    const had = G.street && (G.street.stage > 0 || (G.street.deals || []).length); delete G.street; if (G.opt) delete G.opt.nostreet;
    if (G.comps && G.comps.list) G.comps.list = G.comps.list.filter(c => c.type !== 'cup' || c.done || c.med);
    $ = Math.round($); if ($ > 0) { G.money += $; } if ($ > 0 || had) SIM.log(G, `The back room is closed for good.${$ > 0 ? ` You were paid $${$} for what was in it.` : ''} Dr Noor's patients need you more: Market › Patients.`, 'info');
    return $;
  }

  window.CLINIC = { P, ORDER, S, open, active, tick, lots, course, fee, stop, judge, give, settle, needName, strangeOf, plantsOf, isCBD, hasTHC, migrate, KIND, OPROD, ordHave, ordDeliver, ordDrop, storyCh };
})();

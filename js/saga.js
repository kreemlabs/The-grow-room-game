/* The long story: six acts after the Halcyon tutorial, a home that grows with each act, choices that change
   later scenes and the ending, and small favours for each friend. Data only: ui.js plays it.
   Choice beat: { who, line, key, choice: [[label, value, hint], ...], branch: { value: [beats] } }
   An act's intro can be a function of the choices so far (f) so scenes change with what you picked. */
(function () {
  /* new face: the council inspector who turns up in Acts V and VI */
  if (window.CINE) CINE.CAST.lim = { name: 'Hana Lim', role: 'Council inspector', col: '#9ad1ff', hair: 'bun' };
  if (window.COMIC && COMIC.LOOK) COMIC.LOOK.lim = { skin: '#d9a982', hair: '#101418', style: 'bun', top: 'blazer', c1: '#2c3e52', c2: '#e8eef2', acc: '#9ad1ff', fem: 1 };

  /* ---------- home: where you grow, one step up per act ---------- */
  const HOME = [
    { name: 'The flat', sub: 'One 4 × 4 tent in the corner', space: null, bg: 'room' },
    { name: 'Spare room', sub: 'Two 4 × 4 tents side by side', space: 'r2x4', bg: 'spare' },
    { name: 'Rented unit', sub: 'Insulated 3 × 3 m grow room', space: 'r300', bg: 'unit' },
    { name: 'Commercial floor', sub: 'Flower room, 12 sites', space: 'r460', bg: 'floor' },
    { name: 'Warehouse', sub: 'Bay with 24 sites', space: 'wh24', bg: 'warehouse' },
  ];
  const MOVE = [null,
    [{ who: 'mara', line: 'Bigger flat, spare room, two tents. You earned the space.' }],
    [{ who: 'ines', line: 'A unit off the ring road. Insulated walls, its own power.' }, { who: 'you', line: 'A real grow room. No more tent zips.' }],
    [{ who: 'ines', line: 'The hotel money covers a commercial floor. Twelve sites.' }, { who: 'you', line: 'Rolling benches. Ceiling air. This is a business now.' }],
    [{ line: 'The growers you helped pool their money. A warehouse bay.' }, { who: 'you', line: 'Twenty-four sites. We fill it together.' }],
  ];
  const homeChars = { 1: 'mara', 2: 'ines', 3: 'ines', 4: 'priya' };
  function moveBeats(t) {
    const H = HOME[t], w = homeChars[t];
    return (MOVE[t] || []).map((b, i) => Object.assign({ scene: { bg: H.bg, chars: b.who === 'you' ? [['you', 200, 'smile', { s: .9 }]] : w && b.who ? [['you', 110, 'smile', { s: .72 }], [w, 290, 'smile', { s: .88 }]] : [] , seed: 30 + t }, cam: i ? null : { tent: true, zoom: 1.12, x: 0, y: 1 } }, b))
      .concat([{ scene: { bg: H.bg, chars: [], seed: 30 + t }, who: 'sys', line: `NEW HOME: ${H.name.toUpperCase()}`, show: { who: 'you', kicker: 'HOME UPGRADE', title: H.name, rows: [['Space', H.sub], ['Next', 'Hang lights on the new sites']] } }]);
  }

  /* ---------- the acts ---------- */
  const S = (bg, chars, extra) => Object.assign({ bg, chars: chars || [] }, extra || {});
  const ACTS = [
    { kick: 'ACT II', title: 'Going solo', sub: 'One tent. $2,000 to your name. No safety net.', home: 0,
      intro: () => [
        { scene: S('city', [], { fx: 'rain', seed: 5 }), line: 'Three weeks later.', fx: 'rain', cam: { tent: true, zoom: 1.15, x: 2, y: 1 } },
        { scene: S('screen', null, { head: 'SYSTEM', lines: ['OWNERSHIP TRANSFER COMPLETE', 'New owner: VERDANT CORP', 'All Halcyon staff report to HR'] }), who: 'sys', line: 'OWNERSHIP TRANSFER COMPLETE. NEW OWNER: VERDANT CORP.', fx: 'glitch' },
        { scene: S('office', [['verdant', 200, 'smirk', { s: .95 }]]), who: 'verdant', line: 'Halcyon belongs to Verdant now. Thank you for your service.' },
        { scene: S('city', [['mara', 210, 'sad', { s: .9 }]], { fx: 'rain', seed: 9 }), who: 'mara', line: 'They bought every room, every strain. I\'m out.', cam: { focus: 0, zoom: 1.12, x: -2, y: 0 } },
        { scene: S('door', [['you', 300, 'neutral', { s: .66 }], ['mara', 140, 'smile', { s: .9 }]], { seed: 2 }), who: 'mara', line: 'Don\'t look so worried. I kept one thing for you.' },
        { scene: S('hangout', [['mara', 300, 'smile', { s: .85 }]]), who: 'mara', line: 'A 4×4 tent, four lights and $500 on top of your savings. Grow anything.' },
        { scene: S('hangout', [['you', 110, 'serious', { s: .75 }], ['mara', 300, 'serious', { s: .85 }]]), who: 'mara', line: 'Sell it well. Build something they can\'t buy.' },
      ],
      obj: A => [['Plant your first crop', () => A.M().plants.length > 0 || A.hvs().length > 0], ['Bring in a harvest', () => A.hvs().length >= 1], ['Deliver a buyer order', () => (A.M().ordDone || 0) >= 1]],
      outro: () => ['ines', ['Ines Halloran, produce broker. I heard about your first delivery.', 'Reliable growers are rare. Let\'s talk soon.']] },

    { kick: 'ACT III', title: 'Reputation', sub: 'Every delivery is a promise.', home: 1,
      intro: () => [
        { scene: S('market', [['priya', 250, 'smile', { s: .95 }]]), who: 'priya', line: 'Night market\'s back. I\'ve got a stall and no grower.', cam: { focus: 1, zoom: 1.12, x: 2, y: -1 } },
        { scene: S('cafe', [['ines', 200, 'smile', { s: .95 }]]), who: 'ines', line: 'Or work with me. I take ten percent. My buyers pay more.' },
        { scene: S('cafe', [['ines', 300, 'neutral', { s: .8 }], ['priya', 110, 'smirk', { s: .86 }]]), who: 'you', line: 'Who sells your crop?', key: 'ally',
          choice: [['Ines, the broker', 'ines', '+5 rep now · bigger buyers'], ['Priya\'s stall', 'priya', '+$400 now · street fans']],
          branch: {
            ines: [{ scene: S('cafe', [['ines', 220, 'smile', { s: .95 }]]), who: 'ines', line: 'Smart. I\'ll start making calls tonight.' }],
            priya: [{ scene: S('market', [['priya', 220, 'smile', { s: .95 }]]), who: 'priya', line: 'Yes! Bring the good stuff Friday. Here\'s your float.' }],
          } },
        { scene: S('cafe', [['dex', 260, 'smirk', { s: .95 }]], { seed: 4 }), who: 'dex', line: 'So you\'re the one taking my orders. Enjoy it while it lasts.', fx: 'glitch' },
        { scene: S('spare', [['mara', 230, 'serious', { s: .9 }]], { seed: 3 }), who: 'mara', line: 'Blight is moving through the city. Keep the garden clean.', cam: { tent: true, zoom: 1.08, x: 0, y: 2 } },
      ],
      obj: A => [['Reach Known reputation (30)', () => (A.M().rep || 0) >= 30], ['Harvest from the garden', () => A.hvs().some(h => h.w === 'g')], ['Deliver 3 orders in a row on time', () => !!(A.M().badges || {}).streak3], ['Earn $5,000 in sales', () => (A.M().earned || 0) >= 5000]],
      outro: f => [f.ally === 'priya' ? 'priya' : 'ines', f.ally === 'priya' ? ['The stall sold out three Fridays running!', 'A hotel buyer tasted your stuff there. Ines wants a word.'] : ['Your name keeps coming up. A hotel chain asked about you.', 'I\'ll set up a meeting. Don\'t make me look bad.']] },

    { kick: 'ACT IV', title: 'Expansion', sub: 'The big buyers are watching.', home: 2,
      intro: f => [
        { scene: S('rain', [['dex', 200, 'sad', { s: .95 }]], { fx: 'rain' }), who: 'dex', line: 'Blight took half my unit. I need clean clones. Yours.', fx: 'rain', cam: { tent: true, zoom: 1.1, x: 0, y: 1 } },
        { scene: S('unit', [['you', 110, 'serious', { s: .75 }], ['dex', 290, 'sad', { s: .88 }]]), who: 'you', line: 'Help your rival?', key: 'dex',
          choice: [['Send him clones', 'help', 'Costs $300 · Dex owes you'], ['Let him sink', 'sink', '+5 rep · one less rival']],
          branch: {
            help: [{ scene: S('unit', [['dex', 220, 'surprised', { s: .95 }]]), who: 'dex', line: 'You actually did it. I won\'t forget this.' }],
            sink: [{ scene: S('rain', [['dex', 220, 'angry', { s: .95 }]], { fx: 'rain' }), who: 'dex', line: 'Fine. Remember this when Verdant calls you.', fx: 'glitch' }],
          } },
        { scene: S('lobby', [['ines', 200, 'smile', { s: .95 }]]), who: 'ines', line: f.ally === 'priya' ? 'You picked Priya\'s stall. Fair. The hotels still want you.' : 'The hotel group wants grade A and up, every week.', cam: { focus: 0, zoom: 1.12, x: -2, y: -2 } },
        { scene: S('lobby', [['ines', 200, 'serious', { s: .95 }]]), who: 'ines', line: 'Reach Trusted and ten deliveries. The contract is yours.' },
        { scene: S('unit', [['mara', 280, 'serious', { s: .88 }]], { seed: 8 }), who: 'mara', line: 'Push for quality. One A+ harvest gets you noticed.' },
      ],
      obj: A => [['Harvest an A+ crop', () => A.hvs().some(h => h.grade === 'A+')], ['Reach Trusted reputation (55)', () => (A.M().rep || 0) >= 55], ['Deliver 10 orders', () => (A.M().ordDone || 0) >= 10], ['Earn $25,000 in sales', () => (A.M().earned || 0) >= 25000]],
      outro: () => ['ines', ['Contract signed. You supply the hotels now.', 'Someone else noticed. Verdant called Mara.']] },

    { kick: 'ACT V', title: 'Pressure', sub: 'Verdant stops asking nicely.', home: 3,
      intro: () => [
        { scene: S('screen', null, { head: 'CITY COUNCIL', lines: ['GROWER LICENCE BILL', 'Sponsor: VERDANT CORP', 'Inspections start this month'], col: '#9ad1ff' }), who: 'sys', line: 'COUNCIL BILL: EVERY GROWER NEEDS A LICENCE.', fx: 'glitch' },
        { scene: S('office', [['verdant', 200, 'smirk', { s: .95 }]]), who: 'verdant', line: 'Licences. Inspections. Small growers won\'t keep up.' },
        { scene: S('floor', [['mara', 220, 'serious', { s: .92 }]], { seed: 6 }), who: 'mara', line: 'Kessler offered me my old rooms back. Double pay.', cam: { focus: 0, zoom: 1.14, x: 2, y: -2 } },
        { scene: S('floor', [['you', 110, 'serious', { s: .75 }], ['mara', 290, 'neutral', { s: .88 }]], { seed: 6 }), who: 'mara', line: 'Give me a reason to stay.', key: 'mara',
          choice: [['Make her a partner', 'partner', 'Costs $2,000 · Mara stays'], ['Let her go', 'go', 'Keep the cash · Mara joins Verdant']],
          branch: {
            partner: [{ scene: S('floor', [['mara', 220, 'smile', { s: .95 }]], { seed: 6 }), who: 'mara', line: 'Partner. I like the sound of that.' }],
            go: [{ scene: S('city', [['mara', 220, 'sad', { s: .92 }]], { fx: 'rain', seed: 12 }), who: 'mara', line: 'No hard feelings. Watch your back.', fx: 'rain' }],
          } },
        { scene: S('floor', [['lim', 230, 'neutral', { s: .95 }]], { seed: 6 }), who: 'lim', line: 'Hana Lim, council inspections. Your floor is on my list.' },
        { scene: S('floor', [['lim', 230, 'serious', { s: .95 }]], { seed: 6 }), who: 'lim', line: 'Healthy plants, clean records. That\'s all I check.' },
      ],
      obj: A => [['Pass inspection: 4+ plants, all above 80% health', () => { const P = A.M().plants.filter(p => p.health > 0); return P.length >= 4 && P.every(p => p.health >= 80); }], ['Reach Renowned reputation (80)', () => (A.M().rep || 0) >= 80], ['Deliver 20 orders', () => (A.M().ordDone || 0) >= 20], ['Earn $60,000 in sales', () => (A.M().earned || 0) >= 60000]],
      outro: () => ['lim', ['Clean floor. Healthy plants. You pass.', 'The licence hearing is next week. Your voice would carry.']] },

    { kick: 'ACT VI', title: 'The hearing', sub: 'Small growers, one voice.', home: 4,
      intro: f => {
        const pub = [{ scene: S('hall', [['you', 200, 'serious', { s: .95 }]]), who: 'you', line: 'Small growers feed this city. Don\'t licence us out.' },
          { scene: S('hall', [['jun', 110, 'smile', { s: .82 }], ['priya', 290, 'smile', { s: .86 }]]), who: 'priya', line: 'That\'s our grower! Say it again!' }];
        if (f.mara === 'partner') pub.push({ scene: S('hall', [['mara', 200, 'serious', { s: .95 }]]), who: 'mara', line: 'Halcyon\'s old logs back every word. I brought copies.' });
        pub.push({ scene: S('hall', [['verdant', 200, 'angry', { s: .95 }]]), who: 'verdant', line: 'You\'ve made this personal. So be it.', fx: 'glitch' });
        return [
          { scene: S('hall', [['lim', 200, 'neutral', { s: .95 }]]), who: 'lim', line: 'The council hears the licence bill today.', cam: { tent: true, zoom: 1.12, x: 0, y: 1 } },
          { scene: S('hall', [['verdant', 200, 'smile', { s: .95 }]]), who: 'verdant', line: 'Licences keep standards high. Verdant welcomes them.' },
          { scene: S('hall', [['you', 200, 'serious', { s: .92 }]]), who: 'you', line: 'Your turn at the microphone.', key: 'stand',
            choice: [['Speak up', 'public', '+10 rep · Verdant notices'], ['Pay and stay quiet', 'quiet', 'Licence fee $1,500 · no drama']],
            branch: { public: pub, quiet: [{ scene: S('hall', [['lim', 200, 'neutral', { s: .95 }]]), who: 'lim', line: 'Fee received. You\'re licensed.' }, { scene: S('hall', [['verdant', 200, 'smirk', { s: .95 }]]), who: 'verdant', line: 'Sensible. I like sensible people.' }] } },
          { scene: S('warehouse', [['ines', 200, 'smile', { s: .95 }]]), who: 'ines', line: 'Now fill that bay. Big harvests, more friends, more buyers.' },
        ];
      },
      obj: A => [['Be close friends with 3 people', () => A.close() >= 3], ['Bring in 3 harvests at grade A or better', () => A.hvs().filter(h => h.grade === 'A' || h.grade === 'A+').length >= 3], ['Deliver 30 orders', () => (A.M().ordDone || 0) >= 30], ['Earn $120,000 in sales', () => (A.M().earned || 0) >= 120000]],
      outro: () => ['verdant', ['Mr Kessler here. Let\'s stop fighting.', 'Come to the tower. Bring a pen.']] },

    { kick: 'FINALE', title: 'The offer', sub: 'Everything has a price. Or does it?', finale: true, home: 4,
      intro: (f, A) => {
        const b = [
          { scene: S('boardroom', [['verdant', 200, 'smile', { s: .95 }]]), who: 'verdant', line: 'We\'ve watched you grow. Impressive numbers.', fx: 'glitch', cam: { tent: true, zoom: 1.2, x: 0, y: 0 } },
          { scene: S('boardroom', [['verdant', 200, 'smirk', { s: .98 }]]), who: 'verdant', line: '$250,000 for everything. Buyers, brand, the warehouse.' },
        ];
        b.push(f.dex === 'help'
          ? { scene: S('boardroom', [['verdant', 300, 'neutral', { s: .72 }], ['dex', 110, 'serious', { s: .9 }]]), who: 'dex', line: 'He offered me the same. I said no. I owe you.' }
          : { scene: S('boardroom', [['verdant', 300, 'smirk', { s: .72 }], ['dex', 110, 'smirk', { s: .9 }]]), who: 'dex', line: 'I already signed. Take it. Join the winners.' });
        b.push(f.mara === 'partner'
          ? { scene: S('warehouse', [['mara', 200, 'neutral', { s: .92 }]]), who: 'mara', line: 'Whatever you choose, partner, I\'m with you.', cam: { focus: 0, zoom: 1.14, x: 2, y: -2 } }
          : { scene: S('city', [], { fx: 'rain', seed: 18 }), line: 'Two floors up, Mara runs Verdant\'s research now.', fx: 'rain' });
        const expose = f.mara === 'partner' && f.stand === 'public';
        if (expose) b.push({ scene: S('warehouse', [['mara', 200, 'serious', { s: .92 }]]), who: 'mara', line: 'One more thing. Verdant faked its licence data. I can prove it.' });
        const ch = [['Sell to Verdant', 'sell', '$250,000 · lose the name'], ['Stay independent', 'stay', A.allies(f) >= 3 ? 'Your allies stand with you' : 'Go it alone']];
        if (expose) ch.push(['Expose Verdant', 'expose', 'Mara\'s proof · the risky one']);
        b.push({ scene: S('boardroom', [['you', 200, 'serious', { s: .95 }]]), who: 'you', line: 'My decision:', key: 'end', choice: ch });
        return b;
      }, obj: () => [] },
  ];

  /* ---------- what each choice does right away ---------- */
  const EFFECTS = {
    ally: { ines: { txt: 'Ines is your broker. +5 rep.', fn: (M, A) => { M.rep = Math.min(100, (M.rep || 0) + 5); A.friend('ines', 2); } },
      priya: { txt: 'Priya\'s stall paid a $400 float.', fn: (M, A) => { M.money += 400; A.friend('priya', 2); } } },
    dex: { help: { txt: 'You sent Dex clones ($300). He owes you.', fn: (M, A) => { M.money -= 300; A.friend('dex', 3); } },
      sink: { txt: 'Dex lost half his buyers. +5 rep.', fn: M => { M.rep = Math.min(100, (M.rep || 0) + 5); } } },
    mara: { partner: { txt: 'Mara is your partner ($2,000).', fn: (M, A) => { M.money -= 2000; A.friend('mara', 3); } },
      go: { txt: 'Mara went back to Verdant.', fn: () => { } } },
    stand: { public: { txt: 'You spoke at the hearing. +10 rep.', fn: (M, A) => { M.rep = Math.min(100, (M.rep || 0) + 10); A.friend('jun', 1); A.friend('priya', 1); } },
      quiet: { txt: 'Licence fee paid ($1,500).', fn: M => { M.money -= 1500; } } },
  };
  const CHOICE_TXT = { ally: { ines: 'Ines brokers your sales', priya: 'You sell at Priya\'s stall' }, dex: { help: 'You saved Dex from the blight', sink: 'You let Dex sink' }, mara: { partner: 'Mara became your partner', go: 'Mara went back to Verdant' }, stand: { public: 'You spoke at the hearing', quiet: 'You paid and stayed quiet' } };
  const allies = (f, A) => 1 + (f.dex === 'help' ? 1 : 0) + (f.mara === 'partner' ? 1 : 0) + (f.stand === 'public' ? 1 : 0) + (A && A.close() >= 3 ? 1 : 0);

  /* ---------- endings ---------- */
  const ENDINGS = {
    sold: { title: 'Sold', sub: 'Rich, and nameless.', beats: f => [
      { scene: S('office', [['verdant', 200, 'smile', { s: .95 }]]), who: 'verdant', line: 'A wise decision. Your buyers are ours now.' },
      f.mara === 'partner' ? { scene: S('warehouse', [['mara', 200, 'sad', { s: .92 }]]), who: 'mara', line: 'I hope it was worth it. I\'m going home.' } : { scene: S('city', [], { fx: 'rain', seed: 21 }), line: 'The money is real. The name is not yours any more.', fx: 'rain' },
      { scene: S('room', [['you', 200, 'neutral', { s: .9 }]]), who: 'you', line: 'One tent, one light. Feels like the start again.' }],
      reward: M => { M.money += 250000; M.rep = Math.max(0, (M.rep || 0) - 25); } },
    lone: { title: 'Lone grower', sub: 'Independent. Just about.', beats: f => [
      { scene: S('office', [['verdant', 200, 'angry', { s: .95 }]]), who: 'verdant', line: 'Your loss. The offer won\'t come twice.', fx: 'glitch' },
      { scene: S('warehouse', [['you', 200, 'serious', { s: .9 }]]), who: 'you', line: f.mara === 'partner' ? 'Fewer friends than I hoped. Mara stayed. That\'s enough.' : 'Fewer friends than I hoped. Still mine.' },
      { scene: S('warehouse', [['ines', 200, 'smile', { s: .95 }]]), who: 'ines', line: 'Independent and in demand. My favourite kind of grower.' }],
      reward: M => { M.rep = Math.min(100, (M.rep || 0) + 10); M.xp = (M.xp || 0) + 400; } },
    coop: { title: 'The co-op', sub: 'Many small growers. One name.', beats: f => [
      { scene: S('office', [['verdant', 200, 'angry', { s: .95 }]]), who: 'verdant', line: 'You think a few hobby growers can beat Verdant?', fx: 'glitch' },
      { scene: S('warehouse', [['jun', 70, 'smile', { s: .7 }], ['priya', 160, 'smile', { s: .76 }], ['sam', 250, 'smile', { s: .76 }], [f.dex === 'help' ? 'dex' : 'ines', 335, 'smirk', { s: .8 }]]), line: 'The whole crew turns up at the warehouse with their best plants.' },
      { scene: S('warehouse', [['you', 120, 'smile', { s: .8 }], [f.mara === 'partner' ? 'mara' : 'ines', 290, 'smile', { s: .9 }]]), who: f.mara === 'partner' ? 'mara' : 'ines', line: 'A growers\' co-op. Verdant can\'t buy all of us.' },
      { scene: S('market', [['priya', 200, 'smile', { s: .95 }]]), who: 'priya', line: 'Co-op stall, co-op label. Lines round the block.' }],
      reward: M => { M.money += 20000; M.rep = Math.min(100, (M.rep || 0) + 20); M.xp = (M.xp || 0) + 800; } },
    reborn: { title: 'Halcyon reborn', sub: 'You bought back where it began.', beats: () => [
      { scene: S('hall', [['lim', 200, 'serious', { s: .95 }]]), who: 'lim', line: 'Verdant\'s data was faked. The licence bill is withdrawn.' },
      { scene: S('screen', null, { head: 'NEWS', lines: ['VERDANT UNDER REVIEW', 'Halcyon division for sale', 'Bidders: one'], col: '#38ffb0' }), who: 'sys', line: 'VERDANT SELLS HALCYON. ONE BIDDER.', fx: 'glitch' },
      { scene: S('tower', [], { fx: 'rain' }), line: 'The tower lights come back on. Your badge works again.', fx: 'rain' },
      { scene: S('lab', [['you', 110, 'smile', { s: .78 }], ['mara', 290, 'smile', { s: .9 }]]), who: 'mara', line: 'Welcome home, boss. Night shift starts at nine.' }],
      reward: M => { M.money += 50000; M.rep = 100; M.xp = (M.xp || 0) + 1000; } },
  };
  const endingOf = (f, A) => f.end === 'sell' ? 'sold' : f.end === 'expose' ? 'reborn' : allies(f, A) >= 3 ? 'coop' : 'lone';

  /* ---------- favours: three small side quests per friend, one per friendship level ----------
     goal kinds: grow (living plant of a kind), harvest (n harvests of a kind since it started, grade at least g),
     visit (go to their place), lend (pay from the Story sheet), keep (all plants above hp for d days), orders, earn, clone, garden */
  const FAV = {
    jun: [
      { t: 'Balcony rescue', ask: ['Wind snapped my tomato. Can you start me a new one?', 'Any tomato. Plant it anywhere, I\'ll fetch it.'], k: { kind: 'grow', sp: ['tomato'] }, goal: 'Start a tomato plant', days: 10, thx: 'It\'s on the balcony. Staked twice this time.', cash: 120 },
      { t: 'Herbs for Mum', ask: ['Mum\'s cooking for the whole floor. She wants your herbs.'], k: { kind: 'harvest', sp: ['basil', 'mint', 'parsley', 'cilantro', 'coriander'], n: 1 }, goal: 'Harvest basil, mint or another herb', days: 14, thx: 'Mum says you can come to dinner. Every Sunday.', cash: 200 },
      { t: 'Rooftop entry', ask: ['Contest judges want one perfect plant.', 'Lend me your skills. 95% health, a month old.'], k: { kind: 'champ', hp: 95, days: 30 }, goal: 'Grow a plant to 95% health, 30+ days old', days: 21, thx: 'Your plant made the judges stop. We\'re a team.', cash: 400 },
    ],
    priya: [
      { t: 'Seed hunt', ask: ['I need a new chilli line. Grow me any pepper.', 'Three weeks old is enough to judge it.'], k: { kind: 'grow', sp: ['pepper', 'chili', 'chilli', 'habanero', 'jalapeno', 'cayenne'], age: 21 }, goal: 'Grow a chilli plant to 21 days', days: 18, thx: 'Good vigour. I\'m keeping seeds from this one.', cash: 150 },
      { t: 'Sauce test', ask: ['Sauce test day. I need your chillies, grade B or better.'], k: { kind: 'harvest', sp: ['pepper', 'chili', 'chilli', 'habanero', 'jalapeno', 'cayenne'], n: 1, g: 'B' }, goal: 'Harvest chillies at grade B or better', days: 30, thx: 'Batch twelve. Best yet. Your name\'s on the jar.', cash: 300 },
      { t: 'Fire festival', ask: ['Fire festival. Three harvests of anything grade A.', 'We go big or we go home.'], k: { kind: 'harvest', sp: null, n: 3, g: 'A' }, goal: 'Bring in 3 harvests at grade A or better', days: 40, thx: 'We sold out by nine. Legend.', cash: 600 },
    ],
    sam: [
      { t: 'Light leak', ask: ['My buds are loose and I don\'t know why.', 'Come over and look at my tent?'], k: { kind: 'visit', who: 'sam' }, goal: 'Visit Sam\'s closet tent', days: 10, thx: 'You were right. Light leak. Fixed.', cash: 100 },
      { t: 'Starter money', ask: ['A real tent is on sale. I\'m $300 short.', 'I\'ll pay you back. Promise.'], k: { kind: 'lend', amt: 300 }, goal: 'Lend Sam $300 (Story sheet)', days: 10, thx: 'Tent\'s up. And here\'s your money back, with interest.', cash: 450 },
      { t: 'Steady hands', ask: ['Teach me consistency. Show me a week with no drama.'], k: { kind: 'keep', hp: 80, d: 7, min: 3 }, goal: 'Keep 3+ plants above 80% for 7 days', days: 14, thx: 'Seven days, no drama. I wrote it all down.', cash: 300 },
    ],
    mara: [
      { t: 'Old notes', ask: ['I\'m sorting the old Halcyon notes.', 'Come to my room. I want your eyes on them.'], k: { kind: 'visit', who: 'mara' }, goal: 'Visit Mara\'s research room', days: 10, thx: 'Fresh eyes found two mistakes. Thank you.', cash: 150 },
      { t: 'Clone line', ask: ['Prove the clone method still works.', 'Harvest a plant grown from a cutting.'], k: { kind: 'clone' }, goal: 'Harvest a crop grown from a clone', days: 40, thx: 'Same vigour as the mother. The method holds.', cash: 350 },
      { t: 'The method', ask: ['Last test. One A+ harvest, the Halcyon way.'], k: { kind: 'harvest', sp: null, n: 1, g: 'A+' }, goal: 'Harvest an A+ crop', days: 45, thx: 'A+. You\'re better than I was.', cash: 700 },
    ],
    ines: [
      { t: 'Chef\'s sample', ask: ['A chef wants proof you\'re reliable.', 'Deliver two orders, any buyer.'], k: { kind: 'orders', n: 2 }, goal: 'Deliver 2 orders', days: 14, thx: 'The chef is impressed. So am I.', cash: 200 },
      { t: 'Garden fresh', ask: ['Restaurants love "garden grown" on the menu.', 'Bring me something from your garden.'], k: { kind: 'garden' }, goal: 'Harvest from the garden', days: 30, thx: 'It\'s on three menus already.', cash: 350 },
      { t: 'Shop opening', ask: ['My shop opens next month.', 'Earn $5,000 so I can stock your name.'], k: { kind: 'earn', amt: 5000 }, goal: 'Earn $5,000 in sales', days: 40, thx: 'Your shelf is the first thing people see.', cash: 800 },
    ],
    dex: [
      { t: 'Truce', ask: ['Come see my unit. No tricks.', 'Maybe we both learn something.'], k: { kind: 'visit', who: 'dex' }, goal: 'Visit Dex\'s warehouse', days: 10, thx: 'Your notes on my climate were... useful.', cash: 150 },
      { t: 'Blight watch', ask: ['Blight\'s back on my street.', 'Keep every plant above 75% for five days.'], k: { kind: 'keep', hp: 75, d: 5, min: 1 }, goal: 'Keep every plant above 75% for 5 days', days: 12, thx: 'Clean for five days. You\'re harder to beat than I thought.', cash: 300 },
      { t: 'Rival\'s respect', ask: ['Let\'s settle it. Three A-grade harvests.', 'Do it and I\'ll never call you a hobby grower again.'], k: { kind: 'harvest', sp: null, n: 3, g: 'A' }, goal: 'Bring in 3 harvests at grade A or better', days: 40, thx: 'Fine. You\'re a real grower. Don\'t tell anyone I said that.', cash: 600 },
    ],
  };

  window.SAGA = { HOME, ACTS, EFFECTS, CHOICE_TXT, ENDINGS, FAV, moveBeats, allies, endingOf };
})();

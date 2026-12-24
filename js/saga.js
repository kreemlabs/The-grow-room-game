/* The long story: sixteen chapters in five acts and a finale after the Halcyon tutorial, a home that grows with each act, choices that change
   later scenes and the ending, and small favours for each friend. Data only: ui.js plays it.
   Choice beat: { who, line, key, choice: [[label, value, hint], ...], branch: { value: [beats] } }
   A chapter's intro can be a function of the choices so far (f) so scenes change with what you picked. */
(function () {
  /* new face: the council inspector who turns up in the later acts */
  if (window.CINE) CINE.CAST.lim = { name: 'Hana Lim', role: 'Council inspector', col: '#9ad1ff', hair: 'bun' };
  if (window.COMIC && COMIC.LOOK) COMIC.LOOK.lim = { skin: '#d9a982', hair: '#101418', style: 'bun', top: 'blazer', c1: '#2c3e52', c2: '#e8eef2', acc: '#9ad1ff', fem: 1 };

  /* ---------- home: where you grow, one step up per act ---------- */
  const HOME = [
    { name: 'The flat', sub: 'One 4 × 4 tent in the corner', space: null, bg: 'room' },
    { name: 'Spare room', sub: 'Two 4 × 4 tents side by side', space: 'r2x4', bg: 'spare' },
    { name: 'Rented unit', sub: 'Insulated 4 × 3 m grow room', space: 'r300', bg: 'unit' },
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
    return (MOVE[t] || []).map((b, i) => Object.assign({ scene: { bg: H.bg, chars: b.who === 'you' ? [['you', 200, 'smile', { s: .9 }]] : w && b.who ? [['you', 110, 'smile', { s: .72 }], [w, 290, 'smile', { s: .88 }]] : [], seed: 30 + t }, cam: i ? null : { tent: true, zoom: 1.12, x: 0, y: 1 } }, b))
      .concat([{ scene: { bg: H.bg, chars: [], seed: 30 + t }, who: 'sys', line: `NEW HOME: ${H.name.toUpperCase()}`, show: { who: 'you', kicker: 'HOME UPGRADE', title: H.name, rows: [['Space', H.sub], ['Next', 'Hang lights on the new sites']] } }]);
  }

  /* ---------- v1.52: the chapters ----------
     You are a home medical horticulturist: people come to you for help (js/clinic.js), Dr Noor checks what you make. One mystery
     runs through it: a blight is emptying the city's herb shops just as Verdant launches a pill, and Mara carried a tin of
     medicinal seed out of Halcyon that doesn't catch it. A chapter: { act, title, sub, home, open: [areas], at: friend whose 3D room
     the scene plays in, intro(f, A), play: set piece after the intro, after(sc, f, A), goals(f), playEnd, outro(f, A, sc),
     clue, cash, gift / gain: { eq: [machines], raw: [plant, grams, quality], txt } given when it opens / ends, texts: [[hours after the start, who, text, replies]] }
     goals: { t, k, ... , go } are checked by goal() below against what has happened since the chapter began. */
  const S = (bg, chars, extra) => Object.assign({ bg, chars: chars || [] }, extra || {});
  const L = (who, line, scene, x) => Object.assign({ who, line }, scene ? { scene } : {}, x || {});
  const solo = (bg, who, e, x) => S(bg, [[who, 200, e, { s: .95 }]], x);
  const duo = (bg, a, ea, b, eb, x) => S(bg, [[a, 105, ea, { s: .78 }], [b, 290, eb, { s: .9 }]], x);
  const pay = (M, n) => Math.max(0, Math.round(Math.min(n, (M.money || 0) * .5)));
  const CLUES = {
    crate: { t: 'The returned crate', s: 'Spotted leaves. Every plug carries a Verdant label.', ic: 'crate' },
    spores: { t: 'Matching spores', s: 'Five sick herb farms, one identical spore. All five bought Verdant starts.', ic: 'spore' },
    nine: { t: 'The plant that stayed clean', s: 'Halcyon Nine stood in the blight and never caught it.', ic: 'leaf' },
    offer: { t: 'Kessler\'s message to Sam', s: 'Verdant was paying for pictures of one plant. Yours.', ic: 'phone' },
    ledger: { t: 'The shipping ledger', s: 'Sick starts left Verdant four weeks before the first farm fell ill, and a week before the pill launched.', ic: 'book' },
  };
  const clueBeat = (k, bg) => ({ who: 'sys', line: 'ADDED TO THE CASE FILE.', scene: S(bg || 'room', []), mood: 'mystery', sfx: 'clue', show: { who: 'ines', kicker: 'EVIDENCE', title: CLUES[k].t, rows: [], note: CLUES[k].s } });

  const ACTN = [['ACT I', 'First patients'], ['ACT II', 'Trust'], ['ACT III', 'Stronger medicine'], ['ACT IV', 'Pressure'], ['ACT V', 'The hearing'], ['FINALE', 'The offer']];
  const CHAPS = [
    /* ---- ACT I ---- */
    { act: 0, title: 'The last night', sub: 'Halcyon was sold at noon.', home: 0, cash: 50, mood: 'tense',
      intro: () => [
        L('sys', 'OWNERSHIP TRANSFER COMPLETE. NEW OWNER: VERDANT PHARMA.', S('screen', null, { head: 'SYSTEM', lines: ['OWNERSHIP TRANSFER COMPLETE', 'New owner: VERDANT PHARMA', 'All staff badges expire 00:00'] }), { fx: 'glitch', mood: 'tense' }),
        L('verdant', 'A plant is a messy way to make medicine. We make tidy ones. Thank you.', solo('office', 'verdant', 'smirk')),
        L('mara', 'They\'re not keeping the medicine rooms. They\'re clearing them.', solo('lab', 'mara', 'sad'), { mood: 'sad' }),
        L('you', 'Nine years of your strains?', duo('lab', 'you', 'surprised', 'mara', 'sad')),
        L('mara', 'All but one. I took this out of the vault an hour ago.', solo('lab', 'mara', 'serious'), { show: { who: 'mara', kicker: 'IN YOUR HANDS', title: 'A seed tin', rows: [['Label', 'HALCYON 9'], ['Seeds', '11']] } }),
        L('mara', 'People need what\'s in here. They search my bag. Nobody searches the apprentice.', solo('lab', 'mara', 'serious'), { mood: 'tense' }),
      ],
      play: 'sneak',
      after: sc => [
        L('', 'Outside. Rain, and nobody behind you.', S('tower', null, { figs: [['you', 250, 234, 44, true]], fx: 'rain' }), { fx: 'rain', mood: 'sad' }),
        sc >= .5 ? L('mara', 'Not one alarm. I knew I picked the right apprentice.', solo('city', 'mara', 'smile', { fx: 'rain', seed: 9 })) : L('mara', 'I heard the alarm. Is the tin safe? Good. That\'s all that counts.', solo('city', 'mara', 'sad', { fx: 'rain', seed: 9 })),
        L('mara', 'Keep it dry. Keep it quiet. We\'ll sow it when you\'re ready.', duo('city', 'you', 'serious', 'mara', 'serious', { fx: 'rain', seed: 9 })),
        L('mara', 'You know plants. Now learn who they\'re for. One tent. Start there.', S('room', [['mara', 290, 'smile', { s: .85 }]]), { mood: 'hope', cam: { tent: true, zoom: 1.12, x: 0, y: 1 } }),
      ],
      goals: () => [{ t: 'Plant your first crop', k: 'plant', go: 'tent' }],
      outro: () => ['mara', ['First seed in your own tent. Remember this one.', 'Get some sleep. The plant will be there in the morning.']] },

    { act: 0, title: 'The boy from fourteen', sub: 'Somebody can smell your tent.', home: 0, open: ['nurs'], cash: 80,
      intro: (f, A) => [
        L('', 'A knock. Quiet, then not so quiet.', S('door', [], { seed: 2 }), { sfx: 'knock' }),
        L('jun', `Hi. Fourteenth floor. Is that ${A.plant('a plant')} I can smell?`, S('door', [['you', 300, 'surprised', { s: .7 }], ['jun', 130, 'smile', { s: .9 }]], { seed: 2 })),
        L('you', 'I\'m a herbalist.', S('door', [['you', 300, 'neutral', { s: .7 }], ['jun', 130, 'smirk', { s: .9 }]], { seed: 2 })),
        L('jun', 'Is that what they call it now?', S('door', [['you', 300, 'neutral', { s: .7 }], ['jun', 130, 'smirk', { s: .9 }]], { seed: 2 })),
        L('you', 'I said I\'m a herbalist.', S('door', [['you', 300, 'serious', { s: .8 }], ['jun', 130, 'surprised', { s: .8 }]], { seed: 2 }), { key: 'jun', choice: [['Come in and see', 'open', 'Jun will remember that'], ['Now go home', 'shut', 'Careful. Jun is curious']],
          branch: { open: [L('jun', 'You have a real light! Mine is a desk lamp and hope.', duo('hangout', 'you', 'smile', 'jun', 'smile'))], shut: [L('jun', 'Okay, okay. Herbalist. I grow herbs on my balcony too.', S('door', [['jun', 200, 'smirk', { s: .95 }]], { seed: 2 }))] } }),
        L('jun', 'My grandad doesn\'t sleep. He says grandma had a plant for it. Do you know plants like that?', solo('hangout', 'jun', 'sad'), { mood: 'sad' }),
        L('jun', 'Take my old seed tray. Learn fast, okay? He\'s eighty-one.', solo('hangout', 'jun', 'smile'), { mood: 'hope' }),
      ],
      goals: () => [{ t: 'Bring in a harvest', k: 'harvest', n: 1, legal: 1, go: 'tent' }],
      outro: (f, A) => ['jun', [`I heard scissors through the ceiling. ${A.crop('It')} is done?`, 'I told Grandad\'s doctor about you. She wants to meet you. Don\'t be weird.']],
      texts: [[40, 'jun', 'is it normal that i check my tomato every 20 minutes', [['Completely normal', 'knew it', 1], ['Once a day is enough', 'ok. twice', 1]]], [150, 'mara', 'How is the first one looking? Be honest.', [['Better than I hoped', 'Good. Don\'t fuss over it.', 1], ['I worry all day', 'That\'s the job. Water less than you want to.', 1]]]] },

    { act: 0, title: 'The first patient', sub: 'Somebody hasn\'t slept since spring.', home: 0, open: ['market', 'kitchen'], cash: 120, gift: { eq: ['teakit'], raw: ['flower_herb_chamomile_german', 60, 0.78], txt: 'Mara gave you a tea kit and 60 g of dried chamomile.' },
      intro: () => [
        L('noor', 'Dr Noor Aziz. Harbour Street clinic. Half my patients ask about plants.', solo('cafe', 'noor', 'serious')),
        L('noor', 'The other half already take them, and don\'t tell me. That worries me more.', solo('cafe', 'noor', 'neutral')),
        L('noor', 'I need somebody who grows them clean and knows what they do.', duo('cafe', 'you', 'serious', 'noor', 'smile'), { mood: 'hope' }),
        L('noor', 'I check every remedy against their medicine. You never guess. That\'s the deal.', solo('cafe', 'noor', 'serious')),
        L('mara', 'Here. The last chamomile from Halcyon. Bag it as tea in your kitchen.', S('room', [['mara', 290, 'smile', { s: .85 }]]), { show: { who: 'mara', kicker: 'A GIFT', title: 'Tea kit and chamomile', rows: [['Make', 'Loose-leaf herbal tea'], ['For', 'Grandad Koh, who can\'t sleep']] } }),
      ],
      goals: () => [{ t: 'Help your first patient', k: 'care', n: 1, go: 'care' }, { t: 'Sell a harvest or deliver an order', k: 'sale', go: 'market' }],
      outro: () => [
        L('jun', 'He slept. I sat outside his door and listened to him snore. Best sound ever.', solo('hangout', 'jun', 'smile'), { mood: 'hope' }),
        L('ines', 'Ines Halloran. I supply the herb shops. Look at what came back this morning.', solo('market', 'ines', 'serious'), { mood: 'mystery' }),
        L('ines', 'Forty crates of chamomile, sage, mint. Three days from green to mush.', solo('market', 'ines', 'sad')),
        L('you', 'There\'s a label on the plugs. Verdant.', duo('market', 'you', 'serious', 'ines', 'surprised')),
        clueBeat('crate', 'market'),
        L('ines', 'Half the city buys its starts from Verdant. Coincidence, I\'m sure.', solo('market', 'ines', 'serious')),
      ], clue: 'crate',
      texts: [[14, 'noor', 'Same tea, same time each evening, two days. Then we ask him. That\'s medicine: mostly asking.', [['And writing it down', 'You\'ll do.', 1], ['What if it does nothing?', 'Then we try the next plant. No shame in it.', 1]]]] },

    /* ---- ACT II ---- */
    { act: 1, title: 'Two offers', sub: 'Every remedy is a promise.', home: 1, cash: 200,
      intro: () => [
        L('priya', 'I\'ve got a market stall, a chilli balm and no grower. Sore hands queue round the block.', solo('market', 'priya', 'smile'), { mood: 'hope' }),
        L('ines', 'Or work through me. Herb shops, pharmacies. I take ten percent.', solo('cafe', 'ines', 'smile')),
        L('you', 'Who sells what your patients don\'t need?', S('cafe', [['ines', 300, 'neutral', { s: .8 }], ['priya', 110, 'smirk', { s: .86 }]]), { key: 'ally', choice: [['Ines, the broker', 'ines', '+5 rep now, bigger buyers'], ['Priya\'s stall', 'priya', '+$400 now, street fans']],
          branch: { ines: [L('ines', 'Sensible. I\'ll start making calls tonight.', solo('cafe', 'ines', 'smile'))], priya: [L('priya', 'Yes! Bring the good stuff Friday. Here\'s your float.', solo('market', 'priya', 'smile'))] } }),
        L('dex', 'So you\'re the herbalist taking my hospital orders. Enjoy it while it lasts.', solo('cafe', 'dex', 'smirk', { seed: 4 }), { fx: 'glitch', mood: 'tense' }),
      ],
      goals: () => [{ t: 'Help a patient', k: 'care', n: 1, go: 'care' }, { t: 'Deliver an order', k: 'orders', n: 1, go: 'market' }],
      outro: f => f.ally === 'priya' ? ['priya', ['Sold out by nine! They\'re asking for you by name.', 'Well. By "the plant doctor". We\'ll work on it.']] : ['ines', ['On time, clean, labelled. You\'d be surprised how few manage that.', 'Dex called me to complain about you. Excellent sign.']],
      texts: [[30, 'dex', 'Nice little tent. My first unit was bigger than your building.', [['Come and see it then', 'Maybe I will.', 1], ['And yet here you are', 'Funny. Keep the jokes, lose the orders.', 0]]]] },

    { act: 1, title: 'The roof', sub: 'Jun has a key he shouldn\'t have.', home: 1, at: 'jun', open: ['garden'], cash: 150,
      intro: (f, A) => [
        L('jun', 'Welcome to the jungle. Mind the string. And the other string.', null, { cam: { shot: 'wide' }, mood: 'hope' }),
        L('jun', f.jun === 'shut' ? 'You shut the door on me once. I\'m showing you anyway.' : 'You let me see yours. So now you see mine.', null, { cam: { shot: 'low' } }),
        L('jun', 'Grandad ran a medicine garden. Forty years. Half the street got better on it.', null, { cam: { shot: 'plant' }, mood: 'sad' }),
        L('jun', 'He still asks about it. Every Sunday. I tell him about your tent too.', null, { cam: { shot: 'close' } }),
        L('jun', 'There\'s a stair behind the lift. The whole roof is empty. Come on.', null, { cam: { shot: 'out' }, mood: 'hope' }),
      ],
      goals: () => [{ t: 'Plant something in the garden', k: 'gplant', go: 'garden' }],
      outro: () => [
        L('', 'The roof at dusk. Grandad\'s old pots, your new plant.', S('city', [], { seed: 14 }), { mood: 'hope' }),
        L('jun', 'Look over there. The dark roofs. Those were all green in spring.', S('city', [['jun', 200, 'sad', { s: .92 }]], { seed: 14 }), { mood: 'mystery' }),
        L('you', 'What happened?', duo('city', 'you', 'serious', 'jun', 'sad', { seed: 14 })),
        L('jun', 'Blight. Mrs Tan lost her ginger. She used to give it to everyone who got sick.', S('city', [['jun', 200, 'serious', { s: .95 }]], { seed: 14 })),
      ],
      texts: [[24, 'jun', 'told grandad about the roof. he says water at dawn', [['Tell him thank you', 'he says you\'re polite. he likes that', 1], ['He\'s right', 'he is ALWAYS right it\'s annoying', 1]]]] },

    { act: 1, title: 'Blight', sub: 'The herb shops are empty.', home: 1, cash: 200, mood: 'mystery',
      intro: () => [
        L('noor', 'No ginger anywhere. No feverfew. My patients are asking for a pill instead.', solo('clinic', 'noor', 'serious'), { mood: 'mystery' }),
        L('noor', 'Calmera. Verdant\'s new one. Launched the same week the shelves went bare.', solo('clinic', 'noor', 'serious')),
        L('mara', 'I got leaf samples from five farms. Every one should look different. Look.', solo('spare', 'mara', 'serious', { seed: 3 })),
        L('mara', 'Your eyes are younger than mine. Find the spores.', duo('spare', 'you', 'serious', 'mara', 'neutral', { seed: 3 })),
      ],
      play: 'spores',
      after: sc => [
        L('you', sc >= .5 ? 'They\'re the same. All five. Not similar. The same.' : 'I only logged a few. But those few are identical.', duo('spare', 'you', 'surprised', 'mara', 'serious', { seed: 3 }), { mood: 'mystery' }),
        L('mara', 'Then it didn\'t travel farm to farm. It was delivered.', solo('spare', 'mara', 'angry', { seed: 3 })),
        clueBeat('spores', 'spare'),
        L('mara', 'Your rooms are next. People depend on them now. Clean air, dry leaves.', solo('spare', 'mara', 'serious', { seed: 3 }), { mood: 'tense' }),
      ], clueAt: 'after', clue: 'spores',
      goals: () => [{ t: 'Keep every plant above 75% for 5 days', k: 'keep', hp: 75, d: 5, min: 2, go: 'tent' }],
      outro: () => ['mara', ['Five clean days with blight on the street. Good.', 'You\'re ready. Bring out the tin.']],
      texts: [[36, 'priya', 'Two stalls closed. Nobody has clean herbs. How are yours??', [['Clean so far', 'Do NOT let anyone breathe on them', 1], ['Watching them hourly', 'Same. I sleep next to mine now', 1]]]] },

    { act: 1, title: 'Halcyon Nine', sub: 'Eleven seeds. Nobody has grown one in years.', home: 1, cash: 200, nine: 1,
      intro: () => [
        L('noor', 'Theo is nineteen. Eleven seizures last month. His tablets only stop most of them.', solo('clinic', 'noor', 'sad'), { mood: 'sad' }),
        L('noor', 'A CBD-rich cannabis might help, beside his medicine. But every batch I can get is dirty.', solo('clinic', 'noor', 'serious')),
        L('mara', 'I spent nine years on that plant. Rich in CBD, almost no THC, and it shrugs off blight.', solo('spare', 'mara', 'serious', { seed: 3 }), { mood: 'mystery' }),
        L('you', 'And then Verdant bought the building.', duo('spare', 'you', 'serious', 'mara', 'serious', { seed: 3 })),
        L('noor', 'Then it goes on my licence. You\'re the clinic\'s registered grower from today.', duo('spare', 'you', 'surprised', 'noor', 'smile', { seed: 3 }), { mood: 'hope' }),
        L('mara', 'One seed. In your tray. Tonight.', solo('spare', 'mara', 'serious', { seed: 3 }), { show: { who: 'mara', kicker: 'STORY PLANT', title: 'Halcyon Nine', rows: [['Type', 'CBD-rich, almost no THC'], ['Where', 'Nursery tray'], ['Next', 'Move it to a site once it has roots']] } }),
      ],
      goals: () => [{ t: 'Raise Halcyon Nine to 21 days', k: 'nine', age: 21, go: 'nurs' }],
      outro: f => [
        L('mara', 'Three weeks. Look at that stem. I\'d forgotten the colour.', solo('spare', 'mara', 'smile', { seed: 3 }), { mood: 'hope' }),
        L('mara', 'I started it for my daughter. She had fits until she was ten. She labelled the first tray.', solo('spare', 'mara', 'sad', { seed: 3 }), { mood: 'sad' }),
        L('you', 'You say:', duo('spare', 'you', 'neutral', 'mara', 'sad', { seed: 3 }), { key: 'open', choice: [['Tell me about her', 'ask', 'Mara will remember that'], ['Then let\'s not lose it', 'work', 'Mara nods']],
          branch: { ask: [L('mara', 'She\'s a baker now. Four in the morning, same as us. I should call her.', solo('spare', 'mara', 'smile', { seed: 3 }), { mood: 'hope' })], work: [L('mara', 'No. Let\'s not.', solo('spare', 'mara', 'serious', { seed: 3 }))] } }),
      ],
      texts: [[60, 'mara', 'Dr Noor knows what it is. Nobody else. If they ask, it\'s a fern.', [['Not a word', 'Thank you.', 1], ['Not even Jun?', 'Especially Jun. That boy would name it on the roof.', 1]]], [260, 'jun', 'why does your fern have a tag that says 9', [['Lucky number', 'suspicious. ok', 1], ['Ninth try', 'relatable', 1]]]] },

    /* ---- ACT III ---- */
    { act: 2, title: 'A rival at the door', sub: 'Dex never asks for anything.', home: 2, cash: 300,
      intro: (f, A) => [
        L('dex', 'Don\'t say anything. Just listen.', S('rain', [['dex', 200, 'sad', { s: .95 }]], { fx: 'rain' }), { fx: 'rain', mood: 'sad' }),
        L('dex', 'Blight took unit seven. That was the hospital\'s whole supply. In a skip by morning.', S('rain', [['dex', 200, 'sad', { s: .95 }]], { fx: 'rain' }), { fx: 'rain' }),
        L('dex', 'My mum\'s on that ward. I need clean plants. Yours.', duo('door', 'you', 'serious', 'dex', 'sad', { seed: 7 })),
        L('you', 'Help your rival?', duo('door', 'you', 'serious', 'dex', 'sad', { seed: 7 }), { key: 'dex', choice: [['Send him clean cuttings', 'help', `Costs $${pay(A.M(), 300)}, Dex owes you`], ['Supply the ward yourself', 'sink', '+5 rep, one less rival']],
          branch: { help: [L('dex', 'You actually said yes. I had a whole speech ready.', solo('door', 'dex', 'surprised', { seed: 7 }), { mood: 'hope' })], sink: [L('dex', 'So long as she gets it. Remember tonight when Verdant knocks on your door.', S('rain', [['dex', 200, 'angry', { s: .95 }]], { fx: 'rain' }), { fx: 'rain', mood: 'tense' })] } }),
      ],
      goals: f => f.dex === 'help' ? [{ t: 'Take a cutting and root it', k: 'clone', go: 'nurs' }] : [{ t: 'Help a patient', k: 'care', n: 1, go: 'care' }, { t: 'Deliver 2 orders', k: 'orders', n: 2, go: 'market' }],
      outro: f => f.dex === 'help' ? ['dex', ['They rooted. Every one of them. Unit seven has lights on again.', 'My starts came from Verdant, by the way. Thought you should know.']] : ['ines', ['The ward has what it needs. Dex\'s mum says hello.', 'He bought his starts from Verdant, like the others. Just saying.']],
      texts: [[30, 'priya', 'Heard about Dex. Did you hear about Dex?', [['I was there', 'Of course you were', 1], ['Poor guy', 'I know. I even feel bad. Weird.', 1]]]] },

    { act: 2, title: 'The contract', sub: 'The hospital is watching.', home: 2, at: 'ines', open: ['shows'], cash: 400,
      intro: f => [
        L('ines', 'Shoes off. The tree is older than both of us.', null, { cam: { shot: 'wide' } }),
        L('ines', 'My father sold oranges from a cart. When he got ill, people brought him soup and mint.', null, { cam: { shot: 'plant' }, mood: 'sad' }),
        L('ines', f.ally === 'priya' ? 'You picked Priya over me. I respect it. The hospital wants you anyway.' : 'The hospital signs one herb grower this year. I said your name.', null, { cam: { shot: 'close' }, mood: 'hope' }),
        L('ines', 'They want grade A, on time, every week. Show me you can.', null, { cam: { shot: 'out' } }),
      ],
      goals: () => [{ t: 'Harvest a crop at grade A or better', k: 'harvest', n: 1, g: 'A', go: 'tent' }, { t: 'Help 2 patients', k: 'care', n: 2, go: 'care' }],
      outro: () => [
        L('ines', 'Signed. You supply the hospital now.', solo('lobby', 'ines', 'smile'), { mood: 'hope' }),
        L('ines', 'I bought a cart at auction last week. An old one. Don\'t ask.', solo('lobby', 'ines', 'smile')),
        L('verdant', 'So this is the famous home herbalist. Kessler. We should have lunch.', solo('lobby', 'verdant', 'smile'), { mood: 'tense', fx: 'glitch' }),
        L('verdant', 'I hear you grow a remarkable fern.', solo('lobby', 'verdant', 'smirk')),
      ],
      texts: [[50, 'sam', 'cousin!! heard you\'re a plant doctor now. what are you growing these days', [['All sorts', 'mysterious. love it', 1], ['Come and see', 'YES. saturday', 1]]]] },

    { act: 2, title: 'Storm night', sub: 'The forecast was wrong.', home: 2, open: ['crew'], cash: 400, nine: 1, mood: 'tense',
      intro: () => [
        L('sys', 'GRID FAULT. DISTRICT 4 IS WITHOUT POWER.', S('screen', null, { head: 'CITY GRID', lines: ['DISTRICT 4 OFFLINE', 'Storm warning: RED', 'Repair time unknown'], col: '#ffc23d' }), { fx: 'glitch', mood: 'tense', sfx: 'alarm' }),
        L('mara', 'The fans are down and the roof is coming in. Where\'s Nine?', S('unit', [['mara', 200, 'serious', { s: .95 }]], { seed: 8, fx: 'rain' }), { fx: 'rain', sfx: 'thunder' }),
        L('you', 'Under the worst leak. That\'s Theo\'s medicine. Give me that sheet.', S('unit', [['you', 200, 'serious', { s: .95 }]], { seed: 8, fx: 'rain' }), { fx: 'rain' }),
      ],
      play: 'storm',
      after: (sc, f) => [
        L('', '05:40. The lights come back one by one.', S('unit', [], { seed: 8 }), { mood: 'hope' }),
        sc >= .5 ? L('mara', 'Not one lost. You held a bedsheet for five hours.', solo('unit', 'mara', 'smile', { seed: 8 })) : L('mara', 'We lost some leaves. We kept every root. I\'ll take it.', solo('unit', 'mara', 'neutral', { seed: 8 })),
        L(f.dex === 'help' ? 'dex' : 'jun', f.dex === 'help' ? 'I brought a generator. Ran the whole way. Did I miss it?' : 'I brought towels! All of them! Why is it dry?', S('unit', [[f.dex === 'help' ? 'dex' : 'jun', 200, 'surprised', { s: .95 }]], { seed: 8 })),
        L('mara', 'Wet leaves, still air. If Nine is going to get sick, it\'s now.', solo('unit', 'mara', 'serious', { seed: 8 }), { mood: 'mystery' }),
      ],
      goals: () => [{ t: 'Harvest Halcyon Nine', k: 'nineh', go: 'tent' }],
      outro: () => [
        L('mara', 'Blight on the roof. Blight next door. And this.', solo('unit', 'mara', 'surprised', { seed: 8 }), { mood: 'hope', show: { who: 'mara', kicker: 'HALCYON NINE', title: 'First harvest', rows: [['Blight', 'None', 'ok'], ['THC', 'Almost none', 'ok']] } }),
        clueBeat('nine', 'unit'),
        L('noor', 'Tested. It\'s the cleanest flower I\'ve ever sent to a lab. Theo\'s team said yes.', duo('clinic', 'you', 'surprised', 'noor', 'smile'), { mood: 'hope' }),
        L('noor', 'My old infusion machine is yours. Turn it into an oil he can measure in drops.', solo('clinic', 'noor', 'smile')),
        L('mara', 'If this seed gets out, fewer people need Calmera. They knew that.', solo('unit', 'mara', 'angry', { seed: 8 }), { mood: 'tense' }),
      ], clue: 'nine', gain: { eq: ['infuser'], txt: 'Dr Noor lent you her infusion machine for good.' },
      texts: [[20, 'jun', 'grandad slept through the entire storm. legend. thank your tea', [['Best review yet', 'five stars from both of us', 1], ['Is your balcony ok?', 'one pot down. i held a funeral', 1]]]] },

    /* ---- ACT IV ---- */
    { act: 3, title: 'The bill', sub: 'Verdant stops asking nicely.', home: 3, cash: 500, mood: 'tense',
      intro: (f, A) => [
        L('sys', 'COUNCIL BILL: NO HOME-GROWN MEDICINE WITHOUT A LICENCE.', S('screen', null, { head: 'CITY COUNCIL', lines: ['HOME REMEDY LICENCE BILL', 'Sponsor: VERDANT PHARMA', 'Approved products only'], col: '#9ad1ff' }), { fx: 'glitch', mood: 'tense' }),
        L('verdant', 'Inspections. Fees. Approved products only. For safety, of course.', solo('office', 'verdant', 'smirk')),
        L('mara', 'He offered me my old rooms back. Double pay. My name on the door.', solo('floor', 'mara', 'sad', { seed: 6 }), { mood: 'sad' }),
        L('mara', 'I\'m tired. Give me a reason to stay.', duo('floor', 'you', 'serious', 'mara', 'neutral', { seed: 6 }), { key: 'mara', choice: [['Make her a partner', 'partner', `Costs $${pay(A.M(), 2000)}, Mara stays`], ['You should take it', 'go', 'Keep the cash, Mara joins Verdant']],
          branch: { partner: [L('mara', 'Partner. I like the sound of that.', solo('floor', 'mara', 'smile', { seed: 6 }), { mood: 'hope' })], go: [L('mara', f.open === 'ask' ? 'You asked about my daughter once. I won\'t forget which side you\'re on.' : 'No hard feelings. Watch your back.', S('city', [['mara', 220, 'sad', { s: .92 }]], { fx: 'rain', seed: 12 }), { fx: 'rain', mood: 'sad' })] } }),
        L('lim', 'Hana Lim, council inspections. Your floor is on my list.', solo('floor', 'lim', 'neutral', { seed: 6 })),
        L('lim', 'The complaint says "strange smell, stranger visitors". What do you do here?', solo('floor', 'lim', 'serious', { seed: 6 })),
        L('you', 'I\'m a herbalist.', duo('floor', 'you', 'neutral', 'lim', 'neutral', { seed: 6 })),
        L('lim', 'Healthy plants, clean records. Then I\'ll believe you.', solo('floor', 'lim', 'serious', { seed: 6 })),
      ],
      goals: () => [{ t: 'Pass inspection: 4+ plants, all above 80% health', k: 'inspect', hp: 80, min: 4, go: 'tent' }],
      outro: () => ['lim', ['Clean floor. Healthy plants. You pass.', 'Off the record: you\'re the first room this month with no blight. Why?']],
      texts: [[36, 'ines', 'Three of my growers got inspected today. All three failed. All three small.', [['That\'s not a coincidence', 'No. It is not.', 1], ['We\'ll be ready', 'You\'d better be. I have a cart to pay for.', 1]]]] },

    { act: 3, title: 'Somebody talked', sub: 'Kessler knows about Nine.', home: 3, cash: 500, mood: 'mystery',
      intro: () => [
        L('verdant', 'A medicine plant that never gets sick. I\'d like to buy it. All of it.', solo('office', 'verdant', 'smile'), { mood: 'tense' }),
        L('you', 'So it can sit in a freezer. Only six people have seen that plant.', S('floor', [['you', 200, 'serious', { s: .95 }]], { seed: 6 }), { mood: 'mystery' }),
        L('sam', 'It was me.', solo('hangout', 'sam', 'sad'), { mood: 'sad' }),
        L('sam', 'A man paid $300 for a photo of your room. I was behind on rent.', solo('hangout', 'sam', 'sad')),
        L('sam', 'I didn\'t know who he was. I haven\'t slept since. I kept his messages. Here.', duo('hangout', 'you', 'angry', 'sam', 'sad')),
        clueBeat('offer', 'hangout'),
        L('you', 'You tell Sam:', duo('hangout', 'you', 'serious', 'sam', 'sad'), { key: 'sam', choice: [['You brought me proof. Stay', 'forgive', 'Sam will remember that'], ['I can\'t trust you now', 'cut', '+5 rep, Sam leaves']],
          branch: { forgive: [L('sam', 'I\'ll make it right. I\'ll wear a wire. Do people still do wires?', solo('hangout', 'sam', 'smile'), { mood: 'hope' })], cut: [L('sam', 'Yeah. I wouldn\'t either.', solo('door', 'sam', 'sad'), { mood: 'sad' })] } }),
      ], clueAt: 'after', clue: 'offer', after: () => [],
      goals: () => [{ t: 'Keep the door open: help 2 patients', k: 'care', n: 2, go: 'care' }],
      outro: f => f.sam === 'forgive' ? ['sam', ['Kessler\'s man called again. I asked where they keep the shipping records.', 'He TOLD me. Floor thirty. I\'m basically a spy now.']] : ['ines', ['A cleaner at Verdant buys fruit from me. She talks.', 'Shipping records. Floor thirty. The lift needs no pass after eleven.']],
      texts: [[24, 'priya', 'Sam told me. I\'m furious. I also made him soup. Life is complicated.', [['Good soup?', 'The best soup. Angry soup.', 1], ['He\'s family', 'Yeah. That\'s the annoying part.', 1]]]] },

    { act: 3, title: 'Floor thirty', sub: 'Keep the lights on so nobody wonders.', home: 3, cash: 600, mood: 'tense',
      intro: f => [
        L(f.mara === 'partner' ? 'mara' : 'ines', 'If the ledger shows when those starts shipped, it\'s over for him.', solo('floor', f.mara === 'partner' ? 'mara' : 'ines', 'serious', { seed: 6 }), { mood: 'mystery' }),
        L('you', 'We go on the next night the tower is empty.', S('tower', [['you', 200, 'serious', { s: .92 }]], { fx: 'rain', name: 'VERDANT' }), { fx: 'rain' }),
        L(f.mara === 'partner' ? 'mara' : 'ines', 'Until then, act normal. Grow. Harvest. Smile.', solo('floor', f.mara === 'partner' ? 'mara' : 'ines', 'smirk', { seed: 6 })),
      ],
      goals: () => [{ t: 'Bring in 2 harvests', k: 'harvest', n: 2, go: 'tent' }],
      preEnd: f => [
        L('', '23:10. The tower lobby is empty.', S('tower', [], { fx: 'rain', name: 'VERDANT' }), { fx: 'rain', mood: 'tense' }),
        f.mara === 'go' ? L('mara', 'Your badge still works. I made sure of it. Go. I was never here.', solo('lobby', 'mara', 'serious')) : L('you', 'Thirty floors. One thumb drive. Breathe.', solo('lobby', 'you', 'serious')),
      ],
      playEnd: 'tower',
      outro: (f, A, sc) => (sc >= .5 ? [
        L('sys', 'BATCH 0417. BLIGHT POSITIVE. SHIP BEFORE CALMERA LAUNCH. R.K.', S('screen', null, { head: 'SHIPPING LEDGER', lines: ['BATCH 0417 · STARTS · 12,000', 'Test result: BLIGHT POSITIVE', 'Ship before launch. R.K.'], col: '#ff506e' }), { fx: 'glitch', mood: 'mystery' }),
        L('you', 'He emptied the herb shops to sell a pill. He knew.', solo('office', 'you', 'angry')),
        clueBeat('ledger', 'office'),
      ] : [
        L('you', 'Forty steps from the door, and the whole floor lit up.', S('rain', [['you', 200, 'sad', { s: .95 }]], { fx: 'rain' }), { fx: 'rain', mood: 'sad' }),
        L(f.mara === 'partner' ? 'mara' : 'ines', 'You got out. We\'ll beat him with what we have.', solo('floor', f.mara === 'partner' ? 'mara' : 'ines', 'serious', { seed: 6 })),
      ]).concat(f.mara === 'go' ? [L('mara', 'I took his job to be near this. I never was his.', S('city', [['mara', 200, 'smile', { s: .95 }]], { fx: 'rain', seed: 12 }), { fx: 'rain', mood: 'hope' })] : []),
      clue: 'ledger', clueNeeds: .5,
      texts: [[30, 'jun', 'are you ok? you water things really aggressively lately', [['Big week', 'if you need a lookout i have binoculars', 1], ['I\'m fine, Jun', 'that\'s what grandad says when he isn\'t', 1]]]] },

    /* ---- ACT V ---- */
    { act: 4, title: 'Everyone you helped', sub: 'One voice is easy to ignore.', home: 4, cash: 600, mood: 'hope',
      intro: f => [
        L('lim', 'The hearing is set. The bill passes unless people turn up.', solo('cafe', 'lim', 'serious')),
        L('noor', 'My patients are frightened. They think they\'re the only ones.', solo('clinic', 'noor', 'sad')),
        L('you', 'Then they meet at mine. Growers and patients. Same room.', S('warehouse', [['you', 105, 'smile', { s: .78 }], ['noor', 290, 'smile', { s: .88 }]]), { mood: 'hope' }),
        f.dex === 'help' ? L('dex', 'I know forty growers who hate Kessler. I\'ll bring chairs.', solo('warehouse', 'dex', 'smirk')) : L('jun', 'I know every balcony in the district. I\'ll bring chairs.', solo('warehouse', 'jun', 'smile')),
      ],
      goals: () => [{ t: 'Be friends with 3 people', k: 'friends', n: 3, go: 'visits' }, { t: 'Host a grow night', k: 'meet', go: 'meet' }],
      outro: () => [
        L('', 'Sixty people. Folding chairs. Every kind of plant.', S('warehouse', [['theo', 70, 'smile', { s: .7 }], ['ruth', 200, 'smile', { s: .78 }], ['ines', 330, 'smile', { s: .76 }]]), { mood: 'hope' }),
        L('ruth', 'I thought I was the only one hiding ginger in my handbag.', solo('warehouse', 'ruth', 'smile')),
        L('koh', 'I took the stairs. Where is this famous Nine? Ah. It smells like 1974.', solo('warehouse', 'koh', 'smile')),
      ],
      texts: [[30, 'ines', 'I can give you two lawyers and forty oranges.', [['Take both', 'Good. The oranges are better.', 1], ['Just the oranges', 'Ha. You\'ll go far.', 1]]]] },

    { act: 4, title: 'The microphone', sub: 'The council sits today.', home: 4, cash: 800,
      intro: (f, A) => {
        const pub = [L('you', 'My name is on the list. I\'d like to speak.', solo('hall', 'you', 'serious'), { mood: 'tense' })];
        return [
          L('lim', 'The council hears the licence bill.', solo('hall', 'lim', 'neutral'), { mood: 'tense' }),
          L('verdant', 'Weeds on windowsills are not medicine. License the cure, and sleep well.', solo('hall', 'verdant', 'smile')),
          L('jun', 'Your seat is the empty one. By the microphone.', duo('hall', 'you', 'serious', 'jun', 'serious')),
          L('you', 'You stand up, or you don\'t.', solo('hall', 'you', 'serious'), { key: 'stand', choice: [['Speak', 'public', '+10 rep, Verdant notices'], ['Pay and stay quiet', 'quiet', `Licence fee $${pay(A.M(), 1500)}, no drama`]],
            branch: { public: pub, quiet: [L('lim', 'Fee received. You\'re licensed.', solo('hall', 'lim', 'neutral')), L('verdant', 'Sensible. I like sensible people.', solo('hall', 'verdant', 'smirk')), L('jun', 'Oh. Okay. I thought you would... never mind.', solo('hall', 'jun', 'sad'), { mood: 'sad' })] } }),
        ]; },
      play: f => f.stand === 'public' ? 'speech' : null,
      after: (sc, f) => f.stand !== 'public' ? [] : [
        L('ruth', sc >= .5 ? 'I kept my toast down because of that grower! Write THAT in your minutes!' : 'You were shaking the whole time. You stayed up there. So did I, once.', S('hall', [['jun', 110, 'smile', { s: .82 }], ['ruth', 290, 'smile', { s: .86 }]]), { mood: 'hope' }),
        L('noor', 'I checked every remedy. I have the records, and so does the hospital.', solo('hall', 'noor', 'serious')),
        f.mara === 'partner' ? L('mara', 'Halcyon\'s old logs back every word. I brought copies.', solo('hall', 'mara', 'serious')) : L('lim', 'The council will pause the vote. I\'d like to see those records.', solo('hall', 'lim', 'smile')),
        L('verdant', 'You\'ve made this personal. So be it.', solo('hall', 'verdant', 'angry'), { fx: 'glitch', mood: 'tense' }),
      ],
      goals: () => [{ t: 'Fill the bay: 3 harvests at grade A or better', k: 'harvest', n: 3, g: 'A', go: 'tent' }, { t: 'Help 2 patients', k: 'care', n: 2, go: 'care' }],
      outro: () => ['verdant', ['Kessler here. Let\'s stop fighting.', 'Come to the tower. Bring a pen.']],
      texts: [[20, 'jun', 'grandad has watched the hearing video eleven times', [['Eleven?', 'he pauses on your face and says "that one"', 1], ['Tell him thanks', 'he says sit up straight next time', 1]]]] },

    /* ---- FINALE ---- */
    { act: 5, title: 'The offer', sub: 'Everything has a price. Or does it?', finale: true, home: 4,
      intro: (f, A) => {
        const n = A.clues(), expose = f.stand === 'public' && A.has('ledger'); // the last ending needs the ledger and a public voice
        const b = [
          L('verdant', 'I\'ve watched you since the tin, you know. The guard told me.', solo('boardroom', 'verdant', 'smile'), { fx: 'glitch', mood: 'tense' }),
          L('verdant', '$250,000. The practice, the name, the warehouse. And the seed.', solo('boardroom', 'verdant', 'smirk')),
          f.dex === 'help' ? L('dex', 'He offered me the same. I told him about a wet night and some cuttings.', S('boardroom', [['verdant', 300, 'neutral', { s: .72 }], ['dex', 110, 'serious', { s: .9 }]])) : L('dex', 'I already signed. Take it. I\'m tired of losing.', S('boardroom', [['verdant', 300, 'smirk', { s: .72 }], ['dex', 110, 'sad', { s: .9 }]])),
          L('theo', 'Dr Noor said I shouldn\'t text you today. So this is just a photo of my lasagne.', solo('clinic', 'theo', 'smile'), { mood: 'hope' }),
          f.mara === 'partner' ? L('mara', 'Whatever you choose, partner. It was always going to be your call.', solo('warehouse', 'mara', 'neutral'), { mood: 'sad' }) : L('mara', 'I\'m at the back of the room. Don\'t look at me. Just choose well.', S('boardroom', [['mara', 200, 'serious', { s: .8 }]]), { mood: 'sad' }),
        ];
        if (expose) b.push(L('you', `${n} pieces of evidence in your bag. The inspector is downstairs.`, solo('boardroom', 'you', 'serious'), { mood: 'mystery' }));
        const ch = [['Sell to Verdant', 'sell', '$250,000, lose the name and Nine'], ['Stay independent', 'stay', A.allies(f) >= 3 ? 'Your friends stand with you' : 'Go it alone']];
        if (expose) ch.push(['Open the case file', 'expose', 'Show them everything']);
        b.push(L('you', 'My decision:', solo('boardroom', 'you', 'serious'), { key: 'end', choice: ch }));
        return b;
      }, goals: () => [] },
  ];
  // the first chapter of each act, for saves from before v1.52 (they stored an act number only)
  const firstOf = act => Math.max(0, CHAPS.findIndex(c => c.act === act));
  const ACTS = ACTN.map(([kick, title], i) => ({ kick, title, finale: i === 5, ch: firstOf(i) }));

  /* ---------- goals: measured against what had happened when the chapter began (b) ---------- */
  const GRD = { D: 0, C: 1, B: 2, A: 3, 'A+': 4 };
  const base = (M, A) => ({ h: M.hour, ord: (M.ordDone || 0) + (M.favours || 0), sold: M.sold || 0, earn: M.earned || 0, meet: M.meetN || 0, care: (M.clinic && M.clinic.help) || 0 });
  const all = M => M.plants.concat((M.garden && M.garden.plants) || []).filter(p => p.health > 0);
  const nur = M => ((M.nursery && M.nursery.plants) || []).filter(p => p.health > 0);
  const nineOf = M => all(M).concat(nur(M)).find(p => p.nine);
  function goal(g, c, M, A) {
    const b = c.b || { h: 0, ord: 0, sold: 0, earn: 0, meet: 0 }; let v = 0, n = g.n || 1, prog = '';
    if (g.k === 'plant') v = M.plants.length || A.hvs().length ? 1 : 0;
    else if (g.k === 'harvest') v = A.hvs().filter(h => h.h >= b.h && (!g.legal || A.legal(h)) && (GRD[h.grade] || 0) >= (GRD[g.g] || 0)).length;
    else if (g.k === 'orders') v = (M.ordDone || 0) + (M.favours || 0) - b.ord;
    else if (g.k === 'sale') v = (M.sold || 0) > b.sold || (M.earned || 0) > b.earn || (M.ordDone || 0) + (M.favours || 0) > b.ord ? 1 : 0;
    else if (g.k === 'gplant') v = ((M.garden && M.garden.plants) || []).some(p => p.health > 0) ? 1 : 0;
    else if (g.k === 'keep') { n = g.d; v = c.ks != null ? Math.floor((M.hour - c.ks) / 24) : 0; prog = `${Math.min(n, v)}/${n} d`; }
    else if (g.k === 'nine') { const p = nineOf(M); n = g.age; v = p ? Math.floor((p.ageH || 0) / 24) : 0; if (A.hvs().some(h => h.nine)) v = n; prog = `${Math.min(n, v)}/${n} d`; }
    else if (g.k === 'nineh') { v = A.hvs().some(h => h.nine) ? 1 : 0; prog = v ? 'done' : 'growing'; }
    else if (g.k === 'clone') { v = all(M).concat(nur(M)).some(p => p.motherId && !p.cut) || A.hvs().some(h => h.clone && h.h >= b.h) ? 1 : 0; prog = v ? 'rooted' : nur(M).some(p => p.cut) ? 'rooting' : 'not started'; }
    else if (g.k === 'inspect') { const P = all(M), ok = P.filter(p => p.health >= g.hp).length; v = P.length >= g.min && ok === P.length ? 1 : 0; prog = `${ok}/${Math.max(g.min, P.length)} healthy`; }
    else if (g.k === 'friends') v = A.friends();
    else if (g.k === 'care') v = ((M.clinic && M.clinic.help) || 0) - (b.care || 0);
    else if (g.k === 'meet') v = (M.meetN || 0) > b.meet ? 1 : 0;
    return { ok: v >= n, prog: prog || (n > 1 ? `${Math.min(n, Math.max(0, v))}/${n}` : '') };
  }

  /* ---------- areas: which chapter opens each one (only in games that started the new story) ---------- */
  const AREA = { nurs: ['Nursery', 'Sprout seeds and root cuttings on Jun\'s old tray'], market: ['Patients and market', 'Meet the people who need you, and sell what they don\'t'], kitchen: ['Kitchen', 'Turn a harvest into teas, balms and oils'], garden: ['The roof', 'Grow outdoors in real sun and weather'], shows: ['Shows', 'Enter your best plants in competitions'], crew: ['Helper', 'Hire someone to share the work'] };
  const opens = k => CHAPS.findIndex(c => (c.open || []).includes(k));
  const MET = { mara: 0, jun: 1, ines: 2, priya: 3, sam: 5, dex: 8 };

  /* ---------- texts that react to what happens in your rooms: said once each ---------- */
  const REACT = {
    death: ['mara', 'I saw you lost one. Everybody does. What did it tell you?', [['I watered too much', 'Most people do. You\'ll feel the pot now.', 1], ['I don\'t know yet', 'Good answer. Look at the roots.', 1]]],
    aplus: ['mara', 'A+. I\'ve had three in my life. Frame something.', [['You taught me', 'I pointed. You did it.', 1], ['Only three?', 'Don\'t push it.', 1]]],
    bad: ['priya', 'Grade D? I\'ve sold worse. Never admit I said that.', [['It still smells good', 'THAT\'S the spirit', 1], ['Next one will be better', 'It will. Mine was.', 1]]],
    ten: ['ines', 'Ten harvests. I have suppliers with twenty years and fewer good ones.', [['Coming from you...', 'Yes. Print it.', 1], ['Eleven soon', 'Obviously.', 1]]],
  };

  /* ---------- what each choice does right away ---------- */
  const rep = (M, n) => { M.rep = Math.min(100, (M.rep || 0) + n); };
  const EFFECTS = {
    jun: { open: { txt: 'Jun will remember that.', fn: (M, A) => A.friend('jun', 2) }, shut: { txt: 'Jun noticed.', fn: () => { } } },
    ally: { ines: { txt: 'Ines is your broker. +5 rep.', fn: (M, A) => { rep(M, 5); A.friend('ines', 2); } },
      priya: { txt: 'Priya\'s stall paid a $400 float.', fn: (M, A) => { M.money += 400; A.friend('priya', 2); } } },
    open: { ask: { txt: 'Mara will remember that.', fn: (M, A) => A.friend('mara', 2) }, work: { txt: 'Mara nods.', fn: (M, A) => A.friend('mara', 1) } },
    dex: { help: { txt: 'You sent Dex clean cuttings. He owes you.', fn: (M, A) => { M.money -= pay(M, 300); A.friend('dex', 3); } },
      sink: { txt: 'Dex lost everything. +5 rep.', fn: M => rep(M, 5) } },
    mara: { partner: { txt: 'Mara is your partner.', fn: (M, A) => { M.money -= pay(M, 2000); A.friend('mara', 3); } },
      go: { txt: 'Mara went to Verdant.', fn: () => { } } },
    sam: { forgive: { txt: 'Sam will remember that.', fn: (M, A) => A.friend('sam', 4) }, cut: { txt: 'Sam is gone. +5 rep.', fn: M => rep(M, 5) } },
    stand: { public: { txt: 'You spoke at the hearing. +10 rep.', fn: (M, A) => { rep(M, 10); A.friend('jun', 1); A.friend('priya', 1); } },
      quiet: { txt: 'Licence fee paid.', fn: M => { M.money -= pay(M, 1500); } } },
  };
  const CHOICE_TXT = { jun: { open: 'You let Jun in', shut: 'You shut the door on Jun' }, ally: { ines: 'Ines brokers your sales', priya: 'You sell at Priya\'s stall' }, open: { ask: 'You asked Mara about her daughter', work: 'You kept it about the work' }, dex: { help: 'You saved Dex from the blight', sink: 'You let Dex sink' }, mara: { partner: 'Mara became your partner', go: 'You told Mara to take Verdant\'s offer' }, sam: { forgive: 'You forgave Sam', cut: 'You cut Sam off' }, stand: { public: 'You spoke at the hearing', quiet: 'You paid and stayed quiet' } };
  const allies = (f, A) => 1 + (f.dex === 'help' ? 1 : 0) + (f.mara === 'partner' ? 1 : 0) + (f.stand === 'public' ? 1 : 0) + (f.sam === 'forgive' ? 1 : 0) + (A && A.close() >= 3 ? 1 : 0);

  /* ---------- endings, then where everyone ended up ---------- */
  function after(f, e) {
    const o = [];
    if (e !== 'sold') o.push(L('', 'Halcyon Nine grows for nine hundred families now.', S('city', [], { seed: 14 }), { mood: 'hope' }));
    else o.push(L('', 'Halcyon Nine sits in a freezer on floor thirty.', S('tower', [], { fx: 'rain', name: 'VERDANT' }), { fx: 'rain', mood: 'sad' }));
    o.push(L('jun', e === 'sold' ? 'Grandad asked about you. I said you were busy.' : 'Grandad has his own row. He is very bossy about it.', solo('hangout', 'jun', e === 'sold' ? 'sad' : 'smile')));
    o.push(f.dex === 'help' ? L('dex', 'Unit seven is full. I kept one of your cuttings. Don\'t make it weird.', solo('floor', 'dex', 'smirk')) : L('', 'Unit seven is a car park. Dex drives a delivery van.', S('rain', [], { fx: 'rain' }), { fx: 'rain', mood: 'sad' }));
    o.push(f.sam === 'forgive' ? L('sam', 'I answer the clinic\'s phones now. Nobody sends photos. Ever.', solo('hangout', 'sam', 'smile'), { mood: 'hope' }) : L('', 'Sam sent $300 in an envelope. No note.', S('door', [], { seed: 2 }), { mood: 'sad' }));
    o.push(L('theo', e === 'sold' ? 'Six last month. The old batch ran out. I\'m okay. Mostly.' : 'Forty days. Not one. I burned the lasagne celebrating.', solo('clinic', 'theo', e === 'sold' ? 'sad' : 'smile'), { mood: e === 'sold' ? 'sad' : 'hope' }));
    o.push(L('ines', 'My father\'s cart is on the square. Oranges, Saturdays. Come by.', solo('market', 'ines', 'smile'), { mood: 'hope' }));
    if (f.open === 'ask') o.push(L('mara', 'I called her. She says my bread is terrible. We bake on Sundays.', solo('cafe', 'mara', 'smile')));
    if (e !== 'sold') o.push(
      L('', 'A new neighbour knocks. "What are you growing in there?"', S('door', [], { seed: 2 }), { sfx: 'knock' }),
      L('jun', 'They said they\'re a herbalist.', S('door', [['ruth', 70, 'smile', { s: .72 }], ['jun', 200, 'smile', { s: .95 }], ['koh', 330, 'smile', { s: .72 }]], { seed: 2 }), { mood: 'hope' }));
    return o;
  }
  const ENDINGS = {
    sold: { title: 'Sold', sub: 'Rich, and nameless.', beats: f => [
      L('verdant', 'A wise decision. Your patients are our customers now. So is the seed.', solo('office', 'verdant', 'smile'), { mood: 'sad' }),
      f.mara === 'partner' ? L('mara', 'I hope it was worth it. I\'m going home.', solo('warehouse', 'mara', 'sad')) : L('mara', 'I waited nine years. I can wait for the next one.', S('city', [['mara', 200, 'sad', { s: .92 }]], { fx: 'rain', seed: 21 }), { fx: 'rain' }),
      L('you', 'One tent, one light. Feels like the start again.', solo('room', 'you', 'neutral'))].concat(after(f, 'sold')),
      reward: M => { M.money += 250000; M.rep = Math.max(0, (M.rep || 0) - 25); } },
    lone: { title: 'The house at the end', sub: 'One grower, one door, always open.', beats: f => [
      L('verdant', 'Your loss. The offer won\'t come twice.', solo('office', 'verdant', 'angry'), { fx: 'glitch', mood: 'tense' }),
      L('you', f.mara === 'partner' ? 'Fewer friends than I hoped. Mara stayed. That\'s enough.' : 'Fewer friends than I hoped. Still mine.', solo('warehouse', 'you', 'serious'), { mood: 'sad' }),
      L('ines', 'Independent and in demand. There\'s a queue at your door, by the way.', solo('warehouse', 'ines', 'smile'))].concat(after(f, 'lone')),
      reward: M => { rep(M, 10); M.xp = (M.xp || 0) + 400; } },
    coop: { title: 'The open clinic', sub: 'Many small growers. One front door.', beats: f => [
      L('verdant', 'You think a few windowsills can beat Verdant?', solo('office', 'verdant', 'angry'), { fx: 'glitch', mood: 'tense' }),
      L('', 'The whole crew turns up with their best plants.', S('warehouse', [['jun', 70, 'smile', { s: .7 }], ['priya', 160, 'smile', { s: .76 }], [f.sam === 'cut' ? 'lim' : 'sam', 250, 'smile', { s: .76 }], [f.dex === 'help' ? 'dex' : 'ines', 335, 'smirk', { s: .8 }]]), { mood: 'hope' }),
      L(f.mara === 'partner' ? 'mara' : 'ines', 'A seed in every hand, and a doctor to check it. He can\'t buy all of us.', duo('warehouse', 'you', 'smile', f.mara === 'partner' ? 'mara' : 'ines', 'smile')),
      L('noor', 'Free clinic, Tuesdays and Fridays. I had to buy more chairs.', solo('clinic', 'noor', 'smile'))].concat(after(f, 'coop')),
      reward: M => { M.money += 20000; rep(M, 20); M.xp = (M.xp || 0) + 800; } },
    reborn: { title: 'Halcyon reborn', sub: 'You bought back where it began.', beats: f => [
      L('lim', 'A test result. A signature. Twelve thousand sick plants. Mr Kessler?', solo('boardroom', 'lim', 'serious'), { mood: 'mystery' }),
      L('verdant', 'I want my lawyer.', solo('boardroom', 'verdant', 'surprised')),
      L('sys', 'VERDANT SELLS HALCYON. ONE BIDDER.', S('screen', null, { head: 'NEWS', lines: ['VERDANT SHIPPED THE BLIGHT', 'Calmera recalled, bill withdrawn', 'Halcyon for sale. Bidders: one'], col: '#38ffb0' }), { fx: 'glitch', mood: 'hope' }),
      L('', 'The tower lights come back on. Your badge works again.', S('tower', [], { fx: 'rain' }), { fx: 'rain' }),
      L('mara', 'Welcome home, boss. The medicine rooms open at nine.', duo('lab', 'you', 'smile', 'mara', 'smile'))].concat(after(f, 'reborn')),
      reward: M => { M.money += 50000; M.rep = 100; M.xp = (M.xp || 0) + 1000; } },
  };
  const endingOf = (f, A) => f.end === 'sell' ? 'sold' : f.end === 'expose' ? 'reborn' : allies(f, A) >= 3 ? 'coop' : 'lone';
  // one line about a save for the title screen
  const label = g => { const c = g && g.camp; if (!c) return ''; if (c.done) return 'Story complete'; const n = c.ch != null ? c.ch : firstOf(c.act || 0), C = CHAPS[n]; return C ? `Chapter ${n + 1} · ${C.title}` : 'Story'; };

  /* ---------- favours: three small side quests per friend, one per friendship level ----------
     goal kinds: grow (living plant of a kind), harvest (n harvests of a kind since it started, grade at least g),
     visit (go to their place), lend (pay from the Story sheet), keep (all plants above hp for d days), orders, earn, clone, garden */
  const FAV = {
    jun: [
      { t: 'Balcony rescue', ask: ['Wind snapped my tomato. Can you start me a new one?', 'Any tomato. Plant it anywhere, I\'ll fetch it.'], k: { kind: 'grow', sp: ['tomato'] }, goal: 'Start a tomato plant', days: 10, thx: 'It\'s on the balcony. Staked twice this time.', cash: 120 },
      { t: 'Soup for the floor', ask: ['Half our floor has a cold. Mum\'s making her soup. She wants your herbs.'], k: { kind: 'harvest', sp: ['basil', 'mint', 'parsley', 'cilantro', 'coriander'], n: 1 }, goal: 'Harvest basil, mint or another herb', days: 14, thx: 'Everyone\'s up again. Mum says dinner. Every Sunday.', cash: 200 },
      { t: 'Rooftop entry', ask: ['Contest judges want one perfect plant.', 'Lend me your skills. 95% health, a month old.'], k: { kind: 'champ', hp: 95, days: 30 }, goal: 'Grow a plant to 95% health, 30+ days old', days: 21, thx: 'Your plant made the judges stop. We\'re a team.', cash: 400 },
    ],
    priya: [
      { t: 'Seed hunt', ask: ['I need a new chilli for the hand balm. Grow me any pepper.', 'Three weeks old is enough to judge it.'], k: { kind: 'grow', sp: ['pepper', 'chili', 'chilli', 'habanero', 'jalapeno', 'cayenne'], age: 21 }, goal: 'Grow a chilli plant to 21 days', days: 18, thx: 'Good vigour. I\'m keeping seeds from this one.', cash: 150 },
      { t: 'Balm test', ask: ['Balm test day. Greta\'s hands are waiting. Chillies, grade B or better.'], k: { kind: 'harvest', sp: ['pepper', 'chili', 'chilli', 'habanero', 'jalapeno', 'cayenne'], n: 1, g: 'B' }, goal: 'Harvest chillies at grade B or better', days: 30, thx: 'Batch twelve. Best yet. Your name\'s on the jar.', cash: 300 },
      { t: 'Fire festival', ask: ['Fire festival. Three harvests of anything grade A.', 'We go big or we go home.'], k: { kind: 'harvest', sp: null, n: 3, g: 'A' }, goal: 'Bring in 3 harvests at grade A or better', days: 40, thx: 'We sold out by nine. Legend.', cash: 600 },
    ],
    sam: [
      { t: 'Light leak', ask: ['My herbs flower at the wrong time and I don\'t know why.', 'Come over and look at my tent?'], k: { kind: 'visit', who: 'sam' }, goal: 'Visit Sam\'s closet tent', days: 10, thx: 'You were right. Light leak. Fixed.', cash: 100 },
      { t: 'Starter money', ask: ['A real tent is on sale. I\'m $300 short.', 'I\'ll pay you back. Promise.'], k: { kind: 'lend', amt: 300 }, goal: 'Lend Sam $300 (Story sheet)', days: 10, thx: 'Tent\'s up. And here\'s your money back, with interest.', cash: 450 },
      { t: 'Steady hands', ask: ['Teach me consistency. Show me a week with no drama.'], k: { kind: 'keep', hp: 80, d: 7, min: 3 }, goal: 'Keep 3+ plants above 80% for 7 days', days: 14, thx: 'Seven days, no drama. I wrote it all down.', cash: 300 },
    ],
    mara: [
      { t: 'Old notes', ask: ['I\'m sorting the old Halcyon notes.', 'Come to my room. I want your eyes on them.'], k: { kind: 'visit', who: 'mara' }, goal: 'Visit Mara\'s research room', days: 10, thx: 'Fresh eyes found two mistakes. Thank you.', cash: 150 },
      { t: 'Clone line', ask: ['Prove the clone method still works.', 'Harvest a plant grown from a cutting.'], k: { kind: 'clone' }, goal: 'Harvest a crop grown from a clone', days: 40, thx: 'Same vigour as the mother. The method holds.', cash: 350 },
      { t: 'The method', ask: ['Last test. One A+ harvest, the Halcyon way.'], k: { kind: 'harvest', sp: null, n: 1, g: 'A+' }, goal: 'Harvest an A+ crop', days: 45, thx: 'A+. You\'re better than I was.', cash: 700 },
    ],
    ines: [
      { t: 'The pharmacy\'s sample', ask: ['A pharmacist wants proof you\'re reliable.', 'Deliver two orders, any buyer.'], k: { kind: 'orders', n: 2 }, goal: 'Deliver 2 orders', days: 14, thx: 'The pharmacist is impressed. So am I.', cash: 200 },
      { t: 'Garden fresh', ask: ['Restaurants love "garden grown" on the menu.', 'Bring me something from your garden.'], k: { kind: 'garden' }, goal: 'Harvest from the garden', days: 30, thx: 'It\'s on three menus already.', cash: 350 },
      { t: 'Shop opening', ask: ['My shop opens next month.', 'Earn $5,000 so I can stock your name.'], k: { kind: 'earn', amt: 5000 }, goal: 'Earn $5,000 in sales', days: 40, thx: 'Your shelf is the first thing people see.', cash: 800 },
    ],
    dex: [
      { t: 'Truce', ask: ['Come see my unit. No tricks.', 'Maybe we both learn something.'], k: { kind: 'visit', who: 'dex' }, goal: 'Visit Dex\'s warehouse', days: 10, thx: 'Your notes on my climate were... useful.', cash: 150 },
      { t: 'Blight watch', ask: ['Blight\'s back on my street.', 'Keep every plant above 75% for five days.'], k: { kind: 'keep', hp: 75, d: 5, min: 1 }, goal: 'Keep every plant above 75% for 5 days', days: 12, thx: 'Clean for five days. You\'re harder to beat than I thought.', cash: 300 },
      { t: 'Rival\'s respect', ask: ['Let\'s settle it. Three A-grade harvests.', 'Do it and I\'ll never call you a hobby grower again.'], k: { kind: 'harvest', sp: null, n: 3, g: 'A' }, goal: 'Bring in 3 harvests at grade A or better', days: 40, thx: 'Fine. You\'re a real grower. Don\'t tell anyone I said that.', cash: 600 },
    ],
  };

  window.SAGA = { HOME, ACTS, CHAPS, CLUES, AREA, MET, REACT, opens, firstOf, goal, base, nineOf, label, EFFECTS, CHOICE_TXT, ENDINGS, FAV, moveBeats, allies, endingOf };
})();

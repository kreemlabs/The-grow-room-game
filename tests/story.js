/* Story test: starts a new story, then plays all sixteen chapters twice by meeting each chapter's goals directly.
   Checks that areas stay closed until their chapter, scenes and playable moments run, an old save picks up in the new
   chapters, and both paths reach the ending they should. Run from the repo root:  node tests/story.js */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium, devices } = require('playwright');
const root = path.resolve(__dirname, '..');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream' }); r.end(d); } }); });
const fails = []; const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const open = async old => {
    const ctx = await b.newContext(devices['iPhone SE']), pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && /at |Error/.test(m.text())) errs.push(m.text()); });
    await pg.addInitScript(o => { window.__noCel = 1; if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', 1); if (o) { localStorage.setItem('growroom.slot', '1'); } sessionStorage.setItem('growroom.enter', JSON.stringify({ kind: 'story', mode: 'guided' })); } }, old);
    await pg.goto(url); await pg.waitForFunction(() => window.GAME && GAME.get() && GAME.get().story, null, { timeout: 60000 }); return { ctx, pg, errs };
  };
  // play every chapter; pick = choice index per key
  const run = (pg, pick) => pg.evaluate(async pick => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), out = { seen: [], locks: [], stuck: null }, M = () => GAME.get();
    GAME.storyEnd(); await wait(300); M().opt.live = false; M().opt.autopause = false;
    for (let n = 0; n < 16; n++) {
      for (let i = 0; i < 60 && !(M().camp.ch === n && M().camp.seen) && !M().camp.done; i++) { if (M().camp.wait != null) M().hour = Math.max(M().hour, M().camp.wait); Object.assign(M().camp.f, pick); GAME.campTick(); await wait(30); }
      if (M().camp.done) break; if (M().camp.ch !== n) { out.stuck = `chapter ${n + 1} did not start (at ${M().camp.ch + 1})`; break; }
      out.seen.push(n); out.locks.push(Object.keys(SAGA.AREA).filter(k => GAME.areaLock(k)).join(','));
      const G = M(); // meet the goals
      const need = () => GAME.campObj().st.filter(x => !x.ok);
      for (let t = 0; t < 400 && M().camp.wait == null; t++) {
        for (const x of need()) { const k = x.g.k;
          if (k === 'plant' && !G.plants.length) SIM.plant(G, 'basil_genovese', 'coco', 0);
          if (k === 'harvest') G.harvests.unshift({ h: G.hour, id: 'basil_genovese', sp: 'Basil', grade: 'A', grams: 20, unit: 'g' });
          if (k === 'care') CLINIC.S(G).help++;
          if (k === 'orders') G.ordDone = (G.ordDone || 0) + 1; if (k === 'sale') G.sold = (G.sold || 0) + 10;
          if (k === 'gplant') { if (!G.garden) GARDEN.create(G); G.garden.plants.push({ id: 9e5 + t, sp: 'basil_genovese', slot: 0, health: 95, ageH: 100, stage: 'veg', rz: {}, st: {}, stress: {} }); }
          if (k === 'nine') { const p = SAGA.nineOf(G); if (p) { p.ageH = 24 * 22; out.nine = GAME.pName(p); } }
          if (k === 'nineh') G.harvests.unshift({ h: G.hour, id: 'cannabis_auto_cbd_charlotte_auto', sp: 'Halcyon Nine', grade: 'A', grams: 60, unit: 'g', nine: 1 });
          if (k === 'clone') G.nursery.plants.push(Object.assign(JSON.parse(JSON.stringify(G.plants[0] || G.nursery.plants[0])), { id: 8e5, motherId: 1, cut: false }));
          if (k === 'inspect' || k === 'keep') for (let s = G.plants.length; s < 4; s++) SIM.plant(G, 'basil_genovese', 'coco', s);
          if (k === 'friends') G.friends = { jun: 5, priya: 5, ines: 5 }; if (k === 'meet') G.meetN = (G.meetN || 0) + 1; }
        for (const W of [G, G.garden, G.nursery]) for (const p of (W && W.plants) || []) p.health = 96;
        G.money = Math.max(G.money, 5000); G.hour++; GAME.campTick(); await wait(3);
      }
      if (M().camp.wait == null) { out.stuck = `chapter ${n + 1} never finished: ${need().map(x => x.t + ' ' + x.prog).join('; ')}`; break; }
    }
    await wait(100); const c = M().camp; return Object.assign(out, { done: c.done, end: c.ending, clues: c.clues, f: c.f, msgs: (M().msgs || []).length, home: M().home, locksEnd: Object.keys(SAGA.AREA).filter(k => GAME.areaLock(k)).length });
  }, pick);
  let P = await open(); let R = await run(P.pg, { ally: 'ines', dex: 'help', mara: 'partner', stand: 'public', sam: 'forgive', open: 'ask', jun: 'open', end: 'expose' });
  console.log(JSON.stringify(R)); check(!R.stuck && R.done, 'all chapters play to the end' + (R.stuck ? ': ' + R.stuck : '')); check(R.end === 'reborn', 'evidence and a public voice reach Halcyon reborn'); check(R.clues && R.clues.length === 5, 'all five pieces of evidence found');
  check(R.locks[0] === 'nurs,market,kitchen,garden,shows,crew', 'a new story starts with only the grow room, shop and notebook'); check(R.locksEnd === 0 && R.locks[9] === '', 'every area is open by chapter 10'); check(R.nine === 'Halcyon Nine', 'the story plant keeps its name'); check(R.home === 4, 'the home grew to the warehouse'); check(!P.errs.length, 'no script errors ' + (P.errs[0] || '')); await P.ctx.close();
  P = await open(); R = await run(P.pg, { ally: 'priya', dex: 'sink', mara: 'go', stand: 'quiet', sam: 'cut', open: 'work', jun: 'shut', end: 'stay' }); check(R.done && R.end === 'lone', 'burning every bridge ends alone (' + (R.stuck || R.end) + ')'); check(!P.errs.length, 'no script errors on that path ' + (P.errs[0] || ''));
  // a closed area sends you back, and a save from before the chapters picks up with everything open
  const old = await P.pg.evaluate(async () => { const M = GAME.get(); M.camp = { act: 2, done: false, seen: true, f: { ally: 'priya' } }; GAME.campTick(); await new Promise(r => setTimeout(r, 400)); const c = M.camp; return { ch: c.ch, locks: Object.keys(SAGA.AREA).filter(k => GAME.areaLock(k)).length, clues: c.clues.length, ally: c.f.ally, label: SAGA.label(M) }; });
  check(old.ch === 7 && old.locks === 0 && old.clues === 2 && old.ally === 'priya', 'an older save continues in the right act ' + JSON.stringify(old));
  await b.close(); srv.close(); console.log(fails.length ? `\n${fails.length} check(s) failed` : '\nAll checks passed'); process.exit(fails.length ? 1 : 0);
})();

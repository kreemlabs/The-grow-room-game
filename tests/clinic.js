/* Patients test, on a phone-sized screen: someone arrives, a remedy goes home with them, they come back; the wrong, the unsafe
   and the far too strong; every visit can be solved; a save with the old back room is cleaned up.
   Run from the repo root: node tests/clinic.js [screenshot folder] */
const http = require('http'), fs = require('fs'), path = require('path'), { chromium, devices } = require('playwright');
const root = path.resolve(__dirname, '..'), out = process.argv[2];
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream' }); r.end(d); } }); });
const fails = [], check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
(async () => {
  await new Promise(r => srv.listen(0, r)); const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext(devices['iPhone SE']), pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.addInitScript(() => { window.__noCel = 1; window.__noMini = 1; localStorage.setItem('growroom.dev', '1'); if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', 1); sessionStorage.setItem('growroom.enter', JSON.stringify({ kind: 'dev', mode: 'guided' })); } });
  await pg.goto(`http://localhost:${srv.address().port}/`); await pg.waitForFunction(() => window.GAME && GAME.get(), null, { timeout: 30000 }); await pg.waitForTimeout(2500);
  const shot = async n => { if (out) { await pg.waitForTimeout(450); await pg.screenshot({ path: `${out}/${n}.png`, timeout: 120000 }); } };
  const tap = (sel, i = 0) => pg.evaluate(([s, i]) => { const e = [...document.querySelectorAll(s)].filter(x => x.offsetParent !== null && !x.disabled)[i]; if (!e) return false; (e.click ? e.click() : e.dispatchEvent(new MouseEvent('click', { bubbles: true }))); return true; }, [sel, i]);
  const wait = t => pg.waitForTimeout(t);
  const steps = n => pg.evaluate(n => { const M = GAME.get(); for (let i = 0; i < n; i++) SIM.step(M); }, n);
  const go = async () => { await tap('#homebtn'); await wait(400); await tap('[data-hmenu="market"] .hm-car'); await wait(400); const ok = await tap('[data-qa="market:care"]'); await wait(600); return ok; };
  // an old save with the back room in it
  const mig = await pg.evaluate(() => { const g = { hour: 500, money: 100, log: [], opt: { nostreet: true }, procEq: { backbench: true, stove: true }, street: { stage: 2, deals: [1] }, batches: [], stock: [{ u: 1, sp: 'basil_genovese', prod: 'tea', g: 50, q: .7, price: .2 }, { u: 2, sp: 'basil_genovese', prod: 'x', street: 1, g: 10, q: .5, price: 5 }] }; const $ = CLINIC.migrate(g); return { $, n: g.stock.length, s: g.street, e: g.procEq, m: g.money }; });
  check(mig.$ > 600 && mig.m === 100 + mig.$ && mig.n === 1 && !mig.s && !mig.e.backbench && mig.e.stove, 'an old back room is paid out and gone ' + JSON.stringify(mig));
  // every visit has at least one single remedy or two- to three-plant blend that works and that Dr Noor lets through
  const solve = await pg.evaluate(() => {
    const M = GAME.get(), all = PLANTS.filter(S => BLEND.noteOf(S.id)), by = {}; for (const S of all) (by[BLEND.noteOf(S.id)] = by[BLEND.noteOf(S.id)] || []).push(S.id);
    const out = {}; for (const id of CLINIC.ORDER) { const D = CLINIC.P[id]; D.v.forEach((v, i) => { M.clinic = { p: { [id]: { i, st: 'ask', log: [] } }, help: 0, q: [], ord: [], ordN: 0 }; const ways = [];
      const tryIt = (it, how) => { if (!CLINIC.stop(id, it) && CLINIC.judge(M, id, it).r === 'great') ways.push(how); };
      for (const ids of Object.values(by)) for (const sp of ids.slice(0, 12)) for (const prod of ['tea', 'tincture', 'salve', 'cannoil']) { if ((prod === 'cannoil') !== /cannabis|hemp/.test(sp)) continue; tryIt({ sp, prod, q: .85, g: 99, made: M.hour, shelf: 999 }, prod + ' ' + sp); }
      for (const f of 'tdb') for (const [a, A] of Object.entries(by)) for (const [b, B] of Object.entries(by)) for (const rest of [0, 1]) for (const sp of A.slice(0, 4)) for (const s2 of B.slice(0, 4)) { const x = BLEND.mix(f, [a, b], rest, { conc: v.need === 'strange' || v.need === 'dream' ? 2 : 0 }); tryIt({ sp, prod: 'blend', fx: x.fx, side: x.side, parts: [{ sp, g: 5 }, { sp: s2, g: 5 }], q: .85, g: 3, made: M.hour, shelf: 999 }, `blend ${f} ${a}>${b}${rest ? ' rested' : ''}`); }
      out[id + ' ' + (i + 1) + ' ' + v.need] = [...new Set(ways)].length + ' ' + ways.slice(0, 2).join(' / '); }); } delete M.clinic; return out; });
  if (out) console.log(solve); const dead = Object.entries(solve).filter(([, w]) => w.startsWith('0 ')).map(([k]) => k); check(!dead.length, 'every visit can be solved' + (dead.length ? ': not ' + dead.join(', ') : ''));
  // the first patient
  await pg.evaluate(() => { const M = GAME.get(); M.hour = 24 * 7 + 8; M.opt.live = false; PROC.addRaw(M, SIM.species('flower_herb_chamomile_german'), 90, .85); const r = M.stock[M.stock.length - 1], mk = (u, o) => M.stock.push(Object.assign(JSON.parse(JSON.stringify(r)), { u }, o)); mk(9001, { prod: 'tea', name: 'Chamomile tea', g: 80 }); mk(9002, { prod: 'blend', name: 'Velvet Rug', fx: ['sleep', 'melt'], side: ['dizzy'], parts: [{ sp: r.sp, g: 9 }], g: 3, unit: 'jar' }); mk(9003, { sp: 'root_ginger', prod: 'tea', name: 'Ginger tea', g: 40 }); });
  await steps(3); await wait(500); check(await pg.evaluate(() => !!GAME.get().clinic && !!GAME.get().clinic.p.koh), 'the first patient arrives'); check(await go(), 'Patients is in the Market menu'); await shot('1-patients');
  check(await tap('[data-info="pat:koh"]'), 'their card opens'); await wait(500); await shot('2-patient'); check(await pg.evaluate(() => !document.querySelector('[data-cgive="koh:9003"]')), 'ginger is stopped for someone on a blood thinner');
  const m0 = await pg.evaluate(() => GAME.get().money); check(await tap('[data-cgive="koh:9002"]'), 'a remedy that is too strong can be given'); await wait(500); check(await pg.evaluate(m => GAME.get().money > m && GAME.get().clinic.p.koh.st === 'try', m0), 'paid, and they try it at home'); await shot('3-trying');
  await tap('#sheet .sclose'); await steps(49); await wait(1500); check(await pg.evaluate(() => { const s = GAME.get().clinic.p.koh; return s.i === 0 && s.st === 'ask' && s.log[0].r === 'strong' && GAME.get().clinic.help === 0; }), 'far too strong: no harm, and another try');
  await go(); await tap('[data-info="pat:koh"]'); await wait(400); await tap('[data-cgive="koh:9001"]'); await wait(400); await tap('#sheet .sclose'); await steps(49); await wait(1500);
  check(await pg.evaluate(() => { const c = GAME.get().clinic; return c.help === 1 && c.p.koh.i === 1 && c.p.koh.log[0].r === 'great'; }), 'chamomile tea helps him sleep');
  // the tea kit and chamomile from chapter 3 are enough for the first patient
  const gift = await pg.evaluate(() => { const g = SAGA.CHAPS[2].gift, M = JSON.parse(JSON.stringify(GAME.get())); M.stock = []; M.batches = []; M.procEq = {}; g.eq.forEach(k => { M.procEq[k] = true; }); PROC.addRaw(M, SIM.species(g.raw[0]), g.raw[1], g.raw[2]); const e = PROC.start(M, 'tea', M.stock[0].u, M.stock[0].g); for (let i = 0; i < 96; i++) { M.hour++; PROC.tick(M); } const it = M.stock.find(x => x.prod === 'tea'); M.clinic = { p: { koh: { i: 0, st: 'ask', log: [] } } }; return it ? [Math.round(it.g), CLINIC.course(it), CLINIC.judge(M, 'koh', it).r] : ['no tea', e]; });
  check(gift[0] >= gift[1] && gift[2] === 'great', 'the chapter 3 gift is enough for the first patient ' + gift);
  // cannabis goes to patients and the clinic only
  await pg.evaluate(() => { const M = GAME.get(), S = SIM.species('cannabis_auto_cbd_charlotte_auto'); PROC.addRaw(M, S, 60, .9); const r = M.stock[M.stock.length - 1]; r.prod = 'cured'; r.name = 'Cured flower'; M.clinic.ord.push({ id: 77, kind: 'cbd', prod: 'cured', amt: 25, unit: 'g', grade: 'B', pay: 320, due: M.hour + 2400 });
    Object.assign(M.clinic.p, { ruth: { i: 1, st: 'try', due: M.hour + 400, res: { r: 'great', it: 'Ginger tea' }, log: [{ i: 0, r: 'great', it: 'Ginger tea' }], tries: 1, rel: 1 }, nell: { i: 2, st: 'done', rel: 2, tries: 2, log: [{ i: 0, r: 'great', it: 'Lemon balm tea' }, { i: 1, r: 'some', it: 'Rosemary tea' }] }, theo: { i: 0, st: 'ask', rel: 0, tries: 0, log: [] } }); });
  check(await pg.evaluate(() => CLINIC.isCBD('cannabis_auto_cbd_charlotte_auto')), 'Halcyon Nine counts as CBD-rich');
  await go(); await shot('4-list'); check(await tap('[data-cord="77"]'), 'the clinic takes cured flower'); await wait(400); check(await pg.evaluate(() => !GAME.get().clinic.ord.some(o => o.id === 77)), 'supply order delivered');
  await tap('[data-info="pat:theo"]'); await wait(400); await shot('5-theo');
  check(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing runs off the side of the phone');
  await tap('#sheet .sclose'); if (out) { await pg.evaluate(() => { window.__noCel = 0; const M = GAME.get(), s = M.clinic.p.koh; s.st = 'back'; s.i = 0; s.res = { r: 'strong', odd: 'melt', it: 'Velvet Rug' }; M.clinic.q = [['res', 'koh']]; }); await wait(6000); await shot('6-strong'); }
  check(!errs.length, `no script errors${errs.length ? ' (' + errs.join(' | ') + ')' : ''}`);
  await b.close(); srv.close(); console.log(fails.length ? `\n${fails.length} check(s) failed` : '\nAll checks passed'); process.exit(fails.length ? 1 : 0);
})();

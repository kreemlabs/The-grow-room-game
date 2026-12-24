/* Blend bench test: makes blends through the real screens at phone size, has a friend taste one, hands one to a customer,
   and checks the rules (rest, tempering, concentration). Run from the repo root: node tests/blend.js [screenshot folder] */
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
  const rules = await pg.evaluate(() => { const m = BLEND.mix, r = [];
    r.push([m('t', ['calm', 'sleepy'], 0).side.includes('foggy'), 'sleep blend served young gives a foggy morning']);
    r.push([!m('t', ['calm', 'sleepy'], 1).side.length && m('t', ['calm', 'sleepy'], 1).fx.includes('sleep'), 'four nights of rest clear it']);
    r.push([!m('t', ['calm', 'sleepy', 'green'], 0).side.length, 'a fresh helper clears it too']);
    r.push([m('t', ['bright', 'sweet'], 0).fx.includes('trails') && !m('t', ['bright', 'sweet'], 1).fx.length, 'strange effects fade with rest']);
    r.push([!m('d', ['calm', 'sleepy'], 0, { conc: 1 }).fx.includes('dream'), 'one step of strength is still a remedy']);
    { const x = m('d', ['calm', 'sleepy'], 1, { conc: 2 }); r.push([x.fx.includes('sleep') && x.fx.includes('dream') && x.side.includes('dizzy'), 'two steps tip a remedy over']); }
    { const x = m('d', ['calm', 'sleepy'], 1, { conc: 3 }); r.push([!x.fx.includes('sleep') && x.fx.includes('dream'), 'three steps leave only the strange part']); }
    r.push([!m('t', ['warm', 'deep'], 0).fx.length && m('b', ['warm', 'deep'], 0).fx.includes('muscles'), 'muscles only answer to a balm']);
    r.push([['kratom_red_vein', 'coca', 'salvia_divinorum'].every(k => !BLEND.noteOf('leaf_shrub_' + k)) && !BLEND.noteOf('flower_herb_breadseed_poppy_hens_and_chicks'), 'controlled plants stay off the bench']);
    const N = new Set(Object.keys(BLEND.NOTES).filter(n => !/thc|cbd/.test(n))); r.push([BLEND.ASK.every(a => BLEND.solvable(a, N)), 'every request can be solved without cannabis']);
    r.push([Object.keys(BLEND.FX).every(k => Object.values(BLEND.LINK).includes(k)), 'every effect can be found']); return r; });
  rules.forEach(([ok, w]) => check(ok, w));
  await pg.evaluate(() => { const M = GAME.get(), add = (id, g, q) => PROC.addRaw(M, SIM.species(id), g, q); M.procEq = { teakit: true, tincture: true, stove: true }; add('flower_herb_chamomile_german', 260, .84); add('root_valerian', 500, .78); add('leafy_herb_parsley', 400, .7); add('leafy_herb_peppermint', 700, .8); add('strawberry_dn', 900, .8); add('root_ashwagandha', 400, .8); add('pepper_cayenne', 500, .8); add('cannabis_photo_charlotte_s_web', 120, .86); });
  await tap('#homebtn'); await wait(400); await tap('[data-hmenu="kitchen"] .hm-car'); await wait(400); check(await tap('[data-qa="kitchen:blend"]'), 'Blends is in the Kitchen menu'); await wait(700); await shot('1-empty');
  const pick = async (slot, id) => { await tap(`[data-info="blp:${slot}"]`); await wait(300); if (slot === 1 && id === 'root_valerian') await shot('2-pick'); return pg.evaluate(([s, id]) => { const u = GAME.get().stock.find(i => i.sp === id && !i.prod).u, e = document.querySelector(`[data-blset="${s}:${u}"]`); if (e) e.click(); return !!e; }, [slot, id]); };
  check(await pick(0, 'flower_herb_chamomile_german'), 'lead picked'); await wait(350); check(await pick(1, 'root_valerian'), 'helper picked'); await wait(350); await shot('3-bench');
  await tap('[data-blgo]'); await wait(600); check(await pg.evaluate(() => GAME.get().batches.length === 1), 'batch started');
  const steps = n => pg.evaluate(n => { const M = GAME.get(); for (let i = 0; i < n; i++) SIM.step(M); }, n);
  await steps(25); await wait(600); await tap('[data-blm="jars"]'); await wait(400); await shot('4-jars'); await tap('[data-info^="blj:"]'); await wait(400); await shot('5-jar');
  await pg.evaluate(() => { document.querySelector('#blname').value = 'Goodnight Moon'; }); await tap('[data-blname]'); await wait(300); check(await pg.evaluate(() => GAME.get().stock.some(i => i.name === 'Goodnight Moon')), 'blend named');
  check(await pg.evaluate(() => { const p = GAME.get().stock.find(i => i.prod === 'blend').parts; return p.length === 2 && p[0].sp === 'flower_herb_chamomile_german' && p[0].g > 0; }), 'jar remembers what went in');
  check(await tap('[data-bltaste$=":you"]'), 'tasting offered'); await wait(500); check(await pg.evaluate(() => GAME.get().bl.seen.sleep === 1 && GAME.get().stock.some(i => i.name === 'Goodnight Moon')), 'tasting finds Sound sleep and keeps the name'); await shot('6-tasted');
  await steps(30); check(await pg.evaluate(() => Object.values(GAME.get().bl.book)[0].sideK === 1), 'side effects known the morning after');
  await pg.evaluate(() => { const M = GAME.get(); M.orders = []; const o = BLEND.offer(M, 'n1'); o.grams = 1; const q = BLEND.offer(M, 'l1'); q.grams = 1; delete M.bl.newAsk; });
  await tap('#sheet .sclose'); await wait(400); await tap('[data-blm="bench"]'); await wait(400); await shot('7-ask'); await pg.evaluate(() => GAME.get().orders.length); await tap('.bl-ask'); await wait(400); await shot('8-order');
  const before = await pg.evaluate(() => GAME.get().money); check(await tap('[data-blserve]'), 'jar handed over'); await wait(500);
  check(await pg.evaluate(m => GAME.get().bl.rev[0].v === 'side' && GAME.get().money >= m, before), 'foggy sleep blend helps, with a catch');
  await tap('[data-blm="book"]'); await wait(400); await shot('9-book');
  await pg.evaluate(() => { const b = document.createElement('button'); b.dataset.proctab = 'orders'; document.querySelector('#view').appendChild(b); b.click(); }); await wait(500); await shot('10-orders'); check(await pg.evaluate(() => !!document.querySelector('.ocard.blend')), 'request shows in Market orders');
  await tap('.ocard.blend [data-odecline]'); await wait(300); check(await pg.evaluate(() => !document.querySelector('.ocard.blend')), 'request can be declined');
  check(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing runs off the side of the phone');
  await pg.evaluate(() => GAME.info('stat:x')).catch(() => { });
  check(!errs.length, `no script errors${errs.length ? ' (' + errs.join(' | ') + ')' : ''}`);
  await b.close(); srv.close(); console.log(fails.length ? `\n${fails.length} check(s) failed` : '\nAll checks passed'); process.exit(fails.length ? 1 : 0);
})();

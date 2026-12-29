/* Seeds test: starters, levels, gifts, family trees, Dr Noor, free seeds, older saves and the breeding notes.
   Run from the repo root:  node tests/strains.js [folder for screenshots] */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium, devices } = require('playwright');
const root = path.resolve(__dirname, '..'), shots = process.argv[2];
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream' }); r.end(d); } }); });
const fails = []; const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext(devices['Pixel 5']), pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (/strain notes/.test(m.text())) errs.push(m.text()); });
  await pg.addInitScript(() => { window.__noCel = 1; if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', 1); sessionStorage.setItem('growroom.enter', JSON.stringify({ kind: 'free', mode: 'guided' })); } });
  await pg.goto(url); await pg.waitForFunction(() => window.GAME && GAME.get() && window.STRAINS, null, { timeout: 60000 }); await pg.waitForTimeout(1500);
  const shot = async n => { if (shots) { await pg.waitForTimeout(500); await pg.screenshot({ path: path.join(shots, n + '.png') }); } };
  const ev = (f, a) => pg.evaluate(f, a);

  const st = await ev(() => { const M = GAME.get(), o = {}; PLANTS.forEach(S => { const c = o[S.category] = o[S.category] || [0, 0]; c[1]++; if (STRAINS.open(M, S)) c[0]++; }); return { on: STRAINS.on(M), o }; });
  check(st.on, 'a new game collects seeds'); for (const c in st.o) check(st.o[c][0] >= 3 && st.o[c][0] <= 8, `${c}: ${st.o[c].join(' of ')} open at the start`);
  const climb = await ev(() => { const M = GAME.get(), x0 = M.xp, out = []; for (const x of [0, 300, 900, 1800, 3200, 5000, 7500, 11000, 15500]) { M.xp = x; out.push(PLANTS.filter(S => STRAINS.open(M, S)).length); } M.xp = x0; return { out, n: PLANTS.length }; });
  check(climb.out.every((n, i) => !i || n > climb.out[i - 1]) && climb.out[8] === climb.n, `every level opens more: ${climb.out.join(', ')}`);

  // the screens
  await ev(() => document.querySelector('[data-act="plantfirst"]') ? 0 : 0);
  await ev(() => { const b = document.createElement('button'); b.dataset.act = 'plantfirst'; document.body.appendChild(b); b.click(); b.remove(); }); await pg.waitForSelector('#pickq');
  await pg.click('[data-pcat="Cannabis"]'); await ev(() => document.querySelector('.plist').scrollIntoView()); await shot('1-chooser');
  const rows = await ev(() => { const L = [...document.querySelectorAll('.plist .lrow')]; return { open: L.filter(x => x.dataset.pick).length, lock: L.filter(x => x.classList.contains('lk')).length, order: L.findIndex(x => x.classList.contains('lk')) === L.filter(x => x.dataset.pick).length }; });
  check(rows.open === 8 && rows.lock > 40 && rows.order, `cannabis list: ${rows.open} open first, ${rows.lock} locked after`);
  await ev(() => [...document.querySelectorAll('.plist .lrow')].find(x => /Rainbow Zest/.test(x.textContent)).click()); await pg.waitForSelector('.brg');
  const txt = await ev(() => document.querySelector('.brg').parentElement.innerText);
  check(/What colour will you get/.test(txt) && /Usual terpenes/.test(txt) && /THC usually/.test(txt) && /Not open yet/.test(txt) && !/Choose this plant/.test(txt), 'a locked strain shows its notes and how to open it'); await shot('2-rainbow');
  await ev(() => GAME.seedBook()); await pg.waitForSelector('.bkg'); await shot('3-collection');
  await pg.click('[data-bookcat="Peppers"]'); await pg.waitForTimeout(300); await shot('4-peppers');

  const gate = await ev(() => { const M = GAME.get(), S = STRAINS.byName['Rainbow Zest'], n = M.nursery ? M.nursery.plants.length : 0, b = document.createElement('button'); b.dataset.nsow = S.id; b.dataset.nseed = 'reg'; document.body.appendChild(b); b.click(); b.remove(); return (M.nursery ? M.nursery.plants.length : 0) === n; });
  check(gate, 'a locked strain cannot be sown');

  // friends
  const g = await ev(() => { const M = GAME.get(), S = STRAINS.nextGift(M, 'sam', 0), c0 = BREED.seedCost(M, S, 'reg'); STRAINS.gift(M, 'sam', S); const o = { n: S.name, was: c0, now: BREED.seedCost(M, S, 'reg'), open: STRAINS.open(M, S), again: STRAINS.nextGift(M, 'sam', 3) }; for (let i = 0; i < 3; i++) STRAINS.used(M, S, 'reg'); o.after = BREED.seedCost(M, S, 'reg'); return o; });
  check(g.open && g.was > 0 && g.now === 0 && g.after === g.was && !g.again, `Sam gives ${g.n}: 3 free seeds, then the normal price, and no second gift the same week`);
  const visit = await ev(async () => { const M = GAME.get(), n0 = Object.keys(M.strains.got || {}).length; GAME.visit('priya'); await new Promise(r => setTimeout(r, 1500)); return { n0, n1: Object.keys(M.strains.got || {}).length, l: M.log.slice(0, 4).map(x => x.text) }; });
  check(visit.n1 > visit.n0, 'a visit to Priya brings seeds home: ' + (visit.l.find(x => /New seeds/.test(x)) || ''));

  // family tree
  const fam = await ev(() => { const M = GAME.get(), P = STRAINS.byName['Afghani'], C = STRAINS.byName['Northern Lights'], a = STRAINS.open(M, C); M.harvests.unshift({ h: M.hour, id: P.id, sp: P.name, grade: 'C', grams: 40, unit: 'g' }); STRAINS.family(M); const b = STRAINS.open(M, C); M.harvests.unshift({ h: M.hour, id: P.id, sp: P.name, grade: 'A', grams: 40, unit: 'g' }); const f = STRAINS.family(M).map(S => S.name); return { a, b, f, c: STRAINS.open(M, C) }; });
  check(!fam.a && !fam.b && fam.c, `a grade A Afghani opens ${fam.f.join(', ')}, a grade C does not`);

  // patients: at level 1 every visit must be solvable with what is open plus what Dr Noor finds
  const pat = await ev(() => { const M = GAME.get(), bad = []; for (const id in CLINIC.P) for (const [i, v] of CLINIC.P[id].v.entries()) { const N = STRAINS.NEED[v.need]; if (!N || !N.some(n => STRAINS.byName[n])) bad.push(`${id} ${i} ${v.need}`); } return bad; });
  check(!pat.length, 'Dr Noor can find seed for every patient need' + (pat.length ? ': ' + pat.join('; ') : ''));

  // every plant has notes that never promise
  const notes = await ev(() => { const bad = []; let n = 0; for (const S of PLANTS) { const B = STRAINS.brings(S), t = Object.values(B).join(' '); if (/always |guarantee|will be |undefined|NaN/.test(t)) bad.push(S.name + ': ' + t); if (['Cannabis', 'Peppers'].includes(S.category)) { n++; if (!B.nose || !B.lab) bad.push(S.name + ' has no notes'); } } return { n, bad }; });
  check(!notes.bad.length, `notes on all ${notes.n} cannabis and peppers, none that promise` + (notes.bad.length ? ': ' + notes.bad.slice(0, 5).join(' | ') : ''));
  await ev(() => { GAME.get().hunt = Object.assign(GAME.get().hunt || {}, { bench: true }); GAME.openSow('Cannabis'); }); await pg.waitForTimeout(500); await ev(() => { const l = [...document.querySelectorAll('.sowr.lk')][0]; if (l) l.scrollIntoView({ block: 'center' }); }); await shot('6-sow');
  await ev(() => GAME.huntSheet()); await pg.waitForTimeout(400); await shot('5-hunt');

  // saved seed runs out as it is sown (crops on js/cross.js)
  const left = await ev(() => { const G = SIM.newGame(), S = PLANTS.find(s => CROSS.of(s)); G.money = 1e6; const p = SIM.plant(G, S.id, 'coco', 0); p.stage = 'fruit'; p.ripe = 1; p.yieldMass = 50; const e = CROSS.saveSeeds(G, p, G), n = e.n; G.plants = []; for (let i = 0; i < 3; i++) SIM.plant(G, S.id, 'coco', i, null, 'bank:' + e.id); return [n, e.n]; });
  check(left[1] === left[0] - 3, `planting 3 saved seeds takes 3 from the packet (${left[0]} to ${left[1]})`);

  // older saves
  const old = await ev(() => { const M = JSON.parse(JSON.stringify(GAME.get())); delete M.strains; const all = PLANTS.every(S => STRAINS.open(M, S)); M.xp = 0; const G = STRAINS.byName['Gelato']; M.harvests.push({ h: 1, id: G.id, sp: 'Gelato', grade: 'B', grams: 1, unit: 'g' }); STRAINS.turnOn(M); return { all, kept: STRAINS.open(M, G), shut: !STRAINS.open(M, STRAINS.byName['Rainbow Zest']) }; });
  check(old.all && old.kept && old.shut, 'an older save has everything; switching over keeps what it has grown');
  check(!errs.length, 'no script errors' + (errs.length ? ': ' + errs.slice(0, 4).join(' | ') : ''));
  await b.close(); srv.close(); console.log(fails.length ? `\n${fails.length} failed` : '\nAll good'); process.exit(fails.length ? 1 : 0);
})();

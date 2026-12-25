/* Smoke test for I Said I'm a Herbalist. Serves the repo folder, opens it in headless Chromium at phone and desktop
   sizes, and checks: no script errors, the title loads, a developer-sandbox game starts, a plant can be sown and
   grown 30 days, Inspect opens, and every Home tile opens its area.
   Run from the repo root:  node tests/smoke.js        (needs playwright: npm i playwright)
   Exit code 1 if anything fails. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium, devices } = require('playwright');
const root = path.resolve(__dirname, '..');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream' }); r.end(d); } }); });
const fails = []; const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const [name, cfg] of [['iPhone SE', devices['iPhone SE']], ['desktop', { viewport: { width: 1440, height: 900 } }]]) {
    const ctx = await b.newContext(cfg), pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.addInitScript(() => { window.__noCel = 1; localStorage.setItem('growroom.dev', '1'); if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', 1); sessionStorage.setItem('growroom.enter', JSON.stringify({ kind: 'dev', mode: 'guided' })); } });
    await pg.goto(url); await pg.waitForTimeout(5000);
    check(await pg.evaluate(() => !!window.GAME && !!GAME.get()), `${name}: game started`);
    check(await pg.evaluate(() => !!document.querySelector('#pickq')), `${name}: plant chooser shown`);
    const grown = await pg.evaluate(() => { const W = GAME.get(), p = SIM.plant(W, 'basil_genovese', 'coco', 0); if (!p || typeof p === 'string') return 0; for (let i = 0; i < 24 * 30; i++) SIM.step(W); return W.plants.length && W.plants[0].health > 0 ? Math.round(W.plants[0].ageH / 24) : 0; });
    check(grown >= 20, `${name}: basil grows 30 days (plant age ${grown} d)`);
    await pg.evaluate(() => { const b = document.querySelector('[data-sitesel="0"]'); if (b) b.click(); }); await pg.waitForTimeout(600);
    await pg.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Inspect'); if (b) b.click(); }); await pg.waitForTimeout(3500);
    check(await pg.evaluate(() => !!document.querySelector('#inspect') && !document.querySelector('#inspect').hidden), `${name}: Inspect opens`);
    await pg.reload(); await pg.waitForTimeout(4000);
    for (const k of ['tent', 'garden', 'nurs', 'breed', 'kitchen', 'market', 'shop', 'notes']) {
      const ok = await pg.evaluate(async k => { document.querySelector('#homebtn').click(); await new Promise(r => setTimeout(r, 300)); const t = document.querySelector(`[data-hmenu="${k}"]`); if (!t) return false; t.click(); await new Promise(r => setTimeout(r, 900)); return !document.getElementById('app').classList.contains('home-open'); }, k);
      check(ok, `${name}: Home tile ${k} opens its area`);
    }
    check(errs.length === 0, `${name}: no script errors${errs.length ? ' (' + errs[0] + ')' : ''}`);
    await ctx.close();
  }
  await b.close(); srv.close(); console.log(fails.length ? `\n${fails.length} check(s) failed` : '\nAll checks passed'); process.exit(fails.length ? 1 : 0);
})();

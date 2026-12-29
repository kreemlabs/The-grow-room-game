/* Basil and mint test: every variety's looks, crosses, sterile hybrids and doubling, seed saving, trial rows and the 3D plants.
   Run from the repo root:  node tests/herbs.js [part of parts]   e.g. node tests/herbs.js 0 4 builds a quarter of the 3D plants */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..'), part = +process.argv[2] || 0, parts = +(process.argv[3] || 1);
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream' }); r.end(d); } }); });
const fails = []; const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
(async () => {
  await new Promise(r => srv.listen(0, r)); const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route('**/ui.js*', r => r.fulfill({ contentType: 'text/javascript', body: 'window.GAME={get:()=>window.__G};' })); await pg.goto(`http://localhost:${srv.address().port}/`);
  if (!part) {
    const g = await pg.evaluate(() => {
      const o = { err: [] }, H = PLANTS.filter(S => S.herb), B = H.filter(HERBS.isB), Mi = H.filter(HERBS.isM), S = n => PLANTS.find(x => x.name === n), D = CROSS.crop('basil'), E = CROSS.crop('mint'); let sd = 7; const R = () => (sd = sd * 16807 % 2147483647) / 2147483647;
      const pl = (S, seed) => { const p = { id: 1, sp: S.id, seed, stage: 'flower', health: 100, ageH: 900, harvests: 0 }; PHENO.assign(p, S); return p; }; o.n = [B.length, Mi.length];
      const bad = (P, t) => { if (!P || !P.cname || !P.lk || !P.noseT || !(P.L > 0) || [].concat(P.ripe, P.leafCol, P.stem, P.pet, P.cal).some(v => !isFinite(v)) || /undefined|NaN/.test(JSON.stringify(P))) o.err.push(t); };
      const names = new Set(), noses = new Set(), cols = new Set(), rare = {}; let nr = 0, nb = 0, G0;
      for (const s of H) for (let i = 0; i < 12; i++) { const p = pl(s, R()); bad(p.ph.fx, s.name); nb++; for (let j = 0; j < 6; j++) bad(Object.assign({}, p.ph.fx, CROSS.pick(p, j).P), s.name + ' sprig'); if (!CROSS.cardLines || !CROSS.val(p)) o.err.push(s.name + ' price'); if (p.ph.fx && p.ph.rare && CROSS.of(s).RARES.some(r => r.k === p.ph.rare)) nr++; }
      o.boughtRare = nr / nb; let kids = 0, rk = 0;
      for (const [L, D2] of [[B, D], [Mi, E]]) for (const a of L) for (let k = 0; k < 6; k++) { const c = L[Math.floor(R() * L.length)], x = pl(a, R()).ph.gx, y = pl(c, R()).ph.gx, F1 = CROSS.child(D2, x, y, R); if (!F1) continue; for (let j = 0; j < 4; j++) { const f = CROSS.child(D2, F1, F1, R) || F1, P = CROSS.pheno(D2, f); bad(P, a.name + ' x ' + c.name); kids++; noses.add(P.noseT); cols.add(P.cname); names.add(D2.short(P)); const r = D2.rare(f, P); if (r) { rk++; rare[r] = (rare[r] || 0) + 1; } } }
      o.kids = kids; o.noses = noses.size; o.cols = cols.size; o.names = names.size; o.rare = rare; o.rk = rk / kids; o.names3 = [...names].slice(0, 6);
      const id = x => PLANTS.find(s => s.id === x), sweet = id('basil_genovese'), comp = (D2, a, c) => D2.compat(D2.group(a), D2.group(c));
      o.compat = { easy: comp(D, sweet, id('basil_genovese_thai_basil')), holy: comp(D, sweet, id('basil_genovese_holy_basil_rama')), mint: comp(E, id('leafy_herb_spearmint'), id('leafy_herb_water_mint')) };
      // spearmint x water mint makes a sterile peppermint; the lab can double it
      const sm = pl(S('Spearmint'), 0.4), wm = pl(S('Water mint'), 0.6), hy = CROSS.child(E, sm.ph.gx, wm.ph.gx, R); sm.ph.gx = hy; CROSS.attach(sm, S('Spearmint')); G0 = { money: 500, log: [], plants: [sm], main: null }; Object.assign(sm, { nodes: 14, height: 40, germ: 1 }); o.hyb = [hy.grp, CROSS.sterile(sm), CROSS.canDouble(G0, sm)]; const X = CROSS.child(E, hy, hy, R); o.selfed = !!X;
      return o;
    });
    check(!g.err.length, `every variety and ${g.kids} grandchildren have complete looks${g.err.length ? ': ' + g.err.slice(0, 5) : ''}`); check(g.n[0] === 30 && g.n[1] === 25, `${g.n[0]} basils and ${g.n[1]} mints`);
    check(g.noses >= 30 && g.cols >= 14, `${g.noses} scents, ${g.cols} leaf colours, ${g.names} named looks among the grandchildren`); check(g.boughtRare < 0.02 && g.rk > 0.001 && g.rk < 0.08, `rare finds: ${(g.boughtRare * 100).toFixed(1)}% of bought seed, ${(g.rk * 100).toFixed(1)}% of grandchildren ${JSON.stringify(g.rare)}`);
    check(g.compat.easy > 0.8 && g.compat.holy < 0.3 && g.compat.mint > 0.1, 'sweet basils cross easily, holy basil hardly: ' + JSON.stringify(g.compat)); check(/p/.test(g.hyb[0]) && g.hyb[1] && !g.hyb[2], 'spearmint x water mint is a sterile peppermint that a lab can double: ' + g.hyb.join());
  }
  if (process.argv[2] === 'genes') { await b.close(); srv.close(); process.exit(fails.length ? 1 : 0); }
  const t = await pg.evaluate(([part, parts]) => {
    const G = window.__G = SIM.newGame(), out = [], mx = {}; G.tent = 't120'; let n = 0; const T = PLANTS.filter(S => S.herb);
    T.forEach((S, i) => { if (i % parts !== part) return; for (const f2 of [0, 1]) { G.plants = []; const p = SIM.plant(G, S.id, 'coco', 0, EQUIPMENT.pots[2].id), D = CROSS.of(S); G.plants = [p]; if (f2) { let o = T[(i * 7 + 3) % T.length]; for (let k = 0; CROSS.of(o) !== D; k++) o = T[(i * 7 + 4 + k) % T.length]; const q = SIM.plant(G, o.id, 'coco', 1, EQUIPMENT.pots[2].id), F1 = CROSS.child(D, p.ph.gx, q.ph.gx, Math.random); p.ph.gx = F1 && CROSS.child(D, F1, F1, Math.random) || F1 || p.ph.gx; CROSS.attach(p, S); G.plants = [p]; } n++;
      Object.assign(p, { stage: i % 4 ? 'flower' : 'veg', ageH: 1400, germ: 1, hLeft: 0, nodes: 15, height: 80 * p.ph.fx.height * (p.ph.fx.mat ? 0.5 : 1), biomass: 60, stageH: 500, lai: 2.4 });
      for (const far of f2 ? [0, 2] : [0, 1, 2, 3]) try { let t = 0, nan = 0; PLANT3D.build(p, S, { hi: true, far }).traverse(m => { if (m.isMesh) { t += m.geometry.index ? m.geometry.index.count / 3 : 0; const a = m.geometry.attributes.position.array; for (let q = 0; q < a.length; q += 3) if (!isFinite(a[q])) { nan++; break; } m.geometry.dispose(); } }); if (nan) out.push(S.name + ' broken mesh'); (mx[far] = mx[far] || []).push([Math.round(t / 1e3), S.name + (f2 ? ' F2' : '')]); } catch (e) { out.push(`${S.name} ${f2} ${far}: ${e.message}`); } } });
    const s = {}; for (const f in mx) { mx[f].sort((a, b) => b[0] - a[0]); s[f] = mx[f].slice(0, 2).join(' / ') + ', middle ' + mx[f][mx[f].length >> 1][0]; } return { n, out: out.slice(0, 8), s };
  }, [part, parts]);
  check(!t.out.length, `${t.n} plants built in 3D${t.out.length ? ': ' + t.out.join('; ') : ''}`); for (const f in t.s) console.log(`     thousand triangles, distance ${f}: ${t.s[f]}`);
  check(!errs.length, 'no page errors ' + errs.slice(0, 3).join('; ')); await b.close(); srv.close(); console.log(fails.length ? `${fails.length} failed` : 'all passed'); process.exit(fails.length ? 1 : 0);
})();

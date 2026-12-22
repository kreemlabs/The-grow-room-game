// node grow.js -> save.json : two cannabis plants grown with good care to day N
const { chromium } = require('playwright');
const DAYS = +(process.argv[2] || 88);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 900, height: 900 } });
  pg.on('pageerror', e => console.log('ERR', e.message));
  await pg.addInitScript(() => { window.__noCel = true; window.__noMini = true; localStorage.clear(); let s = 12345; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647; });
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForTimeout(2500);
  const res = await pg.evaluate((DAYS) => {
    const strains = [['Purple Punch', 'purple'], ['White Widow', 'green']];
    const G = SIM.newGame(); G.money = 1e6; G.tent = 't120'; G.opt = Object.assign({}, GAME.get().opt);
    const best = EQUIPMENT.lights.slice().sort((a, b) => b.eff * Math.min(b.watts, 800) - a.eff * Math.min(a.watts, 800))[0];
    G.cells = [0, 1, 2, 3].map(() => ({ id: best.id, dim: 30, height: 195, on: 6, hours: 18 }));
    G.fan = { id: 'fan6', mode: 'auto', speed: 50 };
    for (const k of ['clipfan', 'controller_pro', 'ac_split', 'dehumidifier_l', 'humidifier', 'heater_m', 'co2', 'combo_pro', 'parmeter', 'irgun', 'microscope', 'ties', 'net', 'yoyo', 'shears', 'loupe']) G.gear[k] = true;
    const pot = EQUIPMENT.pots.find(x => /5 gal/.test(x.name)).id;
    const out = [];
    strains.forEach(([name, want], i) => {
      const S = PLANTS.find(x => x.name === name);
      const p = SIM.plant(G, S.id, 'coco', i, pot);
      let bs = -9, bestSeed;
      for (let k = 0; k < 600; k++) { p.seed = Math.random(); p.ph = null; PHENO.assign(p, S); const ph = p.ph; let s = (want === 'purple' ? ph.colour === 'purple' : ph.colour === 'green') ? 5 : 0; if ((ph.mut || []).length) s -= 5; if (ph.sex === 'm' || p.male) s -= 20; s += ph.form.bud.frost; if (s > bs) { bs = s; bestSeed = p.seed; } }
      p.seed = bestSeed; p.ph = null; PHENO.assign(p, S); p.mutHidden = false; p.germDays = 4;
      out.push({ name, flip: DAYS - 14 - S.photo.flowerDays + 10, colour: p.ph.colour });
    });
    let guard = 0;
    while (!G.plants.every(p => !SIM.sprouting(p) && p.ageH >= DAYS * 24) && guard++ < 24 * 130) {
      const p0 = G.plants[0], e0 = SIM.stageEnv(p0);
      G.set = { day: e0.temp[1], night: e0.night, rh: (e0.rh[0] + e0.rh[1]) / 2, co2: 1100 };
      G.plants.forEach((p, i) => {
        const S = SIM.species(p.sp), e = SIM.stageEnv(p), c = G.cells[p.slot], d = p.ageH / 24, o = out[i];
        if (SIM.sprouting(p)) { c.hours = 18; if (p.rz.water / p.rz.cap < 0.5) p.rz.water = p.rz.cap * 0.6; return; }
        c.hours = d >= o.flip ? 12 : 18;
        const top = SIM.potH(p) + p.height, dist = Math.max(2, c.height - 10 - top);
        const full = SIM.ppfdAt(SIM.cellPPFD45(G, c, 100), dist);
        c.dim = Math.max(10, Math.min(100, Math.round(e.ppfd[1] / full * 100)));
        if (p.rz.water / p.rz.cap < 0.55) { const bloom = p.stage === 'stretch' || p.stage === 'flower'; SIM.water(G, p, { ec: (e.ec[0] + e.ec[1]) / 2, ph: 5.9, formula: bloom ? 'bloom' : 'grow' }, true); }
        const T = p.train, tr = a => { if (SIM.TRAIN[a] && SIM.TRAIN[a].ok(p, G)) SIM.train(G, p, a); };
        if (p.stage === 'veg') { if (T.topped === 0 && p.nodes >= 5) tr('top'); if (!T.lst && p.nodes >= 4 && T.topped >= 1) tr('lst'); }
      });
      SIM.step(G);
      G.plants.forEach(p => { p.pestDmg = 0; p.pests = null; p.mold = 0; p.pm = 0; p.rootRot = 0; if (p.health < 100) p.health = Math.min(100, p.health + 0.5); });
    }
    const M = GAME.get(); const keep = { tut: M.tut, story: M.story, opt: M.opt };
    const sv = Object.assign({}, M, G, { opt: M.opt });
    return { save: JSON.stringify(sv), info: G.plants.map(p => ({ sp: p.sp, stage: p.stage, d: p.ageH / 24, h: Math.round(p.height), col: p.ph.colour })) };
  }, DAYS);
  console.log(JSON.stringify(res.info));
  require('fs').writeFileSync('/home/user/h/save.json', res.save);
  await b.close();
})();

/* UI: header, HUD, list-style panels, tap-to-explain cards, game loop, saving. */
{
  const $ = s => document.querySelector(s);
  const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (v, d = 0) => Number(v).toFixed(d);
  const money = v => '$' + Math.round(v).toLocaleString();
  const SAVE_KEY = 'growroom.save.v4';
  // Shown on the title screen and in Settings. Keep in step with VERSION in sw.js (growroom-v56 = v0.56, growroom-v100 = v1.00).
  const APP_VERSION = 'v1.82';
  const APP_BUILD = 'DELICATE-BRACTS / GLASS-FROST-142';
  let verNew = null, verMsg = '';
  function checkVersion(manual) {
    if (!location.protocol.startsWith('http')) { if (manual) toast(`Version ${APP_VERSION}`); return; }
    fetch('sw.js', { cache: 'no-store' }).then(r => r.text()).then(t => {
      const m = t.match(/growroom-v(\d+)/); if (!m) return; const live = 'v' + (+m[1] / 100).toFixed(2), mine = Math.round(parseFloat(APP_VERSION.slice(1)) * 100); // growroom-v100 = v1.00
      verNew = +m[1] > mine ? live : null; verMsg = verNew ? `${verNew} is out · tap to update` : 'Up to date';
      if (manual) { if (verNew) { save(); navigator.serviceWorker && navigator.serviceWorker.getRegistration().then(reg => reg && reg.update()).finally(() => setTimeout(() => location.reload(), 600)); toast(`Updating to ${verNew}…`); } else toast(`${APP_VERSION} · up to date`, 'good'); }
      const tv = document.querySelector('#title .tver'); if (tv) tv.textContent = `Version ${APP_VERSION} · ${APP_BUILD} · ${verMsg}`;
    }).catch(() => { if (manual) toast(`Version ${APP_VERSION} · could not check (offline?)`); });
  }
  const STAGE = { seedling: 'Seedling', veg: 'Vegetative', stretch: 'Flower stretch', flower: 'Flowering', fruit: 'Fruiting', bolt: 'Bolting' };
  const STAGE_FINE = { seed: 'Seed', germ: 'Sprouting', sprout: 'Seedling' };
  const stName = p => p.dormant ? 'Dormant' : STAGE_FINE[SIM.growthStage ? SIM.growthStage(p) : ''] || window.BLOOM && BLOOM.stage(SIM.species(p.sp), p.stage) || STAGE[p.stage] || p.stage;
  const byId = (l, id) => l.find(x => x.id === id);
  const GD = window.GUIDE;
  let notesTab = 'journal';
  let ctlKind = null, lastFix = '', sheetHold = false;
  let drawer = false, cam = 'pot', focus = 0, swipe = null, swallowClick = false;
  let place = 'grow', procTab = 'home', recSel = null;
  let MAIN = null, world = 'room', gCat = 'shade';
  /* the garden is a second small world sharing money, store and clock with the tent (garden.js) */
  const GW = () => { if (!MAIN) return G; if (!MAIN.garden) { GARDEN.create(MAIN, 'kl'); GARDEN.refresh(MAIN); } else if (!MAIN.garden.main) GARDEN.link(MAIN); const W = MAIN.garden; if (!W.C) W.C = SIM.cap(W); if (!W.wx) W.wx = GARDEN.wxHour(W, W.hour); return W; };
  const SW = () => world === 'garden' && place !== 'lab' ? GW() : MAIN;
  function syncWorld() { G = world === 'garden' && (tab === 'plant' || tab === 'garden') ? GW() : MAIN; if (!G.plants.some(p => p.id === G.sel)) { const q = G.plants.find(x => x.slot === focus) || G.plants[0]; G.sel = q ? q.id : null; if (q) focus = q.slot; } }
  function setMain(g) { MAIN = G = g; world = 'room'; if (g.garden) GARDEN.link(g); }
  let G, speed = 0.25, tab = 'plant', ptab = 'care', plantingSlot = null, pickSp = null, pickSeed = 'reg', pickMed = 'coco', pickPot = 'fabric_pot_5_gal_19_l', pickFresh = false, acc = 0, last = performance.now(), toastT = 0;
  // hourly sensor history for the instrument readouts (kept in memory, last 48 h)
  const TRD = new WeakMap(), TN = 48;
  const push = (o, k, v) => { if (!isFinite(v)) return; const a = o[k] || (o[k] = []); a.push(Math.round(v * 100) / 100); if (a.length > TN) a.shift(); };
  function trendRec(W) {
    if (!W || !W.room) return; let o = TRD.get(W); if (!o) TRD.set(W, o = { room: {}, p: {} });
    push(o.room, 't', W.room.t); push(o.room, 'rh', W.room.rh); push(o.room, 'co2', W.room.co2 || 0);
    for (const p of W.plants || []) { const q = o.p[p.id] || (o.p[p.id] = {}), r = p.rz || {};
      push(q, 'health', p.health); push(q, 'vpd', p.vpd); push(q, 'ppfd', p.lit ? p.ppfd : 0); push(q, 'moist', r.cap ? r.water / r.cap * 100 : 0); push(q, 'ec', SIM.rzEC(p)); push(q, 'ph', r.ph); push(q, 'dist', p.dist || 0); }
  }
  function trendOf(W, p) { const o = TRD.get(W); if (!o) return {}; return p ? (o.p[p.id] || {}) : o.room; }
  // 270-degree arc dial: tick ring, shaded ideal arc, live needle
  function dial(v, lo, hi, pct) {
    const R = 40, cx = 50, cy = 50, A0 = 135, SW = 270, P = (deg, r) => { const a = deg * Math.PI / 180; return [(cx + r * Math.cos(a)).toFixed(2), (cy + r * Math.sin(a)).toFixed(2)]; };
    const arc = (f0, f1, r) => { const [x0, y0] = P(A0 + SW * f0, r), [x1, y1] = P(A0 + SW * f1, r); return `M${x0} ${y0}A${r} ${r} 0 ${SW * (f1 - f0) > 180 ? 1 : 0} 1 ${x1} ${y1}`; };
    let mn, mx; if (pct || lo == null) { mn = 0; mx = pct ? 100 : Math.max(1, (v || 1) * 2); } else { const sp = Math.max(1e-6, hi - lo); mn = lo - sp * 0.8; mx = hi + sp * 0.8; }
    const f = v == null ? 0 : Math.max(0, Math.min(1, (v - mn) / (mx - mn)));
    let ticks = ''; for (let i = 0; i <= 30; i++) { const [x0, y0] = P(A0 + SW * i / 30, 47), [x1, y1] = P(A0 + SW * i / 30, i % 5 ? 44.5 : 42.5); ticks += `M${x0} ${y0}L${x1} ${y1}`; }
    const band = pct ? arc(0.7, 1, R) : lo != null ? arc((lo - mn) / (mx - mn), (hi - mn) / (mx - mn), R) : '';
    const [nx, ny] = P(A0 + SW * f, 47), [nx2, ny2] = P(A0 + SW * f, 33);
    return `<svg class="dial" viewBox="0 0 100 100"><path class="dt" d="${ticks}"/><path class="dbg" d="${arc(0, 1, R)}"/>${band ? `<path class="dbd" d="${band}"/>` : ''}${v != null ? `<path class="dv" d="${arc(0, Math.max(0.002, f), R)}"/><path class="dn" d="M${nx} ${ny}L${nx2} ${ny2}"/>` : ''}</svg>`;
  }
  function tline(v, lo, hi) {
    const w = 120, h = 26; if (!v || v.length < 2) return `<svg class="tln" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><line x1="0" y1="${h - 1}" x2="${w}" y2="${h - 1}"/></svg>`;
    let a = Math.min(...v), b = Math.max(...v); if (lo != null) { a = Math.min(a, lo); b = Math.max(b, hi); } const pad = (b - a) * 0.12 || 1; a -= pad; b += pad;
    const y = x => (h - 2 - (x - a) / (b - a) * (h - 4)).toFixed(1), n = v.length;
    const pts = v.map((x, i) => `${(i / (TN - 1) * w + (TN - n) / (TN - 1) * w).toFixed(1)},${y(x)}`).join(' ');
    const bandR = lo != null ? `<rect class="tbd" x="0" y="${y(hi)}" width="${w}" height="${Math.max(1, y(lo) - y(hi)).toFixed(1)}"/>` : '';
    const last = pts.split(' ').pop().split(',');
    return `<svg class="tln" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${bandR}<polyline points="${pts}"/><circle cx="${last[0]}" cy="${last[1]}" r="1.8"/></svg>`;
  }
  let lSort = 'price', lBrandSel = 'All';
  let shopCat = 'lights', shopTier = 'All', nutQ = '', nutType = 'base', nutBrand = 'All', presetBrand = 'Verdant Labs';
  let pickCat = 'Quick starts', pickQ = '', dbCat = PLANT_CATEGORIES[0], dbQ = '';
  let knownAlerts = new Set();

  /* ---------- icons (24px stroke glyphs) ---------- */
  const IP = {
    home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 9.8V20h13V9.8"/><path d="M10 20v-5.5h4V20"/>',
    dna: '<path d="M7 3c0 6 10 6 10 12s-10 3-10 6M17 3c0 6-10 6-10 12s10 3 10 6"/><path d="M8.5 6.5h7M8.5 17.5h7M10 12h4"/>',
    pot: '<path d="M4 10h16v3a8 8 0 0 1-16 0z"/><path d="M2 10h20M9 3c-1 1.5 1 2.5 0 4M14 3c-1 1.5 1 2.5 0 4"/>',
    coin: '<circle cx="12" cy="12" r="9"/><path d="M15 8.6c-.6-.9-1.7-1.4-3-1.4-1.8 0-3 .9-3 2.3 0 3.2 6 1.7 6 4.9 0 1.4-1.3 2.4-3 2.4-1.4 0-2.6-.6-3.2-1.6M12 5.5v1.7M12 16.8v1.7"/>',
    book: '<path d="M4 4.5h6a2 2 0 0 1 2 2V20a2 2 0 0 0-2-2H4zM20 4.5h-6a2 2 0 0 0-2 2V20a2 2 0 0 1 2-2h6z"/>',
    cam: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.6"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',
    cup: '<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v4M8 21h8M9.5 18h5"/>',
    gear: '<path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z"/><path d="M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-2.6-1.5L14 2.5h-4l-.4 2.5A7.5 7.5 0 0 0 7 6.5l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 3l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 2.6 1.5l.4 2.5h4l.4-2.5a7.5 7.5 0 0 0 2.6-1.5l2.4 1 2-3.4z"/>', music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>', eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    bug: '<path d="M8 9a4 4 0 0 1 8 0v5a4 4 0 0 1-8 0z"/><path d="M12 9v9M4 12h4M16 12h4M5 7l3 2M19 7l-3 2M5 18l3-2M19 18l-3-2M10 5 9 3M14 5l1-2"/>',
    shield: '<path d="M12 3 5 6v6c0 4 3 7 7 9 4-2 7-5 7-9V6z"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
    thermo: '<path d="M14 14.8V4a2 2 0 0 0-4 0v10.8a4 4 0 1 0 4 0z"/>',
    drop: '<path d="M12 3s6 6.6 6 11a6 6 0 0 1-12 0c0-4.4 6-11 6-11z"/>',
    wind: '<path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h7"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    leaf: '<path d="M5 19c8 0 14-6 14-14C11 5 5 11 5 19zM5 19l7-7"/>',
    flask: '<path d="M9 3h6M10 3v6L5 19a1.5 1.5 0 0 0 1.3 2h11.4A1.5 1.5 0 0 0 19 19l-5-10V3"/><path d="M7.5 15h9"/>',
    gauge: '<path d="M4 18a8 8 0 1 1 16 0"/><path d="M12 18l4-6"/>',
    bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
    ruler: '<path d="M4 20L20 4M7 17l2 2M10 14l2 2M13 11l2 2M16 8l2 2"/>',
    scissors: '<circle cx="6" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M8.5 7.5L20 18M8.5 16.5L20 6"/>',
    fan: '<circle cx="12" cy="12" r="2"/><path d="M12 10c0-4 1-7 4-7 2 0 2 3-1 5M14 12c4 0 7 1 7 4 0 2-3 2-5-1M12 14c0 4-1 7-4 7-2 0-2-3 1-5M10 12c-4 0-7-1-7-4 0-2 3-2 5 1"/>',
    box: '<path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/>',
    tray: '<rect x="3" y="12" width="18" height="7" rx="1"/><path d="M8 12v7M13 12v7M18 12v0M6 12c0-3 1-5 3-6M11 12c0-2 1-4 3-5M16 12c0-3 1-4 2-5"/>',
    bloom: '<circle cx="12" cy="10" r="2.4"/><path d="M12 7.6c0-3 1.6-4.6 0-4.6S12 4.6 12 7.6zM14.3 9.3c2.6-1.4 4.6-.6 3.8.8s-2.2.6-3.8-.8zM9.7 9.3C7.1 7.9 5.1 8.7 5.9 10.1s2.2.6 3.8-.8zM13.6 12.2c1.6 2.4 1.2 4.6-.4 4.2s-1-2.4.4-4.2zM10.4 12.2c-1.6 2.4-1.2 4.6.4 4.2s1-2.4-.4-4.2zM12 16v5"/>',
    sprout: '<path d="M12 21v-9M12 12c0-4-3-6-7-6 0 4 3 6 7 6zM12 10c0-3 2-6 7-6 0 4-3 6-7 6"/>',
    heart: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>',
    co2: '<circle cx="8" cy="12" r="4"/><circle cx="16" cy="12" r="4"/>',
    tent: '<path d="M3 20L12 4l9 16zM12 4v16"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    check: '<path d="M5 12l5 5 9-10"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
    flask: '<path d="M9 3h6M10 3v6l-5.5 9.5A2 2 0 0 0 6.2 21h11.6a2 2 0 0 0 1.7-2.5L14 9V3"/><path d="M7.5 15h9"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>'
  };
  const ic = (k, cls) => `<svg class="ico ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true">${IP[k] || IP.info}</svg>`;

  /* ---------- small components ---------- */
  function row(o) {
    const attrs = Object.entries(o.data || {}).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ');
    return `<button class="lrow ${o.cls || ''}" ${attrs}>${o.icon ? `<span class="lic ${o.tone || ''}">${ic(o.icon)}</span>` : ''}<span class="ltx"><b>${o.title}</b>${o.sub ? `<small>${o.sub}</small>` : ''}</span>${o.right != null ? `<span class="lrt ${o.rtone || ''}">${o.right}</span>` : ''}<span class="chev">›</span></button>`;
  }
  function gauge(v, lo, hi, min, max, unit, d) {
    const pct = x => Math.max(0, Math.min(100, (x - min) / (max - min) * 100));
    const st = v < lo || v > hi ? (v < lo - (hi - lo) * 0.5 || v > hi + (hi - lo) * 0.5 ? 'bad' : 'warn') : 'good';
    return `<div class="gauge"><div class="gtrack"><i class="gzone" style="left:${pct(lo)}%;width:${pct(hi) - pct(lo)}%"></i><i class="gmark ${st}" style="left:${pct(v)}%"></i></div><div class="gl"><span>${fmt(min, d || 0)}</span><span class="gz">${guided() ? 'ideal' : 'did well at'} ${fmt(lo, d || 0)}–${fmt(hi, d || 0)}${unit || ''}</span><span>${fmt(max, d || 0)}</span></div></div>`;
  }
  const pill = (t, tone) => `<span class="pill ${tone || ''}">${t}</span>`;
  const tone = (v, lo, hi, tol) => { tol = tol || 0; return v < lo - tol || v > hi + tol ? 'bad' : v < lo || v > hi ? 'warn' : 'good'; };
  let undoFn = null;
  function toast(text, level, undo) { if (undo && hard()) undo = null;  if (!/Tap to fix/.test(text)) lastFix = ''; undoFn = undo || null; const t = $('#toast'); t.textContent = text; if (undo) { const b = document.createElement('button'); b.className = 'tundo'; b.textContent = 'Undo'; t.appendChild(b); } t.className = 'toast ' + (level || '') + (undo ? ' hasundo' : ''); t.hidden = false; toastT = performance.now() + (undo ? 6000 : 4500); }
  // undo for care actions: snapshot the plants touched, put them back exactly
  function snap(list) { const keep = list.map(p => [p, JSON.parse(JSON.stringify(p))]); return () => { for (const [p, c] of keep) { const rev = (p.rev || 0) + 1; for (const k of Object.keys(p)) delete p[k]; Object.assign(p, c); p.rev = rev + 1; } view(); toast('Undone.'); }; }
  function range(id, label, min, max, step, val, unit, info) {
    return `<label class="f" for="${id}">${label}${info ? ` <button class="qi" data-info="${info}" aria-label="Explain">${ic('info')}</button>` : ''}<output id="${id}o">${val}${unit || ''}</output></label><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}" data-unit="${unit || ''}">`;
  }

  /* ---------- sheet (tap-to-explain card) ---------- */
  let sheetFn = null;
  function openSheet(fn) { if (!fn.ctl) ctlKind = null; sheetFn = fn; renderSheet(true); $('#sheetbody').scrollTop = 0; $('#sheet').hidden = false; requestAnimationFrame(() => $('#sheet').classList.add('open')); }
  let lastSheetHtml = "";
  function renderSheet(force) { if (!sheetFn || (sheetHold && !force)) return; const html = sheetFn(); if (!force && html === lastSheetHtml) return; lastSheetHtml = html; const sc = $("#sheetbody"); const top = sc.scrollTop; sc.innerHTML = html; sc.scrollTop = top; if (force) chipsToOn(sc); mountPodCut(); }
  let sheetBack = null;
  function closeSheet() { if (sheetBack) { const f = sheetBack; sheetBack = null; openSheet(f); return; } const s = $('#sheet'); s.classList.remove('open'); sheetFn = null; ctlKind = null; if (window.PODCUT) PODCUT.close(); if (window.FRUITCUT) FRUITCUT.close(); setTimeout(() => { if (!sheetFn) s.hidden = true; }, 220); }
  const sheetHead = (icon, title, sub, toneCls) => `<div class="shd"><span class="lic big ${toneCls || ''}">${ic(icon)}</span><div><h2>${title}</h2>${sub ? `<div class="sub">${sub}</div>` : ''}</div></div>`;
  const sec = (h, body) => `<div class="ssec"><h4>${h}</h4><p>${body}</p></div>`;

  /* ---------- nutrients: mixing tank ---------- */
  const NUTS = () => EQUIPMENT.nutrients;
  const WATER = { ro: { name: 'RO water', ec: 0, ph: 6.8 }, tap: { name: 'Tap water', ec: 0.35, ph: 7.6 } };
  const ORG_BRANDS = () => [...new Set(NUTS().filter(n => n.org).map(n => n.brand))];
  const MIN_BRANDS = () => [...new Set(NUTS().filter(n => n.type === 'base' && !n.org && /Micro \(/.test(n.name)).map(n => n.brand))];
  /* nutrient goals: filter the catalog by what you want to improve. Each goal maps to what the product really does in the sim */
  const NUT_GOALS = [
    ['bloom', 'Bigger flowers & fruit', 'bloom', 'Phosphorus and potassium heavy: feeds flowering and fruit set. Bloom bases, PK boosters and guano.'],
    ['veg', 'Leafy growth', 'leaf', 'Nitrogen rich: fast green growth in veg, and for leafy greens and herbs.'],
    ['calmag', 'Fix Ca & Mg', 'drop', 'Calcium and magnesium: rusty spots, weak stems and blossom-end rot. Coco and RO water need it most.'],
    ['tough', 'Tougher plants', 'shield', 'Silica means less damage from heat, strong light and pests. Kelp and amino acids speed recovery after stress.'],
    ['roots', 'Roots & root rot', 'layers', 'Enzymes and root microbes cut root rot in warm water; microbes and humic acid improve uptake.'],
    ['ph', 'pH & lockout', 'gauge', 'pH up and down, plus humic acid, which widens the pH window plants can feed in.'],
    ['organic', 'Organic & living soil', 'sprout', 'Fish, guano, compost and worm teas, molasses: feeds soil life as well as the plant.'],
    ['acid', 'Acid-lovers', 'flask', 'Acidifying feeds for blueberries, tea, citrus and other plants that want low pH.'],
    ['hydro', 'Hydro & coco', 'drop', 'Two-part formulas made for inert media, where the feed is the only food.'],
  ];
  function nutGoals(n) {
    const f = n.frac || {}, g = [], nm = n.name;
    if (n.effect === 'pk' || (n.type !== 'ph' && n.type !== 'additive' && (f.p || 0) + (f.k || 0) >= 0.7 && (f.p || 0) >= 0.25) || /Bloom|Tomato & Fruit/.test(nm)) g.push('bloom');
    if (n.type !== 'ph' && (f.n || 0) >= 0.35 && n.effect !== 'calmag' && !/Micro \(|Coco A|Hydro A/.test(nm)) g.push('veg');
    if (n.effect === 'calmag' || /Micro \(/.test(nm)) g.push('calmag');
    if (n.effect === 'silica' || n.effect === 'kelp') g.push('tough');
    if (['enzyme', 'microbes', 'humic'].includes(n.effect)) g.push('roots');
    if (n.type === 'ph' || n.effect === 'humic') g.push('ph');
    if (n.org || n.type === 'organic' || n.effect === 'microbes') g.push('organic');
    if (n.type === 'base' && n.phShift < 0) g.push('acid');
    if (n.coco || /Hydro|Coco/.test(nm)) g.push('hydro');
    return g;
  }
  let nutGoal = '';
  const goalBar = () => `<div class="chipbar">${[['', 'All', 'flask'], ...NUT_GOALS].map(([k, n, icn]) => `<button data-ngoal="${k}" class="${nutGoal === k ? 'on' : ''}">${ic(icn)} ${n}</button>`).join('')}</div>${nutGoal ? `<p class="sub">${esc(NUT_GOALS.find(x => x[0] === nutGoal)[3])}</p>` : ''}`;
  const goalTags = n => nutGoals(n).slice(0, 2).map(k => `<em class="wtag">${esc(NUT_GOALS.find(x => x[0] === k)[1])}</em>`).join(' ');
  const typeRank = n => ({ base: 0, organic: 1, additive: 2, ph: 3 })[n.type] ?? 4;
  // the product that IS the fix comes first (Cal-Mag before a base that happens to carry calcium)
  const GOAL_FX = { calmag: ['calmag'], tough: ['silica', 'kelp'], roots: ['enzyme', 'microbes', 'humic'], bloom: ['pk'], ph: [] };
  const goalRank = (n, g) => ((GOAL_FX[g] || []).includes(n.effect) || (g === 'ph' && n.type === 'ph') ? 0 : 1) * 10 + typeRank(n);
  // one row per product, from your chosen brand where it makes it; the info card compares makers
  function goalList(goal, brand) {
    const by = new Map();
    for (const n of NUTS()) { if (!nutGoals(n).includes(goal)) continue; const k = n.name; const cur = by.get(k); if (!cur) by.set(k, { n, c: 1 }); else { cur.c++; if (n.brand === brand) cur.n = n; } }
    return [...by.values()].sort((a, b) => goalRank(a.n, goal) - goalRank(b.n, goal));
  }
  function nutFind(brand, name) { return NUTS().find(n => n.brand === brand && n.name.startsWith(name)) || NUTS().find(n => n.name.startsWith(name)); }
  function tankCalc(tank, water) {
    const W = WATER[water || 'ro'];
    let ec = W.ec, cost = 0, phs = 0, base = 0;
    const fr = { n: W.ec * 0.05, p: 0, k: W.ec * 0.1, ca: W.ec * 0.85 };
    const fx = new Set(), used = [];
    for (const t of tank || []) {
      const n = byId(NUTS(), t.id); if (!n || !(t.ml > 0)) continue;
      used.push(n);
      const e = n.ec * t.ml; ec += e;
      if (n.frac) for (const k in fr) fr[k] += e * n.frac[k];
      cost += n.price * t.ml;
      if (n.effect && !['none', 'calmag', 'pk'].includes(n.effect)) fx.add(n.effect);
      if (n.phShift) phs += n.phShift * t.ml; else if (n.type === 'base') base += e;
    }
    const sum = fr.n + fr.p + fr.k + fr.ca;
    const mix = sum > 0 ? { n: fr.n / sum, p: fr.p / sum, k: fr.k / sum, ca: fr.ca / sum } : { n: 0.25, p: 0.25, k: 0.25, ca: 0.25 };
    const rawPh = Math.max(3.5, Math.min(8.5, W.ph - Math.min(1.6, base * 0.7) + phs));
    return { ec, mix, cost, fx: [...fx], rawPh, used };
  }
  const PRESETS = [
    { id: 'tri_veg', name: '3-part, veg', kind: 'min', why: 'Veg, any medium. More Grow than Bloom, for leaves and stems.', items: [['Micro (', 1], ['Grow (', 2], ['Bloom (', 0.5]] },
    { id: 'tri_bloom', name: '3-part, bloom', kind: 'min', why: 'Flower and fruit, any medium. More Bloom, for phosphorus and potassium.', items: [['Micro (', 1], ['Grow (', 0.6], ['Bloom (', 2]] },
    { id: 'coco', name: 'Coco A+B + Cal-Mag', kind: 'min', why: 'Coco and other inert media. Coco holds on to calcium, so Cal-Mag tops it up.', items: [['Coco A', 2], ['Coco B', 2], ['Cal-Mag', 0.6]] },
    { id: 'hydro', name: 'Hydro A+B + silica + enzymes', kind: 'min', why: 'Roots in water. Silica for strong stems, enzymes keep roots clean.', items: [['Liquid silica', 0.5], ['Hydro A', 2], ['Hydro B', 2], ['Enzyme root cleaner', 1]] },
    { id: 'pk', name: 'Bloom + PK boost (wk 3–6)', kind: 'min', why: 'Weeks 3–6 of flower only. The PK boost bulks up buds and fruit.', items: [['One-Part Bloom', 3], ['PK bloom booster', 0.6], ['Cal-Mag', 0.4]] },
    { id: 'leafy', name: 'Leafy greens', kind: 'min', why: 'Lettuce, herbs and greens. Nitrogen-rich and gentle.', items: [['Leafy Greens', 3]] },
    { id: 'tomato', name: 'Tomato & fruit + Cal-Mag', kind: 'min', why: 'Tomatoes, peppers, berries. Extra potassium for fruit, Cal-Mag stops blossom-end rot.', items: [['Tomato & Fruit', 3], ['Cal-Mag', 0.8]] },
    { id: 'org_veg', name: 'Organic veg (fish, kelp, fungi)', kind: 'org', why: 'Soil in veg. Fish for nitrogen, kelp for stress, fungi grow the roots.', items: [['Organic Veg', 4], ['Fish emulsion', 1.5], ['Kelp extract', 1], ['Mycorrhizal', 0.5]] },
    { id: 'org_bloom', name: 'Organic bloom (guano, kelp, molasses)', kind: 'org', why: 'Soil in flower. Guano for phosphorus, molasses feeds the soil life.', items: [['Organic Bloom', 4], ['Liquid bat guano', 2], ['Kelp extract', 1], ['Molasses', 1]] },
    { id: 'acid', name: 'Acid-lover (blueberry, tea)', kind: 'fixed', why: 'Blueberries, tea, citrus. Keeps pH low so they can take up iron.', items: [['Acid-Lover', 3]] },
    { id: 'micro', name: 'Microgreen starter', kind: 'fixed', why: 'Microgreens. Very mild: they are cut within days.', items: [['Microgreen Starter', 2]] }
  ];
  // one plain line on what each product does in the tank
  const NUT_ROLE = [
    [/^Micro \(/, 'Calcium, nitrogen and trace elements. Goes in first.'],
    [/^Grow \(/, 'Nitrogen and potassium for leaves and stems.'],
    [/^Bloom \(/, 'Phosphorus and potassium for flowers and fruit.'],
    [/ A$/, 'Part A: nitrogen, calcium, iron. Add to water before B.'],
    [/ B$/, 'Part B: phosphorus, potassium, magnesium.'],
    [/^One-Part Veg/, 'Complete food in one bottle, set up for growth.'],
    [/^One-Part Bloom/, 'Complete food in one bottle, set up for flowering.'],
    [/^Leafy Greens|^Lettuce & Herb/, 'Complete food for leaves: high nitrogen.'],
    [/^Tomato & Fruit/, 'Complete food for fruit: extra potassium.'],
    [/^Acid-Lover/, 'Acidifying food for plants that want low pH.'],
    [/^Citrus Gold/, 'Iron-rich food against yellow citrus leaves.'],
    [/^Orchid/, 'Mild food for orchids and vanilla.'],
    [/^Microgreen/, 'Very mild starter food.'],
    [/^Cal-Mag|^Gypsum/, 'Calcium and magnesium. Stops rusty spots and fruit rot.'],
    [/^PK /, 'Extra phosphorus and potassium. Flower weeks 3–6 only.'],
    [/^Liquid silica/, 'Stronger cell walls. Add first.'],
    [/^Enzyme/, 'Clears dead roots so rot can\'t start.'],
    [/^Root stimulator/, 'Sold as a root booster. Does little.'],
    [/^pH Down/, 'Lowers pH so roots can take up food.'],
    [/^pH Up/, 'Raises pH so roots can take up food.'],
    [/^Fish/, 'Fast organic nitrogen for growth.'],
    [/guano/, 'Organic phosphorus for flowers.'],
    [/^Kelp/, 'Natural growth hormones. Faster stress recovery.'],
    [/^Compost tea|^Worm casting/, 'Feeds the soil life that feeds the plant.'],
    [/^Mycorrhizal/, 'Root fungi: a bigger root system.'],
    [/^Humic/, 'Holds food in reach of the roots.'],
    [/^Amino/, 'Quick pick-me-up after stress.'],
    [/^Molasses/, 'Sugar for soil microbes.'],
    [/^Organic Veg/, 'Organic base food for growth.'],
    [/^Organic Bloom/, 'Organic base food for flowering.']
  ];
  const nutRole = n => (NUT_ROLE.find(([re]) => re.test(n.name)) || [, n.note || ''])[1];
  function presetTank(id, brand) {
    const P = PRESETS.find(x => x.id === id); if (!P) return [];
    const b = P.kind === 'org' ? (ORG_BRANDS().includes(brand) ? brand : 'TerraMater') : P.kind === 'min' ? (MIN_BRANDS().includes(brand) ? brand : 'Verdant Labs') : null;
    return P.items.map(([nm, ml]) => { const n = b ? nutFind(b, nm) : NUTS().find(x => x.name.startsWith(nm)); return n ? { id: n.id, ml } : null; }).filter(Boolean);
  }
  function defaultPreset(p) {
    const S = SIM.species(p.sp), bloom = p.stage === 'flower' || p.stage === 'stretch' || p.stage === 'fruit';
    if (S.lifecycle === 'micro') return 'micro';
    if (/blueberr|tea|camellia|citrus/i.test(S.name + S.latin)) return 'acid';
    if (S.lifecycle === 'leafy') return 'leafy';
    if (p.mk === 'soil') return bloom ? 'org_bloom' : 'org_veg';
    if (p.mk === 'hydro') return 'hydro';
    if (S.lifecycle === 'fruiting') return bloom ? 'tomato' : 'coco';
    return bloom ? 'tri_bloom' : 'coco';
  }
  function scaleTank(f, target) {
    const c = tankCalc(f.tank, f.water), w = WATER[f.water || 'ro'].ec;
    if (c.ec - w < 0.02) return;
    const k = Math.max(0, (target - w) / (c.ec - w));
    for (const t of f.tank) { const n = byId(NUTS(), t.id); if (n && n.type === 'base') t.ml = Math.round(t.ml * k * 10) / 10; }
    const c2 = tankCalc(f.tank, f.water), k2 = c2.ec > w + 0.02 ? (target - w) / (c2.ec - w) : 1;
    if (Math.abs(k2 - 1) > 0.04) for (const t of f.tank) t.ml = Math.round(t.ml * k2 * 10) / 10;
  }
  function ensureTank(p) {
    const f = p.lastFeed;
    if (!f.tank && hard()) { f.water = f.water || 'ro'; f.tank = []; f.pre = null; } // Hardcore: nobody mixed it for you
    if (!f.tank) { f.water = f.water || 'ro'; f.pre = defaultPreset(p); f.tank = presetTank(f.pre, presetBrand); const e = SIM.stageEnv(p); if (p.mk !== 'soil' || p.ageH > 24 * 30) scaleTank(f, (e.ec[0] + e.ec[1]) / 2); else scaleTank(f, Math.max(0.4, e.ec[0] * 0.6)); }
    return f;
  }
  function recipeOf(p, opts) {
    if (expertOnFor('feed') && p.mk) expertFeed(p); else if (p.mk && crewFeeds()) expertFeed(p, CREW.feedLv(MAIN.crew));
    const f = ensureTank(p), c = tankCalc(f.tank, f.water);
    return Object.assign({ ec: c.ec, ph: f.ph, mix: c.mix, fx: c.fx, cost: c.cost + (Math.abs(c.rawPh - f.ph) > 0.05 ? 0.002 : 0), tank: f.tank.map(t => ({ ...t })), water: f.water, formula: f.formula || 'grow' }, opts || {});
  }

  /* ---------- game setup ---------- */
  function newRoom() {
    const g = SIM.newGame();
    g.money = 1500; g.cells.forEach(c => { c.dim = 50; c.height = 170; });
    g.opt = { autopause: true, welcomed: false, live: true }; g.keepFix = 1; g.strains = { v: 1 }; // v1.78: seeds open as you go
    g.C = SIM.cap(g); g.hour = 5; SIM.step(g); g.log = []; g.kwh = 0; /* settle the room so day 1 opens at 06:00 with live readings */
    g.log = [{ h: g.hour, text: 'Day 1. An empty 4 × 4 ft tent split into 4 light-sealed sites, each with its own 100 W quantum board, plus a 4" exhaust fan, a clip fan and a loupe. Tap + to plant.', level: 'info' }];
    return g;
  }
  const SLOTS = 3, slotKey = i => i === 1 ? SAVE_KEY : SAVE_KEY + '.s' + i;
  let curSlot = (() => { try { return Math.min(SLOTS, Math.max(1, +localStorage.getItem('growroom.slot') || 1)); } catch (e) { return 1; } })();
  function load() {
    try { const raw = localStorage.getItem(slotKey(curSlot)); if (raw) { const g = JSON.parse(raw); if (g && g.v === 3 && g.opt) { if (!g.keepFix) { g.opt.autosell = false; g.keepFix = 1; } if (window.ECON && (g.econ || 0) < ECON.v) { g.xp = xpV76(g.xp || 0); ECON.migrate(g); } if (window.ESHOP) ESHOP.fold(g); if (window.CLINIC && !g.noStreet) { CLINIC.migrate(g); g.noStreet = 1; } return g; } } } catch (e) { }
    return null;
  }
  let holdSave = false, coopPend = false; // coopPend: rejoining a co-op room, so saves must not touch this phone's own slots
  function save() { if (holdSave) return; try { MAIN.savedAt = Date.now(); const s = JSON.stringify(MAIN); if (window.COOP && (COOP.on() || coopPend)) { localStorage.setItem('growroom.coopgame', s); if (COOP.host() && COOP.ctl()) localStorage.setItem(slotKey(curSlot), s); } else localStorage.setItem(slotKey(curSlot), s); } catch (e) { } }

  /* ---------- helpers ---------- */
  const sel = () => G.plants.find(p => p.id === G.sel);
  const focusCell = () => SIM.cellOf(G, focus);
  const cellHours = slot => (SIM.cellOf(G, slot) || { hours: 0 }).hours;
  function setFocus(i, keepTab) {
    const n = SIM.slots(G); focus = ((i % n) + n) % n;
    const q = G.plants.find(x => x.slot === focus); G.sel = q ? q.id : null;
    // v1.09: the plant chooser belongs to one empty site. Moving to a plant closes it; moving to another empty site while choosing follows along
    if (q) plantingSlot = null; else if (plantingSlot != null) plantingSlot = focus;
    if (!keepTab) { tab = 'plant'; plantingSlot = null; drawer = true; }
    view();
  }
  function hangLight(slot, id) {
    const old = SIM.cellOf(G, slot);
    if (old && old.id === id) return false;
    if (!(G.spareLights[id] > 0)) return false;
    G.spareLights[id]--;
    if (old) { G.spareLights[old.id] = (G.spareLights[old.id] || 0) + 1; old.id = id; }
    else G.cells[slot] = SIM.newCell(id, SIM.tent(G).h - 30);
    return true;
  }
  /* light recommendations for one plant at its current stage */
  function lightRec(p) {
    const S = SIM.species(p.sp), env = SIM.stageEnv(p), c = SIM.cellOf(G, p.slot), L = SIM.lightModel(c);
    const lc = S.lifecycle, st = p.stage;
    let hours = 16, why = 'Long days with a short night: plenty of light without stressing the plant.';
    if (lc === 'shortday') {
      if (st === 'stretch' || st === 'flower' || st === 'ripen') { hours = Math.min(12, S.photo.critical || 12); why = `Short-day plant in bloom: keep nights at ${24 - hours} hours or longer and never interrupt them, or it can re-veg or throw male flowers.`; }
      else { hours = 18; why = `Short-day plant: long days keep it growing leaves. It flowers when nights pass ${24 - (S.photo.critical || 12)} hours, so you choose when to flip.`; }
    } else if (lc === 'auto') { hours = 20; why = 'Autoflowers bloom by age, not night length, so long days just mean more growth. 18–20 hours is standard.'; }
    else if (lc === 'micro') { hours = 16; why = 'Microgreens need gentle, long days for 7–14 days. More light makes them shorter and greener.'; }
    else if (lc === 'leafy') { hours = 16; why = 'Leaf crops like long days. Very long days push some greens like lettuce and spinach to bolt.'; }
    else if (lc === 'head') { hours = 14; why = 'Head and root crops: moderate days. Too long and some bolt instead of bulking.'; }
    else if (S.bloom === 'orchid') { hours = 13; why = 'Orchids live under trees: 12–14 hours of soft light. More burns the leaves.'; }
    else if (S.bloom) { hours = 16; why = 'Roses flower on new growth: 14–16 hours of strong light keeps the buds coming.'; }
    else if (lc === 'fruiting') { hours = 16; why = 'Fruiting plants that ignore day length: 14–16 hours drives flowering and fruit set without wasting power.'; }
    const target = (env.ppfd[0] + env.ppfd[1]) / 2;
    const dli = [env.ppfd[0] * hours * 0.0036, env.ppfd[1] * hours * 0.0036];
    const radiant = L ? L.radiant : 0.3;
    const recDist = (radiant > 1 ? 60 : radiant > 0.5 ? 45 : 35) + (st === 'seedling' || st === 'germ' ? 15 : 0);
    const top = SIM.potH(p) + p.height;
    const recHeight = Math.min(SIM.tent(G).h, Math.round(top + 10 + recDist));
    const realDist = Math.max(2, recHeight - 10 - top);
    const full = c ? SIM.ppfdAt(SIM.cellPPFD45(G, c, 100), realDist) : 0;
    const recDim = full > 0 ? Math.max(10, Math.min(100, Math.round(target / full * 20) * 5)) : 100;
    const canReach = full >= env.ppfd[0];
    const nowPPFD = c ? SIM.ppfdAt(SIM.cellPPFD45(G, c), Math.max(2, c.height - 10 - top)) : 0;
    const needW = Math.round(env.ppfd[1] * SIM.cellArea(G) * 0.8 / 0.9 / 2.5 / 10) * 10;
    return { hours, why, target, ppfd: env.ppfd, dli, recDist, recHeight, recDim, canReach, nowPPFD, needW, c, L };
  }
  const C = () => G.C || SIM.cap(G);
  const day = h => Math.floor(h / 24) + 1;
  const hhmm = h => String(((h % 24) + 24) % 24).padStart(2, '0') + ':00';
  const mediumName = id => (byId(EQUIPMENT.media, id) || {}).name || id;
  const ppfdIn = (L, g) => L.watts * L.eff * 0.9 / (SIM.cellArea(g || G) * 0.8);
  const shortName = S => S.name.split(' (')[0].split(':').pop().trim();
  const GEAR_CATS = [
    ['climate', 'Climate', 'thermo', ['air', 'hum', 'dehum', 'heat', 'ac', 'co2']],
    ['sensors', 'Sensors & control', 'gauge', ['ctrl', 'ph', 'ec', 'par', 'leaf', 'loupe', 'scope']],
    ['roots', 'Roots & irrigation', 'drop', ['air_rz', 'chill', 'drip', 'soilsafe']],
    ['training', 'Training tools', 'scissors', ['net', 'ties', 'stake', 'snips']]
  ];
  const gearCat = g => { const k = Object.keys(g.eff); const c = GEAR_CATS.find(x => k.some(y => x[3].includes(y))); return c ? c[0] : 'sensors'; };
  const gearKey = g => Object.keys(g.eff)[0] || 'ctrl';
  function difficulty(S) {
    if (S.diff != null) return [['Beginner', 'd1'], ['Intermediate', 'd2'], ['Advanced', 'd3'], ['Expert', 'd4']][S.diff];
    if (/kratom|vanilla|saffron|mangosteen|durian|ginseng|coca|salvia|kava|rambutan/i.test(S.id)) return ['Expert', 'd4'];
    if (S.lifecycle === 'micro' || S.lifecycle === 'leafy' || S.category === 'Herbs') return ['Beginner', 'd1'];
    if (/radish/i.test(S.id) || /radish/i.test(S.name || '')) return ['Beginner', 'd1']; // a fast, forgiving root (v1.43)
    if (S.category === 'Fruit & trees' || S.lifecycle === 'head') return ['Advanced', 'd3'];
    if (S.lifecycle === 'auto') return ['Beginner', 'd1'];
    return ['Intermediate', 'd2'];
  }
  function timeToHarvest(S) { const t = harvestTime(S); return S.start ? `${S.start} · ${t}${S.raw ? ` · from ${S.raw.kind === 'seed' ? 'seed' : 'a ' + S.raw.kind} ~${S.raw.days >= 540 ? Math.round(S.raw.days / 365 * 2) / 2 + ' yr' : Math.round(S.raw.days / 30) + ' mo'}` : ''}` : t; }
  function harvestTime(S) {
    const P = S.photo || {}, d = window.TIMING && TIMING[S.id];
    if (d) { const t = d > 150 ? `~${Math.round(d / 30.4)} months` : `~${d} days`; return S.lifecycle === 'leafy' ? `first cut ${t}` : S.lifecycle === 'shortday' ? `${t} with 4 wk veg` : t; }
    if (S.lifecycle === 'micro') return `${P.harvestDay} days`;
    if (S.lifecycle === 'leafy') return `first cut ~day ${P.harvestFromDay || 30}`;
    if (S.lifecycle === 'head') return `~${P.minDays || 60} days`;
    if (S.lifecycle === 'auto') return `~${Math.round(P.flowerAtDay + P.stretchDays + P.flowerDays)} days`;
    if (S.lifecycle === 'shortday') return `4–8 wk veg + ${P.flowerDays} d bloom`;
    if (S.lifecycle === 'fruiting') return P.flowerAtDay ? (P.flowerAtDay > 365 ? `${(P.flowerAtDay / 365).toFixed(1)}+ years` : `~${Math.round((P.flowerAtDay + (P.setDays || 7) + (P.ripenDays || 30)) / 7)} weeks`) : `~${Math.round(((P.flowerAtNodes || 8) * 2.6 + (P.setDays || 7) + (P.ripenDays || 40)) / 7)} weeks`;
    return '';
  }
  function traitLine(s) {
    const t = s.traits || {}, out = [];
    if (t.type) out.push(t.type);
    if (t.thc != null) out.push(`THC ${t.thc}%`);
    if (t.cbd != null && t.cbd >= 1) out.push(`CBD ${t.cbd}%`);
    if (t.shu != null) out.push(t.shu ? `${t.shu.toLocaleString()} SHU` : 'sweet');
    return out.join(' · ');
  }

  /* ---------- HUD ---------- */
  function hud() { const g0 = G; G = SW(); try { hudInner(); } finally { G = g0; } }
  function hudInner() {
    const R = G.room, p = sel(), env = p ? SIM.stageEnv(p) : null;
    const vpd = p ? p.vpd : Math.max(0, SIM.svp(R.t - 1) - SIM.svp(R.t) * R.rh / 100);
    const cls = (v, a, b) => env && guided() ? (v < a - 2 || v > b + 2 ? 'bad' : v < a || v > b ? 'warn' : '') : '';
    const cells = [
      [fmt(R.t, 1) + '°', 'Air °C', env ? cls(R.t, env.temp[0], env.temp[2]) : '', 'temp'],
      [fmt(R.rh) + '%', 'RH', env ? cls(R.rh, env.rh[0] - 5, env.rh[1] + 5) : '', 'rh'],
      [fmt(vpd, 2), 'VPD kPa', env && guided() ? (vpd < env.vpd[0] - 0.3 || vpd > env.vpd[1] + 0.4 ? 'warn' : '') : '', 'vpd'],
      [p ? fmt(p.ppfd) : '–', 'PPFD', env && p.lit && guided() ? (p.ppfd > env.ppfd[2] ? 'bad' : p.ppfd < env.ppfd[0] ? 'warn' : '') : '', 'ppfd'],
      G.outdoor ? (G.wx && G.wx.mm ? [fmt(G.wx.mm, 1), 'Rain mm/h', 'warn', 'rain'] : [fmt((R.wind || 0) * 3.6), 'Wind km/h', (R.wind || 0) > 8 ? 'warn' : '', 'wind']) : [fmt(R.co2), 'CO₂ ppm', '', 'co2']
    ];
    const TR = trendOf(G), TP = p ? trendOf(G, p) : {}, ser = { temp: TR.t, rh: TR.rh, co2: TR.co2, vpd: TP.vpd, ppfd: TP.ppfd };
    $('#hud').innerHTML = cells.map(c => `<button class="lcd ${c[2]}" data-info="stat:${c[3]}"><b>${c[0]}</b><span>${c[1]}</span>${ser[c[3]] ? tline(ser[c[3]]) : ''}</button>`).join('');
    $('#clock').innerHTML = `${innerWidth <= 400 ? `D${day(G.hour)} ${hhmm(G.hour)}` : `Day ${day(G.hour)} · ${hhmm(G.hour)}`}<small>${speed === 0 ? 'paused · ' : ''}${G.outdoor ? `garden · ${R.on ? 'sun up' : 'night'} · ${fmt((focusCell() || {}).hours || 12, 1)} h day` : `site ${focus + 1}: ${focusCell() ? `${SIM.cellOn(G, focus) ? 'light on' : 'light off'} · ${focusCell().hours}/${24 - focusCell().hours}` : 'no light'}`}</small>`;
    $('#money').textContent = devOn() && MAIN.dev.inf ? '∞' : money(G.money);
    { const L = level(), lo = LEVELS[L - 1] || 0, hi = LEVELS[L] || lo + 1, pct = Math.min(100, ((G.xp || 0) - lo) / (hi - lo) * 100); const lh = `<span class="lv">${L}</span><span class="xp"><i style="width:${pct.toFixed(0)}%"></i></span>`; const le = $('#lvl'); if (le.dataset.h !== lh) { le.dataset.h = lh; le.innerHTML = lh; le.title = `Grower level ${L} · ${G.xp || 0} / ${hi} XP`; } }
    dailyChip();
    if (!sheetHold) { const st = $('#strip'), sh = potCards(); if (st.dataset.h !== sh) { st.dataset.h = sh; st.innerHTML = sh; } }
    areaBadges(); homeBadge(); homeLive();
    if (window.ORDERS) { const n = (MAIN.orders || []).filter(o => ORDERS.canDeliver(MAIN, o)).length, gb = $('#tabs [data-t=proc]'); let bd = gb && gb.querySelector('.badge'); if (gb) { if (!n && bd) bd.remove(); else if (n) { if (!bd) { bd = document.createElement('i'); bd.className = 'badge good'; gb.appendChild(bd); } bd.textContent = n; } } }
    $('#pilot').style.background = R.on ? 'var(--green)' : '#33403a';
    $('#pilot').style.boxShadow = R.on ? '0 0 10px var(--green)' : 'none';
    const gm = RENDER.geom(); if (!gm) return;
    const fy0 = RENDER.floorY(), NS = SIM.slots(G);
    let html = '';
    const potMode = cam === 'pot';
    const narrow = !potMode && (innerWidth < 640 || NS > 4 || (NS > 1 && Math.abs(RENDER.slotX(1) - RENDER.slotX(0)) < 120));
    for (let i = 0; i < NS; i++) {
      if (potMode && i !== focus) continue;
      const p = G.plants.find(q => q.slot === i), x = RENDER.slotX(potMode ? 0 : i), fy = RENDER.slotY ? RENDER.slotY(potMode ? 0 : i) : fy0;
      if (!p) { html += `<button class="slotbtn" data-slot="${i}" style="left:${x}px;top:${potMode ? Math.round($('#scene').clientHeight * 0.55) : fy - 8}px">+${narrow ? '' : potMode ? ` Plant in site ${i + 1}` : ' Plant here'}</button>`; continue; }
      if (potMode) continue;
      const S = SIM.species(p.sp), d = diag(G, p), bad = d.filter(x => x.lvl === 'bad').length, warn = d.filter(x => x.lvl === 'warn').length;
      if (NS > 8 && !bad) continue; // big rooms: only flag plants that need you
      html += `<button class="tag ${G.sel === p.id ? 'on' : ''}" data-slot="${i}" style="left:${x}px;top:${Math.min(fy + 6, $('#scene').clientHeight - 26)}px">${esc(narrow ? pShort(p, S) : pName(p, S))}${bad ? ` <em class="b">●</em>` : warn ? ` <em>●</em>` : ''}</button>`;
    }
    { const so = $('#slots'); if (so.dataset.h !== html) { so.dataset.h = html; so.innerHTML = html; } }
    const fp = G.plants.find(q => q.slot === focus);
    const camHtml = potMode
      ? `<button class="camb" data-cam="prev" aria-label="Previous pot">‹</button><button class="camb" data-cam="next" aria-label="Next pot">›</button><div class="cgroup"><button class="camlbl" data-cam="tent"><b>Site ${focus + 1} of ${NS}</b><small>${G.outdoor ? "whole garden" : "whole tent"} view</small></button>${fp && window.PLANT3D && PLANT3D.ok ? `<button class="camb insb" data-inspect="${fp.id}" aria-label="Inspect plant">${ic('search')}<span>Inspect</span></button>` : ''}</div>`
      : `<div class="cgroup"><button class="camlbl" data-cam="pot"><b>${G.outdoor ? 'Whole garden' : 'Whole tent'}</b><small>tap for one pot</small></button></div>`;
    const cn = $('#camnav'); if (cn.dataset.h !== camHtml) { cn.dataset.h = camHtml; cn.innerHTML = camHtml; }
    $('#camnav').classList.toggle('tentmode', !potMode);
  }

  /* ---------- guidance ---------- */
  let moreSteps = false;
  function nextSteps(p) {
    const S = SIM.species(p.sp), env = SIM.stageEnv(p), out = [], c = C();
    if (hard()) return [];
    const d = SIM.diagnose(G, p).filter(x => x.lvl === 'bad' || x.lvl === 'warn');
    d.slice(0, 2).forEach(x => out.push([x.lvl, x.title, vague(x.body)]));
    if (p.health > 0 && p.mk !== 'hydro' && !p.ground && !p.tray && (SIM.rootFill(p) > 0.8 || (SIM.potL(p) < 1 && p.ageH > 24 * 9)) && p.stage !== 'flower' && p.stage !== 'fruit') out.push(['warn', 'Root-bound: pot up', 'Roots fill the pot and growth is slowing. Move it into a bigger pot (Pot, below).']);
    if (guided() && p.health > 0 && !G.outdoor) {
      const R = G.room, has = t => d.some(x => new RegExp(t, 'i').test(x.title));
      if (R.t > env.temp[2] && !has('heat')) out.push(['warn', 'Too warm for it', `${fmt(R.t, 1)} °C is above its ${env.temp[2]} °C limit. Lower the day target, raise the light, or add an AC.`]);
      else if (R.t < env.temp[0] && !has('cold')) out.push(['warn', 'Too cold for it', `${fmt(R.t, 1)} °C is under its ${env.temp[0]} °C minimum. Raise the target or add a heater.`]);
      if (R.rh < env.rh[0] - 5) out.push(['warn', 'Air too dry', `${fmt(R.rh)}% humidity; it likes ${env.rh[0]}–${env.rh[1]}%. Raise the humidity target and add a humidifier.`]);
      else if (R.rh > env.rh[1] + 5 && !has('mildew|botrytis')) out.push(['warn', 'Too humid', `${fmt(R.rh)}% humidity; it likes ${env.rh[0]}–${env.rh[1]}%. Lower the target or add a dehumidifier.`]);
    }
    const wf = p.rz.water / p.rz.cap;
    if (!c.drip && p.mk !== 'hydro' && wf < 0.38 && !d.some(x => x.title === 'Wilting')) out.push(['warn', 'Water soon', `The ${p.mk === 'coco' ? 'coco' : 'pot'} is down to ${fmt(wf * 100)}%. Open Feed and water. ${G.outdoor ? 'A drip kit with a tap timer (Shop › Garden › Irrigation) automates this.' : 'A drip timer in the shop automates this.'}`]);
    if (p.mk === 'hydro' && wf < 0.5) out.push(['warn', 'Top up the reservoir', `Reservoir is at ${fmt(wf * 100)}%.`]);
    const h = SIM.harvestInfo(G, p);
    if (h.can && !h.dead && !h.male) out.push(['good', 'Ready to harvest', h.trich ? 'Check the trichomes in the Harvest tab. Peak is mostly cloudy with some amber.' : 'Open the Harvest tab.']);
    if (p.stage === 'seedling' && !guided()) out.push(['info', 'Seedling care', 'Seedlings are delicate. Long, thin stems mean too little light; pale, curled or crispy leaves mean too much light, heat or food. Your notebook fills in as you learn what this one likes.']);
    else if (p.stage === 'seedling' && G.outdoor) out.push(['info', 'Seedling care', 'Young seedlings scorch in full sun and get flattened by heavy rain. Give them shade cloth or a cloche for the first couple of weeks, or raise them in the Nursery and plant them out once they have a few true leaves.']);
    else if (p.stage === 'seedling') out.push(['info', 'Seedling care', `Keep light gentle (${env.ppfd[0]}–${env.ppfd[1]} PPFD: dim the light or hang it high), humidity ${env.rh[0]}–${env.rh[1]}%, and a light feed. Don't drown it.`]);
    if (p.stage === 'veg' && S.lifecycle === 'shortday') {
      const ageD = p.ageH / 24;
      if (cellHours(p.slot) > 13 && ageD > 28 && guided()) out.push(['info', 'Ready to flower?', `Short-day plants flower when nights pass ${24 - S.photo.critical} hours. Switch this pot to 12/12 in its Light tab when the plant is about half the final height you want: it can double in the stretch.`]);
      else if (cellHours(p.slot) <= 13) out.push(['info', 'Waiting for the flip', 'Long nights are on. Flowering starts within a week or two.']);
    }
    const trainable = (S.training || []).filter(k => SIM.TRAIN[k] && SIM.TRAIN[k].ok(p, G) && ['top', 'fim', 'lst', 'mainline', 'scrog', 'sucker', 'pinch'].includes(k));
    if (p.stage === 'veg' && trainable.length && !p.train.topped && !p.train.lst && !p.train.mainline) out.push(['info', 'Shape it now', `Veg is the time to train. Try ${trainable.slice(0, 2).map(k => SIM.TRAIN[k].label.toLowerCase()).join(' or ')} in the Train tab.`]);
    if ((p.stage === 'flower' || p.stage === 'fruit') && S.risks.botrytis && G.room.rh > 85 && G.outdoor) out.push(['warn', 'Wet weather', `Humid, rainy weather rots ${S.yield.part === 'flower' ? 'dense buds' : 'ripening fruit'}. Keep rain off with a cover, thin inner leaves, and check daily for grey mould.`]);
    else if ((p.stage === 'flower' || p.stage === 'fruit') && S.risks.botrytis && G.room.rh > 55 && !G.outdoor) out.push(['warn', 'Dry the air', `Flowering ${S.yield.part === 'flower' ? 'buds' : 'fruit'} rot in humid air. Bring RH under 50–55% with the humidity target or a dehumidifier.`]);
    if (S.lifecycle === 'fruiting' && p.stage === 'flower' && S.photo.pollination && S.photo.pollination !== 'none' && p.pollen < 0.6) out.push(['info', 'Pollinate', S.photo.pollination === 'insect' && G.outdoor ? 'Bees and hoverflies do this outdoors. Flowering herbs nearby bring more of them.' : S.photo.pollination === 'insect' ? 'No bees indoors: hand-pollinate in the Train tab every couple of days.' : 'Shake the flowers or run a clip fan so pollen moves.']);
    if (guided() && window.MODES) { // v1.51: Guided speaks up before the damage, not after it
      const seen = out.map(x => x[1]).concat(d.map(x => x.title)).join(' ');
      for (const t of MODES.tips(G, p, { S, env, C: c, dry: drySpeed(p) })) if (!(/mould/i.test(t[1]) && /botrytis|dry the air/i.test(seen)) && !(/pH out of range/.test(t[1]) && /deficiency/.test(seen))) out.push(t);
    }
    if (!out.some(x => x[0] !== 'info') || !out.length) out.push(['good', 'All good', 'Conditions are on target. Let it grow, or speed time up.']);
    const rank = { bad: 0, warn: 1, good: 2, info: 3 };
    return out.map((x, i) => [x, i]).sort((a, b) => rank[a[0][0]] - rank[b[0][0]] || a[1] - b[1]).map(x => x[0]).slice(0, guided() ? 10 : 6);
  }

  /* ---------- views ---------- */
  // one dock button per place: Tent (plants + climate), Garden (plants + site), Nursery, Market, then Shop and Notebook
  const dockOf = () => tab === 'room' ? 'plant' : tab === 'plant' && world === 'garden' ? 'garden' : tab;
  // keep the selected chip in sight on narrow screens (sideways-scrolling chip bars)
  function chipsToOn(root) { if (!root) return; root.querySelectorAll('.chipbar').forEach(cb => { const b = cb.querySelector('button.on'); if (b && cb.scrollWidth > cb.clientWidth) cb.scrollLeft = Math.max(0, b.offsetLeft - cb.offsetLeft - 12); }); }
  function setDrawer(open) { drawer = !!open; document.getElementById('app').classList.toggle('dr-open', drawer); const dk = dockOf(); document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', drawer && (b.dataset.t === dk || (b.dataset.t === 'home' && /^(nurs|shop|notes)$/.test(dk))))); try { qaSync(true); } catch (e) { } }
  let tentSub = 'plant', gardenSub = 'garden';
  function placeSeg() {
    const gd = world === 'garden', cur = tab;
    const opts = gd ? [['plant', 'Plants', 'sprout'], ['garden', 'Site & weather', 'leaf']] : [['plant', 'Plants', 'sprout'], ['room', 'Climate', 'thermo']];
    return `<div class="seg placeseg">${opts.map(([k, n, icn]) => `<button data-pview="${k}" class="${cur === k ? 'on' : ''}">${ic(icn)}<span>${n}</span></button>`).join('')}</div>`;
  }
  function view() {
    lockGuard();
    setDrawer(drawer); document.body.dataset.tab = tab; document.body.classList.toggle('nsow', tab === 'nurs' && nursTab === 'sow');
    { const M = { plant: world === 'garden' ? ['02', 'Field site'] : ['01', 'Cultivation'], room: ['01', 'Environment'], garden: ['02', 'Field site'], nurs: ['03', 'Propagation'], proc: procKit() ? ['04', 'Kitchen'] : ['04', 'Market'], shop: ['05', 'Procurement'], notes: ['06', 'Records'] }[tab] || ['00', ''], pm = $('#pmod');
      if (pm) pm.textContent = `MOD ${M[0]} · ${M[1].toUpperCase()}`; }
    $('#ptitle').textContent = { plant: plantingSlot != null ? `Plant site ${plantingSlot + 1}` : sel() ? pName(sel(), SIM.species(sel().sp)) : `Site ${focus + 1}`, room: 'Tent climate', shop: 'Shop', notes: 'Notebook', proc: procKit() ? 'Kitchen' : 'Market', garden: 'Garden', nurs: 'Nursery' }[tab];
    const v = $('#view');
    // v1.09: never offer to plant a site that already holds a plant (planted elsewhere, moved in, or a site from the other area)
    if (plantingSlot != null && (plantingSlot >= SIM.slots(G) || G.plants.some(q => q.slot === plantingSlot))) plantingSlot = null;
    if (plantingSlot != null) focus = plantingSlot; else if (sel()) focus = sel().slot;
    if (tab === 'plant') v.innerHTML = placeSeg() + `<div class="pots" id="pots">${potCards()}</div>` + (plantingSlot != null ? plantChooser() : plantView());
    if (tab === 'room') v.innerHTML = placeSeg() + roomView();
    if (tab === 'shop') v.innerHTML = shopView();
    if (tab === 'notes') v.innerHTML = notesView();
    if (tab === 'proc') v.innerHTML = procView();
    if (tab === 'garden') v.innerHTML = placeSeg() + gardenView();
    if (tab === 'nurs') v.innerHTML = nursView();
    placeSync(); chipsToOn(v);
    if (tab === 'plant' && plantingSlot == null && sel() && ptab === 'feed') tankView();
    live();
  }
  function live() {
    inspLive();
    storyTick(); campTick(); objLine(); if (!campBusy) { careTick(); if (storyPast(4)) meetTick(); if (storyPast(5)) { consultTick(); evTick(); } if (storyPast(3)) { reqTick(); favTick(); } blendTick(); if (!areaLock('crew')) crewTick(); if (!areaLock('shows')) compTick(); }
    hud();
    if (tab === 'plant' && plantingSlot == null && sel()) { const sp = $('#stagepill'), p = sel(); if (sp) { if (sp.dataset.info !== 'stage:' + p.stage || (ptab === 'train' && +sp.dataset.nodes !== p.nodes)) { view(); return; } sp.textContent = `${stName(p)} · day ${Math.floor(p.stageH / 24) + 1}`; } }
    if (tab === 'plant' && plantingSlot == null && sel()) { const qb = $('#qbar'); if (qb) { const h = qbarHTML(sel()); if (qb._h !== h) { qb.innerHTML = h; qb._h = h; } } }
    if (tab === 'plant' && plantingSlot == null && sel()) { if (ptab === 'care') careLive(); if (ptab === 'light') { if (G.outdoor) sunLive(); else lightLive(); } if (ptab === 'harvest') harvestLive(); if (ptab === 'feed') feedLive(); }
    if (tab === 'room') roomLive();
    if (tab === 'proc') procLive();
    if (tab === 'garden') gardenLive();
    if (tab === 'nurs') nursLive();
    labTags();
    { const st = storyStep(); if (st && st.hl) document.querySelectorAll(st.hl).forEach(e => e.classList.add('coach-hl')); } // live panels re-render: keep the tutorial pointer on them
    if (tab === 'notes' && notesTab === 'journal') logList();
    if (tab === 'plant' && !sheetHold) { const ps = $('#pots'); if (ps) ps.innerHTML = potCards(); }
    if (sheetFn && sheetFn.live) renderSheet();
    if (ctlKind) ctlLive();
    qaSync();
  }

  /* ----- plant chooser ----- */
  function filterPlants(cat, q) {
    q = q.trim().toLowerCase();
    const ci = s => { const i = PLANT_CATEGORIES.indexOf(s.category); return i < 0 ? 99 : i; };
    if (!q && cat === QUICK) return quickStarts();
    return PLANTS.filter(s => q ? (s.name + ' ' + s.latin + ' ' + (s.category || '') + ' ' + traitLine(s)).toLowerCase().includes(q) : cat === 'all' || s.category === cat).sort((a, b) => ci(a) - ci(b) || (b.wild ? 1 : 0) - (a.wild ? 1 : 0) || (closed(a) || closed(b) ? a.unlock.lv - b.unlock.lv : 0)).sort((a, b) => !!closed(a) - !!closed(b)); // wild lots lead the cannabis list so they don't fall off the end; closed seeds go last, nearest first
  }
  /* ---------- v1.78 seeds that open as you go (strains.js): a closed plant stays in every list with a lock and how to open it ---------- */
  const closed = S => !!(window.STRAINS && S && STRAINS.on(MAIN) && !STRAINS.open(MAIN, S));
  const gifted = (S, k) => window.STRAINS && S ? STRAINS.freeOf(MAIN, S, k) : 0;
  const lockPill = S => `<span class="lkp">${ic('lock')} Level ${S.unlock.lv}</span>`;
  const seedCount = c => { const P = PLANTS.filter(p => !c || p.category === c), n = P.filter(p => !closed(p)).length; return n < P.length ? `${n}/${P.length}` : `${n}`; };
  const closedToast = S => toast(`${shortName(S)} isn't open yet: ${STRAINS.ways(MAIN, S)[0].toLowerCase()}, or ask around.`, 'bad');
  function bringsCard(S) { // what the strain usually shows and what it may add to a cross. Seed-packet knowledge: a plant's own numbers still come from the lab
    if (!window.STRAINS) return ''; const B = STRAINS.brings(S), pep = window.CAPS && CAPS.is(S), breeds = B.tease || pep || BREED.kind(S) === 'canna';
    const R = [['Smell', B.nose], [pep ? 'Heat' : 'Cannabinoids', B.lab], [pep ? 'Hidden genes' : breeds ? 'Colour' : 'Seedlings', B.colour], [breeds ? 'In a cross' : 'From seed', B.cross]].filter(r => r[1]);
    if (!B.tease && !R.length) return '';
    return `<div class="brg"><h4>${ic('dna')} ${breeds ? 'In your breeding project' : 'What to expect'}</h4>${B.tease ? `<p class="brt">${esc(B.tease)}</p>` : ''}${R.map(r => `<p><b>${r[0]}</b>${esc(r[1])}</p>`).join('')}</div>`;
  }
  function lockCard(S) {
    const n = gifted(S) || gifted(S, 'raw'); if (!closed(S)) return n ? `<div class="step good"><b>${n} free seed${n > 1 ? 's' : ''}</b><p>Yours to sow whenever you like.</p></div>` : '';
    return `<div class="lkc"><b>${ic('lock')} Not open yet. Any one of these opens it:</b><ul>${STRAINS.ways(MAIN, S).map(w => `<li>${esc(w[0].toUpperCase() + w.slice(1))}</li>`).join('')}</ul></div>`;
  }
  function openedToast(L, how) { // a family tree filled in, a gift, a swap
    if (!L.length) return; const nm2 = L.map(shortName).join(', ');
    MAIN.log.unshift({ h: MAIN.hour, text: `New seeds open: ${nm2}. ${how}`, level: 'good' }); toast(`New seeds: ${nm2}. ${how}`, 'good');
  }
  let bookCat = null;
  function seedBook() {
    const on = STRAINS.on(MAIN), lv = level(), nx = PLANTS.filter(S => closed(S) && S.unlock.lv === lv + 1);
    const line = S => { const lk = closed(S), r = STRAINS.rank(S); return row({ icon: lk ? 'lock' : 'sprout', tone: lk ? '' : 'good', title: esc(S.name), sub: `${S.origin ? S.origin + ' · ' : ''}<em class="rk ${r[2]}">${r[1]}</em>`, right: lk ? `Level ${S.unlock.lv}` : gifted(S) ? `${gifted(S)} free` : '', data: { info: 'plant:' + S.id } }); };
    if (bookCat) { const P = PLANTS.filter(S => S.category === bookCat).sort((a, b) => a.unlock.lv - b.unlock.lv); return `${sheetHead('dna', esc(bookCat), `${seedCount(bookCat)} open`)}<button class="btn ghost sm" data-bookcat="">‹ All seeds</button><div class="list">${P.map(line).join('')}</div>`; }
    const fr = on ? Object.keys(STRAINS.GIFTS).map(w => [w, STRAINS.GIFTS[w].find(([n]) => closed(STRAINS.byName[n]))]).filter(x => x[1]) : [];
    return `${sheetHead('dna', 'Seed collection', on ? `${seedCount()} open · grower level ${lv}` : 'Every seed is open in this game')}
      <div class="bkg">${PLANT_CATEGORIES.filter(c => PLANTS.some(p => p.category === c)).map(c => { const P = PLANTS.filter(p => p.category === c), n = P.filter(p => !closed(p)).length; return `<button data-bookcat="${esc(c)}"><b>${esc(c)}</b><span>${n < P.length ? `${n} of ${P.length}` : P.length}</span><i><u style="width:${n / P.length * 100}%"></u></i></button>`; }).join('')}</div>
      ${nx.length ? `<h4 class="lh">Next, at level ${lv + 1} <small>${nx.length} seeds</small></h4><div class="nxs">${nx.sort((a, b) => !!b.brings - !!a.brings).slice(0, 12).map(S => `<button data-info="plant:${S.id}">${esc(shortName(S))}</button>`).join('')}${nx.length > 12 ? `<span>+${nx.length - 12}</span>` : ''}</div>` : ''}
      ${fr.length ? `<h4 class="lh">Friends have seeds too</h4><div class="list tight">${fr.map(([w, [n, h]]) => `<button class="lrow vrow" style="--ck:${CINE.CAST[w].col}" data-info="plant:${STRAINS.byName[n].id}"><span class="vpt">${CINE.portrait(w)}</span><span class="ltx"><b>${esc(CINE.CAST[w].name)}${hearts(w)}</b><small>${esc(n)}${flv(w) >= h ? ' on your next visit' : ` at ${h} heart${h > 1 ? 's' : ''}`}</small></span></button>`).join('')}</div>` : ''}`;
  }
  const openBook = () => { bookCat = null; openSheet(seedBook); };
  // new players opened the list on 90 peppers that take four months: lead with crops that come in within about six weeks
  const QUICK = 'Quick starts';
  function quickStarts() { const T = window.TIMING || {}; let mg = 0; return PLANTS.filter(s => T[s.id] && T[s.id] <= 50 && !s.start && !(window.ORDERS && ORDERS.clinicOnly(s)) && s.category !== 'Cannabis' && !closed(s)).sort((a, b) => T[a.id] - T[b.id]).filter(s => s.lifecycle !== 'micro' || ++mg <= 3); } // a taste of microgreens, then herbs, greens and roots
  function catBar(cur, attr) { const qn = quickStarts().length; return `<div class="chipbar">${qn ? `<button data-${attr}="${QUICK}" class="${cur === QUICK ? 'on' : ''}">${QUICK} <small>${qn}</small></button>` : ''}${PLANT_CATEGORIES.filter(c => PLANTS.some(p => p.category === c)).map(c => `<button data-${attr}="${esc(c)}" class="${cur === c ? 'on' : ''}">${esc(c)} <small>${seedCount(c)}</small></button>`).join('')}</div>`; }
  function vaultRows(ok, attr) {
    const B = BREED.bank(MAIN); if (!B.length) return '';
    return `<h4 class="lh">Your seed vault</h4><div class="list tight">${B.slice(0, 8).map(e => row({ icon: 'sprout', title: esc(e.name), sub: e.gx && window.CROSS ? CROSS.vaultSub(e) : e.caps && window.CAPS ? CAPS.vaultSub(e) : `F${e.gen} · ${e.fem ? "♀ feminized" : "regular, male or female"}`, right: pill(`${e.n} seed${e.n > 1 ? 's' : ''}`, 'good'), data: { seedv: e.id, seedctx: ok ? attr : '' } })).join('')}</div>`;
  }
  // v1.45 free play: three clear first picks and a goal for the first week, shown until the first plant is in
  function starterPicks() {
    if (hard() || G.outdoor || story() || G.plants.length || MAIN.plants.length || pickQ || (MAIN.harvests || []).length) return '';
    const P = [['micro_microgreens_radish', 'Fastest', 'Ready in about 10 days'], ['basil_genovese', 'Easiest', 'Pick leaves every week'], ['lettuce_butter', 'Best money', 'Steady income']].filter(x => PLANTS.some(s => s.id === x[0]));
    if (!P.length) return '';
    return `<h4 class="lh">Start here</h4><div class="starts">${P.map(([id, k, d]) => { const s = SIM.species(id); return `<button class="${pickSp === id ? 'on' : ''}" data-pick="${id}"><small>${k}</small><b>${esc(s.name.replace(/^Microgreens: /, ''))}</b><em>${d}</em></button>`; }).join('')}</div><p class="startgoal">First goal: harvest your first crop and sell it.</p>`;
  }
  function plantChooser() {
    const M = byId(EQUIPMENT.media, pickMed), S = pickSp ? SIM.species(pickSp) : null;
    const P = M.kind === 'hydro' ? null : byId(EQUIPMENT.pots, pickPot);
    if (/^bank:/.test(pickSeed) && (!S || (BREED.bankEntry(G, pickSeed) || {}).sp !== S.id)) pickSeed = 'reg';
    const sc = S ? BREED.seedCost(G, S, pickSeed) : 0, sOpts = S ? BREED.seedOpts(S) : null, vEnt = BREED.bankEntry(G, pickSeed);
    const K = SIM.kit(G, pickMed, P && P.id, pickFresh), cost = S ? sc + K.mixCost + K.potCost : 0; // v0.77: pots and used mix are reused
    const list = filterPlants(pickCat, pickQ);
    return `<div class="vhead"><h2>What to grow in site ${plantingSlot + 1}?</h2>${G.plants.length ? '<button class="btn ghost sm" data-act="cancelplant">Cancel</button>' : ''}</div>
      <input id="pickq" class="search" type="search" placeholder="Search ${PLANTS.length} plants: habanero, durian, lavender, basil…" value="${esc(pickQ)}" autocomplete="off">
      ${starterPicks()}
      ${pickQ ? '' : startRows()}
      ${pickQ ? '' : vaultRows(true, 'vault')}
      ${pickQ ? '' : catBar(pickCat, 'pcat')}
      <div class="list plist">${list.map(s => { const [dl, dt] = G.outdoor ? (sz => [sz.tag, sz.lvl])(GARDEN.season(G, s)) : difficulty(s); return `<button class="lrow ${pickSp === s.id ? 'on' : ''} ${closed(s) ? 'lk' : ''}" ${closed(s) ? `data-info="plant:${s.id}"` : `data-pick="${s.id}"`}><span class="ltx"><b>${esc(s.name)}</b><small>${esc([traitLine(s) || s.latin, timeToHarvest(s)].filter(Boolean).join(' · '))}</small></span><span class="lrt">${closed(s) ? lockPill(s) : `${pill(dl, dt)}<em>${gifted(s, s.start ? 'raw' : '') ? `${gifted(s, s.start ? 'raw' : '')} free` : '$' + s.seedCost}</em>`}</span></button>`; }).join('') || '<p class="sub">No match.</p>'}</div>
      ${S ? `<div class="pickbar">
        <div class="pickhead"><div><b>${esc(S.name)}</b><div class="sub"><i>${esc(S.latin)}</i></div></div><div class="row"><button class="btn ghost sm" data-info="plant:${S.id}">${ic('info')} About</button><button class="btn ghost sm" data-act="unpick" aria-label="Close">×</button></div></div>
        ${window.STRAINS && STRAINS.brings(S).tease ? `<p class="brt">${esc(STRAINS.brings(S).tease)}</p>` : ''}
        ${G.outdoor ? (sz => `<div class="step ${sz.lvl === 'good' ? 'good' : sz.lvl === 'warn' ? 'warn' : 'bad'}"><b>${esc(sz.tag)} in ${esc(GARDEN.MONTHS[Math.floor(GARDEN.doy(G) / 30.42) % 12])}</b><p>${esc(sz.txt)}</p></div>`)(GARDEN.season(G, S)) : ''}
        ${G.outdoor && GARDEN.layoutOf(G).L ? `<div class="list tight">${row({ icon: 'layers', title: 'Straight into the soil', sub: `${esc(GARDEN.layoutOf(G).name)}: no pot or bag of mix to buy` })}</div>` : `<div class="list tight">
          ${row({ icon: 'box', title: 'Medium', sub: esc(M.name) + (K.mixFree && M.kind !== 'hydro' ? ' · reused, feed sooner' : ''), right: K.mixFree ? 'reused' : '$' + M.cost, data: { info: 'pickmed' } })}
          ${M.kind === 'hydro' ? row({ icon: 'drop', title: 'Reservoir', sub: `${M.res} L, included`, data: { info: 'pickmed' } }) : row({ icon: 'box', title: 'Container', sub: esc(P.name) + (K.potFree ? ' · one you own' : ''), right: K.potFree ? 'free' : '$' + P.cost, data: { info: 'pickpot' } })}
        </div>${K.mixOld && M.kind !== 'hydro' ? `<div class="seg seedseg"><button data-fresh="0" class="${pickFresh ? '' : 'on'}">Reuse old mix · free</button><button data-fresh="1" class="${pickFresh ? 'on' : ''}">Fresh mix · $${M.cost}</button></div>` : ''}`}
        ${vEnt ? `<div class="list tight">${row({ icon: 'sprout', tone: 'good', title: esc(vEnt.name), sub: `from your seed vault · ${vEnt.gx && window.CROSS ? CROSS.vaultSub(vEnt) : vEnt.caps && window.CAPS ? CAPS.vaultSub(vEnt) : (vEnt.fem ? 'feminized' : 'regular: male or female') + ' · F' + vEnt.gen} · ${vEnt.n} left`, right: 'free' })}</div><button class="btn ghost sm wide" data-seedv="${vEnt.id}" data-seedctx="">${ic('sprout')} Parents and what the seeds can show ›</button>` : sOpts ? `<div class="seg seedseg">${sOpts.map(o => `<button data-seedk="${o.k}" class="${pickSeed === o.k ? 'on' : ''}">${o.k === 'fem' ? '♀ ' : ''}${esc(o.name)} <small>${gifted(S, o.k) ? gifted(S, o.k) + ' free' : '$' + o.cost}</small></button>`).join('')}</div><p class="sub tight">${esc((sOpts.find(o => o.k === pickSeed) || sOpts[0]).txt)}</p>` : ''}
        <button class="btn pri wide" data-act="doplant" ${G.money >= cost ? '' : 'disabled'}>Plant for ${money(G.outdoor && GARDEN.layoutOf(G).L ? sc : cost)}</button>
      </div>` : '<p class="sub">Tap a plant to choose it.</p>'}`;
  }

  /* ----- pot cards: the home screen of the Grow tab ----- */
  function ring(v, tone) {
    const r = 15, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, v / 100));
    return `<svg class="ring ${tone}" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="${r}" class="rbg"/><circle cx="18" cy="18" r="${r}" class="rfg" stroke-dasharray="${(c * f).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 18 18)"/><text x="18" y="21.5">${fmt(v)}</text></svg>`;
  }
  // the card's ring: health in Guided, days old in Hardcore (nobody's plant wears a health bar)
  const pRing = (p, ht) => hard() ? `<span class="pring">${ic(p.health <= 0 ? 'leaf' : 'sprout')}</span>` : ring(p.health, ht);
  function topJob(p) {
    if (p.health <= 0) return ['bad', 'Dead'];
    if (hard()) return ['info', p.mk === 'hydro' ? `${fmt(p.height)} cm` : `soil ${fmt(p.rz.water / p.rz.cap * 100)}%`]; // a reading, not a verdict
    const st = nextSteps(p);
    const j = st.find(x => x[0] === 'bad') || st.find(x => x[0] === 'warn') || st.find(x => x[0] === 'good' && x[1] !== 'All good') || st.find(x => x[0] === 'info' && !/^(This stage|Next watering)/.test(x[1]));
    return j ? [j[0], j[1]] : ['good', 'All good'];
  }
  function potCards() {
    const NS = SIM.slots(G);
    return Array.from({ length: NS }, (_, i) => {
      const p = G.plants.find(q => q.slot === i), on = i === focus, cell = SIM.cellOf(G, i);
      if (!p) return `<button class="potc empty ${on ? 'on' : ''}" data-sitesel="${i}"><span class="pring">${ic('plus')}</span><b>Site ${i + 1}</b><small>${cell ? 'empty · tap to plant' : 'no light yet'}</small></button>`;
      const S = SIM.species(p.sp), j = topJob(p), ht = p.health > 70 ? 'good' : p.health > 40 ? 'warn' : 'bad';
      return `<button class="potc ${on ? 'on' : ''}" data-sitesel="${i}">${pRing(p, ht)}<span class="pctx"><b>${esc(pName(p, S))}</b><small>${loudBadge(p, S)}${stName(p)} · ${Math.floor(p.ageH / 24) + 1} d old</small></span><em class="job ${j[0]}">${esc(j[1])}</em></button>`;
    }).join('');
  }

  /* ----- plant view ----- */
  function plantView() {
    const p = sel();
    if (!p) {
      const empty = SIM.slots(G) - G.plants.length;
      return `<div class="empty">${ic('sprout', 'huge')}<h2>${G.plants.length ? `Site ${focus + 1} is empty` : 'Your tent is empty'}</h2><p class="sub">${G.plants.length ? 'Swipe the tent view or tap a plant to look after it, or plant something here.' : 'Pick what to grow first. Every plant has its own climate, light, feeding and timing.'}</p>${empty > 0 ? `<button class="btn pri" data-act="plantfirst">Choose a plant</button>` : ''}<button class="btn ghost" data-info="welcome">How to play</button></div>`;
    }
    const S = SIM.species(p.sp);
    const tabs = [['care', 'Care'], ['light', G.outdoor ? 'Sun' : 'Light'], ['feed', 'Feed'], ['train', 'Train'], ['harvest', 'Harvest']];
    let body = '';
    if (ptab === 'care') body = `<div id="care"></div>`;
    if (ptab === 'light') body = G.outdoor ? sunView(p) : lightView(p);
    if (ptab === 'feed') body = feedView(p);
    if (ptab === 'train') body = trainView(p);
    if (ptab === 'harvest') body = `<div id="harvest"></div>`;
    return `<div class="phead"><button class="pname" data-info="plant:${S.id}"><small>${ic('info')} ${p.ph && p.ph.cross && (p.ph.cross.line || p.ph.cross.name) ? `<b class="gxn">${esc(p.ph.cross.line || p.ph.cross.name)}</b> · ` : ''}${traitLine(S) ? esc(traitLine(S)) + ' · ' : ''}site ${p.slot + 1}</small></button>${(sx => sx ? `<button class="pill sexp ${sx.tone}" data-ptab="harvest" title="${esc(sx.txt)}">${sx.k} ${esc(sx.txt.split(' · ')[0])}</button>` : '')(BREED.sexLabel(p, S))}<button class="pill ${p.stage}" id="stagepill" data-nodes="${p.nodes}" data-info="stage:${p.stage}">${stName(p)} · week ${Math.floor(p.stageH / 24 / 7) + 1}</button></div>
      <div class="pstick"><div class="qbar" id="qbar">${qbarHTML(p)}</div><div class="subtabs">${tabs.map(([k, n]) => `<button data-ptab="${k}" class="${ptab === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>${G.outdoor ? compStrip(p, G) : ''}${body}`;
  }
  // one-tap care: the things a grower does every day, always at the top of the plant panel
  function qbarHTML(p) {
    if (!p) return '';
    const wf = p.rz.water / p.rz.cap, hyd = p.mk === 'hydro', dead = p.health <= 0, hi = SIM.harvestInfo(G, p);
    const nTrain = Object.keys(SIM.TRAIN).filter(k => { try { return SIM.TRAIN[k].ok(p, G); } catch (e) { return false; } }).length;
    const live = G.plants.filter(q => q.health > 0 && q.mk !== 'hydro').length;
    const q = (attrs, icon, label, sub, cls) => `<button class="qb ${cls || ''}" ${attrs}>${ic(icon)}<span><b>${label}</b>${sub != null ? `<small>${sub}</small>` : ''}</span></button>`;
    if (dead) return q('data-ptab="harvest"', 'leaf', 'Remove', 'dead plant', 'bad');
    return [
      q('data-act="feed"', 'drop', hyd ? 'Top up' : 'Water + feed', hyd ? 'reservoir' : `soil ${Math.round(wf * 100)}%`, !hyd && wf < 0.3 && !hard() ? 'urgent' : ''),
      hyd ? '' : q('data-act="plain"', 'drop', 'Plain water', 'no nutrients'),
      live > 1 ? q('data-act="waterall"', 'drop', 'Water all', `${live} plants`) : '',
      G.outdoor || hard() ? '' : q('data-act="lightrec"', 'sun', 'Auto light', recFee() ? `expert $${recFee()}` : expertOnFor('light') ? 'expert on' : 'best setting'),
      hi.can && !hi.male && !hard() ? q('data-ptab="harvest"', 'leaf', 'Harvest', 'ready', 'good') : '',
    ].join('');
  }
  function phenoBlock(p, S) {
    const c = PHENO.card(p, S), sm = PHENO.aromaText(p, S, G);
    const hl = PHENO.hiddenList ? PHENO.hiddenList(p, S) : [];
    // v0.92 clarity: only traits that have shown get a tile; the rest sit on one quiet line
    const seenL = hl.filter(t => t.seen), unkL = hl.filter(t => !t.seen), sc = scentNow(p, S);
    const hidH = (seenL.length ? `<div class="phhid">${seenL.map(t => `<div class="phh ${t.tone}"><em>${esc(t.k)}</em><b>${esc(t.v)}</b><small>confirmed</small></div>`).join('')}</div>` : '')
      + (unkL.length ? `<p class="phlock">${ic('lock')} <span>Still hidden: ${unkL.map(t => esc(t.k)).join(' · ')}</span></p>` : '');
    return `<h3>This plant <small>${c.drift === 'none' ? 'true to type' : esc(c.drift) + ' phenotype variation'}</small></h3>${hidH}<div class="list"><div class="lrow phrow"><span class="ltx"><b>${esc(c.name)}</b>${sc ? scentHTML(sc, false) : `<small>${esc(sm)}</small>`}${c.rare ? `<small class="phrare">${ic('star')} Rare pheno: <b>${esc(c.rare.name)}</b> · ${esc(c.rare.txt)} Worth ${Math.round((c.rare.val - 1) * 100)}% more.</small>` : ''}${c.drift !== 'none' && c.traits.length ? `<span class="phtr2">${c.traits.filter(t => !(sc && /^Aroma:/.test(t))).map(t => { const i = t.indexOf(':'); return i > 0 && i < 26 ? `<span><small>${esc(t.slice(0, i))}</small><b>${esc(t.slice(i + 1).trim())}</b></span>` : `<span><b>${esc(t)}</b></span>`; }).join('')}</span>` : ''}${c.drift !== 'none' && c.hiddenTxt ? `<small class="phlater">${esc(c.hiddenTxt)}</small>` : ''}${c.muts && c.muts.length && !(p.stage === 'seedling' && p.stageH < 144) ? `<small class="phmut">${ic('star')} Mutation: ${c.muts.map(m => esc(m.name)).join(', ')}</small>` : ''}</span></div></div>`;
  }
  function careLive() {
    const p = sel(), el = $('#care'); if (!p || !el) return;
    const S = SIM.species(p.sp), r = p.rz, ec = SIM.rzEC(p), c = C(), R = G.room; let env = SIM.stageEnv(p);
    const wf = r.water / r.cap; let [plo, phi] = S.ph[p.mk];
    const steps = nextSteps(p);
    const st = (key, icon, title, val, sub, t) => row({ icon, title, sub, right: val, rtone: t, tone: t, data: { info: 'stat:' + key } });
    const ppTxt = c.par ? fmt(p.ppfd) : '≈' + fmt(Math.round(p.ppfd / 25) * 25);
    const T = trendOf(G, p), TR = trendOf(G);
    const gz = (key, code, label, val, unit, t, ser, lo, hi, ideal) => `<button class="gz ${t || ''}" data-info="stat:${key}"><span class="gzh"><code>${code}</code></span>${dial(ser && ser.length ? ser[ser.length - 1] : null, lo, hi, key === 'health')}<b>${val}<small>${unit}</small></b><span class="gzl">${label}</span>${tline(ser || [], lo, hi)}<span class="gzf">${ideal || '&nbsp;'}</span></button>`;
    const stepH = ([l, t, b]) => { const f = fixFor(t); return `<${f ? `button class="step ${l} fix" data-fix="${f}"` : `div class="step ${l}"`}><b>${esc(t)}${f ? `<span class="fixgo">${f.startsWith('ctl') ? 'Adjust' : f.startsWith('gshop') ? 'Gear' : 'Open'} ›</span>` : ''}</b>${b ? `<p>${esc(b)}</p>` : ''}</${f ? 'button' : 'div'}>`; };
    if (!guided()) { env = Object.assign({}, env, { temp: [null, null, null], rh: [null, null], vpd: [null, null], ppfd: [null, null, null], ec: [null, null] }); plo = phi = null; } // no ideal bands on the dials
    const H = hard(), idl = t => guided() ? t : '', gd = H ? growDay(p) : null;
    const eyes = `<button class="step info fix" data-inspect="${p.id}"><b>Look it over<span class="fixgo">Inspect ›</span></b><p>Hardcore: your eyes and the meters are all you get. Tap leaves, stems and buds up close.</p></button>`;
    el.innerHTML = `<div class="steps">${H ? eyes : steps.slice(0, 2).map(stepH).join('')}${steps.length > 2 ? (moreSteps ? steps.slice(2).map(stepH).join('') + `<button class="linky sub" data-act="moresteps">Show less</button>` : `<button class="linky sub" data-act="moresteps">${steps.length - 2} more tip${steps.length > 3 ? 's' : ''} ›</button>`) : ''}</div>
      ${crewBlock(p)}${compBlock(p)}
      ${window.PHENO ? phenoBlock(p, S) : ''}
      ${window.GENES ? genesBlock(p, S) : ''}
      <h3>Readings</h3>
      <div class="gauges">
        ${H ? gz('growth', 'GR-01', 'Growth', gd == null ? '—' : fmt(gd, 1), gd == null ? '' : 'cm/day', '', [], null, null, `${fmt(p.height)} cm tall`) : gz('health', 'PH-01', 'Health', fmt(p.health), '%', p.health > 70 ? 'good' : p.health > 40 ? 'warn' : 'bad', T.health, 0, 100, p.recoverH > 0 ? `recovering ${p.recoverH} h` : 'stress index')}
        ${gz('temp', 'TA-01', 'Air temp', fmt(R.t, 1), '°C', gTone(tone(R.t, env.temp[0], env.temp[2], 2)), TR.t, env.temp[0], env.temp[2], idl(`ideal ${env.temp[0]}–${env.temp[2]}`))}
        ${gz('rh', 'RH-01', 'Humidity', fmt(R.rh), '%', gTone(tone(R.rh, env.rh[0], env.rh[1], 6)), TR.rh, env.rh[0], env.rh[1], idl(`ideal ${env.rh[0]}–${env.rh[1]}`))}
        ${gz('vpd', 'VP-01', c.leaf ? 'Leaf VPD' : 'VPD', fmt(p.vpd, 2), 'kPa', p.lit ? gTone(tone(p.vpd, env.vpd[0], env.vpd[1], 0.3)) : '', T.vpd, env.vpd[0], env.vpd[1], idl(`ideal ${env.vpd[0]}–${env.vpd[1]}`))}
        ${gz('ppfd', 'LQ-01', 'PPFD', p.lit ? ppTxt : 'off', p.lit ? 'µmol' : '', p.lit ? gTone(tone(p.ppfd, env.ppfd[0], env.ppfd[1], 80)) : '', T.ppfd, env.ppfd[0], env.ppfd[1], idl(`ideal ${env.ppfd[0]}–${env.ppfd[1]}`))}
        ${gz('moisture', 'SM-01', p.mk === 'hydro' ? 'Reservoir' : 'Moisture', fmt(wf * 100), '%', H ? '' : wf < 0.22 ? 'bad' : wf < 0.35 ? 'warn' : 'good', T.moist, H ? null : 35, H ? null : 85, `${fmt(r.water, 1)} / ${fmt(r.cap, 1)} L`)}
        ${gz('ec', 'EC-01', 'Root EC', c.ec ? fmt(ec, 2) : '—', c.ec ? 'mS' : '', c.ec ? gTone(tone(ec, env.ec[0], env.ec[1], 0.4)) : '', c.ec ? T.ec : [], env.ec[0], env.ec[1], c.ec ? idl(`ideal ${env.ec[0]}–${env.ec[1]}`) : 'no meter')}
        ${gz('ph', 'PH-02', 'Root pH', c.ph ? fmt(r.ph, 1) : '≈' + fmt(Math.round(r.ph * 2) / 2, 1), '', gTone(tone(r.ph, plo, phi, 0.3)), T.ph, plo, phi, idl(`ideal ${plo}–${phi}`))}
        ${gz('dist', 'DL-01', 'To light', fmt(p.dist || 0), 'cm', H ? '' : (p.dist || 0) < 15 ? 'bad' : (p.dist || 0) < 25 ? 'warn' : '', T.dist, null, null, `${fmt(p.height)} cm tall`)}
        ${gz('dli', 'DLI-1', 'Daily light', fmt(p.dli, 1), 'mol', '', [], null, null, 'mol/m²/day')}
      </div>
      ${H ? tissueBlock(p) : `<h3>Nutrient status <small>in the leaves</small></h3>
      <div class="list">${['n', 'p', 'k', 'ca'].map(x => { const v = Math.min(1.2, p.st[x]); const t = v < 0.6 ? 'bad' : v < 0.8 ? 'warn' : 'good'; return `<button class="lrow nrow" data-info="stat:${x}"><span class="ltx"><b>${GD.stats[x].title}</b></span><span class="meter"><i style="width:${v / 1.2 * 100}%" class="${t}"></i></span><span class="lrt ${t}">${fmt(v * 100)}%</span><span class="chev">›</span></button>`; }).join('')}</div>`}
      ${potBlock(p, S)}
      ${window.NURSERY && p.health > 0 ? moveBlock(p, S) : ''}
      <p class="sub">Dry biomass ${fmt(p.biomass, 1)} g · leaf ${fmt(p.leaf, 1)} g${p.yieldMass > 0.05 && S.yield.part !== 'leaf' ? ` · ${S.yield.part} ${fmt(p.yieldMass, 1)} g` : ''} · ${p.ground ? esc(p.groundName || "garden soil") + ", in the ground" : esc(mediumName(p.medium))}${p.pot ? ', ' + esc(byId(EQUIPMENT.pots, p.pot).name) : ''}</p>`;
  }

  // Hardcore: no live nutrient bars. A lab reads a leaf for you, days later, as plain numbers
  function tissueBlock(p) {
    if (p.health <= 0) return ''; const T = MODES.TISSUE, res = MODES.results(p, MAIN.hour).slice(-3), w = MODES.pending(p, MAIN.hour);
    const tb = res.length ? `<div class="scroll"><table><thead><tr><th>% of dry leaf</th>${res.map(t => `<th>Day ${t.day}</th>`).join('')}</tr></thead><tbody>${Object.keys(T.name).map(k => `<tr><td>${T.name[k]}</td>${res.map(t => `<td>${fmt(t.v[k], 2)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '';
    return `<h3>Leaf tissue test <small>numbers only</small></h3>${tb}<div class="list"><div class="lrow"><span class="lic">${ic('flask')}</span><span class="ltx"><b>${w ? 'Sample at the lab' : 'Send a leaf to the lab'}</b><small>${w ? `Results in about ${Math.max(1, Math.round(w.due - MAIN.hour))} h.` : 'What is really in the leaf, back in 2 days. The lab reports numbers and leaves the reading to you.'}</small></span>${w ? '' : `<button class="btn sm pri" data-act="tissue" ${MAIN.money >= T.cost && !SIM.sprouting(p) ? '' : 'disabled'}>${money(T.cost)}</button>`}</div></div>`;
  }
  function potBlock(p, S) {
    if (p.mk === 'hydro' || p.ground || p.tray || p.health <= 0) return '';
    const L = SIM.potL(p), fill = SIM.rootFill(p), M = byId(EQUIPMENT.media, p.medium) || EQUIPMENT.media[0];
    const ups = EQUIPMENT.pots.filter(x => !x.tray && x.L > L * 1.3).sort((a, b) => a.L - b.L);
    const pickL = [ups[0], ups.find(x => x.L >= L * 2.5 && x.fabric), ups.find(x => x.L >= 38 && x.fabric)].filter((x, i, a) => x && a.indexOf(x) === i).slice(0, 3);
    const st = L < 1 && p.ageH > 24 * 9 ? ['bad', 'This cup dries out within hours now. Pot up.'] : fill > 0.8 ? ['bad', 'Root-bound: growth is slowing. Pot up now.'] : fill > 0.45 ? ['warn', 'Roots fill most of the pot. Pot up in the next few days.'] : fill > 0.15 ? ['good', 'Roots are filling the pot nicely.'] : ['info', 'Plenty of room for roots.'];
    if (hard()) { st[0] = ''; st[1] = `Slid out of the pot: roots reach about ${fmt(Math.min(100, fill * 100))}% of the mix`; }
    const fl = p.stage === 'flower' || p.stage === 'fruit';
    return `<h3>Pot <small>${fmt(L, L < 1 ? 1 : 0)} L · roots ${fmt(Math.min(100, fill * 100))}%</small></h3><div class="list">
      <div class="lrow"><span class="lic ${st[0]}">${ic('box')}</span><span class="ltx"><b>${esc(st[1])}</b><small>Start small, then pot up as the roots fill out: a small pot dries back fast, so young roots grow quickly. Each move costs a day or two of shock${fl ? ', and much more in flower' : ''}.</small></span></div>
      ${pickL.map(x => { const c = x.cost + Math.round(M.cost * Math.max(0.3, Math.min(3, x.L / 19))); return `<div class="lrow"><span class="ltx"><b>${esc(x.name)}</b><small>${fmt(x.L / L, 1)}× the room${x.fabric ? ' · fabric air-prunes roots' : ''}</small></span><button class="btn sm ${fill > 0.45 && !fl && !hard() ? 'pri' : 'ghost'}" data-potup="${x.id}" ${G.money >= c ? '' : 'disabled'}>Pot up ${money(c)}</button></div>`; }).join('') || '<p class="sub">Already in the biggest pot.</p>'}
    </div>`;
  }
  function moveBlock(p, S) {
    const toW = G.outdoor ? MAIN : GW(), free = SIM.slots(toW) - toW.plants.length, cutWhy = NURSERY.canCut(G, p);
    return `<h3>Move and propagate</h3><div class="list">
      <div class="lrow"><span class="lic">${ic(G.outdoor ? 'thermo' : 'leaf')}</span><span class="ltx"><b>${G.outdoor ? 'Bring it indoors' : 'Move it outside'}</b><small>${p.mk === 'hydro' ? 'Water-culture plants are plumbed into the tent.' : free ? (G.outdoor ? 'Into a free tent site, under your lamps and climate control.' : 'Into a free garden spot. Lamp-grown plants harden off for about two weeks.') : G.outdoor ? 'Every tent site is taken.' : 'All 4 garden spots are taken.'}</small></span><button class="btn sm pri" data-act="moveplant" ${free && p.mk !== 'hydro' ? '' : 'disabled'}>Move</button></div>
      ${G.outdoor ? `<div class="lrow"><span class="lic ${p.harden ? 'good' : ''}">${ic('sun')}</span><span class="ltx"><b>Hardening off</b><small>${p.harden ? `Out by day in part shade, in at night. ${fmt(Math.min(100, (p.sunH || 0) / 3.36))}% hardened.` : (p.sunH || 0) >= 336 ? 'Fully used to the sun and open air.' : 'Not hardening: full sun day and night.'}</small></span><button class="btn sm ${p.harden ? 'pri' : 'ghost'}" data-act="harden">${p.harden ? 'On' : 'Off'}</button></div>` : ''}
      <div class="lrow"><span class="lic">${ic('scissors')}</span><span class="ltx"><b>Take a cutting</b><small>${cutWhy ? esc(cutWhy) : 'A clone of this plant goes into the nursery tray to root.'}</small></span><button class="btn sm ${cutWhy ? 'ghost' : 'pri'}" data-act="takecut" ${cutWhy ? 'disabled' : ''}>Cut</button></div>
      ${window.MROOM && MROOM.tier(MAIN) ? (() => { const kw = MROOM.canKeep(MAIN, p), r = p.sex === 'm' ? 'father' : 'mother'; return `<div class="lrow"><span class="lic">${ic('sprout')}</span><span class="ltx"><b>Keep as a ${r}</b><small>${kw ? esc(kw) : `A cutting lives on in the mother room${r === 'father' ? ' and gives pollen when you ask' : ''}.`}</small></span><button class="btn sm ${kw ? 'ghost' : 'pri'}" data-act="keepmom" ${kw ? 'disabled' : ''}>Keep</button></div>`; })() : ''}
    </div>`;
  }
  function feedView(p) {
    if (expertOnFor('feed') && p.mk) expertFeed(p); else if (p.mk && crewFeeds()) expertFeed(p, CREW.feedLv(MAIN.crew));
    const env = SIM.stageEnv(p), S = SIM.species(p.sp), f = ensureTank(p), hydro = p.mk === 'hydro';
    const [plo, phi] = S.ph[p.mk];
    return `${expertCard('feed')}${expertOnFor('feed') ? `<p class="hint">Recipe set by your feed expert for this plant and stage. Your edits last until its needs change.</p>` : crewFeeds() ? `<p class="hint">Recipe mixed by ${esc(crewName())} (${CREW.rank(MAIN.crew.sk).toLowerCase()}) for this plant and stage. Better skill brings in more of the catalogue. Your edits last until its needs change.</p>` : ''}<div class="card hint">${ic('flask')} <span>${guided() ? `Target for this stage: <b>EC ${env.ec[0]}–${env.ec[1]}</b>, <b>pH ${plo}–${phi}</b>.` : hard() ? 'No targets here. Mix it, measure it, and watch what the plant does.' : `Find the strength by watching the leaves. Pale lower leaves mean hungry; burnt, clawed tips mean too strong.${noteRange(p, 'ec') ? ` Your notes: did well at root EC ${fmt(noteRange(p, 'ec')[0], 1)}–${fmt(noteRange(p, 'ec')[1], 1)}.` : ''}`} <button class="link" data-info="stat:ec">What's EC?</button> <button class="link" data-info="stat:ph">Why pH?</button></span></div>
      <h3>Recipe</h3>
      <div class="grid2">
        <div><label class="f" for="presetsel">Load a recipe</label><select id="presetsel"><option value="">Choose…</option>${(MAIN.mixes || []).length ? `<optgroup label="Your mixes">${MAIN.mixes.map((m, i) => `<option value="my:${i}">${esc(m.name)}</option>`).join('')}</optgroup><optgroup label="Standard">` : ''}${PRESETS.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}${(MAIN.mixes || []).length ? '</optgroup>' : ''}</select></div>
        <div><label class="f" for="brandsel">Brand</label><select id="brandsel">${[...MIN_BRANDS(), ...ORG_BRANDS()].map(b => `<option ${b === presetBrand ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select></div>
      </div>
      <label class="f">Water <button class="qi" data-info="water" aria-label="Explain">${ic('info')}</button></label>
      <div class="seg" id="watersel">${Object.entries(WATER).map(([k, w]) => `<button data-water="${k}" class="${(f.water || 'ro') === k ? 'on' : ''}">${w.name}</button>`).join('')}</div>
      <h3>Tank <small>mL per litre · tap a product to learn about it</small></h3>
      <div id="tank"></div>
      <div class="row"><button class="btn ghost" style="flex:1" data-info="addnut">+ Add a product</button><button class="btn ghost" style="flex:1" data-act="savemix">${ic('star')} Save to recipe book</button></div>
      <div id="tanksum"></div>
      ${range('fph', 'Adjust pH to', 4.5, 7.8, 0.1, fmt(f.ph, 1), '', 'stat:ph')}
      <div class="actions">
        <button class="btn pri" data-act="feed">${hydro ? 'Top up reservoir' : 'Water and feed'}</button>
        <button class="btn" data-act="plain">Plain water</button>
        ${hydro ? '' : '<button class="btn" data-act="lightfeed">Light feed (no runoff)</button>'}
        ${hydro ? '<button class="btn" data-act="change">Fresh reservoir</button>' : '<button class="btn warnb" data-act="flush">Flush</button>'}
        <button class="btn ghost" data-act="mixall">Use for all plants</button>
      </div>
      <div id="feedlive"></div>`;
  }
  function tankView() {
    const p = sel(); if (!p) return;
    const f = ensureTank(p), el = $('#tank'); if (!el) return;
    el.innerHTML = mixWhy(p, f) + (f.tank.length ? `<div class="tank">${f.tank.map((t, i) => { const n = byId(NUTS(), t.id); return n ? `<div class="trow"><button class="tname" data-info="nut:${n.id}"><b>${esc(n.name)}</b><span>${esc(nutRole(n) || n.brand)}</span></button><input type="number" inputmode="decimal" min="0" max="20" step="0.1" value="${t.ml}" data-ml="${i}" aria-label="mL per litre"><em>mL/L</em><button class="x" data-rm="${i}" aria-label="Remove">×</button></div>` : ''; }).join('')}</div>` : '<p class="sub">The tank is empty, so this is plain water. Load a recipe or add products.</p>');
    tankSum();
  }
  // what the loaded recipe is for, and why the feed expert changed it
  function mixWhy(p, f) {
    const P = f.pre && PRESETS.find(x => x.id === f.pre);
    const lines = (f.why || []).map(w => `<li>${esc(w)}</li>`).join('');
    if (P) return `<div class="mixwhy"><b>${ic('flask')} ${esc(P.name)}</b><span>${esc(P.why)}</span>${lines ? `<ul>${lines}</ul>` : ''}</div>`;
    if (lines) return `<div class="mixwhy"><b>${ic('flask')} Expert's call</b><ul>${lines}</ul></div>`;
    if (f.tank.length || hard()) return '';
    const D = PRESETS.find(x => x.id === defaultPreset(p));
    return D ? `<div class="mixwhy"><b>${ic('flask')} Suggested: ${esc(D.name)}</b><span>${esc(D.why)}</span></div>` : '';
  }
  function tankSum() {
    const p = sel(), el = $('#tanksum'); if (!p || !el) return;
    const f = ensureTank(p), c = tankCalc(f.tank, f.water), env = SIM.stageEnv(p), S = SIM.species(p.sp);
    const warn = [];
    if (c.ec > env.ec[1] + 0.3) warn.push(`Too strong: EC ${fmt(c.ec, 2)} is above the ${env.ec[1]} ceiling for this stage. Expect tip burn and salt build-up.`);
    if (c.ec < env.ec[0] - 0.3 && !(p.mk === 'soil' && p.ageH < 24 * 35)) warn.push(`Too weak: EC ${fmt(c.ec, 2)} is below the ${env.ec[0]} floor. Deficiencies will show within a week or two.`);
    if (c.used.some(n => n.effect === 'pk') && p.stage !== 'flower' && p.stage !== 'fruit') warn.push('PK boosters belong in weeks 3–6 of flower. In veg the extra phosphorus locks out zinc and iron.');
    if (p.mk === 'coco' && c.mix.ca < 0.14) warn.push('Coco holds onto calcium and magnesium. Add Cal-Mag or you\'ll see rusty spots.');
    if (p.mk === 'hydro' && c.used.some(n => n.org)) warn.push('Organic inputs in hydro feed bacteria, clog air stones and drop dissolved oxygen.');
    if (c.mix.n > 0.38 && (p.stage === 'flower' || p.stage === 'fruit') && S.yield.part !== 'leaf') warn.push('Nitrogen-heavy for flower or fruit: leafy, airy buds and slow ripening.');
    if (!guided()) warn.length = 0;
    const bar = ['n', 'p', 'k', 'ca'].map(k => `<i class="${k}" style="width:${fmt(c.mix[k] * 100)}%"></i>`).join('');
    const mid = (env.ec[0] + env.ec[1]) / 2;
    el.innerHTML = `<div class="mixsum">
        <button class="mstat ${gTone(tone(c.ec, env.ec[0], env.ec[1], 0.3))}" data-info="stat:ec"><b>${fmt(c.ec, 2)}</b><span>EC</span></button>
        <button class="mstat" data-info="stat:ph"><b>${fmt(c.rawPh, 1)}</b><span>pH before adjusting</span></button>
        <div class="mstat"><b>$${fmt(c.cost, 3)}</b><span>per litre</span></div>
      </div>
      <div class="npk">${bar}</div><div class="npkl"><span class="n">N ${fmt(c.mix.n * 100)}%</span><span class="p">P ${fmt(c.mix.p * 100)}%</span><span class="k">K ${fmt(c.mix.k * 100)}%</span><span class="ca">Ca/Mg ${fmt(c.mix.ca * 100)}%</span></div>
      ${c.fx.length ? `<div class="chips">${c.fx.map(x => `<span>${esc(x)}</span>`).join('')}</div>` : ''}
      ${hard() ? (f.tank.length ? `<label class="f">Dilute the whole mix</label><div class="seg">${[[0.25, '¼'], [0.5, '½'], [0.75, '¾'], [1.25, '+25%']].map(([k, n]) => `<button data-dilute="${k}">${n}</button>`).join('')}</div>` : '') : Math.abs(c.ec - mid) > 0.15 && c.ec > 0.05 ? `<button class="btn ghost wide" data-act="scale">Scale the base nutrients to EC ${fmt(mid, 1)}</button>` : ''}
      ${warn.map(w => `<div class="step warn"><p>${esc(w)}</p></div>`).join('')}`;
  }
  function feedLive() {
    const p = sel(), el = $('#feedlive'); if (!p || !el) return;
    const r = p.rz, ec = SIM.rzEC(p), c = C();
    el.innerHTML = `<h3>Root zone now</h3><div class="list tight">${row({ icon: 'drop', title: p.mk === 'hydro' ? 'Reservoir' : 'Moisture', right: fmt(r.water / r.cap * 100) + '%', data: { info: 'stat:moisture' } })}${row({ icon: 'flask', title: 'Root EC', right: c.ec ? fmt(ec, 2) : '—', data: { info: 'stat:ec' } })}${row({ icon: 'flask', title: 'Root pH', right: c.ph ? fmt(r.ph, 1) : '≈' + fmt(Math.round(r.ph * 2) / 2, 1), data: { info: 'stat:ph' } })}</div>`;
  }

  /* ---------- career: grower level, goals, unlocks ---------- */
  // v0.77: a slow, long curve. XP comes from everything you do (harvests, deliveries, goals, friends, a little from
  // daily goals), but levels take months of game time: level 2 in the first month, level 3 around the first big
  // harvest, Pro gear (level 5) after about half a year, level 10 is a two-year goal.
  const LEVELS = [0, 300, 900, 1800, 3200, 5000, 7500, 11000, 15500, 21000, 28000];
  const LEVELS_V75 = [0, 100, 250, 500, 900, 1500, 2400, 3600, 5200, 7500, 10000];
  function xpV76(x) { // older saves keep the level they had, at the same point of it, on the new curve
    let i = 0; while (i < LEVELS_V75.length - 1 && x >= LEVELS_V75[i + 1]) i++;
    if (i >= LEVELS_V75.length - 1) return Math.round(LEVELS[i] + (x - LEVELS_V75[i]) * 1.3);
    const f = (x - LEVELS_V75[i]) / (LEVELS_V75[i + 1] - LEVELS_V75[i]); return Math.round(LEVELS[i] + f * (LEVELS[i + 1] - LEVELS[i]));
  }
  const level = () => { let l = 1; for (let i = 1; i < LEVELS.length; i++) if ((G.xp || 0) >= LEVELS[i]) l = i + 1; return l; };
  if (window.STRAINS) STRAINS.levelOf = M => { let l = 1; for (let i = 1; i < LEVELS.length; i++) if ((M.xp || 0) >= LEVELS[i]) l = i + 1; return l; };
  const harvested = f => (G.harvests || []).some(f);
  const ownsLightTier = t => G.cells.some(c => c && (SIM.lightModel(c) || {}).tier === t) || Object.keys(G.spareLights).some(id => G.spareLights[id] > 0 && (byId(EQUIPMENT.lights, id) || {}).tier === t);
  const GOALS = [
    ['first_plant', 'Plant your first seed', 'Tap + on any site and pick something to grow.', 5, 0, () => G.plants.length > 0 || G.harvests.length > 0],
    ['tune_light', 'Tune a light for its plant', 'Open a plant\'s Light tab and set the height, dimmer or day length.', 5, 0, () => G.cells.some(c => c && (c.dim !== 50 || c.height !== 170))],
    ['healthy_week', 'Keep a plant healthy for a week', 'Any plant at least 7 days old with health above 90%.', 15, 50, () => G.plants.some(p => p.ageH >= 168 && p.health >= 90)],
    ['full_tent', 'Fill every site', 'Have a plant growing in every site at once.', 15, 0, () => G.plants.length >= SIM.slots(G)],
    ['trained', 'Train a plant', 'Top, LST, prune suckers or any technique from the Train tab.', 15, 0, () => G.plants.some(p => Object.values(p.train || {}).some(v => v === true || v > 0))],
    ['climate_gear', 'Take control of the climate', 'Buy a heater, AC, humidifier or dehumidifier.', 15, 0, () => EQUIPMENT.gear.some(g => g.id in G.gear && (g.eff.heat || g.eff.ac || g.eff.hum || g.eff.dehum))],
    ['first_harvest', 'First harvest', 'Bring any crop to harvest.', 60, 100, () => G.harvests.length > 0],
    ['grade_a', 'Grade A crop', 'Harvest something at grade A or better.', 80, 150, () => harvested(h => /^A/.test(h.grade))],
    ['pepper', 'Hot stuff', 'Harvest any pepper.', 60, 100, () => harvested(h => h.cat === 'Peppers')],
    ['upgrade_light', 'Better light', 'Own a mid-range or pro light.', 20, 0, () => ownsLightTier('Mid-range') || ownsLightTier('Pro')],
    ['three_species', 'Variety grower', 'Harvest three different plants.', 120, 250, () => new Set(G.harvests.map(h => h.id || h.sp)).size >= 3],
    ['first_batch', 'Value added', 'Process a harvest into a product in the Market tab (Make).', 50, 0, () => (G.made || 0) > 0],
    ['earn_1k', 'Paying hobby', 'Earn $2,500 from sales.', 100, 0, () => G.earned >= 2500],
    ['grade_aplus5', 'Master grower', 'Five harvests at grade A+.', 250, 500, () => G.harvests.filter(h => h.grade === 'A+').length >= 5],
    ['earn_10k', 'Commercial', 'Earn $25,000 from sales.', 300, 0, () => G.earned >= 25000],
    ['cannabis', 'Full cycle', 'Grow cannabis from seed to harvest.', 120, 150, () => harvested(h => h.cat === 'Cannabis')],
    // garden goals (checked against the garden, shown while you are outside)
    ['g_plant', 'Plant out', 'Plant something in the garden.', 5, 0, () => (MAIN.garden && MAIN.garden.plants.length > 0) || MAIN.harvests.some(h => h.w === 'g'), 'g'],
    ['g_season', 'Right on time', 'Plant a crop in the garden in its season (check the planting calendar).', 15, 30, () => !!((MAIN.garden || {}).flags || {}).inseason, 'g'],
    ['g_nursery', 'From the nursery', 'Raise a seedling or a cutting in the Nursery and transplant it.', 30, 50, () => !!(MAIN.nursery && MAIN.nursery.done), 'g'],
    ['g_harden', 'Hardened off', 'Take a lamp-grown plant through hardening off in the garden.', 30, 0, () => !!((MAIN.garden || {}).flags || {}).hardened, 'g'],
    ['g_frost', 'Frost survivor', 'Keep a garden plant alive through a night below 0 °C.', 40, 0, () => !!((MAIN.garden || {}).flags || {}).frost, 'g'],
    ['g_harvest', 'From the garden', 'Harvest a crop grown outdoors.', 60, 100, () => MAIN.harvests.some(h => h.w === 'g'), 'g'],
    ['g_clone', 'True to the mother', 'Harvest a plant you grew from a cutting.', 100, 150, () => MAIN.harvests.some(h => h.clone), 'g']
  ];
  function reqLevel(kind, x) {
    if (x.tier === 'Pro') return 5; if (x.tier === 'Mid-range') return 3;
    if (kind === 't') return SPACE_LVL[x.id] || 1;
    if (kind === 'g') return x.cost >= 1000 ? 5 : x.cost >= 400 ? 3 : 1;
    return 1;
  }
  const locked = (kind, x) => (G.opt.sandbox ? 0 : reqLevel(kind, x) > level()) ? reqLevel(kind, x) : 0;
  /* ---------- daily goals (js/daily.js): three jobs a day, a chip in the top bar, a sheet with Go buttons ---------- */
  const dailyOn = () => !!(window.DAILY && MAIN && MAIN.opt && MAIN.opt.welcomed && !(MAIN.story && MAIN.story.ch === 'lab') && !(MAIN.camp && MAIN.camp.lock && !MAIN.camp.done) && !MAIN.opt.nodaily); // the story has its own goals
  function dailyTick() {
    if (MAIN && MAIN.mkt && MAIN.mkt.fresh && MAIN.mkt.fresh !== MAIN.mkt.seen && !story()) { const e = MAIN.mkt.ev.find(x => x.id === MAIN.mkt.fresh); MAIN.mkt.seen = MAIN.mkt.fresh; if (e) toast(`Market news: ${e.txt}. ${e.mul > 1 ? '▲' : '▼'} ${Math.round(Math.abs(e.mul - 1) * 100)}% from tomorrow.`, e.mul > 1 ? 'good' : 'warn'); }
    if (!dailyOn()) return; const got = DAILY.check(MAIN); if (!got) return;
    for (const g of got) {
      MAIN.money += g.cash; MAIN.earned = (MAIN.earned || 0) + 0;
      if (g.bonus) { SIM.log(MAIN, `All of today's goals done. Bonus ${money(g.cash)}${g.streak > 1 ? `, ${g.streak}-day streak` : ''}.`, 'good'); queueFx(() => celebrate({ kind: 'daily', title: g.streak > 1 ? `${g.streak} full days in a row` : 'Day complete', sub: `+${money(g.cash)}${g.xp ? ` · +${g.xp} XP` : ''}. New goals at 06:00.${g.streak < 6 ? ' Keep the streak for a bigger bonus.' : ''}`, btn: 'Collect' })); gainXP(g.xp); }
      else { const rw = g.cash ? ` +${money(g.cash)}` : ''; SIM.log(MAIN, `Daily goal: ${g.t}.${rw}`, 'good'); toast(`Daily goal done: ${g.t}.${rw}`, 'good'); gainXP(g.xp); buzz(15); }
    }
    save(); dailyChip();
  }
  function dailyChip() {
    const el = $('#daychip'); if (!el) return; const d = dailyOn() ? DAILY.today(MAIN) : null;
    if (!d || !d.list.length) { if (!el.hidden) el.hidden = true; return; }
    const n = d.list.filter(g => g.done).length, N = d.list.length, a = n / N, C = 2 * Math.PI * 9;
    const h = `<svg viewBox="0 0 24 24" class="dring"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9" class="on" stroke-dasharray="${(a * C).toFixed(1)} ${C.toFixed(1)}"/></svg><span><small>Today</small><b>${n}/${N}</b></span>`;
    if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; el.classList.toggle('all', d.all); }
    el.hidden = false;
  }
  function dailySheet() {
    openSheet(Object.assign(() => {
      const d = DAILY.today(MAIN); if (!d) return `${sheetHead('star', 'Today')}<p class="sub">Plant something first: goals follow what you are growing.</p>`;
      const st = MAIN.dstreak || { n: 0 }, mul = 1 + Math.min(0.5, st.n * 0.1), left = 24 - (((MAIN.hour - 6) % 24) + 24) % 24;
      const rows = d.list.map(g => { const x = DAILY.byK(g.k) || {}, pv = Math.min(g.n, DAILY.prog(MAIN, g)), f = g.done ? 1 : pv / g.n;
        return `<div class="dgoal ${g.done ? 'done' : ''}"><span class="lic">${ic(g.done ? 'check' : x.icon || 'star')}</span><span class="ltx"><b>${esc(g.t)}</b><small>${g.done ? 'Done' : g.n > 1 ? (x.money ? `${money(pv)} of ${money(g.n)}` : `${Math.floor(pv)} of ${g.n}`) : 'Not yet'}${g.cash ? ` · +${money(g.cash)}` : ''}${g.xp ? ` · +${g.xp} XP` : ''}</small><i class="dbar"><u style="width:${(f * 100).toFixed(0)}%"></u></i></span>${g.done ? '' : `<span class="dact"><button class="btn sm pri" data-dgo="${g.k}">Go</button>${d.swaps > 0 ? `<button class="btn sm ghost" data-dswap="${g.k}" title="Swap for another goal (once a day)">Swap</button>` : ''}</span>`}</div>`; }).join('');
      return `${sheetHead('star', 'Today', `New goals in ${left} h · at 06:00`)}<div class="dlist">${rows}</div>
        <div class="dbonus ${d.all ? 'done' : ''}"><b>${d.all ? 'Bonus collected' : 'Finish all three'}</b><span>${d.all ? 'Come back after 06:00 for new goals.' : `+${money(5 + Math.min(5, st.n))} · +3 XP`}</span><small>Streak ${st.n} day${st.n === 1 ? '' : 's'}${st.best > st.n ? ` · best ${st.best}` : ''} · each full day in a row adds $1, up to $10. Harvests and deliveries are where the money is.</small></div>`;
    }, { live: true }));
  }
  function dailyGo(k) {
    const x = DAILY.byK(k); if (!x) return; closeSheet();
    const find = f => { for (const [ak, W] of [['tent', MAIN], ['garden', MAIN.garden ? GW() : null]]) { if (!W) continue; const p = W.plants.find(q => q.health > 0 && f(W, q)); if (p) return [ak, p]; } return null; };
    if (x.go === 'store' || x.go === 'orders' || x.go === 'make') { tab = 'proc'; procTab = x.go; drawer = true; plantingSlot = null; view(); return; }
    if (x.go === 'nurs' || x.go === 'garden') { goArea(x.go, null); return; }
    if (x.go === 'harvest') { const f = find((W, p) => { const h = SIM.harvestInfo(W, p); return h.can && !h.dead && !h.male; }); if (f) { goArea(f[0], f[1].id, 'harvest'); return; } }
    if (x.go === 'train') { const f = find((W, p) => Object.keys(SIM.TRAIN).some(a => (k === 'pollinate') === (a === 'pollinate') && SIM.TRAIN[a].ok(p, W))); if (f) { goArea(f[0], f[1].id, 'care'); ptab = 'train'; view(); return; } }
    if (x.go === 'plant') { goArea('tent', null); const n = SIM.slots(MAIN), free = [...Array(n).keys()].find(i => !MAIN.plants.some(q => q.slot === i)); if (free != null) { focus = free; MAIN.sel = null; view(); } return; }
    if (k === 'inspect') { const f = find(() => true); if (f) { goArea(f[0], f[1].id, 'care'); setTimeout(() => { const W = f[0] === 'garden' ? GW() : MAIN, p = W.plants.find(q => q.id === f[1].id); if (p) openInspect(p); }, 250); return; } }
    if (k === 'water') { const f = find((W, p) => p.mk !== 'hydro' && p.rz && p.rz.water / p.rz.cap < 0.7) || find((W, p) => p.mk !== 'hydro'); if (f) { goArea(f[0], f[1].id, 'water'); return; } }
    goArea('tent', null);
  }
  function checkGoals() {
    MAIN.goals = MAIN.goals || {};
    const g0 = G; G = MAIN; // tent goals read the tent, never the garden
    try { for (const [id, t, , xp, cash, test] of GOALS) {
      if (G.goals[id] || id === 'healthy_week' && hard()) continue; // Hardcore: a health goal would tell you the plant is fine
      let ok = false; try { ok = test(); } catch (e) { }
      if (!ok) continue;
      const before = level();
      G.goals[id] = day(G.hour); gainXP(xp, true); if (cash) { G.money += cash; G.earned += 0; }
      G.log.unshift({ h: G.hour, text: `Goal: ${t}. +${xp} XP${cash ? `, +${money(cash)} bonus` : ''}.`, level: 'good' });
      toast(`Goal complete: ${t}. +${xp} XP${cash ? ` +${money(cash)}` : ''}`, 'good');
      if (level() > before) G.log.unshift({ h: G.hour, text: `Grower level ${level()}! ${levelSub(level())}`, level: 'good' });
    }
    if (window.ORDERS) for (const b of ORDERS.badges(MAIN)) { G.log.unshift({ h: G.hour, text: `Badge earned: ${b[1]}. ${b[2]}.`, level: 'good' }); queueFx(() => celebrate({ kind: 'badge', title: b[1], sub: b[2] })); }
    } finally { G = g0; }
  }
  /* ---------- rewards: XP pop-ups, level-ups, badges, harvest reveals, daily bonus ---------- */
  const buzz = p => { try { if (!(MAIN.opt || {}).nohaptic && navigator.vibrate) navigator.vibrate(p); } catch (e) { } };
  function pop(text, cls) {
    const d = document.createElement('div'); d.className = 'xpop ' + (cls || ''); d.textContent = text; document.body.appendChild(d);
    setTimeout(() => d.remove(), 1500);
  }
  function gainXP(n, quiet) {
    if (!n) return; const g0 = G; G = MAIN; const before = level(); MAIN.xp = (MAIN.xp || 0) + n; const after = level(); G = g0;
    pop(`+${n} XP`, 'xp');
    if (after > before) queueFx(() => celebrate({ kind: 'level', title: `Level ${after}`, sub: levelSub(after), extra: (spaceAt(after) ? `<button class="btn ghost wide" data-celok="1" data-info="item:t:${spaceAt(after).id}">${ic('box')} See the ${spaceAt(after).slots}-site space</button>` : '') + (window.STRAINS && STRAINS.on(MAIN) ? `<button class="btn ghost wide" data-celok="1" data-seedbook="1">${ic('dna')} See your seeds</button>` : '') }));
  }
  const LEVEL_UNLOCK = { 2: 'Raised garden beds and more shop gear unlocked.', 3: 'Mid-range lights, fans and climate gear unlocked.', 4: 'In-ground garden plots unlocked.', 5: 'Pro gear unlocked: top lights, controllers and processing machines.' };
  /* indoor space grows with your level: one bigger space unlocks at each step, up to 24 sites */
  const SPACE_LVL = { t150: 2, t240: 3, r2x4: 4, r300: 5, r460: 6, r16: 8, wh24: 10 };
  const spaceAt = L => EQUIPMENT.tents.find(t => SPACE_LVL[t.id] === L);
  function nextSpace() { const cur = SIM.tent(G); return EQUIPMENT.tents.filter(t => t.slots > cur.slots && !G.ownedTents.includes(t.id)).sort((a, b) => (SPACE_LVL[a.id] || 1) - (SPACE_LVL[b.id] || 1) || a.slots - b.slots)[0] || null; }
  function seedsAt(L) { // the headline of a level: the strains it opens, the ones with a story first
    if (!window.STRAINS || !STRAINS.on(MAIN)) return ''; const N = STRAINS.newAt(L).filter(S => !((MAIN.strains.got || {})[S.id])); if (!N.length) return '';
    const T = N.filter(S => S.brings && S.brings.tease), top = [T.find(S => S.category === 'Cannabis'), T.find(S => S.category === 'Peppers'), N.find(S => !/Cannabis|Peppers/.test(S.category))].filter(Boolean);
    return `${N.length} new seeds, with ${top.map(shortName).join(', ')}. `;
  }
  function levelSub(L) { const sp = spaceAt(L), t = seedsAt(L) + (LEVEL_UNLOCK[L] || 'New gear unlocked in the shop.'); return sp ? `${t} Bigger indoor space unlocked: ${sp.name.split(' (')[0]}, ${sp.slots} sites.` : t; }
  const fxQ = []; let fxOn = false;
  function queueFx(fn) { if (window.COOP && COOP.guest()) return; fxQ.push(fn); if (!fxOn) nextFx(); }
  function nextFx() { const fn = fxQ.shift(); if (!fn) { fxOn = false; return; } fxOn = true; fn(); }
  function celebrate(o) {
    if (window.COOP && COOP.guest()) return;
    if (window.__noCel) { setTimeout(nextFx, 0); return; } // automated tests
    if (story() && o.kind !== 'badge') { toast(`${o.title}. ${String(o.sub || '').replace(/<[^>]+>/g, '')}`, 'good'); setTimeout(nextFx, 800); return; } // the tutorial coach owns the screen
    if (o.kind === 'badge') { // badges slide in without blocking play
      const b = document.createElement('div'); b.className = 'bdgtoast'; b.innerHTML = `${ic('star')}<span><small>Badge earned</small><b>${esc(o.title)}</b></span>`; document.body.appendChild(b);
      buzz([20, 30, 20]); snd('plant'); setTimeout(() => b.classList.add('off'), 3200); setTimeout(() => b.remove(), 3700); setTimeout(nextFx, 600); return;
    }
    let el = $('#celebrate'); if (!el) { el = document.createElement('div'); el.id = 'celebrate'; document.body.appendChild(el); }
    const conf = Array.from({ length: o.kind === 'level' ? 36 : 18 }, (_, i) => `<i style="--x:${(Math.random() * 2 - 1).toFixed(2)};--d:${(0.6 + Math.random() * 0.9).toFixed(2)}s;--h:${Math.floor(Math.random() * 360)};left:${(10 + Math.random() * 80).toFixed(1)}%"></i>`).join('');
    const icon = o.kind === 'level' ? 'star' : o.kind === 'badge' ? 'heart' : o.kind === 'daily' ? 'clock' : 'leaf';
    el.className = 'cel ' + o.kind;
    el.innerHTML = `<div class="confetti">${conf}</div><div class="celcard"><div class="celic">${o.grade ? `<span class="grade g${o.grade.replace('+', 'p')}">${o.grade}</span>` : ic(icon, 'huge')}</div><small>${{ level: 'Level up', badge: 'Badge earned', harvest: 'Harvest', daily: 'Daily bonus', order: 'Order delivered' }[o.kind] || ''}</small><h2>${esc(o.title)}</h2><p>${o.sub || ''}</p>${o.extra || ''}<button class="btn pri wide" data-celok="1">${o.btn || 'Nice'}</button></div>`;
    el.hidden = false; requestAnimationFrame(() => el.classList.add('on'));
    buzz(o.kind === 'level' ? [30, 50, 30, 50, 80] : [25, 40, 40]); snd(o.kind === 'level' || o.kind === 'order' ? 'harvest' : 'plant');
    clearTimeout(el._t); el._t = setTimeout(closeCel, o.kind === 'level' || o.kind === 'daily' ? 7000 : 4200);
  }
  function closeCel() { const el = $('#celebrate'); if (!el || el.hidden) return; clearTimeout(el._t); el.classList.remove('on'); setTimeout(() => { el.hidden = true; nextFx(); }, 220); }
  document.addEventListener('click', e => { if (e.target.closest('[data-celok]') || (e.target.id === 'celebrate')) closeCel(); });
  // v0.77: harvests are the main source of XP, scaled by grade and by how long the crop took (a re-pick counts the days since the last pick)
  function harvestXP(r) { const gk = { 'A+': 1, A: 0.85, B: 0.65, C: 0.45, D: 0.3 }[r.grade] || 0.3, d = Math.max(3, Math.min(200, r.days || 30)); return Math.round(gk * (8 + 1.25 * d)); }
  function revealHarvest(S, r) {
    const xp = harvestXP(r), store = r.stored != null ? r.stored : window.PROC && !MAIN.opt.autosell;
    const fill = window.ORDERS ? (MAIN.orders || []).filter(o => o.sp === S.id && ORDERS.canDeliver(MAIN, o)) : [];
    queueFx(() => celebrate({ kind: 'harvest', grade: r.grade, title: `${fmt(r.grams, r.grams < 10 ? 2 : 0)} ${S.yield.unit} of ${shortName(S)}`, sub: `${store ? 'In your store, worth about' : 'Sold for'} ${money(r.value)} · +${xp} XP${r.seeds ? ` · ${r.seeds.n} seeds saved` : ''}`, extra: fill.length ? `<p class="celord">${ic('box')} This fills an order from ${esc(fill[0].buyer)} for ${money(fill[0].pay)}.</p><button class="btn wide" data-celok="1" data-goorders="1">Deliver it in Market</button>` : '' }));
    gainXP(xp); if (window.STRAINS) openedToast(STRAINS.family(MAIN), 'You grew the parents, and 3 free seeds came with it.');
  }
  const goalOK = g => !(g[0] === 'healthy_week' && hard());
  function nextGoal() { const gs = MAIN.goals = MAIN.goals || {}; const out = !!G.outdoor; return GOALS.find(g => goalOK(g) && !gs[g[0]] && (g[6] === 'g') === out) || GOALS.find(g => goalOK(g) && !gs[g[0]]); }
  function careerCard(full) {
    const L = level(), lo = LEVELS[L - 1] || 0, hi = LEVELS[L] || lo + 1, xp = G.xp || 0, pct = Math.min(100, (xp - lo) / (hi - lo) * 100);
    const done = GOALS.filter(g => (G.goals || {})[g[0]]).length;
    const todo = GOALS.filter(g => goalOK(g) && !(G.goals || {})[g[0]]);
    return `${MAIN.story && MAIN.story.ch === 'own' ? `<button class="btn wide storyb" data-act="campsheet">${ic('star')} Story & grow nights</button>` : ''}<div class="career"><div class="lvl"><b>${L}</b><span>level</span></div><div class="ltx"><b>Grower level ${L}</b><div class="xpbar"><i style="width:${pct}%"></i></div><small>${xp} / ${hi} XP · ${done} of ${GOALS.length} goals${L < 3 ? ' · mid-range gear at level 3' : L < 5 ? ' · pro gear at level 5' : ''}</small></div></div>
      ${full ? `<div class="list tight">${todo.slice(0, 4).map(g => row({ icon: 'star', title: esc(g[1]), sub: esc(g[2]), right: `<span class="xpv">+${g[3]} XP</span>${g[4] ? ` · <span class="cash">${money(g[4])}</span>` : ''}` })).join('')}${done ? row({ icon: 'check', tone: 'good', title: `${done} goal${done > 1 ? 's' : ''} complete`, sub: GOALS.filter(g => G.goals[g[0]]).map(g => g[1]).join(' · ') }) : ''}</div>` : ''}`;
  }

  /* ---------- Guided vs Grower mode ---------- */
  const guided = () => (G.opt.mode || 'guided') === 'guided';
  // v1.51: Story and Free play. Hardcore is Free play only: readings and what you can see, never a diagnosis.
  const isStory = M => !!M && (M.play ? M.play === 'story' : !!M.story);
  const hard = () => !!(MAIN && MAIN.opt && MAIN.opt.mode === 'grower' && !isStory(MAIN));
  const autoP = () => !!G.opt.autopause && !hard();
  const diag = (W, p) => hard() ? [] : SIM.diagnose(W, p); // everything that names a problem goes through here
  if (window.MODES) MODES.hard = hard;
  function setMode(m) { // switching a running Free play game
    MAIN.opt.mode = m; if (G !== MAIN && G.opt) G.opt.mode = m; earlySeen.clear(); hardInit(); knownAlerts = new Set(alertsNow().map(a => a[0])); areaKnown = null; save(); view();
  }
  function hardInit() { // the light and feed experts would do the thinking for you, so they leave in Hardcore and their fee comes back
    if (!hard()) return; if (MAIN.opt.diff === 'relaxed') MAIN.opt.diff = 'real';
    const X = MAIN.experts; if (!X) return; const n = (X.light ? 1 : 0) + (X.feed ? 1 : 0); delete MAIN.experts;
    if (n) { MAIN.money += n * EXPERT_FEE; SIM.log(MAIN, `Hardcore: your hired expert${n > 1 ? 's have' : ' has'} moved on and refunded ${money(n * EXPERT_FEE)}.`); }
  }
  const wasWet = p => guided() && !story() && p.mk !== 'hydro' && p.mk !== 'coco' && p.rz.water / p.rz.cap > 0.7 ? ` It was still ${fmt(p.rz.water / p.rz.cap * 100)}% wet: let it dry to about 35% first, or the roots run short of air.` : ''; // Guided catches a watering that came too soon
  const drySpeed = p => { const m = trendOf(G, p).moist || []; if (m.length < 5) return 0; const a = m.slice(-7), d = a[0] - a[a.length - 1]; return d > 0 && a.every((v, i) => !i || v <= a[i - 1] + 0.5) ? d / 100 / (a.length - 1) : 0; }; // share of the pot lost per hour
  const growDay = p => { const t = p.tl || []; if (t.length < 2) return null; const a = t[Math.max(0, t.length - 4)], b = t[t.length - 1]; return b[0] > a[0] ? (b[1] - a[1]) / (b[0] - a[0]) : null; }; // cm a day over the last 3 days
  const NOTE_KEYS = { temp: [' °C', 1], rh: ['%', 0], vpd: [' kPa', 2], ppfd: [' PPFD', 0], ec: [' EC', 1], ph: [' pH', 1], dli: [' DLI', 0] };
  const STRESS_NOTE = { heat: ['temp', 'Heat stress'], cold: ['temp', 'Cold stress'], light: ['ppfd', 'Leaves bleached by light'], salt: ['ec', 'Burnt, clawed leaf tips'], deficiency: ['ph', 'Yellowing or spotted leaves'], drought: ['vpd', 'Wilting'], mildew: ['rh', 'White mildew spots'], overwater: ['rh', 'Drooping, overwatered'], rootrot: ['temp', 'Brown, slimy roots'], hypoxia: ['temp', 'Roots short of oxygen'], uv: ['ppfd', 'UV-burnt tips'] };
  function noteVal(p, k) {
    const R = G.room, c = C();
    if (k === 'temp') return R.t; if (k === 'rh') return R.rh; if (k === 'vpd') return p.vpd;
    if (k === 'ppfd') return p.lit ? p.ppfd : null; if (k === 'dli') return G.hour % 24 === 0 ? p.dli : null;
    if (k === 'ec') return c.ec ? SIM.rzEC(p) : null; if (k === 'ph') return p.rz.ph;
  }
  /* every few hours each plant teaches you something: conditions it thrived in, or the symptom it showed */
  function observe() {
    G.notes = G.notes || {};
    if (hard()) { for (const p of G.plants) { if (p.health <= 0) continue; const nb = G.notes[p.sp] = G.notes[p.sp] || { st: {}, ev: [] }, run = nb.run = nb.run || {}, st = run[p.stage] = run[p.stage] || {}; for (const k in NOTE_KEYS) { const v = noteVal(p, k); if (v == null || !isFinite(v)) continue; const r = st[k]; st[k] = r ? [Math.min(r[0], v), Math.max(r[1], v)] : [v, v]; } } return; } // Hardcore: what you ran, never whether it was right
    for (const p of G.plants) {
      if (p.health <= 0) continue;
      const nb = G.notes[p.sp] = G.notes[p.sp] || { st: {}, ev: [] };
      const st = nb.st[p.stage] = nb.st[p.stage] || {};
      const keys = Object.keys(p.stress || {});
      if (!keys.length && p.health >= 85) {
        for (const k in NOTE_KEYS) { const v = noteVal(p, k); if (v == null || !isFinite(v)) continue; const r = st[k]; st[k] = r ? [Math.min(r[0], v), Math.max(r[1], v)] : [v, v]; }
      }
      for (const k of keys) {
        const m = STRESS_NOTE[k]; if (!m) continue;
        const v = noteVal(p, m[0]); const txt = `${stName(p)}: ${m[1].toLowerCase()} at ${v == null ? '?' : fmt(v, NOTE_KEYS[m[0]][1]) + NOTE_KEYS[m[0]][0]}`;
        if (!nb.ev.some(e => e.t === txt)) { nb.ev.unshift({ t: txt, d: day(G.hour) }); nb.ev.length = Math.min(nb.ev.length, 14); }
      }
    }
  }
  // Hardcore: what you saw when you looked, written down next to the readings at that moment
  function noteSeen(p, txt) {
    const nb = ((G.notes = G.notes || {})[p.sp] = G.notes[p.sp] || { st: {}, ev: [] }), L = nb.seen = nb.seen || [], d = day(G.hour);
    if (L.some(e => e.t === txt && d - e.d < 3)) return;
    const c = C(); L.unshift({ t: txt, d, s: stName(p), r: `${fmt(G.room.t, 1)} °C · ${fmt(G.room.rh)}% · VPD ${fmt(p.vpd, 2)} · ${p.lit ? fmt(p.ppfd) + ' PPFD' : 'dark'} · soil ${fmt(p.rz.water / p.rz.cap * 100)}%${c.ec ? ` · EC ${fmt(SIM.rzEC(p), 1)}` : ''} · pH ${c.ph ? fmt(p.rz.ph, 1) : '≈' + fmt(Math.round(p.rz.ph * 2) / 2, 1)}` }); L.length = Math.min(L.length, 20);
  }
  const noteRange = (p, k) => { if (hard()) return null; const nb = (G.notes || {})[p.sp]; const r = nb && nb.st[p.stage] && nb.st[p.stage][k]; return r && r[1] - r[0] >= 0 ? r : null; };
  /* the "ideal" line under a reading: real numbers in Guided, your own notes in Grower */
  function idealTxt(p, k, guidedTxt) {
    if (guided()) return guidedTxt;
    if (hard()) return '';
    const r = noteRange(p, k), d = NOTE_KEYS[k];
    return r ? `your notes: did well at ${fmt(r[0], d[1])}–${fmt(r[1], d[1])}${d[0]}` : 'not learned yet: watch how it responds';
  }
  const gTone = t => guided() ? t : '';
  function vague(text) {
    if (guided()) return text;
    const out = String(text).split(/(?<=[.!?])\s+/).filter(x => !/(target|limit|minimum|maximum|ideal|toleran|tolerat|optimum|best at|aim for|sweet spot|\bkeep (it|rh|temp))/i.test(x) && !/\d+\s*[–-]\s*\d+/.test(x));
    return out.join(' ');
  }

  /* ----- light (one light per pot) ----- */
  function lightView(p) {
    const r = lightRec(p), c = r.c, T = SIM.tent(G);
    const spares = Object.entries(G.spareLights).filter(([, n]) => n > 0);
    if (!c) return `<div class="step bad"><b>No light over this pot</b><p>Every site has its own fixture. This one is empty, so the plant is in the dark.</p></div>
      ${spares.length ? `<label class="f" for="lightsel">Hang a spare</label><select id="lightsel"><option value="">Choose…</option>${spares.map(([id, n]) => `<option value="${id}">${esc(byId(EQUIPMENT.lights, id).name)} (${n} spare)</option>`).join('')}</select>` : ''}
      <div class="actions"><button class="btn pri wide" data-act="shoplights">Shop for a light</button></div>`;
    const opts = [c.id, ...spares.map(x => x[0]).filter(id => id !== c.id)];
    return `<div id="lightlive"></div>
      <h3>Fixture over site ${p.slot + 1}</h3>
      <div class="list tight">${row({ icon: 'sun', title: esc(r.L.name), sub: `${r.L.watts} W · ${r.L.eff} µmol/J · up to ≈${fmt(ppfdIn(r.L))} PPFD at 45 cm`, data: { info: 'item:l:' + c.id } })}</div>
      ${opts.length > 1 ? `<label class="f" for="lightsel">Swap with a spare</label><select id="lightsel">${opts.map(id => `<option value="${id}" ${id === c.id ? 'selected' : ''}>${esc(byId(EQUIPMENT.lights, id).name)}${id === c.id ? ' (hung)' : ''}</option>`).join('')}</select>` : ''}
      ${range('dim', 'Dimmer', 10, 100, 5, c.dim, '%', 'stat:ppfd')}
      ${range('lh', 'Hanging height from the floor', 40, T.h, 1, Math.min(c.height, T.h), ' cm', 'stat:dist')}
      <label class="f">Day length <button class="qi" data-info="photoperiod" aria-label="Explain">${ic('info')}</button></label>
      <div class="seg" id="photo">${[24, 20, 18, 16, 14, 13, 12, 11].map(h => `<button data-ph="${h}" class="${c.hours === h ? 'on' : ''}">${h}/${24 - h}${guided() && h === r.hours ? ' ★' : ''}</button>`).join('')}</div>
      ${expertCard('light')}${hard() ? '' : hired('light') || story() ? `<div class="actions"><button class="btn ${story() ? 'pri ' : ''}wide" data-act="lightrec">Apply recommended settings</button></div>` : guided() ? '<p class="hint">Setting it yourself is free. The expert does it for you, for good.</p>' : `<p class="hint">No recommendations. Try settings, watch the plant, and your notebook fills in.</p>`}
      <div class="list tight">${row({ icon: 'cart', title: 'Compare other lights for this pot', sub: 'each site can have a different fixture', data: { act: 'shoplights' } })}</div>`;
  }
  function lightLive() {
    const p = sel(), el = $('#lightlive'); if (!p || !el) return;
    const r = lightRec(p), c = r.c; if (!c) return;
    const S = SIM.species(p.sp), dliNow = r.nowPPFD * c.hours * 0.0036, top = SIM.potH(p) + p.height, dist = Math.max(2, c.height - 10 - top);
    const t1 = gTone(tone(r.nowPPFD, r.ppfd[0], r.ppfd[1], 80)), t2 = gTone(tone(dliNow, r.dli[0], r.dli[1], 4));
    el.innerHTML = `${guided() ? `<div class="step info"><b>${esc(shortName(S))}, ${stName(p).toLowerCase()}: what it wants</b><p>${fmt(r.ppfd[0])}–${fmt(r.ppfd[1])} PPFD at the tops (DLI ${fmt(r.dli[0])}–${fmt(r.dli[1])}) on ${r.hours}/${24 - r.hours}. ${esc(r.why)}</p></div>` : ''}
      ${guided() && !r.canReach ? `<div class="step warn"><b>This light is too weak for it</b><p>Even at full power and a safe height it gives about ${fmt(SIM.ppfdAt(SIM.cellPPFD45(G, c, 100), r.recDist))} PPFD. Roughly ${r.needW} W of efficient LED over this pot would do it.</p></div>` : ''}
      <div class="list">
        ${row({ icon: 'sun', title: 'Light at the tops', sub: SIM.cellOn(G, p.slot) ? idealTxt(p, 'ppfd', `ideal ${r.ppfd[0]}–${r.ppfd[1]}`) : 'light is off now: this is what it gives when on', right: '≈' + fmt(r.nowPPFD) + ' PPFD', rtone: t1, tone: t1, data: { info: 'stat:ppfd' } })}
        ${row({ icon: 'clock', title: 'Daily light (DLI)', sub: idealTxt(p, 'dli', `ideal ${fmt(r.dli[0])}–${fmt(r.dli[1])} mol/m²/day`), right: fmt(dliNow, 1), rtone: t2, tone: t2, data: { info: 'stat:dli' } })}
        ${row({ icon: 'ruler', title: 'Light to the tops', sub: guided() ? `about ${r.recDist} cm suits this fixture` : `${fmt(p.height)} cm tall`, right: fmt(dist) + ' cm', rtone: gTone(dist < 15 ? 'bad' : dist < 25 ? 'warn' : ''), data: { info: 'stat:dist' } })}
        ${row({ icon: 'bolt', title: 'Power', sub: `${c.hours} h a day`, right: `${fmt(r.L.watts * c.dim / 100)} W · ${money(r.L.watts * c.dim / 100 * c.hours * 30 / 1000 * 0.15)}/mo`, data: { info: 'stat:watts' } })}
      </div>`;
  }

  function trainView(p) {
    const S = SIM.species(p.sp), cp = p.prune == null ? 1 : p.prune;
    const tlist = (S.training || []).filter(k => SIM.TRAIN[k]);
    const status = k => {
      const T = SIM.TRAIN[k], t = p.train, c = C();
      const done = (k === 'top' && t.topped && !t.mainline) || (k === 'fim' && t.fim) || (k === 'mainline' && t.mainline) || (k === 'lst' && t.lst) || (k === 'scrog' && t.scrog) || (k === 'lollipop' && t.lollipop) || (k === 'stake' && t.staked);
      if (T.ok(p, G)) return [k === 'top' && t.topped ? `Topped ×${t.topped}` : 'Ready', 'good'];
      if (done) return ['Done', 'info'];
      const K = SIM.tkit(G);
      if (k === 'scrog' && !c.net && !K.sup.trellis) return ['Needs a net', 'warn'];
      if (k === 'supercrop' && !c.ties && !Object.keys(K.tie).length) return ['Needs ties', 'warn'];
      if (k === 'stake' && !c.stake && !Object.keys(K.sup).length) return ['Needs stakes', 'warn'];
      if (k === 'trellis' && !c.net && !K.sup.trellis && !K.sup.frame && !K.tie.clips) return ['Needs a trellis', 'warn'];
      if (SIM.handShaped(p) && ['top', 'fim', 'mainline', 'lst', 'scrog', 'supercrop', 'pinch'].includes(k)) return ['Shaped by hand', 'info'];
      return ['Not now', ''];
    };
    const done = []; const tr = p.train;
    if (tr.trellis) done.push('On a trellis');
    if (tr.topped) done.push(tr.mainline ? 'Mainlined: 8 colas' : `Topped ×${tr.topped}`); if (tr.fim) done.push('FIM'); if (tr.lst) done.push('LST'); if (tr.byHand) done.push('Shaped by hand'); if (tr.supercrop) done.push('Supercropped'); if (tr.scrog) done.push('SCROG'); if (tr.lollipop) done.push('Lollipopped'); if (tr.staked || C().stake) done.push('Supported');
    const hw = SIM.handKind(p) && window.PLANT3D && PLANT3D.ok ? handWhy(p) || [] : null;
    return `${hw ? `<h3>Trim and train by hand</h3><button class="btn pri wide" data-hand="start">${ic('scissors')} Cut and bend it yourself</button><p class="sub">${hw[0] ? esc(`${hw[0]} ${hw[1]}`) : 'Top, pinch, prune, pick leaves and bend stems on the plant itself.'}</p>` : ''}
      ${S.lifecycle !== 'micro' ? `<h3>Pruning level <button class="qi" data-info="prune:${cp}" aria-label="Explain">${ic('info')}</button></h3>
      <div class="seg" id="prune">${SIM.PRUNE.map((n, i) => `<button data-prune="${i}" class="${cp === i ? 'on' : ''}">${n}</button>`).join('')}</div>
      <p class="sub">${esc(GD.prune[cp])}</p>` : ''}
      ${done.length ? `<h3>Done so far</h3><div class="chips">${done.map(x => `<span>${x}</span>`).join('')}</div>` : ''}
      ${tlist.length ? `<h3>Techniques <small>tap to learn, then do it</small></h3><div class="list">${tlist.map(k => { const [st, t] = status(k), tl = SIM.toolFor(G, p, k); return row({ icon: ['top', 'fim', 'mainline', 'defoliate', 'lollipop', 'sucker', 'pinch', 'deflower', 'runners'].includes(k) ? 'scissors' : k === 'pollinate' ? 'star' : 'leaf', title: esc(SIM.TRAIN[k].label), sub: esc(GD.train[k] ? GD.train[k].effect.split('.')[0] + '.' : '') + (tl ? ` <em class="wtag">${esc(tl.name)}</em>` : ''), right: pill(st, t), data: { info: 'train:' + k } }); }).join('')}</div>${kitView(p, tlist)}` : '<p class="sub">This plant needs no training.</p>'}`;
  }

  function harvestLive() {
    const p = sel(), el = $('#harvest'); if (!p || !el) return;
    const S = SIM.species(p.sp), h = SIM.harvestInfo(G, p), c = C();
    let extra = '';
    if (h.trich) extra = c.loupe ? `<div class="trich"><i style="width:${h.trich.clear * 100}%"></i><i style="width:${h.trich.cloudy * 100}%"></i><i style="width:${h.trich.amber * 100}%"></i></div><div class="trl"><span>clear ${fmt(h.trich.clear * 100)}%</span><span>cloudy ${fmt(h.trich.cloudy * 100)}%</span><span>amber ${fmt(h.trich.amber * 100)}%</span></div>${hard() ? '' : '<button class="link" data-info="stat:trich">How to read trichomes</button>'}` : '<p class="sub">Buy a jeweller\'s loupe to read trichomes.</p>';
    if (h.ripe != null) extra = `<div class="sub">${fmt(Math.min(1, h.ripe) * 100)}% of fruit ripe${p.ber > 0.05 ? ` · ${fmt(p.ber * 100)}% ${hard() ? 'with a black, sunken end' : 'blossom-end rot'}` : ''}.</div>`;
    if (h.size != null) extra = `<div class="sub">At ${fmt(Math.min(1.5, h.size) * 100)}% of market size.</div>`;
    const gr = h.grams || 0, HC = hard();
    if (h.male) { el.innerHTML = `${breedBlock(p, S)}<button class="btn ghost wide" data-act="harvest">${ic('leaf')} Pull the male</button><p class="sub">Males give pollen, not buds. Collect what you need, then pull it to free the site.</p>`; return; }
    // v0.81: leaf crops choose pick (plant grows on) or cut back (stems regrow from low down); every crop chooses keep or sell
    const pk = h.leafy && hvMode === 'pick' && h.pick && h.pick.can, hg = pk ? h.pick.grams : gr;
    const hq = h.q != null ? h.q : 0.7, val = hg * S.yield.price * (0.4 + 0.9 * hq), store = !!window.PROC;
    const ord = store && window.ORDERS ? (MAIN.orders || []).filter(o => o.sp === S.id) : [];
    const ordTx = ord.length ? `<p class="sub hvord">${ic('box')} ${esc(ord[0].buyer)} wants ${fmt(ord[0].grams)} ${esc(ord[0].unit || S.yield.unit)} for ${money(ord[0].pay)}. Keep this harvest to fill it.</p>` : '';
    const modeSeg = h.leafy && h.can ? `<div class="seg hvseg"><button class="${pk ? '' : 'on'}" data-hvmode="cut">${esc(h.label)}</button><button class="${pk ? 'on' : ''}" data-hvmode="pick" ${h.pick && h.pick.can ? '' : 'disabled'}>${esc(h.pickLabel)}</button></div><p class="sub">${pk ? HV_NOTE.pick[h.ck] : HV_NOTE.cut[h.ck]}</p>` : '';
    const sellFirst = !!MAIN.opt.autosell && !ord.length, md = h.leafy ? (pk ? 'pick' : 'cut') : '';
    const btns = !h.can ? `<button class="btn wide" data-act="harvest" disabled>${esc(h.label || 'Harvest')}</button><p class="sub">${esc(HC ? 'There is nothing worth cutting yet.' : h.why || '')}</p>`
      : h.dead ? `<button class="btn pri wide" data-act="harvest">${esc(h.label)}</button>`
      : !store ? `<button class="btn pri wide" data-act="harvest" data-hvm="${md}">${esc(h.leafy ? (pk ? h.pickLabel : h.label) : h.label || 'Harvest')}</button>`
      : `<div class="hvbtns${sellFirst ? ' sf' : ''}"><button class="btn ${sellFirst ? '' : 'pri'} wide" data-act="harvest" data-hvm="${md}" data-hvsell="0">${ic('box')} Keep in store</button><button class="btn ${sellFirst ? 'pri' : 'ghost'} wide" data-act="harvest" data-hvm="${md}" data-hvsell="1">Sell now${HC ? '' : ' · ' + money(val)}</button></div>`;
    const html = `<div class="card">${h.can || gr ? `<div class="big"><b>${fmt(hg, hg < 10 ? 2 : 0)} ${S.yield.unit}</b><span>estimated ${esc(S.yield.label.toLowerCase())}${HC ? ' if you cut now' : `${h.q != null ? ` · quality ${fmt(h.q * 100)}%` : ''} · worth about ${money(val)}`}</span></div>` : ''}${extra}
      ${modeSeg}${h.can ? ordTx : ''}${btns}</div>
      ${breedBlock(p, S)}
      ${HC ? '' : `<h3>Harvest guide</h3><p class="sub">${esc((S.notes || []).slice(0, 2).join(' '))}</p>`}
      ${h.dead ? '' : `<h3>Remove this plant</h3><p class="sub">Pull it out at any stage to free the ${G.outdoor ? 'spot' : 'site'}. Nothing is harvested; you keep the pot${p.mk === 'hydro' ? '' : ' and can reuse the mix'}.</p><button class="btn ghost wide danger" data-act="removeplant">${ic('leaf')} Pull it out and compost it</button>`}`;
    if (el._h !== html) { el.innerHTML = html; el._h = html; } // only redraw when something changed, so a tap never lands on a button that was just replaced
  }
  let hvMode = 'cut';
  const HV_NOTE = {
    cut: { herb: 'Takes the stems down to a few leaf pairs above the base. It regrows fresh shoots from the nodes below each cut.', shrub: 'Cuts the shoots back into the frame. New shoots break from the cut stems over the next weeks.', rosette: 'Cuts the whole plant an inch above the crown. It regrows from the centre.', prime: 'Cuts the whole stalk. A sucker can regrow from the stump.' },
    pick: { herb: 'Takes the biggest leaves and leaves the stems. The plant keeps growing as it is.', shrub: 'Plucks the young leaves and tips. The frame keeps growing.', rosette: 'Takes the outer leaves. The heart keeps growing.', prime: 'Takes the ripest leaves from the bottom of the stalk. The top keeps growing.' },
  };
  /* ----- sex and breeding, on the Harvest tab ----- */
  function capsBlock(p, S) {
    if (p.health <= 0) return '';
    const P = (p.ph && p.ph.pod) || {}, cs = CAPS.crossState(G, p), pol = BREED.pollen(MAIN).filter(e => e.caps && e.seed !== p.id);
    const btn = (act, label, why, extra, cls) => `<button class="btn ${cls || ''} wide" data-act="${act}" ${extra || ''} ${why ? 'disabled' : ''}>${label}</button>${why ? `<p class="sub">${esc(why)}</p>` : ''}`;
    const W = G, out = [];
    out.push(`<div class="big"><b>✿ ${p.capBag ? 'Branch bagged' : 'Self-pollinating'}</b><span>${p.capBag ? 'Pods under the bag give pure seed of this plant.' : `Pepper flowers pollinate themselves, but ${W.outdoor ? 'bees' : 'fans and your hands'} carry about ${Math.round(CAPS.openRate(W) * 100)}% of pollen between plants. Bag a branch for pure seed.`}${P.stab != null ? ` Seed line: ${CAPS.stabWord(P.stab)} (${Math.round(P.stab * 100)}% of genes fixed).` : ''}</span></div>`);
    if (cs) out.push(`<p class="sub">${esc(cs.txt)}</p>`);
    out.push(btn('capcut', `${ic('leaf')} Pick a pod to cut and test`, p.stage === 'fruit' ? null : 'No pods yet: cut one open once they set.', '', 'ghost'));
    out.push(btn('capsave', `${ic('sprout')} Save seeds`, CAPS.canSave(G, p, W), '', 'pri'));
    if (!p.capBag) { const w = CAPS.canBag(G, p); out.push(btn('capbag', `Bag a branch · $${CAPS.BAG_COST}`, w && !/Costs/.test(w) ? w : w, '', 'ghost')); } else out.push(btn('capunbag', 'Take the bag off', null, '', 'ghost'));
    out.push(btn('capcoll', `${ic('drop')} Collect pollen`, CAPS.canCollect(G, p), '', 'ghost'));
    if (p.ph.cap && p.ph.cap.tested) { const c = CAPS.carriers(p.ph.cap); out.push(`<p class="sub">Gene test: ${c.length ? 'carries hidden ' + esc(c.join(', ')) : 'no hidden traits'}.</p>`); }
    else { const tw = CAPS.canTest(G, p); out.push(btn('captest', `${ic('search')} Gene test · $${CAPS.TEST_COST}`, tw && !/Costs/.test(tw) ? tw : tw, '', 'ghost')); }
    if (p.ph.cross) { const nw = CAPS.canName(p); out.push(p.ph.cross.named ? `<p class="sub">Your own line: <b>${esc(p.ph.cross.line)}</b>.</p>` : btn('capname', `${ic('star')} Name this line`, nw, '', 'ghost')); }
    const cw = CAPS.canCross(G, p);
    if (!cw) out.push(`<h4 class="lh">Cross by hand with</h4>${pol.length ? `<div class="list tight">${pol.map(e => { const k = CAPS.compat(CAPS.groupOf(S), e.src.grp); return `<div class="lrow"><span class="ltx"><b>${esc(e.src.strain)}</b><small>${esc(e.src.name)} · ${e.g} dose${e.g > 1 ? 's' : ''}${k < 1 ? ` · ${k === 0 ? 'will not cross' : 'other species, may not take'}` : ''}</small></span><button class="btn sm pri" data-act="capcross" data-pid="${e.id}" ${e.g >= 1 ? '' : 'disabled'}>Cross</button></div>${k > 0 ? `<p class="sub tight">${esc(CAPS.preview(p.ph.cap, e.src.cap))}</p>` : ''}`; }).join('')}</div>` : '<p class="sub">No pepper pollen yet. Collect it from another flowering pepper, or buy some.</p>'}`);
    else if (!cs) out.push(`<p class="sub">${esc(cw)}</p>`);
    out.push(`<button class="btn ghost wide" data-act="capswap">${ic('box')} Buy pepper pollen</button>`);
    return `<h3>Seeds and breeding</h3><div class="card">${out.join('')}</div>`;
  }
  /* Pick a pod, cut it, test it. The outside only says how it grew; pith and oil are clues; a test gives its heat. */
  let cutV = 0;
  function podLooks(L, k) { // what your eyes tell you about one pod next to its siblings
    const s = L.map(x => x.size), o = L[k], sh = PODS.get(o.P, o.v), out = [];
    if (o.size === Math.max(...s)) out.push('biggest'); else if (o.size === Math.min(...s)) out.push('smallest');
    if (sh.quirkTxt) out.push(sh.quirkTxt); else if (o.P.IR === Math.max(...L.map(x => x.P.IR))) out.push('most misshapen');
    return out;
  }
  function capCutSheet() {
    const p = sel(); if (!p || !p.ph || !p.ph.pod) return sheetHead('leaf', 'Cut a pod', 'No pod to cut.');
    const S = SIM.species(p.sp), rp = Math.min(1, p.ripe || 0), ripe = rp >= 0.9, bk = CAPS.podBook(p), L = Array.from({ length: CAPS.NPICK }, (_, j) => CAPS.podPick(p, j));
    cutV = ((cutV % L.length) + L.length) % L.length; if (!bk.cut.includes(cutV)) bk.cut.push(cutV);
    const o = L[cutV], P = o.P, Gd = CAPS.grade(P), tested = bk.t.includes(cutV), base = p.ph.pod, cm = x => `${x < 3 ? x.toFixed(1) : x.toFixed(x < 10 ? 1 : 0)} cm`, looks = podLooks(L, cutV);
    const vs = base.shu ? P.shu / base.shu : 1, vsT = base.shu ? (vs > 1.12 ? `${vs.toFixed(1)}× this plant's typical pod` : vs < 0.88 ? `${vs.toFixed(1)}× this plant's typical pod, so milder` : `about typical for this plant`) : '';
    return `${sheetHead('leaf', 'Cut open · ' + esc(PHENO.nameOf(p, S)), esc(S.name) + (ripe ? '' : ' · pod not fully ripe yet'))}
      <div class="podpick" role="group" aria-label="Pick a pod">${L.map((x, j) => { const tt = bk.t.includes(j), gd = tt ? CAPS.grade(x.P).g : ''; return `<button class="btn ghost sm${j === cutV ? ' on' : ''}" data-act="capcut2" data-pod="${j}" aria-pressed="${j === cutV}"><b>Pod ${j + 1}</b><small>${cm(x.P.L)}${tt ? ' · ' + gd : bk.cut.includes(j) ? ' · cut' : ''}</small></button>`; }).join('')}</div>
      <div class="card podbox" data-podcut="${p.id}|${cutV}|${bk.f}|${Math.round(rp * 20)}">${window.PODCUT ? '' : CAPS.cutSVG(P, rp, o.v)}</div>
      <p class="sub podhint">Drag to turn them. Pod ${(cutV + 1) % L.length + 1} sits beside it for size.${looks.length ? ` This one: ${esc(looks.join(', '))}.` : ''}</p>
      <div class="list tight podinfo">
        ${row({ icon: 'thermo', title: tested ? `Spice grade ${Gd.g}` : 'Heat: not tested', sub: tested ? `${CAPS.shuTxt(P.shu)}${vsT ? ': ' + vsT : ''}` : ripe ? 'Size and shape don\'t tell you. Pith and oil are only clues.' : 'Too green to test yet.', right: tested ? pill(Gd.g, Gd.g === 'SS' || Gd.g === 'S' ? 'bad' : Gd.g === 'A' || Gd.g === 'B' ? 'warn' : 'good') : `<button class="btn sm pri" data-act="capheat" ${ripe ? '' : 'disabled'}>Test · $${CAPS.POD_TEST}</button>` })}
        ${row({ icon: 'layers', title: 'Pith', sub: Gd.pith })}
        ${row({ icon: 'drop', title: 'Oil on the pith', sub: rp >= 0.5 ? Gd.oilTxt : 'Glands fill as the pod ripens' })}
        ${row({ icon: 'sprout', title: `About ${Gd.seeds} seeds`, sub: `${P.grp === 'pubescens' ? 'black' : 'cream'} seeds on the placenta${ripe ? ', ripe enough to save' : ', still soft'}` })}
        ${row({ icon: 'box', title: `${P.LC} chambers`, sub: Gd.wall })}
        ${row({ icon: 'leaf', title: 'Flesh and smell', sub: `${P.cname} skin${ripe ? '' : ' (when ripe)'} · ${esc(p.ph.smell || '')}` })}
      </div>
      <button class="btn ${bk.seed === cutV ? 'pri' : 'ghost'} wide" data-act="cappick" aria-pressed="${bk.seed === cutV}" ${p.capX ? 'disabled' : ''}>${bk.seed === cutV ? 'Seeds will come from this pod' : 'Choose this pod for seeds'}</button>
      <p class="sub">${p.capX ? 'This plant carries a hand cross, so its seeds come from the tagged pod.' : 'Breeding for heat? Test first. Breeding for looks? Pick the shape you like. Some seedlings take after the pod: shape, size, pith and heat. Save seeds from the Harvest tab.'}</p>`;
  }
  function mountPodCut() { // put the 3D pod in once the panel is up; the drawing is what you get if 3D can't run
    if (XU) XU.mounted();
    const el = document.querySelector('#sheetbody [data-podcut]'); if (!el) { if (window.PODCUT) PODCUT.close(); return; } if (!window.PODCUT) return;
    const p = sel(); if (!p || !p.ph || !p.ph.pod) return; const j = +el.dataset.podcut.split('|')[1], o = CAPS.podPick(p, j), rp = Math.min(1, p.ripe || 0);
    const go = () => { if (!el.isConnected) return; try { PODCUT.mount(el, { key: el.dataset.podcut, pod: o, mate: CAPS.podPick(p, (j + 1) % CAPS.NPICK), rp }); } catch (e) { console.warn('cut view', e); el.innerHTML = CAPS.cutSVG(o.P, rp, o.v); } };
    if (PODCUT.key() === el.dataset.podcut) go(); else requestAnimationFrame(() => setTimeout(go, 0));
  }
  function capNameSheet() {
    const p = sel(); if (!p || !p.ph || !p.ph.pod) return sheetHead('star', 'Name a line', '');
    return `${sheetHead('star', 'Name your line', 'A stable line you bred. Seeds saved from it carry this name.')}
      <input id="capname" class="search" maxlength="28" value="${esc(CAPS.suggestName(p))}" autocomplete="off">
      <div class="row"><button class="btn ghost" data-act="capnamesug">Suggest another</button><button class="btn pri" data-act="capnamesave">Save name</button></div>
      <p class="sub">${esc(CAPS.shortName(p.ph.pod))} · ${esc(CAPS.shuTxt(p.ph.pod.shu))} · ${Math.round(p.ph.pod.stab * 100)}% of genes fixed</p>`;
  }
  function capSwapSheet() {
    const L = CAPS.swap(MAIN), mine = BREED.pollen(MAIN).filter(e => e.caps);
    return `${sheetHead('drop', 'Pepper pollen', 'Seed-swap vials of 3 doses. Cross onto a flowering pepper by hand.')}
      <div class="list">${L.map(st => row({ icon: 'drop', title: esc(st.name), sub: '3 doses', right: money(st.cost), rtone: 'price', data: { buycpol: st.sp } })).join('')}</div>
      ${mine.length ? `<h4 class="lh">In your fridge</h4><div class="list tight">${mine.map(e => row({ icon: 'drop', title: esc(e.src.name), sub: `${e.g} dose${e.g > 1 ? 's' : ''}` })).join('')}</div>` : ''}`;
  }
  // breeding screens for the crops on the shared engine (crossui.js)
  const XU = window.CROSSUI && window.CROSS ? CROSSUI.make({ ic, esc, row, pill, money, sheetHead, openSheet, closeSheet, renderSheet, live, toast, snd: k => snd(k), sel, G: () => G, MAIN: () => MAIN, hard: () => hard(), save: () => save() }) : null;
  function breedBlock(p, S) {
    if (XU && CROSS.of(S)) return XU.panel(p, S);
    if (window.CAPS && CAPS.is(S)) return capsBlock(p, S);
    if (!BREED.dio(S) || !p.sex || p.health <= 0) return '';
    const sx = BREED.sexLabel(p, S), ph = BREED.phase(p, S), P = BREED.pollen(MAIN), out = [];
    const btn = (act, label, why, extra, cls) => `<button class="btn ${cls || ''} wide" data-act="${act}" ${extra || ''} ${why ? 'disabled' : ''}>${label}</button>${why ? `<p class="sub">${esc(why)}</p>` : ''}`;
    if (!BREED.shows(p)) return `<h3>Sex</h3><div class="card"><p class="sub">${p.seedType === 'fem' ? 'Feminized seed: it will be female.' : `Regular seed: male or female shows at the nodes around week ${S.lifecycle === 'auto' ? 3 : 4}.`}</p></div>`;
    out.push(`<div class="big"><b>${sx.k} ${esc(sx.txt)}</b><span>${p.sex === 'm' ? (ph === 'pre' ? 'Pollen sacs at the nodes. They open a few weeks into flower.' : ph === 'sacs' ? 'Sacs swelling in hanging clusters. Not open yet.' : ph === 'open' ? 'Sacs open: pollen is drifting onto every flowering female here.' : 'Flowers finished and dropping.') : p.reversed ? 'Reversed: male flowers grow among the buds and give feminized pollen.' : p.seeded > 0.02 ? `${fmt(p.seeded * 100)}% of flowers making seeds from ${esc(p.dad ? p.dad.strain : 'unknown')} pollen.` : 'Female: grows buds.'}</span></div>`);
    if (p.sex === 'm' || p.reversed) out.push(btn('collpollen', `${ic('drop')} Collect pollen`, BREED.canCollect(G, p), '', 'pri'));
    if (p.sex === 'f') {
      const why = BREED.canPollinate(G, p);
      if (!why) {
        out.push(`<h4 class="lh">Pollinate with</h4>${P.length ? `<div class="list tight">${P.map(e => `<div class="lrow"><span class="ltx"><b>${esc(e.label)}</b><small>${esc(e.src.name)} · ${e.g} dose${e.g > 1 ? 's' : ''}</small></span>${window.GENES && GENES.is(S) && e.src && e.src.ph ? `<button class="btn sm ghost" data-gx="odds" data-pid="${e.id}">Odds</button>` : ''}<button class="btn sm ghost" data-act="pollinate" data-pid="${e.id}">1 branch</button><button class="btn sm pri" data-act="pollinate" data-pid="${e.id}" data-whole="1" ${e.g >= 3 ? '' : 'disabled'}>Whole · 3</button></div>`).join('')}</div>` : '<p class="sub">No pollen yet. Collect it from a male, or buy a stud vial.</p>'}`);
      } else if (P.length) out.push(`<p class="sub">${esc(why)}</p>`);
      out.push(`<button class="btn ghost wide" data-act="studs">${ic('box')} Buy stud pollen</button>`);
      if (!p.reversed) { const rw = BREED.canReverse(G, p); if (!rw || !/Too late|Already/.test(rw)) out.push(btn('reverse', `Reversal spray · $${BREED.REV_COST}`, rw, '', 'ghost')); }
    }
    return `<h3>Sex and breeding</h3><div class="card">${out.join('')}</div>`;
  }
  function studSheet() {
    const L = BREED.studs(MAIN);
    return `${sheetHead('drop', 'Stud pollen', 'Vials of 4 doses. Brush onto a female in early flower.')}
      <div class="list">${L.map(st => row({ icon: 'drop', title: esc(st.name), sub: 'Stud male · 4 doses', right: money(st.cost), rtone: 'price', data: { buypol: st.sp } })).join('')}</div>
      ${BREED.pollen(MAIN).length ? `<h4 class="lh">In your fridge</h4><div class="list tight">${BREED.pollen(MAIN).map(e => row({ icon: 'drop', title: esc(e.label), sub: `${e.g} dose${e.g > 1 ? 's' : ''} · collected day ${Math.floor(e.h / 24) + 1}` })).join('')}</div>` : ''}`;
  }

  /* ----- genetics, the lab and the pheno hunt bench (genes.js, hunt.js) ----- */
  const pName = (p, S) => p && p.nick ? p.nick : ((p && p.ph && p.ph.cross && (p.ph.cross.line || p.ph.cross.name)) || shortName(S)) + (p && p.tag ? ' ' + p.tag : ''); // pheno finds carry their bench number; a sown cross keeps its cross name everywhere
  const pShort = (p, S) => pName(p && p.tag ? Object.assign({}, p, { tag: null }) : p, S).split(' (')[0].split(' × ').map(x => x.trim().split(' ').pop()).join(' × ') + (p && p.tag ? ' ' + p.tag : ''); // narrow screens: last word of each parent
  const gxBtn = (act, label, why, cls, note, extra) => `<button class="btn ${why ? 'ghost' : cls || 'pri'} wide" data-gx="${act}" ${extra || ''} ${why ? 'disabled' : ''}>${label}</button>${why ? `<p class="sub">${esc(why)}</p>` : note ? `<p class="sub">${esc(note)}</p>` : ''}`;
  function gxChips(x) {
    const T = t => ((PHENO.TERP.find(a => a.k === t) || {}).name || '');
    const c = [GENES.COLW[x.colour] || x.colour, x.aroma ? T(x.aroma) : null, { s: 'sativa-leaning', b: 'hybrid', i: 'indica-leaning' }[x.lean], x.rare ? '★ ' + ((PHENO.rareOf(x.rare) || {}).name || x.rare) : null].concat((x.mut || []).map(k => (PHENO.mutOf(k) || {}).name)).concat(x.chemo ? [x.chemo] : []).filter(Boolean);
    return c.map(t => `<i>${esc(t)}</i>`).join('');
  }
  function gxParents(mom, dad) {
    const one = (x, sym) => `<div class="gpar"><span class="gsex">${sym}</span><b>${esc(x.strain)}</b><small>${esc(x.name || '')}</small><div class="gchips">${gxChips(x)}</div></div>`;
    return `<div class="glin">${one(mom, '♀ Mom')}<span class="gxx">×</span>${one(dad, dad.fem ? '♀ Pollen donor' : '♂ Dad')}</div>`;
  }
  function genesBlock(p, S) {
    if (!window.GENES || p.health <= 0) return '';
    const canna = GENES.is(S), caps = window.CAPS && CAPS.is(S), hops = /hops/.test(S.id);
    if (!canna && !caps && !hops) return '';
    const out = [], L = p.lab || {};
    if (canna) {
      const gn = GENES.attach(p, S), ph = p.ph, c = ph.cross;
      if (ph.par) out.push(`${gxParents(ph.par.mom, ph.par.dad)}<p class="sub tight">${c && c.line ? `Your line <b>${esc(c.line)}</b> · ` : ''}F${(c && c.gen) || 1} · ${c && c.gen > 1 ? 'later generations spread out more' : 'first-generation cross'}</p>`);
      const nt = GENES.notes(p, S);
      if (nt.length) out.push(`<h4 class="lh">Breeder's notes <small>what came from where</small></h4><div class="gnotes">${nt.map(n => `<div class="gnote ${n.seen ? '' : 'unk'}"><em>${esc(n.k)}</em><b>${esc(n.v)}</b>${n.why ? `<small>${esc(n.why)}</small>` : ''}</div>`).join('')}</div>`);
      if (gn.tested) out.push(`<h4 class="lh">Gene panel</h4><div class="gpanel">${GENES.panelLines(gn).map(([k, v]) => `<div><em>${esc(k)}</em><b>${esc(v)}</b></div>`).join('')}</div>`);
      else if (L.panelAt) out.push(`<p class="sub">${ic('flask')} Leaf disc at the lab: gene panel back in about ${Math.max(1, Math.ceil((L.panelAt - MAIN.hour) / 24))} day${Math.ceil((L.panelAt - MAIN.hour) / 24) > 1 ? 's' : ''}.</p>`);
      else out.push(gxBtn('panel', `${ic('search')} Gene panel · $${GENES.PANEL_COST}`, GENES.canPanel(G, p), 'ghost', 'A leaf punch: chemotype, varin genes for THCV, the hidden copies it carries, how stable the line is.'));
    }
    if (L.coa && L.coaAt && MAIN.hour < L.coaAt) out.push(`<p class="sub">${ic('flask')} Sample at the lab: certificate back in about ${Math.max(1, Math.ceil((L.coaAt - MAIN.hour) / 24))} day${Math.ceil((L.coaAt - MAIN.hour) / 24) > 1 ? 's' : ''}.</p>`);
    else {
      if (GENES.coaReady(G, p)) out.push(`<button class="btn pri wide" data-gx="coa">${ic('flask')} Lab certificate${L.coa.kind === 'canna' ? ` · THC ${fmt(L.coa.totalTHC, 1)}%${L.coa.minor && L.coa.minor.thcv >= 0.3 ? ` · THCV ${fmt(L.coa.minor.thcv, 1)}%` : ''} · terpenes ${fmt(L.coa.terpTot, 1)}%` : L.coa.kind === 'pepper' ? ` · ${L.coa.shu.toLocaleString()} SHU` : ''}</button>`);
      out.push(gxBtn('coasend', `${ic('flask')} ${L.coa ? 'Test again' : 'Send a sample to the lab'} · $${GENES.COA_COST}`, GENES.canCOA(G, p), 'ghost', L.coa ? 'Numbers climb as it ripens: test again near harvest for the final figures.' : canna ? 'Cannabinoids (THC, CBD and the minor ones: THCV, CBG, CBC, CBDV), terpenes and safety, worked out from its genes, ripeness and your care.' : null));
    }
    if (canna && p.ph.cross && !p.ph.cross.line) out.push(`<button class="btn ghost wide" data-gx="name">${ic('star')} Name this line</button>`);
    return `<h3>Genetics and lab <small>${canna ? (p.ph.par ? 'your cross' : 'genes behind the looks') : 'lab results'}</small></h3><div class="card gxcard">${out.join('')}</div>`;
  }
  function coaSheet() {
    const p = sel(), L = p && p.lab && p.lab.coa; if (!L) return sheetHead('flask', 'Lab certificate', 'No results yet.');
    const S = SIM.species(p.sp), tbl = (rows, unit, mul) => `<table class="coat"><tr><th>Analyte</th><th>${unit}</th>${mul ? '<th>mg/g</th>' : ''}</tr>${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${v < 0.01 ? '&lt;LOQ' : fmt(v, v < 1 ? 3 : 2)}</td>${mul ? `<td>${v < 0.01 ? '–' : fmt(v * mul, 1)}</td>` : ''}</tr>`).join('')}</table>`;
    const tile = (k, v, s) => `<div class="ctile"><small>${esc(k)}</small><b>${v}</b>${s ? `<em>${esc(s)}</em>` : ''}</div>`;
    let body = '';
    if (L.kind === 'canna') {
      const max = L.terps[0] ? L.terps[0][1] : 1;
      body = `<div class="ctiles">${tile('Total THC', fmt(L.totalTHC, 1) + '%', L.vsAvg != null ? `${L.vsAvg >= 0 ? '+' : ''}${L.vsAvg}% vs strain avg` : '')}${tile('Total CBD', fmt(L.totalCBD, 2) + '%')}${tile('Terpenes', fmt(L.terpTot, 2) + '%')}${tile('Chemotype', esc(L.chemo.split(' (')[0]))}</div>
        ${L.minor ? `<h4 class="lh">Minor cannabinoids <small>totals, % dry weight</small></h4><div class="ctiles">${['thcv', 'cbg', 'cbc', 'cbdv'].map(k => tile({ thcv: 'THCV', cbg: 'CBG', cbc: 'CBC', cbdv: 'CBDV' }[k], fmt(L.minor[k], 2) + '%', GENES.minorRank(k, L.minor[k], L.totalTHC))).join('')}</div>${L.thcvRatio != null && L.minor.thcv >= 0.3 ? `<p class="sub tight">THCV to THC ${L.thcvRatio >= 1 ? fmt(L.thcvRatio, 1) + ' : 1' : '1 : ' + fmt(1 / Math.max(0.01, L.thcvRatio), 1)}. Varin genes turn part of the THC pool into THCV (and CBD into CBDV).</p>` : ''}` : ''}
        <h4 class="lh">Cannabinoids <small>% dry weight</small></h4>${tbl(L.canna.filter(([k, v]) => v >= 0.01 || !/V|CBCa/.test(k)), '%', 10)}
        <p class="sub tight">Total THC = THCa × 0.877 + Δ9-THC. Raw flower holds most of it as the acid; heat converts it. CBN isn't bred: it forms as THC ages.</p>
        <h4 class="lh">Terpenes <small>% dry weight</small></h4><div class="cterp">${L.terps.slice(0, 10).map(([k, v]) => `<div><span>${esc(k)}</span><i style="width:${Math.round(v / max * 100)}%"></i><b>${fmt(v, 3)}</b></div>`).join('')}</div>
        <p class="sub tight">Prenylthiol (the skunky sulfur note): ${L.vsc} ng/g${L.vsc > 150 ? ' · very loud' : L.vsc > 40 ? ' · present' : ' · trace'}</p>
        <h4 class="lh">Safety</h4><table class="coat">${[['Moisture', L.moist + '%'], ['Water activity', L.aw + ' aw'], ['Microbials (yeast and mould)', L.micro], ['Pesticides', L.pest], ['Heavy metals', L.metals]].map(([k, v]) => `<tr><td>${k}</td><td class="${/FAIL/.test(v) ? 'bad' : 'good'}">${esc(v)}</td></tr>`).join('')}</table>`;
    } else if (L.kind === 'pepper') {
      body = `<div class="ctiles">${tile('Heat', L.shu.toLocaleString() + ' SHU')}${tile('Capsaicinoids', fmt(L.total, 2) + ' mg/g')}${tile('Sugar', L.brix + ' °Bx')}${tile('Moisture', L.moist + '%')}</div><h4 class="lh">Capsaicinoids <small>mg/g dry weight</small></h4>${tbl(L.rows, 'mg/g')}<p class="sub tight">Heat units are worked out from total capsaicinoids (about 16 SHU per ppm).</p>`;
    } else body = `<h4 class="lh">Brewing values</h4>${tbl(L.rows, 'value')}`;
    return `${sheetHead('flask', 'Certificate of analysis', `${esc(L.lab)} · ${esc(L.id)} · day ${L.day}`)}
      <div class="coa"><p class="sub tight"><b>${esc(pName(p, S))}</b> · ${esc(PHENO.nameOf(p, S))} · ${esc(L.sample)}</p>${body}</div>
      <p class="sub">A made-up lab with realistic numbers: they come from this plant's genes, how ripe it was and how well it was grown.</p>`;
  }
  let gxCross = null;
  function sidesNote(m, d) { // each parent's own hint, while it is still a plain strain rather than somebody's cross
    if (!window.STRAINS) return ''; const T = [...new Set([m, d].filter(x => x && !((x.ph || {}).cross)).map(x => SIM.species(x.sp)).filter(S => S && STRAINS.brings(S).tease))];
    return T.length ? `<div class="brg"><h4>${ic('dna')} What each side may add</h4>${T.map(S => `<p><b>${esc(shortName(S))}</b>${esc(STRAINS.brings(S).tease)}</p>`).join('')}</div>` : '';
  }
  function crossSheet() {
    const X = gxCross; if (!X) return sheetHead('sprout', 'Cross', '');
    const S = SIM.species(X.mom.sp), mg = X.mom.ph.gn || GENES.attach({ ph: X.mom.ph, seed: X.mom.ph.seed || 0.31, id: -11 }, S), dg = X.dad.ph.gn || GENES.attach({ ph: X.dad.ph, seed: X.dad.ph.seed || 0.67, id: -12 }, SIM.species(X.dad.sp) || S);
    const lines = GENES.preview(mg, dg);
    return `${sheetHead('sprout', esc(X.title), esc(X.sub || ''))}
      ${gxParents(GENES.sumOf(X.mom.ph, X.mom.strain, X.mom.name, true), GENES.sumOf(X.dad.ph, X.dad.strain, X.dad.name, X.dad.fem))}
      <h4 class="lh">What the seeds will likely show <small>from 400 imaginary seedlings</small></h4>
      <div class="gnotes">${lines.map(l => `<div class="gnote"><em>${esc(l.k)}</em><b>${esc(l.v)}</b></div>`).join('')}</div>
      ${sidesNote(X.mom, X.dad)}
      <p class="sub">Recessive traits (purple, ghost, most rares, webbed leaves) need a copy from both parents. A first cross often hides them; grow its seeds on (F2) and about one in four can show them. A pheno hunt on the bench finds them fast.</p>`;
  }
  /* a seed from your vault: who its parents are and what it can show, before you sow it */
  let seedView = null;
  function seedSheet() {
    const e = seedView && BREED.bank(MAIN).find(x => x.id === seedView.id);
    if (!e) return sheetHead('sprout', 'Seed', 'All sown.');
    const S = SIM.species(e.sp), mom = e.mom || {}, dad = e.dad || {}, canna = window.GENES && GENES.is(S) && !e.caps && !e.gx;
    const sub = `${e.gx && window.CROSS ? CROSS.vaultSub(e) : e.caps && window.CAPS ? CAPS.vaultSub(e) : `F${e.gen || 1} · ${e.fem ? 'feminized' : 'regular: male or female'}`} · ${e.n} seed${e.n > 1 ? 's' : ''} in the vault`;
    let body = '';
    if (canna && mom.ph && dad.ph) {
      try {
        const mg = mom.ph.gn || GENES.attach({ ph: mom.ph, seed: mom.ph.seed || 0.31, id: -11 }, S), dg = dad.ph.gn || GENES.attach({ ph: dad.ph, seed: dad.ph.seed || 0.67, id: -12 }, SIM.species(dad.sp) || S);
        body = `${gxParents(GENES.sumOf(mom.ph, mom.strain, mom.name, true), GENES.sumOf(dad.ph, dad.strain, dad.name, dad.fem))}
          <h4 class="lh">What the seeds will likely show <small>from 400 imaginary seedlings</small></h4>
          <div class="gnotes">${GENES.preview(mg, dg).map(l => `<div class="gnote"><em>${esc(l.k)}</em><b>${esc(l.v)}</b></div>`).join('')}</div>`;
      } catch (er) { body = ''; }
    }
    if (e.gx && XU) body = XU.seedInfo(e);
    if (!body) {
      const one = (x, sym) => `<div class="gpar"><span class="gsex">${sym}</span><b>${esc(x.strain || shortName(SIM.species(x.sp) || S))}</b><small>${esc(x.name || '')}</small></div>`;
      body = `<div class="glin">${one(mom, '♀ Mom')}<span class="gxx">×</span>${one(dad, dad.fem === false ? '♂ Dad' : '♀ Pollen donor')}</div>`;
      if (e.caps && window.CAPS && mom.cap && dad.cap) body += `<h4 class="lh">What the seeds will likely show</h4><p class="sub">${esc(CAPS.preview(mom.cap, dad.cap))}</p>`;
      else if (!mom.ph) body += '<p class="sub">These seeds were saved in an older version of the game, so only the parent names were kept.</p>';
    }
    const ctx = seedView.ctx, freeN = MAIN.nursery ? NURSERY.cap(NW()) - NW().plants.length : 0;
    const act = ctx === 'nvault' ? `<button class="btn pri wide" data-nvault="${e.id}" ${freeN > 0 ? '' : 'disabled'}>${ic('sprout')} Sow one in the nursery · $0.50 plug</button>${freeN > 0 ? '' : '<p class="sub">The tray is full.</p>'}`
      : ctx === 'vault' && plantingSlot != null ? `<button class="btn pri wide" data-vault="${e.id}">${ic('sprout')} Plant one in site ${plantingSlot + 1}</button>` : '';
    return `${sheetHead('sprout', esc(e.name), esc(sub))}${body}${act}
      ${canna && mom.ph ? '<p class="sub">Recessive traits (purple, ghost, most rares, webbed leaves) need a copy from both parents. A first cross often hides them; grow its seeds on (F2) and about one in four can show them.</p>' : ''}`;
  }
  function nameSheet() {
    const p = sel(); if (!p) return '';
    return `${sheetHead('star', 'Name your line', 'Seeds and pollen from this plant carry the name.')}
      <input id="gxname" class="search" maxlength="28" value="${esc(GENES.suggestName(p, cutV))}" autocomplete="off">
      <div class="row"><button class="btn ghost" data-gx="namesug">Suggest another</button><button class="btn pri" data-gx="namesave">Save name</button></div>`;
  }
  /* pheno hunt bench */
  const hSel = { sp: null, vault: null, n: 25, fem: false, q: '', more: false, lots: [] };
  function huntCard() {
    if (!window.HUNT) return '';
    const H = HUNT.get(MAIN), C = H.cur;
    if (!H.bench) return `<h3>Pheno hunt <small>sow a pack, keep the best</small></h3><div class="list">${row({ icon: 'search', title: 'Set up a pheno hunt bench', sub: 'Sow 10 to 100 cannabis seeds in plugs. They look after themselves for four weeks, then you keep the standouts.', right: money(HUNT.BENCH_COST), rtone: 'price', data: { gx: 'hunt' } })}</div>`;
    if (!C) return `<h3>Pheno hunt bench</h3><div class="list">${row({ icon: 'search', title: 'Start a hunt', sub: 'A pack of a strain, or seeds of your own cross', data: { gx: 'hunt' } })}</div>`;
    const d = HUNT.dayOf(MAIN), rd = HUNT.ready(MAIN);
    return `<h3>Pheno hunt <small>${esc(C.name)}</small></h3><div class="list">${row({ icon: 'search', title: rd ? 'Pick your keepers' : `Day ${Math.floor(d) + 1} of ${HUNT.DAYS}`, sub: d >= 10 ? esc(HUNT.summary(MAIN).text) : `${C.n} seeds in plugs, sprouting`, right: rd ? pill('Ready', 'good') : pill(Math.round(d / HUNT.DAYS * 100) + '%'), data: { gx: 'hunt' } })}</div>`;
  }
  // v1.22: where wild variety comes from (seed-bank packs are stable lines)
  function wildHow() {
    return `<details class="ssec wildhow"><summary>Where do wild phenos come from?</summary>
      <p class="sub"><b>Seed-bank packs</b> are stable lines: sisters differ in frame, colour, buds and leaves, but keep the strain's smell.</p>
      <p class="sub"><b>Wild lots and seed swaps</b> are unfixed: every seed rolls its own smell and hides more colour, mutation and rare genes. Regular seed only, lower average yield, and some females turn hermie.</p>
      <p class="sub"><b>Make your own:</b> cross two strains (F1 sisters are a blend), then cross two F1 children or self one. The F2 seeds are where genes split apart and wild combos appear. Hermie or stray pollen in your tent gives seeds like this too.</p></details>`;
  }
  /* pheno finds: kept seedlings on their own shelf, ready to transplant */
  let findSel = null;
  const findsRow = () => { const n = HUNT.shelf(MAIN).length; return n ? `<div class="list tight">${row({ icon: 'star', title: `${n} pheno find${n > 1 ? 's' : ''} on your shelf`, sub: 'Transplant them into the tent or garden', right: pill('Open', 'good'), data: { gx: 'finds' } })}</div>` : ''; };
  const findTier = p => p.find && (HUNT.TIERS.find(t => t[0] === p.find.tier) || [])[1];
  const findSub = p => [p.sex === 'm' ? '♂ male' : '♀ female', findTier(p), `${fmt(p.height, 1)} cm`].filter(Boolean).join(' · ');
  function openFinds() { MAIN.hunt.unseen = 0; goArea('nurs'); setTimeout(() => { const e = $('#nfinds'); if (e) e.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 80); }
  function findsCard() {
    if (!window.HUNT) return '';
    const L = HUNT.shelf(MAIN); if (!L.length) return '';
    if (!L.some(p => p.id === findSel)) findSel = L[0].id;
    const p = L.find(q => q.id === findSel), S = SIM.species(p.sp), nt = p.find ? p.find.notes.concat(p.find.rub ? ['stem rub: ' + p.find.rub + '?'] : []) : [];
    return `<h3>Pheno finds <small>${L.length} waiting · tap one to plant it out</small></h3><div class="ncells">${L.map(q => `<button class="ncell good ${q === p ? 'on' : ''}" data-fsel="${q.id}">${nThumb(q)}<b>${esc(pName(q, SIM.species(q.sp)))}</b><small>${q.sex === 'm' ? '♂' : '♀'} ${esc(findTier(q) || 'Find')}</small></button>`).join('')}</div>
      <div class="card ndet"><div class="gph"><b>${esc(pName(p, S))}</b><small>${esc(findSub(p))} · ${p.nodes} nodes</small></div>
        ${nt.length ? `<p class="sub">${esc(nt.join(' · '))}</p>` : ''}
        ${tpBtns(p.id)}
        <p class="sub">Finds idle in small pots and need no care until you transplant them.</p>
        <div class="row wrap">${window.PLANT3D && PLANT3D.ok ? `<button class="btn ghost sm" data-ninsp="${p.id}">${ic('search')} Inspect</button>` : ''}<button class="btn ghost sm" data-fdrop="${p.id}">${findDrop === p.id ? 'Tap again to discard' : 'Discard'}</button></div></div>`;
  }
  let findDrop = null; // discarding a find takes two taps
  // transplant buttons shared by tray starts and pheno finds
  function tpBtns(id) {
    const free = W => SIM.slots(W) - W.plants.length, b = (k, W, icn, nm) => `<button class="btn pri sm" data-ntp="${k}" data-pid="${id}" ${free(W) > 0 ? '' : 'disabled'}>${ic(icn)} Into the ${nm}${free(W) > 0 ? '' : ' (full)'}</button>`;
    return `<div class="row wrap">${b('room', MAIN, 'thermo', 'tent')}${b('garden', GW(), 'leaf', 'garden')}</div><p class="sub">Potted into ${esc(byId(EQUIPMENT.media, nMed()).name.toLowerCase())} in a ${esc(byId(EQUIPMENT.pots, pickPot).name.toLowerCase())} (the medium and pot you last picked). Garden plants harden off for about two weeks.</p>`;
  }
  // everything that can be transplanted now, for the "What to grow" chooser
  function startRows() {
    const F = window.HUNT ? HUNT.shelf(MAIN) : [], T = MAIN.nursery ? MAIN.nursery.plants.filter(q => q.health > 0 && !q.cut) : [];
    const r = (q, icn, sub) => row({ icon: icn, title: esc(pName(q, SIM.species(q.sp))), sub, right: pill('Move here', 'good'), data: { ntpslot: q.id } });
    return (F.length ? `<h4 class="lh">Your pheno finds</h4><div class="list tight">${F.map(q => r(q, 'star', esc(findSub(q)))).join('')}</div>` : '')
      + (T.length ? `<h4 class="lh">From your nursery</h4><div class="list tight">${T.map(q => r(q, 'tray', `${fmt(q.height, 1)} cm · ${q.nodes} node${q.nodes > 1 ? 's' : ''} · ${esc(NURSERY.status(NW(), q).txt)}`)).join('')}</div>` : '');
  }
  const nStart = id => NW().plants.find(x => x.id === id) || (window.HUNT && HUNT.find(MAIN, id)) || null;
  function huntSheet() {
    const H = HUNT.get(MAIN), C = H.cur;
    const why = 'The bench shows only what four weeks of veg shows a real grower: vigour, size, frame, leaves, mutations, sex, a stem-rub hint of the nose and purple in the stems. Aroma, bud colour, frost and potency still need a real grow-out. So the bench does the culling, and the payoff stays in your tent.';
    if (!H.bench) return `${sheetHead('search', 'Pheno hunt bench', 'A rack of 100 plugs under a cheap light, on a timer and a drip line.')}
      <p class="sub">${why}</p><button class="btn pri wide" data-gx="huntbench" ${MAIN.money >= HUNT.BENCH_COST ? '' : 'disabled'}>Set up the bench · ${money(HUNT.BENCH_COST)}</button>`;
    if (!C) {
      const vault = BREED.bank(MAIN).filter(e => !e.caps && GENES.is(SIM.species(e.sp)));
      const q = hSel.q.trim().toLowerCase(), all = HUNT.strains().slice().sort((a, b) => !!closed(a) - !!closed(b) || (closed(a) ? a.unlock.lv - b.unlock.lv : 0)), list = all.filter(s => (q ? s.name.toLowerCase().includes(q) : !s.wild)).slice(0, q ? 40 : Math.max(14, all.filter(s => !s.wild && !closed(s)).length + 4)), wl = q ? [] : all.filter(s => s.wild);
      const S = hSel.sp && SIM.species(hSel.sp), ve = hSel.vault && vault.find(e => e.id === hSel.vault);
      hSel.lots = hSel.lots.filter(l => !l.vault || vault.some(e => e.id === l.vault && e.n >= l.n));
      const lots = hSel.lots, used = lots.reduce((a, l) => a + l.n, 0);
      const cur = S ? { sp: hSel.sp, n: hSel.n, fem: ve || S.wild ? false : hSel.fem, vault: ve ? ve.id : null } : null, ck = cur && HUNT.lotKey(cur);
      const inB = cur && lots.find(l => HUNT.lotKey(l) === ck), room = HUNT.CAP - used + (inB ? inB.n : 0);
      const addCost = cur ? HUNT.cost(S, cur.n, cur.fem, !!ve) + (inB ? 0 : HUNT.nextMix(lots.length)) : 0;
      const addWhy = !cur ? 'Pick seeds first.' : cur.n > room ? `Only ${room} plugs left on the bench.` : !inB && lots.length >= HUNT.MAX_LOTS ? `Up to ${HUNT.MAX_LOTS} strains per batch.` : null;
      const lotName = l => { const e = l.vault && vault.find(x => x.id === l.vault); return e ? e.name : (SIM.species(l.sp) || {}).name || l.sp; };
      const mix = HUNT.mixFee(lots.length), total = HUNT.batchCost(lots), w = lots.length ? HUNT.canStart(MAIN, { lots }) : 'Add some seeds to the batch first.';
      const batch = lots.length ? `<h4 class="lh">Your batch <small>${used} of ${HUNT.CAP} plugs · ${lots.length} strain${lots.length > 1 ? 's' : ''}</small></h4>
        <div class="list tight">${lots.map((l, i) => { const LS = SIM.species(l.sp); return `<div class="lrow"><span class="ltx"><b>${esc(lotName(l))}</b><small>${l.n} seeds · ${l.vault ? 'your own' : l.fem ? 'feminized' : 'regular'}</small></span><span class="lrt"><em>${money(HUNT.cost(LS, l.n, l.fem, !!l.vault))}</em></span><button class="btn ghost" data-gx="hdrop" data-i="${i}" aria-label="Remove">✕</button></div>`; }).join('')}
        ${lots.length > 1 ? `<div class="lrow"><span class="ltx"><b>Mixing fee</b><small>separate drip zones, tags and sorting for ${lots.length} strains</small></span><span class="lrt"><em>${money(mix)}</em></span></div>` : ''}</div>
        ${gxBtn('hstart', `Sow ${used} seeds · ${money(total)}`, w, 'pri', `Ready in ${HUNT.DAYS} days, no care needed.${lots.length > 1 ? ' Seedlings are ranked against the whole batch, so you see which strain wins.' : ''}`)}` : '';
      return `${sheetHead('search', 'Start a pheno hunt', `Add one or more strains, up to ${HUNT.CAP} seeds. Each extra strain costs more to mix in.`)}
        ${findsRow()}
        ${batch}
        ${vault.length ? `<h4 class="lh">Your own seeds <small>the best way to find a unicorn</small></h4><div class="list tight">${vault.map(e => `<button class="lrow ${ve === e ? 'on' : ''}" data-gx="hpick" data-sp="${e.sp}" data-vault="${e.id}"><span class="ltx"><b>${esc(e.name)}</b><small>F${e.gen} · ${e.fem ? 'feminized' : 'regular'} · ${e.n} seeds</small></span></button>`).join('')}</div>` : ''}
        ${wl.length ? `<h4 class="lh">Wild lots <small>every seed a different plant</small></h4><div class="list tight">${wl.map(s => `<button class="lrow ${hSel.sp === s.id && !ve ? 'on' : ''}" data-gx="hpick" data-sp="${s.id}"><span class="ltx"><b>${esc(s.name)}</b><small>${esc(traitLine(s) || '')}</small></span><span class="lrt"><em>$${s.seedCost}/seed</em></span></button>`).join('')}</div>${wildHow()}` : ''}
        <h4 class="lh">Buy a pack</h4><input id="huntq" class="search" type="search" placeholder="Search strains" value="${esc(hSel.q)}" autocomplete="off">
        <div class="list tight plist">${list.map(s => `<button class="lrow ${hSel.sp === s.id && !ve ? 'on' : ''} ${closed(s) ? 'lk' : ''}" ${closed(s) ? `data-info="plant:${s.id}"` : `data-gx="hpick" data-sp="${s.id}"`}><span class="ltx"><b>${esc(s.name)}</b><small>${esc(traitLine(s) || '')}</small></span><span class="lrt">${closed(s) ? lockPill(s) : `<em>$${s.seedCost}/seed</em>`}</span></button>`).join('')}</div>
        ${S ? `<div class="pickbar"><b>${esc(ve ? ve.name : S.name)}</b>${!ve && window.STRAINS && STRAINS.brings(S).tease ? `<p class="brt">${esc(STRAINS.brings(S).tease)}</p>` : ''}
          <div class="seg seedseg">${HUNT.SIZES.map(n => `<button data-gx="hsize" data-n="${n}" class="${hSel.n === n ? 'on' : ''}" ${(ve && ve.n < n) || n > room ? 'disabled' : ''}>${n}${ve ? '' : ` <small>${money(HUNT.packPrice(S, n, hSel.fem))}</small>`}</button>`).join('')}</div>
          ${ve || S.wild ? '' : `<div class="seg seedseg"><button data-gx="hfem" data-v="0" class="${hSel.fem ? '' : 'on'}">Regular · males for breeding</button><button data-gx="hfem" data-v="1" class="${hSel.fem ? 'on' : ''}">♀ Feminized</button></div>`}
          ${gxBtn('hadd', `${inB ? 'Change to' : 'Add'} ${hSel.n} seeds · ${money(addCost)}`, addWhy, lots.length ? 'ghost' : 'pri', inB ? `Already in the batch with ${inB.n} seeds.` : lots.length ? `Mixing in strain ${lots.length + 1} adds ${money(HUNT.nextMix(lots.length))}.` : `${ve ? 'Your own seeds are free: you pay only for the plugs.' : 'Bigger packs cost less per seed.'} You can add more strains after this.`)}</div>` : ''}
        <p class="sub">${why}</p>`;
    }
    const d = HUNT.dayOf(MAIN), rd = HUNT.ready(MAIN), L = HUNT.looks(MAIN), sm = HUNT.summary(MAIN), keep = L.filter(o => o.keep).length;
    const free = HUNT.SHELF - HUNT.shelf(MAIN).length;
    const mixed = !!(sm.lots && sm.lots.length > 1);
    const card = o => `<div class="hcard ${o.tier} ${o.keep ? 'keep' : ''}"><button class="hmain" data-gx="hkeep" data-i="${o.i}" ${rd ? '' : 'disabled'}><span class="htop"><em>${HUNT.tagOf(C.id, o.i)}</em>${o.sex ? `<b class="hsex ${o.sex}">${o.sex === 'm' ? '♂' : '♀'}</b>` : ''}${o.keep ? '<b class="hk">✓ keep</b>' : ''}</span>${mixed ? `<small class="hn hstr">${esc(o.strain)}</small>` : ''}
        ${o.vig != null ? `<span class="hbar"><small>vigour</small><i style="width:${Math.round(Math.max(0.05, Math.min(1, (o.vig - 0.7) / 0.6)) * 100)}%"></i></span>` : ''}${o.size != null ? `<span class="hbar"><small>size</small><i style="width:${Math.round(Math.max(0.05, Math.min(1, (o.size - 0.6) / 0.8)) * 100)}%"></i></span>` : ''}
        ${o.notes.length ? `<small class="hn">${esc(o.notes.join(' · '))}</small>` : ''}${o.rub ? `<small class="hn">stem rub: ${esc(o.rub)}?</small>` : ''}${o.chemo ? `<small class="hn lab">${esc(o.chemo.split(' (')[0])}${o.carry && o.carry.length ? ' · carries ' + esc(o.carry.join(', ')) : ''}</small>` : ''}</button>
        ${o.tested ? '' : `<button class="htest" data-gx="htest" data-i="${o.i}" ${d >= 10 ? '' : 'disabled'}>Gene test $${HUNT.TEST}</button>`}</div>`;
    const groups = d < 10 ? `<p class="sub">Seeds are cracking and the first leaves are opening. Vigour shows from day 10, structure and leaves from day 18, sex at day ${HUNT.DAYS - 2}.</p>` : HUNT.TIERS.map(([k, n]) => { const g = L.filter(o => !o.dead && o.tier === k).sort((a, b) => (b.score || 0) - (a.score || 0)); if (!g.length) return ''; const big = (k === 'avg' || k === 'weak') && !hSel.more; return `<h4 class="lh">${n} <small>${g.length}</small></h4>${big ? `<button class="linky sub" data-gx="hmore">Show ${g.length} ${n.toLowerCase()}</button>` : `<div class="hgrid">${g.map(card).join('')}</div>`}`; }).join('');
    return `${sheetHead('search', `Pheno hunt · ${esc(C.name)}`, rd ? `Day ${Math.floor(d) + 1} · ${sm.text}${sm.moved ? ` · ${sm.moved} moved` : ''}${sm.dead ? ` · ${sm.dead} didn't sprout` : ''}` : `Day ${Math.floor(d) + 1} of ${HUNT.DAYS} · ${C.n} seeds`)}
      ${rd ? `<p class="sub tight">Tap the ones to keep (${keep} picked). They move to your finds shelf and wait there until you plant them out. The bench clears in ${Math.max(0, Math.ceil(HUNT.DAYS + HUNT.HOLD - d))} days: your picks are saved, or the best ${HUNT.AUTO} if you picked none.</p>` : ''}
      ${findsRow()}
      ${mixed && d >= 10 ? `<div class="list tight">${sm.lots.map(l => `<div class="lrow"><span class="ltx"><b>${esc(l.name)}</b><small>${l.up} of ${l.n} up${l.special ? ` · ${l.special} special` : ''}${l.strong ? ` · ${l.strong} strong` : ''}</small></span></div>`).join('')}</div>` : ''}
      ${groups}
      ${rd ? `${gxBtn('hmove', `Move ${keep || ''} keeper${keep === 1 ? '' : 's'} to the finds shelf`, keep ? (keep > free ? `The finds shelf has room for ${Math.max(0, free)} more. Plant some out first.` : null) : 'Tap the seedlings you want to keep.', 'pri')}<button class="btn ghost wide" data-gx="hend">End the hunt (${keep ? 'save picks, ' : ''}cull the rest)</button>` : ''}
      <p class="sub">${why}</p>`;
  }
  function gxClick(d, p) {
    const S = p && SIM.species(p.sp), a = d.gx;
    const res = (r, ok) => { if (typeof r === 'string') toast(r, 'bad'); else { if (ok) toast(ok, 'good'); snd('buy'); } };
    switch (a) {
      case 'panel': if (p) res(GENES.panel(G, p), 'Leaf disc posted. Results in about two days.'); live(); break;
      case 'coasend': if (p) res(GENES.coa(G, p), 'Sample sent. The certificate is back in about two days.'); live(); break;
      case 'coa': openSheet(coaSheet); break;
      case 'name': openSheet(nameSheet); break;
      case 'namesug': { const i = $('#gxname'); if (i && p) i.value = GENES.suggestName(p, ++cutV); break; }
      case 'namesave': { const i = $('#gxname'); if (i && p) { const r = GENES.nameLine(G, p, i.value); if (r) toast(r, 'bad'); else { snd('harvest'); toast(`Named your line: ${p.ph.cross.line}`, 'good'); closeSheet(); view(); } } break; }
      case 'vault': { const e = BREED.bank(MAIN).find(x => x.id === +d.id); if (e) { gxCross = { mom: e.mom, dad: e.dad, title: e.name, sub: `F${e.gen} · ${e.fem ? 'feminized' : 'regular'} · ${e.n} seeds in the vault` }; openSheet(crossSheet); } break; }
      case 'odds': { const e = BREED.pollen(MAIN).find(x => x.id === +d.pid); if (e && p) { gxCross = { mom: BREED.snap(p, S), dad: e.src, title: `${pName(p, S)} × ${e.src.strain}`, sub: 'If you pollinate this plant with that pollen' }; openSheet(crossSheet); } break; }
      case 'hunt': hSel.more = false; openSheet(huntSheet); break;
      case 'huntbench': res(HUNT.buyBench(MAIN), 'Bench set up. Pick some seeds to hunt.'); renderSheet(true); view(); break;
      case 'hpick': { hSel.sp = d.sp; hSel.vault = d.vault ? +d.vault : null; const room = HUNT.CAP - hSel.lots.reduce((a, l) => a + l.n, 0); let mx = room; if (hSel.vault) { const e = BREED.bank(MAIN).find(x => x.id === hSel.vault); if (e) mx = Math.min(mx, e.n); } if (hSel.n > mx) hSel.n = HUNT.SIZES.filter(n => n <= mx).pop() || 5; renderSheet(true); break; }
      case 'hsize': hSel.n = +d.n; renderSheet(true); break;
      case 'hfem': hSel.fem = d.v === '1'; renderSheet(true); break;
      case 'hadd': { if (!hSel.sp) break; const l = { sp: hSel.sp, n: hSel.n, fem: hSel.vault || (SIM.species(hSel.sp) || {}).wild ? false : hSel.fem, vault: hSel.vault || null }, k = HUNT.lotKey(l), j = hSel.lots.findIndex(x => HUNT.lotKey(x) === k); if (j >= 0) hSel.lots[j] = l; else hSel.lots.push(l); snd('tap'); hSel.sp = null; hSel.vault = null; renderSheet(true); break; }
      case 'hdrop': hSel.lots.splice(+d.i, 1); snd('tap'); renderSheet(true); break;
      case 'hstart': { const r = HUNT.start(MAIN, { lots: hSel.lots }); if (typeof r === 'string') toast(r, 'bad'); else { snd('water'); toast(`Sowed ${r.n} seeds on the bench. Ready in ${HUNT.DAYS} days.`, 'good'); hSel.vault = null; hSel.sp = null; hSel.lots = []; } renderSheet(true); view(); break; }
      case 'hmore': hSel.more = true; renderSheet(true); break;
      case 'hkeep': { const r = HUNT.toggle(MAIN, +d.i); if (r) toast(r, 'bad'); else snd('tap'); renderSheet(true); break; }
      case 'htest': { const r = HUNT.test(MAIN, +d.i); if (r) toast(r, 'bad'); else snd('buy'); renderSheet(true); break; }
      case 'hmove': { const r = HUNT.move(MAIN); if (typeof r === 'string') toast(r, 'bad'); else { snd('plant'); findSel = r[0].id; toast(`${r.length} find${r.length > 1 ? 's' : ''} on your shelf. Transplant ${r.length > 1 ? 'them' : 'it'} when you're ready.`, 'good'); openFinds(); break; } renderSheet(true); view(); break; }
      case 'finds': openFinds(); break;
      case 'hend': { const r = HUNT.end(MAIN); if (r && r.length) { findSel = r[0].id; toast(`Hunt ended. ${r.length} find${r.length > 1 ? 's' : ''} saved to your shelf.`, 'good'); openFinds(); break; } toast('Hunt ended. The bench is free.'); renderSheet(true); view(); break; }
    }
    save();
  }

  /* ----- room ----- */
  function roomView() {
    const T = SIM.tent(G), c = C();
    SIM.syncCells(G);
    const tents = EQUIPMENT.tents.filter(t => G.ownedTents.includes(t.id));
    const spares = Object.entries(G.spareLights).filter(([, n]) => n > 0);
    const gearOwned = EQUIPMENT.gear.filter(g => g.id in G.gear && !['heat', 'ac', 'hum', 'dehum', 'co2'].some(k => g.eff[k]));
    return `<p class="sub">${esc(T.name.split(' (')[0])}</p>
      <div id="roomlive"></div>
      <h3>Lights <small class="sub">one per pot · tap to tune</small></h3>
      <div class="list">${G.cells.map((cl, i) => { const q = G.plants.find(x => x.slot === i), Lm = SIM.lightModel(cl); return row({ icon: 'sun', tone: SIM.cellOn(G, i) ? 'good' : '', title: `Site ${i + 1} · ${q ? esc(pName(q, SIM.species(q.sp))) : 'empty'}`, sub: Lm ? `${esc(Lm.name)} · ${cl.hours}/${24 - cl.hours} · ${cl.dim}%` : 'No fixture', right: Lm ? `${fmt(Lm.watts * cl.dim / 100)} W` : '', data: { site: i } }); }).join('')}
        ${spares.length ? spares.map(([id, n]) => row({ icon: 'box', title: esc(byId(EQUIPMENT.lights, id).name), sub: 'spare, ready to hang', right: '× ' + n, data: { info: 'item:l:' + id } })).join('') : ''}</div>
      ${(() => { const nx = nextSpace(); return `<h3>Grow space <small>${T.slots} site${T.slots > 1 ? 's' : ''} now · up to 24 as you level up</small></h3><div class="list">${nx ? row({ icon: 'box', title: `Next: ${esc(nx.name.split(' (')[0])}, ${nx.slots} sites`, sub: locked('t', nx) ? `Unlocks at grower level ${locked('t', nx)} (you are level ${level()})` : `Ready to buy · ${money(nx.cost)}`, tone: locked('t', nx) ? '' : 'good', data: { info: 'item:t:' + nx.id } }) : row({ icon: 'box', title: 'The biggest space there is', sub: 'Every site is yours to fill.' })}</div>`; })()}
      ${tents.length > 1 ? `<h3>Tent</h3><div class="seg" id="tentsel">${tents.map(t => `<button data-tent="${t.id}" class="${t.id === T.id ? 'on' : ''}">${esc(t.name.split(' (')[0].replace(' tent', ''))}</button>`).join('')}</div>` : ''}
      ${gearOwned.length ? `<h3>Other gear</h3><div class="list tight">${gearOwned.map(g => `<div class="lrow sw"><button class="ltx linky" data-info="item:g:${g.id}"><b>${esc(g.name)}</b><small>${esc(GEAR_CATS.find(x => x[0] === gearCat(g))?.[1] || '')}</small></button><button class="tog ${G.gear[g.id] ? 'on' : ''}" data-gear="${g.id}" aria-label="Toggle"></button></div>`).join('')}</div>` : ''}`;
  }
  /* the four things you actually control in the room, each one tap away */
  function roomLive() {
    const el = $('#roomlive'); if (!el) return;
    const R = G.room, c = C(), p = sel(), env = p ? SIM.stageEnv(p) : null;
    const owned = k => EQUIPMENT.gear.filter(g => G.gear[g.id] && g.eff[k]);
    const heatTxt = R.heatW > 10 ? `heater on, ${fmt(R.heatW)} W` : R.acW > 10 ? `AC cooling, ${fmt(R.acW)} W` : [owned('heat').length && 'heater', owned('ac').length && 'AC'].filter(Boolean).join(' + ') ? `${[owned('heat').length && 'heater', owned('ac').length && 'AC'].filter(Boolean).join(' + ')} idle` : 'fan only';
    const rhTxt = R.humG > 5 ? `humidifier +${fmt(R.humG)} g/h` : R.dehG > 5 ? `dehumidifier −${fmt(R.dehG)} g/h` : [owned('hum').length && 'humidifier', owned('dehum').length && 'dehumidifier'].filter(Boolean).join(' + ') || 'fan only';
    const tT = env && guided() ? tone(R.t, env.temp[0], env.temp[2], 2) : '', tH = env && guided() ? tone(R.rh, env.rh[0], env.rh[1], 6) : '';
    el.innerHTML = `<div class="list">
      ${row({ icon: 'thermo', tone: tT, title: 'Temperature', sub: `set ${G.set.day}° day / ${G.set.night}° night · ${heatTxt}`, right: fmt(R.t, 1) + ' °C', rtone: tT, data: { ctl: 'temp' } })}
      ${row({ icon: 'drop', tone: tH, title: 'Humidity', sub: `${c.ctrl >= 2 ? vpdPlanLine() : `target ${G.set.rh}%`} · ${rhTxt}`, right: fmt(R.rh) + '%', rtone: tH, data: { ctl: 'rh' } })}
      ${row({ icon: 'fan', title: 'Exhaust fan', sub: `${esc(byId(EQUIPMENT.fans, G.fan.id).name.split(',')[0])} · ${G.fan.mode}`, right: fmt(R.fan * 100) + '%', data: { ctl: 'fan' } })}
      ${c.co2 ? row({ icon: 'co2', title: 'CO₂', sub: `target ${G.set.co2} ppm with lights on`, right: fmt(R.co2) + ' ppm', data: { ctl: 'co2' } }) : ''}
      ${row({ icon: 'bolt', title: 'Power', sub: `${fmt(G.kwh, 1)} kWh so far · ${money(G.kwh * 0.15)}`, right: fmt(R.watts || 0) + ' W', data: { info: 'stat:watts' } })}
    </div>`;
  }
  /* v1.37: what the Pro VPD controller is aiming for with everything in the tent, who it can't please, and why */
  const RH_SHORT = { hum: 'Humidifier flat out: too small to reach it', nohum: 'No humidifier: the air stays drier than this', dehum: 'Dehumidifier flat out: too small to pull it down', nodehum: 'No dehumidifier: the air stays wetter than this' };
  function vpdPlanLine() {
    if (hard()) return `VPD set to ${fmt(G.set.vpd || 1, 2)} kPa`;
    SIM.rhTarget(G); const Q = G.room.vplan;
    if (!Q) return 'VPD controller';
    return `VPD controller → ${Q.rh}%${Q.n > 1 ? ` · ${Q.ok}/${Q.n} in band` : ''}`;
  }
  function vpdPlanHtml() {
    const rh = SIM.rhTarget(G), P = G.room.vplan, R = G.room;
    const nm = r => { const q = G.plants.find(x => x.id === r.id); return esc(q ? pName(q, SIM.species(q.sp)) : shortName(SIM.species(r.sp))); };
    const off = P ? P.rows.filter(r => r.st !== 'ok') : [], fl = G.plants.filter(q => q.health > 0 && /flower|fruit|stretch/.test(q.stage));
    const cap = fl.length ? Math.min(...fl.map(q => SIM.stageEnv(q).rh[1])) : 0, fq = P && P.focus ? G.plants.find(q => q.id === P.focus) : null;
    const why = !P ? 'No plants yet' : !off.length ? (P.n > 1 ? 'Every plant in its VPD band' : 'This plant\'s ideal VPD') : `${P.ok} of ${P.n} plants in their VPD band`;
    const how = !P || P.n < 2 ? '' : [fq ? `Favouring ${esc(pName(fq, SIM.species(fq.sp)))}` : 'Bigger plants count more', cap && rh >= cap - 1 ? `buds kept under ${cap}% (mould)` : ''].filter(Boolean).join(' · ');
    return `<div class="list tight"><div class="lrow"><span class="ltx"><b>Holding ${fmt(rh)}%</b><small>${why}</small>${how.split(' · ').map(t => t ? `<small>${t}</small>` : '').join('')}</span><span class="chev">${P && P.n > 1 ? `${P.ok}/${P.n}` : ''}</span></div>
      ${off.map(r => `<div class="lrow"><span class="ltx"><b>${nm(r)}</b><small>${r.st === 'wet' ? 'wants drier air' : 'wants wetter air'} · VPD ${fmt(r.v, 2)}, likes ${r.lo}–${r.hi}</small></span></div>`).join('')}
      ${R.rhShort && RH_SHORT[R.rhShort] ? `<div class="lrow"><span class="ltx"><b class="warn">${RH_SHORT[R.rhShort]}</b><small>now ${fmt(R.rh)}%</small></span></div>` : ''}</div>
      <div class="seg" style="margin-top:10px" id="vpdfocus"><button data-vfocus="all" class="${G.set.vpdFocus !== 'sel' ? 'on' : ''}">Balance all</button><button data-vfocus="sel" class="${G.set.vpdFocus === 'sel' ? 'on' : ''}">Favour selected</button></div>
      ${off.length ? '<p class="hint">Plants with very different needs share one tent\'s air. Grouping them by stage or crop lets every plant sit in its band.</p>' : ''}`;
  }
  /* control sheets: the slider, the equipment that acts on it, and what it is doing right now */
  function sheetCtl(k) {
    const c = C(), R = G.room;
    const devs = keys => EQUIPMENT.gear.filter(g => g.id in G.gear && keys.some(x => g.eff[x]));
    const devList = (keys, shopCatKey, none) => { const d = devs(keys); return `<div class="list tight">${d.map(g => `<div class="lrow sw"><button class="ltx linky" data-info="item:g:${g.id}"><b>${esc(g.name)}</b><small>${g.eff.ac ? `cools up to ${fmt(g.eff.ac)} W` : g.eff.heat ? `heats up to ${g.eff.heat} W` : g.eff.dehum ? `removes ${g.eff.dehum} g/h` : g.eff.hum ? `adds ${g.eff.hum} g/h` : g.eff.co2 ? 'CO₂ supply' : ''}</small></button><button class="tog ${G.gear[g.id] ? 'on' : ''}" data-gear="${g.id}" aria-label="Toggle"></button></div>`).join('')}
      <button class="lrow" data-act="shopcat" data-cat="${shopCatKey}"><span class="lic">${ic('plus')}</span><span class="ltx"><b>${d.length ? 'Add or upgrade' : none}</b><small>opens the shop</small></span><span class="chev">›</span></button></div>`; };
    if (k === 'temp') return `${sheetHead('thermo', 'Temperature', 'Shared by every pot in the tent')}<div id="ctllive"></div>
      ${range('sday', 'Day target (lights on)', 16, 32, 0.5, G.set.day, ' °C', 'stat:temp')}
      ${range('snight', 'Night target (lights off)', 12, 28, 0.5, G.set.night, ' °C', 'stat:temp')}
      <p class="hint">The exhaust fan speeds up when it's warmer than the target. A heater switches on below it and an AC switches on above it. Both work automatically once they're switched on here.</p>
      <h3>Heating and cooling</h3>${devList(['heat', 'ac'], 'climate', 'Buy a heater or AC')}`;
    if (k === 'rh') return `${sheetHead('drop', 'Humidity', 'Shared by every pot in the tent')}<div id="ctllive"></div>
      ${c.ctrl >= 2 && hard() ? range('svpd', 'VPD target', 0.2, 2, 0.05, G.set.vpd || 1, ' kPa', 'stat:vpd') : c.ctrl >= 2 ? vpdPlanHtml() : range('srh', 'Humidity target', 30, 85, 1, G.set.rh, '%', 'stat:rh')}
      <p class="hint">Plants breathe out water, so a full tent gets humid. The exhaust fan removes some of it. A humidifier adds moisture below the target and a dehumidifier removes it above.</p>
      <h3>Humidifiers and dehumidifiers</h3>${devList(['hum', 'dehum'], 'climate', 'Buy a humidifier or dehumidifier')}`;
    if (k === 'fan') { const fans = EQUIPMENT.fans.filter(f => G.ownedFans.includes(f.id)); return `${sheetHead('fan', 'Exhaust fan', 'Pulls hot, wet air out through a carbon filter')}<div id="ctllive"></div>
      <label class="f" for="fansel">Fan</label><select id="fansel">${fans.map(f => `<option value="${f.id}" ${f.id === G.fan.id ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select>
      <div class="seg" style="margin-top:10px" id="fanmode"><button data-fm="auto" class="${G.fan.mode === 'auto' ? 'on' : ''}">Auto</button><button data-fm="manual" class="${G.fan.mode === 'manual' ? 'on' : ''}">Manual</button></div>
      ${G.fan.mode === 'manual' ? range('fspeed', 'Fan speed', 10, 100, 5, G.fan.speed, '%') : '<p class="hint">Auto follows the temperature and humidity targets.</p>'}
      <div class="list tight"><button class="lrow" data-act="shopcat" data-cat="fans"><span class="lic">${ic('plus')}</span><span class="ltx"><b>Bigger or quieter fan</b><small>opens the shop</small></span><span class="chev">›</span></button></div>`; }
    if (k === 'co2') return `${sheetHead('co2', 'CO₂')}<div id="ctllive"></div>${range('sco2', 'CO₂ target (lights on)', 400, 1500, 50, G.set.co2, ' ppm', 'stat:co2')}<p class="hint">Extra CO₂ only pays off with strong light and a fairly sealed tent: the controller slows the exhaust while it doses.</p>${devList(['co2'], 'climate', 'Buy CO₂ gear')}`;
    return '';
  }
  function ctlLive() {
    const el = $('#ctllive'); if (!el || !ctlKind) return;
    const R = G.room, p = sel(), env = p ? SIM.stageEnv(p) : null;
    const M = { temp: [R.t, ' °C', 1, env && [env.temp[0], env.temp[2], 10, 40]], rh: [R.rh, '%', 0, env && [env.rh[0], env.rh[1], 15, 95]], fan: [R.fan * 100, '%', 0, null], co2: [R.co2, ' ppm', 0, [800, 1200, 250, 1600]] }[ctlKind];
    if (!M) return;
    const st = ctlKind === 'temp' ? (R.heatW > 10 ? `Heater running, ${fmt(R.heatW)} W` : R.acW > 10 ? `AC cooling, ${fmt(R.acW)} W` : 'Holding with the exhaust fan') : ctlKind === 'rh' ? (R.humG > 5 ? `Humidifier adding ${fmt(R.humG)} g/h` : R.dehG > 5 ? `Dehumidifier removing ${fmt(R.dehG)} g/h` : `Plants releasing ${fmt(G.plants.reduce((a, q) => a + (q.transp || 0), 0))} g/h`) : ctlKind === 'fan' ? `${fmt(R.fan * 100)}% speed` : '';
    el.innerHTML = `<div class="bigval ${M[3] && guided() ? tone(M[0], M[3][0], M[3][1]) : ''}">${fmt(M[0], M[2])}<small>${M[1]}</small></div>${M[3] && guided() && p ? gauge(M[0], M[3][0], M[3][1], M[3][2], M[3][3], M[1], M[2]) : ''}<p class="sub">${st}${p && guided() ? ` · ideal for ${esc(shortName(SIM.species(p.sp)))} shown` : ''}</p>`;
  }
  function openCtl(k) { const fn = () => sheetCtl(k); fn.ctl = true; ctlKind = k; openSheet(fn); ctlLive(); }
  /* every warning leads to the control that fixes it */
  function fixFor(title) {
    const t = String(title);
    if (G && G.outdoor) { // outdoors there is no climate control: point at the garden gear that does the job
      if (/raided|animal/i.test(t)) return 'gshop:guard';
      if (/heat|too warm|scorch/i.test(t)) return 'gshop:shade';
      if (/cold|frost/i.test(t)) return 'gshop:cover';
      if (/humid|mildew|botrytis|damp|rot in|tipburn|vpd|wet weather/i.test(t)) return 'gshop:air';
      if (/^(aphid|caterpillar|spider|whitefly|thrips|slug|bird|fruit fl|rats)/i.test(t)) return 'gshop:pest';
    }
    if (/heat|cold|too warm/i.test(t)) return 'ctl:temp';
    if (/vpd|humid|mildew|botrytis|dry the air|air too dry|tipburn|rot in/i.test(t)) return 'ctl:rh';
    if (/light|wasted|flower\?|flip|too young|seedling/i.test(t)) return 'ptab:light';
    if (/burn|deficien|blossom|lockout|wilting|overwater|water|reservoir|root rot|suffocat/i.test(t)) return 'ptab:feed';
    if (/sucker|shape|pollinat|hermaph/i.test(t)) return 'ptab:train';
    if (/harvest/i.test(t)) return 'ptab:harvest';
    return '';
  }
  function doFix(f) {
    if (!f) return;
    const [k, v] = f.split(':');
    if (k === 'ctl') { openCtl(v); return; }
    if (k === 'gshop') { closeSheet(); gCat = v; gGroup = GARDEN.groupOf(v); openShop('garden'); return; }
    if (k === 'ptab') { closeSheet(); tab = 'plant'; drawer = true; plantingSlot = null; ptab = v; view(); const vw = $('#view'); vw.scrollTop = 0; }
  }

  /* ----- shop ----- */
  const SHOP_CATS = [['tents', 'Tents'], ['lights', 'Lights'], ['supp', 'Under-canopy & UV'], ['fans', 'Exhaust fans'], ...GEAR_CATS.map(([k, n]) => [k, n]), ['pots', 'Pots & media'], ['nutrients', 'Nutrients']];
  // the shop opens on the gear for where you are: tent, garden, nursery or kitchen. Other areas are one tap away.
  const SHOP_PLACES = [['tent', 'Tent', 'thermo'], ['garden', 'Garden', 'leaf'], ['nurs', 'Nursery', 'tray'], ['kitchen', 'Kitchen', 'flask']];
  let shopPlace = 'tent', tentCat = 'lights';
  const catPlace = c => c === 'garden' ? 'garden' : c === 'process' ? 'kitchen' : c === 'nurs' ? 'nurs' : 'tent';
  const placeCat = pl => pl === 'garden' ? 'garden' : pl === 'kitchen' ? 'process' : pl === 'nurs' ? 'nurs' : tentCat;
  function hereNow(prevTab) { return prevTab === 'nurs' ? 'nurs' : place === 'lab' || prevTab === 'proc' ? 'kitchen' : world === 'garden' ? 'garden' : 'tent'; }
  function openShop(pl, cat) { tab = 'shop'; drawer = true; plantingSlot = null; shopPlace = pl; shopCat = cat || placeCat(pl); if (pl === 'tent' && cat) tentCat = cat; $('#view').scrollTop = 0; syncWorld(); view(); }
  function shopList() {
    const tierOk = x => shopTier === 'All' || x.tier === shopTier;
    const it = (kind, x, sub, cost, owned, n) => row({ title: esc(x.name) + (x.tier && x.tier !== 'Budget' ? ' ' + pill(x.tier, x.tier === 'Pro' ? 'pro' : 'mid') : ''), sub: sub + ((t => t ? ` · <em class="wtag">${t}</em>` : '')(whyTag(kind, x))), right: owned ? pill('Owned', 'good') : locked(kind, x) ? pill(`${ic('lock')} Level ${locked(kind, x)}`, '') : n ? `${pill('× ' + n, 'good')} ${money(cost)}` : money(cost), rtone: owned ? '' : G.money >= cost ? 'price' : 'price dim', data: { info: `item:${kind}:${x.id}` } });
    if (shopCat === 'tents') return EQUIPMENT.tents.map(t => it('t', t, `${t.slots} sites · ${fmt(t.w * t.d, 2)} m² · ${t.h} cm tall`, t.cost, G.ownedTents.includes(t.id))).join('');
    if (shopCat === 'lights') {
      const sorter = { price: (a, b) => a.cost - b.cost, light: (a, b) => ppfdIn(b) - ppfdIn(a), eff: (a, b) => b.eff - a.eff, watts: (a, b) => a.watts - b.watts }[lSort] || ((a, b) => a.cost - b.cost);
      const brands = [...new Set(EQUIPMENT.lights.map(lBrand))];
      const head = `<div class="lfilt"><select id="lbrand"><option value="All">All brands</option>${brands.map(b => `<option value="${b}" ${lBrandSel === b ? 'selected' : ''}>${esc(LBRANDS[b] && /T5|Metal|Ceramic|HPS/.test(b) ? LBRANDS[b].tag : b)}${LBRANDS[b] ? ' · ' + esc(LBRANDS[b].tag) : ''}</option>`).join('')}</select><select id="lsort">${[['price', 'Cheapest first'], ['light', 'Most light'], ['eff', 'Most efficient'], ['watts', 'Lowest power']].map(([k, n]) => `<option value="${k}" ${lSort === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>${curLight() ? `<p class="sub">Arrows compare with the ${esc(curLight().name)} over site ${focus + 1}.</p>` : ''}`;
      return head + ['bars', 'board', 'tubes', 'hood'].map(k => { const l = EQUIPMENT.lights.filter(x => x.kind === k && tierOk(x) && (lBrandSel === 'All' || lBrand(x) === lBrandSel)).sort(sorter); return l.length ? `<h4 class="lh">${lightBadge(l[0])} ${{ bars: 'LED bar fixtures', board: 'LED boards & COBs', tubes: 'Fluorescent tubes', hood: 'HID: HPS & metal halide' }[k]}</h4>` + l.map(x => { const n = SIM.lightsOwned(G, x.id), lk = locked('l', x), on = curLight() && curLight().id === x.id; return `<button class="lrow lrowl ${on ? 'cur' : ''}" data-info="item:l:${x.id}">${lightBadge(x)}<span class="ltx"><b>${esc(x.name.replace(lBrand(x) + ' ', ''))}${x.tier && x.tier !== 'Budget' ? ' ' + pill(x.tier, x.tier === 'Pro' ? 'pro' : 'mid') : ''}${on ? ' ' + pill('In use', 'good') : ''}</b><small>${brandPill(lBrand(x))} ${x.watts} W · ${x.eff} µmol/J · ≈${fmt(ppfdIn(x))} PPFD</small><small class="dl">${lightDelta(x)}</small></span><span class="lrt ${G.money >= x.cost ? 'price' : 'price dim'}">${lk ? pill(`${ic('lock')} Level ${lk}`, '') : n ? `${pill('× ' + n, 'good')} ${money(x.cost)}` : money(x.cost)}</span><span class="chev">›</span></button>`; }).join('') : ''; }).join('');
    }
    if (shopCat === 'supp') return EQUIPMENT.supp.map(x => it('s', x, x.desc.split('.')[0], x.cost, (G.ownedSupp || []).includes(x.id))).join('');
    if (shopCat === 'fans') return EQUIPMENT.fans.filter(tierOk).map(f => it('f', f, `${f.cfm} CFM · ${fmt(f.cfm * 1.699 / (SIM.area(G) * SIM.tent(G).h / 100))} air changes/hour${f.ec ? ' · quiet EC' : ''}`, f.cost, G.ownedFans.includes(f.id))).join('');
    if (GEAR_CATS.some(x => x[0] === shopCat)) return EQUIPMENT.gear.filter(g => gearCat(g) === shopCat).map(g => it('g', g, esc(g.desc.split('.')[0]), g.cost, g.id in G.gear)).join('');
    if (shopCat === 'pots') return `<p class="sub">Containers and media are paid for when you plant.</p>` + EQUIPMENT.pots.map(p => row({ title: esc(p.name), sub: `${p.L} L${p.fabric ? ' · breathable fabric' : p.tray ? ' · shallow tray' : ''}`, right: '$' + p.cost, data: { info: 'pot:' + p.id } })).join('') + EQUIPMENT.media.map(m => row({ title: esc(m.name), sub: m.kind === 'hydro' ? `${m.res} L reservoir` : `holds ${fmt(m.whc * 100)}% water`, right: '$' + m.cost, data: { info: 'med:' + m.id } })).join('');
    if (shopCat === 'process') return `<p class="sub">Each machine runs one batch at a time. Tap for what it makes.</p>` + PROC.EQ.filter(e => (shopTier === 'All' || e.tier === shopTier)).map(e => { const own = PROC.owned(G, e.id), lk = !G.opt.sandbox && PROC.lvlFor(e) > level(); return row({ title: esc(e.name) + (e.tier !== 'Budget' ? ' ' + pill(e.tier, e.tier === 'Pro' ? 'pro' : 'mid') : ''), sub: esc(e.desc.split('. ')[0]), right: own ? pill(PROC.count(G, e.id) > 1 ? `Owned ×${PROC.count(G, e.id)}` : 'Owned', 'good') : lk ? pill(`${ic('lock')} Level ${PROC.lvlFor(e)}`, '') : money(e.cost), rtone: own ? '' : G.money >= e.cost ? 'price' : 'price dim', data: { info: 'peq:' + e.id } }); }).join('');
    if (shopCat === 'garden') return gardenShop();
    if (shopCat === 'nurs') return nursGear(false);
    if (shopCat === 'nutrients') {
      const brands = [...new Set(NUTS().map(n => n.brand))];
      return `${goalBar()}<select id="nbrand"><option>All</option>${brands.map(b => `<option ${b === nutBrand ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>` + (nutGoal && nutBrand === 'All' ? goalList(nutGoal, presetBrand) : NUTS().filter(n => (nutBrand === 'All' || n.brand === nutBrand) && (!nutGoal || nutGoals(n).includes(nutGoal))).sort((a, b) => nutGoal ? goalRank(a, nutGoal) - goalRank(b, nutGoal) : 0).map(n => ({ n, c: 1 }))).map(({ n, c }) => row({ title: esc(n.name), sub: `${c > 1 ? c + ' makers' : esc(n.brand)} · ${n.type} ${goalTags(n)}`, right: '$' + fmt(n.price * 1000) + '/L', data: { info: 'nut:' + n.id } })).join('');
    }
    return '';
  }
  function shopView() {
    shopPlace = catPlace(shopCat);
    const tiers = shopCat === 'lights' || shopCat === 'fans' || shopCat === 'process';
    const pseg = `<div class="seg shopat">${SHOP_PLACES.map(([k, n, icn]) => `<button data-shopat="${k}" class="${shopPlace === k ? 'on' : ''}">${ic(icn)}<span>${n}</span></button>`).join('')}</div>`;
    return `<div class="vhead"><h2>Shop · ${SHOP_PLACES.find(x => x[0] === shopPlace)[1]}</h2><span class="sub cash">${money(G.money)}</span></div>${pseg}
      ${shopPlace === 'tent' ? `<div class="chipbar">${SHOP_CATS.map(([k, n]) => `<button data-scat="${k}" class="${shopCat === k ? 'on' : ''}">${n}</button>`).join('')}</div>` : ''}
      ${tiers ? `<div class="seg" id="tiers">${['All', 'Budget', 'Mid-range', 'Pro'].map(t => `<button data-tier="${t}" class="${shopTier === t ? 'on' : ''}">${t}</button>`).join('')}</div>` : ''}
      <div class="list">${shopList()}</div>`;
  }


  /* ---------- shop: brand identity, light types, and comparing with what you have ---------- */
  const LBRANDS = {
    Lumora: { col: '#4fc3a1', tag: 'Value', sp: [255, 232, 220], spec: 'Full-spectrum white, 3500 K', what: 'Solid budget LEDs: honest numbers, basic drivers, 3-year warranty.' },
    Viridian: { col: '#e0565b', tag: 'Deep red', sp: [255, 205, 215], spec: 'White plus extra 660 nm deep red', what: 'Extra deep-red diodes push flowering: dense buds and fast bulking, with slightly more stretch.' },
    Photonix: { col: '#7b8cff', tag: 'Efficiency', sp: [250, 240, 235], spec: 'High-CRI white, 4000 K', what: 'Top-bin diodes and premium drivers: the most light per watt, so the least heat and power.' },
    Helios: { col: '#f2a93b', tag: 'Commercial', sp: [255, 225, 205], spec: 'White 3500 K plus red', what: 'Heavy-duty fixtures built for warehouses: high power, passive cooling, 5-year warranty.' },
    Kestrel: { col: '#b46bff', tag: 'UV + far-red', sp: [255, 210, 240], spec: 'White with UV-A and far-red channels', what: 'Separate UV-A and far-red channels: more resin and colour, and far-red speeds up the switch to flower.' },
    Brightfield: { col: '#9aa3ab', tag: 'Budget', sp: [255, 236, 226], spec: 'White 3000 K', what: 'Cheapest way into LED. Lower efficiency, so more heat and power for the same light.' },
    Arcadia: { col: '#4aa8e8', tag: 'Quiet', sp: [252, 238, 232], spec: 'Balanced white 3500 K', what: 'Fanless, dimmable to 10%, silent. A favourite for small tents in bedrooms.' },
    Solenne: { col: '#f06fa4', tag: 'Sunlight', sp: [255, 236, 214], spec: 'Sun-like full spectrum, 380–780 nm', what: 'Boutique "sunlight" spectrum with UV and far-red built in: natural colour you can see your plants by.' },
    T5: { col: '#8fd0ff', tag: 'Fluorescent', spec: 'Cool white tubes, 6500 K', what: 'Gentle, cool, blue-rich light: perfect for seedlings, clones, microgreens and leafy greens. Too weak to flower big plants.' },
    Metal: { col: '#c9d6ff', tag: 'Metal halide', spec: 'Blue-white HID, 4200 K', what: 'The classic veg bulb: punchy blue-white light for tight, compact plants. Hot.' },
    Ceramic: { col: '#e8e0ff', tag: 'CMH', spec: 'Ceramic metal halide, near-daylight 3100–4200 K, some UV', what: 'The best of the HIDs: sunlight-like spectrum with a little UV. Hot but very natural light.' },
    HPS: { col: '#ff9a3c', tag: 'HPS', spec: 'Amber sodium, 2000 K', what: 'The old flowering king: orange, red-heavy light that drives big buds but stretches plants and throws lots of radiant heat.' },
  };
  const lBrand = x => x.name.split(' ')[0];
  EQUIPMENT.lights.forEach(l => { const b = LBRANDS[lBrand(l)]; if (b && b.sp && (l.kind === 'board' || l.kind === 'bars')) l.spectrum = b.sp.slice(); });
  const KIND_ICO = {
    board: '<rect x="3.5" y="6" width="17" height="12" rx="1.5"/><path d="M7.5 9h1M11.5 9h1M15.5 9h1M7.5 12h1M11.5 12h1M15.5 12h1M7.5 15h1M11.5 15h1M15.5 15h1"/>',
    bars: '<path d="M4 4v16M9.3 4v16M14.6 4v16M20 4v16"/><path d="M3 4h18M3 20h18"/>',
    tubes: '<rect x="2.5" y="7" width="19" height="3" rx="1.5"/><rect x="2.5" y="14" width="19" height="3" rx="1.5"/>',
    hood: '<path d="M2.5 15C4 8 20 8 21.5 15z"/><circle cx="12" cy="16.5" r="2.2"/>',
  };
  const KIND_NAME = { board: 'LED board', bars: 'LED bars', tubes: 'Fluorescent', hood: 'HID lamp' };
  function lightBadge(l) { return `<span class="kbadge" style="--sp:rgb(${l.spectrum.join(',')})" title="${KIND_NAME[l.kind]}"><svg viewBox="0 0 24 24">${KIND_ICO[l.kind] || ''}</svg></span>`; }
  function brandPill(name) { const b = LBRANDS[name]; return b ? `<span class="brand" style="--bc:${b.col}">${esc(name === 'T5' || name === 'Metal' || name === 'Ceramic' || name === 'HPS' ? b.tag : name)}</span>` : ''; }
  const curLight = () => { const c = focusCell(); return c ? SIM.lightModel(c) : null; };
  const moTxt = v => (v >= 0 ? '+' : '−') + money(Math.abs(v)) + '/mo';
  function tentCond() { const F = byId(EQUIPMENT.fans, G.fan.id) || { cfm: 200 }, flow = F.cfm * 1.699 * Math.max(0.3, G.room.fan || 0.5) * 0.72 + 5; return 1206 * flow / 3600 + 6 * SIM.area(G) + 1; }
  // quick verdict chip for list rows
  function lightDelta(x) {
    const cur = curLight(); if (!cur || cur.id === x.id) return '';
    const d = (ppfdIn(x) / ppfdIn(cur) - 1) * 100, hrs = (focusCell() || { hours: 18 }).hours, cost = (x.watts - cur.watts) * hrs * 30 / 1000 * 0.15;
    return `<span class="delta ${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '▲' : '▼'} ${fmt(Math.abs(d))}% light</span><span class="delta ${cost <= 0 ? 'up' : 'down'}">${moTxt(cost)}</span>`;
  }
  function growRel(S, a, b) { const k = (S.growth && S.growth.isat) || 900, f = I => k * (1 - Math.exp(-I / k)); return f(b) / Math.max(1, f(a)); }
  // the big comparison: yours vs this one, and what it means for the plant
  function compareVs(kind, x) {
    const p = G.plants.find(q => q.slot === focus), S = p ? SIM.species(p.sp) : null, env = p ? SIM.stageEnv(p) : null;
    const rowsT = (a, b, rows) => `<div class="vsgrid"><div class="vsh"><span></span><b>${a}</b><b>${b}</b></div>${rows.map(([k, va, vb, better]) => `<div class="vsr"><span>${k}</span><em>${va}</em><em class="${better == null ? '' : better ? 'up' : 'down'}">${vb}${better == null ? '' : better ? ' ▲' : ' ▼'}</em></div>`).join('')}</div>`;
    const lists = (gain, loss) => `${gain.length ? `<div class="step good"><b>What it gives your plant</b><ul>${gain.map(t => `<li>${t}</li>`).join('')}</ul></div>` : ''}${loss.length ? `<div class="step warn"><b>What it costs or takes away</b><ul>${loss.map(t => `<li>${t}</li>`).join('')}</ul></div>` : ''}`;
    if (kind === 'l') {
      const c = focusCell(), cur = curLight(); if (!c || !cur) return `<div class="step info"><b>Site ${focus + 1} has no light yet</b><p>This would be its first light: about ${fmt(ppfdIn(x))} PPFD at 45 cm and full power.</p></div>`;
      if (cur.id === x.id) return `<div class="step good"><b>This is the light over site ${focus + 1}</b></div>`;
      const top = p ? SIM.potH(p) + p.height : 40, dist = Math.max(2, c.height - 10 - top), hrs = c.hours;
      const nowP = SIM.ppfdAt(SIM.cellPPFD45(G, c), dist), newP = SIM.ppfdAt(x.watts * (c.dim / 100) * x.eff * 0.9 / (SIM.cellArea(G) * 0.8), dist);
      const dQ = (x.watts * x.heat - cur.watts * cur.heat) * c.dim / 100, dT = dQ / tentCond(), cost = (x.watts - cur.watts) * c.dim / 100 * hrs * 30 / 1000 * 0.15;
      const bc = LBRANDS[lBrand(cur)] || {}, bx = LBRANDS[lBrand(x)] || {};
      const rows = [['Light at the plant now', fmt(nowP) + ' PPFD', fmt(newP) + ' PPFD', newP > nowP], ['Efficacy', cur.eff + ' µmol/J', x.eff + ' µmol/J', x.eff > cur.eff], ['Power', cur.watts + ' W', x.watts + ' W', x.watts < cur.watts],
        ['Heat into the tent', fmt(cur.watts * cur.heat * c.dim / 100) + ' W', fmt(x.watts * x.heat * c.dim / 100) + ' W', dQ < 0], ['Radiant heat on leaves', cur.radiant > 1 ? 'high' : cur.radiant > 0.5 ? 'medium' : 'low', x.radiant > 1 ? 'high' : x.radiant > 0.5 ? 'medium' : 'low', x.radiant < cur.radiant ? true : x.radiant > cur.radiant ? false : null],
        ['Running cost', money(cur.watts * c.dim / 100 * hrs * 30 / 1000 * 0.15) + '/mo', money(x.watts * c.dim / 100 * hrs * 30 / 1000 * 0.15) + '/mo', cost < 0], ['Spectrum', esc(bc.spec || ''), esc(bx.spec || ''), null], ['Price', '', money(x.cost), null]];
      const gain = [], loss = [];
      if (env) {
        const rel = growRel(S, nowP, newP), burn = env.ppfd[2];
        if (newP > nowP * 1.03) gain.push(newP > burn ? `More light, but ${fmt(newP)} PPFD is over the ${burn} that ${esc(shortName(S))} tolerates at this stage: dim it to about ${fmt(c.dim * burn * 0.9 / newP)}% or raise it.` : `About ${fmt((rel - 1) * 100)}% faster growth for ${esc(shortName(S))} at the same height and dimmer (light ${fmt(nowP)} → ${fmt(newP)}; it saturates near ${S.growth.isat}).`);
        if (newP < nowP * 0.97) loss.push(newP < env.ppfd[0] ? `Too little light for this stage: ${fmt(newP)} PPFD vs the ${env.ppfd[0]} minimum. Expect stretchy, thin growth and smaller yields.` : `About ${fmt((1 - rel) * 100)}% slower growth (${fmt(nowP)} → ${fmt(newP)} PPFD).`);
        if (newP > burn && newP <= nowP * 1.03) loss.push(`Risk of light bleaching at the current setting (${fmt(newP)} PPFD).`);
      }
      if (x.eff > cur.eff + 0.05) gain.push(`More light per watt: the same light for ${fmt((1 - cur.eff / x.eff) * 100)}% less power and heat.`);
      if (x.eff < cur.eff - 0.05) loss.push(`Less efficient: every unit of light costs ${fmt((cur.eff / x.eff - 1) * 100)}% more power and makes more heat.`);
      if (dT > 0.3) loss.push(`The tent runs about ${fmt(dT, 1)} °C warmer with your current fan${G.room.t + dT > (env ? env.temp[2] : 30) ? `, which pushes it past ${esc(shortName(S || { name: 'the plant' }))}'s comfort zone. You may need more exhaust or AC` : ''}.`);
      if (dT < -0.3) gain.push(`The tent runs about ${fmt(-dT, 1)} °C cooler.`);
      if (x.radiant > cur.radiant + 0.3) loss.push(`More radiant heat warms the leaves themselves (higher leaf VPD). Good in a cold room, but keep it further from the tops.`);
      if (cost < -0.5) gain.push(`Saves about ${money(-cost)} a month in power.`); else if (cost > 0.5) loss.push(`Costs about ${money(cost)} a month more to run at ${c.dim}% for ${hrs} h a day.`);
      if (x.kind === 'hood' && /HPS/.test(x.name)) loss.push('Amber, red-heavy light: plants stretch more between nodes; best in flower, poor for seedlings and greens.');
      if (lBrand(x) === 'Viridian') gain.push('Extra deep red helps flowers bulk; expect a touch more stretch.');
      if (lBrand(x) === 'Kestrel' || lBrand(x) === 'Solenne') gain.push('UV-A and far-red: more resin and colour, and a faster switch into flowering.');
      if (x.kind === 'tubes') gain.push('Cool, gentle light: ideal for seedlings, clones and leafy greens.');
      return `<h4 class="vstitle">Compared with your ${esc(cur.name)} on site ${focus + 1}</h4>${rowsT('Yours', 'This', rows)}${lists(gain, loss)}`;
    }
    if (kind === 'f') {
      const cur = byId(EQUIPMENT.fans, G.fan.id); if (!cur || cur.id === x.id) return cur ? `<div class="step good"><b>This is your exhaust fan</b></div>` : '';
      const vol = SIM.area(G) * SIM.tent(G).h / 100, ach = f => f.cfm * 1.699 / vol;
      const L = G.cells.filter(Boolean).map(SIM.lightModel), Q = G.cells.reduce((a, c) => { const l = c && SIM.lightModel(c); return a + (l ? l.watts * l.heat * c.dim / 100 : 0); }, 0) + 25;
      const condF = f => 1206 * (f.cfm * 1.699 * 0.8 * 0.72 + 5) / 3600 + 6 * SIM.area(G) + 1, dTc = Q / condF(cur), dTx = Q / condF(x);
      const rows = [['Airflow', cur.cfm + ' CFM', x.cfm + ' CFM', x.cfm > cur.cfm], ['Air changes per hour', fmt(ach(cur)), fmt(ach(x)), x.cfm > cur.cfm], ['Tent above room temp (lights on)', '+' + fmt(dTc, 1) + ' °C', '+' + fmt(dTx, 1) + ' °C', dTx < dTc], ['Motor', cur.ec ? 'EC, quiet' : 'AC', x.ec ? 'EC, quiet' : 'AC', x.ec && !cur.ec ? true : !x.ec && cur.ec ? false : null], ['Price', '', money(x.cost), null]];
      const gain = [], loss = [];
      if (dTx < dTc - 0.2) gain.push(`About ${fmt(dTc - dTx, 1)} °C cooler with the lights on, and humidity is cleared faster: less mould risk in flower.`);
      if (dTx > dTc + 0.2) loss.push(`About ${fmt(dTx - dTc, 1)} °C warmer with your lights, and humidity builds up more.`);
      if (ach(x) > 120) loss.push('Very strong for this tent: dries seedlings and clones out and makes CO₂ enrichment harder. Run it slow.');
      if (x.ec && !cur.ec) gain.push('EC motor: quieter, smoother speed control and cheaper to run.');
      return `<h4 class="vstitle">Compared with your ${esc(cur.name)}</h4>${rowsT('Yours', 'This', rows)}${lists(gain, loss)}`;
    }
    if (kind === 'g') {
      const k = gearKey(x), mine = EQUIPMENT.gear.filter(g => G.gear[g.id] && gearKey(g) === k && g.id !== x.id).sort((a, b) => (b.eff[k] || 0) - (a.eff[k] || 0))[0];
      if (!mine) return '';
      const v = g => g.eff[k] === 1 ? 'yes' : g.eff[k], unit = { hum: ' g/h', dehum: ' g/h', heat: ' W', ac: ' W' }[k] || '';
      const better = (x.eff[k] || 0) > (mine.eff[k] || 0);
      return `<h4 class="vstitle">Compared with your ${esc(mine.name)}</h4>${rowsT('Yours', 'This', [['Strength', v(mine) + unit, v(x) + unit, better], ['Price', '', money(x.cost), null]])}${lists(better ? [`${fmt(((x.eff[k] || 0) / Math.max(0.01, mine.eff[k] || 0) - 1) * 100)}% stronger: holds your target more easily on extreme days.`] : [], better ? [] : ['Weaker than what you already own; only worth it as a backup.'])}`;
    }
    return '';
  }

  /* ----- library & log ----- */
  function notesView() {
    return `<div class="seg segtop">${[['journal', 'Journal'], ['diary', 'Grow diary'], ['crew', 'Helper'], ['shows', 'Shows'], ['book', 'Recipes'], ['plants', `Plant guide · ${PLANTS.length}`]].map(([k, n]) => `<button data-notes="${k}" class="${notesTab === k ? 'on' : ''}">${n}</button>`).join('')}</div>${notesTab === 'plants' ? dbView() : notesTab === 'book' ? bookView() : notesTab === 'crew' ? crewView() : notesTab === 'shows' ? compsView() : notesTab === 'diary' && window.DIARY ? diaryView() : logView()}`;
  }
  /* ---------- recipe book: everything the kitchen can make, and nutrient mixes (built-in and your own) ---------- */
  let bookTab = 'kitchen', bookQ = '';
  const RWORKS = new Map();
  function recWorks(r) {
    if (RWORKS.has(r.id)) return RWORKS.get(r.id);
    const raw = [], seen = new Set(), prods = [];
    for (const S of PLANTS) { const fake = { sp: S.id, prod: null, tags: [...PROC.tagsOf(S)], q: 0.8, g: 1000, src: S.name }; let ok = false; try { ok = !!r.in(fake); } catch (e) { }
      if (ok) { const nm = shortName(S).toLowerCase(), k = nm.split(' ').pop(); if (!seen.has(k)) { seen.add(k); raw.push(nm); } } }
    for (const P of PROC.R) { if (P.id === r.id || P.as) continue; let ok = false; try { ok = !!r.in({ prod: P.id, tags: [], q: 0.8, g: 1000, sp: '', src: '' }); } catch (e) { } if (ok && !prods.includes(P.name)) prods.push(P.name); }
    const out = { raw, prods }; RWORKS.set(r.id, out); return out;
  }
  const hrsTxt = h => h >= 48 ? `${Math.round(h / 24)} days` : `${Math.round(h)} h`;
  function bookView() {
    const seg = `<div class="seg">${[['kitchen', 'Kitchen'], ['feed', 'Nutrient mixes']].map(([k, n]) => `<button data-book="${k}" class="${bookTab === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
    if (bookTab === 'feed') {
      const my = MAIN.mixes || [];
      const mixRow = (key, name, tank, note, why) => { const c = tankCalc(tank, 'ro'), goals = [...new Set(c.used.flatMap(nutGoals))].slice(0, 3);
        return row({ icon: 'flask', title: esc(name), sub: why ? `${esc(why)}<br>${goals.map(k => `<em class="wtag">${esc(NUT_GOALS.find(x => x[0] === k)[1])}</em>`).join(' ')}` : `${tank.map(t => { const n = byId(NUTS(), t.id); return n ? `${esc(n.name.split(' (')[0])} ${fmt(t.ml, 1)}` : ''; }).filter(Boolean).join(' · ')} mL/L${note ? ' · ' + esc(note) : ''}<br>${goals.map(k => `<em class="wtag">${esc(NUT_GOALS.find(x => x[0] === k)[1])}</em>`).join(' ')}`, right: `EC ${fmt(c.ec, 1)}`, cls: 'brow', data: { info: 'mix:' + key } }); };
      return `${seg}<p class="sub">Tap a mix to see what's in it and load it into a plant's tank. Save your own from any plant's Feed tab.</p>
        ${my.length ? `<h3>Your mixes</h3><div class="list">${my.map((m, i) => mixRow('my:' + i, m.name, m.tank, m.forSp ? 'made for ' + m.forSp : '')).join('')}</div>` : ''}
        <h3>Standard mixes</h3><div class="list">${PRESETS.map(P => mixRow('pre:' + P.id, P.name, presetTank(P.id, presetBrand), '', P.why)).join('')}</div>`;
    }
    const q = bookQ.trim().toLowerCase(), grps = [...new Set(PROC.R.map(r => r.grp))];
    const list = grps.map(gname => {
      const rs = PROC.R.filter(r => r.grp === gname && !r.as && !hidR(r)).filter(r => { if (!q) return true; const w = recWorks(r); return (r.name + ' ' + gname + ' ' + w.raw.join(' ') + ' ' + w.prods.join(' ')).toLowerCase().includes(q); });
      if (!rs.length) return '';
      return `<h4 class="lh">${esc(gname)} <small>${rs.length}</small></h4><div class="list">${rs.map(r => { const w = recWorks(r), st = recState(r), eqN = r.eq.map(g => PROC.eq(g[0]).name.split(',')[0]).join(' + ');
        const uses = w.prods.length && !w.raw.length ? 'from ' + w.prods.slice(0, 3).join(', ') : w.raw.length ? w.raw.slice(0, 4).join(', ') + (w.raw.length > 4 ? ` +${w.raw.length - 4} more` : '') : '';
        return row({ title: esc(r.name) + (r.in2 ? ' ' + pill('combo', 'mid') : ''), sub: `${esc(eqN)} · ${hrsTxt(r.hrs)} · keeps ${r.shelf >= 60 ? Math.round(r.shelf / 30) + ' months' : r.shelf + ' days'}${uses ? `<br>${ic('leaf')} ${esc(uses)}${r.in2 ? ` + ${esc(r.in2.label)}` : ''}` : ''}`, right: st[0] === 'good' ? pill('Make now', 'good') : st[2] === 'lock' ? pill(ic('lock') + ' machine', '') : '', cls: 'brow', data: { info: 'rec:' + r.id } }); }).join('')}</div>`;
    }).join('');
    const n = PROC.R.filter(r => !r.as && !hidR(r)).length;
    return `${seg}<input id="bookq" class="search" type="search" placeholder="Search ${n} recipes: jam, chilli, tea, wine…" value="${esc(bookQ)}" autocomplete="off"><div id="bookl">${list || '<p class="sub">No match.</p>'}</div>`;
  }
  function sheetMix(key) {
    const [k, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
    const P = k === 'pre' ? PRESETS.find(x => x.id === id) : null, M = k === 'my' ? (MAIN.mixes || [])[+id] : null; if (!P && !M) return '';
    const tank = P ? presetTank(P.id, presetBrand) : M.tank, water = P ? 'ro' : M.water || 'ro', c = tankCalc(tank, water), p = sel();
    const goals = [...new Set(c.used.flatMap(nutGoals))];
    return `${sheetHead('flask', esc(P ? P.name : M.name), P ? `Standard mix · ${P.kind === 'org' ? 'organic' : P.kind === 'min' ? esc(presetBrand) : 'single product'}` : `Your mix · ${esc(WATER[water].name)}`)}
      ${P ? `<p class="mixwhy1">${esc(P.why)}</p>` : ''}
      ${goals.length ? `<div class="chips">${goals.map(g => (x => `<span>${ic(x[2])} ${esc(x[1])}</span>`)(NUT_GOALS.find(y => y[0] === g))).join('')}</div>` : ''}
      <div class="list tight">${tank.map(t => { const n = byId(NUTS(), t.id); return n ? row({ icon: 'drop', title: esc(n.name), sub: esc(nutRole(n) || n.brand), right: `${fmt(t.ml, 1)} mL/L`, data: { info: 'nut:' + n.id } }) : ''; }).join('')}</div>
      <div class="specs"><div><span>Strength in ${esc(WATER[water].name)}</span><b>EC ${fmt(c.ec, 2)}</b></div><div><span>pH before adjusting</span><b>${fmt(c.rawPh, 1)}</b></div><div><span>Cost</span><b>$${fmt(c.cost * 10, 2)} per 10 L</b></div><div><span>N · P · K · Ca/Mg</span><b>${['n', 'p', 'k', 'ca'].map(x => fmt(c.mix[x] * 100)).join(' · ')}%</b></div></div>
      ${P ? '<p class="sub">Loading scales the base nutrients to the strength the plant wants right now.</p>' : ''}
      ${p ? `<button class="btn pri wide" data-loadmix="${esc(key)}">Load into ${esc(pName(p, SIM.species(p.sp)))} (site ${p.slot + 1})</button>` : '<p class="sub">Select a plant to load this into its tank.</p>'}
      ${M ? `<button class="btn ghost wide warnb" data-delmix="${+id}">Delete this mix</button>` : ''}`;
  }
  function loadMix(key, p) {
    const f = ensureTank(p), env = SIM.stageEnv(p), k = key.slice(0, key.indexOf(':')), id = key.slice(key.indexOf(':') + 1);
    f.why = null; f.pre = k === 'pre' ? id : null;
    if (k === 'pre') { f.tank = presetTank(id, presetBrand); scaleTank(f, (env.ec[0] + env.ec[1]) / 2); return PRESETS.find(x => x.id === id).name; }
    const M = (MAIN.mixes || [])[+id]; if (!M) return null; f.tank = M.tank.map(t => ({ ...t })); f.water = M.water || f.water; if (M.ph) f.ph = M.ph; return M.name;
  }
  function dbView() {
    const list = filterPlants(dbCat, dbQ);
    return `<p class="sub">Every plant in the game: tap one for how it grows${guided() ? '' : hard() ? ' and your grow log for it' : ' and what your notebook says about it'}.</p>
      <input id="dbq" class="search" type="search" placeholder="Search the library" value="${esc(dbQ)}" autocomplete="off">
      ${dbQ ? '' : catBar(dbCat, 'dcat')}
      <div class="list">${list.slice(0, 120).map(S => { const [dl, dt] = difficulty(S); return row({ title: esc(S.name), sub: esc((traitLine(S) ? traitLine(S) + ' · ' : '') + timeToHarvest(S)), right: closed(S) ? lockPill(S) : pill(dl, dt), data: { info: 'plant:' + S.id } }); }).join('')}</div>`;
  }
  function logView() {
    const hv = G.harvests.slice(0, 20);
    const BG = window.ORDERS ? ORDERS.BADGES : [], got = MAIN.badges || {};
    const badgeRow = BG.length ? `<h3>Badges <small>${Object.keys(got).length} of ${BG.length}</small></h3><div class="badges">${BG.map(b => `<div class="bdg ${got[b[0]] ? 'on' : ''}" title="${esc(b[2])}">${ic(got[b[0]] ? 'star' : 'lock')}<b>${esc(b[1])}</b><small>${got[b[0]] ? 'day ' + got[b[0]] : esc(b[2])}</small></div>`).join('')}</div>` : '';
    return `${careerCard(true)}${badgeRow}<div class="mixsum"><div class="mstat"><b>${money(G.earned)}</b><span>sales</span></div><div class="mstat"><b>${money(G.kwh * 0.15)}</b><span>power</span></div><div class="mstat"><b>${money(G.nutSpend || 0)}</b><span>nutrients</span></div></div>
      ${hv.length ? `<h3>Harvests</h3><div class="scroll"><table><thead><tr><th>Day</th><th>Crop</th><th>Yield</th><th>Grade</th><th>Sold</th></tr></thead><tbody>${hv.map(h => `<tr><td>${day(h.h)}</td><td>${esc(h.sp.split(' (')[0])}</td><td>${fmt(h.grams, h.grams < 10 ? 2 : 0)} ${esc(h.unit)}</td><td>${h.grade}</td><td>${money(h.value)}</td></tr>`).join('')}</tbody></table></div>` : ''}
      <h3>Settings</h3>
      <div class="list">${row({ icon: 'gear', title: 'Settings', sub: 'Graphics detail, Inspect looks, sound, music, mode', data: { settings: 1 } })}${row({ icon: 'info', title: 'How to play', data: { info: 'welcome' } })}${hard() ? '' : row({ icon: 'leaf', title: 'Reading the leaves', sub: 'What each symptom means, before you are warned', data: { info: 'leaves' } })}</div>
      <h3>Events</h3><div class="seg logf">${[['', 'All'], ['t', 'Tent'], ['g', 'Garden'], ['n', 'Nursery']].map(([k, n]) => `<button class="${logF === k ? 'on' : ''}" data-logf="${k}">${n}</button>`).join('')}</div><div class="log" id="loglist"></div>
      <div class="actions"><button class="btn warnb" data-act="reset">Start a new room</button></div>`;
  }
  /* ---------- settings ---------- */
  // v1.45 text size for panels and sheets (a device setting, not part of a save)
  const tzNow = () => { try { return localStorage.getItem('growroom.tz') || '1'; } catch (e) { return '1'; } };
  const tzApply = () => document.documentElement.style.setProperty('--tz', tzNow());
  tzApply();
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-tz]'); if (!b) return; try { localStorage.setItem('growroom.tz', b.dataset.tz); } catch (er) { } tzApply(); if (sheetFn) renderSheet(true); });
  // v1.55 Inspect looks: saved on this device, not in the save, because what runs well depends on the phone. The cheap ones start on, camera blur starts off
  const LOOK0 = { rim: true, back: true, spark: true, reveal: true, mood: 'studio', blur: 'off' }, LOOKM = { studio: 'Studio', golden: 'Golden hour', grow: 'Grow light' };
  const looksNow = () => { try { return Object.assign({}, LOOK0, JSON.parse(localStorage.getItem('growroom.looks') || '{}')); } catch (e) { return Object.assign({}, LOOK0); } };
  const looksApply = () => { if (window.PLANT3D && PLANT3D.inspectLook) PLANT3D.inspectLook(looksNow()); };
  function looksSet(o) { try { localStorage.setItem('growroom.looks', JSON.stringify(Object.assign(looksNow(), o))); } catch (e) { } looksApply(); }
  looksApply();
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-look],[data-lookv]'); if (!b) return;
    if (b.dataset.look) { const k = b.dataset.look, on = !looksNow()[k]; looksSet({ [k]: on }); b.classList.toggle('on', on); }
    else { const [k, v] = b.dataset.lookv.split(':'); looksSet({ [k]: v }); if (sheetFn) renderSheet(true); }
  });
  function looksView() {
    const L = looksNow(), heavy = window.PLANT3D && PLANT3D.lookHeavy;
    const tg = (k, t, sub) => `<div class="lrow sw"><span class="ltx"><b>${t}</b><small>${sub}</small></span><button class="tog ${L[k] ? 'on' : ''}" data-look="${k}" aria-label="${t}"></button></div>`;
    const sg = (k, t, sub, o) => `<div class="lrow"><span class="ltx"><b>${t}</b><small>${sub}</small></span><span class="seg">${o.map(([v, n]) => `<button class="${L[k] === v ? 'on' : ''}" data-lookv="${k}:${v}">${n}</button>`).join('')}</span></div>`;
    return `<div class="ssec"><h4>Inspect looks</h4></div>
      <div class="list looks">${sg('mood', 'Light mood', 'Also on the lamp button inside Inspect', Object.entries(LOOKM))}
      ${tg('rim', 'Rim light', 'Light from behind outlines the plant and its frost')}
      ${tg('back', 'Colour backdrop', 'A soft glow behind the plant, matched to its colour')}
      ${tg('spark', 'Frost sparkle', 'A few resin heads flash as you turn a frosty plant')}
      ${tg('reveal', 'Slow reveal', 'The camera glides in as the lights come up. Rests when Plants sway is off.')}
      ${sg('blur', 'Camera blur', `Keeps what you look at sharp and softens the rest, like a macro photo. ${heavy ? 'Heavy for this device: When still is the safer pick.' : 'The heaviest look. When still only blurs once the camera stops.'}`, [['off', 'Off'], ['still', 'When still'], ['on', 'Always']])}</div>`;
  }
  function settingsView() {
    const o = G.opt || {}, vol = Math.round((o.vol != null ? o.vol : 0.7) * 100), mv = Math.round((o.musVol != null ? o.musVol : 1) * 100);
    const tog = (key, title, sub, inv) => `<div class="lrow sw"><span class="ltx"><b>${title}</b><small>${sub}</small></span><button class="tog ${(inv ? !o[key] : !!o[key]) ? 'on' : ''}" data-opt="${key}"${inv ? ' data-inv="1"' : ''} aria-label="Toggle"></button></div>`;
    const slider = (id, title, sub, v) => `<div class="lrow"><span class="ltx"><b>${title}</b><small>${sub}</small></span><input type="range" id="${id}" min="0" max="100" step="5" value="${v}" style="width:42%"></div>`;
    return `${sheetHead('gear', 'Settings', 'Graphics, sound and how the game plays')}
      <div class="list">${row({ icon: 'info', title: `Version ${APP_VERSION}`, sub: `${APP_BUILD} · ${verMsg || 'Tap to check for updates'}`, data: { act: 'ver' } })}${row({ icon: 'eye', title: 'Photo mode', sub: 'Hide the interface and save a picture of your grow', data: { act: 'photomode' } })}${row({ icon: 'cam', title: 'Share a montage', sub: 'A short video or picture of your plants, made on this device', data: { reel: '' } })}</div>
      <div class="ssec"><h4>Difficulty</h4></div>
      <div class="list"><div class="lrow"><span class="lic">${ic('heart')}</span><span class="ltx"><b>${SIM.DIFF[G.opt.diff || 'real'].name}</b><small>${SIM.DIFF[G.opt.diff || 'real'].desc}</small></span><span class="seg">${Object.entries(SIM.DIFF).filter(([k]) => k !== 'relaxed' || !hard()).map(([k, v]) => `<button class="${(G.opt.diff || 'real') === k ? 'on' : ''}" data-diff="${k}">${v.name}</button>`).join('')}</span></div></div>
      <div class="ssec"><h4>Reading</h4></div>
      <div class="list"><div class="lrow"><span class="lic">${ic('eye')}</span><span class="ltx"><b>Text size</b><small>Makes the menus and panels bigger. Saved on this device.</small></span><span class="seg">${[['1', 'Normal'], ['1.15', 'Large'], ['1.3', 'Larger']].map(([v, n]) => `<button class="${tzNow() === v ? 'on' : ''}" data-tz="${v}">${n}</button>`).join('')}</span></div></div>
      <div class="ssec"><h4>Graphics</h4></div>
      <div class="list">${tog('roomLo', 'Full plant detail in the room', 'Every calyx, pistil, foxtail and fruit, as in Inspect. Turn off for a lighter room on older phones; Inspect always stays full detail.', true)}
      ${tog('noAutoGfx', 'Automatic graphics', 'Lowers detail by itself if the room runs slowly on this device', true)}
      ${tog('still', 'Plants sway', 'Gentle movement in the fan\'s airflow. Off saves battery.', true)}</div>
      ${looksView()}
      <div class="ssec"><h4>Sound</h4></div>
      <div class="list">${tog('nofx', 'Sound effects', 'Snips, bends, ties, watering, spraying, planting', true)}
      ${tog('noamb', 'Ambience', 'Fan rush, clip fan, wind, rain, birds and crickets outdoors', true)}
      ${tog('nomus', 'Music', 'The theme song on the title screen, then a slow, very quiet score', true)}
      ${slider('sndvol', 'Master volume', 'Sound starts after your first tap', vol)}
      ${slider('musvol', 'Music volume', 'Relative to the master volume', mv)}</div>
      <div class="ssec"><h4>Gameplay</h4></div>
      <div class="list">${tog('live', 'Real-time clock', 'Time keeps running while the app is closed. Forget your plants and they suffer')}${tog('remind', 'Care reminders', hard() ? 'One nudge a day to look in. It never says why' : 'A notification before a plant needs water or help')}${hard() ? '' : tog('autopause', 'Pause when a plant needs me', 'Stops time on new problems, dry pots, or a crop that\'s ready')}${''}
      ${isStory(MAIN) ? `<div class="lrow"><span class="ltx"><b>Story</b><small>${guided() ? 'Played with full guidance' : 'Ideal ranges hidden'}. Guided and Hardcore are for Free play.</small></span></div>` : `<div class="lrow"><span class="ltx"><b>Free play: ${guided() ? 'Guided' : 'Hardcore'}</b><small>${guided() ? 'Ideal ranges, early warnings and advice' : 'Readings only. Nothing tells you what is wrong'}</small></span><span class="seg">${[['guided', 'Guided'], ['grower', 'Hardcore']].map(([k, n]) => `<button class="${(guided() ? 'guided' : 'grower') === k ? 'on' : ''}" data-setmode="${k}">${n}</button>`).join('')}</span></div>`}
      ${window.STRAINS && !G.opt.sandbox ? `<div class="lrow sw"><span class="ltx"><b>Seeds open as you go</b><small>${STRAINS.on(MAIN) ? 'Levels, friends, patients and family trees open new strains' : 'Every seed is open. Switch on to collect them; you keep all you have grown'}</small></span><button class="tog ${STRAINS.on(MAIN) ? 'on' : ''}" data-seedmode="1" aria-label="Toggle"></button></div>` : ''}</div>
      ${devUnlocked() ? `<div class="ssec"><h4>Developer</h4></div><div class="list">${row({ icon: 'bolt', title: 'Developer tools', sub: devOn() ? 'On for this save: money, levels, time skip, instant lab' : MAIN.devEver ? 'Off · this is a test save' : 'Off · turning it on marks this save as a test save', data: { act: 'devtools' } })}</div>` : ''}
      <div class="ssec"><h4>Help</h4></div>
      <div class="list">${row({ icon: 'info', title: 'How to play', data: { info: 'welcome' } })}${hard() ? '' : row({ icon: 'leaf', title: 'Reading the leaves', sub: 'What each symptom means, before you are warned', data: { info: 'leaves' } })}</div>
      <div class="ssec"><h4>Your game</h4></div>
      <div class="list">${row({ icon: 'star', title: 'Main menu', sub: 'Continue, new game, or switch save slot', data: { act: 'mainmenu' } })}${row({ icon: 'box', title: 'Back up my game', sub: 'Download a save file you can keep or move to another phone or computer', data: { act: 'exportsave' } })}
      ${row({ icon: 'plus', title: 'Load a save file', sub: 'Replaces the current game with a backup', data: { act: 'importsave' } })}
      ${row({ icon: 'leaf', title: 'Copy save as text', sub: 'For pasting into a message or note', data: { act: 'copysave' } })}
      <div class="lrow col"><span class="ltx"><b>Paste a save</b><small>Paste the text from "Copy save as text" and tap Load</small></span><div class="pastebox"><input id="savepaste" placeholder="Paste save text here" autocomplete="off"><button class="btn sm" data-act="pastesave">Load</button></div></div>
      ${row({ icon: 'leaf', title: 'Share I Said I\'m a Herbalist', sub: 'Send the game link to a friend', data: { act: 'share' } })}
      ${installable() ? row({ icon: 'sprout', title: 'Install the app', sub: installHint(), data: { act: 'install' } }) : ''}</div>
      <div class="actions"><button class="btn warnb" data-act="reset">Start a new room</button></div>`;
  }
  /* ---------- save backup + install ---------- */
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function installable() { return !standalone() && (installEvt || isIOS() || /Android/.test(navigator.userAgent)); }
  function installHint() { return installEvt ? 'Adds I Said I\'m a Herbalist to your home screen; it then opens full screen and works offline' : isIOS() ? 'In Safari: tap Share, then "Add to Home Screen"' : 'In Chrome: open the ⋮ menu, then "Add to Home screen" or "Install app"'; }
  function saveText() { save(); return 'GROWROOM1:' + btoa(unescape(encodeURIComponent(JSON.stringify(MAIN)))); }
  function loadSaveObj(g) {
    if (!g || g.v !== 3 || !g.opt || !Array.isArray(g.plants)) { toast('That is not a save from this game.', 'bad'); return false; }
    try { localStorage.setItem(slotKey(curSlot), JSON.stringify(g)); sessionStorage.setItem('growroom.enter', '1'); } catch (e) { toast('Could not store the save on this device.', 'bad'); return false; }
    holdSave = true; toast(`Loading day ${day(g.hour)}…`, 'good'); setTimeout(() => location.reload(), 300); return true;
  }
  function parseSave(txt) {
    txt = (txt || '').trim();
    try { if (txt.startsWith('GROWROOM1:')) return JSON.parse(decodeURIComponent(escape(atob(txt.slice(10))))); return JSON.parse(txt); } catch (e) { return null; }
  }
  function exportSave() {
    const blob = new Blob([JSON.stringify(MAIN)], { type: 'application/json' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `herbalist-day${day(MAIN.hour)}.json`; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); toast('Save file downloaded.', 'good');
  }
  function importSave() {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json,text/plain';
    inp.onchange = () => { const f = inp.files && inp.files[0]; if (!f) return; f.text().then(t => loadSaveObj(parseSave(t))); };
    inp.click();
  }
  function openSettings() { const fn = () => settingsView(); openSheet(fn); }
  let logF = '';
  const logWhere = l => l.w || (/garden|outdoor/i.test(l.text) ? 'g' : /^Nursery/.test(l.text) ? 'n' : 't');
  function logList() { const el = $('#loglist'); if (el) el.innerHTML = MAIN.log.filter(l => !logF || logWhere(l) === logF).slice(0, 60).map(l => `<p class="${l.level}"><time>D${day(l.h)} ${hhmm(l.h)}${logF ? '' : ` · ${{ t: 'tent', g: 'garden', n: 'nursery' }[logWhere(l)]}`}</time>${esc(l.text)}</p>`).join('') || '<p class="sub">Nothing here yet.</p>'; }

  /* ---------- explain cards ---------- */
  function sheetStat(key) {
    const S0 = GD.stats[key]; if (!S0) return '';
    const p = sel(), env = p ? SIM.stageEnv(p) : null, R = G.room, c = C();
    let cur = '', g = '';
    if (p && env) {
      const Sp = SIM.species(p.sp), [plo, phi] = Sp.ph[p.mk], wf = p.rz.water / p.rz.cap;
      const M = {
        temp: [R.t, env.temp[0], env.temp[2], 10, 40, ' °C', 1], rh: [R.rh, env.rh[0], env.rh[1], 15, 95, '%', 0], vpd: [p.vpd, env.vpd[0], env.vpd[1], 0, 2.5, ' kPa', 2],
        ppfd: [p.ppfd, env.ppfd[0], env.ppfd[1], 0, Math.max(1500, env.ppfd[2] * 1.2), '', 0], ec: [SIM.rzEC(p), env.ec[0], env.ec[1], 0, 4, '', 1], ph: [p.rz.ph, plo, phi, 4, 8, '', 1],
        moisture: [wf * 100, p.mk === 'soil' ? 35 : 45, p.mk === 'soil' ? 85 : 95, 0, 100, '%', 0], co2: [R.co2, 400, c.co2 ? 1200 : 450, 250, 1600, ' ppm', 0], dist: [p.dist || 0, 25, 60, 0, 120, ' cm', 0],
        health: [p.health, 80, 100, 0, 100, '%', 0], dli: [p.dli, env.ppfd[0] * cellHours(p.slot) * 0.0036, env.ppfd[1] * cellHours(p.slot) * 0.0036, 0, 70, '', 0]
      }[key];
      if (M && hard()) { M[1] = M[2] = null; if (key === 'health') return ''; }
      else if (M && !guided() && !['health', 'moisture'].includes(key)) { const nr = noteRange(p, key); if (nr) { M[1] = nr[0]; M[2] = nr[1]; } else { M[1] = M[2] = null; } }
      if (M && M[1] == null) { cur = `<div class="bigval">${fmt(M[0], M[6])}<small>${M[5]}</small></div>${hard() ? '' : `<p class="sub">You haven't learned what this plant likes here yet. Watch how it responds; good days are written into your notebook.</p>`}`; }
      else if (M) { cur = `<div class="bigval ${tone(M[0], M[1], M[2])}">${fmt(M[0], M[6])}<small>${M[5]}</small></div>`; g = gauge(M[0], M[1], M[2], M[3], M[4], M[5], M[6]); }
      if (key === 'ec' && !c.ec) { cur = '<div class="sub">You can\'t read root EC without an EC meter (Shop › Sensors & control).</div>'; g = ''; }
    }
    const fixMap = G.outdoor ? { temp: 'gshop:shade', rh: 'gshop:air', vpd: 'gshop:air', ppfd: 'ptab:light', dli: 'ptab:light', ec: 'ptab:feed', ph: 'ptab:feed', moisture: 'ptab:feed' } : { temp: 'ctl:temp', rh: 'ctl:rh', vpd: 'ctl:rh', ppfd: 'ptab:light', dli: 'ptab:light', dist: 'ptab:light', co2: c.co2 ? 'ctl:co2' : '', ec: 'ptab:feed', ph: 'ptab:feed', moisture: 'ptab:feed', watts: '' };
    const fixBtn = fixMap[key] ? `<button class="btn pri wide" data-fix="${fixMap[key]}">${fixMap[key].startsWith('ctl') ? 'Adjust' : fixMap[key].startsWith('gshop') ? 'Garden gear for this' : 'Open the ' + (G.outdoor && fixMap[key] === 'ptab:light' ? 'Sun' : fixMap[key].split(':')[1]) + ' tab'}</button>` : '';
    const ttl = `${S0.title}${p && env ? ` <small>· ${esc(shortName(SIM.species(p.sp)))}, ${stName(p).toLowerCase()}</small>` : ''}`;
    return `${sheetHead({ temp: 'thermo', rh: 'drop', vpd: 'wind', ppfd: 'sun', dli: 'clock', co2: 'co2', ec: 'flask', ph: 'flask', moisture: 'drop', health: 'heart', dist: 'ruler', watts: 'bolt', transp: 'leaf', trich: 'star' }[key] || 'leaf', ttl)}${cur}${g}${fixBtn}${sec('What it is', esc(S0.what))}${hard() ? '' : sec('Why it matters', esc(S0.why)) + sec('How to control it', esc(G.outdoor && OUT_HOW[key] ? OUT_HOW[key] : S0.how))}`;
  }
  // outdoors you steer the weather with gear, not set points
  const OUT_HOW = {
    temp: 'Outdoors you cannot set the temperature. Shade cloth and a misting fan cool hot afternoons; fleece, cloches and greenhouses hold warmth on cold nights; mulch evens out the roots. Plants can also move indoors.',
    rh: 'Outdoor humidity is the weather. Fans dry the leaves after rain and on still nights, a rain shelter keeps buds and fruit dry, and spacing and pruning let air through. Greenhouses trap damp: fans or an exhaust fan clear it.',
    vpd: 'Outdoors, leaf VPD follows the weather. Shade and misting lower it on hot, dry days; fans and pruning help leaves dry out in damp weather.',
  };
  // the training kit: what you own for cutting, tying and holding up, and how each one differs
  const KIT_SLOT = { cut: ['Cutting', 'scissors', 'Topping, FIM, pinching, pruning'], tie: ['Ties', 'leaf', 'LST and supercropping'], sup: ['Supports', 'ruler', 'Staking, cages, trellis'] };
  function kitLine(slot, id) { const d = SIM.KIT[slot][id] || SIM.KIT[slot].none; if (slot === 'cut') return `heals ${d.soft < 1 ? fmt((1 - d.soft) * 100) + '% faster' : fmt((d.soft - 1) * 100) + '% slower'} on soft stems, ${d.wood < 1 ? fmt((1 - d.wood) * 100) + '% faster' : fmt((d.wood - 1) * 100) + '% slower'} on woody${d.tear ? `, ${fmt(d.tear * 100)}% tear risk` : ''}`; if (slot === 'tie') return `LST +${fmt(d.tops * 100)}% yield, ${fmt((1 - d.h) * 100)}% shorter${d.snap ? `, ${fmt(d.snap * 100)}% snap risk` : ''}${d.bite ? `, ${fmt(d.bite * 100)}% chance it bites in` : ''}${d.gentle ? ', never damages' : ''}${d.pots ? ', pots only' : ''}`; return d.bloom ? `+${fmt(d.bloom * 100)}% buds in flower` : d.fruit ? `+${fmt(d.fruit * 100)}% fruit` : d.vine ? `+${fmt(d.vine * 100)}% on climbers` : 'stops flopping'; }
  function kitView(p, tlist) {
    const K = SIM.tkit(G), used = new Set(tlist.map(k => SIM.toolFor(G, p, k)).filter(Boolean).map(t => t.slot));
    if (!used.size) return '';
    return `<h3>Your training kit <small>tools change the result</small></h3><div class="list">${['cut', 'tie', 'sup'].filter(sl => used.has(sl)).map(sl => { const ids = Object.keys(K[sl]), cur = SIM.toolFor(G, p, tlist.find(k => (SIM.toolFor(G, p, k) || {}).slot === sl)), [nm, icn, what] = KIT_SLOT[sl];
      return ids.length ? `<label class="lrow">${ic(icn)}<span class="ltx"><b>${nm}: ${esc(cur.name)}</b><small class="wrap">${what} · ${kitLine(sl, cur.id)}</small></span>${ids.length > 1 ? `<select data-kitpick="${sl}">${ids.map(i => `<option value="${i}" ${cur.id === i ? 'selected' : ''}>${esc(K[sl][i])}</option>`).join('')}</select>` : ''}</label>` : row({ icon: icn, title: `${nm}: ${sl === 'cut' ? 'fingers and kitchen scissors' : sl === 'tie' ? 'garden string' : 'nothing'}`, sub: `${what} · ${sl === 'sup' ? 'buy stakes, yo-yos or cages to support plants' : kitLine(sl, 'none')}. Better tools in the shop.`, tone: 'warn', data: { kitshop: sl } }); }).join('')}</div>`;
  }
  function sheetTrain(k) {
    const p = sel(), T = SIM.TRAIN[k], g = GD.train[k] || {};
    const ht = handFor(k), byH = ht && p && SIM.handOk(p) && SIM.handTools(p).includes(ht) && handCan(p, ht) && window.PLANT3D && PLANT3D.ok;
    const ok = p && T.ok(p, G), fx = p ? SIM.trainFx(G, p, k) : null;
    return `${sheetHead(k === 'pollinate' ? 'star' : ['lst', 'scrog', 'supercrop', 'stake'].includes(k) ? 'leaf' : 'scissors', esc(T.label))}
      ${g.what ? sec('What you do', esc(g.what)) : ''}${g.when ? sec('When', esc(g.when)) : ''}${g.effect ? sec('What it does', esc(g.effect)) : ''}${g.risk ? sec('Cost and risk', esc(g.risk)) : ''}
      ${fx && fx.tool ? `<div class="step ${fx.tool.id === 'none' ? 'warn' : 'info'}"><b>With your ${esc(fx.tool.name.toLowerCase())}</b><ul>${fx.lines.map(t => `<li>${esc(t)}</li>`).join('')}</ul>${Object.keys(fx.tool.own).length > 1 ? `<label class="lrow"><span class="ltx"><small>Use a different ${fx.tool.slot === 'cut' ? 'cutter' : fx.tool.slot === 'tie' ? 'tie' : 'support'}</small></span><select data-kitpick="${fx.tool.slot}">${Object.keys(fx.tool.own).map(i => `<option value="${i}" ${fx.tool.id === i ? 'selected' : ''}>${esc(fx.tool.own[i])}</option>`).join('')}</select></label>` : fx.tool.id === 'none' ? `<button class="btn ghost wide" data-kitshop="${fx.tool.slot}">${ic('box')} Shop for better tools</button>` : ''}</div>` : ''}
      ${byH ? `<button class="btn pri wide" data-hand="start" data-htool="${ht}">${ic('scissors')} Do it by hand</button>` : ''}
      ${p ? `<button class="btn ${byH ? '' : 'pri '}wide" data-train="${k}" ${ok ? '' : 'disabled'}>${ok ? (byH ? 'Do it for me' : `${esc(T.label)} now`) : 'Not available right now'}</button>${ok ? '' : `<p class="sub">${esc(T.desc)}</p>`}` : ''}`;
  }
  function itemSpecs(kind, x) {
    if (kind === 'l') return [['Power', x.watts + ' W'], ['Efficacy', x.eff + ' µmol/J'], ['Light output', fmt(x.watts * x.eff) + ' µmol/s'], ['PPFD over one pot at 45 cm', '≈' + fmt(ppfdIn(x))], ['Radiant heat', x.radiant > 1 ? 'high' : x.radiant > 0.5 ? 'moderate' : 'low'], ['Power, 18 h a day', money(x.watts * 18 * 30 / 1000 * 0.15) + '/month']];
    if (kind === 'f') return [['Airflow', x.cfm + ' CFM'], ['Air changes/hour in your tent', fmt(x.cfm * 1.699 / (SIM.area(G) * SIM.tent(G).h / 100))], ['Motor', x.ec ? 'EC: quiet, efficient, smooth speed control' : 'AC: louder, steps in speed']];
    if (kind === 't') return [['Footprint', `${x.w} × ${x.d} m (${fmt(x.w * x.d, 2)} m²)`], ['Height', x.h + ' cm'], ['Plant sites', x.slots], ['LED per pot for ≈700 PPFD', `≈${fmt(700 * x.w * x.d / x.slots * 0.8 / 0.9 / 2.8)} W`]];
    if (kind === 's') return [['Power', x.watts + ' W'], ['Type', x.kind === 'under' ? 'under-canopy inter-lighting' : x.kind === 'uv' ? 'ultraviolet' : 'far-red']];
    if (kind === 'g') { const e = x.eff, o = []; if (e.hum) o.push(['Adds moisture', e.hum + ' g/h']); if (e.dehum) o.push(['Removes moisture', e.dehum + ' g/h'], ['Heat while running', e.dehumW + ' W']); if (e.heat) o.push(['Heat output', e.heat + ' W']); if (e.ac) o.push(['Cooling', e.ac + ' W']); if (e.acEff) o.push(['Efficiency (COP)', e.acEff]); if (e.air) o.push(['Airflow rating', e.air]); if (e.co2) o.push(['CO₂ strength', e.co2 >= 1 ? 'full enrichment' : 'weak']); return o; }
    return [];
  }
  function sizing(kind, x) {
    const A = SIM.area(G), hungL = G.cells.filter(Boolean).map(SIM.lightModel), L = { watts: hungL.reduce((a, l) => a + l.watts, 0) }, heatW = hungL.reduce((a, l) => a + l.watts * l.heat, 0);
    const transp = Math.max(150, G.plants.reduce((s, p) => s + (p.transp || 0), 0), A * 250);
    if (kind === 'g' && x.eff.dehum) return x.eff.dehum >= transp ? ['good', `Big enough: removes ${x.eff.dehum} g/h; a full flowering canopy in your tent releases about ${fmt(transp)} g/h.`] : ['warn', `Undersized: a full flowering canopy here releases about ${fmt(transp)} g/h, more than its ${x.eff.dehum} g/h.`];
    if (kind === 'g' && x.eff.ac) return x.eff.ac >= heatW * 0.6 ? ['good', `Handles your ${L.watts} W of lights comfortably.`] : ['warn', `Small for your ${L.watts} W of lights: it will run flat out on hot days.`];
    if (kind === 'g' && x.eff.hum) return ['info', 'Strong exhaust removes humidity fast. Bigger humidifiers keep up with bigger fans.'];
    if (kind === 'l') { const pp = ppfdIn(x); return pp > 1300 ? ['warn', `Very strong for one pot's space (≈${fmt(pp)} PPFD). You'll run it dimmed unless you add CO₂, and it will need cooling.`] : pp < 350 ? ['warn', `Weak for one pot's space (≈${fmt(pp)} PPFD): fine for greens, seedlings and herbs, not for flowering big plants.`] : ['good', `A good match for one pot: ≈${fmt(pp)} PPFD at full power.`]; }
    if (kind === 'f') { const ach = x.cfm * 1.699 / (A * SIM.tent(G).h / 100); return ach < 40 ? ['warn', 'Small for this tent: heat will build with strong lights.'] : ['good', `Exchanges the tent air about ${fmt(ach)} times an hour at full speed: plenty of headroom.`]; }
    if (kind === 't') return x.slots < G.plants.length ? ['warn', `Only ${x.slots} sites: harvest some plants before moving in.`] : ['info', `${x.slots} plant sites.`];
    return null;
  }
  function compareTable(kind, x) {
    let pool = [], cols = [];
    if (kind === 'l') { pool = EQUIPMENT.lights.filter(l => Math.abs(l.watts - x.watts) <= Math.max(120, x.watts * 0.35)).sort((a, b) => a.cost - b.cost).slice(0, 8); if (!pool.includes(x)) pool.unshift(x); cols = [['W', l => l.watts], ['µmol/J', l => l.eff], ['PPFD', l => fmt(ppfdIn(l))], ['$', l => l.cost]]; }
    if (kind === 'f') { pool = EQUIPMENT.fans.filter(f => Math.abs(f.cfm - x.cfm) < x.cfm * 0.6); cols = [['CFM', f => f.cfm], ['Motor', f => f.ec ? 'EC' : 'AC'], ['$', f => f.cost]]; }
    if (kind === 'g') { const k = gearKey(x); pool = EQUIPMENT.gear.filter(g => gearKey(g) === k); const v = g => g.eff[k]; cols = [[{ hum: 'g/h', dehum: 'g/h', heat: 'W', ac: 'W', air: 'flow' }[k] || 'rating', g => v(g) === 1 ? '✓' : v(g)], ['$', g => g.cost]]; }
    if (kind === 't') { pool = EQUIPMENT.tents; cols = [['m²', t => fmt(t.w * t.d, 2)], ['sites', t => t.slots], ['$', t => t.cost]]; }
    if (kind === 's') { pool = EQUIPMENT.supp.filter(s => s.kind === x.kind); cols = [['W', s => s.watts], ['$', s => s.cost]]; }
    if (pool.length < 2) return '';
    return `<div class="ssec"><h4>Compare</h4><div class="scroll"><table class="cmp"><thead><tr><th></th>${cols.map(c => `<th>${c[0]}</th>`).join('')}</tr></thead><tbody>${pool.map(o => `<tr class="${o.id === x.id ? 'me' : ''}" data-info="item:${kind}:${o.id}"><td>${esc(o.name.replace(/ \(.*\)/, ''))}</td>${cols.map(c => `<td>${c[1](o)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`;
  }
  /* ----- why this one: every item gets its own role, its edge over its neighbours, and who should pick it ----- */
  const GKEY_NAME = { air: 'airflow', hum: 'humidifying', dehum: 'moisture removal', heat: 'heating', ac: 'cooling', co2: 'CO₂', ph: 'pH reading', ec: 'EC reading', par: 'light reading', leaf: 'leaf temperature reading', loupe: 'magnification', scope: 'magnification', air_rz: 'root oxygen', chill: 'chilling', drip: 'irrigation', net: 'canopy support', ties: 'training', stake: 'support', snips: 'trimming' };
  function peersOf(kind, x) {
    if (kind === 'l') return { pool: EQUIPMENT.lights.filter(o => o.kind === x.kind), m: o => o.watts * o.eff, mName: 'light output', unit: o => fmt(o.watts * o.eff) + ' µmol/s', eff: o => o.eff, effName: 'efficiency' };
    if (kind === 'f') return { pool: EQUIPMENT.fans, m: o => o.cfm, mName: 'airflow', unit: o => o.cfm + ' CFM' };
    if (kind === 't') return { pool: EQUIPMENT.tents, m: o => o.slots * 100 + o.w * o.d, mName: 'growing space', unit: o => `${o.slots} sites` };
    if (kind === 's') return { pool: EQUIPMENT.supp.filter(o => o.kind === x.kind), m: o => o.watts * o.eff, mName: 'output', unit: o => o.watts + ' W' };
    if (kind === 'n') { const nm = x.name; return { pool: NUTS().filter(o => o.name === nm), m: o => o.ec || 0.001, mName: 'strength', unit: o => '+' + fmt(o.ec, 2) + ' EC/mL', price: o => o.price }; }
    const k = gearKey(x); return { pool: EQUIPMENT.gear.filter(o => gearKey(o) === k), m: o => o.eff[k] || 0, mName: GKEY_NAME[k] || 'capacity', unit: o => '' };
  }
  function whyThis(kind, x) {
    const P = peersOf(kind, x), price = P.price || (o => o.cost);
    const pool = P.pool.slice().sort((a, b) => price(a) - price(b) || P.m(a) - P.m(b));
    if (pool.length < 2) return null;
    const i = pool.indexOf(x), lo = pool[i - 1], hi = pool[i + 1], val = o => P.m(o) / Math.max(0.01, price(o));
    const best = pool.reduce((a, b) => val(b) > val(a) ? b : a), top = pool.reduce((a, b) => P.m(b) > P.m(a) ? b : a), effTop = P.eff ? pool.reduce((a, b) => P.eff(b) > P.eff(a) ? b : a) : null;
    const tags = [];
    if (i === 0) tags.push(['Cheapest', '']); if (x === top) tags.push([`Most ${P.mName}`, 'pro']); if (x === best && x !== pool[0]) tags.push(['Best value', 'good']); if (effTop === x) tags.push(['Most efficient', 'good']);
    if (kind === 'f' && x.ec) tags.push([x.tier === 'Pro' ? 'Near-silent' : 'Quiet EC motor', '']);
    if (kind === 'n' && x.org) tags.push(['Organic', 'good']);
    const pct = (a, b) => Math.round((P.m(a) / Math.max(0.0001, P.m(b)) - 1) * 100), $ = v => kind === 'n' ? `$${fmt(v * 1000)}/L` : money(v);
    const lines = [];
    if (lo) { const d = pct(x, lo); lines.push(d > 0 ? `vs ${short(lo)}: ${d}% more ${P.mName} for ${$(price(x) - price(lo))} more.` : d < 0 ? `vs ${short(lo)}: ${-d}% less ${P.mName}, but ${extraOf(kind, x, lo) || edgeOf(x) || 'a better build'} for ${$(price(x) - price(lo))} more.` : `vs ${short(lo)}: same ${P.mName}; you pay ${$(price(x) - price(lo))} more for ${extraOf(kind, x, lo) || edgeOf(x) || 'the brand'}.`); }
    if (hi) { const d = pct(hi, x), e = extraOf(kind, hi, x) || edgeOf(hi); lines.push(d > 0 ? `vs ${short(hi)}: gives up ${d}% ${P.mName} and saves ${$(price(hi) - price(x))}.` : d < 0 ? `vs ${short(hi)}: this one gives ${-d}% more ${P.mName} for ${$(price(hi) - price(x))} less${e ? `; you would pay extra there for ${e}` : ''}.` : `vs ${short(hi)}: same ${P.mName}, ${$(price(hi) - price(x))} cheaper${e ? `; that one adds ${e}` : ''}.`); }
    if (P.eff && lo && P.eff(x) !== P.eff(lo)) lines.push(`${P.eff(x) > P.eff(lo) ? 'Runs cooler' : 'Runs warmer'} per photon than ${short(lo)} (${x.eff} vs ${lo.eff} µmol/J): ${P.eff(x) > P.eff(lo) ? 'less heat and a smaller power bill' : 'more heat to remove'}.`);
    const pickIf = i === 0 ? (kind === 'n' ? 'you want the same product for less.' : 'you are starting out or only need a little ' + P.mName + '.') : x === top ? `you want the most ${P.mName} you can get and the room can handle it.` : x === best ? `you want the most ${P.mName} per dollar.` : `you want a step up from ${short(lo)} without paying for ${short(hi || top)}.`;
    return { tags, lines, pickIf };
  }
  const edgeOf = o => { const d = String(o.desc || o.note || '').split(/[.:;]/)[0].trim(); return d ? esc(d.charAt(0).toLowerCase() + d.slice(1)) : ''; };
  const short = o => esc(String(o.name).replace(/ \(.*\)/, '').replace(/,.*$/, ''));
  function extraOf(kind, a, b) {
    if (kind === 'l') return a.tier !== b.tier ? `${a.tier.toLowerCase()} build quality${a.dimmable && !b.dimmable ? ' and a dimmer' : ''}` : a.eff > b.eff ? 'higher efficiency' : a.dimmable && !b.dimmable ? 'a dimmer' : '';
    if (kind === 'f') return a.ec && !b.ec ? 'a quiet EC motor with speed control' : a.tier === 'Pro' && b.tier !== 'Pro' ? 'near-silent running' : '';
    if (kind === 't') return a.hv && !b.hv ? 'built-in climate control' : a.pro && !b.pro ? 'insulated walls' : '';
    if (kind === 'n') return a.org && !b.org ? 'organic sourcing' : '';
    if (kind === 'g') { const ka = Object.keys(a.eff), kb = Object.keys(b.eff); const extra = ka.filter(k => !kb.includes(k)); return extra.length ? extra.map(k => GKEY_NAME[k] || k).join(' and ') : ''; }
    return '';
  }
  function whyHTML(kind, x) {
    const w = whyThis(kind, x); if (!w) return '';
    return `<div class="why">${w.tags.length ? `<div class="whyt">${w.tags.map(([t, c]) => pill(t, c)).join(' ')}</div>` : ''}<h4>Why this one</h4><ul>${w.lines.map(l => `<li>${l}</li>`).join('')}</ul><p><b>Pick it if</b> ${w.pickIf}</p></div>`;
  }
  const whyTag = (kind, x) => { const w = whyThis(kind, x); return w && w.tags.length ? w.tags[0][0] : ''; };
  const STACK_K = ['hum', 'dehum', 'heat', 'ac', 'air'];
  const stackable = (kind, x) => (kind === 'g' && Object.keys(x.eff || {}).some(k => STACK_K.includes(k))) || (kind === 's' && x.kind === 'under');
  const nOf = (kind, id) => kind === 'g' ? (id in G.gear ? (G.gearN && G.gearN[id]) || 1 : 0) : kind === 's' ? ((G.ownedSupp || []).includes(id) ? (G.suppN && G.suppN[id]) || 1 : 0) : 0;
  function sheetItem(kind, id) {
    const list = { l: EQUIPMENT.lights, f: EQUIPMENT.fans, g: EQUIPMENT.gear, t: EQUIPMENT.tents, s: EQUIPMENT.supp }[kind], x = byId(list, id);
    const nOwn = kind === 'l' ? SIM.lightsOwned(G, id) : 0, owned = kind === 'l' ? false : kind === 'f' ? G.ownedFans.includes(id) : kind === 't' ? G.ownedTents.includes(id) : kind === 's' ? (G.ownedSupp || []).includes(id) : id in G.gear;
    const specs = itemSpecs(kind, x), sz = sizing(kind, x);
    let vs = compareVs(kind, x);
    if (false && kind === 'l' && focusCell() && focusCell().id !== id) { const cur = SIM.lightModel(focusCell()); const d = (ppfdIn(x) / ppfdIn(cur) - 1) * 100; vs = `<div class="step info"><b>vs your ${esc(cur.name)}</b><p>${d >= 0 ? '+' : ''}${fmt(d)}% light · ${x.watts - cur.watts >= 0 ? '+' : ''}${x.watts - cur.watts} W of heat · ${x.watts >= cur.watts ? '+' : '−'}${money(Math.abs(x.watts - cur.watts) * 18 * 30 / 1000 * 0.15)}/month power.</p></div>`; }
    if (false && kind === 'f' && G.fan.id !== id) { const cur = byId(EQUIPMENT.fans, G.fan.id); const d = (x.cfm / cur.cfm - 1) * 100; vs = `<div class="step info"><b>vs your ${esc(cur.name)}</b><p>${d >= 0 ? '+' : ''}${fmt(d)}% airflow${x.ec && !cur.ec ? ', quieter and cheaper to run' : ''}.</p></div>`; }
    const expl = kind === 'l' ? GD.lights[x.kind] + ' ' + GD.lights.eff : kind === 'g' ? (GD.gear[gearKey(x)] || '') : kind === 'f' ? 'Inline fans pull hot, humid air out through a carbon filter (so no smell leaves the tent) and draw fresh air with CO₂ in. Size it to swap the tent air at least once a minute.' : kind === 's' || (kind === 't' && x.desc) ? x.desc : 'A tent sets how many plants you can grow and how much light you need. Bigger spaces cost more to light and climate-control.';
    return `${sheetHead(kind === 'l' || kind === 's' ? 'sun' : kind === 'f' ? 'fan' : kind === 't' ? 'tent' : { climate: 'thermo', sensors: 'gauge', roots: 'drop', training: 'scissors' }[gearCat(x)], esc(x.name), x.tier ? pill(x.tier, x.tier === 'Pro' ? 'pro' : x.tier === 'Mid-range' ? 'mid' : '') : '')}
      ${kind === 'l' ? `<div class="lid">${lightBadge(x)}<span>${brandPill(lBrand(x))} <b>${esc(KIND_NAME[x.kind])}</b><small>${esc((LBRANDS[lBrand(x)] || {}).spec || '')}</small></span></div><p class="lead">${esc((LBRANDS[lBrand(x)] || {}).what || '')}</p>` : ''}
      ${x.desc && kind !== 's' ? `<p class="lead">${esc(x.desc)}</p>` : ''}
      ${specs.length ? `<div class="specs">${specs.map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('')}</div>` : ''}
      ${pmBlock(gearPM(kind, x))}
      ${sz ? `<div class="step ${sz[0]}"><b>${sz[0] === 'good' ? 'Fits your room' : sz[0] === 'warn' ? 'Check the fit' : 'Note'}</b><p>${esc(sz[1])}</p></div>` : ''}
      ${whyHTML(kind, x)}
      ${vs}
      ${sec('How it works', esc(expl))}
      ${compareTable(kind, x)}
      <div class="sbuy">${locked(kind, x) ? `<p class="sub lockmsg">${ic('lock')} Unlocks at grower level ${locked(kind, x)} (you are level ${level()}). Complete goals and harvest to level up.</p>` : ''}${kind === 'l' ? `${nOwn ? `<span class="pill good">You own ${nOwn}${G.spareLights[id] ? ` · ${G.spareLights[id]} spare` : ''}</span>` : ''}${G.spareLights[id] > 0 && (!focusCell() || focusCell().id !== id) ? ` <button class="btn pri" data-uselight="${id}">Hang over site ${focus + 1}</button>` : ''}<button class="btn ${G.spareLights[id] > 0 ? 'ghost' : 'pri'} wide" data-buy="l:${id}" ${G.money >= x.cost && !locked(kind, x) ? '' : 'disabled'}>Buy ${nOwn ? 'another' : 'one'} for ${money(x.cost)}</button>${(() => { const e = (G.cells || []).filter(c => !c).length; return e > 1 && !locked(kind, x) ? `<button class="btn ghost wide" data-buyall="${id}" ${G.money >= x.cost * e ? '' : 'disabled'}>Light all ${e} empty sites · ${money(x.cost * e)}</button>` : ''; })()}<p class="sub">Each pot has its own light. ${focusCell() ? `Site ${focus + 1} has a ${esc(SIM.lightModel(focusCell()).name)}.` : `Site ${focus + 1} has no light, so a new one hangs there.`}</p>` : owned ? `<span class="pill good">Owned${stackable(kind, x) ? ` × ${nOf(kind, id)}` : ''}</span>${stackable(kind, x) && nOf(kind, id) < 4 ? `<button class="btn pri wide" data-buymore="${kind}:${id}" ${G.money >= x.cost && !locked(kind, x) ? '' : 'disabled'}>Add another (${nOf(kind, id) + 1} of 4) · ${money(x.cost)}</button><p class="sub">Units stack: each one adds its full ${kind === 's' ? 'light' : 'capacity'}${kind === 'g' ? ' and its power draw' : ''}.</p>` : stackable(kind, x) ? '<p class="sub">Maximum of 4 reached.</p>' : ''}` : `<button class="btn pri wide" data-buy="${kind}:${id}" ${G.money >= x.cost && !locked(kind, x) ? '' : 'disabled'}>Buy for ${money(x.cost)}</button>${G.money < x.cost ? `<p class="sub">You need ${money(x.cost - G.money)} more.</p>` : ''}`}</div>`;
  }
  function sheetNut(id) {
    const n = byId(NUTS(), id), p = sel();
    const same = NUTS().filter(o => o.type === n.type && o.id !== n.id && (o.effect || '') === (n.effect || '') && o.name.split(' ')[0] === n.name.split(' ')[0]).slice(0, 6);
    const perEc = o => o.ec > 0.01 ? o.price / o.ec : null;
    const fr = n.frac;
    return `${sheetHead('flask', esc(n.name), esc(n.brand) + ' · ' + n.type)}
      ${nutRole(n) && nutRole(n) !== n.note ? `<p class="lead">${esc(nutRole(n))}</p>` : ''}${n.note ? `<p class="sub">${esc(n.note)}</p>` : ''}
      <div class="specs"><div><span>Strength</span><b>+${fmt(n.ec, 2)} EC per mL/L</b></div><div><span>Price</span><b>$${fmt(n.price * 1000)} per litre bottle</b></div>${perEc(n) ? `<div><span>Cost to add 0.1 EC to 10 L</span><b>$${fmt(perEc(n), 3)}</b></div>` : ''}${n.phShift ? `<div><span>pH shift</span><b>${n.phShift > 0 ? '+' : ''}${n.phShift} per mL/L</b></div>` : ''}</div>
      ${fr ? `<div class="npk">${['n', 'p', 'k', 'ca'].map(k => `<i class="${k}" style="width:${fmt(fr[k] * 100)}%"></i>`).join('')}</div><div class="npkl"><span class="n">N ${fmt(fr.n * 100)}%</span><span class="p">P ${fmt(fr.p * 100)}%</span><span class="k">K ${fmt(fr.k * 100)}%</span><span class="ca">Ca/Mg ${fmt(fr.ca * 100)}%</span></div>` : ''}
      ${nutGoals(n).length ? `<div class="chips">${nutGoals(n).map(k => (g => `<span>${ic(g[2])} ${esc(g[1])}</span>`)(NUT_GOALS.find(x => x[0] === k))).join('')}</div>` : ''}
      ${whyHTML('n', n)}
      ${sec('What this type does', esc(GD.nut[n.type] || ''))}
      ${n.effect ? sec('Effect', esc(GD.nut.effects[n.effect] || '')) : ''}
      ${same.length ? `<div class="ssec"><h4>Same product from other makers</h4><div class="scroll"><table class="cmp"><thead><tr><th></th><th>EC per mL</th><th>$/L</th></tr></thead><tbody>${[n, ...same].map(o => `<tr class="${o.id === n.id ? 'me' : ''}" data-info="nut:${o.id}"><td>${esc(o.brand)}</td><td>${fmt(o.ec, 2)}</td><td>${fmt(o.price * 1000)}</td></tr>`).join('')}</tbody></table></div></div>` : ''}
      ${p ? `<button class="btn pri wide" data-addnut="${n.id}">Add to ${esc(pName(p, SIM.species(p.sp)))}'s tank</button>` : ''}`;
  }
  function nutList() {
    const q = nutQ.trim().toLowerCase();
    if (!q && nutGoal) return goalList(nutGoal, presetBrand).map(x => x.n);
    return NUTS().filter(n => q ? (n.brand + ' ' + n.name + ' ' + (n.effect || '') + ' ' + nutGoals(n).map(k => NUT_GOALS.find(x => x[0] === k)[1]).join(' ')).toLowerCase().includes(q) : (nutType === 'organic' ? n.type === 'organic' || (n.org && n.type === 'base') : n.type === nutType && !(nutType === 'base' && n.org))).slice(0, 60);
  }
  const nutRows = list => list.map(n => `<div class="lrow"><button class="ltx linky" data-info="nut:${n.id}"><b>${esc(n.name)}</b><small>${esc(n.brand)} · +${fmt(n.ec, 2)} EC/mL · $${fmt(n.price * 1000)}/L ${goalTags(n)}</small></button><button class="btn sm" data-addnut="${n.id}">Add</button></div>`).join('') || '<p class="sub">No match.</p>';
  function sheetAddNut() {
    return `${sheetHead('flask', 'Add a product', `${NUTS().length} products from ${new Set(NUTS().map(n => n.brand)).size} makers`)}
      <input id="nq" class="search" type="search" placeholder="Search: cal-mag, silica, kelp, bloom…" value="${esc(nutQ)}" autocomplete="off">
      <h4 class="lh">What do you want to improve?</h4>${goalBar()}
      ${nutGoal ? '' : `<div class="seg">${[['base', 'Base'], ['additive', 'Additives'], ['organic', 'Organic'], ['ph', 'pH']].map(([k, n]) => `<button data-ntype="${k}" class="${nutType === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      <p class="sub">${esc(GD.nut[nutType] || '')}</p>`}
      <div class="list" id="nres">${nutRows(nutList())}</div>`;
  }
  function sheetPlant(id) {
    const S = SIM.species(id), [dl, dt] = difficulty(S), v = S.stages.veg || Object.values(S.stages)[0];
    return `${sheetHead('sprout', esc(S.name), `<i>${esc(S.latin)}</i> · ${esc(S.family || '')}`)}
      <div class="chips">${pill(dl, dt)}${window.STRAINS ? `<span class="rk ${STRAINS.rank(S)[2]}">${STRAINS.rank(S)[1]}</span>` : ''}${S.origin ? `<span>${S.origin}</span>` : ''}${traitLine(S) ? `<span>${esc(traitLine(S))}</span>` : ''}<span>${esc(timeToHarvest(S))}</span><span>${esc(S.yield.label)}</span></div>
      ${(S.notes || []).length ? `<p class="lead">${esc(S.notes[0])}</p>` : ''}
      ${lockCard(S)}${bringsCard(S)}
      ${guided() ? '' : notebook(S)}
      <div class="specs"><div><span>Life cycle</span><b>${{ shortday: 'short-day: flowers on long nights', auto: 'autoflower: flowers by age', fruiting: 'fruiting', leafy: 'leaf crop', head: 'head / root crop', micro: 'microgreen' }[S.lifecycle]}</b></div>
        ${guided() ? `<div><span>Veg climate</span><b>${v.temp[1]} °C day, ${v.night} °C night, ${v.rh[0]}–${v.rh[1]}% RH</b></div>
        <div><span>Veg light</span><b>${v.ppfd[0]}–${v.ppfd[1]} PPFD</b></div>
        <div><span>Feed (veg)</span><b>EC ${v.ec[0]}–${v.ec[1]}</b></div>
        <div><span>pH</span><b>soil ${S.ph.soil.join('–')} · coco ${S.ph.coco.join('–')} · hydro ${S.ph.hydro.join('–')}</b></div>` : ''}
        ${S.training && S.training.length ? `<div><span>Training</span><b>${S.training.map(k => SIM.TRAIN[k] ? SIM.TRAIN[k].label : k).join(', ')}</b></div>` : ''}</div>
      ${guided() ? `<div class="ssec"><h4>Every stage</h4><div class="scroll"><table><thead><tr><th>Stage</th><th>Day °C</th><th>Night</th><th>RH %</th><th>VPD</th><th>PPFD</th><th>EC</th></tr></thead><tbody>
        ${Object.entries(S.stages).map(([k, e]) => `<tr><td>${window.BLOOM && BLOOM.stage(S, k) || STAGE[k] || k}</td><td>${e.temp[0]}–${e.temp[2]}</td><td>${e.night}</td><td>${e.rh.join('–')}</td><td>${e.vpd.join('–')}</td><td>${e.ppfd[0]}–${e.ppfd[1]}</td><td>${e.ec.join('–')}</td></tr>`).join('')}</tbody></table></div></div>` : ''}
      ${(S.notes || []).slice(1).map(n => `<p class="sub">• ${esc(n)}</p>`).join('')}
      ${plantingSlot != null && !closed(S) ? `<button class="btn pri wide" data-pickclose="${S.id}">Choose this plant</button>` : ''}`;
  }
  function notebook(S) {
    const nb = (G.notes || {})[S.id];
    if (hard()) {
      const run = nb && nb.run || {}, hv = (MAIN.harvests || []).filter(h => (h.id || h.sp) === S.id).slice(-5), cell = (o, k) => o[k] ? `${fmt(o[k][0], NOTE_KEYS[k][1])}–${fmt(o[k][1], NOTE_KEYS[k][1])}` : '–';
      const rw = Object.entries(run).map(([stg, o]) => `<tr><td>${STAGE[stg] || stg}</td>${['temp', 'rh', 'ppfd', 'ec', 'ph'].map(k => `<td>${cell(o, k)}</td>`).join('')}</tr>`).join('');
      if (!rw && !hv.length) return `<div class="ssec"><h4>Your grow log</h4><p>Nothing yet. It records the conditions you ran and what you saw in Inspect. What it means is up to you.</p></div>`;
      return `<div class="ssec"><h4>Your grow log: what you ran</h4><div class="scroll"><table><thead><tr><th>Stage</th><th>°C</th><th>RH %</th><th>PPFD</th><th>EC</th><th>pH</th></tr></thead><tbody>${rw}</tbody></table></div></div>
        ${hv.length ? `<div class="ssec"><h4>What came of it</h4><p class="sub">${hv.map(h => `Day ${day(h.h)}: grade ${esc(h.grade)}`).join(' · ')}</p></div>` : ''}
        ${nb && (nb.seen || []).length ? `<div class="ssec"><h4>What you saw</h4>${nb.seen.map(e => `<p class="sub">Day ${e.d} · ${esc(e.s)} · ${esc(e.t)}<br><small>${esc(e.r)}</small></p>`).join('')}</div>` : ''}`;
    }
    if (!nb) return `<div class="ssec"><h4>Your notebook</h4><p>Nothing yet. Grow one and its good days and its problems get written here.</p></div>`;
    const rows = Object.entries(nb.st).map(([stg, o]) => `<tr><td>${STAGE[stg] || stg}</td>${['temp', 'rh', 'ppfd', 'ec', 'ph'].map(k => `<td>${o[k] ? `${fmt(o[k][0], NOTE_KEYS[k][1])}–${fmt(o[k][1], NOTE_KEYS[k][1])}` : '–'}</td>`).join('')}</tr>`).join('');
    return `<div class="ssec"><h4>Your notebook: it did well at</h4><div class="scroll"><table><thead><tr><th>Stage</th><th>°C</th><th>RH %</th><th>PPFD</th><th>EC</th><th>pH</th></tr></thead><tbody>${rows}</tbody></table></div></div>
      ${nb.ev.length ? `<div class="ssec"><h4>Problems you've seen</h4>${nb.ev.map(e => `<p class="sub">Day ${e.d} · ${esc(e.t)}</p>`).join('')}</div>` : ''}`;
  }
  function sheetMedia() {
    const groups = [['soil', 'Soil'], ['coco', 'Coco & inert media'], ['hydro', 'Hydroponics']];
    return `${sheetHead('box', 'Growing medium', 'What the roots live in')}${groups.map(([k, n]) => `<div class="ssec"><h4>${n}</h4><p>${esc(GD.media[k])}</p></div><div class="list">${EQUIPMENT.media.filter(m => m.kind === k).map(m => `<button class="lrow ${m.id === pickMed ? 'on' : ''}" data-setmed="${m.id}"><span class="ltx"><b>${esc(m.name)}</b><small>${m.kind === 'hydro' ? `${m.res} L reservoir` : `holds ${fmt(m.whc * 100)}% water`} · pH buffer ${m.buffer >= 0.6 ? 'strong' : m.buffer >= 0.2 ? 'some' : 'none'}${m.charge ? ` · starter food EC ${m.charge}` : ' · no food'}</small></span><span class="lrt price">$${m.cost}</span></button>`).join('')}</div>`).join('')}`;
  }
  function sheetPots() {
    return `${sheetHead('box', 'Container', 'Root room sets the size of the plant')}${sec('Choosing a size', esc(GD.media.pot))}<div class="list">${EQUIPMENT.pots.map(p => `<button class="lrow ${p.id === pickPot ? 'on' : ''}" data-setpot="${p.id}"><span class="ltx"><b>${esc(p.name)}</b><small>${p.L} L${p.fabric ? ' · fabric: air-prunes roots, dries faster' : p.tray ? ' · shallow tray for microgreens' : ' · holds water longer'}</small></span><span class="lrt price">$${p.cost}</span></button>`).join('')}</div>`;
  }
  function sheetWelcome() {
    return `${sheetHead('sprout', 'Welcome to your grow room', 'A realistic indoor grow, hour by hour')}
      <p class="lead">You start on day 1 with an empty 4 × 4 ft tent split into 4 sites. Every pot has its own light, so a tomato and a cannabis plant can each get the light and day length they need. Swipe the tent view to move between pots. You also have an exhaust fan and ${money(G.money)}. Grow anything from microgreens to durian. Every plant behaves like the real thing.</p>
      ${GD.basics.map(([h, b]) => sec(h, esc(b))).join('')}
      ${!G.plants.length && !G.opt.welcomed ? `<div class="ssec"><h4>How much help do you want?</h4></div>
      <div class="list">${[['guided', 'Guided', 'Every ideal range, warnings before trouble starts and a plan for each stage. Best for learning.'], ['grower', 'Hardcore', 'Readings only. Nothing tells you what is wrong, when to water or when to pick. Like the real thing.']].map(([k, t, d]) => `<button class="lrow ${(G.opt.mode || 'guided') === k ? 'on' : ''}" data-mode="${k}"><span class="lic ${k === 'guided' ? 'info' : 'warn'}">${ic(k === 'guided' ? 'info' : 'leaf')}</span><span class="ltx"><b>${t}</b><small>${d}</small></span></button>`).join('')}</div>` : ''}
      ${!G.plants.length && !G.opt.welcomed ? `<button class="btn pri wide" data-act="startstory">Start the story</button><p class="sub" style="margin:8px 2px 10px">Learn in a top-end lab room with a mentor, growing one basil plant step by step. Then you leave to start your own grow.</p><button class="btn ghost wide" data-act="startplay">Skip to my own grow</button>` : `<button class="btn pri wide" data-act="startplay">${G.plants.length ? 'Back to the room' : 'Choose my first plant'}</button>`}`;
  }
  function sheetInfo(key) {
    if (key.startsWith('gi:')) return sheetGItem(key.slice(3));
    if (key.startsWith('mix:')) return sheetMix(key.slice(4));
    if (key === 'gclim') return sheetClimate();
    if (key === 'gcal') return sheetCal();
    if (key === 'sow') return sheetSow();
    const [kind, a, b] = key.split(':');
    if (kind === 'stat') return sheetStat(a);
    if (kind === 'train') return sheetTrain(a);
    if (kind === 'item') return sheetItem(a, b);
    if (kind === 'peq') return sheetPeq(a);
    if (kind === 'stk') return sheetStk(a);
    if (kind === 'ord') return sheetOrd(a);
    if (kind === 'blp') return sheetBlPick(a);
    if (kind === 'blj') return sheetJar(a);
    if (kind === 'blk') return sheetBlRec(a);
    if (kind === 'blx') return sheetBlFx(a);
    if (kind === 'dia') return sheetDia(a);
    if (kind === 'pat') return sheetPat(a);
    if (kind === 'wdesign') return sheetWDesign();
    if (kind === 'rec') return sheetRec(a, b);
    if (kind === 'nut') return sheetNut(a);
    if (kind === 'addnut') return sheetAddNut();
    if (kind === 'plant') return sheetPlant(a);
    if (kind === 'pickmed') return sheetMedia();
    if (kind === 'pickpot') return sheetPots();
    if (kind === 'welcome') return sheetWelcome();
    if (kind === 'leaves') return `${sheetHead('leaf', 'Reading the leaves', 'Spot problems before any warning')}${GD.leaves.map(([h, t]) => sec(h, esc(t))).join('')}`;
    if (kind === 'stage') return `${sheetHead('sprout', STAGE[a])}<p class="lead">${esc(GD.stages[a] || '')}</p>`;
    if (kind === 'prune') return `${sheetHead('scissors', 'Pruning level')}${SIM.PRUNE.map((n, i) => sec(n, esc(GD.prune[i]))).join('')}`;
    if (kind === 'gear') return `${sheetHead('fan', 'Air and exhaust')}<p class="lead">${esc(GD.gear[a])}</p>${sec('Exhaust', 'The exhaust fan is the main way heat and humidity leave the tent. In Auto it speeds up as the tent warms past the setpoint or humidity rises past target.')}`;
    if (kind === 'water') return `${sheetHead('drop', 'Water source')}<p class="lead">${esc(GD.nut.water)}</p>`;
    if (kind === 'photoperiod') return `${sheetHead('clock', 'Day length')}<p class="lead">Hours of light per day. Short-day plants such as cannabis and hops stay in veg under long days (18/6) and flower when nights get long (12/12). Autoflowers, tomatoes and peppers ignore it. Lettuce, spinach and basil bolt to seed under long days.</p>${sec('Interrupting the night', 'For short-day plants, light during the dark period can stop flowering or cause re-veg and hermaphrodites. Keep the tent light-tight.')}`;
    if (kind === 'med') { const m = byId(EQUIPMENT.media, a); return `${sheetHead('box', esc(m.name))}<p class="lead">${esc(GD.media[m.kind])}</p>`; }
    if (kind === 'pot') { const p = byId(EQUIPMENT.pots, a); return `${sheetHead('box', esc(p.name))}<p class="lead">${esc(GD.media.pot)}</p>`; }
    return '';
  }
  function info(key) {
    const fn = () => sheetInfo(key);
    fn.live = key.startsWith('stat:');
    openSheet(fn);
  }


  /* ---------- processing room: store, recipes, equipment, selling ---------- */
  const gradeOf = q => q > 0.9 ? 'A+' : q > 0.8 ? 'A' : q > 0.65 ? 'B' : q > 0.45 ? 'C' : 'D';
  const amt = (v, u) => u === 'jars' ? `${Math.round(v)} jar${Math.round(v) === 1 ? '' : 's'}` : `${v < 10 ? fmt(v, 1) : fmt(v)} ${u}`;
  const pct = v => (v >= 1 ? '+' : '−') + fmt(Math.abs(v - 1) * 100) + '%';
  function daysLeft(it) { const sh = it.shelf * (it.dry && PROC.owned(G, 'sealer') ? 2 : 1); return Math.max(0, sh - (G.hour - it.made) / 24); }
  function freshTxt(it) { const d = daysLeft(it), f = PROC.fresh(G, it); return d < 1 ? `${ic('clock')} spoils today` : f < 1 ? `losing freshness · ${fmt(d)} d left` : d > 400 ? 'keeps for years' : `fresh · ${fmt(d)} d left`; }
  const stockVal = () => (G.stock || []).reduce((a, it) => a + (PROC.clinicOnly(it) ? 0 : PROC.value(G, it)), 0);
  const hidR = r => !!r.hid;
  function recState(r) {
    const ids = PROC.eqFor(G, r), miss = r.eq.filter((g, i) => !ids[i]).map(g => PROC.eq(g[0]).name);
    const ins = PROC.inputs(G, r), ins2 = PROC.inputs2(G, r);
    const busyId = ids.find(id => id && PROC.busy(G, id));
    if (miss.length) return ['', `Needs ${miss.join(' + ')}`, 'lock'];
    if (!ins.length) return ['', 'Nothing suitable in your store', ''];
    if (r.in2 && !ins2.length) return ['', `Also needs ${r.in2.label}`, ''];
    if (busyId) return ['warn', `${PROC.eq(busyId).name} is busy`, ''];
    const ns = PROC.stacks(G, ins).length; return ['good', `Ready · ${ns} input${ns > 1 ? 's' : ''} in store`, ''];
  }
  let procOnlyReady = false;
  /* ---------- trading-screen pieces: sparklines, ticker, price charts ---------- */
  function spark(v, w, h, opts) {
    opts = opts || {}; const lo = Math.min(...v), hi = Math.max(...v), r = Math.max(1e-6, hi - lo), up = v[v.length - 1] >= v[0];
    const pts = v.map((y, i) => [(i / (v.length - 1) * (w - 2) + 1).toFixed(1), (h - 2 - (y - lo) / r * (h - 4)).toFixed(1)]);
    const d = 'M' + pts.map(p => p.join(' ')).join('L'), col = up ? 'var(--up)' : 'var(--dn)';
    return `<svg class="spk" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="none">${opts.area ? `<path d="${d}L${w - 1} ${h}L1 ${h}Z" fill="${col}" opacity=".12"/>` : ''}<path d="${d}" fill="none" stroke="${col}" stroke-width="${opts.sw || 1.5}" stroke-linejoin="round"/></svg>`;
  }
  const chg = (a, b) => (b / a - 1) * 100;
  const chgTxt = c => `<span class="dl ${c >= 0 ? 'up' : 'dn'}">${c >= 0 ? '▲' : '▼'} ${Math.abs(c).toFixed(1)}%</span>`;
  function ticker() {
    const nw = PROC.news ? PROC.news(G).filter(e => e.a <= G.hour / 24 + 0.01) : [];
    return `${nw.length ? `<div class="mnews">${nw.map(e => { const left = Math.max(0, Math.ceil(e.b + 1 - G.hour / 24)); return `<span class="${e.mul > 1 ? 'up' : 'dn'}"><b>${e.mul > 1 ? '▲' : '▼'} ${PROC.keyInfo(e.k)[1]}</b>${esc(e.txt)}<em>${left} d</em></span>`; }).join('')}</div>` : ''}<div class="ticker">${PROC.keysInPlay(G).map(k => { const [, sym] = PROC.keyInfo(k), h = PROC.hist(G, k, 8), c = chg(h[h.length - 2], h[h.length - 1]); return `<span class="tk"><b>${sym}</b><i class="num">${(h[h.length - 1] * 100).toFixed(1)}</i>${chgTxt(c)}</span>`; }).join('')}</div>`;
  }
  function priceChart(k, days) {
    const v = PROC.hist(G, k, days * 2, 0.5), W = 320, H = 120, lo = Math.min(...v), hi = Math.max(...v), r = Math.max(1e-6, hi - lo), avg = v.reduce((a, b) => a + b, 0) / v.length;
    const y = q => (H - 14 - (q - lo) / r * (H - 26)).toFixed(1), up = v[v.length - 1] >= v[0], col = up ? 'var(--up)' : 'var(--dn)';
    const d = 'M' + v.map((q, i) => (i / (v.length - 1) * (W - 40)).toFixed(1) + ' ' + y(q)).join('L');
    return `<div class="pchart"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><line x1="0" x2="${W - 40}" y1="${y(avg)}" y2="${y(avg)}" stroke="rgba(255,255,255,.25)" stroke-dasharray="3 3"/><path d="${d}L${W - 40} ${H}L0 ${H}Z" fill="${col}" opacity=".12"/><path d="${d}" fill="none" stroke="${col}" stroke-width="2"/><text x="${W - 36}" y="${y(hi) }" class="ax">${(hi * 100).toFixed(0)}</text><text x="${W - 36}" y="${y(lo)}" class="ax">${(lo * 100).toFixed(0)}</text><text x="${W - 36}" y="${y(avg)}" class="ax">avg</text></svg><div class="pcx"><span>${days} d ago</span><span>today</span></div></div>`;
  }
  // v1.07: the Kitchen and the Market are two separate menus. The Kitchen makes things (Make, Machines); the Market sells
  // them (Overview, Patients, Orders, Sell, My stuff). Which one is open follows procTab.
  const KTABS = ['make', 'blend', 'gear'], procKit = () => KTABS.includes(procTab);
  function procView() {
    const kit = procKit(), tabs = kit ? [['make', 'Make'], ['blend', 'Blends'], ['gear', 'Machines']] : [['home', 'Overview'], ['orders', 'Orders'], ['store', 'Sell'], ['inv', 'My stuff']];
    if (!kit) tabs.splice(1, 0, ['care', 'Patients']);
    return `${kit ? '' : ticker()}<div class="subtabs${kit ? '' : ' many'}">${tabs.map(([k, n]) => `<button data-proctab="${k}" class="${procTab === k ? 'on' : ''}">${n}</button>`).join('')}</div><div id="procbody"></div>`;
  }
  function batchCards(list) {
    return (list || G.batches || []).map(b => { const f = Math.min(1, (G.hour - b.start) / Math.max(1, b.done - b.start)), left = b.done - G.hour; return `<div class="batch"><div class="bhd"><b>${esc(b.name)}</b><small>${left > 48 ? fmt(left / 24, 1) + ' days' : left + ' h'} left</small></div><div class="bbar"><i style="width:${(f * 100).toFixed(1)}%"></i></div><small class="sub">${amt(b.g1, 'g')} of ${esc(b.from.split(' · ')[0].toLowerCase())} · ${esc(b.eq.map(id => PROC.eq(id).name).join(' + '))}</small></div>`; }).join('');
  }
  function ordersBody() {
    const M = ORDERS.state(MAIN), os = M.orders.slice().sort((a, b) => (ORDERS.canDeliver(M, b) - ORDERS.canDeliver(M, a)) || a.due - b.due);
    const rep = M.rep, tier = ORDERS.repTier(rep), nextAt = [10, 30, 55, 80, 100].find(x => x > rep) || 100, prevAt = [0, 10, 30, 55, 80].filter(x => x <= rep).pop();
    const card = `<div class="repcard"><div><small>Reputation</small><b>${tier}</b><span class="repbar"><i style="width:${Math.min(100, (rep - prevAt) / Math.max(1, nextAt - prevAt) * 100).toFixed(0)}%"></i></span><small>${rep} / ${nextAt}${rep < 100 ? ' to next tier' : ''}</small></div><div class="repst"><b>${M.ordStreak || 0}</b><small>on-time streak${M.ordStreak > 1 ? ` · +${Math.min(25, (M.ordStreak - 1) * 5)}% pay` : ''}</small></div></div>`;
    const auto = MAIN.opt.autosell ? `<div class="step warn"><b>Harvests are being sold straight away</b><p>Orders are filled from your store. Turn off instant selling to keep crops for buyers.</p><button class="btn sm" data-opt="autosell">Keep harvests in the store</button></div>` : '';
    const oc = o => { if (o.type === 'blend') return blOrdCard(o); const have = ORDERS.have(M, o), ok = have >= o.grams - 0.01, left = (o.due - M.hour) / 24, f = Math.min(1, have / o.grams);
      const S = SIM.species(o.sp), mk = PROC.keyOfSp(S), fav = o.type === 'favour', pr = o.type === 'prod', spot = o.grams * (pr ? o.unitP : S.yield.price) * (0.4 + 0.9 * ORDERS.gradeQ(o.grade)) * PROC.marketAt(M, mk, M.hour / 24), prem = chg(Math.max(1, spot), o.pay);
      const P = ORDERS.plan(M, o), [ptn, ptx] = planTxt(o, P);
      return `<div class="ocard ${ok ? 'ready' : left < 3 ? 'late' : ''} ${o.type || 'raw'}"><span class="otype">${o.friend ? 'FRIEND REQUEST' : fav ? 'FRIEND FAVOUR' : pr ? 'PRODUCT ORDER' : 'RAW ORDER'}</span><button class="ohd ohit" data-info="ord:${o.id}">${o.friend ? `<span class="vpt ofr" style="--ck:${CINE.CAST[o.friend].col}">${CINE.portrait(o.friend)}</span>` : ''}<span><small>${esc(o.buyer)}${o.friend ? ` ${hearts(o.friend)} · friendship +2` : ''}${o.trust ? ` · <i class="otrust">${ORDERS.trustTier(o.trust)}</i>` : ''}</small><b>${o.grams} ${esc(o.unit)} ${pr ? esc(o.prodName) + ' · ' : ''}${esc(shortName(SIM.species(o.sp)))}</b></span><em class="num">${money(o.pay)}<small>${fav ? 'a favour' : prem > 250 ? 'well above spot' : (prem >= 0 ? '+' : '') + prem.toFixed(0) + '% vs spot'}</small></em></button><button class="oplan ${ptn}" data-info="ord:${o.id}">${ptx}<span>How ›</span></button>
        <div class="otags">${fav ? '<span>any grade</span>' : `<span class="grade g${o.grade.replace('+', 'p')}">${o.grade}</span><span>or better</span>`}<span>${ic('clock')} ${left < 1 ? Math.max(0, Math.round(left * 24)) + ' h left' : Math.round(left) + ' days left'}</span><span>+${o.xp} XP · +${o.rep} rep${fav ? ' · no penalty' : ''}</span></div>
        ${o.trust ? `<small class="sub oloy">${ic('heart')} Remembers you: +${o.loyal}% loyalty${o.wants ? `, expects your usual grade ${o.wants}` : ''}</small>` : ''}<div class="obar"><i style="width:${(f * 100).toFixed(0)}%"></i></div><small class="sub">${ok ? 'Ready to deliver from your store.' : `In store: ${fmt(have)} of ${o.grams} ${esc(o.unit)} at grade ${o.grade} or better.`}</small>
        <div class="oact">${ok ? `<button class="btn pri" data-odeliver="${o.id}">Deliver · ${money(o.pay)}</button>` : (pr && have < 1 && (G.stock || []).some(it => !it.prod && it.sp === o.sp) ? `<button class="btn" data-proctab="make">Make it</button>` : `<button class="btn" data-oplant="${o.sp}">Grow it</button>`)}<button class="btn ghost sm" data-odecline="${o.id}">Decline</button></div></div>`; };
    return card + auto + (os.length ? os.map(oc).join('') : `<div class="empty">${ic('box', 'huge')}<h2>No orders yet</h2><p class="sub">Businesses order made products and high-value raw crops. Friends ask small favours for everyday produce.</p></div>`) + `<p class="sub" style="margin-top:10px">New orders arrive around 08:00 every day or two, up to ${3 + (rep >= 50 ? 1 : 0)} at a time. Late orders cost reputation.</p>` + buyersList(M);
  }
  // the businesses you supply, and how much each trusts you (orders.js remembers deliveries, quality and misses)
  function buyersList(M) {
    const bs = Object.entries(M.buyers || {}).map(([n, b]) => [n, b, ORDERS.trust(M, n)]).sort((a, b) => b[2] - a[2]).slice(0, 8);
    if (!bs.length) return '';
    return `<h3>Your buyers</h3><div class="list tight">${bs.map(([n, b, t]) => row({ icon: 'heart', tone: t >= 45 ? 'good' : b.late ? 'warn' : '', title: `${esc(n)} <small>${ORDERS.trustTier(t)}</small>`, sub: `${b.n} deliver${b.n === 1 ? 'y' : 'ies'} · usually grade ${ORDERS.qGrade(b.q)}${b.late ? ` · ${b.late} missed` : ''}${t ? ` · orders ${Math.round(t / 2)}% bigger, pays +${Math.round(t / 4)}%` : ''}`, right: `<span class="tbar"><i style="width:${t}%"></i></span>` })).join('')}</div><p class="sub">Buyers remember. Deliver on time and above the grade they ask for, and they come back with bigger, better-paid orders. A missed deadline sets them back.</p>`;
  }
  /* ---------- patients (js/clinic.js): people who come to you for help, what they need, what you gave and how it went ---------- */
  const careOn = () => !!window.CLINIC && CLINIC.open(MAIN);
  const careWait = () => careOn() ? CLINIC.active(MAIN).filter(([, s]) => s.st === 'ask').map(([k]) => k) : [];
  const careN = () => careOn() ? careWait().length + CLINIC.S(MAIN).ord.filter(o => CLINIC.ordHave(MAIN, o) >= o.amt - 0.01).length : 0;
  const careFace = k => `<span class="vpt">${CINE.portrait(k)}</span>`;
  const relBar = (k, s) => { const n = CLINIC.P[k].v.length; return `<span class="crel" title="Visits helped">${Array.from({ length: n }, (_, i) => { const l = s.log.find(x => x.i === i && (x.r === 'great' || x.r === 'some')); return `<i class="${l ? l.r : i === s.i && s.st !== 'done' ? 'now' : ''}"></i>`; }).join('')}</span>`; };
  function careBody() {
    const M = MAIN, c = CLINIC.S(M), nm = k => CINE.CAST[k].name;
    if (!careOn()) return `<div class="empty">${ic('heart', 'huge')}<h2>Nobody at the door yet</h2><p class="sub">${CLINIC.storyCh(M) != null ? 'Dr Noor sends the first patient in chapter 3.' : 'Settle in for a few days. Dr Noor sends her first patient soon.'}</p></div>`;
    const A = CLINIC.active(M), rank = { ask: 0, back: 0, try: 1, rest: 2 }, left = s => Math.max(1, Math.ceil((s.due - M.hour) / 24));
    const card = ([k, s]) => { const D = CLINIC.P[k], v = D.v[s.i], C = CINE.CAST[k], ask = s.st === 'ask', can = ask && CLINIC.lots(M).some(it => !CLINIC.stop(k, it) && CLINIC.judge(M, k, it).k >= 0.15);
      return `<button class="pcard ${ask ? 'ask' : ''} ${can && !hard() ? 'can' : ''}" style="--ck:${C.col}" data-info="pat:${k}">${careFace(k)}<span class="pctx"><b>${esc(C.name)}</b><small>${esc(C.role)}</small><em>${ask ? esc(CLINIC.needName(v.need)) : s.st === 'try' ? `Trying it at home · back in ${left(s)} d` : s.st === 'back' ? 'On the way back to you' : `Doing better · next visit in ${left(s)} d`}</em>${relBar(k, s)}</span><i class="pcgo">${ask ? (can && !hard() ? 'Help' : 'See') : '›'}</i></button>`; };
    const list = A.slice().sort((a, b) => rank[a[1].st] - rank[b[1].st]).map(card).join('') || '<p class="sub">Nobody is waiting. Dr Noor sends someone new every few days.</p>';
    const ords = c.ord.map(o => { const [pn, u] = CLINIC.OPROD[o.prod], h = CLINIC.ordHave(M, o), ok = h >= o.amt - 0.01;
      return `<div class="ocard ${ok ? 'ready' : ''}"><span class="otype">CLINIC SUPPLY</span><div class="ohd"><span><small>Harbour Street Clinic</small><b>${o.amt} ${esc(u)} ${esc(pn)}</b></span><em class="num">${money(o.pay)}</em></div><div class="otags"><span>${esc(CLINIC.KIND[o.kind][0])}</span><span class="grade g${o.grade}">${o.grade}</span><span>or better</span><span>${ic('clock')} ${Math.max(0, Math.round((o.due - M.hour) / 24))} days</span></div><div class="obar"><i style="width:${Math.min(100, h / o.amt * 100).toFixed(0)}%"></i></div><small class="sub">${ok ? 'Ready to deliver.' : `In store: ${fmt(h)} of ${o.amt} ${esc(u)}.`}</small><div class="oact">${ok ? `<button class="btn pri" data-cord="${o.id}">Deliver · ${money(o.pay)}</button>` : ''}<button class="btn ghost sm" data-cdrop="${o.id}">Pass</button></div></div>`; }).join('');
    const dn = Object.entries(c.p).filter(([, s]) => s.st === 'done');
    const wall = dn.length ? `<h3>Wall of thanks · ${dn.length} of ${CLINIC.ORDER.length}</h3><div class="pwall">${dn.map(([k]) => `<div style="--ck:${CINE.CAST[k].col}">${careFace(k)}<p>"${esc(CLINIC.P[k].end)}"<small>${esc(nm(k))}</small></p></div>`).join('')}</div>` : '';
    return `<div class="repcard"><div><small>Your practice</small><b>${c.help} visit${c.help === 1 ? '' : 's'} helped</b><small>${c.free ? `${c.free} free of charge · ` : ''}${dn.length} ${dn.length === 1 ? 'person' : 'people'} doing well</small></div><div class="repst"><b>${A.length}</b><small>in your care</small></div></div>${list}${ords ? `<h3>For the clinic</h3>${ords}` : ''}${wall}<p class="sub">Plants ease things beside a doctor's care. In real life, ask a doctor or pharmacist before you mix plants with medicine.</p>`;
  }
  let patFree = false;
  function sheetPat(k) {
    const M = MAIN, s = CLINIC.S(M).p[k], D = CLINIC.P[k]; if (!s) return ''; const C = CINE.CAST[k], v = D.v[s.i];
    const hist = s.log.length ? `<h3>So far</h3><div class="list tight">${s.log.slice(0, 6).map(l => row({ icon: l.r === 'great' || l.r === 'some' ? 'heart' : 'info', tone: l.r === 'great' ? 'good' : l.r === 'strong' ? 'warn' : '', title: esc(l.it || 'Remedy'), sub: `${esc(CLINIC.needName(D.v[l.i].need))} · ${{ great: 'helped a lot', some: 'helped a little', none: 'made no difference', strong: 'far too strong' }[l.r]}` })).join('')}</div>` : '';
    const head = `<div class="cahead" style="--ck:${C.col}">${careFace(k)}<div><b>${esc(C.name)}</b><small>${esc(C.role)}</small>${relBar(k, s)}</div></div>`;
    if (s.st === 'done') return `${head}<p class="pquote">"${esc(D.end)}"</p>${hist}`;
    if (s.st !== 'ask') return `${head}<div class="step info"><b>${s.st === 'try' ? 'Trying it at home' : s.st === 'back' ? 'On the way back' : 'Doing better'}</b><p>${s.st === 'try' ? `${esc(s.res.it)}. You'll hear how it went soon.` : 'You will see them again in a day or two.'}</p></div>${hist}`;
    const E = window.BLEND && BLEND.EFFECTS[v.need], doc = [D.doc, ...(D.avoid || []).map(a => `${C.name.split(' ')[0]} ${a[1]}`), v.no && v.no.includes('foggy') || (D.no || []).includes('dizzy') ? 'Clear head needed: nothing foggy or dizzy.' : ''].filter(Boolean);
    const cand = CLINIC.lots(M).map(it => ({ it, why: CLINIC.stop(k, it), j: CLINIC.judge(M, k, it) })).sort((a, b) => (a.why ? 1 : 0) - (b.why ? 1 : 0) || b.j.k - a.j.k);
    const good = cand.filter(x => hard() || x.why || x.j.k >= 0.15 || x.j.r === 'strong').slice(0, 14);
    const say = x => x.why ? ['stop', 'bad'] : hard() ? ['', ''] : x.j.r === 'great' ? ['good match', 'good'] : x.j.r === 'strong' ? ['too strong', 'warn'] : x.j.r === 'some' ? [x.j.low ? 'grade too low' : 'mild', 'mid'] : ['no match', ''];
    return `${head}${v.say.map(t => `<p class="pquote">"${esc(t)}"</p>`).join('')}
      <div class="step info"><b>${esc(CLINIC.needName(v.need))}${v.g && !hard() ? ` · grade ${ORDERS.qGrade(v.g + 0.01)} or better` : ''}</b><p class="full">${esc(v.try)}</p>${E && E.real ? `<p class="sub full">${esc(E.real)}</p>` : ''}</div>
      ${doc.length ? `<div class="step warn"><b>Dr Noor's note</b>${doc.map(t => `<p class="full">${esc(t)}</p>`).join('')}</div>` : ''}
      <h3>Choose a remedy</h3>${good.length ? `<div class="list tight">${good.map(x => { const [t, tn] = say(x); return `<div class="lrow ptry ${x.why ? 'no' : ''}"><span class="ltx"><b>${esc(x.it.name)}</b><small>${x.why ? esc(x.why) : `Uses ${amt(CLINIC.course(x.it), x.it.prod === 'blend' ? 'jar' : x.it.unit)} · grade ${gradeOf(x.it.q)}`}${t ? ' ' + pill(t, tn) : ''}</small></span>${x.why ? '' : `<button class="btn sm pri" data-cgive="${k}:${x.it.u}">${patFree ? 'Give' : money(CLINIC.fee(M, k, x.it))}</button>`}</div>`; }).join('')}</div>
      <div class="lrow sw"><span class="ltx"><b>No charge</b><small>Better for your name in the district than for your wallet</small></span><button class="tog ${patFree ? 'on' : ''}" data-cfree="1" aria-label="Toggle"></button></div>` : `<p class="sub">Nothing in your store fits yet. Grow the plant, then make a tea, tincture, oil, balm or blend in the Kitchen.</p>`}
      <div class="row" style="gap:8px;margin-top:10px"><button class="btn" data-proctab="make">Kitchen</button><button class="btn" data-goarea="nurs">Sow something</button></div>${hist}`;
  }
  const ODD = { giggles: 'Everything became very funny. The kettle most of all.', float: 'The floor was a suggestion for about an hour.', trails: 'My hands left ribbons in the air. Pretty ones.', slow: 'One song lasted a week.', melt: 'The clock went soft and slid down the wall.', echo: 'I heard myself say things before I said them.', whisper: 'The houseplants had opinions.', glow: 'Everything had a little light around it. Even the bin.', dream: 'I was asleep and awake and also a heron.' };
  let careBusy = false;
  function careTick() { // new faces and people coming back, one scene at a time
    if (!window.CLINIC || careBusy || campBusy || (window.CINE && CINE.busy()) || (window.SETP && SETP.busy()) || sheetFn || titleOn || mornBusy || liveBusy || !(MAIN.opt || {}).welcomed || (window.COOP && COOP.guest())) return;
    const c = MAIN.clinic; if (!c || !c.q.length || (MAIN.story && MAIN.story.ch !== 'own')) return;
    const [k, id] = c.q.shift(), D = CLINIC.P[id], s = c.p[id]; if (!s || !D) return;
    const C = CINE.CAST[id], bg = D.bg === 'home' ? 'clinic' : D.bg, sc = (e, x) => Object.assign({ bg, seed: 5, chars: [['you', 95, 'neutral', { s: .72 }], [id, 280, e, { s: .92 }]] }, x || {});
    careBusy = true; const done = f => { careBusy = false; if (f) f(); save(); hud(); view(); };
    if (k === 'new') { const v = D.v[0], first = CLINIC.storyCh(MAIN) == null && Object.keys(c.p).length === 1;
      const b = (first ? [{ scene: { bg: 'clinic', seed: 5, chars: [['noor', 200, 'smile', { s: .95 }]] }, who: 'noor', line: 'I\'m Dr Noor, from Harbour Street. My patients keep asking me about plants.', mood: 'hope' }, { who: 'noor', line: 'I do the medicine. You grow the rest, and we check each other. Deal?' }] : [])
        .concat(v.say.map((t, i) => Object.assign({ who: id, line: t }, i ? {} : { scene: sc(D.wild ? 'smirk' : 'sad'), mood: D.wild ? 'mystery' : 'sad' })), D.doc ? [{ scene: { bg, seed: 5, chars: [['noor', 200, 'serious', { s: .95 }]] }, who: 'noor', line: D.doc }] : [])
        .concat([{ scene: sc('neutral'), who: id, line: 'Can you make me something?', show: { who: id, kicker: 'NEW PATIENT', title: C.name, rows: [['Needs', CLINIC.needName(v.need)], ['Visits', String(D.v.length)]], note: v.try } }]);
      cut(b, () => done(() => toast(`${C.name} is waiting. Market › Patients.`))); return; }
    const R = CLINIC.settle(MAIN, id); if (!R) { done(); return; }
    const r = R.R.r, b = [];
    if (r === 'strong') {
      const o = R.R.odd, sd = R.R.side, face = 'surprised+' + rxOf(o ? [o] : [], sd ? [sd] : []), line = o ? ODD[o] : (SAY[sd] || 'It worked. The rest of it was a surprise.');
      b.push({ scene: sc(face), who: id, line, fx: o === 'melt' ? 'trip melt' : o ? 'trip' : '', mood: 'mystery' }, { who: id, line: (D.no || []).length || sd ? 'Interesting. But I need my head clear.' : 'Next time, a bit less universe, please.', fx: o ? 'trip' : '' },
        { scene: { bg, seed: 5, chars: [['noor', 200, 'smirk', { s: .95 }]] }, who: 'noor', line: o ? 'It has worn off, no harm done. Make it gentler: fewer passes, or a different pair.' : 'No harm done. Let it rest four nights, or add a plant that evens it out.', fx: '', mood: 'hope' });
    } else if (r === 'none') b.push({ scene: sc('sad'), who: id, line: 'I gave it two days. Nothing. Not even a small nothing.', mood: 'sad' }, { who: id, line: 'I\'d like to try again, if you would.' });
    else { b.push(Object.assign({ scene: sc(D.wild && R.R.odd ? 'smile+' + rxOf([R.R.odd]) : 'smile+good'), who: id, line: r === 'great' ? R.v.ok : R.v.some, mood: 'hope' }, D.wild ? { fx: 'trip' } : {}));
      if (R.R.low) b.push({ who: id, line: 'I think a better batch would do more.' });
      if (R.done) b.push({ scene: sc('smile'), who: id, line: D.end, show: { who: id, kicker: 'DOING WELL', title: C.name, rows: [['Visits', `${R.i + 1} of ${D.v.length}`], ['Reputation', `+${R.rep}`]] } }); }
    cut(b, () => done(() => { gainXP(R.xp + (R.done ? 40 : 0)); SIM.log(MAIN, `${C.name}: ${{ great: 'it helped a lot', some: 'it helped a little', none: 'it made no difference, they will try again', strong: 'far too strong, they need something gentler' }[r]}.`, R.good ? 'good' : 'warn');
      toast(R.done ? `${C.name} is doing well. +${R.rep} reputation` : R.good ? `${C.name} feels better. +${R.rep} reputation` : `${C.name} needs a different remedy.`, R.good ? 'good' : 'warn'); }));
  }
  /* ---------- v0.99 market front page: one tile per tab, what it's for and what's waiting there ---------- */
  function mktHome() {
    const M = MAIN, t = [], money$ = v => `<b class="cash num">${money(v)}</b>`;
    // orders
    const O = window.ORDERS ? ORDERS.state(M).orders : [], oReady = O.filter(o => ORDERS.canDeliver(M, o)), oPay = oReady.reduce((a, o) => a + o.pay, 0);
    const oLate = O.filter(o => !ORDERS.canDeliver(M, o) && (o.due - M.hour) / 24 < 3);
    t.push({ k: 'orders', ic: 'box', n: 'Orders', d: 'Fill what buyers ask for', tone: oReady.length ? 'go' : oLate.length ? 'warn' : '',
      s: oReady.length ? `${oReady.length} ready · ${money$(oPay)}` : oLate.length ? `${oLate.length} due soon` : O.length ? `${O.length} open` : 'None yet' });
    // make
    const vis = PROC.R.filter(r => !hidR(r) && !r.as), canMake = vis.filter(r => recState(r)[0] === 'good').length, bat = (G.batches || []).length;
    const ownEq = PROC.EQ.some(e => PROC.owned(G, e.id));
    // v1.07: making things lives in the Kitchen now; Next up still points there when a recipe is ready
    // sell
    const st = (G.stock || []).filter(i => i.g > 0.01 && !PROC.clinicOnly(i)), sv = stockVal();
    t.push({ k: 'store', ic: 'gauge', n: 'Sell', d: 'Goods, plants, cuttings, seeds', tone: M.web && M.web.back ? 'go' : '', s: M.web && M.web.back ? 'Your shop moved here' : st.length ? `${st.length} item${st.length > 1 ? 's' : ''} · ${money$(sv)}` : 'Store is empty' });
    // my stuff
    const seeds = (M.seeds || []).reduce((a, e) => a + (e.n > 0 ? e.n : 0), 0);
    t.push({ k: 'inv', ic: 'layers', n: 'My stuff', d: 'Everything you own', tone: '', s: `${money$(M.money)} cash${seeds ? ` · ${seeds} seeds` : ''}` });
    // patients first: helping people is the point of the place
    if (window.CLINIC) { const w = careWait(), cn = CLINIC.active(M).length; t.unshift({ k: 'care', ic: 'heart', n: 'Patients', d: 'People who need your help', tone: w.length ? 'go' : '', s: !careOn() ? 'Nobody yet' : w.length ? `${w.length} waiting` : cn ? `${cn} in your care` : 'All quiet' }); }
    // one clear next step
    const nx = oReady.length ? ['orders', `Deliver ${oReady.length} order${oReady.length > 1 ? 's' : ''}`, money(oPay)]
      : canMake && st.length ? ['make', `Make something in the Kitchen`, `${canMake} recipe${canMake > 1 ? 's' : ''}`]
      : oLate.length ? ['orders', 'An order is due soon', `${Math.max(0, Math.round((oLate[0].due - M.hour) / 24))} d left`]
      : st.length ? ['store', 'Sell or keep your harvest', money(sv)]
      : O.length ? ['orders', 'See what buyers want', `${O.length} open`] : null;
    const next = nx ? `<button class="mh-next" data-proctab="${nx[0]}"><small>Next up</small><b>${esc(nx[1])}</b><em class="num">${nx[2]}</em><i>›</i></button>`
      : `<div class="mh-next idle"><small>Next up</small><b>Harvest a crop to fill your store</b></div>`;
    return next + `<div class="mh-grid">${t.map(x => `<button class="mh-t ${x.tone}${x.back ? ' back' : ''}" data-proctab="${x.k}"><span class="mh-ic">${ic(x.ic)}</span><b>${x.n}</b><small>${x.d}</small><em>${x.s}</em></button>`).join('')}</div>`;
  }
  function procBody() {
    if (procTab === 'home') return mktHome();
    if (procTab === 'orders' && window.ORDERS) return ordersBody();
    if (procTab === 'care') return careBody();
    if (procTab === 'inv') return invBody();
    if (procTab === 'make') return makeBody();
    if (procTab === 'blend') return blendBody();
    if (procTab === 'store') {
      const head = shopNote() + sellSeg(); if (sellT !== 'goods') return head + liveBody();
      const st = (G.stock || []).slice().sort((a, b) => (a.prod ? 1 : 0) - (b.prod ? 1 : 0) || PROC.value(G, b) - PROC.value(G, a));
      const raw = st.filter(i => !i.prod), prod = st.filter(i => i.prod);
      const rowOf = it => { const k = PROC.marketKey(it), h = PROC.hist(G, k, 14), c = chg(h[h.length - 2], h[h.length - 1]), uv = PROC.unitValue(G, it), [, sym] = PROC.keyInfo(k);
        return `<div class="trow ${PROC.fresh(G, it) < 1 ? 'aging' : ''}"><button class="tmain" data-info="stk:${it.u}"><b>${esc(it.name)}</b><small><em class="sym">${sym}</em> ${amt(it.g, it.unit)} · <span class="grade g${gradeOf(it.q).replace('+', 'p')}">${gradeOf(it.q)}</span> · ${freshTxt(it)}</small></button>${spark(h, 64, 26)}<span class="tpx"><b class="num">${uv < 0.1 ? '$' + uv.toFixed(3) : uv < 100 ? '$' + uv.toFixed(2) : money(uv)}<small>/${esc(it.unit.split(' ')[0])}</small></b>${chgTxt(c)}</span>${PROC.clinicOnly(it) ? `<button class="btn sm tsell" data-proctab="care"><span class="num">—</span><small>Patients</small></button>` : `<button class="btn sm tsell" data-psell="${it.u}:1"><span class="num">${money(PROC.value(G, it))}</span><small>Sell</small></button>`}</div>`; };
      return head + `<div class="mixsum"><div class="mstat"><b>${money(stockVal())}</b><span>store value today</span></div><div class="mstat"><b>${money(G.sold || 0)}</b><span>sold so far</span></div><div class="mstat"><b>${(G.batches || []).length}</b><span>batches running</span></div></div>
        ${st.length ? `<div class="row" style="justify-content:space-between;align-items:center;margin:12px 0 4px"><h3 style="margin:0">In store</h3><button class="btn sm" data-psellall="1">Sell everything · ${money(stockVal())}</button></div>` : ''}
        ${raw.length ? `<div class="thead"><span>Produce</span><span>14 d</span><span>Price</span><span>Value</span></div><div class="tlist">${raw.map(rowOf).join('')}</div>` : ''}
        ${prod.length ? `<div class="thead"><span>Products</span><span>14 d</span><span>Price</span><span>Value</span></div><div class="tlist">${prod.map(rowOf).join('')}</div>` : ''}
        ${!st.length ? `<div class="empty">${ic('box', 'huge')}<h2>Your store is empty</h2><p class="sub">Harvests land here. Sell them as they are, or turn them into products in Make to earn more.</p></div>` : ''}
        <div class="list" style="margin-top:14px"><div class="lrow sw"><span class="ltx"><b>Sell harvests straight away</b><small>Skip the store and sell every harvest at today's price</small></span><button class="tog ${G.opt.autosell ? 'on' : ''}" data-opt="autosell" aria-label="Toggle"></button></div></div>`;
    }
    const tiers = ['Budget', 'Mid-range', 'Pro'];
    return `<p class="sub">Each machine runs one batch at a time. Tap for what it makes.</p>` + tiers.map(t => `<h4 class="lh">${t}</h4><div class="list">${PROC.EQ.filter(e => e.tier === t).map(e => { const own = PROC.owned(G, e.id), lk = !G.opt.sandbox && PROC.lvlFor(e) > level(); return row({ title: esc(e.name), sub: esc(e.desc.split('. ')[0]), right: own ? pill(PROC.count(G, e.id) > 1 ? `Owned ×${PROC.count(G, e.id)}` : 'Owned', 'good') : lk ? pill(`${ic('lock')} Level ${PROC.lvlFor(e)}`, '') : money(e.cost), rtone: own ? '' : G.money >= e.cost ? 'price' : 'price dim', data: { info: 'peq:' + e.id } }); }).join('')}</div>`).join('');
  }
  /* ---------- v0.95 market: what you can make now, order plans, everything you own ---------- */
  let makeAll = false, sellT = 'goods', sellArm = null;
  const planTxt = (o, P) => {
    const nm = esc(shortName(P.S)), L = Math.max(0, Math.round(P.left));
    if (P.st === 'ready') return ['good', 'Ready: deliver it from your store'];
    if (P.st === 'make') return ['good', `You have the ${nm}: make it now (${P.procD} d)`];
    if (P.st === 'machine') return ['warn', `You have the ${nm}, but need a ${esc(P.eqMiss.map(e => e.name.split(',')[0]).join(' + '))}`];
    if (P.st === 'growing') return ['good', `On track: your ${nm} crops in about ${P.g[0].d} d${P.r ? ` + ${P.procD} d to make` : ''}`];
    if (P.st === 'sow') return [P.spare < 10 ? 'warn' : 'good', `Plant ${nm} now: about ${P.fresh} d from seed${P.r ? ` + ${P.procD} d to make` : ''}, ${L} d left`];
    return ['bad', `Too tight: needs about ${P.eta} d, ${L} d left`];
  };
  function sheetOrd(id) {
    const M = ORDERS.state(MAIN), o = M.orders.find(x => x.id === +id); if (!o) return `${sheetHead('box', 'Order gone')}<p class="sub">This order was delivered, declined or ran out.</p>`;
    if (o.type === 'blend') return sheetBlOrd(o);
    const P = ORDERS.plan(M, o), S = P.S, fav = o.type === 'favour', pr = o.type === 'prod', [tn, tx] = planTxt(o, P), L = Math.max(0, Math.round(P.left));
    const kind = o.friend ? 'Friend request' : fav ? 'Friend favour' : pr ? 'Product order' : 'Raw crop order';
    const why = fav ? 'A friend or neighbour wants a little of your everyday produce. It pays a little, builds goodwill and reputation, and there is no penalty if you let it go.' : pr ? `A business wants a made product, not the raw crop. You grow ${esc(shortName(S))}, then turn it into ${esc(o.prodName)} in your kitchen.` : `A business wants raw ${esc(shortName(S))} straight from harvest, graded ${o.grade} or better. High-value crops sell raw.`;
    const steps = [];
    const done = (ok, t) => steps.push(`<li class="${ok ? 'ok' : ''}">${t}</li>`);
    if (pr) {
      done(P.rawIn >= P.needRaw * 0.9 || P.have >= o.grams, `Grow and harvest about ${fmt(P.needRaw > 50 ? Math.round(P.needRaw / 10) * 10 : P.needRaw)} g of ${esc(shortName(S))}${P.g.length ? ` (you have ${P.g.length} growing, the first crops in about ${P.g[0].d} d)` : ` (about ${P.fresh} d from seed under good care)`}`);
      done(P.eqOk, P.eqOk ? `Your ${esc(P.r.eq.map(g => PROC.eq(g.find(x => PROC.owned(G, x)) || g[0]).name.split(',')[0]).join(' + '))} is ready for it` : `Buy the ${esc(P.eqMiss.map(e => e.name.split(',')[0].toLowerCase()).join(' + '))} (${money(P.eqMiss.reduce((a, e) => a + e.cost, 0))}) in Shop › Kitchen`);
      done(P.have >= o.grams, `Make ${esc(o.prodName)} (${hrsTxt(P.r.hrs || 24)}), then keep it in the store`);
    } else done(P.have >= o.grams, `Grow and harvest ${o.grams} ${esc(o.unit)} of ${esc(shortName(S))}${P.g.length ? ` (you have ${P.g.length} growing, the first crops in about ${P.g[0].d} d)` : ` (about ${P.fresh} d from seed under good care)`}`);
    done(false, `Deliver from Market › Orders before the deadline${fav ? '' : `, at grade ${o.grade} or better`}`);
    const grade = fav ? 'Any grade will do.' : `Grade comes from how well the plant was grown and, for products, how well you ran the machine. ${o.grade} means a quality score of ${Math.round(ORDERS.gradeQ(o.grade) * 100)}+.`;
    const btn = P.st === 'ready' ? `<button class="btn pri wide" data-odeliver="${o.id}">Deliver · ${money(o.pay)}</button>` : P.st === 'make' ? `<button class="btn pri wide" data-info="rec:${o.prod}">Make ${esc(o.prodName)}</button>` : P.st === 'machine' ? `<button class="btn pri wide" data-info="peq:${P.eqMiss[0].id}">See the ${esc(P.eqMiss[0].name.split(',')[0])}</button>` : `<button class="btn pri wide" data-oplant="${o.sp}">${P.g.length ? 'Plant another' : 'Plant it now'}</button>`;
    return `${sheetHead(fav ? 'heart' : pr ? 'flask' : 'box', `${o.grams} ${esc(o.unit)} ${pr ? esc(o.prodName) + ' · ' : ''}${esc(shortName(S))}`, `${kind} · ${esc(o.buyer)}`)}
      <div class="specs"><div><span>Pays</span><b>${money(o.pay)}</b></div><div><span>Time left</span><b>${L} days</b></div><div><span>Grade</span><b>${fav ? 'any' : o.grade + '+'}</b></div><div><span>Reward</span><b>+${o.xp} XP · +${o.rep} rep</b></div></div>
      <div class="step ${tn === 'bad' ? 'warn' : tn === 'warn' ? 'info' : 'good'}"><b>${tx}</b>${P.st === 'late' ? `<p>${fav ? 'No harm in letting it go.' : 'Declining costs 1 reputation; missing the deadline costs 3. If you already have plants close to harvest, it may still work.'}</p>` : ''}</div>
      ${sec('What they want', why)}
      <div class="ssec"><h4>How to fill it</h4></div><ul class="osteps">${steps.join('')}</ul>
      ${sec('Grade', grade)}
      ${o.trust ? sec('This buyer', `Remembers you (${ORDERS.trustTier(o.trust)}): orders are ${o.loyal}% bigger and pay more.${o.wants ? ` They expect your usual grade, ${o.wants}.` : ''}`) : ''}
      ${btn}<button class="btn ghost wide" data-odecline="${o.id}">Decline${fav ? '' : ' (−1 reputation)'}</button>`;
  }

  // Make: lead with what you can make right now, then what your store could become, then the rest
  function makeBody() {
    const vis = PROC.R.filter(r => !hidR(r) && !r.as), st = vis.map(r => [r, recState(r)]);
    const ready = st.filter(([, s]) => s[0] === 'good' || s[0] === 'warn'), missIn = st.filter(([r, s]) => !s[0] && s[2] !== 'lock'), needEq = st.filter(([, s]) => s[2] === 'lock');
    const eqN = r => r.eq.map(g => PROC.eq(g.find(x => PROC.owned(G, x)) || g[0]).name.split(',')[0]).join(' + ');
    const needs = r => { const w = recWorks(r); return (w.raw.length ? w.raw.slice(0, 3).join(', ') + (w.raw.length > 3 ? '…' : '') : w.prods.slice(0, 2).join(' or ')) + (r.in2 ? ` + ${r.in2.label}` : ''); };
    const rr = ([r, s]) => row({ title: esc(r.name) + (r.in2 ? ' ' + pill('combo', 'mid') : ''), sub: s[0] ? `${esc(s[1])} · ${esc(eqN(r))}` : `Needs ${esc(needs(r))}`, right: s[0] === 'good' ? pill('Make', 'good') : s[0] === 'warn' ? pill('Busy', 'warn') : '', tone: s[0], data: { info: 'rec:' + r.id } });
    const stock = (G.stock || []).filter(it => it.g > 0.01 && PROC.fresh(G, it) > 0 && !PROC.clinicOnly(it));
    const becomes = stock.map(it => [it, vis.filter(r => { try { return r.in(it); } catch (e) { return false; } })]).filter(x => x[1].length).slice(0, 8);
    const bc = becomes.length ? `<h3>Your store could become</h3>${becomes.map(([it, rs]) => `<div class="becomes"><div><b>${esc(it.name)}</b><small>${amt(it.g, it.unit)} · grade ${gradeOf(it.q)}</small></div><div class="bchips">${rs.slice(0, 6).map(r => { const s = recState(r); return `<button data-info="rec:${r.id}" class="${s[0] === 'good' ? 'ok' : s[2] === 'lock' ? 'lk' : ''}">${s[2] === 'lock' ? ic('lock') : ''}${esc(r.name)}</button>`; }).join('')}</div></div>`).join('')}<p class="sub">Green: you can make it now. Lock: you need the machine first.</p>` : '';
    const head = `${(G.batches || []).length ? `<h3>In progress</h3>${batchCards()}` : ''}<div class="row" style="margin-bottom:8px"><button class="btn ghost" style="flex:1" data-shopat="kitchen">${ic('box')} Machines · ${PROC.EQ.filter(e => PROC.owned(G, e.id)).length} owned</button><button class="btn ghost" style="flex:1" data-openbook="kitchen">${ic('star')} Recipe book</button></div><div class="chipbar"><button data-mkall="0" class="${makeAll ? '' : 'on'}">What I can make</button><button data-mkall="1" class="${makeAll ? 'on' : ''}">Every recipe · ${vis.length}</button></div>`;
    if (makeAll) {
      const grps = [...new Set(vis.map(r => r.grp))];
      return head + grps.map(gname => { const rs = st.filter(([r]) => r.grp === gname); return rs.length ? `<h4 class="lh">${esc(gname)}</h4><div class="list">${rs.map(rr).join('')}</div>` : ''; }).join('');
    }
    const top = ready.length ? `<h3>Ready to make now <small>${ready.length}</small></h3><div class="list">${ready.map(rr).join('')}</div>`
      : `<div class="step info"><b>Nothing is ready to make right now</b><p>${stock.length ? 'None of your machines take what is in your store. See what it could become below, or buy the machine it needs.' : 'Your store is empty. Harvest a crop and keep it (don\'t sell it) to make products from it.'}</p></div>`;
    const mi = missIn.length ? `<h3>Your machines, missing ingredients <small>${missIn.length}</small></h3><div class="list">${missIn.slice(0, 10).map(rr).join('')}</div>${missIn.length > 10 ? `<button class="btn ghost wide" data-mkall="1">See all ${vis.length} recipes</button>` : ''}` : '';
    const ne = needEq.length && !PROC.EQ.some(e => PROC.owned(G, e.id)) ? `<div class="step info"><b>Start with one cheap machine</b><p>A food dehydrator ($90) dries herbs, chillies, fruit and roots. A tea kit ($60) or soap moulds ($85) are just as cheap.</p><button class="btn sm" data-shopat="kitchen">Kitchen machines</button></div>` : '';
    return head + top + bc + mi + ne;
  }

  // My stuff: one place for everything you own
  function invBody() {
    const M = MAIN, sect = (t, n, body) => body ? `<h3>${t} <small>${n}</small></h3><div class="list tight">${body}</div>` : '';
    const ir = (icon, t, sub, right, data) => data ? row({ icon, title: t, sub, right, data }) : `<div class="lrow static"><span class="lic">${ic(icon)}</span><span class="ltx"><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</span>${right != null ? `<span class="lrt">${right}</span>` : ''}</div>`;
    const stock = (M.stock || []).filter(it => it.g > 0.01);
    const s1 = sect('In your store', stock.length, stock.slice(0, 30).map(it => ir(it.prod ? 'flask' : 'leaf', esc(it.name), `${amt(it.g, it.unit)} · grade ${gradeOf(it.q)} · ${freshTxt(it)}`, PROC.clinicOnly(it) ? 'patients' : money(PROC.value(M, it)), { info: 'stk:' + it.u })).join(''));
    const seeds = (M.seeds || []).filter(e => e.n > 0), pol = window.BREED && BREED.pollen ? BREED.pollen(M) : (M.pollen || []);
    const s2 = sect('Seeds and pollen', seeds.length + pol.length, seeds.map(e => ir('sprout', esc(e.name), e.gx && window.CROSS ? esc(CROSS.vaultSub(e)) : `${e.gen ? 'F' + e.gen + ' · ' : ''}${e.fem ? 'feminized' : 'regular'}${e.mom && e.dad && !e.caps && !e.gx ? ` · ${esc(e.mom.name || e.mom.strain)} × ${esc(e.dad.name || e.dad.strain)}` : ''}`, `${e.n} ${e.kind === 'cut' ? 'cuttings' : 'seeds'}`)).join('') + pol.map(x => ir('drop', esc(x.label || 'Pollen'), `collected day ${day(x.h)}`, `${x.g} doses`)).join(''));
    const tents = EQUIPMENT.tents.filter(t => (M.ownedTents || []).includes(t.id)), lights = {};
    for (const c of M.cells || []) if (c && c.id) lights[c.id] = (lights[c.id] || 0) + 1;
    for (const k in M.spareLights || {}) if (M.spareLights[k] > 0) lights[k] = (lights[k] || 0) + M.spareLights[k];
    const L = Object.entries(lights).map(([id, n]) => { const x = EQUIPMENT.lights.find(l => l.id === id); return x ? ir('sun', esc(x.name), `${x.watts} W${M.spareLights && M.spareLights[id] ? ` · ${M.spareLights[id]} spare` : ''}`, `× ${n}`) : ''; }).join('');
    const fans = EQUIPMENT.fans.filter(f => (M.ownedFans || []).includes(f.id)).map(f => ir('fan', esc(f.name), `${f.cfm} CFM${M.fan && M.fan.id === f.id ? ' · in use' : ''}`)).join('');
    const gear = EQUIPMENT.gear.filter(g => M.gear && g.id in M.gear).map(g => ir('box', esc(g.name), esc((g.desc || '').split('.')[0]), (M.gearN && M.gearN[g.id] > 1 ? `× ${M.gearN[g.id]}` : '') + (M.gear[g.id] ? '' : ' off'))).join('');
    const supp = EQUIPMENT.supp.filter(x => (M.ownedSupp || []).includes(x.id)).map(x => ir('sun', esc(x.name), esc((x.desc || '').split('.')[0]), M.suppN && M.suppN[x.id] > 1 ? `× ${M.suppN[x.id]}` : '')).join('');
    const s3 = sect('Tent', tents.length + Object.keys(lights).length + (M.ownedFans || []).length, tents.map(t => ir('tent', esc(t.name), `${t.slots} sites${M.tent === t.id ? ' · in use' : ''}`)).join('') + L + fans + supp + gear);
    const pots = [], cnt = (w, lbl) => { const inv = w && w.inv; if (!inv) return; for (const [id, n] of Object.entries(inv.pot || {})) { if (!n) continue; const P = EQUIPMENT.pots.find(x => x.id === id); const used = (w.plants || []).filter(p => p.pot === id).length; if (P) pots.push(ir('box', esc(P.name), `${lbl} · ${used} in use, ${Math.max(0, n - used)} free`, `× ${n}`)); } };
    cnt(M, 'Tent'); cnt(M.garden, 'Garden'); cnt(M.nursery, 'Nursery');
    const s4 = sect('Pots and trays', pots.length, pots.join(''));
    const gi = M.garden && window.GARDEN ? GARDEN.owned(M.garden) : [];
    const s5 = sect('Garden', gi.length, gi.map(x => ir('leaf', esc(x.name), esc(((x.desc || x.sub || '') + '').split('.')[0]), M.garden.items[x.id] > 1 ? `× ${M.garden.items[x.id]}` : '')).join(''));
    const N = M.nursery, ng = N && window.NURSERY ? NURSERY.GEAR.filter(g => g.slot === 'gel' ? N.gel > 0 : NURSERY.owns(N, g.id)) : [];
    const s6 = sect('Nursery', ng.length, ng.map(g => ir('tray', esc(g.name), esc((g.desc || '').split('.')[0]), g.slot === 'gel' ? `${N.gel} left` : '')).join(''));
    const eq = PROC.EQ.filter(e => PROC.owned(M, e.id));
    const s7 = sect('Kitchen machines', eq.length, eq.map(e => ir('flask', esc(e.name), `${e.tier}${PROC.busy(M, e.id) ? ' · busy' : ' · free'}`, '', { info: 'peq:' + e.id })).join(''));
    const w = M.web, s8 = w && w.name ? `<h3>Your label</h3><div class="list tight">${row({ icon: 'star', title: esc(w.name), sub: esc(w.tag || 'Name, look and colours'), data: { info: 'wdesign' } })}</div>` : '';
    const all = s1 + s2 + s3 + s4 + s5 + s6 + s7 + s8;
    return `<div class="mixsum"><div class="mstat"><b>${money(M.money)}</b><span>cash</span></div><div class="mstat"><b>${money(stockVal())}</b><span>store value</span></div><div class="mstat"><b>${seeds.reduce((a, e) => a + e.n, 0)}</b><span>seeds saved</span></div></div>${all || '<p class="sub">Nothing yet.</p>'}<p class="sub">Nutrients are paid for as you feed, so they are not stocked.</p>`;
  }

  /* ---------- your label (from the old web shop): name, look and colours for what you make ---------- */
  const PAL = k => (ESHOP.PALETTES.find(p => p.k === k) || ESHOP.PALETTES[0]).c;
  function wArt(L, c) {
    const S = L.sp ? SIM.species(L.sp) : null, col = S && S.look && S.look.col ? `rgb(${S.look.col.join(',')})` : '#5f9a4a', k = L.kind, pr = L.it && L.it.prod || '';
    const leaf = (x, y, r, a) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.45}" transform="rotate(${a} ${x} ${y})" fill="${col}"/>`;
    let g;
    if (k === 'plant') g = `<path d="M20 44h24l-3 14H23z" fill="${c[3]}"/><rect x="18" y="40" width="28" height="5" rx="1.5" fill="${c[3]}" opacity=".85"/><path d="M32 41V22" stroke="#3b5d33" stroke-width="2"/>${leaf(25, 30, 8, -30)}${leaf(39, 28, 8, 30)}${leaf(27, 20, 7, -50)}${leaf(37, 17, 7, 45)}${leaf(32, 12, 6, 90)}`;
    else if (k === 'cut') g = `<rect x="26" y="28" width="12" height="30" rx="5" fill="${c[2]}" opacity=".35" stroke="${c[1]}" stroke-opacity=".4"/><path d="M32 54V16" stroke="#3b5d33" stroke-width="2"/>${leaf(26, 22, 7, -35)}${leaf(38, 18, 7, 35)}${leaf(32, 12, 5, 90)}`;
    else if (k === 'seed') g = `<rect x="16" y="10" width="32" height="46" rx="2" fill="${c[3]}"/><rect x="19" y="13" width="26" height="24" fill="${c[0]}"/><path d="M32 34V22" stroke="#3b5d33" stroke-width="1.6"/>${leaf(28, 24, 5, -30)}${leaf(36, 22, 5, 30)}<rect x="19" y="41" width="26" height="3" fill="${c[1]}" opacity=".5"/><rect x="19" y="47" width="18" height="2.5" fill="${c[1]}" opacity=".35"/>`;
    else if (/wine|ale|brandy|botanical|vodka|liqueur|kombucha|juice|citruswine/.test(pr)) g = `<path d="M27 8h10v10c6 3 8 7 8 13v25H19V31c0-6 2-10 8-13z" fill="${c[2]}"/><rect x="21" y="34" width="22" height="13" fill="${c[0]}"/><rect x="27" y="4" width="10" height="5" fill="${c[1]}"/>`;
    else if (/eo|tincture|vanillaext/.test(pr)) g = `<rect x="23" y="22" width="18" height="34" rx="3" fill="#7a4a1e"/><rect x="26" y="12" width="12" height="11" rx="2" fill="${c[1]}"/><rect x="25" y="34" width="14" height="10" fill="${c[0]}"/>`;
    else if (/soap/.test(pr)) g = `<rect x="12" y="26" width="40" height="22" rx="7" fill="${c[2]}"/><rect x="16" y="30" width="32" height="14" rx="5" fill="${c[0]}" opacity=".35"/>${leaf(32, 37, 6, 0)}`;
    else if (/tea|blend|provence|pepitas|popcorn|cornmeal|dryherb|digest|sleep|bathsoak|rootpowder|drychili|dryfruit|coffee|nibs|cacao/.test(pr)) g = `<path d="M16 16h32l-2 42H18z" fill="${c[3]}"/><rect x="16" y="12" width="32" height="6" fill="${c[1]}" opacity=".6"/><rect x="21" y="28" width="22" height="16" fill="${c[0]}"/>${leaf(32, 36, 5, 20)}`;
    else if (pr) g = `<rect x="18" y="20" width="28" height="36" rx="5" fill="${col}" opacity=".85"/><rect x="17" y="13" width="30" height="8" rx="2" fill="${c[1]}"/><rect x="21" y="30" width="22" height="14" fill="${c[0]}"/>`;
    else g = `<circle cx="26" cy="38" r="12" fill="${col}"/><circle cx="39" cy="40" r="10" fill="${col}" opacity=".85"/><circle cx="32" cy="28" r="9" fill="${col}" opacity=".7"/>${leaf(33, 18, 6, -20)}`;
    return `<svg viewBox="0 0 64 64" class="wart">${g}</svg>`;
  }
  function wPreview(w) {
    const c = PAL(w.pal), jar = { kind: 'stock', it: { prod: 'tea' }, sp: 'flower_herb_lavender_munstead' };
    return `<div class="wsite ws-${w.style}" style="--w0:${c[0]};--w1:${c[1]};--w2:${c[2]};--w3:${c[3]}"><div class="whero"><h1>${esc(w.name || 'Your label')}</h1><p>${esc(w.tag || LABEL_TAG)}</p></div><div class="wgrid one"><div class="wcard">${wArt(jar, c)}</div></div></div>`;
  }
  const LABEL_TAG = 'Grown by hand';
  function wDesign(w) {
    return `<label class="f">Name</label><input id="wname" class="search" maxlength="28" placeholder="e.g. Rooftop Botanica" value="${esc(w.name)}" autocomplete="off">
      <label class="f">Tagline</label><input id="wtag" class="search" maxlength="48" placeholder="${LABEL_TAG}" value="${esc(w.tag || '')}" autocomplete="off">
      <h4 class="lh">Look</h4><div class="wstyles">${ESHOP.STYLES.map(s => `<button data-wstyle="${s.k}" class="${w.style === s.k ? 'on' : ''}"><b>${esc(s.name)}</b><small>${esc(s.sub)}</small></button>`).join('')}</div>
      <h4 class="lh">Colours</h4><div class="wpals">${ESHOP.PALETTES.map(p => `<button data-wpal="${p.k}" class="${w.pal === p.k ? 'on' : ''}" title="${esc(p.name)}">${p.c.map(x => `<i style="background:${x}"></i>`).join('')}<small>${esc(p.name)}</small></button>`).join('')}</div>`;
  }
  function sheetWDesign() { const w = ESHOP.W(MAIN); return `${sheetHead('star', 'Your label', 'Changes show at once')}${wPreview(w)}${wDesign(w)}`; }

  /* ---------- v1.67 Sell: store goods, whole plants, cuttings and seeds in one place, paid on the spot ---------- */
  const SELL_T = [['goods', 'Goods'], ['plants', 'Plants'], ['cut', 'Cuttings'], ['seed', 'Seeds']];
  const sellSeg = () => `<div class="seg sellseg">${SELL_T.map(([k, n]) => `<button data-sellt="${k}" class="${sellT === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
  const shopNote = () => MAIN.web && MAIN.web.back ? `<div class="step info"><b>Your web shop is now part of Sell</b><p class="full">${esc(ESHOP.backTxt(MAIN.web))}</p><button class="btn sm" data-wback="1">OK</button></div>` : '';
  function liveBody() {
    const M = MAIN, low = sp => ESHOP.demand(M, sp) < 0.85 ? ' · price down, you sold a lot' : '';
    if (sellT === 'seed') {
      const ss = (M.seeds || []).filter(e => e.n >= 5 && !ESHOP.banned(e.sp));
      return ss.length ? `<div class="list tight">${ss.map(e => { const k = Math.floor(e.n / 5); return `<div class="lrow static"><span class="ltx"><b>${esc(e.name)}</b><small class="full">${e.n} seeds · ${e.gen ? 'your F' + e.gen : 'shop seed'}${low(e.sp)}</small></span><button class="btn sm" data-sellseed="${e.id}:1">1 pack · ${money(ESHOP.packPrice(M, e))}</button>${k > 1 ? `<button class="btn sm" data-sellseed="${e.id}:99">All ${k}</button>` : ''}</div>`; }).join('')}</div><p class="sub">Packs of 5. Your own crosses sell for more.</p>`
        : `<div class="empty">${ic('sprout', 'huge')}<h2>No seeds to sell</h2><p class="sub">You need 5 or more of one kind in your vault. Save seed from your plants, or breed your own.</p></div>`;
    }
    const cut = sellT === 'cut', ps = worldsList().flatMap(([k, W, n]) => W.plants.filter(p => p.health > 0 && !ESHOP.banned(p.sp)).map(p => [k, W, n, p]));
    if (!ps.length) return `<div class="empty">${ic('sprout', 'huge')}<h2>No plants to sell</h2><p class="sub">${cut ? 'Cuttings come from' : 'Sell'} living plants in your tent, garden or nursery.</p></div>`;
    return `<div class="list tight">${ps.map(([k, W, n, p]) => { const S = SIM.species(p.sp), id = `${k}:${p.id}`, why = cut ? ESHOP.cutState(p, S) : ESHOP.plantState(p), v = cut ? ESHOP.cutPrice(M, p) * ESHOP.cutCount(p) : ESHOP.plantPrice(M, p), arm = !cut && sellArm === id;
      return `<div class="lrow static"><span class="ltx"><b>${esc(pName(p, S))}</b><small class="full">${n} ${W.outdoor ? 'spot' : W.nurs ? 'cell' : 'site'} ${p.slot + 1} · ${why ? esc(why) : `day ${Math.floor(p.ageH / 24) + 1} · ${Math.round(p.height)} cm · ${Math.round(p.health)}%${low(p.sp)}`}</small></span>${why ? '' : `<button class="btn sm${arm ? ' warnb' : ''}" data-${cut ? 'sellcut' : 'sellplant'}="${id}">${arm ? 'Sure? ' : cut ? `${ESHOP.cutCount(p)} for ` : ''}${money(v)}</button>`}</div>`; }).join('')}</div><p class="sub">${cut ? 'Takes 2 to 4 tips. The plant recovers in a few days; next round in two weeks.' : 'The whole plant goes, and its spot is free. A full harvest usually earns more.'}</p>`;
  }
  const worldsList = () => [['t', MAIN, 'Tent'], ['g', MAIN.garden, 'Garden'], ['n', MAIN.nursery, 'Nursery']].filter(x => x[1] && x[1].plants);
  const wpById = key => { const [k, id] = key.split(':'), W = (worldsList().find(x => x[0] === k) || [])[1]; return W ? [W, W.plants.find(p => p.id === +id)] : [null, null]; };

  /* ---------- grow diary and hall of fame ---------- */
  let diaF = '';
  // v1.46 collection: every species you have grown, by group, with a next target
  /* weekly challenge (js/weekly.js): one crop each week, best single harvest value, top 10 board */
  let wkBusy = 0;
  function weeklyHTML() {
    const W = window.WEEKLY, c = W && W.cur(); if (!c) return '';
    const st = W.S(MAIN), sc = st ? W.score(MAIN) : 0, left = W.left(), d = Math.ceil(left / 864e5), me = W.pid();
    if (st && W.ready() && !wkBusy && Date.now() - (st.at || 0) > 15000) { st.at = Date.now(); wkBusy = 1; W.post(MAIN).then(() => W.load(true)).then(() => { wkBusy = 0; if (sheetFn === diaryView || sheetFn) renderSheet(true); }); }
    const rows = W.ready() ? (W._rows || []) : [];
    if (W.ready() && !wkBusy && !W._ld) { W._ld = 1; W.load().then(r => { W._rows = r; W._ld = 0; if (sheetFn) renderSheet(true); }); }
    const nm = W.name();
    const join = !st ? `<button class="btn sm pri" data-wk="join">Join this week</button>` : `<p class="sub">Your best: <b>$${sc}</b>${sc ? '' : ' · harvest it to score'}</p>`;
    const nameIn = st && !nm ? `<div class="lrow"><input id="wkname" class="search" maxlength="14" placeholder="Your name for the board" style="flex:1"><button class="btn sm" data-wk="name">Save</button></div>` : '';
    const board = rows.length ? rows.map((r, i) => `<div class="collr"><span>${i + 1}. ${esc(r.n)}${r.id === me ? ' (you)' : ''}</span><b>$${r.s}</b></div>`).join('') : `<p class="sub">${W.off() ? 'The board is not switched on yet.' : 'No scores yet. Be the first.'}</p>`;
    return `<div class="coll"><h3>Weekly challenge <small>${d} day${d === 1 ? '' : 's'} left</small></h3><p class="sub">Grow ${esc(c.name)} and make the most valuable single harvest this week.</p>${join}${nameIn}${st && MAIN.devEver ? '<p class="sub">Test saves are not posted.</p>' : ''}${W.ready() ? board : ''}</div>`;
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-wk]'); if (!b || !window.WEEKLY) return; snd('tap');
    if (b.dataset.wk === 'join') { WEEKLY.join(MAIN); toast('Joined. Harvest this week\'s crop to post a score.', 'good'); }
    if (b.dataset.wk === 'name') { const v = (($('#wkname') || {}).value || '').trim(); if (!v) { toast('Type a name first.', 'warn'); return; } WEEKLY.setName(v); const st = WEEKLY.S(MAIN); if (st) st.at = 0; }
    renderSheet(true);
  });
  function collectionHTML(B) {
    const have = new Set(); for (const e of B) if (e.sp) have.add(e.sp); for (const h of MAIN.harvests || []) if (h.id) have.add(h.id); for (const W of [MAIN, MAIN.garden, MAIN.nursery]) for (const p of (W && W.plants) || []) have.add(p.sp);
    const by = {}; for (const S of PLANTS) { const c = S.category || 'Other'; const o = by[c] = by[c] || { n: 0, g: 0 }; o.n++; if (have.has(S.id)) o.g++; }
    const rows = Object.entries(by).filter(([, o]) => o.n > 0).sort((a, b) => (b[1].g / b[1].n) - (a[1].g / a[1].n));
    const tot = PLANTS.filter(S => have.has(S.id)).length, near = Object.entries(by).filter(([, o]) => o.g > 0 && o.g < o.n).sort((a, b) => (a[1].n - a[1].g) - (b[1].n - b[1].g))[0];
    return `<div class="coll"><h3>Collection <small>${tot} of ${PLANTS.length} species grown</small></h3>${near ? `<p class="sub">Next target: ${near[1].n - near[1].g} more ${esc(near[0].toLowerCase())} to finish that group.</p>` : '<p class="sub">Grow something new to start your collection.</p>'}`
      + rows.map(([c, o]) => `<div class="collr"><span>${esc(c)}</span><i><u style="width:${Math.round(o.g / o.n * 100)}%"></u></i><b>${o.g}/${o.n}</b></div>`).join('') + '</div>';
  }
  function diaryView() {
    const M = MAIN, B = DIARY.book(M), fm = DIARY.fame(M);
    const famed = fm.length ? `<h3>Hall of fame${MAIN.devEver ? ' <small class="devun">test save · unofficial</small>' : ''}</h3><div class="hof">${fm.map(([t, e, v]) => `<button class="hofc" data-info="dia:${e.k}"><small>${esc(t)}</small><b>${esc(e.name)}</b><em>${esc(v)}</em><i>${esc(e.w)} · day ${day(e.h)}</i></button>`).join('')}</div>` : '';
    const cats = [...new Set(B.map(e => e.cat))].filter(Boolean);
    const list = B.filter(e => !diaF || e.cat === diaF);
    const coll = weeklyHTML() + collectionHTML(B);
    return `<button class="btn wide" data-reel="">${ic('cam')} Share a montage</button>${coll}<p class="sub">Every plant you have brought in, with its whole story: phenotype, parents, how you grew it, and any seeds it left behind.</p>${famed}
      ${cats.length > 1 ? `<div class="chipbar"><button data-diaf="" class="${diaF ? '' : 'on'}">All · ${B.length}</button>${cats.map(c => `<button data-diaf="${esc(c)}" class="${diaF === c ? 'on' : ''}">${esc(c)}</button>`).join('')}</div>` : ''}
      ${list.length ? `<div class="list">${list.slice(0, 80).map(e => row({ icon: e.rare || (e.muts && e.muts.length) ? 'star' : 'leaf', tone: e.best === 'A+' ? 'good' : '', title: `${esc(e.name)}${e.live ? ' ' + pill('still growing', 'good') : ''}`, sub: `${esc(e.w)} · ${e.ageD} days · ${e.hv.length ? `${fmt(e.g, e.g < 10 ? 1 : 0)} ${esc(e.unit || 'g')} · best ${e.best}` : esc(e.how)}${e.seeds && e.seeds.length ? ` · ${ic('sprout')} seeds` : ''}`, right: `day ${day(e.h)}`, data: { info: 'dia:' + e.k } })).join('')}</div>` : `<div class="empty">${ic('leaf', 'huge')}<h2>No plants yet</h2><p class="sub">Harvest a plant and it lands here, with every fact about it.</p></div>`}`;
  }
  function curveSVG(c) {
    if (!c || c.length < 2) return ''; const W = 300, H = 90, d0 = c[0][0], d1 = Math.max(d0 + 1, c[c.length - 1][0]), hMax = Math.max(10, ...c.map(x => x[1]));
    const X = d => ((d - d0) / (d1 - d0) * (W - 10) + 5).toFixed(1), Yh = h => (H - 8 - h / hMax * (H - 18)).toFixed(1), Yp = v => (H - 8 - v / 100 * (H - 18)).toFixed(1);
    return `<div class="pchart"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><path d="M${c.map(x => X(x[0]) + ' ' + Yh(x[1])).join('L')}" fill="none" stroke="#7fd08a" stroke-width="2"/><path d="M${c.map(x => X(x[0]) + ' ' + Yp(x[2])).join('L')}" fill="none" stroke="#e0b860" stroke-width="1.4" stroke-dasharray="3 3"/><text x="6" y="12" class="ax">${hMax} cm</text></svg><div class="pcx"><span>day ${d0}</span><span><i style="color:#7fd08a">━</i> height <i style="color:#e0b860">┅</i> health</span><span>day ${d1}</span></div></div>`;
  }
  function sheetDia(k) {
    const M = MAIN, e = DIARY.book(M).find(x => x.k === +k); if (!e) return '';
    const rel = DIARY.related(M, e), S = SIM.species(e.sp);
    const seedRow = s => row({ icon: 'sprout', title: esc(s.name), sub: `${s.n} seeds${s.gen ? ` · F${s.gen}` : ''}${s.fem ? ' · feminized' : ''}${s.dad ? ` · father ${esc(s.dad.name || s.dad.strain)}` : ''}`, right: `day ${day(s.h)}`, data: { oplant: s.sp } });
    const seeds = rel.exact.length || rel.line.length || rel.lot ? `<div class="ssec"><h4>Seeds in your vault</h4></div><div class="list tight">${rel.exact.map(seedRow).join('')}${rel.lot ? seedRow(rel.lot) : ''}${rel.line.map(seedRow).join('')}</div><p class="sub">${rel.exact.length ? 'Seeds this exact plant carried. ' : ''}${rel.lot ? 'The lot it was grown from. ' : ''}${rel.line.length ? 'Seeds from the same line.' : ''} Tap to plant.</p>` : sec('Seeds', 'No seeds from this plant or its line in your vault. Pollinate a plant (or bag a flower) to keep its genetics.');
    const hv = e.hv.length ? `<div class="scroll"><table><thead><tr><th>Day</th><th>Yield</th><th>Grade</th><th>Value</th></tr></thead><tbody>${e.hv.map(h => `<tr><td>${day(h.h)}</td><td>${fmt(h.g, h.g < 10 ? 1 : 0)} ${esc(e.unit || 'g')}${h.mode ? ` · ${h.mode}` : ''}</td><td>${h.grade}</td><td>${money(h.v)}</td></tr>`).join('')}</tbody></table></div>` : '';
    return `${sheetHead(e.rare ? 'star' : 'leaf', esc(e.name), `${esc(e.spName)} · ${esc(e.w)} · ${esc(e.how)}`, e.best === 'A+' ? 'good' : '')}
      <div class="specs"><div><span>Grew for</span><b>${e.ageD} days</b></div><div><span>Height</span><b>${e.hCm} cm</b></div><div><span>Total yield</span><b>${e.hv.length ? `${fmt(e.g, e.g < 10 ? 1 : 0)} ${esc(e.unit || 'g')}` : '—'}</b></div><div><span>Best grade</span><b>${e.best || '—'}</b></div><div><span>Value</span><b>${money(e.value)}</b></div><div><span>Health at the end</span><b>${e.health}%</b></div></div>
      ${e.rare ? `<div class="step good"><b>${ic('star')} ${esc(e.rare.name)}</b><p>${esc(e.rare.txt || '')}</p></div>` : ''}${e.muts && e.muts.length ? `<div class="step info"><b>Mutation: ${esc(e.muts.join(', '))}</b></div>` : ''}
      ${e.traits && e.traits.length ? `<div class="ssec"><h4>Phenotype</h4></div><ul class="osteps">${e.traits.map(t => `<li class="ok">${esc(t)}</li>`).join('')}</ul>` : ''}
      ${e.hidden && e.hidden.length ? `<div class="specs">${e.hidden.map(([a, b]) => `<div><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join('')}</div>` : ''}
      ${e.aroma ? sec('Aroma at the end', esc(e.aroma)) : ''}
      ${e.parents ? sec('Parents', `${esc(e.parents.mom)} × ${esc(e.parents.dad)} · generation F${e.parents.gen}`) : e.clone ? sec('Origin', 'A clone (cutting) of one of your mother plants.') : e.lot ? sec('Origin', `Grown from seed lot #${e.lot} in your vault.`) : sec('Origin', 'Bought seed or nursery stock.')}
      ${sec('How it was grown', `${esc(e.medium || '')}${e.potL ? `, ${fmt(e.potL)} L pot` : ''}${e.sex ? ` · ${esc(e.sex)}` : ''}${e.train && e.train.length ? ` · ${esc(e.train.join(', '))}` : ' · no training'}`)}
      ${curveSVG(e.curve)}${hv}
      ${e.events && e.events.length ? `<div class="ssec"><h4>Moments</h4></div><ul class="osteps">${e.events.map(x => `<li>day ${x[0]}: ${esc(x[1])}</li>`).join('')}</ul>` : ''}
      ${(M.reels || []).some(x => x.k === e.k) ? `<button class="btn wide" data-reel="h${e.k}_${M.reels.find(x => x.k === e.k).h}">${ic('cam')} Make its montage</button>` : ''}${seeds}<button class="btn ghost wide" data-oplant="${e.sp}">Grow ${esc(shortName(S))} again</button>`;
  }
  function procLive() { const el = $('#procbody'); if (!el || sheetHold) return; const ae = document.activeElement; if (ae && ae.tagName === 'INPUT' && ae.type !== 'range' && el.contains(ae)) return; const h = procBody(); if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; } }
  // what a machine is doing right now (tap a machine in the kitchen)
  function machStatus(id) {
    const bs = (G.batches || []).filter(b => b.eq.includes(id)), n = PROC.count(G, id), e = PROC.eq(id);
    const head = `<div class="ssec"><h4>${bs.length ? 'Running now' : 'Idle'}${n > 1 ? ` · ${bs.length} of ${n} sets in use` : ''}</h4></div>`;
    if (!bs.length) return head + `<p class="sub">${e.cap ? `Ready for a batch of up to ${amt(e.cap, 'g')}. Pick something to make below.` : 'Works alongside your other machines.'}</p>`;
    return head + bs.map(b => { const f = Math.min(1, (G.hour - b.start) / Math.max(1, b.done - b.start)), left = b.done - G.hour, o = b.outs[0];
      return `<div class="batch"><div class="bhd"><b>${esc(b.name)}</b><small>${left > 48 ? fmt(left / 24, 1) + ' days' : left + ' h'} left</small></div><div class="bbar"><i style="width:${(f * 100).toFixed(1)}%"></i></div>
        <small class="sub">${amt(b.g1, 'g')} of ${esc(b.from.split(' · ')[0].toLowerCase())} in · ${amt(o.g, o.unit)} out at grade ${gradeOf(o.q)}${b.score != null ? ` · run ${b.score}%` : ''}</small><br>${b.rid === 'cured' || b.rid === 'vanilla' ? `<small class="sub">${f < 0.3 ? 'Sweating: jars are burped often to let the moisture out.' : f < 0.7 ? 'Curing: chlorophyll breaks down and the aroma deepens.' : 'Nearly there: smooth and fragrant.'}</small>` : ''}</div>`; }).join('');
  }
  function sheetPeq(id) {
    const e = PROC.eq(id), own = PROC.owned(G, id), lk = !G.opt.sandbox && PROC.lvlFor(e) > level();
    const uses = PROC.R.filter(r => r.eq.some(g => g.includes(id)) && !hidR(r));
    return `${sheetHead('box', esc(e.name), pill(e.tier, e.tier === 'Pro' ? 'pro' : e.tier === 'Mid-range' ? 'mid' : ''))}<p class="lead">${esc(e.desc)}</p>
      <div class="specs">${e.cap ? `<div><span>Batch size</span><b>up to ${fmt(e.cap / 1000, 1)} kg</b></div>` : ''}<div><span>Price</span><b>${money(e.cost)}</b></div></div>
      ${own ? machStatus(id) : ''}
      ${uses.length ? `<div class="ssec"><h4>${own ? 'Make with it' : 'Makes'}</h4></div><div class="list tight">${uses.map(r => { const k = own ? recState(r) : ['', r.grp]; return row({ title: esc(r.name), sub: esc(k[1]), right: k[0] === 'good' ? pill('Make', 'good') : '', tone: k[0], data: { info: 'rec:' + r.id } }); }).join('')}</div>` : ''}
      <div class="sbuy">${own && (e.stack || 1) > PROC.count(G, id) && !lk ? `<button class="btn wide" data-pbuy="${id}" ${G.money >= e.cost ? '' : 'disabled'}>Buy another set · ${money(e.cost)} <small>(you have ${PROC.count(G, id)} of ${e.stack})</small></button>` : own ? pill(PROC.count(G, id) > 1 ? `Owned ×${PROC.count(G, id)}` : 'Owned', 'good') : lk ? `<p class="sub lockmsg">${ic('lock')} Unlocks at grower level ${PROC.lvlFor(e)} (you are level ${level()}).</p>` : `<button class="btn pri wide" data-pbuy="${id}" ${G.money >= e.cost ? '' : 'disabled'}>Buy for ${money(e.cost)}</button>${G.money < e.cost ? `<p class="sub">You need ${money(e.cost - G.money)} more.</p>` : ''}`}</div>`;
  }
  // v0.83: try what you made. Tasting uses a little and gives an evaluation; tasted lots carry notes that sell 3% better.
  function tryRow(it) {
    const m = PROC.tasteMode && PROC.tasteMode(it); if (!m) return '';
    return `<div class="trybox">${it.tasted ? `<span class="tscore"><b>${it.tasted.o.toFixed(1)}</b><small>/10 tasted</small></span>` : ''}<button class="btn wide" data-ptry="${it.u}">${ic('star')} ${esc(m.verb)} · uses ${amt(Math.min(it.g, m.use), it.unit)}</button></div>`;
  }
  function tasteCard(T, u) {
    const bar = v => `<span class="tbar2"><i style="width:${(v * 10).toFixed(0)}%"></i></span>`;
    const still = (G.stock || []).some(x => x.u === u);
    return `${sheetHead('star', esc(T.name.split(' · ')[0]), esc(T.verb))}
      <div class="tastehd"><b class="num">${T.overall.toFixed(1)}</b><span><small>out of 10</small><em>${T.tier}</em></span></div>
      <div class="tparts">${T.parts.map(([k, v]) => `<div><span>${k}</span>${bar(v)}<b class="num">${v.toFixed(1)}</b></div>`).join('')}</div>
      ${T.sn && T.sn.length ? `<div class="ssec"><h4>Scent and flavour</h4></div><div class="scent">${T.scent && T.scent.fam && T.scent.kind === 'canna' ? `<div class="scfam">${T.scent.fam.slice(0, 2).map(k => `<span style="--c:${(PHENO.TCOL || {})[k] || '#9fd0a0'}">${esc(SCENT.famName(k))}</span>`).join('')}</div>` : ''}${T.sn.map(l => { const i = l.indexOf(':'); return i > 0 && i < 20 ? `<div class="scrow"><small>${esc(l.slice(0, i))}</small><b>${esc(l.slice(i + 1).trim().replace(/\.$/, ''))}</b></div>` : `<p class="scblend">${esc(l)}</p>`; }).join('')}</div>` : ''}
      <div class="ssec"><h4>Tasting notes</h4></div><ul class="tnotes">${T.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>
      <p class="sub">Used ${amt(T.use, T.unit)}. ${T.first ? 'Your notes go on the label, so this lot sells about 3% better.' : 'Same lot, same notes.'}</p>
      <div class="sbuy">${still ? `<button class="btn wide" data-info="stk:${u}">Back to the item</button>` : `<button class="btn wide" data-proctab="store">Back to the store</button>`}</div>`;
  }
  /* ---------- v1.68 blend bench (js/blend.js): one plant leads, others support it, and someone needs the result ---------- */
  let bl = { form: 't', lead: null, helpers: [], rest: 0, red: 0, jars: 0 }, blM = 'bench';
  const nCol = n => (BLEND.NOTES[n] || ['', '#888'])[1], nName = n => (BLEND.NOTES[n] || ['', ''])[0];
  const nChip = n => `<span class="bl-n" style="--n:${nCol(n)}">${nName(n)}</span>`;
  const fxChip = k => { const f = BLEND.FX[k]; return `<span class="bl-fx ${f.k}">${ic(f.k === 'h' ? 'heart' : 'star')}${esc(f.n)}</span>`; };
  const sideChip = k => `<span class="bl-fx x">${ic('bolt')}${esc(BLEND.SIDE[k][0])}</span>`;
  const jarsTx = n => `${n} jar${n === 1 ? '' : 's'}`;
  const stackOf = u => u == null ? null : BLEND.stacks(MAIN).find(s => s.lots.some(i => i.u === u)) || null;
  const blendJars = () => (MAIN.stock || []).filter(i => i.prod === 'blend' && i.g > 0.5);
  function blFix() { // drop plants that ran out, and slots this form does not have
    if (!stackOf(bl.lead)) bl.lead = null;
    bl.helpers = bl.helpers.filter(u => stackOf(u)).slice(0, BLEND.FORMS[bl.form].helpers);
    const mx = bl.lead != null && bl.helpers.length ? BLEND.maxJars(MAIN, bl) : 0; if (!bl.jars) bl.jars = 3; return mx;
  }
  function blendBody() {
    if (!window.BLEND) return ''; const b = BLEND.S(MAIN), js = blendJars();
    const nav = `<div class="chipbar"><button data-blm="bench" class="${blM === 'bench' ? 'on' : ''}">Bench</button><button data-blm="jars" class="${blM === 'jars' ? 'on' : ''}">Jars${js.length ? ` · ${js.length}` : ''}</button><button data-blm="book" class="${blM === 'book' ? 'on' : ''}">Discoveries · ${Object.keys(b.seen).length}/${Object.keys(BLEND.FX).length}</button></div>`;
    return nav + (blM === 'jars' ? blJars(js) : blM === 'book' ? blBook(b) : blBench(b));
  }
  function blAsks() {
    const os = (MAIN.orders || []).filter(o => o.type === 'blend'); if (!os.length) return '';
    return os.map(o => `<button class="bl-ask" data-info="ord:${o.id}"><span class="vpt" style="--ck:${(CINE.CAST[o.who] || {}).col}">${CINE.portrait(o.who)}</span><span><small>${esc(o.buyer)} · ${Math.max(0, Math.ceil((o.due - MAIN.hour) / 24))} d · ${money(o.pay)}</small><b>${BLEND.askOf(o.ask)[2].map(k => BLEND.FX[k].n).join(' and ')}</b></span><i>›</i></button>`).join('');
  }
  function blBench(b) {
    const mx = blFix(), F = BLEND.FORMS, f = F[bl.form], P = bl.lead != null && bl.helpers.length ? BLEND.plan(MAIN, bl, 1) : null, L = stackOf(bl.lead), jars = Math.min(bl.jars, Math.max(1, mx));
    const own = k => F[k].eq.some(id => PROC.owned(MAIN, id)), eq = BLEND.eqOf(MAIN, bl.form), busy = eq && PROC.busy(MAIN, eq);
    const forms = `<div class="bl-forms">${Object.keys(F).map(k => `<button data-blf="${k}" class="${bl.form === k ? 'on' : ''}">${ic(own(k) ? F[k].ic : 'lock')}<b>${F[k].n}</b><small>${F[k].sub}</small></button>`).join('')}</div>`;
    const card = (s, i) => { if (!s) return `<button class="bl-p empty" data-info="blp:${i}">${ic('plus')}<b>${i ? 'Helper' : 'Lead plant'}</b></button>`;
      const it = s.lots[0], n = BLEND.noteOf(it.sp), B = it.rare && it.phName && !i; return `<button class="bl-p" data-info="blp:${i}" style="--n:${nCol(n)}"><b>${esc(BLEND.shortSp(it.sp))}</b>${nChip(n)}<small>${amt(s.g, it.unit)} · ${gradeOf(it.q)}${B ? ` · ${ic('star')} ${esc(it.phName)}` : ''}</small></button>`; };
    const link = i => { const l = P && P.links[i]; if (!l) return '<span class="bl-l none"></span>';
      const known = b.known[l.k], fx = l.fx && BLEND.FX[l.fx]; let tx = '?', c = 'q';
      if (known) { if (!fx) { tx = 'nothing'; c = 'nil'; } else if (l.off) { tx = `${fx.n}: only as ${fx.on.split('').map(q => F[q].n.toLowerCase()).join(' or ')}`; c = 'nil'; } else if (l.faded) { tx = `${fx.n}: ${fx.k === 's' ? 'rested away' : 'too strong'}`; c = 'nil'; } else { tx = fx.n; c = fx.k; } }
      return `<span class="bl-l ${c}">${esc(tx)}</span>`; };
    const hs = Array.from({ length: f.helpers }, (_, i) => `<div class="bl-h">${link(i)}${card(stackOf(bl.helpers[i]), i + 1)}</div>`).join('');
    const c = P ? P.conc : (bl.form === 'd' ? 1 : 0) + bl.red;
    const str = `<div class="bl-row"><div><small>Strength</small><span class="bl-c c${c}">${[0, 1, 2, 3].map(i => `<i class="${i <= Math.min(3, c) ? 'on' : ''}"></i>`).join('')}</span><b>${BLEND.CONC[c]}</b></div><div class="seg"><button data-blr="0" class="${bl.red === 0 ? 'on' : ''}">As is</button><button data-blr="1" class="${bl.red === 1 ? 'on' : ''}">Reduce</button><button data-blr="2" class="${bl.red === 2 ? 'on' : ''}">Twice</button></div></div>
      ${hard() ? '' : `<p class="sub">${bl.form === 'b' && c >= 2 ? 'A balm stays on the skin, so strength only adds heat.' : c < 1 ? 'Easy on anyone.' : c === 1 ? 'Stronger medicine.' : c === 2 ? 'Over the edge: remedies start to turn dizzy and strange.' : 'Far too much. Only the strange part is left.'}${P && P.ext ? ' The extract counts as one step.' : ''}</p>`}
      <div class="bl-row"><div><small>Rest</small><b>${bl.rest ? '4 nights' : '1 night'}</b></div><div class="seg"><button data-blrest="0" class="${bl.rest ? '' : 'on'}">Serve young</button><button data-blrest="1" class="${bl.rest ? 'on' : ''}">Let it rest</button></div></div>
      ${hard() ? '' : `<p class="sub">${bl.rest ? 'Clears side effects. Strange effects fade too.' : 'Keeps everything, side effects included.'}</p>`}`;
    const rec = P && b.book[P.key], made = rec && rec.tried ? `<div class="bl-same">${ic('book')}<span>You know this one: <b>${esc(rec.name)}</b></span></div>` : '';
    const price = P ? P.price * (0.4 + 0.9 * P.str) : 0;
    const go = !own(bl.form) ? `<button class="btn pri wide" data-info="peq:${f.eq[0]}">${f.n} needs a ${esc(PROC.eq(f.eq[0]).name.split(',')[0].toLowerCase())} · ${money(PROC.eq(f.eq[0]).cost)}</button>`
      : `<div class="bl-go"><div class="bl-st"><button data-blj="-1" aria-label="Fewer jars" ${jars <= 1 ? 'disabled' : ''}>−</button><b>${mx ? jarsTx(jars) : '0 jars'}</b><button data-blj="1" aria-label="More jars" ${jars >= mx ? 'disabled' : ''}>+</button></div><button class="btn pri" data-blgo="1" ${P && mx >= 1 && !busy ? '' : 'disabled'}>${busy ? 'Busy with a batch' : P && mx < 1 ? 'Not enough for a jar' : `Make it · ${P ? P.hours : 24} h`}</button></div>${P && mx ? `<p class="sub">Uses ${P.need.map(([s, g]) => `${amt(g * jars, s.unit)} ${esc(BLEND.shortSp(s.lots[0].sp).toLowerCase())}`).join(', ')}. Clarity ${gradeOf(P.str)}. Shelf price about ${money(price)} a jar.</p>` : ''}`;
    const run = (MAIN.batches || []).filter(x => x.rid === 'blend');
    return `${blAsks()}${run.length ? batchCards(run) : ''}${forms}<div class="bl-map">${card(L, 0)}<div class="bl-hs n${f.helpers}">${hs}</div></div>${made}${str}${go}${BLEND.stacks(MAIN).length ? '' : `<div class="step info"><b>Your store has no plants for the bench</b><p>Grow herbs, flowers, roots, chillies, fruit or cannabis and keep the harvest. Each one brings its own note.</p></div>`}`;
  }
  function blJars(js) {
    if (!js.length) return `<div class="empty">${ic('drop', 'huge')}<h2>No blends yet</h2><p class="sub">Make one on the bench, then have someone try it.</p></div>`;
    return `<div class="list">${js.map(it => { const B = BLEND.recOf(MAIN, it); return `<button class="lrow" data-info="blj:${it.u}"><span class="lic">${ic(BLEND.FORMS[B.form].ic)}</span><span class="ltx"><b>${esc(it.name)}</b><small>${B.tried ? B.fx.map(fxChip).join('') || 'does nothing' : 'Untested'}${B.sideK ? B.side.map(sideChip).join('') : ''}</small></span><span class="lrt">${jarsTx(Math.round(it.g))}</span></button>`; }).join('')}</div>`;
  }
  function blBook(b) {
    const cell = k => { const f = BLEND.FX[k], on = b.seen[k]; return `<button class="bl-d ${on ? f.k : ''}" data-info="blx:${k}">${ic(on ? (f.k === 'h' ? 'heart' : 'star') : 'lock')}<b>${on ? esc(f.n) : '???'}</b></button>`; };
    const ks = Object.keys(BLEND.FX), R = Object.values(b.book).filter(B => B.tried).sort((x, y) => y.last - x.last);
    const rv = b.rev.length ? `<h3>What people said</h3><div class="list tight">${b.rev.slice(0, 5).map(r => { const B = b.book[r.key], c = CINE.CAST[r.who] || { name: '' }; return `<div class="lrow static"><span class="vpt" style="--ck:${c.col}">${CINE.portrait(r.who)}</span><span class="ltx"><b>${esc(c.name)} <span class="bl-stars">${'★'.repeat(r.stars)}${'☆'.repeat(5 - r.stars)}</span></b><small>${esc(blReview(r))}${B ? ` <em>${esc(B.name)}</em>` : ''}</small></span></div>`; }).join('')}</div>` : '';
    return `<h3>Remedies <small>${ks.filter(k => BLEND.FX[k].k === 'h' && b.seen[k]).length} of ${ks.filter(k => BLEND.FX[k].k === 'h').length}</small></h3><div class="bl-dg">${ks.filter(k => BLEND.FX[k].k === 'h').map(cell).join('')}</div>
      <h3>Strange <small>${ks.filter(k => BLEND.FX[k].k === 's' && b.seen[k]).length} of ${ks.filter(k => BLEND.FX[k].k === 's').length}</small></h3><div class="bl-dg">${ks.filter(k => BLEND.FX[k].k === 's').map(cell).join('')}</div>
      ${R.length ? `<h3>Your recipes <small>${R.length}</small></h3><div class="list">${R.map(B => row({ icon: BLEND.FORMS[B.form].ic, title: esc(B.name) + (B.loved ? ` <small>${ic('heart')} ${B.loved}</small>` : ''), sub: `${B.fx.map(fxChip).join('') || 'does nothing'}${B.sideK ? B.side.map(sideChip).join('') : ''}`, data: { info: 'blk:' + B.id } })).join('')}</div>` : ''}${rv}
      <p class="sub">Notes on the evidence are for interest. This is a game, not medical advice.</p>`;
  }
  const blReview = r => ({ hit: ['Exactly what I needed.', 'I slept on it. Literally or not, it worked.', 'Kind, clear and it works. Coming back.'][r.h % 3], weak: 'Right idea. I could hardly feel it.', part: 'Half of what I asked for.', side: r.bad === 'strange' ? 'It helped. Then the ceiling started talking.' : `It helped, but ${{ foggy: 'I lost the next morning', jitters: 'my hands would not stop', flushed: 'I went the colour of a tomato', hiccups: 'I hiccuped until midnight', dizzy: 'I had to hold on to the furniture', medclash: 'it does not go with my tablets' }[r.bad] || 'there was a catch'}.`, miss: 'Not what I asked for. At all.' })[r.v] || '';
  // pick a plant for a slot: 0 lead, 1.. helpers
  function sheetBlPick(i) {
    i = +i; const used = [bl.lead].concat(bl.helpers).filter((u, j) => u != null && j !== i).map(u => (stackOf(u) || {}).k), all = BLEND.stacks(MAIN).filter(s => !used.includes(s.k)), cur = i ? bl.helpers[i - 1] : bl.lead;
    const g = {}; for (const s of all) { const n = BLEND.noteOf(s.lots[0].sp); (g[n] = g[n] || []).push(s); }
    return `${sheetHead('leaf', i ? 'Pick a helper' : 'Pick the lead', i ? 'Works on whatever leads' : 'Swap the lead and the blend changes')}${all.length ? Object.keys(BLEND.NOTES).filter(n => g[n]).map(n => `<h4 class="lh">${nChip(n)}</h4><div class="list tight">${g[n].sort((a, b) => b.g - a.g).map(s => { const it = s.lots[0]; return row({ icon: it.prod ? 'flask' : 'leaf', title: esc(it.prod ? it.name : BLEND.shortSp(it.sp)) + (it.phName ? ` <small>${esc(it.phName)}</small>` : ''), sub: `${amt(s.g, it.unit)} · grade ${gradeOf(it.q)}${BLEND.CONCS.test(it.prod || '') ? ' · extract, one step stronger' : ''}`, right: cur != null && s.lots.some(x => x.u === cur) ? pill('In', 'good') : '', data: { blset: i + ':' + it.u } }); }).join('')}</div>`).join('') : '<p class="sub">Nothing else in your store fits. Harvest something and keep it.</p>'}${cur != null ? `<button class="btn ghost wide" data-blset="${i}:x">Take it out</button>` : ''}`;
  }
  function blLabel(B) { const w = MAIN.web || {}, c = window.ESHOP && ESHOP.PALETTES ? (ESHOP.PALETTES.find(p => p.k === w.pal) || ESHOP.PALETTES[0]).c : ['#f4f1e8', '#3f5d45', '#a7c09a', '#c9874b']; return `<div class="bl-label" style="--a:${c[0]};--b:${c[1]};--c:${c[2]};--d:${c[3]}"><small>${esc(w.name || 'Home grown')}</small><b>${esc(B.name)}</b><span>${BLEND.FORMS[B.form].n} · ${[B.lead].concat(B.helpers).map(s => esc(BLEND.shortSp(s))).join(', ')}</span><i>No. ${B.id}</i></div>`; }
  function blFacts(B) {
    if (!B.tried) return `<div class="step info"><b>Nobody has tried this yet</b><p>Have someone taste it before you hand it to a person who needs it.</p></div>`;
    return `<div class="bl-res">${B.fx.map(k => `<div class="${BLEND.FX[k].k}">${fxChip(k)}<p>${esc(BLEND.FX[k].txt)}</p>${BLEND.FX[k].real ? `<p class="real">${esc(BLEND.FX[k].real)}</p>` : ''}</div>`).join('') || '<div><p>It tastes of garden. Nothing else happens.</p></div>'}${B.sideK ? B.side.map(k => `<div class="x">${sideChip(k)}<p>${esc(BLEND.SIDE[k][1])}</p></div>`).join('') || '<p class="sub">No side effects.</p>' : '<p class="sub">Side effects show the morning after.</p>'}</div>`;
  }
  const blHow = B => `<div class="specs"><div><span>Lead</span><b>${esc(BLEND.shortSp(B.lead))}</b></div><div><span>Helpers</span><b>${B.helpers.map(s => esc(BLEND.shortSp(s))).join(', ')}</b></div><div><span>Strength</span><b>${BLEND.CONC[B.conc]}${B.red ? ` · reduced ${B.red === 1 ? 'once' : 'twice'}` : ''}</b></div><div><span>Rest</span><b>${B.rest ? '4 nights' : '1 night'}</b></div></div>${B.sig ? `<p class="sub">${ic('star')} Your rare plant adds ${esc(BLEND.FX[B.sig].n.toLowerCase())}. Nobody else's does.</p>` : ''}`;
  const blTasters = () => ['jun', 'priya', 'sam', 'ines', 'mara', 'dex'].filter(visitUnlocked).concat('you');
  function sheetJar(u) {
    const it = (MAIN.stock || []).find(x => x.u === +u), B = BLEND.recOf(MAIN, it); if (!B) return `${sheetHead('drop', 'All gone')}<p class="sub">This blend is finished.</p>`;
    const asks = (MAIN.orders || []).filter(o => o.type === 'blend');
    return `${sheetHead('drop', esc(it.name), `${jarsTx(Math.round(it.g))} · clarity ${gradeOf(it.q)}`)}${blLabel(B)}${window.ESHOP ? '<button class="link" data-info="wdesign">Your label</button>' : ''}
      <div class="bl-name"><input id="blname" class="search" maxlength="22" value="${esc(B.name)}" aria-label="Blend name"><button class="btn sm" data-blname="${esc(B.key)}">Name it</button></div>
      ${blFacts(B)}
      <div class="ssec"><h4>${B.tried && B.sideK ? 'Taste it again' : 'Who tries it?'}</h4></div><div class="bl-who">${blTasters().map(w => { const ok = BLEND.canTaste(MAIN, w), c = CINE.CAST[w]; return `<button data-bltaste="${it.u}:${w}" ${ok ? '' : 'disabled'} style="--ck:${c.col}"><span class="vpt">${CINE.portrait(w)}</span><b>${w === 'you' ? 'Me' : esc(c.name.split(' ')[0])}</b>${ok ? '' : '<small>tomorrow</small>'}</button>`; }).join('')}</div>
      ${asks.length ? `<div class="ssec"><h4>Someone needs help</h4></div>${blAsks()}` : ''}
      <div class="ssec"><h4>How it was made</h4></div>${blHow(B)}
      ${PROC.clinicOnly(it) ? '<p class="sub">Contains cannabis: it goes to patients and the clinic, not the open market.</p>' : `<div class="sbuy row"><button class="btn" data-psell="${it.u}:1">Sell all · ${money(PROC.value(MAIN, it))}</button></div>`}`;
  }
  function sheetBlRec(id) { const B = Object.values(BLEND.S(MAIN).book).find(x => x.id === +id); if (!B) return ''; return `${sheetHead('book', esc(B.name), `${jarsTx(B.made)} made`)}${blLabel(B)}${blFacts(B)}${blHow(B)}<div class="sbuy"><button class="btn pri wide" data-blagain="${B.id}">Put it on the bench</button></div>`; }
  function sheetBlFx(k) {
    const b = BLEND.S(MAIN), f = BLEND.FX[k], on = b.seen[k]; if (!on) return `${sheetHead('lock', 'Not found yet', f.k === 'h' ? 'A remedy' : 'Something strange')}<p class="lead">${hard() ? 'Keep mixing.' : esc(BLEND.hint(MAIN, k))}</p>`;
    const pairs = Object.keys(b.known).filter(p => BLEND.LINK[p] === k), R = Object.values(b.book).filter(B => B.tried && B.fx.includes(k));
    return `${sheetHead(f.k === 'h' ? 'heart' : 'star', esc(f.n), f.k === 'h' ? 'Remedy' : 'Strange')}<p class="lead">${esc(f.txt)}</p>${f.real ? sec('In real life', esc(f.real)) : ''}
      ${pairs.length ? `<div class="ssec"><h4>Pairs you know</h4></div>${pairs.map(p => { const [a, c] = p.split('>'); return `<div class="bl-pair">${nChip(a)}<i>led, with</i>${nChip(c)}</div>`; }).join('')}` : ''}${R.length ? `<div class="ssec"><h4>Your recipes</h4></div><div class="list tight">${R.map(B => row({ icon: BLEND.FORMS[B.form].ic, title: esc(B.name), data: { info: 'blk:' + B.id } })).join('')}</div>` : ''}`;
  }
  /* a request for a blend: what they feel, what they can't have, and which jar you hand over */
  const blWant = A => `<div class="bl-want">${A[2].map(fxChip).join('')}${A[3].map(k => `<span class="bl-fx no">${ic('scissors')}${esc(BLEND.AVOID[k][0])}</span>`).join('')}${A[4] ? `<span class="bl-fx form">${ic(BLEND.FORMS[A[4]].ic)}${BLEND.FORMS[A[4]].n} only</span>` : ''}</div>`;
  function blOrdCard(o) {
    const A = BLEND.askOf(o.ask), c = CINE.CAST[o.who], left = Math.max(0, Math.ceil((o.due - MAIN.hour) / 24)), ok = !hard() && BLEND.lots(MAIN, o).length > 0;
    return `<div class="ocard blend ${ok ? 'ready' : ''}"><span class="otype">NEEDS HELP</span><button class="ohd ohit" data-info="ord:${o.id}"><span class="vpt ofr" style="--ck:${c.col}">${CINE.portrait(o.who)}</span><span><small>${esc(c.name)} · ${esc(c.role)}</small><b>${esc(A[2].map(k => BLEND.FX[k].n).join(' and '))}</b></span><em class="num">${money(o.pay)}</em></button><p class="bl-q">“${esc(A[5])}”</p>${blWant(A)}<div class="otags"><span>${jarsTx(o.grams)}</span><span>${ic('clock')} ${left} days left</span><span>+${o.xp} XP · +${o.rep} rep</span></div><div class="oact"><button class="btn pri" data-info="ord:${o.id}">${ok ? 'You have the right jar' : 'Choose a jar'}</button><button class="btn ghost sm" data-odecline="${o.id}">Decline</button></div></div>`;
  }
  function sheetBlOrd(o) {
    const A = BLEND.askOf(o.ask), c = CINE.CAST[o.who], js = blendJars(), fan = BLEND.S(MAIN).fans[o.who] || 0;
    return `${sheetHead('heart', esc(c.name), esc(c.role))}<div class="bl-big"><span class="vpt" style="--ck:${c.col}">${CINE.portrait(o.who)}</span><p>“${esc(A[5])}”</p></div>${blWant(A)}
      <div class="specs"><div><span>Pays from</span><b>${money(o.pay)}</b></div><div><span>Needs</span><b>${jarsTx(o.grams)}</b></div><div><span>Time left</span><b>${Math.max(0, Math.ceil((o.due - MAIN.hour) / 24))} days</b></div><div><span>Helped before</span><b>${fan ? `${fan}×` : 'New'}</b></div></div>
      <div class="ssec"><h4>Hand over</h4></div>${js.length ? `<div class="list">${js.map(it => { const B = BLEND.recOf(MAIN, it), en = it.g >= o.grams - 0.01, m = !hard() && B.tried && B.sideK ? BLEND.judgeB(o, B, it.q).v : ''; return `<button class="lrow" data-blserve="${o.id}:${it.u}" ${en ? '' : 'disabled'}><span class="lic ${m === 'hit' ? 'good' : ''}">${ic(BLEND.FORMS[B.form].ic)}</span><span class="ltx"><b>${esc(it.name)}</b><small>${B.tried ? B.fx.map(fxChip).join('') || 'does nothing' : 'Untested: a gamble'}${B.sideK ? B.side.map(sideChip).join('') : B.tried ? 'side effects unknown' : ''}</small></span><span class="lrt">${en ? (m === 'hit' ? pill('Good match', 'good') : 'Give') : `only ${Math.round(it.g)}`}</span></button>`; }).join('')}</div>` : '<p class="sub">You have no blends yet.</p>'}
      <button class="btn wide" data-proctab="blend">Go to the bench</button>${hard() || !A[3].length ? '' : `<p class="sub">Side effects can be tempered with the right helper, or rested away.</p>`}<button class="btn ghost wide" data-odecline="${o.id}">Not this time</button>`;
  }
  /* what happens when someone tries it */
  const RX = { sleep: 'sleep', dream: 'dream', giggles: 'giggles+good', float: 'float', trails: 'wide+trails', slow: 'wide+slow', melt: 'wide+melt', echo: 'echo', whisper: 'whisper', glow: 'glow' };
  const RXS = { foggy: 'foggy', jitters: 'jitters+wide', flushed: 'flushed', hiccups: 'hiccups', dizzy: 'dizzy' };
  const SAY = {
    sleep: 'That\'s nice. I might just rest my… ', nerves: 'Oh. My shoulders were up here all week and I never noticed.', focus: 'I just read a whole page. Once.', stomach: 'It stopped. The churning just stopped.', head: 'The hammering has gone next door.', muscles: 'Wait. I can turn my head this far?', skin: 'It doesn\'t itch. Do you know how long it has itched?', throat: 'La. La la. Hey, that\'s me again.', nausea: 'The room is staying where I left it.', appetite: 'Is that toast? Can I have the toast?', pain: 'It\'s still there. It\'s just stopped shouting.', spasm: 'My leg is quiet. Look at that. Quiet.',
    giggles: 'Why is it called a spoon? Spooooon.', float: 'Is my hair… doing something?', trails: 'Wave your hand again. Slower. There\'s a whole rainbow in it.', slow: 'I blinked. That was about an hour ago, right?', melt: 'Your wall is dripping. It\'s fine. It looks happier.', echo: 'Hello… hello… oh, that\'s good… that\'s good.', whisper: 'Your basil says you talk too much.', glow: 'Someone turn off that light. Oh. It\'s me.', dream: 'I\'m here, and I\'m also on a boat.',
    foggy: 'Morning. Is it morning? Who put soup in my head?', jitters: 'I\'m f-f-fine. I cleaned your gutters.', flushed: 'Is it hot in here, or am I the heater?', hiccups: 'I\'m hic. Perfectly hic. Oh no.', dizzy: 'I\'ll stand up in a minute. Or on Thursday.', medclash: 'My pharmacist saw the label and went very quiet.',
  };
  const PLACE = { nadia: 'city', omar: 'cafe', bea: 'market', quan: 'cafe', kit: 'spare' };
  const rxOf = (fx, side) => [...new Set(fx.map(k => RX[k] || 'good').concat((side || []).map(k => RXS[k]).filter(Boolean)).join('+').split('+').filter(Boolean))].join('+');
  function blBeats(who, B, fresh, o) { // o: { bg, side: show side effects now }
    const bs = [], bg = o.bg, solo = who === 'you', ch = (e, s) => solo ? [['you', 200, e, { s: 1 }]] : [['you', 74, 'neutral', { s: .62 }], [who, 270, e, { s: s || .96 }]];
    const trip = k => BLEND.FX[k].k === 's' && k !== 'glow' ? (k === 'melt' ? 'trip melt' : 'trip') : '';
    bs.push({ who, line: B.form === 'b' ? 'Just rub it in? All right.' : solo ? 'Well. Someone has to.' : o.first || 'Smells like your garden. Here goes.', scene: { bg, chars: ch('neutral', .9) } });
    const cum = []; B.fx.forEach((k, i) => { cum.push(k); const f = BLEND.FX[k], nw = fresh.includes(k);
      bs.push({ who, line: SAY[k], fx: trip(k), sfx: f.k === 's' ? 'open' : 'harvest', scene: { bg, chars: ch((f.k === 's' ? 'surprised' : 'smile') + '+' + rxOf(cum)) }, show: nw ? { who, kicker: 'NEW DISCOVERY', title: f.n, rows: [['Kind', f.k === 'h' ? 'Remedy' : 'Strange']], note: f.txt } : null, keepShow: !nw }); });
    if (!B.fx.length) bs.push({ who, line: 'Nice. Leafy. I feel exactly the same as before.', scene: { bg, chars: ch('neutral') } });
    if (o.side) B.side.forEach(k => bs.push({ who, line: SAY[k], scene: { bg, chars: ch('sad+' + rxOf([], [k])) } }));
    return bs;
  }
  function blTasteGo(u, who) {
    const r = BLEND.taste(MAIN, u, who); if (typeof r === 'string') { toast(r, 'bad'); return; }
    closeSheet(); const bs = blBeats(who, r.B, r.fresh, { bg: 'hangout' }), gift = who !== 'you' && r.fresh.length ? befriend(who, 1, bs, null) : null;
    if (!r.B.sideK) bs.push({ who, line: who === 'you' ? 'I\'ll see how tomorrow morning feels.' : 'I\'ll tell you in the morning how it went.', keepShow: true });
    save(); cut(bs, () => { if (gift) gift(); if (r.fresh.length) { gainXP(8 * r.fresh.length); toast(`Discovered: ${r.fresh.map(k => BLEND.FX[k].n).join(', ')}`, 'good'); } save(); view(); openSheet(() => sheetJar(u)); });
  }
  function blServeGo(id, u) {
    const r = BLEND.serve(MAIN, id, u); if (typeof r === 'string') { toast(r, 'bad'); return; }
    closeSheet(); const who = r.o.who, v = r.J.v, bg = PLACE[who] || 'cafe', bs = blBeats(who, r.B, r.fresh, { bg, side: true, first: 'You made this for me? Let\'s find out.' });
    const last = { hit: r.regular ? 'That\'s three times you got it right. I\'m telling everyone.' : 'That\'s it. That\'s exactly it. Thank you.', weak: 'I think it worked. I had to concentrate to notice.', part: 'That\'s half of it. I\'ll take half.', side: r.J.bad === 'strange' ? 'It helped. But I did not ask for the light show.' : 'It works. I just can\'t live with the rest of it.', miss: 'It\'s lovely. It\'s just not what I asked for.' }[v];
    bs.push({ who, line: last, scene: { bg, chars: [['you', 74, v === 'hit' ? 'smile' : 'neutral', { s: .62 }], [who, 270, v === 'hit' ? 'smile+good' : v === 'miss' ? 'smirk' : 'sad', { s: .96 }]] }, show: { who, kicker: v === 'hit' ? 'HELPED' : 'FEEDBACK', title: '★'.repeat(r.stars) + '☆'.repeat(5 - r.stars), rows: [['Paid', money(r.pay)]].concat(v === 'hit' ? [['Reputation', `+${r.o.rep}`]] : []) } });
    save(); cut(bs, () => { gainXP(r.xp + 8 * r.fresh.length); toast(v === 'hit' ? `${r.o.buyer} is better for it. ${money(r.pay)}` : v === 'miss' ? `Not what ${r.o.buyer} needed. No charge.` : `${r.o.buyer} paid ${money(r.pay)}.`, v === 'hit' ? 'good' : 'warn'); checkGoals(); save(); view(); });
  }
  function blendTick() { // the taster's message the morning after, and new people asking
    const b = MAIN.bl; if (!b || !window.BLEND || (window.CINE && CINE.busy()) || campBusy || window.__noCel) return;
    const n = b.news && b.news.shift(); if (n) { const B = b.book[n.key]; if (B && n.who !== 'you') hcall(n.who, B.side.length ? B.side.map(k => SAY[k]) : [`About the ${B.name}: slept fine, woke up fine. No complaints.`]); else if (B) toast(`Morning after ${B.name}: ${B.side.length ? B.side.map(k => BLEND.SIDE[k][0].toLowerCase()).join(', ') : 'no side effects'}.`, B.side.length ? 'warn' : 'good'); return; }
    if (b.newAsk) { const o = (MAIN.orders || []).find(x => x.id === b.newAsk); delete b.newAsk; if (o) hcall(o.who, [BLEND.askOf(o.ask)[5]]); }
  }
  function blClick(d) { // returns true when it handled the tap
    if (d.blm) { blM = d.blm; view(); return true; }
    if (d.blf) { bl.form = d.blf; snd('tick'); view(); return true; }
    if (d.blr) { bl.red = +d.blr; snd('tick'); view(); return true; }
    if (d.blrest) { bl.rest = +d.blrest; snd('tick'); view(); return true; }
    if (d.blj) { const mx = blFix(); bl.jars = Math.max(1, Math.min(mx || 1, Math.min(bl.jars, mx || 1) + +d.blj)); snd('tick'); view(); return true; }
    if (d.blset) { const [i, u] = d.blset.split(':'), n = +i, v = u === 'x' ? null : +u; if (!n) bl.lead = v; else if (v == null) bl.helpers.splice(n - 1, 1); else if (n > bl.helpers.length) bl.helpers.push(v); else bl.helpers[n - 1] = v; snd('tick'); closeSheet(); view(); return true; }
    if (d.blgo) {
      const mx = blFix(); if (bl.lead == null || !bl.helpers.length || !mx) return true; const sel = JSON.parse(JSON.stringify(bl)), jars = Math.min(bl.jars, mx), eq = BLEND.eqOf(MAIN, sel.form); if (!eq) return true;
      const go = score => { const r = BLEND.start(MAIN, sel, jars, score); if (typeof r === 'string') { toast(r, 'bad'); return; } bl.lead = null; bl.helpers = []; toast(`${jarsTx(jars)} on the way. Ready in ${r.P.hours} h.`, 'good'); tab = 'proc'; procTab = 'blend'; blM = 'bench'; place = 'lab'; drawer = true; save(); view(); };
      miniRun({ id: 'blend', name: `${BLEND.FORMS[sel.form].n} blend` }, [eq], go); return true;
    }
    if (d.blname) { const v = (($('#blname') || {}).value || '').trim(); if (!v) { toast('Type a name first.', 'warn'); return true; } BLEND.rename(MAIN, d.blname, v); snd('buy'); save(); renderSheet(true); procLive(); return true; }
    if (d.bltaste) { const [u, w] = d.bltaste.split(':'); blTasteGo(+u, w); return true; }
    if (d.blserve) { const [o, u] = d.blserve.split(':'); blServeGo(+o, +u); return true; }
    if (d.blagain) {
      const B = Object.values(BLEND.S(MAIN).book).find(x => x.id === +d.blagain); if (!B) return true; const all = BLEND.stacks(MAIN), f = sp => { const s = all.filter(x => x.lots[0].sp === sp).sort((a, b) => b.g - a.g)[0]; return s ? s.u : null; };
      const h = B.helpers.map(f), miss = [B.lead].concat(B.helpers).filter(sp => f(sp) == null); bl = { form: B.form, lead: f(B.lead), helpers: h.filter(u => u != null), rest: B.rest, red: B.red || 0, jars: 3 }; if (miss.length) toast(`You are out of ${miss.map(s => BLEND.shortSp(s).toLowerCase()).join(', ')}.`, 'warn');
      closeSheet(); tab = 'proc'; procTab = 'blend'; blM = 'bench'; place = 'lab'; drawer = true; view(); return true;
    }
    return false;
  }
  function sheetStk(u) {
    const it = (G.stock || []).find(x => x.u === +u); if (it && it.prod === 'blend') return sheetJar(u); if (!it) return `${sheetHead('box', 'Sold')}<p class="sub">This item is no longer in your store.</p>`;
    const S = SIM.species(it.sp), r = it.prod ? PROC.recipe(it.prod) : null, uv = PROC.unitValue(G, it);
    const uses = PROC.R.filter(x => x.in(it) && !hidR(x));
    const k = PROC.marketKey(it), h30 = PROC.hist(G, k, 30), now = h30[29], avg = h30.reduce((a, b) => a + b, 0) / 30, [kn, sym] = PROC.keyInfo(k), vs = chg(avg, now);
    const nwk = (PROC.news ? PROC.news(G) : []).find(e => e.k === k), tip0 = nwk ? `${nwk.txt} (${nwk.mul > 1 ? 'up' : 'down'} about ${Math.round(Math.abs(nwk.mul - 1) * 100)}% until day ${nwk.b + 1}). ` : '';
    const tip = tip0 + (vs > 6 ? `Price is ${vs.toFixed(0)}% above its 30-day average: a good day to sell.` : vs < -6 ? `Price is ${(-vs).toFixed(0)}% below its 30-day average. If it keeps, waiting may pay${daysLeft(it) < 5 ? ', but it spoils soon' : ''}.` : 'Price is close to its 30-day average.');
    return `${sheetHead(it.prod ? 'star' : 'sprout', esc(it.name), esc(S.name))}
      <div class="mkhead"><span class="sym">${sym}</span><b>${esc(kn)}</b><span class="num big">${(now * 100).toFixed(1)}</span>${chgTxt(chg(h30[28], now))}<small>index · 100 = normal price</small></div>${priceChart(k, 30)}
      <div class="mkstats"><span><small>30 d high</small><b class="num">${(Math.max(...h30) * 100).toFixed(1)}</b></span><span><small>30 d low</small><b class="num">${(Math.min(...h30) * 100).toFixed(1)}</b></span><span><small>vs avg</small>${chgTxt(vs)}</span></div><p class="sub">${tip} Selling a lot at once pushes the price down for a few days.</p>
      <div class="specs"><div><span>Amount</span><b>${amt(it.g, it.unit)}</b></div><div><span>Grade</span><b>${gradeOf(it.q)} · ${fmt(it.q * 100)}%</b></div><div><span>Freshness</span><b>${fmt(PROC.fresh(G, it) * 100)}% · ${fmt(daysLeft(it))} d left</b></div><div><span>Market today</span><b>${pct(PROC.market(G, it))}</b></div><div><span>Price</span><b>$${uv < 1 ? fmt(uv * (it.unit === 'g' ? 1000 : 1), it.unit === 'g' ? 1 : 2) + (it.unit === 'g' ? '/kg' : '/' + it.unit) : fmt(uv, 2) + '/' + it.unit}</b></div><div><span>Worth</span><b>${money(PROC.value(G, it))}</b></div></div>
      ${it.scent && window.SCENT ? `<div class="ssec"><h4>Scent and flavour</h4></div>${scentHTML({ prof: it.scent, o: { item: 1, tasted: !!it.tasted, known: !!it.scent.known, dried: true, coa: it.scent.coa || null, coaTot: it.scent.coaTot || null } }, true)}` : ''}
      ${r ? sec('How it was made', esc(PROC.txt(r.how, S))) + sec('What it does', esc(PROC.txt(r.fx, S))) : sec('Keeping', `Fresh produce keeps its full price for half of its ${it.shelf}-day shelf life, then loses value until it spoils.`)}
      ${uses.length ? `<div class="ssec"><h4>Turn it into</h4></div><div class="list tight">${uses.map(x => { const s = recState(x); return row({ title: esc(x.name), sub: esc(s[1]), tone: s[0], data: { info: `rec:${x.id}:${it.u}` } }); }).join('')}</div>` : ''}
      ${PROC.clinicOnly(it) ? `<div class="sbuy"><p class="sub">Medical cannabis has no open market here. It goes to patients, or to Dr Noor\'s clinic.</p><button class="btn pri wide" data-proctab="care">See who needs it</button></div>` : ''}<div class="sbuy row" ${PROC.clinicOnly(it) ? 'hidden' : ''}><button class="btn" data-psell="${it.u}:0.5">Sell half · ${money(PROC.value(G, it) / 2)}</button><button class="btn pri" data-psell="${it.u}:1">Sell all · ${money(PROC.value(G, it))}</button></div>${tryRow(it)}`;
  }
  function sheetRec(rid, u) {
    const r = PROC.recipe(rid), ids = PROC.eqFor(G, r), ins = PROC.inputs(G, r), ins2 = PROC.inputs2(G, r);
    if (!recSel || recSel.rid !== rid) recSel = { rid, u: null, u2: null, g: null };
    const sts = PROC.stacks(G, ins), stOf = x => x == null ? null : sts.find(t => t.lots.some(i => i.u === +x)) || null; // v1.21: identical lots stack
    if (u != null && stOf(u)) recSel.u = stOf(u).u;
    if (r.in2 && (recSel.u2 == null || !ins2.some(i => i.u === recSel.u2))) recSel.u2 = ins2.length ? ins2[0].u : null;
    if (!stOf(recSel.u)) { // default to the input that gains the most
      let best = null, bv = -1e9; const it2 = r.in2 ? ins2.find(i => i.u === recSel.u2) : null;
      for (const t of sts) { const P = PROC.plan(G, r, t.lots, Math.min(t.g, PROC.capFor(G, r) || t.g), it2); const v = P ? P.valueOut - P.valueIn : -1e8; if (v > bv) { bv = v; best = t; } }
      recSel.u = best ? best.u : null;
    }
    const st = stOf(recSel.u); recSel.u = st ? st.u : null;
    const it = st ? st.lots[0] : null, S = it ? SIM.species(it.sp) : null, cap = PROC.capFor(G, r) || 99999;
    const it2s = r.in2 ? ins2.find(i => i.u === recSel.u2) : null, maxG = st ? Math.min(st.g, cap, it2s ? it2s.g / r.in2.r : Infinity) : 0; if (recSel.g == null || recSel.g > maxG) recSel.g = maxG;
    const chip = (i, attr, on) => `<button class="${on ? 'on' : ''}" data-${attr}="${i.u}">${esc(i.name.split(' · ').slice(-1)[0])} · ${amt(i.g, i.unit)}${i.lots && i.lots.length > 1 ? ` <small>×${i.lots.length} lots</small>` : ''}</button>`;
    const eqRows = r.eq.map((g, k) => { const id = ids[k] || g[0], e = PROC.eq(id), own = !!ids[k]; return row({ icon: 'box', title: esc(e.name) + (g.length > 1 && !own ? ` <small>or ${g.slice(1).map(x => esc(PROC.eq(x).name)).join(' or ')}</small>` : ''), sub: own ? (PROC.busy(G, id) ? (PROC.count(G, id) > 1 ? `all ${PROC.count(G, id)} sets busy` : 'busy with another batch') : PROC.count(G, id) > 1 ? `${PROC.free(G, id)} of ${PROC.count(G, id)} sets free` : 'ready') : 'not owned · tap to buy', right: own ? pill('Owned', 'good') : money(e.cost), tone: own ? (PROC.busy(G, id) ? 'warn' : 'good') : 'bad', data: { info: 'peq:' + id } }); }).join('');
    const ready = ids.every(Boolean) && !ids.some(id => PROC.busy(G, id)) && it && (!r.in2 || recSel.u2 != null);
    return `${sheetHead('star', esc(r.name), esc(r.grp) + (r.game ? ' · game mechanic' : ''))}
      ${sec('How', esc(PROC.txt(r.how, S || { id: '' })))}${sec('What it does', esc(PROC.txt(r.fx, S || { id: '' })))}
      <div class="ssec"><h4>Equipment</h4></div><div class="list tight">${eqRows}</div>
      <div class="ssec"><h4>From your store</h4></div>${sts.length ? `<div class="chipbar wrap">${sts.map(t => chip(t, 'rsel', t.u === recSel.u)).join('')}</div>${st && st.lots.length > 1 ? `<p class="sub">${st.lots.length} lots of the same item, stacked. The oldest go in first, and the grade is their weighted average.</p>` : ''}` : `<p class="sub">Nothing in your store fits. Grow and harvest something suitable.</p>`}
      ${r.in2 ? `<div class="ssec"><h4>Plus ${esc(r.in2.label)}</h4></div>${ins2.length ? `<div class="chipbar wrap">${ins2.map(i => chip(i, 'rsel2', i.u === recSel.u2)).join('')}</div>` : `<p class="sub">You need some ${esc(r.in2.label)} in store as well.</p>`}` : ''}
      ${it ? `${maxG < 20 ? range('recg', 'Amount to use', 0, Math.ceil(maxG * 10) / 10, 0.1, Math.round(recSel.g * 10) / 10, ' g') : range('recg', 'Amount to use', 0, Math.ceil(maxG), Math.max(1, Math.round(maxG / 100)), Math.round(recSel.g), ' g')}<div id="recprev">${recPreview()}</div>` : ''}
      ${(m => m ? `<div class="step info"><b>Mini-game: ${esc(m.t)}</b><p>${esc(m.goal)} Your score sets the quality (up to +12%, or down to −12%). Skip it for a plain run.</p></div>` : '')(window.MINI && MINI.forEq(PROC.eqFor(G, r)))}
      <div class="sbuy"><button class="btn pri wide" data-pstart="1" ${ready ? '' : 'disabled'}>Start batch</button></div>${bulkBox(r)}`;
  }
  function bulkBox(r) {
    if (!r.bulk) return ''; const B = PROC.bulkInfo(G, r); if (!B.grams) return '';
    const jar = r.eq[0][0], je = PROC.eq(jar), more = PROC.count(G, jar) < (je.stack || 1);
    const short = B.capAll < B.grams - 0.5;
    return `<div class="step info bulk"><b>${esc(r.bulk)}</b><p>${amt(B.grams, 'g')} waiting in ${B.lots} lot${B.lots > 1 ? 's' : ''}. ${B.slots ? `${B.slots} free set${B.slots > 1 ? 's' : ''} hold${B.slots > 1 ? '' : 's'} up to ${amt(B.capAll, 'g')}.` : 'Every set is busy right now.'}${short && B.slots ? ' What does not fit waits for the next free set.' : ''}</p>
      <div class="row"><button class="btn pri" data-pall="${r.id}" ${B.slots ? '' : 'disabled'}>${esc(r.bulk)} · ${amt(Math.min(B.grams, B.capAll || B.grams), 'g')}</button>${more && short ? `<button class="btn" data-pbuy="${jar}" ${G.money >= je.cost ? '' : 'disabled'}>+1 jar set · ${money(je.cost)}</button>` : ''}</div></div>`;
  }
  // one mini-game for a batch (or for a whole bulk run). The first two runs of each method get a learner bonus.
  function miniRun(r, ids, go) {
    const base = window.MINI && MINI.forEq(ids); if (!base) { go(null); return; }
    const cfg = Object.assign({}, base); if (cfg.g === 'burp' && PROC.owned(G, 'humipacks')) cfg.slow = 0.7;
    const M0 = MAIN, tries = (M0.miniN = M0.miniN || {})[r.id] || 0;
    const sp0 = speed; speed = 0; markSpeed();
    MINI.play(cfg, r.name, (sc, played) => { speed = sp0; markSpeed(); if (played) M0.miniN[r.id] = tries + 1; go(sc); }, { learn: tries < 2 ? 0.2 : 0, tries });
  }
  function recPreview() {
    const r = PROC.recipe(recSel.rid), st = PROC.stacks(G, PROC.inputs(G, r), recSel.u), it2 = recSel.u2 != null ? (G.stock || []).find(x => x.u === recSel.u2) : null;
    if (!st) return '';
    const P = PROC.plan(G, r, st.lots, recSel.g, r.in2 ? it2 : null); if (!P) return '';
    const hrs = r.hrs >= 48 ? fmt(r.hrs / 24) + ' days' : r.hrs + ' h';
    return `<div class="specs"><div><span>Uses</span><b>${amt(P.g1, 'g')}${P.g2 ? ' + ' + amt(P.g2, 'g') : ''}${P.lots > 1 ? ` <small>from ${P.lots} lots</small>` : ''}</b></div><div><span>Makes</span><b>${amt(P.out, r.unit)}${P.hydro ? ` + ${amt(P.hydro, 'mL')} hydrosol` : ''}</b></div><div><span>Grade</span><b>${gradeOf(P.q)}</b></div><div><span>Takes</span><b>${hrs}</b></div><div><span>Ingredients</span><b>${money(P.cost)}</b></div><div><span>Worth</span><b>${money(P.valueOut)} <small>vs ${money(P.valueIn)} as is</small></b></div></div>`;
  }
  function placeSync() { const a = document.getElementById('app'); a.classList.toggle('in-lab', place === 'lab'); a.classList.toggle('in-garden', place === 'garden'); }
  // targeting reticle on the plant in focus, with live callouts (HUD)
  let retH = '';
  // the phone layout (bottom drawer) is for portrait-ish phones; a phone held sideways gets the wide layout, as CSS does
  function phoneLay() { return matchMedia('(max-width:860px) and (min-height:501px),(max-width:860px) and (orientation:portrait)').matches; }
  function reticle() {
    const el = $('#reticle'); if (!el) return;
    const p = cam === 'pot' && place !== 'lab' && !insp ? G.plants.find(q => q.slot === focus) : null;
    if (!p || !window.RENDER || !RENDER.geom || !RENDER.geom()) { if (!el.hidden) el.hidden = true; return; }
    const gm = RENDER.geom(), tentPx = Math.max(80, gm.floorY - gm.ceilY); let x = RENDER.slotX(focus), y = RENDER.slotY(focus) - tentPx * 0.17;
    let h = Math.max(120, Math.min(tentPx * 0.8, p.height / (gm.th || 200) * tentPx * 1.1 + 50)), w = Math.max(130, Math.min(h * 0.85, 280));
    const pb = RENDER.plantBox && RENDER.plantBox(p);
    if (pb && isFinite(pb.rim) && isFinite(pb.top)) { // follow the plant itself: from just under the pot rim to a little above its top
      const bot = pb.rim + Math.max(10, (pb.floor - pb.rim) * 0.12), top = Math.max(-40, pb.top - 34);
      h = Math.max(120, bot - top); w = Math.max(130, Math.min(Math.max(pb.half * 2.6, h * 0.55), Math.min(320, innerWidth * 0.8)));
      x = pb.x; y = top + h;
      const sc = $('#scene'), op = el.offsetParent; if (sc && op) { const a = sc.getBoundingClientRect(), o = op.getBoundingClientRect(); x += a.left - o.left; y += a.top - o.top; } // 3D coordinates are relative to the scene canvas
    }
    if (!isFinite(x) || !isFinite(y)) { el.hidden = true; return; }
    el.hidden = false; { const tf = `translate(${(x - w / 2).toFixed(0)}px,${(y - h).toFixed(0)}px)`, ws = w.toFixed(0) + 'px', hs = h.toFixed(0) + 'px'; if (el._tf !== tf) { el._tf = tf; el.style.transform = tf; } if (el._ws !== ws + hs) { el._ws = ws + hs; el.style.width = ws; el.style.height = hs; } } // only touch the DOM when the frame moved
    const S = SIM.species(p.sp), env = SIM.stageEnv(p), r = p.rz || {}, wf = r.cap ? r.water / r.cap : 0;
    const HC = hard(), tn = (v, a, b, m) => !guided() ? '' : v < a - m || v > b + m ? 'bad' : v < a || v > b ? 'warn' : 'ok';
    const H = `<i class="rc tl"></i><i class="rc tr"></i><i class="rc bl"></i><i class="rc br"></i><i class="rsweep"></i>
      <span class="rtag">${esc(pName(p, S)).toUpperCase()}<em>SITE ${focus + 1} · ${esc(stName(p)).toUpperCase()} · D${Math.floor(p.ageH / 24)}</em></span>
      ${HC ? `<span class="rco l1"><em>AIR</em>${fmt(G.room.t, 1)}<small>°C</small></span>` : `<span class="rco l1 ${p.health > 70 ? 'ok' : p.health > 40 ? 'warn' : 'bad'}"><em>HLTH</em>${fmt(p.health)}<small>%</small></span>`}
      <span class="rco l2 ${p.lit ? tn(p.vpd, env.vpd[0], env.vpd[1], 0.3) : ''}"><em>VPD</em>${fmt(p.vpd, 2)}<small>kPa</small></span>
      <span class="rco r1 ${p.lit ? tn(p.ppfd, env.ppfd[0], env.ppfd[1], 80) : ''}"><em>PPFD</em>${p.lit ? fmt(p.ppfd) : 'OFF'}</span>
      <span class="rco r2 ${HC ? '' : wf < 0.22 ? 'bad' : wf < 0.35 ? 'warn' : 'ok'}"><em>H₂O</em>${fmt(wf * 100)}<small>%</small></span>
      <span class="rht">${fmt(p.height)}<small>cm</small></span>`;
    if (H !== retH) { retH = H; el.innerHTML = H; }
  }
  function labTags() {
    const el = $('#labtags'); if (!el) return;
    if (place !== 'lab') { if (el.dataset.h) { el.dataset.h = ''; el.innerHTML = ''; } return; }
    const A = (window.RENDER && RENDER.labAnchors && RENDER.labAnchors()) || {};
    const h = Object.entries(A).filter(([id]) => PROC.owned(G, id) && PROC.eq(id)).map(([id, [x, y]]) => { const bs = (G.batches || []).filter(q => q.eq.includes(id)), b = bs.slice().sort((p, q) => p.done - q.done)[0], left = b ? b.done - G.hour : 0, n = PROC.count(G, id); return `<button class="labtag ${b ? '' : 'idle'}" data-info="peq:${id}" style="left:${x.toFixed(0)}px;top:${y.toFixed(0)}px">${esc(PROC.eq(id).name.split(',')[0])}${n > 1 ? ` ×${n}` : ''}${b ? `<i>${bs.length > 1 ? bs.length + ' · ' : ''}${left > 48 ? fmt(left / 24, 1) + ' d' : left + ' h'}</i>` : ''}</button>`; }).join('') || (Object.keys(G.procEq || {}).length ? '' : `<span class="labtag idle" style="left:50%;top:45%">Empty kitchen · buy machines in Shop › Kitchen</span>`);
    if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; }
  }

  /* ---------- story: the apprenticeship tutorial, then your own business ---------- */
  const TUT_PLANT = 'basil_genovese';
  function tutorialRoom() {
    const g = SIM.newGame();
    g.tent = 't80'; g.ownedTents = ['t80'];
    g.cells = [Object.assign(SIM.newCell('helios_pro_commercial_680', 160), { dim: 30, hours: 18 })];
    g.fan = { id: 'fan4pro', mode: 'auto', speed: 50 }; g.ownedFans = ['fan4pro'];
    g.gear = { oscfan_pro: true, controller_pro: true, ac_s: true, heater_m: true, co2: true, combo_pro: true, parmeter: true, microscope: true, loupe: true, drip: true };
    g.set = { day: 25, night: 21, rh: 50, co2: 900 };
    g.money = 400;
    g.opt = { autopause: true, welcomed: true, mode: 'guided', autosell: false };
    g.story = { ch: 'lab', step: 0, flags: {} }; g.strains = { v: 1 };
    SIM.syncCells(g); g.C = SIM.cap(g); g.hour = 5; SIM.step(g); g.log = []; g.kwh = 0;
    g.log = [{ h: g.hour, text: 'Day 1 at Halcyon, the medicinal plant lab. Your mentor Mara gives you the lab\'s best tent to learn in.', level: 'info' }];
    return g;
  }
  const story = () => G.story && G.story.ch === 'lab' ? G.story : null;
  /* ---------- experts (v0.78): hire once for $125 each. The light expert tunes lights free and keeps them tuned as
     plants grow; the feed expert writes each plant's recipe for its species, medium and stage, and adjusts it for
     deficiencies, so every feed (by hand, Water all or drip) follows what the plant needs right now. ---------- */
  const EXPERT_FEE = 125;
  const XP_INFO = { light: ['Light expert', 'Sets height, dimmer and day length for each plant, then keeps them right as it grows. Your flip to flower stays your call.'], feed: ['Feed expert', 'Writes each plant\'s recipe for its species, medium and stage, fixes deficiencies, and updates it as the plant grows.'] };
  const hired = k => !!(MAIN.experts && MAIN.experts[k]);
  const expertOnFor = k => hard() ? false : story() ? k === 'light' : hired(k) && !(MAIN.experts.off || {})[k];
  const recFee = () => story() || hired('light') ? 0 : EXPERT_FEE;
  function hireExpert(k) {
    if (hired(k)) return true;
    if (MAIN.money < EXPERT_FEE) { toast(`The ${XP_INFO[k][0].toLowerCase()} costs $${EXPERT_FEE}. You have $${Math.floor(MAIN.money)}.`, 'bad'); return false; }
    MAIN.money -= EXPERT_FEE; MAIN.spent = (MAIN.spent || 0) + EXPERT_FEE;
    MAIN.experts = MAIN.experts || {}; MAIN.experts[k] = 1;
    SIM.log(MAIN, `Hired the ${XP_INFO[k][0].toLowerCase()} for $${EXPERT_FEE}.`); return true;
  }
  /* the feed expert's recipe for one plant; only rewritten when the plant's needs change (stage, deficiency, medium) */
  /* the feed expert runs a real feeding programme: the base changes with medium and stage, and additives come and go
     as the plant moves through its life (root starters, silica, kelp, humic, enzymes, PK, sugars, a final flush).
     lv 0-1: a hired helper with less knowledge uses fewer of the tricks. */
  function addFirst(f, names, ml, why, txt) { for (const nm of names) { const n = NUTS().find(x => x.name.startsWith(nm)); if (!n) continue; if (f.tank.some(t => t.id === n.id)) return true; f.tank.push({ id: n.id, ml }); if (txt) why.push(txt); return true; } return false; }
  function feedPhase(p) {
    const S = SIM.species(p.sp), fd = S.photo && S.photo.flowerDays, wk = Math.floor(p.stageH / 168);
    if (p.stage === 'seedling' || p.ageH < 24 * 14) return 'root';
    if (p.stage === 'stretch') return 'stretch';
    if (p.stage === 'flower' && fd) { const left = fd - p.stageH / 24; if (left <= 10 && S.yield.part === 'flower') return 'flush'; if (left <= 21) return 'ripen'; return wk < 2 ? 'stretch' : 'bulk'; }
    if (p.stage === 'flower' || p.stage === 'fruit') return 'bulk';
    return 'veg';
  }
  function expertFeed(p, lv) {
    lv = lv == null ? 1 : lv;
    const S = SIM.species(p.sp), f = p.lastFeed || (p.lastFeed = {}), env = SIM.stageEnv(p);
    const [plo, phi] = (S.ph && S.ph[p.mk]) || [5.8, 6.5];
    const med = byId(EQUIPMENT.media, p.medium), hot = p.mk === 'soil' && med && /super|amended|organic|worm/i.test(med.name);
    const lowN = ['n', 'p', 'k', 'ca'].filter(x => p.st && p.st[x] < 0.8), locked = lowN.some(x => SIM.phAvail(p, x) < 0.8);
    const ph = feedPhase(p), flowerCrop = S.yield.part === 'flower' || S.yield.part === 'fruit';
    const fl = (ph === 'bulk') && p.mk !== 'soil' && flowerCrop;
    let pre = defaultPreset(p); if (fl && !/acid|leafy|micro/.test(pre)) pre = 'pk';
    const young = hot && p.ageH < 24 * 21, seed = p.mk === 'soil' && p.ageH < 24 * 30;
    const st = p.stress || {}, heat = (st.heat || 0) > 0 || (st.light || 0) > 0, roots = (p.rootRot || 0) > 0.3, rec = (p.recoverH || 0) > 0 || G.hour - ((p.train && p.train.defolH) || -999) < 72, pests = (p.pestDmg || 0) > 0.02 || !!st.pest;
    const key = [pre, ph, p.mk, young ? 'y' : seed ? 's' : '', locked ? 'L' : lowN.join(''), heat ? 'h' : '', roots ? 'r' : '', rec ? 'c' : '', pests ? 'p' : '', presetBrand, Math.round(lv * 4)].join('|');
    if (f.xk === key && f.tank) return f;
    f.xk = key; f.water = f.water || 'ro'; f.formula = 'expert';
    const why = f.why = [], org = p.mk === 'soil', hyd = p.mk === 'hydro', clever = lv >= 0.5, pro = lv >= 0.8;
    if (young) { f.tank = []; f.pre = null; why.push('Plain water: rich soil already feeds a young plant. Feed now would burn it.'); if (clever) addFirst(f, ['Mycorrhizal'], 0.5, why, 'Root fungi only: they colonise new roots and cost the plant nothing.'); }
    else {
      f.tank = presetTank(pre, presetBrand); f.pre = pre;
      if (fl && pre === 'pk') why.push('Flower bulking weeks, so it gets the PK boost.');
      let target = seed ? Math.max(0.4, env.ec[0] * 0.6) : (env.ec[0] + env.ec[1]) / 2;
      if (seed) why.push('Gentle strength while it\'s young.');
      // stage additives
      if (ph === 'root' && clever) { if (!hyd) addFirst(f, ['Mycorrhizal'], 0.5, why, 'Mycorrhizal inoculant: builds a big root ball early.'); addFirst(f, ['Humic & fulvic'], 0.8, why, 'Humic/fulvic: young roots take food up more easily.'); }
      if ((ph === 'veg' || ph === 'stretch') && !org && clever) addFirst(f, ['Liquid silica'], 0.5, why, 'Silica: thicker stems that hold up the coming weight.');
      if (ph === 'stretch' && clever) addFirst(f, ['Kelp extract'], 1, why, 'Kelp through the stretch: steadier growth while it doubles in size.');
      if (ph === 'flush' && flowerCrop) { target = Math.max(0.5, env.ec[0] * 0.45); why.push('Last days: a light finishing feed so it fades and finishes clean.'); if (pro && !org) addFirst(f, ['Enzyme root cleaner'], 1, why, 'Enzymes clear old roots and salts before the chop.'); }
      if (ph === 'ripen' && flowerCrop) { target = Math.max(env.ec[0] * 0.8, target - 0.3); why.push('Ripening: lighter feed so it finishes instead of growing leaves.'); if (org && clever) addFirst(f, ['Molasses'], 1, why, 'Molasses: sugar for the soil life in the last weeks.'); }
      if (hyd) addFirst(f, ['Enzyme root cleaner'], 1, why, '');
      if (org && pro && (ph === 'veg' || ph === 'bulk')) addFirst(f, ['Worm casting tea', 'Compost tea'], 1, why, 'Worm tea: keeps the soil food web busy.');
      // fixes for what the plant is going through right now
      if (heat && clever) { addFirst(f, ['Liquid silica'], 0.5, why, 'Silica added: it is heat or light stressed.'); addFirst(f, ['Kelp extract'], 1, why, 'Kelp added: helps it shrug off the stress.'); }
      if (rec && clever) addFirst(f, ['Kelp extract', 'Amino acid'], 1, why, 'Kelp added: it was just trained or stripped, this speeds recovery.');
      if (roots) { addFirst(f, ['Enzyme root cleaner'], 1, why, 'Enzymes: the roots are browning, this clears the dead tissue.'); if (clever && !hyd) addFirst(f, ['Mycorrhizal'], 0.5, why, 'Beneficial fungi push out root rot.'); }
      if (pests && clever && !org) addFirst(f, ['Liquid silica'], 0.5, why, 'Silica: tougher leaves are harder for pests to chew.');
      if (lowN.length && !locked) { target = Math.min(env.ec[1], target + 0.3); why.push('A bit stronger: it\'s running low on food.'); }
      if (locked) { why.push('Normal strength: pH is blocking food, so the fix is pH, not more feed.'); if (clever) addFirst(f, ['Humic & fulvic'], 0.8, why, 'Humic/fulvic: widens the pH window while pH comes back.'); }
      if (lowN.includes('ca') && !locked && !f.tank.some(t => /cal-?mag|gypsum/i.test((byId(NUTS(), t.id) || {}).name || ''))) { const cm = org ? NUTS().find(n => /^Gypsum/.test(n.name)) : nutFind(presetBrand, 'Cal-Mag'); if (cm) { f.tank.push({ id: cm.id, ml: 0.6 }); why.push((org ? 'Gypsum' : 'Cal-Mag') + ' added: calcium is low.'); } }
      scaleTank(f, target);
    }
    f.ph = Math.round((plo + phi) / 2 * 10) / 10;
    return f;
  }
  /* the light expert keeps tent lights tuned every 6 game hours */
  function expertTick() {
    if (!expertOnFor('light') || story()) return;
    const g0 = G; G = MAIN;
    try { for (const p of MAIN.plants) { if (p.health <= 0) continue; const r = lightRec(p), c = r.c; if (!c) continue; c.height = r.recHeight; c.dim = r.recDim; if (SIM.species(p.sp).lifecycle !== 'shortday') c.hours = r.hours; } }
    catch (e) { } finally { G = g0; }
  }
  function expertCard(k) {
    const [nm, txt] = XP_INFO[k], icn = ic(k === 'light' ? 'sun' : 'flask');
    if (story() || hard()) return '';
    if (!hired(k)) return `<div class="xpc"><div><b>${icn} ${nm}</b><small>${txt}</small></div><button class="btn pri" data-hire="${k}">Hire · $${EXPERT_FEE}</button></div>`;
    const on = expertOnFor(k);
    return `<div class="xpc on"><div><b>${icn} ${nm} ${on ? '<em>on</em>' : '<em class="off">paused</em>'}</b><small>${on ? (k === 'light' ? 'Keeping every tent light tuned.' : 'Each plant gets its own recipe, updated as it grows.') : 'Paused: you set things yourself.'}</small></div><button class="btn" data-xptog="${k}">${on ? 'Pause' : 'Resume'}</button></div>`;
  }
  const sflag = k => { const s = story(); if (s) s.flags[k] = 1; };
  const tp = () => G.plants[0];
  const STEPS = [
    { say: 'Welcome to Halcyon. One basil plant, start to finish. I\'ll guide you.', next: 'Let\'s start' },
    { say: 'Plant the basil. Pot and coco are ready. Tap Plant.', show: () => { tab = 'plant'; drawer = true; plantingSlot = 0; focus = 0; pickSp = TUT_PLANT; pickQ = 'basil'; pickMed = 'coco'; pickPot = 'fabric_pot_3_gal_11_l'; view(); }, hl: '[data-act=doplant]', done: () => { if (G.plants.length > 0) { pickQ = ''; return true; } return false; } },
    { say: 'That lamp burns seedlings. Light tab, then the recommended setting.', show: () => { tab = 'plant'; ptab = 'light'; drawer = true; plantingSlot = null; view(); }, hl: '[data-act=lightrec]', done: () => story().flags.lightrec },
    { say: 'Now start time. Tap Play.', show: () => setDrawer(false), hl: '#speed [data-s="1.2"]', done: () => speed > 0 },
    { say: 'Humidity is in the red. Open Climate, tap Humidity.', show: () => { tab = 'room'; drawer = true; view(); }, hl: '[data-pview=room], [data-ctl=rh]', done: () => story().flags.rh, pause: true },
    { say: 'No humidifier in here. Buy the ultrasonic one. The lab pays.', show: () => { closeSheet(); openShop('tent', 'climate'); }, hl: '[data-buy="g:humidifier"], [data-info="item:g:humidifier"]', done: () => !!G.gear.humidifier },
    { say: 'Installed. The controller aims for about 66% itself. Watch RH climb.', show: () => { closeSheet(); setDrawer(false); }, hl: '#hud [data-info*=rh], #speed [data-s="1.2"]', done: () => G.room.rh >= 58 },
    { say: 'Speed up and let it grow. I\'ll stop you when it matters.', show: () => { closeSheet(); setDrawer(false); }, hl: '#speed [data-s="6"]', done: () => tp() && tp().ageH > 24 * 9 },
    { say: 'Feeding time. Feed tab, tap Feed now.', show: () => { tab = 'plant'; ptab = 'feed'; drawer = true; view(); }, hl: '[data-act=feed]', done: () => story().flags.fed, pause: true },
    { say: 'Look closely. Tap Inspect, then a leaf. Glossy green means healthy.', show: () => { setDrawer(false); cam = 'pot'; hud(); }, hl: '[data-inspect]', done: () => story().flags.inspected },
    { say: 'Let it grow. At six leaf pairs, we pinch.', show: () => setDrawer(false), hl: '#speed [data-s="6"]', done: () => tp() && SIM.TRAIN.pinch.ok(tp(), G) },
    { say: 'Pinch it now. Train tab, Pinch top, confirm.', show: () => { tab = 'plant'; ptab = 'train'; drawer = true; view(); }, hl: '[data-train=pinch], [data-info="train:pinch"]', done: () => story().flags.pinched, pause: true },
    { say: 'Speed up. I\'ll call you when it\'s ready.', show: () => setDrawer(false), hl: '#speed [data-s="24"]', done: () => tp() && SIM.harvestInfo(G, tp()).can },
    { say: 'Ready. Harvest tab, cut it.', show: () => { tab = 'plant'; ptab = 'harvest'; drawer = true; view(); }, hl: '[data-act=harvest]', done: () => G.harvests.length > 0, pause: true },
    { get say() { const g = (G.harvests[0] || {}).grade; return g === 'A+' || g === 'A' ? 'Clean work. You read the room and cut on time. You\'re ready.' : g === 'B' ? 'Decent first harvest. There is room to tighten, the notes show where. You\'re ready.' : 'It is in the jar. Not your best, but now you know what the plant wanted. You\'re ready.'; }, next: 'Start my own grow', end: true },
  ];
  // a tall plant can grow into the lamp during a long wait: Mara steps in instead of leaving the player stuck on an alarm
  const LIGHT_ASIDE = { aside: 1, say: 'It grew toward the lamp and the tops are bleaching. Light tab, recommended setting again.', show: () => { tab = 'plant'; ptab = 'light'; drawer = true; plantingSlot = null; view(); }, hl: '[data-act=lightrec]' };
  function storyStep() { const s = story(); if (!s) return null; const st = STEPS[s.step]; if (st && !st.next && !st.pause && s.step > 2 && tp() && tp().health > 0 && tp().stress && tp().stress.light) return LIGHT_ASIDE; return st; }
  // the highlighted control that is actually on screen (the quick bar can hold a copy scrolled out of view)
  function coachTarget(st) {
    const els = [...document.querySelectorAll(st.hl), ...document.querySelectorAll('#qabtn .dk-r.coach-hl')].map(e => [e, e.getBoundingClientRect()]).filter(([, r]) => r.width && r.height);
    const inView = els.find(([, r]) => r.left >= -2 && r.right <= innerWidth + 2); return (inView || els[0] || [])[1] || null;
  }
  function coachShow(st) {
    st.show();
    setTimeout(() => { const e = [...document.querySelectorAll(st.hl)].find(x => { const r = x.getBoundingClientRect(); return r.width && r.height && r.left >= -2 && r.right <= innerWidth + 2; }) || document.querySelector(st.hl);
      if (e) { try { e.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (er) { e.scrollIntoView(); } } setTimeout(() => renderCoach(true), 420); }, 60);
  }
  function storyAdvance() { const s = story(); if (!s) return; s.step++; const st = STEPS[s.step]; if (st && st.pause && speed > 0) { speed = 0; markSpeed(); } if (st && st.end) { closeSheet(); setDrawer(false); } renderCoach(true); }
  function storyEnd() {
    const xp = G.xp || 0, goals = G.goals || {}, mode = (G.story && G.story.mode) || G.opt.mode;
    setMain(newRoom()); G.xp = xp + 60; G.goals = goals; G.money += 500; G.opt.welcomed = true; G.opt.mode = (G.story && G.story.mode) || mode; G.story = { ch: 'own', done: 1 }; MAIN.play = 'story'; MAIN.camp = { lock: 1, f: {} };
    G.log.unshift({ h: G.hour, text: 'Your apprenticeship at Halcyon is over. Mara set you up with a 4 × 4 tent and $500.', level: 'good' });
    speed = 0; markSpeed(); tab = 'plant'; plantingSlot = null; drawer = false; knownAlerts = new Set(); view(); save();
    campStart(0);
  }
  let coachHtml = '';

  /* ---------- campaign: acts with cut scenes, objectives and a finale (after the tutorial) ---------- */
  const hvs = () => MAIN.harvests || [];
  function startStory() {
    closeSheet(); const m = 'guided'; setMain(tutorialRoom()); G.story.mode = m; MAIN.play = 'story';
    speed = 0; markSpeed(); knownAlerts = new Set(); tab = 'plant'; drawer = false; plantingSlot = null; cam = 'pot'; focus = 0; view(); save();
    const go = () => cut(PROLOGUE, () => renderCoach(true));
    if (window.CINE && !window.__noCel) CINE.card('PROLOGUE', 'Night shift', 'Halcyon Medicinal Plant Lab · Kuala Lumpur', go); else { renderCoach(true); go(); }
  }
  const PROLOGUE = [
    { scene: { bg: 'city', fx: 'rain' }, line: 'Kuala Lumpur. 02:40. Rain for the ninth night running.', fx: 'rain', cam: { tent: true, zoom: 1.18, x: -3, y: 2 } },
    { scene: { bg: 'tower', figs: [['you', 200, 232, 36, true]], fx: 'rain' }, who: 'sys', line: 'Halcyon Medicinal Plant Lab. Night shift. New apprentice badge accepted.', fx: 'rain glitch' },
    { scene: { bg: 'screen', head: 'NOTICE', lines: ['VERDANT PHARMA ACQUISITION', 'Talks: day 41', 'Staff are asked not to comment'], col: '#b78bff', fx: 'glitch' }, who: 'sys', line: 'NOTICE: Verdant Pharma acquisition talks, day 41.', fx: 'glitch' },
    { scene: { bg: 'lab', chars: [['you', 95, 'neutral', { s: .72 }], ['mara', 275, 'smile']] }, who: 'mara', line: 'You must be the new one. I\'m Mara. I run the rooms here.', cam: { focus: 0, zoom: 1.1, x: 2, y: 0 } },
    { scene: { bg: 'lab', chars: [['mara', 200, 'neutral', { s: .95 }]] }, who: 'mara', line: 'Every plant in this building ends up helping somebody. So we measure everything.', cam: { focus: 0, zoom: 1.2, x: -2, y: -3 } },
    { scene: { bg: 'lab', chars: [['mara', 230, 'serious', { s: .95 }]] }, who: 'mara', line: 'Ignore the suits upstairs. In here it\'s the plants, and the people waiting for them.' },
    { scene: { bg: 'tent', chars: [['mara', 290, 'smile', { s: .85 }]] }, who: 'mara', line: 'Grow one basil plant with me. Get it right and I\'ll vouch for you.' },
    { scene: { bg: 'tent', chars: [['you', 105, 'smile', { s: .72 }], ['mara', 290, 'smile', { s: .85 }]] }, who: 'mara', line: 'I\'ll be right here. Follow my notes at the bottom of the screen.' },
  ];
  let cinePlace = null;
  function camCine(o) {
    const sc = $('#scene'); if (!sc) return;
    if (!o) { sc.style.transition = 'transform .8s ease'; sc.style.transform = ''; if (cinePlace) { place = cinePlace; cinePlace = null; placeSync(); } return; }
    if (place === 'lab' && !cinePlace) { cinePlace = place; place = 'grow'; placeSync(); }
    if (o.tent) cam = 'tent'; else if (o.focus != null && MAIN.plants.some(q => q.slot === o.focus)) { cam = 'pot'; focus = o.focus; }
    sc.style.transformOrigin = '50% 55%'; sc.style.transition = 'transform 7s cubic-bezier(.25,.1,.25,1)'; sc.style.transform = `scale(${o.zoom || 1.1}) translate(${o.x || 0}%,${o.y || 0}%)`;
  }
  function cut(beats, onEnd) {
    if (!window.CINE || window.__noCel) { if (onEnd) onEnd({}); return; }
    const sp = speed, dr = drawer; speed = 0; markSpeed(); setDrawer(false); closeSheet();
    CINE.play(beats, { cam: camCine, onEnd: r => { speed = sp; markSpeed(); if (dr) setDrawer(true); if (onEnd) onEnd(r); } });
  }
  function hcall(who, lines, onEnd) { if (!window.CINE || window.__noCel) { if (onEnd) onEnd(); return; } const go = (n) => { if ((sheetFn || titleOn || CINE.busy()) && n < 400) { setTimeout(() => go(n + 1), 700); return; } CINE.call(who, lines, onEnd); }; go(0); }
  /* chapters, choices, endings, home upgrades and favours live in js/saga.js; this part plays them */
  /* v1.52: the story is a chain of chapters (SAGA.CHAPS). MAIN.camp = { ch: chapter, act, seen: opening scene played,
     b: counters when it began, h0, wait: hour the next chapter starts, f: choices, clues, sc: set piece scores,
     lock: areas open one by one (only games that began the new story) } */
  const ACTS = SAGA.ACTS, CHAPS = SAGA.CHAPS;
  const ENDN = e => ({ sell: 'sold', stay: 'lone' }[e] || e); // saves from before v0.63 used sell/stay
  const legalHv = () => hvs().find(h => { const S = SIM.species(h.id); return S && !(window.ORDERS && ORDERS.clinicOnly(S)); });
  const SA = { M: () => MAIN, hvs: () => hvs(), close: () => Object.keys(HOMES).filter(k => flv(k) >= 2).length, friends: () => Object.keys(HOMES).filter(k => flv(k) >= 1).length, friend: (w, n) => { const g = befriend(w, n, [], null); if (g) g(); }, allies: f => SAGA.allies(f, SA),
    clues: () => ((MAIN.camp || {}).clues || []).length, has: k => ((MAIN.camp || {}).clues || []).includes(k), legal: h => { const S = SIM.species(h.id); return !!S && !(window.ORDERS && ORDERS.clinicOnly(S)); },
    // the player's own plants and harvests, so people can talk about them
    plant: d => { const p = MAIN.plants.filter(q => q.health > 0).sort((a, b) => b.ageH - a.ageH)[0]; return p ? pName(p, SIM.species(p.sp)).toLowerCase() : d; }, crop: d => { const h = legalHv(); return h ? shortName(SIM.species(h.id)) : d; },
    grade: () => { const h = legalHv(); return h ? GR[h.grade] || 0 : 0; }, gradeT: () => (legalHv() || { grade: 'C' }).grade };
  const campF = () => { const c = MAIN.camp || {}; return c.f || {}; };
  const chap = () => { const c = MAIN.camp; return c && !c.done ? CHAPS[c.ch] : null; };
  const val = (x, ...a) => typeof x === 'function' ? x(...a) : x;
  // a decision that was already made (older saves, replays) plays as its outcome
  const settled = (bs, f) => (bs || []).flatMap(b => b.choice && b.key && f[b.key] && b.key !== 'end' ? (b.branch && b.branch[f[b.key]]) || [] : [b]);
  const lastChoice = () => { const f = campF(), k = ['stand', 'sam', 'mara', 'dex', 'open', 'ally', 'jun'].find(q => f[q]); return k ? 'Last time: ' + SAGA.CHOICE_TXT[k][f[k]] + '.' : ''; };
  // areas that a new story opens one at a time: the chapter number while closed, else 0
  function areaLock(k) { const c = MAIN && MAIN.camp, n = SAGA.opens(k); return c && c.lock && !c.done && n >= 0 && (c.ch < n || (c.ch === n && !c.seen)) ? n + 1 : 0; }
  const lockSay = k => { snd('tick'); toast(`${SAGA.AREA[k][0]} opens in chapter ${areaLock(k)} of the story.`); };
  const storyPast = n => { const c = MAIN.camp; return !c || !c.lock || c.done || c.ch >= n; }; // friends' visits, events and calls start once the story has introduced them
  function lockGuard() { // whatever route led here, a closed area sends you back to the grow room
    const k = world === 'garden' && /^(plant|room|garden)$/.test(tab) || tab === 'garden' ? 'garden' : tab === 'nurs' ? 'nurs' : tab === 'proc' ? (procKit() ? 'kitchen' : 'market') : tab === 'notes' && /^(crew|shows)$/.test(notesTab) ? notesTab : null;
    if (!k || !areaLock(k)) return; lockSay(k); if (tab === 'notes') { notesTab = 'journal'; return; }
    tab = 'plant'; world = 'room'; place = 'grow'; tentSub = 'plant'; gardenSub = 'garden'; plantingSlot = null; syncWorld();
  }
  function homeUp(t) { // the story moves you into a bigger space; it's yours, the lights are up to you
    const H = SAGA.HOME[t]; if (!H) return; MAIN.home = Math.max(MAIN.home || 0, t); if (!H.space) return;
    const item = EQUIPMENT.tents.find(x => x.id === H.space); if (!item) return;
    MAIN.ownedTents = MAIN.ownedTents || []; if (!MAIN.ownedTents.includes(item.id)) MAIN.ownedTents.push(item.id);
    const cur = EQUIPMENT.tents.find(x => x.id === MAIN.tent), moved = (!cur || cur.slots < item.slots) && !MAIN.plants.some(q => q.slot >= item.slots);
    if (moved) { MAIN.tent = item.id; SIM.syncCells(MAIN); MAIN.C = SIM.cap(MAIN); }
    MAIN.log.unshift({ h: MAIN.hour, text: `New home: ${H.name}. ${item.name} is yours${moved ? ' and you moved in. New sites need their own light (Shop › Lights)' : '. Switch to it in Tent › Climate'}.`, level: 'good' });
  }
  function applyChoices(beats, r) { // what you picked: remembered for later scenes and the ending, plus an effect right away
    const f = MAIN.camp.f = MAIN.camp.f || {}, got = (r && r.choices) || {}, msgs = [];
    (beats || []).forEach(b => { if (!b.choice || !b.key || f[b.key]) return; const v = got[b.key] || (b.key === 'end' ? 'stay' : b.choice[0][1]); f[b.key] = v;
      const E = SAGA.EFFECTS[b.key] && SAGA.EFFECTS[b.key][v]; if (E) { try { E.fn(MAIN, SA); } catch (e) { console.error(e); } msgs.push(E.txt); MAIN.log.unshift({ h: MAIN.hour, text: 'Story choice: ' + E.txt, level: 'info' }); } });
    if (msgs.length) toast(msgs.join(' '), 'good');
  }
  const cinematic = () => !!window.CINE && !window.__noCel;
  const pCard = (k, t, s, x) => new Promise(ok => { if (cinematic()) CINE.card(k, t, s, ok, x); else ok(); });
  const pCut = (beats, who) => new Promise(ok => { const bs = settled(beats, campF()); if (!bs.length) { ok({}); return; } const fin = r => { applyChoices(bs, r); ok(r || {}); };
    if (who && cinematic()) { let f = null; try { f = friendPlant(who, 0.42); } catch (e) { } if (f) { f.p.health = Math.max(f.p.health, 90); visitCut(who, f, bs, fin); return; } }
    cut(bs, fin); });
  const pPlay = id => new Promise(ok => { if (!id || !window.SETP) { ok(null); return; } SETP.play(id, sc => { const s = MAIN.camp.sc = MAIN.camp.sc || {}; s[id] = Math.max(s[id] || 0, sc); ok(sc); }); });
  const pCall = (who, lines) => new Promise(ok => hcall(who, lines, ok));
  function addClue(k) { const c = MAIN.camp, l = c.clues = c.clues || []; if (l.includes(k)) return; l.push(k); MAIN.log.unshift({ h: MAIN.hour, text: `Evidence: ${SAGA.CLUES[k].t}.`, level: 'good' }); }
  function campGift(g) { // a machine you don't have yet, or a little stock, handed over in the story
    if (!g) return; const E = MAIN.procEq = MAIN.procEq || {}; (g.eq || []).forEach(k => { if (!E[k]) E[k] = true; });
    if (g.raw) { const S = SIM.species(g.raw[0]); if (S) PROC.addRaw(MAIN, S, g.raw[1], g.raw[2]); }
    MAIN.log.unshift({ h: MAIN.hour, text: g.txt, level: 'good' }); toast(g.txt, 'good');
  }
  async function campStart(n) {
    const C = CHAPS[n]; if (!C || campBusy) return; campBusy = true; const sp = speed, M0 = MAIN; speed = 0; markSpeed();
    try {
      const c = MAIN.camp = Object.assign({}, MAIN.camp, { ch: n, act: C.act, done: false, seen: false, f: campF(), h0: MAIN.hour, sent: [] }); delete c.wait; delete c.ks; delete c.late; c.b = SAGA.base(MAIN); save();
      const A = ACTS[C.act], t = C.home || 0, moving = t > (MAIN.home || 0), first = A.ch === n;
      if (window.SFX && SFX.mood) SFX.mood(C.mood || 'mystery');
      await pCard(C.finale ? 'FINALE' : `${first ? A.kick + ' · ' : ''}CHAPTER ${n + 1}`, C.title, C.sub, { n: CHAPS.length, i: n, place: moving ? 'Moving to: ' + SAGA.HOME[t].name : '', recap: lastChoice() });
      if (moving) { homeUp(t); await pCut(SAGA.moveBeats(t)); }
      await pCut(val(C.intro, c.f, SA), C.at); if (MAIN !== M0) return;
      if (C.finale) { const e = SAGA.endingOf(MAIN.camp.f, SA); await pCut(SAGA.ENDINGS[e].beats(MAIN.camp.f)); campEnd(e); return; }
      const sc = await pPlay(val(C.play, MAIN.camp.f)); if (MAIN !== M0) return;
      if (C.after) await pCut(C.after(sc, MAIN.camp.f, SA));
      if (C.clue && C.clueAt) addClue(C.clue);
      campGift(C.gift); MAIN.camp.seen = true; MAIN.camp.b = SAGA.base(MAIN);
      if (MAIN.camp.lock) for (const k of C.open || []) { MAIN.log.unshift({ h: MAIN.hour, text: `Now open: ${SAGA.AREA[k][0]}. ${SAGA.AREA[k][1]}.`, level: 'good' }); if (window.SFX) SFX.play('clue'); await pCard('NOW OPEN', SAGA.AREA[k][0], SAGA.AREA[k][1]); }
    } finally { campBusy = false; if (window.SFX && SFX.mood) SFX.mood(null); if (MAIN === M0) { speed = sp; markSpeed(); save(); hud(); view(); } }
  }
  async function campFinish() { // every goal met: the closing scene, the evidence, a small reward, and the next chapter in the morning
    const C = chap(); if (!C || campBusy) return; campBusy = true; const sp = speed, M0 = MAIN; speed = 0; markSpeed();
    try {
      const f = campF(); let sc = null;
      if (C.preEnd) await pCut(C.preEnd(f, SA));
      if (C.playEnd) sc = await pPlay(C.playEnd);
      if (C.clue && !C.clueAt && (sc == null || sc >= (C.clueNeeds || 0))) addClue(C.clue);
      const o = val(C.outro, f, SA, sc);
      if (o && typeof o[0] === 'string') await pCall(o[0], o[1]); else if (o) await pCut(o);
      if (MAIN !== M0) return; const c = MAIN.camp;
      campGift(C.gain); MAIN.money += C.cash || 0; gainXP(60 + c.act * 20); c.wait = Math.max(MAIN.hour + 6, Math.ceil((MAIN.hour + 1) / 24) * 24 + 8);
      MAIN.log.unshift({ h: MAIN.hour, text: `Chapter ${c.ch + 1} complete: ${C.title}. +${money(C.cash || 0)}.`, level: 'good' }); toast(`Chapter complete: ${C.title} · +${money(C.cash || 0)}`, 'good');
    } finally { campBusy = false; if (MAIN === M0) { speed = sp; markSpeed(); save(); hud(); view(); } }
  }
  function campEnd(e) {
    const D = SAGA.ENDINGS[e]; MAIN.camp = Object.assign({}, MAIN.camp, { act: ACTS.length, done: true, ending: e });
    try { D.reward(MAIN); } catch (x) { }
    MAIN.log.unshift({ h: MAIN.hour, text: `Ending: ${D.title}. ${D.sub}`, level: 'good' });
    if (!MAIN.devEver) try { const k = 'growroom.endings', s = JSON.parse(localStorage.getItem(k) || '[]'); if (!s.includes(e)) { s.push(e); localStorage.setItem(k, JSON.stringify(s)); } } catch (x) { }
    if (cinematic()) CINE.card('THE END', D.title, D.sub + ' Your grow carries on.', null, { recap: `Endings found: ${endingsFound().length} of ${Object.keys(SAGA.ENDINGS).length}` });
    save(); hud(); view();
  }
  const endingsFound = () => { let s = []; try { s = JSON.parse(localStorage.getItem('growroom.endings') || '[]'); } catch (x) { } const c = MAIN.camp; if (c && c.done && c.ending && !MAIN.devEver && !s.includes(ENDN(c.ending))) s.push(ENDN(c.ending)); return s; };
  function campObj() { // the chapter's goals with live progress
    const c = MAIN.camp, C = chap(); if (!C || !c.seen) return null;
    const st = val(C.goals, c.f || {}, SA).map(g => { let r = { ok: false, prog: '' }; try { r = SAGA.goal(g, c, MAIN, SA); } catch (e) { } if ((g.k === 'nine' || g.k === 'nineh') && c.nineW && !r.ok) r.prog = 'free a nursery cell'; return { g, t: g.t, ok: r.ok, prog: r.prog }; });
    return { C, st, n: st.filter(x => x.ok).length, cur: st.find(x => !x.ok), wait: c.wait != null };
  }
  let campBusy = false;
  /* Halcyon Nine: the story's own plant. It starts in the nursery tray, keeps its name everywhere and never catches mildew. If it dies, there is another seed. */
  function nineTick(c) {
    const p = SAGA.nineOf(MAIN); if (p) { if (p.pm) p.pm = 0; c.nineW = 0; return; }
    if (c.ch < 6 || c.ch > 9 || !c.seen || hvs().some(h => h.nine) || !window.NURSERY) return;
    const cash = MAIN.money, spent = MAIN.spent; MAIN.money = 1e9; const q = NURSERY.sow(MAIN, 'cannabis_auto_cbd_charlotte_auto', 'fem'); MAIN.money = cash; MAIN.spent = spent;
    if (typeof q === 'string') { c.nineW = 1; return; }
    Object.assign(q, { nine: 1, nick: 'Halcyon Nine' }); c.nineW = 0; c.nineN = (c.nineN || 0) + 1; MAIN.log.unshift({ h: MAIN.hour, text: 'Halcyon Nine is sown in the nursery tray.', level: 'good' });
    if (c.nineN > 1) msgPush('mara', c.nineN < 11 ? `We lost it. It happens. I sowed another, ${11 - c.nineN} left in the tin.` : 'That was the last one in the tin. Priya kept a few back. Don\'t ask how she got them.', [['I\'ll do better', 'You\'ll do it slower. That\'s better.', 1]]);
  }
  function campTick() {
    if (campBusy || (window.CINE && CINE.busy()) || (window.SETP && SETP.busy()) || !MAIN.story || MAIN.story.ch !== 'own' || !(MAIN.opt || {}).welcomed || sheetFn || titleOn || (window.COOP && COOP.guest())) return;
    let c = MAIN.camp;
    if (!c && !(MAIN.harvests || []).length && MAIN.hour < 24 * 3) { MAIN.camp = { lock: 1, f: {} }; campStart(0); return; }
    if (!c) c = MAIN.camp = { act: 0, ch: 2, done: false, seen: false, f: {} };
    if (c.done) return;
    if (c.ch == null) { c.ch = SAGA.firstOf(Math.min(c.act || 0, 5)); c.seen = false; c.clues = CHAPS.slice(0, c.ch).map(C => C.clue).filter(Boolean); } // a save from before v1.52 picks up at the first chapter of its act, with every area open
    if (!c.seen) { campStart(c.ch); return; }
    nineTick(c); msgTick(c);
    if (c.wait != null) { if (MAIN.hour >= c.wait) campStart(c.ch + 1); return; }
    const o = campObj(); if (!o || o.C.finale) return;
    const k = o.st.find(x => x.g.k === 'keep'); if (k) { const P = livePlants(), good = P.length >= (k.g.min || 1) && P.every(p => p.health >= k.g.hp); if (!good) c.ks = null; else if (c.ks == null) c.ks = MAIN.hour; }
    if (o.n === o.st.length) campFinish();
  }
  function objLine() {
    const el = $('#obj'); if (!el) return; const o = campObj();
    const ev = MAIN.ev && !MAIN.ev.done ? evInfo() : null, fv = favInfo();
    const h = (o && !o.C.finale ? `<b>CH ${MAIN.camp.ch + 1}</b><i>${esc(o.C.title)}</i><span>${o.wait ? 'Continues in the morning' : o.cur ? esc(o.cur.t) : 'Complete'}</span>${o.wait ? '' : `<em>${o.cur && o.cur.prog ? esc(o.cur.prog) : `${o.n}/${o.st.length}`}</em>`}` : '') + (fv ? `<u class="fvx" style="--ck:${CINE.CAST[fv.who].col}">♥ ${esc(fv.F.t)} · ${esc(fv.prog)}</u>` : '') + (ev ? `<u class="evx">${ev.D.icon} ${esc(ev.D.name)} · ${ev.D.need ? `${ev.v}/${ev.D.need} · ` : ''}${ev.left} d</u>` : '');
    if (el._h !== h) { el._h = h; el.innerHTML = h; el.hidden = !h; }
  }
  function storyGo(go, k) {
    closeSheet(); if (go === 'visits') { visitSheet(); return; } if (go === 'meet') { sttab = 'people'; campSheet(); return; }
    if (k === 'plant') { homeGo('plantat', { i: 0 }); return; } homeGo(go);
  }

  /* ---------- text messages: people write between scenes, react to your grow, and remember a reply ---------- */
  const unread = () => (MAIN.msgs || []).filter(m => !m.seen).length;
  let phT = 0;
  function msgPush(who, t, rs) {
    MAIN.msgs = MAIN.msgs || []; const m = { h: MAIN.hour, who, t, rs: rs || null }; MAIN.msgs.push(m); if (MAIN.msgs.length > 60) MAIN.msgs.shift();
    if (window.__noCel) return; let el = $('#phn'); if (!el) { el = document.createElement('button'); el.id = 'phn'; el.dataset.st = 'msgs'; document.body.appendChild(el); }
    const C = CINE.CAST[who]; el.style.setProperty('--ck', C.col); el.innerHTML = `<span class="vpt">${CINE.portrait(who)}</span><span><b>${esc(C.name.split(' ')[0])}</b><i>${esc(t)}</i></span>`; el.classList.remove('off'); void el.offsetWidth; el.classList.add('on'); if (window.SFX) SFX.play('phone'); clearTimeout(phT); phT = setTimeout(() => el.classList.remove('on'), 7000);
  }
  function msgTick(c) {
    const C = CHAPS[c.ch]; c.sent = c.sent || [];
    if (C) (C.texts || []).forEach(([h, who, t, rs], i) => { if (!c.sent.includes(i) && MAIN.hour - c.h0 >= h) { c.sent.push(i); msgPush(who, t, rs); } });
    if (MAIN.hour % 24 < 9 || MAIN.hour - (MAIN.reactH || 0) < 30) return; const R = MAIN.reacted = MAIN.reacted || {}, H = hvs();
    const hit = { death: () => MAIN.plants.some(p => p.health <= 0), aplus: () => H.some(h => h.grade === 'A+'), bad: () => H.some(h => h.grade === 'D') && c.ch >= SAGA.MET.priya, ten: () => H.length >= 10 && c.ch >= SAGA.MET.ines };
    for (const k in hit) if (!R[k] && hit[k]()) { R[k] = 1; MAIN.reactH = MAIN.hour; const [who, t, rs] = SAGA.REACT[k]; msgPush(who, t, rs); break; }
  }
  function msgReply(i, j) {
    const m = (MAIN.msgs || [])[i], r = m && m.rs && m.rs[j]; if (!r || m.a != null) return; m.a = j; snd('tick');
    if (r[2]) SA.friend(m.who, r[2]); save(); renderSheet(true);
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-st],[data-streply],[data-stgo],[data-hlock]'); if (!b) return; const d = b.dataset;
    if (d.hlock) { lockSay(d.hlock); return; }
    if (d.streply) { const [i, j] = d.streply.split(':'); msgReply(+i, +j); return; }
    if (d.stgo) { const [go, k] = d.stgo.split(':'); storyGo(go, k); return; }
    if (b.id === 'phn') b.classList.remove('on'); sttab = d.st; if (b.id === 'phn') { if (homeOn) setHome(false); campSheet(); } else { $('#sheet') && ($('#sheet').scrollTop = 0); renderSheet(true); }
  });

  /* ---------- favours: small side quests from friends, one per friendship level ---------- */
  const GR = { D: 0, C: 1, B: 2, A: 3, 'A+': 4 };
  const livePlants = () => MAIN.plants.concat((MAIN.garden && MAIN.garden.plants) || []).filter(p => p.health > 0);
  const spHit = (id, ks) => !ks || ks.some(k => String(id).includes(k));
  function favInfo() {
    const V = MAIN.fav; if (!V) return null; const F = (SAGA.FAV[V.who] || [])[V.i]; if (!F) return null; const k = F.k, M = MAIN, b = V.b || {};
    let ok = false, prog = '';
    if (k.kind === 'grow') { const all = livePlants().concat((M.nursery && M.nursery.plants) || []); const best = all.filter(p => spHit(p.sp, k.sp)).reduce((m, p) => Math.max(m, (p.ageH || 0) / 24), -1); ok = best >= (k.age || 0); prog = best < 0 ? 'not started' : k.age ? `${Math.min(k.age, Math.floor(best))}/${k.age} d` : 'growing'; }
    else if (k.kind === 'harvest') { const n = hvs().filter(h => h.h >= V.h0 && spHit(h.id, k.sp) && (GR[h.grade] || 0) >= (GR[k.g] || 0)).length; ok = n >= k.n; prog = `${Math.min(n, k.n)}/${k.n}`; }
    else if (k.kind === 'visit') { ok = ((M.visBy || {})[k.who] || 0) > (b.vis || 0); prog = ok ? 'visited' : 'not yet'; }
    else if (k.kind === 'lend') { ok = !!V.paid; prog = ok ? 'paid' : money(k.amt); }
    else if (k.kind === 'keep') { const d = V.ks != null ? (M.hour - V.ks) / 24 : 0; ok = d >= k.d; prog = `${Math.min(k.d, Math.floor(d))}/${k.d} d`; }
    else if (k.kind === 'champ') { const P = livePlants(), best = P.filter(p => p.ageH >= k.days * 24).reduce((m, p) => Math.max(m, p.health), 0); ok = best >= k.hp; prog = `${Math.round(best)}%/${k.hp}%`; }
    else if (k.kind === 'orders') { const n = (M.ordDone || 0) + (M.favours || 0) - (b.ord || 0); ok = n >= k.n; prog = `${Math.min(n, k.n)}/${k.n}`; }
    else if (k.kind === 'earn') { const n = (M.earned || 0) - (b.earn || 0); ok = n >= k.amt; prog = `${money(Math.min(n, k.amt))}/${money(k.amt)}`; }
    else if (k.kind === 'clone') { ok = hvs().some(h => h.h >= V.h0 && h.clone); prog = ok ? 'done' : '0/1'; }
    else if (k.kind === 'garden') { ok = hvs().some(h => h.h >= V.h0 && h.w === 'g'); prog = ok ? 'done' : '0/1'; }
    return { V, F, who: V.who, ok, prog, left: Math.max(0, Math.ceil((V.due - M.hour) / 24)) };
  }
  const favNext = w => (MAIN.favDone || {})[w] || 0;
  // v0.95: a favour always leaves time to grow what it asks for (from the plants you have, or a fresh sowing)
  function favDays(F) {
    const k = F.k, O = window.ORDERS; let need = F.days; if (!O) return need;
    const sps = PLANTS.filter(S => spHit(S.id, k.sp) && !ORDERS.clinicOnly(S) && S.yield && S.yield.price > 0);
    const freshMin = sps.length ? Math.min(...sps.map(S => ORDERS.cropDays(S))) : 60;
    const nth = (n, worlds) => { const ds = worlds.flatMap(w => (w && w.plants) || []).filter(p => p.health > 0 && p.sex !== 'm' && spHit(p.sp, k.sp)).map(p => ORDERS.daysToCrop(p, SIM.species(p.sp))).sort((a, b) => a - b); return ds.length >= n ? ds[n - 1] : freshMin; };
    const all = [MAIN, MAIN.garden, MAIN.nursery];
    if (k.kind === 'harvest') need = Math.max(need, nth(k.n || 1, all) * 1.25 + 7);
    else if (k.kind === 'grow') need = Math.max(need, (k.age || 0) + 14);
    else if (k.kind === 'champ') need = Math.max(need, k.days + 10);
    else if (k.kind === 'clone') need = Math.max(need, 14 + freshMin * 0.9 + 10);
    else if (k.kind === 'garden') need = Math.max(need, nth(1, [MAIN.garden]) * 1.25 + 7);
    return Math.min(260, Math.round(need));
  }
  function favStart(who) {
    const i = favNext(who), F = SAGA.FAV[who] && SAGA.FAV[who][i]; if (!F) return null;
    const fd = favDays(F);
    MAIN.fav = { who, i, fit: 1, h0: MAIN.hour, due: MAIN.hour + fd * 24, b: { vis: (MAIN.visBy || {})[who] || 0, ord: (MAIN.ordDone || 0) + (MAIN.favours || 0), earn: MAIN.earned || 0 } };
    MAIN.favH = MAIN.hour; MAIN.log.unshift({ h: MAIN.hour, text: `Favour for ${CINE.CAST[who].name}: ${F.goal.toLowerCase()} within ${fd} days. See Story.`, level: 'info' });
    hcall(who, F.ask.concat([`Favour: ${F.goal}. ${fd} days.`])); save(); return MAIN.fav;
  }
  function favDone() {
    const I = favInfo(); if (!I) return; const { who, F } = I, c = CINE.CAST[who];
    MAIN.fav = null; MAIN.favH = MAIN.hour; MAIN.favDone = MAIN.favDone || {}; MAIN.favDone[who] = I.V.i + 1;
    const beats = [{ scene: { bg: 'door', seed: 6, chars: [['you', 290, 'smile', { s: .7 }], [who, 130, 'smile', { s: .9 }]] }, who, line: F.thx, show: { who, kicker: 'FAVOUR DONE', title: F.t, rows: [['Reward', money(F.cash)], ['Friendship', '+3'], ['Favours', `${I.V.i + 1} of 3`]] } }];
    const gift = befriend(who, 3, beats, null);
    cut(beats, () => { MAIN.money += F.cash; gainXP(50); if (gift) gift(); MAIN.log.unshift({ h: MAIN.hour, text: `Favour done for ${c.name}: ${F.t}. +${money(F.cash)}.`, level: 'good' }); toast(`${F.t} done · ${money(F.cash)}`, 'good'); save(); view(); });
  }
  function favTick() {
    if (!MAIN.camp || !MAIN.camp.seen || (window.CINE && CINE.busy()) || campBusy || sheetFn) return;
    const V = MAIN.fav;
    if (V) { const F = (SAGA.FAV[V.who] || [])[V.i]; if (!F) { MAIN.fav = null; return; }
      if (!V.fit) { V.fit = 1; V.due = Math.max(V.due, V.h0 + favDays(F) * 24); }
      if (F.k.kind === 'keep') { const P = livePlants(), good = P.length >= (F.k.min || 1) && P.every(p => p.health >= F.k.hp); if (good) { if (V.ks == null) V.ks = MAIN.hour; } else V.ks = null; }
      const I = favInfo(); if (I && I.ok) { favDone(); return; }
      if (MAIN.hour >= V.due) { MAIN.fav = null; MAIN.favH = MAIN.hour; MAIN.log.unshift({ h: MAIN.hour, text: `${CINE.CAST[V.who].name}'s favour ran out of time. They'll ask again.`, level: 'warn' }); toast(`${CINE.CAST[V.who].name}'s favour ran out of time`, 'warn'); save(); }
      return; }
    if (window.__noCel || MAIN.hour % 24 !== 13 || MAIN.hour - (MAIN.favH || 0) < 24 * 3) return;
    const pool = Object.keys(SAGA.FAV).filter(w => visitUnlocked(w) && favNext(w) < 3 && flv(w) >= favNext(w)).sort(() => Math.random() - 0.5);
    if (pool[0]) favStart(pool[0]);
  }
  function favBox() {
    const I = favInfo();
    if (!I) { const n = Object.keys(SAGA.FAV).reduce((s, w) => s + favNext(w), 0); return `<div class="fvbox idle"><small>FAVOURS · ${n} OF ${Object.keys(SAGA.FAV).length * 3} DONE</small><span>Friends call with a favour every few days. Each one lifts your friendship.</span></div>`; }
    const c = CINE.CAST[I.who], k = I.F.k;
    return `<div class="fvbox" style="--ck:${c.col}"><span class="vpt">${CINE.portrait(I.who)}</span><div><small>FAVOUR FOR ${esc(c.name.split(' ')[0].toUpperCase())} · ${I.left} DAYS LEFT</small><b>${esc(I.F.t)}</b><span>${esc(I.F.goal)} · ${esc(I.prog)}</span><em>Reward ${money(I.F.cash)} · friendship +3</em><div class="row">${k.kind === 'lend' && !I.V.paid ? `<button class="btn sm pri" data-act="favlend" ${MAIN.money < k.amt ? 'disabled' : ''}>Lend ${money(k.amt)}</button>` : ''}${k.kind === 'visit' ? `<button class="btn sm" data-act="visits">Visit</button>` : ''}<button class="btn sm ghost" data-act="favdrop">Drop</button></div></div></div>`;
  }
  let sttab = 'now';
  const CLIC = { crate: '<path d="M10 22l22-10 22 10v24L32 56 10 46z M10 22l22 10 22-10 M32 32v24"/><circle cx="20" cy="38" r="2.5"/><circle cx="25" cy="45" r="1.8"/>', spore: '<circle cx="32" cy="32" r="21"/><circle cx="26" cy="27" r="5"/><circle cx="38" cy="29" r="4"/><circle cx="31" cy="39" r="5.5"/>', leaf: '<path d="M14 50C10 24 28 12 52 12 52 38 38 54 14 50z M14 50L40 25"/>', phone: '<rect x="19" y="9" width="26" height="46" rx="3"/><path d="M25 20h14M25 27h9M25 34h12M29 49h6"/>', book: '<path d="M12 14h18a4 4 0 0 1 4 4v34a5 5 0 0 0-4-3H12z M34 18a4 4 0 0 1 4-4h14v35H38a5 5 0 0 0-4 3"/>' };
  function campSheet() {
    openSheet(Object.assign(() => {
      const c = MAIN.camp || { act: 0, ch: 0 }, f = c.f || {}, C = CHAPS[Math.min(c.ch || 0, CHAPS.length - 1)], o = campObj(), ht = MAIN.home || 0, un = unread();
      const head = `<div class="shd"><b>Story</b><small>${esc(SAGA.HOME[ht].name)} · ${c.done ? 'story complete' : `chapter ${(c.ch || 0) + 1} of ${CHAPS.length}`}</small></div><div class="sttabs">${[['now', 'Chapter'], ['msgs', 'Messages', un], ['case', 'Case file', SA.clues()], ['people', 'People']].map(([k, t, n]) => `<button class="${sttab === k ? 'on' : ''}" data-st="${k}">${t}${n ? `<em class="${k === 'msgs' ? 'hot' : ''}">${n}</em>` : ''}</button>`).join('')}</div>`;
      if (sttab === 'msgs') {
        const ms = MAIN.msgs || []; ms.forEach(m => { m.seen = 1; });
        return head + (ms.length ? `<div class="stmsgs">${ms.map((m, i) => [m, i]).reverse().slice(0, 25).map(([m, i]) => { const K = CINE.CAST[m.who], r = m.rs && m.a != null ? m.rs[m.a] : null;
          return `<div class="stm" style="--ck:${K.col}"><span class="vpt">${CINE.portrait(m.who)}</span><div><small>${esc(K.name.split(' ')[0])} · day ${day(m.h)}</small><p>${esc(m.t)}</p>${r ? `<p class="me">${esc(r[0])}</p><p>${esc(r[1])}</p>` : m.rs ? `<div class="strs">${m.rs.map((x, j) => `<button data-streply="${i}:${j}">${esc(x[0])}</button>`).join('')}</div>` : ''}</div></div>`; }).join('')}</div>` : '<p class="sub">Nobody has written yet. People text you as the story moves and your plants grow.</p>'); }
      if (sttab === 'case') {
        const has = k => SA.has(k);
        return `${head}<p class="sub">Who is making the city's medicine plants sick? What you prove here decides which endings you can reach.</p><div class="stcase">${Object.entries(SAGA.CLUES).map(([k, x]) => `<div class="${has(k) ? 'on' : ''}"><svg viewBox="0 0 64 64">${has(k) ? CLIC[x.ic] : '<text x="32" y="42" text-anchor="middle">?</text>'}</svg><span><b>${has(k) ? esc(x.t) : 'Not found yet'}</b><small>${has(k) ? esc(x.s) : ''}</small></span></div>`).join('')}</div>`; }
      if (sttab === 'people') {
        const ev = evInfo(), evb = ev ? `<div class="evbox" style="--ck:${CINE.CAST[ev.D.who].col}"><small>THIS WEEK · ${ev.left} DAYS LEFT</small><b>${ev.D.icon} ${esc(ev.D.name)}</b><span>${esc(ev.D.goal)}${ev.D.need ? ` · ${ev.v}/${ev.D.need}` : ''}${ev.D.reward ? ` · ${money(ev.D.reward)}` : ''}</span></div>` : '';
        const fr = `<div class="frl">${Object.keys(HOMES).map(k => { const K = CINE.CAST[k], ok = visitUnlocked(k), l = flv(k), n = (MAIN.friends || {})[k] || 0, nx = FLV[l + 1]; return `<div class="frr" style="--ck:${K.col}"><span class="vpt">${CINE.portrait(k)}</span><span><b>${esc(K.name.split(' ')[0])}${hearts(k)}</b><small>${ok ? `${FLN[l]}${nx ? ` · ${nx - n} to go` : ''}` : k === 'sam' && f.sam === 'cut' ? 'Gone' : 'You haven\'t met properly yet'}</small>${ok ? `<small class="ng">Favours ${favNext(k)}/3</small>` : ''}</span></div>`; }).join('')}</div>`;
        const mw = MAIN.hour - (MAIN.meetH || -999) < 24 * 5, any = Object.keys(HOMES).some(visitUnlocked);
        return `${head}${fr}${favBox()}${evb}<button class="btn pri wide" data-act="meetup" ${mw || !any || !storyPast(3) ? 'disabled' : ''}>Host a grow night${mw ? ' · in ' + Math.ceil((24 * 5 - (MAIN.hour - MAIN.meetH)) / 24) + ' d' : ''}</button><button class="btn wide" data-act="visits">Visit a friend${visitWait() ? ' · in ' + visitWait() + ' d' : ''}</button>${expertOn() && storyPast(5) ? `<button class="btn wide" data-act="consult">Take an expert call</button>` : ''}`; }
      // the chapter: what to do now, how far along, what opens next
      const track = `<div class="sgtrack">${ACTS.map((B, i) => { const cs = CHAPS.map((x, k) => [x, k]).filter(([x]) => x.act === i); return `<span class="${c.done || i < c.act ? 'd' : i === c.act ? 'on' : ''}" style="flex:${cs.length}"><i class="stp">${cs.map(([, k]) => `<u class="${c.done || k < c.ch || (k === c.ch && c.wait != null) ? 'd' : k === c.ch ? 'on' : ''}"></u>`).join('')}</i><small>${esc(B.kick.replace('ACT ', ''))}</small></span>`; }).join('')}</div>`;
      const E = SAGA.ENDINGS[ENDN(c.ending)] || {};
      const now = c.done ? `<div class="actr done"><div class="ak"><b>THE END</b><i>${esc(E.title || '')}</i></div><p class="sub">${esc(E.sub || '')} Your grow carries on for as long as you like.</p></div>`
        : `<div class="actr on"><div class="ak"><b>CHAPTER ${(c.ch || 0) + 1}</b><i>${esc(C.title)}</i></div><p class="sub">${esc(o && o.wait ? 'Done. The story continues tomorrow morning.' : C.sub)}</p>${o && o.st.length && !o.wait ? `<div class="stgoals">${o.st.map(x => `<div class="${x.ok ? 'ok' : ''}"><span><b>${esc(x.t)}</b>${x.prog ? `<small>${esc(x.prog)}</small>` : ''}</span>${x.ok ? '' : `<button class="btn sm" data-stgo="${x.g.go}:${x.g.k}">Go</button>`}</div>`).join('')}</div>` : ''}</div>`;
      const lk = Object.keys(SAGA.AREA).filter(areaLock).sort((a, b) => areaLock(a) - areaLock(b));
      const later = lk.length ? `<h3>Still to open</h3><div class="stlock">${lk.map(k => `<span>${ic('lock')}<b>${SAGA.AREA[k][0]}</b><small>Chapter ${areaLock(k)}</small></span>`).join('')}</div>` : '';
      const home = `<h3>Home</h3><div class="sghome">${SAGA.HOME.slice(0, Math.min(ht + 2, SAGA.HOME.length)).map((H, i) => `<span class="${i < ht ? 'd' : i === ht ? 'on' : ''}"><b>${i > ht ? 'Next' : esc(H.name)}</b><small>${i > ht ? 'The story moves you in' : esc(H.sub)}</small></span>`).join('')}</div>`;
      const ch = Object.keys(SAGA.CHOICE_TXT).filter(k => f[k]), found = endingsFound();
      const choices = ch.length ? `<h3>Your choices</h3><div class="sgch">${ch.map(k => `<span>◆ ${esc(SAGA.CHOICE_TXT[k][f[k]])}</span>`).join('')}</div>` : '';
      const ends = `<h3>Endings · ${found.length} of ${Object.keys(SAGA.ENDINGS).length}</h3><div class="sgend">${Object.entries(SAGA.ENDINGS).map(([k, E]) => `<span class="${found.includes(k) ? 'on' : ''}">${found.includes(k) ? esc(E.title) : '? ? ?'}</span>`).join('')}</div>`;
      return `${head}${track}${now}${later}${home}${choices}${ends}${C && !C.at && !c.done ? '<button class="btn wide" data-act="replayact">Watch this chapter\'s opening again</button>' : ''}`; }, { live: true }));
  }

  /* ---------- hired help: Kai first, then better growers (js/crew.js) ---------- */
  const crewOn = () => !!(MAIN.crew && !story());
  const crewP = () => MAIN.crew ? CREW.PEOPLE[MAIN.crew.who] : null;
  const crewFeeds = () => !hard() && crewOn() && !!MAIN.crew.on.feed && CREW.onDuty(MAIN) && !(MAIN.crew.unpaid >= 3);
  const crewName = () => (crewP() || {}).name || 'Your helper';
  function crewClimate(M, s) {
    const P = (M.plants || []).filter(p => p.health > 0 && !SIM.sprouting(p)); if (!P.length || !M.set) return '';
    const p = P.slice().sort((a, b) => b.biomass - a.biomass)[0], e = SIM.stageEnv(p); if (!e || !e.temp) return '';
    const rnd = s >= 0.6 ? 1 : 2, day = Math.round(e.temp[1] / rnd) * rnd, night = Math.round(Math.max(e.temp[0], e.night != null ? e.night : day - 5) / rnd) * rnd;
    const v = e.vpd ? (e.vpd[0] + e.vpd[1]) / 2 : 1, leaf = day - 1.5;
    let rh = Math.round(Math.max(35, Math.min(80, (SIM.svp(leaf) - v) / SIM.svp(day) * 100)) / (s >= 0.6 ? 1 : 5)) * (s >= 0.6 ? 1 : 5);
    if (e.rh) rh = Math.max(e.rh[0], Math.min(e.rh[1], rh));
    const S0 = M.set; if (S0.day === day && S0.night === night && S0.rh === rh) return '';
    S0.day = day; S0.night = night; S0.rh = rh; return `climate set to ${day}/${night} °C, ${rh}% RH`;
  }
  function crewSpray(W) {
    if (!window.GARDEN || !W.plants.some(p => p.health > 0 && (p.pestDmg || 0) > 0.02)) return '';
    if (Object.values(W.sprays || {}).some(s => s.until > W.hour)) return '';
    const own = GARDEN.owned(W).filter(x => x.spray && ((W.items || {})[x.id] || 0) > 0); if (!own.length) return 'pests in the garden, nothing to spray';
    const x = own.find(q => q.bene) || own[0]; const err = GARDEN.use(W, x.id); return err ? '' : `${x.bene ? 'released' : 'sprayed'} ${x.name.toLowerCase()}`;
  }
  let crewRank = '';
  function helperTick() {
    if (!crewOn()) return; const c = MAIN.crew, busy = mornBusy || liveBusy;
    const pay = CREW.payday(MAIN);
    if (pay && pay.short && !busy) toast(`${crewName()} wasn't paid today (${money(pay.w)}). Unpaid for 3 days and they stop working.`, 'bad');
    if (c.unpaid >= 3) return;
    if (busy && !c.on.away) return;
    if (c.away && MAIN.hour >= c.away) { c.away = 0; if (!busy) { toast(`${crewName()} is back from the course: ${CREW.rank(c.sk).toLowerCase()} now.`, 'good'); hcall(c.who, ['Back from the course. My head is full of numbers.', 'I\'ll put it to work on tonight\'s round.']); } }
    const hh = MAIN.hour % 24; if (hh !== 6 && hh !== 18) return;
    const g0 = G, worlds = [[MAIN, 'tent']].concat(MAIN.garden ? [[MAIN.garden, 'garden']] : []);
    try { CREW.round(MAIN, worlds, { recipe: (p, W) => { G = W; return recipeOf(p); }, water: (W, p, r) => { G = W; SIM.water(W, p, r, true); }, climate: hard() ? null : crewClimate, spray: hard() ? null : crewSpray }); }
    catch (e) { } finally { G = g0; }
    const rk = CREW.rank(c.sk); if (crewRank && rk !== crewRank && !busy) { toast(`${crewName()} is now ${rk.toLowerCase()}. Better recipes, fewer mistakes.`, 'good'); hcall(c.who, rankLine(rk)); } crewRank = rk;
  }
  const rankLine = rk => ({ Capable: ['I think I\'m getting the hang of this. Added kelp after the trim yesterday.', 'Leaves perked up by the evening round.'], Skilled: ['Started mixing my own recipes. Root starter early, silica in veg.', 'Ask me about VPD. Go on. I dare you.'], Expert: ['I can see a deficiency coming two days out now.', 'You can leave the room to me while you\'re away.'], Master: ['Honestly? I could run a commercial room.', 'Don\'t tell anyone I said that.'] }[rk] || ['Getting better every day.']);
  function crewRescue(p) {
    const c = MAIN.crew; if (!crewOn()) return 'No helper hired.';
    if (!CREW.onDuty(MAIN)) return `${crewName()} is off today.`;
    if (hard()) return 'In Hardcore the plants are yours to save.';
    const d = Math.floor(MAIN.hour / 24); if (c.rescueDay === d) return `${crewName()} already rescued a plant today. Tomorrow.`;
    const W = G, s = c.sk, done = [], dx = SIM.diagnose(W, p).filter(x => x.lvl === 'bad' || x.lvl === 'warn');
    if (!dx.length) return 'Nothing to fix: this plant is fine.';
    const r0 = () => recipeOf(p), wf = () => p.rz ? p.rz.water / p.rz.cap : 1;
    for (const x of dx) {
      const t = x.title;
      if (/wilting|drying/i.test(t) && p.mk !== 'hydro') { SIM.water(W, p, r0(), true); done.push('watered it through'); }
      else if (/burn/i.test(t)) { SIM.water(W, p, Object.assign(r0(), { flush: true, ec: 0.05, mix: null, fx: null, cost: 0 }), true); done.push('flushed the extra salts out'); }
      else if (/deficiency/i.test(t)) { if (/locked out/i.test(x.body || '')) { SIM.water(W, p, Object.assign(r0(), { flush: true, ec: 0.05, mix: null, fx: null, cost: 0 }), true); done.push('flushed at the right pH to unlock food'); } if (p.mk === 'hydro' || wf() < 0.75) { SIM.water(W, p, Object.assign(r0(), { light: p.mk !== 'hydro' }), true); done.push('fed it a corrected mix'); } }
      else if (/overwater|suffocat|root rot/i.test(t)) { p.crewDry = MAIN.hour + 48; if (p.mk === 'hydro') { p.lastFeed && (p.lastFeed.xk = ''); done.push('changed the reservoir with enzymes'); SIM.water(W, p, Object.assign(r0(), { change: true }), true); } else done.push('let it dry back and tilted the pot to drain'); }
      else if (/heat|cold|humid|vpd|mildew|botrytis|tipburn/i.test(t) && !G.outdoor) { const k = crewClimate(MAIN, Math.max(0.6, s)); if (k) done.push(k); if (/mildew|botrytis/i.test(t) && p.prune < 2) { SIM.setPrune(W, p, 2); done.push('thinned the inside for airflow'); } }
      else if (/bleach|light touching/i.test(t) && !G.outdoor) { const L = lightRec(p); if (L.c) { L.c.height = L.recHeight; L.c.dim = L.recDim; done.push('raised and dimmed the light'); } }
      else if (/pest/i.test(t) && G.outdoor) { const k = crewSpray(W); if (k) done.push(k); }
      else if (/pollinat/i.test(t) && SIM.TRAIN.pollinate.ok(p, W)) { SIM.train(W, p, 'pollinate'); done.push('hand-pollinated the flowers'); }
      else if (/sucker/i.test(t) && SIM.TRAIN.sucker.ok(p, W)) { SIM.train(W, p, 'sucker'); done.push('pruned the suckers'); }
    }
    if (!done.length) return `${crewName()} looked it over but this one needs you: ${dx[0].title.toLowerCase()}.`;
    if (s >= 0.6 && p.health > 10) p.health = Math.min(100, p.health + 2 + s * 3); // an experienced hand settles a stressed plant
    c.rescueDay = d; c.saves = (c.saves || 0) + 1; CREW.gain(c, 6); c.lastH = MAIN.hour; CREW.note(c, `Rescued the ${shortName(SIM.species(p.sp)).toLowerCase()}: ${done.join(', ')}.`);
    SIM.log(W, `${crewName()} rescued the ${pName(p, SIM.species(p.sp))}: ${done.join(', ')}.`, 'good'); save();
    return null;
  }
  // ask your helper about the room: the answer uses your own readings; a better helper gives numbers and a plan
  const ASKS = [['vpd', 'Why does my VPD swing?'], ['temp', 'Is my temperature right?'], ['rh', 'What about humidity?'], ['light', 'Is the light right?'], ['water', 'Am I watering right?'], ['feed', 'Is the feed strength right?']];
  function crewAnswer(k) {
    const c = MAIN.crew, s = c ? c.sk : 0.3, W = MAIN, P = W.plants.filter(p => p.health > 0), p = P.find(q => q.id === W.sel) || P[0], cap = W.C || SIM.cap(W), TR = trendOf(W), last = (a, n) => (a || []).slice(-(n || 48));
    const span = a => a.length ? Math.max(...a) - Math.min(...a) : 0, avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
    if (!p) return ['Plant something first and I\'ll keep an eye on it.'];
    const e = SIM.stageEnv(p), TP = trendOf(W, p), out = [], pro = s >= 0.6, set = W.set || {};
    if (k === 'vpd') { const v = last(TP.vpd).filter(x => x > 0), sw = span(v), t = last(TR.t), rh = last(TR.rh);
      out.push(`VPD ran ${fmt(Math.min(...v, 9), 2)}–${fmt(Math.max(...v, 0), 2)} kPa over the last day. Target for ${stName(p).toLowerCase()} is ${e.vpd[0]}–${e.vpd[1]}.`);
      if (sw < 0.35) out.push('That\'s steady. Whatever you\'re doing, keep doing it.');
      else { out.push(span(t) > 5 ? `Temperature swings ${fmt(span(t), 1)} °C between lights on and off, and VPD follows it.` : `Humidity swings ${fmt(span(rh))}% and drags VPD with it.`);
        if (pro) { out.push(`Plan: day ${set.day} °C and night ${set.night} °C is a ${fmt((set.day || 0) - (set.night || 0))} °C gap; keep it to 4–5 °C. Hold RH near ${Math.round((SIM.svp(set.day - 1.5) - (e.vpd[0] + e.vpd[1]) / 2) / SIM.svp(set.day) * 100)}% by day.`);
          out.push(!cap.hum && rh.length && avg(rh) < e.rh[0] ? 'You have no humidifier: that\'s the missing piece. Shop › Climate.' : !cap.dehum && avg(rh) > e.rh[1] ? 'You need a dehumidifier for the night spike. Shop › Climate.' : cap.ctrl < 2 ? 'A climate controller ramps the change at lights on/off instead of a hard jump.' : 'Your gear can do it. I can keep the set points on target on my rounds.'); }
        else out.push('I think it\'s the lights going on and off. Maybe keep the room warmer at night? I\'d look at the Climate settings.'); } }
    if (k === 'temp') { const t = last(TR.t), hi = Math.max(...t, 0), lo = Math.min(...t, 99); out.push(`Air ran ${fmt(lo, 1)}–${fmt(hi, 1)} °C. Ideal for this stage is ${e.temp[0]}–${e.temp[2]} °C.`);
      out.push(hi > e.temp[2] ? (pro ? `Too hot at lights-on. Raise the light ${p.dist < 30 ? 'first (it\'s only ' + fmt(p.dist) + ' cm away)' : ''}, dim 10%, or add an AC. Exhaust on auto helps only if the room outside is cooler.` : 'It gets too hot. Raise the light or dim it a bit?') : lo < e.temp[0] ? (pro ? `Too cold at night. ${cap.heat ? 'Raise the night set point to ' + (e.night || e.temp[0] + 1) + ' °C.' : 'A small heater on the night set point fixes it.'}` : 'Nights are a bit cold. A heater maybe?') : 'Temperature is fine.'); }
    if (k === 'rh') { const rh = last(TR.rh); out.push(`Humidity ran ${fmt(Math.min(...rh, 100))}–${fmt(Math.max(...rh, 0))}%. Ideal now is ${e.rh[0]}–${e.rh[1]}%.`);
      out.push(avg(rh) > e.rh[1] ? (pro ? `Too damp${p.stage === 'flower' ? ', and in flower that means mould' : ''}. ${cap.dehum ? 'Lower the RH set point' : 'Get a dehumidifier'}, run the exhaust harder at night, thin the inside of the plant.` : 'Bit humid. More fan?') : avg(rh) < e.rh[0] ? (pro ? `Too dry: leaves close up and growth slows. ${cap.hum ? 'Raise the RH set point.' : 'A humidifier is the fix.'} Slow the exhaust a little too.` : 'Pretty dry in here. Humidifier?') : 'Humidity is right where it should be.'); }
    if (k === 'light') { out.push(`The top of the plant gets ${fmt(p.ppfd)} PPFD (target ${e.ppfd[0]}–${e.ppfd[1]}), ${fmt(p.dli, 1)} mol a day.`); out.push(p.ppfd > e.ppfd[2] ? 'Too strong: bleaching risk. Raise or dim it.' : p.ppfd < e.ppfd[0] ? (pro ? `Too weak. Lower the light to about ${Math.max(25, Math.round((p.dist || 50) * 0.75))} cm or turn the dimmer up.` : 'Could use more light.') : 'Light is good.'); }
    if (k === 'water') { const m = last(TP.moist), dry = Math.min(...m, 100); out.push(`The pot dried down to ${fmt(dry)}% between waterings.`); out.push(dry < 20 ? 'That\'s too dry: roots get stressed. Water at about 35%.' : dry > 60 && p.mk !== 'hydro' ? (pro ? 'It never dries back, so roots run short of air. Wait until it\'s about 35–40% and lift the pot: it should feel light.' : 'Maybe let it dry out a bit more?') : 'Good rhythm: wet, then dry back. Roots love that.'); }
    if (k === 'feed') { const ec = SIM.rzEC(p); out.push(`Root-zone EC is ${fmt(ec, 2)}; ideal ${e.ec[0]}–${e.ec[1]}.`); out.push(ec > e.ec[1] + 0.4 ? (pro ? 'Salts are building up. Water to 20% run-off with a weaker mix, or flush once.' : 'Feels strong. Go lighter?') : ec < e.ec[0] - 0.3 ? 'It\'s hungry. Bump the feed a little.' : 'Strength is right.'); if (pro && crewFeeds()) out.push('I\'m writing its recipes, so I\'ll adjust it on the next round.'); }
    if (!pro) out.push('(I\'m still learning. A course on climate would help me give you proper numbers.)');
    return out;
  }
  function crewTick() {
    if (story() || !(MAIN.opt || {}).welcomed || window.__noCel || (window.CINE && CINE.busy()) || campBusy || sheetFn || mornBusy || liveBusy) return;
    if (!MAIN.crewMet && MAIN.hour % 24 === 10 && (hvs().length >= 1 || MAIN.hour >= 24 * 12)) { MAIN.crewMet = MAIN.hour; kaiIntro(); return; }
    // the occasional tip on a round: helpers notice things
    const c = MAIN.crew; if (hard() || !c || !CREW.onDuty(MAIN) || MAIN.hour % 24 !== 12 || MAIN.hour - (c.tipH || 0) < 24 * 5 || c.sk < 0.45) return;
    const p = MAIN.plants.find(q => q.health > 0); if (!p) return; const TP = trendOf(MAIN, p), v = (TP.vpd || []).slice(-48).filter(x => x > 0);
    if (v.length > 10 && Math.max(...v) - Math.min(...v) > 0.6) { c.tipH = MAIN.hour; hcall(c.who, ['Your VPD jumps around at lights on and off.', 'Ask me about it in Notebook › Helper and I\'ll show you the numbers.']); }
  }
  function kaiIntro() {
    const P = CREW.PEOPLE.kai, sc = { bg: 'door', seed: 9, chars: [['you', 290, 'neutral', { s: .7 }], ['kai', 120, 'smile', { s: .9 }]] };
    cut([{ scene: sc, who: 'kai', line: 'Hey. So... the warehouse let everyone go.' }, { who: 'kai', line: 'I\'ve seen your plants. I grew tomatoes with my gran for years. I know the basics.' },
      { who: 'kai', line: `I could water, feed and keep an eye on things when you're out. Friend rate: ${money(P.wage)} a day.`, show: { who: 'kai', kicker: 'HELPER', title: 'Kai', rows: [['Skill', CREW.rank(P.sk)], ['Wage', money(P.wage) + '/day'], ['Plus', P.plus[0]], ['Minus', P.minus[0], 'warn']] } },
      { who: 'kai', line: 'I learn fast. Send me on a course and I\'ll get properly good.', choice: [['Hire Kai', 'yes', money(P.wage) + ' a day'], ['Not right now', 'no', 'Ask later in Notebook › Helper']], key: 'kai' }], r => {
      if (r && r.choice === 'yes') { CREW.hire(MAIN, 'kai'); crewRank = CREW.rank(MAIN.crew.sk); SIM.log(MAIN, 'Hired Kai to help in the grow room.', 'good'); toast('Kai is on the team. Duties in Notebook › Helper.', 'good'); }
      else toast('Kai will be around. Notebook › Helper when you need him.');
      save(); view(); });
  }
  function crewView() {
    const c = MAIN.crew, P = crewP(), lv = level();
    const card = (k, Q, own) => { const loc = (Q.lv || 0) > lv && !G.opt.sandbox; return `<div class="crc ${own ? 'on' : ''}" style="--ck:${Q.col}"><span class="vpt">${CINE.portrait(k)}</span><div><b>${esc(Q.name)} <small>${esc(Q.role)}</small></b><small>${esc(Q.bio)}</small><div class="crpm">${Q.plus.map(t => `<em class="pl">+ ${esc(t)}</em>`).join('')}${Q.minus.map(t => `<em class="mi">− ${esc(t)}</em>`).join('')}</div><small>Starts ${CREW.rank(Q.sk).toLowerCase()}, can reach ${CREW.rank(Q.cap).toLowerCase()} · ${money(Q.wage)}/day</small></div>${own ? '' : loc ? `<span class="pill">${ic('lock')} Level ${Q.lv}</span>` : `<button class="btn sm pri" data-crew="hire:${k}">${c ? 'Swap in' : 'Hire'}</button>`}</div>`; };
    if (!c) return `<h3>Hired help</h3><p class="sub">A helper waters, feeds, keeps the climate right and can rescue plants you fell behind on, even while you're away. Pay is per game day.</p><div class="crl">${Object.entries(CREW.PEOPLE).map(([k, Q]) => card(k, Q, false)).join('')}</div>`;
    const sk = Math.round(c.sk * 100), cp = Math.round(c.cap * 100), away = c.away && MAIN.hour < c.away, duty = CREW.onDuty(MAIN);
    const st = c.unpaid >= 3 ? `<span class="pill bad">unpaid, not working</span>` : away ? `<span class="pill">on a course · back in ${Math.ceil((c.away - MAIN.hour) / 24)} d</span>` : duty ? `<span class="pill good">on duty</span>` : `<span class="pill">day off</span>`;
    const head = `<div class="crh" style="--ck:${P.col}"><span class="vpt">${CINE.portrait(c.who)}</span><div><b>${esc(P.name)} ${st}</b><small>${esc(P.role)} · ${money(CREW.wageOf(c))}/day · ${c.rounds} rounds · ${c.saves || 0} rescues</small><div class="crsk"><i style="width:${sk}%"></i><u style="left:${cp}%"></u></div><small>${CREW.rank(c.sk)} · skill ${sk}/100 · can reach ${cp} ${cp < 100 ? '(courses raise this)' : ''}</small></div></div>`;
    const duties = `<h3>Duties</h3><div class="list">${CREW.DUTY.filter(x => !hard() || !/feed|climate|pests/.test(x[0])).map(([k, n, icn, d]) => { const ok = CREW.can(c, k); return `<div class="lrow sw"><span class="lic">${ic(icn)}</span><span class="ltx"><b>${n}</b><small>${ok ? esc(d) : esc(k === 'pests' ? 'Needs the pest course or more experience.' : 'Needs the climate course or more experience.')}</small></span><button class="tog ${c.on[k] && ok ? 'on' : ''}" data-crew="duty:${k}" ${ok ? '' : 'disabled'} aria-label="Toggle"></button></div>`; }).join('')}</div>`;
    const asks = hard() ? `<p class="sub">Hardcore: ${esc(P.name.split(' ')[0])} waters with the mix you wrote for each pot. Reading the plants stays your job.</p>` : `<h3>Ask ${esc(P.name.split(' ')[0])}</h3><div class="chips crask">${ASKS.map(([k, q]) => `<button class="chip" data-crew="ask:${k}">${esc(q)}</button>`).join('')}</div>`;
    const courses = `<h3>Courses</h3><div class="list">${CREW.COURSES.map(C0 => { const done = c.courses.includes(C0.id), lock = C0.need && c.courses.length < C0.need; return `<div class="lrow"><span class="lic ${done ? 'good' : ''}">${ic(done ? 'check' : 'book')}</span><span class="ltx"><b>${esc(C0.name)}</b><small>${esc(C0.txt)} ${C0.days} days away.</small></span>${done ? pill('done', 'good') : `<button class="btn sm ${lock ? 'ghost' : 'pri'}" data-crew="course:${C0.id}" ${lock || away || MAIN.money < C0.cost ? 'disabled' : ''}>${money(C0.cost)}</button>`}</div>`; }).join('')}</div>`;
    const log = c.log.length ? `<h3>Rounds</h3><div class="crlog">${c.log.slice(0, 8).map(l => `<p><em>day ${day(l.h)} ${String(l.h % 24).padStart(2, '0')}:00</em> ${esc(l.t)}</p>`).join('')}</div>` : '';
    const others = `<h3>Other growers for hire</h3><div class="crl">${Object.entries(CREW.PEOPLE).filter(([k]) => k !== c.who).map(([k, Q]) => card(k, Q, false)).join('')}</div><button class="btn ghost wide" data-crew="fire">Let ${esc(P.name.split(' ')[0])} go</button>`;
    return head + duties + asks + courses + log + others;
  }
  function crewAskSheet(k) {
    const c = MAIN.crew, q = (ASKS.find(a => a[0] === k) || [])[1] || '';
    openSheet(Object.assign(() => `<div class="shd"><b>${esc(q)}</b><small>${esc(crewName())} · ${c ? CREW.rank(c.sk).toLowerCase() : ''}</small></div><div class="crans" style="--ck:${(crewP() || {}).col}"><span class="vpt">${CINE.portrait(c ? c.who : 'kai')}</span><div>${crewAnswer(k).map(t => `<p>${esc(t)}</p>`).join('')}</div></div><div class="chips crask">${ASKS.filter(a => a[0] !== k).map(([k2, q2]) => `<button class="chip" data-crew="ask:${k2}">${esc(q2)}</button>`).join('')}</div>${k === 'vpd' || k === 'temp' || k === 'rh' ? `<button class="btn pri wide" data-ctl="${k === 'temp' ? 'temp' : 'rh'}">Open climate settings</button>` : ''}`, {}));
  }
  function crewClick(v) {
    const [a, k] = v.split(':');
    if (a === 'hire') { const Q = CREW.PEOPLE[k]; if ((Q.lv || 0) > level() && !G.opt.sandbox) { toast(`${Q.name} only works with growers at level ${Q.lv}+.`, 'bad'); return; } CREW.hire(MAIN, k); MAIN.crewMet = MAIN.crewMet || MAIN.hour; crewRank = CREW.rank(MAIN.crew.sk); toast(`${Q.name} hired: ${money(Q.wage)} a day.`, 'good'); SIM.log(MAIN, `Hired ${Q.name}.`, 'good'); hcall(k, [k === 'kai' ? 'Let\'s grow something.' : 'Show me the room. I\'ll start with tonight\'s round.']); }
    if (a === 'fire') { const n = crewName(); CREW.fire(MAIN); toast(`${n} has gone. They keep what they learned if you hire them again.`); }
    if (a === 'duty') { const c = MAIN.crew; c.on[k] = c.on[k] ? 0 : 1; if (k === 'feed') for (const q of MAIN.plants.concat(MAIN.garden ? MAIN.garden.plants : [])) if (q.lastFeed) q.lastFeed.xk = ''; }
    if (a === 'course') { const err = CREW.course(MAIN, k); if (err) { toast(err, 'bad'); return; } toast(`${crewName()} is off on the course. Rounds stop until they're back.`, 'good'); }
    if (a === 'ask') { crewAskSheet(k); return; }
    if (a === 'rescue') { const p = sel(); if (!p) return; const err = crewRescue(p); toast(err || `${crewName()} sorted it out. Check the care tab.`, err ? 'bad' : 'good'); }
    save(); view(); if (sheetFn) renderSheet(true);
  }
  function crewBlock(p) {
    if (!crewOn() || p.health <= 0 || hard()) return '';
    const bad = SIM.diagnose(G, p).filter(x => x.lvl === 'bad' || x.lvl === 'warn'); if (!bad.length) return '';
    const c = MAIN.crew, used = c.rescueDay === Math.floor(MAIN.hour / 24), off = !CREW.onDuty(MAIN);
    return `<div class="lrow crres" style="--ck:${crewP().col}"><span class="vpt">${CINE.portrait(c.who)}</span><span class="ltx"><b>Ask ${esc(crewName())} to fix it</b><small>${off ? 'Off today.' : used ? 'Already rescued a plant today.' : `${bad.length} problem${bad.length > 1 ? 's' : ''}: ${esc(bad.map(x => x.title.toLowerCase()).slice(0, 2).join(', '))}. Once a day.`}</small></span><button class="btn sm pri" data-crew="rescue" ${off || used ? 'disabled' : ''}>Fix</button></div>`;
  }

  /* ---------- competitions: invites after a few harvests, prep, judging day (js/comps.js) ---------- */
  const compOK = () => !story() && !!(MAIN.opt || {}).welcomed;
  const cupOK = () => hvs().some(h => h.cat === 'Cannabis' && !/^hemp/.test(h.id)); // the medical cup opens once you have harvested cannabis
  const daysTo = h => Math.max(0, Math.ceil((h - MAIN.hour) / 24));
  function compBest(c) { // the best plant you have for a class right now
    let best = null; for (const [W] of [[MAIN]].concat(MAIN.garden ? [[MAIN.garden]] : [])) for (const p of W.plants) { const S = SIM.species(p.sp); if (COMPS.canSubmit(c, p, S)) continue; const v = COMPS.score(c, p, S); if (!best || v > best.v) best = { pid: p.id, sp: S.id, name: S.name, v, h: MAIN.hour, prep: !!(p.comp && p.comp.prep) }; }
    return best;
  }
  function compInvite(c) {
    const T = COMPS.TYPES[c.type], t = COMPS.TIERS[c.tier], who = T.host, first = COMPS.S(MAIN).list.length === 1;
    const sc = T.med ? { bg: 'clinic', chars: [['you', 290, 'neutral', { s: .7 }], [who, 120, 'smile', { s: .9 }]] } : { bg: 'hangout', seed: c.id, chars: [['you', 290, 'smile', { s: .7 }], [who, 120, 'smile', { s: .9 }]] };
    const lines = T.med ? ['The clinics hold a cup once a season. Best medicinal flower, judged blind.', 'I would like to see yours on the table.'] : first ? ['Word gets around. People have seen your harvests.', 'There\'s a show coming up, and I put your name forward.'] : ['Another invite came in for you.', `They asked for you by name this time.`];
    cut([{ scene: sc, who, line: lines[0] }, { who, line: lines[1] },
      { who, line: `${COMPS.title(c)}. Judging in ${daysTo(c.judge)} days.`, show: { who, kicker: 'INVITATION · ' + t.name.toUpperCase(), title: COMPS.title(c), rows: [['Class', T.name + (T.group ? ' · ' + COMPS.clsName(T, c.cls) : '')], ['Judging', `in ${daysTo(c.judge)} days`], ['Entry fee', money(t.fee)], ['Prizes', t.prize.map(money).join(' / ')], ['Needs', T.need]] } },
      { who, line: T.tip, choice: [['Enter', 'yes', `${money(t.fee)} · choose your plant`], ['Think about it', 'no', 'It stays in Notebook › Shows']], key: 'comp' }], r => {
      if (r && r.choice === 'yes') compEnterSheet(c.id); else toast('The invite is in Notebook › Shows until judging day.'); save(); });
  }
  function compTick() {
    if (!compOK() || window.__noCel || (window.CINE && CINE.busy()) || campBusy || sheetFn || mornBusy || liveBusy) return;
    const C = COMPS.S(MAIN), hh = MAIN.hour % 24;
    // judging first: anything due today
    for (const c of COMPS.open(MAIN)) {
      if (MAIN.hour < c.judge) { if (c.entered && !c.entry && !c.nag && daysTo(c.judge) <= 7 && hh === 9) { c.nag = 1; hcall(COMPS.TYPES[c.type].host, [`${COMPS.title(c)} is judged in ${daysTo(c.judge)} days.`, 'Submit your plant from its Care tab. If you forget, I\'ll take your best one on the day.']); return; } continue; }
      if (!c.entered) { c.done = true; c.missed = true; SIM.log(MAIN, `${COMPS.title(c)} was judged without you.`); save(); continue; }
      compJudge(c); return;
    }
    if (hh !== 10) return;
    const enough = hvs().length >= 3 || (hvs().length >= 1 && MAIN.hour >= 24 * 45);
    if (!enough) return;
    const open = COMPS.open(MAIN).length;
    if (cupOK() && !COMPS.open(MAIN).some(c => c.type === 'cup') && MAIN.hour - (C.cupH || -1e9) > 24 * 60) { C.cupH = MAIN.hour; const c = COMPS.offer(MAIN, { type: 'cup', level: level(), med: true, plants: PLANTS.filter(S => !closed(S)) }); if (c) { compInvite(c); save(); return; } }
    if (open >= 3 || MAIN.hour < (C.next || 0)) return;
    const c = COMPS.offer(MAIN, { level: level(), med: false, plants: PLANTS.filter(S => !closed(S)) }); C.next = MAIN.hour + 24 * (18 + Math.floor(Math.random() * 12)); C.invited = true;
    if (c) { compInvite(c); save(); }
  }
  function compJudge(c) {
    const best = compBest(c), r = COMPS.judge(MAIN, c.id, PLANTS, best); if (!r) return;
    const T = r.T, who = T.host, fv = v => COMPS.fmtV(v, T.unit), me = r.table.find(x => x.you);
    const pod = r.table.slice(0, 3).reverse(), ord = ['Third', 'Second', 'First'];
    const beats = [{ scene: { bg: 'hall', chars: [[who, 200, 'smile', { s: .9 }]] }, who, line: `Welcome to the ${COMPS.title(c)}. ${r.table.length} entries this year.` }];
    pod.forEach((x, i) => beats.push({ who, line: `${ord[3 - pod.length + i]} place: ${x.you ? 'you' : x.who}, with ${fv(x.v)}.`, scene: x.you ? { bg: 'hall', chars: [['you', 270, 'smile', { s: .8 }], [who, 120, 'smile', { s: .9 }]] } : undefined, show: { who, kicker: ord[3 - pod.length + i].toUpperCase() + ' PLACE', title: x.you ? `You · ${x.name}` : x.who, rows: [[T.name, fv(x.v), x.you ? 'ok' : '']] } }));
    if (r.place > 3) beats.push({ who, line: `You placed ${r.place} of ${r.table.length}, with ${fv(me.v)}. Not this time.`, show: { who, kicker: 'YOUR ENTRY', title: me.name, rows: [['Score', fv(me.v)], ['Place', `${r.place} of ${r.table.length}`, 'warn'], ['Winner', fv(r.table[0].v)]] } });
    if (!me) beats.push({ who, line: 'No plant from you reached the table. Next time.' });
    COMPS.notes(r).slice(0, 2).forEach(n => beats.push({ who, line: n }));
    if (r.prize) beats.push({ who: 'you', line: r.place === 1 ? 'We won. We actually won.' : 'On the podium. Next time, the top.', scene: { bg: 'hall', chars: [['you', 200, 'smile', { s: .9 }]] }, show: { who, kicker: 'PRIZE', title: money(r.prize), rows: [['Place', ord[3 - r.place]], ['XP', '+' + r.xp], ['Reputation', '+' + (4 - r.place)]] } });
    cut(beats, () => { if (r.xp) gainXP(r.xp); if (r.prize) MAIN.rep = Math.min(100, (MAIN.rep || 0) + (4 - r.place)); SIM.log(MAIN, `${COMPS.title(c)}: ${r.place ? `placed ${r.place} of ${r.table.length}` : 'no entry'}${r.prize ? `, won ${money(r.prize)}` : ''}.`, r.prize ? 'good' : 'info'); if (r.prize) toast(`${ord[3 - r.place]} place · ${money(r.prize)}`, 'good'); save(); view(); });
  }
  function compEnterSheet(id) {
    const c = COMPS.S(MAIN).list.find(x => x.id === id); if (!c) return; const T = COMPS.TYPES[c.type], t = COMPS.TIERS[c.tier];
    openSheet(Object.assign(() => { const left = daysTo(c.judge), pool = PLANTS.filter(S => COMPS.eligible(c, S) && !closed(S)).map(S => ({ S, d: (window.TIMING && TIMING[S.id]) || ORDERS.cropDays(S) })).sort((a, b) => a.d - b.d).slice(0, 40);
      return `<div class="shd"><b>${esc(COMPS.title(c))}</b><small>${T.icon} ${esc(T.name)} · judging in ${left} days · fee ${money(t.fee)}</small></div><p class="sub">${esc(T.tip)}</p><h3>Choose the plant you'll grow for it</h3><div class="list">${pool.map(({ S, d }) => { const ok = d + 7 <= left; return `<button class="lrow" data-comp="enter:${c.id}:${S.id}"><span class="ltx"><b>${esc(S.name)}</b><small>~${d} days to ${S.yield.part === 'fruit' ? 'fruit' : 'harvest'} · ${ok ? 'time to grow it' : 'tight: start now or use one already growing'}</small></span><span class="lrt ${ok ? 'good' : 'warn'}">${ok ? 'fits' : 'tight'}</span><span class="chev">›</span></button>`; }).join('')}</div>`; }, {}));
  }
  function compsView() {
    const C = COMPS.S(MAIN), open = COMPS.open(MAIN), tro = C.trophies;
    const box = c => { const T = COMPS.TYPES[c.type], t = COMPS.TIERS[c.tier], b = compBest(c), sp = c.sp ? SIM.species(c.sp) : null, top = COMPS.rivals(c, PLANTS)[0];
      return `<div class="cpbox" style="--ck:${CINE.CAST[T.host] ? CINE.CAST[T.host].col : '#3ff3ff'}"><small>${esc(t.name.toUpperCase())} · ${daysTo(c.judge)} DAYS TO JUDGING</small><b>${T.icon} ${esc(COMPS.title(c))}</b>
        <span>${esc(T.name)} · needs ${esc(T.need)} · prizes ${t.prize.map(money).join(' / ')}</span>
        ${c.entered ? `<span>Growing: <b>${sp ? esc(sp.name) : 'any eligible plant'}</b>${c.entry ? ` · submitted ${esc(COMPS.fmtV(c.entry.v, T.unit))}` : b ? ` · best now ${esc(COMPS.fmtV(b.v, T.unit))}` : ' · nothing ready yet'}</span><span class="sub">Last year's winner scored about ${esc(COMPS.fmtV(top.v, T.unit))}. Prep: ${esc(T.prep[1].toLowerCase())} (from the plant's Care tab).</span>`
          : `<div class="row"><button class="btn sm pri" data-comp="open:${c.id}">Enter · ${money(t.fee)}</button><button class="btn sm ghost" data-comp="skip:${c.id}">Decline</button></div>`}</div>`; };
    const past = C.list.filter(c => c.done && !c.withdrawn && !c.missed).slice(-6).reverse();
    return `<h3>Shows and competitions${MAIN.devEver ? ' <small class="devun">test save · unofficial</small>' : ''}</h3>${open.length ? open.map(box).join('') : `<p class="sub">${hvs().length < 3 ? `Invites start once people have seen a few of your harvests (${hvs().length}/3).` : 'No invites open right now. New ones arrive every few weeks.'}</p>`}
      ${tro.length ? `<h3>Trophy shelf · ${tro.length}</h3><div class="trl">${tro.map(x => `<span class="tro p${x.place}"><i>${['', '🥇', '🥈', '🥉'][x.place]}</i><b>${esc(x.title)}</b><small>${esc(x.name)} · ${esc(COMPS.fmtV(x.v, x.unit))}</small></span>`).join('')}</div>` : ''}
      ${past.length ? `<h3>Results</h3><div class="list">${past.map(c => `<div class="lrow"><span class="ltx"><b>${esc(COMPS.title(c))}</b><small>${c.place ? `placed ${c.place} of ${(c.table || []).length}` : 'no entry'}${c.prize ? ` · won ${money(c.prize)}` : ''}</small></span></div>`).join('')}</div>` : ''}
      <h3>Classes</h3><div class="list">${Object.entries(COMPS.TYPES).filter(([, T]) => !T.med || cupOK()).map(([, T]) => `<div class="lrow"><span class="lic">${T.icon}</span><span class="ltx"><b>${esc(T.name)}</b><small>${esc(T.tip)}</small></span></div>`).join('')}</div>`;
  }
  function compBlock(p) {
    if (!compOK() || p.health <= 0) return '';
    const S = SIM.species(p.sp), mine = COMPS.open(MAIN).filter(c => c.entered && COMPS.eligible(c, S)); if (!mine.length) return '';
    return mine.map(c => { const T = COMPS.TYPES[c.type], why = COMPS.canSubmit(c, p, S), v = COMPS.score(c, p, S), top = COMPS.rivals(c, PLANTS)[0], pr = p.comp && p.comp.prep, sub = c.entry && c.entry.pid === p.id;
      return `<div class="cpplant"><small>${T.icon} ${esc(COMPS.title(c))} · ${daysTo(c.judge)} days</small><span>${why ? esc(why) : `Score now ${esc(COMPS.fmtV(v, T.unit))} · to beat ≈ ${esc(COMPS.fmtV(top.v, T.unit))}`}</span><div class="row">${pr ? pill('prepped', 'good') : `<button class="btn sm" data-comp="prep:${c.id}:${T.prep[0]}" title="${esc(T.prep[2])}">${esc(T.prep[1])}</button>`}<button class="btn sm pri" data-comp="sub:${c.id}" ${why ? 'disabled' : ''}>${sub ? 'Resubmit' : 'Submit entry'}</button></div></div>`; }).join('');
  }
  function compClick(v) {
    const [a, id, k] = v.split(':'), c = COMPS.S(MAIN).list.find(x => x.id === +id);
    if (a === 'open') { compEnterSheet(+id); return; }
    if (a === 'skip') { COMPS.withdraw(MAIN, +id); toast('Declined.'); }
    if (a === 'enter') { const err = COMPS.enter(MAIN, +id, k); if (err) { toast(err, 'bad'); return; } closeSheet(); const S = SIM.species(k); toast(`Entered. Grow a ${shortName(S).toLowerCase()} and submit it from its Care tab before judging.`, 'good'); SIM.log(MAIN, `Entered the ${COMPS.title(c)} with ${S.name}.`); }
    if (a === 'prep') { const p = sel(); if (!p) return; const T = COMPS.TYPES[c.type], err = COMPS.prep(MAIN, p, SIM.species(p.sp), k, G); if (err) { toast(err, 'bad'); return; } toast(`${T.prep[1]}: done.`, 'good'); SIM.log(G, `${shortName(SIM.species(p.sp))}: ${T.prep[1].toLowerCase()} for the ${COMPS.title(c)}.`); }
    if (a === 'sub') { const p = sel(); if (!p) return; const err = COMPS.submit(MAIN, +id, p, SIM.species(p.sp)); if (err) { toast(err, 'bad'); return; } toast(`Submitted: ${COMPS.fmtV(c.entry.v, COMPS.TYPES[c.type].unit)}. You can resubmit a better plant until judging.`, 'good'); }
    save(); view(); if (sheetFn) renderSheet(true);
  }

  /* ---------- grow nights: friends drop by, everyone shows their plant, you compare (offline, cut scene) ---------- */
  const CIRCLE = { jun: ['tomato', 'basil', 'lettuce', 'strawberry'], priya: ['habanero', 'ghost', 'jalapeno', 'scotch', 'thai'], sam: ['blue_dream', 'gelato', 'auto', 'northern', 'og'], mara: ['vanilla', 'kratom', 'saffron', 'coffee', 'ginseng'], ines: ['lemon', 'mango', 'fig', 'calamansi'], dex: ['gorilla', 'kush', 'haze', 'diesel', 'cookies'] };
  function friendPlant(who, seed, mutate, spId, dOver, trace) {
    const keys = CIRCLE[who] || ['tomato'], k = keys[Math.floor(seed * keys.length) % keys.length];
    const cat = { jun: /^(?!Cannabis)/, priya: /Peppers/, sam: /Cannabis/, dex: /Cannabis/, ines: /Fruit/ }[who], pool = PLANTS.filter(S => S.id.includes(k) && S.lifecycle !== 'micro' && (!cat || cat.test(S.category))); const S = spId ? SIM.species(spId) : pool.length ? pool[Math.floor(seed * 97) % pool.length] : PLANTS[1];
    const W = newRoom(), p = SIM.plant(W, S.id, 'coco', 0); if (!p) return null;
    p.lastFeed = { ec: 1.4, ph: 6, formula: 'grow' }; W.cells.forEach(c => { c.dim = 70; c.height = 150; });
    // friends run a dialled-in room: humidifier, heater and a sensible set point, so their plants show what good care looks like
    W.gear = Object.assign({}, W.gear, { humidifier: true, heater_m: true, controller_pro: true }); const ev = (S.stages && (S.stages.veg || S.stages.seedling)) || {}; W.set = Object.assign({}, W.set, { day: ev.temp ? ev.temp[1] : 25, night: ev.night || 21, rh: ev.rh ? Math.round((ev.rh[0] + ev.rh[1]) / 2) : 62 }); if (ev.temp && ev.temp[1] < 22) W.gear.ac_s = true; W.C = SIM.cap(W);
    const days = dOver || Math.round(Math.min(ORDERS.cropDays(S) * (0.55 + seed * 0.35), 90));
    const g0 = G; G = W;
    try { for (let h = 0; h < days * 24; h++) { if (h % 6 === 0 && p.rz && p.rz.water / p.rz.cap < 0.45) SIM.water(W, p, recipeOf(p)); if (h % 24 === 0) { const r = lightRec(p), c = r.c; if (c) { c.height = r.recHeight; c.dim = r.recDim; c.hours = S.lifecycle === 'shortday' && h >= 24 * 35 ? 12 : r.hours; } } SIM.step(W); if (trace && h % (24 * 15) === 12) trace.push([h / 24 | 0, Math.round(p.height), p.stage, +p.biomass.toFixed(1), Math.round(p.yieldMass), p.health | 0, p.nodes].concat(window.__dbg ? [Object.entries(window.__dbg).filter(q => q[0] !== 'id').map(([q, v]) => q + '=' + (typeof v === 'number' ? +v.toFixed(3) : v)).join(' ')] : [])); } } finally { G = g0; }
    if (mutate) mutate(p, S);
    if (trace) return { who, S, p, days };
    let img = ''; try { if (window.PLANT3D && PLANT3D.ok) { const sc = Math.max(1.2, Math.min(7, 380 / (p.height + 25))); const cv = PLANT3D.sprite(p, S, sc, 1, 360, 420, 16); img = cv.toDataURL('image/png'); } } catch (e) { }
    return { who, S, p, img, days };
  }
  // dev/balance harness: grow one plant with daily good care and report when it is ready (GAME.growTest)
  function growTest(spId, maxDays, o) {
    o = o || {}; const S = SIM.species(spId), W = newRoom(), p = SIM.plant(W, S.id, o.med || 'coco', 0); if (!p || typeof p === 'string') return { err: p };
    if (p.sex) p.sex = 'f'; p.lastFeed = { ec: 1.4, ph: 6, formula: 'grow' };
    W.gear = Object.assign({}, W.gear, { humidifier: true, heater_m: true, controller_pro: true }, o.gear || {}); const ev = (S.stages && (S.stages.veg || S.stages.seedling)) || {}; W.set = Object.assign({}, W.set, { day: ev.temp ? ev.temp[1] : 25, night: ev.night || 21, rh: ev.rh ? Math.round((ev.rh[0] + ev.rh[1]) / 2) : 62 }); if (ev.temp && ev.temp[1] < 22) W.gear.ac_s = true; W.C = SIM.cap(W);
    const r = { id: S.id, lc: S.lifecycle, cat: S.category }, g0 = G, m0 = W.money; G = W;
    try { for (let h = 0; h < maxDays * 24; h++) {
      if (!W.plants.includes(p)) break;
      if (h % 6 === 0 && p.rz && p.rz.water / p.rz.cap < 0.45) SIM.water(W, p, recipeOf(p));
      if (h % 24 === 0) { const L = lightRec(p), c = L.c; if (c) { c.height = L.recHeight; c.dim = L.recDim; c.hours = S.lifecycle === 'shortday' && p.stage === 'veg' && p.ageH >= 24 * (o.veg || 28) ? 12 : L.hours; } }
      if (h % 24 === 10 && p.stage === 'flower' && S.lifecycle === 'fruiting' && p.pollen < 1) SIM.train(W, p, 'pollinate'); // a good grower hand-pollinates
      SIM.step(W); const d = +(h / 24).toFixed(1);
      if (r.sprout == null && p.germ >= 1) r.sprout = d;
      if (r.flower == null && /flower|stretch|bolt/.test(p.stage)) r.flower = d;
      if (h % 6 === 0) { const hi = SIM.harvestInfo(W, p); if (hi.can && r.can == null) r.can = d;
        const ideal = hi.can && (hi.t != null ? hi.t >= 0.95 : hi.ripe != null ? hi.ripe >= 0.95 : hi.size != null ? hi.size >= 1 : S.lifecycle === 'micro' ? p.ageH / 24 >= S.photo.harvestDay : true);
        if (ideal && r.ideal == null) { r.ideal = d; r.g = Math.round(hi.grams); r.gx = hi.grams; r.q = +(hi.q || 0).toFixed(2); r.hp = Math.round(p.health); r.cm = Math.round(p.height); if (!o.full) break; } }
    } } finally { G = g0; }
    r.run = Math.round(m0 - W.money); r.price = S.yield.price; if (r.g != null) r.val = Math.round(r.g * S.yield.price * (0.4 + 0.9 * r.q)); r.seed = S.seedCost || 0;
    r.stage = p.stage; r.hpEnd = Math.round(p.health); r.cmEnd = Math.round(p.height); r.nodes = p.nodes;
    return r;
  }
  // dev/balance harness (v0.77): fill every site of a fresh tent with one crop, give good daily care, sell each harvest
  // at market and replant, for `days`. Reports money in and out (power, feed and seeds included) and harvest XP.
  function econTest(spId, days, o) {
    o = o || {}; const S = SIM.species(spId), W = newRoom(); W.opt.autosell = true; W.gear = Object.assign({}, W.gear, o.good ? { humidifier: true, heater_m: true, controller_pro: true } : {}, o.gear || {});
    if (o.good) { const ev = (S.stages && (S.stages.veg || S.stages.seedling)) || {}; W.set = Object.assign({}, W.set, { day: ev.temp ? ev.temp[1] : 25, night: ev.night || 21, rh: ev.rh ? Math.round((ev.rh[0] + ev.rh[1]) / 2) : 62 }); if (ev.temp && ev.temp[1] < 22) W.gear.ac_s = true; }
    W.C = SIM.cap(W);
    const g0 = G; G = W; const m0 = W.money, r = { id: S.id, harvests: 0, sales: 0, xp: 0, first: null, seeds: 0 }, n = SIM.slots(W);
    const sow = i => { const before = W.money, p = SIM.plant(W, S.id, o.med || 'coco', i, null, null, { fresh: o.fresh }); if (p && typeof p !== 'string') { if (p.sex) p.sex = 'f'; p.lastFeed = { ec: 1.4, ph: 6, formula: 'grow' }; r.seeds += before - W.money; } };
    try {
      for (let i = 0; i < n; i++) sow(i);
      for (let h = 0; h < days * 24; h++) {
        for (const p of W.plants.slice()) {
          if (h % 6 === 0 && p.rz && p.rz.water / p.rz.cap < 0.45) SIM.water(W, p, recipeOf(p));
          if (h % 24 === 0) { const L = lightRec(p), c = L.c; if (c) { c.height = L.recHeight; c.dim = L.recDim; c.hours = S.lifecycle === 'shortday' && p.stage === 'veg' && p.ageH >= 24 * (o.veg || 28) ? 12 : L.hours; } }
          if (h % 24 === 10 && p.stage === 'flower' && S.lifecycle === 'fruiting' && p.pollen < 1) SIM.train(W, p, 'pollinate');
          if (h % 6 === 0) { const hi = SIM.harvestInfo(W, p);
            const ideal = hi.can && (hi.t != null ? hi.t >= 0.95 : hi.ripe != null ? hi.ripe >= 0.95 : hi.size != null ? hi.size >= 1 : S.lifecycle === 'micro' ? p.ageH / 24 >= S.photo.harvestDay : true);
            if (ideal) { const span = (p.ageH - (p.hvAgeH || 0)) / 24, slot = p.slot, x = SIM.harvest(W, p); if (x) { x.days = span; p.hvAgeH = p.ageH; r.harvests++; r.sales += x.value; r.xp += harvestXP(x); if (r.first == null) r.first = +(h / 24).toFixed(1); if (!W.plants.includes(p)) sow(slot); } } }
        }
        SIM.step(W);
      }
    } finally { G = g0; }
    r.net = Math.round(W.money - m0); r.sales = Math.round(r.sales); r.costs = r.sales - r.net; r.perDay = +(r.net / days).toFixed(2); r.seeds = Math.round(r.seeds);
    return r;
  }
  const nm = S => shortName(S);
  /* ---------- friendship: every grow night and visit brings you closer; each new level has a scene and a gift ---------- */
  const FLV = [0, 3, 7, 12], FLN = ['Acquaintance', 'Friend', 'Close friend', 'Best friend'];
  const flv = who => { const n = ((MAIN.friends || {})[who] || 0); let l = 0; FLV.forEach((t, i) => { if (n >= t) l = i; }); return l; };
  // [line when you reach this level, what they give you]; story arcs run across the levels
  const ARC = {
    jun: [null, ['The building wants pots off the balconies. I tidied mine up like you said. They let me keep it.', 'seed'], ['I entered the rooftop garden contest. Your tips are all over my entry.', 'cash'], ['I won the rooftop contest! Half the prize is yours. No arguing.', 'cash']],
    priya: [null, ['I\'m bottling my sauce for the night market. Taste this. Brutal, right?', 'seed'], ['Three stalls want my sauce now. I need a grower I trust for the peppers. You.', 'cash'], ['My sauce has a name now: "Expert Fire". After you. Here\'s your cut.', 'cash']],
    sam: [null, ['Went to your place, came home and fixed my light leak. Buds are tighter already.', 'seed'], ['I got a real tent now. Same brand as yours. Don\'t laugh.', 'cash'], ['First harvest from the new tent. Best I\'ve grown. Half of that is your doing.', 'cash']],
    mara: [null, ['You remind me of me, ten years ago. Less coffee, though.', 'seed'], ['I\'m writing up the old Halcyon methods before Verdant buries them. Help me test them?', 'cash'], ['The notes are done. Your name is on the first page. Partner.', 'cash']],
    ines: [null, ['You never miss a deadline. Do you know how rare that is?', 'seed'], ['A restaurant group asked who supplies my best produce. I said a friend.', 'cash'], ['I\'m opening my own shop. First shelf is for your produce, if you want it.', 'cash']],
    dex: [null, ['Fine. Your last harvest was good. Don\'t let it go to your head.', 'seed'], ['Verdant tried to buy me out too. I told them where to go. You started that.', 'cash'], ['Rivals, sure. But if Verdant comes for you, call me.', 'cash']],
  };
  function befriend(who, n, beats, f) { // adds friendship; when a level is reached, appends the scene and gives the gift
    MAIN.friends = MAIN.friends || {}; const lv0 = flv(who); MAIN.friends[who] = (MAIN.friends[who] || 0) + n; const lv = flv(who);
    if (lv <= lv0 || !ARC[who] || !ARC[who][lv]) return null;
    const [line, kind] = ARC[who][lv], c = CINE.CAST[who];
    beats.push({ who, line, scene: beats.inVisit ? undefined : { bg: 'hangout', chars: [['you', 110, 'smile', { s: .7 }], [who, 285, 'smile', { s: .9 }]] }, show: { who, kicker: 'FRIENDSHIP UP', title: `${c.name} · ${FLN[lv]}`, rows: [['Level', `${lv} of 3`], ['Gift', kind === 'seed' ? `A start of ${f ? nm(f.S) : 'their plant'}` : money(150 * lv)]] } });
    return () => {
      let txt = '';
      if (kind === 'seed' && f && window.NURSERY) { const before = MAIN.money, r = NURSERY.sow(MAIN, f.S.id); if (typeof r === 'string') { MAIN.money += 150; txt = `${c.name} gave you $150 (the nursery tray was full).`; } else { MAIN.money = before; txt = `${c.name} gave you a start of ${f.S.name}. It's in the nursery.`; if (closed(f.S)) STRAINS.give(MAIN, f.S, who); } }
      else { MAIN.money += 150 * lv; txt = `${c.name} gave you ${money(150 * lv)}.`; }
      gainXP(40 * lv); MAIN.log.unshift({ h: MAIN.hour, text: `${c.name} is now your ${FLN[lv].toLowerCase()}. ${txt}`, level: 'good' }); toast(txt, 'good');
    };
  }
  // v1.78: friends hand over seeds you can't buy yet. Shown as a line in the scene, given when it ends
  const GLINE = { jun: 'Wait. I saved you some of these.', priya: 'Take these home. Wear gloves.', sam: 'A mate gave me a few of these. Try them.', mara: 'From my own drawer. Look after them.', ines: 'I found these for you. Not many people have them.', dex: 'Here. Don\'t tell anyone I\'m nice.' };
  function seedGift(who, beats) {
    const S = window.STRAINS && STRAINS.nextGift(MAIN, who, flv(who)); if (!S) return null; const B = STRAINS.brings(S);
    beats.push({ who, line: GLINE[who] || 'These are for you.', scene: beats.inVisit ? undefined : { bg: 'door', seed: 5, chars: [['you', 290, 'smile', { s: .7 }], [who, 130, 'smile', { s: .9 }]] }, show: { who, kicker: 'A GIFT OF SEEDS', title: S.name, rows: [['Yours', S.start && !S.raw ? 'one plant to start' : '3 free seeds, and more in the shop'], [B.tease ? 'Adds' : 'Grows', B.tease || timeToHarvest(S)]] } });
    return () => { STRAINS.gift(MAIN, who, S); openedToast([S], `A gift from ${CINE.CAST[who].name}.`); };
  }
  const hearts = who => { const l = flv(who); return `<span class="fh">${[1, 2, 3].map(i => `<i class="${i <= l ? 'on' : ''}"></i>`).join('')}</span>`; };
  const plantImg = (p, S) => { try { if (window.PLANT3D && PLANT3D.ok) return PLANT3D.sprite(p, S, Math.max(1.2, Math.min(7, 380 / (p.height + 25))), 1, 360, 420, 16).toDataURL('image/png'); } catch (e) { } return ''; };
  function meetup(manual) {
    const own = MAIN.plants.filter(q => q.health > 0); const mine = own.slice().sort((a, b) => (b.yieldMass || 0) - (a.yieldMass || 0) || b.height - a.height)[0];
    const pool = ['jun', 'priya', 'sam', 'mara', 'ines', 'dex'].filter(w => visitUnlocked(w));
    const pick = pool.sort(() => Math.random() - 0.5).slice(0, 3), seed = Math.random();
    MAIN.meetN = (MAIN.meetN || 0) + 1; MAIN.meetH = MAIN.hour;
    toast('Friends are on their way over…');
    setTimeout(() => {
      const F = pick.map((w, i) => friendPlant(w, (seed + i * 0.37) % 1)).filter(Boolean); if (!F.length) return;
      const rows = f => [['Age', `${f.days} days`], ['Height', `${fmt(f.p.height)} cm`], ['Health', `${fmt(f.p.health)}%`, f.p.health > 70 ? 'ok' : 'warn'], ['Stage', stName(f.p)], f.p.ph && f.p.ph.name ? ['Pheno', f.p.ph.name] : ['Grade', gradeOf(Math.min(1, f.p.health / 100))]];
      const says = f => { const h = fmt(f.p.height); return { jun: `Balcony-grown ${nm(f.S)}. ${h} cm and it still fits the railing.`, priya: `Meet my ${nm(f.S)}. Hot enough to strip paint.`, sam: `Weekend project: ${nm(f.S)}. Day ${f.days}, not bad, right?`, mara: `Something rare: ${nm(f.S)}. Took me years to get this right.`, ines: `My one indulgence. A ${nm(f.S)} in a pot by the window.`, dex: `${nm(f.S)}. ${h} cm of pure quality. Beat that.` }[f.who]; };
      const hello = { jun: 'Shoes off, I know. I brought snacks.', priya: 'I brought sauce. You\'re welcome.', sam: 'Is the tent on? I want to see the tent.', mara: 'Nice place. You kept the tent clean. Good.', ines: 'I brought tea. Proper tea.', dex: 'Nice little flat. Cosy. Small.' };
      // the plants stand on the coffee table as real renders
      const myImg = mine ? plantImg(mine, SIM.species(mine.sp)) : '';
      const xs = [120, 195, 270], props = F.map((f, i) => ({ img: f.img, x: xs[i], y: 192, h: 86 })).concat(myImg ? [{ img: myImg, x: 340, y: 196, h: 78 }] : []);
      const crew = F.map((f, i) => [f.who, [70, 200, 330][i], 'smile', { s: .62, dy: 6 }]);
      const beats = [
        { scene: { bg: 'door', seed: 3, chars: [['you', 290, 'neutral', { s: .7 }]] }, line: manual ? 'You invited the crew over. The door buzzes right on time.' : 'Friday night. The door buzzes.', cam: { tent: true, zoom: 1.12, x: 0, y: 2 } },
      ];
      F.forEach((f, i) => beats.push({ scene: { bg: 'door', seed: 3, chars: [['you', 300, 'smile', { s: .66 }], [f.who, 140 - i * 6, 'smile', { s: .86 + i * .02 }]] }, who: f.who, line: hello[f.who] }));
      beats.push({ scene: { bg: 'hangout', chars: crew, props }, line: 'Plants on the table. Phones down.' });
      F.forEach((f, i) => { beats.push({ who: f.who, line: says(f), scene: { bg: 'hangout', chars: [['you', 70, 'smile', { s: .6, dy: 8 }], [f.who, 290, i % 2 ? 'smirk' : 'smile', { s: .9 }]], props, fx_x: 250 }, show: { who: f.who, img: f.img, kicker: `${CINE.CAST[f.who].name.toUpperCase()}'S GROW`, title: f.S.name, rows: rows(f) } }); });
      const gifts = [];
      if (mine) { const S = SIM.species(mine.sp), best = F.slice().sort((a, b) => b.p.height - a.p.height)[0], d = Math.round(mine.height - (best ? best.p.height : 0));
        const judge = F.find(f => f.who === 'mara') || F[0];
        beats.push({ who: 'you', scene: { bg: 'hangout', chars: [['you', 200, 'smile', { s: .88 }]], props }, line: `And here's mine: ${nm(S)}, day ${Math.floor(mine.ageH / 24)}.`, cam: { focus: mine.slot, zoom: 1.2, x: 0, y: -2 },
          show: { who: 'you', img: myImg, kicker: 'YOUR GROW', title: S.name, rows: [['Height', `${fmt(mine.height)} cm`], ...(hard() ? [] : [['Health', `${fmt(mine.health)}%`, mine.health > 70 ? 'ok' : 'warn']]), ['Stage', stName(mine)]],
            vs: best ? { who: best.who, img: best.img, kicker: `${CINE.CAST[best.who].name.toUpperCase()}`, title: best.S.name, rows: [['Height', `${fmt(best.p.height)} cm`], ['Health', `${fmt(best.p.health)}%`, best.p.health > 70 ? 'ok' : 'warn'], ['Stage', stName(best.p)]] } : null } });
        const crit = hard() ? 'You know this plant better than I do. What do the leaves tell you?' : mine.health < 70 ? 'It looks stressed. Check the climate before anything else.' : mine.vpd > 1.5 ? 'The air is too dry for it. Raise the humidity a bit.' : (mine.ppfd || 0) < 250 && mine.lit ? 'It could take more light. Bring the lamp down.' : 'Healthy and even. Keep doing what you are doing.';
        beats.push({ who: judge.who, scene: { bg: 'hangout', chars: [['you', 90, d > 0 ? 'smile' : 'neutral', { s: .66, dy: 6 }], [judge.who, 290, d > 0 ? 'surprised' : 'smirk', { s: .9 }]], props }, line: d > 0 ? `Yours is ${d} cm taller than anything here. Respect.` : `${Math.abs(d)} cm behind ${CINE.CAST[best.who].name}'s, but it's early.`, keepShow: true });
        beats.push({ who: judge.who, line: crit, scene: { bg: 'hangout', chars: [['you', 90, 'neutral', { s: .66, dy: 6 }], [judge.who, 290, 'serious', { s: .9 }]], props } });
      } else beats.push({ who: F[0].who, line: 'Empty tent? Next time, show us something.', scene: { bg: 'hangout', chars: [['you', 90, 'sad', { s: .66, dy: 6 }], [F[0].who, 290, 'smirk', { s: .9 }]], props } });
      F.forEach(f => { const g = befriend(f.who, 1, beats, f); if (g) gifts.push(g); });
      beats.push({ line: 'Good night. Everyone heads home with a few cuttings and new ideas.', scene: { bg: 'city', fx: 'rain', seed: 14 } });
      cut(beats, () => { const xp = 10 + F.length * 5; gainXP(xp); MAIN.rep = Math.min(100, (MAIN.rep || 0) + 1); gifts.forEach(g => g()); MAIN.log.unshift({ h: MAIN.hour, text: `Grow night with ${F.map(f => CINE.CAST[f.who].name).join(', ')}. +${xp} XP.`, level: 'good' }); save(); });
    }, 60);
  }
  /* ---------- friend requests: one favour at a time from a friend; delivering it brings you closer than a visit ---------- */
  const TASTE = { jun: ['basil', 'tomato', 'lettuce', 'strawberry', 'mint'], priya: ['habanero', 'jalapeno', 'thai', 'scotch', 'cayenne'], sam: ['basil', 'tomato', 'jalapeno', 'strawberry'], mara: ['basil', 'saffron', 'coffee', 'vanilla', 'mint'], ines: ['lemon', 'strawberry', 'tomato', 'basil', 'fig'], dex: ['habanero', 'coffee', 'tomato', 'basil'] };
  const ASK = {
    jun: (g, n) => `Could you spare ${g} of your ${n}? My mum's visiting and I promised her something homegrown.`,
    priya: (g, n) => `New sauce batch. I need ${g} of ${n}, and only yours will do.`,
    sam: (g, n) => `Date night. I'm cooking. Can I get ${g} of ${n} off you?`,
    mara: (g, n) => `I'm testing a feed against yours. Send me ${g} of ${n} when you can.`,
    ines: (g, n) => `A chef wants to taste your work. ${g} of ${n}, best you've got.`,
    dex: (g, n) => `Don't make it weird. I need ${g} of ${n}. Mine didn't make it.`,
  };
  const THX = { jun: 'Mum loved it. She wants your number now.', priya: 'The batch is perfect. You\'re in the credits.', sam: 'Dinner was a hit. I owe you one.', mara: 'Yours won. Again. I\'m writing that down.', ines: 'The chef asked for more. Good job.', dex: 'Fine. It was good. Thanks.' };
  function reqSpecies(who) {
    const legal = S => S && !ORDERS.clinicOnly(S) && S.lifecycle !== 'micro';
    const mine = MAIN.plants.concat((MAIN.garden && MAIN.garden.plants) || []).map(p => SIM.species(p.sp)).filter(legal);
    if (mine.length && Math.random() < 0.6) return mine[Math.floor(Math.random() * mine.length)];
    const keys = TASTE[who] || ['basil'], k = keys[Math.floor(Math.random() * keys.length)], pool = PLANTS.filter(S => S.id.includes(k) && legal(S) && !closed(S));
    return pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
  }
  function friendReq(who) {
    ORDERS.state(MAIN); MAIN.seedO = MAIN.seedO || Math.floor(Math.random() * 1e9);
    const S = reqSpecies(who); if (!S) return null;
    const o = ORDERS.makeFavour(MAIN, ++MAIN.ordN, S, CINE.CAST[who].name); o.friend = who; o.kind = 'friend'; o.pay = Math.round(o.pay * 1.5 + 20); o.xp += 15;
    MAIN.freqH = MAIN.hour;
    MAIN.log.unshift({ h: MAIN.hour, text: `${CINE.CAST[who].name} asked for ${o.grams} ${o.unit} of ${S.name} within ${Math.round((o.due - MAIN.hour) / 24)} days. Find it in Market › Orders.`, level: 'info' });
    hcall(who, [ASK[who](`${o.grams} ${o.unit}`, S.name.replace(/\s*\(.*\)$/, '')), 'No rush. Well, a little rush.']);
    save(); return o;
  }
  function reqTick() {
    if (!MAIN.camp || !MAIN.camp.seen || (window.CINE && CINE.busy()) || campBusy || window.__noCel) return;
    if (MAIN.hour % 24 !== 11 || MAIN.hour - (MAIN.freqH || 0) < 24 * 6 || (MAIN.orders || []).some(o => o.friend)) return;
    const who = Object.keys(HOMES).filter(visitUnlocked).sort(() => Math.random() - 0.5)[0]; if (who) friendReq(who);
  }
  function reqDone(o) { // after a friend's favour is delivered: friendship, a thank-you, and the level scene if one is due
    const who = o.friend; if (!who) return; const beats = [{ who, line: THX[who], scene: { bg: 'door', seed: 5, chars: [['you', 290, 'smile', { s: .7 }], [who, 130, 'smile', { s: .9 }]] } }];
    const gift = befriend(who, 2, beats, { S: SIM.species(o.sp) }), sg = seedGift(who, beats);
    if (gift || sg) cut(beats, () => { if (gift) gift(); if (sg) sg(); save(); }); else hcall(who, [THX[who]]);
  }

  /* ---------- calendar events: something new most weeks, each with a small goal and a reward ---------- */
  const EVENTS = {
    market: { name: 'Night market', who: 'priya', icon: '◆', days: 4, goal: 'Deliver 2 orders or favours', need: 2, val: E => ((MAIN.ordDone || 0) + (MAIN.favours || 0)) - E.b, reward: 350, call: ['Night market this weekend! Stalls want fresh stock.', 'Deliver two orders before it ends and they\'ll talk about you all month.'] },
    contest: { name: 'Rooftop garden contest', who: 'jun', icon: '★', days: 7, goal: 'Show a plant at 90% health or more', need: 1, val: () => MAIN.plants.concat((MAIN.garden && MAIN.garden.plants) || []).some(p => p.health >= 90 && p.ageH > 24 * 21) ? 1 : 0, judge: true, reward: 500, call: ['The rooftop contest is on! Judging on Sunday.', 'Healthy beats big. Have something at 90% or better when they come round.'] },
    monsoon: { name: 'Monsoon week', who: 'mara', icon: '☂', days: 7, goal: 'No plant below 75% health all week', need: 1, val: E => E.fail ? 0 : 1, judge: true, watch: E => { if (MAIN.plants.concat((MAIN.garden && MAIN.garden.plants) || []).some(p => p.health > 0 && p.health < 75)) E.fail = 1; }, reward: 400, call: ['Monsoon\'s here. Damp air everywhere, mould loves it.', 'Keep every plant above 75% this week. Airflow, and don\'t overwater.'] },
    harvest: { name: 'Harvest festival', who: 'ines', icon: '✦', days: 5, goal: 'Bring in a harvest', need: 1, val: E => Math.max(0, (MAIN.harvests || []).length - E.b), reward: 300, call: ['The harvest festival starts today. Buyers are in a good mood.', 'Bring in a harvest this week and I\'ll add a bonus.'] },
    swap: { name: 'Seed swap', who: 'sam', icon: '✚', days: 2, goal: 'Free start in your nursery', need: 0, reward: 0, call: ['Seed swap at the community hall. I grabbed you something.', 'It\'s in your nursery. Look after it.'] },
  };
  const EV_ORDER = ['market', 'contest', 'monsoon', 'harvest', 'swap'];
  function evStart(k) {
    const D = EVENTS[k]; if (!D) return;
    const E = MAIN.ev = { k, h0: MAIN.hour, h1: MAIN.hour + D.days * 24, b: 0, done: false };
    E.b = k === 'market' ? (MAIN.ordDone || 0) + (MAIN.favours || 0) : k === 'harvest' ? (MAIN.harvests || []).length : 0;
    MAIN.evN = (MAIN.evN || 0) + 1;
    if (k === 'swap' && window.NURSERY) { const pool = PLANTS.filter(S => !ORDERS.clinicOnly(S) && S.lifecycle !== 'micro' && (S.seedCost || 0) >= 4), S = (window.STRAINS && STRAINS.on(MAIN) && STRAINS.swapPick(MAIN)) || pool[Math.floor(Math.random() * pool.length)]; if (S) { if (closed(S)) STRAINS.give(MAIN, S, 'swap'); const before = MAIN.money, r = NURSERY.sow(MAIN, S.id); MAIN.money = before; if (typeof r !== 'string') { E.gift = S.name; E.done = true; } } }
    MAIN.log.unshift({ h: MAIN.hour, text: `${D.name}: ${D.goal.toLowerCase()}${D.reward ? ` for ${money(D.reward)}` : ''}${E.gift ? ` (${E.gift})` : ''}.`, level: 'info' });
    if (window.CINE && !window.__noCel) CINE.card('THIS WEEK', D.name, D.reward ? `${D.goal} · ${money(D.reward)}` : D.goal, () => hcall(D.who, D.call));
    save();
  }
  function evEnd(win) {
    const E = MAIN.ev, D = EVENTS[E.k]; E.done = true; E.won = win;
    if (win && D.reward) { MAIN.money += D.reward; MAIN.earned = (MAIN.earned || 0); gainXP(60); MAIN.rep = Math.min(100, (MAIN.rep || 0) + 2); toast(`${D.name}: you did it · ${money(D.reward)} · +2 rep`, 'good'); }
    else if (D.reward) toast(`${D.name} is over. Next time.`);
    MAIN.log.unshift({ h: MAIN.hour, text: `${D.name} ended. ${win ? `Won ${money(D.reward)}.` : 'Goal missed.'}`, level: win ? 'good' : 'info' });
    MAIN.evNext = MAIN.hour + 24 * (5 + Math.floor(Math.random() * 4)); save();
  }
  function evTick() {
    if (!MAIN.camp || !MAIN.camp.seen || (window.CINE && CINE.busy()) || campBusy || window.__noCel || !(MAIN.opt || {}).welcomed) return;
    const E = MAIN.ev;
    if (E && !E.done) { const D = EVENTS[E.k]; if (D.watch) D.watch(E); const v = D.val ? D.val(E) : 0;
      if (!D.judge && v >= D.need) { evEnd(true); return; }
      if (MAIN.hour >= E.h1) evEnd(v >= D.need); return; }
    if (MAIN.hour % 24 !== 9 || MAIN.hour < (MAIN.evNext || 24 * 10)) return;
    evStart(EV_ORDER[(MAIN.evN || 0) % EV_ORDER.length]);
  }
  function evInfo() { const E = MAIN.ev; if (!E || E.done) return null; const D = EVENTS[E.k], v = D.val ? Math.min(D.need, D.val(E)) : 0; return { D, E, v, left: Math.max(0, Math.ceil((E.h1 - MAIN.hour) / 24)) }; }

  function meetTick() {
    if (!MAIN.camp || !MAIN.camp.seen || (window.CINE && CINE.busy()) || campBusy || window.__noCel) return;
    if (MAIN.hour % 24 !== 19 || MAIN.hour - (MAIN.meetH || 0) < 24 * 12 || !MAIN.plants.length) return;
    MAIN.meetH = MAIN.hour; meetup(false);
  }

  /* ---------- visits: go to a friend's place and see their grow room in 3D ---------- */
  let visitOn = false; // the tent stops rendering while a friend's room is on screen
  const HOMES = { jun: ['balcony', 'Jun\'s balcony'], priya: ['shelf', 'Priya\'s chili room'], sam: ['closet', 'Sam\'s closet tent'], mara: ['facility', 'Mara\'s research room'], ines: ['window', 'Ines\'s apartment'], dex: ['warehouse', 'Dex\'s warehouse'] };
  const VLINES = {
    jun: ['Welcome to the jungle. Well, the balcony.', 'Fourteen floors up. Wind is the enemy, so everything is staked.', 'Afternoon sun hits hard up here. I water at dawn, never at noon.'],
    priya: ['Mind the smell. Sauce on the stove all morning.', 'Three shelves, nine plants, one very patient landlord.', 'A little dry stress near the end and the heat goes up. A little.'],
    sam: ['Don\'t look at the bed. Look at the tent.', 'A small tent and one good board. All the space I have.', 'Keep the door zipped. Light leaks at night wreck a flowering plant.'],
    mara: ['Coat on. Clean room rules, even for you.', 'Rolling benches, one climate, every plant logged. Old Halcyon habits.', 'Consistency beats gear. Same time, same feed, same notes.'],
    ines: ['Come in. Tea is ready. The tree is the real guest.', 'South window, sheer curtains. They stop the leaves scorching in summer.', 'Turn the pot a quarter every week, or it all leans to the glass.'],
    dex: ['Look who came to learn something.', 'Unit seven. Rows of lights, one climate computer, zero excuses.', 'Scale is everything. Your tent is a hobby. This is a business.'],
  };
  const visitUnlocked = who => campF().sam === 'cut' && who === 'sam' ? false : MAIN.camp && MAIN.camp.lock && !MAIN.camp.done ? MAIN.camp.ch > SAGA.MET[who] || (MAIN.camp.ch === SAGA.MET[who] && MAIN.camp.seen) : who === 'dex' ? !!(MAIN.camp && (MAIN.camp.act >= 2 || MAIN.camp.done)) : who === 'ines' ? !!(MAIN.camp && (MAIN.camp.act >= 1 || MAIN.camp.done)) : true;
  const visitWait = () => Math.max(0, Math.ceil((24 * 2 - (MAIN.hour - (MAIN.visH == null ? -999 : MAIN.visH))) / 24));
  // plays cut scenes inside the friend's 3D room; onEnd(res, more) can call more(beats, cb) to keep going in the same room
  function visitCut(who, f, beats, onEnd) {
    const shotCam = b => b.cam && b.cam.shot ? Object.assign({}, b, { cam: { tent: true, zoom: 1.1, x: 0, y: 1 } }) : b;
    const flat = (bs, cb) => cut(bs.map(shotCam), res => { if (cb) cb(res, flat); });
    if (!window.CINE || window.__noCel) { if (onEnd) onEnd({}, (b2, cb2) => { if (cb2) cb2({}, () => { }); }); return; }
    if (!(window.PLANT3D && PLANT3D.visitOpen)) { flat(beats, onEnd); return; }
    let ov = $('#visit');
    if (!ov) { ov = document.createElement('div'); ov.id = 'visit'; ov.hidden = true; ov.innerHTML = '<div class="vgl"></div><div class="vtag"></div><i class="vscan"></i>'; document.body.appendChild(ov); }
    const sp = speed, dr = drawer; speed = 0; markSpeed(); setDrawer(false); closeSheet();
    let r = null; try { r = PLANT3D.visitOpen(ov.querySelector('.vgl'), { kind: HOMES[who][0], plants: [f] }); } catch (e) { console.error(e); r = null; }
    if (!r) { speed = sp; markSpeed(); if (dr) setDrawer(true); flat(beats, onEnd); return; }
    ov.style.setProperty('--ck', CINE.CAST[who].col);
    ov.querySelector('.vtag').innerHTML = `<small>LOCATION</small><b>${esc(HOMES[who][1])}</b><em>${esc(r.label)}</em>`;
    ov.hidden = false; visitOn = true; requestAnimationFrame(() => ov.classList.add('on'));
    const cam = o => { if (o && o.shot) PLANT3D.visitShot(o.shot); };
    const close = () => { visitOn = false; ov.classList.remove('on'); setTimeout(() => { if (!ov.classList.contains('on')) { ov.hidden = true; PLANT3D.visitClose(); } }, 600); speed = sp; markSpeed(); if (dr) setDrawer(true); };
    const play = (bs, cb) => CINE.play(bs, { cam, onEnd: res => { let kept = false; const more = (b2, cb2) => { kept = true; play(b2, cb2); }; try { if (cb) cb(res, more); } finally { if (!kept) close(); } } });
    play(beats, onEnd);
  }
  function visitSheet() {
    openSheet(Object.assign(() => { const w = visitWait();
      return `<div class="shd"><b>Visit a friend</b><small>${w ? `next visit in ${w} d` : 'see how they grow'}</small></div><div class="list">${Object.keys(HOMES).map(k => { const c = CINE.CAST[k], ok = visitUnlocked(k);
        return `<button class="lrow vrow" style="--ck:${c.col}" data-visit="${k}" ${!ok || w ? 'disabled' : ''}><span class="vpt">${CINE.portrait(k)}</span><span class="ltx"><b>${esc(HOMES[k][1])}${hearts(k)}</b><small>${ok ? esc(c.role) : 'You haven\'t met properly yet'}</small></span></button>`; }).join('')}</div><p class="sub">Give good advice for reputation and XP.</p>`; }, { live: true }));
  }
  function friendVisit(who) {
    MAIN.visH = MAIN.hour; MAIN.visN = (MAIN.visN || 0) + 1; MAIN.visBy = MAIN.visBy || {}; MAIN.visBy[who] = (MAIN.visBy[who] || 0) + 1;
    toast(`Heading to ${HOMES[who][1]}…`);
    setTimeout(() => {
      const f = friendPlant(who, Math.random()); if (!f) return;
      const n = CINE.CAST[who].name, L = VLINES[who], p = f.p;
      // a readable puzzle: the readings tell you what the plant needs
      const env = SIM.stageEnv(p), lo = env.ppfd[0], iss = ['good', 'good', 'dry', 'light', 'stress'][Math.floor(Math.random() * 5)];
      p.lit = true; p.ppfd = Math.round((env.ppfd[0] + env.ppfd[1]) / 2); p.vpd = 0.9 + Math.random() * 0.4; p.health = Math.max(p.health, 88);
      if (iss === 'dry') p.vpd = 1.7 + Math.random() * 0.3; else if (iss === 'light') p.ppfd = Math.round(lo * (0.45 + Math.random() * 0.2)); else if (iss === 'stress') p.health = 58 + Math.random() * 9;
      const rows = [['Stage', `${stName(p)} · day ${f.days}`], ['Health', `${fmt(p.health)}%`, p.health > 70 ? 'ok' : 'warn'], ['VPD', `${fmt(p.vpd, 2)} kPa`, p.vpd > 1.5 ? 'warn' : 'ok'], ['Light', `${p.ppfd} µmol · wants ${lo}+`, p.ppfd < lo ? 'warn' : 'ok']];
      if (p.ph && p.ph.name && !/true to type|typical/i.test(p.ph.name)) rows.push(['Pheno', p.ph.name]);
      const need = p.health < 70 ? 'stress' : p.vpd > 1.5 ? 'dry' : p.ppfd < lo ? 'light' : 'good';
      const ADV = { stress: ['Check the climate', 'You\'re right. The room swings too much at night.'], dry: ['Raise the humidity', 'I did wonder why the tips were crisping.'], light: ['It needs more light', 'Lamp down a notch, then. Good eye.'], good: ['Change nothing', 'That\'s what I hoped you\'d say.'] };
      const look = p.ph && p.ph.name && !/true to type|typical/i.test(p.ph.name) ? `Look at this one. ${p.ph.name}. Lean in, smell it.` : `Look close. ${stName(p)}, and it's still filling out.`;
      const lvl = flv(who), arcNow = ARC[who] && ARC[who][lvl];
      const beats = [
        { line: `${HOMES[who][1]}.`, cam: { shot: 'wide' } },
        { who, line: lvl && arcNow ? (lvl >= 3 ? 'My favourite person. Come in, come in.' : L[0]) : L[0] },
        { who, line: L[1], cam: { shot: 'low' } },
        { who, line: `This is my ${nm(f.S)}. Day ${f.days}.`, cam: { shot: 'plant' }, show: { who, kicker: `${n.toUpperCase()}'S GROW`, title: f.S.name, rows } },
        { who, line: look, cam: { shot: 'close' }, keepShow: true },
        { who, line: 'So, expert. What would you change?', keepShow: true, choice: Object.keys(ADV).map(k => [ADV[k][0], k]) },
      ];
      visitCut(who, f, beats, (r, more) => { const ok = r && r.choice === need;
        const tail = [{ who, line: ok ? ADV[need][1] : `Hm. I think it needs this: ${ADV[need][0].toLowerCase()}.`, cam: { shot: 'plant' } }, { who, line: L[2], cam: { shot: 'out' } }]; tail.inVisit = true;
        const gift = befriend(who, ok ? 2 : 1, tail, f), sg = seedGift(who, tail); tail.push({ line: 'You head home with new ideas.' });
        more(tail, () => { if (gift) gift(); if (sg) sg();
          const xp = ok ? 50 : 20; gainXP(xp); MAIN.rep = Math.min(100, (MAIN.rep || 0) + (ok ? 2 : 0));
          toast(ok ? `Good advice · +2 rep · +${xp} XP` : `+${xp} XP for the visit`, ok ? 'good' : '');
          MAIN.log.unshift({ h: MAIN.hour, text: `Visited ${n}'s grow (${nm(f.S)}). ${ok ? 'Your advice landed.' : 'You missed what it needed.'}`, level: ok ? 'good' : 'info' }); save(); });
      });
    }, 60);
  }

  /* ---------- expert calls: people bring sick plants to diagnose and finished product to grade ---------- */
  const PROBS = {
    n: ['Nitrogen deficiency', (p) => { p.st.n = 0.42; }, 'Lower leaves yellow first. Feed a grow formula with more nitrogen.'],
    k: ['Potassium deficiency', (p) => { p.st.k = 0.42; }, 'Burnt, curling leaf edges. Raise potassium in the feed.'],
    ca: ['Calcium deficiency', (p) => { p.st.ca = 0.42; }, 'Rusty spots on new growth. Add Cal-Mag and check pH.'],
    light: ['Light burn', (p, S) => { const e = SIM.stageEnv(p); p.lit = true; p.ppfd = e.ppfd[2] * 1.6; p.dist = 7; }, 'Bleached tops right under the lamp. Raise or dim the light.'],
    wilt: ['Underwatering', (p) => { if (p.rz) p.rz.water = p.rz.cap * 0.04; p.stress.drought = 0.9; }, 'Limp, droopy leaves and a light pot. Water deeply, then keep a rhythm.'],
    over: ['Overwatering', (p) => { p.wetH = 96; p.stress.overwater = 0.8; }, 'Swollen, droopy leaves in a heavy pot. Let it dry out between waterings.'],
    pm: ['Powdery mildew', (p) => { p.pm = 1.7; }, 'White powder on leaves. More airflow, lower humidity, remove bad leaves.'],
    heat: ['Heat stress', (p, S) => { const e = SIM.stageEnv(p); p.leafT = e.temp[2] + 6; }, 'Leaves taco and point up. Cool the room or raise the lamp.'],
  };
  const expertOn = () => (MAIN.rep || 0) >= 30 || (MAIN.camp && (MAIN.camp.act >= 1 || MAIN.camp.done));
  const consultWho = () => { const l = ['jun', 'priya', 'sam', 'ines'].filter(visitUnlocked); return l[Math.floor(Math.random() * l.length)] || 'jun'; };
  function consult(manual) {
    const who = consultWho(), seed = Math.random(), kind = Math.random() < 0.6 ? 'diag' : 'grade';
    MAIN.conH = MAIN.hour; toast(kind === 'diag' ? `${CINE.CAST[who].name} is bringing a plant over…` : `${CINE.CAST[who].name} wants your opinion on a harvest…`);
    setTimeout(() => {
      const nmw = CINE.CAST[who].name, fee = 40 + Math.round((MAIN.rep || 0) * 1.5);
      if (kind === 'diag') {
        const keys = Object.keys(PROBS), key = keys[Math.floor(Math.random() * keys.length)], P = PROBS[key];
        const f = friendPlant(who, seed, (p, S) => P[1](p, S)); if (!f) return;
        const opts = [key].concat(keys.filter(k => k !== key).sort(() => Math.random() - 0.5).slice(0, 3)).sort(() => Math.random() - 0.5);
        const rows = [['Plant', nm(f.S)], ['Age', `${f.days} days`], ['Height', `${fmt(f.p.height)} cm`], ['Owner says', { n: 'Old leaves going pale', k: 'Edges look crispy', ca: 'Odd spots on new leaves', light: 'Top looks bleached', wilt: 'Everything is drooping', over: 'Droopy but the soil is wet', pm: 'Some kind of white dust', heat: 'Leaves folding upward' }[key]]];
        const intro = [{ line: manual ? `You head over to ${HOMES[who][1]}.` : `${nmw} asked you to come and look. ${HOMES[who][1]}.`, cam: { shot: 'wide' } },
          { who, line: 'Something\'s wrong with it and I can\'t work out what.', cam: { shot: 'plant' }, show: { who, kicker: 'CONSULT · DIAGNOSE', title: f.S.name, rows } },
          { who: 'you', line: 'Let me take a look. It\'s…', cam: { shot: 'close' }, keepShow: true, choice: opts.map(k => [PROBS[k][0], k]) }];
        visitCut(who, f, intro, (r, more) => { const ok = r && r.choice === key;
          const out = [{ who, line: ok ? `${PROBS[key][0]}? That makes sense. Thank you!` : `Hm. Mara said it was ${PROBS[key][0].toLowerCase()}.`, cam: { shot: 'plant' }, show: { who, kicker: ok ? 'DIAGNOSIS CORRECT' : 'MISSED IT', title: PROBS[key][0], rows: [['Fix', PROBS[key][2]]] } }, { who: 'you', line: PROBS[key][2], cam: { shot: 'out' }, keepShow: true }];
          more(out, () => { if (ok) { MAIN.money += fee; MAIN.earned = (MAIN.earned || 0); MAIN.rep = Math.min(100, (MAIN.rep || 0) + 2); gainXP(40); MAIN.consultOK = (MAIN.consultOK || 0) + 1; toast(`Consult fee ${money(fee)} · +2 rep · +40 XP`, 'good'); } else { gainXP(10); toast('Close one. +10 XP for the lesson.'); }
            MAIN.log.unshift({ h: MAIN.hour, text: `Consult for ${nmw}: ${PROBS[key][0]}${ok ? ' (you got it)' : ' (missed)'}.`, level: ok ? 'good' : 'info' }); save(); }); });
      } else {
        const f = friendPlant(who === 'sam' ? 'sam' : who, seed); if (!f) return;
        const q = 0.4 + Math.random() * 0.58, g = gradeOf(q), canna = /cannabis|hemp/i.test(f.S.category + f.S.id);
        const lv = (a, b, c, d) => q > 0.9 ? a : q > 0.8 ? b : q > 0.65 ? c : d;
        const rows = canna ? [['Moisture', lv('11.8% · snaps clean', '12.5% · good', '14% · a bit soft', '17% · damp')], ['Trichomes', lv('cloudy, 15% amber', 'mostly cloudy', 'mixed clear', 'mostly clear')], ['Aroma', lv('loud, complex', 'strong', 'mild', 'grassy')], ['Density', lv('dense, sticky', 'firm', 'a little airy', 'airy, larfy')]]
          : [['Firmness', lv('crisp, perfect', 'firm', 'slightly soft', 'soft, bruised')], ['Colour', lv('deep, even', 'good, even', 'patchy', 'dull')], ['Blemishes', lv('none', 'one or two', 'several', 'many')], ['Aroma', lv('intense', 'fresh', 'faint', 'off')]];
        const intro = [{ line: `${HOMES[who][1]}. ${nmw} has a jar from the last harvest of this plant.`, cam: { shot: 'wide' } },
          { who, line: `Be honest. What grade would you give my ${nm(f.S)}?`, cam: { shot: 'plant' }, show: { who, kicker: 'CONSULT · GRADE THE PRODUCT', title: f.S.name, rows } },
          { who: 'you', line: 'I\'d grade it…', cam: { shot: 'close' }, keepShow: true, choice: ['A+', 'A', 'B', 'C'].map(x => [x, x]) }];
        visitCut(who, f, intro, (r, more) => { const pick = r && r.choice, ok = pick === g || (g === 'D' && pick === 'C'), near = !ok && Math.abs(['A+', 'A', 'B', 'C'].indexOf(pick) - ['A+', 'A', 'B', 'C', 'C'].indexOf(g === 'D' ? 'C' : g)) === 1;
          more([{ who, line: ok ? 'Spot on. The buyer said the same.' : near ? `Close. The lab graded it ${g}.` : `Really? The lab graded it ${g}.`, cam: { shot: 'out' }, show: { who, kicker: 'LAB RESULT', title: `Grade ${g}`, rows } }], () => {
            const pay = ok ? fee : near ? Math.round(fee / 3) : 0; if (pay) MAIN.money += pay; MAIN.rep = Math.min(100, (MAIN.rep || 0) + (ok ? 2 : 0)); gainXP(ok ? 40 : near ? 20 : 8); toast(ok ? `Spot on · ${money(pay)} · +2 rep` : near ? `Close · ${money(pay)}` : 'Missed it this time.', ok ? 'good' : '');
            MAIN.log.unshift({ h: MAIN.hour, text: `Graded ${nmw}'s ${nm(f.S)}: you said ${pick}, lab said ${g}.`, level: ok ? 'good' : 'info' }); save(); }); });
      }
    }, 60);
  }
  function consultTick() {
    if (!expertOn() || !MAIN.camp || !MAIN.camp.seen || (window.CINE && CINE.busy()) || campBusy || window.__noCel) return;
    if (MAIN.hour % 24 !== 14 || MAIN.hour - (MAIN.conH || 0) < 24 * 8) return;
    MAIN.conH = MAIN.hour; const who = consultWho();
    hcall(who, ['Hey, got a minute? I need an expert eye.', 'Can you come over? I\'ll send the address.'], () => consult(false));
  }
  function renderCoach(force) {
    const el = $('#coach'), st = storyStep();
    document.querySelectorAll('.coach-hl').forEach(e => e.classList.remove('coach-hl'));
    if (!st) { if (!el.hidden) el.hidden = true; return; }
    const s = story(), key = (st.aside ? 'a:' : s.step + ':') + st.say, html = `<div class="cav">${window.CINE ? CINE.portrait('mara') : 'M'}</div><div class="ctx"><div class="chd"><b>Mara</b><small>Head grower · step ${s.step + 1} of ${STEPS.length}</small></div><p>${esc(st.say)}</p><div class="cact">${st.next ? `<button class="btn pri sm" data-coach="next">${esc(st.next)}</button>` : st.show ? `<button class="btn sm" data-coach="show">Show me</button>` : ''}${st.end ? '' : '<button class="clink" data-coach="skip">Skip tutorial</button>'}</div></div>`;
    // the portrait gets fresh SVG ids on every call, so compare a key instead: re-rendering each tick swallowed taps and reset "Tap again to skip"
    if (force || key !== coachHtml) { coachHtml = key; el.innerHTML = html; }
    { const ie = $("#inspect"); el.hidden = !!(ie && !ie.hidden); } // out of the way while the close-up is open
    if (st.hl) { document.querySelectorAll(st.hl).forEach(e => e.classList.add('coach-hl')); try { qaSync(); } catch (e) { } } // the deck bar mirrors a highlighted section button
    // phone: the coach sits at the bottom, but moves to the top when it would cover the thing it points at
    let top = false;
    if (phoneLay() && drawer && st.hl) { const h = coachTarget(st);
      if (h) { const dock = $('#tabs').getBoundingClientRect().top || innerHeight - 66, y0 = dock - el.offsetHeight - 14; top = h.bottom > y0 && h.top < dock; } }
    el.classList.toggle('coach-top', top);
  }
  function storyTick() {
    const st = storyStep(); if (!st) { if (!$('#coach').hidden) renderCoach(); return; }
    let ok = false; try { ok = !st.aside && !st.next && st.done && st.done(); } catch (e) { }
    if (ok) storyAdvance(); else renderCoach();
  }

  /* ---------- events ---------- */
  document.querySelectorAll('#tabs button').forEach(b => { b.innerHTML = ic({ home: 'home', plant: 'sprout', room: 'thermo', shop: 'box', notes: 'book', proc: 'coin', garden: 'leaf', nurs: 'tray' }[b.dataset.t] || 'info') + `<span>${b.textContent}</span>`; });
  $('#obj').addEventListener('click', e => { e.stopPropagation(); campSheet(); });
  $('#tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const t = b.dataset.t; if (t === 'home') { setHome(!homeOn); return; } if (homeOn) setHome(false); if (drawer && dockOf() === t) { setDrawer(false); return; } const prevTab = tab, wasOpen = drawer;
    if (tab === 'plant' || tab === 'room') { if (world === 'garden') gardenSub = tab === 'room' ? 'plant' : tab; else tentSub = tab; } else if (tab === 'garden') gardenSub = 'garden';
    if (t === 'shop') { openShop(hereNow(prevTab)); return; }
    tab = t; drawer = true; $('#view').scrollTop = 0; plantingSlot = null; // v1.09: opening an area shows its plants, not a half-made planting choice
    if (t === 'proc') { place = 'lab'; if (prevTab !== 'proc' || !wasOpen) procTab = 'home'; } // v0.99: the dock opens the Market on its front page
    if (t === 'plant') { world = 'room'; place = 'grow'; tab = tentSub === 'room' ? 'room' : 'plant'; }
    if (t === 'garden') { world = 'garden'; place = 'garden'; tab = gardenSub === 'plant' && GW().plants.length ? 'plant' : 'garden'; }
    if (t === 'nurs' && place === 'lab') place = world === 'garden' ? 'garden' : 'grow';
    syncWorld(); view(); });
  $('#strip').addEventListener('click', onClick);
  $('#labtags').addEventListener('click', onClick);
  $('#areaal').addEventListener('click', onClick);
  $('#coach').addEventListener('click', e => { const b = e.target.closest('[data-coach]'); if (!b) return; const st = storyStep(), k = b.dataset.coach;
    if (k === 'next') { if (st && st.end) storyEnd(); else storyAdvance(); }
    if (k === 'show' && st && st.show) coachShow(st);
    if (k === 'skip') { if (b.dataset.confirm) storyEnd(); else { b.dataset.confirm = 1; b.textContent = 'Tap again to skip'; } } });
  $('#lvl').addEventListener('click', onClick); $('#daychip').addEventListener('click', onClick);
  /* ---------- photo mode: hide the interface, pick a look, save or share a picture of the grow ---------- */
  const PF = ['', 'warm', 'cool', 'vivid', 'noir'], PFN = { '': 'Natural', warm: 'Warm', cool: 'Cool', vivid: 'Vivid', noir: 'Noir' }, PFC = { '': 'none', warm: 'sepia(.25) saturate(1.25) contrast(1.05)', cool: 'hue-rotate(-12deg) saturate(1.1) brightness(1.04)', vivid: 'saturate(1.6) contrast(1.1)', noir: 'grayscale(1) contrast(1.25)' };
  let photo = null;
  function photoOpen() {
    if (photo || (window.CINE && CINE.busy())) return; closeSheet(); setDrawer(false);
    photo = { sp: speed, f: '', stamp: true }; speed = 0; markSpeed();
    photoLogo();
    let el = $('#photomode'); if (!el) { el = document.createElement('div'); el.id = 'photomode'; document.body.appendChild(el); el.addEventListener('click', photoClick); }
    photoDraw(); el.hidden = false; document.body.classList.add('photo-on'); snd('open');
  }
  function photoDraw() {
    const el = $('#photomode'); if (!el || !photo) return;
    el.innerHTML = `<div class="pflash"></div><div class="phint">Swipe to change plant · drag to pan</div><button class="pclose" data-pm="close">Done ✕</button>
      <div class="pbar"><button data-pm="view">${place === 'grow' && cam === 'pot' ? 'Close-up' : 'Wide'}</button><button data-pm="filter" class="${photo.f ? 'on' : ''}">${PFN[photo.f]}</button><button class="pshut" data-pm="shoot" aria-label="Take photo"></button><button data-pm="stamp" class="${photo.stamp ? 'on' : ''}">Label</button></div>`;
    $('#scene').className = photo.f ? 'f-' + photo.f : '';
  }
  function photoClose() { if (!photo) return; speed = photo.sp; markSpeed(); photo = null; const el = $('#photomode'); if (el) el.hidden = true; document.body.classList.remove('photo-on'); $('#scene').className = ''; }
  /* the logo mark stamped on photos: loaded once, used when ready */
  let photoLogoImg = null;
  function photoLogo() {
    if (!photoLogoImg) { photoLogoImg = new Image(); photoLogoImg.onerror = () => { if (!/png$/.test(photoLogoImg.src)) photoLogoImg.src = 'icons/herbalist-logo-v168.png'; }; photoLogoImg.src = 'icons/herbalist-logo-v168.webp'; }
    return photoLogoImg.complete && photoLogoImg.naturalWidth ? photoLogoImg : null;
  }
  /* ---------- v1.73 share your grow (js/reel.js): what the film may say about a plant. Only traits Inspect already shows, in a few words each ---------- */
  function reelFacts(p, W) {
    const g0 = G, S = SIM.species(p.sp), o = { name: pName(p, S), kick: S.traits && S.traits.type && S.category === 'Cannabis' ? S.traits.type : S.category === 'Medicinal & ethnobotanical' ? 'Medicinal' : S.category || '', cross: '', pheno: '', tier: '', rare: '', nose: [], traits: [], calls: [] };
    const cut = (t, n) => { t = String(t).replace(/\s*\([^)]*\)/g, '').split(/[,:;·]| with | turning /)[0].replace(/^about /, '').trim(); if (t.length > n) t = t.slice(0, n).replace(/\s+\S*$/, ''); return t.charAt(0).toUpperCase() + t.slice(1); };
    try {
      G = W || G; const X = p.ph && p.ph.cross; if (X && X.mom && X.dad) { const nm = q => String(q.name || q.strain || q); o.cross = `${nm(X.mom)} × ${nm(X.dad)}`; o.kick = X.gen ? `Own cross · F${X.gen}` : 'Own cross'; }
      const I = phInfo(p); if (I) {
        const [cls, tier] = phTier(I), has = k => { const x = (I.shown || []).find(q => q.key === 'tr:' + k); return x && x.txt; }; o.pheno = /^(Pheno #|True to type)/.test(I.c.name) ? '' : I.c.name.replace(/\s*\([^)]*\)/g, ''); o.tier = tier.replace('★ ', '').replace(/\s*\([^)]*\)/g, ''); o.rare = cls === 'rare' ? I.rare[0].title : '';
        const Lo = loudNow(p, S), A = PHENO.airNotes(p, S), sc = scentNow(p, S); if (sc && A) o.nose = A.words.slice(0, 3);
        const C = [], T = (k, t, i, v) => { const x = has(k); if (x && x !== 'mixed sizes') C.push({ t, x: cut(x, 30), i, v }); };
        if (o.rare) C.push({ t: 'Rare find', x: cut(I.rare[0].txt, 30), i: 'star', v: 1, gold: 1 });
        if (o.nose.length) { const n = o.nose.slice(0, 2).join(', '); C.push({ t: Lo ? `${Lo.word} nose` : 'Nose', x: n.charAt(0).toUpperCase() + n.slice(1), i: 'nose', v: Lo ? (Lo.lv + 1) / 5 : 0.5 }); }
        T('heat', 'Heat', 'heat', 0.8); T('bud colour', 'Colour', 'drop', 0.7); T('ripe colour', 'Ripe colour', 'drop', 0.8); T('frost', 'Frost', 'frost', p.ph.form && p.ph.form.bud ? Math.min(1, 0.2 + p.ph.form.bud.frost * 0.45) : 0.6); T('pistil colour', 'Hairs', 'look', 0.6); T('flavour', 'Flavour', 'nose', 0.6); T('bud structure', 'Build', 'shape', 0.7); T('pod shape', 'Shape', 'shape', 0.7); T('leaf veins', 'Veins', 'look', 0.5); T('fruit shape', 'Fruit', 'shape', 0.6); T('leaf form', 'Leaf', 'look', 0.6); T('growth habit', 'Habit', 'shape', 0.5);
        for (const m of I.muts.slice(0, 1)) C.splice(Math.min(C.length, o.rare ? 1 : 2), 0, { t: 'Mutation', x: cut(m.title, 30), i: 'star', v: 1, gold: 1 }); o.calls = C.slice(0, 4); o.traits = C.slice(1, 6).map(c => ({ t: c.t, x: c.x }));
      }
    } catch (e) { console.warn('Film facts', e); } finally { G = g0; } return o;
  }
  let reelHold = null; // while the studio is open the grow waits and the game is quiet
  const REELAPI = {
    facts: reelFacts, name: p => pName(p, SIM.species(p.sp)), toast: (t, k) => toast(t, k), snd: k => { if (window.SFX && k === 'tap') SFX.play('tick'); },
    hold: on => { if (on && !reelHold) { reelHold = { sp: speed, vol: window.SFX ? SFX.opt.vol : 0 }; speed = 0; markSpeed(); if (window.SFX) SFX.set({ vol: 0 }); } else if (!on && reelHold) { speed = reelHold.sp; if (window.SFX) SFX.set({ vol: reelHold.vol }); reelHold = null; markSpeed(); looksApply(); } },
    back: id => { const p = G.plants.find(x => x.id === id) || (MAIN.nursery && nStart(id)); if (p) openInspect(p); },
  };
  function reelOpen(id, fmt) { if (!window.REEL) return; closeSheet(); if (photo) photoClose(); if (insp) closeInspect(); setHome(false); snd('open'); REEL.open(id, fmt); }
  function photoShoot() {
    const src = $('#scene'); if (!src) return; const W = src.width, H = src.height;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
    g.filter = PFC[photo.f] || 'none'; g.drawImage(src, 0, 0); g.filter = 'none';
    if (photo.stamp) {
      const k = Math.max(W, H) / 800, p = place === 'grow' ? sel() : null, S = p ? SIM.species(p.sp) : null;
      const t1 = 'I SAID I\'M A HERBALIST', t2 = S ? `${S.name}${p.ph && p.ph.name && !/^Pheno #/.test(p.ph.name) ? ' · ' + p.ph.name : ''}` : ({ garden: 'Garden', lab: 'Kitchen', nurs: 'Nursery' }[place] || 'My grow'), t3 = `Day ${day(MAIN.hour)}${p ? ` · ${Math.floor(p.ageH / 24)} days old · ${fmt(p.height)} cm` : ''}`;
      const gr = g.createLinearGradient(0, H * .72, 0, H); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.6)'); g.fillStyle = gr; g.fillRect(0, H * .72, W, H * .28);
      const lg = photoLogo(), lx = lg ? 116 * k : 44 * k;
      if (lg) { g.save(); g.shadowColor = 'rgba(63,243,255,.45)'; g.shadowBlur = 14 * k; g.drawImage(lg, 26 * k, H - 108 * k, 80 * k, 80 * k); g.restore(); }
      else { g.fillStyle = '#3ff3ff'; g.fillRect(28 * k, H - 104 * k, 4 * k, 78 * k); }
      g.fillStyle = '#3ff3ff'; g.font = `${Math.round(16 * k)}px "Share Tech Mono", monospace`; g.fillText(t1, lx, H - 86 * k);
      g.fillStyle = '#ffffff'; g.font = `700 ${Math.round(30 * k)}px "Chakra Petch", sans-serif`; g.fillText(t2, lx, H - 52 * k);
      g.fillStyle = 'rgba(220,240,250,.85)'; g.font = `${Math.round(17 * k)}px "Share Tech Mono", monospace`; g.fillText(t3, lx, H - 26 * k);
    }
    const fl = $('#photomode .pflash'); if (fl) { fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go'); } snd('top');
    const url = cv.toDataURL('image/jpeg', 0.92), name = `growroom-day${day(MAIN.hour)}.jpg`;
    const el = $('#photomode'), pv = document.createElement('div'); pv.className = 'pprev';
    pv.innerHTML = `<img src="${url}" alt="Your photo"><div>${navigator.canShare ? '<button data-pm="share">Share</button>' : ''}<a href="${url}" download="${name}">Save</a><button data-pm="again">Back</button></div>`;
    el.querySelectorAll('.pprev').forEach(n => n.remove()); el.appendChild(pv); photo.url = url; photo.name = name;
    MAIN.photos = (MAIN.photos || 0) + 1; save();
  }
  async function photoShare() {
    try { const blob = await (await fetch(photo.url)).blob(), file = new File([blob], photo.name, { type: 'image/jpeg' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title: 'My grow', text: 'From I Said I\'m a Herbalist' });
      else toast('Sharing isn\'t available here. Use Save instead.'); } catch (e) { }
  }
  function photoClick(e) {
    const b = e.target.closest('[data-pm]'); if (!b) return; const a = b.dataset.pm;
    if (a === 'close') photoClose();
    else if (a === 'filter') { photo.f = PF[(PF.indexOf(photo.f) + 1) % PF.length]; photoDraw(); }
    else if (a === 'stamp') { photo.stamp = !photo.stamp; photoDraw(); }
    else if (a === 'view') { if (place === 'grow') { cam = cam === 'pot' ? 'tent' : 'pot'; hud(); } photoDraw(); }
    else if (a === 'shoot') photoShoot();
    else if (a === 'share') photoShare();
    else if (a === 'again') { const pv = $('#photomode .pprev'); if (pv) pv.remove(); }
  }
  $('#photobtn').addEventListener('click', () => photoOpen());
  document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (window.REEL && REEL.busy()) { const b = $('#reel [data-rl=close]'); if (b) b.click(); e.stopImmediatePropagation(); } else if (photo) photoClose(); });
  $('#setbtn').addEventListener('click', () => openSettings());
  $('#coopbtn').addEventListener('click', () => { snd('open'); openSheet(coopView); });
  $('#phd').addEventListener('click', e => { if (e.target.closest('[data-act=drawerclose]')) setDrawer(false); });
  // phone drawer: drag the handle to peek, half or full height (remembered on this device); drag far down to close
  { const SN = [34, 56, 88]; let d = null; const ph = $('#phd'), root = document.documentElement;
    const setH = v => { root.style.setProperty('--drawerH', v + 'dvh'); };
    try { const v = +localStorage.getItem('growroom.drawerH'); if (SN.includes(v)) setH(v); } catch (e) { }
    ph.addEventListener('pointerdown', e => { if (!phoneLay() || e.target.closest('button')) return; d = { y: e.clientY, h: $('#panel') ? $('#panel').getBoundingClientRect().height : innerHeight * 0.56, moved: false }; ph.setPointerCapture(e.pointerId); root.classList.add('dragging'); });
    ph.addEventListener('pointermove', e => { if (!d) return; const dy = e.clientY - d.y; if (Math.abs(dy) > 4) d.moved = true; setH(Math.max(18, Math.min(92, (d.h - dy) / innerHeight * 100))); });
    const end = e => { if (!d) return; root.classList.remove('dragging'); const dy = e.clientY - d.y, vh = (d.h - dy) / innerHeight * 100;
      if (!d.moved) { const cur = SN.find(x => Math.abs(x - d.h / innerHeight * 100) < 6) || 56, nx = SN[(SN.indexOf(cur) + 1) % SN.length]; setH(nx); try { localStorage.setItem('growroom.drawerH', nx); } catch (er) { } }
      else if (vh < 24) { setDrawer(false); const keep = SN.reduce((a, b) => Math.abs(b - d.h / innerHeight * 100) < Math.abs(a - d.h / innerHeight * 100) ? b : a); setH(keep); }
      else { const sn = SN.reduce((a, b) => Math.abs(b - vh) < Math.abs(a - vh) ? b : a); setH(sn); buzz(10); try { localStorage.setItem('growroom.drawerH', sn); } catch (er) { } }
      d = null; };
    ph.addEventListener('pointerup', end); ph.addEventListener('pointercancel', e => { if (d) { root.classList.remove('dragging'); d = null; } }); }
  // phone: tap the scene edge to close; swipe the panel sideways: right closes (or goes back a sub-tab), left goes to the next sub-tab
  $('#scrim').addEventListener('click', () => setDrawer(false));
  { let sw = null; const pn = $('#panel');
    pn.addEventListener('touchstart', e => { if (!phoneLay() || e.touches.length > 1 || e.target.closest('input,select,textarea,.trow,.strip,.ticker,.gfc,.chipbar,.seg,.qbar,svg')) { sw = null; return; } const t = e.touches[0]; sw = { x: t.clientX, y: t.clientY, t: Date.now() }; }, { passive: true });
    pn.addEventListener('touchend', e => { if (!sw) return; const t = e.changedTouches[0], dx = t.clientX - sw.x, dy = t.clientY - sw.y, fromHead = sw.y < pn.getBoundingClientRect().top + 60; sw = null;
      if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.6) return;
      const subs = [...pn.querySelectorAll('.subtabs button')], on = subs.findIndex(b => b.classList.contains('on'));
      if (dx > 0 && (fromHead || on <= 0)) { setDrawer(false); buzz(8); return; }
      if (on < 0) return; const nx = subs[on + (dx < 0 ? 1 : -1)]; if (nx) { nx.click(); buzz(6); } }, { passive: true }); }
  $('#strip').addEventListener('pointerdown', () => { sheetHold = true; });
  $('#speed').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.next) { nextMorning(); return; } if (coopBlock()) return; speed = +b.dataset.s; markSpeed(); });
  function markSpeed() { document.querySelectorAll('#speed button[data-s]').forEach(b => b.classList.toggle('on', +b.dataset.s === speed)); if (G) hud(); }
  function openSlot(i) {
    const p = G.plants.find(q => q.slot === i);
    tab = 'plant'; drawer = true; place = world === 'garden' ? 'garden' : 'grow'; syncWorld();
    focus = i; if (p) { G.sel = p.id; plantingSlot = null; } else { plantingSlot = i; pickSp = null; }
    view();
  }
  $('#slots').addEventListener('click', e => { const b = e.target.closest('[data-slot]'); if (b) openSlot(+b.dataset.slot); });
  // HUD tiles go straight to the control that fixes them (one tap), the explainer is inside each control sheet
  $('#hud').addEventListener('click', e => {
    const b = e.target.closest('[data-info]'); if (!b) return;
    const k = b.dataset.info.slice(5), W = SW();
    if (!W.outdoor && W === G && (k === 'temp' || k === 'rh' || k === 'vpd' || (k === 'co2' && C().co2))) { openCtl(k === 'vpd' ? 'rh' : k); return; }
    if (k === 'ppfd' && sel()) { tab = 'plant'; ptab = 'light'; plantingSlot = null; setDrawer(true); view(); return; }
    info(b.dataset.info);
  });
  $('#scene').addEventListener('click', e => { if (swallowClick) { swallowClick = false; return; } if (place === 'lab') { const r = e.target.getBoundingClientRect(), A = (RENDER.labAnchors && RENDER.labAnchors()) || {}, mx = e.clientX - r.left, my = e.clientY - r.top; let best = null, bd = 70; for (const id in A) { if (!PROC.owned(G, id)) continue; const [ax, ay] = A[id], dd = Math.hypot(ax - mx, (ay + 30) - my); if (dd < bd) { bd = dd; best = id; } } if (best) { snd('open'); info('peq:' + best); } return; } if (G !== SW()) { tab = 'plant'; syncWorld(); } const r = e.target.getBoundingClientRect(); const i = RENDER.hitSlot(G, e.clientX - r.left, e.clientY - r.top); if (i >= 0) { const q = G.plants.find(x => x.slot === i); if (cam === 'pot' && i === focus && q && window.PLANT3D && PLANT3D.ok) openInspect(q); else openSlot(i); } });
  $('#camnav').addEventListener('click', onClick);
  $('#sheet').addEventListener('pointerdown', () => { sheetHold = true; });
  $('#view').addEventListener('pointerdown', () => { sheetHold = true; });
  document.addEventListener('pointerup', () => { setTimeout(() => { sheetHold = false; }, 0); });
  $('#toast').addEventListener('click', e => { if (e.target.closest('.tundo') && undoFn) { const f = undoFn; undoFn = null; $('#toast').hidden = true; f(); return; } if (lastFix) doFix(lastFix); $('#toast').hidden = true; });
  const stageEl = document.getElementById('stage');
  stageEl.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; swipe = { x: e.clientX, y: e.clientY, lx: e.clientX, t: performance.now() }; });
  // overview (tent, garden, kitchen): drag sideways to look around when the scene is wider than the screen
  const panKind = () => place === 'lab' ? 'lab' : cam === 'pot' ? null : place === 'garden' ? 'garden' : 'room';
  stageEl.addEventListener('pointermove', e => {
    if (!swipe || !window.PLANT3D || !PLANT3D.panBy) return; const k = panKind(); if (!k) return;
    const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
    if (!swipe.pan && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) swipe.pan = true;
    if (swipe.pan) { PLANT3D.panBy(k, e.clientX - swipe.lx, stageEl.clientWidth); swipe.lx = e.clientX; }
  });
  stageEl.addEventListener('pointerup', e => {
    if (!swipe) return; if (swipe.pan) { swipe = null; swallowClick = true; setTimeout(() => swallowClick = false, 350); return; }
    if (place === 'lab') { swipe = null; return; } const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y; swipe = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4) { swallowClick = true; setTimeout(() => swallowClick = false, 350); if (cam !== 'pot') cam = 'pot'; setFocus(focus + (dx < 0 ? 1 : -1), true); }
  });
  stageEl.addEventListener('pointercancel', () => { swipe = null; });
  // keyboard: arrows switch plant, space pauses, 1-4 set speed, W water+feed, A water all, N next morning, I inspect, T train, L light, H harvest
  document.addEventListener('keydown', e => {
    if (sheetFn || e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
    if (e.key === 'ArrowRight') setFocus(focus + 1, true); if (e.key === 'ArrowLeft') setFocus(focus - 1, true);
    const k = e.key.toLowerCase(), sp = [...document.querySelectorAll('#speed button')].filter(b => +b.dataset.s > 0);
    if (k === ' ') { e.preventDefault(); if (speed > 0) { G._ls = speed; speed = 0; } else speed = G._ls || 1.2; markSpeed(); return; }
    if (/^[1-5]$/.test(k) && sp[+k - 1]) { speed = +sp[+k - 1].dataset.s; markSpeed(); return; }
    const click = sel => { const b = document.querySelector(sel); if (b) b.click(); };
    if (k === 'w') click('#qbar [data-act=feed]'); if (k === 'a') click('#qbar [data-act=waterall]'); if (k === 'n') nextMorning();
    if (k === 'm') { setHome(!homeOn); return; }
    if (k === 'i') click('[data-inspect]'); if (k === 'h') click('#qbar [data-ptab=harvest]');
    if (k === 't' || k === 'l') { if (tab !== 'plant') { tab = 'plant'; } ptab = k === 't' ? 'train' : 'light'; setDrawer(true); view(); }
  });
  $('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet' || e.target.closest('.sclose')) closeSheet(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && homeOn && !sheetFn) { setHome(false); return; } if (e.key === 'Escape' && sheetFn) closeSheet(); else if (e.key === 'Escape' && insp) { if (insp.hand) handTool(null); else if (!$('#inspect .ihealth').hidden) inspPanel(null); else if (!$('#inspect .icard').hidden) inspCard(false); else closeInspect(); } else if (e.key === 'Escape' && drawer) setDrawer(false); });
  $('#inspect').addEventListener('click', onClick);

  const snd = k => { if (window.SFX) SFX.play(k); };
  const TRAIN_SND = { top: 'top', fim: 'top', pinch: 'top', mainline: 'top', defoliate: 'defoliate', lollipop: 'defoliate', sucker: 'prune', deflower: 'prune', supercrop: 'bend', lst: 'tie', stake: 'tie', scrog: 'net' };
  function applySound() { if (!window.SFX) return; const o = G.opt || {}; SFX.set({ fx: !o.nofx, amb: !o.noamb, mus: !o.nomus, vol: o.vol != null ? o.vol : 0.7, musVol: o.musVol != null ? o.musVol : 1 }); }
  function onInput(e) {
    const t = e.target, p = sel();
    if (t.id === 'sndvol') { G.opt.vol = (+t.value) / 100; applySound(); return; }
    if (t.id === 'musvol') { G.opt.musVol = (+t.value) / 100; applySound(); return; }
    if (t.id === 'recg' && recSel) { recSel.g = +t.value; const o = document.getElementById('recgo'); if (o) o.textContent = t.value + ' g'; const pv = document.getElementById('recprev'); if (pv) pv.innerHTML = recPreview(); return; }
    if (t.id === 'wname' || t.id === 'wtag') { const w = ESHOP.W(MAIN); if (t.id === 'wname') w.name = t.value.slice(0, 28); else w.tag = t.value.slice(0, 48); const pv = t.closest('#sheetbody, #view'), h1 = pv && pv.querySelector('.wsite h1'), tg = pv && pv.querySelector('.wsite .whero p'); if (h1 && t.id === 'wname') h1.textContent = w.name || 'Your label'; if (tg && t.id === 'wtag') tg.textContent = w.tag || LABEL_TAG; save(); return; }
    if (t.id === 'pickq' || t.id === 'dbq') {
      if (t.id === 'pickq') pickQ = t.value; else dbQ = t.value;
      const pos = t.selectionStart; view(); const n = document.getElementById(t.id); if (n) { n.focus(); n.setSelectionRange(pos, pos); } return;
    }
    if (t.id === 'huntq') { hSel.q = t.value; const pos = t.selectionStart; renderSheet(true); const n = document.getElementById('huntq'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } return; }
    if (t.id === 'sowq' && !sheetFn) { const was = !!sowQ; sowQ = t.value; const L = $('#sowlist'); if (L && was === !!sowQ) { L.innerHTML = sowList(); return; } const pos = t.selectionStart; view(); const n = document.getElementById('sowq'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } return; }
    if (t.id === 'sowq') { sowQ = t.value; const pos = t.selectionStart; renderSheet(true); const n = document.getElementById('sowq'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } return; }
    if (t.id === 'bookq') { bookQ = t.value; const el = $('#bookl'), d = document.createElement('div'); d.innerHTML = bookView(); const nl = d.querySelector('#bookl'); if (el && nl) el.innerHTML = nl.innerHTML; return; }
    if (t.id === 'nq') { nutQ = t.value; const el = $('#nres'); if (el) el.innerHTML = nutRows(nutList()); return; }
    if (t.dataset.ml != null && p) { const f = ensureTank(p), i = +t.dataset.ml; if (f.tank[i]) f.tank[i].ml = Math.max(0, Math.min(20, +t.value || 0)); tankSum(); return; }
    if (t.type !== 'range') return;
    const o = document.getElementById(t.id + 'o'); if (o) o.textContent = t.value + (t.dataset.unit || '');
    const n = +t.value;
    if (t.id === 'dim' && focusCell()) focusCell().dim = n;
    if (t.id === 'lh' && focusCell()) focusCell().height = n;
    if ((t.id === 'dim' || t.id === 'lh') && tab === 'plant' && ptab === 'light') lightLive();
    if (t.id === 'fspeed') G.fan.speed = n;
    if (t.id === 'sday') G.set.day = n;
    if (t.id === 'snight') G.set.night = n;
    if (t.id === 'srh') G.set.rh = n;
    if (t.id === 'svpd') G.set.vpd = n;
    if (t.id === 'sco2') G.set.co2 = n;
    if (p && t.id === 'fph') p.lastFeed.ph = n;
    hud();
  }
  function onChange(e) {
    const t = e.target, p = sel();
    if (t.dataset.kitpick) { (MAIN.kitPick = MAIN.kitPick || {})[t.dataset.kitpick] = t.value; if (sheetFn) renderSheet(true); view(); return; }
    if (t.id === 'lightsel') { if (hangLight(focus, t.value)) toast('Light swapped. The old one went to your spares.'); view(); }
    if (t.id === 'fansel') { G.fan.id = t.value; }
    if (t.id === 'brandsel') { presetBrand = t.value; }
    if (t.id === 'nbrand') { nutBrand = t.value; view(); }
    if (t.id === 'lsort') { lSort = t.value; view(); }
    if (t.id === 'lbrand') { lBrandSel = t.value; view(); }
    if (t.dataset.gshade != null) { const W = GW(), c = W.cells[+t.dataset.gshade]; c.shade = t.value || null; toast(t.value ? `${GARDEN.ITEM(t.value).name} over pot ${+t.dataset.gshade + 1}.` : `Shade removed from pot ${+t.dataset.gshade + 1}.`); view(); }
    if (t.dataset.gmulch != null && t.value) { const err = GARDEN.use(GW(), t.value, +t.dataset.gmulch); toast(err || `Mulched pot ${+t.dataset.gmulch + 1} with ${GARDEN.ITEM(t.value).name.toLowerCase()}.`, err ? 'bad' : 'good'); view(); }
    if (t.dataset.gfeed != null && t.value) { const err = GARDEN.use(GW(), t.value, +t.dataset.gfeed); toast(err || `Top-dressed pot ${+t.dataset.gfeed + 1} with ${GARDEN.ITEM(t.value).name.toLowerCase()}. It releases slowly with warmth and water.`, err ? 'bad' : 'good'); view(); }
    if (t.id === 'glight') { GARDEN.setGlight(GW(), t.value ? { id: t.value, on: true } : { on: false }); toast(t.value ? `${GARDEN.ITEM(t.value).name} switched on.` : 'Garden lights off: plants follow the real day length.'); view(); }
    if (t.id === 'glhours') { GARDEN.setGlight(GW(), { hours: +t.value }); view(); }
    if (t.id === 'gstruct') { GARDEN.setStruct(GW(), t.value); toast(t.value ? `${GARDEN.ITEM(t.value).name} is now in use.` : 'Plants are out in the open.'); view(); }
    if (t.id === 'gstart') { const W = GW(); if (W.plants.length) return; GARDEN.setStart(W, +t.value); GARDEN.refresh(MAIN); toast(`Your garden season now starts in ${GARDEN.MONTHS[+t.value]}.`); renderSheet(true); view(); return; }
    if (t.id === 'gclim') { const W = GW(); if (W.plants.length) { toast('Harvest or remove the garden plants before you move.', 'bad'); view(); return; } W.climate = t.value; W.days = {}; if (GARDEN.START[t.value] != null) GARDEN.setStart(W, Math.floor(GARDEN.START[t.value] / 30.42)); GARDEN.refresh(MAIN); renderSheet(true); toast(`Your garden is now in ${GARDEN.climate(W).name}.`); view(); }
    if (t.id === 'presetsel' && p && t.value && t.value.startsWith('my:')) { const nm = loadMix(t.value, p); toast(`Loaded your mix: ${nm}.`); tankView(); t.value = ''; return; }
    if (t.id === 'presetsel' && p && t.value) {
      const f = ensureTank(p), env = SIM.stageEnv(p);
      f.tank = presetTank(t.value, presetBrand); f.pre = t.value; f.why = null; if (hard()) { toast(`Loaded ${PRESETS.find(x => x.id === t.value).name} at full label strength.`); tankView(); t.value = ''; return; } scaleTank(f, (env.ec[0] + env.ec[1]) / 2);
      toast(`Loaded ${PRESETS.find(x => x.id === t.value).name}, scaled to EC ${fmt((env.ec[0] + env.ec[1]) / 2, 1)}.`); tankView(); t.value = '';
    }
  }

  /* ---------- Garden: weather, sun, pots and outdoor gear ---------- */
  const gOwn = id => { const W = MAIN && MAIN.garden; return !!(W && W.items && W.items[id] > 0); };
  const kmh = v => fmt((v || 0) * 3.6);
  const hm = h => { const t = ((h % 24) + 24) % 24, H = Math.floor(t), M = Math.round((t - H) * 60); return String(M === 60 ? H + 1 : H).padStart(2, '0') + ':' + String(M === 60 ? 0 : M).padStart(2, '0'); };
  function sky(wx) { if (!wx) return ['sun', 'Clear']; if (wx.storm) return ['bolt', 'Thunderstorm']; if (wx.raining) return ['drop', wx.mm > 8 ? 'Heavy rain' : 'Rain']; if (wx.el <= 0) return ['clock', wx.cloud > 0.6 ? 'Cloudy night' : 'Clear night']; return wx.cloud > 0.75 ? ['wind', 'Overcast'] : wx.cloud > 0.4 ? ['sun', 'Partly cloudy'] : ['sun', 'Sunny']; }
  function gardenView() { return `<div class="vhead"><h2>Garden</h2><button class="sub linky" data-info="gclim">${esc(GARDEN.climate(GW()).name)} ›</button></div><div id="gardenbody">${gardenBody()}</div>`; }
  function gardenLive() { const el = $('#gardenbody'); if (!el || sheetHold) return; const h = gardenBody(); if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; } }
  function brandDot(k) { const b = GARDEN.BR[k]; return b ? `<span class="bdot" style="--bc:${b[1]}"></span>` : ''; }
  function gTog(W, x, sub) { return `<div class="lrow sw"><button class="ltx linky" data-info="gi:${x.id}"><b>${esc(x.name)}</b><small>${sub}</small></button><button class="tog ${GARDEN.isOff(W, x.id) ? '' : 'on'}" data-goff="${x.id}" aria-label="On or off"></button></div>`; }
  function gardenBody() {
    const W = GW(), C = GARDEN.climate(W), wx = W.wx, si = GARDEN.sunInfo(W), E = GARDEN.effects(W), R = W.room, [skyI, skyT] = sky(wx);
    const fc = GARDEN.forecast(W, gOwn('tool_station') ? 5 : 3), rise = 12 - si.dl / 2;
    const now = `<div class="gwx"><div class="gwxl">${ic(skyI, 'huge')}<div><b>${fmt(R.t, 1)}°</b><small>${skyT}</small></div></div><div class="gwxs"><span>${ic('drop')} ${fmt(R.rh)}% RH</span><span>${ic('wind')} ${kmh(R.wind)} km/h</span><span>${ic('sun')} ${fmt(wx.ppfd)} PPFD</span><span>${ic('drop')} ${fmt(W.rainToday || 0, 1)} mm today</span></div></div>`;
    const sun = `<div class="list">${row({ icon: 'sun', title: `Sunrise ${hm(rise)} · sunset ${hm(rise + si.dl)}`, sub: `${fmt(si.dl, 1)} h of daylight in ${si.month} · the sun climbs to ${fmt(si.noonEl)}° at noon`, data: { info: 'gclim' } })}${row({ icon: 'gauge', title: `Daily light: ${fmt(si.avgDLI)} mol/m² typical`, sub: `${fmt(si.clearDLI)} on a cloudless day. Fruiting crops want 25–40, leafy greens 12–17.`, data: { info: 'stat:dli' } })}${W.yday ? row({ icon: 'thermo', title: `Yesterday ${fmt(W.yday.tmin)}–${fmt(W.yday.tmax)} °C`, sub: `${fmt(W.yday.rain, 1)} mm of rain${gOwn('tool_rain') || gOwn('tool_station') ? ' in the gauge' : ''}` }) : ''}</div>`;
    const fcs = `<h3>Forecast <small>${gOwn('tool_station') ? '5 days from your weather station' : '3 days · a weather station gives 5'}</small></h3><div class="gfc">${fc.map((d, i) => `<div class="gday ${d.storm ? 'storm' : d.hw > 1.5 ? 'hot' : d.mm ? 'wet' : ''}"><small>${i ? i === 1 ? 'Tomorrow' : 'Day ' + (Math.floor(W.hour / 24) + 1 + i) : 'Today'}</small>${ic(d.storm ? 'bolt' : d.mm ? 'drop' : d.cloud > 0.6 ? 'wind' : 'sun')}<b>${fmt(d.hi)}° / ${fmt(d.lo)}°</b><span>${d.mm ? fmt(d.mm) + ' mm' : 'dry'}${d.lo < 2 ? ' · frost' : ''}${d.hw > 1.5 ? ' · heat wave' : ''}</span></div>`).join('')}</div>${(() => { const t = fc[0] || {}; return `<p class="sub gseason">${ic('clock')} ${esc(t.season || GARDEN.seasonName(W))}${t.spell === 'dry' ? ' · dry spell' : t.spell === 'wet' ? ' · wet spell' : ''}${t.hw > 1.5 ? ' · <b class="hotw">heat wave</b>' : ''}</p>`; })()}`;
    const shades = GARDEN.owned(W, 'shade'), mulches = GARDEN.owned(W, 'mulch'), feeds = GARDEN.owned(W, 'feed');
    const L = GARDEN.layoutOf(W), NS = L.slots, spotW = L.id === 'pots' ? 'Pot' : 'Spot';
    const lay = `<h3>Layout <small>${esc(L.name)}</small></h3><div class="list">${Object.values(GARDEN.LAYOUTS).map(x => { const owned = (W.layouts || { pots: 1 })[x.id], using = L.id === x.id, lk = !G.opt.sandbox && x.lvl > level() ? x.lvl : 0;
      return `<div class="lrow"><span class="lic ${using ? 'good' : ''}">${ic(x.id === 'pots' ? 'box' : x.id === 'bed' ? 'layers' : 'leaf')}</span><span class="ltx"><b>${esc(x.name)} · ${x.slots} spots</b><small>${esc(x.desc)}${lk ? ` Unlocks at grower level ${lk}.` : ''}</small></span><button class="btn sm ${using ? 'pri' : owned ? 'ghost' : 'pri'}" data-glayout="${x.id}" ${using ? 'disabled' : ''}>${using ? 'In use' : lk ? `${ic('lock')} Level ${lk}` : owned ? 'Use' : money(x.cost)}</button></div>`; }).join('')}</div>${W.plants.length && L.id === 'pots' ? '' : ''}`;
    const soilB = L.L ? (() => { const sl = L.native ? GARDEN.soilOf(W) : { name: 'Raised-bed mix (compost, loam, grit)', ph: 6.5, drain: 0.6, note: 'Bought-in mix: rich, loose and well drained.' }, om = L.native ? (W.om || sl.om) : 7;
      const rot = Array.from({ length: NS }, (_, i) => { const h = (W.hist || {})[i] || [], last = h[h.length - 1]; return last ? `${i + 1}: ${esc(last.fam || '?')}` : null; }).filter(Boolean);
      return `<h3>Soil <small>${esc(sl.name)}</small></h3><div class="list">${row({ icon: 'layers', title: `pH ${fmt(sl.ph, 1)} · organic matter ${fmt(om, 1)}% · ${sl.drain > 0.8 ? 'drains fast' : sl.drain > 0.55 ? 'drains well' : sl.drain > 0.4 ? 'drains slowly' : 'heavy and wet'}`, sub: esc(sl.note) })}
        <div class="lrow"><span class="lic">${ic('leaf')}</span><span class="ltx"><b>Add compost</b><small>Feeds soil life, holds water${L.native ? ', and raises organic matter by 0.5%' : ''}. One barrow covers the whole ${L.short.toLowerCase()}.</small></span><button class="btn sm pri" data-act="gcompost" ${G.money >= 15 ? '' : 'disabled'}>$15</button></div>
        ${row({ icon: 'clock', title: 'Crop rotation', sub: rot.length ? `Last family in each spot: ${rot.join(' · ')}. Plant a different family next; beans and peas leave nitrogen behind.` : 'Nothing grown here yet. Rotate families between spots each crop to keep soil pests and disease down.' })}</div>`; })() : '';
    const pots = `<h3>Your ${NS} ${spotW.toLowerCase()}s <small>shade, mulch and slow feeds per ${spotW.toLowerCase()}</small></h3>${W.plants.some(q => q.health > 0) ? `<div class="row gwall"><button class="btn sm" data-act="gwaterall">${ic('drop')} Water all</button><button class="btn sm" data-act="gfeedall">${ic('flask')} Water and feed all</button></div>` : ''}<div class="gpots">${Array.from({ length: NS }, (_, i) => i).map(i => {
      const p = W.plants.find(q => q.slot === i), c = W.cells[i], mu = c.mulch ? GARDEN.ITEM(c.mulch) : null, S = p ? SIM.species(p.sp) : null, pests = p && !hard() ? GARDEN.pestText(p) : [];
      return `<div class="gpot"><div class="gph"><b>${spotW} ${i + 1}${p ? ' · ' + esc(pName(p, S)) : ''}</b><small>${p ? `${stName(p)} · ${fmt(p.rz.water / p.rz.cap * 100)}% moist · roots ${fmt(p.soilT || R.t)} °C · ${fmt(p.ppfd)} PPFD${p.shadeN > 0.05 ? ` · ${fmt(p.shadeN * 100)}% shaded by neighbours` : ''}` : 'empty'}</small></div>
        <label>Shade <select data-gshade="${i}"><option value="">None (full sun)</option>${shades.map(x => `<option value="${x.id}" ${c.shade === x.id ? 'selected' : ''}>${esc(x.name.replace(' shade cloth', ''))}</option>`).join('')}</select></label>
        <label>Mulch <select data-gmulch="${i}"><option value="">${mu ? esc(mu.name) : 'None'}</option>${mulches.map(x => `<option value="${x.id}">${esc(x.name)} (${W.items[x.id]} left)</option>`).join('')}</select></label>
        ${p ? `<label>Top-dress <select data-gfeed="${i}"><option value="">${p.slow && p.slow.length ? 'Feeding: ' + p.slow.map(s => esc(GARDEN.ITEM(s.id).name.split(' ')[0])).join(', ') : 'Choose a slow feed'}</option>${feeds.map(x => `<option value="${x.id}">${esc(x.name)} (${W.items[x.id]} left)</option>`).join('')}</select></label>` : ''}
        ${p ? compStrip(p, W) : ''}
        ${pests.length ? `<p class="gpest">${ic('info')} ${esc(pests[0])}${pests.length > 1 ? ` (+${pests.length - 1} more)` : ''}</p>` : ''}
</div>`;
    }).join('')}</div>${!shades.length && !mulches.length && !feeds.length ? `<button class="btn ghost wide" data-gshop="shade">${ic('box')} Get shade cloth, mulch or feeds</button>` : ''}`;
    const structs = GARDEN.owned(W, 'cover').filter(x => (x.eff.heat || 0) >= 2.5 || (x.eff.rain || 0) >= 0.7);
    const sprays = GARDEN.owned(W).filter(x => x.spray), active = Object.entries(W.sprays || {}).filter(([, s]) => s.until > W.hour);
    const prot = `<h3>Protection</h3><div class="list">
      ${structs.length ? `<label class="lrow">${ic('tent')}<span class="ltx"><b>Cover in use</b><small>Greenhouse, tunnel, cold frame or rain shelter</small></span><select id="gstruct"><option value="">Open air</option>${structs.map(x => `<option value="${x.id}" ${W.struct === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>` : row({ icon: 'tent', title: 'No greenhouse or rain cover', sub: 'Rain shelters stop bud rot; greenhouses add warmth and stop frost.', data: { gshop: 'cover' } })}
      ${active.map(([id, s]) => row({ icon: GARDEN.ITEM(id).bene ? 'leaf' : 'drop', title: esc(GARDEN.ITEM(id).name), sub: `working for ${Math.ceil((s.until - W.hour) / 24)} more day(s)`, tone: 'good', data: { info: 'gi:' + id } })).join('')}
      ${sprays.map(x => `<div class="lrow"><span class="lic">${ic(x.bene ? 'leaf' : 'drop')}</span><button class="ltx linky" data-info="gi:${x.id}"><b>${esc(x.name)}</b><small>${W.items[x.id]} ${x.bene ? 'release' : 'spray'}${W.items[x.id] > 1 ? 's' : ''} left · lasts ${x.eff.days} days</small></button><button class="btn sm pri" data-gspray="${x.id}">${x.bene ? 'Release' : 'Spray'}</button></div>`).join('')}
      ${!sprays.length ? row({ icon: 'leaf', title: 'Pest and disease control', sub: 'Neem, Bt, soap, biofungicides and beneficial insects', data: { gshop: 'pest' } }) : ''}
      ${GARDEN.owned(W, 'cover').filter(GARDEN.TOGGLE).map(x => gTog(W, x, GARDEN.isOff(W, x.id) ? 'Off: stored in the shed' : (x.eff.light || 1) < 0.95 ? `On · passes ${fmt((x.eff.light || 1) * 100)}% of the light` : 'On')).join('')}
      ${E.guard > 0.05 ? row({ icon: 'shield', title: `Animal guards stop ${fmt(E.guard * 100)}% of night raids`, sub: E.guardBy.map(esc).join(', '), tone: E.guard > 0.75 ? 'good' : '', data: { gshop: 'guard' } }) : row({ icon: 'shield', title: 'No animal guards', sub: `${esc((t => t[0].toUpperCase() + t.slice(1))(GARDEN.RAIDERS[GARDEN.climate(W).id].slice(0, 2).join(' and ').toLowerCase()))} can raid fruit, dig up seedlings and drag off small plants at night, most of all while you are away. Chicken wire cages stop most of it.`, tone: W.plants.length ? 'warn' : '', data: { gshop: 'guard' } })}
    </div>`;
    const fansO = GARDEN.owned(W, 'air'), fanAir = E.fanAir + E.solarAir;
    const airB = `<h3>Airflow <small>dries leaves: less mould and mildew</small></h3><div class="list">${fansO.length ? fansO.map(x => gTog(W, x, GARDEN.isOff(W, x.id) ? 'Off' : x.eff.solar ? 'On while the sun shines' : `On · ${x.eff.watts} W`)).join('') + row({ icon: 'wind', title: `Wind ${kmh(R.wind)} km/h + fans ${fmt(fanAir, 1)}`, sub: GARDEN.structOf(W) && !fanAir ? 'Still air under cover: damp settles on the leaves.' : fanAir ? `Wet leaves dry about ${fmt(fanAir * 70)}% faster after rain.` : 'Only the breeze is moving the air.', tone: fanAir ? 'good' : '' }) : row({ icon: 'wind', title: 'No fans', sub: GARDEN.structOf(W) ? 'Under cover the air goes still and damp: buds and fruit rot, leaves get mildew. Fans fix it.' : 'On still, humid nights and after rain, leaves stay wet for hours. A fan dries them.', tone: GARDEN.structOf(W) && W.plants.length ? 'warn' : '', data: { gshop: 'air' } })}</div>`;
    const gls = GARDEN.owned(W, 'light'), glNow = GARDEN.glightOf(W), glOn = glNow && GARDEN.glAt(W, W.hour).ppfd > 0;
    const glb = `<h3>Garden lights <small>keep short-day plants in veg</small></h3><div class="list">${gls.length ? `<label class="lrow">${ic('sun')}<span class="ltx"><b>Lights</b><small>${glNow ? (glNow.x.eff.mode === 'break' ? 'An hour of light at midnight breaks up the night' : `On from sunset until the day reaches ${glNow.hours} h`) : 'Off: plants follow the real day length'}</small></span><select id="glight" style="max-width:52%"><option value="">Off</option>${gls.map(x => `<option value="${x.id}" ${glNow && glNow.x.id === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>${glNow && glNow.x.eff.mode === 'extend' ? `<label class="lrow">${ic('clock')}<span class="ltx"><b>Day length</b><small>Cannabis stays in veg above about 14 h · natural day ${fmt(si.dl, 1)} h</small></span><select id="glhours" style="max-width:34%">${[14, 15, 16, 17, 18, 19, 20].map(hh => `<option value="${hh}" ${glNow.hours === hh ? 'selected' : ''}>${hh} h</option>`).join('')}</select></label>` : ''}${glNow ? row({ icon: 'bolt', title: `${glOn ? 'On now' : 'Waiting for dark'} · ${glNow.x.eff.watts} W`, sub: 'Switch off when you want short-day plants to flower.', tone: glOn ? 'good' : '' }) : ''}` : row({ icon: 'sun', title: 'No garden lights', sub: 'Lights after dusk, or a midnight night-break, keep cannabis in veg when the days get short.', data: { gshop: 'light' } })}</div>`;
    const pk = GARDEN.PKEYS.filter(k => E.pest[k] > 0.05).sort((a, b) => E.pest[b] - E.pest[a]);
    const fx = [];
    if (E.heat) fx.push(`+${fmt(E.heat)} °C warmer by day`); if (E.frost) fx.push(`${fmt(E.frost, 1)} °C frost protection`); if (E.rain) fx.push(`${fmt(E.rain * 100)}% of rain kept off`); if (E.wind) fx.push(`wind cut by ${fmt(E.wind * 100)}%`); if (E.light < 0.99) fx.push(`covers pass ${fmt(E.light * 100)}% of the light`);
    if (W.C.drip) fx.push('automatic watering'); else if (E.auto) fx.push('some automatic watering'); if (E.rainwater) fx.push('free rainwater'); if (E.pollin) fx.push(`pollinators +${fmt(E.pollin * 100)}%`); if (E.drain > 0) fx.push('better drainage');
    if (E.fanAir || E.solarAir) fx.push(`fans +${fmt(E.fanAir + E.solarAir, 1)} airflow`); if (E.guard > 0.05) fx.push(`${fmt(E.guard * 100)}% of animal raids stopped`);
    const work = `<h3>What your gear is doing</h3><p class="sub">${fx.length ? fx.join(' · ') : 'Nothing yet: your pots are in the open.'}</p>${pk.length ? `<p class="sub">Pest protection: ${pk.map(k => `${GARDEN.PESTS[k].name.toLowerCase()} ${fmt(E.pest[k] * 100)}%`).join(' · ')}</p>` : ''}<button class="btn ghost wide" data-gshop="1">${ic('box')} Garden shop: ${GARDEN.ITEMS.length} outdoor items</button>`;
    const m0 = Math.floor(GARDEN.doy(W) / 30.42) % 12, cal = `<div class="list">${row({ icon: 'clock', title: `${GARDEN.MONTHS[m0]} in the garden`, sub: 'Planting calendar: what can go out now and what to start in the nursery', data: { info: 'gcal' } })}</div>`;
    const gl = MAIN.log.filter(l => logWhere(l) === 'g').slice(0, 5), glog = gl.length ? `<h3>Garden diary</h3><div class="log">${gl.map(l => `<p class="${l.level}"><time>D${day(l.h)} ${hhmm(l.h)}</time>${esc(l.text)}</p>`).join('')}</div>` : '';
    return now + fcs + pots + cal + soilB + prot + airB + glb + sun + lay + glog + work; // daily things first, set-up things last
  }
  /* ---------- Nursery: seedlings and cuttings ---------- */
  const NW = () => NURSERY.get(MAIN);
  const thumbs = {};
  function nThumb(p) {
    if (!(window.PLANT3D && PLANT3D.ok)) return `<span class="nthumb">${ic('sprout')}</span>`;
    const key = `${p.stage}|${Math.round(p.height)}|${p.nodes}|${p.health > 0 ? 1 : 0}|${p.cut ? Math.round((p.root || 0) * 4) : 9}`, t = thumbs[p.id];
    if (!t || (t.key !== key && !nThumb.busy)) {
      nThumb.busy = true;
      try {
        const S = SIM.species(p.sp), q = Object.assign({}, p, { stage: p.stage === 'seedling' || p.stage === 'veg' ? p.stage : 'veg', slot: 0 });
        const sc = 56 / Math.max(5, p.height + 2), cv = PLANT3D.sprite(q, S, sc, 2, 72, 72, 6);
        thumbs[p.id] = { key, url: cv.toDataURL('image/png') };
      } catch (e) { thumbs[p.id] = { key, url: '' }; }
      setTimeout(() => { nThumb.busy = false; }, 250);
    }
    const u = (thumbs[p.id] || {}).url;
    return u ? `<img class="nthumb" src="${u}" alt="">` : `<span class="nthumb">${ic('sprout')}</span>`;
  }
  // v1.19: sowing lives in the nursery panel as its own section (on the deck bar), not a pop-up sheet
  let nursTab = 'tray';
  function nursView() {
    const N = NW(), cap = NURSERY.cap(N), free = cap - N.plants.length;
    const seg = `<div class="seg segtop">${[['tray', `Tray · ${N.plants.length}/${cap}`], ['sow', `Sow seeds${free > 0 ? ' · ' + free + ' free' : ''}`]].map(([k, n]) => `<button data-ntab="${k}" class="${nursTab === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
    return seg + (nursTab === 'sow' ? `<div id="sowbody">${sowBody()}</div>` : `<div id="nursbody">${nursBody()}</div>`);
  }
  function openSow() { sowQ = ''; goArea('nurs'); nursTab = 'sow'; view(); }
  function nursLive() { const el = $('#nursbody'); if (!el || sheetHold) return; const h = nursBody(); if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; } }
  // Hardcore: the tray never tells you a start is ready; you judge it by its size and age
  const nStat = (N, p) => { const st = NURSERY.status(N, p); return hard() && st.txt === 'Ready to transplant' ? { txt: `${p.motherId ? 'Rooted clone' : 'Young plant'} · day ${Math.floor((p.ageH - (p.motherId ? 24 * 21 : 0)) / 24) + 1}`, lvl: 'info' } : st; };
  function nursBody() {
    const N = NW(), e = NURSERY.env(N, MAIN.hour), capN = NURSERY.cap(N);
    if (!N.plants.some(q => q.id === N.sel) && N.plants.length) N.sel = (N.plants.find(q => q.health > 0) || N.plants[0]).id;
    const sel = N.plants.find(q => q.id === N.sel);
    const L = N.light && NURSERY.GI(N.light), D = N.dome && NURSERY.GI(N.dome);
    const head = `<div class="gwx"><div class="gwxl">${ic('tray', 'huge')}<div><b>${fmt(e.t, 1)}°</b><small>${N.tent ? 'Seedling tent' : 'Windowsill shelf'} · ${esc((NURSERY.GI(N.tray) || {}).name || '')}</small></div></div><div class="gwxs"><span>${ic('drop')} ${fmt(e.rh)}% RH${e.dome !== 'off' ? ` · dome ${e.dome === 'vent' ? 'vented' : 'sealed'}` : ''}</span><span>${ic('sun')} ${fmt(e.ppfd)} PPFD${L ? ` · ${N.hours} h light` : ' · daylight'}</span><span>${ic('thermo')} roots ${fmt(e.t + (N.mat ? 1.5 : 0), 1)} °C${N.mat ? ' (heat mat)' : ''}</span><span>${ic('box')} ${N.plants.length} of ${capN} cells used</span></div></div>`;
    const tips = (hard() ? [] : NURSERY.advice(N)).map(([l, t, b]) => `<div class="step ${l}"><b>${esc(t)}</b><p>${esc(b)}</p></div>`).join('');
    const cells = `<h3>Tray <small>tap a start to look after it</small></h3><div class="ncells">${Array.from({ length: capN }, (_, i) => {
      const p = N.plants.find(q => q.slot === i); if (!p) return `<button class="ncell empty" data-nsheet="sow">${ic('plus')}<small>Sow</small></button>`;
      const S = SIM.species(p.sp), st = nStat(N, p);
      return `<button class="ncell ${N.sel === p.id ? 'on' : ''} ${st.lvl}" data-nsel="${p.id}">${nThumb(p)}<b>${esc(pName(p, S))}</b><small>${esc(st.txt)}</small>${hard() && !p.cut ? '' : `<i class="nbar"><i style="width:${p.cut ? Math.round((p.root || 0) * 100) : Math.round(p.health)}%"></i></i>`}</button>`;
    }).join('')}</div>`;
    let detail = '';
    if (sel) {
      const S = SIM.species(sel.sp), st = nStat(N, sel);
      detail = `<div class="card ndet"><div class="gph"><b>${esc(sel.tag ? pName(sel, S) : S.name)}</b><small>${esc(st.txt)} · ${fmt(sel.height, 1)} cm · ${sel.nodes} node${sel.nodes > 1 ? 's' : ''}${hard() ? '' : ` · health ${fmt(sel.health)}%`}${sel.motherId ? ' · clone' + (sel.gelled ? ', rooting gel' : '') : ''}</small></div>
        ${sel.cut ? `<p class="sub">Roots ${fmt((sel.root || 0) * 100)}% formed. Cuttings drink through their leaves until roots grow, so keep the air humid and the light gentle.</p>` : `<p class="sub">${st.lvl === 'good' ? 'Roots are filling the plug. Pot it up now or it will stall.' : 'Pot it up when roots fill the plug, or earlier into a small pot.'}</p>`}
        ${sel.health > 0 && !sel.cut ? tpBtns(sel.id) : ''}
        <div class="row wrap">${window.PLANT3D && PLANT3D.ok && sel.health > 0 ? `<button class="btn ghost sm" data-ninsp="${sel.id}">${ic('search')} Inspect</button>` : ''}<button class="btn ghost sm" data-nrm="${sel.id}">${sel.health > 0 ? 'Discard' : 'Remove'}</button></div></div>`;
    }
    const domeCtl = D ? `<div class="lrow"><span class="lic">${ic('drop')}</span><span class="ltx"><b>Humidity dome</b><small>${esc(D.name)}</small></span><span class="seg">${[['off', 'Off'], ['vent', 'Vented'], ['on', 'Sealed']].map(([k, n]) => `<button class="${N.domeMode === k ? 'on' : ''}" data-ndome="${k}">${n}</button>`).join('')}</span></div>${N.domeMode === 'vent' ? `<div class="lrow"><span class="lic">${ic('wind')}</span><span class="ltx"><b>Vents open</b><small>${D.vent ? 'twist vents' : 'lid propped open'}</small></span><span class="seg">${[0.25, 0.5, 0.75].map(v => `<button class="${Math.abs(N.vent - v) < 0.01 ? 'on' : ''}" data-nvent="${v}">${v * 100}%</button>`).join('')}</span></div>` : ''}` : '';
    const lightCtl = L ? `<div class="lrow"><span class="lic">${ic('sun')}</span><span class="ltx"><b>${esc(L.name)}</b><small>hours of light per day</small></span><span class="seg">${[16, 18, 20, 24].map(h => `<button class="${N.hours === h ? 'on' : ''}" data-nhours="${h}">${h}</button>`).join('')}</span></div>${L.dim ? `<div class="lrow"><span class="lic">${ic('gauge')}</span><span class="ltx"><b>Dimmer</b><small>about ${fmt(L.ppfd * N.dimP / 100 * (N.tent ? 1.15 : 1))} PPFD · cuttings 100–200, seedlings 200–350</small></span><span class="seg">${[30, 60, 100].map(v => `<button class="${N.dimP === v ? 'on' : ''}" data-ndim="${v}">${v}%</button>`).join('')}</span></div>` : ''}` : '';
    const ctl = domeCtl || lightCtl ? `<h3>Controls</h3><div class="list">${domeCtl}${lightCtl}</div>` : '';
    const cutFrom = MAIN.plants.map(p => [MAIN, p]).concat(GW().plants.map(p => [GW(), p])).filter(([, p]) => p.health > 0);
    const cuts = `<h3>Take cuttings <small>clones keep the mother's genetics</small></h3><div class="list">${cutFrom.length ? cutFrom.map(([W, p]) => { const S = SIM.species(p.sp), why = NURSERY.canCut(W, p); return `<div class="lrow"><span class="lic">${ic(W.outdoor ? 'leaf' : 'thermo')}</span><span class="ltx"><b>${esc(pName(p, S))}</b><small>${W.outdoor ? 'garden spot' : 'tent site'} ${p.slot + 1} · ${why ? esc(why) : `roots in about ${NURSERY.cloneDays(S)} days${N.gel > 0 ? ' · rooting gel ready' : ''}`}</small></span><button class="btn sm ${why ? 'ghost' : 'pri'}" data-ncut="${W.outdoor ? 'g' : 'r'}:${p.id}" ${why ? 'disabled' : ''}>${ic('scissors')} Cut</button></div>`; }).join('') : '<p class="sub">Grow a plant in the tent or garden first. Take cuttings while it is in veg.</p>'}</div>`;
    const gear = nursGear(true);
    return head + `<div id="nfinds">${findsCard()}</div>` + tips + cells + detail + ctl + `<div id="nbreed">${XU ? XU.trialCard() : ''}${mroomCard()}<div id="nhunt">${huntCard()}</div></div>` + cuts + gear;
  }
  /* ----- mother and father room ----- */
  let mrSel = 0;
  function mroomCard() {
    if (!window.MROOM) return '';
    const R = MROOM.get(MAIN), T = MROOM.tier(MAIN);
    if (!T) return `<h3>Mother room <small>keep your best plants forever</small></h3><div class="list">${row({ icon: 'sprout', title: 'Set up a mother room', sub: 'Keeps mothers and fathers in veg on its own. Cuttings and pollen on tap.', right: 'from ' + money(MROOM.TIERS[0].cost), rtone: 'price', data: { mrsheet: 1 } })}</div>`;
    const cells = Array.from({ length: T.n }, (_, i) => {
      const s = R.slots[i]; if (!s) return `<button class="ncell empty" data-mrsheet="1">${ic('plus')}<small>Keep a plant</small></button>`;
      const st = MROOM.status(MAIN, s);
      return `<button class="ncell ${st.lvl}" data-mrsel="${i}">${nThumb(s.pl)}<b>${s.role === 'father' ? '♂' : '♀'} ${esc(pName(s.pl, SIM.species(s.sp)))}</b><small>${esc(st.txt)}</small></button>`;
    }).join('');
    return `<h3>${esc(T.name)} <small>${R.slots.length}/${T.n} · ${money(R.slots.length * MROOM.UPKEEP * 7)}/wk upkeep</small></h3><div class="ncells">${cells}</div>`;
  }
  function mroomSheet() {
    const R = MROOM.get(MAIN), T = MROOM.tier(MAIN), nx = MROOM.nextTier(MAIN), up = MROOM.upgradeCost(MAIN);
    const upBtn = nx ? `<div class="lrow"><span class="lic">${ic('sprout')}</span><span class="ltx"><b>${T ? 'Upgrade to ' : ''}${esc(nx.name)}</b><small>${nx.n} sites · ${esc(nx.desc)}</small></span><button class="btn sm pri" data-mrbuy="1" ${MAIN.money >= up ? '' : 'disabled'}>${money(up)}</button></div>` : '';
    if (!T) return `${sheetHead('sprout', 'Mother room', 'Keeps plants in veg on its own: light, water, feed and trims are automatic.')}
      <div class="list">${upBtn}</div><p class="sub">Keep a mother to take cuttings any time. Keep a father to make pollen when you want it: he never pollinates anything on his own.</p>`;
    const slot = (s, i) => {
      const st = MROOM.status(MAIN, s), S = SIM.species(s.sp), act = [];
      const b = (attr, label, why, cls) => `<button class="btn sm ${why ? 'ghost' : cls || 'pri'}" data-${attr}="${i}" ${why ? 'disabled' : ''}>${label}</button>`;
      if (s.role === 'mother') act.push(b('mrcut', `${ic('scissors')} Cutting`, MROOM.canCut(MAIN, s)));
      if (s.role === 'mother' && BREED.kind(S) === 'canna') act.push(b('mrfem', `♀ Pollen · $${BREED.REV_COST}`, MROOM.canFem(MAIN, s), 'ghost'));
      if (s.role === 'father') act.push(b('mrpol', `${ic('drop')} Collect pollen`, MROOM.canPoll(MAIN, s)));
      return `<div class="card mrs ${mrSel === i ? 'on' : ''}"><div class="mrh">${nThumb(s.pl)}<div><b>${s.role === 'father' ? '♂ Father' : '♀ Mother'} · ${esc(s.name)}</b><small>${esc(S.name)} · ${esc(st.txt)}</small></div></div>
        <div class="row wrap">${act.join('')}<button class="btn sm ghost" data-mrrm="${i}">Remove</button></div></div>`;
    };
    const cand = MAIN.plants.map(p => [MAIN, p]).concat(GW().plants.map(p => [GW(), p]), NW().plants.map(p => [NW(), p])).filter(([, p]) => p.health > 0 && !p.cut);
    const free = R.slots.length < T.n;
    return `${sheetHead('sprout', esc(T.name), `${R.slots.length}/${T.n} sites · ${money(MROOM.UPKEEP * 7)} a week per plant`)}
      ${R.slots.map(slot).join('') || '<p class="sub">Empty. Keep one of your plants below.</p>'}
      ${free ? `<h4 class="lh">Keep a plant <small>a cutting goes into the room</small></h4><div class="list tight">${cand.length ? cand.map(([W, p]) => { const S = SIM.species(p.sp), why = MROOM.canKeep(MAIN, p), r = p.sex === 'm' ? 'father' : 'mother'; return `<div class="lrow"><span class="lic">${ic(W === MAIN ? 'thermo' : W.outdoor ? 'leaf' : 'tray')}</span><span class="ltx"><b>${esc(pName(p, S))}</b><small>${why ? esc(why) : `as a ${r}`}</small></span><button class="btn sm ${why ? 'ghost' : 'pri'}" data-mrkeep="${W === MAIN ? 't' : W.outdoor ? 'g' : 'n'}:${p.id}" ${why ? 'disabled' : ''}>Keep</button></div>`; }).join('') : '<p class="sub">Grow something first.</p>'}</div>` : ''}
      ${nx ? `<div class="list">${upBtn}</div>` : ''}`;
  }
  // nursery gear: in the nursery you see what you own (to switch on and off); the shop lists everything to buy
  function nursGear(ownedOnly) {
    const N = NW();
    const list = NURSERY.GEAR.filter(g => g.cost || g.id !== 'cups').filter(g => !ownedOnly || (g.slot === 'gel' ? N.gel > 0 : NURSERY.owns(N, g.id))).map(g => {
      const own = g.slot === 'gel' ? N.gel > 0 : NURSERY.owns(N, g.id), using = N.tray === g.id || N.dome === g.id || N.light === g.id || (g.id === 'mat' && N.mat) || (g.id === 'stent' && N.tent);
      const btn = g.slot === 'gel' ? `<button class="btn sm pri" data-nbuy="${g.id}" ${MAIN.money >= g.cost ? '' : 'disabled'}>${N.gel > 0 ? N.gel + ' left · ' : ''}${money(g.cost)}</button>` : own ? `<button class="btn sm ${using ? 'pri' : 'ghost'}" data-nbuy="${g.id}">${using ? (g.slot === 'tray' || g.slot === 'dome' ? 'In use' : 'On') : g.slot === 'tray' || g.slot === 'dome' ? 'Use' : 'Off'}</button>` : `<button class="btn sm pri" data-nbuy="${g.id}" ${MAIN.money >= g.cost ? '' : 'disabled'}>${money(g.cost)}</button>`;
      return `<div class="lrow"><span class="lic ${using ? 'good' : ''}">${ic({ tray: 'tray', dome: 'drop', mat: 'thermo', light: 'sun', tent: 'tent', gel: 'flask' }[g.slot])}</span><span class="ltx"><b>${esc(g.name)}</b><small>${esc(g.desc)}</small></span>${btn}</div>`;
    }).join('');
    if (!ownedOnly) return `<p class="sub">Trays, domes, heat mats and lights for starting seeds and rooting cuttings. Switch them on and off in the Nursery.</p>${list}`;
    return `<h3>Your propagation gear</h3><div class="list">${list || '<p class="sub">Only the seed-starting cups so far.</p>'}</div><button class="btn ghost wide" data-shopat="nurs">${ic('box')} Shop nursery gear</button>`;
  }
  const nMed = () => { const m = byId(EQUIPMENT.media, pickMed); return m && m.kind !== 'hydro' ? pickMed : 'coco'; };
  let sowQ = '';
  function sowList() {
    const N = NW(), free = NURSERY.cap(N) - N.plants.length, list = filterPlants(sowQ ? 'all' : pickCat, sowQ).filter(s => !s.start || s.raw).slice(0, 60); // nursery stock (grafted trees, suckers, rooted cuttings) is planted straight out; their seeds and bare cuttings start here
    return list.map(s => closed(s) ? `<button class="sowr lk" data-pinfo="${s.id}"><div class="sowt"><b>${esc(s.name)}</b><small>${esc(traitLine(s) || s.latin || '')}</small></div>${lockPill(s)}</button>` : `<div class="sowr"><div class="sowt"><b>${esc(s.name)}</b><small>${esc(traitLine(s) || s.latin || '')}</small></div><div class="sowa"><button class="btn sm ghost nabout" data-pinfo="${s.id}" aria-label="About ${esc(s.name)}" >${ic('info')} About</button><span class="sowp">${(BREED.seedOpts(s) || [{ k: '', cost: s.seedCost }]).filter(o => !s.start || o.raw).map(o => `<button class="btn sm ${o.k === 'fem' ? 'ghost' : 'pri'}" data-nsow="${s.id}" data-nseed="${o.k}" ${free > 0 && MAIN.money >= (gifted(s, o.k) ? 0 : o.cost) + 0.5 ? '' : 'disabled'}>${o.k ? (o.k === 'fem' ? '♀ ' : o.k === 'reg' ? (BREED.kind(s) === 'canna' ? 'Reg ' : o.name + ' ') : o.name.split(' ').pop() + ' ') : 'Sow '}${gifted(s, o.k) ? `gift ×${gifted(s, o.k)}` : '$' + fmt(o.cost + 0.5, o.cost % 1 ? 2 : 1)}</button>`).join('')}</span></div></div>`).join('') || '<p class="sub">No match.</p>';
  }
  function sowBody() {
    const N = NW(), free = NURSERY.cap(N) - N.plants.length;
    return `<p class="sub sowfree">${free > 0 ? `${free} free cell${free === 1 ? '' : 's'} in the tray. Each seed comes with a 50¢ plug.` : 'The tray is full. Pot a start up first, or get a bigger tray.'}</p>
      <input id="sowq" class="search" type="search" placeholder="Search plants" value="${esc(sowQ)}" autocomplete="off">
      ${sowQ ? '' : catBar(pickCat, 'pcat')}
      ${vaultRows(free > 0, 'nvault')}
      ${!sowQ && pickCat === 'Cannabis' ? wildHow() : ''}
      <div class="sowlist" id="sowlist">${sowList()}</div>`;
  }
  function sheetSow() {
    const N = NW(), free = NURSERY.cap(N) - N.plants.length;
    return `${sheetHead('tray', 'Sow seeds', `${free} free cell${free === 1 ? '' : 's'} · seed plus a plug`)}${sowBody()}`;
  }
  const CAL_IDS = ['tomato_cherry', 'pepper_cayenne_jalapeno', 'pepper_chinense_habanero_orange', 'eggplant_eggplant_black_beauty', 'cucumber_cucumber_marketmore_76', 'squash_zucchini_black_beauty', 'squash_pepo_pumpkin_small_sugar', 'corn_corn_golden_bantam', 'melon_watermelon_sugar_baby', 'bean_bean_provider', 'pea_pea_sugar_snap', 'lettuce_butter', 'lettuce_butter_lettuce_romaine_parris_island', 'basil_genovese_kale_lacinato_dinosaur', 'basil_genovese', 'strawberry_dn', 'root_carrot_nantes', 'root_potato_yukon_gold', 'root_garlic_hardneck', 'cannabis_photo_blue_dream', 'cannabis_auto_northern_lights_auto'];
  function sheetCal() {
    const W = GW(), C = GARDEN.climate(W), m0 = Math.floor(GARDEN.doy(W) / 30.42) % 12;
    const list = CAL_IDS.map(id => PLANTS.find(p => p.id === id)).filter(Boolean);
    const cell = (sz, m) => { const st = sz.starts[m], f = sz.fits[m]; return `<i class="cc ${st ? 'go' : f === 'ok' ? 'grow' : f}" title="${GARDEN.MONTHS[m]}"></i>`; };
    return `${sheetHead('clock', 'Planting calendar', esc(C.name))}<p class="lead">When each crop can go outside here and finish its season in the open. Green: plant out. Pale green: it grows, but planted now it won't finish before the weather turns. Blue: frost. Grey: too cold. Orange: too hot.</p>
      <div class="cal"><div class="calh"><span></span>${GARDEN.MONTHS.map((m, i) => `<b class="${i === m0 ? 'now' : ''}">${m[0]}</b>`).join('')}</div>
      ${list.map(S => { const sz = GARDEN.season(W, S, m0 * 30.42 + 10); return `<div class="calr"><span>${esc(shortName(S))}</span>${GARDEN.MONTHS.map((_, m) => cell(sz, m)).join('')}</div>`; }).join('')}</div>
      <p class="sub">Start tender crops in the Nursery a few weeks before the green months, then harden them off. Every plant in the shop list shows its own season while you pick it for the garden.</p>`;
  }
  function sheetClimate() {
    const W = GW(), C = GARDEN.climate(W), si = GARDEN.sunInfo(W);
    return `${sheetHead('sun', esc(C.name), C.short)}<p class="lead">${esc(C.note)}</p>
      <div class="specs"><div><span>Latitude</span><b>${Math.abs(C.lat)}° ${C.lat >= 0 ? 'N' : 'S'}</b></div><div><span>Day length now</span><b>${fmt(si.dl, 1)} h</b></div><div><span>Noon sun</span><b>${fmt(si.noonEl)}° up</b></div><div><span>Typical daily light</span><b>${fmt(si.avgDLI)} mol/m²</b></div></div>
      ${sec('How the sun works here', `The sun's height and the day length come from your latitude and the date. Near the equator days stay close to 12 hours all year, so short-day plants (cannabis, chrysanthemums, some peppers) flower almost as soon as they are old enough, and autoflowers or long-day crops behave normally. Far from the equator, summer days are long (big vegetative growth) and autumn's shortening days trigger flowering. Clouds cut the light by up to three quarters; rain days are darker still.`)}
      <div class="ssec"><h4>Season</h4><p class="sub">It is ${esc(GARDEN.MONTHS[Math.floor(GARDEN.doy(W) / 30.42) % 12])} in your garden.</p>${W.plants.length ? '' : `<label class="f" for="gstart">Start the garden in</label><select id="gstart">${GARDEN.MONTHS.map((m, i) => `<option value="${i}" ${i === Math.floor(GARDEN.doy(W) / 30.42) % 12 ? 'selected' : ''}>${m}</option>`).join('')}</select>`}<button class="btn ghost wide" data-info="gcal">${ic('clock')} Planting calendar</button></div>
      <div class="ssec"><h4>Move your garden</h4><select id="gclim">${GARDEN.CLIMATES.map(c => `<option value="${c.id}" ${c.id === C.id ? 'selected' : ''}>${esc(c.name)} · ${esc(c.short)}</option>`).join('')}</select><p class="sub">${W.plants.length ? 'Harvest or remove the garden plants first.' : 'Pick where your garden is. Weather, sun and pests follow the real climate.'}</p></div>`;
  }
  function gEff(x) {
    const e = x.eff || {}, o = [];
    if (e.shade != null) o.push(['Light blocked', fmt(e.shade * 100) + '%'], ['Leaf cooling', `about ${fmt(e.cool * 2 + e.shade * 4, 1)} °C at noon`], ['Light spread', e.diffuse > 1.1 ? 'diffuses (reaches lower leaves)' : 'direct']);
    if (e.heat) o.push(['Warmth by day', '+' + e.heat + ' °C']); if (e.frost) o.push(['Frost protection', e.frost + ' °C']); if (e.rain) o.push(['Rain kept off', fmt(e.rain * 100) + '%']); if (e.wind) o.push(['Wind reduced', fmt(e.wind * 100) + '%']); if (e.light && e.light < 1) o.push(['Light passed', fmt(e.light * 100) + '%']);
    if (e.evap) o.push(['Evaporation cut', fmt(e.evap * 100) + '%'], ['Soil temperature', (e.soilT > 0 ? '+' : '') + e.soilT + ' °C'], ['Rain splash (disease) blocked', fmt((e.splash || 0) * 100) + '%']);
    if (e.npk) o.push(['N-P-K-Ca (relative)', e.npk.join('-')], ['Releases over', e.days + ' days']);
    if (e.days && e.pest) { o.push(['Lasts', e.days + ' days']); for (const k in e.pest) o.push([GARDEN.PESTS[k].name, '−' + fmt(e.pest[k] * 100) + '%']); for (const k in (e.dis || {})) o.push([{ pm: 'Powdery mildew', mold: 'Grey mould', blight: 'Blight' }[k], '−' + fmt(e.dis[k] * 100) + '%']); }
    else if (e.pest) for (const k in e.pest) o.push([GARDEN.PESTS[k].name, (e.pest[k] >= 0 ? '−' : '+') + fmt(Math.abs(e.pest[k]) * 100) + '%']);
    if (e.air) o.push(['Airflow', `+${fmt(e.air, 1)}${e.under ? ` (×${e.under} under a greenhouse)` : ''}`]); if (e.solar) o.push(['Power', 'solar, sunny hours only']); else if (e.watts) o.push(['Power', `${e.watts} W · about ${money(e.watts * 24 * 30 / 1000 * 0.15)} a month`]);
    if (e.humidCut) o.push(['Greenhouse damp removed', fmt(e.humidCut * 100) + '%']); if (e.heatCut) o.push(['Greenhouse heat vented', fmt(e.heatCut * 100) + '%']); if (e.mistcool) o.push(['Cooling on dry days', 'up to ' + e.mistcool + ' °C']); if (e.dry) o.push(['Pots dry faster', '+' + fmt(e.dry * 100) + '%']);
    if (e.guard) o.push(['Stops night raids', fmt(e.guard * 100) + '%']);
    if (x.kit && window.SIM && SIM.KIT) for (const k in x.kit) { const d = SIM.KIT[k][x.kit[k]]; if (!d) continue; if (k === 'tie') o.push(['LST', `+${fmt(d.tops * 100)}% yield, plant ${fmt((1 - d.h) * 100)}% shorter`]); if (k === 'sup' && (d.bloom || d.fruit || d.vine)) o.push(['Support', `+${fmt((d.bloom || d.fruit || d.vine) * 100)}% ${d.bloom ? 'buds' : 'fruit'}`]); if (k === 'cut') o.push(['Healing', `soft stems ${d.soft < 1 ? fmt((1 - d.soft) * 100) + '% faster' : fmt((d.soft - 1) * 100) + '% slower'}, woody ${d.wood < 1 ? fmt((1 - d.wood) * 100) + '% faster' : fmt((d.wood - 1) * 100) + '% slower'}`]); }
    if (e.auto) o.push(['Automatic watering', fmt(e.auto * 100) + '%']); if (e.timer) o.push(['Timer', e.rainskip ? 'skips rainy days' : 'yes']); if (e.pollin) o.push(['Pollination', '+' + fmt(e.pollin * 100) + '%']); if (e.drain) o.push(['Drainage', (e.drain > 0 ? '+' : '') + fmt(e.drain * 100) + '%']);
    return o;
  }
  // tent gear pluses and minuses: hand-written for gear, worked out from the numbers for fans and spaces
  function gearPM(kind, x) {
    if (kind === 'g') { const pm = (EQUIPMENT.gearPM || {})[x.id]; const P = pm ? pm[0].slice() : [], M = pm ? pm[1].slice() : []; const tk = { shears: ['cut', 'snips'], ties: ['tie', 'ties'], lstpegs: ['tie', 'pegs'], plantwire: ['tie', 'wire'], twistties: ['tie', 'twist'], yoyo: ['sup', 'yoyo'], tcage: ['sup', 'cage'] }[x.id]; if (tk && SIM.KIT) { const d = SIM.KIT[tk[0]][tk[1]]; if (tk[0] === 'tie') P.push(`LST: +${fmt(d.tops * 100)}% yield, plant ${fmt((1 - d.h) * 100)}% shorter`); if (tk[0] === 'cut') P.push(`Cuts heal ${fmt((1 - d.soft) * 100)}% faster on soft stems`); } return [P, M]; }
    if (kind === 'f') return [[`${x.cfm} CFM of exhaust`].concat(x.ec ? ['EC motor: quiet, smooth speed, about 40% less power'] : []), x.ec ? [] : ['AC motor: louder, steps in speed, more power']];
    if (kind === 't') { const cur = SIM.tent(G); if (x.id === cur.id) return [[], []]; const P = [], M = []; if (x.slots > cur.slots) P.push(`${x.slots - cur.slots} more plant sites`); if (x.slots < cur.slots) M.push(`${cur.slots - x.slots} fewer plant sites`); if (x.h > cur.h) P.push(`${x.h - cur.h} cm more headroom for tall plants`); if (x.hv) P.push('Built-in climate control'); if (x.w * x.d > cur.w * cur.d * 1.3 && !x.hv) M.push('Bigger air volume to heat, cool and dry'); if (x.slots > cur.slots) M.push('Every new site needs its own light'); return [P, M]; }
    return [[], []];
  }
  // pluses and minuses, shown on every item card
  function pmBlock([P, M]) { return P.length || M.length ? `<div class="pmgrid">${P.length ? `<div class="step good"><b>Pluses</b><ul>${P.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''}${M.length ? `<div class="step warn"><b>Minuses</b><ul>${M.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''}</div>` : ''; }
  function gVs(x) { // compare with what you already use in the garden
    const W = GW(), e = x.eff || {};
    if (x.cat === 'air') { const E = GARDEN.effects(W), st = GARDEN.structOf(W), add = e.air * (st ? (e.under || 1) : (e.under ? 0.5 : 1)), on = GARDEN.own(W, x.id) && !GARDEN.isOff(W, x.id), cur = E.fanAir + E.solarAir - (on ? add : 0);
      if (on) return `<div class="step good"><b>Running now</b><p>It adds ${fmt(add, 1)} of your ${fmt(cur + add, 1)} fan airflow${st ? ` under your ${esc(st.name.toLowerCase())}` : ''}: wet leaves dry ${fmt(((1 + cur + add) / (1 + cur) - 1) * 100)}% faster than without it.</p></div>`; return `<div class="step info"><b>vs your airflow now</b><p>Fans ${fmt(cur, 1)} → ${fmt(cur + add, 1)}${st ? ` under your ${esc(st.name.toLowerCase())}` : ' in the open air'}. Wet leaves dry ${fmt(((1 + cur + add) / (1 + cur) - 1) * 100)}% faster, so ${(add > 0.4 ? 'clearly ' : '')}less mould and mildew after rain.${!st && e.under ? ' Made for greenhouses: about half as useful in the open.' : ''}</p></div>`; }
    if (x.cat === 'guard' && e.guard && GARDEN.own(W, x.id)) { const E = GARDEN.effects(W); return `<div class="step good"><b>Guarding your garden</b><p>All your guards together stop ${fmt(E.guard * 100)}% of night raids: ${E.guardBy.map(esc).join(', ')}.</p></div>`; }
    if (x.cat === 'guard' && e.guard) { const E = GARDEN.effects(W), g1 = 1 - (1 - E.guard) * (1 - e.guard); return `<div class="step info"><b>vs your guards now</b><p>Night raids stopped ${fmt(E.guard * 100)}% → ${fmt(g1 * 100)}%. ${E.guardBy.length ? 'You have: ' + E.guardBy.map(esc).join(', ') + '.' : 'Right now nothing stops animals getting at your plants.'}</p></div>`; }
    if (x.cat === 'shade') { const cur = W.cells[focus] && W.cells[focus].shade ? GARDEN.ITEM(W.cells[focus].shade) : null, p = W.plants.find(q => q.slot === focus), env = p ? SIM.stageEnv(p) : null, noon = W.wx ? W.wx.clear : 1800, after = noon * (1 - e.shade);
      return `<div class="step ${env && after < env.ppfd[0] ? 'warn' : 'info'}"><b>vs ${cur ? esc(cur.name) : 'full sun'} on pot ${focus + 1}</b><p>Clear-noon sun ${fmt(noon)} PPFD becomes about ${fmt(after)}${cur ? ` (now ${fmt(noon * (1 - cur.eff.shade))})` : ''}.${env ? ` ${esc(shortName(SIM.species(p.sp)))} likes ${env.ppfd[0]}–${env.ppfd[1]} and scorches above about ${fmt(env.ppfd[2] * 1.8)} once hardened. ${after < env.ppfd[0] ? 'Too dark for it at this stage: growth slows.' : after > env.ppfd[2] * 1.8 ? 'Still a lot of sun at noon.' : 'A good fit.'}` : ''}</p></div>`; }
    if (x.cat === 'cover' && (e.heat || e.rain)) { const cur = GARDEN.structOf(W); return `<div class="step info"><b>vs ${cur ? esc(cur.name) : 'open air'}</b><p>${e.heat != null ? `Daytime warmth ${cur ? '+' + (cur.eff.heat || 0) : '+0'} → +${e.heat || 0} °C. ` : ''}Frost ${cur ? cur.eff.frost || 0 : 0} → ${e.frost || 0} °C. Rain kept off ${fmt((cur ? cur.eff.rain || 0 : 0) * 100)}% → ${fmt((e.rain || 0) * 100)}%. Light ${fmt((cur ? cur.eff.light || 1 : 1) * 100)}% → ${fmt((e.light || 1) * 100)}%.${(e.heat || 0) >= 5 && GARDEN.climate(W).hi[6] > 30 ? ' In a hot climate this traps heat: vent it or pair with shade.' : ''}</p></div>`; }
    if (e.pest) { const E = GARDEN.effects(W), ks = Object.keys(e.pest).filter(k => GARDEN.PESTS[k]); if (!ks.length) return ''; return `<div class="step info"><b>vs your current protection</b><p>${ks.map(k => `${GARDEN.PESTS[k].name}: ${fmt(E.pest[k] * 100)}% → about ${fmt((1 - (1 - E.pest[k]) * (1 - Math.max(0, e.pest[k]))) * 100)}%`).join(' · ')}</p></div>`; }
    return '';
  }
  /* ----- companion plants: compact help / hurt chips ----- */
  const CCOL = { marigold: '#e8821c', nasturtium: '#e0561c', basilc: '#4f9a34', borage: '#5f86d8', lavenderc: '#8a6cc8', alyssum: '#eeeeea', dill: '#d8c43a', chivesc: '#e6e6dc', phacelia: '#8c84d6', sunflower: '#f0b828', lemongrassc: '#8fb07a', tansy: '#e0b020', buckwheat: '#f0e2e2' };
  const cWhy = c => esc(c.why.map(o => o.t).join(' · ') || 'Little effect on this plant');
  function compChip(c, kind) { const id = c.id.replace('comp_', ''); return `<button class="cchip ${kind}" data-info="gi:${c.id}" title="${cWhy(c)}"><i style="--cc:${CCOL[id] || '#9c9'}"></i>${esc(GARDEN.compShort(c.id))}<em>${kind === 'hurt' ? '▼' : kind === 'tip' ? '+' : '▲'}</em></button>`; }
  function compStrip(p, W) { // owned companions that help (best 3) or hurt this plant; if none help, two it would like
    W = W || GW(); if (!window.GARDEN || !GARDEN.compFor || hard()) return '';
    const all = GARDEN.compFor(W, p, true), own = id => GARDEN.own(W, id), help = all.filter(c => own(c.id) && c.rel === 'help').slice(0, 3), hurt = all.filter(c => own(c.id) && c.rel === 'hurt');
    const tip = help.length ? [] : all.filter(c => !own(c.id) && c.rel === 'help').slice(0, 2);
    if (!help.length && !hurt.length && !tip.length) return '';
    return `<div class="cstrip" title="Companion plants">${ic('sprout')}${help.map(c => compChip(c, 'help')).join('')}${hurt.map(c => compChip(c, 'hurt')).join('')}${tip.map(c => compChip(c, 'tip')).join('')}</div>`;
  }
  function compCount(x) { const W = GW(); if (!W || !W.plants.length) return ''; let up = 0, dn = 0; for (const p of W.plants) { const r = GARDEN.compRel(x, SIM.species(p.sp)).rel; if (r === 'help') up++; else if (r === 'hurt') dn++; } return up || dn ? `<span class="ccount">${up ? `<em class="up">▲${up}</em>` : ''}${dn ? `<em class="dn">▼${dn}</em>` : ''}</span>` : ''; }
  function compVs(x) {
    const W = GW(), rows = W.plants.map(p => ({ p, c: GARDEN.compRel(x, SIM.species(p.sp)) })), cl = GARDEN.CLASH[x.id.replace('comp_', '')];
    const chips = rows.map(({ p, c }) => `<span class="cchip ${c.rel === 'help' ? 'help' : c.rel === 'hurt' ? 'hurt' : 'mid'}" title="${cWhy(c)}">${esc(shortName(SIM.species(p.sp)))}<em>${c.rel === 'hurt' ? '▼' : c.rel === 'help' ? '▲' : '·'}</em></span>`).join('');
    const why = [...new Set(rows.flatMap(({ c }) => c.why.filter(o => o.v > 0).slice(0, 2).map(o => o.t)))].slice(0, 3);
    return `<div class="step ${rows.some(r => r.c.rel === 'hurt') ? 'warn' : 'info'}"><b>Next to your plants</b>${chips ? `<div class="cstrip">${chips}</div>` : '<p>Nothing planted outside yet.</p>'}${why.length ? `<p>${why.map(esc).join(' · ')}</p>` : ''}${cl ? `<p>▼ ${esc(cl.why)}: it slows their growth a little.</p>` : ''}<p class="sub">You'll see it planted round the patio and beside the plants it helps.</p></div>`;
  }
  function sheetGItem(id) {
    const x = GARDEN.ITEM(id), W = GW(), n = (W.items || {})[id] || 0, br = GARDEN.BR[x.brand], cat = GARDEN.CATS.find(c => c[0] === x.cat), lk = !G.opt.sandbox && (x.tier || 1) > level() ? x.tier : 0;
    const specs = gEff(x);
    return `${sheetHead(cat ? cat[2] : 'leaf', esc(x.name), `${br ? `<span class="brand" style="--bc:${br[1]}">${esc(br[0])}</span> ` : ''}${esc(cat ? cat[1] : '')}`)}
      <p class="lead">${esc(x.desc)}</p>
      ${specs.length ? `<div class="specs">${specs.map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('')}</div>` : ''}
      ${pmBlock(GARDEN.prosCons(x))}
      ${x.cat === 'companion' ? compVs(x) : ''}${gVs(x)}
      ${x.cat === 'air' ? sec('How to use it', 'Fans run on their own once bought. Switch each one on or off in the Garden panel under Airflow.') : GARDEN.TOGGLE(x) ? sec('How to use it', 'It goes on as soon as you buy it. Take it off or put it back in the Garden panel under Protection, for example fleece off on warm days.') : x.cat === 'guard' ? sec('How to use it', 'Works on every plant in the garden from the moment you buy it. The garden diary tells you when it kept an animal out.') : x.kit ? sec('How to use it', 'It joins your training kit and works in the tent and the garden. Pick which tool a technique uses in its card in the Train tab.') : ''}
      ${x.slot ? sec('How to use it', x.cat === 'shade' ? 'Pick it for any pot in the Garden panel. One cloth can cover each pot.' : x.cat === 'mulch' ? 'Choose it for a pot in the Garden panel. One bag mulches one pot.' : 'Top-dress a pot from the Garden panel. Organic feeds need warm, moist soil and soil life to release; they act slowly and are hard to overdo.') : x.spray ? sec('How to use it', `Tap ${x.bene ? 'Release' : 'Spray'} in the Garden panel. One ${x.bene ? 'release' : 'spray'} protects all four pots for about ${x.eff.days} days, fading toward the end.${x.bene ? ' Insecticides like pyrethrin, spinosad or soap kill them.' : ''}`) : x.cat === 'light' ? sec('How to use it', `Choose it under Garden lights in the Site & weather panel.${x.eff.mode === 'extend' ? ' Set a day length: the lights come on at sunset and stay on until the day reaches it.' : ' It lights up for an hour at midnight.'} Switch it off when you want short-day plants like cannabis to flower. Uses ${x.eff.watts} W while on.`) : sec('How it works', 'Works as soon as you own it. Covers stack: one greenhouse or shelter, plus fleece, nets and windbreaks.')}
      <div class="sbuy">${lk ? `<p class="sub lockmsg">${ic('lock')} Unlocks at grower level ${lk}.</p>` : ''}${n ? `<span class="pill good">${x.uses > 1 || x.spray ? n + ' left' : 'Owned'}</span>` : ''}${!n || x.uses ? `<button class="btn pri wide" data-gbuy="${id}" ${G.money >= x.cost && !lk ? '' : 'disabled'}>Buy${x.uses > 1 ? ` (${x.uses} uses)` : ''} for ${money(x.cost)}</button>` : ''}</div>`;
  }
  // the garden shop: four groups, then a category, then short sub-lists; each row says what it is good and bad at
  const GCAT_NOTE = { shade: 'Per pot: cuts the midday sun for seedlings, greens and scorch-prone plants.', cover: 'Greenhouses warm and keep rain off; fleece and nets go on and off from the Garden panel.', air: 'Fans dry leaves after rain and on still nights: less mould and mildew. They dry pots and cost power.', light: 'Lights after dusk hold short-day plants in veg.', water: 'Ways to water while you are busy or away.', mulch: 'Per pot: holds moisture, sets soil temperature, stops splash.', bed: 'For the whole garden: drainage and root room.', feed: 'Per pot: slow organic food released over weeks.', pest: 'Sprays for an outbreak. One spray covers every pot for days.', bene: 'Living pest control. Insecticides kill them.', guard: 'Without these, animals raid fruit, dig up seedlings and drag off small plants at night, most of all while you are away.', wild: 'Bring in pollinators, and gear for frost nights.', support: 'Ties, stakes, cages and nets for training and holding plants up. Each one trains differently.', tool: 'Cutters heal cuts at different speeds; meters show what you cannot see.', companion: 'Planted around the patio: they help some plants and hurt others.' };
  const COVER_SUB = [['Greenhouses & frames', x => (x.eff.heat || 0) >= 2.5], ['Rain & wind', x => /umbrella|shelter|hail|windbreak/.test(x.id)], ['Frost cloth', x => /fleece|wall_o/.test(x.id)], ['Nets & mesh', x => /insect_mesh|bird_net|butterfly_net/.test(x.id)]];
  function gardenShop() {
    const W = GW(), grp = GARDEN.GROUPS.find(g => g[3].includes(gCat)) || GARDEN.GROUPS[0];
    const seg = `<div class="seg gseg">${GARDEN.GROUPS.map(g => `<button data-gcat="${g === grp ? gCat : g[3][0]}" class="${g === grp ? 'on' : ''}">${ic(g[2])}<span>${g[1]}</span></button>`).join('')}</div>`;
    const chips = `<div class="chipbar">${grp[3].map(k => { const c = GARDEN.CATS.find(x => x[0] === k), n = GARDEN.owned(W, k).length; return `<button data-gcat="${k}" class="${gCat === k ? 'on' : ''}">${ic(c[2])} ${c[1]} <small>${n ? n + ' owned' : GARDEN.ITEMS.filter(x => x.cat === k).length}</small></button>`; }).join('')}</div>`;
    const rowG = x => { const n = (W.items || {})[x.id] || 0, lk = !G.opt.sandbox && (x.tier || 1) > level(), [P, M] = GARDEN.prosCons(x);
      return `<button class="lrow" data-info="gi:${x.id}">${brandDot(x.brand)}<span class="ltx"><b>${esc(x.name)}${x.tier > 1 ? ' ' + pill(x.tier >= 5 ? 'Pro' : 'Mid-range', x.tier >= 5 ? 'pro' : 'mid') : ''}</b><small>${esc(x.desc.split('. ')[0])}</small>${P.length || M.length ? `<small class="dl">${P[0] ? `<span class="delta up">▲ ${esc(P[0])}</span>` : ''}${M[0] ? `<span class="delta down">▼ ${esc(M[0])}</span>` : ''}</small>` : ''}</span>${x.cat === 'companion' ? compCount(x) : ''}<span class="lrt ${n ? '' : G.money >= x.cost ? 'price' : 'price dim'}">${n ? pill(x.uses > 1 || x.spray ? n + ' left' : 'Owned', 'good') : lk ? pill(`${ic('lock')} Level ${x.tier}`, '') : money(x.cost)}</span><span class="chev">›</span></button>`; };
    const list = GARDEN.ITEMS.filter(x => x.cat === gCat);
    let body;
    if (gCat === 'cover') { const seen = new Set(); body = COVER_SUB.map(([h, f]) => { const l = list.filter(x => !seen.has(x) && f(x)); l.forEach(x => seen.add(x)); return l.length ? `<h4 class="lh">${h}</h4>` + l.map(rowG).join('') : ''; }).join('') + (list.some(x => !seen.has(x)) ? `<h4 class="lh">Other</h4>` + list.filter(x => !seen.has(x)).map(rowG).join('') : ''); }
    else if (gCat === 'support') body = `<h4 class="lh">Ties</h4>${list.filter(x => x.kit && x.kit.tie && !x.kit.sup).map(rowG).join('')}<h4 class="lh">Stakes, cages and frames</h4>${list.filter(x => !(x.kit && x.kit.tie && !x.kit.sup)).map(rowG).join('')}`;
    else body = list.map(rowG).join('');
    return `${seg}${chips}<p class="sub">${esc(GCAT_NOTE[gCat] || '')}</p>${body}`;
  }
  /* ----- the Sun tab for a garden plant ----- */
  function sunView(p) { return `<div id="sunbox">${sunBody(p)}</div>`; }
  function sunLive() { const el = $('#sunbox'), p = sel(); if (!el || !p || sheetHold) return; const h = sunBody(p); if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; } }
  function sunBody(p) {
    const W = G, S = SIM.species(p.sp), env = SIM.stageEnv(p), si = GARDEN.sunInfo(W), c = W.cells[p.slot], sh = c.shade ? GARDEN.ITEM(c.shade) : null, wx = W.wx || {};
    const noon = W.wx ? Math.max(wx.clear, 1) : 1800, tough = 1.35 + 0.65 * Math.min(1, (p.sunH || 0) / 336), burn = env.ppfd[2] * tough;
    const clearNoon = GARDEN.sunInfo(W) && (() => { const C = GARDEN.climate(W); let m = 0; for (let h = 10; h <= 14; h++) m = Math.max(m, 2150 * Math.pow(Math.max(0, Math.sin(GARDEN.sunAt(C.lat, GARDEN.doy(W), h + 0.5).el)), 1.25)); return m; })();
    const rec = Math.max(0, Math.min(0.8, Math.ceil((1 - burn / clearNoon) * 10) / 10)), want = (env.ppfd[0] + env.ppfd[1]) / 2 * c.hours * 0.0036;
    const crit = S.photo && S.photo.critical, dayTxt = S.lifecycle === 'shortday' ? (c.hours <= crit ? `Days are ${fmt(c.hours, 1)} h, under its ${crit} h trigger: it will flower as soon as it is mature. To keep it in veg outdoors you would need longer days.` : `Days are ${fmt(c.hours, 1)} h, over its ${crit} h trigger: it stays in veg until the days shorten.`) : S.lifecycle === 'auto' ? 'Autoflowers ignore day length and flower on their own clock.' : S.lifecycle === 'head' ? 'Long, hot days push leafy crops to bolt.' : 'Day length matters little for this plant.';
    const shades = GARDEN.owned(W, 'shade');
    return `<div class="list">
      ${row({ icon: 'sun', title: `Sun on the plant now: ${fmt(p.ppfd)} PPFD`, sub: `${sky(wx)[1]}${sh ? ` · under ${esc(sh.name)}` : ' · full sun'}${hard() ? '' : ' · '}${idealTxt(p, 'ppfd', `likes ${env.ppfd[0]}–${env.ppfd[1]}, scorches above about ${fmt(burn)} (hardened ${fmt(Math.min(100, (p.sunH || 0) / 3.36))}%)`)}`, tone: gTone(p.ppfd > burn ? 'bad' : p.lit && p.ppfd < env.ppfd[0] ? 'warn' : 'good'), data: { info: 'stat:ppfd' } })}
      ${row({ icon: 'clock', title: `Yesterday's light: ${fmt(p.dli, 1)} mol/m²`, sub: guided() ? `About ${fmt(want)} suits this stage.` : 'Daily light integral', tone: gTone(p.dli < want * 0.6 ? 'warn' : ''), data: { info: 'stat:dli' } })}
      ${row({ icon: 'sun', title: `Day length ${fmt(c.hours, 1)} h`, sub: hard() ? 'Sunrise to sunset today' : dayTxt, data: { info: 'gclim' } })}
    </div>
    <h3>Shade for this pot</h3>
    ${guided() ? `<div class="step ${rec > (sh ? sh.eff.shade : 0) + 0.15 ? 'warn' : 'info'}"><b>${rec ? `About ${fmt(rec * 100)}% shade at midday` : 'No shade needed'}</b><p>A clear noon here gives about ${fmt(clearNoon)} PPFD. ${rec ? `This plant handles about ${fmt(burn)} once hardened off, so ${fmt(rec * 100)}% shade cloth keeps it out of the burn zone. Lower shade gives more growth if it copes.` : 'Full sun is within what it handles.'} Seedlings and new transplants need extra shade for a week or two while they harden off.</p></div>` : ''}
    <label class="lrow">${ic('sun')}<span class="ltx"><b>Shade cloth</b><small>${shades.length ? 'Pick one you own' : 'Buy shade cloth in the garden shop'}</small></span><select data-gshade="${p.slot}"><option value="">None</option>${shades.map(x => `<option value="${x.id}" ${c.shade === x.id ? 'selected' : ''}>${esc(x.name.replace(' shade cloth', ''))}</option>`).join('')}</select></label>
    ${shades.length ? '' : `<button class="btn ghost wide" data-gshop="shade">Shop shade cloth</button>`}`;
  }
  /* ---------- Inspect: full-screen realistic plant ---------- */
  let insp = null;
  function inspKey(p) { return [Math.floor(p.ageH / 12), p.stage, Math.round(p.health / 10), JSON.stringify(p.train), p.prune, p.harvests, Object.keys(p.stress).join()].join('|'); }
  const inspP = () => insp && (G.plants.find(x => x.id === insp.id) || (MAIN.nursery && nStart(insp.id)));
  function openInspect(p) {
    sflag('inspected'); if (window.DAILY) DAILY.bump('inspect');
    if (!window.PLANT3D || !PLANT3D.ok) { toast('Inspect needs WebGL, which this browser has turned off.', 'warn'); return; }
    const el = $('#inspect'), S = SIM.species(p.sp), still = !!(MAIN.opt && MAIN.opt.still) || matchMedia('(prefers-reduced-motion:reduce)').matches;
    el.hidden = false; el.className = 'inspect' + (still ? ' still' : ''); insp = { id: p.id, key: inspKey(p), view: 'whole' };
    if (!el.querySelector('.hx-svg')) {
      el.insertAdjacentHTML('beforeend', `<svg class="hx-svg" aria-hidden="true"><g class="hx-rule"><path class="a"/><path class="t"/><text></text></g>${['pheno', 'health', 'soil', 'time'].map(k => `<g class="hx-ln ${k}"><path/><circle class="o" r="7"/><circle class="d" r="2.5"/></g>`).join('')}<g class="hx-lock"><g class="s"><path d="M-26 0A26 26 0 0 1 -8 -24.7M26 0A26 26 0 0 1 8 24.7"/><path class="b" d="M0 -33V-22M0 33V22M-33 0H-22M33 0H22"/></g><circle r="2.5"/></g></svg>
        <div class="hx-cos"></div><div class="hx-dial"><svg aria-hidden="true"></svg><div class="hx-nodes"></div><span class="hx-brg"></span></div><div class="hx-sheet"><span class="hx-edge"></span><div class="ihealth" hidden></div></div><div class="idisc"></div>`);
      const a = document.createElement('div'); a.className = 'iaroma'; el.insertBefore(a, el.querySelector('.hx-svg'));
      el.querySelector('.ihost').addEventListener('pointerdown', e => { const b = el.getBoundingClientRect(); inspTap = [e.clientX - b.left, e.clientY - b.top]; el.classList.add('used'); }, { passive: true });
      addEventListener('resize', () => { if (insp) { inspDial(inspP()); inspPorts(); inspShift(); } });
    }
    el.querySelector('.iaroma').innerHTML = ''; el.querySelector('.idisc').innerHTML = '';
    el.querySelector('.ihealth').hidden = true; el.querySelector('.icard').hidden = true;
    el.classList.add('intro'); setTimeout(() => el.classList.remove('intro'), 1400); // the readouts animate in once, not on every refresh
    inspHead(p, S); inspDial(p); inspCos(p);
    clearInterval(airT); airT = setInterval(airTick, 350);
    if (!PLANT3D.inspectOpen(el.querySelector('.ihost'), p, S, leafCard, { still })) { closeInspect(); toast('Inspect could not start on this device.', 'warn'); return; }
    PLANT3D.inspectTrack(inspTrack); PLANT3D.inspectScan(); inspPorts(); handBar();
    inspDiscover(p);
  }
  /* ----- v1.39 the Inspect HUD: nothing sits in a box. Four readouts are pinned to the plant itself with live leader lines,
     a ruler stands beside it, and the camera views ride a dial at the bottom that turns with the plant ----- */
  function inspHead(p, S) { $('#inspect .ititle').innerHTML = `<b>${esc(pName(p, S))}</b><small>${esc(stName(p))} · ${p.slot == null || !G.plants.includes(p) ? 'nursery' : `site ${p.slot + 1}`} · ${p.nodes} nodes</small>`; }
  // a gauge of 24 short segments, open at the bottom
  function hxRing(v, inner) {
    let on = '', off = ''; const n = 24, v1 = Math.max(0, Math.min(1, v || 0));
    for (let i = 0; i < n; i++) { const a = (-225 + (i + 0.5) * 270 / n) * Math.PI / 180, c = Math.cos(a), q = Math.sin(a), d = `M${(28 + c * 21).toFixed(1)} ${(28 + q * 21).toFixed(1)}L${(28 + c * 26).toFixed(1)} ${(28 + q * 26).toFixed(1)}`; if ((i + 0.5) / n <= v1) on += d; else off += d; }
    return `<span class="hx-ring"><svg viewBox="0 0 56 56" aria-hidden="true"><path class="off" d="${off}"/><path class="on" d="${on}"/></svg><i>${inner}</i></span>`;
  }
  function inspSoil(p) { const r = p.rz || {}, wf = r.cap ? r.water / r.cap : 0; return { wf, tone: wf < 0.22 ? 'bad' : wf < 0.35 ? 'warn' : 'good', word: p.mk === 'hydro' ? (wf < 0.3 ? 'Low' : 'Topped up') : wf < 0.15 ? 'Bone dry' : wf < 0.3 ? 'Drying' : wf < 0.6 ? 'Moist' : wf < 0.85 ? 'Wet' : 'Soggy' }; }
  function inspSigns(p) { const Y = RENDER.computeSym(p, SIM.species(p.sp)); return { Y, rows: ISIGNS.filter(([k]) => (Y[k] || 0) > 0.12).sort((a, b) => (Y[b[0]] || 0) - (Y[a[0]] || 0)) }; }
  function inspCos(p) {
    const box = $('#inspect .hx-cos'); if (!box) return;
    const S = SIM.species(p.sp), I = phInfo(p), W = inspSoil(p), n = p.health > 0 ? inspSigns(p).rows.length : 0, day = Math.floor(p.ageH / 24) + 1;
    const HC = hard() && p.health > 0, ht = HC ? '' : p.health > 70 ? (n ? 'warn' : 'good') : p.health > 40 ? 'warn' : 'bad'; if (hard()) W.tone = '';
    const fl = S.yield.part === 'flower' && p.stage === 'flower' && S.photo && S.photo.flowerDays ? p.stageH / (S.photo.flowerDays * 24) : null;
    const co = (k, attr, cls, ring, lab, b, em) => `<button class="hx-co ${k} ${cls}" ${attr}>${ring}<span class="hx-tx"><small>${lab}</small><b>${b}</b>${em ? `<em>${em}</em>` : ''}</span></button>`;
    let ph = '';
    if (I) {
      const [cls, tier] = phTier(I), n1 = I.all.length, tot = n1 + I.locked.length, Lo = loudNow(p, I.S), X = Lo && scentNow(p, I.S);
      const nose = Lo ? `<span class="iph-nose lv${Lo.lv}" style="--sc:${scCol(X.prof)}">${loudBars(Lo.lv)}${esc(Lo.word)} nose</span>` : `${n1} of ${tot} traits`;
      ph = co('pheno', 'data-iphen="1" aria-label="Phenotype details"', cls, hxRing(tot ? n1 / tot : 1, ic(cls === 'rare' ? 'star' : 'dna')), esc(tier.split(' · ')[0].replace('★ ', '')) + (cls === 'rare' ? ' phenotype' : ''), esc(I.c.name), nose);
    }
    box.innerHTML = ph
      + co('health', 'data-ihealth="1"', ht, HC ? hxRing(0, ic('eye')) : hxRing(p.health / 100, `${fmt(Math.max(0, p.health))}`), HC ? 'Look' : 'Health', HC ? 'Tap a leaf' : p.health <= 0 ? 'Dead' : n ? `${n} sign${n > 1 ? 's' : ''}` : 'Clean', '')
      + co('soil', 'data-isoil="1"', W.tone, hxRing(W.wf, `${fmt(W.wf * 100)}`), p.mk === 'hydro' ? 'Reservoir' : 'Soil', W.word, '')
      + co('time', 'data-itime="1"', '', hxRing(fl == null ? p.stageH / 24 / (SIM.stageEnv(p).days || 1e9) : fl, `${day}`), 'Day', esc(stName(p)), '');
    if (insp) insp.cm = fmt(p.height);
  }
  // camera dial: the views sit on a big arc; its ticks turn with the plant
  const IVICO = { whole: '<path d="M12 21V7M12 13c-4 0-6-2-6-5 4 0 6 2 6 5zM12 10c0-4 2-6 6-6 0 4-2 6-6 6zM8 21h8"/>', canopy: '<path d="M12 12c-3-2-3-6 0-9 3 3 3 7 0 9zM12 12c2-3 6-3 9 0-3 3-7 3-9 0zM12 12c3 2 3 6 0 9-3-3-3-7 0-9zM12 12c-2 3-6 3-9 0 3-3 7-3 9 0z"/>', under: '<path d="M3 9c3-5 15-5 18 0M6 9c1 3 3 3 4 0M14 9c1 3 3 3 4 0M12 21v-9M9 15l3-3 3 3"/>', stem: '<path d="M10 3c0 7-1 10-3 14M14 3c0 7 1 10 3 14M4 18h16M11 9l-4-3M13 12l4-3"/>', buds: '<path d="M12 3c3 2 4 4 3 6 2 1 3 3 2 5 1 2-1 5-5 5s-6-3-5-5c-1-2 0-4 2-5-1-2 0-4 3-6zM12 19v3M9 11l3 2 3-2M9 15l3 2 3-2"/>' };
  function inspDial(p) {
    const el = $('#inspect .hx-dial'); if (!el || !p) return;
    const w = innerWidth, h = innerHeight, low = h < 520, views = Object.entries(IVIEWS).filter(([k]) => k !== 'buds' || p.stage === 'flower' || p.stage === 'fruit');
    const R = low ? 1500 : w < 700 ? 540 : 760, H = low ? 84 : 132, top = low ? 24 : 34, cx = w / 2, cy = top + R, gap = Math.min(w < 700 ? 82 : 104, (w - 64) / (views.length - 1 || 1));
    el.style.height = H + 'px'; let tk = '', tb = '';
    if (!low) for (let i = 0; i < 180; i++) { const a = i * 2 * Math.PI / 180, c = Math.cos(a), q = Math.sin(a), l = i % 5 ? 6 : 12, r = R - 58, d = `M${(c * r).toFixed(1)} ${(q * r).toFixed(1)}L${(c * (r - l)).toFixed(1)} ${(q * (r - l)).toFixed(1)}`; if (i % 5) tk += d; else tb += d; }
    const x1 = gap * (views.length - 1) / 2, sp = Math.min(w / 2 + 20, x1 + 150), pt = x => `${(cx + x).toFixed(1)} ${(cy - Math.sqrt(R * R - x * x)).toFixed(1)}`;
    const sv = el.querySelector('svg'); sv.setAttribute('viewBox', `0 0 ${w} ${H}`);
    sv.innerHTML = `<defs><linearGradient id="hxfade" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".22" stop-color="#fff"/><stop offset=".78" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><mask id="hxm" maskUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${H}"><rect x="${cx - sp}" width="${sp * 2}" height="${H}" fill="url(#hxfade)"/></mask></defs><g mask="url(#hxm)"><path class="arc" d="M${pt(-sp)}A${R} ${R} 0 0 1 ${pt(sp)}"/><g transform="translate(${cx} ${cy})"><g class="tk"><path d="${tk}"/><path class="b" d="${tb}"/></g></g></g>`;
    el.querySelector('.hx-nodes').innerHTML = views.map(([k, v], i) => { const x = -x1 + i * gap, y = cy - Math.sqrt(R * R - x * x); return `<button class="hx-nd${insp.view === k ? ' on' : ''}" data-iview="${k}" aria-label="${v[4]}" style="left:${(cx + x).toFixed(1)}px;top:${y.toFixed(1)}px;--i:${i}"><i><svg viewBox="0 0 24 24" aria-hidden="true">${IVICO[k]}</svg></i><span>${v[5]}</span></button>`; }).join('');
  }
  let hxP = {}; // where each readout's leader line starts
  let hxT = 0;
  function inspPorts(again) {
    const el = $('#inspect'), o = el.getBoundingClientRect(); hxP = {};
    el.querySelectorAll('.hx-co').forEach(c => { const b = c.querySelector('.hx-ring').getBoundingClientRect(), t = c.querySelector('.hx-tx').getBoundingClientRect(), k = ['pheno', 'health', 'soil', 'time'].find(q => c.classList.contains(q)), left = b.left + b.width / 2 < o.width / 2; hxP[k] = { x: (left ? t.right : t.left) - o.left, y: b.top + b.height / 2 - o.top, d: left ? 1 : -1, rx: b.left + b.width / 2 - o.left, ry: (k === 'soil' || k === 'time' ? b.top + 4 : b.bottom - 4) - o.top, vis: c.offsetParent !== null }; });
    if (insp && insp.last) inspTrack(insp.last);
    clearTimeout(hxT); if (!again) hxT = setTimeout(() => { if (insp) inspPorts(true); }, 1000); // measured again once the readouts have finished moving in
  }
  function inspTrack(T) {
    if (!insp) return; insp.last = T;
    const el = $('#inspect'), P = { pheno: T.top, health: T.leaf, soil: T.pot, time: T.base };
    for (const k in P) {
      const g = el.querySelector('.hx-ln.' + k), a = hxP[k], q = P[k], on = a && a.vis && q && q.on && (T.up || k === 'soil' || k === 'time'); g.classList.toggle('off', !on); if (!on) continue;
      const sx = a.x + a.d * 6, dx = q.x - sx, dy = q.y - a.y, m = Math.min(Math.abs(dy), Math.abs(dx) * 0.7), kx = q.x - Math.sign(dx) * m, L = Math.max(1, Math.hypot(q.x - kx, dy)); // flat run out of the gauge, then one angled drop, stopping at the marker's edge
      if (dx * a.d < 14) { const ex = q.x - a.rx, ey = q.y - a.ry, s = Math.sign(ey) || 1, vy = a.ry + s * Math.max(0, Math.abs(ey) - Math.abs(ex)), l2 = Math.max(1, Math.hypot(ex, q.y - vy)); g.firstChild.setAttribute('d', `M${a.rx.toFixed(1)} ${a.ry.toFixed(1)}V${vy.toFixed(1)}L${(q.x - ex / l2 * 7).toFixed(1)} ${(q.y - (q.y - vy) / l2 * 7).toFixed(1)}`); } // the mark is behind the label: leave from the gauge, not through the words
      else g.firstChild.setAttribute('d', `M${sx.toFixed(1)} ${a.y.toFixed(1)}H${kx.toFixed(1)}L${(q.x - (q.x - kx) / L * 7).toFixed(1)} ${(q.y - dy / L * 7).toFixed(1)}`);
      g.querySelectorAll('circle').forEach(c => { c.setAttribute('cx', q.x.toFixed(1)); c.setAttribute('cy', q.y.toFixed(1)); });
    }
    const ru = el.querySelector('.hx-rule'), hgt = T.base.y - T.crown.y, rOn = T.up && T.box && T.crown.on && T.base.on && hgt > 30; ru.classList.toggle('off', !rOn);
    if (rOn) { const x = Math.max(16, T.side.x - 10), n = Math.max(2, Math.min(20, Math.round(hgt / 14))); let t = ''; for (let i = 0; i <= n; i++) t += `M${x.toFixed(1)} ${(T.crown.y + hgt * i / n).toFixed(1)}h${i % 5 ? 4 : 9}`; ru.querySelector('.a').setAttribute('d', `M${x.toFixed(1)} ${T.crown.y.toFixed(1)}V${T.base.y.toFixed(1)}`); ru.querySelector('.t').setAttribute('d', t); const tx = ru.querySelector('text'); tx.setAttribute('x', x.toFixed(1)); tx.setAttribute('y', (T.crown.y - 7).toFixed(1)); if (tx.textContent !== insp.cm + ' cm') tx.textContent = insp.cm + ' cm'; }
    const lk = el.querySelector('.hx-lock'); lk.classList.toggle('on', !!(T.pick && T.pick.on)); if (T.pick) lk.setAttribute('transform', `translate(${T.pick.x.toFixed(1)} ${T.pick.y.toFixed(1)})`);
    const deg = ((T.yaw * 180 / Math.PI) % 360 + 360) % 360, tk = el.querySelector('.hx-dial .tk'); if (tk) tk.setAttribute('transform', `rotate(${deg.toFixed(1)})`);
    el.querySelector('.hx-brg').innerHTML = `${String(Math.round(deg) % 360).padStart(3, '0')}°<i>×${T.zoom.toFixed(1)}</i>`;
  }
  // slide the plant into the space the open readout leaves free
  function inspShift() { const op = !$('#inspect .ihealth').hidden, cd = !$('#inspect .icard').hidden, side = innerWidth > 860 || innerHeight < 520; PLANT3D.inspectShift(op && side ? Math.min(0.25, 210 / innerWidth) : cd && side ? -Math.min(0.16, 170 / innerWidth) : 0, op && !side ? 0.25 : cd && !side ? 0.08 : 0); }
  function inspPanel(mode) {
    const el = $('#inspect'), hp = el.querySelector('.ihealth'), p = inspP(); if (!hp || !p) return;
    const was = hp.hidden ? '' : imode; hp.hidden = !mode; el.classList.toggle('open', !!mode); el.classList.add('used');
    if (mode) { imode = mode; hp.innerHTML = inspHealth(p); if (was !== mode) { hp.scrollTop = 0; hp.classList.remove('in'); void hp.offsetWidth; hp.classList.add('in'); } inspCard(false); el.querySelectorAll('.idc').forEach(x => x.remove()); el.classList.remove('disc'); }
    inspShift(); inspPorts();
  }
  function inspCard(on) { const el = $('#inspect'); el.querySelector('.icard').hidden = !on; el.classList.toggle('card', on); if (!on) PLANT3D.inspectPicked(false); inspShift(); inspPorts(); }
  const inspTabs = m => `<div class="ihd"><nav>${[['pheno', 'Pheno', 'data-iphen'], ['health', hard() ? 'Look' : 'Health', 'data-ihealth'], ['soil', 'Soil', 'data-isoil'], ['time', 'Timeline', 'data-itime']].map(([k, n, a]) => `<button class="${k === m ? 'on' : ''}" ${a}="1">${n}</button>`).join('')}</nav><button class="hx-x" data-ihealth="0" aria-label="Close">${HXX}</button></div>`;
  const HXX = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  function inspSoilView(p) {
    const W = inspSoil(p); if (hard()) W.tone = ''; const sn = window.PHENO ? PHENO.senses(p, SIM.species(p.sp), G) : [], soil = (sn.find(q => q[0] === 'Soil and roots') || [])[1];
    return inspTabs('soil') + `<div class="hx-big ${W.tone}">${hxRing(W.wf, fmt(W.wf * 100))}<div><b>${W.word}</b><small>${p.mk === 'hydro' ? 'Reservoir level' : 'Finger in the pot'}</small></div></div><p>${esc(hard() ? String(soil || '').replace(' Water soon.', '') : soil || '')}</p>`;
  }
  let airT = 0, inspTap = null;
  const IVIEWS = { whole: [0.5, 0.28, 1, 0.5, 'Whole plant', 'Whole'], canopy: [0.6, 0.95, 0.55, 0.95, 'Canopy', 'Canopy'], under: [1.8, -0.05, 0.45, 0.32, 'Under the canopy', 'Under'], stem: [2.6, 0.05, 0.38, 0.12, 'Stem & base', 'Stem'], buds: [0.9, 0.32, 0.3, 0.88, 'Flowers & fruit', 'Buds'] };
  const ISIGNS = [
    ['n', 'Lower leaves yellowing from the bottom up', 'Nitrogen running low', 0.2], ['p', 'Dark, dull leaves with purple leaf stems', 'Phosphorus running low', 0.45],
    ['k', 'Leaf edges browning and crisp', 'Potassium running low', 0.5], ['ca', 'Rusty spots on newer leaves', 'Calcium or magnesium short', 0.75],
    ['salt', 'Burnt, clawed leaf tips', 'Too much fertiliser (salt build-up)', 0.8], ['heat', 'Top leaves cupping upward', 'Heat stress at the canopy', 0.95],
    ['light', 'Pale, bleached leaves right under the lamp', 'Too much light', 0.97], ['cold', 'Purple stems and slow growth', 'Too cold, especially at night', 0.3],
    ['wilt', 'Limp, drooping leaves', 'The pot is too dry', 0.6], ['over', 'Heavy, drooping leaves that feel full', 'Watered too often; roots short of air', 0.6],
    ['pm', 'White powder on leaves', 'Powdery mildew from humid, still air', 0.5]];
  /* ----- Inspect: the phenotype is the star. A hero card, a full pheno sheet, and a banner the first time each trait shows ----- */
  const PH_EXPL = {
    type: 'The indica–sativa balance in its genes. It sets leaflet width, node spacing and how far it stretches once flowering starts.',
    leaves: 'Leaflet width, finger count and fan size are inherited. Broad paddles go with short, dense plants; thin blades let light into tall ones.',
    'leaf colour': 'Leaf pigment genes. Colours that only show late are anthocyanins, unmasked as chlorophyll fades in the last weeks.',
    aroma: 'Its terpene chemotype: which aroma molecules its resin glands make. Sisters from one seed packet can smell completely different.',
    'bud structure': 'Calyx size and leaf-to-calyx ratio decide how dense the buds stack and how much trimming they need.',
    'pistil colour': 'Pistil pigment is genetic. It shows as the hairs age, so the colour arrives a few weeks into flower.',
    'bud colour': 'Anthocyanin genes. Purples, reds and blacks appear as it ripens and deepen with cool nights; a green pheno stays green whatever you do.',
    frost: 'Trichome density: how many resin glands it builds. Heavier frost means more resin, more potency and a louder nose.',
    density: 'How tightly the flowers stack. Dense buds weigh more but hold moisture; airy ones shrug off mould.',
    'keeper potential': 'It beats its sisters on several traits at once. Growers keep plants like this as mothers and take cuttings.',
    'growth habit': 'Branching pattern: how long the side branches run against the main stem (apical dominance). Training works with it, not against it.',
    'fruit shape': 'Fruit size and shape genes differ between seedlings of open-pollinated seed.',
    'leaf form': 'Leaf frill and how tightly the head closes are inherited.',
    'pod shape': 'Pod shape genes from both parents. Shape traits blend, so crosses land between the parents.',
    'ripe colour': 'Ripe colour follows real chilli genetics: red is dominant over yellow and orange, brown needs the chlorophyll-retainer gene.',
    'unripe colour': 'Unripe colour is its own gene: green or purple-black before the ripe colour takes over.',
    heat: 'Capsaicin genes. Heat is set by the plant, then pushed up a little by stress and dry spells.',
    'pod set': 'How many pods it sets compared with its sisters: an inherited vigour trait.',
    flavour: 'Fruit chemistry genes: sugars, acids and aroma volatiles.',
  };
  const phExpl = k => PH_EXPL[String(k).toLowerCase()] || 'Expressed by this plant’s own genes. Siblings from the same seed packet can show it differently.';
  function phInfo(p) {
    const S = SIM.species(p.sp); if (!window.PHENO) return null;
    const c = PHENO.card(p, S), hl = PHENO.hiddenList ? PHENO.hiddenList(p, S) : [];
    const mutOk = !(p.stage === 'seedling' && p.stageH < 144) && p.germ !== 0;
    const shown = (c.items || []).map(x => ({ key: 'tr:' + x.k, title: x.t.split(':')[0], txt: x.t.includes(':') ? x.t.slice(x.t.indexOf(':') + 1).trim() : x.t, why: x.k === 'aroma' && S.category !== 'Cannabis' ? 'Smell and flavour chemistry (sugars, acids and aroma compounds) differs from seedling to seedling.' : phExpl(x.k), kind: 'tr' }))
      .concat(hl.filter(t => t.seen).map(t => ({ key: 'hd:' + t.k, title: t.k, txt: t.v, why: 'A hidden trait: you only find out by growing it. ' + (t.k === 'Vigour' ? 'It sets how fast it grows next to its siblings, so a slow plant stays smaller at the same age.' : t.k === 'Size' ? 'It sets how tall it wants to get and how many nodes it stacks.' : 'It decides how this plant copes compared with its sisters.'), kind: 'hd', tone: t.tone })));
    const muts = mutOk ? (c.muts || []).map(m => ({ key: 'mu:' + m.k, title: m.name, txt: m.seen, why: m.why, kind: 'mu' })) : [];
    const rare = c.rare ? [{ key: 'ra:' + c.rare.k, title: c.rare.name, txt: c.rare.txt, why: `A rare phenotype: about one ${S.category === 'Cannabis' ? (S.wild ? 'seed in 10 from a wild lot' : 'bought seed in 20') : 'plant in 20'} shows it. Its harvest sells for about ${Math.round((c.rare.val - 1) * 100)}% more, and cuttings keep it.`, kind: 'ra' }] : [];
    const locked = (c.lock || []).map(l => ({ title: l.k, when: l.when })).concat(hl.filter(t => !t.seen).map(t => ({ title: t.k, when: t.when })));
    return { c, S, shown, muts, rare, locked, all: rare.concat(muts, shown) };
  }
  function phTier(I) {
    if (I.rare.length) return ['rare', '★ Rare · ' + I.rare[0].title];
    if (I.muts.length) return ['mut', 'Mutation · ' + I.muts[0].title];
    if (I.c.drift === 'none') return ['', 'True to type'];
    if (I.shown.some(s => /keeper/i.test(s.title))) return ['keep', 'Keeper'];
    return ['', I.c.drift === 'high' ? 'Unique pheno' : 'Seed-grown pheno'];
  }
  // v0.98 layered scent card. Only what could really be known shows: the plant's smell and a squeeze while it grows;
  // jar, grind and taste once a dried bud has been tried; terpene numbers only from a paid lab test (COA).
  const scDried = p => !!(p.ph && p.ph.dryAt && (MAIN.hour || 0) >= p.ph.dryAt);
  function scentNow(p, S) {
    if (!window.SCENT || !window.PHENO) return null;
    const rv = PHENO.reveal(p, S), canna = SCENT.isCanna(p, S);
    if (rv < (canna ? 2 : 1) || p.health <= 0) return null;
    const t = S.yield.part === 'flower' && p.stage === 'flower' && S.photo && S.photo.flowerDays ? p.stageH / (S.photo.flowerDays * 24) : 1;
    const prof = SCENT.of(p, S);
    if (!prof || (prof.kind === 'chilli' && p.stage !== 'fruit')) return null;
    const coaOk = canna && window.GENES && GENES.coaReady && GENES.coaReady(G, p) && p.lab.coa.terps;
    return { prof, p, o: { t, dried: scDried(p), coa: coaOk ? p.lab.coa.terps.slice(0, 6) : null, coaTot: coaOk ? p.lab.coa.terpTot : null } };
  }
  /* v1.23 aroma strength: a 5-bar meter and a word, so a loud plant is obvious at a glance */
  function loudNow(p, S) {
    if (!window.SCENT || !SCENT.loud) return null;
    S = S || SIM.species(p.sp); const X = scentNow(p, S); if (!X) return null;
    return SCENT.loud(p, S, X.prof.kind === 'canna' ? X.o.t : undefined);
  }
  const scCol = prof => (prof && prof.fam && prof.fam[0] && PHENO.TCOL && PHENO.TCOL[prof.fam[0]]) || (prof && prof.kind === 'chilli' ? '#e38a5a' : '#c9e8a8');
  function loudBars(lv) { return `<span class="lbars">${[0, 1, 2, 3, 4].map(i => `<i class="${i <= lv ? 'on' : ''}"></i>`).join('')}</span>`; }
  function loudHTML(Lo, canna, out, col) {
    if (!Lo) return '';
    const hint = (SCENT.LOUD_HINT[canna ? 'canna' : 'other'] || [])[Lo.lv] || '', h2 = canna && Lo.lv >= 3 && out ? 'outdoors, the neighbours will notice' : hint;
    return `<div class="scloud lv${Lo.lv}" style="--sc:${col || '#c9e8a8'}">${loudBars(Lo.lv)}<b>${esc(Lo.word)}</b><small>${esc(h2)}</small></div>`;
  }
  function loudBadge(p, S) { const Lo = loudNow(p, S); return Lo && Lo.lv >= 3 ? `<span class="loudb lv${Lo.lv}" style="--sc:${scCol(SCENT.of(p, S || SIM.species(p.sp)))}">${loudBars(Lo.lv)}${Lo.lv >= 4 ? 'Room-filling' : 'Loud'}</span>` : ''; }
  function scentHTML(X, full) {
    if (!X || !X.prof || !window.SCENT) return '';
    const sc = X.prof, o = X.o || {}, K = SCENT.layers(sc, o), col = k => (PHENO.TCOL && PHENO.TCOL[k]) || '#9fd0a0';
    const fams = sc.kind === 'canna' ? `<div class="scfam">${sc.fam.slice(0, o.dried ? 3 : 2).map((k, i) => `<span style="--c:${col(k)}" class="${i === 2 ? 'acc' : ''}">${esc(SCENT.famName(k))}${i === 2 ? ' <small>accent</small>' : ''}</span>`).join('')}</div>` : '';
    const open = K.rows.filter(r => r.v && (r.v.length || typeof r.v === 'string'));
    const rowH = r => `<div class="scrow"><small>${esc(r.lab)}</small><b>${esc(Array.isArray(r.v) ? r.v.join(' · ') : r.v)}</b></div>`;
    const locks = {}; K.rows.filter(r => r.lock).forEach(r => (locks[r.lock] = locks[r.lock] || []).push(r.lab));
    const lockH = full ? Object.entries(locks).map(([w, ls]) => `<p class="phlock sclock">${ic('lock')} <span><b>${esc(ls.join(', '))}</b> · ${esc(w)}</span></p>`).join('') : '';
    const terps = K.terps ? `<div class="scterp"><small>Terpenes · lab test${K.terpTot ? ` · ${(+K.terpTot).toFixed(1)}% total` : ''}</small>${K.terps.map(([n, v]) => `<div><span>${esc(n)}<em>${esc(SCENT.terpNote(n))}</em></span><i style="width:${Math.min(100, v / (K.terps[0][1] || 1) * 100).toFixed(0)}%"></i><b class="num">${(+v).toFixed(2)}%</b></div>`).join('')}</div>`
      : full && K.terpLock ? `<p class="phlock sclock">${ic('lock')} <span><b>Terpenes</b> · ${esc(K.terpLock)}</span></p>` : '';
    const live = X.p && sc.kind === 'canna' && !o.item && !o.dried;
    const dryBtn = full && live ? (X.p.ph.dryAt ? `<p class="sub scnote">A test bud is drying. Jar, grind and taste notes are ready on day ${Math.floor(X.p.ph.dryAt / 24) + 1}.</p>` : o.t >= 0.6 ? `<button class="btn ghost sm wide scdry" data-sctest="1">${ic('leaf')} Test-dry a small bud · ready in 3 days</button>` : '') : '';
    const whyH = full ? `<details class="scwhy"><summary>What each layer means</summary>${K.rows.map(r => `<p><b>${esc(r.lab)}</b> ${esc(r.why)}</p>`).join('')}${sc.kind === 'canna' ? `<p><b>Reads like</b> ${esc(SCENT.WHY.blend)}</p><p><b>Terpenes</b> ${esc(SCENT.WHY.terps)}</p>` : ''}</details>` : '';
    const linH = full && sc.lin && !o.item ? `<p class="sub sclin">${esc(SCENT.LIN[sc.lin] || '')}</p>` : '';
    let Lo = null; try { Lo = X.p && SCENT.loud ? SCENT.loud(X.p, SIM.species(X.p.sp), sc.kind === 'canna' ? o.t : undefined) : SCENT.fromS ? SCENT.fromS(sc.ls) : null; } catch (e) { }
    const jarOpen = o.item || (sc.kind === 'canna' && o.dried), pv = jarOpen ? sc : SCENT.live(sc, o.t == null ? 1 : o.t);
    const tasteOpen = K.rows.some(r => r.k === 'inh' && r.v);
    const paintH = Lo ? `${loudHTML(Lo, sc.kind === 'canna', G && G.outdoor && !o.item, scCol(sc))}<p class="scpaint">${esc(SCENT.paint(pv, Lo, jarOpen ? 'jar' : 'live'))}</p>${tasteOpen ? `<p class="scpaint taste">${esc(SCENT.paintTaste(sc, Lo, sc.kind === 'canna' ? 'smoke' : 'eat'))}</p>` : ''}` : '';
    return `<div class="scent${Lo ? ' lv' + Lo.lv : ''}">${paintH}${fams}${linH}${K.blend ? `<p class="scblend">Reads like <b>${esc(K.blend)}</b></p>` : ''}${open.map(rowH).join('')}${lockH}${full ? terps : ''}${full && !K.terps && K.comp ? `<p class="sub sccomp">Behind it: ${esc(K.comp)}</p>` : ''}${dryBtn}${whyH}</div>`;
  }
  function inspPheno(p) {
    const I = phInfo(p), head = inspTabs('pheno');
    if (!I) return head;
    const [cls, tier] = phTier(I), seen = new Set(p.phSeen || []);
    const row = x => `<div class="iptr ${x.kind}${x.tone ? ' ' + x.tone : ''}"><small>${esc(x.title)}${seen.has(x.key) ? '' : ' <em>new</em>'}</small><p>${esc(x.txt)}</p><p class="sub">${esc(x.why)}</p></div>`;
    const sc = scentNow(p, I.S);
    return head + `<div class="iphead ${cls}"><b>${esc(I.c.name)}</b><span>${esc(tier)}</span></div>`
      + (sc ? `<h5 class="iph5">Scent and flavour</h5>${scentHTML(sc, true)}` : '')
      + (I.rare.length || I.muts.length ? I.rare.concat(I.muts).map(row).join('') : '')
      + (I.shown.length ? `<h5 class="iph5">Expressed</h5>` + I.shown.map(row).join('') : `<p class="sub">Nothing to read yet. Traits show as the plant grows: shape in veg, aroma and colour in flower.</p>`)
      + (I.locked.length ? `<h5 class="iph5">Still hidden</h5>` + I.locked.map(l => `<div class="iptr lock"><small>🔒 ${esc(l.title)}</small><p class="sub">Shows ${esc(l.when)}</p></div>`).join('') : '')
      + `<p class="sub" style="margin-top:8px">${esc(I.c.why)}</p>`;
  }
  // the first time each trait shows, it is announced on screen and explained once
  function inspDiscover(p) {
    const I = phInfo(p); if (!I) return;
    const first = !p.phSeen; p.phSeen = p.phSeen || [];
    const fresh = I.all.filter(x => !p.phSeen.includes(x.key));
    if (!fresh.length) return;
    p.phSeen.push(...fresh.map(x => x.key));
    const box = $('#inspect .idisc'); if (!box) return;
    const token = insp; const show = fresh.slice(0, 3), more = fresh.length - show.length;
    const narrow = innerWidth <= 560 || innerHeight < 520, gap = 4800; // v1.31 phones: one small banner at a time, so the plant stays in view
    show.forEach((x, i) => setTimeout(() => {
      if (insp !== token || insp.hand || !$('#inspect .ihealth').hidden || !$('#inspect .icard').hidden) return; // a readout is open: the trait is listed there
      const d = document.createElement('button'); d.className = 'idc ' + x.kind + (narrow ? ' compact' : ''); d.dataset.iphen = '1';
      $('#inspect').classList.add('disc'); d.innerHTML = `<small>${x.kind === 'ra' ? '★ Rare phenotype' : x.kind === 'mu' ? 'Mutation' : first ? 'Trait expressed' : 'New trait expressed'}</small><b>${esc(x.title)}: ${esc(x.txt)}</b><p>${esc(x.why)}</p>${i === show.length - 1 && more > 0 ? `<p class="sub">+${more} more in the Pheno readout</p>` : ''}${narrow ? '<em class="idm">Tap for details</em>' : ''}`;
      box.appendChild(d); snd(x.kind === 'ra' || x.kind === 'mu' ? 'harvest' : 'tick');
      setTimeout(() => { d.classList.add('out'); setTimeout(() => { d.remove(); if (!box.childElementCount) { $('#inspect').classList.remove('disc'); inspPorts(); } }, 600); }, 4200);
    }, 700 + i * gap));
  }
  // aroma drifts up off the plant on its own: louder plants, more often
  function airTick() {
    if (!insp || document.hidden) return;
    const p = G.plants.find(x => x.id === insp.id) || (MAIN.nursery && nStart(insp.id)); if (!p || !window.PHENO || !PHENO.airNotes) return;
    const A = PHENO.airNotes(p, SIM.species(p.sp)); if (!A || !A.words.length) return;
    const now = performance.now(); if (now < (insp.nextAir || 0)) return;
    insp.nextAir = now + (5200 - A.loud * 3600) * (0.7 + Math.random() * 0.6);
    const lay = $('#inspect .iaroma'); if (!lay || lay.childElementCount > 2 + A.loud * 6) return;
    const bx = PLANT3D.inspectBox && PLANT3D.inspectBox(); if (!bx) return;
    const second = !insp.hand && A.second && Math.random() < 0.3, w = second ? A.second[Math.floor(Math.random() * A.second.length)] : A.words[Math.floor(Math.random() * A.words.length)];
    const top = bx.y0 + (bx.y1 - bx.y0) * 0.2, bot = bx.y0 + (bx.y1 - bx.y0) * 0.7, pad = (bx.x1 - bx.x0) * 0.15;
    wisp(lay, w, bx.x0 - pad + Math.random() * (bx.x1 - bx.x0 + pad * 2), top + Math.random() * (bot - top), second ? A.col2 : A.col, 0.6 + A.loud * 0.4, false, 0.8 + A.loud * 0.55);
  }
  function wisp(lay, w, x, y, col, o, quick, sz) {
    const d = document.createElement('span'); d.className = 'iwisp' + (sz > 1.2 ? ' big' : ''); d.textContent = w;
    d.style.cssText = `left:${Math.round(Math.max(40, Math.min(lay.clientWidth - 40, x)))}px;top:${Math.round(Math.max(90, y))}px;--c:${col};--o:${o.toFixed(2)};--s:${(sz || 1).toFixed(2)};--dx:${Math.round((Math.random() - 0.5) * 60)}px;--d:${quick ? 3.6 : 6 + Math.random() * 2}s`;
    lay.appendChild(d); d.addEventListener('animationend', () => d.remove());
  }
  function aromaPuff(x, y) { // squeeze a bud or rub a leaf: a burst of its smell where you touched
    const p = inspP(), lay = $('#inspect .iaroma'); if (!p || !lay || !window.PHENO || !PHENO.airNotes) return;
    const A = PHENO.airNotes(p, SIM.species(p.sp)); if (!A) return;
    const ws = A.words.concat(A.loud > 0.75 && A.second ? A.second.slice(0, 2) : []).slice(0, A.loud > 0.75 ? 5 : 3); // loud plants burst with more
    ws.forEach((w, i) => setTimeout(() => wisp(lay, w, x + (i - (ws.length - 1) / 2) * 46, y - 10 - i * 8, i >= 2 && A.col2 ? A.col2 : A.col, 0.95, true, 0.85 + A.loud * 0.5), i * 220));
  }
  let imode = 'health';
  // the plant's life so far: height and health by day, stage bands, and every event (training, stress, moves)
  const TL_COL = { seedling: '#7fa36b', veg: '#4f9a5a', stretch: '#b9a24a', flower: '#c07a3c', fruit: '#c0503c', bolt: '#9a6ab8' };
  function inspTimeline(p) {
    const HC = hard(), E = (p.tlE || []).filter(e => !HC || e[2] !== 'bad' || e[1] === 'Died'), t = p.tl || [], ev = E.slice().reverse(), head = inspTabs('time');
    if (t.length < 2) return head + `<p class="sub">Day ${Math.floor(p.ageH / 24)}. The timeline fills in as the days pass: one point per day, plus every training step${HC ? '' : ', stress'} and move.</p>`;
    const W = 300, H = 96, d0 = t[0][0], d1 = Math.max(d0 + 1, t[t.length - 1][0]), maxH = Math.max(10, ...t.map(r => r[1])), maxY = Math.max(1, ...t.map(r => r[3]));
    const x = d => ((d - d0) / (d1 - d0) * (W - 4) + 2).toFixed(1), y = (v, m) => (H - 4 - v / m * (H - 12)).toFixed(1);
    let bands = '', i0 = 0;
    for (let i = 1; i <= t.length; i++) if (i === t.length || t[i][4] !== t[i0][4]) { bands += `<rect x="${x(t[i0][0])}" y="0" width="${Math.max(1, x(t[Math.min(i, t.length - 1)][0]) - x(t[i0][0]))}" height="${H}" fill="${TL_COL[t[i0][4]] || '#666'}" opacity=".16"/>`; i0 = i; }
    const line = (k, m) => t.map((r, i) => (i ? 'L' : 'M') + x(r[0]) + ' ' + y(r[k], m)).join('');
    const marks = E.filter(e => e[2] !== 'bad' && e[0] >= d0).map(e => `<line x1="${x(e[0])}" x2="${x(e[0])}" y1="${H - 6}" y2="${H}" stroke="#e8e2d0" stroke-width="1.4"/>`).join('') + E.filter(e => e[2] === 'bad' && e[0] >= d0).map(e => `<circle cx="${x(e[0])}" cy="4" r="2.4" fill="#e0614a"/>`).join('');
    const last = t[t.length - 1], stages = [...new Set(t.map(r => r[4]))];
    const svg = `<svg class="tlsvg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${bands}${maxY > 1 ? `<path d="${line(3, maxY)}" fill="none" stroke="#e7c35a" stroke-width="1.6" stroke-dasharray="3 2"/>` : ''}<path d="${line(1, maxH)}" fill="none" stroke="#7fd08a" stroke-width="2"/>${HC ? '' : `<path d="${line(2, 100)}" fill="none" stroke="#e0614a" stroke-width="1.6" opacity=".85"/>`}${marks}</svg>`;
    const key = `<div class="tlkey"><span style="--c:#7fd08a">Height ${last[1]} cm</span>${HC ? '' : `<span style="--c:#e0614a">Health ${last[2]}%</span>`}${maxY > 1 ? `<span style="--c:#e7c35a">Yield ${last[3]} g</span>` : ''}</div><div class="tlkey">${stages.map(s => `<span class="st" style="--c:${TL_COL[s] || '#666'}">${esc(SIM.STAGE_NAME[s] || s)}</span>`).join('')}</div>`;
    const ICON = { act: '✂', bad: '!', stage: '◆', move: '➜' };
    const list = ev.length ? `<div class="tlev">${ev.slice(0, 60).map(e => `<div class="tle tl-${e[2]}"><small>Day ${e[0]}</small><i>${ICON[e[2]] || '•'}</i><span>${esc(e[1])}</span></div>`).join('')}</div>` : `<p class="sub">No training${HC ? '' : ', stress'} or moves yet.</p>`;
    return head + `<div class="tlrange"><small>Day ${d0}</small><small>Day ${d1}</small></div>` + svg + key + list;
  }
  function inspHealth(p) {
    if (imode === 'soil') return inspSoilView(p);
    if (imode === 'time') return inspTimeline(p);
    if (imode === 'pheno') return inspPheno(p);
    const { Y, rows } = inspSigns(p);
    if (p.health <= 0) return inspTabs('health') + `<p class="sub">This plant has died: brown, brittle leaves that crumble. Remove it from the Harvest tab to free the site.</p>`;
    if (hard()) { const gd = growDay(p); return inspTabs('health') + `<p>Tap any leaf, stem or bud for a close look. Compare the oldest leaves at the bottom with the newest at the top.</p><p class="sub">${fmt(p.height)} cm tall, ${p.nodes} nodes${gd == null ? '' : `, ${fmt(gd, 1)} cm a day lately`}. What you find is written in your grow log next to the readings; what it means is yours to work out.</p>`; }
    return inspTabs('health') + `${rows.length ? rows.map(([k, seen, cause, ty]) => `<button class="isign" data-ilook="${ty}"><span class="ib ${(Y[k] || 0) > 0.5 ? 'bad' : 'warn'}"></span><span><b>${esc(seen)}</b><small>${guided() ? esc(cause) : 'Tap to look closer'}${(Y[k] || 0) < 0.3 ? ' · faint' : ''}</small></span></button>`).join('') : `<p class="sub">No visible problems. Leaves are even in colour, firm and flat.</p>`}<p class="sub" style="margin-top:8px">${guided() ? 'Signs show on the plant before any warning appears.' : 'You see the signs, not the cause. Your notebook learns what they mean.'}</p>`;
  }
  function closeInspect() { if (window.PLANT3D && PLANT3D.ok) PLANT3D.inspectClose(); $('#inspect').classList.remove('open', 'card', 'disc'); clearInterval(airT); $('#inspect').classList.remove('hand'); $('#inspect').hidden = true; insp = null; renderCoach(); }
  function inspLive() {
    if (!insp || insp.busy || PLANT3D.inspectHandBusy()) return; // a stem is in the player's hand: nothing moves until it is tied or let go
    const p = inspP(); if (!p) { closeInspect(); return; }
    const k = inspKey(p), ck = [Math.round(p.health), Math.round((p.rz ? p.rz.water / p.rz.cap : 0) * 50), Math.floor(p.ageH / 24), Math.round(p.height)].join();
    if (ck !== insp.ck) { insp.ck = ck; inspCos(p); inspPorts(); if (imode === 'soil' && !$('#inspect .ihealth').hidden) $('#inspect .ihealth').innerHTML = inspHealth(p); }
    if (k !== insp.key) { if (insp.hand) { insp.hmsg = null; handBar(); } const st = insp.stage; insp.key = k; insp.stage = p.stage; PLANT3D.inspectUpdate(p); inspHead(p, SIM.species(p.sp)); if (st !== p.stage) inspDial(p); const hp = $('#inspect .ihealth'); if (!hp.hidden) hp.innerHTML = inspHealth(p); inspCos(p); inspPorts(); inspDiscover(p); }
  }
  /* ----- v1.57 hand training: pick a method, then cut or bend the 3D plant itself. PLANT3D finds the stem under the finger, SIM.hand does the deed ----- */
  const HTOOLS = {
    top: ['Top', 'Tap a ring to choose the cut.', '<circle cx="6" cy="18" r="2.6"/><circle cx="18" cy="18" r="2.6"/><path d="M8 16L17 4M16 16L7 4"/>', 'Topping is for the veg stage.'],
    pinch: ['Pinch', 'Tap a growing tip.', '<path d="M12 21v-8M12 13c-3-1-4-4-3-7M12 13c3-1 4-4 3-7M4 4l3 3M20 4l-3 3"/>', 'Pinching is for the veg stage.'],
    prune: ['Prune', 'Tap a branch to take it off.', '<path d="M8 21V3M8 14l8-6M13 5l6 6M19 5l-6 6"/>', 'Too far into flower to take branches off.'],
    leaf: ['Leaf', 'Tap the leaves you want gone.', '<path d="M12 21v-6M12 15C5 14 4 8 5 4c5 0 9 3 7 11zM12 15c5-1 7-4 7-8-4 0-7 2-7 8z"/>', ''],
    bend: ['Bend', 'Drag a stem to where you want it.', '<path d="M5 21c0-9 3-13 14-13M15 4l4 4-4 4"/>', 'The stems are too set to bend now.'],
  };
  const handCan = (p, t) => !!SIM.HAND[t](p);
  // why this plant can't be cut or bent yet: [short, longer, tools greyed out below]. null when it can
  function handWhy(p) {
    if (SIM.handOk(p)) return null;
    if (p.health <= 0) return ['This plant is dead.', 'There is nothing left to train.'];
    if (!SIM.handKind(p)) return ['Nothing to train here.', 'Microgreens are cut once, all together, at harvest.'];
    if (SIM.handKind(p) !== 'stem') return ['Too young to trim.', 'It can be trimmed once it leaves the seedling stage.', 1];
    return ['Too young to train.', `Top, pinch, prune and bend open once it leaves the seedling stage with at least 4 nodes. It has ${p.nodes || 0} now.`, 1];
  }
  const handFirst = p => SIM.handTools(p).find(t => handCan(p, t)) || SIM.handTools(p)[0]; // the tool that comes up first
  const handFor = k => ({ top: 'top', mainline: 'top', fim: 'pinch', lst: 'bend', supercrop: 'bend', scrog: 'bend', lollipop: 'prune', sucker: 'prune', pinch: 'pinch', defoliate: 'leaf' })[k]; // the hand tool that does the same job as a one-tap technique
  function handMenu(p) { closeInspect(); plantingSlot = null; G.sel = p.id; focus = p.slot; tab = 'plant'; if (G.outdoor) gardenSub = 'plant'; else tentSub = 'plant'; ptab = 'train'; drawer = true; view(); }
  function handBar() { // the tool row, and one line above it that says what a tap will do
    const el = $('#inspect'), p = inspP(), on = !!(insp && insp.hand && p); let bar = el.querySelector('.hx-hand'); el.classList.toggle('hand', on);
    const tb = el.querySelector('[data-hand="open"]'); if (tb) { tb.hidden = !p; tb.classList.toggle('dim', !!p && !SIM.handOk(p)); tb.classList.toggle('on', on); }
    if (!bar) { bar = document.createElement('div'); bar.className = 'hx-hand'; el.appendChild(bar); } if (!on) { bar.innerHTML = ''; return; }
    const why = handWhy(p); if (insp.hand === 'why' && !why) { handTool(handFirst(p)); return; }
    const tools = na => `<div class="hx-ht" role="toolbar" aria-label="Training tools">${Object.entries(HTOOLS).filter(([k]) => SIM.handTools(p).includes(k)).map(([k, t]) => `<button class="hx-nd${k === insp.hand ? ' on' : ''}${na || !handCan(p, k) ? ' na' : ''}" data-hand="${k}" aria-pressed="${k === insp.hand}"><i><svg viewBox="0 0 24 24" aria-hidden="true">${t[2]}</svg></i><span>${t[0]}</span></button>`).join('')}</div>`;
    if (why) { const menu = !why[2] && p.health > 0 && G.plants.includes(p) && (SIM.species(p.sp).training || []).some(k => SIM.TRAIN[k]);
      bar.innerHTML = `<div class="hx-hm" aria-live="polite"><b>${esc(why[0])}</b><small>${esc(why[1])}</small><div class="hx-ha">${menu ? '<button class="go" data-hand="menu">Training menu</button>' : ''}<button data-hand="open">Close</button></div></div>${why[2] ? tools(1) : ''}`; return; }
    const m = insp.hmsg || {}, T = HTOOLS[insp.hand], can = handCan(p, insp.hand);
    bar.innerHTML = `<div class="hx-hm ${m.tone || ''}" aria-live="polite"><b>${esc(m.b || (can ? T[1] : T[3]))}</b>${m.s ? `<small>${esc(m.s)}</small>` : ''}${m.bar != null ? `<span class="hx-str"><i style="width:${Math.min(100, m.bar * 80).toFixed(0)}%"></i></span>` : ''}<div class="hx-ha">${m.go ? `<button class="go" data-hand="go">${esc(m.go)}</button><button data-hand="no">${esc(m.no || 'Cancel')}</button>` : m.bar == null && insp.undo && insp.undo.length ? '<button data-hand="undo">Undo</button>' : ''}</div></div>
      ${tools()}`;
  }
  function handTool(t) { // null: put the tools away
    const p = inspP(); if (!insp || !p) return; if (insp.leafy) { insp.leafy = false; PLANT3D.inspectUpdate(p); }
    if (t && handWhy(p)) t = 'why';
    insp.hand = t; insp.hmsg = insp.hop = null; if (t) { inspPanel(null); inspCard(false); $('#inspect .idisc').innerHTML = ''; }
    PLANT3D.inspectHand(t && t !== 'why' && handCan(p, t) ? t : null, handEv); handBar(); if (!t) { inspDial(p); inspCos(p); inspPorts(); }
  }
  function handOpen(p, t) { openInspect(p); if (insp) handTool(t || handFirst(p)); }
  function handEv(e) {
    const p = inspP(); if (!insp || !p) return; const op = e.op;
    if (e.type === 'none') { insp.hmsg = insp.hop = null; handBar(); return; }
    if (e.type === 'leaf') { handDo(op); return; }
    if (e.type === 'bend') { const st = e.strain || 0, tone = st > 1 ? 'bad' : st > 0.8 ? 'warn' : 'good', w = st > 1 ? 'It will crease here' : st > 0.8 ? 'Getting stiff' : 'Bends easily';
      const h = $('#inspect .hx-hm'); if (insp.hmsg && insp.hmsg.bar != null && h && !insp.hmsg.go) { h.className = 'hx-hm ' + tone; h.querySelector('b').textContent = w; h.querySelector('.hx-str i').style.width = Math.min(100, st * 80) + '%'; } else { insp.hmsg = { b: w, bar: st, tone }; handBar(); } return; }
    insp.hop = op; snd('tap');
    if (e.type === 'held') { const st = e.strain || 0; insp.hmsg = { b: st > 1 ? 'Tie it here? The stem will crease.' : 'Tie it here?', s: 'Drag again to adjust.', bar: st, tone: st > 1 ? 'bad' : st > 0.8 ? 'warn' : 'good', go: 'Tie it', no: 'Let go' }; }
    else if (e.tie) insp.hmsg = { b: 'Take this tie off?', s: e.set ? 'The stem has set and keeps its shape.' : 'The stem springs back up.', go: 'Untie' };
    else { const pc = Math.max(1, Math.round((e.loss || 0) * 100)), off = `Takes off about ${pc}% of the plant.`;
      insp.hmsg = op.t === 'top' ? { b: e.free ? 'Cut the stem here?' : `Cut above node ${e.left}?`, s: `${off} Two shoots take over.`, go: 'Cut' } : op.t === 'pinch' ? { b: 'Pinch this tip?', s: 'Two to four uneven shoots, quicker to heal.', go: 'Pinch' } : { b: 'Remove this branch?', s: off, go: 'Remove' }; }
    handBar();
  }
  function handDo(op) {
    const p = inspP(); if (!insp || !p || !op) return; const leaf = op.t === 'leaf', u = hard() || story() ? null : snap([p]);
    if (op.t === 'pinch' || op.t === 'top') sflag('pinched');
    const run = () => {
      if (!insp) return; insp.busy = false; const r = SIM.hand(G, p, op); insp.hop = null;
      if (!r) { insp.hmsg = { b: 'That can’t be done right now.' }; PLANT3D.inspectHandCancel(); handBar(); return; }
      if (u) insp.undo = (insp.undo || []).concat([u]).slice(-12);
      snd({ top: 'top', pinch: 'top', prune: 'prune', leaf: 'defoliate', bend: r.crease ? 'bend' : 'tie', untie: 'tie' }[op.t]); buzz(r.crease ? 30 : 12);
      insp.key = inspKey(p);
      if (leaf) { insp.leafy = true; insp.leaves = (insp.leaves || 0) + 1; insp.hmsg = { b: `${insp.leaves} ${insp.leaves === 1 ? 'leaf' : 'leaves'} off` }; }
      else { const lit = p.train.hand.lit, sz = `${fmt(p.height)} cm tall${lit ? `, about ${fmt(lit)} tops reaching the light` : ''}`;
        insp.hmsg = { b: r.tear ? 'The stem tore a little.' : { top: 'Topped', pinch: `Pinched: ${r.k} shoots coming`, prune: 'Branch removed', bend: r.crease ? 'Tied, but the stem creased.' : 'Tied. The tip turns up in a few days.', untie: r.set ? 'Untied. It keeps its shape.' : 'Untied' }[op.t], s: sz, tone: r.tear || r.crease ? 'warn' : '' };
        PLANT3D.inspectUpdate(p); inspHead(p, SIM.species(p.sp)); insp.cm = fmt(p.height); }
      handBar();
    };
    if (leaf) run(); else { insp.busy = true; insp.hmsg = { b: op.t === 'bend' ? 'Tying it down…' : 'Working…' }; handBar(); setTimeout(run, 40); } // let the words show before the full plant is built
  }
  function handClick(k) {
    const p = inspP(); if (!p || insp.busy) return; snd('tap');
    if (k === 'open') handTool(insp.hand ? null : handFirst(p) || 'why');
    else if (k === 'menu') handMenu(p);
    else if (k === 'go') handDo(insp.hop);
    else if (k === 'no') { insp.hop = insp.hmsg = null; PLANT3D.inspectHandCancel(); handBar(); }
    else if (k === 'undo') { const u = insp.undo && insp.undo.pop(); if (u) { if (insp.hand === 'leaf') insp.leaves = Math.max(0, (insp.leaves || 1) - 1); u(); insp.key = inspKey(p); insp.leafy = false; PLANT3D.inspectUpdate(p); inspHead(p, SIM.species(p.sp)); insp.cm = fmt(p.height); insp.hmsg = { b: 'Undone' }; handBar(); } }
    else if (HTOOLS[k]) handTool(k);
  }
  // what a grower would see on the part they tapped (Grower mode never names the cause)
  function leafCard(info) {
    const card = $('#inspect .icard'); if (!info) { inspCard(false); return; }
    const p = inspP(); if (!p) return; if (!$('#inspect .ihealth').hidden) inspPanel(null);
    const S = SIM.species(p.sp), Y = RENDER.computeSym(p, S), f = info.frac == null ? 0.6 : info.frac, low = f < 0.4, top = f > 0.7;
    const seen = [], cause = [];
    const add = (amt, txt, why) => { if (amt > 0.08) { seen.push(`${amt > 0.55 ? '' : amt > 0.25 ? '' : 'Faint: '}${txt}`); cause.push(why); } };
    let title = info.kind === 'bud' ? 'Bud' : info.kind === 'stem' ? 'Stem' : low ? 'Older leaf, low on the plant' : top ? 'New growth near the top' : 'Mid-canopy leaf';
    if (info.kind === 'bud') {
      const t = S.yield.part === 'flower' && p.stage === 'flower' ? p.stageH / (S.photo.flowerDays * 24) : 0;
      const orange = Math.max(0, Math.min(100, Math.round((t - 0.5) * 160)));
      seen.push(t < 0.3 ? 'Early flowers: mostly white hairs (pistils), little swelling yet.' : `About ${orange}% of the hairs have darkened and curled in.${t > 0.6 ? ' Resin frost is building on the bracts.' : ''}`);
      if (G.gear.loupe && t > 0.4) seen.push(`Under the loupe: ${t < 0.75 ? 'trichomes mostly clear to cloudy' : t < 1 ? 'trichomes mostly cloudy' : 'cloudy trichomes with some amber'}.`);
      else if (t > 0.4) seen.push('A jeweller’s loupe (shop) shows trichome colour, the best harvest guide.');
      if (p.mold > 1.2) seen.push('Some bracts deep inside look brown and soft.');
      if ((Y.pm || 0) > 0.1) seen.push('White dusty patches on the sugar leaves.');
    } else if (info.kind === 'stem') {
      seen.push((Y.p || 0) + (Y.cold || 0) > 0.2 ? 'Stems and leaf stalks have a purple tinge.' : 'Firm green stem.');
      if (p.train.staked) seen.push('Tied to a stake.');
    } else {
      add((Y.n || 0) * (low ? 1 : f < 0.6 ? 0.5 : 0.15), 'even, pale yellowing across the whole blade.', 'nitrogen running low');
      add((Y.ca || 0) * (low ? 1 : 0.3), 'yellow between the veins while the veins stay green.', 'magnesium running low');
      add((Y.ca || 0) * (top ? 1 : 0.2), 'small rust-brown spots on new leaves.', 'calcium running low');
      add((Y.k || 0) * (low ? 1 : 0.4), 'yellow, then brown, crispy leaf edges.', 'potassium running low');
      add(Y.p || 0, 'leaves dark, dull blue-green; leaf stalks purple.', 'phosphorus running low or locked out');
      add(Y.salt || 0, 'very dark glossy green with burnt, down-turned tips.', 'feed too strong');
      add((Y.heat || 0) * (top ? 1 : 0.3), 'leaflets folding up along the midrib (taco).', 'too hot at the canopy');
      add((Y.light || 0) * (top ? 1 : 0.2), 'bleached, cream-coloured patches facing the lamp.', 'too much light');
      add(Y.wilt || 0, 'limp, hanging, dull leaves.', 'pot drying out');
      add(Y.over || 0, 'heavy, dark, drooping leaves.', 'roots sitting wet');
      add(Y.pm || 0, 'white powdery spots that wipe off.', 'powdery mildew');
      add(Y.cold || 0, 'a purple cast in the leaf.', 'too cold');
      const old = SIM.scarAt(p, f), OLD = { n: 'still a little pale from an earlier nitrogen shortage', mg: 'faded yellow between the veins from an earlier magnesium shortage', ca: 'old rust-brown spots from an earlier calcium shortage', k: 'dry, scorched edges from an earlier potassium shortage', p: 'dull, bronzed blotches from an earlier phosphorus shortage', salt: 'burnt tips from an earlier overfeed', light: 'pale bleached patches from earlier light stress', heat: 'crisped tips from an earlier heat spell' };
      if (old) seen.push(`Old damage that has not healed: ${hard() ? OLD[old.k].replace(/ from (an )?earlier.*$/, '') : OLD[old.k]}.${top || f > 0.8 ? '' : ' New growth above is clean.'}`);
      if (G.outdoor && window.GARDEN && GARDEN.PESTS) for (const k of GARDEN.PKEYS) if (((p.pests || {})[k] || 0) > 0.35) { seen.push(GARDEN.PESTS[k].seen); cause.push(GARDEN.PESTS[k].name.toLowerCase()); }
      if (!seen.length) seen.push('Firm, even green. No spots, curling or discoloured edges.');
    }
    for (let i = 0; i < seen.length; i++) seen[i] = seen[i].charAt(0).toUpperCase() + seen[i].slice(1);
    if (hard() && cause.length) noteSeen(p, `${title}: ${seen.slice(0, cause.length).join(' ')}`);
    // touch: what it feels like in your fingers, and its smell puffs up where you touched
    if (window.PHENO) { const sn = PHENO.senses(p, S, G), get = k => (sn.find(r => r[0] === k) || [])[1], A = PHENO.airNotes ? PHENO.airNotes(p, S) : null;
      const feel = info.kind === 'bud' ? get('Buds') || get('Fruit') || get('Growth') : info.kind === 'stem' ? get('Stem') : get('Leaves');
      if (feel) seen.unshift(`${info.kind === 'bud' ? 'Squeeze' : info.kind === 'stem' ? 'Grip' : 'Feel'}: ${hard() ? feel.replace(/: check for grey mould|; staking would help|: well-watered and healthy|: healthy turgor/, '') : feel}`);
      if (A && A.rub && info.kind === 'bud') seen.splice(1, 0, `Rub it: ${A.rub}.`);
      if (inspTap && info.kind !== 'stem') aromaPuff(inspTap[0], inspTap[1]); }
    card.innerHTML = `<h4>${title}</h4><ul>${seen.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      ${cause.length ? guided() ? `<p class="icause">Likely: ${esc([...new Set(cause)].join('; '))}.</p>` : hard() ? '<p class="icause">Noted in your grow log.</p>' : `<p class="icause">Work out the cause from the leaves, the readings and your notebook.</p>` : ''}
      ${hard() ? '' : '<div class="iacts"><button data-info="leaves">Reading the leaves</button></div>'}<button class="hx-x" data-icard="0" aria-label="Close">${HXX}</button>`;
    inspCard(true);
  }

  function onClick(e) {
    const b = e.target.closest('button, tr[data-info]'); if (!b) return;
    const p = sel(), d = b.dataset;
    if (d.coop) { coopClick(d.coop, b); return; }
    if (d.dev) { devClick(d.dev, b); return; }
    if (d.info) { if (d.info.startsWith('rec:')) recSel = null; info(d.info); return; }
    if (d.crew) { crewClick(d.crew); return; }
    if (d.comp) { compClick(d.comp); return; }
    if (d.visit) { closeSheet(); friendVisit(d.visit); return; }
    if (d.next) { closeSheet(); nextMorning(); return; }
    if (d.gx) { gxClick(d, p); return; }
    if (d.hvmode) { hvMode = d.hvmode; snd('tap'); harvestLive(); return; }
    if (d.hire) { if (hireExpert(d.hire)) { if (d.hire === 'light') expertTick(); else for (const q of MAIN.plants.concat(MAIN.garden ? MAIN.garden.plants : [])) if (q.lastFeed) Object.assign(q.lastFeed, recipeOf(q)); toast(`${XP_INFO[d.hire][0]} hired. ${d.hire === 'light' ? 'Every tent light is tuned.' : 'Every plant now feeds to its own recipe.'}`, 'good'); save(); view(); } return; }
    if (d.xptog) { const o = MAIN.experts.off = MAIN.experts.off || {}; o[d.xptog] = !o[d.xptog]; if (!o[d.xptog] && d.xptog === 'light') expertTick(); toast(`${XP_INFO[d.xptog][0]} ${o[d.xptog] ? 'paused' : 'back on'}.`); save(); view(); return; }
    if (d.dilute && p) { const f = ensureTank(p); for (const t of f.tank) t.ml = Math.round(t.ml * +d.dilute * 100) / 100; f.pre = null; tankView(); return; }
    if (d.mwater) { const W = d.mwater === 'g' ? GW() : MAIN; let n = 0; for (const q of W.plants) { if (q.health <= 0 || q.mk === 'hydro' || q.rz.water / q.rz.cap > 0.85) continue; SIM.water(W, q, recipeOf(q), true); n++; } snd('water'); if (n) buzz(12); toast(n ? `Watered and fed ${n} plant${n > 1 ? 's' : ''}.` : 'Every plant is still moist.', n ? 'good' : ''); if (n) SIM.log(W, `${W.outdoor ? 'Garden' : 'Tent'}: watered and fed ${n} plant${n > 1 ? 's' : ''}.`); b.disabled = true; view(); return; }
    if (d.proctab) { procTab = d.proctab; if (tab !== 'proc') { tab = 'proc'; place = 'lab'; setDrawer(true); } if (sheetFn) closeSheet(); view(); return; }
    if (d.cgive) { const [k, u] = d.cgive.split(':'), r = CLINIC.give(MAIN, k, +u, patFree); if (typeof r === 'string') { toast(r, 'bad'); return; } snd('buy'); toast(`${CINE.CAST[k].name} took it home${r.pay ? ` · ${money(r.pay)}` : ', free of charge'}. Back in two days.`, 'good'); save(); closeSheet(); view(); return; }
    if (d.cfree) { patFree = !patFree; snd('tap'); renderSheet(true); return; }
    if (d.cord) { const r = CLINIC.ordDeliver(MAIN, d.cord); if (typeof r === 'string') { toast(r, 'bad'); return; } queueFx(() => celebrate({ kind: 'order', title: `${money(r.pay)} from the clinic`, sub: `${r.o.amt} ${r.o.unit} for patients all over the district · +2 reputation` })); gainXP(25); save(); view(); return; }
    if (d.cdrop) { CLINIC.ordDrop(MAIN, d.cdrop); toast('The clinic will ask again another time.'); view(); return; }
    if (d.odeliver) { const r = ORDERS.deliver(MAIN, +d.odeliver); if (typeof r === 'string') { toast(r, 'bad'); return; } if (r.o.friend) setTimeout(() => reqDone(r.o), 1800); queueFx(() => celebrate({ kind: 'order', title: `${money(r.pay)} from ${r.o.buyer}`, sub: `${r.o.grams} ${r.o.unit} of ${shortName(SIM.species(r.o.sp))} delivered · +${r.o.rep} reputation${r.bonus ? ` · ${Math.round(r.bonus * 100)}% streak bonus` : ''}${r.extra ? ` · +${Math.round(r.extra * 100)}% for grade ${r.grade}` : ''}${r.t1 > r.t0 ? `<br>${esc(r.o.buyer)} trusts you more: ${ORDERS.trustTier(r.t1)}` : ''}` })); gainXP(r.xp); checkGoals(); view(); return; }
    if (d.odecline) { ORDERS.decline(MAIN, +d.odecline); toast('Order declined.'); view(); return; }
    if (d.oplant) { tab = 'plant'; world = 'room'; place = 'grow'; syncWorld(); const free = Array.from({ length: SIM.slots(G) }, (_, i) => i).find(i => !G.plants.some(q => q.slot === i)); if (free == null) { toast('Every tent site is busy. Harvest or move a plant first.'); view(); return; } plantingSlot = free; focus = free; pickSp = d.oplant; setDrawer(true); view(); return; }
    if (d.goorders) { tab = 'proc'; place = 'lab'; procTab = 'orders'; setDrawer(true); view(); return; }
    if (d.ponly) { procOnlyReady = d.ponly === '1'; procLive(); return; }
    if (d.mkall) { makeAll = d.mkall === '1'; procLive(); return; }
    if (d.diaf != null && b.closest('.chipbar')) { diaF = d.diaf; view(); return; }
    if (d.wstyle || d.wpal) { const w = ESHOP.W(MAIN); if (document.activeElement && document.activeElement.tagName === 'INPUT') document.activeElement.blur(); if (d.wstyle) w.style = d.wstyle; if (d.wpal) w.pal = d.wpal; snd('tap'); save(); if (sheetFn) renderSheet(true); procLive(); return; }
    if (d.wback) { delete MAIN.web.back; save(); procLive(); return; }
    if (d.sellt) { sellT = d.sellt; sellArm = null; procLive(); return; }
    if (d.sellplant) { // it can't be undone, so the first tap asks
      if (sellArm !== d.sellplant) { const id = sellArm = d.sellplant; procLive(); setTimeout(() => { if (sellArm === id) { sellArm = null; procLive(); } }, 5000); return; }
      sellArm = null; const [W, q] = wpById(d.sellplant), r = q ? ESHOP.sellPlant(MAIN, W, q) : 'That plant is gone.';
      if (typeof r === 'string') toast(r, 'bad'); else { snd('tap'); toast(`Sold ${pName(q, SIM.species(q.sp))} for ${money(r.v)}. Its spot is free.`, 'good'); } save(); view(); return; }
    if (d.sellcut) { const [W, q] = wpById(d.sellcut), r = q ? ESHOP.sellCuttings(MAIN, W, q) : 'That plant is gone.'; if (typeof r === 'string') toast(r, 'bad'); else { snd('tap'); toast(`Sold ${r.n} cuttings of ${pName(q, SIM.species(q.sp))} for ${money(r.v)}.`, 'good'); } save(); procLive(); return; }
    if (d.sellseed) { const [id, n] = d.sellseed.split(':').map(Number), r = ESHOP.sellSeeds(MAIN, id, n); if (typeof r === 'string') toast(r, 'bad'); else { snd('tap'); toast(`Sold ${r.n} pack${r.n > 1 ? 's' : ''} of ${r.name} for ${money(r.v)}.`, 'good'); } save(); procLive(); return; }
    if (d.pbuy) { if (PROC.buyEq(G, d.pbuy)) { toast(`Bought ${PROC.eq(d.pbuy).name}. It's in your processing room.`, 'good'); renderSheet(true); view(); } return; }
    if (d.psell) { const [u, f] = d.psell.split(':'), it = (G.stock || []).find(x => x.u === +u); if (it) { const v = PROC.sell(G, +u, it.g * +f); toast(`Sold for ${money(v)}.`, 'good'); renderSheet(true); procLive(); } return; }
    if (d.psellall) { let v = 0; for (const it of (G.stock || []).slice()) v += PROC.sell(G, it.u); toast(`Sold everything for ${money(v)}.`, 'good'); procLive(); return; }
    if (d.rsel) { recSel.u = +d.rsel; recSel.g = null; renderSheet(true); return; }
    if (d.rsel2) { recSel.u2 = +d.rsel2; renderSheet(true); return; }
    if (d.gshop) { gCat = d.gshop === '1' ? gCat : d.gshop; openShop('garden'); return; }
    if (d.gspray) { const W = GW(), x = GARDEN.ITEM(d.gspray), err = GARDEN.use(W, d.gspray); if (err) toast(err, 'bad'); else { toast(x.bene ? `Released ${x.name.toLowerCase()} into the garden.` : `Sprayed the garden with ${x.name.toLowerCase()}.`, 'good'); if (window.SFX) SFX.play('spray'); } view(); return; }
    if (d.glayout) { const W = GW(), x = GARDEN.LAYOUTS[d.glayout];
      if (!G.opt.sandbox && x.lvl > level()) { toast(`${x.name} unlocks at grower level ${x.lvl}. You're level ${level()}: harvests, orders and goals earn XP.`, 'bad'); return; }
      if (W.plants.length) { toast(`Harvest or move your ${W.plants.length} garden plant${W.plants.length > 1 ? 's' : ''} first (move them indoors from their Plants panel), then switch layout.`, 'bad'); return; } const err = GARDEN.setLayout(W, d.glayout); if (err) toast(err, 'bad'); else { snd('buy'); toast(`Garden is now: ${x.name}.`, 'good'); SIM.log(W, `Garden: switched to ${x.name.toLowerCase()} (${x.slots} spots).`); focus = 0; } view(); return; }
    if (d.setmode) { if (window.COOP && COOP.guest && COOP.guest()) { toast('The host sets the mode in a shared game.', 'bad'); return; } if ((MAIN.opt.mode || 'guided') !== d.setmode) { setMode(d.setmode); toast(d.setmode === 'grower' ? 'Hardcore: readings only from here on.' : 'Guided: tips and warnings are on.', 'good'); } renderSheet(true); return; }
    if (d.diff) { MAIN.opt.diff = d.diff; toast(`Difficulty: ${SIM.DIFF[d.diff].name}.`); renderSheet(true); return; }
    if (d.logf != null) { logF = d.logf; view(); return; }
    if (d.nsheet === 'sow') { openSow(); return; }
    if (d.nsheet) { sowQ = ''; info(d.nsheet); return; }
    if (d.ntab) { nursTab = d.ntab; $('#view').scrollTop = 0; view(); return; }
    if (d.pinfo) { sheetBack = sheetFn; info('plant:' + d.pinfo); return; }
    if (d.seedv) { seedView = { id: +d.seedv, ctx: d.seedctx || '' }; sheetBack = sheetFn; openSheet(seedSheet); return; }
    if (d.nvault) { const e = BREED.bank(MAIN).find(x => x.id === +d.nvault); if (e) { const r = NURSERY.sow(MAIN, e.sp, 'bank:' + e.id); if (typeof r === 'string') toast(r, 'bad'); else { toast(`Sowed a ${e.name} seed in the nursery.`, 'good'); snd('water'); } } if (sheetFn === seedSheet) { sheetBack = null; closeSheet(); nursTab = 'sow'; } else renderSheet(true); view(); return; }
    if (d.vault) { const e = BREED.bank(MAIN).find(x => x.id === +d.vault); if (e) { pickSp = e.sp; pickSeed = 'bank:' + e.id; } if (sheetFn === seedSheet) closeSheet(); view(); return; }
    if (d.seedk) { pickSeed = d.seedk; view(); return; }
    if (d.buycpol) { const r = CAPS.buyPollen(G, d.buycpol); if (typeof r === 'string') toast(r, 'bad'); else { snd('buy'); toast(`Bought ${r.label}.`, 'good'); } renderSheet(true); live(); return; }
    if (d.mrsheet) { openSheet(mroomSheet); return; }
    if (d.mrsel != null) { mrSel = +d.mrsel; openSheet(mroomSheet); return; }
    if (d.mrbuy) { const r = MROOM.buy(MAIN); if (r) toast(r, 'bad'); else { snd('buy'); toast('Mother room set up.', 'good'); } renderSheet(true); live(); return; }
    if (d.mrkeep) { const [w, id] = d.mrkeep.split(':'), W = w === 'g' ? GW() : w === 'n' ? NW() : MAIN, q = W.plants.find(x => x.id === +id); const r = q ? MROOM.keep(MAIN, W, q) : 'Plant not found'; if (typeof r === 'string') toast(r, 'bad'); else { snd('snip'); toast(`Cutting rooting in the mother room as a ${r.role}.`, 'good'); } renderSheet(true); live(); return; }
    if (d.mrcut != null) { const r = MROOM.cut(MAIN, +d.mrcut); if (typeof r === 'string') toast(r, 'bad'); else { snd('snip'); toast('Cutting set in the nursery tray.', 'good'); } renderSheet(true); live(); return; }
    if (d.mrfem != null) { const r = MROOM.fem(MAIN, +d.mrfem); if (r) toast(r, 'bad'); else { snd('water'); toast(`Feminized pollen ready in ${MROOM.FEM_DAYS} days.`, 'good'); } renderSheet(true); live(); return; }
    if (d.mrpol != null) { const r = MROOM.poll(MAIN, +d.mrpol); if (typeof r === 'string') toast(r, 'bad'); else { snd('snip'); toast(`Collected pollen: ${r.g} doses in the fridge.`, 'good'); } renderSheet(true); live(); return; }
    if (d.mrrm != null) { if (b.dataset.confirm) { MROOM.remove(MAIN, +d.mrrm); renderSheet(true); live(); } else { b.dataset.confirm = 1; b.textContent = 'Tap again'; } return; }
    if (d.buypol) { const r = BREED.buyPollen(G, d.buypol); if (typeof r === 'string') toast(r, 'bad'); else { snd('buy'); toast(`Bought ${r.label}.`, 'good'); } renderSheet(true); live(); return; }
    if (d.bookcat != null) { bookCat = d.bookcat || null; renderSheet(true); const sh = $('#sheet .shb') || $('#sheet'); if (sh) sh.scrollTop = 0; return; }
    if (d.seedbook) { openBook(); return; }
    if (d.seedmode) { if (STRAINS.on(MAIN)) MAIN.strains.all = 1; else STRAINS.turnOn(MAIN); snd('tick'); save(); renderSheet(true); view(); return; }
    if (d.nsow && closed(SIM.species(d.nsow))) { closedToast(SIM.species(d.nsow)); return; }
    if (d.nsow) { const r = NURSERY.sow(MAIN, d.nsow, d.nseed || undefined); if (typeof r === 'string') toast(r, 'bad'); else { if (window.STRAINS) STRAINS.used(MAIN, SIM.species(d.nsow), d.nseed); toast(`Sowed ${shortName(SIM.species(d.nsow))} in the nursery.`, 'good'); snd('water'); } renderSheet(true); view(); return; }
    if (d.nsel) { const N = NW(); N.sel = N.sel === +d.nsel ? null : +d.nsel; view(); return; }
    if (d.ndome) { NW().domeMode = d.ndome; view(); return; }
    if (d.nvent) { NW().vent = +d.nvent; view(); return; }
    if (d.nhours) { NW().hours = +d.nhours; view(); return; }
    if (d.ndim) { NW().dimP = +d.ndim; view(); return; }
    if (d.nbuy) { const err = NURSERY.buy(MAIN, d.nbuy); if (err) toast(err, 'bad'); else snd('buy'); view(); return; }
    if (d.nrm) { const N = NW(), q = N.plants.find(x => x.id === +d.nrm); if (q) NURSERY.remove(MAIN, q); view(); return; }
    if (d.ninsp) { const q = nStart(+d.ninsp); if (q) openInspect(q, NW()); return; }
    if (d.ncut) { const [w, id] = d.ncut.split(':'), W = w === 'g' ? GW() : MAIN, q = W.plants.find(x => x.id === +id); const r = q ? NURSERY.cut(MAIN, W, q) : 'Plant not found'; if (typeof r === 'string') toast(r, 'bad'); else { toast('Cutting taken and set in the tray.', 'good'); snd('snip'); } view(); return; }
    if (d.fsel) { findSel = +d.fsel; findDrop = null; view(); return; }
    if (d.fdrop) { const q = HUNT.find(MAIN, +d.fdrop); if (!q) return; if (findDrop !== q.id) { findDrop = q.id; view(); return; } findDrop = null; HUNT.drop(MAIN, q); toast(`Discarded ${pName(q, SIM.species(q.sp))}.`); view(); save(); return; }
    if (d.ntpslot) { const q = nStart(+d.ntpslot); if (!q) return; const r = NURSERY.transplant(MAIN, q, G, nMed(), pickPot, plantingSlot); if (typeof r === 'string') { toast(r, 'bad'); return; } toast(`Moved into ${G.outdoor ? 'garden spot' : 'site'} ${r.slot + 1}.`, 'good'); snd('water'); plantingSlot = null; pickSp = null; focus = r.slot; view(); return; }
    if (d.ntp) { const q = nStart(+d.pid); if (!q) return; const toW = d.ntp === 'garden' ? GW() : MAIN; const r = NURSERY.transplant(MAIN, q, toW, nMed(), pickPot); if (typeof r === 'string') toast(r, 'bad'); else { toast(`Transplanted into ${toW.outdoor ? 'the garden' : 'the tent'}.`, 'good'); snd('water'); } view(); return; }
    if (d.gbuy) { const W = GW(), x = GARDEN.ITEM(d.gbuy); if (!G.opt.sandbox && (x.tier || 1) > level()) { toast(`Unlocks at grower level ${x.tier}.`, 'bad'); return; } const err = GARDEN.buy(W, d.gbuy); if (err) toast(err, 'bad'); else { toast(`Bought ${x.name}.${x.slot ? ' Use it from the Garden panel.' : ''}`, 'good'); if (window.SFX) SFX.play('buy'); } renderSheet(true); view(); return; }
    if (d.kitshop) { closeSheet(); if (G.outdoor) { gCat = d.kitshop === 'cut' ? 'tool' : 'support'; openShop('garden'); } else openShop('tent', 'training'); return; }
    if (d.gcat) { gCat = d.gcat; view(); return; }
    if (d.goff) { const W = GW(); GARDEN.setOn(W, d.goff, GARDEN.isOff(W, d.goff)); snd('tap'); view(); return; }
    if (window.BLEND && Object.keys(d).some(k => k.startsWith('bl')) && blClick(d)) return;
    if (d.pstart) {
      const r = PROC.recipe(recSel.rid), ids = PROC.eqFor(G, r), u2 = r.in2 ? recSel.u2 : null, sel0 = Object.assign({}, recSel), st0 = PROC.stacks(G, PROC.inputs(G, r), recSel.u); sel0.us = st0 ? st0.lots.map(i => i.u) : [recSel.u];
      if (ids.some(x => !x)) { toast('You need the equipment first.', 'bad'); return; }
      const b0 = ids.find(id => PROC.busy(G, id)); if (b0) { toast(`The ${PROC.eq(b0).name.toLowerCase()} is busy with another batch.`, 'bad'); return; }
      const go = score => { const err = PROC.start(G, sel0.rid, sel0.us, sel0.g, u2, score); if (err) { toast(err, 'bad'); return; } toast(`${r.name} started${score != null && score !== 0.5 ? ` · run ${Math.round(score * 100)}%` : ''}.`, 'good'); tab = 'proc'; procTab = 'make'; place = 'lab'; drawer = true; save(); view(); };
      closeSheet(); miniRun(r, ids, go);
      return;
    }
    if (d.pall) {
      const r = PROC.recipe(d.pall), ids = PROC.eqFor(G, r);
      if (ids.some(x => !x)) { toast('You need the equipment first.', 'bad'); return; }
      const go = score => { const res = PROC.startAll(G, r.id, score); if (res.err) { toast(res.err, 'bad'); return; } toast(`${res.n} batch${res.n > 1 ? 'es' : ''} started · ${amt(res.g, 'g')}${res.left > 0.5 ? ` · ${amt(res.left, 'g')} waits for a free set` : ''}.`, 'good'); tab = 'proc'; procTab = 'make'; place = 'lab'; drawer = true; save(); view(); };
      closeSheet(); miniRun(r, ids, go);
      return;
    }
    if (d.ptry) { const u = +d.ptry, T = PROC.taste(G, u); if (typeof T === 'string') { toast(T, 'bad'); return; } snd(T.overall >= 7 ? 'buy' : 'tick'); save(); openSheet(() => tasteCard(T, u)); procLive(); return; }
    if (d.inspect) { const q = G.plants.find(x => x.id === +d.inspect); if (q) { snd('open'); openInspect(q); } return; }
    if (d.act === 'inspclose') { if (insp && insp.hand) handTool(null); else closeInspect(); return; }
    if (d.hand) { if (d.hand === 'start') { if (p) { sheetBack = null; closeSheet(); handOpen(p, d.htool); } } else if (insp) handClick(d.hand); return; }
    if (d.act === 'inspshare') { if (insp && insp.hand) handTool(null); if (insp) reelOpen(insp.id, 'pheno'); return; }
    if (d.reel != null) { reelOpen(d.reel ? (isNaN(d.reel) ? d.reel : +d.reel) : null, d.reelf || 'journey'); return; }
    if (d.act === 'inspmood') { const ks = Object.keys(LOOKM), k = ks[(ks.indexOf(looksNow().mood) + 1) % ks.length]; looksSet({ mood: k }); snd('tap'); toast(`Light: ${LOOKM[k]}`); return; }
    if (d.iview) { const v = IVIEWS[d.iview]; insp.view = d.iview; snd('tap'); inspCard(false); if (!(d.iview === 'buds' && PLANT3D.inspectFruit && PLANT3D.inspectFruit(true))) PLANT3D.inspectView(v[0], v[1], v[2], v[3], true); document.querySelectorAll('#inspect .hx-nd').forEach(c => c.classList.toggle('on', c === b)); return; }
    if (d.iphen || d.itime || d.isoil || d.ihealth) { const m = d.iphen ? 'pheno' : d.itime ? 'time' : d.isoil ? 'soil' : d.ihealth === '1' ? 'health' : null; if (m) snd('tap'); inspPanel(m); return; }
    if (d.icard) { inspCard(false); return; }
    if (d.sctest) { const q = inspP(); if (q && q.ph && !q.ph.dryAt) { q.ph.dryAt = (MAIN.hour || 0) + 72; SIM.log(G, `${SIM.species(q.sp).name}: snipped a small lower bud to dry. Jar, grind and taste notes in 3 days.`, 'info'); if (SIM.tlEv) SIM.tlEv(G, q, 'Test bud snipped to dry', 'act'); snd('tick'); save(); const hp = $('#inspect .ihealth'); if (hp && imode === 'pheno') hp.innerHTML = inspPheno(q); } return; }
    if (d.ilook) { const ty = +d.ilook; PLANT3D.inspectView(ty < 0.4 ? 1.9 : 0.7, ty < 0.4 ? 0.02 : ty > 0.9 ? 0.75 : 0.3, 0.42, ty, true); return; }
    if (d.act === 'insphome') { insp.view = 'whole'; const v = IVIEWS.whole; PLANT3D.inspectView(v[0], v[1], v[2], v[3], true); PLANT3D.inspectHome(true); inspCard(false); document.querySelectorAll('#inspect .hx-nd').forEach(c => c.classList.toggle('on', c.dataset.iview === 'whole')); return; }
    if (d.fix) { doFix(d.fix); return; }
    if (d.ctl) { if (d.ctl === 'rh') sflag('rh'); openCtl(d.ctl); return; }
    if (d.pick) { pickSp = d.pick; const S = SIM.species(pickSp); pickSeed = (BREED.seedOpts(S) || [{ k: 'reg' }])[0].k; if (S.lifecycle === 'micro') pickPot = 'microgreen_tray_10_20'; else if (pickPot === 'microgreen_tray_10_20') pickPot = 'fabric_pot_5_gal_19_l'; if (S.lifecycle === 'micro' && byId(EQUIPMENT.media, pickMed).kind === 'hydro') pickMed = 'coco'; view(); return; }
    if (d.pickclose) { pickSp = d.pickclose; closeSheet(); view(); return; }
    if (d.setmed) { pickMed = d.setmed; closeSheet(); view(); return; }
    if (d.setpot) { pickPot = d.setpot; closeSheet(); view(); return; }
    if (d.fresh != null) { pickFresh = d.fresh === '1'; view(); return; }
    if (d.pcat) { pickCat = d.pcat; view(); renderSheet(true); return; }
    if (d.dcat) { dbCat = d.dcat; view(); return; }
    if (d.povnew) { const [k, i] = d.povnew.split(':'); goArea(k); tab = 'plant'; if (k === 'garden') gardenSub = 'plant'; else tentSub = 'plant'; syncWorld(); plantingSlot = +i; focus = +i; G.sel = null; view(); return; }
    if (d.goarea) { const [k, pid, kind] = d.goarea.split(':'); goArea(k, pid, kind); return; }
    if (d.pview) { tab = d.pview; if (tab !== 'plant') plantingSlot = null; if (world === 'garden') gardenSub = tab; else tentSub = tab; $('#view').scrollTop = 0; syncWorld(); view(); return; }
    if (d.scat) { shopCat = d.scat; if (catPlace(d.scat) === 'tent') tentCat = d.scat; view(); return; }
    if (d.shopat) { if (tab === 'shop') { shopPlace = d.shopat; shopCat = placeCat(d.shopat); $('#view').scrollTop = 0; view(); } else { if (sheetFn) closeSheet(); openShop(d.shopat); } return; }
    if (d.tier) { shopTier = d.tier; view(); return; }
    if (d.ptab) { ptab = d.ptab; view(); return; }
    if (d.notes) { notesTab = d.notes; view(); return; }
    if (d.daychip) { dailySheet(); return; }
    if (d.dgo) { dailyGo(d.dgo); return; }
    if (d.dswap) { if (DAILY.swap(MAIN, d.dswap)) { save(); renderSheet(true); dailyChip(); toast('Goal swapped. One swap a day.'); } else toast('No other goal fits right now.', 'bad'); return; }
    if (d.gotonotes) { tab = 'notes'; notesTab = 'journal'; drawer = true; view(); return; }
    if (d.sitesel != null) {
      const i = +d.sitesel, has = G.plants.some(q => q.slot === i), fromStrip = !!e.target.closest('#strip');
      if (fromStrip) { const again = i === focus && cam === 'pot'; cam = 'pot'; if (has && again && !drawer) { tab = 'plant'; plantingSlot = null; drawer = true; } if (!has) { tab = 'plant'; drawer = true; } }
      if (has) setFocus(i, true); else { focus = i; G.sel = null; plantingSlot = i; pickSp = null; view(); } return;
    }
    if (d.openbook) { if (sheetFn) closeSheet(); tab = 'notes'; notesTab = 'book'; bookTab = d.openbook; drawer = true; $('#view').scrollTop = 0; view(); return; }
    if (d.book) { bookTab = d.book; view(); return; }
    if (d.loadmix) { const q = sel(); if (!q) return; const nm = loadMix(d.loadmix, q); closeSheet(); tab = 'plant'; ptab = 'feed'; plantingSlot = null; drawer = true; view(); toast(`Loaded ${nm} into the tank. Check the strength, then water and feed.`, 'good'); return; }
    if (d.delmix != null) { const M = MAIN.mixes || []; const m = M.splice(+d.delmix, 1)[0]; closeSheet(); view(); if (m) toast(`Deleted ${m.name}.`); return; }
    if (d.ngoal != null) { nutGoal = d.ngoal; nutQ = ''; if (sheetFn) renderSheet(true); if (tab === 'shop') view(); return; }
    if (d.ntype) { nutType = d.ntype; nutQ = ''; renderSheet(true); return; }
    if (d.water && p) { ensureTank(p).water = d.water; document.querySelectorAll('#watersel button').forEach(x => x.classList.toggle('on', x === b)); tankSum(); return; }
    if (d.addnut) {
      if (!p) { toast('Select a plant first.'); return; }
      const f = ensureTank(p), n = byId(NUTS(), d.addnut);
      if (f.tank.some(t => t.id === n.id)) { toast(`${n.name} is already in the tank.`); return; }
      f.pre = null; f.why = null; f.tank.push({ id: n.id, ml: n.type === 'base' ? 2 : n.type === 'ph' ? 0.2 : n.effect === 'pk' ? 0.5 : 1 });
      toast(`Added ${n.name}.`, 'good');
      if (tab === 'plant' && ptab === 'feed') tankView();
      return;
    }
    if (d.rm != null && p) { const f = ensureTank(p); f.tank.splice(+d.rm, 1); f.pre = null; f.why = null; tankView(); return; }
    if (d.prune != null && p) { SIM.setPrune(G, p, +d.prune); snd('prune'); view(); return; }
    if (d.ph) { if (focusCell()) focusCell().hours = +d.ph; view(); toast(`Site ${focus + 1} day length set to ${d.ph}/${24 - d.ph}.`); return; }
    if (d.site != null) { setFocus(+d.site); ptab = 'light'; view(); return; }
    if (d.cam) { if (d.cam === 'prev') setFocus(focus - 1, true); else if (d.cam === 'next') setFocus(focus + 1, true); else { cam = d.cam; hud(); } return; }
    if (d.fm) { G.fan.mode = d.fm; if (sheetFn) renderSheet(true); view(); return; }
    if (d.vfocus) { G.set.vpdFocus = d.vfocus === 'sel' ? 'sel' : 'all'; SIM.rhTarget(G); if (sheetFn) renderSheet(true); view(); return; }
    if (d.gear) { G.gear[d.gear] = !G.gear[d.gear]; G.C = SIM.cap(G); b.classList.toggle('on', !!G.gear[d.gear]); toast(`${byId(EQUIPMENT.gear, d.gear).name} ${G.gear[d.gear] ? 'on' : 'off'}.`); return; }
    if (d.supp) { G.supp[d.supp] = !G.supp[d.supp]; G.C = SIM.cap(G); b.classList.toggle('on', !!G.supp[d.supp]); return; }
    if (d.mode) { G.opt.mode = d.mode; renderSheet(true); return; }
    if (d.settings) { openSettings(); return; }
    if (d.opt) { G.opt[d.opt] = !G.opt[d.opt]; b.classList.toggle('on', d.inv ? !G.opt[d.opt] : !!G.opt[d.opt]); if (/^no(fx|amb|mus)$/.test(d.opt)) applySound(); if (d.opt === 'live') { MAIN.opt.live = G.opt.live; MAIN.liveAt = Date.now(); } if (d.opt === 'remind') MAIN.opt.remind = G.opt.remind; if (d.opt === 'remind' && G.opt.remind) enableRemind().then(ok => { if (!ok) { G.opt.remind = false; b.classList.remove('on'); } }); save(); return; }
    if (d.uselight) { if (hangLight(focus, d.uselight)) { snd('light'); toast(`Hung over site ${focus + 1}.`); } closeSheet(); view(); return; }
    if (d.tent) {
      const T = byId(EQUIPMENT.tents, d.tent);
      if (G.plants.some(q => q.slot >= T.slots)) { toast(`That tent has ${T.slots} site${T.slots > 1 ? 's' : ''}. Harvest the plants in higher sites first.`, 'bad'); return; }
      G.tent = T.id; SIM.syncCells(G); focus = Math.min(focus, T.slots - 1); view(); toast(`Moved into the ${T.name}.`); return;
    }
    if (d.train && p) { if (d.train === 'pinch') sflag('pinched'); const u = story() ? null : snap([p]); SIM.train(G, p, d.train); snd(TRAIN_SND[d.train] || 'prune'); toast(`${SIM.TRAIN[d.train].label} done.`, 'good', u); closeSheet(); view(); return; }
    if (d.potup) { const p = sel(); if (!p) return; const r = SIM.potUp(G, p, d.potup); if (typeof r === 'string') toast(r, 'bad'); else { snd('water'); toast(`Potted up into a ${byId(EQUIPMENT.pots, d.potup).name}.`, 'good'); } view(); return; }
    if (d.buymore) {
      const [k, id] = d.buymore.split(':'), x = byId(k === 'g' ? EQUIPMENT.gear : EQUIPMENT.supp, id), n = nOf(k, id);
      if (!x || n < 1 || n >= 4 || G.money < x.cost || locked(k, x)) return;
      G.money -= x.cost; G.spent += x.cost;
      if (k === 'g') { (G.gearN = G.gearN || {})[id] = n + 1; G.gear[id] = true; } else { (G.suppN = G.suppN || {})[id] = n + 1; G.supp[id] = true; }
      G.C = SIM.cap(G); G.log.unshift({ h: G.hour, text: `Added a ${n + 1}${['st', 'nd', 'rd', 'th'][Math.min(3, n)]} ${x.name} (${money(x.cost)}).`, level: 'info' });
      snd('buy'); toast(`Now running ${n + 1} × ${x.name}.`, 'good'); renderSheet(true); view(); return;
    }
    if (d.buyall) {
      const x = byId(EQUIPMENT.lights, d.buyall), empty = (G.cells || []).map((c, i) => c ? -1 : i).filter(i => i >= 0);
      if (!x || !empty.length || G.money < x.cost * empty.length || locked('l', x)) return;
      for (const i of empty) { G.money -= x.cost; G.spent += x.cost; G.spareLights[x.id] = (G.spareLights[x.id] || 0) + 1; hangLight(i, x.id); }
      G.C = SIM.cap(G); const msg = `Bought ${empty.length} × ${x.name} and hung one over every empty site`;
      G.log.unshift({ h: G.hour, text: `${msg} (${money(x.cost * empty.length)}).`, level: 'info' });
      snd('light'); toast(msg + '.', 'good'); renderSheet(true); view(); return;
    }
    if (d.buy) {
      const [k, id] = d.buy.split(':');
      const list = { l: EQUIPMENT.lights, f: EQUIPMENT.fans, g: EQUIPMENT.gear, t: EQUIPMENT.tents, s: EQUIPMENT.supp }[k];
      const item = byId(list, id);
      if (!item || G.money < item.cost) return;
      if (locked(k, item)) { toast(`Unlocks at grower level ${locked(k, item)}. Complete goals and harvest to level up.`, 'bad'); return; }
      const labPays = !!story(); // Mara: "The lab pays." Halcyon covers kit bought during the tutorial
      if (!labPays) { G.money -= item.cost; G.spent += item.cost; }
      let msg = `${labPays ? 'Halcyon bought' : 'Bought'} ${item.name}`;
      if (k === 'l') { G.spareLights[id] = (G.spareLights[id] || 0) + 1; if (!focusCell()) { hangLight(focus, id); msg += ` and hung it over site ${focus + 1}`; } else msg += '. It is in your spares: hang it from any plant\'s Light tab'; }
      if (k === 'f') { G.ownedFans.push(id); G.fan.id = id; msg += ' and ducted it'; }
      if (k === 'g') G.gear[id] = true;
      if (k === 's') { (G.ownedSupp = G.ownedSupp || []).push(id); G.supp[id] = true; msg += ' and switched it on'; }
      if (k === 't') { G.ownedTents.push(id); if (!G.plants.some(q => q.slot >= item.slots)) { G.tent = id; SIM.syncCells(G); msg += ` and moved in. New sites need their own light (Shop › Lights)`; } else msg += '. Switch to it in Tent › Climate once the extra plants are out'; }
      G.C = SIM.cap(G);
      G.log.unshift({ h: G.hour, text: `${msg} (${labPays ? 'on the lab\'s account' : money(item.cost)}).`, level: 'info' });
      snd(k === 'l' ? 'light' : 'buy'); toast(msg + '.', 'good');
      if (labPays && ((storyStep() || {}).hl || '').includes(`"${d.buy}"`)) { sheetBack = null; closeSheet(); setDrawer(false); } // bought what Mara asked for: back to the tent to watch it work
      renderSheet(true); view(); return;
    }
    if (d.act && d.act[0] === 'x' && XU && XU.act(d.act, d)) return;
    switch (d.act) {
      case 'startstory': startStory(); break;
      case 'photomode': closeSheet(); setTimeout(photoOpen, 250); break;
      case 'mainmenu': save(); showTitle('game'); break;
      case 'meetup': closeSheet(); meetup(true); break;
      case 'campsheet': campSheet(); break;
      case 'consult': closeSheet(); consult(true); break;
      case 'visits': visitSheet(); break;
      case 'replayact': { const c = MAIN.camp, C = c && CHAPS[c.ch]; if (C) { closeSheet(); cut(settled(val(C.intro, campF(), SA), campF()).filter(b => !b.choice)); } break; }
      case 'favlend': { const I = favInfo(); if (I && I.F.k.kind === 'lend' && MAIN.money >= I.F.k.amt) { MAIN.money -= I.F.k.amt; I.V.paid = 1; toast(`Lent ${CINE.CAST[I.who].name} ${money(I.F.k.amt)}.`, 'good'); save(); renderSheet(true); } break; }
      case 'favdrop': { const I = favInfo(); if (I) { MAIN.fav = null; MAIN.favH = MAIN.hour; MAIN.log.unshift({ h: MAIN.hour, text: `You told ${CINE.CAST[I.who].name} you can't help this time.`, level: 'info' }); save(); renderSheet(true); objLine(); } break; }
      case 'startplay': closeSheet(); G.opt.welcomed = true; G.opt.mode = G.opt.mode || 'guided'; if (!G.plants.length) { plantingSlot = focus; tab = 'plant'; drawer = true; view(); } break;
      case 'plantfirst': { pickSp = null; const NS = SIM.slots(G); if (!G.plants.some(q => q.slot === focus)) { plantingSlot = focus; view(); break; } for (let i = 0; i < NS; i++) if (!G.plants.some(q => q.slot === i)) { plantingSlot = i; break; } view(); break; }
      case 'nursow': {
        const S0 = SIM.species(pickSp); if (closed(S0) && !/^bank:/.test(pickSeed)) { closedToast(S0); break; }
        const r = NURSERY.sow(MAIN, pickSp, pickSeed), k0 = pickSeed; pickSeed = 'reg';
        if (typeof r === 'string') { toast(r, 'bad'); break; } if (window.STRAINS) STRAINS.used(MAIN, S0, k0);
        snd('plant'); pickSp = null; plantingSlot = null; tab = 'nurs'; drawer = true;
        toast('Sown in the nursery. Pot it into a tent site once roots fill the plug.', 'good'); view(); break;
      }
      case 'doplant': {
        const S0 = SIM.species(pickSp); if (closed(S0) && !/^bank:/.test(pickSeed)) { closedToast(S0); break; }
        const r = SIM.plant(G, pickSp, pickMed, plantingSlot, pickPot, pickSeed, { fresh: pickFresh }); if (typeof r !== 'string' && window.STRAINS) STRAINS.used(MAIN, S0, pickSeed); pickSeed = 'reg'; pickFresh = false;
        if (typeof r === 'string') toast(r, 'bad');
        else { snd('plant'); r.lastFeed = { ph: r.mk === 'soil' ? 6.5 : 5.9, water: 'ro', formula: 'grow' }; pickSp = null; ensureTank(r);
          if (G.outdoor) { GARDEN.ground(G, r); r.sunH = 336; /* sown outside: sun-hardy from the first leaf */ const sz = GARDEN.season(G, SIM.species(r.sp)); if (sz.lvl === 'good') (G.flags = G.flags || {}).inseason = 1; r.ppfdOut = r.ppfd = G.wx ? G.wx.ppfd : 0; if (sz.lvl !== 'good') SIM.log(G, `${SIM.species(r.sp).name}: planted out of season. ${sz.txt}`, 'warn'); }
          if (!SIM.cellOf(G, r.slot)) { const sp = Object.keys(G.spareLights).find(k => G.spareLights[k] > 0); if (sp) hangLight(r.slot, sp); }
          const rc = SIM.cellOf(G, r.slot); r.dist = rc ? Math.max(2, rc.height - 10 - SIM.potH(r) - r.height) : 0; r.lit = SIM.cellOn(G, r.slot); r.ppfd45 = rc ? SIM.cellPPFD45(G, rc) : 0; r.ppfd = r.lit ? SIM.ppfdAt(r.ppfd45, r.dist) : 0; G.sel = r.id; plantingSlot = null; ptab = 'care'; toast(SIM.cellOf(G, r.slot) ? `Planted. Check its Light tab, then press play.` : `Planted, but site ${r.slot + 1} has no light. Buy one in Shop › Lights.`, SIM.cellOf(G, r.slot) ? 'good' : 'bad'); }
        view(); break;
      }
      case 'cancelplant': plantingSlot = null; pickSp = null; view(); break;
      case 'unpick': pickSp = null; view(); break;
      case 'tissue': if (p && MAIN.money >= MODES.TISSUE.cost && !MODES.pending(p, MAIN.hour)) { MAIN.money -= MODES.TISSUE.cost; MAIN.spent = (MAIN.spent || 0) + MODES.TISSUE.cost; MODES.sample(p, MAIN.hour); snd('tick'); toast('Leaf posted to the lab. Numbers in 2 days.'); save(); view(); } break;
      case 'savemix': { if (!p) break; const f = ensureTank(p), M = MAIN.mixes = MAIN.mixes || []; if (!f.tank.length) { toast('The tank is empty. Add some products first.', 'bad'); break; }
        if (M.length >= 12) { toast('Your recipe book holds 12 mixes. Delete one in Notebook › Recipe book first.', 'bad'); break; }
        const S = SIM.species(p.sp), nm = `${shortName(S)} · ${stName(p).toLowerCase()} · EC ${fmt(tankCalc(f.tank, f.water).ec, 1)}`;
        M.push({ name: nm, tank: f.tank.map(t => ({ ...t })), water: f.water, ph: f.ph, forSp: shortName(S) }); view(); toast(`Saved "${nm}" to your recipe book. Load it from the recipe list on any plant.`, 'good'); break; }
      case 'shoplights': openShop('tent', 'lights'); break;
      case 'shopcat': closeSheet(); openShop(catPlace(d.cat), d.cat); break;
      case 'lightrec': if (p && !G.outdoor && !hard()) { const r = lightRec(p), c = r.c, S = SIM.species(p.sp); const fee = recFee(); if (fee) { ptab = 'light'; drawer = true; view(); toast(`Hire the light expert ($${fee}, once) and it sets every light for you. Setting it yourself is free.`); break; } if (c) { sflag('lightrec'); c.height = r.recHeight; c.dim = r.recDim; const flipping = S.lifecycle === 'shortday' && p.stage === 'veg' && c.hours <= (S.photo.critical || 12); if (!flipping) c.hours = r.hours; toast(`Site ${p.slot + 1}: ${c.hours}/${24 - c.hours}, light at ${c.height} cm, dimmer ${c.dim}%.`, 'good'); view(); } } break;
      case 'scale': if (p) { const env = SIM.stageEnv(p); scaleTank(ensureTank(p), (env.ec[0] + env.ec[1]) / 2); tankView(); } break;
      case 'feed': if (p) { snd('water'); sflag('fed'); const wet = wasWet(p), u = story() ? null : snap([p]); const r = recipeOf(p); SIM.water(G, p, r); buzz(12); toast(`${p.mk === 'hydro' ? 'Reservoir topped up' : 'Watered to runoff'} at EC ${fmt(r.ec, 1)}, pH ${fmt(r.ph, 1)}.${wet}`, wet ? '' : 'good', u); live(); } break;
      case 'gcompost': { const err = GARDEN.compost(GW()); if (err) toast(err, 'bad'); else { snd('plant'); toast('Compost spread.', 'good'); } view(); break; }
      case 'waterall': case 'gwaterall': case 'gfeedall': { const W = d.act === 'waterall' ? G : GW(); const uAll = snap(W.plants.slice()); if (d.act === 'waterall') d.act = 'gfeedall'; let n = 0; for (const q of W.plants) { if (q.health <= 0 || q.mk === 'hydro' || q.rz.water / q.rz.cap > 0.85) continue; const r = d.act === 'gfeedall' ? recipeOf(q) : { ec: 0.05, ph: 6.6, mix: { n: 0.05, p: 0, k: 0.1, ca: 0.85 } }; const keep = q.lastFeed; SIM.water(W, q, r, true); if (d.act !== 'gfeedall') q.lastFeed = keep; n++; } snd('water'); toast(n ? `${d.act === 'gfeedall' ? 'Watered and fed' : 'Watered'} ${n} ${W.outdoor ? 'garden ' : ''}plant${n > 1 ? 's' : ''}.` : 'Every plant is still moist.', n ? 'good' : '', n ? uAll : null); if (n) buzz(12); SIM.log(W, n ? `${W.outdoor ? 'Garden' : 'Tent'}: ${d.act === 'gfeedall' ? 'watered and fed' : 'watered'} ${n} plant${n > 1 ? 's' : ''}.` : 'All plants still moist, nothing watered.'); live(); view(); break; }
      case 'moveplant': if (p) { const fromW = G, toW = G.outdoor ? MAIN : GW(); const r = NURSERY.move(MAIN, p, fromW, toW); if (typeof r === 'string') { toast(r, 'bad'); break; } world = toW.outdoor ? 'garden' : 'room'; place = toW.outdoor ? 'garden' : 'grow'; syncWorld(); G.sel = r.id; focus = r.slot; toast(toW.outdoor ? 'Moved outside.' : 'Brought indoors.', 'good'); view(); } break;
      case 'lightfeed': if (p) { snd('water'); const r = Object.assign({}, recipeOf(p), { light: true }); SIM.water(G, p, r); toast(`Fed a small dose at EC ${fmt(r.ec, 1)} without soaking the pot.`, 'good'); live(); } break;
            case 'moresteps': moreSteps = !moreSteps; live(); break;
      case 'harden': if (p) { p.harden = !p.harden; view(); } break;
      case 'takecut': if (p) { const r = NURSERY.cut(MAIN, G, p); if (typeof r === 'string') toast(r, 'bad'); else { snd('snip'); toast('Cutting set in the nursery tray. Open Nursery to watch it root.', 'good'); } view(); } break;
      case 'plain': if (p) { snd('water'); const wet = wasWet(p), u = snap([p]); const keep = JSON.parse(JSON.stringify(p.lastFeed)); const w = WATER[keep.water || 'ro']; SIM.water(G, p, { ec: w.ec, ph: keep.ph, mix: { n: 0.05, p: 0, k: 0.1, ca: 0.85 } }); p.lastFeed = keep; toast('Plain water given.' + wet, '', u); live(); } break;
      case 'flush': if (p) { snd('water'); const keep = JSON.parse(JSON.stringify(p.lastFeed)); SIM.water(G, p, { ec: 0, ph: keep.ph, formula: 'grow', flush: true }); p.lastFeed = keep; toast('Flushed with three pot volumes of plain water.'); live(); } break;
      case 'change': if (p) { snd('water'); SIM.water(G, p, recipeOf(p, { change: true })); toast('Fresh reservoir mixed.'); live(); } break;
      case 'mixall': if (p) { const f = ensureTank(p); G.plants.forEach(q => { if (q !== p) { ensureTank(q); q.lastFeed.tank = f.tank.map(t => ({ ...t })); q.lastFeed.water = f.water; } }); toast('Every plant now uses this mix. pH stays per plant.'); } break;
      case 'collpollen': if (p) { const r = BREED.collect(G, p); if (typeof r === 'string') toast(r, 'bad'); else { snd('snip'); toast(`Collected pollen: ${r.g} doses in the fridge.`, 'good'); } live(); } break;
      case 'pollinate': if (p) { const r = BREED.pollinate(G, p, +d.pid, !!d.whole); if (r) toast(r, 'bad'); else { snd('snip'); toast(d.whole ? 'Pollinated the whole plant. Seeds ripen in about five weeks.' : 'Pollinated one branch. The rest stays seedless.', 'good'); } view(); } break;
      case 'reverse': if (p) { const r = BREED.reverse(G, p); if (r) toast(r, 'bad'); else { snd('water'); toast('Sprayed. Male flowers will show among the buds in a couple of weeks.', 'good'); } view(); } break;
      case 'studs': openSheet(studSheet); break;
      case 'capswap': openSheet(capSwapSheet); break;
      case 'capcut': cutV = 0; openSheet(capCutSheet); break;
      case 'capcut2': cutV = +d.pod || 0; snd('snip'); renderSheet(true); break;
      case 'capheat': if (p) { const r = CAPS.testPod(G, p, cutV); if (r) toast(r, 'bad'); else snd('tap'); renderSheet(true); live(); } break;
      case 'cappick': if (p) { const bk = CAPS.podBook(p); bk.seed = bk.seed === cutV ? null : cutV; snd('tap'); renderSheet(true); } break;
      case 'captest': if (p) { const r = CAPS.test(G, p); if (typeof r === 'string') toast(r, 'bad'); else { snd('buy'); toast(r.length ? `Carries hidden ${r.join(', ')}.` : 'No hidden traits.', 'good'); } live(); } break;
      case 'capname': openSheet(capNameSheet); break;
      case 'capnamesug': { const q = sel(), i = $('#capname'); if (q && i) { i.value = CAPS.suggestName(q, ++cutV); } } break;
      case 'capnamesave': { const q = sel(), i = $('#capname'); if (q && i) { const r = CAPS.nameLine(G, q, i.value); if (r) toast(r, 'bad'); else { snd('harvest'); toast(`Named: ${q.ph.cross.line}`, 'good'); closeSheet(); live(); } } } break;
      case 'capsave': if (p) { const r = CAPS.saveSeeds(G, p, G); if (typeof r === 'string') toast(r, 'bad'); else { snd('snip'); toast(`Saved ${r.n} seeds to your seed vault.`, 'good'); } live(); } break;
      case 'capbag': if (p) { const r = CAPS.bag(G, p); if (r) toast(r, 'bad'); else { snd('snip'); toast('Bagged a branch: its pods will give pure seed.', 'good'); } live(); } break;
      case 'capunbag': if (p) { CAPS.unbag(G, p); live(); } break;
      case 'capcoll': if (p) { const r = CAPS.collect(G, p); if (typeof r === 'string') toast(r, 'bad'); else { snd('snip'); toast(`Collected pollen: ${r.g} doses in the fridge.`, 'good'); } live(); } break;
      case 'capcross': if (p) { const r = CAPS.cross(G, p, +d.pid); if (r) toast(r, 'bad'); else { snd('snip'); toast('Crossed and tagged. Watch for the pod to swell.', 'good'); } live(); } break;
      case 'keepmom': if (p) { const r = MROOM.keep(MAIN, G, p); if (typeof r === 'string') toast(r, 'bad'); else { snd('snip'); toast(`Kept as a ${r.role}. It roots in the mother room (Nursery).`, 'good'); } view(); } break;
      case 'mroom': openSheet(mroomSheet); break;
      case 'harvest': if (p) { const S = SIM.species(p.sp), span = (p.ageH - (p.hvAgeH || 0)) / 24, r = SIM.harvest(G, p, { mode: d.hvm || undefined, sell: d.hvsell == null ? undefined : d.hvsell === '1' }); if (r) { r.days = span; p.hvAgeH = p.ageH; snd('harvest'); revealHarvest(S, r); } else toast('Removed.'); view(); } break;
      case 'removeplant': if (p) { if (!b.dataset.confirm) { b.dataset.confirm = 1; b.textContent = 'Tap again to pull it out'; break; } const u = snap([p]), W0 = G, i0 = G.plants.indexOf(p); SIM.remove(G, p); snd('prune'); toast('Plant removed.', 'good', () => { if (!W0.plants.includes(p)) W0.plants.splice(Math.max(0, i0), 0, p); u(); }); tab = 'plant'; view(); } break;
      case 'exportsave': exportSave(); break;
      case 'ver': if (devTap() === 1) checkVersion(true); break;
      case 'devtools': openSheet(devView); break;
      case 'share': { const url = location.protocol.startsWith('http') ? location.href.split('#')[0] : 'https://kreemlabs.github.io/The-grow-room-game/'; const data = { title: 'I Said I\'m a Herbalist', text: `I'm growing a ${level() >= 3 ? 'serious' : 'little'} garden in I Said I'm a Herbalist. Level ${level()}, ${(MAIN.harvests || []).length} harvests so far.`, url }; if (navigator.share) navigator.share(data).catch(() => { }); else (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => toast('Link copied.', 'good'), () => toast(url)); break; }
      case 'importsave': importSave(); break;
      case 'copysave': { const t = saveText(); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('Save copied. Paste it anywhere to keep it.', 'good'), () => { const i = $('#savepaste'); if (i) { i.value = t; i.select(); } toast('Copy the text in the box below.'); }); break; }
      case 'pastesave': { const i = $('#savepaste'); if (i && i.value.trim()) loadSaveObj(parseSave(i.value)); else toast('Paste a save first.'); break; }
      case 'install': if (installEvt) { installEvt.prompt(); installEvt.userChoice.finally(() => { installEvt = null; renderSheet(); }); } else toast(installHint()); break;
      case 'reset': if (b.dataset.confirm) { setMain(newRoom()); speed = 0; markSpeed(); tab = 'plant'; plantingSlot = null; knownAlerts = new Set(); view(); save(); info('welcome'); } else { b.dataset.confirm = 1; b.textContent = 'Tap again to wipe this room'; } break;
    }
  }
  for (const root of [$('#view'), $('#sheetbody')]) { root.addEventListener('input', onInput); root.addEventListener('change', onChange); root.addEventListener('click', onClick); }

  /* ---------- auto-pause ---------- */
  function alertsNow() {
    if (hard()) return []; // Hardcore: nothing calls you over
    const out = [], c = C();
    for (const p of G.plants) {
      const S = SIM.species(p.sp);
      for (const d of SIM.diagnose(G, p)) if (d.lvl === 'bad' || ['Overwatered', 'Powdery mildew', 'Hermaphrodite', 'Cold stress'].includes(d.title)) out.push([`${p.id}:${d.title}`, `${pName(p, S)}: ${d.title.toLowerCase()}`, p.id]);
      const h = SIM.harvestInfo(G, p); if (h.can && !h.dead && !h.male) out.push([`${p.id}:harvest`, `${pName(p, S)} is ready to harvest`, p.id]);
      if (!c.drip && p.mk !== 'hydro' && p.rz.water / p.rz.cap < (guided() ? 0.4 : 0.3)) out.push([`${p.id}:water`, `${pName(p, S)} needs water`, p.id]);
    }
    return out;
  }
  /* ----- attention across areas: tent, garden and nursery each have a dock badge, and a pill shows when a plant
     somewhere you are not looking needs you ----- */
  const AREAS = [['tent', 'Tent', 'thermo', 'plant'], ['garden', 'Garden', 'leaf', 'garden'], ['nurs', 'Nursery', 'tray', 'nurs']];
  const curArea = () => tab === 'nurs' ? 'nurs' : place === 'lab' ? 'kitchen' : world === 'garden' ? 'garden' : 'tent';
  function areaAlerts(k) {
    const W = k === 'tent' ? MAIN : k === 'garden' ? (MAIN.garden ? GW() : null) : MAIN.nursery ? NW() : null;
    if (!W || !W.plants || !W.plants.length || hard()) return [];
    if (k === 'nurs') return W.plants.filter(p => p.health > 0).flatMap(p => { const S = SIM.species(p.sp), st = NURSERY.status(W, p); return p.health < 60 ? [[`n:${p.id}:sick`, `${pName(p, S)} is struggling`, p.id, 'bad']] : st.txt === 'Ready to transplant' ? [[`n:${p.id}:tp`, `${pName(p, S)} is ready to transplant`, p.id, 'good']] : []; });
    const g0 = G; G = W; try { return alertsNow().map(a => [k[0] + ':' + a[0], a[1], a[2], /:harvest$/.test(a[0]) ? 'good' : 'bad']); } catch (e) { return []; } finally { G = g0; }
  }
  let areaT = 0, areaC = {}, areaKnown = null;
  function areaScan(force) {
    const now = performance.now(); if (!force && now - areaT < 1000) return areaC; areaT = now;
    areaC = {}; for (const [k] of AREAS) areaC[k] = areaAlerts(k);
    return areaC;
  }
  function areaBadges() {
    const A = areaScan();
    for (const [k, , , t] of AREAS) {
      const gb = $(`#tabs [data-t=${t}]`); if (!gb) continue; const l = A[k] || [], n = l.length, bad = l.some(a => a[3] === 'bad');
      let bd = gb.querySelector('.badge'); if (!n) { if (bd) bd.remove(); continue; }
      if (!bd) { bd = document.createElement('i'); bd.className = 'badge'; gb.appendChild(bd); } bd.textContent = n; bd.classList.toggle('good', !bad);
    }
    const here = curArea(), pills = AREAS.filter(([k]) => k !== here && (A[k] || []).length).map(([k, n, icn]) => { const l = A[k], a = l.find(x => x[3] === 'bad') || l[0];
      return `<button class="aal ${l.some(x => x[3] === 'bad') ? '' : 'good'}" data-goarea="${k}:${a[2]}:${a[0].split(':').pop()}">${ic(icn)}<b>${n}</b><span>${esc(a[1])}</span>${l.length > 1 ? `<em>+${l.length - 1}</em>` : ''}</button>`; }).join('');
    const el = $('#areaal'); if (el && el.dataset.h !== pills) { el.dataset.h = pills; el.innerHTML = pills; }
  }
  // new trouble in an area you are not looking at: say so once (and pause if auto-pause is on)
  function areaCheck() {
    const t0 = areaT, A = areaScan(); if (areaKnown && areaT === t0) return;
    const here = curArea(), keys = new Set(), fresh = [];
    for (const [k, n] of AREAS) for (const a of A[k] || []) { keys.add(a[0]); if (areaKnown && !areaKnown.has(a[0]) && k !== here) fresh.push([n, a]); }
    areaKnown = keys;
    if (!fresh.length) return;
    const [n, a] = fresh[0];
    toast(`${n}: ${a[1]}.${fresh.length > 1 ? ` +${fresh.length - 1} more.` : ''} Tap the alert to go there.`, a[3] === 'bad' ? 'bad' : '');
    if (a[3] === 'bad' && autoP() && speed > 0) { speed = 0; markSpeed(); }
    areaBadges();
  }
  /* ---------- v0.99 Home: one place to reach every part of the game. Big tiles with live badges, a "do this next"
     card, and the small extras (goals, story, helper, shows, photo, settings). The 3D room stays behind it. ---------- */
  let homeOn = false, homeT = 0;
  const HTILES = [
    ['tent', 'Grow room', 'sprout', '#38ffb0'], ['garden', 'Garden', 'leaf', '#c6ff3d'], ['nurs', 'Nursery', 'tray', '#3dffd8'], ['breed', 'Breeding', 'dna', '#ff8adf'],
    ['kitchen', 'Kitchen', 'pot', '#ff9a3d'], ['market', 'Market', 'coin', '#ffd76a'], ['shop', 'Shop', 'box', '#b48cff'], ['notes', 'Notebook', 'book', '#ff5cc8']];
  /* ---------- v1.07 quick menus: each Home tile drops down the menus of its area, and the same menu sits on a small
     button at the bottom of every room once its panel is closed. One list per area, one action per item. ---------- */
  const QA_NAME = { tent: 'Grow room', garden: 'Garden', nurs: 'Nursery', breed: 'Breeding', kitchen: 'Kitchen', market: 'Market', shop: 'Shop', notes: 'Notebook' };
  const QA_IC = { tent: 'sprout', garden: 'leaf', nurs: 'tray', breed: 'dna', kitchen: 'pot', market: 'coin', shop: 'box', notes: 'book' };
  const QA_HUE = { tent: '#38ffb0', garden: '#c6ff3d', nurs: '#3dffd8', breed: '#ff8adf', kitchen: '#ff9a3d', market: '#ffd76a', shop: '#b48cff', notes: '#ff5cc8' };
  function qaItems(k) {
    const n = (l, f) => (l || []).filter(f).length, guide = ['guide', 'Plant guide', 'book'];
    if (k === 'tent') { const free = SIM.slots(MAIN) - MAIN.plants.length;
      return [['plants', 'Plants', 'sprout', `${n(MAIN.plants, p => p.health > 0)}`], ['climate', 'Climate', 'thermo'], free > 0 ? ['plantnew', 'Plant', 'plus', `${free} free`] : null, ['gear', 'Tent gear', 'box'], guide]; }
    if (k === 'garden') return [['plants', 'Plants', 'sprout', MAIN.garden && n(MAIN.garden.plants, p => p.health > 0) ? `${n(MAIN.garden.plants, p => p.health > 0)}` : ''], ['site', 'Site & weather', 'sun'], ['gear', 'Garden gear', 'box'], guide];
    if (k === 'nurs') return [['open', 'Starts & clones', 'tray'], ['sow', 'Sow seeds', 'plus'], ['gear', 'Nursery gear', 'box'], guide];
    if (k === 'breed') return [['mother', 'Mother room', 'sprout'], ['hunt', 'Pheno hunt', 'search'], window.HUNT && HUNT.shelf(MAIN).length ? ['finds', 'Pheno finds', 'star', `${HUNT.shelf(MAIN).length}`] : null, ['sow', 'Seed vault', 'dna'], window.STRAINS ? ['seeds', 'Seed collection', 'star', STRAINS.on(MAIN) ? seedCount() : ''] : null];
    if (k === 'kitchen') { const b = (MAIN.batches || []).length; return [['make', 'Make', 'flask', b ? `${b} on` : ''], window.BLEND ? ['blend', 'Blends', 'drop'] : null, ['machines', 'Machines', 'gauge'], ['book', 'Recipes', 'star'], ['gear', 'Buy machines', 'box']]; }
    if (k === 'market') { const os = MAIN.orders || [], d = window.ORDERS ? n(os, o => ORDERS.canDeliver(MAIN, o)) : 0;
      return [['home', 'Overview', 'layers'], ['care', 'Patients', 'heart', careN() ? `${careN()} waiting` : ''], ['orders', 'Orders', 'box', d ? `${d} ready` : os.length ? `${os.length}` : ''], ['store', 'Sell', 'gauge'], ['inv', 'My stuff', 'layers']]; }
    if (k === 'shop') return SHOP_PLACES.map(([id, nm, icn]) => [id, nm, icn]);
    if (k === 'notes') return [['journal', 'Journal', 'book'], ['diary', 'Grow diary', 'book'], ['reel', 'Share a montage', 'cam'], guide, ['book', 'Recipes', 'star'], areaLock('crew') ? null : ['crew', 'Helper', 'user'], areaLock('shows') ? null : ['shows', 'Shows', 'cup']];
    return [];
  }
  const qaList = k => qaItems(k).filter(Boolean).map(([id, nm, icn, s]) => `<button class="qa-i" data-qa="${k}:${id}">${ic(icn)}<b>${nm}</b>${s ? `<small>${esc(s)}</small>` : ''}</button>`).join('');
  /* ---------- v1.10 all-plants overview: Plants (Home menu, room menu button) opens every plant in that area at a
     glance, worst first is not used: sites stay in order so the list matches the room. Tap a card to open that plant. ---------- */
  function plantsOverview(k) {
    const W = k === 'garden' ? GW() : MAIN, g0 = G; G = W;
    try {
      const NS = SIM.slots(W), live = W.plants.filter(p => p.health > 0), free = Math.max(0, NS - W.plants.length);
      const al = areaAlerts(k), need = new Set(al.filter(a => a[3] === 'bad').map(a => String(a[2]))), ready = new Set(al.filter(a => a[3] === 'good').map(a => String(a[2])));
      const nLoud = live.filter(p => { const Lo = loudNow(p); return Lo && Lo.lv >= 3; }).length;
      const nm = k === 'garden' ? 'Garden' : 'Grow room', sub = [`${live.length} growing`, free ? `${free} free` : '', nLoud ? `${nLoud} loud ${nLoud > 1 ? 'noses' : 'nose'}` : '', need.size ? `${need.size} need you` : '', ready.size ? `${ready.size} ready` : ''].filter(Boolean).join(' · ');
      const cards = Array.from({ length: NS }, (_, i) => {
        const p = W.plants.find(q => q.slot === i);
        if (!p) return `<button class="potc empty pov-c" data-povnew="${k}:${i}"><span class="pring">${ic('plus')}</span><span class="pctx"><b>Site ${i + 1}</b><small>Empty · tap to plant</small></span></button>`;
        const S = SIM.species(p.sp), j = topJob(p), ht = p.health > 70 ? 'good' : p.health > 40 ? 'warn' : 'bad';
        const wp = p.mk === 'hydro' || !p.rz ? null : Math.round(100 * p.rz.water / Math.max(1e-6, p.rz.cap)), id = String(p.id);
        const flag = need.has(id) ? 'bad' : ready.has(id) ? 'good' : '';
        const stats = [`${ic('drop')} ${wp == null ? 'hydro' : wp + '%'}`, `${ic('sprout')} ${Math.round(p.height || 0)} cm`, `site ${i + 1}`].map(x => `<span>${x}</span>`).join('');
        return `<button class="potc pov-c ${flag ? 'pov-' + flag : ''} ${W.sel === p.id ? 'on' : ''}" data-goarea="${k}:${id}:pov">${pRing(p, ht)}<span class="pctx"><b>${esc(pName(p, S))}</b><small>${loudBadge(p, S)}${stName(p)} · ${Math.floor(p.ageH / 24) + 1} d old</small></span><span class="pov-s">${stats}</span><em class="job ${j[0]}">${esc(j[1])}</em></button>`;
      }).join('');
      const empty = !W.plants.length ? `<p class="sub">Nothing planted here yet. Tap a site to choose a plant.</p>` : '';
      return `${sheetHead(k === 'garden' ? 'leaf' : 'sprout', `${nm} plants`, sub)}${empty}<div class="pov-g">${cards}</div>`;
    } finally { G = g0; }
  }
  function openPlantsOverview(k) { openSheet(() => plantsOverview(k)); }
  function qaGo(k, id) {
    if (sheetFn) closeSheet(); setHome(false); qaPop(false); plantingSlot = null; $('#view').scrollTop = 0;
    const notes = t => { tab = 'notes'; notesTab = t; drawer = true; view(); };
    if (id === 'guide') { notes('plants'); return; }
    if (id === 'reel') { reelOpen(null, 'journey'); return; }
    if (k === 'tent' || k === 'garden') {
      if (id === 'gear') { openShop(k); return; }
      world = k === 'garden' ? 'garden' : 'room'; place = k === 'garden' ? 'garden' : 'grow'; drawer = true;
      if (id === 'plants') { tab = k === 'garden' && !GW().plants.length ? 'garden' : 'plant'; if (k === 'garden') gardenSub = tab; else tentSub = tab; syncWorld(); setDrawer(false); view(); openPlantsOverview(k); return; }
      if (id === 'plantnew') { let i = 0; while (MAIN.plants.some(p => p.slot === i)) i++; tab = 'plant'; tentSub = 'plant'; syncWorld(); plantingSlot = i; focus = i; view(); return; }
      tab = id === 'climate' ? 'room' : id === 'site' ? 'garden' : 'plant';
      if (k === 'garden' && tab === 'plant' && !GW().plants.length) tab = 'garden';
      if (k === 'garden') gardenSub = tab; else tentSub = tab;
      syncWorld(); view(); return;
    }
    if (k === 'nurs' || k === 'breed') {
      if (id === 'gear') { openShop('nurs'); return; }
      if (id === 'sow') { openSow(); return; }
      if (id === 'finds') { openFinds(); return; }
      if (id === 'seeds') { openBook(); return; }
      goArea('nurs');
      const el = id === 'mother' ? '#nbreed' : id === 'hunt' ? '#nhunt' : null;
      if (el) setTimeout(() => { const e = $(el); if (e) e.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 80);
      return;
    }
    if (k === 'kitchen' || k === 'market') {
      if (id === 'gear') { openShop('kitchen'); return; }
      if (id === 'book') { tab = 'notes'; notesTab = 'book'; bookTab = 'kitchen'; drawer = true; view(); return; }
      tab = 'proc'; place = 'lab'; drawer = true; procTab = id === 'machines' ? 'gear' : id; syncWorld(); view(); return;
    }
    if (k === 'shop') { openShop(id); return; }
    if (k === 'notes') { notes(id); return; }
  }
  // which area's menu the bottom button opens: wherever the 3D scene is now
  const qaArea = () => drawer && tab === 'notes' ? 'notes' : drawer && tab === 'shop' ? 'shop' : tab === 'proc' ? (procKit() ? 'kitchen' : 'market') : tab === 'nurs' ? 'nurs' : place === 'lab' ? 'kitchen' : world === 'garden' ? 'garden' : 'tent';
  /* ---------- v1.16 command deck: everything hangs off the bottom-left area button. Closed, it is the small
     area button. With a panel open it becomes a bar along the bottom: area button, the panel's own section menu
     (moved down from the top of the panel), close. Tapping the area button opens the menu: every area of the game,
     the chosen area's actions and the extras, scrollable, growing out of the corner. ---------- */
  let qaOpen = false, qaH = '', qaView = null;
  function qaPop(on) { qaOpen = !!on; if (!qaOpen) qaView = null; qaSync(true); }
  // the panel's top-level section menu (not the plant's own tabs): its buttons are mirrored on the deck bar
  function deckSeg() {
    const v = $('#view'); if (!v || !drawer) return null;
    return v.querySelector('.placeseg, .seg.shopat, .seg.segtop') || [...v.querySelectorAll('.subtabs')].find(x => !x.closest('.pstick')) || null;
  }
  function qaMenu(cur) {
    const v = qaView || cur, A = areaScan(), D = homeData();
    const tiles = [['home', 'Home', 'home', '#3ff3ff']].concat(HTILES).map(([k, nm, icn, hue]) => {
      const t = D[k], al = A[k] || [], lk = areaLock(k); if (lk) return `<button class="dk-a lk" data-hlock="${k}" style="--h:${hue}">${ic('lock')}<span>${nm}</span></button>`; const n = (t && t.badge) || al.length, bad = al.some(a => a[3] === 'bad') || (t && t.tone === 'bad');
      return `<button class="dk-a ${k === v ? 'on' : ''} ${k === cur ? 'here' : ''}" data-qav="${k}" style="--h:${hue}">${ic(icn)}<span>${nm}</span>${n ? `<em class="${bad ? '' : 'good'}">${n}</em>` : ''}</button>`; }).join('');
    const dd = dailyOn() && DAILY.today(MAIN), dn = dd ? dd.list.filter(g => g.done).length : 0, camp = MAIN.story && MAIN.story.ch === 'own';
    const ex = [dd && dd.list.length ? ['goals', 'star', `Today ${dn}/${dd.list.length}`] : null, camp ? ['story', 'heart', unread() ? `Story · ${unread()} new` : 'Story'] : null, areaLock('crew') ? null : ['crew', 'user', 'Helper'], areaLock('shows') ? null : ['shows', 'cup', 'Shows'], ['photo', 'cam', 'Photo'], ['set', 'gear', 'Settings'], devOn() ? ['dev', 'bolt', 'Dev'] : null].filter(Boolean)
      .map(([k, icn, nm]) => `<button class="dk-x2" data-hgo="${k}">${ic(icn)}<span>${nm}</span></button>`).join('');
    const hv = v === 'home', N = hv ? homeNext() : null;
    const list = hv ? `<button class="qa-i dk-next ${N.tone}" ${N.data}>${ic(N.ic)}<b>${esc(N.t)}</b><small>${esc(N.s)}</small></button><button class="qa-i" data-qahome="1">${ic('layers')}<b>Open Home overview</b></button>` : qaList(v);
    const hue = v === 'home' ? '#3ff3ff' : QA_HUE[v];
    return `<div class="dk-grid">${tiles}</div><div class="dk-sec" style="--h:${hue}"><div class="qa-hd">${ic(v === 'home' ? 'home' : QA_IC[v])}<b>${v === 'home' ? 'Home' : QA_NAME[v]}</b>${v === cur && !hv ? '<small>you are here</small>' : ''}</div><div class="dk-list">${list}</div></div><div class="dk-ex">${ex}</div>`;
  }
  function qaSync(force) {
    const el = $('#qabtn'); if (!el) return;
    const ie = $('#inspect'), co = $('#coach'), hide = homeOn || (!drawer && co && !co.hidden && phoneLay()) || !!photo || (ie && !ie.hidden) || (window.CINE && CINE.busy()) || document.body.classList.contains('cine-on') || !MAIN;
    if (hide) { if (!el.hidden) { el.hidden = true; qaOpen = false; qaView = null; } return; }
    const k = qaArea(), A = areaScan(), al = A[k] || [], bad = al.some(a => a[3] === 'bad');
    const seg = deckSeg(), rail = seg ? [...seg.querySelectorAll('button')].map((b, i) => `<button class="dk-r ${b.classList.contains('on') ? 'on' : ''} ${b.classList.contains('coach-hl') ? 'coach-hl' : ''}" data-rail="${i}" ${b.disabled ? 'disabled' : ''}>${b.innerHTML}</button>`).join('') : '';
    const ttl = ($('#ptitle') || {}).textContent || QA_NAME[k];
    const h = `<div class="qa-pop" ${qaOpen ? '' : 'hidden'}>${qaOpen ? qaMenu(k) : ''}</div><div class="dk-bar"><button class="qa-b ${qaOpen ? 'on' : ''}" data-qab="1" aria-label="Menu" title="Menu">${ic(QA_IC[k])}<i class="qa-car">${qaOpen ? '▾' : '▴'}</i>${al.length ? `<em class="${bad ? '' : 'good'}">${al.length}</em>` : ''}</button>${drawer ? `<div class="dk-rail">${rail || `<span class="dk-t">${esc(ttl)}</span>`}</div><button class="dk-c" data-dkc="1" aria-label="Close panel">×</button>` : ''}</div>`;
    el.style.setProperty('--h', QA_HUE[k]); el.classList.toggle('deck', !!drawer);
    if (force || h !== qaH) { qaH = h; el.innerHTML = h; const r = el.querySelector('.dk-rail'), on = r && r.querySelector('.on'); if (on && r.scrollWidth > r.clientWidth) r.scrollLeft = Math.max(0, on.offsetLeft - r.offsetLeft - (r.clientWidth - on.offsetWidth) / 2); }
    // closed: sit just above the plant strip when it shows, else at the bottom edge. Open: the bar docks at the bottom (CSS)
    if (drawer) el.style.bottom = '';
    else { const st = $('#strip'), r = st && st.offsetParent && st.children.length ? st.getBoundingClientRect() : null;
      el.style.bottom = (r && r.height > 0 && getComputedStyle(st).opacity !== '0' ? Math.round(innerHeight - r.top + 10) : 16) + 'px'; }
    if (el.hidden) el.hidden = false;
  }
  $('#qabtn').addEventListener('click', e => { e.stopPropagation(); const b = e.target.closest('button'); if (!b) return; snd('tick');
    if (b.dataset.qab) { qaPop(!qaOpen); return; }
    if (b.dataset.qav) { qaView = b.dataset.qav; qaSync(true); return; }
    if (b.dataset.qahome) { qaPop(false); setHome(true); return; }
    if (b.dataset.dkc) { qaPop(false); setDrawer(false); return; }
    if (b.dataset.rail != null) { const s = deckSeg(), o = s && s.querySelectorAll('button')[+b.dataset.rail]; if (o) o.click(); qaSync(true); return; }
    if (b.dataset.hgo) { qaPop(false); homeGo(b.dataset.hgo, b.dataset); return; }
    if (b.dataset.dgo || b.dataset.goarea || b.dataset.next) { qaPop(false); onClick(e); return; }
    if (b.dataset.qa) { const [k, id] = b.dataset.qa.split(':'); qaGo(k, id); } });
  document.addEventListener('pointerdown', e => { if (qaOpen && !e.target.closest('#qabtn')) qaPop(false); }, true);
  let homeMenu = null;
  // v1.45: Breeding and Kitchen appear when they have something to do, with a New badge until first opened
  function homeShow(k) {
    if (MAIN.devEver || MAIN.tileSeen && MAIN.tileSeen[k]) return true;
    const lv = level(), stock = (MAIN.stock || []).length;
    if (areaLock(k)) return true;
    if (k === 'breed') return lv >= 3 || (window.BREED && BREED.bank(MAIN).length > 0) || !!(MAIN.nursery && MAIN.nursery.plants && MAIN.nursery.plants.length) || !!(window.HUNT && (HUNT.get(MAIN).cur || HUNT.shelf(MAIN).length));
    if (k === 'kitchen') return lv >= 2 || stock > 0 || (MAIN.batches || []).length > 0;
    return true;
  }
  const homeNew = k => (k === 'breed' || k === 'kitchen') && !(MAIN.tileSeen && MAIN.tileSeen[k]);
  function homeSeen(k) { if (!homeNew(k)) return; MAIN.tileSeen = MAIN.tileSeen || {}; MAIN.tileSeen[k] = 1; }
  function homeData() {
    const A = areaScan(), out = {}, n = (l, f) => (l || []).filter(f || (() => 1)).length;
    const tile = (k, sub, badge, tone) => { out[k] = { sub, badge: badge || 0, tone: tone || (badge ? 'go' : '') }; };
    const ar = k => { const l = A[k] || [], bad = l.some(a => a[3] === 'bad'); return [l.length, l.length ? (bad ? 'bad' : 'go') : '']; };
    const say = (b, t, sub) => !b ? sub : t === 'bad' ? `${b} need${b === 1 ? 's' : ''} you` : `${b} ready`;
    { const W = MAIN, live = n(W.plants, p => p.health > 0), free = SIM.slots(W) - W.plants.length, [b, t] = ar('tent');
      tile('tent', say(b, t, live ? `${live} growing${free > 0 ? ` · ${free} free` : ''}` : 'Empty · plant something'), b, t); }
    { const [b, t] = ar('garden'); const W = MAIN.garden; const live = W ? n(W.plants, p => p.health > 0) : 0;
      tile('garden', say(b, t, W ? (live ? `${live} outdoors` : 'Beds empty') : 'Open air, real sun'), b, t); }
    { const [b, t] = ar('nurs'); const N = MAIN.nursery; tile('nurs', say(b, t, N && N.plants && N.plants.length ? `${N.plants.length} starts · clones` : 'Seeds · cuttings'), b, t); }
    { let sub = 'Seeds · pollen · phenos', b = 0; const seeds = window.BREED ? BREED.bank(MAIN).reduce((s, e) => s + (e.n || 0), 0) : 0;
      if (seeds) sub = `${seeds} seed${seeds === 1 ? '' : 's'} in the vault`;
      if (window.HUNT) { const H = HUNT.get(MAIN); if (H.cur) { if (HUNT.ready(MAIN)) { b = 1; sub = 'Hunt ready · pick keepers'; } else sub = `Hunt day ${Math.floor(HUNT.dayOf(MAIN)) + 1} of ${HUNT.DAYS}`; } else if (HUNT.shelf(MAIN).length) { b = H.unseen || 0; sub = `${HUNT.shelf(MAIN).length} pheno find${HUNT.shelf(MAIN).length > 1 ? 's' : ''} to plant`; } }
      tile('breed', sub, b); }
    { const bs = MAIN.batches || [], stock = n(MAIN.stock, it => !it.prod && it.g > 0.5);
      tile('kitchen', bs.length ? `${bs.length} batch${bs.length > 1 ? 'es' : ''} on` : stock ? 'Turn crops into products' : 'Dry · cure · make', 0); }
    { const os = MAIN.orders || [], d = window.ORDERS ? n(os, o => ORDERS.canDeliver(MAIN, o)) : 0;
      tile('market', d ? `${d} ready to deliver` : os.length ? `${os.length} order${os.length > 1 ? 's' : ''} open` : 'Orders · sell · my stuff', d); }
    tile('shop', 'Gear · seeds · feed', 0);
    tile('notes', `Level ${level()} · diary · guide`, 0);
    return out;
  }
  // the single most useful thing to do now; every option maps to an existing action
  function homeNext() {
    const A = areaScan(), nm = { tent: 'Grow room', garden: 'Garden', nurs: 'Nursery' };
    const pick = tone => { for (const k of ['tent', 'garden', 'nurs']) { const a = (A[k] || []).find(x => x[3] === tone); if (a) return a.concat(k); } return null; };
    let a = pick('bad'); if (a) return { tone: 'bad', ic: 'drop', t: a[1], s: nm[a[4]], data: `data-goarea="${a[4]}:${a[2]}:${a[0].split(':').pop()}"` };
    const d = window.ORDERS ? (MAIN.orders || []).filter(o => ORDERS.canDeliver(MAIN, o)) : [];
    if (d.length) return { tone: 'go', ic: 'coin', t: `Deliver ${d.length} order${d.length > 1 ? 's' : ''}`, s: money(d.reduce((s, o) => s + o.pay, 0)) + ' waiting', data: 'data-hgo="market"' };
    a = pick('good'); if (a) return { tone: 'go', ic: 'check', t: a[1], s: nm[a[4]], data: `data-goarea="${a[4]}:${a[2]}:${a[0].split(':').pop()}"` };
    { const o = !story() && campObj(); if (o && !o.wait && o.cur) return { tone: 'go', ic: 'star', t: o.cur.t, s: `Chapter ${MAIN.camp.ch + 1} · ${o.C.title}${o.cur.prog ? ' · ' + o.cur.prog : ''}`, data: `data-stgo="${o.cur.g.go}:${o.cur.g.k}"` }; }
    if (window.HUNT && HUNT.shelf(MAIN).length && HUNT.get(MAIN).unseen) return { tone: 'go', ic: 'star', t: `Plant out your pheno finds (${HUNT.shelf(MAIN).length})`, s: 'Finds shelf', data: 'data-hgo="finds"' };
    if (window.HUNT && HUNT.get(MAIN).cur && HUNT.ready(MAIN)) return { tone: 'go', ic: 'dna', t: 'Pick your pheno keepers', s: 'Hunt bench', data: 'data-hgo="breed"' };
    if (SIM.slots(MAIN) > MAIN.plants.length) { let i = 0; while (MAIN.plants.some(p => p.slot === i)) i++; return { tone: '', ic: 'sprout', t: `Plant site ${i + 1}`, s: 'Grow room', data: `data-hgo="plantat" data-i="${i}"` }; }
    const dd = dailyOn() && DAILY.today(MAIN), g = dd && dd.list.find(x => !x.done);
    if (g) return { tone: '', ic: 'star', t: g.t, s: "Today's goal", data: `data-dgo="${g.k}"` };
    return { tone: '', ic: 'sun', t: hard() ? 'Walk the rooms' : 'All calm', s: 'Skip to next morning', data: 'data-next="1"' };
  }
  function homeHTML() {
    const D = homeData(), N = homeNext(), L = level(), lo = LEVELS[L - 1] || 0, hi = LEVELS[L] || lo + 1, pct = Math.min(100, ((MAIN.xp || 0) - lo) / (hi - lo) * 100);
    const dd = dailyOn() && DAILY.today(MAIN), dn = dd ? dd.list.filter(g => g.done).length : 0, camp = MAIN.story && MAIN.story.ch === 'own';
    const tiles = HTILES.filter(h => homeShow(h[0])).map(([k, name, icn, hue]) => { const t = D[k], on = homeMenu === k, lk = areaLock(k); if (lk) return `<button class="hm-t lk" data-hlock="${k}" style="--h:${hue}"><span class="hm-ti">${ic('lock')}</span><b>${name}</b><small>Chapter ${lk}</small></button>`; return `<button class="hm-t ${t.tone}${on ? ' open' : ''}" data-hmenu="${k}" aria-expanded="${on}" style="--h:${hue}"><span class="hm-ti">${ic(icn)}</span><b>${name}</b><small>${esc(t.sub)}</small>${t.badge ? `<i class="hm-b">${t.badge}</i>` : homeNew(k) ? '<i class="hm-b new">New</i>' : ''}<i class="hm-car">${on ? '▴' : '▾'}</i></button>${on ? `<div class="hm-dd" style="--h:${hue}">${qaList(k)}</div>` : ''}`; }).join('');
    const ex = [dd && dd.list.length ? ['goals', 'star', `Today ${dn}/${dd.list.length}`] : null, camp ? ['story', 'heart', unread() ? `Story · ${unread()} new` : 'Story'] : null, ['guide', 'book', 'Guide'], areaLock('crew') ? null : ['crew', 'user', 'Helper'], areaLock('shows') ? null : ['shows', 'cup', 'Shows'], ['photo', 'cam', 'Photo'], ['set', 'gear', 'Settings'], devOn() ? ['dev', 'bolt', 'Dev'] : null].filter(Boolean)
      .map(([k, icn, n]) => `<button class="hm-x" data-hgo="${k}">${ic(icn)}<span>${n}</span></button>`).join('');
    return `<div class="hm-card"><div class="hm-hd"><span class="hm-k">HOME · DAY ${day(MAIN.hour)}</span><button class="hm-lv" data-hgo="notes"><b>${L}</b><span><i style="width:${pct.toFixed(0)}%"></i></span></button><button class="hm-cl" data-hgo="close" aria-label="Close home">✕</button></div>
      <button class="hm-next ${N.tone}" ${N.data}><span class="hm-ni">${ic(N.ic)}</span><span class="hm-nt"><small>DO THIS NEXT</small><b>${esc(N.t)}</b><em>${esc(N.s)}</em></span><span class="hm-go">›</span></button>
      <div class="hm-grid">${tiles}</div><div class="hm-xr">${ex}</div></div>`;
  }
  function homeLive(force) {
    if (!homeOn) return; const now = performance.now(); if (!force && now - homeT < 900) return; homeT = now;
    const el = $('#home'), h = homeHTML(); if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; }
  }
  // v1.00: no bottom bar. The Home button in the top bar carries one badge for everything waiting on the Home tiles
  function homeBadge() {
    const b = $('#homebtn'); if (!b) return; const D = homeData(), ks = Object.keys(D), n = ks.reduce((s, k) => s + D[k].badge, 0), bad = ks.some(k => D[k].badge && D[k].tone === 'bad');
    let bd = b.querySelector('.badge'); if (!n) { if (bd) bd.remove(); return; }
    if (!bd) { bd = document.createElement('i'); bd.className = 'badge'; b.appendChild(bd); } bd.textContent = n; bd.classList.toggle('good', !bad);
  }
  function setHome(on) {
    homeOn = !!on; const el = $('#home'); document.getElementById('app').classList.toggle('home-open', homeOn); $('#homebtn').classList.toggle('on', homeOn);
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', homeOn ? b.dataset.t === 'home' : drawer && b.dataset.t === dockOf()));
    if (!homeOn) homeMenu = null; qaOpen = false;
    if (homeOn) { if (sheetFn) closeSheet(); setDrawer(false); document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === 'home')); el.hidden = false; homeLive(true); requestAnimationFrame(() => el.classList.add('open')); }
    else { el.classList.remove('open'); setTimeout(() => { if (!homeOn) el.hidden = true; }, 200); }
  }
  const dockGo = t => { const b = $(`#tabs [data-t=${t}]`); if (b) b.click(); };
  function homeGo(k, d) {
    setHome(false);
    if (k === 'close') return;
    if (k === 'tent' || k === 'garden' || k === 'shop') { dockGo(k === 'tent' ? 'plant' : k); return; }
    if (k === 'nurs') { goArea('nurs'); return; }
    if (k === 'finds') { openFinds(); return; }
    if (k === 'breed') { goArea('nurs'); setTimeout(() => { const e = $('#nbreed'); if (e) e.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 80); return; }
    if (k === 'kitchen' || k === 'market') { plantingSlot = null; tab = 'proc'; place = 'lab'; procTab = k === 'kitchen' ? 'make' : (MAIN.orders || []).some(o => window.ORDERS && ORDERS.canDeliver(MAIN, o)) ? 'orders' : 'home'; drawer = true; $('#view').scrollTop = 0; syncWorld(); view(); return; }
    if (k === 'care') { plantingSlot = null; tab = 'proc'; place = 'lab'; procTab = 'care'; drawer = true; $('#view').scrollTop = 0; view(); return; }
    if (k === 'notes' || k === 'crew' || k === 'shows') { plantingSlot = null; tab = 'notes'; notesTab = k === 'notes' ? 'journal' : k; drawer = true; $('#view').scrollTop = 0; view(); return; }
    if (k === 'plantat') { world = 'room'; place = 'grow'; tab = 'plant'; tentSub = 'plant'; syncWorld(); plantingSlot = +d.i; focus = +d.i; drawer = true; $('#view').scrollTop = 0; view(); return; }
    if (k === 'guide') { qaGo('notes', 'guide'); return; }
    if (k === 'goals') { dailySheet(); return; }
    if (k === 'story') { campSheet(); return; }
    if (k === 'photo') { photoOpen(); return; }
    if (k === 'set') { openSettings(); return; }
    if (k === 'dev') { openSheet(devView); return; }
  }
  $('#homebtn').addEventListener('click', () => { snd('tick'); setHome(!homeOn); });
  $('#home').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) { if (e.target.id === 'home') setHome(false); return; }
    snd('tick');
    if (b.dataset.hmenu) { // v1.43: tapping a tile opens its main page at once; the small arrow opens the quick menu
      const k = b.dataset.hmenu, first = (qaItems(k) || []).filter(Boolean)[0]; homeSeen(k);
      if (!first || e.target.closest('.hm-car')) { homeMenu = homeMenu === k ? null : k; homeLive(true); return; }
      qaGo(k, first[0]); return;
    }
    if (b.dataset.qa) { const [k, id] = b.dataset.qa.split(':'); qaGo(k, id); return; }
    if (b.dataset.hgo) { homeGo(b.dataset.hgo, b.dataset); return; }
    setHome(false); onClick(e);
  });
  function goArea(k, pid, kind) {
    if (sheetFn) closeSheet(); plantingSlot = null; drawer = true; $('#view').scrollTop = 0;
    if (k === 'nurs') { tab = 'nurs'; nursTab = 'tray'; if (place === 'lab') place = world === 'garden' ? 'garden' : 'grow'; syncWorld(); view(); return; }
    world = k === 'garden' ? 'garden' : 'room'; place = k === 'garden' ? 'garden' : 'grow'; tab = 'plant';
    syncWorld(); const W = G, p = W.plants.find(q => String(q.id) === String(pid));
    if (p) { W.sel = p.id; focus = p.slot; ptab = kind === 'harvest' ? 'harvest' : kind === 'water' ? 'feed' : 'care'; }
    if (k === 'garden') gardenSub = 'plant'; else tentSub = 'plant';
    view();
  }
  // guided games look ahead: if a new problem is coming within the next 12 game hours, pause before the plant is hurt
  let earlyT = 0, earlyH = -99; const earlySeen = new Set();
  function earlyWarn() {
    if (!guided() || !autoP() || speed <= 0 || G !== MAIN || (window.CINE && CINE.busy())) return false;
    const now = performance.now(); if (now - earlyT < 1500 || MAIN.hour - earlyH < 3) return false;
    earlyT = now; earlyH = MAIN.hour;
    const f = forecastCare(12, true); if (!f) return false;
    const key = f.pid + ':' + f.title + ':' + Math.floor(MAIN.hour / 24); if (earlySeen.has(key) || knownAlerts.has(f.pid + ':' + (f.diag || 'water'))) return false;
    earlySeen.add(key); if (earlySeen.size > 60) earlySeen.clear();
    speed = 0; markSpeed();
    const p = G.plants.find(q => q.id === f.pid); if (p) { G.sel = p.id; focus = p.slot; }
    lastFix = f.kind === 'water' ? 'ptab:feed' : (fixFor(f.title.split(': ').slice(1).join(': ')) || '');
    toast(`Heads up: ${f.title.replace(': ', ' may get ')} in about ${f.h} h. Paused so you can act now.${lastFix ? ' Tap to fix.' : ''}`, 'bad');
    return true;
  }
  function checkAlerts() {
    areaCheck();
    const now = alertsNow(), keys = new Set(now.map(a => a[0]));
    const fresh = now.filter(a => !knownAlerts.has(a[0]));
    knownAlerts = keys;
    if (fresh.length && autoP() && speed > 0) {
      speed = 0; markSpeed();
      G.sel = fresh[0][2];
      if (tab === 'plant' && plantingSlot == null) { ptab = fresh[0][0].endsWith('harvest') ? 'harvest' : fresh[0][0].endsWith('water') ? 'feed' : 'care'; view(); }
      lastFix = fixFor(fresh[0][1]) || (fresh[0][0].endsWith('water') ? 'ptab:feed' : ''); toast(`Paused: ${fresh[0][1]}.${lastFix ? ' Tap to fix.' : ''}`, 'bad');
      return;
    }
    earlyWarn();
  }

  /* ---------- next morning: a once-a-day routine. Jump to 9:00 tomorrow, stop early only for real trouble, then show what changed ---------- */
  function mSnap() {
    const W = [['Tent', MAIN]].concat(MAIN.garden ? [['Garden', MAIN.garden]] : []);
    return { money: MAIN.money, logs: W.map(([, w]) => (w.log || [])[0]), plants: W.flatMap(([where, w]) => w.plants.map(p => ({ where, w, id: p.id, h: p.height, hp: p.health, st: p.stage, y: p.yieldMass || 0 }))) };
  }
  let mornBusy = false;
  function nextMorning() {
    if (coopBlock()) return;
    if (mornBusy || (window.CINE && CINE.busy()) || !MAIN.plants.concat(MAIN.garden ? MAIN.garden.plants : []).length) { if (!mornBusy) toast('Plant something first, then skip to the next morning.'); return; }
    mornBusy = true; speed = 0; markSpeed();
    const s0 = mSnap(), target = Math.ceil((MAIN.hour + 12 - 9) / 24) * 24 + 9; // the next 9:00 that is at least 12 hours away
    const g0 = G; let known = new Set(alertsNow().map(a => a[0])), stop = null, n = 0;
    const dry0 = new Set(MAIN.plants.concat(MAIN.garden ? MAIN.garden.plants : []).filter(p => p.rz && p.rz.water / p.rz.cap < 0.12).map(p => p.id));
    try {
      while (MAIN.hour < target && n < 48) {
        for (const p of MAIN.plants.concat(MAIN.garden ? MAIN.garden.plants : [])) if (p.lastFeed && p.lastFeed.tank) Object.assign(p.lastFeed, recipeOf(p));
        SIM.step(MAIN); n++; if (G.hour % 6 === 0) { observe(); expertTick(); helperTick(); } trendRec(MAIN); trendRec(MAIN.garden); trendRec(MAIN.nursery);
        if (n % 2 === 0 || MAIN.hour >= target) { if (hard()) continue; const now = alertsNow(), fresh = now.filter(a => !known.has(a[0]) && !a[0].endsWith(':harvest') && !a[0].endsWith(':water')); known = new Set(now.map(a => a[0]));
          // a pot at 30% can wait for the morning; only a pot that is nearly bone dry wakes you
          const dry = MAIN.plants.concat(MAIN.garden ? MAIN.garden.plants : []).find(p => p.health > 0 && p.mk !== 'hydro' && p.rz.water / p.rz.cap < 0.12 && !dry0.has(p.id));
          if (dry && !fresh.length) fresh.push([dry.id + ':dry', `${pName(dry, SIM.species(dry.sp))} is drying out`, dry.id]);
          if (fresh.length && MAIN.hour < target) { stop = fresh[0]; break; } }
      }
    } finally { G = g0; mornBusy = false; }
    knownAlerts = new Set(alertsNow().map(a => a[0]));
    snd('open'); view(); save(); morningReport(s0, stop);
  }
  function morningReport(s0, stop, away) {
    const hh = MAIN.hour % 24, hrs = `${String(hh).padStart(2, '0')}:00`;
    const logs = []; [MAIN].concat(MAIN.garden ? [MAIN.garden] : []).forEach((w, i) => { for (const e of w.log || []) { if (e === s0.logs[i]) break; if (e.level === 'bad' || e.level === 'warn' || e.level === 'good') logs.push(e); } });
    const rows = s0.plants.map(o => { const p = o.w.plants.find(q => q.id === o.id); if (!p) return ''; const S = SIM.species(p.sp), wf = p.mk === 'hydro' ? 1 : p.rz.water / p.rz.cap, dh = p.height - o.h, dhp = p.health - o.hp;
      const issues = diag(o.w, p).filter(x => x.lvl === 'bad' || x.lvl === 'warn').map(x => x.title).slice(0, 2);
      const bits = [dh >= 0.05 ? `+${fmt(dh, dh < 3 ? 1 : 0)} cm` : 'no growth', p.stage !== o.st ? `now ${stName(p).toLowerCase()}` : '', Math.abs(dhp) >= 1 && !hard() ? `health ${dhp > 0 ? '+' : ''}${fmt(dhp)}` : ''].filter(Boolean).join(' · ');
      return `<div class="mrow ${p.health <= 0 ? 'dead' : issues.length ? 'warn' : ''}"><span class="mw"><i style="height:${Math.round(wf * 100)}%" class="${wf < 0.3 && !hard() ? 'low' : ''}"></i></span><span class="ltx"><b>${esc(pName(p, S))} <em>${o.where}</em></b><small>${esc(bits)}</small>${issues.length ? `<small class="miss">${esc(issues.join(' · '))}</small>` : ''}</span>${hard() ? `<span class="mhp" style="color:inherit">${p.mk === 'hydro' ? '' : fmt(wf * 100) + '%'}</span>` : `<span class="mhp ${p.health < 70 ? 'bad' : ''}">${fmt(p.health)}%</span>`}</div>`; }).join('');
    const thLim = hard() ? 0.85 : 0.5, thirsty = MAIN.plants.some(p => p.health > 0 && p.mk !== 'hydro' && p.rz.water / p.rz.cap < thLim), gthirsty = MAIN.garden && MAIN.garden.plants.some(p => p.health > 0 && p.mk !== 'hydro' && p.rz.water / p.rz.cap < thLim); // in Hardcore the button is simply there, it is not a hint
    const dm = Math.round(MAIN.money - s0.money);
    openSheet(Object.assign(() => `<div class="shd"><b>${away ? 'While you were away' : stop ? 'Woken early' : 'Good morning'}</b><small>${away ? (away >= 48 ? Math.round(away / 24) + ' days' : away + ' h') + ' · ' : ''}Day ${day(MAIN.hour)} · ${hrs}${dm ? ` · ${dm > 0 ? '+' : ''}${money(dm)}` : ''}</small></div>
      ${stop ? `<div class="mstop">${ic('info')}<span>${esc(stop[1])}</span></div>` : ''}<div class="mlist">${rows}</div>
      ${logs.length ? `<div class="mlog">${logs.slice(0, 4).map(e => `<p class="${e.level}">${esc(e.text)}</p>`).join('')}</div>` : ''}
      <div class="row mact">${thirsty ? `<button class="btn" data-mwater="t">${ic('drop')} Water and feed tent</button>` : ''}${gthirsty ? `<button class="btn" data-mwater="g">${ic('drop')} Water and feed garden</button>` : ''}<button class="btn pri" data-next="1">${ic('sun')} Next morning</button></div>`, { live: true }));
  }

  /* ---------- live clock: time keeps running while the app is closed, like a real grow ---------- */
  const LIVE_CAP_H = 24 * 30;
  const liveOn = () => !!(MAIN && MAIN.opt && MAIN.opt.live && MAIN.opt.welcomed && !story());
  function stepOnce() {
    for (const p of MAIN.plants.concat(MAIN.garden ? MAIN.garden.plants : [])) if (p.lastFeed && p.lastFeed.tank) Object.assign(p.lastFeed, recipeOf(p));
    SIM.step(MAIN); if (G.hour % 6 === 0) { observe(); expertTick(); helperTick(); } trendRec(MAIN); trendRec(MAIN.garden); trendRec(MAIN.nursery);
  }
  let liveBusy = false;
  function catchUp() {
    if (!MAIN || liveBusy || titleOn || (window.COOP && COOP.guest())) return;
    const now = Date.now();
    if (!liveOn() || !MAIN.liveAt) { MAIN.liveAt = now; return; }
    const gap = (now - MAIN.liveAt) / 3.6e6, hrs = Math.min(LIVE_CAP_H, Math.floor(gap));
    if (hrs < 1) { acc += Math.max(0, gap); MAIN.liveAt = now; return; }
    liveBusy = true; const s0 = mSnap(), g0 = G;
    MAIN.awayRun = true; // night raids are worse when nobody is home
    try { for (let i = 0; i < hrs; i++) stepOnce(); } finally { G = g0; liveBusy = false; MAIN.awayRun = false; }
    acc += hrs >= LIVE_CAP_H ? 0 : gap - hrs; MAIN.liveAt = now;
    knownAlerts = new Set(alertsNow().map(a => a[0]));
    save(); view();
    if (hrs >= 3 && !(window.CINE && CINE.busy())) morningReport(s0, null, hrs);
  }
  // keep the clock in step with real time while the app is open (speed buttons still run it faster)
  function liveTick(dt) { if (!liveOn() || liveBusy || titleOn) return; if (Date.now() - (MAIN.liveAt || 0) > 120000) { catchUp(); return; } if (speed === 0) acc += dt / 3600; MAIN.liveAt = Date.now(); }

  /* ---------- care reminders: look ahead in a copy of the game and remind before trouble ---------- */
  function forecastCare(hrs, skipHarvest) {
    if (!MAIN || !MAIN.plants.concat(MAIN.garden ? MAIN.garden.plants : []).some(p => p.health > 0)) return null;
    let W; try { W = JSON.parse(JSON.stringify(MAIN)); if (W.garden && window.GARDEN && GARDEN.link) GARDEN.link(W); } catch (e) { return null; }
    const all = () => W.plants.concat(W.garden ? W.garden.plants : []);
    const bad0 = new Set(); all().forEach(p => SIM.diagnose(W.garden && W.garden.plants.includes(p) ? W.garden : W, p).forEach(d => { if (d.lvl === 'bad') bad0.add(p.id + d.title); }));
    const g0 = G; let hit = null;
    try {
      G = W;
      for (let h = 1; h <= (hrs || 48) && !hit; h++) {
        SIM.step(W);
        for (const p of all()) { if (p.health <= 0) continue; const w = W.garden && W.garden.plants.includes(p) ? W.garden : W, S = SIM.species(p.sp), nm = pName(p, S);
          if (p.mk !== 'hydro' && p.rz.water / p.rz.cap < 0.2) { hit = { h, pid: p.id, kind: 'water', title: `${nm} needs water`, body: `The ${w.outdoor ? 'garden' : 'tent'} pot is nearly dry. Water it soon or it will wilt.` }; break; }
          const d = SIM.diagnose(w, p).find(x => x.lvl === 'bad' && !bad0.has(p.id + x.title)); if (d) { hit = { h, pid: p.id, kind: 'diag', diag: d.title, title: `${nm}: ${d.title.toLowerCase()}`, body: 'Open the game and check on it.' }; break; }
          const hv = skipHarvest ? {} : SIM.harvestInfo(w, p); if (hv.can && !hv.dead) { hit = { h, title: `${nm} is ready to harvest`, body: 'Harvest it at its peak.' }; break; } }
      }
    } catch (e) { hit = null; } finally { G = g0; }
    return hit;
  }
  let remindT = 0;
  async function scheduleCare() {
    clearTimeout(remindT);
    if (!MAIN || !MAIN.opt.remind || !('Notification' in window) || Notification.permission !== 'granted' || !liveOn()) return;
    const f = hard() ? { h: 25, title: 'Time to walk your rooms', body: 'It has been a while since you looked at your plants.' } : forecastCare(), rem = f ? { at: Date.now() + Math.max(0.25, f.h - 1) * 3.6e6, title: f.title, body: f.body } : null;
    try { const c = await caches.open('growroom-remind'); if (rem) await c.put('remind.json', new Response(JSON.stringify(rem))); else await c.delete('remind.json'); } catch (e) { }
    if (rem) remindT = setTimeout(() => showCare(rem), rem.at - Date.now()); // fires if the browser keeps the app alive in the background
  }
  async function showCare(rem) {
    if (!document.hidden) return;
    try { const reg = await navigator.serviceWorker.ready; reg.showNotification(rem.title, { body: rem.body, icon: 'icons/herbalist-app-192-v168.png', badge: 'icons/herbalist-badge-96-v168.png', tag: 'care' }); } catch (e) { try { new Notification(rem.title, { body: rem.body, icon: 'icons/herbalist-app-192-v168.png' }); } catch (e2) { } }
  }
  async function enableRemind() {
    if (!('Notification' in window)) { toast('This browser cannot show notifications.', 'bad'); return false; }
    let p = Notification.permission; if (p === 'default') { try { p = await Notification.requestPermission(); } catch (e) { } }
    if (p !== 'granted') { toast('Notifications are blocked. Allow them for this site in your browser settings.', 'bad'); return false; }
    try { const reg = await navigator.serviceWorker.ready; if (reg.periodicSync) { const st = await navigator.permissions.query({ name: 'periodic-background-sync' }); if (st.state === 'granted') await reg.periodicSync.register('care', { minInterval: 3 * 3.6e6 }); } } catch (e) { }
    toast('Care reminders on.', 'good'); return true;
  }

  /* ---------- title menu: continue, new game, three save slots ---------- */
  function slotInfo(i) {
    try { const raw = localStorage.getItem(slotKey(i)); if (!raw) return null; const g = JSON.parse(raw); if (!g || g.v !== 3) return null;
      const st = g.story && g.story.ch === 'lab' ? 'Prologue · Halcyon lab' : g.camp && g.play !== 'free' ? SAGA.label(g) : g.play !== 'free' && g.story ? 'Story' : `Free play · ${g.opt && g.opt.mode === 'grower' ? 'Hardcore' : 'Guided'}`;
      const live = (g.plants || []).filter(p => p.health > 0).length + ((g.garden && g.garden.plants) || []).filter(p => p.health > 0).length;
      const ago = g.savedAt ? Math.max(0, Date.now() - g.savedAt) : 0, agoT = !g.savedAt ? '' : ago < 3.6e6 ? 'just now' : ago < 864e5 ? Math.round(ago / 3.6e6) + ' h ago' : Math.round(ago / 864e5) + ' d ago';
      return { day: day(g.hour), st, live, money: g.money, agoT, dev: !!g.devEver };
    } catch (e) { return null; }
  }
  let titleOn = false, titleFrom = 'boot', tPane = 'main', tNew = { kind: 'story', mode: 'guided', slot: 1 }, tDel = 0;
  function showTitle(from) {
    titleFrom = from || 'boot'; titleOn = true; tPane = 'main'; tDel = 0; speed = 0; markSpeed(); closeSheet(); setDrawer(false);
    let el = $('#title'); if (!el) { el = document.createElement('div'); el.id = 'title'; document.body.appendChild(el); el.addEventListener('click', onTitle); }
    drawTitle(); el.hidden = false; document.body.classList.add('title-on'); requestAnimationFrame(() => el.classList.add('on')); if (window.SFX && SFX.theme) SFX.theme(true);
  }
  function hideTitle() { const el = $('#title'); titleOn = false; if (window.SFX && SFX.theme) SFX.theme(false); document.body.classList.remove('title-on'); if (!el) return; el.classList.remove('on'); setTimeout(() => { if (!titleOn) el.hidden = true; }, 500); }
  function drawTitle() {
    const el = $('#title'); if (!el) return; const cur = slotInfo(curSlot), any = [1, 2, 3].some(i => slotInfo(i));
    const slotRow = (i, act) => { const s = slotInfo(i); return `<div class="tslot ${i === curSlot ? 'cur' : ''} ${act === 'new' && tNew.slot === i ? 'pick' : ''}"><button class="tsl" data-t="${act === 'new' ? 'nslot' : 'load'}" data-i="${i}"><b>Slot ${i}${i === curSlot ? ' · current' : ''}${s && s.dev ? ' <em class="devtag">TEST</em>' : ''}</b><small>${s ? `Day ${s.day} · ${esc(s.st)} · ${s.live} plant${s.live === 1 ? '' : 's'} · ${money(s.money)}${s.agoT ? ' · ' + s.agoT : ''}` : 'Empty'}</small></button>${act === 'load' && s ? (tDel === i ? `<button class="tdel sure" data-t="del" data-i="${i}">Delete?</button>` : `<button class="tdel" data-t="askdel" data-i="${i}" aria-label="Delete slot ${i}">✕</button>`) : ''}</div>`; };
    const panes = {
      main: `${cur ? `<button class="tb pri" data-t="cont"><b>Continue</b><small>Slot ${curSlot} · Day ${cur.day} · ${esc(cur.st)}</small><i class="tgo"></i></button>` : ''}
        <button class="tb ${cur ? 'sec' : 'pri'}" data-t="new"><b>New game</b><small>Story campaign or free play</small><i class="tgo"></i></button>
        <div class="tlinks">${any ? `<button class="tli" data-t="loadp"><b>Load game</b><small>3 save slots</small></button>` : ''}${window.COOP ? `<button class="tli" data-t="coop"><b>Play together</b><small>Up to 4 players</small></button>` : ''}</div>
        <div class="trow"><button class="tlk" data-t="import">Import save</button><span></span><button class="tlk" data-t="set">Settings</button></div>`,
      new: `<h3>New game</h3><div class="tpick">${[['story', 'Story', 'Sixteen chapters. You\'re the herbalist upstairs. Help people, and find out who is spreading the blight.'], ['free', 'Free play', 'Your own tent and $1,500. Guided or Hardcore, no deadlines.']].concat(devUnlocked() ? [['dev', 'Developer sandbox', 'Free play with developer tools on: unlimited money, every level, time skip. Marked as a test save.']] : []).map(([k, t, d]) => `<button class="tk ${tNew.kind === k ? 'on' : ''}" data-t="kind" data-k="${k}"><b>${t}</b><small>${d}</small>${k === 'story' ? '<em>Recommended</em>' : ''}</button>`).join('')}</div>
        ${tNew.kind === 'story' ? '' : `<h4>Free play mode</h4><div class="tseg tmode">${[['guided', 'Guided', 'Ideal ranges, tips, and a warning before things go wrong.'], ['grower', 'Hardcore', 'Readings only. It never says what is wrong. You find it.']].map(([k, t, d]) => `<button class="${tNew.mode === k ? 'on' : ''}" data-t="mode" data-k="${k}"><b>${t}</b><small>${d}</small></button>`).join('')}</div>`}
        <h4>Save slot</h4>${[1, 2, 3].map(i => slotRow(i, 'new')).join('')}
        ${slotInfo(tNew.slot) ? `<p class="twarn">Slot ${tNew.slot} will be replaced.</p>` : ''}
        <button class="tb pri" data-t="go"><b>Start</b></button><button class="tb ghost" data-t="back">Back</button>`,
      load: `<h3>Load game</h3>${[1, 2, 3].map(i => slotRow(i, 'load')).join('')}<button class="tb ghost" data-t="back">Back</button>`,
    };
    el.innerHTML = `<div class="tbg"><i class="tcone"></i>${'<b></b>'.repeat(7)}</div><div class="tgrid"></div><div class="tin ${tPane === 'main' ? '' : 'sub'}"><div class="tlogo"><img class="tmark" src="icons/herbalist-logo-v168.webp" onerror="this.onerror=null;this.src='icons/herbalist-logo-v168.png'" alt=""><h1><em>I SAID I'M A</em>HERBALIST</h1><p>The healing's in the feeling.</p></div><div class="tmenu">${panes[tPane]}</div><div class="tfoot"><span class="tpres">Presented by <b>Budalogue</b></span><button class="tver" data-t="ver">Version ${APP_VERSION} · ${APP_BUILD}${verMsg ? ' · ' + verMsg : ''}</button></div></div>`;
  }
  function onTitle(e) {
    const b = e.target.closest('[data-t]'); if (!b) return; const t = b.dataset.t, i = +b.dataset.i; snd('tick');
    if (t === 'cont') { hideTitle(); if (titleFrom === 'boot') enterGame(); return; }
    if (t === 'new') { const empty = [1, 2, 3].find(k => !slotInfo(k)); tNew.slot = empty || curSlot; tPane = 'new'; }
    else if (t === 'loadp') { tPane = 'load'; tDel = 0; }
    else if (t === 'back') tPane = 'main';
    else if (t === 'kind') tNew.kind = b.dataset.k;
    else if (t === 'mode') tNew.mode = b.dataset.k;
    else if (t === 'nslot') tNew.slot = i;
    else if (t === 'askdel') tDel = i;
    else if (t === 'del') { try { localStorage.removeItem(slotKey(i)); } catch (er) { } tDel = 0; if (i === curSlot) { holdSave = true; try { sessionStorage.setItem('growroom.title', '1'); } catch (er) { } location.reload(); return; } }
    else if (t === 'load') { if (!slotInfo(i)) { tNew.slot = i; tPane = 'new'; } else if (i === curSlot && titleFrom === 'game') { hideTitle(); return; } else { save(); switchSlot(i, null); return; } }
    else if (t === 'go') { save(); try { localStorage.removeItem(slotKey(tNew.slot)); } catch (er) { } switchSlot(tNew.slot, { kind: tNew.kind, mode: tNew.kind === 'story' ? 'guided' : tNew.mode }); return; }
    else if (t === 'import') { hideTitle(); importSave(); return; }
    else if (t === 'set') { hideTitle(); openSettings(); return; }
    else if (t === 'coop') { hideTitle(); if (titleFrom === 'boot') enterGame(); openSheet(coopView); return; }
    else if (t === 'ver') { checkVersion(true); return; }
    drawTitle();
  }
  function switchSlot(i, fresh) {
    holdSave = true;
    try { localStorage.setItem('growroom.slot', String(i)); sessionStorage.setItem('growroom.enter', fresh ? JSON.stringify(fresh) : '1'); } catch (e) { }
    const el = $('#title'); if (el) el.classList.add('out');
    setTimeout(() => location.reload(), 250);
  }
  // after the title (or straight after a slot switch): rewards, catch-up, and the opening of a new game
  function enterGame(fresh) {
    if (fresh && fresh.kind) {
      G.opt.mode = fresh.kind === 'story' ? 'guided' : fresh.mode || 'guided'; MAIN.play = fresh.kind === 'story' ? 'story' : 'free';
      if (fresh.kind === 'story') { startStory(); MAIN.play = 'story'; save(); return; }
      G.opt.welcomed = true; G.opt.live = true; MAIN.liveAt = Date.now();
      if (fresh.kind === 'dev') { G.opt.live = false; MAIN.dev = { on: 1, inf: 1, care: 1, at: Date.now() }; MAIN.devEver = 1; MAIN.xp = Math.max(MAIN.xp || 0, LEVELS[LEVELS.length - 1]); devApply(); }
      save(); plantingSlot = focus; tab = 'plant'; drawer = true; view();
      if (fresh.kind === 'dev') { toast('Developer sandbox: tools are under Dev in the menu.', 'good'); return; }
      if (hard()) { hcall('mara', ['Hardcore. I won\'t call to say something is wrong.', 'Read the meters. Look at the leaves. Trust yourself.']); return; }
      hcall('mara', ['Mara here. Free play: no story, no deadlines.', 'Pick a plant for site 1. Tap the sun icon to skip to the next morning.']);
      return;
    }
    if (G.opt.welcomed && window.ORDERS && !story()) { const d = ORDERS.daily(MAIN); if (d) { queueFx(() => celebrate({ kind: 'daily', title: `Day ${d.streak} streak`, sub: `+${money(d.cash)} · +${d.xp} XP. Come back tomorrow for more${d.day7 === 7 ? '' : `; day 7 pays ${money(500)}`}.`, extra: `<div class="dtrack">${[50, 75, 100, 150, 200, 250, 500].map((c, k) => `<span class="${k < d.day7 ? 'on' : ''}"><b>${k + 1}</b><small>$${c}</small></span>`).join('')}</div>`, btn: 'Collect' })); gainXP(d.xp); } }
    if (!G.opt.welcomed && !G.plants.length) { showTitle('boot'); tNew.slot = curSlot; tPane = 'new'; drawTitle(); return; }
    if (MAIN.opt.live === undefined) { MAIN.opt.live = true; MAIN.liveAt = Date.now(); } // real-time clock is on by default from v0.32
    if (!liveOn()) toast(`Welcome back. Day ${day(G.hour)}. Press play or the sun icon to continue.`);
    if (!story()) setHome(true);
    catchUp();
  }

  /* ---------- v1.27 Install app sticker: floats on the title menu for players still in a browser tab.
     Android Chrome: one tap opens Chrome's own install (a real app, no Chrome badge). iPhone/iPad Safari: short Share > Add to Home Screen steps. ---------- */
  const INST_KEY = 'growroom.instNo', INST_DAYS = 7;
  let instOpen = false, instH = '';
  const instIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const instDone = () => { try { return matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: minimal-ui)').matches || navigator.standalone === true || document.referrer.startsWith('android-app://'); } catch (e) { return false; } };
  const instNo = () => { try { return Date.now() < +(localStorage.getItem(INST_KEY) || 0); } catch (e) { return false; } };
  const IIC = {
    dl: '<svg viewBox="0 0 24 24"><path d="M12 3v11m-4.5-4.5L12 14l4.5-4.5"/><path d="M5 15v3.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V15"/></svg>',
    share: '<svg viewBox="0 0 24 24"><path d="M12 15V3.5M8 7l4-4 4 4"/><path d="M8.5 10H6.5A1.5 1.5 0 0 0 5 11.5v8A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 17.5 10h-2"/></svg>',
    add: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8.5v7M8.5 12h7"/></svg>',
  };
  function instWant() {
    if (instDone() || instNo()) return false;
    if (!(window.__bip || instIOS())) return false; // nothing we can offer (desktop without the prompt, already installed, other browsers)
    if (!titleOn || tPane !== 'main') return false; // on New game and Load it would cover the name
    if (document.body.classList.contains('cine-on') || (window.CINE && CINE.busy && CINE.busy())) return false;
    if (window.COOP && COOP.on && COOP.on()) return false;
    if (sheetFn) return false;
    return true;
  }
  function instSync() {
    let el = $('#inststk'); const want = instWant();
    if (!want) { if (el && !el.hidden) { el.hidden = true; instOpen = false; } return; }
    if (!el) { el = document.createElement('div'); el.id = 'inststk'; el.hidden = true; document.body.appendChild(el); el.addEventListener('click', instClick); }
    const ios = !window.__bip && instIOS();
    const h = `<div class="is-tag ${instOpen ? 'open' : ''}"><button class="is-go" data-ist="go" aria-expanded="${instOpen}"><span class="is-ic">${IIC.dl}</span><span class="is-tx"><b>Install app</b><small>Full screen · works offline</small></span></button><button class="is-x" data-ist="no" aria-label="Not now">×</button>${ios && instOpen ? `<ol class="is-steps"><li><span>${IIC.share}</span><em>Tap <b>Share</b> in Safari's bar</em></li><li><span>${IIC.add}</span><em>Pick <b>Add to Home Screen</b></em></li></ol>` : ''}</div>`;
    if (h !== instH) { instH = h; el.innerHTML = h; }
    el.className = 'on-title';
    if (el.hidden) { el.hidden = false; }
  }
  async function instClick(e) {
    const b = e.target.closest('[data-ist]'); if (!b) return; e.stopPropagation(); snd('tick');
    if (b.dataset.ist === 'no') { try { localStorage.setItem(INST_KEY, String(Date.now() + INST_DAYS * 864e5)); } catch (er) { } instSync(); return; }
    const P = window.__bip;
    if (P) { window.__bip = null; try { P.prompt(); const r = await P.userChoice; if (r && r.outcome === 'accepted') toast('Installing I Said I\'m a Herbalist…', 'good'); } catch (er) { } instSync(); return; }
    instOpen = !instOpen; instSync();
  }
  addEventListener('tgrg-bip', () => instSync());
  addEventListener('appinstalled', () => { window.__bip = null; instSync(); toast('Installed. Open it from your home screen.', 'good'); });
  setInterval(instSync, 600);
  /* ---------- co-op: up to 4 people in one game (js/coop.js). One player holds the controls and runs the game; the rest watch live ---------- */
  const COOP_LOCAL = ['noAutoGfx', 'noamb', 'nofx', 'nomus', 'roomLo', 'still', 'remind', 'vol', 'musVol', 'hi', 'inspect']; // settings that stay on each phone
  const coopStrip = (k, v) => (k === 'sel' || k === 'opt' || k === 'savedAt' || k === 'liveAt' || k === 'main' || k === '_gc') ? undefined : v;
  const coopKey = () => { try { return JSON.stringify(MAIN, coopStrip); } catch (e) { return ''; } };
  // the parts of the game an action changes (money, plants, store, orders), so watching around doesn't count as an action
  const coopCore = () => { const W = [MAIN, MAIN.garden, MAIN.nursery].filter(w => w && w.plants && w.plants.length); /* areas made on first view don't count */ return JSON.stringify([MAIN.money, MAIN.xp, W.map(w => (w.plants || []).map(p => [p.id, p.harvests, p.train, p.prune, p.rz && Math.round(p.rz.water * 10), p.stage])), MAIN.stock, MAIN.orders, MAIN.batches, MAIN.cells, MAIN.seeds]); };
  let coopK0 = '', coopDrift = 0, coopNote = null, coopNoteT = 0;
  function coopApply(g, by, loud) {
    const old = MAIN; if (!old || !g || !g.opt) return;
    for (const k of COOP_LOCAL) { if (old.opt && old.opt[k] !== undefined) g.opt[k] = old.opt[k]; else delete g.opt[k]; }
    const wk = G === old ? 'm' : old.garden && G === old.garden ? 'g' : old.nursery && G === old.nursery ? 'n' : 'm';
    const s1 = old.sel, s2 = old.garden && old.garden.sel, h0 = old.hour;
    for (const [a, b] of [[old, g], [old.garden, g.garden], [old.nursery, g.nursery]]) if (a && b && TRD.has(a)) TRD.set(b, TRD.get(a));
    MAIN = g; if (g.garden) GARDEN.link(g);
    if (g.plants.some(p => p.id === s1)) g.sel = s1;
    if (g.garden && g.garden.plants.some(p => p.id === s2)) g.garden.sel = s2;
    G = wk === 'g' && g.garden ? GW() : wk === 'n' && g.nursery ? g.nursery : g;
    if (g.hour !== h0) { trendRec(MAIN); trendRec(MAIN.garden); trendRec(MAIN.nursery); }
    coopK0 = coopKey(); coopC0 = coopCore(); coopDrift = performance.now();
    if (loud) { view(); if (sheetFn) renderSheet(true); }
  }
  // runs every frame while in a room; true while watching (someone else holds the controls)
  function coopTick() {
    COOP.tick();
    const g = COOP.guest();
    if (g && coopK0 && performance.now() - coopDrift > 2000) { coopDrift = performance.now(); coopFlush(true); }
    if (coopNote && performance.now() > coopNoteT) { coopNote = null; coopBar(); }
    return g;
  }
  function coopBlock() { if (!window.COOP || !COOP.guest()) return false; toast(`${COOP.ctlName()} runs the clock. Tap Take controls to change the speed or skip days.`, 'warn'); coopBar(); return true; }
  // everyone acts at once: a watcher's change is worked out as a small patch (what changed since the last shared game) and sent to the player who runs the clock
  const DEL = { $del: 1 };
  const isO = v => v && typeof v === 'object' && !Array.isArray(v);
  function coopDiff(a, b, path, out) {
    if (a === b) return out;
    if (typeof a === 'number' && typeof b === 'number') { out.push([path, { $add: b - a }]); return out; }
    if (Array.isArray(a) && Array.isArray(b)) {
      const keyed = x => x.every(e => isO(e) && e.id != null);
      if (keyed(a) && keyed(b)) {
        const ma = new Map(a.map(e => [e.id, e])), mb = new Map(b.map(e => [e.id, e]));
        for (const [id, e] of mb) { if (!ma.has(id)) out.push([path.concat('@' + id), e]); else coopDiff(ma.get(id), e, path.concat('@' + id), out); }
        for (const id of ma.keys()) if (!mb.has(id)) out.push([path.concat('@' + id), DEL]);
        return out;
      }
      if (JSON.stringify(a) !== JSON.stringify(b)) out.push([path, b]);
      return out;
    }
    if (isO(a) && isO(b)) {
      for (const k of new Set(Object.keys(a).concat(Object.keys(b)))) {
        if (!(k in b)) out.push([path.concat(k), DEL]); else if (!(k in a)) out.push([path.concat(k), b[k]]); else coopDiff(a[k], b[k], path.concat(k), out);
      }
      return out;
    }
    out.push([path, b]); return out;
  }
  function coopPatch(list) {
    for (const [path, v] of list) {
      let o = MAIN, ok = true;
      for (let i = 0; i < path.length - 1 && ok; i++) {
        const k = path[i];
        if (k[0] === '@' && Array.isArray(o)) { o = o.find(e => String(e.id) === k.slice(1)); ok = !!o; }
        else { if (o[k] == null) o[k] = {}; o = o[k]; }
      }
      if (!ok) continue;
      const k = path[path.length - 1];
      if (k[0] === '@' && Array.isArray(o)) {
        const i = o.findIndex(e => String(e.id) === k.slice(1));
        if (v && v.$del) { if (i >= 0) o.splice(i, 1); }
        else if (i < 0 || !isO(o[i])) { // a new thing (plant, order): if both players made one with the same number, give this one the next free number
          if (v && o.some(e => e.id === v.id)) { const nid = Math.max(...o.map(e => +e.id || 0)) + 1; v.id = nid; const par = path.length > 1 ? null : MAIN; if (par && par.nextId <= nid) par.nextId = nid + 1; }
          o.push(v);
        } else o[i] = v;
      } else if (v && v.$del) delete o[k];
      else if (v && typeof v.$add === 'number') o[k] = (+o[k] || 0) + v.$add;
      else o[k] = v;
    }
    if (G && G.plants && !G.plants.some(p => p.id === G.sel)) G.sel = null;
  }
  let coopC0 = '';
  function coopFlush(needCore) {
    if (!window.COOP || !COOP.guest() || !MAIN || !coopK0) return;
    const k = coopKey(); if (k === coopK0) return;
    const c = coopCore(), core = c !== coopC0;
    let d = [];
    if (core || !needCore) { try { d = coopDiff(JSON.parse(coopK0), JSON.parse(k), [], []); } catch (e) { } }
    coopK0 = k; coopC0 = c; coopDrift = performance.now();
    if (d.length) { COOP.act(JSON.stringify(d)); coopNote = { text: 'Sent' }; coopNoteT = performance.now() + 900; coopBar(); }
  }
  const coopGuard = e => {
    if (!window.COOP || !COOP.guest() || !MAIN || e.target.closest('[data-coop],#coopwatch,#coopnote,#title')) return;
    setTimeout(() => coopFlush(false), 0); setTimeout(() => coopFlush(false), 500); setTimeout(() => coopFlush(false), 2500);
  };
  document.addEventListener('click', coopGuard, true); document.addEventListener('change', coopGuard, true);
  function coopFind(id) { for (const [w, W] of [['room', MAIN], ['garden', MAIN.garden], ['nursery', MAIN.nursery]]) { const p = W && (W.plants || []).find(q => q.id === id); if (p) return [w, p]; } return [null, null]; }
  function coopShow(pg) {
    const [w, p] = coopFind(pg.id); if (!p) { toast('That plant is gone.'); return; }
    if (w === 'nursery') { toast('That plant is in the nursery.'); return; }
    if (w === 'garden') { world = 'garden'; place = 'grow'; tab = 'plant'; } else { world = 'room'; place = 'grow'; tab = 'plant'; }
    if (homeOn) setHome(false); syncWorld(); G.sel = p.id; focus = p.slot; cam = 'pot'; view();
  }
  function coopBar() {
    const btn = $('#coopbtn'); if (!btn) return;
    const on = window.COOP && COOP.on(), ps = on ? COOP.players() : [];
    btn.classList.toggle('on', !!on);
    btn.innerHTML = `${ic('user')}${on ? `<span class="cdots">${ps.filter(p => p.on).map(p => `<span class="cd${p.ctl ? ' ctl' : ''}" style="background:${p.col}"></span>`).join('')}</span>` : ''}`;
    let w = $('#coopwatch');
    if (!w) { w = document.createElement('div'); w.id = 'coopwatch'; w.className = 'coopw'; $('#stage').appendChild(w); w.addEventListener('click', e => { const b = e.target.closest('[data-coop]'); if (b) coopClick(b.dataset.coop, b); else openSheet(coopView); }); }
    const guest = on && COOP.guest(), asking = on && COOP.asking();
    let html = '';
    if (on && COOP.status() === 'lost') html = `<span class="cw">${ic('info')} Reconnecting to the room…</span>`;
    else if (on && !COOP.players().some(p => p.ctl)) html = `<span class="cw">${ic('info')} Connecting…</span>`;
    else if (guest) html = `<span class="cd" style="background:${COOP.ctlCol()}"></span><span class="cw"><b>${esc(COOP.ctlName())}</b> runs the clock</span>${asking === COOP.pid() ? '<span class="cw sub">asked…</span>' : '<button class="cb" data-coop="ask">Take controls</button>'}`;
    else if (on && asking) html = `<span class="cw"><b>${esc(COOP.players().find(p => p.id === asking)?.n || 'Someone')}</b> wants the controls</span><button class="cb" data-coop="give" data-to="${esc(asking)}">Hand over</button><button class="cb alt" data-coop="keep">Keep</button>`;
    if (coopNote) html = (html ? html.replace(/<button[^]*$/, '') + '<span class="cw sub">·</span>' : '') + `<span class="cw">${esc(coopNote.text)}</span>${coopNote.pg ? '<button class="cb" data-coop="show">Show</button>' : ''}`;
    w.innerHTML = html; w.hidden = !html;
    if (sheetFn === coopView) renderSheet();
  }
  function coopView() {
    const C = window.COOP, nm = esc(C.name()), inRoom = C.on(), lr = C.linkRoom();
    if (!C.ready()) return `${sheetHead('user', 'Play together', 'Up to 4 people in one game')}<div class="ssec"><p>Co-op needs a free cloud room that is set up once. Paste its address here (it looks like <code>https://your-game-default-rtdb.asia-southeast1.firebasedatabase.app</code>).</p></div>
      <div class="list"><div class="lrow"><input id="coopdb" class="search" placeholder="https://…firebasedatabase.app" autocomplete="off" style="flex:1"></div></div><button class="btn pri" data-coop="savedb">Save</button>`;
    if (!inRoom) {
      const can = MAIN && MAIN.opt && (MAIN.opt.welcomed || MAIN.plants.length);
      return `${sheetHead('user', 'Play together', 'Up to 4 people in one game, at the same time')}
      <div class="list"><div class="lrow"><span class="ltx"><b>Your name</b></span><input id="coopname" class="search" maxlength="14" value="${nm}" placeholder="Name" autocomplete="off" style="width:150px"></div></div>
      ${lr ? `<button class="btn pri" data-coop="join" data-id="${esc(lr)}">Join the room</button><p class="sub">You join someone else's game. Your own saves stay as they are.</p>` : ''}
      ${can ? `<button class="btn ${lr ? '' : 'pri'}" data-coop="create">Start a room with this game</button><p class="sub">Friends join from a link. You keep this game in your save slot too.</p>` : ''}
      <div class="ssec"><h4>Join with a code</h4></div><div class="list"><div class="lrow"><input id="coopcode" class="search" placeholder="Room code or link" autocomplete="off" style="flex:1"><button class="btn sm" data-coop="join">Join</button></div></div>
      <div class="ssec"><h4>How it works</h4><p>Everyone plays the same game at the same time: water, plant, buy and sell, and the others see it within a few seconds. One phone runs the clock (speed and skipping days); anyone can ask to take that over, and if that player leaves the next one does.</p></div>`;
    }
    const ps = C.players(), ctl = C.ctl(), asking = C.asking(), p = sel();
    return `${sheetHead('user', 'Play together', `Room ${esc(C.room().toUpperCase())} · ${ps.filter(x => x.on).length} of ${C.MAX} here`)}
      <div class="ssec"><h4>Invite</h4></div><div class="crow"><button class="btn sm pri" data-coop="wa">WhatsApp</button><button class="btn sm" data-coop="share">Share</button><button class="btn sm" data-coop="copy">Copy link</button></div>
      <div class="ssec"><h4>Players</h4></div><div class="list">${ps.map(x => `<div class="lrow"><span class="cdot" style="background:${x.col};opacity:${x.on ? 1 : 0.35}"></span><span class="ltx"><b>${esc(x.n || 'Player')}${x.me ? ' (you)' : ''}</b><small>${x.ctl ? 'Runs the clock' : x.on ? 'Playing' : 'Away'}${asking === x.id ? ' · asking for the controls' : ''}</small></span>${ctl && !x.me && x.on ? `<button class="btn sm" data-coop="give" data-to="${esc(x.id)}">Hand over</button>` : ''}</div>`).join('')}</div>
      ${ctl ? '' : asking === C.pid() ? '<p class="sub">Asked. They can say yes, or it moves to you in 20 seconds if nobody answers.</p>' : '<button class="btn pri" data-coop="ask">Take controls</button>'}
      ${p ? `<button class="btn" data-coop="ping">Point everyone to ${esc(pName(p, SIM.species(p.sp)))}</button>` : ''}
      <div class="ssec"><p>${ctl ? 'You run the clock on this phone. Everyone can water, buy, sell and plant at the same time.' : 'Water, plant, buy and sell as normal; it goes to everyone. Only the player running the clock sets the speed and skips days.'}</p></div>
      <button class="btn ghost" data-coop="leave">Leave the room</button>`;
  }
  const coopMsg = () => `Grow with me in Grow Room. Tap to join: ${COOP.link()}`;
  function coopName() { const i = $('#coopname'); const n = ((i && i.value) || COOP.name() || '').trim().slice(0, 14); if (!n) { toast('Type your name first.', 'warn'); if (i) i.focus(); } return n; }
  const coopErr = e => toast({ nodb: 'Co-op is not set up yet.', noroom: 'That room was not found. Check the code.', full: 'That room is full (4 players).' }[e && e.message] || 'Could not reach the co-op room. Check your connection.', 'bad');
  function coopClick(k, b) {
    const C = window.COOP; if (!C) return; snd('tap');
    if (k === 'savedb') { const v = (($('#coopdb') || {}).value || '').trim(); if (!/^https:\/\/[a-z0-9-]+\.(firebaseio\.com|[a-z0-9-]+\.firebasedatabase\.app)\/?$/i.test(v)) { toast('That does not look like a Firebase database address.', 'warn'); return; } try { localStorage.setItem('growroom.coopdb', v); } catch (e) { } renderSheet(true); return; }
    if (k === 'create' && MAIN.devEver) { toast('This is a test save (developer mode), so it can\'t host a co-op room. Use another slot.', 'warn'); return; }
    if (k === 'create') { const n = coopName(); if (!n) return; save(); C.create(n, MAIN).then(id => { history.replaceState(null, '', C.link(id)); toast('Room ready. Send the invite to up to 3 friends.', 'good'); coopBar(); renderSheet(true); }).catch(coopErr); return; }
    if (k === 'join') { const n = coopName(); if (!n) return; let id = b.dataset.id || (($('#coopcode') || {}).value || '').trim(); const m = /[?&]room=([a-z0-9]+)/i.exec(id); if (m) id = m[1]; id = id.toLowerCase().replace(/[^a-z0-9]/g, ''); if (!id) { toast('Paste the room code or link.', 'warn'); return; }
      save(); C.join(id, n).then(() => { history.replaceState(null, '', C.link(id)); toast('Joining the room…'); closeSheet(); if (titleOn) hideTitle(); if (homeOn) setHome(false); coopBar(); }).catch(coopErr); return; }
    if (k === 'wa') { open('https://wa.me/?text=' + encodeURIComponent(coopMsg()), '_blank'); return; }
    if (k === 'share') { if (navigator.share) navigator.share({ title: 'Grow Room', text: 'Grow with me in Grow Room', url: C.link() }).catch(() => { }); else k = 'copy'; }
    if (k === 'copy') { (navigator.clipboard ? navigator.clipboard.writeText(C.link()) : Promise.reject()).then(() => toast('Invite link copied.', 'good'), () => toast(C.link())); return; }
    if (k === 'ask') { C.ask(); toast(`Asked ${C.ctlName()} for the controls.`); setTimeout(coopBar, 400); return; }
    if (k === 'give') { C.give(b.dataset.to).then(coopBar); return; }
    if (k === 'keep') { C.keep(); coopBar(); return; }
    if (k === 'ping') { const p = sel(); if (p) { C.ping(p.id, world); toast(`Everyone can see you pointed at ${pName(p, SIM.species(p.sp))}.`); } return; }
    if (k === 'show') { if (coopNote && coopNote.pg) coopShow(coopNote.pg); coopNote = null; coopBar(); return; }
    if (k === 'leave') { const host = C.host(); C.leave().then(() => { try { if (host) localStorage.setItem(slotKey(curSlot), JSON.stringify(MAIN)); localStorage.removeItem('growroom.coopgame'); } catch (e) { } holdSave = true; history.replaceState(null, '', location.pathname); location.reload(); }); return; }
  }
  // a link like ?room=abc&db=https://… : remember the database, then either rejoin (same room as last time) or offer to join
  function coopLinkDb() { try { const d = new URL(location.href).searchParams.get('db'); if (d && /^(https:\/\/[a-z0-9-]+\.(firebaseio\.com|[a-z0-9-]+\.firebasedatabase\.app)|http:\/\/localhost:\d+)\/?$/i.test(d)) localStorage.setItem('growroom.coopdb', d); } catch (e) { } }
  function coopCached() { if (!window.COOP) return null; coopLinkDb(); const lr = COOP.linkRoom(); if (!lr || lr !== COOP.lastRoom() || !COOP.name()) return null; try { const g = JSON.parse(localStorage.getItem('growroom.coopgame') || 'null'); if (g && g.v === 3 && g.opt) { coopPend = true; return g; } return null; } catch (e) { return null; } }
  function coopBoot() {
    if (!window.COOP) return false; coopBar(); const lr = COOP.linkRoom(); if (!lr) return false;
    if (lr === COOP.lastRoom() && COOP.name()) { COOP.join(lr, COOP.name()).then(coopBar).catch(e => { coopErr(e); if (coopPend) { coopPend = false; holdSave = true; history.replaceState(null, '', location.pathname); setTimeout(() => location.reload(), 2500); } else history.replaceState(null, '', location.pathname); }); return true; }
    openSheet(coopView); return true;
  }
  if (window.DAILY && window.COOP) { const b0 = DAILY.bump; DAILY.bump = function () { return COOP.guest() ? null : b0.apply(this, arguments); }; } // watchers don't tick off daily goals
  if (window.COOP) COOP.bind({
    main: () => (MAIN && !titleOn ? MAIN : null), hasGame: () => !!MAIN, version: () => APP_VERSION,
    apply: coopApply, bar: coopBar,
    becameCtl: first => { speed = 0; markSpeed(); if (!first) { toast('You have the controls. The game now runs on your phone.', 'good'); buzz(20); } catchUp(); save(); coopBar(); },
    becameGuest: first => { speed = 0; acc = 0; markSpeed(); toast(first ? `You're in. ${COOP.ctlName()} has the controls.` : `${COOP.ctlName()} has the controls now.`); coopBar(); },
    acts: list => { let n = 0; for (const a of list) { try { coopPatch(JSON.parse(a.d)); n++; } catch (e) { console.warn('co-op: could not apply an action', e); } } if (n) { coopK0 = coopKey(); view(); if (sheetFn) renderSheet(true); } },
    asked: () => { snd('open'); buzz(15); coopBar(); },
    pinged: (who, pg) => { const [, p] = coopFind(pg.id); if (!p) return; snd('tap'); buzz(12); coopNote = { text: `${who} points at ${pName(p, SIM.species(p.sp))}`, pg }; coopNoteT = performance.now() + 12000; coopBar(); },
  });

  /* ---------- loop ---------- */
  let lastUi = 0, lastSave = 0;
  // automatic graphics: if the room renders slowly for a while, step detail down once (Settings can turn this off)
  let fpsT = 0, fpsSlow = 0, fpsStep = 0;
  function autoGfx(rawDt) {
    const o = MAIN.opt || {}; if (o.noAutoGfx || document.hidden || insp || (window.REEL && REEL.busy()) || rawDt > 0.5) return;
    fpsT += rawDt; if (rawDt > 1 / 22) fpsSlow += rawDt;
    if (fpsT < 8) return;
    const slow = fpsSlow / fpsT > 0.6; fpsT = fpsSlow = 0;
    if (!slow) return;
    if (!o.roomLo) { o.roomLo = true; toast('The room was running slowly, so I lowered plant detail outside Inspect. Change it in Settings.'); }
    else if (!o.still && ++fpsStep > 1) { o.still = true; toast('Turned off plant sway to keep things smooth. Change it in Settings.'); }
  }
  function frame(now) {
    const rawDt = (now - last) / 1000;
    const dt = Math.min(0.25, rawDt); last = now; if (!visitOn && !document.body.classList.contains('cine-on')) autoGfx(rawDt);
    const watching = window.COOP && COOP.on() && coopTick();
    if (watching) { speed = 0; acc = 0; } else liveTick(dt);
    if (!watching && (speed > 0 || acc >= 1)) {
      acc += dt * speed;
      let n = 0;
      if (acc >= 1) for (const p of MAIN.plants.concat(MAIN.garden ? MAIN.garden.plants : [])) if (p.lastFeed && p.lastFeed.tank) Object.assign(p.lastFeed, recipeOf(p));
      while (acc >= 1 && n < 120) {
        const before = G.log.length ? G.log[0] : null;
        SIM.step(MAIN); acc -= 1; n++; if (G.hour % 6 === 0) { observe(); expertTick(); helperTick(); } trendRec(MAIN); trendRec(MAIN.garden); trendRec(MAIN.nursery);
        const top = G.log[0];
        if (top && top !== before && top.level === 'bad') { toast(top.text, 'bad'); if (autoP()) { speed = 0; markSpeed(); acc = 0; break; } }
        else if (top && top !== before && /flowering|stretch|bolting|bolted|re-vegged|set fruit|flowers set/i.test(top.text)) toast(top.text);
        if (n % 6 === 0) { checkAlerts(); if (speed === 0) { acc = 0; break; } }
      }
      if (n) checkAlerts();
    }
    const covered = !!(window.CINE && CINE.cover && CINE.cover()) || !!insp || !!(window.REEL && REEL.busy()); /* a full-screen illustrated scene or Inspect hides the room: don't draw the 3D under it */
    if (!visitOn && !covered) { const g0 = G; G = SW(); try { RENDER.render($('#scene'), G, now, { animate: true, focus: cam === 'pot' ? focus : null, place: place === 'garden' ? 'grow' : place }); } finally { G = g0; } }
    if (!visitOn) { const g0 = G; G = SW(); try { reticle(); } catch (e) { } finally { G = g0; } }
    if (now - lastUi > 300) { lastUi = now; if (MAIN) devApply(); if (window.SFX) { const w = SW(), wx = w.wx || {}; SFX.update({ place: place === 'lab' ? 'lab' : 'grow', outdoor: !!w.outdoor, fan: (MAIN.room && MAIN.room.fan) || 0.4, air: (MAIN.C && MAIN.C.air) ? 1 : 0, wind: wx.wind || 0, rain: wx.mm || 0, storm: !!wx.storm, day: w.outdoor ? (wx.el || 0) > 0 : true, batches: (MAIN.batches || []).length }); } live(); try { dailyTick(); } catch (e) { } if (!(G._gc = (G._gc || 0) + 1) || G._gc % 3 === 0) checkGoals(); }
    if (now - lastSave > 5000) { lastSave = now; save(); }
    if (toastT && now > toastT) { $('#toast').hidden = true; toastT = 0; }
    requestAnimationFrame(frame);
  }


  /* ---------- v1.26 developer mode: test tools, kept apart from real play ----------
     Unlock on a phone: tap Version in Settings 5 times, or open the link with ?dev=1 (?dev=0 hides it again).
     Turning it on in a game marks that save as a test save for good (MAIN.devEver): hall of fame and shows say unofficial, story endings aren't recorded, it can't host co-op. */
  const DEV_KEY = 'growroom.dev';
  const devUnlocked = () => { try { return localStorage.getItem(DEV_KEY) === '1'; } catch (e) { return false; } };
  try { const q = new URLSearchParams(location.search).get('dev'); if (q === '1') localStorage.setItem(DEV_KEY, '1'); else if (q === '0') localStorage.removeItem(DEV_KEY); } catch (e) { }
  const devOn = () => !!(MAIN && MAIN.dev && MAIN.dev.on && !(window.COOP && COOP.on()));
  const DV = () => MAIN.dev || (MAIN.dev = {});
  const DEV_CASH = 1e6;
  let verTaps = [];
  function devTap() { const t = Date.now(); verTaps = verTaps.filter(x => t - x < 3000); verTaps.push(t); if (verTaps.length < 5) return verTaps.length; verTaps = []; const on = !devUnlocked(); try { if (on) localStorage.setItem(DEV_KEY, '1'); else localStorage.removeItem(DEV_KEY); } catch (e) { } toast(on ? 'Developer tools unlocked. They are in Settings.' : 'Developer tools hidden on this phone.', on ? 'good' : ''); renderSheet(true); return 5; }
  function devApply() {
    const on = devOn(), D = on ? DV() : {};
    window.__devReveal = !!(on && D.reveal);
    if (on && D.nocel) { if (!window.__noCel) { window.__noCel = true; window.__devNoCel = true; } } else if (window.__devNoCel) { window.__noCel = false; window.__devNoCel = false; }
    if (on && D.inf && MAIN.money < DEV_CASH) MAIN.money = DEV_CASH;
    document.body.classList.toggle('devmode', on);
  }
  function devCare() {
    for (const W of [MAIN, MAIN.garden, MAIN.nursery]) if (W && W.plants) for (const p of W.plants) {
      if (p.health <= 0) continue;
      if (p.rz && p.mk !== 'hydro' && p.rz.water / p.rz.cap < 0.55) { const g0 = G; G = W; try { SIM.water(W, p, recipeOf(p), true); } catch (e) { } finally { G = g0; } }
      if (p.health < 90) p.health = 90;
    }
  }
  function devTick() {
    const D = DV(); if (D.inf && MAIN.money < DEV_CASH) MAIN.money = DEV_CASH;
    if (D.care && MAIN.hour % 3 === 0) devCare();
    if (D.lab) for (const W of [MAIN, MAIN.garden, MAIN.nursery]) if (W && W.plants) for (const p of W.plants) { const L = p.lab; if (!L) continue; if (L.panelAt > MAIN.hour) L.panelAt = MAIN.hour; if (L.coaAt > MAIN.hour) L.coaAt = MAIN.hour; }
  }
  { const step0 = SIM.step; SIM.step = W => { const r = step0(W); if (W === MAIN && devOn()) devTick(); return r; }; }
  function devStart() { MAIN.dev = Object.assign({ inf: 1, care: 0 }, MAIN.dev, { on: 1, at: MAIN.dev && MAIN.dev.at || Date.now() }); MAIN.devEver = 1; devApply(); save(); toast('Developer mode on. This save is now marked as a test save.', 'warn'); }
  function devSkip(days) {
    if (coopBlock()) return; speed = 0; markSpeed(); closeSheet();
    const s0 = mSnap(), g0 = G; try { for (let i = 0; i < days * 24; i++) stepOnce(); } finally { G = g0; }
    knownAlerts = new Set(alertsNow().map(a => a[0])); MAIN.liveAt = Date.now(); devApply(); save(); view(); morningReport(s0, null, days * 24);
  }
  // run the clock until the selected plant is ready to harvest (with care on), flipping indoor short-day plants to 12 h after 4 weeks of veg
  function devGrow() {
    const p = sel(), W = G; if (!p || coopBlock()) return; const S = SIM.species(p.sp), D = DV(), care = D.care; speed = 0; markSpeed();
    const ready = () => { if (p.health <= 0) return true; const h = SIM.harvestInfo(W, p); return h.male || (h.can && !h.dead && (h.t == null || h.t >= 1) && (h.ripe == null || h.ripe >= 1)); };
    let n = 0; const g0 = G, t0 = Date.now(); D.care = 1;
    try { while (n < 24 * 240 && !ready() && Date.now() - t0 < 20000) { stepOnce(); n++;
        if (n % 24 === 0 && S.lifecycle === 'shortday' && !W.outdoor && p.stage === 'veg' && p.ageH > 24 * 28) { const c = SIM.cellOf(W, p.slot); if (c && c.hours > 12) { c.hours = 12; SIM.log(W, `Dev: site ${p.slot + 1} lights set to 12 h so it flowers.`, 'info'); } } }
    } finally { G = g0; D.care = care; }
    knownAlerts = new Set(alertsNow().map(a => a[0])); MAIN.liveAt = Date.now(); devApply(); save(); view();
    const hi = SIM.harvestInfo(W, p); if (hi.male) { toast(`${pName(p, S)} turned out male (day ${fmt(n / 24, 1)}). Pull it or keep it for pollen.`, 'warn'); return; }
    toast(ready() ? `${pName(p, S)} is ready after ${fmt(n / 24, 1)} days.` : `Not ready yet after ${fmt(n / 24, 1)} days. Tap again to keep going.`, ready() ? 'good' : 'warn');
  }
  function devView() {
    const D = MAIN.dev || {}, on = devOn(), L = level(), p = sel();
    const tog = (k, t, sub) => `<div class="lrow sw"><span class="ltx"><b>${t}</b><small>${sub}</small></span><button class="tog ${D[k] ? 'on' : ''}" data-dev="t:${k}" aria-label="Toggle"></button></div>`;
    const btns = list => `<div class="devb">${list.map(([k, t, dis]) => `<button class="btn sm" data-dev="${k}" ${dis ? 'disabled' : ''}>${t}</button>`).join('')}</div>`;
    const head = sheetHead('bolt', 'Developer tools', on ? 'Test save · nothing here counts' : 'For testing the game');
    if (window.COOP && COOP.on()) return `${head}<p class="sub">Developer tools are off while you play together.</p>`;
    if (!on) return `${head}<div class="step warn"><b>Turning this on marks this save as a test save, for good.</b><ul><li>The hall of fame and show trophies say unofficial.</li><li>Story endings aren't added to your endings list.</li><li>It can't host a co-op room.</li></ul></div>
      <p class="sub">${MAIN.devEver ? 'This save is already a test save.' : 'Tip: start a Developer sandbox from New game to keep your real saves clean.'}</p><button class="btn pri wide" data-dev="start">${ic('bolt')} Turn on for this save</button>`;
    const camp = MAIN.story && MAIN.story.ch === 'own' && !story();
    return `${head}
      <div class="ssec"><h4>Money · ${money(MAIN.money)}</h4></div><div class="list">${tog('inf', 'Unlimited money', `Your cash never drops below ${money(DEV_CASH)}`)}</div>
      ${btns([['cash:1000', '+$1,000'], ['cash:10000', '+$10,000'], ['cash:100000', '+$100,000'], ['cash:0', 'Set to $0']])}
      <div class="ssec"><h4>Level ${L} · ${Math.round(MAIN.xp || 0).toLocaleString()} XP</h4></div>
      ${btns([['lvl:-1', 'Level −1', L <= 1], ['lvl:1', 'Level +1', L >= LEVELS.length], ['lvl:max', 'Max level (all gear and spaces)', L >= LEVELS.length], ['xp:500', '+500 XP']])}
      <div class="ssec"><h4>Time · day ${day(MAIN.hour)}</h4></div>
      <div class="list">${tog('care', 'Keep plants watered and healthy', 'Tops up water and feed, health never below 90%')}</div>
      ${btns([['skip:1', 'Skip 1 day'], ['skip:7', 'Skip 7 days'], ['skip:30', 'Skip 30 days'], ['spd:72', 'Turbo: 3 days a second']])}
      <div class="ssec"><h4>Selected plant${p ? ' · ' + esc(pName(p, SIM.species(p.sp))) : ''}</h4></div>
      ${p ? btns([['grow', 'Grow until ready to harvest'], ['heal', 'Full health and water'], ['flip', 'Flip site to 12 h (flower)', G.outdoor]]) : '<p class="sub">Select a plant in the tent or garden to use these.</p>'}
      <div class="ssec"><h4>Genetics and lab</h4></div>
      <div class="list">${tog('reveal', 'Show every trait now', 'Phenos, colours and aromas show at any age, like a finished plant')}${tog('lab', 'Lab results instantly', 'COA and gene panels come back within the hour')}</div>
      <div class="ssec"><h4>Market and story</h4></div>
      ${btns([['order', 'New order now'], ['noorders', 'Clear orders'], ['visit', 'Friend visit'], ['consult', 'Expert call'], ['comp', 'Show invite'], ['kai', 'Helper intro'], story() ? ['tutend', 'Finish the tutorial'] : null].filter(Boolean))}
      <div class="list">${tog('nocel', 'Skip cut scenes and celebrations', 'Story scenes, level-ups and harvest reveals are skipped')}</div>
      ${camp ? `<p class="sub">Play a story chapter:</p>${btns(CHAPS.map((A, i) => [`act:${i}`, `${i + 1}: ${A.title}`]).concat([['sfin', 'Finish this chapter']]))}<p class="sub">Playable scenes:</p>${btns(Object.keys(SETP.GAMES).map(k => [`setp:${k}`, SETP.GAMES[k].t]))}` : ''}
      <div class="ssec"><h4>Save</h4></div>
      <div class="list">${row({ icon: 'box', title: 'Back up this game', sub: 'Download the save file', data: { act: 'exportsave' } })}${row({ icon: 'plus', title: 'Load a save file', sub: 'Replaces this game', data: { act: 'importsave' } })}</div>
      <p class="sub">Console: <code>GAME.get()</code> is the live game state.</p>
      <div class="actions"><button class="btn ghost" data-dev="off">Turn developer mode off</button></div>`;
  }
  function devClick(k, b) {
    const [a, v] = k.split(':'), D = DV(); snd('tick');
    if (a === 'start') { devStart(); renderSheet(true); return; }
    if (!devOn()) return;
    if (a === 't') { D[v] = D[v] ? 0 : 1; devApply(); save(); renderSheet(true); hud(); return; }
    if (a === 'off') { D.on = 0; devApply(); save(); closeSheet(); toast('Developer mode off. This stays a test save.'); hud(); return; }
    if (a === 'cash') { D.inf = 0; MAIN.money = +v ? MAIN.money + +v : 0; }
    else if (a === 'lvl') { const L = level(), to = v === 'max' ? LEVELS.length : Math.max(1, Math.min(LEVELS.length, L + +v)); MAIN.xp = LEVELS[to - 1]; }
    else if (a === 'xp') gainXP(+v, true);
    else if (a === 'skip') { devSkip(+v); return; }
    else if (a === 'spd') { speed = +v; acc = 0; markSpeed(); closeSheet(); toast('Turbo: 3 game days a second. Tap pause to stop.'); return; }
    else if (a === 'grow') { b.disabled = true; b.textContent = 'Growing…'; setTimeout(devGrow, 30); return; }
    else if (a === 'heal') { const p = sel(); if (p) { p.health = 100; if (p.rz && p.mk !== 'hydro') SIM.water(G, p, recipeOf(p), true); toast('Healed and watered.', 'good'); } }
    else if (a === 'flip') { const p = sel(), c = p && SIM.cellOf(G, p.slot); if (c) { c.hours = 12; toast(`Site ${p.slot + 1}: lights 12 h on, 12 h off.`, 'good'); } }
    else if (a === 'order') { let o = null; for (let i = 0; i < 6 && !o; i++) o = ORDERS.make(MAIN); if (o && !MAIN.orders.includes(o)) MAIN.orders.push(o); toast(o ? `New order: ${o.buyer} wants ${o.name}.` : 'No buyer right now. Try again.', o ? 'good' : 'warn'); }
    else if (a === 'noorders') { MAIN.orders = []; toast('Orders cleared.'); }
    else if (a === 'visit' || a === 'consult' || a === 'comp' || a === 'kai' || a === 'act' || a === 'sfin' || a === 'setp' || a === 'tutend') {
      closeSheet(); if (D.nocel && a !== 'tutend') { D.nocel = 0; devApply(); toast('Cut scenes are back on so you can watch this.'); } // these are scenes
      if (a === 'visit') meetup(true); else if (a === 'consult') consult(true); else if (a === 'kai') kaiIntro(); else if (a === 'act') { if (MAIN.camp) { delete MAIN.camp.wait; MAIN.camp.done = false; } campStart(+v); } else if (a === 'sfin') campFinish(); else if (a === 'setp') SETP.play(v, sc => toast(`Score ${Math.round(sc * 100)}%`));
      else if (a === 'comp') { const c = COMPS.offer(MAIN, { level: level(), med: true }); if (c) compInvite(c); else toast('No new show to offer right now.', 'warn'); }
      else if (a === 'tutend') { const keep = MAIN.dev; storyEnd(); MAIN.dev = keep; MAIN.devEver = 1; devApply(); save(); }
      return;
    }
    save(); hud(); view(); renderSheet(true);
  }

  function start(data) {
    if (!data) data = coopCached();
    const loaded = (data && data.v === 3 && data.opt && data) || load();
    setMain(loaded || newRoom());
    if (!G.cells) { /* v0.3 save: one shared light becomes one light per site */
      const old = G.light || {}; G.spareLights = {};
      G.cells = Array.from({ length: SIM.slots(G) }, (_, i) => Object.assign(SIM.newCell(i === 0 && old.id ? old.id : SIM.STARTER_LIGHT, old.height || 150), { dim: old.dim || 50, hours: old.hours || 18, on: old.on || 6 }));
      delete G.light; delete G.ownedLights;
    }
    SIM.syncCells(G);
    G.opt = G.opt || { autopause: true };
    G.C = SIM.cap(G); applySound();
    hardInit(); knownAlerts = new Set(alertsNow().map(a => a[0]));
    speed = 0; markSpeed(); view(); requestAnimationFrame(frame);
    { const sp = document.getElementById('splash'); if (sp) { setTimeout(() => sp.classList.add('off'), 350); setTimeout(() => sp.remove(), 900); } }
    let ent = null; try { ent = sessionStorage.getItem('growroom.enter'); sessionStorage.removeItem('growroom.enter'); } catch (e) { }
    if (coopBoot()) { if (homeOn) setHome(false); } else if (ent) { let f = null; try { f = ent === '1' ? null : JSON.parse(ent); } catch (e) { } enterGame(f); } else showTitle('boot');
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); scheduleCare(); } else { clearTimeout(remindT); catchUp(); } });
  window.addEventListener('pagehide', save);
  window.claude?.hot?.snapshot?.(() => G);
  window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? null);

  // offline support + a banner when a new version has been installed while you play
  checkVersion(false);
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    const hadCtl = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').then(reg => { setInterval(() => reg.update().catch(() => { }), 30 * 60 * 1000); }).catch(() => { });
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!hadCtl) return; const b = document.createElement('div'); b.className = 'updbar'; b.innerHTML = `<span>${ic('sprout')} A new version of I Said I'm a Herbalist is ready.</span><button class="btn sm pri">Reload</button>`; b.querySelector('button').onclick = () => { save(); location.reload(); }; document.body.appendChild(b); });
  }
  // home-screen shortcuts
  if (location.hash === '#market') { tab = 'proc'; place = 'lab'; procTab = 'orders'; setDrawer(true); view(); }
  window.GAME = { get: () => MAIN, seedBook: openBook, gainXP: n => gainXP(n), reveal: revealHarvest, reqDone, level: () => { const g0 = G; G = MAIN; const l = level(); G = g0; return l; }, reel: REELAPI, storyEnd, campTick, campObj, areaLock, pName: p => pName(p, SIM.species(p.sp)), msgPush, campFinish: () => campFinish(), campTab: t => { sttab = t; campSheet(); }, dev: () => openSheet(devView), info, coaSheet: () => openSheet(coaSheet), genesHTML: () => { const p = sel(); return p ? genesBlock(p, SIM.species(p.sp)) : ''; }, inspect: openInspect, growTest, econTest, harvestTime, visit: friendVisit, meetup, campStart, campEnd, campSheet, favStart, favInfo, favDone, friendReq, evStart, photoOpen, consult, visitSheet, friendPlant, nextMorning, catchUp, forecastCare, showTitle, kaiIntro, crewAsk: crewAskSheet, crewRescue, compInvite: (type, tier) => { const c = COMPS.offer(MAIN, { type, tier, level: level(), med: true }); if (c) compInvite(c); return c; }, compJudge: id => { const c = COMPS.S(MAIN).list.find(x => x.id === id); if (c) compJudge(c); }, compEnter: compEnterSheet, huntSheet: () => openSheet(huntSheet), openSow: (cat) => { if (cat) pickCat = cat; openSow(); } };
}

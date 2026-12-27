/* v1.73 Share your grow: the game keeps a small log of how each plant looked as it grew, and turns it into a video or picture to share.
 *
 * 1. The log. Once a day SIM asks REEL.log to look at a plant. When it has changed enough (new stage, half as tall again, trained,
 *    a quarter further into flower) a slim copy goes in p.film: at most LOGS a plant, a few hundred bytes each. Harvested plants move to
 *    MAIN.reels (the last KEEP). Plants from before the log get their early days worked out from their daily height record (p.tl).
 * 2. The film. PLANT3D.film* builds each logged copy in 3D and draws one frame at a time; the shot lists below run on the beats of the
 *    theme song (85.45 bpm), so cuts land on the beat. Labels are drawn on top in 2D.
 * 3. The file. WebCodecs encodes the frames, and mp4() packs them with a ready-made piece of the song (audio/reel-*.aac, no encoder needed).
 *    Nothing leaves the device until the player presses Share. */
(function () {
  const LOGS = 8, KEEP = 12, BEAT = 60 / 85.45, FPS = 30, TN = Math.tan(35 * Math.PI / 360);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, sm = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, out3 = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const $ = s => document.querySelector(s), esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- 1. the growth log ---------- */
  // left out because they don't change how it looks, or are the same all its life and come back from the plant itself
  const SKIP = new Set(['tl', 'tlE', 'tlS', 'film', 'ph', 'phSeen', 'issues', 'lastFeed', 'transp', 'vpd', 'dli', 'dliAcc', 'hLeft', 'hRate', 'baseH', 'nodeProg', 'rev', 'nick', 'tag', 'dk', 'lab', 'id', 'sp', 'medium', 'mk', 'potL', 'tray', 'pot', 'slot', 'seed', 'germDays', 'germH', 'seedType', 'fx', 'recoverH', 'lit', 'ppfd45']);
  const DEF = { yieldMass: 0, health: 100, wetH: 0, dryEvents: 0, rootRot: 0, mold: 0, pm: 0, tipburn: 0, ber: 0, pollen: 0, setFail: 0, fruitSet: 0, ripe: 0, colas: 1, hermie: false, flowerHealth: 0, flowerHours: 0, ppfd: 0, harvests: 0, germ: 1, prune: 1, stress: {} };
  const round = v => typeof v === 'number' ? (Number.isInteger(v) ? v : +v.toPrecision(4)) : Array.isArray(v) ? v.map(round) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, round(x)])) : v;
  function slim(G, p) { const s = { hrNow: hourOf(G) }; for (const k in p) if (!SKIP.has(k) && p[k] !== undefined && JSON.stringify(p[k]) !== JSON.stringify(DEF[k])) s[k] = round(p[k]); return s; }
  const mainOf = W => (W && W.main) || W, hourOf = W => { const M = mainOf(W); return (M && M.hour) || (W && W.hour) || 0; };
  const trainSig = p => { const t = p.train || {}, h = t.hand; return [t.topped, t.fim, t.mainline, t.lst, t.scrog, t.pinched, h ? Object.keys(h.cut || {}).length + '/' + Object.keys(h.bend || {}).length : ''].join(); };
  function flower(p, S) { if (p.stage === 'fruit') return clamp(p.ripe || 0, 0, 1); const d = S && S.photo && S.photo.flowerDays; return p.stage === 'flower' && d ? clamp(p.stageH / (d * 24), 0, 1) : 0; }
  function shot(G, p) { const S = SIM.species(p.sp); return { d: Math.floor(p.ageH / 24), h: Math.round(p.height * 10) / 10, st: p.stage, q: Math.floor(flower(p, S) * 3.01), tr: trainSig(p), s: slim(G, p) }; }
  function add(p, x) {
    const F = p.film || (p.film = []), l = F[F.length - 1]; if (l && l.d === x.d) F.pop(); F.push(x);
    while (F.length > LOGS) { let b = 1, bs = 1e9; for (let i = 1; i < F.length - 1; i++) { const v = Math.abs(Math.log((F[i + 1].h + 10) / (F[i - 1].h + 10))) + (F[i].st !== F[i - 1].st ? 0.9 : 0) + (F[i].tr !== F[i - 1].tr ? 0.35 : 0) + (F[i].q !== F[i - 1].q ? 0.45 : 0); if (v < bs) { bs = v; b = i; } } F.splice(b, 1); } // drop the look that adds least
  }
  function log(G, p) {
    try {
      if (p.health <= 0 || (p.germ != null && p.germ < 1) || p.ageH < 48) return;
      const F = p.film || [], l = F[F.length - 1], d = Math.floor(p.ageH / 24); if (l && d - l.d < 3) return;
      const S = SIM.species(p.sp), q = Math.floor(flower(p, S) * 3.01);
      if (!l || (l.st !== p.stage && p.stageH >= 72) || (p.height > l.h * 1.55 && p.height > l.h + 5) || (l.st === p.stage && q > l.q) || (l.tr !== trainSig(p) && d - l.d >= 4)) add(p, shot(G, p));
    } catch (e) { }
  }
  // around a harvest: how it looked just before, kept with the plant's whole log once it has left its site
  function before(W, p) { try { return p.health > 0 ? { x: shot(W, p), p: core(p) } : null; } catch (e) { return null; } }
  const core = p => { const c = {}; for (const k in p) if (!['film', 'tl', 'tlS', 'phSeen'].includes(k)) c[k] = k === 'ph' || k === 'lab' ? p[k] : round(p[k]); return JSON.parse(JSON.stringify(c)); };
  function keep(W, p, b, r) {
    try {
      const F = (p.film || []).slice(), t = { film: F }; if (!F.length || b.x.d - F[0].d > 6) t.film = early(b.p, F, p.tl).concat(F); add(t, b.x);
      if (W.plants.includes(p)) { p.film = t.film; return; }
      const M = mainOf(W), R = M.reels = M.reels || []; b.p.tlE = (b.p.tlE || []).filter(e => e[2] !== 'bad').slice(-16);
      R.unshift({ k: p.dk || p.id, p: b.p, film: t.film, g: Math.round(r.grams * 10) / 10, u: (SIM.species(p.sp).yield || {}).unit || 'g', grade: r.grade, h: M.hour }); if (R.length > KEEP) R.length = KEEP;
    } catch (e) { }
  }
  // plants older than the log: their first weeks, worked out from the height, stage and yield written down every day
  function early(p, F, tl) {
    const T = tl || p.tl || []; if (T.length < 3) return []; const end = F && F.length ? F[0].d - 2 : Math.floor(p.ageH / 24) - 2, S = SIM.species(p.sp), hb = (S.growth && S.growth.heightB) || 0.4, out = []; let st0 = T[0][0], st = T[0][4], l = null;
    const ev = (p.tlE || []).filter(e => e[2] === 'act'), fd = S.photo && S.photo.flowerDays;
    for (const [d, h, he, y, s] of T) {
      if (s !== st) { st = s; st0 = d; } if (d > end) break; if (d < 3 || h < 1) continue; const q = s === 'flower' && fd ? Math.floor(clamp((d - st0) / fd, 0, 1) * 3.01) : 0;
      if (l && !((l.st !== s && d - st0 >= 3) || (h > l.h * 1.6 && h > l.h + 3) || (l.st === s && q > l.q))) continue;
      const k = clamp(h / Math.max(1, p.height), 0.01, 1), m = Math.pow(k, 1 / hb), done = ev.some(e => e[0] <= d), t = Object.assign({}, p.train); delete t.hand; if (!done) { for (const a of ['topped', 'pinched']) t[a] = 0; for (const a of ['lst', 'scrog', 'lollipop', 'fim', 'mainline']) t[a] = false; t.defols = []; t.defolH = -999; delete t.topAt; }
      const c = Object.assign({}, p, { ageH: d * 24, height: h, natH: (p.natH || p.height) * k, health: Math.max(60, he), yieldMass: y, stage: s, stageH: Math.max(1, d - st0) * 24, biomass: p.biomass * m, leaf: Math.max(0.03, Math.min((p.leaf || 0.1) * Math.pow(k, 1.5), p.biomass * m)), nodes: Math.max(1, Math.round(p.nodes * Math.pow(k, 0.55))), ripe: s === p.stage ? (p.ripe || 0) * clamp((d - st0) / Math.max(1, p.ageH / 24 - st0), 0, 1) : 0, colas: done ? p.colas : 1, train: t, cut: undefined, count: s === p.stage ? p.count : 0, scar: undefined, stress: {}, wetH: 0, mold: 0, pm: 0, tipburn: 0 });
      const x = shot({ hour: d * 24 }, c); x.s.hrNow = d * 24; x.re = 1; out.push(l = x);
    }
    const t = { film: [] }; out.forEach(x => add(t, x)); return t.film.slice(0, LOGS - Math.min(3, (F || []).length));
  }
  // a logged look, back as a plant that can be built
  function wake(p, x) { const q = Object.assign({ issues: [], fx: {}, tl: [], tlE: [] }, JSON.parse(JSON.stringify(DEF)), JSON.parse(JSON.stringify(x.s))); for (const k of SKIP) if (q[k] === undefined && p[k] !== undefined && k !== 'film') q[k] = p[k]; q.nodeProg = q.nodes; q.lit = false; q.train = q.train || {}; q.stress = q.stress || {}; if (!q.st) q.st = { n: 1, p: 1, k: 1, ca: 1 }; if (!q.rz) q.rz = { water: 5, cap: 8, n: 1, p: 1, k: 1, ca: 1, ph: 6 }; return q; }
  // every look of one plant, oldest first, ending with how it is now (or was at harvest)
  function looks(it) {
    const p = it.p, F = (it.film || p.film || []).slice(), L = (!it.done && (!F.length || F[0].d > 9)) ? early(p, F).concat(F) : F, now = Math.floor(p.ageH / 24);
    const o = L.filter(x => it.done || x.d < now - 1).map(x => ({ d: x.d, h: x.h, st: x.st, q: wake(p, x) })); if (!it.done) o.push({ d: now, h: p.height, st: p.stage, q: Object.assign({}, p, { hrNow: hourOf(it.W) }) }); return o;
  }

  /* ---------- 2. MP4: one H.264 (or VP9) track, one AAC track, index first so it plays while it loads ---------- */
  const U8 = a => a instanceof Uint8Array ? a : new Uint8Array(a);
  const cat = L => { let n = 0; for (const a of L) n += a.length; const o = new Uint8Array(n); n = 0; for (const a of L) { o.set(a, n); n += a.length; } return o; };
  const u32 = (...v) => { const o = new Uint8Array(v.length * 4), d = new DataView(o.buffer); v.forEach((x, i) => d.setUint32(i * 4, x >>> 0)); return o; }, u16 = (...v) => { const o = new Uint8Array(v.length * 2), d = new DataView(o.buffer); v.forEach((x, i) => d.setUint16(i * 2, x & 65535)); return o; };
  const str = s => Uint8Array.from(s, c => c.charCodeAt(0)), box = (t, ...c) => { const b = cat(c.map(U8)); return cat([u32(b.length + 8), str(t), b]); }, MX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);
  function mp4(V, A) { // V { w, h, fps, cfg, s: [{ data, key, pts }] }, A { rate, ch, asc, s: [data] }
    const TS = 90000, vd = TS / V.fps, tracks = [];
    const vex = box(V.vp9 ? 'vpcC' : 'avcC', V.vp9 ? [1, 0, 0, 0, 0, 31, 0x82, 1, 1, 1, 0, 0] : V.cfg);
    const vent = box(V.vp9 ? 'vp09' : 'avc1', new Uint8Array(6), u16(1), new Uint8Array(16), u16(V.w, V.h), u32(0x480000, 0x480000, 0), u16(1), new Uint8Array(32), u16(24, 65535), vex, box('colr', str('nclx'), u16(1, 1, V.bt601 ? 6 : 1), [0]));
    const cto = V.s.map((c, i) => Math.round(c.pts * TS / 1e6) - i * vd), low = Math.min(...cto), ro = cto.some(x => x !== cto[0]);
    tracks.push({ id: 1, ts: TS, n: V.s.length, dur: vd, data: V.s.map(c => c.data), ent: vent, hd: 'vide', mh: box('vmhd', u32(1), u16(0, 0, 0, 0)), vis: [V.w, V.h], key: V.s.map((c, i) => c.key ? i + 1 : 0).filter(Boolean), cts: ro ? cto.map(x => x - low) : null });
    if (A) {
      const de = (t, ...c) => { const b = cat(c.map(U8)); return cat([[t, b.length], b].map(U8)); }, es = box('esds', u32(0), de(3, u16(2), [0], de(4, [0x40, 0x15, 0, 0, 0], u32(192000, 160000), de(5, A.asc)), de(6, [2])));
      tracks.push({ id: 2, ts: A.rate, n: A.s.length, dur: 1024, data: A.s, ent: box('mp4a', new Uint8Array(6), u16(1), u32(0, 0), u16(A.ch, 16, 0, 0), u32(A.rate * 65536), es), hd: 'soun', mh: box('smhd', u32(0, 0)), vis: null });
    }
    // half-second chunks, sound and picture in turn
    const ch = []; tracks.forEach(t => { const per = Math.max(1, Math.round(t.ts / t.dur / 2)); t.ch = []; for (let i = 0; i < t.n; i += per) { const c = { t, at: i * t.dur / t.ts, L: t.data.slice(i, i + per) }; t.ch.push(c); ch.push(c); } t.per = per; }); ch.sort((a, b) => a.at - b.at || a.t.id - b.t.id);
    const moov = base => {
      let o = base; for (const c of ch) { c.o = o; for (const d of c.L) o += d.length; }
      const D = t => Math.round(t.n * t.dur / t.ts * 1000);
      return box('moov', box('mvhd', u32(0, 0, 0, 1000, Math.max(...tracks.map(D)), 0x10000), u16(0x100, 0), u32(0, 0), MX, new Uint8Array(24), u32(3)), ...tracks.map(t => { const lc = t.ch[t.ch.length - 1].L.length;
        return box('trak', box('tkhd', u32(3, 0, 0, t.id, 0, D(t), 0, 0), u16(0, 0, t.vis ? 0 : 0x100, 0), MX, u32(t.vis ? t.vis[0] * 65536 : 0, t.vis ? t.vis[1] * 65536 : 0)), box('mdia', box('mdhd', u32(0, 0, 0, t.ts, t.n * t.dur), u16(0x55c4, 0)), box('hdlr', u32(0, 0), str(t.hd), u32(0, 0, 0), [0]),
          box('minf', t.mh, box('dinf', box('dref', u32(0, 1), box('url ', u32(1)))), box('stbl', box('stsd', u32(0, 1), t.ent), box('stts', u32(0, 1, t.n, t.dur)), ...(t.cts ? [box('ctts', u32(0, t.n, ...t.cts.flatMap(x => [1, x])))] : []), ...(t.key ? [box('stss', u32(0, t.key.length, ...t.key))] : []),
            box('stsc', lc === t.per || t.ch.length < 2 ? u32(0, 1, 1, t.ch[0].L.length, 1) : u32(0, 2, 1, t.per, 1, t.ch.length, lc, 1)), box('stsz', u32(0, 0, t.n, ...t.data.map(d => d.length))), box('stco', u32(0, t.ch.length, ...t.ch.map(c => c.o))))))); }));
    };
    const ft = box('ftyp', str('isom'), u32(512), str('isom'), str('iso2'), str(V.vp9 ? 'vp09' : 'avc1'), str('mp41')), mv = moov(0), data = []; let n = 0; for (const c of ch) for (const d of c.L) { data.push(d); n += d.length; }
    return new Blob([ft, moov(ft.length + mv.length + 8), u32(n + 8), str('mdat'), ...data], { type: 'video/mp4' });
  }
  async function song(name, sec) { // a ready AAC file: the frames only need their headers taken off
    const b = new Uint8Array(await (await fetch(`audio/${name}-v173.aac`)).arrayBuffer()), s = []; let i = 0, h = null;
    while (i + 7 < b.length && b[i] === 255 && (b[i + 1] & 0xf0) === 0xf0) { const len = ((b[i + 3] & 3) << 11) | (b[i + 4] << 3) | (b[i + 5] >> 5), hd = b[i + 1] & 1 ? 7 : 9; if (!h) h = { ot: (b[i + 2] >> 6) + 1, fi: (b[i + 2] >> 2) & 15, ch: ((b[i + 2] & 1) << 2) | (b[i + 3] >> 6) }; s.push(b.slice(i + hd, i + len)); i += len; }
    if (!h) throw Error('song'); const rate = [96000, 88200, 64000, 48000, 44100, 32000, 24000][h.fi]; s.shift(); // the first frame is the encoder warming up
    return { rate, ch: h.ch, asc: [(h.ot << 3) | (h.fi >> 1), ((h.fi & 1) << 7) | (h.ch << 3)], s: s.slice(0, Math.ceil(sec * rate / 1024)) };
  }
  async function encoder(w, h, rate, push) {
    if (!window.VideoEncoder) return null;
    for (const codec of h > 1300 ? ['avc1.640028', 'avc1.4d0028', 'avc1.42e028', 'vp09.00.40.08'] : ['avc1.64001f', 'avc1.4d001f', 'avc1.42e01f', 'avc1.640028', 'vp09.00.31.08']) {
      const vp9 = codec[0] === 'v', c = Object.assign({ codec, width: w, height: h, bitrate: rate, framerate: FPS }, vp9 ? {} : { avc: { format: 'avc' } });
      try { const s = await VideoEncoder.isConfigSupported(c); if (!s.supported) continue; } catch (e) { continue; }
      const E = { vp9, w, h, fps: FPS, cfg: null, s: [], err: null }; const enc = new VideoEncoder({ error: e => { E.err = e; }, output: (k, m) => { const d = new Uint8Array(k.byteLength); k.copyTo(d); E.s.push({ data: d, key: k.type === 'key', pts: k.timestamp }); const D = m && m.decoderConfig; if (D && D.description && !E.cfg) { const q = D.description; E.cfg = new Uint8Array(q.buffer ? q.buffer.slice(q.byteOffset, q.byteOffset + q.byteLength) : q); } if (D && D.colorSpace && /170m|470bg/.test(D.colorSpace.matrix || '')) E.bt601 = 1; } });
      try { enc.configure(c); } catch (e) { continue; } E.enc = enc; return E;
    }
    return null;
  }

  /* ---------- 3. the storyboards ---------- */
  // everything is drawn for a 1080 x 1920 picture and scaled
  const ACC = { studio: '#3ff3ff', golden: '#ffcd60', grow: '#ff9ae6' }, INK = '#f2fdff', SUB = '#cee8ee', GOLD = '#ffcd60';
  const font = (w, s) => `${w} ${s}px "Chakra Petch", "Segoe UI", sans-serif`;
  let C = null; // the picture: { cv, g, w, h, k, mood }
  function canvas(w, h, mood) { const cv = C && C.cv || document.createElement('canvas'); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } C = { cv, g: cv.getContext('2d', { alpha: false }), w, h, k: w / 1080, mood, acc: ACC[mood] || ACC.studio }; return C; }
  function say(s, x, y, f, col, o) { // text with a soft dark edge; o: a alpha, wipe 0..1, al align, max width
    o = o || {}; const g = C.g, a = o.a == null ? 1 : clamp(o.a, 0, 1); if (a <= 0 || !s) return 0; g.save(); g.globalAlpha = a; g.font = f; g.textAlign = o.al || 'left'; g.textBaseline = 'alphabetic'; let w = g.measureText(s).width; const z = o.max && w > o.max ? o.max / w : 1; w *= z; g.translate(x, y); g.scale(z, z);
    if (o.wipe != null && o.wipe < 1) { const x0 = o.al === 'center' ? -w / 2 / z : 0; g.beginPath(); g.rect(x0 - 10, -200, (w / z + 20) * clamp(o.wipe, 0, 1), 300); g.clip(); }
    g.shadowColor = 'rgba(0,8,12,.85)'; g.shadowBlur = 16 * C.k; g.fillStyle = col; g.fillText(s, 0, 0); g.shadowBlur = 0; g.restore(); return w;
  }
  function wrap(s, f, max, n) { const g = C.g; g.font = f; if (g.measureText(s).width <= max || n < 2) return [s]; const W = s.split(' '); let b = [s], bw = 1e9; for (let i = 1; i < W.length; i++) { const a = W.slice(0, i).join(' '), c = W.slice(i).join(' '), m = Math.max(g.measureText(a).width, g.measureText(c).width); if (m < bw) { bw = m; b = [a, c]; } } return b; }
  function shade(top, bot, a) { const g = C.g; for (const [on, y0, y1] of [[top, 0, 560], [bot, 1920, 1160]]) if (on) { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, `rgba(0,5,8,${0.78 * (a || 1)})`); q.addColorStop(0.55, `rgba(0,5,8,${0.36 * (a || 1)})`); q.addColorStop(1, 'rgba(0,5,8,0)'); g.fillStyle = q; g.fillRect(0, Math.min(y0, y1), 1080, Math.abs(y1 - y0)); } }
  function title(kick, name, sub, u, col) { // u: beats since it came on
    const g = C.g, y = 176, nm = wrap(name, font(700, 88), 900, 2), w = out3(u / 0.45); col = col || C.acc; g.fillStyle = col; g.fillRect(64, y - 34, 7, (58 + 92 * nm.length) * w);
    say(kick, 96, y, font(600, 38), col, { a: u / 0.3, max: 900 }); nm.forEach((s, i) => say(s, 94, y + 86 + i * 92, font(700, 88), INK, { wipe: (u - 0.1 - i * 0.12) / 0.4, max: 900 })); say(sub, 96, y + 156 + (nm.length - 1) * 92, font(600, 50), SUB, { a: (u - 0.35) / 0.4, max: 900 });
  }
  function ring(cx, cy, v, a, col) { const g = C.g; g.save(); g.globalAlpha = a; g.fillStyle = 'rgba(3,10,14,.6)'; g.beginPath(); g.arc(cx, cy, 54, 0, 7); g.fill(); g.lineWidth = 5; for (let i = 0; i < 24; i++) { const t = (-225 + (i + 0.5) * 270 / 24) * Math.PI / 180, on = (i + 0.5) / 24 <= v; g.strokeStyle = on ? col : 'rgba(200,240,250,.28)'; g.beginPath(); g.moveTo(cx + Math.cos(t) * 48, cy + Math.sin(t) * 48); g.lineTo(cx + Math.cos(t) * 60, cy + Math.sin(t) * 60); g.stroke(); } g.restore(); }
  const ICO = {
    nose: g => { for (const d of [-14, 0, 14]) { g.moveTo(d, 20); g.bezierCurveTo(d + 14, 8, d - 14, -8, d, -20); } }, look: g => { g.ellipse(0, 0, 24, 14, 0, 0, 7); g.moveTo(7, 0); g.arc(0, 0, 7, 0, 7); }, heat: g => { g.moveTo(0, -24); g.bezierCurveTo(4, -10, 18, -4, 16, 9); g.bezierCurveTo(14, 26, -14, 26, -16, 9); g.bezierCurveTo(-17, 0, -8, -4, -7, -12); g.bezierCurveTo(-3, -9, 0, -16, 0, -24); }, frost: g => { for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3, c = Math.cos(a) * 23, s = Math.sin(a) * 23; g.moveTo(-c, -s); g.lineTo(c, s); } },
    shape: g => { g.rect(-9, -22, 18, 18); g.rect(-22, 2, 18, 18); g.rect(4, 2, 18, 18); }, drop: g => { g.moveTo(0, -24); g.bezierCurveTo(8, -10, 17, -2, 17, 8); g.bezierCurveTo(17, 28, -17, 28, -17, 8); g.bezierCurveTo(-17, -2, -8, -10, 0, -24); }, star: g => { for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 10 : 24; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } } };
  function call(c, y, u, pin) { // one pheno readout: a gauge, a label and a thin line to the plant
    if (u <= 0 || !c) return; const g = C.g, col = c.gold ? GOLD : C.acc, a = clamp(u / 0.25, 0, 1), cx = 124;
    ring(cx, y, c.v * out3(u / 0.9), a, col); g.save(); g.globalAlpha = a; g.translate(cx, y); g.strokeStyle = col; g.lineWidth = 4; g.lineJoin = g.lineCap = 'round'; g.beginPath(); (ICO[c.i] || ICO.look)(g); g.stroke(); g.restore();
    say(c.t, 206, y - 18, font(600, 34), col, { a: (u - 0.1) / 0.3 }); say(c.x, 206, y + 38, font(700, 54), INK, { a: (u - 0.1) / 0.3, wipe: (u - 0.12) / 0.4, max: 800 });
    if (pin && pin.on) { const tx = pin.x * 1080, ty = pin.y * 1920; if (ty > 380 && ty < y - 110) { const q = out3((u - 0.2) / 0.7), sx = cx + 44, sy = y - 46, kx = clamp(tx, sx + 24, sx + Math.abs(sy - ty) * 0.55), ky = Math.max(ty + 14, sy - (kx - sx) * 1.2), P = [[sx, sy], [kx, ky], [tx, ty + 12]], l1 = Math.hypot(kx - sx, ky - sy), l2 = Math.hypot(tx - kx, ty + 12 - ky); let r = q * (l1 + l2);
      g.save(); g.globalAlpha = a * 0.85; g.strokeStyle = g.fillStyle = col; g.lineWidth = 3.5; g.beginPath(); g.moveTo(sx, sy); const f1 = clamp(r / l1, 0, 1); g.lineTo(lerp(sx, kx, f1), lerp(sy, ky, f1)); if (r > l1) { const f2 = clamp((r - l1) / l2, 0, 1); g.lineTo(lerp(kx, P[2][0], f2), lerp(ky, P[2][1], f2)); } g.stroke();
      if (q > 0.97) { g.beginPath(); g.arc(tx, ty, 7, 0, 7); g.fill(); const z = (u % 2) / 2; g.globalAlpha = a * (1 - z); g.beginPath(); g.arc(tx, ty, 12 + z * 26, 0, 7); g.stroke(); } g.restore(); } }
  }
  function counter(day, k, marks) { const g = C.g; say('Day', 64, 1720, font(600, 44), C.acc); say(String(Math.round(day)), 160, 1720, font(700, 124), INK); g.fillStyle = 'rgba(120,170,182,.45)'; g.fillRect(64, 1764, 952, 3); g.fillStyle = C.acc; g.fillRect(64, 1762, 952 * clamp(k, 0, 1), 7); for (const m of marks) { g.globalAlpha = m <= k ? 1 : 0.45; g.fillRect(64 + 952 * m - 2, 1752, 4, 27); } g.globalAlpha = 1; }
  function endcard(u, st) {
    const g = C.g, a = sm(u / 0.8), im = logo(); const q = g.createLinearGradient(0, 0, 0, 1920); q.addColorStop(0, `rgba(10,5,18,${0.9 * a})`); q.addColorStop(0.6, `rgba(12,6,22,${0.72 * a})`); q.addColorStop(1, `rgba(4,6,10,${0.66 * a})`); g.fillStyle = q; g.fillRect(0, 0, 1080, 1920);
    const s = lerp(0.86, 1, out3(u / 0.9)); if (im) { g.save(); g.globalAlpha = sm((u - 0.05) / 0.4); g.translate(540, 470); g.scale(s, s); g.shadowColor = 'rgba(63,243,255,.45)'; g.shadowBlur = 60 * C.k; g.drawImage(im, -190, -190, 380, 380); g.restore(); }
    if (st.by) say('Grown by ' + st.by, 540, 208, font(600, 46), SUB, { al: 'center', a: (u - 0.6) / 0.5, max: 900 });
    say('I SAID I\'M A', 540, 780, font(600, 66), INK, { al: 'center', a: (u - 0.15) / 0.35 }); say('HERBALIST', 540, 916, font(700, 156), INK, { al: 'center', a: (u - 0.3) / 0.3, max: 980 });
    say('The healing\'s in the feeling.', 540, 1010, font(600, 50), GOLD, { al: 'center', a: (u - 1) / 0.4 });
    const b = sm((u - 1.4) / 0.5); if (b > 0) { g.save(); g.globalAlpha = b; g.fillStyle = 'rgba(3,12,17,.8)'; g.strokeStyle = C.acc; g.lineWidth = 3; g.beginPath(); g.rect(120, 1500, 840, 150); g.fill(); g.stroke(); g.restore(); say('Grow your own, free in your browser', 540, 1564, font(700, 44), INK, { al: 'center', a: b, max: 780 }); say('kreemlabs.github.io/The-grow-room-game', 540, 1620, font(600, 34), C.acc, { al: 'center', a: b, max: 780 }); }
  }
  let logoImg = null; function logo() { if (!logoImg) { logoImg = new Image(); logoImg.src = 'icons/herbalist-logo-v168.png'; } return logoImg.complete && logoImg.naturalWidth ? logoImg : null; }

  // camera moves. Each gives { at, dist, yaw, pitch, rack } for t = 0..1. I: what filmLoad found on the plant
  const V3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
  const CAMS = {
    whole: (I, t, o) => ({ at: [I.home.t[0], I.home.t[1] + I.home.d * 0.035, I.home.t[2]], dist: I.home.d * lerp(1.12, 1.02, t), yaw: o.yaw - 0.45 + 0.9 * t, pitch: lerp(0.06, 0.16, t), lens: 1.2 }),
    rise: (I, t, o) => { const y0 = I.box[0][1], y1 = I.box[1][1]; return { at: [I.home.t[0] * t, lerp(lerp(y0, y1, 0.25), lerp(y0, y1, 0.82), sm(t)), I.home.t[2] * t], dist: I.home.d * lerp(0.62, 0.5, t), yaw: o.yaw + 0.5 - 0.8 * t, pitch: lerp(0.02, 0.22, t), rack: 1 }; },
    hero: (I, t, o) => { // the best flower, bud or fruit, coming out of a blur into focus
      const L = I.hero.length ? I.hero : [{ k: 'leaf', c: I.top, r: clamp(I.H * 0.12, 1.4, 6) }], h = L[(o.i || 0) % L.length], z = o.i ? 1 : 0; let at, v0, v1;
      if (h.k === 'cola') { const al = z ? lerp(1.7, 0.8, sm(t)) : lerp(1.1, 0.85, t); at = h.c.map((v, i) => v - h.d[i] * Math.min(h.l, h.r * 2 * al)); v0 = h.r * 2 * (z ? 2.9 : 3.3); v1 = h.r * 2 * (z ? 2.15 : 2.5); } else { at = h.c; const m = h.k === 'fruit' ? [10, 5.4] : h.k === 'flower' ? [9, 5.6] : [9, 6]; v0 = h.r * m[0]; v1 = h.r * m[1]; if (z) { v0 *= 0.9; v1 *= 0.86; } }
      v0 = Math.max(6.5, v0); v1 = Math.max(5, v1); const s = z ? -1 : 1; return { at, dist: Math.exp(lerp(Math.log(v0), Math.log(v1), sm(t))) / 2 / TN, yaw: 0.6 + s * (-0.5 + 0.75 * t), pitch: lerp(0.16, 0.08, t), rack: o.sharp ? 1 : lerp(0.74, 1, sm((t - 0.06) / 0.36)), lens: 1.7 };
    },
    over: (I, t, o) => ({ at: [I.home.t[0], I.box[1][1] - (I.box[1][1] - I.box[0][1]) * 0.16, I.home.t[2]], dist: I.home.d * lerp(0.6, 0.72, t), yaw: o.yaw + 0.9 - 0.7 * t, pitch: lerp(0.85, 0.5, sm(t)), rack: 1 }),
  };
  const groove = b => b + 0.09 * Math.sin(2 * Math.PI * (b - Math.floor(b))); // the camera leans into every beat
  // a film is a list of parts: each loads one look and holds the shots taken of it
  const NM = { seedling: 'Seedling', veg: 'Growing', stretch: 'Stretching', flower: 'In flower', fruit: 'Fruiting', bolt: 'Bolting' };
  const EV = /^(Stage|Sprouted|Showed|Died|Transplanted|Moved|Sample|Leaf sent)/;
  const stat = f => [f.day != null ? `Day ${f.day}` : '', f.cm ? `${f.cm} cm` : '', f.g ? `${f.g} ${f.u}${f.grade ? ` · grade ${f.grade}` : ''}` : ''].filter(Boolean).join(' · ');
  const heroTitle = f => u => title(f.rare ? 'Rare find' : 'Pheno', f.rare || f.pheno || f.name, f.rare && f.pheno ? f.pheno : f.rare || f.pheno ? f.name : stat(f), u, f.rare ? GOLD : null);
  const heroShots = (f, b, n, i, first, lab) => ({ b, n, cam: 'hero', o: { i }, rv: first, draw: (u, P) => { if (!lab) return; if (i === 0) heroTitle(f)(u); else title(f.kick, f.name, stat(f), u); const c = f.calls.slice(i * 2, i * 2 + 2), l = c.length ? c : f.calls.slice(0, 2); l.forEach((x, j) => call(x, 1570 + j * 150 - (l.length - 1) * 0, u - 0.7 - j * 0.9, j ? null : P[0])); } });
  function boardJourney(it, f, st) {
    const L = looks(it), n = L.length, G = n < 2 ? 5 : Math.min(14, Math.max(8, n * 2.4)), g = Math.round(G), parts = [], d1 = L[n - 1].d, d0 = Math.min(1, L[0].d), marks = L.map(x => (x.d - d0) / Math.max(1, d1 - d0)), F = { D: 0, T: null };
    const ev = (a, b) => { const e = (it.p.tlE || []).filter(e => e[0] >= a && e[0] < b && e[2] !== 'bad' && !EV.test(e[1])); return e.length ? e[e.length - 1][1].replace(' (creased)', '') : ''; };
    const cuts = L.map((_, i) => Math.round(g * i / n * 2) / 2).concat(g);
    L.forEach((x, i) => { const nx = L[i + 1], b = cuts[i], m = cuts[i + 1] - b, z = nx ? clamp(nx.h / Math.max(0.5, x.h), 1, 1.45) : 1, sub = ev(x.d, nx ? nx.d : 1e9), big = nx && nx.st === x.st && i && L[i - 1].st === x.st, nm = !nx && it.done ? 'Harvest day' : window.BLOOM && BLOOM.stage(SIM.species(it.p.sp), x.st) || NM[x.st] || 'Growing', lab = i === 0 || nm !== L[i - 1].nm; L[i].nm = nm; if (lab) F.b0 = b; const b0 = F.b0;
      parts.push({ p: x.q, shots: [{ b, n: m, fade: i ? 0.22 : 0, rv: i === 0, fn: (I, t, bt) => { // one long camera move while the plant grows: it swells towards its next size, then the next look takes over
        const gr = lerp(1, z, sm(t) * 0.92), D = I.home.d * gr * 1.02, T = [I.home.t[0] * gr, I.home.t[1] * gr, I.home.t[2] * gr]; if (!F.T) { F.T = T; F.D = D; } const k = 0.13; F.D = Math.exp(lerp(Math.log(F.D), Math.log(D), k)); F.T = V3(F.T, T, k); return { at: F.T, dist: F.D, yaw: 0.1 + bt * 0.13, pitch: lerp(0.3, 0.1, bt / g), grow: gr, lens: 1.1, rack: 1 }; },
        draw: (u, P, bt) => { if (!st.labels) return; const t = clamp(u / m, 0, 1), day = lerp(x.d, nx ? nx.d : x.d, t); title(f.name, nm, sub, bt - b0 + 0.001 + (i ? 0 : 0)); counter(day, (day - d0) / Math.max(1, d1 - d0), marks); } }] }); void big; });
    const R = 28 - g, a = Math.max(3, Math.round(R * 0.27)), h1 = Math.max(4, Math.round(R * 0.3)), h2 = Math.max(3, Math.round(R * 0.24)), r = R - a - h1 - h2, last = parts[parts.length - 1].shots;
    last.push({ b: g, n: a, cam: 'whole', o: { yaw: 0.7 }, dial: 1, draw: u => st.labels && title(f.kick, f.name, stat(f), u) }, heroShots(f, g + a, h1, 0, false, st.labels), heroShots(f, g + a + h1, h2, 1, false, st.labels));
    if (r > 0) last.push({ b: 28 - r, n: r, cam: 'rise', o: { yaw: 0.6 }, draw: u => st.labels && title(it.done ? 'Harvest' : 'From seed', it.done && f.g ? `${f.g} ${f.u}` : `${f.day} days`, it.done && f.grade ? `Grade ${f.grade}` : f.cm + ' cm tall', u, GOLD) });
    last.push({ b: 28, n: 4, cam: 'hero', o: { i: 0, sharp: 1 }, end: 1, draw: u => endcard(u, st) }); return { beats: 32, song: 'reel-long', parts };
  }
  function boardShow(L, st) {
    const n = L.length, parts = []; let b = 0; L.forEach(([it, f], i) => {
      const m = Math.floor(28 / n) + (i < 28 % n ? 1 : 0), w = n > 4 ? 2 : m >= 12 ? 4 : 3, h = m >= 9 ? Math.ceil((m - w) / 2) : m - w, s = [{ b, n: w, cam: i % 2 ? 'rise' : 'whole', o: { yaw: 0.6 }, rv: i === 0, dial: i % 2 === 0, draw: u => st.labels && title(f.kick, f.name, stat(f), u) }, heroShots(f, b + w, h, 0, false, st.labels)];
      if (m - w - h > 0) s.push(heroShots(f, b + w + h, m - w - h, 1, false, st.labels)); if (i === n - 1) s.push({ b: 28, n: 4, cam: 'hero', o: { i: 0, sharp: 1 }, end: 1, draw: u => endcard(u, st) }); parts.push({ p: now(it), shots: s }); b += m; });
    return { beats: 32, song: 'reel-long', parts };
  }
  function boardPheno(it, f, st) {
    const lab = st.labels; return { beats: 20, song: 'reel-short', parts: [{ p: now(it), shots: [heroShots(f, 0, 5, 0, true, lab), { b: 5, n: 4, cam: 'whole', o: { yaw: 0.6 }, dial: 1, draw: u => lab && title(f.kick, f.name, f.cross || stat(f), u) }, heroShots(f, 9, 4, 1, false, lab),
      { b: 13, n: 3, cam: 'over', o: { yaw: 0.4 }, draw: u => { if (!lab) return; title(f.tier || 'Phenotype', f.pheno || f.name, stat(f), u, f.rare ? GOLD : null); f.traits.slice(0, 4).forEach((x, i) => { const y = 1430 + i * 104, a = (u - 0.4 - i * 0.35) / 0.3; say(x.t, 64, y, font(600, 32), C.acc, { a }); say(x.x, 64, y + 48, font(700, 46), INK, { a, wipe: (u - 0.42 - i * 0.35) / 0.35, max: 950 }); }); } },
      { b: 16, n: 4, cam: 'hero', o: { i: 0, sharp: 1 }, end: 1, draw: u => endcard(u, st) }] }] };
  }
  const now = it => { const L = it.film || [], x = it.done && L[L.length - 1]; return x ? wake(it.p, x) : Object.assign({}, it.p, { hrNow: hourOf(it.W) }); };

  function paint(sh, I, b, t) { // one finished frame
    const u = b - sh.b, k = clamp((groove(b) - sh.b) / sh.n, 0, 1), c = sh.fn ? sh.fn(I, clamp(u / sh.n, 0, 1), b) : CAMS[sh.cam](I, k, sh.o || {}); if (sh.end) { c.rack = lerp(1, 0.7, sm(u / 1.2)); c.lens = 2; } if (sh.rv) c.rv = sm(0.05 + u / 1.6); c.t = t; c.dial = sh.fn ? true : !!sh.dial;
    const h = I.hero[(sh.o && sh.o.i || 0) % Math.max(1, I.hero.length)], pin = h ? h.c : I.top, P = PLANT3D.filmFrame(c, [pin]) || [], g = C.g; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.drawImage(PLANT3D.filmCanvas(), 0, 0, C.w, C.h);
    if (sh.fade && u < sh.fade && C.old) { g.globalAlpha = 1 - u / sh.fade; g.drawImage(C.old, 0, 0); g.globalAlpha = 1; }
    g.setTransform(C.k, 0, 0, C.k, 0, 0); if (!sh.end && S.labels) shade(1, 1); if (sh.draw) sh.draw(u, P, b); g.setTransform(1, 0, 0, 1, 0, 0);
  }
  const rest = () => new Promise(q => { const c = new MessageChannel(); c.port1.onmessage = q; c.port2.postMessage(0); });
  async function make(B, onP) {
    const W = S.px || (S.hd ? 1080 : 720), H = Math.round(W * 8 / 9) * 2, nF = Math.round(B.beats * BEAT * FPS), my = job = {}, t0 = performance.now(); canvas(W, H, S.mood); if (!PLANT3D.filmOpen({ w: W, h: H, mood: S.mood })) throw Error('3D is not available right now.');
    const E = await encoder(W, H, S.hd ? 11e6 : 5.4e6); if (!E) throw Error('This browser can\'t make videos. Try Chrome, or share a picture instead.'); await new Promise(q => { const im = logo(); if (im) q(); else { logoImg.addEventListener('load', q); logoImg.addEventListener('error', q); setTimeout(q, 3000); } }); let lock = null; try { lock = await navigator.wakeLock.request('screen'); } catch (e) { }
    try {
      const all = B.parts.flatMap(p => p.shots.map(s => [p, s])); let cur = null, I = null, i = 0;
      for (const [part, sh] of all) {
        if (part !== cur) { if (sh.fade && i) { const o = C.old || document.createElement('canvas'); o.width = W; o.height = H; o.getContext('2d').drawImage(C.cv, 0, 0); C.old = o; } cur = part; I = await PLANT3D.filmLoad(part.p, SIM.species(part.p.sp)); if (job !== my || !I) return null; }
        const end = Math.min(nF, Math.round((sh.b + sh.n) * BEAT * FPS)); let first = true;
        for (; i < end; i++) {
          if (first || i % 3 === 0) { await rest(); if (job !== my) return null; } if (E.err) throw E.err; paint(sh, I, Math.max(sh.b, i / FPS / BEAT), i / FPS);
          const vf = new VideoFrame(C.cv, { timestamp: Math.round(i * 1e6 / FPS), duration: Math.round(1e6 / FPS) }); E.enc.encode(vf, { keyFrame: first || i % 60 === 0 }); vf.close(); first = false;
          while (E.enc.encodeQueueSize > 4) { await new Promise(q => setTimeout(q, 4)); if (job !== my) return null; if (E.err) throw E.err; } if (i % 6 === 0) onP(i / nF, (performance.now() - t0) / (i + 1) * (nF - i) / 1000);
        }
      }
      await E.enc.flush(); if (E.err) throw E.err; if (job !== my) return null; let A = null; if (S.music) try { A = await song(B.song, nF / FPS); } catch (e) { A = null; S.noSong = 1; }
      return mp4(E, A);
    } finally { try { if (E.enc.state !== 'closed') E.enc.close(); } catch (e) { } if (lock) lock.release().catch(() => { }); C.old = null; }
  }

  /* ---------- 4. the studio ---------- */
  let S = null, job = null, X = null; // S: the choices; X: what the picture preview has loaded { key, I, yaw, pitch, z }
  const pref = () => { try { return JSON.parse(localStorage.getItem('growroom.reel') || '{}'); } catch (e) { return {}; } };
  const savePref = () => { try { localStorage.setItem('growroom.reel', JSON.stringify({ mood: S.mood, labels: S.labels, music: S.music, hd: S.hd, by: S.by })); } catch (e) { } };
  const api = () => window.GAME.reel;
  function items() { // everything that can be filmed, liveliest first
    const M = GAME.get(), L = []; if (!M) return L; const put = (W, w) => (W && W.plants || []).forEach(p => { if (p.health > 0 && !(p.germ != null && p.germ < 1) && p.ageH >= 48) L.push({ id: w + p.id, p, W, w }); });
    put(M, 'Tent'); put(M.garden, 'Garden'); L.sort((a, b) => score(b.p) - score(a.p)); (M.reels || []).forEach((r, i) => L.push({ id: 'h' + r.k + '_' + r.h, p: r.p, film: r.film, done: 1, g: r.g, u: r.u, grade: r.grade, W: M, w: 'Harvested' })); put(M.nursery, 'Nursery'); return L;
  }
  const score = p => (p.stage === 'flower' || p.stage === 'fruit' ? 1000 : 0) + p.stageH / 24 + Math.min(200, p.height || 0) / 4;
  function facts(it) { const f = api().facts(it.p, it.W); f.day = Math.floor(it.p.ageH / 24); f.cm = Math.round(it.p.height); if (it.done) { f.g = it.g >= 100 ? Math.round(it.g) : it.g; f.u = it.u; f.grade = it.grade; } return f; }
  const FM = [['journey', 'Its story', 'One plant from sprout to now, set to the theme song'], ['show', 'My grows', 'Up to six plants, one after the other'], ['pheno', 'Close-up', 'Focus pulls on one plant with its pheno read out'], ['pic', 'Picture', 'One still. Drag to turn it, pinch to zoom']];
  function open(id, fmt) {
    if (!window.PLANT3D || !PLANT3D.ok || !PLANT3D.filmOpen) { api().toast('Sharing needs 3D, which this browser has turned off.', 'warn'); return; } const L = items(); if (!L.length) { api().toast('Nothing to film yet. Come back once a plant has sprouted.', 'warn'); return; }
    const P = pref(), one = id != null && L.find(x => x.id === id || (x.p.id === id && !x.done)); S = { fmt: fmt || 'journey', mood: ACC[P.mood] ? P.mood : 'studio', labels: P.labels !== false, music: P.music !== false, hd: !!P.hd, by: P.by || '', sel: [(one || L[0]).id], many: [], state: 'set', from: one ? id : null }; S.many = L.filter(x => x.p.height > 6).slice(0, 4).map(x => x.id); if (!S.many.length) S.many = [L[0].id]; if (one && !S.many.includes(one.id)) S.many = [one.id].concat(S.many).slice(0, 4);
    let el = $('#reel'); if (!el) { el = document.createElement('div'); el.id = 'reel'; document.body.appendChild(el); el.addEventListener('click', click); el.addEventListener('input', e => { if (e.target.id === 'rlby') { S.by = e.target.value.slice(0, 24); savePref(); } }); el.addEventListener('change', e => { if (e.target.id === 'rlby' && S.fmt === 'pic') pose(); }); }
    el.hidden = false; api().hold(true); X = null; canvas(720, 1280, S.mood); draw(); preview(); if (document.fonts) Promise.all([600, 700].map(w => document.fonts.load(font(w, 40)))).then(() => { if (S && S.state === 'set') pose(); }).catch(() => { }); logo();
  }
  function close() { if (!S) return; const from = S.from; job = null; if (S.url) URL.revokeObjectURL(S.url); S = null; X = null; PLANT3D.filmClose(); $('#reel').hidden = true; $('#reel').innerHTML = ''; api().hold(false); C = null; if (from != null && typeof from === 'number') api().back(from); }
  const IC = { x: '<path d="M6 6l12 12M18 6L6 18"/>', back: '<path d="M15 5l-7 7 7 7"/>', share: '<path d="M12 15V4M7.5 8L12 3.5 16.5 8M5 12v8h14v-8"/>', save: '<path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14"/>' }, svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg>`;
  function draw() {
    const el = $('#reel'), L = items(), many = S.fmt === 'show', on = many ? S.many : S.sel, F = FM.find(f => f[0] === S.fmt); if (!C) return;
    const keep = el.querySelector('.rl-pl'), sx = keep ? keep.scrollLeft : 0, ct = el.querySelector('.rl-ctl'), sy = ct ? ct.scrollTop : 0;
    el.className = 'st-' + S.state; el.innerHTML = `<div class="rl-top"><button class="hx-b" data-rl="close" aria-label="Close">${svg('back')}</button><b>Share your grow</b></div><div class="rl-stage"></div>` + (S.state === 'set' ? `<div class="rl-ctl">
        <div class="seg rl-f">${FM.map(f => `<button class="${f[0] === S.fmt ? 'on' : ''}" data-rl="fmt:${f[0]}">${f[1]}</button>`).join('')}</div><p class="rl-h">${F[2]}</p>
        <div class="rl-pl" role="group" aria-label="Plants">${L.map(it => { const n = on.indexOf(it.id); return `<button class="${n >= 0 ? 'on' : ''}" data-rl="pick:${it.id}" aria-pressed="${n >= 0}">${many && n >= 0 ? `<i>${n + 1}</i>` : ''}<b>${esc(api().name(it.p))}</b><small>${it.done ? 'Harvested' : it.w} · day ${Math.floor(it.p.ageH / 24)}</small></button>`; }).join('')}</div>
        <div class="rl-row"><span>Light</span><div class="seg">${[['studio', 'Studio'], ['golden', 'Golden'], ['grow', 'Grow light']].map(([k, n]) => `<button class="${k === S.mood ? 'on' : ''}" data-rl="mood:${k}">${n}</button>`).join('')}</div></div>
        <div class="rl-row rl-t"><button class="${S.labels ? 'on' : ''}" data-rl="t:labels" aria-pressed="${S.labels}">Labels</button>${S.fmt === 'pic' ? '' : `<button class="${S.music ? 'on' : ''}" data-rl="t:music" aria-pressed="${S.music}">Music</button><button class="${S.hd ? 'on' : ''}" data-rl="t:hd" aria-pressed="${S.hd}">Full HD</button>`}<input id="rlby" maxlength="24" placeholder="Your name (optional)" aria-label="Your name" value="${esc(S.by)}"></div></div>
        <div class="rl-go"><button class="btn pri wide" data-rl="${S.fmt === 'pic' ? 'snap' : 'make'}">${S.fmt === 'pic' ? 'Take picture' : 'Make video'}</button></div>`
      : S.state === 'busy' ? `<div class="rl-go"><div class="rl-bar"><i></i></div><p class="rl-h" id="rlp" role="status">Setting up the first shot</p><button class="btn ghost wide" data-rl="stop">Stop</button></div>`
        : `<div class="rl-go">${S.noSong ? '<p class="rl-h">Made without music: the song could not be fetched.</p>' : ''}<div class="rl-2">${navigator.canShare && S.file && navigator.canShare({ files: [S.file] }) ? `<button class="btn pri" data-rl="share">${svg('share')} Share</button>` : ''}<a class="btn ${navigator.canShare ? '' : 'pri'}" href="${S.url}" download="${S.file.name}">${svg('save')} Save</a></div><button class="btn ghost wide" data-rl="again">Make another</button></div>`);
    const st = el.querySelector('.rl-stage'); if (S.state === 'done') st.innerHTML = S.vid ? `<video src="${S.url}" playsinline loop controls></video>` : `<img src="${S.url}" alt="Your picture">`; else { st.appendChild(C.cv); drag(C.cv); } const v = st.querySelector('video'); if (v) v.play().catch(() => { });
    const pl = el.querySelector('.rl-pl'); if (pl) { pl.scrollLeft = sx; if (!keep) { const o = pl.querySelector('.on'); if (o) pl.scrollLeft = Math.max(0, o.offsetLeft - 40); } } const c2 = el.querySelector('.rl-ctl'); if (c2) c2.scrollTop = sy;
  }
  // before filming: the opening close-up as a still, or the picture itself
  async function preview() {
    const my = job = {}, it = pickOf()[0]; if (!it) return; const key = it.id; $('#reel').classList.add('load');
    try { if (!PLANT3D.filmOpen({ w: C.w, h: C.h, mood: S.mood })) throw 0; if (!X || X.key !== key) { X = null; const p = now(it), I = await PLANT3D.filmLoad(p, SIM.species(p.sp)); if (job !== my || !I) return; const h = I.hero[0]; X = { key, I, f: facts(it), yaw: 0.72, pitch: 0.12, z: h ? (h.k === 'cola' ? 0.3 : 0.15) : 1 }; } pose(); } catch (e) { if (job === my) api().toast('That plant would not load. Try again.', 'warn'); }
    if (job === my) $('#reel').classList.remove('load');
  }
  function pose() { // z: 0 close on the flower, 1 the whole plant
    if (!X || !S || S.state !== 'set') return; const I = X.I, f = X.f, h = CAMS.hero(I, 0.8, { i: 0, sharp: 1 }), w = CAMS.whole(I, 0.5, { yaw: 0 }), z = X.z, c = { at: V3(h.at, w.at, sm(z)), dist: Math.exp(lerp(Math.log(h.dist), Math.log(w.dist), z)), yaw: X.yaw, pitch: X.pitch, rack: 1, lens: lerp(1.8, 1.2, clamp(z, 0, 1)), t: 1, rv: 1, dial: z > 0.6 };
    C.mood = S.mood; C.acc = ACC[S.mood]; const P = PLANT3D.filmFrame(c, [I.hero[0] ? I.hero[0].c : I.top]) || [], g = C.g; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.drawImage(PLANT3D.filmCanvas(), 0, 0, C.w, C.h); if (!S.labels) return;
    g.setTransform(C.k, 0, 0, C.k, 0, 0); shade(1, 1); title(f.rare ? 'Rare find' : f.kick, f.name, f.rare || f.pheno, 9, f.rare ? GOLD : null); f.calls.slice(0, 3).forEach((x, i, a) => call(x, 1590 - (a.length - 1 - i) * 150, 9, i ? null : P[0]));
    if (S.fmt === 'pic') { const im = logo(); g.fillStyle = 'rgba(120,170,182,.4)'; g.fillRect(64, 1704, 952, 2); if (im) g.drawImage(im, 56, 1734, 120, 120); say('I Said I\'m a Herbalist', 196, 1788, font(700, 42), INK); say([S.by ? 'Grown by ' + S.by : '', stat(f)].filter(Boolean).join(' · '), 196, 1840, font(600, 34), SUB, { max: 820 }); } g.setTransform(1, 0, 0, 1, 0, 0);
  }
  function drag(cv) {
    if (cv._rl) return; cv._rl = 1; const T = new Map(); let sep = 0, raf = 0; const kick = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; pose(); }); }; cv.style.touchAction = 'none';
    cv.addEventListener('pointerdown', e => { if (!X) return; cv.setPointerCapture(e.pointerId); T.set(e.pointerId, [e.clientX, e.clientY]); sep = 0; });
    cv.addEventListener('pointermove', e => { const q = T.get(e.pointerId); if (!q || !X || !S || S.state !== 'set') return; const dx = e.clientX - q[0], dy = e.clientY - q[1]; T.set(e.pointerId, [e.clientX, e.clientY]); if (T.size > 1) { const [a, b] = [...T.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (sep) X.z = clamp(X.z + Math.log(sep / d) * 0.7, -0.15, 1.1); sep = d; } else { X.yaw -= dx * 0.008; X.pitch = clamp(X.pitch + dy * 0.006, -0.1, 1.2); } kick(); });
    for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, e => { T.delete(e.pointerId); sep = 0; }); cv.addEventListener('wheel', e => { if (!X) return; e.preventDefault(); X.z = clamp(X.z + e.deltaY * 0.0012, -0.15, 1.1); kick(); }, { passive: false });
  }
  const pickOf = () => { const L = items(), w = S.fmt === 'show' ? S.many : S.sel; return w.map(i => L.find(x => x.id === i)).filter(Boolean); };
  const board = () => { const L = pickOf(), f = facts(L[0]); return S.fmt === 'show' && L.length > 1 ? boardShow(L.map(it => [it, facts(it)]), S) : S.fmt === 'pheno' ? boardPheno(L[0], f, S) : boardJourney(L[0], f, S); };
  const fname = x => `herbalist-${(api().name(pickOf()[0].p) || 'grow').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.${x}`;
  function done(blob, vid) { if (S.url) URL.revokeObjectURL(S.url); S.url = URL.createObjectURL(blob); S.file = new File([blob], fname(vid ? 'mp4' : 'jpg'), { type: vid ? 'video/mp4' : 'image/jpeg' }); S.vid = vid; S.state = 'done'; draw(); }
  async function go() {
    S.state = 'busy'; S.noSong = 0; X = null; const s = S; draw(); $('#reel').classList.remove('load');
    try { if (document.fonts) await Promise.all([600, 700].map(w => document.fonts.load(font(w, 40)))).catch(() => { }); const b = await make(board(), (p, left) => { const i = $('#reel .rl-bar i'), t = $('#rlp'); if (i) i.style.width = (p * 100).toFixed(1) + '%'; if (t) t.textContent = `Filming ${Math.round(p * 100)}%${p > 0.04 ? ` · about ${left > 90 ? Math.round(left / 60) + ' min' : Math.max(1, Math.round(left)) + ' s'} left` : ''}. Keep the game open.`; }); if (!b || S !== s) return; done(b, true); }
    catch (e) { console.warn('Film failed', e); if (S !== s) return; api().toast(/browser|3D/.test(e.message || '') ? e.message : 'The video could not be finished. Try without Full HD.', 'bad'); S.state = 'set'; canvas(720, 1280, S.mood); draw(); preview(); }
  }
  async function snap() { const my = S; canvas(1080, 1920, S.mood); if (!PLANT3D.filmOpen({ w: 1080, h: 1920, mood: S.mood })) return; const x = X; if (!x) return; const p = pickOf()[0], q = now(p), I = await PLANT3D.filmLoad(q, SIM.species(q.sp)); if (S !== my || !I) return; X = Object.assign(x, { I }); pose(); C.cv.toBlob(b => { if (S === my && b) done(b, false); }, 'image/jpeg', 0.93); }
  function click(e) {
    const b = e.target.closest('[data-rl]'); if (!b || !S) return; const [a, v] = [b.dataset.rl.split(':')[0], b.dataset.rl.split(':').slice(1).join(':')]; api().snd('tap');
    if (a === 'close') { if (S.state === 'busy') { job = null; again(); } else close(); } else if (a === 'stop') { job = null; again(); } else if (a === 'again') again();
    else if (a === 'fmt') { S.fmt = v; draw(); preview(); } else if (a === 'mood') { S.mood = v; savePref(); draw(); preview(); } else if (a === 't') { S[v] = !S[v]; savePref(); draw(); pose(); }
    else if (a === 'pick') { if (S.fmt === 'show') { const i = S.many.indexOf(v); if (i >= 0) { if (S.many.length > 1) S.many.splice(i, 1); } else if (S.many.length < 6) S.many.push(v); else api().toast('Six plants is the most for one video.', 'warn'); } else S.sel = [v]; draw(); preview(); }
    else if (a === 'make') go(); else if (a === 'snap') { if (X) snap(); } else if (a === 'share') navigator.share({ files: [S.file], title: 'My grow', text: 'Grown in I Said I\'m a Herbalist' }).catch(() => { });
  }
  function again() { S.state = 'set'; X = null; canvas(720, 1280, S.mood); draw(); preview(); }

  window.REEL = { log, before, keep, looks, open, close, busy: () => !!S, items, _: { mp4, song, make, stills: async (s, nth, B) => { S = Object.assign({ mood: 'studio', labels: true, music: true, by: '' }, S, s); B = board(); const W = S.px, H = Math.round(W * 8 / 9) * 2, out = []; canvas(W, H, S.mood); logo(); await new Promise(q => setTimeout(q, 600)); PLANT3D.filmOpen({ w: W, h: H, mood: S.mood }); for (const p of B.parts) { const I = await PLANT3D.filmLoad(p.p, SIM.species(p.p.sp)); for (const sh of p.shots) for (const q of nth) { const b = sh.b + sh.n * q; paint(sh, I, b, b * BEAT); out.push(C.cv.toDataURL('image/jpeg', 0.85)); } } return out; }, board: (s) => { S = Object.assign({ mood: 'studio', labels: true, music: true, by: '' }, S, s); return board(); }, S: () => S, paint, C: () => C, canvas, early, facts, BEAT, FPS } };
})();

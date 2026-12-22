/* Co-op: up to 4 people share one game through a small free cloud room (Firebase Realtime Database, REST + live stream).
   Step 1 model: one player holds the controls and runs the game (clock, actions, saves). Everyone else watches the
   same game live and can ask for the controls. If the player at the controls drops out, the next one takes over.
   Step 2: everyone acts at once. A watcher's change is sent as a small patch to acts/<key>; the player running the clock applies it, deletes it and sends the new game.
   Room layout (rooms/<id>): acts/<key> {pid, d, at}, meta {ctl, host, made, v}, players/<pid> {n, c, j, seen}, snap {seq, z, by}, ask {pid, at}, ping {pid, id, w, at}.
   ui.js gives a bridge (COOP.bind) to read and replace the game and to show messages. */
(function () {
  const MAX = 4, BEAT = 8000, GONE = 30000, PUSH = 2500, ASK_WAIT = 20000;
  const COLS = ['#3fd5ff', '#ffb547', '#7dff9a', '#ff7ad9'];
  const LS = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const LSset = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { } };
  const rid = n => { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; let s = ''; const r = crypto.getRandomValues(new Uint8Array(n)); for (const x of r) s += a[x % a.length]; return s; };
  const TS = { '.sv': 'timestamp' };
  const DEFAULT_DB = 'https://tgrg-22697-default-rtdb.asia-southeast1.firebasedatabase.app'; // the game's own co-op database (Firebase Realtime Database URL). Until it is set, a room address can be pasted in the co-op sheet or come with an invite link.

  let B = null;                 // bridge from ui.js
  let room = null, pid = null, es = null, M = {}, off = 0;
  let applied = 0, seq = 0, lastSent = '', lastPush = 0, lastBeat = 0, pushing = false, wasCtl = null;
  const done = new Set();
  let lastJson = null, askSeen = 0, pingSeen = 0, askT = 0, status = 'off', justMade = false, verify = false, lastTickAt = 0;

  function db() { const u = (DEFAULT_DB || LS('growroom.coopdb') || '').trim(); return u ? u.replace(/\/+$/, '') + '/' : ''; }
  const url = (p, r) => db() + 'rooms/' + (r || room) + (p ? '/' + p : '') + '.json';
  function req(method, p, body, r) {
    return fetch(url(p, r), { method, body: body === undefined ? undefined : JSON.stringify(body) })
      .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }

  /* ---------- snapshot packing: gzip + base64 where the browser can, plain JSON otherwise ---------- */
  async function pack(s) {
    if (window.CompressionStream) {
      try {
        const buf = await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
        const b = new Uint8Array(buf); let bin = ''; for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
        return 'z:' + btoa(bin);
      } catch (e) { }
    }
    return 'j:' + s;
  }
  async function unpack(z) {
    if (!z) return null;
    if (z.startsWith('j:')) return z.slice(2);
    const bin = atob(z.slice(2)), b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
    return await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  }

  /* ---------- the live mirror of the room ---------- */
  function setAt(path, val, merge) {
    const s = path.split('/').filter(Boolean);
    if (!s.length) { if (merge) Object.assign(M, val || {}); else M = val || {}; return; }
    let o = M; for (const k of s.slice(0, -1)) { if (!o[k] || typeof o[k] !== 'object') o[k] = {}; o = o[k]; }
    const k = s[s.length - 1];
    if (merge) { o[k] = o[k] && typeof o[k] === 'object' ? o[k] : {}; for (const q in val) { if (val[q] == null) delete o[k][q]; else o[k][q] = val[q]; } }
    else if (val == null) delete o[k]; else o[k] = val;
  }
  function listen() {
    if (es) es.close();
    es = new EventSource(url(''));
    const on = merge => e => { let d; try { d = JSON.parse(e.data); } catch (x) { return; } if (!d) return; setAt(d.path, d.data, merge); changed(); };
    es.addEventListener('put', on(false));
    es.addEventListener('patch', on(true));
    es.addEventListener('cancel', () => { status = 'lost'; B && B.bar(); });
    es.onopen = () => { if (status !== 'on') { status = 'on'; B && B.bar(); } };
    es.onerror = () => { status = 'lost'; B && B.bar(); }; // EventSource reconnects by itself
  }

  /* ---------- who is here ---------- */
  const now = () => Date.now() + off;
  function players() { return Object.entries(M.players || {}).map(([id, p]) => Object.assign({ id }, p)).sort((a, b) => (a.j || 0) - (b.j || 0)); }
  const online = p => p && p.seen && now() - p.seen < GONE;
  const ctlId = () => (M.meta || {}).ctl || null;
  const isCtl = () => !!room && ctlId() === pid;
  const me = () => (M.players || {})[pid] || null;
  const who = id => { const p = (M.players || {})[id]; return p ? p.n : 'Someone'; };
  const colOf = id => { const p = (M.players || {})[id]; return COLS[(p && p.c) || 0]; };

  function changed() {
    const m = me(); if (m && m._mine && m.seen && m.seen !== m._prev) { off = m.seen - m._mine; delete m._mine; delete m._prev; }
    // controls moved
    const c = isCtl();
    if (wasCtl !== c && ctlId()) {
      const first = wasCtl === null; wasCtl = c;
      if (c) { const skip = first && justMade; justMade = false; (skip ? Promise.resolve() : loadSnap(true)).then(() => B.becameCtl(first)); }
      else B.becameGuest(first);
    }
    // a newer game from the player at the controls
    const s = M.snap; if (s && !c && s.seq > applied) loadSnap(false);
    if (s && s.seq > seq) seq = s.seq;
    // actions from the other players: the player at the controls applies them to the game
    if (c && M.acts) {
      const todo = Object.entries(M.acts).filter(([k, a]) => a && !done.has(k) && (done.add(k), true));
      if (todo.length) {
        const fresh = todo.filter(([, a]) => now() - (a.at || 0) < 120000 && a.pid !== pid);
        B.acts(fresh.map(([, a]) => ({ by: a.pid, d: a.d })));
        todo.forEach(([k]) => req('DELETE', 'acts/' + k).catch(() => { }));
        push(true);
      }
    }
    // someone asked for the controls
    const a = M.ask; if (a && c && a.pid !== pid && a.at > askSeen) { askSeen = a.at; askT = Date.now(); B.asked(who(a.pid), a.pid); }
    if (!a) askT = 0;
    // a plant ping
    const pg = M.ping; if (pg && pg.at > pingSeen) { const fresh = pingSeen > 0 || now() - pg.at < 15000; pingSeen = pg.at; if (fresh && pg.pid !== pid) B.pinged(who(pg.pid), pg); }
    B.bar();
  }
  let loading = null;
  function loadSnap(force) {
    const s = M.snap; if (!s || (!force && s.seq <= applied)) return Promise.resolve();
    if (loading) return loading.then(() => loadSnap(force));
    const want = s.seq;
    loading = unpack(s.z).then(txt => {
      if (!txt || want < applied) return;
      applied = want; lastJson = txt; lastSent = txt; lastKey = '';
      B.apply(JSON.parse(txt), s.by);
    }).catch(e => console.warn('co-op: could not read the shared game', e)).finally(() => { loading = null; });
    return loading;
  }

  /* ---------- the player at the controls sends the game ---------- */
  const quiet = (k, v) => (k === 'savedAt' || k === 'liveAt' || k === '_gc' || k === 'main') ? undefined : v; // fields that change without anything happening
  let lastKey = '';
  async function push(forceNow) {
    if (!isCtl() || pushing) return;
    const g = B.main(); if (!g) return;
    const txt = JSON.stringify(g), key = JSON.stringify(g, quiet);
    if (!forceNow && key === lastKey) return;
    pushing = true;
    if (verify) { // this phone was asleep: make sure nobody else took over before sending an old game
      try { const m = await req('GET', 'meta'); verify = false; if (m) { M.meta = m; if (m.ctl !== pid) { pushing = false; changed(); return; } } } catch (e) { pushing = false; return; }
    }
    try { const z = await pack(txt); seq = Math.max(seq, applied) + 1; applied = seq; lastSent = txt; lastKey = key; lastJson = txt; await req('PUT', 'snap', { seq, z, by: pid, at: TS }); }
    catch (e) { status = 'lost'; B.bar(); }
    finally { pushing = false; }
  }
  function beat() {
    const t = Date.now(); const body = { seen: TS };
    setAt('players/' + pid, { _mine: t, _prev: (me() || {}).seen }, true);
    req('PATCH', 'players/' + pid, body).catch(() => { status = 'lost'; B.bar(); });
    // the player at the controls is gone: the earliest player still here takes over
    const c = ctlId(), cp = (M.players || {})[c];
    if (M.meta && !isCtl() && (!c || !online(cp))) {
      const here = players().filter(p => p.id === pid || online(p));
      if (here[0] && here[0].id === pid) take();
    }
    // nobody answered an ask in time: hand over
    if (isCtl() && askT && Date.now() - askT > ASK_WAIT && M.ask) give(M.ask.pid);
  }
  function tick() {
    if (!room || status === 'joining' && !M.meta) return; // not in yet, or the room hasn't arrived
    const t = Date.now();
    if (lastTickAt && t - lastTickAt > 10000) verify = true; lastTickAt = t;
    if (t - lastBeat > BEAT) { lastBeat = t; beat(); }
    if (isCtl() && t - lastPush > PUSH) { lastPush = t; push(false); }
  }

  /* ---------- actions ---------- */
  function link(id) { const u = new URL(location.href); u.search = ''; u.hash = ''; u.searchParams.set('room', id || room); if (!DEFAULT_DB && db()) u.searchParams.set('db', db().replace(/\/$/, '')); return u.toString(); }
  function name() { return LS('growroom.coopname') || ''; }
  function myPid() { let p = LS('growroom.coopid'); if (!p) { p = rid(10); LSset('growroom.coopid', p); } return p; }
  function enter(id) { room = id; pid = myPid(); LSset('growroom.cooproom', id); M = {}; applied = 0; seq = 0; wasCtl = null; lastSent = ''; status = 'joining'; listen(); }
  async function create(nm, game) {
    if (!db()) throw new Error('nodb');
    LSset('growroom.coopname', nm); const id = rid(8); pid = myPid();
    const txt = JSON.stringify(game), z = await pack(txt);
    await req('PUT', '', { meta: { ctl: pid, host: pid, made: TS, v: B.version() }, players: { [pid]: { n: nm, c: 0, j: TS, seen: TS } }, snap: { seq: 1, z, by: pid, at: TS } }, id);
    LSset('growroom.coophost', id);
    enter(id); justMade = true; applied = 1; seq = 1; lastSent = lastJson = txt; lastBeat = Date.now();
    return id;
  }
  async function join(id, nm) {
    if (!db()) throw new Error('nodb');
    LSset('growroom.coopname', nm); pid = myPid();
    const r = await req('GET', '', undefined, id); if (!r || !r.meta) throw new Error('noroom');
    off = 0; const others = Object.entries(r.players || {}).filter(([k]) => k !== pid).map(([, v]) => v), mine = (r.players || {})[pid];
    if (!mine && others.filter(online).length >= MAX) throw new Error('full');
    const used = new Set(others.map(p => p.c)); let c = 0; while (used.has(c) && c < 3) c++;
    await req('PATCH', 'players/' + pid, { n: nm, c: mine ? mine.c : c, j: mine ? mine.j : TS, seen: TS }, id);
    enter(id); lastBeat = Date.now();
    return id;
  }
  function take() { if (!room) return; return req('PUT', 'meta/ctl', pid).catch(() => { }); }
  async function give(to) {
    if (!isCtl() || !to || to === pid) return;
    await push(true);
    askT = 0; await req('PUT', 'ask', null).catch(() => { });
    await req('PUT', 'meta/ctl', to).catch(() => { });
  }
  function ask() {
    if (!room || isCtl()) return;
    const c = (M.players || {})[ctlId()];
    if (!online(c)) return take();
    return req('PUT', 'ask', { pid, at: TS }).catch(() => { });
  }
  function act(d) { if (!room || isCtl()) return; return req('POST', 'acts', { pid, d, at: TS }).catch(() => { status = 'lost'; B.bar(); }); }
  function keep() { askT = 0; return req('PUT', 'ask', null).catch(() => { }); }
  function ping(plant, w) { if (!room) return; pingSeen = now(); return req('PUT', 'ping', { pid, id: plant, w: w || 'room', at: TS }).catch(() => { }); }
  async function leave() {
    if (!room) return;
    try {
      if (isCtl()) { const nx = players().find(p => p.id !== pid && online(p)); if (nx) await give(nx.id); else await push(true); }
      await req('DELETE', 'players/' + pid);
    } catch (e) { }
    if (es) es.close(); es = null; room = null; status = 'off'; M = {}; LSset('growroom.cooproom', null);
  }
  function revert() { if (lastJson) B.apply(JSON.parse(lastJson), null, true); }

  window.COOP = {
    COLS, MAX,
    bind(b) { B = b; },
    ready: () => !!db(),
    on: () => !!room,
    guest: () => !!room && !isCtl(),
    ctl: isCtl, ctlName: () => who(ctlId()), ctlCol: () => colOf(ctlId()),
    status: () => status, room: () => room, pid: () => pid, host: () => !!room && LS('growroom.coophost') === room,
    players: () => players().map(p => Object.assign(p, { on: p.id === pid || online(p), me: p.id === pid, ctl: p.id === ctlId(), col: COLS[p.c || 0] })),
    asking: () => { const a = M.ask; return a && now() - (a.at || 0) < 60000 ? a.pid : null; },
    linkRoom: () => { try { return new URL(location.href).searchParams.get('room'); } catch (e) { return null; } },
    lastRoom: () => LS('growroom.cooproom'),
    act, dbUrl: db, name, link, create, join, take, give, ask, keep, ping, leave, tick, revert, push: () => push(true),
  };
})();

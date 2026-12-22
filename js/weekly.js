/* Weekly challenge: one crop for everybody each week (Monday to Sunday, UTC). Your score is the money value of your best single harvest of it
   since you joined the week. Scores go to the game's own free cloud database (weekly/<week>/<player>) and the top 10 show on a board. */
(function () {
  const POOL = ['radish', 'basil_genovese', 'lettuce_butter', 'tomato_cherry', 'pepper_cayenne_jalapeno', 'strawberry_dn', 'pepper_cayenne_shishito', 'pepper_cayenne', 'cilantro', 'spinach', 'pepper_cayenne_anaheim', 'mint'];
  const WK = 7 * 864e5;
  const LS = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const LSset = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { } };
  const week = (t) => Math.floor(((t || Date.now()) + 3 * 864e5) / WK);
  function pool() { return POOL.filter(id => (window.PLANTS || []).some(p => p.id === id)); }
  function cur(t) {
    const w = week(t), P = pool(); if (!P.length) return null;
    const id = P[(w * 7 + 3) % P.length], S = PLANTS.find(p => p.id === id);
    const start = w * WK - 3 * 864e5;
    return { wk: w, id, name: S ? S.name : id, start, end: start + WK };
  }
  const base = () => (window.COOP && COOP.dbUrl && COOP.dbUrl()) || '';
  const ready = () => !!base();
  const myPid = () => { let p = LS('growroom.coopid'); if (!p) { p = Array.from(crypto.getRandomValues(new Uint8Array(10)), x => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join(''); LSset('growroom.coopid', p); } return p; };
  const name = () => LS('growroom.wkname') || LS('growroom.coopname') || '';
  const setName = n => LSset('growroom.wkname', (n || '').trim().slice(0, 14));
  // the state saved in the game: {wk, from, best, sent}
  function S(M) { const c = cur(); if (!c) return null; if (!M.weekly || M.weekly.wk !== c.wk) M.weekly = null; return M.weekly; }
  function join(M) { const c = cur(); if (!c) return null; M.weekly = { wk: c.wk, from: (M.harvests || []).length, best: 0, sent: 0 }; return M.weekly; }
  function score(M) {
    const c = cur(), w = S(M); if (!c || !w) return 0;
    const n = Math.max(0, (M.harvests || []).length - w.from), hs = (M.harvests || []).slice(0, n).filter(h => h.id === c.id);
    let b = 0; for (const h of hs) b = Math.max(b, Math.round(h.value || 0));
    if (b > w.best) w.best = b; return w.best;
  }
  let board = null, boardAt = 0, err = '';
  async function load(force) {
    const c = cur(); if (!c || !ready()) return [];
    if (!force && board && board.wk === c.wk && Date.now() - boardAt < 20000) return board.rows;
    try {
      const r = await fetch(base().replace(/\/+$/, '') + '/weekly/' + c.wk + '.json'); if (!r.ok) throw new Error('HTTP ' + r.status);
      const d = (await r.json()) || {}; err = '';
      board = { wk: c.wk, rows: Object.entries(d).filter(([, v]) => v && typeof v.s === 'number').map(([id, v]) => ({ id, n: v.n || 'Player', s: v.s })).sort((a, b) => b.s - a.s).slice(0, 10) }; boardAt = Date.now();
    } catch (e) { err = 'off'; board = { wk: c.wk, rows: [] }; boardAt = Date.now(); }
    return board.rows;
  }
  async function post(M) {
    const c = cur(), w = S(M), s = score(M), n = name(); if (!c || !w || !ready() || !n || s <= w.sent || M.devEver) return false;
    try {
      const r = await fetch(base().replace(/\/+$/, '') + '/weekly/' + c.wk + '/' + myPid() + '.json', { method: 'PUT', body: JSON.stringify({ n, s, at: Date.now() }) });
      if (!r.ok) throw new Error('HTTP ' + r.status); w.sent = s; err = ''; boardAt = 0; return true;
    } catch (e) { err = 'off'; return false; }
  }
  window.WEEKLY = { cur, S, join, score, load, post, name, setName, ready, pid: myPid, off: () => err === 'off', left: () => { const c = cur(); return c ? Math.max(0, c.end - Date.now()) : 0; } };
})();

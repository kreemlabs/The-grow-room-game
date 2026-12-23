/* Fruits and flowers in 3D: every fruit (except chillies, js/podshape.js) and every blossom, modelled after the real one.
 * Load before plant3d.js, which calls FRUIT3D.init with its helpers and then grow() for each plant.
 *
 * How it works: a part is a cached mesh at unit size (stem end at y = 0, hanging down) plus a paint function that colours each vertex
 * from fz = (t from stem to tip, angle 0-1, a noise value). Meshes are shared between plants by variant; ripeness, colour, size and
 * squash belong to the one fruit, so no two look alike and nothing has to be rebuilt as it ripens. */
window.FRUIT3D = { init(X) {
  const { T, hash, V, tube, basis, bez, LOWMEM } = X, TAU = Math.PI * 2, UP = V(0, 1, 0);
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const s2l = v => { v = clamp(v / 255, 0, 1); return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const L = c => [s2l(c[0]), s2l(c[1]), s2l(c[2])]; // colours are written as sRGB 0-255 and mixed as light
  const mx = (o, a, b, t) => { o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; return o; };
  const mix3 = (a, b, t) => mx([0, 0, 0], a, b, t), mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  const ramp = st => { const n = st.length; return (x, o) => { if (x <= st[0][0]) return mx(o, st[0][1], st[0][1], 0); for (let i = 1; i < n; i++) if (x <= st[i][0]) return mx(o, st[i - 1][1], st[i][1], (x - st[i - 1][0]) / (st[i][0] - st[i - 1][0])); return mx(o, st[n - 1][1], st[n - 1][1], 0); }; };
  // smooth 3D value noise, 0-1
  const h3 = (x, y, z) => hash(x + y * 157, z + y * 31 + 7);
  function n3(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z); let u = x - xi, v = y - yi, w = z - zi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
    return lerp(lerp(lerp(h3(xi, yi, zi), h3(xi + 1, yi, zi), u), lerp(h3(xi, yi + 1, zi), h3(xi + 1, yi + 1, zi), u), v), lerp(lerp(h3(xi, yi, zi + 1), h3(xi + 1, yi, zi + 1), u), lerp(h3(xi, yi + 1, zi + 1), h3(xi + 1, yi + 1, zi + 1), u), v), w);
  }

  /* ---------- detail ---------- */
  let Q = 1, LV = 0, B = null; // mesh fineness and level: 0 Inspect, 1 the opened plant in a room, 2 beside it, 3 a few steps back, 4 far
  const QS = [LOWMEM ? 0.8 : 1, 0.6, 0.42, 0.27, 0.17];
  const res = (n, lo) => Math.max(lo || 3, Math.round(n * Q));
  const cache = new Map();
  function geo(key, make) { key = LV + key; let g = cache.get(key); if (g) { cache.delete(key); cache.set(key, g); return g; } g = make(); if (cache.size > (LOWMEM ? 160 : 420)) cache.delete(cache.keys().next().value); cache.set(key, g); return g; }

  /* ---------- meshes ---------- */
  const mk = (pos, uv, ao, fz, idx) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('ao', new T.Float32BufferAttribute(ao, 1)); g.setAttribute('fz', new T.Float32BufferAttribute(fz, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
  // an outline through [radius, y] points, sampled evenly along its length
  const outs = new Map();
  function outline(pts) {
    const k = pts.join(); let f = outs.get(k); if (f) return f;
    const c = new T.CatmullRomCurve3(pts.map(p => V(p[0], p[1], 0)), false, 'centripetal'), N = 160, tb = []; for (let i = 0; i <= N; i++) { const q = c.getPointAt(i / N); tb.push(Math.max(0, q.x), q.y); }
    f = t => { t = clamp(t, 0, 1) * N; const i = Math.min(N - 1, t | 0), u = t - i; f.r = lerp(tb[i * 2], tb[i * 2 + 2], u); f.y = lerp(tb[i * 2 + 1], tb[i * 2 + 3], u); return f; }; outs.set(k, f); return f;
  }
  const O = { x: 0, y: 0, z: 0, ao: 1, n: 0.5 };
  // a closed skin: at(t, a, o) gives the point at t (0 stem, 1 tip) and angle a
  function skin(at, nS, nA, ur, vr, open) {
    const pos = [], uv = [], ao = [], fz = [], idx = [];
    for (let i = 0; i <= nS; i++) {
      const u = i / nS, t = open ? u : lerp(u, 0.5 - 0.5 * Math.cos(Math.PI * u), 0.45);
      for (let j = 0; j <= nA; j++) {
        if (j === nA) { const k = pos.length / 3 - nA; pos.push(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]); uv.push(ur || 1, (1 - t) * (vr || 1)); ao.push(ao[k]); fz.push(t, 1, fz[k * 3 + 2]); continue; }
        O.ao = 1; O.n = 0.5; at(t, j / nA * TAU, O); pos.push(O.x, O.y, O.z); uv.push(j / nA * (ur || 1), (1 - t) * (vr || 1)); ao.push(O.ao); fz.push(t, j / nA, O.n);
      }
    }
    for (let i = 0; i < nS; i++) for (let j = 0; j < nA; j++) { const a = i * (nA + 1) + j, b = a + nA + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = mk(pos, uv, ao, fz, idx), n = g.attributes.normal, W = nA + 1;
    for (let i = 0; i <= nS; i++) { const a = i * W, b = a + nA, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); }
    if (!open) for (const i of [0, nS]) { let x = 0, y = 0, z = 0; for (let j = 0; j < nA; j++) { const k = (i ? i - 1 : 1) * W + j; x += n.getX(k); y += n.getY(k); z += n.getZ(k); } const l = Math.hypot(x, y, z) || 1; for (let j = 0; j <= nA; j++) n.setXYZ(i * W + j, x / l, y / l, z / l); }
    return g;
  }
  const _a = V(0, 0, 0), _b = V(0, 0, 0), _c = V(0, 0, 0);
  // point, outward normal and the direction towards the tip on a skin
  function on(at, t, a) { const P = V(0, 0, 0), e = 0.012; at(t, a, O); P.set(O.x, O.y, O.z); at(Math.min(1, t + e), a, O); _a.set(O.x, O.y, O.z); at(Math.max(0, t - e), a, O); _a.sub(_b.set(O.x, O.y, O.z)); at(t, a + 0.05, O); _b.set(O.x, O.y, O.z); at(t, a - 0.05, O); _b.sub(_c.set(O.x, O.y, O.z)); const N = new T.Vector3().crossVectors(_b, _a).normalize(), D = _a.clone().normalize(); if (!isFinite(N.x) || N.lengthSq() < 0.5) N.set(0, t < 0.5 ? 1 : -1, 0); return { P, N, D }; }
  // n points spread evenly over a skin along a golden spiral, the way seeds, spines and scales sit
  function spread(at, n, t0, t1, jit, sd) {
    const K = 60, A = [0]; let px = 0, py = 0, tot = 0;
    for (let i = 0; i <= K; i++) { const t = lerp(t0, t1, i / K); let r = 0, y = 0; for (let j = 0; j < 4; j++) { at(t, j * TAU / 4, O); r += Math.hypot(O.x, O.z) / 4; y += O.y / 4; } if (i) { tot += Math.hypot(r - px, y - py) * (r + px); A.push(tot); } px = r; py = y; }
    const out = []; let k = 0;
    for (let i = 0; i < n; i++) { const w = (i + 0.5) / n * tot; while (k < K - 1 && A[k + 1] < w) k++; const t = lerp(t0, t1, (k + (w - A[k]) / Math.max(1e-6, A[k + 1] - A[k])) / K); out.push([clamp(t + (hash(i, sd + 1) - 0.5) * jit / Math.sqrt(n), 0.001, 0.999), i * 2.399963 + (hash(i, sd + 2) - 0.5) * jit * 3 / Math.sqrt(n)]); }
    return out;
  }
  // a petal, sepal or scale: base at the origin, running up +y, upper face +z. w(u) is the half width, bend curls it back (+) or in (-)
  function blade(o) {
    const nu = res(o.nu || 8, 3), nv = Math.max(2, res(o.nv || 6, 2) & ~1), pos = [], uv = [], ao = [], fz = [], idx = [], s = o.s || 0, L0 = o.L || 1; let y = 0, z = 0, th = 0, up = 0;
    for (let i = 0; i <= nu; i++) {
      const u = i / nu, w = o.w(u); if (i) { const du = (u - up) * L0; th = -(o.lean || 0) - (o.bend || 0) * Math.pow((u + up) / 2, o.bp || 1); y += Math.cos(th) * du; z += Math.sin(th) * du; } up = u;
      const tw = (o.twist || 0) * u;
      for (let j = 0; j <= nv; j++) {
        const v = j / nv * 2 - 1, av = Math.abs(v), nk = o.notch ? o.notch * Math.pow(u, 6) * Math.pow(1 - av, 1.5) : 0, tz = o.teeth ? o.teeth.d * Math.pow(u, 10) * (0.5 + 0.5 * Math.cos(v * Math.PI * o.teeth.n)) : 0, x = v * w * (1 + (o.ruf || 0) * 0.15 * Math.sin(u * 17 + s + v * 3) * av), h = (o.cup || 0) * v * v * w + (o.fold || 0) * av * w + (o.ruf || 0) * 0.12 * av * av * Math.sin(u * 13 + v * 5 + s) * w + (o.rib || 0) * Math.cos(v * Math.PI * (o.ribs || 3)) * w * (1 - u * 0.5), c = Math.cos(th), sn = Math.sin(th), d = -(nk + tz) * L0;
        pos.push(x * Math.cos(tw) - h * Math.sin(tw), y - h * sn + d * c, z + h * c * Math.cos(tw) + x * Math.sin(tw) + d * sn); uv.push(j / nv, u); ao.push((o.ao == null ? 0.7 : o.ao) + (1 - (o.ao == null ? 0.7 : o.ao)) * Math.min(1, u * 3)); fz.push(u, j / nv, o.n == null ? 0.5 : o.n);
      }
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    return mk(pos, uv, ao, fz, idx);
  }
  const ID = new T.Matrix4(), _v = V(0, 0, 0), _m3 = new T.Matrix3();
  // join small meshes into one: [mesh, matrix, noise value]
  function bake(list) {
    const pos = [], nor = [], uv = [], ao = [], fz = [], idx = [];
    for (const [g, m, n, k] of list) {
      const o = pos.length / 3, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, A = g.attributes.ao, F = g.attributes.fz; _m3.getNormalMatrix(m || ID);
      for (let i = 0; i < P.count; i++) { _v.fromBufferAttribute(P, i).applyMatrix4(m || ID); pos.push(_v.x, _v.y, _v.z); _v.fromBufferAttribute(N, i).applyMatrix3(_m3).normalize(); nor.push(_v.x, _v.y, _v.z); const ux = U ? U.getX(i) : 0, uy = U ? U.getY(i) : 0; uv.push(ux, uy); ao.push((A ? A.getX(i) : 1) * (k == null ? 1 : k)); fz.push(F ? F.getX(i) : uy, F ? F.getY(i) : ux, n == null ? (F ? F.getZ(i) : 0.5) : n); }
      const I = g.index; if (I) for (let i = 0; i < I.count; i++) idx.push(I.getX(i) + o); else for (let i = 0; i < P.count; i++) idx.push(o + i);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('ao', new T.Float32BufferAttribute(ao, 1)); g.setAttribute('fz', new T.Float32BufferAttribute(fz, 3)); g.setIndex(idx); return g;
  }
  const M4 = (P, d, up, sx, sy, sz) => { const m = basis(P, d, up, 1, 1); return m.scale(V(sx, sy == null ? sx : sy, sz == null ? sx : sz)); };
  const at0 = (x, y, z, s) => new T.Matrix4().makeScale(s || 1, s || 1, s || 1).setPosition(x, y, z);
  const ball = (a, b) => new T.SphereGeometry(1, Math.max(4, a), Math.max(3, b));
  const curve = (...p) => new T.CatmullRomCurve3(p);
  const cyl = (pts, r0, r1, n) => tube(pts, r0, r1, n || 5);

  /* ---------- skins: a few shared materials, coloured per vertex ---------- */
  const texs = {}, mats = {};
  function noiseTex(kind) { // tileable bump maps
    if (texs[kind]) return texs[kind]; const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d'), D = g.createImageData(N, N), H = new Float32Array(N * N).fill(0.5);
    const blob = (x, y, r, h, p) => { for (let j = Math.floor(y - r); j <= y + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) { const d = Math.hypot(i - x, j - y) / r; if (d < 1) H[((j + N * 2) % N) * N + (i + N * 2) % N] += h * Math.pow(1 - d * d, p || 1); } };
    if (kind === 'pore') for (let j = 0; j < 22; j++) for (let i = 0; i < 22; i++) blob((i + (j % 2) * 0.5 + (hash(i, j) - 0.5) * 0.7) * N / 22, (j + (hash(j, i + 50) - 0.5) * 0.7) * N / 22, 3 + hash(i * 3, j) * 2.5, -0.4, 1.2);
    else if (kind === 'pebble') for (let i = 0; i < 1500; i++) blob(hash(i, 1) * N, hash(i, 2) * N, 4 + hash(i, 3) * 6, 0.12 + hash(i, 4) * 0.14, 1.4);
    else if (kind === 'fuzz') for (let i = 0; i < 9000; i++) blob(hash(i, 1) * N, hash(i, 2) * N, 1.6, (hash(i, 3) - 0.5) * 0.5, 1);
    else { for (let i = 0; i < 500; i++) blob(hash(i, 1) * N, hash(i, 2) * N, 8 + hash(i, 3) * 22, (hash(i, 4) - 0.5) * 0.1, 1.5); for (let i = 0; i < 1400; i++) blob(hash(i, 5) * N, hash(i, 6) * N, 1.7, -0.05, 1); }
    for (let i = 0; i < N * N; i++) { const v = clamp(H[i], 0, 1) * 255; D.data[i * 4] = D.data[i * 4 + 1] = D.data[i * 4 + 2] = v; D.data[i * 4 + 3] = 255; } g.putImageData(D, 0, 0);
    const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return (texs[kind] = t);
  }
  function netTex(kind) { // the corky web on a cantaloupe: fine, raised, tan on grey-green, crossed in all directions
    if (texs[kind]) return texs[kind]; const N = 512, cv = document.createElement('canvas'), bv = document.createElement('canvas'); cv.width = cv.height = bv.width = bv.height = N; const g = cv.getContext('2d'), b = bv.getContext('2d'); g.fillStyle = '#c9c39a'; g.fillRect(0, 0, N, N); b.fillStyle = '#505050'; b.fillRect(0, 0, N, N);
    const n = kind === 'net' ? 26 : 12, C = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) C.push([(i + 0.15 + hash(i, j + 3) * 0.7) * N / n, (j + 0.15 + hash(j + 9, i) * 0.7) * N / n]);
    // distance to the edge between two nearest cells = the web
    const G = g.getImageData(0, 0, N, N), Bd = b.getImageData(0, 0, N, N), cs = N / n;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const wx = x + 5 * Math.sin(y * 0.09) + 3 * Math.sin(y * 0.23 + x * 0.05), wy = y + 5 * Math.sin(x * 0.08) + 3 * Math.sin(x * 0.27), ci = Math.floor(wx / cs), cj = Math.floor(wy / cs); let d1 = 1e9, d2 = 1e9, id = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const ii = (ci + i + n * 2) % n, jj = (cj + j + n * 2) % n, c = C[jj * n + ii]; let dx = c[0] - wx, dy = c[1] - wy; dx -= Math.round(dx / N) * N; dy -= Math.round(dy / N) * N; const d = Math.hypot(dx, dy); if (d < d1) { d2 = d1; d1 = d; id = jj * n + ii; } else if (d < d2) d2 = d; }
      const wd = (0.13 + 0.1 * hash(id, 5)) * cs, e = 1 - ss(wd * 0.45, wd, (d2 - d1) * (0.8 + 0.5 * hash((x >> 3) + (y >> 3) * 64, 6))), k = (y * N + x) * 4, v = 0.9 + 0.1 * hash(x, y);
      G.data[k] = lerp(168, 226, e) * v; G.data[k + 1] = lerp(166, 208, e) * v; G.data[k + 2] = lerp(112, 164, e) * v; Bd.data[k] = Bd.data[k + 1] = Bd.data[k + 2] = 60 + e * 170; }
    g.putImageData(G, 0, 0); b.putImageData(Bd, 0, 0); const t = new T.CanvasTexture(cv), bt = new T.CanvasTexture(bv); for (const q of [t, bt]) { q.wrapS = q.wrapT = T.RepeatWrapping; q.anisotropy = 4; } t.encoding = T.sRGBEncoding; return (texs[kind] = { t, bt });
  }
  const DEF = { // r roughness, g studio reflection, w light soaking through soft flesh, b bump map, s bump strength
    fruit_wet: { r: 0.32, g: 1, w: 0.35, b: 'smooth', s: 0.05 }, fruit_gloss: { r: 0.26, g: 1.25, w: 0.2, b: 'smooth', s: 0.06 }, fruit_satin: { r: 0.46, g: 0.45, w: 0.25, b: 'smooth', s: 0.12 }, fruit_matte: { r: 0.75, g: 0.1, w: 0.2, b: 'fuzz', s: 0.08 },
    fruit_pore: { r: 0.36, g: 0.6, w: 0.28, b: 'pore', s: 0.22 }, fruit_pebble: { r: 0.5, g: 0.4, w: 0.1, b: 'pebble', s: 0.5 }, fruit_net: { r: 0.85, g: 0.05, w: 0.15, n: 'net', s: 0.6 }, fruit_netl: { r: 0.6, g: 0.2, w: 0.15, n: 'netl', s: 0.3 },
    fp_seed: { r: 0.4, g: 0.5, w: 0.2 }, fp_leaf: { r: 0.55, g: 0.12, w: 0.35, d: 1 }, fp_petal: { r: 0.6, g: 0.08, w: 0.75, d: 1 }, fp_wax: { r: 0.38, g: 0.35, w: 0.6, d: 1 }, fp_dust: { r: 0.9, g: 0, w: 0.4 }, fp_stalk: { r: 0.62, g: 0.1, w: 0.25 }, fp_wood: { r: 0.9, g: 0, w: 0.05, b: 'pebble', s: 0.4 },
  };
  function mat(k) {
    if (mats[k]) return mats[k]; const d = DEF[k], m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: d.r, vertexColors: true, side: d.d ? T.DoubleSide : T.FrontSide });
    if (d.n) { const t = netTex(d.n); m.map = t.t; m.bumpMap = t.bt; m.bumpScale = d.s; } else if (d.b) { m.bumpMap = noiseTex(d.b); m.bumpScale = d.s; }
    m.userData.flesh = { g: d.g, w: d.w }; m.envMapIntensity = 0.5; return (mats[k] = m);
  }

  /* ---------- parts and one individual ---------- */
  // part = [material, mesh, paint]; put draws a list of parts with one matrix
  const put = (parts, m) => { for (const q of parts) if (q) B.add(q[0], mat(q[0]), null, q[1], q[3] ? m.clone().multiply(q[3]) : m, q[2]); };
  const flat = (c, v) => { c = L(c); v = v == null ? 0.12 : v; return (t, a, n, o) => { const k = 1 - v / 2 + n * v; o[0] = c[0] * k; o[1] = c[1] * k; o[2] = c[2] * k; }; };
  const GREEN = [L([74, 118, 48]), L([112, 152, 70])], TAN = L([150, 124, 78]);
  // green tissue: paler along the middle, browning at the very tip when dry (0-1)
  const leafy = (dry, c0, c1) => { c0 = c0 ? L(c0) : GREEN[0]; c1 = c1 ? L(c1) : GREEN[1]; return (t, a, n, o) => { mx(o, c0, c1, 0.75 * Math.exp(-Math.pow((a - 0.5) * 7, 2)) + n * 0.35); if (dry > 0) mx(o, o, TAN, clamp(dry * 1.3 - (1 - t) * 1.4, 0, 0.9)); }; };
  const FR = {}, FL = {};

  /* ==================== strawberry ==================== */
  const STRAW = [ // conic, long, wedge, round, wild
    [[0, -0.12], [0.34, -0.03], [0.66, -0.12], [0.83, -0.42], [0.79, -0.82], [0.62, -1.24], [0.38, -1.62], [0.17, -1.86], [0, -1.95]],
    [[0, -0.05], [0.24, -0.02], [0.45, -0.12], [0.62, -0.42], [0.67, -0.86], [0.57, -1.36], [0.36, -1.8], [0.15, -2.08], [0, -2.17]],
    [[0, -0.16], [0.42, -0.04], [0.82, -0.12], [0.98, -0.4], [0.92, -0.78], [0.72, -1.16], [0.48, -1.46], [0.24, -1.66], [0, -1.7]],
    [[0, -0.14], [0.4, -0.04], [0.76, -0.16], [0.95, -0.52], [0.93, -0.94], [0.74, -1.32], [0.46, -1.58], [0.2, -1.7], [0, -1.73]],
    [[0, -0.06], [0.3, -0.02], [0.58, -0.16], [0.7, -0.52], [0.62, -1.0], [0.42, -1.48], [0.18, -1.84], [0.06, -1.98], [0, -2.0]]];
  function strawAt(v, sh) {
    const f = outline(STRAW[sh]), e = 0.03 + hash(v, 1) * (sh === 2 ? 0.2 : 0.08), pe = hash(v, 2) * TAU, bx = (hash(v, 3) - 0.5) * 0.3, bz = (hash(v, 4) - 0.5) * 0.3, lu = 0.12 + hash(v, 5) * 0.16, sd = v * 7.3, cr = hash(v, 6) < 0.3 ? 0.1 : 0.02;
    return (t, a, o) => { f(t); const c = Math.cos(a), s = Math.sin(a), mid = Math.sin(Math.PI * Math.min(1, t * 1.05)), k = 1 + e * Math.cos(2 * (a - pe)) * mid + (n3(c * 1.3 + sd, f.y * 1.4, s * 1.3) - 0.5) * lu * 2 * mid - cr * Math.pow(Math.max(0, Math.cos(a + pe)), 10) * mid, q = f.y * f.y * 0.25; o.x = c * f.r * k + bx * q; o.z = s * f.r * k + bz * q; o.y = f.y + (n3(c * 1.1 + sd, 3, s * 1.1) - 0.5) * 0.14 * f.r; };
  }
  FR.straw = (v, sh, seeds) => {
    const base = strawAt(v, sh), S = seeds ? spread(base, sh === 4 ? 110 : 180 + Math.floor(hash(v, 9) * 50), 0.075, 0.985, 0.55, v) : [], key = 'straw' + v + '|' + sh;
    const pts = LV < 3 && S.length ? S.map(([t, a]) => { base(t, a, O); return [O.x, O.y, O.z]; }) : null, dr = sh === 4 ? 0.105 : 0.088, dd = sh === 4 ? 0.012 : 0.042;
    const body = geo(key, () => skin((t, a, o) => {
      base(t, a, o); let d2 = 1e9; if (pts) for (const p of pts) { const x = p[0] - o.x, y = p[1] - o.y, z = p[2] - o.z, d = x * x + y * y + z * z; if (d < d2) d2 = d; }
      if (pts) { const g = Math.exp(-d2 / (dr * dr)), k = 1 - dd * g / Math.max(0.3, Math.hypot(o.x, o.z)); o.x *= k; o.z *= k; o.ao = 1 - 0.42 * g; } o.ao *= 0.6 + 0.4 * ss(0, 0.16, t); o.n = n3(o.x * 1.7 + v, o.y * 1.7, o.z * 1.7);
    }, res(64, 8), res(70, 8), 3, 3));
    const sg = pts && LV < 3 ? geo(key + 's', () => { const g0 = LV ? new T.OctahedronGeometry(1, 0) : ball(5, 4); return bake(S.map(([t, a], i) => { const q = on(base, t, a), z = (sh === 4 ? 1.2 : 1) * (0.85 + hash(i, v) * 0.3); return [g0, M4(q.P.addScaledVector(q.N, sh === 4 ? 0.004 : -0.026), q.D, q.N, 0.021 * z, 0.036 * z, 0.014 * z), n3(q.P.x * 2, q.P.y * 2, q.P.z * 2)]; })); }) : null;
    return [body, sg];
  };
  const strawCal = v => geo('strawcal' + v, () => { // five broad sepals over five narrow bractlets, flared or swept back, and the knob the stalk joins
    const l = [], n = 5 + (hash(v, 1) < 0.25 ? 1 : 0), back = hash(v, 2);
    for (let r = 0; r < 2; r++) for (let k = 0; k < n; k++) { const i = v * 40 + r * 20 + k, a = (k + r * 0.5) / n * TAU + (hash(i, 3) - 0.5) * 0.3, el = lerp(-0.2, 0.55, back) + (hash(i, 4) - 0.5) * 0.5 - r * 0.12, sz = (r ? 0.52 : 0.68) * (0.8 + hash(i, 5) * 0.4), wd = r ? 0.13 : 0.24;
      l.push([blade({ w: u => wd * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.88)), 0.75) * (1 - u * 0.25), bend: (hash(i, 6) - 0.35) * 1.5, fold: 0.25, ruf: 0.5, s: i, nu: 8, nv: 4 }), M4(V(Math.cos(a) * 0.07, 0.03 - r * 0.02, Math.sin(a) * 0.07), V(Math.cos(a), el, Math.sin(a)), UP, sz), hash(i, 7)]); }
    l.push([ball(res(10, 5), res(6, 3)), new T.Matrix4().makeScale(0.17, 0.07, 0.17).setPosition(0, 0.02, 0), 0.6]); return bake(l);
  });
  // colour from green through white and blush to red. The side in the light colours first, the shoulders last
  function strawPaint(col, rip, i, wild) {
    const c = L(col), g = ramp([[0, L([122, 156, 70])], [0.38, L([196, 206, 136])], [0.6, L([240, 226, 186])], [0.76, mix3(L([238, 150, 108]), c, 0.25)], [0.92, c], [1.25, mul(c, 0.55)]]), sun = hash(i, 71), sh = 0.1 + hash(i, 72) * 0.28;
    return (t, a, n, o) => { g(rip * 1.02 + (0.5 + 0.5 * Math.cos((a - sun) * TAU)) * 0.13 - 0.08 + (n - 0.5) * 0.24 - (1 - ss(0, sh, t)) * 0.3 * (1.35 - rip) + t * 0.05, o); };
  }
  const strawSeed = (rip, i) => { const g = L([150, 160, 70]), y = L([226, 184, 84]), r = L([172, 60, 30]); return (t, a, n, o) => { mx(o, g, y, ss(0.45, 0.85, rip)); mx(o, o, r, clamp((rip - 0.85) * 1.4, 0, 0.55) * (0.4 + n)); }; };

  const rnd = (u, from) => u <= from ? 1 : Math.sqrt(Math.max(0, 1 - Math.pow((u - from) / (1 - from), 2))); // rounds off the end of a petal
  // petal colour: base, body, and finer veins running out to the edge
  const petal = (base, body, vein, k, nv) => { const b = L(base), c = L(body), v = L(vein || body); return (t, a, n, o) => { mx(o, b, c, ss(0, 0.35, t)); mx(o, o, v, (k || 0) * (0.5 + 0.5 * Math.cos((a - 0.5) * TAU * (nv || 7))) * (1 - t * 0.5) + (n - 0.5) * 0.1); const e = 1 - 0.12 * n; o[0] *= e; o[1] *= e; o[2] *= e; }; };

  /* ==================== flowers: shared pieces ==================== */
  const petalRing = (n, r0, el, mk1, sd, jit) => { const l = []; for (let k = 0; k < n; k++) { const a = (k + (hash(sd + k, 11) - 0.5) * (jit || 0.12)) / n * TAU, d = V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)), up = V(-Math.cos(a) * Math.sin(el), Math.cos(el), -Math.sin(a) * Math.sin(el)); l.push([mk1(k), M4(V(Math.cos(a) * r0, 0, Math.sin(a) * r0), d, up, 1), hash(sd + k, 12)]); } return l; };
  // stamens: fine filaments with a grain of anther on each
  const stamens = (n, r0, r1, h, an, sd, fr) => { const f = [], t = [], g = ball(res(6, 4), res(5, 3)); for (let k = 0; k < n; k++) { const a = k * 2.39996 + hash(sd + k, 13), q = Math.sqrt((k + 0.5) / n), rr = lerp(r0, r1, q), hh = h * (0.75 + hash(sd + k, 14) * 0.4), P0 = V(Math.cos(a) * r0 * 0.7, 0, Math.sin(a) * r0 * 0.7), P1 = V(Math.cos(a) * rr, hh, Math.sin(a) * rr); if (LV < 3) f.push([cyl([P0, P0.clone().lerp(P1, 0.5).add(V(0, hh * 0.12, 0)), P1], fr || 0.012, (fr || 0.012) * 0.8, 3), null, hash(k, 15)]); t.push([g, M4(P1, V(Math.cos(a), 0.6, Math.sin(a)), UP, an, an * 1.6, an), hash(k, 16)]); } return [f.length ? bake(f) : null, bake(t)]; };
  FL.straw = v => { // 5 round, slightly overlapping white petals, a green-gold dome and a ring of stamens
    const p = geo('fstraw' + v, () => bake(petalRing(5 + (hash(v, 1) < 0.15 ? 1 : 0), 0.16, 0.12 + hash(v, 2) * 0.3, k => blade({ w: u => 0.5 * (0.2 + 0.8 * ss(-0.1, 0.55, u)) * rnd(u, 0.5), L: 0.82 + hash(v * 9 + k, 3) * 0.14, bend: (hash(v * 9 + k, 4) - 0.4) * 0.7, cup: 0.22, ruf: 0.8, s: v + k * 3, nu: 12, nv: 10 }), v * 9)));
    const c = geo('fstrawc' + v, () => { const l = [[ball(res(14, 6), res(10, 4)), new T.Matrix4().makeScale(0.21, 0.17, 0.21).setPosition(0, 0.06, 0), 0.2]]; if (LV < 2) { const g = ball(4, 3); for (let k = 0; k < 60; k++) { const q = (k + 0.5) / 60, a = k * 2.39996, r = Math.sqrt(q) * 0.2; l.push([g, at0(Math.cos(a) * r, 0.06 + Math.sqrt(Math.max(0, 1 - q * 0.9)) * 0.17, Math.sin(a) * r, 0.022), 0.9]); } } return bake(l); });
    const st = geo('fstraws' + v, () => { const q = stamens(LV > 2 ? 8 : 22, 0.2, 0.36, 0.16, 0.036, v * 31); return bake([[q[1], null, null]].concat(q[0] ? [[q[0], null, 0.1]] : [])); });
    return [['fp_petal', p, petal([186, 188, 140], [206, 206, 200], [176, 178, 168], 0.6)], ['fp_seed', c, flat([206, 200, 70], 0.4)], ['fp_dust', st, flat([238, 190, 50], 0.3)], ['fp_leaf', strawCal(v % 4), leafy(0), new T.Matrix4().makeScale(0.95, 0.6, 0.95).setPosition(0, -0.06, 0)]];
  };

  /* ==================== growing them on the plant ==================== */
  const stalkP = (c, r) => { const g = L(c || [104, 142, 66]), k = L(r || [140, 88, 62]); return (t, a, n, o) => mx(o, g, k, (r ? 0.5 : 0) * (0.5 + 0.5 * Math.cos((a - 0.2) * TAU))); };
  const stalk = (pts, r0, r1, paint, n) => B.add('fp_stalk', mat('fp_stalk'), null, tube(pts, r0, r1, n || 5), ID, paint || stalkP());
  const rotM = (x, y, z) => new T.Matrix4().makeRotationFromEuler(new T.Euler(x, y, z));
  // hang a fruit: matrix for stem end at P, axis pointing d (the way the tip points), size s, squash (sx, sz), spin
  const hang = (P, d, s, sx, sz, sy, spin) => { const m = basis(P, d.clone().negate(), Math.abs(d.x) > 0.9 ? V(0, 0, 1) : V(1, 0, 0), 1, 1); return m.multiply(new T.Matrix4().makeRotationY(spin || 0)).scale(V(s * (sx || 1), s * (sy || 1), s * (sz || 1))); };
  const DOWN = V(0, -1, 0);

  function growStraw(c) {
    const { p, S, F, R, H, FF, count, fruiting } = c, wild = /alpine|vesca/.test(S.id), potR = c.potR, NV = LV ? 6 : 14, vb = Math.floor(R(261, 0) * 9) * 20;
    // this plant's leaning: mostly conic, wedge-shaped or long berries, with odd ones among them
    const fam = wild ? 4 : /mara/.test(S.id) ? 3 : /albion/.test(S.id) ? 1 : Math.floor(R(262, 0) * 4), size0 = F.size * 0.5;
    const berry = (P, d, s, rip, i) => {
      const sh = wild ? 4 : R(263, i) < 0.6 ? fam : Math.floor(R(264, i) * 4), v = vb + Math.floor(R(265, i) * NV), [g, sg] = FR.straw(v, sh, true), m = hang(P, d, s, 0.92 + R(266, i) * 0.18, 0.92 + R(267, i) * 0.18, 0.9 + R(268, i) * 0.24, R(269, i) * TAU);
      put([['fruit_wet', g, strawPaint(F.color, rip, i + p.id, wild)], sg && ['fp_seed', sg, strawSeed(rip, i)], ['fp_leaf', strawCal((v + i) % 7), leafy(clamp(rip - 0.75, 0, 1) * R(270, i))]], m);
    };
    const bloom = (P, d, s, i) => put(FL.straw(i % (LV ? 3 : 6)), M4(P, d, Math.abs(d.y) > 0.9 ? V(1, 0, 0) : UP, s));
    const nT = clamp(Math.ceil(count / 3.2), fruiting ? 2 : 3, LV > 2 ? 5 : 9), ripe = clamp(p.ripe || 0, 0, 1); let made = 0, id = 0;
    for (let k = 0; k < nT; k++) {
      const az = k * 2.39996 + R(300, k) * 0.7, o = V(Math.cos(az), 0, Math.sin(az)), sd = V(-o.z, 0, o.x), late = k / nT * 0.35; // later trusses are younger
      const over = !p.ground && R(301, k) < 0.68, reach = (over ? potR + 1.5 + R(302, k) * 3.5 : potR * (0.5 + R(302, k) * 0.32)) * (fruiting ? 1 : 0.7), top = Math.max(3.5, H * (fruiting ? 0.34 : 0.75)) * (0.8 + R(303, k) * 0.4);
      const E = o.clone().multiplyScalar(reach).add(V(0, fruiting ? (over ? 1.2 : 2.6) : top, 0)), cv = bez(V(o.x * 0.8, 1, o.z * 0.8), o.clone().multiplyScalar(reach * 0.25).add(V(0, top * 1.1, 0)), o.clone().multiplyScalar(reach * 0.75).add(V(0, top * 1.05, 0)), E);
      stalk(cv.getPoints(LV > 2 ? 6 : 14), 0.17, 0.11, stalkP([112, 146, 74], [160, 92, 74]), 6);
      const n = fruiting ? Math.min(Math.max(1, Math.ceil((count - made) / (nT - k))), 6) : 3 + Math.floor(R(304, k) * 3), extra = fruiting ? 1 + Math.floor(R(305, k) * 3) : 0;
      for (let q = 0; q < n + extra; q++, id++) {
        // the first (king) berry is the biggest and ripest; the side stalks fork off lower down and carry younger ones, then flowers
        const u = q === 0 ? 1 : clamp(0.97 - q * 0.075 - R(306, id) * 0.05, 0.45, 1), Q0 = cv.getPoint(u), side = (q % 2 ? 1 : -1) * (q ? 1 : 0.15), young = q >= n, s = size0 * (q === 0 ? 1.14 : 1 - Math.min(0.34, q * 0.07)) * (1 + (R(260, id) - 0.5) * 1.6 * FF.spread) * (fruiting ? 0.45 + 0.55 * clamp(ripe - late * 0.5 + 0.15, 0, 1) : 1) * (young ? 0.34 + R(307, id) * 0.25 : 1);
        const rip = young ? 0.05 + R(308, id) * 0.6 * ripe : clamp(ripe * 1.12 - late * (0.5 + (1 - ripe)) - q * 0.12 + (R(308, id) - 0.5) * 0.3 * (FF.ripen || 1), 0.02, 1.25), open = !fruiting || (young && R(309, id) < 0.6);
        if (open) { const L1 = 2 + R(310, id) * 2, Tt = Q0.clone().addScaledVector(o, L1 * 0.4).addScaledVector(sd, side * L1 * 0.7).add(V(0, L1 * 0.8, 0)), dd = V(0, 1, 0).addScaledVector(o, 0.5 + R(311, id) * 0.5).addScaledVector(sd, side * 0.5).normalize(); stalk([Q0, Q0.clone().lerp(Tt, 0.5).add(V(0, 0.4, 0)), Tt], 0.075, 0.06, null, 5); if (fruiting && R(312, id) < 0.3) berry(Tt, dd.clone().negate(), size0 * 0.3, 0.02, id); else bloom(Tt, dd, (wild ? 0.75 : 1.2) * (0.85 + R(313, id) * 0.3), id + k * 3); continue; }
        const L1 = (1.6 + R(310, id) * 2.6) * (wild ? 0.7 : 1), out = Math.hypot(Q0.x, Q0.z) + L1 * 0.5 > potR + 0.6 + s * 0.9;
        let Tt = Q0.clone().addScaledVector(o, (over ? 0.9 : 0.5) * L1 * 0.6 + (over ? s * 0.5 : 0)).addScaledVector(sd, side * (L1 * 0.55 + s * 0.75)), d;
        if (over && out) { Tt.y = Q0.y - (q ? 0.1 : 0.35) * L1 - R(314, id) * 1.2; d = V((R(20, id) - 0.5) * 0.5 + o.x * 0.12, -1, (R(22, id) - 0.5) * 0.5 + o.z * 0.12).normalize(); const rr = Math.hypot(Tt.x, Tt.z), mn = potR * 1.03 + s * 0.8; if (rr < mn) { Tt.x *= mn / rr; Tt.z *= mn / rr; } } // over the rim: hangs beside the pot
        else { d = o.clone().multiplyScalar(0.8).addScaledVector(sd, side * 0.7 + (R(20, id) - 0.5)).add(V(0, -0.35, 0)).normalize(); Tt.y = Math.max(0.75 * s + 0.35, 0); const rr = Math.hypot(Tt.x, Tt.z), mxr = potR * 0.86 - s; if (!p.ground && rr > mxr) { Tt.x *= mxr / rr; Tt.z *= mxr / rr; } } // lies on the soil, on its side
        stalk(bez(Q0, Q0.clone().add(V(0, 0.6, 0)).addScaledVector(sd, side * 0.6), Tt.clone().addScaledVector(d, -L1 * 0.35).add(V(0, 0.25, 0)), Tt).getPoints(LV > 2 ? 3 : 8), 0.075, 0.085, stalkP([112, 146, 74], [150, 80, 60]), 5);
        berry(Tt, d, s, rip, id); if (!young) made++;
      }
    }
  }

  /* ---------- which plant grows what ---------- */
  const KINDS = [[/strawberry/, growStraw]];
  function has(S) { return KINDS.some(([re]) => re.test(S.id)); }
  function grow(b, lv, c) { const k = KINDS.find(([re]) => re.test(c.S.id)); if (!k) return false; B = b; LV = lv; Q = QS[lv]; k[1](c); return true; }
  return { grow, has, mat };
} };

/* Pepper pod shapes: one maths model for the pods on the plant, the pod you cut open and the drawn sections.
 * A pod is a skin wrapped round a bending spine. The genes (capsicum.js) set the type; v picks one individual, and
 * every individual grows a little wrong in its own way: lopsided lobes, pinched waists, wandering creases, kinks,
 * and now and then a real oddity (a nose, a forked tip, a pig's tail). No THREE in here, only numbers.
 * Units: pod length runs from the stem at y=0 to about y=-2, so one unit is half a pod length. */
(function () {
  const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const bell = (x, c, w) => { const t = (x - c) / w; return Math.exp(-t * t); };
  const wrap = a => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
  function hash(a, b) { let h = Math.imul((a | 0) ^ 0x9e3779b9, 2654435761) ^ Math.imul((b | 0) + 0x7f4a7c15, 2246822519); h ^= h >>> 15; h = Math.imul(h, 3266489917); h ^= h >>> 13; h = Math.imul(h, 668265263); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
  const fade = t => t * t * (3 - 2 * t);
  // smooth noise that joins up after `per` cells round the pod
  function vn(x, y, per, sd) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = fade(x - xi), fy = fade(y - yi), x0 = ((xi % per) + per) % per, x1 = (x0 + 1) % per;
    const a = hash(x0 * 7919 + sd, yi * 104729 + sd * 31), b = hash(x1 * 7919 + sd, yi * 104729 + sd * 31), c = hash(x0 * 7919 + sd, (yi + 1) * 104729 + sd * 31), d = hash(x1 * 7919 + sd, (yi + 1) * 104729 + sd * 31);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
  // separate round pimples, each its own size, some places bare
  function pimples(x, y, per, sd) {
    const xi = Math.floor(x), yi = Math.floor(y); let h = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const cx = xi + i, cy = yi + j, wx = ((cx % per) + per) % per, q = hash(wx * 37 + sd, cy * 91 + 3); if (q < 0.12) continue;
      const px = cx + 0.15 + hash(wx * 53 + sd, cy * 17 + 7) * 0.7, py = cy + 0.15 + hash(wx * 71 + sd, cy * 29 + 11) * 0.7, r = 0.5 + q * 0.42, d = ((px - x) * (px - x) + (py - y) * (py - y)) / (r * r);
      if (d < 1) h = Math.max(h, (1 - d) * (0.45 + q * 0.6));
    }
    return h;
  }
  const QUIRKS = {
    nose: { name: 'grew a nose', ok: P => P.W > 0.45 && P.RD < 0.75 && P.CR < 0.3 },
    fork: { name: 'forked, two-legged tip', ok: P => P.W > 0.2 && P.RD < 0.6 && P.CR < 0.5 },
    pigtail: { name: 'curled up like a pig\'s tail', ok: P => P.W < 0.34 },
    kink: { name: 'kinked where it met a branch', ok: P => P.W < 0.62 && P.RD < 0.5 },
    waist: { name: 'pinched waist, like a peanut', ok: P => P.RD < 0.8 && P.CR < 0.5 },
    lean: { name: 'swollen on one side only', ok: P => P.CR < 0.6 },
    stunt: { name: 'stunted and scrunched up', ok: P => P.RD < 0.8 },
  };
  const QK = Object.keys(QUIRKS);

  const memo = new Map();
  function make(P, v, curl) {
    curl = curl == null ? 1 : curl;
    const h = k => hash(v * 977 + 41, k), hs = k => h(k) * 2 - 1, sd = 11 + v * 101;
    const W = P.W, thin = 1 - clamp((W - 0.24) / 0.4, 0, 1), RD = P.RD || 0, CR = P.CR || 0, LOB = P.LOB || 0, TIP = P.TIP, NK = P.NK || 0, TW = P.TW || 0, NP = P.PL || 0;
    const ir = clamp(P.IR == null ? 0.5 : P.IR, 0, 1.2) * (1 - RD * 0.45) * (0.55 + h(2) * 0.9); // some pods on a plant come out neat, others don't
    let quirk = null;
    if (h(3) < 0.03 + (P.IR == null ? 0.5 : P.IR) * 0.2) { const ok = QK.filter(k => QUIRKS[k].ok(P)); if (ok.length) quirk = ok[Math.floor(h(4) * ok.length)]; }
    const Q = k => quirk === k, sting = TIP > 0.78 && W > 0.34 ? clamp((TIP - 0.78) / 0.2, 0, 1) : 0;
    const LEN = (1 + (Q('stunt') ? -0.38 : 0)) * (1 + hs(5) * 0.09 * (1 - RD));

    /* ---- the spine: a direction that keeps turning ---- */
    const NF = 64, F = [], az0 = h(6) * TAU, sBase = ir * (0.2 + 0.55 * thin) * hs(7), cu = (P.CU || 0) * curl * (0.6 + 1.5 * thin) * (0.45 + h(8) * 1.1) + sBase, sw = ir * (0.35 + 1.1 * thin) * hs(9);
    const ks = Q('kink') ? 0.3 + h(10) * 0.35 : 0.25 + h(10) * 0.5, ka = Q('kink') ? 0.9 + h(11) * 0.5 : h(12) < 0.4 * thin * (P.IR == null ? 0.5 : P.IR) * 1.6 ? 0.3 + h(11) * 0.45 : 0, kaz = h(13) * TAU;
    const pig = Q('pigtail') ? 4.2 + h(14) * 2.4 : 0, stA = sting * (0.35 + h(15) * 0.9), stz = h(16) * TAU, stC = sting * (0.2 + h(17) * 1.3), kw = 0.035 + W * 0.09;
    let x = 0, y = 0, z = 0, D = [0, -1, 0], U = [1, 0, 0]; const ds = 1 / NF, cap = 0.75 / Math.max(0.16, W); // never bend tighter than the pod is fat
    for (let i = 0; i <= NF; i++) {
      const s = i / NF, B = [D[1] * U[2] - D[2] * U[1], D[2] * U[0] - D[0] * U[2], D[0] * U[1] - D[1] * U[0]];
      F.push([x, y, z, D[0], D[1], D[2], U[0], U[1], U[2], B[0], B[1], B[2]]);
      const g = sstep(0.04, 0.16, s); let kx = 0, kz = 0; const turn = (amt, az) => { kx += Math.cos(az) * amt; kz += Math.sin(az) * amt; };
      turn((cu * 1.15 * (0.5 + s) + sw * Math.sin(s * 5.4 + h(18) * 6)) * g, az0);
      if (TW) turn(TW * 2.7 * g, az0 + s * 8.5);
      if (ka) turn(ka * bell(s, ks, kw) / (kw * 1.77), kaz);
      if (pig) turn(pig * sstep(0.35, 0.75, s) * 2.1, az0 + s * 2.6);
      if (sting) { turn(stA * bell(s, 0.66, 0.05) / 0.0886, stz); turn(stC * sstep(0.7, 0.85, s) * 3.2, stz + 1.1); }
      const free = s > 0.62 && (sting || TIP > 0.45) ? 3.2 : 1, m = Math.hypot(kx, kz), lim = Math.min(m, cap * 2 * free); if (m > 0) { kx *= lim / m; kz *= lim / m; }
      const nx = D[0] + (U[0] * kx + B[0] * kz) * ds, ny = D[1] + (U[1] * kx + B[1] * kz) * ds, nz = D[2] + (U[2] * kx + B[2] * kz) * ds, nl = Math.hypot(nx, ny, nz); D = [nx / nl, ny / nl, nz / nl];
      const du = U[0] * D[0] + U[1] * D[1] + U[2] * D[2]; U = [U[0] - D[0] * du, U[1] - D[1] * du, U[2] - D[2] * du]; const ul = Math.hypot(U[0], U[1], U[2]); U = U.map(c => c / ul);
      x += D[0] * ds * 2 * LEN; y += D[1] * ds * 2 * LEN; z += D[2] * ds * 2 * LEN;
    }

    /* ---- the outline ---- */
    const hot = clamp(((P.BU || 0) + NP * 0.5 - 0.3) * 4, 0, 1) * clamp((W - 0.4) * 6, 0, 1), rolls = Math.max(hot, W > 1 && LOB > 0.5 && RD < 0.6 ? 0.75 : 0), sh = 0.045 + W * lerp(0.36, 0.17, P.SH) * (1 + hot * 0.35), r0 = lerp(0.42, 0.26, clamp((W - 0.3) * 2, 0, 1)), bonnet = W > 0.95 && LOB > 0.45 && P.WR > 0.22 && TIP < 0.2 && RD < 0.3 && CR < 0.9 && !hot ? 1 : 0, tier = hot && !sting ? (0.35 + h(28) * 0.65) * clamp(1.4 - TIP, 0, 1) : 0, tierS = 0.54 + h(29) * 0.12, lantern = W > 0.55 && W <= 0.95 && NK > 0.3 && TIP < 0.5 && RD < 0.3 ? 1 : 0;
    const belly = 0.3 + h(20) * 0.14, tailAt = 0.62 + h(21) * 0.08, tailW = 0.1 + h(22) * 0.09, ws = 0.4 + h(23) * 0.25, wd = Q('waist') ? 0.34 + h(24) * 0.16 : h(24) < ir * 0.55 ? 0.1 + h(25) * 0.12 : 0, ww = 0.09 + h(26) * 0.08;
    const e0 = clamp(0.1 + W * (0.3 + h(49) * 0.14), 0.14, 0.62);
    function prof(s) {
      const rise = s < sh ? r0 + (1 - r0) * Math.pow(Math.max(0, 1 - Math.pow(1 - s / sh, 2.2)), 0.46 + (1 - P.SH) * 0.25) : 1;
      const blunt = Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, (s - 1 + e0) / e0), 2.2)), 0.52) * (1 - (0.1 + 0.12 * h(27)) * s), cone = Math.pow(Math.max(0, 1 - Math.pow(s, 1.25 + thin * 0.75)), 0.86);
      let b = TIP <= 0.5 ? lerp(blunt, cone, TIP / 0.5) : lerp(cone, Math.pow(Math.max(0, 1 - Math.pow(s, 1.15 + thin * 0.5)), 1.15), clamp((TIP - 0.5) / 0.4, 0, 1));
      if (lantern) b = lerp(b, Math.pow(Math.max(0, 1 - Math.pow(Math.abs(s - belly) / (s < belly ? belly * 1.35 : 1 - belly), 2.1)), 0.7), 0.6);
      if (bonnet) b *= lerp(1, 0.6 + 0.4 * (1 - sstep(0.42, 0.66, s)), 0.9);
      if (hot && !sting) b = lerp(b, s < 0.4 ? 1 : Math.pow(Math.max(0, 1 - Math.pow((s - 0.4) / 0.6, 2.2)), 0.56), hot * (1 - TIP * 0.35)); // round and ribbed like a little pumpkin
      if (tier) b *= 1 - 0.42 * tier * sstep(tierS - 0.07, tierS + 0.07, s) * (1 - 0.3 * bell(s, tierS + 0.17, 0.09)); // a second, narrower storey of lobes underneath
      b *= rise;
      if (sting) { // a fat round-shouldered body that pinches into a stinger
        const bu = rise * (s < 0.3 ? 1 : Math.pow(Math.max(0, 1 - Math.pow((s - 0.3) / 0.52, 2.1)), 0.6)), tl = tailW * Math.pow(Math.max(0, 1 - Math.pow(clamp((s - 0.5) / 0.5, 0, 1), 1.6)), 0.8);
        b = lerp(b, Math.max(bu * (1 - sstep(tailAt - 0.2, tailAt + 0.13, s)), 0) + tl * sstep(tailAt - 0.2, tailAt + 0.13, s), sting);
      }
      if (RD) { const sph = Math.sqrt(Math.max(0, 1 - Math.pow(2 * s - 1, 2))); b = lerp(b, Math.max(sph, s < 0.05 ? r0 * 0.8 : 0), RD); if (TIP > 0.6) b *= 1 - sstep(0.62, 0.9, s) * 0.62 * (TIP - 0.6) * 2.6; } // the beak on a teardrop
      if (NK) b *= 1 - NK * 0.3 * bell(s, 0.065, 0.03);
      if (wd) b *= 1 - wd * bell(s, ws, ww);
      return W * b;
    }

    /* ---- round the pod ---- */
    const nl = CR > 0.3 && W > 0.6 ? (CR > 1.05 ? 5 : h(30) < 0.35 ? 4 : 3) : hot ? (h(30) < 0.35 ? 3 : h(30) < 0.85 ? 4 : 5) : LOB > 0.9 && W > 1.1 ? 6 + Math.floor(h(30) * 3) : W > 0.85 ? (h(30) < 0.25 ? 3 : h(30) > 0.93 ? 5 : 4) : h(30) < 0.6 ? 3 : h(30) < 0.85 ? 4 : 2;
    const p1 = h(31) * TAU, p2 = h(32) * TAU, p3 = h(33) * TAU, fs = clamp(0.95 / Math.max(0.1, W), 1.8, 8), ell = 1 + hs(34) * 0.16 * (0.4 + ir), nseA = h(35) * TAU, nseS = 0.42 + h(36) * 0.26, nseH = 0.55 + h(37) * 0.5, fkA = h(38) * TAU, leanA = h(39) * TAU, leanK = (Q('lean') ? 0.34 : 0.13 * ir) , leanS = 0.35 + h(40) * 0.35;
    const wings = CR > 0.02 ? Array.from({ length: nl }, (_, k) => ({ a: k / nl * TAU + p1 + hs(50 + k) * 0.34, s: 0.46 + hs(60 + k) * 0.08, r: CR * (0.34 + h(70 + k) * 0.52), w: 0.3 + h(80 + k) * 0.2, d: 0.05 + h(90 + k) * 0.3 })) : [];
    const cre = Array.from({ length: 1 + Math.floor(h(41) * 2.4) }, (_, k) => ({ a: h(100 + k) * TAU, d: (0.05 + h(110 + k) * 0.13) * (0.35 + ir) * (1 - RD * 0.7), w: 0.1 + h(120 + k) * 0.1, s0: h(130 + k) * 0.35, s1: 0.55 + h(140 + k) * 0.45, m: hs(150 + k) * 0.7 }));
    const cav = W > 0.5 && NK < 0.3 && !hot ? clamp((P.SH - 0.5) * 2, 0, 1) * (0.05 + 0.16 * clamp(W - 0.4, 0, 0.8)) : hot ? 0.02 + h(47) * 0.04 : RD > 0.6 ? 0.04 : 0, dimp = TIP < 0.24 && W > 0.34 && RD < 0.6 ? (0.05 + 0.2 * clamp(W - 0.45, 0, 0.7)) * (0.5 + h(42)) : hot && !sting ? 0.02 + h(42) * h(42) * 0.16 : 0, curl0 = sting * (0.02 + h(48) * h(48) * 0.4) * W;
    const nB = P.BU > 0.02 ? Math.max(6, Math.round(TAU * Math.max(0.25, W) / 0.29)) : 0, nP = P.PL > 0.02 ? Math.max(5, Math.round(TAU * Math.max(0.25, W) * 1.35)) : 0, nW = Math.max(5, Math.round(6 + W * 5));
    const o = { k: 0, d: 0, up: 0, rip: 0 };
    function round(s, a) {
      const at = a + 0.24 * ir * Math.sin(a + p1) + 0.16 * ir * Math.sin(2 * a + p2) + (TW * 5 + ir * hs(43) * 1.1) * s, u = at / TAU;
      const ends = Math.min(1, s * 7) * (1 - sstep(0.88, 1, s)), c2 = Math.cos(nl * at + p3), val = Math.pow(1 - Math.abs(Math.cos((nl * at + p3) / 2)), 3);
      const lump = vn(u * 3, s * fs * 0.8, 3, sd) - 0.5, lum2 = vn(u * 6, s * fs * 1.9, 6, sd + 3) - 0.5;
      const pump = rolls ? 1 - Math.pow(Math.abs(Math.cos((nl * at + p3) / 2)), 0.62) : 0;
      let k = 1 - rolls * LOB * 0.62 * pump * Math.min(1, 0.35 + s * 5) * (1 - 0.85 * sstep(0.68, 1, s)) * (0.8 + lum2) + (1 - rolls * 0.8) * (LOB * (0.08 + 0.09 * clamp(W, 0, 1)) * c2 * (0.6 + s * 0.6) * (1 + lump * 1.6) - LOB * 0.24 * val * (0.45 + 0.75 * bell(s, 0.08, 0.14) + 0.6 * bell(s, 0.78, 0.14)) * (0.7 + lum2)) * (1 - 0.7 * sstep(0.85, 1, s));
      k += ir * (lerp(0.46, 0.34, clamp(W, 0, 1)) * lump + 0.2 * lum2) * Math.min(1, s * 5);
      k *= 1 + 0.5 * (ell - 1) * Math.cos(2 * (a - p2));
      if (leanK) k += leanK * Math.cos(a - leanA) * bell(s, leanS, 0.24);
      let d = 0;
      for (const c of cre) { const dd = wrap(a - c.a - c.m * s - 0.25 * Math.sin(s * 7 + c.a)); if (Math.abs(dd) < 0.5) d -= c.d * bell(dd, 0, c.w) * sstep(c.s0 - 0.08, c.s0 + 0.1, s) * (1 - sstep(c.s1 - 0.15, c.s1 + 0.1, s)); }
      if (P.WR > 0.02) { // folds: furrows that wander down the pod, buckled across
        const n1 = vn(u * nW + 0.55 * Math.sin(s * fs * 1.7 + p1), s * fs * 0.75, nW, sd + 7), n2 = vn(u * nW * 2, s * fs * 2.6, nW * 2, sd + 5), n3 = vn(u * 3, s * fs * 3.1, 3, sd + 9);
        d += P.WR * (1 - 0.55 * hot) * (0.2 * (Math.pow(Math.abs(n1 * 2 - 1), 0.75) - 0.5) + 0.075 * (n2 - 0.5) + 0.12 * (n3 - 0.5));
      }
      if (nP) { // brain folds: fat rolls with deep winding seams between
        const wx = vn(u * nP, s * 4.2, nP, sd + 51) * 1.3, n = vn(u * nP + wx, s * 4.6 + wx, nP, sd + 21), m = vn(u * nP * 2, s * 10, nP * 2, sd + 33);
        d += P.PL * (0.27 * (Math.pow(Math.min(1, Math.abs(n * 2 - 1) * 1.7), 0.6) - 0.62) + 0.06 * (m - 0.5));
      }
      let pim = 0;
      if (nB) { const pt = vn(u * 4, s * 3, 4, sd + 61); pim = pimples(u * nB, s * 7, nB, sd) * (0.55 + pt * 0.8); d += P.BU * (0.085 * (pim - 0.35) / Math.max(0.55, W + 0.25) + 0.16 * (vn(u * 5, s * 3.6, 5, sd + 41) - 0.5)); }
      d *= Math.min(1, s * 6) * (1 - sstep(sting ? 0.58 : 0.86, sting ? 0.8 : 1, s) * 0.6);
      k += d;
      let up = 0;
      for (const w of wings) { const dd = wrap(a - w.a), g = bell(dd, 0, w.w) * bell(s, w.s, 0.115); k += w.r * 1.05 * g; up -= w.d * g * W; k -= CR * 0.1 * bell(s, 0.75, 0.12) / nl; }
      if (sting) k += LOB * 0.4 * Math.pow(Math.max(0, Math.cos(nl * at / 1 + p3)), 2) * bell(s, tailAt - 0.05, 0.08) * (0.4 + h(44)); // the lumpy skirt round the stinger
      if (Q('nose')) { const g = bell(wrap(a - nseA), 0, 0.3) * bell(s, nseS, 0.075); k += nseH * g; up -= 0.32 * W * g; }
      if (cav) up += (cav + sh * (hot ? 0.5 : 0.55) * Math.min(1, cav * 9)) * bell(s, sh * 0.62, sh * 0.5) * (0.78 + 0.3 * c2 * LOB - 0.5 * rolls * LOB * pump) * Math.min(1, s * 40);
      if (dimp) { up += dimp * sstep(0.93, 1, s); up -= dimp * LOB * 0.4 * Math.max(0, c2 + 0.2) * bell(s, 0.84, 0.1); }
      if (curl0) up -= curl0 * (1 - pump * 1.4) * bell(s, tailAt - 0.1, 0.1); // lobes hang down round the root of the stinger
      let r = prof(s) * Math.max(0.12, k);
      if (Q('fork')) { const t = sstep(0.62, 0.84, s), c = Math.abs(Math.cos(a - fkA)), leg = W * 0.55 * Math.pow(c, 1.5) * Math.pow(Math.max(0, 1 - Math.pow(s, 14)), 0.5) + 0.0015; r = lerp(r, Math.max(leg, W * 0.06 * (1 - s)), t); up += t * (0.42 * (1 - c) * (0.6 + W) + 0.5 * sstep(0.93, 1, s)); }
      o.r = r; o.d = d; o.up = up; o.pim = pim; o.rip = clamp((0.42 - s) * 0.9 + lump * 1.5 + lum2 * 0.7 + 0.18, 0, 1);
      return o;
    }
    const fr = new Array(12);
    function frame(s) { const f = clamp(s, 0, 1) * NF, i = Math.min(NF - 1, Math.floor(f)), t = f - i, A = F[i], B = F[i + 1]; for (let k = 0; k < 12; k++) fr[k] = A[k] + (B[k] - A[k]) * t; return fr; }
    // a point on the skin (f = 1) or under it (f < 1, or `inn` units in); the full surface reading stays in pod.o, so callers don't work it out twice
    function at(s, a, f, inn, out) {
      const q = round(s, a), g = frame(s), r = Math.max(0, q.r * (f == null ? 1 : f) - (inn || 0)), ca = Math.cos(a) * r, sa = Math.sin(a) * r, up = q.up * (f == null ? 1 : f);
      out = out || []; out[0] = g[0] + g[6] * ca + g[9] * sa - g[3] * up; out[1] = g[1] + g[7] * ca + g[10] * sa - g[4] * up; out[2] = g[2] + g[8] * ca + g[11] * sa - g[5] * up; return out;
    }
    const pod = { o, P, v, quirk, quirkTxt: quirk ? QUIRKS[quirk].name : '', LEN, nl, prof, round, frame: s => frame(s).slice(), at, sting, thin };
    // how far down the calyx reaches, and how wide it sits
    pod.cal = { r: W * lerp(0.95, NK > 0.3 || hot ? 0.36 : 0.44, clamp((W - 0.16) / 0.4, 0, 1)) }; let cs = 0.015; while (cs < 0.03 + W * 0.3 && prof(cs) < pod.cal.r) cs += 0.005; pod.cal.s = cs; pod.cal.n = 5 + Math.floor(h(45) * 3); pod.cal.p = h(46) * TAU;
    return pod;
  }
  // the same pod asked for twice in a row (cut view, marks on the skin) is only worked out once
  function get(P, v, curl) { const k = ['W', 'SH', 'TIP', 'LOB', 'WR', 'BU', 'CR', 'RD', 'CU', 'PL', 'NK', 'TW', 'IR'].map(n => (P[n] == null ? 0.5 : P[n]).toFixed(2)).join() + v + '|' + (curl == null ? 1 : curl.toFixed(2)); let m = memo.get(k); if (!m) { m = make(P, v, curl); if (memo.size > 80) memo.clear(); memo.set(k, m); } return m; }
  window.PODS = { make, get, QUIRKS, vn, hash };
})();

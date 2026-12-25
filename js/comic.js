/* Illustrated comic pages for the story: hand-built SVG scenes and characters, panels that land one beat at a time,
   speech balloons and caption boxes. CINE.play() switches to comic mode when a beat carries `panel`.
   A beat: { panel: { bg, chars: [[who, x, expr, opts]], wide, fx, prop }, who, line, choice }  or  { same: true, who, line } to add a balloon to the last panel. */
(function () {
  const INK = '#05070a';
  let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const srand = s => { seed = s; };
  const R = (a, b) => a + rnd() * (b - a);
  let uid = 0;

  /* ---------- shared defs ---------- */
  const defs = P => `<defs>
    <pattern id="${P}ht" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="2.5" cy="2.5" r="1.05" fill="#000" opacity=".55"/></pattern>
    <pattern id="${P}htl" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="2" cy="2" r=".7" fill="#fff" opacity=".35"/></pattern>
    <pattern id="${P}rain" width="40" height="60" patternUnits="userSpaceOnUse" patternTransform="rotate(12)"><path d="M5 0v14M22 18v18M34 40v14M14 44v10" stroke="#9fd8ff" stroke-width=".8" opacity=".45"/><animateTransform attributeName="patternTransform" type="translate" from="0 0" to="0 60" dur=".45s" repeatCount="indefinite" additive="sum"/></pattern>
    <radialGradient id="${P}fhl" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></radialGradient>
    <linearGradient id="${P}tsh" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></linearGradient>
    <radialGradient id="${P}lamp" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffd9a0" stop-opacity=".55"/><stop offset="1" stop-color="#ffd9a0" stop-opacity="0"/></radialGradient>
    <filter id="${P}glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <filter id="${P}blur"><feGaussianBlur stdDeviation="6"/></filter>
    <linearGradient id="${P}vig" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".35"/><stop offset=".3" stop-color="#000" stop-opacity="0"/><stop offset=".75" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></linearGradient>
  </defs>`;
  const windows = (x, y, w, h, lit, cols) => { let s = ''; const cw = 7, ch = 9; for (let yy = y + 6; yy < y + h - 6; yy += ch) for (let xx = x + 4; xx < x + w - 6; xx += cw) { if (rnd() > lit) continue; const c = cols[Math.floor(rnd() * cols.length)]; s += `<rect x="${xx.toFixed(1)}" y="${yy.toFixed(1)}" width="3.6" height="5" fill="${c}" opacity="${R(.55, 1).toFixed(2)}"/>`; } return s; };
  const plant = (x, y, s, col, col2) => { let p = `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0v-26" stroke="#2c4a22" stroke-width="2"/>`; for (let i = 0; i < 9; i++) { const a = -150 + i * 15 + R(-6, 6), l = R(14, 24), yy = -6 - i * 2.4; p += `<path d="M0 ${yy} q${(Math.cos(a * Math.PI / 180) * l * .5).toFixed(1)} ${(Math.sin(a * Math.PI / 180) * l * .5 - 4).toFixed(1)} ${(Math.cos(a * Math.PI / 180) * l).toFixed(1)} ${(Math.sin(a * Math.PI / 180) * l).toFixed(1)} q${(-Math.cos(a * Math.PI / 180) * l * .4).toFixed(1)} 6 ${(-Math.cos(a * Math.PI / 180) * l).toFixed(1)} ${(-Math.sin(a * Math.PI / 180) * l).toFixed(1)}z" fill="${i % 2 ? col : col2}" stroke="${INK}" stroke-width=".8"/>`; } return p + '</g>'; };

  /* ---------- backgrounds (400 x 240) ---------- */
  const BG = {
    city(P, o) { srand(o.seed || 11);
      let s = `<rect width="400" height="240" fill="url(#${P}sky)"/><defs><linearGradient id="${P}sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050a18"/><stop offset=".55" stop-color="#14254a"/><stop offset=".85" stop-color="#5a2a62"/><stop offset="1" stop-color="#ff5c8a"/></linearGradient></defs>`;
      s += `<ellipse cx="300" cy="210" rx="220" ry="60" fill="#ff3d8a" opacity=".25" filter="url(#${P}blur)"/>`;
      for (let i = 0; i < 26; i++) { const w = R(16, 34), h = R(40, 120), x = i * 16 - 10 + R(-4, 4); s += `<rect x="${x.toFixed(1)}" y="${(240 - h - 30).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="#1c2a4c" opacity=".8"/>`; }
      // a needle tower on the skyline
      s += `<g fill="#0e1830" stroke="${INK}" stroke-width="1"><path d="M318 238V96h6v142z"/><path d="M321 40v58"/><ellipse cx="321" cy="96" rx="12" ry="6"/><path d="M309 96q12 14 24 0" /></g><circle cx="321" cy="40" r="1.6" fill="#ff3d5e" filter="url(#${P}glow)"/>`;
      for (let i = 0; i < 14; i++) { const w = R(30, 60), h = R(90, 190), x = i * 31 - 20 + R(-6, 6), y = 240 - h; s += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="#0a1226" stroke="${INK}" stroke-width="1.2"/>${windows(x, y, w, h, .32, ['#ffd27a', '#ffe6a8', '#7fe8ff'])}`; }
      s += `<g filter="url(#${P}glow)"><rect x="40" y="128" width="46" height="13" fill="none" stroke="#ff3d8a" stroke-width="2"/><text x="63" y="138" font-family="Chakra Petch,sans-serif" font-weight="700" font-size="9" fill="#ff8ab4" text-anchor="middle">NOODLE 24</text><rect x="236" y="150" width="10" height="44" fill="none" stroke="#3ff3ff" stroke-width="1.6"/></g>`;
      s += `<rect width="400" height="240" fill="url(#${P}rain)"/>`;
      return s;
    },
    tower(P, o) { srand(o.seed || 23);
      let s = `<rect width="400" height="240" fill="#071022"/><defs><linearGradient id="${P}gl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0d2a40"/><stop offset=".5" stop-color="#1b4d6a"/><stop offset="1" stop-color="#0a1c2e"/></linearGradient></defs>`;
      s += `<path d="M120 240L160 0h90l40 240z" fill="url(#${P}gl)" stroke="${INK}" stroke-width="2"/>`;
      for (let i = 1; i < 9; i++) { const t = i / 9; s += `<path d="M${120 + t * 170 - (t - .5) * 10} 240L${160 + t * 90} 0" stroke="#3ff3ff" stroke-width=".5" opacity=".35"/>`; }
      for (let j = 0; j < 22; j++) { const y = 240 - j * 11.5, k = j / 22, x0 = 120 + 40 * (1 - y / 240), x1 = 290 - 40 * (1 - y / 240); s += `<path d="M${x0.toFixed(1)} ${y}H${x1.toFixed(1)}" stroke="#7fe8ff" stroke-width=".4" opacity=".3"/>`; for (let q = 0; q < 6; q++) if (rnd() < .3) { const xx = x0 + (x1 - x0) * rnd(); s += `<rect x="${xx.toFixed(1)}" y="${y - 9}" width="${(R(6, 14)).toFixed(1)}" height="8" fill="#a6f6ff" opacity="${R(.3, .8).toFixed(2)}"/>`; } }
      s += `<g filter="url(#${P}glow)"><text x="205" y="44" font-family="Chakra Petch,sans-serif" font-weight="700" font-size="17" letter-spacing="4" fill="#bffcff" text-anchor="middle">${o.name || 'HALCYON'}</text><path d="M205 14c-7 3-10 9-8 16 7-1 10-7 8-16zM205 14c7 3 10 9 8 16-7-1-10-7-8-16z" fill="#3ff3ff"/></g>`;
      s += `<path d="M0 200h400v40H0z" fill="#03070e"/><path d="M0 200h400" stroke="#3ff3ff" stroke-width=".8" opacity=".4"/>`;
      s += `<rect x="150" y="204" width="110" height="36" fill="#3ff3ff" opacity=".12" filter="url(#${P}blur)"/>`; // reflection
      s += `<rect width="400" height="240" fill="url(#${P}rain)"/>`;
      return s;
    },
    lab(P, o) { srand(o.seed || 31);
      let s = `<rect width="400" height="240" fill="#0b0716"/><path d="M0 150L400 150 400 240 0 240z" fill="#120d22"/>`;
      for (let i = -8; i <= 8; i++) s += `<path d="M200 150L${200 + i * 60} 240" stroke="#3ff3ff" stroke-width=".4" opacity=".25"/>`;
      s += `<path d="M0 30h400" stroke="#2a2340" stroke-width="10"/><path d="M0 44h400" stroke="#1d1830" stroke-width="5"/>`;
      // rows of benches receding, each under a pink-white light bar
      for (let r = 0; r < 4; r++) { const k = 1 - r * .2, y = 150 - r * 14, h = 26 * k, x0 = 200 - 190 * k, x1 = 200 + 190 * k;
        s += `<rect x="${x0}" y="${y - 52 * k}" width="${x1 - x0}" height="${3 * k}" fill="#ffd6f0" filter="url(#${P}glow)"/><path d="M${x0} ${y - 50 * k}L${x0 - 20 * k} ${y}H${x1 + 20 * k}L${x1} ${y - 50 * k}z" fill="#ff7ad9" opacity="${.08 * k}"/>`;
        let pl = ''; for (let x = x0 + 12 * k; x < x1; x += 22 * k) pl += plant(x, y - 2, .55 * k, '#3f8f3a', '#5fb84a');
        s += pl + `<rect x="${x0}" y="${y}" width="${x1 - x0}" height="${h * .35}" fill="#2a2a38" stroke="${INK}" stroke-width="1"/>`; }
      s += `<rect x="0" y="0" width="34" height="240" fill="#0a1a26" opacity=".7"/><rect x="366" y="0" width="34" height="240" fill="#0a1a26" opacity=".7"/>`;
      return s;
    },
    screen(P, o) { // close-up of a lab terminal
      let s = `<rect width="400" height="240" fill="#020608"/><rect x="40" y="26" width="320" height="180" rx="6" fill="#031418" stroke="#3ff3ff" stroke-width="2" filter="url(#${P}glow)"/>`;
      for (let y = 34; y < 200; y += 4) s += `<path d="M44 ${y}h312" stroke="#3ff3ff" stroke-width=".4" opacity=".12"/>`;
      s += `<text x="60" y="64" font-family="Share Tech Mono,monospace" font-size="12" fill="#7fe8ff">HALCYON OS // ${o.head || 'NOTICE'}</text>`;
      (o.lines || []).forEach((l, i) => { s += `<text x="60" y="${96 + i * 22}" font-family="Share Tech Mono,monospace" font-size="${i ? 12 : 15}" fill="${i ? '#bffcff' : o.col || '#ff3d5e'}">${l}</text>`; });
      return s;
    },
    office(P, o) { srand(o.seed || 41);
      let s = `<rect width="400" height="240" fill="#0d0a18"/><rect x="20" y="20" width="360" height="150" fill="#16133a"/>`;
      for (let i = 0; i < 18; i++) { const w = R(16, 30), h = R(40, 120), x = 20 + i * 20; s += `<rect x="${x}" y="${170 - h}" width="${w}" height="${h}" fill="#0b0a24"/>${windows(x, 170 - h, w, h, .3, ['#c9a8ff', '#ffe6a8'])}`; }
      for (const x of [20, 110, 200, 290, 380]) s += `<path d="M${x} 20v150" stroke="#2a2550" stroke-width="5"/>`;
      s += `<rect x="20" y="20" width="360" height="150" fill="#b78bff" opacity=".06"/>`;
      s += `<path d="M0 170h400v70H0z" fill="#120e22"/><path d="M60 186h280l20 54H40z" fill="#1d1830" stroke="${INK}" stroke-width="1.5"/>`;
      s += `<g filter="url(#${P}glow)"><path d="M190 52l10 22 10-22" fill="none" stroke="#b78bff" stroke-width="3"/><text x="200" y="92" font-family="Chakra Petch,sans-serif" font-size="8" letter-spacing="3" fill="#d9c4ff" text-anchor="middle">VERDANT</text></g>`;
      return s;
    },
    room(P, o) { srand(o.seed || 51); // your flat: a grow tent glowing in the corner, rain on the window
      let s = `<rect width="400" height="240" fill="#0c0f16"/><rect x="0" y="180" width="400" height="60" fill="#14161c"/>`;
      s += `<rect x="236" y="34" width="110" height="88" fill="#0e1a30" stroke="${INK}" stroke-width="3"/><rect x="236" y="34" width="110" height="88" fill="url(#${P}rain)"/>${windows(240, 70, 100, 50, .25, ['#ffd27a'])}<path d="M291 34v88M236 78h110" stroke="${INK}" stroke-width="3"/>`;
      s += `<rect x="40" y="40" width="120" height="160" fill="#15171c" stroke="${INK}" stroke-width="2.5"/><rect x="52" y="52" width="96" height="140" fill="#e8f0f0"/><rect x="52" y="52" width="96" height="140" fill="#fffbe6" opacity=".5" filter="url(#${P}glow)"/>`;
      s += `<rect x="62" y="58" width="76" height="5" fill="#fff" filter="url(#${P}glow)"/>` + plant(80, 186, 1, '#3f8f3a', '#5fb84a') + plant(118, 186, .9, '#3a8a40', '#68c050');
      s += `<rect x="58" y="176" width="30" height="16" fill="#222" stroke="${INK}"/><rect x="104" y="176" width="28" height="16" fill="#222" stroke="${INK}"/>`;
      s += `<path d="M150 200L400 240H120z" fill="#fffbe6" opacity=".06"/>`;
      return s;
    },
    cafe(P, o) { srand(o.seed || 61);
      let s = `<rect width="400" height="240" fill="#1a0f0a"/><rect x="0" y="150" width="400" height="90" fill="#24150c"/>`;
      for (let i = 0; i < 6; i++) { const x = 30 + i * 66; s += `<path d="M${x} 0v40" stroke="#333" /><circle cx="${x}" cy="46" r="7" fill="#ffcf7a" filter="url(#${P}glow)"/><path d="M${x - 40} 150L${x} 46L${x + 40} 150z" fill="#ffcf7a" opacity=".05"/>`; }
      s += `<rect x="0" y="120" width="400" height="34" fill="#3a2414" stroke="${INK}" stroke-width="2"/><rect x="0" y="116" width="400" height="6" fill="#5a3820"/>`;
      for (let i = 0; i < 9; i++) s += `<rect x="${20 + i * 44}" y="70" width="26" height="36" fill="#2a1a10" stroke="${INK}"/>`;
      return s;
    },
    lobby(P, o) {
      let s = `<rect width="400" height="240" fill="#140f0a"/><path d="M0 160h400v80H0z" fill="#e7dccb"/><path d="M0 160h400v80H0z" fill="url(#${P}htl)" opacity=".4"/>`;
      for (let i = 0; i < 5; i++) s += `<rect x="${30 + i * 85}" y="20" width="22" height="140" fill="#3a2a18" stroke="${INK}" stroke-width="1.5"/><rect x="${30 + i * 85}" y="20" width="6" height="140" fill="#ffd27a" opacity=".3"/>`;
      s += `<g filter="url(#${P}glow)"><path d="M170 0v20M230 0v20" stroke="#ffd27a"/><ellipse cx="200" cy="34" rx="44" ry="10" fill="#ffe6a8"/><ellipse cx="200" cy="34" rx="70" ry="18" fill="#ffd27a" opacity=".3"/></g>`;
      return s;
    },
    boardroom(P, o) {
      let s = BG.office(P, o) + `<path d="M40 200h320l30 40H10z" fill="#0a0814" stroke="#b78bff" stroke-width="1" opacity=".9"/>`;
      return s;
    },
    tent(P, o) { // inside your tent, close: plants under the board
      let s = `<rect width="400" height="240" fill="#d9e2e4"/><rect width="400" height="240" fill="url(#${P}htl)" opacity=".5"/>`;
      for (let x = 0; x < 400; x += 26) s += `<path d="M${x} 0v240" stroke="#fff" stroke-width="5" opacity=".35"/>`;
      s += `<rect x="90" y="8" width="220" height="10" fill="#fff" filter="url(#${P}glow)"/><path d="M90 18L40 240H360L310 18z" fill="#fffbe6" opacity=".35"/>`;
      srand(o.seed || 71); s += plant(140, 230, 2.4, '#3f8f3a', '#5fb84a') + plant(270, 232, 2.1, '#3a8a40', '#6ac454');
      return s;
    },

    door(P, o) { srand(o.seed || 81); // your front door from inside: warm hall light, buzzer screen, rain on the glass panel
      let s = `<rect width="400" height="240" fill="#120d0a"/><rect x="0" y="196" width="400" height="44" fill="#2a1d14"/>`;
      for (let x = 0; x < 400; x += 40) s += `<path d="M${x} 196v44" stroke="#1a120c" stroke-width="2"/>`;
      s += `<rect x="0" y="0" width="400" height="196" fill="#2e2622"/><rect x="0" y="0" width="400" height="196" fill="url(#${P}htl)" opacity=".12"/>`;
      s += `<ellipse cx="200" cy="10" rx="190" ry="120" fill="url(#${P}lamp)"/><rect x="180" y="0" width="40" height="6" fill="#ffe2b0" filter="url(#${P}glow)"/>`;
      s += `<rect x="128" y="34" width="144" height="170" fill="#3a2a20" stroke="${INK}" stroke-width="2.5"/><rect x="138" y="44" width="124" height="70" fill="#0b1426" stroke="${INK}" stroke-width="2"/><rect x="138" y="44" width="124" height="70" fill="url(#${P}rain)"/>`;
      s += windows(140, 60, 120, 54, .35, ['#ffd27a', '#7fe8ff']);
      s += `<rect x="146" y="124" width="108" height="72" fill="none" stroke="#241811" stroke-width="2"/><circle cx="252" cy="140" r="4.5" fill="#d8b86a" stroke="${INK}" stroke-width="1.4"/>`;
      s += `<g filter="url(#${P}glow)"><rect x="300" y="88" width="34" height="48" rx="3" fill="#06141a" stroke="#3ff3ff" stroke-width="1.4"/><circle cx="317" cy="104" r="6" fill="none" stroke="#3ff3ff" stroke-width="1.2"/><rect x="306" y="118" width="22" height="3" fill="#38ffb0" class="blink"/></g>`;
      s += `<rect x="40" y="70" width="52" height="66" fill="#1c1410" stroke="${INK}" stroke-width="2"/><rect x="46" y="76" width="40" height="54" fill="#4a6a3a"/>` + plant(66, 128, .9, '#3f8f3a', '#6ac454');
      s += `<rect x="20" y="168" width="70" height="28" fill="#3a2a20" stroke="${INK}" stroke-width="2"/><path d="M30 168l6-12h10l6 12M58 168l4-16h10l4 16" fill="#222" stroke="${INK}" stroke-width="1.4"/>`;
      return s;
    },
    hangout(P, o) { srand(o.seed || 91); // your living room at night: sofa, coffee table where friends set their plants, the tent glowing in the corner
      let s = `<rect width="400" height="240" fill="#0e0c12"/><rect x="0" y="0" width="400" height="168" fill="#1a1620"/>`;
      s += `<rect x="150" y="18" width="150" height="96" fill="#0a1226" stroke="${INK}" stroke-width="3"/>` + windows(152, 30, 146, 84, .32, ['#ffd27a', '#ffe6a8', '#7fe8ff']) + `<rect x="150" y="18" width="150" height="96" fill="url(#${P}rain)" opacity=".6"/><path d="M225 18v96M150 66h150" stroke="${INK}" stroke-width="3"/>`;
      s += `<rect x="10" y="30" width="96" height="150" fill="#15171c" stroke="${INK}" stroke-width="2.5"/><rect x="18" y="38" width="80" height="134" fill="#e8f0e8" opacity=".9"/><rect x="18" y="38" width="80" height="134" fill="url(#${P}htl)" opacity=".4"/><rect x="26" y="42" width="64" height="5" fill="#fff" filter="url(#${P}glow)"/>` + plant(46, 168, 1.1, '#3f8f3a', '#5fb84a') + plant(74, 170, 1.0, '#3a8a40', '#6ac454');
      s += `<path d="M106 40L180 210H106z" fill="#fffbe6" opacity=".05"/>`;
      s += `<g><path d="M330 60l-14 40h34z" fill="#e8c890" stroke="${INK}" stroke-width="1.6"/><path d="M333 100v74" stroke="#222" stroke-width="2.5"/><ellipse cx="333" cy="80" rx="60" ry="50" fill="url(#${P}lamp)"/></g>`;
      s += `<rect x="0" y="168" width="400" height="72" fill="#1d1712"/><ellipse cx="200" cy="214" rx="170" ry="22" fill="#2a2018" stroke="${INK}" stroke-width="1.5"/>`;
      s += `<path d="M60 176h280l18 26H42z" fill="#4a3424" stroke="${INK}" stroke-width="2"/><path d="M42 202h316v6H42z" fill="#2e2016" stroke="${INK}" stroke-width="1.6"/><path d="M60 208v22M340 208v22" stroke="#2e2016" stroke-width="4"/>`;
      s += `<path d="M60 177h280" stroke="#ffd9a0" stroke-width="1" opacity=".35"/><rect x="250" y="168" width="22" height="9" rx="2" fill="#c84a3a" stroke="${INK}" stroke-width="1.2"/><rect x="276" y="170" width="10" height="7" fill="#d8d0c0" stroke="${INK}" stroke-width="1"/>`;
      return s;
    },
    clinic(P, o) { srand(o.seed || 95); // your front room as a small practice: shelves of jars, drying bunches, two chairs, a window full of pots
      let s = `<rect width="400" height="240" fill="#14201d"/><rect width="400" height="176" fill="#22322c"/><rect y="176" width="400" height="64" fill="#3a281a"/><path d="M0 176h400" stroke="${INK}" stroke-width="2.5"/>`;
      s += `<rect x="150" y="26" width="112" height="100" fill="#f3e3b8" stroke="${INK}" stroke-width="3"/><rect x="150" y="26" width="112" height="100" fill="url(#${P}lamp)"/><path d="M206 26v100M150 74h112" stroke="${INK}" stroke-width="3"/><rect x="142" y="126" width="128" height="8" fill="#6a4a2e" stroke="${INK}" stroke-width="2"/>`;
      s += plant(166, 126, .5, '#3f8f3a', '#6fbf5a') + plant(206, 126, .42, '#4a7f48', '#8ac07a') + plant(246, 126, .52, '#3a8a40', '#68c050');
      for (const [x, w] of [[14, 116], [282, 106]]) for (const y of [48, 90, 132]) { s += `<rect x="${x}" y="${y}" width="${w}" height="6" fill="#6a4a2e" stroke="${INK}" stroke-width="1.6"/>`; for (let i = 0; i < Math.floor(w / 15); i++) { const h = 14 + rnd() * 13, c = ['#c9a24a', '#7f9a4a', '#a8603a', '#8a6fae', '#d8c89a', '#5f8f6a'][Math.floor(rnd() * 6)]; s += `<rect x="${x + 4 + i * 15}" y="${y - h}" width="11" height="${h}" rx="2" fill="${c}" stroke="${INK}" stroke-width="1.3"/><rect x="${x + 5 + i * 15}" y="${y - h - 3}" width="9" height="4" fill="#3a2a1c"/><rect x="${x + 6 + i * 15}" y="${y - h * .62}" width="7" height="5" fill="#f4eedc"/>`; } }
      for (const x of [40, 74, 312, 348]) s += `<path d="M${x} 0v10" stroke="#8a7a5a" stroke-width="1.5"/><path d="M${x - 7} 26q7-18 14 0l-3 8h-8z" fill="${x > 200 ? '#8a6fae' : '#7f9a4a'}" stroke="${INK}" stroke-width="1.3"/>`;
      s += `<ellipse cx="200" cy="222" rx="170" ry="18" fill="#5a3a28" stroke="${INK}" stroke-width="1.5"/>`;
      return s;
    },
    rain(P) { return `<rect width="400" height="240" fill="#060a14"/><rect width="400" height="240" fill="url(#${P}rain)"/>`; },
    /* home upgrades, one set per step: spare room, rented unit, commercial floor, warehouse */
    spare(P, o) { srand(o.seed || 101); // a spare room with two glowing tents side by side
      let s = `<rect width="400" height="240" fill="#0d1016"/><rect x="0" y="182" width="400" height="58" fill="#17191f"/><path d="M0 182h400" stroke="#262a33" stroke-width="2"/>`;
      s += `<rect x="296" y="30" width="80" height="70" fill="#0e1a30" stroke="${INK}" stroke-width="3"/><rect x="296" y="30" width="80" height="70" fill="url(#${P}rain)"/>${windows(298, 56, 76, 42, .25, ['#ffd27a'])}<path d="M336 30v70" stroke="${INK}" stroke-width="3"/>`;
      for (const x of [34, 156]) { s += `<rect x="${x}" y="34" width="108" height="160" fill="#15171c" stroke="${INK}" stroke-width="2.5"/><rect x="${x + 10}" y="44" width="88" height="142" fill="#e8f0f0"/><rect x="${x + 10}" y="44" width="88" height="142" fill="#fffbe6" opacity=".45" filter="url(#${P}glow)"/><rect x="${x + 18}" y="50" width="72" height="5" fill="#fff" filter="url(#${P}glow)"/>` + plant(x + 34, 182, .95, '#3f8f3a', '#5fb84a') + plant(x + 72, 182, .85, '#3a8a40', '#68c050') + `<rect x="${x + 22}" y="172" width="26" height="14" fill="#222" stroke="${INK}"/><rect x="${x + 60}" y="172" width="26" height="14" fill="#222" stroke="${INK}"/>`; }
      s += `<path d="M90 26v-26M210 26v-26" stroke="#333" stroke-width="3"/><circle cx="90" cy="28" r="7" fill="#20242c" stroke="${INK}"/><circle cx="210" cy="28" r="7" fill="#20242c" stroke="${INK}"/><path d="M0 220L400 240H0z" fill="#fffbe6" opacity=".04"/>`;
      return s;
    },
    unit(P, o) { srand(o.seed || 111); // insulated white panel room, epoxy floor, one rolling bench
      let s = `<rect width="400" height="240" fill="#dfe6ea"/><rect width="400" height="240" fill="url(#${P}htl)" opacity=".35"/>`;
      for (let x = 0; x < 400; x += 50) s += `<path d="M${x} 0v170" stroke="#b7c2c8" stroke-width="1.5"/>`;
      s += `<path d="M0 170h400v70H0z" fill="#8fa3a8"/><path d="M0 170h400" stroke="#6e8186" stroke-width="2"/><ellipse cx="200" cy="210" rx="190" ry="18" fill="#fff" opacity=".18"/>`;
      for (const x of [70, 200, 330]) s += `<rect x="${x - 46}" y="14" width="92" height="7" fill="#fff" filter="url(#${P}glow)"/><path d="M${x - 46} 21L${x - 70} 150H${x + 70}L${x + 46} 21z" fill="#fffbe6" opacity=".22"/>`;
      let pl = ''; for (let x = 50; x < 360; x += 50) pl += plant(x, 146, 1.05, '#3f8f3a', '#5fb84a'); s += pl;
      s += `<rect x="30" y="146" width="340" height="12" fill="#c9d2d6" stroke="${INK}" stroke-width="1.5"/><path d="M44 158v20M356 158v20M200 158v20" stroke="#55646a" stroke-width="3"/>`;
      s += `<g filter="url(#${P}glow)"><rect x="362" y="70" width="28" height="40" rx="2" fill="#06141a" stroke="#38ffb0" stroke-width="1.2"/><rect x="367" y="78" width="18" height="3" fill="#38ffb0" class="blink"/></g>`;
      return s;
    },
    floor(P, o) { srand(o.seed || 121); // commercial flower room: two long benches under pink-white bars, ceiling ducts
      let s = `<rect width="400" height="240" fill="#100c18"/><path d="M0 150h400v90H0z" fill="#17121f"/>`;
      s += `<path d="M0 22h400" stroke="#3a3348" stroke-width="12"/><path d="M0 22h400" stroke="#4a4258" stroke-width="2"/>`;
      for (let i = 0; i < 8; i++) s += `<circle cx="${25 + i * 50}" cy="22" r="4" fill="#1d1828" stroke="${INK}"/>`;
      for (const [y, k] of [[118, .7], [160, 1]]) { const x0 = 200 - 190 * k, x1 = 200 + 190 * k;
        s += `<rect x="${x0}" y="${y - 70 * k}" width="${x1 - x0}" height="${4 * k}" fill="#ffd6f0" filter="url(#${P}glow)"/><path d="M${x0} ${y - 66 * k}L${x0 - 20 * k} ${y}H${x1 + 20 * k}L${x1} ${y - 66 * k}z" fill="#ff7ad9" opacity="${.07 * k}"/>`;
        let pl = ''; for (let x = x0 + 14 * k; x < x1; x += 26 * k) pl += plant(x, y - 2, .7 * k, '#3f8f3a', '#5fb84a'); s += pl + `<rect x="${x0}" y="${y}" width="${x1 - x0}" height="${10 * k}" fill="#2a2a38" stroke="${INK}" stroke-width="1"/>`; }
      s += `<g filter="url(#${P}glow)"><rect x="8" y="60" width="40" height="56" fill="#06141a" stroke="#3ff3ff" stroke-width="1.2"/><path d="M14 100l8-10 8 6 10-16" stroke="#38ffb0" fill="none" stroke-width="1.4"/><text x="28" y="72" font-family="Share Tech Mono,monospace" font-size="6" fill="#7fe8ff" text-anchor="middle">VPD 1.1</text></g>`;
      return s;
    },
    warehouse(P, o) { srand(o.seed || 131); // a huge bay: rows of light bars receding into haze, roll-up door
      let s = `<rect width="400" height="240" fill="#0a0d12"/><path d="M0 140h400v100H0z" fill="#12161c"/>`;
      for (let i = 0; i < 7; i++) s += `<path d="M${i * 66} 0L${200 + (i * 66 - 200) * .25} 120" stroke="#1d232c" stroke-width="3"/>`;
      for (let r = 0; r < 6; r++) { const k = 1 - r * .14, y = 205 - r * 17, x0 = 200 - 200 * k, x1 = 200 + 200 * k;
        for (let x = x0 + 8; x < x1; x += 42 * k) s += `<rect x="${x.toFixed(1)}" y="${(y - 60 * k).toFixed(1)}" width="${(30 * k).toFixed(1)}" height="${(2.6 * k).toFixed(1)}" fill="#fff6e8" opacity="${(.5 + .5 * k).toFixed(2)}" filter="url(#${P}glow)"/>`;
        let pl = ''; for (let x = x0 + 10 * k; x < x1; x += 18 * k) pl += plant(x, y - 1, .5 * k, '#3f8f3a', '#5fb84a'); s += pl + `<rect x="${x0}" y="${y}" width="${x1 - x0}" height="${6 * k}" fill="#262c36" stroke="${INK}" stroke-width=".8"/>`; }
      s += `<rect width="400" height="240" fill="#bfe8ff" opacity=".04"/><rect x="350" y="70" width="44" height="74" fill="#1a1f26" stroke="${INK}" stroke-width="2"/>`; for (let y = 76; y < 140; y += 6) s += `<path d="M352 ${y}h40" stroke="#2c333d" stroke-width="2"/>`;
      s += `<g filter="url(#${P}glow)"><text x="200" y="40" font-family="Chakra Petch,sans-serif" font-weight="700" font-size="11" letter-spacing="4" fill="#38ffb0" text-anchor="middle" opacity=".8">BAY 07</text></g>`;
      return s;
    },
    hall(P, o) { // council chamber: curved bench, seal, rows of seats, a lit microphone
      let s = `<rect width="400" height="240" fill="#0f1218"/><rect x="0" y="0" width="400" height="120" fill="#1a1f2a"/>`;
      for (let i = 0; i < 9; i++) s += `<rect x="${12 + i * 44}" y="10" width="26" height="100" fill="#222a38" stroke="${INK}" stroke-width="1.4"/><rect x="${12 + i * 44}" y="10" width="5" height="100" fill="#9ad1ff" opacity=".12"/>`;
      s += `<g filter="url(#${P}glow)"><circle cx="200" cy="52" r="24" fill="none" stroke="#9ad1ff" stroke-width="2"/><circle cx="200" cy="52" r="16" fill="none" stroke="#9ad1ff" stroke-width="1" stroke-dasharray="3 3"/><path d="M200 38v28M186 52h28" stroke="#9ad1ff" stroke-width="1.4"/></g>`;
      s += `<path d="M20 120q180 -30 360 0v30q-180 -26 -360 0z" fill="#3a2a1c" stroke="${INK}" stroke-width="2"/><path d="M20 120q180 -30 360 0" stroke="#ffd27a" stroke-width="1" opacity=".4"/>`;
      s += `<path d="M0 150h400v90H0z" fill="#141820"/>`; for (let r = 0; r < 3; r++) s += `<path d="M${10 + r * 6} ${190 + r * 18}h${380 - r * 12}" stroke="#262d3a" stroke-width="9"/>`;
      s += `<path d="M200 200v-40" stroke="#555" stroke-width="2"/><ellipse cx="200" cy="157" rx="4" ry="6" fill="#222" stroke="#9ad1ff" stroke-width="1"/><ellipse cx="200" cy="157" rx="40" ry="30" fill="url(#${P}lamp)"/>`;
      return s;
    },
    market(P, o) { srand(o.seed || 141); // night market: stall awnings, string lights, steam
      let s = `<rect width="400" height="240" fill="#0b0a14"/><rect x="0" y="0" width="400" height="140" fill="#14112a"/>`;
      for (let i = 0; i < 12; i++) { const w = R(24, 40), h = R(50, 110), x = i * 36 - 10; s += `<rect x="${x}" y="${140 - h}" width="${w}" height="${h}" fill="#0e0c20"/>${windows(x, 140 - h, w, h, .25, ['#ffd27a', '#ff8ab4'])}`; }
      s += `<path d="M0 40q100 30 200 10t200 20" stroke="#333" fill="none"/>`; for (let i = 0; i < 18; i++) { const x = i * 23 + 4, y = 40 + Math.sin(i * .7) * 8 + 10 * (i % 9 === 4); s += `<circle cx="${x}" cy="${y.toFixed(1)}" r="2.4" fill="${['#ffd27a', '#ff8ab4', '#7fe8ff'][i % 3]}" filter="url(#${P}glow)"/>`; }
      for (const [x, c] of [[20, '#e06a2a'], [150, '#3ff3ff'], [280, '#ff3d8a']]) s += `<path d="M${x} 110h110l-10 -22H${x + 10}z" fill="${c}" opacity=".85" stroke="${INK}" stroke-width="1.6"/><path d="M${x} 110h110" stroke="#fff" opacity=".3"/><rect x="${x + 6}" y="110" width="98" height="56" fill="#2a1a12" stroke="${INK}" stroke-width="1.6"/><rect x="${x + 6}" y="110" width="98" height="10" fill="#ffd27a" opacity=".25"/>`;
      s += `<path d="M0 166h400v74H0z" fill="#1a1410"/><ellipse cx="80" cy="96" rx="16" ry="30" fill="#fff" opacity=".05" filter="url(#${P}blur)"/>`;
      for (const x of [40, 70, 190, 220, 320, 350]) s += `<rect x="${x}" y="128" width="14" height="18" fill="#c84a3a" stroke="${INK}" stroke-width="1"/><rect x="${x + 2}" y="124" width="10" height="5" fill="#222"/>`;
      return s;
    },
  };

  /* ---------- people ---------- */
  const LOOK = {
    mara: { skin: '#7a4c33', hair: '#141010', style: 'bun', top: 'coat', c1: '#e9eef0', c2: '#1e2a30', acc: '#38ffb0', fem: 1 },
    dex: { skin: '#c9946e', hair: '#22150e', style: 'undercut', top: 'jacket', c1: '#7a1424', c2: '#16181c', acc: '#ff3d5e', stubble: 1 },
    ines: { skin: '#e8b896', hair: '#6a3a1e', style: 'long', top: 'blazer', c1: '#c79a2e', c2: '#f4efe6', acc: '#ffc23d', fem: 1 },
    verdant: { skin: '#e3bfa2', hair: '#bdb6a8', style: 'slick', top: 'suit', c1: '#1a1826', c2: '#efeef4', acc: '#b78bff', tie: '#6a4ab0' },
    you: { skin: '#b07a55', hair: '#121212', style: 'messy', top: 'hoodie', c1: '#1c2630', c2: '#0e1418', acc: '#3ff3ff' },
    jun: { skin: '#e0b48a', hair: '#0d0d0d', style: 'bangs', top: 'tee', c1: '#3c7a3a', c2: '#2a2a2a', acc: '#7dff6a', phones: 1 },
    priya: { skin: '#9a6440', hair: '#120c0a', style: 'braid', top: 'tee', c1: '#e06a2a', c2: '#2a1a14', acc: '#ff8a3d', fem: 1 },
    sam: { skin: '#d7a77f', hair: '#3a2414', style: 'curly', top: 'flannel', c1: '#2f5f9a', c2: '#1a2a40', acc: '#5cc6ff' },
    nadia: { skin: '#c08a64', hair: '#1a1210', style: 'bun', top: 'jacket', c1: '#26405a', c2: '#d8dee4', acc: '#7f9cff', fem: 1 },
    omar: { skin: '#8a5a3c', hair: '#15100c', style: 'slick', top: 'tee', c1: '#e8e2d4', c2: '#8a6a4a', acc: '#ffb86b', stubble: 1 },
    bea: { skin: '#5e3a28', hair: '#b0305a', style: 'curly', top: 'hoodie', c1: '#5a2a7a', c2: '#1a1020', acc: '#ff7ac0', fem: 1 },
    quan: { skin: '#e6c4a0', hair: '#d8d8d4', style: 'slick', top: 'blazer', c1: '#5a5f4a', c2: '#efe9d8', acc: '#c9d48a' },
    kit: { skin: '#edc9ac', hair: '#2a8a8a', style: 'messy', top: 'flannel', c1: '#b0482e', c2: '#efe4d2', acc: '#4ff0d8' },
  };
  const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, f = v => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k))); return '#' + [f(r), f(g), f(b)].map(v => v.toString(16).padStart(2, '0')).join(''); };
  function hairBack(L) {
    const h = L.hair, k = shade(h, -.3);
    return { bun: `<circle cx="100" cy="40" r="17" fill="${h}" stroke="${INK}" stroke-width="2.2"/>`, long: `<path d="M60 86c-6 50-2 92 8 112h64c10-20 14-62 8-112z" fill="${k}" stroke="${INK}" stroke-width="2.2"/>`, braid: `<path d="M128 100c14 30 10 70 4 100" stroke="${h}" stroke-width="12" fill="none" stroke-linecap="round"/><path d="M128 100c14 30 10 70 4 100" stroke="${INK}" stroke-width="1.4" fill="none" stroke-dasharray="6 5"/>`, curly: `<g fill="${h}" stroke="${INK}" stroke-width="2">${[[70, 70], [84, 56], [100, 52], [116, 56], [130, 70], [136, 88], [64, 88]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="14"/>`).join('')}</g>` }[L.style] || '';
  }
  function hairFront(L) {
    const h = L.hair, hl = shade(h, .25);
    const f = {
      bun: `<path d="M66 92c-2-32 16-44 34-44s36 12 34 44c-6-14-18-22-34-22s-28 8-34 22z" fill="${h}" stroke="${INK}" stroke-width="2.2"/><path d="M80 58c10-6 26-6 36 0" stroke="${hl}" stroke-width="2" fill="none"/>`,
      undercut: `<path d="M66 84c0-30 16-40 36-40 18 0 34 10 32 34-10-10-22-14-36-12-12 2-22 8-32 18z" fill="${h}" stroke="${INK}" stroke-width="2.2"/><path d="M66 88c0 6 1 10 2 14M134 86c0 6-1 10-2 14" stroke="${shade(h, .1)}" stroke-width="5" opacity=".6"/>`,
      long: `<path d="M64 98c-4-36 14-52 36-52s40 16 36 52c-4-18-12-30-22-34-8 10-26 16-38 16-6 4-10 10-12 18z" fill="${h}" stroke="${INK}" stroke-width="2.2"/><path d="M84 56c8-4 22-4 30 2" stroke="${hl}" stroke-width="2" fill="none"/>`,
      slick: `<path d="M66 86c0-28 16-40 36-40 20 0 34 12 32 36-8-12-24-18-40-16-12 2-22 8-28 20z" fill="${h}" stroke="${INK}" stroke-width="2.2"/><path d="M78 60c14-8 34-8 48 4M80 68c14-6 30-6 42 2" stroke="${hl}" stroke-width="1.4" fill="none"/>`,
      messy: `<path d="M64 90c-4-30 14-46 38-44 22 2 36 18 32 44l-6-12-6 8-6-12-8 8-6-12-8 10-6-10-8 10-6-8z" fill="${h}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>`,
      bangs: `<path d="M64 96c-4-34 14-50 36-50s40 16 36 50c-2-8-4-14-8-18l-6 10-4-12-8 10-4-12-8 12-4-12-8 10-4-10c-6 6-8 14-8 22z" fill="${h}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>`,
      braid: `<path d="M66 94c-2-32 16-46 34-46s36 14 34 46c-6-16-18-26-34-26s-28 10-34 26z" fill="${h}" stroke="${INK}" stroke-width="2.2"/><path d="M100 50c-4 8-4 14-2 20" stroke="${hl}" stroke-width="1.6" fill="none"/>`,
      curly: `<g fill="${h}" stroke="${INK}" stroke-width="2">${[[76, 66], [92, 60], [108, 60], [124, 66], [70, 80], [130, 80]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="11"/>`).join('')}</g>`,
    }[L.style] || '';
    return f;
  }
  function torso(L) {
    const c1 = L.c1, c2 = L.c2, d = shade(c1, -.35), s = `stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"`;
    const base = `<path d="M8 240c6-46 34-66 92-68 58 2 86 22 92 68z" fill="${c1}" ${s}/>`;
    const t = {
      coat: base + `<path d="M74 176l26 64 26-64c-8-3-17-4-26-4s-18 1-26 4z" fill="${c2}" ${s}/><path d="M74 176l18 26-10 8 18 30M126 176l-18 26 10 8-18 30" fill="none" ${s}/><rect x="132" y="206" width="22" height="8" rx="2" fill="${L.acc}" stroke="${INK}" stroke-width="1.2"/>`,
      jacket: base + `<path d="M80 174l20 30 20-30" fill="${c2}" ${s}/><path d="M80 174l-6 66M120 174l6 66" stroke="${d}" stroke-width="3"/><path d="M58 186l22-12 8 24zM142 186l-22-12-8 24z" fill="${shade(c1, -.15)}" ${s}/>`,
      blazer: base + `<path d="M78 176l22 40 22-40c-7-3-14-4-22-4s-15 1-22 4z" fill="${c2}" ${s}/><path d="M78 176l14 30-8 6 16 28M122 176l-14 30 8 6-16 28" fill="none" ${s}/>`,
      suit: base + `<path d="M80 176l20 64 20-64c-6-3-13-4-20-4s-14 1-20 4z" fill="${c2}" ${s}/><path d="M96 180l4 8 4-8-4 50-4-50z" fill="${L.tie}" stroke="${INK}" stroke-width="1.4"/><path d="M80 176l12 26-8 6 16 32M120 176l-12 26 8 6-16 32" fill="none" ${s}/>`,
      hoodie: base + `<path d="M62 182c8-14 22-20 38-20s30 6 38 20c-10 10-24 14-38 14s-28-4-38-14z" fill="${shade(c1, .08)}" ${s}/><path d="M92 196l-4 30M108 196l4 30" stroke="${L.acc}" stroke-width="2"/>`,
      tee: base + `<path d="M80 174c6 8 12 10 20 10s14-2 20-10" fill="none" ${s}/>`,
      flannel: base + `<path d="M8 240c6-46 34-66 92-68 58 2 86 22 92 68z" fill="url(#plaid)" opacity=".0"/><path d="M40 200h120M30 222h140M70 178v62M130 178v62" stroke="${shade(c1, -.4)}" stroke-width="5" opacity=".7"/><path d="M84 174l16 22 16-22" fill="${c2}" ${s}/>`,
    }[L.top] || base;
    return t + `<path d="M8 240c6-46 34-66 92-68 58 2 86 22 92 68z" fill="url(#__HT__)" opacity=".35"/><path d="M8 240c6-46 34-66 92-68 58 2 86 22 92 68z" fill="url(#__TSH__)"/><path d="M186 236c-4-30-18-50-50-60" fill="none" stroke="${L.acc}" stroke-width="2" opacity=".55"/>`;
  }
  function face(L, expr) {
    const sk = L.skin, sd = shade(sk, -.28), s = `stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"`;
    const brow = { neutral: ['M78 80q8-4 16 0', 'M106 80q8-4 16 0'], smile: ['M78 79q8-5 16-1', 'M106 78q8-4 16 1'], serious: ['M78 78q8 2 16 4', 'M106 82q8-2 16-4'], angry: ['M78 76l16 7', 'M106 83l16-7'], smirk: ['M78 80q8-4 16 0', 'M106 76q8-4 16 2'], surprised: ['M78 74q8-6 16-2', 'M106 72q8-4 16 2'], sad: ['M78 82q8-6 16-8', 'M106 74q8 2 16 8'] }[expr] || ['M78 80q8-4 16 0', 'M106 80q8-4 16 0'];
    const mouth = { neutral: '<path d="M92 124q8 2 16 0" fill="none" stroke="' + INK + '" stroke-width="2"/>', smile: '<path d="M88 121q12 10 24 0" fill="#5a1a1a" stroke="' + INK + '" stroke-width="2"/><path d="M90 122q10 4 20 0" fill="#fff"/>', serious: '<path d="M91 125h18" stroke="' + INK + '" stroke-width="2.2"/>', angry: '<path d="M90 127q10-6 20 0" fill="none" stroke="' + INK + '" stroke-width="2.4"/>', smirk: '<path d="M91 125q10 0 18-6" fill="none" stroke="' + INK + '" stroke-width="2.2"/>', surprised: '<ellipse cx="100" cy="125" rx="5" ry="6" fill="#3a0e0e" stroke="' + INK + '" stroke-width="2"/>', sad: '<path d="M91 127q9-5 18 0" fill="none" stroke="' + INK + '" stroke-width="2"/>' }[expr] || '';
    const eye = x => `<path d="M${x - 9} 95q9-8 18 0q-9 6-18 0z" fill="#f4f1ea" stroke="${INK}" stroke-width="1.6"/><circle cx="${x + (expr === 'smirk' ? 2 : 0)}" cy="94.5" r="4" fill="#2a1a10"/><circle cx="${x + 1.2}" cy="93.2" r="1.3" fill="#fff"/>${L.fem ? `<path d="M${x - 10} 94q10-10 20-1" fill="none" stroke="${INK}" stroke-width="2.6"/>` : `<path d="M${x - 9} 95q9-8 18 0" fill="none" stroke="${INK}" stroke-width="2"/>`}`;
    return `<path d="M82 136l-4 40h44l-4-40z" fill="${sd}" ${s}/>
      <ellipse cx="66" cy="98" rx="6" ry="10" fill="${sk}" ${s}/><ellipse cx="134" cy="98" rx="6" ry="10" fill="${sk}" ${s}/>
      <path id="__FACE__" d="M66 90c0-34 68-34 68 0 0 28-14 50-34 54-20-4-34-26-34-54z" fill="${sk}" ${s}/>
      <path d="M118 66c14 14 18 40 6 62-6 10-14 15-24 16 14-10 20-32 18-78z" fill="${sd}" opacity=".55"/>
      <path d="M68 92c0-22 10-34 22-38" fill="none" stroke="__ACC__" stroke-width="1.6" opacity=".9"/>
      ${L.stubble ? `<path d="M74 116c6 16 16 24 26 26 10-2 20-10 26-26-6 8-16 12-26 12s-20-4-26-12z" fill="${INK}" opacity=".18"/>` : ''}
      <path d="${brow[0]}" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/><path d="${brow[1]}" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
      <path d="M66 90c0-34 68-34 68 0 0 28-14 50-34 54-20-4-34-26-34-54z" fill="url(#__FHL__)"/>
      <g class="eyes">${eye(86)}${eye(114)}</g>
      <path d="M101 98l-4 14 6 2" fill="none" stroke="${shade(sk, -.45)}" stroke-width="1.8" stroke-linecap="round"/>
      <g class="mc">${mouth}</g><g class="mo"><path d="M91 122q9-3 18 0q-2 9-9 9t-9-9z" fill="#3a0e0e" stroke="${INK}" stroke-width="2"/><path d="M93 123q7-2 14 0" stroke="#fff" stroke-width="1.6" fill="none"/></g>${L.fem ? `<ellipse cx="80" cy="114" rx="6" ry="3" fill="#ff7a7a" opacity=".18"/><ellipse cx="120" cy="114" rx="6" ry="3" fill="#ff7a7a" opacity=".18"/>` : ''}`;
  }
  /* reactions to a blend: hair that lifts, cheeks that glow, eyes shut, colour trails and so on. Animated in css/hud.css (.rx-*). */
  function hairUp(L) { // loose strands drifting up off the head
    let s = '<g class="rx-hair">'; const k = shade(L.hair, .18);
    for (let i = 0; i < 13; i++) { const x = 66 + i * 5.7, t = (x - 100) / 34, h = 46 - Math.abs(t) * 12 + (i % 3) * 7, e = x + t * 26; s += `<path d="M${x.toFixed(1)} 70C${(x + t * 4 - 6).toFixed(1)} ${(66 - h * .4).toFixed(1)} ${(e + 8).toFixed(1)} ${(66 - h * .6).toFixed(1)} ${e.toFixed(1)} ${(60 - h).toFixed(1)}" fill="none" stroke="${INK}" stroke-width="8" stroke-linecap="round"/><path d="M${x.toFixed(1)} 70C${(x + t * 4 - 6).toFixed(1)} ${(66 - h * .4).toFixed(1)} ${(e + 8).toFixed(1)} ${(66 - h * .6).toFixed(1)} ${e.toFixed(1)} ${(60 - h).toFixed(1)}" fill="none" stroke="${i % 2 ? L.hair : k}" stroke-width="5" stroke-linecap="round"/>`; }
    return s + '</g>';
  }
  function faceFx(L, has) {
    let s = '';
    if (has('glow')) s += `<g class="rx-glow" filter="url(#__GLOW__)"><ellipse cx="80" cy="112" rx="10" ry="7" fill="#ffb347"/><ellipse cx="120" cy="112" rx="10" ry="7" fill="#ffb347"/><ellipse cx="80" cy="112" rx="5" ry="3.4" fill="#fff3c4"/><ellipse cx="120" cy="112" rx="5" ry="3.4" fill="#fff3c4"/></g>`;
    if (has('flushed')) s += '<path d="M70 104q12 14 24 6M106 110q12 8 24-6" stroke="#ff3b30" stroke-width="13" opacity=".42" fill="none" stroke-linecap="round"/><ellipse cx="100" cy="112" rx="7" ry="5" fill="#ff3b30" opacity=".5"/>';
    if (has('sleep') || has('dream')) s += [86, 114].map(x => `<path d="M${x - 11} 86h22v18h-22z" fill="${L.skin}"/><path d="M${x - 9} 95q9 8 18 0" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>`).join('');
    if (has('wide')) s += [86, 114].map(x => `<circle cx="${x}" cy="94" r="10" fill="#fbf8f0" stroke="${INK}" stroke-width="2"/><circle cx="${x}" cy="94" r="6.6" fill="#120c08"/><circle cx="${x + 2}" cy="91.6" r="2" fill="#fff"/><circle class="rx-iris" cx="${x}" cy="94" r="7.6" fill="none" stroke="#ff7ad9" stroke-width="1.6"/>`).join('');
    return s;
  }
  function airFx(L, has) {
    let s = '';
    if (has('sleep')) s += [[140, 60, 20], [156, 40, 26], [174, 16, 33]].map(([x, y, z], i) => `<text class="rx-z" style="--i:${i}" x="${x}" y="${y}" font-family="Chakra Petch,sans-serif" font-weight="700" font-size="${z}" fill="#cfe6ff" stroke="${INK}" stroke-width="3" paint-order="stroke">z</text>`).join('');
    if (has('dream')) s += `<g class="rx-drift"><circle cx="146" cy="62" r="4" fill="#e9dcff"/><circle cx="156" cy="48" r="6" fill="#e9dcff"/><path d="M150 30c-8-14 10-26 20-18 8-12 28-6 26 8 12 4 8 20-4 20h-30c-8 0-14-4-12-10z" fill="#e9dcff" stroke="${INK}" stroke-width="2"/><circle cx="168" cy="25" r="6" fill="#ffd84a"/><path d="M178 34l8-13 8 13z" fill="#7f8cff"/></g>`;
    if (has('foggy') || has('dizzy')) s += has('foggy') ? `<g class="rx-drift"><path d="M58 50c-14-20 12-36 26-24 10-18 38-14 40 4 20-4 26 22 8 26H70c-8 0-12-2-12-6z" fill="#aeb9c2" stroke="${INK}" stroke-width="2" opacity=".96"/><path d="M72 46q10-8 20 0t20 0" stroke="#7c8994" stroke-width="3" fill="none"/></g>` : `<g class="rx-orbit">${[0, 1, 2, 3].map(i => { const a = i * 1.57; return `<path transform="translate(${(100 + Math.cos(a) * 46).toFixed(1)} ${(40 + Math.sin(a) * 11).toFixed(1)})" d="M0-8l2.4 5 5.6.8-4 3.8 1 5.4-5-2.6-5 2.6 1-5.4-4-3.8 5.6-.8z" fill="#ffd84a" stroke="${INK}" stroke-width="1.4"/>`; }).join('')}</g>`;
    if (has('echo')) s += [0, 1, 2].map(i => `<path class="rx-wave" style="--i:${i}" d="M${142 + i * 13} ${106 - i * 7}q${10 + i * 4} ${16 + i * 7} 0 ${32 + i * 14}" fill="none" stroke="#5fd8ff" stroke-width="4" stroke-linecap="round"/>`).join('');
    if (has('whisper')) s += `<g class="rx-drift"><path d="M150 150c-4-26 2-40 14-52" stroke="#2f6a2c" stroke-width="4" fill="none"/><path d="M164 98c-2-18 14-28 30-26 0 16-12 28-30 26zM152 124c-14-2-20-14-18-26 12 2 20 12 18 26z" fill="#5fb84a" stroke="${INK}" stroke-width="2"/><path d="M174 90q6-2 10-8" stroke="${INK}" stroke-width="1.8" fill="none"/><path d="M150 72l-16 6 8-14z" fill="#fff" stroke="${INK}" stroke-width="1.4"/><rect x="104" y="36" width="42" height="28" rx="9" fill="#fff" stroke="${INK}" stroke-width="2"/><path d="M113 46h24M113 54h15" stroke="#5fb84a" stroke-width="3" stroke-linecap="round"/></g>`;
    if (has('good')) s += [[44, 70], [158, 54], [150, 100]].map(([x, y], i) => `<path class="rx-pop" style="--i:${i}" transform="translate(${x} ${y})" d="M0-11l2.6 8.4L11 0 2.6 2.6 0 11l-2.6-8.4L-11 0l8.4-2.6z" fill="${L.acc}"/>`).join('');
    return s;
  }
  const RXC = expr => String(expr || '').split('+').slice(1).map(k => ' x-' + k).join('');
  // a head-and-shoulders figure, 200 x 240 units, bottom centre at its anchor
  // expr can carry reactions after a plus, e.g. 'smile+float+glow' (what a blend does to someone; js/blend.js)
  function bust(who, expr, P) {
    const L = LOOK[who] || LOOK.you, id = P + 'b' + (uid++), [ex, ...rx] = String(expr || 'neutral').split('+'), has = k => rx.includes(k); expr = ex;
    let s = `${has('float') ? hairUp(L) : ''}<g class="hb">${hairBack(L)}</g><g class="tor">${torso(L)}</g><g class="hd">${face(L, expr || 'neutral')}${hairFront(L)}`;
    if (L.phones) s += `<path d="M62 92c0-44 76-44 76 0" fill="none" stroke="#222" stroke-width="6"/><rect x="56" y="88" width="12" height="20" rx="4" fill="#333" stroke="${INK}" stroke-width="1.6"/><rect x="132" y="88" width="12" height="20" rx="4" fill="#333" stroke="${INK}" stroke-width="1.6"/>`;
    s += faceFx(L, has) + '</g>' + airFx(L, has);
    return s.replace(/__HT__/g, P + 'ht').replace(/__FHL__/g, P + 'fhl').replace(/__TSH__/g, P + 'tsh').replace(/__GLOW__/g, P + 'glow').replace(/__ACC__/g, L.acc).replace('id="__FACE__"', `id="${id}"`);
  }
  // small full-length figure for wide shots: dark silhouette with a rim of colour
  function figure(who, x, y, h, P, umbrella) {
    const L = LOOK[who] || LOOK.you, k = h / 100;
    return `<g transform="translate(${x} ${y}) scale(${k})"><ellipse cx="0" cy="0" rx="16" ry="3" fill="#000" opacity=".5"/><path d="M-9 0l2-40h14l2 40h-6l-3-30-3 30z" fill="#0a0d12"/><path d="M-12-38c0-14 4-22 12-22s12 8 12 22l-2 4h-20z" fill="${shade(L.c1, -.5)}" stroke="${L.acc}" stroke-width="1.2"/><circle cx="0" cy="-70" r="9" fill="${shade(L.skin, -.5)}" stroke="${L.acc}" stroke-width="1"/>${umbrella ? `<path d="M-28-84q28-24 56 0z" fill="#0c1018" stroke="${L.acc}" stroke-width="1.4"/><path d="M0-84v26" stroke="#888" stroke-width="1.2"/>` : ''}</g>`;
  }

  /* ---------- a panel ---------- */
  // one character group; CSS transform (user units) so cine.js can slide it to a new spot
  function charG(who, x, expr, o, P, i) {
    o = o || {}; const sc = o.s || 0.86, y = 240 - 240 * sc + (o.dy || 0), fl = o.flip ? -1 : 1;
    return `<g class="ch" data-who="${who}" style="transform:translate(${(x - 100 * sc * fl).toFixed(1)}px,${y.toFixed(1)}px) scale(${(sc * fl).toFixed(3)},${sc.toFixed(3)});--bd:${(i * 1.3 + (who.length % 3) * .7).toFixed(1)}s"><g class="brt${RXC(expr)}">${bust(who, expr, P)}</g></g>`;
  }
  const charsSVG = (pan, P) => (pan.chars || []).map(([who, x, expr, o], i) => charG(who, x, expr, o, P, i)).join('');
  // props: real images (plant sprites) standing on the set, with a soft shadow
  const propsSVG = pan => (pan.props || []).map(q => `<g class="prop"><ellipse cx="${q.x}" cy="${q.y}" rx="${(q.h * .32).toFixed(1)}" ry="${(q.h * .05).toFixed(1)}" fill="#000" opacity=".45"/>${q.img ? `<image href="${q.img}" x="${(q.x - q.h * .43).toFixed(1)}" y="${(q.y - q.h).toFixed(1)}" width="${(q.h * .86).toFixed(1)}" height="${q.h}" preserveAspectRatio="xMidYMax meet"/>` : ''}</g>`).join('');
  function panelSVG(pan) {
    const P = 'p' + (uid++) + '_', bg = BG[pan.bg] || BG.rain;
    let s = `<svg viewBox="0 0 400 240" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" data-p="${P}">${defs(P)}<g class="bgl">${bg(P, pan)}`;
    (pan.figs || []).forEach(([who, x, y, h, um]) => { s += figure(who, x, y, h, P, um); });
    s += propsSVG(pan) + `</g><g class="chs">${charsSVG(pan, P)}</g>`;
    s += `<rect width="400" height="240" fill="url(#${P}vig)" pointer-events="none"/>`;
    if (pan.fx === 'rain') s += `<rect width="400" height="240" fill="url(#${P}rain)" opacity=".7"/>`;
    if (pan.fx === 'glitch') s += `<g opacity=".5" class="gl"><rect y="60" width="400" height="5" fill="#3ff3ff"/><rect y="150" width="400" height="3" fill="#ff3d5e"/></g>`;
    return s + '</svg>';
  }
  // a head crop for the subtitle portrait
  function headSVG(who, expr) { if (!LOOK[who]) return ''; const P = 'f' + (uid++) + '_'; return `<svg viewBox="46 28 108 118" class="pt pf" xmlns="http://www.w3.org/2000/svg">${defs(P)}<g class="ch spk"><g class="brt${RXC(expr)}">${bust(who, expr || 'neutral', P)}</g></g></svg>`; }
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // speech balloon placed near the speaker's head inside the panel (positions in %)
  function balloon(pan, who, line, CAST) {
    const ch = (pan.chars || []).find(c => c[0] === who), x = ch ? ch[1] / 4 : 50, left = x > 55;
    const c = (CAST[who] || {}).col || '#3ff3ff';
    return `<div class="kb ${left ? 'l' : 'r'}" style="--kx:${x}%;--kc:${c}"><b>${esc((CAST[who] || {}).name || '')}</b>${esc(line)}</div>`;
  }
  window.COMIC = { panelSVG, charG, charsSVG, face: headSVG, balloon, LOOK, BG };
})();

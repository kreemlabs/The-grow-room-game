/* Sound: everything is synthesised live with WebAudio, apart from the title screen's theme song.
 * Ambience follows what is on screen: the inline fan's rush scales with its speed, the clip fan whirs,
 * the garden has wind, birds by day, crickets at night, rain and thunder; the kitchen hums.
 * Actions make their own sounds (snips, bends, ties, watering, spraying, planting, buying).
 * A very quiet generative ambient score plays underneath. Audio starts on the first tap (browser rule). */
(function () {
  let ac = null, master, fxBus, ambBus, musBus, revIn, noise = null, started = false;
  const opt = { fx: true, amb: true, mus: true, vol: 0.7, musVol: 1 };
  const st = { place: 'grow', fan: 0.5, air: 0, wind: 0, rain: 0, storm: false, day: true, outdoor: false, batches: 0 };
  const L = {}; // ambient layers
  const rnd = (a, b) => a + Math.random() * (b - a);

  function impulse(sec, decay) {
    const n = ac.sampleRate * sec, b = ac.createBuffer(2, n, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); }
    return b;
  }
  function pinkNoise(sec) {
    const n = ac.sampleRate * sec, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898; d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926; }
    return b;
  }
  const gainN = (to, v) => { const g = ac.createGain(); g.gain.value = v; g.connect(to); return g; };
  const filt = (type, f, q) => { const x = ac.createBiquadFilter(); x.type = type; x.frequency.value = f; if (q != null) x.Q.value = q; return x; };
  function loopNoise(chain, offset) { const s = ac.createBufferSource(); s.buffer = noise; s.loop = true; s.connect(chain); s.start(0, offset || Math.random() * 3); return s; }

  function start() {
    if (started) { if (ac && ac.state === 'suspended') ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    started = true; ac = new AC();
    master = gainN(ac.destination, opt.vol);
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3; comp.connect(master);
    revIn = ac.createConvolver(); revIn.buffer = impulse(3.4, 2.6); const rg = gainN(comp, 0.45); revIn.connect(rg);
    fxBus = gainN(comp, opt.fx ? 1 : 0); ambBus = gainN(comp, opt.amb ? 1 : 0); musBus = gainN(comp, opt.mus ? 0.9 * opt.musVol : 0);
    noise = pinkNoise(4);
    // inline exhaust fan: a broadband rush plus a faint motor tone
    L.fanF = filt('lowpass', 700, 0.4); L.fanG = gainN(ambBus, 0); L.fanF.connect(L.fanG); loopNoise(L.fanF);
    L.motor = ac.createOscillator(); L.motor.type = 'sine'; L.motor.frequency.value = 95; L.motorG = gainN(ambBus, 0); L.motor.connect(L.motorG); L.motor.start();
    // clip fan: a softer whir that rises and falls as it oscillates
    L.clipF = filt('bandpass', 900, 0.7); L.clipG = gainN(ambBus, 0); L.clipF.connect(L.clipG); loopNoise(L.clipF, 1.3);
    L.clipLfo = ac.createOscillator(); L.clipLfo.frequency.value = 0.12; L.clipLfoG = ac.createGain(); L.clipLfoG.gain.value = 0; L.clipLfo.connect(L.clipLfoG); L.clipLfoG.connect(L.clipG.gain); L.clipLfo.start();
    // outdoor wind: low rumble with slow gusts
    L.windF = filt('lowpass', 420, 0.6); L.windG = gainN(ambBus, 0); L.windF.connect(L.windG); loopNoise(L.windF, 2.1);
    L.gust = ac.createOscillator(); L.gust.frequency.value = 0.07; L.gustG = ac.createGain(); L.gustG.gain.value = 0; L.gust.connect(L.gustG); L.gustG.connect(L.windF.frequency); L.gust.start();
    // rain: a bright hiss
    L.rainF = filt('bandpass', 3200, 0.35); L.rainG = gainN(ambBus, 0); L.rainF.connect(L.rainG); loopNoise(L.rainF, 0.7);
    // kitchen: a fridge-like hum
    L.hum = ac.createOscillator(); L.hum.type = 'triangle'; L.hum.frequency.value = 60; L.humF = filt('lowpass', 180); L.humG = gainN(ambBus, 0); L.hum.connect(L.humF); L.humF.connect(L.humG); L.hum.start();
    setInterval(tickAmbient, 400);
    setInterval(tickMusic, 500);
    apply();
  }
  const ramp = (p, v, t) => { if (!ac) return; p.cancelScheduledValues(ac.currentTime); p.setTargetAtTime(v, ac.currentTime, t || 0.6); };
  function apply() {
    if (!ac) return;
    const g = st.place === 'grow' && !st.outdoor, out = st.outdoor && st.place !== 'lab', lab = st.place === 'lab';
    ramp(L.fanG.gain, g ? 0.05 + st.fan * 0.22 : lab ? 0 : 0); ramp(L.fanF.frequency, 380 + st.fan * 1300);
    ramp(L.motorG.gain, g ? 0.004 + st.fan * 0.01 : 0); ramp(L.motor.frequency, 70 + st.fan * 70);
    ramp(L.clipG.gain, g && st.air ? 0.045 : 0); ramp(L.clipLfoG.gain, g && st.air ? 0.025 : 0);
    ramp(L.windG.gain, out ? 0.015 + Math.min(0.12, st.wind * 0.012) : 0); ramp(L.gustG.gain, out ? 120 + st.wind * 30 : 0);
    ramp(L.rainG.gain, out ? Math.min(0.3, st.rain * 0.025 + (st.rain > 0 ? 0.05 : 0)) : 0);
    ramp(L.humG.gain, lab ? 0.035 : 0);
  }
  /* ---------- little scheduled sounds: birds, crickets, thunder, bubbling ---------- */
  let nextBird = 0, nextCricket = 0, nextThunder = 0, nextBubble = 0;
  function tickAmbient() {
    if (!ac || !opt.amb || ac.state !== 'running') return;
    const t = ac.currentTime, out = st.outdoor && st.place !== 'lab';
    if (out && st.day && st.rain < 2 && t > nextBird) { nextBird = t + rnd(1.5, 7); bird(); }
    if (out && !st.day && t > nextCricket) { nextCricket = t + rnd(0.6, 2.2); cricket(); }
    if (out && st.storm && t > nextThunder) { nextThunder = t + rnd(8, 25); thunder(); }
    if (st.place === 'lab' && st.batches && t > nextBubble) { nextBubble = t + rnd(0.3, 1.5); blip(rnd(300, 900), 0.012, 0.06, ambBus); }
  }
  function bird() {
    const t0 = ac.currentTime, kind = Math.floor(Math.random() * 3), n = kind === 0 ? 3 + Math.floor(Math.random() * 4) : kind === 1 ? 2 : 6, base = rnd(2400, 4200);
    for (let i = 0; i < n; i++) {
      const o = ac.createOscillator(), g = ac.createGain(), s = t0 + i * (kind === 2 ? 0.07 : 0.16), d = kind === 2 ? 0.05 : 0.11;
      o.type = 'sine'; o.frequency.setValueAtTime(base * (kind === 1 ? 1.3 : 1), s); o.frequency.exponentialRampToValueAtTime(base * (kind === 1 ? 0.75 : 1.25 + Math.random() * 0.3), s + d);
      g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(0.018, s + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, s + d);
      const pan = ac.createStereoPanner ? ac.createStereoPanner() : null; o.connect(g); if (pan) { pan.pan.value = rnd(-0.8, 0.8); g.connect(pan); pan.connect(ambBus); pan.connect(revIn); } else g.connect(ambBus);
      o.start(s); o.stop(s + d + 0.05);
    }
  }
  function cricket() {
    const t0 = ac.currentTime, f = rnd(4200, 4800);
    for (let i = 0; i < 3; i++) { const s = t0 + i * 0.05; const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(0.006, s + 0.008); g.gain.linearRampToValueAtTime(0, s + 0.03); o.connect(g); g.connect(ambBus); o.start(s); o.stop(s + 0.04); }
  }
  function thunder() {
    const s = ac.currentTime, src = ac.createBufferSource(); src.buffer = noise; const f = filt('lowpass', 160, 0.7), g = ac.createGain();
    g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(0.35, s + 0.25); g.gain.exponentialRampToValueAtTime(0.001, s + 4.5);
    src.connect(f); f.connect(g); g.connect(ambBus); g.connect(revIn); src.start(s, Math.random() * 2); src.stop(s + 5);
  }
  function blip(freq, vol, dur, bus) { const s = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(freq, s); o.frequency.exponentialRampToValueAtTime(freq * 1.6, s + dur); g.gain.setValueAtTime(vol, s); g.gain.exponentialRampToValueAtTime(0.0001, s + dur); o.connect(g); g.connect(bus || fxBus); o.start(s); o.stop(s + dur + 0.02); }
  function burst(at, dur, type, f, q, vol, bus, toRev) {
    const s = ac.createBufferSource(); s.buffer = noise; const fl = filt(type, f, q), g = ac.createGain();
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + Math.min(0.004, dur / 4)); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.connect(fl); fl.connect(g); g.connect(bus || fxBus); if (toRev) g.connect(revIn); s.start(at, Math.random() * 3); s.stop(at + dur + 0.05);
  }
  function ping(at, f, vol, dur) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0001, at + dur); o.connect(g); g.connect(fxBus); o.start(at); o.stop(at + dur + 0.02); }

  /* ---------- actions ---------- */
  function snip(at) { // two blades meeting: a sharp click, a bright metallic tick and a tiny swish
    burst(at, 0.018, 'highpass', 3500, 0.7, 0.5); ping(at + 0.002, rnd(3800, 4600), 0.05, 0.07);
    burst(at - 0.04, 0.05, 'bandpass', 6000, 1.5, 0.06);
  }
  function rustle(at, len, vol) { for (let i = 0; i < 6; i++) burst(at + i * len / 6 + rnd(0, 0.03), rnd(0.05, 0.12), 'bandpass', rnd(1800, 4200), 1.1, (vol || 0.06) * rnd(0.6, 1)); }
  const SOUNDS = {
    snip: () => { const t = ac.currentTime; snip(t); },
    top: () => { const t = ac.currentTime; rustle(t, 0.2, 0.05); snip(t + 0.22); },
    prune: () => { const t = ac.currentTime; for (let i = 0; i < 4; i++) { snip(t + i * rnd(0.26, 0.36)); rustle(t + i * 0.3 + 0.05, 0.12, 0.04); } },
    defoliate: () => { const t = ac.currentTime; for (let i = 0; i < 7; i++) { snip(t + i * rnd(0.18, 0.26)); if (i % 2) rustle(t + i * 0.22, 0.15, 0.05); } },
    bend: () => { const t = ac.currentTime; rustle(t, 0.15, 0.04); for (let i = 0; i < 5; i++) burst(t + 0.18 + i * rnd(0.012, 0.03), 0.02, 'lowpass', 1600, 0.8, 0.35); },
    tie: () => { const t = ac.currentTime; rustle(t, 0.5, 0.05); burst(t + 0.5, 0.15, 'bandpass', 900, 3, 0.05); },
    net: () => { const t = ac.currentTime; rustle(t, 0.9, 0.06); },
    water: () => { // pouring into the pot: a gurgling stream that tails off, then soaking bubbles
      const t = ac.currentTime, src = ac.createBufferSource(); src.buffer = noise; src.loop = true;
      const f = filt('bandpass', 700, 0.9), g = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
      lfo.frequency.value = 7; lg.gain.value = 260; lfo.connect(lg); lg.connect(f.frequency);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.22, t + 0.25); g.gain.setValueAtTime(0.22, t + 1.4); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
      src.connect(f); f.connect(g); g.connect(fxBus); g.connect(revIn); src.start(t); src.stop(t + 2.5); lfo.start(t); lfo.stop(t + 2.5);
      for (let i = 0; i < 9; i++) setTimeout(() => ac && blip(rnd(350, 900), 0.02, 0.05), 900 + i * rnd(90, 220));
    },
    spray: () => { const t = ac.currentTime; for (let i = 0; i < 4; i++) { burst(t + i * 0.32, 0.22, 'highpass', 4000, 0.5, 0.3); burst(t + i * 0.32 - 0.05, 0.04, 'lowpass', 600, 1, 0.15); } },
    plant: () => { const t = ac.currentTime; burst(t, 0.18, 'lowpass', 350, 0.8, 0.35); ping(t, 95, 0.12, 0.18); rustle(t + 0.15, 0.3, 0.03); burst(t + 0.45, 0.14, 'lowpass', 300, 0.8, 0.25); },
    harvest: () => { const t = ac.currentTime; for (let i = 0; i < 3; i++) snip(t + i * 0.3); rustle(t + 0.9, 0.5, 0.07); ping(t + 1.5, 1318.5, 0.05, 1.2); ping(t + 1.62, 1975.5, 0.04, 1.4); },
    buy: () => { const t = ac.currentTime; ping(t, 1318.5, 0.06, 0.9); ping(t + 0.09, 1975.5, 0.05, 1.1); },
    tick: () => { const t = ac.currentTime; burst(t, 0.012, 'bandpass', 2400, 2, 0.05); },
    open: () => { const t = ac.currentTime; burst(t, 0.35, 'bandpass', 1200, 0.6, 0.04); },
    light: () => { const t = ac.currentTime; burst(t, 0.03, 'lowpass', 1200, 1, 0.25); ping(t + 0.02, 120, 0.05, 0.3); },
  };
  /* ---------- v1.52 story sound: scene ambience, a quiet voice per character, and cues ---------- */
  Object.assign(SOUNDS, {
    step: () => { const t = ac.currentTime; burst(t, 0.05, 'lowpass', rnd(260, 380), 0.8, 0.2); },
    alarm: () => { const t = ac.currentTime; for (let i = 0; i < 3; i++) { ping(t + i * 0.22, 740, 0.05, 0.2); ping(t + 0.11 + i * 0.22, 554, 0.05, 0.2); } },
    knock: () => { const t = ac.currentTime; [0, 0.2, 0.4, 1.1, 1.26, 1.42].forEach((d, i) => { burst(t + d, 0.07, 'lowpass', 420, 1.2, i < 3 ? 0.3 : 0.7); ping(t + d, 130, i < 3 ? 0.05 : 0.11, 0.09); }); },
    thunder: () => thunder(),
    drop: () => { blip(rnd(420, 760), 0.045, 0.07); },
    clue: () => { const t = ac.currentTime; [659.3, 784, 987.8, 1480].forEach((f, i) => ping(t + i * 0.13, f, 0.05, 1.3)); },
    phone: () => { const t = ac.currentTime; ping(t, 1174.7, 0.05, 0.25); ping(t + 0.12, 1568, 0.05, 0.5); },
  });
  const VOICE = { mara: 172, dex: 108, ines: 205, verdant: 92, you: 140, jun: 236, priya: 246, sam: 158, lim: 190, sys: 520 };
  function voice(who) { // one soft syllable, pitched for the speaker
    if (!ac || !opt.fx || ac.state !== 'running') return; const base = (VOICE[who] || 160) * rnd(0.92, 1.12), s = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(), f = filt('bandpass', who === 'sys' ? 1800 : rnd(520, 1150), 2.2);
    o.type = who === 'sys' ? 'square' : 'sawtooth'; o.frequency.setValueAtTime(base, s); o.frequency.linearRampToValueAtTime(base * rnd(0.9, 1.08), s + 0.07); g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(who === 'sys' ? 0.006 : 0.028, s + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.085); o.connect(f); f.connect(g); g.connect(fxBus); o.start(s); o.stop(s + 0.1);
  }
  let sceneOn = null, sceneN = null;
  function scene(k) { // rain, crowd or a quiet room under a cut scene; null hands the ambience back to the game
    if (!ac || k === sceneOn) return; sceneOn = k; const t = ac.currentTime;
    if (sceneN) { const q = sceneN; q.g.gain.cancelScheduledValues(t); q.g.gain.setTargetAtTime(0, t, 0.35); q.s.stop(t + 2); sceneN = null; }
    if (!k) return; const f = k === 'rain' ? filt('bandpass', 2600, 0.35) : k === 'crowd' ? filt('bandpass', 480, 0.8) : filt('lowpass', 220, 0.5), g = gainN(ambBus, 0), s = loopNoise(f); f.connect(g); g.gain.setTargetAtTime(k === 'rain' ? 0.11 : k === 'crowd' ? 0.07 : 0.04, t, 0.6); sceneN = { s, g: g };
  }
  function play(kind) { if (!started) start(); if (!ac || !opt.fx || ac.state !== 'running') return; const f = SOUNDS[kind]; if (f) try { f(); } catch (e) { } }

  /* ---------- music: slow, quiet ambient chords with the odd plucked note ---------- */
  const CHORDS = [[48, 55, 64, 71, 74], [45, 52, 60, 67, 71], [41, 48, 57, 64, 67], [43, 50, 59, 62, 69], [40, 47, 55, 62, 66], [41, 48, 55, 64, 69]];
  const PENTA = [72, 74, 76, 79, 81, 84, 86, 88];
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  let nextChord = 0, ci = 0, nextPluck = 0;
  // v1.52: the story sets a mood; the score moves to its chords and pace, then back to the usual calm
  const MOODS = {
    hope: { ch: [[48, 55, 64, 67, 72], [43, 50, 59, 62, 67], [45, 52, 60, 64, 69], [41, 48, 57, 60, 65]], pl: [72, 74, 76, 79, 84], ev: [0.9, 2.2] },
    sad: { ch: [[45, 52, 60, 64], [41, 48, 57, 60], [38, 45, 53, 57], [40, 47, 55, 59]], pl: [69, 72, 76, 77], ev: [2.2, 5] },
    mystery: { ch: [[40, 47, 55, 61, 66], [38, 45, 53, 59, 64], [41, 47, 56, 62]], pl: [73, 76, 78, 82], ev: [1.4, 3.4] },
    tense: { ch: [[36, 43, 51, 54], [35, 42, 50, 53], [38, 44, 51, 56]], pl: [63, 66, 68], ev: [2, 4], pulse: 1 },
  };
  let moodNow = null, nextPulse = 0;
  function mood(m) { m = MOODS[m] ? m : null; if (m === moodNow) return; moodNow = m; ci = 0; if (ac) { nextChord = Math.min(nextChord, ac.currentTime + 0.6); nextPluck = ac.currentTime + 0.8; nextPulse = 0; } }
  function pad(notes, at, len) {
    const f = filt('lowpass', 900, 0.5), g = ac.createGain(); f.connect(g); g.connect(musBus); g.connect(revIn);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.028, at + 3.5); g.gain.setValueAtTime(0.028, at + len - 3); g.gain.linearRampToValueAtTime(0, at + len + 2);
    for (const n of notes) for (const det of [-6, 5]) { const o = ac.createOscillator(); o.type = det < 0 ? 'triangle' : 'sine'; o.frequency.value = mtof(n); o.detune.value = det; const og = ac.createGain(); og.gain.value = n < 50 ? 0.5 : 0.32; o.connect(og); og.connect(f); o.start(at); o.stop(at + len + 2.2); }
  }
  function pluck(at, m) { const o = ac.createOscillator(), g = ac.createGain(), f = filt('lowpass', 2600, 0.3); o.type = 'triangle'; o.frequency.value = mtof(m); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.022, at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, at + 3); o.connect(f); f.connect(g); g.connect(musBus); g.connect(revIn); o.start(at); o.stop(at + 3.1); }
  function tickMusic() {
    if (!ac || !opt.mus || ac.state !== 'running' || thPlaying()) return; // never over the theme song
    const t = ac.currentTime;
    if (moodNow) { const M = MOODS[moodNow];
      if (t > nextChord - 0.5) { pad(M.ch[ci++ % M.ch.length], Math.max(t, nextChord), 8); nextChord = Math.max(t, nextChord) + 6.5; }
      if (t > nextPluck) { nextPluck = t + rnd(M.ev[0], M.ev[1]); pluck(t + 0.05, M.pl[Math.floor(Math.random() * M.pl.length)]); }
      if (M.pulse) for (nextPulse = Math.max(nextPulse, t); nextPulse < t + 0.6; nextPulse += 0.9) for (const d of [0, 0.2]) { const o = ac.createOscillator(), g = ac.createGain(), s = nextPulse + d; o.frequency.setValueAtTime(74, s); o.frequency.exponentialRampToValueAtTime(42, s + 0.13); g.gain.setValueAtTime(d ? 0.05 : 0.085, s); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.17); o.connect(g); g.connect(musBus); o.start(s); o.stop(s + 0.2); }
      return; }
    if (t > nextChord - 0.5) { const len = 10; pad(CHORDS[ci % CHORDS.length], Math.max(t, nextChord), len); ci += Math.random() < 0.7 ? 1 : 2; nextChord = Math.max(t, nextChord) + len - 1.5; }
    if (t > nextPluck) { nextPluck = t + rnd(2.5, 7); const ch = CHORDS[(ci - 1 + CHORDS.length) % CHORDS.length]; const pool = PENTA.filter(m => ch.some(c => (m - c) % 12 === 0) || Math.random() < 0.35); pluck(t + 0.05, pool[Math.floor(Math.random() * pool.length)] || 76); if (Math.random() < 0.3) pluck(t + rnd(0.3, 0.6), PENTA[Math.floor(Math.random() * PENTA.length)]); }
  }

  /* ---------- the theme song: title screen, then quietly on into the game for half a minute while it fades away ----------
   * Streamed (not in the offline cache). A plain <audio> element, so it also works from a folder. If the file is missing or offline,
   * the usual quiet score plays instead; that score waits until the song has gone. */
  const THEME = 'audio/theme-v171.mp3', OUT_S = 30, OUT_LVL = 0.4;
  let th = null, thOn = false, thBad = false, thTimer = 0, thLvl = 0, thOut = 0, thAt = 0, thLast = 0, thBy = 0; // thOut: seconds of the fade left
  const thPlaying = () => !!th && !th.paused && !thBad;
  const thVol = () => Math.min(1, opt.vol * opt.musVol * 0.8);
  // starting a new game or another slot reloads the page: pick the song up where it was
  try { const c = JSON.parse(sessionStorage.getItem('growroom.theme') || 'null'); sessionStorage.removeItem('growroom.theme'); if (c && sessionStorage.getItem('growroom.enter')) { thOut = c.left; thAt = c.t; thBy = Date.now() + 60000; } } catch (e) { }
  addEventListener('pagehide', () => { try { if (thPlaying() && sessionStorage.getItem('growroom.enter')) sessionStorage.setItem('growroom.theme', JSON.stringify({ t: th.currentTime, left: thOn ? OUT_S : thOut })); } catch (e) { } });
  function themeKick() { // browsers only allow this after a tap, so it is tried again on each one until it plays
    if (thBy && Date.now() > thBy && !thPlaying()) { thOut = 0; thBy = 0; }
    if (!(thOn || thOut > 0) || !opt.mus || thBad || document.hidden) return;
    if (!th) { th = new Audio(); th.preload = 'none'; th.loop = true; th.onerror = () => { thBad = true; }; if (thAt) th.addEventListener('loadedmetadata', () => { th.currentTime = thAt; }, { once: true }); th.src = THEME; }
    if (!th.paused) return;
    th.volume = 0; thLvl = 0; const p = th.play(); if (p) p.then(() => { thBy = 0; themeRun(); }).catch(() => { });
  }
  function themeRun() { if (thTimer) return; thLast = Date.now(); thTimer = setInterval(themeTick, 60); }
  function themeTick() {
    const now = Date.now(), dt = Math.min(1, (now - thLast) / 1000); thLast = now;
    if (!th || th.paused) { clearInterval(thTimer); thTimer = 0; return; }
    if (!thOn && thOut > 0) thOut = Math.max(0, thOut - dt);
    const want = !opt.mus ? 0 : thOn ? 1 : OUT_LVL * thOut / OUT_S;
    thLvl += Math.max(-0.5 * dt, Math.min(1.3 * dt, want - thLvl)); th.volume = Math.max(0, Math.min(1, thVol() * thLvl));
    if (want === 0 && thLvl <= 0.001) { th.pause(); if (!thOn) { th.currentTime = 0; thOut = 0; } }
  }
  function theme(on) { if (on) thOut = 0; else if (thOn) thOut = opt.mus ? OUT_S : 0; thOn = !!on; themeKick(); if (thPlaying()) themeRun(); }
  for (const ev of ['pointerup', 'keydown']) document.addEventListener(ev, themeKick, { passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (th) th.pause(); } else themeKick(); });
  if (thOut > 0) themeKick();

  function set(o) { Object.assign(opt, o); themeKick(); if (thPlaying()) themeRun(); if (!ac) return; ramp(master.gain, opt.vol, 0.1); ramp(fxBus.gain, opt.fx ? 1 : 0, 0.1); ramp(ambBus.gain, opt.amb ? 1 : 0, 0.3); ramp(musBus.gain, opt.mus ? 0.9 * opt.musVol : 0, 0.8); }
  function update(s) { const before = JSON.stringify(st); Object.assign(st, s); if (JSON.stringify(st) !== before) apply(); }
  document.addEventListener('pointerdown', () => start(), { once: false, passive: true });
  document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) ac.suspend(); else ac.resume(); });
  window.SFX = { start, play, voice, mood, scene, set, update, theme, opt, _th: () => th, _s: SOUNDS, _ac: () => ac };
})();

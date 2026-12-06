// All sound is synthesized here: effects, per-world ambience and an original music loop.
// No audio files, so nothing to license or download.
let ctx = null, master = null, fxBus = null, ambBus = null, musicBus = null, noiseBuf = null;
let muted = false, musicOn = true, scene = null, ambNodes = [], beat = 0, nextBeat = 0;
let combo = 0, lastGem = 0;
const VOL = 0.55;

export function initAudio() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = muted ? 0 : VOL;
      const comp = ctx.createDynamicsCompressor();
      master.connect(comp); comp.connect(ctx.destination);
      fxBus = ctx.createGain(); fxBus.connect(master);
      ambBus = ctx.createGain(); ambBus.connect(master);
      musicBus = ctx.createGain(); musicBus.gain.value = musicOn ? 0.5 : 0; musicBus.connect(master);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      nextBeat = ctx.currentTime + 0.2;
      setInterval(schedule, 120);
      setInterval(wildlife, 700);
      document.addEventListener('visibilitychange', () => { if (document.hidden) ctx.suspend(); else ctx.resume(); });
      startAmbience();
    }
    if (ctx.state === 'suspended') ctx.resume();
  } catch (e) { /* audio is optional */ }
}

export function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : VOL; }
export function isMuted() { return muted; }
export function setMusic(on) { musicOn = on; if (musicBus) musicBus.gain.value = on ? 0.5 : 0; }
export function isMusicOn() { return musicOn; }
// which world we are in ('jungle' | 'sand' | 'ember'), or null for menus
export function setScene(s) { if (s === scene) return; scene = s; if (ctx) startAmbience(); }

/* ---------------- building blocks ---------------- */
function tone(freq, start, dur, type = 'sine', vol = 0.3, slideTo = null, bus = fxBus) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, start);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g); g.connect(bus);
  o.start(start); o.stop(start + dur + 0.05);
}
// a burst of filtered noise: leaves, grit, stone, flames, hiss
function noise(start, dur, type, freq, vol, slideTo = null, q = 1, bus = fxBus) {
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noiseBuf; src.loop = true;
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(freq, start);
  if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + Math.min(0.04, dur / 3));
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  src.connect(f); f.connect(g); g.connect(bus);
  src.start(start, Math.random()); src.stop(start + dur + 0.05);
}
const bell = (f, t, dur, vol, bus = fxBus) => { tone(f, t, dur, 'sine', vol, null, bus); tone(f * 2.76, t, dur * 0.45, 'sine', vol * 0.35, null, bus); tone(f * 5.4, t, dur * 0.2, 'sine', vol * 0.15, null, bus); };

/* ---------------- ambience ---------------- */
function bed(type, freq, vol, lfoRate, lfoDepth) {
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain();
  src.buffer = noiseBuf; src.loop = true;
  f.type = type; f.frequency.value = freq; f.Q.value = 0.7;
  g.gain.value = vol;
  lfo.frequency.value = lfoRate; depth.gain.value = vol * lfoDepth;
  lfo.connect(depth); depth.connect(g.gain);
  src.connect(f); f.connect(g); g.connect(ambBus);
  src.start(); lfo.start();
  ambNodes.push(src, lfo, g);
}
function startAmbience() {
  for (const n of ambNodes) { if (n.stop) n.stop(); n.disconnect(); }
  ambNodes = [];
  if (scene === 'jungle') { bed('lowpass', 500, 0.05, 0.13, 0.6); bed('bandpass', 5200, 0.012, 9, 0.9); }
  else if (scene === 'sand') { bed('bandpass', 420, 0.12, 0.09, 0.85); bed('highpass', 3500, 0.008, 0.21, 0.7); }
  else if (scene === 'ember') { bed('lowpass', 130, 0.28, 0.23, 0.5); bed('bandpass', 900, 0.014, 0.7, 0.6); }
}
// birds, drips, crackles: little events on top of the beds
function wildlife() {
  if (!scene || muted || ctx.state !== 'running') return;
  const t = ctx.currentTime, r = Math.random();
  if (scene === 'jungle') {
    if (r < 0.12) { const f = 1900 + Math.random() * 1400, n = 2 + (Math.random() * 3 | 0); for (let i = 0; i < n; i++) tone(f, t + i * 0.13, 0.1, 'sine', 0.045, f * (Math.random() > 0.5 ? 1.35 : 0.75), ambBus); }
    else if (r < 0.19) tone(1500 + Math.random() * 500, t, 0.14, 'sine', 0.05, 650, ambBus);
  } else if (scene === 'sand') {
    if (r < 0.06) noise(t, 1.6, 'bandpass', 600, 0.1, 1500, 3, ambBus);
  } else if (scene === 'ember') {
    if (r < 0.45) noise(t + Math.random() * 0.4, 0.03, 'highpass', 2500, 0.09, null, 1, ambBus);
    else if (r < 0.5) tone(55, t, 0.9, 'sine', 0.2, 38, ambBus);
  }
}

/* ---------------- music: a slow marimba tune over soft drums (original) ---------------- */
const SCALES = {
  jungle: { root: 220, steps: [0, 3, 5, 7, 10, 12, 15], bpm: 92 },
  sand: { root: 207.65, steps: [0, 1, 4, 5, 7, 8, 12], bpm: 84 },
  ember: { root: 164.81, steps: [0, 2, 3, 7, 8, 12, 14], bpm: 100 },
  menu: { root: 196, steps: [0, 2, 4, 7, 9, 12, 14], bpm: 80 },
};
// scale degrees, -1 = rest; four bars of eight
const TUNE = [0, -1, 2, 3, -1, 2, 1, -1, 3, -1, 4, 5, -1, 4, 2, -1, 5, -1, 6, 5, 3, -1, 4, -1, 2, 3, 1, -1, 0, -1, -1, -1];
const BASS = [0, 0, 3, 0];
function schedule() {
  if (ctx.state !== 'running') return;
  const S = SCALES[scene || 'menu'];
  const len = 60 / S.bpm / 2;
  if (nextBeat < ctx.currentTime) nextBeat = ctx.currentTime + 0.05;
  while (nextBeat < ctx.currentTime + 0.35) {
    if (musicOn && !muted) {
      const i = beat % TUNE.length, bar = (i / 8) | 0, hz = (d) => S.root * Math.pow(2, S.steps[d] / 12);
      if (TUNE[i] >= 0) bell(hz(TUNE[i]) * 2, nextBeat, 0.5, 0.07, musicBus);
      if (i % 8 === 0 || i % 8 === 5) tone(hz(BASS[bar]) / 2, nextBeat, 0.6, 'triangle', 0.13, null, musicBus);
      if (i % 4 === 0) tone(95, nextBeat, 0.16, 'sine', 0.16, 48, musicBus);
      if (i % 4 === 2) noise(nextBeat, 0.07, 'bandpass', 1800, 0.05, null, 2, musicBus);
      noise(nextBeat, 0.03, 'highpass', 6500, i % 2 ? 0.012 : 0.022, null, 1, musicBus);
    }
    nextBeat += len; beat++;
  }
}

/* ---------------- effects ---------------- */
export function sfx(name) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  switch (name) {
    case 'tap': tone(620, t, 0.05, 'triangle', 0.08, 420); break;
    case 'gem': {   // each jewel in a quick run chimes a step higher
      combo = t - lastGem < 2.5 ? Math.min(7, combo + 1) : 0; lastGem = t;
      const k = Math.pow(2, [0, 2, 4, 7, 9, 12, 14, 16][combo] / 12);
      bell(1046 * k, t, 0.5, 0.22); bell(1568 * k, t + 0.07, 0.6, 0.17); break;
    }
    case 'key': [660, 990, 1320].forEach((f, i) => bell(f, t + i * 0.08, 0.4, 0.2)); break;
    case 'door': noise(t, 0.9, 'lowpass', 600, 0.4, 120); tone(70, t, 0.8, 'sawtooth', 0.12, 45); break;
    case 'push': noise(t, 0.45, 'lowpass', 420, 0.55, 180); noise(t + 0.05, 0.35, 'bandpass', 1400, 0.07, 700, 2); break;
    case 'thud': tone(95, t, 0.35, 'sine', 0.6, 34); noise(t, 0.22, 'lowpass', 900, 0.4, 120); break;
    case 'wobble': for (let i = 0; i < 5; i++) noise(t + i * 0.18, 0.12, 'lowpass', 500, 0.22 + i * 0.05, 200); break;
    case 'rustle': for (let i = 0; i < 3; i++) noise(t + i * 0.05, 0.12, 'bandpass', 3000 + Math.random() * 2500, 0.16, 1500, 0.8); break;
    case 'hiss': noise(t, 0.6, 'highpass', 4500, 0.1, 6500); break;
    case 'fire': noise(t, 0.8, 'bandpass', 300, 0.35, 1800, 0.6); noise(t + 0.05, 0.6, 'highpass', 2500, 0.07); break;
    case 'hurt': tone(320, t, 0.3, 'sawtooth', 0.22, 90); noise(t, 0.12, 'lowpass', 1200, 0.3); break;
    case 'locked': tone(190, t, 0.1, 'square', 0.1); tone(150, t + 0.1, 0.14, 'square', 0.1); break;
    case 'spike': noise(t, 0.1, 'highpass', 3000, 0.14, 7000); tone(1900, t + 0.02, 0.12, 'triangle', 0.07); break;
    case 'checkpoint': [660, 880, 1320, 1760].forEach((f, i) => bell(f, t + i * 0.1, 0.7, 0.17)); break;
    case 'secret': [784, 988, 1175, 1568, 2093].forEach((f, i) => bell(f, t + i * 0.1, 0.8, 0.18)); break;
    case 'crack': noise(t, 0.5, 'lowpass', 1500, 0.5, 150); noise(t + 0.15, 0.08, 'highpass', 2000, 0.3); tone(70, t, 0.5, 'sawtooth', 0.15, 35); break;
    case 'zap': tone(1800, t, 0.35, 'sawtooth', 0.2, 120); noise(t, 0.3, 'highpass', 3000, 0.2); break;
    case 'slamwarn': tone(180, t, 0.5, 'sine', 0.2, 320); break;
    case 'slam': tone(60, t, 0.5, 'sine', 0.65, 28); noise(t, 0.45, 'lowpass', 700, 0.5, 90); break;
    case 'boom': tone(80, t, 1.2, 'sawtooth', 0.35, 20); noise(t, 1.4, 'lowpass', 900, 0.6, 60); break;
    case 'step': noise(t, 0.07, 'bandpass', 1100 + Math.random() * 900, 0.09, 500, 1.2); tone(100 + Math.random() * 30, t, 0.05, 'sine', 0.06, 60); break;
    case 'crumble': for (let i = 0; i < 4; i++) noise(t + i * 0.1, 0.2, 'lowpass', 800 - i * 120, 0.3, 100); break;
    case 'win': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => bell(f, t + i * 0.13, 0.7, 0.2)); break;
  }
}

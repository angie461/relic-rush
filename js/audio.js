// Tiny synthesized sound effects (no audio files needed).
let ctx = null, master = null, muted = false;

export function initAudio() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.45;
      master.connect(ctx.destination);
      startAmbient();
    }
    if (ctx.state === 'suspended') ctx.resume();
  } catch (e) { /* audio is optional */ }
}

// Low temple drone + occasional water drips
function startAmbient() {
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 220;
  const g = ctx.createGain(); g.gain.value = 0.05;
  lp.connect(g); g.connect(master);
  [55, 55.7, 82.4].forEach((f) => {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start();
  });
  const drip = () => {
    if (!muted && ctx.state === 'running') {
      const t = ctx.currentTime;
      tone(1500 + Math.random() * 500, t, 0.12, 'sine', 0.05, 700);
    }
    setTimeout(drip, 4000 + Math.random() * 6000);
  };
  setTimeout(drip, 3000);
}

export function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.45; }
export function isMuted() { return muted; }

function tone(freq, start, dur, type = 'sine', vol = 0.3, slideTo = null) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, start);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g); g.connect(master);
  o.start(start); o.stop(start + dur + 0.05);
}

export function sfx(name) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  switch (name) {
    case 'tap': tone(520, t, 0.06, 'triangle', 0.12); break;
    case 'gem': tone(988, t, 0.12, 'sine', 0.3); tone(1480, t + 0.07, 0.25, 'sine', 0.28); break;
    case 'key': tone(520, t, 0.1, 'triangle', 0.3); tone(780, t + 0.08, 0.1, 'triangle', 0.3); tone(1040, t + 0.16, 0.25, 'triangle', 0.3); break;
    case 'door': tone(120, t, 0.7, 'sawtooth', 0.2, 50); tone(90, t + 0.1, 0.6, 'square', 0.1, 40); break;
    case 'push': tone(70, t, 0.25, 'square', 0.18, 45); break;
    case 'thud': tone(90, t, 0.35, 'sine', 0.5, 35); break;
    case 'hurt': tone(260, t, 0.35, 'sawtooth', 0.28, 60); break;
    case 'locked': tone(180, t, 0.12, 'square', 0.15); tone(150, t + 0.1, 0.12, 'square', 0.15); break;
    case 'spike': tone(300, t, 0.08, 'sawtooth', 0.08, 700); break;
    case 'checkpoint': [660, 880, 1320].forEach((f, i) => tone(f, t + i * 0.09, 0.4, 'sine', 0.25)); break;
    case 'secret': [784, 988, 1175, 1568].forEach((f, i) => tone(f, t + i * 0.1, 0.5, 'triangle', 0.28)); break;
    case 'crack': tone(70, t, 0.6, 'sawtooth', 0.2, 35); tone(150, t + 0.1, 0.4, 'square', 0.08, 60); break;
    case 'zap': tone(1800, t, 0.35, 'sawtooth', 0.22, 120); tone(900, t + 0.05, 0.3, 'square', 0.12, 80); break;
    case 'slamwarn': tone(180, t, 0.5, 'sine', 0.2, 320); break;
    case 'slam': tone(60, t, 0.5, 'sine', 0.6, 28); tone(120, t, 0.3, 'sawtooth', 0.2, 40); break;
    case 'boom': tone(80, t, 1.2, 'sawtooth', 0.4, 20); tone(50, t + 0.1, 1.0, 'sine', 0.5, 18); break;
    case 'step': tone(110 + Math.random() * 30, t, 0.06, 'triangle', 0.05, 60); break;
    case 'crumble': tone(95, t, 0.5, 'sawtooth', 0.14, 30); tone(60, t + 0.35, 0.5, 'square', 0.1, 25); break;
    case 'win': [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.12, 0.35, 'triangle', 0.3)); break;
  }
}

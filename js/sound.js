// Процедурный звуковой ландшафт полёта (включается только по клику пользователя)

let ctx = null;
let master = null;
let voices = [];
let filter = null;
let enabled = false;
let currentStop = 0;

// Аккорды для 8 глав полёта (частоты в Гц: тёплое звучание без резких гармоник)
const CHORDS = [
  [146.83, 220.00, 293.66, 369.99], // 0: Земля и Рушник (пасторальный D)
  [164.81, 220.00, 277.18, 329.63], // 1: Полоцк и Слово (светлый A/E)
  [110.00, 146.83, 220.00, 261.63], // 2: Брест (низкий строгий Dm)
  [130.81, 196.00, 246.94, 293.66], // 3: Партизанский лес (тихий C/G)
  [110.00, 164.81, 220.00, 329.63], // 4: Хатынь (открытая квинта A-E)
  [146.83, 196.00, 293.66, 392.00], // 5: Курган Славы (подъём G/D)
  [196.00, 293.66, 369.99, 493.88], // 6: Космос (лидийский Gmaj7)
  [146.83, 220.00, 293.66, 440.00]  // 7: Беларусь сегодня (чистый финал)
];

function ensureAudio() {
  if (ctx) return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;
  ctx = new AudioCtx();
  master = ctx.createGain();
  master.gain.value = 0.0001;

  filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 520;
  filter.Q.value = 0.7;

  filter.connect(master);
  master.connect(ctx.destination);

  const chord = CHORDS[0];
  voices = chord.map((freq, idx) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = idx === 0 ? 'triangle' : 'sine';
    osc.frequency.value = freq;
    g.gain.value = idx === 0 ? 0.24 : 0.14;
    osc.connect(g);
    g.connect(filter);
    osc.start();
    return { osc, g };
  });
}

export function isAudioEnabled() {
  return enabled;
}

export function toggleAudio() {
  ensureAudio();
  if (!ctx) return false;
  if (ctx.state === 'suspended') {
    ctx.resume();
  }
  enabled = !enabled;
  const now = ctx.currentTime;
  master.gain.cancelScheduledValues(now);
  master.gain.setTargetAtTime(enabled ? 0.16 : 0.0001, now, 0.45);
  return enabled;
}

export function setAudioStop(stopIdx) {
  const idx = Math.max(0, Math.min(CHORDS.length - 1, stopIdx));
  if (idx === currentStop) return;
  currentStop = idx;
  if (!ctx || !enabled) return;
  const now = ctx.currentTime;
  const target = CHORDS[idx];
  voices.forEach((v, i) => {
    v.osc.frequency.setTargetAtTime(target[i], now, 0.85);
  });
  const cutoff = idx === 4 ? 380 : idx === 6 ? 760 : idx === 7 ? 680 : 520;
  filter.frequency.setTargetAtTime(cutoff, now, 0.8);
}

export function ringKhatynBell() {
  if (!ctx || !enabled) return;
  const now = ctx.currentTime;
  const partials = [
    { f: 220.0, a: 0.22, d: 4.8 },
    { f: 440.0, a: 0.12, d: 3.6 },
    { f: 523.25, a: 0.09, d: 2.8 },
    { f: 880.0, a: 0.05, d: 1.9 }
  ];
  partials.forEach((p) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = p.f;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(p.a, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, now + p.d);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + p.d + 0.1);
  });
}

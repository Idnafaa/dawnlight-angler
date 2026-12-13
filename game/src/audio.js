// Dawnlight Angler — every sound is synthesised live with WebAudio: lake water, dawn
// birds, the cast's whoosh, the reel's clicking pawl, the catch jingle. No audio files,
// no network. The context only starts after the player's first gesture (browser rule),
// and M mutes the master gain.

let ctx = null;
let master = null;
let muted = false;
let birdTimer = 0;

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.85;
  master.connect(ctx.destination);
  startWater();
  return true;
}

// Looped filtered noise, slowly breathing — the lake lapping the dock piles.
function startWater() {
  const len = ctx.sampleRate * 3;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {           // pinkish noise: white through a one-pole
    const white = Math.random() * 2 - 1;
    last = last * 0.96 + white * 0.04;
    ch[i] = last * 3.2;
  }
  const src = ctx.createBufferSource();
  src.buffer = buf; src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = 520;
  const gain = ctx.createGain(); gain.gain.value = 0.16;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.13;
  const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.06;
  lfo.connect(lfoGain); lfoGain.connect(gain.gain);
  src.connect(filter); filter.connect(gain); gain.connect(master);
  src.start(); lfo.start();
}

function tone(freq, dur, { type = 'sine', vol = 0.2, slideTo = null, delay = 0 } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain); gain.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, { freq = 900, vol = 0.2, delay = 0, sweepTo = null } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass'; filter.Q.value = 1.1;
  filter.frequency.setValueAtTime(freq, t0);
  if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, t0 + dur);
  const gain = ctx.createGain(); gain.gain.value = vol;
  src.connect(filter); filter.connect(gain); gain.connect(master);
  src.start(t0);
}

export const sound = {
  wake() { ensure(); },
  get muted() { return muted; },
  toggleMute() {
    muted = !muted;
    if (master) master.gain.value = muted ? 0 : 0.85;
    return muted;
  },
  // Dawn chorus, called from the game loop while the light is young.
  maybeBird(dt, phaseId) {
    if (!ctx || muted || (phaseId !== 'dawn' && phaseId !== 'day')) return;
    birdTimer -= dt;
    if (birdTimer > 0) return;
    birdTimer = 2.5 + Math.random() * 5;
    const base = 2200 + Math.random() * 1400;
    const chirps = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < chirps; i++)
      tone(base * (1 + Math.random() * 0.15), 0.11, { type: 'sine', vol: 0.045, slideTo: base * 1.35, delay: i * 0.16 });
  },
  cast() { noiseBurst(0.42, { freq: 500, sweepTo: 2400, vol: 0.16 }); },
  plop() { tone(420, 0.16, { vol: 0.22, slideTo: 120 }); noiseBurst(0.12, { freq: 700, vol: 0.1 }); },
  nibble() { tone(880, 0.07, { vol: 0.06 }); },
  bite() { tone(1320, 0.14, { type: 'triangle', vol: 0.24 }); tone(1760, 0.2, { type: 'triangle', vol: 0.2, delay: 0.09 }); },
  strike() { noiseBurst(0.18, { freq: 1600, sweepTo: 500, vol: 0.2 }); },
  reelClick() { noiseBurst(0.03, { freq: 2600, vol: 0.07 }); },
  splash() { noiseBurst(0.3, { freq: 800, sweepTo: 300, vol: 0.22 }); },
  snap() { tone(900, 0.25, { type: 'sawtooth', vol: 0.12, slideTo: 90 }); },
  coin() { tone(1568, 0.1, { type: 'square', vol: 0.07 }); tone(2093, 0.22, { type: 'square', vol: 0.07, delay: 0.08 }); },
  buy() { tone(784, 0.1, { type: 'triangle', vol: 0.16 }); tone(1175, 0.18, { type: 'triangle', vol: 0.16, delay: 0.09 }); },
  denied() { tone(196, 0.2, { type: 'triangle', vol: 0.16 }); },
  catchJingle(rare) {
    const notes = rare ? [659, 880, 1109, 1319, 1760] : [659, 880, 1109];
    notes.forEach((n, i) => tone(n, 0.34, { type: 'triangle', vol: 0.2, delay: i * 0.11 }));
  },
  fanfare() {
    [523, 659, 784, 1047, 784, 1047].forEach((n, i) =>
      tone(n, 0.5, { type: 'triangle', vol: 0.22, delay: i * 0.17 }));
  },
};

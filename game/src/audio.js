// Synthesized sound: every effect is a few oscillators, no audio files.
// A soft war-drum under the battle, steel for hits, a sad slide for misses.

let ctx = null;
let muted = false;
let drumTimer = null;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  if (ac.state === 'suspended') ac.resume();
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, gain = 0.1, delay = 0) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const buffer = ac.createBuffer(1, Math.max(1, ac.sampleRate * dur), ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const amp = ac.createGain();
  amp.gain.value = gain;
  src.connect(amp).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.06),
  move: () => { tone(220, 0.09, 'triangle', 0.05); tone(196, 0.09, 'triangle', 0.05, null, 0.09); },
  swing: () => noise(0.12, 0.07),
  hit: () => { noise(0.16, 0.14); tone(140, 0.18, 'square', 0.08, 70); },
  crit: () => { noise(0.22, 0.16); tone(880, 0.25, 'sawtooth', 0.08, 220); tone(1320, 0.3, 'triangle', 0.07, null, 0.05); },
  miss: () => tone(520, 0.22, 'sine', 0.07, 240),
  heal: () => { tone(523, 0.18, 'sine', 0.08); tone(659, 0.18, 'sine', 0.08, null, 0.1); tone(784, 0.28, 'sine', 0.08, null, 0.2); },
  nova: () => { noise(0.45, 0.18); tone(90, 0.5, 'sawtooth', 0.12, 40); },
  stun: () => tone(180, 0.3, 'square', 0.09, 90),
  death: () => tone(330, 0.5, 'triangle', 0.1, 65),
  turn: () => tone(440, 0.12, 'triangle', 0.06),
  victory: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.32, 'triangle', 0.1, null, i * 0.13)),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.1, null, i * 0.16)),
};

// A heartbeat drum while a battle runs; stopped on title and end screens.
export function startDrums() {
  stopDrums();
  let beat = 0;
  drumTimer = setInterval(() => {
    if (muted) return;
    tone(beat % 4 === 0 ? 82 : 65, 0.22, 'sine', beat % 4 === 0 ? 0.1 : 0.06, 45);
    beat += 1;
  }, 620);
}

export function stopDrums() {
  if (drumTimer) clearInterval(drumTimer);
  drumTimer = null;
}

// audio.js — every sound is synthesized with WebAudio: crowd wash, whistle,
// boot thumps, post clang and the goal roar. No audio files, no network.

let ctx = null;
let master = null;
let crowdGain = null;
let muted = false;

export function audioReady() { return !!ctx; }
export function isMuted() { return muted; }
export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.9;
  return muted;
}

function noiseBuffer(seconds) {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    last = last * 0.72 + white * 0.28; // pinkish, crowd-like
    data[i] = last * 2.4;
  }
  return buffer;
}

export function startAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.9;
  master.connect(ctx.destination);
  // Looping crowd bed under everything.
  const crowd = ctx.createBufferSource();
  crowd.buffer = noiseBuffer(4);
  crowd.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass'; filter.frequency.value = 700; filter.Q.value = 0.45;
  crowdGain = ctx.createGain();
  crowdGain.gain.value = 0.045;
  crowd.connect(filter).connect(crowdGain).connect(master);
  crowd.start();
}

export function crowdSwell(amount, seconds = 2.2) {
  if (!ctx || !crowdGain) return;
  const t = ctx.currentTime;
  crowdGain.gain.cancelScheduledValues(t);
  crowdGain.gain.setValueAtTime(crowdGain.gain.value, t);
  crowdGain.gain.linearRampToValueAtTime(0.045 + amount, t + 0.18);
  crowdGain.gain.exponentialRampToValueAtTime(0.045, t + seconds);
}

function tone(freqFrom, freqTo, seconds, type, gain, when = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqFrom, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqTo), t + seconds);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  osc.connect(g).connect(master);
  osc.start(t); osc.stop(t + seconds + 0.02);
}

function noiseBurst(seconds, filterFreq, gain, type = 'lowpass', when = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(Math.max(0.1, seconds));
  const filter = ctx.createBiquadFilter();
  filter.type = type; filter.frequency.value = filterFreq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  src.connect(filter).connect(g).connect(master);
  src.start(t); src.stop(t + seconds + 0.02);
}

export const sfx = {
  kick(power = 0.5) {
    tone(150 + power * 60, 55, 0.13, 'sine', 0.16 + power * 0.2);
    noiseBurst(0.06, 900, 0.05 + power * 0.06);
  },
  pass() { tone(120, 60, 0.1, 'sine', 0.1); },
  tackle() { noiseBurst(0.16, 500, 0.14); tone(90, 45, 0.16, 'triangle', 0.12); },
  post() {
    tone(1180, 1140, 0.5, 'triangle', 0.16);
    tone(1770, 1700, 0.34, 'sine', 0.08);
    crowdSwell(0.1, 1.4);
  },
  save() { noiseBurst(0.12, 1400, 0.12, 'bandpass'); crowdSwell(0.09, 1.6); },
  whistle(times = 1) {
    for (let i = 0; i < times; i++) {
      if (!ctx) return;
      const t = ctx.currentTime + i * 0.34;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      osc.type = 'square'; osc.frequency.value = 2350;
      lfo.frequency.value = 38; lfoGain.gain.value = 260;
      lfo.connect(lfoGain).connect(osc.frequency);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.055, t + 0.03);
      g.gain.setValueAtTime(0.055, t + (times > 1 && i === times - 1 ? 0.55 : 0.2));
      g.gain.exponentialRampToValueAtTime(0.0001, t + (times > 1 && i === times - 1 ? 0.65 : 0.26));
      osc.connect(g).connect(master);
      osc.start(t); lfo.start(t);
      osc.stop(t + 0.75); lfo.stop(t + 0.75);
    }
  },
  goal() {
    crowdSwell(0.34, 4.2);
    noiseBurst(1.6, 1100, 0.16, 'bandpass');
    [523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.5, 'triangle', 0.07, i * 0.11));
  },
  groan() { crowdSwell(0.05, 1.2); tone(220, 164, 0.5, 'sawtooth', 0.025); },
  click() { tone(660, 520, 0.06, 'triangle', 0.05); },
  card() { tone(880, 880, 0.12, 'square', 0.04); tone(880, 880, 0.12, 'square', 0.04, 0.16); },
};

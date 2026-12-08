// Backyard Strikers — audio.js
// All sound is synthesized with the Web Audio API at run time: no audio
// files are shipped, nothing is downloaded, and every effect is original.
// The context is created lazily on the first user gesture (browsers block
// audio before one), and every effect degrades silently when it is absent.

let ctx = null;
let crowdGain = null;
let muted = false;

export function initAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.0;
    crowdGain.connect(ctx.destination);
    startCrowdBed();
  } catch {
    ctx = null;
  }
}

export function toggleMute() {
  muted = !muted;
  if (crowdGain) crowdGain.gain.value = muted ? 0 : 0.035;
  return muted;
}

export function isMuted() {
  return muted;
}

// A quiet looped crowd murmur: filtered noise, so the stands feel alive
// even before the first whistle.
function startCrowdBed() {
  if (!ctx || !crowdGain) return;
  const len = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.4;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 420;
  filter.Q.value = 0.6;
  const gain = ctx.createGain();
  gain.gain.value = 0.035;
  src.connect(filter).connect(gain).connect(crowdGain);
  src.start();
}

function tone(freq, dur, type, vol, slideTo) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noiseBurst(dur, vol, filterFreq) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq || 900;
  filter.Q.value = 0.4;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start(t);
}

export function playClick() {
  tone(660, 0.06, 'triangle', 0.12);
}

export function playKick(power) {
  const p = Math.min(1, Math.max(0.15, power || 0.5));
  tone(150 + 90 * p, 0.09, 'sine', 0.25 + 0.25 * p, 55);
  noiseBurst(0.05, 0.12 * p, 500);
}

export function playBounce() {
  tone(190, 0.05, 'sine', 0.08, 120);
}

export function playWhistle(kind) {
  if (!ctx || muted) return;
  // A referee whistle: a high trill made of fast square-wave pulses.
  const blows = kind === 'fulltime' ? [0.35, 0.35, 0.9] : kind === 'goal' ? [0.5] : [0.4];
  let at = 0;
  for (const d of blows) {
    const t = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = 2350;
    lfo.type = 'square';
    lfo.frequency.value = 28;
    lfoGain.gain.value = 220;
    lfo.connect(lfoGain).connect(osc.frequency);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.11, t + 0.03);
    gain.gain.setValueAtTime(0.11, t + d - 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, t + d);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + d + 0.02);
    lfo.start(t);
    lfo.stop(t + d + 0.02);
    at += d + 0.18;
  }
}

export function playCheer() {
  noiseBurst(1.6, 0.5, 1100);
  tone(392, 0.5, 'sawtooth', 0.05, 523);
  tone(523, 0.5, 'sawtooth', 0.05, 659);
}

export function playGroan() {
  noiseBurst(0.9, 0.18, 500);
  tone(220, 0.7, 'sawtooth', 0.04, 165);
}

export function playGoalHorn() {
  tone(174, 0.7, 'sawtooth', 0.16, 174);
  tone(220, 0.7, 'sawtooth', 0.12, 220);
  tone(262, 0.7, 'triangle', 0.1, 262);
}

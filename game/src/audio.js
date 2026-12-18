// Tiny synthesized sound effects: no audio files, just WebAudio oscillators
// tuned like plucked strings and paper fans. Created on first user gesture.

let ctx = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

function ensureCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, { type = 'sine', dur = 0.18, gain = 0.12, slide = 0, delay = 0 } = {}) {
  const ac = ensureCtx();
  if (!ac || muted) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t0 + dur);
  amp.gain.setValueAtTime(0, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + 0.015);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

const PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

export const sfx = {
  draw() { tone(740, { type: 'triangle', dur: 0.09, gain: 0.05, slide: 240 }); },
  play() {
    tone(PENTA[Math.floor(Math.random() * 4)], { type: 'triangle', dur: 0.22, gain: 0.1 });
    tone(1568, { type: 'sine', dur: 0.12, gain: 0.04, delay: 0.03 });
  },
  spell() {
    tone(1174, { type: 'sine', dur: 0.3, gain: 0.09, slide: -500 });
    tone(587, { type: 'triangle', dur: 0.3, gain: 0.07, delay: 0.05 });
  },
  attack() { tone(196, { type: 'square', dur: 0.12, gain: 0.06, slide: -90 }); },
  hit() { tone(140, { type: 'sawtooth', dur: 0.16, gain: 0.08, slide: -60 }); },
  death() { tone(392, { type: 'triangle', dur: 0.35, gain: 0.09, slide: -260 }); },
  heal() {
    tone(659, { type: 'sine', dur: 0.25, gain: 0.08 });
    tone(988, { type: 'sine', dur: 0.3, gain: 0.07, delay: 0.09 });
  },
  power() { tone(880, { type: 'triangle', dur: 0.2, gain: 0.08, slide: 220 }); },
  turn() { tone(440, { type: 'sine', dur: 0.14, gain: 0.05 }); },
  win() {
    PENTA.forEach((f, i) => tone(f, { type: 'triangle', dur: 0.4, gain: 0.11, delay: i * 0.13 }));
  },
  lose() {
    [392, 349, 311, 262].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.45, gain: 0.1, delay: i * 0.18 }));
  },
  click() { tone(990, { type: 'sine', dur: 0.06, gain: 0.04 }); },
};

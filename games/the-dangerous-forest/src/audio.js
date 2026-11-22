// Short WebAudio sounds (V-3; browser-free itself: the kit's engine owns the AudioContext). This game's sound table over
// src/kit/audio.js. Created lazily on the first user gesture; a missing or blocked AudioContext never breaks play (flag
// `sound`). The names are the ones main.js plays for the game's events (D-29).
import { createAudio as createEngine } from './kit/audio.js';

export function createAudio({ enabled = true } = {}) {
  const sounds = (tone) => ({
    dig() { tone(130, 0.07, { type: 'square', vol: 0.06, slide: -40 }); tone(380, 0.04, { type: 'triangle', vol: 0.03, at: 0.01 }); },
    gem() { [1175, 1568, 2093].forEach((f, k) => tone(f, 0.18, { type: 'sine', vol: 0.06, at: k * 0.06 })); },
    chop() { tone(210, 0.09, { type: 'square', vol: 0.07, slide: -90 }); tone(95, 0.12, { type: 'triangle', vol: 0.08, at: 0.02 }); },
    swing() { tone(700, 0.12, { type: 'sawtooth', vol: 0.03, slide: -450 }); },
    hit() { tone(180, 0.12, { type: 'square', vol: 0.09, slide: -90 }); tone(520, 0.06, { type: 'triangle', vol: 0.05 }); },
    drop() { tone(260, 0.3, { type: 'sawtooth', vol: 0.05, slide: -200 }); tone(70, 0.12, { type: 'triangle', vol: 0.1, at: 0.28 }); },
    hurt() { tone(220, 0.22, { type: 'sawtooth', vol: 0.1, slide: -130 }); tone(110, 0.2, { type: 'square', vol: 0.06, at: 0.03 }); },
    bell() { [0, 0.7, 1.4].forEach((at) => { tone(660, 0.9, { type: 'sine', vol: 0.09, at }); tone(1320, 0.6, { type: 'sine', vol: 0.04, at }); tone(990, 0.7, { type: 'triangle', vol: 0.03, at }); }); },
    roll() { for (let k = 0; k < 8; k++) tone(54 + (k % 3) * 9, 0.34, { type: 'sawtooth', vol: 0.06, at: k * 0.3 }); },
    craft() { tone(900, 0.07, { type: 'square', vol: 0.06 }); tone(1100, 0.07, { type: 'square', vol: 0.06, at: 0.1 }); tone(1500, 0.18, { type: 'triangle', vol: 0.07, at: 0.2 }); },
    potion() { [500, 700, 950].forEach((f, k) => tone(f, 0.14, { type: 'sine', vol: 0.07, at: k * 0.07 })); },
    win() { [523, 659, 784, 1047, 1319, 1568].forEach((f, k) => tone(f, 0.28, { type: 'triangle', vol: 0.09, at: k * 0.12 })); tone(1047, 0.8, { type: 'sine', vol: 0.07, at: 0.8 }); },
    faint() { [330, 262, 196, 147].forEach((f, k) => tone(f, 0.3, { type: 'sawtooth', vol: 0.07, at: k * 0.2 })); },
  });
  const base = createEngine({ enabled, sounds, ramp: 'exp' });
  return {
    play: base.play, unlock: base.unlock,
    set enabled(v) { base.enabled = v; },
    get enabled() { return base.enabled; },
  };
}

// The time of day (DN-1..DN-5, pure). A cycle is day -> dusk (the last seconds of the day) -> night -> dawn, then the day
// number rises. The clock only moves when step() is called, so pausing stops time.
// State: { day, t, phase: 'day' | 'dusk' | 'night', len: { day, dusk, night } } where t is seconds since the morning.
import { CFG } from './config.js';

export function createCycle(kind = 'normal', day = 1, t = 0) {
  const len = { ...(CFG.cycle[kind] || CFG.cycle.normal) };
  const c = { day, t: 0, phase: 'day', len };
  c.t = Math.min(Math.max(0, t), total(c) - 1e-6);
  c.phase = phaseAt(c, c.t);
  return c;
}

export const total = (c) => c.len.day + c.len.night;

export function phaseAt(c, t) {
  if (t >= c.len.day) return 'night';
  return t >= c.len.day - c.len.dusk ? 'dusk' : 'day';
}

// Seconds until the phase ends, and how far into the phase we are (0..1): for the sky, the HUD clock and the stone.
export function phaseInfo(c) {
  const { day, dusk, night } = c.len;
  if (c.phase === 'night') return { left: total(c) - c.t, progress: (c.t - day) / night };
  const start = c.phase === 'dusk' ? day - dusk : 0, end = c.phase === 'dusk' ? day : day - dusk;
  return { left: end - c.t, progress: (c.t - start) / (end - start) };
}

// Position on the whole day-and-night clock, 0 (morning) .. 1 (the next morning): the HUD's sun/moon.
export const clockPos = (c) => c.t / total(c);

// Seconds left before night falls (0 at night).
export const untilNight = (c) => Math.max(0, c.len.day - c.t);

// Advances the clock; returns the phase changes crossed: 'dusk', 'night', 'dawn' (the day number rises at dawn).
export function stepCycle(c, dt) {
  const events = [];
  const before = c.phase;
  c.t += dt;
  if (c.t >= total(c)) { c.t -= total(c); c.day += 1; c.phase = 'day'; events.push('dawn'); }
  const now = phaseAt(c, c.t);
  if (now !== c.phase) c.phase = now;
  if (before === 'day' && c.phase !== 'day') events.push('dusk');
  if (before !== 'night' && c.phase === 'night') events.push('night');
  return events;
}

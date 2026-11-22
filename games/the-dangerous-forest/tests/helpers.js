// Test helpers: a short-cycle game, ways to put the player somewhere and to run steps.
import { createGame, step } from '../src/game.js';
import { CFG, TILE } from '../src/config.js';
import { setTile } from '../src/world.js';

export const DT = CFG.dt;

export const game = (flags = {}, seed = 1) => createGame({ cycle: 'short', ...flags }, seed);

// Puts the player in the mine at a tile (the entrance shaft by default) and clears the move state.
export function toMine(s, x = CFG.world.camp.entranceX, y = 0) {
  const p = s.player;
  Object.assign(p, { mode: 'mine', x, y, vx: 0, vy: 0, move: null, dig: null, fall: 0, climbing: false, recall: 0 });
  s.seenKey = null;
  return s;
}

// Puts the player on the forest floor at x.
export function toSurface(s, x = CFG.world.camp.arriveX) {
  Object.assign(s.player, { mode: 'surface', x, y: 0, vx: 0, vy: 0, move: null, dig: null, fall: 0 });
  return s;
}

// Sets every tile of a rectangle (inclusive) to a kind name from TILE, e.g. fill(s, 40, 5, 60, 20, 'STONE').
export function fill(s, x0, y0, x1, y1, kind) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) setTile(s.world, x, y, TILE[kind]);
  return s;
}

// Runs `secs` seconds with a fixed input (an object, or a function (state, i) => input); returns every event seen.
export function run(s, input, secs) {
  const events = [];
  for (let i = 0, k = Math.round(secs / DT); i < k && !s.ended; i++) {
    step(s, typeof input === 'function' ? input(s, i) : input);
    events.push(...s.events);
  }
  return events;
}

// Runs until the predicate holds (or `max` seconds); returns the events.
export function runUntil(s, input, pred, max = 60) {
  const events = [];
  for (let i = 0, k = Math.round(max / DT); i < k && !s.ended && !pred(s); i++) {
    step(s, typeof input === 'function' ? input(s, i) : input);
    events.push(...s.events);
  }
  return events;
}

export const ofType = (events, type) => events.filter((e) => e.type === type);
export const items = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v));

// Jumps the clock to `t` seconds into the day (no phase events fire for the skipped part).
export function setClock(s, t) {
  s.cycle.t = t;
  const { day, dusk } = s.cycle.len;
  s.cycle.phase = t >= day ? 'night' : t >= day - dusk ? 'dusk' : 'day';
}

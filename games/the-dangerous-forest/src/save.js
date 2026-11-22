// Saving a game (S-2, pure): serialize(state) gives plain JSON-able data (the big tile arrays run-length coded, the random
// generator as a counter), restore(data, flags) builds the state back or returns null when the data is not a save of this
// version or does not make sense: a bad save is ignored. The browser stores it under the key `save` (storage.js).
import { CFG } from './config.js';
import { DEFAULT_FLAGS } from './flags.js';
import { createStateRng } from './core.js';
import { createWorld } from './world.js';
import { createCycle } from './cycle.js';
import { STATE_VERSION } from './game.js';

export const SAVE_KEY = 'save';
// Flags that decide how the game is played travel with the save; the device ones (touch, sound, debug) come from the URL.
const GAME_FLAGS = ['cycle', 'nightfall', 'climb', 'death', 'difficulty', 'fog', 'seed'];
const rngSeed = (seed) => (seed ^ 0x5bd1e995) >>> 0;

export function rle(arr) {
  const out = [];
  for (let i = 0; i < arr.length;) {
    let j = i;
    while (j < arr.length && arr[j] === arr[i]) j++;
    out.push(arr[i], j - i);
    i = j;
  }
  return out;
}

export function unrle(list, size, max) {
  if (!Array.isArray(list) || list.length % 2) return null;
  const out = new Uint8Array(size);
  let at = 0;
  for (let i = 0; i < list.length; i += 2) {
    const v = list[i], n = list[i + 1];
    if (!Number.isInteger(v) || v < 0 || v > max || !Number.isInteger(n) || n < 1 || at + n > size) return null;
    out.fill(v, at, at + n);
    at += n;
  }
  return at === size ? out : null;
}

export function serialize(s) {
  const w = s.world;
  return JSON.parse(JSON.stringify({
    version: s.version, seed: s.seed, flags: s.flags, tick: s.tick, cycle: s.cycle,
    world: { tiles: rle(w.tiles), seen: rle(w.seen), trees: w.trees, mushrooms: w.mushrooms },
    player: s.player, pack: s.pack, chest: s.chest, gear: s.gear, stone: s.stone, zombies: s.zombies, plan: s.plan, loot: s.loot,
    night: s.night, stats: s.stats, score: s.score, bonus: s.bonus, treasure: s.treasure, fast: s.fast, fainted: s.fainted,
    saidLegend: s.saidLegend, nextId: s.nextId, seenKey: s.seenKey, rng: s.rng.n,
  }));
}

const num = (v) => typeof v === 'number' && Number.isFinite(v);
const obj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const counts = (o) => obj(o) && CFG.items.every((k) => Number.isInteger(o[k]) && o[k] >= 0);

export function restore(data, flags = DEFAULT_FLAGS) {
  try {
    data = JSON.parse(JSON.stringify(data)); // the state never shares objects with the saved data
    if (!obj(data) || data.version !== STATE_VERSION || !Number.isInteger(data.seed) || data.seed < 0) return null;
    const base = createWorld(data.seed);
    const tiles = unrle(data.world?.tiles, base.tiles.length, 16), seen = unrle(data.world?.seen, base.seen.length, 1);
    if (!tiles || !seen) return null;
    const trees = data.world.trees, mushrooms = data.world.mushrooms;
    if (!Array.isArray(trees) || trees.length !== base.trees.length || !Array.isArray(mushrooms) || mushrooms.length !== base.mushrooms.length) return null;
    const c = data.cycle, p = data.player;
    if (!obj(c) || !Number.isInteger(c.day) || c.day < 1 || !num(c.t) || c.t < 0) return null;
    if (!obj(p) || !num(p.x) || !num(p.y) || !num(p.hp) || (p.mode !== 'surface' && p.mode !== 'mine')) return null;
    if (p.mode === 'mine' && (!Number.isInteger(p.x) || !Number.isInteger(p.y) || p.x < 0 || p.y < 0 || p.x >= base.w || p.y >= base.h)) return null;
    const g = data.gear;
    if (!obj(g) || ![g.pick, g.weapon, g.armour].every((v) => Number.isInteger(v) && v >= 0 && v <= 3) || !(g.lantern >= 1 && g.lantern <= 3) || typeof g.key !== 'boolean') return null;
    if (!counts(data.pack) || !counts(data.chest) || !obj(data.stone) || !obj(data.stats)) return null;
    if (!Array.isArray(data.zombies) || !Array.isArray(data.plan) || !Array.isArray(data.loot)) return null;
    if (!Number.isInteger(data.rng) || data.rng < 0 || !Number.isInteger(data.nextId)) return null;

    const fl = { ...DEFAULT_FLAGS, ...flags };
    for (const k of GAME_FLAGS) if (data.flags && k in data.flags) fl[k] = data.flags[k];
    const cycle = createCycle(fl.cycle, c.day, c.t);
    const s = {
      version: STATE_VERSION, flags: fl, seed: data.seed, tick: data.tick | 0, time: (data.tick | 0) * CFG.dt, cycle,
      world: { ...base, tiles, seen, trees, mushrooms },
      player: p, pack: data.pack, chest: data.chest, gear: data.gear, stone: data.stone, zombies: data.zombies, plan: data.plan, loot: data.loot,
      night: data.night, stats: data.stats, score: data.score, bonus: data.bonus, treasure: data.treasure, fast: !!data.fast,
      fainted: !!data.fainted, saidLegend: !!data.saidLegend, nextId: data.nextId, seenKey: data.seenKey ?? null,
      events: [], ended: false, endReason: null, summary: null,
    };
    Object.defineProperty(s, 'rng', { value: createStateRng(rngSeed(data.seed), data.rng), enumerable: false, writable: true });
    return s;
  } catch {
    return null;
  }
}


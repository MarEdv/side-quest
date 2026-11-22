// Small helpers shared by the game modules: the event queue, clamping, the stateful random generator, the pack. Pure.
import { hash2 } from './kit/rng.js';
import { CFG } from './config.js';

const r2 = (n) => Math.round(n * 100) / 100;

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
// Appends an event for this step (state.events is emptied at the start of every step()).
export const emit = (s, ev) => { s.events.push({ ...ev, at: r2(s.time) }); };

// A seeded generator whose state is one counter, so a save can restore it exactly (the kit's mulberry32 keeps its state
// in a closure). Same helpers as the kit's createRng; `n` is the number of draws so far.
export function createStateRng(seed, n = 0) {
  const key = (Number(seed) >>> 0) || 0x9e3779b9;
  let i = n >>> 0;
  const next = () => hash2(i++, 0x2f6e, key);
  return {
    next,
    range: (lo, hi) => lo + next() * (hi - lo),
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    chance: (p) => next() < p,
    get n() { return i; },
  };
}

export const emptyItems = () => Object.fromEntries(CFG.items.map((k) => [k, 0]));

// Adds n of an item to the pack; the rock is capped (CFG.packCap). Returns how many were taken.
export function addPack(s, item, n = 1) {
  const cap = CFG.packCap[item] ?? Infinity;
  const take = Math.max(0, Math.min(n, cap - s.pack[item]));
  s.pack[item] += take;
  return take;
}

export const gemValue = (items) => CFG.gemItems.reduce((v, k) => v + (items[k] || 0) * CFG.gems[k.toUpperCase()], 0);

// Damage to the player: scaled by the difficulty (already in `amount` for zombies), reduced by the armour; a short grace
// period follows. Returns the hit points lost (0 while the grace lasts). The game turns hp <= 0 into fainting.
export function hurt(s, amount, source, floor = 0) {
  const p = s.player;
  if (p.iframes > 0 || s.ended) return 0;
  const lost = Math.max(1, Math.round(amount * (1 - CFG.armour[s.gear.armour])));
  p.hp = Math.max(floor, p.hp - lost);
  p.iframes = CFG.player.iframes;
  p.hurtT = 0.3;
  emit(s, { type: 'hurt', amount: lost, source, hp: p.hp });
  return lost;
}

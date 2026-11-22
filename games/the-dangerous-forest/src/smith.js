// The smith (SM-1..SM-4, pure): the chest, the recipes, who may make what, hints and the smith's lines.
// Gear lives in state.gear = { pick: 0..3, weapon: 0..3, armour: 0..3, lantern: 1..3, key: false }; the pack (what the
// player carries) in state.pack and the chest in state.chest, both { item: count } over CFG.items. Potions and ladders
// are kit: state.player.potions / .ladders (not part of the pack, so fainting does not lose them).
import { CFG } from './config.js';
import { emit, emptyItems } from './core.js';

const RECIPES = new Map(CFG.recipes.map((r) => [r.id, r]));
export const recipe = (id) => RECIPES.get(id) || null;

// The gear line value a recipe raises (lantern starts at level 1, the rest at 0).
const LINES = { pick: 'pick', weapon: 'weapon', armour: 'armour', lantern: 'lantern' };

export const isOwned = (s, r) => (r.line === 'key' ? s.gear.key : LINES[r.line] ? s.gear[LINES[r.line]] >= r.tier : false);

// What is missing from the chest for a recipe: { item: n } (empty when affordable).
export function missingFor(s, r) {
  const out = {};
  for (const [item, n] of Object.entries(r.cost)) if (s.chest[item] < n) out[item] = n - s.chest[item];
  return out;
}

// { ok, reason } with reason 'unknown' | 'owned' | 'locked' (an earlier tier is still missing) | 'missing' (+ `missing`).
export function canMake(s, id) {
  const r = recipe(id);
  if (!r) return { ok: false, reason: 'unknown' };
  if (isOwned(s, r)) return { ok: false, reason: 'owned' };
  const line = LINES[r.line];
  if (line && s.gear[line] + 1 < r.tier) return { ok: false, reason: 'locked' };
  const missing = missingFor(s, r);
  if (Object.keys(missing).length) return { ok: false, reason: 'missing', missing };
  return { ok: true, reason: null };
}

// Makes it: takes the cost from the chest, raises the gear or fills the kit. Returns true when made.
export function make(s, id) {
  if (!canMake(s, id).ok) return false;
  const r = recipe(id);
  for (const [item, n] of Object.entries(r.cost)) s.chest[item] -= n;
  if (LINES[r.line]) s.gear[LINES[r.line]] = r.tier;
  else if (r.line === 'key') s.gear.key = true;
  else if (r.line === 'ladders') s.player.ladders += CFG.mine.ladderGive;
  else if (r.line === 'potion') s.player.potions += 1;
  emit(s, { type: 'craft', id });
  if (r.line === 'key') emit(s, { type: 'keyMade' });
  return true;
}

// The recipes for the smith's panel, in config order: { id, line, tier, cost, status, missing } where status is
// 'owned' | 'locked' | 'missing' | 'ready'.
export function recipeList(s) {
  return CFG.recipes.map((r) => {
    const c = canMake(s, r.id);
    return { id: r.id, line: r.line, tier: r.tier, cost: { ...r.cost }, status: c.ok ? 'ready' : c.reason, missing: c.missing || {} };
  });
}

// SM-1: everything the player carries goes into the chest. Returns what was moved ({} when nothing).
export function bankPack(s) {
  const moved = {};
  for (const item of CFG.items) {
    if (s.pack[item] > 0) { moved[item] = s.pack[item]; s.chest[item] += s.pack[item]; s.pack[item] = 0; }
  }
  if (Object.keys(moved).length) emit(s, { type: 'bank', items: moved });
  return moved;
}

export const packCount = (pack) => CFG.items.reduce((n, k) => n + pack[k], 0);

// The next recipe of the priority list that is not made yet (SM-4 hints), or null.
export function nextRecipe(s) {
  for (const id of CFG.priority) if (!isOwned(s, recipe(id))) return id;
  return null;
}

// Where the vault door is from the player: 'dirLeft' | 'dirRight' | 'dirDown' (the i18n key), shown once the key exists.
export function doorDir(s) {
  const dx = s.world.vault.doorX - (s.player.mode === 'mine' ? s.player.x : Math.floor(s.player.x));
  return dx < -1 ? 'dirLeft' : dx > 1 ? 'dirRight' : 'dirDown';
}

// A line for the smith to say: { key, vars } (i18n keys). Day 1 morning the legend, then a hint for the next upgrade, the
// door once the key is made.
export function smithLine(s) {
  if (s.cycle.phase === 'night') return { key: 'smithNight' };
  if (s.gear.key) return { key: 'smithKeyDoor', dirKey: doorDir(s) };
  if (s.cycle.day === 1 && !s.saidLegend) { s.saidLegend = true; return { key: 'smithLegend' }; }
  const next = nextRecipe(s);
  return next ? { key: `smithHint_${next}` } : { key: 'smithDone' };
}

export const newChest = emptyItems;

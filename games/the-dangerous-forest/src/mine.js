// Moving in the mine, tile by tile (MI-1..MI-6, pure): walk, fall, climb, dig, ladders, the light and leaving by the shaft.
// The player's tile is (player.x, player.y) (integers, y = row, 0 at the top); a move in progress is player.move =
// { fx, fy, t, dur, kind: 'walk' | 'fall' | 'climb' } and the position has already changed to the target tile, so the
// renderer draws lerp(from, to, t / dur). New moves start only when the last one is finished.
// Climbing: the flag `climb` = 'walls' lets the player hang on and climb wherever a solid tile is beside them (or on a
// ladder), 'ladders' only on ladders; with nothing to hold on to the player falls (player.climbing is true while hanging).
import { CFG, TILE } from './config.js';
import { emit, addPack } from './core.js';
import { hash2 } from './kit/rng.js';
import { tileAt, setTile, isSolidKind, isUndiggable, isGem, isOre, itemOfTile, layerAt, MINE_W } from './world.js';

const M = CFG.mine;
const DT = CFG.dt;
const solid = (s, x, y) => isSolidKind(tileAt(s.world, x, y));

export const lanternRadius = (s) => M.lantern[s.gear.lantern - 1] ?? M.lantern[0];

// Position to draw, as floats: the tile, or between the last tile and this one while a move is in progress.
export function drawPos(p) {
  if (!p.move) return { x: p.x, y: p.y };
  const k = Math.min(1, p.move.t / p.move.dur);
  return { x: p.move.fx + (p.x - p.move.fx) * k, y: p.move.fy + (p.y - p.move.fy) * k };
}

// What digging a tile needs: { ok, time, need, reason } with reason 'bedrock' | 'vault' | 'locked' | 'hard'.
export function digInfo(s, x, y) {
  const kind = tileAt(s.world, x, y);
  if (kind === TILE.DOOR) return s.gear.key ? { ok: true, time: CFG.dig.door, need: 0 } : { ok: false, reason: 'locked' };
  if (isUndiggable(kind)) return { ok: false, reason: kind === TILE.VAULT ? 'vault' : 'bedrock' };
  const layer = layerAt(y), need = Math.min(layer, 3);
  if (s.gear.pick < need) return { ok: false, reason: 'hard', need };
  const base = CFG.dig.base[CFG.world.layers[Math.min(layer, 3)].name];
  const time = base * CFG.dig.tierMult ** (s.gear.pick - need) * (isGem(kind) ? CFG.dig.gem : isOre(kind) ? CFG.dig.ore : 1);
  return { ok: true, time, need };
}

// Marks the tiles inside the lantern's circle as seen (kept dimly visible later). Only redone when something changed.
function reveal(s) {
  const p = s.player, r = lanternRadius(s), key = `${p.x},${p.y},${r}`;
  if (s.seenKey === key) return;
  s.seenKey = key;
  const w = s.world, r2 = r * r + 0.25;
  for (let y = Math.max(0, p.y - Math.ceil(r)); y <= Math.min(w.h - 1, p.y + Math.ceil(r)); y++) {
    for (let x = Math.max(0, p.x - Math.ceil(r)); x <= Math.min(w.w - 1, p.x + Math.ceil(r)); x++) {
      if ((x - p.x) ** 2 + (y - p.y) ** 2 <= r2) w.seen[y * w.w + x] = 1;
    }
  }
}

// True when the tile is inside the lantern's circle now (the renderer draws these bright, other seen tiles dim).
export function isLit(s, x, y) {
  const p = s.player, r = lanternRadius(s);
  return (x - p.x) ** 2 + (y - p.y) ** 2 <= r * r + 0.25;
}

export function enterMine(s) {
  const p = s.player;
  p.mode = 'mine'; p.x = CFG.world.camp.entranceX; p.y = 0; p.vx = 0; p.vy = 0;
  p.move = null; p.dig = null; p.fall = 0; p.climbing = true; p.recall = 0;
  s.seenKey = null;
  reveal(s);
  emit(s, { type: 'enter' });
}

export function leaveMine(s) {
  const p = s.player;
  p.mode = 'surface'; p.x = CFG.world.camp.entranceX + 0.5; p.y = 0; p.vx = 0; p.vy = 0;
  p.move = null; p.dig = null; p.fall = 0; p.climbing = false; p.recall = 0;
  emit(s, { type: 'leave' });
}

function startMove(s, dx, dy, kind) {
  const p = s.player;
  p.move = { fx: p.x, fy: p.y, t: 0, dur: 1 / M[kind], kind };
  p.x += dx; p.y += dy;
  if (p.y > s.stats.deepest) s.stats.deepest = p.y;
}

function hint(s, type, ev) {
  const p = s.player;
  if (p.hintCd > 0) return;
  p.hintCd = CFG.dig.hintEvery;
  emit(s, { type, ...ev });
}

function land(s) {
  const p = s.player, dist = p.fall;
  p.fall = 0;
  emit(s, { type: 'land', dist });
  if (dist > M.safeFall) {
    const dmg = (dist - M.safeFall) * M.fallDamage;
    p.hp = Math.max(1, p.hp - dmg); // a fall hurts but never faints (the soft rules are for the night)
    p.hurtT = 0.3;
    emit(s, { type: 'hurt', amount: dmg, source: 'fall', hp: p.hp });
  }
}

// Breaks the tile at (tx, ty): loot into the pack, the tile becomes air.
function finishDig(s, tx, ty) {
  const kind = tileAt(s.world, tx, ty);
  setTile(s.world, tx, ty, TILE.AIR);
  s.player.dig = null;
  if (ty === s.player.y && tx !== s.player.x) s.player.hold = M.hold; // digging out of the wall you hang on: keep hanging a moment
  if (kind === TILE.DOOR) { emit(s, { type: 'door', x: tx, y: ty }); return; }
  // ore and gems; the rock gives stone, and so does soil now and then (a loose stone: the first stone pickaxe needs some)
  const loose = kind === TILE.STONE || (kind === TILE.SOIL && hash2(tx, ty, s.seed) < CFG.dig.soilStone);
  const item = itemOfTile(kind), want = item || (loose ? 'stone' : null);
  const got = want ? addPack(s, want, 1) : 0;
  if (isGem(kind)) { s.stats.gems++; emit(s, { type: 'gem', item, x: tx, y: ty }); }
  emit(s, { type: 'dig', x: tx, y: ty, kind, item: got ? want : null, full: !!want && !got });
}

function tryDig(s, tx, ty, prev) {
  const p = s.player, info = digInfo(s, tx, ty);
  if (!info.ok) {
    if (info.reason === 'hard') hint(s, 'tooHard', { x: tx, y: ty, need: info.need });
    else if (info.reason === 'locked') hint(s, 'doorLocked', { x: tx, y: ty });
    else hint(s, 'blocked', { x: tx, y: ty, reason: info.reason });
    return;
  }
  const t = prev && prev.x === tx && prev.y === ty ? prev.t + DT : DT;
  p.dig = { x: tx, y: ty, t, time: info.time };
  if (t + 1e-9 >= info.time) finishDig(s, tx, ty);
}

export function stepMine(s, input) {
  const p = s.player;
  if (p.hintCd > 0) p.hintCd -= DT;
  if (p.hold > 0) p.hold -= DT;
  // a ladder on the tile the player is on or moving to, also in the air (an emergency ladder breaks a fall); handled every
  // step, so a press during a move is not lost
  if (input.ladderPressed) {
    if (tileAt(s.world, p.x, p.y) !== TILE.AIR) { /* a ladder or the prize room is already here */ }
    else if (p.ladders <= 0) emit(s, { type: 'noLadders' });
    else { p.ladders--; setTile(s.world, p.x, p.y, TILE.LADDER); emit(s, { type: 'ladder', x: p.x, y: p.y }); }
  }
  if (p.move) {
    p.move.t += DT;
    if (p.move.t + 1e-9 < p.move.dur) return;
    p.move = null;
  }
  const prev = p.dig;
  p.dig = null;
  const walls = s.flags.climb === 'walls';

  reveal(s);

  const here = tileAt(s.world, p.x, p.y);
  const wallBeside = walls && (solid(s, p.x - 1, p.y) || solid(s, p.x + 1, p.y));
  const standing = solid(s, p.x, p.y + 1) || tileAt(s.world, p.x, p.y + 1) === TILE.LADDER;
  const gripped = here === TILE.LADDER || wallBeside || p.hold > 0;
  p.climbing = gripped && !standing; // hanging on a ladder or the rock: the renderer draws the climbing pose

  if (!standing && !gripped) { // nothing to hold on to: fall
    p.fall++;
    startMove(s, 0, 1, 'fall');
    return;
  }
  if (p.fall > 0) land(s);

  const dir = input.left && !input.right ? -1 : input.right && !input.left ? 1 : 0;
  if (dir) {
    p.face = dir;
    if (!solid(s, p.x + dir, p.y)) startMove(s, dir, 0, 'walk');
    else tryDig(s, p.x + dir, p.y, prev);
  } else if (input.down) {
    if (!solid(s, p.x, p.y + 1)) startMove(s, 0, 1, 'climb');
    else tryDig(s, p.x, p.y + 1, prev);
  } else if (input.up) {
    if (p.y === 0 && p.x === CFG.world.camp.entranceX) { leaveMine(s); return; }
    if (solid(s, p.x, p.y - 1)) tryDig(s, p.x, p.y - 1, prev);
    else {
      const gripAbove = tileAt(s.world, p.x, p.y - 1) === TILE.LADDER || (walls && (solid(s, p.x - 1, p.y - 1) || solid(s, p.x + 1, p.y - 1)));
      if (here === TILE.LADDER || wallBeside || gripAbove) startMove(s, 0, -1, 'climb');
    }
  }
}

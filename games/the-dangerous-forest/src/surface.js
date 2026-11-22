// Free movement on the forest floor (FO-1..FO-3, pure): walk, jump, attack (chop by day, fight at night), mushrooms, loot,
// the way into the mine. Units: tiles, seconds. player.x is the position in tiles (0..96), player.y the height above the
// floor (0 on the ground), so a bigger y is higher up. The player is 0.6 wide and 1.7 tall.
import { CFG } from './config.js';
import { emit, addPack } from './core.js';
import { enterMine } from './mine.js';
import { hitZombies } from './zombies.js';

const C = CFG.player;
const DT = CFG.dt;
const CAMP = CFG.world.camp;

export const inCamp = (p) => p.mode === 'surface' && Math.abs(p.x - CAMP.x) <= CAMP.radius;
export const nearSmith = (p) => p.mode === 'surface' && Math.abs(p.x - CAMP.smithX) <= CAMP.smithRange;
export const weapon = (s) => CFG.weapons[s.gear.weapon];

// The tree a swing in front of the player would hit: the nearest standing tree within the chopping reach.
export function treeInReach(s) {
  const p = s.player, at = p.x + p.face * 0.4;
  let best = null;
  for (const t of s.world.trees) {
    if (t.chopped) continue;
    const d = Math.abs(t.x - at);
    if (d <= CFG.chop.reach && (!best || d < best.d)) best = { t, d };
  }
  return best && best.t;
}

function attack(s) {
  const p = s.player;
  p.cd = CFG.cooldown; p.swing = 0.2;
  emit(s, { type: 'swing', face: p.face });
  if (s.cycle.phase === 'day') {
    const tree = treeInReach(s);
    if (tree) {
      tree.hits++;
      emit(s, { type: 'chop', id: tree.id, hits: tree.hits });
      if (tree.hits >= CFG.chop.hits) {
        tree.chopped = true;
        const n = addPack(s, 'wood', CFG.chop.wood);
        emit(s, { type: 'chopped', id: tree.id, n });
      }
      return;
    }
  }
  hitZombies(s, weapon(s));
}

export function stepSurface(s, input) {
  const p = s.player;
  if (p.cd > 0) p.cd -= DT;
  if (p.swing > 0) p.swing -= DT;
  if (p.hintCd > 0) p.hintCd -= DT;

  const dir = input.left && !input.right ? -1 : input.right && !input.left ? 1 : 0;
  p.vx = dir * C.walk;
  if (dir) p.face = dir;
  if ((input.jump || input.jumpPressed || input.up) && p.y <= 0 && p.vy <= 0) { p.vy = C.jump; emit(s, { type: 'jump' }); }
  p.vy -= C.gravity * DT;
  p.y += p.vy * DT;
  if (p.y <= 0) { if (p.vy < -6) emit(s, { type: 'land', dist: 0 }); p.y = 0; p.vy = 0; }
  p.x = Math.min(C.xMax, Math.max(C.xMin, p.x + p.vx * DT));

  if ((input.attack || input.attackPressed) && p.cd <= 0) attack(s);

  // down at the top of the shaft goes into the mine, unless the stone is over it
  if (input.down && p.y <= 0 && Math.abs(p.x - (CAMP.entranceX + 0.5)) <= C.enterReach) {
    if (s.stone.state === 'open') enterMine(s);
    else if (p.hintCd <= 0) { p.hintCd = CFG.dig.hintEvery; emit(s, { type: 'stoneBlocked' }); }
  }

  // mushrooms (not at night) and loot are picked up by walking over them
  if (p.y < 1) {
    if (s.cycle.phase !== 'night') {
      for (const m of s.world.mushrooms) {
        if (m.present && Math.abs(m.x - p.x) <= C.pickupReach) { m.present = false; addPack(s, 'mushroom', 1); emit(s, { type: 'mushroom', id: m.id }); }
      }
    }
    for (let i = s.loot.length - 1; i >= 0; i--) {
      const l = s.loot[i];
      if (Math.abs(l.x - p.x) <= C.pickupReach) { s.loot.splice(i, 1); addPack(s, l.item, l.n); emit(s, { type: 'loot', item: l.item, n: l.n }); }
    }
  }
}

// The zombies (NI-1..NI-4, pure): planning a night, waking in a tree, dropping, walking, wind-up and hit, being hit and
// pushed back, dying and loot, going back up at dawn.
// A zombie: { id, kind, tree, x, y, face, phase, t, hp, maxHp, dmg, kv, stun, vy, landX, hurtT } where y is the height above
// the floor. Phases: 'eyes' (glowing in the canopy), 'drop' (falling), 'walk', 'windup' (about to hit: draw it raised),
// 'recover' (after a blow), 'retreat' (walking back to its tree at dawn), 'climb' (going up it). A zombie leaves the list
// when it dies ('kill' event) or has climbed up ('gone').
import { CFG } from './config.js';
import { emit, hurt } from './core.js';

const Z = CFG.zombie;
const DT = CFG.dt;

export const diffOf = (s) => CFG.difficulty[s.flags.difficulty] || CFG.difficulty.normal;

// How many zombies night n brings, and a list of kinds for them (NI-2).
export function nightCount(n, difficulty = 'normal') {
  const d = CFG.difficulty[difficulty] || CFG.difficulty.normal;
  return Math.max(1, Math.round((Z.base + Z.perNight * (n - 1)) * d.count));
}

export function nightKinds(n, count, rng) {
  const mix = Z.mix[Math.min(n, Z.mix.length) - 1];
  const kinds = [];
  for (let i = 0; i < count; i++) {
    const r = rng.next();
    kinds.push(r < mix[0] ? 'walker' : r < mix[0] + mix[1] ? 'runner' : 'brute');
  }
  if (n >= 3) {
    let have = kinds.filter((k) => k === 'brute').length;
    for (let i = count - 1; i >= 0 && have < Z.minBrutes; i--) if (kinds[i] !== 'brute') { kinds[i] = 'brute'; have++; }
  }
  return kinds;
}

// Dusk: decide tonight's zombies and the trees they sleep in. They wake one by one after dark: plan = [{ kind, tree, at }]
// with `at` in seconds since night fell. Trees show glowing eyes while one of their zombies is still to wake (`eyes`).
export function planNight(s) {
  const n = s.cycle.day, rng = s.rng;
  const count = nightCount(n, s.flags.difficulty);
  const kinds = nightKinds(n, count, rng);
  const span = Math.max(1, s.cycle.len.night * Z.wakeSpread - Z.wakeStart);
  s.plan = kinds.map((kind, i) => ({
    id: s.nextId++, kind, tree: rng.int(0, s.world.trees.length - 1),
    at: Z.wakeStart + (count === 1 ? 0 : (i / (count - 1)) * span) + rng.range(-0.4, 0.4) * Math.min(1, span / count),
  })).sort((a, b) => a.at - b.at);
  s.night = { n, count, skipped: false };
  emit(s, { type: 'plan', n, count });
}

// Number of zombies still to wake in a tree (for the eyes drawn in its canopy at dusk and night).
export const eyesIn = (s, treeId) => s.plan.filter((p) => p.tree === treeId).length + s.zombies.filter((z) => z.tree === treeId && z.phase === 'eyes').length;

function wake(s, pl) {
  const tree = s.world.trees[pl.tree], k = Z.kinds[pl.kind], n = s.night.n;
  const hp = Math.round(k.hp * (1 + Z.hpPerNight * Math.max(0, n - 1)));
  const z = {
    id: pl.id, kind: pl.kind, tree: tree.id, x: tree.x, y: tree.h, face: 1, phase: 'eyes', t: 0, hp, maxHp: hp,
    dmg: k.dmg * diffOf(s).damage, kv: 0, stun: 0, vy: 0, landX: tree.x, hurtT: 0,
  };
  s.zombies.push(z);
  emit(s, { type: 'wake', id: z.id, kind: z.kind, tree: tree.id, x: tree.x });
}

// The player hits every zombie in front of them within the weapon's reach (cleaving); returns how many were hit.
export function hitZombies(s, w) {
  const p = s.player;
  let n = 0;
  for (const z of s.zombies) {
    if (z.phase === 'eyes' || z.phase === 'climb' || z.y > 1.5) continue;
    const d = (z.x - p.x) * p.face;
    if (d < -0.15 || d > w.reach + 0.25) continue;
    z.hp -= w.dmg; z.hurtT = 0.15; n++;
    const k = Z.kinds[z.kind];
    emit(s, { type: 'hit', id: z.id, kind: z.kind, dmg: w.dmg, x: z.x, hp: Math.max(0, z.hp) });
    if (z.hp <= 0) continue;
    z.kv = p.face * w.knock * k.knock * Z.knockDecay;
    // a walker or runner is staggered by a hit (a blow in the making is cancelled only by a strong weapon); a brute never is
    if (z.kind !== 'brute' && (z.phase === 'walk' || z.phase === 'recover' || (z.phase === 'windup' && w.dmg >= Z.interruptDmg))) { z.stun = Z.stun; z.phase = 'walk'; }
  }
  if (n) killDead(s);
  return n;
}

function killDead(s) {
  for (let i = s.zombies.length - 1; i >= 0; i--) {
    const z = s.zombies[i];
    if (z.hp > 0) continue;
    s.zombies.splice(i, 1);
    s.stats.kills++;
    const k = Z.kinds[z.kind];
    const teeth = s.rng.int(k.teeth[0], k.teeth[1]);
    s.loot.push({ id: s.nextId++, x: z.x, item: 'teeth', n: teeth });
    if (k.heart) s.loot.push({ id: s.nextId++, x: z.x + 0.5, item: 'heart', n: k.heart });
    emit(s, { type: 'kill', id: z.id, kind: z.kind, x: z.x, teeth, heart: k.heart });
  }
}

// Dawn: the zombies still about walk back to their trees; the ones not yet awake are dropped.
export function retreatAll(s) {
  s.plan = [];
  s.zombies = s.zombies.filter((z) => z.phase !== 'eyes');
  for (const z of s.zombies) { z.phase = 'retreat'; z.stun = 0; z.kv = 0; }
}

// The player fainted: the rest of the night passes without them; the zombies lose interest.
export function clearAll(s) {
  s.plan = [];
  s.zombies = [];
}

export function stepZombies(s) {
  const p = s.player;
  const night = s.cycle.phase === 'night';
  const clock = s.cycle.t - s.cycle.len.day;
  while (night && s.plan.length && s.plan[0].at <= clock) wake(s, s.plan.shift());

  const hunt = p.mode === 'surface';
  // closest to the player first, so a zombie queues behind the one in front
  const order = [...s.zombies].sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x));
  for (const z of order) {
    const k = Z.kinds[z.kind];
    if (z.hurtT > 0) z.hurtT -= DT;
    if (z.kv) { z.x += z.kv * DT; z.kv *= Math.exp(-Z.knockDecay * DT); if (Math.abs(z.kv) < 0.05) z.kv = 0; }
    if (z.stun > 0) { z.stun -= DT; continue; }
    const dx = p.x - z.x;
    switch (z.phase) {
      case 'eyes':
        z.t += DT;
        if (z.t >= Z.eyes) {
          z.phase = 'drop'; z.t = 0; z.vy = 0;
          z.landX = p.mode === 'surface' ? z.x + Math.max(-1.5, Math.min(1.5, dx)) : z.x;
          z.face = z.landX >= z.x ? 1 : -1;
          emit(s, { type: 'drop', id: z.id, kind: z.kind, x: z.x, landX: z.landX });
        }
        break;
      case 'drop': {
        z.vy -= Z.gravity * DT;
        z.y += z.vy * DT;
        z.x += (z.landX - z.x) * Math.min(1, DT * 6);
        if (z.y <= 0) {
          z.y = 0; z.vy = 0; z.x = z.landX; z.phase = 'walk'; z.t = 0;
          emit(s, { type: 'land', id: z.id, x: z.x, zombie: true });
          if (hunt && Math.abs(p.x - z.x) <= Z.dropReach && p.y < 1) {
            if (hurt(s, Z.dropDamage * diffOf(s).damage, 'drop')) emit(s, { type: 'stomp', id: z.id });
          }
        }
        break;
      }
      case 'walk': {
        if (!hunt) break;
        z.face = dx >= 0 ? 1 : -1;
        if (Math.abs(dx) <= Z.reach) { z.phase = 'windup'; z.t = 0; emit(s, { type: 'windup', id: z.id, kind: z.kind }); break; }
        let nx = z.x + z.face * k.speed * DT;
        for (const o of order) { // do not walk into a zombie that is closer to the player on this side
          if (o === z || o.y > 0.5) continue;
          if (Math.abs(o.x - p.x) < Math.abs(nx - p.x) && Math.abs(o.x - nx) < Z.separation) { nx = z.x; break; }
        }
        z.x = nx;
        break;
      }
      case 'windup':
        z.t += DT;
        if (z.t >= k.windup) {
          const close = Math.abs(p.x - z.x) <= Z.hitReach && p.y < Z.hitHeight && hunt;
          emit(s, { type: 'swipe', id: z.id, hit: close });
          if (close) hurt(s, z.dmg, 'zombie');
          z.phase = 'recover'; z.t = 0;
        }
        break;
      case 'recover':
        z.t += DT;
        if (z.t >= k.recover) { z.phase = 'walk'; z.t = 0; }
        break;
      case 'retreat': {
        const tree = s.world.trees[z.tree];
        const d = tree.x - z.x;
        if (Math.abs(d) <= 0.2) { z.phase = 'climb'; z.t = 0; z.x = tree.x; } else { z.face = d > 0 ? 1 : -1; z.x += z.face * Math.max(k.speed, Z.retreatSpeed) * DT; }
        break;
      }
      case 'climb': {
        z.t += DT;
        z.y = s.world.trees[z.tree].h * Math.min(1, z.t / Z.climb);
        if (z.t >= Z.climb) { z.dead = true; emit(s, { type: 'gone', id: z.id }); }
        break;
      }
      default:
    }
    z.x = Math.min(CFG.world.surfaceW - 0.5, Math.max(0.5, z.x));
  }
  if (s.zombies.some((z) => z.dead)) s.zombies = s.zombies.filter((z) => !z.dead);
}

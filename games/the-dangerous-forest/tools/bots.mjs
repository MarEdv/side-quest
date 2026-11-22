// Balance bots (V-7, D10+): they read the game state and return an input object each step, like a player would; at the smith's
// they call make() (the panel's action). Kinds:
//   idle   stays at the camp and does nothing.
//   sloppy digs and fights without care: sees little, plans seldom, wastes time, does not step back from wind-ups, leaves
//          the mine late (and sometimes gets locked in), crafts only now and then.
//   good   by day chops wood and picks mushrooms if short, then digs a shaft and tunnels along the layers for what the next
//          recipes need, crafts in priority order towards the vault key, recalls before dusk; at night fights near the camp
//          (faces the nearest zombie, attacks, steps back from wind-ups, dodges landings, drinks a potion when low); once the
//          key is made it digs to the vault door.
import { CFG, TILE } from '../src/config.js';
import { tileAt, isSolidKind, MINE_W, MINE_H } from '../src/world.js';
import { digInfo } from '../src/mine.js';
import { canMake, make, recipe, isOwned } from '../src/smith.js';
import { untilNight } from '../src/cycle.js';
import { createRng } from '../src/kit/rng.js';

export const BOT_KINDS = ['idle', 'sloppy', 'good'];

const CAMP = CFG.world.camp, Z = CFG.zombie, M = CFG.mine;
const PROFILES = {
  good: { sense: 7, replan: 40, stepBack: true, dodge: true, reaction: 0.3, dodgeChance: 0.6, recallBefore: 25, potionHp: 45, craftSkip: 0, wood: 9, chase: 4, mistakes: 0, slack: 0 },
  sloppy: { sense: 4, replan: 140, stepBack: false, dodge: false, reaction: 0.5, recallBefore: [1, 30], potionHp: 20, craftSkip: 0.35, wood: 5, chase: 6, mistakes: 0.02, slack: 0.25 },
};
const MINED = ['stone', 'iron', 'amethyst', 'topaz', 'emerald', 'sapphire', 'ruby', 'diamond'];
const TILE_ITEM = { [TILE.IRON]: 'iron', [TILE.AMETHYST]: 'amethyst', [TILE.TOPAZ]: 'topaz', [TILE.EMERALD]: 'emerald', [TILE.SAPPHIRE]: 'sapphire', [TILE.RUBY]: 'ruby', [TILE.DIAMOND]: 'diamond', [TILE.STONE]: 'stone' };

const have = (s, item) => s.chest[item] + s.pack[item];

// What the next few unmade recipes still need: { item: n }.
export function needs(s, take = 3) {
  const need = {};
  let n = 0;
  for (const id of CFG.priority) {
    const r = recipe(id);
    if (isOwned(s, r)) continue;
    for (const [item, c] of Object.entries(r.cost)) need[item] = (need[item] || 0) + c;
    if (++n >= take) break;
  }
  const out = {};
  for (const [item, c] of Object.entries(need)) if (c - have(s, item) > 0) out[item] = c - have(s, item);
  return out;
}

// ---------------------------------------------------------------- the mine: Dijkstra over tiles, digging as it goes

const NODES = MINE_W * MINE_H;
const dist = new Float64Array(NODES), prev = new Int32Array(NODES), done = new Uint8Array(NODES);

class Heap {
  constructor() { this.k = []; this.v = []; }
  push(key, val) {
    const { k, v } = this; let i = k.length; k.push(key); v.push(val);
    while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; }
    k[i] = key; v[i] = val;
  }
  pop() {
    const { k, v } = this; const top = v[0], lk = k.pop(), lv = v.pop(), n = k.length;
    if (n) {
      let i = 0;
      for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= lk) break; k[i] = k[c]; v[i] = v[c]; i = c; }
      k[i] = lk; v[i] = lv;
    }
    return top;
  }
  get size() { return this.k.length; }
}

const solidAt = (s, x, y) => isSolidKind(tileAt(s.world, x, y));
function gripFor(s, x, y) { // may the player climb from (x, y) up into (x, y - 1)?  (mirrors mine.js)
  if (tileAt(s.world, x, y) === TILE.LADDER || tileAt(s.world, x, y - 1) === TILE.LADDER) return true;
  return s.flags.climb === 'walls' && (solidAt(s, x - 1, y) || solidAt(s, x + 1, y) || solidAt(s, x - 1, y - 1) || solidAt(s, x + 1, y - 1));
}

// Nothing to stand or hold on to at (x, y): the player falls through it, so a path may only go straight down from here.
function unsupported(s, x, y) {
  if (solidAt(s, x, y + 1) || tileAt(s.world, x, y + 1) === TILE.LADDER || tileAt(s.world, x, y) === TILE.LADDER) return false;
  return !(s.flags.climb === 'walls' && (solidAt(s, x - 1, y) || solidAt(s, x + 1, y)));
}

// Cost in seconds of entering the tile (x, y) from a neighbour by a move of kind 'h' | 'down' | 'up'; Infinity when it cannot be.
function enterCost(s, x, y, kind) {
  if (x < 1 || x >= MINE_W - 1 || y < 0 || y >= MINE_H - 2) return Infinity;
  const t = tileAt(s.world, x, y);
  const mv = kind === 'h' ? 1 / M.walk : kind === 'down' ? 1 / M.climb : 1 / M.climb;
  if (!isSolidKind(t)) return mv;
  const info = digInfo(s, x, y);
  return info.ok ? info.time + mv : Infinity;
}

// The cheapest way from the player's tile to the nearest of `goals` (a Set of node ids): returns the list of tiles
// [{x, y}, ...] after the player's own, or null. `limit` caps the cost in seconds.
export function plan(s, goals, limit = 120) {
  const p = s.player;
  dist.fill(Infinity); done.fill(0);
  const heap = new Heap();
  const start = p.y * MINE_W + p.x;
  dist[start] = 0; prev[start] = -1; heap.push(0, start);
  while (heap.size) {
    const u = heap.pop();
    if (done[u]) continue;
    done[u] = 1;
    if (goals.has(u)) {
      const path = [];
      for (let n = u; n !== start; n = prev[n]) path.push({ x: n % MINE_W, y: (n / MINE_W) | 0 });
      return path.reverse();
    }
    const x = u % MINE_W, y = (u / MINE_W) | 0, d = dist[u];
    if (d > limit) break;
    const relax = (nx, ny, c) => {
      if (c === Infinity) return;
      const v = ny * MINE_W + nx;
      if (d + c < dist[v]) { dist[v] = d + c; prev[v] = u; heap.push(d + c, v); }
    };
    if (unsupported(s, x, y)) { relax(x, y + 1, enterCost(s, x, y + 1, 'down') - 1 / M.climb + 1 / M.fall + 0.3); continue; }
    relax(x - 1, y, enterCost(s, x - 1, y, 'h'));
    relax(x + 1, y, enterCost(s, x + 1, y, 'h'));
    relax(x, y + 1, enterCost(s, x, y + 1, 'down'));
    if (y > 0) {
      const up = enterCost(s, x, y - 1, 'up');
      if (isSolidKind(tileAt(s.world, x, y - 1)) || gripFor(s, x, y)) relax(x, y - 1, up);
      else if (s.flags.climb === 'ladders' && s.player.ladders > 0) relax(x, y - 1, up + 0.4);
    }
  }
  return null;
}

// Tiles within `r` of the player that hold something wanted: a Set of node ids.
function candidates(s, want, r) {
  const p = s.player, out = new Set();
  for (let y = Math.max(0, p.y - r); y <= Math.min(MINE_H - 1, p.y + r); y++) {
    for (let x = Math.max(1, p.x - r); x <= Math.min(MINE_W - 2, p.x + r); x++) {
      const item = TILE_ITEM[tileAt(s.world, x, y)];
      if (item && want[item] > 0 && digInfo(s, x, y).ok) out.add(y * MINE_W + x);
    }
  }
  return out;
}

// ---------------------------------------------------------------- the bot

export function createBot(kind, seed = 1, options = {}) {
  if (kind === 'idle') return () => ({});
  const prof = { ...PROFILES[kind], ...options };
  const rng = createRng((seed * 7919 + 13) >>> 0);
  const b = {
    path: null, goalKey: '', age: 0, lane: 0, dir: 1, wp: null, lastPos: '', stuck: 0, tripEnd: null, craftedAt: -1, plan: 'start',
    thinkAt: 0, chopTree: null, recallBefore: Array.isArray(prof.recallBefore) ? rng.range(prof.recallBefore[0], prof.recallBefore[1]) : prof.recallBefore,
    pause: 0, lastDay: 0, target: null,
  };

  // ---- the smith
  function craft(s) {
    if (b.craftedAt === s.tick) return;
    b.craftedAt = s.tick;
    for (const id of CFG.priority) if (canMake(s, id).ok && !(prof.craftSkip && rng.chance(prof.craftSkip))) make(s, id);
    // kit: potions from mushrooms, ladders when climbing needs them
    while (s.player.potions < 4 && canMake(s, 'potion').ok) make(s, 'potion');
    if (s.flags.climb === 'ladders') while (s.player.ladders < 12 && canMake(s, 'ladders').ok && have(s, 'wood') >= 2) make(s, 'ladders');
  }

  // ---- the forest by day
  function wantWood(s) {
    const n = needs(s, 4);
    return Math.max(0, (n.wood || 0) - s.pack.wood);
  }
  function chopTrip(s) {
    const p = s.player;
    let tree = b.chopTree && !b.chopTree.chopped ? b.chopTree : null;
    if (!tree) {
      let best = null;
      for (const t of s.world.trees) if (!t.chopped && (!best || Math.abs(t.x - p.x) < Math.abs(best.x - p.x))) best = t;
      tree = b.chopTree = best;
    }
    if (!tree) return null;
    const side = tree.x < p.x ? 1 : -1; // stand on the camp side... any side works; stand next to the tree facing it
    const stand = tree.x + side * 0.7, face = side === 1 ? -1 : 1;
    if (Math.abs(p.x - stand) > 0.25) return p.x < stand ? { right: true } : { left: true };
    if (p.face !== face) return face > 0 ? { right: true } : { left: true };
    return { attack: true };
  }
  function nearestMushroom(s, within) {
    let best = null;
    for (const m of s.world.mushrooms) if (m.present && Math.abs(m.x - s.player.x) <= within && (!best || Math.abs(m.x - s.player.x) < Math.abs(best.x - s.player.x))) best = m;
    return best;
  }
  const goTo = (p, x, tol = 0.2) => (p.x < x - tol ? { right: true } : p.x > x + tol ? { left: true } : null);

  // ---- the mine
  function followPath(s) {
    const p = s.player, nxt = b.path && b.path[0];
    if (!nxt) return null;
    if (nxt.x === p.x && nxt.y === p.y) { b.path.shift(); return followPath(s); }
    if (Math.abs(nxt.x - p.x) + Math.abs(nxt.y - p.y) !== 1) { b.path = null; return null; }
    if (nxt.x < p.x) return { left: true };
    if (nxt.x > p.x) return { right: true };
    if (nxt.y > p.y) return { down: true };
    // up: a ladder first when there is no grip (climb=ladders)
    if (s.flags.climb === 'ladders' && p.ladders > 0 && tileAt(s.world, p.x, p.y) === TILE.AIR && !gripFor(s, p.x, p.y)) return { ladderPressed: true, up: true };
    return { up: true };
  }
  // Exploring when nothing wanted is in sight: sweep a lane of rows through the deepest layer the pickaxe can dig, ten tiles
  // at a time, left to right and back, then the next lane.
  function waypoint(s) {
    const p = s.player;
    const L = CFG.world.layers[Math.min(s.gear.pick, 3)];
    const hi = Math.max(L.y0 + 3, 8), span = Math.max(1, L.y1 - hi - 1);
    if (b.wp && b.wp.layer !== L.name) b.wp = null;
    if (!b.wp || Math.abs(p.x - b.wp.x) <= 1) {
      const lane = b.lane;
      let x = (b.wp ? b.wp.x : p.x) + b.dir * 10;
      if (x > 88 || x < 7) { b.dir = -b.dir; b.lane++; x = Math.min(88, Math.max(7, x)); }
      b.wp = { x, y: Math.min(L.y1 - 1, hi + ((lane * 7) % span)), layer: L.name };
    }
    return b.wp;
  }
  function mine(s) {
    const p = s.player;
    const pos = `${p.x},${p.y}`;
    b.stuck = pos === b.lastPos ? b.stuck + 1 : 0; b.lastPos = pos;
    // the key is made: go through the vault door
    if (s.gear.key) {
      const v = s.world.vault, goal = new Set([(v.roomY0) * MINE_W + v.doorX]);
      if (b.goalKey !== 'door' || !b.path || b.age++ > 600) { b.path = plan(s, goal, 400); b.goalKey = 'door'; b.age = 0; }
      return b.path ? followPath(s) : null;
    }
    const want = needs(s, 3);
    for (const k of Object.keys(want)) if (!MINED.includes(k)) delete want[k];
    // diamonds count as soon as the gem pickaxe is made (the key needs one)
    if (s.gear.pick >= 3 && have(s, 'diamond') < 1) want.diamond = 1;
    // commit to a wanted tile until it is dug (so the bot does not dither at the edge of what it can see)
    if (b.target != null) {
      const item = TILE_ITEM[tileAt(s.world, b.target % MINE_W, (b.target / MINE_W) | 0)];
      if (!item || !(want[item] > 0)) { b.target = null; b.path = null; }
    }
    if (b.stuck > 90) { b.target = null; b.path = null; b.stuck = 0; b.wp = null; b.lane++; }
    if (b.target == null && (!b.path || b.path.length === 0 || b.age++ > prof.replan)) {
      b.age = 0;
      const goals = Object.keys(want).length ? candidates(s, want, prof.sense) : new Set();
      let path = goals.size ? plan(s, goals, 150) : null;
      if (path && path.length) { const last = path[path.length - 1]; b.target = last.y * MINE_W + last.x; b.goalKey = 'item'; } else {
        const w = waypoint(s);
        path = plan(s, new Set([w.y * MINE_W + w.x]), 150);
        b.goalKey = 'wp';
        if (!path) { b.wp = null; b.lane++; return {}; }
      }
      b.path = path;
    }
    if (b.target != null && (!b.path || b.path.length === 0)) { b.path = plan(s, new Set([b.target]), 150); if (!b.path) b.target = null; }
    return followPath(s);
  }

  // ---- the night
  function fight(s) {
    const p = s.player, w = CFG.weapons[s.gear.weapon], R = w.reach + 0.25;
    const inp = {};
    if (p.hp < prof.potionHp && p.potions > 0) inp.potionPressed = true;
    const live = s.zombies.filter((z) => z.phase !== 'eyes' && z.phase !== 'climb' && z.phase !== 'retreat');
    let near = null;
    for (const z of live) if (z.y < 1.5 && (!near || Math.abs(z.x - p.x) < Math.abs(near.x - p.x))) near = z;
    if (prof.dodge) {
      for (const z of live) if (z.phase === 'drop' && Math.abs(z.landX - p.x) < 1.3) { inp[z.landX >= p.x ? 'left' : 'right'] = true; return inp; }
    }
    if (!near) {
      // pick up loot nearby, otherwise wait at the camp
      let loot = null;
      for (const l of s.loot) if (Math.abs(l.x - p.x) < 12 && (!loot || Math.abs(l.x - p.x) < Math.abs(loot.x - p.x))) loot = l;
      const target = loot ? loot.x : CAMP.x;
      const mv = goTo(p, target, loot ? 0.3 : 2.5);
      return mv ? { ...inp, ...mv } : inp;
    }
    const d = near.x - p.x, ad = Math.abs(d), dir = d >= 0 ? 1 : -1;
    if (near.phase === 'windup') { // a human does not always manage to step back in time: roll once per wind-up
      if (b.rollId !== near.id || near.t < b.rollT) b.rollOk = rng.chance(prof.dodgeChance ?? 1);
      b.rollId = near.id; b.rollT = near.t;
      if (prof.stepBack && b.rollOk && near.t >= prof.reaction && ad <= Z.hitReach + 0.35) { inp[dir > 0 ? 'left' : 'right'] = true; return inp; }
    }
    if (p.face !== dir) { inp[dir > 0 ? 'right' : 'left'] = true; return inp; }
    if (ad <= R) { if (p.cd <= 0) inp.attack = true; return inp; }
    if (ad < prof.chase) inp[dir > 0 ? 'right' : 'left'] = true;
    else { const mv = goTo(p, CAMP.x, 2.5); if (mv) Object.assign(inp, mv); }
    return inp;
  }

  // ---- the day above ground
  function day(s) {
    const p = s.player, left = untilNight(s.cycle);
    if (s.cycle.day !== b.lastDay) { b.lastDay = s.cycle.day; b.tripEnd = null; b.recallBefore = Array.isArray(prof.recallBefore) ? rng.range(prof.recallBefore[0], prof.recallBefore[1]) : prof.recallBefore; }
    const inCampZone = Math.abs(p.x - CAMP.x) <= CAMP.radius;
    if (inCampZone) craft(s);
    if (left < b.recallBefore + 8) { const mv = goTo(p, CAMP.x, 2); return mv || {}; } // dusk is near: stay at the camp
    // wood, then mushrooms, then the mine
    if (wantWood(s) > 0 && left > 45 && s.world.trees.some((t) => !t.chopped)) { if (inCampZone || b.chopTree) { const c = chopTrip(s); if (c) return c; } }
    b.chopTree = null;
    if (p.mushrooms === undefined && have(s, 'mushroom') + s.pack.mushroom < 3 && left > 60) {
      const m = nearestMushroom(s, 14);
      if (m) return goTo(p, m.x, 0.3) || {};
    }
    const mv = goTo(p, CAMP.entranceX + 0.5, 0.3);
    if (mv) return mv;
    return { down: true };
  }

  const debug = options.debug;
  return function bot(s) {
    if (debug) debug(b, s);
    if (s.ended || s.fast) return {};
    const p = s.player, phase = s.cycle.phase;
    if (prof.slack && rng.chance(prof.slack / 60) && b.pause <= 0) b.pause = rng.int(20, 120);
    if (b.pause > 0) { b.pause--; if (p.mode === 'surface' || p.move) return {}; }
    if (p.mode === 'surface') {
      if (phase === 'night') return fight(s);
      return day(s);
    }
    // in the mine
    if (phase !== 'day' || untilNight(s.cycle) < b.recallBefore) return { recallHeld: true };
    if (rng.chance(prof.mistakes) && !p.move) return rng.pick([{ left: true }, { right: true }, { down: true }]);
    return mine(s) || {};
  };
}

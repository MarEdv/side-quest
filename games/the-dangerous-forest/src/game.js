// The game: state, one fixed step, the stone, nightfall, fainting, the prize room, score and the summary (D3..D8, pure).
// Deterministic: createGame(flags, seed) then step(state, input) with a fixed 1/60 s.
//
// State (plain data except `rng`, which is not enumerable; save.js turns it into a counter):
//   version, flags, seed, tick, time (tick / 60), cycle { day, t, phase, len }, world { w, h, tiles, seen, trees, mushrooms,
//   camp, vault }, player, pack, chest, gear, stone { state: 'open' | 'closing' | 'closed' | 'opening', t: 0..1 }, zombies,
//   plan, loot, night { n, count, skipped }, stats { gems, kills, deepest }, score, bonus, treasure, fast (the night passes at
//   8x: shut in or fainted), fainted, saidLegend, nextId, seenKey, events, ended, endReason ('won' | 'forest' | null), summary.
//   player: { mode: 'surface' | 'mine', x, y, vx, vy, face, hp, maxHp, iframes, hurtT, cd, swing, hintCd, hold, move, dig, fall,
//     climbing, recall, potions, ladders } -- surface: x tiles, y height above the floor; mine: integer tile (see mine.js).
// The input: held booleans { left, right, up, down, attack, jump } plus edges { attackPressed, jumpPressed, interactPressed,
// ladderPressed, potionPressed } and { recallHeld }; any of them may be missing.
// Events (all with `type` and `at` seconds, cleared at the start of every step):
//   start | dusk { n? } | night | dawn { day } | stone { state } | lockin | pulled | plan { n, count } | wake { id, kind, tree, x }
//   drop { id, kind, x, landX } | land { dist | id, x, zombie } | windup { id, kind } | swipe { id, hit } | stomp { id }
//   hurt { amount, source: 'zombie' | 'drop' | 'fall', hp } | hit { id, kind, dmg, x, hp } | kill { id, kind, x, teeth, heart }
//   gone { id } | swing { face } | chop { id, hits } | chopped { id, n } | mushroom { id } | loot { item, n } | bank { items }
//   dig { x, y, kind, item, full } | gem { item, x, y } | door { x, y } | tooHard { x, y, need } | doorLocked | blocked { reason }
//   enter | leave | recall | camp { why } | ladder { x, y } | noLadders | potion { hp } | noPotion | stoneBlocked | craft { id }
//   keyMade | smith { line: { key, vars?, dirKey? } } | faint { lost } | win { treasure, bonus } | end { reason, summary } | regrow
import { CFG, TILE, LAYERS, WEAPON_IDS } from './config.js';
import { DEFAULT_FLAGS } from './flags.js';
import { createStateRng, emit, emptyItems, gemValue } from './core.js';
import { createWorld, tileAt, layerAt } from './world.js';
import { createCycle, stepCycle } from './cycle.js';
import { stepMine } from './mine.js';
import { stepSurface, inCamp, nearSmith } from './surface.js';
import { planNight, stepZombies, retreatAll, clearAll } from './zombies.js';
import { bankPack, smithLine, packCount } from './smith.js';

export const STATE_VERSION = 1;
const DT = CFG.dt;
const CAMP = CFG.world.camp;
const rngSeed = (seed) => (seed ^ 0x5bd1e995) >>> 0;

export function createGame(flags = DEFAULT_FLAGS, seed = null) {
  flags = { ...DEFAULT_FLAGS, ...flags };
  seed = seed ?? flags.seed ?? 1;
  const s = {
    version: STATE_VERSION, flags, seed, tick: 0, time: 0,
    cycle: createCycle(flags.cycle), world: createWorld(seed),
    player: {
      mode: 'surface', x: CAMP.arriveX, y: 0, vx: 0, vy: 0, face: 1, hp: CFG.player.hp, maxHp: CFG.player.hp,
      iframes: 0, hurtT: 0, cd: 0, swing: 0, hintCd: 0, hold: 0, move: null, dig: null, fall: 0, climbing: false, recall: 0,
      potions: 0, ladders: 0,
    },
    pack: emptyItems(), chest: emptyItems(), gear: { pick: 0, weapon: 0, armour: 0, lantern: 1, key: false },
    stone: { state: 'open', t: 0 },
    zombies: [], plan: [], loot: [], night: { n: 0, count: 0, skipped: false },
    stats: { gems: 0, kills: 0, deepest: 0 }, score: 0, bonus: 0, treasure: 0,
    fast: false, fainted: false, saidLegend: false, nextId: 1, seenKey: null,
    events: [], ended: false, endReason: null, summary: null,
  };
  Object.defineProperty(s, 'rng', { value: createStateRng(rngSeed(seed)), enumerable: false, writable: true });
  emit(s, { type: 'start' });
  return s;
}

export const scoreOf = (s) => gemValue(s.chest) + gemValue(s.pack) + s.stats.kills * CFG.score.zombie + (s.endReason === 'won' ? s.treasure + s.bonus : 0);

export function summaryOf(s) {
  return {
    score: s.score, won: s.endReason === 'won', endReason: s.endReason, days: s.cycle.day, gems: s.stats.gems, kills: s.stats.kills,
    deepest: LAYERS[layerAt(s.stats.deepest)], gemValue: gemValue(s.chest) + gemValue(s.pack), treasure: s.endReason === 'won' ? s.treasure : 0,
    bonus: s.endReason === 'won' ? s.bonus : 0,
    best: { pick: s.gear.pick, weapon: WEAPON_IDS[s.gear.weapon], armour: s.gear.armour, lantern: s.gear.lantern, key: s.gear.key },
    seed: s.seed, difficulty: s.flags.difficulty, cycle: s.flags.cycle, time: Math.round(s.time * 100) / 100,
  };
}

function finish(s, reason) {
  s.ended = true; s.endReason = reason;
  s.score = scoreOf(s);
  s.summary = summaryOf(s);
  emit(s, { type: 'end', reason, summary: s.summary });
}

function win(s) {
  s.treasure = CFG.score.prize;
  s.bonus = Math.max(0, CFG.score.fastDays - s.cycle.day) * CFG.score.perDay;
  emit(s, { type: 'win', treasure: s.treasure, bonus: s.bonus });
  finish(s, 'won');
}

// Arriving at the camp (out of the shaft or by the rope): the pack goes into the chest and the smith patches you up.
function arriveCamp(s, why) {
  const p = s.player;
  p.hp = p.maxHp;
  bankPack(s);
  emit(s, { type: 'camp', why });
}

function toCamp(s, why) {
  const p = s.player;
  p.mode = 'surface'; p.x = CAMP.arriveX; p.y = 0; p.vx = 0; p.vy = 0; p.move = null; p.dig = null; p.fall = 0; p.climbing = false; p.recall = 0;
  arriveCamp(s, why);
}

function faint(s) {
  const p = s.player;
  if (s.flags.death === 'hard') { p.hp = 0; finish(s, 'forest'); return; }
  const lost = {};
  for (const item of CFG.items) {
    const n = Math.floor(s.pack[item] / 2);
    if (n > 0) { s.pack[item] -= n; lost[item] = n; }
  }
  clearAll(s);
  p.mode = 'surface'; p.x = CAMP.arriveX; p.y = 0; p.vx = 0; p.vy = 0; p.move = null; p.dig = null; p.fall = 0; p.hp = 1;
  p.hurtT = 0; p.iframes = 0; p.swing = 0; p.recall = 0; p.climbing = false; // the timers stop during the fast night: no hurt flash all night
  s.fainted = true; s.fast = true;
  emit(s, { type: 'faint', lost });
}

function onPhase(s, name) {
  const p = s.player;
  if (name === 'dusk') {
    for (const t of s.world.trees) if (t.chopped || t.hits) { t.chopped = false; t.hits = 0; }
    emit(s, { type: 'dusk' });
    planNight(s);
  } else if (name === 'night') {
    emit(s, { type: 'night' });
    s.stone.state = 'closing';
    emit(s, { type: 'stone', state: 'closing' });
    if (p.mode === 'mine') {
      if (s.flags.nightfall === 'pullout') { toCamp(s, 'pulled'); emit(s, { type: 'pulled' }); } else {
        s.fast = true; s.plan = []; s.night.skipped = true; p.move = null; p.dig = null;
        emit(s, { type: 'lockin' });
      }
    }
  } else if (name === 'dawn') {
    retreatAll(s);
    s.stone.state = 'opening';
    emit(s, { type: 'stone', state: 'opening' });
    s.fast = false; s.fainted = false;
    p.hp = p.maxHp; p.iframes = 0;
    regrowMushrooms(s);
    emit(s, { type: 'dawn', day: s.cycle.day });
  }
}

function regrowMushrooms(s) {
  const spots = s.world.mushrooms;
  const order = spots.map((m, i) => [s.rng.next(), i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  for (const m of spots) m.present = false;
  for (const i of order.slice(0, CFG.world.mushrooms.perDay)) spots[i].present = true;
}

function stepStone(s, dt) {
  const st = s.stone;
  if (st.state === 'closing') {
    st.t = Math.min(1, st.t + dt / CFG.stone.roll);
    if (st.t >= 1) { st.state = 'closed'; emit(s, { type: 'stone', state: 'closed' }); }
  } else if (st.state === 'opening') {
    st.t = Math.max(0, st.t - dt / CFG.stone.roll);
    if (st.t <= 0) { st.state = 'open'; emit(s, { type: 'stone', state: 'open' }); }
  }
}

function usePotion(s) {
  const p = s.player;
  if (p.potions <= 0) { emit(s, { type: 'noPotion' }); return; }
  if (p.hp >= p.maxHp) return;
  p.potions--;
  p.hp = Math.min(p.maxHp, p.hp + CFG.player.potionHeal);
  emit(s, { type: 'potion', hp: p.hp });
}

export function step(s, input = {}) {
  s.events = [];
  if (s.ended) return s;
  s.tick++; s.time = s.tick * DT;
  const p = s.player;

  if (s.fast) { // shut in or fainted: the night passes at 8x, nothing else happens
    for (let i = 0; i < CFG.fast && s.fast; i++) {
      for (const e of stepCycle(s.cycle, DT)) onPhase(s, e);
      stepStone(s, DT);
    }
    s.score = scoreOf(s);
    return s;
  }

  for (const e of stepCycle(s.cycle, DT)) onPhase(s, e);
  stepStone(s, DT);

  if (p.iframes > 0) p.iframes -= DT;
  if (p.hurtT > 0) p.hurtT -= DT;
  if (s.fast) return s; // night just fell with the player in the mine (lockin)

  const was = p.mode;
  if (p.mode === 'mine') stepMine(s, input); else stepSurface(s, input);
  if (was === 'mine' && p.mode === 'surface') arriveCamp(s, 'shaft');
  if (p.mode === 'mine' && tileAt(s.world, p.x, p.y) === TILE.PRIZE) { win(s); return s; }

  if (input.potionPressed) usePotion(s);
  if (input.interactPressed && nearSmith(p)) emit(s, { type: 'smith', line: smithLine(s) });

  // back to camp: hold still for 2 s, by day and dusk (MI-5)
  const moving = input.left || input.right || input.up || input.down || input.attack || input.jump || p.move;
  if (input.recallHeld && !moving && s.cycle.phase !== 'night' && !(p.mode === 'surface' && inCamp(p))) {
    p.recall += DT;
    if (p.recall >= CFG.mine.recall) { toCamp(s, 'recall'); emit(s, { type: 'recall' }); }
  } else p.recall = 0;

  stepZombies(s);
  if (p.mode === 'surface' && inCamp(p) && packCount(s.pack) > 0) bankPack(s);
  if (p.hp <= 0) faint(s);
  if (!s.ended) s.score = scoreOf(s);
  return s;
}

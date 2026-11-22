import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, step, scoreOf, STATE_VERSION } from '../src/game.js';
import { CFG, TILE } from '../src/config.js';
import { setTile, tileAt } from '../src/world.js';
import { serialize } from '../src/save.js';
import { game, toMine, toSurface, fill, run, runUntil, ofType, setClock, items } from './helpers.js';

const len = (s) => s.cycle.len;
const toDusk = (s) => setClock(s, len(s).day - len(s).dusk - 0.05);
const toNight = (s) => setClock(s, len(s).day - 0.05);

test('createGame builds the documented state', () => {
  const s = createGame({ cycle: 'short' }, 9);
  assert.equal(s.version, STATE_VERSION);
  for (const k of ['flags', 'seed', 'tick', 'time', 'cycle', 'world', 'player', 'pack', 'chest', 'gear', 'stone', 'zombies', 'plan', 'loot',
    'night', 'stats', 'score', 'fast', 'fainted', 'events', 'ended', 'endReason', 'summary']) assert.ok(k in s, k);
  assert.equal(Object.keys(s).includes('rng'), false, 'rng is not enumerable');
  assert.ok(s.rng);
  assert.equal(s.seed, 9);
  assert.equal(s.player.hp, 100);
  assert.deepEqual(s.gear, { pick: 0, weapon: 0, armour: 0, lantern: 1, key: false });
  assert.deepEqual(s.events.map((e) => e.type), ['start']);
  assert.equal(createGame({ seed: 5 }).seed, 5);
  assert.equal(createGame({}, null).seed, 1);
});

test('events are cleared at the start of every step', () => {
  const s = game();
  assert.equal(s.events.length, 1);
  step(s, {});
  assert.equal(s.events.length, 0);
  step(s, { potionPressed: true });
  assert.deepEqual(s.events.map((e) => e.type), ['noPotion']);
  s.player.hp = 10; s.player.potions = 1;
  step(s, { potionPressed: true });
  assert.deepEqual(s.events.map((e) => e.type), ['potion']);
  step(s, {});
  assert.equal(s.events.length, 0);
});

test('time is tick / 60 and the cycle follows', () => {
  const s = game();
  run(s, {}, 2);
  assert.equal(s.tick, 120);
  assert.ok(Math.abs(s.time - 2) < 1e-9);
  assert.ok(Math.abs(s.cycle.t - 2) < 1e-6);
});

test('dusk: a toast event, then the stone closes at night and opens at dawn (3 s each way)', () => {
  const s = game();
  toDusk(s);
  const ev = run(s, {}, 0.2);
  assert.equal(ofType(ev, 'dusk').length, 1);
  assert.equal(s.stone.state, 'open');
  assert.equal(s.cycle.phase, 'dusk');
  toNight(s);
  const ev2 = run(s, {}, 1.5);
  assert.equal(s.cycle.phase, 'night');
  assert.equal(ofType(ev2, 'night').length, 1);
  assert.equal(s.stone.state, 'closing');
  assert.ok(s.stone.t > 0.2 && s.stone.t < 0.8);
  run(s, {}, 2);
  assert.equal(s.stone.state, 'closed');
  assert.equal(s.stone.t, 1);
  setClock(s, len(s).day + len(s).night - 0.05);
  const ev3 = run(s, {}, 1);
  assert.equal(ofType(ev3, 'dawn').length, 1);
  assert.equal(s.stone.state, 'opening');
  run(s, {}, 3);
  assert.equal(s.stone.state, 'open');
  assert.equal(s.cycle.day, 2);
});

test('nightfall=lockin: still in the mine when night falls, the stone shuts you in, the night passes at 8x without zombies', () => {
  const s = game({ nightfall: 'lockin' });
  toMine(s, 50, 6);
  toDusk(s);
  run(s, {}, 0.2);
  assert.equal(s.plan.length, 5, 'dusk planned zombies');
  toNight(s);
  const ev = run(s, {}, 0.2);
  assert.equal(ofType(ev, 'lockin').length, 1);
  assert.equal(s.fast, true);
  assert.equal(s.plan.length, 0);
  assert.equal(s.night.skipped, true);
  assert.equal(s.player.mode, 'mine');
  assert.equal(s.stone.state === 'closing' || s.stone.state === 'closed', true);
  // the night takes about 40 s / 8 = 5 s of real steps
  const t0 = s.tick;
  const events = runUntil(s, { left: true, right: true, down: true }, (st) => !st.fast, 20);
  const steps = s.tick - t0;
  assert.ok(steps > 5 * 60 * 0.8 && steps < 5 * 60 * 1.2, `${steps} steps`);
  assert.equal(ofType(events, 'wake').length, 0);
  assert.equal(s.zombies.length, 0);
  assert.equal(s.stats.kills, 0);
  assert.equal(s.cycle.day, 2);
  assert.equal(s.cycle.phase, 'day');
  assert.equal(ofType(events, 'dawn').length, 1);
  assert.equal(s.player.mode, 'mine', 'the player is where they were');
  assert.equal(s.player.y, 6);
  assert.equal(s.fast, false);
  step(s, { down: true });
  assert.ok(s.player.dig || s.player.move, 'free to move again');
});

test('nightfall=lockin: nothing moves while shut in (no digging, no walking)', () => {
  const s = game({ nightfall: 'lockin' });
  toMine(s, 50, 6);
  toNight(s);
  run(s, {}, 0.1);
  const before = JSON.stringify({ p: s.player, w: Array.from(s.world.tiles.slice(0, 2000)) });
  run(s, { down: true }, 1);
  assert.equal(JSON.stringify({ p: s.player, w: Array.from(s.world.tiles.slice(0, 2000)) }), before);
});

test('nightfall=pullout: the smith hauls the player up to the camp, who then fights as usual', () => {
  const s = game({ nightfall: 'pullout' });
  toMine(s, 60, 20);
  s.pack.iron = 4;
  toDusk(s);
  run(s, {}, 0.2);
  toNight(s);
  const ev = run(s, {}, 0.2);
  assert.equal(ofType(ev, 'pulled').length, 1);
  assert.equal(s.player.mode, 'surface');
  assert.equal(s.player.x, CFG.world.camp.arriveX);
  assert.equal(s.fast, false);
  assert.equal(s.plan.length, 5, 'the zombies come');
  assert.equal(s.chest.iron, 4, 'what was carried is stored');
  assert.equal(s.stone.state, 'closing');
});

test('night on the forest floor: the stone is over the mine and the zombies come at normal speed', () => {
  const s = game();
  toDusk(s);
  run(s, {}, 0.3);
  toNight(s);
  run(s, {}, 4);
  assert.equal(s.fast, false);
  assert.equal(s.stone.state, 'closed');
  toSurface(s, CFG.world.camp.entranceX + 0.5);
  run(s, { down: true }, 0.5);
  assert.equal(s.player.mode, 'surface');
  run(s, {}, 8);
  assert.ok(s.zombies.length >= 1, 'zombies are up');
});

test('death=soft: fainting loses half of what is carried (not the chest), the night passes, wake at the camp at dawn', () => {
  const s = game({ death: 'soft' });
  toDusk(s); run(s, {}, 0.2); toNight(s); run(s, {}, 0.2);
  s.pack.iron = 5; s.pack.wood = 1; s.pack.teeth = 4;
  s.chest.iron = 7;
  toSurface(s, 30);
  s.player.hp = 0; s.player.hurtT = 0.3; s.player.iframes = 0.9; // as just after the blow
  const ev = run(s, {}, 1 / 60);
  assert.equal(ofType(ev, 'faint').length, 1);
  assert.deepEqual(items(s.pack), { iron: 3, wood: 1, teeth: 2 });
  assert.deepEqual(ofType(ev, 'faint')[0].lost, { iron: 2, teeth: 2 });
  assert.equal(s.chest.iron, 7);
  assert.equal(s.fast, true);
  assert.equal(s.fainted, true);
  assert.equal(s.zombies.length, 0);
  assert.equal(s.player.x, CFG.world.camp.arriveX);
  assert.equal(s.player.hurtT, 0, 'no hurt flash frozen over the fast night (D17)');
  assert.equal(s.player.iframes, 0);
  assert.equal(s.ended, false);
  const rest = runUntil(s, {}, (st) => !st.fast, 20);
  assert.equal(ofType(rest, 'dawn').length, 1);
  assert.equal(s.player.hp, 100);
  assert.equal(s.fainted, false);
  assert.equal(s.player.mode, 'surface');
  assert.equal(s.cycle.day, 2);
  assert.equal(s.ended, false);
});

test('death=hard: 0 health ends the game, the forest won, the score so far counts', () => {
  const s = game({ death: 'hard' });
  toDusk(s); run(s, {}, 0.2); toNight(s); run(s, {}, 0.2);
  s.chest.amethyst = 2; s.chest.ruby = 1;
  s.stats.kills = 3;
  s.player.hp = 0;
  const ev = run(s, {}, 1 / 60);
  assert.equal(s.ended, true);
  assert.equal(s.endReason, 'forest');
  assert.equal(ofType(ev, 'end')[0].reason, 'forest');
  assert.equal(s.summary.won, false);
  assert.equal(s.summary.score, 2 * 5 + 50 + 30);
  assert.equal(s.score, 90);
  const tick = s.tick;
  step(s, { left: true });
  assert.equal(s.tick, tick, 'an ended game stays as it is');
});

test('winning: stepping into the prize room with the vault door open ends the game with the treasure and a quick-win bonus', () => {
  const s = game();
  const v = s.world.vault;
  s.gear.key = true; s.gear.pick = 3;
  s.chest.diamond = 1;
  s.stats.kills = 5;
  toMine(s, v.doorX, v.y0 - 1);
  setTile(s.world, v.doorX, v.y0 - 1, TILE.AIR);
  s.cycle.day = 6;
  const ev = run(s, { down: true }, 4);
  assert.equal(s.ended, true);
  assert.equal(s.endReason, 'won');
  assert.equal(ofType(ev, 'door').length, 1);
  assert.equal(ofType(ev, 'win').length, 1);
  assert.equal(tileAt(s.world, s.player.x, s.player.y), TILE.PRIZE);
  assert.equal(s.treasure, 1500);
  assert.equal(s.bonus, (12 - 6) * 100);
  assert.equal(s.score, 100 + 50 + 1500 + 600);
  assert.equal(s.summary.won, true);
  assert.equal(s.summary.treasure, 1500);
  assert.equal(s.summary.days, 6);
});

test('the winning bonus shrinks with the days and never goes below 0', () => {
  for (const [day, bonus] of [[5, 700], [11, 100], [12, 0], [20, 0]]) {
    const s = game();
    const v = s.world.vault;
    s.gear.key = true; s.gear.pick = 3;
    toMine(s, v.doorX, v.y0 - 1);
    setTile(s.world, v.doorX, v.y0 - 1, TILE.AIR);
    s.cycle.day = day;
    run(s, { down: true }, 4);
    assert.equal(s.bonus, bonus, `day ${day}`);
  }
});

test('score: gems in the chest and the pack by value + 10 per zombie; other items count nothing', () => {
  const s = game();
  s.chest.amethyst = 1; s.chest.topaz = 2; s.chest.emerald = 1; s.chest.iron = 50;
  s.pack.sapphire = 1; s.pack.ruby = 1; s.pack.diamond = 1; s.pack.wood = 9;
  s.stats.kills = 4;
  assert.equal(scoreOf(s), 5 + 20 + 20 + 35 + 50 + 100 + 40);
  step(s, {});
  assert.equal(s.score, 270);
});

test('the summary holds what the end screen shows', () => {
  const s = game({ death: 'hard', difficulty: 'hard' }, 12);
  s.gear = { pick: 2, weapon: 1, armour: 3, lantern: 2, key: false };
  s.stats = { gems: 7, kills: 9, deepest: 40 };
  s.cycle.day = 4;
  toNight(s); run(s, {}, 0.2);
  s.player.hp = 0;
  run(s, {}, 1 / 60);
  const m = s.summary;
  assert.equal(m.days, 4); assert.equal(m.gems, 7); assert.equal(m.kills, 9);
  assert.equal(m.deepest, 'slate');
  assert.deepEqual(m.best, { pick: 2, weapon: 'club', armour: 3, lantern: 2, key: false });
  assert.equal(m.seed, 12); assert.equal(m.difficulty, 'hard'); assert.equal(m.cycle, 'short');
  assert.equal(m.won, false);
});

test('deepest layer names: soil, stone, slate, basalt, the vault', () => {
  const s = game({ death: 'hard' });
  for (const [row, name] of [[3, 'soil'], [20, 'stone'], [47, 'slate'], [60, 'basalt'], [67, 'vault']]) {
    const t = game({ death: 'hard' });
    t.stats.deepest = row;
    t.player.hp = 0;
    toNight(t);
    step(t, {});
    assert.equal(t.summary.deepest, name, `row ${row}`);
  }
  assert.ok(s);
});

test('the game is deterministic: the same seed and inputs give the same game', () => {
  const script = (i) => ({ right: i % 200 < 120, left: i % 200 >= 120 && i % 200 < 150, attack: i % 7 === 0, jump: i % 90 === 0, down: i > 100 && i < 130 });
  const play = () => {
    const s = game({}, 21);
    for (let i = 0; i < 60 * 130; i++) step(s, script(i));
    return JSON.stringify(serialize(s));
  };
  assert.equal(play(), play());
  const other = game({}, 22);
  for (let i = 0; i < 60 * 130; i++) step(other, script(i));
  assert.notEqual(JSON.stringify(serialize(other)), play());
});

test('health refills at dawn', () => {
  const s = game();
  s.player.hp = 25;
  toNight(s); run(s, {}, 0.1);
  s.zombies = []; s.plan = [];
  toSurface(s, 48.5);
  setClock(s, len(s).day + len(s).night - 0.05);
  run(s, {}, 0.2);
  assert.equal(s.player.hp, 100);
});

test('a quest in a small world: dig to a gem, come back up, find it banked', () => {
  const s = game();
  fill(s, 40, 4, 60, 12, 'SOIL');
  toSurface(s, CFG.world.camp.entranceX + 0.5);
  run(s, { down: true }, 1 / 60);
  assert.equal(s.player.mode, 'mine');
  setTile(s.world, 50, 8, TILE.AMETHYST);
  fill(s, 50, 4, 50, 7, 'AIR');
  run(s, { down: true }, 4);
  assert.equal(s.pack.amethyst, 1);
  run(s, { up: true }, 5);
  assert.equal(s.player.mode, 'surface');
  assert.equal(s.chest.amethyst, 1);
  assert.equal(s.pack.amethyst, 0);
  assert.ok(s.score >= 5);
});

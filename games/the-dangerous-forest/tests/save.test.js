import test from 'node:test';
import assert from 'node:assert/strict';
import { step } from '../src/game.js';
import { serialize, restore, rle, unrle } from '../src/save.js';
import { DEFAULT_FLAGS } from '../src/flags.js';
import { game, toSurface, run, setClock } from './helpers.js';

const script = (i) => ({ right: i % 240 < 150, left: i % 240 >= 150 && i % 240 < 200, attack: i % 5 === 0, jump: i % 97 === 0, down: i % 400 === 399, interactPressed: i % 301 === 0 });
const json = (s) => JSON.stringify(serialize(s));
const roundTrip = (s, flags) => restore(JSON.parse(JSON.stringify(serialize(s))), flags);

test('run-length coding round-trips and rejects bad data', () => {
  const a = new Uint8Array([0, 0, 0, 5, 5, 1, 0, 0]);
  assert.deepEqual(unrle(rle(a), 8, 16), a);
  assert.equal(unrle([1, 3], 4, 16), null, 'too short');
  assert.equal(unrle([1, 9], 4, 16), null, 'too long');
  assert.equal(unrle([99, 4], 4, 16), null, 'value out of range');
  assert.equal(unrle([1], 4, 16), null);
  assert.equal(unrle('x', 4, 16), null);
});

test('a mid-game save restores to the identical state, and both then play identical steps', () => {
  const s = game({}, 33);
  setClock(s, s.cycle.len.day - s.cycle.len.dusk - 5); // so zombies are awake in the middle of the run
  s.cycle.day = 3;
  toSurface(s, 48.5);
  s.chest.iron = 5; s.pack.wood = 2; s.gear.weapon = 1; s.player.potions = 2;
  for (let i = 0; i < 60 * 40; i++) step(s, script(i));
  assert.ok(s.zombies.length > 0 || s.plan.length > 0, 'something is going on at the save');
  const r = roundTrip(s);
  assert.ok(r);
  assert.equal(json(r), json(s));
  for (let i = 0; i < 60 * 25; i++) { step(s, script(i)); step(r, script(i)); }
  assert.equal(json(r), json(s));
  assert.deepEqual(r.events, s.events);
});

test('a save in the mine restores the dug tiles and the seen tiles', () => {
  const s = game({}, 8);
  toSurface(s, 50.5);
  run(s, { down: true }, 1 / 60);
  run(s, { down: true }, 6);
  assert.equal(s.player.mode, 'mine');
  const r = roundTrip(s);
  assert.deepEqual(r.world.tiles, s.world.tiles);
  assert.deepEqual(r.world.seen, s.world.seen);
  assert.ok(r.world.seen.some((v) => v === 1));
  for (let i = 0; i < 300; i++) { const inp = { down: i < 200, right: i > 150 }; step(s, inp); step(r, inp); }
  assert.equal(json(r), json(s));
});

test('the restored game is independent of the saved data (no shared objects)', () => {
  const s = game({}, 2);
  const data = JSON.parse(JSON.stringify(serialize(s)));
  const a = restore(data), b = restore(data);
  a.chest.iron = 99; a.world.trees[0].hits = 2;
  assert.equal(b.chest.iron, 0);
  assert.equal(data.chest.iron, 0);
});

test('the random generator state is saved: the same zombies come after a restore', () => {
  const s = game({}, 4);
  s.rng.next(); s.rng.next(); s.rng.next();
  const r = roundTrip(s);
  assert.equal(r.rng.n, 3);
  assert.equal(r.rng.next(), s.rng.next());
});

test('game flags travel with the save; the device flags come from the current URL', () => {
  const s = game({ climb: 'ladders', death: 'hard', nightfall: 'pullout', difficulty: 'hard', fog: false }, 6);
  const r = roundTrip(s, { ...DEFAULT_FLAGS, sound: false, touch: 'on', climb: 'walls' });
  assert.equal(r.flags.climb, 'ladders');
  assert.equal(r.flags.death, 'hard');
  assert.equal(r.flags.nightfall, 'pullout');
  assert.equal(r.flags.difficulty, 'hard');
  assert.equal(r.flags.cycle, 'short');
  assert.equal(r.flags.fog, false);
  assert.equal(r.flags.sound, false);
  assert.equal(r.flags.touch, 'on');
});

test('a bad save is ignored (null), never thrown', () => {
  const good = JSON.parse(JSON.stringify(serialize(game({}, 5))));
  const bad = (mutate) => { const d = JSON.parse(JSON.stringify(good)); mutate(d); return restore(d); };
  assert.ok(restore(good));
  for (const v of [null, undefined, 5, 'save', [], {}, { version: 99 }]) assert.equal(restore(v), null);
  assert.equal(bad((d) => { d.version = 2; }), null);
  assert.equal(bad((d) => { d.seed = 'x'; }), null);
  assert.equal(bad((d) => { d.seed = -1; }), null);
  assert.equal(bad((d) => { d.world.tiles = [1, 5]; }), null);
  assert.equal(bad((d) => { d.world.seen = 'no'; }), null);
  assert.equal(bad((d) => { d.world.trees = []; }), null);
  assert.equal(bad((d) => { delete d.world; }), null);
  assert.equal(bad((d) => { d.cycle.day = 0; }), null);
  assert.equal(bad((d) => { d.cycle.t = -4; }), null);
  assert.equal(bad((d) => { d.cycle = 7; }), null);
  assert.equal(bad((d) => { d.player.hp = 'lots'; }), null);
  assert.equal(bad((d) => { d.player.mode = 'sky'; }), null);
  assert.equal(bad((d) => { d.player.mode = 'mine'; d.player.x = 2.5; }), null);
  assert.equal(bad((d) => { d.pack.iron = -3; }), null);
  assert.equal(bad((d) => { delete d.chest.wood; }), null);
  assert.equal(bad((d) => { d.gear.pick = 9; }), null);
  assert.equal(bad((d) => { d.gear.lantern = 0; }), null);
  assert.equal(bad((d) => { d.zombies = {}; }), null);
  assert.equal(bad((d) => { d.rng = 1.5; }), null);
});

test('a save of a finished day-3 game with gear restores everything the HUD reads', () => {
  const s = game({}, 5);
  s.cycle.day = 3; s.gear = { pick: 2, weapon: 2, armour: 1, lantern: 2, key: true };
  s.stats = { gems: 9, kills: 12, deepest: 50 };
  s.chest.diamond = 1; s.player.ladders = 3;
  const r = roundTrip(s);
  assert.equal(r.cycle.day, 3);
  assert.deepEqual(r.gear, s.gear);
  assert.deepEqual(r.stats, s.stats);
  assert.equal(r.chest.diamond, 1);
  assert.equal(r.player.ladders, 3);
  assert.equal(r.ended, false);
  assert.deepEqual(r.events, []);
});

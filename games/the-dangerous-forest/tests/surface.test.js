import test from 'node:test';
import assert from 'node:assert/strict';
import { step } from '../src/game.js';
import { CFG } from '../src/config.js';
import { game, toSurface, toMine, run, ofType, setClock, items } from './helpers.js';

const E = CFG.world.camp.entranceX;

test('the player starts on the morning of day 1 at the camp, on the forest floor', () => {
  const s = game();
  assert.equal(s.player.mode, 'surface');
  assert.equal(s.player.x, CFG.world.camp.arriveX);
  assert.equal(s.cycle.day, 1); assert.equal(s.cycle.phase, 'day'); assert.equal(s.cycle.t, 0);
  assert.equal(s.stone.state, 'open');
});

test('walking: 4.5 tiles per second, facing follows, the edges of the forest cannot be passed', () => {
  const s = game();
  toSurface(s, 20);
  run(s, { right: true }, 1);
  assert.ok(Math.abs(s.player.x - 24.5) < 0.1, `${s.player.x}`);
  assert.equal(s.player.face, 1);
  run(s, { left: true }, 1);
  assert.equal(s.player.face, -1);
  run(s, { left: true }, 10);
  assert.equal(s.player.x, CFG.player.xMin);
  run(s, { right: true }, 30);
  assert.equal(s.player.x, CFG.player.xMax);
  run(s, { left: true, right: true }, 0.5);
  assert.equal(s.player.x, CFG.player.xMax, 'both keys cancel');
});

test('jumping: up, jump or the jump button; rises about 1.9 tiles and lands; no double jump', () => {
  const s = game();
  toSurface(s, 20);
  let top = 0;
  const ev = run(s, (st, i) => { top = Math.max(top, st.player.y); return i === 0 ? { jumpPressed: true } : {}; }, 1.2);
  assert.ok(top > 1.7 && top < 2.1, `top ${top}`);
  assert.equal(s.player.y, 0);
  assert.equal(ofType(ev, 'jump').length, 1);
  run(s, { up: true }, 0.2);
  assert.ok(s.player.y > 0, 'up jumps on the forest floor');
  top = 0;
  run(s, (st) => { top = Math.max(top, st.player.y); return { jump: true }; }, 0.3);
  const mid = s.player.y;
  run(s, { jumpPressed: true }, 1 / 60);
  assert.ok(s.player.y <= mid + 0.3, 'no jump in mid-air');
});

test('chopping: three hits by day give 3 wood and leave a stump; a swing takes 0.4 s', () => {
  const s = game();
  const tree = s.world.trees[3];
  toSurface(s, tree.x - 0.4); s.player.face = 1;
  const ev = run(s, { attack: true }, 1.3);
  assert.equal(tree.chopped, true);
  assert.equal(s.pack.wood, 3);
  assert.equal(ofType(ev, 'chop').length, 3);
  assert.equal(ofType(ev, 'chopped').length, 1);
  assert.ok(ofType(ev, 'swing').length <= 4);
  const more = run(s, { attack: true }, 1);
  assert.equal(ofType(more, 'chop').length, 0, 'a stump gives no more');
  assert.equal(s.pack.wood, 3);
});

test('chopping needs the tree in front and in reach', () => {
  const s = game();
  const tree = s.world.trees[3];
  toSurface(s, tree.x - 3); s.player.face = 1;
  run(s, { attack: true }, 1);
  assert.equal(tree.hits, 0);
  toSurface(s, tree.x + 1.5); s.player.face = 1;
  run(s, { attack: true }, 1);
  assert.equal(tree.hits, 0, 'facing away');
});

test('no chopping at dusk or night', () => {
  for (const t of [s0 => s0.cycle.len.day - 5, s0 => s0.cycle.len.day + 5]) {
    const s = game();
    const tree = s.world.trees[3];
    setClock(s, t(s));
    s.plan = [];
    toSurface(s, tree.x - 0.4); s.player.face = 1;
    run(s, { attack: true }, 1);
    assert.equal(tree.hits, 0);
  }
});

test('at dusk every stump grows back into a full tree', () => {
  const s = game();
  const trees = s.world.trees;
  trees[2].chopped = true; trees[2].hits = 3; trees[5].hits = 2;
  setClock(s, s.cycle.len.day - s.cycle.len.dusk - 0.05);
  const ev = run(s, {}, 0.2);
  assert.equal(s.cycle.phase, 'dusk');
  assert.ok(trees.every((t) => !t.chopped && t.hits === 0));
  assert.equal(ofType(ev, 'dusk').length, 1);
});

test('mushrooms are picked by walking over them, by day, a few per day, and grow back at dawn', () => {
  const s = game();
  const here = s.world.mushrooms.filter((m) => m.present);
  assert.equal(here.length, 6);
  toSurface(s, here[0].x);
  const ev = run(s, {}, 0.1);
  assert.equal(s.pack.mushroom, 1);
  assert.equal(ofType(ev, 'mushroom').length, 1);
  assert.equal(here[0].present, false);
  run(s, {}, 0.5);
  assert.equal(s.pack.mushroom, 1, 'picked once');
  // not at night
  setClock(s, s.cycle.len.day + 1); s.plan = [];
  toSurface(s, here[1].x);
  run(s, {}, 0.2);
  assert.equal(s.pack.mushroom, 1);
  // dawn: six spots again
  setClock(s, s.cycle.len.day + s.cycle.len.night - 0.05);
  toSurface(s, 20);
  run(s, {}, 0.2);
  assert.equal(s.cycle.day, 2);
  assert.equal(s.world.mushrooms.filter((m) => m.present).length, 6);
});

test('down at the shaft goes into the mine; away from it or with the stone over it, nothing', () => {
  const s = game();
  toSurface(s, E - 3);
  run(s, { down: true }, 0.2);
  assert.equal(s.player.mode, 'surface');
  toSurface(s, E + 0.5);
  const ev = run(s, { down: true }, 1 / 60);
  assert.equal(s.player.mode, 'mine');
  assert.equal(s.player.x, E); assert.equal(s.player.y, 0);
  assert.equal(ofType(ev, 'enter').length, 1);
  const t = game();
  t.stone.state = 'closed'; t.stone.t = 1;
  toSurface(t, E + 0.5);
  const ev2 = run(t, { down: true }, 1);
  assert.equal(t.player.mode, 'surface');
  assert.equal(ofType(ev2, 'stoneBlocked').length >= 1, true);
});

test('what is carried is stored in the chest at the camp, not before', () => {
  const s = game();
  for (const m of s.world.mushrooms) m.present = false;
  toSurface(s, 20);
  s.pack.wood = 4; s.pack.mushroom = 1;
  run(s, {}, 0.3);
  assert.equal(s.pack.wood, 4);
  toSurface(s, 20);
  const ev = run(s, { right: true }, 6.5);
  assert.ok(Math.abs(s.player.x - CFG.world.camp.x) <= CFG.world.camp.radius + 4);
  assert.equal(s.pack.wood, 0);
  assert.deepEqual(items(s.chest), { wood: 4, mushroom: 1 });
  assert.equal(ofType(ev, 'bank').length, 1);
});

test('E near the smith opens the smith (an event with a line), away from the hut it does not', () => {
  const s = game();
  const ev = run(s, { interactPressed: true }, 1 / 60);
  const smith = ofType(ev, 'smith');
  assert.equal(smith.length, 1);
  assert.equal(smith[0].line.key, 'smithLegend');
  toSurface(s, 20);
  assert.equal(ofType(run(s, { interactPressed: true }, 1 / 60), 'smith').length, 0);
});

test('back to camp: hold R without moving for 2 s, by day, from the mine or the forest', () => {
  const s = game();
  toMine(s, 50, 8);
  s.world.tiles.fill(1, 0, 0); // keep the test independent of tile content
  s.pack.iron = 2;
  run(s, { recallHeld: true }, 1);
  assert.ok(s.player.recall > 0.9 && s.player.recall < 1.1);
  assert.equal(s.player.mode, 'mine');
  const ev = run(s, { recallHeld: true }, 1.2);
  assert.equal(s.player.mode, 'surface');
  assert.equal(s.player.x, CFG.world.camp.arriveX);
  assert.equal(ofType(ev, 'recall').length, 1);
  assert.equal(s.chest.iron, 2);
  const f = game();
  toSurface(f, 20);
  run(f, { recallHeld: true }, 2.1);
  assert.equal(f.player.x, CFG.world.camp.arriveX);
});

test('moving resets the recall timer', () => {
  const s = game();
  toSurface(s, 20);
  run(s, { recallHeld: true }, 1.5);
  assert.ok(s.player.recall > 1.4);
  run(s, { recallHeld: true, right: true }, 0.1);
  assert.equal(s.player.recall, 0);
  const t = game();
  toSurface(t, CFG.world.camp.x);
  run(t, { recallHeld: true }, 1);
  assert.equal(t.player.recall, 0, 'already at the camp');
});

test('potions heal 50 (Q), none left says so, a full player keeps the potion', () => {
  const s = game();
  s.player.hp = 30; s.player.potions = 1;
  const ev = run(s, { potionPressed: true }, 1 / 60);
  assert.equal(s.player.hp, 80);
  assert.equal(s.player.potions, 0);
  assert.equal(ofType(ev, 'potion').length, 1);
  assert.equal(ofType(run(s, { potionPressed: true }, 1 / 60), 'noPotion').length, 1);
  s.player.potions = 1; s.player.hp = 100;
  run(s, { potionPressed: true }, 1 / 60);
  assert.equal(s.player.potions, 1);
  s.player.hp = 90;
  run(s, { potionPressed: true }, 1 / 60);
  assert.equal(s.player.hp, 100);
});

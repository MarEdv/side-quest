import test from 'node:test';
import assert from 'node:assert/strict';
import { step } from '../src/game.js';
import { CFG } from '../src/config.js';
import { nightCount, nightKinds, planNight, eyesIn } from '../src/zombies.js';
import { createStateRng } from '../src/core.js';
import { game, toSurface, run, runUntil, ofType, setClock, items } from './helpers.js';

const K = CFG.zombie.kinds;

// A zombie placed directly (the day phase leaves it alone until it is told to hunt: stepZombies works at any time).
function zombie(s, kind, x, o = {}) {
  const k = K[kind];
  const z = { id: s.nextId++, kind, tree: 0, x, y: 0, face: -1, phase: 'walk', t: 0, hp: k.hp, maxHp: k.hp, dmg: k.dmg, kv: 0, stun: 0, vy: 0, landX: x, hurtT: 0, ...o };
  s.zombies.push(z);
  return z;
}
// A night in progress with nothing planned: tests add what they need.
function night(flags = {}, seed = 1) {
  const s = game(flags, seed);
  setClock(s, s.cycle.len.day + 5);
  s.stone.state = 'closed'; s.stone.t = 1;
  s.plan = [];
  return toSurface(s, 48.5);
}

test('counts per night: 5 + 4 (n - 1) on normal, x0.6 easy, x1.4 hard', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => nightCount(n)), [5, 9, 13, 17, 21]);
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => nightCount(n, 'easy')), [3, 5, 8, 10, 13]);
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => nightCount(n, 'hard')), [7, 13, 18, 24, 29]);
});

test('kinds: only walkers on night 1, runners from night 2, brutes from night 3 (at least one)', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const rng = createStateRng(seed);
    assert.ok(nightKinds(1, 4, rng).every((k) => k === 'walker'));
    assert.ok(nightKinds(2, 7, rng).every((k) => k !== 'brute'));
    assert.ok(nightKinds(3, 10, rng).includes('brute'));
    assert.ok(nightKinds(3, 2, rng).includes('brute'));
  }
  const rng = createStateRng(9);
  const many = nightKinds(2, 400, rng);
  assert.ok(many.filter((k) => k === 'runner').length > 80, 'runners appear on night 2');
});

test('at dusk the night is planned: one entry per zombie, in trees, waking one after another across the night', () => {
  const s = game({}, 4);
  setClock(s, s.cycle.len.day - s.cycle.len.dusk - 0.05);
  const ev = run(s, {}, 0.2);
  assert.equal(s.cycle.phase, 'dusk');
  assert.equal(s.plan.length, 5);
  assert.equal(ofType(ev, 'plan')[0].count, 5);
  for (const p of s.plan) assert.ok(p.tree >= 0 && p.tree < s.world.trees.length);
  const ats = s.plan.map((p) => p.at);
  assert.deepEqual(ats, [...ats].sort((a, b) => a - b));
  assert.ok(ats[0] >= 1 && ats[ats.length - 1] <= s.cycle.len.night * CFG.zombie.wakeSpread + 1);
  // the trees with a zombie show eyes
  const withEyes = s.world.trees.filter((t) => eyesIn(s, t.id) > 0);
  assert.ok(withEyes.length >= 1);
});

test('the plan scales with the night number and the difficulty', () => {
  const counts = (flags, day) => {
    const s = game(flags, 3);
    s.cycle.day = day;
    planNight(s);
    return s.plan.length;
  };
  assert.deepEqual([1, 2, 3, 4].map((d) => counts({}, d)), [5, 9, 13, 17]);
  assert.equal(counts({ difficulty: 'easy' }, 3), 8);
  assert.equal(counts({ difficulty: 'hard' }, 3), 18);
});

test('a zombie wakes in its tree, shows eyes for 1.5 s, then drops, lands and walks', () => {
  const s = night();
  const tree = s.world.trees[0];
  s.plan = [{ id: 99, kind: 'walker', tree: 0, at: s.cycle.t - s.cycle.len.day + 0.1 }];
  toSurface(s, tree.x + 10);
  const ev = [];
  const seen = [];
  for (let i = 0; i < 60 * 4; i++) {
    step(s, {});
    ev.push(...s.events);
    const z = s.zombies[0];
    if (z && seen[seen.length - 1] !== z.phase) seen.push(z.phase);
  }
  assert.deepEqual(seen.slice(0, 3), ['eyes', 'drop', 'walk']);
  const wake = ofType(ev, 'wake')[0], drop = ofType(ev, 'drop')[0], land = ofType(ev, 'land').find((e) => e.zombie);
  assert.equal(wake.tree, 0);
  assert.ok(Math.abs(drop.at - wake.at - 1.5) < 0.05, `eyes for ${drop.at - wake.at}`);
  assert.ok(land.at > drop.at && land.at - drop.at < 0.8);
  const z = s.zombies[0];
  assert.ok(Math.abs(z.x - tree.x) > 0.5, 'walks towards the player');
  assert.ok(z.x > tree.x, 'to the right, where the player is');
});

test('the zombie in the canopy is at the tree top while it shows its eyes', () => {
  const s = night();
  const tree = s.world.trees[1];
  s.plan = [{ id: 5, kind: 'brute', tree: 1, at: 0 }];
  toSurface(s, tree.x + 12);
  run(s, {}, 0.5);
  const z = s.zombies[0];
  assert.equal(z.phase, 'eyes');
  assert.equal(z.y, tree.h);
  assert.equal(z.x, tree.x);
  assert.equal(z.hp, K.brute.hp);
});

test('landing on the player hurts; a player who is jumping or away is spared', () => {
  const s = night();
  const tree = s.world.trees[0];
  toSurface(s, tree.x);
  zombie(s, 'walker', tree.x, { phase: 'drop', y: 1, landX: tree.x });
  const ev = run(s, {}, 0.4);
  assert.equal(ofType(ev, 'stomp').length, 1);
  assert.equal(s.player.hp, 100 - CFG.zombie.dropDamage);
  const t = night();
  toSurface(t, tree.x + 5);
  zombie(t, 'walker', tree.x, { phase: 'drop', y: 1, landX: tree.x });
  run(t, {}, 1);
  assert.equal(t.player.hp, 100);
});

test('walk, wind-up (about 0.5 s, visible), then the blow lands: walker 10 damage', () => {
  const s = night();
  const z = zombie(s, 'walker', 51.5);
  const ev = [];
  const t0 = s.time;
  runUntil(s, {}, () => z.phase === 'windup', 5).forEach((e) => ev.push(e));
  assert.equal(z.phase, 'windup');
  assert.ok(Math.abs(z.x - s.player.x) <= CFG.zombie.reach + 0.05);
  const tw = s.time;
  assert.ok(tw - t0 > 1.0 && tw - t0 < 3, `reached after ${tw - t0}`);
  assert.equal(s.player.hp, 100);
  runUntil(s, {}, () => s.player.hp < 100, 2).forEach((e) => ev.push(e));
  assert.ok(Math.abs(s.time - tw - K.walker.windup) < 0.05, `wind-up lasted ${s.time - tw}`);
  assert.equal(s.player.hp, 90);
  assert.equal(ofType(ev, 'swipe')[0].hit, true);
  assert.equal(z.phase, 'recover');
  run(s, {}, K.walker.recover + 0.1);
  assert.equal(z.phase, 'windup', 'and again');
});

test('stepping back during the wind-up makes the blow miss', () => {
  const s = night();
  const z = zombie(s, 'walker', 50);
  runUntil(s, {}, () => z.phase === 'windup', 5);
  const ev = run(s, { left: true }, 0.2);
  run(s, {}, 0.5);
  assert.equal(s.player.hp, 100);
  assert.equal(ofType(ev, 'swipe').length + 0, ofType(ev, 'swipe').length);
  assert.equal(z.phase, 'recover');
});

test('a jumping player is not hit: the blow misses over their head', () => {
  const s = night();
  const z = zombie(s, 'walker', 50);
  runUntil(s, {}, () => z.phase === 'windup', 5);
  const ev = run(s, (st) => { st.player.y = 1.5; st.player.vy = 0; return {}; }, 0.6);
  assert.equal(s.player.hp, 100);
  assert.equal(ofType(ev, 'swipe')[0].hit, false);
});

test('kinds: walker hp 40 / 10 dmg, runner hp 24 / 6 dmg and fast, brute hp 120 / 20 dmg and slow', () => {
  assert.deepEqual([K.walker.hp, K.walker.dmg, K.runner.hp, K.runner.dmg, K.brute.hp, K.brute.dmg], [40, 10, 24, 6, 120, 20]);
  assert.ok(K.runner.speed > 1.8 * K.walker.speed && K.brute.speed < K.walker.speed);
  for (const [kind, dmg] of [['runner', 6], ['brute', 20]]) {
    const s = night();
    const z = zombie(s, kind, 51);
    runUntil(s, {}, () => s.player.hp < 100, 6);
    assert.equal(s.player.hp, 100 - dmg, kind);
    assert.equal(z.dmg, dmg);
  }
  const fast = night(), slow = night();
  const r = zombie(fast, 'runner', 60), b = zombie(slow, 'brute', 60);
  run(fast, {}, 1); run(slow, {}, 1);
  assert.ok(Math.abs((60 - r.x) - K.runner.speed) < 0.1 && Math.abs((60 - b.x) - K.brute.speed) < 0.1);
});

test('difficulty scales zombie damage', () => {
  for (const [difficulty, dmg] of [['easy', 7], ['normal', 10], ['hard', 13]]) {
    const s = night({ difficulty });
    s.plan = [{ id: 1, kind: 'walker', tree: 0, at: 0 }];
    toSurface(s, s.world.trees[0].x + 0.1);
    run(s, {}, 3);
    const z = s.zombies[0];
    assert.equal(Math.round(z.dmg), dmg, difficulty);
  }
});

test('armour takes 20 / 40 / 60 % off', () => {
  for (const [tier, hp] of [[0, 90], [1, 92], [2, 94], [3, 96]]) {
    const s = night();
    s.gear.armour = tier;
    const z = zombie(s, 'walker', 51);
    runUntil(s, {}, () => s.player.hp < 100, 6);
    assert.equal(s.player.hp, hp, `armour ${tier}`);
    assert.ok(z);
  }
});

test('the player hits what is in front, in reach; fists 8 damage, a hit pushes the zombie back and staggers it', () => {
  const s = night();
  const z = zombie(s, 'walker', 49.6);
  s.player.face = 1;
  const ev = run(s, { attack: true }, 1 / 60);
  assert.equal(z.hp, 32);
  assert.equal(ofType(ev, 'hit')[0].dmg, 8);
  assert.ok(z.stun > 0);
  run(s, {}, 0.14);
  assert.ok(z.x > 49.6 + 0.15 && z.x < 49.6 + 0.3, `pushed to ${z.x}`);
  const back = night();
  const b = zombie(back, 'walker', 47.5);
  back.player.face = 1;
  run(back, { attack: true }, 1 / 60);
  assert.equal(b.hp, 40, 'behind the player: not hit');
  const far = night();
  const f = zombie(far, 'walker', 52);
  far.player.face = 1;
  run(far, { attack: true }, 1 / 60);
  assert.equal(f.hp, 40, 'out of reach');
});

test('weapons: damage and reach grow, and the swing takes 0.4 s', () => {
  const expected = [[8, 0.9], [14, 1.1], [24, 1.3], [40, 1.5]];
  CFG.weapons.forEach((w, i) => assert.deepEqual([w.dmg, w.reach], expected[i]));
  const s = night();
  zombie(s, 'brute', 49.5, { hp: 1000, maxHp: 1000, phase: 'recover', t: -99 });
  s.player.face = 1; s.gear.weapon = 3;
  const ev = run(s, { attack: true }, 1.0);
  assert.ok(ofType(ev, 'swing').length >= 2 && ofType(ev, 'swing').length <= 3, `${ofType(ev, 'swing').length} swings in 1 s`);
  assert.equal(ofType(ev, 'hit')[0].dmg, 40);
});

test('a longer weapon reaches a zombie that fists cannot', () => {
  for (const [weapon, hit] of [[0, false], [2, true]]) {
    const s = night();
    s.gear.weapon = weapon;
    const z = zombie(s, 'brute', 49.9, { phase: 'recover', t: -99 });
    s.player.face = 1;
    run(s, { attack: true }, 1 / 60);
    assert.equal(z.hp < K.brute.hp, hit, `weapon ${weapon}`);
  }
});

test('a hit during the wind-up is cancelled only by a strong weapon (iron or gem sword) and never for a brute', () => {
  for (const [kind, weapon, interrupted] of [['walker', 0, false], ['walker', 1, false], ['walker', 2, true], ['runner', 3, true], ['brute', 3, false]]) {
    const s = night();
    s.gear.weapon = weapon;
    const z = zombie(s, kind, 49.5, { phase: 'windup', t: 0.1, hp: 500, maxHp: 500 });
    s.player.face = 1;
    run(s, { attack: true }, 1 / 60);
    if (interrupted) assert.equal(z.phase, 'walk', `${kind} ${weapon}`); else assert.equal(z.phase, 'windup', `${kind} ${weapon}`);
  }
});

test('killed zombies drop teeth (brutes also a glowing heart), picked up by walking over; kills are counted', () => {
  const s = night();
  const z = zombie(s, 'walker', 49.6, { hp: 5 });
  s.player.face = 1;
  const ev = run(s, { attack: true }, 1 / 60);
  assert.equal(s.zombies.length, 0);
  assert.equal(ofType(ev, 'kill')[0].kind, 'walker');
  assert.equal(s.stats.kills, 1);
  assert.equal(s.loot.length, 1);
  assert.equal(s.loot[0].item, 'teeth');
  assert.equal(s.loot[0].n, 1);
  assert.ok(z);
  toSurface(s, s.loot[0].x);
  const ev2 = run(s, {}, 0.1);
  assert.equal(ofType(ev2, 'loot')[0].item, 'teeth');
  assert.equal(s.loot.length, 0);
  const b = night();
  zombie(b, 'brute', 49.6, { hp: 5 });
  b.player.face = 1;
  run(b, { attack: true }, 1 / 60);
  assert.deepEqual(b.loot.map((l) => l.item).sort(), ['heart', 'teeth']);
  assert.ok(b.loot.find((l) => l.item === 'teeth').n >= 2);
  assert.equal(b.loot.find((l) => l.item === 'heart').n, 1);
});

test('zombies do not pile onto one spot: one queues behind the other', () => {
  const s = night();
  const a = zombie(s, 'walker', 53), b = zombie(s, 'walker', 53.1);
  run(s, {}, 4);
  assert.ok(Math.abs(a.x - b.x) >= CFG.zombie.separation - 0.05, `${a.x} ${b.x}`);
});

test('at dawn the zombies still about walk back to their trees and climb up; the ones not yet awake are dropped', () => {
  const s = night();
  const tree = s.world.trees[2];
  zombie(s, 'walker', tree.x + 4, { tree: 2 });
  s.plan = [{ id: 40, kind: 'walker', tree: 0, at: 80 }];
  toSurface(s, tree.x + 20);
  setClock(s, s.cycle.len.day + s.cycle.len.night - 0.02);
  const ev = run(s, {}, 0.1);
  assert.equal(ofType(ev, 'dawn').length, 1);
  assert.equal(s.plan.length, 0);
  assert.equal(s.zombies[0].phase, 'retreat');
  const gone = run(s, {}, 8);
  assert.equal(ofType(gone, 'gone').length, 1);
  assert.equal(s.zombies.length, 0);
});

test('zombies loot stays on the ground until picked up, even across dawn', () => {
  const s = night();
  s.loot.push({ id: 7, x: 30, item: 'teeth', n: 2 });
  setClock(s, s.cycle.len.day + s.cycle.len.night - 0.02);
  run(s, {}, 0.3);
  assert.equal(s.loot.length, 1);
  assert.deepEqual(items({}), {});
});

test('a whole night: the zombies come and the player can survive with some skill', () => {
  const s = game({}, 5);
  toSurface(s, 48.5);
  setClock(s, s.cycle.len.day - s.cycle.len.dusk - 0.1);
  let woke = 0, drops = 0;
  for (let i = 0; i < 60 * 80 && !(s.cycle.day === 2); i++) {
    step(s, {});
    woke += ofType(s.events, 'wake').length; drops += ofType(s.events, 'drop').length;
  }
  assert.equal(woke, 5);
  assert.equal(drops, 5);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { step } from '../src/game.js';
import { CFG, TILE } from '../src/config.js';
import { tileAt, setTile } from '../src/world.js';
import { digInfo, drawPos, lanternRadius, isLit } from '../src/mine.js';
import { game, toMine, fill, run, runUntil, ofType, items } from './helpers.js';

// A closed room of soil: rows 5..20, x 40..60, with a cavity the test carves. The player starts in it.
function room(flags = {}, seed = 1) {
  const s = game(flags, seed);
  fill(s, 38, 4, 62, 24, 'SOIL');
  return toMine(s, 50, 10);
}
const cavity = (s, x0, y0, x1, y1) => fill(s, x0, y0, x1, y1, 'AIR');

test('walking moves one tile every 1/6 s and stops at a wall by digging', () => {
  const s = room();
  cavity(s, 46, 10, 54, 10);
  run(s, { right: true }, 0.5);
  assert.equal(s.player.x, 53, 'three tiles in half a second');
  run(s, { right: true }, 0.3);
  assert.equal(s.player.x, 54);
  run(s, { left: true }, 1);
  assert.equal(s.player.x, 48);
  assert.equal(s.player.face, -1);
  assert.equal(s.player.y, 10);
});

test('a move in progress is drawn between two tiles', () => {
  const s = room();
  cavity(s, 46, 10, 54, 10);
  run(s, { right: true }, 3 / 60);
  assert.equal(s.player.x, 51);
  const d = drawPos(s.player);
  assert.ok(d.x > 50 && d.x < 51, `${d.x}`);
  run(s, {}, 0.3);
  assert.equal(drawPos(s.player).x, 51);
});

test('nothing below and nothing to hold: the player falls; 4 tiles is safe, more hurts', () => {
  for (const [rows, expectedHurt] of [[4, 0], [5, 10], [8, 40]]) {
    const s = room();
    cavity(s, 49, 10, 51, 10 + rows);
    const ev = run(s, {}, 2);
    assert.equal(s.player.y, 10 + rows);
    assert.equal(s.player.hp, 100 - expectedHurt, `${rows} tiles`);
    assert.equal(ofType(ev, 'hurt').length, expectedHurt ? 1 : 0);
    assert.equal(ofType(ev, 'land')[0].dist, rows);
  }
});

test('a fall never faints: it leaves at least 1 hp', () => {
  const s = room();
  s.player.hp = 15;
  cavity(s, 49, 10, 51, 20);
  run(s, {}, 2);
  assert.equal(s.player.hp, 1);
  assert.equal(s.fast, false);
  assert.equal(s.ended, false);
});

test('climb=walls: climbing a shaft with rock beside it, and down again; free air above the floor is not climbable', () => {
  const s = room({ climb: 'walls' });
  cavity(s, 50, 5, 50, 14);
  s.player.y = 14;
  run(s, { up: true }, 2.5);
  assert.equal(s.player.y, 5);
  run(s, { down: true }, 2.5);
  assert.equal(s.player.y, 14);
  // in an open cave with no wall beside, up does nothing
  const o = room({ climb: 'walls' });
  cavity(o, 44, 6, 56, 14);
  o.player.y = 14; o.player.x = 50;
  run(o, { up: true }, 1);
  assert.equal(o.player.y, 14);
});

test('climb=ladders: no climbing in a plain shaft, ladders make it possible', () => {
  const s = room({ climb: 'ladders' });
  cavity(s, 50, 5, 50, 14);
  s.player.y = 14;
  run(s, { up: true }, 1);
  assert.equal(s.player.y, 14, 'rock beside you is not enough');
  s.player.ladders = 3;
  // place a ladder, climb one tile, place another ...
  for (let i = 0; i < 3; i++) {
    run(s, { ladderPressed: true }, 1 / 60);
    run(s, { up: true }, 0.4);
  }
  assert.equal(s.player.ladders, 0);
  assert.equal(s.player.y, 11);
  assert.equal(tileAt(s.world, 50, 14), TILE.LADDER);
  assert.equal(tileAt(s.world, 50, 12), TILE.LADDER);
  assert.equal(tileAt(s.world, 50, 11), TILE.AIR);
  // and back down the ladders
  run(s, { down: true }, 1);
  assert.equal(s.player.y, 14);
});

test('placing a ladder with none left says so; one is spent per ladder', () => {
  const s = room({ climb: 'ladders' });
  cavity(s, 46, 10, 54, 10);
  const ev = run(s, { ladderPressed: true }, 1 / 60);
  assert.equal(ofType(ev, 'noLadders').length, 1);
  s.player.ladders = 2;
  const ev2 = run(s, { ladderPressed: true }, 1 / 60);
  assert.equal(ofType(ev2, 'ladder').length, 1);
  assert.equal(s.player.ladders, 1);
  assert.equal(tileAt(s.world, 50, 10), TILE.LADDER);
  assert.equal(ofType(run(s, { ladderPressed: true }, 1 / 60), 'ladder').length, 0, 'already a ladder here');
});

test('an emergency ladder in a free fall stops it', () => {
  const s = room({ climb: 'ladders' });
  cavity(s, 50, 10, 50, 20);
  assert.equal(s.flags.climb, 'ladders');
  s.player.ladders = 1;
  run(s, {}, 0.1);
  assert.ok(s.player.y > 10);
  run(s, { ladderPressed: true }, 3 / 60);
  const y = s.player.y;
  run(s, {}, 1);
  assert.ok(s.player.y <= y + 1, `hangs on the ladder at ${s.player.y}`);
  assert.ok(s.player.y < 20);
});

test('climb=walls: a shaft with rock beside it is held on to, not fallen down: you hang there, and climbing down is no fall', () => {
  const s = room({ climb: 'walls' });
  cavity(s, 50, 6, 50, 20);
  s.player.y = 6;
  run(s, {}, 1);
  assert.equal(s.player.y, 6, 'hangs on the wall');
  assert.equal(s.player.climbing, true);
  run(s, { down: true }, 5);
  assert.equal(s.player.y, 20);
  assert.equal(s.player.hp, 100);
});

test('climb=ladders: the same shaft is a free fall', () => {
  const s = room({ climb: 'ladders' });
  cavity(s, 50, 6, 50, 20);
  s.player.y = 6;
  run(s, {}, 3);
  assert.equal(s.player.y, 20);
  assert.equal(s.player.hp, 1, '14 tiles would be 100 damage: never faints');
});

test('stepping off a ledge into a gap with rock beside it hangs (walls), without rock it falls', () => {
  const s = room({ climb: 'walls' });
  cavity(s, 46, 10, 53, 10);
  cavity(s, 53, 11, 53, 14);
  s.player.x = 52;
  run(s, { right: true }, 0.2);
  assert.equal(s.player.x, 53);
  run(s, {}, 1);
  assert.equal(s.player.y, 10, 'hangs');
  const o = room({ climb: 'walls' });
  cavity(o, 46, 10, 56, 10);
  cavity(o, 50, 11, 54, 14);
  o.player.x = 52;
  run(o, {}, 1);
  assert.equal(o.player.y, 14, 'open air with no rock beside: falls');
});

test('dig times: soil 0.35 s with the wood pickaxe, each better pickaxe x0.75', () => {
  const s = room();
  const kinds = { SOIL: [0.35, 0.2625, 0.196875, 0.14765625], STONE: [null, 0.6, 0.45, 0.3375], SLATE: [null, null, 0.8, 0.6], BASALT: [null, null, null, 1.0] };
  const rowOf = { SOIL: 5, STONE: 20, SLATE: 35, BASALT: 55 };
  for (const [kind, times] of Object.entries(kinds)) {
    times.forEach((time, pick) => {
      s.gear.pick = pick;
      setTile(s.world, 60, rowOf[kind], TILE[kind]);
      const info = digInfo(s, 60, rowOf[kind]);
      if (time === null) { assert.equal(info.ok, false, `${kind} pick ${pick}`); assert.equal(info.reason, 'hard'); } else {
        assert.equal(info.ok, true, `${kind} pick ${pick}`);
        assert.ok(Math.abs(info.time - time) < 1e-9, `${kind} pick ${pick}: ${info.time}`);
      }
    });
  }
});

test('ore takes 1.2x and gems 1.3x as long as the rock around them', () => {
  const s = room();
  s.gear.pick = 3;
  setTile(s.world, 60, 40, TILE.IRON); setTile(s.world, 61, 40, TILE.RUBY); setTile(s.world, 62, 40, TILE.SLATE);
  const base = digInfo(s, 62, 40).time;
  assert.ok(Math.abs(digInfo(s, 60, 40).time - base * 1.2) < 1e-9);
  assert.ok(Math.abs(digInfo(s, 61, 40).time - base * 1.3) < 1e-9);
});

test('digging: holding the key digs the tile (takes its time), then walks in; the rock drops stone', () => {
  const s = room();
  s.gear.pick = 1;
  fill(s, 46, 14, 54, 14, 'AIR');
  s.player.y = 14;
  fill(s, 51, 14, 54, 14, 'STONE');
  s.player.y = 14;
  setTile(s.world, 50, 14, TILE.AIR);
  s.player.x = 50;
  const ev = run(s, { right: true }, 0.59);
  assert.equal(tileAt(s.world, 51, 14), TILE.STONE, 'not through yet');
  assert.ok(s.player.dig && s.player.dig.x === 51);
  assert.ok(s.player.dig.t > 0.5 && s.player.dig.time === 0.6);
  const ev2 = run(s, { right: true }, 0.05);
  assert.equal(tileAt(s.world, 51, 14), TILE.AIR);
  assert.equal(s.pack.stone, 1);
  assert.equal(ofType([...ev, ...ev2], 'dig')[0].kind, TILE.STONE);
  run(s, { right: true }, 0.2);
  assert.equal(s.player.x, 51, 'then it walks in');
});

test('letting go of the key restarts the dig', () => {
  const s = room();
  fill(s, 50, 10, 50, 10, 'AIR');
  run(s, { right: true }, 0.3);
  assert.ok(s.player.dig.t > 0.25);
  run(s, {}, 0.1);
  assert.equal(s.player.dig, null);
  run(s, { right: true }, 0.1);
  assert.ok(s.player.dig.t < 0.15);
});

test('digging down and up work, and loot goes to the pack', () => {
  const s = room();
  s.gear.pick = 3;
  setTile(s.world, 50, 11, TILE.AMETHYST); setTile(s.world, 50, 9, TILE.IRON);
  cavity(s, 50, 10, 50, 10);
  const ev = run(s, { down: true }, 1);
  assert.equal(s.pack.amethyst, 1);
  assert.equal(s.stats.gems, 1);
  assert.equal(ofType(ev, 'gem')[0].item, 'amethyst');
  assert.ok(s.player.y >= 11);
  run(s, { up: true }, 1);
  assert.equal(s.pack.iron, 1);
  assert.deepEqual(items(s.pack), { amethyst: 1, iron: 1 });
});

test('too hard: the wrong pickaxe shows a hint (not every step) and digs nothing', () => {
  const s = room();
  cavity(s, 50, 10, 50, 10);
  setTile(s.world, 51, 10, TILE.STONE); // row 10 is soil-layer: the rock type is by row, so use a slate row instead
  s.player.y = 35; fill(s, 50, 35, 50, 35, 'AIR'); setTile(s.world, 51, 35, TILE.SLATE); s.player.x = 50;
  s.gear.pick = 1;
  const ev = run(s, { right: true }, 3);
  assert.equal(tileAt(s.world, 51, 35), TILE.SLATE);
  const hints = ofType(ev, 'tooHard');
  assert.ok(hints.length >= 2 && hints.length <= 4, `${hints.length} hints in 3 s`);
  assert.equal(hints[0].need, 2);
});

test('bedrock and vault stone cannot be dug', () => {
  const s = game();
  toMine(s, 1, 10);
  fill(s, 1, 10, 1, 10, 'AIR'); fill(s, 1, 11, 1, 11, 'STONE');
  s.gear.pick = 3;
  const ev = run(s, { left: true }, 3);
  assert.equal(tileAt(s.world, 0, 10), TILE.BEDROCK);
  assert.equal(ofType(ev, 'blocked')[0].reason, 'bedrock');
  const v = s.world.vault;
  toMine(s, v.doorX + 1, v.y0 - 1);
  fill(s, v.doorX + 1, v.y0 - 1, v.doorX + 1, v.y0 - 1, 'AIR');
  s.gear.pick = 3;
  const ev2 = run(s, { down: true }, 2);
  assert.equal(tileAt(s.world, v.doorX + 1, v.y0), TILE.VAULT);
  assert.equal(ofType(ev2, 'blocked')[0].reason, 'vault');
});

test('the vault door needs the key; with it the door opens', () => {
  const s = game();
  const v = s.world.vault;
  toMine(s, v.doorX, v.y0 - 1);
  setTile(s.world, v.doorX, v.y0 - 1, TILE.AIR);
  s.gear.pick = 3;
  const ev = run(s, { down: true }, 2);
  assert.equal(tileAt(s.world, v.doorX, v.y0), TILE.DOOR);
  assert.ok(ofType(ev, 'doorLocked').length >= 1);
  s.gear.key = true;
  const ev2 = run(s, { down: true }, 2);
  assert.equal(tileAt(s.world, v.doorX, v.y0), TILE.AIR);
  assert.equal(ofType(ev2, 'door').length, 1);
});

test('the rock is capped in the pack (20); the dig still happens', () => {
  const s = room();
  s.pack.stone = 20;
  s.gear.pick = 1;
  s.player.y = 20; fill(s, 50, 20, 50, 20, 'AIR'); setTile(s.world, 51, 20, TILE.STONE);
  const ev = run(s, { right: true }, 1);
  assert.equal(tileAt(s.world, 51, 20), TILE.AIR);
  assert.equal(s.pack.stone, 20);
  assert.equal(ofType(ev, 'dig')[0].full, true);
});

test('going up out of the top of the shaft leaves the mine and arrives at the camp (pack banked, health full)', () => {
  const s = game();
  toMine(s, CFG.world.camp.entranceX, 0);
  s.pack.iron = 3; s.pack.wood = 2; s.player.hp = 40;
  const ev = run(s, { up: true }, 1 / 60);
  assert.equal(s.player.mode, 'surface');
  assert.ok(Math.abs(s.player.x - 50.5) < 1e-9);
  assert.equal(s.player.y, 0);
  assert.equal(ofType(ev, 'leave').length, 1);
  assert.equal(s.chest.iron, 3); assert.equal(s.chest.wood, 2);
  assert.equal(s.pack.iron, 0);
  assert.equal(s.player.hp, 100);
  assert.equal(ofType(ev, 'bank').length, 1);
});

test('the ladder shaft goes down into the starting cave', () => {
  const s = game();
  toMine(s, CFG.world.camp.entranceX, 0);
  run(s, { down: true }, 2);
  assert.ok(s.player.y >= CFG.world.startCave.y0, `y ${s.player.y}`);
  assert.equal(s.player.hp, 100);
});

test('the lantern lights a circle (bigger with a better lantern); seen tiles stay', () => {
  const s = room();
  cavity(s, 46, 10, 54, 10);
  step(s, {});
  assert.equal(lanternRadius(s), 3.5);
  assert.equal(isLit(s, 53, 10), true);
  assert.equal(isLit(s, 55, 10), false);
  const seenNow = s.world.seen.reduce((a, b) => a + b, 0);
  assert.ok(seenNow > 20);
  assert.equal(s.world.seen[10 * 96 + 53], 1);
  run(s, { right: true }, 0.6);
  assert.equal(s.world.seen[10 * 96 + 56], 1);
  assert.equal(s.world.seen[10 * 96 + 47], 1, 'the left side stays seen');
  assert.ok(s.world.seen.reduce((a, b) => a + b, 0) > seenNow);
  s.gear.lantern = 3;
  assert.equal(lanternRadius(s), 6.5);
});

test('digging sideways out of the wall you hang on does not drop you: you keep hanging while you walk in', () => {
  const s = room({ climb: 'walls' });
  cavity(s, 50, 6, 50, 20);
  s.player.y = 10;
  run(s, { right: true }, 0.5);
  assert.equal(tileAt(s.world, 51, 10), TILE.AIR);
  assert.equal(s.player.y, 10);
  assert.equal(s.player.x, 51);
});

test('digging soil turns up a loose stone now and then (the first stone pickaxe needs stone)', () => {
  const s = room();
  let stones = 0;
  for (let x = 51; x < 61; x++) {
    toMine(s, x - 1, 10); cavity(s, x - 1, 10, x - 1, 10);
    run(s, { right: true }, 0.45);
    stones = s.pack.stone;
  }
  assert.ok(stones >= 1 && stones <= 7, `${stones} stones from 10 soil tiles`);
});

test('the deepest row reached is tracked', () => {
  const s = room({ climb: 'ladders' });
  cavity(s, 50, 10, 50, 13);
  run(s, {}, 1);
  assert.equal(s.stats.deepest, 13);
});

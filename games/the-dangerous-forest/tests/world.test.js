import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, countKinds, layerAt, tileAt, isSolidKind, itemOfTile, MINE_W, MINE_H } from '../src/world.js';
import { CFG, TILE } from '../src/config.js';

const W = CFG.world;
const ROWS = { soil: [0, 13], stone: [14, 29], slate: [30, 47], basalt: [48, 65] };

test('the same seed gives the same world, other seeds differ', () => {
  const a = createWorld(7), b = createWorld(7), c = createWorld(8);
  assert.deepEqual(a.tiles, b.tiles);
  assert.deepEqual(a.trees, b.trees);
  assert.deepEqual(a.mushrooms, b.mushrooms);
  assert.deepEqual(a.vault, b.vault);
  assert.notDeepEqual(a.tiles, c.tiles);
});

test('the mine is 96 x 72 and rows follow the layers', () => {
  const w = createWorld(3);
  assert.equal(w.tiles.length, MINE_W * MINE_H);
  assert.equal([MINE_W, MINE_H].join('x'), '96x72');
  assert.equal(layerAt(0), 0); assert.equal(layerAt(13), 0); assert.equal(layerAt(14), 1); assert.equal(layerAt(30), 2);
  assert.equal(layerAt(47), 2); assert.equal(layerAt(48), 3); assert.equal(layerAt(65), 3); assert.equal(layerAt(66), 4);
  // away from caves and deposits the host rock fills the layer: soil only holds soil, air, amethyst, the shaft
  const soil = countKinds(w, ...ROWS.soil);
  for (const k of Object.keys(soil)) assert.ok([TILE.SOIL, TILE.AIR, TILE.AMETHYST, TILE.LADDER, TILE.BEDROCK].includes(Number(k)), `soil row kind ${k}`);
  assert.ok(countKinds(w, ...ROWS.stone)[TILE.STONE] > 1000);
  assert.ok(countKinds(w, ...ROWS.slate)[TILE.SLATE] > 1000);
  assert.ok(countKinds(w, ...ROWS.basalt)[TILE.BASALT] > 1000);
});

test('the sides, the floor and the rows below the basalt are bedrock; the surface cannot be dug into from the sides', () => {
  const w = createWorld(3);
  for (let y = 0; y < MINE_H; y++) { assert.equal(tileAt(w, 0, y), TILE.BEDROCK); assert.equal(tileAt(w, MINE_W - 1, y), TILE.BEDROCK); }
  for (let x = 0; x < MINE_W; x++) { assert.equal(tileAt(w, x, MINE_H - 1), TILE.BEDROCK); assert.equal(tileAt(w, x, MINE_H - 2), TILE.BEDROCK); }
  assert.equal(tileAt(w, -1, 5), TILE.BEDROCK);
  assert.equal(tileAt(w, 5, -1), TILE.BEDROCK, 'there is no tile above the mine: the forest floor is not part of the grid');
  assert.equal(tileAt(w, 5, 999), TILE.BEDROCK);
});

test('the entrance shaft is a ladder from the top into a small starting cave', () => {
  for (const seed of [1, 2, 3]) {
    const w = createWorld(seed), x = W.camp.entranceX;
    for (let y = 0; y < W.shaftRows; y++) assert.equal(tileAt(w, x, y), TILE.LADDER);
    for (let y = W.startCave.y0; y <= W.startCave.y1; y++) for (let cx = W.startCave.x0; cx <= W.startCave.x1; cx++) assert.equal(tileAt(w, cx, y), TILE.AIR);
    assert.ok(!isSolidKind(tileAt(w, x, 0)));
  }
});

test('the vault: a block of vault stone with the prize room inside and one door in the roof at a seeded x', () => {
  const xs = new Set();
  for (let seed = 1; seed <= 12; seed++) {
    const w = createWorld(seed), v = w.vault;
    xs.add(v.doorX);
    assert.equal(v.x1 - v.x0 + 1, W.vaultW);
    assert.equal(v.roomY1 - v.roomY0 + 1, W.vaultH);
    const k = countKinds(w, W.vaultY0, W.vaultY1);
    assert.equal(k[TILE.DOOR], 1);
    assert.equal(k[TILE.PRIZE], W.vaultW * W.vaultH);
    assert.equal(tileAt(w, v.doorX, v.doorY), TILE.DOOR);
    assert.ok(v.doorX > v.x0 && v.doorX < v.x1);
    // the room is closed: every neighbour of a prize tile is prize, vault stone or the door
    for (let y = v.roomY0; y <= v.roomY1; y++) for (let x = v.x0 - 1; x <= v.x1 + 1; x++) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        assert.ok([TILE.PRIZE, TILE.VAULT, TILE.DOOR, TILE.BEDROCK].includes(tileAt(w, x + dx, y + dy)) || tileAt(w, x, y) !== TILE.PRIZE, `seed ${seed} leak at ${x},${y}`);
      }
    }
    assert.equal(countKinds(w).hasOwnProperty(TILE.VAULT), true);
  }
  assert.ok(xs.size > 3, 'the door moves with the seed');
});

test('gems and iron: counts per layer, deeper favours better gems, diamonds only in basalt, iron from stone down', () => {
  for (const seed of [1, 2, 3, 4]) {
    const w = createWorld(seed);
    const by = Object.fromEntries(Object.entries(ROWS).map(([n, [a, b]]) => [n, countKinds(w, a, b)]));
    const n = (layer, kind) => by[layer][TILE[kind]] || 0;
    assert.equal(n('soil', 'IRON'), 0);
    for (const l of ['stone', 'slate', 'basalt']) assert.ok(n(l, 'IRON') >= 6, `${l} iron`);
    for (const l of ['soil', 'stone', 'slate', 'basalt']) assert.equal(n(l, 'DIAMOND') > 0, l === 'basalt', `${l} diamond`);
    assert.ok(n('basalt', 'DIAMOND') >= 3);
    assert.ok(n('soil', 'AMETHYST') > 0 && n('stone', 'AMETHYST') > 0);
    assert.equal(n('soil', 'SAPPHIRE') + n('stone', 'SAPPHIRE'), 0);
    assert.equal(n('soil', 'RUBY') + n('stone', 'RUBY'), 0);
    assert.ok(n('basalt', 'RUBY') > n('slate', 'RUBY'));
    assert.ok(n('basalt', 'SAPPHIRE') > n('stone', 'SAPPHIRE'));
    assert.ok(n('stone', 'EMERALD') + n('slate', 'EMERALD') + n('basalt', 'EMERALD') >= 6);
  }
});

test('itemOfTile names ore and gems only', () => {
  assert.equal(itemOfTile(TILE.IRON), 'iron');
  assert.equal(itemOfTile(TILE.DIAMOND), 'diamond');
  assert.equal(itemOfTile(TILE.STONE), null);
  assert.equal(itemOfTile(TILE.AIR), null);
});

test('natural caves exist in every layer', () => {
  const w = createWorld(2);
  for (const [name, [a, b]] of Object.entries(ROWS)) assert.ok((countKinds(w, a, b)[TILE.AIR] || 0) > 20, name);
});

test('trees stand on both sides of the camp, 3 to 5 tiles apart, none near the camp', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const w = createWorld(seed), t = w.trees;
    assert.ok(t.length >= 15 && t.length <= 30, `${t.length} trees`);
    assert.ok(t.some((x) => x.x < W.camp.x) && t.some((x) => x.x > W.camp.x));
    for (const x of t) assert.ok(Math.abs(x.x - W.camp.x) >= W.trees.campClear - 0.01, `tree at ${x.x}`);
    for (let i = 1; i < t.length; i++) {
      const gap = t[i].x - t[i - 1].x;
      assert.ok(gap >= 3 - 0.1, `gap ${gap}`);
      if (Math.abs(t[i].x - W.camp.x) > W.trees.campClear + 5 && Math.abs(t[i - 1].x - W.camp.x) > W.trees.campClear + 5) assert.ok(gap <= 5.1, `gap ${gap}`);
    }
    for (const x of t) assert.ok(x.h >= 3.4 && x.h <= 4.8 && !x.chopped && x.hits === 0);
  }
});

test('mushroom spots: 12 in the forest, 6 present', () => {
  const w = createWorld(4);
  assert.equal(w.mushrooms.length, 12);
  assert.equal(w.mushrooms.filter((m) => m.present).length, 6);
  for (const m of w.mushrooms) assert.ok(Math.abs(m.x - W.camp.x) >= W.mushrooms.campClear);
});

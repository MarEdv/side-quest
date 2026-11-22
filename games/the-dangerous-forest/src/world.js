// The world (W-1..W-4, PZ-1): createWorld(seed) builds the mine grid, the entrance shaft, the vault with its door, and the
// trees and mushroom spots on the forest floor. Pure and deterministic: the same seed gives the same world. The mine is a
// Uint8Array of TILE kinds, index = y * w + x (config.js). Only the generated starting point lives here; the game mutates
// `tiles`, the trees and the mushrooms as it is played.
import { createRng } from './kit/rng.js';
import { CFG, TILE } from './config.js';

const W = CFG.world;
export const MINE_W = W.w;
export const MINE_H = W.h;

// Solid kinds: everything from soil to the vault door. Air, ladders and the prize room can be stood in.
export const isSolidKind = (k) => k >= TILE.SOIL && k <= TILE.DOOR;
// Kinds that are never dug: bedrock and the vault's own stone (the door is opened with the key, not dug).
export const isUndiggable = (k) => k === TILE.BEDROCK || k === TILE.VAULT;
export const isOre = (k) => k === TILE.IRON;
export const isGem = (k) => k >= TILE.AMETHYST && k <= TILE.DIAMOND;

// Layer index of a row: 0 soil, 1 stone, 2 slate, 3 basalt, 4 the vault block and below (the index is also the pickaxe
// tier needed to dig the rock, up to 3).
export function layerAt(y) {
  for (let i = 0; i < W.layers.length; i++) if (y <= W.layers[i].y1) return i;
  return W.layers.length;
}

export const tileAt = (world, x, y) => (x < 0 || y < 0 || x >= world.w || y >= world.h ? TILE.BEDROCK : world.tiles[y * world.w + x]);
export const setTile = (world, x, y, kind) => { if (x >= 0 && y >= 0 && x < world.w && y < world.h) world.tiles[y * world.w + x] = kind; };

// Item name of a gem / ore tile ('amethyst' ... 'diamond', 'iron'); null for other kinds.
const KIND_NAME = Object.fromEntries(Object.entries(TILE).map(([name, id]) => [id, name.toLowerCase()]));
export const itemOfTile = (k) => (isGem(k) || isOre(k) ? KIND_NAME[k] : null);

function fillRock(world) {
  const { tiles, w, h } = world;
  tiles.fill(TILE.BEDROCK);
  for (const layer of W.layers) {
    for (let y = layer.y0; y <= layer.y1; y++) for (let x = 1; x < w - 1; x++) tiles[y * w + x] = TILE[layer.tile];
  }
  // rows below the basalt stay bedrock until the vault is cut (carveVault)
}

function carveStart(world) {
  const x = W.camp.entranceX, c = W.startCave;
  for (let y = 0; y < W.shaftRows; y++) setTile(world, x, y, TILE.LADDER);
  for (let y = c.y0; y <= c.y1; y++) for (let cx = c.x0; cx <= c.x1; cx++) setTile(world, cx, y, TILE.AIR);
}

// Random-walk tunnels per layer. They stay clear of the starting cave rows and the row above the vault.
function carveCaves(world, rng) {
  const { w } = world;
  for (const spec of W.caves) {
    const layer = W.layers.find((l) => l.name === spec.layer);
    const y0 = Math.max(layer.y0, W.startCave.y1 + 2), y1 = Math.min(layer.y1, W.vaultY0 - 2);
    for (let n = 0; n < spec.walkers; n++) {
      let x = rng.int(4, w - 5), y = rng.int(y0, y1);
      let dx = rng.chance(0.5) ? 1 : -1, dy = 0;
      const steps = rng.int(spec.steps[0], spec.steps[1]);
      for (let i = 0; i < steps; i++) {
        setTile(world, x, y, TILE.AIR);
        if (rng.chance(spec.big)) for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (ay + y >= y0 && ay + y <= y1 && ax + x >= 2 && ax + x <= w - 3) setTile(world, x + ax, y + ay, TILE.AIR);
        }
        if (rng.chance(0.3)) {
          if (rng.chance(0.65)) { dx = rng.chance(0.5) ? 1 : -1; dy = 0; } else { dy = rng.chance(0.5) ? 1 : -1; dx = 0; }
        }
        x = Math.min(w - 3, Math.max(3, x + dx));
        y = Math.min(y1, Math.max(y0, y + dy));
      }
    }
  }
}

// Clumps of ore and gems on solid host tiles of a layer; counts are guaranteed per layer (config deposits).
function placeDeposits(world, rng) {
  const { w } = world;
  for (const layer of W.layers) {
    const host = TILE[layer.tile];
    const specs = W.deposits[layer.name] || [];
    for (const spec of specs) {
      for (let n = 0; n < spec.n; n++) {
        // a few tries to find a host tile that is not next to the starting shaft
        let x = 0, y = 0, found = false;
        for (let tries = 0; tries < 60 && !found; tries++) {
          x = rng.int(2, w - 3); y = rng.int(layer.y0, layer.y1);
          found = tileAt(world, x, y) === host && !(y <= W.startCave.y1 + 1 && Math.abs(x - W.camp.entranceX) <= 6);
        }
        if (!found) continue;
        const size = rng.int(spec.size[0], spec.size[1]);
        setTile(world, x, y, TILE[spec.kind]);
        for (let i = 1; i < size; i++) {
          const [ax, ay] = rng.pick([[1, 0], [-1, 0], [0, 1], [0, -1]]);
          if (tileAt(world, x + ax, y + ay) === host) { x += ax; y += ay; setTile(world, x, y, TILE[spec.kind]); }
        }
      }
    }
  }
}

// The sealed vault: a block of vault stone, the prize room inside it, one door in the roof at a seeded x. Rows beside it
// stay bedrock. Returns where everything is (the renderer and the bot read it).
function carveVault(world, rng) {
  const x0 = rng.int(W.vaultXRange[0], W.vaultXRange[1]);
  const x1 = x0 + W.vaultW - 1;
  const top = W.vaultY0, bottom = top + W.vaultH; // interior rows top+1 .. bottom
  for (let y = top; y <= bottom; y++) for (let x = x0 - 1; x <= x1 + 1; x++) setTile(world, x, y, TILE.VAULT);
  for (let y = top + 1; y <= bottom; y++) for (let x = x0; x <= x1; x++) setTile(world, x, y, TILE.PRIZE);
  const doorX = rng.int(x0 + 1, x1 - 1);
  setTile(world, doorX, top, TILE.DOOR);
  // the basalt right above the roof is solid so the door cannot be reached from a cave by accident
  for (let x = x0 - 1; x <= x1 + 1; x++) if (tileAt(world, x, top - 1) === TILE.AIR) setTile(world, x, top - 1, TILE.BASALT);
  return { x0, x1, y0: top, y1: bottom, doorX, doorY: top, roomY0: top + 1, roomY1: bottom };
}

// Trees along the forest floor on both sides of the camp, spaced 3..5 tiles, none within `campClear` of the camp.
function plantTrees(rng) {
  const trees = [];
  const T = W.trees;
  let x = T.first + rng.range(0, 1.5);
  while (x <= T.last) {
    if (Math.abs(x - W.camp.x) >= T.campClear) {
      trees.push({ id: trees.length, x: Math.round(x * 10) / 10, h: Math.round(rng.range(T.height[0], T.height[1]) * 10) / 10, hits: 0, chopped: false });
    }
    x += rng.range(T.spacing[0], T.spacing[1]);
  }
  return trees;
}

function scatterMushrooms(rng, trees) {
  const M = W.mushrooms, spots = [];
  let guard = 0;
  while (spots.length < M.spots && guard++ < 500) {
    const x = Math.round(rng.range(3, W.surfaceW - 3) * 10) / 10;
    if (Math.abs(x - W.camp.x) < M.campClear) continue;
    if (trees.some((t) => Math.abs(t.x - x) < 1)) continue;
    if (spots.some((m) => Math.abs(m.x - x) < 2)) continue;
    spots.push({ id: spots.length, x, present: false });
  }
  const order = spots.map((_, i) => i).sort(() => rng.next() - 0.5);
  for (const i of order.slice(0, M.perDay)) spots[i].present = true;
  return spots;
}

export function createWorld(seed) {
  const rng = createRng(seed);
  const world = { seed, w: W.w, h: W.h, tiles: new Uint8Array(W.w * W.h), seen: new Uint8Array(W.w * W.h) };
  fillRock(world);
  carveStart(world);
  carveCaves(world, rng);
  placeDeposits(world, rng);
  world.vault = carveVault(world, rng);
  world.trees = plantTrees(rng);
  world.mushrooms = scatterMushrooms(rng, world.trees);
  world.camp = { ...W.camp };
  return world;
}

// How many tiles of each kind a layer holds (tests and the bot's planning).
export function countKinds(world, y0 = 0, y1 = world.h - 1) {
  const out = {};
  for (let y = y0; y <= y1; y++) for (let x = 0; x < world.w; x++) { const k = world.tiles[y * world.w + x]; out[k] = (out[k] || 0) + 1; }
  return out;
}

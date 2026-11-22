// Every tuning number of The Dangerous Forest in one frozen object (D8, D10+). Pure data, no logic.
// Units: tiles and seconds. Mine coordinates are integer tiles: x 0..95 left to right, y 0..71 top to bottom, row 0 is the
// first row under the forest floor. Surface coordinates: x in tiles (float), y is the height above the forest floor (up).
// See docs/DECISIONS.md D10..
const freeze = (o) => {
  for (const v of Object.values(o)) if (v && typeof v === 'object') freeze(v);
  return Object.freeze(o);
};

// Tile kinds in the mine's Uint8Array (index = y * W + x).
export const TILE = freeze({
  AIR: 0, SOIL: 1, STONE: 2, SLATE: 3, BASALT: 4, IRON: 5, AMETHYST: 6, TOPAZ: 7, EMERALD: 8, SAPPHIRE: 9, RUBY: 10,
  DIAMOND: 11, BEDROCK: 12, VAULT: 13, DOOR: 14, LADDER: 15, PRIZE: 16,
});

export const CFG = freeze({
  fps: 60,
  dt: 1 / 60,

  // Day and night (cycle.js, DN-1). The last `dusk` seconds of the day are dusk. `fast` is how much faster time runs
  // while the player is shut in (nightfall=lockin) or has fainted.
  cycle: {
    normal: { day: 150, dusk: 20, night: 90 },
    short: { day: 60, dusk: 10, night: 40 },
  },
  fast: 8,

  // The world (world.js). Layers are row ranges (inclusive); vault rows hold the sealed vault, below it bedrock.
  world: {
    w: 96, h: 72, surfaceW: 96,
    layers: [
      { name: 'soil', y0: 0, y1: 13, tile: 'SOIL' },
      { name: 'stone', y0: 14, y1: 29, tile: 'STONE' },
      { name: 'slate', y0: 30, y1: 47, tile: 'SLATE' },
      { name: 'basalt', y0: 48, y1: 65, tile: 'BASALT' },
    ],
    vaultY0: 66, vaultY1: 69,          // rows of the vault block (outside the vault these rows are bedrock)
    vaultW: 12, vaultH: 3,             // the prize room's interior: rows vaultY0+1 .. vaultY0+3
    vaultXRange: [8, 74],              // the interior's left x is drawn from this range (seeded)
    camp: { x: 48, radius: 6, hutX0: 43.5, hutX1: 47.5, smithX: 46, smithRange: 3, arriveX: 48.5, entranceX: 50 },
    shaftRows: 4,                      // ladder rows of the entrance shaft (rows 0..3)
    startCave: { x0: 47, x1: 53, y0: 4, y1: 6 },
    trees: { first: 3, last: 93, spacing: [3, 5], campClear: 6, height: [3.4, 4.8] },
    mushrooms: { spots: 12, perDay: 6, campClear: 4 },
    // Natural caves: random-walk tunnels per layer: walkers, steps, brush radius (0 = 1 tile, 1 = a plus shape).
    caves: [
      { layer: 'soil', walkers: 2, steps: [10, 20], big: 0.2 },
      { layer: 'stone', walkers: 5, steps: [14, 32], big: 0.3 },
      { layer: 'slate', walkers: 6, steps: [14, 34], big: 0.3 },
      { layer: 'basalt', walkers: 6, steps: [14, 34], big: 0.3 },
    ],
    // Deposits: n clumps of `size` tiles each (a clump grows by random neighbours in the same layer). Counts are
    // guaranteed (same seed, same mine); deeper layers favour better gems, diamonds only in basalt (W-4).
    deposits: {
      soil: [{ kind: 'AMETHYST', n: 5, size: [1, 1] }],
      stone: [
        { kind: 'IRON', n: 14, size: [1, 3] }, { kind: 'AMETHYST', n: 6, size: [1, 2] }, { kind: 'TOPAZ', n: 7, size: [1, 2] },
        { kind: 'EMERALD', n: 3, size: [1, 1] },
      ],
      slate: [
        { kind: 'IRON', n: 16, size: [1, 3] }, { kind: 'AMETHYST', n: 4, size: [1, 2] }, { kind: 'TOPAZ', n: 5, size: [1, 2] },
        { kind: 'EMERALD', n: 6, size: [1, 2] }, { kind: 'SAPPHIRE', n: 5, size: [1, 2] }, { kind: 'RUBY', n: 2, size: [1, 1] },
      ],
      basalt: [
        { kind: 'IRON', n: 14, size: [1, 3] }, { kind: 'EMERALD', n: 3, size: [1, 1] }, { kind: 'SAPPHIRE', n: 7, size: [1, 2] },
        { kind: 'RUBY', n: 5, size: [1, 2] }, { kind: 'DIAMOND', n: 5, size: [1, 1] },
      ],
    },
  },

  // Items: gem values (S-1). Everything the pack and the chest can hold.
  gems: { AMETHYST: 5, TOPAZ: 10, EMERALD: 20, SAPPHIRE: 35, RUBY: 50, DIAMOND: 100 },
  items: ['wood', 'stone', 'iron', 'teeth', 'heart', 'mushroom', 'amethyst', 'topaz', 'emerald', 'sapphire', 'ruby', 'diamond'],
  gemItems: ['amethyst', 'topaz', 'emerald', 'sapphire', 'ruby', 'diamond'],
  packCap: { stone: 20 },            // the rock is heavy: at most this much carried

  // Digging (mine.js, MI-2). Seconds per tile with the least pickaxe that can break it; each better pickaxe is x tierMult.
  // Pickaxe tiers: 0 wood, 1 stone, 2 iron, 3 gem = the layer index that tier can dig.
  dig: {
    base: { soil: 0.35, stone: 0.6, slate: 0.8, basalt: 1.0 },
    tierMult: 0.75,
    ore: 1.2, gem: 1.3,              // ore and gem tiles take longer than their host rock
    door: 0.8,                       // opening the vault door with the key
    soilStone: 0.3,                  // share of soil tiles with a loose stone in them (the first stone pickaxe needs stone, D10)
    hintEvery: 1.2,                  // seconds between "too hard" / "locked" hints for the same wall
  },
  mine: {
    walk: 6, climb: 4, fall: 14,     // tiles per second
    safeFall: 4, fallDamage: 10,     // tiles you may fall unhurt; hp lost per tile beyond
    recall: 2,                       // seconds holding still to be pulled back to camp (MI-5)
    lantern: [3.5, 5, 6.5],          // light radius in tiles per lantern level (MI-6)
    hold: 0.4,                       // seconds you keep hanging after digging out of the wall you hang on
    ladderGive: 5,
  },

  // The player (surface.js, zombies.js).
  player: {
    hp: 100, width: 0.6, height: 1.7,
    walk: 4.5, gravity: 32, jump: 11,
    xMin: 1, xMax: 95,               // the forest at the world's edge cannot be passed
    iframes: 0.35,                   // seconds of grace after a hit
    potionHeal: 50,
    enterReach: 0.9,                 // how close to the middle of the shaft to go down
    pickupReach: 0.7,
  },
  // Weapons, armour, pickaxes by tier. Reach in tiles in front of the player, knock = tiles a hit pushes a walker.
  weapons: [
    { id: 'fists', dmg: 8, reach: 0.9, knock: 0.25 },
    { id: 'club', dmg: 14, reach: 1.1, knock: 0.35 },
    { id: 'ironSword', dmg: 24, reach: 1.3, knock: 0.5 },
    { id: 'gemSword', dmg: 40, reach: 1.5, knock: 0.7 },
  ],
  cooldown: 0.4,                     // seconds between attacks
  armour: [0, 0.2, 0.4, 0.6],        // damage reduction by tier: none, bark, iron, gem
  chop: { hits: 3, wood: 3, reach: 1.0 },

  // Zombies (zombies.js, NI-1..NI-4).
  zombie: {
    kinds: {
      walker: { hp: 40, dmg: 10, speed: 1.5, windup: 0.45, recover: 0.8, teeth: [1, 1], knock: 1, heart: 0 },
      runner: { hp: 24, dmg: 6, speed: 3.0, windup: 0.35, recover: 0.6, teeth: [1, 2], knock: 1, heart: 0 },
      brute: { hp: 120, dmg: 20, speed: 0.9, windup: 0.55, recover: 1.0, teeth: [2, 3], knock: 0.4, heart: 1 },
    },
    reach: 1.25,                     // starts a wind-up this close (horizontal distance between centres)
    hitReach: 1.5,                   // the blow lands when the player is still this close at the end of the wind-up
    hitHeight: 1.1,                  // jump higher than this and the blow misses
    eyes: 1.5,                       // seconds glowing in the tree before the jump
    dropDamage: 12, dropReach: 0.8,
    gravity: 28,
    knockDecay: 10, stun: 0.15,
    interruptDmg: 20,                // a hit with at least this much damage cancels a wind-up (iron and gem swords)
    separation: 0.45,
    retreatSpeed: 2, climb: 1.5,     // at dawn: walk back to the tree, then climb for this long
    // Night n brings round((4 + 3 (n - 1)) * count) zombies; kind shares per night: [walker, runner, brute] (NI-2).
    base: 5, perNight: 4,
    mix: [[1, 0, 0], [0.7, 0.3, 0], [0.55, 0.3, 0.15]], // night 1, night 2, night 3+
    minBrutes: 1,                    // from night 3 at least this many brutes (the heart for the key)
    hpPerNight: 0.1,                 // hit points grow this much per night after the first
    wakeStart: 2, wakeSpread: 0.5,  // first one wakes this long after dark; the rest within this share of the night
  },
  difficulty: {
    easy: { count: 0.6, damage: 0.7 },
    normal: { count: 1, damage: 1 },
    hard: { count: 1.4, damage: 1.3 },
  },

  // The stone over the mine entrance (DN-3): seconds it takes to roll.
  stone: { roll: 3 },

  // The smith (smith.js, SM-2). Tiers in order within a line. `give` is for items that go in the pack, not gear.
  recipes: [
    { id: 'stonePick', line: 'pick', tier: 1, cost: { stone: 6, wood: 3 } },
    { id: 'ironPick', line: 'pick', tier: 2, cost: { iron: 5, wood: 4, topaz: 2 } },
    { id: 'gemPick', line: 'pick', tier: 3, cost: { iron: 8, emerald: 2, sapphire: 2 } },
    { id: 'club', line: 'weapon', tier: 1, cost: { wood: 4 } },
    { id: 'ironSword', line: 'weapon', tier: 2, cost: { iron: 4, wood: 2, teeth: 3 } },
    { id: 'gemSword', line: 'weapon', tier: 3, cost: { iron: 6, ruby: 2, teeth: 6 } },
    { id: 'barkArmour', line: 'armour', tier: 1, cost: { wood: 8 } },
    { id: 'ironArmour', line: 'armour', tier: 2, cost: { iron: 8, teeth: 4 } },
    { id: 'gemArmour', line: 'armour', tier: 3, cost: { iron: 10, sapphire: 2, heart: 1 } },
    { id: 'lantern2', line: 'lantern', tier: 2, cost: { iron: 3, amethyst: 2 } },
    { id: 'lantern3', line: 'lantern', tier: 3, cost: { iron: 4, topaz: 2, teeth: 2 } },
    { id: 'ladders', line: 'ladders', tier: 0, cost: { wood: 2 } },
    { id: 'potion', line: 'potion', tier: 0, cost: { mushroom: 3 } },
    { id: 'key', line: 'key', tier: 1, cost: { diamond: 1, iron: 6, teeth: 8, heart: 1 } },
  ],
  // The order the smith's hints and the bots follow towards the vault key (SM-4).
  priority: ['stonePick', 'club', 'ironPick', 'barkArmour', 'lantern2', 'ironSword', 'gemPick', 'key', 'ironArmour', 'gemSword', 'gemArmour', 'lantern3'],

  // Score (S-1) and the prize room (PZ-3).
  score: {
    zombie: 10,
    prize: 1500,                     // the treasure in the prize room
    fastDays: 12, perDay: 100,       // winning on day d gives max(0, fastDays - d) * perDay
  },
});

export const CYCLES = Object.freeze(Object.keys(CFG.cycle));
export const DIFFICULTIES = Object.freeze(Object.keys(CFG.difficulty));
export const LAYERS = Object.freeze(CFG.world.layers.map((l) => l.name).concat('vault'));
export const KINDS = Object.freeze(Object.keys(CFG.zombie.kinds));
export const RECIPE_IDS = Object.freeze(CFG.recipes.map((r) => r.id));
export const WEAPON_IDS = Object.freeze(CFG.weapons.map((w) => w.id));

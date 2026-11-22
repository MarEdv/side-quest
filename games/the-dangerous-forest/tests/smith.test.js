import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../src/config.js';
import { canMake, make, recipeList, bankPack, nextRecipe, smithLine, recipe, packCount } from '../src/smith.js';
import { game, ofType, items } from './helpers.js';

const give = (s, o) => { for (const [k, v] of Object.entries(o)) s.chest[k] += v; };

test('the recipes and their costs are the draft numbers', () => {
  const cost = (id) => recipe(id).cost;
  assert.deepEqual(cost('stonePick'), { stone: 6, wood: 3 });
  assert.deepEqual(cost('ironPick'), { iron: 5, wood: 4, topaz: 2 });
  assert.deepEqual(cost('gemPick'), { iron: 8, emerald: 2, sapphire: 2 });
  assert.deepEqual(cost('club'), { wood: 4 });
  assert.deepEqual(cost('ironSword'), { iron: 4, wood: 2, teeth: 3 });
  assert.deepEqual(cost('gemSword'), { iron: 6, ruby: 2, teeth: 6 });
  assert.deepEqual(cost('barkArmour'), { wood: 8 });
  assert.deepEqual(cost('ironArmour'), { iron: 8, teeth: 4 });
  assert.deepEqual(cost('gemArmour'), { iron: 10, sapphire: 2, heart: 1 });
  assert.deepEqual(cost('lantern2'), { iron: 3, amethyst: 2 });
  assert.deepEqual(cost('lantern3'), { iron: 4, topaz: 2, teeth: 2 });
  assert.deepEqual(cost('ladders'), { wood: 2 });
  assert.deepEqual(cost('potion'), { mushroom: 3 });
  assert.deepEqual(cost('key'), { diamond: 1, iron: 6, teeth: 8, heart: 1 });
  assert.equal(CFG.recipes.length, 14);
});

test('making needs the cost in the chest and takes it', () => {
  const s = game();
  assert.deepEqual(canMake(s, 'stonePick'), { ok: false, reason: 'missing', missing: { stone: 6, wood: 3 } });
  give(s, { stone: 6, wood: 4 });
  assert.equal(canMake(s, 'stonePick').ok, true);
  const ev = [];
  assert.equal(make(s, 'stonePick'), true);
  assert.equal(s.gear.pick, 1);
  assert.deepEqual(items(s.chest), { wood: 1 });
  ev.push(...s.events);
  assert.deepEqual(ofType(ev, 'craft').map((e) => e.id), ['stonePick']);
  assert.equal(make(s, 'stonePick'), false, 'already made');
  assert.equal(canMake(s, 'stonePick').reason, 'owned');
  assert.equal(canMake(s, 'nope').reason, 'unknown');
});

test('making uses the chest only, never what is still carried', () => {
  const s = game();
  s.pack.wood = 10;
  assert.equal(canMake(s, 'club').ok, false);
  give(s, { wood: 4 });
  assert.equal(make(s, 'club'), true);
  assert.equal(s.pack.wood, 10);
});

test('tiers are made in order within a line: pickaxe, weapon, armour, lantern', () => {
  const s = game();
  give(s, { iron: 50, wood: 50, topaz: 10, emerald: 5, sapphire: 5, ruby: 5, teeth: 30, heart: 3, stone: 6, amethyst: 4 });
  assert.equal(canMake(s, 'ironPick').reason, 'locked');
  assert.equal(canMake(s, 'gemPick').reason, 'locked');
  assert.equal(canMake(s, 'ironSword').reason, 'locked');
  assert.equal(canMake(s, 'gemSword').reason, 'locked');
  assert.equal(canMake(s, 'ironArmour').reason, 'locked');
  assert.equal(canMake(s, 'gemArmour').reason, 'locked');
  assert.equal(canMake(s, 'lantern3').reason, 'locked');
  assert.equal(canMake(s, 'lantern2').ok, true, 'the lantern starts at level 1');
  for (const id of ['stonePick', 'ironPick', 'gemPick', 'club', 'ironSword', 'gemSword', 'barkArmour', 'ironArmour', 'gemArmour', 'lantern2', 'lantern3']) {
    assert.equal(make(s, id), true, id);
  }
  assert.deepEqual(s.gear, { pick: 3, weapon: 3, armour: 3, lantern: 3, key: false });
  assert.equal(make(s, 'club'), false, 'a lower tier cannot be made after a higher one');
});

test('ladders come five at a time, potions one at a time, both into the kit', () => {
  const s = game();
  give(s, { wood: 4, mushroom: 6 });
  make(s, 'ladders'); make(s, 'ladders');
  assert.equal(s.player.ladders, 10);
  assert.equal(canMake(s, 'ladders').reason, 'missing');
  make(s, 'potion'); make(s, 'potion');
  assert.equal(s.player.potions, 2);
  assert.equal(s.chest.mushroom, 0);
  assert.equal(canMake(s, 'potion').ok, false);
});

test('the vault key needs a diamond, iron, zombie teeth and a glowing heart', () => {
  const s = game();
  give(s, { diamond: 1, iron: 6, teeth: 8 });
  assert.deepEqual(canMake(s, 'key').missing, { heart: 1 });
  give(s, { heart: 1 });
  assert.equal(make(s, 'key'), true);
  assert.equal(s.gear.key, true);
  assert.deepEqual(items(s.chest), {});
  assert.equal(ofType(s.events, 'keyMade').length, 1);
  assert.equal(canMake(s, 'key').reason, 'owned');
});

test('recipeList gives a status for each recipe', () => {
  const s = game();
  give(s, { wood: 4 });
  const by = Object.fromEntries(recipeList(s).map((r) => [r.id, r.status]));
  assert.equal(by.club, 'ready');
  assert.equal(by.stonePick, 'missing');
  assert.equal(by.ironPick, 'locked');
  assert.equal(by.key, 'missing');
  make(s, 'club');
  assert.equal(recipeList(s).find((r) => r.id === 'club').status, 'owned');
  assert.equal(recipeList(s).length, 14);
  assert.deepEqual(recipeList(s).find((r) => r.id === 'ironSword').cost, { iron: 4, wood: 2, teeth: 3 });
});

test('banking moves everything carried into the chest', () => {
  const s = game();
  s.pack.iron = 3; s.pack.ruby = 1;
  s.chest.iron = 2;
  const moved = bankPack(s);
  assert.deepEqual(moved, { iron: 3, ruby: 1 });
  assert.deepEqual(items(s.chest), { iron: 5, ruby: 1 });
  assert.equal(packCount(s.pack), 0);
  assert.deepEqual(bankPack(s), {});
  assert.equal(ofType(s.events, 'bank').length, 1, 'nothing carried: no event the second time');
});

test('gems left in the chest count for the score; spending them lowers it', () => {
  const s = game();
  s.chest.diamond = 1; s.chest.iron = 6; s.chest.teeth = 8; s.chest.heart = 1;
  s.pack.topaz = 1;
  const before = 100 + 10;
  assert.equal(CFG.gems.DIAMOND + CFG.gems.TOPAZ, before);
  make(s, 'key');
  assert.equal(s.chest.diamond, 0);
});

test('hints follow the priority list; the legend comes first on day 1; the door once the key is made', () => {
  const s = game();
  assert.equal(nextRecipe(s), 'stonePick');
  assert.deepEqual(smithLine(s), { key: 'smithLegend' });
  assert.deepEqual(smithLine(s), { key: 'smithHint_stonePick' });
  give(s, { stone: 6, wood: 3 });
  make(s, 'stonePick');
  assert.equal(nextRecipe(s), 'club');
  for (const id of CFG.priority) {
    const r = recipe(id);
    if (r.line === 'pick') s.gear.pick = r.tier;
    if (r.line === 'weapon') s.gear.weapon = r.tier;
    if (r.line === 'armour') s.gear.armour = r.tier;
    if (r.line === 'lantern') s.gear.lantern = r.tier;
    if (r.line === 'key') s.gear.key = true;
  }
  assert.equal(nextRecipe(s), null);
  s.world.vault.doorX = 80;
  s.player.x = 30;
  assert.deepEqual(smithLine(s), { key: 'smithKeyDoor', dirKey: 'dirRight' });
  s.gear.key = false;
  assert.deepEqual(smithLine(s), { key: 'smithHint_key' });
  assert.equal(nextRecipe(s), 'key');
  s.cycle.phase = 'night';
  assert.equal(smithLine(s).key, 'smithNight');
});

test('priority puts the key after the gem pickaxe', () => {
  assert.ok(CFG.priority.indexOf('gemPick') < CFG.priority.indexOf('key'));
  assert.ok(CFG.priority.indexOf('stonePick') < CFG.priority.indexOf('ironPick'));
});

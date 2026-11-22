import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { LANGS, STRINGS, t, setLang, getLang, backHref, clock } from '../src/i18n.js';
import { stringProblems, missingHtmlKeys } from '../src/kit/lang.js';
import { CFG, CYCLES, DIFFICULTIES, LAYERS, RECIPE_IDS, WEAPON_IDS } from '../src/config.js';

test('English and Swedish have the same keys and placeholders', () => {
  assert.deepEqual(LANGS, ['en', 'sv']);
  assert.deepEqual(stringProblems(STRINGS), []);
});

// index.html is a placeholder until the browser layer lands; once it has data-i18n keys they must exist.
test('every data-i18n key in index.html exists', (tt) => {
  const file = new URL('../index.html', import.meta.url);
  if (!existsSync(file)) return tt.skip('no index.html yet');
  assert.deepEqual(missingHtmlKeys(readFileSync(file, 'utf8'), STRINGS), []);
});

test('cycles, difficulties, layers, items, tools and recipes have names in both languages', () => {
  const both = (key) => assert.ok(STRINGS.en[key] && STRINGS.sv[key], key);
  for (const k of CYCLES) both(`cycle_${k}`);
  for (const k of DIFFICULTIES) both(`diff_${k}`);
  for (const k of LAYERS) both(`layer_${k}`);
  for (const k of CFG.items) both(`item_${k}`);
  for (const k of WEAPON_IDS) both(`weapon_${k}`);
  for (let i = 0; i < 4; i++) { both(`pick_${i}`); both(`armour_${i}`); }
  for (let i = 1; i <= 3; i++) both(`lantern_${i}`);
  for (const k of RECIPE_IDS) { both(`recipe_${k}`); both(`recipeDesc_${k}`); }
  for (const k of CFG.priority) both(`smithHint_${k}`);
  for (let n = 1; n <= 6; n++) both(`howto${n}`);
});

test('every recipe id the priority list names exists', () => {
  for (const k of CFG.priority) assert.ok(RECIPE_IDS.includes(k), k);
});

test('t fills placeholders and follows the current language', (tt) => {
  tt.after(() => setLang('en'));
  assert.equal(getLang(), 'en');
  assert.equal(t('toastItem', { n: 2, item: 'Topaz' }), '+2 Topaz');
  assert.equal(t('hudDay', { n: 3 }, 'sv'), 'Dag 3');
  setLang('sv');
  assert.equal(t('resume'), 'Fortsätt');
  assert.equal(t('nope'), 'nope');
});

test('the back link goes to the launcher and hands the language back', () => {
  assert.equal(backHref('en'), '../../?lang=en');
  assert.equal(backHref('sv'), '../../?lang=sv');
  assert.equal(backHref('xx'), '../../?lang=en');
  setLang('sv');
  assert.equal(backHref(), '../../?lang=sv');
  assert.equal(t('back'), 'Tillbaka till spelen');
  setLang('en');
  assert.equal(t('back'), 'Back to games');
});

test('clock formats m:ss', () => {
  assert.equal(clock(125), '2:05');
  assert.equal(clock(0), '0:00');
  assert.equal(clock(-3), '0:00');
  assert.equal(clock(59.2), '1:00');
});

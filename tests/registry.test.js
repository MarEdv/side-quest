import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { validateMeta, toEntry, sortGames, serialize } from '../src/registry.js';
import { collect, precacheList, withPrecache, ROOT } from '../tools/build-registry.mjs';

test('every games/<slug>/ has a valid game.json and index.html', () => {
  const { errors, games } = collect();
  assert.deepEqual(errors, []);
  assert.ok(games.length >= 2);
});

test('games.json is in sync with the game folders (run npm run registry)', () => {
  const { games } = collect();
  assert.equal(readFileSync(join(ROOT, 'games.json'), 'utf8'), serialize(games));
});

test('the sw.js precache list is in sync with the files the site serves (run npm run registry)', () => {
  const sw = readFileSync(join(ROOT, 'sw.js'), 'utf8');
  assert.equal(sw, withPrecache(sw, precacheList(collect().games)));
});

test('the precache list: the launcher shell and every listed game, every file exists, nothing players never load', () => {
  const { games } = collect();
  const list = precacheList(games);
  for (const u of ['index.html', 'launcher.css', 'manifest.webmanifest', 'games.json', 'src/launcher.js', 'kit/lang.js', 'icons/icon-192.png']) {
    assert.ok(list.includes(u), u);
  }
  for (const g of games) assert.ok(list.includes(`${g.path}index.html`), g.slug);
  assert.equal(new Set(list).size, list.length, 'no duplicates');
  for (const u of list) {
    assert.ok(existsSync(join(ROOT, u)), `${u} exists`);
    assert.ok(!/(^|\/)(tests|docs|tools|node_modules)\//.test(u) && !/(^|\/)(sw\.js|package\.json|game\.json|[^/]*\.md)$/.test(u), u);
  }
  assert.ok(!list.some((u) => u.startsWith('games/side-quest/')), 'redirect stubs are not precached');
});

test('withPrecache replaces only the list between the markers, and refuses a sw.js without them', () => {
  const sw = "a\n// BEGIN PRECACHE\nconst PRECACHE = ['old'];\n// END PRECACHE\nb\n";
  assert.equal(withPrecache(sw, ['x.js', 'g/y.js']), "a\n// BEGIN PRECACHE\nconst PRECACHE = [\n  'x.js',\n  'g/y.js',\n];\n// END PRECACHE\nb\n");
  assert.throws(() => withPrecache('const PRECACHE = [];', []), /markers/);
});

test('a "movedTo" redirect stub is not listed, and its target is a listed game', () => {
  const { games } = collect();
  const stub = JSON.parse(readFileSync(join(ROOT, 'games', 'side-quest', 'game.json'), 'utf8'));
  assert.equal(stub.movedTo, 'garden-day');
  assert.ok(!games.some((g) => g.slug === 'side-quest'));
  assert.ok(games.some((g) => g.slug === 'garden-day'));
});

test('validateMeta rejects bad slugs and missing fields', () => {
  assert.deepEqual(validateMeta('ok-game', { title: 'T', description: 'D' }), []);
  assert.equal(validateMeta('Bad_Slug', { title: 'T', description: 'D' }).length, 1);
  assert.equal(validateMeta('ok', { description: 'D' }).length, 1);
  assert.equal(validateMeta('ok', { title: 'T', description: 'D', tags: 'x', order: 'first' }).length, 2);
  assert.equal(validateMeta('ok', []).length, 1);
});

test('validateMeta accepts i18n title/description strings per language, and toEntry keeps them', () => {
  const meta = { title: 'T', description: 'D', i18n: { sv: { description: 'Svensk' } } };
  assert.deepEqual(validateMeta('ok', meta), []);
  assert.deepEqual(toEntry('ok', meta).i18n, { sv: { description: 'Svensk' } });
  assert.equal(validateMeta('ok', { title: 'T', description: 'D', i18n: { sv: 'Svensk' } }).length, 1);
  assert.equal(validateMeta('ok', { title: 'T', description: 'D', i18n: { sv: { title: 3 } } }).length, 1);
  assert.equal(validateMeta('ok', { title: 'T', description: 'D', i18n: [] }).length, 1);
});

test('toEntry makes paths relative to the site root', () => {
  const e = toEntry('demo', { title: 'Demo', description: 'D', thumbnail: './icons/a.png' });
  assert.equal(e.path, 'games/demo/');
  assert.equal(e.thumbnail, 'games/demo/icons/a.png');
  assert.deepEqual(e.tags, []);
});

test('sortGames puts ordered games first, then the rest by title', () => {
  const s = sortGames([{ title: 'Zed' }, { title: 'Beta', order: 2 }, { title: 'Alpha' }, { title: 'Gamma', order: 1 }]);
  assert.deepEqual(s.map((g) => g.title), ['Gamma', 'Beta', 'Alpha', 'Zed']);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { validateMeta, toEntry, sortGames, filterGames, CATEGORIES, serialize } from '../src/registry.js';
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

const META = { title: 'T', description: 'D', category: 'side-quest' };

test('validateMeta rejects bad slugs and missing fields', () => {
  assert.deepEqual(validateMeta('ok-game', META), []);
  assert.equal(validateMeta('Bad_Slug', META).length, 1);
  assert.equal(validateMeta('ok', { description: 'D', category: 'by-request' }).length, 1);
  assert.equal(validateMeta('ok', { ...META, tags: 'x', order: 'first' }).length, 2);
  assert.equal(validateMeta('ok', []).length, 1);
});

test('validateMeta requires a known category, and toEntry keeps it', () => {
  assert.deepEqual(CATEGORIES, ['side-quest', 'by-request']);
  assert.deepEqual(validateMeta('ok', { ...META, category: 'by-request' }), []);
  assert.match(validateMeta('ok', { title: 'T', description: 'D' })[0], /"category"/);
  assert.equal(validateMeta('ok', { ...META, category: 'puzzle' }).length, 1);
  assert.equal(toEntry('ok', { ...META, category: 'by-request' }).category, 'by-request');
});

test('every listed game has a category', () => {
  for (const g of collect().games) assert.ok(CATEGORIES.includes(g.category), g.slug);
});

test('filterGames keeps one category, or every game for "all" and unknown filters', () => {
  const games = [{ slug: 'a', category: 'side-quest' }, { slug: 'b', category: 'by-request' }, { slug: 'c', category: 'side-quest' }];
  assert.deepEqual(filterGames(games, 'side-quest').map((g) => g.slug), ['a', 'c']);
  assert.deepEqual(filterGames(games, 'by-request').map((g) => g.slug), ['b']);
  assert.deepEqual(filterGames(games, 'all'), games);
  assert.deepEqual(filterGames(games, 'nonsense'), games);
  assert.deepEqual(filterGames(games, null), games);
});

test('validateMeta accepts i18n title/description strings per language, and toEntry keeps them', () => {
  const meta = { ...META, i18n: { sv: { description: 'Svensk' } } };
  assert.deepEqual(validateMeta('ok', meta), []);
  assert.deepEqual(toEntry('ok', meta).i18n, { sv: { description: 'Svensk' } });
  assert.equal(validateMeta('ok', { ...META, i18n: { sv: 'Svensk' } }).length, 1);
  assert.equal(validateMeta('ok', { ...META, i18n: { sv: { title: 3 } } }).length, 1);
  assert.equal(validateMeta('ok', { ...META, i18n: [] }).length, 1);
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

test('toEntry adds the story only for a game that has one (L-12)', () => {
  assert.equal(toEntry('ok', META).story, undefined);
  assert.equal(toEntry('ok', META, { story: true }).story, 'games/ok/story.json');
});

test("collect checks a game's story.json: a broken story keeps the game out and says why", (t) => {
  const root = mkdtempSync(join(tmpdir(), 'registry-test-'));
  t.after(() => rmSync(root, { recursive: true }));
  const page = { text: { en: 'a', sv: 'å' } };
  const files = {
    'games/plain/index.html': '', 'games/plain/game.json': JSON.stringify(META),
    'games/told/index.html': '', 'games/told/game.json': JSON.stringify(META),
    'games/told/story.json': JSON.stringify({ version: 1, pages: [page, page, { ...page, scene: 'story/x.svg' }] }),
    'games/told/story/x.svg': '<svg/>',
    'games/broken/index.html': '', 'games/broken/game.json': JSON.stringify(META),
    'games/broken/story.json': JSON.stringify({ version: 1, pages: [page, page, { ...page, scene: 'story/gone.svg' }] }),
    'games/unreadable/index.html': '', 'games/unreadable/game.json': JSON.stringify(META), 'games/unreadable/story.json': '{',
  };
  for (const [rel, text] of Object.entries(files)) { mkdirSync(dirname(join(root, rel)), { recursive: true }); writeFileSync(join(root, rel), text); }
  const { games, errors } = collect(root);
  assert.deepEqual(games.map((g) => [g.slug, g.story]).sort(), [['plain', undefined], ['told', 'games/told/story.json']]);
  assert.equal(errors.length, 2);
  assert.match(errors.join('\n'), /games\/broken\/story\.json: page 3\.scene story\/gone\.svg not found/);
  assert.match(errors.join('\n'), /games\/unreadable\/story\.json: /);
});

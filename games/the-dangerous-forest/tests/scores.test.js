import test from 'node:test';
import assert from 'node:assert/strict';
import { addScore, normalizeScores, recordRun, loadScores, storyFacts, MAX_SCORES, SCORES_KEY, STORY_KEY } from '../src/scores.js';
import { createStorage } from '../src/storage.js';

const entry = (score, o = {}) => ({ score, days: 5, won: false, seed: 7, difficulty: 'normal', date: '2026-11-22', ...o });

test('scores are kept best first, at most five', () => {
  let list = [];
  for (const s of [100, 500, 300, 50, 400, 250, 600]) list = addScore(list, entry(s)).scores;
  assert.deepEqual(list.map((e) => e.score), [600, 500, 400, 300, 250]);
  assert.equal(list.length, MAX_SCORES);
});

test('addScore gives the 1-based rank, 0 when it misses, and does not mutate', () => {
  const base = [600, 500, 400, 300, 250].map((s) => entry(s));
  const copy = JSON.stringify(base);
  assert.equal(addScore(base, entry(450)).rank, 3);
  assert.equal(addScore(base, entry(10)).rank, 0);
  assert.equal(addScore(base, entry(250)).rank, 0, 'a tie goes below the older score');
  assert.equal(addScore([], entry(1)).rank, 1);
  assert.equal(JSON.stringify(base), copy);
});

test('stored data is cleaned: junk entries dropped, bad fields defaulted', () => {
  const list = normalizeScores([entry(5), null, { score: 'x' }, { score: 9.6, days: 0, won: 'yes', seed: 1.5, difficulty: 'wild', date: 'today' }]);
  assert.equal(list.length, 2);
  assert.deepEqual(list[0], { score: 10, days: 1, won: false, seed: 0, difficulty: 'normal', date: '' });
  assert.deepEqual(normalizeScores('nope'), []);
  assert.deepEqual(normalizeScores({}), []);
});

test('recordRun stores a score, skips debug runs, and loadScores reads it back', () => {
  const store = new Map();
  const st = createStorage({ getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) });
  assert.equal(recordRun(st, { debug: true }, entry(900)), 0);
  assert.deepEqual(loadScores(st), []);
  assert.equal(recordRun(st, { debug: false }, entry(900, { won: true })), 1);
  assert.equal(recordRun(st, { debug: false }, entry(100)), 2);
  assert.deepEqual(loadScores(st).map((e) => e.score), [900, 100]);
  assert.ok(store.has(`the-dangerous-forest.${SCORES_KEY}`));
});

test('recordRun keeps a run that scored nothing out of the best scores (D17)', () => {
  const store = new Map();
  const st = createStorage({ getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) });
  assert.equal(recordRun(st, { debug: false }, entry(0)), 0);
  assert.equal(recordRun(st, { debug: false }, entry(-5)), 0);
  assert.deepEqual(loadScores(st), []);
  assert.equal(store.size, 0, 'nothing written');
  assert.equal(recordRun(st, { debug: false }, entry(10)), 1);
});

test('recordRun keeps the story facts the backstory reads: games, best score, most days, prize rooms (root D-29)', () => {
  const store = new Map();
  const st = createStorage({ getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) });
  assert.equal(STORY_KEY, 'story');
  recordRun(st, { debug: false }, entry(400, { days: 3 }));
  recordRun(st, { debug: false }, entry(900, { days: 7, won: true }));
  recordRun(st, { debug: false }, entry(0, { days: 9 })); // scored nothing: not a game for the story either (D17)
  recordRun(st, { debug: true }, entry(5000, { days: 12, won: true }));
  assert.deepEqual(JSON.parse(store.get('the-dangerous-forest.story')), { games: 2, best: 900, days: 7, prizes: 1 });
});

test('storyFacts keeps a best from before the record existed, and ignores a broken record', () => {
  const old = addScore([], entry(700, { days: 8 })).scores;
  assert.deepEqual(storyFacts(null, old, entry(20, { days: 2 })), { games: 1, best: 700, days: 8, prizes: 0 });
  assert.deepEqual(storyFacts({ games: -1, best: 'x', days: 2.5, prizes: [] }, [], entry(30, { days: 1, won: true })), { games: 1, best: 30, days: 1, prizes: 1 });
});

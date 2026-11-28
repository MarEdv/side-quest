// Top-5 best scores (S-4, pure). Shape: [{ score, days, won, seed, difficulty, date }], best first. The stored copy lives
// under the key `scores` of the game's storage (prefix the-dangerous-forest.).
import { DIFFICULTIES } from './config.js';

export const MAX_SCORES = 5;
export const SCORES_KEY = 'scores';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/; // anything else in stored data is dropped

const clean = (e) => ({
  score: Math.round(e.score), days: Math.max(1, Math.round(e.days) || 1), won: e.won === true,
  seed: Number.isInteger(e.seed) ? e.seed : 0,
  difficulty: DIFFICULTIES.includes(e.difficulty) ? e.difficulty : 'normal',
  date: DATE_RE.test(e.date) ? e.date : '',
});

export function normalizeScores(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.filter((e) => e && Number.isFinite(e.score)).map(clean).sort((a, b) => b.score - a.score).slice(0, MAX_SCORES);
}

// Returns { scores, rank } with a new list (the input is not mutated); rank is 1-based, 0 when the score did not make
// the top 5. A tie goes below the older score.
export function addScore(scores, entry) {
  const list = normalizeScores(scores);
  if (!Number.isFinite(entry?.score)) return { scores: list, rank: 0 };
  const e = clean(entry);
  let pos = list.findIndex((x) => e.score > x.score);
  if (pos < 0) pos = list.length;
  list.splice(pos, 0, e);
  return { scores: list.slice(0, MAX_SCORES), rank: pos < MAX_SCORES ? pos + 1 : 0 };
}

// The facts the game's backstory reads (story.json, root D-29), stored under STORY_KEY: games played, the best score,
// the most days survived and how many times the prize room was opened. scores: the best-score list after this game, so
// a best from before the record existed is kept.
export const STORY_KEY = 'story';
export function storyFacts(prev, scores, entry) {
  const p = prev && typeof prev === 'object' && !Array.isArray(prev) ? prev : {};
  const n = (v) => (Number.isInteger(v) && v > 0 ? v : 0);
  const runs = [...normalizeScores(scores), ...(Number.isFinite(entry?.score) ? [clean(entry)] : [])];
  return {
    games: n(p.games) + 1,
    best: Math.max(n(p.best), ...runs.map((e) => Math.max(0, e.score))),
    days: Math.max(n(p.days), ...runs.map((e) => e.days)),
    prizes: n(p.prizes) + (entry?.won === true ? 1 : 0),
  };
}

// Loads, adds and stores a finished game, and updates the story facts. Debug runs and runs that scored nothing are not
// recorded, for the story either (rank 0, D17). Returns the rank.
export function recordRun(storage, flags, entry) {
  if (flags.debug || !(entry?.score > 0)) return 0;
  const { scores, rank } = addScore(storage.get(SCORES_KEY, []), entry);
  if (rank) storage.set(SCORES_KEY, scores);
  storage.set(STORY_KEY, storyFacts(storage.get(STORY_KEY), scores, entry));
  return rank;
}

export const loadScores = (storage) => normalizeScores(storage.get(SCORES_KEY, []));

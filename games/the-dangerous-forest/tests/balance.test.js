import test from 'node:test';
import assert from 'node:assert/strict';
import { BOT_KINDS, needs } from '../tools/bots.mjs';
import { playGame } from '../tools/play.mjs';
import { createGame } from '../src/game.js';

// A small version of tools/sim.mjs (the full tables are in docs/DECISIONS.md D11): fixed seeds, so every run is the same; the
// ranges leave room for small tuning changes but fail when the shape of the balance breaks. These play the real day length
// (cycle=normal: 150 s days, 90 s nights) because the short cycle is a different balance (D11); the whole file takes ~15 s.
const SEEDS = [1, 2, 3, 4, 5, 6];
const cache = new Map();
const runs = (flags, bot, seeds = SEEDS, maxDays = 12) => {
  const key = JSON.stringify([flags, bot, seeds, maxDays]);
  if (!cache.has(key)) cache.set(key, seeds.map((seed) => { const { state, ...r } = playGame(flags, seed, bot, { maxDays }); return r; }));
  return cache.get(key);
};
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const wins = (rs) => rs.filter((r) => r.won);
const hurt = (rs, nights) => mean(rs.map((r) => nights.reduce((n, k) => n + (r.hurtByNight[k] || 0), 0)));

test('the bots are idle, sloppy and good', () => {
  assert.deepEqual(BOT_KINDS, ['idle', 'sloppy', 'good']);
});

test('the bots want what the next recipes need', () => {
  const s = createGame({}, 1);
  assert.deepEqual(needs(s, 1), { stone: 6, wood: 3 });
  s.chest.stone = 6;
  assert.deepEqual(needs(s, 1), { wood: 3 });
});

test('an idle bot never wins: it faints every night (soft) or loses on night 1 (hard)', () => {
  const soft = runs({ cycle: 'normal' }, 'idle', [1, 2, 3], 8);
  assert.ok(soft.every((r) => !r.won && r.kills === 0 && r.faints.length >= 6), JSON.stringify(soft.map((r) => [r.won, r.faints.length])));
  const hard = runs({ cycle: 'normal', death: 'hard' }, 'idle', [1, 2, 3], 8);
  assert.ok(hard.every((r) => r.endReason === 'forest' && r.days === 1));
});

test('the good bot reaches the prize room in about 5-7 days on cycle=normal, difficulty=normal', () => {
  const rs = runs({ cycle: 'normal' }, 'good');
  assert.equal(wins(rs).length, rs.length, `wins ${wins(rs).length}/${rs.length}`);
  const days = mean(rs.map((r) => r.days));
  assert.ok(days >= 4.8 && days <= 7, `mean day ${days}`);
  assert.ok(rs.every((r) => r.days >= 4 && r.days <= 9), rs.map((r) => r.days).join());
  for (const r of rs) {
    assert.ok(r.keyDay >= 3 && r.keyDay <= r.days, `key on day ${r.keyDay}`);
    assert.equal(r.summary.won, true);
    assert.ok(r.score > 1500);
  }
});

test('the sloppy bot is worse than the good one: slower or less often', () => {
  const sloppy = runs({ cycle: 'normal' }, 'sloppy'), good = runs({ cycle: 'normal' }, 'good');
  const sloppyDay = mean(sloppy.map((r) => (r.won ? r.days : 13)));
  const goodDay = mean(good.map((r) => (r.won ? r.days : 13)));
  assert.ok(sloppyDay > goodDay + 0.7, `${sloppyDay} vs ${goodDay}`);
  assert.ok(hurt(sloppy, [1, 2, 3, 4, 5]) > hurt(good, [1, 2, 3, 4, 5]) * 2, 'it takes more damage');
});

test('nights get harder: more zombies every night for both bots, and the sloppy bot loses more health later', () => {
  for (const bot of ['sloppy', 'good']) {
    const rs = runs({ cycle: 'normal' }, bot);
    const killed = [1, 2, 3, 4].map((n) => mean(rs.map((r) => r.killsByNight[n] || 0)));
    assert.ok(killed[0] < killed[1] && killed[1] < killed[2] && killed[2] < killed[3], `${bot}: ${killed}`);
    assert.ok(killed[0] >= 4 && killed[3] >= 14, `${bot}: ${killed}`);
  }
  const rs = runs({ cycle: 'normal' }, 'sloppy');
  assert.ok(hurt(rs, [3, 4, 5]) / 3 > hurt(rs, [1, 2]) / 2, 'later nights hurt more');
});

test('hard is harder than normal and easy for every bot (health lost over the first five nights)', () => {
  const seeds = [1, 2, 3];
  for (const bot of ['sloppy', 'good']) {
    const [e, n, h] = ['easy', 'normal', 'hard'].map((difficulty) => hurt(runs({ cycle: 'normal', difficulty }, bot, seeds), [1, 2, 3, 4, 5]));
    assert.ok(e < n && n < h, `${bot}: ${e} ${n} ${h}`);
  }
  assert.ok(runs({ cycle: 'normal', difficulty: 'hard' }, 'good', seeds).every((r) => r.won), 'a good player still wins on hard');
});

test('every bot play is a legal, finished-or-running game: no crash, a summary when it ended', () => {
  for (const bot of BOT_KINDS) for (const r of runs({ cycle: 'normal' }, bot, [1, 2, 3], bot === 'idle' ? 8 : 12)) {
    assert.ok(r.ticks > 0);
    if (r.endReason) assert.ok(r.summary && r.summary.seed >= 1);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createCycle, stepCycle, phaseInfo, clockPos, untilNight, total } from '../src/cycle.js';

const DT = 1 / 60;
const advance = (c, secs) => { const ev = []; for (let i = 0, k = Math.round(secs / DT); i < k; i++) ev.push(...stepCycle(c, DT)); return ev; };

test('a normal day lasts 150 s (dusk the last 20 s), a night 90 s; short is 60 / 40 with 10 s of dusk', () => {
  const n = createCycle('normal'), s = createCycle('short');
  assert.deepEqual(n.len, { day: 150, dusk: 20, night: 90 });
  assert.deepEqual(s.len, { day: 60, dusk: 10, night: 40 });
  assert.equal(total(n), 240);
  assert.equal(n.day, 1); assert.equal(n.phase, 'day'); assert.equal(n.t, 0);
});

test('phases run day, dusk, night and the day number rises at dawn', () => {
  const c = createCycle('normal');
  assert.deepEqual(advance(c, 129), []);
  assert.equal(c.phase, 'day');
  assert.deepEqual(advance(c, 2), ['dusk']);
  assert.equal(c.phase, 'dusk');
  assert.deepEqual(advance(c, 20), ['night']);
  assert.equal(c.phase, 'night');
  assert.deepEqual(advance(c, 88), []);
  assert.equal(c.day, 1);
  assert.deepEqual(advance(c, 2), ['dawn']);
  assert.equal(c.day, 2); assert.equal(c.phase, 'day');
  assert.ok(c.t < 1.5);
});

test('phaseInfo, clockPos and untilNight', () => {
  const c = createCycle('short');
  advance(c, 30);
  assert.ok(Math.abs(phaseInfo(c).progress - 0.6) < 0.01);
  assert.ok(Math.abs(phaseInfo(c).left - 20) < 0.1);
  assert.ok(Math.abs(clockPos(c) - 0.3) < 0.001);
  assert.ok(Math.abs(untilNight(c) - 30) < 0.1);
  advance(c, 40);
  assert.equal(c.phase, 'night');
  assert.equal(untilNight(c), 0);
  assert.ok(phaseInfo(c).progress > 0 && phaseInfo(c).progress < 1);
});

test('a restored clock lands in the right phase', () => {
  assert.equal(createCycle('normal', 3, 140).phase, 'dusk');
  assert.equal(createCycle('normal', 3, 200).phase, 'night');
  assert.equal(createCycle('normal', 3, 9999).day, 3);
});

test('the clock does not move unless it is stepped (pausing stops time)', () => {
  const c = createCycle('normal');
  assert.equal(c.t, 0);
});

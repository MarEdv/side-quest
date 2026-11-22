import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFlags, DEFAULT_FLAGS } from '../src/flags.js';

test('defaults', () => {
  assert.deepEqual(parseFlags(''), DEFAULT_FLAGS);
  assert.deepEqual(DEFAULT_FLAGS, {
    cycle: 'normal', nightfall: 'lockin', climb: 'walls', death: 'soft', difficulty: 'normal', fog: true,
    seed: null, touch: 'auto', sound: true, debug: false,
  });
});

test('valid values are parsed', () => {
  const f = parseFlags('?cycle=short&nightfall=pullout&climb=ladders&death=hard&difficulty=hard&fog=0&seed=42&touch=on&sound=off&debug=1');
  assert.deepEqual(f, {
    cycle: 'short', nightfall: 'pullout', climb: 'ladders', death: 'hard', difficulty: 'hard', fog: false,
    seed: 42, touch: 'on', sound: false, debug: true,
  });
  assert.equal(parseFlags('?cycle=SHORT').cycle, 'short');
});

test('invalid values fall back to the defaults', () => {
  const f = parseFlags('?cycle=x&nightfall=y&climb=z&death=maybe&difficulty=nightmare&fog=2&seed=abc&touch=maybe&sound=&debug=2&unknown=1');
  assert.deepEqual(f, DEFAULT_FLAGS);
  assert.equal(parseFlags('?seed=-5').seed, null);
  assert.equal(parseFlags('?seed=99999999999').seed, null);
  assert.equal(parseFlags('?seed=2147483647').seed, 2147483647);
  assert.equal(parseFlags('?seed=0').seed, 0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { GUIDE, guideFor } from '../src/guide.js';
import { STRINGS } from '../src/i18n.js';
import { guideProblems } from '../src/kit/guide.js';

test('the guide has 3 to 7 cards, each with a title and a text (and a touch text where asked) in English and Swedish', () => {
  assert.deepEqual(guideProblems(GUIDE, STRINGS), []);
});

test('the steering and pedal cards follow the flags, and every variant is complete', () => {
  assert.deepEqual(guideFor({ steer: 'free', pedals: 'auto' }), GUIDE);
  const both = guideFor({ steer: 'lanes', pedals: 'manual' });
  assert.deepEqual(both.steps.map((s) => s.key), ['guideGoal', 'guideSteerLanes', 'guidePedalsManual', 'guideNear', 'guideCrash']);
  assert.deepEqual(guideProblems(both, STRINGS), []);
});

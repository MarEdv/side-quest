import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GUIDE, guideFor } from '../src/guide.js';
import { STRINGS } from '../src/i18n.js';
import { guideProblems } from '../src/kit/guide.js';

test('the guide has 3 to 7 cards, each with a title and a text (and a touch text where asked) in English and Swedish', () => {
  assert.deepEqual(guideProblems(GUIDE, STRINGS), []);
});

test('the walking card follows the touch scheme, and both variants are complete', () => {
  assert.equal(guideFor({ touchScheme: 'joystick' }), GUIDE);
  const tap = guideFor({ touchScheme: 'tap' });
  assert.deepEqual(tap.steps.map((s) => s.key), ['guideGoal', 'guideMoveTap', 'guideWife', 'guideQuests', 'guideHarmony', 'guideLevels']);
  assert.deepEqual(guideProblems(tap, STRINGS), []);
});

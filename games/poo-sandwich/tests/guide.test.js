import test from 'node:test';
import assert from 'node:assert/strict';
import { GUIDE, guideFor } from '../src/guide.js';
import { STRINGS } from '../src/i18n.js';
import { guideProblems } from '../src/kit/guide.js';

test('the guide has 3 to 7 cards, each with a title and a text (and a touch text where asked) in English and Swedish', () => {
  assert.deepEqual(guideProblems(GUIDE, STRINGS), []);
});

test('the moving and poo cards follow the flags, and every variant is complete', () => {
  assert.deepEqual(guideFor({ controls: 'auto', poo: 'hit' }), GUIDE);
  assert.deepEqual(guideFor({ controls: 'joystick', poo: 'hit' }), GUIDE);
  const other = guideFor({ controls: 'tap', poo: 'choice' });
  assert.deepEqual(other.steps.map((s) => s.key), ['guideDay', 'guideMoveTap', 'guideTasks', 'guideBoss', 'guidePooChoice', 'guideStress']);
  assert.equal(other.steps[1].touch, false);
  assert.deepEqual(guideProblems(other, STRINGS), []);
});

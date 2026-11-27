import test from 'node:test';
import assert from 'node:assert/strict';
import { GUIDE } from '../src/guide.js';
import { STRINGS } from '../src/i18n.js';
import { guideProblems } from '../src/kit/guide.js';

test('the guide has 3 to 7 cards, each with a title and a text (and a touch text where asked) in English and Swedish', () => {
  assert.deepEqual(guideProblems(GUIDE, STRINGS), []);
});

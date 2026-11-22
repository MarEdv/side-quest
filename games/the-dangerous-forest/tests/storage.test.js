import test from 'node:test';
import assert from 'node:assert/strict';
import { createStorage, KEY_PREFIX } from '../src/storage.js';

test('every key is prefixed the-dangerous-forest. (the origin is shared by every game)', () => {
  const written = [];
  const backend = { getItem: () => null, setItem: (k) => written.push(k), removeItem: (k) => written.push(k) };
  const st = createStorage(backend);
  st.set('scores', 1); st.set('save', 2); st.set('lang', 'sv'); st.remove('x');
  assert.deepEqual(written, ['the-dangerous-forest.scores', 'the-dangerous-forest.save', 'the-dangerous-forest.lang', 'the-dangerous-forest.x']);
  assert.equal(KEY_PREFIX, 'the-dangerous-forest.');
});

test('the language key the kit uses is the-dangerous-forest.lang', () => {
  const store = new Map();
  const st = createStorage({ getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) });
  st.set('lang', 'sv');
  assert.equal(store.get('the-dangerous-forest.lang'), '"sv"');
  assert.equal(st.get('lang'), 'sv');
});

test('a missing or throwing backend falls back to memory and never throws', () => {
  const st = createStorage(null);
  st.set('a', 1);
  assert.equal(st.get('a'), 1);
  const bad = createStorage({ getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); }, removeItem() { throw new Error('no'); } });
  assert.doesNotThrow(() => { bad.set('a', 1); bad.get('a'); bad.remove('a'); });
});

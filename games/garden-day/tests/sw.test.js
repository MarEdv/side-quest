// sw.js is the retire worker for the game's old service worker (D-41), run in Node against fake caches.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import vm from 'node:vm';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const src = readFileSync(join(root, 'sw.js'), 'utf8');

function load() {
  const handlers = {};
  const stores = new Set();
  const calls = { skipWaiting: 0, unregister: 0 };
  const self = {
    addEventListener: (t, f) => { handlers[t] = f; },
    skipWaiting: async () => { calls.skipWaiting++; },
    registration: { unregister: async () => { calls.unregister++; return true; } },
  };
  const caches = { keys: async () => [...stores], delete: async (n) => stores.delete(n) };
  vm.runInNewContext(src, { self, caches });
  const lifecycle = async (type) => { let p; handlers[type]({ waitUntil: (x) => { p = x; } }); return p; };
  return { handlers, stores, calls, lifecycle };
}

test('sw.js: no fetch handler, deletes the old sidequest-* caches only, unregisters', async () => {
  const w = load();
  assert.equal(w.handlers.fetch, undefined);
  for (const n of ['sidequest-v1', 'sidequest-v0', 'side-quest-project-v1', 'other-app']) w.stores.add(n);
  w.handlers.install({});
  assert.equal(w.calls.skipWaiting, 1);
  await w.lifecycle('activate');
  assert.deepEqual([...w.stores], ['side-quest-project-v1', 'other-app']); // the site's worker keeps its cache
  assert.equal(w.calls.unregister, 1);
});

test('sw.js never reloads or navigates pages (an old page that still registers it would loop)', () => {
  assert.ok(!/navigate\(|location\.reload/.test(src.replace(/\/\/.*$/gm, '')));
});

test('nothing in the game registers a service worker any more', () => {
  for (const f of ['index.html', ...readdirSync(join(root, 'src')).filter((n) => n.endsWith('.js')).map((n) => `src/${n}`)]) {
    assert.doesNotMatch(readFileSync(join(root, f), 'utf8'), /serviceWorker|rel="manifest"/, f);
  }
});

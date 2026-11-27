// The site's service worker (root sw.js, D-25) and the retire worker at games/side-quest/sw.js (D-5), run in Node
// against fake Cache Storage and a fake network (the harness Garden Day used for its own worker, its D-26).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { ROOT } from '../tools/build-registry.mjs';

const SITE = 'https://maredv.github.io/side-quest/';
const CACHE = 'side-quest-project-v1';

// A worker global with fake caches and network. net(url) returns a Response or throws (offline).
function load(file, { scope = SITE, net = () => { throw new TypeError('offline'); } } = {}) {
  const handlers = {};
  const stores = new Map(); // cache name -> Map(url -> Response)
  const urlOf = (k) => new URL(typeof k === 'string' ? k : k.url, scope).href;
  const open = async (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name);
    return {
      put: async (k, res) => { m.delete(urlOf(k)); m.set(urlOf(k), res); },
      match: async (k) => { const r = m.get(urlOf(k)); return r ? r.clone() : undefined; },
      addAll: async (reqs) => {
        const got = [];
        for (const r of reqs) { const res = await net(urlOf(r)); if (!res.ok) throw new TypeError('bad status'); got.push([urlOf(r), res]); }
        for (const [u, res] of got) m.set(u, res); // atomic: all or nothing
      },
      keys: async () => [...m.keys()].map((url) => ({ url })),
      delete: async (k) => m.delete(urlOf(k)),
    };
  };
  const calls = { skipWaiting: 0, claim: 0, unregister: 0, fetched: [] };
  const self = {
    location: new URL(scope + 'sw.js'),
    addEventListener: (t, f) => { handlers[t] = f; },
    skipWaiting: async () => { calls.skipWaiting++; },
    clients: { claim: async () => { calls.claim++; } },
    registration: { scope, unregister: async () => { calls.unregister++; return true; } },
  };
  const caches = { open, keys: async () => [...stores.keys()], delete: async (n) => stores.delete(n) };
  const fetch = async (req, init) => { calls.fetched.push([urlOf(req), init && init.cache]); return net(urlOf(req)); };
  // Request resolves relative URLs against the worker's location, as in a browser.
  const WRequest = function (u, init) { return new Request(new URL(typeof u === 'string' ? u : u.url, scope), init); };
  vm.runInNewContext(readFileSync(join(ROOT, file), 'utf8'), { self, caches, fetch, Request: WRequest, Response, Headers, URL });
  // Dispatch a fetch event; returns the response (or undefined if the worker did not call respondWith) after waitUntil settles.
  const request = async (url, { method = 'GET', mode = 'cors' } = {}) => {
    let responded = null; const waits = [];
    handlers.fetch({ request: { url: new URL(url, scope).href, method, mode }, respondWith: (p) => { responded = p; }, waitUntil: (p) => waits.push(p) });
    if (!responded) return undefined;
    const res = await responded;
    await Promise.all(waits);
    return res;
  };
  const lifecycle = async (type) => { let p; handlers[type]({ waitUntil: (x) => { p = x; } }); return p; };
  const seed = async (name, urls) => { const c = await open(name); for (const u of urls) await c.put(u, new Response('old')); };
  const contents = () => Object.fromEntries([...stores].map(([n, m]) => [n, [...m.keys()]]));
  return { handlers, stores, calls, request, lifecycle, open, seed, contents };
}
// Node's Response has type 'default'; a same-origin browser response is 'basic' (and so are its clones).
const basic = (r) => {
  const clone = r.clone.bind(r);
  return Object.defineProperties(r, { type: { value: 'basic' }, clone: { value: () => basic(clone()) } });
};
const ok = (body, init = {}) => basic(new Response(body, { status: 200, headers: { 'Cache-Control': 'max-age=600' }, ...init }));
const cached = (w, url) => { const m = w.stores.get(CACHE); return m && m.get(new URL(url, SITE).href); };
const precache = () => JSON.parse(/const PRECACHE = (\[[\s\S]*?\]);/.exec(readFileSync(join(ROOT, 'sw.js'), 'utf8'))[1]
  .replace(/'/g, '"').replace(/,\s*\]/, ']'));

test('sw.js: online = network (revalidated), good answers are cached, the page copy says no-cache', async () => {
  const w = load('sw.js', { net: () => ok('v2') });
  const res = await w.request('games/gem-miner/src/main.js');
  assert.equal(await res.text(), 'v2');
  assert.equal(res.headers.get('cache-control'), 'no-cache'); // so the memory cache cannot skip the worker on reload
  assert.deepEqual(w.calls.fetched[0], [SITE + 'games/gem-miner/src/main.js', 'no-cache']);
  assert.equal(await cached(w, 'games/gem-miner/src/main.js').text(), 'v2');
});

test('sw.js: 404 / 500 are passed through and never cached; opaque responses are not cached', async () => {
  for (const status of [404, 500]) {
    const w = load('sw.js', { net: () => basic(new Response('err', { status })) });
    assert.equal((await w.request('src/x.js')).status, status);
    assert.equal(cached(w, 'src/x.js'), undefined);
  }
  const opaque = { ok: false, status: 0, type: 'opaque', redirected: false, clone() { return this; } };
  const w = load('sw.js', { net: () => opaque });
  assert.equal(await w.request('src/x.js'), opaque);
  assert.equal(cached(w, 'src/x.js'), undefined);
});

test('sw.js: non-GET and cross-origin requests are not intercepted', async () => {
  const w = load('sw.js', { net: () => ok('x') });
  assert.equal(await w.request('index.html', { method: 'POST' }), undefined);
  assert.equal(await w.request('https://example.com/a.js'), undefined);
  assert.equal(w.calls.fetched.length, 0);
});

test('sw.js: offline, a page load with any query gets the newest copy of that page; a folder and its index.html share it', async () => {
  let online = true;
  const w = load('sw.js', { net: (u) => { if (!online) throw new TypeError('offline'); return ok(`${new URL(u).pathname}${new URL(u).search} @new`); } });
  await w.request('games/garden-day/?lang=sv', { mode: 'navigate' }); // stored under games/garden-day/index.html
  assert.ok(cached(w, 'games/garden-day/index.html'));
  assert.equal(cached(w, 'games/garden-day/?lang=sv'), undefined);
  await w.request(SITE + '?lang=en', { mode: 'navigate' });
  await w.request('kit/lang.js?x=1'); // an odd variant must not shadow the real file offline
  await w.request('kit/lang.js');
  online = false;
  assert.equal(await (await w.request('games/garden-day/index.html?seed=5', { mode: 'navigate' })).text(), '/side-quest/games/garden-day/?lang=sv @new');
  assert.equal(await (await w.request('games/garden-day/', { mode: 'navigate' })).text(), '/side-quest/games/garden-day/?lang=sv @new');
  assert.equal(await (await w.request(SITE, { mode: 'navigate' })).text(), '/side-quest/?lang=en @new');
  assert.equal(await (await w.request('kit/lang.js')).text(), '/side-quest/kit/lang.js @new');
  assert.equal((await w.request('kit/lang.js')).headers.get('cache-control'), 'no-cache');
  await assert.rejects(w.request('src/never-seen.js')); // nothing cached: a normal network error
});

test('sw.js: offline navigation to a page never cached is redirected to the launcher', async () => {
  const w = load('sw.js');
  const res = await w.request('games/no-such-game/?lang=sv', { mode: 'navigate' });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), SITE);
});

test('sw.js: install precaches every listed file atomically; a failed precache rejects install (no skipWaiting)', async () => {
  const list = precache();
  const good = load('sw.js', { net: () => ok('x') });
  await good.lifecycle('install');
  assert.equal(good.calls.skipWaiting, 1);
  assert.equal(good.stores.get(CACHE).size, list.length);
  for (const u of list) assert.ok(cached(good, u), u);
  const bad = load('sw.js', { net: (u) => (u.endsWith('games/poo-sandwich/index.html') ? basic(new Response('', { status: 404 })) : ok('x')) });
  await assert.rejects(bad.lifecycle('install'));
  assert.equal(bad.calls.skipWaiting, 0);
  assert.equal(cached(bad, 'index.html'), undefined);
});

test('sw.js: activate drops its older caches and the old Side Quest root entries (D-2), keeps the rest, claims, stays registered', async () => {
  const w = load('sw.js');
  const GD = SITE + 'games/garden-day/index.html';
  await w.seed('sidequest-v1', [SITE, SITE + 'index.html', SITE + 'src/main.js', GD]);
  await w.seed('sidequest-v0', [SITE + 'src/old.js']);
  await w.seed('side-quest-project-v0', [SITE + 'index.html']);
  await w.seed(CACHE, [SITE + 'index.html']);
  await w.seed('other-app', [SITE + 'x.js']);
  await w.lifecycle('activate');
  assert.deepEqual(w.contents(), {
    'sidequest-v1': [GD], 'sidequest-v0': [], [CACHE]: [SITE + 'index.html'], 'other-app': [SITE + 'x.js'],
  });
  assert.equal(w.calls.claim, 1);
  assert.equal(w.calls.unregister, 0);
});

test('sw.js never reloads or navigates pages', () => {
  const src = readFileSync(join(ROOT, 'sw.js'), 'utf8').replace(/\/\/.*$/gm, '');
  assert.ok(!/navigate\(|location\.reload/.test(src));
});

test('the launcher registers sw.js with a relative URL', () => {
  assert.match(readFileSync(join(ROOT, 'src', 'launcher.js'), 'utf8'), /navigator\.serviceWorker\.register\('sw\.js'\)/);
});

test('games/side-quest/sw.js drops only entries under its own folder, then unregisters', async () => {
  const scope = SITE + 'games/side-quest/';
  const w = load('games/side-quest/sw.js', { scope });
  const GD = SITE + 'games/garden-day/index.html';
  await w.seed('sidequest-v1', [scope + 'index.html', scope + 'src/main.js', GD, SITE + 'index.html']);
  await w.seed('other-app', [scope + 'x.js']);
  w.handlers.install({});
  assert.equal(w.calls.skipWaiting, 1);
  await w.lifecycle('activate');
  assert.deepEqual(w.contents(), { 'sidequest-v1': [GD, SITE + 'index.html'], 'other-app': [scope + 'x.js'] });
  assert.equal(w.calls.unregister, 1);
  assert.equal(w.handlers.fetch, undefined, 'no fetch handler');
});

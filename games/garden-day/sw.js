// Retires the service worker Garden Day had until D-41: the site's own worker (root sw.js, root D-25) now keeps every
// game, this one included, working offline, and the game is no longer an app of its own. Nothing registers this file:
// browsers with the old games/garden-day/sw.js registration fetch it on their next visit (they check the registered URL
// for updates, skipping the HTTP cache), and it takes over, deletes the game's old `sidequest-*` caches and unregisters
// itself, so from the next page load on the root worker serves the game. The root worker uses its own cache name, so
// nothing it stores is touched. No fetch handler, and it never reloads open tabs: a reload while an old page still
// registers sw.js would loop. Keep it deployed: players who come back late still need it.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('sidequest-')).map((k) => caches.delete(k)));
    await self.registration.unregister();
  })());
});

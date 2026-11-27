// Page-shell checks: icons, the stylesheet, the full-page menu rule. (The service worker and the manifest are gone, D-41.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const read = (p) => readFileSync(join(root, p));

function pngSize(p) {
  const b = read(p);
  assert.deepEqual([...b.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], `${p} PNG signature`);
  assert.equal(b.toString('ascii', 12, 16), 'IHDR');
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

test('icons: the favicon and the launcher thumbnail exist with the right PNG dimensions', () => {
  assert.deepEqual(pngSize('icons/icon-192.png'), { w: 192, h: 192 });
  assert.deepEqual(pngSize('icons/icon-512.png'), { w: 512, h: 512 });
  assert.match(read('index.html').toString(), /<link rel="icon" type="image\/png" href="icons\/icon-192\.png">/);
  assert.equal(JSON.parse(read('game.json')).thumbnail, 'icons/icon-512.png');
});

test('a full-page menu hides the controls hint and the rotate chip behind it (intro over an end screen, Settings over pause, D-28)', () => {
  const css = read('style.css').toString();
  const rule = css.split('\n').find((l) => l.includes('.ui[data-kind="page"]:not([hidden])') && l.includes('#hint') && l.includes('#rotate'));
  assert.ok(rule, 'rule present');
  assert.match(rule, /visibility:\s*hidden\s*!important/); // must beat main.js's inline style.visibility
});

test('index.html links style.css (relative) and keeps no inline <style> (D-39)', () => {
  const html = read('index.html').toString();
  assert.match(html, /<link rel="stylesheet" href="style\.css">/);
  assert.ok(!/<style[\s>]/.test(html), 'no inline <style>');
});

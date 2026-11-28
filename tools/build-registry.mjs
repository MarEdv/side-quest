// Builds games.json from games/*/game.json, and the precache list in sw.js from the files the site serves. No dependencies.
// Usage: node tools/build-registry.mjs          writes games.json and sw.js
//        node tools/build-registry.mjs --check  exits non-zero if either is out of date
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateMeta, toEntry, sortGames, serialize } from '../src/registry.js';
import { storyProblems } from '../kit/story.js';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

export function collect(root = ROOT) {
  const gamesDir = join(root, 'games');
  const errors = [];
  const games = [];
  for (const d of readdirSync(gamesDir, { withFileTypes: true })) {
    if (!d.isDirectory() || d.name.startsWith('.')) continue;
    const dir = join(gamesDir, d.name);
    if (!existsSync(join(dir, 'index.html'))) errors.push(`games/${d.name}/index.html is missing`);
    if (!existsSync(join(dir, 'game.json'))) { errors.push(`games/${d.name}/game.json is missing`); continue; }
    let meta;
    try { meta = JSON.parse(readFileSync(join(dir, 'game.json'), 'utf8')); } catch (e) { errors.push(`games/${d.name}/game.json: ${e.message}`); continue; }
    if (meta && typeof meta === 'object' && 'movedTo' in meta) {
      // A renamed game's old folder: a redirect stub, not listed in the launcher.
      if (typeof meta.movedTo !== 'string' || !existsSync(join(gamesDir, meta.movedTo, 'game.json'))) {
        errors.push(`games/${d.name}/game.json: "movedTo" must name another game folder`);
      }
      continue;
    }
    const errs = validateMeta(d.name, meta);
    if (meta?.thumbnail && !existsSync(join(dir, meta.thumbnail))) errs.push(`games/${d.name}/game.json: thumbnail ${meta.thumbnail} not found`);
    const story = readStory(dir, `games/${d.name}`, errs);
    errors.push(...errs);
    if (!errs.length) games.push(toEntry(d.name, meta, { story }));
  }
  return { games: sortGames(games), errors };
}

// A game's backstory (L-12, D-29): true when games/<slug>/story.json is there; its problems go into errs.
function readStory(dir, label, errs) {
  const file = join(dir, 'story.json');
  if (!existsSync(file)) return false;
  let story;
  try { story = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { errs.push(`${label}/story.json: ${e.message}`); return false; }
  errs.push(...storyProblems(story, { exists: (p) => existsSync(join(dir, p)) }).map((m) => `${label}/story.json: ${m}`));
  return true;
}

// What the root service worker precaches (D-25): the launcher shell and every listed game's files, as URLs relative to
// the site root. A game's tests, docs, tools, notes and package files are not served to players, and no sw.js is ever
// cached (a worker script is fetched outside any worker). Redirect stubs are not listed games, so they are left out.
const SHELL_FILES = ['index.html', 'launcher.css', 'manifest.webmanifest', 'games.json'];
const SHELL_DIRS = ['icons', 'src', 'kit'];
const SKIP_DIRS = new Set(['node_modules', 'tests', 'tools', 'docs']);
const SKIP_FILES = new Set(['package.json', 'game.json', 'sw.js']);

function served(dir, root) {
  const out = [];
  for (const d of readdirSync(dir, { withFileTypes: true })) {
    if (d.name.startsWith('.')) continue;
    if (d.isDirectory()) { if (!SKIP_DIRS.has(d.name)) out.push(...served(join(dir, d.name), root)); continue; }
    if (SKIP_FILES.has(d.name) || d.name.endsWith('.md')) continue;
    out.push(relative(root, join(dir, d.name)).split(sep).join('/'));
  }
  return out;
}

export function precacheList(games, root = ROOT) {
  // Sorted, so the list (and sw.js) is the same whatever order the file system lists folders in.
  const shell = SHELL_DIRS.flatMap((d) => served(join(root, d), root)).sort();
  const files = games.flatMap((g) => served(join(root, g.path), root)).sort();
  return [...SHELL_FILES, ...shell, ...files];
}

// sw.js with the list between its BEGIN / END PRECACHE markers replaced.
export function withPrecache(sw, list) {
  const re = /(\/\/ BEGIN PRECACHE\n)[\s\S]*?(\/\/ END PRECACHE\n)/;
  if (!re.test(sw)) throw new Error('sw.js: the BEGIN / END PRECACHE markers are missing');
  const body = `const PRECACHE = [\n${list.map((u) => `  '${u}',\n`).join('')}];\n`;
  return sw.replace(re, (_, begin, end) => begin + body + end);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { games, errors } = collect();
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
  const out = join(ROOT, 'games.json');
  const text = serialize(games);
  const swPath = join(ROOT, 'sw.js');
  const sw = readFileSync(swPath, 'utf8');
  const list = precacheList(games);
  const swText = withPrecache(sw, list);
  if (process.argv.includes('--check')) {
    const current = existsSync(out) ? readFileSync(out, 'utf8') : '';
    if (current !== text) { console.error('games.json is out of date: run npm run registry'); process.exit(1); }
    if (sw !== swText) { console.error('the sw.js precache list is out of date: run npm run registry'); process.exit(1); }
    console.log(`games.json and sw.js are up to date (${games.length} games, ${list.length} files to precache)`);
  } else {
    writeFileSync(out, text);
    writeFileSync(swPath, swText);
    console.log(`wrote games.json (${games.length} games: ${games.map((g) => g.slug).join(', ')}) and sw.js (${list.length} files to precache)`);
  }
}

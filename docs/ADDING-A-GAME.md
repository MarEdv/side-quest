# Adding a game

A game is a folder `games/<slug>/` (lower-case kebab-case, it becomes the URL) containing at least:

- `index.html` – the game's entry page. Use **relative URLs only** (`src/main.js`, not `/src/main.js`), so the game works
  at `https://maredv.github.io/side-quest/games/<slug>/` and when served on its own.
- `game.json` – launcher metadata:

  ```json
  {
    "title": "My Game",
    "description": "One or two sentences shown on the card.",
    "category": "side-quest",
    "thumbnail": "icons/icon-512.png",
    "icon": "🎲",
    "tags": ["keyboard", "touch"],
    "order": 3,
    "i18n": { "sv": { "description": "En eller två meningar på kortet." } }
  }
  ```

  `title`, `description` and `category` are required. `category` is `side-quest` (a game about juggling side quests)
  or `by-request` (a game someone asked for); the launcher's filter uses it. `thumbnail` is a path inside the game folder; without it the card shows `icon`
  (an emoji, default 🎮). Games with `order` come first, ascending; the rest follow by title. `i18n` gives the card's
  `title` and/or `description` per language (the launcher offers `en` and `sv`; a missing field falls back to English).

- **Language:** the launcher links to `games/<slug>/?lang=en` or `?lang=sv`. A game with translations reads `?lang=`
  first (and remembers it under its own key), then its saved choice, then `navigator.languages`. The kit does all of
  that: keep the texts in the game's `src/i18n.js`, build the rest with `createI18n(STRINGS)` from `kit/lang.js`, and
  call `setupLang()` from `kit/langdom.js` in the browser entry (see any of the games). Mark static texts with
  `data-i18n` attributes and language buttons with `data-lang`.

- `package.json` – the root `npm test` and CI run the game's own `npm test` inside the folder, and check this shape:

  ```json
  {
    "name": "my-game",
    "private": true,
    "type": "module",
    "scripts": { "start": "python3 -m http.server 8000", "test": "node --test tests/*.test.js" },
    "browserModules": ["main.js", "render.js", "input.js"]
  }
  ```

  `browserModules` lists the files under `src/` that touch the browser (DOM, `window`, storage, audio). Every other
  module in `src/` must be DOM-free so it can be tested in Node; `tests/conventions.test.js` at the root checks both
  directions, along with the relative-URL and import rules above. It also expects `tests/i18n.test.js` to run the
  kit's `stringProblems(STRINGS)` (plus `missingHtmlKeys(html, STRINGS)` if the page uses `data-i18n`), and `catch {`
  rather than an unused `catch (e)`.

- **First-run guide (required, T-6):** the first time the game is opened, a short guide introduces its vital concepts,
  and a **📖 Guide** button on the start screen (and the pause screen) shows it again. Build it from the kit, never by hand:
  1. List `"guide.js"` and `"guidedom.js"` in `"kit"` and `"kit/guidedom.js"` in `"browserModules"`.
  2. Put the cards in `src/guide.js`: `export const GUIDE = { version: 1, steps: [{ icon: '🚆', key: 'guideGoal' }, ...] }`,
     3 to 7 of them, covering what a new player must know (the goal, the controls, the main mechanics, how you lose or
     score). Add `touch: true` to a card whose wording differs on a touch screen.
  3. Give each card `<key>Title` and `<key>Text` (plus `<key>Touch`) in every language of `src/i18n.js`, and wrap the table:
     `export const STRINGS = withGuideStrings({ en: {...}, sv: {...} })` (from `./kit/guide.js`), which adds the dialog's
     own words.
  4. In `main.js`: `const guide = setupGuide({ guide: GUIDE, t, storage, isTouch })`, `guide.bindButton(...)` for the
     Guide buttons (`data-i18n="guideOpen"`), and `guide.showFirstTime()` once the start screen shows.
  5. `tests/guide.test.js`: `assert.deepEqual(guideProblems(GUIDE, STRINGS), [])`. Optionally tint it in `style.css`
     with `--guide-accent`, `--guide-bg`, `--guide-fg`, `--guide-accent-fg`.

  Any of the six games shows the whole pattern (Train Attendant is the plainest). The root `npm test` fails until all of
  it is in place. Raise `version` when the game's concepts change, so every player sees the new guide once.

- **Backstory (required, T-7):** a short picture book the launcher opens from the game's card (📜 Backstory). It is
  data, played by the kit's dialog (`kit/story.js` documents the format):
  1. Write `story.json` next to `game.json`: `{ "version": 1, "pages": [...] }`, 3 to 9 pages. A page has a `text` (and
     optionally a `kicker`) in English and Swedish, a `sky` (an hour, or `[from, to]` with `"anim": "sunrise"` or
     `"sunset"`), a `scene` image or a `color`, and `layers` standing on a 400 x 260 stage:
     `{ "emoji": "🧟", "at": [352, 230], "size": 30, "anim": "fall", "delay": 1.1 }`, `{ "img": "story/stone.svg", ... }`
     or `{ "note": { "en": "…", "sv": "…" }, ... }`, with an optional `say` bubble. Draw the art as SVG in `story/`
     (leave the sky out of a scene that uses `sky`).
  2. To make it change for returning players, declare facts with their defaults and the game's storage prefix
     (`"prefix": "my-game.", "facts": { "wins": 0 }`), use them as `"when": "wins >= 1"` and `{wins}`, and save them in
     the game after every recorded game: `storage.set('story', { wins })`, a pure `storyFacts()` with a test (see any
     game's `src/scores.js`). `hour`, `visits`, `played` and `lang` are always there.
  3. `npm run registry` checks the story (texts in both languages, known animations and facts, images that exist) and
     lists it in `games.json`; add the game to `SAVED` in `tests/kit-story.test.js` when its story reads facts. Open
     `http://localhost:8000/?story=<slug>` to see it.

Recommended: the game's own `README.md`, `CLAUDE.md` (copy the skeleton of an existing game's) and `docs/`.

## Shared code (the kit)

Before writing a storage wrapper, a seeded random generator or language-picking code, look in `kit/` (`kit/README.md`).
To use a module, list it in the game's `package.json` and run `npm run kit` at the repo root:

```json
"kit": ["storage.js"]
```

That writes `games/<slug>/src/kit/storage.js`; import it as `./kit/storage.js` from `src/`. Commit the copy. Don't edit it
(`npm test` fails if it differs from `kit/`), and don't import `../../kit/` directly: the game must also work when its
folder is served on its own.

## Steps

1. Create or copy the folder into `games/<slug>/`.
2. Add `game.json`.
3. Add the first-run guide and the backstory (above).
4. Run `npm run registry` (rewrites `games.json`), `npm run kit` (the game lists kit modules, the guide's at least), and `npm test`.
5. Commit the folder and `games.json` together, then push `main`. CI tests and deploys.

## Bringing a game's git history from another repo

Requires [`git filter-repo`](https://github.com/newren/git-filter-repo) (`brew install git-filter-repo`), used once, not a
project dependency.

```sh
git clone --no-local <path-or-url-of-game-repo> /tmp/my-game
cd /tmp/my-game && git filter-repo --to-subdirectory-filter games/my-game
cd <this repo>
git remote add my-game /tmp/my-game && git fetch my-game
git merge --allow-unrelated-histories my-game/main -m "Merge My Game history into games/my-game"
git remote remove my-game
```

Then move anything that must live at the repo root (CI workflows, `.gitignore` entries) out of `games/my-game/`, add
`game.json` and run `npm run registry`. `git log --follow games/my-game/<file>` shows the full history.

## Renaming a game

1. `git mv games/<old> games/<new>` and change the title in `game.json`, `index.html` and any manifest.
2. Leave a stub at `games/<old>/`: a `game.json` containing `{ "movedTo": "<new>" }` (the registry skips it and checks the
   target exists) and an `index.html` that redirects to `../<new>/`, keeping `location.search` and `location.hash`.
3. If the game had a service worker, also put a retire worker at `games/<old>/sw.js` (see `games/side-quest/sw.js`):
   installed copies keep their old registration until a worker at that exact URL unregisters itself.
4. Keep localStorage keys and cache names unchanged so players keep their progress. Run `npm run registry` and `npm test`.

## Things to watch

- **Offline and install**: don't give a game its own service worker or manifest. The root `sw.js` (D-25) precaches every
  listed game and serves it offline, and the launcher is the installable app. `npm run registry` adds the game's files to
  the worker's precache list; run it again whenever you add, remove or rename a file the game serves (`npm test` fails
  until you do). Files under `tests/`, `docs/`, `tools/`, `*.md`, `package.json` and `game.json` are never precached.
- **localStorage** is shared by every game on the origin: prefix your keys with the game's slug.
- **Back to games:** the start screen has a link to `../../?lang=<the game's current language>` ("Back to games" /
  "Tillbaka till spelen"), updated when the player switches language: the mirror of the launcher's `?lang=` hand-off.
  The games build it with a `backHref()` in their `src/i18n.js`.

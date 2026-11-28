# kit — code shared by the launcher and the games

One canonical copy of the code that every part needs and that knows nothing about any one game (K-1, D-9).
`docs/STREAMLINING.md` lists the modules planned for this folder.

## Modules

| Module | Kind | What it gives a part |
|--------|------|----------------------|
| `storage.js` | pure | `createStorage(backend, prefix)`: JSON in `localStorage` under the part's prefix; never throws; retries refused writes (D-11). |
| `lang.js` | pure | `createI18n(STRINGS)`: languages, `t(key, vars)`, `pickLang`; `stringProblems`, `missingHtmlKeys` for tests (D-12). |
| `rng.js` | pure | `mulberry32(seed)`, `createRng(seed)` (helpers; seed 0 becomes 0x9e3779b9), `hash2(x, y, seed)`, `randomSeed()`. The arithmetic must never change: games pin it with `tests/rng-golden.test.js` (D-16). |
| `flags.js` | pure | `createFlags(schema, { aliases })`: a game's URL flag parser from a schema; `parseBool` (D-18). |
| `install.js` | pure | `installKind()`, `detectIOS()`, `detectStandalone()`: what "install as an app" can offer here (D-15). |
| `audio.js` | browser | `createAudio({ enabled, sounds, ramp })`: a WebAudio engine; the part passes its sound table, built on `tone()`. Never throws (D-17). |
| `guide.js` | pure | The first-run guide every game has (T-6): `GUIDE_STRINGS` + `withGuideStrings(STRINGS)` (the dialog's own words), `guideSeen` / `markGuideSeen`, `stepTexts`, `guideMove`, and `guideProblems(guide, STRINGS)` for a game's tests (D-27). |
| `guidedom.js` | browser | `setupGuide({ guide, t, storage, isTouch, onClose })`: the guide dialog, with `show()`, `showFirstTime()`, `bindButton()`. Its key listener is added when the module loads (capture phase), so it runs before any game listener; the page is inert while it is open. Needs `guide.js` (D-27). |
| `story.js` | pure | A game's backstory (L-12): the `story.json` format, `storyProblems(story, { exists })` for the registry and tests, conditions (`parseWhen`, `whenHolds`), `resolveFacts`, `storyText`, `storyPages`, `storyMove`, the sky (`skyAt`, `sunAt`, `darkAt`), `STORY_STRINGS` + `withStoryStrings(STRINGS)` (D-29). |
| `storydom.js` | browser | `setupStory({ t, lang, storage, backend })`: the backstory dialog, with `show(game)` and `close()`; reads a game's saved facts from its prefix. Its key listener is added when the module loads (capture phase); the page is inert while it is open. Needs `story.js` and `storage.js` (D-29). |
| `langdom.js` | browser | `setupLang(i18n, { storage })`: `?lang=`, the saved choice, `data-i18n*` attributes, the `[data-lang]` switch (D-12). Needs `lang.js` only through the object passed in. |

## How it reaches each part

- **The launcher** imports from here directly: `import { … } from '../kit/<name>.js'` in `src/`.
- **A game** never imports from outside its own folder (rule 4). It lists the modules it uses in its `package.json`:

  ```json
  "kit": ["storage.js", "rng.js"]
  ```

  `npm run kit` (at the repo root) then writes `games/<slug>/src/kit/<name>.js`, a copy under a "generated" header, and
  the game imports `./kit/<name>.js`. The copies are committed. `tests/kit.test.js` fails when a copy is missing, has
  been edited, or is no longer listed.

## Rules

- **Never edit a copy.** Change the module here, run `npm run kit`, and commit the module and the copies together.
- A module has no knowledge of a game: no strings, sound tables, flag schemas, score shapes or storage prefixes. Those
  are passed in by the part that uses it. (The two tables of words in the kit, `GUIDE_STRINGS` and `STORY_STRINGS`, are the guide's and the backstory
  dialog's own Next / Back / Close, the same everywhere; a part's own table still wins, D-27, D-29.)
- Modules are flat files named in lower case (`storage.js`). A module may import another one as `./<name>.js`; a game
  that lists the first must list the second too (the sync script says so).
- A module's first line starts with `// Pure` (no DOM, runs in Node) or `// Browser`; `npm test` checks the code agrees.
  A game that lists a browser module adds `kit/<name>.js` to its `browserModules`.
- Tests live in the root `tests/` folder as `kit-<name>.test.js` and run with the root `npm test`.
- Changing a module changes every part that uses it: run the root `npm test`, and check each of those parts in a browser
  when the module touches the DOM. New or removed kit copies change what the root `sw.js` precaches: run `npm run registry`.

# Decisions & Assumptions Log

> Append-only. Format: `D<n> — <date> — <title>`, then Context / Decision / Alternatives / Consequences.
> Supersede an entry with a new one; never rewrite history.

## D1 — 2026-11-14 — Tech: vanilla JS + Canvas 2D, zero dependencies
- **Context:** "Limit number of dependencies", any modern browser, lives in the zero-dependency Side Quest Project monorepo.
- **Decision:** ES modules loaded directly by `index.html`, Canvas 2D, WebAudio, `node --test` for tests. No packages.
- **Alternatives:** Phaser/PixiJS (a dependency, though a tilemap engine would help), TypeScript + bundler (build step).

## D2 — 2026-11-14 — Top-down view, not side-view
- **Context:** "Mines", "scrollable in four ways", "rather big". A side-view digger (gravity, ladders, falling) is the
  classic mining look but scrolls mostly up and down and needs physics.
- **Decision:** Top-down tile grid. The world spreads equally in four directions around a central town, so all four scroll
  directions matter.
- **Alternatives:** Side-view with gravity (more work, mostly vertical). Both views behind a flag was rejected as doubling
  the game for little gain. Recorded as out of scope.

## D3 — 2026-11-14 — Tile-based movement, bump to mine
- **Decision:** The miner moves tile by tile (with a short slide animation); pushing into rock mines it. This keeps controls
  identical on keyboard and touch (a direction is all you need) and makes mining speed easy to reason about.
- **Alternatives:** Free movement with a mining button aimed at the facing tile (more fiddly on touch).

## D4 — 2026-11-14 — Rings of difficulty around the town
- **Decision:** Distance from the centre decides the rock type (dirt → stone → granite → obsidian, with noise so the edges
  are ragged) and the gem table. The dream diamond sits in the outer ring behind a crystal wall only the Gem hatchet cuts,
  so the hatchet ladder (wood → stone → steel → gem) is the progression.
- **Assumption:** "Hatchet" is the owner's word for the digging tool; we keep it rather than "pickaxe". "Gem" hatchet means a
  hatchet with a gem blade.

## D5 — 2026-11-14 — Find or buy
- **Decision:** Chests guarantee one stone and one steel hatchet somewhere in the mine; all tiers except wood can also be
  bought in the shop. The Gem hatchet is shop-only (an endgame purchase), so selling gems matters.

## D6 — 2026-11-14 — No fail state; best times as the score
- **Assumption:** The owner asked for a simple, exploratory game. There is no death or timer pressure; the score is how fast
  you found the dream diamond. Best times are kept on the device, like the sibling games' local best scores. No handle entry
  (not asked for this game).

## D7 — 2026-11-14 — Autosave
- **Decision:** A big world makes a game longer than one sitting, so progress autosaves to localStorage (prefix
  `gem-miner.`, shared origin with the other games) every few seconds and on page hide. The save stores the seed plus the
  changes (mined tiles, opened chests, fog) rather than the whole world.

## D8 — 2026-11-14 — Mobile support and the launcher
- **Assumption:** The sibling games support touch and the launcher is an installable app, so Gem Miner supports touch too
  (D-pad default, joystick by flag). No game-specific service worker or install prompt: the launcher app already covers
  install, and it keeps this game simple. Listed in the launcher via `game.json` + `npm run registry`.

## D9 — 2026-11-14 — Module layout and data model
- **Decision:** Pure logic: `flags, rng, noise, tiles, world, mining, economy, game, save, scores, storage, camera,
  touchmath` (a test fails if any of them touches a browser global). Browser glue: `main, render, input, audio, ui`.
  The world is two `Uint8Array`s (tile id per cell, difficulty ring per cell) plus a chest index map; changes to the
  world are only ever "this cell became open", which keeps the save a small diff (D-NF-4). A gem tile is as hard as the
  ring it sits in; chests and the dream diamond are "bump to take" tiles.
- **Alternatives:** one object per tile (too heavy at 512 x 512), storing the whole tile array in the save (260 KB).

## D10 — 2026-11-14 — World generation numbers
- **Decision:** Ring edges at 18 % / 42 % / 68 % of the distance from town to the bedrock edge, each edge pushed around by
  +-0.07 of fractal value noise so the rings are ragged. Town is a disc of radius 4.5 with the shop on its centre tile and
  the start two tiles south. Gems appear per rock cell with probability 2.0-2.4 % (by ring) times a vein multiplier from
  low-frequency noise (0.35 outside veins, up to ~3x inside), so rich and poor areas exist. Gem mix per ring: dirt
  quartz/amethyst/topaz; stone adds emerald; granite topaz..ruby; obsidian sapphire, ruby and the only diamonds.
- **Dream chamber:** at 80 % of the way to the edge in a seeded random direction: a 3x3 floor with the diamond, a 1-thick
  crystal wall (hardness 5) and a 9x9 obsidian block around it. Only the Gem hatchet cuts crystal.
- **Chests:** `size^2 / 1500` scattered (65 % coins, 35 % 2-4 gems, richer further out) plus two guaranteed: a Stone
  hatchet in the dirt ring (3+ tiles outside town) and a Steel hatchet in the granite ring (reachable with the Stone
  hatchet, not with wood). Opened chests become floor.
- **Reachability guarantee:** `floodReach` (tested for 6 seeds x 128/256) proves the stone chest is reachable with wood,
  the steel chest with stone, every chest and the dream diamond with the Gem hatchet, and that the gems each tier can reach
  are worth well over the next hatchet's price.

## D11 — 2026-11-14 — Hatchets, mining time, movement
- **Decision:** Hardness 1 dirt, 2 stone, 3 granite, 4 obsidian, 5 crystal. Wood cuts up to 2, Stone 3, Steel 4, Gem 5.
  Base seconds per block (speed 1): 0.30 / 0.55 / 0.95 / 1.5 / 2.5. Hatchet speed multipliers 1.0 / 1.7 / 2.8 / 4.5.
  Walking is 0.11 s per tile. Durability flag: Stone 400, Steel 800, Gem 1500 blocks; wood is infinite. A broken hatchet is
  gone (rebuy in the shop; a chest hatchet you already own pays half its price instead).
- **Alternatives:** durability that can be repaired for coins (more UI for a default-off flag).

## D12 — 2026-11-14 — Economy and balance (tools/sim.mjs)
- **Decision:** Gem values 3 / 8 / 20 / 50 / 115 / 260 / 650 (quartz..diamond). Hatchet prices for the 256 world: Stone
  140, Steel 2800, Gem 32000; they scale linearly with world size (128: 70 / 1400 / 16000, 512: 280 / 5600 / 64000),
  because gem density per tile is the same in every size and the income rate does not grow with the world, so a fixed
  price would make 128 and 512 take about the same time.
- **Method:** `node tools/sim.mjs` plays the real `update()` at 60 Hz with a bot that only sees fog-revealed tiles,
  sweeps a ring in the richest area its hatchet can cut, digs to gems worth the detour (>= 1.5 coins/s), returns to town
  when it can afford the next hatchet and, with the Gem hatchet, follows the dream compass. The bot is more efficient
  than a person (no hesitation, perfect paths), so the human target of 20-40 minutes on 256 corresponds to a bot time of
  about 15-20 minutes. Results are in D-20 (final numbers).

## D13 — 2026-11-14 — Dream compass
- **Decision:** Once the player owns the Gem hatchet the HUD shows direction and distance to the Diamond of Your Dreams
  ("the gem blade hums"). Without it, finding one chamber in 65 000 or 262 000 tiles would be luck; the owner asked for a
  20-40 minute game. Before that the HUD shows the way back to town (P-2).
- **Alternatives:** always-visible compass (removes the exploring), a rumour in the shop (more UI).

## D14 — 2026-11-14 — Rendering
- **Decision:** The world is pre-rendered in 16 x 16-tile chunks into plain offscreen `<canvas>` elements (not
  `OffscreenCanvas`, which needs Safari 16.4+), created lazily for the visible chunks and dropped (LRU, pixel budget about
  70 M px) when far away; a changed tile drops its chunk. Everything is drawn at integer device pixels (no seams or blur),
  the main canvas uses `getContext('2d', { alpha: false })`, fog is a per-frame layer of merged row rects plus a soft lamp
  gradient, gems sparkle in a cheap dynamic pass. Tile size adapts: `round(min(width, height) / 20)` CSS px clamped to
  26-40 (about 32 px on a laptop, 26 px on a phone). Resolution scaling is capped at DPR 2 (a DPR 3 phone would need
  2.25x the pixels per chunk for little gain on a blocky art style).
- **Alternatives:** redrawing every visible tile every frame (about 900 fillRects plus gems per frame, fine on desktop but
  not on phones), `OffscreenCanvas` (iOS), WebGL (a dependency-free tile renderer is more code than this needs).

## D15 — 2026-11-14 — Autosave and Safari storage eviction
- **Decision:** Autosave every 5 s, on `visibilitychange` (hidden), on `pagehide`, when pausing and on quitting to the
  title. The first save calls `navigator.storage.persist()` once inside try/catch. Safari (ITP) deletes script-written
  storage of sites with no user interaction for 7 days (not for home-screen apps), and `persist()` is the standard way to
  ask for exemption; it is a request and may be ignored, so a long break can still lose a save on Safari. All storage
  access is wrapped (`storage.js`): when the backend is missing or throws, saves stay in memory for the session and play
  continues. Winning deletes the save. `debug=1` runs never save (they reveal the map and hand out coins).
- **Save format:** `{ v: 1, seed, size, fogOn, t, p: [x, y], mined: "<sorted base-36 index deltas>", fog: "<base64
  bitset>", inv, stats }`. A 512 x 512 fog bitset is 32 KB (44 KB as base64); a 20 000-block diff is about 60 KB. Opened
  chests are the chest tiles that became open, so they are stored in `mined`. Anything that fails validation (version,
  types, ranges, bitset length) is discarded and the player is told, never thrown.

## D16 — 2026-11-14 — Shop opening, town and UI rules
- **Decision:** The shop opens when you step onto the shop tile (E-1) and with E / Enter / the touch Shop button anywhere in
  town (a disc of radius 4.5 plus a half tile). The sim only advances while no overlay is open; opening an overlay clears
  held keys, the overlay handles its keys in the capture phase and stops them, and the HUD buttons and touch controls
  become `inert`, so nothing leaks into the game. Overlays are DOM (`ui.js`): title, shop, pause, minimap, win. The shop
  has a fixed header and footer with a scrolling middle so Back stays reachable on short landscape phones. Arrow keys move
  focus between buttons, Esc closes; targets are 44 px or larger.
- **Side effect accepted:** walking across the shop tile (the centre of town) opens the shop each time.

## D17 — 2026-11-14 — Touch controls
- **Decision:** The D-pad takes the direction from where the finger is relative to the pad centre (sliding between
  directions works; one axis at a time like the keyboard); the joystick (flag) is a fixed stick with a dominant-axis dead
  zone. Shown when `touch=on`, or `auto` and the device has a coarse pointer / touch points (or a touch is seen). Page
  scroll, pinch and rubber-banding are blocked with `touch-action: none`, `overscroll-behavior: none` and iOS gesture
  event blocking; screens that need scrolling opt back in. Safe-area insets are applied to the HUD and controls.
- **Alternatives:** tap-to-walk to a tile (conflicts with mining by bump), a floating joystick (needs a free area; the
  fixed one is easier to explain).

## D18 — 2026-11-14 — Hatchets in the world and the thumbnail
- **Decision:** No thumbnail PNG: the launcher card uses the 💎 emoji icon (`game.json` `icon`). The Gem hatchet is not in
  any chest (D5); it is the endgame purchase.

## D19 — 2026-11-14 — Browser verification (headless Chrome over CDP)
- Verified on 2026-11-14: launcher shows three cards and the Gem Miner card opens the game; title; new game; fog; walk and
  mine with the keyboard; the camera scrolled right, left, down and up (deadzone) and stayed centred with `camera=center`;
  stepping on the shop tile and E opened the shop; selling one / all, buying, not enough coins, Esc; no movement while the
  shop was open; M minimap and P pause (timer frozen); reload, Continue restored position, mined tiles and counters
  (3 KB save); a corrupt save is discarded with a message; best times on the title and win screens (win on a crafted save);
  `?debug=1` minimap of the whole world; 512 world, `durability=1` (the Stone hatchet broke), `fog=0`; 390 x 844 and
  844 x 390 touch emulation with the D-pad and joystick mining, the Shop button, the minimap button; no console errors.
- Not verified: a real phone, Safari / iOS, audible sound, safe-area insets on a notched device, 60 fps on a mid-range phone
  (headless desktop Chrome reported 60 fps at 512 x 512).

## D20 — 2026-11-14 — Balance results (tools/sim.mjs, final numbers)
- Bot completion times (game time, 6 seeds per size, perfect-play bot, default flags):
  **128:** 8m06s mean (7m49s-8m30s); **256:** 17m18s mean (15m45s-19m21s; seeds 11-14: 13m10s-18m02s);
  **512:** 32m17s mean (26m43s-35m35s). With `durability=1` on 256 the bot needs 22m12s mean (3 seeds): it has to
  rebuy broken hatchets (about 4-5 shop trips) and still always finishes.
- Typical bot timeline on 256: Steel hatchet at about 4 min (or found in its chest), Gem hatchet at about 16 min, then a
  1-minute walk and dig to the chamber. A person is slower than the bot (reading, wandering, missed gems), so 20-40
  minutes on 256 is the expected human time; 128 takes about half of that. The bot's `--rate` (minimum coins per second a
  detour must pay, default 1.5) is the main knob of its efficiency.
- Prices and gem tables were tuned so the three tiers arrive roughly every 4-12 minutes for the bot (E-2).

## D21 — 2026-11-14 — The shop tile prompts instead of opening the shop (supersedes the side effect in D16)
- **Context:** Review: the shop opened every time the miner stepped onto the shop tile, and that tile is the centre of
  town, so walking through town kept popping the shop up (accepted as a side effect in D16).
- **Decision:** Stepping onto the shop tile shows a toast, "The shop: press E to trade" (keyboard) or "The shop: tap 🏪
  Shop to trade" (touch). The shop opens only with E / Enter or the touch Shop button, anywhere in town as before. The
  game emits a new `atShop` event; the toast text is chosen by `main.js` because only it knows the input mode.
- **Alternatives:** open the shop once per town visit (still a surprise pop-up on the first pass, and needs "visit"
  bookkeeping); a shop counter you bump into (blocks the town centre).

## D22 — 2026-11-14 — Frame-rate independent walking and mining
- **Context:** Review: `update()` reset the step cooldown to a full step and started each mining action from zero, so
  every action was rounded up to whole frames. At 30 fps the same route took about 10 % longer than at 60 fps (a 30-tile
  corridor with 10 stone blocks: 9.57 s vs 8.69 s ideal); 144 fps was faster than 60.
- **Decision:** The time left over in the frame when the miner becomes ready is carried into the next step or mining
  action (at most one step's worth), and the overflow of a finished block carries into the step into it. When no
  direction is held the carry is dropped, so standing still never banks a burst of steps. Regression tests cover 30, 60
  and 144 fps and the no-burst rule. The balance bot (60 Hz) became about 3 % faster (256: 16m43s mean over seeds 1-6,
  was 17m18s in D20).

## D23 — 2026-11-14 — No selling a hatchet below your best
- **Context:** Review: the shop let a player who owns the Steel hatchet buy the Stone one, and a Stone chest found after
  buying Steel handed over the tool. Without durability the best owned hatchet is always used (M-4), so both were coins
  for nothing.
- **Decision:** Without `durability`, buying a tier below your best is refused (reason `worse`; the shop shows "Not
  needed") and a chest hatchet below your best pays half its price, like one you already own. With `durability=1` a lower
  tier is a backup for when the best one breaks, so both work as before. Non-integer tiers are rejected.

## D24 — 2026-11-14 — Stored data never reaches innerHTML; storage retries failed writes
- **Context:** Review: the best-times list was built with `innerHTML` from localStorage entries whose `date` was any
  string (the origin is shared with the other games, so any of them, or a tampered value, could inject markup). Separately,
  one failed `setItem` (quota) switched storage to memory for the rest of the session, leaving an ever older save on disk.
- **Decision:** Best times, win stats and HUD gem counts are built with DOM nodes and `textContent`; `normalizeScores`
  keeps only `YYYY-MM-DD` dates and integer seeds. The shop still uses `innerHTML`, but only with constants and numbers
  that `restore()` validates. Storage keeps a write-through in-memory copy (reads see the newest value) and tries the
  backend again on every write, so a save lands once space frees up.

## D25 — 2026-11-14 — Saved game vs URL flags; New game confirmation
- **Context:** Review: with a save for a 256 world, opening `?worldSize=512` or `?seed=…` left it unclear what Continue
  does; durability came from the URL, so reloading without `durability=1` silently stopped wear; a single click on New game
  deleted a long save; `debug=1` + New game deleted the real save.
- **Decision:** A save keeps the world settings it was started with: seed, size, fog and durability (new optional `wear`
  field; v1 saves without it still load and take the URL value). Display options (camera, touch, sound, debug) come from
  the URL. When the URL asks for a different size or seed, the title says "Continue resumes your saved N × N world; the URL
  settings apply to New game." With a save present, New game needs a second press ("press again to replace your save").
  `debug=1` never deletes or writes the save and keeps the whole map revealed on Continue. No version bump: the field is
  optional. A future v2 needs a migration in `restore()`; anything it cannot read is discarded with a message (D15).
- **Alternatives:** the URL wins and Continue is hidden on mismatch (loses access to the save); several save slots (more UI).

## D26 — 2026-11-14 — Renderer memory, resize and DPR; input on hidden pages
- **Context:** Review: the chunk cache budget was 70 M px (280 MB of RGBA). On a DPR 2 phone that is about 100 chunks,
  well over what iOS Safari allows for canvases (blank canvas when exceeded). Every resize (the mobile URL bar showing or
  hiding) dropped all chunks; a DPR change without a resize (window moved to another screen) was not noticed; held keys
  were cleared on `blur` but not on `visibilitychange`.
- **Decision:** Budget 16 M px (64 MB), but never fewer chunks than are visible plus 6. Resize keeps the cache when the
  device tile size is unchanged. A `matchMedia('(resolution: …dppx)')` listener re-runs resize when the DPR changes. Input
  drops held keys and touches when the page becomes hidden.

## D27 — 2026-11-14 — D-pad and joystick contrast
- **Context:** Review: the D-pad (translucent brown on brown rock, no outline) was hard to see in the mine.
- **Decision:** Dark glass buttons (`rgba(16,12,9,.66)`) with a 2 px light rim, a bright glyph with a text shadow and a drop
  shadow; the pressed button turns solid gold with a white rim. The joystick ring and knob get the same rim. Readable on
  dirt, stone, granite, obsidian and the town.

## D28 — 2026-11-14 — Verification pass (review of D1-D20, browser checks, seed sweep, balance)
- **Seed sweep** (scratch script, not committed): 200 seeds x 128 / 256 / 512 (600 worlds, small and large seeds).
  All deterministic, bedrock on all four edges, exactly one dream diamond in a complete crystal ring, the dream unreachable
  without the Gem hatchet and reachable with it, Steel reaches the crystal wall, both guaranteed hatchet chests exist and
  are reachable with the right tier (the Steel one not with wood), every chest reachable. Only the unit test's arbitrary
  "wood reaches 3x the Stone price" margin dipped (2.4x on 2 of 200 seeds at 128): not a dead end, left as is.
- **Browser (headless Chrome 157 over CDP, repo root and the game folder on its own):** launcher card opens the game,
  Back to games resolves to the launcher; walking across the shop tile shows the prompt and no shop (D21), E opens it; a
  Stone hatchet chest opened by walking there with real key presses (`debug=1` coordinates); Steel bought, Stone shows "Not
  needed" (D23); pause, minimap, saved-game title, second-press New game, URL-mismatch note, reload + Continue (pagehide
  save); D-pad and joystick on a 390 x 844 DPR 3 touch emulation, `touchcancel` stops the miner, Shop prompt says "tap";
  DPR 1.5 shows no seams; a resize + DPR change mid-game redraws correctly; `debug=1` New game left the real save alone.
  60 s of scripted walking / mining / map / pause: 15 save writes (5 s cadence plus pause saves, never per frame), 11 KB
  save on 256, no console errors in any run.
- **Frame times at 512** (1280 x 800 DPR 2 and 390 x 844 DPR 3, walking and mining for 5 s): rAF steady at 16.7 ms;
  `draw()` p50 0.3 ms, p95 2.5 ms, max 5.4 ms; with `Emulation.setCPUThrottlingRate` 4 p95 1.9 ms, max 5.4 ms; main thread
  busy 2-7 %. Rebuilding a whole view of chunks (resize) costs 2.7 ms, 10.5 ms throttled. Headless throttling slowed a busy
  loop only 1.75x, so this is not a phone measurement (NF-3 stays 🚧).
- **Balance:** after D22 the bot needs 7m50s (128), 16m43s (256), 30m18s (512, 3 seeds), 21m26s (256 durability, 3 seeds).
  The bot sees only fog-revealed tiles but plays perfectly (A* paths, knows chest contents, saves up for the Gem hatchet
  with just 2-3 shop trips). A person who sells more often, wanders and misses gems plausibly needs 1.5-2.5x, so 25-40
  minutes on 256: inside the 20-40 minute target. No retune.

## D29 — 2026-11-15 — English and Swedish (P-5)
- **Chosen:** `src/i18n.js` (pure) holds the strings, the names of gems, hatchets and rocks by id, the language rules and
  per-language number formatting. `ui.js` applies static texts through `data-i18n` / `data-i18n-html` / `data-i18n-aria` /
  `data-i18n-title`; `main.js` and `ui.js` build dynamic texts with `t()`. The economy and mining tables keep their English
  `name` fields (a test checks they still match the English names) so nothing else changes.
- **Hints from the pure logic:** `game.js` builds its hints with the state's `lang` field (default `'en'`, set by `main.js`
  after New game / Continue and when the language changes). It is display-only and not part of `serialize()`, so saves are
  unchanged and the existing tests still read English hints. In `game.js` and `ui.js` the translator is imported as `tr`
  because `t` already means a tile / a tier there.
- **Language order:** `?lang=` (from the launcher card, root D-7), saved choice (`gem-miner.lang`), `navigator.languages`,
  English; a `?lang=` is saved. The switch is on the title screen only; it sits above the heading because the 460 px card
  has no room for a corner badge next to "💎 Gem Miner".
- **Wording:** hatchet → "yxa" (Stone hatchet → "stenyxa", lower case inside sentences, capitalised at the start of a shop
  row), Diamond of Your Dreams → "Drömdiamanten", town → "stan", shop → "butik". The second-tap New game text is shortened
  in Swedish ("Tryck igen: nytt spel ersätter det sparade") so it is no longer than the English one.
- **Known, not changed:** on a 390 px phone the armed New game button wraps to two 52 px lines in both languages (it did
  in English before this change).
- **Alternatives:** translating inside `economy.js` / `mining.js` (would put language into the rules); passing a translate
  function into `update()` (changes every caller and test for no gain over a plain state field).

## D30 — 2026-11-15 — Repo conventions: `browserModules` and one docs shape
- **Chosen:** part of the repo-wide alignment (root D-10, `docs/STREAMLINING.md` S-2 and S-14 at the repo root).
  `package.json` lists the modules that may touch the browser (`"browserModules"`: `audio.js`, `input.js`, `main.js`,
  `render.js`, `ui.js`, the same five as before); the root `tests/conventions.test.js` fails when any other module in
  `src/` uses a browser global, when a listed one uses none, when a URL is site-absolute or when an import leaves this
  folder. NF-2 points at it.
- **`tests/purity.test.js` stays:** it checks the same rule from inside the game, so the rule is still tested when this
  folder is served or copied on its own.
- **Docs:** the three game `CLAUDE.md` files now follow one skeleton (Non-negotiable 1..8 / Layout / Commands / Deploy), the
  requirements use the root status legend and the README gives the same run and test instructions as the other games.
  The status legend's wording changed; no requirement or status did.

## D31 — 2026-11-15 — Language rules from the shared kit (P-5)
- **Chosen:** part of the repo-wide alignment (`docs/STREAMLINING.md` S-5 at the repo root). The language rules come from
  the root kit (`kit/lang.js`, `kit/langdom.js`), copied into `src/kit/` by `npm run kit` and listed in `package.json`
  (`"kit"`; `kit/langdom.js` is in `"browserModules"`). `src/i18n.js` keeps the texts (`STRINGS`), the names by id
  (`NAMES`, `gemName`, `hatchetShort`, `hatchetName`, `hatchetTitle`, `rockNames`) and `num()`, and builds `LANGS`,
  `normalizeLang`, `pickLang`, `getLang`, `setLang` and `t` with `createI18n(STRINGS)`.
- **One current language (supersedes the `state.lang` part of D29):** `t(key, vars)` and the lookups use the current
  language (`gemName(id, lang = getLang())`, `num(n, lang = getLang())`), so `game.js` builds its hints with `t()`
  directly and the state has no `lang` field any more (it was never saved, so saves are unchanged). `main.js` calls
  `setupLang(i18n, { storage, key: 'lang', onChange })`: the kit reads `?lang=` (and remembers it), the saved choice and
  the browser languages, applies the `data-i18n*` attributes and `<html lang>`, and runs the EN / SV switch; `onChange`
  redraws the title screen with focus on the pressed button, as before. `ui.setLang` and `ui.lang` are gone.
- **Unchanged:** every text and key, the language order, the saved key (`gem-miner.lang`, through the game's own
  `src/storage.js`), the switch and where focus lands after it. `tests/i18n.test.js` uses the kit's `stringProblems` and
  `missingHtmlKeys`; tests that change the language set it back to English afterwards. `tests/purity.test.js` accepts
  imports from `./kit/`.
- **Alternatives:** keep threading the language (`t(lang, key)`, `state.lang`) and only take `normalizeLang` / `pickLang`
  from the kit (two signatures for the same thing across the repo, and the pure logic still needs a language field);
  keep the game's own `data-i18n` walker (a copy of what the kit does).

## D32 — 2026-11-18 — Storage from the shared kit (amends the storage part of D24)
- **Chosen:** part of the repo-wide alignment (root D-14, `docs/STREAMLINING.md` S-7 at the repo root). `src/storage.js`
  keeps `createStorage(backend)` and `KEY_PREFIX = 'gem-miner.'` and binds the kit's wrapper (`src/kit/storage.js`, root
  D-11) to that prefix. Keys (`gem-miner.save`, `gem-miner.scores`, `gem-miner.lang`) and formats are unchanged.
- **What changed:** D24's retry stays (every write tries the backend again). New: a key that is safely stored is read from
  the backend instead of from memory, so a change made in another tab is seen; a write that succeeds also delivers the keys
  refused earlier, so a refused save reaches the disk on the next write of any key, not only of `save`; and `persistent`
  means "everything written this session is stored", not "the last write worked" (nothing in this game reads it).
- **Tests:** new `tests/storage.test.js` for this game's contract (prefix, JSON, old data, a refused save kept and
  delivered later, a removed save not coming back); the storage tests in `tests/save.test.js` pass unchanged.
- **Alternative:** keep this game's wrapper (it was the better of the two copies, and became the basis of the kit's).

## D33 — 2026-11-18 — Random numbers from the shared kit
- **Chosen:** part of the repo-wide alignment (`docs/STREAMLINING.md` S-8 at the repo root). `src/rng.js` is now a thin
  re-export of `mulberry32`, `hash2` and `randomSeed` from `src/kit/rng.js` (generated from the repo's `kit/rng.js`);
  importers and `tests/rng.test.js` are unchanged. Seed 0 is still used as it is.
- **Sequences unchanged:** a saved world is rebuilt from its seed, so `tests/rng-golden.test.js` pins the first eight
  values for seeds 0, 1, 2, 42, 0x7fffffff, -1, 1.5 and 2^32+5, eight `hash2` values (negative and fractional
  coordinates, the default seed) and a hash of `createWorld(seed, 128).tiles` for seeds 1, 0x7fffffff and 0. The values
  were recorded from the old code before the move. `tools/sim.mjs` prints the same output before and after.
- **Alternative:** keep this game's file (a third copy of the same arithmetic, which is what the alignment removes).

## D34 — 2026-11-18 — Sound engine from the shared kit
- **Chosen:** part of the repo-wide alignment (`docs/STREAMLINING.md` S-9 at the repo root). The WebAudio engine (lazy
  context, unlock on a gesture, resume, one `tone()` primitive, the `enabled` switch, guarding) moved to the kit
  (`src/kit/audio.js`), shared with Garden Day. `src/audio.js` keeps this game's sound table, its exponential slides (never
  below 30 Hz), the 90 ms limit on `hit` and its API (`createAudio({ enabled })`, `play`, `unlock`, `enabled`), so
  `src/main.js` is unchanged.
- **Sounds unchanged:** `tests/audio-golden.test.js` records, with a fake AudioContext, every oscillator each sound
  schedules (waveform, frequency and its ramp, gain and its fade, start, stop) and checks the `hit` limit and the switch.
  The values were recorded from the old code, and the test passed against it, before the move.
- **What improved:** the context is resumed in every state but `running` and `closed`, so sound comes back after an iOS
  interruption (a call, backgrounding: state `interrupted`), not only from `suspended`; a refused `resume()` is caught
  (it could be an unhandled promise rejection). A context that cannot be made still turns sound off quietly.
- **Alternative:** keep this game's engine (two engines that had already drifted apart, each with a defect the other had
  fixed).

## D35 — 2026-11-18 — Feature flags from the shared kit; `touchScheme`, Garden Day's boolean spellings
- **Chosen:** part of the repo-wide alignment (`docs/STREAMLINING.md` S-10 at the repo root). The hand-written parser in
  `src/flags.js` is replaced by the kit's schema-driven one (`src/kit/flags.js`, `createFlags`), shared with the other
  games; `src/flags.js` only declares the schema (`worldSize` and `seed` keep their own rules). Flags are now documented in
  `docs/FLAGS.md` (moved out of REQUIREMENTS §3.7, which points there).
- **Renamed:** the touch scheme flag is `touchScheme` (`dpad`/`joystick`), the same name as in Garden Day; `touchControls`
  is accepted as an alias, so old links keep working (when both are given, a valid `touchScheme` wins). `main.js` reads
  `flags.touchScheme`.
- **New spellings:** `fog`, `durability`, `sound` and `debug` accept `true/false/on/off/yes/no` as well as `1/0` (any
  case, spaces ignored), as in Garden Day. A link with those spellings was ignored before and now sets the flag.
- **Unchanged:** every link that worked before gives the same flags. `tests/flags-golden.test.js` pins `parseFlags` for 89
  queries, recorded from the old code (and passing against it) before the move; the only edit since is the result key
  `touchControls` → `touchScheme`. Enum values stay case- and space-sensitive (`camera=CENTER` is still ignored) and for a
  repeated name only the first occurrence counts, as before (kit options `exactEnums`, `firstWins`). `tests/flags.test.js`
  had `durability=yes&debug=true` as invalid values; they are valid now, so that row uses `maybe` and `2` instead.
  `tools/sim.mjs` prints the same output before and after.
- **Alternatives:** keep the hand-written parser (a third flag parser with its own rules); adopt Garden Day's case-folding
  and last-wins duplicates too (would change what some existing links give, so not done without the owner).

## D36 — 2026-11-19 — Shared head-tag set; debug hook `window.__game`
- **Chosen:** part of the repo-wide alignment (`docs/STREAMLINING.md` S-11 at the repo root).
  - **Head tags:** the same set and order in all three games: `charset`, `viewport`, `<title>`, `<meta name="description">`
    (new; the English `game.json` description), `theme-color` (moved after the title), the icon link, the stylesheet. No
    `color-scheme`: the colours are fixed CSS variables with no `prefers-color-scheme` rule, and declaring `dark` would
    change how the browser draws scrollbars and native controls. The emoji favicon stays (no icon files). The viewport
    keeps `user-scalable=no`; zoom is also blocked by `touch-action: none` on html/body, the canvas, the d-pad and the
    stick, `touch-action: manipulation` on buttons, and `gesturestart/change/end` plus `touchmove` (outside `.screen`)
    prevented in `src/input.js`.
  - **Debug hook:** with `debug` on, `window.__game = { state (getter), cam, renderer }`, the name all three games use;
    `window.__gem` is the same object, kept for existing check scripts.
- **Alternatives:** rename without the alias (breaks existing scripts); drop `user-scalable=no` to match Garden Day
  (changes zoom behaviour, out of scope).

## D37 — 2026-11-19 — "Back to games" hands the language back to the launcher
- **Chosen:** (S-12 in `docs/STREAMLINING.md` at the repo root.) The title-screen link `#backLink` keeps its text (`back`:
  "Back to games" / "Tillbaka till spelen", the wording all three games now share) and its `href` becomes
  `../../?lang=<current language>` from `backHref()` in `src/i18n.js`. `src/main.js` sets it after the first `apply()` and
  in the language switch's `onChange`. The launcher already reads `?lang=` and remembers it, the mirror of how it opens a game.
- **Alternatives:** a plain `../../` and rely on the launcher's own saved choice (the launcher and the game keep separate
  language settings, so a player who switched here would land in the other language); no link and rely on the browser's
  back button (the old assumption A-2; it does not work in an installed app or a new tab).

## D38 — 2026-11-27 — The first-run guide (GU-1, root T-6, root D-27)
- **Owner's request:** when the player starts the game for the first time, a guide introduces the vital game concepts,
  and it can be run again; the same way in every game.
- **Chosen:** the shared kit guide (root D-27): the cards are data in `src/guide.js` (icon + text key per card), the texts
  live in `src/i18n.js` next to the rest (`<key>Title`, `<key>Text`, `<key>Touch`), and the kit's own dialog words come in
  through `withGuideStrings`. `main.js` calls `setupGuide()` and `showFirstTime()` once the start screen shows, and binds
  the 📖 Guide buttons on the title and pause screens. The seen version is stored under this game's prefix as `guide`.
- **Cards:** Digging and the backpack, harder rock and better hatchets, selling in town, finding the way back (the direction chip, the minimap), the Diamond of Your Dreams behind the crystal wall (and the autosave). Written from the How to play texts and the game's real rules (numbers checked in `src/config.js`).
- **Assumed:** "the first time" is the first time the game is opened, not the first press of Start (one rule for every
  game, including the ones with Continue, Levels or Arcade); the guide closes back to the start screen and does not start
  a game by itself.
- **Not done:** not checked in a browser in this change (the agent session could not start Chrome); unit tests only.

## D39 — 2026-11-27 — The first-run guide checked in a browser (GU-1, root D-28)
- Supersedes the "Not done" line of D38. Checked in headless Chrome 158 over the DevTools protocol (throwaway scripts outside the repo, `python3 -m http.server`), from a cleared `localStorage`: the guide opens by itself on the first visit with focus on Next and the page inert; → steps; P while it is open neither pauses nor starts the game; Tab stays inside; Esc closes it back to the start screen and stores `guide` = 1 under the game's prefix; a reload does not open it again; the start screen's Guide button opens it with Close instead of Skip; Enter walks to Got it, which closes it and hands focus back to the button; started, paused with P, the pause screen's Guide button opens it over the pause screen and Esc leaves the game paused; Swedish (`?lang=sv`) shows Stäng / Nästa / "1 av n" and Swedish cards; with touch emulation at 390x844, 667x375 and 320x568 the card fits on screen and shows the touch wording; no page errors or console warnings.
- **Fixed:** the Guide button made the pause menu five tall buttons, and on a 667x375 phone Save and quit fell below the screen (the screen scrolled to it). Under 460 px of height the pause menu is now Resume across the top and the other four in two columns, with labels that may wrap on two lines; checked in Swedish at 667x375 and 844x390.
- **Not done:** a real phone, Safari.


## D40 — 2026-11-28 — A backstory on the launcher, and the facts it reads (BS-1, root D-29)
- **Owner's request:** every game comes with a backstory, shown from the launcher, with images and animations, and
  dynamic. The owner picked the picture-book format from three proposals (root D-29).
- **Chosen:** the story is data, `story.json` next to `game.json`, with its art in `story/` (`mine.svg` (the town and the rock below it, layer by layer)); the launcher's kit
  dialog plays it. Pages: the town, digging, hatchets, the Diamond of Your Dreams, diamonds found (after a first find) and a last page at sunset. The texts follow this game's rules and guide.
- **The facts:** `gem-miner.story` = `{ diamonds }`. `src/scores.js`: `storyFacts(prev, scores)`; `main.js` stores it on every find that is not a debug run. The best-time lists give a floor, so finds from before this change still count (up to five per world size).
- **Assumed:** the story text and art were written for this change; "Diamonds found" is the only fact: the game keeps no other record a story could use without reading the save.
- **Alternatives:** the launcher reading this game's own save keys (it would have to know their formats); no facts (the
  story could not change for returning players).

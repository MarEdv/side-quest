# Gem Miner — Requirements

> **Living document.** Every change to gameplay, controls, flags, tech or scope updates this file **in the same commit**
> (see `../CLAUDE.md`). IDs are stable; retire rows with ❌ instead of deleting or reusing them.
> Status legend: ✅ implemented and verified · 🚧 implemented but not (fully) verified, or in progress · 📋 planned · ❌ retired

## 1. Vision
A small single-player browser game. You are a miner searching a big underground world for gems, hoping to find the
**Diamond of Your Dreams**. Better hatchets let you dig through harder rock, and you find them in the mine or buy them
in town with the gems you sell.

## 2. Owner requirements
| ID | Requirement | Status |
|----|-------------|--------|
| PR-1 | Game called **"Gem Miner"**, one player. | ✅ verified in headless Chrome (D19) |
| PR-2 | The player is a miner looking for gems in mines, searching for the diamond of their dreams. | ✅ verified in headless Chrome (D19) |
| PR-3 | The player can find or buy hatchets made of different materials: wood, stone, steel, gem. | ✅ verified in headless Chrome (D19) |
| PR-4 | The world scrolls in all four directions and is rather big. | ✅ verified in headless Chrome (D19) |
| PR-5 | Listed side by side with the existing games in the Side Quest Project launcher. | ✅ verified in headless Chrome (D19) |
| TR-1 | Runs in any modern browser; tested in Chrome. | ✅ Chrome (headless, desktop + touch emulation); Safari / iOS untested |
| TR-2 | Minimal dependencies (D1: none). | ✅ verified in headless Chrome (D19) |

Process rules from the owner (apply to all work): implement several reasonable options behind flags or pick one; document
assumptions and decisions (`DECISIONS.md`); keep this file current; iterate fast and commit often; Opus plans and verifies,
Sonnet implements, Haiku looks up docs; never ask the owner questions.

## 3. Functional requirements

### 3.1 World
| ID | Requirement | Status |
|----|-------------|--------|
| W-1 | Top-down tile world, default **256 × 256 tiles** (flag `worldSize`: 128 / 256 / 512), generated from a seed (flag `seed`), the same every time for the same seed. | ✅ verified in headless Chrome (D19) |
| W-2 | The camera follows the miner and scrolls in all four directions; only visible tiles are drawn. Flag `camera`: `deadzone` (default, the camera only moves when the miner leaves a central box) or `center` (always centred). | ✅ verified in headless Chrome (D19) |
| W-3 | The **town** (surface camp with the shop and the start point) sits at the centre of the world. Rock gets harder and gems rarer and more valuable with distance from town, in rings: **dirt → stone → granite → obsidian**. The world edge is unbreakable bedrock. | ✅ verified in headless Chrome (D19) |
| W-4 | Gems embedded in rock: quartz, amethyst, topaz, emerald, sapphire, ruby, diamond (rarest), with value and rarity rising in that order and deeper rings favouring better gems. | ✅ verified in headless Chrome (D19) |
| W-5 | Exactly one **Diamond of Your Dreams** is placed in a sealed obsidian chamber in the outer ring, far from town. | ✅ verified in headless Chrome (D19) |
| W-6 | **Treasure chests** are scattered through the mine. Some guarantee a hatchet (one stone hatchet within the dirt ring near town, one steel hatchet in the stone/granite rings); others hold coins or gems. | ✅ verified in headless Chrome (D19) |
| W-7 | Fog of war (flag `fog`, default on): unexplored tiles are dark; the miner's lamp reveals a radius around them, and revealed tiles stay visible. | ✅ verified in headless Chrome (D19) |
| W-8 | A minimap (toggle **M** / minimap button) shows the explored area, town, and the miner's position. | ✅ verified in headless Chrome (D19) |

### 3.2 Mining and hatchets
| ID | Requirement | Status |
|----|-------------|--------|
| M-1 | Movement is tile-based. Pushing toward an open tile walks there; pushing toward rock mines it. Holding the direction keeps mining; mining time depends on rock hardness and hatchet power. | ✅ verified in headless Chrome (D19) |
| M-2 | Hatchets: **Wood** (dirt, stone), **Stone** (+granite), **Steel** (+obsidian), **Gem** (fastest; the only one that cuts the dream chamber's crystal wall). Each tier digs faster than the previous one. | ✅ verified in headless Chrome (D19) |
| M-3 | Rock harder than the current hatchet can cut shows a "too hard" hint and can't be mined. | ✅ verified in headless Chrome (D19) |
| M-4 | The player owns a set of hatchets and always uses the best one (no manual switching needed). | ✅ verified in headless Chrome (D19) |
| M-5 | Hatchet durability: flag `durability` (default off). When on, hatchets wear down with each block mined and break at 0; the wooden hatchet never breaks, so the player can't get stuck. | ✅ verified in headless Chrome (D19) |
| M-6 | Mining a gem tile adds that gem to the backpack. | ✅ verified in headless Chrome (D19) |

### 3.3 Town, shop and economy
| ID | Requirement | Status |
|----|-------------|--------|
| E-1 | In town, **E** / Enter or the touch **Shop** button opens the shop; stepping onto the shop tile shows a prompt ("press E" / "tap Shop") instead of opening it, so walking through town never pops it up (D21). The shop sells gems (one or all) for coins, sells hatchets (Stone, Steel, Gem) and shows their prices and what they can cut. A hatchet below your best is not sold, and one found in a chest pays half its price instead, unless `durability=1` makes it a useful spare (D23). | ✅ verified in headless Chrome (D28): prompt on keyboard and touch, E opens, "Not needed" row |
| E-2 | Prices are tuned so a player who mines steadily can buy the next hatchet roughly every few minutes, and finding a hatchet in a chest is a real shortcut. | 🚧 tuned with tools/sim.mjs (D12, D20); not yet played by a human |
| E-3 | The Diamond of Your Dreams cannot be sold. | ✅ verified in headless Chrome (D19) |

### 3.4 Goal, saving and scores
| ID | Requirement | Status |
|----|-------------|--------|
| G-1 | **Win:** pick up the Diamond of Your Dreams. A win screen shows play time, gems found, coins earned and blocks mined. | ✅ verified in headless Chrome (D19) |
| G-2 | No fail state (a relaxing game); the timer measures how fast you found the dream diamond. | ✅ verified in headless Chrome (D19) |
| G-3 | Progress is saved on the device automatically (localStorage, keys prefixed `gem-miner.`); **Continue** resumes and **New game** starts a fresh world. Storage failures never break the game. Continue resumes the saved world with the seed, size, fog and durability it was started with; `worldSize` / `seed` in the URL apply to New game, and New game asks for a second tap when it would replace a save (D25). | ✅ verified in headless Chrome (D28): saved-game title, second-press New game, URL-mismatch note, reload + Continue. Storage comes from the shared kit since D32; saved best times, language and a save written before D32 were checked in headless Chrome after it (save and quit, Continue, reload). |
| G-4 | The best completion times (top 5) are kept on the device and shown on the title and win screens. | ✅ verified (win on a crafted save, title list); top 5 per world size |
| G-5 | A "Back to games" link leads to the launcher (`../../`), and its `href` is `../../?lang=<current language>` (set on load and on every language switch) so the launcher opens in the player's language. | ✅ verified in headless Chrome (D19); the `?lang=` hand-back D37 (S-12): `backHref` in `src/i18n.js`, tested in `tests/i18n.test.js` |
| G-6 | Autosave every ~5 s, on page hide, on pause and on quit; the first save asks the browser for persistent storage (D15). Winning clears the save. | ✅ verified (reload + Continue, D19) |

### 3.5 Controls and platforms
| ID | Requirement | Status |
|----|-------------|--------|
| C-1 | Desktop: WASD / arrows to move and mine, **E** / Enter to use the shop, **M** minimap, **P** / Esc pause. | ✅ verified in headless Chrome (D19) |
| C-2 | Touch (like the sibling games): an on-screen D-pad (default, flag `touchScheme=dpad`, old name `touchControls` still accepted) or a floating joystick (`joystick`). A shop button appears in town. Shown automatically on touch devices (flag `touch`: auto/on/off). | ✅ verified with emulation (D-pad, joystick, touch=on/off); not on a real device |
| C-3 | No page scroll, zoom or text selection while playing; safe-area insets respected; works in portrait and landscape. | 🚧 touch-action/overscroll/gesture blocking and portrait + landscape verified in emulation; safe-area insets and iOS not tested |

### 3.6 Presentation
| ID | Requirement | Status |
|----|-------------|--------|
| P-1 | Procedural canvas graphics, no image files: each rock type has its own colour and texture, gems sparkle, the miner is a small figure with a helmet lamp. Crisp on high-DPI screens. | ✅ verified in headless Chrome (D19) |
| P-2 | HUD: coins, current hatchet, backpack gem counts, distance/direction hint toward town. | ✅ verified in headless Chrome (D19) |
| P-3 | Short WebAudio sounds for mining, gems, buying and winning (flag `sound`). | 🚧 WebAudio effects implemented; no console errors, but not audibly verified. Engine from the kit (`src/kit/audio.js`, D34), every sound pinned by `tests/audio-golden.test.js`; resumes after an iOS interruption |
| P-4 | Once the player owns the Gem hatchet, the HUD and minimap point to the Diamond of Your Dreams (D13). | ✅ verified (D19) |
| P-5 | English and Swedish: every player-facing text (title, shop, pause, minimap, win, HUD, hints, aria labels and tooltips) in both languages, numbers grouped per language. Language from `?lang=en|sv` (the launcher passes it), else the saved choice (`gem-miner.lang`), else the browser language, else English; an **EN / SV** switch on the title screen changes and remembers it. The game name stays "Gem Miner". | ✅ D29, D31 (language rules from the shared kit, one current language; title, switch, reloads, HUD, shop, pause and map compared before and after D31 in headless Chrome, both languages: identical); `tests/i18n.test.js`; Swedish title (with save and second-tap New game), HUD, shop buy/sell messages and pause checked in headless Chrome at 1000x760 and 390x844; the switch back to English keeps focus and is remembered. |

### First-run guide (root T-6)

| ID | Requirement | Status |
|----|-------------|--------|
| GU-1 | The first time the game is opened, a guide introduces its vital concepts: a few cards (icon, title, a short text, Skip / Back / Next / Got it), in English and Swedish, with touch wording on touch screens. It never shows again by itself once closed (until the guide's `version` is raised), and a **📖 Guide** button on the title and pause screens opens it again. While it is open no key or tap reaches the game. Built on the shared kit (`src/kit/guide.js`, `src/kit/guidedom.js`); the cards are in `src/guide.js`. | ✅ D38, D39; `tests/guide.test.js` (every card complete in both languages); the dialog itself is unit-tested at the root (`tests/kit-guide.test.js`); checked in headless Chrome (D39). 🚧 not tried on a real phone. |
| BS-1 | The game has a backstory, opened from its card on the launcher (root L-12, T-7): `story.json` (pages of text in English and Swedish over an animated scene; art in `story/`: `mine.svg` (the town and the rock below it, layer by layer)). After every recorded game the game saves the facts its story reads, `gem-miner.story` = `{ diamonds }`, so returning players get their own numbers and pages. | ✅ D40; `tests/scores.test.js` (the facts); the story is checked at the root (`npm run registry`, `tests/kit-story.test.js`) and every page was seen in headless Chrome (root D-29). 🚧 not tried on a real phone. |

### 3.7 Feature flags
URL query parameters, e.g. `?worldSize=128&camera=center`, defined in `src/flags.js` (parser from the shared kit, D35). Every flag, its values and the old names still accepted are listed in [`docs/FLAGS.md`](FLAGS.md).

## 4. Non-functional
| ID | Requirement | Status |
|----|-------------|--------|
| NF-1 | No build step, no dependencies; vanilla ES modules + Canvas 2D; relative URLs only so the game works at `games/gem-miner/` and on its own. | ✅ verified in headless Chrome (D19) |
| NF-2 | Pure game logic (world generation, mining, economy, saving) has no DOM access and is unit-tested with `node --test`. The modules that may touch the browser are listed in `package.json` (`"browserModules"`). | ✅ verified in headless Chrome (D19); `tests/purity.test.js` and the root `tests/conventions.test.js` (D30) |
| NF-3 | 60 fps on a mid-range phone at 512 × 512: tile storage is typed arrays, drawing is culled to the viewport. | 🚧 typed arrays, chunk cache (64 MB budget, D26), culling; at 512 in headless Chrome draw() p95 ≤ 2.5 ms, max 5.4 ms, also with 4x CPU throttling (D28); no real phone measured |
| NF-4 | The save file is small (fog and mined tiles stored compactly, e.g. as a diff from the seed) and versioned. | ✅ verified in headless Chrome (D19) |

## 5. Out of scope (for now)
Side-view gravity/ladders, enemies, oxygen/energy limits, multiplayer, online leaderboard, an offline service worker for this game.

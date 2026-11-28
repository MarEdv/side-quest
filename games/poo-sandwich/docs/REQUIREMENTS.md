# Poo Sandwich — Requirements

> Living document. **Must be updated in the same commit as any change to behaviour, scope, controls, flags or tech.**
> Status legend: ✅ implemented and verified · 🚧 implemented but not (fully) verified, or in progress · 📋 planned · ❌ retired

## 1. Vision

A very simple, single-player, comedic browser game. You are an ordinary office
worker trying to get through your work day. Your boss keeps throwing
(metaphorical) *poo sandwiches* at you — unpleasant surprise assignments. You
must finish your own tasks while either dodging the sandwiches or taking them on
and solving them.

## 2. Functional requirements

### 2.1 Core loop
| ID | Requirement | Status |
|----|-------------|--------|
| F1 | One player, one office level seen top-down on a single screen. | ✅ |
| F2 | The work day runs from 09:00 to 17:00, compressed into ~3 minutes of real time (configurable flag). | ✅ |
| F3 | The player has a to-do list of **regular tasks**: get coffee (coffee machine), fetch papers (printer), attend meeting (meeting room), file a report (own desk), etc. A task is completed by standing in the station's zone for a short time (progress ring). | ✅ |
| F4 | New regular tasks are added over the day; at most a handful are active at once. | ✅ |
| F5 | The **boss** wanders the office and periodically throws a **poo sandwich** projectile toward the player. | ✅ |
| F6 | If the sandwich misses, it splats on the floor and disappears (dodged). | ✅ |
| F7 | If it hits, the player receives a **poo task** (e.g. "Redo the TPS report", "Fix the printer for the CEO") with a deadline, to be solved at a station. See flag `poo` for variants. | ✅ |
| F8 | **Stress** meter 0–100. Rises when poo tasks expire, when regular tasks pile up, and slightly when hit. Drops a little when tasks are completed and when drinking coffee. | ✅ |
| F9 | Game over ("Burnout") when stress reaches 100. Win ("Survived the day") at 17:00. | ✅ |
| F10 | Score: points for regular tasks, more points for solved poo tasks, bonus for low stress at 17:00. Best score stored in `localStorage` (`poo-sandwich-best`). A run with `debug` on is never recorded and never shown as a new best; the game-over line says so. | ✅ D22: `src/best.js` (`judgeRun`), `tests/best.test.js`; storage through the shared kit. A best score saved before D22 is still read. |
| F11 | Difficulty ramps during the day (boss throws more often, sandwiches faster). | ✅ |
| F12 | Screens: title / how-to-play, playing, paused, game-over/win summary with restart. | ✅ |
| F13 | English and Swedish: every player-facing text (screens, how-to, canvas HUD, map labels, task names, floating texts, aria labels) in both languages. Language from `?lang=en|sv` (the launcher passes it), else the saved choice (`poo-sandwich-lang`), else the browser language, else English; an **EN / SV** switch on the title card changes and remembers it. The game name and the debug flags line stay as they are. | ✅ D19, D21 (language rules, `?lang=`/saved-choice handling and the switch come from the repo kit); `tests/i18n.test.js`; Swedish title, play, to-do list and game-over screens, `?lang=` memory and the switch checked in headless Chrome at 1000x700, 390x844 and 844x390. |
| F14 | The title card has a **Back to games** link (`Tillbaka till spelen`) after the Start button, styled as a secondary button. It is a normal link whose `href` is `../../?lang=<current language>`, set on load and on every language switch, so the launcher opens in the player's language. | ✅ S-12; `backHref` unit-tested in `tests/i18n.test.js`; checked in headless Chrome at 390x844 and 844x390 in Swedish (screenshots). |

### 2.2 Controls & platforms
| ID | Requirement | Status |
|----|-------------|--------|
| C1 | Desktop: arrow keys / WASD to move, P/Esc to pause. | ✅ |
| C2 | Mobile: touch controls (see flag `controls`). Playable in portrait and landscape. | 🚧 Implemented and verified in Chrome mobile emulation (CDP touch events: joystick drag moves the worker, `controls=tap` taps map to the right world point incl. letterboxing and safe-area insets) at 390x844, 844x390, 320x568; not yet tried on a real device. In portrait the world is only ~0.4x scale (see D17). |
| C3 | Canvas scales to fit the viewport while preserving aspect ratio; no page scroll/zoom while playing. HUD and world stay inside the safe area (notch / home indicator). | ✅ Verified at 390x844, 844x390 (with and without emulated iPhone safe-area insets), 320x568, 600x400, 1024x768, 1280x720. |
| C4 | Runs in any modern evergreen browser (Chrome, Firefox, Safari, Edge). Primary test target: Chrome desktop + Chrome mobile emulation. | 🚧 Verified in headless Chrome 157 (desktop + mobile emulation via CDP, gameplay frames); Safari, Firefox and real touch devices untested. |

### First-run guide (root T-6)

| ID | Requirement | Status |
|----|-------------|--------|
| GU-1 | The first time the game is opened, a guide introduces its vital concepts: a few cards (icon, title, a short text, Skip / Back / Next / Got it), in English and Swedish, with touch wording on touch screens. It never shows again by itself once closed (until the guide's `version` is raised), and a **📖 Guide** button on the title and pause screens opens it again. While it is open no key or tap reaches the game. Built on the shared kit (`src/kit/guide.js`, `src/kit/guidedom.js`); the cards are in `src/guide.js`. | ✅ D28, D29; `tests/guide.test.js` (every card complete in both languages); the dialog itself is unit-tested at the root (`tests/kit-guide.test.js`); checked in headless Chrome (D29). 🚧 not tried on a real phone. |
| BS-1 | The game has a backstory, opened from its card on the launcher (root L-12, T-7): `story.json` (pages of text in English and Swedish over an animated scene; art in `story/`: `office.svg`). After every recorded game the game saves the facts its story reads, `poo-sandwich-story` = `{ days, wins, best }`, so returning players get their own numbers and pages. | ✅ D30; `tests/best.test.js` (the facts); the story is checked at the root (`npm run registry`, `tests/kit-story.test.js`) and every page was seen in headless Chrome (root D-29). 🚧 not tried on a real phone. |

### 2.3 Feature flags
Selectable via URL query string (e.g. `?controls=joystick&poo=choice`), defined in `src/flags.js` (parser from the shared kit, D24). All four flags (`controls`, `poo`, `dayLength`, `debug`) are implemented (✅); every flag, its values and the old names still accepted are listed in [`docs/FLAGS.md`](FLAGS.md).

## 3. Non-functional requirements
| ID | Requirement |
|----|-------------|
| N1 | Zero runtime dependencies. Vanilla JS (ES modules), HTML5 Canvas 2D, CSS. No build step. |
| N2 | Dev/test tooling limited to what ships with Node (≥ 20): `node --test` for unit tests of pure logic. |
| N3 | Graphics drawn procedurally (shapes + emoji) — no external asset files required. |
| N4 | 60 fps target on mid-range phones; frame-rate independent updates (delta time). |
| N5 | Deployed to GitHub Pages via GitHub Actions on every push to `main`. |
| N6 | Accessible basics: readable font sizes, pause on tab blur, no flashing. |

## 4. Out of scope (for now)
Sound/music, multiplayer, multiple levels, online leaderboards, i18n.

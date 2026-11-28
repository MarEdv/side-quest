# Train Attendant — Requirements

> **Living document.** Every change to gameplay, controls, flags, tech or scope updates this file **in the same commit**
> (see `../CLAUDE.md`). IDs are stable; retire rows with ❌ instead of deleting or reusing them.
> Status legend: ✅ implemented and verified · 🚧 implemented but not (fully) verified, or in progress · 📋 planned · ❌ retired

## 1. Vision
A small single-player browser game. You are the attendant on a passenger train. Walk the aisle, check tickets, serve
coffee and snacks and keep the passengers calm from the first station to the last, while the train manager radios you
side quests: pick up the passengers of a broken-down train, calm a panicking traveller, save someone's connection,
find a lost bag, help a sick passenger.

## 2. Owner requirements
| ID | Requirement | Status |
|----|-------------|--------|
| PR-1 | Game called **"Train Attendant"**, one player. | 🚧 |
| PR-2 | The player is a train attendant who manages a train full of passengers. | 🚧 |
| PR-3 | The player is given side quests during the trip, such as saving passengers from another broken-down train, handling stressed passengers and managing connections for passengers. | 🚧 |
| PR-4 | Listed side by side with the existing games in the Side Quest Project launcher. | ✅ |
| TR-1 | Runs in any modern browser; tested in Chrome. | 🚧 |
| TR-2 | Minimal dependencies (D1: none). | ✅ |

Process rules from the owner (apply to all work): implement several reasonable options behind flags or pick one; document
assumptions and decisions (`DECISIONS.md`); keep this file current; iterate fast and commit often; Opus plans and verifies,
Sonnet implements, Haiku looks up docs; never ask the owner questions.

## 3. Functional requirements

### 3.1 Train and trip
| ID | Requirement | Status |
|----|-------------|--------|
| T-1 | The train is seen from above: a cab at the front (right), then passenger cars with a café car in the middle. Default 3 passenger cars + café (flag `cars`: 2/3/4 passenger cars). Each passenger car has 5 seat rows of 4 seats (2 each side of the aisle) and a vestibule with standing room at each end. | 🚧 |
| T-2 | A trip runs through a route of fictional stations (flag `trip`: `short` 4 stations, `normal` 6, `long` 8). The train travels between stations (`short` 45 s, `normal` 60 s, `long` 70 s of game time per leg) and dwells 8 s at each station. The trip ends on arrival at the last station. | 🚧 |
| T-3 | At each station passengers whose destination it is leave and new passengers board; boarders take a free seat, or stand in a vestibule when the train is full. Standing passengers get stressed faster. | 🚧 |
| T-4 | The train has a **delay** (seconds late), shown in the HUD. Side quests can add delay (a rescue stop); each station dwell wins back up to 5 s. Delay makes every passenger a little more stressed and decides whether a connection can be held (Q-3). | 🚧 |
| T-5 | Outside the windows the landscape scrolls while the train moves; a platform with the station name appears at stations. | ✅ |

### 3.2 Passengers
| ID | Requirement | Status |
|----|-------------|--------|
| P-1 | Each passenger has a seat (or a standing spot), a destination station, a **stress** level 0–100 shown by colour (green → amber → red), and at most one **need** shown as a bubble icon. | 🚧 |
| P-2 | Needs: 🎫 **ticket** (every boarder, once, soon after boarding), ☕ **coffee** and 🥪 **snack** (bring the item from the café counter), ❓ **question** (answer by holding the action). An unmet need raises stress; meeting it lowers stress and scores points. The first coffee / snack / question comes soon after the ticket check (or after a rescued passenger is seated): 15–60 s on easy, 12–55 s on normal, 10–45 s on hard; later ones 120–200 / 80–130 / 60–110 s apart (×1.5 on `long` trips), so there is steady work from the first minute (D39). | 🚧 |
| P-3 | A passenger whose stress reaches 100 files a **complaint** (score penalty, shown in the HUD); their stress drops back to 45. A ticket or seat need stays; a coffee, snack or question is given up (its points are lost). (Changed in D39: stress used to drop to 60 and every need stayed, so one late need could complain again every ~20 s.) | 🚧 |
| P-4 | Stress model (flag `stress`): `solo` (default, each passenger on their own) or `contagious` (very stressed passengers raise the stress of their neighbours in the same car). | 🚧 |
| P-5 | A passenger who leaves the train calm (stress under 30) scores a small bonus; one who leaves with an unchecked ticket loses the fare. | 🚧 |

### 3.3 The attendant
| ID | Requirement | Status |
|----|-------------|--------|
| A-1 | The attendant walks along the aisle through the whole train (doors between cars open automatically). The camera follows; a **train strip** at the top of the screen shows every car, the attendant and a dot per open need, so the player knows where to go. | ✅ |
| A-2 | The action serves the most urgent passenger in reach: checks a ticket (hold 0.6 s), answers a question (hold 1.2 s), hands over a carried coffee or snack (instant) or quest item. A progress ring shows a hold. | ✅ |
| A-3 | The attendant carries at most one item. At the **café counter** the action opens a small picker (☕ coffee, 🥪 snack, 💧 water; or put the item back) without pausing the game. Picking up the first-aid kit or the lost bag with something already in hand is refused with a "Hands full" toast (D32). | ✅ |
| A-4 | The attendant can **lead** passengers: the action on a passenger who needs a seat makes them follow; the action at a row with a free seat seats the first follower there. Up to 4 followers at once. | ✅ |

### 3.4 Side quests
| ID | Requirement | Status |
|----|-------------|--------|
| Q-1 | The train manager radios a side-quest **offer** every 30–45 s of travel (seeded). Flag `quests`: `offer` (default; Accept / Decline, an ignored offer expires after 15 s) or `assign` (every offer is accepted automatically). At most 2 quests are active at once; no offer arrives while 2 are active. Active quests are listed in the HUD with their goal and deadline. | 🚧 |
| Q-2 | **Rescue** 🚨: a train has broken down ahead. If accepted, the train stops beside it in the middle of the next leg for 10 s (+20 s delay); 4–8 stranded passengers (stress 45) board through the front vestibule. Goal: lead every rescued passenger to a seat before the next station. They have no ticket to check. If no seat is free when the stop is due it is called off (no stop, no delay, the quest is cancelled); a trip can hold several rescues, one at a time (D27). | 🚧 |
| Q-3 | **Connection** 🔁: a named passenger must catch a connection at a station 1–3 stops ahead. Goal, before that station: radio the connection from the **cab** (hold 1.5 s) and then tell the passenger the platform (action). If the train is more than 45 s late when you radio, the connection is gone and the passenger is rebooked (half reward). | 🚧 |
| Q-4 | **Nervous passenger** 😰: a named passenger panics (stress 80, rising 3× as fast). Goal: talk to them 3 times (hold 1.5 s each, at least 6 s apart) before their stress reaches 100 or they reach their station (never chosen while their ticket is unchecked, D25); bringing them 💧 water counts as one talk. | 🚧 |
| Q-5 | **Lost bag** 🧳: a named passenger lost a bag somewhere on the train. The bag lies in a random spot of a random car; it is seen (and can be picked up) only when the attendant is in that car. The train strip marks that car with an outline and a 🧳 at its top, never the bag's position; the goal text names the car. Goal: pick it up and hand it over before the owner's station. | 🚧 |
| Q-6 | **Sick passenger** 🤒: fetch the first-aid kit 🩹 from the cab and bring it to the passenger within 45 s. | 🚧 |
| Q-7 | A completed quest scores its reward and calms the passengers involved; a failed one (deadline passed, passenger left, complaint for a nervous passenger) costs points. Declining costs nothing. | 🚧 |

### 3.5 Score and end of trip
| ID | Requirement | Status |
|----|-------------|--------|
| S-1 | Points: tickets, served needs, quest rewards, calm arrivals; minus complaints, lost fares and failed quests. The HUD shows the score, the next station with its countdown, the delay and the complaints. | ✅ |
| S-2 | End of trip screen: score, a 1–5 star rating, passengers carried, share of calm arrivals, complaints, quests done / failed / declined. | ✅ |
| S-3 | The 5 best scores per trip length are kept on the device (localStorage, keys prefixed `train-attendant.`) and shown on the title and end screens. Storage failures never break the game; when the scores cannot be kept, the end screen says "Not saved on this device" (D35). Runs with `debug` on are not recorded. | ✅ |
| S-4 | No fail state: a trip always reaches the last station. | 🚧 |
| S-5 | Difficulty (flag `difficulty`: `easy`/`normal`/`hard`) scales how many passengers board, how soon and how often needs appear and how fast stress rises (numbers in `DECISIONS.md` D39). The boarding share is for 3 cars; with 2 or 4 cars it is multiplied by (3 / cars)^0.5, as one attendant serves the whole train. | 🚧 |

### 3.6 Controls and platforms
| ID | Requirement | Status |
|----|-------------|--------|
| C-1 | Desktop: ←/→ or A/D walk, **Space** / **E** action (hold for timed actions), **1/2/3** pick at the café (0 or Backspace puts the item back), **Y**/**N** accept / decline an offer, **P** / Esc pause. | ✅ |
| C-2 | Touch: ◀ ▶ buttons bottom left, a large action button bottom right (hold works), on-screen Accept / Decline and café buttons, a pause button (reacts on pointerdown, so it works while a finger holds the walk pad, D26; key hints such as Y / N are hidden, D33). Shown automatically on touch devices (flag `touch`: auto/on/off). Multi-touch: walking and the action at the same time. | 🚧 |
| C-3 | No page scroll, zoom or text selection while playing; works in landscape and portrait (portrait shows a shorter slice of the train). Losing focus or hiding the page pauses the game. | 🚧 |

### 3.7 Presentation and platform
| ID | Requirement | Status |
|----|-------------|--------|
| V-1 | Procedural Canvas 2D graphics, no image files: cars, seats, passengers coloured by stress, need bubbles (emoji), the attendant in a cap; crisp on high-DPI screens. | ✅ |
| V-2 | Short WebAudio sounds (kit `audio.js`): served, complaint, radio offer, station chime, quest done, quest failed (flag `sound`). | 🚧 |
| V-3 | English and Swedish: EN / SV switch on the title screen, `?lang=` from the launcher, the kit's language rules (`kit/lang.js`, `kit/langdom.js`). Station names stay as they are. | ✅ |
| V-4 | The title screen has a "Back to games" link to `../../?lang=<current language>` (root T-5). The page shell follows the shared shape (root T-4); with `debug` on the state is on `window.__game`. | ✅ |
| V-5 | Pure game logic (no DOM) in modules tested with `node --test`; the browser modules are listed in `package.json`; root conventions check passes. | ✅ |
| V-6 | A balance bot (`tools/sim.mjs`) plays trips with several strategies (idle, sloppy, good) over many seeds; the tuning keeps idle play at 1 star and good play at 4–5 stars. Since D38 / D39 the good bot plans a few jobs ahead like a skilled player and the targets are: idle 1 star everywhere; good about 5 on easy, 4 on normal (with a few complaints), 3–4 on hard; sloppy about 3 / 2–3 / 1–2. The sim also measures the pace (non-ticket needs per minute, idle stretches); `tests/balance.test.js` guards stars, complaints, quests and pace on fixed seeds. | ✅ |

### First-run guide (root T-6)

| ID | Requirement | Status |
|----|-------------|--------|
| GU-1 | The first time the game is opened, a guide introduces its vital concepts: a few cards (icon, title, a short text, Skip / Back / Next / Got it), in English and Swedish, with touch wording on touch screens. It never shows again by itself once closed (until the guide's `version` is raised), and a **📖 Guide** button on the title and pause screens opens it again. While it is open no key or tap reaches the game. Built on the shared kit (`src/kit/guide.js`, `src/kit/guidedom.js`); the cards are in `src/guide.js`. | ✅ D41, D42; `tests/guide.test.js` (every card complete in both languages); the dialog itself is unit-tested at the root (`tests/kit-guide.test.js`); checked in headless Chrome (D42). 🚧 not tried on a real phone. |
| BS-1 | The game has a backstory, opened from its card on the launcher (root L-12, T-7): `story.json` (pages of text in English and Swedish over an animated scene; art in `story/`: `carriage.svg` (a layer with see-through windows) over `landscape.svg` (countryside that repeats every 400 units, so the `travel` animation slides it past the windows)). After every recorded game the game saves the facts its story reads, `train-attendant.story` = `{ trips, best, stars }`, so returning players get their own numbers and pages. | ✅ D43; `tests/scores.test.js` (the test that lists the stored keys now expects `train-attendant.story` too) (the facts); the story is checked at the root (`npm run registry`, `tests/kit-story.test.js`) and every page was seen in headless Chrome (root D-29). 🚧 not tried on a real phone. |

### 3.8 Status notes
- **Browser layer built (D16..D22) and driven in headless Google Chrome (D23 lists what was and was not checked).** ✅ rows
  were seen working there: T-5 (landscape scrolls only while the train moves, platform and station sign at a dwell, the
  broken-down train beside the line during a rescue stop), A-1 (camera, train strip), A-2 (ticket hold with the progress
  ring, handing over a coffee), A-3 (picker with key 1 and by tapping the action button), A-4 (leading rescued passengers and
  seating one), S-1/S-2/S-3 (HUD, end screen, a real non-debug short trip stored and listed on the title), V-1 (1280x800,
  390x844 and 844x390 at DPR 2), V-3 (EN/SV title and HUD, back link follows the switch), V-4 (`window.__game` only with debug), C-1 (every key: ←/→, A/D, Space, E, 1/2/3/0/Backspace, Y/N, P, Esc).
- **Still 🚧:** C-2 (walk pad, sliding and action by emulated touch events, two fingers at once; the Accept / Decline and
  café buttons only through dispatched `pointerdown` events, no real finger, no real phone), C-3 (pause on blur and on hidden was checked with dispatched events, not a real focus loss; no
  real iOS or Android gesture check), V-2 (sounds are called without errors but nobody listened), TR-1 (headless Chrome only).
- **Verified by Opus (D24, 2026-11-19):** PR-4 (the 4th launcher card in EN and SV, at the root and under `/side-quest/`,
  opens the game with `?lang=`), S-3 storage failure (headless Chrome with a throwing and with a blocked `localStorage`: the
  game plays and the end screen shows).
- Pure logic rows (P-*, T-1..T-4, Q-*, S-4, S-5) stay 🚧 as before: unit-tested and exercised in play, but not each verified
  by hand in the browser.
- Numbers that differ from or add to the text above are listed in `DECISIONS.md` D10..D15 (trip length, the 20 s rescue
  delay, random slips, nervous passengers have no other needs, the `seat` need, stars from score / potential); the current
  balance numbers (boarding, need gaps, stress, star cut-offs) are in D39, which supersedes those of D11 and D14.

## 4. Out of scope (for now)
- Offline play / service worker and install as an app (same as Gem Miner and Poo Sandwich; root `docs/STREAMLINING.md` S-17).
- Saving a trip in progress (a trip lasts about 4–9 minutes).
- Real railway networks, timetables or station names.

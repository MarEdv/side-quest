# The Dangerous Forest — Requirements

> **Living document.** Every change to gameplay, controls, flags, tech or scope updates this file **in the same commit**
> (see `../CLAUDE.md`). IDs are stable; retire rows with ❌ instead of deleting or reusing them.
> Status legend: ✅ implemented and verified · 🚧 implemented but not (fully) verified, or in progress · 📋 planned · ❌ retired

## 1. Vision
A small single-player browser game, seen from the side. A camp at the edge of a dark forest: a smith's hut and the
entrance to an old mine. By day you dig in the mine for gems and ore and chop wood at the forest edge; the smith turns
what you bring into better pickaxes, weapons and armour. When the sun sets the zombies that sleep in the treetops wake
up, the smith rolls a big stone over the mine entrance, and you fight them on the forest floor until dawn. Somewhere at
the bottom of the mine lies a sealed **prize room** full of treasure; reaching it wins the game.

## 2. Owner requirements
| ID | Requirement | Status |
|----|-------------|--------|
| PR-1 | Game called **"The Dangerous Forest"**, one player. | ✅ D12; title screen and page seen in headless Chrome; D17 re-checked EN and SV |
| PR-2 | The player is in a forest and can go into a mine. | ✅ W-1, W-2; D13; forest and mine seen in headless Chrome |
| PR-3 | The player can mine for valuable gems. | ✅ MI-1..MI-5; an amethyst dug by a real key hold ended in the pack, with sparks and the HUD chip |
| PR-4 | The player has to watch out for zombies and fight them. | ✅ NI-1..NI-6; zombies fought with Space in headless Chrome (D16); D17: a real-time night fought by key events without debug |
| PR-5 | The zombies live in the trees and jump down during the night. | ✅ NI-1; eyes in the treetops, then the jump down, seen frame by frame (D17) |
| PR-6 | The player can create things at the smith's from what they gathered in the mine and the forest. | ✅ SM-1..SM-4; the smith panel made a stone pickaxe from the chest; D17: ladders, a potion and the vault key made by clicks in the panel |
| PR-7 | When the zombies come, the smith pushes a large stone over the mine entrance. | ✅ DN-3; D17: the smith walks to the stone, pushes it over the entrance at nightfall and away at dawn, seen |
| PR-8 | During the day the player is in the mine. | ✅ DN-1, DN-2; D16 |
| PR-9 | During the night the player fights zombies. | ✅ DN-4, NI-1..NI-6; D16 |
| PR-10 | Tools and weapons can be upgraded at the smith's. | ✅ SM-2; a pickaxe tier made at the smith and shown in the HUD; the other tiers are the same code path |
| PR-11 | There is a prize room in the mine with tons of valuable items. | ✅ PZ-1..PZ-3; the prize room seen with and without fog; D17: the whole hoard lights up when it is found, and the full win path was played |
| PR-12 | Listed side by side with the existing games in the Side Quest Project launcher. | ✅ D17: the sixth card on the launcher in EN and SV (390x844 and 1280x800) opens the game with `?lang=` in that language; Back to games returns to it |
| TR-1 | Runs in any modern browser; tested in Chrome. | 🚧 headless Google Chrome 158 only (D16, D17): no Safari, Firefox or real phone |
| TR-2 | Minimal dependencies (D1: none). | ✅ D1: no dependencies (`package.json` has none); the root conventions check passes (D17) |

Process rules from the owner (apply to all work): implement several reasonable options behind flags or pick one; document
assumptions and decisions (`DECISIONS.md`); keep this file current; iterate fast and commit often; Opus plans and verifies,
Sonnet implements, Haiku looks up docs; never ask the owner questions.

## 3. Functional requirements

> **Status (2026-11-22):** the pure logic is unit-tested (D10, D11) and the browser layer (D12..D16) was driven in headless
> Google Chrome; ✅ rows were seen working there, 🚧 rows are implemented but only partly seen (each says what is missing). See 3.11.
> An independent verification (D17) re-checked every row in Chrome, fixed what it found and updated the statuses.

### 3.1 World
| ID | Requirement | Status |
|----|-------------|--------|
| W-1 | Side view. The surface is a strip of forest, 96 tiles wide, with the **camp** in the middle: the smith's hut and the mine entrance. Trees stand along the forest floor on both sides of the camp; the world edges are thick forest that cannot be passed. | ✅ camp in the middle, trees both sides, a dark wall of forest at the world edges, seen; walking into the edge was not tried (the clamp is unit-tested) |
| W-2 | Below the surface is the **mine**, 96 × 72 tiles, generated from the seed (same seed, same mine). It is reached only through the mine entrance next to the smith's hut (the forest floor itself cannot be dug). The entrance shaft has a ladder down to a small starting cave. | ✅ the shaft with its ladder and the starting cave seen |
| W-3 | The mine has four layers, harder with depth: **soil** (rows 1–14), **stone** (15–30), **slate** (31–48), **basalt** (49–66); below them the sealed vault (PZ-1) and unbreakable bedrock. Natural caves and tunnels run through every layer. | ✅ soil, stone, slate and basalt looks seen at several depths |
| W-4 | Ores and gems sit in the rock: iron ore (stone and deeper), and six gems with rising value and rarity: amethyst, topaz, emerald, sapphire, ruby, diamond. Deeper layers favour better gems; diamonds only in basalt. | ✅ iron and all six gems seen drawn in the rock |
| W-5 | The camera follows the player and is limited to the world; only visible tiles are drawn. | ✅ camera follows and clamps at the world edge, only visible tiles drawn; seen on 1280x800, 390x844 and 844x390 |

### 3.2 Day and night
| ID | Requirement | Status |
|----|-------------|--------|
| DN-1 | Time runs in days. A day lasts 150 s, a night 90 s (flag `cycle`: `normal`, or `short` with 60 s / 40 s). The HUD shows the day number and a sun/moon clock. Pausing stops time. | ✅ day number, sun/moon clock and phase time in the HUD; `cycle=short` run in real time |
| DN-2 | The game starts on the morning of day 1 at the camp. By day the zombies sleep in the treetops (no fighting); the forest floor is safe and the mine is open. | ✅ day surface seen; the zombies sleep |
| DN-3 | **Dusk** starts 20 s before night: the sky reddens, a bell rings at the smith's, a toast says "Dusk: get out of the mine!", and glowing eyes show in the trees. When night falls the smith pushes the **big stone** over the mine entrance (animated); at dawn he rolls it away again. | ✅ reddening sky, toast, eyes and the stone seen; D17: the smith pushes the stone both ways; the bell was not heard |
| DN-4 | At night the player is on the forest floor and fights. If they are still in the mine when night falls (flag `nightfall`): `lockin` (default) shuts them in, the night passes in fast motion without zombies and without zombie loot; `pullout` makes the smith haul them up to the camp just before he closes the mine. | ✅ `lockin` seen (fast night, overlay, dawn); D17: `pullout` seen: in the mine at nightfall, hauled to the camp, the pack stored, toast |
| DN-5 | At dawn the remaining zombies climb back into the trees, the stone rolls away, the day counter rises and the game is saved (S-2). | ✅ a real `cycle=short` run reached day 2, wrote the save and offered Continue (day 2); D17: a second real run (no debug) from morning through dusk and night to dawn, health refilled, save of day 2; zombies walking back to their trees seen |

### 3.3 Mining (by day)
| ID | Requirement | Status |
|----|-------------|--------|
| MI-1 | In the mine the player moves tile by tile: walk left/right, fall when there is nothing below, climb up and down (MI-3). Pushing towards a solid tile (left, right, down, or up while climbing) digs it; holding keeps digging. | ✅ walking, digging sideways and down, climbing with W and S seen by real key events; D17: an 8-tile fall by a real D press (-40, toast) and `climb=ladders` (no climbing without a ladder, L then W up a dug shaft) |
| MI-2 | Digging time depends on the rock and the pickaxe. Pickaxes: **wood** (soil), **stone** (+stone), **iron** (+slate), **gem** (+basalt, the fastest). Rock too hard for the current pickaxe shows a "too hard" hint. The best pickaxe owned is used. | ✅ the too-hard hint and digging soil (wood) and the vault door (gem pickaxe) seen; the times per tier are unit-tested |
| MI-3 | Climbing (flag `climb`): `walls` (default) lets the player climb wherever a solid tile is directly beside them or there is a ladder; `ladders` only on ladders. Ladders are placed with a key/button (the smith makes them from wood); the entrance shaft always has one. | ✅ climbing the walls seen; D17: with `climb=ladders` W does nothing in a dug shaft, ladders made at the smith, placed with L and by the touch Ladder button, and climbed |
| MI-4 | Digging a gem or ore tile puts it in the backpack. Falling more than 4 tiles costs health. | ✅ a dug amethyst went into the pack; D17: fall damage seen in Chrome |
| MI-5 | **Back to camp** (R / a button): by day, after holding still for 2 s, the smith's rope pulls the player back up to the camp, so the player can never get stuck. | ✅ R held 2 s: countdown chip, then back at the camp with the pack stored |
| MI-6 | Darkness in the mine (flag `fog`, default on): the lantern lights a radius around the player (bigger with a better lantern); tiles seen once stay dimly visible. | ✅ lantern circle with soft edge, seen tiles dim, unseen black; `fog=0` shows everything |

### 3.4 The forest (by day)
| ID | Requirement | Status |
|----|-------------|--------|
| FO-1 | On the forest floor the player walks freely and can jump (continuous movement, not tiles). | ✅ walking and jumping (key and touch) seen |
| FO-2 | Hitting a tree by day chops it: 3 hits give wood and leave a stump. At dusk every stump grows back into a full tree (the forest heals itself), so chopping never thins out the night. | ✅ three Space hits left a stump; D17: three J presses chopped a tree and it stood again at dusk |
| FO-3 | Mushrooms grow on the forest floor and can be picked by day (a few per day); the smith brews them into healing potions. | ✅ a mushroom was picked up; D17: a potion brewed from 3 mushrooms in the smith panel, then drunk with Q (40 to 90) |

### 3.5 Night and zombies
| ID | Requirement | Status |
|----|-------------|--------|
| NI-1 | At night zombies wake in the treetops: a zombie shows as glowing eyes in a tree for ~1.5 s, then **jumps down**. Landing on the player hurts. Every tree holds zombies (stumps have grown back by dusk, FO-2). | ✅ eyes in the canopy, then the zombie drops (landing damage not singled out) |
| NI-2 | Each night brings more zombies than the one before (and the flag `difficulty` scales count and damage). Three kinds: **walker** (slow), **runner** (fast, weak) from night 2, **brute** (slow, strong, drops a glowing heart) from night 3. | ✅ walkers seen; D17: runners (smaller, red) and brutes (big, glowing chest) seen on night 3, a brute killed and its heart dropped; counts per night unit-tested and in the bots |
| NI-3 | Zombies walk towards the player and hit when they reach them, with a short wind-up the player can see. | ✅ raised arms before the blow, health dropped on a hit |
| NI-4 | The player attacks in the direction they face (Space / a button). The weapon sets damage and reach: **fists**, **club**, **iron sword**, **gem sword**. A hit pushes the zombie back. Killed zombies drop zombie teeth (brutes also a glowing heart), picked up by walking over them. | ✅ iron sword swing killed a zombie: smoke, teeth on the ground; D17: a brute's teeth and heart on the ground |
| NI-5 | The player has health (hearts) shown in the HUD; armour (**bark**, **iron**, **gem**) reduces damage. A potion (Q / a button) heals. Health refills at dawn. | ✅ health bar in the HUD, Q healed 50, health full at dawn; armour tiers unit-tested |
| NI-6 | At 0 health (flag `death`): `soft` (default) the player faints, loses half of what they carry (not what is stored at the smith's) and wakes at the camp at dawn; `hard` ends the game ("The forest won"), the score so far counts. | ✅ `death=hard` ended on "The forest won"; D17: the soft faint seen (lying by the hut, overlay, half the pack lost, the chest kept, awake at dawn with full health), also in a real run |

### 3.6 The smith
| ID | Requirement | Status |
|----|-------------|--------|
| SM-1 | At the camp, E / a button opens the smith's (standing next to the hut). Everything the player carries is put in the smith's chest when they arrive at the camp; recipes use the chest. | ✅ E opens the panel next to the hut; arriving at the camp stored the pack |
| SM-2 | The smith makes, from wood, stone, iron ore, gems, zombie teeth and glowing hearts: pickaxe upgrades (stone, iron, gem), weapon upgrades (club, iron sword, gem sword), armour (bark, iron, gem), a better lantern (2 levels), ladders, healing potions, and the **vault key** (PZ-2). Each recipe shows its cost and what it does; ones you cannot afford yet are greyed out; tiers must be made in order. | ✅ every recipe with cost, description, status; greyed rows; tier lock text; Make works |
| SM-3 | Gems not spent at the smith's count towards the score (their value), so spending gems on upgrades is a trade-off. | ✅ the score chip counted the gems in the chest |
| SM-4 | The smith speaks a line now and then (the legend of the prize room on day 1, a hint for the next useful upgrade). | ✅ the legend line seen on day 1; the other lines are unit-tested |

### 3.7 The prize room and the goal
| ID | Requirement | Status |
|----|-------------|--------|
| PZ-1 | Under the basalt lies a sealed vault of unbreakable vault stone with one **vault door** at a seeded place. Behind it is the prize room: piles of gold coins, crowns, goblets, chests and gems, drawn as "tons of valuable items". | ✅ heaps of coins, chests, crowns, goblets and gems seen |
| PZ-2 | The vault door opens only with the vault key (made at the smith's: it needs a diamond, iron and zombie loot, so both the mine and the nights matter). Once the key is made, the HUD shows which way the door is. | ✅ D17: the key made with the Make button in the smith panel (diamond, iron, teeth and heart given by debug), the door chip shown, the door dug with S |
| PZ-3 | Stepping into the prize room wins: the treasure is added to the score and the end screen shows "You found the prize room!". | ✅ digging through the door into the room won: end screen "You found the prize room!" |

### 3.8 Score, saving and end
| ID | Requirement | Status |
|----|-------------|--------|
| S-1 | Score = value of the gems in the chest and backpack + zombies defeated × 10 + the prize room's treasure + a bonus for winning in few days. | ✅ score in the HUD (gems in the chest, 10 per zombie), treasure and bonus on the end screen |
| S-2 | The game saves itself at every dawn and when quitting to the title (localStorage, keys prefixed `the-dangerous-forest.`). The title screen offers **Continue** (day n) and **New game**. A finished game deletes the save; a New game replaces an older one at once (D17). | ✅ quit saved, dawn saved in a real run, Continue (day n) restored it, a finished game deleted it; D17: Continue after a page reload restored the quit position, New game deleted the old save |
| S-3 | End screen (won or "The forest won"): score, days, gems found, zombies defeated, deepest layer reached, best upgrade of each kind. | ✅ won and "The forest won" end screens with all stats and the best gear |
| S-4 | The 5 best scores are kept on the device and shown on the title and end screens. Storage failures never break the game; when the game cannot be kept, the title and end screens say so. Games with `debug` on are neither saved nor recorded. A game that scored 0 is not recorded either (D17). | ✅ a real death-hard run entered the list as #3; a debug run says it is not saved; D17: with localStorage blocked and with every write refused the title and end screens say so and play goes on; a 0-point run is not listed |

### 3.9 Controls and platforms
| ID | Requirement | Status |
|----|-------------|--------|
| K-1 | Desktop: ←/→ or A/D walk (and dig sideways), ↑/W jump / climb (and dig up), ↓/S climb down / dig down, Space or J attack / chop, E smith, L place ladder, Q potion, R back to camp, P / Esc pause. | ✅ arrows, W, A, S, Space, E, L, Q, R and P by real key events; D17: J, D and Esc too; Space held through a death no longer skips the end screen |
| K-2 | Touch: a D-pad bottom left; ⚔ (attack), ⬆ (jump), and context buttons (Smith at the camp, Ladder in the mine, Potion when hurt) bottom right; ⏸. Multi-touch (walk and attack at once). Shown automatically on touch devices (flag `touch`: auto/on/off); key hints hidden on touch. | 🚧 emulated touch only (D-pad incl. sliding from right to down, attack, multi-touch walk + attack, Jump on the surface, Smith, Ladder, Camp, ⏸ at 390x844 and 844x390, D17); no real finger |
| K-3 | No page scroll, zoom or text selection while playing; works in landscape and portrait. Losing focus or hiding the page pauses the game. | 🚧 pause on a real tab switch (the page hidden) seen (D17), on blur by a dispatched event; no real focus loss; no scroll or zoom tried on a real device |

### 3.10 Presentation and platform
| ID | Requirement | Status |
|----|-------------|--------|
| V-1 | Canvas 2D, no image files: procedural tiles, trees, the hut, the smith, the stone, the player, zombies, gems and the prize room; a sky that goes from day through dusk to night with a moon and stars. Crisp on high-DPI screens, 60 fps on a mid-range phone. | 🚧 everything is drawn with code and crisp at DPR 2; zombies dropping from the trees, the smith pushing the stone and the full prize room seen (D17); 60 fps on a mid-range phone unmeasured (headless ran at 60) |
| V-2 | HUD: day and clock, health, the backpack (counts), the current tools; toasts for events (dusk, night, dawn, items, hints). | ✅ day, clock, health, pack counts, tools, depth, recall, door chips and toasts seen |
| V-3 | Short WebAudio sounds (kit `audio.js`): dig, gem, chop, swing, hit, zombie drop, hurt, bell, stone rolling, craft, win (flag `sound`). | 🚧 the table plays after a real click without errors; nobody listened |
| V-4 | English and Swedish: EN / SV switch on the title screen, `?lang=` from the launcher, the kit's language rules. | ✅ title, smith panel, pause, HUD, toasts and end screen in EN and SV (D17) |
| V-5 | The title screen has a "Back to games" link to `../../?lang=<current language>` (root T-5). The page shell follows the shared shape (root T-4); with `debug` on the state is on `window.__game`. | ✅ the link follows the language switch and leads back to the launcher in that language (D17); `window.__game` exists only with debug |
| V-6 | Pure game logic (no DOM) in modules tested with `node --test`; the browser modules are listed in `package.json`; the root conventions check passes. | ✅ D8, D12; browser modules listed, root conventions check passes |
| V-7 | Balance bots (`tools/sim.mjs`) play many seeds: an idle bot never wins; a good bot reaches the prize room in about 5–7 days on `normal`; nights get harder for both. `tests/balance.test.js` guards it on fixed seeds. | ✅ D17: `node tools/sim.mjs --seeds 10` matches D11 (normal: idle 0/10, sloppy 9/10 on day 7.0, good 10/10 on day 5.5; health lost easy < normal < hard), and with `climb=ladders`, `nightfall=pullout`, `death=hard`; `tests/balance.test.js` guards it |

### First-run guide (root T-6)

| ID | Requirement | Status |
|----|-------------|--------|
| GU-1 | The first time the game is opened, a guide introduces its vital concepts: a few cards (icon, title, a short text, Skip / Back / Next / Got it), in English and Swedish, with touch wording on touch screens. It never shows again by itself once closed (until the guide's `version` is raised), and a **📖 Guide** button on the title and pause screens opens it again. While it is open no key or tap reaches the game. Built on the shared kit (`src/kit/guide.js`, `src/kit/guidedom.js`); the cards are in `src/guide.js`. | ✅ D18, D19; `tests/guide.test.js` (every card complete in both languages); the dialog itself is unit-tested at the root (`tests/kit-guide.test.js`); checked in headless Chrome (D19). 🚧 not tried on a real phone. |
| BS-1 | The game has a backstory, opened from its card on the launcher (root L-12, T-7): `story.json` (pages of text in English and Swedish over an animated scene; art in `story/`: `camp.svg` (the hut, the fire and the mine between the trees) and `stone.svg` (rolled over the mine with the `roll` animation)). After every recorded game the game saves the facts its story reads, `the-dangerous-forest.story` = `{ games, best, days, prizes }`, so returning players get their own numbers and pages. | ✅ D20; `tests/scores.test.js` (the facts); the story is checked at the root (`npm run registry`, `tests/kit-story.test.js`) and every page was seen in headless Chrome (root D-29). 🚧 not tried on a real phone. |

### 3.11 Status notes
- **Browser layer built (D12..D15) and driven in headless Google Chrome (D16 lists what was and was not checked).** Seen
  working at 1280x800, 390x844 (DPR 2, touch emulation) and 844x390: the title in EN and SV (Continue after a real dawn save,
  best scores), the day surface and camp, dusk with eyes, night with zombies dropping, winding up and dying, the stone, the
  smith's panel, mining at several depths with and without fog, the vault and the prize room, the win and "The forest won"
  end screens, a lock-in night, recall, chopping, mushrooms, potion, ladder, saving and continuing, a real death-hard run
  entering the best scores, and no console errors (apart from the browser's autoplay notice before the first click).
- **Still 🚧:** DN-4 (`pullout`), MI-1..MI-3 (falls, ladders, `climb=ladders`), FO-2 (regrow), FO-3 (potion brewing), NI-2
  (runners and brutes by eye), NI-6 (soft faint), PZ-2 (making the key), K-1 (J, D, Esc), K-2 and K-3 (no real device),
  V-1 (60 fps unmeasured), V-3 (nobody listened), V-7, PR-12 and TR-1/TR-2.
- Screenshots of the checks live outside the repo (the agent's scratch folder), by design.
- **Independent verification (D17, 2026-11-22).** Code review of every `src/`, `tests/` and `tools/` file, `npm test` here and at
  the root, `node tools/sim.mjs`, then headless Google Chrome 158 (HTTP cache off) at 1280x800, 390x844 (DPR 2, touch) and
  844x390, including a real-time `cycle=short` day, dusk, night and dawn without debug. Everything that was 🚧 above for a
  missing browser check was seen working and is now ✅ (DN-4 `pullout`, MI-1..MI-4 falls and `climb=ladders`, FO-2 regrow,
  FO-3 potion, NI-2 runners and brutes, NI-6 soft faint, PZ-2 the key made at the smith, K-1 J/D/Esc, V-7, PR-12, TR-2).
  The fixes, each with its commit in D17: (the end screen skipped by a held Space, the fainted player flashing all night,
  the smith not pushing the stone, the prize room hidden by the fog at the win, a New game keeping the old save, 0-point runs
  in the best scores, the title scrolling at 800 px and hiding its buttons on phones, no storage note on the title, the debug
  line over the HUD, a Swedish name).
- **Still 🚧 after D17:** K-2 and K-3 (emulated touch and a dispatched blur; no real phone or finger), V-1 (60 fps on a
  mid-range phone unmeasured), V-3 (nobody listened), TR-1 (headless Chrome only).

## 4. Out of scope (for now)
- Offline play / service worker and install as an app (same as the siblings; root `docs/STREAMLINING.md` S-17).
- Building or placing blocks other than ladders; multiplayer; a world map.
- Music (the kit plays short tones only, see D9).

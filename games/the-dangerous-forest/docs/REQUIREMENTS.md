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
| PR-1 | Game called **"The Dangerous Forest"**, one player. | 📋 |
| PR-2 | The player is in a forest and can go into a mine. | 📋 W-1, W-2 |
| PR-3 | The player can mine for valuable gems. | 📋 MI-1..MI-5 |
| PR-4 | The player has to watch out for zombies and fight them. | 📋 NI-1..NI-6 |
| PR-5 | The zombies live in the trees and jump down during the night. | 📋 NI-1 |
| PR-6 | The player can create things at the smith's from what they gathered in the mine and the forest. | 📋 SM-1..SM-4 |
| PR-7 | When the zombies come, the smith pushes a large stone over the mine entrance. | 📋 DN-3 |
| PR-8 | During the day the player is in the mine. | 📋 DN-1, DN-2 |
| PR-9 | During the night the player fights zombies. | 📋 DN-4, NI-1..NI-6 |
| PR-10 | Tools and weapons can be upgraded at the smith's. | 📋 SM-2 |
| PR-11 | There is a prize room in the mine with tons of valuable items. | 📋 PZ-1..PZ-3 |
| PR-12 | Listed side by side with the existing games in the Side Quest Project launcher. | 🚧 |
| TR-1 | Runs in any modern browser; tested in Chrome. | 📋 |
| TR-2 | Minimal dependencies (D1: none). | 🚧 |

Process rules from the owner (apply to all work): implement several reasonable options behind flags or pick one; document
assumptions and decisions (`DECISIONS.md`); keep this file current; iterate fast and commit often; Opus plans and verifies,
Sonnet implements, Haiku looks up docs; never ask the owner questions.

## 3. Functional requirements

> **Status so far (2026-11-22):** 🚧 on a row means its pure game logic is implemented and unit-tested (`src/world.js`, `cycle.js`,
> `mine.js`, `surface.js`, `zombies.js`, `smith.js`, `game.js`, `save.js`, texts in `i18n.js`, balance bots in `tools/`; numbers in D10, D11) but the browser layer (drawing, input,
> HUD, smith panel, sound, screens) is not built yet and nothing is verified in a browser, so nothing is ✅. W-5, K-*, V-1..V-3, V-5 stay 📋.

### 3.1 World
| ID | Requirement | Status |
|----|-------------|--------|
| W-1 | Side view. The surface is a strip of forest, 96 tiles wide, with the **camp** in the middle: the smith's hut and the mine entrance. Trees stand along the forest floor on both sides of the camp; the world edges are thick forest that cannot be passed. | 🚧 |
| W-2 | Below the surface is the **mine**, 96 × 72 tiles, generated from the seed (same seed, same mine). It is reached only through the mine entrance next to the smith's hut (the forest floor itself cannot be dug). The entrance shaft has a ladder down to a small starting cave. | 🚧 |
| W-3 | The mine has four layers, harder with depth: **soil** (rows 1–14), **stone** (15–30), **slate** (31–48), **basalt** (49–66); below them the sealed vault (PZ-1) and unbreakable bedrock. Natural caves and tunnels run through every layer. | 🚧 |
| W-4 | Ores and gems sit in the rock: iron ore (stone and deeper), and six gems with rising value and rarity: amethyst, topaz, emerald, sapphire, ruby, diamond. Deeper layers favour better gems; diamonds only in basalt. | 🚧 |
| W-5 | The camera follows the player and is limited to the world; only visible tiles are drawn. | 📋 |

### 3.2 Day and night
| ID | Requirement | Status |
|----|-------------|--------|
| DN-1 | Time runs in days. A day lasts 150 s, a night 90 s (flag `cycle`: `normal`, or `short` with 60 s / 40 s). The HUD shows the day number and a sun/moon clock. Pausing stops time. | 🚧 |
| DN-2 | The game starts on the morning of day 1 at the camp. By day the zombies sleep in the treetops (no fighting); the forest floor is safe and the mine is open. | 🚧 |
| DN-3 | **Dusk** starts 20 s before night: the sky reddens, a bell rings at the smith's, a toast says "Dusk: get out of the mine!", and glowing eyes show in the trees. When night falls the smith pushes the **big stone** over the mine entrance (animated); at dawn he rolls it away again. | 🚧 |
| DN-4 | At night the player is on the forest floor and fights. If they are still in the mine when night falls (flag `nightfall`): `lockin` (default) shuts them in, the night passes in fast motion without zombies and without zombie loot; `pullout` makes the smith haul them up to the camp just before he closes the mine. | 🚧 |
| DN-5 | At dawn the remaining zombies climb back into the trees, the stone rolls away, the day counter rises and the game is saved (S-2). | 🚧 |

### 3.3 Mining (by day)
| ID | Requirement | Status |
|----|-------------|--------|
| MI-1 | In the mine the player moves tile by tile: walk left/right, fall when there is nothing below, climb up and down (MI-3). Pushing towards a solid tile (left, right, down, or up while climbing) digs it; holding keeps digging. | 🚧 |
| MI-2 | Digging time depends on the rock and the pickaxe. Pickaxes: **wood** (soil), **stone** (+stone), **iron** (+slate), **gem** (+basalt, the fastest). Rock too hard for the current pickaxe shows a "too hard" hint. The best pickaxe owned is used. | 🚧 |
| MI-3 | Climbing (flag `climb`): `walls` (default) lets the player climb wherever a solid tile is directly beside them or there is a ladder; `ladders` only on ladders. Ladders are placed with a key/button (the smith makes them from wood); the entrance shaft always has one. | 🚧 |
| MI-4 | Digging a gem or ore tile puts it in the backpack. Falling more than 4 tiles costs health. | 🚧 |
| MI-5 | **Back to camp** (R / a button): by day, after holding still for 2 s, the smith's rope pulls the player back up to the camp, so the player can never get stuck. | 🚧 |
| MI-6 | Darkness in the mine (flag `fog`, default on): the lantern lights a radius around the player (bigger with a better lantern); tiles seen once stay dimly visible. | 🚧 |

### 3.4 The forest (by day)
| ID | Requirement | Status |
|----|-------------|--------|
| FO-1 | On the forest floor the player walks freely and can jump (continuous movement, not tiles). | 🚧 |
| FO-2 | Hitting a tree by day chops it: 3 hits give wood and leave a stump. At dusk every stump grows back into a full tree (the forest heals itself), so chopping never thins out the night. | 🚧 |
| FO-3 | Mushrooms grow on the forest floor and can be picked by day (a few per day); the smith brews them into healing potions. | 🚧 |

### 3.5 Night and zombies
| ID | Requirement | Status |
|----|-------------|--------|
| NI-1 | At night zombies wake in the treetops: a zombie shows as glowing eyes in a tree for ~1.5 s, then **jumps down**. Landing on the player hurts. Every tree holds zombies (stumps have grown back by dusk, FO-2). | 🚧 |
| NI-2 | Each night brings more zombies than the one before (and the flag `difficulty` scales count and damage). Three kinds: **walker** (slow), **runner** (fast, weak) from night 2, **brute** (slow, strong, drops a glowing heart) from night 3. | 🚧 |
| NI-3 | Zombies walk towards the player and hit when they reach them, with a short wind-up the player can see. | 🚧 |
| NI-4 | The player attacks in the direction they face (Space / a button). The weapon sets damage and reach: **fists**, **club**, **iron sword**, **gem sword**. A hit pushes the zombie back. Killed zombies drop zombie teeth (brutes also a glowing heart), picked up by walking over them. | 🚧 |
| NI-5 | The player has health (hearts) shown in the HUD; armour (**bark**, **iron**, **gem**) reduces damage. A potion (Q / a button) heals. Health refills at dawn. | 🚧 |
| NI-6 | At 0 health (flag `death`): `soft` (default) the player faints, loses half of what they carry (not what is stored at the smith's) and wakes at the camp at dawn; `hard` ends the game ("The forest won"), the score so far counts. | 🚧 |

### 3.6 The smith
| ID | Requirement | Status |
|----|-------------|--------|
| SM-1 | At the camp, E / a button opens the smith's (standing next to the hut). Everything the player carries is put in the smith's chest when they arrive at the camp; recipes use the chest. | 🚧 |
| SM-2 | The smith makes, from wood, stone, iron ore, gems, zombie teeth and glowing hearts: pickaxe upgrades (stone, iron, gem), weapon upgrades (club, iron sword, gem sword), armour (bark, iron, gem), a better lantern (2 levels), ladders, healing potions, and the **vault key** (PZ-2). Each recipe shows its cost and what it does; ones you cannot afford yet are greyed out; tiers must be made in order. | 🚧 |
| SM-3 | Gems not spent at the smith's count towards the score (their value), so spending gems on upgrades is a trade-off. | 🚧 |
| SM-4 | The smith speaks a line now and then (the legend of the prize room on day 1, a hint for the next useful upgrade). | 🚧 |

### 3.7 The prize room and the goal
| ID | Requirement | Status |
|----|-------------|--------|
| PZ-1 | Under the basalt lies a sealed vault of unbreakable vault stone with one **vault door** at a seeded place. Behind it is the prize room: piles of gold coins, crowns, goblets, chests and gems, drawn as "tons of valuable items". | 🚧 |
| PZ-2 | The vault door opens only with the vault key (made at the smith's: it needs a diamond, iron and zombie loot, so both the mine and the nights matter). Once the key is made, the HUD shows which way the door is. | 🚧 |
| PZ-3 | Stepping into the prize room wins: the treasure is added to the score and the end screen shows "You found the prize room!". | 🚧 |

### 3.8 Score, saving and end
| ID | Requirement | Status |
|----|-------------|--------|
| S-1 | Score = value of the gems in the chest and backpack + zombies defeated × 10 + the prize room's treasure + a bonus for winning in few days. | 🚧 |
| S-2 | The game saves itself at every dawn and when quitting to the title (localStorage, keys prefixed `the-dangerous-forest.`). The title screen offers **Continue** (day n) and **New game**. A finished game deletes the save. | 🚧 |
| S-3 | End screen (won or "The forest won"): score, days, gems found, zombies defeated, deepest layer reached, best upgrade of each kind. | 🚧 |
| S-4 | The 5 best scores are kept on the device and shown on the title and end screens. Storage failures never break the game; when the game cannot be kept, the title and end screens say so. Games with `debug` on are neither saved nor recorded. | 🚧 |

### 3.9 Controls and platforms
| ID | Requirement | Status |
|----|-------------|--------|
| K-1 | Desktop: ←/→ or A/D walk (and dig sideways), ↑/W jump / climb (and dig up), ↓/S climb down / dig down, Space or J attack / chop, E smith, L place ladder, Q potion, R back to camp, P / Esc pause. | 📋 |
| K-2 | Touch: a D-pad bottom left; ⚔ (attack), ⬆ (jump), and context buttons (Smith at the camp, Ladder in the mine, Potion when hurt) bottom right; ⏸. Multi-touch (walk and attack at once). Shown automatically on touch devices (flag `touch`: auto/on/off); key hints hidden on touch. | 📋 |
| K-3 | No page scroll, zoom or text selection while playing; works in landscape and portrait. Losing focus or hiding the page pauses the game. | 📋 |

### 3.10 Presentation and platform
| ID | Requirement | Status |
|----|-------------|--------|
| V-1 | Canvas 2D, no image files: procedural tiles, trees, the hut, the smith, the stone, the player, zombies, gems and the prize room; a sky that goes from day through dusk to night with a moon and stars. Crisp on high-DPI screens, 60 fps on a mid-range phone. | 📋 |
| V-2 | HUD: day and clock, health, the backpack (counts), the current tools; toasts for events (dusk, night, dawn, items, hints). | 📋 |
| V-3 | Short WebAudio sounds (kit `audio.js`): dig, gem, chop, swing, hit, zombie drop, hurt, bell, stone rolling, craft, win (flag `sound`). | 📋 |
| V-4 | English and Swedish: EN / SV switch on the title screen, `?lang=` from the launcher, the kit's language rules. | 🚧 |
| V-5 | The title screen has a "Back to games" link to `../../?lang=<current language>` (root T-5). The page shell follows the shared shape (root T-4); with `debug` on the state is on `window.__game`. | 📋 |
| V-6 | Pure game logic (no DOM) in modules tested with `node --test`; the browser modules are listed in `package.json`; the root conventions check passes. | 🚧 |
| V-7 | Balance bots (`tools/sim.mjs`) play many seeds: an idle bot never wins; a good bot reaches the prize room in about 5–7 days on `normal`; nights get harder for both. `tests/balance.test.js` guards it on fixed seeds. | 🚧 |

## 4. Out of scope (for now)
- Offline play / service worker and install as an app (same as the siblings; root `docs/STREAMLINING.md` S-17).
- Building or placing blocks other than ladders; multiplayer; a world map.
- Music (the kit plays short tones only, see D9).

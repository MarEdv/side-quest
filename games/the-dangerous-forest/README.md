# 🌲 The Dangerous Forest

A single-player browser game, seen from the side. A camp at the edge of a dark forest: a smith's hut and the entrance to an
old mine. By day you dig for gems and ore, chop wood and pick mushrooms; the smith turns what you bring into better
pickaxes, weapons, armour, a lantern, ladders and potions. When the sun sets the zombies sleeping in the treetops wake up,
the smith rolls a big stone over the mine and you fight them on the forest floor until dawn. At the very bottom of the mine
lies a sealed prize room full of treasure. Canvas 2D drawn with code (no image files), English and Swedish, desktop and touch.

**Play:** https://maredv.github.io/side-quest/games/the-dangerous-forest/ (part of the [Side Quest Project](../../README.md))

- Requirements: [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md)
- Decisions, assumptions and the balance numbers: [docs/DECISIONS.md](docs/DECISIONS.md)

## Controls
- **Keyboard:** ←/→ or A/D walk (and dig sideways), ↑ / W jump or climb (and dig up), ↓ / S climb down or dig down,
  Space / J attack or chop, **E** the smith (E or Esc closes his panel), **L** place a ladder, **Q** drink a potion,
  **R** (hold) back to camp, **P** / Esc pause.
- **Touch:** a D-pad bottom left; ⚔ attack and ⬆ jump bottom right with the context buttons above them (Smith at the camp,
  Ladder in the mine, Potion when hurt, Camp), and a ⏸ button. Multi-touch. Shown automatically on touch devices.
- The game pauses when the window loses focus or the page is hidden, and while the smith's panel is open.

## Saving
The game saves itself at every dawn and when you quit to the title; the title then offers **Continue (day n)**. New game
replaces the save at once; a finished game deletes it. The five best scores stay on the device (a game that scored 0
is not listed). Games with `debug=1` are neither saved nor recorded.

## Feature flags
Append to the URL, e.g. `?cycle=short&climb=ladders&seed=42`. Full table in [docs/FLAGS.md](docs/FLAGS.md): `cycle`
(normal/short), `nightfall` (lockin/pullout), `climb` (walls/ladders), `death` (soft/hard), `difficulty`
(easy/normal/hard), `fog` (1/0), `seed`, `touch` (auto/on/off), `sound` (1/0), `debug` (0/1: FPS line, a 4× button, a
"skip to dusk" button and `window.__game`; nothing saved).

## Develop
```sh
npm start        # at the repo root: http://localhost:8000/games/the-dangerous-forest/ (or here, then http://localhost:8000/)
npm test         # in this folder: node --test tests/*.test.js, no dependencies
node tools/sim.mjs   # balance bots (idle / sloppy / good) over many seeds
```
The pure logic (`src/world.js`, `cycle.js`, `mine.js`, `surface.js`, `zombies.js`, `smith.js`, `game.js`, `save.js`,
`scores.js`) is deterministic for a seed and tested in Node; the browser layer lives in `main.js`, `render.js`, `input.js`,
`ui.js` (and `audio.js`, which only builds the sound table on the kit's engine). Best scores and the save are kept in
`localStorage` under `the-dangerous-forest.scores` and `the-dangerous-forest.save`.

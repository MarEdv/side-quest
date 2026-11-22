# Decisions & Assumptions Log

> Append-only. Format: `D<n> — <date> — <title>`, then Context / Decision / Alternatives / Consequences.
> Supersede an entry with a new one; never rewrite history.

## D1 — 2026-11-22 — Tech: vanilla JS + Canvas 2D, zero dependencies, the shared kit
- **Context:** "Limit number of dependencies", any modern browser, Chrome for testing; the monorepo's rules (root
  `CLAUDE.md`: zero dependencies, no build step, self-contained games, shared code from `kit/`).
- **Decision:** ES modules loaded by `index.html`, Canvas 2D, WebAudio, `node --test`. From the kit: `audio.js`,
  `flags.js`, `lang.js`, `langdom.js`, `rng.js`, `storage.js` (the same six as Gem Miner, Train Attendant and The
  Driver). Page shell, Back to games link, `window.__game` and EN/SV as in the other games (root T-4, T-5, L-9).
- **Alternatives:** a game engine such as Phaser (a dependency); WebGL (nothing here needs it).

## D2 — 2026-11-22 — Side view, one continuous world: forest on top, mine below
- **Context:** zombies "live in the trees and jump down"; "the player can go into a mine"; the smith covers "the entry
  to the mine" with a stone. All three read naturally from the side: trees you see zombies drop out of, a mine below
  the ground, one entrance that a stone can cover.
- **Decision:** a side-view world. The surface (forest floor, trees, the camp with the smith's hut and the mine
  entrance) sits on top of a 96 × 72 tile mine. The forest floor cannot be dug, so the entrance is the only way in and
  the stone really shuts the mine.
- **Why not top-down:** Gem Miner (a sibling game) is already a top-down tile digger; a side view makes this game look
  and play differently, and shows depth (layers getting harder) directly.
- **Two movement models:** in the mine the player moves **tile by tile** (dig, fall, climb: easy to make deterministic
  and to drive with a bot); on the forest floor they move **freely with a jump** (fighting and dodging falling zombies
  needs continuous movement). The switch is at the entrance shaft.
- **Alternatives:** full platformer physics everywhere (digging with free physics is fiddly on touch and hard for the
  balance bot); tile movement on the surface (combat would feel stiff).

## D3 — 2026-11-22 — The loop, the goal and the length of a game
- **Decision:** the loop is day → dusk → night → dawn. By day: dig in the mine (gems, ore, stone), chop wood and pick
  mushrooms in the forest, have the smith make upgrades. At night: fight on the forest floor (zombie loot). The goal is
  the **prize room** at the bottom of the mine: its door needs the **vault key**, which needs a diamond (deepest layer,
  so the gem pickaxe), iron, zombie teeth and a glowing heart (night 3+ brutes). So the goal needs both halves of the
  game, and a good player gets there in about 5–7 days ≈ 20–28 minutes on `cycle=normal`.
- **Saving:** a game this long must survive a closed tab, so it saves at every dawn (as Gem Miner autosaves). Continue
  / New game on the title.
- **Alternatives:** a fixed number of nights to survive (the owner named the prize room, which makes a better goal);
  endless survival with a high score only.

## D4 — 2026-11-22 — Day and night timing
- **Decision:** day 150 s, the last 20 s of it are dusk (warning: bell, red sky, eyes in the trees), night 90 s, then
  dawn. `cycle=short` (60 s / 40 s, dusk 10 s) for quick play and testing. The clock only runs while playing.
- **Assumption (A-1):** "during the day the player is in the mine" describes what the day is *for*, not a rule that
  forces the player underground: by day they may also be in the forest (chopping, mushrooms), which is where the
  forest materials of "stuff gathered from the mine and the forest" come from.

## D5 — 2026-11-22 — Still in the mine at nightfall: behind a flag
- **Context:** the smith covers the mine when the zombies come; the player fights at night. What if the player is still
  below? Two reasonable answers.
- **Decision:** flag `nightfall`: `lockin` (default) — the smith closes it anyway; the player is shut in, safe, and the
  night passes in fast motion (8×) without them: no zombie loot that night, which slows the vault key. That keeps the
  owner's picture literal (the stone goes over the entry when the zombies come) and makes dusk a real warning.
  `pullout` — the smith hauls the player up to the camp just before he closes the mine (friendlier, never miss a night).
- **Alternatives:** the player dies in the mine (too harsh); the stone waits for the player (zombies would get in, or
  the stone would not mean anything).

## D6 — 2026-11-22 — Climbing in the mine: behind a flag
- **Decision:** flag `climb`: `walls` (default: climb wherever rock is directly beside you, i.e. any shaft you dug
  yourself, plus ladders) or `ladders` (only ladders; ladders cost wood, so the forest matters more). Both keep **Back
  to camp** (hold still 2 s, the smith's rope pulls you up, by day only), so nobody can get stuck.
- **Alternatives:** ladders only and no rope (a player can trap themselves); a jetpack/grapple (not in the spirit).

## D7 — 2026-11-22 — Dying: behind a flag
- **Decision:** flag `death`: `soft` (default: faint, lose half of what you carry, wake at dawn at the camp; the smith's
  chest is safe, so a beginner always progresses, like the siblings that have no fail state) or `hard` (0 health ends
  the game; the score so far counts and goes into the best scores).

## D8 — 2026-11-22 — Module plan and the state contract
Pure (DOM-free, tested in Node):
- `config.js` – every tuning number in one frozen object (timings, layers, gems, tools, recipes, zombies, scoring).
- `flags.js` – the URL flag schema on the kit's parser (`docs/FLAGS.md`).
- `i18n.js` – EN/SV texts, `backHref(lang)`, `clock(s)`.
- `world.js` – `createWorld(seed)`: the mine grid (tile kinds per layer, caves, ores, gems, the vault and its door, the
  entrance shaft), the trees and mushroom spots on the surface. Tiles in a `Uint8Array`.
- `cycle.js` – the time of day: phase (`day`/`dusk`/`night`), the day number, progress, events at the phase changes.
- `mine.js` – tile movement in the mine: walk, fall (fall damage), climb (`climb` flag), dig (time per rock × pickaxe),
  ladders, light / seen tiles, leaving through the entrance shaft.
- `surface.js` – free movement on the forest floor (walk, jump, gravity), chopping trees, picking mushrooms, entering
  the mine and the smith's.
- `zombies.js` – waking in trees, dropping, walking, wind-up and hit, being hit and pushed back, dying and loot, the
  number and kinds per night.
- `smith.js` – the chest, recipes (cost, tier order, effect), `canMake`, `make`, hints.
- `game.js` – `createGame(flags, seed)`, `step(state, input, dt)`: wires the above, the stone, nightfall rules, fainting,
  the prize room, score, events, summary.
- `save.js` – serialise / restore a game (versioned; a bad save is ignored). `scores.js` – best 5.
  `storage.js` binds the kit wrapper to `the-dangerous-forest.`.
Browser: `main.js` (loop, screens, wiring), `render.js` (world, sky, sprites, light), `input.js` (keyboard and touch),
`ui.js` (DOM HUD, smith panel, screens), plus `kit/audio.js` and `kit/langdom.js`. `audio.js` holds the sound table on
the kit engine and uses no browser global itself (as in The Driver).

Input for one step: `{ left, right, up, down, attack, jump }` held booleans plus edges `{ attackPressed, jumpPressed,
interactPressed, ladderPressed, potionPressed, recallHeld }`. Units: tiles for the mine (integers, with a move
progress for drawing), tiles as floats for the surface; seconds. Every event is `{ type, ... }` in `state.events`,
emptied at the start of every step. A fixed 1/60 s step from an accumulator; one seeded `createRng` (kit) for the
world and one for the zombies, so a save can be restored exactly (the rng state is saved).

## D9 — 2026-11-22 — Gaps known up front
- No service worker / offline / install as an app (root S-17 is an owner decision; same as Gem Miner, Poo Sandwich,
  Train Attendant and The Driver).
- No real-device testing (headless Chrome with device emulation only), no Safari testing; same as the siblings.
- No music or ambient forest sound: the kit's audio engine only plays short, fading tones (the gap The Driver reported
  in its D9). A sustained-tone API in `kit/audio.js` would close it for every game.
- Mining overlaps Gem Miner's theme; the side view, the night half and the smith make it a different game (D2), but
  no code is shared between the two beyond the kit (games may not import each other, root rule 4). A shared tile/fog
  helper in `kit/` would be possible later; not done now to keep both games' saved worlds untouched.

| ID | Date | Assumption |
|----|------|------------|
| A-1 | 2026-11-22 | "During the day the player is in the mine" is what the day is for, not a hard rule: by day the player may also chop wood and pick mushrooms in the forest (D4). |
| A-2 | 2026-11-22 | "Upgrade tools and weapons": three upgrade lines with tiers made in order (pickaxe, weapon, armour) plus a lantern; no durability (Gem Miner made durability a flag and kept it off by default). |
| A-3 | 2026-11-22 | The zombies are cartoonish and not gory (the siblings are family-friendly): green, shambling, they "poof" into smoke when defeated. |
| A-4 | 2026-11-22 | The smith is a friendly non-player character who never fights and never gets hurt; zombies only go for the player. |
| A-5 | 2026-11-22 | "For one player": single player; best scores on the device only. |
| A-6 | 2026-11-22 | Slug `the-dangerous-forest`, icon 🌲, launcher order 6 (after The Driver). |

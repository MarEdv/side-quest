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

## D10 — 2026-11-22 — Decisions made while building the pure logic (all numbers are in `src/config.js`)
- **Coordinates.** The mine is a `Uint8Array` of 96 x 72, index `y * 96 + x`, row 0 just under the forest floor; rows are
  0-indexed: soil 0-13, stone 14-29, slate 30-47, basalt 48-65, the vault block 66-69 (outside the vault bedrock), bedrock 70-71
  and columns 0 and 95. Tile kinds are `TILE` in `config.js` (0 air, 1 soil, 2 stone, 3 slate, 4 basalt, 5 iron, 6-11 amethyst..
  diamond, 12 bedrock, 13 vault stone, 14 door, 15 ladder, 16 prize room). The prize room is 12 x 3 (rows 67-69) inside a block of
  vault stone; the **door is in the roof** (row 66) at a seeded x, so the player digs down through the basalt to the tile above it.
  The surface is 96 tiles wide, the player's `y` there is the height above the floor; the camp is at x 48, the hut at 43.5-47.5,
  the shaft at x 50 (ladder rows 0-3, a 7 x 3 starting cave at rows 4-6).
- **The stone pickaxe needs stone, stone needs the stone pickaxe.** The draft costs ask for 6 stone for the first stone pickaxe,
  but stone tiles need that pickaxe. Decision: **30 % of the soil tiles hold a loose stone** (deterministic per tile and seed), so
  digging soil with the wood pickaxe yields stone. Alternatives: let the wood pickaxe dig stone slowly (blurs the tiers); boulders
  on the forest floor (more to build and draw).
- **Climbing (`climb=walls`).** The player hangs on and climbs wherever a solid tile is directly beside them (or on a ladder),
  and only **falls** when there is nothing to hold or stand on (open caves). A shaft you dug yourself is therefore never a fall;
  digging sideways out of the wall you hang on keeps the grip for 0.4 s (`mine.hold`) so you can walk into the hole. Climbing up
  into a tile also works when that tile has rock beside it. `climb=ladders`: only ladders hold; a ladder is placed on the tile you
  stand on (L), also in mid-air, and costs one; every dug shaft is a free fall (an emergency ladder breaks it). Falling more than 4 tiles costs
  10 hp per extra tile but never faints (1 hp is left): fainting is a night rule. Arriving at the camp (out of the shaft, or the
  rope) stores the pack and refills health (the smith patches you up); health also refills at dawn.
- **Back to camp.** `recallHeld` for 2 s with no other input and no move in progress, by day or dusk, in the mine or in the
  forest outside the camp zone (x 42-54). It is a teleport to x 48.5; the pack is stored and health refilled.
- **The entrance.** Standing within 0.9 tiles of the shaft's middle on the floor and pressing down goes down (if the stone is
  not over it: `stone.state` must be `open`); up at the top ladder (row 0) leaves. The stone is a 3 s animation both ways and
  never blocks walking.
- **Nightfall.** `lockin`: the player in the mine at night is frozen where they are (no digging, no walking), the plan for the night is
  dropped (no zombies, no loot), `state.fast` is true and the cycle runs 8 times per step until dawn; the night number still
  counts, so the next night is the next bigger one. `pullout`: moved to x 48.5 at the moment night falls, the pack stored.
  Fainting (`death=soft`) loses **half of each carried item, rounded down** (potions and ladders are kit, not carried goods, and
  stay), removes the zombies, puts the player at the camp with 1 hp and fast-forwards the rest of the night; dawn refills health.
- **Zombies.** Planned at dusk (`plan`: kind, tree, wake time in seconds since dark, spread over the first half of the night
  after 2 s), so trees with a zombie to wake show eyes from dusk on. A woken zombie shows eyes 1.5 s, drops (up to 1.5 tiles
  towards the player, so it can land on them: 12 damage, `stomp`), walks at its speed (walker 1.5 tiles/s, runner 3.0, brute
  0.9), starts a **wind-up** within 1.25 tiles (walker 0.45 s, runner 0.35, brute 0.55) and hits at the end if the player is
  within 1.5 tiles and not higher than 1.1 (a jump dodges), then recovers 0.8 / 0.6 / 1.0 s. A hit from the player pushes a
  zombie back (fists 0.25 tiles .. gem sword 0.7; brutes 0.4 x) and staggers it 0.15 s; it **cancels a wind-up only with iron or
  gem swords** (damage >= 20), never a brute's. Hit points 40 / 24 / 120, +10 % per night after the first. Zombies queue instead of stacking (0.45 tile gap). Zombie
  damage x 0.7 / 1 / 1.3 and count x 0.6 / 1 / 1.4 for easy / normal / hard. **Night n brings round((5 + 4 (n - 1)) x count)**
  (the plan said 4 + 3 (n - 1): the bots showed that was too gentle). Kinds: night 1 walkers; night 2 70 % walkers, 30 % runners;
  night 3 on 55 / 30 / 15 % with at least one brute (the heart for the vault key). Teeth: walker 1, runner 1-2, brute 2-3 plus a heart.
  Loot lies where the zombie died until picked up (walk over it), also across dawn. At dawn zombies still about walk back to their trees and climb (1.5 s).
- **Weapons and armour.** Fists 8 / reach 0.9, club 14 / 1.1, iron sword 24 / 1.3, gem sword 40 / 1.5 (a swing reaches 0.25 tiles
  further than its reach, a zombie's body); a swing every 0.4 s hits every zombie in front within reach (cleave). Armour 20 / 40 / 60 %. Potion heals 50.
- **Trees, mushrooms.** 3 hits chop a tree (by day only, not at dusk) for 3 wood; every stump grows back at dusk. 12 mushroom
  spots, 6 of them with a mushroom each day (drawn by the seeded generator at dawn); picked by walking over them by day and dusk.
- **Economy.** Deposit clumps per layer are guaranteed (`world.deposits`): iron 14 / 16 / 14 clumps (stone / slate / basalt),
  gems from amethyst in soil to diamonds (5 clumps) in basalt only. Recipes as in the draft; the order the smith's hints and the
  bots follow is `CFG.priority` (stone pickaxe, club, iron pickaxe, bark armour, lantern, iron sword, gem pickaxe, **vault key**,
  then iron armour, gem sword, gem armour, bright lantern). Pack cap: 20 stone. Digging times: soil 0.35 s with the wood
  pickaxe, stone 0.6, slate 0.8, basalt 1.0, x 0.75 for every tier above the least that can dig it, ore x 1.2, gems x 1.3, the vault door 0.8 s with the key.
- **Score.** Gems in the chest and pack by value + 10 per zombie; winning adds the treasure (1500) and `max(0, 12 - day) x 100`.
- **Random numbers and saves.** The world uses the kit's `createRng(seed)` (never saved: it is rebuilt from the seed). Everything
  during play uses a counter-based generator (`core.js createStateRng`, built on the kit's `hash2`), because `mulberry32` keeps its
  state in a closure and cannot be saved. `save.js` stores the seed, tiles and seen tiles run-length coded (about 6 KB),
  the trees, mushrooms, player, pack, chest, gear, zombies, plan, loot, stats, the cycle and the counter. A save keeps the
  game flags (`cycle nightfall climb death difficulty fog seed`); `touch`, `sound` and `debug` come from the URL.
- **Smith.** Everything the player carries is stored at the camp (within 6 tiles of x 48); recipes use only the chest; tiers
  are made in order; potions and ladders go to the kit (`player.potions`, `player.ladders`). The panel is the browser's; the
  game only emits `smith { line }` on E near the hut and exposes `recipeList`, `canMake`, `make`.

## D11 — 2026-11-22 — Balance bots and the numbers (V-7)
- **Bots** (`tools/bots.mjs`, `tools/play.mjs`, `tools/sim.mjs`): they read the state, return an input each step and call `make()` at
  the smith's. `idle` does nothing. `good`: by day chops wood and picks mushrooms if short, then digs and tunnels (a Dijkstra over
  the tiles with dig times, falls and the grip rules, sweeping lanes of rows through the deepest layer its pickaxe can dig,
  committing to the nearest wanted ore or gem within 7 tiles), crafts in `CFG.priority` order, recalls 25 s before dusk, at night
  stays within the camp, faces the nearest zombie, attacks in reach, steps back from a wind-up (60 % of the time, after 0.3 s
  of reaction), dodges landings, drinks a potion below 45 hp, picks up loot, and once the key is made digs to the vault door.
  `sloppy`: sees 4 tiles, plans seldom, pauses now and then, makes random moves, does not step back (reaction 0.5 s), recalls 1-30
  s before dusk (sometimes late), crafts only 65 % of the time. **Assumptions about the bots:** they ignore the fog (a player can
  see the lit circle only; a bot senses 7 / 4 tiles), they never read the smith's hints, and they craft the instant they arrive.
- **Cycle.** The balance is for `cycle=normal`. `cycle=short` (60 s / 40 s) leaves only ~35 s of mining a day, so a good bot needs
  about 17 days there: it is a quick-look and testing mode, not tuned for winning. `tests/balance.test.js` therefore plays the real
  day length (about 6 s of run time for 33 games).
- **Results** (`node tools/sim.mjs --seeds 20`, cycle normal, flags default unless said, up to day 12; `won` = prize room reached;
  `day` = mean day of the win; `key` = mean day the vault key was made; `hurt n1..n5` = mean hit points lost on nights 1..5):

```
diff    bot     won    day   key   score  kills   hurt n1..n5                 pots  faint  lock
easy    idle     0/20     -     -       0      0   105   103   103   105   103    0.0   12.0   0.0
easy    sloppy  19/20   7.5   6.5    2618     68    20    11    27    22    25    0.3    0.1   0.0
easy    good    20/20   5.4   4.5    2547     31     8     2     5     3     0    0.0    0.0   0.0
normal  idle     0/20     -     -       0      0   100   102   101   101   102    0.0   12.0   0.0
normal  sloppy  18/20   7.5   6.5    3021    117    47    31    44    69    66    1.9    0.3   0.0
normal  good    20/20   5.6   4.6    2783     57    17     2    11     4     1    0.0    0.0   0.0
hard    idle     0/20     -     -       0      0   104   105   105   104   104    0.0   12.0   0.0
hard    sloppy  15/20   7.9   6.9    3132    160    79    46    77   141   138    5.5    2.9   0.0
hard    good    20/20   5.4   4.4    2972     74    30     5    27    12     0    0.3    0.0   0.0
```
  `death=hard`, normal: idle dies on night 1 (0/20 wins), sloppy 13/20 (7 died), good 20/20 on day 5.6. `climb=ladders`,
  normal: good 17/20 on day 7.5, sloppy 13/20. `nightfall=pullout` gives the same numbers (the bots are out of the mine in time).
- **Reading them.** The idle bot never wins and faints every night. The good bot reaches the prize room on day 5-7 (mean 5.6)
  on normal; the sloppy bot needs ~7.5 days and loses 3-5 times as much health. Nights get harder: zombies per night are 5, 9, 13,
  17, 21 (x 0.6 easy, x 1.4 hard) with +10 % hit points each night and brutes from night 3. How much health a bot loses
  depends on its gear too (the good bot's second night is easy because its iron sword cancels wind-ups), so the clearest
  signal is the sloppy bot: 47, 31, 44, 69, 66 hit points on nights 1-5 and 1.9 potions a game, hard 79 / 46 / 77 / 141 / 138.
  Easy < normal < hard in health lost for both bots. A player who fights well loses little; a player who stands and
  trades blows faints from night 3-4 on and has to come back stronger.
- **Known limits of the model.** The good bot is a fairly strong player (it kites and finds ore fast); a first-time human will
  take longer (10+ days is plausible), which `death=soft` and the smith's chest are there to forgive. The slate and basalt
  layers hold 5-7 sapphire clumps and 5 diamonds per world, so the vault key is never out of reach for a bot, but a
  human with `fog=true` and the first lantern will see less than the bot does (that is what the lantern upgrades are for).

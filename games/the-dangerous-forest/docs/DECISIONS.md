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

## D12 — 2026-11-22 — Browser layer: page, HUD and touch layout (V-2, K-2, V-5)
- **Page.** `index.html` has the shared head shape (charset, viewport, title, description, theme-color, icon, stylesheet), one
  full-window canvas and, over it, the HUD, the touch controls and four screens (title, smith, pause, end). All texts come from
  `data-i18n` keys or from `t()` in `ui.js`; the language switch rebuilds whatever screen is open.
- **HUD.** Top left, stacked so nothing overlaps on a phone: a row with the day, a clock chip (a small bar coloured day / dusk
  / night for the real day length, with a ☀️ or 🌙 sliding along it, and the phase with the time left), the health bar with the
  number, and the score; under it a belt of chips: what you carry (one chip per item, gems as coloured diamonds), the tier of
  pickaxe / weapon / armour / lantern (the full name is the chip's `title`), the vault key, potions, ladders, in the mine the
  layer and depth, the recall countdown while R is held, and once the key is made the direction of the vault door. Top right:
  pause (and with `debug` a 4× and a "skip to dusk" button). A big "The night passes…" notice shows while `state.fast`.
  Toasts hang under the HUD (their top follows its height), at most three, the same message is not stacked.
- **Touch (K-2).** D-pad bottom left, read from where the finger is (both axes, so diagonals and sliding work without a new
  touch); ⚔ and ⬆ bottom right; above them the context buttons: Smith when within reach of the smith, Ladder in the mine when
  there is one to place, Potion when hurt and one is left, Camp (hold) in the mine or in the forest outside the camp by day.
  ⬆ sends `up` and `jump`, so in the mine it climbs. They stay as small buttons on short landscape phones.
- **Smith panel.** Opens on the game's `smith` event (E, or the Smith button), pauses the game. The chest as chips, then every
  recipe in config order (which is tier order) with its description, cost (green / red against the chest), a status line
  (made, make the earlier one first, missing …) and a Make button. Greyed buttons stay focusable (`aria-disabled`), so every
  recipe can be read with the arrow keys; ↑ / ↓ move between the buttons, E or Esc closes. After a Make the panel redraws and
  keeps the focus on that recipe.
- **Title.** EN/SV, tagline, how to play (howto1..6), **Continue (day n)** only when a valid, non-debug save exists (then New
  game is the secondary button), New game, Back to games (`backHref`), the five best scores, the controls hint (keys or touch)
  and the flags line.
- **Alternatives:** a hearts row (a bar reads better at 100 hp and fits the chip row); a bottom toolbar (it would cover the
  touch buttons); Make buttons that disappear when not ready (the player could not see what is missing).

## D13 — 2026-11-22 — Browser layer: rendering (V-1, W-5, MI-6)
- **Units and camera.** The world is drawn in tile units (surface floor at y = 0, mine row r at y = r..r+1, a surface height h
  at y = -h). One tile is a whole number of device pixels (18 x 12 tiles fit the window, clamped to 26..48 CSS px, times the
  device pixel ratio up to 3), so tiles never show seams. The camera follows the player with a smooth lerp, is clamped to the
  world, and on the surface keeps the floor 70 % down the screen so there is room for sky and treetops; underground it follows
  the player down.
- **Tiles are painted once.** Each (kind, layer, variant) is a small offscreen canvas painted with code the first time it is
  needed (soil with crumbs and a root, stone with speckles and cracks, slate with thin layers, basalt with dark columns and a
  purple sheen, iron specks, six gem shapes, bedrock, vault stone with gold mortar, the vault door, ladders), then blitted;
  three variants per kind from `hash2(x, y, seed)`. Gems also twinkle with small stars. Dig progress is a crack overlay.
- **Sprites.** The player, the smith and the zombies share one little skeleton (`figure()`), posed by arm angles and a leg
  swing: the player wears the colour of the armour tier and holds the pickaxe in the mine or the weapon on the surface (swing
  from `player.swing`, dig swing from `player.dig`); zombies are green, with big googly glowing eyes and two teeth (A-3), raise
  both arms during the wind-up (by `z.t / windup`), throw them up when dropping and climb the trunk at dawn; brutes are bigger
  and have a glowing patch on the chest; a hurt zombie flashes white and shows a small hit-point bar; a kill is a puff of
  smoke. No blood.
- **Sky and evening.** Colours are interpolated between keyframes (dawn, day, dusk, night) over the real cycle lengths; the sun
  and the moon travel along an arc by the cycle time, stars twinkle at night. Two layers of pine silhouettes scroll with
  parallax. Over everything above the ground goes a tint (reddish at dusk, blue at night); the forge, the entrance lantern
  and the eyes are drawn after it with additive glows. The treetop eyes are drawn from `eyesIn(state, treeId)` (so a tree
  with two zombies to wake shows two pairs), brighter through dusk; zombies in the `eyes` phase are not drawn as figures.
- **The stone.** Always visible: it waits beside the entrance (x 54.3) and rolls over it with `stone.t` (eased, rotating
  with the distance rolled), so DN-3 reads from a distance.
- **Fog (MI-6).** One screen-sized canvas is filled dark below the floor line, a radial gradient is cut out around the player
  (`destination-out`, radius = lantern radius, a little flicker), it is composed onto the scene, then every tile never seen is
  painted black (the first four rows of the entrance shaft count as seen). Seen but unlit tiles stay dim. With `fog=0` none of
  this is drawn. From the surface the mine is therefore black apart from the shaft: nothing there to see yet.
- **Prize room.** Heaps of gold coins (taller at the walls), two chests with treasure, crowns, goblets and glittering gems,
  with a warm glow, drawn over the 12 x 3 room (`vault`); the door is a locked metal plate with a keyhole.
- **Not done:** no off-screen culling of sprites beyond a few tiles, no sprite atlas for figures (they are drawn with paths each
  frame: cheap at this count); the title screen shows a still of the camp behind it, not an animation of anything else.

## D14 — 2026-11-22 — Browser layer: sounds and effects (V-3)
- `src/audio.js` holds the sound table on the kit's `tone()` (it uses no browser global itself, so it is not in
  `browserModules`; the kit's `audio.js` is): `dig`, `gem`, `chop`, `swing`, `hit`, `drop` (a zombie jumps), `hurt`, `bell`
  (three strokes at dusk), `roll` (eight low pulses for the stone), `craft`, `potion`, `win`, `faint`.
- `main.js` maps events to sounds and toasts in one `switch` (after every step, also after a Make): `dusk` bell, `stone`
  closing / opening roll, `swing`, `chop`, `hit` and `kill` hit, `drop`, `hurt`, `dig` (plus a quiet tick every 0.22 s while a
  tile is being dug), `gem` and loot, `craft`, `potion`, `faint`, `win`. The same events spawn the visual effects in the
  renderer (`renderer.fx`): smoke puffs for kills, rock chips for digging, sparks for gems and hits, wood chips for chopping,
  gold sparks for the win, a short screen shake when hurt, a swinging bell at the hut at dusk.
- **Not done:** no ambient forest sound or music (D9); nobody listened to the sounds (headless Chrome); the table was only
  checked to start without errors after a real click.

## D15 — 2026-11-22 — Browser layer: input and flow (K-1..K-3, S-2, S-4)
- **Phases.** `title | play | pause | smith | ending | end`. The loop steps only in `play` (the smith panel, the pause screen and
  the end screen all stop time). A win or a loss waits 2.6 s / 1.8 s (`ending`) before the end screen so the last moment and
  its sound can be seen. Focus loss and a hidden page pause a running game (`blur`, `visibilitychange`).
- **Edges.** `input.read()` hands out the edges (`attackPressed`, `jumpPressed`, `interactPressed`, `ladderPressed`,
  `potionPressed`) once and clears them; later steps of the same frame get `held(inp)` without edges, so an edge reaches
  exactly one `step()`, also at 4×. A frame that runs no step keeps them for the next one. While a menu is open nothing is
  recorded. Keys and fingers are cleared when a menu opens, on blur and when the page is hidden.
- **Keys.** The hand-off's `up` on the surface jumps, so ↑ / W has no separate jump; Space and J are attack (held and edge);
  R held is `recallHeld`; E is `interactPressed`, and while the smith panel is open E closes it (as does Esc).
- **Saving (S-2).** `serialize(state)` is stored under `save` at every `dawn` event (from the event loop, after the step) and
  when quitting to the title from the pause screen; a game that ended deletes it. Continue restores it with the URL's flags
  (`restore` keeps the saved game flags); a save that fails to restore is not offered. With `debug` on nothing is saved,
  recorded or offered. The scores go through `recordRun`; a failing storage never breaks the end screen, which says so
  (`notSaved`) when `storage.persistent` is false. Starting a New game does not delete an older save (it is replaced at the
  first dawn or on quitting).
- **Debug.** `?debug=1` adds the FPS / seed / day line, a 4× button, a "skip to dusk" button and `window.__game`
  (`state`, `phase`, `flags`, `setSpeed(n)`, `steps(n, input)`, `skipToDusk()`); none of it exists without the flag.
- **Alternatives:** saving on `pagehide` too (a mid-night state restores, but a half-fought night is a strange place to resume;
  the spec says dawn and quit); a separate jump key (it would change the hand-off's contract).

## D16 — 2026-11-22 — What the Chrome check covered, and the gaps
Headless Google Chrome (CDP, cache disabled, root D-20) at 1280x800, 390x844 (DPR 2, touch emulation) and 844x390, with
`?debug=1` and `window.__game` unless a row says "real run". Seen working: the title in EN and SV, Continue after quitting,
the day surface (camp, smith with a swinging hammer, forge glow, trees, mushrooms, the stone beside the shaft), dusk with
eyes in the treetops, night with the moon, the stone closing, zombies dropping, walking and winding up, a kill with its smoke
and the loot, the smith's panel (greyed and ready rows, Make, arrow keys, E closing it), mining at several depths with and
without fog, cracks while digging (real key hold), the vault door and the prize room, the win and its end screen, "The forest
won", a lock-in night with the fast overlay, the back-to-camp countdown, the pause screen, chopping a tree to a stump,
picking a mushroom, Q (potion), L (ladder), emulated touch (D-pad, attack, multi-touch walk + jump, the Smith button) and
no console errors or warnings apart from the browser's autoplay notice before the first gesture.
**Not checked:** sound by ear, a real phone or finger, Safari, real 60 fps on a mid-range phone (headless ran at 50-60 fps),
the `pullout` and `climb=ladders` flags in the browser, the Jump button on the surface by touch, long-play stability
(memory, a full 25-minute game), the title screen on very short landscape phones, and a screen reader.
**Known gaps:** from the surface the underground is a black band (nothing is drawn below the camp until seen); the world's
edge forest is a dark wall that is only drawn, not a physical obstacle other than the clamp in `surface.js`; the title card
scrolls on 800 px tall screens because of the six how-to lines.

## D17 — 2026-11-22 — Independent verification: method, findings, fixes, what stays open
- **Method:** code review of every `src/`, `tests/` and `tools/` file against `REQUIREMENTS.md`, `FLAGS.md` and the state
  contract (D8, D10); `npm test` here (139 pass before, 140 after) and at the root (all pass); `node tools/sim.mjs --seeds 10`
  for default flags and again with `climb=ladders`, `nightfall=pullout` and `death=hard` (within the D11 numbers: normal idle
  0/10, sloppy 9/10 on day 7.0, good 10/10 on day 5.5; health lost per night easy < normal < hard for both bots; ladders good
  8/10 on day 7.5; pullout identical to lockin; death=hard idle dies on night 1). Then headless Google Chrome 158 over CDP
  (its own profile, HTTP cache off), the repo root served by `python3 -m http.server 8124`, real key, mouse and touch events
  wherever possible (debug only to give materials, jump the clock or move the player to a place), every screenshot looked at.
- **Seen working in Chrome:** the launcher's sixth card in EN and SV opening the game with `?lang=` and Back to games returning
  (PR-12); `nightfall=pullout` (in the mine at nightfall: hauled to the camp, pack stored, toast); `climb=ladders` (W does
  nothing in a dug shaft; 5 ladders made in the smith panel, placed with L and the touch Ladder button, climbed); an 8-tile fall
  by a real D press (-40 and its toast); three J presses chopping a tree and the stump standing again at dusk; a potion brewed
  in the panel and drunk with Q; the soft faint (lying by the hut after fix 2, overlay, half the pack lost, chest kept, dawn
  with full health); runners and brutes on night 3, a brute killed with its heart on the ground; the full win path (diamond,
  iron, teeth and heart given by debug, the key and a potion made with the panel's Make buttons, the door chip, the door dug
  with S, the prize room, the end screen); D, J, Esc (pause, resume, closing the smith); pause on a real tab switch (the page
  hidden) and the clock standing still through a 5 s pause; quitting, reloading and Continue restoring the quit position;
  `localStorage` blocked and every write refused (the game plays, the title and end screens say it is not kept); EN and SV on
  the title, smith panel, pause, HUD, toasts and end screen; 1280x800, 1024x768, 390x844 (DPR 2, touch: D-pad incl. sliding,
  Jump on the surface, multi-touch walk + attack, Smith, Ladder, Camp, ⏸) and 844x390. **A real-time run without debug on
  `cycle=short`:** walked to the shaft, dug, paused 5 s, R back to camp, dusk, the stone, a night fought with Space, a faint in
  the last seconds, dawn of day 2 at 99 s wall clock, the save holding day 2. No console errors or exceptions in any run.
- **Findings fixed:**
  1. `26e23b3` (high) Holding Space while dying auto-repeated into the end screen, and letting go pressed the focused Play
     again: the end screen was skipped and a new game started. Repeated Space / Enter keydowns are swallowed while a menu is
     open; a fresh press still works (seen both ways).
  2. `c9884a3` (medium) A fainted player stood at the hut drawn white all night: the fast night never counted the hurt flash
     down. `faint()` clears the timers (test), and the fainted player is drawn lying down.
  3. `6485d9e` (medium, owner requirement PR-7) The stone rolled by itself while the smith kept hammering. He now walks to it
     at the end of dusk, pushes it over the entrance from the right, walks back, and pushes it away from the left at dawn.
  4. `76a9e40` (medium, PR-11) With the fog on, the moment of winning showed only the lantern's circle of the prize room. The
     room's glow now pushes the dark back over 1.2 s, so the whole hoard shows behind the end screen.
  5. `7daffe3` (medium, reported by the implementer) New game kept an older save, so Continue could bring back a game the
     player had left. A New game now deletes it at once (not with `debug`). Supersedes that sentence of D15.
  6. `d10efd0` (low, reported) A run that scored 0 (e.g. `death=hard` on night 1) entered the best scores. **Decision:** it is
     not recorded (`recordRun`, test; S-4 text says so). Alternative: keep it as a "you played" entry; the list is for scores.
  7. `138181f` (low, reported) The title card scrolled at 1280x800 (more with Continue and five scores), and on a 390x844 phone
     the Continue / New game buttons were below the fold under six how-to lines. Wide screens now put how to play beside the
     menu and the scores (no scroll at 1280x800 or 1024x768 in EN and SV); narrow screens show the buttons right under the
     tagline. The same commit adds the storage note on the title (S-4 asked for it there too) and makes the debug line the last
     row of the HUD stack, so it never covers a chip (reported).
  8. `cc12a1e` (low) The smith's list is taller than the panel and the potion and the vault key sit at the bottom, so a ready
     recipe could be out of sight. The panel opens scrolled to the first recipe that can be made; the tier order is kept.
  9. `184e581` (low) The Swedish wooden pickaxe was "Träspade" (a spade); now "Trähacka". On short landscape screens the toasts
     sat at a fixed 76 px and covered the debug line; they now follow the HUD's height there too.
- **Open, not fixed (for the owner):**
  - How to play speaks of the arrow keys and Space also on touch devices (the touch controls line under it is right).
  - Walkers and runners differ only by size and colour; at night, at a distance, they are easy to mix up (by design so far).
  - The `regrow` event of the hand-off contract is never emitted (the trees regrow at `dusk`; nothing listens to `regrow`).
  - The moon can sink below the treeline late at night and peeks out between the far pines (cosmetic).
  - A zombie that is mid-drop at dawn would walk back to its tree in the air (cannot happen with the current wake plan, which
    wakes every zombie in the first half of the night).
- **Not verified:** real phones and fingers, Safari and Firefox, sound by ear (V-3), 60 fps on a mid-range phone (headless ran
  at 60), a full 25-minute game in real time, a screen reader.

## D18 — 2026-11-27 — The first-run guide (GU-1, root T-6, root D-27)
- **Owner's request:** when the player starts the game for the first time, a guide introduces the vital game concepts,
  and it can be run again; the same way in every game.
- **Chosen:** the shared kit guide (root D-27): the cards are data in `src/guide.js` (icon + text key per card), the texts
  live in `src/i18n.js` next to the rest (`<key>Title`, `<key>Text`, `<key>Touch`), and the kit's own dialog words come in
  through `withGuideStrings`. `main.js` calls `setupGuide()` and `showFirstTime()` once the start screen shows, and binds
  the 📖 Guide buttons on the title and pause screens. The seen version is stored under this game's prefix as `guide`.
- **Cards:** Digging by day, gathering, the smith, getting out before dark (hold R / Camp), fighting the zombies, the prize room and the vault key (and the autosave). Written from the How to play texts and the game's real rules (numbers checked in `src/config.js`).
- **Assumed:** "the first time" is the first time the game is opened, not the first press of Start (one rule for every
  game, including the ones with Continue, Levels or Arcade); the guide closes back to the start screen and does not start
  a game by itself.
- **Not done:** not checked in a browser in this change (the agent session could not start Chrome); unit tests only.

## D19 — 2026-11-27 — The first-run guide checked in a browser (GU-1, root D-28)
- Supersedes the "Not done" line of D18. Checked in headless Chrome 158 over the DevTools protocol (throwaway scripts outside the repo, `python3 -m http.server`), from a cleared `localStorage`: the guide opens by itself on the first visit with focus on Next and the page inert; → steps; P while it is open neither pauses nor starts the game; Tab stays inside; Esc closes it back to the start screen and stores `guide` = 1 under the game's prefix; a reload does not open it again; the start screen's Guide button opens it with Close instead of Skip; Enter walks to Got it, which closes it and hands focus back to the button; started, paused with P, the pause screen's Guide button opens it over the pause screen and Esc leaves the game paused; Swedish (`?lang=sv`) shows Stäng / Nästa / "1 av n" and Swedish cards; with touch emulation at 390x844, 667x375 and 320x568 the card fits on screen and shows the touch wording; no page errors or console warnings.
- **Not done:** a real phone, Safari.


## D20 — 2026-11-28 — A backstory on the launcher, and the facts it reads (BS-1, root D-29)
- **Owner's request:** every game comes with a backstory, shown from the launcher, with images and animations, and
  dynamic. The owner picked the picture-book format from three proposals (root D-29).
- **Chosen:** the story is data, `story.json` next to `game.json`, with its art in `story/` (`camp.svg` (the hut, the fire and the mine between the trees) and `stone.svg` (rolled over the mine with the `roll` animation)); the launcher's kit
  dialog plays it. Pages: the camp, by day, dusk (the stone), night (zombies drop from the trees), the prize room, and your nights in the forest (after a first game). The texts follow this game's rules and guide.
- **The facts:** `the-dangerous-forest.story` = `{ games, best, days, prizes }`. `src/scores.js`: `storyFacts(prev, scores, entry)`, stored by `recordRun` after every game that is recorded: not a debug run and not a game that scored nothing (D17 holds for the story too). Best score and days also come from the best-score list.
- **Assumed:** the story text and art were written for this change; games played and prize rooms opened count from the first game after this change.
- **Alternatives:** the launcher reading this game's own save keys (it would have to know their formats); no facts (the
  story could not change for returning players).

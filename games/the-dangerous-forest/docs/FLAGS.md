# Feature Flags

Flags live in `src/flags.js` (`DEFAULT_FLAGS`): the schema is this game's, the parser comes from the shared kit
(`src/kit/flags.js`, generated from the repo's `kit/flags.js`). Set them in the URL query string, e.g.
`http://localhost:8000/games/the-dangerous-forest/?cycle=short&climb=ladders`.

Precedence: **URL query > default**. There is no settings screen; the in-game sound toggle lasts for the session only.

Booleans accept `1/0/true/false/on/off/yes/no` (any case, spaces ignored). Unknown flags and invalid values are ignored
(the default applies). **Any new flag must be added here.**

| Flag | Type | Default | Values / meaning |
|------|------|---------|------------------|
| `cycle` | enum | `normal` | Length of a day and a night: `normal` (day 150 s, night 90 s) or `short` (day 60 s, night 40 s). DN-1, D4. |
| `nightfall` | enum | `lockin` | What happens when night falls while you are still in the mine: `lockin` (the stone shuts you in; the night passes without you, so no zombie loot) or `pullout` (the smith hauls you up to the camp just before he closes the mine). DN-4, D5. |
| `climb` | enum | `walls` | How you get up in the mine: `walls` (climb wherever there is rock beside you, or a ladder) or `ladders` (only on ladders, which the smith makes from wood). MI-3, D6. |
| `death` | enum | `soft` | `soft` (at 0 health you faint, lose half of what you carry and wake up at dawn) or `hard` (the forest wins: the game ends, the score so far counts). NI-6, D7. |
| `difficulty` | enum | `normal` | `easy`, `normal`, `hard`: how many zombies come each night and how hard they hit. NI-2. |
| `fog` | bool | `true` | Darkness in the mine: only what your lantern lights (and what you have seen) is visible. MI-6. |
| `seed` | int | random | World seed, `0`-`2147483647`: the mine, the gems, the trees and the zombies. |
| `touch` | enum | `auto` | Touch controls: `auto` (on touch devices), `on`, `off`. |
| `sound` | bool | `true` | Sound effects. |
| `debug` | bool | `false` | Shows FPS, the seed and the time of day, a 4× time button and a "skip to dusk" button, and exposes `window.__game` (`state`, ...). Games with debug on are not saved and not recorded in the best scores. |

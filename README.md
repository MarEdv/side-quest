# 🎮 Side Quest Project

A collection of small single-player browser games about getting distracted, behind one launcher page.

**Play:** https://maredv.github.io/side-quest/

| Game | What it is |
|------|------------|
| [Garden Day](games/garden-day/) | Finish the garden chores before sunset while your wife hands out side quests. |
| [Poo Sandwich](games/poo-sandwich/) | Survive the office work day while your boss throws poo sandwiches at you. |
| [Gem Miner](games/gem-miner/) | Dig for gems, buy better hatchets and find the Diamond of Your Dreams. |
| [Train Attendant](games/train-attendant/) | Keep a train full of passengers happy while the train manager radios you side quests. |
| [The Driver](games/the-driver/) | Three minutes behind the wheel, first person: weave through the traffic from afternoon to night. |
| [The Dangerous Forest](games/the-dangerous-forest/) | Mine gems by day, fight the zombies that drop from the trees by night, upgrade at the smith's and find the prize room. |

Every card also has a **📜 Backstory** button: a short animated picture book about the game, which changes as you play.

Install it as an app with the **Install app** button (Chrome, Edge, Android), or on iPhone / iPad via Share > **Add to Home
Screen**. Games open inside the app. Once the launcher has been opened online, every game also works offline (a service
worker keeps a copy of the whole site).

Zero dependencies: vanilla JS ES modules, no build step. Each game lives in its own folder with its own README,
tests and docs.

## Develop

```sh
npm start          # http://localhost:8000 (launcher), games at /games/<slug>/
npm test           # launcher + registry tests, then every game's tests
npm run registry   # rebuild games.json from games/*/game.json, and the sw.js precache list
```

## Add a game

Put it in `games/<slug>/` with an `index.html` and a `game.json`, then run `npm run registry`.
Details (including how to bring along another repo's git history): [docs/ADDING-A-GAME.md](docs/ADDING-A-GAME.md).

## Docs

- Launcher requirements: [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md)
- Decisions: [docs/DECISIONS.md](docs/DECISIONS.md)

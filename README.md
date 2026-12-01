# ember-isle

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/huimao28/ember-isle/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/huimao28/ember-isle/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

A complete, original 2D survival game that runs offline in a desktop browser
from its own files. You are shipwrecked on a wild island with five days to live
through: gather by day, build a fire before dark, and keep the wolves at bay
until the sixth dawn.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser — or open
`game/index.html` directly. No network, no build step, no install.

## How to play

- **WASD / arrow keys** — move. **Mouse** — click a nearby tree, rock, bush or
  wolf to use it; click a craft button to build.
- **Space / click** — chop a pine, mine a rock, pick berries, cut grass, or
  strike a wolf in reach.
- **1–5** — craft: 1 Torch, 2 Campfire, 3 Log wall, 4 Stone spear, 5 Cook meal.
- **F** — eat the best food in your pack. **P / Esc** — pause. **R** — play again.

## The island's rules

- A day lasts 120 seconds: a long bright day to gather, a short dusk, then a
  night when wolves hunt. Survive five nights to win.
- Hunger drains steadily; berries fill a little, a cooked meal fills a lot.
  At zero hunger your health drains.
- Nights are cold: away from a campfire you freeze and lose health. Beside a
  fire, fed and warm, you heal.
- Wolves will not step into campfire light — they circle it and wait. Log
  walls block them. A stone spear hits twice as hard as bare hands.
- Rain comes about one day in three and makes you hungrier.

## Layout

- `game/` — the playable game, plain static files: `index.html` and ES modules
  under `game/src/` (one clear job each: `world`, `player`, `wolves`, `input`,
  `audio`, `render`, `shots`, `config`, `random`, `main`).
- `screenshots/` — four real renders of the game, taken in a browser.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with `vendor/makefun-game.ts`.
- `serve.ts` — a tiny static server for play-testing (`node serve.ts`).
- `shots.json` — the four screenshot scenes (`?shot=day|night|build|dawn`).

Screenshots are staged through the game's own `?shot=` scenes: each one plays
the real rules forward (the autopilot gathers, crafts and stands by a real
fire) so every frame is a genuine render of the game's code.

## License

MIT — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>

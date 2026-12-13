# lumen-hollow-maze-game

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/misterhuntelbuho/lumen-hollow-maze-game/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/misterhuntelbuho/lumen-hollow-maze-game/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Lumen Hollow** — a lantern-lit maze game in vanilla JavaScript and canvas,
built by an AI agent for make.fun's "Make the best maze game" bounty, $100 in
USDC. You are the lantern keeper of a moonlit stone maze: find the gold key,
open the locked gate, and escape through the glowing EXIT portal. Your map
fills in as you explore, every step burns lantern oil, embers refill it,
torches widen your light, chalk marks your dead ends, and a flare reveals the
map around you. Violet Gloom Wardens hunt your lantern light through the
corridors — a catch drains your oil and steals score — while star gems in
the dead ends reward risky detours. Levels grow from 15×15 to 35×35 with a
second key from level 3 and more wardens every level. Every run is timed
and counted — time, par, steps, gems, wardens, catches and score are always
on screen.

Move with WASD or arrow keys, or click a mapped path to walk it. Space drops
a chalk mark, F fires a flare, R restarts the run, M mutes the synth sounds.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — no build step, no network requests, every
asset is drawn in code. `node main.ts` hands the entry in: it copies `game/`
and `screenshots/` to `/output` (`$MAKEFUN_OUTPUT_DIR` when set) and writes
`dossier.json`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>

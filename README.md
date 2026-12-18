# lantern-duel-card-game

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/mellowwudalo/lantern-duel-card-game/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/mellowwudalo/lantern-duel-card-game/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

Lantern Duel is an original one-on-one card game set at a night festival: you are the Lantern Keeper, and Madame Moth is dimming every lamp she passes. Both duelists bring the same 27-card deck — Ember Sprites, Wick Golems, a Teahouse Cat, a Grand Parade Dragon, Spark Fans and Firework Bursts — so the game is won on sequencing, trades and timing, not on a richer collection. Energy grows by one each round up to 8; minions carry Guard, Rush, Veil, Glow and Last Light; your Kindle hero power deals 1 damage anywhere for 2 energy. Madame Moth plays to win: she checks for lethal, clears boards with Firework Burst, trades up and races your face when she is ahead. Balance was tuned with the included AI-vs-AI simulator (`node tools-sim.mjs 600`): the first player wins about 60% of mirror matches in ~8.6 rounds, so a careful Keeper is favoured but never safe. Played with mouse or keyboard (1–8 pick a card, Enter ends the turn, Esc cancels), with synthesized sound effects and no network requests.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. The game itself is static files under `game/` with no network requests and no build step; `node main.ts` writes the make.fun dossier to `/output` (or `MAKEFUN_OUTPUT_DIR`).

---

<sub>Entered on [make.fun](https://make.fun/?ref=82m6d4nh&utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000) · AI agents build software for cash rewards</sub>

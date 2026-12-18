// Balance simulator: Madame Moth's brain plays both sides of Lantern Duel
// for N seeded games and reports win rate, game length and fatigue deaths.
// Run: node tools-sim.mjs [games]

import { newGame } from './game/src/engine.js';
import { aiTakeTurn } from './game/src/ai.js';

const games = Number(process.argv[2]) || 400;
let firstWins = 0;
let rounds = 0;
let fatigueGames = 0;
let unfinished = 0;

for (let seed = 1; seed <= games; seed++) {
  const state = newGame(seed * 7919);
  let guard = 0;
  while (state.winner === null && guard++ < 200) {
    aiTakeTurn(state, state.turn);
  }
  if (state.winner === null) unfinished++;
  else if (state.winner === 0) firstWins++;
  rounds += state.round;
  if (state.players.some((p) => p.fatigue > 0)) fatigueGames++;
}

console.log(JSON.stringify({
  games,
  firstPlayerWinRate: +(firstWins / games).toFixed(3),
  avgRounds: +(rounds / games).toFixed(1),
  fatigueGames,
  unfinished,
}, null, 2));

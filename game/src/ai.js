// Madame Moth's brain. aiStep performs exactly one action (play a card,
// attack, use the hero power, or end the turn) and returns a short label,
// so the UI can animate her turn beat by beat and the simulator can run
// whole games headlessly. She plays to win: lethal first, then the board,
// then the face — but she is beatable, which is the point.

import { CARDS } from './cards.js';
import {
  attack, attackTargets, canPlay, canUsePower, endTurn, findMinion,
  playCard, readyAttackers, usePower,
} from './engine.js';

function boardValue(board) {
  return board.reduce((sum, m) => sum + m.atk * 1.2 + m.hp, 0);
}

function burnInHand(state, side) {
  const p = state.players[side];
  let burn = 0;
  let energy = p.energy;
  const spells = p.hand
    .map((id) => CARDS[id])
    .filter((c) => c.id === 'spark_fan' || c.id === 'paper_storm')
    .sort((a, b) => a.cost - b.cost);
  for (const c of spells) {
    if (c.cost <= energy) {
      energy -= c.cost;
      burn += c.id === 'spark_fan' ? 2 : 3;
    }
  }
  if (!p.powerUsed && energy >= 2) burn += 1;
  return burn;
}

function readyDamage(state, side) {
  const guards = state.players[1 - side].board.some((m) => m.keywords.includes('guard'));
  if (guards) return 0;
  return readyAttackers(state, side).reduce((s, m) => s + m.atk, 0);
}

function pickRemovalTarget(state, side, damage) {
  const foe = state.players[1 - side];
  // Kill the scariest thing the spell can kill; otherwise soften the biggest.
  const killable = foe.board.filter((m) => !m.veil && m.hp <= damage && m.atk >= 3);
  if (killable.length) return killable.sort((a, b) => b.atk - a.atk)[0];
  const big = foe.board.filter((m) => m.atk >= 5 && !m.veil);
  if (big.length && damage >= 3) return big.sort((a, b) => b.atk - a.atk)[0];
  return null;
}

function tryPlayCard(state, side) {
  const p = state.players[side];
  const foe = state.players[1 - side];
  const lethal = readyDamage(state, side) + burnInHand(state, side) >= foe.hp;

  // 1. Lethal burn goes to the face.
  if (lethal) {
    const idx = p.hand.findIndex((id, i) => (id === 'spark_fan' || id === 'paper_storm') && canPlay(state, side, i));
    if (idx >= 0) {
      playCard(state, side, idx, { side: 1 - side, uid: 'hero' });
      return 'burn';
    }
  }

  // 2. Firework Burst when it clears real value.
  const fw = p.hand.indexOf('firework_burst');
  if (fw >= 0 && canPlay(state, side, fw)) {
    const kills = foe.board.filter((m) => !m.veil && m.hp <= 2).length;
    if (kills >= 2 || (foe.board.length >= 3 && boardValue(foe.board) > boardValue(p.board))) {
      playCard(state, side, fw);
      return 'aoe';
    }
  }

  // 3. Removal for a threat worth removing.
  for (const [id, dmg] of [['paper_storm', 3], ['spark_fan', 2]]) {
    const idx = p.hand.indexOf(id);
    if (idx >= 0 && canPlay(state, side, idx)) {
      const target = pickRemovalTarget(state, side, dmg);
      if (target) {
        playCard(state, side, idx, { side: 1 - side, uid: target.uid });
        return 'removal';
      }
    }
  }

  // 4. The biggest affordable minion (curve out).
  let best = -1;
  let bestCost = -1;
  p.hand.forEach((id, i) => {
    const c = CARDS[id];
    if (c.kind === 'minion' && canPlay(state, side, i) && c.cost > bestCost) {
      best = i;
      bestCost = c.cost;
    }
  });
  if (best >= 0) {
    playCard(state, side, best);
    return 'minion';
  }

  // 5. Buff the biggest ready attacker, or a Guard that will hold the line.
  const buff = p.hand.indexOf('bright_blessing');
  if (buff >= 0 && canPlay(state, side, buff) && p.board.length > 0) {
    const ready = readyAttackers(state, side);
    const pool = ready.length ? ready : p.board;
    const target = [...pool].sort((a, b) => b.atk - a.atk)[0];
    if (ready.length || target.keywords.includes('guard')) {
      playCard(state, side, buff, { side, uid: target.uid });
      return 'buff';
    }
  }

  // 6. Heal and draw when hurt or running low on cards.
  for (const id of ['second_dawn', 'warm_tea']) {
    const idx = p.hand.indexOf(id);
    if (idx >= 0 && canPlay(state, side, idx) && (p.hp <= 15 || p.hand.length <= 3)) {
      playCard(state, side, idx);
      return 'heal';
    }
  }

  // 7. Paper Storm as a draw spell if energy would otherwise rot.
  const storm = p.hand.indexOf('paper_storm');
  if (storm >= 0 && canPlay(state, side, storm) && p.energy >= 6 && foe.board.length === 0) {
    playCard(state, side, storm, { side: 1 - side, uid: 'hero' });
    return 'draw';
  }
  return null;
}

function tryAttack(state, side) {
  const foe = state.players[1 - side];
  const ready = readyAttackers(state, side);
  if (ready.length === 0) return null;
  const legal = attackTargets(state, side);
  const legalMinions = legal
    .filter((t) => t.uid !== 'hero')
    .map((t) => findMinion(state, t.side, t.uid))
    .filter(Boolean);
  const canFace = legal.some((t) => t.uid === 'hero');
  const lethal = canFace && ready.reduce((s, m) => s + m.atk, 0) >= foe.hp;

  // Biggest attacker first: trades get decided while options are open.
  const attacker = [...ready].sort((a, b) => b.atk - a.atk)[0];

  if (lethal) {
    attack(state, side, attacker.uid, { side: 1 - side, uid: 'hero' });
    return 'face';
  }

  // Favourable trades: kill something that matters and live, or trade up.
  let bestTrade = null;
  let bestScore = 0;
  for (const defender of legalMinions) {
    const kills = !defender.veil && attacker.atk >= defender.hp;
    const dies = defender.atk >= attacker.hp && !attacker.veil;
    let score = -Infinity;
    if (kills && !dies) score = defender.atk * 2 + defender.hp;
    else if (kills && dies && defender.atk > attacker.atk) score = (defender.atk - attacker.atk) * 2;
    else if (defender.keywords.includes('guard') && kills) score = 4 + defender.atk;
    else if (defender.keywords.includes('guard') && attacker.atk >= 4) score = 1;
    if (score > bestScore) {
      bestScore = score;
      bestTrade = defender;
    }
  }
  // Small attackers clear small Guards so the big ones can go face.
  const guards = legalMinions.filter((m) => m.keywords.includes('guard'));
  if (!canFace && guards.length > 0 && !bestTrade) {
    const small = [...ready].sort((a, b) => a.atk - b.atk)
      .find((m) => guards.some((g) => !g.veil && m.atk >= g.hp));
    if (small) {
      const g = guards.find((x) => !x.veil && small.atk >= x.hp);
      attack(state, side, small.uid, { side: 1 - side, uid: g.uid });
      return 'trade';
    }
    // No clean answer: chip the weakest Guard with the smallest attacker.
    const weakest = [...guards].sort((a, b) => a.hp - b.hp)[0];
    const chipper = [...ready].sort((a, b) => a.atk - b.atk)[0];
    attack(state, side, chipper.uid, { side: 1 - side, uid: weakest.uid });
    return 'trade';
  }
  if (bestTrade && (bestScore >= 5 || foe.board.length > state.players[side].board.length)) {
    attack(state, side, attacker.uid, { side: 1 - side, uid: bestTrade.uid });
    return 'trade';
  }
  if (canFace) {
    attack(state, side, attacker.uid, { side: 1 - side, uid: 'hero' });
    return 'face';
  }
  if (bestTrade) {
    attack(state, side, attacker.uid, { side: 1 - side, uid: bestTrade.uid });
    return 'trade';
  }
  return null;
}

function tryPower(state, side) {
  if (!canUsePower(state, side)) return null;
  const foe = state.players[1 - side];
  const p = state.players[side];
  // Only spend the energy if no card play is being saved for.
  const playable = p.hand.some((id, i) => canPlay(state, side, i) && CARDS[id].kind === 'minion');
  if (playable && p.energy < 4) return null;
  const oneHp = foe.board.find((m) => m.hp === 1 && !m.veil && m.atk >= 2);
  if (oneHp) {
    usePower(state, side, { side: 1 - side, uid: oneHp.uid });
    return 'power';
  }
  if (p.energy >= 2) {
    usePower(state, side, { side: 1 - side, uid: 'hero' });
    return 'power';
  }
  return null;
}

// One AI action. Returns 'end' when the turn is over.
export function aiStep(state, side) {
  if (state.winner !== null) return 'end';
  const played = tryPlayCard(state, side);
  if (played) return played;
  const attacked = tryAttack(state, side);
  if (attacked) return attacked;
  const powered = tryPower(state, side);
  if (powered) return powered;
  // A late minion may have become playable after attacks? No — but a buff
  // target may exist now. One more play pass, then end.
  const late = tryPlayCard(state, side);
  if (late) return late;
  endTurn(state);
  return 'end';
}

export function aiTakeTurn(state, side) {
  let guard = 0;
  while (state.winner === null && state.turn === side && guard++ < 60) {
    if (aiStep(state, side) === 'end') break;
  }
}

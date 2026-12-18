// Lantern Duel rules engine: pure state transitions, no DOM. The UI and the
// AI both drive a game through these functions, and the headless simulator
// in the repo root plays AI-vs-AI games through them to check balance.

import { CARDS, DECK_RECIPE, HEROES } from './cards.js';

export const MAX_BOARD = 5;
export const MAX_HAND = 8;
export const MAX_ENERGY = 8;
export const HERO_HP = 24;
export const POWER_COST = 2;

// Small deterministic RNG so ?seed= games and screenshots reproduce exactly.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function next() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function shuffled(list, rng) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

let nextUid = 1;

export function makeMinion(cardId) {
  const c = CARDS[cardId];
  return {
    uid: nextUid++,
    cardId,
    name: c.name,
    glyph: c.glyph,
    hue: c.hue,
    atk: c.atk,
    hp: c.hp,
    maxHp: c.hp,
    keywords: [...c.keywords],
    veil: c.keywords.includes('veil'),
    sick: !c.keywords.includes('rush'),
    attacked: false,
  };
}

function makePlayer(side, rng) {
  return {
    side,
    hero: HEROES[side],
    hp: HERO_HP,
    maxHp: HERO_HP,
    deck: shuffled(DECK_RECIPE, rng),
    hand: [],
    board: [],
    energy: 0,
    maxEnergy: 0,
    fatigue: 0,
    powerUsed: false,
  };
}

export function newGame(seed = 1) {
  const rng = makeRng(seed);
  const state = {
    seed,
    rng,
    players: [makePlayer(0, rng), makePlayer(1, rng)],
    turn: 0, // whose turn it is: 0 = keeper (you), 1 = Madame Moth
    round: 1,
    winner: null,
    log: [],
    fx: [], // transient effects the UI animates: {kind, side, uid, amount}
  };
  for (let i = 0; i < 4; i++) drawCard(state, 0, true);
  // Madame Moth moves second, so she starts with an extra card: the
  // simulator showed a 74% first-player win rate without it.
  for (let i = 0; i < 5; i++) drawCard(state, 1, true);
  state.players[1].hp = HERO_HP + 2;
  state.players[1].maxHp = HERO_HP + 2;
  log(state, 'The festival lights are lit. Your move, Keeper.');
  startTurn(state, 0, true);
  return state;
}

export function log(state, text) {
  state.log.push(text);
  if (state.log.length > 40) state.log.shift();
}

export function drawCard(state, side, silent = false) {
  const p = state.players[side];
  if (p.deck.length === 0) {
    p.fatigue += 1;
    damageHero(state, side, p.fatigue, 'the dark');
    if (!silent) log(state, `${p.hero.name} reaches into an empty deck and takes ${p.fatigue} fatigue damage.`);
    return null;
  }
  const cardId = p.deck.pop();
  if (p.hand.length >= MAX_HAND) {
    if (!silent) log(state, `${p.hero.name}'s hand is full; ${CARDS[cardId].name} burns away.`);
    return null;
  }
  p.hand.push(cardId);
  return cardId;
}

export function startTurn(state, side, first = false) {
  const p = state.players[side];
  state.turn = side;
  if (side === 0 && !first) state.round += 1;
  p.maxEnergy = Math.min(MAX_ENERGY, p.maxEnergy + 1);
  p.energy = p.maxEnergy;
  p.powerUsed = false;
  for (const m of p.board) {
    m.sick = false;
    m.attacked = false;
  }
  if (!first) drawCard(state, side);
}

export function endTurn(state) {
  if (state.winner !== null) return;
  const next = 1 - state.turn;
  log(state, next === 0 ? '— Your turn —' : '— Madame Moth\'s turn —');
  startTurn(state, next);
}

export function findMinion(state, side, uid) {
  return state.players[side].board.find((m) => m.uid === uid) || null;
}

function checkWinner(state) {
  const [a, b] = state.players;
  if (a.hp <= 0 && b.hp <= 0) state.winner = a.hp >= b.hp ? 0 : 1;
  else if (b.hp <= 0) state.winner = 0;
  else if (a.hp <= 0) state.winner = 1;
  if (state.winner !== null) {
    log(state, state.winner === 0
      ? 'Madame Moth folds her wings. The festival burns bright — you win!'
      : 'The last lantern gutters out. Madame Moth wins this time.');
  }
}

export function damageHero(state, side, amount, source = '') {
  if (amount <= 0 || state.winner !== null) return;
  const p = state.players[side];
  p.hp -= amount;
  state.fx.push({ kind: 'dmg', side, uid: 'hero', amount });
  if (source) log(state, `${p.hero.name} takes ${amount} damage${source ? ` from ${source}` : ''}. (${Math.max(0, p.hp)} left)`);
  checkWinner(state);
}

export function healHero(state, side, amount) {
  const p = state.players[side];
  const healed = Math.min(amount, p.maxHp - p.hp);
  p.hp += healed;
  if (healed > 0) state.fx.push({ kind: 'heal', side, uid: 'hero', amount: healed });
  return healed;
}

// Damage to a minion; Veil swallows the first hit entirely. Returns true if it died.
export function damageMinion(state, side, minion, amount) {
  if (amount <= 0) return false;
  if (minion.veil) {
    minion.veil = false;
    state.fx.push({ kind: 'veil', side, uid: minion.uid, amount: 0 });
    log(state, `${minion.name}'s veil shatters, unharmed.`);
    return false;
  }
  minion.hp -= amount;
  state.fx.push({ kind: 'dmg', side, uid: minion.uid, amount });
  if (minion.hp <= 0) {
    killMinion(state, side, minion);
    return true;
  }
  return false;
}

function killMinion(state, side, minion) {
  const p = state.players[side];
  p.board = p.board.filter((m) => m.uid !== minion.uid);
  state.fx.push({ kind: 'death', side, uid: minion.uid, amount: 0 });
  log(state, `${minion.name} is snuffed out.`);
  if (minion.keywords.includes('lastlight')) {
    const foe = 1 - side;
    log(state, `${minion.name}'s Last Light flares for 1 damage to all enemy minions.`);
    for (const m of [...state.players[foe].board]) damageMinion(state, foe, m, 1);
  }
}

// Can this card be played right now (ignoring target choice)?
export function canPlay(state, side, handIndex) {
  const p = state.players[side];
  const card = CARDS[p.hand[handIndex]];
  if (!card || state.winner !== null || state.turn !== side) return false;
  if (card.cost > p.energy) return false;
  if (card.kind === 'minion' && p.board.length >= MAX_BOARD) return false;
  if (card.target === 'friendly_minion' && p.board.length === 0) return false;
  return true;
}

export function needsTarget(card) {
  return card.kind === 'spell' && card.target !== 'none';
}

// Legal targets for a spell or the hero power, as {side, uid} ('hero' for heroes).
export function legalTargets(state, side, card) {
  const foe = 1 - side;
  const out = [];
  if (!card || card.target === 'friendly_minion') {
    for (const m of state.players[side].board) out.push({ side, uid: m.uid });
    return out;
  }
  // 'any': both heroes and every minion.
  out.push({ side: foe, uid: 'hero' }, { side, uid: 'hero' });
  for (const m of state.players[foe].board) out.push({ side: foe, uid: m.uid });
  for (const m of state.players[side].board) out.push({ side, uid: m.uid });
  return out;
}

function applyDamageTarget(state, target, amount, source) {
  if (target.uid === 'hero') {
    damageHero(state, target.side, amount, source);
  } else {
    const m = findMinion(state, target.side, target.uid);
    if (m) damageMinion(state, target.side, m, amount);
  }
}

export function playCard(state, side, handIndex, target = null) {
  if (!canPlay(state, side, handIndex)) return false;
  const p = state.players[side];
  const card = CARDS[p.hand[handIndex]];
  if (needsTarget(card) && !target) return false;
  p.hand.splice(handIndex, 1);
  p.energy -= card.cost;
  const who = side === 0 ? 'You play' : 'Madame Moth plays';
  if (card.kind === 'minion') {
    const m = makeMinion(card.id);
    p.board.push(m);
    state.fx.push({ kind: 'summon', side, uid: m.uid, amount: 0 });
    log(state, `${who} ${card.name} (${card.atk}/${card.hp}).`);
    return true;
  }
  log(state, `${who} ${card.name}.`);
  state.fx.push({ kind: 'spell', side, uid: target ? target.uid : 'hero', amount: 0 });
  switch (card.id) {
    case 'spark_fan':
      applyDamageTarget(state, target, 2, 'Spark Fan');
      break;
    case 'paper_storm':
      applyDamageTarget(state, target, 3, 'Paper Storm');
      drawCard(state, side);
      break;
    case 'warm_tea': {
      const healed = healHero(state, side, 5);
      log(state, `${p.hero.name} sips warm tea and recovers ${healed} health.`);
      drawCard(state, side);
      break;
    }
    case 'second_dawn': {
      const healed = healHero(state, side, 4);
      log(state, `A second dawn breaks; ${p.hero.name} recovers ${healed} health.`);
      drawCard(state, side);
      drawCard(state, side);
      break;
    }
    case 'bright_blessing': {
      const m = findMinion(state, target.side, target.uid);
      if (m) {
        m.atk += 2;
        m.hp += 2;
        m.maxHp += 2;
        state.fx.push({ kind: 'buff', side: target.side, uid: m.uid, amount: 2 });
        log(state, `${m.name} glows brighter: now ${m.atk}/${m.hp}.`);
      }
      break;
    }
    case 'firework_burst': {
      const foe = 1 - side;
      log(state, 'Fireworks burst over the enemy side!');
      for (const m of [...state.players[foe].board]) damageMinion(state, foe, m, 2);
      break;
    }
    default:
      break;
  }
  checkWinner(state);
  return true;
}

export function readyAttackers(state, side) {
  return state.players[side].board.filter((m) => !m.sick && !m.attacked && m.atk > 0);
}

// Legal attack targets for a minion: Guard minions must be attacked first.
export function attackTargets(state, side) {
  const foe = 1 - side;
  const guards = state.players[foe].board.filter((m) => m.keywords.includes('guard'));
  if (guards.length > 0) return guards.map((m) => ({ side: foe, uid: m.uid }));
  const out = [{ side: foe, uid: 'hero' }];
  for (const m of state.players[foe].board) out.push({ side: foe, uid: m.uid });
  return out;
}

export function attack(state, side, attackerUid, target) {
  if (state.winner !== null || state.turn !== side) return false;
  const attacker = findMinion(state, side, attackerUid);
  if (!attacker || attacker.sick || attacker.attacked || attacker.atk <= 0) return false;
  const legal = attackTargets(state, side);
  if (!legal.some((t) => t.side === target.side && t.uid === target.uid)) return false;
  attacker.attacked = true;
  state.fx.push({ kind: 'attack', side, uid: attacker.uid, amount: attacker.atk });
  if (target.uid === 'hero') {
    log(state, `${attacker.name} strikes ${state.players[target.side].hero.name} for ${attacker.atk}.`);
    damageHero(state, target.side, attacker.atk, attacker.name);
    if (attacker.keywords.includes('glow')) healHero(state, side, attacker.atk);
    return true;
  }
  const defender = findMinion(state, target.side, target.uid);
  if (!defender) return false;
  log(state, `${attacker.name} (${attacker.atk}/${attacker.hp}) attacks ${defender.name} (${defender.atk}/${defender.hp}).`);
  const dealt = attacker.atk;
  damageMinion(state, target.side, defender, dealt);
  if (attacker.keywords.includes('glow')) healHero(state, side, dealt);
  // The defender strikes back even if the first blow killed it.
  if (defender.atk > 0 && findMinion(state, side, attacker.uid)) {
    damageMinion(state, side, attacker, defender.atk);
  }
  checkWinner(state);
  return true;
}

export function canUsePower(state, side) {
  const p = state.players[side];
  return state.winner === null && state.turn === side && !p.powerUsed && p.energy >= POWER_COST;
}

// Hero power: Kindle / Nibble — 2 energy, deal 1 damage to any character.
export function usePower(state, side, target) {
  if (!canUsePower(state, side) || !target) return false;
  const p = state.players[side];
  p.energy -= POWER_COST;
  p.powerUsed = true;
  log(state, `${p.hero.name} uses ${p.hero.power} for 1 damage.`);
  applyDamageTarget(state, target, 1, p.hero.power);
  checkWinner(state);
  return true;
}

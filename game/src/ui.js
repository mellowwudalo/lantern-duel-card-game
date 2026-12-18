// Lantern Duel table UI: renders engine state as DOM cards, routes clicks
// and keys into engine actions, animates Madame Moth's turn one beat at a
// time, and stages deterministic scenes for screenshots (?shot=...&seed=...).

import { CARDS, KEYWORD_TEXT } from './cards.js';
import {
  attack, attackTargets, canPlay, canUsePower, endTurn, findMinion,
  legalTargets, makeMinion, needsTarget, newGame, playCard, readyAttackers,
  usePower, POWER_COST,
} from './engine.js';
import { aiStep } from './ai.js';
import { isMuted, setMuted, sfx } from './audio.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || Math.floor(Math.random() * 1e9);
const shot = params.get('shot');

let state = newGame(seed);
let selection = null; // {type:'card',index} | {type:'minion',uid} | {type:'power'}
let aiTimer = null;
let started = false;

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const artBg = (hue) => `background: radial-gradient(circle at 50% 32%, hsl(${hue} 92% 82%), hsl(${hue} 78% 58%) 58%, hsl(${hue} 70% 38%));`;

function fitStage() {
  const scale = Math.min(innerWidth / 1280, innerHeight / 720);
  $('stage').style.transform = `translate(-50%,-50%) scale(${scale})`;
}
addEventListener('resize', fitStage);

// Strings of festival lanterns across the top, plus drifting glow dots.
function decorate() {
  const stage = $('stage');
  const colors = ['#ffb84d', '#ff7a5c', '#ffd98f', '#c99aff', '#7ee2a8'];
  for (let row = 0; row < 2; row++) {
    const wrap = document.createElement('div');
    wrap.className = 'string-lights';
    wrap.style.top = `${row * 26 - 6}px`;
    for (let i = 0; i < 22; i++) {
      const bulb = document.createElement('i');
      const x = (i / 21) * 1240 + 20;
      const sag = Math.sin((i / 21) * Math.PI) * 16;
      bulb.style.left = `${x}px`;
      bulb.style.top = `${14 + sag}px`;
      bulb.style.background = `radial-gradient(circle at 50% 38%, #fff6d8, ${colors[(i + row * 2) % colors.length]} 58%, #b96a1c)`;
      wrap.appendChild(bulb);
    }
    stage.appendChild(wrap);
  }
  for (let i = 0; i < 26; i++) {
    const dot = document.createElement('div');
    dot.className = 'lantern-dot';
    const size = 26 + ((i * 37) % 70);
    dot.style.width = dot.style.height = `${size}px`;
    dot.style.left = `${(i * 173) % 1240}px`;
    dot.style.top = `${90 + ((i * 211) % 580)}px`;
    dot.style.opacity = String(0.10 + ((i * 13) % 20) / 100);
    dot.style.animationDelay = `${(i % 7) * 0.6}s`;
    stage.appendChild(dot);
  }
}

function kwBadges(keywords) {
  if (!keywords.length) return '';
  return `<div class="kw-row">${keywords.map((k) => `<span class="kw">${KEYWORD_TEXT[k]}</span>`).join('')}</div>`;
}

function handCardHtml(cardId, index) {
  const c = CARDS[cardId];
  const playable = started && state.turn === 0 && canPlay(state, 0, index);
  const fan = (index - (state.players[0].hand.length - 1) / 2) * 2.2;
  const lift = Math.abs(index - (state.players[0].hand.length - 1) / 2) * 4;
  const sel = selection && selection.type === 'card' && selection.index === index ? ' selected' : '';
  const stats = c.kind === 'minion'
    ? `<div class="stat atk">${c.atk}</div><div class="stat hp">${c.hp}</div>` : '';
  return `<div class="card ${c.kind}${playable ? ' playable' : ' unplayable'}${sel}"
      data-hand="${index}" title="${esc(c.name)} — ${esc(c.text)}"
      style="transform: rotate(${fan}deg) translateY(${lift}px); z-index:${index + 1}">
    <div class="cost-gem">${c.cost}</div>${kwBadges(c.keywords || [])}
    <div class="art" style="${artBg(c.hue)}">${c.glyph}</div>
    <div class="cname">${esc(c.name)}</div>
    <div class="ctext">${esc(c.text)}</div>${stats}</div>`;
}

function minionHtml(m, side) {
  const ready = side === 0 && started && state.turn === 0 && !m.sick && !m.attacked && m.atk > 0;
  const sel = selection && selection.type === 'minion' && selection.uid === m.uid ? ' selected' : '';
  const target = isTargetable(side, m.uid) ? ' targetable' : '';
  const veil = m.veil ? ' veil-on' : '';
  const sick = m.sick && side === 0 ? ' sick' : '';
  const hurt = m.hp < m.maxHp ? ' hurt' : '';
  return `<div class="card minion${ready ? ' ready' : ''}${sel}${target}${veil}${sick}"
      data-minion="${side}:${m.uid}" title="${esc(m.name)} — ${esc(CARDS[m.cardId].text)}">
    ${kwBadges(m.keywords)}
    <div class="art" style="${artBg(m.hue)}">${m.glyph}</div>
    <div class="cname">${esc(m.name)}</div>
    <div class="stat atk">${m.atk}</div><div class="stat hp${hurt}">${m.hp}</div></div>`;
}

function heroHtml(side) {
  const p = state.players[side];
  const target = isTargetable(side, 'hero') ? ' targetable' : '';
  const cls = side === 0 ? 'player-hero' : 'enemy-hero';
  return `<div class="hero ${cls}${target}" data-hero="${side}">
    <div class="face">${p.hero.glyph}</div>
    <div><div class="hname">${esc(p.hero.name)}</div>
    <div class="htitle">${esc(p.hero.title)}</div></div>
    <div class="hp-badge">${Math.max(0, p.hp)}</div></div>`;
}

function currentTargets() {
  if (!selection || state.turn !== 0) return [];
  if (selection.type === 'minion') return attackTargets(state, 0);
  if (selection.type === 'power') return legalTargets(state, 0, { target: 'any' });
  if (selection.type === 'card') {
    const card = CARDS[state.players[0].hand[selection.index]];
    return card && needsTarget(card) ? legalTargets(state, 0, card) : [];
  }
  return [];
}

function isTargetable(side, uid) {
  return currentTargets().some((t) => t.side === side && t.uid === uid);
}

function render() {
  const [me, foe] = state.players;
  $('enemy-row').innerHTML = `<div class="hero-row enemy">
      <div class="deck-info">Deck<br><b>${foe.deck.length}</b></div>
      ${heroHtml(1)}
      <div class="hand-backs">${foe.hand.map(() => '<div class="card-back">🦋</div>').join('')}</div>
      <div class="deck-info">Energy<br><b>${foe.energy}/${foe.maxEnergy}</b></div>
    </div>`;
  $('enemy-board').innerHTML = foe.board.map((m) => minionHtml(m, 1)).join('')
    || '<div style="color:rgba(255,220,170,.4);font-style:italic">Madame Moth\'s side of the table is empty… for now.</div>';
  $('player-board').innerHTML = me.board.map((m) => minionHtml(m, 0)).join('')
    || '<div style="color:rgba(255,220,170,.4);font-style:italic">Play a minion card to light your side of the table.</div>';
  $('midline').textContent = state.winner !== null
    ? 'The duel is decided'
    : `Round ${state.round} · ${state.turn === 0 ? 'Your turn' : 'Madame Moth is plotting…'}`;
  $('player-hero-slot').innerHTML = `<div>
      ${heroHtml(0)}
      <div class="deck-info" style="margin-top:8px">Your deck <b>${me.deck.length}</b> cards</div>
    </div>`;
  $('hand').innerHTML = me.hand.map((id, i) => handCardHtml(id, i)).join('');
  const pips = Array.from({ length: me.maxEnergy }, (_, i) =>
    `<span class="pip${i < me.energy ? '' : ' spent'}"></span>`).join('');
  $('energy-box').innerHTML = `<div class="energy-num">Energy ${me.energy}/${me.maxEnergy}</div>
    <div class="energy-pips">${pips}</div>`;
  const power = $('power-btn');
  power.textContent = `🔥 Kindle — 1 dmg (${POWER_COST})`;
  power.disabled = !started || !canUsePower(state, 0);
  power.classList.toggle('selected', !!selection && selection.type === 'power');
  $('end-turn').disabled = !started || state.turn !== 0 || state.winner !== null;
  $('log').innerHTML = state.log.map((line) =>
    `<div class="${line.startsWith('—') ? 'turn-mark' : ''}">${esc(line)}</div>`).join('');
  $('log').scrollTop = $('log').scrollHeight;
  const hint = $('hint');
  const hintText = selectionHint();
  hint.textContent = hintText;
  hint.style.display = hintText ? 'block' : 'none';
  $('status').textContent = state.log[state.log.length - 1] || '';
  playFx();
}

function selectionHint() {
  if (!selection) return '';
  if (selection.type === 'minion') {
    const m = findMinion(state, 0, selection.uid);
    return m ? `${m.name} attacks… click a glowing target (Esc cancels)` : '';
  }
  if (selection.type === 'power') return 'Kindle: click any character to deal 1 damage (Esc cancels)';
  if (selection.type === 'card') {
    const card = CARDS[state.players[0].hand[selection.index]];
    return card ? `${card.name}: click a glowing target (Esc cancels)` : '';
  }
  return '';
}

// Floating damage/heal numbers and shakes, from engine fx events.
function playFx() {
  const stage = $('stage');
  const stageRect = stage.getBoundingClientRect();
  const scale = stageRect.width / 1280;
  for (const fx of state.fx.splice(0)) {
    const sel = fx.uid === 'hero'
      ? `[data-hero="${fx.side}"]`
      : `[data-minion="${fx.side}:${fx.uid}"]`;
    const el = document.querySelector(sel);
    if (fx.kind === 'dmg') sfx.hit();
    if (fx.kind === 'death') sfx.death();
    if (fx.kind === 'heal') sfx.heal();
    if (fx.kind === 'summon') sfx.play();
    if (fx.kind === 'spell') sfx.spell();
    if (fx.kind === 'attack') sfx.attack();
    if (!el || fx.amount === 0) continue;
    const r = el.getBoundingClientRect();
    const num = document.createElement('div');
    num.className = 'float-num';
    num.textContent = fx.kind === 'heal' ? `+${fx.amount}` : `-${fx.amount}`;
    num.style.color = fx.kind === 'heal' ? '#7ee2a8' : '#ff8a70';
    num.style.left = `${(r.left - stageRect.left + r.width / 2) / scale}px`;
    num.style.top = `${(r.top - stageRect.top + r.height / 2) / scale}px`;
    stage.appendChild(num);
    setTimeout(() => num.remove(), 1100);
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
  }
}

function checkEnd() {
  if (state.winner === null) return false;
  const won = state.winner === 0;
  $('end-glyph').textContent = won ? '🏮' : '🦋';
  $('end-title').textContent = won ? 'The Festival Burns Bright!' : 'The Lights Go Out…';
  $('end-sub').innerHTML = won
    ? `Madame Moth folds her wings and drifts into the dark.<br>You win in round ${state.round} with ${Math.max(0, state.players[0].hp)} health to spare.`
    : `Madame Moth dims the last lantern and claims the night.<br>She wins in round ${state.round}. The Keeper will relight and try again.`;
  setTimeout(() => {
    $('end-overlay').classList.add('show');
    if (won) sfx.win(); else sfx.lose();
  }, shot ? 0 : 900);
  return true;
}

function afterAction() {
  selection = null;
  render();
  checkEnd();
}

function runAiTurn() {
  if (state.winner !== null || state.turn !== 1) return;
  const step = () => {
    if (state.winner !== null) { render(); checkEnd(); return; }
    const action = aiStep(state, 1);
    render();
    if (checkEnd()) return;
    if (action === 'end' || state.turn === 0) {
      sfx.turn();
      render();
      return;
    }
    aiTimer = setTimeout(step, shot ? 0 : 720);
  };
  aiTimer = setTimeout(step, shot ? 0 : 650);
}

function onEndTurn() {
  if (!started || state.turn !== 0 || state.winner !== null) return;
  selection = null;
  sfx.click();
  endTurn(state);
  render();
  runAiTurn();
}

function clickTarget(side, uid) {
  if (!selection) return false;
  const target = { side, uid };
  let ok = false;
  if (selection.type === 'minion') ok = attack(state, 0, selection.uid, target);
  else if (selection.type === 'power') { ok = usePower(state, 0, target); if (ok) sfx.power(); }
  else if (selection.type === 'card') ok = playCard(state, 0, selection.index, target);
  if (ok) afterAction();
  return ok;
}

function onTableClick(event) {
  if (!started || state.turn !== 0 || state.winner !== null) return;
  const handEl = event.target.closest('[data-hand]');
  const minionEl = event.target.closest('[data-minion]');
  const heroEl = event.target.closest('[data-hero]');

  if (minionEl) {
    const [side, uid] = minionEl.dataset.minion.split(':').map(Number);
    if (selection && isTargetable(side, uid) && clickTarget(side, uid)) return;
    if (side === 0) {
      const m = findMinion(state, 0, uid);
      if (m && !m.sick && !m.attacked && m.atk > 0) {
        selection = selection && selection.type === 'minion' && selection.uid === uid
          ? null : { type: 'minion', uid };
        sfx.click();
        render();
        return;
      }
    }
  }
  if (heroEl) {
    const side = Number(heroEl.dataset.hero);
    if (selection && isTargetable(side, 'hero') && clickTarget(side, 'hero')) return;
  }
  if (handEl) {
    const index = Number(handEl.dataset.hand);
    if (!canPlay(state, 0, index)) return;
    const card = CARDS[state.players[0].hand[index]];
    if (needsTarget(card)) {
      selection = selection && selection.type === 'card' && selection.index === index
        ? null : { type: 'card', index };
      sfx.click();
      render();
    } else if (playCard(state, 0, index)) {
      afterAction();
    }
    return;
  }
  if (selection) {
    selection = null;
    render();
  }
}

function newDuel(newSeed) {
  clearTimeout(aiTimer);
  state = newGame(newSeed);
  selection = null;
  started = true;
  $('title-overlay').classList.remove('show');
  $('end-overlay').classList.remove('show');
  render();
}

// ---- deterministic scenes for screenshots: real engine state, staged ----
function stageBattle() {
  state = newGame(seed);
  const [me, foe] = state.players;
  me.hp = 17; foe.hp = 14;
  me.maxEnergy = 6; me.energy = 5; foe.maxEnergy = 6; foe.energy = 0;
  state.round = 6;
  const put = (p, id, opts = {}) => {
    const m = makeMinion(id);
    Object.assign(m, { sick: false }, opts);
    p.board.push(m);
    return m;
  };
  put(foe, 'stone_lantern');
  put(foe, 'moth_dancer');
  put(foe, 'glass_serpent');
  put(me, 'wick_golem');
  const drummer = put(me, 'festival_drummer');
  put(me, 'teahouse_cat');
  me.hand = ['kite_rider', 'firework_burst', 'spark_fan', 'bright_blessing', 'paper_crane'];
  foe.hand = ['ink_fox', 'warm_tea', 'ember_sprite', 'paper_storm'];
  me.deck = me.deck.slice(0, 11);
  foe.deck = foe.deck.slice(0, 12);
  state.log = [
    'Madame Moth plays Glass Serpent (5/3).',
    'You play Festival Drummer (4/4).',
    'Teahouse Cat strikes Madame Moth for 2.',
    '— Your turn —',
    'Round 6: the Stone Lantern guards her side. Firework Burst could clear the way…',
  ];
  selection = { type: 'minion', uid: drummer.uid };
  started = true;
  render();
}

function stageEnd(won) {
  stageBattle();
  selection = null;
  const [me, foe] = state.players;
  if (won) { foe.hp = 0; me.hp = 9; state.winner = 0; }
  else { me.hp = 0; foe.hp = 6; state.winner = 1; }
  state.round = 9;
  render();
  checkEnd();
}

function init() {
  decorate();
  fitStage();
  $('table').addEventListener('click', onTableClick);
  $('end-turn').addEventListener('click', onEndTurn);
  $('power-btn').addEventListener('click', () => {
    if (!canUsePower(state, 0)) return;
    selection = selection && selection.type === 'power' ? null : { type: 'power' };
    sfx.click();
    render();
  });
  $('start-btn').addEventListener('click', () => { sfx.play(); newDuel(seed); });
  $('again-btn').addEventListener('click', () => newDuel(Math.floor(Math.random() * 1e9)));
  $('restart-btn').addEventListener('click', () => newDuel(Math.floor(Math.random() * 1e9)));
  $('help-btn').addEventListener('click', () => $('title-overlay').classList.add('show'));
  $('mute-btn').addEventListener('click', () => {
    setMuted(!isMuted());
    $('mute-btn').textContent = `Sound: ${isMuted() ? 'off' : 'on'} (M)`;
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { selection = null; $('title-overlay').classList.remove('show'); render(); }
    else if (e.key === 'Enter' || e.key.toLowerCase() === 'e') {
      if (!started) { sfx.play(); newDuel(seed); } else onEndTurn();
    } else if (e.key.toLowerCase() === 'h') $('title-overlay').classList.toggle('show');
    else if (e.key.toLowerCase() === 'm') $('mute-btn').click();
    else if (e.key.toLowerCase() === 'p') $('power-btn').click();
    else if (/^[1-8]$/.test(e.key) && started && state.turn === 0) {
      const index = Number(e.key) - 1;
      const el = document.querySelector(`[data-hand="${index}"]`);
      if (el) el.click();
    }
  });

  if (shot === 'battle') stageBattle();
  else if (shot === 'win') stageEnd(true);
  else if (shot === 'loss') stageEnd(false);
  else {
    // Title screen over a fresh table, so the cover shows the game behind it.
    started = false;
    render();
    $('title-overlay').classList.add('show');
  }
}

init();

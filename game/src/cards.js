// Lantern Duel card pool. Every name, glyph and rule here is original to this
// game: a night-market duel of lantern keepers against Madame Moth.
// Keywords: guard (must be attacked first), rush (attacks the turn it is
// played), veil (ignores the first damage it takes), glow (heals its hero
// for the damage it deals), lastlight (a parting gift when it dies).

export const KEYWORD_TEXT = {
  guard: 'Guard',
  rush: 'Rush',
  veil: 'Veil',
  glow: 'Glow',
  lastlight: 'Last Light',
};

export const CARDS = {
  ember_sprite: {
    id: 'ember_sprite', name: 'Ember Sprite', kind: 'minion', cost: 1,
    atk: 2, hp: 1, keywords: ['rush'], glyph: '✦', hue: 24,
    text: 'Rush. A spark with somewhere to be.',
  },
  paper_crane: {
    id: 'paper_crane', name: 'Paper Crane', kind: 'minion', cost: 1,
    atk: 1, hp: 2, keywords: ['veil'], glyph: '🕊', hue: 200,
    text: 'Veil. Folded from a wish, hard to tear.',
  },
  wick_golem: {
    id: 'wick_golem', name: 'Wick Golem', kind: 'minion', cost: 2,
    atk: 2, hp: 3, keywords: ['guard'], glyph: '♜', hue: 36,
    text: 'Guard. It stands where the light is needed.',
  },
  moth_dancer: {
    id: 'moth_dancer', name: 'Moth Dancer', kind: 'minion', cost: 2,
    atk: 3, hp: 2, keywords: [], glyph: '🦋', hue: 280,
    text: 'She dances closer than is wise.',
  },
  teahouse_cat: {
    id: 'teahouse_cat', name: 'Teahouse Cat', kind: 'minion', cost: 2,
    atk: 2, hp: 2, keywords: ['glow'], glyph: '🐈', hue: 140,
    text: 'Glow. Every scratch comes with warm tea.',
  },
  brass_beetle: {
    id: 'brass_beetle', name: 'Brass Beetle', kind: 'minion', cost: 3,
    atk: 3, hp: 4, keywords: [], glyph: '🪲', hue: 46,
    text: 'Polished nightly. Proud of it, too.',
  },
  night_watchman: {
    id: 'night_watchman', name: 'Night Watchman', kind: 'minion', cost: 3,
    atk: 2, hp: 5, keywords: ['guard'], glyph: '☾', hue: 230,
    text: 'Guard. "All quiet," he lies, kindly.',
  },
  ink_fox: {
    id: 'ink_fox', name: 'Ink Fox', kind: 'minion', cost: 3,
    atk: 4, hp: 2, keywords: ['rush'], glyph: '🦊', hue: 262,
    text: 'Rush. Written in, never written out.',
  },
  festival_drummer: {
    id: 'festival_drummer', name: 'Festival Drummer', kind: 'minion', cost: 4,
    atk: 4, hp: 4, keywords: ['lastlight'], glyph: '🥁', hue: 350,
    text: 'Last Light: deal 1 damage to all enemy minions.',
  },
  glass_serpent: {
    id: 'glass_serpent', name: 'Glass Serpent', kind: 'minion', cost: 4,
    atk: 5, hp: 3, keywords: ['veil'], glyph: '🐍', hue: 170,
    text: 'Veil. Beautiful, and aware of it.',
  },
  stone_lantern: {
    id: 'stone_lantern', name: 'Stone Lantern', kind: 'minion', cost: 4,
    atk: 3, hp: 7, keywords: ['guard'], glyph: '🏮', hue: 16,
    text: 'Guard. A hundred festivals old, still lit.',
  },
  kite_rider: {
    id: 'kite_rider', name: 'Kite Rider', kind: 'minion', cost: 5,
    atk: 6, hp: 4, keywords: ['rush'], glyph: '🪁', hue: 190,
    text: 'Rush. The wind signs her permission slip.',
  },
  moon_moth: {
    id: 'moon_moth', name: 'Moon Moth Matriarch', kind: 'minion', cost: 6,
    atk: 6, hp: 6, keywords: ['glow'], glyph: '🌙', hue: 300,
    text: 'Glow. Madame Moth\'s eldest daughter.',
  },
  parade_dragon: {
    id: 'parade_dragon', name: 'Grand Parade Dragon', kind: 'minion', cost: 7,
    atk: 8, hp: 8, keywords: ['veil'], glyph: '🐉', hue: 8,
    text: 'Veil. The finale. The crowd goes home happy.',
  },
  spark_fan: {
    id: 'spark_fan', name: 'Spark Fan', kind: 'spell', cost: 1, glyph: '🪭', hue: 30,
    target: 'any', text: 'Deal 2 damage to any character.',
  },
  warm_tea: {
    id: 'warm_tea', name: 'Warm Tea', kind: 'spell', cost: 2, glyph: '🍵', hue: 120,
    target: 'none', text: 'Restore 5 health to your hero. Draw a card.',
  },
  bright_blessing: {
    id: 'bright_blessing', name: 'Bright Blessing', kind: 'spell', cost: 2, glyph: '✨', hue: 52,
    target: 'friendly_minion', text: 'Give a friendly minion +2/+2.',
  },
  firework_burst: {
    id: 'firework_burst', name: 'Firework Burst', kind: 'spell', cost: 3, glyph: '🎆', hue: 320,
    target: 'none', text: 'Deal 2 damage to all enemy minions.',
  },
  paper_storm: {
    id: 'paper_storm', name: 'Paper Storm', kind: 'spell', cost: 4, glyph: '🌪', hue: 210,
    target: 'any', text: 'Deal 3 damage to any character. Draw a card.',
  },
  second_dawn: {
    id: 'second_dawn', name: 'Second Dawn', kind: 'spell', cost: 5, glyph: '🌅', hue: 42,
    target: 'none', text: 'Restore 4 health to your hero. Draw 2 cards.',
  },
};

// The 27-card deck both duelists bring. Same pool, shuffled differently:
// the game is won on sequencing and trades, not on a richer collection.
export const DECK_RECIPE = [
  'ember_sprite', 'ember_sprite',
  'paper_crane', 'paper_crane',
  'wick_golem', 'wick_golem',
  'moth_dancer', 'moth_dancer',
  'teahouse_cat',
  'brass_beetle', 'brass_beetle',
  'night_watchman',
  'ink_fox', 'ink_fox',
  'festival_drummer',
  'glass_serpent',
  'stone_lantern',
  'kite_rider',
  'moon_moth',
  'parade_dragon',
  'spark_fan', 'spark_fan',
  'warm_tea',
  'bright_blessing',
  'firework_burst',
  'paper_storm',
  'second_dawn',
];

export const HEROES = [
  { name: 'The Lantern Keeper', title: 'You, keeper of the festival lights', glyph: '🏮', power: 'Kindle' },
  { name: 'Madame Moth', title: 'She who dims every lamp she passes', glyph: '🦋', power: 'Nibble' },
];

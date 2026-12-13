// Static design data: board size, terrain, unit classes and the three campaign maps.
// Everything the rules and renderer need to agree on lives here, nowhere else.

export const COLS = 12;
export const ROWS = 9;
export const TILE = 64;
export const BOARD_X = 24;
export const BOARD_Y = 76;

// cost: movement points to enter. avoid/def: bonuses for a unit standing there.
// heal: hit points regained when that unit's activation starts.
export const TERRAIN = {
  '.': { name: 'Meadow', cost: 1, avoid: 0, def: 0, heal: 0 },
  '=': { name: 'Old Road', cost: 1, avoid: 0, def: 0, heal: 0 },
  'B': { name: 'Bridge', cost: 1, avoid: 0, def: 0, heal: 0 },
  'F': { name: 'Pine Forest', cost: 2, avoid: 20, def: 1, heal: 0 },
  'H': { name: 'High Hill', cost: 2, avoid: 10, def: 1, heal: 0 },
  '+': { name: 'Watch Fort', cost: 1, avoid: 15, def: 2, heal: 3 },
  '~': { name: 'River', cost: 99, avoid: 0, def: 0, heal: 0 },
  '#': { name: 'Crag Rock', cost: 99, avoid: 0, def: 0, heal: 0 },
};

// One entry per class. range is [min, max] in Manhattan tiles; ability is the
// signature move on a cooldown, described exactly as the panel shows it.
export const CLASSES = {
  knight: {
    label: 'Knight', hp: 33, atk: 11, def: 6, spd: 6, move: 4, range: [1, 1], crit: 5, // the wall
    weapon: 'Ember Sword', color: '#f2b04e', dark: '#8a5a1d',
    ability: { name: 'Shield Bash', cd: 3, kind: 'bash', desc: 'Melee: 60% damage, shove 1 tile and stun.' },
  },
  spear: {
    label: 'Spearward', hp: 26, atk: 10, def: 5, spd: 8, move: 5, range: [1, 1], crit: 10,
    weapon: 'Banner Spear', color: '#4ec9b0', dark: '#1f6f5f',
    ability: { name: 'Piercing Line', cd: 3, kind: 'pierce', desc: 'Strike a foe and the tile behind it.' },
  },
  archer: {
    label: 'Archer', hp: 21, atk: 10, def: 3, spd: 9, move: 5, range: [2, 3], crit: 15,
    weapon: 'Yew Longbow', color: '#8fd14f', dark: '#4a7a26',
    ability: { name: 'Arrow Volley', cd: 3, kind: 'volley', desc: 'Rain arrows on a cross of tiles, range 2-4.' },
  },
  mage: {
    label: 'Ember Mage', hp: 19, atk: 12, def: 2, spd: 7, move: 4, range: [1, 2], crit: 10,
    weapon: 'Cinder Staff', color: '#c792ff', dark: '#6b3fa0',
    ability: { name: 'Ember Nova', cd: 4, kind: 'nova', desc: 'Blast a cross of tiles, range 1-3. No counter.' },
  },
  cleric: {
    label: 'Cleric', hp: 22, atk: 8, def: 3, spd: 7, move: 4, range: [1, 2], crit: 0,
    weapon: 'Dawn Mace', color: '#ffe9a8', dark: '#a8842c',
    ability: { name: 'Mend', cd: 2, kind: 'mend', desc: 'Restore 12 HP to an ally within 3 tiles.' },
  },
  brute: {
    label: 'Crag Brute', hp: 32, atk: 11, def: 4, spd: 4, move: 4, range: [1, 1], crit: 5, // slow hammer
    weapon: 'Stone Axe', color: '#e0655a', dark: '#7c2d26',
    ability: { name: 'Heavy Chop', cd: 3, kind: 'bash', desc: 'A slow, crushing swing.' },
  },
  wolf: {
    label: 'Ash Wolf', hp: 19, atk: 8, def: 2, spd: 11, move: 6, range: [1, 1], crit: 15, // fast, fragile
    weapon: 'Fangs', color: '#9aa7bd', dark: '#4c586e',
    ability: { name: 'Pounce', cd: 3, kind: 'bash', desc: 'Leaps in from the treeline.' },
  },
  raider: {
    label: 'Crossbow Raider', hp: 20, atk: 9, def: 3, spd: 8, move: 5, range: [2, 3], crit: 10, // keeps distance
    weapon: 'Iron Crossbow', color: '#d98a4e', dark: '#7a4a22',
    ability: { name: 'Bolt Volley', cd: 3, kind: 'volley', desc: 'A loose fan of bolts.' },
  },
  hexer: {
    label: 'Hexer', hp: 18, atk: 10, def: 2, spd: 7, move: 4, range: [1, 2], crit: 10, // glass cannon
    weapon: 'Bone Charm', color: '#7ee0d2', dark: '#2c6e66',
    ability: { name: 'Hex Nova', cd: 4, kind: 'nova', desc: 'Sickly green fire.' },
  },
  captain: {
    label: 'Banner Captain', hp: 38, atk: 12, def: 6, spd: 7, move: 4, range: [1, 1], crit: 10, // the boss
    weapon: 'War Banner', color: '#ffcf5c', dark: '#8a2f2f',
    ability: { name: 'Banner Slam', cd: 3, kind: 'bash', desc: 'Shoves and stuns like a knight.' },
  },
};

// The campaign: three hand-built maps. Terrain strings are ROWS lines of COLS
// characters; spawns are [class, name, x, y] and the last enemy may be a boss.
export const MAPS = [
  {
    title: 'Chapter 1 · The River Ford',
    objective: 'Rout the raiders holding the ford',
    intro: 'Raiders have seized the only bridge. Take the fort, use the pines, and drive them off.',
    terrain: [
      '..F....~~.F.',
      '.F..H..~~...',
      '....F..~~.H.',
      '..+....BB...',
      '.......BB.F.',
      '.F..##.~~...',
      '....##.~~.F.',
      '..H....~~...',
      '.F.....~~.H.',
    ],
    player: [
      ['knight', 'Bram', 1, 4], ['spear', 'Sella', 2, 3], ['archer', 'Wren', 1, 2],
      ['mage', 'Odile', 1, 6], ['cleric', 'Miren', 2, 5],
    ],
    enemy: [
      ['brute', 'Ghor', 9, 4], ['raider', 'Pell', 10, 2], ['wolf', 'Ashfang', 8, 6],
      ['hexer', 'Vess', 10, 6], ['raider', 'Dain', 9, 1], ['wolf', 'Cinder', 8, 3],
    ],
  },
  {
    title: 'Chapter 2 · Pines of Ambush',
    objective: 'Defeat Captain Varga in the pines',
    intro: 'Wolves circle in the treeline and Varga holds the hill fort. Watch the red threat overlay (T).',
    terrain: [
      'F.F..H...F.F',
      '.F.F....F...',
      '..F..##..F..',
      'F....##...H.',
      '...F.+H.....',
      '.H....F..F..',
      '....F....F..',
      '.F....H.....',
      'F..F....F.F.',
    ],
    player: [
      ['knight', 'Bram', 1, 4], ['spear', 'Sella', 2, 6], ['archer', 'Wren', 1, 2],
      ['mage', 'Odile', 2, 4], ['cleric', 'Miren', 1, 6],
    ],
    enemy: [
      ['captain', 'Varga', 9, 4], ['wolf', 'Ashfang', 7, 1], ['wolf', 'Cinder', 7, 7],
      ['hexer', 'Vess', 10, 2], ['raider', 'Pell', 10, 6], ['brute', 'Ghor', 8, 4],
      ['raider', 'Dain', 9, 0],
    ],
  },
  {
    title: 'Chapter 3 · The Ember Gate',
    objective: 'Break the gate guard — rout them all',
    intro: 'Two forts, one gate, and the whole raider band. Spend your abilities like they matter.',
    terrain: [
      '..H..##..H..',
      '.F...##...F.',
      '....F##F....',
      '.+....==..+.',
      '...F.====.F.',
      '.F...====...',
      '....F##F....',
      '.H...##...H.',
      '..F..##..F..',
    ],
    player: [
      ['knight', 'Bram', 1, 4], ['spear', 'Sella', 2, 3], ['archer', 'Wren', 1, 2],
      ['mage', 'Odile', 1, 6], ['cleric', 'Miren', 2, 5],
    ],
    enemy: [
      ['captain', 'Varga', 10, 4], ['brute', 'Ghor', 8, 3], ['brute', 'Mogg', 8, 5],
      ['hexer', 'Vess', 10, 1], ['raider', 'Pell', 10, 7], ['wolf', 'Ashfang', 7, 2],
      ['wolf', 'Cinder', 7, 6], ['raider', 'Dain', 9, 4],
    ],
  },
];

export const HELP_LINES = [
  'Click your glowing unit, then a blue tile to move.',
  'Attack / Ability / Wait from the side panel. Hover a foe for the forecast.',
  'Forest and forts blunt attacks. Hills extend bow and spell range by 1.',
  'Keys: arrows/WASD cursor · Enter confirm · Esc back · Tab next',
  'T threat overlay · Space wait · 1 attack · 2 ability · M mute',
];

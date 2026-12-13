// The tactics rules: movement ranges over terrain, attack ranges, the damage
// forecast the panel previews, and resolving a hit. Pure functions over state,
// so the AI and the player are judged by exactly the same arithmetic.

import { COLS, ROWS, TERRAIN } from './config.js';

export const key = (x, y) => `${x},${y}`;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function terrainAt(state, x, y) {
  if (!inBounds(x, y)) return TERRAIN['#'];
  return TERRAIN[state.map.terrain[y][x]] || TERRAIN['.'];
}

export function terrainChar(state, x, y) {
  return inBounds(x, y) ? state.map.terrain[y][x] : '#';
}

export function unitAt(state, x, y) {
  return state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

// Dijkstra over terrain costs. Enemies block the path entirely; allies may be
// passed through but not stopped on. Returns Map key -> {x, y, cost, prev}.
export function reachableTiles(state, unit) {
  const dist = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, prev: null };
  dist.set(key(unit.x, unit.y), start);
  const frontier = [start];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const terrain = terrainAt(state, x, y);
      if (terrain.cost > 50) continue;
      const occupant = unitAt(state, x, y);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + terrain.cost;
      if (cost > unit.move) continue;
      const k = key(x, y);
      if (!dist.has(k) || cost < dist.get(k).cost) {
        const node = { x, y, cost, prev: cur };
        dist.set(k, node);
        frontier.push(node);
      }
    }
  }
  // You cannot end a move standing on somebody else.
  for (const [k, node] of dist) {
    const occupant = unitAt(state, node.x, node.y);
    if (occupant && occupant.id !== unit.id) dist.delete(k);
  }
  return dist;
}

export function pathTo(reachable, x, y) {
  const node = reachable.get(key(x, y));
  if (!node) return [];
  const path = [];
  for (let n = node; n; n = n.prev) path.unshift({ x: n.x, y: n.y });
  return path;
}

// Hills are high ground: bows and spells reach one tile farther from them.
export function effectiveRange(state, unit, from = unit) {
  const [min, max] = unit.range;
  const hillBonus = max > 1 && terrainChar(state, from.x, from.y) === 'H' ? 1 : 0;
  return [min, max + hillBonus];
}

export function tilesInRange(state, unit, from = unit, range = effectiveRange(state, unit, from)) {
  const tiles = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const d = Math.abs(x - from.x) + Math.abs(y - from.y);
      if (d >= range[0] && d <= range[1]) tiles.push({ x, y });
    }
  }
  return tiles;
}

export function attackTargets(state, unit, from = unit) {
  const [min, max] = effectiveRange(state, unit, from);
  return state.units.filter((u) => {
    if (!u.alive || u.side === unit.side) return false;
    const d = manhattan(from, u);
    return d >= min && d <= max;
  });
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// The forecast is the contract: the numbers shown before you commit are the
// numbers the dice roll against. scale < 1 is for area abilities.
export function forecast(state, attacker, defender, scale = 1, from = attacker) {
  const ground = terrainAt(state, defender.x, defender.y);
  const hillAtk = terrainChar(state, from.x, from.y) === 'H' ? 1 : 0;
  const hit = clamp(88 + (attacker.spd - defender.spd) * 2 - ground.avoid, 35, 98);
  const damage = Math.max(1, Math.round((attacker.atk + hillAtk - defender.def - ground.def) * scale));
  const crit = clamp(attacker.crit + Math.max(0, attacker.spd - defender.spd), 0, 40);
  const [cMin, cMax] = effectiveRange(state, defender);
  const dist = manhattan(from, defender);
  const canCounter = scale === 1 && defender.alive && !defender.stunned && dist >= cMin && dist <= cMax;
  let counter = null;
  if (canCounter) {
    const aGround = terrainAt(state, from.x, from.y);
    counter = {
      hit: clamp(88 + (defender.spd - attacker.spd) * 2 - aGround.avoid, 35, 98),
      damage: Math.max(1, defender.atk - attacker.def - aGround.def),
      lethal: Math.max(1, defender.atk - attacker.def - aGround.def) >= attacker.hp,
    };
  }
  return {
    hit, damage, crit, counter,
    lethal: damage >= defender.hp,
    coverNote: ground.avoid > 0 ? `${ground.name} cover: -${ground.avoid} hit, -${ground.def} dmg` : '',
  };
}

// Roll one strike. Returns an event the renderer animates and the log quotes,
// including *why* a miss happened — feedback, not just a whiff.
export function resolveStrike(state, attacker, defender, scale = 1, rng = Math.random) {
  const fc = forecast(state, attacker, defender, scale);
  const roll = Math.floor(rng() * 100);
  if (roll >= fc.hit) {
    state.stats.misses += 1;
    const why = fc.coverNote ? ` (${fc.coverNote.split(':')[0].toLowerCase()})` : '';
    return { kind: 'miss', attacker, defender, forecast: fc, text: `${attacker.name} misses ${defender.name}${why}` };
  }
  const crit = Math.floor(rng() * 100) < fc.crit;
  const damage = crit ? Math.round(fc.damage * 1.6) : fc.damage;
  defender.hp -= damage;
  attacker.damageDealt += damage;
  if (attacker.side === 'player') state.stats.playerDamage += damage;
  else state.stats.enemyDamage += damage;
  if (crit) state.stats.crits += 1;
  let killed = false;
  if (defender.hp <= 0) {
    defender.hp = 0;
    defender.alive = false;
    attacker.kills += 1;
    killed = true;
  }
  return {
    kind: crit ? 'crit' : 'hit', attacker, defender, damage, killed, forecast: fc,
    text: `${attacker.name} hits ${defender.name} for ${damage}${crit ? ' — CRITICAL!' : ''}${killed ? ` — ${defender.name} falls!` : ''}`,
  };
}

// Every tile any living enemy could strike next activation: move range plus
// weapon range. This is the purple threat overlay, and it never lies.
export function threatTiles(state) {
  const threatened = new Set();
  for (const enemy of state.units) {
    if (!enemy.alive || enemy.side !== 'enemy') continue;
    for (const node of reachableTiles(state, enemy).values()) {
      for (const tile of tilesInRange(state, enemy, node)) threatened.add(key(tile.x, tile.y));
    }
  }
  return threatened;
}

// Cross-shaped blast used by volley and nova, clipped to the board.
export function blastTiles(x, y) {
  return [{ x, y }, { x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 }]
    .filter((t) => inBounds(t.x, t.y));
}

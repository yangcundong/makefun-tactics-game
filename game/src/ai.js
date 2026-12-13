// Enemy decision-making. Each foe scores every tile it can reach and every
// target it could strike from there, using the same forecast the player sees.
// Wolves hunt the wounded, brutes take the biggest swing, and everybody prefers
// cover when the damage on offer is equal — positioning cuts both ways.

import { attackTargets, forecast, manhattan, reachableTiles, terrainAt } from './rules.js';

function scoreShot(state, unit, from, target) {
  const fc = forecast(state, unit, target, 1, from);
  const expected = (fc.damage * fc.hit) / 100;
  let score = expected * 10;
  if (fc.lethal) score += 90;                       // finish a unit: always tempting
  if (target.cls === 'cleric' || target.cls === 'mage') score += 14; // hunt the soft back line
  if (target.hp <= target.maxHp * 0.4) score += 18; // wolves smell blood
  if (fc.counter) score -= (fc.counter.damage * fc.counter.hit) / 100 * 7;
  if (fc.counter && fc.counter.lethal) score -= 70; // not suicidal, just bold
  return score;
}

function scoreGround(state, unit, tile, nearestFoeDist) {
  const ground = terrainAt(state, tile.x, tile.y);
  let score = ground.avoid * 0.55 + ground.def * 6 + ground.heal * 4;
  // Close the distance when there is nothing to hit yet, but archers and
  // hexers keep a respectful gap instead of walking into swords.
  const ideal = unit.range[1] > 1 ? 3 : 1;
  score -= Math.abs(nearestFoeDist - ideal) * 7;
  // Standing where three heroes can all hit you is a poor plan.
  const exposed = state.units.filter(
    (u) => u.alive && u.side === 'player' && manhattan(u, tile) <= u.move + u.range[1],
  ).length;
  score -= Math.max(0, exposed - 1) * 9;
  return score;
}

// Returns { moveTo: {x,y}, target: unit|null } for one enemy activation.
export function chooseEnemyAction(state, unit) {
  const reachable = reachableTiles(state, unit);
  const foes = state.units.filter((u) => u.alive && u.side === 'player');
  let best = null;
  for (const tile of reachable.values()) {
    const nearest = Math.min(...foes.map((f) => manhattan(f, tile)));
    const groundScore = scoreGround(state, unit, tile, nearest);
    const targets = attackTargets(state, unit, tile);
    if (targets.length === 0) {
      const total = groundScore;
      if (!best || total > best.score) best = { score: total, moveTo: tile, target: null };
      continue;
    }
    for (const target of targets) {
      const total = groundScore + scoreShot(state, unit, tile, target);
      if (!best || total > best.score) best = { score: total, moveTo: tile, target };
    }
  }
  if (!best) return { moveTo: { x: unit.x, y: unit.y }, target: null };
  return { moveTo: { x: best.moveTo.x, y: best.moveTo.y }, target: best.target };
}

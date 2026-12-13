// Battle state: who is on the map, whose activation it is, and the event log.
// The initiative queue is rebuilt each round from living units by speed, so the
// turn-order strip at the top of the screen is always the literal truth.

import { CLASSES, MAPS } from './config.js';

let nextId = 1;

export function makeUnit(side, cls, name, x, y, levelBonus = 0) {
  const base = CLASSES[cls];
  const hp = base.hp + levelBonus * 2;
  return {
    id: nextId++, side, cls, name, x, y,
    hp, maxHp: hp,
    atk: base.atk + levelBonus, def: base.def, spd: base.spd,
    move: base.move, range: [...base.range], crit: base.crit,
    weapon: base.weapon, label: base.label,
    ability: { ...base.ability }, cooldown: 0,
    stunned: false, acted: false, alive: true,
    kills: 0, damageDealt: 0,
  };
}

// A fresh battle on one campaign map. Player units keep a small level bonus as
// chapters advance so the campaign feels like one squad growing stronger.
export function createBattle(mapIndex) {
  const map = MAPS[mapIndex];
  const units = [
    ...map.player.map(([cls, name, x, y]) => makeUnit('player', cls, name, x, y, mapIndex)),
    ...map.enemy.map(([cls, name, x, y]) => makeUnit('enemy', cls, name, x, y, 0)), // foes stay at base strength
  ];
  const state = {
    mapIndex, map, units,
    round: 1, queue: [], queueIndex: 0,
    phase: 'title', // title | battle | victory | defeat | campaign
    log: [`${map.title} — ${map.objective}.`],
    stats: { playerDamage: 0, enemyDamage: 0, misses: 0, crits: 0, heals: 0 },
    startedAt: Date.now(),
  };
  rebuildQueue(state);
  return state;
}

// Fastest first; ties go to the player so a fair coin never feels stolen.
export function rebuildQueue(state) {
  state.queue = state.units
    .filter((u) => u.alive)
    .sort((a, b) => b.spd - a.spd || (a.side === b.side ? a.id - b.id : a.side === 'player' ? -1 : 1))
    .map((u) => u.id);
  state.queueIndex = 0;
  for (const u of state.units) u.acted = false;
}

export function unitById(state, id) {
  return state.units.find((u) => u.id === id) || null;
}

export function activeUnit(state) {
  while (state.queueIndex < state.queue.length) {
    const unit = unitById(state, state.queue[state.queueIndex]);
    if (unit && unit.alive && !unit.acted) return unit;
    state.queueIndex += 1;
  }
  return null;
}

export function living(state, side) {
  return state.units.filter((u) => u.alive && u.side === side);
}

export function pushLog(state, line) {
  state.log.push(line);
  if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
}

// Returns 'victory', 'defeat' or null. Checked after every single hit so a
// battle can end mid-activation, the way it should.
export function battleOutcome(state) {
  if (living(state, 'enemy').length === 0) return 'victory';
  if (living(state, 'player').length === 0) return 'defeat';
  return null;
}

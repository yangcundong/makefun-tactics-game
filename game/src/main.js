// Ember Banner Tactics — game orchestration. Owns the battle state and the UI
// mode machine (move -> action -> attack/ability), runs activations in
// initiative order for heroes and AI alike, and animates every consequence.

import { BOARD_X, BOARD_Y, COLS, ROWS, TILE } from './config.js';
import { chooseEnemyAction } from './ai.js';
import { isMuted, setMuted, sfx, startDrums, stopDrums } from './audio.js';
import { attachInput } from './input.js';
import { drawScene } from './render.js';
import {
  attackTargets, blastTiles, forecast, key, manhattan, pathTo, reachableTiles,
  resolveStrike, terrainAt, threatTiles, tilesInRange, unitAt,
} from './rules.js';
import { applyShot, SHOT_MAP } from './shots.js';
import {
  activeUnit, battleOutcome, createBattle, living, pushLog, rebuildQueue, unitById,
} from './state.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const shot = params.get('shot');

let state = createBattle(shot && SHOT_MAP[shot] !== undefined ? SHOT_MAP[shot] : 0);

const ui = {
  mode: 'title', time: 0, frozen: false,
  selectedId: null, forecastId: null, forecastScale: 1,
  hover: null, cursor: { x: 1, y: 4 }, cursorVisible: false, mouse: null,
  reachable: null, path: [], rangeTiles: [], blast: [],
  showThreat: false, threat: new Set(),
  buttons: [], floaters: [], particles: [], banner: null, anim: null,
  shakeUntil: 0, undoFrom: null, busy: false,
};

const pending = [];
function schedule(delayMs, fn) {
  pending.push({ at: ui.time + delayMs, fn });
}

function banner(text, sub = '') {
  ui.banner = { text, sub, born: ui.time };
}

function floater(unit, text, color, big = false) {
  ui.floaters.push({ x: unit.x, y: unit.y, text, color, born: ui.time, big });
}

function burst(unit, color, count = 16) {
  const cx = BOARD_X + unit.x * TILE + TILE / 2;
  const cy = BOARD_Y + unit.y * TILE + TILE / 2;
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.6 + Math.random() * 1.6;
    ui.particles.push({
      x: cx, y: cy, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.8,
      color, born: ui.time, life: 550 + Math.random() * 350, size: 2.5 + Math.random() * 3,
    });
  }
}

function refreshThreat() {
  ui.threat = ui.showThreat ? threatTiles(state) : new Set();
}

function clearTargeting() {
  ui.forecastId = null;
  ui.forecastScale = 1;
  ui.blast = [];
  ui.rangeTiles = [];
  ui.path = [];
}

// ------------------------------------------------------------- turn engine
function beginActivation() {
  clearTargeting();
  ui.undoFrom = null;
  const outcome = battleOutcome(state);
  if (outcome) return finishBattle(outcome);
  let unit = activeUnit(state);
  if (!unit) {
    state.round += 1;
    rebuildQueue(state);
    banner(`ROUND ${state.round}`, state.map.objective);
    pushLog(state, `— Round ${state.round} —`);
    sfx.turn();
    unit = activeUnit(state);
  }
  if (!unit) return;
  ui.selectedId = unit.id;
  ui.cursor = { x: unit.x, y: unit.y };
  if (unit.cooldown > 0) unit.cooldown -= 1;
  const ground = terrainAt(state, unit.x, unit.y);
  if (ground.heal > 0 && unit.hp < unit.maxHp) {
    const healed = Math.min(ground.heal, unit.maxHp - unit.hp);
    unit.hp += healed;
    floater(unit, `+${healed} fort`, '#8fe388');
    pushLog(state, `${unit.name} rests in the fort (+${healed} HP).`);
  }
  refreshThreat();
  if (unit.stunned) {
    unit.stunned = false;
    floater(unit, 'STUNNED — loses turn', '#ffe27a', true);
    pushLog(state, `${unit.name} is stunned and loses the activation!`);
    sfx.stun();
    ui.mode = unit.side === 'player' ? 'move' : 'enemy';
    ui.busy = true;
    schedule(900, () => endActivation(unit));
    return;
  }
  if (unit.side === 'player') {
    ui.mode = 'move';
    ui.busy = false;
    ui.reachable = reachableTiles(state, unit);
    pushLog(state, `${unit.name}'s activation — move, then act.`);
    sfx.select();
  } else {
    ui.mode = 'enemy';
    ui.busy = true;
    banner(`${unit.name.toUpperCase()} ACTS`, `${unit.label} · ${unit.weapon}`);
    schedule(750, () => runEnemy(unit));
  }
}

function endActivation(unit) {
  unit.acted = true;
  state.queueIndex += 1;
  ui.busy = false;
  clearTargeting();
  const outcome = battleOutcome(state);
  if (outcome) return finishBattle(outcome);
  refreshThreat();
  schedule(320, beginActivation);
}

function finishBattle(outcome) {
  state.phase = outcome;
  ui.mode = 'over';
  ui.busy = false;
  clearTargeting();
  stopDrums();
  if (outcome === 'victory') {
    sfx.victory();
    pushLog(state, `Victory! ${state.map.title} is clear.`);
    for (const hero of living(state, 'player')) burst(hero, '#ffcf5c', 22);
  } else {
    sfx.defeat();
    pushLog(state, 'Defeat — the banner falls, for now.');
  }
}

function startChapter(mapIndex) {
  state = createBattle(mapIndex);
  state.phase = 'battle';
  ui.floaters = [];
  ui.particles = [];
  banner(state.map.title.toUpperCase(), state.map.objective);
  startDrums();
  beginActivation();
}

// ---------------------------------------------------------------- movement
function animateMove(unit, path, done) {
  if (!path || path.length <= 1) { done(); return; }
  ui.busy = true;
  ui.anim = { kind: 'move', unitId: unit.id, path, born: ui.time, dur: (path.length - 1) * 150 };
  sfx.move();
  schedule(ui.anim.dur, () => {
    const end = path[path.length - 1];
    unit.x = end.x;
    unit.y = end.y;
    ui.anim = null;
    ui.busy = false;
    done();
  });
}

// ------------------------------------------------------------------ combat
function applyStrikeFx(event) {
  const { defender } = event;
  if (event.kind === 'miss') {
    floater(defender, 'MISS', '#cdeac0');
    sfx.miss();
  } else {
    floater(defender, `-${event.damage}${event.kind === 'crit' ? ' CRIT!' : ''}`,
      event.kind === 'crit' ? '#ffd34d' : defender.side === 'player' ? '#ff8a7a' : '#ffe9a8',
      event.kind === 'crit');
    burst(defender, event.kind === 'crit' ? '#ffd34d' : '#ff9a5c', event.kind === 'crit' ? 26 : 15);
    if (event.kind === 'crit') { sfx.crit(); ui.shakeUntil = ui.time + 300; }
    else sfx.hit();
  }
  pushLog(state, event.text);
  if (event.killed) {
    burst(defender, '#ffffff', 30);
    sfx.death();
    ui.shakeUntil = ui.time + 320;
  }
}

// One attacker strikes one defender, then the defender counters if the rules
// allow it. done() runs when the dust settles.
function strikeSequence(attacker, defender, scale, done, opts = {}) {
  ui.busy = true;
  ui.anim = {
    kind: 'lunge', unitId: attacker.id,
    from: { x: attacker.x, y: attacker.y }, to: { x: defender.x, y: defender.y },
    born: ui.time, dur: 340,
  };
  sfx.swing();
  schedule(300, () => {
    ui.anim = null;
    const event = resolveStrike(state, attacker, defender, scale);
    applyStrikeFx(event);
    if (opts.onHit && event.kind !== 'miss') opts.onHit(event);
    refreshThreat();
    const outcome = battleOutcome(state);
    if (outcome) { ui.busy = false; finishBattle(outcome); return; }
    const fc = forecast(state, attacker, defender, scale);
    if (!opts.noCounter && defender.alive && fc.counter) {
      schedule(620, () => {
        if (!attacker.alive || !defender.alive) { ui.busy = false; done(); return; }
        ui.anim = {
          kind: 'lunge', unitId: defender.id,
          from: { x: defender.x, y: defender.y }, to: { x: attacker.x, y: attacker.y },
          born: ui.time, dur: 340,
        };
        sfx.swing();
        schedule(300, () => {
          ui.anim = null;
          const counterEvent = resolveStrike(state, defender, attacker, 1);
          counterEvent.text = `Counter: ${counterEvent.text}`;
          applyStrikeFx(counterEvent);
          refreshThreat();
          ui.busy = false;
          const after = battleOutcome(state);
          if (after) finishBattle(after);
          else done();
        });
      });
    } else {
      schedule(520, () => { ui.busy = false; done(); });
    }
  });
}

function useAbility(unit, tile) {
  const kind = unit.ability.kind;
  unit.cooldown = unit.ability.cd;
  clearTargeting();
  if (kind === 'mend') {
    const ally = unitAt(state, tile.x, tile.y);
    if (!ally) return;
    const healed = Math.min(12, ally.maxHp - ally.hp);
    ally.hp += healed;
    state.stats.heals += healed;
    floater(ally, `+${healed} HP`, '#8fe388', true);
    burst(ally, '#ffe9a8', 20);
    pushLog(state, `${unit.name} mends ${ally.name} for ${healed} HP.`);
    sfx.heal();
    schedule(650, () => endActivation(unit));
    return;
  }
  if (kind === 'volley' || kind === 'nova') {
    const scale = kind === 'nova' ? 0.75 : 0.6;
    const tiles = blastTiles(tile.x, tile.y);
    ui.blast = tiles;
    pushLog(state, `${unit.name} unleashes ${unit.ability.name}!`);
    if (kind === 'nova') sfx.nova(); else sfx.swing();
    const victims = tiles
      .map((t) => unitAt(state, t.x, t.y))
      .filter((u) => u && u.side !== unit.side);
    if (victims.length === 0) pushLog(state, 'The blast scorches empty ground.');
    victims.forEach((victim, i) => {
      schedule(260 + i * 330, () => {
        if (!victim.alive) return;
        const event = resolveStrike(state, unit, victim, scale);
        applyStrikeFx(event);
        refreshThreat();
      });
    });
    schedule(340 + victims.length * 330, () => {
      ui.blast = [];
      const outcome = battleOutcome(state);
      if (outcome) finishBattle(outcome);
      else endActivation(unit);
    });
    return;
  }
  // bash and pierce both start from a single enemy target.
  const target = unitAt(state, tile.x, tile.y);
  if (!target) return;
  if (kind === 'bash') {
    pushLog(state, `${unit.name} uses ${unit.ability.name} on ${target.name}!`);
    strikeSequence(unit, target, 0.6, () => endActivation(unit), {
      noCounter: true,
      onHit: () => {
        if (!target.alive) return;
        const dx = Math.sign(target.x - unit.x);
        const dy = Math.sign(target.y - unit.y);
        const nx = target.x + dx, ny = target.y + dy;
        if (nx >= 0 && ny >= 0 && nx < COLS && ny < ROWS &&
            terrainAt(state, nx, ny).cost <= 50 && !unitAt(state, nx, ny)) {
          target.x = nx; target.y = ny;
          pushLog(state, `${target.name} is shoved back and stunned!`);
        } else {
          pushLog(state, `${target.name} is stunned against the obstacle!`);
        }
        target.stunned = true;
        floater(target, 'STUNNED', '#ffe27a', true);
        sfx.stun();
      },
    });
    return;
  }
  // pierce: the target and whoever stands directly behind it.
  const dx = Math.sign(target.x - unit.x);
  const dy = Math.sign(target.y - unit.y);
  const behind = unitAt(state, target.x + dx, target.y + dy);
  pushLog(state, `${unit.name}'s ${unit.ability.name} lines up ${target.name}${behind && behind.side !== unit.side ? ` and ${behind.name}` : ''}!`);
  strikeSequence(unit, target, 0.9, () => {
    if (behind && behind.alive && behind.side !== unit.side) {
      const event = resolveStrike(state, unit, behind, 0.9);
      applyStrikeFx(event);
      schedule(600, () => {
        const outcome = battleOutcome(state);
        if (outcome) finishBattle(outcome);
        else endActivation(unit);
      });
    } else endActivation(unit);
  }, { noCounter: true });
}

// ------------------------------------------------------------------- enemy
function runEnemy(unit) {
  if (!unit.alive || state.phase !== 'battle') { endActivation(unit); return; }
  const plan = chooseEnemyAction(state, unit);
  const reachable = reachableTiles(state, unit);
  const path = pathTo(reachable, plan.moveTo.x, plan.moveTo.y);
  animateMove(unit, path, () => {
    refreshThreat();
    const target = plan.target && plan.target.alive ? plan.target : null;
    // Re-check range after the move: the plan was scored from that tile.
    const inRange = target && attackTargets(state, unit).some((u) => u.id === target.id);
    if (inRange) {
      strikeSequence(unit, target, 1, () => endActivation(unit));
    } else {
      pushLog(state, `${unit.name} advances and holds position.`);
      schedule(420, () => endActivation(unit));
    }
  });
}

// ------------------------------------------------------------------- input
function tileFromPixel(px, py) {
  const x = Math.floor((px - BOARD_X) / TILE);
  const y = Math.floor((py - BOARD_Y) / TILE);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
}

function abilityRange(unit) {
  switch (unit.ability.kind) {
    case 'volley': return [2, 4];
    case 'nova': return [1, 3];
    case 'mend': return [0, 3];
    default: return [1, 1];
  }
}

function enterAttackMode(unit) {
  ui.mode = 'attack';
  clearTargeting();
  ui.rangeTiles = tilesInRange(state, unit);
  sfx.select();
}

function enterAbilityMode(unit) {
  ui.mode = 'ability';
  clearTargeting();
  ui.rangeTiles = tilesInRange(state, unit, unit, abilityRange(unit));
  ui.forecastScale = { bash: 0.6, pierce: 0.9, volley: 0.6, nova: 0.75 }[unit.ability.kind] || 1;
  sfx.select();
}

function handleButton(id) {
  const unit = activeUnit(state);
  if (id === 'start') { sfx.turn(); startChapter(0); return; }
  if (id === 'next') {
    if (state.mapIndex >= 2) {
      state.phase = 'campaign';
      ui.mode = 'over';
      sfx.victory();
    } else startChapter(state.mapIndex + 1);
    return;
  }
  if (id === 'retry') { startChapter(state.mapIndex); return; }
  if (id === 'restart') { startChapter(0); return; }
  if (!unit || unit.side !== 'player' || ui.busy) return;
  if (id === 'threat') {
    ui.showThreat = !ui.showThreat;
    refreshThreat();
    sfx.select();
  } else if (id === 'wait') {
    pushLog(state, `${unit.name} waits, banner held high.`);
    endActivation(unit);
  } else if (id === 'attack') enterAttackMode(unit);
  else if (id === 'ability' && unit.cooldown === 0) enterAbilityMode(unit);
  else if (id === 'cancel') { ui.mode = 'action'; clearTargeting(); }
  else if (id === 'undo' && ui.undoFrom) {
    unit.x = ui.undoFrom.x;
    unit.y = ui.undoFrom.y;
    ui.undoFrom = null;
    ui.mode = 'move';
    ui.reachable = reachableTiles(state, unit);
    clearTargeting();
    pushLog(state, `${unit.name} steps back. Choose again.`);
  }
}

function handleTileClick(tile) {
  if (state.phase !== 'battle' || ui.busy) return;
  const unit = activeUnit(state);
  if (!unit || unit.side !== 'player') return;
  if (ui.mode === 'move') {
    if (ui.reachable && ui.reachable.has(key(tile.x, tile.y))) {
      const path = pathTo(ui.reachable, tile.x, tile.y);
      ui.undoFrom = { x: unit.x, y: unit.y };
      ui.path = [];
      animateMove(unit, path, () => {
        ui.mode = 'action';
        ui.reachable = null;
        refreshThreat();
        const targets = attackTargets(state, unit);
        pushLog(state, targets.length
          ? `${unit.name} moves — ${targets.length} foe${targets.length > 1 ? 's' : ''} in range!`
          : `${unit.name} moves. No foe in range; ability or Wait.`);
      });
    }
    return;
  }
  if (ui.mode === 'attack') {
    const target = unitAt(state, tile.x, tile.y);
    if (target && target.side === 'enemy' &&
        attackTargets(state, unit).some((u) => u.id === target.id)) {
      clearTargeting();
      strikeSequence(unit, target, 1, () => endActivation(unit));
    }
    return;
  }
  if (ui.mode === 'ability') {
    const kind = unit.ability.kind;
    const dist = manhattan(unit, tile);
    const [min, max] = abilityRange(unit);
    if (dist < min || dist > max) return;
    if (kind === 'mend') {
      const ally = unitAt(state, tile.x, tile.y);
      if (ally && ally.side === 'player') useAbility(unit, tile);
    } else if (kind === 'bash' || kind === 'pierce') {
      const target = unitAt(state, tile.x, tile.y);
      if (target && target.side === 'enemy') useAbility(unit, tile);
    } else {
      useAbility(unit, tile);
    }
  }
}

function updateHover(tile) {
  ui.hover = tile;
  const unit = activeUnit(state);
  if (!tile || state.phase !== 'battle' || !unit) {
    ui.forecastId = null;
    ui.blast = [];
    return;
  }
  if (ui.mode === 'move' && ui.reachable) {
    ui.path = ui.reachable.has(key(tile.x, tile.y)) ? pathTo(ui.reachable, tile.x, tile.y) : [];
  }
  if (ui.mode === 'attack' || ui.mode === 'ability') {
    const hovered = unitAt(state, tile.x, tile.y);
    const kind = unit.ability.kind;
    if (ui.mode === 'ability' && (kind === 'volley' || kind === 'nova')) {
      const dist = manhattan(unit, tile);
      const [min, max] = abilityRange(unit);
      ui.blast = dist >= min && dist <= max ? blastTiles(tile.x, tile.y) : [];
      ui.forecastId = hovered && hovered.side === 'enemy' && ui.blast.length ? hovered.id : null;
    } else {
      ui.blast = [];
      ui.forecastId = hovered && hovered.side === 'enemy' ? hovered.id : null;
      if (ui.mode === 'attack') ui.forecastScale = 1;
    }
  }
}

attachInput(canvas, {
  onMove(px, py) {
    ui.mouse = { x: px, y: py };
    updateHover(tileFromPixel(px, py));
  },
  onClick(px, py) {
    const button = ui.buttons.find((b) => !b.disabled &&
      px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h);
    if (button) { handleButton(button.id); return; }
    const tile = tileFromPixel(px, py);
    if (tile) { ui.cursor = tile; handleTileClick(tile); }
  },
  onCancel() {
    if (ui.mode === 'attack' || ui.mode === 'ability') handleButton('cancel');
    else if (ui.mode === 'action') handleButton('undo');
  },
  onKey(k) {
    const unit = activeUnit(state);
    const moves = {
      ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
      w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
    };
    if (moves[k]) {
      ui.cursorVisible = true;
      ui.cursor = {
        x: Math.max(0, Math.min(COLS - 1, ui.cursor.x + moves[k][0])),
        y: Math.max(0, Math.min(ROWS - 1, ui.cursor.y + moves[k][1])),
      };
      updateHover(ui.cursor);
      return;
    }
    if (k === 'Enter') {
      if (state.phase === 'title') handleButton('start');
      else if (state.phase === 'victory') handleButton('next');
      else if (state.phase === 'defeat') handleButton('retry');
      else if (state.phase === 'campaign') handleButton('restart');
      else handleTileClick(ui.cursor);
    } else if (k === 'Escape') {
      if (ui.mode === 'attack' || ui.mode === 'ability') handleButton('cancel');
      else if (ui.mode === 'action') handleButton('undo');
    } else if (k === ' ') {
      if (unit && unit.side === 'player' && (ui.mode === 'move' || ui.mode === 'action')) handleButton('wait');
    } else if (k === '1' && ui.mode === 'action') handleButton('attack');
    else if (k === '2' && ui.mode === 'action') handleButton('ability');
    else if (k === 't' || k === 'T') handleButton('threat');
    else if (k === 'm' || k === 'M') {
      setMuted(!isMuted());
      pushLog(state, isMuted() ? 'Sound muted.' : 'Sound on.');
    } else if (k === 'Tab') {
      // Tab jumps the cursor to the next living foe: a targeting shortcut.
      const foes = living(state, 'enemy');
      if (foes.length) {
        const idx = foes.findIndex((f) => f.x === ui.cursor.x && f.y === ui.cursor.y);
        const next = foes[(idx + 1) % foes.length];
        ui.cursor = { x: next.x, y: next.y };
        ui.cursorVisible = true;
        updateHover(ui.cursor);
      }
    }
  },
});

// -------------------------------------------------------------------- loop
if (shot && SHOT_MAP[shot] !== undefined) {
  applyShot(state, ui, shot);
} else {
  ui.mode = 'title';
  ui.selectedId = state.units[0].id;
  refreshThreat();
}

function frame(now) {
  if (!ui.frozen) {
    ui.time = now;
    for (let i = pending.length - 1; i >= 0; i--) {
      if (pending[i].at <= ui.time) {
        const { fn } = pending[i];
        pending.splice(i, 1);
        fn();
      }
    }
    ui.floaters = ui.floaters.filter((f) => ui.time - f.born < 1500);
    ui.particles = ui.particles.filter((p) => ui.time - p.born < p.life);
  }
  drawScene(ctx, state, ui);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

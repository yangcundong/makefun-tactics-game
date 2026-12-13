// Screenshot staging: ?shot=battle|nova|enemy|victory freezes a real battle
// state mid-action so screenshots show the game itself, never a mock-up.
// Each scene is built from the same units, rules and overlays as live play.

import { blastTiles, key, reachableTiles, threatTiles, tilesInRange } from './rules.js';
import { living, pushLog, rebuildQueue } from './state.js';

export const SHOT_MAP = { battle: 0, nova: 1, enemy: 0, victory: 2 };

function place(state, name, x, y, hp = null) {
  const unit = state.units.find((u) => u.name === name);
  if (!unit) return null;
  unit.x = x;
  unit.y = y;
  if (hp !== null) unit.hp = Math.min(hp, unit.maxHp);
  return unit;
}

function makeActive(state, name) {
  rebuildQueue(state);
  const unit = state.units.find((u) => u.name === name);
  const index = state.queue.indexOf(unit.id);
  state.queueIndex = index;
  state.queue.slice(0, index).forEach((id) => {
    const earlier = state.units.find((u) => u.id === id);
    if (earlier) earlier.acted = true;
  });
  return unit;
}

export function applyShot(state, ui, shot) {
  ui.frozen = true;
  ui.time = 6000;
  state.phase = 'battle';
  ui.showThreat = true;

  if (shot === 'battle') {
    state.round = 2;
    place(state, 'Bram', 6, 4, 24);
    place(state, 'Sella', 5, 4, 26);
    place(state, 'Wren', 6, 2, 21);
    place(state, 'Odile', 4, 5, 17);
    place(state, 'Miren', 5, 6, 22);
    place(state, 'Ghor', 8, 4, 27);
    place(state, 'Pell', 9, 2, 21);
    place(state, 'Ashfang', 8, 6, 14);
    place(state, 'Vess', 10, 5, 19);
    place(state, 'Dain', 10, 1, 18);
    place(state, 'Cinder', 7, 3, 20);
    const wren = makeActive(state, 'Wren');
    const ghor = state.units.find((u) => u.name === 'Ghor');
    // Wren at (6,2) to Ghor at (8,4) is range 4: step her to the ford bank.
    wren.x = 6; wren.y = 3;
    ui.mode = 'attack';
    ui.selectedId = wren.id;
    ui.forecastId = ghor.id;
    ui.hover = { x: ghor.x, y: ghor.y };
    ui.cursor = { x: ghor.x, y: ghor.y };
    ui.rangeTiles = tilesInRange(state, wren);
    pushLog(state, 'Sella spears Cinder for 8 — CRITICAL!');
    pushLog(state, 'Wren lines up a shot on Ghor. Check the forecast.');
    ui.floaters = [{ x: 7, y: 3, text: '-8 CRIT', color: '#ffd34d', born: 5450, big: true }];
  }

  if (shot === 'nova') {
    state.round = 3;
    place(state, 'Bram', 4, 4, 22);
    place(state, 'Sella', 5, 5, 19);
    place(state, 'Wren', 3, 2, 21);
    place(state, 'Odile', 6, 4, 16);
    place(state, 'Miren', 4, 6, 20);
    place(state, 'Varga', 8, 4, 31);
    place(state, 'Ashfang', 7, 4, 12);
    place(state, 'Cinder', 9, 6, 20);
    place(state, 'Vess', 9, 4, 15);
    place(state, 'Pell', 8, 5, 17);
    place(state, 'Ghor', 8, 3, 29);
    place(state, 'Dain', 10, 2, 18);
    const odile = makeActive(state, 'Odile');
    odile.cooldown = 0;
    const varga = state.units.find((u) => u.name === 'Varga');
    ui.mode = 'ability';
    ui.selectedId = odile.id;
    ui.forecastId = varga.id;
    ui.forecastScale = 0.75;
    ui.hover = { x: 8, y: 4 };
    ui.cursor = { x: 8, y: 4 };
    ui.rangeTiles = tilesInRange(state, odile, odile, [1, 4]);
    ui.blast = blastTiles(8, 4);
    pushLog(state, 'The raiders bunch up around Varga — a gift.');
    pushLog(state, 'Odile gathers emberfire: Ember Nova on the cross.');
  }

  if (shot === 'enemy') {
    state.round = 2;
    place(state, 'Bram', 6, 4, 15);
    place(state, 'Sella', 4, 2, 20); // in the pines: that is why Pell missed
    place(state, 'Wren', 3, 3, 21);
    place(state, 'Odile', 4, 6, 13);
    place(state, 'Miren', 5, 5, 22);
    place(state, 'Ghor', 7, 4, 24);
    place(state, 'Pell', 9, 2, 21);
    place(state, 'Ashfang', 7, 6, 18);
    place(state, 'Vess', 10, 5, 19);
    place(state, 'Dain', 9, 1, 21);
    place(state, 'Cinder', 8, 3, 11);
    const ghor = makeActive(state, 'Ghor');
    ui.mode = 'enemy';
    ui.selectedId = ghor.id;
    ui.hover = { x: 6, y: 4 };
    ui.cursor = { x: 6, y: 4 };
    ui.banner = null; // the panel already reads ENEMY ACTIVATION; keep the board clear
    ui.floaters = [
      { x: 6, y: 4, text: '-9', color: '#ff8a7a', born: 5400, big: true },
      { x: 4, y: 2, text: 'MISS — forest cover', color: '#cdeac0', born: 5550, big: false },
    ];
    pushLog(state, 'Pell misses Sella (pine forest cover).');
    pushLog(state, 'Ghor smashes Bram for 9. Miren, you are up next.');
  }

  if (shot === 'victory') {
    state.round = 6;
    state.phase = 'victory';
    for (const foe of living(state, 'enemy')) { foe.alive = false; foe.hp = 0; }
    place(state, 'Bram', 8, 4, 18);
    place(state, 'Sella', 7, 3, 21);
    place(state, 'Wren', 6, 2, 14);
    place(state, 'Odile', 6, 6, 11);
    place(state, 'Miren', 7, 5, 22);
    state.stats = { playerDamage: 148, enemyDamage: 63, misses: 5, crits: 4, heals: 24 };
    ui.mode = 'over';
    ui.showThreat = false;
    pushLog(state, 'Varga falls — the Ember Gate is yours!');
    ui.floaters = [{ x: 8, y: 4, text: '★ VICTORY', color: '#ffcf5c', born: 5500, big: true }];
  }

  ui.threat = ui.showThreat ? threatTiles(state) : new Set();
  if (ui.mode === 'move') {
    const active = state.units.find((u) => u.id === ui.selectedId);
    if (active) ui.reachable = reachableTiles(state, active);
  }
  ui.path = [];
  return key(0, 0); // keep tree-shakers honest; key is part of the rules API
}

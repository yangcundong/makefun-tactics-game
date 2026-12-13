// All drawing: terrain, unit silhouettes, range overlays, the turn-order
// strip, the forecast panel and the title / victory screens. The renderer also
// registers the clickable buttons for the current mode into ui.buttons, so
// input handling and what is on screen can never disagree.

import { BOARD_X, BOARD_Y, CLASSES, COLS, HELP_LINES, ROWS, TILE } from './config.js';
import { forecast, key, terrainAt, terrainChar, unitAt } from './rules.js';
import { activeUnit, living, unitById } from './state.js';

export const PANEL_X = 816;
export const PANEL_W = 440;

const INK = '#f4ead8';
const DIM = '#b8b2a4';
const GOLD = '#ffcf5c';
const PLAYER = '#39d0c4';
const ENEMY = '#ff6b5e';

const GLYPH = {
  knight: 'K', spear: 'S', archer: 'A', mage: 'M', cleric: 'C',
  brute: 'B', wolf: 'W', raider: 'R', hexer: 'H', captain: '★',
};

function hash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) * 1274126177 >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = 'rgba(24,27,40,0.94)') {
  roundRect(ctx, x, y, w, h, 12);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,207,92,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, size = 16, color = INK, align = 'left', weight = '600') {
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function wrap(ctx, str, x, y, maxWidth, size, color, lineHeight = size + 5) {
  ctx.font = `600 ${size}px Georgia, serif`;
  const words = str.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, cy, size, color);
      line = word;
      cy += lineHeight;
    } else line = trial;
  }
  if (line) text(ctx, line, x, cy, size, color);
  return cy + lineHeight;
}

// ---------------------------------------------------------------- terrain
function drawTerrainTile(ctx, state, ui, x, y) {
  const px = BOARD_X + x * TILE;
  const py = BOARD_Y + y * TILE;
  const ch = terrainChar(state, x, y);
  const checker = (x + y) % 2 === 0;
  ctx.fillStyle = checker ? '#5d8f4e' : '#548548';
  ctx.fillRect(px, py, TILE, TILE);
  // Deterministic grass speckles so the meadow is not a flat chessboard.
  ctx.fillStyle = 'rgba(255,255,220,0.10)';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(px + 6 + hash(x, y, i) * 50, py + 6 + hash(y, x, i + 9) * 50, 3, 2);
  }
  if (ch === '~' || ch === 'B') {
    ctx.fillStyle = '#2e6fb7';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(190,230,255,0.65)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * 18 + Math.sin(ui.time / 600 + x + i) * 2;
      ctx.beginPath();
      ctx.moveTo(px + 6, wy);
      ctx.quadraticCurveTo(px + 20, wy - 5, px + 34, wy);
      ctx.quadraticCurveTo(px + 48, wy + 5, px + 58, wy);
      ctx.stroke();
    }
  }
  if (ch === 'B') {
    ctx.fillStyle = '#9a6b3f';
    ctx.fillRect(px, py + 8, TILE, TILE - 16);
    ctx.fillStyle = '#7d552f';
    for (let i = 0; i < 5; i++) ctx.fillRect(px + 4 + i * 13, py + 8, 3, TILE - 16);
    ctx.fillStyle = '#5d3f22';
    ctx.fillRect(px, py + 6, TILE, 5);
    ctx.fillRect(px, py + TILE - 11, TILE, 5);
  }
  if (ch === '=') {
    ctx.fillStyle = checker ? '#c9b083' : '#bfa578';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = 'rgba(120,95,60,0.5)';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.ellipse(px + 10 + hash(x, y, i + 20) * 44, py + 10 + hash(y, x, i + 30) * 44, 6, 4, 0, 0, 7);
      ctx.fill();
    }
  }
  if (ch === 'F') {
    for (const [ox, oy, s] of [[18, 38, 1], [42, 30, 1.15], [30, 50, 0.9]]) {
      ctx.fillStyle = '#5d3f22';
      ctx.fillRect(px + ox - 2, py + oy, 4, 10);
      ctx.fillStyle = '#1f5c38';
      for (let tier = 0; tier < 3; tier++) {
        const w = (15 - tier * 3.5) * s;
        const ty = py + oy - tier * 11;
        ctx.beginPath();
        ctx.moveTo(px + ox - w, ty);
        ctx.lineTo(px + ox + w, ty);
        ctx.lineTo(px + ox, ty - 17 * s);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(140,230,160,0.35)';
      ctx.beginPath();
      ctx.moveTo(px + ox, py + oy - 38 * s);
      ctx.lineTo(px + ox + 5 * s, py + oy - 22 * s);
      ctx.lineTo(px + ox, py + oy - 22 * s);
      ctx.closePath();
      ctx.fill();
    }
  }
  if (ch === 'H') {
    ctx.fillStyle = '#b99a62';
    ctx.beginPath();
    ctx.ellipse(px + 32, py + 44, 27, 15, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#cdb07a';
    ctx.beginPath();
    ctx.ellipse(px + 32, py + 38, 19, 11, 0, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(110,85,45,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(px + 32, py + 44, 27, 15, 0, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    text(ctx, '▲', px + 32, py + 24, 13, '#7a5f30', 'center', '700');
  }
  if (ch === '+') {
    ctx.fillStyle = '#8d93a5';
    ctx.fillRect(px + 10, py + 18, 44, 38);
    ctx.fillStyle = '#a7adbd';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 10 + i * 12, py + 10, 8, 10);
    ctx.fillStyle = '#6d7387';
    ctx.fillRect(px + 26, py + 36, 12, 20);
    ctx.strokeStyle = '#565c70';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 10, py + 18, 44, 38);
    ctx.fillStyle = '#c0392b';
    ctx.beginPath();
    ctx.moveTo(px + 32, py + 10);
    ctx.lineTo(px + 46, py + 15);
    ctx.lineTo(px + 32, py + 20);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#3d4152';
    ctx.beginPath();
    ctx.moveTo(px + 32, py + 8);
    ctx.lineTo(px + 32, py + 24);
    ctx.stroke();
  }
  if (ch === '#') {
    ctx.fillStyle = '#6e7484';
    for (const [ox, oy, w, h] of [[8, 52, 22, 34], [26, 56, 26, 44], [44, 52, 18, 28]]) {
      ctx.beginPath();
      ctx.moveTo(px + ox, py + oy);
      ctx.lineTo(px + ox + w / 2, py + oy - h);
      ctx.lineTo(px + ox + w, py + oy);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.moveTo(px + 39, py + 12);
    ctx.lineTo(px + 46, py + 30);
    ctx.lineTo(px + 39, py + 30);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(20,30,20,0.22)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

// ------------------------------------------------------------------- units
function drawFigure(ctx, unit, cx, cy, t) {
  const spec = CLASSES[unit.cls];
  const bob = Math.sin(t / 420 + unit.id * 1.7) * 1.6;
  const y = cy + bob;
  const c = spec.color;
  const d = spec.dark;
  ctx.lineCap = 'round';
  if (unit.cls === 'wolf') {
    ctx.fillStyle = d;
    ctx.beginPath(); ctx.ellipse(cx, y + 6, 20, 10, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + 18, y - 2, 9, 7, 0, 0, 7); ctx.fill();
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.ellipse(cx - 2, y + 3, 17, 8, 0, 0, 7); ctx.fill();
    for (const lx of [-13, -5, 9, 16]) ctx.fillRect(cx + lx, y + 11, 4, 11);
    ctx.strokeStyle = d; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(cx - 19, y + 2); ctx.quadraticCurveTo(cx - 28, y - 8, cx - 24, y - 14); ctx.stroke();
    ctx.fillStyle = d;
    for (const ex of [12, 20]) {
      ctx.beginPath(); ctx.moveTo(cx + ex, y - 8); ctx.lineTo(cx + ex + 3, y - 16); ctx.lineTo(cx + ex + 6, y - 8); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#ffd34d';
    ctx.beginPath(); ctx.arc(cx + 21, y - 4, 2.2, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillRect(cx + 24, y + 1, 3, 5);
    return;
  }
  const big = unit.cls === 'brute' || unit.cls === 'captain' ? 1.18 : 1;
  // Cloak / robe body.
  ctx.fillStyle = d;
  ctx.beginPath();
  ctx.moveTo(cx - 13 * big, y + 22);
  ctx.quadraticCurveTo(cx - 11 * big, y - 6, cx, y - 10 * big);
  ctx.quadraticCurveTo(cx + 11 * big, y - 6, cx + 13 * big, y + 22);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.moveTo(cx - 9 * big, y + 22);
  ctx.quadraticCurveTo(cx - 8 * big, y - 4, cx, y - 8 * big);
  ctx.quadraticCurveTo(cx + 8 * big, y - 4, cx + 9 * big, y + 22);
  ctx.closePath();
  ctx.fill();
  // Head.
  ctx.fillStyle = unit.cls === 'hexer' ? '#e8f6f2' : '#f2c79b';
  ctx.beginPath(); ctx.arc(cx, y - 15 * big, 7.5 * big, 0, 7); ctx.fill();
  ctx.strokeStyle = d; ctx.lineWidth = 3;
  if (unit.cls === 'knight' || unit.cls === 'captain') {
    ctx.fillStyle = '#c8ccd8';
    ctx.beginPath(); ctx.arc(cx, y - 17 * big, 8 * big, Math.PI, 0); ctx.fill();
    ctx.fillRect(cx - 8 * big, y - 17 * big, 16 * big, 4);
    ctx.fillStyle = unit.cls === 'captain' ? GOLD : '#c0392b';
    ctx.beginPath();
    ctx.moveTo(cx, y - 25 * big);
    ctx.quadraticCurveTo(cx + 12, y - 22 * big, cx + 10, y - 12 * big);
    ctx.quadraticCurveTo(cx + 4, y - 18 * big, cx, y - 19 * big);
    ctx.closePath(); ctx.fill();
    // Sword and shield.
    ctx.strokeStyle = '#e8ecf4'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(cx + 11, y + 8); ctx.lineTo(cx + 22, y - 14); ctx.stroke();
    ctx.fillStyle = unit.side === 'player' ? '#1f7a72' : '#8a2f2f';
    ctx.beginPath();
    ctx.moveTo(cx - 20, y - 4); ctx.lineTo(cx - 8, y - 4); ctx.lineTo(cx - 9, y + 12);
    ctx.quadraticCurveTo(cx - 14, y + 18, cx - 19, y + 12);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.arc(cx - 14, y + 4, 3, 0, 7); ctx.fill();
  } else if (unit.cls === 'spear') {
    ctx.fillStyle = d;
    ctx.beginPath(); ctx.arc(cx, y - 18, 8, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#7d552f'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(cx + 13, y + 22); ctx.lineTo(cx + 17, y - 26); ctx.stroke();
    ctx.fillStyle = '#e8ecf4';
    ctx.beginPath(); ctx.moveTo(cx + 17, y - 34); ctx.lineTo(cx + 13, y - 24); ctx.lineTo(cx + 21, y - 24); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e0655a';
    ctx.beginPath(); ctx.moveTo(cx + 17, y - 24); ctx.lineTo(cx + 27, y - 20); ctx.lineTo(cx + 17, y - 15); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b8862f';
    ctx.beginPath(); ctx.arc(cx - 14, y + 6, 9, 0, 7); ctx.fill();
    ctx.fillStyle = d;
    ctx.beginPath(); ctx.arc(cx - 14, y + 6, 4, 0, 7); ctx.fill();
  } else if (unit.cls === 'archer' || unit.cls === 'raider') {
    ctx.fillStyle = d;
    ctx.beginPath(); ctx.arc(cx, y - 16, 9, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.strokeStyle = '#7d552f'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(cx + 14, y, 17, -Math.PI * 0.42, Math.PI * 0.42); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.4;
    const bx = cx + 14 + Math.cos(Math.PI * 0.42) * 17;
    ctx.beginPath(); ctx.moveTo(bx, y - 15); ctx.lineTo(bx, y + 15); ctx.stroke();
    ctx.strokeStyle = '#e8ecf4'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx + 2, y); ctx.lineTo(bx + 8, y); ctx.stroke();
  } else if (unit.cls === 'mage' || unit.cls === 'hexer') {
    ctx.fillStyle = d;
    ctx.beginPath();
    ctx.moveTo(cx - 11, y - 19); ctx.lineTo(cx + 11, y - 19); ctx.lineTo(cx + 3, y - 38);
    ctx.quadraticCurveTo(cx - 2, y - 30, cx - 5, y - 24);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7d552f'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(cx + 14, y + 22); ctx.lineTo(cx + 17, y - 20); ctx.stroke();
    const glow = 0.65 + Math.sin(t / 260 + unit.id) * 0.35;
    ctx.fillStyle = unit.cls === 'mage' ? `rgba(255,150,60,${glow})` : `rgba(110,255,200,${glow})`;
    ctx.beginPath(); ctx.arc(cx + 17, y - 25, 6.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff7e0';
    ctx.beginPath(); ctx.arc(cx + 17, y - 25, 2.6, 0, 7); ctx.fill();
  } else if (unit.cls === 'cleric') {
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath(); ctx.arc(cx, y - 18, 8.5, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(cx + 14, y + 22); ctx.lineTo(cx + 14, y - 24); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 7, y - 17); ctx.lineTo(cx + 21, y - 17); ctx.stroke();
    ctx.fillStyle = 'rgba(255,220,120,0.5)';
    ctx.beginPath(); ctx.arc(cx, y - 16, 13, 0, 7); ctx.fill();
  } else if (unit.cls === 'brute') {
    ctx.fillStyle = d;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + s * 7, y - 20);
      ctx.quadraticCurveTo(cx + s * 16, y - 26, cx + s * 15, y - 34);
      ctx.quadraticCurveTo(cx + s * 9, y - 28, cx + s * 5, y - 26);
      ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = '#7d552f'; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(cx + 12, y + 16); ctx.lineTo(cx + 22, y - 18); ctx.stroke();
    ctx.fillStyle = '#9aa1b5';
    ctx.beginPath();
    ctx.moveTo(cx + 22, y - 26); ctx.quadraticCurveTo(cx + 36, y - 18, cx + 30, y - 4);
    ctx.lineTo(cx + 21, y - 8); ctx.closePath(); ctx.fill();
  }
}

function drawUnit(ctx, state, ui, unit) {
  const anim = ui.anim;
  let fx = unit.x, fy = unit.y;
  if (anim && anim.unitId === unit.id && anim.path && anim.path.length > 1) {
    // Walk the actual path tile by tile, easing within each step.
    const p = Math.min(1, (ui.time - anim.born) / anim.dur) * (anim.path.length - 1);
    const step = Math.min(anim.path.length - 2, Math.floor(p));
    const frac = p - step;
    const ease = frac * frac * (3 - 2 * frac);
    fx = anim.path[step].x + (anim.path[step + 1].x - anim.path[step].x) * ease;
    fy = anim.path[step].y + (anim.path[step + 1].y - anim.path[step].y) * ease;
  } else if (anim && anim.unitId === unit.id && anim.from && anim.to) {
    const p = Math.min(1, (ui.time - anim.born) / anim.dur);
    const ease = anim.kind === 'lunge' ? Math.sin(p * Math.PI) * 0.45 : p;
    fx = anim.from.x + (anim.to.x - anim.from.x) * ease;
    fy = anim.from.y + (anim.to.y - anim.from.y) * ease;
  }
  const cx = BOARD_X + fx * TILE + TILE / 2;
  const cy = BOARD_Y + fy * TILE + TILE / 2;
  const active = activeUnit(state);
  const isActive = active && active.id === unit.id && state.phase === 'battle';
  // Ground shadow + side ring.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 24, 20, 6, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? PLAYER : ENEMY;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(cx, cy + 23, 21, 7, 0, 0, 7); ctx.stroke();
  if (isActive) {
    const pulse = 24 + Math.sin(ui.time / 180) * 3;
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.ellipse(cx, cy + 23, pulse, pulse * 0.34, 0, 0, 7); ctx.stroke();
    text(ctx, '▼', cx, cy - 46 + Math.sin(ui.time / 220) * 3, 16, GOLD, 'center', '700');
  }
  if (unit.acted && state.phase === 'battle') ctx.globalAlpha = 0.55;
  drawFigure(ctx, unit, cx, cy, ui.time);
  ctx.globalAlpha = 1;
  if (unit.stunned) {
    text(ctx, '✦ ✦', cx, cy - 38, 14, '#ffe27a', 'center', '700');
    text(ctx, 'STUNNED', cx, cy + 34, 9, '#ffe27a', 'center', '700');
  }
  // HP bar with numbers: readable at screenshot size, no squinting.
  const w = 46;
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = 'rgba(10,12,20,0.78)';
  roundRect(ctx, cx - w / 2, cy + 27, w, 9, 4); ctx.fill();
  ctx.fillStyle = frac > 0.5 ? '#5fd35f' : frac > 0.25 ? '#ffb84d' : '#ff5a4d';
  if (frac > 0) { roundRect(ctx, cx - w / 2 + 1, cy + 28, (w - 2) * frac, 7, 3); ctx.fill(); }
  text(ctx, `${unit.hp}`, cx, cy + 31.5, 9, '#fff', 'center', '700');
}

// ------------------------------------------------------------------ panels
function drawTopBar(ctx, state, ui) {
  panel(ctx, 16, 10, 1248, 58, 'rgba(20,23,36,0.96)');
  text(ctx, '⚔ EMBER BANNER', 32, 30, 21, GOLD, 'left', '700');
  text(ctx, state.map.title, 32, 52, 13, DIM);
  text(ctx, `ROUND ${state.round}`, 250, 30, 17, INK, 'left', '700');
  text(ctx, `Objective: ${state.map.objective}`, 250, 52, 13, '#ffd9a0');
  // Turn order strip: the whole initiative queue, current unit ringed in gold.
  text(ctx, 'TURN ORDER →', 640, 20, 11, DIM, 'left', '700');
  const active = activeUnit(state);
  state.queue.forEach((id, i) => {
    const unit = unitById(state, id);
    if (!unit) return;
    const x = 640 + i * 46;
    const y = 46;
    const isActive = active && active.id === id;
    ctx.beginPath(); ctx.arc(x + 17, y, isActive ? 18 : 15, 0, 7);
    ctx.fillStyle = unit.alive ? CLASSES[unit.cls].dark : '#333845';
    ctx.fill();
    ctx.strokeStyle = isActive ? GOLD : unit.side === 'player' ? PLAYER : ENEMY;
    ctx.lineWidth = isActive ? 3.5 : 2;
    ctx.stroke();
    if (unit.acted && unit.alive) ctx.globalAlpha = 0.45;
    text(ctx, unit.alive ? GLYPH[unit.cls] : '✕', x + 17, y - 2, isActive ? 17 : 14, '#fff', 'center', '700');
    ctx.globalAlpha = 1;
    const frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(x + 5, y + 11, 24, 3);
    ctx.fillStyle = frac > 0.35 ? '#5fd35f' : '#ff5a4d';
    ctx.fillRect(x + 5, y + 11, 24 * frac, 3);
  });
  const foes = living(state, 'enemy').length;
  const heroes = living(state, 'player').length;
  text(ctx, `Heroes ${heroes} · Foes ${foes}`, 1248, 20, 12, DIM, 'right', '700');
}

function statLine(ctx, label, value, x, y) {
  text(ctx, label, x, y, 13, DIM, 'left', '700');
  text(ctx, String(value), x + 52, y, 15, INK, 'left', '700');
}

function drawUnitCard(ctx, state, unit, x, y, heading) {
  text(ctx, heading, x, y, 12, DIM, 'left', '700');
  const spec = CLASSES[unit.cls];
  ctx.beginPath(); ctx.arc(x + 22, y + 34, 21, 0, 7);
  ctx.fillStyle = spec.dark; ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? PLAYER : ENEMY; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, GLYPH[unit.cls], x + 22, y + 34, 20, '#fff', 'center', '700');
  text(ctx, `${unit.name} · ${unit.label}`, x + 54, y + 24, 20, unit.side === 'player' ? '#aef2ea' : '#ffb3ab', 'left', '700');
  text(ctx, unit.weapon, x + 54, y + 46, 13, DIM);
  // HP bar.
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, x, y + 62, 400, 16, 6); ctx.fill();
  ctx.fillStyle = frac > 0.5 ? '#5fd35f' : frac > 0.25 ? '#ffb84d' : '#ff5a4d';
  if (frac > 0) { roundRect(ctx, x + 1, y + 63, 398 * frac, 14, 5); ctx.fill(); }
  text(ctx, `HP ${unit.hp} / ${unit.maxHp}`, x + 200, y + 70, 13, '#10131c', 'center', '700');
  const range = unit.range[0] === unit.range[1] ? `${unit.range[0]}` : `${unit.range[0]}-${unit.range[1]}`;
  statLine(ctx, 'ATK', unit.atk, x, y + 96);
  statLine(ctx, 'DEF', unit.def, x + 105, y + 96);
  statLine(ctx, 'SPD', unit.spd, x + 210, y + 96);
  statLine(ctx, 'MOVE', unit.move, x + 315, y + 96);
  statLine(ctx, 'RANGE', range, x, y + 120);
  statLine(ctx, 'CRIT', `${unit.crit}%`, x + 105, y + 120);
  const cd = unit.cooldown > 0 ? ` (ready in ${unit.cooldown})` : ' (READY)';
  text(ctx, `★ ${unit.ability.name}${cd}`, x + 210, y + 120, 14, unit.cooldown > 0 ? DIM : GOLD, 'left', '700');
  wrap(ctx, unit.ability.desc, x, y + 142, 400, 13, DIM);
  return y + 158;
}

function drawForecast(ctx, state, ui, x, y) {
  const attacker = unitById(state, ui.selectedId) || activeUnit(state);
  const defender = ui.forecastId ? unitById(state, ui.forecastId) : null;
  if (!attacker || !defender) return y;
  const scale = ui.mode === 'ability' ? (ui.forecastScale || 0.7) : 1;
  const fc = forecast(state, attacker, defender, scale);
  panel(ctx, x - 8, y - 8, 416, 118, 'rgba(52,26,24,0.96)');
  text(ctx, '⚔ DAMAGE FORECAST', x + 4, y + 10, 14, GOLD, 'left', '700');
  text(ctx, `${attacker.name} → ${defender.name}`, x + 396, y + 10, 14, INK, 'right', '700');
  text(ctx, `Hit ${fc.hit}%`, x + 4, y + 38, 20, '#aef2ea', 'left', '700');
  text(ctx, `Damage ${fc.damage}${fc.lethal ? '  ☠ LETHAL' : ''}`, x + 150, y + 38, 20, fc.lethal ? '#ff8a7a' : INK, 'left', '700');
  text(ctx, `Crit ${fc.crit}%`, x + 330, y + 38, 16, DIM, 'left', '700');
  if (fc.coverNote) text(ctx, `Cover: ${fc.coverNote}`, x + 4, y + 64, 14, '#ffd9a0');
  else text(ctx, 'No cover — clean shot.', x + 4, y + 64, 14, DIM);
  if (fc.counter) {
    text(ctx, `Counter: ${fc.counter.hit}% for ${fc.counter.damage}${fc.counter.lethal ? '  ☠ would kill you!' : ''}`,
      x + 4, y + 88, 15, fc.counter.lethal ? '#ff8a7a' : '#ffb3ab', 'left', '700');
  } else {
    text(ctx, 'No counterattack.', x + 4, y + 88, 15, '#aef2ea');
  }
  return y + 122;
}

function buttonList(state, ui) {
  const active = activeUnit(state);
  if (state.phase === 'title') return [{ id: 'start', label: '▶  Begin the Campaign', hot: true }];
  if (state.phase === 'victory') {
    return [{ id: 'next', label: state.mapIndex >= 2 ? '★  Claim the Ember Banner' : '▶  Next Chapter', hot: true }];
  }
  if (state.phase === 'defeat') return [{ id: 'retry', label: '↻  Retry this Chapter', hot: true }];
  if (state.phase === 'campaign') return [{ id: 'restart', label: '↻  Play the Campaign Again', hot: true }];
  if (!active || active.side !== 'player' || ui.mode === 'enemy') {
    return [{ id: 'none', label: 'Enemy is acting…', disabled: true }];
  }
  if (ui.mode === 'move') {
    return [
      { id: 'wait', label: '■  Wait Here  (Space)' },
      { id: 'threat', label: ui.showThreat ? '◉  Threat Overlay: ON  (T)' : '◎  Threat Overlay  (T)' },
    ];
  }
  if (ui.mode === 'action') {
    const cd = active.cooldown;
    return [
      { id: 'attack', label: `⚔  Attack — ${active.weapon}  (1)`, hot: true },
      { id: 'ability', label: cd > 0 ? `★  ${active.ability.name} — ${cd} turn${cd > 1 ? 's' : ''} left` : `★  ${active.ability.name}  (2)`, disabled: cd > 0 },
      { id: 'undo', label: '↩  Undo Move  (Esc)' },
      { id: 'wait', label: '■  Wait  (Space)' },
    ];
  }
  if (ui.mode === 'attack' || ui.mode === 'ability') {
    return [{ id: 'cancel', label: '↩  Back  (Esc)' }];
  }
  return [{ id: 'wait', label: '■  Wait  (Space)' }];
}

// Compact both-sides roster: name, class glyph and an HP bar per unit, so the
// state of the whole battle is readable without clicking every token.
function drawRoster(ctx, state, x, y, maxY) {
  const heroes = state.units.filter((u) => u.side === 'player');
  const foes = state.units.filter((u) => u.side === 'enemy');
  const rows = Math.max(heroes.length, foes.length);
  if (y + 26 + rows * 17 > maxY) return y;
  text(ctx, 'HEROES', x, y + 8, 12, PLAYER, 'left', '700');
  text(ctx, 'FOES', x + 212, y + 8, 12, ENEMY, 'left', '700');
  const drawColumn = (units, colX) => {
    units.forEach((unit, i) => {
      const ry = y + 26 + i * 17;
      ctx.globalAlpha = unit.alive ? 1 : 0.4;
      ctx.beginPath(); ctx.arc(colX + 9, ry, 9, 0, 7);
      ctx.fillStyle = CLASSES[unit.cls].dark; ctx.fill();
      ctx.strokeStyle = unit.side === 'player' ? PLAYER : ENEMY; ctx.lineWidth = 1.5; ctx.stroke();
      text(ctx, unit.alive ? GLYPH[unit.cls] : '✕', colX + 9, ry, 10, '#fff', 'center', '700');
      text(ctx, unit.name, colX + 24, ry, 13, INK, 'left', '600');
      const frac = Math.max(0, unit.hp / unit.maxHp);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(colX + 104, ry - 4, 62, 8);
      ctx.fillStyle = frac > 0.5 ? '#5fd35f' : frac > 0.25 ? '#ffb84d' : '#ff5a4d';
      if (frac > 0) ctx.fillRect(colX + 104, ry - 4, 62 * frac, 8);
      text(ctx, `${unit.hp}`, colX + 172, ry, 11, DIM, 'left', '700');
      ctx.globalAlpha = 1;
    });
  };
  drawColumn(heroes, x);
  drawColumn(foes, x + 212);
  return y + 26 + rows * 17 + 6;
}

function drawSidePanel(ctx, state, ui) {
  panel(ctx, PANEL_X, BOARD_Y, PANEL_W, ROWS * TILE);
  const x = PANEL_X + 20;
  let y = BOARD_Y + 24;
  const active = activeUnit(state);
  const focus = (ui.hover && unitAt(state, ui.hover.x, ui.hover.y)) || active;
  if (state.phase === 'battle' && active) {
    const heading = active.side === 'player' ? 'YOUR ACTIVATION' : 'ENEMY ACTIVATION';
    y = drawUnitCard(ctx, state, active, x, y, heading);
  } else {
    text(ctx, state.map.title, x, y + 6, 19, GOLD, 'left', '700');
    y = wrap(ctx, state.map.intro, x, y + 34, 400, 15, INK, 21) + 8;
    y = wrap(ctx, `Objective: ${state.map.objective}. Five heroes, one banner, no second chances.`, x, y, 400, 14, '#ffd9a0', 20) + 6;
  }
  // Context: forecast beats hovered unit beats hovered terrain beats help.
  if (ui.forecastId && state.phase === 'battle') {
    y = drawForecast(ctx, state, ui, x, y + 6);
  } else if (focus && focus !== active && state.phase === 'battle') {
    y = drawUnitCard(ctx, state, focus, x, y + 6, focus.side === 'player' ? 'HERO' : 'FOE — hover forecast in attack mode');
  } else if (ui.hover && state.phase === 'battle') {
    const ground = terrainAt(state, ui.hover.x, ui.hover.y);
    panel(ctx, x - 8, y - 2, 416, 74, 'rgba(30,38,34,0.95)');
    text(ctx, `Terrain: ${ground.name}`, x + 4, y + 16, 16, '#cdeac0', 'left', '700');
    const bits = [];
    if (ground.cost > 50) bits.push('impassable');
    else if (ground.cost > 1) bits.push(`move cost ${ground.cost}`);
    if (ground.avoid) bits.push(`+${ground.avoid} avoid`);
    if (ground.def) bits.push(`+${ground.def} def`);
    if (ground.heal) bits.push(`heals ${ground.heal} HP`);
    if (terrainChar(state, ui.hover.x, ui.hover.y) === 'H') bits.push('+1 bow/spell range, +1 atk');
    text(ctx, bits.length ? bits.join(' · ') : 'open ground, no bonuses', x + 4, y + 42, 14, DIM);
    y += 84;
  } else if (state.phase === 'battle') {
    for (const line of HELP_LINES) y = wrap(ctx, line, x, y + 4, 400, 13.5, DIM, 19);
    y += 4;
  }
  // Prompt line: what the game wants from you right now.
  if (state.phase === 'battle' && active && active.side === 'player') {
    const prompts = {
      move: `Move ${active.name}: click a blue tile (or stay and Wait).`,
      action: `${active.name} moved. Attack, use ${active.ability.name}, or Wait.`,
      attack: 'Click a red foe to strike. Hover reads the forecast.',
      ability: active.ability.kind === 'mend' ? 'Click a wounded ally to Mend.' : 'Click a target tile for the blast.',
    };
    if (prompts[ui.mode]) y = wrap(ctx, `▸ ${prompts[ui.mode]}`, x, y + 10, 400, 15, '#aef2ea', 20);
  }
  // Buttons anchored to the panel foot; the roster fills whatever space the
  // context box left above them.
  const buttons = buttonList(state, ui);
  const buttonsTop = BOARD_Y + ROWS * TILE - 16 - buttons.length * 52;
  y = drawRoster(ctx, state, x, y + 10, buttonsTop - 8);
  if (state.phase !== 'battle' && y + 110 < buttonsTop) {
    // Campaign progress on title / end screens: where you are in the story.
    text(ctx, 'THE CAMPAIGN', x, y + 16, 12, DIM, 'left', '700');
    const chapters = ['Chapter 1 · The River Ford', 'Chapter 2 · Pines of Ambush', 'Chapter 3 · The Ember Gate'];
    chapters.forEach((name, i) => {
      const done = i < state.mapIndex || state.phase === 'campaign' ||
        (state.phase === 'victory' && i === state.mapIndex);
      const current = i === state.mapIndex && !done;
      text(ctx, done ? '★' : current ? '▸' : '·', x + 6, y + 44 + i * 26, 16, done ? GOLD : current ? '#aef2ea' : DIM, 'center', '700');
      text(ctx, name, x + 28, y + 44 + i * 26, 15, done ? DIM : current ? INK : DIM, 'left', current ? '700' : '600');
    });
  }
  ui.buttons = [];
  let by = BOARD_Y + ROWS * TILE - 16 - buttons.length * 52;
  for (const button of buttons) {
    const rect = { ...button, x, y: by, w: 400, h: 44 };
    ui.buttons.push(rect);
    const hovered = ui.mouse && ui.mouse.x >= rect.x && ui.mouse.x <= rect.x + rect.w &&
      ui.mouse.y >= rect.y && ui.mouse.y <= rect.y + rect.h;
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 9);
    ctx.fillStyle = button.disabled ? 'rgba(70,74,90,0.55)'
      : button.hot ? (hovered ? '#e8a83e' : '#c98a2b')
      : hovered ? 'rgba(84,96,130,0.95)' : 'rgba(52,60,86,0.95)';
    ctx.fill();
    ctx.strokeStyle = button.hot ? GOLD : 'rgba(180,190,220,0.4)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text(ctx, button.label, rect.x + rect.w / 2, rect.y + rect.h / 2, 16,
      button.disabled ? '#9aa0b5' : button.hot ? '#221806' : INK, 'center', '700');
    by += 52;
  }
}

function drawBoard(ctx, state, ui) {
  // Frame.
  ctx.fillStyle = '#2a2118';
  roundRect(ctx, BOARD_X - 8, BOARD_Y - 8, COLS * TILE + 16, ROWS * TILE + 16, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,207,92,0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) drawTerrainTile(ctx, state, ui, x, y);
  }
  const tileRect = (x, y) => [BOARD_X + x * TILE, BOARD_Y + y * TILE];
  // Threat overlay first, under everything else.
  if (ui.showThreat && ui.threat) {
    ctx.fillStyle = 'rgba(168,85,247,0.16)';
    for (const k of ui.threat) {
      const [x, y] = k.split(',').map(Number);
      const [px, py] = tileRect(x, y);
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.fillStyle = 'rgba(216,180,254,0.9)';
      ctx.beginPath(); ctx.arc(px + TILE - 9, py + 9, 3.5, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(168,85,247,0.16)';
    }
  }
  // Movement range.
  if (ui.mode === 'move' && ui.reachable) {
    for (const node of ui.reachable.values()) {
      const [px, py] = tileRect(node.x, node.y);
      ctx.fillStyle = 'rgba(56,150,255,0.34)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(140,200,255,0.75)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px + 3.5, py + 3.5, TILE - 7, TILE - 7);
    }
  }
  // Attack / ability range.
  if ((ui.mode === 'attack' || ui.mode === 'ability') && ui.rangeTiles) {
    for (const tile of ui.rangeTiles) {
      const [px, py] = tileRect(tile.x, tile.y);
      const foe = unitAt(state, tile.x, tile.y);
      ctx.fillStyle = foe && foe.side === 'enemy' ? 'rgba(255,70,55,0.45)' : 'rgba(255,120,70,0.13)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(255,150,130,0.8)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px + 3.5, py + 3.5, TILE - 7, TILE - 7);
    }
  }
  if (ui.blast && ui.blast.length) {
    for (const tile of ui.blast) {
      const [px, py] = tileRect(tile.x, tile.y);
      ctx.fillStyle = 'rgba(255,170,40,0.5)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
    }
  }
  // Path preview.
  if (ui.path && ui.path.length > 1) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    ctx.setLineDash([2, 7]);
    ctx.beginPath();
    ui.path.forEach((step, i) => {
      const cx = BOARD_X + step.x * TILE + TILE / 2;
      const cy = BOARD_Y + step.y * TILE + TILE / 2;
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Coordinates.
  ctx.font = '700 10px Georgia, serif';
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.textAlign = 'left';
  for (let x = 0; x < COLS; x++) ctx.fillText(String.fromCharCode(97 + x), BOARD_X + x * TILE + 4, BOARD_Y + 11);
  for (let y = 0; y < ROWS; y++) ctx.fillText(String(y + 1), BOARD_X + 4, BOARD_Y + y * TILE + 22);
  // Units, back row first so figures overlap naturally.
  const sorted = [...state.units].filter((u) => u.alive).sort((a, b) => a.y - b.y);
  for (const unit of sorted) drawUnit(ctx, state, ui, unit);
  // Hover + keyboard cursor.
  if (ui.hover) {
    const [px, py] = tileRect(ui.hover.x, ui.hover.y);
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
  }
  if (ui.cursor && ui.cursorVisible) {
    const [px, py] = tileRect(ui.cursor.x, ui.cursor.y);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 5]);
    ctx.strokeRect(px + 6, py + 6, TILE - 12, TILE - 12);
    ctx.setLineDash([]);
  }
}

function drawLog(ctx, state) {
  panel(ctx, 16, 664, 792, 48, 'rgba(20,23,36,0.96)');
  const lines = state.log.slice(-2);
  lines.forEach((line, i) => {
    text(ctx, i === lines.length - 1 ? `▸ ${line}` : line, 32, 680 + i * 19, 14,
      i === lines.length - 1 ? INK : DIM);
  });
  text(ctx, 'T threat · M mute · H help', 792, 680, 12, DIM, 'right');
}

function drawFx(ctx, ui) {
  for (const p of ui.particles) {
    const age = (ui.time - p.born) / p.life;
    if (age >= 1) continue;
    ctx.globalAlpha = 1 - age;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x + p.vx * age * 60, p.y + p.vy * age * 60 + age * age * 40, p.size * (1 - age * 0.5), 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of ui.floaters) {
    const age = (ui.time - f.born) / 1400;
    if (age >= 1) continue;
    const cx = BOARD_X + f.x * TILE + TILE / 2;
    const cy = BOARD_Y + f.y * TILE - age * 44;
    ctx.globalAlpha = age < 0.75 ? 1 : 1 - (age - 0.75) * 4;
    ctx.font = `700 ${f.big ? 30 : 22}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(10,10,16,0.85)';
    ctx.strokeText(f.text, cx, cy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, cx, cy);
  }
  ctx.globalAlpha = 1;
}

function drawBanner(ctx, ui) {
  if (!ui.banner) return;
  const age = ui.time - ui.banner.born;
  if (age > 1700) return;
  const alpha = age < 200 ? age / 200 : age > 1350 ? 1 - (age - 1350) / 350 : 1;
  ctx.globalAlpha = Math.max(0, alpha);
  ctx.fillStyle = 'rgba(14,16,26,0.82)';
  ctx.fillRect(0, 300, 1280, 104);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, 300, 1280, 3);
  ctx.fillRect(0, 401, 1280, 3);
  text(ctx, ui.banner.text, 640, 342, 42, INK, 'center', '700');
  if (ui.banner.sub) text(ctx, ui.banner.sub, 640, 378, 17, '#ffd9a0', 'center');
  ctx.globalAlpha = 1;
}

function drawOverlay(ctx, state, ui) {
  if (state.phase === 'battle') return;
  ctx.fillStyle = 'rgba(10,12,20,0.62)';
  ctx.fillRect(0, 68, 808, 588);
  const cx = 412;
  if (state.phase === 'title') {
    text(ctx, 'EMBER BANNER', cx, 196, 64, GOLD, 'center', '700');
    text(ctx, 'T A C T I C S', cx, 244, 30, INK, 'center', '700');
    wrapCentered(ctx, 'Five heroes. Three maps. Every activation in speed order —', cx, 292, 620, 18, '#e8dfc8');
    wrapCentered(ctx, 'forecast the damage, mind the forest cover, and rout the raider band.', cx, 318, 620, 18, '#e8dfc8');
    const features = [
      '⚔  Damage forecasts with counterattack warnings',
      '★  Five signature abilities: bash, pierce, volley, nova, mend',
      '♟  Terrain that matters: forest, hills, forts, a river ford',
      '◉  Purple threat overlay shows where foes can strike',
    ];
    features.forEach((line, i) => text(ctx, line, cx, 368 + i * 32, 17, '#cfe8df', 'center'));
    text(ctx, 'Click Begin the Campaign →', cx, 528, 17, GOLD, 'center', '700');
    return;
  }
  const titles = {
    victory: '★ CHAPTER CLEAR ★',
    defeat: 'THE BANNER FALLS',
    campaign: '★ THE EMBER BANNER IS YOURS ★',
  };
  const subs = {
    victory: `${state.map.title} — objective complete in ${state.round} rounds.`,
    defeat: 'Your squad is scattered. The ford can still be retaken.',
    campaign: 'Three maps routed. The river road is safe again.',
  };
  panel(ctx, cx - 300, 210, 600, 300, 'rgba(22,25,40,0.97)');
  text(ctx, titles[state.phase], cx, 268, state.phase === 'campaign' ? 30 : 40, GOLD, 'center', '700');
  wrapCentered(ctx, subs[state.phase], cx, 312, 520, 17, INK);
  const heroes = living(state, 'player');
  const rows = [
    ['Heroes standing', `${heroes.length} / 5`],
    ['Damage dealt', state.stats.playerDamage],
    ['Damage taken', state.stats.enemyDamage],
    ['Critical hits', state.stats.crits],
    ['Misses (cover works!)', state.stats.misses],
    ['Healing done', state.stats.heals],
  ];
  rows.forEach(([label, value], i) => {
    const y = 348 + i * 24;
    text(ctx, label, cx - 210, y, 15, DIM);
    text(ctx, String(value), cx + 210, y, 15, INK, 'right', '700');
  });
  if (heroes.length) {
    text(ctx, `Standing: ${heroes.map((u) => u.name).join(' · ')}`, cx, 492, 14, '#aef2ea', 'center');
  }
}

function wrapCentered(ctx, str, cx, y, maxWidth, size, color) {
  ctx.font = `600 ${size}px Georgia, serif`;
  if (ctx.measureText(str).width <= maxWidth) {
    text(ctx, str, cx, y, size, color, 'center');
    return y + size + 6;
  }
  const words = str.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, cx, cy, size, color, 'center');
      line = word;
      cy += size + 6;
    } else line = trial;
  }
  if (line) text(ctx, line, cx, cy, size, color, 'center');
  return cy + size + 6;
}

export function drawScene(ctx, state, ui) {
  const grad = ctx.createLinearGradient(0, 0, 0, 720);
  grad.addColorStop(0, '#1b2033');
  grad.addColorStop(1, '#10131c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1280, 720);
  ctx.save();
  if (ui.shakeUntil && ui.time < ui.shakeUntil) {
    const s = (ui.shakeUntil - ui.time) / 300 * 5;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  drawTopBar(ctx, state, ui);
  drawBoard(ctx, state, ui);
  drawSidePanel(ctx, state, ui);
  drawLog(ctx, state);
  drawFx(ctx, ui);
  drawOverlay(ctx, state, ui);
  drawBanner(ctx, ui);
  ctx.restore();
}

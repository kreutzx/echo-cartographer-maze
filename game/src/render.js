// Canvas rendering: the maze board (walls, lantern light, fog, actors, particles)
// and the cartographer's minimap that fills in as corridors are explored.
import { THEMES } from './levels.js';

export function cellSizeFor(canvas, grid) {
  return Math.min(canvas.width / grid.cols, canvas.height / grid.rows);
}
function rounded(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
  ctx.fill();
}
export function isLit(state, x, y) {
  if (!state.settings.fog) return true;
  const dx = x - state.player.x, dy = y - state.player.y;
  const radius = state.echoUntil > state.now ? 7.5 : 3.4;
  return dx * dx + dy * dy <= radius * radius;
}
export function drawBoard(ctx, canvas, state) {
  const theme = THEMES[state.level.theme];
  const { grid } = state;
  const cs = cellSizeFor(canvas, grid);
  const ox = (canvas.width - cs * grid.cols) / 2, oy = (canvas.height - cs * grid.rows) / 2;
  state.view = { cs, ox, oy };
  ctx.fillStyle = theme.fog;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  drawFloors(ctx, state, theme, cs, ox, oy);
  drawHintPath(ctx, state, cs, ox, oy);
  drawItems(ctx, state, theme, cs, ox, oy);
  drawExitGate(ctx, state, theme, cs, ox, oy);
  drawWalls(ctx, state, theme, cs, ox, oy);
  drawWardens(ctx, state, cs, ox, oy);
  drawPlayer(ctx, state, theme, cs, ox, oy);
  drawFog(ctx, state, theme, cs, ox, oy);
  drawParticles(ctx, state, cs, ox, oy);
  drawEchoRing(ctx, state, theme, cs, ox, oy);
}
function cellCenter(state, x, y, cs, ox, oy) { return [ox + (x + 0.5) * cs, oy + (y + 0.5) * cs]; }

function drawFloors(ctx, state, theme, cs, ox, oy) {
  for (const cell of state.grid.cells) {
    const explored = state.explored.has(`${cell.x},${cell.y}`);
    ctx.fillStyle = (cell.x + cell.y) % 2 ? theme.floor : theme.floorAlt;
    ctx.globalAlpha = explored || isLit(state, cell.x, cell.y) ? 1 : 0.25;
    ctx.fillRect(ox + cell.x * cs, oy + cell.y * cs, cs + 1, cs + 1);
  }
  ctx.globalAlpha = 1;
}
function drawWalls(ctx, state, theme, cs, ox, oy) {
  const t = Math.max(3, cs * 0.22);
  for (const cell of state.grid.cells) {
    if (!state.explored.has(`${cell.x},${cell.y}`) && !isLit(state, cell.x, cell.y)) continue;
    const x = ox + cell.x * cs, y = oy + cell.y * cs;
    ctx.fillStyle = theme.wall;
    if (cell.walls.N) rounded(ctx, x - t / 2, y - t / 2, cs + t, t, t / 2);
    if (cell.walls.W) rounded(ctx, x - t / 2, y - t / 2, t, cs + t, t / 2);
    if (cell.y === state.grid.rows - 1 && cell.walls.S) rounded(ctx, x - t / 2, y + cs - t / 2, cs + t, t, t / 2);
    if (cell.x === state.grid.cols - 1 && cell.walls.E) rounded(ctx, x + cs - t / 2, y - t / 2, t, cs + t, t / 2);
    ctx.fillStyle = theme.wallTop;
    if (cell.walls.N) rounded(ctx, x - t / 2, y - t / 2, cs + t, t * 0.45, t / 3);
    if (cell.walls.W) rounded(ctx, x - t / 2, y - t / 2, t * 0.45, cs + t, t / 3);
  }
}
function glyph(ctx, text, x, y, size) {
  ctx.font = `${size}px "Segoe UI Emoji","Apple Color Emoji",sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}
function drawItems(ctx, state, theme, cs, ox, oy) {
  const bob = state.settings.reducedMotion ? 0 : Math.sin(state.now / 280) * cs * 0.05;
  for (const item of state.items) {
    if (item.taken) continue;
    if (!state.explored.has(`${item.x},${item.y}`) && !isLit(state, item.x, item.y)) continue;
    const [cx, cy] = cellCenter(state, item.x, item.y, cs, ox, oy);
    if (item.kind === 'gem') {
      ctx.save(); ctx.translate(cx, cy + bob); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#4cc9f0'; ctx.shadowColor = '#4cc9f0'; ctx.shadowBlur = 10;
      const s = cs * 0.3; ctx.fillRect(-s / 2, -s / 2, s, s); ctx.restore();
    } else if (item.kind === 'key') {
      ctx.save(); ctx.shadowColor = '#ffb703'; ctx.shadowBlur = 14;
      glyph(ctx, '🗝', cx, cy + bob, cs * 0.72); ctx.restore();
    } else if (item.kind === 'trap') {
      ctx.fillStyle = '#9d4edd';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + i * cs * 0.24 - cs * 0.1, cy + cs * 0.26);
        ctx.lineTo(cx + i * cs * 0.24, cy - cs * 0.26);
        ctx.lineTo(cx + i * cs * 0.24 + cs * 0.1, cy + cs * 0.26);
        ctx.fill();
      }
    } else {
      const icons = { shield: '🛡', boots: '🥾', heart: '♥', hourglass: '⌛', echo: '◎' };
      if (item.kind === 'heart') { ctx.fillStyle = '#ef476f'; glyph(ctx, '♥', cx, cy + bob, cs * 0.7); }
      else glyph(ctx, icons[item.kind] || '✦', cx, cy + bob, cs * 0.66);
    }
  }
}
function drawExitGate(ctx, state, theme, cs, ox, oy) {
  const [cx, cy] = cellCenter(state, state.exit.x, state.exit.y, cs, ox, oy);
  const locked = state.keysHeld < state.level.keys;
  ctx.save();
  ctx.shadowColor = theme.accent; ctx.shadowBlur = locked ? 6 : 22;
  ctx.strokeStyle = theme.accent; ctx.lineWidth = Math.max(3, cs * 0.12);
  ctx.beginPath();
  ctx.arc(cx, cy + cs * 0.28, cs * 0.36, Math.PI, 0);
  ctx.lineTo(cx + cs * 0.36, cy + cs * 0.42);
  ctx.moveTo(cx - cs * 0.36, cy + cs * 0.42);
  ctx.lineTo(cx - cs * 0.36, cy + cs * 0.28);
  ctx.stroke();
  ctx.fillStyle = locked ? '#8d99ae' : theme.accent;
  glyph(ctx, locked ? '🔒' : '★', cx, cy - cs * 0.02, cs * 0.55);
  ctx.restore();
  if (!state.settings.reducedMotion && !locked) {
    ctx.fillStyle = theme.accent;
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(state.now / 200);
    glyph(ctx, 'EXIT', cx, cy - cs * 0.62, Math.max(11, cs * 0.34));
    ctx.globalAlpha = 1;
  }
}
function drawWardens(ctx, state, cs, ox, oy) {
  for (const w of state.wardens) {
    if (!isLit(state, w.x, w.y) && !state.explored.has(`${w.x},${w.y}`)) continue;
    const [cx, cy] = cellCenter(state, w.px, w.py, cs, ox, oy);
    ctx.save();
    ctx.shadowColor = '#ef476f'; ctx.shadowBlur = state.frozenUntil > state.now ? 0 : 14;
    ctx.fillStyle = state.frozenUntil > state.now ? '#90e0ef' : '#c9184a';
    ctx.beginPath(); ctx.arc(cx, cy, cs * 0.34, Math.PI, 0);
    ctx.lineTo(cx + cs * 0.34, cy + cs * 0.36);
    for (let i = 0; i < 3; i++) ctx.lineTo(cx + cs * (0.22 - i * 0.22), cy + cs * 0.22);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff';
    const look = w.dir ? [w.dir.dx * cs * 0.08, w.dir.dy * cs * 0.08] : [0, 0];
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(cx + s * cs * 0.13 + look[0], cy - cs * 0.08 + look[1], cs * 0.07, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#1a1a2e';
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(cx + s * cs * 0.13 + look[0], cy - cs * 0.08 + look[1], cs * 0.035, 0, 7); ctx.fill(); }
    ctx.restore();
  }
}
function drawPlayer(ctx, state, theme, cs, ox, oy) {
  const [cx, cy] = cellCenter(state, state.player.px, state.player.py, cs, ox, oy);
  const light = ctx.createRadialGradient(cx, cy, cs * 0.2, cx, cy, cs * 3.6);
  light.addColorStop(0, 'rgba(255,209,102,0.34)');
  light.addColorStop(1, 'rgba(255,209,102,0)');
  ctx.fillStyle = light;
  ctx.fillRect(cx - cs * 3.6, cy - cs * 3.6, cs * 7.2, cs * 7.2);
  if (state.invulnerableUntil > state.now && Math.floor(state.now / 120) % 2) ctx.globalAlpha = 0.45;
  ctx.save();
  ctx.shadowColor = theme.glow; ctx.shadowBlur = 16;
  ctx.fillStyle = '#f1fa8c';
  ctx.beginPath(); ctx.arc(cx, cy - cs * 0.08, cs * 0.26, 0, 7); ctx.fill();
  ctx.fillStyle = '#4361ee';
  rounded(ctx, cx - cs * 0.24, cy + cs * 0.1, cs * 0.48, cs * 0.34, cs * 0.14);
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(cx, cy - cs * 0.38, cs * 0.3, Math.PI, 0); ctx.fill();
  ctx.fillRect(cx - cs * 0.38, cy - cs * 0.4, cs * 0.76, cs * 0.09);
  const f = state.player.facing || { dx: 1, dy: 0 };
  ctx.fillStyle = '#1a1a2e';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + s * cs * 0.1 + f.dx * cs * 0.07, cy - cs * 0.1 + f.dy * cs * 0.07, cs * 0.045, 0, 7);
    ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  if (state.shield) {
    ctx.strokeStyle = '#4cc9f0'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, cs * 0.52, 0, 7); ctx.stroke();
  }
}
function drawFog(ctx, state, theme, cs, ox, oy) {
  if (!state.settings.fog) return;
  for (const cell of state.grid.cells) {
    if (isLit(state, cell.x, cell.y)) continue;
    const explored = state.explored.has(`${cell.x},${cell.y}`);
    ctx.fillStyle = theme.fog;
    ctx.globalAlpha = explored ? 0.45 : 0.92;
    ctx.fillRect(ox + cell.x * cs - 1, oy + cell.y * cs - 1, cs + 2, cs + 2);
  }
  ctx.globalAlpha = 1;
}
function drawHintPath(ctx, state, cs, ox, oy) {
  if (!state.hintPath || state.hintUntil < state.now) return;
  ctx.fillStyle = '#ffd166';
  for (const step of state.hintPath) {
    const [cx, cy] = cellCenter(state, step.x, step.y, cs, ox, oy);
    ctx.globalAlpha = 0.75;
    ctx.beginPath(); ctx.arc(cx, cy, Math.max(3, cs * 0.13), 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function drawParticles(ctx, state, cs, ox, oy) {
  for (const p of state.particles) {
    const [cx, cy] = cellCenter(state, p.x, p.y, cs, ox, oy);
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(cx, cy, Math.max(2, cs * 0.09 * p.life), 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function drawEchoRing(ctx, state, theme, cs, ox, oy) {
  if (!state.echoRing || state.settings.reducedMotion) return;
  const age = (state.now - state.echoRing.started) / 700;
  if (age > 1) return;
  const [cx, cy] = cellCenter(state, state.player.px, state.player.py, cs, ox, oy);
  ctx.strokeStyle = theme.glow; ctx.lineWidth = 3; ctx.globalAlpha = 1 - age;
  ctx.beginPath(); ctx.arc(cx, cy, age * cs * 7.5, 0, 7); ctx.stroke();
  ctx.globalAlpha = 1;
}

// The minimap: unexplored cells stay dark, explored corridors fill in, actors are dots.
export function drawMinimap(ctx, canvas, state) {
  const theme = THEMES[state.level.theme];
  const { grid } = state;
  const cs = Math.min(canvas.width / grid.cols, canvas.height / grid.rows);
  const ox = (canvas.width - cs * grid.cols) / 2, oy = (canvas.height - cs * grid.rows) / 2;
  ctx.fillStyle = '#070d1f';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (const cell of grid.cells) {
    const explored = state.explored.has(`${cell.x},${cell.y}`) || isLit(state, cell.x, cell.y);
    if (!explored) continue;
    ctx.fillStyle = theme.floorAlt;
    ctx.fillRect(ox + cell.x * cs, oy + cell.y * cs, cs, cs);
    ctx.strokeStyle = theme.wallTop; ctx.lineWidth = Math.max(1, cs * 0.16);
    ctx.beginPath();
    const x = ox + cell.x * cs, y = oy + cell.y * cs;
    if (cell.walls.N) { ctx.moveTo(x, y); ctx.lineTo(x + cs, y); }
    if (cell.walls.W) { ctx.moveTo(x, y); ctx.lineTo(x, y + cs); }
    if (cell.walls.S) { ctx.moveTo(x, y + cs); ctx.lineTo(x + cs, y + cs); }
    if (cell.walls.E) { ctx.moveTo(x + cs, y); ctx.lineTo(x + cs, y + cs); }
    ctx.stroke();
  }
  const dot = (x, y, color, r = 0.34) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(ox + (x + 0.5) * cs, oy + (y + 0.5) * cs, Math.max(2.2, cs * r), 0, 7); ctx.fill();
  };
  for (const item of state.items) {
    if (item.taken || !state.explored.has(`${item.x},${item.y}`)) continue;
    if (item.kind === 'key') dot(item.x, item.y, '#ffb703', 0.4);
    else if (item.kind === 'gem') dot(item.x, item.y, '#4cc9f0', 0.26);
    else if (item.kind === 'trap') dot(item.x, item.y, '#9d4edd', 0.26);
  }
  dot(state.exit.x, state.exit.y, '#ffd166', 0.48);
  for (const w of state.wardens) if (isLit(state, w.x, w.y)) dot(w.x, w.y, '#ef476f', 0.38);
  dot(state.player.x, state.player.y, '#ffffff', 0.44);
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(ox + (state.player.x + 0.5) * cs, oy + (state.player.y + 0.5) * cs, Math.max(4, cs * 0.62), 0, 7); ctx.stroke();
}

// Canvas rendering: the maze board (blueprint fog that fills with light as you chart,
// lantern, exit beacon, portals, portcullises, compass needle, trail, popups) and the
// cartographer's minimap that fills in as corridors are explored.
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
  const shake = state.shakeUntil > state.now && !state.settings.reducedMotion
    ? (Math.random() - 0.5) * 7 : 0;
  ctx.save(); ctx.translate(shake, shake * 0.6);
  const bg = ctx.createRadialGradient(canvas.width / 2, canvas.height / 2, 60, canvas.width / 2, canvas.height / 2, canvas.width * 0.72);
  bg.addColorStop(0, theme.floorAlt); bg.addColorStop(1, theme.fog);
  ctx.fillStyle = bg;
  ctx.fillRect(-10, -10, canvas.width + 20, canvas.height + 20);
  drawChartGrid(ctx, state, theme, cs, ox, oy);
  drawFloors(ctx, state, theme, cs, ox, oy);
  drawTrail(ctx, state, theme, cs, ox, oy);
  drawHintPath(ctx, state, cs, ox, oy);
  drawItems(ctx, state, theme, cs, ox, oy);
  drawWalls(ctx, state, theme, cs, ox, oy);
  drawPortalsAndGates(ctx, state, theme, cs, ox, oy);
  drawWardens(ctx, state, cs, ox, oy);
  drawPlayer(ctx, state, theme, cs, ox, oy);
  drawFog(ctx, state, theme, cs, ox, oy);
  drawExitGate(ctx, state, theme, cs, ox, oy);
  drawKeyBeacons(ctx, state, cs, ox, oy);
  drawCompass(ctx, state, cs, ox, oy);
  drawAmbientMotes(ctx, state, theme, canvas);
  drawParticles(ctx, state, cs, ox, oy);
  drawPopups(ctx, state, cs, ox, oy);
  drawEchoRing(ctx, state, theme, cs, ox, oy);
  ctx.restore();
  const vig = ctx.createRadialGradient(canvas.width / 2, canvas.height / 2, canvas.height * 0.42, canvas.width / 2, canvas.height / 2, canvas.width * 0.68);
  vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(0,0,0,0.34)');
  ctx.fillStyle = vig; ctx.fillRect(0, 0, canvas.width, canvas.height);
}
function cellCenter(state, x, y, cs, ox, oy) { return [ox + (x + 0.5) * cs, oy + (y + 0.5) * cs]; }

function drawFloors(ctx, state, theme, cs, ox, oy) {
  for (const cell of state.grid.cells) {
    const explored = state.explored.has(`${cell.x},${cell.y}`);
    ctx.fillStyle = (cell.x + cell.y) % 2 ? theme.floor : theme.floorAlt;
    ctx.globalAlpha = isLit(state, cell.x, cell.y) ? 1 : explored ? 0.82 : 0.34;
    ctx.fillRect(ox + cell.x * cs, oy + cell.y * cs, cs + 1, cs + 1);
  }
  ctx.globalAlpha = 1;
}
function drawWalls(ctx, state, theme, cs, ox, oy) {
  const t = Math.max(2.5, cs * 0.17);
  for (const cell of state.grid.cells) {
    const lit = isLit(state, cell.x, cell.y);
    const explored = state.explored.has(`${cell.x},${cell.y}`);
    ctx.globalAlpha = lit ? 1 : explored ? 0.88 : 0.17;
    ctx.shadowColor = theme.glow; ctx.shadowBlur = lit ? 4 : 0;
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
  ctx.globalAlpha = 1; ctx.shadowBlur = 0;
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
  const pulse = state.settings.reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(state.now / 260);
  const beam = ctx.createLinearGradient(cx, cy - cs * 3.4, cx, cy + cs * 0.5);
  beam.addColorStop(0, 'rgba(255,209,102,0)');
  beam.addColorStop(1, locked ? 'rgba(255,209,102,0.20)' : 'rgba(255,209,102,0.42)');
  ctx.fillStyle = beam;
  ctx.fillRect(cx - cs * 0.3, cy - cs * 3.4, cs * 0.6, cs * 3.9);
  ctx.strokeStyle = theme.accent; ctx.lineWidth = 2.5;
  ctx.globalAlpha = 0.35 + 0.45 * pulse;
  ctx.beginPath(); ctx.arc(cx, cy, cs * (0.52 + 0.14 * pulse), 0, 7); ctx.stroke();
  ctx.globalAlpha = 1;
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
  ctx.fillStyle = locked ? '#ffd166' : theme.accent;
  ctx.font = `800 ${Math.max(12, cs * 0.4)}px "Segoe UI",system-ui,sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.shadowColor = '#000'; ctx.shadowBlur = 6;
  ctx.fillText(locked ? `EXIT 🔒${state.level.keys - state.keysHeld}` : 'EXIT ★', cx, cy - cs * 0.78);
  ctx.shadowBlur = 0;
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
  ctx.beginPath(); ctx.arc(cx, cy - cs * 0.1, cs * 0.3, 0, 7); ctx.fill();
  ctx.fillStyle = '#4361ee';
  rounded(ctx, cx - cs * 0.28, cy + cs * 0.12, cs * 0.56, cs * 0.38, cs * 0.16);
  ctx.fillStyle = '#ef476f';
  rounded(ctx, cx - cs * 0.3, cy + cs * 0.08, cs * 0.6, cs * 0.13, cs * 0.06);
  const swing = state.settings.reducedMotion ? 0 : Math.sin(state.now / 240) * cs * 0.07;
  ctx.save(); ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 18;
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(cx + cs * 0.42, cy + cs * 0.18 + swing, cs * 0.13, 0, 7); ctx.fill();
  ctx.restore();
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
    ctx.globalAlpha = explored ? 0.16 : 0.5;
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

function drawChartGrid(ctx, state, theme, cs, ox, oy) {
  ctx.strokeStyle = theme.glow; ctx.globalAlpha = 0.07; ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= state.grid.cols; x++) { ctx.moveTo(ox + x * cs, oy); ctx.lineTo(ox + x * cs, oy + state.grid.rows * cs); }
  for (let y = 0; y <= state.grid.rows; y++) { ctx.moveTo(ox, oy + y * cs); ctx.lineTo(ox + state.grid.cols * cs, oy + y * cs); }
  ctx.stroke(); ctx.globalAlpha = 1;
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 70; i++) {
    const sx = ((i * 137.5) % 1) * state.grid.cols, sy = ((i * 89.3) % 1) * state.grid.rows;
    ctx.globalAlpha = 0.1 + 0.12 * ((i * 7) % 5) / 4;
    ctx.fillRect(ox + sx * cs, oy + sy * cs, 2, 2);
  }
  ctx.globalAlpha = 1;
}
function drawTrail(ctx, state, theme, cs, ox, oy) {
  if (!state.trail) return;
  state.trail.forEach((step, i) => {
    const [cx, cy] = cellCenter(state, step.x, step.y, cs, ox, oy);
    ctx.globalAlpha = 0.12 + 0.5 * (i / Math.max(1, state.trail.length));
    ctx.fillStyle = theme.accent;
    ctx.beginPath(); ctx.arc(cx, cy, Math.max(2, cs * 0.1), 0, 7); ctx.fill();
  });
  ctx.globalAlpha = 1;
}
function drawPortalsAndGates(ctx, state, theme, cs, ox, oy) {
  const spin = state.settings.reducedMotion ? 0 : state.now / 420;
  (state.portals || []).forEach((portal, i) => {
    if (!state.explored.has(`${portal.x},${portal.y}`) && !isLit(state, portal.x, portal.y)) return;
    const [cx, cy] = cellCenter(state, portal.x, portal.y, cs, ox, oy);
    const color = i === 0 ? '#4cc9f0' : '#c77dff';
    ctx.save(); ctx.shadowColor = color; ctx.shadowBlur = 16;
    for (let ring = 0; ring < 2; ring++) {
      ctx.strokeStyle = color; ctx.lineWidth = Math.max(2.5, cs * 0.09);
      ctx.beginPath();
      ctx.arc(cx, cy, cs * (0.4 - ring * 0.13), spin * (ring ? -1 : 1) + i, spin * (ring ? -1 : 1) + i + 4.4);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff'; glyph(ctx, '◉', cx, cy, cs * 0.34);
    ctx.restore();
  });
  for (const gate of state.gates || []) {
    if (!state.explored.has(`${gate.x},${gate.y}`) && !isLit(state, gate.x, gate.y)) continue;
    const [cx, cy] = cellCenter(state, gate.x, gate.y, cs, ox, oy);
    ctx.fillStyle = state.gatesOpen ? 'rgba(6,214,160,0.25)' : 'rgba(239,71,111,0.3)';
    ctx.fillRect(cx - cs * 0.44, cy - cs * 0.44, cs * 0.88, cs * 0.88);
    ctx.strokeStyle = state.gatesOpen ? '#06d6a0' : '#ef476f'; ctx.lineWidth = Math.max(2, cs * 0.07);
    const lift = state.gatesOpen ? cs * 0.3 : 0;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(cx + i * cs * 0.17, cy - cs * 0.42);
      ctx.lineTo(cx + i * cs * 0.17, cy + cs * 0.42 - lift); ctx.stroke();
    }
    glyph(ctx, state.gatesOpen ? '⇧' : '⛓', cx, cy - cs * 0.52, Math.max(11, cs * 0.34));
  }
  if (state.lever && (state.explored.has(`${state.lever.x},${state.lever.y}`) || isLit(state, state.lever.x, state.lever.y))) {
    const [cx, cy] = cellCenter(state, state.lever.x, state.lever.y, cs, ox, oy);
    ctx.save(); ctx.shadowColor = '#ffb703'; ctx.shadowBlur = 12;
    ctx.fillStyle = '#8d6e63'; ctx.fillRect(cx - cs * 0.3, cy + cs * 0.22, cs * 0.6, cs * 0.18);
    ctx.strokeStyle = '#ffb703'; ctx.lineWidth = Math.max(3, cs * 0.1);
    const tilt = state.gatesOpen ? 0.7 : -0.7;
    ctx.beginPath(); ctx.moveTo(cx, cy + cs * 0.24);
    ctx.lineTo(cx + Math.sin(tilt) * cs * 0.42, cy + cs * 0.24 - Math.cos(tilt) * cs * 0.42); ctx.stroke();
    ctx.fillStyle = '#ef476f';
    ctx.beginPath(); ctx.arc(cx + Math.sin(tilt) * cs * 0.42, cy + cs * 0.24 - Math.cos(tilt) * cs * 0.42, cs * 0.13, 0, 7); ctx.fill();
    ctx.restore();
  }
}
function drawKeyBeacons(ctx, state, cs, ox, oy) {
  for (const item of state.items) {
    if (item.taken || item.kind !== 'key') continue;
    if (!state.explored.has(`${item.x},${item.y}`)) continue;
    const [cx, cy] = cellCenter(state, item.x, item.y, cs, ox, oy);
    const beam = ctx.createLinearGradient(cx, cy - cs * 2.2, cx, cy);
    beam.addColorStop(0, 'rgba(255,183,3,0)'); beam.addColorStop(1, 'rgba(255,183,3,0.4)');
    ctx.fillStyle = beam; ctx.fillRect(cx - cs * 0.14, cy - cs * 2.2, cs * 0.28, cs * 2.2);
    glyph(ctx, '🗝', cx, cy, cs * 0.66);
  }
}
function drawCompass(ctx, state, cs, ox, oy) {
  if (!state.compass) return;
  const [cx, cy] = cellCenter(state, state.player.px, state.player.py, cs, ox, oy);
  const a = state.compass.angle;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(a);
  ctx.fillStyle = '#ffd166'; ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(cs * 0.78, 0); ctx.lineTo(cs * 0.52, -cs * 0.14); ctx.lineTo(cs * 0.52, cs * 0.14);
  ctx.closePath(); ctx.fill(); ctx.restore();
}
function drawAmbientMotes(ctx, state, theme, canvas) {
  if (state.settings.reducedMotion) return;
  ctx.fillStyle = theme.glow;
  for (let i = 0; i < 34; i++) {
    const x = ((i * 173 + state.now / (26 + i)) % canvas.width);
    const y = (i * 97 + Math.sin(state.now / 900 + i) * 16 + canvas.height) % canvas.height;
    ctx.globalAlpha = 0.1 + 0.14 * ((i * 3) % 4) / 3;
    ctx.beginPath(); ctx.arc(x, y, 1.8, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function drawPopups(ctx, state, cs, ox, oy) {
  for (const pop of state.popups || []) {
    const age = (state.now - pop.born) / 1300;
    if (age > 1) continue;
    const [cx, cy] = cellCenter(state, pop.x, pop.y, cs, ox, oy);
    ctx.globalAlpha = 1 - age;
    ctx.fillStyle = pop.color;
    ctx.font = `800 ${Math.max(13, cs * 0.42)}px "Segoe UI",system-ui,sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = '#000'; ctx.shadowBlur = 6;
    ctx.fillText(pop.text, cx, cy - cs * (0.55 + age * 0.8));
    ctx.shadowBlur = 0;
  }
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
    ctx.globalAlpha = explored ? 1 : 0.14;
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
  ctx.globalAlpha = 1;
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
  for (const portal of state.portals || []) if (state.explored.has(`${portal.x},${portal.y}`)) dot(portal.x, portal.y, '#c77dff', 0.42);
  for (const gate of state.gates || []) if (state.explored.has(`${gate.x},${gate.y}`)) dot(gate.x, gate.y, state.gatesOpen ? '#06d6a0' : '#ef476f', 0.36);
  if (state.lever && state.explored.has(`${state.lever.x},${state.lever.y}`)) dot(state.lever.x, state.lever.y, '#ffb703', 0.34);
  dot(state.exit.x, state.exit.y, '#ffd166', 0.52);
  for (const w of state.wardens) if (isLit(state, w.x, w.y)) dot(w.x, w.y, '#ef476f', 0.38);
  dot(state.player.x, state.player.y, '#ffffff', 0.44);
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(ox + (state.player.x + 0.5) * cs, oy + (state.player.y + 0.5) * cs, Math.max(4, cs * 0.62), 0, 7); ctx.stroke();
}

// Echo Cartographer — game state, level setup, input, warden AI, HUD and screens.
// Modes: Campaign (30 levels), Endless Descent, Time Attack, Daily Seed.
import { makeRng, dailySeed } from './rng.js';
import { DIRS, dirByName, emptyGrid, generatorById, braid, bfs, pathTo, deadEnds } from './generators.js';
import { CAMPAIGN, MODES, THEMES, endlessLevel, timeAttackLevel, dailyLevel } from './levels.js';
import { drawBoard, drawMinimap } from './render.js';
import { ensureAudio, setMuted, setVolumes, sfx, startPad, stopPad } from './audio.js';
import { loadSave, persist, recordWin, recordRun, bestLine, statsLine, totalStars } from './storage.js';

const $ = (id) => document.getElementById(id);
const board = $('board'), minimap = $('minimap');
const bctx = board.getContext('2d'), mctx = minimap.getContext('2d');
const save = loadSave();
const DIFFICULTY = { easy: { hearts: 5, wardenMs: 620, score: 0.8 }, normal: { hearts: 3, wardenMs: 470, score: 1 }, hard: { hearts: 2, wardenMs: 360, score: 1.5 } };

let state = null;
let raf = null, lastFrame = 0;
const held = new Set();

function newRun(level, mode) {
  const rng = makeRng(level.seed);
  const grid = emptyGrid(level.cols, level.rows);
  generatorById(level.generator).make(grid, rng);
  braid(grid, rng, level.braid);
  const start = { x: 0, y: level.rows - 1 };
  const fromStart = bfs(grid, start);
  let exit = start, best = -1;
  for (const cell of grid.cells) {
    const d = fromStart.dist.get(`${cell.x},${cell.y}`) || 0;
    if (d > best) { best = d; exit = { x: cell.x, y: cell.y }; }
  }
  const occupied = new Set([`${start.x},${start.y}`, `${exit.x},${exit.y}`]);
  const farCells = grid.cells
    .filter((c) => (fromStart.dist.get(`${c.x},${c.y}`) || 0) > 6)
    .sort((a, b) => (fromStart.dist.get(`${b.x},${b.y}`) || 0) - (fromStart.dist.get(`${a.x},${a.y}`) || 0));
  const ends = rng.shuffle(deadEnds(grid).filter((c) => !occupied.has(`${c.x},${c.y}`) && (fromStart.dist.get(`${c.x},${c.y}`) || 0) > 5));
  const items = [];
  const place = (kind, cell) => { if (cell) { items.push({ kind, x: cell.x, y: cell.y, taken: false }); occupied.add(`${cell.x},${cell.y}`); } };
  for (let i = 0; i < level.keys; i++) place('key', ends[i] || farCells[i * 7]);
  const free = rng.shuffle(grid.cells.filter((c) => !occupied.has(`${c.x},${c.y}`) && (fromStart.dist.get(`${c.x},${c.y}`) || 0) > 3));
  let cursor = 0;
  const takeFree = () => { while (cursor < free.length && occupied.has(`${free[cursor].x},${free[cursor].y}`)) cursor++; return free[cursor++]; };
  for (let i = 0; i < level.gems; i++) place('gem', takeFree());
  for (let i = 0; i < level.traps; i++) place('trap', takeFree());
  place('shield', takeFree()); place('boots', takeFree()); place('heart', takeFree()); place('echo', takeFree());
  if (mode === 'timeattack') { place('hourglass', takeFree()); place('hourglass', takeFree()); place('hourglass', takeFree()); }
  const wardens = [];
  for (let i = 0; i < level.wardens; i++) {
    const cell = farCells[Math.floor((i + 1) * farCells.length / (level.wardens + 1))] || farCells[0];
    if (cell) wardens.push({ x: cell.x, y: cell.y, px: cell.x, py: cell.y, dir: null, home: { x: cell.x, y: cell.y } });
  }
  const diff = DIFFICULTY[save.settings.difficulty] || DIFFICULTY.normal;
  state = {
    level: { ...level, mode }, mode, grid, exit, items, wardens, rng,
    player: { x: start.x, y: start.y, px: start.x, py: start.y, facing: { dx: 1, dy: 0 } },
    explored: new Set(), particles: [], path: [], hintPath: null, hintUntil: 0,
    keysHeld: 0, gems: 0, score: 0, steps: 0, hearts: diff.hearts, hits: 0,
    shield: false, bootsUntil: 0, frozenUntil: 0, echoCharges: 3, echoUntil: 0, echoRing: null,
    invulnerableUntil: 0, startedAt: performance.now(), elapsed: 0, pausedMs: 0, pauseStarted: 0,
    timeLeft: mode === 'timeattack' ? 75 : null, lastTickSecond: -1,
    moveCooldownUntil: 0, wardenNextAt: 0, over: false, won: false, now: performance.now(),
    settings: save.settings, view: null, optimal: best,
  };
  exploreAround(start.x, start.y, 3);
  hideOverlay();
  banner(mode === 'campaign' ? `Level ${level.index + 1} · ${level.name}` : level.name);
  announce(`${level.name}. Find ${level.keys} key${level.keys > 1 ? 's' : ''}, then reach the golden gate.`);
  ensureAudio(); startPad(level.theme);
  updateHud(); updateSidePanels();
  board.focus({ preventScroll: true });
  startLoop();
}
function exploreAround(x, y, radius) {
  for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
    const cell = state.grid.at(x + dx, y + dy);
    if (cell && dx * dx + dy * dy <= radius * radius + 2) state.explored.add(`${cell.x},${cell.y}`);
  }
}
function banner(text, ms = 2400) {
  const el = $('banner');
  el.textContent = text; el.hidden = false;
  clearTimeout(banner.timer);
  banner.timer = setTimeout(() => { el.hidden = true; }, ms);
}
function announce(text) { $('sr-status').textContent = text; }
function burst(x, y, color, count = 14) {
  if (state.settings.reducedMotion) return;
  for (let i = 0; i < count; i++)
    state.particles.push({ x: x + (Math.random() - 0.5) * 0.7, y: y + (Math.random() - 0.5) * 0.7, life: 1, color });
}
function fmtTime(seconds) {
  const m = Math.floor(seconds / 60), s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
function updateHud() {
  if (!state) return;
  const { level } = state;
  $('hud-level').textContent = state.mode === 'campaign'
    ? `Level ${level.index + 1}/30 · ${THEMES[level.theme].name}` : `${level.name} · ${THEMES[level.theme].name}`;
  const shown = state.mode === 'timeattack' ? Math.max(0, state.timeLeft) : state.elapsed;
  const timeEl = $('hud-time');
  timeEl.textContent = `⏱ ${fmtTime(shown)}`;
  timeEl.classList.toggle('warn', state.mode === 'timeattack' && state.timeLeft < 15);
  $('hud-score').textContent = `Score ${state.score.toLocaleString()}`;
  $('hud-gems').textContent = `◆ ${state.gems}/${level.gems}`;
  $('hud-keys').textContent = `🗝 ${state.keysHeld}/${level.keys}`;
  $('hud-hearts').textContent = '♥'.repeat(Math.max(0, state.hearts)) || '—';
  $('hud-steps').textContent = `Steps ${state.steps}`;
  const pct = Math.round(100 * state.explored.size / state.grid.cells.length);
  $('map-pct').textContent = `${pct}% charted`;
  $('objective').textContent = state.keysHeld < level.keys
    ? `Find ${level.keys - state.keysHeld} more brass key${level.keys - state.keysHeld > 1 ? 's' : ''} — dead ends hide them. Then reach the golden gate.`
    : 'The gate is unlocked. Reach the golden EXIT!';
  $('pow-shield').innerHTML = `🛡 Shield — <b>${state.shield ? 'up' : 'none'}</b>`;
  $('pow-boots').innerHTML = `🥾 Swift boots — <b>${state.bootsUntil > state.now ? 'swift!' : 'off'}</b>`;
  $('pow-freeze').innerHTML = `❄ Time freeze (F) — <b>${state.frozenUntil > state.now ? 'wardens frozen' : 'ready'}</b>`;
  $('pow-echo').innerHTML = `◎ Echo charges — <b>${state.echoCharges}</b>`;
}
function updateSidePanels() {
  $('best-line').textContent = bestLine();
  $('stats-line').textContent = statsLine();
  $('map-panel').style.display = save.settings.minimap ? '' : 'none';
}

// ---------- movement & rules ----------
function tryMove(dirName) {
  if (!state || state.over || overlayOpen()) return false;
  const dir = dirByName(dirName);
  const cell = state.grid.at(state.player.x, state.player.y);
  state.player.facing = { dx: dir.dx, dy: dir.dy };
  if (cell.walls[dir.wall]) { sfx.bump(); return false; }
  const next = state.grid.at(state.player.x + dir.dx, state.player.y + dir.dy);
  if (!next) return false;
  if (next.x === state.exit.x && next.y === state.exit.y && state.keysHeld < state.level.keys) {
    banner(`🔒 Locked — ${state.level.keys - state.keysHeld} key(s) still missing`);
    sfx.bump();
    return false;
  }
  state.player.x = next.x; state.player.y = next.y;
  state.steps++; state.score += 2;
  exploreAround(next.x, next.y, 3);
  sfx.step();
  collectAt(next.x, next.y);
  checkWardenTouch();
  if (next.x === state.exit.x && next.y === state.exit.y) finishRun(true);
  updateHud();
  return true;
}
function collectAt(x, y) {
  for (const item of state.items) {
    if (item.taken || item.x !== x || item.y !== y) continue;
    if (item.kind === 'trap') {
      item.taken = true; sfx.trap(); burst(x, y, '#9d4edd');
      hurt('Spike trap!');
      continue;
    }
    item.taken = true;
    if (item.kind === 'gem') { state.gems++; state.score += 100; if (state.mode === 'timeattack') state.timeLeft += 2; sfx.gem(); burst(x, y, '#4cc9f0'); }
    else if (item.kind === 'key') {
      state.keysHeld++; state.score += 250; sfx.key(); burst(x, y, '#ffb703', 20);
      banner(state.keysHeld >= state.level.keys ? '🗝 Gate unlocked — run for the EXIT!' : `🗝 Key ${state.keysHeld}/${state.level.keys}`);
      if (state.keysHeld >= state.level.keys) sfx.door();
    }
    else if (item.kind === 'shield') { state.shield = true; sfx.power(); banner('🛡 Shield up — one hit absorbed'); }
    else if (item.kind === 'boots') { state.bootsUntil = state.now + 12000; sfx.power(); banner('🥾 Swift boots — 12 seconds of speed'); }
    else if (item.kind === 'heart') { state.hearts = Math.min(5, state.hearts + 1); sfx.power(); banner('♥ +1 heart'); }
    else if (item.kind === 'echo') { state.echoCharges += 2; sfx.power(); banner('◎ +2 echo charges'); }
    else if (item.kind === 'hourglass') { state.timeLeft += 12; sfx.power(); banner('⌛ +12 seconds'); }
  }
}
function hurt(why) {
  if (state.invulnerableUntil > state.now || state.over) return;
  if (state.shield) {
    state.shield = false; state.invulnerableUntil = state.now + 1500;
    banner('🛡 Shield absorbed the hit'); sfx.power(); updateHud(); return;
  }
  state.hearts--; state.hits++;
  state.invulnerableUntil = state.now + 1800;
  state.score = Math.max(0, state.score - 150);
  sfx.hurt(); burst(state.player.x, state.player.y, '#ef476f', 18);
  banner(`${why} ${state.hearts > 0 ? `${state.hearts} heart(s) left` : ''}`);
  announce(`${why} ${state.hearts} hearts left.`);
  if (state.hearts <= 0) finishRun(false, 'The wardens caught the cartographer.');
  updateHud();
}
function checkWardenTouch() {
  for (const w of state.wardens)
    if (w.x === state.player.x && w.y === state.player.y) hurt('A warden caught you!');
}
function moveWardens() {
  if (state.frozenUntil > state.now) return;
  const toPlayer = bfs(state.grid, state.player);
  for (const w of state.wardens) {
    const cell = state.grid.at(w.x, w.y);
    const options = DIRS.filter((d) => !cell.walls[d.wall])
      .map((d) => ({ dir: d, cell: state.grid.at(w.x + d.dx, w.y + d.dy) })).filter((o) => o.cell);
    if (!options.length) continue;
    const distHere = toPlayer.dist.get(`${w.x},${w.y}`) ?? 99;
    let choice;
    if (distHere <= 7) {
      options.sort((a, b) => (toPlayer.dist.get(`${a.cell.x},${a.cell.y}`) ?? 99) - (toPlayer.dist.get(`${b.cell.x},${b.cell.y}`) ?? 99));
      choice = options[0];
    } else {
      const forward = options.filter((o) => !w.dir || o.dir.name !== DIRS.find((d) => d.wall === w.dir.opposite)?.name);
      choice = state.rng.pick(forward.length ? forward : options);
    }
    w.x = choice.cell.x; w.y = choice.cell.y; w.dir = choice.dir;
  }
  checkWardenTouch();
}
function echoPulse() {
  if (!state || state.over || overlayOpen()) return;
  if (state.echoCharges <= 0) { banner('◎ No echo charges — find an echo orb'); return; }
  state.echoCharges--;
  state.echoUntil = state.now + 4000;
  state.echoRing = { started: state.now };
  exploreAround(state.player.x, state.player.y, 7);
  state.score = Math.max(0, state.score - 25);
  sfx.echo(); updateHud();
}
function showHint() {
  if (!state || state.over || overlayOpen()) return;
  const target = state.keysHeld < state.level.keys
    ? state.items.find((i) => i.kind === 'key' && !i.taken) : state.exit;
  if (!target) return;
  const blocked = state.keysHeld < state.level.keys ? new Set([`${state.exit.x},${state.exit.y}`]) : new Set();
  const result = bfs(state.grid, state.player, blocked);
  state.hintPath = pathTo(result, target);
  state.hintUntil = state.now + 3000;
  state.score = Math.max(0, state.score - 50);
  banner(state.keysHeld < state.level.keys ? 'Hint: route to the nearest key (−50)' : 'Hint: route to the gate (−50)');
  updateHud();
}
function freezeWardens() {
  if (!state || state.over || overlayOpen()) return;
  state.frozenUntil = state.now + 5000;
  state.score = Math.max(0, state.score - 40);
  sfx.freeze(); banner('❄ Wardens frozen for 5 seconds (−40)');
  updateHud();
}
function finishRun(won, reason = '') {
  if (state.over) return;
  state.over = true; state.won = won;
  const seconds = state.elapsed;
  let stars = 0, timeBonus = 0, gemBonus = 0, heartBonus = 0, chartBonus = 0;
  if (won) {
    timeBonus = Math.max(0, Math.round((state.level.parSeconds - seconds) * 8));
    gemBonus = state.gems * 25;
    heartBonus = state.hearts * 150;
    chartBonus = Math.round(300 * state.explored.size / state.grid.cells.length);
    const diff = DIFFICULTY[save.settings.difficulty] || DIFFICULTY.normal;
    state.score = Math.round((state.score + 500 + timeBonus + gemBonus + heartBonus + chartBonus) * diff.score);
    stars = 1 + (seconds <= state.level.parSeconds ? 1 : 0) + (state.gems >= Math.ceil(state.level.gems * 0.6) && state.hits === 0 ? 1 : 0);
    sfx.win(); burst(state.exit.x, state.exit.y, '#ffd166', 40);
  } else sfx.lose();
  const result = { won, score: state.score, seconds, stars, gems: state.gems, steps: state.steps };
  recordRun(result);
  if (won) recordWin(state.level, result);
  updateHud(); updateSidePanels();
  setTimeout(() => showEndScreen(result, { timeBonus, gemBonus, heartBonus, chartBonus, reason }), won ? 650 : 350);
}

// ---------- main loop ----------
function startLoop() {
  if (raf) return;
  lastFrame = performance.now();
  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(100, now - lastFrame);
    lastFrame = now;
    if (!state) return;
    state.now = now;
    if (!state.over && !overlayOpen()) {
      state.elapsed = (now - state.startedAt - state.pausedMs) / 1000;
      if (state.mode === 'timeattack') {
        state.timeLeft -= dt / 1000;
        const whole = Math.ceil(state.timeLeft);
        if (whole <= 10 && whole !== state.lastTickSecond && whole > 0) { state.lastTickSecond = whole; sfx.tick(); }
        if (state.timeLeft <= 0) { state.timeLeft = 0; finishRun(false, 'Time ran out in the corridors.'); }
      }
      const speed = state.bootsUntil > now ? 95 : 150;
      if (now >= state.moveCooldownUntil) {
        let moved = false;
        for (const name of held) { if (tryMove(name)) { moved = true; break; } }
        if (!moved && state.path.length) {
          const nextStep = state.path[0];
          const dx = nextStep.x - state.player.x, dy = nextStep.y - state.player.y;
          const dir = DIRS.find((d) => d.dx === dx && d.dy === dy);
          if (dir && tryMove(dir.name)) state.path.shift(); else state.path = [];
        }
        if (moved || state.path.length) state.moveCooldownUntil = now + speed;
      }
      const diff = DIFFICULTY[save.settings.difficulty] || DIFFICULTY.normal;
      if (now >= state.wardenNextAt) { moveWardens(); state.wardenNextAt = now + diff.wardenMs; }
      if (Math.floor(now / 100) !== Math.floor((now - dt) / 100)) updateHud();
    }
    const ease = state.settings.reducedMotion ? 1 : Math.min(1, dt / 90);
    state.player.px += (state.player.x - state.player.px) * ease;
    state.player.py += (state.player.y - state.player.py) * ease;
    for (const w of state.wardens) { w.px += (w.x - w.px) * Math.min(1, dt / 220); w.py += (w.y - w.py) * Math.min(1, dt / 220); }
    for (const p of state.particles) p.life -= dt / 650;
    state.particles = state.particles.filter((p) => p.life > 0);
    drawBoard(bctx, board, state);
    if (save.settings.minimap) drawMinimap(mctx, minimap, state);
  };
  raf = requestAnimationFrame(frame);
}

// ---------- screens ----------
function overlayOpen() { return !$('overlay').hidden; }
function showOverlay(title, html) {
  $('overlay-title').textContent = title;
  $('overlay-body').innerHTML = html;
  $('overlay').hidden = false;
  if (state && !state.over) state.pauseStarted = performance.now();
  const first = $('overlay-body').querySelector('button');
  if (first) first.focus();
}
function hideOverlay() {
  if (overlayOpen() && state && state.pauseStarted) {
    state.pausedMs += performance.now() - state.pauseStarted;
    state.pauseStarted = 0;
  }
  $('overlay').hidden = true;
}
function showTitle() {
  stopPad();
  const modeCards = MODES.map((m) =>
    `<button type="button" class="mode-card" data-mode="${m.id}"><b>${m.name}</b><span>${m.blurb}</span></button>`).join('');
  showOverlay('Echo Cartographer', `
    <p><b>30 levels · 4 modes · 4 maze generators</b> (Backtracker, Kruskal, Prim, Wilson) across
    5 realms. You are the cartographer: your lantern lights a few corridors, your
    <b>echo pulse</b> reveals more, and the <b>map fills in as you walk</b>. Find the brass keys,
    dodge the wardens and spike traps, gather gems — then reach the golden gate. Every run is
    timed, stepped and scored, and earns up to ★★★.</p>
    <div class="mode-grid">${modeCards}</div>
    <p>★ ${totalStars()}/90 campaign stars · ${bestLine()}</p>
    <div class="row">
      <button type="button" id="ov-tutorial">How to play</button>
      <button type="button" id="ov-settings">Settings</button>
      <button type="button" id="ov-levels">Campaign levels</button>
    </div>`);
  for (const btn of document.querySelectorAll('[data-mode]'))
    btn.addEventListener('click', () => startMode(btn.dataset.mode));
  $('ov-tutorial').addEventListener('click', showTutorial);
  $('ov-settings').addEventListener('click', () => showSettings(showTitle));
  $('ov-levels').addEventListener('click', showLevels);
}
function startMode(mode) {
  ensureAudio();
  if (mode === 'campaign') showLevels();
  else if (mode === 'endless') newRun(endlessLevel(0), 'endless');
  else if (mode === 'timeattack') newRun(timeAttackLevel(0), 'timeattack');
  else if (mode === 'daily') newRun(dailyLevel(dailySeed()), 'daily');
}
function showLevels() {
  let html = '<p>Pick a chart. Finish a level to unlock the next; ★★★ needs par time, most gems and no hits.</p>';
  for (let realm = 0; realm < 5; realm++) {
    const theme = THEMES[CAMPAIGN[realm * 6].theme];
    html += `<p class="realm-name">${theme.name} realm · ${generatorById(CAMPAIGN[realm * 6].generator).name} mazes</p><div class="level-grid">`;
    for (let i = realm * 6; i < realm * 6 + 6; i++) {
      const locked = i + 1 > save.unlocked;
      const stars = save.stars[i] || 0;
      html += `<button type="button" data-level="${i}" class="${locked ? 'locked' : ''}" ${locked ? 'disabled' : ''}
        title="${CAMPAIGN[i].name} — ${CAMPAIGN[i].cols}×${CAMPAIGN[i].rows}, ${CAMPAIGN[i].keys} key(s), ${CAMPAIGN[i].wardens} warden(s)">
        ${i + 1}<small>${locked ? '🔒' : '★'.repeat(stars) + '☆'.repeat(3 - stars)}</small></button>`;
    }
    html += '</div>';
  }
  html += '<div class="row"><button type="button" id="ov-back">← Title</button></div>';
  showOverlay('Campaign — 30 charts', html);
  for (const btn of document.querySelectorAll('[data-level]'))
    btn.addEventListener('click', () => newRun(CAMPAIGN[Number(btn.dataset.level)], 'campaign'));
  $('ov-back').addEventListener('click', showTitle);
}
function showTutorial() {
  showOverlay('How to play', `
    <ol class="tutorial">
      <li><b>Move</b> with <kbd>WASD</kbd> / arrow keys, swipe, the touch pad — or <b>click any corridor</b> and you will walk the route.</li>
      <li><b>Keys first.</b> The golden gate stays locked until you hold every brass key. Keys hide in dead ends.</li>
      <li><b>Your map fills as you go.</b> Explored corridors stay charted on the minimap; fog hides the rest.</li>
      <li><b>Echo pulse</b> (<kbd>Space</kbd>) spends a charge to reveal a wide ring. <b>Hint</b> (<kbd>H</kbd>) draws the route for −50. <b>Freeze</b> (<kbd>F</kbd>) stops wardens for 5s.</li>
      <li><b>Wardens</b> chase when you are near; <b>spike traps</b> cost a heart. A shield absorbs one hit; swift boots, hearts and echo orbs are scattered in the maze.</li>
      <li><b>Score</b> comes from gems, keys, hearts kept, how much you charted and beating par time. ★★★ = par time + most gems + no hits.</li>
      <li><b>Time Attack:</b> gems add 2s, hourglasses 12s. <b>Endless:</b> each depth is bigger. <b>Daily:</b> one seed for everyone.</li>
    </ol>
    <div class="row"><button type="button" class="primary" id="ov-back">← Title</button></div>`);
  $('ov-back').addEventListener('click', showTitle);
}
function showSettings(back) {
  const s = save.settings;
  showOverlay('Settings', `
    <div class="settings-grid">
      <label for="set-sfx">Sound effects</label><input id="set-sfx" type="range" min="0" max="1" step="0.05" value="${s.sfx}">
      <label for="set-music">Ambient pad</label><input id="set-music" type="range" min="0" max="1" step="0.05" value="${s.music}">
      <label for="set-mute">Mute all</label><input id="set-mute" type="checkbox" ${s.muted ? 'checked' : ''}>
      <label for="set-fog">Fog of war</label><input id="set-fog" type="checkbox" ${s.fog ? 'checked' : ''}>
      <label for="set-minimap">Show minimap</label><input id="set-minimap" type="checkbox" ${s.minimap ? 'checked' : ''}>
      <label for="set-motion">Reduced motion</label><input id="set-motion" type="checkbox" ${s.reducedMotion ? 'checked' : ''}>
      <label for="set-difficulty">Difficulty</label>
      <select id="set-difficulty">
        ${['easy', 'normal', 'hard'].map((d) => `<option ${s.difficulty === d ? 'selected' : ''}>${d}</option>`).join('')}
      </select>
    </div>
    <div class="row"><button type="button" class="primary" id="ov-back">Done</button></div>`);
  const apply = () => {
    s.sfx = Number($('set-sfx').value); s.music = Number($('set-music').value);
    s.muted = $('set-mute').checked; s.fog = $('set-fog').checked;
    s.minimap = $('set-minimap').checked; s.reducedMotion = $('set-motion').checked;
    s.difficulty = $('set-difficulty').value;
    setVolumes(s.sfx, s.music); setMuted(s.muted); persist(); updateSidePanels();
  };
  for (const id of ['set-sfx', 'set-music', 'set-mute', 'set-fog', 'set-minimap', 'set-motion', 'set-difficulty'])
    $(id).addEventListener('change', apply);
  $('ov-back').addEventListener('click', back);
}
function showPause() {
  if (!state || state.over) return;
  showOverlay('Paused', `
    <p>${state.level.name} · ${fmtTime(state.elapsed)} · score ${state.score.toLocaleString()} · ${state.steps} steps.
    The chart waits for you.</p>
    <div class="row">
      <button type="button" class="primary" id="ov-resume">Resume</button>
      <button type="button" id="ov-restart">Restart maze</button>
      <button type="button" id="ov-settings">Settings</button>
      <button type="button" id="ov-quit">Title screen</button>
    </div>`);
  $('ov-resume').addEventListener('click', () => { hideOverlay(); board.focus(); });
  $('ov-restart').addEventListener('click', () => newRun(state.level, state.mode));
  $('ov-settings').addEventListener('click', () => showSettings(showPause));
  $('ov-quit').addEventListener('click', showTitle);
}
function showEndScreen(result, bonuses) {
  const { level } = state;
  const nextLabel = state.mode === 'campaign' && level.index < 29 ? `Next: Level ${level.index + 2}`
    : state.mode === 'endless' ? `Descend to Depth ${level.index + 2}`
    : state.mode === 'timeattack' ? 'Next sprint' : null;
  showOverlay(result.won ? 'Gate reached!' : 'Chart unfinished', `
    ${result.won ? `<div class="stars" aria-label="${result.stars} of 3 stars">${'★'.repeat(result.stars)}${'☆'.repeat(3 - result.stars)}</div>` : `<p>${bonuses.reason}</p>`}
    <table class="score-table">
      <tr><td>Time</td><td>${fmtTime(result.seconds)} (par ${fmtTime(level.parSeconds)})</td></tr>
      <tr><td>Steps</td><td>${result.steps} (shortest route ≈ ${state.optimal})</td></tr>
      <tr><td>Gems</td><td>◆ ${result.gems}/${level.gems}</td></tr>
      <tr><td>Charted</td><td>${Math.round(100 * state.explored.size / state.grid.cells.length)}% of the maze</td></tr>
      ${result.won ? `<tr><td>Time bonus</td><td>+${bonuses.timeBonus}</td></tr>
      <tr><td>Gem / heart / chart bonuses</td><td>+${bonuses.gemBonus + bonuses.heartBonus + bonuses.chartBonus}</td></tr>` : ''}
      <tr><td><b>Score</b></td><td>${result.score.toLocaleString()}</td></tr>
    </table>
    <p>${bestLine()}</p>
    <div class="row">
      ${result.won && nextLabel ? `<button type="button" class="primary" id="ov-next">${nextLabel} →</button>` : ''}
      <button type="button" id="ov-retry">Replay this maze</button>
      <button type="button" id="ov-quit">Title screen</button>
    </div>`);
  if (result.won && nextLabel) $('ov-next').addEventListener('click', () => {
    if (state.mode === 'campaign') newRun(CAMPAIGN[level.index + 1], 'campaign');
    else if (state.mode === 'endless') newRun(endlessLevel(level.index + 1), 'endless');
    else newRun(timeAttackLevel(level.index + 1), 'timeattack');
  });
  $('ov-retry').addEventListener('click', () => newRun(level, state.mode));
  $('ov-quit').addEventListener('click', showTitle);
}

// ---------- input ----------
const KEYMAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
window.addEventListener('keydown', (event) => {
  if (KEYMAP[event.code]) {
    held.add(KEYMAP[event.code]);
    if (state && !overlayOpen()) { state.path = []; event.preventDefault(); }
  } else if (event.code === 'Space') { event.preventDefault(); echoPulse(); }
  else if (event.code === 'KeyH') showHint();
  else if (event.code === 'KeyF') freezeWardens();
  else if (event.code === 'KeyR' && state) newRun(state.level, state.mode);
  else if (event.code === 'KeyM') { save.settings.muted = !save.settings.muted; setMuted(save.settings.muted); persist(); banner(save.settings.muted ? 'Muted' : 'Sound on'); }
  else if ((event.code === 'KeyP' || event.code === 'Escape')) {
    if (overlayOpen() && state && !state.over) { hideOverlay(); board.focus(); }
    else showPause();
  }
});
window.addEventListener('keyup', (event) => { if (KEYMAP[event.code]) held.delete(KEYMAP[event.code]); });
board.addEventListener('pointerdown', (event) => {
  if (!state || state.over || overlayOpen() || !state.view) return;
  ensureAudio();
  const rect = board.getBoundingClientRect();
  const px = (event.clientX - rect.left) * board.width / rect.width;
  const py = (event.clientY - rect.top) * board.height / rect.height;
  const cellX = Math.floor((px - state.view.ox) / state.view.cs);
  const cellY = Math.floor((py - state.view.oy) / state.view.cs);
  const target = state.grid.at(cellX, cellY);
  if (!target) return;
  const blocked = state.keysHeld < state.level.keys ? new Set([`${state.exit.x},${state.exit.y}`]) : new Set();
  const result = bfs(state.grid, state.player, blocked);
  if (!result.dist.has(`${cellX},${cellY}`)) { banner('No route there yet — the gate is locked'); return; }
  state.path = pathTo(result, target).slice(1);
  board.focus({ preventScroll: true });
});
let touchStart = null;
board.addEventListener('touchstart', (e) => { touchStart = e.touches[0]; }, { passive: true });
board.addEventListener('touchend', (e) => {
  if (!touchStart) return;
  const dx = e.changedTouches[0].clientX - touchStart.clientX;
  const dy = e.changedTouches[0].clientY - touchStart.clientY;
  if (Math.max(Math.abs(dx), Math.abs(dy)) > 24) tryMove(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  touchStart = null;
}, { passive: true });
for (const btn of document.querySelectorAll('#touchpad button')) {
  btn.addEventListener('pointerdown', () => held.add(btn.dataset.dir));
  btn.addEventListener('pointerup', () => held.delete(btn.dataset.dir));
  btn.addEventListener('pointerleave', () => held.delete(btn.dataset.dir));
}
$('btn-echo').addEventListener('click', echoPulse);
$('btn-hint').addEventListener('click', showHint);
$('btn-pause').addEventListener('click', showPause);
$('btn-restart').addEventListener('click', () => { if (state) newRun(state.level, state.mode); });
$('btn-menu').addEventListener('click', showTitle);

// ---------- screenshot presets (?shot=cover|title|fog|win) — real game states, deterministic seeds ----------
function shotPreset(name) {
  if (name === 'title') { newRun(CAMPAIGN[12], 'campaign'); showTitle(); return; }
  if (name === 'fog') {
    newRun(CAMPAIGN[20], 'campaign');
    presetMidRun(0.45);
    banner('Level 21 · Unlit Margin — fog of war, 3 keys');
    return;
  }
  if (name === 'win') {
    newRun(CAMPAIGN[5], 'campaign');
    presetMidRun(0.9);
    state.elapsed = 58; state.gems = 7; state.keysHeld = state.level.keys; state.score = 1450;
    finishRun(true);
    return;
  }
  // cover: a dense mid-run frame — maze, fog edge, wardens, keys, minimap half charted, HUD counted.
  newRun(CAMPAIGN[12], 'campaign');
  presetMidRun(0.55);
  banner('Level 13 · Frozen Ink — find 2 keys, dodge the wardens');
}
function presetMidRun(fraction) {
  const route = pathTo(bfs(state.grid, state.player), state.exit);
  const stop = route[Math.floor(route.length * fraction)] || route[route.length - 1];
  for (const step of route.slice(0, route.indexOf(stop) + 1)) exploreAround(step.x, step.y, 3);
  state.player.x = stop.x; state.player.y = stop.y; state.player.px = stop.x; state.player.py = stop.y;
  state.steps = Math.floor(route.length * fraction);
  state.elapsed = 74.6; state.startedAt = performance.now() - 74600;
  state.gems = Math.min(5, state.level.gems);
  state.keysHeld = Math.min(1, state.level.keys);
  state.score = 860;
  state.shield = true; state.echoCharges = 2;
  for (const item of state.items) if (item.kind === 'key' && state.keysHeld > 0) { item.taken = true; break; }
  let collected = 0;
  for (const item of state.items) if (item.kind === 'gem' && collected < state.gems) { item.taken = true; collected++; }
  exploreAround(stop.x, stop.y, 7);
  exploreAround(state.exit.x, state.exit.y, 3);
  state.hintPath = route.slice(route.indexOf(stop) + 1);
  state.hintUntil = performance.now() + 60000;
  state.echoUntil = performance.now() + 60000;
  updateHud();
}

// ---------- boot ----------
setVolumes(save.settings.sfx, save.settings.music);
setMuted(save.settings.muted);
if (window.matchMedia('(prefers-reduced-motion: reduce)').matches && !save.settings.reducedMotion) {
  save.settings.reducedMotion = true;
}
const params = new URLSearchParams(location.search);
if (params.has('shot')) shotPreset(params.get('shot'));
else { newRun(CAMPAIGN[Math.min(save.unlocked - 1, 29)], 'campaign'); showTitle(); }
updateSidePanels();
window.__echoCartographer = { get state() { return state; }, newRun, tryMove, echoPulse, showHint, CAMPAIGN };

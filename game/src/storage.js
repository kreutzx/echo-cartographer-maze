// Persistence: campaign stars/unlocks, per-mode bests, lifetime stats and settings in localStorage.
const KEY = 'echo-cartographer-v1';
const DEFAULTS = {
  stars: {}, unlocked: 1, best: {}, stats: { runs: 0, wins: 0, gems: 0, steps: 0, seconds: 0, deepest: 0 },
  settings: { sfx: 0.8, music: 0.5, muted: false, fog: true, minimap: true, reducedMotion: false, contrast: false, difficulty: 'normal' },
};
let cache = null;
export function loadSave() {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    cache = raw ? { ...structuredClone(DEFAULTS), ...JSON.parse(raw) } : structuredClone(DEFAULTS);
    cache.settings = { ...DEFAULTS.settings, ...cache.settings };
    cache.stats = { ...DEFAULTS.stats, ...cache.stats };
  } catch { cache = structuredClone(DEFAULTS); }
  return cache;
}
export function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(loadSave())); } catch { /* private mode: play on */ }
}
export function recordWin(level, result) {
  const save = loadSave();
  if (level.mode === 'campaign') {
    save.stars[level.index] = Math.max(save.stars[level.index] || 0, result.stars);
    save.unlocked = Math.max(save.unlocked, Math.min(level.index + 2, 30));
  }
  const bestKey = level.mode === 'campaign' ? `campaign-${level.index}` : level.mode;
  const prev = save.best[bestKey];
  if (!prev || result.score > prev.score) save.best[bestKey] = { score: result.score, seconds: result.seconds, stars: result.stars };
  if (level.mode === 'endless') save.stats.deepest = Math.max(save.stats.deepest, level.index + 1);
  persist();
}
export function recordRun(result) {
  const save = loadSave();
  save.stats.runs += 1;
  if (result.won) save.stats.wins += 1;
  save.stats.gems += result.gems;
  save.stats.steps += result.steps;
  save.stats.seconds += Math.round(result.seconds);
  persist();
}
export function totalStars() {
  return Object.values(loadSave().stars).reduce((a, b) => a + b, 0);
}
export function bestLine() {
  const save = loadSave();
  const parts = [];
  if (totalStars()) parts.push(`★ ${totalStars()}/90 campaign stars`);
  if (save.best.endless) parts.push(`Endless best ${save.best.endless.score.toLocaleString()}`);
  if (save.best.timeattack) parts.push(`Time Attack best ${save.best.timeattack.score.toLocaleString()}`);
  if (save.best.daily) parts.push(`Daily best ${save.best.daily.score.toLocaleString()}`);
  return parts.length ? parts.join(' · ') : 'No finished run yet — chart your first maze.';
}
export function statsLine() {
  const s = loadSave().stats;
  if (!s.runs) return '';
  return `${s.runs} runs · ${s.wins} gates reached · ${s.gems} gems · ${s.steps.toLocaleString()} steps charted`;
}

// Campaign structure: 30 levels in 5 realms. Each realm changes palette, generator mix and hazards,
// so difficulty rises for a stated reason — bigger mazes, more wardens, more keys, tighter par times.
export const THEMES = {
  verdant: { name: 'Verdant', wall: '#2f9e6e', wallTop: '#57cc99', floor: '#10231c', floorAlt: '#143025',
    glow: '#80ed99', fog: '#07130e', accent: '#ffd166' },
  ember: { name: 'Ember', wall: '#b84a2b', wallTop: '#ff8c42', floor: '#26120d', floorAlt: '#301711',
    glow: '#ffb703', fog: '#160a07', accent: '#ffe45e' },
  frost: { name: 'Frost', wall: '#3a7ca5', wallTop: '#90e0ef', floor: '#0d1b2e', floorAlt: '#12253d',
    glow: '#caf0f8', fog: '#060f1c', accent: '#ffd166' },
  void: { name: 'Void', wall: '#6d3bbf', wallTop: '#b892ff', floor: '#170f2e', floorAlt: '#1e143c',
    glow: '#e0aaff', fog: '#0b0618', accent: '#80ffdb' },
  solar: { name: 'Solar', wall: '#c98a1b', wallTop: '#ffd166', floor: '#2b1d08', floorAlt: '#38260c',
    glow: '#fff3b0', fog: '#180f04', accent: '#4cc9f0' },
};
const REALMS = [
  { theme: 'verdant', generator: 'backtracker', braid: 0.10 },
  { theme: 'ember', generator: 'kruskal', braid: 0.08 },
  { theme: 'frost', generator: 'prim', braid: 0.07 },
  { theme: 'void', generator: 'wilson', braid: 0.06 },
  { theme: 'solar', generator: 'wilson', braid: 0.05 },
];
const NAMES = [
  'First Chart', 'Hedge Lesson', 'The Kind Detour', 'Two Ways Home', 'Lantern Practice', 'Verdant Gate',
  'Ash Corridors', 'Cinder Crossroads', 'The Warm Wrong Turn', 'Ember Vault', 'Smoke Signals', 'Furnace Heart',
  'Frozen Ink', 'The Pale Lattice', 'Glacier Grammar', 'Cold Dead Ends', 'Aurora Passage', 'Frost Throne',
  'Unlit Margin', 'The Hollow Atlas', 'Starless Survey', 'Wardens of Void', 'Echo Chamber', 'The Long Dark',
  'Gilded Survey', 'Sunken Meridian', 'The Brass Labyrinth', 'Wardens of Noon', 'Final Meridian', 'The Cartographer\'s Crown',
];
export const CAMPAIGN = NAMES.map((name, i) => {
  const realm = REALMS[Math.floor(i / 6)];
  const tier = i % 6;
  const cols = 13 + Math.floor(i / 3) * 2 + (tier === 5 ? 2 : 0);
  const rows = 10 + Math.floor(i / 4) * 2 + (tier === 5 ? 1 : 0);
  return {
    index: i, name, theme: realm.theme, generator: realm.generator, braid: realm.braid,
    cols: Math.min(cols, 33), rows: Math.min(rows, 25),
    keys: i < 5 ? 1 : i < 17 ? 2 : 3,
    wardens: Math.min(1 + Math.floor(i / 5), 6),
    traps: Math.min(2 + Math.floor(i / 3), 12),
    gems: 6 + Math.floor(i / 2),
    parSeconds: 45 + i * 9,
    seed: `campaign-${i + 1}`,
  };
});
export const MODES = [
  { id: 'campaign', name: 'Campaign', blurb: '30 levels, 5 realms, stars and unlocks. The full atlas.' },
  { id: 'endless', name: 'Endless Descent', blurb: 'Maze after maze, bigger and meaner. How deep can you chart?' },
  { id: 'timeattack', name: 'Time Attack', blurb: 'The clock counts down. Gems and hourglasses buy you seconds.' },
  { id: 'daily', name: 'Daily Seed', blurb: 'One seeded maze a day — the same chart for every cartographer.' },
];
export function endlessLevel(depth) {
  const realm = REALMS[depth % REALMS.length];
  return {
    index: depth, name: `Depth ${depth + 1}`, theme: realm.theme,
    generator: ['backtracker', 'kruskal', 'prim', 'wilson'][depth % 4], braid: Math.max(0.04, 0.12 - depth * 0.008),
    cols: Math.min(15 + depth * 2, 35), rows: Math.min(11 + depth * 2, 27),
    keys: Math.min(1 + Math.floor(depth / 3), 3), wardens: Math.min(1 + Math.floor(depth / 2), 7),
    traps: Math.min(3 + depth, 14), gems: 8 + depth, parSeconds: 60 + depth * 15, seed: `endless-${depth}-${Date.now()}`,
  };
}
export function timeAttackLevel(round) {
  const base = endlessLevel(round);
  return { ...base, name: `Sprint ${round + 1}`, generator: 'kruskal', braid: 0.14,
    wardens: Math.min(base.wardens, 3), seed: `sprint-${round}-${Date.now()}` };
}
export function dailyLevel(seedText) {
  return { index: 0, name: 'Today\'s Chart', theme: 'void', generator: 'wilson', braid: 0.07,
    cols: 25, rows: 19, keys: 2, wardens: 4, traps: 8, gems: 12, parSeconds: 150, seed: seedText };
}

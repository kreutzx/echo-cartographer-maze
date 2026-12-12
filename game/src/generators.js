// Four procedural maze generators over a cell grid. A cell holds wall flags N/E/S/W;
// carving a passage clears the wall on both sides. Braiding removes extra walls to
// create loops, so a wrong turn costs time instead of ending the run.
export const DIRS = [
  { name: 'up', dx: 0, dy: -1, wall: 'N', opposite: 'S' },
  { name: 'right', dx: 1, dy: 0, wall: 'E', opposite: 'W' },
  { name: 'down', dx: 0, dy: 1, wall: 'S', opposite: 'N' },
  { name: 'left', dx: -1, dy: 0, wall: 'W', opposite: 'E' },
];
export const dirByName = (name) => DIRS.find((d) => d.name === name);

export function emptyGrid(cols, rows) {
  const cells = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++)
    cells.push({ x, y, walls: { N: true, E: true, S: true, W: true }, seen: false });
  return { cols, rows, cells, at: (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows ? null : cells[y * cols + x]) };
}
function carve(grid, cell, dir) {
  const next = grid.at(cell.x + dir.dx, cell.y + dir.dy);
  if (!next) return null;
  cell.walls[dir.wall] = false;
  next.walls[dir.opposite] = false;
  return next;
}
function neighbours(grid, cell) {
  return DIRS.map((dir) => ({ dir, cell: grid.at(cell.x + dir.dx, cell.y + dir.dy) })).filter((n) => n.cell);
}

// 1. Recursive backtracker — long winding corridors, few branches. The campaign opener.
export function generateBacktracker(grid, rng) {
  const stack = [grid.at(0, 0)];
  stack[0].seen = true;
  while (stack.length) {
    const cell = stack[stack.length - 1];
    const open = neighbours(grid, cell).filter((n) => !n.cell.seen);
    if (!open.length) { stack.pop(); continue; }
    const { dir, cell: next } = rng.pick(open);
    carve(grid, cell, dir);
    next.seen = true;
    stack.push(next);
  }
}
// 2. Randomized Kruskal — many short branches, uniform texture, great for Time Attack.
export function generateKruskal(grid, rng) {
  const parent = grid.cells.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const edges = [];
  for (const cell of grid.cells) for (const dir of [DIRS[1], DIRS[2]]) {
    const next = grid.at(cell.x + dir.dx, cell.y + dir.dy);
    if (next) edges.push({ cell, dir, next });
  }
  rng.shuffle(edges);
  for (const { cell, dir, next } of edges) {
    const a = find(cell.y * grid.cols + cell.x), b = find(next.y * grid.cols + next.x);
    if (a !== b) { parent[a] = b; carve(grid, cell, dir); }
  }
}
// 3. Randomized Prim — grows from a frontier, dense centre, spiky edges.
export function generatePrim(grid, rng) {
  const start = grid.at(rng.int(grid.cols), rng.int(grid.rows));
  start.seen = true;
  const frontier = neighbours(grid, start).map((n) => ({ from: start, ...n }));
  while (frontier.length) {
    const i = rng.int(frontier.length);
    const { from, dir, cell } = frontier.splice(i, 1)[0];
    if (cell.seen) continue;
    carve(grid, from, dir);
    cell.seen = true;
    for (const n of neighbours(grid, cell)) if (!n.cell.seen) frontier.push({ from: cell, ...n });
  }
}
// 4. Wilson's algorithm — loop-erased random walks, the fairest spanning tree, hardest to read.
export function generateWilson(grid, rng) {
  const inTree = new Set();
  const first = rng.pick(grid.cells);
  inTree.add(first.y * grid.cols + first.x);
  for (const startCell of grid.cells) {
    if (inTree.has(startCell.y * grid.cols + startCell.x)) continue;
    const walk = [startCell];
    const position = new Map([[startCell.y * grid.cols + startCell.x, 0]]);
    let cell = startCell;
    while (!inTree.has(cell.y * grid.cols + cell.x)) {
      const { dir, cell: next } = rng.pick(neighbours(grid, cell));
      cell.walkDir = dir;
      const key = next.y * grid.cols + next.x;
      if (position.has(key) && !inTree.has(key)) {
        const cut = position.get(key) + 1;
        for (const dropped of walk.splice(cut)) position.delete(dropped.y * grid.cols + dropped.x);
      } else if (!inTree.has(key)) {
        position.set(key, walk.length);
        walk.push(next);
      }
      cell = next;
    }
    for (const step of walk) {
      carve(grid, step, step.walkDir);
      inTree.add(step.y * grid.cols + step.x);
    }
  }
}
export const GENERATORS = [
  { id: 'backtracker', name: 'Backtracker', blurb: 'long winding corridors', make: generateBacktracker },
  { id: 'kruskal', name: 'Kruskal', blurb: 'many short branches', make: generateKruskal },
  { id: 'prim', name: 'Prim', blurb: 'dense heart, spiky rim', make: generatePrim },
  { id: 'wilson', name: 'Wilson', blurb: 'loop-erased walks, hardest to read', make: generateWilson },
];
export const generatorById = (id) => GENERATORS.find((g) => g.id === id) || GENERATORS[0];

// Remove a fraction of remaining internal walls so routes loop and chases can be escaped.
export function braid(grid, rng, fraction) {
  const candidates = [];
  for (const cell of grid.cells) for (const dir of [DIRS[1], DIRS[2]]) {
    const next = grid.at(cell.x + dir.dx, cell.y + dir.dy);
    if (next && cell.walls[dir.wall]) candidates.push({ cell, dir });
  }
  rng.shuffle(candidates);
  const remove = Math.floor(candidates.length * fraction);
  for (let i = 0; i < remove; i++) carve(grid, candidates[i].cell, candidates[i].dir);
  return remove;
}

// Breadth-first distances / path through open passages. `blocked` cells (locked gates) are walls.
export function bfs(grid, from, blocked = new Set()) {
  const dist = new Map([[`${from.x},${from.y}`, 0]]);
  const prev = new Map();
  const queue = [grid.at(from.x, from.y)];
  while (queue.length) {
    const cell = queue.shift();
    const d = dist.get(`${cell.x},${cell.y}`);
    for (const dir of DIRS) {
      if (cell.walls[dir.wall]) continue;
      const next = grid.at(cell.x + dir.dx, cell.y + dir.dy);
      if (!next) continue;
      const key = `${next.x},${next.y}`;
      if (dist.has(key) || blocked.has(key)) continue;
      dist.set(key, d + 1);
      prev.set(key, cell);
      queue.push(next);
    }
  }
  return { dist, prev };
}
export function pathTo(bfsResult, target) {
  const path = [];
  let cell = target;
  while (cell) {
    path.unshift({ x: cell.x, y: cell.y });
    cell = bfsResult.prev.get(`${cell.x},${cell.y}`);
  }
  return path;
}
export function deadEnds(grid) {
  return grid.cells.filter((c) => DIRS.filter((d) => !c.walls[d.wall]).length === 1);
}

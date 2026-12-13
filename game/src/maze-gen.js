// Maze generation for Lumen Hollow: seeded recursive-backtracker mazes with
// braided loops, a locked exit gate, keys, torches, embers and star gems
// placed by distance from the start so every level asks for a real detour,
// plus Gloom Wardens spawned far from the start to hunt the keeper down.

export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state ^= state << 13; state >>>= 0;
    state ^= state >> 17;
    state ^= state << 5; state >>>= 0;
    return state / 4294967296;
  };
}

export const DIRS = [
  { x: 0, y: -1, name: 'north' },
  { x: 1, y: 0, name: 'east' },
  { x: 0, y: 1, name: 'south' },
  { x: -1, y: 0, name: 'west' },
];

export function levelSpec(level) {
  const sizes = [15, 19, 23, 27, 31, 35];
  const size = sizes[Math.min(level - 1, sizes.length - 1)] + Math.max(0, level - sizes.length) * 2;
  return {
    level,
    cols: size,
    rows: size,
    keys: level >= 3 ? 2 : 1,
    torches: 2 + Math.min(3, level),
    embers: 6 + level * 2,
    gems: 4 + level,
    wardens: Math.min(2 + level, 6),
    flares: 2,
    chalk: 12,
    parSeconds: 45 + level * 35,
    sight: 4.2,
  };
}

function carveMaze(cols, rows, rng) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: [true, true, true, true], visited: false });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows) ? null : cells[y * cols + x];
  const stack = [at(0, 0)];
  at(0, 0).visited = true;
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const options = [];
    DIRS.forEach((dir, i) => {
      const next = at(cell.x + dir.x, cell.y + dir.y);
      if (next && !next.visited) options.push({ dir, i, next });
    });
    if (options.length === 0) { stack.pop(); continue; }
    const pick = options[Math.floor(rng() * options.length)];
    cell.walls[pick.i] = false;
    pick.next.walls[(pick.i + 2) % 4] = false;
    pick.next.visited = true;
    stack.push(pick.next);
  }
  // Braid: knock out some dead-end walls so wrong turns loop back instead of
  // always forcing a full backtrack. More braiding on early levels.
  let braided = 0;
  for (const cell of cells) {
    const open = cell.walls.filter((w) => !w).length;
    if (open === 1 && rng() < 0.45) {
      const closed = DIRS.map((dir, i) => ({ dir, i })).filter(({ i }) => cell.walls[i]);
      const pick = closed[Math.floor(rng() * closed.length)];
      const next = at(cell.x + pick.dir.x, cell.y + pick.dir.y);
      if (next) {
        cell.walls[pick.i] = false;
        next.walls[(pick.i + 2) % 4] = false;
        braided++;
      }
    }
  }
  return { cells, braided };
}

export function neighboursOf(maze, cell) {
  const out = [];
  DIRS.forEach((dir, i) => {
    if (cell.walls[i]) return;
    const nx = cell.x + dir.x;
    const ny = cell.y + dir.y;
    if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) return;
    out.push(maze.cells[ny * maze.cols + nx]);
  });
  return out;
}

export function bfsDistances(maze, from, blocked) {
  const dist = new Map();
  const queue = [from];
  dist.set(from.y * maze.cols + from.x, 0);
  while (queue.length > 0) {
    const cell = queue.shift();
    const d = dist.get(cell.y * maze.cols + cell.x);
    for (const next of neighboursOf(maze, cell)) {
      const key = next.y * maze.cols + next.x;
      if (dist.has(key)) continue;
      if (blocked && blocked.has(key)) continue;
      dist.set(key, d + 1);
      queue.push(next);
    }
  }
  return dist;
}

export function findPath(maze, from, to, blocked) {
  const prev = new Map();
  const queue = [from];
  const startKey = from.y * maze.cols + from.x;
  prev.set(startKey, null);
  while (queue.length > 0) {
    const cell = queue.shift();
    if (cell === to) break;
    for (const next of neighboursOf(maze, cell)) {
      const key = next.y * maze.cols + next.x;
      if (prev.has(key)) continue;
      if (blocked && blocked.has(key) && next !== to) continue;
      prev.set(key, cell);
      queue.push(next);
    }
  }
  const endKey = to.y * maze.cols + to.x;
  if (!prev.has(endKey)) return null;
  const path = [];
  let cursor = to;
  while (cursor) {
    path.unshift(cursor);
    cursor = prev.get(cursor.y * maze.cols + cursor.x);
  }
  return path;
}

function farthestCell(maze, dist) {
  let best = maze.cells[0];
  let bestDist = -1;
  for (const cell of maze.cells) {
    const d = dist.get(cell.y * maze.cols + cell.x) ?? -1;
    if (d > bestDist) { bestDist = d; best = cell; }
  }
  return best;
}

function pickSpreadCells(maze, dist, count, rng, taken, minDist, maxDist) {
  const pool = maze.cells.filter((cell) => {
    const d = dist.get(cell.y * maze.cols + cell.x) ?? -1;
    return d >= minDist && d <= maxDist && !taken.has(cell.y * maze.cols + cell.x);
  });
  const picks = [];
  while (picks.length < count && pool.length > 0) {
    // Prefer cells far from already-picked ones: score a small random sample.
    let bestIndex = Math.floor(rng() * pool.length);
    let bestScore = -1;
    for (let tries = 0; tries < 14; tries++) {
      const index = Math.floor(rng() * pool.length);
      const cell = pool[index];
      let nearest = 999;
      for (const pick of picks) {
        nearest = Math.min(nearest, Math.abs(pick.x - cell.x) + Math.abs(pick.y - cell.y));
      }
      const score = nearest + rng() * 2;
      if (score > bestScore) { bestScore = score; bestIndex = index; }
    }
    const [cell] = pool.splice(bestIndex, 1);
    picks.push(cell);
    taken.add(cell.y * maze.cols + cell.x);
  }
  return picks;
}

export function generateLevel(level, seed) {
  const spec = levelSpec(level);
  const rng = makeRng(seed * 2654435761 + level * 40503);
  const { cells, braided } = carveMaze(spec.cols, spec.rows, rng);
  const maze = { cols: spec.cols, rows: spec.rows, cells, braided, spec };
  const start = cells[0];
  const distFromStart = bfsDistances(maze, start, null);
  const exit = farthestCell(maze, distFromStart);
  const solution = findPath(maze, start, exit, null);
  const taken = new Set([0, exit.y * spec.cols + exit.x]);
  const maxDist = distFromStart.get(exit.y * spec.cols + exit.x);

  // The exit gate sits on the solution path a few steps before the portal:
  // you can see the way out glow, but you must detour for the key first.
  const gateCell = solution[Math.max(1, solution.length - 4)];
  taken.add(gateCell.y * spec.cols + gateCell.x);

  const keys = pickSpreadCells(maze, distFromStart, spec.keys, rng, taken, Math.floor(maxDist * 0.35), maxDist);
  const torches = pickSpreadCells(maze, distFromStart, spec.torches, rng, taken, 4, maxDist);
  const embers = pickSpreadCells(maze, distFromStart, spec.embers, rng, taken, 3, maxDist);
  const gems = pickSpreadCells(maze, distFromStart, spec.gems, rng, taken, 5, maxDist);
  // Wardens wake in the far half of the maze: the deeper you push for the
  // key, the more of them are already drifting toward your lantern light.
  const wardenCells = pickSpreadCells(
    maze, distFromStart, spec.wardens, rng, taken, Math.floor(maxDist * 0.45), maxDist,
  );

  return {
    ...maze,
    start,
    exit,
    gate: gateCell,
    keys: keys.map((cell) => ({ cell, taken: false })),
    torches: torches.map((cell) => ({ cell, taken: false })),
    embers: embers.map((cell) => ({ cell, taken: false })),
    gems: gems.map((cell) => ({ cell, taken: false })),
    wardens: wardenCells.map((cell, i) => ({
      x: cell.x, y: cell.y, px: cell.x + 0.5, py: cell.y + 0.5,
      home: { x: cell.x, y: cell.y }, phase: i * 1.7, alert: false,
    })),
    solutionLength: solution.length - 1,
  };
}

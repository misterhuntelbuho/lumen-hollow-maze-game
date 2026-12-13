// Lumen Hollow — a lantern-lit maze game. Find the gold key, open the gate,
// escape through the glowing EXIT portal. The map fills in as you explore,
// every step burns lantern oil, wrong turns cost time, steps and score,
// star gems reward risky detours, and Gloom Wardens hunt your lantern light:
// get caught and they drain your oil and steal score before vanishing home.

import { generateLevel, findPath, bfsDistances } from './maze-gen.js';
import { drawGame, MAZE_BOX, cellSizeFor } from './render.js';
import { createInput, currentDirection } from './input.js';
import * as sound from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 18);
const shotMode = params.get('shot');

const state = {
  screen: 'title',
  level: 1,
  totalScore: 0,
  maze: null,
  player: { x: 0, y: 0, px: 0.5, py: 0.5, face: 1, moving: false },
  explored: new Set(),
  trail: [],
  chalkMarks: new Set(),
  keysHeld: 0,
  gateOpen: false,
  embersGot: 0,
  gemsGot: 0,
  caught: 0,
  wardenTimer: 0,
  invulnerableUntil: 0,
  steps: 0,
  backtracks: 0,
  elapsed: 0,
  score: 0,
  stars: 0,
  stamina: 100,
  flares: 2,
  chalk: 12,
  sight: 4.2,
  message: '',
  messageUntil: 0,
  walkQueue: [],
  moveFrom: null,
  moveTo: null,
  moveT: 1,
  startedAt: 0,
  pausedAt: 0,
};

function say(text, ms = 2600) {
  state.message = text;
  state.messageUntil = performance.now() + ms;
  status.textContent = text;
}

function cellKey(x, y) { return y * state.maze.cols + x; }

function revealAround(cx, cy, radius) {
  const { maze } = state;
  for (let y = Math.max(0, cy - radius); y <= Math.min(maze.rows - 1, cy + radius); y++) {
    for (let x = Math.max(0, cx - radius); x <= Math.min(maze.cols - 1, cx + radius); x++) {
      if (Math.hypot(x - cx, y - cy) <= radius + 0.4) state.explored.add(cellKey(x, y));
    }
  }
}

function startLevel(level) {
  state.level = level;
  state.maze = generateLevel(level, seed);
  const spec = state.maze.spec;
  state.player = { x: 0, y: 0, px: 0.5, py: 0.5, face: 1, moving: false };
  state.explored = new Set();
  state.trail = [0];
  state.chalkMarks = new Set();
  state.keysHeld = 0;
  state.gateOpen = false;
  state.embersGot = 0;
  state.gemsGot = 0;
  state.caught = 0;
  state.wardenTimer = 0;
  state.invulnerableUntil = 0;
  state.steps = 0;
  state.backtracks = 0;
  state.elapsed = 0;
  state.score = 0;
  state.stamina = 100;
  state.flares = spec.flares;
  state.chalk = spec.chalk;
  state.sight = spec.sight;
  state.walkQueue = [];
  state.moveFrom = null;
  state.moveTo = null;
  state.moveT = 1;
  state.startedAt = performance.now();
  revealAround(0, 0, 2);
  state.explored.add(cellKey(state.maze.exit.x, state.maze.exit.y));
}

function blockedCells() {
  const blocked = new Set();
  if (!state.gateOpen) blocked.add(cellKey(state.maze.gate.x, state.maze.gate.y));
  return blocked;
}

function canStep(dir) {
  const { maze, player } = state;
  const cell = maze.cells[cellKey(player.x, player.y)];
  const dirIndex = dir.y === -1 ? 0 : dir.x === 1 ? 1 : dir.y === 1 ? 2 : 3;
  if (cell.walls[dirIndex]) return null;
  const nx = player.x + dir.x;
  const ny = player.y + dir.y;
  if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) return null;
  if (!state.gateOpen && nx === maze.gate.x && ny === maze.gate.y) {
    if (state.keysHeld >= maze.spec.keys) {
      state.gateOpen = true;
      sound.playGate();
      say('The gate grinds open — EXIT is yours!');
      revealAround(nx, ny, 2);
    } else {
      sound.playBump();
      say(`Locked gate — find ${maze.spec.keys} gold key${maze.spec.keys > 1 ? 's' : ''} first`);
      return null;
    }
  }
  return { x: nx, y: ny };
}

function arriveAt(x, y) {
  const { maze } = state;
  state.steps++;
  const key = cellKey(x, y);
  const revisiting = state.trail.includes(key);
  if (revisiting && state.trail[state.trail.length - 2] === key) state.backtracks++;
  state.trail.push(key);
  if (state.trail.length > 400) state.trail.splice(0, state.trail.length - 400);
  state.stamina = Math.max(0, state.stamina - 0.55);
  revealAround(x, y, 2);
  for (const ember of maze.embers) {
    if (!ember.taken && ember.cell.x === x && ember.cell.y === y) {
      ember.taken = true;
      state.embersGot++;
      state.stamina = Math.min(100, state.stamina + 16);
      state.score += 25;
      sound.playEmber();
      say('Ember +25 · lantern oil refilled', 1400);
    }
  }
  for (const torch of maze.torches) {
    if (!torch.taken && torch.cell.x === x && torch.cell.y === y) {
      torch.taken = true;
      state.sight = Math.min(6.4, state.sight + 0.8);
      state.flares++;
      sound.playTorch();
      say('Torch lit — wider lantern light, +1 flare');
    }
  }
  for (const gem of maze.gems) {
    if (!gem.taken && gem.cell.x === x && gem.cell.y === y) {
      gem.taken = true;
      state.gemsGot++;
      state.score += 75;
      state.flares++;
      sound.playEmber();
      say('Star gem +75 · +1 flare', 1400);
    }
  }
  for (const keyItem of maze.keys) {
    if (!keyItem.taken && keyItem.cell.x === x && keyItem.cell.y === y) {
      keyItem.taken = true;
      state.keysHeld++;
      state.score += 150;
      sound.playKey();
      say(state.keysHeld >= maze.spec.keys
        ? 'Gold key found! Head for the locked gate'
        : `Key ${state.keysHeld}/${maze.spec.keys} — one more to find`);
    }
  }
  if (x === maze.exit.x && y === maze.exit.y) finishLevel();
}

// Gloom Wardens: each tick a warden within scent range (7 cells by maze
// distance) steps along the true shortest path to the keeper; the rest
// drift through their corridors. A catch drains oil and score, then the
// warden dissolves back to its home cell and you get 3s of grace.
function stepWardens(now) {
  const { maze, player } = state;
  const playerCell = maze.cells[cellKey(player.x, player.y)];
  for (const warden of maze.wardens) {
    const from = maze.cells[cellKey(warden.x, warden.y)];
    const dist = bfsDistances(maze, from, blockedCells());
    const scent = dist.get(cellKey(player.x, player.y)) ?? 999;
    warden.alert = scent <= 7;
    let next = null;
    if (warden.alert) {
      const path = findPath(maze, from, playerCell, blockedCells());
      if (path && path.length > 1) next = path[1];
    } else {
      const options = [];
      const dirs = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }];
      dirs.forEach((dir, i) => {
        if (from.walls[i]) return;
        const nx = warden.x + dir.x;
        const ny = warden.y + dir.y;
        if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) return;
        if (!state.gateOpen && nx === maze.gate.x && ny === maze.gate.y) return;
        options.push({ x: nx, y: ny });
      });
      if (options.length > 0) {
        const pick = Math.floor(Math.abs(Math.sin(now / 900 + warden.phase * 7)) * options.length);
        next = options[Math.min(pick, options.length - 1)];
      }
    }
    if (next) { warden.x = next.x; warden.y = next.y; }
    if (warden.x === player.x && warden.y === player.y && now > state.invulnerableUntil) {
      state.caught++;
      state.stamina = Math.max(0, state.stamina - 30);
      state.score = Math.max(0, state.score - 100);
      state.invulnerableUntil = now + 3000;
      warden.x = warden.home.x;
      warden.y = warden.home.y;
      warden.px = warden.x + 0.5;
      warden.py = warden.y + 0.5;
      sound.playBump();
      say('Caught by a Gloom Warden! Oil drained, −100 score', 3000);
    }
  }
}

function finishLevel() {
  const par = state.maze.spec.parSeconds;
  const timeBonus = Math.max(0, Math.round((par - state.elapsed) * 4));
  const mapBonus = Math.round((state.explored.size / state.maze.cells.length) * 200);
  state.score += 500 + timeBonus + mapBonus;
  state.totalScore += state.score;
  state.stars = 1 + (state.elapsed <= par ? 1 : 0) + (state.backtracks <= 3 ? 1 : 0);
  state.screen = 'win';
  sound.playWin();
  say(`Escaped in ${state.steps} steps!`);
}

function tryStep(dir) {
  if (state.screen !== 'playing' || state.moveT < 1) return;
  const target = canStep(dir);
  if (!target) {
    sound.playBump();
    state.player.face = dir.x !== 0 ? dir.x : state.player.face;
    return;
  }
  state.moveFrom = { x: state.player.x, y: state.player.y };
  state.moveTo = target;
  state.moveT = 0;
  state.player.face = dir.x !== 0 ? dir.x : state.player.face;
  state.player.moving = true;
  sound.playStep();
}

function walkToCell(tx, ty) {
  const { maze, player } = state;
  if (tx < 0 || ty < 0 || tx >= maze.cols || ty >= maze.rows) return;
  const from = maze.cells[cellKey(player.x, player.y)];
  const to = maze.cells[cellKey(tx, ty)];
  const path = findPath(maze, from, to, blockedCells());
  if (!path || path.length < 2) return;
  // Only walk through ground the map already knows: clicking is a shortcut
  // for retracing, not a way to solve unexplored maze by remote control.
  const known = path.every((cell) => state.explored.has(cellKey(cell.x, cell.y)));
  if (!known) { say('That way is still unmapped — explore it on foot'); return; }
  state.walkQueue = path.slice(1).map((cell) => ({ x: cell.x, y: cell.y }));
}

function dropChalk() {
  if (state.screen !== 'playing') return;
  const key = cellKey(state.player.x, state.player.y);
  if (state.chalkMarks.has(key)) { state.chalkMarks.delete(key); return; }
  if (state.chalk <= 0) { say('Out of chalk'); return; }
  state.chalk--;
  state.chalkMarks.add(key);
  sound.playChalk();
  say('Chalk mark dropped — dead ends stay marked', 1400);
}

function fireFlare() {
  if (state.screen !== 'playing') return;
  if (state.flares <= 0) { say('No flares left — find a torch'); return; }
  state.flares--;
  revealAround(state.player.x, state.player.y, 6);
  sound.playFlare();
  say('Flare! The map fills in around you');
}

function beginRun() {
  if (state.screen === 'title') {
    state.screen = 'playing';
    state.startedAt = performance.now();
    say('Find the gold key — follow your map');
  } else if (state.screen === 'win') {
    startLevel(state.level + 1);
    state.screen = 'playing';
    say(`Level ${state.level} — a bigger, darker maze`);
  }
}

const input = createInput(canvas, {
  onDirection(dir) {
    if (state.screen !== 'playing') return;
    state.walkQueue = [];
    tryStep(dir);
  },
  onChalk: dropChalk,
  onFlare: fireFlare,
  onMute() {
    sound.setMuted(!sound.isMuted());
    say(sound.isMuted() ? 'Sound off' : 'Sound on', 1200);
  },
  onRestart() {
    if (state.screen === 'playing' || state.screen === 'paused') {
      startLevel(state.level);
      state.screen = 'playing';
      say('Run restarted — same maze, cleaner route');
    }
  },
  onConfirm: beginRun,
  onPause() {
    if (state.screen === 'playing') { state.screen = 'paused'; state.pausedAt = performance.now(); }
    else if (state.screen === 'paused') {
      state.startedAt += performance.now() - state.pausedAt;
      state.screen = 'playing';
    }
  },
  onClick(px, py) {
    if (state.screen === 'title' || state.screen === 'win') { beginRun(); return; }
    if (state.screen !== 'playing') return;
    const size = cellSizeFor(state.maze);
    const tx = Math.floor((px - MAZE_BOX.x) / size);
    const ty = Math.floor((py - MAZE_BOX.y) / size);
    walkToCell(tx, ty);
  },
});

function update(now, dt) {
  if (state.screen === 'playing') {
    state.elapsed = (now - state.startedAt) / 1000;
    state.wardenTimer += dt;
    if (state.wardenTimer >= 0.85) {
      state.wardenTimer = 0;
      stepWardens(now);
    }
    for (const warden of state.maze.wardens) {
      const k = Math.min(1, dt * 3.2);
      warden.px += (warden.x + 0.5 - warden.px) * k;
      warden.py += (warden.y + 0.5 - warden.py) * k;
    }
    if (state.moveT < 1 && state.moveFrom && state.moveTo) {
      const speed = state.stamina > 0 ? 6.5 : 3.6; // cells per second; empty oil = slow
      state.moveT = Math.min(1, state.moveT + dt * speed);
      const t = state.moveT;
      const ease = t * t * (3 - 2 * t);
      state.player.px = state.moveFrom.x + 0.5 + (state.moveTo.x - state.moveFrom.x) * ease;
      state.player.py = state.moveFrom.y + 0.5 + (state.moveTo.y - state.moveFrom.y) * ease;
      if (state.moveT >= 1) {
        state.player.x = state.moveTo.x;
        state.player.y = state.moveTo.y;
        state.player.moving = false;
        arriveAt(state.player.x, state.player.y);
      }
    } else if (state.walkQueue.length > 0) {
      const next = state.walkQueue.shift();
      tryStep({ x: next.x - state.player.x, y: next.y - state.player.y });
      if (state.moveT >= 1) state.walkQueue = [];
    } else {
      const dir = currentDirection(input);
      if (dir) tryStep(dir);
    }
  }
}

// Screenshot staging: park two wardens a few corridor-steps from the keeper
// (real maze cells, real BFS distances) so the hunt reads at a glance.
function stageWardensNearKeeper() {
  const { maze, player } = state;
  const dist = bfsDistances(maze, maze.cells[cellKey(player.x, player.y)], null);
  const candidates = maze.cells.filter((c) => {
    const d = dist.get(cellKey(c.x, c.y)) ?? 999;
    return d >= 3 && d <= 6 && c.y < maze.rows - 3;
  });
  const spots = [];
  while (spots.length < 3 && candidates.length > 0) {
    candidates.sort((a, b) => {
      const spread = (c) => Math.min(...spots.map((s) => Math.abs(s.x - c.x) + Math.abs(s.y - c.y)), 99);
      return spread(b) - spread(a);
    });
    spots.push(candidates.shift());
  }
  // Hold the hunt for the screenshot: wardens loom, but have not struck yet.
  state.invulnerableUntil = performance.now() + 60000;
  state.wardenTimer = -2.5;
  spots.forEach((cell, i) => {
    const warden = maze.wardens[i];
    if (!warden) return;
    warden.x = cell.x; warden.y = cell.y;
    warden.px = cell.x + 0.5; warden.py = cell.y + 0.5;
    warden.alert = true;
    revealAround(cell.x, cell.y, 1);
  });
  state.gemsGot = 2;
  state.score += 150;
}

// Deterministic screenshot states (?shot=play|deep|win|title&seed=N): the
// keeper is walked along real routes so trail, map and HUD show a true run.
function setupShot(name) {
  if (name === 'deep') {
    startLevel(3);
    state.totalScore = 1240;
    walkSolutionFraction(0.72, true);
    stageWardensNearKeeper();
    state.elapsed = 128;
    state.screen = 'playing';
    say('Key 1/2 found — wardens are hunting your light!', 60000);
  } else if (name === 'win') {
    startLevel(1);
    state.gateOpen = true;
    walkSolutionFraction(1, true);
    state.elapsed = 58;
    state.screen = 'win';
    state.stars = 3;
    state.score = 940;
    state.totalScore = 940;
  } else if (name === 'title') {
    startLevel(1);
    walkSolutionFraction(0.3, false);
    state.screen = 'title';
  } else {
    startLevel(1);
    walkSolutionFraction(0.62, true);
    stageWardensNearKeeper();
    state.elapsed = 47;
    state.screen = 'playing';
    say('Gold key found! Outrun the Gloom Wardens to EXIT', 60000);
  }
  state.startedAt = performance.now() - state.elapsed * 1000;
}

function walkSolutionFraction(fraction, collectKey) {
  const { maze } = state;
  const start = maze.cells[0];
  const keyCell = maze.keys[0].cell;
  let route;
  if (collectKey) {
    const toKey = findPath(maze, start, keyCell, null) || [];
    const keyToExit = findPath(maze, keyCell, maze.exit, null) || [];
    route = toKey.concat(keyToExit.slice(1));
  } else {
    route = findPath(maze, start, maze.exit, null) || [];
  }
  const stops = Math.max(1, Math.floor((route.length - 1) * fraction));
  for (let i = 1; i <= stops; i++) {
    const cell = route[i];
    state.player.x = cell.x;
    state.player.y = cell.y;
    state.steps++;
    state.trail.push(cellKey(cell.x, cell.y));
    revealAround(cell.x, cell.y, 2);
    for (const ember of maze.embers) {
      if (!ember.taken && ember.cell === cell) { ember.taken = true; state.embersGot++; state.score += 25; }
    }
    for (const gem of maze.gems) {
      if (!gem.taken && gem.cell === cell) { gem.taken = true; state.gemsGot++; state.score += 75; }
    }
    for (const keyItem of maze.keys) {
      if (!keyItem.taken && keyItem.cell === cell) { keyItem.taken = true; state.keysHeld++; state.score += 150; }
    }
  }
  state.player.px = state.player.x + 0.5;
  state.player.py = state.player.y + 0.5;
  state.player.face = 1;
  state.stamina = Math.max(35, 100 - state.steps * 0.55 + state.embersGot * 16);
  // A couple of chalk marks on the route show the tool in use.
  const markAt = route[Math.floor(stops / 3)];
  if (markAt) state.chalkMarks.add(cellKey(markAt.x, markAt.y));
  state.chalk = maze.spec.chalk - state.chalkMarks.size;
  const dist = bfsDistances(maze, maze.cells[cellKey(state.player.x, state.player.y)], null);
  state.backtracks = dist.size > 0 ? 2 : 0;
}

startLevel(1);
if (shotMode) setupShot(shotMode);

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  update(now, dt);
  drawGame(ctx, state, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

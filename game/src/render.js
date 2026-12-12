// Canvas renderer for Lumen Hollow: a moonlit stone maze lit by the keeper's
// lantern, a parchment minimap that fills in as you explore, and a HUD that
// always shows the run's timer, steps, keys and tools.

export const VIEW = { width: 1280, height: 800 };
export const MAZE_BOX = { x: 24, y: 88, size: 688 };
export const SIDE_BOX = { x: 736, y: 88, width: 520, height: 688 };

const COLORS = {
  night: '#0a1622',
  panel: '#10202f',
  panelEdge: '#24455c',
  floorSeen: '#1d3a4a',
  floorSeenAlt: '#214254',
  floorDim: '#12242f',
  floorDimAlt: '#142a36',
  wall: '#3f6b7d',
  wallTop: '#79a8a4',
  wallShadow: '#08131c',
  gold: '#ffc94d',
  goldDeep: '#e8940f',
  coral: '#ff7a59',
  mint: '#7fe3b1',
  ink: '#eaf6f2',
  muted: '#9fc3c9',
  parchment: '#f2e3bd',
  parchmentDim: '#8a7a55',
};

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = COLORS.panel;
  roundedRect(ctx, x, y, w, h, 18);
  ctx.fill();
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
}

export function cellSizeFor(maze) {
  return MAZE_BOX.size / Math.max(maze.cols, maze.rows);
}

export function cellCenter(maze, cell) {
  const size = cellSizeFor(maze);
  return {
    x: MAZE_BOX.x + (cell.x + 0.5) * size,
    y: MAZE_BOX.y + (cell.y + 0.5) * size,
    size,
  };
}

function drawFloors(ctx, state) {
  const { maze } = state;
  const size = cellSizeFor(maze);
  for (const cell of maze.cells) {
    const key = cell.y * maze.cols + cell.x;
    const explored = state.explored.has(key);
    const checker = (cell.x + cell.y) % 2 === 0;
    ctx.fillStyle = explored
      ? (checker ? COLORS.floorSeen : COLORS.floorSeenAlt)
      : (checker ? COLORS.floorDim : COLORS.floorDimAlt);
    ctx.fillRect(MAZE_BOX.x + cell.x * size, MAZE_BOX.y + cell.y * size, size + 1, size + 1);
  }
  // The keeper's walked trail: pale dots so a wrong turn is easy to retrace.
  ctx.fillStyle = 'rgba(234,246,242,0.5)';
  for (const key of state.trail) {
    const x = key % maze.cols;
    const y = Math.floor(key / maze.cols);
    ctx.beginPath();
    ctx.arc(MAZE_BOX.x + (x + 0.5) * size, MAZE_BOX.y + (y + 0.5) * size, Math.max(2, size * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }
  // Chalk marks the player dropped with Space.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(2, size * 0.08);
  ctx.lineCap = 'round';
  for (const key of state.chalkMarks) {
    const cx = MAZE_BOX.x + ((key % maze.cols) + 0.5) * size;
    const cy = MAZE_BOX.y + (Math.floor(key / maze.cols) + 0.5) * size;
    const r = size * 0.22;
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r);
    ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r);
    ctx.stroke();
  }
}

function drawWalls(ctx, state) {
  const { maze } = state;
  const size = cellSizeFor(maze);
  const thick = Math.max(5, size * 0.24);
  ctx.lineCap = 'round';
  const segments = [];
  for (const cell of maze.cells) {
    const x = MAZE_BOX.x + cell.x * size;
    const y = MAZE_BOX.y + cell.y * size;
    if (cell.walls[0]) segments.push([x, y, x + size, y]);
    if (cell.walls[3]) segments.push([x, y, x, y + size]);
    if (cell.y === maze.rows - 1 && cell.walls[2]) segments.push([x, y + size, x + size, y + size]);
    if (cell.x === maze.cols - 1 && cell.walls[1]) segments.push([x + size, y, x + size, y + size]);
  }
  // Shadow pass, stone body, then a mossy top edge for a hint of height.
  for (const [style, width, dy] of [
    [COLORS.wallShadow, thick + 4, thick * 0.28],
    [COLORS.wall, thick, 0],
    [COLORS.wallTop, Math.max(2, thick * 0.34), -thick * 0.3],
  ]) {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of segments) {
      ctx.moveTo(x1, y1 + dy);
      ctx.lineTo(x2, y2 + dy);
    }
    ctx.stroke();
  }
}

function drawKeyIcon(ctx, cx, cy, r, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2.5, r * 0.42);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx - r * 0.45, cy - r * 0.45, r * 0.52, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.1, cy - r * 0.1);
  ctx.lineTo(cx + r * 0.85, cy + r * 0.85);
  ctx.moveTo(cx + r * 0.45, cy + r * 0.45);
  ctx.lineTo(cx + r * 0.85, cy + r * 0.2);
  ctx.moveTo(cx + r * 0.7, cy + r * 0.7);
  ctx.lineTo(cx + r * 1.05, cy + r * 0.45);
  ctx.stroke();
}

function drawItems(ctx, state, time) {
  const { maze } = state;
  const size = cellSizeFor(maze);
  const pulse = 0.85 + Math.sin(time / 280) * 0.15;
  for (const ember of maze.embers) {
    if (ember.taken) continue;
    const { x, y } = cellCenter(maze, ember.cell);
    const glow = ctx.createRadialGradient(x, y, 0, x, y, size * 0.55);
    glow.addColorStop(0, 'rgba(255,170,60,0.85)');
    glow.addColorStop(1, 'rgba(255,170,60,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x, y, size * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath(); ctx.arc(x, y, Math.max(3, size * 0.13 * pulse), 0, Math.PI * 2); ctx.fill();
  }
  for (const torch of maze.torches) {
    if (torch.taken) continue;
    const { x, y } = cellCenter(maze, torch.cell);
    ctx.strokeStyle = '#8a5a2b';
    ctx.lineWidth = Math.max(3, size * 0.12);
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y + size * 0.28); ctx.lineTo(x, y - size * 0.05); ctx.stroke();
    const flame = ctx.createRadialGradient(x, y - size * 0.22, 0, x, y - size * 0.22, size * 0.5);
    flame.addColorStop(0, 'rgba(255,214,120,0.95)');
    flame.addColorStop(0.5, 'rgba(255,130,50,0.55)');
    flame.addColorStop(1, 'rgba(255,130,50,0)');
    ctx.fillStyle = flame;
    ctx.beginPath(); ctx.arc(x, y - size * 0.22, size * 0.5, 0, Math.PI * 2); ctx.fill();
  }
  for (const key of maze.keys) {
    if (key.taken) continue;
    const { x, y } = cellCenter(maze, key.cell);
    const glow = ctx.createRadialGradient(x, y, 0, x, y, size * 0.7);
    glow.addColorStop(0, 'rgba(255,201,77,0.5)');
    glow.addColorStop(1, 'rgba(255,201,77,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x, y, size * 0.7, 0, Math.PI * 2); ctx.fill();
    drawKeyIcon(ctx, x, y - Math.sin(time / 350) * 2, size * 0.3, COLORS.gold);
  }
}

function drawGateAndExit(ctx, state, time) {
  const { maze } = state;
  const size = cellSizeFor(maze);
  if (!state.gateOpen) {
    const { x, y } = cellCenter(maze, maze.gate);
    const w = size * 0.86;
    ctx.fillStyle = '#5a3d24';
    roundedRect(ctx, x - w / 2, y - w / 2, w, w, 5);
    ctx.fill();
    ctx.strokeStyle = '#2c1c0e';
    ctx.lineWidth = 3;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(x + i * w * 0.3, y - w / 2);
      ctx.lineTo(x + i * w * 0.3, y + w / 2);
      ctx.stroke();
    }
    ctx.fillStyle = COLORS.gold;
    ctx.beginPath(); ctx.arc(x, y, size * 0.16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5a3d24';
    ctx.beginPath(); ctx.arc(x, y - size * 0.03, size * 0.06, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(x - size * 0.025, y, size * 0.05, size * 0.1);
  }
  const exit = cellCenter(maze, maze.exit);
  const pulse = 0.9 + Math.sin(time / 300) * 0.1;
  const glow = ctx.createRadialGradient(exit.x, exit.y, 0, exit.x, exit.y, size * 1.5 * pulse);
  glow.addColorStop(0, 'rgba(255,220,130,0.95)');
  glow.addColorStop(0.45, 'rgba(255,180,60,0.45)');
  glow.addColorStop(1, 'rgba(255,180,60,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(exit.x, exit.y, size * 1.5 * pulse, 0, Math.PI * 2); ctx.fill();
  // Portal ring with a bright core: the way out, readable at a glance.
  ctx.strokeStyle = COLORS.gold;
  ctx.lineWidth = Math.max(4, size * 0.14);
  ctx.beginPath(); ctx.arc(exit.x, exit.y, size * 0.36 * pulse, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#fff3cf';
  ctx.beginPath(); ctx.arc(exit.x, exit.y, size * 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = COLORS.goldDeep;
  ctx.font = `700 ${Math.max(11, size * 0.34)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('EXIT', exit.x, exit.y - size * 0.55);
}

function drawKeeper(ctx, state, time) {
  const { maze, player } = state;
  const size = cellSizeFor(maze);
  const x = MAZE_BOX.x + player.px * size;
  const y = MAZE_BOX.y + player.py * size;
  const bob = player.moving ? Math.abs(Math.sin(time / 90)) * size * 0.05 : Math.sin(time / 600) * size * 0.02;
  // Lantern light pool under the keeper.
  const pool = ctx.createRadialGradient(x, y, 0, x, y, size * 1.15);
  pool.addColorStop(0, 'rgba(255,214,140,0.5)');
  pool.addColorStop(1, 'rgba(255,214,140,0)');
  ctx.fillStyle = pool;
  ctx.beginPath(); ctx.arc(x, y, size * 1.15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(x, y + size * 0.34, size * 0.26, size * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  // Coral cloak, hood and face.
  ctx.fillStyle = COLORS.coral;
  ctx.beginPath();
  ctx.moveTo(x, y - size * 0.42 - bob);
  ctx.quadraticCurveTo(x + size * 0.34, y - size * 0.1 - bob, x + size * 0.3, y + size * 0.34);
  ctx.quadraticCurveTo(x, y + size * 0.44, x - size * 0.3, y + size * 0.34);
  ctx.quadraticCurveTo(x - size * 0.34, y - size * 0.1 - bob, x, y - size * 0.42 - bob);
  ctx.fill();
  ctx.fillStyle = '#ffe3c2';
  ctx.beginPath(); ctx.arc(x + player.face * size * 0.05, y - size * 0.2 - bob, size * 0.17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#26313d';
  ctx.beginPath(); ctx.arc(x + player.face * size * 0.11, y - size * 0.22 - bob, size * 0.035, 0, Math.PI * 2); ctx.fill();
  // The lantern itself, swung toward the facing side.
  const lx = x + player.face * size * 0.42;
  const ly = y + size * 0.08 - bob;
  ctx.strokeStyle = '#3a2a18';
  ctx.lineWidth = Math.max(2, size * 0.06);
  ctx.beginPath(); ctx.moveTo(x + player.face * size * 0.2, y - size * 0.02 - bob); ctx.lineTo(lx, ly - size * 0.14); ctx.stroke();
  ctx.fillStyle = '#ffd98a';
  roundedRect(ctx, lx - size * 0.11, ly - size * 0.14, size * 0.22, size * 0.3, 3);
  ctx.fill();
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawDarkness(ctx, state) {
  const { maze, player } = state;
  const size = cellSizeFor(maze);
  const x = MAZE_BOX.x + player.px * size;
  const y = MAZE_BOX.y + player.py * size;
  const radius = state.sight * size;
  ctx.save();
  roundedRect(ctx, MAZE_BOX.x, MAZE_BOX.y, MAZE_BOX.size, MAZE_BOX.size, 14);
  ctx.clip();
  const shade = ctx.createRadialGradient(x, y, radius * 0.35, x, y, radius);
  shade.addColorStop(0, 'rgba(3,10,18,0)');
  shade.addColorStop(0.75, 'rgba(3,10,18,0.28)');
  shade.addColorStop(1, 'rgba(3,10,18,0.62)');
  ctx.fillStyle = shade;
  ctx.fillRect(MAZE_BOX.x, MAZE_BOX.y, MAZE_BOX.size, MAZE_BOX.size);
  // A faint gold beacon over the exit so the goal is always worth finding.
  const exit = cellCenter(maze, maze.exit);
  const beacon = ctx.createRadialGradient(exit.x, exit.y, 0, exit.x, exit.y, size * 2.2);
  beacon.addColorStop(0, 'rgba(255,201,77,0.4)');
  beacon.addColorStop(1, 'rgba(255,201,77,0)');
  ctx.fillStyle = beacon;
  ctx.beginPath(); ctx.arc(exit.x, exit.y, size * 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawMinimap(ctx, state, time) {
  const { maze } = state;
  const box = { x: SIDE_BOX.x + 24, y: SIDE_BOX.y + 52, size: 356 };
  ctx.fillStyle = COLORS.ink;
  ctx.font = '700 21px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('MAP — fills as you explore', box.x, SIDE_BOX.y + 34);
  const mapped = Math.round((state.explored.size / maze.cells.length) * 100);
  ctx.fillStyle = COLORS.mint;
  ctx.textAlign = 'right';
  ctx.fillText(`${mapped}% mapped`, SIDE_BOX.x + SIDE_BOX.width - 24, SIDE_BOX.y + 34);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0d1c28';
  roundedRect(ctx, box.x - 6, box.y - 6, box.size + 12, box.size + 12, 12);
  ctx.fill();
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  const cell = box.size / Math.max(maze.cols, maze.rows);
  for (const c of maze.cells) {
    const key = c.y * maze.cols + c.x;
    if (!state.explored.has(key)) continue;
    ctx.fillStyle = (c.x + c.y) % 2 === 0 ? '#2b5a68' : '#326574';
    ctx.fillRect(box.x + c.x * cell, box.y + c.y * cell, cell + 0.5, cell + 0.5);
  }
  ctx.strokeStyle = 'rgba(159,195,201,0.75)';
  ctx.lineWidth = Math.max(1.4, cell * 0.14);
  ctx.beginPath();
  for (const c of maze.cells) {
    const key = c.y * maze.cols + c.x;
    if (!state.explored.has(key)) continue;
    const x = box.x + c.x * cell;
    const y = box.y + c.y * cell;
    if (c.walls[0]) { ctx.moveTo(x, y); ctx.lineTo(x + cell, y); }
    if (c.walls[3]) { ctx.moveTo(x, y); ctx.lineTo(x, y + cell); }
    if (c.y === maze.rows - 1 && c.walls[2]) { ctx.moveTo(x, y + cell); ctx.lineTo(x + cell, y + cell); }
    if (c.x === maze.cols - 1 && c.walls[1]) { ctx.moveTo(x + cell, y); ctx.lineTo(x + cell, y + cell); }
  }
  ctx.stroke();
  const dot = (c, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(box.x + (c.x + 0.5) * cell, box.y + (c.y + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const key of maze.keys) {
    if (!key.taken && state.explored.has(key.cell.y * maze.cols + key.cell.x)) {
      dot(key.cell, COLORS.gold, Math.max(3.5, cell * 0.3));
    }
  }
  if (!state.gateOpen && state.explored.has(maze.gate.y * maze.cols + maze.gate.x)) {
    dot(maze.gate, '#ff5d5d', Math.max(3.5, cell * 0.3));
  }
  // Exit star, always marked: the way out is worth finding.
  const ex = box.x + (maze.exit.x + 0.5) * cell;
  const ey = box.y + (maze.exit.y + 0.5) * cell;
  const r = Math.max(7, cell * 0.55) * (0.9 + Math.sin(time / 300) * 0.12);
  ctx.fillStyle = COLORS.gold;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r : r * 0.45;
    const px = ex + Math.cos(angle) * rad;
    const py = ey + Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.stroke();
  dot(state.player, '#ffffff', Math.max(4.5, cell * 0.36));
  ctx.strokeStyle = COLORS.coral;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(box.x + (state.player.x + 0.5) * cell, box.y + (state.player.y + 0.5) * cell, Math.max(6, cell * 0.48), 0, Math.PI * 2);
  ctx.stroke();
  return box;
}

function statRow(ctx, x, y, label, value, color) {
  ctx.fillStyle = COLORS.muted;
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y);
  ctx.fillStyle = color || COLORS.ink;
  ctx.font = '800 22px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(value, x + 228, y);
  ctx.textAlign = 'left';
}

function drawSidePanel(ctx, state, time) {
  panel(ctx, SIDE_BOX.x, SIDE_BOX.y, SIDE_BOX.width, SIDE_BOX.height);
  const mapBox = drawMinimap(ctx, state, time);
  const colX = mapBox.x + mapBox.size + 28;
  // Objective card beside the minimap.
  ctx.fillStyle = 'rgba(255,201,77,0.12)';
  roundedRect(ctx, colX, mapBox.y, 112, 150, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,201,77,0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = COLORS.gold;
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText('GOAL', colX + 12, mapBox.y + 26);
  ctx.fillStyle = COLORS.ink;
  ctx.font = '600 14.5px system-ui, sans-serif';
  const goalLines = state.gateOpen
    ? ['Gate open!', 'Reach the', 'gold EXIT', 'portal.']
    : ['Find the', 'gold key,', 'open the', 'gate, escape', 'through EXIT.'];
  goalLines.forEach((line, i) => ctx.fillText(line, colX + 12, mapBox.y + 52 + i * 20));
  drawKeyIcon(ctx, colX + 56, mapBox.y + 196, 17, state.keysHeld > 0 ? COLORS.gold : '#5d707c');
  ctx.fillStyle = COLORS.ink;
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`KEY ${state.keysHeld}/${state.maze.spec.keys}`, colX + 56, mapBox.y + 240);
  ctx.fillStyle = COLORS.muted;
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText(state.gateOpen ? 'gate open' : 'gate locked', colX + 56, mapBox.y + 262);
  ctx.textAlign = 'left';

  const y0 = mapBox.y + mapBox.size + 46;
  statRow(ctx, SIDE_BOX.x + 24, y0, 'TIME', formatTime(state.elapsed), COLORS.gold);
  statRow(ctx, SIDE_BOX.x + 268, y0, 'PAR', formatTime(state.maze.spec.parSeconds));
  statRow(ctx, SIDE_BOX.x + 24, y0 + 38, 'STEPS', String(state.steps));
  statRow(ctx, SIDE_BOX.x + 268, y0 + 38, 'SCORE', String(state.score), COLORS.mint);
  statRow(ctx, SIDE_BOX.x + 24, y0 + 76, 'EMBERS', `${state.embersGot}/${state.maze.embers.length}`, '#ffb35c');
  statRow(ctx, SIDE_BOX.x + 268, y0 + 76, 'WRONG TURNS', String(state.backtracks), COLORS.coral);

  // Stamina: every step costs a little, embers refill it. Empty = slow.
  const barY = y0 + 96;
  ctx.fillStyle = COLORS.muted;
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('LANTERN OIL', SIDE_BOX.x + 24, barY + 4);
  ctx.fillStyle = '#0d1c28';
  roundedRect(ctx, SIDE_BOX.x + 150, barY - 12, 330, 17, 8);
  ctx.fill();
  const frac = Math.max(0, Math.min(1, state.stamina / 100));
  ctx.fillStyle = frac > 0.3 ? '#ffb35c' : '#ff5d5d';
  if (frac > 0.02) {
    roundedRect(ctx, SIDE_BOX.x + 152, barY - 10, 326 * frac, 13, 6);
    ctx.fill();
  }

  const toolY = barY + 44;
  ctx.fillStyle = COLORS.ink;
  ctx.font = '700 16.5px system-ui, sans-serif';
  ctx.fillText(`✕ Chalk marks  [Space]   × ${state.chalk}`, SIDE_BOX.x + 24, toolY);
  ctx.fillText(`✦ Flare reveals map  [F]   × ${state.flares}`, SIDE_BOX.x + 268, toolY);
  ctx.fillStyle = COLORS.muted;
  ctx.font = '600 14.5px system-ui, sans-serif';
  ctx.fillText('Move: WASD / arrows / click a path   ·   R restart   ·   M mute', SIDE_BOX.x + 24, toolY + 28);
}

function drawHeader(ctx, state) {
  ctx.fillStyle = COLORS.ink;
  ctx.font = '900 38px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('LUMEN HOLLOW', 24, 54);
  ctx.fillStyle = COLORS.gold;
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillText(`Level ${state.level} — ${state.maze.cols}×${state.maze.rows} maze`, 360, 52);
  ctx.fillStyle = COLORS.muted;
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`total score ${state.totalScore}`, VIEW.width - 24, 52);
  ctx.textAlign = 'left';
}

function drawMessage(ctx, state, time) {
  if (!state.message || time > state.messageUntil) return;
  ctx.font = '800 24px system-ui, sans-serif';
  const w = ctx.measureText(state.message).width + 56;
  const x = MAZE_BOX.x + (MAZE_BOX.size - w) / 2;
  const y = MAZE_BOX.y + MAZE_BOX.size - 74;
  ctx.fillStyle = 'rgba(8,20,30,0.88)';
  roundedRect(ctx, x, y, w, 52, 26);
  ctx.fill();
  ctx.strokeStyle = COLORS.gold;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = COLORS.ink;
  ctx.textAlign = 'center';
  ctx.fillText(state.message, MAZE_BOX.x + MAZE_BOX.size / 2, y + 35);
  ctx.textAlign = 'left';
}

function overlayCard(ctx, title, lines, accent) {
  ctx.fillStyle = 'rgba(4,12,20,0.62)';
  ctx.fillRect(MAZE_BOX.x, MAZE_BOX.y, MAZE_BOX.size, MAZE_BOX.size);
  const w = 560;
  const h = 120 + lines.length * 34;
  const x = MAZE_BOX.x + (MAZE_BOX.size - w) / 2;
  const y = MAZE_BOX.y + (MAZE_BOX.size - h) / 2;
  ctx.fillStyle = 'rgba(13,30,43,0.96)';
  roundedRect(ctx, x, y, w, h, 22);
  ctx.fill();
  ctx.strokeStyle = accent || COLORS.gold;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = accent || COLORS.gold;
  ctx.font = '900 46px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, x + w / 2, y + 72);
  ctx.fillStyle = COLORS.ink;
  ctx.font = '600 21px system-ui, sans-serif';
  lines.forEach((line, i) => ctx.fillText(line, x + w / 2, y + 122 + i * 34));
  ctx.textAlign = 'left';
}

export function drawGame(ctx, state, time) {
  ctx.fillStyle = COLORS.night;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawHeader(ctx, state);
  panel(ctx, MAZE_BOX.x - 8, MAZE_BOX.y - 8, MAZE_BOX.size + 16, MAZE_BOX.size + 16);
  ctx.save();
  roundedRect(ctx, MAZE_BOX.x, MAZE_BOX.y, MAZE_BOX.size, MAZE_BOX.size, 14);
  ctx.clip();
  drawFloors(ctx, state);
  drawItems(ctx, state, time);
  drawWalls(ctx, state);
  drawGateAndExit(ctx, state, time);
  drawKeeper(ctx, state, time);
  ctx.restore();
  drawDarkness(ctx, state);
  drawSidePanel(ctx, state, time);
  drawMessage(ctx, state, time);
  if (state.screen === 'title') {
    overlayCard(ctx, 'LUMEN HOLLOW', [
      'You are the lantern keeper of a moonlit maze.',
      'Find the gold key, open the gate, escape through EXIT.',
      'Your map fills in as you explore — wrong turns cost oil.',
      '',
      'WASD / arrows / click to move · Space chalk · F flare',
      'Press ENTER or click to begin',
    ]);
  } else if (state.screen === 'win') {
    const stars = '★'.repeat(state.stars) + '☆'.repeat(3 - state.stars);
    overlayCard(ctx, 'YOU ESCAPED!', [
      stars,
      `Time ${formatTime(state.elapsed)}  ·  par ${formatTime(state.maze.spec.parSeconds)}`,
      `Steps ${state.steps}  ·  shortest route ${state.maze.solutionLength}`,
      `Embers ${state.embersGot}/${state.maze.embers.length}  ·  wrong turns ${state.backtracks}`,
      `Level score ${state.score}  ·  total ${state.totalScore}`,
      '',
      `Press ENTER for level ${state.level + 1} — a bigger maze`,
    ], COLORS.mint);
  } else if (state.screen === 'paused') {
    overlayCard(ctx, 'PAUSED', ['Press P or Esc to keep exploring.'], COLORS.muted);
  }
}

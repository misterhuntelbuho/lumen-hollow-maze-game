// Keyboard and mouse input for Lumen Hollow. Held directions queue up so
// movement answers at once; a click asks the game to walk a found path.

const KEY_TO_DIR = {
  ArrowUp: { x: 0, y: -1 }, KeyW: { x: 0, y: -1 },
  ArrowRight: { x: 1, y: 0 }, KeyD: { x: 1, y: 0 },
  ArrowDown: { x: 0, y: 1 }, KeyS: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 }, KeyA: { x: -1, y: 0 },
};

export function createInput(canvas, handlers) {
  const held = [];
  const state = { held, pointer: null };

  function pressDir(dir) {
    const index = held.findIndex((d) => d.x === dir.x && d.y === dir.y);
    if (index >= 0) held.splice(index, 1);
    held.push(dir);
    handlers.onDirection(dir);
  }

  function releaseDir(dir) {
    const index = held.findIndex((d) => d.x === dir.x && d.y === dir.y);
    if (index >= 0) held.splice(index, 1);
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat && !KEY_TO_DIR[event.code]) return;
    const dir = KEY_TO_DIR[event.code];
    if (dir) {
      event.preventDefault();
      if (!event.repeat) pressDir(dir);
      return;
    }
    if (event.code === 'Space') { event.preventDefault(); handlers.onChalk(); }
    else if (event.code === 'KeyF') handlers.onFlare();
    else if (event.code === 'KeyM') handlers.onMute();
    else if (event.code === 'KeyR') handlers.onRestart();
    else if (event.code === 'Enter' || event.code === 'NumpadEnter') handlers.onConfirm();
    else if (event.code === 'KeyP' || event.code === 'Escape') handlers.onPause();
  });

  window.addEventListener('keyup', (event) => {
    const dir = KEY_TO_DIR[event.code];
    if (dir) releaseDir(dir);
  });

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  canvas.addEventListener('pointerdown', (event) => {
    const point = canvasPoint(event);
    state.pointer = point;
    handlers.onClick(point.x, point.y);
  });
  canvas.addEventListener('pointermove', (event) => {
    state.pointer = canvasPoint(event);
  });

  return state;
}

export function currentDirection(input) {
  return input.held.length > 0 ? input.held[input.held.length - 1] : null;
}

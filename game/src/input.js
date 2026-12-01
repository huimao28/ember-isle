// Keyboard and mouse, read once per frame. Movement is a held direction; actions are
// one-shot flags the main loop consumes (space/click to use, 1-5 to craft, F to eat,
// P or Escape to pause, Enter/Space to confirm on the menus).
export const ACTION_USE = 1 << 0;
export const ACTION_EAT = 1 << 1;
export const ACTION_PAUSE = 1 << 2;
export const ACTION_CONFIRM = 1 << 3;
export const ACTION_RESTART = 1 << 4;

const CRAFT_KEYS = ['1', '2', '3', '4', '5'];

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let craftKey = null;
  let mouse = { x: 0, y: 0, clicked: false, worldX: 0, worldY: 0 };

  function onKeyDown(event) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) event.preventDefault();
    if (event.repeat) return;
    keys.add(event.key.length === 1 ? event.key.toLowerCase() : event.key);
    if (event.key === ' ') actions |= ACTION_USE | ACTION_CONFIRM;
    if (event.key === 'f' || event.key === 'F') actions |= ACTION_EAT;
    if (event.key === 'p' || event.key === 'P' || event.key === 'Escape') actions |= ACTION_PAUSE;
    if (event.key === 'Enter') actions |= ACTION_CONFIRM;
    if (event.key === 'r' || event.key === 'R') actions |= ACTION_RESTART;
    if (CRAFT_KEYS.includes(event.key)) craftKey = event.key;
  }

  function onKeyUp(event) {
    keys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key);
  }

  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
  }

  function onMouseDown(event) {
    onMouseMove(event);
    mouse.clicked = true;
    actions |= ACTION_USE | ACTION_CONFIRM;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);

  return {
    // Held movement direction, normalised, in screen space (y down).
    direction() {
      let x = 0;
      let y = 0;
      if (keys.has('a') || keys.has('ArrowLeft')) x -= 1;
      if (keys.has('d') || keys.has('ArrowRight')) x += 1;
      if (keys.has('w') || keys.has('ArrowUp')) y -= 1;
      if (keys.has('s') || keys.has('ArrowDown')) y += 1;
      if (x !== 0 && y !== 0) {
        const len = Math.hypot(x, y);
        x /= len;
        y /= len;
      }
      return { x, y };
    },
    // One-shot actions since the last call, plus the mouse state.
    take() {
      const taken = { actions, craftKey, mouse: { ...mouse } };
      actions = 0;
      craftKey = null;
      mouse.clicked = false;
      return taken;
    },
    mousePosition() {
      return { x: mouse.x, y: mouse.y };
    },
  };
}

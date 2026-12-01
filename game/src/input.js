// Keyboard and mouse, translated into one plain state object the world reads
// each fixed step: held movement, the aim point, firing, and edge-triggered
// actions (dash, bomb, colour switches, pause, confirm). Edge actions are
// queued on keydown and drained by consume() so a tap between two steps is
// never lost, and controls answer in the same frame they are pressed.

const MOVE_KEYS = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
};

export function createInput(canvas, viewW, viewH) {
  const held = new Set();
  const pressed = new Set();
  const state = {
    moveX: 0,
    moveY: 0,
    aimX: viewW / 2,
    aimY: viewH / 3,
    firing: false,
    mouseSeen: false,
  };
  let wheelSteps = 0;

  function toView(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = viewW / rect.width;
    const scaleY = viewH / rect.height;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }

  function onKeyDown(event) {
    if (MOVE_KEYS[event.code] || event.code === 'Space') event.preventDefault();
    if (!event.repeat) {
      pressed.add(event.code);
      if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') pressed.add('Dash');
      if (event.code === 'Enter' || event.code === 'NumpadEnter') pressed.add('Confirm');
    }
    held.add(event.code);
  }

  function onKeyUp(event) {
    held.delete(event.code);
  }

  function onMouseMove(event) {
    const p = toView(event);
    state.aimX = p.x;
    state.aimY = p.y;
    state.mouseSeen = true;
  }

  function onMouseDown(event) {
    onMouseMove(event);
    if (event.button === 0) {
      state.firing = true;
      pressed.add('Confirm');
    }
    if (event.button === 2) pressed.add('CycleNext');
    event.preventDefault();
  }

  function onMouseUp(event) {
    if (event.button === 0) state.firing = false;
  }

  function onWheel(event) {
    wheelSteps += event.deltaY > 0 ? 1 : -1;
    event.preventDefault();
  }

  function onContextMenu(event) {
    event.preventDefault();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('blur', () => {
    held.clear();
    state.firing = false;
  });

  return {
    state,
    /** Refresh held movement; call once per fixed step before reading. */
    poll() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const dir = MOVE_KEYS[code];
        if (dir === 'left') x -= 1;
        if (dir === 'right') x += 1;
        if (dir === 'up') y -= 1;
        if (dir === 'down') y += 1;
      }
      const len = Math.hypot(x, y);
      state.moveX = len > 0 ? x / len : 0;
      state.moveY = len > 0 ? y / len : 0;
      state.firing = state.firing || held.has('Space');
      if (!held.has('Space') && !mouseDownHeld()) state.firing = false;
      return state;
    },
    /** True once per physical press of a code or named action. */
    consume(code) {
      if (!pressed.has(code)) return false;
      pressed.delete(code);
      return true;
    },
    /** Net mouse-wheel steps since the last call (colour cycling). */
    takeWheel() {
      const steps = wheelSteps;
      wheelSteps = 0;
      return steps;
    },
    /** Test hook: pretend a key was tapped. Used by the headless playtest. */
    tap(code) {
      pressed.add(code);
      if (code === 'ShiftLeft') pressed.add('Dash');
      if (code === 'Enter') pressed.add('Confirm');
    },
  };

  function mouseDownHeld() {
    return state.firing && state.mouseSeen;
  }
}

// Keyboard (plus click-to-confirm on the title screen). One job: turn keys
// into the actions main.js reads each frame, with edge-triggered presses.
const KEYMAP = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Enter: 'confirm',
  Space: 'confirm',
  KeyP: 'pause',
  Escape: 'pause',
  KeyR: 'restart',
  KeyM: 'mute',
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  function onKeyDown(event) {
    const action = KEYMAP[event.code];
    if (!action) return;
    if (['up', 'down', 'left', 'right', 'confirm'].includes(action)) event.preventDefault();
    if (!held.has(action)) pressed.add(action);
    held.add(action);
  }
  function onKeyUp(event) {
    const action = KEYMAP[event.code];
    if (action) held.delete(action);
  }
  function onClick() {
    pressed.add('confirm');
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('click', onClick);

  /** Driving input for this frame: throttle / brake / steer -1..1. */
  function drive() {
    return {
      throttle: held.has('up') ? 1 : 0,
      brake: held.has('down') ? 1 : 0,
      steer: (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0),
    };
  }
  /** True once for a key pressed since the last frame. */
  function wasPressed(action) {
    return pressed.has(action);
  }
  /** Call at the end of each frame so presses do not repeat. */
  function endFrame() {
    pressed.clear();
  }
  return { drive, wasPressed, endFrame };
}

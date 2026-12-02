// Keyboard and mouse: arrows/WASD to drive, P or Esc to pause, Enter to
// confirm, M to mute. The mouse drives the on-screen buttons (start, pause,
// restart) and the canvas reports clicks back to the game as button hits.
import { KEYS } from './config.js';

export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_MUTE = 'mute';

export function createInput(canvas) {
  const down = new Set();
  const pressed = new Set();
  let pointer = { x: 0, y: 0, clicked: false, downPos: null };

  function isKey(code, list) {
    return list.includes(code);
  }

  function onKeyDown(event) {
    if (isKey(event.code, [...KEYS.up, ...KEYS.down, ...KEYS.left, ...KEYS.right, 'Space'])) {
      event.preventDefault();
    }
    if (!event.repeat) pressed.add(event.code);
    down.add(event.code);
  }
  function onKeyUp(event) {
    down.delete(event.code);
  }
  function onPointerMove(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = (event.clientX - rect.left) * (canvas.width / rect.width);
    pointer.y = (event.clientY - rect.top) * (canvas.height / rect.height);
  }
  function onPointerDown(event) {
    onPointerMove(event);
    pointer.clicked = true;
    pointer.downPos = { x: pointer.x, y: pointer.y };
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);

  return {
    /** -1 left, 0 straight, 1 right (or the same from A/D). */
    steer() {
      const left = KEYS.left.some((c) => down.has(c)) ? 1 : 0;
      const right = KEYS.right.some((c) => down.has(c)) ? 1 : 0;
      return right - left;
    },
    throttle() {
      return KEYS.up.some((c) => down.has(c)) ? 1 : 0;
    },
    brake() {
      return KEYS.down.some((c) => down.has(c));
    },
    /** True once for each fresh press of any confirm key. */
    confirmPressed() {
      return KEYS.confirm.some((c) => pressed.has(c));
    },
    pausePressed() {
      return KEYS.pause.some((c) => pressed.has(c));
    },
    mutePressed() {
      return pressed.has('KeyM');
    },
    /** Pointer state in canvas pixels; `clicked` is true once per click. */
    pointer() {
      return pointer;
    },
    /** Call at the end of each frame: one-shot presses clear. */
    endFrame() {
      pressed.clear();
      pointer.clicked = false;
    },
  };
}

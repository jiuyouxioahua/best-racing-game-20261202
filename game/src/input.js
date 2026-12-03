// Keyboard and mouse input: arrows or WASD to drive, Space for the handbrake,
// P to pause, Enter or a click to confirm, M to mute. The game also reads
// clicks on its own buttons, so menus work with a mouse alone.

/** Action bits the game loop reads once a frame. */
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

/** Make the input state for a canvas: keys held, actions queued, clicks. */
export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let click = null;

  function onKeyDown(event) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    keys.add(event.key.toLowerCase());
    if (event.key === 'Enter' || event.key === ' ') actions |= ACTION_CONFIRM;
    if (event.key === 'p' || event.key === 'P' || event.key === 'Escape') actions |= ACTION_PAUSE;
    if (event.key === 'm' || event.key === 'M') actions |= ACTION_MUTE;
  }

  function onKeyUp(event) {
    keys.delete(event.key.toLowerCase());
  }

  function onClick(event) {
    const rect = canvas.getBoundingClientRect();
    click = {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('click', onClick);

  /** Steering in [-1, 1]: left is negative, from keys held this frame. */
  function steer() {
    const left = keys.has('arrowleft') || keys.has('a');
    const right = keys.has('arrowright') || keys.has('d');
    return (right ? 1 : 0) - (left ? 1 : 0);
  }

  /** Driving input for one step: throttle, brake, steering, handbrake. */
  function drive() {
    const up = keys.has('arrowup') || keys.has('w');
    const down = keys.has('arrowdown') || keys.has('s');
    return {
      throttle: up ? 1 : 0,
      brake: down ? 1 : 0,
      steer: steer(),
      handbrake: keys.has(' '),
    };
  }

  /** Actions queued since the last read, then cleared. */
  function takeActions() {
    const taken = actions;
    actions = 0;
    return taken;
  }

  /** The latest click in playfield coordinates, then cleared. */
  function takeClick() {
    const taken = click;
    click = null;
    return taken;
  }

  return { drive, takeActions, takeClick };
}

// Keyboard + mouse input. Only input lives here: no gameplay rules,
// no state beyond which keys are held and which were just pressed.
// Edge-triggered `pressed()` is consumed once per fixed step.

export function createInput() {
  const held = new Set();
  const justPressed = new Set();
  let mouseDown = false;
  let mouseJustPressed = false;

  function onKeyDown(e) {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
    if (!e.repeat) justPressed.add(k);
    held.add(k);
  }
  function onKeyUp(e) {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    held.delete(k);
  }
  function onMouseDown() { if (!mouseDown) mouseJustPressed = true; mouseDown = true; }
  function onMouseUp() { mouseDown = false; }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  return {
    // held state, read every step
    isDown(key) { return held.has(key); },
    // edge-triggered: true only on the step right after the press
    pressed(key) { return justPressed.has(key); },
    mousePressed() { return mouseJustPressed; },
    mouseHeld() { return mouseDown; },
    // movement vector in camera space, normalised
    moveVector() {
      let x = 0, z = 0;
      if (held.has('w') || held.has('ArrowUp')) z -= 1;
      if (held.has('s') || held.has('ArrowDown')) z += 1;
      if (held.has('a') || held.has('ArrowLeft')) x -= 1;
      if (held.has('d') || held.has('ArrowRight')) x += 1;
      const len = Math.hypot(x, z);
      if (len > 0) { x /= len; z /= len; }
      return { x, z };
    },
    sprinting() { return held.has('Shift'); },
    // call once per fixed step, after the game has read the presses
    endStep() { justPressed.clear(); mouseJustPressed = false; },
  };
}

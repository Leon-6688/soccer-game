// Backyard Strikers — input.js
// One shared input state for keyboard and mouse. The game reads plain
// booleans (up/down/left/right, sprint, shoot, pass, tackle) and the
// edge-triggered flags (passPressed, tacklePressed, clicked) are consumed
// by whoever acts on them, so a single press never fires twice.

export function createInput() {
  return {
    up: false,
    down: false,
    left: false,
    right: false,
    sprint: false,
    shoot: false, // held: charging a shot
    passPressed: false, // edge: pressed this frame
    tacklePressed: false, // edge: pressed this frame
    mouseX: 640,
    mouseY: 360,
    clicked: false, // edge: mouse pressed this frame
    anyKey: false, // edge: any key pressed this frame
  };
}

const KEYMAP = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ShiftLeft: 'sprint',
  ShiftRight: 'sprint',
  Space: 'shoot',
};

export function attachInput(input, canvas, onKey) {
  const down = (e) => {
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    const field = KEYMAP[e.code];
    if (field) input[field] = true;
    if (e.code === 'KeyX' && !e.repeat) input.passPressed = true;
    if (e.code === 'KeyC' && !e.repeat) input.tacklePressed = true;
    if (e.code === 'KeyM' && !e.repeat && onKey) onKey('mute');
    if (e.code === 'KeyR' && !e.repeat && onKey) onKey('restart');
    if (e.code === 'Enter' && !e.repeat && onKey) onKey('confirm');
    if (e.code === 'Escape' && !e.repeat && onKey) onKey('escape');
    if (!e.repeat) input.anyKey = true;
  };
  const up = (e) => {
    const field = KEYMAP[e.code];
    if (field) input[field] = false;
  };
  const mouseMove = (e) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    input.mouseX = (e.clientX - rect.left) * scaleX;
    input.mouseY = (e.clientY - rect.top) * scaleY;
  };
  const mouseDown = (e) => {
    mouseMove(e);
    input.clicked = true;
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  canvas.addEventListener('mousemove', mouseMove);
  canvas.addEventListener('mousedown', mouseDown);
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
    canvas.removeEventListener('mousemove', mouseMove);
    canvas.removeEventListener('mousedown', mouseDown);
  };
}

// Clear every edge flag at the end of a frame, after the game has read them.
export function endFrameInput(input) {
  input.passPressed = false;
  input.tacklePressed = false;
  input.clicked = false;
  input.anyKey = false;
}

// Backyard Strikers — main.js
// The game loop and the screens: menu, match, penalty shootout. It wires
// input to the match and shootout modules, asks the renderer to draw, and
// keeps a steady clock. Nothing here knows how a player moves or how a
// goal is scored — that lives in match.js, penalty.js and physics.js.

import { CANVAS_W, CANVAS_H } from './config.js';
import { createInput, attachInput, endFrameInput } from './input.js';
import { createMatch, startKickoff, updateMatch, MATCH_PHASE } from './match.js';
import { createShootout, updateShootout, PENALTY_PHASE } from './penalty.js';
import { drawMenu, drawMatch, drawShootout } from './render.js';
import { initAudio, playClick, toggleMute, isMuted } from './audio.js';
import { parseShot, stageScene } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = CANVAS_W;
canvas.height = CANVAS_H;

const input = createInput();
const state = {
  screen: 'menu', // 'menu' | 'match' | 'penalty'
  match: null,
  shoot: null,
  menuButtons: null,
  time: 0,
  muted: false,
  shot: parseShot(),
};

// A ?shot= URL stages a fixed scene and freezes it there, for screenshots.
// The game still renders every frame, so the shot shows the live canvas.
const staged = state.shot ? stageScene(state.shot) : null;
if (staged) {
  state.screen = staged.screen;
  state.match = staged.match || null;
  state.shoot = staged.shoot || null;
}

function newMatch() {
  state.match = createMatch();
  startKickoff(state.match, 'home');
  state.screen = 'match';
}

function newShootout() {
  state.shoot = createShootout();
  state.screen = 'penalty';
}

function backToMenu() {
  state.screen = 'menu';
  state.match = null;
  state.shoot = null;
}

attachInput(input, canvas, (action) => {
  initAudio();
  if (action === 'mute') {
    state.muted = toggleMute();
  } else if (action === 'restart') {
    if (state.screen === 'match') newMatch();
    else if (state.screen === 'penalty') newShootout();
  } else if (action === 'escape') {
    if (state.screen !== 'menu') backToMenu();
  } else if (action === 'confirm') {
    if (state.screen === 'menu') newMatch();
  }
});

canvas.addEventListener('mousedown', () => initAudio());
window.addEventListener('keydown', (e) => {
  initAudio();
  if (state.screen === 'menu' && !staged) {
    if (e.code === 'Digit1') newMatch();
    if (e.code === 'Digit2') newShootout();
  }
});

function handleMenuClick() {
  if (!input.clicked || !state.menuButtons) return;
  const { match, penalty } = state.menuButtons;
  const inside = (b) =>
    input.mouseX >= b.x && input.mouseX <= b.x + b.w && input.mouseY >= b.y && input.mouseY <= b.y + b.h;
  if (inside(match)) {
    playClick();
    newMatch();
  } else if (inside(penalty)) {
    playClick();
    newShootout();
  }
}

function handleEndClick() {
  if (!input.clicked) return;
  if (state.screen === 'match' && state.match && state.match.phase === MATCH_PHASE.FULLTIME) {
    playClick();
    newMatch();
  } else if (state.screen === 'penalty' && state.shoot && state.shoot.phase === PENALTY_PHASE.DONE) {
    playClick();
    newShootout();
  }
}

// A debug handle for automated playtests: the live game state, read-only
// in practice, so a test can watch the match and drive it like a player.
window.__strikers = state;

let last = performance.now();

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  state.time += dt;

  if (staged) {
    // Frozen scene: draw it, advance nothing.
    if (state.screen === 'match' && state.match) drawMatch(ctx, state.match, state.time);
    else if (state.screen === 'penalty' && state.shoot) drawShootout(ctx, state.shoot, input, state.time);
    else state.menuButtons = drawMenu(ctx, input, state.time, state.muted);
    requestAnimationFrame(frame);
    return;
  }

  if (state.screen === 'menu') {
    handleMenuClick();
    state.menuButtons = drawMenu(ctx, input, state.time, state.muted);
  } else if (state.screen === 'match' && state.match) {
    updateMatch(state.match, input, dt);
    drawMatch(ctx, state.match, state.time);
    handleEndClick();
  } else if (state.screen === 'penalty' && state.shoot) {
    updateShootout(state.shoot, input, dt);
    drawShootout(ctx, state.shoot, input, state.time);
    handleEndClick();
  }

  endFrameInput(input);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

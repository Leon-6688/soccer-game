// Backyard Strikers — penalty.js
// The penalty shootout: five kicks each, alternating. When you shoot, aim
// with the mouse inside the goal and click — the keeper reads your aim and
// dives, sometimes wrong. When you keep, the striker picks a corner and
// you dive with the mouse. Sudden death settles a tie after five rounds.

import { PITCH, PENALTY_ROUNDS } from './config.js';
import { clamp } from './physics.js';
import { playCheer, playGoalHorn, playGroan, playKick, playWhistle } from './audio.js';

export const PENALTY_PHASE = {
  AIM: 'aim', // human shooting, choosing a spot
  BALL: 'ball', // the shot is flying
  KEEP: 'keep', // human keeping, waiting for the AI shot
  KEEP_BALL: 'keep_ball', // the AI shot is flying
  ROUND_END: 'round_end',
  DONE: 'done',
};

function goalBox() {
  return {
    x: PITCH.x + PITCH.w - 4,
    y: PITCH.y + PITCH.h / 2 - 62,
    w: 8,
    h: 124,
  };
}

export function createShootout() {
  return {
    round: 1, // 1..5, then sudden death
    suddenDeath: false,
    homeKicks: 0,
    awayKicks: 0,
    homeGoals: 0,
    awayGoals: 0,
    homeResults: [], // 'goal' | 'miss', in kick order
    awayResults: [],
    phase: PENALTY_PHASE.AIM,
    phaseTimer: 0,
    aim: { x: PITCH.x + PITCH.w - 30, y: PITCH.y + PITCH.h / 2 },
    keeper: { x: PITCH.x + PITCH.w - 40, y: PITCH.y + PITCH.h / 2, dive: 0, diveDir: 0 },
    striker: { x: PITCH.x + PITCH.w - 260, y: PITCH.y + PITCH.h / 2 },
    ball: { x: PITCH.x + PITCH.w - 240, y: PITCH.y + PITCH.h / 2, z: 0, vx: 0, vy: 0, vz: 0 },
    result: '', // text for the banner: 'GOAL!', 'SAVED!', 'WIDE!'
    scorer: '',
    winner: '',
    aiTarget: null,
    cheering: 0,
  };
}

// The keeper (AI) picks a dive: it reads the aim with error, so a shot into
// a corner beats it more often than one down the middle.
function aiKeeperDive(shoot) {
  const { aim } = shoot;
  const cy = PITCH.y + PITCH.h / 2;
  const readError = 46;
  const readY = aim.y + (Math.random() - 0.5) * readError * 2;
  const strength = Math.min(1, Math.abs(aim.y - cy) / 62); // corners are harder to reach
  const dives = Math.random() < 0.55 + strength * 0.3;
  if (!dives) return null;
  return { y: readY, delay: 0.12 + Math.random() * 0.1 };
}

export function shootPenalty(shoot) {
  const cy = PITCH.y + PITCH.h / 2;
  const { aim } = shoot;
  const inMouth = Math.abs(aim.y - cy) <= 62;
  const onTarget = inMouth && aim.x >= PITCH.x + PITCH.w - 60;
  const dive = aiKeeperDive(shoot);
  shoot.keeper.diveDir = 0;
  shoot.keeper.dive = 0;

  // The ball flies from the spot toward the aim point.
  const dx = aim.x - shoot.ball.x;
  const dy = aim.y - shoot.ball.y;
  const d = Math.hypot(dx, dy);
  const speed = 780;
  shoot.ball.vx = (dx / d) * speed;
  shoot.ball.vy = (dy / d) * speed;
  shoot.ball.vz = 60;
  shoot.phase = PENALTY_PHASE.BALL;
  shoot.phaseTimer = 0.45;
  playKick(0.9);

  // Decide the outcome now; the animation just plays it out.
  let saved = false;
  if (dive) {
    const reach = 58 + Math.random() * 26;
    saved = onTarget && Math.abs(dive.y - aim.y) < reach * 0.62;
    shoot.keeper.dive = 0.5;
    shoot.keeper.diveDir = Math.atan2(dive.y - shoot.keeper.y, 0);
    shoot.keeper.diveTargetY = dive.y;
  }
  shoot.pending = { scored: onTarget && !saved, saved: onTarget && saved, wide: !onTarget };
}

export function aiShootPenalty(shoot) {
  const cy = PITCH.y + PITCH.h / 2;
  const corner = Math.random() < 0.5 ? -1 : 1;
  const target = {
    x: PITCH.x + PITCH.w - 8,
    y: cy + corner * (34 + Math.random() * 24),
  };
  shoot.aiTarget = target;
  const dx = target.x - shoot.ball.x;
  const dy = target.y - shoot.ball.y;
  const d = Math.hypot(dx, dy);
  const speed = 760;
  shoot.ball.vx = (dx / d) * speed;
  shoot.ball.vy = (dy / d) * speed;
  shoot.ball.vz = 50;
  shoot.phase = PENALTY_PHASE.KEEP_BALL;
  shoot.phaseTimer = 0.45;
  playKick(0.85);
  // The human keeper saves it only if they dived to the right side.
  const keeperY = shoot.keeper.y;
  const saved = Math.abs(keeperY - target.y) < 52 && shoot.keeper.dive > 0;
  shoot.pending = { scored: !saved, saved, wide: false };
}

function finishKick(shoot) {
  const p = shoot.pending;
  if (p.scored) {
    shoot.result = 'GOAL!';
    shoot.cheering = 1;
    if (shoot.phase === PENALTY_PHASE.BALL) {
      shoot.homeGoals += 1;
      shoot.homeResults.push('goal');
    } else {
      shoot.awayGoals += 1;
      shoot.awayResults.push('goal');
    }
    playCheer();
    playGoalHorn();
  } else if (p.saved) {
    shoot.result = 'SAVED!';
    shoot.cheering = 0.4;
    if (shoot.phase === PENALTY_PHASE.BALL) shoot.homeResults.push('miss');
    else shoot.awayResults.push('miss');
    playGroan();
  } else {
    shoot.result = 'WIDE!';
    if (shoot.phase === PENALTY_PHASE.BALL) shoot.homeResults.push('miss');
    else shoot.awayResults.push('miss');
    playGroan();
  }
  if (shoot.phase === PENALTY_PHASE.BALL) shoot.homeKicks += 1;
  else shoot.awayKicks += 1;
  shoot.phase = PENALTY_PHASE.ROUND_END;
  shoot.phaseTimer = 1.6;
}

function nextTurn(shoot) {
  // Count kicks: home shoots on odd turns, away on even turns.
  const homeDone = shoot.homeKicks >= PENALTY_ROUNDS;
  const awayDone = shoot.awayKicks >= PENALTY_ROUNDS;
  const homeLeft = Math.max(0, PENALTY_ROUNDS - shoot.homeKicks);
  const awayLeft = Math.max(0, PENALTY_ROUNDS - shoot.awayKicks);
  const decided =
    shoot.homeGoals > shoot.awayGoals + awayLeft ||
    shoot.awayGoals > shoot.homeGoals + homeLeft ||
    (homeDone && awayDone && shoot.homeGoals !== shoot.awayGoals);
  if (decided || (homeDone && awayDone && shoot.homeGoals === shoot.awayGoals && !shoot.suddenDeath)) {
    if (homeDone && awayDone && shoot.homeGoals === shoot.awayGoals) {
      shoot.suddenDeath = true;
    }
  }
  if (shoot.suddenDeath && shoot.homeKicks === shoot.awayKicks && shoot.homeGoals !== shoot.awayGoals) {
    endShootout(shoot);
    return;
  }
  if (decided && !shoot.suddenDeath) {
    endShootout(shoot);
    return;
  }
  if (homeDone && awayDone && shoot.homeGoals === shoot.awayGoals && shoot.suddenDeath) {
    // Sudden death continues: next pair of kicks.
  }
  resetForKick(shoot);
}

function endShootout(shoot) {
  shoot.phase = PENALTY_PHASE.DONE;
  shoot.winner =
    shoot.homeGoals > shoot.awayGoals ? 'Azure FC win the shootout!' : 'Crimson Rovers win the shootout!';
  playWhistle('fulltime');
}

function resetForKick(shoot) {
  const cy = PITCH.y + PITCH.h / 2;
  shoot.ball = { x: PITCH.x + PITCH.w - 240, y: cy, z: 0, vx: 0, vy: 0, vz: 0 };
  shoot.keeper = { x: PITCH.x + PITCH.w - 40, y: cy, dive: 0, diveDir: 0 };
  shoot.striker = { x: PITCH.x + PITCH.w - 260, y: cy };
  shoot.result = '';
  shoot.pending = null;
  shoot.aiTarget = null;
  // Home shoots first in each pair; after the home kick the away kick follows.
  shoot.phase = shoot.homeKicks <= shoot.awayKicks ? PENALTY_PHASE.AIM : PENALTY_PHASE.KEEP;
  if (shoot.phase === PENALTY_PHASE.KEEP) {
    // The AI striker steps up after a beat.
    shoot.phaseTimer = 0.9;
  }
}

export function updateShootout(shoot, input, dt) {
  shoot.cheering = Math.max(0, shoot.cheering - dt * 0.3);

  if (shoot.phase === PENALTY_PHASE.AIM) {
    // Aim with the mouse: the reticle follows the pointer, clamped to the goal.
    const cy = PITCH.y + PITCH.h / 2;
    shoot.aim.x = clamp(input.mouseX, PITCH.x + PITCH.w - 70, PITCH.x + PITCH.w + 4);
    shoot.aim.y = clamp(input.mouseY, cy - 58, cy + 58);
    if (input.clicked) {
      shootPenalty(shoot);
      input.clicked = false;
    }
    return;
  }

  if (shoot.phase === PENALTY_PHASE.KEEP) {
    // The keeper follows the mouse along the line; click to dive.
    const cy = PITCH.y + PITCH.h / 2;
    if (shoot.keeper.dive <= 0) {
      shoot.keeper.y = clamp(input.mouseY, cy - 56, cy + 56);
      if (input.clicked) {
        shoot.keeper.dive = 0.5;
        shoot.keeper.diveDir = Math.atan2(shoot.keeper.y - cy, 0) || 0;
        shoot.keeper.diveTargetY = shoot.keeper.y;
        input.clicked = false;
      }
    } else {
      shoot.keeper.dive -= dt;
    }
    shoot.phaseTimer -= dt;
    if (shoot.phaseTimer <= 0) aiShootPenalty(shoot);
    return;
  }

  if (shoot.phase === PENALTY_PHASE.BALL || shoot.phase === PENALTY_PHASE.KEEP_BALL) {
    shoot.ball.x += shoot.ball.vx * dt;
    shoot.ball.y += shoot.ball.vy * dt;
    if (shoot.ball.z > 0 || shoot.ball.vz !== 0) {
      shoot.ball.vz -= 620 * dt;
      shoot.ball.z += shoot.ball.vz * dt;
      if (shoot.ball.z <= 0) {
        shoot.ball.z = 0;
        shoot.ball.vz = 0;
      }
    }
    if (shoot.keeper.dive > 0) {
      shoot.keeper.dive -= dt;
      const targetY = shoot.keeper.diveTargetY ?? shoot.keeper.y;
      shoot.keeper.y += (targetY - shoot.keeper.y) * Math.min(1, dt * 10);
    }
    shoot.phaseTimer -= dt;
    if (shoot.phaseTimer <= 0) finishKick(shoot);
    return;
  }

  if (shoot.phase === PENALTY_PHASE.ROUND_END) {
    shoot.phaseTimer -= dt;
    if (shoot.phaseTimer <= 0) nextTurn(shoot);
  }
}

export function shootoutScoreLine(shoot) {
  const dot = (results, i) =>
    i < results.length ? (results[i] === 'goal' ? '●' : '○') : '·';
  const home = [];
  const away = [];
  for (let i = 0; i < PENALTY_ROUNDS; i++) {
    home.push(dot(shoot.homeResults, i));
    away.push(dot(shoot.awayResults, i));
  }
  return { home: home.join(' '), away: away.join(' ') };
}

export function shootoutKicker(shoot) {
  return shoot.phase === PENALTY_PHASE.AIM || shoot.phase === PENALTY_PHASE.BALL ? 'YOU' : 'CRIMSON';
}

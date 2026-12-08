// Backyard Strikers — physics.js
// The ball and the players live here: movement, friction, the rising ball
// (a shot climbs on its z axis and falls back under gravity), dribbling,
// tackles and goal detection. No rules, no AI, no drawing — just motion.

import { PITCH, TUNING } from './config.js';

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}

export function makeBall(x, y) {
  return { x, y, z: 0, vx: 0, vy: 0, vz: 0, lastTouch: null, rolling: true };
}

export function makePlayer(teamId, role, x, y, number) {
  return {
    teamId,
    role, // 'keeper' | 'midfield' | 'wing'
    number,
    x,
    y,
    vx: 0,
    vy: 0,
    face: teamId === 'home' ? 0 : Math.PI, // direction the player faces
    stamina: 100,
    tackleTimer: 0,
    catchTimer: 0, // keeper only: time before it may catch again
    hasBall: false,
    dive: 0, // keeper dive timer, 0 when not diving
    diveDir: 0,
    speedBoost: 0,
  };
}

// Keep a point inside the pitch, leaving room for the goal mouths.
export function clampToPitch(p, radius) {
  p.x = clamp(p.x, PITCH.x + radius, PITCH.x + PITCH.w - radius);
  p.y = clamp(p.y, PITCH.y + radius, PITCH.y + PITCH.h - radius);
}

export function inGoalMouth(y) {
  const cy = PITCH.y + PITCH.h / 2;
  return Math.abs(y - cy) < PITCH.goalHalf;
}

// Step the ball one frame. Returns 'home' | 'away' | null when a goal is
// scored, and bounces the ball off every wall that is not a goal mouth.
export function stepBall(ball, dt) {
  const damp = Math.exp(-TUNING.ballFriction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  // Height: a shot rises, gravity brings it back. While airborne the ball
  // cannot be dribbled or tackled, only headed down by a keeper's jump.
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= TUNING.gravity * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
    }
  }

  const r = TUNING.ballRadius;
  const left = PITCH.x + r;
  const right = PITCH.x + PITCH.w - r;
  const top = PITCH.y + r;
  const bottom = PITCH.y + PITCH.h - r;
  const cy = PITCH.y + PITCH.h / 2;

  // Left goal line: the away goal is on the left, the home goal on the right.
  if (ball.x < PITCH.x - PITCH.goalDepth) {
    if (inGoalMouth(ball.y) && ball.z < 44) return 'away';
    ball.x = PITCH.x - PITCH.goalDepth;
    ball.vx = Math.abs(ball.vx) * 0.55;
  }
  if (ball.x > PITCH.x + PITCH.w + PITCH.goalDepth) {
    if (inGoalMouth(ball.y) && ball.z < 44) return 'home';
    ball.x = PITCH.x + PITCH.w + PITCH.goalDepth;
    ball.vx = -Math.abs(ball.vx) * 0.55;
  }
  // The net walls behind each goal stop the ball rolling out of the ground.
  if (ball.x < left && !inGoalMouth(ball.y)) {
    ball.x = left;
    ball.vx = Math.abs(ball.vx) * 0.5;
  }
  if (ball.x > right && !inGoalMouth(ball.y)) {
    ball.x = right;
    ball.vx = -Math.abs(ball.vx) * 0.5;
  }
  if (ball.y < top) {
    ball.y = top;
    ball.vy = Math.abs(ball.vy) * 0.5;
  }
  if (ball.y > bottom) {
    ball.y = bottom;
    ball.vy = -Math.abs(ball.vy) * 0.5;
  }
  // Keep the ball out of the goal frames themselves.
  if (ball.x < PITCH.x && !inGoalMouth(ball.y)) ball.x = left;
  if (ball.x > PITCH.x + PITCH.w && !inGoalMouth(ball.y)) ball.x = right;
  void cy;
  return null;
}

// Move a player toward a target point with acceleration and a top speed.
// Returns nothing; the player object is updated in place.
export function movePlayerToward(p, tx, ty, topSpeed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 2) {
    p.vx *= Math.exp(-8 * dt);
    p.vy *= Math.exp(-8 * dt);
  } else {
    const ax = (dx / d) * TUNING.accel;
    const ay = (dy / d) * TUNING.accel;
    p.vx += ax * dt;
    p.vy += ay * dt;
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > topSpeed) {
      p.vx = (p.vx / sp) * topSpeed;
      p.vy = (p.vy / sp) * topSpeed;
    }
    p.face = Math.atan2(p.vy, p.vx);
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  clampToPitch(p, TUNING.playerRadius);
}

// A dribbling player nudges the ball ahead of them; the ball sticks close
// instead of rolling away, which is what makes close control feel right.
export function dribbleBall(player, ball, dt) {
  const d = dist(player.x, player.y, ball.x, ball.y);
  if (d > TUNING.dribbleDistance + 14) return false;
  const wantX = player.x + Math.cos(player.face) * TUNING.dribbleDistance;
  const wantY = player.y + Math.sin(player.face) * TUNING.dribbleDistance;
  const bx = wantX - ball.x;
  const by = wantY - ball.y;
  const bd = Math.hypot(bx, by);
  if (bd > 1) {
    const pull = Math.min(1, (TUNING.dribblePush * dt) / bd);
    ball.vx += bx * pull * 6;
    ball.vy += by * pull * 6;
    ball.x += bx * pull;
    ball.y += by * pull;
  }
  ball.lastTouch = player.teamId;
  return true;
}

// A tackle: the tackler lunges at the ball carrier. On success the ball pops
// loose; on a miss the tackler is briefly out of the play.
export function tryTackle(tackler, carrier, ball) {
  if (tackler.tackleTimer > 0) return false;
  if (dist(tackler.x, tackler.y, carrier.x, carrier.y) > TUNING.tackleRadius + 12) return false;
  tackler.tackleTimer = TUNING.tackleCooldown;
  const a = angleTo(tackler.x, tackler.y, ball.x, ball.y);
  const steal = Math.random() < 0.62;
  if (steal) {
    ball.vx = Math.cos(a) * 260 + (Math.random() - 0.5) * 160;
    ball.vy = Math.sin(a) * 260 + (Math.random() - 0.5) * 160;
    ball.vz = 40;
    ball.lastTouch = tackler.teamId;
    carrier.hasBall = false;
    return true;
  }
  tackler.vx = Math.cos(a) * 120;
  tackler.vy = Math.sin(a) * 120;
  return false;
}

// Kick the ball from a player in a direction, with power 0..1. A hard kick
// lifts the ball off the ground so a shot visibly rises over the keeper.
export function kickBall(player, ball, angle, power) {
  const speed = TUNING.shotMinSpeed + (TUNING.shotMaxSpeed - TUNING.shotMinSpeed) * power;
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.vz = TUNING.shotRise * power * power;
  ball.z = Math.max(ball.z, 2);
  ball.lastTouch = player.teamId;
  player.hasBall = false;
}

// A gentle pass: the ball rolls along the ground to a teammate.
export function passBall(player, ball, target) {
  const a = angleTo(player.x, player.y, target.x, target.y);
  ball.vx = Math.cos(a) * TUNING.passSpeed;
  ball.vy = Math.sin(a) * TUNING.passSpeed;
  ball.vz = 0;
  ball.lastTouch = player.teamId;
  player.hasBall = false;
}

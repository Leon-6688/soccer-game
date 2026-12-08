// Backyard Strikers — ai.js
// Every brain that is not the human's: outfield teammates holding their
// shape, opponents pressing and picking passes and shots, and goalkeepers
// who hold their line and dive at a shot. The human always controls the
// outfield player nearest the ball; everyone else runs on this file.

import { FORMATION, PITCH, TUNING } from './config.js';
import { angleTo, clamp, dist, movePlayerToward, kickBall, passBall, tryTackle } from './physics.js';

function goalCenter(teamId) {
  // The goal a team attacks: home attacks right, away attacks left.
  const x = teamId === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  return { x, y: PITCH.y + PITCH.h / 2 };
}

function ownGoalCenter(teamId) {
  const x = teamId === 'home' ? PITCH.x : PITCH.x + PITCH.w;
  return { x, y: PITCH.y + PITCH.h / 2 };
}

function formationSpot(teamId, index) {
  const f = FORMATION[index % FORMATION.length];
  const x = teamId === 'home' ? f.x : 1 - f.x;
  return {
    x: PITCH.x + PITCH.w * x,
    y: PITCH.y + PITCH.h * f.y,
  };
}

// Where a player should stand when their team does not have the ball:
// their formation spot, pulled a little toward the ball so the shape
// breathes with the play instead of standing still.
export function shapePosition(player, teamId, index, ball) {
  const spot = formationSpot(teamId, index);
  const pull = 0.28;
  return {
    x: spot.x + (ball.x - spot.x) * pull,
    y: spot.y + (ball.y - spot.y) * pull,
  };
}

// The nearest outfield player of a team to the ball. The human controls
// this player on the home team; the away team's presser is picked the
// same way.
export function nearestOutfield(players, teamId, ball) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (p.teamId !== teamId || p.role === 'keeper') continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return { player: best, distance: bestD };
}

// A teammate with the ball looks for a pass: the furthest-forward teammate
// in space, or a sideways option when nothing is on.
function pickPassTarget(players, carrier) {
  const mates = players.filter(
    (p) => p.teamId === carrier.teamId && p !== carrier && p.role !== 'keeper',
  );
  if (mates.length === 0) return null;
  const attackX = goalCenter(carrier.teamId).x;
  const forward = carrier.teamId === 'home' ? 1 : -1;
  let best = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    const progress = (m.x - carrier.x) * forward;
    const spread = Math.abs(m.y - carrier.y);
    const score = progress * 1.4 + spread * 0.2 + Math.random() * 60;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  void attackX;
  return best;
}

// One AI outfield decision per frame. `carrier` is the player holding the
// ball, or null when it is loose. `isPresser` means this player chases the
// ball; the rest hold shape. `dt` is seconds since the last frame.
export function updateOutfieldAI(p, players, ball, carrier, isPresser, dt, time) {
  const goal = goalCenter(p.teamId);
  const dBall = dist(p.x, p.y, ball.x, ball.y);
  const top = TUNING.walkSpeed * 0.92;

  if (carrier === p) {
    // On the ball: dribble toward the goal, pass when a mate is open, shoot
    // when close enough that the keeper has to work.
    const dGoal = dist(p.x, p.y, goal.x, goal.y);
    if (dGoal < TUNING.aiShootRange && Math.abs(ball.z) < 5) {
      // Aim for a corner at the back of the net: the keeper covers the
      // middle, not the posts, and a point-blank shot must go forward.
      const side = Math.random() < 0.5 ? -1 : 1;
      const aimY = goal.y + side * (30 + Math.random() * 25);
      const netX = goal.x + (p.teamId === 'home' ? PITCH.goalDepth : -PITCH.goalDepth);
      kickBall(p, ball, angleTo(p.x, p.y, netX, aimY), 0.55 + Math.random() * 0.4);
      return 'shoot';
    }
    if (Math.random() < TUNING.aiPassChance * dt * 2.4) {
      const target = pickPassTarget(players, p);
      if (target && dist(p.x, p.y, target.x, target.y) > 90) {
        passBall(p, ball, target);
        return 'pass';
      }
    }
    // Dribble up the pitch, steering away from the nearest defender.
    let tx = p.x + (p.teamId === 'home' ? 130 : -130);
    let ty = p.y + Math.sin(time * 0.7 + p.number) * 60;
    const foes = players.filter((q) => q.teamId !== p.teamId && q.role !== 'keeper');
    let nearestFoe = null;
    let nearestD = Infinity;
    for (const f of foes) {
      const d = dist(p.x, p.y, f.x, f.y);
      if (d < nearestD) {
        nearestD = d;
        nearestFoe = f;
      }
    }
    if (nearestFoe && nearestD < 110) {
      ty += p.y < nearestFoe.y ? -90 : 90;
    }
    tx = clamp(tx, PITCH.x + 30, PITCH.x + PITCH.w - 30);
    ty = clamp(ty, PITCH.y + 30, PITCH.y + PITCH.h - 30);
    movePlayerToward(p, tx, ty, top, dt);
    return 'dribble';
  }

  if (isPresser || (!carrier && dBall < 260)) {
    // Chase the ball, and lunge for it when close enough to tackle.
    if (carrier && carrier.teamId !== p.teamId && dBall < TUNING.tackleRadius + 14) {
      tryTackle(p, carrier, ball);
    }
    movePlayerToward(p, ball.x, ball.y, TUNING.walkSpeed * 1.28, dt);
    return 'press';
  }

  // Hold shape, drifting toward the ball.
  const index = players.filter((q) => q.teamId === p.teamId && q.role !== 'keeper').indexOf(p);
  const spot = shapePosition(p, p.teamId, Math.max(0, index), ball);
  movePlayerToward(p, spot.x, spot.y, top * 0.8, dt);
  return 'shape';
}

// The goalkeeper: hold a spot on the line between the ball and the goal,
// shuffle with the ball, and dive at a shot that is heading for the goal.
// `carrier` is the player holding the ball, or null: a dribble is not a
// shot, so the keeper only dives at a loose, fast ball.
export function updateKeeperAI(keeper, ball, dt, carrier) {
  const own = ownGoalCenter(keeper.teamId);
  const guardX = keeper.teamId === 'home'
    ? PITCH.x + 26
    : PITCH.x + PITCH.w - 26;
  const cy = PITCH.y + PITCH.h / 2;
  if (keeper.catchTimer > 0) keeper.catchTimer -= dt;

  if (keeper.dive > 0) {
    keeper.dive -= dt;
    keeper.x += Math.cos(keeper.diveDir) * TUNING.keeperDiveSpeed * dt;
    keeper.y += Math.sin(keeper.diveDir) * TUNING.keeperDiveSpeed * dt;
    keeper.x = clamp(keeper.x, PITCH.x - 10, PITCH.x + PITCH.w + 10);
    keeper.y = clamp(keeper.y, cy - 95, cy + 95);
    return;
  }

  // A shot is coming at us: dive toward where it will cross our line.
  const towardUs = keeper.teamId === 'home' ? ball.vx < -260 : ball.vx > 260;
  const dGoal = Math.abs(ball.x - own.x);
  if (!carrier && towardUs && dGoal < 340 && Math.abs(ball.z) < 60) {
    const t = dGoal / Math.max(200, Math.abs(ball.vx));
    const crossY = ball.y + ball.vy * t;
    if (Math.abs(crossY - cy) < PITCH.goalHalf + 26) {
      keeper.dive = 0.55;
      keeper.diveDir = Math.atan2(crossY - keeper.y, guardX - keeper.x);
      return;
    }
  }

  // Otherwise shuffle along the line, tracking the ball's angle.
  const track = clamp(ball.y, cy - 78, cy + 78);
  const wantY = cy + (track - cy) * 0.55;
  movePlayerToward(keeper, guardX, wantY, TUNING.keeperSpeed, dt);
}

// A keeper smothers a low ball that reaches them: the ball stops dead and
// the keeper holds it for a beat before rolling it out to a teammate. A
// one-second catch cooldown stops the keeper re-catching its own roll-out.
export function keeperCatch(keeper, ball, players) {
  if (keeper.catchTimer > 0) return false;
  if (ball.z > 26) return false;
  if (dist(keeper.x, keeper.y, ball.x, ball.y) > TUNING.keeperRadius + TUNING.ballRadius + 4) return false;
  keeper.catchTimer = 1.0;
  for (const p of players) p.hasBall = false;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.z = 0;
  ball.x = keeper.x;
  ball.y = keeper.y;
  ball.lastTouch = keeper.teamId;
  const mates = players.filter((p) => p.teamId === keeper.teamId && p.role !== 'keeper');
  const mate = mates[Math.floor(Math.random() * mates.length)];
  if (mate) {
    ball.vx = (mate.x - keeper.x) * 1.4;
    ball.vy = (mate.y - keeper.y) * 1.4;
  }
  return true;
}

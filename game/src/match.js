// Backyard Strikers — match.js
// The match itself: two teams on the pitch, the clock, the score, kickoffs,
// goals, stamina and who the human controls. Rendering and input live
// elsewhere; this file only decides what happens on the pitch.

import { FORMATION, MATCH_SECONDS, PITCH, TEAMS, TUNING } from './config.js';
import {
  clamp,
  dist,
  angleTo,
  makeBall,
  makePlayer,
  stepBall,
  movePlayerToward,
  dribbleBall,
  tryTackle,
  kickBall,
  passBall,
} from './physics.js';
import {
  nearestOutfield,
  shapePosition,
  updateOutfieldAI,
  updateKeeperAI,
  keeperCatch,
} from './ai.js';
import { playBounce, playCheer, playGoalHorn, playGroan, playKick, playWhistle } from './audio.js';

export const MATCH_PHASE = {
  COUNTDOWN: 'countdown',
  PLAY: 'play',
  GOAL: 'goal',
  FULLTIME: 'fulltime',
};

export function createMatch() {
  const players = [];
  for (const teamId of ['home', 'away']) {
    const team = TEAMS[teamId];
    FORMATION.forEach((f, i) => {
      const x = team.attacksRight ? f.x : 1 - f.x;
      players.push(makePlayer(
        teamId,
        f.role,
        PITCH.x + PITCH.w * x,
        PITCH.y + PITCH.h * f.y,
        i + 2,
      ));
    });
    const keeperX = team.attacksRight ? PITCH.x + 26 : PITCH.x + PITCH.w - 26;
    players.push(makePlayer(teamId, 'keeper', keeperX, PITCH.y + PITCH.h / 2, 1));
  }
  return {
    players,
    ball: makeBall(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2),
    score: { home: 0, away: 0 },
    clock: 0, // seconds played
    phase: MATCH_PHASE.COUNTDOWN,
    phaseTimer: TUNING.kickoffCountdown,
    countdownShown: 3,
    controlled: null, // the home outfield player the human drives
    shotCharge: 0,
    shotCharging: false,
    goalBanner: '',
    goalScorer: '',
    events: [], // { minute, text } — shown on the full-time screen
    crowdExcite: 0, // 0..1, how hard the crowd is jumping
    lastKickoffTeam: 'home',
    stats: { homeShots: 0, awayShots: 0, homePasses: 0, awayPasses: 0 },
  };
}

function resetPositions(match, kickoffTeam) {
  const { players, ball } = match;
  for (const p of players) {
    const team = TEAMS[p.teamId];
    p.vx = 0;
    p.vy = 0;
    p.dive = 0;
    p.hasBall = false;
    p.tackleTimer = 0;
    p.catchTimer = 0;
    if (p.role === 'keeper') {
      p.x = team.attacksRight ? PITCH.x + 26 : PITCH.x + PITCH.w - 26;
      p.y = PITCH.y + PITCH.h / 2;
    } else {
      const f = FORMATION[(p.number - 2) % FORMATION.length];
      const x = team.attacksRight ? f.x : 1 - f.x;
      p.x = PITCH.x + PITCH.w * x;
      p.y = PITCH.y + PITCH.h * f.y;
    }
  }
  ball.x = PITCH.x + PITCH.w / 2;
  ball.y = PITCH.y + PITCH.h / 2;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.lastTouch = null;
  // The kickoff team starts with the ball at the centre spot.
  const kickers = players.filter((p) => p.teamId === kickoffTeam && p.role === 'midfield');
  const kicker = kickers[0];
  if (kicker) {
    kicker.x = PITCH.x + PITCH.w / 2 - (kickoffTeam === 'home' ? 26 : -26);
    kicker.y = PITCH.y + PITCH.h / 2;
    kicker.hasBall = true;
  }
  match.controlled = players.find((p) => p.teamId === 'home' && p.role === 'midfield') || null;
}

export function startKickoff(match, kickoffTeam) {
  match.lastKickoffTeam = kickoffTeam;
  resetPositions(match, kickoffTeam);
  match.phase = MATCH_PHASE.COUNTDOWN;
  match.phaseTimer = TUNING.kickoffCountdown;
  match.countdownShown = 3;
}

export function minuteLabel(clock) {
  const m = Math.floor(clock / 60);
  const s = Math.floor(clock % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function clockLeft(match) {
  return Math.max(0, MATCH_SECONDS - match.clock);
}

// The human's controlled player: the home outfield player nearest the ball,
// re-picked whenever the ball changes hands or goes loose.
export function pickControlled(match) {
  const { player } = nearestOutfield(match.players, 'home', match.ball);
  match.controlled = player;
  return player;
}

function carrierOf(match) {
  return match.players.find((p) => p.hasBall) || null;
}

// Who is dribbling the ball right now? A player touching a slow, low ball
// takes possession of it.
function updatePossession(match) {
  const { ball, players } = match;
  if (ball.z > 30) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  for (const p of players) {
    if (p.role === 'keeper') continue; // keepers smother and roll out, never dribble
    if (dist(p.x, p.y, ball.x, ball.y) < TUNING.dribbleDistance + 4) {
      if (speed < 300 || p.teamId === ball.lastTouch) {
        if (!p.hasBall) {
          for (const q of players) q.hasBall = false;
          p.hasBall = true;
          if (p.teamId === 'home') match.controlled = p;
          ball.vx *= 0.25;
          ball.vy *= 0.25;
        }
        return;
      }
    }
  }
}

function onGoal(match, scoringTeam) {
  match.score[scoringTeam] += 1;
  match.phase = MATCH_PHASE.GOAL;
  match.phaseTimer = TUNING.goalCelebrateSeconds;
  match.crowdExcite = 1;
  const scorer = scoringTeam === 'home' ? 'Azure FC' : 'Crimson Rovers';
  match.goalScorer = scorer;
  match.goalBanner = scoringTeam === 'home' ? 'GOAL! AZURE FC!' : 'GOAL! CRIMSON ROVERS!';
  match.events.push({ minute: minuteLabel(match.clock), text: `${scorer} score — ${match.score.home}–${match.score.away}` });
  playCheer();
  playGoalHorn();
  playWhistle('goal');
}

// Drive the human-controlled player from the input state. Returns an event
// string ('shoot' | 'pass' | null) for the caller to count and sound.
export function updateHuman(match, input, dt) {
  const p = match.controlled;
  if (!p) return null;
  const ball = match.ball;

  let mx = 0;
  let my = 0;
  if (input.left) mx -= 1;
  if (input.right) mx += 1;
  if (input.up) my -= 1;
  if (input.down) my += 1;
  const moving = mx !== 0 || my !== 0;
  if (moving) {
    const len = Math.hypot(mx, my);
    mx /= len;
    my /= len;
    p.face = Math.atan2(my, mx);
  }

  const sprinting = input.sprint && p.stamina > 1 && moving;
  if (sprinting) p.stamina = Math.max(0, p.stamina - TUNING.sprintDrain * dt);
  else p.stamina = Math.min(100, p.stamina + TUNING.staminaRegen * dt);
  const top = (sprinting ? TUNING.sprintSpeed : TUNING.walkSpeed) * (0.75 + p.stamina / 400);

  if (moving) {
    const ax = mx * TUNING.accel;
    const ay = my * TUNING.accel;
    p.vx += ax * dt;
    p.vy += ay * dt;
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > top) {
      p.vx = (p.vx / sp) * top;
      p.vy = (p.vy / sp) * top;
    }
  } else {
    p.vx *= Math.exp(-8 * dt);
    p.vy *= Math.exp(-8 * dt);
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.x = clamp(p.x, PITCH.x + TUNING.playerRadius, PITCH.x + PITCH.w - TUNING.playerRadius);
  p.y = clamp(p.y, PITCH.y + TUNING.playerRadius, PITCH.y + PITCH.h - TUNING.playerRadius);

  // Tackle: press tackle near the ball carrier to lunge for it.
  if (input.tacklePressed) {
    const carrier = carrierOf(match);
    if (carrier && carrier.teamId !== 'home') {
      if (tryTackle(p, carrier, ball)) playKick(0.4);
    }
  }

  if (p.hasBall) {
    dribbleBall(p, ball, dt);

    // Hold shoot to charge power, release to strike at the goal.
    if (input.shoot) {
      match.shotCharging = true;
      match.shotCharge = Math.min(1, match.shotCharge + dt / TUNING.shotChargeTime);
    } else if (match.shotCharging) {
      const power = Math.max(0.25, match.shotCharge);
      // Aim at the back of the net, not the goal line: from point-blank
      // range the ball is already past the line, and aiming at the line
      // would send it back out toward the keeper.
      const goal = { x: PITCH.x + PITCH.w + PITCH.goalDepth, y: PITCH.y + PITCH.h / 2 };
      // Aim for a corner: a shot straight at the keeper gets smothered.
      const side = Math.random() < 0.5 ? -1 : 1;
      const aimY = goal.y + side * (30 + Math.random() * 26) + (p.y - goal.y) * 0.08;
      kickBall(p, ball, angleTo(p.x, p.y, goal.x, aimY), power);
      match.stats.homeShots += 1;
      playKick(power);
      match.shotCharge = 0;
      match.shotCharging = false;
      pickControlled(match);
      return 'shoot';
    }

    // Pass to the best-placed teammate in the direction the player faces.
    if (input.passPressed) {
      const mates = match.players.filter((q) => q.teamId === 'home' && q !== p && q.role !== 'keeper');
      let best = null;
      let bestScore = -Infinity;
      for (const m of mates) {
        const a = angleTo(p.x, p.y, m.x, m.y);
        const facing = Math.cos(a - p.face);
        if (facing < 0.1) continue;
        const score = facing * 200 - dist(p.x, p.y, m.x, m.y) * 0.2;
        if (score > bestScore) {
          bestScore = score;
          best = m;
        }
      }
      if (best) {
        passBall(p, ball, best);
        match.stats.homePasses += 1;
        playKick(0.3);
        pickControlled(match);
        return 'pass';
      }
    }
  }
  return null;
}

// One frame of the match. `input` is the shared keyboard/mouse state.
export function updateMatch(match, input, dt) {
  match.crowdExcite = Math.max(0, match.crowdExcite - dt * 0.25);
  for (const p of match.players) {
    if (p.tackleTimer > 0) p.tackleTimer -= dt;
  }

  if (match.phase === MATCH_PHASE.COUNTDOWN) {
    match.phaseTimer -= dt;
    const shown = Math.ceil(match.phaseTimer);
    if (shown !== match.countdownShown && shown > 0) {
      match.countdownShown = shown;
      playWhistle('kickoff');
    }
    if (match.phaseTimer <= 0) {
      match.phase = MATCH_PHASE.PLAY;
      playWhistle('kickoff');
    }
    return;
  }

  if (match.phase === MATCH_PHASE.GOAL) {
    match.phaseTimer -= dt;
    stepBall(match.ball, dt);
    if (match.phaseTimer <= 0) {
      if (clockLeft(match) <= 0) {
        match.phase = MATCH_PHASE.FULLTIME;
        playWhistle('fulltime');
      } else {
        startKickoff(match, match.lastKickoffTeam === 'home' ? 'away' : 'home');
      }
    }
    return;
  }

  if (match.phase === MATCH_PHASE.FULLTIME) return;

  // PLAY
  match.clock += dt;
  if (clockLeft(match) <= 0) {
    match.phase = MATCH_PHASE.FULLTIME;
    playWhistle('fulltime');
    return;
  }

  const carrier = carrierOf(match);
  const { player: presser } = nearestOutfield(match.players, 'away', match.ball);

  updateHuman(match, input, dt);

  for (const p of match.players) {
    if (p.teamId === 'home' && p === match.controlled) continue;
    if (p.role === 'keeper') {
      updateKeeperAI(p, match.ball, dt, carrier);
      continue;
    }
    if (p.teamId === 'away') {
      const isPresser = p === presser;
      const action = updateOutfieldAI(p, match.players, match.ball, carrier, isPresser, dt, match.clock);
      if (action === 'shoot') {
        match.stats.awayShots += 1;
        playKick(0.7);
      } else if (action === 'pass') {
        match.stats.awayPasses += 1;
        playKick(0.3);
      }
    } else {
      // Home teammates hold shape and drift toward the ball.
      const mates = match.players.filter((q) => q.teamId === 'home' && q.role !== 'keeper');
      const idx = Math.max(0, mates.indexOf(p));
      const spot = shapePosition(p, 'home', idx, match.ball);
      movePlayerToward(p, spot.x, spot.y, TUNING.walkSpeed * 0.85, dt);
    }
  }

  // Keepers smother low balls that reach them.
  for (const p of match.players) {
    if (p.role === 'keeper') keeperCatch(p, match.ball, match.players);
  }

  updatePossession(match);

  // When the home team does not have the ball, the human drives the home
  // player nearest it, so defending means chasing with the right player
  // instead of being stuck with the last shooter.
  const carrierNow = carrierOf(match);
  if (!carrierNow || carrierNow.teamId !== 'home') pickControlled(match);

  // A loose ball rolling near a player is trapped by them.
  const goal = stepBall(match.ball, dt);
  if (goal) {
    onGoal(match, goal);
    return;
  }

  // The ball went dead against a wall: a soft bounce sound, once per hit.
  if (Math.abs(match.ball.vx) < 30 && Math.abs(match.ball.vy) < 30) {
    // Ball at rest — nothing to do.
  }
  void playBounce;
}

// Result text for the full-time screen.
export function matchResult(match) {
  if (match.score.home > match.score.away) return { text: 'AZURE FC WIN!', tone: 'win' };
  if (match.score.home < match.score.away) return { text: 'CRIMSON ROVERS WIN', tone: 'lose' };
  return { text: "IT'S A DRAW", tone: 'draw' };
}

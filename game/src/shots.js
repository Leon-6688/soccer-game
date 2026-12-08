// Backyard Strikers — shots.js
// Staged scenes for the entry's screenshots, driven by the page's query
// string (?shot=start|play|end|penalty). Each scene sets the game up in a
// fixed, readable state — menu, a live mid-match moment, a full-time
// result, a penalty kick — so the screenshots show the real game at its
// best without depending on a lucky frame of live play.

import { PITCH } from './config.js';
import { createMatch, startKickoff, MATCH_PHASE } from './match.js';
import { createShootout, PENALTY_PHASE } from './penalty.js';

export function parseShot() {
  try {
    return new URLSearchParams(window.location.search).get('shot');
  } catch {
    return null;
  }
}

// Build a match frozen mid-play: 1–0 to Azure FC, clock at 47:32 of the
// two minutes, the ball at the feet of the controlled striker near the
// Crimson box, a defender closing in.
export function stagePlayScene() {
  const match = createMatch();
  match.phase = MATCH_PHASE.PLAY;
  match.clock = 47;
  match.score = { home: 1, away: 0 };
  match.events = [{ minute: '12:04', text: 'Azure FC score — 1–0' }];
  match.crowdExcite = 0.35;
  const striker = match.players.find((p) => p.teamId === 'home' && p.role === 'midfield');
  const winger = match.players.find((p) => p.teamId === 'home' && p.role === 'wing');
  const presser = match.players.find((p) => p.teamId === 'away' && p.role === 'midfield');
  const keeper = match.players.find((p) => p.teamId === 'away' && p.role === 'keeper');
  if (striker) {
    striker.x = PITCH.x + PITCH.w * 0.72;
    striker.y = PITCH.y + PITCH.h * 0.42;
    striker.hasBall = true;
    striker.face = 0.25;
    match.controlled = striker;
  }
  if (winger) {
    winger.x = PITCH.x + PITCH.w * 0.6;
    winger.y = PITCH.y + PITCH.h * 0.78;
  }
  if (presser) {
    presser.x = PITCH.x + PITCH.w * 0.66;
    presser.y = PITCH.y + PITCH.h * 0.5;
    presser.face = Math.PI;
  }
  if (keeper) {
    keeper.x = PITCH.x + PITCH.w - 34;
    keeper.y = PITCH.y + PITCH.h * 0.44;
  }
  match.ball.x = PITCH.x + PITCH.w * 0.72 + 24;
  match.ball.y = PITCH.y + PITCH.h * 0.42 + 8;
  match.ball.lastTouch = 'home';
  return match;
}

// A finished match: Azure FC win 2–1, with the goal events listed.
export function stageEndScene() {
  const match = createMatch();
  match.phase = MATCH_PHASE.FULLTIME;
  match.clock = 120;
  match.score = { home: 2, away: 1 };
  match.events = [
    { minute: '00:41', text: 'Azure FC score — 1–0' },
    { minute: '01:18', text: 'Crimson Rovers score — 1–1' },
    { minute: '01:52', text: 'Azure FC score — 2–1' },
  ];
  return match;
}

// A penalty kick about to be taken: the aim reticle sits in the top corner.
export function stagePenaltyScene() {
  const shoot = createShootout();
  shoot.phase = PENALTY_PHASE.AIM;
  shoot.aim = { x: PITCH.x + PITCH.w - 24, y: PITCH.y + PITCH.h / 2 - 52 };
  shoot.homeGoals = 2;
  shoot.awayGoals = 1;
  shoot.homeKicks = 2;
  shoot.awayKicks = 2;
  shoot.homeResults = ['goal', 'goal'];
  shoot.awayResults = ['goal', 'miss'];
  return shoot;
}

export function stageScene(shot) {
  if (shot === 'play') return { screen: 'match', match: stagePlayScene() };
  if (shot === 'end') return { screen: 'match', match: stageEndScene() };
  if (shot === 'penalty') return { screen: 'penalty', shoot: stagePenaltyScene() };
  if (shot === 'start') return { screen: 'menu' };
  return null;
}

export { startKickoff };

// Backyard Strikers — render.js
// Everything the eye sees, drawn on one canvas: the stands and the crowd,
// the marked pitch, both goals, the two teams, the ball (with a shadow that
// shows how high a shot has risen), the scoreboard, the clock, the menus
// and the banners. No game logic lives here — it only reads state.

import { CANVAS_W, CANVAS_H, PITCH, TEAMS, TUNING, CROWD, MATCH_SECONDS } from './config.js';
import { minuteLabel, clockLeft, matchResult } from './match.js';
import { PENALTY_PHASE, shootoutScoreLine } from './penalty.js';

const CROWD_COLORS = ['#ffd94d', '#ff8a5c', '#7dd8ff', '#ffffff', '#c9a7ff', '#9dff8a', '#ff6b9d'];

// The crowd is one fixed seating plan, so the stands look the same every
// frame and only jump when the excitement value says so.
const crowdSeats = buildCrowdSeats();

function buildCrowdSeats() {
  const seats = [];
  let seed = 1234567;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  for (const side of ['top', 'bottom']) {
    const rows = side === 'top' ? CROWD.rowsTop : CROWD.rowsBottom;
    for (let r = 0; r < rows; r++) {
      for (let i = 0; i < CROWD.dotsPerRow; i++) {
        seats.push({
          x: 60 + (i + 0.5) * ((CANVAS_W - 120) / CROWD.dotsPerRow) + (rnd() - 0.5) * 8,
          y: side === 'top' ? 34 + r * 18 + rnd() * 6 : CANVAS_H - 40 - r * 18 + rnd() * 6,
          color: CROWD_COLORS[Math.floor(rnd() * CROWD_COLORS.length)],
          phase: rnd() * Math.PI * 2,
          size: 3.5 + rnd() * 2.5,
        });
      }
    }
  }
  return seats;
}

export function drawCrowd(ctx, excite, time) {
  for (const s of crowdSeats) {
    const jump = excite * Math.abs(Math.sin(time * 9 + s.phase)) * 9;
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(s.x, s.y - jump, s.size, 0, Math.PI * 2);
    ctx.fill();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawPitch(ctx) {
  const { x, y, w, h } = PITCH;
  const cy = y + h / 2;
  // Grass stripes.
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#3da33d' : '#379637';
    ctx.fillRect(x + (w / 10) * i, y, w / 10, h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  // Outer boundary.
  ctx.strokeRect(x, y, w, h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + w / 2, cy, 70, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x + w / 2, cy, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes and six-yard boxes, both ends.
  for (const side of [0, 1]) {
    const bx = side === 0 ? x : x + w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(bx, bx + dir * 150), cy - 130, 150, 260);
    ctx.strokeRect(Math.min(bx, bx + dir * 62), cy - 78, 62, 156);
    ctx.beginPath();
    ctx.arc(bx + dir * 105, cy, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Corner arcs, all four corners.
  const corners = [
    { cx: x, cy: y, a0: 0, a1: Math.PI / 2 },
    { cx: x + w, cy: y, a0: Math.PI / 2, a1: Math.PI },
    { cx: x + w, cy: y + h, a0: Math.PI, a1: Math.PI * 1.5 },
    { cx: x, cy: y + h, a0: Math.PI * 1.5, a1: Math.PI * 2 },
  ];
  for (const c of corners) {
    ctx.beginPath();
    ctx.arc(c.cx, c.cy, 12, c.a0, c.a1);
    ctx.stroke();
  }
  // Goals: white frames with a net, drawn outside the pitch lines.
  drawGoal(ctx, x, cy, -1);
  drawGoal(ctx, x + w, cy, 1);
}

function drawGoal(ctx, gx, cy, dir) {
  const depth = PITCH.goalDepth;
  const half = PITCH.goalHalf;
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(dir < 0 ? gx - depth : gx, cy - half, depth, half * 2);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.strokeRect(dir < 0 ? gx - depth : gx, cy - half, depth, half * 2);
  // Net mesh.
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    const nx = dir < 0 ? gx - (depth / 4) * i : gx + (depth / 4) * i;
    ctx.beginPath();
    ctx.moveTo(nx, cy - half);
    ctx.lineTo(nx, cy + half);
    ctx.stroke();
  }
  for (let i = 1; i < 6; i++) {
    const ny = cy - half + (half * 2 / 6) * i;
    ctx.beginPath();
    ctx.moveTo(dir < 0 ? gx - depth : gx, ny);
    ctx.lineTo(dir < 0 ? gx : gx + depth, ny);
    ctx.stroke();
  }
}

function drawPlayer(ctx, p, isControlled, time) {
  const team = TEAMS[p.teamId];
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 12, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body: kit circle with a darker ring, white trim and shirt number.
  ctx.fillStyle = team.kit;
  ctx.beginPath();
  ctx.arc(p.x, p.y, TUNING.playerRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = team.trim;
  ctx.stroke();
  // Facing tick: a short nose showing which way the player runs.
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(p.x + Math.cos(p.face) * 8, p.y + Math.sin(p.face) * 8);
  ctx.lineTo(p.x + Math.cos(p.face) * 16, p.y + Math.sin(p.face) * 16);
  ctx.stroke();
  // Keeper wears gloves: a yellow dot.
  if (p.role === 'keeper') {
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.arc(p.x - 5, p.y - 6, 3.5, 0, Math.PI * 2);
    ctx.arc(p.x + 5, p.y - 6, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), p.x, p.y + 0.5);
  // The controlled player gets a ring, an arrow and a stamina arc.
  if (isControlled) {
    const pulse = 1 + Math.sin(time * 5) * 0.08;
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, TUNING.playerRadius + 7 * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - TUNING.playerRadius - 18);
    ctx.lineTo(p.x - 6, p.y - TUNING.playerRadius - 28);
    ctx.lineTo(p.x + 6, p.y - TUNING.playerRadius - 28);
    ctx.closePath();
    ctx.fill();
    // Stamina arc around the ring: green while fresh, red when spent.
    ctx.strokeStyle = p.stamina > 30 ? '#7dff8a' : '#ff5c5c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, TUNING.playerRadius + 12, -Math.PI / 2, -Math.PI / 2 + (p.stamina / 100) * Math.PI * 2);
    ctx.stroke();
  }
}

export function drawBall(ctx, ball) {
  // The shadow stays on the grass and shrinks as the ball climbs; the ball
  // itself lifts off it, which is what makes a shot visibly rise.
  const lift = ball.z;
  const shadowScale = Math.max(0.4, 1 - lift / 260);
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 6, TUNING.ballRadius * shadowScale, 4.5 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = ball.y - lift * 0.55;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, by, TUNING.ballRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#222222';
  ctx.stroke();
  // Pentagons: a dark centre spot and two small patches, spinning with the roll.
  const spin = (ball.x + ball.y) / 24;
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(ball.x, by, 3, 0, Math.PI * 2);
  ctx.fill();
  for (const a of [spin, spin + (Math.PI * 2) / 3, spin + (Math.PI * 4) / 3]) {
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(a) * 5.5, by + Math.sin(a) * 5.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawScoreboard(ctx, match) {
  const w = 420;
  const h = 54;
  const x = (CANVAS_W - w) / 2;
  const y = 8;
  ctx.fillStyle = 'rgba(10,16,28,0.88)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 10);
  ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.fillStyle = TEAMS.home.kit;
  ctx.fillRect(x + 10, y + 8, 14, 14);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('AZR', x + 30, y + 16);
  ctx.textAlign = 'center';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(`${match.score.home}  -  ${match.score.away}`, CANVAS_W / 2, y + 17);
  ctx.fillStyle = TEAMS.away.kit;
  ctx.fillRect(x + w - 24, y + 8, 14, 14);
  ctx.textAlign = 'right';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('CRI', x + w - 30, y + 16);
  // The clock counts down to full time.
  const left = clockLeft(match);
  const mm = String(Math.floor(left / 60)).padStart(2, '0');
  const ss = String(Math.floor(left % 60)).padStart(2, '0');
  ctx.textAlign = 'center';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillStyle = left <= 10 ? '#ff6b6b' : '#ffd94d';
  ctx.fillText(`${mm}:${ss}`, CANVAS_W / 2, y + 42);
  // Controls hint, bottom left.
  ctx.textAlign = 'left';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('Move WASD / Arrows · Sprint Shift · Shoot hold Space · Pass X · Tackle C · Mute M', 14, CANVAS_H - 12);
}

export function drawShotMeter(ctx, match) {
  if (!match.shotCharging) return;
  const w = 150;
  const h = 12;
  const x = match.controlled ? match.controlled.x - w / 2 : CANVAS_W / 2 - w / 2;
  const y = (match.controlled ? match.controlled.y : 300) - 52;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  roundRect(ctx, x - 2, y - 2, w + 4, h + 4, 6);
  ctx.fill();
  const grad = ctx.createLinearGradient(x, y, x + w, y);
  grad.addColorStop(0, '#7dff8a');
  grad.addColorStop(0.6, '#ffd94d');
  grad.addColorStop(1, '#ff5c5c');
  ctx.fillStyle = grad;
  roundRect(ctx, x, y, w * match.shotCharge, h, 6);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SHOT POWER', x + w / 2, y - 8);
}

function banner(ctx, text, sub, color) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(0, CANVAS_H / 2 - 86, CANVAS_W, 132);
  ctx.fillStyle = color;
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText(text, CANVAS_W / 2, CANVAS_H / 2 - 28);
  if (sub) {
    ctx.fillStyle = '#ffffff';
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillText(sub, CANVAS_W / 2, CANVAS_H / 2 + 26);
  }
  ctx.restore();
}

export function drawMatch(ctx, match, time) {
  ctx.fillStyle = '#12233d';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  drawCrowd(ctx, match.crowdExcite, time);
  drawPitch(ctx);
  for (const p of match.players) {
    drawPlayer(ctx, p, p === match.controlled && match.phase === 'play', time);
  }
  drawBall(ctx, match.ball);
  drawScoreboard(ctx, match);
  drawShotMeter(ctx, match);
  if (match.phase === 'countdown') {
    const n = Math.max(1, Math.ceil(match.phaseTimer));
    banner(ctx, n > 0 ? String(n) : 'GO!', match.lastKickoffTeam === 'home' ? 'Azure FC kick off' : 'Crimson Rovers kick off', '#ffffff');
  } else if (match.phase === 'goal') {
    banner(ctx, 'GOAL!', `${match.goalScorer} · ${match.score.home}–${match.score.away}`, '#ffd94d');
  } else if (match.phase === 'fulltime') {
    const r = matchResult(match);
    const color = r.tone === 'win' ? '#7dff8a' : r.tone === 'lose' ? '#ff6b6b' : '#ffd94d';
    banner(ctx, 'FULL TIME', `${r.text} · ${match.score.home}–${match.score.away}`, color);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '18px system-ui, sans-serif';
    const lines = match.events.length
      ? match.events.map((e) => `${e.minute}  ${e.text}`)
      : ['No goals — a tight, goalless draw.'];
    lines.forEach((line, i) => {
      ctx.fillText(line, CANVAS_W / 2, CANVAS_H / 2 + 72 + i * 26);
    });
    ctx.fillStyle = '#ffd94d';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText('Press R or click to play again', CANVAS_W / 2, CANVAS_H / 2 + 78 + lines.length * 26);
  }
}

function menuButton(ctx, x, y, w, h, label, sub, hovered) {
  ctx.fillStyle = hovered ? '#2f7de1' : 'rgba(20,32,56,0.92)';
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = hovered ? '#ffd94d' : 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 12);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(label, x + w / 2, y + h / 2 - 8);
  if (sub) {
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(sub, x + w / 2, y + h / 2 + 22);
  }
}

export function drawMenu(ctx, mouse, time, muted) {
  ctx.fillStyle = '#12233d';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  drawCrowd(ctx, 0.25, time);
  drawPitch(ctx);
  ctx.fillStyle = 'rgba(8,14,26,0.55)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 74px system-ui, sans-serif';
  ctx.fillText('BACKYARD', CANVAS_W / 2, 170);
  ctx.fillStyle = '#ffd94d';
  ctx.fillText('STRIKERS', CANVAS_W / 2, 246);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('A two-minute street soccer showdown — pass, sprint, shoot, celebrate.', CANVAS_W / 2, 292);
  const bw = 420;
  const bh = 74;
  const bx = (CANVAS_W - bw) / 2;
  const hoverMatch = mouse.x > bx && mouse.x < bx + bw && mouse.y > 330 && mouse.y < 330 + bh;
  const hoverPen = mouse.x > bx && mouse.x < bx + bw && mouse.y > 424 && mouse.y < 424 + bh;
  menuButton(ctx, bx, 330, bw, bh, '▶  PLAY MATCH', 'Azure FC vs Crimson Rovers · 2:00', hoverMatch);
  menuButton(ctx, bx, 424, bw, bh, '⚽  PENALTY SHOOTOUT', 'Five kicks each · you shoot and you keep', hoverPen);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('WASD move · Shift sprint · hold Space to shoot · X pass · C tackle · M mute', CANVAS_W / 2, 540);
  ctx.fillText('Click a button or press 1 for a match, 2 for penalties', CANVAS_W / 2, 566);
  ctx.fillStyle = muted ? '#ff6b6b' : 'rgba(255,255,255,0.5)';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(muted ? 'Sound off (M to turn on)' : 'Sound on (M to mute)', CANVAS_W / 2, 600);
  return { match: { x: bx, y: 330, w: bw, h: bh }, penalty: { x: bx, y: 424, w: bw, h: bh } };
}

export function drawShootout(ctx, shoot, input, time) {
  ctx.fillStyle = '#12233d';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  drawCrowd(ctx, shoot.cheering, time);
  drawPitch(ctx);
  const cy = PITCH.y + PITCH.h / 2;
  const goalX = PITCH.x + PITCH.w;
  // The striker and the spot.
  ctx.fillStyle = TEAMS.home.kit;
  ctx.beginPath();
  ctx.arc(shoot.striker.x, shoot.striker.y, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('9', shoot.striker.x, shoot.striker.y + 0.5);
  // The keeper: red, with gloves, diving when told.
  ctx.fillStyle = TEAMS.away.kit;
  ctx.beginPath();
  ctx.arc(shoot.keeper.x, shoot.keeper.y, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffd94d';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.arc(shoot.keeper.x - 5, shoot.keeper.y - 6, 3.5, 0, Math.PI * 2);
  ctx.arc(shoot.keeper.x + 5, shoot.keeper.y - 6, 3.5, 0, Math.PI * 2);
  ctx.fill();
  // The ball, with its shadow.
  drawBall(ctx, shoot.ball);
  // Aim reticle while shooting.
  if (shoot.phase === PENALTY_PHASE.AIM) {
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(shoot.aim.x, shoot.aim.y, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(shoot.aim.x - 20, shoot.aim.y);
    ctx.lineTo(shoot.aim.x + 20, shoot.aim.y);
    ctx.moveTo(shoot.aim.x, shoot.aim.y - 20);
    ctx.lineTo(shoot.aim.x, shoot.aim.y + 20);
    ctx.stroke();
  }
  // Scoreboard strip for the shootout.
  const w = 460;
  const x = (CANVAS_W - w) / 2;
  ctx.fillStyle = 'rgba(10,16,28,0.88)';
  roundRect(ctx, x, 8, w, 76, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, 8, w, 76, 10);
  ctx.stroke();
  const line = shootoutScoreLine(shoot);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`AZR  ${shoot.homeGoals}`, x + 16, 32);
  ctx.fillText(`CRI  ${shoot.awayGoals}`, x + 16, 60);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillStyle = '#ffd94d';
  ctx.fillText(line.home, x + 150, 32);
  ctx.fillText(line.away, x + 150, 60);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  const roundText = shoot.suddenDeath ? 'SUDDEN DEATH' : `ROUND ${Math.min(5, Math.max(shoot.homeKicks, shoot.awayKicks) + 1)} / 5`;
  ctx.fillText(roundText, x + w - 16, 32);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  const turnText =
    shoot.phase === PENALTY_PHASE.AIM ? 'Your kick — aim and click!'
      : shoot.phase === PENALTY_PHASE.KEEP ? 'Your turn to keep — move and click to dive!'
      : shoot.phase === PENALTY_PHASE.DONE ? 'Shootout over'
      : shoot.result || '…';
  ctx.fillText(turnText, x + w - 16, 60);
  void goalX;
  if (shoot.phase === PENALTY_PHASE.ROUND_END || shoot.phase === PENALTY_PHASE.BALL || shoot.phase === PENALTY_PHASE.KEEP_BALL) {
    if (shoot.result) {
      const color = shoot.result === 'GOAL!' ? '#ffd94d' : '#ff6b6b';
      banner(ctx, shoot.result, '', color);
    }
  }
  if (shoot.phase === PENALTY_PHASE.DONE) {
    banner(ctx, 'FULL TIME', shoot.winner, shoot.homeGoals > shoot.awayGoals ? '#7dff8a' : '#ff6b6b');
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd94d';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText('Press R or click to play again', CANVAS_W / 2, CANVAS_H / 2 + 66);
  }
  ctx.textAlign = 'left';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('Aim with the mouse · click to shoot or dive · Esc back to menu', 14, CANVAS_H - 12);
}

// Backyard Strikers — config.js
// Every tuning number and team definition for the game lives here, so
// balancing the match never means hunting through game logic.

export const CANVAS_W = 1280;
export const CANVAS_H = 720;

// The pitch sits inside the stands. All pitch coordinates are in canvas space.
export const PITCH = {
  x: 90,
  y: 110,
  w: 1100,
  h: 500,
  goalDepth: 26,
  goalHalf: 62,
};

export const MATCH_SECONDS = 120; // a full match lasts two minutes
export const PENALTY_ROUNDS = 5; // kicks each in the shootout

export const TEAMS = {
  home: {
    id: 'home',
    name: 'Azure FC',
    short: 'AZR',
    kit: '#2f7de1',
    kitDark: '#1d4f9c',
    trim: '#ffffff',
    attacksRight: true,
  },
  away: {
    id: 'away',
    name: 'Crimson Rovers',
    short: 'CRI',
    kit: '#e14b4b',
    kitDark: '#962626',
    trim: '#ffd94d',
    attacksRight: false,
  },
};

// Formation spots, as fractions of the pitch (x across, y down), for the
// three outfield players of a team that attacks to the right. The away team
// mirrors them.
export const FORMATION = [
  { x: 0.30, y: 0.50, role: 'midfield' },
  { x: 0.22, y: 0.20, role: 'wing' },
  { x: 0.22, y: 0.80, role: 'wing' },
];

export const TUNING = {
  playerRadius: 15,
  keeperRadius: 16,
  ballRadius: 8,
  walkSpeed: 235,
  sprintSpeed: 330,
  sprintDrain: 34, // stamina per second while sprinting
  staminaRegen: 22, // stamina per second while not sprinting
  accel: 2400,
  friction: 0.92, // per-frame ball slowdown factor at 60fps, scaled by dt
  ballFriction: 1.6, // exponential damping of the ball per second
  dribbleDistance: 26,
  dribblePush: 320,
  tackleRadius: 24,
  tackleCooldown: 0.9,
  passSpeed: 520,
  shotMinSpeed: 430,
  shotMaxSpeed: 880,
  shotChargeTime: 0.7, // seconds holding shoot to reach full power
  shotRise: 260, // upward velocity given to a full-power shot
  gravity: 620, // pulls a rising ball back down
  keeperSpeed: 300,
  keeperDiveSpeed: 540,
  aiReaction: 0.35, // seconds before the AI reacts to a loose ball
  aiPassChance: 0.45, // chance the AI passes instead of dribbling each look
  aiShootRange: 250, // AI shoots inside this distance to the goal
  goalCelebrateSeconds: 2.6,
  kickoffCountdown: 3,
};

export const CROWD = {
  rowsTop: 3,
  rowsBottom: 3,
  dotsPerRow: 72,
};

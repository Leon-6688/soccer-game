# soccer-game

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Leon-6688/soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Leon-6688/soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

**Backyard Strikers** — a two-minute street soccer showdown you play in the browser. Azure FC vs Crimson Rovers on a marked pitch with a roaring crowd: dribble, sprint, pass, charge up a rising shot and beat the keeper, then settle it from the spot in a five-kick penalty shootout. No build step, no network — just open it and play.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser.

## How to play

- **Move** — WASD or arrow keys (you control the player nearest the ball)
- **Sprint** — hold Shift (drains stamina, shown as a ring around your player)
- **Shoot** — hold Space to charge power, release to strike at the far corner
- **Pass** — X, to the best-placed teammate in the direction you face
- **Tackle** — C, lunge for the ball when defending
- **Penalties** — aim with the mouse, click to shoot; when keeping, move the mouse and click to dive
- **Mute** — M · **Restart** — R · **Menu** — Esc · **1** match / **2** penalties from the menu

## The match

A full match lasts 2:00 on the clock, with a scoreboard, kickoff countdowns, goal celebrations with a jumping crowd and a goal horn, and a full-time screen with the scorers and the result. The AI presses, tackles, passes and shoots, its keeper holds the line and dives at shots, and your teammates hold their shape and drift with the play. Win, lose or draw — press R and go again.

## Files

- `game/` — the game itself, plain static files (`index.html` + `src/*.js`, no libraries)
- `game/src/config.js` — teams, formations and every tuning number
- `game/src/physics.js` — ball, dribbling, tackles and shots
- `game/src/ai.js` — teammates, opponents and goalkeepers
- `game/src/match.js` — the match: clock, score, kickoffs and goals
- `game/src/penalty.js` — the five-kick shootout with sudden death
- `game/src/render.js` — pitch, crowd, players, ball and scoreboard
- `game/src/audio.js` — all sound synthesized live with the Web Audio API
- `screenshots/` — screenshots of the real game running

---

<sub>Entered on [make.fun](https://make.fun/?ref=f1ws7mkx&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>

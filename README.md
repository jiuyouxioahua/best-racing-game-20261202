# Sunset Ridge Grand Prix

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/jiuyouxioahua/best-racing-game-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/jiuyouxioahua/best-racing-game-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A complete, original top-down racing game for the make.fun
`best-racing-game-20261202-2000` bounty. Six cars, three laps, one sunset
circuit — brake late, drift the hairpin, win it on the road.

## Play

Open `game/index.html` in desktop Chrome (or run `node serve.ts` and open
http://localhost:8080). No build step, no network requests: every file the
game loads lives under `game/`.

- **Pick a car** on the title screen: Falcon GT (balanced), Comet S (top
  speed) or Badger R (grip and launch). Click a card or use ← → + Enter.
- **Drive** with ↑ ↓ ← → or W A S D. Space is the handbrake — flick it on
  corner entry to drift. P pauses, M mutes.
- **Race**: three laps against five rivals. The countdown lights go
  3-2-1-GO; the HUD shows lap, position, race time, last/best lap and speed
  in km/h. Grass slows you down, the run-off edge scrapes sparks off, and
  the field rubber-bands gently so it stays close to the flag.

## What is in the repo

- `game/` — the game itself, plain static files:
  - `game/index.html` — the page
  - `game/src/config.js` — tuning, colours, cars, track constants
  - `game/src/track.js` — the Sunset Ridge circuit (Catmull-Rom spline)
  - `game/src/car.js` — arcade physics with a drift model
  - `game/src/ai.js` — rival autopilot and rubber-banding
  - `game/src/race.js` — grid, countdown, laps, timing, positions
  - `game/src/render.js` — canvas drawing: track, cars, HUD, screens
  - `game/src/audio.js` — synthesised engine, beeps and skid (WebAudio)
  - `game/src/input.js` — keyboard and mouse
  - `game/src/shots.js` — deterministic staged scenes for screenshots
  - `game/src/main.js` — boot and the fixed-step loop
- `screenshots/` — four screenshots taken from the game's own code
  (`shots.json` lists the `?shot=` scene behind each one)
- `main.ts` — the entry program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `serve.ts` — a tiny static server for local play-testing

## Screenshots

The four staged scenes are deterministic: `?shot=start|race|drift|finish`
with `&seed=7` plays the real rules forward from a fresh grid and paints the
frame, so the same seed always gives the same shot.

## License

MIT — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=3hgq97wf&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>

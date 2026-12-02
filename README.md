# Sunset Coast Grand Prix — a top-down racing game

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/wantakimax6/best-racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/wantakimax6/best-racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![repo](https://img.shields.io/badge/repo-wantakimax6%2Fbest--racing--game-blue)](https://github.com/wantakimax6/best-racing-game)
[![license](https://img.shields.io/badge/license-MIT-green)](LICENSE)

**Sunset Coast Grand Prix** is a complete top-down arcade racing game built
for the [make.fun bounty **best-racing-game-20261202-2000**](https://make.fun/bounty/best-racing-game-20261202-2000)
("Make the best racing game"). It runs entirely offline from static files:
no library, no network request — every sound is synthesised live with
WebAudio and every pixel is drawn by the game's own canvas code.

## The race

Four cars, three laps, one sunset. You are **EMBER #7**, the red car with
the white ring, starting at the back of the grid on the Sunset Coast
circuit: a long start straight past the grandstands, a hairpin, an S-curve
across the top, and a sweeping seaside bend with the ocean on your right.
First across the checkered line wins.

## The drivers

- **EMBER #7 (you)** — red, wedge nose. The car to beat.
- **AZZURA #2** — blue, wedge nose. The fastest rival; beat her and you win.
- **VERDE #5** — green, round nose. Smooth through the corners.
- **SOL #9** — yellow, flat nose. Loves the boost pads.

## How to play

- **Drive:** W / ↑ accelerate, S / ↓ brake and reverse, A D / ← → steer.
- **Drift:** steer hard at speed and the rear steps out — skid marks, smoke
  and a squeal, and you keep most of your speed if you hold it.
- **Boost pads:** orange chevrons on the racing line give a 1.25 s boost.
  Three of them per lap; the fast line runs over all three.
- **Off track:** grass and sand slow you down and kick up dust. The wall
  scrapes, sparks and scrubs your speed — it never stops you dead.
- **Pause:** P or Esc, or click the ❚❚ button. **Mute:** M or the ♪ button.
- **Mouse:** Start Race, Resume and Race Again are all clickable buttons.

The HUD shows the lap (LAP 1/3), your position (P1–P4), race time, best
lap, speed in km/h with a speed bar, and a live minimap of the whole
circuit. Cross the line after lap 3 and the results table shows the finish
order, best laps and gaps.

## The circuit

A closed coastal loop about 10 km a lap in game units, built from a
Catmull-Rom spline through 15 control points: start straight, sweeper,
seaside bend, top kink, S-curves and a left hairpin home. Red/white curbs
mark the outside of every sharp bend, numbered T1–T5 boards name the
corners, tyre stacks guard the run-offs, and palm trees, tents, a lake and
the sea fill the infield and the coast.

## Files

- `main.ts` — the entry program: copies `game/` and `screenshots/` to
  `/output` and writes `/output/dossier.json` with the vendored library.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `game/index.html` — the page; open it from any static server.
- `game/src/config.js` — every tunable number: track, cars, race, view.
- `game/src/track.js` — the circuit spline, samples, curvature, lookups.
- `game/src/physics.js` — car physics, walls, boost pads, laps, positions.
- `game/src/ai.js` — the rival drivers and their rubber-banding.
- `game/src/race.js` — the race: cars, clock, standings, finish.
- `game/src/render.js` — the coast, the track, the cars, the HUD, screens.
- `game/src/particles.js` — skid marks, dust, sparks, flames, confetti.
- `game/src/audio.js` — synthesised engine, skid, beeps, chimes, fanfare.
- `game/src/input.js` — keyboard and mouse.
- `game/src/shots.js` — staged screenshot scenes with an autopilot.
- `game/src/main.js` — boot, the fixed-step loop, the five screens.
- `game/src/random.js` — seeded random numbers for reproducible races.
- `screenshots/` — 1-start, 2-play, 3-battle, 4-end, real renders of the
  game's own code (`?shot=start|play|battle|end&seed=7`).

## Play it

```sh
node serve.ts            # serves game/ on http://localhost:8080
```

Open http://localhost:8080, press Enter or click **START RACE**, and hold
W when the lights go out. `?seed=N` fixes the race; `?shot=…` stages a
screenshot scene instead of running the loop.

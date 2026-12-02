# Dustline Grand Prix

[![Make.fun bounty](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Rank](https://make.fun/badge/best-racing-game-20261202-2000/Rieee-delrey/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Reward](https://make.fun/badge/best-racing-game-20261202-2000/Rieee-delrey/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A top-down 2D arcade racer, built for the [make.fun best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000). Three laps, seven rivals, one dusty crown.

## The game

You start at the back of an 8-car grid and fight through the field over 3 laps. Four cars with genuinely different handling (a balanced all-rounder, a straight-line missile, a grip car that launches hard, a drift master), three tracks with different characters (a fast sweeper loop, a three-hairpin pass, a long straight into a brutal hairpin), drift boosts you earn by sliding, boost pads on the road, off-track drag, wall scrapes, rubber-band rivals that brake early for corners and overtake, a live minimap, lap and best-lap times, and a results table when the last car comes home.

Everything is drawn in code on a canvas. No images, no audio files, no network calls while playing. The engine hum, the countdown beeps and the lap chime are synthesised in the browser.

## How to play

Open `game/index.html` in a browser, or serve the folder and visit it:

```sh
node serve.ts
# game/ is on http://localhost:8080
```

On the title screen pick a track with Left/Right and a car with Up/Down, then press Enter to race.

- Arrows or WASD drive, Space drifts (hold it through a corner to fill the boost meter, release it for a boost)
- P pauses, Enter races again from the results screen
- The best lap is remembered between visits

## Structure

- `game/index.html` — the page and the canvas
- `game/src/main.js` — boot, the fixed-step loop, the four screens
- `game/src/config.js` — tracks, cars, tuning numbers
- `game/src/tracks.js` — Catmull-Rom track loops and the geometry the rest of the game reads
- `game/src/physics.js` — one car, one fixed step: drift, off-track drag, wall scrape, boost pads
- `game/src/ai.js` — rival autopilot: racing line, corner-speed braking, rubber band, overtaking
- `game/src/race.js` — countdown, checkpointed laps, positions, times
- `game/src/world.js` — the track, the cars, the race, particles and skid marks, with no drawing in it
- `game/src/render.js` — the baked track layer, the cars, the HUD, the title and results screens
- `game/src/shots.js` — the four screenshot scenes (`?shot=start|play|drift|end&seed=1`)
- `game/src/input.js` — keyboard, with a gamepad-shaped action set
- `game/src/audio.js` — synthesised engine, beeps and chimes
- `game/src/random.js` — the seeded RNG behind the track decorations
- `main.ts` — copies `game/` and `screenshots/` to the output and writes the dossier
- `screenshots/` — the four entry screenshots, taken headlessly at seed 1

## Screenshots

The four entry shots are `screenshots/1-start.jpg` (the grid under the lights), `2-play.jpg` (mid-race, mid-pack), `3-drift.jpg` (a drift through a Serpent Pass hairpin, smoke and skid marks), and `4-end.jpg` (the results table after a full race).

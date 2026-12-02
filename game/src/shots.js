// The screenshot scenes behind ?shot=start|play|drift|end. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered
// by the same autopilot the rivals use, so the frame is what a real race
// looks like and the same seed always gives the same frame.

import { STEP } from './config.js';
import { createRival, driveRival } from './ai.js';
import { RACE_DONE } from './race.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

/** The player's own autopilot: the rival driver at a skilled-human pace, no offset. */
function playerAutopilot(world) {
  const rival = createRival(world.state.cars[0], 1.12, 0);
  return () => driveRival(rival, world.state.track, world.state.race.state.progress[0], STEP, world.state.cars);
}

function runSeconds(world, seconds, drivePlayer) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const input = drivePlayer ? drivePlayer() : { steer: 0, throttle: 0, brake: 0, drift: false };
    world.step(STEP, input);
  }
}

/**
 * Set the world to the named scene and return the screen to draw over it and
 * the best lap to show.
 */
export function stageShot(name, world) {
  const state = world.state;
  world.reset();
  if (name !== 'play' && name !== 'drift' && name !== 'end') {
    // Start: the grid under the lights, engines ready, lap 1 about to begin.
    state.race.state.countdown = 2.4;
    return { screen: SCREEN_PLAY, best: null };
  }
  if (name === 'drift') {
    // The car is dropped 15 m before the sharpest hairpin at speed and held
    // in a drift through it, so the frame catches the car sideways with
    // smoke and skid marks behind it.
    const corner = state.track.sharpestCorner();
    const entry = state.track.pointAt(corner - 15);
    const player = state.cars[0];
    player.x = entry.x;
    player.y = entry.y;
    player.angle = entry.angle;
    const dir = { x: Math.cos(entry.angle), y: Math.sin(entry.angle) };
    player.vx = dir.x * 50;
    player.vy = dir.y * 50;
    player.speed = 50;
    const near = state.track.nearest(player.x, player.y, 0);
    player.s = near.s; player.lateral = near.lateral; player.hint = near.index;
    state.race.state.phase = 1;
    state.race.state.countdown = 0;
    // Clear the frame: the rivals race on the far side of the track, so the
    // hairpin shows only the player's drift, its smoke and its skid marks.
    for (let i = 1; i < state.cars.length; i += 1) {
      const rival = state.cars[i];
      const p = state.track.pointAt(corner + 1200 + i * 120);
      rival.x = p.x; rival.y = p.y; rival.angle = p.angle;
      rival.vx = Math.cos(p.angle) * 40;
      rival.vy = Math.sin(p.angle) * 40;
      rival.speed = 40;
      const n = state.track.nearest(rival.x, rival.y, 0);
      rival.s = n.s; rival.lateral = n.lateral; rival.hint = n.index;
      state.race.state.prevS[i] = rival.s;
    }
    const drive = playerAutopilot(world);
    for (let i = 0; i < Math.floor(1.0 / STEP); i += 1) {
      const input = drive();
      input.drift = true;
      input.throttle = 1;
      // Turn hard into the corner: the autopilot alone steers too gently
      // for a visible slide, so its steer is amplified for this staged shot.
      input.steer = Math.max(-1, Math.min(1, input.steer * 3));
      world.step(STEP, input);
    }
    return { screen: SCREEN_PLAY, best: null };
  }
  if (name === 'end') {
    // A whole race, autopilot against autopilot, until the player finishes.
    const drive = playerAutopilot(world);
    const cap = Math.floor(600 / STEP);
    for (let i = 0; i < cap; i += 1) {
      world.step(STEP, drive());
      if (state.race.state.phase === RACE_DONE) break;
    }
    return { screen: SCREEN_OVER, best: state.race.state.bestLap[0] };
  }
  // Play: twenty seconds into the race, mid-pack, the field still close.
  const drive = playerAutopilot(world);
  runSeconds(world, 3.2, () => ({ steer: 0, throttle: 0, brake: 0, drift: false }));
  runSeconds(world, 20, drive);
  return { screen: SCREEN_PLAY, best: state.race.state.bestLap[0] };
}

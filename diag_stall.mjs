// Diagnose the Ridge Circuit stall: log every second the player is slower
// than 3 m/s, with track position, heading error and lateral offset.
import { createRandom } from './game/src/random.js';
import { createWorld } from './game/src/world.js';
import { createRival, driveRival } from './game/src/ai.js';
import { STEP } from './game/src/config.js';

const world = createWorld(createRandom(1), 2, 0);
const state = world.state;
const playerRival = createRival(state.cars[0], 1.0, 0);
let slow = 0;
let steps = 0;
const cap = Math.floor(400 / STEP);
while (steps < cap) {
  const input = driveRival(playerRival, state.track, state.race.state.progress[0], STEP);
  world.step(STEP, input);
  steps += 1;
  const car = state.cars[0];
  const t = steps * STEP;
  if (Math.abs(car.speed) < 3) {
    slow += 1;
    if (slow % 60 === 1) {
      const p = state.track.pointAt(car.s);
      let err = Math.atan2(Math.sin(car.angle - p.angle), Math.cos(car.angle - p.angle));
      console.log(`t=${t.toFixed(1)}s slow=${(slow * STEP).toFixed(1)}s s=${car.s.toFixed(0)}/${state.track.length.toFixed(0)} lat=${car.lateral.toFixed(0)} angleErr=${(err * 180 / Math.PI).toFixed(0)}deg speed=${car.speed.toFixed(1)}`);
    }
  } else {
    slow = 0;
  }
  if (state.race.state.phase === 2) break;
}
console.log('done, race time', state.race.state.time.toFixed(1));

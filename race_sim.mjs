// Headless race simulation: no DOM, no rendering. Drives the real world with
// the rival autopilot (and the same autopilot for the player) and reports
// whether every car finishes 3 laps, the lap times, and the finishing order.
// Run: node race_sim.mjs [trackIndex] [playerSkill]
import { createRandom } from './game/src/random.js';
import { createWorld } from './game/src/world.js';
import { createRival, driveRival } from './game/src/ai.js';
import { STEP, TRACKS } from './game/src/config.js';

const trackIndex = Number.parseInt(process.argv[2] ?? '0', 10);
const playerSkill = Number.parseFloat(process.argv[3] ?? '1.0');

const world = createWorld(createRandom(1), trackIndex, 0);
const state = world.state;
const playerRival = createRival(state.cars[0], playerSkill, 0);
let steps = 0;
const cap = Math.floor(600 / STEP);
let stuck = 0;
let lastProgress = 0;
while (steps < cap) {
  const input = driveRival(playerRival, state.track, state.race.state.progress[0], STEP, state.cars);
  world.step(STEP, input);
  steps += 1;
  if (state.race.state.phase === 2) break;
  // A car that makes no progress for 20 s is stuck.
  if (steps % 1200 === 0) {
    const p = state.race.state.progress[0];
    if (p - lastProgress < 1) stuck += 1;
    lastProgress = p;
  }
}
const race = state.race.state;
console.log(`track: ${TRACKS[trackIndex].name}  playerSkill: ${playerSkill}  time: ${race.time.toFixed(1)}s  phase: ${race.phase} (2=done)  stuckFlags: ${stuck}`);
console.log(`player finish: ${race.finishTime[0] === null ? 'DNF' : race.finishTime[0].toFixed(1) + 's'}  position: P${race.positions.indexOf(0) + 1}`);
for (let p = 0; p < state.cars.length; p += 1) {
  const i = race.positions[p];
  const c = state.cars[i];
  console.log(`  P${p + 1} ${c.driver.padEnd(5)} ${c.def.name.padEnd(7)} laps=${race.laps[i]} best=${race.bestLap[i] === null ? '  -  ' : race.bestLap[i].toFixed(3)} finish=${race.finishTime[i] === null ? 'DNF' : race.finishTime[i].toFixed(1)}`);
}

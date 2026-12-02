// Diagnose the drift shot: teleport the player to the sharpest hairpin and
// log speed, lateral velocity, drifting flag and off-track state while the
// drift input is held, so the shot can be staged where the car actually slides.
import { createRandom } from './game/src/random.js';
import { createWorld } from './game/src/world.js';
import { createRival, driveRival } from './game/src/ai.js';
import { STEP } from './game/src/config.js';

const trackIndex = Number.parseInt(process.argv[2] ?? '1', 10);
const entrySpeed = Number.parseFloat(process.argv[3] ?? '50');
const entryBack = Number.parseFloat(process.argv[4] ?? '15');
const world = createWorld(createRandom(1), trackIndex, 0);
const state = world.state;
world.reset();
const corner = state.track.sharpestCorner();
const entry = state.track.pointAt(corner - entryBack);
const player = state.cars[0];
player.x = entry.x; player.y = entry.y; player.angle = entry.angle;
player.vx = Math.cos(entry.angle) * entrySpeed;
player.vy = Math.sin(entry.angle) * entrySpeed;
player.speed = entrySpeed;
const near = state.track.nearest(player.x, player.y, 0);
player.s = near.s; player.lateral = near.lateral; player.hint = near.index;
state.race.state.phase = 1;
state.race.state.countdown = 0;
const rival = createRival(player, 1.12, 0);
console.log(`track ${state.track.def.name} length ${state.track.length.toFixed(0)} sharpest s=${corner.toFixed(0)} entry s=${(corner - entryBack).toFixed(0)} curve=${state.track.curvatureAt(corner).toFixed(4)}`);
for (let i = 0; i < Math.floor(2.0 / STEP); i += 1) {
  const input = driveRival(rival, state.track, state.race.state.progress[0], STEP, state.cars);
  input.drift = true;
  input.throttle = 1;
  world.step(STEP, input);
  if (i % 12 === 0) {
    const fx = Math.cos(player.angle), fy = Math.sin(player.angle);
    const vLat = player.vx * -fy + player.vy * fx;
    const vFwd = player.vx * fx + player.vy * fy;
    console.log(`t=${(i * STEP).toFixed(2)}s speed=${player.speed.toFixed(1)} vFwd=${vFwd.toFixed(1)} vLat=${vLat.toFixed(1)} drifting=${player.drifting} offTrack=${player.offTrack} boost=${player.boostMeter.toFixed(2)} s=${player.s.toFixed(0)} steer=${input.steer.toFixed(2)} brake=${input.brake}`);
  }
}

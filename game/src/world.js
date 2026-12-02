// The world: the track, the cars, the race, the particles and the skid
// marks, with no drawing and no browser in it. step() advances one fixed
// step and returns what happened as race events, so the caller can react
// (sounds, announcements) without the world knowing about screens.

import { CARS, GRID, LAPS, PARTICLES, RIVALS, SKIDS, STEP, TRACKS } from './config.js';
import { buildTrack } from './tracks.js';
import { collideCars, createCar, stepCar } from './physics.js';
import { createRival, driveRival } from './ai.js';
import { createRace } from './race.js';

export function createWorld(random, trackIndex, carIndex) {
  const trackDef = TRACKS[trackIndex];
  const track = buildTrack(trackDef);
  const cars = [];
  const rivals = [];
  const particles = [];
  for (let i = 0; i < PARTICLES; i += 1) {
    particles.push({ x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 3, kind: 'smoke' });
  }
  const skids = [];
  for (let i = 0; i < SKIDS; i += 1) {
    skids.push({ x1: 0, y1: 0, x2: 0, y2: 0, life: 0, max: 1 });
  }
  let skidCursor = 0;
  let particleCursor = 0;

  function spawnParticle(kind, x, y, vx, vy, size, life) {
    const p = particles[particleCursor];
    particleCursor = (particleCursor + 1) % PARTICLES;
    p.kind = kind;
    p.x = x; p.y = y; p.vx = vx; p.vy = vy;
    p.size = size; p.life = life; p.max = life;
  }

  function emit(kind, car) {
    const backX = car.x - Math.cos(car.angle) * 16;
    const backY = car.y - Math.sin(car.angle) * 16;
    if (kind === 'smoke') {
      spawnParticle('smoke', backX, backY, (random() - 0.5) * 24, (random() - 0.5) * 24, 7 + random() * 6, 0.9);
    } else if (kind === 'dust') {
      spawnParticle('dust', backX, backY, (random() - 0.5) * 40, (random() - 0.5) * 40, 5 + random() * 5, 0.7);
    } else if (kind === 'scrape') {
      spawnParticle('spark', car.x, car.y, (random() - 0.5) * 120, (random() - 0.5) * 120, 2.5, 0.35);
    } else if (kind === 'boost') {
      for (let i = 0; i < 6; i += 1) {
        spawnParticle('flame', backX, backY, -Math.cos(car.angle) * (60 + random() * 60) + (random() - 0.5) * 30, -Math.sin(car.angle) * (60 + random() * 60) + (random() - 0.5) * 30, 3 + random() * 3, 0.4);
      }
    }
  }

  function placeOnGrid() {
    // Two columns, rows 30 m apart behind the start line. The fastest rivals
    // qualify at the front and the player starts at the back, so there is a
    // field to fight through; rivals are created fastest-first.
    const start = track.pointAt(0);
    for (let i = 0; i < GRID; i += 1) {
      const row = i === 0 ? (GRID / 2 - 1) : Math.floor((i - 1) / 2);
      const col = i % 2 === 0 ? -1 : 1;
      const s = track.length - (row * 30 + 18);
      const p = track.pointAt(s);
      const nx = -Math.sin(p.angle);
      const ny = Math.cos(p.angle);
      const car = cars[i];
      car.x = p.x + nx * col * 22;
      car.y = p.y + ny * col * 22;
      car.angle = p.angle;
      car.vx = 0; car.vy = 0; car.speed = 0;
      car.boostMeter = 0; car.boostTime = 0; car.padCooldown = 0;
      car.drifting = false; car.scrape = 0;
      const near = track.nearest(car.x, car.y, 0);
      car.s = near.s; car.lateral = near.lateral; car.hint = near.index;
      car.raceProgress = car.s;
    }
    void start;
  }

  // Build the grid: the player first, then the seven rivals.
  {
    const playerDef = CARS[carIndex];
    const player = createCar(track, playerDef, 0, 0, 0);
    player.driver = 'You';
    player.number = 1;
    cars.push(player);
    const skills = [0.97, 0.95, 0.93, 0.9, 0.88, 0.85, 0.82];
    const offsets = [-26, 18, -12, 26, -30, 8, -6];
    for (let i = 0; i < RIVALS.length; i += 1) {
      const r = RIVALS[i];
      const c = createCar(track, CARS[r.car], 0, 0, 0);
      c.driver = r.name;
      c.number = i + 2;
      cars.push(c);
      rivals.push(createRival(c, skills[i], offsets[i]));
    }
  }

  const race = createRace(track, cars);

  function reset() {
    placeOnGrid();
    for (const p of particles) p.life = 0;
    for (const s of skids) s.life = 0;
    race.reset();
  }

  function recordSkid(car) {
    const backX = car.x - Math.cos(car.angle) * 14;
    const backY = car.y - Math.sin(car.angle) * 14;
    const px = -Math.sin(car.angle);
    const py = Math.cos(car.angle);
    for (const side of [-7, 7]) {
      const s = skids[skidCursor];
      skidCursor = (skidCursor + 1) % SKIDS;
      s.x1 = backX + px * side;
      s.y1 = backY + py * side;
      s.x2 = s.x1 - car.vx * STEP * 2;
      s.y2 = s.y1 - car.vy * STEP * 2;
      s.life = 8;
      s.max = 8;
    }
  }

  /**
   * One fixed step. `input` drives the player's car; rivals drive themselves.
   * During the countdown every car waits. Returns the race events of the step.
   */
  function step(dt, input) {
    const running = race.state.phase === 1;
    const player = cars[0];
    const playerInput = running ? input : { steer: 0, throttle: 0, brake: 0, drift: false };
    stepCar(player, playerInput, dt, track, emit);
    if (player.drifting) recordSkid(player);
    for (const rival of rivals) {
      const rInput = running ? driveRival(rival, track, race.state.progress[0], dt, cars) : { steer: 0, throttle: 0, brake: 0, drift: false };
      stepCar(rival.car, rInput, dt, track, emit);
      if (rival.car.drifting) recordSkid(rival.car);
    }
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) collideCars(cars[i], cars[j]);
    }
    for (const p of particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (const s of skids) {
      if (s.life > 0) s.life -= dt;
    }
    return race.update(dt);
  }

  const state = { cars, track, race, particles, skids, trackIndex, carIndex };
  reset();
  return { state, reset, step, placeOnGrid };
}

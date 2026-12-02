// Car physics: one car, one fixed step. A car has a heading and a velocity
// vector; when it drifts the velocity lags the heading, so the car slides
// sideways and leaves smoke and skid marks. Off the asphalt it drags and
// kicks up dust; past the edge it scrapes the wall and loses speed. Boost
// pads and drift boosts stretch the top speed for a short time.

export function createCar(track, carDef, x, y, angle) {
  return {
    def: carDef,
    x, y, angle,
    vx: 0, vy: 0,
    speed: 0,
    s: 0, lateral: 0, hint: 0,
    offTrack: false,
    drifting: false,
    boostMeter: 0,
    boostTime: 0,
    padCooldown: 0,
    scrape: 0,
  };
}

const DRAG = 0.08;
const OFF_DRAG = 2.2;
const BRAKE_DECEL = 55;
const REVERSE_ACCEL = 18;
const MAX_REVERSE = 12;

/** Advance one car by dt. `input` is {steer, throttle, brake, drift}. Returns events as flags. */
export function stepCar(car, input, dt, track, emit) {
  const def = car.def;
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  let vForward = car.vx * fx + car.vy * fy;
  let vLat = car.vx * -fy + car.vy * fx;

  // Boost stretches the top speed while it lasts.
  let top = def.top;
  if (car.boostTime > 0) {
    top *= 1.28;
    car.boostTime -= dt;
  }
  if (car.padCooldown > 0) car.padCooldown -= dt;

  // Pedals: throttle fades as the car nears its top speed, brake stops it,
  // and braking at a standstill reverses.
  if (input.throttle > 0 && vForward < top) {
    vForward += def.accel * (1 - Math.max(0, vForward) / top) * dt;
  }
  if (input.brake > 0) {
    if (vForward > 0.5) vForward -= BRAKE_DECEL * dt;
    else vForward = Math.max(-MAX_REVERSE, vForward - REVERSE_ACCEL * dt);
  }
  vForward -= vForward * DRAG * (vForward > 0 ? 1 : 0.4) * dt * 0.4;
  if (vForward < 0 && input.throttle === 0 && input.brake === 0) {
    vForward = Math.min(0, vForward + 20 * dt);
  }

  // Steering: sharper at low speed, duller flat out, much sharper drifting.
  const speedAbs = Math.abs(vForward);
  const steerAuthority = Math.min(1, speedAbs / 8 + 0.22);
  const maxTurn = (2.7 - Math.min(1.5, speedAbs / 55)) * (input.drift ? 1.65 : 1);
  const dir = vForward >= 0 ? 1 : -1;
  car.angle += input.steer * maxTurn * steerAuthority * dir * dt;

  // Lateral grip: high on the road, low while drifting, so the car slides.
  const grip = input.drift && speedAbs > 18 ? 1.4 : 6.5 * def.grip;
  vLat *= Math.exp(-grip * dt);

  // Drifting kicks the rear out: steering while drifting feeds lateral
  // velocity, so the car slides sideways instead of only turning sharper.
  // Without this the slide never starts, because the velocity is rebuilt
  // along the heading every step and the lateral component stays zero.
  if (input.drift && speedAbs > 18) {
    vLat += input.steer * 36 * dt;
  }

  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  car.vx = nfx * vForward - nfy * vLat;
  car.vy = nfy * vForward + nfx * vLat;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);

  // Where the car is on the track, and whether it is off the asphalt.
  const near = track.nearest(car.x, car.y, car.hint);
  car.s = near.s;
  car.lateral = near.lateral;
  car.hint = near.index;
  const wasOff = car.offTrack;
  car.offTrack = Math.abs(car.lateral) > track.halfWidth;
  if (car.offTrack) {
    car.vx *= Math.exp(-OFF_DRAG * dt);
    car.vy *= Math.exp(-OFF_DRAG * dt);
    car.speed = Math.hypot(car.vx, car.vy);
    if (emit) emit('dust', car);
    // Past the wall: shove the car back and scrape speed off.
    const over = Math.abs(car.lateral) - track.halfWidth - 24;
    if (over > 0) {
      const p = track.pointAt(car.s);
      const nx = -Math.sin(p.angle);
      const ny = Math.cos(p.angle);
      const push = (car.lateral > 0 ? -1 : 1) * over;
      car.x += nx * push;
      car.y += ny * push;
      car.vx *= 0.94;
      car.vy *= 0.94;
      car.scrape = 0.25;
      if (emit) emit('scrape', car);
    }
  } else if (wasOff) {
    car.scrape = 0;
  }
  if (car.scrape > 0) car.scrape -= dt;

  // Drift: sliding builds the boost meter; letting go with a full meter fires it.
  const sliding = input.drift && speedAbs > 18 && Math.abs(vLat) > 4;
  if (sliding) {
    car.drifting = true;
    car.boostMeter = Math.min(1, car.boostMeter + dt * 0.45);
    if (emit) emit('smoke', car);
  } else {
    if (car.drifting && car.boostMeter > 0.35) {
      car.boostTime = (0.5 + car.boostMeter) * def.driftBoost;
      if (emit) emit('boost', car);
    }
    car.drifting = false;
    car.boostMeter = Math.max(0, car.boostMeter - dt * 0.25);
  }

  // Boost pads: crossing one fires a short boost, once per pass.
  if (car.padCooldown <= 0) {
    for (let i = 0; i < track.pads.length; i += 1) {
      const pad = track.pads[i];
      const d = Math.abs(((car.s - pad.s + track.length * 1.5) % track.length) - track.length * 0.5);
      if (d < 14 && Math.abs(car.lateral) < track.halfWidth) {
        car.boostTime = Math.max(car.boostTime, 1.1);
        car.padCooldown = 4;
        if (emit) emit('boost', car);
        break;
      }
    }
  }
  return car;
}

/** Push two overlapping cars apart and trade a little speed between them. */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = 30;
  if (d === 0 || d >= min) return;
  const nx = dx / d;
  const ny = dy / d;
  const push = (min - d) / 2;
  a.x -= nx * push; a.y -= ny * push;
  b.x += nx * push; b.y += ny * push;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel < 0) {
    const j = -rel * 0.4;
    a.vx -= nx * j; a.vy -= ny * j;
    b.vx += nx * j; b.vy += ny * j;
  }
}

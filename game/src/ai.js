// Rival autopilot: chase a point ahead on the racing line, brake early for
// corners, and rubber-band to the player so the field stays close for a whole
// race. Each rival has its own skill and its own lateral offset, so the cars
// spread across the road instead of queuing in one line.

export function createRival(car, skill, offset) {
  return { car, skill, offset, targetSpeed: car.def.top };
}

/** Steer toward a point `ahead` metres up the track from the car's position. */
function steerToward(car, track, ahead, lateralOffset) {
  const p = track.pointAt(car.s + ahead);
  const nx = -Math.sin(p.angle);
  const ny = Math.cos(p.angle);
  const tx = p.x + nx * lateralOffset;
  const ty = p.y + ny * lateralOffset;
  const want = Math.atan2(ty - car.y, tx - car.x);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  return Math.max(-1, Math.min(1, diff * 2.4));
}

/**
 * The fastest the car should be going, from the sharpest corner in the next
 * 200 metres: a corner that rewards braking early, not late.
 */
function cornerSpeed(car, track, skill) {
  // A more skilled driver carries more lateral g through a corner, so skill
  // sets the pace in the bends as well as on the straights.
  const latG = 24 + 16 * skill;
  let fastest = car.def.top * skill;
  for (const ahead of [40, 80, 130]) {
    const c = track.curvatureAt(car.s + ahead);
    if (c > 0.004) {
      // v = sqrt(lateral accel / curvature), capped by the car's top speed.
      fastest = Math.min(fastest, Math.sqrt(latG / c));
    }
  }
  return fastest;
}

export function driveRival(rival, track, playerProgress, dt, cars) {
  const car = rival.car;
  const lookahead = 26 + Math.abs(car.speed) * 0.85;
  let target = cornerSpeed(car, track, rival.skill);

  // Rubber-band: a rival far ahead eases off, one far behind pushes on.
  const gap = playerProgress - (car.raceProgress ?? 0);
  if (gap > 160) target *= 1.07;
  else if (gap < -160) target *= 0.93;

  // Overtake: a slower car on my line, close ahead, and I step to the
  // clearer side instead of sitting in its wake for a whole lap.
  let offset = rival.offset;
  if (cars) {
    let best = null;
    let bestDs = 70;
    for (const other of cars) {
      if (other === car) continue;
      const ds = (((other.s - car.s) % track.length) + track.length) % track.length;
      if (ds > 0.5 && ds < bestDs && Math.abs(other.lateral - car.lateral) < 26) {
        best = other;
        bestDs = ds;
      }
    }
    if (best && target > Math.abs(best.speed) + 1) {
      offset = (best.lateral >= car.lateral ? -1 : 1) * 32;
    }
  }
  const steer = steerToward(car, track, lookahead, offset);
  const speed = Math.abs(car.speed);
  const throttle = speed < target ? 1 : 0;
  const brake = speed > target + 4 ? 1 : 0;
  // Drift the tight corners the way a show-off would: only when quick enough.
  const drift = track.curvatureAt(car.s + 55) > 0.016 && speed > 30 && Math.abs(steer) > 0.55;
  return { steer, throttle, brake, drift };
}

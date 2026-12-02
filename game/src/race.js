// Race state: the countdown, laps, positions and times. A lap counts only
// when the car crosses the start line after passing both mid-track
// checkpoints, so cutting a corner cannot fake a lap. Positions come from
// total progress (laps times track length plus distance along the track);
// finished cars rank by their finish time.

import { LAPS } from './config.js';

export const RACE_COUNTDOWN = 0;
export const RACE_RUNNING = 1;
export const RACE_DONE = 2;

export function createRace(track, cars) {
  const state = {
    phase: RACE_COUNTDOWN,
    countdown: 3.2,
    time: 0,
    laps: cars.map(() => 0),
    checks: cars.map(() => 0),
    lapStart: cars.map(() => 0),
    lapTimes: cars.map(() => []),
    bestLap: cars.map(() => null),
    finished: cars.map(() => false),
    finishTime: cars.map(() => null),
    positions: cars.map((_, i) => i),
    progress: cars.map(() => 0),
    prevS: cars.map((c) => c.s),
    events: [],
  };

  function reset() {
    state.phase = RACE_COUNTDOWN;
    state.countdown = 3.2;
    state.time = 0;
    for (let i = 0; i < cars.length; i += 1) {
      state.laps[i] = 0;
      state.checks[i] = 0;
      state.lapStart[i] = 0;
      state.lapTimes[i] = [];
      state.bestLap[i] = null;
      state.finished[i] = false;
      state.finishTime[i] = null;
      state.progress[i] = cars[i].s;
      state.prevS[i] = cars[i].s;
    }
    // Positions from the grid order, so the HUD is right even before the
    // lights go out (the countdown does not recompute them).
    state.positions = cars.map((_, i) => i).sort((a, b) => cars[b].s - cars[a].s);
    state.events.length = 0;
  }

  function update(dt) {
    state.events.length = 0;
    if (state.phase === RACE_COUNTDOWN) {
      state.countdown -= dt;
      if (state.countdown <= 0) {
        state.phase = RACE_RUNNING;
        state.events.push({ type: 'go' });
      }
      return state.events;
    }
    if (state.phase !== RACE_RUNNING) return state.events;
    state.time += dt;
    const L = track.length;
    const c1 = L * 0.33;
    const c2 = L * 0.66;
    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i];
      if (state.finished[i]) {
        // A finished car keeps racing until the last car is home, and its
        // progress keeps growing so the gap readout stays live.
        state.progress[i] = state.laps[i] * L + car.s;
        car.raceProgress = state.progress[i];
        continue;
      }
      const prev = state.prevS[i];
      const now = car.s;
      // Passed a mid-track checkpoint (either direction of the wrap handled).
      if (prev < c1 && now >= c1 && state.checks[i] === 0) state.checks[i] = 1;
      if (prev < c2 && now >= c2 && state.checks[i] === 1) state.checks[i] = 2;
      // Crossed the start line after both checkpoints: a lap is done.
      if (prev > L * 0.9 && now < L * 0.1 && state.checks[i] === 2) {
        state.checks[i] = 0;
        state.laps[i] += 1;
        const lapTime = state.time - state.lapStart[i];
        state.lapStart[i] = state.time;
        state.lapTimes[i].push(lapTime);
        if (state.bestLap[i] === null || lapTime < state.bestLap[i]) state.bestLap[i] = lapTime;
        state.events.push({ type: 'lap', car: i, lap: state.laps[i], lapTime });
        if (state.laps[i] >= LAPS) {
          state.finished[i] = true;
          state.finishTime[i] = state.time;
          state.events.push({ type: 'finish', car: i, time: state.time });
        }
      }
      state.prevS[i] = now;
      state.progress[i] = state.laps[i] * L + now;
      car.raceProgress = state.progress[i];
    }
    // Positions: finished cars by finish time, the rest by progress.
    const order = cars.map((_, i) => i).sort((a, b) => {
      if (state.finished[a] && state.finished[b]) return state.finishTime[a] - state.finishTime[b];
      if (state.finished[a]) return -1;
      if (state.finished[b]) return 1;
      return state.progress[b] - state.progress[a];
    });
    state.positions = order;
    if (state.finished.every(Boolean)) {
      state.phase = RACE_DONE;
      state.events.push({ type: 'alldone' });
    }
    return state.events;
  }

  return { state, reset, update };
}

/** "1:23.456" for a lap or race time in seconds. */
export function formatTime(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

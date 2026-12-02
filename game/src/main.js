// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: title,
// play, paused and results.
//
// ?seed=N fixes the track decorations and rival jitter. ?shot=start|play|
// drift|end (with &seed=N) stages that scene instead of running the loop,
// paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, CARS, STEP, TRACKS } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_LEFT, ACTION_PAUSE, ACTION_RIGHT, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { createAudio } from './audio.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const trackParam = Number.parseInt(params.get('track') ?? '', 10);
const carParam = Number.parseInt(params.get('car') ?? '', 10);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
canvas.width = 1280;
canvas.height = 720;

const selection = {
  track: Number.isInteger(trackParam) && trackParam >= 0 && trackParam < TRACKS.length ? trackParam : 0,
  car: Number.isInteger(carParam) && carParam >= 0 && carParam < CARS.length ? carParam : 0,
};

let world = createWorld(createRandom(seed), selection.track, selection.car);
let renderer = createRenderer(canvas, world.state.track, createRandom(seed + 7));
const audio = createAudio();

function readBest() {
  try {
    const v = Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '');
    return Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

let best = readBest();

function rebuild() {
  world = createWorld(createRandom(seed), selection.track, selection.car);
  renderer = createRenderer(canvas, world.state.track, createRandom(seed + 7));
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, selection, performance.now() / 1000);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();
  let lastCount = 4;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each lap.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    rebuild();
    accumulator = 0;
    lastCount = 4;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce(`Racing ${TRACKS[selection.track].name} in the ${CARS[selection.car].name}. 3 laps, 8 cars.`);
  }

  function finishRace() {
    screen = SCREEN_OVER;
    const lap = world.state.race.state.bestLap[0];
    if (lap !== null && (best === null || lap < best)) {
      best = lap;
      saveBest(lap);
    }
    audio.finish();
    announce(`Finished. Best lap ${lap === null ? 'none' : lap.toFixed(3)}.`);
  }

  function handleEvents(events) {
    for (const e of events) {
      if (e.type === 'lap') {
        audio.lap();
        announce(`Lap ${e.lap} done in ${e.lapTime.toFixed(3)} seconds.`);
      } else if (e.type === 'go') {
        audio.count(true);
      } else if (e.type === 'finish' && e.car === 0) {
        // The results screen waits until every car is home, but the driver
        // hears their place right away.
        const pos = world.state.race.state.positions.indexOf(0) + 1;
        announce(`Finished P${pos}. Waiting for the rest of the field.`);
      } else if (e.type === 'alldone') {
        finishRace();
      }
    }
    const count = Math.ceil(world.state.race.state.countdown);
    if (world.state.race.state.phase === 0 && count !== lastCount && count > 0) {
      lastCount = count;
      audio.count(false);
    }
  }

  function handleTitleKeys(actions) {
    if (actions & ACTION_LEFT) {
      selection.track = (selection.track + TRACKS.length - 1) % TRACKS.length;
      rebuild();
    }
    if (actions & ACTION_RIGHT) {
      selection.track = (selection.track + 1) % TRACKS.length;
      rebuild();
    }
    if (actions & ACTION_CONFIRM) startRace();
  }

  function handleActions() {
    const actions = input.takeActions();
    if (screen === SCREEN_TITLE) {
      // Up and down pick the car on the title screen.
      if (actions & ACTION_LEFT || actions & ACTION_RIGHT) handleTitleKeys(actions);
      else if (actions & ACTION_CONFIRM) startRace();
      return;
    }
    if (screen === SCREEN_OVER) {
      if (actions & ACTION_CONFIRM) screen = SCREEN_TITLE;
      return;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
  }

  function step() {
    if (screen !== SCREEN_PLAY) return;
    const drive = {
      steer: input.steer(),
      throttle: input.throttle(),
      brake: input.brake(),
      drift: input.drifting(),
    };
    const events = world.step(STEP, drive);
    audio.engine(Math.abs(world.state.cars[0].speed), world.state.cars[0].def.top);
    handleEvents(events);
    // The player finished but rivals are still racing: keep simulating until all are home.
    if (world.state.race.state.phase === 2) finishRace();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, selection, now / 1000);
  }

  // Leaving the tab pauses a running game rather than letting rivals race unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // Car select on the title screen uses the up/down keys; poll them here so the
  // title keys stay responsive even when no other action fires.
  window.addEventListener('keydown', (event) => {
    if (screen !== SCREEN_TITLE) return;
    if (event.code === 'ArrowUp' || event.code === 'KeyW') {
      selection.car = (selection.car + CARS.length - 1) % CARS.length;
    } else if (event.code === 'ArrowDown' || event.code === 'KeyS') {
      selection.car = (selection.car + 1) % CARS.length;
    }
  });

  announce('Dustline Grand Prix. Pick a track and a car, then press Enter to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

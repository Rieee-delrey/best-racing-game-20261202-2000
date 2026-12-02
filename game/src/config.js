// Every tuning number, colour and car in one place. The world is a fixed
// 2560x1700 area; the renderer shows a 1280x720 window of it that follows
// the player's car, so no rule below depends on the screen size.

export const FIELD = { width: 2560, height: 1700 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A race is 3 laps. */
export const LAPS = 3;

/** Cars on the grid: the player plus 7 rivals. */
export const GRID = 8;

/** Top speed in m/s (x3.6 for the km/h readout). */
export const CARS = [
  { name: 'Comet', color: '#ff4757', dark: '#c0392b', top: 62, accel: 26, grip: 1.0, driftBoost: 1.0, desc: 'Balanced all-rounder' },
  { name: 'Falcon', color: '#2ed573', dark: '#1e8e4f', top: 68, accel: 21, grip: 0.92, driftBoost: 1.0, desc: 'Fastest on the straights' },
  { name: 'Badger', color: '#ffa502', dark: '#cc8400', top: 58, accel: 30, grip: 1.08, driftBoost: 1.0, desc: 'Grips and launches hard' },
  { name: 'Vortex', color: '#70a1ff', dark: '#3d6fd1', top: 60, accel: 24, grip: 0.95, driftBoost: 1.35, desc: 'Drift master, big boosts' },
];

export const RIVALS = [
  { name: 'Rex', car: 1 }, { name: 'Mira', car: 0 }, { name: 'Kiko', car: 3 },
  { name: 'Jax', car: 2 }, { name: 'Luna', car: 1 }, { name: 'Otto', car: 0 },
  { name: 'Zara', car: 3 },
];

/** Track control points (closed Catmull-Rom loops), widths and themes. */
export const TRACKS = [
  {
    name: 'Canyon Loop',
    desc: 'Fast sweepers, one late chicane',
    width: 100,
    points: [[350, 450], [800, 250], [1400, 220], [1950, 300], [2250, 550], [2200, 950], [1850, 1250], [1250, 1400], [650, 1330], [350, 1050], [280, 700]],
    sand: '#c9a06a', sandDark: '#b78d55', rock: '#8a6a45',
  },
  {
    name: 'Serpent Pass',
    desc: 'Three hairpins, no rest',
    width: 92,
    points: [[320, 320], [900, 260], [1450, 380], [1850, 280], [2200, 420], [2050, 720], [1550, 680], [1250, 950], [1650, 1180], [2200, 1120], [2280, 1420], [1750, 1520], [1100, 1470], [620, 1320], [360, 1020], [300, 650]],
    sand: '#c2a878', sandDark: '#ab9263', rock: '#7d6242',
  },
  {
    name: 'Ridge Circuit',
    desc: 'Long straight, brutal hairpin',
    width: 100,
    points: [[420, 880], [850, 320], [1500, 250], [2150, 340], [2350, 680], [2050, 920], [2150, 1250], [1550, 1420], [950, 1380], [520, 1160]],
    sand: '#cfa670', sandDark: '#bd9259', rock: '#8a6a45',
  },
];

/** Boost pads sit at these fractions of each track's length. */
export const BOOST_PADS = [0.24, 0.68];

export const PALETTE = {
  asphalt: '#3a3f4a',
  asphaltLight: '#454b58',
  edge: '#f5f6fa',
  curbA: '#e84118',
  curbB: '#f5f6fa',
  startLine: '#f5f6fa',
  dash: '#d1d8e0',
  grass: '#7a8c5a',
  hudPanel: 'rgba(12, 14, 20, 0.78)',
  hudText: '#f5f6fa',
  hudMuted: '#a4b0be',
  hudAccent: '#ffa502',
  smoke: 'rgba(200, 200, 200, 0.55)',
  dust: 'rgba(201, 160, 106, 0.6)',
  spark: '#ffa502',
  boost: '#00d2ff',
  title: '#ffa502',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best lap is kept between visits (this browser only). */
export const BEST_KEY = 'dustline-grand-prix.best';

/** Fixed particle and skid-mark pools; nothing allocates in the hot loop. */
export const PARTICLES = 240;
export const SKIDS = 420;

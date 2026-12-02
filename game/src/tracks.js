// Track geometry: each track is a closed Catmull-Rom loop through its control
// points, sampled into a dense polyline. Everything else (physics, AI, the
// renderer, the minimap) works off the samples: pointAt(s), nearest(x, y) and
// curvature(s). Nothing here allocates after buildTrack returns.

import { BOOST_PADS } from './config.js';

const SAMPLES_PER_SEGMENT = 48;
const NEAREST_WINDOW = 70;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack(def) {
  const pts = def.points;
  const n = pts.length;
  const xs = [];
  const ys = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SEGMENT; k += 1) {
      const p = catmullRom(p0, p1, p2, p3, k / SAMPLES_PER_SEGMENT);
      xs.push(p[0]);
      ys.push(p[1]);
    }
  }
  const count = xs.length;
  const cum = new Float64Array(count + 1);
  for (let i = 0; i < count; i += 1) {
    const j = (i + 1) % count;
    cum[i + 1] = cum[i] + Math.hypot(xs[j] - xs[i], ys[j] - ys[i]);
  }
  const length = cum[count];
  // Heading per sample, and curvature (rad per metre) from the heading change.
  const heading = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    const j = (i + 1) % count;
    heading[i] = Math.atan2(ys[j] - ys[i], xs[j] - xs[i]);
  }
  const curve = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    let d = heading[(i + 4) % count] - heading[(i - 4 + count) % count];
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    const span = cum[Math.min(i + 4, count)] - cum[Math.max(i - 4, 0)] || 1;
    curve[i] = Math.abs(d) / span;
  }

  function wrap(s) {
    s %= length;
    return s < 0 ? s + length : s;
  }

  /** Point on the centreline at distance s, with the heading there. */
  function pointAt(s) {
    s = wrap(s);
    let lo = 0;
    let hi = count;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid + 1] <= s) lo = mid + 1;
      else hi = mid;
    }
    const i = Math.min(lo, count - 1);
    const j = (i + 1) % count;
    const seg = cum[i + 1] - cum[i] || 1;
    const t = (s - cum[i]) / seg;
    return {
      x: xs[i] + (xs[j] - xs[i]) * t,
      y: ys[i] + (ys[j] - ys[i]) * t,
      angle: heading[i],
      index: i,
    };
  }

  /**
   * Closest centreline point to (x, y). `hint` is the last known sample index:
   * the search walks a window around it, and falls back to a full scan when the
   * hint is stale. Returns distance along the track, signed lateral offset
   * (positive = left of the driving direction) and the sample index.
   */
  function nearest(x, y, hint) {
    let best = -1;
    let bestD = Infinity;
    const scan = (from, to) => {
      for (let k = from; k <= to; k += 1) {
        const i = ((k % count) + count) % count;
        const dx = xs[i] - x;
        const dy = ys[i] - y;
        const d = dx * dx + dy * dy;
        if (d < bestD) { bestD = d; best = i; }
      }
    };
    if (Number.isInteger(hint)) scan(hint - NEAREST_WINDOW, hint + NEAREST_WINDOW);
    else scan(0, count - 1);
    if (bestD > 400 * 400) scan(0, count - 1);
    const j = (best + 1) % count;
    const px = xs[best];
    const py = ys[best];
    const dx = xs[j] - px;
    const dy = ys[j] - py;
    const segLen = Math.hypot(dx, dy) || 1;
    const ux = dx / segLen;
    const uy = dy / segLen;
    const along = Math.max(0, Math.min(segLen, (x - px) * ux + (y - py) * uy));
    const s = wrap(cum[best] + along);
    const lateral = (x - (px + ux * along)) * -uy + (y - (py + uy * along)) * ux;
    return { s, lateral, index: best };
  }

  /** Curvature (rad/m) at distance s; 0 on a straight. */
  function curvatureAt(s) {
    const p = pointAt(s);
    return curve[p.index];
  }

  /** The sharpest corner on the track, as a distance along it. */
  function sharpestCorner() {
    let best = 0;
    let bestC = -1;
    for (let i = 0; i < count; i += 1) {
      if (curve[i] > bestC) { bestC = curve[i]; best = i; }
    }
    return cum[best];
  }

  return {
    def, xs, ys, cum, count, length, heading, curve,
    halfWidth: def.width / 2,
    pads: BOOST_PADS.map((f) => ({ s: f * length })),
    pointAt, nearest, curvatureAt, sharpestCorner, wrap,
  };
}

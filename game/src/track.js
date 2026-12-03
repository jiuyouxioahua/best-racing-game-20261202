// The Sunset Ridge circuit: a closed Catmull-Rom spline through control points,
// sampled into a dense centreline with cumulative distance, so any car can ask
// "where am I on the track, how far along, and which way does the road turn".
// The shape is a full loop with a long start straight, a right-hand hairpin, a
// fast top sweeper, an S-bend through the middle and a tightening left-hander
// back onto the straight — a shape you can recognise from one screenshot.

import { TRACK_HALF_WIDTH } from './config.js';

/** Control points of the centreline, in world units, in driving order. */
export const CONTROL_POINTS = [
  [250, 592],
  [560, 600],
  [880, 596],
  [1075, 565],
  [1150, 460],
  [1105, 350],
  [965, 288],
  [810, 305],
  [730, 395],
  [640, 300],
  [500, 292],
  [380, 350],
  [255, 415],
  [185, 505],
];

/** Samples per spline segment: dense enough that the polyline reads as a curve. */
const SAMPLES_PER_SEGMENT = 48;

/** One Catmull-Rom point between p1 and p2, with p0 and p3 as neighbours. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const x =
    0.5 *
    (2 * p1[0] +
      (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
  const y =
    0.5 *
    (2 * p1[1] +
      (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  return [x, y];
}

/** Build the sampled centreline: points, heading at each point, distance along. */
function buildCentreline() {
  const points = [];
  const count = CONTROL_POINTS.length;
  for (let i = 0; i < count; i += 1) {
    const p0 = CONTROL_POINTS[(i - 1 + count) % count];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % count];
    const p3 = CONTROL_POINTS[(i + 2) % count];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      points.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  const n = points.length;
  const heading = new Float64Array(n);
  const distance = new Float64Array(n);
  let total = 0;
  for (let i = 0; i < n; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % n];
    heading[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const step = Math.hypot(b[0] - a[0], b[1] - a[1]);
    distance[i] = total;
    total += step;
  }
  return { points, heading, distance, total, count: n };
}

const centreline = buildCentreline();

/** The track's total length in world units. */
export const TRACK_LENGTH = centreline.total;
/** Number of centreline samples. */
export const SAMPLE_COUNT = centreline.count;
/** World position of the start/finish line (sample 0). */
export const START_POINT = centreline.points[0];
/** Heading of the road at the start/finish line. */
export const START_HEADING = centreline.heading[0];

/** Centreline point at sample index i (wraps around the loop). */
export function samplePoint(i) {
  const index = ((i % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT;
  return centreline.points[index];
}

/** Road heading at sample index i (wraps around the loop). */
export function sampleHeading(i) {
  const index = ((i % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT;
  return centreline.heading[index];
}

/** Distance along the track at sample index i (wraps around the loop). */
export function sampleDistance(i) {
  const index = ((i % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT;
  return centreline.distance[index];
}

/**
 * Find the centreline sample nearest a world position, searching around a
 * previous best index first so a car moving at speed never jumps to the far
 * side of the loop. Returns { index, lateral, along } where lateral is the
 * signed distance from the centreline (positive to the left of travel) and
 * along is the distance along the track.
 */
export function nearestOnTrack(x, y, hintIndex) {
  // Coarse sweep every 8th sample to find the neighbourhood, then refine.
  let best = hintIndex ?? 0;
  let bestDist = Infinity;
  for (let i = 0; i < SAMPLE_COUNT; i += 8) {
    const p = centreline.points[i];
    const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  for (let offset = -8; offset <= 8; offset += 1) {
    const i = ((best + offset) % SAMPLE_COUNT + SAMPLE_COUNT) % SAMPLE_COUNT;
    const p = centreline.points[i];
    const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  const p = centreline.points[best];
  const h = centreline.heading[best];
  // Left normal of the heading: (-sin h, cos h).
  const lateral = (x - p[0]) * -Math.sin(h) + (y - p[1]) * Math.cos(h);
  return { index: best, lateral, along: centreline.distance[best] };
}

/** True when a world position is on the asphalt (inside the half-width). */
export function isOnTrack(x, y, hintIndex) {
  const near = nearestOnTrack(x, y, hintIndex);
  return Math.abs(near.lateral) <= TRACK_HALF_WIDTH;
}

/**
 * Curvature ahead: the heading change over the next `lookahead` world units,
 * as a signed turn rate (positive is a left-hander). The AI brakes for it.
 */
export function curvatureAhead(index, lookahead) {
  const step = Math.max(1, Math.round((lookahead / TRACK_LENGTH) * SAMPLE_COUNT));
  const a = sampleHeading(index);
  const b = sampleHeading(index + step);
  let turn = b - a;
  while (turn > Math.PI) turn -= Math.PI * 2;
  while (turn < -Math.PI) turn += Math.PI * 2;
  return turn / Math.max(1, lookahead);
}

/** A point on the centreline a given distance ahead of a sample index. */
export function pointAhead(index, distanceAhead) {
  const step = Math.round((distanceAhead / TRACK_LENGTH) * SAMPLE_COUNT);
  return samplePoint(index + step);
}

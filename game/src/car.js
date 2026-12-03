// One racing car: arcade physics with a drift model. A car has a heading and a
// velocity vector; the engine pushes along the heading, steering turns the
// heading, and grip bleeds off sideways velocity — except with the handbrake,
// when the tail steps out, the car slides, and the tyres leave marks.

import { RUNOFF, TRACK_HALF_WIDTH } from './config.js';
import { nearestOnTrack, sampleHeading } from './track.js';

/** Car body size in world units (top-down). */
export const CAR_LENGTH = 34;
export const CAR_WIDTH = 18;
/** Collision radius used between cars. */
export const CAR_RADIUS = 15;

/** How fast sideways velocity is bled off: grippy on tarmac, loose drifting. */
const GRIP_NORMAL = 9;
const GRIP_DRIFT = 2.6;
/** Extra drag per second on grass, on top of rolling drag. */
const GRASS_DRAG = 1.4;
/** Rolling drag per second on tarmac. */
const ROLLING_DRAG = 0.35;
/** Speed lost on a scrape against the run-off edge, per hit. */
const SCRAPE_KEEP = 0.82;

/** Make a car at a world position, facing a heading, with a tuning set. */
export function createCar(tuning) {
  return {
    name: tuning.name,
    color: tuning.color,
    dark: tuning.dark,
    spoiler: tuning.spoiler || 'wing',
    accel: tuning.accel,
    topSpeed: tuning.topSpeed,
    grip: tuning.grip,
    offset: tuning.offset ?? 0,
    skill: tuning.skill ?? 1,
    x: 0,
    y: 0,
    heading: 0,
    vx: 0,
    vy: 0,
    steerVisual: 0,
    drift: 0,
    offTrack: false,
    scraping: false,
    skids: [],
    trackIndex: 0,
    lap: 0,
    progress: 0,
    lastAlong: 0,
    finished: false,
    finishMs: 0,
    wrongWay: false,
    wrongWayTime: 0,
  };
}

/** Place a car on the grid behind the start line. */
export function placeOnGrid(car, x, y, heading) {
  car.x = x;
  car.y = y;
  car.heading = heading;
  car.vx = 0;
  car.vy = 0;
  car.trackIndex = 0;
  car.lap = 0;
  car.progress = 0;
  car.lastAlong = 0;
  car.finished = false;
  car.finishMs = 0;
  car.wrongWay = false;
  car.wrongWayTime = 0;
  car.skids = [];
}

/** Forward speed along the car's heading (negative when reversing). */
export function forwardSpeed(car) {
  return car.vx * Math.cos(car.heading) + car.vy * Math.sin(car.heading);
}

/** Sideways speed across the car's heading: what makes a drift read. */
export function lateralSpeed(car) {
  return -car.vx * Math.sin(car.heading) + car.vy * Math.cos(car.heading);
}

/**
 * Advance one car one fixed step. `input` is { throttle 0..1, brake 0..1,
 * steer -1..1, handbrake } and `dt` is the step in seconds.
 */
export function stepCar(car, input, dt) {
  const forward = forwardSpeed(car);
  const lateral = lateralSpeed(car);

  // Steering: the wheel turns the nose, less so the faster the car goes.
  const steerAuthority = 2.7 / (1 + Math.abs(forward) / 230);
  const steerTarget = input.steer * steerAuthority * Math.min(1, Math.abs(forward) / 40 + 0.15);
  car.heading += steerTarget * dt * (forward < -1 ? -1 : 1);
  car.steerVisual += (input.steer - car.steerVisual) * Math.min(1, dt * 10);

  // Engine and brakes along the heading.
  let along = 0;
  if (input.throttle > 0 && forward < car.topSpeed) {
    along += car.accel * input.throttle * (1 - Math.max(0, forward) / (car.topSpeed * 1.15));
  }
  if (input.brake > 0) {
    along -= forward > 5 ? 520 * input.brake : 0;
    if (forward <= 5) along -= 140 * input.brake; // reverse out of trouble
  }
  const cos = Math.cos(car.heading);
  const sin = Math.sin(car.heading);
  car.vx += cos * along * dt;
  car.vy += sin * along * dt;

  // Grip: split the velocity into forward and sideways, then bleed the
  // sideways part away. A handbrake turn keeps most of it: a drift.
  const fwd = forwardSpeed(car);
  const lat = lateralSpeed(car);
  const gripRate = (input.handbrake ? GRIP_DRIFT : GRIP_NORMAL) * car.grip;
  const keptLat = lat * Math.exp(-gripRate * dt);
  car.vx = cos * fwd - sin * keptLat;
  car.vy = sin * fwd + cos * keptLat;
  car.drift = Math.min(1, Math.abs(keptLat) / 90);

  // Drag: rolling on tarmac, heavy on grass.
  const near = nearestOnTrack(car.x, car.y, car.trackIndex);
  car.trackIndex = near.index;
  car.offTrack = Math.abs(near.lateral) > TRACK_HALF_WIDTH;
  const drag = ROLLING_DRAG + (car.offTrack ? GRASS_DRAG : 0);
  car.vx *= Math.exp(-drag * dt);
  car.vy *= Math.exp(-drag * dt);
  if (car.offTrack) {
    car.vx *= Math.exp(-0.4 * dt);
    car.vy *= Math.exp(-0.4 * dt);
  }

  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Run-off edge: past the grass the car is pushed back onto the circuit with
  // a scrape — sparks, a speed cut, and a shove toward the centreline.
  const after = nearestOnTrack(car.x, car.y, car.trackIndex);
  car.trackIndex = after.index;
  car.scraping = false;
  const limit = TRACK_HALF_WIDTH + RUNOFF;
  if (Math.abs(after.lateral) > limit) {
    // Push the car back to the edge along the track normal.
    const heading = trackHeadingAt(after.index);
    const nx = -Math.sin(heading);
    const ny = Math.cos(heading);
    const excess = Math.abs(after.lateral) - limit;
    const sign = after.lateral > 0 ? 1 : -1;
    car.x -= nx * sign * excess;
    car.y -= ny * sign * excess;
    // Kill the outward velocity and keep a bite of the speed.
    const outward = car.vx * nx * sign + car.vy * ny * sign;
    if (outward > 0) {
      car.vx -= nx * sign * outward;
      car.vy -= ny * sign * outward;
    }
    car.vx *= SCRAPE_KEEP;
    car.vy *= SCRAPE_KEEP;
    car.scraping = true;
  }

  // Tyre marks while the tail is out.
  if (car.drift > 0.35 && Math.abs(forward) > 60) {
    const rearX = car.x - Math.cos(car.heading) * 12;
    const rearY = car.y - Math.sin(car.heading) * 12;
    const perpX = -Math.sin(car.heading);
    const perpY = Math.cos(car.heading);
    car.skids.push({ x: rearX + perpX * 7, y: rearY + perpY * 7, a: 0.55, h: car.heading });
    car.skids.push({ x: rearX - perpX * 7, y: rearY - perpY * 7, a: 0.55, h: car.heading });
    if (car.skids.length > 220) car.skids.splice(0, car.skids.length - 220);
  }
  for (let i = car.skids.length - 1; i >= 0; i -= 1) {
    car.skids[i].a -= dt * 0.12;
    if (car.skids[i].a <= 0) car.skids.splice(i, 1);
  }
}

/** Heading of the road at a centreline sample index. */
function trackHeadingAt(index) {
  return sampleHeading(index);
}

/**
 * Push overlapping cars apart and trade a little speed: a bump, not a crash.
 * Cars are circles; the push is split evenly between the pair.
 */
export function resolveCarCollisions(cars) {
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = CAR_RADIUS * 2;
      if (dist === 0 || dist >= min) continue;
      const push = (min - dist) / 2;
      const nx = dx / dist;
      const ny = dy / dist;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
      // Trade forward speed along the push direction: the faster car shoves.
      const aAlong = a.vx * nx + a.vy * ny;
      const bAlong = b.vx * nx + b.vy * ny;
      const trade = (aAlong - bAlong) * 0.35;
      a.vx -= nx * trade;
      a.vy -= ny * trade;
      b.vx += nx * trade;
      b.vy += ny * trade;
    }
  }
}

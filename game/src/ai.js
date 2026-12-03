// The rivals' autopilot: follow a racing line (the centreline plus a personal
// lateral offset), brake early for corners, and run a gentle rubber band — a
// car far behind gains a little pace, a car far ahead loses a little — so the
// field stays close for a whole race instead of spreading out.

import { AI_LOOKAHEAD } from './config.js';
import { curvatureAhead, pointAhead, sampleHeading } from './track.js';
import { forwardSpeed } from './car.js';

/** How much pace the rubber band adds or removes, as a fraction of top speed. */
const RUBBER_BAND = 0.06;
/** Target speed is capped by the corner ahead: tighter bend, slower entry. */
const CORNER_BRAKE = 130;

/**
 * Drive one car for a step. The car carries its own racing-line offset and
 * skill; `gap` is how far behind the race leader this car is in progress
 * units (negative when leading). Returns the input { throttle, brake, steer,
 * handbrake }.
 */
export function autopilot(car, gap) {
  // Aim at a point ahead on the car's own line, then steer toward it.
  const aim = pointAhead(car.trackIndex, AI_LOOKAHEAD);
  const h = sampleHeading(car.trackIndex);
  const nx = -Math.sin(h);
  const ny = Math.cos(h);
  const targetX = aim[0] + nx * car.offset;
  const targetY = aim[1] + ny * car.offset;
  const dx = targetX - car.x;
  const dy = targetY - car.y;
  const wantHeading = Math.atan2(dy, dx);
  let diff = wantHeading - car.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.2));

  // Corner speed: read the bend ahead and brake before it, not in it. On a
  // straight the bend is ~0 and the car runs at its top speed; a hairpin
  // ahead cuts the target to roughly half of it.
  const curve = Math.abs(curvatureAhead(car.trackIndex, 170));
  const cornerTarget = car.topSpeed / (1 + curve * CORNER_BRAKE);
  let target = Math.min(car.topSpeed, cornerTarget);
  // Rubber band: behind the leader, a little more pace; ahead, a little less.
  const band = Math.max(-1, Math.min(1, gap / 900)) * RUBBER_BAND * car.topSpeed;
  target = Math.max(120, (target + band) * car.skill);

  const speed = forwardSpeed(car);
  const throttle = speed < target ? 1 : 0;
  const brake = speed > target + 12 ? 1 : 0;
  return { throttle, brake, steer, handbrake: false };
}

/**
 * The screenshot autopilot for the player's car: the same racing line, no
 * rubber band, driven at full skill so staged scenes look like a real race.
 */
export function playerAutopilot(car) {
  return autopilot(car, 0);
}

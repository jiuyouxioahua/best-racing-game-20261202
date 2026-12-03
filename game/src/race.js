// The race itself: the grid, the countdown lights, lap counting, timing,
// positions, and the dust, smoke and sparks the cars throw off. The player
// races 3 laps against five rivals; the field is ranked by progress along the
// track, so a position is always earned on the road, never by a timer alone.

import { GRID_SIZE, LAPS, STEP } from './config.js';
import { RIVALS } from './config.js';
import {
  START_HEADING,
  START_POINT,
  TRACK_LENGTH,
  pointAhead,
  sampleDistance,
  sampleHeading,
} from './track.js';
import { createCar, forwardSpeed, placeOnGrid, resolveCarCollisions, stepCar } from './car.js';
import { autopilot } from './ai.js';

/** Countdown length in seconds: three red lights, then green. */
export const COUNTDOWN_SECONDS = 3;
/** How long after the player finishes before the results panel opens. */
const RESULTS_DELAY = 1.6;
/** Particles kept at once across the whole race. */
const MAX_PARTICLES = 320;

/** Build a fresh race around a chosen player car definition. */
export function createRace(playerDef, random) {
  const cars = [];
  cars.push(createCar(playerDef));
  for (let i = 0; i < RIVALS.length; i += 1) {
    // A little per-race variation, so no two races drive exactly alike: the
    // seed fixes it, so a screenshot seed still plays the same race.
    const jittered = {
      ...RIVALS[i],
      skill: RIVALS[i].skill * (0.97 + random() * 0.06),
      offset: RIVALS[i].offset + (random() * 2 - 1) * 8,
    };
    cars.push(createCar(jittered));
  }
  const race = {
    cars,
    rivalTunings: cars.slice(1).map((car) => ({
      name: car.name,
      color: car.color,
      dark: car.dark,
      spoiler: car.spoiler,
      accel: car.accel,
      topSpeed: car.topSpeed,
      grip: car.grip,
      offset: car.offset,
      skill: car.skill,
    })),
    playerIndex: 0,
    state: 'countdown',
    countdownT: 0,
    lights: 0,
    raceMs: 0,
    lapStartMs: 0,
    lapTimes: [],
    bestLapMs: 0,
    positions: cars.map((_, i) => i),
    particles: [],
    events: [],
    resultsAt: 0,
    finishedOrder: [],
    random,
  };
  resetRace(race, playerDef);
  return race;
}

/** Put every car back on the grid and reset the clock. */
export function resetRace(race, playerDef) {
  const cars = race.cars;
  cars[0] = createCar(playerDef);
  for (let i = 0; i < RIVALS.length; i += 1) {
    cars[i + 1] = createCar(race.rivalTunings[i]);
  }
  // Staggered two-wide grid behind the line, the player at the back of the
  // pack: the race is won on the road, not handed over at the start.
  for (let i = 0; i < GRID_SIZE; i += 1) {
    const slot = i === 0 ? GRID_SIZE - 1 : i - 1;
    const row = Math.floor(slot / 2);
    const side = slot % 2 === 0 ? -1 : 1;
    const behind = 70 + row * 52;
    const ahead = pointAhead(0, -behind);
    const h = sampleHeading(0);
    const nx = -Math.sin(h);
    const ny = Math.cos(h);
    const x = ahead[0] + nx * side * 22;
    const y = ahead[1] + ny * side * 22;
    placeOnGrid(cars[i], x, y, START_HEADING);
    // Lap -1: the grid sits behind the line, so the first crossing starts lap
    // 1 instead of completing one.
    cars[i].lap = -1;
    cars[i].lastAlong = TRACK_LENGTH - behind;
    cars[i].progress = -behind;
  }
  race.state = 'countdown';
  race.countdownT = 0;
  race.lights = 0;
  race.raceMs = 0;
  race.lapStartMs = 0;
  race.lapTimes = [];
  race.bestLapMs = 0;
  race.particles = [];
  race.events = [];
  race.resultsAt = 0;
  race.finishedOrder = [];
  updatePositions(race);
}

/** Rank the cars by progress along the track, best first. */
export function updatePositions(race) {
  race.positions = race.cars
    .map((_, i) => i)
    .sort((a, b) => race.cars[b].progress - race.cars[a].progress);
}

/** The player's current position, 1-based. */
export function playerPosition(race) {
  return race.positions.indexOf(race.playerIndex) + 1;
}

/** The player's current lap, 1-based and capped at the race length. */
export function playerLap(race) {
  return Math.max(1, Math.min(LAPS, race.cars[race.playerIndex].lap + 1));
}

function spawnParticle(race, x, y, vx, vy, life, size, kind) {
  if (race.particles.length >= MAX_PARTICLES) race.particles.shift();
  race.particles.push({ x, y, vx, vy, life, maxLife: life, size, kind });
}

function exhaustEffects(race, car) {
  const speed = Math.abs(forwardSpeed(car));
  const rearX = car.x - Math.cos(car.heading) * 14;
  const rearY = car.y - Math.sin(car.heading) * 14;
  if (car.scraping) {
    for (let i = 0; i < 3; i += 1) {
      spawnParticle(
        race,
        rearX,
        rearY,
        (race.random() - 0.5) * 120,
        (race.random() - 0.5) * 120 - 40,
        0.35,
        2.5,
        'spark',
      );
    }
  }
  if ((car.drift > 0.4 && speed > 60) || (car.offTrack && speed > 90)) {
    spawnParticle(
      race,
      rearX + (race.random() - 0.5) * 10,
      rearY + (race.random() - 0.5) * 10,
      -car.vx * 0.15 + (race.random() - 0.5) * 30,
      -car.vy * 0.15 + (race.random() - 0.5) * 30,
      0.7,
      car.offTrack ? 7 : 5,
      car.offTrack ? 'dust' : 'smoke',
    );
  }
}

function updateParticles(race, dt) {
  const parts = race.particles;
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    const p = parts[i];
    p.life -= dt;
    if (p.life <= 0) {
      parts.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.exp(-2 * dt);
    p.vy *= Math.exp(-2 * dt);
  }
}

/** Advance the race one fixed step. `playerInput` drives the player's car. */
export function stepRace(race, playerInput, dt) {
  if (race.state === 'countdown') {
    race.countdownT += dt;
    const lit = Math.min(3, Math.floor(race.countdownT / 1) + 1);
    if (lit !== race.lights) {
      race.lights = lit;
      race.events.push(lit >= 3 ? 'light-3' : `light-${lit}`);
    }
    if (race.countdownT >= COUNTDOWN_SECONDS) {
      race.state = 'racing';
      race.events.push('go');
    }
    return;
  }
  if (race.state === 'finished' && race.raceMs >= race.resultsAt) return;

  race.raceMs += dt * 1000;
  const leader = race.cars[race.positions[0]];
  const leaderProgress = leader.progress;

  for (let i = 0; i < race.cars.length; i += 1) {
    const car = race.cars[i];
    const input =
      i === race.playerIndex
        ? playerInput
        : autopilot(car, leaderProgress - car.progress);
    // A finished car cruises to the line instead of racing on.
    const drive = car.finished
      ? { throttle: 0.4, brake: 0, steer: input.steer, handbrake: false }
      : input;
    stepCar(car, drive, dt);

    // Lap counting: the along-distance wraps past the start line.
    const along = sampleDistance(car.trackIndex);
    let delta = along - car.lastAlong;
    if (delta < -TRACK_LENGTH / 2) {
      const prevLap = car.lap;
      car.lap += 1;
      delta += TRACK_LENGTH;
      // The first crossing only starts lap 1; later crossings complete laps.
      if (prevLap >= 0 && i === race.playerIndex) onPlayerCrossLine(race);
      if (prevLap >= 0 && car.lap >= LAPS && !car.finished) {
        car.finished = true;
        car.finishMs = race.raceMs;
        race.finishedOrder.push(i);
        if (i === race.playerIndex) {
          race.events.push('finish');
          race.resultsAt = race.raceMs + RESULTS_DELAY * 1000;
        }
      }
    } else if (delta > TRACK_LENGTH / 2) {
      car.lap -= 1;
      delta -= TRACK_LENGTH;
    }
    car.progress += delta;
    car.lastAlong = along;

    // Wrong way: facing the road backwards while moving.
    if (i === race.playerIndex) {
      const road = sampleHeading(car.trackIndex);
      let diff = car.heading - road;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) > 2.1 && Math.abs(forwardSpeed(car)) > 40) {
        car.wrongWayTime += dt;
      } else {
        car.wrongWayTime = Math.max(0, car.wrongWayTime - dt * 2);
      }
      car.wrongWay = car.wrongWayTime > 0.8;
    }

    exhaustEffects(race, car);
  }

  resolveCarCollisions(race.cars);
  updatePositions(race);
  updateParticles(race, dt);

  if (race.state === 'racing' && race.cars[race.playerIndex].finished && race.raceMs >= race.resultsAt) {
    race.state = 'finished';
    race.events.push('results');
  }
}

function onPlayerCrossLine(race) {
  const lapMs = race.raceMs - race.lapStartMs;
  race.lapTimes.push(lapMs);
  if (race.bestLapMs === 0 || lapMs < race.bestLapMs) race.bestLapMs = lapMs;
  race.lapStartMs = race.raceMs;
  const lap = playerLap(race);
  if (lap >= LAPS) race.events.push('final-lap');
  else race.events.push('lap');
}

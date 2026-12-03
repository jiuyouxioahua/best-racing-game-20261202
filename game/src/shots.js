// The screenshot scenes behind ?shot=start|race|drift|finish. Each one plays
// the real rules forward from a fresh grid for a fixed amount of simulated
// time, steered by the same autopilot that drives the rivals (plus a touch of
// handbrake on corner entry for the drift scene), so every frame is what a
// real race looks like and the same seed always gives the same frame.

import { STEP } from './config.js';
import { COUNTDOWN_SECONDS, resetRace, stepRace } from './race.js';
import { playerAutopilot } from './ai.js';
import { curvatureAhead } from './track.js';
import { forwardSpeed } from './car.js';
import { SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PLAY } from './render.js';

const RACE_SECONDS = 38;
const DRIFT_SECONDS = 52;
const FINISH_LIMIT_SECONDS = 400;

/** The shot driver's input: the racing line, with a handbrake flick on entry to a tight corner. */
function shotDrive(race) {
  const player = race.cars[race.playerIndex];
  const input = playerAutopilot(player);
  const curve = Math.abs(curvatureAhead(player.trackIndex, 120));
  if (curve > 0.004 && Math.abs(forwardSpeed(player)) > 190) {
    input.handbrake = true;
    input.throttle = 1;
  }
  return input;
}

/** Run the race forward until the player is sliding through a corner, or the cap is hit. */
function fastForwardToDrift(race, maxSeconds) {
  const steps = Math.round(maxSeconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (race.state === 'finished') break;
    race.events.length = 0;
    stepRace(race, shotDrive(race), STEP);
    const player = race.cars[race.playerIndex];
    const elapsed = i * STEP;
    if (elapsed > 8 && player.drift > 0.45 && Math.abs(forwardSpeed(player)) > 150) break;
  }
}

/** Run the race forward for `seconds` of simulated time with the shot driver. */
function fastForward(race, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (race.state === 'finished') break;
    race.events.length = 0;
    stepRace(race, shotDrive(race), STEP);
  }
}

/**
 * Set `race` to the named scene and return the screen to draw over it.
 * Any other name stages the start.
 */
export function stageShot(name, race, playerDef) {
  resetRace(race, playerDef);
  if (name === 'start') {
    race.countdownT = COUNTDOWN_SECONDS - 0.4;
    race.lights = 3;
    return { screen: SCREEN_COUNTDOWN };
  }
  // Skip the lights: the race is already running in the staged scenes.
  race.state = 'racing';
  race.countdownT = COUNTDOWN_SECONDS;
  if (name === 'drift') {
    fastForwardToDrift(race, DRIFT_SECONDS);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'finish') {
    fastForward(race, FINISH_LIMIT_SECONDS);
    return { screen: race.state === 'finished' ? SCREEN_OVER : SCREEN_PLAY };
  }
  fastForward(race, RACE_SECONDS);
  return { screen: SCREEN_PLAY };
}

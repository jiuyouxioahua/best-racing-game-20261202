// Boot and the one loop: input is read every frame, the race advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between five screens: title, countdown,
// play, paused and results.
//
// ?seed=N fixes the rivals' behaviour. ?shot=start|race|drift|finish (with
// &seed=N) stages that scene instead of running the loop, paints it twice and
// sets window.__shotReady for a screenshot.

import { BEST_KEY, LAPS, PLAYER_CARS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createRace, playerPosition, resetRace, stepRace } from './race.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import {
  CAR_CARDS,
  RESTART_BUTTON,
  SCREEN_COUNTDOWN,
  SCREEN_OVER,
  SCREEN_PAUSED,
  SCREEN_PLAY,
  SCREEN_TITLE,
  createRenderer,
  formatMs,
} from './render.js';
import { stageShot } from './shots.js';
import { forwardSpeed } from './car.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;
/** How long the green "GO!" flashes after the lights go out. */
const GO_FLASH = 0.9;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
const input = createInput(canvas);
const renderer = createRenderer(canvas);
const race = createRace(PLAYER_CARS[0], createRandom(seed));

let screen = SCREEN_TITLE;
let selectedCar = 0;
let bestMs = readBest();
let goFlash = 0;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts one visit.
  }
}

/** Screen readers (and anyone watching the page's text) hear the key moments. */
function announce(message) {
  status.textContent = message;
}

function startRace() {
  audio.unlock();
  resetRace(race, PLAYER_CARS[selectedCar]);
  screen = SCREEN_COUNTDOWN;
  goFlash = 0;
  announce(`Sunset Ridge Grand Prix. ${PLAYER_CARS[selectedCar].name}. 3 laps, 6 cars.`);
}

function endRace() {
  const player = race.cars[race.playerIndex];
  screen = SCREEN_OVER;
  if (player.finishMs > 0 && (bestMs === 0 || player.finishMs < bestMs)) {
    bestMs = player.finishMs;
    saveBest(bestMs);
  }
  announce(
    `Race over. You finished P${playerPosition(race)} in ${formatMs(player.finishMs)}. ` +
      `Best lap ${formatMs(race.bestLapMs)}.`,
  );
}

function runShot(name) {
  const scene = stageShot(name, race, PLAYER_CARS[0]);
  screen = scene.screen;
  let painted = 0;
  function paint() {
    renderer.draw({ screen, race, selectedCar: 0, bestMs });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let accumulator = 0;
  let last = performance.now();

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      audio.setMuted(!audio.isMuted());
      announce(audio.isMuted() ? 'Sound off.' : 'Sound on.');
    }
    const click = input.takeClick();
    if (click) {
      audio.unlock();
      if (screen === SCREEN_TITLE) {
        for (let i = 0; i < CAR_CARDS.length; i += 1) {
          const card = CAR_CARDS[i];
          if (click.x >= card.x && click.x <= card.x + card.w && click.y >= card.y && click.y <= card.y + card.h) {
            selectedCar = i;
            startRace();
            return;
          }
        }
      } else if (screen === SCREEN_OVER) {
        const b = RESTART_BUTTON;
        if (click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h) {
          screen = SCREEN_TITLE;
          return;
        }
      }
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE) startRace();
      else if (screen === SCREEN_OVER) screen = SCREEN_TITLE;
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    } else if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Racing.');
      }
    }
    // Arrow keys change the car on the title screen.
    if (screen === SCREEN_TITLE) {
      const drive = input.drive();
      if (drive.steer !== 0) {
        // Debounce: one step per key press is handled by the keydown edge in
        // takeActions only for confirm; here a held key steps slowly instead.
        if (!handleActions._lastSteer || Date.now() - handleActions._lastSteer > 220) {
          selectedCar = (selectedCar + (drive.steer > 0 ? 1 : PLAYER_CARS.length - 1)) % PLAYER_CARS.length;
          handleActions._lastSteer = Date.now();
        }
      }
    }
  }

  function drainEvents() {
    for (const event of race.events) {
      if (event === 'go') {
        goFlash = GO_FLASH;
        audio.countBeep(true);
        announce('Go!');
      } else if (event.startsWith('light-')) {
        audio.countBeep(false);
      } else if (event === 'lap') {
        announce(`Lap ${Math.min(LAPS, race.cars[race.playerIndex].lap + 1)} of ${LAPS}.`);
      } else if (event === 'final-lap') {
        announce('Final lap!');
      } else if (event === 'finish') {
        audio.fanfare();
      } else if (event === 'results') {
        endRace();
      }
    }
    race.events.length = 0;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const frameDt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    accumulator += frameDt;
    handleActions();
    if (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY)) {
        stepRace(race, input.drive(), STEP);
        drainEvents();
        accumulator -= STEP;
      }
      // Hold the countdown screen briefly after the lights go out so the
      // green "GO!" reads before the race view takes over.
      if (race.state === 'racing' && screen === SCREEN_COUNTDOWN) {
        if (goFlash > 0) goFlash -= frameDt;
        else screen = SCREEN_PLAY;
      }
    } else {
      accumulator = 0;
    }
    // Engine hum and skid hiss follow the player's car while racing.
    const player = race.cars[race.playerIndex];
    audio.update(
      Math.min(1, Math.abs(forwardSpeed(player)) / 340),
      player.drift,
      screen === SCREEN_PLAY,
    );
    renderer.draw({ screen, race, selectedCar, bestMs });
  }

  // Leaving the tab pauses a running race rather than letting rivals pull away.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN)) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sunset Ridge Grand Prix. Pick a car and press Enter to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

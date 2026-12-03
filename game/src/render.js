// Drawing only: the race state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred. The whole
// circuit is on screen at once, so the track, every car, the lap counter, the
// speed readout and the finish line are all visible in a single frame.

import { FIELD, FONT, LAPS, PALETTE, PLAYER_CARS, TRACK_HALF_WIDTH } from './config.js';
import { START_HEADING, START_POINT, TRACK_LENGTH, sampleDistance, sampleHeading, samplePoint, SAMPLE_COUNT } from './track.js';
import { CAR_LENGTH, CAR_WIDTH, forwardSpeed } from './car.js';
import { playerLap, playerPosition } from './race.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** Car-select cards on the title screen, in playfield coordinates. */
export const CAR_CARDS = [
  { x: 220, y: 400, w: 260, h: 150 },
  { x: 510, y: 400, w: 260, h: 150 },
  { x: 800, y: 400, w: 260, h: 150 },
];
/** The restart button on the results panel. */
export const RESTART_BUTTON = { x: 490, y: 516, w: 300, h: 52 };

/** Format milliseconds as m:ss.mmm, or --:--.--- when empty. */
export function formatMs(ms) {
  if (!ms) return '--:--.---';
  const total = Math.floor(ms);
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const millis = total % 1000;
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

/** Speed readout: world units per second shown as km/h. */
export function speedKmh(car) {
  return Math.round(Math.abs(forwardSpeed(car)) * 1.12);
}

function roundRectPath(context, x, y, w, h, r) {
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + w, y, x + w, y + h, r);
  context.arcTo(x + w, y + h, x, y + h, r);
  context.arcTo(x, y + h, x, y, r);
  context.arcTo(x, y, x + w, y, r);
  context.closePath();
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  // Fixed decoration: trees and bushes dotted around the outside of the
  // circuit, placed once from a fixed seed so every frame matches.
  const decorRandom = createRandom(20261202);
  const trees = [];
  for (let i = 0; i < 46; i += 1) {
    trees.push({
      x: 30 + decorRandom() * 1220,
      y: 30 + decorRandom() * 660,
      r: 9 + decorRandom() * 12,
      shade: decorRandom(),
    });
  }
  // Keep the decoration off the asphalt: drop any tree too close to the road.
  const keptTrees = trees.filter((tree) => {
    for (let s = 0; s < SAMPLE_COUNT; s += 16) {
      const p = samplePoint(s);
      if (Math.hypot(p[0] - tree.x, p[1] - tree.y) < TRACK_HALF_WIDTH + tree.r + 12) return false;
    }
    return true;
  });
  // Grandstand blocks along the start straight, on the outside.
  const stands = [
    { x: 420, y: 648, w: 420, h: 26 },
    { x: 900, y: 200, w: 150, h: 22 },
  ];

  // Precompute the centreline as a path, plus both edge lines and the kerb
  // zones (the tightest bends get red-and-white kerbs on the outside).
  const centre = [];
  const leftEdge = [];
  const rightEdge = [];
  for (let i = 0; i < SAMPLE_COUNT; i += 1) {
    const p = samplePoint(i);
    const h = sampleHeading(i);
    const nx = -Math.sin(h);
    const ny = Math.cos(h);
    centre.push(p);
    leftEdge.push([p[0] + nx * TRACK_HALF_WIDTH, p[1] + ny * TRACK_HALF_WIDTH]);
    rightEdge.push([p[0] - nx * TRACK_HALF_WIDTH, p[1] - ny * TRACK_HALF_WIDTH]);
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${size}:${weight || ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight || ''} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function trace(points, close) {
    context.beginPath();
    context.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i += 1) context.lineTo(points[i][0], points[i][1]);
    if (close) context.closePath();
  }

  function drawGrass() {
    context.fillStyle = PALETTE.grass;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Mow stripes: alternating bands across the infield.
    context.fillStyle = PALETTE.grassLight;
    for (let i = 0; i < 9; i += 1) {
      context.fillRect(i * 160, 0, 80, FIELD.height);
    }
    context.fillStyle = PALETTE.grassDark;
    for (let i = 0; i < 9; i += 1) {
      context.fillRect(80 + i * 160, 0, 80, FIELD.height);
    }
    // The infield is mown grass; the stripes above cover the whole field, so
    // repaint the outer apron a deeper green to frame the circuit.
    context.fillStyle = 'rgba(20, 60, 28, 0.25)';
    context.fillRect(0, 0, FIELD.width, 60);
    context.fillRect(0, FIELD.height - 60, FIELD.width, 60);
    context.fillRect(0, 0, 60, FIELD.height);
    context.fillRect(FIELD.width - 60, 0, 60, FIELD.height);
  }

  function drawTrees() {
    for (const tree of keptTrees) {
      context.fillStyle = tree.shade > 0.5 ? '#1e5c2a' : '#267238';
      context.beginPath();
      context.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = 'rgba(255, 255, 255, 0.08)';
      context.beginPath();
      context.arc(tree.x - tree.r * 0.3, tree.y - tree.r * 0.3, tree.r * 0.5, 0, Math.PI * 2);
      context.fill();
    }
    for (const stand of stands) {
      context.fillStyle = '#5d6d7e';
      roundRectPath(context, stand.x, stand.y, stand.w, stand.h, 4);
      context.fill();
      context.fillStyle = '#85929e';
      for (let i = 0; i < 8; i += 1) {
        context.fillRect(stand.x + 8 + i * ((stand.w - 16) / 8), stand.y + 5, 5, stand.h - 10);
      }
    }
  }

  function drawTrack() {
    // Asphalt.
    context.lineJoin = 'round';
    context.lineCap = 'round';
    trace(centre, true);
    context.strokeStyle = PALETTE.asphalt;
    context.lineWidth = TRACK_HALF_WIDTH * 2;
    context.stroke();
    // Centre dashes.
    context.setLineDash([26, 30]);
    trace(centre, true);
    context.strokeStyle = 'rgba(232, 232, 232, 0.55)';
    context.lineWidth = 4;
    context.stroke();
    context.setLineDash([]);
    // Edge lines.
    trace(leftEdge, true);
    context.strokeStyle = PALETTE.asphaltEdge;
    context.lineWidth = 4;
    context.stroke();
    trace(rightEdge, true);
    context.stroke();
    // Kerbs on the tight bends: red and white blocks along the outside edge.
    for (let i = 0; i < SAMPLE_COUNT; i += 6) {
      const h0 = sampleHeading(i);
      const h1 = sampleHeading(i + 24);
      let turn = h1 - h0;
      while (turn > Math.PI) turn -= Math.PI * 2;
      while (turn < -Math.PI) turn += Math.PI * 2;
      if (Math.abs(turn) < 0.22) continue;
      const p = samplePoint(i);
      const nx = -Math.sin(h0);
      const ny = Math.cos(h0);
      const side = turn > 0 ? 1 : -1;
      const kx = p[0] + nx * side * (TRACK_HALF_WIDTH + 5);
      const ky = p[1] + ny * side * (TRACK_HALF_WIDTH + 5);
      context.fillStyle = Math.floor(i / 6) % 2 === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite;
      context.save();
      context.translate(kx, ky);
      context.rotate(h0);
      context.fillRect(-7, -7, 14, 14);
      context.restore();
    }
    // Start/finish: a chequered line across the road at sample 0.
    const p = START_POINT;
    const h = START_HEADING;
    const nx = -Math.sin(h);
    const ny = Math.cos(h);
    const dx = Math.cos(h);
    const dy = Math.sin(h);
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 8; col += 1) {
        const along = -TRACK_HALF_WIDTH + col * (TRACK_HALF_WIDTH * 2) / 8;
        const x = p[0] + nx * along + dx * (row * 7 - 7);
        const y = p[1] + ny * along + dy * (row * 7 - 7);
        context.fillStyle = (row + col) % 2 === 0 ? '#111111' : '#f5f6fa';
        context.save();
        context.translate(x, y);
        context.rotate(h);
        context.fillRect(-6, -6, 12, 12);
        context.restore();
      }
    }
  }

  function drawSkids(cars) {
    context.fillStyle = 'rgba(20, 20, 26, 0.5)';
    for (const car of cars) {
      for (const mark of car.skids) {
        context.save();
        context.globalAlpha = mark.a;
        context.translate(mark.x, mark.y);
        context.rotate(mark.h);
        context.fillRect(-9, -2.5, 18, 5);
        context.restore();
      }
    }
    context.globalAlpha = 1;
  }

  function drawParticles(particles) {
    for (const p of particles) {
      const ratio = p.life / p.maxLife;
      if (p.kind === 'spark') {
        context.fillStyle = PALETTE.spark;
        context.globalAlpha = ratio;
        context.fillRect(p.x - 2, p.y - 2, 4, 4);
      } else {
        context.fillStyle = p.kind === 'dust' ? 'rgba(201, 168, 106, 0.5)' : 'rgba(230, 230, 230, 0.45)';
        context.globalAlpha = ratio * 0.8;
        context.beginPath();
        context.arc(p.x, p.y, p.size * (1.6 - ratio * 0.6), 0, Math.PI * 2);
        context.fill();
      }
    }
    context.globalAlpha = 1;
  }

  const CAR_NUMBERS = ['7', '3', '11', '22', '44', '99'];

  function drawCar(car, index, isPlayer) {
    context.save();
    context.translate(car.x, car.y);
    // Soft shadow.
    context.fillStyle = 'rgba(0, 0, 0, 0.3)';
    context.beginPath();
    context.ellipse(2, 3, CAR_LENGTH / 2 + 2, CAR_WIDTH / 2 + 2, car.heading, 0, Math.PI * 2);
    context.fill();
    context.rotate(car.heading);
    // Wheels: the front pair turns with the steering.
    context.fillStyle = '#111111';
    const wheelTurn = car.steerVisual * 0.35;
    for (const [wx, wy, front] of [
      [10, -10, true],
      [10, 10, true],
      [-10, -10, false],
      [-10, 10, false],
    ]) {
      context.save();
      context.translate(wx, wy);
      if (front) context.rotate(wheelTurn);
      context.fillRect(-5, -2.5, 10, 5);
      context.restore();
    }
    // Body.
    context.fillStyle = car.color;
    roundRectPath(context, -CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 6);
    context.fill();
    // Nose and cockpit.
    context.fillStyle = car.dark;
    roundRectPath(context, CAR_LENGTH / 2 - 9, -CAR_WIDTH / 2 + 3, 7, CAR_WIDTH - 6, 3);
    context.fill();
    context.fillStyle = 'rgba(20, 24, 34, 0.85)';
    roundRectPath(context, -4, -CAR_WIDTH / 2 + 4, 12, CAR_WIDTH - 8, 3);
    context.fill();
    // Spoiler: each car reads differently from above.
    context.fillStyle = car.dark;
    if (car.spoiler === 'fin') {
      context.fillRect(-CAR_LENGTH / 2 - 2, -2, 5, 4);
      context.fillRect(-CAR_LENGTH / 2 + 2, -CAR_WIDTH / 2, 3, CAR_WIDTH);
    } else if (car.spoiler === 'ducktail') {
      roundRectPath(context, -CAR_LENGTH / 2 - 1, -CAR_WIDTH / 2 + 1, 6, CAR_WIDTH - 2, 2);
      context.fill();
    } else {
      context.fillRect(-CAR_LENGTH / 2 - 3, -CAR_WIDTH / 2 - 2, 5, 4);
      context.fillRect(-CAR_LENGTH / 2 - 3, CAR_WIDTH / 2 - 2, 5, 4);
      context.fillRect(-CAR_LENGTH / 2 - 3, -CAR_WIDTH / 2 - 2, 3, CAR_WIDTH + 4);
    }
    // Headlights.
    context.fillStyle = '#ffeaa7';
    context.fillRect(CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 + 4, 3, 3);
    context.fillRect(CAR_LENGTH / 2 - 2, CAR_WIDTH / 2 - 7, 3, 3);
    // Race number on the roof.
    context.fillStyle = '#ffffff';
    context.font = `bold 11px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(CAR_NUMBERS[index] || String(index + 1), 0, 0);
    context.restore();
    // The player's car wears a gold marker so it is easy to follow.
    if (isPlayer) {
      context.fillStyle = PALETTE.gold;
      context.beginPath();
      context.moveTo(car.x, car.y - CAR_WIDTH / 2 - 16);
      context.lineTo(car.x - 7, car.y - CAR_WIDTH / 2 - 26);
      context.lineTo(car.x + 7, car.y - CAR_WIDTH / 2 - 26);
      context.closePath();
      context.fill();
    }
  }

  function drawHud(race, screen) {
    const player = race.cars[race.playerIndex];
    // Top bar: off the road, over the grass at the top of the field.
    context.fillStyle = PALETTE.panel;
    context.fillRect(0, 0, FIELD.width, 56);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(0, 56, FIELD.width, 2);
    text(`LAP ${playerLap(race)}/${LAPS}`, 24, 38, 28, PALETTE.text, 'left', 'bold');
    const pos = playerPosition(race);
    const posColor = pos === 1 ? PALETTE.gold : PALETTE.text;
    text(`P${pos}/6`, 190, 38, 28, posColor, 'left', 'bold');
    text(formatMs(race.raceMs), FIELD.width / 2, 38, 26, PALETTE.text, 'center');
    text(`${speedKmh(player)}`, FIELD.width - 120, 40, 34, PALETTE.text, 'right', 'bold');
    text('km/h', FIELD.width - 24, 38, 18, PALETTE.muted, 'right');
    // Lap times under the bar, left side.
    const last = race.lapTimes[race.lapTimes.length - 1];
    text(`LAST ${formatMs(last)}`, 24, 84, 16, PALETTE.muted, 'left');
    text(`BEST ${formatMs(race.bestLapMs)}`, 24, 106, 16, PALETTE.muted, 'left');
    // Standings, slim, down the left edge over the grass.
    const standings = race.positions;
    for (let i = 0; i < standings.length; i += 1) {
      const car = race.cars[standings[i]];
      const y = 140 + i * 24;
      context.fillStyle = standings[i] === race.playerIndex ? 'rgba(242, 201, 76, 0.25)' : 'rgba(16, 18, 28, 0.55)';
      context.fillRect(12, y - 17, 132, 21);
      context.fillStyle = car.color;
      context.fillRect(18, y - 12, 12, 11);
      text(`${i + 1}. ${car.name}`, 36, y, 14, PALETTE.text, 'left');
    }
    // Countdown lights, over the grass at the top of the field, off the road.
    if (screen === SCREEN_COUNTDOWN) {
      const cx = FIELD.width / 2;
      const cy = 128;
      context.fillStyle = 'rgba(10, 10, 16, 0.6)';
      context.beginPath();
      context.arc(cx, cy, 48, 0, Math.PI * 2);
      context.fill();
      for (let i = 0; i < 3; i += 1) {
        context.fillStyle = i < race.lights ? '#ff3b30' : '#3a3f4a';
        context.beginPath();
        context.arc(cx - 28 + i * 28, cy, 11, 0, Math.PI * 2);
        context.fill();
      }
    }
    if (race.state === 'racing' && playerLap(race) >= LAPS && !player.finished) {
      text('FINAL LAP', FIELD.width / 2, 110, 30, PALETTE.gold, 'center', 'bold');
    }
    if (player.wrongWay) {
      text('WRONG WAY!', FIELD.width / 2, 110, 30, PALETTE.red, 'center', 'bold');
    }
  }

  function drawPanel(x, y, w, h, title) {
    context.fillStyle = PALETTE.panel;
    roundRectPath(context, x, y, w, h, 12);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    roundRectPath(context, x, y, w, h, 12);
    context.stroke();
    text(title, FIELD.width / 2, y + 62, 44, PALETTE.text, 'center', 'bold');
  }

  function drawTitle(race, selectedCar, bestMs) {
    context.fillStyle = 'rgba(10, 12, 20, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    drawPanel(190, 90, 900, 220, 'SUNSET RIDGE GRAND PRIX');
    text('Six cars. Three laps. One sunset circuit — brake late, drift the hairpin, win it on the road.', FIELD.width / 2, 200, 20, PALETTE.muted, 'center');
    text('Pick your car — click a card, or use ← → and press Enter:', FIELD.width / 2, 240, 20, PALETTE.text, 'center');
    text('Drive with ↑ ↓ ← → or W A S D · Space is the handbrake · P pauses · M mutes', FIELD.width / 2, 276, 18, PALETTE.muted, 'center');
    for (let i = 0; i < PLAYER_CARS.length; i += 1) {
      const car = PLAYER_CARS[i];
      const card = CAR_CARDS[i];
      const chosen = i === selectedCar;
      context.fillStyle = chosen ? 'rgba(242, 201, 76, 0.22)' : PALETTE.panel;
      roundRectPath(context, card.x, card.y, card.w, card.h, 10);
      context.fill();
      context.strokeStyle = chosen ? PALETTE.gold : PALETTE.panelEdge;
      context.lineWidth = chosen ? 3 : 2;
      roundRectPath(context, card.x, card.y, card.w, card.h, 10);
      context.stroke();
      // A top-down sketch of the car.
      context.save();
      context.translate(card.x + card.w / 2, card.y + 52);
      context.fillStyle = car.color;
      roundRectPath(context, -52, -14, 104, 28, 8);
      context.fill();
      context.fillStyle = car.dark;
      roundRectPath(context, 34, -11, 12, 22, 3);
      context.fill();
      context.fillStyle = 'rgba(20, 24, 34, 0.85)';
      roundRectPath(context, -8, -10, 22, 20, 3);
      context.fill();
      context.restore();
      text(car.name, card.x + card.w / 2, card.y + 104, 22, PALETTE.text, 'center', 'bold');
      text(car.blurb, card.x + card.w / 2, card.y + 130, 14, PALETTE.muted, 'center');
    }
    if (bestMs) text(`Best race: ${formatMs(bestMs)}`, FIELD.width / 2, 600, 20, PALETTE.gold, 'center');
    text('Press Enter or click a car to race', FIELD.width / 2, 640, 22, PALETTE.gold, 'center');
  }

  function drawResults(race, bestMs) {
    context.fillStyle = 'rgba(10, 12, 20, 0.6)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const pos = playerPosition(race);
    const title = pos === 1 ? 'YOU WIN THE GRAND PRIX!' : `P${pos} — RACE COMPLETE`;
    drawPanel(340, 50, 600, 545, title);
    const player = race.cars[race.playerIndex];
    text(`Total time  ${formatMs(player.finishMs)}`, FIELD.width / 2, 184, 24, PALETTE.text, 'center');
    text(`Best lap  ${formatMs(race.bestLapMs)}`, FIELD.width / 2, 222, 24, PALETTE.text, 'center');
    for (let i = 0; i < race.lapTimes.length; i += 1) {
      text(`Lap ${i + 1}   ${formatMs(race.lapTimes[i])}`, FIELD.width / 2, 258 + i * 28, 20, PALETTE.muted, 'center');
    }
    text('Final order', FIELD.width / 2, 356, 20, PALETTE.text, 'center', 'bold');
    const order = [...race.finishedOrder];
    for (let i = 0; i < race.positions.length; i += 1) {
      if (!order.includes(race.positions[i])) order.push(race.positions[i]);
    }
    for (let i = 0; i < order.length; i += 1) {
      const car = race.cars[order[i]];
      text(`${i + 1}. ${car.name}${order[i] === race.playerIndex ? '  (you)' : ''}`, FIELD.width / 2, 382 + i * 22, 18, order[i] === race.playerIndex ? PALETTE.gold : PALETTE.muted, 'center');
    }
    context.fillStyle = PALETTE.gold;
    roundRectPath(context, RESTART_BUTTON.x, RESTART_BUTTON.y, RESTART_BUTTON.w, RESTART_BUTTON.h, 8);
    context.fill();
    text('RACE AGAIN', FIELD.width / 2, RESTART_BUTTON.y + 35, 22, '#14161f', 'center', 'bold');
    if (bestMs) text(`Best race: ${formatMs(bestMs)}`, FIELD.width / 2, 640, 18, PALETTE.gold, 'center');
  }

  /** Paint one frame for the screen the game is on. */
  function draw(viewState) {
    const { screen, race, selectedCar, bestMs } = viewState;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawGrass();
    drawTrack();
    drawTrees();
    drawSkids(race.cars);
    drawParticles(race.particles);
    // Cars furthest back first, so nearer cars overlap correctly is unnecessary
    // top-down; draw in race order, player last so it stays visible.
    const order = [...race.positions].reverse();
    for (const index of order) {
      drawCar(race.cars[index], index, index === race.playerIndex);
    }
    if (screen === SCREEN_TITLE) {
      drawTitle(race, selectedCar, bestMs);
      return;
    }
    drawHud(race, screen);
    if (screen === SCREEN_PAUSED) {
      context.fillStyle = 'rgba(10, 12, 20, 0.55)';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      drawPanel(340, 220, 600, 240, 'PAUSED');
      text('Press P or Enter to keep racing', FIELD.width / 2, 380, 22, PALETTE.muted, 'center');
    } else if (screen === SCREEN_OVER) {
      drawResults(race, bestMs);
    } else if (screen === SCREEN_COUNTDOWN && race.state === 'racing') {
      text('GO!', FIELD.width / 2, 300, 64, PALETTE.green, 'center', 'bold');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}

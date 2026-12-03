// Every tuning number, colour and car definition for Sunset Ridge Grand Prix.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size. The whole circuit fits on
// screen at once, so one screenshot shows the full track, every car and the HUD.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in a race. */
export const LAPS = 3;

/** Cars on the grid: the player plus five rivals. */
export const GRID_SIZE = 6;

/** Track half-width in world units (the asphalt is TRACK_WIDTH wide). */
export const TRACK_HALF_WIDTH = 46;
/** Run-off beyond the asphalt before a car is pushed back onto the track. */
export const RUNOFF = 30;

/** How far ahead of the car the AI steers toward, in world units. */
export const AI_LOOKAHEAD = 150;

export const PLAYER_CARS = [
  {
    id: 'falcon',
    name: 'Falcon GT',
    blurb: 'Balanced all-rounder',
    color: '#ff4757',
    dark: '#c0392b',
    accel: 250,
    topSpeed: 325,
    grip: 1.0,
    spoiler: 'wing',
  },
  {
    id: 'comet',
    name: 'Comet S',
    blurb: 'Top speed, lazy corners',
    color: '#1e90ff',
    dark: '#1565c0',
    accel: 205,
    topSpeed: 365,
    grip: 0.92,
    spoiler: 'fin',
  },
  {
    id: 'badger',
    name: 'Badger R',
    blurb: 'Grip and rocket launches',
    color: '#ffa502',
    dark: '#e67e22',
    accel: 305,
    topSpeed: 290,
    grip: 1.16,
    spoiler: 'ducktail',
  },
];

/** The five rivals: each a different car with its own pace and racing line offset. */
export const RIVALS = [
  { name: 'Vex', color: '#eccc68', dark: '#b7950b', accel: 245, topSpeed: 322, grip: 1.0, offset: -22, skill: 0.97 },
  { name: 'Nova', color: '#a55eea', dark: '#7d3c98', accel: 255, topSpeed: 318, grip: 1.02, offset: 18, skill: 0.95 },
  { name: 'Ghost', color: '#f1f2f6', dark: '#95a5a6', accel: 240, topSpeed: 326, grip: 0.99, offset: -8, skill: 0.93 },
  { name: 'Reef', color: '#00d2d3', dark: '#0097a7', accel: 260, topSpeed: 312, grip: 1.04, offset: 26, skill: 0.91 },
  { name: 'Ember', color: '#ff6b81', dark: '#d63031', accel: 235, topSpeed: 330, grip: 0.97, offset: 6, skill: 0.89 },
];

export const PALETTE = {
  backdrop: '#14161f',
  grass: '#2f7a3d',
  grassDark: '#2a6e37',
  grassLight: '#358a46',
  sand: '#c9a86a',
  asphalt: '#3a3f4a',
  asphaltEdge: '#e8e8e8',
  kerbRed: '#d63031',
  kerbWhite: '#f5f6fa',
  startLine: '#f5f6fa',
  tyre: '#1c1e26',
  smoke: 'rgba(220, 220, 220, 0.55)',
  spark: '#ffd32a',
  panel: 'rgba(16, 18, 28, 0.88)',
  panelEdge: '#4a5160',
  text: '#f5f6fa',
  muted: '#a4b0be',
  gold: '#f2c94c',
  green: '#2ed573',
  red: '#ff4757',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best total race time is kept between visits (this browser only). */
export const BEST_KEY = 'sunset-ridge.best-ms';

// Sunset Coast Grand Prix — every tunable number for the game in one place.
// The track is a closed coastal circuit: a long start straight, a hairpin, an
// S-curve, a sweeping seaside bend and a chicane before the run home.
export const WORLD = { width: 4930, height: 3335 };

export const TRACK = {
  width: 118,
  halfWidth: 59,
  // Control points of the closed Catmull-Rom centreline (world units, y down).
  // The circuit runs clockwise: start straight along the bottom, up the right
  // side past the sea, across the top, and down the left through the S-curves.
  points: [
    [754, 2581], [1523, 2639], [2393, 2581], [3190, 2465],
    [3886, 2204], [4292, 1711], [4350, 1131], [3944, 667],
    [3100, 420], [2400, 760], [1750, 560], [1150, 980],
    [700, 1300], [551, 1769], [522, 2204],
  ],
  // Spline samples: more samples, smoother curves and cheaper lookups.
  samples: 900,
  // Checkpoints (fractions of lap) a car must pass before a lap can count.
  checkpoints: [0.25, 0.5, 0.75],
  // Boost pads: fractions of lap where a chevron pad sits on the racing line.
  boostPads: [0.08, 0.42, 0.68],
  laps: 3,
};

export const CAR = {
  length: 46,
  width: 24,
  // Arcade handling: quick to pick up, forgiving in the corners.
  engineAccel: 560,
  brakeAccel: 980,
  reverseAccel: 380,
  maxSpeed: 560,
  maxReverse: 200,
  drag: 0.35,
  // Steering: full lock turns the car at up to this rate at mid speed.
  steerRate: 2.9,
  gripOnTrack: 7.5,
  gripOffTrack: 2.6,
  gripDrift: 3.4,
  offTrackMaxSpeed: 300,
  boostAccel: 720,
  boostMaxSpeed: 700,
  boostSeconds: 1.25,
};

export const RACE = {
  countdownSeconds: 3,
  // Rivals: name, colour, number, base pace (fraction of the player's top
  // speed) and how wide they run through corners. All four cars are told
  // apart by silhouette as well as colour (see render.js).
  rivals: [
    { name: 'AZZURA', color: '#2f7fe0', dark: '#1c4f96', number: 2, pace: 0.985, offset: -26, nose: 'wedge' },
    { name: 'VERDE', color: '#37b24d', dark: '#1f6e2e', number: 5, pace: 0.965, offset: 24, nose: 'round' },
    { name: 'SOL', color: '#f5b301', dark: '#a67c00', number: 9, pace: 0.945, offset: 0, nose: 'flat' },
  ],
  player: { name: 'EMBER', color: '#ff5a2a', dark: '#b32d12', number: 7, nose: 'wedge' },
};

export const VIEW = {
  width: 1280,
  height: 720,
  // Camera zoom at standstill and at top speed (zooms out as you go faster).
  zoomSlow: 0.92,
  zoomFast: 0.62,
};

export const KEYS = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  pause: ['KeyP', 'Escape'],
  confirm: ['Enter', 'Space'],
};

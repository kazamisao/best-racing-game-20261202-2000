// Shared constants for Switchback Salvage: the volcanic-caldera rally racer.
// One job: numbers and names, no logic.
export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;
export const TOTAL_LAPS = 3;
export const STEP = 1 / 60;

// The lightning-bolt loop around the caldera. Points run in driving order;
// the start/finish line is P0, mid-way along the bottom straight, so the
// grid slots just behind it sit on open road, not on a corner.
export const TRACK_POINTS = [
  { x: 900, y: 1250 }, // P0 start/finish (mid bottom straight)
  { x: 1500, y: 1250 }, // P1 bottom straight
  { x: 1650, y: 1080 }, // P2 climb out of the bowl
  { x: 950, y: 880 }, // P3 long diagonal back west
  { x: 820, y: 700 }, // P4 hairpin one (sharp reversal)
  { x: 1550, y: 520 }, // P5 quarry straight
  { x: 1680, y: 330 }, // P6 hairpin two (sharp reversal)
  { x: 950, y: 220 }, // P7 top straight
  { x: 520, y: 420 }, // P8 drop toward the bridge
  { x: 700, y: 700 }, // P9 bridge exit
  { x: 420, y: 950 }, // P10 inner zig
  { x: 300, y: 1250 }, // P11 back to the bottom straight
];
export const TRACK_WIDTH = 150;
export const BRIDGE_WIDTH = 92;
// Segment indexes (start point -> next point) with a special surface.
export const GRAVEL_SEGMENT = 4; // P4 -> P5, the quarry straight
export const BRIDGE_SEGMENT = 9; // P9 -> P10, the narrow plank bridge

// Car physics (world units are pixels, time is seconds).
export const PHYSICS = {
  accel: 340,
  brake: 640,
  reverseAccel: 160,
  maxReverse: 150,
  turnRate: 2.7,
  drag: 0.14,
  offRoadDrag: 2.1,
  driftMinSpeed: 260,
  driftMinSteer: 0.75,
  boostMultiplier: 1.28,
};

// The four cars on the grid. The player is Ember; the rest are rivals with
// their own silhouette colour, pace and racing line offset.
export const CARS = [
  { name: 'Ember', color: '#ff7a1a', dark: '#b34d00', topSpeed: 520, isPlayer: true, offset: 0 },
  { name: 'Cinder', color: '#2f7fe0', dark: '#17457e', topSpeed: 505, isPlayer: false, offset: -42 },
  { name: 'Pumice', color: '#37b24d', dark: '#1d6b2c', topSpeed: 488, isPlayer: false, offset: 42 },
  { name: 'Obsidian', color: '#9b59d0', dark: '#5e2f85', topSpeed: 470, isPlayer: false, offset: 0 },
];

export const COUNTDOWN_SECONDS = 3;

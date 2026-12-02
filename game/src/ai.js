// The three rival drivers: each follows the centreline with its own lateral
// offset and pace, brakes early for hairpins, and rubber-bands gently toward
// the player so the field stays close for a whole race.
import { createCar, stepCar } from './car.js';

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function normalizeAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

/** A rival driver on the grid, at `along` on the track with its racing-line offset. */
export function createAiDriver(track, spec) {
  const start = track.pointAt(spec.along ?? 0, spec.offset ?? 0);
  const car = createCar({
    name: spec.name ?? 'Rival',
    color: spec.color ?? '#2f7fe0',
    dark: spec.dark ?? '#17457e',
    x: start.x,
    y: start.y,
    angle: start.angle,
    topSpeed: (spec.baseSpeed ?? 470) * 1.3,
  });
  const gridAlong = track.nearestOnTrack(car.x, car.y).along;
  return {
    car,
    name: spec.name ?? 'Rival',
    offset: spec.offset ?? 0,
    baseSpeed: spec.baseSpeed ?? 470,
    laps: 0,
    startAlong: gridAlong,
    crossedLine: false,
    prevAlong: gridAlong,
    progress: 0,
    braking: false,
  };
}

/**
 * Total distance this driver has covered since the start, for rubber-banding
 * and positions. Measured from its grid slot, so a driver starting behind the
 * line does not look a lap ahead.
 */
export function aiProgress(driver, track) {
  const along = track.nearestOnTrack(driver.car.x, driver.car.y).along;
  const wrapped = (along - driver.startAlong + track.totalLength) % track.totalLength;
  return driver.laps * track.totalLength + wrapped;
}

/**
 * Steer one rival a step. `playerProgress` is the player's total distance;
 * a rival far behind gets a faster target, one far ahead a slower one.
 * `others` are the other cars on track: a rival brakes and shifts its line
 * rather than shunting the car ahead of it.
 */
export function stepAi(driver, dt, track, playerProgress = 0, others = []) {
  const car = driver.car;
  const near = track.nearestOnTrack(car.x, car.y);
  // Lap counting for progress: a wrap from the end back to the start. The
  // first crossing is just the start of lap one, not a lap completed.
  if (driver.prevAlong > track.totalLength * 0.75 && near.along < track.totalLength * 0.25) {
    if (driver.crossedLine) driver.laps += 1;
    driver.crossedLine = true;
  }
  driver.prevAlong = near.along;
  driver.progress = aiProgress(driver, track);

  // Rubber-band: a small absolute nudge toward the player's pace, so the
  // field stays close without letting the slowest car outrun the fastest.
  let targetSpeed = driver.baseSpeed;
  const gap = playerProgress - driver.progress;
  targetSpeed += clamp(gap * 0.03, -18, 18);

  // Traffic ahead: the nearest other car in front of this one.
  let ahead = null;
  const hx = Math.cos(car.angle);
  const hy = Math.sin(car.angle);
  for (const other of others) {
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const dist = Math.hypot(dx, dy);
    const forward = dx * hx + dy * hy;
    if (dist < 120 && forward > 0 && (ahead === null || dist < ahead.dist)) {
      ahead = { dist, side: Math.sign(hx * dy - hy * dx) || 1 };
    }
  }
  // Shift the racing line away from the car ahead; brake if right on it.
  const offset = driver.offset + (ahead ? -ahead.side * 38 : 0);
  const input = autopilotInput(car, track, ahead && ahead.dist < 110 ? targetSpeed * 0.7 : targetSpeed, offset);
  if (ahead && ahead.dist < 64) {
    input.throttle = 0;
    input.brake = 1;
  }
  driver.braking = input.braking || input.brake > 0;
  stepCar(car, input, dt, track);
  return driver;
}

/**
 * The steering + speed input that drives a car along the centreline with a
 * lateral `offset`: aim at a lookahead point, brake early for corners, slow
 * on gravel. Shared by the rivals and by the screenshot autopilot.
 */
export function autopilotInput(car, track, targetSpeed, offset = 0) {
  const near = track.nearestOnTrack(car.x, car.y);
  const lookahead = 150;
  const target = track.pointAt(near.along + lookahead, offset);
  const desired = Math.atan2(target.y - car.y, target.x - car.x);
  const diff = normalizeAngle(desired - car.angle);
  const steer = clamp(diff * 2.4, -1, 1);

  let speed = targetSpeed;
  const curve = track.curvatureAhead(near.along, 200);
  if (curve > 1.2) speed *= 0.52;
  else if (curve > 0.6) speed *= 0.75;
  else if (curve > 0.3) speed *= 0.9;
  if (track.surfaceAt(near.along) === 'gravel') speed *= 0.9;

  const throttle = car.speed < speed ? 1 : 0;
  const brake = car.speed > speed * 1.12 ? 1 : 0;
  return { throttle, brake, steer, braking: brake > 0 };
}

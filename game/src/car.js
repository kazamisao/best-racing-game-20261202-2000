// One car's arcade physics: throttle, brake, steering that only bites while
// moving, drift with a boost payoff, off-road drag and wall push-back.
// Velocity is a vector so a drift visibly slides sideways from the heading.
import { PHYSICS } from './config.js';

/** A fresh car at (x, y) facing `angle` (radians, 0 = east, y grows down). */
export function createCar(spec) {
  const angle = spec.angle ?? 0;
  const speed = spec.speed ?? 0;
  return {
    name: spec.name ?? 'Car',
    color: spec.color ?? '#ff7a1a',
    dark: spec.dark ?? '#b34d00',
    x: spec.x ?? 0,
    y: spec.y ?? 0,
    angle,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    speed,
    topSpeed: spec.topSpeed ?? 500,
    drifting: false,
    driftCharge: 0,
    boostTimer: 0,
    offRoad: false,
    scraping: false,
  };
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function normalizeAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

/**
 * Advance one car a fixed step. `input` is { throttle 0..1, brake 0..1,
 * steer -1..1 }. `track` supplies the road for drag and wall checks.
 */
export function stepCar(car, input, dt, track) {
  const topSpeed = car.topSpeed * (car.boostTimer > 0 ? PHYSICS.boostMultiplier : 1);
  if (car.boostTimer > 0) car.boostTimer -= dt;

  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  const forwardSpeed = car.vx * forwardX + car.vy * forwardY;

  // Throttle and brake work along the car's heading.
  if (input.throttle > 0 && forwardSpeed < topSpeed) {
    car.vx += forwardX * PHYSICS.accel * input.throttle * dt;
    car.vy += forwardY * PHYSICS.accel * input.throttle * dt;
  }
  if (input.brake > 0) {
    if (forwardSpeed > 5) {
      const cut = Math.min(forwardSpeed, PHYSICS.brake * input.brake * dt);
      car.vx -= forwardX * cut;
      car.vy -= forwardY * cut;
    } else {
      // Standing still with the brake held reverses, slowly.
      car.vx -= forwardX * PHYSICS.reverseAccel * input.brake * dt;
      car.vy -= forwardY * PHYSICS.reverseAccel * input.brake * dt;
    }
  }

  // Steering: no bite at a standstill, less at top speed, extra yaw in a drift.
  // A car scraping the wall keeps some bite even when slow, so it can turn away.
  const speedNow = Math.hypot(car.vx, car.vy);
  let gripBase = clamp(speedNow / 140, 0, 1);
  if (car.scraping) gripBase = Math.max(gripBase, 0.3);
  const grip = gripBase * (1 - clamp(speedNow / topSpeed, 0, 1) * 0.55);
  const wasDrifting = car.drifting;
  car.drifting = Math.abs(input.steer) > PHYSICS.driftMinSteer && speedNow > PHYSICS.driftMinSpeed && input.throttle > 0;
  const yaw = PHYSICS.turnRate * (car.drifting ? 1.35 : 1) * grip;
  car.angle += input.steer * yaw * dt * (forwardSpeed < -1 ? -1 : 1);

  // Drift charge builds while sliding; straightening banks it as boost.
  if (car.drifting) {
    car.driftCharge = Math.min(2.5, car.driftCharge + dt);
  } else if (wasDrifting && car.driftCharge >= 0.25) {
    car.boostTimer = clamp(car.driftCharge * 0.8, 0.3, 1.6);
    car.driftCharge = 0;
  } else if (!car.drifting) {
    car.driftCharge = Math.max(0, car.driftCharge - dt * 2);
  }

  // Velocity chases the heading: fast on asphalt grip, loose while drifting.
  const newForwardX = Math.cos(car.angle);
  const newForwardY = Math.sin(car.angle);
  const newForwardSpeed = car.vx * newForwardX + car.vy * newForwardY;
  const sideX = -newForwardY;
  const sideY = newForwardX;
  let sideSpeed = car.vx * sideX + car.vy * sideY;
  const gripRate = car.drifting ? 2.4 : 9;
  sideSpeed *= Math.max(0, 1 - gripRate * dt);
  car.vx = newForwardX * newForwardSpeed + sideX * sideSpeed;
  car.vy = newForwardY * newForwardSpeed + sideY * sideSpeed;

  // Drag: gentle on the road, heavy in the dirt.
  const near = track.nearestOnTrack(car.x, car.y);
  const halfWidth = track.widthAt(near.along) / 2;
  car.offRoad = Math.abs(near.offset) > halfWidth;
  const drag = PHYSICS.drag + (car.offRoad ? PHYSICS.offRoadDrag : 0);
  car.vx *= Math.max(0, 1 - drag * dt);
  car.vy *= Math.max(0, 1 - drag * dt);

  // Reverse is capped; forward speed is capped at the (boosted) top speed.
  const after = Math.hypot(car.vx, car.vy);
  const forwardAfter = car.vx * newForwardX + car.vy * newForwardY;
  if (forwardAfter > topSpeed) {
    const excess = forwardAfter - topSpeed;
    car.vx -= newForwardX * excess;
    car.vy -= newForwardY * excess;
  } else if (forwardAfter < -PHYSICS.maxReverse) {
    const excess = -PHYSICS.maxReverse - forwardAfter;
    car.vx += newForwardX * excess;
    car.vy += newForwardY * excess;
  }
  car.speed = Math.hypot(car.vx, car.vy);

  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Wall: past the verge the car is pushed back inside and scrubbed of speed.
  const afterMove = track.nearestOnTrack(car.x, car.y);
  const limit = track.widthAt(afterMove.along) / 2 + 16;
  car.scraping = false;
  if (Math.abs(afterMove.offset) > limit) {
    const push = Math.abs(afterMove.offset) - limit;
    // Move back toward the centreline along the offset direction.
    const nx = (car.x - afterMove.point.x) / Math.max(1, Math.abs(afterMove.offset));
    const ny = (car.y - afterMove.point.y) / Math.max(1, Math.abs(afterMove.offset));
    car.x -= nx * push;
    car.y -= ny * push;
    // Kill the outward velocity component.
    const outward = car.vx * nx + car.vy * ny;
    if (outward > 0) {
      car.vx -= nx * outward * 1.4;
      car.vy -= ny * outward * 1.4;
    }
    car.speed = Math.hypot(car.vx, car.vy);
    car.scraping = true;
    // The wall guides the car: ease its heading toward the road direction so
    // a head-on scrape turns into sliding along the wall, not a dead stop.
    car.angle += normalizeAngle(afterMove.angle - car.angle) * 0.1;
  }
  return car;
}

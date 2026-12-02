// Tests for car physics: accel, brake, steering, off-road drag,
// drift charge and boost, wall push-back. Written before the implementation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../game/src/track.js';
import { createCar, stepCar } from '../game/src/car.js';

const RECT = [
  { x: 0, y: 0 },
  { x: 400, y: 0 },
  { x: 400, y: 300 },
  { x: 0, y: 300 },
];
const track = buildTrack(RECT, { width: 200 });

function carOnStraight(speed = 0) {
  return createCar({ x: 200, y: 0, angle: 0, topSpeed: 500, speed });
}

test('accelerating from rest increases speed', () => {
  const car = carOnStraight(0);
  stepCar(car, { throttle: 1, brake: 0, steer: 0 }, 1 / 60, track);
  assert.ok(car.speed > 0, `speed ${car.speed}`);
});

test('braking reduces speed', () => {
  const car = carOnStraight(300);
  stepCar(car, { throttle: 0, brake: 1, steer: 0 }, 1 / 60, track);
  assert.ok(car.speed < 300, `speed ${car.speed}`);
});

test('steering changes heading only while moving', () => {
  const still = carOnStraight(0);
  stepCar(still, { throttle: 0, brake: 0, steer: 1 }, 1 / 60, track);
  assert.equal(still.angle, 0);
  const moving = carOnStraight(200);
  stepCar(moving, { throttle: 0, brake: 0, steer: 1 }, 1 / 60, track);
  assert.ok(moving.angle > 0, `angle ${moving.angle}`);
});

test('off-road drag slows the car hard', () => {
  const onRoad = carOnStraight(300);
  const offRoad = createCar({ x: 200, y: 150, angle: 0, topSpeed: 500, speed: 300 });
  stepCar(onRoad, { throttle: 0, brake: 0, steer: 0 }, 1, track);
  stepCar(offRoad, { throttle: 0, brake: 0, steer: 0 }, 1, track);
  assert.ok(offRoad.speed < onRoad.speed, `off ${offRoad.speed} vs on ${onRoad.speed}`);
});

test('hard steering at speed builds drift charge and grants boost', () => {
  const car = carOnStraight(380);
  let charged = false;
  let everDrifting = false;
  for (let i = 0; i < 90; i += 1) {
    stepCar(car, { throttle: 1, brake: 0, steer: 1 }, 1 / 60, track);
    if (car.driftCharge > 0.2) charged = true;
    if (car.drifting) everDrifting = true;
  }
  assert.equal(charged, true, `driftCharge ${car.driftCharge}`);
  assert.equal(everDrifting, true, 'car never entered a drift');
  // Straighten out: the charge converts into a boost timer (latch it, the
  // boost itself is short-lived by design).
  let sawBoost = false;
  for (let i = 0; i < 30; i += 1) {
    stepCar(car, { throttle: 1, brake: 0, steer: 0 }, 1 / 60, track);
    if (car.boostTimer > 0) sawBoost = true;
  }
  assert.equal(sawBoost, true, `boostTimer ${car.boostTimer}`);
});

test('wall contact pushes the car back inside the road', () => {
  // Drive sideways off the road: heading +y, away from the centreline.
  const car = createCar({ x: 200, y: 140, angle: Math.PI / 2, topSpeed: 500, speed: 200 });
  for (let i = 0; i < 120; i += 1) {
    stepCar(car, { throttle: 1, brake: 0, steer: 0 }, 1 / 60, track);
  }
  const near = track.nearestOnTrack(car.x, car.y);
  assert.ok(Math.abs(near.offset) <= 130, `offset ${near.offset}`);
});

test('a car pinned against the wall can turn away and escape', () => {
  // Facing straight into the bottom wall of the rectangle, nose on the verge.
  const car = createCar({ x: 200, y: 110, angle: Math.PI / 2, topSpeed: 500, speed: 10 });
  let escaped = false;
  for (let i = 0; i < 60 * 4; i += 1) {
    stepCar(car, { throttle: 1, brake: 0, steer: -1 }, 1 / 60, track);
    const near = track.nearestOnTrack(car.x, car.y);
    if (Math.abs(near.offset) < 60 && car.speed > 150) escaped = true;
  }
  assert.equal(escaped, true, `speed ${car.speed} at ${car.x},${car.y}`);
});

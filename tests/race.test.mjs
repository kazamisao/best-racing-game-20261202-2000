// Tests for race progress: checkpoints gate laps, 3 laps finish the race,
// positions order cars by progress. Written before the implementation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../game/src/track.js';
import { createCar } from '../game/src/car.js';
import { createRace, updateRace, totalProgress } from '../game/src/race.js';

const RECT = [
  { x: 0, y: 0 },
  { x: 400, y: 0 },
  { x: 400, y: 300 },
  { x: 0, y: 300 },
];
const track = buildTrack(RECT, { width: 200 });

function carAtAlong(along) {
  const p = track.pointAt(along, 0);
  const car = createCar({ x: p.x, y: p.y, angle: p.angle, topSpeed: 500 });
  return car;
}

test('lap does not count when the start line is crossed without checkpoints', () => {
  const race = createRace(track, 3);
  const car = carAtAlong(10);
  updateRace(race, car, track);
  // Teleport just past the start line without passing any checkpoint.
  const past = carAtAlong(track.totalLength - 5);
  updateRace(race, past, track);
  assert.equal(race.lap, 1, `lap ${race.lap}`);
});

test('lap counts after all checkpoints are passed in order', () => {
  const race = createRace(track, 3);
  const fractions = [0.05, 0.3, 0.55, 0.8, 0.97];
  for (const f of fractions) updateRace(race, carAtAlong(track.totalLength * f), track);
  updateRace(race, carAtAlong(10), track);
  assert.equal(race.lap, 2, `lap ${race.lap}`);
});

test('race finishes after the final lap', () => {
  const race = createRace(track, 3);
  for (let lap = 0; lap < 3; lap += 1) {
    for (const f of [0.05, 0.3, 0.55, 0.8, 0.97]) updateRace(race, carAtAlong(track.totalLength * f), track);
    updateRace(race, carAtAlong(10), track);
  }
  assert.equal(race.finished, true);
  assert.equal(race.lap, 4, `lap ${race.lap}`);
});

test('positions order cars by total progress', () => {
  const race = createRace(track, 3);
  const a = carAtAlong(100);
  const b = carAtAlong(900);
  const c = carAtAlong(500);
  const order = [a, b, c].map((car) => totalProgress(race, car, track));
  assert.ok(order[1] > order[2] && order[2] > order[0], `progress ${order}`);
});

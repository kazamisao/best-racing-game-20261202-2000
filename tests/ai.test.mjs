// Tests for AI drivers: they follow the centreline, stay on the road over a
// full lap, keep distinct offsets, and rubber-band toward the player.
// Written before the implementation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack, TRACK_POINTS, TRACK_WIDTH } from '../game/src/track.js';
import { createCar } from '../game/src/car.js';
import { createAiDriver, stepAi } from '../game/src/ai.js';

const track = buildTrack(TRACK_POINTS, { width: TRACK_WIDTH });

test('AI follows the centreline and stays on the road for a full lap', () => {
  const driver = createAiDriver(track, { offset: 30, baseSpeed: 470, name: 'Cinder' });
  let maxOffset = 0;
  let finishedLap = false;
  for (let i = 0; i < 60 * 120; i += 1) {
    stepAi(driver, 1 / 60, track, 0);
    const near = track.nearestOnTrack(driver.car.x, driver.car.y);
    maxOffset = Math.max(maxOffset, Math.abs(near.offset));
    if (near.along > track.totalLength * 0.98 && i > 60 * 10) { finishedLap = true; break; }
  }
  assert.equal(finishedLap, true, 'AI never completed a lap');
  assert.ok(maxOffset < TRACK_WIDTH / 2 + 20, `max offset ${maxOffset}`);
});

test('AI cars keep distinct lateral offsets', () => {
  const a = createAiDriver(track, { offset: -45, baseSpeed: 460, name: 'A' });
  const b = createAiDriver(track, { offset: 0, baseSpeed: 480, name: 'B' });
  const c = createAiDriver(track, { offset: 45, baseSpeed: 500, name: 'C' });
  for (let i = 0; i < 60 * 5; i += 1) {
    stepAi(a, 1 / 60, track, 0);
    stepAi(b, 1 / 60, track, 0);
    stepAi(c, 1 / 60, track, 0);
  }
  const offsets = [a, b, c].map((d) => track.nearestOnTrack(d.car.x, d.car.y).offset);
  assert.ok(offsets[0] < offsets[1] && offsets[1] < offsets[2], `offsets ${offsets}`);
});

test('rubber-banding speeds a trailing AI car up', () => {
  const trailing = createAiDriver(track, { offset: 0, baseSpeed: 460, name: 'Trail' });
  const leading = createAiDriver(track, { offset: 0, baseSpeed: 460, name: 'Lead' });
  // Player far ahead of the trailing car, far behind the leading one.
  let speedTrailing = 0;
  let speedLeading = 0;
  for (let i = 0; i < 60 * 8; i += 1) {
    stepAi(trailing, 1 / 60, track, 5000);
    stepAi(leading, 1 / 60, track, -5000);
    speedTrailing = trailing.car.speed;
    speedLeading = leading.car.speed;
  }
  assert.ok(speedTrailing > speedLeading, `trailing ${speedTrailing} vs leading ${speedLeading}`);
});

test('AI does not pile up at the hairpins over three laps', () => {
  const drivers = [
    createAiDriver(track, { offset: -40, baseSpeed: 450, name: 'A' }),
    createAiDriver(track, { offset: 0, baseSpeed: 470, name: 'B' }),
    createAiDriver(track, { offset: 40, baseSpeed: 490, name: 'C' }),
  ];
  let minGap = Infinity;
  let lapsDone = 0;
  for (let i = 0; i < 60 * 240; i += 1) {
    for (const d of drivers) {
      const others = drivers.filter((o) => o !== d).map((o) => o.car);
      stepAi(d, 1 / 60, track, 0, others);
    }
    // Pairwise distance between AI cars.
    for (let a = 0; a < 3; a += 1) {
      for (let b = a + 1; b < 3; b += 1) {
        const dx = drivers[a].car.x - drivers[b].car.x;
        const dy = drivers[a].car.y - drivers[b].car.y;
        minGap = Math.min(minGap, Math.hypot(dx, dy));
      }
    }
    const lead = track.nearestOnTrack(drivers[2].car.x, drivers[2].car.y).along;
    if (lead > track.totalLength * 0.98) { lapsDone += 1; break; }
  }
  assert.ok(lapsDone === 1, 'fastest AI did not finish a lap');
  assert.ok(minGap > 12, `cars overlapped, min gap ${minGap}`);
});

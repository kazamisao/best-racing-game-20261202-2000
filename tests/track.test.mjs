// Tests for track geometry: centerline, nearest point, lap progress,
// curvature lookahead, surfaces. Written before the implementation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack, TRACK_POINTS, TRACK_WIDTH } from '../game/src/track.js';

// A simple rectangle loop, easy to reason about by hand.
const RECT = [
  { x: 0, y: 0 },
  { x: 400, y: 0 },
  { x: 400, y: 300 },
  { x: 0, y: 300 },
];

test('nearest point on a straight segment returns the projection', () => {
  const track = buildTrack(RECT, { width: 100 });
  const near = track.nearestOnTrack(200, 40);
  assert.ok(Math.abs(near.point.x - 200) < 1, `x ${near.point.x}`);
  assert.ok(Math.abs(near.point.y - 0) < 1, `y ${near.point.y}`);
  assert.ok(Math.abs(near.along - 200) < 1, `along ${near.along}`);
  assert.ok(Math.abs(Math.abs(near.offset) - 40) < 1, `offset ${near.offset}`);
});

test('along increases monotonically around a loop and wraps', () => {
  const track = buildTrack(RECT, { width: 100 });
  const total = track.totalLength;
  assert.ok(Math.abs(total - 1400) < 1, `total ${total}`);
  const p0 = track.pointAt(0, 0);
  assert.ok(Math.abs(p0.x - 0) < 1 && Math.abs(p0.y - 0) < 1);
  const pHalf = track.pointAt(total / 2, 0);
  assert.ok(Math.abs(pHalf.x - 400) < 1 && Math.abs(pHalf.y - 300) < 1, `half ${pHalf.x},${pHalf.y}`);
  const wrapped = track.pointAt(total + 100, 0);
  const plain = track.pointAt(100, 0);
  assert.ok(Math.abs(wrapped.x - plain.x) < 1 && Math.abs(wrapped.y - plain.y) < 1);
});

test('isOnRoad is true inside the width and false outside it', () => {
  const track = buildTrack(RECT, { width: 100 });
  assert.equal(track.isOnRoad(200, 20), true);
  assert.equal(track.isOnRoad(200, 49), true);
  assert.equal(track.isOnRoad(200, 80), false);
});

test('curvature ahead is high before a sharp corner and low on a straight', () => {
  const track = buildTrack(RECT, { width: 100 });
  const beforeCorner = track.curvatureAhead(300, 200);
  const midStraight = track.curvatureAhead(100, 150);
  assert.ok(beforeCorner > 0.8, `corner curvature ${beforeCorner}`);
  assert.ok(midStraight < 0.2, `straight curvature ${midStraight}`);
});

test('real track: start line, hairpins and surfaces exist', () => {
  const track = buildTrack(TRACK_POINTS, { width: TRACK_WIDTH });
  assert.ok(track.totalLength > 4000, `total ${track.totalLength}`);
  // The start/finish sits on the first segment.
  const start = track.pointAt(0, 0);
  assert.ok(Math.abs(start.x - TRACK_POINTS[0].x) < 1);
  // Quarry gravel somewhere on the track, and a narrow bridge somewhere.
  let sawGravel = false;
  let sawBridge = false;
  for (let along = 0; along < track.totalLength; along += 25) {
    const s = track.surfaceAt(along);
    if (s === 'gravel') sawGravel = true;
    if (s === 'bridge') sawBridge = true;
  }
  assert.equal(sawGravel, true, 'no gravel section found');
  assert.equal(sawBridge, true, 'no bridge section found');
  // Bridge is narrower than the normal road.
  for (let along = 0; along < track.totalLength; along += 25) {
    if (track.surfaceAt(along) === 'bridge') {
      assert.ok(track.widthAt(along) < TRACK_WIDTH, `bridge width ${track.widthAt(along)}`);
    }
  }
});

test('real track: hairpin curvature is sharp', () => {
  const track = buildTrack(TRACK_POINTS, { width: TRACK_WIDTH });
  let maxCurvature = 0;
  for (let along = 0; along < track.totalLength; along += 20) {
    maxCurvature = Math.max(maxCurvature, track.curvatureAhead(along, 160));
  }
  assert.ok(maxCurvature > 1.5, `max curvature ${maxCurvature}`);
});

// The lightning-bolt track: centreline geometry, nearest-point queries,
// curvature lookahead and surfaces. Pure geometry, no rendering, no input.
import { TRACK_POINTS, TRACK_WIDTH, GRAVEL_SEGMENT, BRIDGE_SEGMENT, BRIDGE_WIDTH } from './config.js';

function normalizeAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

/**
 * Build a closed-loop track from waypoints. Each segment keeps its start,
 * direction, length and cumulative distance from the start line, so any
 * distance along the loop maps back to a point, an angle and a surface.
 */
export function buildTrack(points, options = {}) {
  const width = options.width ?? TRACK_WIDTH;
  const segments = [];
  let totalLength = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const surface = i === GRAVEL_SEGMENT ? 'gravel' : i === BRIDGE_SEGMENT ? 'bridge' : 'asphalt';
    segments.push({
      index: i,
      ax: a.x,
      ay: a.y,
      bx: b.x,
      by: b.y,
      dx: dx / len,
      dy: dy / len,
      angle: Math.atan2(dy, dx),
      len,
      start: totalLength,
      surface,
      roadWidth: i === BRIDGE_SEGMENT ? BRIDGE_WIDTH : width,
    });
    totalLength += len;
  }

  function wrap(along) {
    let a = along % totalLength;
    if (a < 0) a += totalLength;
    return a;
  }

  function segmentAt(along) {
    const a = wrap(along);
    for (let i = segments.length - 1; i >= 0; i -= 1) {
      if (a >= segments[i].start) return segments[i];
    }
    return segments[0];
  }

  /** Point on the centreline `along` px from the start, shifted `offset` px sideways. */
  function pointAt(along, offset = 0) {
    const seg = segmentAt(along);
    const t = wrap(along) - seg.start;
    const cx = seg.ax + seg.dx * t;
    const cy = seg.ay + seg.dy * t;
    // Sideways normal (-dy, dx): consistent for every segment.
    return { x: cx - seg.dy * offset, y: cy + seg.dx * offset, angle: seg.angle, segment: seg.index };
  }

  /** Closest centreline point to (x, y): distance along, signed sideways offset, segment. */
  function nearestOnTrack(x, y) {
    let best = null;
    for (const seg of segments) {
      const px = x - seg.ax;
      const py = y - seg.ay;
      let t = px * seg.dx + py * seg.dy;
      t = Math.max(0, Math.min(seg.len, t));
      const qx = seg.ax + seg.dx * t;
      const qy = seg.ay + seg.dy * t;
      const dist = Math.hypot(x - qx, y - qy);
      if (best === null || dist < best.dist) {
        const cross = seg.dx * (y - qy) - seg.dy * (x - qx);
        best = {
          point: { x: qx, y: qy },
          along: seg.start + t,
          offset: cross,
          dist,
          segment: seg.index,
          angle: seg.angle,
        };
      }
    }
    return best;
  }

  /** Total turn (radians) in the `lookahead` px after `along`: high before a hairpin. */
  function curvatureAhead(along, lookahead) {
    let total = 0;
    let prevAngle = pointAt(along, 0).angle;
    const step = 8;
    for (let d = step; d <= lookahead; d += step) {
      const angle = pointAt(along + d, 0).angle;
      total += Math.abs(normalizeAngle(angle - prevAngle));
      prevAngle = angle;
    }
    return total;
  }

  function widthAt(along) {
    return segmentAt(along).roadWidth;
  }

  function surfaceAt(along) {
    return segmentAt(along).surface;
  }

  function isOnRoad(x, y) {
    const near = nearestOnTrack(x, y);
    return Math.abs(near.offset) <= widthAt(near.along) / 2;
  }

  return { points, segments, totalLength, width, pointAt, nearestOnTrack, curvatureAhead, widthAt, surfaceAt, isOnRoad };
}

export { TRACK_POINTS, TRACK_WIDTH };

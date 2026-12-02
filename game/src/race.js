// Race progress: checkpoints gate each lap, laps count at the start line,
// positions come from total distance covered. Pure state, no rendering.
export const CHECKPOINT_FRACTIONS = [0.25, 0.5, 0.75];

/** A fresh race over `totalLaps` laps on `track`. */
export function createRace(track, totalLaps) {
  return {
    track,
    totalLaps,
    lap: 1,
    nextCheckpoint: 0,
    finished: false,
    raceTime: 0,
    lapTimes: [],
    lapStart: 0,
    prevAlong: 0,
    started: false,
  };
}

/** Distance a car has covered in the whole race, for position ordering. */
export function totalProgress(race, car, track) {
  const along = track.nearestOnTrack(car.x, car.y).along;
  const lapsDone = Math.max(0, race.lap - 1);
  return lapsDone * track.totalLength + along;
}

/**
 * Feed a car's position in after each physics step. `dt` advances the clock.
 * A lap counts only after the three checkpoints were passed in order; the
 * race finishes when the final lap's start line is crossed.
 */
export function updateRace(race, car, track, dt = 0) {
  if (race.finished) return race;
  race.raceTime += dt;
  const near = track.nearestOnTrack(car.x, car.y);
  const along = near.along;
  if (!race.started) {
    race.prevAlong = along;
    race.started = true;
    return race;
  }
  const total = track.totalLength;
  // Wrap the step into (-total/2, total/2]: a forward step across the start
  // line is small and positive, a teleport is not a step at all.
  let delta = along - race.prevAlong;
  if (delta > total / 2) delta -= total;
  if (delta < -total / 2) delta += total;
  if (delta > 0 && delta < total / 2) {
    // Checkpoints in order, each crossed once per lap.
    if (race.nextCheckpoint < CHECKPOINT_FRACTIONS.length) {
      const cp = CHECKPOINT_FRACTIONS[race.nextCheckpoint] * total;
      const travelled = (cp - race.prevAlong + total) % total;
      if (travelled <= delta) race.nextCheckpoint += 1;
    }
    // Crossing the start line forward: end of the lap.
    if (race.prevAlong > total * 0.75 && along < total * 0.25) {
      if (race.nextCheckpoint >= CHECKPOINT_FRACTIONS.length) {
        race.lapTimes.push(race.raceTime - race.lapStart);
        race.lapStart = race.raceTime;
        race.lap += 1;
        race.nextCheckpoint = 0;
        if (race.lap > race.totalLaps) race.finished = true;
      }
    }
  }
  race.prevAlong = along;
  return race;
}

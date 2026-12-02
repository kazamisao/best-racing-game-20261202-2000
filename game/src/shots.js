// Staged screenshots: each named scene plays the real rules forward from a
// fresh world for a fixed number of steps, steered by the same autopilot the
// rivals use, so every frame is what a short race really looks like and the
// same seed always gives the same frame.
import { STEP } from './config.js';
import { autopilotInput } from './ai.js';

const HAIRPIN_ALONG = [1650, 2150]; // around hairpin one (P4)
const BRIDGE_ALONG = [4320, 4650]; // the narrow plank bridge (segment 9)

/** Drive the player's car with the autopilot, for one fixed step. */
function autopilotStep(world, stepWorld, dt) {
  const input = autopilotInput(world.player, world.track, 500, 0);
  stepWorld(world, dt, input);
}

/**
 * Set `world` to the named scene (cover, hairpin, bridge or finish) and
 * return the screen to draw over it. The world is reset first; the race
 * runs straight into play (no countdown) so the frame shows racing.
 */
export function stageShot(name, world, stepWorld) {
  world.reset();
  world.screen = 'play';
  world.cameraMode = 'follow';
  world.camera.scale = 1.0;

  if (name === 'cover') {
    for (let i = 0; i < 22 / STEP; i += 1) autopilotStep(world, stepWorld, STEP);
    world.cameraMode = 'overview';
    return { screen: 'play' };
  }

  if (name === 'hairpin') {
    // Attack the hairpin: full throttle and hard steering, no early braking,
    // so the car arrives sliding with tyre marks and dust behind it.
    let found = false;
    for (let i = 0; i < 120 / STEP && !found; i += 1) {
      const near = world.track.nearestOnTrack(world.player.x, world.player.y);
      if (near.along > HAIRPIN_ALONG[0] - 500 && near.along < HAIRPIN_ALONG[0]) {
        const target = world.track.pointAt(near.along + 200, 0);
        const desired = Math.atan2(target.y - world.player.y, target.x - world.player.x);
        let diff = desired - world.player.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const steer = Math.max(-1, Math.min(1, diff * 3));
        stepWorld(world, STEP, { throttle: 1, brake: 0, steer });
      } else {
        autopilotStep(world, stepWorld, STEP);
      }
      const after = world.track.nearestOnTrack(world.player.x, world.player.y);
      if (after.along > HAIRPIN_ALONG[0] && after.along < HAIRPIN_ALONG[1] && world.player.drifting) found = true;
    }
    world.camera.scale = 1.1;
    return { screen: 'play' };
  }

  if (name === 'bridge') {
    let found = false;
    for (let i = 0; i < 120 / STEP && !found; i += 1) {
      autopilotStep(world, stepWorld, STEP);
      const near = world.track.nearestOnTrack(world.player.x, world.player.y);
      if (near.along > BRIDGE_ALONG[0] && near.along < BRIDGE_ALONG[1]) found = true;
    }
    world.camera.scale = 1.0;
    return { screen: 'play' };
  }

  // finish: run the whole race. The frame shows the finish screen with the
  // player's place and times; if the race somehow never ends, fall back to
  // a frame of the player on lap 3 near the line.
  let finished = false;
  for (let i = 0; i < 300 / STEP && !finished; i += 1) {
    autopilotStep(world, stepWorld, STEP);
    if (world.race.finished) finished = true;
  }
  if (finished) return { screen: 'finish' };
  return { screen: 'play' };
}

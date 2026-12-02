// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps, and the renderer paints what is there. The game moves
// between five screens: title, countdown, play, paused and finish.
//
// ?seed=N fixes the dust and speckle pattern. ?shot=cover|hairpin|bridge|
// finish (with &seed=N) stages that scene instead of running the loop,
// paints it twice and sets window.__shotReady for a screenshot.
import { CANVAS_WIDTH, CANVAS_HEIGHT, TOTAL_LAPS, STEP, COUNTDOWN_SECONDS, CARS, TRACK_POINTS, TRACK_WIDTH } from './config.js';
import { buildTrack } from './track.js';
import { createCar, stepCar } from './car.js';
import { createRace, updateRace, totalProgress } from './race.js';
import { createAiDriver, stepAi, aiProgress } from './ai.js';
import { createRandom } from './random.js';
import { createRenderer } from './render.js';
import { drawHud, drawTitle, drawPaused, drawFinish } from './hud.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const BEST_KEY = 'switchback-salvage-best-lap';
const GRID_GAPS = [0, 70, 140, 210];

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const track = buildTrack(TRACK_POINTS, { width: TRACK_WIDTH });
const renderer = createRenderer(canvas, track, seed);
const ctx = canvas.getContext('2d');
const audio = createAudio();

function readBest() {
  try {
    const value = Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '');
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best lap then lasts this visit only.
  }
}

/** A fresh world: the grid, the race clock, particles and the camera. */
function createWorld() {
  const world = {
    track,
    player: null,
    aiDrivers: [],
    race: null,
    particles: [],
    skidMarks: [],
    screen: 'title',
    countdownT: COUNTDOWN_SECONDS,
    goT: 0,
    lastCount: COUNTDOWN_SECONDS + 1,
    camera: { x: 990, y: 735, scale: 0.576, mode: 'overview' },
    cameraMode: 'overview',
    playerBraking: false,
    position: 4,
    bestLap: readBest(),
    message: null,
    messageT: 0,
    result: null,
    jingled: false,
    random: createRandom(seed),
  };
  world.reset = () => resetWorld(world);
  resetWorld(world);
  return world;
}

function gridSpot(index, offset) {
  const along = -GRID_GAPS[index];
  return track.pointAt(along, offset);
}

function resetWorld(world) {
  const playerSpec = CARS[0];
  const start = gridSpot(0, 0);
  world.player = createCar({
    name: playerSpec.name,
    color: playerSpec.color,
    dark: playerSpec.dark,
    x: start.x,
    y: start.y,
    angle: start.angle,
    topSpeed: playerSpec.topSpeed,
  });
  world.aiDrivers = CARS.slice(1).map((spec, i) => {
    const spot = gridSpot(i + 1, spec.offset);
    return createAiDriver(track, {
      name: spec.name,
      color: spec.color,
      dark: spec.dark,
      along: -GRID_GAPS[i + 1],
      offset: spec.offset,
      baseSpeed: spec.topSpeed - 15,
    });
  });
  // Grid slots sit behind the line; point the drivers at the line.
  world.aiDrivers.forEach((driver, i) => {
    const spot = gridSpot(i + 1, CARS[i + 1].offset);
    driver.car.x = spot.x;
    driver.car.y = spot.y;
    driver.car.angle = spot.angle;
  });
  world.race = createRace(track, TOTAL_LAPS);
  world.particles = [];
  world.skidMarks = [];
  world.countdownT = COUNTDOWN_SECONDS;
  world.goT = 0;
  world.lastCount = COUNTDOWN_SECONDS + 1;
  world.position = 4;
  world.message = null;
  world.messageT = 0;
  world.result = null;
  world.jingled = false;
  world.cameraMode = 'overview';
  world.camera = { x: 990, y: 735, scale: 0.576, mode: 'overview' };
}

/** Race positions right now, best first: name, progress, isPlayer. */
function standings(world) {
  const entries = [
    { name: world.player.name, progress: totalProgress(world.race, world.player, track), isPlayer: true },
    ...world.aiDrivers.map((driver) => ({ name: driver.name, progress: aiProgress(driver, track), isPlayer: false })),
  ];
  entries.sort((a, b) => b.progress - a.progress);
  return entries;
}

function spawnDust(world, car, color) {
  if (world.particles.length > 300) return;
  const backX = car.x - Math.cos(car.angle) * 16;
  const backY = car.y - Math.sin(car.angle) * 16;
  const r = world.random;
  world.particles.push({
    x: backX + (r() - 0.5) * 14,
    y: backY + (r() - 0.5) * 14,
    vx: -car.vx * 0.15 + (r() - 0.5) * 40,
    vy: -car.vy * 0.15 + (r() - 0.5) * 40,
    life: 0.7 + r() * 0.5,
    maxLife: 1.2,
    size: 5 + r() * 7,
    color,
  });
}

function leaveSkid(world, car) {
  if (world.skidMarks.length > 500) world.skidMarks.shift();
  const backX = car.x - Math.cos(car.angle) * 14;
  const backY = car.y - Math.sin(car.angle) * 14;
  world.skidMarks.push({ x: backX, y: backY, angle: car.angle, alpha: 0.75 });
}

function updateParticles(world, dt) {
  for (const p of world.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
  for (const mark of world.skidMarks) mark.alpha -= dt * 0.1;
  world.skidMarks = world.skidMarks.filter((mark) => mark.alpha > 0.05);
}

function updateCamera(world, dt) {
  if (world.cameraMode === 'overview') {
    world.camera.x = 990;
    world.camera.y = 735;
    world.camera.scale = 0.576;
    return;
  }
  const lookX = world.player.x + world.player.vx * 0.22;
  const lookY = world.player.y + world.player.vy * 0.22;
  const k = 1 - Math.exp(-6 * dt);
  world.camera.x += (lookX - world.camera.x) * k;
  world.camera.y += (lookY - world.camera.y) * k;
  world.camera.scale = world.camera.scale ?? 1.0;
}

/**
 * Advance the world one fixed step. `playerInput` is the live keyboard
 * input, or null to let the autopilot drive (screenshots).
 */
function stepWorld(world, dt, playerInput) {
  if (world.screen === 'countdown') {
    world.countdownT -= dt;
    const count = Math.ceil(world.countdownT);
    if (count !== world.lastCount && count > 0) {
      audio.countdownTick(false);
      world.lastCount = count;
    }
    if (world.countdownT <= 0) {
      world.screen = 'go';
      world.goT = 0.7;
      audio.countdownTick(true);
    }
    return;
  }
  if (world.screen === 'go') {
    world.goT -= dt;
    if (world.goT <= 0) world.screen = 'play';
  }
  if (world.screen !== 'play') return;

  const input = playerInput ?? { throttle: 1, brake: 0, steer: 0 };
  world.playerBraking = input.brake > 0;
  stepCar(world.player, input, dt, track);
  const playerProgress = totalProgress(world.race, world.player, track);
  for (const driver of world.aiDrivers) {
    const others = [world.player, ...world.aiDrivers.filter((d) => d !== driver).map((d) => d.car)];
    stepAi(driver, dt, track, playerProgress, others);
  }
  const lapBefore = world.race.lap;
  updateRace(world.race, world.player, track, dt);
  if (world.race.lap !== lapBefore && !world.race.finished) {
    world.message = world.race.lap === TOTAL_LAPS ? 'FINAL LAP!' : `LAP ${world.race.lap}`;
    world.messageT = 2;
  }
  if (world.messageT > 0) world.messageT -= dt;
  else world.message = null;

  const order = standings(world);
  world.position = order.findIndex((entry) => entry.isPlayer) + 1;

  // Dust and tyre marks where the cars are working hard.
  for (const car of [world.player, ...world.aiDrivers.map((d) => d.car)]) {
    const near = track.nearestOnTrack(car.x, car.y);
    if (car.drifting && car.speed > 150) {
      spawnDust(world, car, '#cbb89a');
      leaveSkid(world, car);
    } else if (car.offRoad && car.speed > 180) {
      spawnDust(world, car, '#8a7a5a');
    } else if (track.surfaceAt(near.along) === 'gravel' && car.speed > 220) {
      spawnDust(world, car, '#a08c68');
    }
    if (car.scraping) spawnDust(world, car, '#ff9a3c');
  }
  updateParticles(world, dt);
  updateCamera(world, dt);

  if (world.race.finished && world.screen === 'play') {
    world.screen = 'finish';
    const finalOrder = standings(world);
    const playerEntry = finalOrder.find((entry) => entry.isPlayer);
    const playerTime = world.race.raceTime;
    world.result = {
      position: finalOrder.findIndex((entry) => entry.isPlayer) + 1,
      totalTime: playerTime,
      bestLap: world.race.lapTimes.length > 0 ? Math.min(...world.race.lapTimes) : null,
      standings: finalOrder.map((entry) => ({
        name: entry.name,
        time: entry.isPlayer ? playerTime : Math.max(1, playerTime + (playerEntry.progress - entry.progress) / 420),
      })),
    };
    if (world.result.bestLap !== null && (world.bestLap === null || world.result.bestLap < world.bestLap)) {
      world.bestLap = world.result.bestLap;
      saveBest(world.bestLap);
    }
    if (!world.jingled) {
      audio.finishJingle();
      world.jingled = true;
    }
  }
}

function hudState(world) {
  const countdown = world.screen === 'countdown'
    ? Math.ceil(world.countdownT)
    : world.screen === 'go' ? 'GO' : null;
  return {
    lap: world.race.lap,
    raceTime: world.race.raceTime,
    speedKmh: Math.abs(world.player.speed) * 0.36,
    position: world.position,
    totalCars: 4,
    bestLap: world.bestLap,
    boost: world.player.driftCharge / 2.5,
    boostTimer: world.player.boostTimer,
    countdown,
    message: world.message,
    dots: [
      { x: world.player.x, y: world.player.y, color: world.player.color, isPlayer: true },
      ...world.aiDrivers.map((driver) => ({ x: driver.car.x, y: driver.car.y, color: driver.car.color, isPlayer: false })),
    ],
  };
}

function announce(message) {
  status.textContent = message;
}

const world = createWorld();

function paint() {
  renderer.draw(world, world.camera);
  if (world.screen === 'title') drawTitle(ctx);
  else if (world.screen === 'paused') {
    drawHud(ctx, hudState(world), track);
    drawPaused(ctx);
  } else if (world.screen === 'finish' && world.result) {
    drawHud(ctx, hudState(world), track);
    drawFinish(ctx, world.result);
  } else {
    drawHud(ctx, hudState(world), track);
  }
}

function runShot(name) {
  const scene = stageShot(name, world, stepWorld);
  world.screen = scene.screen;
  if (scene.screen === 'finish' && !world.result) {
    // Fallback frame: the race never ended, so show lap 3 near the line.
    world.screen = 'play';
  }
  updateCamera(world, 1);
  let painted = 0;
  function paintShot() {
    paint();
    painted += 1;
    if (painted < 2) requestAnimationFrame(paintShot);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paintShot);
}

function runGame() {
  const input = createInput(canvas);
  let accumulator = 0;
  let last = performance.now();

  function frame(now) {
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    accumulator += elapsed;

    if (input.wasPressed('mute')) audio.toggleMute();
    if (world.screen === 'title' && input.wasPressed('confirm')) {
      audio.ensure();
      world.reset();
      world.screen = 'countdown';
      world.cameraMode = 'follow';
      world.camera.scale = 1.0;
      announce('Race started. 3 laps.');
    } else if (world.screen === 'play' && input.wasPressed('pause')) {
      world.screen = 'paused';
    } else if (world.screen === 'paused' && input.wasPressed('pause')) {
      world.screen = 'play';
    } else if ((world.screen === 'play' || world.screen === 'paused' || world.screen === 'finish') && input.wasPressed('restart')) {
      audio.ensure();
      world.reset();
      world.screen = 'countdown';
      world.cameraMode = 'follow';
      world.camera.scale = 1.0;
      announce('Race restarted.');
    } else if (world.screen === 'finish' && input.wasPressed('confirm')) {
      audio.ensure();
      world.reset();
      world.screen = 'countdown';
      world.cameraMode = 'follow';
      world.camera.scale = 1.0;
    }

    if (world.screen === 'countdown' || world.screen === 'go' || world.screen === 'play') {
      while (accumulator >= STEP) {
        stepWorld(world, STEP, world.screen === 'play' ? input.drive() : null);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }

    if (world.screen === 'play' || world.screen === 'countdown' || world.screen === 'go') {
      audio.update(Math.abs(world.player.speed) / world.player.topSpeed, world.player.drifting, true);
    }
    paint();
    input.endFrame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

window.__world = world;
if (shot) runShot(shot);
else runGame();

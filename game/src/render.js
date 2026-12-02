// Canvas painting: the volcanic ground (pre-rendered once), the road with its
// kerbs, gravel and bridge, skid marks, dust and the four cars. Screen-space
// HUD lives in hud.js, not here.
import { CANVAS_WIDTH, CANVAS_HEIGHT } from './config.js';
import { createRandom } from './random.js';

const GROUND = { x: -160, y: 80, width: 2320, height: 1340 };

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Pre-render the ground once: basalt, lava pools, ash and the quarry floor. Painted in world coordinates, offset by GROUND. */
function paintGround(track, random) {
  const ground = document.createElement('canvas');
  ground.width = GROUND.width;
  ground.height = GROUND.height;
  const g = ground.getContext('2d');
  g.translate(-GROUND.x, -GROUND.y);
  g.fillStyle = '#241a14';
  g.fillRect(GROUND.x, GROUND.y, GROUND.width, GROUND.height);
  // Ash speckles and darker rock patches.
  for (let i = 0; i < 2600; i += 1) {
    const x = GROUND.x + random() * GROUND.width;
    const y = GROUND.y + random() * GROUND.height;
    const r = 1 + random() * 3.5;
    g.fillStyle = random() < 0.5 ? 'rgba(0,0,0,0.25)' : 'rgba(214,196,170,0.10)';
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  // Lava pools: glowing cracks that the bridge crosses and the road skirts.
  const pools = [
    { x: 700, y: 560, r: 130 },
    { x: 1230, y: 380, r: 90 },
    { x: 1530, y: 900, r: 110 },
    { x: 430, y: 700, r: 80 },
  ];
  for (const pool of pools) {
    const glow = g.createRadialGradient(pool.x, pool.y, 10, pool.x, pool.y, pool.r);
    glow.addColorStop(0, '#ffd23e');
    glow.addColorStop(0.45, '#ff7a1a');
    glow.addColorStop(0.8, '#c22e00');
    glow.addColorStop(1, 'rgba(120,20,0,0)');
    g.fillStyle = glow;
    g.beginPath();
    g.arc(pool.x, pool.y, pool.r, 0, Math.PI * 2);
    g.fill();
    // Dark crust plates floating on the lava.
    for (let i = 0; i < 14; i += 1) {
      const a = random() * Math.PI * 2;
      const d = random() * pool.r * 0.7;
      g.fillStyle = 'rgba(30,10,5,0.55)';
      g.beginPath();
      g.ellipse(pool.x + Math.cos(a) * d, pool.y + Math.sin(a) * d, 8 + random() * 18, 5 + random() * 10, a, 0, Math.PI * 2);
      g.fill();
    }
  }
  // The quarry floor: pale gravel around the P4->P5 straight.
  g.fillStyle = '#6b5a44';
  g.beginPath();
  g.ellipse(1180, 610, 340, 150, -0.25, 0, Math.PI * 2);
  g.fill();
  for (let i = 0; i < 700; i += 1) {
    const a = random() * Math.PI * 2;
    const d = Math.sqrt(random());
    const x = 1180 + Math.cos(a) * d * 330;
    const y = 610 + Math.sin(a) * d * 140;
    g.fillStyle = random() < 0.5 ? 'rgba(0,0,0,0.2)' : 'rgba(255,240,210,0.14)';
    g.beginPath();
    g.arc(x, y, 1 + random() * 2.5, 0, Math.PI * 2);
    g.fill();
  }
  return ground;
}

export function createRenderer(canvas, track, seed = 7) {
  const ctx = canvas.getContext('2d');
  const random = createRandom(seed);
  const ground = paintGround(track, random);
  const points = track.points;

  function toScreen(camera, x, y) {
    return { x: (x - camera.x) * camera.scale + CANVAS_WIDTH / 2, y: (y - camera.y) * camera.scale + CANVAS_HEIGHT / 2 };
  }

  function traceCentreline(camera) {
    ctx.beginPath();
    const first = toScreen(camera, points[0].x, points[0].y);
    ctx.moveTo(first.x, first.y);
    for (let i = 1; i < points.length; i += 1) {
      const p = toScreen(camera, points[i].x, points[i].y);
      ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
  }

  function drawRoad(camera) {
    // Lava glow under the bridge first, so the planks sit on top of it.
    const bridgeSeg = track.segments[9];
    const b0 = toScreen(camera, bridgeSeg.ax, bridgeSeg.ay);
    const b1 = toScreen(camera, bridgeSeg.bx, bridgeSeg.by);
    ctx.save();
    ctx.strokeStyle = '#ff5a00';
    ctx.lineWidth = 150 * camera.scale;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.moveTo(b0.x, b0.y);
    ctx.lineTo(b1.x, b1.y);
    ctx.stroke();
    ctx.restore();

    // Asphalt bed.
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    traceCentreline(camera);
    ctx.strokeStyle = '#3a3a40';
    ctx.lineWidth = track.width * camera.scale;
    ctx.stroke();
    // Gravel quarry straight, paler and rougher.
    const gravelSeg = track.segments[4];
    const g0 = toScreen(camera, gravelSeg.ax, gravelSeg.ay);
    const g1 = toScreen(camera, gravelSeg.bx, gravelSeg.by);
    ctx.beginPath();
    ctx.moveTo(g0.x, g0.y);
    ctx.lineTo(g1.x, g1.y);
    ctx.strokeStyle = '#7a6a52';
    ctx.lineWidth = track.width * camera.scale;
    ctx.stroke();
    // Bridge deck: wooden planks over the lava.
    ctx.beginPath();
    ctx.moveTo(b0.x, b0.y);
    ctx.lineTo(b1.x, b1.y);
    ctx.strokeStyle = '#8a6a3e';
    ctx.lineWidth = 92 * camera.scale;
    ctx.stroke();
    ctx.restore();

    // Edge lines, centre dashes and hairpin kerbs.
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    traceCentreline(camera);
    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = 4 * camera.scale;
    ctx.stroke();
    traceCentreline(camera);
    ctx.strokeStyle = '#f7c948';
    ctx.lineWidth = 3 * camera.scale;
    ctx.setLineDash([26 * camera.scale, 30 * camera.scale]);
    ctx.stroke();
    ctx.restore();

    // Red/white kerbs at the two hairpins (segments 3-4 and 5-6).
    ctx.save();
    for (const segIndex of [3, 5]) {
      const seg = track.segments[segIndex];
      for (let t = 0; t < seg.len; t += 36) {
        const p = track.pointAt(seg.start + t, 0);
        const s = toScreen(camera, p.x, p.y);
        ctx.fillStyle = Math.floor(t / 36) % 2 === 0 ? '#d23b2e' : '#f2ede2';
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(p.angle);
        ctx.fillRect(-18 * camera.scale, -track.width / 2 * camera.scale - 4, 36 * camera.scale, 8 * camera.scale);
        ctx.fillRect(-18 * camera.scale, track.width / 2 * camera.scale - 4, 36 * camera.scale, 8 * camera.scale);
        ctx.restore();
      }
    }
    ctx.restore();

    // Start/finish: a checkered band across the road at along 0.
    const start = track.pointAt(0, 0);
    const s = toScreen(camera, start.x, start.y);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(start.angle);
    const half = track.width / 2 * camera.scale;
    const cell = 12 * camera.scale;
    for (let row = -1; row < 1; row += 1) {
      for (let col = 0; col < 4; col += 1) {
        ctx.fillStyle = (row + col) % 2 === 0 ? '#111111' : '#f5f5f5';
        ctx.fillRect(-14 * camera.scale + col * 7 * camera.scale, row * half, 7 * camera.scale, half);
      }
    }
    void cell;
    ctx.restore();
  }

  function drawSkids(camera, skidMarks) {
    ctx.save();
    ctx.strokeStyle = 'rgba(10,10,10,0.5)';
    ctx.lineCap = 'round';
    for (const mark of skidMarks) {
      const p = toScreen(camera, mark.x, mark.y);
      ctx.globalAlpha = mark.alpha;
      ctx.lineWidth = 5 * camera.scale;
      ctx.beginPath();
      ctx.moveTo(p.x - Math.cos(mark.angle) * 12 * camera.scale, p.y - Math.sin(mark.angle) * 12 * camera.scale);
      ctx.lineTo(p.x + Math.cos(mark.angle) * 12 * camera.scale, p.y + Math.sin(mark.angle) * 12 * camera.scale);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawParticles(camera, particles) {
    ctx.save();
    for (const p of particles) {
      const s = toScreen(camera, p.x, p.y);
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife) * 0.55;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, p.size * camera.scale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawCar(camera, car, isPlayer, braking) {
    const s = toScreen(camera, car.x, car.y);
    const scale = camera.scale;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(car.angle);
    if (car.boostTimer > 0) {
      ctx.shadowColor = '#ffb347';
      ctx.shadowBlur = 24;
    }
    // Wheels.
    ctx.fillStyle = '#0c0c0c';
    ctx.fillRect(-13, -13, 9, 5);
    ctx.fillRect(-13, 8, 9, 5);
    ctx.fillRect(5, -13, 9, 5);
    ctx.fillRect(5, 8, 9, 5);
    // Body.
    ctx.fillStyle = car.color;
    roundedRect(ctx, -18, -10, 36, 20, 6);
    ctx.fill();
    ctx.fillStyle = car.dark;
    roundedRect(ctx, -6, -8, 14, 16, 4);
    ctx.fill();
    // Windshield and rear window.
    ctx.fillStyle = '#bfe3ff';
    ctx.fillRect(7, -7, 4, 14);
    ctx.fillStyle = '#20242c';
    ctx.fillRect(-9, -7, 3, 14);
    // Nose stripe.
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(14, -2, 4, 4);
    // Player ring so the eye finds its car in a crowd.
    if (isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      roundedRect(ctx, -21, -13, 42, 26, 8);
      ctx.stroke();
    }
    // Brake lights.
    if (braking) {
      ctx.fillStyle = '#ff2a1a';
      ctx.shadowColor = '#ff2a1a';
      ctx.shadowBlur = 14;
      ctx.fillRect(-19, -9, 3, 5);
      ctx.fillRect(-19, 4, 3, 5);
    }
    ctx.restore();
  }

  /** Paint the world for one frame. `world` holds cars, particles and skids. */
  function draw(world, camera) {
    ctx.fillStyle = '#14100c';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    // Ground, offset by the camera: the canvas origin is world (GROUND.x, GROUND.y).
    const gx = (GROUND.x - camera.x) * camera.scale + CANVAS_WIDTH / 2;
    const gy = (GROUND.y - camera.y) * camera.scale + CANVAS_HEIGHT / 2;
    ctx.drawImage(ground, gx, gy, GROUND.width * camera.scale, GROUND.height * camera.scale);
    drawRoad(camera);
    drawSkids(camera, world.skidMarks);
    drawParticles(camera, world.particles);
    for (const driver of world.aiDrivers) drawCar(camera, driver.car, false, driver.braking);
    drawCar(camera, world.player, true, world.playerBraking);
  }

  return { draw, drawCar };
}

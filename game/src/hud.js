// Screen-space HUD: lap counter, speed readout, race position, boost bar,
// countdown lights, minimap and the title / pause / finish screens. Drawn
// big and high-contrast so it still reads on a small contact sheet.
import { CANVAS_WIDTH, CANVAS_HEIGHT, TOTAL_LAPS } from './config.js';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(12,10,8,0.72)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.lineWidth = Math.max(3, size / 8);
  ctx.strokeStyle = 'rgba(0,0,0,0.85)';
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

/** Draw the in-race HUD over a playing frame. */
export function drawHud(ctx, ui, track) {
  // Top-left: lap. Top-centre: speed. Top-right: position.
  panel(ctx, 16, 14, 190, 76);
  text(ctx, `LAP ${Math.min(ui.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 32, 48, 34, '#ffffff');
  text(ctx, `TIME ${formatTime(ui.raceTime)}`, 32, 76, 18, '#ffd23e');

  panel(ctx, CANVAS_WIDTH / 2 - 130, 14, 260, 76);
  text(ctx, `${Math.round(ui.speedKmh)}`, CANVAS_WIDTH / 2 - 8, 62, 52, '#ffffff', 'right');
  text(ctx, 'km/h', CANVAS_WIDTH / 2 + 4, 62, 22, '#ffd23e');

  panel(ctx, CANVAS_WIDTH - 206, 14, 190, 76);
  text(ctx, `POS ${ui.position}/${ui.totalCars}`, CANVAS_WIDTH - 190, 48, 34, '#ffffff');
  const best = ui.bestLap === null ? '--:--.-' : formatTime(ui.bestLap);
  text(ctx, `BEST ${best}`, CANVAS_WIDTH - 190, 76, 18, '#ffd23e');

  // Boost / drift meter along the bottom centre.
  if (ui.boost > 0.02 || ui.boostTimer > 0) {
    const w = 320;
    const x = CANVAS_WIDTH / 2 - w / 2;
    const y = CANVAS_HEIGHT - 46;
    panel(ctx, x - 10, y - 8, w + 20, 34);
    ctx.fillStyle = ui.boostTimer > 0 ? '#ffb347' : '#37b24d';
    ctx.fillRect(x, y, w * Math.max(ui.boost, ui.boostTimer > 0 ? 1 : 0), 18);
    text(ctx, ui.boostTimer > 0 ? 'BOOST!' : 'DRIFT', x + w / 2, y + 15, 15, '#ffffff', 'center');
  }

  // Countdown lights in the middle of the screen.
  if (ui.countdown !== null) {
    const cx = CANVAS_WIDTH / 2;
    const cy = CANVAS_HEIGHT / 2 - 40;
    for (let i = 0; i < 3; i += 1) {
      const lit = ui.countdown === 'GO' || (3 - ui.countdown > i);
      ctx.fillStyle = lit ? (ui.countdown === 'GO' ? '#37b24d' : '#ff2a1a') : '#3a3a3a';
      ctx.beginPath();
      ctx.arc(cx - 70 + i * 70, cy - 60, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    text(ctx, ui.countdown === 'GO' ? 'GO!' : String(ui.countdown), cx, cy + 40, 72, '#ffffff', 'center');
  }

  if (ui.message) text(ctx, ui.message, CANVAS_WIDTH / 2, 130, 30, '#ffd23e', 'center');

  // Minimap, bottom right: the bolt shape plus one dot per car.
  const mapW = 210;
  const mapH = 150;
  const mapX = CANVAS_WIDTH - mapW - 16;
  const mapY = CANVAS_HEIGHT - mapH - 16;
  panel(ctx, mapX - 8, mapY - 8, mapW + 16, mapH + 16);
  const xs = track.points.map((p) => p.x);
  const ys = track.points.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const scale = Math.min(mapW / (maxX - minX), mapH / (maxY - minY));
  const ox = mapX + (mapW - (maxX - minX) * scale) / 2;
  const oy = mapY + (mapH - (maxY - minY) * scale) / 2;
  const mapPoint = (x, y) => ({ x: ox + (x - minX) * scale, y: oy + (y - minY) * scale });
  ctx.strokeStyle = '#8a8a8a';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  track.points.forEach((p, i) => {
    const q = mapPoint(p.x, p.y);
    if (i === 0) ctx.moveTo(q.x, q.y);
    else ctx.lineTo(q.x, q.y);
  });
  ctx.closePath();
  ctx.stroke();
  for (const dot of ui.dots) {
    const q = mapPoint(dot.x, dot.y);
    ctx.fillStyle = dot.color;
    ctx.beginPath();
    ctx.arc(q.x, q.y, dot.isPlayer ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    if (dot.isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}

export function drawTitle(ctx) {
  ctx.fillStyle = 'rgba(10,8,6,0.55)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  text(ctx, 'SWITCHBACK', CANVAS_WIDTH / 2, 210, 84, '#ffb347', 'center');
  text(ctx, 'SALVAGE', CANVAS_WIDTH / 2, 300, 84, '#ff7a1a', 'center');
  text(ctx, 'Rally in a volcanic caldera — brake early, drift the hairpins, take the boost.', CANVAS_WIDTH / 2, 350, 24, '#ffffff', 'center');
  text(ctx, '3 laps. 4 cars. One lightning-bolt track.', CANVAS_WIDTH / 2, 384, 24, '#ffd23e', 'center');
  text(ctx, '↑ / W accelerate    ↓ / S brake    ← → steer    P pause    R restart', CANVAS_WIDTH / 2, 470, 22, '#ffffff', 'center');
  text(ctx, 'Drift through a hairpin to charge BOOST — straighten out to spend it.', CANVAS_WIDTH / 2, 506, 22, '#ffffff', 'center');
  text(ctx, 'Press ENTER to race', CANVAS_WIDTH / 2, 580, 30, '#37b24d', 'center');
}

export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(10,8,6,0.6)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  text(ctx, 'PAUSED', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2, 64, '#ffffff', 'center');
  text(ctx, 'P to resume — R to restart the race', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 50, 24, '#ffd23e', 'center');
}

export function drawFinish(ctx, result) {
  ctx.fillStyle = 'rgba(10,8,6,0.68)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  text(ctx, result.position === 1 ? 'YOU WIN THE CALDERA!' : `FINISHED ${result.position}${['st', 'nd', 'rd'][result.position - 1] ?? 'th'}`, CANVAS_WIDTH / 2, 200, 56, result.position === 1 ? '#ffd23e' : '#ffffff', 'center');
  text(ctx, `Total time ${formatTime(result.totalTime)}`, CANVAS_WIDTH / 2, 280, 30, '#ffffff', 'center');
  text(ctx, `Best lap ${formatTime(result.bestLap)}`, CANVAS_WIDTH / 2, 326, 30, '#ffffff', 'center');
  const places = result.standings.map((s, i) => `${i + 1}. ${s.name} — ${formatTime(s.time)}`);
  places.forEach((line, i) => {
    text(ctx, line, CANVAS_WIDTH / 2, 390 + i * 38, 26, i === 0 ? '#ffd23e' : '#ffffff', 'center');
  });
  text(ctx, 'Press R to race again', CANVAS_WIDTH / 2, 600, 26, '#37b24d', 'center');
}

// Scripted live drive over CDP: steer from the game's own track state (the
// way a player would), hold the throttle, and prove laps advance and the
// race finishes. Reports state every 5 s + any console error + network URLs.
import { writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import WebSocket from 'ws';

const PORT = Number(process.argv[2] ?? 8901);
const CHROME = `${process.env.HOME}/.cache/ms-playwright/chromium-1148/chrome-linux/chrome`;
const DEBUG_PORT = 9336;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function getTarget() {
  for (let i = 0; i < 50; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === 'page');
      if (page) return page;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error('no CDP target');
}

async function main() {
  const chrome = spawn(CHROME, [
    '--headless=new', '--no-sandbox', '--disable-gpu',
    `--remote-debugging-port=${DEBUG_PORT}`,
    '--window-size=1280,720', '--hide-scrollbars', 'about:blank',
  ], { stdio: 'ignore' });
  try {
    const target = await getTarget();
    const ws = new WebSocket(target.webSocketDebuggerUrl, { maxPayload: 512 * 1024 * 1024 });
    await new Promise((resolve, reject) => { ws.on('open', resolve); ws.on('error', reject); });
    let id = 0;
    const pending = new Map();
    const errors = [];
    const urls = new Set();
    ws.on('message', (data) => {
      const msg = JSON.parse(data.toString());
      if (msg.id !== undefined && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
      if (msg.method === 'Runtime.exceptionThrown') errors.push(`EXCEPTION: ${msg.params.exceptionDetails?.exception?.description ?? ''}`);
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(`CONSOLE ERROR: ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`);
      if (msg.method === 'Network.requestWillBeSent') urls.add(msg.params.request.url);
    });
    const send = (method, params = {}) => new Promise((resolve) => {
      const mid = ++id;
      pending.set(mid, resolve);
      ws.send(JSON.stringify({ id: mid, method, params }));
    });
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Network.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: `http://localhost:${PORT}/index.html` });
    await sleep(1200);
    const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result?.result?.value;
    const key = async (type, code, k) => send('Input.dispatchKeyEvent', { type, code, key: k });
    const state = () => ev(`(() => { const w = window.__world; return w ? { screen: w.screen, lap: w.race.lap, pos: w.position, speed: Math.round(w.player.speed), time: w.race.raceTime.toFixed(1), finished: w.race.finished } : null; })()`);

    await key('keyDown', 'Enter', 'Enter');
    await key('keyUp', 'Enter', 'Enter');
    await sleep(4000); // countdown + GO
    console.log('race start:', JSON.stringify(await state()));
    await key('keyDown', 'ArrowUp', 'ArrowUp');
    let steering = null; // 'left' | 'right' | null
    const setSteer = async (next) => {
      if (next === steering) return;
      if (steering === 'left') await key('keyUp', 'ArrowLeft', 'ArrowLeft');
      if (steering === 'right') await key('keyUp', 'ArrowRight', 'ArrowRight');
      if (next === 'left') await key('keyDown', 'ArrowLeft', 'ArrowLeft');
      if (next === 'right') await key('keyDown', 'ArrowRight', 'ArrowRight');
      steering = next;
    };
    const t0 = Date.now();
    let sawLap2 = false;
    let finished = false;
    let stuckSince = null;
    while (Date.now() - t0 < 100000) {
      // Steer toward a point 150 px ahead on the centreline; brake before
      // hairpins, but only while still moving (brake at a standstill reverses).
      const probe = await ev(`(() => { const w = window.__world; if (w.screen !== 'play') return { d: 0, curve: 0, speed: 0 }; const near = w.track.nearestOnTrack(w.player.x, w.player.y); const t = w.track.pointAt(near.along + 150, 0); const des = Math.atan2(t.y - w.player.y, t.x - w.player.x); let d = des - w.player.angle; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return { d, curve: w.track.curvatureAhead(near.along, 200), speed: w.player.speed }; })()`);
      const diff = probe.d;
      const curve = probe.curve;
      const speed = probe.speed;
      await setSteer(diff > 0.06 ? 'right' : diff < -0.06 ? 'left' : null);
      // Unstick: if barely moving for 2 s, reverse briefly, then go again.
      if (speed < 30) {
        if (stuckSince === null) stuckSince = Date.now();
        if (Date.now() - stuckSince > 2000) {
          await key('keyUp', 'ArrowUp', 'ArrowUp');
          await key('keyDown', 'ArrowDown', 'ArrowDown');
          await sleep(600);
          await key('keyUp', 'ArrowDown', 'ArrowDown');
          await key('keyDown', 'ArrowUp', 'ArrowUp');
          stuckSince = null;
          continue;
        }
      } else {
        stuckSince = null;
      }
      const braking = curve > 1.1 && speed > 220;
      if (braking) await key('keyDown', 'ArrowDown', 'ArrowDown');
      else await key('keyUp', 'ArrowDown', 'ArrowDown');
      await sleep(80);
      if ((Date.now() - t0) % 5000 < 150) {
        const s = await state();
        console.log(`t=${((Date.now() - t0) / 1000).toFixed(0)}s`, JSON.stringify(s));
        if (s && s.lap >= 2) sawLap2 = true;
        if (s && s.finished) { finished = true; break; }
      }
    }
    await key('keyUp', 'ArrowUp', 'ArrowUp');
    await setSteer(null);
    const final = await state();
    console.log('FINAL:', JSON.stringify(final));
    console.log('saw lap 2:', sawLap2, '| finished:', finished);
    const shotRes = await send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
    writeFileSync('/tmp/drive-test-final.jpg', Buffer.from(shotRes.result.data, 'base64'));
    const external = [...urls].filter((u) => !u.startsWith('http://localhost') && !u.startsWith('data:'));
    console.log('external URLs:', external.length ? external.join(' | ') : 'none');
    console.log('errors:', errors.length ? errors.join(' | ') : 'none');
    ws.close();
  } finally {
    chrome.kill('SIGKILL');
  }
}

main().catch((err) => { console.error(err); process.exit(1); });

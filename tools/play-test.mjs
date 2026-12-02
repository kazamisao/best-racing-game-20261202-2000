// Live play-test over CDP: title screen, Enter to start, countdown, drive
// with held keys, pause, restart. Reports state + any console error +
// every network URL requested (must all be localhost or data:).
import { writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import WebSocket from 'ws';

const PORT = Number(process.argv[2] ?? 8901);
const CHROME = `${process.env.HOME}/.cache/ms-playwright/chromium-1148/chrome-linux/chrome`;
const DEBUG_PORT = 9334;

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
    await sleep(1500);
    const state = async () => {
      const res = await send('Runtime.evaluate', {
        expression: `(() => { const w = window.__world; return w ? { screen: w.screen, lap: w.race.lap, pos: w.position, speed: Math.round(w.player.speed), kmh: Math.round(Math.abs(w.player.speed) * 0.36), px: Math.round(w.player.x), py: Math.round(w.player.y), time: w.race.raceTime.toFixed(1) } : null; })()`,
        returnByValue: true,
      });
      return JSON.stringify(res.result?.result?.value);
    };
    const key = async (type, code, keyName) => send('Input.dispatchKeyEvent', { type, code, key: keyName });
    const shot = async (name) => {
      const res = await send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
      writeFileSync(`/tmp/playtest-${name}.jpg`, Buffer.from(res.result.data, 'base64'));
    };

    console.log('title:', await state());
    await shot('title');
    await key('keyDown', 'Enter', 'Enter');
    await key('keyUp', 'Enter', 'Enter');
    await sleep(1200);
    console.log('after Enter (countdown?):', await state());
    await sleep(3000);
    console.log('after countdown:', await state());
    // Hold Up + tap the steering (short pulses, the way a player drives).
    await key('keyDown', 'ArrowUp', 'ArrowUp');
    for (let i = 0; i < 10; i += 1) {
      await key('keyDown', 'ArrowRight', 'ArrowRight');
      await sleep(350);
      await key('keyUp', 'ArrowRight', 'ArrowRight');
      await key('keyDown', 'ArrowLeft', 'ArrowLeft');
      await sleep(350);
      await key('keyUp', 'ArrowLeft', 'ArrowLeft');
    }
    await key('keyUp', 'ArrowUp', 'ArrowUp');
    console.log('after driving 8s:', await state());
    await shot('driving');
    // Brake test.
    await key('keyDown', 'ArrowDown', 'ArrowDown');
    await sleep(1200);
    await key('keyUp', 'ArrowDown', 'ArrowDown');
    console.log('after braking:', await state());
    // Pause, then resume, then restart.
    await key('keyDown', 'KeyP', 'p');
    await key('keyUp', 'KeyP', 'p');
    await sleep(300);
    console.log('paused:', await state());
    await key('keyDown', 'KeyP', 'p');
    await key('keyUp', 'KeyP', 'p');
    await sleep(300);
    console.log('resumed:', await state());
    await key('keyDown', 'KeyR', 'r');
    await key('keyUp', 'KeyR', 'r');
    await sleep(500);
    console.log('after restart:', await state());
    console.log('network URLs:', [...urls].join(' | ') || 'none');
    console.log('errors:', errors.length ? errors.join(' | ') : 'none');
    ws.close();
  } finally {
    chrome.kill('SIGKILL');
  }
}

main().catch((err) => { console.error(err); process.exit(1); });

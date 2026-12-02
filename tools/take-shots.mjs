// Take the staged screenshots over CDP: navigate to each ?shot= URL, wait for
// window.__shotReady, capture a JPEG, and print any console error seen.
// Usage: node tools/take-shots.mjs [port]  (serve.ts must already be running)
import { writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import WebSocket from 'ws';

const PORT = Number(process.argv[2] ?? 8901);
const SHOT_LIST = [
  { name: '1-cover.jpg', query: '?shot=cover&seed=7' },
  { name: '2-hairpin.jpg', query: '?shot=hairpin&seed=7' },
  { name: '3-bridge.jpg', query: '?shot=bridge&seed=7' },
  { name: '4-finish.jpg', query: '?shot=finish&seed=7' },
];

const CHROME = `${process.env.HOME}/.cache/ms-playwright/chromium-1148/chrome-linux/chrome`;
const DEBUG_PORT = 9333;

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
    } catch {
      // Not up yet.
    }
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
    ws.on('message', (data) => {
      const msg = JSON.parse(data.toString());
      if (msg.id !== undefined && pending.has(msg.id)) {
        pending.get(msg.id)(msg);
        pending.delete(msg.id);
      }
      if (msg.method === 'Runtime.exceptionThrown') {
        errors.push(`EXCEPTION: ${msg.params.exceptionDetails?.exception?.description ?? JSON.stringify(msg.params.exceptionDetails)}`);
      }
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        errors.push(`CONSOLE ERROR: ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`);
      }
      if (msg.method === 'Network.loadingFailed') {
        errors.push(`NETWORK FAILED: ${msg.params.errorText}`);
      }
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

    for (const shot of SHOT_LIST) {
      errors.length = 0;
      await send('Page.navigate', { url: `http://localhost:${PORT}/index.html${shot.query}` });
      let ready = false;
      for (let i = 0; i < 100; i += 1) {
        await sleep(200);
        const res = await send('Runtime.evaluate', { expression: 'window.__shotReady === true', returnByValue: true });
        if (res.result?.result?.value === true) { ready = true; break; }
      }
      const state = await send('Runtime.evaluate', {
        expression: `(() => { const w = window.__world; return w ? { screen: w.screen, lap: w.race.lap, pos: w.position, finished: w.race.finished, px: Math.round(w.player.x), py: Math.round(w.player.y), speed: Math.round(w.player.speed), drift: w.player.drifting } : null; })()`,
        returnByValue: true,
      });
      const shotRes = await send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
      const data = Buffer.from(shotRes.result.data, 'base64');
      writeFileSync(new URL(`../screenshots/${shot.name}`, import.meta.url), data);
      console.log(`${shot.name}: ${data.length} bytes, ready=${ready}, state=${JSON.stringify(state.result?.result?.value)}, errors=${errors.length ? errors.join(' | ') : 'none'}`);
    }
    ws.close();
  } finally {
    chrome.kill('SIGKILL');
  }
}

main().catch((err) => { console.error(err); process.exit(1); });

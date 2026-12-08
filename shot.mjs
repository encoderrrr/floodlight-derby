// shot.mjs — headless-Chromium driver for Floodlight Derby.
//   node shot.mjs shots  capture the four frozen ?shot= scenes at 1280x720
//   node shot.mjs play   scripted playtest: kick off, dribble, pass, shoot,
//                        force a goal, run the clock to full time
// Node standard library only; talks CDP to the local Chromium build.

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { extname, join } from 'node:path';

const CHROME = process.env.HOME + '/.cache/ms-playwright/chromium-1252/chrome-linux/chrome';
const PORT = 9357;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function serveGame() {
  const root = new URL('./game/', import.meta.url).pathname;
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
  const server = createServer((req, res) => {
    const path = req.url.split('?')[0];
    const file = join(root, path === '/' ? 'index.html' : path);
    try {
      const body = readFileSync(file);
      res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch { res.writeHead(404); res.end('not found'); }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

async function launch() {
  const chrome = spawn(CHROME, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
    '--disable-dev-shm-usage', '--user-data-dir=/tmp/derby-chrome-profile',
    `--remote-debugging-port=${PORT}`, '--window-size=1280,760',
    '--force-device-scale-factor=1', '--autoplay-policy=no-user-gesture-required', 'about:blank',
  ], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (res.ok) return chrome;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error('chromium did not start');
}

async function connect() {
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const page = list.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.onmessage = (msg) => {
    const data = JSON.parse(msg.data);
    if (data.id && pending.has(data.id)) { pending.get(data.id)(data); pending.delete(data.id); }
    if (data.method === 'Runtime.exceptionThrown') {
      errors.push('exception: ' + JSON.stringify(data.params.exceptionDetails).slice(0, 300));
    }
    if (data.method === 'Runtime.consoleAPICalled' && data.params.type === 'error') {
      errors.push('console: ' + JSON.stringify(data.params.args).slice(0, 300));
    }
    if (data.method === 'Network.loadingFailed') {
      errors.push('network: ' + JSON.stringify(data.params).slice(0, 200));
    }
  };
  const send = (method, params = {}) => new Promise((resolve) => {
    const msgId = ++id;
    pending.set(msgId, resolve);
    ws.send(JSON.stringify({ id: msgId, method, params }));
  });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1280, height: 720, deviceScaleFactor: 1, mobile: false,
  });
  const evaluate = async (expression) => {
    const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (res.result && res.result.exceptionDetails) {
      throw new Error('evaluate failed: ' + JSON.stringify(res.result.exceptionDetails).slice(0, 400));
    }
    return res.result.result.value;
  };
  const goto = async (url) => {
    await send('Page.navigate', { url });
    await sleep(1400);
  };
  const key = async (keyName, code, holdMs = 0) => {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: keyName, code });
    if (holdMs) await sleep(holdMs);
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: keyName, code });
  };
  const holdKey = async (keyName, code, holdMs) => {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: keyName, code });
    await sleep(holdMs);
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: keyName, code });
  };
  const click = async (x, y) => {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  };
  const screenshot = async () => {
    const res = await send('Page.captureScreenshot', { format: 'jpeg', quality: 86 });
    return Buffer.from(res.result.data, 'base64');
  };
  return { send, evaluate, goto, key, holdKey, click, screenshot, errors, close: () => ws.close() };
}

async function takeShots(base) {
  const page = await connect();
  mkdirSync(new URL('./screenshots/', import.meta.url).pathname, { recursive: true });
  const scenes = [
    ['cover', '1-cover.jpg'],
    ['menu', '2-team-select.jpg'],
    ['goal', '3-goal.jpg'],
    ['fulltime', '4-full-time.jpg'],
  ];
  for (const [scene, file] of scenes) {
    await page.goto(`${base}/?shot=${scene}`);
    if (page.errors.length) console.log('page errors so far:', page.errors);
    const state = await page.evaluate('window.__derby.state.phase + "/" + window.__derby.state.screen');
    const bytes = await page.screenshot();
    writeFileSync(new URL(`./screenshots/${file}`, import.meta.url).pathname, bytes);
    console.log(file, bytes.length, 'bytes, state', state);
  }
  console.log('errors:', page.errors.length ? page.errors : 'none');
  page.close();
}

async function playtest(base) {
  const page = await connect();
  const ev = page.evaluate;
  await page.goto(`${base}/`);
  console.log('menu phase:', await ev('window.__derby.state.phase'));
  await page.click(640, 607); // KICK OFF button
  await sleep(400);
  console.log('after kickoff:', await ev('window.__derby.state.phase'),
    'carrier:', await ev('window.__derby.state.ball.owner && window.__derby.state.ball.owner.name'));
  // Dribble right with sprint, then pass with J.
  await page.holdKey('Shift', 'ShiftLeft', 10);
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'd', code: 'KeyD' });
  await sleep(1100);
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'd', code: 'KeyD' });
  await page.key('j', 'KeyJ');
  await sleep(900);
  console.log('after pass, owner:', await ev('window.__derby.state.ball.owner && window.__derby.state.ball.owner.name'),
    'passes:', await ev('window.__derby.state.stats[0].passes'));
  // Charge a shot with L.
  await page.holdKey('l', 'KeyL', 420);
  await sleep(700);
  console.log('after shot, shots:', await ev('window.__derby.state.stats[0].shots'),
    'phase:', await ev('window.__derby.state.phase'));
  // Place the striker clean through and shoot for a goal.
  await ev(`(() => { const s = window.__derby.state;
    s.phase = 'play'; s.banner = null; s.ball.dead = false;
    const st = s.squads[0][7]; st.x = 1010; st.y = 380; st.face = 0;
    s.squads[1][0].x = 1152; s.squads[1][0].y = 478;
    for (const p of s.squads[1].slice(1)) { p.x = 700; p.y = 180 + p.index * 30; }
    s.ball.owner = st; s.ball.x = 1032; s.ball.y = 380; s.controlled = st;
    return 'set'; })()`);
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1206, y: 338 });
  await page.holdKey('l', 'KeyL', 380);
  await sleep(1600);
  console.log('score:', await ev('window.__derby.state.score.join("-")'),
    'phase:', await ev('window.__derby.state.phase'),
    'scorers:', await ev('JSON.stringify(window.__derby.state.scorers)'));
  // Run the clock out: jump to late second half and let full time arrive.
  await ev(`(() => { const s = window.__derby.state;
    s.phase = 'play'; s.banner = null; s.ball.dead = false;
    const st = s.squads[0][7]; st.x = 640; st.y = 380;
    s.ball.owner = st; s.ball.x = 662; s.ball.y = 380; s.controlled = st;
    for (const p of s.squads[1]) { p.x = 300; p.y = 160 + p.index * 40; }
    s.half = 2; s.elapsed = s.length.seconds - 0.8; return 'set'; })()`);
  await sleep(2200);
  console.log('final phase:', await ev('window.__derby.state.phase'));
  // Pause / resume / rematch keys.
  await page.key('r', 'KeyR');
  await sleep(400);
  console.log('after rematch:', await ev('window.__derby.state.phase'),
    await ev('window.__derby.state.score.join("-")'));
  await page.key('p', 'KeyP');
  await sleep(200);
  console.log('paused:', await ev('window.__derby.state.phase'));
  await page.key('p', 'KeyP');
  await sleep(200);
  console.log('resumed:', await ev('window.__derby.state.phase'));
  console.log('errors:', page.errors.length ? page.errors : 'none');
  page.close();
}

const server = await serveGame();
const base = `http://127.0.0.1:${server.address().port}`;
const chrome = await launch();
try {
  if (process.argv[2] === 'play') await playtest(base);
  else await takeShots(base);
} finally {
  chrome.kill();
  server.close();
}

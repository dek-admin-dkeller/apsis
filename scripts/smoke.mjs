// A smoke test of the BUILT site in headless Chrome: does it start, and do its main places open
// without an error? `npm run smoke` (after `npm run build`); the deploy runs it on every push,
// so a broken page is never published.
//
// What fails it (exit 1), and only this, so that it is not flaky:
//   - an uncaught exception or unhandled rejection in the page;
//   - a feature module that fails to load or to start ("A feature module failed …");
//   - the tracker not ready within the time limit (its interface never appears);
//   - one of the places below not opening (the path in the top bar does not say where it is).
// Console errors from outside services (Wikipedia, NOAA, NASA, Launch Library, map tiles) are
// printed but not counted: CI has no say over another site's availability.
//
// It serves dist/ itself (`vite preview` on a spare port) and drives Chrome over the DevTools
// protocol like scripts/shots.mjs. Without a GPU (CI) Chrome draws WebGL in software
// (SwiftShader): slower, hence the generous limits.

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BROWSER, stopBrowser } from './browser.mjs';

const PORT = 4199;
const DEBUG_PORT = 9399;
const APP = `http://localhost:${PORT}`;
const LOAD_LIMIT_MS = 180000;
const CHROME = BROWSER;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

if (!existsSync(new URL('../dist/index.html', import.meta.url))) {
  console.error('smoke: dist/ is missing: run `npm run build` first');
  process.exit(1);
}
if (!CHROME) {
  console.error('smoke: Google Chrome was not found (set CHROME=/path/to/chrome)');
  process.exit(1);
}

const server = spawn(process.execPath, [fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url)), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
const profile = mkdtempSync(join(tmpdir(), 'apsis-smoke-')); // removed at the end: a run's profile is tens of MB
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`,
  '--no-first-run', '--no-sandbox', '--hide-scrollbars', '--mute-audio', '--window-size=1280,800',
  '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
  // SMOKE_SOFTWARE=1 draws in software even where there is a GPU: what CI will do.
  ...(process.env.SMOKE_SOFTWARE ? ['--use-angle=swiftshader'] : []),
  'about:blank',
], { stdio: 'ignore' });

const problems = [];
const noted = [];
let failed = false;
const check = (pass, what, detail = '') => {
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${what}${detail ? `  — ${detail}` : ''}`);
  if (!pass) failed = true;
};

try {
  for (let i = 0; i < 120; i++) { // the preview server
    try {
      if ((await fetch(APP)).ok) break;
    } catch { /* not up yet */ }
    await sleep(250);
  }
  let target = null;
  for (let i = 0; i < 160 && !target; i++) {
    await sleep(250);
    try {
      target = (await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`)).json()).find((t) => t.type === 'page');
    } catch { /* Chrome is still starting */ }
  }
  if (!target) throw new Error('Chrome did not start');
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  const waiting = new Map();
  let nextId = 1;
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    // Launch Library allows 15 requests an hour from one address, and they are the visitors': a
    // script's browser is answered here with an empty list and never asks.
    if (message.method === 'Fetch.requestPaused') {
      socket.send(JSON.stringify({ id: nextId++, method: 'Fetch.fulfillRequest', params: {
        requestId: message.params.requestId, responseCode: 200,
        responseHeaders: [{ name: 'content-type', value: 'application/json' }, { name: 'access-control-allow-origin', value: '*' }],
        body: Buffer.from('{"count":0,"next":null,"previous":null,"results":[]}').toString('base64'),
      } }));
      return;
    }
    if (message.method === 'Runtime.exceptionThrown') {
      const d = message.params.exceptionDetails;
      problems.push(`uncaught: ${(d.exception?.description ?? d.text ?? '').split('\n').slice(0, 3).join(' | ')}`);
    }
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
      const text = message.params.args.map((a) => a.value ?? a.description ?? '').join(' ');
      if (/feature module failed|could not be worked out|Warming up failed/i.test(text)) problems.push(`console: ${text.slice(0, 300)}`);
      else noted.push(text.slice(0, 160));
    }
    const settle = waiting.get(message.id);
    if (!settle) return;
    waiting.delete(message.id);
    if (message.error) settle.reject(new Error(message.error.message));
    else settle.resolve(message.result);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = nextId++;
    waiting.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const run = async (expression) => (await send('Runtime.evaluate', { expression: `(async () => { ${expression} })()`, awaitPromise: true, returnByValue: true })).result?.value;
  await send('Page.enable');
  await send('Fetch.enable', { patterns: [{ urlPattern: '*thespacedevs*' }] });
  await send('Runtime.enable');
  // The page is a computer's, whatever window the browser opened: headless Edge on Windows
  // sometimes ignores --window-size and opens 500 px wide, where the site takes its phone layout
  // (the bell's list then lives in the Live sheet, and the bell step failed).
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 0, mobile: false });

  /** Open the app at a link and wait for the tracker's interface; true if it came. */
  const open = async (hash) => {
    // A new query string makes it a full page load (a change of hash alone would not be). A
    // detour through about:blank did that before, but headless Edge on Windows never answered
    // the second navigation after it, and the test waited for ever.
    await send('Page.navigate', { url: `${APP}/?visit=${Date.now()}${hash}` });
    const start = Date.now();
    while (Date.now() - start < LOAD_LIMIT_MS) {
      await sleep(1000);
      const ready = await run(`return !!document.getElementById('hud') && !document.getElementById('hud').classList.contains('hud-hidden');`).catch(() => false);
      if (ready) {
        await sleep(4000); // the features install and the first frames run
        return true;
      }
    }
    return false;
  };

  // First visit: no tour, no location question in the way.
  await send('Page.navigate', { url: `${APP}/#smoke` });
  await sleep(1500);
  await run(`try { localStorage.setItem('apsis.tour.seen', '1'); localStorage.setItem('apsis.location.consent', 'no'); } catch {} return 1;`);

  const started = Date.now();
  check(await open('#smoke'), 'the tracker starts', `${Math.round((Date.now() - started) / 1000)} s`);
  // Live is the bell in the time capsule (a phone keeps it as a tab); the dome and the monitor are rows of Tools.
  check(await run(`return !!document.getElementById('bell') && !!document.getElementById('bell-dot') && !!document.getElementById('bell-list') && !!document.querySelector('#panel-tools .row[data-open=dome]') && !!document.querySelector('#panel-tools .row[data-open=monitor]');`), 'the bell, and the dome and monitor rows of Tools, are there');
  check(await run(`return document.querySelectorAll('.layer-tile').length > 20;`), 'the Layers panel is filled');
  // (The bell is a feature module, installed a moment after the tracker shows: the press is tried again until it answers.)
  check(await run(`const bell = document.getElementById('bell'); const pop = document.getElementById('bell-pop'); for (let tries = 0; tries < 12 && pop.classList.contains('is-hidden'); tries++) { bell.click(); await new Promise((r) => setTimeout(r, 500)); } const ok = !pop.classList.contains('is-hidden') && pop.contains(document.getElementById('bell-list')); document.getElementById('bell-all').click(); await new Promise((r) => setTimeout(r, 800)); const live = !document.getElementById('panel-live').classList.contains('is-hidden') && pop.classList.contains('is-hidden'); document.querySelector('#panel-live [data-close-panel]').click(); return ok && live;`), 'the bell opens its popup, and "All live lists" the Live menu');
  // Each opens its section in Tools: the dome's page (filled by its feature module: tried again until it is), and the Earth's monitor with its switch.
  check(await run(`const panel = document.getElementById('panel-tools'); const tools = document.querySelector('.rail-btn[data-panel=tools]'); const shown = (element) => !!element && element.getBoundingClientRect().height > 0; const open = async (name) => { if (panel.classList.contains('is-hidden')) tools.click(); panel.querySelector('.side-back').click(); panel.querySelector('.row[data-open=' + name + ']').click(); await new Promise((r) => setTimeout(r, 800)); return panel.querySelector('details[data-section=' + name + ']'); }; let dome = null; for (let tries = 0; tries < 8 && !shown(dome); tries++) dome = await open('dome'); const domeOk = !panel.classList.contains('is-hidden') && dome.open && shown(dome) && dome.contains(document.getElementById('dome-body')); const monitor = await open('monitor'); const monitorOk = monitor.open && shown(document.getElementById('panel-conj')) && shown(document.getElementById('conj-toggle')) && !shown(dome); panel.querySelector('[data-close-panel]').click(); return domeOk && monitorOk;`), 'the dome and the monitor open their sections of Tools');
  check(await run(`const panel = document.getElementById('panel-tools'); const tools = document.querySelector('.rail-btn[data-panel=tools]'); if (panel.classList.contains('is-hidden')) tools.click(); panel.querySelector('.side-back').click(); document.getElementById('live-open').click(); await new Promise((r) => setTimeout(r, 400)); const live = document.getElementById('panel-live'); const ok = !live.classList.contains('is-hidden') && panel.classList.contains('is-hidden'); live.querySelector('[data-close-panel]').click(); return ok;`), 'Tools → Live opens the Live menu');

  for (const [hash, expect] of [['#place=system', 'Solar system'], ['#place=mars', 'Mars'], ['#craft=roadster', 'Solar system']]) {
    const came = await open(hash);
    await sleep(6000); // the move into the place
    const path = came ? await run(`return document.getElementById('path')?.textContent ?? '';`) : '';
    check(came && path.includes(expect), `${hash} opens`, path.replace(/\s+/g, ' ').trim());
  }
  socket.close();
} catch (error) {
  problems.push(`smoke test itself: ${error instanceof Error ? error.message : String(error)}`);
} finally {
  stopBrowser(chrome, profile); // every process of it (see browser.mjs: on Windows kill() is not enough)
  server.kill();
  await sleep(600);
  try {
    rmSync(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 }); // Chrome may still be writing as it exits
  } catch { /* a leftover temporary folder is harmless */ }
}

for (const problem of problems) check(false, problem);
if (noted.length) console.log(`\n(${noted.length} console errors from outside services, not counted; first: ${noted[0]})`);
console.log(failed ? '\nSmoke test FAILED.' : '\nSmoke test passed.');
process.exit(failed ? 1 : 0);

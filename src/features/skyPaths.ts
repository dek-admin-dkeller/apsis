/**
 * Satellite paths in the sky view (`skyPaths`: Layers → Satellite paths, off by default; a quick
 * switch in the sky view's banner on a computer, and a faint button beside the cross in a phone's
 * full-screen sky).
 *
 * The sky as a long-exposure photograph: every satellite above the horizon leaves a streak along
 * its path, from nothing at its tail to the satellite's own colour at its head, and the selected
 * one's whole pass is drawn from horizon to horizon, brighter, with a tick every minute, a chevron
 * saying which way it goes, and the times it rises, is highest and sets. The pass shows from ten
 * minutes before it rises until it sets.
 *
 * Only in the sky view (the tracker's, standing at the ground station: `app.ground()`), and only
 * what the filters show. The streaks are worked out in worker/skyPaths.worker.ts, asked only when
 * what it last said is about to run out or something changed (the clock jumped, its speed or
 * direction, the place, the filters), and drawn by render/skyPaths.ts in one draw call as children
 * of the turning Earth; the maths is data/skyPaths.ts. Between answers the GPU grows each streak
 * along the points it already has, so nothing is worked out per frame here. Leaving the sky view
 * (or switching the layer off) drops the drawing and leaves the worker idle; it is ended a minute
 * later. The planetarium dome draws the streaks in its own picture of the sky view.
 */

import * as THREE from 'three';
import { json2satrec, type OMMJsonObject, type SatRec } from 'satellite.js';
import type { Catalog } from '../data/catalog.ts';
import { eyeAt, passArc, trailPlan, type Eye, type PassArc, type TrailInit, type TrailReply, type TrailRequest } from '../data/skyPaths.ts';
import type { Satellite } from '../data/types.ts';
import { SkyPass, SkyStreaks, type PassLabels } from '../render/skyPaths.ts';
import type { App } from '../ui/app.ts';
import { utcStamp } from '../ui/inspector.ts';
import './skyPaths.css';

/** The worker is ended this long after the paths were last drawn (coming back within it keeps what it knows). */
const IDLE_END_MS = 60000;
/** An answer not back after this is given up (a new question is asked). */
const REPLY_TIMEOUT_MS = 5000;
/** How often the filters are compared with what the worker was last told (seconds of real time). */
const MASK_EVERY_S = 0.5;
/** At most this often is the selected object's pass worked out again (seconds of real time). */
const PASS_EVERY_S = 0.25;
/** The pass is drawn from this long before it rises. */
const PASS_BEFORE_MS = 10 * 60000;

/** The Layers tile's picture: two dashed streaks, each ending in its satellite. */
const ICON = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2.5 11.5 8.6 5.4" stroke-dasharray="1.6 1.8" /><circle cx="10" cy="4" r="1.3" /><path d="M5 17.5l7.6-7.6" stroke-dasharray="1.6 1.8" /><circle cx="14" cy="8.5" r="1.3" /></svg>';
const TITLE = 'Satellite paths: every satellite above the horizon leaves a streak along its path, and the selected one\'s whole pass is drawn';

export function installSkyPaths(app: App): void {
  const streaks = new SkyStreaks(app.earth);
  const pass = new SkyPass(app.earth, document.getElementById('labels') ?? document.body);
  const color = (index: number, out: THREE.Color): void => app.dotColor(index, out);

  // ---- the switches: one in the sky view's banner (a computer), one over a phone's full-screen sky
  const bannerButton = document.createElement('button');
  bannerButton.type = 'button';
  bannerButton.className = 'btn fp-paths is-hidden';
  bannerButton.innerHTML = `${ICON}<span>Paths</span>`;
  bannerButton.title = TITLE;
  const phoneButton = document.createElement('button');
  phoneButton.type = 'button';
  phoneButton.className = 'sky-paths-open is-hidden';
  phoneButton.innerHTML = ICON;
  phoneButton.setAttribute('aria-label', 'Satellite paths');
  for (const button of [bannerButton, phoneButton]) {
    button.addEventListener('click', () => app.setSetting('skyPaths', !app.settings().skyPaths));
  }
  app.addSkyControl(bannerButton);
  document.body.append(phoneButton);
  const syncButtons = (): void => {
    const on = String(app.settings().skyPaths);
    for (const button of [bannerButton, phoneButton]) if (button.getAttribute('aria-pressed') !== on) button.setAttribute('aria-pressed', on);
  };
  syncButtons();
  app.onSkyView((open) => phoneButton.classList.toggle('is-hidden', !open));

  // ---- the worker: made when first needed, told the catalogue, ended a minute after last use
  let worker: Worker | null = null;
  let loaded: Catalog | null = null; // the catalogue the worker holds
  let idleTimer = 0;
  let seq = 0;
  let waiting: { seq: number; sentAt: number } | null = null;
  let asked: { key: string; mask: Uint8Array } | null = null; // what the last question was about
  let coverage: { baseMs: number; endMs: number } | null = null; // the answer being drawn
  let workerMs = 0;
  let maskCheckedAt = -Infinity;
  let active = false;
  let watchdog = 0;

  function load(catalog: Catalog): void {
    const init: TrailInit = { type: 'init', records: catalog.sats.map((sat) => sat.omm) };
    worker!.postMessage(init);
    loaded = catalog;
    forget();
  }

  /** Drop the drawing and anything asked: the next frame asks afresh. */
  function forget(): void {
    streaks.clear();
    coverage = null;
    asked = null;
    waiting = null; // an answer still on its way is ignored (its seq is not awaited)
  }

  function receive(reply: TrailReply): void {
    if (!waiting || reply.seq !== waiting.seq) return;
    waiting = null;
    if (!active) return;
    streaks.set(reply, color);
    streaks.visible = true;
    coverage = { baseMs: reply.baseMs, endMs: reply.endMs };
    workerMs = reply.stats.ms;
  }

  function begin(catalog: Catalog): void {
    active = true;
    window.clearTimeout(idleTimer);
    if (!worker) {
      worker = new Worker(new URL('../worker/skyPaths.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (event: MessageEvent<TrailReply>) => receive(event.data);
      worker.onerror = (event) => console.error('Satellite paths: the worker failed', event.message);
      loaded = null;
    }
    if (loaded !== catalog) load(catalog);
    // The frame hooks run only in the tracker: leaving the Earth would never be seen from there.
    watchdog = window.setInterval(() => {
      if (!app.ground() || !app.settings().skyPaths) end();
    }, 1000);
  }

  function end(): void {
    if (!active) return;
    active = false;
    window.clearInterval(watchdog);
    forget();
    showPass(null);
    idleTimer = window.setTimeout(() => {
      worker?.terminate();
      worker = null;
      loaded = null;
    }, IDLE_END_MS);
  }

  /** Ask for streaks when what is drawn is about to run out, or no longer fits the clock, the place or the filters. */
  function ask(t: number, realSeconds: number, place: { latDeg: number; lonDeg: number }, eyeKey: string): void {
    if (!worker) return;
    const speed = app.speed();
    const dir: 1 | -1 = speed < 0 ? -1 : 1;
    const plan = trailPlan(speed);
    const key = `${plan.spanMs}/${plan.stepMs}/${dir}/${eyeKey}`;
    let maskChanged = false;
    if (realSeconds - maskCheckedAt >= MASK_EVERY_S || !asked) {
      maskCheckedAt = realSeconds;
      maskChanged = !asked || !sameMask(app.shownMask(), asked.mask);
    }
    // Ask again before the answer runs out: the time the worker took, twice over, or 0.4 s of real time.
    const ahead = Math.max(0.4, (2 * workerMs) / 1000) * Math.abs(speed) * 1000;
    const stale = !coverage || !asked || asked.key !== key || maskChanged
      || (dir > 0
        ? t > coverage.endMs - ahead || t < coverage.baseMs - plan.stepMs
        : t < coverage.endMs + ahead || t > coverage.baseMs + plan.stepMs);
    if (!stale) return;
    if (waiting && performance.now() - waiting.sentAt < REPLY_TIMEOUT_MS) return; // one question at a time
    const mask = app.shownMask().slice();
    seq++;
    const request: TrailRequest = { type: 'trails', seq, timeMs: t, dir, plan, latDeg: place.latDeg, lonDeg: place.lonDeg, mask };
    worker.postMessage(request); // copied, not handed over: `mask` is kept to compare with
    waiting = { seq, sentAt: performance.now() };
    asked = { key, mask };
  }

  // ---- the selected object's pass (worked out here: one object, a few milliseconds, once a pass)
  let selected: Satellite | null = null;
  let satrec: SatRec | null = null;
  let arc: PassArc | null = null;
  let arcFrom = 0, arcTo = -Infinity; // the clock times the arc (or there being none) holds for
  let arcEye = '';
  let passAskedAt = -Infinity;
  let shownArc: PassArc | null = null;
  let passDirty = false;
  const passColor = new THREE.Color();

  app.onSelect((sat) => {
    selected = sat;
    satrec = null;
    if (sat) {
      try {
        satrec = json2satrec(sat.omm as unknown as OMMJsonObject);
      } catch { /* elements SGP4 cannot use: no pass */ }
    }
    arc = null;
    arcTo = -Infinity;
    passDirty = true;
  });

  const clockTime = (ms: number): string => utcStamp(ms).slice(-5); // "21:04", on the clock Settings chose
  const words = (a: PassArc): PassLabels => ({
    rise: `Rises ${clockTime(a.riseMs)}`,
    peak: `Highest ${clockTime(a.peakMs)}, ${Math.round(a.peakElDeg)}°`,
    set: `Sets ${clockTime(a.setMs)}`,
  });

  function showPass(next: PassArc | null, eye?: Eye): void {
    if (next === shownArc && !passDirty) return;
    passDirty = false;
    shownArc = next;
    if (next && selected && eye) {
      app.dotColor(selected.index, passColor);
      pass.set(next, passColor, eye, words(next));
    } else pass.set(null, passColor, eye ?? eyeAt(0, 0), null);
  }

  function updatePass(t: number, realSeconds: number, eye: Eye, eyeKey: string): void {
    if (!selected || !satrec || !app.shownMask()[selected.index]) {
      showPass(null, eye);
      return;
    }
    const stale = t < arcFrom || t > arcTo || arcEye !== eyeKey;
    // Not worked out more than four times a second; a search that found nothing, once a second.
    if (stale && realSeconds - passAskedAt >= (arc || arcTo === -Infinity ? PASS_EVERY_S : 1)) {
      passAskedAt = realSeconds;
      arc = passArc(satrec, app.observer(), t);
      arcEye = eyeKey;
      if (arc) {
        arcFrom = Math.min(t, arc.riseMs); // from here to its set, "this pass or the next" is this one
        arcTo = arc.setMs;
      } else {
        arcFrom = t; // none within 12 hours (or it never sets): look again an hour on
        arcTo = t + 3600000;
      }
      passDirty = true;
    }
    const want = arc && t >= arc.riseMs - PASS_BEFORE_MS && t <= arc.setMs ? arc : null;
    showPass(want, eye);
    if (shownArc) pass.update(app.camera, eye);
  }

  // ---- every frame in the tracker
  let eye: Eye = eyeAt(0, 0);
  let eyeKey = '';
  let bannerShown = false;
  app.onFrame((frame) => {
    const ground = app.ground();
    if (bannerShown !== (ground !== null)) {
      bannerShown = ground !== null;
      bannerButton.classList.toggle('is-hidden', !bannerShown); // the banner is the ride-along's too
    }
    const catalog = app.catalog();
    if (!ground || !catalog || !app.settings().skyPaths) {
      end();
      return;
    }
    if (!active) begin(catalog);
    const place = app.observer();
    const key = `${place.latDeg},${place.lonDeg}`;
    if (key !== eyeKey) {
      eyeKey = key;
      eye = eyeAt(place.latDeg, place.lonDeg);
    }
    streaks.update(frame.timeMs, eye);
    ask(frame.timeMs, frame.realSeconds, place, eyeKey);
    updatePass(frame.timeMs, frame.realSeconds, eye, eyeKey);
  });

  app.onCatalog((next) => {
    // Indices change with a new catalogue: everything drawn or asked is about the old one.
    if (worker && active) load(next);
    else loaded = null;
    arc = null;
    arcTo = -Infinity;
    passDirty = true;
  });

  app.onSettings((_settings, changed) => {
    if (changed === null || changed === 'skyPaths') syncButtons();
    if (changed === 'colorMode' && active) streaks.recolor(color);
    if (changed === 'colorMode' || changed === 'clockZone') passDirty = true;
  });
}

function sameMask(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

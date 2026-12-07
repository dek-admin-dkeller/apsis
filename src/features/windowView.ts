/**
 * A launch window in the picture, drawn by itself whenever a window is on screen (features/
 * launchWindows.ts decides which: the planner's while Tools → Launch windows shows it, otherwise
 * the open launch card's on its Mission tab; render/windowView.ts holds the drawings and
 * data/windowView.ts the maths).
 *
 * The climb model is the same for every lift-off minute of a window, so:
 *   - at the Earth (every view of the tracker but the sky view) the minutes fan out in space, each
 *     lift-off's climb and first orbit turned a quarter of a degree a minute about the Earth's
 *     axis, coloured as the strip is; the chosen minute brighter, with its closest approaches;
 *   - in the sky view (standing at the ground station) the whole window is ONE arc across the
 *     sky, drawn in the chosen minute's state, and the window shows as the times along it.
 *
 * While the screening runs, the picture shows how it is worked out, from the worker's own reports
 * (nothing is made up): the screening steps ONE clock through time (hashing/cola.ts), and at each
 * step every lift-off time's rocket that is flying then is looked up in the hash grid. So:
 *   - a faint line runs through those rockets, at the moment the screening has reached;
 *   - a lift-off time is finished when that moment passes three hours after it: its climb is
 *     stroked out from the pad in its result colour (the minutes drawn are those of the strip:
 *     data/windowView.ts `pickMinutes`, at most about 48);
 *   - a closest approach shows once, as a small point, when the moment passes the time it happens;
 *   - in the sky view the arc is drawn as far as the lift-off times are done, a small dot at its end.
 * The picture's clock follows the worker's reports smoothly and takes at least MIN_SWEEP_S for the
 * whole window (a climb to a low parking orbit is screened in a fraction of a second): it is never
 * ahead of what the worker has done. Then it settles on the result. With "reduce motion" asked for,
 * there is no running line, stroke or point: each minute's line appears as it is done.
 * Not a feature of its own in main.ts: it is part of launch windows, made on first use.
 */

import * as THREE from 'three';
import { ascentState, type Ascent } from '../data/ascent.ts';
import type { Launch } from '../data/launches.ts';
import { eyeAt, type Eye } from '../data/skyPaths.ts';
import { climbAt, inertialPath, MAX_LINES, periodS, pickMinutes, skyClimb, type SkyClimb } from '../data/windowView.ts';
import { HORIZON_S } from '../hashing/cola.ts';
import { WindowFan, WindowSky, type SkyWords } from '../render/windowView.ts';
import type { App } from '../ui/app.ts';
import { utcStamp } from '../ui/inspector.ts';
import { screenStartS, type ColaProgress } from '../worker/colaJob.ts';

/** A window as launchWindows.ts hands it over: its screening so far and the chosen minute. */
export interface WindowState {
  /** The window's identity (a new key is a new window). */
  key: string;
  /** The launch the screening flies (its own `netMs` is replaced by each lift-off time). */
  launch: Launch;
  startMs: number;
  stepS: number;
  /** The worker's last report (a new object = something new). */
  progress: ColaProgress;
  done: boolean;
  /** Per lift-off time: 1 closed (so far); 1 closed by a crewed station. */
  blocked: Uint8Array;
  crewed: Uint8Array;
  /** The chosen minute (−1: none yet). */
  chosen: number;
  /** Fly the camera to it when it first appears (the planner's button was pressed). */
  look: boolean;
}

export interface WindowPicture {
  /** Draw this window (null: none). Call again whenever it changes; the same key carries on. */
  set(state: WindowState | null): void;
  /** The element that says what is drawn (under the strip on screen); written as the view changes. */
  note(el: HTMLElement | null): void;
}

// The strip's colours (launchWindows.css): the accent, the closed grey, the crewed red.
const OPEN = new THREE.Color('#5aa2ff');
const CLOSED = new THREE.Color('#8a8d95');
const CREWED = new THREE.Color('#ff4d5e');
const CLOSED_CHOSEN = new THREE.Color('#d9dbe0'); // the chosen minute, closed: a light grey, brighter than the fan's
const PENDING = new THREE.Color('#c9ccd2'); // the sky's arc before its minute is known
/** The whole window takes at least this long to sweep on screen (seconds of real time). */
const MIN_SWEEP_S = 3.5;
/** How quickly the picture's clock closes on the worker's (seconds): the reports come every 150 ms. */
const FOLLOW_S = 0.2;
/** A finished minute's climb is stroked out from the pad in this long (seconds). */
const STROKE_S = 0.4;
/** At most this many closest-approach points start showing in one frame (a crowded shell finds thousands). */
const BLINKS_PER_FRAME = 12;

const easeOut = (x: number): number => 1 - (1 - x) * (1 - x) * (1 - x);

interface Current {
  key: string;
  launch: Launch;
  startMs: number;
  stepS: number;
  n: number;
  ascents: (Ascent | null)[];
  /** The span the screening's clock sweeps (Unix ms): the first rocket passing 150 km to three hours after the last lift-off. */
  sweepFrom: number;
  sweepTo: number;
  fromS: number;
}

export function makeWindowPicture(app: App): WindowPicture {
  let fan: WindowFan | null = null;
  let sky: WindowSky | null = null;
  let cur: Current | null = null;
  let state: WindowState | null = null;
  let animate = true;
  let shownT = 0; // the picture's screening clock (Unix ms)
  let settled = false;
  let seen = new Set<string>(); // closest approaches already known ("candidate:object")
  let pending: { c: number; tcaMs: number }[] = []; // … waiting for the picture's clock to reach them
  const strokes = new Map<number, number>(); // line → when its stroke began (seconds)
  let chosenKey = '';
  let linesFor = '';
  let arc: SkyClimb | null = null;
  let arcFor = '';
  let noteEl: HTMLElement | null = null;
  let noteText = '';
  let wave = new Float32Array(0);
  let watchdog = 0;
  const played = new Set<string>(); // windows already seen to the end: shown again, they need no second sweep

  const liftoff = (c: number): number => cur!.startMs + c * cur!.stepS * 1000;
  const clockTime = (ms: number): string => utcStamp(ms).slice(-5); // "14:10", on the clock Settings chose
  const words = (a: SkyClimb): SkyWords => ({
    appear: `Appears ${clockTime(a.appearMs)}`,
    peak: `Highest ${clockTime(a.peakMs)}, ${Math.round(a.peakElDeg)}°`,
    leave: `Leaves the sky ${clockTime(a.leaveMs)}`,
    engineOff: a.engineOffMs !== null ? `Engine off ${clockTime(a.engineOffMs)}` : null,
  });
  const colorOf = (c: number, chosen: boolean): THREE.Color => (state!.crewed[c] ? CREWED : state!.blocked[c] ? (chosen ? CLOSED_CHOSEN : CLOSED) : OPEN);

  function writeNote(text: string): void {
    noteText = text;
    if (!noteEl) return;
    if (noteEl.textContent !== text) noteEl.textContent = text;
    noteEl.hidden = !text;
  }

  function clear(): void {
    fan?.clear();
    if (fan) fan.visible = false;
    if (sky) {
      sky.set(null, eyeAt(0, 0), null);
      sky.visible = false;
    }
    strokes.clear();
    cur = null;
    state = null;
    arcFor = '';
    chosenKey = '';
    linesFor = '';
    window.clearInterval(watchdog);
    watchdog = 0;
    writeNote('');
  }

  function begin(next: WindowState): void {
    fan ??= new WindowFan(app.eciGroup, app.earth);
    fan.clear();
    strokes.clear();
    const n = next.blocked.length;
    const ascents = Array.from({ length: n }, (_, c) => climbAt(next.launch, next.startMs + c * next.stepS * 1000));
    const fromS = (ascents[0] && screenStartS(ascents[0])) ?? 0;
    cur = {
      key: next.key, launch: next.launch, startMs: next.startMs, stepS: next.stepS, n, ascents, fromS,
      sweepFrom: next.startMs + fromS * 1000, sweepTo: next.startMs + (n - 1) * next.stepS * 1000 + HORIZON_S * 1000,
    };
    animate = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches && !(next.done && played.has(next.key));
    shownT = cur.sweepFrom;
    settled = false;
    linesFor = '';
    seen = new Set();
    pending = [];
    chosenKey = '';
    arcFor = '';
    wave = new Float32Array(n * 3);
    fan.setPad(next.launch.latDeg ?? 0, next.launch.lonDeg ?? 0);
    fan.setWave(wave, 0);
    // The frame hooks run only in the tracker: away from the Earth nothing of this may stay on screen.
    window.clearInterval(watchdog);
    watchdog = window.setInterval(() => {
      if (!app.away()) return;
      if (fan) fan.visible = false;
      if (sky) sky.visible = false;
    }, 1000);
    if (next.look) lookAt(ascents[Math.floor(n / 2)]);
  }

  /** Look down on a climb where its engine stops, as it is in space now. */
  function lookAt(ascent: Ascent | null): void {
    if (!ascent || app.ground()) return;
    const [x, y, z] = ascentState(ascent, ascent.liftoffMs + ascent.burnS * 1000).pos;
    const g = app.earth.rotation.y; // the Earth's turn now (its sidereal angle)
    const X = x * Math.cos(g) + y * Math.sin(g), Y = -x * Math.sin(g) + y * Math.cos(g);
    app.flyToGround(Math.atan2(z, Math.hypot(X, Y)) * THREE.MathUtils.RAD2DEG, Math.atan2(Y, X) * THREE.MathUtils.RAD2DEG, 12000);
  }

  /** The lines that should be on screen: the strip's choice over the minutes finished so far. */
  function wanted(finished: number, chosen: number): number[] {
    if (!state || !cur) return [];
    if (settled) return pickMinutes(state.blocked, chosen);
    // While it runs, a choice that only grows (lines never come and go): every stride-th minute and
    // the edges of the runs among the minutes done (their state is final; the last one done is left
    // out, as whether it ends a run waits on its neighbour). It settles on pickMinutes at the end.
    const b = state.blocked, known = Math.max(0, finished - 1);
    const stride = Math.max(1, Math.ceil(cur.n / (MAX_LINES * 0.6)));
    const out: number[] = [];
    for (let c = 0; c < known && out.length < MAX_LINES; c++) {
      if (c % stride === 0 || c === chosen || c === 0 || b[c] !== b[c - 1] || b[c] !== b[c + 1]) out.push(c);
    }
    return out;
  }

  function path(c: number, endS?: number): Float32Array | null {
    const ascent = cur?.ascents[c];
    return ascent ? inertialPath(ascent, endS ?? ascent.burnS + periodS(ascent)) : null;
  }

  function frame(dt: number, nowS: number): void {
    if (!state || !cur || !fan) return;
    const s = state;
    // ---- the picture's screening clock, following the worker's
    const target = s.done ? cur.sweepTo : cur.sweepFrom + s.progress.fraction * (cur.sweepTo - cur.sweepFrom);
    if (!animate) shownT = target;
    else if (shownT < target) {
      const most = ((cur.sweepTo - cur.sweepFrom) / MIN_SWEEP_S) * dt;
      shownT += Math.min(most, Math.max((target - shownT) * (1 - Math.exp(-dt / FOLLOW_S)), Math.min(target - shownT, most * 0.05)));
    }
    const wasSettled = settled;
    settled = s.done && shownT >= cur.sweepTo - 1;
    if (settled) played.add(cur.key);
    // Finished on screen: lift-off times whose three hours the clock has passed (and the worker has too).
    let finished = 0;
    while (finished < cur.n && liftoff(finished) + HORIZON_S * 1000 <= shownT) finished++;
    finished = settled ? cur.n : Math.min(finished, s.progress.complete);
    const chosen = s.chosen >= 0 && s.chosen < cur.n ? s.chosen : -1;

    // ---- the lines of the window (worked out again only when something changed)
    if (`${finished},${settled},${chosen}` !== linesFor) {
      linesFor = `${finished},${settled},${chosen}`;
      const want = new Set(wanted(finished, chosen));
      want.delete(chosen); // drawn on its own, brighter
      for (const c of fan.lineIds()) if (!want.has(c)) {
        fan.removeLine(c);
        strokes.delete(c);
      }
      for (const c of want) {
        if (fan.hasLine(c)) continue;
        const positions = path(c);
        if (!positions) continue;
        fan.addLine(c, positions, colorOf(c, false), animate ? 0 : 1);
        if (animate) strokes.set(c, nowS);
      }
    }
    for (const [c, began] of strokes) {
      const x = Math.min(1, (nowS - began) / STROKE_S);
      fan.stroke(c, easeOut(x));
      if (x >= 1) strokes.delete(c);
    }

    // ---- the chosen minute: brighter, once it is done, with its closest approaches
    const showChosen = chosen >= 0 && chosen < finished;
    const key = showChosen ? `${chosen}` : '';
    if (key !== chosenKey) {
      chosenKey = key;
      if (showChosen) {
        const ascent = cur.ascents[chosen]!;
        const hits = s.progress.conflicts.filter((hit) => hit.candidate === chosen);
        // Long enough to reach its last closest approach (they come up to three hours after lift-off).
        const lastS = Math.max(0, ...hits.map((hit) => (hit.tcaMs - ascent.liftoffMs) / 1000));
        fan.setChosen(path(chosen, Math.min(HORIZON_S, Math.max(ascent.burnS + periodS(ascent), lastS + 60))), colorOf(chosen, true));
        fan.setHits(Float32Array.from(hits.flatMap((hit) => ascentState(ascent, hit.tcaMs).pos)));
      } else {
        fan.setChosen(null, OPEN);
        fan.setHits(new Float32Array(0));
      }
      arcFor = ''; // the sky's colour and times follow the chosen minute
    }

    // ---- while it runs: the rockets being checked now, and closest approaches as they are reached
    if (animate && !settled) {
      let count = 0;
      for (let c = 0; c < cur.n; c++) {
        const t = shownT - liftoff(c);
        const ascent = cur.ascents[c];
        if (!ascent || t < cur.fromS * 1000 || t > HORIZON_S * 1000) continue;
        wave.set(ascentState(ascent, shownT).pos, count * 3);
        count++;
      }
      fan.setWave(wave, count);
      let shown = 0;
      pending = pending.filter((hit) => {
        if (hit.tcaMs > shownT) return true;
        const ascent = cur!.ascents[hit.c];
        if (ascent && shown++ < BLINKS_PER_FRAME) fan!.blink(...ascentState(ascent, hit.tcaMs).pos, nowS);
        return false;
      });
      fan.setNow(nowS);
    } else if (wasSettled !== settled || !animate) {
      fan.setWave(wave, 0);
      pending = [];
    }

    // ---- which view
    const ground = app.ground() !== null;
    const home = document.body.classList.contains('home-open'); // the home page is in front: its globe is the tracker's, and must not carry the window
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    fan.visible = !ground && !home;
    fan.pixelRatio(ratio);
    if (!ground) {
      if (sky) sky.visible = false;
      const hits = showChosen && s.blocked[chosen] ? ' The white points are where the chosen minute comes closest to what closes it.' : '';
      writeNote(settled
        ? `In the picture: the climb for each lift-off minute, open and closed. Each minute later flies the same path turned a quarter of a degree with the Earth.${hits}`
        : 'In the picture: a faint line through the rockets of every lift-off time at the moment being checked, and each minute\'s climb as it is done.');
      return;
    }
    sky ??= new WindowSky(app.earth, document.getElementById('labels') ?? document.body);
    sky.pixelRatio(ratio);
    const place = app.observer();
    const eye: Eye = eyeAt(place.latDeg, place.lonDeg);
    const skyKey = `${place.latDeg},${place.lonDeg},${chosen},${app.settings().clockZone}`;
    if (skyKey !== arcFor) {
      arcFor = skyKey;
      // Every minute crosses this sky the same way: the arc is the chosen one's (or, before there is one, the first's).
      const ascent = cur.ascents[chosen >= 0 ? chosen : 0];
      arc = ascent ? skyClimb(ascent, eye) : null;
      sky.set(arc, eye, arc ? words(arc) : null);
    }
    sky.setColor(settled && chosen >= 0 ? colorOf(chosen, false) : PENDING);
    sky.progress(settled || !animate ? null : (shownT - cur.sweepFrom) / (cur.sweepTo - cur.sweepFrom));
    sky.visible = !home;
    sky.update(app.camera, eye);
    writeNote(!arc ? `Not above the horizon from ${place.name}.`
      : settled ? 'In the sky: every minute of the window crosses this sky the same way; only the time changes.'
      : 'In the sky: the climb\'s arc, drawn as the lift-off times are done.');
  }

  app.onFrame((info) => frame(info.dt, info.realSeconds));
  app.onSettings((_settings, changed) => {
    if (changed === 'clockZone') arcFor = '';
  });

  return {
    set(next) {
      if (!next) return clear();
      if (!cur || cur.key !== next.key) begin(next);
      else if (next.look) lookAt(cur.ascents[Math.floor(cur.n / 2)] ?? null); // the same window asked for again
      if (next.progress !== state?.progress) {
        // Closest approaches new in this report: each shows once when the picture's clock reaches it.
        for (const hit of next.progress.conflicts) {
          const id = `${hit.candidate}:${hit.object}`;
          if (seen.has(id)) continue;
          seen.add(id);
          if (animate) pending.push({ c: hit.candidate, tcaMs: hit.tcaMs });
        }
      }
      state = next;
    },
    note(el) {
      if (noteEl && noteEl !== el) noteEl.hidden = true; // the other window's words leave with its picture
      noteEl = el;
      if (el) {
        el.textContent = noteText;
        el.hidden = !noteText;
      }
    },
  };
}

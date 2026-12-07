/**
 * Launch windows that keep clear of what is in orbit (1.0.4): launch collision avoidance.
 *
 * Before a launch, the path to orbit is screened against the catalogue for every possible
 * lift-off moment of the window; moments whose path would pass too close to a tracked object
 * are "closures" when it may not lift off. This module shows that, two ways:
 *   - every upcoming launch of the list (features/launches.ts: a thin strip under its row) and
 *     its card (features/launchCard.ts: the Mission tab) shows its window as a strip of open and
 *     closed lift-off times, with what each closure would have come close to;
 *   - Tools → Launch windows (#windows-body) plans one: a pad, an orbit, a day and a window
 *     length; the same strip and list; "Watch this launch" flies the modelled climb
 *     (features/ascent.ts) at a chosen open minute.
 * Both also say how much of the window the sky of ten years ago would have closed ("then and
 * now"): the same screening, counting only objects already up then. And the window on screen (the
 * planner's while Tools → Launch windows shows it, otherwise the open card's on its Mission tab) is
 * drawn in the picture by itself, while it is screened and after (features/windowView.ts): a fan of
 * climbs at the Earth, one arc across the sky in the sky view. A click on its strip chooses the
 * minute drawn brightest (closed ones too: their closest approaches are shown).
 *
 * The screening runs in worker/cola.worker.ts (hashing/cola.ts: the spatial hash, as the
 * monitor uses it) one window at a time, the planner's and the open card's before the list's.
 * Nothing new is asked of any outside service: the launches are the list's saved copy.
 *
 * Honest about what it is: the climb is Apsis's model (data/ascent.ts), not the provider's
 * trajectory; the catalogue is public elements with no uncertainty, and not every tracked
 * object; real screening uses the operator's own trajectory and each object's covariance.
 * The distances are the FAA's (data/cola.ts cites the rule).
 */

import './launchWindows.css';
import { planAscent } from '../data/ascent.ts';
import { atStation, closuresOf, colaKind, COLA_RULE, COLA_RULE_URL, ORBITS, PADS, padOfLaunch, planOrbit, plannedLaunch, sinceYear, windowOf, candidateStepS, type OrbitChoice, type Pad, type PlannedOrbit } from '../data/cola.ts';
import { loadLaunches, type Launch } from '../data/launches.ts';
import { COLA_KM, DEBRIS, INHABITABLE, SATELLITE, SCREEN_FROM_KM } from '../hashing/cola.ts';
import type { App } from '../ui/app.ts';
import { $, fmt, fmtCompact, fmtInt, fmtKm, fmtRange, getClockZone, lengthUnit, lengthValue, sectionNote } from '../ui/dom.ts';
import { clockShiftMs, duration, utcStamp, zoneLabel } from '../ui/inspector.ts';
import type { ColaFromWorker, ColaToWorker } from '../worker/cola.worker.ts';
import type { ColaJob, ColaProgress } from '../worker/colaJob.ts';
import { watchLaunch } from './ascent.ts';
import { setLaunchCardExtra } from './launchCard.ts';
import { setLaunchRowExtra } from './launches.ts';
import { makeWindowPicture } from './windowView.ts';

const DAY_MS = 86400000;
/** Further ahead than this the tracking data say little about where things will be. */
const FURTHEST_MS = 14 * DAY_MS;
/** Older tracking data than this at the window: the strip says it is a rough guide. */
const STALE_MS = 2 * DAY_MS;
/** "Then and now": the catalogue's year minus this. */
const THEN_YEARS = 10;
/** Closures listed before "Show all". */
const FIRST_RUNS = 6;

interface Spec {
  key: string;
  launch: Launch;
  startMs: number;
  endMs: number;
  stepS: number;
  /** The listed T-0 (a launch of the list), marked on the strip. */
  t0Ms: number | null;
  /** What was assumed about the window, in words ('' = it is the published one). */
  assumed: string;
  /** The crewed station the launch is going to, left out (450.169(c)); '' if none. */
  rendezvous: string;
}

interface Entry {
  spec: Spec;
  jobId: number;
  state: 'queued' | 'running' | 'done' | 'failed';
  progress: ColaProgress | null;
  failed: string;
  views: Set<View>;
}

interface View {
  root: HTMLElement;
  draw(entry: Entry): void;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};

/** "14:07" or "14:07:30" on the chosen clock. */
const hm = (ms: number, seconds = false): string => utcStamp(ms, seconds).split(' ')[2];
const pct = (part: number, whole: number): string => {
  if (whole <= 0) return '0%';
  const p = (100 * part) / whole;
  return p > 0 && p < 1 ? 'under 1%' : `${Math.round(p)}%`;
};
const plural = (n: number, one: string, many = `${one}s`): string => `${fmtInt(n)} ${n === 1 ? one : many}`;

/** The station a launch is going to, from the climb's own reason for its tilt (data/ascent.ts). */
function stationOf(launch: Launch): { name: string; inclination: number } | null {
  const basis = planAscent({ ...launch, precision: 'exact' })?.basis ?? '';
  if (/Space Station/.test(basis)) return { name: 'the Space Station', inclination: 51.64 };
  if (/Tiangong/.test(basis)) return { name: 'Tiangong', inclination: 41.47 };
  return null;
}

export function installLaunchWindows(app: App): void {
  // ---- the worker and its queue ----------------------------------------------------------
  let worker: Worker | null = null;
  let workerKey = '';
  let norads = new Int32Array(0); // catalogue index → NORAD id, for the catalogue the worker holds
  let kinds: Uint8Array = new Uint8Array(0);
  let since = new Int16Array(0);
  let thenYear = 0;
  let nextJob = 1;
  const entries = new Map<string, Entry>();
  const queue: Entry[] = [];
  let current: Entry | null = null;

  const catalogKey = (): string => {
    const catalog = app.catalog();
    return catalog ? `${catalog.fetchedAt}|${catalog.sats.length}|${app.facts().size}` : '';
  };

  /** The worker, holding the catalogue in use (sent again when it has changed). */
  function ensureWorker(): boolean {
    const catalog = app.catalog();
    if (!catalog) return false;
    const key = catalogKey();
    if (!worker) {
      worker = new Worker(new URL('../worker/cola.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (event: MessageEvent<ColaFromWorker>) => onReply(event.data);
      worker.onerror = () => {
        if (current) fail(current, 'The screening stopped with an error.');
      };
    }
    if (key !== workerKey) {
      const facts = app.facts();
      kinds = new Uint8Array(catalog.sats.length);
      since = new Int16Array(catalog.sats.length);
      norads = new Int32Array(catalog.sats.length);
      catalog.sats.forEach((sat, i) => {
        const fact = facts.get(sat.noradId);
        kinds[i] = colaKind(sat, fact);
        since[i] = sinceYear(sat, fact);
        norads[i] = sat.noradId;
      });
      thenYear = new Date(catalog.fetchedAt).getUTCFullYear() - THEN_YEARS;
      const message: ColaToWorker = { type: 'init', key, records: catalog.sats.map((sat) => sat.omm), kinds: kinds.slice() };
      worker.postMessage(message);
      workerKey = key;
    }
    return true;
  }

  function notify(entry: Entry): void {
    for (const view of [...entry.views]) {
      if (!view.root.isConnected && entry.views.size > 0 && view.root.dataset.kept !== 'true') entry.views.delete(view);
      else view.draw(entry);
    }
  }

  function fail(entry: Entry, message: string): void {
    entry.state = 'failed';
    entry.failed = message;
    if (current === entry) current = null;
    notify(entry);
    pump();
  }

  function pump(): void {
    if (current || queue.length === 0) return;
    if (!ensureWorker()) return;
    const entry = queue.shift()!;
    current = entry;
    entry.state = 'running';
    entry.jobId = nextJob++;
    const catalog = app.catalog()!;
    // The station a crew or cargo launch is going to is a planned rendezvous, not a conflict (450.169(c)).
    const exclude: number[] = [];
    const station = entry.spec.rendezvous ? (entry.spec.launch.plan ? { inclination: entry.spec.launch.plan.inclinationDeg } : stationOf(entry.spec.launch)) : null;
    if (station) catalog.sats.forEach((sat, i) => {
      if (atStation(sat) && Math.abs(sat.inclinationDeg - station.inclination) < 0.6) exclude.push(i);
    });
    const { info: _info, ...launch } = entry.spec.launch; // (the card's words are not needed there)
    const job: ColaJob = { id: entry.jobId, launch: launch as Launch, startMs: entry.spec.startMs, endMs: entry.spec.endMs, stepS: entry.spec.stepS, exclude };
    const message: ColaToWorker = { type: 'run', key: workerKey, job };
    worker!.postMessage(message);
    notify(entry);
  }

  function onReply(reply: ColaFromWorker): void {
    const entry = current;
    if (!entry || reply.id !== entry.jobId) return; // a cancelled job's last words
    if (reply.type === 'failed') return fail(entry, reply.message);
    entry.progress = reply;
    if (reply.done) {
      entry.state = 'done';
      current = null;
      pump();
    }
    notify(entry);
  }

  /** The entry for a window: kept, or queued now (`first`: before the list's). */
  function request(spec: Spec, first: boolean): Entry {
    let entry = entries.get(spec.key);
    if (entry && entry.state !== 'failed') {
      if (first && entry.state === 'queued') {
        queue.splice(queue.indexOf(entry), 1);
        queue.unshift(entry);
      }
      return entry;
    }
    entry ??= { spec, jobId: 0, state: 'queued', progress: null, failed: '', views: new Set() };
    entry.state = 'queued';
    entry.failed = '';
    entries.set(spec.key, entry);
    if (first) {
      queue.unshift(entry);
      // A list row's window in progress steps aside for the one the visitor is looking at.
      if (current && !current.spec.key.startsWith('planner:') && current !== entry) {
        const paused = current;
        worker?.postMessage({ type: 'cancel', id: paused.jobId } satisfies ColaToWorker);
        paused.state = 'queued';
        paused.progress = null;
        current = null;
        queue.splice(1, 0, paused);
        notify(paused);
      }
    } else queue.push(entry);
    pump();
    return entry;
  }

  function cancel(entry: Entry): void {
    const at = queue.indexOf(entry);
    if (at >= 0) queue.splice(at, 1);
    if (current === entry) {
      worker?.postMessage({ type: 'cancel', id: entry.jobId } satisfies ColaToWorker);
      current = null;
    }
    entries.delete(entry.spec.key);
    pump();
  }

  // A new catalogue (a download, a designed satellite) or the catalogue facts: every window again.
  const restart = (): void => {
    if (!worker || catalogKey() === workerKey) return pump(); // (a window asked for before the catalogue was in waits for it)
    const views = [...entries.values()].flatMap((entry) => [...entry.views].map((view) => ({ view, spec: entry.spec, first: entry.spec.key.startsWith('planner:') })));
    if (current) worker.postMessage({ type: 'cancel', id: current.jobId } satisfies ColaToWorker);
    current = null;
    queue.length = 0;
    entries.clear();
    for (const { view, spec, first } of views) {
      if (!view.root.isConnected) continue;
      const entry = request(spec, first);
      entry.views.add(view);
      view.draw(entry);
    }
  };
  app.onCatalog(() => restart());
  app.onFacts(() => restart());

  // ---- what a finished (or growing) screening says ----------------------------------------
  interface Reading {
    candidates: number;
    complete: number;
    blocked: Uint8Array; // 1 closed (any conflict found so far)
    crewed: Uint8Array; // 1 closed by a crewed station
    blockedThen: Uint8Array;
    byCandidate: Map<number, { object: number; missKm: number; tcaMs: number; kind: number }[]>;
  }
  function read(entry: Entry): Reading {
    const progress = entry.progress;
    const candidates = progress?.candidates ?? Math.floor((entry.spec.endMs - entry.spec.startMs) / (entry.spec.stepS * 1000)) + 1;
    const blocked = new Uint8Array(candidates), crewed = new Uint8Array(candidates), blockedThen = new Uint8Array(candidates);
    const byCandidate = new Map<number, { object: number; missKm: number; tcaMs: number; kind: number }[]>();
    for (const conflict of progress?.conflicts ?? []) {
      blocked[conflict.candidate] = 1;
      if (conflict.kind === INHABITABLE) crewed[conflict.candidate] = 1;
      if (since[conflict.object] <= thenYear) blockedThen[conflict.candidate] = 1;
      const list = byCandidate.get(conflict.candidate) ?? [];
      list.push(conflict);
      byCandidate.set(conflict.candidate, list);
    }
    return { candidates, complete: entry.state === 'done' ? candidates : progress?.complete ?? 0, blocked, crewed, blockedThen, byCandidate };
  }

  const liftoffOf = (spec: Spec, c: number): number => spec.startMs + c * spec.stepS * 1000;
  const sum = (a: Uint8Array): number => a.reduce((s, x) => s + x, 0);
  const objectName = (index: number): string => app.catalog()?.sats[index]?.name ?? `object ${index}`;
  /** A distance as the model can stand behind it: metres under a kilometre, one decimal under ten, whole above. */
  const dist = (km: number): string => (km < 1 ? fmtRange(km) : fmtKm(km, km < 10 ? 1 : 0));

  /** The bar itself: open, closed, crewed-station closures, the part not yet screened, T-0 and the chosen minute. */
  function drawBar(bar: HTMLElement, entry: Entry, reading: Reading, pick: number): void {
    const n = Math.max(1, reading.candidates);
    const at = (c: number): string => `${((c / n) * 100).toFixed(3)}%`;
    const parts: HTMLElement[] = [];
    if (reading.complete < n && entry.state !== 'failed') {
      const pending = el('i', 'cw-pending');
      pending.style.left = at(reading.complete);
      parts.push(pending);
    }
    for (const run of closuresOf(reading.blocked, reading.crewed)) {
      // Each crewed-station candidate red, the rest of the run the closed tone.
      const box = el('i', 'cw-run');
      box.style.left = at(run.from);
      box.style.width = at(run.to - run.from + 1);
      parts.push(box);
      if (run.crewed) {
        for (let c = run.from; c <= run.to; c++) {
          if (!reading.crewed[c]) continue;
          const red = el('i', 'cw-run is-crewed');
          red.style.left = at(c);
          red.style.width = at(1);
          parts.push(red);
        }
      }
    }
    const t0 = entry.spec.t0Ms;
    if (t0 !== null && t0 >= entry.spec.startMs && t0 <= entry.spec.endMs) {
      const mark = el('i', 'cw-mark');
      mark.style.left = at((t0 - entry.spec.startMs) / (entry.spec.stepS * 1000) + 0.5);
      parts.push(mark);
    }
    if (pick >= 0) {
      const mark = el('i', 'cw-mark is-pick');
      mark.style.left = at(pick + 0.5);
      parts.push(mark);
    }
    bar.replaceChildren(...parts);
  }

  /** Words for the bar under the pointer: the lift-off time and what closes it. */
  function hoverText(entry: Entry, reading: Reading, c: number): string {
    const when = hm(liftoffOf(entry.spec, c), entry.spec.stepS < 60);
    if (c >= reading.complete && !reading.blocked[c]) return `${when}: not screened yet`;
    const hits = reading.byCandidate.get(c);
    if (!hits) return `${when}: open`;
    const worst = [...hits].sort((p, q) => p.missKm - q.missKm)[0];
    return `${when}: closed, ${objectName(worst.object)} at ${dist(worst.missKm)}${hits.length > 1 ? ` and ${plural(hits.length - 1, 'other')}` : ''}`;
  }

  /** The words under the bar: what was screened, the share closed, then and now, the closures, the small print. */
  function drawFull(box: HTMLElement, entry: Entry, reading: Reading, showAll: boolean, onShowAll: () => void): void {
    const { spec } = entry;
    const progress = entry.progress;
    const parts: HTMLElement[] = [];
    const closed = sum(reading.blocked);
    const minutes = (count: number): string => duration(count * spec.stepS * 1000);
    const summary = el('p', 'cw-sum');
    if (entry.state === 'failed') summary.textContent = entry.failed || 'The screening could not be done.';
    else if (progress?.note) summary.textContent = progress.note;
    else if (entry.state === 'queued') summary.textContent = 'Waiting for the screening of another window.';
    else if (entry.state === 'running') {
      const done = `${Math.round((progress?.fraction ?? 0) * 100)}%${closed ? `, ${plural(closed, 'lift-off time')} closed so far` : ''}`;
      summary.textContent = progress && progress.inReach > 0
        ? `Checking ${plural(reading.candidates, 'lift-off time')} against ${plural(progress.inReach, 'object')} in reach… ${done}`
        : `Screening… ${done}`;
    }
    else if (closed === 0) summary.textContent = `Open throughout: no path passes within the distances.`;
    else {
      const runs = closuresOf(reading.blocked, reading.crewed).length;
      summary.textContent = `${plural(runs, 'closure')}: ${minutes(closed)} of ${minutes(reading.candidates)} closed (${pct(closed, reading.candidates)}).`;
    }
    parts.push(summary);
    // A crowded shell closes most of a window with fixed distances held for three hours; say why,
    // once, so that a mostly grey strip reads as the cautious form of the rule and not as danger.
    if (entry.state === 'done' && reading.candidates > 0 && closed / reading.candidates >= 0.5) {
      parts.push(el('p', 'cw-note', 'Fixed distances are the cautious form of the rule. It also allows a test of collision probability, which needs the uncertainty public elements lack and closes far less of a crowded shell.'));
    }
    if (spec.assumed) parts.push(el('p', 'cw-note', spec.assumed));
    if (spec.rendezvous) parts.push(el('p', 'cw-note', `${spec.rendezvous.charAt(0).toUpperCase()}${spec.rendezvous.slice(1)}, where it is going, is not counted: the rule does not count a planned meeting.`));
    const age = spec.startMs - Date.parse(app.catalog()?.fetchedAt ?? '');
    if (age > STALE_MS) parts.push(el('p', 'cw-note', `The tracking data will be ${fmt(age / DAY_MS, 0)} days old by then, so this is a rough guide; real screening is done again hours before lift-off.`));

    if (entry.state === 'done' && reading.candidates > 0 && !progress?.note) {
      // Then and now: the same window against only what was already up ten years earlier.
      const then = el('p', 'cw-then');
      then.append(`With the sky of ${thenYear}: `, el('b', '', pct(sum(reading.blockedThen), reading.candidates)), ' closed. Today: ', el('b', '', pct(closed, reading.candidates)), '.');
      then.title = `The same window screened against today's catalogue without what was launched after ${thenYear} and the debris of break-ups since (Cosmos 1408, 2021). Objects that have come down since ${thenYear} are in neither count.`;
      parts.push(then, el('p', 'cw-note', `${thenYear} is today's catalogue without what was launched, or broken up, since.`));
    }

    // The closures, each with what it would have come close to.
    const runs = closuresOf(reading.blocked, reading.crewed);
    if (runs.length > 0) {
      const list = el('ol', 'cw-list');
      for (const run of showAll ? runs : runs.slice(0, FIRST_RUNS)) {
        const item = el('li', run.crewed ? 'is-crewed' : '');
        const head = el('div', 'cw-when');
        const seconds = spec.stepS < 60;
        head.append(el('b', '', run.from === run.to ? hm(liftoffOf(spec, run.from), seconds) : `${hm(liftoffOf(spec, run.from), seconds)}–${hm(liftoffOf(spec, run.to), seconds)}`), el('span', '', minutes(run.to - run.from + 1)));
        item.append(head);
        // Each object once, at its closest across the run.
        const objects = new Map<number, { missKm: number; afterMs: number; kind: number }>();
        for (let c = run.from; c <= run.to; c++) {
          for (const hit of reading.byCandidate.get(c) ?? []) {
            const known = objects.get(hit.object);
            if (!known || hit.missKm < known.missKm) objects.set(hit.object, { missKm: hit.missKm, afterMs: hit.tcaMs - liftoffOf(spec, c), kind: hit.kind });
          }
        }
        const sorted = [...objects.entries()].sort((p, q) => (p[1].kind === INHABITABLE ? -1 : 0) - (q[1].kind === INHABITABLE ? -1 : 0) || p[1].missKm - q[1].missKm)
          // The parts of one spacecraft (a station's modules, what is docked there) pass at the same
          // moment and distance: one line for them, the first name.
          .filter(([, hit], i, all) => !all.slice(0, i).some(([, kept]) => kept.kind === hit.kind && Math.abs(kept.missKm - hit.missKm) < 0.5 && Math.abs(kept.afterMs - hit.afterMs) < 60000));
        for (const [object, hit] of sorted.slice(0, 3)) {
          const line = el('button', 'cw-obj');
          line.type = 'button';
          const name = el('span', 'cw-name', objectName(object));
          if (hit.kind === INHABITABLE) name.classList.add('is-crewed');
          line.append(name, el('span', 'cw-miss', `${dist(hit.missKm)} at T+${duration(hit.afterMs)}`));
          line.title = `Select ${objectName(object)} (${hit.kind === INHABITABLE ? 'crewed station' : hit.kind === DEBRIS ? 'debris' : 'satellite'}: ${dist(COLA_KM[hit.kind])})`;
          line.addEventListener('click', () => {
            const sat = app.catalog()?.byNorad.get(norads[object]);
            if (sat) app.select(sat);
            else app.toast('That object is no longer in the catalogue.');
          });
          item.append(line);
        }
        if (sorted.length > 3) item.append(el('p', 'cw-more', `and ${plural(sorted.length - 3, 'other object')}`));
        list.append(item);
      }
      parts.push(list);
      if (!showAll && runs.length > FIRST_RUNS) {
        const more = el('button', 'cw-all', `Show all ${fmtInt(runs.length)} closures`);
        more.type = 'button';
        more.addEventListener('click', onShowAll);
        parts.push(more);
      }
    }

    if (entry.state === 'done' && progress && !progress.note) {
      parts.push(el('p', 'cw-cost', `${fmtInt(progress.inReach)} of ${fmtInt(progress.total)} objects within reach, ${fmtInt(progress.counts.steps)} time steps of 30 s, ${fmtCompact(progress.counts.queries)} hash lookups of 27 cells, ${fmtCompact(progress.sgp4Calls)} SGP4 runs: ${fmt(progress.elapsedMs / 1000, 1)} s.`));
    }
    // The small print: the rule, and what this is not.
    const rule = el('p', 'cw-fine');
    const cite = el('a', '', COLA_RULE);
    cite.href = COLA_RULE_URL;
    cite.target = '_blank';
    cite.rel = 'noopener noreferrer';
    rule.append(`Distances from the FAA's rule, `, cite, `: ${dist(COLA_KM[INHABITABLE])} from crewed stations, ${dist(COLA_KM[SATELLITE])} from satellites (unknown ones count as satellites), ${dist(COLA_KM[DEBRIS])} from debris, from ${dist(SCREEN_FROM_KM)} up to 3 h after lift-off.`);
    parts.push(rule, el('p', 'cw-fine', `The climb is Apsis's model, not the provider's trajectory, and public elements carry no uncertainty: real screening uses both.`));
    box.replaceChildren(...parts);
  }

  /** A strip for a window: 'row' (under a launch in the list) or 'full' (a card, the planner). */
  function makeView(size: 'row' | 'full', options: { pick?: { get(): number; set(c: number, entry: Entry, reading: Reading): void }; note?: HTMLElement } = {}): View {
    const root = el('div', `cw cw-${size}`);
    const bar = el('div', 'cw-bar');
    const axis = el('div', 'cw-axis');
    const words = el('div', 'cw-words');
    const figure = el('span', 'cw-row-v');
    let showAll = false;
    let last: { entry: Entry; reading: Reading } | null = null;
    if (size === 'row') root.append(bar, figure);
    else root.append(bar, axis, ...(options.note ? [options.note] : []), words);
    bar.setAttribute('role', 'img');

    // The pointer on the bar says which lift-off time it is on; in the planner a click picks it.
    const candidateAt = (x: number): number => {
      const rect = bar.getBoundingClientRect();
      const n = last?.reading.candidates ?? 0;
      return Math.max(0, Math.min(n - 1, Math.floor(((x - rect.left) / Math.max(1, rect.width)) * n)));
    };
    bar.addEventListener('pointermove', (event) => {
      if (!last) return;
      bar.title = hoverText(last.entry, last.reading, candidateAt(event.clientX));
    });
    if (options.pick) {
      bar.classList.add('is-pickable');
      bar.addEventListener('click', (event) => {
        if (!last) return;
        options.pick!.set(candidateAt(event.clientX), last.entry, last.reading);
        view.draw(last.entry);
      });
    }

    const view: View = {
      root,
      draw(entry) {
        const reading = read(entry);
        last = { entry, reading };
        drawBar(bar, entry, reading, options.pick?.get() ?? -1);
        const closed = sum(reading.blocked);
        bar.setAttribute('aria-label', entry.state === 'done' ? `Launch window: ${pct(closed, reading.candidates)} of the lift-off times closed` : 'Launch window: being screened');
        if (size === 'row') {
          figure.textContent = entry.state === 'failed' ? 'not screened'
            : entry.progress?.note ? 'no screening needed'
            : entry.state === 'queued' ? 'window waiting'
            : entry.state === 'running' ? `window ${Math.round((entry.progress?.fraction ?? 0) * 100)}%`
            : closed === 0 ? 'window open throughout'
            : `${pct(closed, reading.candidates)} of the window closed`;
          root.title = `Its launch window (${hm(entry.spec.startMs)}–${hm(entry.spec.endMs)} ${zoneLabel(entry.spec.startMs)}) screened against the catalogue. Open the launch's card for the closures.`;
          return;
        }
        const ends = [el('span', '', hm(entry.spec.startMs)), el('span', 'cw-zone', zoneLabel(entry.spec.startMs)), el('span', '', hm(entry.spec.endMs))];
        if (entry.spec.t0Ms !== null) ends[1].textContent = `T-0 ${hm(entry.spec.t0Ms)} ${zoneLabel(entry.spec.t0Ms)}`;
        axis.replaceChildren(...ends);
        drawFull(words, entry, reading, showAll, () => {
          showAll = true;
          view.draw(entry);
        });
      },
    };
    return view;
  }

  /** Attach a view to the screening of a window, asking for it if needed. */
  function show(view: View, spec: Spec, first: boolean): Entry {
    const entry = request(spec, first);
    for (const other of entries.values()) other.views.delete(view);
    entry.views.add(view);
    view.draw(entry);
    return entry;
  }

  // ---- the launches of the list ----------------------------------------------------------
  /** The window of a listed launch to screen, or null (no pad, no time to the minute, flown, too far ahead). */
  function listedSpec(launch: Launch): Spec | null {
    const catalog = app.catalog();
    if (!catalog || launch.plan) return null;
    if (launch.precision !== 'exact' || (launch.state !== 'go' && launch.state !== 'unconfirmed')) return null;
    if (!planAscent(launch)) return null;
    if (launch.netMs < Date.now() - 2 * 3600000 || launch.netMs - Date.parse(catalog.fetchedAt) > FURTHEST_MS) return null;
    const span = windowOf(launch);
    const assumed = span.assumed === 'instant' ? 'Launch Library lists an instantaneous window, so this screens 30 min either side of T-0.'
      : span.assumed === 'none' ? 'Launch Library lists no window, so this screens 30 min either side of T-0.'
      : span.assumed === 'cut' ? 'A long window: this screens the 4 hours round T-0.' : '';
    const station = stationOf(launch);
    return {
      key: `launch:${launch.id}:${launch.netMs}:${span.startMs}:${span.endMs}:${catalogKey()}`,
      launch, startMs: span.startMs, endMs: span.endMs, stepS: span.stepS, t0Ms: launch.netMs, assumed, rendezvous: station?.name ?? '',
    };
  }

  setLaunchRowExtra((launch) => {
    const spec = listedSpec(launch);
    if (!spec) return null;
    const view = makeView('row');
    show(view, spec, false);
    return view.root;
  });

  // ---- the window in the picture (features/windowView.ts) ---------------------------------
  // The planner's while it is on screen, otherwise the open card's (on its Mission tab); never two.
  const picture = makeWindowPicture(app);
  /** The open card's window and the minute chosen on its strip. */
  let card: { launchId: string; view: View; root: HTMLElement; note: HTMLElement; chosen: number } | null = null;
  let planner: { onScreen(): boolean; entry(): Entry | null; chosen(): number; note: HTMLElement } | null = null;
  let lookNext = false; // the planner's button was pressed: the camera goes to look once it is drawn
  const entryOf = (view: View): Entry | null => [...entries.values()].find((entry) => entry.views.has(view)) ?? null;
  function refreshPicture(): void {
    let entry: Entry | null = null, chosen = -1, note: HTMLElement | null = null, look = false;
    if (planner?.onScreen() && planner.entry()) {
      entry = planner.entry();
      chosen = planner.chosen();
      note = planner.note;
      look = lookNext;
    } else if (card && card.root.isConnected) {
      entry = entryOf(card.view);
      chosen = card.chosen;
      note = card.note;
    }
    const progress = entry?.progress;
    if (!entry || !progress || progress.note || entry.state === 'failed' || entry.state === 'queued') {
      picture.set(null);
      picture.note(note);
      return;
    }
    const reading = read(entry);
    picture.set({
      key: `${entry.spec.key}#${entry.jobId}`, launch: entry.spec.launch, startMs: entry.spec.startMs, stepS: entry.spec.stepS,
      progress, done: entry.state === 'done', blocked: reading.blocked, crewed: reading.crewed, chosen: Math.min(chosen, reading.candidates - 1), look,
    });
    picture.note(note);
    if (look) lookNext = false;
  }
  // What is on screen changes without telling anyone (a menu closed, a tab of the card): look now and then.
  let onScreen = '';
  window.setInterval(() => {
    const now = `${planner?.onScreen() ?? false}|${card?.root.isConnected ?? false}`;
    if (now === onScreen) return;
    onScreen = now;
    refreshPicture();
  }, 300);

  // The card's Mission tab: the window in full (a planned launch shows the planner's screening).
  const plannedEntries = new Map<string, Entry>(); // planned launch id → the planner's screening
  setLaunchCardExtra((launch) => {
    const known = launch.plan ? plannedEntries.get(launch.id) : undefined;
    const spec = known?.spec ?? listedSpec(launch);
    if (!spec) return null;
    const section = el('section', 'cw-card');
    section.append(el('p', 'lc-label', 'Launch window'));
    const note = el('p', 'cw-pic-note');
    note.hidden = true;
    // The minute drawn brightest: T-0 (or the minute being watched) to begin with, then whichever is clicked.
    const last = Math.floor((spec.endMs - spec.startMs) / (spec.stepS * 1000));
    const chosen = card?.launchId === launch.id ? card.chosen : Math.max(0, Math.min(last, Math.round((launch.netMs - spec.startMs) / (spec.stepS * 1000))));
    const view: View = makeView('full', {
      note,
      pick: {
        get: () => (card?.view === view ? card.chosen : -1),
        set: (c) => {
          if (card?.view === view) card.chosen = c;
          refreshPicture();
        },
      },
    });
    card = { launchId: launch.id, view, root: section, note, chosen };
    const draw = view.draw;
    view.draw = (entry) => {
      draw(entry);
      if (card?.view === view) refreshPicture();
    };
    section.append(view.root);
    show(view, spec, true);
    return section;
  }, (launchId) => {
    // The card closed, or another launch took it: its window leaves the picture.
    if (card?.launchId !== launchId) return;
    card = null;
    refreshPicture();
  });

  // ---- the planner (Tools → Launch windows) ----------------------------------------------
  const body = $('windows-body');
  if (!body) return;
  body.classList.add('cw-planner');
  body.innerHTML = `
    <p class="note">Every 30 s of a window, a rocket's path to orbit, screened against everything in orbit.</p>
    <label class="cw-field"><span>Launch site</span><select class="cw-site" aria-label="Launch site"></select></label>
    <label class="cw-field"><span>Orbit</span><select class="cw-orbit" aria-label="Orbit"></select></label>
    <div class="cw-custom" hidden>
      <label class="text-field"><span class="cw-height-label">Height</span><input type="number" class="cw-height" min="160" max="2000" step="10" /></label>
      <label class="text-field"><span>Tilt °</span><input type="number" class="cw-tilt" min="0" max="180" step="0.1" /></label>
    </div>
    <p class="cw-plan"></p>
    <div class="cw-time">
      <label class="text-field"><span>Day</span><input type="date" class="cw-day" /></label>
      <label class="text-field"><span class="cw-opens-label">Opens</span><input type="time" class="cw-opens" step="60" /></label>
    </div>
    <p class="field-label">Window</p>
    <div class="segmented cw-length"><button type="button" data-value="30">30 min</button><button type="button" data-value="60">1 hour</button><button type="button" data-value="120" class="is-on">2 hours</button></div>
    <button type="button" class="btn btn-primary wide cw-start">Screen this window</button>
    <div class="cw-result"></div>
    <div class="cw-go" hidden><span class="cw-chosen"></span><button type="button" class="btn cw-watch">Watch this launch</button></div>`;
  const q = <T extends HTMLElement>(selector: string): T => body.querySelector(selector) as T;
  const siteSelect = q<HTMLSelectElement>('.cw-site');
  const orbitSelect = q<HTMLSelectElement>('.cw-orbit');
  const custom = q<HTMLElement>('.cw-custom');
  const heightInput = q<HTMLInputElement>('.cw-height');
  const tiltInput = q<HTMLInputElement>('.cw-tilt');
  const planLine = q<HTMLElement>('.cw-plan');
  const dayInput = q<HTMLInputElement>('.cw-day');
  const opensInput = q<HTMLInputElement>('.cw-opens');
  const runButton = q<HTMLButtonElement>('.cw-start');
  const result = q<HTMLElement>('.cw-result');
  const go = q<HTMLElement>('.cw-go');
  const chosen = q<HTMLElement>('.cw-chosen');
  const watchButton = q<HTMLButtonElement>('.cw-watch');
  let lengthMin = 120;
  for (const button of q<HTMLElement>('.cw-length').querySelectorAll<HTMLButtonElement>('button')) {
    button.addEventListener('click', () => {
      for (const other of q<HTMLElement>('.cw-length').querySelectorAll('button')) other.classList.toggle('is-on', other === button);
      lengthMin = Number(button.dataset.value);
    });
  }

  // The pads: the planner's own, then any other pad of the launch list.
  let listPads: Pad[] = [];
  const allPads = (): Pad[] => [...PADS, ...listPads];
  function fillSites(): void {
    const keep = siteSelect.value || 'slc40';
    const ownGroup = el('optgroup');
    ownGroup.label = 'Launch sites';
    for (const pad of PADS) ownGroup.append(new Option(pad.name, pad.id));
    const parts: HTMLElement[] = [ownGroup];
    if (listPads.length > 0) {
      const listGroup = el('optgroup');
      listGroup.label = 'From the launch list';
      for (const pad of listPads) listGroup.append(new Option(pad.name, pad.id));
      parts.push(listGroup);
    }
    siteSelect.replaceChildren(...parts);
    siteSelect.value = allPads().some((pad) => pad.id === keep) ? keep : 'slc40';
  }
  const heightWords = (km: number): string => fmtKm(km);
  function fillOrbits(): void {
    const keep = orbitSelect.value || ORBITS[0].preset;
    orbitSelect.replaceChildren(...ORBITS.map((choice) => new Option(choice.preset === 'custom' ? 'Custom height and tilt' : `${choice.name}${choice.preset === 'gto' ? '' : `, ${heightWords(choice.heightKm)}`}`, choice.preset)));
    orbitSelect.value = keep;
  }
  fillOrbits();
  fillSites();
  const readListPads = (): void => {
    void loadLaunches().then(({ list }) => {
      const seen = new Set<string>();
      listPads = [];
      for (const launch of list?.launches ?? []) {
        const pad = padOfLaunch(launch);
        if (!pad || seen.has(pad.id)) continue;
        seen.add(pad.id);
        // A pad the planner already lists (the same site within ~1 km) is not offered twice.
        if (PADS.some((own) => Math.hypot(own.lat - pad.lat, (own.lon - pad.lon) * Math.cos((pad.lat * Math.PI) / 180)) < 0.01)) continue;
        listPads.push(pad);
      }
      fillSites();
    });
  };

  let customKm = 400; // the custom height, km (the field shows it in the chosen unit)
  const pad = (): Pad => allPads().find((one) => one.id === siteSelect.value) ?? PADS[0];
  /** The orbit chosen, with the custom figures (entered in the chosen unit) read back to km. */
  function orbitChoice(): OrbitChoice {
    const preset = ORBITS.find((one) => one.preset === orbitSelect.value) ?? ORBITS[0];
    if (preset.preset !== 'custom') return preset;
    const tilt = Number(tiltInput.value);
    return { ...preset, heightKm: Math.max(160, Math.min(2000, customKm)), inclinationDeg: tiltInput.value !== '' && Number.isFinite(tilt) ? Math.max(0, Math.min(180, tilt)) : preset.inclinationDeg };
  }
  const compass = (az: number): string => ['north', 'north-north-east', 'north-east', 'east-north-east', 'east', 'east-south-east', 'south-east', 'south-south-east', 'south', 'south-south-west', 'south-west', 'west-south-west', 'west', 'west-north-west', 'north-west', 'north-north-west'][Math.round((((az % 360) + 360) % 360) / 22.5) % 16];
  function describePlan(): PlannedOrbit {
    const orbit = planOrbit(pad(), orbitChoice(), heightWords);
    const ascent = planAscent(plannedLaunch(pad(), orbitChoice(), orbit, Date.now(), { startMs: 0, endMs: 0 }));
    const heading = ascent ? `Flies ${compass(ascent.azimuthDeg)} (${Math.round(ascent.azimuthDeg)}°) into a ${fmtKm(orbit.insertionKm)} orbit at ${fmt(orbit.inclinationDeg, 1)}°.` : '';
    planLine.textContent = [orbit.note, heading].filter(Boolean).join(' ');
    planLine.title = [pad().reachSource ? `Directions this pad can fly: ${pad().reachSource}.` : 'No range limits are published here for this pad: it flies its usual way.', `Position: ${pad().source}.`].join(' ');
    return orbit;
  }
  const syncCustom = (): void => {
    const isCustom = orbitSelect.value === 'custom';
    custom.hidden = !isCustom;
    q<HTMLElement>('.cw-height-label').textContent = `Height (${lengthUnit()})`;
    if (isCustom && !heightInput.value) {
      heightInput.value = String(Math.round(lengthValue(customKm)));
      tiltInput.value = '45';
    }
    describePlan();
  };
  siteSelect.addEventListener('change', syncCustom);
  orbitSelect.addEventListener('change', syncCustom);
  heightInput.addEventListener('input', () => {
    const km = Number(heightInput.value) / lengthValue(1);
    if (heightInput.value !== '' && Number.isFinite(km)) customKm = km;
    describePlan();
  });
  tiltInput.addEventListener('input', () => describePlan());

  /** The day and time fields, on the chosen clock (Settings: local or UTC). */
  function setTimeFields(ms: number): void {
    const shifted = new Date(ms + clockShiftMs(ms)).toISOString();
    dayInput.value = shifted.slice(0, 10);
    opensInput.value = shifted.slice(11, 16);
    q<HTMLElement>('.cw-opens-label').textContent = `Opens (${zoneLabel(ms)})`;
  }
  function timeFields(): number | null {
    const [y, m, d] = dayInput.value.split('-').map(Number);
    const [hh, mm] = opensInput.value.split(':').map(Number);
    if (![y, m, d, hh, mm].every(Number.isFinite)) return null;
    return getClockZone() === 'utc' ? Date.UTC(y, m - 1, d, hh, mm) : new Date(y, m - 1, d, hh, mm).getTime();
  }
  // To begin with: the next half hour on the simulated clock.
  setTimeFields(Math.ceil(app.time() / 1800000) * 1800000);

  let plannerEntry: Entry | null = null;
  let plannerSpec: { pad: Pad; choice: OrbitChoice; orbit: PlannedOrbit } | null = null;
  let picked = -1;
  const plannerNote = el('p', 'cw-pic-note');
  plannerNote.hidden = true;
  const plannerView = makeView('full', {
    note: plannerNote,
    pick: {
      get: () => picked,
      set: (c, entry, reading) => {
        // Any minute may be chosen, to see it in the picture; only an open one can be watched.
        picked = c;
        drawGo(entry, reading);
        refreshPicture();
      },
    },
  });
  result.append(plannerView.root);
  plannerView.root.dataset.kept = 'true';
  planner = { onScreen: () => !result.hidden && body.getClientRects().length > 0, entry: () => plannerEntry, chosen: () => picked, note: plannerNote };

  function nearestOpen(reading: Reading, c: number): number {
    for (let d = 0; d < reading.candidates; d++) {
      for (const k of [c - d, c + d]) if (k >= 0 && k < reading.candidates && k < reading.complete && !reading.blocked[k]) return k;
    }
    return -1;
  }

  function drawGo(entry: Entry, reading: Reading): void {
    if (entry.state !== 'done' && picked < 0) {
      go.hidden = true;
      return;
    }
    // To begin with, the first open minute; a minute clicked on the strip stays chosen, open or closed.
    if (picked >= reading.candidates) picked = -1;
    if (picked < 0) picked = nearestOpen(reading, 0);
    go.hidden = !!entry.progress?.note || (picked < 0 && entry.state !== 'done');
    const closed = picked >= 0 && !!reading.blocked[picked];
    watchButton.disabled = picked < 0 || closed;
    watchButton.title = closed ? 'This minute is closed: choose an open one to watch its climb' : '';
    if (picked < 0) {
      chosen.replaceChildren('No lift-off time of this window is open.');
      chosen.title = '';
      return;
    }
    chosen.replaceChildren('Lift-off at ', el('b', '', `${hm(liftoffOf(entry.spec, picked), entry.spec.stepS < 60)} ${zoneLabel(liftoffOf(entry.spec, picked))}`), closed ? ', closed' : ', open');
    chosen.title = 'Click the strip to choose another minute';
  }

  // The planner's view also shows the "Watch" line and the row's figure as it goes.
  const plannerDraw = plannerView.draw;
  plannerView.draw = (entry) => {
    const reading = read(entry);
    drawGo(entry, reading); // (first: it may choose the minute the strip marks)
    plannerDraw(entry);
    const closed = sum(reading.blocked);
    sectionNote(body, entry.state === 'done' && !entry.progress?.note ? (closed ? `${pct(closed, reading.candidates)} closed` : 'open') : entry.state === 'running' ? `${Math.round((entry.progress?.fraction ?? 0) * 100)}%` : '');
    runButton.textContent = entry.state === 'running' || entry.state === 'queued' ? 'Stop' : 'Screen this window';
    runButton.classList.toggle('btn-primary', !(entry.state === 'running' || entry.state === 'queued'));
    refreshPicture();
  };

  runButton.addEventListener('click', () => {
    if (plannerEntry && (plannerEntry.state === 'running' || plannerEntry.state === 'queued')) {
      cancel(plannerEntry);
      plannerEntry.views.delete(plannerView);
      plannerEntry = null;
      runButton.textContent = 'Screen this window';
      runButton.classList.add('btn-primary');
      result.hidden = true;
      go.hidden = true;
      sectionNote(body, '');
      refreshPicture();
      return;
    }
    const startMs = timeFields();
    if (startMs === null) return app.toast('Choose a day and a time for the window to open.');
    if (!app.catalog()) return app.toast('The catalogue is still loading.');
    const here = pad(), choice = orbitChoice(), orbit = describePlan();
    const endMs = startMs + lengthMin * 60000;
    const stepS = candidateStepS(endMs - startMs);
    // The launch the screening flies (its lift-off time is each candidate's).
    const launch = plannedLaunch(here, choice, orbit, startMs, { startMs, endMs });
    const spec: Spec = {
      key: `planner:${here.id}:${here.lat},${here.lon}:${Math.round(orbit.insertionKm)}:${orbit.inclinationDeg}:${orbit.south}:${startMs}:${endMs}:${catalogKey()}`,
      launch, startMs, endMs, stepS, t0Ms: null, assumed: '', rendezvous: choice.preset === 'iss' ? 'the Space Station' : '',
    };
    if (plannerEntry && plannerEntry.spec.key !== spec.key && plannerEntry.state !== 'done') cancel(plannerEntry);
    plannerSpec = { pad: here, choice, orbit };
    picked = -1;
    result.hidden = false;
    lookNext = true;
    plannerEntry = show(plannerView, spec, true);
    refreshPicture();
  });

  watchButton.addEventListener('click', () => {
    if (!plannerEntry || !plannerSpec || picked < 0 || watchButton.disabled) return;
    const { spec } = plannerEntry;
    const launch = plannedLaunch(plannerSpec.pad, plannerSpec.choice, plannerSpec.orbit, liftoffOf(spec, picked), { startMs: spec.startMs, endMs: spec.endMs }, heightWords);
    plannedEntries.set(launch.id, plannerEntry);
    if (!watchLaunch(launch)) app.toast('This launch cannot be drawn.');
  });

  // Units and clock: the planner's fields and every strip are written again.
  app.onSettings((_settings, changed) => {
    if (changed !== 'units' && changed !== 'clockZone') return;
    if (changed === 'units' && heightInput.value !== '') heightInput.value = String(Math.round(lengthValue(customKm)));
    q<HTMLElement>('.cw-height-label').textContent = `Height (${lengthUnit()})`;
    fillOrbits();
    describePlan();
    for (const entry of entries.values()) notify(entry);
  });

  // The section opened: the launch list's pads join the sites (the list as everything else reads it:
  // data/launches.ts keeps it an hour and asks the service at most once an hour).
  const section = body.closest('details');
  section?.addEventListener('toggle', () => {
    if (!section.open) return;
    readListPads();
    describePlan();
  });
  result.hidden = true;
  syncCustom();
}

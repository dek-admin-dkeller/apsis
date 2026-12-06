/**
 * Launch window worker: screens a launch window against the catalogue (worker/colaJob.ts →
 * hashing/cola.ts) on its own thread, so the globe keeps turning. Started on the first window
 * asked for and kept: the catalogue is sent once (`init`) and every window after that only sends
 * its launch and its times. The work runs in slices of a few tens of milliseconds, so a `cancel`
 * (the visitor chose another window) is heard between two of them; progress is posted as it goes,
 * and the strip fills in as each lift-off's three hours are done.
 */

import type { SatRec } from 'satellite.js';
import type { OmmRecord } from '../data/types.ts';
import { prepareJob, type ColaJob, type ColaProgress } from './colaJob.ts';
import { buildSatrecs } from './propagate.ts';

export type ColaToWorker =
  | { type: 'init'; key: string; records: OmmRecord[]; kinds: Uint8Array }
  | { type: 'run'; key: string; job: ColaJob }
  | { type: 'cancel'; id: number };

export type ColaFromWorker = ({ type: 'progress' } & ColaProgress) | { type: 'failed'; id: number; message: string };

const SLICE_MS = 40;
const REPORT_MS = 150;

let key = '';
let records: OmmRecord[] = [];
let satrecs: SatRec[] = [];
let kinds: Uint8Array = new Uint8Array(0);
const queue: ColaJob[] = [];
const cancelled = new Set<number>();
let running = false;

const post = (message: ColaFromWorker): void => (self as unknown as Worker).postMessage(message);
const pause = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

async function run(job: ColaJob): Promise<void> {
  const began = performance.now();
  const { screen, source, candidates, note } = prepareJob(job, satrecs, records, kinds);
  const report = (done: boolean, k: number): void => post({
    type: 'progress', id: job.id, done, fraction: screen.steps ? Math.min(1, k / screen.steps) : 1,
    complete: done ? candidates : k > 0 ? screen.completeAfter(k - 1) : 0, candidates,
    conflicts: screen.conflicts(), counts: { ...screen.counts }, inReach: source.screened, total: records.length,
    sgp4Calls: source.sgp4Calls, elapsedMs: performance.now() - began, note,
  });
  let lastReport = performance.now();
  for (let k = 0; k < screen.steps;) {
    const sliceEnd = performance.now() + SLICE_MS;
    while (k < screen.steps && performance.now() < sliceEnd) screen.step(k++);
    if (performance.now() - lastReport > REPORT_MS) {
      lastReport = performance.now();
      report(false, k);
    }
    await pause(); // let a cancel in
    if (cancelled.has(job.id)) return;
  }
  report(true, screen.steps);
}

async function drain(): Promise<void> {
  if (running) return;
  running = true;
  while (queue.length > 0) {
    const job = queue.shift()!;
    if (cancelled.has(job.id)) continue;
    try {
      await run(job);
    } catch (error) {
      post({ type: 'failed', id: job.id, message: error instanceof Error ? error.message : String(error) });
    }
    cancelled.delete(job.id);
  }
  running = false;
}

self.onmessage = (event: MessageEvent<ColaToWorker>) => {
  const message = event.data;
  if (message.type === 'init') {
    key = message.key;
    records = message.records;
    kinds = message.kinds;
    satrecs = buildSatrecs(records);
  } else if (message.type === 'cancel') cancelled.add(message.id);
  else if (message.type === 'run') {
    if (message.key !== key) {
      post({ type: 'failed', id: message.job.id, message: 'The catalogue changed before the screening started.' });
      return;
    }
    queue.push(message.job);
    void drain();
  }
};

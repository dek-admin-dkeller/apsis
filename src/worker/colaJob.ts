/**
 * One launch window's screening (hashing/cola.ts) put together from the app's real parts: the
 * rocket's modelled climb (data/ascent.ts) for every candidate lift-off, and the catalogue
 * propagated with SGP4. Shared by the worker (worker/cola.worker.ts) and scripts/check-cola.mjs.
 *
 * Two savings keep a two-hour window to a few seconds, neither of which can lose a conflict:
 *   - OUT OF REACH: an object whose orbit never comes within its stand-off distance (plus a
 *     REACH_MARGIN_KM for the difference between mean and true elements and a few hours of drag)
 *     of the heights the rocket flies at is not propagated at all. A rocket parking at 220 km
 *     leaves a few hundred objects to look at, not 19,500.
 *   - SGP4 EVERY TWO MINUTES, the steps between by cubic Hermite interpolation of position AND
 *     velocity (both come from the same SGP4 call). Over 120 s a low orbit turns 8°, and the
 *     cubic's error is metres (the check measures it on the real catalogue), against stand-off
 *     distances of kilometres; the exact search at the end uses SGP4 itself.
 */

import { sgp4, type SatRec } from 'satellite.js';
import { ascentState, planAscent, type Ascent } from '../data/ascent.ts';
import type { Launch } from '../data/launches.ts';
import type { OmmRecord } from '../data/types.ts';
import { COLA_KM, ColaScreen, HORIZON_S, SCREEN_FROM_KM, SKIP, type CatalogueSource, type ColaConflict, type ColaCounts, type VehicleTrack } from '../hashing/cola.ts';
import { minutesSinceEpoch } from './propagate.ts';

const MU = 398600.4418;
const R_MODEL_KM = 6371; // the climb's sphere (data/ascent.ts)
/** Mean elements against the true radius (J2's short-period swing is ~10 km in low orbit) and hours of drag. */
export const REACH_MARGIN_KM = 75;
/** SGP4 every this many seconds; Hermite in between. */
export const COARSE_S = 240;

/** What one screening is asked to do. */
export interface ColaJob {
  id: number;
  /** The launch (a real one from the list, or one planned in Apsis with `plan`); its `netMs` is ignored. */
  launch: Launch;
  /** The first and last candidate lift-off, Unix ms, and the time between candidates. */
  startMs: number;
  endMs: number;
  stepS: number;
  /** Object indices left out on purpose: the station a crew or cargo launch is going to (450.169(c)). */
  exclude: number[];
}

export interface ColaProgress {
  id: number;
  done: boolean;
  fraction: number;
  /** Candidates (in order of lift-off) whose screening is complete. */
  complete: number;
  candidates: number;
  conflicts: ColaConflict[];
  counts: ColaCounts;
  /** Objects within reach of this path (the rest were never propagated), of the catalogue. */
  inReach: number;
  total: number;
  sgp4Calls: number;
  elapsedMs: number;
  /** Set when nothing is screened at all (the path stays under 150 km). */
  note: string;
}

/** The candidate lift-offs of a window: every stepS from start to end. */
export function liftoffs(startMs: number, endMs: number, stepS: number): number[] {
  const out: number[] = [];
  for (let t = startMs; t <= endMs + 1; t += stepS * 1000) out.push(t);
  return out;
}

/** Seconds after lift-off at which the modelled climb passes SCREEN_FROM_KM (null: it never does). */
export function screenStartS(ascent: Ascent): number | null {
  if (ascent.insertionKm < SCREEN_FROM_KM) return null;
  let lo = 0, hi = ascent.burnS;
  for (let it = 0; it < 40; it++) {
    const mid = (lo + hi) / 2;
    if (ascentState(ascent, ascent.liftoffMs + mid * 1000).altKm < SCREEN_FROM_KM) lo = mid;
    else hi = mid;
  }
  return hi;
}

/**
 * One rocket per candidate lift-off, on the modelled climb (each in the inertial frame frozen at
 * ITS lift-off). All or none: the candidates differ only in time, so track c is lift-off c.
 */
export function vehicleTracks(launch: Launch, times: number[]): { tracks: VehicleTrack[]; ascents: Ascent[] } {
  const tracks: VehicleTrack[] = [];
  const ascents: Ascent[] = [];
  for (const t0 of times) {
    const ascent = planAscent({ ...launch, netMs: t0, precision: 'exact' });
    if (!ascent) return { tracks: [], ascents: [] };
    const from = screenStartS(ascent);
    if (from === null) return { tracks: [], ascents: [] };
    ascents.push(ascent);
    tracks.push({
      fromMs: t0 + from * 1000,
      toMs: t0 + HORIZON_S * 1000,
      position: (tMs, out) => {
        const p = ascentState(ascent, tMs).pos;
        out[0] = p[0];
        out[1] = p[1];
        out[2] = p[2];
      },
    });
  }
  return { tracks, ascents };
}

/**
 * Leave out every object that can never come within its distance of the rocket: its orbit's
 * lowest point is higher above the rocket's highest than the distance (plus the margin), or its
 * highest point lower beneath the rocket's lowest. `kinds` is copied, with SKIP for those.
 */
export function withinReach(records: OmmRecord[], kinds: Uint8Array, minAltKm: number, maxAltKm: number): Uint8Array {
  const out = kinds.slice();
  const rLo = R_MODEL_KM + minAltKm, rHi = R_MODEL_KM + maxAltKm;
  for (let i = 0; i < records.length; i++) {
    if (out[i] === SKIP) continue;
    const rec = records[i];
    const n = (rec.MEAN_MOTION * 2 * Math.PI) / 86400;
    const a = Math.cbrt(MU / (n * n));
    const reach = COLA_KM[out[i]] + REACH_MARGIN_KM;
    if (a * (1 - rec.ECCENTRICITY) > rHi + reach || a * (1 + rec.ECCENTRICITY) < rLo - reach) out[i] = SKIP;
  }
  return out;
}

/**
 * The catalogue for the screening: SGP4 every COARSE_S seconds for the objects within reach,
 * cubic Hermite in between. Moves forward in time (the screening only ever does).
 */
export class SgpCatalogue implements CatalogueSource {
  readonly count: number;
  sgp4Calls = 0;
  private readonly satrecs: SatRec[];
  private readonly ids: number[];
  private readonly origin: number;
  private readonly p0: Float64Array;
  private readonly v0: Float64Array;
  private readonly p1: Float64Array;
  private readonly v1: Float64Array;
  private readonly ok0: Uint8Array;
  private readonly ok1: Uint8Array;
  private at = Number.NaN; // the coarse step held in p0/v0 (p1/v1 is the next)

  /** `use[i]` non-zero: object i is screened. `originMs`: where the coarse steps start. */
  constructor(satrecs: SatRec[], use: Uint8Array, originMs: number) {
    this.satrecs = satrecs;
    this.count = satrecs.length;
    this.ids = [];
    for (let i = 0; i < satrecs.length; i++) if (use[i]) this.ids.push(i);
    this.origin = originMs;
    const n = satrecs.length;
    this.p0 = new Float64Array(n * 3);
    this.v0 = new Float64Array(n * 3);
    this.p1 = new Float64Array(n * 3);
    this.v1 = new Float64Array(n * 3);
    this.ok0 = new Uint8Array(n);
    this.ok1 = new Uint8Array(n);
  }

  get screened(): number {
    return this.ids.length;
  }

  private fill(j: number, pos: Float64Array, vel: Float64Array, ok: Uint8Array): void {
    const t = this.origin + j * COARSE_S * 1000;
    for (const i of this.ids) {
      this.sgp4Calls++;
      const state = sgp4(this.satrecs[i], minutesSinceEpoch(this.satrecs[i], t));
      const p = state?.position, v = state?.velocity;
      const good = !!p && !!v && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z) && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
      ok[i] = good ? 1 : 0;
      if (!good) continue;
      pos[3 * i] = p.x;
      pos[3 * i + 1] = p.y;
      pos[3 * i + 2] = p.z;
      vel[3 * i] = v.x;
      vel[3 * i + 1] = v.y;
      vel[3 * i + 2] = v.z;
    }
  }

  sample(tMs: number, pos: Float64Array, vel: Float64Array, valid: Uint8Array): void {
    const h = COARSE_S;
    const j = Math.floor((tMs - this.origin) / (h * 1000));
    if (j !== this.at) {
      if (j === this.at + 1) {
        this.p0.set(this.p1);
        this.v0.set(this.v1);
        this.ok0.set(this.ok1);
      } else this.fill(j, this.p0, this.v0, this.ok0);
      this.fill(j + 1, this.p1, this.v1, this.ok1);
      this.at = j;
    }
    const s = (tMs - this.origin - j * h * 1000) / (h * 1000);
    const s2 = s * s, s3 = s2 * s;
    // Cubic Hermite basis (position) and its derivative (velocity).
    const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2, h11 = s3 - s2;
    const d00 = (6 * s2 - 6 * s) / h, d10 = 3 * s2 - 4 * s + 1, d01 = (-6 * s2 + 6 * s) / h, d11 = 3 * s2 - 2 * s;
    const { p0, v0, p1, v1, ok0, ok1 } = this;
    valid.fill(0);
    for (const i of this.ids) {
      if (!ok0[i] || !ok1[i]) continue;
      valid[i] = 1;
      for (let k = 3 * i; k < 3 * i + 3; k++) {
        pos[k] = h00 * p0[k] + h10 * h * v0[k] + h01 * p1[k] + h11 * h * v1[k];
        vel[k] = d00 * p0[k] + d10 * v0[k] + d01 * p1[k] + d11 * v1[k];
      }
    }
  }

  exact(i: number, tMs: number, out: Float64Array): boolean {
    this.sgp4Calls++;
    const p = sgp4(this.satrecs[i], minutesSinceEpoch(this.satrecs[i], tMs))?.position;
    if (!p || !Number.isFinite(p.x)) return false;
    out[0] = p.x;
    out[1] = p.y;
    out[2] = p.z;
    return true;
  }
}

/** Everything a job needs, made once: the screening and its catalogue source. */
export function prepareJob(job: ColaJob, satrecs: SatRec[], records: OmmRecord[], baseKinds: Uint8Array): { screen: ColaScreen; source: SgpCatalogue; candidates: number; note: string } {
  const times = liftoffs(job.startMs, job.endMs, job.stepS);
  const { tracks, ascents } = vehicleTracks(job.launch, times);
  const kinds = baseKinds.slice();
  for (const i of job.exclude) if (i >= 0 && i < kinds.length) kinds[i] = SKIP;
  const top = ascents[0]?.insertionKm ?? 0;
  const reachable = withinReach(records, kinds, SCREEN_FROM_KM, Math.max(top, SCREEN_FROM_KM));
  const use = new Uint8Array(reachable.length);
  for (let i = 0; i < use.length; i++) use[i] = reachable[i] === SKIP ? 0 : 1;
  const origin = tracks.reduce((first, track) => Math.min(first, track.fromMs), Infinity);
  const source = new SgpCatalogue(satrecs, use, Number.isFinite(origin) ? origin : job.startMs);
  const screen = new ColaScreen(source, tracks, reachable, CATALOGUE_STEP_S);
  const placed = planAscent({ ...job.launch, netMs: job.startMs, precision: 'exact' });
  const note = tracks.length > 0 ? '' : placed ? `This climb stays below ${SCREEN_FROM_KM} km, where no screening is needed.` : 'This launch cannot be placed on the globe.';
  return { screen, source, candidates: tracks.length, note };
}

/** The catalogue's time step: each sample stands for ±15 s round it. */
export const CATALOGUE_STEP_S = 30;

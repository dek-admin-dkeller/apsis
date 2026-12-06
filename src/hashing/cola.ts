/**
 * Launch collision avoidance ("COLA"): which lift-off moments of a launch window would take the
 * rocket too close to something already in orbit?
 *
 * Before a launch, the path to orbit is screened against the catalogue for every possible
 * lift-off moment of the window. A moment whose path passes too close to a tracked object is a
 * "closure": the rocket may not lift off then. That is why some minutes of a window are blocked
 * and the next ones are not: a minute later the Earth has turned a quarter of a degree, so the
 * rocket climbs into a slightly different plane and reaches every point of it a minute later.
 *
 * THE DISTANCES (US rule, 14 CFR 450.169(a), "Launch and reentry collision avoidance analysis
 * requirements"): a launch must keep
 *   - 200 km from an inhabitable object (a crewed station), or a probability of collision under 1 in a million;
 *   - 25 km from objects that are neither debris nor inhabitable (satellites), or under 1 in 100,000;
 *   - 2.5 km from known medium and large debris, or under 1 in 100,000;
 * screened (450.169(b)(2)) from the moment the vehicle passes 150 km until it reaches orbit, and
 * for at least 3 hours from lift-off. Nothing below 150 km needs screening (450.169(d)).
 * The probability route needs each object's uncertainty (its covariance), which public elements
 * do not carry, so Apsis uses the stand-off distances.
 *
 * THE METHOD (the same idea as hashing/lookahead.ts, turned round):
 *   Every candidate lift-off shares the catalogue: at any one moment, every object is where it
 *   is whatever the rocket does. So time is stepped once, over the whole span from the first
 *   candidate's lift-off to the last one's horizon, and at each step:
 *     1. every object's position is hashed into a grid whose cells are as wide as the stand-off
 *        distance plus the margin of step 2 plus what two objects can close in half a step
 *        (19 km/s: a rocket at orbital speed meeting an object at escape speed head-on);
 *     2. each candidate still in its screening period asks the 27 cells round ITS rocket for
 *        neighbours, and each neighbour's relative motion is treated as a straight line over the
 *        step: its closest approach within the step, t* = −(r·v)/|v|² (clamped to the step), must
 *        be under the stand-off distance plus LINE_MARGIN_KM (the rocket accelerates under thrust,
 *        so a straight line is a few km off over 15 s);
 *     3. survivors are refined on the exact positions (the rocket's model, the object's SGP4)
 *        with a golden-section search over the step. Under the distance = a conflict.
 *   A candidate with any conflict is a closure. Crewed stations sit in a grid of their own, with
 *   the 200 km cells their distance needs; everything else shares one grid sized for 25 km.
 *
 * Brute force (method 'brute') runs the same steps against every object instead of the 27 cells:
 * scripts/check-cola.mjs proves the two agree, as `npm run bench` does for the tracker.
 *
 * Standalone: no DOM, no three.js. Runs in the worker (worker/cola.worker.ts) and in Node.
 */

import { SpatialHash } from './SpatialHash.ts';

/** Object kinds, by the rule's three distances. */
export const INHABITABLE = 0;
export const SATELLITE = 1;
export const DEBRIS = 2;
/** An object left out of the screening (out of reach of this path, or the station a launch is going to). */
export const SKIP = 255;

/** Stand-off distances by kind, km (14 CFR 450.169(a)(1)–(3)). */
export const COLA_KM: readonly number[] = [200, 25, 2.5];
/** Screening starts once the vehicle is this high (450.169(b)(2), (d)). */
export const SCREEN_FROM_KM = 150;
/** …and lasts this long from lift-off (450.169(b)(2): at least 3 hours). */
export const HORIZON_S = 3 * 3600;
/** Fastest two objects can close: ~7.8 km/s (the rocket) + 11.1 km/s (escape speed at 150 km). */
export const MAX_CLOSING_KM_S = 19;
/**
 * How far the straight-line estimate may be from the truth over half a step: the rocket's
 * modelled acceleration (thrust plus turning, under 25 m/s²) gives ½·a·(15 s)² < 3 km; the
 * catalogue's interpolation adds metres. Twice that, to be sure.
 */
export const LINE_MARGIN_KM = 6;

const PHI = (Math.sqrt(5) - 1) / 2;

/** One candidate lift-off: where its rocket is, and the stretch of time it must be screened for. */
export interface VehicleTrack {
  /** The vehicle passes SCREEN_FROM_KM (Unix ms). */
  fromMs: number;
  /** HORIZON_S after lift-off (Unix ms). */
  toMs: number;
  /** Where the vehicle is at `tMs`, km in the inertial frame. */
  position(tMs: number, out: Float64Array): void;
}

/** Where the catalogue is: sampled positions for the hash, exact ones for the refinement. */
export interface CatalogueSource {
  readonly count: number;
  /** Positions (km) and velocities (km/s) of every object at `tMs`; valid[i] = 0 for an object with none. */
  sample(tMs: number, pos: Float64Array, vel: Float64Array, valid: Uint8Array): void;
  /** The exact position of object `i` at `tMs`, km; false if it has none. */
  exact(i: number, tMs: number, out: Float64Array): boolean;
}

export interface ColaConflict {
  candidate: number;
  object: number;
  /** The closest approach, km, and when (Unix ms). */
  missKm: number;
  tcaMs: number;
  kind: number;
}

/** What the screening cost: shown to the visitor (the hash at work) and printed by the check. */
export interface ColaCounts {
  steps: number;
  queries: number; // 27-cell questions asked (one per candidate in flight per step and grid)
  examined: number; // objects the cells offered, each given the straight-line test
  refined: number; // pairs that needed the exact search
}

export class ColaScreen {
  readonly steps: number;
  readonly startMs: number;
  readonly stepS: number;
  readonly counts: ColaCounts;
  private readonly source: CatalogueSource;
  private readonly vehicles: VehicleTrack[];
  private readonly kinds: Uint8Array;
  private readonly hashed: boolean;
  private readonly pos: Float64Array;
  private readonly vel: Float64Array;
  private readonly valid: Uint8Array;
  private readonly found = new Map<number, ColaConflict>(); // candidate × count + object → closest conflict
  /** The two grids (null for brute force), emptied and filled again at every step. */
  private readonly stations: SpatialHash | null;
  private readonly others: SpatialHash | null;
  private readonly scratch: number[] = [];
  private readonly here = new Float64Array(3);
  private readonly ahead = new Float64Array(3);
  private readonly behind = new Float64Array(3);
  private readonly a = new Float64Array(3);
  private readonly b = new Float64Array(3);

  /**
   * @param kinds  per object: INHABITABLE, SATELLITE, DEBRIS or SKIP
   * @param stepS  the time step, seconds (30: every candidate's lift-off must fall on it)
   */
  constructor(source: CatalogueSource, vehicles: VehicleTrack[], kinds: Uint8Array, stepS: number, method: 'hash' | 'brute' = 'hash') {
    this.source = source;
    this.vehicles = vehicles;
    this.kinds = kinds;
    this.stepS = stepS;
    this.hashed = method === 'hash';
    const n = source.count;
    this.pos = new Float64Array(n * 3);
    this.vel = new Float64Array(n * 3);
    this.valid = new Uint8Array(n);
    let from = Infinity, to = -Infinity;
    for (const v of vehicles) {
      from = Math.min(from, v.fromMs);
      to = Math.max(to, v.toMs);
    }
    this.startMs = Number.isFinite(from) ? from : 0;
    this.steps = Number.isFinite(from) ? Math.max(0, Math.ceil((to - from) / (stepS * 1000))) : 0;
    this.counts = { steps: this.steps, queries: 0, examined: 0, refined: 0 };
    // Cells: the distance, the straight-line margin, and what two objects can close in half a step.
    const reach = MAX_CLOSING_KM_S * (stepS / 2) + LINE_MARGIN_KM;
    this.stations = this.hashed ? new SpatialHash(COLA_KM[INHABITABLE] + reach) : null;
    this.others = this.hashed ? new SpatialHash(Math.max(COLA_KM[SATELLITE], COLA_KM[DEBRIS]) + reach) : null;
  }

  /** The middle of step k (Unix ms): the step covers ±stepS/2 round it. */
  sampleMs(k: number): number {
    return this.startMs + (k + 0.5) * this.stepS * 1000;
  }

  /** How many candidates (in order of lift-off) are completely screened once step k is done. */
  completeAfter(k: number): number {
    const end = this.startMs + (k + 1) * this.stepS * 1000;
    let c = 0;
    while (c < this.vehicles.length && this.vehicles[c].toMs <= end) c++;
    return c;
  }

  /** Every conflict found so far, by candidate then object. */
  conflicts(): ColaConflict[] {
    return [...this.found.values()].sort((p, q) => p.candidate - q.candidate || p.object - q.object);
  }

  /** Screen step k (0 … steps−1). */
  step(k: number): void {
    const { pos, vel, valid, kinds, source } = this;
    const n = source.count;
    const t = this.sampleMs(k);
    const half = (this.stepS * 1000) / 2;
    source.sample(t, pos, vel, valid);

    // 1. hash: crewed stations in a grid of their own (their 200 km needs big cells), the rest in one.
    const { stations, others } = this;
    if (stations && others) {
      stations.clear();
      others.clear();
      for (let i = 0; i < n; i++) {
        if (!valid[i] || kinds[i] === SKIP) continue;
        (kinds[i] === INHABITABLE ? stations : others).insert(i, pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]);
      }
    }

    // 2. each rocket in its screening period asks for its neighbours.
    for (let c = 0; c < this.vehicles.length; c++) {
      const v = this.vehicles[c];
      if (v.toMs <= t - half || v.fromMs >= t + half) continue;
      v.position(t, this.here);
      v.position(t + 500, this.ahead);
      v.position(t - 500, this.behind);
      const vx = this.ahead[0] - this.behind[0], vy = this.ahead[1] - this.behind[1], vz = this.ahead[2] - this.behind[2]; // km/s (over 1 s)
      if (stations && others) {
        for (const grid of [stations, others]) {
          this.counts.queries++;
          const near = grid.queryNeighbors(this.here[0], this.here[1], this.here[2], this.scratch);
          for (let q = 0; q < near.length; q++) this.examine(c, near[q], t, vx, vy, vz);
        }
      } else {
        this.counts.queries++;
        for (let i = 0; i < n; i++) if (valid[i] && kinds[i] !== SKIP) this.examine(c, i, t, vx, vy, vz);
      }
    }
  }

  /** Candidate c against object i at sample t: the straight-line test, then the exact search. */
  private examine(c: number, i: number, t: number, vx: number, vy: number, vz: number): void {
    const { pos, vel, here } = this;
    const v = this.vehicles[c];
    this.counts.examined++;
    const limit = COLA_KM[this.kinds[i]];
    const half = (this.stepS * 1000) / 2;
    const lo = Math.max(t - half, v.fromMs), hi = Math.min(t + half, v.toMs);
    if (hi <= lo) return;
    const rx = pos[3 * i] - here[0], ry = pos[3 * i + 1] - here[1], rz = pos[3 * i + 2] - here[2];
    const wx = vel[3 * i] - vx, wy = vel[3 * i + 1] - vy, wz = vel[3 * i + 2] - vz;
    const w2 = wx * wx + wy * wy + wz * wz;
    const sLo = (lo - t) / 1000, sHi = (hi - t) / 1000;
    let s = w2 > 1e-12 ? -(rx * wx + ry * wy + rz * wz) / w2 : 0; // seconds from the sample to the closest approach
    s = s < sLo ? sLo : s > sHi ? sHi : s;
    const mx = rx + wx * s, my = ry + wy * s, mz = rz + wz * s;
    if (mx * mx + my * my + mz * mz >= (limit + LINE_MARGIN_KM) ** 2) return;

    // 3. the exact closest approach within this step
    this.counts.refined++;
    const exact = this.refine(c, i, lo, hi);
    if (exact.missKm >= limit) return;
    const key = c * this.source.count + i;
    const known = this.found.get(key);
    if (known && known.missKm <= exact.missKm) return;
    this.found.set(key, { candidate: c, object: i, missKm: exact.missKm, tcaMs: exact.tcaMs, kind: this.kinds[i] });
  }

  private range(c: number, i: number, tMs: number): number {
    if (!this.source.exact(i, tMs, this.a)) return Infinity;
    this.vehicles[c].position(tMs, this.b);
    return Math.hypot(this.a[0] - this.b[0], this.a[1] - this.b[1], this.a[2] - this.b[2]);
  }

  /** Golden-section search for the smallest range between lo and hi (Unix ms). */
  private refine(c: number, i: number, lo: number, hi: number): { tcaMs: number; missKm: number } {
    let a = lo, b = hi;
    let m1 = b - PHI * (b - a), m2 = a + PHI * (b - a);
    let f1 = this.range(c, i, m1), f2 = this.range(c, i, m2);
    for (let it = 0; it < 24; it++) {
      if (f1 < f2) {
        b = m2;
        m2 = m1;
        f2 = f1;
        m1 = b - PHI * (b - a);
        f1 = this.range(c, i, m1);
      } else {
        a = m1;
        m1 = m2;
        f1 = f2;
        m2 = a + PHI * (b - a);
        f2 = this.range(c, i, m2);
      }
    }
    // The ends too: a closest approach can sit on the edge of the step (or of the screening period).
    let tcaMs = (a + b) / 2, missKm = this.range(c, i, tcaMs);
    for (const edge of [lo, hi]) {
      const d = this.range(c, i, edge);
      if (d < missKm) [tcaMs, missKm] = [edge, d];
    }
    return { tcaMs, missKm };
  }
}

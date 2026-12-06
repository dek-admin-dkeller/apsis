/**
 * Satellite paths in the sky view: the maths (features/skyPaths.ts draws it, the streaks are
 * worked out in worker/skyPaths.worker.ts, and scripts/check-sky-paths.mjs checks it).
 *
 * The picture is a long-exposure photograph taken from a tripod: every satellite above the
 * horizon leaves a streak along its path ACROSS THE SKY, and the selected one's whole pass is
 * drawn from horizon to horizon. What a camera on the ground records is the path relative to
 * the GROUND, which turns with the Earth. So every point here is in the frame fixed to the
 * Earth, in the axes of `globe.earth` (the Earth mesh's own: a ground point at latitude φ,
 * longitude λ is at (R cosφ cosλ, R sinφ, −R cosφ sinλ), scene units of 1,000 km), and what
 * draws them is a child of that mesh. Drawn in the inertial frame instead, every streak would
 * be bent by the Earth's turn: in five minutes the observer is carried 140 km east, which from
 * the ground moves a low satellite's path by several degrees.
 *
 * A streak is points on a grid of the simulated clock (every `stepMs`, aligned to whole
 * multiples of it, so a point once worked out is the same point in the next answer and can be
 * kept). Each point carries its time: the drawing cuts the streak at the clock's "now" on the
 * GPU and fades it out towards its tail, so it grows smoothly every frame between answers.
 *
 * Plain arithmetic on numbers (no DOM, no three.js), so the worker and Node run the same code.
 */

import { gstime, json2satrec, sgp4, sunPos, type OMMJsonObject, type SatRec } from 'satellite.js';
import { findPasses, isSunlit, lookAngles, stateAt, sunDirection, type Observer, type Vec3 } from './ephemeris.ts';
import type { OmmRecord } from './types.ts';

const RAD = Math.PI / 180;
const KM = 0.001; // kilometres → scene units
/** Where the sky view's eye is: render/firstPerson.ts stands it 2 km above the 6,371 km sphere. */
const EYE_KM = 6371 + 2;

/** A streak is cut where it has swept this much of the sky: an overhead pass is fast, and a whole one per satellite would be a tangle. */
export const CAP_DEG = 35;
/** Points kept per object between answers (a ring): more than a streak ever needs (span / step + lead / step + 3 ≤ 44). */
const RING = 64;
const MU = 398600.4418; // km³/s², the Earth's gravitational parameter
const EARTH_TURN = 7.2921159e-5; // rad/s
const SGP4_RADIUS_KM = 6378.135; // the unit satellite.js gives `a` in

/**
 * The fastest an object's height above the horizon can change while it is below the horizon,
 * in degrees a second, from its orbit alone. Below the horizon it is at least as far away as
 * the horizon is seen from its lowest height (2,300 km for the Space Station, 41,700 km for a
 * geostationary satellite), and it crosses the line of sight no faster than its speed at
 * perigee plus how fast the turning ground moves under its highest point. The Space Station:
 * 0.2°/s; geostationary: 0.008°/s. An object D degrees below cannot be up within D / rate
 * seconds, so it is not looked at again until then: most of the catalogue is far below the
 * horizon at any moment, and this is what keeps each answer cheap.
 */
export function riseRateDegS(satrec: SatRec): number {
  const a = satrec.a * SGP4_RADIUS_KM, e = Math.min(0.99, Math.max(0, satrec.ecco));
  if (!(a > 0)) return 1;
  const perigee = Math.max(6371 + 80, a * (1 - e)), apogee = a * (1 + e);
  const speed = Math.sqrt(MU * Math.max(0, 2 / perigee - 1 / a));
  const horizon = Math.sqrt(perigee * perigee - 6371 * 6371);
  return ((speed + EARTH_TURN * apogee) / horizon / RAD) * 1.1; // a tenth to spare
}

const julian = (timeMs: number): number => timeMs / 86400000 + 2440587.5;
const minutesSince = (satrec: SatRec, timeMs: number): number => (julian(timeMs) - satrec.jdsatepoch) * 1440;

// ---------------------------------------------------------------- how long a streak is

export interface TrailPlan {
  /** How far back a streak reaches in simulated time (the tail is transparent, the head the satellite's colour). */
  spanMs: number;
  /** Time between two points of a streak. */
  stepMs: number;
  /** How far ahead of the clock each answer is worked out, so the streak keeps growing until the next one arrives. */
  leadMs: number;
}

/**
 * The streak for a clock running `speed` times real time. Two minutes at 1×, as a long exposure
 * of a couple of minutes would record; longer as the clock runs faster (4, 8 and 15 minutes from
 * 5×, 50× and 500×), so that a slow satellite still leaves a visible dash while a fast one sweeps
 * past. Fast ones are held to CAP_DEG of sky whatever the time, so nothing becomes a tangle. The
 * steps are few and fixed so that points can be kept from one answer to the next.
 */
export function trailPlan(speed: number): TrailPlan {
  const s = Math.abs(speed);
  const spanMs = s < 5 ? 120000 : s < 50 ? 240000 : s < 500 ? 480000 : 900000;
  const stepMs = s < 5 ? 10000 : s < 50 ? 20000 : s < 500 ? 30000 : 60000;
  // About a second of real time, so that an answer lasts until the next one arrives; at least one
  // step, at most 24 (the ring holds the rest).
  const leadMs = Math.min(24 * stepMs, Math.max(stepMs, s * 1000));
  return { spanMs, stepMs, leadMs };
}

// ---------------------------------------------------------------- the observer, in the Earth's frame

/** The sky view's eye and its vertical, in the Earth mesh's axes (scene units). */
export interface Eye {
  x: number; y: number; z: number; // position
  ux: number; uy: number; uz: number; // up (unit)
}

/** Where the sky view stands for a ground station (the same place render/firstPerson.ts puts its camera). */
export function eyeAt(latDeg: number, lonDeg: number): Eye {
  const lat = latDeg * RAD, lon = lonDeg * RAD;
  const ux = Math.cos(lat) * Math.cos(lon), uy = Math.sin(lat), uz = -Math.cos(lat) * Math.sin(lon);
  const r = EYE_KM * KM;
  return { x: ux * r, y: uy * r, z: uz * r, ux, uy, uz };
}

/**
 * Inertial km → the Earth mesh's axes (scene units): turn back by the sidereal angle (cos c,
 * sin s of it) into the Earth-fixed frame (X, Y, Z = north), then (X, Z, −Y) as the mesh has it.
 */
export function toEarthMesh(p: Vec3, c: number, s: number, out: Float32Array | Float64Array, at: number): void {
  const X = p.x * c + p.y * s, Y = -p.x * s + p.y * c;
  out[at] = X * KM;
  out[at + 1] = p.z * KM;
  out[at + 2] = -Y * KM;
}

/** Sine of the height above the eye's horizon of a point in the mesh's axes. */
export function sinElevation(eye: Eye, x: number, y: number, z: number): number {
  const dx = x - eye.x, dy = y - eye.y, dz = z - eye.z;
  const length = Math.sqrt(dx * dx + dy * dy + dz * dz); // (not Math.hypot: many times slower, and this runs for every point)
  return length > 0 ? (dx * eye.ux + dy * eye.uy + dz * eye.uz) / length : 1;
}

// ---------------------------------------------------------------- the worker's messages

export interface TrailInit {
  type: 'init';
  records: OmmRecord[];
}

export interface TrailRequest {
  type: 'trails';
  seq: number;
  /** The simulated clock now, Unix ms. */
  timeMs: number;
  /** Which way the clock runs: the streak trails behind the motion the visitor sees (backwards: the times after now). */
  dir: 1 | -1;
  plan: TrailPlan;
  latDeg: number;
  lonDeg: number;
  /** 1 = shown by the filters (the flags the screening uses), per catalogue index. */
  mask: Uint8Array;
}

export interface TrailStats {
  /** Objects shown by the filters. */
  shown: number;
  /** … whose height was worked out this time (the rest are known to be far below the horizon). */
  checked: number;
  /** Streaks sent: objects above the horizon, or with some of their streak still above it. */
  objects: number;
  points: number;
  /** SGP4 calls made this time (points kept from the last answer cost none). */
  sgp4: number;
  ms: number;
}

export interface TrailReply {
  type: 'trails';
  seq: number;
  /** Times in `info` are seconds from this (the request's timeMs). */
  baseMs: number;
  dir: 1 | -1;
  /** The latest time any streak reaches (ms): beyond it the streaks stop growing until the next answer. */
  endMs: number;
  /** Catalogue index of each streak, and how many points it has (they follow each other in `positions`). */
  objects: Uint32Array;
  counts: Uint16Array;
  /** x, y, z per point, in the Earth mesh's axes (scene units). */
  positions: Float32Array;
  /** Per point: seconds from baseMs; 1 sunlit, 0 in the Earth's shadow, −1 unknown (SGP4 failed); the streak's own span in seconds. */
  info: Float32Array;
  stats: TrailStats;
}

// ---------------------------------------------------------------- the streaks (run in the worker)

interface Frame {
  c: number; // cos and sin of the sidereal angle
  s: number;
  sun: Vec3; // unit vector to the Sun, inertial
}

/** One object's points kept between answers: slot = k mod RING, `keys` says which grid index a slot holds. */
interface Ring {
  keys: Float64Array;
  data: Float32Array; // x, y, z, lit per slot
}

const newRing = (): Ring => ({ keys: new Float64Array(RING).fill(NaN), data: new Float32Array(RING * 4) });

/**
 * Works out the streaks. Holds every object's elements (loaded once per catalogue), the points
 * of every streak it looked at last time (most of the next answer is the same points, so in a
 * steady run only the newest point of each streak costs an SGP4 call), and for each object far
 * below the horizon how long it is sure to stay there (riseRateDegS).
 */
export class TrailBuilder {
  private satrecs: (SatRec | null)[] = [];
  private rates = new Float32Array(0); // riseRateDegS of each object
  private stepMs = 0;
  private readonly frames = new Map<number, Frame>();
  private rings = new Map<number, Ring>();
  private drawn = new Set<number>(); // sent last time: always looked at again, until none of it is up
  private checkedAt = new Float64Array(0);
  private safeMs = new Float64Array(0); // 0: not known
  private scratch = newRing(); // the point an object is checked with before it has a ring of its own
  private eyeKey = '';
  private sgp4Calls = 0;

  load(records: OmmRecord[]): void {
    this.satrecs = records.map((record) => {
      try {
        return json2satrec(record as unknown as OMMJsonObject);
      } catch {
        return null; // a record SGP4 cannot use: never drawn
      }
    });
    this.rates = Float32Array.from(this.satrecs, (satrec) => (satrec ? riseRateDegS(satrec) : 1));
    this.rings.clear();
    this.drawn.clear();
    this.checkedAt = new Float64Array(this.satrecs.length);
    this.safeMs = new Float64Array(this.satrecs.length);
  }

  get count(): number {
    return this.satrecs.length;
  }

  /** The Earth's turn and the Sun at grid index k (shared by every object; kept while in use). */
  private frame(k: number): Frame {
    let frame = this.frames.get(k);
    if (!frame) {
      const t = k * this.stepMs;
      const gmst = gstime(julian(t));
      const s = sunPos(julian(t)).rsun;
      const length = Math.sqrt(s.x * s.x + s.y * s.y + s.z * s.z) || 1;
      frame = { c: Math.cos(gmst), s: Math.sin(gmst), sun: { x: s.x / length, y: s.y / length, z: s.z / length } };
      this.frames.set(k, frame);
    }
    return frame;
  }

  /** Point k of object i (worked out now, or kept from before): its slot in the ring. */
  private point(i: number, ring: Ring, k: number): number {
    const slot = ((k % RING) + RING) % RING;
    if (ring.keys[slot] === k) return slot;
    ring.keys[slot] = k;
    const satrec = this.satrecs[i]!;
    const frame = this.frame(k);
    this.sgp4Calls++;
    const p = sgp4(satrec, minutesSince(satrec, k * this.stepMs))?.position;
    if (!p || !Number.isFinite(p.x + p.y + p.z)) {
      ring.data.fill(0, slot * 4, slot * 4 + 3);
      ring.data[slot * 4 + 3] = -1;
      return slot;
    }
    toEarthMesh(p, frame.c, frame.s, ring.data, slot * 4);
    ring.data[slot * 4 + 3] = isSunlit(p, frame.sun) ? 1 : 0;
    return slot;
  }

  build(request: TrailRequest): TrailReply {
    const began = performance.now();
    this.sgp4Calls = 0;
    const { timeMs: t, dir, plan, mask } = request;
    const { spanMs, stepMs, leadMs } = plan;
    if (stepMs !== this.stepMs) {
      // A different grid: no point kept is on it.
      this.stepMs = stepMs;
      this.rings.clear();
      this.drawn.clear();
      this.frames.clear();
    }
    const eye = eyeAt(request.latDeg, request.lonDeg);
    const eyeKey = `${request.latDeg},${request.lonDeg}`;
    if (eyeKey !== this.eyeKey) {
      // Another place: what was known to be below the horizon is not any more.
      this.eyeKey = eyeKey;
      this.safeMs.fill(0);
      this.drawn.clear();
    }

    // The grid: the last point at or before now (in the direction the clock runs), back to the
    // tail of the longest streak, and ahead by the lead.
    const kHead = dir > 0 ? Math.floor(t / stepMs) : Math.ceil(t / stepMs);
    const backSteps = Math.ceil(spanMs / stepMs);
    // One step more than the lead: the head is up to a step behind the clock, and every answer
    // must reach at least `leadMs` past it (the page asks again only as that runs out).
    const aheadSteps = Math.ceil(leadMs / stepMs) + 1;
    const reachS = aheadSteps * stepMs / 1000; // how far ahead of the head a streak is worked out
    const capRad = CAP_DEG * RAD;

    const rings = new Map<number, Ring>();
    const drawn = new Set<number>();
    const objects: number[] = [];
    const counts: number[] = [];
    const starts: number[] = []; // first grid index of each streak
    const spans: number[] = []; // seconds
    let total = 0, shown = 0, checked = 0;
    for (let i = 0; i < this.satrecs.length; i++) {
      if (!mask[i] || !this.satrecs[i]) continue;
      shown++;
      const wasDrawn = this.drawn.has(i);
      if (!wasDrawn && this.safeMs[i] > 0 && Math.abs(t - this.checkedAt[i]) < this.safeMs[i]) continue; // sure to be below
      const rate = this.rates[i];

      // ---- is it (nearly) up? The head point answers it, and is the streak's first point if so.
      let ring = this.rings.get(i);
      const own = !!ring;
      if (!ring) {
        ring = this.scratch;
        ring.keys.fill(NaN);
      }
      let previous = this.point(i, ring, kHead);
      const d = ring.data;
      if (d[previous * 4 + 3] < 0) {
        // No position (SGP4 has given up on it: re-entered): look again in ten minutes.
        this.checkedAt[i] = t;
        this.safeMs[i] = 600000;
        continue;
      }
      let maxSin = sinElevation(eye, d[previous * 4], d[previous * 4 + 1], d[previous * 4 + 2]);
      if (!wasDrawn) {
        checked++;
        // Anything that could be up before the streak's lead runs out is looked at.
        const marginDeg = Math.min(30, 0.5 + rate * reachS);
        if (maxSin < Math.sin(-marginDeg * RAD)) {
          this.checkedAt[i] = t;
          this.safeMs[i] = Math.max(1, ((-Math.asin(Math.max(-1, maxSin)) / RAD - marginDeg) / rate) * 1000);
          continue;
        }
      }
      if (!own) this.scratch = newRing(); // it keeps the scratch ring as its own

      // ---- its streak: back from the head until CAP_DEG of sky or the span, then ahead by the lead.
      // An object new to the list whose head is below the horizon can only be rising (had any of
      // it been up lately it would have been drawn last time), so its past is not worked out: what
      // matters is whether the lead brings it up.
      let first = kHead;
      let swept = 0;
      let spanS = spanMs / 1000;
      const back = wasDrawn || maxSin > 0 ? backSteps : 0;
      for (let n = 1; n <= back; n++) {
        const k = kHead - dir * n;
        const slot = this.point(i, ring, k);
        if (d[slot * 4 + 3] < 0) break; // a gap: the streak ends there
        first = k;
        const pa = previous * 4, pb = slot * 4;
        maxSin = Math.max(maxSin, sinElevation(eye, d[pb], d[pb + 1], d[pb + 2]));
        const step = angleSeen(eye, d[pa], d[pa + 1], d[pa + 2], d[pb], d[pb + 1], d[pb + 2]);
        if (swept + step >= capRad) {
          // The cap is reached between these two points: the streak's span ends there.
          const share = step > 0 ? (capRad - swept) / step : 0;
          spanS = Math.min(spanS, Math.abs(t - (kHead - dir * (n - 1 + share)) * stepMs) / 1000);
          break;
        }
        swept += step;
        previous = slot;
      }
      let last = kHead;
      for (let n = 1; n <= aheadSteps; n++) {
        const k = kHead + dir * n;
        const slot = this.point(i, ring, k);
        if (d[slot * 4 + 3] < 0) break;
        last = k;
        maxSin = Math.max(maxSin, sinElevation(eye, d[slot * 4], d[slot * 4 + 1], d[slot * 4 + 2]));
      }
      rings.set(i, ring); // its points are kept for the next answer, drawn or not
      if (maxSin <= 0) {
        // Nothing of it above the horizon from its tail to its lead: not drawn, and not looked
        // at again until it could be up.
        this.checkedAt[i] = t;
        this.safeMs[i] = Math.max(1, ((-Math.asin(Math.max(-1, maxSin)) / RAD) / rate) * 1000);
        continue;
      }
      drawn.add(i);
      const count = Math.abs(last - first) + 1;
      objects.push(i);
      counts.push(count);
      starts.push(Math.min(first, last));
      spans.push(spanS);
      total += count;
    }
    this.rings = rings;
    this.drawn = drawn;
    // Frames are shared by every object: keep only those still on the grid.
    const kLo = kHead - backSteps - aheadSteps - 1, kHi = kHead + backSteps + aheadSteps + 1;
    for (const k of this.frames.keys()) if (k < kLo || k > kHi) this.frames.delete(k);

    // ---- pack the answer: points in time order, each with its time, light and its streak's span
    const positions = new Float32Array(total * 3);
    const info = new Float32Array(total * 3);
    let w = 0;
    for (let n = 0; n < objects.length; n++) {
      const data = rings.get(objects[n])!.data;
      for (let j = 0; j < counts[n]; j++) {
        const k = starts[n] + j;
        const slot = ((k % RING) + RING) % RING;
        positions[w * 3] = data[slot * 4];
        positions[w * 3 + 1] = data[slot * 4 + 1];
        positions[w * 3 + 2] = data[slot * 4 + 2];
        info[w * 3] = (k * stepMs - t) / 1000;
        info[w * 3 + 1] = data[slot * 4 + 3];
        info[w * 3 + 2] = spans[n];
        w++;
      }
    }
    const endMs = (kHead + dir * aheadSteps) * stepMs;
    return {
      type: 'trails', seq: request.seq, baseMs: t, dir, endMs,
      objects: Uint32Array.from(objects), counts: Uint16Array.from(counts), positions, info,
      stats: { shown, checked, objects: objects.length, points: total, sgp4: this.sgp4Calls, ms: performance.now() - began },
    };
  }
}

/** The angle between two points as seen from the eye (radians). */
function angleSeen(eye: Eye, ax: number, ay: number, az: number, bx: number, by: number, bz: number): number {
  const ux = ax - eye.x, uy = ay - eye.y, uz = az - eye.z;
  const vx = bx - eye.x, vy = by - eye.y, vz = bz - eye.z;
  const length = Math.sqrt((ux * ux + uy * uy + uz * uz) * (vx * vx + vy * vy + vz * vz));
  if (length <= 0) return 0;
  return Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy + uz * vz) / length)));
}

// ---------------------------------------------------------------- the selected object's pass (main thread)

/** One object's pass across the sky, from rise to set, in the Earth mesh's axes. */
export interface PassArc {
  riseMs: number;
  peakMs: number;
  setMs: number;
  peakElDeg: number;
  /** Sample times (ms), and x, y, z per sample. */
  times: Float64Array;
  positions: Float32Array;
  /** 1 sunlit, 0 in the Earth's shadow, per sample. */
  lit: Uint8Array;
}

/** Longest stretch searched for a rise or a set (a pass of a high orbit lasts hours; a geostationary satellite never sets). */
const PASS_SEARCH_H = 12;

/**
 * The pass the object is on at `timeMs`, or else the next one within 12 hours; null if it is
 * not up and does not rise within that time, or if it never sets (geostationary: its streak is
 * all there is). Rise and set are where `findPasses` (data/ephemeris.ts) puts them, so the times
 * agree with the card's Passes tab. A few milliseconds of SGP4 for one object, once a pass.
 */
export function passArc(satrec: SatRec, observer: Observer, timeMs: number): PassArc | null {
  const elevation = (t: number): number => lookAngles(satrec, t, observer)?.elDeg ?? -90;
  const STEP = 20000;
  const edge = (lo: number, hi: number): number => {
    // the elevation changes sign between lo and hi: bisect to a quarter of a second
    const upAtHi = elevation(hi) > 0;
    while (Math.abs(hi - lo) > 250) {
      const mid = (lo + hi) / 2;
      if ((elevation(mid) > 0) === upAtHi) hi = mid;
      else lo = mid;
    }
    return (lo + hi) / 2;
  };
  let riseMs: number, setMs: number;
  if (elevation(timeMs) > 0) {
    // Up now: find where this pass began and where it ends.
    const limit = PASS_SEARCH_H * 3.6e6;
    let t = timeMs;
    while (elevation(t - STEP) > 0 && timeMs - t < limit) t -= STEP;
    if (timeMs - t >= limit) return null; // up all the time: no pass to draw
    riseMs = edge(t - STEP, t);
    t = timeMs;
    while (elevation(t + STEP) > 0 && t - timeMs < limit) t += STEP;
    if (t - timeMs >= limit) return null;
    setMs = edge(t + STEP, t);
  } else {
    const next = findPasses(satrec, observer, timeMs, PASS_SEARCH_H, 1)[0];
    if (!next) return null;
    riseMs = next.startMs;
    setMs = next.endMs;
  }
  // Samples: about every 10 s (a low pass: 60 or so), at least 32, at most 360 (a pass of hours).
  const count = Math.max(32, Math.min(360, Math.ceil((setMs - riseMs) / 10000) + 1));
  const times = new Float64Array(count);
  const positions = new Float32Array(count * 3);
  const lit = new Uint8Array(count);
  const sun = sunDirection((riseMs + setMs) / 2); // moves less than a degree in a pass of hours
  let peakMs = riseMs, peakEl = -90, valid = 0;
  for (let n = 0; n < count; n++) {
    const t = riseMs + ((setMs - riseMs) * n) / (count - 1);
    const state = stateAt(satrec, t);
    if (!state) continue;
    const gmst = gstime(julian(t));
    times[valid] = t;
    toEarthMesh(state.position, Math.cos(gmst), Math.sin(gmst), positions, valid * 3);
    lit[valid] = isSunlit(state.position, sun) ? 1 : 0;
    const el = lookAngles(satrec, t, observer)?.elDeg ?? -90;
    if (el > peakEl) {
      peakEl = el;
      peakMs = t;
    }
    valid++;
  }
  if (valid < 2) return null;
  return {
    riseMs, peakMs, setMs, peakElDeg: peakEl,
    times: times.slice(0, valid), positions: positions.slice(0, valid * 3), lit: lit.slice(0, valid),
  };
}

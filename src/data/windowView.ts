/**
 * A launch window in the picture: the maths (features/windowView.ts draws it, features/
 * launchWindows.ts offers it beside a screened window, scripts/check-window-view.mjs checks it).
 *
 * THE FACT IT RESTS ON. The modelled climb (data/ascent.ts) is the same for every lift-off time
 * of a window: the pad, the direction of flight and the profile do not depend on the time (the
 * inclination comes from the orbit or the plan, the azimuth from the inclination and the pad's
 * latitude). The time enters `planAscent` in ONE place: the sidereal angle that puts the pad in
 * the inertial frame at lift-off, θ = GMST(lift-off) + longitude, and GMST grows linearly
 * (360.98564736629° a day). So, writing R(α) for a turn about the Earth's axis:
 *   - in EARTH-FIXED coordinates every lift-off time flies exactly the same path, only later:
 *     x_E'(t + Δ) = x_E(t). Seen from the ground, the whole window is ONE arc across the sky,
 *     and the window shows as TIME along it;
 *   - in INERTIAL coordinates, among everything else in orbit, the path of a lift-off Δ later is
 *     the same path turned about the axis: x_I'(t + Δ) = R(ω Δ) x_I(t), ω = 0.25° a minute. That
 *     is why some minutes are closed and others not, and why the Earth views draw a fan.
 * The check proves both to millimetres (the globe turns by satellite.js's GMST, whose extra terms
 * differ from ascent.ts's linear one by a fraction of an arcsecond and change by far less across
 * a window). If planAscent ever comes to depend on the date in another way (a time-dependent
 * profile, a moving pad), this file's sky arc is still right for the chosen minute, but the words
 * "every minute crosses this sky the same way" would not be: the check would fail first.
 *
 * Pure arithmetic (no DOM, no three.js): Node runs it in the check.
 */

import { gstime } from 'satellite.js';
import { ascentState, planAscent, type Ascent } from './ascent.ts';
import type { Launch } from './launches.ts';
import { sinElevation, toEarthMesh, type Eye } from './skyPaths.ts';

const MU = 398600.4418; // km³/s²
const R_KM = 6371; // the climb's sphere (data/ascent.ts)
const RAD = Math.PI / 180;
/** The rate of ascent.ts's GMST: 360.98564736629° a day, in radians a second (0.25° a minute). */
export const SIDEREAL_RATE = (360.98564736629 * RAD) / 86400;
/** At most this many lift-off times are drawn as lines at the Earth. */
export const MAX_LINES = 48;
/**
 * Anything lower than this is drawn at this height, as features/ascent.ts draws the rocket: the
 * sharp ground tiles are patches lifted 3–8 km over the globe and would hide the foot of the climb.
 */
const GROUND_KM = 8;

const julian = (ms: number): number => ms / 86400000 + 2440587.5;

/** The modelled climb for one lift-off time of a window (`launch.netMs` is replaced), or null. */
export function climbAt(launch: Launch, liftoffMs: number): Ascent | null {
  return planAscent({ ...launch, netMs: liftoffMs, precision: 'exact' });
}

/** One revolution of the climb's first orbit, seconds. */
export function periodS(ascent: Ascent): number {
  const r = R_KM + ascent.insertionKm;
  return 2 * Math.PI * Math.sqrt((r * r * r) / MU);
}

/**
 * Which lift-off times of a window to draw as lines: the chosen one, the first and last of every
 * open and every closed run (so no run is missed and each edge is exact), and the rest of the
 * `max` spread evenly. When the runs alone are more than `max`, they are thinned evenly (the chosen
 * minute always kept). Sorted, no repeats.
 */
export function pickMinutes(blocked: ArrayLike<number>, chosen: number, max = MAX_LINES): number[] {
  const n = blocked.length;
  if (n === 0) return [];
  if (n <= max) return Array.from({ length: n }, (_, c) => c);
  const edges: number[] = [];
  for (let c = 0; c < n; c++) {
    const startsRun = c === 0 || !!blocked[c] !== !!blocked[c - 1];
    const endsRun = c === n - 1 || !!blocked[c] !== !!blocked[c + 1];
    if (startsRun || endsRun) edges.push(c);
  }
  const kept = new Set<number>();
  if (chosen >= 0 && chosen < n) kept.add(chosen);
  if (edges.length + kept.size <= max) for (const c of edges) kept.add(c);
  else {
    const room = max - kept.size;
    for (let k = 0; k < room; k++) kept.add(edges[Math.round((k * (edges.length - 1)) / Math.max(1, room - 1))]);
  }
  // The rest of the lines evenly over the window, each at the free minute nearest its place.
  const room = max - kept.size;
  for (let k = 0; k < room; k++) {
    const want = Math.round(((k + 0.5) * (n - 1)) / room);
    for (let d = 0; d < n; d++) {
      const c = [want - d, want + d].find((x) => x >= 0 && x < n && !kept.has(x));
      if (c !== undefined) {
        kept.add(c);
        break;
      }
    }
  }
  return [...kept].sort((a, b) => a - b);
}

/** A position at least GROUND_KM above the globe (inertial km, in place). */
function lift(p: [number, number, number]): [number, number, number] {
  const r = Math.hypot(p[0], p[1], p[2]);
  if (r === 0 || r >= R_KM + GROUND_KM) return p;
  const k = (R_KM + GROUND_KM) / r;
  return [p[0] * k, p[1] * k, p[2] * k];
}

/**
 * The path of one lift-off time in the INERTIAL frame (km, for app.eciGroup), from the pad to
 * `endS` seconds after lift-off: the climb densely (every ~6 s), the coast every 30 s.
 */
export function inertialPath(ascent: Ascent, endS: number): Float32Array {
  const climb = 90;
  const coast = Math.max(2, Math.ceil(Math.max(0, endS - ascent.burnS) / 30));
  const out = new Float32Array((climb + coast + 1) * 3);
  let w = 0;
  const put = (s: number): void => {
    out.set(lift(ascentState(ascent, ascent.liftoffMs + s * 1000).pos), w);
    w += 3;
  };
  for (let k = 0; k < climb; k++) put((ascent.burnS * k) / climb);
  for (let k = 0; k <= coast; k++) put(ascent.burnS + ((endS - ascent.burnS) * k) / coast);
  return out;
}

/** Where the climb is at `tMs`, in the Earth mesh's axes (scene units: what `globe.earth`'s children use). */
export function meshAt(ascent: Ascent, tMs: number, out: Float32Array | Float64Array, at: number): void {
  const [x, y, z] = ascentState(ascent, tMs).pos;
  const g = gstime(julian(tMs));
  toEarthMesh({ x, y, z }, Math.cos(g), Math.sin(g), out, at);
}

/** Azimuth (from north, through east) and elevation, degrees, of a point in the mesh's axes seen from the eye. */
export function lookFromEye(eye: Eye, x: number, y: number, z: number): { azDeg: number; elDeg: number } {
  const dx = x - eye.x, dy = y - eye.y, dz = z - eye.z;
  const length = Math.hypot(dx, dy, dz) || 1;
  // North: the Earth's axis (+Y in the mesh's axes) made level; east = north × up.
  let nx = -eye.uy * eye.ux, ny = 1 - eye.uy * eye.uy, nz = -eye.uy * eye.uz;
  const nl = Math.hypot(nx, ny, nz) || 1;
  nx /= nl;
  ny /= nl;
  nz /= nl;
  const ex = ny * eye.uz - nz * eye.uy, ey = nz * eye.ux - nx * eye.uz, ez = nx * eye.uy - ny * eye.ux;
  const north = dx * nx + dy * ny + dz * nz, east = dx * ex + dy * ey + dz * ez, up = dx * eye.ux + dy * eye.uy + dz * eye.uz;
  return { azDeg: ((Math.atan2(east, north) / RAD) + 360) % 360, elDeg: Math.asin(Math.max(-1, Math.min(1, up / length))) / RAD };
}

/** The climb's arc across the sky of one ground station, for one lift-off time. */
export interface SkyClimb {
  liftoffMs: number;
  /** When it comes above the horizon, is highest, and goes below it again (Unix ms). */
  appearMs: number;
  peakMs: number;
  leaveMs: number;
  peakElDeg: number;
  /** When the engine stops, if that happens while it is in this sky; else null. */
  engineOffMs: number | null;
  /** Sample times and x, y, z per sample, in the Earth mesh's axes, from appearance to leaving. */
  times: Float64Array;
  positions: Float32Array;
  /** Small ticks across the path at every whole minute after lift-off (pairs of points, mesh axes). */
  ticks: Float32Array;
}

/** Half the length of a tick, as an angle in the sky (as the satellite passes' ticks). */
const TICK_DEG = 0.45;

/**
 * The first stretch of the climb (from lift-off to `endS`, by default the burn and one revolution)
 * that is above the horizon of `eye`, or null if none is. The edges are where the elevation crosses
 * zero (found to a twentieth of a second). Seen from the ground every lift-off time of a window
 * draws this same arc (see the top of this file); only the times change.
 */
export function skyClimb(ascent: Ascent, eye: Eye, endS = ascent.burnS + periodS(ascent)): SkyClimb | null {
  const L = ascent.liftoffMs;
  const p = new Float64Array(3);
  const sinEl = (s: number): number => {
    meshAt(ascent, L + s * 1000, p, 0);
    return sinElevation(eye, p[0], p[1], p[2]);
  };
  const edge = (below: number, above: number): number => {
    // sinEl(below) ≤ 0 < sinEl(above), either order in time
    while (Math.abs(above - below) > 0.05) {
      const mid = (below + above) / 2;
      if (sinEl(mid) > 0) above = mid;
      else below = mid;
    }
    return (below + above) / 2;
  };
  const STEP = 5;
  let s = 0;
  let up = sinEl(0) > 0;
  let appearS = 0;
  if (!up) {
    while (s < endS && !(sinEl(s + STEP) > 0)) s += STEP;
    if (s >= endS) return null;
    appearS = edge(s, s + STEP);
    s += STEP;
    up = true;
  }
  while (s < endS && sinEl(s + STEP) > 0) s += STEP;
  const leaveS = s >= endS ? endS : edge(s + STEP, s);
  if (leaveS - appearS < 1) return null;

  // Samples: about every 3 s (a low climb across a sky: a hundred or so), at least 48, at most 400.
  const count = Math.max(48, Math.min(400, Math.ceil((leaveS - appearS) / 3) + 1));
  const times = new Float64Array(count);
  const positions = new Float32Array(count * 3);
  let peakS = appearS, peakSin = -2;
  for (let k = 0; k < count; k++) {
    const t = appearS + ((leaveS - appearS) * k) / (count - 1);
    times[k] = L + t * 1000;
    meshAt(ascent, times[k], positions, k * 3);
    const value = sinElevation(eye, positions[k * 3], positions[k * 3 + 1], positions[k * 3 + 2]);
    if (value > peakSin) {
      peakSin = value;
      peakS = t;
    }
  }
  // The highest point to a tenth of a second (golden section about the best sample).
  const h = (leaveS - appearS) / (count - 1);
  let a = Math.max(appearS, peakS - h), b = Math.min(leaveS, peakS + h);
  const g = (Math.sqrt(5) - 1) / 2;
  while (b - a > 0.1) {
    const c = b - g * (b - a), d = a + g * (b - a);
    if (sinEl(c) > sinEl(d)) b = d;
    else a = c;
  }
  peakS = (a + b) / 2;
  const peakEl = Math.asin(Math.max(-1, Math.min(1, sinEl(peakS)))) / RAD;

  // Ticks: across the path (and across the line of sight) at each whole minute after lift-off.
  const ticks: number[] = [];
  const q = new Float64Array(3);
  for (let m = Math.ceil(appearS / 60); m * 60 <= leaveS; m++) {
    meshAt(ascent, L + m * 60000, p, 0);
    meshAt(ascent, L + m * 60000 + 1000, q, 0);
    const sx = p[0] - eye.x, sy = p[1] - eye.y, sz = p[2] - eye.z;
    const range = Math.hypot(sx, sy, sz) || 1;
    const lx = sx / range, ly = sy / range, lz = sz / range;
    let ax = q[0] - p[0], ay = q[1] - p[1], az = q[2] - p[2];
    const along = ax * lx + ay * ly + az * lz;
    ax -= along * lx;
    ay -= along * ly;
    az -= along * lz;
    // side = along × sight, the tick's direction
    let wx = ay * lz - az * ly, wy = az * lx - ax * lz, wz = ax * ly - ay * lx;
    const wl = Math.hypot(wx, wy, wz);
    if (!(wl > 0)) continue;
    const half = range * Math.tan(TICK_DEG * RAD);
    wx *= half / wl;
    wy *= half / wl;
    wz *= half / wl;
    ticks.push(p[0] + wx, p[1] + wy, p[2] + wz, p[0] - wx, p[1] - wy, p[2] - wz);
  }

  const engineOffMs = ascent.burnS > appearS && ascent.burnS < leaveS ? L + ascent.burnS * 1000 : null;
  return {
    liftoffMs: L, appearMs: L + appearS * 1000, peakMs: L + peakS * 1000, leaveMs: L + leaveS * 1000, peakElDeg: peakEl,
    engineOffMs, times, positions, ticks: Float32Array.from(ticks),
  };
}

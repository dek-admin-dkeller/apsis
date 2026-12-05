/**
 * The geometry of the solar-system view: where each body is drawn, how big, and where its
 * orbit line runs. Pure maths (no DOM, no three.js), so that scripts/check-scale.mjs can prove
 * in Node what render/space/spaceView.ts puts on screen.
 *
 * THE RULE: the solar system is drawn at TRUE SCALE. One scene unit is 1,000 km everywhere on
 * it (`MAP_UNITS_PER_KM`, the tracker's own scale), distance from the Sun is not squeezed, every
 * body has its true radius and every moon its true place about its planet. An astronomy
 * professor reviewing Apsis for a planetarium (6 Dec 2026) pointed out that the earlier drawing
 * (distance squeezed by a logarithm, bodies at invented sizes, moons "beside" their planets)
 * showed proportions that were not the solar system's; the positions underneath were always
 * JPL-accurate. At true scale the planets are far smaller than a pixel from any view that holds
 * more than one of them, which is what the constant-size markers in spaceView.ts are for: the
 * marker is what is seen and clicked, and no body is ever drawn larger than it is.
 *
 * THE ONE EXCEPTION is asked for by the visitor: "Body size: Enlarged (not to scale)" in Layers.
 * It follows WorldWide Telescope's scheme with one factor s (`ENLARGE`): planets and dwarf
 * planets are drawn 1 + 3(s − 1) times their size, the Sun and the moons 1 + 0.3(s − 1) times
 * (a Sun enlarged like a planet would swallow Mercury's orbit, and moons enlarged like planets
 * swallow each other), and each moon is pushed outward from its planet by exactly what the two
 * of them grew, so the gap between their surfaces is the true one and a moon can never be
 * inside its planet. Distances between the Sun and the planets stay true in both modes, and
 * every enlarged body's name says by how much ("Jupiter ×300").
 *
 * Positions are ICRF kilometres like everything in src/space; the view turns them into its own
 * axes with a rigid rotation, which changes no length.
 */

import { BODIES } from './bodies.ts';
import { bodyPosition, bodyRelative } from './ephem.ts';
import { PLANET_SERIES, SERIES_SPAN_DAYS } from './planetSeries.ts';
import type { Body, BodyId, Vec } from './types.ts';

/** Scene units per kilometre on the solar system: 1 unit = 1,000 km, as in the tracker. */
export const MAP_UNITS_PER_KM = 0.001;

/** The one factor of the enlarged mode: planets come out exactly 300 times their size. */
export const ENLARGE = 302 / 3;

/**
 * Where the view puts its near plane: this share of the distance from the camera to the nearest
 * surface (spaceView.ts, tuneDepth, which says why a tenth). A step of the 24-bit depth buffer
 * at distance z is then z² / (near × 2²⁴): `depthStep`.
 */
export const NEAR_SHARE = 0.1;

/** The smallest difference in distance the depth buffer can tell apart at distance `z`, in the units of `z` and `near`. */
export function depthStep(z: number, near: number): number {
  return (z * z) / (near * 2 ** 24);
}

const DAY_MS = 86400000;
/** 2000-01-01 12:00 UTC, the middle of the years the planets' series cover (ephem.ts). */
const J2000_MS = 946728000000;

/** How many times its true size a body is drawn (1 unless the visitor chose "Enlarged"). */
export function sizeFactor(body: Body, enlarged: boolean): number {
  if (!enlarged) return 1;
  return body.kind === 'planet' || body.kind === 'dwarf' ? 1 + 3 * (ENLARGE - 1) : 1 + 0.3 * (ENLARGE - 1);
}

/** The radius a body is drawn with, km. */
export function drawnRadiusKm(body: Body, enlarged: boolean): number {
  return body.radiusKm * sizeFactor(body, enlarged);
}

/**
 * How much further from its planet's centre a moon is drawn, km: nothing at true scale; in the
 * enlarged mode, what the planet's radius and the moon's own radius grew by, so that the gap
 * between the two surfaces stays the true one.
 */
export function moonPushKm(moon: Body, enlarged: boolean): number {
  if (!enlarged || !moon.parent || moon.parent === 'sun') return 0;
  const planet = BODIES[moon.parent];
  return drawnRadiusKm(planet, true) - planet.radiusKm + drawnRadiusKm(moon, true) - moon.radiusKm;
}

/** Where a body is drawn relative to what it circles (a planet: the Sun; a moon: its planet), km. */
export function drawnOffsetKm(id: BodyId, tMs: number, enlarged: boolean, out: Vec = [0, 0, 0]): Vec {
  const body = BODIES[id];
  if (!body.parent) {
    out[0] = out[1] = out[2] = 0;
    return out;
  }
  if (body.parent === 'sun') return bodyPosition(id, tMs, out);
  bodyRelative(id, body.parent, tMs, out);
  const push = moonPushKm(body, enlarged);
  if (push > 0) {
    const r = Math.hypot(out[0], out[1], out[2]) || 1;
    const k = 1 + push / r;
    out[0] *= k;
    out[1] *= k;
    out[2] *= k;
  }
  return out;
}

/** Where a body is drawn: kilometres from the Sun's centre. */
export function drawnPositionKm(id: BodyId, tMs: number, enlarged: boolean, out: Vec = [0, 0, 0]): Vec {
  drawnOffsetKm(id, tMs, enlarged, out);
  const parent = BODIES[id].parent;
  if (parent && parent !== 'sun') {
    const p = bodyPosition(parent, tMs);
    out[0] += p[0];
    out[1] += p[1];
    out[2] += p[2];
  }
  return out;
}

// ---- orbit lines ---------------------------------------------------------------------------------

/** Points along one trip round: more for a planet (its line is seen from much closer, in proportion). */
export const ORBIT_POINTS = { planet: 720, moon: 240 } as const;

/** How finely a trip is looked over first, to learn where the body turns quickly (see orbitLine). */
const SURVEY_POINTS = 360;

export interface OrbitLine {
  /** The moment of each point, ms, rising. */
  times: Float64Array;
  /** x, y, z of each point: km from what the body circles, exactly where the body is drawn at that moment. */
  points: Float64Array;
}

/**
 * One trip round, sampled from the ephemeris itself with no squeeze: half a period back from
 * `tMs` to half a period on, so the body is in the middle of the stretch that was computed and
 * the place where the line closes (an orbit does not quite repeat) is on the far side from it.
 *
 * The points are spread evenly in ANGLE as seen from what the body circles, not in time. A line
 * between two points is a straight chord, and how far a chord cuts inside the curve goes with
 * the square of the angle it spans. A body on a long orbit sweeps most of its angle in a small
 * part of its period (Nereid, eccentricity 0.75, turns ten times faster at its nearest than on
 * average): evenly in time, its line cut 13,000 km inside the true path there. Evenly in angle,
 * every chord of every line spans the same 0.5° (planets) or 1.5° (moons), and none passes
 * further inside than about 1/100,000 (planets) or 1/10,000 (moons) of the body's distance
 * (four times that at the far end of Nereid's orbit). scripts/check-scale.mjs measures it.
 *
 * One more care, for Neptune: the planets come from a long series for 1900–2100 and from a
 * simpler table outside those years (ephem.ts), and the two differ by some 850,000 km for
 * Neptune where they meet. A trip of Neptune's centred on today reaches past 2100, and the line
 * would have a step in it there. So while the clock is inside those years the trip is moved to
 * lie wholly inside them too; the body is then not in the middle of it, but still well within.
 */
export function orbitLine(id: BodyId, tMs: number, enlarged: boolean, count: number = BODIES[id].parent === 'sun' ? ORBIT_POINTS.planet : ORBIT_POINTS.moon): OrbitLine {
  const period = BODIES[id].periodDays * DAY_MS;
  let t0Ms = tMs - period / 2;
  const seriesMs = SERIES_SPAN_DAYS * DAY_MS;
  if (PLANET_SERIES[id] && period < 2 * seriesMs && Math.abs(tMs - J2000_MS) < seriesMs) t0Ms = Math.min(Math.max(t0Ms, J2000_MS - seriesMs), J2000_MS + seriesMs - period);
  const v: Vec = [0, 0, 0];
  // First a look over the trip at even times: how much angle has gone by at each.
  const turned = new Float64Array(SURVEY_POINTS + 1);
  let px = 0, py = 0, pz = 0;
  for (let i = 0; i <= SURVEY_POINTS; i++) {
    drawnOffsetKm(id, t0Ms + (period * i) / SURVEY_POINTS, false, v);
    if (i > 0) {
      const cx = py * v[2] - pz * v[1], cy = pz * v[0] - px * v[2], cz = px * v[1] - py * v[0];
      turned[i] = turned[i - 1] + Math.atan2(Math.hypot(cx, cy, cz), px * v[0] + py * v[1] + pz * v[2]);
    }
    px = v[0];
    py = v[1];
    pz = v[2];
  }
  // Then the moments at which equal shares of that angle have gone by, and the body's place at each.
  const total = turned[SURVEY_POINTS];
  const times = new Float64Array(count), points = new Float64Array(count * 3);
  let k = 0;
  for (let i = 0; i < count; i++) {
    const want = (total * i) / count;
    while (k < SURVEY_POINTS - 1 && turned[k + 1] < want) k++;
    const span = turned[k + 1] - turned[k];
    const part = span > 0 ? Math.min(1, Math.max(0, (want - turned[k]) / span)) : 0;
    times[i] = t0Ms + (period * (k + part)) / SURVEY_POINTS;
    points.set(drawnOffsetKm(id, times[i], enlarged, v), i * 3);
  }
  return { times, points };
}

/**
 * Which stretch of a line the body is on at `tMs`: the index k of the point just behind it (the
 * body is between points k and k + 1), or −1 once the clock has left the sampled trip.
 *
 * The view puts one more point INTO the line there, at the body's own position, every frame:
 * between two samples the line is a straight chord, and half a degree of Neptune's orbit is a
 * chord that passes 43,000 km (nearly two Neptunes) inside the true curve. With the extra point
 * the line always runs through the centre of its body however close the camera comes, and
 * within a few body radii of it stays within a few kilometres of the true path.
 */
export function orbitStretch(line: OrbitLine, tMs: number): number {
  const times = line.times, count = times.length;
  if (count < 2 || tMs < times[0] || tMs >= times[count - 1]) return -1;
  let low = 0, high = count - 1; // times[low] ≤ tMs < times[high]
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if (times[mid] <= tMs) low = mid;
    else high = mid;
  }
  return low;
}

/**
 * More points for the stretch of line the body is on, when the camera is beside the body: at
 * 4, 16, 64 … radii along the path either way (`THREAD_STEPS` of them), each on the true path.
 * Two reasons. The line then bends with the orbit right where it is being looked at, instead of
 * leaving the body as one straight piece up to 39 million km long. And no graphics card is
 * asked to draw a piece that long from a camera a hundred thousand km from one end of it:
 * cutting such a piece to the screen is done in 32-bit numbers, and one renderer tried dropped
 * the half of Neptune's orbit that ran past the camera.
 */
export const THREAD_STEPS = 8;

/** How far along the path from the body the j-th extra point is (j from 1), in the units of `radius`. */
export function threadReach(radius: number, j: number): number {
  return radius * 4 ** j;
}

/**
 * How badly a line fails to close, as a share of the body's distance: an orbit is not a closed
 * curve (the Sun pulls the Moon's about, so that after one trip it is 2 % of its distance from
 * where it began; the planets' barely move). The view closes a line that meets itself and lets
 * one that does not fade out towards its two ends, half a trip from the body, sooner than draw
 * a step that is not there.
 */
export function orbitJoin(line: OrbitLine): number {
  const p = line.points, n = p.length / 3 - 1;
  if (n < 2) return 0;
  const step = Math.hypot(p[3] - p[0], p[4] - p[1], p[5] - p[2]);
  const ends = Math.hypot(p[n * 3] - p[0], p[n * 3 + 1] - p[1], p[n * 3 + 2] - p[2]);
  return Math.abs(ends - step) / (Math.hypot(p[0], p[1], p[2]) || 1);
}

/** How long a line stays good: a quarter of a trip either way keeps the body well inside the sampled stretch. */
export function orbitGoodMs(id: BodyId): number {
  return (BODIES[id].periodDays * DAY_MS) / 4;
}

// ---- moving the camera a long way ------------------------------------------------------------------

/**
 * The smooth and efficient way to move a view that both pans and zooms (van Wijk and Nuij,
 * "Smooth and efficient zooming and panning", 2003): zoom out, travel, zoom back in, as one
 * curve. `u1` is how far the point looked at has to move, `w0` and `w1` the width of the view at
 * the start and the end (the camera's distance from what it looks at stands in for it), `rho`
 * how eagerly it zooms out (their √2). The result: `length`, the length of the path in the
 * units they measure it in (use it to decide how long the move should take), and `at(f)`, for
 * f from 0 to 1 along the path: `pan`, the share of u1 covered, and `width`.
 */
export function zoomPath(u1: number, w0: number, w1: number, rho = Math.SQRT2): { length: number; at(f: number): { pan: number; width: number } } {
  const safe0 = Math.max(w0, 1e-12), safe1 = Math.max(w1, 1e-12);
  // Hardly any travel: a plain zoom, the width changing by equal ratios in equal times.
  if (u1 < 1e-9 * Math.max(safe0, safe1)) {
    const span = Math.log(safe1 / safe0);
    return { length: Math.abs(span) / rho, at: (f) => ({ pan: f, width: safe0 * Math.exp(span * f) }) };
  }
  const rho2 = rho * rho;
  const b0 = (safe1 * safe1 - safe0 * safe0 + rho2 * rho2 * u1 * u1) / (2 * safe0 * rho2 * u1);
  const b1 = (safe1 * safe1 - safe0 * safe0 - rho2 * rho2 * u1 * u1) / (2 * safe1 * rho2 * u1);
  // (ln(−b + √(b² + 1)) is −asinh(b); written this way it keeps its digits when b is huge.)
  const r0 = -Math.asinh(b0), r1 = -Math.asinh(b1);
  const length = (r1 - r0) / rho;
  const cosh0 = Math.cosh(r0), sinh0 = Math.sinh(r0);
  return {
    length,
    at: (f) => {
      const s = Math.min(1, Math.max(0, f)) * length;
      const u = (safe0 / rho2) * (cosh0 * Math.tanh(rho * s + r0) - sinh0);
      return { pan: Math.min(1, Math.max(0, u / u1)), width: (safe0 * cosh0) / Math.cosh(rho * s + r0) };
    },
  };
}

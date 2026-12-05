/**
 * The star catalogue, the constellations and the turn of the sky with the years: pure maths
 * and file reading, no three.js and no DOM, so Node can import it (scripts/check-sky.mjs is
 * the evidence for everything here).
 *
 * The files (made by scripts/build-sky.py, which documents their layout and their sources):
 *   public/data/stars.bin            every star to V 7.0 from the HYG database (Hipparcos
 *                                    positions and motions, V, B−V), brightest first
 *   public/data/starnames.json       IAU proper names and Bayer / Flamsteed letters
 *   public/data/constellations.json  the 88 IAU figures as chains of Hipparcos numbers, and
 *                                    the IAU boundaries as edges of the B1875.0 grid
 *
 * Frames. A catalogue position is a unit vector in the equator and equinox of J2000 (the ICRF
 * to a few hundredths of an arcsecond), x → the equinox, z → the pole: the frame of the views
 * beyond Earth orbit (space/types.ts). The tracker's frame is the equator OF DATE (SGP4's
 * TEME), which precession carries away from J2000 by 0.014° a year: `precession()` is the
 * matrix between the two. What is applied to a star, and what is not:
 *   - proper motion, straight-line on the sky from J2000 (Hipparcos; the largest among the
 *     naked-eye stars is 61 Cygni's 5.3″ a year);
 *   - precession, in the tracker (IAU 1976, Lieske 1977: the same angles space/ephem.ts and
 *     Meeus use; within 0.1″ of the IAU 2006 model for a century either side of 2000);
 *   - NOT nutation (≤ 17″) or annual aberration (≤ 20.5″): both shift every star in a patch
 *     of sky together, both are under half a pixel of a 4K dome, and the planets are placed
 *     the same way (space/skyBodies.ts), so everything keeps its place among the stars;
 *   - NOT parallax (largest: Alpha Centauri, 0.75″) or motion towards and away from us.
 */

import { TT_MINUS_UTC_MS } from './ephem.ts';
import type { Vec } from './types.ts';

const DEG = Math.PI / 180;
const ARCSEC = DEG / 3600;
const MAS = ARCSEC / 1000;
const J2000_MS = Date.UTC(2000, 0, 1, 12);
const YEAR_MS = 365.25 * 86400000;

/** Julian years of uniform time (TT) since J2000.0 at the app's clock (UTC, Unix ms). */
export const yearsSinceJ2000 = (tMs: number): number => (tMs + TT_MINUS_UTC_MS - J2000_MS) / YEAR_MS;

/** The equinox the constellation boundaries are drawn on, B1875.0, in Julian years from J2000.0 (JD 2405889.25855). */
export const B1875_YEARS = (2405889.25855 - 2451545.0) / 365.25;

// ── Precession ──────────────────────────────────────────────────────────────────────────

/** A 3 × 3 rotation, rows first. */
export type Mat3 = [number, number, number, number, number, number, number, number, number];

/**
 * The rotation from the mean equator and equinox of J2000 to those of a date `years` Julian
 * years from J2000.0 (IAU 1976 precession: the angles ζ, z, θ of Lieske et al. 1977, as in
 * Meeus, "Astronomical Algorithms", eq. 21.2 and 21.4). The transpose goes the other way.
 */
export function precession(years: number): Mat3 {
  const T = years / 100;
  const zeta = (2306.2181 * T + 0.30188 * T * T + 0.017998 * T * T * T) * ARCSEC;
  const zed = (2306.2181 * T + 1.09468 * T * T + 0.018203 * T * T * T) * ARCSEC;
  const theta = (2004.3109 * T - 0.42665 * T * T - 0.041833 * T * T * T) * ARCSEC;
  const cz = Math.cos(zeta), sz = Math.sin(zeta), cZ = Math.cos(zed), sZ = Math.sin(zed), ct = Math.cos(theta), st = Math.sin(theta);
  return [
    cz * ct * cZ - sz * sZ, -sz * ct * cZ - cz * sZ, -st * cZ,
    cz * ct * sZ + sz * cZ, -sz * ct * sZ + cz * cZ, -st * sZ,
    cz * st, -sz * st, ct,
  ];
}

/** m · v. `out` may be `v`. */
export function rotate(m: Mat3, v: Vec, out: Vec = [0, 0, 0]): Vec {
  const x = v[0], y = v[1], z = v[2];
  out[0] = m[0] * x + m[1] * y + m[2] * z;
  out[1] = m[3] * x + m[4] * y + m[5] * z;
  out[2] = m[6] * x + m[7] * y + m[8] * z;
  return out;
}

/** mᵀ · v: the rotation undone. `out` may be `v`. */
export function rotateBack(m: Mat3, v: Vec, out: Vec = [0, 0, 0]): Vec {
  const x = v[0], y = v[1], z = v[2];
  out[0] = m[0] * x + m[3] * y + m[6] * z;
  out[1] = m[1] * x + m[4] * y + m[7] * z;
  out[2] = m[2] * x + m[5] * y + m[8] * z;
  return out;
}

/** A J2000 vector in the mean equator and equinox of the date the clock shows (the tracker's frame). */
export function j2000ToDate(v: Vec, tMs: number, out: Vec = [0, 0, 0]): Vec {
  return rotate(precession(yearsSinceJ2000(tMs)), v, out);
}

// ── The catalogue ───────────────────────────────────────────────────────────────────────

export interface StarCatalogue {
  count: number;
  /** The file holds every star at least this bright (V). */
  limitMag: number;
  /** Unit vectors, equator and equinox J2000, at epoch J2000.0: x, y, z per star. */
  position: Float32Array;
  /** Proper motion as a velocity across the sky: radians a Julian year, x, y, z per star (at right angles to `position`). */
  motion: Float32Array;
  /** Right ascension and declination, radians (J2000, epoch J2000.0), and the two proper motions in radians a year, at full precision. */
  ra: Float64Array;
  dec: Float64Array;
  pmRa: Float64Array; // already times cos Dec
  pmDec: Float64Array;
  /** V magnitude. */
  mag: Float32Array;
  /** B−V colour index; NaN where it was never measured. */
  bv: Float32Array;
  /** Hipparcos number, 0 = none. */
  hip: Uint32Array;
  /** Hipparcos number → index. */
  byHip: Map<number, number>;
}

const HEADER_BYTES = 16;

/** Read stars.bin (layout: scripts/build-sky.py). Throws on anything that is not that file. */
export function parseStars(buffer: ArrayBuffer): StarCatalogue {
  const view = new DataView(buffer);
  const magic = buffer.byteLength >= HEADER_BYTES ? String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3)) : '';
  const version = magic === 'APST' ? view.getUint16(4, true) : 0;
  const size = magic === 'APST' ? view.getUint16(6, true) : 0;
  const count = magic === 'APST' ? view.getUint32(8, true) : 0;
  if (magic !== 'APST' || version !== 1 || size !== 24 || buffer.byteLength !== HEADER_BYTES + count * size) {
    throw new Error('stars.bin is not a star file this version reads');
  }
  const cat: StarCatalogue = {
    count,
    limitMag: view.getInt16(12, true) / 100,
    position: new Float32Array(count * 3),
    motion: new Float32Array(count * 3),
    ra: new Float64Array(count),
    dec: new Float64Array(count),
    pmRa: new Float64Array(count),
    pmDec: new Float64Array(count),
    mag: new Float32Array(count),
    bv: new Float32Array(count),
    hip: new Uint32Array(count),
    byHip: new Map(),
  };
  for (let i = 0; i < count; i++) {
    const at = HEADER_BYTES + i * size;
    const ra = view.getInt32(at, true) * MAS, dec = view.getInt32(at + 4, true) * MAS;
    const pmRa = view.getFloat32(at + 8, true) * MAS, pmDec = view.getFloat32(at + 12, true) * MAS;
    const bv = view.getInt16(at + 18, true);
    cat.ra[i] = ra;
    cat.dec[i] = dec;
    cat.pmRa[i] = pmRa;
    cat.pmDec[i] = pmDec;
    cat.mag[i] = view.getInt16(at + 16, true) / 100;
    cat.bv[i] = bv === 32767 ? NaN : bv / 1000;
    cat.hip[i] = view.getUint32(at + 20, true);
    if (cat.hip[i]) cat.byHip.set(cat.hip[i], i);
    const ca = Math.cos(ra), sa = Math.sin(ra), cd = Math.cos(dec), sd = Math.sin(dec);
    cat.position.set([cd * ca, cd * sa, sd], i * 3);
    // Proper motion along the local east (−sin α, cos α, 0) and north (−sin δ cos α, −sin δ sin α, cos δ).
    cat.motion.set([-sa * pmRa - sd * ca * pmDec, ca * pmRa - sd * sa * pmDec, cd * pmDec], i * 3);
  }
  return cat;
}

/**
 * Where star `i` is `years` after J2000.0: a unit vector in the J2000 frame. The star is moved
 * along a straight line on the sky (p₀ + v·t, brought back to unit length), which is what the
 * star shader does on the GPU for every star at once; this is the same sum for one star.
 */
export function starDirection(cat: StarCatalogue, i: number, years: number, out: Vec = [0, 0, 0]): Vec {
  const p = cat.position, v = cat.motion, k = i * 3;
  const x = p[k] + v[k] * years, y = p[k + 1] + v[k + 1] * years, z = p[k + 2] + v[k + 2] * years;
  const n = Math.hypot(x, y, z) || 1;
  out[0] = x / n;
  out[1] = y / n;
  out[2] = z / n;
  return out;
}

/** The same at full (64-bit) precision, for the checks: the Float32 vectors above are good to 0.03″. */
export function starDirectionExact(cat: StarCatalogue, i: number, years: number): Vec {
  const ra = cat.ra[i], dec = cat.dec[i];
  const ca = Math.cos(ra), sa = Math.sin(ra), cd = Math.cos(dec), sd = Math.sin(dec);
  const x = cd * ca + (-sa * cat.pmRa[i] - sd * ca * cat.pmDec[i]) * years;
  const y = cd * sa + (ca * cat.pmRa[i] - sd * sa * cat.pmDec[i]) * years;
  const z = sd + cd * cat.pmDec[i] * years;
  const n = Math.hypot(x, y, z);
  return [x / n, y / n, z / n];
}

// ── Colour and brightness ───────────────────────────────────────────────────────────────

/**
 * A star's surface temperature from its measured colour index (Ballesteros 2012, "New insights
 * into black bodies", EPL 97, 34008, eq. 14: a black body seen through the B and V filters).
 */
export const temperatureFromBV = (bv: number): number => 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));

/**
 * The colour of a black body at `kelvin` as LINEAR sRGB, the largest channel 1. Chromaticity
 * from the cubic fits to the Planckian locus of Kim et al. (2002; good to 0.0001 from 1,667 K
 * to 25,000 K), then CIE XYZ → sRGB (IEC 61966-2-1); a channel outside the gamut is clipped to 0.
 */
export function blackBodyRgb(kelvin: number): [number, number, number] {
  const T = Math.min(25000, Math.max(1667, kelvin));
  const x = T < 4000
    ? -0.2661239e9 / (T * T * T) - 0.2343589e6 / (T * T) + 0.8776956e3 / T + 0.17991
    : -3.0258469e9 / (T * T * T) + 2.1070379e6 / (T * T) + 0.2226347e3 / T + 0.24039;
  const y = T < 2222
    ? -1.1063814 * x * x * x - 1.3481102 * x * x + 2.18555832 * x - 0.20219683
    : T < 4000
      ? -0.9549476 * x * x * x - 1.37418593 * x * x + 2.09137015 * x - 0.16748867
      : 3.081758 * x * x * x - 5.8733867 * x * x + 3.75112997 * x - 0.37001483;
  const X = x / y, Z = (1 - x - y) / y; // Y = 1
  const r = Math.max(0, 3.2406 * X - 1.5372 - 0.4986 * Z);
  const g = Math.max(0, -0.9689 * X + 1.8758 + 0.0415 * Z);
  const b = Math.max(0, 0.0557 * X - 0.204 + 1.057 * Z);
  const top = Math.max(r, g, b) || 1;
  return [r / top, g / top, b / top];
}

/** B−V of a star whose colour was never measured: a white-yellow, like the Sun's neighbours. */
const UNKNOWN_BV = 0.6;

/** A star's colour from its B−V (linear sRGB, largest channel 1). */
export const starColour = (bv: number): [number, number, number] => blackBodyRgb(temperatureFromBV(Number.isFinite(bv) ? bv : UNKNOWN_BV));

/**
 * Display brightness 0 … 1.25 from a magnitude: a straight line in magnitude (so a logarithm of
 * the light, as the eye judges it), 0 at magnitude 7.0 — the star file's own limit, so the
 * faintest stars fade to nothing instead of stopping at a visible floor — and 1 at Sirius.
 * The star shader turns this into a size and an intensity (render/sky.ts); the planets use it too.
 */
export const brightnessFromMagnitude = (mag: number): number => Math.min(1.25, Math.max(0, (7.0 - mag) / 8.5));

// ── Names ───────────────────────────────────────────────────────────────────────────────

export interface StarName {
  /** Index in the catalogue. */
  index: number;
  /** The IAU's proper name ("Betelgeuse"), or ''. */
  proper: string;
  /** Bayer or Flamsteed designation ("α Ori", "61 Cyg"), or ''. */
  letters: string;
}

/** Read starnames.json. */
export function parseStarNames(doc: unknown): StarName[] {
  const rows = (doc as { names?: unknown }).names;
  if (!Array.isArray(rows)) throw new Error('starnames.json has no names');
  return rows.map((row) => ({ index: Number(row[0]), proper: String(row[1] ?? ''), letters: String(row[2] ?? '') }));
}

// ── Constellations ──────────────────────────────────────────────────────────────────────

export interface Constellation {
  /** The IAU's three-letter abbreviation ("UMa"). */
  abbr: string;
  /** The IAU's Latin name ("Ursa Major"). */
  name: string;
  /** What the name means in English ("Great Bear"). */
  english: string;
  /** The figure: chains of Hipparcos numbers; consecutive stars are joined. */
  lines: number[][];
}

export type BoundaryEdge = [kind: number, ra1: number, dec1: number, ra2: number, dec2: number, one: string, other: string];

export interface SkyFigures {
  constellations: Constellation[];
  /** Boundary edges on the B1875.0 grid: [0 meridian | 1 parallel, RA₁°, Dec₁°, RA₂°, Dec₂°, then the two constellations it parts]. */
  edges: BoundaryEdge[];
}

/** Read constellations.json. */
export function parseFigures(doc: unknown): SkyFigures {
  const d = doc as { constellations?: Constellation[]; edges?: BoundaryEdge[] };
  if (!Array.isArray(d.constellations) || !Array.isArray(d.edges)) throw new Error('constellations.json is not the figures file');
  return { constellations: d.constellations, edges: d.edges };
}

/** A figure's line segments as pairs of catalogue indices, each pair once (figures retrace their own lines). */
export function figureSegments(con: Constellation, cat: StarCatalogue): [number, number][] {
  const seen = new Set<number>();
  const out: [number, number][] = [];
  for (const line of con.lines) {
    for (let k = 0; k + 1 < line.length; k++) {
      const a = cat.byHip.get(line[k]), b = cat.byHip.get(line[k + 1]);
      if (a === undefined || b === undefined || a === b) continue;
      const key = Math.min(a, b) * 65536 + Math.max(a, b);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push([a, b]);
    }
  }
  return out;
}

/**
 * Where a figure's name goes: the middle of its stars (each star once), a unit vector in the
 * J2000 frame; null if the catalogue has none of its stars.
 */
export function figureCentre(con: Constellation, cat: StarCatalogue): Vec | null {
  const stars = new Set<number>();
  for (const line of con.lines) for (const hip of line) {
    const i = cat.byHip.get(hip);
    if (i !== undefined) stars.add(i);
  }
  let x = 0, y = 0, z = 0;
  for (const i of stars) {
    x += cat.position[i * 3];
    y += cat.position[i * 3 + 1];
    z += cat.position[i * 3 + 2];
  }
  const n = Math.hypot(x, y, z);
  return n > 1e-9 ? [x / n, y / n, z / n] : null;
}

/**
 * The constellation boundaries as line segments in the J2000 frame: unit vectors, six numbers
 * a segment. The IAU's boundaries (Delporte 1930) run along meridians and parallels of the
 * equator and equinox of B1875.0; a parallel is not a great circle, so each edge is first cut
 * into steps of at most `stepDeg` on that old grid and every point is then turned to J2000
 * with the precession matrix (the turn from the FK4 system of 1875 to the ICRF differs from
 * pure precession by under an arcsecond, far below a line's width).
 */
export function boundarySegments(edges: BoundaryEdge[], stepDeg = 0.5): Float32Array {
  const toJ2000 = precession(B1875_YEARS); // J2000 → B1875; used transposed
  const out: number[] = [];
  const a: Vec = [0, 0, 0], b: Vec = [0, 0, 0];
  const point = (raDeg: number, decDeg: number, into: Vec): Vec => {
    const ra = raDeg * DEG, dec = decDeg * DEG;
    into[0] = Math.cos(dec) * Math.cos(ra);
    into[1] = Math.cos(dec) * Math.sin(ra);
    into[2] = Math.sin(dec);
    return rotateBack(toJ2000, into, into);
  };
  for (const [kind, ra1, dec1, ra2, dec2] of edges) {
    // A parallel runs eastwards from its first end (it may cross 24 h); a meridian between two declinations.
    const dRa = kind === 1 ? (((ra2 - ra1) % 360) + 360) % 360 : 0;
    const dDec = kind === 1 ? 0 : dec2 - dec1;
    // Along a parallel the step shrinks with cos Dec: half a degree of RA near the pole is a hair.
    const span = kind === 1 ? dRa * Math.max(0.05, Math.cos(dec1 * DEG)) : Math.abs(dDec);
    const steps = Math.max(1, Math.ceil(span / stepDeg));
    point(ra1, dec1, a);
    for (let s = 1; s <= steps; s++) {
      point(ra1 + (dRa * s) / steps, dec1 + (dDec * s) / steps, b);
      out.push(a[0], a[1], a[2], b[0], b[1], b[2]);
      a[0] = b[0];
      a[1] = b[1];
      a[2] = b[2];
    }
  }
  return new Float32Array(out);
}

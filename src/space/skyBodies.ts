/**
 * Where the Sun, the Moon and the five naked-eye planets are in the Earth's sky: the tracker's
 * own sky (render/sky.ts) and the Moon's shadow (render/eclipseShadow.ts) both ask here, so the
 * two can never disagree. Pure maths on space/ephem.ts (VSOP87 planets, the 70-term Moon);
 * no three.js, so Node can import it (scripts/check-sky.mjs compares it with JPL Horizons).
 *
 * What a position here is, exactly:
 *   - GEOCENTRIC: from the Earth's centre. The tracker puts the Moon at its true distance, so
 *     a camera on the ground sees it shifted by its parallax (up to 1°) with no extra work; a
 *     planet's parallax is under 0.01° and is left out.
 *   - A planet is where its light LEFT it (light-time: up to 43 minutes for Saturn, which moves
 *     Mercury by as much as 36″): the "astrometric" place, the one that sits correctly among
 *     catalogue stars. The Sun is taken at the instant itself, which is the same thing for it
 *     (it does not move in this Sun-centred reckoning). The Moon is taken at the instant too,
 *     and for the Moon that is NOT quite its astrometric place: in the 1.3 s its light takes,
 *     the Earth moves 38 km round the Sun, which shifts the Moon up to 20.5″ (a hundredth of its
 *     width) against the stars. It is left out so that this Moon stays, to the last digit, the
 *     one the eclipse shadow has always been worked out from; the Moon series itself is good
 *     to about 15″ (scripts/check-sky.mjs prints both figures).
 *   - NOT corrected for annual aberration (≤ 20.5″) or nutation (≤ 17″). The stars are not
 *     either (space/stars.ts), and both shift a whole patch of sky together, so a planet keeps
 *     its place among the stars; against the horizon everything is within 0.01°.
 *   - `j2000`: the equator and equinox of J2000 (ICRF). `ofDate`: precessed to the date, the
 *     tracker's frame (IAU 1976, the same matrix the stars are turned by).
 */

import { AU_KM, bodyPosition, bodyRelative } from './ephem.ts';
import { precession, rotate, yearsSinceJ2000 } from './stars.ts';
import type { BodyId, Vec } from './types.ts';

const DEG = Math.PI / 180;
const C_KM_S = 299792.458;

/** The planets the eye can see, in the order the sky lists them. */
export const SKY_PLANETS = ['mercury', 'venus', 'mars', 'jupiter', 'saturn'] as const;
export type SkyPlanet = (typeof SKY_PLANETS)[number];
export type SkyBodyId = 'sun' | 'moon' | SkyPlanet;

export interface SkyPlace {
  /** From the Earth's centre, km, equator and equinox of J2000. */
  j2000: Vec;
  /** The same vector in the mean equator and equinox of date (the tracker's frame). */
  ofDate: Vec;
  distanceKm: number;
}

/** A planet from the Earth's centre at `tMs`, km, J2000: where its light left it when `lightTime` is on. */
function planetFromEarth(id: BodyId, tMs: number, lightTime: boolean, earth: Vec): Vec {
  const p = bodyPosition(id, tMs);
  let out: Vec = [p[0] - earth[0], p[1] - earth[1], p[2] - earth[2]];
  if (!lightTime) return out;
  // Two rounds: the first is already within 0.001″ (a planet moves 10⁻⁴ of its distance in the light-time).
  for (let round = 0; round < 2; round++) {
    const tauMs = (Math.hypot(out[0], out[1], out[2]) / C_KM_S) * 1000;
    bodyPosition(id, tMs - tauMs, p);
    out = [p[0] - earth[0], p[1] - earth[1], p[2] - earth[2]];
  }
  return out;
}

/** Where a body is in the Earth's sky at the app's clock (Unix ms). See the header for what is and is not applied. */
export function skyPlace(id: SkyBodyId, tMs: number, lightTime = true): SkyPlace {
  let j2000: Vec;
  if (id === 'moon') j2000 = bodyRelative('moon', 'earth', tMs);
  else if (id === 'sun') j2000 = bodyRelative('sun', 'earth', tMs);
  else j2000 = planetFromEarth(id, tMs, lightTime, bodyPosition('earth', tMs));
  return { j2000, ofDate: rotate(precession(yearsSinceJ2000(tMs)), j2000), distanceKm: Math.hypot(j2000[0], j2000[1], j2000[2]) };
}

/** The Moon and the Sun from the Earth's centre, km, equator of date: what the eclipse shadow is worked out from. */
export function moonAndSunOfDate(tMs: number): { moon: Vec; sun: Vec } {
  return { moon: skyPlace('moon', tMs).ofDate, sun: skyPlace('sun', tMs).ofDate };
}

/**
 * Brightness at 1 AU from Sun and Earth, and how it dims with the phase angle i in degrees
 * (a + b·i + c·i² + d·i³): the Astronomical Almanac's formulas since 1984, as Meeus gives them
 * ("Astronomical Algorithms", ch. 41). Mercury and Venus need the curve: a thin crescent Venus
 * is two magnitudes fainter than a straight line says.
 */
const PLANET_LIGHT: Record<SkyPlanet, [a: number, b: number, c: number, d: number]> = {
  mercury: [-0.42, 0.038, -0.000273, 0.000002],
  venus: [-4.4, 0.0009, 0.000239, -0.00000065],
  mars: [-1.52, 0.016, 0, 0],
  jupiter: [-9.4, 0.005, 0, 0],
  saturn: [-8.88, 0.044, 0, 0],
};

/** Saturn's north pole (IAU; J2000 right ascension 40.589°, declination 83.537°): its rings lie across it. */
const SATURN_POLE: Vec = [Math.cos(83.537 * DEG) * Math.cos(40.589 * DEG), Math.cos(83.537 * DEG) * Math.sin(40.589 * DEG), Math.sin(83.537 * DEG)];

/** A planet's apparent magnitude from where it, the Earth and the Sun are (Saturn's with its rings, by how far they are open to us). */
export function planetMagnitude(id: SkyPlanet, place: SkyPlace, tMs: number): number {
  const earth = bodyPosition('earth', tMs);
  const sunToPlanet: Vec = [earth[0] + place.j2000[0], earth[1] + place.j2000[1], earth[2] + place.j2000[2]];
  const r = Math.hypot(sunToPlanet[0], sunToPlanet[1], sunToPlanet[2]) / AU_KM;
  const delta = place.distanceKm / AU_KM;
  const R = Math.hypot(earth[0], earth[1], earth[2]) / AU_KM;
  const cosPhase = Math.min(1, Math.max(-1, (r * r + delta * delta - R * R) / (2 * r * delta)));
  const [a, b, c, d] = PLANET_LIGHT[id];
  const i = Math.acos(cosPhase) / DEG;
  let mag = a + 5 * Math.log10(r * delta) + i * (b + i * (c + i * d));
  if (id === 'saturn') {
    // The rings: −2.60 sin|B| + 1.25 sin²B, B the Earth's latitude above the ring plane (up to 27°: 0.9 of a magnitude).
    const sinB = Math.abs(place.j2000[0] * SATURN_POLE[0] + place.j2000[1] * SATURN_POLE[1] + place.j2000[2] * SATURN_POLE[2]) / place.distanceKm;
    mag += -2.6 * sinB + 1.25 * sinB * sinB;
  }
  return mag;
}

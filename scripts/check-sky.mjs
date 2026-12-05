// Checks that the sky Apsis draws is the real one: the stars, the turn of the sky with the
// years, the constellation figures, and where the Sun, the Moon and the planets are.
//
//   node scripts/check-sky.mjs        exits 1 if any check fails; prints the worst errors
//
// Nothing here needs the network. What it compares with:
//
//   public/data/stars.bin, starnames.json, constellations.json
//       the files the app loads (made by scripts/build-sky.py from the HYG database v4.4 and
//       Stellarium's "Modern (IAU)" sky culture), against values copied here by hand from the
//       HYG table itself and from the IAU's list of constellations
//   Meeus, "Astronomical Algorithms" (2nd ed.), example 21.b
//       Theta Persei carried from J2000.0 to 2028 November 13.19 TD by proper motion and
//       precession: the published worked example of exactly the sum Apsis does
//   scripts/fixtures/usno-celnav.json
//       the U.S. Naval Observatory's celestial-navigation data for 6 Dec 2026, 0 h UT: the
//       apparent places of 56 navigational stars, the Sun, the Moon and four planets, as the
//       Nautical Almanac gives them (fetched once from aa.usno.navy.mil; the file says how)
//   scripts/fixtures/deep-truth.json
//       JPL Horizons on twelve dates 2024–2030: vectors of every planet and the Moon, and
//       the astrometric right ascension and declination of each as seen from the Earth's centre
//
// What is asserted (the tolerances the project set itself):
//   star file        the counts its own record states; nothing fainter than the limit except a
//                    figure's star; brightest first; five well-known stars carry HYG's values
//                    to the last digit kept; no two entries are one star; the bright stars
//                    the old hand-made list lacked are there
//   colour           B−V → temperature → colour gives the Sun 5,800 K ± 150 and a near-white
//                    6,500 K, blue for Rigel and orange for Betelgeuse
//   precession       Meeus's example to 0.05″ (his printed precision is 0.015″)
//   star places      every USNO star within 45″ of Apsis's place (which leaves out nutation
//                    and aberration ON PURPOSE: together at most 38″; src/space/stars.ts says
//                    why), and within 1.5″ once the check adds those two itself: so what
//                    Apsis does apply, proper motion and precession, is right to an arcsecond
//   figures          all 88 IAU constellations, every Hipparcos number found, no line longer
//                    than 30°, a middle for every name; Gemini as the IAU draws it (the Twins'
//                    heads NOT joined, which the old hand-made figure did)
//   boundaries       781 edges, each along a meridian or a parallel of 1875; turned to that
//                    grid, at least 99 % of the 1,500 stars with a Bayer letter lie inside the
//                    constellation their letter names (those that do not are printed: a
//                    letter is older than the 1930 boundaries, so a few stars sit next door)
//   Sun and planets  geometric directions within 1″ of Horizons' vectors (Mercury to Saturn);
//                    astrometric places (light-time applied) within 1″ of Horizons' own
//   the Moon         within 15″ (the 70-term series), and identical in the sky and the eclipse shadow
// Everything else printed is information.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sunPos } from 'satellite.js';
import { bodyPosition } from '../src/space/ephem.ts';
import { SKY_PLANETS, moonAndSunOfDate, planetMagnitude, skyPlace } from '../src/space/skyBodies.ts';
import {
  B1875_YEARS, blackBodyRgb, boundarySegments, brightnessFromMagnitude, figureCentre, figureSegments, parseFigures, parseStarNames,
  parseStars, precession, rotate, starColour, starDirection, starDirectionExact, temperatureFromBV, yearsSinceJ2000,
} from '../src/space/stars.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const DEG = Math.PI / 180;
const ARCSEC = DEG / 3600;

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `  — ${detail}` : ''}`);
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => a.map((x) => x / norm(a));
/** Angle between two vectors, arcseconds (atan2 form: exact for tiny angles too). */
const apart = (a, b) => Math.atan2(norm(cross(a, b)), dot(a, b)) / ARCSEC;
const fromRaDec = (raDeg, decDeg) => [Math.cos(decDeg * DEG) * Math.cos(raDeg * DEG), Math.cos(decDeg * DEG) * Math.sin(raDeg * DEG), Math.sin(decDeg * DEG)];
const raDec = (v) => [((Math.atan2(v[1], v[0]) / DEG) + 360) % 360, Math.asin(v[2] / norm(v)) / DEG];
const day = (ms) => new Date(ms).toISOString().slice(0, 10);

// ── 1. The star file ────────────────────────────────────────────────────────────────────

const starFile = readFileSync(join(ROOT, 'public/data/stars.bin'));
const cat = parseStars(starFile.buffer.slice(starFile.byteOffset, starFile.byteOffset + starFile.byteLength));
const namesDoc = JSON.parse(readFileSync(join(ROOT, 'public/data/starnames.json'), 'utf8'));
const names = parseStarNames(namesDoc);
const figuresDoc = JSON.parse(readFileSync(join(ROOT, 'public/data/constellations.json'), 'utf8'));
const sky = parseFigures(figuresDoc);
const byName = new Map(names.filter((n) => n.proper).map((n) => [n.proper, n.index]));
const figureStars = new Set(sky.constellations.flatMap((c) => c.lines.flat()));

console.log(`The star file: ${cat.count.toLocaleString('en-US')} stars to V ${cat.limitMag.toFixed(1)}, ${(starFile.byteLength / 1024).toFixed(0)} kB (${namesDoc.source})`);
{
  // The counts the build recorded from the source: HYG v4.4 has 119,614 rows, 15,597 stars to
  // V 7.0 apart from the Sun, of which 41 are companions already counted in a Hipparcos magnitude.
  check('the file holds what its record says, and the record is HYG v4.4',
    namesDoc.stars === cat.count && namesDoc.sourceRows === 119614 && cat.count === 15597 - namesDoc.doubledLeftOut && namesDoc.limitMag === cat.limitMag && cat.limitMag === 7,
    `${namesDoc.sourceRows.toLocaleString('en-US')} source rows → ${cat.count.toLocaleString('en-US')} stars (${namesDoc.doubledLeftOut} double-counted companions left out)`);

  let overLimit = 0, unsorted = 0, badUnit = 0, noColour = 0, noHip = 0;
  const perMag = new Map();
  for (let i = 0; i < cat.count; i++) {
    if (cat.mag[i] > cat.limitMag + 1e-6 && !figureStars.has(cat.hip[i])) overLimit++;
    if (i > 0 && cat.mag[i] < cat.mag[i - 1] - 1e-6) unsorted++;
    const p = [cat.position[i * 3], cat.position[i * 3 + 1], cat.position[i * 3 + 2]];
    const v = [cat.motion[i * 3], cat.motion[i * 3 + 1], cat.motion[i * 3 + 2]];
    if (Math.abs(norm(p) - 1) > 1e-6 || Math.abs(dot(p, v)) > 1e-9) badUnit++;
    if (!Number.isFinite(cat.bv[i])) noColour++;
    if (!cat.hip[i]) noHip++;
    const bin = Math.max(-2, Math.ceil(cat.mag[i]));
    perMag.set(bin, (perMag.get(bin) ?? 0) + 1);
  }
  check('no star is fainter than the limit, the list runs brightest first, every direction is a unit vector with its motion across it',
    overLimit === 0 && unsorted === 0 && badUnit === 0, `${noColour} without a measured colour, ${noHip} without a Hipparcos number`);
  let running = 0;
  const counts = [...perMag.keys()].sort((a, b) => a - b).map((m) => `≤${m}: ${(running += perMag.get(m))}`);
  console.log(`      stars by magnitude: ${counts.join(', ')}`);

  // Five stars against the HYG table (hyg_v44.csv: ra in hours, dec in degrees, pmra·cos δ and pmdec in mas a year, mag, ci).
  const KNOWN = [
    ['Sirius', 32349, 6.752481, -16.716116, -546.01, -1223.08, -1.44, 0.009],
    ['Arcturus', 69673, 14.26103, 19.18241, -1093.45, -1999.4, -0.05, 1.239],
    ['Vega', 91262, 18.61564, 38.783692, 201.02, 287.46, 0.03, -0.001],
    ['Betelgeuse', 27989, 5.919529, 7.407063, 27.33, 10.86, 0.45, 1.5],
    ['Polaris', 11767, 2.52975, 89.264109, 44.22, -11.74, 1.97, 0.636],
  ];
  let worst = '', bad = 0;
  for (const [name, hip, raH, decDeg, pmRa, pmDec, mag, bv] of KNOWN) {
    const i = cat.byHip.get(hip);
    const off = i === undefined ? Infinity : apart(fromRaDec(raH * 15, decDeg), starDirectionExact(cat, i, 0));
    // Float32 holds a proper motion of thousands of mas to about a ten-thousandth of one.
    const same = i !== undefined && byName.get(name) === i && off < 0.002 && Math.abs(cat.pmRa[i] / (ARCSEC / 1000) - pmRa) < 0.001
      && Math.abs(cat.pmDec[i] / (ARCSEC / 1000) - pmDec) < 0.001 && Math.abs(cat.mag[i] - mag) < 0.0051 && Math.abs(cat.bv[i] - bv) < 0.00051;
    if (!same) {
      bad++;
      worst += ` ${name}`;
    }
  }
  check('Sirius, Arcturus, Vega, Betelgeuse and Polaris carry the HYG table\'s position, motion, magnitude and colour', bad === 0, worst.trim());

  // The same star twice would be a doubled point. Real pairs (Alpha Centauri A and B, 4″ … ) are further apart than this.
  const order = [...Array(cat.count).keys()].sort((a, b) => cat.dec[a] - cat.dec[b]);
  let closest = Infinity, pair = '';
  for (let a = 0; a < order.length; a++) {
    for (let b = a + 1; b < order.length && cat.dec[order[b]] - cat.dec[order[a]] < 30 * ARCSEC; b++) {
      const i = order[a], j = order[b];
      const d = apart(starDirectionExact(cat, i, 0), starDirectionExact(cat, j, 0));
      if (d < closest && !(cat.hip[i] === 0 && cat.hip[j] === 0)) {
        closest = d;
        pair = `HIP ${cat.hip[i]} and HIP ${cat.hip[j]} (V ${cat.mag[i].toFixed(2)}, ${cat.mag[j].toFixed(2)})`;
      }
    }
  }
  check('no star is in the file twice', closest > 1.5, `the closest two entries are ${closest.toFixed(1)}″ apart: ${pair}`);

  // Bright stars the old hand-entered list of 82 lacked (docs/research/DATA_SOURCES_STUDY.md, 3.1).
  // The seven it names, by proper name (Gamma-2 Velorum, which has none, by its Hipparcos number).
  const ONCE_MISSING = ['Alsephina', 'Diphda', 'Eltanin', 'Naos', 'Ankaa', 'Alderamin'];
  const absent = ONCE_MISSING.filter((n) => !byName.has(n));
  if (!(cat.mag[cat.byHip.get(39953)] < 2)) absent.push('Gamma-2 Velorum (HIP 39953)');
  const brighter25 = cat.mag.filter((m) => m <= 2.5).length;
  check('the bright stars the old list lacked are all here', absent.length === 0, absent.length ? `missing: ${absent.join(', ')}` : `${brighter25} stars of magnitude 2.5 or brighter, ${names.filter((n) => n.proper).length} with a proper name`);
}

// ── 2. Colour and brightness ────────────────────────────────────────────────────────────

{
  const sunK = temperatureFromBV(0.656), white = blackBodyRgb(6500);
  const rigel = starColour(cat.bv[byName.get('Rigel')]), betelgeuse = starColour(cat.bv[byName.get('Betelgeuse')]), unknown = starColour(NaN);
  const fmt = (c) => c.map((x) => x.toFixed(2)).join(' ');
  check('colour from B−V: the Sun near 5,800 K, 6,500 K near white, Rigel blue, Betelgeuse orange',
    Math.abs(sunK - 5800) < 150 && Math.min(...white) > 0.9 && rigel[2] > rigel[0] * 1.15 && betelgeuse[0] > betelgeuse[2] * 2 && unknown.every(Number.isFinite),
    `Sun ${Math.round(sunK)} K; linear RGB: 6,500 K ${fmt(white)}, Rigel ${fmt(rigel)}, Betelgeuse ${fmt(betelgeuse)}`);
  let bad = 0;
  for (let i = 0; i < cat.count; i++) {
    const c = starColour(cat.bv[i]), b = brightnessFromMagnitude(cat.mag[i]);
    if (!(Math.max(...c) > 0.999 && Math.min(...c) >= 0 && b >= 0 && b <= 1.25)) bad++;
  }
  check('every star has a colour and a brightness the shader can use', bad === 0 && brightnessFromMagnitude(cat.limitMag) === 0 && Math.abs(brightnessFromMagnitude(-1.44) - 0.993) < 0.01);
}

// ── 3. Precession and proper motion: Meeus's worked example ─────────────────────────────

/** A one-star catalogue from a right ascension (hours), declination (degrees) and annual motions (seconds of time, arcseconds). */
function oneStar(raH, decDeg, pmRaSeconds, pmDecArcsec) {
  const dec = decDeg * DEG;
  return { ra: [raH * 15 * DEG], dec: [dec], pmRa: [pmRaSeconds * 15 * ARCSEC * Math.cos(dec)], pmDec: [pmDecArcsec * ARCSEC] };
}
const hms = (h, m, s) => h + m / 60 + s / 3600;

{
  // Meeus, example 21.b: θ Persei, α₀ = 2h 44m 11.986s, δ₀ = +49° 13′ 42.48″ (J2000.0), annual
  // proper motion +0.03425 s and −0.0895″, to the mean equinox and epoch of 2028 November
  // 13.19 TD (JDE 2462088.69). Published answer: α = 2h 46m 11.331s, δ = +49° 20′ 54.54″.
  const years = (2462088.69 - 2451545.0) / 365.25;
  const star = oneStar(hms(2, 44, 11.986), 49 + 13 / 60 + 42.48 / 3600, 0.03425, -0.0895);
  const mine = rotate(precession(years), starDirectionExact(star, 0, years));
  const published = fromRaDec(hms(2, 46, 11.331) * 15, 49 + 20 / 60 + 54.54 / 3600);
  const [ra, dec] = raDec(mine);
  const off = apart(mine, published);
  check('proper motion and precession reproduce Meeus, example 21.b (θ Persei, 2028 Nov 13.19)', off < 0.05,
    `Apsis α ${(ra / 15).toFixed(7)} h, δ ${dec.toFixed(6)}°; published 2.7698142 h, +49.348483°; ${off.toFixed(3)}″ apart`);

  // The matrix itself: a rotation (its transpose undoes it), the identity at J2000.0, and the
  // pole of 1875 where the angle θ puts it.
  const p = precession(26.9), back = precession(0);
  const v = unit([0.3, -0.5, 0.8]), w = rotate(p, v);
  const undone = [p[0] * w[0] + p[3] * w[1] + p[6] * w[2], p[1] * w[0] + p[4] * w[1] + p[7] * w[2], p[2] * w[0] + p[5] * w[1] + p[8] * w[2]];
  const turn = apart(v, w) / 3600;
  check('the precession matrix is a pure rotation, and nothing at J2000.0', apart(v, undone) < 1e-6 && apart(v, rotate(back, v)) < 1e-9 && Math.abs(norm(w) - 1) < 1e-12,
    `a star near the ecliptic pole's distance moves ${turn.toFixed(3)}° in 26.9 years; the equinox itself ${(apart([1, 0, 0], rotate(p, [1, 0, 0])) / 3600).toFixed(3)}°`);
}

// ── 4. Star places on a date against the U.S. Naval Observatory ─────────────────────────

/** Mean obliquity of the ecliptic, radians (IAU 1980), T centuries from J2000. */
const obliquity = (T) => (23 + 26 / 60 + 21.448 / 3600 - (46.815 / 3600) * T) * DEG;

/**
 * Nutation in longitude and obliquity, radians: the four largest terms (Meeus, ch. 22, "if an
 * accuracy of 0.5″ is sufficient"). ONLY the check uses this: Apsis leaves nutation out.
 */
function nutation(T) {
  const node = (125.04452 - 1934.136261 * T) * DEG, sun = (280.4665 + 36000.7698 * T) * DEG, moon = (218.3165 + 481267.8813 * T) * DEG;
  return {
    dPsi: (-17.2 * Math.sin(node) - 1.32 * Math.sin(2 * sun) - 0.23 * Math.sin(2 * moon) + 0.21 * Math.sin(2 * node)) * ARCSEC,
    dEps: (9.2 * Math.cos(node) + 0.57 * Math.cos(2 * sun) + 0.1 * Math.cos(2 * moon) - 0.09 * Math.cos(2 * node)) * ARCSEC,
  };
}
const rotX = (a, v) => [v[0], Math.cos(a) * v[1] + Math.sin(a) * v[2], -Math.sin(a) * v[1] + Math.cos(a) * v[2]];
const rotZ = (a, v) => [Math.cos(a) * v[0] + Math.sin(a) * v[1], -Math.sin(a) * v[0] + Math.cos(a) * v[1], v[2]];

/**
 * A J2000 direction as an almanac prints it: the APPARENT place (aberration from the Earth's
 * own velocity, precession, nutation). The check adds these to Apsis's place to show that what
 * is left between Apsis and the almanac is exactly the two effects Apsis leaves out.
 */
function apparent(j2000, tMs, aberration = true) {
  const C_KM_S = 299792.458, half = 1800000;
  const a = bodyPosition('earth', tMs - half), b = bodyPosition('earth', tMs + half);
  const beta = [0, 1, 2].map((k) => (b[k] - a[k]) / (2 * half / 1000) / C_KM_S); // the Earth's velocity over the speed of light
  const u = unit(j2000);
  const aberrated = aberration ? unit([u[0] + beta[0], u[1] + beta[1], u[2] + beta[2]]) : u;
  const years = yearsSinceJ2000(tMs), T = years / 100;
  const mean = rotate(precession(years), aberrated);
  const eps = obliquity(T), { dPsi, dEps } = nutation(T);
  return rotX(-(eps + dEps), rotZ(-dPsi, rotX(eps, mean)));
}

const usno = JSON.parse(readFileSync(join(HERE, 'fixtures/usno-celnav.json'), 'utf8'));
const usnoMs = Date.parse(usno.utc);
const usnoPlace = (o) => fromRaDec(usno.ariesGhaDeg - o.ghaDeg, o.decDeg);
console.log(`\nAgainst the U.S. Naval Observatory's almanac data for ${usno.utc} (apparent places; Apsis draws mean places of date):`);
{
  const years = yearsSinceJ2000(usnoMs), P = precession(years);
  let n = 0, worstDrawn = 0, worstDrawnName = '', worstFull = 0, worstFullName = '', worstJ2000 = 0, worstJ2000Name = '', sumFull = 0, double = 0;
  const missing = [];
  for (const [name, o] of Object.entries(usno.objects)) {
    if (['Sun', 'Moon', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Mercury'].includes(name)) continue;
    const i = byName.get(name);
    if (i === undefined) {
      missing.push(name);
      continue;
    }
    n++;
    const truth = usnoPlace(o);
    const drawn = rotate(P, starDirection(cat, i, years)); // what the tracker's sky shows (the GPU does this same sum)
    const full = apparent(starDirectionExact(cat, i, years), usnoMs);
    const untouched = starDirectionExact(cat, i, 0); // the J2000 place, as the old sky drew it
    const a = apart(drawn, truth), b = apart(full, truth), c = apart(untouched, truth);
    if (a > worstDrawn) [worstDrawn, worstDrawnName] = [a, name];
    // Alpha Centauri is two suns 4 light years away going round each other in 80 years, 9″ apart
    // just now: no single straight-line motion from 1991 (what a catalogue row is) says where
    // either is today. It is judged apart, and loosely.
    if (name === 'Rigil Kentaurus') {
      double = b;
      continue;
    }
    sumFull += b;
    if (b > worstFull) [worstFull, worstFullName] = [b, name];
    if (c > worstJ2000) [worstJ2000, worstJ2000Name] = [c, name];
  }
  check(`all the almanac's navigational stars are in the file by name`, missing.length === 0 && n >= 50, missing.length ? `not found: ${missing.join(', ')}` : `${n} stars`);
  check('each star is drawn within 45″ of its apparent place (nutation and aberration, at most 38″ together, are left out on purpose)', worstDrawn < 45,
    `worst ${worstDrawn.toFixed(1)}″ (${(worstDrawn / 3600).toFixed(4)}°), ${worstDrawnName}; left at J2000 as the old sky was, the worst would be ${(worstJ2000 / 3600).toFixed(3)}° (${worstJ2000Name})`);
  check('with nutation and aberration added by the check, every star is within 1.5″ of the almanac (the double star Alpha Centauri within 25″)', worstFull < 1.5 && double < 25,
    `worst ${worstFull.toFixed(2)}″ (${worstFullName}), mean ${(sumFull / (n - 1)).toFixed(2)}″ over ${n - 1} stars: proper motion and precession are right to an arcsecond. Rigil Kentaurus ${double.toFixed(1)}″: its two suns orbit each other, which a catalogue's straight-line motion cannot follow`);

  // The almanac's Sun, Moon and planets, the same way (apparent = astrometric + aberration,
  // precession, nutation). Two are special. The Moon goes round the Sun WITH the Earth, so it
  // has no annual aberration to add: its apparent place is its place at the instant, nutated.
  // And the almanac's Venus is not the middle of its disc: on this date Venus is a thin
  // crescent 40″ wide, and the residual is printed with the angle it makes with the direction
  // to the Sun (a few degrees: the lit crescent's side), so it is not mistaken for an orbit error.
  const rows = [];
  let worstPlanet = 0, moonOff = 0, venusOff = 0, venusNote = '';
  const sunTruth = usnoPlace(usno.objects.Sun);
  for (const [name, id] of [['Sun', 'sun'], ['Moon', 'moon'], ['Venus', 'venus'], ['Mars', 'mars'], ['Jupiter', 'jupiter'], ['Saturn', 'saturn']]) {
    if (!usno.objects[name]) continue;
    const place = skyPlace(id, usnoMs);
    const drawn = apart(place.ofDate, usnoPlace(usno.objects[name]));
    const there = usnoPlace(usno.objects[name]);
    const mine = apparent(place.j2000, usnoMs, id !== 'moon');
    const full = apart(mine, there);
    rows.push(`${name} ${drawn.toFixed(0)}″ → ${full.toFixed(1)}″`);
    if (id === 'moon') moonOff = full;
    else if (id === 'venus') {
      venusOff = full;
      // Which way is the almanac's Venus from ours? Compare with the way to the Sun, both as small steps on the sky at Venus.
      const across = (to) => {
        const d = [to[0] - mine[0], to[1] - mine[1], to[2] - mine[2]], along = d[0] * mine[0] + d[1] * mine[1] + d[2] * mine[2];
        return unit([d[0] - along * mine[0], d[1] - along * mine[1], d[2] - along * mine[2]]);
      };
      const a = across(there), b = across(sunTruth);
      const angle = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) / DEG;
      const widthArcsec = (2 * 6051.8 / place.distanceKm) / ARCSEC;
      venusNote = `; Venus's disc is ${widthArcsec.toFixed(0)}″ wide and the almanac's point lies ${angle.toFixed(0)}° from the direction of the Sun`;
    } else worstPlanet = Math.max(worstPlanet, full);
  }
  check('the Sun, Mars, Jupiter and Saturn are within 2″ of the almanac, the Moon within 15″, Venus within a third of its disc (as drawn → with nutation and aberration added)',
    worstPlanet < 2 && moonOff < 15 && venusOff < 15, rows.join(', ') + venusNote);
}

// ── 5. The 88 constellations ────────────────────────────────────────────────────────────

const IAU_88 = ('And Ant Aps Aqr Aql Ara Ari Aur Boo Cae Cam Cnc CVn CMa CMi Cap Car Cas Cen Cep Cet Cha Cir Col Com CrA CrB Crv Crt Cru Cyg Del Dor Dra Equ Eri For Gem Gru Her Hor Hya Hyi Ind Lac Leo LMi Lep Lib Lup Lyn Lyr Men Mic Mon Mus Nor Oct Oph Ori Pav Peg Per Phe Pic Psc PsA Pup Pyx Ret Sge Sgr Sco Scl Sct Ser Sex Tau Tel Tri TrA Tuc UMa UMi Vel Vir Vol Vul').split(' ');
console.log(`\nThe constellations (${figuresDoc.source.split(',')[0]}, ${figuresDoc.license.split(',')[0]}):`);
{
  const have = new Set(sky.constellations.map((c) => c.abbr));
  const wrong = IAU_88.filter((a) => !have.has(a));
  check('all 88 IAU constellations, each with its Latin name', IAU_88.length === 88 && sky.constellations.length === 88 && wrong.length === 0 && sky.constellations.every((c) => c.name && c.english),
    wrong.length ? `missing ${wrong.join(' ')}` : `${sky.constellations.find((c) => c.abbr === 'UMa').name} (${sky.constellations.find((c) => c.abbr === 'UMa').english}) …`);

  const unknown = [...figureStars].filter((hip) => !cat.byHip.has(hip));
  let segments = 0, longest = 0, longestName = '', noCentre = 0, faintest = -9, faintestName = '';
  for (const con of sky.constellations) {
    if (!figureCentre(con, cat)) noCentre++;
    for (const [i, j] of figureSegments(con, cat)) {
      segments++;
      const d = apart(starDirectionExact(cat, i, 0), starDirectionExact(cat, j, 0)) / 3600;
      if (d > longest) [longest, longestName] = [d, `${con.name}, HIP ${cat.hip[i]} – HIP ${cat.hip[j]}`];
      for (const k of [i, j]) if (cat.mag[k] > faintest) [faintest, faintestName] = [cat.mag[k], `${con.name}, HIP ${cat.hip[k]}`];
    }
  }
  check('every star a figure names is in the star file', unknown.length === 0, unknown.length ? `not found: HIP ${unknown.join(', ')}` : `${figureStars.size} stars, ${segments} lines; the faintest is V ${faintest.toFixed(2)} (${faintestName})`);
  check('no line joins stars more than 30° apart, and every figure has a middle for its name', longest < 30 && noCentre === 0, `longest ${longest.toFixed(1)}° (${longestName})`);

  // Gemini, as on the IAU / Sky & Telescope chart: Castor (HIP 36850) and Pollux (37826) are
  // NOT joined; Castor's line runs through τ Gem (34693), Pollux's through υ Gem (36962).
  const gem = sky.constellations.find((c) => c.abbr === 'Gem');
  const pairs = new Set(figureSegments(gem, cat).map(([i, j]) => [cat.hip[i], cat.hip[j]].sort((a, b) => a - b).join('-')));
  const IAU_GEMINI = ['32362-35350', '35350-35550', '34088-35550', '31681-34088', '35550-36962', '36962-37740', '36962-37826', '36046-36962', '34693-36046',
    '34693-36850', '33018-34693', '32246-34693', '30883-32246', '30343-32246', '29655-30343', '28734-29655'];
  const same = pairs.size === IAU_GEMINI.length && IAU_GEMINI.every((p) => pairs.has(p));
  check('Gemini follows the IAU figure: the Twins\' heads are not joined, Castor leads to τ and Pollux to υ Geminorum',
    same && !pairs.has('36850-37826') && pairs.has('34693-36850') && pairs.has('36962-37826') && byName.get('Castor') === cat.byHip.get(36850) && byName.get('Pollux') === cat.byHip.get(37826),
    `${pairs.size} lines`);

  // Orion as the IAU draws it: the shoulders joined (Betelgeuse – Bellatrix), Rigel reached through η Ori, not from Mintaka.
  const ori = new Set(figureSegments(sky.constellations.find((c) => c.abbr === 'Ori'), cat).map(([i, j]) => [cat.hip[i], cat.hip[j]].sort((a, b) => a - b).join('-')));
  check('Orion follows the IAU figure: the shoulders are joined, the belt is three stars in a row', ori.has('25336-27989') && ori.has('25930-26311') && ori.has('26311-26727') && !ori.has('24436-25930'), `${ori.size} lines`);
}

// ── 6. The boundaries ───────────────────────────────────────────────────────────────────

{
  const offGrid = sky.edges.filter(([kind, ra1, dec1, ra2, dec2]) => (kind === 0 ? ra1 !== ra2 : dec1 !== dec2) || Math.abs(dec1) > 90 || Math.abs(dec2) > 90);
  const segments = boundarySegments(sky.edges);
  let length = 0, longest = 0, bad = 0;
  for (let k = 0; k < segments.length; k += 6) {
    const a = [segments[k], segments[k + 1], segments[k + 2]], b = [segments[k + 3], segments[k + 4], segments[k + 5]];
    const d = apart(a, b) / 3600;
    length += d;
    longest = Math.max(longest, d);
    if (!(Math.abs(norm(a) - 1) < 1e-5)) bad++;
  }
  check('781 boundary edges, each along a meridian or a parallel of the 1875 grid, drawn in steps of at most half a degree',
    sky.edges.length === 781 && offGrid.length === 0 && bad === 0 && longest < 0.51 && figuresDoc.boundaryEquinox === 'B1875.0',
    `${segments.length / 6} segments, ${Math.round(length).toLocaleString('en-US')}° of boundary in all`);

  // Which constellation is a star in? Turn it to the 1875 grid, then walk north, south, east
  // and west to the nearest edge: its constellation is the one all four edges have in common.
  // Every star with a Bayer letter says which constellation it should be ("α CMa"), from a
  // source that has nothing to do with the boundary file: 1,500 independent test points, many
  // of them close to an edge, and any error in the edges or in the turn to 1875 moves stars
  // across. (Letters are older than the 1930 boundaries, so a handful of stars legitimately
  // sit in a neighbour: those are printed.)
  const to1875 = precession(B1875_YEARS);
  const span = (a) => ((a % 360) + 360) % 360;
  function constellationAt(ra, dec) {
    const nearest = [null, null, null, null], gap = [Infinity, Infinity, Infinity, Infinity];
    for (const [kind, ra1, dec1, ra2, dec2, one, other] of sky.edges) {
      if (kind === 1) {
        if (span(ra - ra1) > span(ra2 - ra1)) continue;
        const side = dec1 >= dec ? 0 : 1, d = Math.abs(dec1 - dec);
        if (d < gap[side]) [gap[side], nearest[side]] = [d, [one, other]];
      } else {
        if (dec < Math.min(dec1, dec2) || dec > Math.max(dec1, dec2)) continue;
        const east = span(ra1 - ra), west = 360 - east;
        if (east < gap[2]) [gap[2], nearest[2]] = [east, [one, other]];
        if (west < gap[3]) [gap[3], nearest[3]] = [west, [one, other]];
      }
    }
    const found = nearest.filter(Boolean);
    const common = (found[0] ?? []).filter((name) => found.every((pair) => pair.includes(name)));
    return { name: common.length === 1 ? common[0] : null, edge: Math.min(gap[0], gap[1], Math.min(gap[2], gap[3]) * Math.cos(dec * DEG)) };
  }
  let tested = 0, agree = 0, nearEdge = 0, nearAgree = 0, undecided = 0;
  const elsewhere = [];
  for (const star of names) {
    const [letter, abbr] = star.letters.split(' ');
    if (!abbr || /^[0-9]/.test(letter)) continue; // Bayer letters only: Flamsteed numbers stray far more often
    const [ra, dec] = raDec(rotate(to1875, starDirectionExact(cat, star.index, B1875_YEARS)));
    const at = constellationAt(ra, dec);
    if (!at.name) {
      undecided++;
      continue;
    }
    tested++;
    const ok = at.name === abbr;
    if (ok) agree++;
    else elsewhere.push(`${star.letters} in ${at.name}`);
    if (at.edge < 0.5) {
      nearEdge++;
      if (ok) nearAgree++;
    }
  }
  check('turned to the 1875 grid, the stars with a Bayer letter lie inside the constellation their letter names (at least 99 %)',
    tested > 1300 && agree / tested >= 0.99 && undecided < tested * 0.05,
    `${agree} of ${tested} (${nearAgree} of the ${nearEdge} within half a degree of an edge); in a neighbour: ${elsewhere.join(', ') || 'none'}${undecided ? `; ${undecided} where the four nearest edges do not settle it` : ''}`);
}

// ── 7. The Sun, the Moon and the planets against JPL Horizons ───────────────────────────

const truth = JSON.parse(readFileSync(join(HERE, 'fixtures/deep-truth.json'), 'utf8'));
console.log(`\nAgainst JPL Horizons on ${truth.dates.length} dates, ${day(truth.dates[0])} … ${day(truth.dates.at(-1))}:`);
{
  // (a) Geometric: Horizons' vectors of each planet and of the Earth, from the Sun, at one instant.
  const worst = {};
  truth.dates.forEach((t, k) => {
    const earth = truth.planets.earth[k];
    for (const id of SKY_PLANETS) {
      const p = truth.planets[id][k];
      const off = apart(skyPlace(id, t, false).j2000, [p[0] - earth[0], p[1] - earth[1], p[2] - earth[2]]);
      worst[id] = Math.max(worst[id] ?? 0, off);
    }
    worst.sun = Math.max(worst.sun ?? 0, apart(skyPlace('sun', t).j2000, earth.map((x) => -x)));
    worst.moon = Math.max(worst.moon ?? 0, apart(skyPlace('moon', t).j2000, truth.moons.moon.xyz[k]));
  });
  const list = (w) => Object.entries(w).map(([id, v]) => `${id} ${v.toFixed(2)}″`).join(', ');
  check('directions from the Earth\'s centre (no light-time): the Sun and the five planets within 1″, the Moon within 15″',
    ['sun', ...SKY_PLANETS].every((id) => worst[id] < 1) && worst.moon < 15, list(worst));

  // (b) Astrometric: Horizons' own right ascension and declination from the geocentre, light-time
  // applied. The Moon is the one body Apsis does not draw at its astrometric place (see
  // space/skyBodies.ts): the limit for it is the series' 15″ plus the 20.5″ the Earth's own
  // motion adds during the 1.3 s the Moon's light takes, and that second part is measured here
  // by taking it out (the Moon and the Earth 1.3 s earlier, seen from the Earth now).
  const astro = {}, shift = {};
  let moonRetarded = 0;
  for (const id of ['sun', 'moon', ...SKY_PLANETS]) {
    for (const row of truth.rotation[id].rows) {
      const place = skyPlace(id, row.tMs);
      astro[id] = Math.max(astro[id] ?? 0, apart(place.j2000, fromRaDec(row.raDeg, row.decDeg)));
      if (id === 'moon') {
        const tau = (place.distanceKm / 299792.458) * 1000;
        const then = skyPlace('moon', row.tMs - tau).j2000, e0 = bodyPosition('earth', row.tMs - tau), e1 = bodyPosition('earth', row.tMs);
        moonRetarded = Math.max(moonRetarded, apart([then[0] + e0[0] - e1[0], then[1] + e0[1] - e1[1], then[2] + e0[2] - e1[2]], fromRaDec(row.raDeg, row.decDeg)));
      }
      if (id !== 'sun' && id !== 'moon') shift[id] = Math.max(shift[id] ?? 0, apart(place.j2000, skyPlace(id, row.tMs, false).j2000));
      // The frame of date is the J2000 place turned by the precession matrix, nothing else.
      const again = rotate(precession(yearsSinceJ2000(row.tMs)), place.j2000);
      if (apart(again, place.ofDate) > 1e-6 || Math.abs(place.distanceKm - norm(place.j2000)) > 1e-6) astro.frame = Infinity;
    }
  }
  check('places as drawn (light-time applied to the planets) against Horizons\' astrometric right ascension and declination: within 1″, the Moon 36″ (15″ once its light-time is allowed for)',
    ['sun', ...SKY_PLANETS].every((id) => astro[id] < 1) && astro.moon < 36 && moonRetarded < 15 && astro.frame === undefined, `${list(astro)}; the Moon with its light-time ${moonRetarded.toFixed(2)}″`);
  console.log(`      what light-time moves on these dates: ${list(shift)}`);

  // (c) The Moon and Sun of the sky ARE the eclipse shadow's (one function); and the globe's
  // own Sun (satellite.js), which lights the Earth, for comparison.
  let same = true, globeSun = 0, rough = 0;
  for (const t of truth.dates) {
    const pair = moonAndSunOfDate(t), moon = skyPlace('moon', t), sun = skyPlace('sun', t);
    if (apart(pair.moon, moon.ofDate) > 1e-9 || apart(pair.sun, sun.ofDate) > 1e-9) same = false;
    const s = sunPos(t / 86400000 + 2440587.5).rsun;
    globeSun = Math.max(globeSun, apart([s.x, s.y, s.z], sun.ofDate));
    rough = Math.max(rough, apart(sun.ofDate, sun.j2000));
  }
  check('the sky\'s Moon and Sun are the very ones the eclipse shadow is worked out from', same,
    `the globe's lighting Sun (satellite.js) is within ${globeSun.toFixed(0)}″ of them; precession alone moves the Sun up to ${(rough / 3600).toFixed(2)}° on these dates`);

  // (d) Magnitudes: finite and in the range each planet really has.
  const RANGE = { mercury: [-2.7, 6], venus: [-5, -2.9], mars: [-3, 2], jupiter: [-3, -1.6], saturn: [-0.6, 1.5] };
  const mags = {};
  let badMag = false;
  for (const id of SKY_PLANETS) {
    const m = truth.dates.map((t) => planetMagnitude(id, skyPlace(id, t), t));
    mags[id] = `${Math.min(...m).toFixed(1)} … ${Math.max(...m).toFixed(1)}`;
    if (!m.every((x) => x >= RANGE[id][0] && x <= RANGE[id][1])) badMag = true;
  }
  check('each planet\'s brightness stays in the range it really has', !badMag, Object.entries(mags).map(([id, v]) => `${id} ${v}`).join(', '));
}

console.log(failed ? `\n${failed} check${failed === 1 ? '' : 's'} FAILED` : '\nThe sky is where the catalogues and the almanacs say it is.');
process.exit(failed ? 1 : 0);

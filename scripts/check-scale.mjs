// Checks that the solar-system view is drawn at true scale.
//
//   node scripts/check-scale.mjs        exits 1 if any check fails; prints the worst errors
//
// The view (src/render/space/spaceView.ts) takes every position, radius and orbit-line point
// from src/space/mapScale.ts and only turns them into its own axes (a rigid rotation) and into
// scene units (one multiplication). This script proves in Node, with no browser, that what
// mapScale.ts hands over is the solar system and nothing else:
//
//   positions       every body is drawn at the ephemeris position times one scale, 1 unit =
//                   1,000 km: exactly what bodyPosition / bodyRelative return, and within the
//                   project's own tolerances of JPL Horizons on twelve dates
//                   (scripts/fixtures/deep-truth.json, the same truth check-deep.mjs uses)
//   radii           every body is drawn with the radius in src/space/bodies.ts times that same
//                   scale; the Sun, the planets, Pluto and the round moons are within 0.1 % of
//                   the mean radii JPL publishes; the four giants' flattening is within 0.001
//                   of what Horizons uses
//   orbit lines     every point of every line is on the ephemeris path; between points the line
//                   passes no further inside the true curve than 1/50,000 of the body's distance
//                   (planets) or 1/2,500 (moons); the line passes through the body itself, and
//                   beside the body it has extra points on the true path, 4, 16, 64 … radii along
//   32-bit numbers  what the graphics card is given (points measured from near the body, not
//                   from the Sun) is good to 1/100,000 of the body's radius near the body
//   depth           with the near plane where the view puts it, the 24-bit depth buffer tells
//                   apart 1/100,000 of a radius at the body the camera is beside, and never
//                   confuses a moon with its planet
//   enlarged mode   ("Body size: Enlarged", not the default) every moon stays outside its
//                   planet at every moment tried, the gap between their surfaces is the true
//                   one, and no distance from the Sun changes
//   camera path     the zoom-and-pan path starts and ends where asked and never runs backwards
// What is printed after "info" is not asserted.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BODIES, BODY_LIST } from '../src/space/bodies.ts';
import { bodyPosition, bodyRelative } from '../src/space/ephem.ts';
import { depthStep, drawnOffsetKm, drawnPositionKm, drawnRadiusKm, ENLARGE, MAP_UNITS_PER_KM, moonPushKm, NEAR_SHARE, ORBIT_POINTS, orbitGoodMs, orbitJoin, orbitLine, orbitStretch, sizeFactor, THREAD_STEPS, threadReach, zoomPath } from '../src/space/mapScale.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const truth = JSON.parse(readFileSync(join(HERE, 'fixtures/deep-truth.json'), 'utf8'));
const DEG = Math.PI / 180, DAY = 86400000;

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `  — ${detail}` : ''}`);
};
const info = (text) => console.log(`info ${text}`);
const norm = (a) => Math.hypot(a[0], a[1], a[2]);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const angle = (a, b) => Math.atan2(norm(cross(a, b)), dot(a, b)) / DEG;
const km = (v) => (v < 10 ? `${v.toPrecision(2)} km` : `${Math.round(v).toLocaleString('en-US')} km`);
const day = (ms) => new Date(ms).toISOString().slice(0, 10);
/** How far point p is from the straight piece a–b. */
const fromPiece = (p, a, b) => {
  const ab = sub(b, a), ap = sub(p, a);
  const f = Math.min(1, Math.max(0, dot(ap, ab) / (dot(ab, ab) || 1)));
  return norm(sub(ap, [ab[0] * f, ab[1] * f, ab[2] * f]));
};
const worstOf = () => ({ value: 0, at: '', take(v, at) { if (v > this.value) { this.value = v; this.at = at; } } });

const planets = BODY_LIST.filter((b) => b.parent === 'sun');
const moons = BODY_LIST.filter((b) => b.parent && b.parent !== 'sun');
// Moments to try: the twelve dates of the fixture, and for anything that goes round, thirty-seven
// moments spread over one trip from each of three of them.
const moments = (body) => {
  const list = [...truth.dates];
  for (const start of [truth.dates[0], truth.dates[5], truth.dates[11]]) for (let i = 0; i < 37; i++) list.push(start + (body.periodDays * DAY * i) / 37);
  return list;
};

console.log(`\nThe solar-system view: 1 scene unit = ${(1 / MAP_UNITS_PER_KM).toLocaleString('en-US')} km, ${BODY_LIST.length} bodies (${planets.length} round the Sun, ${moons.length} moons)`);

// ── 1. Positions ────────────────────────────────────────────────────────────────────────

{
  // (a) What is drawn IS the ephemeris: no squeeze, no offset, the same scale for every body.
  const worst = worstOf();
  for (const body of BODY_LIST) {
    for (const t of moments(body)) {
      const drawn = drawnPositionKm(body.id, t, false), eph = bodyPosition(body.id, t);
      worst.take(norm(sub(drawn, eph)), `${body.name} ${day(t)}`);
      if (body.parent && body.parent !== 'sun') worst.take(norm(sub(drawnOffsetKm(body.id, t, false), bodyRelative(body.id, body.parent, t))), `${body.name} from ${body.parent} ${day(t)}`);
    }
  }
  // (A moon's place from the Sun is its planet's plus its own: thousands of millions of km plus
  // thousands, in 64-bit numbers, which are good to a millimetre out there.)
  check(`drawn position = ephemeris position × ${MAP_UNITS_PER_KM} for all ${BODY_LIST.length} bodies`, worst.value < 1e-3, `worst difference ${worst.value.toExponential(1)} km (${worst.at || 'none'})`);

  // (b) …and the ephemeris is JPL's, to the tolerances check-deep.mjs sets: said again here in
  // the terms of the drawing (how far off its true place, in km and in its own radii).
  const far = worstOf(), ratio = worstOf(), turn = worstOf();
  for (const [id, list] of Object.entries(truth.planets)) {
    list.forEach((want, i) => {
      const got = drawnPositionKm(id, truth.dates[i], false);
      far.take(norm(sub(got, want)), `${BODIES[id].name} ${day(truth.dates[i])}`);
      ratio.take(Math.abs(norm(got) / norm(want) - 1), `${BODIES[id].name} ${day(truth.dates[i])}`);
      turn.take(angle(got, want), `${BODIES[id].name} ${day(truth.dates[i])}`);
    });
  }
  check('planets and Pluto against JPL Horizons: distance from the Sun within 0.5 %, direction within 0.1°', ratio.value < 5e-3 && turn.value < 0.1,
    `worst distance ${(ratio.value * 100).toFixed(4)} % (${ratio.at}), worst direction ${(turn.value * 3600).toFixed(1)}″ (${turn.at}), worst miss ${km(far.value)} (${far.at})`);
  const moonTurn = worstOf(), moonFar = worstOf(), moonRatio = worstOf();
  for (const [id, entry] of Object.entries(truth.moons)) {
    if (!BODIES[id]) continue;
    entry.xyz.forEach((want, i) => {
      const got = drawnOffsetKm(id, truth.dates[i], false);
      moonTurn.take(angle(got, want), `${BODIES[id].name} ${day(truth.dates[i])}`);
      moonFar.take(norm(sub(got, want)) / norm(want), `${BODIES[id].name} ${day(truth.dates[i])}`);
      moonRatio.take(Math.abs(norm(got) / norm(want) - 1), `${BODIES[id].name} ${day(truth.dates[i])}`);
    });
  }
  check('moons against JPL Horizons: direction from their planet within 2° (built-in orbits, years from their date)', moonTurn.value < 2,
    `worst ${moonTurn.value.toFixed(2)}° (${moonTurn.at})`);
  info(`moons: worst distance from the planet off by ${(moonRatio.value * 100).toFixed(2)} % (${moonRatio.at}); worst miss ${(moonFar.value * 100).toFixed(2)} % of the distance (${moonFar.at}). With public/data/deep.json loaded the app uses newer orbits than these.`);
}

// ── 2. Radii ────────────────────────────────────────────────────────────────────────────

{
  // Mean radii, km, as JPL publishes them (ssd.jpl.nasa.gov: Planetary Physical Parameters and
  // Planetary Satellite Physical Parameters; the Sun's is the IAU 2015 nominal radius). Only
  // bodies that are close to spheres: for the rest a "radius" is a manner of speaking.
  const JPL = {
    sun: 695700, mercury: 2439.4, venus: 6051.8, earth: 6371.0084, mars: 3389.5, jupiter: 69911, saturn: 58232, uranus: 25362, neptune: 24622, pluto: 1188.3,
    moon: 1737.4, io: 1821.49, europa: 1560.8, ganymede: 2631.2, callisto: 2410.3,
    mimas: 198.2, enceladus: 252.1, tethys: 531.1, dione: 561.4, rhea: 763.5, titan: 2574.76, iapetus: 734.3,
    miranda: 235.8, ariel: 578.9, umbriel: 584.7, titania: 788.9, oberon: 761.4, triton: 1352.6, charon: 606,
  };
  const worst = worstOf();
  let same = true;
  for (const body of BODY_LIST) {
    if (drawnRadiusKm(body, false) !== body.radiusKm || sizeFactor(body, false) !== 1) same = false;
    if (JPL[body.id]) worst.take(Math.abs(body.radiusKm / JPL[body.id] - 1), body.name);
  }
  check(`drawn radius = the body's radius × ${MAP_UNITS_PER_KM}, the same scale as the distances, for all ${BODY_LIST.length} bodies`, same);
  check(`radii of the ${Object.keys(JPL).length} round bodies within 0.1 % of JPL's mean radii`, worst.value < 1e-3, `worst ${(worst.value * 100).toFixed(3)} %${worst.at ? ` (${worst.at})` : ''}`);
  const rough = BODY_LIST.filter((b) => !JPL[b.id]).map((b) => b.name);
  info(`not round, drawn as a ball of their mean radius, not compared: ${rough.join(', ')}`);

  // The giants are drawn flattened: equatorial and polar radii against Horizons' flattening.
  const flat = worstOf(), mean = worstOf();
  const list = BODY_LIST.filter((b) => b.spheroid);
  for (const body of list) {
    const [a, c] = body.spheroid;
    flat.take(Math.abs((a - c) / a - truth.rotation[body.id].flattening), body.name);
    mean.take(Math.abs(Math.cbrt(a * a * c) / body.radiusKm - 1), body.name); // the ball of the same volume
  }
  check(`flattening of ${list.map((b) => b.name).join(', ')} within 0.001 of Horizons'; same volume as the mean radius within 0.1 %`, list.length === 4 && flat.value < 1e-3 && mean.value < 1e-3,
    `worst flattening off by ${flat.value.toFixed(5)} (${flat.at}), worst volume radius off by ${(mean.value * 100).toFixed(3)} % (${mean.at})`);
  const round = Object.entries(truth.rotation).filter(([id, r]) => BODIES[id] && !BODIES[id].spheroid && JPL[id] && r.flattening > 0).sort((p, q) => q[1].flattening - p[1].flattening);
  info(`drawn as spheres though slightly flattened: ${round.map(([id, r]) => `${BODIES[id].name} ${(r.flattening * 100).toFixed(2)} %`).join(', ')}`);

  // How small things are at this scale (why the view needs markers): discs in pixels from the
  // whole-system view, 32 au up, on a screen 1,000 pixels high with a 45° field of view.
  const px = (radiusKm, fromKm) => (2 * radiusKm / fromKm) * (500 / Math.tan(22.5 * DEG));
  const au = 149597870.7;
  info(`from 32 au on a 1,000-pixel screen the true discs are: Sun ${px(695700, 32 * au).toFixed(2)} px, Jupiter ${px(69911, 32 * au).toFixed(3)} px, Earth ${px(6371, 32 * au).toFixed(4)} px`);
}

// ── 3. Orbit lines ──────────────────────────────────────────────────────────────────────

{
  const t = truth.dates[6];
  const started = performance.now();
  const lines = new Map(BODY_LIST.filter((b) => b.parent).map((b) => [b.id, orbitLine(b.id, t, false)]));
  const took = performance.now() - started;

  // (a) Every point is the body's own place at the point's own moment, and the moments rise.
  const off = worstOf();
  let ordered = true, counted = true;
  for (const [id, line] of lines) {
    const count = line.times.length;
    if (count !== (BODIES[id].parent === 'sun' ? ORBIT_POINTS.planet : ORBIT_POINTS.moon) || line.points.length !== count * 3) counted = false;
    for (let i = 0; i < count; i++) {
      if (i > 0 && !(line.times[i] > line.times[i - 1])) ordered = false;
      const p = [line.points[i * 3], line.points[i * 3 + 1], line.points[i * 3 + 2]];
      const want = BODIES[id].parent === 'sun' ? bodyPosition(id, line.times[i]) : bodyRelative(id, BODIES[id].parent, line.times[i]);
      off.take(norm(sub(p, want)), BODIES[id].name);
    }
    const period = BODIES[id].periodDays * DAY;
    // One trip, the present moment at least a quarter of a trip from either end of it.
    if (line.times[0] > t - period / 4 || line.times[count - 1] < t + period / 4 || line.times[count - 1] - line.times[0] >= period) ordered = false;
  }
  check(`every point of all ${lines.size} orbit lines is on the ephemeris path (no squeeze), in order, one trip with now well inside it`, off.value < 1e-6 && ordered && counted, `worst ${off.value.toExponential(1)} km`);

  // (b) Between points the line is a chord. How far inside the true curve does it pass?
  const chord = { planet: worstOf(), moon: worstOf() }, chordKm = { planet: worstOf(), moon: worstOf() }, spanDeg = worstOf();
  for (const [id, line] of lines) {
    const kind = BODIES[id].parent === 'sun' ? 'planet' : 'moon';
    const place = (when) => (kind === 'planet' ? bodyPosition(id, when) : bodyRelative(id, BODIES[id].parent, when));
    const count = line.times.length;
    for (let i = 0; i < count - 1; i++) {
      const a = [line.points[i * 3], line.points[i * 3 + 1], line.points[i * 3 + 2]], b = [line.points[i * 3 + 3], line.points[i * 3 + 4], line.points[i * 3 + 5]];
      spanDeg.take(angle(a, b), BODIES[id].name);
      for (const f of [0.25, 0.5, 0.75]) {
        const p = place(line.times[i] + (line.times[i + 1] - line.times[i]) * f);
        const d = fromPiece(p, a, b);
        chord[kind].take(d / norm(p), BODIES[id].name);
        chordKm[kind].take(d, BODIES[id].name);
      }
    }
  }
  check('between points, planets\' lines stay within 1/50,000 of the distance from the Sun of the true path', chord.planet.value < 2e-5,
    `worst 1/${Math.round(1 / chord.planet.value).toLocaleString('en-US')} (${chord.planet.at}); in km, worst ${km(chordKm.planet.value)} (${chordKm.planet.at})`);
  check('between points, moons\' lines stay within 1/2,500 of the distance from the planet of the true path', chord.moon.value < 4e-4,
    `worst 1/${Math.round(1 / chord.moon.value).toLocaleString('en-US')} (${chord.moon.at}); in km, worst ${km(chordKm.moon.value)} (${chordKm.moon.at})`);
  info(`widest angle between two points of a line: ${spanDeg.value.toFixed(2)}° (${spanDeg.at}); sampling all ${lines.size} lines took ${took.toFixed(0)} ms here`);

  // (c) Where an orbit does not close (it never quite does), the two ends of the line are on
  // the far side from the body. How far apart are they?
  const gap = worstOf();
  for (const [id, line] of lines) {
    const n = line.times.length - 1;
    const first = [line.points[0], line.points[1], line.points[2]], last = [line.points[n * 3], line.points[n * 3 + 1], line.points[n * 3 + 2]];
    const step = norm(sub([line.points[3], line.points[4], line.points[5]], first));
    gap.take(Math.abs(norm(sub(last, first)) - step) / norm(first), BODIES[id].name);
  }
  info(`where a line's two ends meet (half a trip from the body), the join is off by at most ${(gap.value * 100).toFixed(2)} % of the distance (${gap.at}): orbits do not repeat exactly`);
  const open = [...lines].filter(([, line]) => orbitJoin(line) > 1e-3).map(([id, line]) => `${BODIES[id].name} ${(orbitJoin(line) * 100).toFixed(2)} %`);
  info(`lines that miss themselves by more than 0.1 % are not closed with a step: they fade out towards their two ends (${open.join(', ') || 'none'})`);

  // (d) The view threads the body's own position into the line (orbitStretch says where), and
  // while the camera is beside the body a ladder of true-path points at 4, 16, 64 … radii along
  // either way (threadReach). Then the line passes through the body. Between the body and the
  // first rung, and between rungs, how far is it from the true path?
  const first = worstOf(), rungs = worstOf(), lean = worstOf();
  let threaded = true;
  for (const [id, line] of lines) {
    const body = BODIES[id];
    const place = (when) => (body.parent === 'sun' ? bodyPosition(id, when) : bodyRelative(id, body.parent, when));
    const good = orbitGoodMs(id);
    for (const dt of [0, good * 0.31, -good * 0.77, good * 0.999, -good * 0.999]) {
      const now = t + dt, k = orbitStretch(line, now);
      if (k < 0 || !(line.times[k] <= now && now < line.times[k + 1])) { threaded = false; continue; }
      const here = place(now);
      const sample = (i) => [line.points[i * 3], line.points[i * 3 + 1], line.points[i * 3 + 2]];
      // (As the view does it: the time to go a distance, from the chord the body is on.)
      const perKm = (line.times[k + 1] - line.times[k]) / norm(sub(sample(k + 1), sample(k)));
      for (const side of [-1, 1]) {
        // The points of the line on this side, outwards from the body: rungs inside the chord, then the sample.
        const stops = [{ at: now, p: here }];
        for (let j = 1; j <= THREAD_STEPS; j++) {
          const when = now + side * threadReach(body.radiusKm, j) * perKm;
          if (when > line.times[k] && when < line.times[k + 1]) stops.push({ at: when, p: place(when) });
        }
        stops.push({ at: line.times[side < 0 ? k : k + 1], p: sample(side < 0 ? k : k + 1) });
        for (let i = 0; i + 1 < stops.length; i++) {
          const mid = place((stops[i].at + stops[i + 1].at) / 2);
          const off = fromPiece(mid, stops[i].p, stops[i + 1].p);
          if (i === 0) {
            first.take(off / body.radiusKm, body.name);
            lean.take(Math.atan2(off, norm(sub(mid, here))) / DEG, body.name);
          }
          rungs.take(off / norm(sub(mid, here)), body.name);
        }
      }
    }
    if (orbitStretch(line, line.times[0] - 1) !== -1 || orbitStretch(line, line.times[line.times.length - 1]) !== -1) threaded = false;
  }
  check('the line runs through its body for as long as it is kept (a quarter trip either way); beside the body it is within 1/50 of a radius of the true path out to the first rung, and within 1/100 of the distance from the body beyond', threaded && first.value < 0.02 && rungs.value < 0.01,
    `worst ${(first.value * 100).toFixed(2)} % of a radius (${first.at}); leaves the body within ${lean.value.toFixed(2)}° of the way it is going (${lean.at}); beyond, worst 1/${Math.round(1 / rungs.value).toLocaleString('en-US')} of the distance from the body (${rungs.at})`);

  // (e) What the graphics card is given: 32-bit numbers. Measured from the Sun, Neptune's line
  // would be in steps of 500 km. The view measures each line from a point within 64 radii of
  // the body (rebaseOrbit in spaceView.ts), so the numbers near the body are small. Here the
  // worst case: the body 64 radii from that point. How much is lost, in the body's own radii?
  const lostNear = worstOf(), lostFar = worstOf(), fromSun = worstOf();
  for (const [id, line] of lines) {
    const body = BODIES[id];
    const place = (when) => (body.parent === 'sun' ? bodyPosition(id, when) : bodyRelative(id, body.parent, when));
    const here = place(t), speed = norm(sub(place(t + 1000), here));
    const base = place(t - (64 * body.radiusKm / speed) * 1000);
    const count = line.times.length;
    const lose = (point) => {
      let lost = 0;
      for (let c = 0; c < 3; c++) {
        const exact = (point[c] - base[c]) * MAP_UNITS_PER_KM;
        lost = Math.hypot(lost, (Math.fround(exact) - exact) / MAP_UNITS_PER_KM);
      }
      return lost;
    };
    lostNear.take(lose(here) / body.radiusKm, `${body.name}, its own point`);
    for (let i = 0; i < count; i++) {
      const point = [line.points[i * 3], line.points[i * 3 + 1], line.points[i * 3 + 2]];
      const lost = lose(point);
      if (norm(sub(point, here)) < 100 * body.radiusKm) lostNear.take(lost / body.radiusKm, body.name);
      lostFar.take(lost, body.name);
      let raw = 0;
      for (let c = 0; c < 3; c++) raw = Math.hypot(raw, (Math.fround(point[c] * MAP_UNITS_PER_KM) - point[c] * MAP_UNITS_PER_KM) / MAP_UNITS_PER_KM);
      fromSun.take(raw, body.name);
    }
  }
  check('32-bit line points within 100 radii of the body are good to 1/100,000 of its radius', lostNear.value < 1e-5,
    `worst 1/${Math.round(1 / lostNear.value).toLocaleString('en-US')} of a radius (${lostNear.at}); anywhere on a line ${km(lostFar.value)} (${lostFar.at}, the far side of its orbit, never seen from close by)`);
  info(`the same points measured from what the body circles would lose up to ${km(fromSun.value)} (${fromSun.at}): why they are not`);
}

// ── 3b. Depth ───────────────────────────────────────────────────────────────────────────

{
  // The camera at rest beside a body is 5 radii from its centre, and can be wheeled in to 2.
  // The near plane is NEAR_SHARE of the way to the nearest surface (tuneDepth in spaceView.ts).
  const atBody = worstOf(), atPlanet = worstOf(), atRing = worstOf();
  for (const body of BODY_LIST) {
    for (const out of [2, 5]) {
      const clear = (out - 1) * body.radiusKm, near = clear * NEAR_SHARE;
      atBody.take(depthStep(clear + body.radiusKm, near) / body.radiusKm, `${body.name} from ${out} radii`);
      // Its planet behind it (or in front): the step there against the gap between the two surfaces.
      if (body.parent && body.parent !== 'sun') {
        const planet = BODIES[body.parent];
        let least = Infinity;
        for (const t of truth.dates) least = Math.min(least, norm(bodyRelative(body.id, body.parent, t)));
        const gap = least - planet.radiusKm - body.radiusKm;
        atPlanet.take(depthStep(least + clear + planet.radiusKm, near) / gap, `${planet.name} from ${out} radii of ${body.name}`);
        // Saturn's rings from beside a moon: the step at Saturn against the gap between its cloud tops and the C ring.
        if (planet.id === 'saturn') atRing.take(depthStep(least + clear + 141000, near) / (74500 - 60268), `from ${out} radii of ${body.name}`);
      }
    }
  }
  check(`depth (near plane ${NEAR_SHARE} of the way to the nearest surface): at the body the camera is beside, a step is under 1/100,000 of its radius`, atBody.value < 1e-5, `worst 1/${Math.round(1 / atBody.value).toLocaleString('en-US')} (${atBody.at})`);
  check('depth: from beside any moon, a step at its planet is under 1/10 of the gap between the two surfaces', atPlanet.value < 0.1,
    `worst 1/${Math.round(1 / atPlanet.value).toLocaleString('en-US')} of the gap (${atPlanet.at})`);
  info(`depth cannot always tell Saturn from its rings (14,232 km apart): a step there is up to ${atRing.value.toFixed(0)} times that gap (${atRing.at}). The rings' shader works out which part of them the planet hides, and they are drawn in front of it (bodyMesh.ts)`);
  const earth = BODIES.earth.radiusKm;
  info(`beside the Earth at 5 radii: a step of ${(depthStep(4 * earth, 4 * earth * NEAR_SHARE) * 1000).toFixed(0)} m at the Earth, ${depthStep(384400, 4 * earth * NEAR_SHARE).toFixed(1)} km at the Moon`);
}

// ── 4. Enlarged mode (not the default; the visitor asks for it, and every name says ×N) ────

{
  const big = { planet: sizeFactor(BODIES.earth, true), dwarf: sizeFactor(BODIES.pluto, true), star: sizeFactor(BODIES.sun, true), moon: sizeFactor(BODIES.moon, true) };
  check('enlarged: planets and dwarf planets ×300, the Sun and moons ×30.9 (one factor, WorldWide Telescope\'s scheme)',
    Math.abs(big.planet - 300) < 1e-9 && big.dwarf === big.planet && Math.abs(big.star - (1 + 0.3 * (ENLARGE - 1))) < 1e-12 && big.moon === big.star && BODY_LIST.every((b) => sizeFactor(b, true) === big[b.kind]),
    `planets ×${big.planet.toFixed(1)}, Sun and moons ×${big.star.toFixed(2)}`);

  const moved = worstOf();
  for (const body of planets) for (const t of truth.dates) moved.take(norm(sub(drawnPositionKm(body.id, t, true), bodyPosition(body.id, t))), body.name);
  check('enlarged: no distance from the Sun changes', moved.value === 0, `worst ${moved.value} km`);

  // Every moon, at many moments round its orbit: outside its planet, with the true gap between
  // the two surfaces, in the true direction.
  let closest = { value: Infinity, at: '' }, tried = 0;
  const gapOff = worstOf(), turned = worstOf();
  for (const moon of moons) {
    const planet = BODIES[moon.parent];
    for (const t of moments(moon)) {
      const real = bodyRelative(moon.id, moon.parent, t), drawn = drawnOffsetKm(moon.id, t, true);
      const gap = norm(drawn) - drawnRadiusKm(planet, true) - drawnRadiusKm(moon, true), trueGap = norm(real) - planet.radiusKm - moon.radiusKm;
      if (gap < closest.value) closest = { value: gap, at: `${moon.name} ${day(t)}` };
      gapOff.take(Math.abs(gap - trueGap), moon.name);
      turned.take(angle(real, drawn), moon.name);
      tried++;
    }
    // (The orbit line is pushed out with the moon: same function.)
    const line = orbitLine(moon.id, truth.dates[3], true, 24);
    for (let i = 0; i < 24; i++) {
      const p = [line.points[i * 3], line.points[i * 3 + 1], line.points[i * 3 + 2]];
      gapOff.take(Math.abs(norm(p) - moonPushKm(moon, true) - norm(bodyRelative(moon.id, moon.parent, line.times[i]))), `${moon.name}'s line`);
    }
  }
  check(`enlarged: all ${moons.length} moons stay outside their planet (${tried.toLocaleString('en-US')} moments), the gap between the surfaces the true one`, closest.value > 0 && gapOff.value < 1e-3 && turned.value < 1e-9,
    `closest: ${km(closest.value)} between the surfaces (${closest.at}); gap differs from the true one by at most ${gapOff.value.toExponential(1)} km`);

  // Not asserted, said plainly: what enlarging does break.
  const overlaps = [];
  for (const planet of planets) {
    const family = moons.filter((m) => m.parent === planet.id);
    for (let i = 0; i < family.length; i++) {
      for (let j = i + 1; j < family.length; j++) {
        let least = Infinity;
        for (const t of moments(family[i]).slice(0, 49)) least = Math.min(least, norm(sub(drawnOffsetKm(family[i].id, t, true), drawnOffsetKm(family[j].id, t, true))) - drawnRadiusKm(family[i], true) - drawnRadiusKm(family[j], true));
        if (least < 0) overlaps.push(`${family[i].name}/${family[j].name}`);
      }
    }
  }
  info(`enlarged: moons that can overlap each other at some moment (they share an orbit or nearly): ${overlaps.length ? overlaps.join(', ') : 'none found'}`);
  const sunReach = drawnRadiusKm(BODIES.sun, true), mercury = 46.0e6;
  info(`enlarged: the Sun is drawn ${km(sunReach)} in radius, ${(sunReach / mercury * 100).toFixed(0)} % of Mercury's least distance; Saturn's rings grow with Saturn`);
}

// ── 5. The camera's path between two bodies ─────────────────────────────────────────────

{
  // Earth to Neptune from close by, a plain zoom, a short hop, and nothing at all: start and
  // end where asked, the look-at point never going backwards, every number finite.
  const cases = [['beside Earth to beside Neptune', 4.35e6, 30, 120], ['whole system to beside the Moon', 1.5e5, 4.8e6, 9], ['zoom only', 0, 500, 5e6], ['a short hop', 384, 30, 9], ['no move', 0, 40, 40]];
  let ok = true;
  const lengths = [];
  for (const [name, u1, w0, w1] of cases) {
    const path = zoomPath(u1, w0, w1);
    const a = path.at(0), b = path.at(1);
    if (!(Number.isFinite(path.length) && path.length >= 0)) ok = false;
    if (Math.abs(a.width / w0 - 1) > 1e-6 || Math.abs(b.width / w1 - 1) > 1e-6 || Math.abs(a.pan) > 1e-6 || Math.abs(b.pan - 1) > 1e-6) ok = false;
    let before = -1e-9, widest = 0;
    for (let i = 0; i <= 200; i++) {
      const p = path.at(i / 200);
      if (!Number.isFinite(p.pan) || !Number.isFinite(p.width) || p.width <= 0 || p.pan < before - 1e-9) ok = false;
      before = p.pan;
      widest = Math.max(widest, p.width);
    }
    if (u1 > 0 && widest > Math.max(w0, w1, u1 * 2) * 1.01) ok = false; // (zooms out no further than it needs to see both ends)
    lengths.push(`${name} ${path.length.toFixed(1)}`);
  }
  check('the zoom-and-pan path (van Wijk and Nuij) starts and ends where asked and never runs backwards', ok, `lengths: ${lengths.join(', ')}`);
}

console.log(failed ? `\n${failed} check${failed > 1 ? 's' : ''} FAILED` : '\nAll true-scale checks passed.');
process.exit(failed ? 1 : 0);

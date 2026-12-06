// scripts/check-sky-paths.mjs — `node scripts/check-sky-paths.mjs`
//
// Satellite paths in the sky view (src/data/skyPaths.ts), on the bundled catalogue, from the
// app's default ground station, against code written separately:
//   1. every streak point is where satellite.js puts the object in the Earth-fixed frame at that
//      point's time (eciToEcf), and seen from the ground station its azimuth and elevation are
//      the ones lookAngles() in data/ephemeris.ts (the card's Passes tab) gives: the streaks are
//      paths across the SKY, not orbits in space. (How far off they would be in the inertial
//      frame is printed, to show why that matters.)
//   2. none is missing and none is extra: at a run of times at 1×, 100× and 1000× (so points
//      kept from one answer to the next and objects skipped as "far below the horizon" are
//      tested too), every shown object above the sky view's horizon has a streak, every streak
//      has some of itself above the horizon, and nothing hidden by the filters is drawn;
//   3. the selected object's pass (passArc) rises and sets where findPasses() says, at the
//      horizon, with the same highest point.
// It also prints the work for each clock speed: objects, points, bytes sent, SGP4 calls and
// milliseconds per answer. Exits 1 if any check fails.

import { readFile } from 'node:fs/promises';
import { eciToEcf, ecfToLookAngles, geodeticToEcf, gstime, sgp4 } from 'satellite.js';
import { buildCatalog } from '../src/data/catalog.ts';
import { findPasses, lookAngles, makeSatrec } from '../src/data/ephemeris.ts';
import { TrailBuilder, eyeAt, passArc, sinElevation, trailPlan } from '../src/data/skyPaths.ts';

const snapshot = JSON.parse(await readFile(new URL('../public/data/satellites.json', import.meta.url), 'utf8'));
const catalog = buildCatalog(snapshot);
const records = catalog.sats.map((sat) => sat.omm);
const place = { name: 'High Point, NC', latDeg: 35.97, lonDeg: -79.99 }; // the app's default ground station
const fromMs = Date.parse(snapshot.fetchedAt) + 3 * 3.6e6; // a fixed time → the same output on every run
const RAD = Math.PI / 180, DEG = 180 / Math.PI;

let failures = 0;
const check = (ok, text) => {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${text}`);
  if (!ok) failures++;
};
const julian = (ms) => ms / 86400000 + 2440587.5;
const mesh = (ecf) => [ecf.x / 1000, ecf.z / 1000, -ecf.y / 1000]; // Earth-fixed km → the Earth mesh's axes
const site = { latitude: place.latDeg * RAD, longitude: place.lonDeg * RAD, height: 0 };
/** Azimuth and elevation of a point in the mesh's axes, seen from the real (geodetic) ground station. */
function lookFromMesh(x, y, z) {
  const ecf = { x: x * 1000, y: -z * 1000, z: y * 1000 };
  const look = ecfToLookAngles(site, ecf);
  return { az: look.azimuth * DEG, el: look.elevation * DEG };
}
const angle = (a, b) => {
  const d = Math.abs(((a - b) % 360 + 540) % 360 - 180);
  return d;
};

const satrecs = catalog.sats.map((sat) => makeSatrec(sat));
const builder = new TrailBuilder();
builder.load(records);
const everyone = new Uint8Array(records.length).fill(1);
const eye = eyeAt(place.latDeg, place.lonDeg);

// ---- 1. the points are the Earth-fixed path, seen from the ground ---------------------------
console.log(`\n1. Streak points against satellite.js and lookAngles(), from ${place.name}, ${new Date(fromMs).toISOString().slice(0, 16)} UTC`);
const plan1 = trailPlan(1);
const first = builder.build({ type: 'trails', seq: 1, timeMs: fromMs, dir: 1, plan: plan1, latDeg: place.latDeg, lonDeg: place.lonDeg, mask: everyone });
let worstKm = 0, worstLook = 0, worstInertial = 0, compared = 0;
for (let n = 0, w = 0; n < first.objects.length; n++) {
  const i = first.objects[n];
  for (let j = 0; j < first.counts[n]; j++, w++) {
    if (n % 7 !== 0 || first.info[w * 3 + 1] < 0) continue; // every seventh streak is plenty
    const t = first.baseMs + first.info[w * 3] * 1000;
    const p = sgp4(satrecs[i], (julian(t) - satrecs[i].jdsatepoch) * 1440).position;
    const truth = mesh(eciToEcf(p, gstime(julian(t))));
    const x = first.positions[w * 3], y = first.positions[w * 3 + 1], z = first.positions[w * 3 + 2];
    worstKm = Math.max(worstKm, Math.hypot(x - truth[0], y - truth[1], z - truth[2]) * 1000);
    const drawn = lookFromMesh(x, y, z);
    const look = lookAngles(satrecs[i], t, place);
    if (look && look.elDeg > 5 && drawn.el > 5) {
      worstLook = Math.max(worstLook, Math.abs(drawn.el - look.elDeg), angle(drawn.az, look.azDeg) * Math.cos(look.elDeg * RAD));
      // The same point left in the inertial frame of the streak's head (what an orbit drawn in
      // space would show): turned by the Earth's rotation since then.
      const inertial = mesh(eciToEcf(p, gstime(julian(first.baseMs))));
      const off = lookFromMesh(...inertial);
      worstInertial = Math.max(worstInertial, Math.abs(off.el - look.elDeg) + angle(off.az, look.azDeg) * Math.cos(look.elDeg * RAD));
    }
    compared++;
  }
}
console.log(`  ${compared} points compared: worst ${worstKm.toFixed(3)} km from satellite.js, ${worstLook.toFixed(3)}° from lookAngles()`);
console.log(`  (left in the inertial frame instead, the worst would be ${worstInertial.toFixed(2)}° off)`);
check(compared > 1000, 'enough points compared');
check(worstKm < 0.02, 'every point is the Earth-fixed position at its own time, within 20 m (float32)');
check(worstLook < 0.01, 'azimuth and elevation agree with lookAngles() within 0.01°');

// ---- 2. none missing, none extra --------------------------------------------------------------
console.log('\n2. Which objects get a streak, over a run of answers at three clock speeds');
// A filter: hide every second object, as a type filter would hide some.
const half = new Uint8Array(records.length);
for (let i = 0; i < half.length; i++) half[i] = i % 2;
const SPEEDS = [1, 100, 1000];
const work = [];
for (const speed of SPEEDS) {
  const runner = new TrailBuilder();
  runner.load(records);
  const plan = trailPlan(speed);
  let t = fromMs + speed * 1000; // a different stretch of sky for each speed
  let missing = 0, extra = 0, hidden = 0, answers = 0, steady = { ms: 0, sgp4: 0, objects: 0, points: 0, bytes: 0, n: 0 };
  // An answer every half second of real time, for 30 answers.
  for (let n = 0; n < 30; n++, t += speed * 500) {
    const mask = n < 20 ? everyone : half; // the filter is switched on two thirds of the way through
    const reply = runner.build({ type: 'trails', seq: n, timeMs: t, dir: 1, plan, latDeg: place.latDeg, lonDeg: place.lonDeg, mask });
    answers++;
    const drawn = new Set(reply.objects);
    if (n % 3 === 0) {
    // Independent (every third answer: it is the slow part): the elevation of every object at the head's grid time, from satellite.js.
    const kHead = Math.floor(t / plan.stepMs) * plan.stepMs;
    const gmst = gstime(julian(kHead));
    for (let i = 0; i < satrecs.length; i++) {
      const p = sgp4(satrecs[i], (julian(kHead) - satrecs[i].jdsatepoch) * 1440)?.position;
      if (!p || !Number.isFinite(p.x + p.y + p.z)) continue;
      const [x, y, z] = mesh(eciToEcf(p, gmst));
      const el = Math.asin(Math.max(-1, Math.min(1, sinElevation(eye, x, y, z)))) * DEG;
      if (!mask[i] && drawn.has(i)) hidden++;
      if (mask[i] && el > 0.05 && !drawn.has(i)) missing++;
    }
    }
    for (let o = 0, w = 0; o < reply.objects.length; o++) {
      let up = false;
      for (let j = 0; j < reply.counts[o]; j++, w++) if (sinElevation(eye, reply.positions[w * 3], reply.positions[w * 3 + 1], reply.positions[w * 3 + 2]) > 0) up = true;
      if (!up) extra++;
    }
    if (n >= 10 && n < 20) {
      steady.ms += reply.stats.ms;
      steady.sgp4 += reply.stats.sgp4;
      steady.objects += reply.stats.objects;
      steady.points += reply.stats.points;
      steady.bytes += reply.positions.byteLength + reply.info.byteLength + reply.objects.byteLength + reply.counts.byteLength;
      steady.n++;
    }
    if (n === 0) work.push({ speed, firstMs: reply.stats.ms, firstSgp4: reply.stats.sgp4, checked: reply.stats.checked });
  }
  check(missing === 0, `${speed}×: every shown object above the horizon has a streak (${answers} answers; missing ${missing})`);
  check(extra === 0, `${speed}×: every streak has some of itself above the horizon (extra ${extra})`);
  check(hidden === 0, `${speed}×: nothing hidden by the filter is drawn (${hidden})`);
  Object.assign(work[work.length - 1], {
    plan,
    objects: Math.round(steady.objects / steady.n), points: Math.round(steady.points / steady.n),
    bytes: Math.round(steady.bytes / steady.n), sgp4: Math.round(steady.sgp4 / steady.n), ms: steady.ms / steady.n,
  });
}
console.log('\n  The work per answer (everything shown; the steady state is answers 11–20, every half second of real time):');
for (const w of work) {
  console.log(`  ${String(w.speed).padStart(4)}×  streak ${w.plan.spanMs / 60000} min, a point every ${w.plan.stepMs / 1000} s:`
    + ` ${w.objects} streaks, ${w.points} points, ${(w.bytes / 1024).toFixed(0)} kB sent, ${w.sgp4} SGP4 calls, ${w.ms.toFixed(1)} ms`
    + `  (the first answer: ${w.firstSgp4} SGP4 calls for ${w.checked} heights, ${w.firstMs.toFixed(0)} ms)`);
}

// ---- 3. the selected object's pass -----------------------------------------------------------
console.log('\n3. The pass of the Space Station');
const iss = catalog.byName.get('ISS (ZARYA)')?.[0];
if (!iss) throw new Error('The snapshot has no ISS (ZARYA)');
const rec = makeSatrec(iss);
const passes = findPasses(rec, place, fromMs, 48, 3);
check(passes.length > 0, `findPasses() finds passes in the next two days (${passes.length})`);
for (const pass of passes.slice(0, 2)) {
  // Before it (the next pass) and in the middle of it (the pass it is on).
  for (const [when, at] of [['before', pass.startMs - 5 * 60000], ['during', (pass.startMs + pass.endMs) / 2]]) {
    const arc = passArc(rec, place, at);
    if (!arc) {
      check(false, `passArc() finds the pass ${when} it`);
      continue;
    }
    const riseEl = lookAngles(rec, arc.riseMs, place).elDeg, setEl = lookAngles(rec, arc.setMs, place).elDeg;
    check(Math.abs(arc.riseMs - pass.startMs) < 3000 && Math.abs(arc.setMs - pass.endMs) < 3000,
      `${when}: rises and sets within 3 s of findPasses() (${((arc.riseMs - pass.startMs) / 1000).toFixed(1)} s, ${((arc.setMs - pass.endMs) / 1000).toFixed(1)} s)`);
    check(Math.abs(riseEl) < 0.1 && Math.abs(setEl) < 0.1, `${when}: at the horizon at both ends (${riseEl.toFixed(3)}°, ${setEl.toFixed(3)}°)`);
    check(Math.abs(arc.peakElDeg - pass.peakElDeg) < 0.5, `${when}: highest at ${arc.peakElDeg.toFixed(1)}° (findPasses: ${pass.peakElDeg.toFixed(1)}°)`);
    // Each sample is the Earth-fixed position at its time.
    let worst = 0;
    for (let n = 0; n < arc.times.length; n += 5) {
      const p = sgp4(rec, (julian(arc.times[n]) - rec.jdsatepoch) * 1440).position;
      const truth = mesh(eciToEcf(p, gstime(julian(arc.times[n]))));
      worst = Math.max(worst, Math.hypot(arc.positions[n * 3] - truth[0], arc.positions[n * 3 + 1] - truth[1], arc.positions[n * 3 + 2] - truth[2]) * 1000);
    }
    check(worst < 0.02, `${when}: the path is Earth-fixed (worst ${worst.toFixed(3)} km)`);
  }
}
const geo = catalog.sats.find((sat) => sat.orbitClass === 'GEO' && Math.abs(sat.inclinationDeg) < 0.1 && (lookAngles(makeSatrec(sat), fromMs, place)?.elDeg ?? -1) > 10);
if (geo) check(passArc(makeSatrec(geo), place, fromMs) === null, `a geostationary satellite (${geo.name}) has no pass to draw: it never sets`);

console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll sky-path checks passed');
process.exit(failures ? 1 : 0);

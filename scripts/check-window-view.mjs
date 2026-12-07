// scripts/check-window-view.mjs — `node scripts/check-window-view.mjs`
//
// A launch window in the picture (src/data/windowView.ts), checked against code written here:
//   a. the Earth-fixed identity: the modelled climb for two lift-off times Δ apart, sampled at the
//      same time after lift-off, is the same point in Earth-fixed coordinates (within metres), for
//      several Δ and pads; so seen from the ground every minute of a window flies ONE arc;
//   b. the inertial rotation: the same two points differ by a turn of ω·Δ about the Earth's axis
//      (ω = 0.25° a minute), so seen from space the minutes fan out;
//   c. the sky arc: a Cape Canaveral climb to the Space Station's orbit seen from High Point, NC
//      (35.96 N, 80.0 W): the module's azimuth and elevation agree with an independent
//      topocentric computation (its own sidereal time, Earth-fixed frame and east-north-up axes)
//      on the sky view's sphere, and with satellite.js's look angles from the true (geodetic)
//      place within the sky view's known offset; its rise and set are where the elevation
//      crosses zero; it is the same arc for every minute of the window, only later;
//   d. which minutes are drawn: never more than 48, always the chosen one and every run's edges
//      when they fit.
// Exits 1 if any check fails.

import { ecfToLookAngles, gstime } from 'satellite.js';
import { ascentState } from '../src/data/ascent.ts';
import { ORBITS, PADS, plannedLaunch, planOrbit } from '../src/data/cola.ts';
import { eyeAt } from '../src/data/skyPaths.ts';
import { climbAt, lookFromEye, MAX_LINES, meshAt, periodS, pickMinutes, SIDEREAL_RATE, skyClimb } from '../src/data/windowView.ts';

const RAD = Math.PI / 180, DEG = 180 / Math.PI;
let failures = 0;
const check = (ok, text) => {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${text}`);
  if (!ok) failures++;
};
const julian = (ms) => ms / 86400000 + 2440587.5;
/** Inertial km → Earth-fixed km by satellite.js's sidereal time (what turns the globe). */
const fixed = ([x, y, z], tMs) => {
  const g = gstime(julian(tMs)), c = Math.cos(g), s = Math.sin(g);
  return [x * c + y * s, -x * s + y * c, z];
};
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const turn = ([x, y, z], angle) => [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle), z];

const T1 = Date.UTC(2026, 11, 12, 18, 7, 30); // a fixed lift-off: the same output on every run
const plan = (padId, preset) => {
  const pad = PADS.find((p) => p.id === padId);
  const choice = ORBITS.find((o) => o.preset === preset);
  const orbit = planOrbit(pad, choice);
  return plannedLaunch(pad, choice, orbit, T1, { startMs: T1, endMs: T1 + 7200000 });
};

// ---------------------------------------------------------------- a and b
console.log('a, b. One path on the ground, a fan in space');
const cases = [['slc40', 'iss'], ['slc40', 'starlink'], ['slc4e', 'sso'], ['lc39a', 'gto']];
const deltas = [30, 37 * 60, 2 * 3600, 4 * 3600]; // seconds
for (const [padId, preset] of cases) {
  const launch = plan(padId, preset);
  let worstFixed = 0, worstTurn = 0, worstNaive = 0;
  for (const delta of deltas) {
    const a1 = climbAt(launch, T1), a2 = climbAt(launch, T1 + delta * 1000);
    const span = a1.burnS + periodS(a1);
    for (let k = 0; k <= 200; k++) {
      const tau = (span * k) / 200;
      const p1 = ascentState(a1, T1 + tau * 1000).pos, p2 = ascentState(a2, T1 + delta * 1000 + tau * 1000).pos;
      worstFixed = Math.max(worstFixed, dist(fixed(p1, T1 + tau * 1000), fixed(p2, T1 + delta * 1000 + tau * 1000)));
      worstTurn = Math.max(worstTurn, dist(turn(p1, SIDEREAL_RATE * delta), p2));
      worstNaive = Math.max(worstNaive, dist(p1, p2));
    }
  }
  const name = `${PADS.find((p) => p.id === padId).short}, ${preset}`;
  check(worstFixed < 0.005, `${name}: Earth-fixed, lift-offs 30 s to 4 h apart at the same time after lift-off: worst ${(worstFixed * 1000).toFixed(3)} m apart`);
  check(worstTurn < 0.005, `${name}: inertial, the later path is the earlier turned by ω·Δ about the axis: worst ${(worstTurn * 1000).toFixed(3)} m (unturned they are up to ${Math.round(worstNaive)} km apart)`);
}
// The module's own Earth-fixed drawing (the mesh axes the sky arc is drawn in) obeys it too.
{
  const launch = plan('slc40', 'iss');
  const a1 = climbAt(launch, T1), a2 = climbAt(launch, T1 + 5400000);
  const m1 = new Float64Array(3), m2 = new Float64Array(3);
  let worst = 0;
  for (let tau = 0; tau < 6000; tau += 37) {
    meshAt(a1, T1 + tau * 1000, m1, 0);
    meshAt(a2, T1 + 5400000 + tau * 1000, m2, 0);
    worst = Math.max(worst, dist(m1, m2) * 1000);
  }
  check(worst < 0.005, `meshAt (the globe's own axes): lift-offs 90 min apart, worst ${(worst * 1000).toFixed(3)} m apart`);
}

// ---------------------------------------------------------------- c
console.log('c. The arc across the sky of High Point, NC, for a Cape Canaveral climb to the Station\'s orbit');
const station = { latDeg: 35.96, lonDeg: -80.0 };
const eye = eyeAt(station.latDeg, station.lonDeg);
const launch = plan('slc40', 'iss');
const a1 = climbAt(launch, T1);
const arc = skyClimb(a1, eye);
check(arc !== null, 'the climb comes above the horizon');

/** Independent: sidereal time (IAU 1982, written out), Earth-fixed, east-north-up on the sky view's sphere (6,373 km). */
function topocentric(posKm, tMs) {
  const T = (julian(tMs) - 2451545) / 36525;
  const seconds = 67310.54841 + (876600 * 3600 + 8640184.812866) * T + 0.093104 * T * T - 6.2e-6 * T * T * T;
  const theta = ((((seconds % 86400) + 86400) % 86400) / 240) * RAD;
  const X = posKm[0] * Math.cos(theta) + posKm[1] * Math.sin(theta);
  const Y = -posKm[0] * Math.sin(theta) + posKm[1] * Math.cos(theta);
  const Z = posKm[2];
  const phi = station.latDeg * RAD, lam = station.lonDeg * RAD, R = 6373;
  const o = [R * Math.cos(phi) * Math.cos(lam), R * Math.cos(phi) * Math.sin(lam), R * Math.sin(phi)];
  const d = [X - o[0], Y - o[1], Z - o[2]];
  const e = -Math.sin(lam) * d[0] + Math.cos(lam) * d[1];
  const n = -Math.sin(phi) * Math.cos(lam) * d[0] - Math.sin(phi) * Math.sin(lam) * d[1] + Math.cos(phi) * d[2];
  const u = Math.cos(phi) * Math.cos(lam) * d[0] + Math.cos(phi) * Math.sin(lam) * d[1] + Math.sin(phi) * d[2];
  return { azDeg: ((Math.atan2(e, n) * DEG) + 360) % 360, elDeg: Math.atan2(u, Math.hypot(e, n)) * DEG, ecf: [X, Y, Z] };
}
const angleBetween = (p, q) => {
  const v = (l) => [Math.cos(l.elDeg * RAD) * Math.sin(l.azDeg * RAD), Math.cos(l.elDeg * RAD) * Math.cos(l.azDeg * RAD), Math.sin(l.elDeg * RAD)];
  const a = v(p), b = v(q);
  return Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) * DEG;
};
if (arc) {
  let worst = 0, worstGeodetic = 0;
  for (let k = 0; k < arc.times.length; k++) {
    const mine = lookFromEye(eye, arc.positions[k * 3], arc.positions[k * 3 + 1], arc.positions[k * 3 + 2]);
    const truth = topocentric(ascentState(a1, arc.times[k]).pos, arc.times[k]);
    worst = Math.max(worst, angleBetween(mine, truth));
    // satellite.js from the true place on the ellipsoid: differs by the sky view's spherical stand-in (about 20 km).
    const look = ecfToLookAngles({ latitude: station.latDeg * RAD, longitude: station.lonDeg * RAD, height: 0 }, { x: truth.ecf[0], y: truth.ecf[1], z: truth.ecf[2] });
    worstGeodetic = Math.max(worstGeodetic, angleBetween(mine, { azDeg: look.azimuth * DEG, elDeg: look.elevation * DEG }));
  }
  check(worst < 0.02, `${arc.times.length} samples: azimuth and elevation within ${worst.toFixed(4)}° of the independent computation`);
  check(worstGeodetic < 3, `and within ${worstGeodetic.toFixed(2)}° of satellite.js's look angles from the geodetic place (the sky view stands on a sphere, about 20 km from it: most near the horizon)`);
  const el = (ms) => topocentric(ascentState(a1, ms).pos, ms).elDeg;
  check(el(arc.appearMs - 500) < 0 && el(arc.appearMs + 500) > 0, `it appears at T+${((arc.appearMs - T1) / 1000).toFixed(1)} s, where the elevation crosses 0 (${el(arc.appearMs - 500).toFixed(3)}° half a second before, ${el(arc.appearMs + 500).toFixed(3)}° after)`);
  const ends = arc.leaveMs >= T1 + (a1.burnS + periodS(a1)) * 1000 - 1;
  check(ends || (el(arc.leaveMs - 500) > 0 && el(arc.leaveMs + 500) < 0), `it leaves the sky at T+${((arc.leaveMs - T1) / 1000).toFixed(1)} s${ends ? ' (the end of the drawn span)' : ', where the elevation crosses 0'}`);
  const look = (ms) => topocentric(ascentState(a1, ms).pos, ms);
  const atPeak = look(arc.peakMs);
  check(Math.abs(atPeak.elDeg - arc.peakElDeg) < 0.02 && look(arc.peakMs - 20000).elDeg < atPeak.elDeg && look(arc.peakMs + 20000).elDeg < atPeak.elDeg,
    `highest at T+${((arc.peakMs - T1) / 1000).toFixed(0)} s, ${arc.peakElDeg.toFixed(2)}° up, azimuth ${atPeak.azDeg.toFixed(1)}° (independent: ${atPeak.elDeg.toFixed(2)}°)`);
  console.log(`        appears in the ${Math.round(look(arc.appearMs + 1000).azDeg)}° direction, ${arc.engineOffMs ? `engine off in view at T+${Math.round((arc.engineOffMs - T1) / 1000)} s, ` : ''}${arc.ticks.length / 6} minute ticks`);
  // Every minute of a window crosses this sky the same way: the arc of a lift-off 47.5 min later is the same arc, 47.5 min later.
  const later = skyClimb(climbAt(launch, T1 + 2850000), eye);
  let same = later !== null && Math.abs(later.appearMs - arc.appearMs - 2850000) < 100 && Math.abs(later.leaveMs - arc.leaveMs - 2850000) < 100 && Math.abs(later.peakElDeg - arc.peakElDeg) < 1e-3;
  if (same) for (let k = 0; k < arc.positions.length; k++) same &&= Math.abs(arc.positions[k] - later.positions[k]) < 1e-5; // 1e-5 scene units = 1 cm
  check(same, 'a lift-off 47.5 min later draws the same arc (to a centimetre), its times 47.5 min later');
}
// From a station the climb never reaches: no arc.
check(skyClimb(a1, eyeAt(-33.9, 151.2)) === null, 'seen from Sydney the same climb never comes above the horizon: no arc');

// ---------------------------------------------------------------- d
console.log('d. The minutes drawn');
{
  const n = 241;
  const blocked = new Uint8Array(n);
  for (const [from, to] of [[10, 30], [31, 31], [100, 150], [200, 240]]) for (let c = from; c <= to; c++) blocked[c] = 1;
  const pick = pickMinutes(blocked, 57);
  const edges = [0, 9, 10, 31, 32, 99, 100, 150, 151, 199, 200, 240];
  check(pick.length === MAX_LINES && pick.includes(57) && edges.every((c) => pick.includes(c)) && new Set(pick).size === pick.length,
    `${n} lift-off times, four closures: ${pick.length} lines, the chosen minute and every run's first and last among them`);
  const busy = new Uint8Array(n);
  for (let c = 0; c < n; c += 2) busy[c] = 1; // 241 runs
  const thin = pickMinutes(busy, 120);
  check(thin.length <= MAX_LINES && thin.includes(120), `241 runs of one minute: ${thin.length} lines, the chosen one kept`);
  check(pickMinutes(new Uint8Array(31), 3).length === 31, 'a short window (31 lift-off times): every one drawn');
}

console.log(failures ? `\n${failures} check(s) failed` : '\nAll window-view checks passed');
process.exit(failures ? 1 : 0);

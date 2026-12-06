// Checks for launch collision avoidance (src/hashing/cola.ts, src/worker/colaJob.ts, src/data/cola.ts)
// — `npm run check` runs this.
//
//   1. the distances are the rule's (14 CFR 450.169), and each kind of object gets its own;
//   2. a known geometry: an object placed on one candidate's path closes that lift-off time and
//      no far one; an object 100 km off the path closes it as a crewed station and not as a
//      satellite; debris 1 km off closes it, 10 km off does not; nothing counts below 150 km;
//   3. the spatial hash finds exactly what brute force finds: on a crowded synthetic sky, and on
//      the real catalogue through the worker's own pipeline (objects out of reach left out, SGP4
//      every few minutes with Hermite steps between) against brute force with SGP4 at every step;
//   4. the cubic Hermite steps stay within metres of SGP4 on the real catalogue;
//   5. the planner's pads fly where their ranges allow; windows, closures and "then and now".
// Exits 1 on any failure.

import { readFile } from 'node:fs/promises';
import { sgp4 } from 'satellite.js';
import { COLA_KM, ColaScreen, DEBRIS, HORIZON_S, INHABITABLE, SATELLITE, SCREEN_FROM_KM, SKIP } from '../src/hashing/cola.ts';
import { COARSE_S, CATALOGUE_STEP_S, liftoffs, prepareJob, SgpCatalogue, vehicleTracks, withinReach } from '../src/worker/colaJob.ts';
import { atStation, closuresOf, colaKind, ORBITS, PADS, planOrbit, plannedLaunch, sinceYear, windowOf } from '../src/data/cola.ts';
import { ascentState, planAscent } from '../src/data/ascent.ts';
import { categorize } from '../src/data/categorize.ts';
import { buildSatrecs, minutesSinceEpoch } from '../src/worker/propagate.ts';

let failed = 0;
const ok = (pass, what, detail = '') => {
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${what}${detail ? `  — ${detail}` : ''}`);
  if (!pass) failed++;
};
const MU = 398600.4418;
const pad = (id) => PADS.find((p) => p.id === id);
const orbit = (preset) => ORBITS.find((o) => o.preset === preset);
const same = (p, q) => p.length === q.length && p.every((a, i) => a.candidate === q[i].candidate && a.object === q[i].object && a.missKm === q[i].missKm && a.tcaMs === q[i].tcaMs && a.kind === q[i].kind);

// ---- 1. the rule's distances, and who gets which ----------------------------------------------
ok(COLA_KM[INHABITABLE] === 200 && COLA_KM[SATELLITE] === 25 && COLA_KM[DEBRIS] === 2.5, '450.169(a): 200 km crewed, 25 km satellites, 2.5 km debris');
ok(SCREEN_FROM_KM === 150 && HORIZON_S === 3 * 3600, '450.169(b)(2), (d): from 150 km, for 3 hours after lift-off');
{
  const fact = (type, status) => ({ type, status, owner: 'US', launchDate: '2020-01-01', launchSite: 'AFETR', rcs: null });
  const cases = [
    ['the Space Station', { category: 'Space Stations', name: 'ISS (ZARYA)' }, fact('PAY', '+'), INHABITABLE],
    ['Tiangong', { category: 'Space Stations', name: 'CSS (TIANHE)' }, undefined, INHABITABLE],
    ['a crewed Soyuz', { category: 'Space Stations', name: 'SOYUZ-MS 29' }, fact('PAY', '+'), INHABITABLE],
    ['a cargo craft (no one aboard)', { category: 'Space Stations', name: 'PROGRESS-MS 34' }, fact('PAY', '+'), SATELLITE],
    ['a small satellite let go from the ISS', { category: 'Space Stations', name: 'ISS OBJECT YM' }, undefined, SATELLITE],
    ['a working Starlink', { category: 'Starlink', name: 'STARLINK-1007' }, fact('PAY', '+'), SATELLITE],
    ['an object with no facts (stricter: satellite)', { category: 'Other', name: 'OBJECT A' }, undefined, SATELLITE],
    ['a fragment', { category: 'Debris', name: 'FENGYUN 1C DEB' }, fact('DEB', ''), DEBRIS],
    ['a spent stage', { category: 'Other', name: 'SL-16 R/B' }, fact('R/B', ''), DEBRIS],
    ['a dead satellite', { category: 'Other', name: 'OLD SAT' }, fact('PAY', '-'), DEBRIS],
  ];
  const wrong = cases.filter(([, sat, f, want]) => colaKind(sat, f) !== want).map(([name]) => name);
  ok(wrong.length === 0, 'each object gets its distance', wrong.length ? `wrong: ${wrong.join(', ')}` : cases.map(([name]) => name).join('; '));
  const at = [['ISS (NAUKA)', true], ['DRAGON CRS-35', true], ['ISS OBJECT YP', false]].filter(([name, want]) => atStation({ category: 'Space Stations', name }) !== want);
  ok(at.length === 0 && !atStation({ category: 'Starlink', name: 'STARLINK-1007' }), '450.169(c): a launch to a station does not count what is docked there, but does count what was let go from it', at.map(([name]) => name).join(', '));
}

// ---- 2. a known geometry ------------------------------------------------------------------------
// A planned launch from Florida into a 400 km orbit at 53°, a 20-minute window, a lift-off every 30 s.
const florida = pad('slc40');
const custom = { ...orbit('custom'), heightKm: 400, inclinationDeg: 53 };
const plan = planOrbit(florida, custom);
const start = Date.UTC(2026, 11, 6, 14, 0);
const launch = plannedLaunch(florida, custom, plan, start, { startMs: start, endMs: start + 20 * 60000 });
const times = liftoffs(start, start + 20 * 60000, 30);
const { tracks, ascents } = vehicleTracks(launch, times);
ok(tracks.length === 41 && times.length === 41, 'a 20-minute window is 41 lift-off times, 30 s apart');

/** A circular orbit through point P (km) at time T, crossing at right angles to the direction `along`; `lift` km above P. */
function crossing(P, along, T, lift = 0) {
  const rP = Math.hypot(...P);
  const u = P.map((x) => x / rP);
  // Q = u × along, normalised: perpendicular to the radius and to the rocket's motion.
  let q = [u[1] * along[2] - u[2] * along[1], u[2] * along[0] - u[0] * along[2], u[0] * along[1] - u[1] * along[0]];
  const nq = Math.hypot(...q);
  q = q.map((x) => x / nq);
  const r = rP + lift, w = Math.sqrt(MU / (r * r * r));
  return {
    at(tMs, pos, vel, k) {
      const a = w * (tMs - T) / 1000, c = Math.cos(a), s = Math.sin(a);
      for (let i = 0; i < 3; i++) {
        pos[k + i] = r * (c * u[i] + s * q[i]);
        if (vel) vel[k + i] = r * w * (-s * u[i] + c * q[i]);
      }
    },
  };
}
const vehicleAt = (c, tMs) => ascentState(ascents[c], tMs).pos;
const directionAt = (c, tMs) => {
  const a = vehicleAt(c, tMs - 500), b = vehicleAt(c, tMs + 500);
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], n = Math.hypot(...d);
  return d.map((x) => x / n);
};
const through = (c, afterS, lift = 0) => {
  const T = times[c] + afterS * 1000;
  return crossing(vehicleAt(c, T), directionAt(c, T), T, lift);
};

/** A catalogue of analytic orbits (exact = sampled: what the screening's own logic is tested against). */
class OrbitSky {
  constructor(orbits) {
    this.orbits = orbits;
    this.count = orbits.length;
  }
  sample(tMs, pos, vel, valid) {
    this.orbits.forEach((o, i) => {
      o.at(tMs, pos, vel, 3 * i);
      valid[i] = 1;
    });
  }
  exact(i, tMs, out) {
    this.orbits[i].at(tMs, out, null, 0);
    return true;
  }
}
const screenAll = (sky, kinds, method = 'hash') => {
  const screen = new ColaScreen(sky, tracks, Uint8Array.from(kinds), CATALOGUE_STEP_S, method);
  for (let k = 0; k < screen.steps; k++) screen.step(k);
  return screen;
};
const blockedBy = (conflicts, object) => [...new Set(conflicts.filter((c) => c.object === object).map((c) => c.candidate))].sort((a, b) => a - b);
{
  const sky = new OrbitSky([
    through(10, 1800), // 0: right through candidate 10's path, half an hour after its lift-off
    through(20, 2400, 100), // 1: 100 km above candidate 20's path
    through(25, 3000, 1), // 2: 1 km above candidate 25's path
    through(30, 3600, 10), // 3: 10 km above candidate 30's path
    through(35, 120), // 4: on candidate 35's path two minutes after lift-off, below 150 km
  ]);
  const altAt120 = ascentState(ascents[35], times[35] + 120000).altKm;
  const asSatellites = screenAll(sky, [SATELLITE, SATELLITE, DEBRIS, DEBRIS, SATELLITE]).conflicts();
  const hit = asSatellites.find((c) => c.object === 0 && c.candidate === 10);
  ok(!!hit && hit.missKm < 0.05 && Math.abs(hit.tcaMs - (times[10] + 1800000)) < 200, 'an object on a path closes that lift-off time, at the right moment', hit ? `miss ${(hit.missKm * 1000).toFixed(1)} m at T+${((hit.tcaMs - times[10]) / 1000).toFixed(1)} s` : 'not found');
  ok(!blockedBy(asSatellites, 0).some((c) => Math.abs(c - 10) > 1), 'and no lift-off time far from it', `closes ${blockedBy(asSatellites, 0).join(', ')}`);
  ok(blockedBy(asSatellites, 1).length === 0, 'a satellite 100 km off the path closes nothing (25 km)');
  ok(blockedBy(asSatellites, 2).includes(25), 'debris 1 km off the path closes it (2.5 km)', `${asSatellites.find((c) => c.object === 2)?.missKm.toFixed(3)} km`);
  ok(blockedBy(asSatellites, 3).length === 0, 'debris 10 km off the path does not');
  ok(blockedBy(asSatellites, 4).length === 0 && altAt120 < SCREEN_FROM_KM, 'nothing counts below 150 km (450.169(d))', `the rocket is at ${altAt120.toFixed(0)} km at T+2 min`);
  const asStation = screenAll(sky, [SATELLITE, INHABITABLE, DEBRIS, SATELLITE, SATELLITE]).conflicts();
  ok(blockedBy(asStation, 1).includes(20), 'the same object 100 km off, as a crewed station, closes it (200 km)', `${asStation.find((c) => c.object === 1 && c.candidate === 20)?.missKm.toFixed(1)} km`);
  ok(blockedBy(asStation, 3).includes(30), 'and the object 10 km off, as a satellite, closes it (25 km)');
}

// ---- 3a. hash = brute force on a crowded synthetic sky -----------------------------------------
{
  let seed = 987654321;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
  const orbits = [];
  const kinds = [];
  for (let i = 0; i < 3000; i++) {
    // Random circular orbits from 300 to 500 km, through a random point at a random time.
    const z = rnd() * 2 - 1, th = rnd() * 2 * Math.PI, s = Math.sqrt(1 - z * z);
    const r = 6371 + 300 + rnd() * 200;
    const P = [r * s * Math.cos(th), r * s * Math.sin(th), r * z];
    const a = [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5];
    orbits.push(crossing(P, a, start + rnd() * 3 * 3600000));
    kinds.push(i % 50 === 0 ? INHABITABLE : i % 3 === 0 ? DEBRIS : i % 97 === 0 ? SKIP : SATELLITE);
  }
  const sky = new OrbitSky(orbits);
  let t = performance.now();
  const hash = screenAll(sky, kinds, 'hash');
  const hashMs = performance.now() - t;
  t = performance.now();
  const brute = screenAll(sky, kinds, 'brute');
  const bruteMs = performance.now() - t;
  const h = hash.conflicts(), b = brute.conflicts();
  ok(same(h, b) && h.length > 50, 'crowded synthetic sky: the hash finds exactly what brute force finds',
    `${h.length} conflicts on ${new Set(h.map((c) => c.candidate)).size} of 41 lift-off times; ${hash.counts.examined.toLocaleString()} pairs examined vs ${brute.counts.examined.toLocaleString()}; ${hashMs.toFixed(0)} ms vs ${bruteMs.toFixed(0)} ms`);
}

// ---- 3b, 4. the real catalogue, through the worker's own pipeline ------------------------------
{
  const snapshot = JSON.parse(await readFile(new URL('../public/data/satellites.json', import.meta.url), 'utf8'));
  // Every fifth object (and every crewed one), so brute force stays quick.
  const records = snapshot.objects.filter((rec, i) => i % 5 === 0 || categorize(rec) === 'Space Stations');
  const satrecs = buildSatrecs(records);
  const kinds = Uint8Array.from(records, (rec) => colaKind({ category: categorize(rec), name: rec.OBJECT_NAME }, undefined));

  /** Brute force's catalogue: SGP4 itself at every step, nothing left out. */
  class DirectSgp {
    constructor() { this.count = satrecs.length; }
    sample(tMs, pos, vel, valid) {
      for (let i = 0; i < this.count; i++) {
        const s = sgp4(satrecs[i], minutesSinceEpoch(satrecs[i], tMs));
        const good = s && s.position && Number.isFinite(s.position.x) && s.velocity && Number.isFinite(s.velocity.x);
        valid[i] = good ? 1 : 0;
        if (!good) continue;
        pos.set([s.position.x, s.position.y, s.position.z], 3 * i);
        vel.set([s.velocity.x, s.velocity.y, s.velocity.z], 3 * i);
      }
    }
    exact(i, tMs, out) {
      const p = sgp4(satrecs[i], minutesSinceEpoch(satrecs[i], tMs))?.position;
      if (!p || !Number.isFinite(p.x)) return false;
      out.set([p.x, p.y, p.z]);
      return true;
    }
  }

  const base = { ...plannedLaunch(florida, custom, plan, start, { startMs: start, endMs: start }), info: undefined };
  const at = Date.parse('2026-11-17T06:00:00Z'); // a few hours after the snapshot's elements
  for (const [name, plan2] of [
    ['into the Starlink shell (550 km, 53°)', { inclinationDeg: 53, insertionKm: 550, south: false, basis: 'test' }],
    ['past the Space Station (420 km, 51.64°; nothing left out)', { inclinationDeg: 51.64, insertionKm: 420, south: false, basis: 'test' }],
  ]) {
    const job = { id: 1, launch: { ...base, plan: plan2 }, startMs: at, endMs: at + 6 * 60000, stepS: 30, exclude: [] };
    let t = performance.now();
    const fast = prepareJob(job, satrecs, records, kinds);
    for (let k = 0; k < fast.screen.steps; k++) fast.screen.step(k);
    const fastMs = performance.now() - t;
    t = performance.now();
    const { tracks: realTracks } = vehicleTracks(job.launch, liftoffs(job.startMs, job.endMs, job.stepS));
    const slow = new ColaScreen(new DirectSgp(), realTracks, kinds, CATALOGUE_STEP_S, 'brute');
    for (let k = 0; k < slow.steps; k++) slow.step(k);
    const slowMs = performance.now() - t;
    const f = fast.screen.conflicts(), s = slow.conflicts();
    const kindsHit = [...new Set(f.map((c) => ['crewed', 'satellite', 'debris'][c.kind]))].join(', ');
    ok(same(f, s) && f.length > 0, `real catalogue, ${name}: hashed pipeline = brute force`,
      `${f.length} conflicts (${kindsHit}) on ${new Set(f.map((c) => c.candidate)).size} of ${fast.candidates} lift-off times; ${fast.source.screened.toLocaleString()} of ${records.length.toLocaleString()} objects in reach; ${fast.source.sgp4Calls.toLocaleString()} SGP4 runs in ${fastMs.toFixed(0)} ms vs brute force ${slowMs.toFixed(0)} ms`);
  }

  // 4. Hermite between SGP4 samples COARSE_S apart, against SGP4, at the worst place (the middle).
  const reach = withinReach(records, kinds, SCREEN_FROM_KM, 600);
  const use = Uint8Array.from(reach, (k) => (k === SKIP ? 0 : 1));
  const source = new SgpCatalogue(satrecs, use, at);
  const pos = new Float64Array(satrecs.length * 3), vel = new Float64Array(satrecs.length * 3), valid = new Uint8Array(satrecs.length);
  let worst = 0, worstName = '', count = 0;
  for (let j = 0; j < 6; j++) {
    const tMs = at + (j + 0.5) * COARSE_S * 1000;
    source.sample(tMs, pos, vel, valid);
    for (let i = 0; i < satrecs.length; i++) {
      if (!valid[i]) continue;
      const p = sgp4(satrecs[i], minutesSinceEpoch(satrecs[i], tMs))?.position;
      if (!p) continue;
      const e = Math.hypot(pos[3 * i] - p.x, pos[3 * i + 1] - p.y, pos[3 * i + 2] - p.z);
      count++;
      if (e > worst) [worst, worstName] = [e, records[i].OBJECT_NAME];
    }
  }
  ok(worst < 0.5, `SGP4 every ${COARSE_S} s with Hermite steps between: within metres of SGP4`, `worst ${(worst * 1000).toFixed(0)} m (${worstName}) over ${count.toLocaleString()} positions`);
}

// ---- 5. the planner, windows, closures, then and now -------------------------------------------
{
  const az = (padId, preset) => {
    const p = pad(padId), o = orbit(preset), planned = planOrbit(p, o);
    const a = planAscent(plannedLaunch(p, o, planned, start, { startMs: start, endMs: start }));
    return { planned, az: a.azimuthDeg, incl: a.inclinationDeg };
  };
  const iss = az('slc40', 'iss');
  ok(Math.abs(iss.incl - 51.64) < 1e-9 && iss.az > 37 && iss.az < 90 && !iss.planned.note, 'Florida to the Space Station: north-east, 51.64°', `azimuth ${iss.az.toFixed(1)}°`);
  const polar = az('slc40', 'polar');
  ok(polar.planned.south && polar.az > 170 && polar.az < 190, 'Florida polar: the corridor south along the coast', `azimuth ${polar.az.toFixed(1)}°`);
  const mid = planOrbit(florida, { ...orbit('custom'), inclinationDeg: 70 });
  ok(mid.note !== '' && Math.abs(mid.inclinationDeg - 58.1) < 0.2, '70° from Florida is not flown: the nearest the range allows instead', mid.note);
  const sso = az('slc4e', 'sso');
  ok(sso.planned.south && sso.az >= 147 && sso.az <= 201 && Math.abs(sso.incl - 97.6) < 1e-9, 'Vandenberg sun-synchronous: south, inside the Western Range’s 147°–201°', `azimuth ${sso.az.toFixed(1)}°`);
  const vsfbIss = planOrbit(pad('slc4e'), orbit('iss'));
  ok(vsfbIss.note !== '' && vsfbIss.inclinationDeg > 63, 'the Space Station’s 51.64° is not flown from Vandenberg', vsfbIss.note);
  const gto = planOrbit(pad('kourou'), orbit('gto'));
  ok(Math.abs(gto.inclinationDeg - 5.265) < 1e-9 && !gto.south && !gto.note, 'Kourou transfer parking orbit: due east at its latitude', `${gto.inclinationDeg}°`);
  const mahia = planOrbit(pad('mahia'), orbit('sso'));
  ok(mahia.south && !mahia.note, 'Mahia sun-synchronous: south, within Electron’s 39°–120°');

  const listed = (info) => ({ ...base0(), info });
  function base0() { return { id: 'x', mission: 'Test', rocket: 'Falcon 9', provider: 'SpaceX', pad: '', place: '', latDeg: 28.562, lonDeg: -80.577, netMs: start, precision: 'exact', state: 'go', status: 'go', orbit: 'LEO', family: 'Falcon', webcast: null, pageUrl: null }; }
  const instant = windowOf(listed({ windowStartMs: start, windowEndMs: start }));
  ok(instant.assumed === 'instant' && instant.startMs === start - 1800000 && instant.endMs === start + 1800000 && instant.stepS === 30, 'an instantaneous window: 30 min either side of T-0');
  const none = windowOf(base0());
  ok(none.assumed === 'none' && none.endMs - none.startMs === 3600000, 'no window listed: the same, and said');
  const long = windowOf(listed({ windowStartMs: start - 3 * 3600000, windowEndMs: start + 3 * 3600000 }));
  ok(long.assumed === 'cut' && long.endMs - long.startMs === 4 * 3600000 && long.startMs <= start && long.endMs >= start && long.stepS === 60, 'a six-hour window: the four hours round T-0, a lift-off a minute');

  const runs = closuresOf([0, 1, 1, 0, 1, 0, 0, 1, 1, 1], [0, 0, 1, 0, 0, 0, 0, 0, 0, 0]);
  ok(JSON.stringify(runs) === JSON.stringify([{ from: 1, to: 2, crewed: true }, { from: 4, to: 4, crewed: false }, { from: 7, to: 9, crewed: false }]), 'closed lift-off times group into closures');

  const omm = (group) => ({ GROUP: group });
  ok(sinceYear({ launchYear: 1999, omm: omm('fengyun-1c-debris') }, undefined) === 2007
    && sinceYear({ launchYear: 1982, omm: omm('cosmos-1408-debris') }, undefined) === 2021
    && sinceYear({ launchYear: 2019, omm: omm('active') }, { launchDate: '2019-05-24' }) === 2019,
  'then and now: debris dates from its break-up, everything else from its launch');
}

console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll launch window checks passed.');
process.exit(failed ? 1 : 0);

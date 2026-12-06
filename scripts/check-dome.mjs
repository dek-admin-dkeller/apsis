// The planetarium dome's own camera (render/dome.ts, DomeCamera): does it keep out of what is
// solid, and does it get to the operator's view? `npm run check` runs it.
//
// Thousands of made-up scenes: a world at the origin, a few moons and a model round it, the
// operator's camera thrown from one side to another (so the straight way, and the turn about the
// target, both lead through something), and the dome's camera stepped frame by frame until it
// is there. At every frame it must be outside every solid (as near as the operator is allowed
// to be, no nearer), and it must arrive.

import * as THREE from 'three';
import { DomeCamera, LONG_WAY_S } from '../src/render/dome.ts';

let seed = 20261206;
const random = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const direction = () => {
  const z = random() * 2 - 1, a = random() * Math.PI * 2, r = Math.sqrt(1 - z * z);
  return new THREE.Vector3(r * Math.cos(a), r * Math.sin(a), z);
};

let failed = false;
const check = (pass, what, detail = '') => {
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${what}${detail ? `  — ${detail}` : ''}`);
  if (!pass) failed = true;
};

const RUNS = 3000;
let inside = 0, worst = 0, late = 0, slowest = 0, fastest = 0, steps = 0, unfinished = 0, wrongEta = 0, timed = 0;
for (let run = 0; run < RUNS; run++) {
  const R = 6.371;
  const solids = [{ at: new THREE.Vector3(), radius: R * 1.03 }];
  for (let i = 0, n = Math.floor(random() * 4); i < n; i++) solids.push({ at: direction().multiplyScalar(R * (1.6 + random() * 8)), radius: R * (0.02 + random() * 0.5) });
  // What is looked at: the world, a moon, or a small thing (a craft and its model) near one of them.
  const kind = random();
  const target = new THREE.Vector3();
  if (kind > 0.4 && solids.length > 1) target.copy(solids[1].at);
  else if (kind > 0.2) {
    target.copy(direction().multiplyScalar(R * (1.06 + random() * 3)));
    solids.push({ at: target.clone(), radius: 0.02 + random() * 0.1 });
  }
  const outside = (p, slack = 0) => solids.every((s) => p.distanceTo(s.at) >= s.radius * (1 + slack));
  const place = () => {
    for (let tries = 0; tries < 200; tries++) {
      const p = target.clone().add(direction().multiplyScalar(R * (0.05 + random() * random() * 6)));
      if (outside(p, 0.02)) return p;
    }
    return target.clone().add(new THREE.Vector3(0, R * 40, 0));
  };
  const camera = new THREE.PerspectiveCamera(50, 1.6, 0.01, 1e6);
  const aim = (p) => {
    camera.position.copy(p);
    camera.up.set(0, 1, 0);
    camera.lookAt(target);
    camera.updateMatrixWorld(true);
  };
  const picture = { scene: null, camera, target, other: null, amount: 0, bloom: 0, floor: R * 1.03, solids, flying: false };
  // A fast turn, so that long ways round are travelled rather than cut (the routing is what is tested).
  const motion = { calm: true, turnDegS: 6 + Math.floor(random() * 4) * 8, hold: false };
  const dome = new DomeCamera();
  aim(place());
  dome.update(picture, 1 / 60, motion);
  aim(place()); // the operator's view is now somewhere else altogether
  dome.update(picture, 0, motion);
  let eta = NaN;
  let arrived = -1;
  const dt = 1 / (30 + Math.floor(random() * 3) * 45);
  const last = new THREE.Quaternion().copy(dome.pose.quaternion);
  const limit = 120 / dt;
  for (let frame = 0; frame < limit; frame++) {
    dome.update(picture, dt, motion);
    steps++;
    if (frame === 0) eta = dome.etaS;
    const turned = THREE.MathUtils.radToDeg(last.angleTo(dome.pose.quaternion)) / dt;
    fastest = Math.max(fastest, turned / motion.turnDegS);
    last.copy(dome.pose.quaternion);
    for (const solid of solids) {
      const allowed = Math.min(solid.radius, camera.position.distanceTo(solid.at));
      const depth = (allowed - dome.pose.position.distanceTo(solid.at)) / solid.radius;
      if (depth > 1e-6) {
        inside++;
        worst = Math.max(worst, depth);
      }
    }
    if (dome.etaS === 0) {
      arrived = (frame + 1) * dt;
      break;
    }
  }
  if (arrived < 0) unfinished++;
  else {
    slowest = Math.max(slowest, arrived);
    // What it said the way would take, against what it took (only ways short enough to be travelled are timed).
    if (Number.isFinite(eta)) {
      timed++;
      if (Math.abs(arrived - eta) > 0.6 + 0.15 * eta) wrongEta++;
      if (arrived > LONG_WAY_S + 1) late++;
    }
  }
}
check(inside === 0, `the dome's camera is never inside a solid (${RUNS} scenes, ${steps} frames)`, inside ? `${inside} frames inside, deepest ${(worst * 100).toFixed(2)} % of a radius` : '');
check(unfinished === 0, 'it always arrives at the operator\'s view', `${unfinished} did not within two minutes; the slowest took ${slowest.toFixed(1)} s`);
check(fastest <= 1.001, 'it never turns faster than the limit', `fastest ${(fastest * 100).toFixed(1)} % of it`);
check(wrongEta <= timed * 0.02 && late === 0, 'the time it gives for a short way is the time it takes', `${timed} ways under ${LONG_WAY_S} s timed, ${wrongEta} off by more than 0.6 s + 15 %, ${late} arrived over a second late`);

// A held camera does not move, and says how long the way would be.
{
  const target = new THREE.Vector3();
  const camera = new THREE.PerspectiveCamera(50, 1.6, 0.01, 1e6);
  const picture = { scene: null, camera, target, other: null, amount: 0, bloom: 0, floor: 6.5, solids: [{ at: new THREE.Vector3(), radius: 6.5 }], flying: false };
  const dome = new DomeCamera();
  camera.position.set(0, 0, 25);
  camera.lookAt(target);
  camera.updateMatrixWorld(true);
  dome.update(picture, 1 / 60, { calm: true, turnDegS: 6, hold: false });
  const before = dome.pose.position.clone();
  camera.position.set(0, 0, 25).applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(10));
  camera.lookAt(target);
  camera.updateMatrixWorld(true);
  for (let i = 0; i < 120; i++) dome.update(picture, 1 / 60, { calm: true, turnDegS: 6, hold: true });
  check(dome.pose.position.distanceTo(before) < 1e-9, 'a held camera stays where it is');
  check(dome.etaS > 1.5 && dome.etaS < LONG_WAY_S, 'a 10° move is a way of two to three seconds: travelled', `${dome.etaS.toFixed(1)} s`);
  camera.position.set(0, 0, 25).applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(170));
  camera.lookAt(target);
  camera.updateMatrixWorld(true);
  dome.update(picture, 1 / 60, { calm: true, turnDegS: 6, hold: true });
  check(dome.etaS === Infinity, 'the far side of a world is too long a way: cut');
}

if (failed) process.exit(1);

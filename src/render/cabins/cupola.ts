/**
 * The Space Station's Cupola, built in 3D at its real size, seen from a head just inside it.
 *
 * What it is (sources: ESA, "Cupola", esa.int/Science_Exploration/Human_and_Robotic_Exploration/
 * International_Space_Station/Cupola; eoPortal, "ISS Cupola", eoportal.org/satellite-missions/
 * iss-cupola; ESA image "Trapezoidal windows for Cupola", 2004; Wikipedia, "Cupola (ISS module)"):
 *   - built by Thales Alenia Space for ESA, berthed on the Earth-facing (nadir) port of Node 3
 *     (Tranquility) since February 2010, so it always looks straight down at the Earth;
 *   - about 2.95 m across and 1.5 m tall outside (shutters and grapple fixture included); the
 *     dome and its skirt are each forged from one piece of aluminium alloy (2219);
 *   - seven windows: a round one on top, 80 cm across (the largest window flown in space), and
 *     six trapezoids round it, each of four panes (an outer debris pane, two 25 mm pressure
 *     panes, an inner scratch pane), each with an external shutter worked from inside by a knob;
 *   - inside: the Robotic Workstation (two laptops, the arm's hand controllers) on one side,
 *     upper and lower handrails, removable off-white closeout panels; light comes from Node 3
 *     and a portable lamp.
 * No photograph is used: frames, panels and screens are geometry and painted textures.
 *
 * Axes (cabinPass.ts): +X along the track, +Y up (away from the Earth), +Z to the right; the
 * origin 15 cm above the dome's base ring. The eye is 11 cm above the base ring (`eye` below),
 * a head pushed into the Cupola, looking down the dome's axis (−Y) at the Earth. From there the
 * top window spans 58° and the side windows' glass runs from 47° to 76° from straight down, so
 * the Earth's horizon (70° from straight down at the Station's height) crosses every side
 * window with a strip of black sky beyond, as in the photographs. (From 27 cm above the ring
 * the glass ended at 68° and the horizon never showed.)
 */

import * as THREE from 'three';
import { paint, random } from '../modelParts.ts';
import {
  type Aperture, type CabinLights, type CabinSpec, Parts, boxGeo, cabinMaterial, cabinTextures, extrude, glassMaterial,
  metricUv, picture, placed, placedXY, rod, roundRect, trapezoid, tube,
} from './cabinKit.ts';

const BASE_Y = -0.15; // the dome's base ring, below the eye
const TOP_Y = -0.70; // the top ring
const BASE_APOTHEM = 0.98;
const TOP_APOTHEM = 0.52;
const TOP_WINDOW = 0.40; // clear radius (80 cm across)
const WALL = 0.06; // how far out the glass sits from the frame's inner face
const SKIRT_R = 1.18;
const SKIRT_TOP = 0.42; // where the skirt meets the hatchway into Node 3
const HATCH = 1.27; // the berthing mechanism's passage, square with round corners

const Y = new THREE.Vector3(0, 1, 0);

/** The Robotic Workstation's two laptop screens, painted: the arm's camera views and the control software. */
function rwsScreens(): THREE.Texture {
  return paint(512, (ctx, s) => {
    const r = random(77);
    // Left half: a camera view of the arm against the Earth; right half: the control program.
    for (let half = 0; half < 2; half++) {
      const x0 = half * s / 2, w = s / 2;
      ctx.fillStyle = '#0b1622';
      ctx.fillRect(x0, 0, w, s);
      ctx.fillStyle = '#1d3a5e';
      ctx.fillRect(x0, 0, w, 26);
      ctx.fillStyle = '#c9d6e4';
      for (let k = 0; k < 5; k++) ctx.fillRect(x0 + 8 + k * 46, 9, 30, 8);
      if (half === 0) {
        const g = ctx.createLinearGradient(0, 30, 0, s);
        g.addColorStop(0, '#08101c');
        g.addColorStop(0.45, '#2e5f93');
        g.addColorStop(1, '#6f8fa8');
        ctx.fillStyle = g;
        ctx.fillRect(x0 + 6, 32, w - 12, s * 0.62);
        // the arm: two booms and an end effector, in grey
        ctx.strokeStyle = '#d7d7d2';
        ctx.lineWidth = 16;
        ctx.beginPath();
        ctx.moveTo(x0 + 20, s * 0.6);
        ctx.lineTo(x0 + w * 0.55, s * 0.32);
        ctx.lineTo(x0 + w * 0.82, s * 0.5);
        ctx.stroke();
        ctx.fillStyle = '#bdbdb8';
        ctx.fillRect(x0 + w * 0.78, s * 0.46, 34, 40);
        ctx.strokeStyle = '#ffe14d';
        ctx.lineWidth = 2;
        ctx.strokeRect(x0 + w / 2 - 20, s * 0.33 - 20, 40, 40);
        // camera grid of four small views below
        for (let k = 0; k < 4; k++) {
          ctx.fillStyle = ['#203448', '#2a3e2a', '#3a3a44', '#1c2c3c'][k];
          ctx.fillRect(x0 + 8 + k * 62, s * 0.7, 56, 44);
        }
      } else {
        for (let row = 0; row < 26; row++) {
          ctx.fillStyle = row % 6 === 0 ? '#7fd1ff' : r() < 0.15 ? '#9cff9c' : '#c8d2dc';
          ctx.fillRect(x0 + 12, 40 + row * 17, 30 + r() * 150, 7);
          if (r() < 0.5) ctx.fillRect(x0 + 200, 40 + row * 17, 30 + r() * 30, 7);
        }
        ctx.strokeStyle = '#3b6b9a';
        ctx.lineWidth = 2;
        ctx.strokeRect(x0 + 6, 32, w - 12, s - 40);
      }
    }
  });
}

/** The Robotic Workstation's control panel and the hand controllers' bases: switches on grey. */
function switchPanel(): THREE.Texture {
  return paint(256, (ctx, s) => {
    const r = random(55);
    ctx.fillStyle = '#4b4f55';
    ctx.fillRect(0, 0, s, s);
    for (let row = 0; row < 4; row++) for (let col = 0; col < 6; col++) {
      const x = 14 + col * 40, y = 18 + row * 60;
      ctx.fillStyle = '#e8e8e2';
      ctx.fillRect(x - 2, y - 12, 32, 6); // label
      ctx.fillStyle = '#1b1c1e';
      ctx.beginPath();
      ctx.arc(x + 14, y + 12, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d8d8d4';
      ctx.fillRect(x + 12, y + (r() < 0.5 ? 0 : 12), 4, 12); // the lever, up or down
      if (r() < 0.25) {
        ctx.fillStyle = r() < 0.5 ? '#6cff7a' : '#ffb347';
        ctx.fillRect(x + 22, y + 28, 6, 6);
      }
    }
  });
}

interface Face {
  dir: THREE.Vector3; // outwards from the axis, level
  centre: THREE.Vector3; // middle of the face's inner surface
  u: THREE.Vector3;
  v: THREE.Vector3; // up the slope, from the base ring towards the top
  n: THREE.Vector3; // outwards (and downwards)
}

const SLANT = Math.hypot(BASE_APOTHEM - TOP_APOTHEM, BASE_Y - TOP_Y);
const HALF_SLANT = SLANT / 2;
const TAN30 = Math.tan(Math.PI / 6);
// The face's half-width along its slope s (−HALF_SLANT at the base … +HALF_SLANT at the top).
const FACE_A = ((BASE_APOTHEM + TOP_APOTHEM) / 2) * TAN30;
const FACE_B = -((BASE_APOTHEM - TOP_APOTHEM) * TAN30) / SLANT;
// The window in it: margins of 9 cm at the base, 11 cm at the top, 7.5 cm at the sides.
const WIN_H = (SLANT - 0.09 - 0.11) / 2;
const WIN_C = (0.09 - 0.11) / 2; // centre along the slope
const WIN_A = FACE_A + FACE_B * WIN_C - 0.075;
const SEAL = 0.016; // the dark seal round each pane

function face(i: number): Face {
  const phi = (i * Math.PI) / 3;
  const dir = new THREE.Vector3(Math.cos(phi), 0, Math.sin(phi));
  const dr = TOP_APOTHEM - BASE_APOTHEM, dy = TOP_Y - BASE_Y;
  const v = dir.clone().multiplyScalar(dr / SLANT).addScaledVector(Y, dy / SLANT);
  const u = new THREE.Vector3(-Math.sin(phi), 0, Math.cos(phi));
  const n = new THREE.Vector3().crossVectors(u, v);
  const centre = dir.clone().multiplyScalar((BASE_APOTHEM + TOP_APOTHEM) / 2).setY((BASE_Y + TOP_Y) / 2);
  return { dir, centre, u, v, n };
}

/** A small hexagon-headed bolt standing on a surface. */
function bolt(at: THREE.Vector3, n: THREE.Vector3): THREE.BufferGeometry {
  return rod(at, at.clone().addScaledVector(n, 0.007), 0.0075, 6);
}

/** A ring of `count` bolts round a shape given by a point function, standing off a surface along n. */
function bolts(parts: Parts, count: number, at: (k: number) => THREE.Vector3, n: THREE.Vector3): void {
  for (let k = 0; k < count; k++) parts.add('metal', bolt(at(k), n));
}

/** A cylinder's inside, uv in metres round and up. */
function wall(r: number, y0: number, y1: number, segments: number, phi0 = 0, phi1 = Math.PI * 2): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r, r, y1 - y0, segments, 2, true, phi0, phi1 - phi0);
  g.translate(0, (y0 + y1) / 2, 0);
  const pos = g.getAttribute('position'), uv = g.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) uv.setXY(i, Math.atan2(pos.getX(i), pos.getZ(i)) * r, pos.getY(i));
  return g;
}

export function buildCupola(): CabinSpec {
  const tex = cabinTextures();
  const parts = new Parts();
  const apertures: Aperture[] = [];
  const r = random(101);

  // ---- The six side windows in their faces, the frame between them, the top ring and window.
  for (let i = 0; i < 6; i++) {
    const f = face(i);
    const outline = new THREE.Shape([
      new THREE.Vector2(-(FACE_A - FACE_B * HALF_SLANT), -HALF_SLANT), new THREE.Vector2(FACE_A - FACE_B * HALF_SLANT, -HALF_SLANT),
      new THREE.Vector2(FACE_A + FACE_B * HALF_SLANT, HALF_SLANT), new THREE.Vector2(-(FACE_A + FACE_B * HALF_SLANT), HALF_SLANT),
    ]);
    outline.holes.push(trapezoid(WIN_A, FACE_B, WIN_H, 0.045, WIN_C));
    parts.add('metal', extrude(outline, WALL, 0.006), placed(f.centre, f.u, f.v, f.n));
    // the dark seal round the pane, where the glass meets the frame
    const seal = trapezoid(WIN_A, FACE_B, WIN_H, 0.045, WIN_C, new THREE.Shape()) as THREE.Shape;
    seal.holes.push(trapezoid(WIN_A - SEAL, FACE_B, WIN_H - SEAL, 0.035, WIN_C));
    parts.add('dark', metricUv(new THREE.ShapeGeometry(seal, 12)), placed(f.centre.clone().addScaledVector(f.n, WALL - 0.004), f.u, f.v, f.n));
    // the pane
    const pane = trapezoid(WIN_A - SEAL, FACE_B, WIN_H - SEAL, 0.035, WIN_C, new THREE.Shape()) as THREE.Shape;
    parts.add('glass', metricUv(new THREE.ShapeGeometry(pane, 12)), placed(f.centre.clone().addScaledVector(f.n, WALL), f.u, f.v, f.n));
    apertures.push({
      centre: f.centre.clone().addScaledVector(f.v, WIN_C).addScaledVector(f.n, WALL),
      normal: f.n.clone(), u: f.u.clone(), v: f.v.clone(),
      a: WIN_A - SEAL, b: FACE_B, h: WIN_H - SEAL,
    });
    // a ring of bolts holding the pane's retainer, just outside the opening
    const ring = 18;
    bolts(parts, ring, (k) => {
      // walk round the trapezoid's outline
      const t = k / ring, side = Math.floor(t * 4), w = t * 4 - side;
      const hy = WIN_H + 0.025, ha = (y: number) => WIN_A + 0.025 + FACE_B * (y - WIN_C);
      let x = 0, y = 0;
      if (side === 0) { y = WIN_C - hy; x = THREE.MathUtils.lerp(-ha(y), ha(y), w); }
      else if (side === 1) { y = THREE.MathUtils.lerp(WIN_C - hy, WIN_C + hy, w); x = ha(y); }
      else if (side === 2) { y = WIN_C + hy; x = THREE.MathUtils.lerp(ha(y), -ha(y), w); }
      else { y = THREE.MathUtils.lerp(WIN_C + hy, WIN_C - hy, w); x = -ha(y); }
      return f.centre.clone().addScaledVector(f.u, x).addScaledVector(f.v, y).addScaledVector(f.n, -0.006);
    }, f.n.clone().negate());
    // the shutter's knob and its housing, under the window
    const knobAt = f.centre.clone().addScaledVector(f.v, -HALF_SLANT + 0.045).addScaledVector(f.u, 0.16 * (i % 2 ? 1 : -1));
    parts.add('dark', boxGeo(0.07, 0.035, 0.03), placed(knobAt.clone().addScaledVector(f.n, -0.015), f.u, f.v, f.n));
    parts.add('metal', rod(knobAt.clone().addScaledVector(f.n, -0.03), knobAt.clone().addScaledVector(f.n, -0.07), 0.011, 10, 0.014));

    // the rib along the edge between this face and the next, inside
    const phiEdge = ((i + 0.5) * Math.PI) / 3;
    const cornerDir = new THREE.Vector3(Math.cos(phiEdge), 0, Math.sin(phiEdge));
    const a = cornerDir.clone().multiplyScalar(BASE_APOTHEM / Math.cos(Math.PI / 6)).setY(BASE_Y);
    const b = cornerDir.clone().multiplyScalar(TOP_APOTHEM / Math.cos(Math.PI / 6)).setY(TOP_Y);
    const along = b.clone().sub(a);
    const len = along.length();
    along.normalize();
    const inward = cornerDir.clone().negate().addScaledVector(along, cornerDir.dot(along)).normalize();
    const across = new THREE.Vector3().crossVectors(along, inward);
    parts.add('metal', boxGeo(0.07, len + 0.02, 0.035), placed(a.clone().add(b).multiplyScalar(0.5).addScaledVector(inward, 0.012), across, along, inward));

    // the shutter, open: hinged along the outer base edge of the face and swung right back
    const hinge = f.centre.clone().addScaledVector(f.v, -HALF_SLANT - 0.02).addScaledVector(f.n, WALL + 0.09);
    const open = THREE.MathUtils.degToRad(128 + r() * 10);
    const sv = f.v.clone().applyAxisAngle(f.u, open), sn = f.n.clone().applyAxisAngle(f.u, open);
    const shutter = new THREE.Shape([
      new THREE.Vector2(-(FACE_A - FACE_B * HALF_SLANT - 0.02), 0), new THREE.Vector2(FACE_A - FACE_B * HALF_SLANT - 0.02, 0),
      new THREE.Vector2(FACE_A + FACE_B * HALF_SLANT - 0.04, SLANT - 0.04), new THREE.Vector2(-(FACE_A + FACE_B * HALF_SLANT - 0.04), SLANT - 0.04),
    ]);
    parts.add('mli', extrude(shutter, 0.03, 0.006, 4), placed(hinge, f.u, sv, sn), { outside: true });
  }

  // Top ring: a hexagon with the round window in it.
  const hex = (apothem: number) => {
    const s = new THREE.Shape();
    for (let k = 0; k < 6; k++) {
      const a = ((k + 0.5) * Math.PI) / 3, rr = apothem / Math.cos(Math.PI / 6);
      // x along +X, y along +Z (the plane's u = X, v = Z, n = −Y)
      if (k === 0) s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    s.closePath();
    return s;
  };
  const down = new THREE.Vector3(0, -1, 0), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
  const top = hex(TOP_APOTHEM);
  top.holes.push(new THREE.Path().absarc(0, 0, TOP_WINDOW + SEAL, 0, Math.PI * 2, true));
  parts.add('metal', extrude(top, WALL, 0.006, 64), placed(new THREE.Vector3(0, TOP_Y, 0), X, Z, down));
  const topSeal = new THREE.Shape().absarc(0, 0, TOP_WINDOW + SEAL, 0, Math.PI * 2, false);
  topSeal.holes.push(new THREE.Path().absarc(0, 0, TOP_WINDOW, 0, Math.PI * 2, true));
  parts.add('dark', metricUv(new THREE.ShapeGeometry(topSeal, 64)), placed(new THREE.Vector3(0, TOP_Y - WALL + 0.004, 0), X, Z, down));
  parts.add('glass', metricUv(new THREE.ShapeGeometry(new THREE.Shape().absarc(0, 0, TOP_WINDOW, 0, Math.PI * 2, false), 64)), placed(new THREE.Vector3(0, TOP_Y - WALL, 0), X, Z, down));
  apertures.unshift({ centre: new THREE.Vector3(0, TOP_Y - WALL, 0), normal: down.clone(), u: X.clone(), v: Z.clone(), radius: TOP_WINDOW });
  bolts(parts, 30, (k) => {
    const a = (k / 30) * Math.PI * 2;
    return new THREE.Vector3(Math.cos(a) * (TOP_WINDOW + 0.045), TOP_Y + 0.006, Math.sin(a) * (TOP_WINDOW + 0.045));
  }, Y);
  // the top window's shutter knob
  parts.add('metal', boxGeo(0.08, 0.03, 0.04), placed(new THREE.Vector3(0.45, TOP_Y + 0.016, 0.0), Z, X, Y));

  // ---- The base: a flange where the dome meets its skirt, the skirt itself, and the hatchway.
  const flange = new THREE.Shape().absarc(0, 0, SKIRT_R, 0, Math.PI * 2, false);
  flange.holes.push(hex(BASE_APOTHEM));
  parts.add('metal', extrude(flange, 0.03, 0.005, 64), placed(new THREE.Vector3(0, BASE_Y, 0), X, Z, down));
  bolts(parts, 48, (k) => {
    const a = (k / 48) * Math.PI * 2;
    return new THREE.Vector3(Math.cos(a) * (SKIRT_R - 0.04), BASE_Y + 0.006, Math.sin(a) * (SKIRT_R - 0.04));
  }, Y);
  // The skirt, lined with padded closeout panels (left open where the workstation is mounted).
  parts.add('pad', wall(SKIRT_R, BASE_Y, SKIRT_TOP, 64));
  // Seams between the closeout panels, and the strips of metal that hold them.
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + 0.2;
    const d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    parts.add('metal', boxGeo(0.035, SKIRT_TOP - BASE_Y, 0.012), placed(d.clone().multiplyScalar(SKIRT_R - 0.006).setY((SKIRT_TOP + BASE_Y) / 2), new THREE.Vector3(-d.z, 0, d.x), Y, d.clone().negate()));
  }
  // The ring round the hatchway, overhead, and the hatchway's own walls up into Node 3.
  const ceiling = new THREE.Shape().absarc(0, 0, SKIRT_R, 0, Math.PI * 2, false);
  ceiling.holes.push(roundRect(HATCH, HATCH, 0.22));
  parts.add('metal', extrude(ceiling, 0.025, 0.004, 48), placed(new THREE.Vector3(0, SKIRT_TOP, 0), Z, X, Y));
  bolts(parts, 40, (k) => {
    const a = (k / 40) * Math.PI * 2;
    return new THREE.Vector3(Math.cos(a) * (SKIRT_R - 0.09), SKIRT_TOP - 0.005, Math.sin(a) * (SKIRT_R - 0.09));
  }, Y.clone().negate());
  const tunnel = roundRect(HATCH + 0.08, HATCH + 0.08, 0.26);
  tunnel.holes.push(roundRect(HATCH, HATCH, 0.22));
  parts.add('metal', extrude(tunnel, 0.36, 0.006, 24), placed(new THREE.Vector3(0, SKIRT_TOP, 0), Z, X, Y), { ambient: 0.8 });

  // ---- Node 3 beyond the hatch: an aisle of off-white rack fronts with lights in its ceiling.
  const nodeFloor = SKIRT_TOP + 0.36, nodeTop = nodeFloor + 2.0;
  const floor = roundRect(2.2, 6.0, 0.05);
  floor.holes.push(roundRect(HATCH + 0.08, HATCH + 0.08, 0.26));
  parts.add('pad', metricUv(new THREE.ShapeGeometry(floor, 12)), placed(new THREE.Vector3(0, nodeFloor, 0), Z, X, Y));
  parts.add('pad', boxGeo(2.2, 0.02, 6.0), placed(new THREE.Vector3(0, nodeTop, 0), X, Y, Z));
  for (const side of [-1, 1]) {
    parts.add('pad', boxGeo(0.02, 2.0, 6.0), placed(new THREE.Vector3(side * 1.1, (nodeFloor + nodeTop) / 2, 0), X, Y, Z));
    parts.add('pad', boxGeo(2.2, 2.0, 0.02), placed(new THREE.Vector3(0, (nodeFloor + nodeTop) / 2, side * 3.0), X, Y, Z));
    // racks' handles and stowage bags hinted by boxes along the walls
    for (let k = 0; k < 5; k++) {
      const z = -2.4 + k * 1.2 + (r() - 0.5) * 0.3;
      parts.add('pad', boxGeo(0.12, 0.35 + r() * 0.4, 0.5 + r() * 0.3), placed(new THREE.Vector3(side * 1.04, nodeFloor + 0.6 + r() * 1.0, z), X, Y, Z));
    }
  }
  // the lights (General Luminaire Assemblies) in the aisle's ceiling
  for (const z of [-0.75, 0.75, -2.2, 2.2]) parts.add('lamp', boxGeo(0.6, 0.02, 0.16), placed(new THREE.Vector3(0, nodeTop - 0.02, z), X, Y, Z));

  // ---- Handrails: an upper and a lower ring on stand-offs, broken where the workstation sits.
  for (const [y, from, to] of [[0.24, 0.5, Math.PI * 2 - 0.5], [-0.07, 0.75, Math.PI * 2 - 0.75]] as const) {
    const segments = 4;
    for (let k = 0; k < segments; k++) {
      const a0 = Math.PI + from + ((to - from) * k) / segments + 0.08, a1 = Math.PI + from + ((to - from) * (k + 1)) / segments - 0.08;
      const pts: THREE.Vector3[] = [];
      for (let j = 0; j <= 10; j++) {
        const a = a0 + ((a1 - a0) * j) / 10;
        pts.push(new THREE.Vector3(Math.cos(a) * (SKIRT_R - 0.075), y, Math.sin(a) * (SKIRT_R - 0.075)));
      }
      parts.add('rail', tube(pts, 0.0125, 8, true));
      for (const a of [a0 + 0.04, a1 - 0.04]) {
        const d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
        parts.add('rail', rod(d.clone().multiplyScalar(SKIRT_R - 0.075).setY(y), d.clone().multiplyScalar(SKIRT_R - 0.002).setY(y), 0.009, 8));
      }
    }
  }

  // ---- The Robotic Workstation, on the aft side (−X): two laptops on arms, the hand controllers
  // either side, a small panel of switches above them.
  const screens = rwsScreens();
  const aft = new THREE.Vector3(-1, 0, 0);
  for (const [k, side] of [[0, -1], [1, 1]] as const) {
    const a = Math.PI + side * 0.36;
    const d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const base = d.clone().multiplyScalar(0.86).setY(-0.03);
    const toEye = base.clone().negate().setY(0).normalize();
    const across = new THREE.Vector3().crossVectors(Y, toEye).normalize(); // along the keyboard; across × up = towards the eye
    const back = toEye.clone().negate();
    // the keyboard half, tipped a little towards the eye
    const kbN = Y.clone().applyAxisAngle(across, 0.25);
    parts.add('dark', boxGeo(0.31, 0.024, 0.23), placedXY(base, across, kbN));
    // the lid, leaning back a little past upright, its screen towards the eye
    const hinge = base.clone().addScaledVector(back, 0.115).addScaledVector(Y, 0.012);
    const lidUp = Y.clone().applyAxisAngle(across, -0.22);
    const lidN = new THREE.Vector3().crossVectors(across, lidUp); // towards the eye
    const lidCentre = hinge.clone().addScaledVector(lidUp, 0.11);
    parts.add('dark', boxGeo(0.31, 0.22, 0.012), placedXY(lidCentre, across, lidUp));
    const s0 = lidCentre.clone().addScaledVector(lidN, 0.0075);
    const c = (x: number, y: number) => s0.clone().addScaledVector(across, x).addScaledVector(lidUp, y);
    parts.add('screen', picture(c(-0.135, -0.095), c(0.135, -0.095), c(0.135, 0.095), c(-0.135, 0.095), [k * 0.5, 0, k * 0.5 + 0.5, 1]));
    // the arm holding it to the skirt
    const mount = d.clone().multiplyScalar(SKIRT_R - 0.01).setY(-0.06);
    parts.add('metal', rod(base.clone().addScaledVector(Y, -0.02), mount, 0.012, 8));
    parts.add('metal', boxGeo(0.06, 0.06, 0.02), placedXY(mount, across, Y));
    // its cable, looping down to the skirt
    parts.add('cable', tube([base.clone().addScaledVector(back, 0.1), base.clone().addScaledVector(back, 0.14).setY(-0.1), mount.clone().setY(-0.12).addScaledVector(d, -0.03), mount.clone().setY(0.05).addScaledVector(d, -0.01)], 0.005, 6, true));
  }
  // hand controllers: translation (left of the laptops) and rotation (right)
  for (const side of [-1, 1]) {
    const a = Math.PI + side * 0.85;
    const d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const at = d.clone().multiplyScalar(0.93).setY(-0.02);
    const t = new THREE.Vector3(-d.z, 0, d.x);
    parts.add('panel', boxGeo(0.13, 0.07, 0.11), placedXY(at, t, Y), { ambient: 0.9 });
    const grip = at.clone().add(new THREE.Vector3(0, 0.035, 0)).addScaledVector(d, -0.01);
    if (side < 0) {
      parts.add('dark', rod(grip, grip.clone().addScaledVector(Y, 0.06), 0.012, 8));
      parts.add('dark', rod(grip.clone().addScaledVector(Y, 0.06).addScaledVector(t, -0.05), grip.clone().addScaledVector(Y, 0.06).addScaledVector(t, 0.05), 0.014, 8));
    } else {
      parts.add('dark', rod(grip, grip.clone().addScaledVector(Y, 0.11).addScaledVector(d, -0.03), 0.017, 10, 0.022));
      parts.add('dark', rod(grip.clone().addScaledVector(Y, 0.11).addScaledVector(d, -0.03), grip.clone().addScaledVector(Y, 0.125).addScaledVector(d, -0.035), 0.022, 10, 0.016));
    }
  }
  // the workstation's panel of switches, on the skirt above the laptops
  const dcpAt = aft.clone().multiplyScalar(SKIRT_R - 0.03).setY(0.17);
  parts.add('panel', boxGeo(0.02, 0.16, 0.42), placed(dcpAt, X, Y, Z));

  const textures = { switches: switchPanel(), screens };
  const material = (lights: CabinLights): Record<string, THREE.Material> => ({
    metal: cabinMaterial(lights, { map: tex.metal, normal: tex.metalBump, bump: 0.5, scale: 2, tint: 0xeef1f4, rough: 0.5, metal: 0.3 }),
    pad: cabinMaterial(lights, { map: tex.pad, normal: tex.padBump, bump: 0.8, scale: 1.25, rough: 0.92 }),
    dark: cabinMaterial(lights, { map: tex.dark, scale: 3, rough: 0.55 }),
    rail: cabinMaterial(lights, { map: tex.metal, scale: 4, tint: 0xc9cdd2, rough: 0.35, metal: 0.6 }),
    cable: cabinMaterial(lights, { tint: 0x3a3c40, rough: 0.7 }),
    panel: cabinMaterial(lights, { map: textures.switches, scale: 4, rough: 0.6 }),
    screen: cabinMaterial(lights, { tint: 0x111111, rough: 0.2, glowMap: textures.screens, glow: 0x8a8a8a }),
    lamp: cabinMaterial(lights, { tint: 0xffffff, glow: 0xfff1dc, rough: 0.9 }),
    mli: cabinMaterial(lights, { map: tex.mli, scale: 2.5, rough: 0.85, outside: true }),
    glass: glassMaterial(lights, tex.smudge, 1.6),
  });

  return {
    kind: 'cupola',
    parts,
    apertures,
    eye: new THREE.Vector3(0, -0.04, 0), // a head in the Cupola, 11 cm above its base ring: all seven windows in view, the horizon in the side ones
    earthDir: new THREE.Vector3(0, -1, 0),
    materials: material,
    lamps: [
      // Node 3's ceiling lights: dim beside the sunlit Earth (by day the frames are lit mostly by
      // the Earth through the windows, darker than the view, as in the crew's photographs).
      { at: new THREE.Vector3(0, 2.7, -0.75), light: new THREE.Vector3(1.0, 0.97, 0.92).multiplyScalar(0.7) },
      { at: new THREE.Vector3(0, 2.7, 0.75), light: new THREE.Vector3(1.0, 0.97, 0.92).multiplyScalar(0.7) },
      { at: new THREE.Vector3(-0.95, 0.22, 0.55), light: new THREE.Vector3(1.0, 0.9, 0.76).multiplyScalar(0.05) },
      { at: new THREE.Vector3(-0.72, 0.06, 0.0), light: new THREE.Vector3(0.55, 0.7, 1.0).multiplyScalar(0.012) },
    ],
  };
}

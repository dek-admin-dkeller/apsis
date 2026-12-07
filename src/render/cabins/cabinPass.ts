/**
 * The ride-along's cabin: the inside of a spacecraft drawn round the eye, over the view outside.
 *
 * Scale. The tracker's scene is in thousands of kilometres, and while riding along its camera's
 * near plane is ~20 km away (scene.ts, tuneNear): a cabin a metre or two across cannot be drawn
 * there. So the cabin has a small scene and camera of its own, in metres. Each frame the cabin
 * is turned to the craft's axes in the tracker's scene (the ride-along's frame), its camera takes
 * the orientation and lens of whatever camera has just drawn the outside — the app's own, or one
 * of the dome's six cube-face cameras — with a near and far plane of its own, and it is drawn
 * over that picture with the depth cleared. The outside never sees the cabin and the cabin never
 * fights the outside for depth; the dome's fisheye folds the cabin like everything else, with no
 * seam, because every face draws it with that face's own camera.
 *
 * Light comes from the real sources (cabinKit.ts explains the model): the Earth below, as bright
 * as the part of it in view is lit just now; the Sun, when the craft is in sunlight and the Sun
 * stands in a window; the cabin's own lamps and screens.
 */

import * as THREE from 'three';
import { type CabinLights, type CabinSpec, MAX_LAMPS, makeLights } from './cabinKit.ts';
import { buildCupola } from './cupola.ts';
import { buildFlightDeck } from './flightDeck.ts';

export type CabinKind = 'open' | 'cupola' | 'deck';

const EARTH_R = 6.371; // scene units (1,000 km)
const NEAR = 0.02; // metres
const FAR = 60;

interface Built {
  spec: CabinSpec;
  root: THREE.Group;
  lights: CabinLights;
  triangles: number;
  drawCalls: number;
}

/** Evenly spread directions about +Z (a cone's worth is picked per frame), for sampling the Earth below. */
const SPIRAL: [number, number][] = Array.from({ length: 40 }, (_, i) => [(i + 0.5) / 40, i * 2.399963]);

export class CabinView {
  private kind: CabinKind = 'open';
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(60, 1, NEAR, FAR);
  private readonly built = new Map<'cupola' | 'deck', Built>();
  private current: Built | null = null;
  private shown = false;
  private readonly q = new THREE.Quaternion();
  private readonly qInv = new THREE.Quaternion();
  private readonly basis = new THREE.Matrix4();
  /** How long the last cabin took to build, ms (painting, geometry, the light worked out per vertex). */
  buildMs = 0;

  constructor() {
    this.scene.matrixWorldAutoUpdate = true;
    this.camera.matrixAutoUpdate = true;
  }

  /** Which cabin is drawn ('open': none). Built the first time it is asked for. */
  setKind(kind: CabinKind): void {
    this.kind = kind;
    if (this.current) this.current.root.visible = false;
    this.current = null;
    if (kind === 'open') return;
    let built = this.built.get(kind);
    if (!built) {
      const started = performance.now();
      const spec = kind === 'cupola' ? buildCupola() : buildFlightDeck();
      const lights = makeLights(spec.apertures);
      lights.uEye.value.copy(spec.eye);
      spec.lamps.slice(0, MAX_LAMPS).forEach((lamp, i) => {
        lights.uLampPos.value[i].copy(lamp.at);
        lights.uLampLight.value[i].copy(lamp.light);
      });
      const meshes = spec.parts.build(
        { apertures: spec.apertures, eye: spec.eye, earthDir: spec.earthDir, earthCos: Math.cos(THREE.MathUtils.degToRad(69.7)) },
        spec.materials(lights),
      );
      const root = new THREE.Group();
      root.add(...meshes);
      this.scene.add(root);
      const triangles = meshes.reduce((sum, m) => sum + m.geometry.getAttribute('position').count / 3, 0);
      built = { spec, root, lights, triangles, drawCalls: meshes.length };
      this.built.set(kind, built);
      this.buildMs = performance.now() - started;
    }
    built.root.visible = true;
    this.current = built;
  }

  get cabin(): CabinKind {
    return this.kind;
  }

  /** Is a cabin being drawn this frame? */
  get active(): boolean {
    return this.shown && !!this.current;
  }

  /** The cabin's cost: draw calls and triangles each time it is drawn (once on a screen, once per cube face on a dome). */
  get cost(): { drawCalls: number; triangles: number } {
    return this.current ? { drawCalls: this.current.drawCalls, triangles: this.current.triangles } : { drawCalls: 0, triangles: 0 };
  }

  /**
   * Every frame while riding along: the cabin's axes in the tracker's scene (forward along the
   * track, up its roof, right), where the craft is (scene units) and the Sun's direction.
   * `show` false hides the cabin (not riding, or another scene on show).
   */
  update(show: boolean, frame: { forward: THREE.Vector3; up: THREE.Vector3; right: THREE.Vector3 } | null, position: THREE.Vector3 | null, sun: THREE.Vector3): void {
    this.shown = show && !!frame && !!position && !!this.current;
    const built = this.current;
    if (!this.shown || !built || !frame || !position) return;
    this.basis.makeBasis(frame.forward, frame.up, frame.right);
    this.q.setFromRotationMatrix(this.basis);
    this.qInv.copy(this.q).invert();
    built.root.quaternion.copy(this.q);
    built.root.position.copy(built.spec.eye).applyQuaternion(this.q).negate();
    built.root.updateMatrixWorld(true);

    const L = built.lights;
    const toCentre = position.clone().normalize().negate();
    L.uEarthDir.value.copy(toCentre).applyQuaternion(this.qInv);
    L.uSunDir.value.copy(sun).applyQuaternion(this.qInv).normalize();

    // Sunlight on the craft: none in the Earth's shadow, reddened and dimmed as the Sun sets
    // through the air at the edge of it (the height above the ground of the Sun's ray).
    const along = position.dot(sun);
    const ray = along < 0 ? position.clone().addScaledVector(sun, -along).length() - EARTH_R : 10;
    const graze = THREE.MathUtils.clamp(ray / 0.06, 0, 1); // 0 at the ground … 1 from 60 km up
    const lit = THREE.MathUtils.smoothstep(ray, -0.002, 0.012);
    L.uSunLight.value.set(1.0, 0.94 - 0.42 * (1 - graze), 0.86 - 0.66 * (1 - graze)).multiplyScalar(1.1 * lit);

    // The Earth below: how bright the part of it in view is, on average (a sunlit white ground is
    // 1.1 in this scene's light; the Earth as a whole reflects about a third, with the haze and
    // clouds most of it: blue-white). Forty looks across the disc, each lit by the Sun as it falls there.
    const distance = position.length();
    const disc = Math.asin(Math.min(1, EARTH_R / distance));
    const t = new THREE.Vector3().crossVectors(toCentre, Math.abs(toCentre.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize();
    const b = new THREE.Vector3().crossVectors(toCentre, t);
    const dir = new THREE.Vector3(), hit = new THREE.Vector3();
    let sum = 0, twilight = 0;
    const cosDisc = Math.cos(disc);
    for (const [f, phi] of SPIRAL) {
      const c = 1 - f * (1 - cosDisc), s = Math.sqrt(Math.max(0, 1 - c * c));
      dir.copy(toCentre).multiplyScalar(c).addScaledVector(t, s * Math.cos(phi)).addScaledVector(b, s * Math.sin(phi));
      // where that line meets the ground
      const pd = position.dot(dir);
      const k = -pd - Math.sqrt(Math.max(0, pd * pd - (distance * distance - EARTH_R * EARTH_R)));
      hit.copy(position).addScaledVector(dir, k).normalize();
      const mu = hit.dot(sun);
      sum += Math.max(0, mu);
      twilight += Math.max(0, 1 - Math.abs(mu + 0.02) / 0.1);
    }
    sum /= SPIRAL.length;
    twilight /= SPIRAL.length;
    const day = 0.36 * 1.1 * sum;
    L.uEarthLight.value.set(day * 0.86 + twilight * 0.012 + 0.0016, day * 0.97 + twilight * 0.006 + 0.0018, day * 1.14 + twilight * 0.004 + 0.0026);

    // Bounce light off the cabin's pale walls: a share of what comes in, plus the lamps. The
    // Cupola is nearly all window, so far more of the Earth's light comes in and goes round it.
    let lamps = 0;
    for (const lamp of built.spec.lamps) lamps += (lamp.light.x + lamp.light.y + lamp.light.z) / 3;
    const cupola = built.spec.kind === 'cupola';
    L.uAmbient.value.copy(L.uEarthLight.value).multiplyScalar(cupola ? 0.3 : 0.16).addScalar(lamps * (cupola ? 0.035 : 0.08));
  }

  /** Draw the cabin over what `view` has just drawn into the current target (the depth is cleared first). */
  draw(renderer: THREE.WebGLRenderer, view: THREE.Camera): void {
    if (!this.active) return;
    const camera = this.camera;
    camera.quaternion.setFromRotationMatrix(view.matrixWorld);
    camera.position.set(0, 0, 0);
    camera.updateMatrixWorld(true);
    // The view's lens (field of view, aspect, any off-centre framing) with the cabin's own depth range.
    camera.projectionMatrix.copy(view.projectionMatrix);
    const e = camera.projectionMatrix.elements;
    if (e[11] === -1) { // a perspective lens
      e[10] = -(FAR + NEAR) / (FAR - NEAR);
      e[14] = (-2 * FAR * NEAR) / (FAR - NEAR);
    }
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    const keep = renderer.autoClear;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.scene, camera);
    renderer.autoClear = keep;
  }
}

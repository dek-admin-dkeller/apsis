/**
 * A launch window in the picture, drawn (features/windowView.ts runs it; data/windowView.ts has
 * the maths and the reason the two drawings differ).
 *
 *   WindowFan  at the Earth, in the INERTIAL frame (app.eciGroup, km), among everything else in
 *              orbit: one thin line per lift-off time drawn (at most about 48), from the pad
 *              through insertion and about one revolution, in the strip's colours (the accent for
 *              open, grey for closed, red only for a crewed-station closure) at a modest opacity;
 *              the chosen minute alone, brighter (the full accent; a light grey, or red, when
 *              closed); its closest approaches as small points where they happen; the pad, a
 *              small dot on the turning Earth. While the screening runs: a faint line through the
 *              rockets of every lift-off time being checked at the screening's current moment, each
 *              finished line stroked out from the pad, and a point that shows once where a
 *              closest approach is found.
 *   WindowSky  in the sky view, in the Earth's own axes (a child of globe.earth, as the satellite
 *              passes of render/skyPaths.ts are): the climb's arc across the sky, cut at the
 *              horizon by the same shader code, a tick on every whole minute after lift-off and the
 *              times as names in the sky (the `.sky-label` look); while the screening runs, the arc
 *              drawn as far as the lift-off times are done, with a small dot at its end.
 * Thin lines (one pixel), no glow, nothing enlarged: the dots are a few pixels whatever the
 * distance. All of it is on GUIDE_LAYER, as orbit lines are: a guide, which the planetarium dome
 * leaves out when its "Hide orbit lines" is on. Per frame only draw ranges, a few uniforms and the
 * running line's few hundred points change; nothing is built again.
 */

import * as THREE from 'three';
import type { Eye } from '../data/skyPaths.ts';
import type { SkyClimb } from '../data/windowView.ts';
import { GUIDE_LAYER } from './scene.ts';
import { SKY } from './skyPaths.ts';

const dotVertex = /* glsl */ `
  uniform float uSize;
  uniform float uPixelRatio;
  attribute float aBorn;
  varying float vBorn;
  void main() {
    vBorn = aBorn;
    gl_PointSize = uSize * uPixelRatio;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

/**
 * A round dot of a fixed size on screen (uPixelRatio: the dome draws it larger, as every point
 * sprite). With uBlink on, each dot shows once: in over 0.15 s from its aBorn, out over 0.9 s.
 */
const dotFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAlpha;
  uniform float uNow;
  uniform float uBlink;
  varying float vBorn;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r = dot(d, d);
    if (r > 0.25) discard;
    float a = uAlpha * (1.0 - smoothstep(0.16, 0.25, r)); // a soft edge of a pixel, not a halo
    if (uBlink > 0.5) {
      float age = uNow - vBorn;
      if (age < 0.0 || age > 1.05) discard;
      a *= smoothstep(0.0, 0.15, age) * (1.0 - smoothstep(0.15, 1.05, age));
    }
    gl_FragColor = vec4(uColor, clamp(a, 0.0, 1.0));
  }`;

function dotMaterial(color: THREE.Color, sizePx: number, opacity: number, blink = false): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: color }, uAlpha: { value: opacity }, uSize: { value: sizePx }, uPixelRatio: { value: 1 },
      uNow: { value: 0 }, uBlink: { value: blink ? 1 : 0 },
    },
    vertexShader: dotVertex,
    fragmentShader: dotFragment,
    transparent: true,
    depthWrite: false,
  });
}

/** Points with room for `capacity` dots (and a birth time each, for blinking). */
function dotGeometry(capacity: number): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(capacity * 3), 3));
  geometry.setAttribute('aBorn', new THREE.BufferAttribute(new Float32Array(capacity), 1));
  geometry.setDrawRange(0, 0);
  return geometry;
}

const guide = <T extends THREE.Object3D>(object: T, order = 1): T => {
  object.layers.set(GUIDE_LAYER);
  object.frustumCulled = false;
  object.renderOrder = order;
  return object;
};

const lineMaterial = (color: THREE.Color, opacity: number): THREE.LineBasicMaterial => new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });

/** How many closest-approach points can be showing at once while a screening runs. */
const BLINKS = 512;

export class WindowFan {
  /** What is in space and what is on the ground, each shown or hidden whole. */
  private readonly inSpace = new THREE.Group();
  private readonly onGround = new THREE.Group();
  private readonly lines = new Map<number, { line: THREE.Line; count: number }>();
  private readonly materials = new Map<number, THREE.LineBasicMaterial>(); // one per colour (hex)
  private readonly chosen: THREE.Line;
  private readonly hits: THREE.Points;
  private readonly blinks: THREE.Points;
  private readonly wave: THREE.Line;
  private readonly pad: THREE.Points;
  private readonly dots: THREE.ShaderMaterial[];
  private nextBlink = 0;

  constructor(eci: THREE.Object3D, earth: THREE.Object3D) {
    this.chosen = guide(new THREE.Line(new THREE.BufferGeometry(), lineMaterial(new THREE.Color(1, 1, 1), 0.95)), 2);
    const hitDots = dotMaterial(new THREE.Color(1, 1, 1), 6, 0.95);
    const blinkDots = dotMaterial(new THREE.Color(1, 1, 1), 5, 0.9, true);
    const padDot = dotMaterial(new THREE.Color(0.9, 0.92, 0.95), 5, 0.9);
    this.dots = [hitDots, blinkDots, padDot];
    this.hits = guide(new THREE.Points(new THREE.BufferGeometry(), hitDots), 3);
    this.blinks = guide(new THREE.Points(dotGeometry(BLINKS), blinkDots), 3);
    this.wave = guide(new THREE.Line(new THREE.BufferGeometry(), lineMaterial(new THREE.Color(0.85, 0.88, 0.94), 0.32)));
    this.pad = guide(new THREE.Points(new THREE.BufferGeometry(), padDot), 3);
    this.chosen.visible = this.hits.visible = this.wave.visible = false;
    this.inSpace.add(this.chosen, this.hits, this.blinks, this.wave);
    this.onGround.add(this.pad);
    eci.add(this.inSpace);
    earth.add(this.onGround);
    this.visible = false;
  }

  /** Everything off (a new window, or none). */
  clear(): void {
    for (const c of [...this.lines.keys()]) this.removeLine(c);
    this.chosen.visible = this.hits.visible = this.wave.visible = false;
    this.blinks.geometry.setDrawRange(0, 0);
    this.nextBlink = 0;
  }

  /** One lift-off time's path (inertial km), in `color`, `share` of it drawn (0…1). */
  addLine(c: number, positions: Float32Array, color: THREE.Color, share = 1): void {
    this.removeLine(c);
    const hex = color.getHex();
    let material = this.materials.get(hex);
    if (!material) this.materials.set(hex, (material = lineMaterial(color, 0.42)));
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const line = guide(new THREE.Line(geometry, material));
    const count = positions.length / 3;
    this.lines.set(c, { line, count });
    this.stroke(c, share);
    this.inSpace.add(line);
  }

  hasLine(c: number): boolean {
    return this.lines.has(c);
  }

  lineIds(): number[] {
    return [...this.lines.keys()];
  }

  removeLine(c: number): void {
    const known = this.lines.get(c);
    if (!known) return;
    known.line.removeFromParent();
    known.line.geometry.dispose();
    this.lines.delete(c);
  }

  /** Draw the first `share` (0…1) of a line, from the pad: a stroke drawn out over a few frames. */
  stroke(c: number, share: number): void {
    const known = this.lines.get(c);
    if (known) known.line.geometry.setDrawRange(0, Math.max(0, Math.min(known.count, Math.ceil(known.count * share))));
  }

  /** The chosen minute's line (null: none), in its colour. */
  setChosen(positions: Float32Array | null, color: THREE.Color): void {
    const geometry = new THREE.BufferGeometry();
    if (positions) geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.chosen.geometry.dispose();
    this.chosen.geometry = geometry;
    this.chosen.visible = !!positions;
    (this.chosen.material as THREE.LineBasicMaterial).color.copy(color);
  }

  /** The chosen minute's closest approaches (inertial km, x y z each), shown steadily. */
  setHits(points: Float32Array): void {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(points, 3));
    this.hits.geometry.dispose();
    this.hits.geometry = geometry;
    this.hits.visible = points.length > 0;
  }

  /** A closest approach just found: a point that shows once, from `nowS` (the blink clock). */
  blink(x: number, y: number, z: number, nowS: number): void {
    const geometry = this.blinks.geometry;
    const position = geometry.getAttribute('position') as THREE.BufferAttribute;
    const born = geometry.getAttribute('aBorn') as THREE.BufferAttribute;
    const k = this.nextBlink % BLINKS;
    position.setXYZ(k, x, y, z);
    born.setX(k, nowS);
    position.needsUpdate = born.needsUpdate = true;
    this.nextBlink++;
    geometry.setDrawRange(0, Math.min(BLINKS, this.nextBlink));
  }

  /** The blink clock (seconds), every frame while points may be showing. */
  setNow(nowS: number): void {
    this.dots[1].uniforms.uNow.value = nowS;
  }

  /** The running line: `count` points (inertial km) through the rockets being checked now; 0 hides it. */
  setWave(points: Float32Array, count: number): void {
    let attribute = this.wave.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!attribute || attribute.array.length < points.length) {
      // Made once per window, as large as the window has lift-off times.
      this.wave.geometry.dispose();
      this.wave.geometry = new THREE.BufferGeometry();
      attribute = new THREE.BufferAttribute(new Float32Array(points.length), 3);
      attribute.setUsage(THREE.DynamicDrawUsage);
      this.wave.geometry.setAttribute('position', attribute);
    }
    (attribute.array as Float32Array).set(points.subarray(0, count * 3));
    attribute.needsUpdate = true;
    this.wave.geometry.setDrawRange(0, count);
    this.wave.visible = count > 1;
  }

  /** The pad, on the ground (8 km up, over the sharp ground tiles), turning with the Earth. */
  setPad(latDeg: number, lonDeg: number): void {
    const lat = latDeg * THREE.MathUtils.DEG2RAD, lon = lonDeg * THREE.MathUtils.DEG2RAD, r = 6.371 + 0.008;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(Float32Array.of(r * Math.cos(lat) * Math.cos(lon), r * Math.sin(lat), -r * Math.cos(lat) * Math.sin(lon)), 3));
    this.pad.geometry.dispose();
    this.pad.geometry = geometry;
  }

  set visible(on: boolean) {
    this.inSpace.visible = this.onGround.visible = on;
  }

  /** The renderer's pixel ratio, so a dot is the same few pixels on any screen. */
  pixelRatio(ratio: number): void {
    for (const material of this.dots) material.uniforms.uPixelRatio.value = ratio;
  }
}

/** The names along the arc in the sky. */
export interface SkyWords {
  appear: string;
  peak: string;
  leave: string;
  engineOff: string | null;
}

const arcVertex = /* glsl */ `
  varying vec3 vLocal;
  void main() {
    vLocal = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const arcFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAlpha;
  varying vec3 vLocal;
  ${SKY}
  void main() {
    float sky = aboveHorizon(vLocal);
    if (sky <= 0.0) discard;
    gl_FragColor = vec4(uColor, clamp(uAlpha * (0.55 + 0.45 * sky), 0.0, 1.0));
  }`;

/** Appearing and leaving are named a little above the horizon, clear of the compass letters (as the passes'). */
const LABEL_MIN_DEG = 3;

export class WindowSky {
  private readonly line: THREE.Line;
  private readonly ticks: THREE.LineSegments;
  private readonly head: THREE.Points;
  private readonly material: THREE.ShaderMaterial;
  private readonly headDot: THREE.ShaderMaterial;
  private readonly parent: THREE.Object3D;
  private readonly labels: HTMLDivElement[];
  private readonly anchors = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  private readonly shownAt = ['', '', '', ''];
  private arc: SkyClimb | null = null;
  private engineOff = false;
  private on = false;
  /** Drawn as far as this share (0…1) with a dot at its end, or null: whole, with ticks and names. */
  private share: number | null = null;

  constructor(parent: THREE.Object3D, layer: HTMLElement) {
    this.parent = parent;
    this.material = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(1, 1, 1) }, uAlpha: { value: 0.92 }, uEye: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3(0, 1, 0) } },
      vertexShader: arcVertex,
      fragmentShader: arcFragment,
      transparent: true,
      depthWrite: false,
    });
    this.headDot = dotMaterial(new THREE.Color(1, 1, 1), 5, 0.95);
    this.line = guide(new THREE.Line(new THREE.BufferGeometry(), this.material));
    this.ticks = guide(new THREE.LineSegments(new THREE.BufferGeometry(), this.material));
    this.head = guide(new THREE.Points(dotGeometry(1), this.headDot), 2);
    this.head.geometry.setDrawRange(0, 1);
    this.line.visible = this.ticks.visible = this.head.visible = false;
    parent.add(this.line, this.ticks, this.head);
    this.labels = [0, 1, 2, 3].map(() => {
      const el = document.createElement('div');
      el.className = 'sky-label cw-sky-label';
      el.style.display = 'none';
      layer.append(el);
      return el;
    });
  }

  /** The arc to draw (null: none), seen from `eye`, with its names. */
  set(arc: SkyClimb | null, eye: Eye, words: SkyWords | null): void {
    this.arc = arc && words ? arc : null;
    this.shownAt.fill('');
    for (const el of this.labels) el.style.display = 'none';
    if (!this.arc || !words) {
      this.sync();
      return;
    }
    const a = this.arc;
    this.eye(eye);
    const line = new THREE.BufferGeometry();
    line.setAttribute('position', new THREE.BufferAttribute(a.positions, 3));
    this.line.geometry.dispose();
    this.line.geometry = line;
    const ticks = new THREE.BufferGeometry();
    ticks.setAttribute('position', new THREE.BufferAttribute(a.ticks, 3));
    this.ticks.geometry.dispose();
    this.ticks.geometry = ticks;

    // Where the names go: appearing and leaving a little above the horizon, the highest point, the engine stopping.
    const n = a.times.length;
    const at = (k: number, out: THREE.Vector3) => out.set(a.positions[k * 3], a.positions[k * 3 + 1], a.positions[k * 3 + 2]);
    const nearest = (ms: number): number => {
      let best = 0;
      for (let k = 1; k < n; k++) if (Math.abs(a.times[k] - ms) < Math.abs(a.times[best] - ms)) best = k;
      return best;
    };
    const above = (k: number) => elevationDeg(eye, at(k, new THREE.Vector3())) >= LABEL_MIN_DEG;
    let first = 0;
    while (first < n - 1 && !above(first)) first++;
    let last = n - 1;
    while (last > 0 && !above(last)) last--;
    at(first, this.anchors[0]);
    at(nearest(a.peakMs), this.anchors[1]);
    at(last, this.anchors[2]);
    this.engineOff = a.engineOffMs !== null && words.engineOff !== null;
    if (this.engineOff) at(nearest(a.engineOffMs!), this.anchors[3]);
    [words.appear, words.peak, words.leave, words.engineOff ?? ''].forEach((text, k) => {
      if (this.labels[k].textContent !== text) this.labels[k].textContent = text;
    });
    this.sync();
  }

  /** The arc's colour (linear), held under the bloom's threshold. */
  setColor(color: THREE.Color): void {
    (this.material.uniforms.uColor.value as THREE.Color).copy(color).multiplyScalar(0.9);
  }

  /** While the screening runs: drawn from where it appears as far as `share` (0…1), a dot at its end. Null: whole and settled. */
  progress(share: number | null): void {
    this.share = share === null ? null : Math.max(0, Math.min(1, share));
    this.sync();
  }

  private sync(): void {
    const a = this.arc;
    const show = this.on && a !== null;
    this.line.visible = show;
    this.ticks.visible = show && this.share === null;
    this.head.visible = show && this.share !== null;
    if (!a) return;
    const n = a.times.length;
    if (this.share === null) {
      this.line.geometry.setDrawRange(0, n);
      return;
    }
    // The end of the part drawn, between two samples.
    const x = this.share * (n - 1), k = Math.min(n - 2, Math.floor(x)), f = x - k;
    this.line.geometry.setDrawRange(0, k + 2);
    const position = this.head.geometry.getAttribute('position') as THREE.BufferAttribute;
    position.setXYZ(0, ...([0, 1, 2].map((i) => a.positions[k * 3 + i] * (1 - f) + a.positions[(k + 1) * 3 + i] * f) as [number, number, number]));
    position.needsUpdate = true;
  }

  private eye(eye: Eye): void {
    (this.material.uniforms.uEye.value as THREE.Vector3).set(eye.x, eye.y, eye.z);
    (this.material.uniforms.uUp.value as THREE.Vector3).set(eye.ux, eye.uy, eye.uz);
  }

  set visible(on: boolean) {
    if (on === this.on) return;
    this.on = on;
    this.sync();
    if (!on) {
      for (const el of this.labels) el.style.display = 'none';
      this.shownAt.fill('');
    }
  }

  pixelRatio(ratio: number): void {
    this.headDot.uniforms.uPixelRatio.value = ratio;
  }

  /** Every frame while shown: place the names over the picture (only once it has settled). */
  update(camera: THREE.Camera, eye: Eye): void {
    if (!this.arc || !this.on) return;
    this.eye(eye);
    const width = window.innerWidth, height = window.innerHeight;
    const p = new THREE.Vector3();
    this.anchors.forEach((anchor, k) => {
      const el = this.labels[k];
      let place = 'none';
      if (this.share === null && (k < 3 || this.engineOff)) {
        p.copy(anchor);
        const up = elevationDeg(eye, p) > 0;
        p.applyMatrix4(this.parent.matrixWorld).project(camera);
        // The engine's stopping is named under its point, the others over theirs, so two close together do not overlap.
        if (up && p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05) place = `translate(${((p.x * 0.5 + 0.5) * width + 9).toFixed(1)}px, ${((0.5 - p.y * 0.5) * height + (k === 3 ? 9 : -7)).toFixed(1)}px)`;
      }
      if (place === this.shownAt[k]) return;
      this.shownAt[k] = place;
      el.style.display = place === 'none' ? 'none' : '';
      if (place !== 'none') el.style.transform = place;
    });
  }
}

function elevationDeg(eye: Eye, p: THREE.Vector3): number {
  const dx = p.x - eye.x, dy = p.y - eye.y, dz = p.z - eye.z;
  const length = Math.hypot(dx, dy, dz);
  return length > 0 ? Math.asin(THREE.MathUtils.clamp((dx * eye.ux + dy * eye.uy + dz * eye.uz) / length, -1, 1)) * THREE.MathUtils.RAD2DEG : 90;
}

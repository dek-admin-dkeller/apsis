/**
 * Satellite paths in the sky view, drawn (features/skyPaths.ts runs them; data/skyPaths.ts has
 * the maths). Two things, both children of the turning Earth (`globe.earth`), because what a
 * camera on the ground records is the path relative to the ground:
 *
 *   SkyStreaks  every streak in ONE THREE.LineSegments (one draw call). Each point carries its
 *               time, so the vertex and fragment shaders cut the streak at the clock's "now"
 *               and fade it to nothing at its tail: it grows smoothly every frame between the
 *               worker's answers, and the CPU does nothing per frame but set four uniforms.
 *   SkyPass     the selected object's whole pass, horizon to horizon, brighter, with a tick
 *               every minute (or every few on a long pass), a chevron at the highest point
 *               saying which way it goes, and the times of rise, highest point and set as
 *               names in the sky (the `.sky-label` look).
 *
 * Both are cut at the sky view's horizon in the fragment shader (the eye and its vertical are
 * uniforms), dimmer near the horizon, and faint where the satellite is in the Earth's shadow:
 * a long exposure only records what the Sun lights. Thin lines, normal blending (crossings do
 * not add up to a glare), colours held under the bloom's threshold. They are on the default
 * layer, not GUIDE_LAYER: the planetarium dome draws them too, as the real sky over the ground
 * station, whatever its "Hide orbit lines".
 */

import * as THREE from 'three';
import type { Eye, PassArc, TrailReply } from '../data/skyPaths.ts';

/** The horizon cut and the light, shared by both shaders (and the launch window's arc in the sky view, render/windowView.ts). */
export const SKY = /* glsl */ `
  uniform vec3 uEye;  // the sky view's eye, in the Earth mesh's axes
  uniform vec3 uUp;   // its vertical
  // How much of a point's light is drawn for its height above the horizon (0: below it, cut).
  float aboveHorizon(vec3 p) {
    vec3 d = p - uEye;
    float len = length(d);
    float sinEl = len > 0.0 ? dot(d, uUp) / len : 1.0;
    if (sinEl <= 0.0) return 0.0;
    return 0.35 + 0.65 * smoothstep(0.0, 0.26, sinEl); // dimmer low down, as through more air (full from 15° up)
  }
  // Sunlit, or in the Earth's shadow: there a satellite reflects nothing, so a photograph would
  // lose it. Kept as a trace rather than removed, so the streak can still be followed; at night
  // most low satellites are in shadow, and this is what keeps the picture calm.
  float sunlight(float lit) { return mix(0.12, 1.0, clamp(lit, 0.0, 1.0)); }
`;

const streakVertex = /* glsl */ `
  attribute vec3 aInfo;   // seconds from the answer's time; 1 sunlit, 0 shadow, -1 unknown; the streak's span (s)
  attribute vec3 aColor;  // the satellite's own colour (linear), as its dot is drawn
  uniform float uNow;     // the clock, seconds from the answer's time
  uniform float uDir;     // 1: the clock runs forwards; -1: backwards (the streak trails behind what is seen)
  varying vec3 vColor;
  varying vec3 vLocal;
  varying float vAge;     // 0 at the head (now) … 1 at the tail
  varying float vLit;
  void main() {
    vColor = aColor;
    vLocal = position;
    vAge = (uNow - aInfo.x) * uDir / max(aInfo.z, 1.0);
    vLit = aInfo.y;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const streakFragment = /* glsl */ `
  uniform float uStrength;
  varying vec3 vColor;
  varying vec3 vLocal;
  varying float vAge;
  varying float vLit;
  ${SKY}
  void main() {
    // Not yet flown (ahead of now), older than the streak, or a point SGP4 could not give: nothing.
    if (vAge < 0.0 || vAge > 1.0 || vLit < -0.5) discard;
    float sky = aboveHorizon(vLocal);
    if (sky <= 0.0) discard;
    float tail = 1.0 - vAge;
    float alpha = tail * tail * sky * sunlight(vLit) * uStrength; // transparent at the tail, the satellite's colour at its head
    gl_FragColor = vec4(min(vColor, vec3(0.9)), clamp(alpha, 0.0, 1.0));
  }`;

const passVertex = /* glsl */ `
  attribute float aLit;
  varying vec3 vLocal;
  varying float vLit;
  void main() {
    vLocal = position;
    vLit = aLit;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const passFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAlpha;
  varying vec3 vLocal;
  varying float vLit;
  ${SKY}
  void main() {
    float sky = aboveHorizon(vLocal);
    if (sky <= 0.0) discard;
    // In the Earth's shadow the pass is two thirds as bright, not a streak's eighth: it is a guide to follow.
    float light = mix(0.65, 1.0, clamp(vLit, 0.0, 1.0));
    gl_FragColor = vec4(uColor, clamp(uAlpha * light * (0.55 + 0.45 * sky), 0.0, 1.0));
  }`;

const eyeUniforms = () => ({ uEye: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3(0, 1, 0) } });
const setEye = (material: THREE.ShaderMaterial, eye: Eye) => {
  (material.uniforms.uEye.value as THREE.Vector3).set(eye.x, eye.y, eye.z);
  (material.uniforms.uUp.value as THREE.Vector3).set(eye.ux, eye.uy, eye.uz);
};

export class SkyStreaks {
  private readonly lines: THREE.LineSegments;
  private readonly material: THREE.ShaderMaterial;
  private baseMs = 0;
  private objects: Uint32Array = new Uint32Array(0);
  private counts: Uint16Array = new Uint16Array(0);

  constructor(parent: THREE.Object3D) {
    this.material = new THREE.ShaderMaterial({
      uniforms: { uNow: { value: 0 }, uDir: { value: 1 }, uStrength: { value: 0.8 }, ...eyeUniforms() },
      vertexShader: streakVertex,
      fragmentShader: streakFragment,
      transparent: true,
      depthWrite: false,
    });
    this.lines = new THREE.LineSegments(new THREE.BufferGeometry(), this.material);
    this.lines.frustumCulled = false; // the points are cut in the shader; a bounding sphere would only cost time
    this.lines.renderOrder = 1; // under the satellites' dots (2)
    this.lines.visible = false;
    parent.add(this.lines);
  }

  /**
   * A new answer from the worker. Its arrays become the geometry as they are (no copy); the
   * colours are each object's own, from `color`. Returns the bytes handed to the graphics card.
   */
  set(reply: TrailReply, color: (index: number, out: THREE.Color) => void): number {
    const { objects, counts } = reply;
    const points = reply.positions.length / 3;
    let segments = 0;
    for (const count of counts) segments += Math.max(0, count - 1);
    const index = points > 65535 ? new Uint32Array(segments * 2) : new Uint16Array(segments * 2);
    for (let n = 0, start = 0, w = 0; n < objects.length; start += counts[n], n++) {
      for (let j = 1; j < counts[n]; j++) {
        index[w++] = start + j - 1;
        index[w++] = start + j;
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(reply.positions, 3));
    geometry.setAttribute('aInfo', new THREE.BufferAttribute(reply.info, 3));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(points * 3), 3));
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    // A new geometry each time: every renderer drawing it (the main view, the dome's window)
    // uploads it whole, and dispose() frees the old one in each of them.
    const old = this.lines.geometry;
    this.lines.geometry = geometry;
    old.dispose();
    this.baseMs = reply.baseMs;
    this.objects = objects;
    this.counts = counts;
    this.material.uniforms.uDir.value = reply.dir;
    this.recolor(color);
    return reply.positions.byteLength + reply.info.byteLength + points * 12 + index.byteLength;
  }

  /** Paint each streak in its object's colour again (the colour mode changed). */
  recolor(color: (index: number, out: THREE.Color) => void): void {
    const attribute = this.lines.geometry.getAttribute('aColor') as THREE.BufferAttribute | undefined;
    if (!attribute) return;
    const colors = attribute.array as Float32Array;
    const c = new THREE.Color();
    for (let n = 0, w = 0; n < this.objects.length; n++) {
      color(this.objects[n], c);
      for (let j = 0; j < this.counts[n]; j++, w++) {
        colors[w * 3] = c.r;
        colors[w * 3 + 1] = c.g;
        colors[w * 3 + 2] = c.b;
      }
    }
    attribute.needsUpdate = true;
  }

  /** Every frame while shown: the clock (Unix ms) and the eye. */
  update(timeMs: number, eye: Eye): void {
    this.material.uniforms.uNow.value = (timeMs - this.baseMs) / 1000;
    setEye(this.material, eye);
  }

  set visible(on: boolean) {
    this.lines.visible = on;
  }

  /** Forget the streaks (the switch went off, the sky view closed, the catalogue changed). */
  clear(): void {
    const old = this.lines.geometry;
    this.lines.geometry = new THREE.BufferGeometry();
    old.dispose();
    this.objects = new Uint32Array(0);
    this.counts = new Uint16Array(0);
    this.lines.visible = false;
  }
}

/** Tick spacing for a pass: the first of these (minutes) that leaves at most this many ticks. */
const TICK_MINUTES = [1, 2, 5, 10, 15, 30, 60, 120];
const MAX_TICKS = 20;
const TICK_DEG = 0.45; // half the length of a tick, as an angle in the sky
const CHEVRON_DEG = 1.3; // length of each arm of the chevron
const LABEL_MIN_DEG = 3; // rise and set are named a little above the horizon, clear of the compass letters

export interface PassLabels {
  rise: string;
  peak: string;
  set: string;
}

export class SkyPass {
  private readonly line: THREE.Line;
  private readonly marks: THREE.LineSegments;
  private readonly material: THREE.ShaderMaterial;
  private readonly parent: THREE.Object3D;
  private readonly labels: HTMLDivElement[];
  private readonly anchors = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  private readonly shownAt: string[] = ['', '', ''];
  private arc: PassArc | null = null;

  constructor(parent: THREE.Object3D, layer: HTMLElement) {
    this.parent = parent;
    this.material = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(1, 1, 1) }, uAlpha: { value: 0.9 }, ...eyeUniforms() },
      vertexShader: passVertex,
      fragmentShader: passFragment,
      transparent: true,
      depthWrite: false,
    });
    this.line = new THREE.Line(new THREE.BufferGeometry(), this.material);
    this.marks = new THREE.LineSegments(new THREE.BufferGeometry(), this.material);
    for (const object of [this.line, this.marks]) {
      object.frustumCulled = false;
      object.renderOrder = 1;
      object.visible = false;
      parent.add(object);
    }
    this.labels = [0, 1, 2].map(() => {
      const el = document.createElement('div');
      el.className = 'sky-label sky-pass-label';
      el.style.display = 'none';
      layer.append(el);
      return el;
    });
  }

  /** The pass to draw (null: none), in `color` (linear), seen from `eye`. */
  set(arc: PassArc | null, color: THREE.Color, eye: Eye, words: PassLabels | null): void {
    this.arc = arc;
    if (!arc || !words) {
      this.line.visible = this.marks.visible = false;
      for (const el of this.labels) el.style.display = 'none';
      return;
    }
    // Brighter than any streak: the object's colour, most of the way to white, held under the bloom's threshold.
    (this.material.uniforms.uColor.value as THREE.Color).copy(color).lerp(new THREE.Color(1, 1, 1), 0.6).multiplyScalar(0.88);
    setEye(this.material, eye);

    const line = new THREE.BufferGeometry();
    line.setAttribute('position', new THREE.BufferAttribute(arc.positions, 3));
    line.setAttribute('aLit', new THREE.BufferAttribute(Float32Array.from(arc.lit), 1));
    this.line.geometry.dispose();
    this.line.geometry = line;

    const marks = passMarks(arc, eye);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(marks.positions, 3));
    geometry.setAttribute('aLit', new THREE.BufferAttribute(marks.lit, 1));
    this.marks.geometry.dispose();
    this.marks.geometry = geometry;
    this.line.visible = this.marks.visible = true;

    // Where the three names go: rise and set a little above the horizon, the highest point itself.
    const n = arc.times.length;
    const at = (k: number, out: THREE.Vector3) => out.set(arc.positions[k * 3], arc.positions[k * 3 + 1], arc.positions[k * 3 + 2]);
    const above = (k: number) => elevationDeg(eye, at(k, new THREE.Vector3())) >= LABEL_MIN_DEG;
    let first = 0;
    while (first < n - 1 && !above(first)) first++;
    let last = n - 1;
    while (last > 0 && !above(last)) last--;
    let peak = 0;
    for (let k = 1; k < n; k++) if (arc.times[k] <= arc.peakMs) peak = k;
    at(first, this.anchors[0]);
    at(peak, this.anchors[1]);
    at(last, this.anchors[2]);
    [words.rise, words.peak, words.set].forEach((text, k) => {
      if (this.labels[k].textContent !== text) this.labels[k].textContent = text;
    });
  }

  /** Every frame while shown: place the three names over the picture. */
  update(camera: THREE.Camera, eye: Eye): void {
    if (!this.arc) return;
    setEye(this.material, eye);
    const width = window.innerWidth, height = window.innerHeight;
    const p = new THREE.Vector3();
    this.anchors.forEach((anchor, k) => {
      const el = this.labels[k];
      p.copy(anchor);
      const up = elevationDeg(eye, p) > 0;
      p.applyMatrix4(this.parent.matrixWorld).project(camera);
      const shown = up && p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05;
      const place = shown ? `translate(${((p.x * 0.5 + 0.5) * width + 9).toFixed(1)}px, ${((0.5 - p.y * 0.5) * height - 7).toFixed(1)}px)` : 'none';
      if (place === this.shownAt[k]) return;
      this.shownAt[k] = place;
      el.style.display = shown ? '' : 'none';
      if (shown) el.style.transform = place;
    });
  }

  get showing(): boolean {
    return this.arc !== null;
  }
}

function elevationDeg(eye: Eye, p: THREE.Vector3): number {
  const d = new THREE.Vector3(p.x - eye.x, p.y - eye.y, p.z - eye.z);
  const length = d.length();
  return length > 0 ? Math.asin(THREE.MathUtils.clamp((d.x * eye.ux + d.y * eye.uy + d.z * eye.uz) / length, -1, 1)) * THREE.MathUtils.RAD2DEG : 90;
}

/**
 * The marks along a pass: a short tick across the path at every whole minute (or every few
 * minutes on a long pass), and a chevron at the highest point pointing the way it goes. Each is
 * sized as an angle in the sky (its length grows with the distance), so all read the same.
 */
function passMarks(arc: PassArc, eye: Eye): { positions: Float32Array; lit: Float32Array } {
  const out: number[] = [];
  const lit: number[] = [];
  const n = arc.times.length;
  const P = (k: number) => new THREE.Vector3(arc.positions[k * 3], arc.positions[k * 3 + 1], arc.positions[k * 3 + 2]);
  const eyeAt = new THREE.Vector3(eye.x, eye.y, eye.z);
  /** Position, direction of travel (across the line of sight) and the side vector at time t. */
  const frameAt = (t: number) => {
    let k = 0;
    while (k < n - 2 && arc.times[k + 1] < t) k++;
    const share = THREE.MathUtils.clamp((t - arc.times[k]) / (arc.times[k + 1] - arc.times[k] || 1), 0, 1);
    const a = P(k), b = P(k + 1);
    const at = a.clone().lerp(b, share);
    const sight = at.clone().sub(eyeAt);
    const range = sight.length();
    sight.normalize();
    const along = b.sub(a);
    along.addScaledVector(sight, -along.dot(sight)).normalize();
    const side = new THREE.Vector3().crossVectors(along, sight).normalize();
    return { at, along, side, range, lit: arc.lit[share < 0.5 ? k : k + 1] };
  };
  const push = (a: THREE.Vector3, b: THREE.Vector3, l: number) => {
    out.push(a.x, a.y, a.z, b.x, b.y, b.z);
    lit.push(l, l);
  };
  const span = arc.setMs - arc.riseMs;
  const minutes = TICK_MINUTES.find((m) => span / (m * 60000) <= MAX_TICKS) ?? 120;
  const every = minutes * 60000;
  for (let t = Math.ceil(arc.riseMs / every) * every; t < arc.setMs; t += every) {
    const f = frameAt(t);
    const half = f.range * Math.tan(TICK_DEG * THREE.MathUtils.DEG2RAD);
    push(f.at.clone().addScaledVector(f.side, half), f.at.clone().addScaledVector(f.side, -half), f.lit);
  }
  const f = frameAt(arc.peakMs);
  const arm = f.range * Math.tan(CHEVRON_DEG * THREE.MathUtils.DEG2RAD);
  const back = Math.cos(0.6), wide = Math.sin(0.6); // arms 34° off the path
  for (const s of [1, -1]) {
    const end = f.at.clone().addScaledVector(f.along, -arm * back).addScaledVector(f.side, s * arm * wide);
    push(f.at, end, f.lit);
  }
  return { positions: Float32Array.from(out), lit: Float32Array.from(lit) };
}

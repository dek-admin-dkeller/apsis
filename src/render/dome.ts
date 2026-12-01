/**
 * The picture for a planetarium dome: a "domemaster", the circular fisheye image that every
 * fulldome system (Spitz SciDome, Digistar, the open-source ones) takes as its input.
 *
 * How it is made. A fisheye cannot be drawn by one ordinary camera (a perspective camera
 * cannot see 180° at once), so the scene is drawn by up to six cameras standing at the same
 * point, each looking along one axis of a cube with a 90° (plus a little) field of view, into
 * a texture of its own. A full-screen pass then works out, for every pixel of the output,
 * which direction on the dome it is (azimuthal equidistant projection: the distance from the
 * centre is proportional to the angle from the dome's top) and reads that direction from the
 * right face. The back face is drawn only when the dome is wider than a hemisphere.
 *
 * Conventions (the domemaster standard, see docs/PLANETARIUM.md):
 *   - the centre of the circle is the top of the dome (its zenith);
 *   - the edge of the circle is the dome's rim (its "springline"), for a 180° dome;
 *   - the BOTTOM of the image is the FRONT of the dome, where a seated audience faces;
 *   - outside the circle is black.
 *
 * Which way the dome looks into the scene ("the dome frame") is chosen by the caller each frame
 * (see DomeAim): either following the app's camera, with what the camera looks at placed a set
 * height above the front rim, or level with the real horizon (the sky view: the dome becomes
 * the sky over the ground station, tilted to match a tilted dome).
 *
 * Nothing here knows about the app: it takes a scene and a camera, and its own renderer, so it
 * can draw into a second window's canvas while the app's own window keeps its usual view.
 * Bloom and tone mapping are applied to the fisheye, as the app applies them to its own view.
 */

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

/** What the main view shows this frame (SceneKit.picture()): the dome draws the same. */
export interface DomePicture {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** Another scene being dissolved in (the move between the Earth and the solar system), and how far. */
  other: { scene: THREE.Scene; camera: THREE.PerspectiveCamera } | null;
  amount: number;
  bloom: number;
}

/** How the dome is pointed into the scene, in the scene's (world) axes. */
export type DomeAim =
  /** Follow the camera: what it looks at sits `aimDeg` above the dome's front rim (90 = the top). */
  | { kind: 'camera' }
  /** Level with the ground: `up` is the local vertical, `front` the horizontal direction the audience faces. */
  | { kind: 'horizon'; up: THREE.Vector3; front: THREE.Vector3 };

export interface DomeOptions {
  /** Field of view of the fisheye, degrees: 180 for a hemisphere, more for some tilted domes. */
  fovDeg: number;
  /** In camera mode, how high above the front rim the camera's line of sight is placed, degrees. */
  aimDeg: number;
  /** In horizon mode, how far the dome itself is tilted towards the front, degrees (0 for a level dome). */
  tiltDeg: number;
  /** Turn the whole picture about the dome's top, degrees (if the system's "front" is not at the bottom). */
  spinDeg: number;
  /** Point sprites (satellites, stars) are drawn this many times larger than in the app's own view. */
  dotScale: number;
  /** Largest cube face, pixels: the main cost. 2048 suits a 4K dome on a good graphics card. */
  maxFace: number;
  /** Draw the calibration grid (altitude rings, azimuth spokes, the front marked). */
  grid: boolean;
}

export const DOME_DEFAULTS: DomeOptions = {
  fovDeg: 180,
  aimDeg: 35,
  tiltDeg: 0,
  spinDeg: 0,
  dotScale: 1.6,
  maxFace: 2048,
  grid: false,
};

/** Each face sees a little more than 90° so that filtering never reads past an edge (no seams). */
const FACE_FOV = 92;
const FACE_TAN = Math.tan(THREE.MathUtils.degToRad(FACE_FOV / 2));

/**
 * The six faces, in the dome's own frame: −Z is the dome's top (the centre of the image), +Y
 * the back of the dome (the top of the image), +X the right. The order matches the shader.
 */
const FACES: { look: THREE.Vector3; up: THREE.Vector3 }[] = [
  { look: new THREE.Vector3(0, 0, -1), up: new THREE.Vector3(0, 1, 0) }, // 0 top of the dome
  { look: new THREE.Vector3(1, 0, 0), up: new THREE.Vector3(0, 1, 0) }, // 1 right
  { look: new THREE.Vector3(-1, 0, 0), up: new THREE.Vector3(0, 1, 0) }, // 2 left
  { look: new THREE.Vector3(0, 1, 0), up: new THREE.Vector3(0, 0, 1) }, // 3 back
  { look: new THREE.Vector3(0, -1, 0), up: new THREE.Vector3(0, 0, -1) }, // 4 front
  { look: new THREE.Vector3(0, 0, 1), up: new THREE.Vector3(0, 1, 0) }, // 5 behind the audience (only past 180°)
];

const fisheyeShader = /* glsl */ `
  uniform sampler2D tFace0;
  uniform sampler2D tFace1;
  uniform sampler2D tFace2;
  uniform sampler2D tFace3;
  uniform sampler2D tFace4;
  uniform sampler2D tFace5;
  uniform mat3 uToFace[6];   // dome frame → each face camera's own axes
  uniform float uFaceScale;  // 0.5 / tan(face fov / 2)
  uniform float uHalfFov;    // radians
  uniform float uSpin;       // radians
  uniform vec2 uSize;        // output size, pixels
  uniform float uGrid;
  varying vec2 vUv;

  vec2 faceUv(int i, vec3 d) {
    vec3 f = uToFace[i] * d;
    float depth = max(-f.z, 1e-4);
    return clamp(f.xy / depth * uFaceScale + 0.5, 0.0, 1.0);
  }

  void main() {
    // Centred, in units of the circle's radius: the circle fills the shorter side of the output.
    vec2 px = (vUv - 0.5) * uSize;
    float radius = 0.5 * min(uSize.x, uSize.y);
    vec2 p = px / max(radius, 1.0);
    float r = length(p);
    if (r > 1.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
    float theta = r * uHalfFov;
    float phi = (r > 1e-6 ? atan(p.y, p.x) : 0.0) + uSpin;
    vec3 d = vec3(sin(theta) * cos(phi), sin(theta) * sin(phi), -cos(theta));

    vec3 a = abs(d);
    vec3 c;
    if (d.z > a.x && d.z > a.y) c = texture2D(tFace5, faceUv(5, d)).rgb;
    else if (-d.z >= a.x && -d.z >= a.y) c = texture2D(tFace0, faceUv(0, d)).rgb;
    else if (a.x >= a.y) c = d.x > 0.0 ? texture2D(tFace1, faceUv(1, d)).rgb : texture2D(tFace2, faceUv(2, d)).rgb;
    else c = d.y > 0.0 ? texture2D(tFace3, faceUv(3, d)).rgb : texture2D(tFace4, faceUv(4, d)).rgb;

    if (uGrid > 0.5) {
      // Calibration: rings every 10° of altitude (the 0° ring is the rim of a 180° dome), spokes
      // every 30° of azimuth, and the front of the dome marked by a warm spoke and a wedge.
      float alt = 90.0 - degrees(theta);
      float az = degrees(atan(p.x, -p.y)); // 0 = front (bottom of the image), clockwise seen from below
      float pxPerDeg = radius / degrees(uHalfFov);
      float ring = abs(alt - 10.0 * floor(alt / 10.0 + 0.5)) * pxPerDeg;
      float spokeDeg = abs(az - 30.0 * floor(az / 30.0 + 0.5));
      float spoke = radians(spokeDeg) * r * radius;
      float line = 1.0 - smoothstep(0.6, 1.6, min(ring, r > 0.04 ? spoke : 99.0));
      float horizon = 1.0 - smoothstep(1.0, 2.6, abs(alt) * pxPerDeg);
      float front = (radians(abs(az)) * r * radius < 2.5 && alt < 60.0) ? 1.0 : 0.0;
      c = mix(c, vec3(0.55), line * 0.85);
      c = mix(c, vec3(0.2, 0.9, 1.0), horizon);
      c = mix(c, vec3(1.0, 0.55, 0.15), front);
    }
    gl_FragColor = vec4(clamp(c, 0.0, 6.0e4), 1.0);
  }`;

const passVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

/**
 * Draws a scene as a fisheye into a render target: the six faces, then the fold. Kept apart
 * from the pass below so that the dissolve between two scenes can fold both.
 */
class Fisheye {
  private readonly faces: THREE.PerspectiveCamera[] = FACES.map(() => new THREE.PerspectiveCamera(FACE_FOV, 1, 0.1, 1000));
  private readonly faceQuat: THREE.Quaternion[] = [];
  private targets: THREE.WebGLRenderTarget[] = [];
  private faceSize = 0;
  private readonly material: THREE.ShaderMaterial;
  private readonly quad: FullScreenQuad;
  private readonly domeQuat = new THREE.Quaternion();
  private readonly position = new THREE.Vector3();
  /**
   * Point-sprite materials found in the scene (uPixelRatio), and objects that belong to a flat
   * screen only (`userData.screenOnly`: the lens flare), looked up again now and then.
   */
  private found: { scene: THREE.Scene; at: number; sprites: THREE.ShaderMaterial[]; screenOnly: THREE.Object3D[] } | null = null;

  constructor() {
    const toFace: THREE.Matrix3[] = [];
    for (const face of FACES) {
      // Object3D.lookAt points +Z at the target for ordinary objects and −Z for cameras: aim a
      // camera so that its line of sight (−Z) runs along the face's axis.
      const camera = new THREE.PerspectiveCamera();
      camera.up.copy(face.up);
      camera.lookAt(face.look);
      this.faceQuat.push(camera.quaternion.clone());
      toFace.push(new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(camera.quaternion.clone().invert())));
    }
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tFace0: { value: null }, tFace1: { value: null }, tFace2: { value: null },
        tFace3: { value: null }, tFace4: { value: null }, tFace5: { value: null },
        uToFace: { value: toFace },
        uFaceScale: { value: 0.5 / FACE_TAN },
        uHalfFov: { value: Math.PI / 2 },
        uSpin: { value: 0 },
        uSize: { value: new THREE.Vector2(1, 1) },
        uGrid: { value: 0 },
      },
      vertexShader: passVertex,
      fragmentShader: fisheyeShader,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.material);
  }

  /** Cube faces sized so that their pixels match the fisheye's at the dome's top. */
  private ensureFaces(outputPx: number, options: DomeOptions): void {
    // Pixels per radian of the fisheye (outputPx across fovDeg), and of a face at its centre.
    const perRadian = outputPx / THREE.MathUtils.degToRad(options.fovDeg);
    const wanted = Math.round(THREE.MathUtils.clamp(2 * perRadian * FACE_TAN, 256, options.maxFace) / 16) * 16;
    if (wanted === this.faceSize) return;
    for (const target of this.targets) target.dispose();
    this.faceSize = wanted;
    // Anti-aliasing only while it is cheap: six multisampled 2048² buffers would be ~800 MB.
    const samples = wanted <= 1024 ? 4 : 0;
    this.targets = FACES.map(() => new THREE.WebGLRenderTarget(wanted, wanted, { type: THREE.HalfFloatType, samples }));
    this.targets.forEach((target, i) => (this.material.uniforms[`tFace${i}`].value = target.texture));
  }

  /** The dome's orientation in the scene, this frame. */
  private orient(camera: THREE.PerspectiveCamera, aim: DomeAim, options: DomeOptions): void {
    if (aim.kind === 'camera') {
      // Turn the camera's frame back about its own x axis so that its line of sight lands
      // aimDeg above the front rim: the dome's top is then (90 − aimDeg) "above" the camera's view.
      const lift = THREE.MathUtils.degToRad(90 - options.aimDeg);
      camera.getWorldQuaternion(this.domeQuat);
      this.domeQuat.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), lift));
      return;
    }
    // Level with the ground. The dome's top leans towards the front by the dome's own tilt, so
    // the real horizon is level for an audience under a tilted dome.
    const tilt = THREE.MathUtils.degToRad(options.tiltDeg);
    const up = aim.up.clone().normalize();
    const front = aim.front.clone().addScaledVector(up, -aim.front.dot(up));
    if (front.lengthSq() < 1e-10) front.set(1, 0, 0).addScaledVector(up, -up.x);
    front.normalize();
    const top = up.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(front, Math.sin(tilt));
    const back = front.clone().multiplyScalar(-Math.cos(tilt)).addScaledVector(up, Math.sin(tilt));
    const z = top.clone().negate(); // the dome frame's −Z is its top
    const x = new THREE.Vector3().crossVectors(back, z).normalize();
    this.domeQuat.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, back, z));
  }

  /**
   * Point sprites have their size in pixels (uPixelRatio uniforms): on a dome that is metres
   * across they are scaled up while the faces are drawn, then put back. Things meant only for a
   * flat screen are hidden meanwhile.
   */
  private lookUp(scene: THREE.Scene): { sprites: THREE.ShaderMaterial[]; screenOnly: THREE.Object3D[] } {
    const now = performance.now();
    if (this.found && this.found.scene === scene && now - this.found.at < 1000) return this.found;
    const sprites = new Set<THREE.ShaderMaterial>();
    const screenOnly: THREE.Object3D[] = [];
    scene.traverse((object) => {
      if (object.userData.screenOnly) screenOnly.push(object);
      const material = (object as THREE.Mesh).material;
      for (const one of Array.isArray(material) ? material : material ? [material] : []) {
        if ((one as THREE.ShaderMaterial).uniforms?.uPixelRatio) sprites.add(one as THREE.ShaderMaterial);
      }
    });
    this.found = { scene, at: now, sprites: [...sprites], screenOnly };
    return this.found;
  }

  draw(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, aim: DomeAim,
    options: DomeOptions, output: THREE.WebGLRenderTarget): void {
    this.ensureFaces(Math.min(output.width, output.height), options);
    this.orient(camera, aim, options);
    camera.getWorldPosition(this.position);
    const { sprites, screenOnly } = this.lookUp(scene);
    const saved = sprites.map((m) => m.uniforms.uPixelRatio.value as number);
    sprites.forEach((m, i) => (m.uniforms.uPixelRatio.value = saved[i] * options.dotScale));
    const shown = screenOnly.map((object) => object.visible);
    for (const object of screenOnly) object.visible = false;
    const behind = options.fovDeg > 180.5;
    const keepTarget = renderer.getRenderTarget();
    for (let i = 0; i < FACES.length; i++) {
      if (i === 5 && !behind) continue;
      const face = this.faces[i];
      face.position.copy(this.position);
      face.quaternion.copy(this.domeQuat).multiply(this.faceQuat[i]);
      face.layers.mask = camera.layers.mask;
      if (face.near !== camera.near || face.far !== camera.far) {
        face.near = camera.near;
        face.far = camera.far;
        face.updateProjectionMatrix();
      }
      face.updateMatrixWorld(true);
      renderer.setRenderTarget(this.targets[i]);
      renderer.render(scene, face);
    }
    sprites.forEach((m, i) => (m.uniforms.uPixelRatio.value = saved[i]));
    screenOnly.forEach((object, i) => (object.visible = shown[i]));

    const u = this.material.uniforms;
    u.uHalfFov.value = THREE.MathUtils.degToRad(options.fovDeg / 2);
    u.uSpin.value = THREE.MathUtils.degToRad(options.spinDeg);
    u.uSize.value.set(output.width, output.height);
    u.uGrid.value = options.grid ? 1 : 0;
    renderer.setRenderTarget(output);
    this.quad.render(renderer);
    renderer.setRenderTarget(keepTarget);
  }

  dispose(): void {
    for (const target of this.targets) target.dispose();
    this.targets = [];
    this.faceSize = 0;
    this.material.dispose();
    this.quad.dispose();
  }
}

/** The first pass of the dome's composer: the fisheye of the scene (and of a second one, dissolved in). */
class DomePass extends Pass {
  picture: DomePicture | null = null;
  aim: DomeAim = { kind: 'camera' };
  options: DomeOptions = { ...DOME_DEFAULTS };
  private readonly fisheye = new Fisheye();
  private second: THREE.WebGLRenderTarget | null = null;
  private readonly mix = new THREE.ShaderMaterial({
    uniforms: { tFrom: { value: null }, tTo: { value: null }, uAmount: { value: 0 } },
    vertexShader: passVertex,
    fragmentShader: /* glsl */ `
      uniform sampler2D tFrom;
      uniform sampler2D tTo;
      uniform float uAmount;
      varying vec2 vUv;
      void main() {
        gl_FragColor = vec4(mix(texture2D(tFrom, vUv).rgb, texture2D(tTo, vUv).rgb, clamp(uAmount, 0.0, 1.0)), 1.0);
      }`,
  });
  private readonly mixQuad = new FullScreenQuad(this.mix);

  constructor() {
    super();
    this.needsSwap = true;
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget): void {
    const picture = this.picture;
    if (!picture) return;
    this.fisheye.draw(renderer, picture.scene, picture.camera, this.aim, this.options, readBuffer);
    if (picture.other && picture.amount > 0) {
      if (!this.second || this.second.width !== readBuffer.width || this.second.height !== readBuffer.height) {
        this.second?.dispose();
        this.second = new THREE.WebGLRenderTarget(readBuffer.width, readBuffer.height, { type: THREE.HalfFloatType });
      }
      // The scene coming in is seen from its own camera, but pointed as the dome is pointed now.
      this.fisheye.draw(renderer, picture.other.scene, picture.other.camera, this.aim, this.options, this.second);
      this.mix.uniforms.tFrom.value = readBuffer.texture;
      this.mix.uniforms.tTo.value = this.second.texture;
      this.mix.uniforms.uAmount.value = picture.amount;
    } else {
      this.mix.uniforms.tFrom.value = readBuffer.texture;
      this.mix.uniforms.tTo.value = readBuffer.texture;
      this.mix.uniforms.uAmount.value = 0;
    }
    renderer.setRenderTarget(writeBuffer);
    this.mixQuad.render(renderer);
  }

  dispose(): void {
    this.fisheye.dispose();
    this.second?.dispose();
    this.mix.dispose();
    this.mixQuad.dispose();
  }
}

/**
 * A dome output on a canvas of its own (normally in a second window, on the projector's
 * display). It has its own WebGL renderer: three.js keeps each renderer's copies of shared
 * geometries, textures and materials apart, so the app's scenes can be drawn into both.
 */
export class DomeRenderer {
  readonly renderer: THREE.WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly pass = new DomePass();
  private readonly bloom: UnrealBloomPass;
  private width = 0;
  private height = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x02040a);
    this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }));
    this.composer.addPass(this.pass);
    // The same safety net as the app's own view (scene.ts): one NaN pixel must not black out the dome through the bloom.
    this.composer.addPass(new ShaderPass({
      uniforms: { tDiffuse: { value: null } },
      vertexShader: passVertex,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        varying vec2 vUv;
        void main() {
          vec4 c = texture2D(tDiffuse, vUv);
          bool sane = c.r > -1.0 && c.g > -1.0 && c.b > -1.0 && c.r < 1.0e4 && c.g < 1.0e4 && c.b < 1.0e4;
          gl_FragColor = sane ? vec4(max(c.rgb, 0.0), 1.0) : vec4(0.0, 0.0, 0.0, 1.0);
        }`,
    }));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.62, 0.55, 0.9);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }

  /** Match the canvas: css pixels times the window's pixel ratio, capped at `maxPx` on the longer side. */
  setSize(cssWidth: number, cssHeight: number, pixelRatio: number, maxPx = 4096): void {
    const ratio = Math.min(pixelRatio, maxPx / Math.max(cssWidth, cssHeight, 1));
    const width = Math.max(1, Math.round(cssWidth * ratio));
    const height = Math.max(1, Math.round(cssHeight * ratio));
    if (width === this.width && height === this.height) return;
    this.width = width;
    this.height = height;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height, false);
    this.composer.setPixelRatio(1);
    this.composer.setSize(width, height);
  }

  /** The output's size in pixels. */
  get size(): { width: number; height: number } {
    return { width: this.width, height: this.height };
  }

  render(picture: DomePicture, aim: DomeAim, options: DomeOptions): void {
    if (this.width === 0) return;
    this.pass.picture = picture;
    this.pass.aim = aim;
    this.pass.options = options;
    this.bloom.strength = picture.bloom;
    this.bloom.enabled = picture.bloom > 0.01;
    this.composer.render();
    this.pass.picture = null; // hold no scene between frames
  }

  dispose(): void {
    this.pass.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}

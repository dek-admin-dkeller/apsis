/**
 * Renderer, camera, controls and bloom post-processing, plus the quality presets that
 * keep the frame rate smooth on a laptop.
 *
 * Scene units: 1 unit = 1,000 km, +Y = north pole. Everything expressed in the
 * Earth-centred inertial frame (satellites, orbit lines, the hash grid) lives inside
 * `eciGroup`, which converts ECI kilometres (z = north) into scene units.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { DomePicture } from './dome.ts';

export const KM = 0.001; // kilometres → scene units
export const EARTH_RADIUS_KM = 6371;
export const EARTH_RADIUS = EARTH_RADIUS_KM * KM;

/**
 * The expensive part of a frame is the number of pixels shaded: a Retina screen at full
 * resolution with 4× anti-aliasing is ~4× the work of "balanced" for little visible gain.
 */
export type Quality = 'high' | 'balanced' | 'fast';
const QUALITY: Record<Quality, { maxPixelRatio: number; samples: number }> = {
  high: { maxPixelRatio: 2, samples: 4 },
  balanced: { maxPixelRatio: 1.5, samples: 2 },
  fast: { maxPixelRatio: 1, samples: 0 },
};

/**
 * Orbit lines and other guides are put on this three.js layer (every camera of the app sees it),
 * so that the planetarium dome's picture can leave them out (render/dome.ts, `clean`).
 */
export const GUIDE_LAYER = 2;

/** Another scene and the camera to draw it with; `target` is what that camera looks at (for its near plane). */
export interface OtherView {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  target: THREE.Vector3;
}

/**
 * A dissolve from the scene being drawn to another one. While it is switched on, the other
 * scene is drawn into a buffer of its own and the two pictures are mixed, before bloom, so the
 * glow belongs to the mixed picture. Used for the move between the tracker, a planet and the
 * solar-system map: both scenes show the same world at the same size and under the same stars
 * for those few frames, so what the eye sees is satellites fading away, not one picture
 * replacing another. It costs a second scene render only while a dissolve is running.
 */
class Dissolve extends Pass {
  other: OtherView | null = null;
  amount = 0;
  private buffer: THREE.WebGLRenderTarget | null = null;
  private readonly material = new THREE.ShaderMaterial({
    uniforms: { tFrom: { value: null }, tTo: { value: null }, uAmount: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tFrom;
      uniform sampler2D tTo;
      uniform float uAmount;
      varying vec2 vUv;
      void main() {
        gl_FragColor = vec4(mix(texture2D(tFrom, vUv).rgb, texture2D(tTo, vUv).rgb, clamp(uAmount, 0.0, 1.0)), 1.0);
      }`,
  });
  private readonly quad = new FullScreenQuad(this.material);

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget): void {
    const other = this.other;
    if (!other) return;
    // The second picture is the same size but is drawn without anti-aliasing: for the half
    // second it is on screen it is half-transparent and moving, where the difference cannot be
    // seen, and resolving a second multisampled buffer is what made weaker graphics chips drop
    // frames exactly during the change of scene.
    if (!this.buffer || this.buffer.width !== readBuffer.width || this.buffer.height !== readBuffer.height) {
      this.buffer?.dispose();
      this.buffer = new THREE.WebGLRenderTarget(readBuffer.width, readBuffer.height, { type: THREE.HalfFloatType, samples: 0 });
    }
    renderer.setRenderTarget(this.buffer);
    renderer.render(other.scene, other.camera);
    this.material.uniforms.tFrom.value = readBuffer.texture;
    this.material.uniforms.tTo.value = this.buffer.texture;
    this.material.uniforms.uAmount.value = this.amount;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
}

/**
 * Something drawn over the scene's picture with a camera of its own, before bloom: the
 * ride-along's cabin (render/cabins/cabinPass.ts). It is handed the camera that has just drawn
 * the picture (the app's, or one of the dome's face cameras) and draws into the current target.
 */
export type Overlay = (renderer: THREE.WebGLRenderer, view: THREE.Camera) => void;

/** Draws the overlay, if there is one, into the picture the render pass has just made. */
class OverlayPass extends Pass {
  draw: Overlay | null = null;
  view: THREE.Camera | null = null;
  constructor() {
    super();
    this.needsSwap = false;
  }
  render(renderer: THREE.WebGLRenderer, _writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget): void {
    if (!this.draw || !this.view) return;
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
    this.draw(renderer, this.view);
  }
}

/** Bloom's threshold as the scene normally has it, and while the ride-along's exposure is up (only the Sun and its glint glow then). */
export const BLOOM_THRESHOLD = 0.9;
export const BLOOM_THRESHOLD_EXPOSED = 2.2;

export interface SceneKit {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  eciGroup: THREE.Group;
  /** Current device-pixel ratio in use (changes with the quality preset). */
  pixelRatio: number;
  quality: Quality;
  setQuality(quality: Quality): void;
  setBloom(strength: number): void;
  /**
   * Draw another scene through the same renderer, bloom and output (the views beyond Earth
   * orbit have a scene and camera of their own). `target` is what that camera looks at, for
   * the near-plane rule in render(). Call with no arguments to go back to the tracker's scene.
   */
  show(scene?: THREE.Scene, camera?: THREE.PerspectiveCamera, target?: THREE.Vector3): void;
  /**
   * Dissolve towards another scene: `amount` 0 is all of the scene being shown, 1 all of the
   * other. Call it every frame while the dissolve runs, then show() the other scene and call
   * this with null.
   */
  blend(other: OtherView | null, amount?: number): void;
  /** Draw this over the picture (before bloom), or nothing (null). See `Overlay`. */
  setOverlay(draw: Overlay | null): void;
  /**
   * A camera's exposure, as footage from orbit is exposed for the bright Earth: the picture is
   * scaled by `exposure` and its highlights rolled off (three.js's neutral tone mapping), and
   * bloom keeps to the very brightest things. null (the default) is the app's usual picture,
   * exactly as it always was. Used by the ride-along.
   */
  setExposure(exposure: number | null): void;
  render(): void;
  /** What the last render() drew (scene, camera, a scene dissolving in, bloom): a second output draws the same. */
  picture(): DomePicture;
  /** Called after every render(), for a second output (the planetarium dome, features/dome.ts). */
  afterRender: (() => void) | null;
  /**
   * The second output covers this view completely (the dome drawn over this window): render()
   * then draws nothing to the screen, only runs afterRender, and the graphics card is the dome's.
   */
  covered: boolean;
}

export function createScene(canvas: HTMLCanvasElement): SceneKit {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setClearColor(0x02040a);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.5, 6000);
  camera.position.set(0, 120, 380);

  // ECI (x, y, z-north) km → scene (x, z, −y) units: rotate −90° about X, scale by KM.
  const eciGroup = new THREE.Group();
  eciGroup.rotation.x = -Math.PI / 2;
  eciGroup.scale.setScalar(KM);
  eciGroup.updateMatrixWorld(true);
  scene.add(eciGroup);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.09;
  controls.rotateSpeed = 0.55;
  controls.zoomSpeed = 0.9;
  controls.zoomToCursor = false;
  camera.layers.enable(GUIDE_LAYER);
  controls.minDistance = EARTH_RADIUS * 1.12;
  controls.maxDistance = 420;

  // Post-processing: render (MSAA, HDR) → bloom → tone/colour output.
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);
  let shown: { camera: THREE.PerspectiveCamera; target: THREE.Vector3 } = { camera, target: controls.target };
  const overlay = new OverlayPass();
  overlay.enabled = false;
  composer.addPass(overlay);
  let exposure: number | null = null;
  const dissolve = new Dissolve();
  dissolve.enabled = false;
  composer.addPass(dissolve);
  // Keep a camera's near plane proportional to how far it is from what it looks at, so depth
  // precision stays good both for a whole world and when the camera sits 50 km from a satellite.
  // (A camera marked `userData.depth` sets its own near and far planes each frame: the solar
  // system's, whose range of distances needs a tighter rule. See SpaceView.tuneDepth.)
  const tuneNear = (eye: THREE.PerspectiveCamera, target: THREE.Vector3): void => {
    if (eye.userData.depth) return;
    const near = THREE.MathUtils.clamp(eye.position.distanceTo(target) * 0.02, 0.000004, 0.5);
    if (Math.abs(near - eye.near) > near * 0.05) {
      eye.near = near;
      eye.updateProjectionMatrix();
    }
  };
  // Safety net. The bloom pass blurs the picture at many sizes, so ONE invalid pixel (a NaN
  // from some shader on some graphics driver) would spread until the whole screen is black.
  // This pass replaces any non-finite or absurd pixel with black before bloom ever sees it:
  // the worst case becomes a single dark dot instead of a blank screen.
  composer.addPass(new ShaderPass({
    uniforms: { tDiffuse: { value: null } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      varying vec2 vUv;
      void main() {
        vec4 c = texture2D(tDiffuse, vUv);
        // every comparison with NaN is false, so a NaN fails this test; so does infinity
        bool sane = c.r > -1.0 && c.g > -1.0 && c.b > -1.0 && c.r < 1.0e4 && c.g < 1.0e4 && c.b < 1.0e4;
        gl_FragColor = sane ? vec4(max(c.rgb, 0.0), 1.0) : vec4(0.0, 0.0, 0.0, 1.0);
      }`,
  }));
  const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.62, 0.55, BLOOM_THRESHOLD);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const kit: SceneKit = {
    renderer, scene, camera, controls, eciGroup,
    pixelRatio: 1,
    quality: 'balanced',

    setQuality(quality) {
      const config = QUALITY[quality];
      kit.quality = quality;
      kit.pixelRatio = Math.min(window.devicePixelRatio, config.maxPixelRatio);
      renderer.setPixelRatio(kit.pixelRatio);
      renderer.setSize(window.innerWidth, window.innerHeight);
      // Rebuild the off-screen buffers at the new resolution / anti-aliasing level.
      composer.reset(new THREE.WebGLRenderTarget(window.innerWidth * kit.pixelRatio, window.innerHeight * kit.pixelRatio, {
        type: THREE.HalfFloatType,
        samples: config.samples,
      }));
      composer.setPixelRatio(kit.pixelRatio);
      composer.setSize(window.innerWidth, window.innerHeight);
    },

    setBloom(strength) {
      bloom.strength = strength;
      bloom.enabled = strength > 0.01;
    },

    show(otherScene, otherCamera, target) {
      renderPass.scene = otherScene ?? scene;
      renderPass.camera = otherCamera ?? camera;
      shown = { camera: otherCamera ?? camera, target: target ?? controls.target };
    },

    blend(other, amount = 0) {
      dissolve.other = other;
      dissolve.amount = amount;
      dissolve.enabled = other !== null && amount > 0;
    },

    setOverlay(draw) {
      overlay.draw = draw;
      overlay.enabled = draw !== null;
    },

    setExposure(value) {
      exposure = value;
      renderer.toneMapping = value === null ? THREE.NoToneMapping : THREE.NeutralToneMapping;
      renderer.toneMappingExposure = value ?? 1;
      bloom.threshold = value === null ? BLOOM_THRESHOLD : BLOOM_THRESHOLD_EXPOSED;
    },

    render() {
      overlay.view = shown.camera;
      tuneNear(shown.camera, shown.target);
      if (dissolve.enabled && dissolve.other) tuneNear(dissolve.other.camera, dissolve.other.target);
      if (!kit.covered || !kit.afterRender) composer.render();
      kit.afterRender?.();
    },

    picture() {
      const other = dissolve.enabled && dissolve.other ? dissolve.other : null;
      return {
        scene: renderPass.scene,
        camera: shown.camera,
        target: shown.target,
        other: other ? { scene: other.scene, camera: other.camera, target: other.target } : null,
        amount: other ? dissolve.amount : 0,
        bloom: bloom.enabled ? bloom.strength : 0,
        overlay: overlay.enabled ? overlay.draw : null,
        exposure,
      };
    },

    afterRender: null,
    covered: false,
  };
  kit.setQuality('balanced');

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
  });

  return kit;
}

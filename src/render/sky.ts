/**
 * Deep space as it really is: every star the eye can see (and a little fainter), in its
 * measured place and colour; the 88 constellations as the IAU draws them, with their
 * boundaries; ESA Gaia's map of the Milky Way; the five naked-eye planets, the Sun and the
 * Moon where the solar system's ephemeris puts them. Nothing here is invented, and nothing
 * here affects the simulation.
 *
 * Where it comes from (scripts/build-sky.py made the files and says how; docs/DATA.md and the
 * About sheet carry the credits):
 *   data/stars.bin, data/starnames.json   the HYG database v4.4 (Hipparcos, Yale, Gliese), CC BY-SA 4.0
 *   data/constellations.json              Stellarium's "Modern (IAU)" sky culture, CC BY-SA 4.0
 *   textures/milkyway*.webp               ESA/Gaia/DPAC, CC BY-SA 3.0 IGO
 * The maths (reading the files, proper motion, precession, colour from B−V, where the planets
 * are) is in space/stars.ts and space/skyBodies.ts, which Node can run: scripts/check-sky.mjs
 * is the evidence. This file only draws.
 *
 * Frames. The scene is the tracker's inertial frame with ECI (x, y, z) → scene (x, z, −y), and
 * that frame is the equator OF DATE (SGP4's TEME). The catalogue is the equator of J2000. So:
 *   - every star-fixed thing of the tracker (Milky Way, stars, figures, boundaries) hangs in
 *     ONE group, `celestial`, whose rotation is the precession from J2000 to the date the
 *     clock shows (0.37° by Dec 2026). One quaternion, renewed when the date has moved;
 *   - the copies handed to the views beyond Earth orbit (`backdrop()`) share the same buffers
 *     and materials without that rotation: those views work in J2000 (space/types.ts);
 *   - proper motion is done on the GPU for every star at once (`uYears`), in both.
 * No star is ever touched on the CPU after the file is read.
 *
 * Loading. The sky must never hold up the globe (CLAUDE.md, "Loading order"): the files are
 * asked for only once the Earth's first maps are in, the star field and the figures fade in
 * when they arrive, and the Milky Way comes as a 32 kB picture first and its full size in an
 * idle moment. Until then the sky is black. If a file cannot be had, that part stays away
 * and nothing else is affected.
 *
 * Cost per frame: one draw call for the stars (15,556 points), one for the figures, one textured
 * sphere, three tiny point clouds (planets, Sun, lens ghosts) and one small sphere (Moon).
 */

import * as THREE from 'three';
import { SKY_PLANETS, planetMagnitude, skyPlace } from '../space/skyBodies.ts';
import {
  boundarySegments, brightnessFromMagnitude, figureCentre, figureSegments, parseFigures, parseStarNames, parseStars, precession, starColour,
  starDirection, yearsSinceJ2000, type BoundaryEdge, type Constellation, type Mat3, type StarCatalogue, type StarName,
} from '../space/stars.ts';
import type { Vec } from '../space/types.ts';
import { EARTH_RADIUS, type SceneKit } from './scene.ts';

const SUN_DISTANCE = 2400; // scene units; only its direction matters
const STAR_DISTANCE = 2600;
const MOON_RADIUS = 1.737; // 1,737 km
const FADE_SECONDS = 1.6; // how long a part of the sky takes to come up once its file is in

/** An equatorial vector (z = north) → scene axes (y = north), scaled. */
const toScene = (v: ArrayLike<number>, at: number, scale: number, out: THREE.Vector3): THREE.Vector3 =>
  out.set(v[at] * scale, v[at + 2] * scale, -v[at + 1] * scale);

/** Small deterministic random generator, so each star twinkles on the same phase on every load. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A rotation of equatorial axes as a quaternion in scene axes. With S the change of axes
 * (x, y, z) → (x, z, −y), the scene's rotation is S·P·Sᵀ, written out below.
 */
function sceneRotation(p: Mat3, out: THREE.Quaternion): THREE.Quaternion {
  const m = new THREE.Matrix4().set(
    p[0], p[2], -p[1], 0,
    p[6], p[8], -p[7], 0,
    -p[3], -p[5], p[4], 0,
    0, 0, 0, 1,
  );
  return out.setFromRotationMatrix(m);
}

// ── The planets' colours ────────────────────────────────────────────────────────────────

/** How each planet looks to the eye: Mercury and Venus pale, Mars rust, Jupiter and Saturn cream and gold. */
const PLANET_COLOR: Record<(typeof SKY_PLANETS)[number], [number, number, number]> = {
  mercury: [0.88, 0.84, 0.78],
  venus: [1.0, 0.97, 0.86],
  mars: [1.0, 0.56, 0.36],
  jupiter: [1.0, 0.9, 0.76],
  saturn: [1.0, 0.88, 0.62],
};
const PLANET_NAME: Record<(typeof SKY_PLANETS)[number], string> = { mercury: 'Mercury', venus: 'Venus', mars: 'Mars', jupiter: 'Jupiter', saturn: 'Saturn' };

// ── Stars ───────────────────────────────────────────────────────────────────────────────

/**
 * One shader for the stars and the planets. `aBright` is brightnessFromMagnitude(): a straight
 * line in magnitude, 0 at the catalogue's limit (7.0), 1 at Sirius.
 *
 * How a magnitude becomes light on a screen (the law was set by eye on a monitor, a phone-sized
 * view and the dome's fisheye, against what Stellarium shows by default):
 *   - SIZE grows gently, then steeply for the few brightest (2.4 px at the limit, 4 px at
 *     magnitude 4, 6.5 px at magnitude 2, 16 px for Sirius, of which the bright core is about
 *     a third): on a screen a star cannot be thousands of times brighter than another, so the
 *     brightest are told apart by size, as on a printed chart. (A first version was two thirds
 *     of this and Orion's belt did not stand out from the field.)
 *   - INTENSITY is a straight line in magnitude for the stars that make the constellations,
 *     and falls to nothing towards the limit (the `1 − exp` term), so the thousands of faint
 *     stars are a fine dust that thins out instead of a grey fog with a hard floor;
 *   - the peak stays under 2, and only stars of about third magnitude and brighter (the 180
 *     that draw the constellations) cross the bloom pass's threshold of 0.9: those glow, the
 *     sky between them stays black.
 *   - the stars that draw the patterns (magnitude 2.5 and brighter: Orion's belt, the Plough,
 *     Cassiopeia) get a further step in size and light (`lift`), which tails off again before
 *     Sirius and the planets, already as large as they should be. Without it the belt was
 *     modest beside Sirius and the patterns needed the figures' lines to be found.
 *   - COLOUR shows only in bright stars, as to the eye (whose colour vision needs light):
 *     the full colour of its temperature at first magnitude and brighter (Betelgeuse orange,
 *     Rigel blue-white), a sixth of it by magnitude 4 and fainter. The temperature itself is
 *     untouched; this is how much of it shows, as Stellarium's saturation does. Before, the
 *     faint field was a scatter of strong orange and blue specks.
 * `aMotion` is the star's proper motion; `uYears` the years since J2000.0.
 */
const STAR_VERTEX = /* glsl */ `
  attribute float aBright;
  attribute vec3 aColor;
  attribute float aSeed;
  attribute vec3 aMotion;
  uniform float uPixelRatio;
  uniform float uTime;
  uniform float uTwinkle;
  uniform float uYears;
  uniform float uFade;
  varying float vBright;
  varying float vGlow;
  varying vec3 vColor;
  void main() {
    // gentle twinkle, each star on its own phase (planets shine steadily: uTwinkle = 0)
    vBright = aBright * (1.0 + uTwinkle * sin(uTime * (0.7 + aSeed * 1.9) + aSeed * 400.0));
    // 0 below magnitude 3.2, 1 from magnitude 1.5 to 0, back to a quarter at Sirius and beyond
    float lift = smoothstep(0.45, 0.65, aBright) * (1.0 - 0.75 * smoothstep(0.85, 1.05, aBright));
    vGlow = (0.25 + 1.6 * vBright + 0.35 * lift) * (1.0 - exp(-vBright * 9.0)) * uFade;
    // how much of the star's colour shows: a sixth at magnitude 4 (0.35) and fainter, all of it by magnitude 0.6 (0.75)
    vColor = mix(vec3(1.0), aColor, 0.16 + 0.84 * smoothstep(0.33, 0.75, aBright));
    // Proper motion: a straight line on the sky, brought back to the star sphere. position is
    // a point of that sphere and the motion is a hair beside it, so normalize() never sees 0.
    vec3 onSphere = normalize(position + aMotion * uYears) * length(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(onSphere, 1.0);
    gl_PointSize = (2.4 + 3.5 * aBright + 10.0 * aBright * aBright * aBright + 3.0 * lift) * uPixelRatio;
  }`;

const STAR_FRAGMENT = /* glsl */ `
  varying float vBright;
  varying float vGlow;
  varying vec3 vColor;
  void main() {
    vec2 p = (gl_PointCoord - 0.5) * 2.0;
    float r2 = dot(p, p);
    float core = exp(-r2 * 4.0);
    // a soft skirt round the stars of the first magnitudes, so they read as bright and not merely as large
    float skirt = exp(-r2 * 1.3) * 0.22 * smoothstep(0.42, 0.8, vBright);
    // faint diffraction cross, only on the very brightest
    float spikes = (exp(-abs(p.x) * 18.0) + exp(-abs(p.y) * 18.0)) * exp(-r2 * 2.5) * smoothstep(0.62, 1.0, vBright) * 0.3;
    float fade = 1.0 - smoothstep(0.7, 1.0, sqrt(r2));
    vec3 col = mix(vColor, vec3(1.0), core * 0.45) * ((core + skirt) * vGlow + spikes) * fade;
    gl_FragColor = vec4(clamp(col, 0.0, 4.0), 1.0);
  }`;

function starMaterial(twinkle: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uPixelRatio: { value: 1 }, uTime: { value: 0 }, uTwinkle: { value: twinkle }, uYears: { value: 0 }, uFade: { value: 1 } },
    vertexShader: STAR_VERTEX,
    fragmentShader: STAR_FRAGMENT,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
  });
}

/** Give a point-cloud geometry its points. */
function setPoints(geometry: THREE.BufferGeometry, positions: Float32Array, motion: Float32Array, bright: Float32Array, colors: Float32Array): void {
  const count = bright.length;
  const seeds = new Float32Array(count);
  const random = mulberry32(99);
  for (let i = 0; i < count; i++) seeds[i] = random();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aMotion', new THREE.BufferAttribute(motion, 3));
  geometry.setAttribute('aBright', new THREE.BufferAttribute(bright, 1));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
}

/** The catalogue as the star shader's buffers: place and motion in scene axes, brightness, colour from B−V. */
function fillStars(geometry: THREE.BufferGeometry, cat: StarCatalogue): void {
  const n = cat.count;
  const positions = new Float32Array(n * 3), motion = new Float32Array(n * 3), bright = new Float32Array(n), colors = new Float32Array(n * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    toScene(cat.position, i * 3, STAR_DISTANCE, v).toArray(positions, i * 3);
    toScene(cat.motion, i * 3, STAR_DISTANCE, v).toArray(motion, i * 3);
    bright[i] = brightnessFromMagnitude(cat.mag[i]);
    colors.set(starColour(cat.bv[i]), i * 3);
  }
  setPoints(geometry, positions, motion, bright, colors);
}

// ── Constellation figures and boundaries ────────────────────────────────────────────────

/**
 * Lines that move with their stars: the same proper-motion sum as the star shader, so a
 * figure's line still ends on its star a thousand years from now. Dim on purpose: the lines
 * are a guide laid over the sky, and the bloom pass must leave them alone.
 */
function figureMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uYears: { value: 0 }, uColor: { value: new THREE.Color(0.5, 0.66, 1.0) }, uOpacity: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec3 aMotion;
      uniform float uYears;
      void main() {
        vec3 onSphere = normalize(position + aMotion * uYears) * length(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(onSphere, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      void main() { gl_FragColor = vec4(uColor, clamp(uOpacity, 0.0, 1.0)); }`,
    transparent: true,
    depthWrite: false,
    depthTest: true, // the Earth must hide the figures behind it
  });
}
const FIGURE_OPACITY = 0.3;
const BOUNDARY_OPACITY = 0.34;
/**
 * In the views beyond the Earth (`backdrop()`) the figures and boundaries are drawn at this
 * share of their strength in the Earth's sky: out there the sky is a backdrop to orbits and
 * worlds, and 88 figures at full strength criss-crossed the map of the solar system.
 */
const FAR_GUIDES = 0.5;

/** Every figure's lines as one set of segments on the star sphere, each stopping a little short of its stars. */
function fillFigures(geometry: THREE.BufferGeometry, constellations: Constellation[], cat: StarCatalogue): void {
  const positions: number[] = [], motion: number[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), va = new THREE.Vector3(), vb = new THREE.Vector3(), p = new THREE.Vector3();
  for (const con of constellations) {
    for (const [i, j] of figureSegments(con, cat)) {
      toScene(cat.position, i * 3, 1, a);
      toScene(cat.position, j * 3, 1, b);
      toScene(cat.motion, i * 3, STAR_DISTANCE, va);
      toScene(cat.motion, j * 3, STAR_DISTANCE, vb);
      // Stop each line short of its stars, so a star stays a clean point; further for a bright one.
      const angle = a.angleTo(b);
      if (angle < 1e-6) continue;
      const gapA = Math.min(0.006 + 0.012 * brightnessFromMagnitude(cat.mag[i]), angle * 0.22) / angle;
      const gapB = Math.min(0.006 + 0.012 * brightnessFromMagnitude(cat.mag[j]), angle * 0.22) / angle;
      for (const t of [gapA, 1 - gapB]) {
        p.lerpVectors(a, b, t).normalize().multiplyScalar(STAR_DISTANCE);
        positions.push(p.x, p.y, p.z);
        p.lerpVectors(va, vb, t);
        motion.push(p.x, p.y, p.z);
      }
    }
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('aMotion', new THREE.BufferAttribute(new Float32Array(motion), 3));
}

/** The IAU boundaries on the star sphere (J2000; they are fixed to the grid of 1875, not to any star). */
function fillBoundaries(geometry: THREE.BufferGeometry, edges: BoundaryEdge[]): void {
  const segments = boundarySegments(edges);
  const positions = new Float32Array(segments.length);
  const v = new THREE.Vector3();
  for (let k = 0; k < segments.length; k += 3) toScene(segments, k, STAR_DISTANCE, v).toArray(positions, k);
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
}

/** A geometry with nothing in it yet: drawn as nothing until its file arrives. */
function emptyGeometry(...extra: string[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(0), 3));
  for (const name of extra) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(0), 3));
  return geometry;
}

// ── The Milky Way ───────────────────────────────────────────────────────────────────────

/**
 * How the Milky Way's picture is drawn: its light (the texture, in linear light) raised to
 * MILKY_WAY_CURVE and multiplied by MILKY_WAY_GAIN. ESA's map is the summed light of 1.8
 * billion stars and shows far more than an eye does, and the file keeps its faint outer band
 * lifted so that eight bits can hold it. Drawn as stored, the winter Milky Way through
 * Monoceros and Auriga was a pale fog over Orion (the first screenshots); with this curve it
 * is a faint band there, as on a dark night, while the star clouds of Sagittarius and Scutum,
 * the Great Rift and Carina stay plain, and the stars drawn over it are never fogged.
 * Measured on the texture: Sagittarius comes out near half of full white, Cygnus a third,
 * Cassiopeia a fifth, Monoceros a seventh.
 */
const MILKY_WAY_GAIN = 0.34;
const MILKY_WAY_CURVE = 1.35;
/**
 * How much of the map's colour is kept (the rest goes to grey of the same brightness). Gaia's
 * colour comes from its blue and red photometers and is stronger than a camera's: at 1 the
 * bulge in Sagittarius was orange-brown, where photographs show a warm grey.
 */
const MILKY_WAY_COLOUR = 0.6;

/**
 * Fetch a picture and decode it off the main thread where the browser can (as the maps of
 * other worlds are, render/space/spaceView.ts); null if it cannot be had.
 */
async function loadPicture(url: string): Promise<THREE.Texture | null> {
  try {
    let texture: THREE.Texture;
    if (typeof createImageBitmap === 'function') {
      const response = await fetch(url);
      if (!response.ok) return null;
      // A decoded bitmap ignores a texture's flipY, so the flip is asked for here: north must be at v = 1, as the sphere expects.
      texture = new THREE.Texture((await createImageBitmap(await response.blob(), { imageOrientation: 'flipY' })) as unknown as HTMLImageElement);
    } else {
      texture = await new THREE.TextureLoader().loadAsync(url);
    }
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping; // the seam is at right ascension 12 h
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
    return texture;
  } catch {
    return null;
  }
}

// ── Putting it together ─────────────────────────────────────────────────────────────────

/** A named thing among the stars: a constellation's middle, or a star. */
export interface SkyMark {
  name: string;
  /** Unit direction in SCENE coordinates, in the tracker's frame (the equator of date). */
  direction: THREE.Vector3;
}

export interface Sky {
  update(date: Date, sunDirection: THREE.Vector3, realSeconds: number): void;
  /** Milky Way + stars. */
  setStars(on: boolean): void;
  /** The five naked-eye planets. */
  setPlanets(on: boolean): void;
  /** Unit directions in SCENE coordinates, refreshed in update(): Moon, then Mercury … Saturn. */
  readonly bodies: { name: string; direction: THREE.Vector3 }[];
  /** The Moon as it is drawn in the tracker's scene: where (scene units, refreshed in update()) and how big (it is drawn four times its size). */
  readonly moon: { at: THREE.Vector3; radius: number };
  /** Constellation stick figures (on by default; also hidden whenever the stars are). */
  setConstellations(on: boolean): void;
  /** The IAU's constellation boundaries (off by default; also hidden whenever the stars are). */
  setBoundaries(on: boolean): void;
  /**
   * Name + unit direction (scene coordinates) of each of the 88 figures' centres, for labels.
   * EMPTY until the star and figure files have arrived (a second or two after the globe);
   * the directions then follow precession. Read it afresh each time rather than keeping a copy.
   */
  readonly constellations: (SkyMark & { abbr: string })[];
  /**
   * The stars that have a proper name and are at least as bright as `maxMag`, where they are
   * now (for the sky view's taps). `what` says which star of which constellation it is.
   */
  namedStars(maxMag: number): (SkyMark & { what: string })[];
  /**
   * The same Milky Way, stars, figures and boundaries for ANOTHER scene (the views beyond
   * Earth orbit): new objects that share these buffers, textures and materials, so they cost
   * nothing extra, WITHOUT the tracker's precession (those views are in the J2000 frame).
   * Children 0, 1, 2 are the Milky Way, the stars and the figures (the views switch those
   * themselves); 3 is the boundaries, which this module switches. Keep the group at the
   * camera's position: the stars are drawn at a fixed radius.
   */
  backdrop(): THREE.Group;
  /**
   * Make the sky drawable by a second WebGL renderer (the dome's, render/dome.ts). Nothing to
   * do any more: the Milky Way was once baked into a render target, which only the renderer
   * that drew it can read; it is now an ordinary picture that any renderer uploads for itself.
   * Kept so that the dome's "before the first frame" call has somewhere to go if that changes.
   */
  shareable(): void;
}

/**
 * @param after  the sky's files are asked for once this settles (the globe's first maps), so
 *               they never share the connection with what the first picture needs.
 */
export function createSky(kit: SceneKit, after: Promise<unknown> = Promise.resolve()): Sky {
  const { scene } = kit;

  // Everything fixed among the stars, turned as one by precession (see the header).
  const celestial = new THREE.Group();
  scene.add(celestial);

  // The Milky Way, on the inside of a huge sphere. Black (a 1 × 1 picture) until the real one
  // arrives: swapping `map` for another picture does not recompile the shader.
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  blank.needsUpdate = true;
  const milkyMaterial = new THREE.MeshBasicMaterial({ map: blank, color: 0x000000, side: THREE.BackSide, depthWrite: false, depthTest: false });
  // The curve (see MILKY_WAY_CURVE) goes on the picture's own light, before the gain and the fade.
  // max() because a power of a negative number is a NaN, and one NaN is black squares after the bloom.
  milkyMaterial.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', /* glsl */ `
      vec4 sampledDiffuseColor = texture2D(map, vMapUv);
      sampledDiffuseColor.rgb = pow(max(sampledDiffuseColor.rgb, vec3(0.0)), vec3(${MILKY_WAY_CURVE.toFixed(2)}));
      sampledDiffuseColor.rgb = mix(vec3(dot(sampledDiffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))), sampledDiffuseColor.rgb, ${MILKY_WAY_COLOUR.toFixed(2)});
      diffuseColor *= sampledDiffuseColor;`);
  };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(3200, 96, 48), milkyMaterial);
  dome.renderOrder = -20;
  dome.frustumCulled = false;
  celestial.add(dome);
  let milkyFade = 0, milkyIn = false;

  const stars = new THREE.Points(emptyGeometry('aMotion', 'aColor'), starMaterial(0.07));
  stars.frustumCulled = false;
  stars.renderOrder = -10;
  (stars.material as THREE.ShaderMaterial).uniforms.uFade.value = 0;
  celestial.add(stars);

  // Constellation figures: thin lines joining the real stars; and the boundaries between them.
  const figures = new THREE.LineSegments(emptyGeometry('aMotion'), figureMaterial());
  figures.frustumCulled = false;
  figures.renderOrder = 1; // drawn after the Earth has written its depth, so the depth test works
  celestial.add(figures);
  const boundaryMaterial = new THREE.LineBasicMaterial({ color: new THREE.Color(0.62, 0.34, 0.3), transparent: true, opacity: 0, depthWrite: false, depthTest: true });
  const boundaries = new THREE.LineSegments(emptyGeometry(), boundaryMaterial);
  boundaries.frustumCulled = false;
  boundaries.renderOrder = 1;
  celestial.add(boundaries);
  const boundaryCopies: THREE.Object3D[] = []; // the backdrops' own (they follow the same switch)
  // The backdrops' figures and boundaries: the same lines, their own fainter materials (FAR_GUIDES).
  const farFigureMaterial = figureMaterial();
  const farBoundaryMaterial = boundaryMaterial.clone();
  let starsOn = true, figuresOn = true, boundariesOn = false;
  let starsIn = false; // the catalogue has arrived
  let starFade = 0;
  const show = (): void => {
    figures.visible = starsOn && figuresOn;
    boundaries.visible = starsOn && boundariesOn;
    for (const copy of boundaryCopies) copy.visible = boundaries.visible;
  };
  show();

  // What the files hold, once they are in.
  let catalogue: StarCatalogue | null = null;
  let starNames: StarName[] = [];
  let figureList: Constellation[] = [];
  const constellations: (SkyMark & { abbr: string })[] = [];
  const centres: THREE.Vector3[] = []; // each figure's middle in scene axes, J2000
  const turn = new THREE.Quaternion(); // precession, J2000 → date, in scene axes
  let turnYears = NaN;

  const json = async (url: string): Promise<unknown> => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    return response.json();
  };
  const idle = (run: () => void): void => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 6000 });
    else setTimeout(run, 800);
  };

  async function loadStars(): Promise<void> {
    const response = await fetch('data/stars.bin');
    if (!response.ok) throw new Error(`stars.bin: ${response.status}`);
    const cat = parseStars(await response.arrayBuffer());
    fillStars(stars.geometry, cat);
    catalogue = cat;
    starsIn = true;
    // The figures and the names hang on the catalogue; each may fail without taking the stars with it.
    try {
      const sky = parseFigures(await json('data/constellations.json'));
      fillFigures(figures.geometry, sky.constellations, cat);
      fillBoundaries(boundaries.geometry, sky.edges);
      figureList = sky.constellations;
      for (const con of sky.constellations) {
        const centre = figureCentre(con, cat);
        if (!centre) continue;
        centres.push(toScene(centre, 0, 1, new THREE.Vector3()));
        constellations.push({ name: con.name, abbr: con.abbr, direction: new THREE.Vector3(0, 1, 0) });
      }
      turnYears = NaN; // place the names at the next update
    } catch (error) {
      console.warn('The constellation figures could not be loaded.', error);
    }
    try {
      starNames = parseStarNames(await json('data/starnames.json'));
    } catch (error) {
      console.warn('The star names could not be loaded.', error);
    }
  }

  async function loadMilkyWay(): Promise<void> {
    const first = await loadPicture('textures/milkyway_s.webp');
    if (first) {
      milkyMaterial.map = first;
      milkyIn = true;
    }
    // The full picture in an idle moment: 2048 wide on a phone (a 4096 map is 45 MB on its
    // graphics card with mipmaps, for detail its screen cannot show), 4096 on a computer.
    const phone = window.matchMedia('(max-width: 760px), (pointer: coarse)').matches;
    idle(() => {
      void loadPicture(phone ? 'textures/milkyway_m.webp' : 'textures/milkyway.webp').then((full) => {
        if (!full) return;
        // Handed to the graphics card in an idle moment, before anything draws with it.
        idle(() => {
          kit.renderer.initTexture(full);
          const old = milkyMaterial.map;
          milkyMaterial.map = full;
          milkyIn = true;
          if (old && old !== blank) old.dispose();
        });
      });
    });
  }

  const begin = (): void => {
    loadStars().catch((error) => console.warn('The star catalogue could not be loaded.', error));
    loadMilkyWay().catch(() => undefined);
  };
  void after.then(begin, begin);

  // The planets: five steady points, repositioned as the simulated date changes.
  const planetCount = SKY_PLANETS.length;
  const planetPositions = new Float32Array(planetCount * 3);
  const planetBright = new Float32Array(planetCount);
  const planetColors = new Float32Array(planetCount * 3);
  SKY_PLANETS.forEach((id, i) => planetColors.set(PLANET_COLOR[id], i * 3));
  const planetGeometry = new THREE.BufferGeometry();
  setPoints(planetGeometry, planetPositions, new Float32Array(planetCount * 3), planetBright, planetColors);
  const planets = new THREE.Points(planetGeometry, starMaterial(0));
  planets.frustumCulled = false;
  planets.renderOrder = -9;
  scene.add(planets);
  const bodies = [{ name: 'Moon', direction: new THREE.Vector3(1, 0, 0) }, ...SKY_PLANETS.map((id) => ({ name: PLANET_NAME[id], direction: new THREE.Vector3(1, 0, 0) }))];
  let planetsTime = NaN;

  /**
   * The planets from the solar system's ephemeris (space/skyBodies.ts: geocentric, where their
   * light left them, precessed to the date), in place of the approximate elements this file
   * used to carry.
   */
  function updatePlanets(tMs: number): void {
    SKY_PLANETS.forEach((id, i) => {
      const place = skyPlace(id, tMs);
      const direction = toScene(place.ofDate, 0, 1 / place.distanceKm, bodies[i + 1].direction);
      planetPositions.set([direction.x * STAR_DISTANCE, direction.y * STAR_DISTANCE, direction.z * STAR_DISTANCE], i * 3);
      planetBright[i] = brightnessFromMagnitude(planetMagnitude(id, place, tMs));
    });
    planets.geometry.attributes.position.needsUpdate = true;
    planets.geometry.attributes.aBright.needsUpdate = true;
  }

  // The Sun: a white-hot disc, a corona with fine streamers, and a faint lens halo.
  const sunGeometry = new THREE.BufferGeometry();
  sunGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
  const sunMaterial = new THREE.ShaderMaterial({
    uniforms: { uPixelRatio: { value: 1 }, uClear: { value: 1 } },
    vertexShader: /* glsl */ `
      uniform float uPixelRatio;
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = 240.0 * uPixelRatio;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uClear;   // 1 = Sun in the open, 0 = hidden behind the Earth
      void main() {
        vec2 p = (gl_PointCoord - 0.5) * 2.0;
        float r = length(p);
        float angle = atan(p.y, abs(p.x) < 1e-5 ? 1e-5 : p.x);
        float disc = 1.0 - smoothstep(0.034, 0.052, r);
        float corona = exp(-r * 9.0) * 1.0 + exp(-r * 3.0) * 0.17;
        float streamers = pow(abs(cos(angle * 3.0)), 30.0) * exp(-r * 3.4) * 0.3
                        + pow(0.5 + 0.5 * sin(angle * 17.0 + 1.3), 4.0) * exp(-r * 6.5) * 0.12;
        float streak = exp(-abs(p.y) * 38.0) * exp(-abs(p.x) * 2.6) * 0.2;   // lens streak
        float ringX = (r - 0.52) * 16.0;
        float ring = exp(-ringX * ringX);                                    // lens halo
        vec3 ringTint = mix(vec3(0.45, 0.65, 1.0), vec3(1.0, 0.55, 0.35), smoothstep(0.46, 0.58, r));
        float fade = 1.0 - smoothstep(0.78, 1.0, r);
        vec3 warm = mix(vec3(1.0, 0.97, 0.90), vec3(1.0, 0.82, 0.60), smoothstep(0.0, 0.5, r));
        vec3 col = vec3(1.0, 0.96, 0.88) * disc * 3.0
                 + (warm * (corona + streamers + streak) + ringTint * ring * 0.03) * (0.35 + 0.65 * uClear);
        gl_FragColor = vec4(clamp(col * fade, 0.0, 4.0), 1.0);
      }`,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });
  const sun = new THREE.Points(sunGeometry, sunMaterial);
  sun.frustumCulled = false;
  sun.renderOrder = -5;
  scene.add(sun);

  // Lens ghosts: a few faint discs strung along the line from the Sun through the middle
  // of the screen. They fade out as the Sun slips behind the Earth or off-screen.
  const ghostGeometry = new THREE.BufferGeometry();
  ghostGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(4 * 3), 3));
  ghostGeometry.setAttribute('aAlong', new THREE.BufferAttribute(new Float32Array([0.55, 1.0, 1.35, 1.8]), 1));
  ghostGeometry.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array([26, 70, 40, 120]), 1));
  ghostGeometry.setAttribute('aTint', new THREE.BufferAttribute(new Float32Array([0.05, 0.07, 0.1, 0.03, 0.05, 0.045, 0.07, 0.05, 0.03, 0.02, 0.03, 0.045]), 3));
  const ghostMaterial = new THREE.ShaderMaterial({
    uniforms: { uSunPos: { value: new THREE.Vector3() }, uPixelRatio: { value: 1 }, uStrength: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute float aAlong;
      attribute float aSize;
      attribute vec3 aTint;
      uniform vec3 uSunPos;
      uniform float uPixelRatio;
      uniform float uStrength;
      varying vec3 vTint;
      void main() {
        vec4 clip = projectionMatrix * viewMatrix * vec4(uSunPos, 1.0);
        gl_PointSize = aSize * uPixelRatio;
        if (clip.w <= 0.0) {            // Sun is behind the camera: draw nothing
          vTint = vec3(0.0);
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        vec2 sunOnScreen = clip.xy / clip.w;
        float inView = 1.0 - smoothstep(0.75, 1.15, max(abs(sunOnScreen.x), abs(sunOnScreen.y)));
        vTint = aTint * uStrength * inView;
        gl_Position = vec4(sunOnScreen * (1.0 - aAlong), 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vTint;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float disc = (1.0 - smoothstep(0.55, 1.0, r)) * 0.6;
        float rim = smoothstep(0.70, 0.86, r) * (1.0 - smoothstep(0.86, 1.0, r)) * 0.5;
        gl_FragColor = vec4(clamp(vTint * (disc + rim), 0.0, 1.0), 1.0);
      }`,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
    transparent: true,
  });
  const ghosts = new THREE.Points(ghostGeometry, ghostMaterial);
  ghosts.userData.screenOnly = true; // a camera-lens effect: not drawn on a planetarium dome (render/dome.ts)
  ghosts.frustumCulled = false;
  ghosts.renderOrder = 50;
  scene.add(ghosts);

  // The Moon: a cratered grey sphere lit by the same Sun (so its phase is right), with the
  // dark part faintly lit by earthshine. It keeps the same face towards the Earth.
  const moonUniforms = { uSunDir: { value: new THREE.Vector3(1, 0, 0) }, uEarthshine: { value: 0.02 } };
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(MOON_RADIUS, 64, 32),
    new THREE.ShaderMaterial({
      uniforms: moonUniforms,
      vertexShader: /* glsl */ `
        varying vec3 vNormalW;
        varying vec3 vPosObj;
        void main() {
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vPosObj = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir;
        uniform float uEarthshine;
        varying vec3 vNormalW;
        varying vec3 vPosObj;
        float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float noise(vec3 p) {
          vec3 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
        }
        // One layer of craters: a darker bowl with a bright raised rim.
        float craters(vec3 p, float scale) {
          vec3 q = p * scale;
          vec3 c = floor(q);
          vec3 f = fract(q) - 0.5 - (vec3(hash(c + 1.0), hash(c + 2.0), hash(c + 3.0)) - 0.5) * 0.5;
          float d = length(f);
          float radius = 0.10 + 0.20 * hash(c + 5.0);
          float rimX = (d - radius) * 14.0;
          return exp(-rimX * rimX) * 0.22 - (1.0 - smoothstep(0.0, radius, d)) * 0.16;
        }
        void main() {
          vec3 p = normalize(vPosObj);
          float maria = smoothstep(0.42, 0.62, noise(p * 2.3 + 4.0));        // dark lava plains
          float rough = noise(p * 14.0) * 0.5 + noise(p * 31.0) * 0.25;
          float pits = craters(p, 5.0) + craters(p + 7.3, 11.0) * 0.7 + craters(p + 3.1, 23.0) * 0.45;
          vec3 albedo = mix(vec3(0.62, 0.61, 0.58), vec3(0.30, 0.30, 0.31), maria) * clamp(0.75 + rough * 0.4 + pits, 0.2, 1.6);
          // The dusty surface scatters light back, so the lit disc is nearly evenly bright.
          float light = pow(max(dot(normalize(vNormalW), uSunDir), 0.0), 0.7);
          vec3 col = albedo * light * 1.1 + albedo * vec3(0.55, 0.70, 1.0) * uEarthshine;
          gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
        }`,
    }),
  );
  // Drawn four times its true size: at its real half a degree the Moon is a dozen pixels and nobody notices it.
  moon.scale.setScalar(4);
  scene.add(moon);

  const cameraToSun = new THREE.Vector3();
  const preciseSun = new THREE.Vector3(1, 0, 0);
  let sunTime = NaN, moonTime = NaN, lastSeconds = NaN;

  return {
    bodies,
    moon: { at: moon.position, radius: MOON_RADIUS * moon.scale.x },
    update(date, sunDirection, realSeconds) {
      const t = date.getTime();
      const dt = Number.isFinite(lastSeconds) ? Math.min(0.25, Math.max(0, realSeconds - lastSeconds)) : 0;
      lastSeconds = realSeconds;

      // The Sun where the ephemeris puts it (space/skyBodies.ts; the same Sun the eclipse shadow
      // uses). The globe's own Sun (`sunDirection`, from satellite.js) lights the Earth and is
      // within 0.01° of this one; it is the fallback if the ephemeris ever fails.
      if (!(Math.abs(t - sunTime) < 1000)) {
        sunTime = t;
        const place = skyPlace('sun', t);
        toScene(place.ofDate, 0, 1 / place.distanceKm, preciseSun);
        if (!(preciseSun.lengthSq() > 0.5)) preciseSun.copy(sunDirection);
      }
      sun.position.copy(preciseSun).multiplyScalar(SUN_DISTANCE);
      sunMaterial.uniforms.uPixelRatio.value = kit.pixelRatio;

      // Years since J2000: proper motion on the GPU, and precession as one turn of the group.
      const years = yearsSinceJ2000(t);
      const starUniforms = (stars.material as THREE.ShaderMaterial).uniforms;
      const figureUniforms = (figures.material as THREE.ShaderMaterial).uniforms;
      starUniforms.uYears.value = years;
      figureUniforms.uYears.value = years;
      // Precession is 0.014° a year: renewed when the date has moved 0.01 of a year (half an
      // arcsecond), which at any clock speed is far from every frame.
      if (!(Math.abs(years - turnYears) < 0.01)) {
        turnYears = years;
        sceneRotation(precession(years), turn);
        celestial.quaternion.copy(turn);
        for (let i = 0; i < constellations.length; i++) constellations[i].direction.copy(centres[i]).applyQuaternion(turn);
      }

      // Each part of the sky comes up gently once its file is in.
      if (starsIn && starFade < 1) starFade = Math.min(1, starFade + dt / FADE_SECONDS);
      if (milkyIn && milkyFade < 1) milkyFade = Math.min(1, milkyFade + dt / FADE_SECONDS);
      starUniforms.uFade.value = starFade;
      figureUniforms.uOpacity.value = FIGURE_OPACITY * starFade;
      boundaryMaterial.opacity = BOUNDARY_OPACITY * starFade;
      farFigureMaterial.uniforms.uYears.value = years;
      farFigureMaterial.uniforms.uOpacity.value = FIGURE_OPACITY * FAR_GUIDES * starFade;
      farBoundaryMaterial.opacity = BOUNDARY_OPACITY * FAR_GUIDES * starFade;
      milkyMaterial.color.setScalar(MILKY_WAY_GAIN * milkyFade);

      for (const points of [stars, planets]) {
        const material = points.material as THREE.ShaderMaterial;
        material.uniforms.uPixelRatio.value = kit.pixelRatio;
        material.uniforms.uTime.value = realSeconds;
      }

      // How clearly the camera sees the Sun: 1 in the open, 0 once the Earth is in the way.
      const cam = kit.camera.position;
      const along = -cam.dot(preciseSun); // distance along the sight line to its closest point to Earth's centre
      const miss = along > 0 ? cameraToSun.copy(cam).addScaledVector(preciseSun, along).length() : cam.length();
      const clear = THREE.MathUtils.smoothstep(miss, EARTH_RADIUS * 0.99, EARTH_RADIUS * 1.04);
      sunMaterial.uniforms.uClear.value = clear;
      ghostMaterial.uniforms.uSunPos.value.copy(sun.position);
      ghostMaterial.uniforms.uPixelRatio.value = kit.pixelRatio;
      ghostMaterial.uniforms.uStrength.value = clear;

      // The Moon at its true place and distance (space/skyBodies.ts: the 70-term series
      // precessed to the date). It is the very calculation the eclipse shadow uses
      // (render/eclipseShadow.ts), so the shadow falls from the Moon that is drawn.
      if (t !== moonTime) {
        moonTime = t;
        const place = skyPlace('moon', t);
        toScene(place.ofDate, 0, 0.001, moon.position); // km → scene units
        moon.lookAt(0, 0, 0); // tidally locked: the same face always towards Earth
        bodies[0].direction.copy(moon.position).normalize();
      }
      moonUniforms.uSunDir.value.copy(preciseSun);
      // Earthshine is strongest near new Moon, when the Moon sees a fully lit Earth.
      moonUniforms.uEarthshine.value = 0.008 + 0.03 * 0.5 * (1 + bodies[0].direction.dot(preciseSun));

      // The planets crawl; recompute only when the simulated clock has moved a minute.
      if (!(Math.abs(t - planetsTime) < 60000)) {
        planetsTime = t;
        updatePlanets(t);
      }
    },
    shareable() {
      // Nothing to hand over: see the interface.
    },

    backdrop() {
      const group = new THREE.Group();
      const far = new THREE.Mesh(dome.geometry, dome.material);
      far.renderOrder = dome.renderOrder;
      far.frustumCulled = false;
      const points = new THREE.Points(stars.geometry, stars.material);
      points.renderOrder = stars.renderOrder;
      points.frustumCulled = false;
      // Children 0 and 1 are the Milky Way and the stars, 2 the figures (the views count on that order), 3 the boundaries.
      const lines = new THREE.LineSegments(figures.geometry, farFigureMaterial);
      lines.renderOrder = figures.renderOrder;
      lines.frustumCulled = false;
      const edges = new THREE.LineSegments(boundaries.geometry, farBoundaryMaterial);
      edges.renderOrder = boundaries.renderOrder;
      edges.frustumCulled = false;
      edges.visible = boundaries.visible;
      boundaryCopies.push(edges);
      group.add(far, points, lines, edges);
      return group;
    },
    setStars(on) {
      starsOn = on;
      stars.visible = on;
      dome.visible = on;
      show();
    },
    constellations,
    setConstellations(on) {
      figuresOn = on;
      show();
    },
    setBoundaries(on) {
      boundariesOn = on;
      show();
    },
    namedStars(maxMag) {
      const cat = catalogue;
      if (!cat) return [];
      const years = Number.isFinite(turnYears) ? turnYears : 0;
      const out: (SkyMark & { what: string })[] = [];
      const v: Vec = [0, 0, 0];
      for (const star of starNames) {
        if (!star.proper || !(cat.mag[star.index] <= maxMag)) continue;
        starDirection(cat, star.index, years, v);
        // "α Ori" → "α of Orion": the constellation's own name, from the figures file.
        const [letter, abbr] = star.letters.split(' ');
        const home = figureList.find((con) => con.abbr === abbr);
        const mag = cat.mag[star.index];
        const which = letter && home ? `${letter} of ${home.name}` : star.letters;
        const what = [which, `magnitude ${mag < 0 ? '−' : ''}${Math.abs(mag).toFixed(1)}`].filter(Boolean).join(' · ');
        out.push({ name: star.proper, what: `Star · ${what}`, direction: toScene(v, 0, 1, new THREE.Vector3()).applyQuaternion(turn) });
      }
      return out;
    },
    setPlanets(on) {
      planets.visible = on;
    },
  };
}

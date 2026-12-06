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
 *
 * The dome has a camera of its own (DomeCamera). On a 15-metre dome the whole field of view
 * moves, and a turn that looks gentle on a monitor is sickening: so the dome does not copy the
 * operator's camera, it FOLLOWS it — turning no faster than a set number of degrees a second,
 * easing in and out, closing distance at a limited rate — and can be held still while the
 * operator looks for the next view on their own screen.
 *
 * Names are drawn here too (LabelLayer), in the fisheye itself: the app's own name tags are
 * page elements laid over its window, which a dome never sees.
 */

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { GUIDE_LAYER } from './scene.ts';

/** What the main view shows this frame (SceneKit.picture()): the dome draws the same. */
export interface DomePicture {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** What that camera turns about and looks at (the Earth's centre, a followed satellite, a planet's dot). */
  target: THREE.Vector3;
  /** Another scene being dissolved in (the move between the Earth and the solar system), and how far. */
  other: { scene: THREE.Scene; camera: THREE.PerspectiveCamera; target: THREE.Vector3; floor?: number; solids?: DomeSolid[] } | null;
  amount: number;
  bloom: number;
  /** A first-person view: the camera does not turn about `target`, so the dome turns about the camera's own place. */
  free?: boolean;
  /** The radius of a world at the scene's origin that the dome's camera must stay outside of (scene units; 0 or absent: none). */
  floor?: number;
  /**
   * Everything solid in the scene this frame that the dome's camera must go round, never through:
   * the worlds near the camera, the Sun, the selected craft's model. In the scene's own axes as
   * drawn this frame (on the solar system: from its floating origin, never from the Sun).
   */
  solids?: DomeSolid[];
  /** The app itself is flying the operator's camera from one thing to another (a click's flight, a journey). */
  flying?: boolean;
}

/** Something the dome's camera may not enter: a sphere, its radius already holding a small margin. */
export interface DomeSolid {
  at: THREE.Vector3;
  radius: number;
}

/** A name to draw on the dome. */
export interface DomeLabel {
  text: string;
  /** Where the thing is, in the shown scene's axes; for `far`, its direction among the stars. */
  at: THREE.Vector3;
  far?: boolean;
  /** How big the thing itself is (scene units), so that the name goes under its disc. */
  radius?: number;
  /** The thing being looked at: drawn warmer, and it keeps its place when names would overlap. */
  strong?: boolean;
  /** A quieter name (a constellation). */
  faint?: boolean;
}

/** Where the dome's own camera is this frame (DomeCamera works it out). */
export interface DomePose {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  near: number;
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
  /**
   * Largest cube face, pixels: the main cost. A face's pixels match the fisheye's at the dome's
   * top, so a 4K domemaster (a circle 4,096 pixels across, 180°) needs faces of 2,704; 3,072
   * covers a field of view down to 160°. Never more than the graphics card's largest texture.
   * (It was 2,048 until 1.0.2, which left the top of a 4K dome a quarter softer than its rim.)
   */
  maxFace: number;
  /** Draw the calibration grid (altitude rings, azimuth spokes, the front marked). */
  grid: boolean;
  /** Leave orbit lines and other guides (GUIDE_LAYER) out of the dome's picture. */
  clean: boolean;
  /** Height of the names on the dome, degrees (0: no names). */
  labelDeg: number;
  /** Share of the full face resolution to draw at, 0.5–1: lowered when the frame rate needs it. */
  detail: number;
  /**
   * Seats in a ring, facing the middle (false: every seat faces the front, as under a tilted
   * dome). It decides which way up a name is drawn: for a ring, its top towards the dome's top
   * wherever it is; for seats facing one way, upright as seen from those seats, all the way over.
   */
  ring: boolean;
  /**
   * Paint the inside of a spacecraft over the picture, so the audience looks out through its
   * windows: 1 the Space Station's Cupola (the dome's top is then straight down at the Earth),
   * 2 a flight deck laid out like the Space Shuttle's (the horizon ahead in the windscreen).
   */
  cabin?: 0 | 1 | 2;
  /**
   * Magnify the scene (not a cabin painted over it) about one direction of the dome, as a long
   * lens would: `zoom` times (1 or absent: none), about the point `zoomOffDeg` from the dome's
   * top towards its front. A first-person view's scroll-wheel zoom only narrows a flat screen's
   * field of view, which a dome does not have.
   */
  zoom?: number;
  zoomOffDeg?: number;
}

export const DOME_DEFAULTS: DomeOptions = {
  fovDeg: 180,
  aimDeg: 35,
  tiltDeg: 0,
  spinDeg: 0,
  dotScale: 1.6,
  maxFace: 3072,
  grid: false,
  clean: true,
  labelDeg: 2.2,
  detail: 1,
  ring: false,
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
  uniform float uCabin;      // 1: inside the Space Station's Cupola, 2: on a flight deck (0: nothing painted)
  uniform float uZoom;       // the scene magnified this many times about one direction (1: not)
  uniform float uZoomOff;    // that direction: degrees from the dome's top towards its front
  varying vec2 vUv;

  vec2 faceUv(int i, vec3 d) {
    vec3 f = uToFace[i] * d;
    float depth = max(-f.z, 1e-4);
    return clamp(f.xy / depth * uFaceScale + 0.5, 0.0, 1.0);
  }

  // The scene in one direction of the dome's own frame.
  vec3 scene(vec3 d) {
    vec3 a = abs(d);
    if (d.z > a.x && d.z > a.y) return texture2D(tFace5, faceUv(5, d)).rgb;
    if (-d.z >= a.x && -d.z >= a.y) return texture2D(tFace0, faceUv(0, d)).rgb;
    if (a.x >= a.y) return d.x > 0.0 ? texture2D(tFace1, faceUv(1, d)).rgb : texture2D(tFace2, faceUv(2, d)).rgb;
    return d.y > 0.0 ? texture2D(tFace3, faceUv(3, d)).rgb : texture2D(tFace4, faceUv(4, d)).rgb;
  }

  // ---- The inside of a spacecraft, painted over the picture (uCabin) ----
  // Everything is laid out in degrees on the dome: "off" from its top, azimuth from its front.
  // Nothing here is a 3D model: the frames are flat shapes with a seal, a retaining ring that
  // catches the light, bolts and seams, lit by what the windows let in.

  float hash1(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }

  // A direction of the dome from its angle off the top and its azimuth (0 = front), degrees.
  vec3 dirAt(float offDeg, float azDeg) {
    float t = radians(offDeg);
    float ph = radians(azDeg - 90.0);
    return vec3(sin(t) * cos(ph), sin(t) * sin(ph), -cos(t));
  }

  // How far outside a box with rounded corners (negative: inside). e is how far past its edges
  // along each of two axes, max(low - x, x - high).
  float roundBox(vec2 e, float corner) {
    vec2 q = e + corner;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - corner;
  }

  vec3 cabin(vec3 c, vec2 p, float theta) {
    float off = degrees(theta);
    float az = mod(degrees(atan(p.x, -p.y) + uSpin) + 180.0, 360.0) - 180.0; // 0 = front, with the picture's turn
    float sinT = max(sin(theta), 0.05);                                       // degrees of azimuth → degrees of arc
    float alt = 90.0 - off;
    float x = abs(az);
    bool cupola = uCabin < 1.5;

    // 1. Where the glass is: degrees outside the nearest pane (negative: looking through it).
    float dGlass;
    if (cupola) {
      // The Cupola from where a head is: one round window (80 cm) straight "up" the dome, which
      // is straight down at the Earth, out to 23°; six trapezoid windows round it from 29° to
      // 74°, a strut every 60°. The window in the middle of the row faces the dome's front.
      float seg = abs(mod(az + 360.0, 60.0) - 30.0);
      float dSide = roundBox(vec2(max(29.0 - off, off - 74.0), 2.4 - seg * sinT), 1.6);
      dGlass = min(off - 23.0, dSide);
    } else {
      // A flight deck laid out like the Space Shuttle's: six forward windows wrapping round the
      // two seats with a post in the middle, two overhead windows behind the top of the dome,
      // and two aft windows at the back.
      float k = min(floor(x / 34.0), 2.0);
      float a0 = 34.0 * k;
      float a1 = k > 1.5 ? 104.0 : a0 + 34.0;
      float t2 = (x / 104.0) * (x / 104.0);
      float post = 1.5 / sinT;
      float dFwd = roundBox(vec2(max(a0 + post - x, x - a1 + post) * sinT, max(10.0 + 9.0 * t2 - alt, alt - 52.0 + 14.0 * t2)), 1.6);
      vec2 uv = off * vec2(sin(radians(az)), cos(radians(az)));              // flat, about the dome's top; +y to the front
      float dOver = roundBox(vec2(abs(abs(uv.x) - 13.5) - 9.5, abs(uv.y + 14.0) - 14.0), 2.4);
      float dAft = roundBox(vec2((abs(x - 157.0) - 15.0) * sinT, abs(alt - 27.0) - 12.0), 1.6);
      dGlass = min(dFwd, min(dOver, dAft));
    }

    // Panes are several layers thick: the view darkens a little towards their edge.
    vec3 through = c * (1.0 - 0.22 * smoothstep(-1.3, 0.0, dGlass));
    float glass = 1.0 - smoothstep(-0.12, 0.12, dGlass);
    if (glass > 0.999) return through;

    // 2. The light the windows let in: twelve looks at the view, each capped so that one city
    // or one satellite crossing a sample cannot make the cabin flicker.
    vec3 amb = vec3(0.0);
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      if (cupola) amb += min(scene(dirAt(14.0, fi * 60.0 + 30.0)), vec3(1.0)) + min(scene(dirAt(50.0, fi * 60.0)), vec3(1.0));
      else amb += min(scene(dirAt(68.0, fi * 30.0 - 75.0)), vec3(1.0)) + min(scene(dirAt(50.0, fi * 30.0 - 75.0)), vec3(1.0));
    }
    amb /= 12.0;
    vec3 light = (cupola ? 0.04 : 0.07) + 0.96 * mix(vec3(dot(amb, vec3(0.3333))), amb, 0.65);

    // 3. What the cabin is made of.
    float body = cupola ? 0.055 : 0.034;   // painted panels, in shadow
    float bolt = 0.0;
    float seam = 0.0;
    vec3 lamp = vec3(0.0);                 // what glows by itself
    if (cupola) {
      // Bolts: a ring between the top window and the six, and one on the flange at the base.
      float b1 = length(vec2(off - 26.1, (mod(az + 360.0, 10.0) - 5.0) * sinT));
      float b2 = length(vec2(off - 79.0, (mod(az + 360.0, 5.0) - 2.5) * sinT));
      bolt = 1.0 - smoothstep(0.2, 0.34, min(b1, b2));
      // The flange where the Cupola joins the module, then the module's own wall.
      body = mix(body, 0.10, smoothstep(77.4, 77.7, off) * (1.0 - smoothstep(80.3, 80.6, off)));
      float wall = smoothstep(80.4, 80.8, off);
      body = mix(body, 0.03, wall);
      float spoke = abs(mod(az + 360.0, 30.0) - 15.0) * sinT;
      seam = wall * max(1.0 - smoothstep(0.08, 0.2, spoke), 1.0 - smoothstep(0.08, 0.2, abs(off - 85.2)));
      // The robotic workstation's two screens, behind the audience.
      float dScreen = roundBox(vec2((abs(x - 136.0) - 11.0) * sinT, abs(off - 84.2) - 2.6), 0.35);
      float on = 1.0 - smoothstep(-0.1, 0.1, dScreen);
      vec2 g = vec2(az * 1.3, off * 3.0);
      float text = step(0.6, hash1(floor(g))) * step(0.3, fract(g.y));
      lamp += on * (vec3(0.010, 0.016, 0.026) + text * vec3(0.030, 0.045, 0.060));
      seam *= 1.0 - on;
    } else {
      // The glare shield under the windscreen, then the instrument panel with its eight displays.
      float front = 1.0 - smoothstep(108.0, 112.0, x);
      body = mix(body, 0.09, front * smoothstep(7.6, 7.9, alt) * (1.0 - smoothstep(8.6, 8.9, alt)));
      float cell = floor(x / 20.0);
      float dScreen = roundBox(vec2((abs(mod(x, 20.0) - 10.0) - 8.0) * sinT, abs(alt - 4.4) - 2.5), 0.3);
      float on = cell < 3.5 ? 1.0 - smoothstep(-0.1, 0.1, dScreen) : 0.0;
      vec2 g = vec2(az * 1.5, alt * 3.4);
      float text = step(0.58, hash1(floor(g))) * step(0.3, fract(g.y));
      float rule = 1.0 - smoothstep(0.03, 0.09, abs(fract(alt * 0.9) - 0.5));
      lamp += on * (vec3(0.004, 0.014, 0.012) + text * vec3(0.016, 0.060, 0.042) + rule * vec3(0.004, 0.016, 0.012));
      // Overhead panel, between the windscreen and the overhead windows: rows of small lights.
      vec2 uv = off * vec2(sin(radians(az)), cos(radians(az)));
      float panel = step(abs(uv.x), 25.0) * step(4.0, uv.y) * step(uv.y, 35.0) * smoothstep(1.6, 2.4, dGlass);
      vec2 sw = uv / 1.7;
      vec2 id = floor(sw);
      float tone = hash1(id + 7.0);
      vec3 hue = tone < 0.6 ? vec3(1.0, 0.86, 0.62) : tone < 0.85 ? vec3(0.4, 1.0, 0.55) : vec3(1.0, 0.5, 0.2);
      float lit = step(0.8, hash1(id)) * step(0.5, mod(id.y, 4.0));
      lamp += panel * lit * (1.0 - smoothstep(0.1, 0.2, length(fract(sw) - 0.5))) * 0.11 * hue;
      // Panel seams over the walls and the ceiling.
      vec2 tile = abs(fract(uv / 12.0) - 0.5) * 12.0;
      seam = smoothstep(2.4, 3.0, dGlass) * (1.0 - smoothstep(0.08, 0.2, min(tile.x, tile.y))) * (1.0 - on);
    }

    // 4. Put together: a black seal against the glass, a retaining ring that is brightest at
    // its inner edge, then the body with its bolts and seams.
    float ring = clamp((dGlass - 0.35) / 1.85, 0.0, 1.0);
    float albedo = mix(0.004, mix(0.20, 0.085, ring), smoothstep(0.3, 0.45, dGlass));
    albedo = mix(albedo, body, smoothstep(2.1, 2.3, dGlass));
    albedo = mix(albedo, 0.2, bolt * smoothstep(2.1, 2.3, dGlass));
    albedo *= 1.0 - 0.55 * seam;
    float grain = 0.95 + 0.1 * hash1(floor(vec2(az * 9.0, off * 9.0)));
    vec3 metal = albedo * grain * light * vec3(0.95, 0.97, 1.0) + vec3(0.002) + lamp;
    return mix(metal, through, glass);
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

    vec3 look = d;
    if (uZoom > 1.001) {
      // A long lens: every direction is drawn in towards the zoom's axis, its angle from the
      // axis divided by the magnification. Windows painted over the picture stay where they are.
      vec3 axis = dirAt(uZoomOff, 0.0);
      vec3 side = d - axis * dot(d, axis);
      float len = length(side);
      if (len > 1e-5) {
        float angle = atan(len, dot(d, axis)) / uZoom;
        look = axis * cos(angle) + (side / len) * sin(angle);
      }
    }
    vec3 c = scene(look);
    if (uCabin > 0.5) c = cabin(c, p, theta);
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
  /** The dome's orientation in the scene after the last draw (the names are placed with it). */
  readonly domeQuat = new THREE.Quaternion();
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
        uCabin: { value: 0 },
        uZoom: { value: 1 },
        uZoomOff: { value: 0 },
      },
      vertexShader: passVertex,
      fragmentShader: fisheyeShader,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.material);
  }

  /** Cube faces sized so that their pixels match the fisheye's at the dome's top. */
  private ensureFaces(outputPx: number, options: DomeOptions, largest: number): void {
    // Pixels per radian of the fisheye (outputPx across fovDeg), and of a face at its centre.
    const perRadian = outputPx / THREE.MathUtils.degToRad(options.fovDeg);
    const detail = THREE.MathUtils.clamp(options.detail, 0.4, 1);
    // (Both limits are multiples of 16, so rounding to 16 cannot pass them.)
    const wanted = Math.round(THREE.MathUtils.clamp(2 * perRadian * FACE_TAN * detail, 256, Math.min(options.maxFace, largest)) / 16) * 16;
    if (wanted === this.faceSize) return;
    for (const target of this.targets) target.dispose();
    this.faceSize = wanted;
    // Multisampling while the memory allows: four samples up to 1024², two up to 1536² (five such
    // faces are ~280 MB) unless the detail has been lowered to keep the frame rate, none above
    // (the smoothing pass after the fold then does what it can).
    const samples = wanted <= 1024 ? 4 : wanted <= 1536 && detail > 0.99 ? 2 : 0;
    this.targets = FACES.map(() => new THREE.WebGLRenderTarget(wanted, wanted, { type: THREE.HalfFloatType, samples }));
    this.targets.forEach((target, i) => (this.material.uniforms[`tFace${i}`].value = target.texture));
  }

  /** The dome's orientation in the scene, this frame. */
  private orient(pose: DomePose, aim: DomeAim, options: DomeOptions): void {
    if (aim.kind === 'camera') {
      // Turn the camera's frame back about its own x axis so that its line of sight lands
      // aimDeg above the front rim: the dome's top is then (90 − aimDeg) "above" the camera's view.
      const lift = THREE.MathUtils.degToRad(90 - options.aimDeg);
      this.domeQuat.copy(pose.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), lift));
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

  /** `camera` is the app's own (its far plane and layers are borrowed); `pose` is where the dome looks from. */
  draw(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, pose: DomePose, aim: DomeAim,
    options: DomeOptions, output: THREE.WebGLRenderTarget): void {
    this.ensureFaces(Math.min(output.width, output.height), options, renderer.capabilities.maxTextureSize);
    this.orient(pose, aim, options);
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
      face.position.copy(pose.position);
      face.quaternion.copy(this.domeQuat).multiply(this.faceQuat[i]);
      face.layers.mask = options.clean ? camera.layers.mask & ~(1 << GUIDE_LAYER) : camera.layers.mask;
      if (Math.abs(face.near - pose.near) > pose.near * 0.05 || face.far !== camera.far) {
        face.near = pose.near;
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
    u.uCabin.value = options.cabin ?? 0;
    u.uZoom.value = Math.max(1, options.zoom ?? 1);
    u.uZoomOff.value = options.zoomOffDeg ?? 0;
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

// ------------------------------------------------------------------------------------------
// The dome's own camera

/** How the dome's camera follows the operator's. */
export interface DomeMotion {
  /** Follow calmly (false: copy the operator's camera exactly, as a monitor would). */
  calm: boolean;
  /** The fastest the dome's view may turn, degrees a second. Distance closes at a matching pace. */
  turnDegS: number;
  /** Stay as it is while the operator finds the next view; released, the dome travels there. */
  hold: boolean;
}

const RAMP_S = 0.9; // seconds to reach full speed from rest (a soft start), and to stop from it (a soft landing with no long tail)
/**
 * The longest the dome's camera may take to reach the operator's view by travelling. A way that
 * would take longer is not travelled: the dome goes there as a planetarium does, through black
 * (features/dome.ts makes the cut). At 6° a second that is a turn of about 19°, or a change of
 * distance of about five times.
 */
export const LONG_WAY_S = 4;
/** The operator's view counts as at rest under these: degrees a second of turning, e-folds a second of distance. */
const REST_DEG_S = 3;
const REST_ZOOM_S = 0.2;
/**
 * On its way the dome's camera comes no nearer to a solid than this many radii from its centre
 * (at 2 a world spans 60° of the dome), unless it or the operator's camera already is nearer.
 */
const ROOMY = 2;
const SIM_STEP_S = 0.1;

/** One camera being eased: the dome's own, or the copy of it sent ahead to time the way. */
interface Follower {
  q: THREE.Quaternion;
  at: THREE.Vector3; // where it is, in the scene
  omega: number; // radians a second
  zoom: number; // e-folds of distance a second
}
const follower = (): Follower => ({ q: new THREE.Quaternion(), at: new THREE.Vector3(), omega: 0, zoom: 0 });

/** The speed for a gap still to close: no faster than `max`, and slowing at the ramp's rate so that it stops ON the mark. */
const landing = (gap: number, max: number): number => Math.min(max, Math.sqrt((2 * max * gap) / RAMP_S));

/**
 * The pose the dome is drawn from. Each frame it is worked out RELATIVE to what the operator's
 * camera turns about (`target`): an orientation, a distance (changed by ratio: a move from
 * 30,000 km to 50 m is thirteen halvings, each as long as the last) and the side of the target
 * the camera is on, in the camera's own axes. So a turn of the operator's view becomes a turn of
 * the dome's about the same point, never a cut through the planet; and a target that carries the
 * operator's camera along (a followed satellite) carries the dome's with it.
 *
 * It goes ROUND what is solid (`DomePicture.solids`), never through: a step that would enter a
 * world, the Sun or a model is slid along a sphere round it instead (`clear`). And it knows how
 * long its way is (`etaS`, found by sending a copy of itself ahead): a way longer than LONG_WAY_S
 * is for the caller to cut.
 */
export class DomeCamera {
  readonly pose: DomePose = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), near: 0.1 };
  /** The pose for the scene being dissolved in: the same lag behind ITS camera. */
  readonly otherPose: DomePose = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), near: 0.1 };
  /** How far the dome's view is behind the operator's, degrees (for the status line). */
  lagDeg = 0;
  /** How fast the operator's own camera is turning, degrees a second (smoothed): near zero once a flight has landed. */
  leadDegS = 0;
  /** Seconds the dome's camera needs to reach the operator's view as it stands, travelling within its limits and round what is solid (0: there; Infinity: more than it may take). */
  etaS = 0;
  /** Seconds the operator's view has been at rest (not turning, not zooming, not on a flight). */
  restS = 0;

  private camera: THREE.PerspectiveCamera | null = null;
  private lastOther: THREE.PerspectiveCamera | null = null;
  private readonly me = follower();
  private readonly ahead = follower();
  private free = false;
  private readonly carry = new THREE.Vector3(); // what is left of a jump in position, fading out
  private leadSideS = 0; // how fast the operator's camera is going round its target, degrees a second (smoothed)
  private leadZoomS = 0; // and changing its distance, e-folds a second (smoothed)
  private readonly lastP = new THREE.Vector3();
  private readonly lastL = new THREE.Vector3();
  private readonly P = new THREE.Vector3();
  private readonly Q = new THREE.Quaternion();
  private readonly u = new THREE.Vector3();
  private readonly v = new THREE.Vector3();
  private readonly w = new THREE.Vector3();
  private readonly prev = new THREE.Vector3();
  private readonly inv = new THREE.Quaternion();
  private readonly swing = new THREE.Quaternion();
  private readonly lastQ = new THREE.Quaternion();
  private static readonly NONE: DomeSolid[] = [];
  private static readonly SAME = new THREE.Quaternion();

  /** Put the dome's camera exactly where the operator's is, at the next update (a cut). */
  snap(): void {
    this.camera = null;
  }

  /**
   * Keep a step from `prev` to `at` out of everything solid. `P` is the operator's camera: the
   * dome's may come as near to a surface as that one is, no nearer. Round each solid the camera
   * also keeps the distance it had (up to ROOMY radii), so a world passed on the way never
   * swells to fill the dome. A step that would land inside is put back on the sphere, which
   * makes the way a slide over the limb; a step that would jump clean across a small solid (a
   * model) is put on its limb.
   */
  private clear(prev: THREE.Vector3, at: THREE.Vector3, P: THREE.Vector3, solids: DomeSolid[], floor: number): void {
    const { v, w } = this;
    for (let pass = 0; pass < 2; pass++) {
      for (const solid of solids) {
        const c = solid.at;
        const reach = P.distanceTo(c);
        const hard = Math.min(solid.radius, reach);
        const keep = Math.max(hard, Math.min(prev.distanceTo(c), reach, solid.radius * ROOMY));
        if (keep <= 0) continue;
        v.copy(at).sub(c);
        const d = v.length();
        if (d < keep) {
          if (d < 1e-12) v.copy(P).sub(c);
          if (v.lengthSq() < 1e-24) v.set(0, 1, 0);
          at.copy(c).add(v.setLength(keep));
          continue;
        }
        // Outside at both ends, but through the solid between them?
        w.copy(at).sub(prev);
        const length2 = w.lengthSq();
        if (length2 < 1e-24) continue;
        const along = v.copy(c).sub(prev).dot(w) / length2;
        if (along <= 0 || along >= 1) continue;
        v.copy(prev).addScaledVector(w, along).sub(c); // the nearest point of the step to the centre, from the centre
        if (v.length() >= hard) continue;
        if (v.lengthSq() < 1e-24) v.copy(P).sub(c);
        if (v.lengthSq() < 1e-24) v.set(0, 1, 0);
        at.copy(c).add(v.setLength(keep));
      }
    }
    // The last word: inside nothing, whatever two solids close together asked of each other.
    for (const solid of solids) {
      const hard = Math.min(solid.radius, P.distanceTo(solid.at));
      v.copy(at).sub(solid.at);
      if (hard > 0 && v.lengthSq() < hard * hard) {
        if (v.lengthSq() < 1e-24) v.copy(P).sub(solid.at);
        if (v.lengthSq() < 1e-24) v.set(0, 1, 0);
        at.copy(solid.at).add(v.setLength(hard));
      }
    }
    // The world at the origin, as before there were solids (a scene that names none still has its floor).
    if (floor > 0 && at.lengthSq() < floor * floor) {
      if (at.lengthSq() < 1e-12) at.copy(P);
      at.setLength(floor);
    }
  }

  /** One step of following: `s` towards the operator's camera (at `P`, turned `Q`, turning about `L`). */
  private ease(s: Follower, P: THREE.Vector3, Q: THREE.Quaternion, L: THREE.Vector3, free: boolean, step: number, turnDegS: number,
    solids: DomeSolid[], floor: number): void {
    const { u, v, w, inv, prev, swing } = this;
    const maxTurn = THREE.MathUtils.degToRad(Math.max(0.5, turnDegS));
    // Turning: as fast as the gap allows, never faster than the limit, gathering speed gently
    // and losing it as gently, to stop on the operator's view (no long tail of last degrees).
    const before = inv.copy(s.q).invert();
    const angle = s.q.angleTo(Q);
    s.omega = Math.min(landing(angle, maxTurn), s.omega + (maxTurn * step) / RAMP_S);
    if (angle > 1e-7) s.q.rotateTowards(Q, Math.min(angle, s.omega * step));
    if (free) {
      s.at.copy(P);
      return;
    }
    // Where the dome's camera is, seen from the target: how far, and on which side in the
    // camera's own axes (normally straight behind its line of sight). Turning the view turns
    // the camera about the target, as the operator's own drag does — never through it.
    prev.copy(s.at);
    v.copy(s.at).sub(L);
    const have = Math.max(v.length(), 1e-9);
    u.copy(v).divideScalar(have).applyQuaternion(before);
    w.copy(P).sub(L);
    const wantLength = Math.max(w.length(), 1e-9);
    // Distance: the same shape as the turn, in halvings and doublings a second.
    const maxZoom = Math.max(0.5, turnDegS) / 12;
    const gap = Math.log(wantLength / have);
    const speed = Math.sign(gap) * landing(Math.abs(gap), maxZoom);
    s.zoom = Math.abs(speed) < Math.abs(s.zoom) || speed * s.zoom < 0
      ? speed
      : Math.sign(speed) * Math.min(Math.abs(speed), Math.abs(s.zoom) + (maxZoom * step) / RAMP_S);
    const move = Math.abs(gap) < Math.abs(s.zoom * step) ? gap : s.zoom * step;
    // The side: eased at the turn's own pace (it moves the target across the dome just as a turn does).
    w.divideScalar(wantLength).applyQuaternion(inv.copy(Q).invert());
    const off = u.angleTo(w);
    if (off > 1e-6) {
      swing.setFromUnitVectors(u, w);
      u.applyQuaternion(swing.slerp(DomeCamera.SAME, 1 - Math.min(1, (landing(off, maxTurn) * step) / off))).normalize();
    }
    s.at.copy(u).applyQuaternion(s.q).multiplyScalar(have * Math.exp(move)).add(L);
    this.clear(prev, s.at, P, solids, floor);
  }

  /** Is `s` at the operator's view, near enough that what is left cannot be seen? */
  private there(s: Follower, P: THREE.Vector3, Q: THREE.Quaternion, L: THREE.Vector3, free: boolean): boolean {
    return s.q.angleTo(Q) < 0.006 && (free || s.at.distanceTo(P) < 0.015 * Math.max(P.distanceTo(L), 1e-9));
  }

  update(picture: DomePicture, dt: number, motion: DomeMotion): void {
    const { P, Q, v, w, inv, me, pose } = this;
    const q = me.q, at = me.at;
    const cam = picture.camera;
    const L = picture.target;
    const solids = picture.solids ?? DomeCamera.NONE;
    cam.getWorldPosition(P);
    cam.getWorldQuaternion(Q);
    const free = !!picture.free || P.distanceToSquared(L) < 1e-18;
    if (this.camera === cam && dt > 1e-4) {
      const blend = Math.min(1, dt * 6);
      const rate = (this.lastQ.angleTo(Q) / dt) * THREE.MathUtils.RAD2DEG;
      if (Number.isFinite(rate)) this.leadDegS += (rate - this.leadDegS) * blend;
      // Going round the target and changing distance, which a turn of the camera alone does not show.
      v.copy(this.lastP).sub(this.lastL);
      w.copy(P).sub(L);
      const was = v.length(), is = w.length();
      const side = !free && was > 1e-9 && is > 1e-9 ? (v.angleTo(w) / dt) * THREE.MathUtils.RAD2DEG : 0;
      const zoom = !free && was > 1e-9 && is > 1e-9 ? Math.abs(Math.log(is / was)) / dt : 0;
      if (Number.isFinite(side)) this.leadSideS += (side - this.leadSideS) * blend;
      if (Number.isFinite(zoom)) this.leadZoomS += (zoom - this.leadZoomS) * blend;
      const moving = !!picture.flying || this.leadDegS > REST_DEG_S || this.leadSideS > REST_DEG_S || this.leadZoomS > REST_ZOOM_S;
      this.restS = moving ? 0 : this.restS + dt;
    } else if (this.camera !== cam) {
      this.leadDegS = this.leadSideS = this.leadZoomS = 0;
      this.restS = 0;
    }
    this.lastQ.copy(Q);

    if (this.camera !== cam) {
      // Another scene's camera has taken over. If it was the one being dissolved in, the dome
      // carries on from where it was drawing that scene; anything else is a cut.
      if (this.camera !== null && cam === this.lastOther) {
        q.copy(this.otherPose.quaternion);
        at.copy(this.otherPose.position);
      } else {
        q.copy(Q);
        at.copy(P);
      }
      this.carry.set(0, 0, 0);
      me.omega = me.zoom = 0;
      this.camera = cam;
      this.free = free;
      this.lastP.copy(P);
      this.lastL.copy(L);
    } else if (free !== this.free) {
      // Into or out of a first-person view: the dome's camera stays where it is and the
      // difference fades, rather than jump.
      if (free) this.carry.copy(at).sub(P);
      else this.carry.set(0, 0, 0);
      this.free = free;
    }

    // A target that moves and takes the operator's camera with it (a followed satellite at
    // 7 km/s, a planet with the clock running) takes the dome's camera too. A target that
    // moves on its own — a flight from one thing to another — does not: the dome's camera then
    // makes its own calm way to the new view from where it stands.
    v.copy(L).sub(this.lastL);
    w.copy(P).sub(this.lastP).sub(v);
    if (v.lengthSq() > 0 && w.lengthSq() <= 0.25 * v.lengthSq()) at.add(v);
    this.lastP.copy(P);
    this.lastL.copy(L);

    // Outside the world at the origin, but never further out than the operator's own camera is:
    // beside a rover the operator is nearer the ground than the usual floor, and the dome, held
    // above it, looked over the rover's head.
    const floor = free ? 0 : Math.min(picture.floor ?? 0, P.length());
    if (!motion.calm) {
      q.copy(Q);
      at.copy(P);
      this.carry.set(0, 0, 0);
      me.omega = me.zoom = 0;
    } else if (!motion.hold && dt > 0) {
      this.ease(me, P, Q, L, free, Math.min(dt, 0.1), motion.turnDegS, solids, floor);
      this.carry.multiplyScalar(Math.exp(-Math.min(dt, 0.1) / 1.2));
    }
    this.lagDeg = THREE.MathUtils.radToDeg(q.angleTo(Q));

    // Whatever moved this frame (a world carried under the camera by the clock, a model that
    // grew as the operator drew back), the dome's camera is inside nothing. A camera that is
    // held (Freeze) is left where it is: its picture is a still.
    if (!free && !motion.hold) this.clear(at, at, P, solids, floor);

    // How long is the way from here? A copy of the camera is sent ahead, the operator's view
    // standing as it is now, until it arrives or has taken longer than a way may.
    if (!motion.calm || this.there(me, P, Q, L, free)) this.etaS = 0;
    else {
      const ahead = this.ahead;
      ahead.q.copy(q);
      ahead.at.copy(at);
      ahead.omega = motion.hold ? 0 : me.omega;
      ahead.zoom = motion.hold ? 0 : me.zoom;
      let t = 0;
      for (; t < LONG_WAY_S + 2 * SIM_STEP_S && !this.there(ahead, P, Q, L, free); t += SIM_STEP_S) this.ease(ahead, P, Q, L, free, SIM_STEP_S, motion.turnDegS, solids, floor);
      this.etaS = t > LONG_WAY_S ? Infinity : t;
    }

    pose.quaternion.copy(q);
    pose.position.copy(free ? P : at).add(this.carry);
    // The near plane as the app sets its own: a fiftieth of the way to what is looked at.
    // On the true-scale solar system (`userData.depth`: that camera sets its own planes, which
    // can be millions of units out) the dome keeps the fiftieth with no upper limit.
    // The dome's camera is not the operator's: where it is nearer to something solid than to
    // what it looks at (sliding over a limb on its way), that surface sets the near plane.
    const wide = cam.userData.depth === true;
    let room = pose.position.distanceTo(L);
    if (!free) for (const solid of solids) room = Math.min(room, Math.max(0, pose.position.distanceTo(solid.at) - solid.radius * 0.97) * 5);
    pose.near = free ? cam.near : THREE.MathUtils.clamp(room * 0.02, 0.000004, wide ? Infinity : 0.5);

    // The scene being dissolved in shows the same world from the same side: give its camera the
    // same lag, in that camera's own axes and at that scene's scale.
    const other = picture.other;
    this.lastOther = other ? other.camera : null;
    if (other) {
      inv.copy(Q).invert();
      const turn = inv.clone().multiply(pose.quaternion); // the dome's turn away from the operator's view, in the camera's axes
      const shift = pose.position.clone().sub(P).applyQuaternion(inv); // and its displacement
      const here = P.distanceTo(L);
      const oP = other.camera.getWorldPosition(new THREE.Vector3());
      const oQ = other.camera.getWorldQuaternion(new THREE.Quaternion());
      const scale = here > 1e-9 ? oP.distanceTo(other.target) / here : 1;
      this.otherPose.quaternion.copy(oQ).multiply(turn);
      this.otherPose.position.copy(shift).multiplyScalar(scale).applyQuaternion(oQ).add(oP);
      const otherFloor = Math.min(other.floor ?? 0, oP.length());
      // (No distance to keep here, only what is solid: `prev` is the pose itself.)
      this.clear(this.otherPose.position, this.otherPose.position, oP, other.solids ?? DomeCamera.NONE, otherFloor);
      this.otherPose.near = other.camera.near;
    }
  }
}

// ------------------------------------------------------------------------------------------
// Names on the dome

interface LabelEntry {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  texture: THREE.CanvasTexture;
  aspect: number; // width over height
  alpha: number;
  seen: boolean;
}

const LABEL_PX = 96; // height of a name's own picture: a 4K dome draws a 2.2° name about 50 pixels tall, a 4° one 90
const NORMAL = new THREE.Color(0.82, 0.89, 0.98);
const STRONG = new THREE.Color(1, 0.82, 0.5);
const FAINT = new THREE.Color(0.5, 0.62, 0.82);

/**
 * Names drawn straight into the fisheye, after the fold: each is a small picture of its text
 * placed where its object falls on the dome, standing upright for the audience (its top
 * towards the dome's top), under the object. Drawn here rather than in the scene because a
 * flat name in the scene would be cut and bent where two cube faces meet.
 */
class LabelLayer {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly geometry = new THREE.PlaneGeometry(1, 1);
  private readonly entries = new Map<string, LabelEntry>();
  private font = '';
  private last = performance.now();

  private entry(label: DomeLabel): LabelEntry {
    let entry = this.entries.get(label.text);
    if (entry) return entry;
    if (!this.font) this.font = `600 60px ${getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif'}`;
    const canvas = document.createElement('canvas');
    let g = canvas.getContext('2d')!;
    g.font = this.font;
    canvas.width = Math.min(1536, Math.ceil(g.measureText(label.text).width) + 42);
    canvas.height = LABEL_PX;
    g = canvas.getContext('2d')!;
    g.font = this.font;
    g.textBaseline = 'middle';
    // A soft dark edge, so a name stays readable across a sunlit cloud.
    g.shadowColor = 'rgba(0, 0, 0, 0.95)';
    g.shadowBlur = 10;
    g.fillStyle = '#fff';
    for (let pass = 0; pass < 2; pass++) g.fillText(label.text, 21, LABEL_PX / 2 + 3);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false });
    const mesh = new THREE.Mesh(this.geometry, material);
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    entry = { mesh, material, texture, aspect: canvas.width / canvas.height, alpha: 0, seen: false };
    this.entries.set(label.text, entry);
    return entry;
  }

  draw(renderer: THREE.WebGLRenderer, labels: DomeLabel[], eye: THREE.Vector3, domeQuat: THREE.Quaternion, floor: number,
    options: DomeOptions, output: THREE.WebGLRenderTarget, strength: number): void {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    for (const entry of this.entries.values()) entry.seen = false;

    const halfFov = THREE.MathUtils.degToRad(options.fovDeg / 2);
    const spin = THREE.MathUtils.degToRad(options.spinDeg);
    const radiusPx = 0.5 * Math.min(output.width, output.height);
    const sx = radiusPx / (output.width / 2), sy = radiusPx / (output.height / 2);
    const height = THREE.MathUtils.degToRad(options.labelDeg) / halfFov; // in units of the circle's radius
    const toDome = domeQuat.clone().invert();
    const dir = new THREE.Vector3();
    const placed: { x: number; y: number; rx: number; ry: number; w: number }[] = [];
    // The thing looked at first, then in the order given: an earlier name keeps its place.
    const order = options.labelDeg > 0 && strength > 0 ? [...labels].sort((a, b) => Number(!!b.strong) - Number(!!a.strong)) : [];
    for (const label of order) {
      let distance = Infinity;
      if (label.far) dir.copy(label.at).normalize();
      else {
        dir.copy(label.at).sub(eye);
        distance = dir.length();
        if (distance < 1e-9) continue;
        dir.divideScalar(distance);
      }
      if (floor > 0) {
        // Is the world at the origin in the way?
        const along = -eye.dot(dir);
        const miss = eye.lengthSq() - along * along;
        const body = floor * 0.985;
        if (along > 0 && miss < body * body && along - Math.sqrt(body * body - miss) < distance) continue;
      }
      const size = label.radius && Number.isFinite(distance) ? Math.atan(label.radius / distance) : 0;
      if (size > 0.45) continue; // a world that fills the dome needs no name on it
      dir.applyQuaternion(toDome);
      const r = Math.acos(THREE.MathUtils.clamp(-dir.z, -1, 1)) / halfFov;
      if (r > 0.96) continue;
      const phi = Math.atan2(dir.y, dir.x) - spin;
      // Which way up. Seats in a ring: the top of the text towards the dome's top, wherever it
      // is (close to the top itself that has no meaning, so there it eases back to upright for
      // the front). Seats that all face the front: people lean back to look overhead and behind,
      // they do not turn round, so "up" runs from the front rim over the top to the back, and
      // only turns towards the dome's top out at the sides.
      let lean: number;
      if (options.ring) {
        lean = phi + Math.PI / 2;
        lean = Math.atan2(Math.sin(lean), Math.cos(lean)) * THREE.MathUtils.smoothstep(r, 0.08, 0.3);
      } else lean = Math.asin(THREE.MathUtils.clamp(r * Math.cos(phi), -1, 1));
      const rx = Math.cos(lean), ry = Math.sin(lean);
      const ux = -ry, uy = rx;
      const entry = this.entry(label);
      const width = height * entry.aspect;
      const drop = size / halfFov + height * 0.75;
      const x = r * Math.cos(phi) - ux * drop, y = r * Math.sin(phi) - uy * drop;
      if (Math.hypot(x, y) > 0.985) continue;
      if (!label.strong && placed.some((other) => {
        const dx = x - other.x, dy = y - other.y;
        return Math.abs(dx * other.rx + dy * other.ry) < (width + other.w) / 2 && Math.abs(-dx * other.ry + dy * other.rx) < height * 1.05;
      })) continue;
      placed.push({ x, y, rx, ry, w: width });
      entry.seen = true;
      entry.material.color.copy(label.strong ? STRONG : label.faint ? FAINT : NORMAL);
      entry.mesh.matrix.set(
        rx * width * sx, ux * height * sx, 0, x * sx,
        ry * width * sy, uy * height * sy, 0, y * sy,
        0, 0, 1, 0,
        0, 0, 0, 1);
      // Names fade out towards the rim, where a dome's picture is lowest and most stretched.
      entry.mesh.userData.rim = 1 - THREE.MathUtils.smoothstep(r, 0.88, 0.96);
    }

    let any = false;
    for (const [text, entry] of this.entries) {
      entry.alpha = THREE.MathUtils.clamp(entry.alpha + (entry.seen ? dt : -dt) / 0.35, 0, 1);
      if (entry.alpha <= 0 && !entry.seen) {
        entry.mesh.visible = false;
        if (this.entries.size > 160) {
          this.scene.remove(entry.mesh);
          entry.material.dispose();
          entry.texture.dispose();
          this.entries.delete(text);
        }
        continue;
      }
      entry.mesh.visible = true;
      entry.material.opacity = entry.alpha * strength * ((entry.mesh.userData.rim as number | undefined) ?? 1) * 0.92;
      any = true;
    }
    if (!any) return;
    const keepTarget = renderer.getRenderTarget();
    const keepClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(output);
    renderer.render(this.scene, this.camera);
    renderer.autoClear = keepClear;
    renderer.setRenderTarget(keepTarget);
  }

  dispose(): void {
    for (const entry of this.entries.values()) {
      entry.material.dispose();
      entry.texture.dispose();
    }
    this.entries.clear();
    this.geometry.dispose();
  }
}

// ------------------------------------------------------------------------------------------

/** Everything one frame of the dome needs. */
export interface DomeFrame {
  picture: DomePicture;
  pose: DomePose;
  otherPose: DomePose;
  aim: DomeAim;
  options: DomeOptions;
  labels: DomeLabel[];
  /** 1 normally; towards 0 the picture goes to black (a cut is made through black). */
  fade: number;
  /**
   * Frozen: the dome keeps the picture it had when this first became true, as a still, and the
   * scenes are not drawn at all (so nothing the operator does can reach the dome). `fade` still
   * applies, so a frozen picture can go to black before the live one comes back.
   */
  still?: boolean;
}

/** The first pass of the dome's composer: the fisheye of the scene (and of a second one, dissolved in), then the names. */
class DomePass extends Pass {
  frame: DomeFrame | null = null;
  private readonly fisheye = new Fisheye();
  private readonly labels = new LabelLayer();
  private second: THREE.WebGLRenderTarget | null = null;
  private kept: THREE.WebGLRenderTarget | null = null; // the frozen picture, at full brightness
  private frozen = false;
  private readonly mix = new THREE.ShaderMaterial({
    uniforms: { tFrom: { value: null }, tTo: { value: null }, uAmount: { value: 0 }, uFade: { value: 1 }, uFit: { value: new THREE.Vector2(1, 1) } },
    vertexShader: passVertex,
    fragmentShader: /* glsl */ `
      uniform sampler2D tFrom;
      uniform sampler2D tTo;
      uniform float uAmount;
      uniform float uFade;
      uniform vec2 uFit;
      varying vec2 vUv;
      void main() {
        // (uFit is 1 except for a still kept at another size: see showKept.)
        vec2 uv = (vUv - 0.5) * uFit + 0.5;
        float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
        gl_FragColor = vec4(mix(texture2D(tFrom, uv).rgb, texture2D(tTo, uv).rgb, clamp(uAmount, 0.0, 1.0)) * clamp(uFade, 0.0, 1.0) * inside, 1.0);
      }`,
  });
  private readonly mixQuad = new FullScreenQuad(this.mix);

  constructor() {
    super();
    this.needsSwap = true;
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget): void {
    const frame = this.frame;
    if (!frame) return;
    const { picture, options, aim } = frame;
    // Frozen: show the kept picture and touch no scene.
    if (frame.still && this.frozen && this.kept) return this.showKept(renderer, writeBuffer, frame.fade);
    // The frame a freeze begins on is drawn once more, at full brightness, into a buffer that is kept.
    let target = writeBuffer;
    let fade = frame.fade;
    if (frame.still) {
      if (!this.kept || this.kept.width !== writeBuffer.width || this.kept.height !== writeBuffer.height) {
        this.kept?.dispose();
        this.kept = new THREE.WebGLRenderTarget(writeBuffer.width, writeBuffer.height, { type: THREE.HalfFloatType });
      }
      target = this.kept;
      fade = 1;
    }
    this.frozen = !!frame.still;
    let amount = 0;
    if (picture.other && picture.amount > 0) {
      if (!this.second || this.second.width !== readBuffer.width || this.second.height !== readBuffer.height) {
        this.second?.dispose();
        this.second = new THREE.WebGLRenderTarget(readBuffer.width, readBuffer.height, { type: THREE.HalfFloatType });
      }
      // The scene coming in first, so that the dome's orientation left behind is the shown scene's (the names use it).
      this.fisheye.draw(renderer, picture.other.scene, picture.other.camera, frame.otherPose, aim, options, this.second);
      this.mix.uniforms.tTo.value = this.second.texture;
      amount = picture.amount;
    } else this.mix.uniforms.tTo.value = readBuffer.texture;
    this.fisheye.draw(renderer, picture.scene, picture.camera, frame.pose, aim, options, readBuffer);
    this.mix.uniforms.tFrom.value = readBuffer.texture;
    this.mix.uniforms.uAmount.value = amount;
    this.mix.uniforms.uFade.value = fade;
    renderer.setRenderTarget(target);
    this.mixQuad.render(renderer);
    // Names belong to the scene being shown: they fade with it as another scene comes in.
    this.labels.draw(renderer, frame.labels, frame.pose.position, this.fisheye.domeQuat, picture.floor ?? 0, options, target, fade * (1 - amount));
    if (frame.still) this.showKept(renderer, writeBuffer, frame.fade);
  }

  private showKept(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, fade: number): void {
    const keepTarget = renderer.getRenderTarget();
    this.mix.uniforms.tFrom.value = this.kept!.texture;
    this.mix.uniforms.tTo.value = this.kept!.texture;
    this.mix.uniforms.uAmount.value = 0;
    this.mix.uniforms.uFade.value = fade;
    // The output has changed size since the still was taken (the dome window went full screen,
    // was resized): the still keeps its shape, its circle filling the new picture's shorter
    // side as it filled the old one's, with black beside it. Stretched to fit, the dome was an oval.
    const kept = this.kept!;
    const scale = Math.min(kept.width, kept.height) / Math.min(writeBuffer.width, writeBuffer.height);
    (this.mix.uniforms.uFit.value as THREE.Vector2).set((writeBuffer.width / kept.width) * scale, (writeBuffer.height / kept.height) * scale);
    renderer.setRenderTarget(writeBuffer);
    this.mixQuad.render(renderer);
    (this.mix.uniforms.uFit.value as THREE.Vector2).set(1, 1);
    renderer.setRenderTarget(keepTarget);
  }

  dispose(): void {
    this.fisheye.dispose();
    this.labels.dispose();
    this.second?.dispose();
    this.kept?.dispose();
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
  private readonly smooth: ShaderPass;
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
    // Last, smooth the stair-steps on hard edges (a planet's limb, a line): the big cube faces
    // are drawn without multisampling, and on a dome one pixel is centimetres wide.
    this.smooth = new ShaderPass(FXAAShader);
    this.composer.addPass(this.smooth);
  }

  /**
   * Match the canvas: css pixels times the window's pixel ratio, so every pixel of the screen is
   * drawn. The limit is on the CIRCLE (the shorter side, `maxCircle`: a 4K domemaster's 4,096),
   * not on the longer side: a wide screen would otherwise shrink the dome itself (until 1.0.2 a
   * 7,680-wide output drew a circle 1,152 pixels across). The longer side stops at 8,192.
   */
  setSize(cssWidth: number, cssHeight: number, pixelRatio: number, maxCircle = 4096): void {
    const ratio = Math.min(pixelRatio, maxCircle / Math.max(1, Math.min(cssWidth, cssHeight)), 8192 / Math.max(cssWidth, cssHeight, 1));
    const width = Math.max(1, Math.round(cssWidth * ratio));
    const height = Math.max(1, Math.round(cssHeight * ratio));
    if (width === this.width && height === this.height) return;
    this.width = width;
    this.height = height;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height, false);
    this.composer.setPixelRatio(1);
    this.composer.setSize(width, height);
    (this.smooth.material.uniforms.resolution.value as THREE.Vector2).set(1 / width, 1 / height);
  }

  /** The output's size in pixels. */
  get size(): { width: number; height: number } {
    return { width: this.width, height: this.height };
  }

  render(frame: DomeFrame): void {
    if (this.width === 0) return;
    this.pass.frame = frame;
    this.bloom.strength = frame.picture.bloom;
    this.bloom.enabled = frame.picture.bloom > 0.01;
    this.composer.render();
    this.pass.frame = null; // hold no scene between frames
  }

  dispose(): void {
    this.pass.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    // three.js leaves its listeners on the app's shared materials, so a disposed renderer and its
    // graphics context would stay alive; a browser allows about sixteen and then drops the oldest,
    // which is the main view's. Give this one back now.
    this.renderer.forceContextLoss();
  }
}

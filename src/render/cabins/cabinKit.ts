/**
 * The kit the ride-along cabins are built from (cupola.ts, flightDeck.ts): one material that
 * lights the inside of a spacecraft the way it is really lit, the glass, the painted textures,
 * and the few geometry helpers the two builders share.
 *
 * Everything is in metres, in the cabin's own axes: +X forward (along the track), +Y up (away
 * from the Earth, or the cabin's roof), +Z to the right; the eye is at the origin. The cabin is
 * drawn in a pass of its own (cabinPass.ts), never in the tracker's scene, whose units are
 * thousands of kilometres.
 *
 * How a cabin is lit, cheaply but with the right sources:
 *   - Earthshine. A surface is lit by the part of the Earth it can see through the windows. That
 *     share (the "view factor": the cosine-weighted part of its hemisphere that runs out of a
 *     window and lands on the Earth) is worked out once per vertex when the cabin is built
 *     (`bakeLight`), by casting rays through the window openings; each frame it is multiplied by
 *     how bright the Earth below is just then (blue-white on the day side, almost nothing at night).
 *   - Sunlight. A fragment facing the Sun is lit only if the line from it to the Sun leaves
 *     through a window opening: a hard-edged patch of sunlight that moves as the craft turns.
 *     The window openings are a few planes in uniforms; the test is a handful of dot products.
 *   - The cabin's own lights: up to four warm-white lamps (inverse-square, no shadows), which
 *     are what light the cabin on the night side, and glowing screens and indicators.
 *   - A little bounce light off the pale walls, and reflections: metal and glass mirror the
 *     bright Earth below and the dark of space and the cabin.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paint, random, relief } from '../modelParts.ts';

export const MAX_WINDOWS = 12;
export const MAX_LAMPS = 4;

/** A window's clear opening, for sunlight and Earthshine: a plane and a shape in it (metres). */
export interface Aperture {
  centre: THREE.Vector3;
  /** Outwards, away from the cabin. */
  normal: THREE.Vector3;
  /** Across the opening, and along it (u × v = normal). */
  u: THREE.Vector3;
  v: THREE.Vector3;
  /** A round opening: its radius. Otherwise a trapezoid, half as wide as a + b·y for |y| < h. */
  radius?: number;
  a?: number;
  b?: number;
  h?: number;
}

/** How far outside an opening a point of its plane is, metres (negative: inside). */
export function apertureDistance(w: Aperture, x: number, y: number): number {
  if (w.radius) return Math.hypot(x, y) - w.radius;
  return Math.max(Math.abs(y) - (w.h ?? 0), Math.abs(x) - ((w.a ?? 0) + (w.b ?? 0) * y));
}

/** The light uniforms every material of one cabin shares; the cabin pass writes them each frame. */
export interface CabinLights {
  uEye: { value: THREE.Vector3 };
  /** Towards the Earth's centre. */
  uEarthDir: { value: THREE.Vector3 };
  /** What a white surface that sees nothing but the Earth would look like (radiance, linear). */
  uEarthLight: { value: THREE.Vector3 };
  uSunDir: { value: THREE.Vector3 };
  uSunLight: { value: THREE.Vector3 };
  uAmbient: { value: THREE.Vector3 };
  uLampPos: { value: THREE.Vector3[] };
  uLampLight: { value: THREE.Vector3[] };
  uWinC: { value: THREE.Vector3[] };
  uWinN: { value: THREE.Vector3[] };
  uWinU: { value: THREE.Vector3[] };
  uWinV: { value: THREE.Vector3[] };
  uWinShape: { value: THREE.Vector4[] };
  uWinCount: { value: number };
}

export function makeLights(apertures: Aperture[]): CabinLights {
  const vectors = (n: number) => Array.from({ length: n }, () => new THREE.Vector3());
  const lights: CabinLights = {
    uEye: { value: new THREE.Vector3() },
    uEarthDir: { value: new THREE.Vector3(0, -1, 0) },
    uEarthLight: { value: new THREE.Vector3() },
    uSunDir: { value: new THREE.Vector3(1, 0, 0) },
    uSunLight: { value: new THREE.Vector3() },
    uAmbient: { value: new THREE.Vector3() },
    uLampPos: { value: vectors(MAX_LAMPS) },
    uLampLight: { value: vectors(MAX_LAMPS) },
    uWinC: { value: vectors(MAX_WINDOWS) },
    uWinN: { value: vectors(MAX_WINDOWS) },
    uWinU: { value: vectors(MAX_WINDOWS) },
    uWinV: { value: vectors(MAX_WINDOWS) },
    uWinShape: { value: Array.from({ length: MAX_WINDOWS }, () => new THREE.Vector4()) },
    uWinCount: { value: Math.min(MAX_WINDOWS, apertures.length) },
  };
  apertures.slice(0, MAX_WINDOWS).forEach((w, i) => {
    lights.uWinC.value[i].copy(w.centre);
    lights.uWinN.value[i].copy(w.normal);
    lights.uWinU.value[i].copy(w.u);
    lights.uWinV.value[i].copy(w.v);
    lights.uWinShape.value[i].set(w.a ?? 0, w.b ?? 0, w.h ?? 0, w.radius ?? 0);
  });
  return lights;
}

// ------------------------------------------------------------------------------------------
// Materials

const vertexShader = /* glsl */ `
  attribute vec2 aLight;
  uniform float uScale;
  varying vec3 vPos;
  varying vec3 vNormal;
  varying vec2 vUv;
  varying vec2 vLight;
  void main() {
    vPos = position;
    vNormal = normal;
    vUv = uv * uScale;
    vLight = aLight;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const LIGHTS_GLSL = /* glsl */ `
  uniform vec3 uEye;
  uniform vec3 uEarthDir;
  uniform vec3 uEarthLight;
  uniform vec3 uSunDir;
  uniform vec3 uSunLight;
  uniform vec3 uAmbient;
  uniform vec3 uLampPos[${MAX_LAMPS}];
  uniform vec3 uLampLight[${MAX_LAMPS}];
  uniform vec3 uWinC[${MAX_WINDOWS}];
  uniform vec3 uWinN[${MAX_WINDOWS}];
  uniform vec3 uWinU[${MAX_WINDOWS}];
  uniform vec3 uWinV[${MAX_WINDOWS}];
  uniform vec4 uWinShape[${MAX_WINDOWS}];
  uniform int uWinCount;

  // 1 where the line from p towards the Sun leaves the cabin through a window, 0 where it meets
  // the wall: the edge of the patch of sunlight is a few millimetres soft (the Sun is half a degree).
  float sunThrough(vec3 p) {
    float lit = 0.0;
    for (int i = 0; i < ${MAX_WINDOWS}; i++) {
      if (i >= uWinCount) break;
      float dn = dot(uSunDir, uWinN[i]);
      if (dn <= 0.02) continue;
      float t = dot(uWinC[i] - p, uWinN[i]) / dn;
      if (t <= 0.0) continue;
      vec3 q = p + uSunDir * t - uWinC[i];
      float x = dot(q, uWinU[i]);
      float y = dot(q, uWinV[i]);
      vec4 s = uWinShape[i];
      float d = s.w > 0.0 ? length(vec2(x, y)) - s.w : max(abs(y) - s.z, abs(x) - (s.x + s.y * y));
      lit = max(lit, 1.0 - smoothstep(-0.004 - 0.004 * t, 0.004 + 0.004 * t, d));
    }
    return lit;
  }`;

const fragmentShader = /* glsl */ `
  uniform sampler2D map;
  uniform float uHasMap;
  uniform vec3 uTint;
  uniform sampler2D normalMap;
  uniform float uHasNormal;
  uniform float uBump;
  uniform float uRough;
  uniform float uMetal;
  uniform sampler2D glowMap;
  uniform float uHasGlow;
  uniform vec3 uGlow;
  uniform float uOutside;   // 1: outside the cabin (shutters, the Shuttle's nose): the Sun needs no window
  ${LIGHTS_GLSL}
  varying vec3 vPos;
  varying vec3 vNormal;
  varying vec2 vUv;
  varying vec2 vLight;

  // A normal map without stored tangents: the surface's own slopes give them (three.js does the same).
  vec3 perturb(vec3 p, vec3 n, vec3 mapN, float face) {
    vec3 q0 = dFdx(p), q1 = dFdy(p);
    vec2 st0 = dFdx(vUv), st1 = dFdy(vUv);
    vec3 q1perp = cross(q1, n), q0perp = cross(n, q0);
    vec3 T = q1perp * st0.x + q0perp * st1.x;
    vec3 B = q1perp * st0.y + q0perp * st1.y;
    float det = max(dot(T, T), dot(B, B));
    float scale = det == 0.0 ? 0.0 : face * inversesqrt(det);
    return normalize(T * (mapN.x * scale) + B * (mapN.y * scale) + n * mapN.z);
  }

  void main() {
    float face = gl_FrontFacing ? 1.0 : -1.0;
    vec3 n = normalize(vNormal) * face;
    vec3 N = n;
    if (uHasNormal > 0.5) {
      vec3 mapN = texture2D(normalMap, vUv).xyz * 2.0 - 1.0;
      mapN.xy *= uBump;
      N = perturb(vPos, n, mapN, face);
    }
    vec3 V = normalize(uEye - vPos);
    vec3 albedo = uTint * (uHasMap > 0.5 ? texture2D(map, vUv).rgb : vec3(1.0));
    float open = vLight.x;

    // Earthshine through the windows (baked share of the Earth seen), the bumps turning towards or away from it.
    vec3 light = uEarthLight * open * clamp(1.0 + 1.2 * dot(N - n, uEarthDir), 0.25, 1.9);
    light += uAmbient * vLight.y;

    float shin = exp2(mix(9.0, 2.0, uRough));
    float norm = (shin + 8.0) / 25.0;
    vec3 F0 = mix(vec3(0.04), albedo, uMetal);
    vec3 spec = vec3(0.0);

    // The Sun: only through a window (or anywhere outside), with a hard edge.
    float facing = dot(n, uSunDir);
    if (uSunLight.r + uSunLight.g + uSunLight.b > 0.0 && facing > 0.0) {
      float through = uOutside > 0.5 ? 1.0 : sunThrough(vPos + n * 0.003);
      if (through > 0.0) {
        vec3 sl = uSunLight * through;
        float ns = max(dot(N, uSunDir), 0.0);
        light += sl * ns;
        vec3 H = normalize(uSunDir + V);
        spec += sl * F0 * pow(max(dot(N, H), 0.0), shin) * norm * ns;
      }
    }

    // The cabin's lamps.
    for (int i = 0; i < ${MAX_LAMPS}; i++) {
      vec3 d = uLampPos[i] - vPos;
      float d2 = dot(d, d);
      vec3 l = d * inversesqrt(max(d2, 1e-6));
      float nl = max(dot(N, l), 0.0);
      vec3 e = uLampLight[i] / (d2 + 0.06);
      light += e * nl;
      vec3 H = normalize(l + V);
      spec += e * F0 * pow(max(dot(N, H), 0.0), shin) * norm * nl;
    }

    // What the surface mirrors: the Earth below (as much of it as it sees), the cabin and space elsewhere.
    vec3 R = reflect(-V, N);
    vec3 env = mix(uAmbient * 0.7, uEarthLight * (0.25 + 0.75 * open), smoothstep(-0.1, 0.7, dot(R, uEarthDir)));
    float fres = pow(1.0 - max(dot(N, V), 0.0), 5.0);
    vec3 Fr = (F0 + (1.0 - F0) * fres * (1.0 - uRough) * 0.6) * mix(1.0, 0.35, uRough);

    vec3 color = albedo * light * (1.0 - 0.75 * uMetal) + spec + env * Fr;
    color += uGlow * (uHasGlow > 0.5 ? texture2D(glowMap, vUv).rgb : vec3(1.0));
    gl_FragColor = vec4(color, 1.0);
  }`;

const glassFragment = /* glsl */ `
  uniform sampler2D map;    // smudges and fine scratches (grey)
  uniform float uHasMap;
  ${LIGHTS_GLSL}
  varying vec3 vPos;
  varying vec3 vNormal;
  varying vec2 vUv;
  varying vec2 vLight;
  void main() {
    vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
    vec3 V = normalize(uEye - vPos);
    float c = max(dot(n, V), 0.0);
    // Four panes, eight faces, coated: about a tenth reflected straight on, far more at a slant.
    float fres = 0.06 + 0.7 * pow(1.0 - c, 5.0);
    vec3 R = reflect(-V, n);
    vec3 refl = uAmbient * 1.6;
    for (int i = 0; i < ${MAX_LAMPS}; i++) {
      vec3 l = normalize(uLampPos[i] - vPos);
      refl += uLampLight[i] * pow(max(dot(R, l), 0.0), 5000.0) * 0.5; // a small, faint image of each lamp (brighter, it bloomed into a blur)
    }
    float smudge = uHasMap > 0.5 ? texture2D(map, vUv).r : 0.0;
    // Sunlight through the glass lights up dust and scratches, most when looking nearly into the Sun.
    float glare = pow(max(dot(-V, uSunDir), 0.0), 6.0) * (0.3 + 2.5 * smudge);
    vec3 rgb = refl * fres + uSunLight * glare * 0.12 + uAmbient * smudge * 0.25;
    float alpha = clamp(0.06 + fres + smudge * 0.04, 0.0, 0.7);
    gl_FragColor = vec4(rgb, alpha);
  }`;

export interface Look {
  map?: THREE.Texture | null;
  normal?: THREE.Texture | null;
  /** How strongly the normal map tilts the surface. */
  bump?: number;
  /** Multiplies the map (or is the colour, without one). */
  tint?: THREE.ColorRepresentation;
  rough?: number;
  metal?: number;
  glow?: THREE.ColorRepresentation;
  glowMap?: THREE.Texture | null;
  /** Texture repeats per metre of the geometry's metre-based uv (1 for a 0…1 uv on a part). */
  scale?: number;
  outside?: boolean;
}

const linear = (c: THREE.ColorRepresentation | undefined, fallback: number) => {
  const color = new THREE.Color(c ?? fallback); // ColorManagement turns hex (sRGB) into linear
  return new THREE.Vector3(color.r, color.g, color.b);
};

export function cabinMaterial(lights: CabinLights, look: Look): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...lights,
      map: { value: look.map ?? null },
      uHasMap: { value: look.map ? 1 : 0 },
      uTint: { value: linear(look.tint, 0xffffff) },
      normalMap: { value: look.normal ?? null },
      uHasNormal: { value: look.normal ? 1 : 0 },
      uBump: { value: look.bump ?? 1 },
      uRough: { value: look.rough ?? 0.7 },
      uMetal: { value: look.metal ?? 0 },
      glowMap: { value: look.glowMap ?? null },
      uHasGlow: { value: look.glowMap ? 1 : 0 },
      uGlow: { value: linear(look.glow, 0x000000) },
      uScale: { value: look.scale ?? 1 },
      uOutside: { value: look.outside ? 1 : 0 },
    },
    vertexShader,
    fragmentShader,
    side: THREE.DoubleSide,
  });
}

/** Window glass: drawn over the view outside, which it dims a little and mirrors the cabin in. */
export function glassMaterial(lights: CabinLights, smudges: THREE.Texture | null, scale = 1): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...lights, map: { value: smudges }, uHasMap: { value: smudges ? 1 : 0 }, uScale: { value: scale } },
    vertexShader,
    fragmentShader: glassFragment,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
}

// ------------------------------------------------------------------------------------------
// Earthshine, worked out once per vertex

/** Cosine-weighted directions over a hemisphere about +Z (a fixed, even spread). */
const SAMPLES: THREE.Vector3[] = (() => {
  const out: THREE.Vector3[] = [];
  const n = 72;
  for (let i = 0; i < n; i++) {
    const r = Math.sqrt((i + 0.5) / n);
    const phi = i * 2.399963; // the golden angle
    out.push(new THREE.Vector3(r * Math.cos(phi), r * Math.sin(phi), Math.sqrt(Math.max(0, 1 - r * r))));
  }
  return out;
})();

export interface BakeSpec {
  apertures: Aperture[];
  eye: THREE.Vector3;
  earthDir: THREE.Vector3;
  /** cos of the Earth's angular radius from the craft (the edge of its disc). */
  earthCos: number;
}

/**
 * Adds `aLight` (x: the share of the Earth the vertex sees through the windows, cosine-weighted;
 * y: how much of the cabin's bounce light reaches it) to a geometry in the cabin's axes.
 * `outside`: the part is outside the windows and sees the Earth directly.
 */
export function bakeLight(geometry: THREE.BufferGeometry, spec: BakeSpec, outside = false, ambient = 1): void {
  const pos = geometry.getAttribute('position');
  const nor = geometry.getAttribute('normal');
  const out = new Float32Array(pos.count * 2);
  const p = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Vector3();
  const toEye = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    n.fromBufferAttribute(nor, i).normalize();
    // The side that faces the eye is the side that is seen (every cabin material is two-sided).
    if (!outside && n.dot(toEye.subVectors(spec.eye, p)) < 0) n.negate();
    t.set(Math.abs(n.x) < 0.9 ? 1 : 0, Math.abs(n.x) < 0.9 ? 0 : 1, 0).cross(n).normalize();
    b.crossVectors(n, t);
    let hits = 0;
    for (const s of SAMPLES) {
      d.set(0, 0, 0).addScaledVector(t, s.x).addScaledVector(b, s.y).addScaledVector(n, s.z);
      if (d.dot(spec.earthDir) < spec.earthCos) continue; // misses the Earth: space
      if (outside) {
        hits++;
        continue;
      }
      for (const w of spec.apertures) {
        const dn = d.dot(w.normal);
        if (dn <= 0.02) continue;
        const along = q.subVectors(w.centre, p).dot(w.normal) / dn;
        if (along <= 0) continue;
        q.copy(p).addScaledVector(d, along).sub(w.centre);
        if (apertureDistance(w, q.dot(w.u), q.dot(w.v)) < 0) {
          hits++;
          break;
        }
      }
    }
    out[i * 2] = hits / SAMPLES.length;
    out[i * 2 + 1] = ambient;
  }
  geometry.setAttribute('aLight', new THREE.BufferAttribute(out, 2));
}

// ------------------------------------------------------------------------------------------
// Geometry

/**
 * Collects parts by material and merges each material's parts into one mesh: a cabin is drawn
 * in as few calls as it has materials.
 */
export class Parts {
  private readonly groups = new Map<string, { g: THREE.BufferGeometry; outside: boolean; ambient: number }[]>();

  /** `outside`: beyond the windows (lit by the whole Earth and the Sun directly); `ambient`: share of the cabin's bounce light (less in recesses). */
  add(key: string, geometry: THREE.BufferGeometry, matrix?: THREE.Matrix4, options: { outside?: boolean; ambient?: number } = {}): void {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    if (matrix) g.applyMatrix4(matrix);
    const list = this.groups.get(key) ?? [];
    list.push({ g, outside: !!options.outside, ambient: options.ambient ?? 1 });
    this.groups.set(key, list);
  }

  /** One mesh per material; `materials` maps each key used to its material. */
  build(spec: BakeSpec, materials: Record<string, THREE.Material>): THREE.Mesh[] {
    const meshes: THREE.Mesh[] = [];
    for (const [key, list] of this.groups) {
      for (const part of list) bakeLight(part.g, spec, part.outside, part.ambient);
      const merged = mergeGeometries(list.map((part) => part.g), false);
      for (const part of list) part.g.dispose();
      if (!merged) throw new Error(`cabin part "${key}" could not be merged`);
      merged.computeBoundingSphere();
      const material = materials[key];
      if (!material) throw new Error(`no cabin material "${key}"`);
      const mesh = new THREE.Mesh(merged, material);
      mesh.name = key;
      mesh.frustumCulled = false; // it is all round the eye
      meshes.push(mesh);
    }
    this.groups.clear();
    return meshes;
  }
}

/** A matrix placing a flat part: its x along u, y along v, z along n (u × v = n), its origin at `at`. */
export function placed(at: THREE.Vector3, u: THREE.Vector3, v: THREE.Vector3, n: THREE.Vector3): THREE.Matrix4 {
  return new THREE.Matrix4().makeBasis(u, v, n).setPosition(at);
}

/** The same with z worked out (u and v square to each other): never a mirror image. */
export function placedXY(at: THREE.Vector3, u: THREE.Vector3, v: THREE.Vector3): THREE.Matrix4 {
  const x = u.clone().normalize();
  const y = v.clone().addScaledVector(x, -v.dot(x)).normalize();
  return new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)).setPosition(at);
}

/** What a cabin builder hands to the cabin pass. */
export interface CabinSpec {
  kind: 'cupola' | 'deck';
  parts: Parts;
  apertures: Aperture[];
  /** The eye, in the cabin's axes (the cabin is drawn round it). */
  eye: THREE.Vector3;
  /** Towards the Earth's centre in the cabin's axes, from the Space Station's height (for the Earthshine worked out once). */
  earthDir: THREE.Vector3;
  materials: (lights: CabinLights) => Record<string, THREE.Material>;
  /** The cabin's lamps: where, and how bright (linear colour; inverse-square with distance in metres). */
  lamps: { at: THREE.Vector3; light: THREE.Vector3 }[];
}

/** Texture coordinates in metres, laid flat on each triangle along its main axis (boxes, cylinders, odd shapes). */
export function metricUv(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (ax >= ay && ax >= az) uv.set([z, y], i * 2);
    else if (ay >= az) uv.set([x, z], i * 2);
    else uv.set([x, y], i * 2);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/** A box with metre texture coordinates, centred on the origin. */
export const boxGeo = (w: number, h: number, d: number) => metricUv(new THREE.BoxGeometry(w, h, d));

/** A rounded rectangle (for screens, hatches, windows). */
export function roundRect(w: number, h: number, r: number, cx = 0, cy = 0): THREE.Shape {
  const s = new THREE.Shape();
  const x0 = cx - w / 2, y0 = cy - h / 2;
  s.moveTo(x0 + r, y0);
  s.lineTo(x0 + w - r, y0);
  s.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r);
  s.lineTo(x0 + w, y0 + h - r);
  s.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h);
  s.lineTo(x0 + r, y0 + h);
  s.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r);
  s.lineTo(x0, y0 + r);
  s.quadraticCurveTo(x0, y0, x0 + r, y0);
  return s;
}

/** A trapezoid half as wide as a + b·y for |y| < h, centred on (0, cy), corners rounded by r. */
export function trapezoid(a: number, b: number, h: number, r: number, cy = 0, path: THREE.Path = new THREE.Path()): THREE.Path {
  const pts = [new THREE.Vector2(-(a - b * h), cy - h), new THREE.Vector2(a - b * h, cy - h), new THREE.Vector2(a + b * h, cy + h), new THREE.Vector2(-(a + b * h), cy + h)];
  for (let i = 0; i < 4; i++) {
    const p = pts[i], prev = pts[(i + 3) % 4], next = pts[(i + 1) % 4];
    const inDir = p.clone().sub(prev).normalize(), outDir = next.clone().sub(p).normalize();
    const a0 = p.clone().addScaledVector(inDir, -r), a1 = p.clone().addScaledVector(outDir, r);
    if (i === 0) path.moveTo(a0.x, a0.y);
    else path.lineTo(a0.x, a0.y);
    path.quadraticCurveTo(p.x, p.y, a1.x, a1.y);
  }
  path.closePath();
  return path;
}

/** A shape extruded `depth` along +Z with small bevels that catch the light; uv in metres. */
export function extrude(shape: THREE.Shape, depth: number, bevel = 0.004, curve = 24): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: curve });
  return metricUv(g);
}

/** A tube along straight segments (handrails, cables), with round bends. */
export function tube(points: THREE.Vector3[], radius: number, radial = 8, smooth = false): THREE.BufferGeometry {
  const path = smooth ? new THREE.CatmullRomCurve3(points) : new THREE.CurvePath<THREE.Vector3>();
  if (!smooth) for (let i = 0; i < points.length - 1; i++) (path as THREE.CurvePath<THREE.Vector3>).add(new THREE.LineCurve3(points[i], points[i + 1]));
  const segments = Math.max(2, Math.round(path.getLength() / 0.04));
  return metricUv(new THREE.TubeGeometry(path as THREE.Curve<THREE.Vector3>, segments, radius, radial, false));
}

/** A cylinder from a to b. */
export function rod(a: THREE.Vector3, b: THREE.Vector3, radius: number, sides = 8, rTop = radius): THREE.BufferGeometry {
  const length = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(rTop, radius, length, sides, 1, false);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
  return metricUv(g);
}

/** A flat quad from four corners (in order round it), with uv in metres along its first edge. */
export function quad(p0: THREE.Vector3, p1: THREE.Vector3, p2: THREE.Vector3, p3: THREE.Vector3, uvScale = 1): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const u = p1.clone().sub(p0).normalize();
  const n = p1.clone().sub(p0).cross(p3.clone().sub(p0)).normalize();
  const v = n.clone().cross(u);
  const uvOf = (p: THREE.Vector3) => [p.clone().sub(p0).dot(u) * uvScale, p.clone().sub(p0).dot(v) * uvScale];
  const pts = [p0, p1, p2, p0, p2, p3];
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap((p) => [p.x, p.y, p.z]), 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pts.flatMap(() => [n.x, n.y, n.z]), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(pts.flatMap(uvOf), 2));
  return g;
}

/** A quad whose uv runs 0…1 across it (for a picture: a screen, a placard). */
export function picture(p0: THREE.Vector3, p1: THREE.Vector3, p2: THREE.Vector3, p3: THREE.Vector3, uv: [number, number, number, number] = [0, 0, 1, 1]): THREE.BufferGeometry {
  const g = quad(p0, p1, p2, p3);
  const [u0, v0, u1, v1] = uv;
  g.setAttribute('uv', new THREE.Float32BufferAttribute([u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1], 2));
  return g;
}

/**
 * A frame round an opening, on a (possibly slightly warped) four-sided panel: the panel's
 * corners `outer` and the opening's `inner` (same order), a face and the reveal running
 * `depth` outwards along `n` from the opening's edge to where the glass sits.
 */
export function frameRing(outer: THREE.Vector3[], inner: THREE.Vector3[], n: THREE.Vector3, depth: number): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    parts.push(quad(outer[i], outer[j], inner[j], inner[i]));
    const ia = inner[i].clone().addScaledVector(n, depth), ja = inner[j].clone().addScaledVector(n, depth);
    parts.push(quad(inner[i], inner[j], ja, ia));
  }
  return parts;
}

/** A point on a four-sided panel from its corners (bilinear: s across from 0 to 1, t up). */
export function bilinear(c: THREE.Vector3[], s: number, t: number): THREE.Vector3 {
  const bottom = c[0].clone().lerp(c[1], s);
  const top = c[3].clone().lerp(c[2], s);
  return bottom.lerp(top, t);
}

/** The best plane through a four-sided opening, as an Aperture (a trapezoid). */
export function quadAperture(c: THREE.Vector3[], outward: THREE.Vector3): Aperture {
  const centre = c.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(0.25);
  const n = c[2].clone().sub(c[0]).cross(c[3].clone().sub(c[1])).normalize();
  if (n.dot(outward) < 0) n.negate();
  const bottomMid = c[0].clone().add(c[1]).multiplyScalar(0.5), topMid = c[3].clone().add(c[2]).multiplyScalar(0.5);
  const v = topMid.clone().sub(bottomMid);
  v.addScaledVector(n, -v.dot(n)).normalize();
  const u = v.clone().cross(n).normalize(); // u × v = n
  const half = (a: THREE.Vector3, b: THREE.Vector3) => Math.abs(b.clone().sub(a).dot(u)) / 2;
  const hb = half(c[0], c[1]), ht = half(c[3], c[2]);
  const h = Math.abs(topMid.clone().sub(bottomMid).dot(v)) / 2;
  return { centre, normal: n, u, v, a: (hb + ht) / 2, b: (ht - hb) / (2 * Math.max(h, 1e-3)), h };
}

// ------------------------------------------------------------------------------------------
// Painted textures (made the first time a cabin is chosen)

type Ctx = CanvasRenderingContext2D;

/** Fine speckle: fabric weave, paint, grain. */
function grain(ctx: Ctx, size: number, seed: number, amount: number, light = 255, dark = 0): void {
  const r = random(seed);
  for (let i = 0; i < amount; i++) {
    const v = r() < 0.5 ? light : dark;
    ctx.fillStyle = `rgba(${v},${v},${v},${0.02 + r() * 0.05})`;
    ctx.fillRect(r() * size, r() * size, 1 + r() * 3, 1 + r() * 1.2);
  }
}

/** A placard: a small white label with lines of "text". */
function placard(ctx: Ctx, x: number, y: number, w: number, h: number, r: () => number, back = '#ece9df', ink = '#2a2a2a'): void {
  ctx.fillStyle = back;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = ink;
  const rows = Math.max(1, Math.floor(h / 9));
  for (let k = 0; k < rows; k++) {
    const len = w * (0.35 + r() * 0.55);
    ctx.fillRect(x + 4, y + 4 + k * 9, len - 8, 3);
  }
}

export interface CabinTextures {
  pad: THREE.Texture;
  padBump: THREE.Texture;
  metal: THREE.Texture;
  metalBump: THREE.Texture;
  dark: THREE.Texture;
  smudge: THREE.Texture;
  mli: THREE.Texture;
}

let shared: CabinTextures | null = null;

/** The textures both cabins use, painted once. */
export function cabinTextures(): CabinTextures {
  if (shared) return shared;
  // Closeout panels: off-white Nomex over foam, quilted in squares, with Velcro patches for
  // stowing things, snaps, a few placards. One repeat is 1 m (1 mm a pixel).
  const padLayout = (ctx: Ctx, s: number, height: boolean) => {
    const r = random(7);
    const pad = s / 4;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const x = i * pad, y = j * pad;
      if (height) {
        const g = ctx.createRadialGradient(x + pad / 2, y + pad / 2, pad * 0.1, x + pad / 2, y + pad / 2, pad * 0.75);
        g.addColorStop(0, '#d0d0d0');
        g.addColorStop(1, '#707070');
        ctx.fillStyle = g;
        ctx.fillRect(x, y, pad, pad);
      }
    }
    // seams
    ctx.strokeStyle = height ? '#202020' : 'rgba(110,104,92,0.55)';
    ctx.lineWidth = height ? 6 : 3;
    for (let k = 0; k <= 4; k++) {
      ctx.beginPath();
      ctx.moveTo(k * pad, 0);
      ctx.lineTo(k * pad, s);
      ctx.moveTo(0, k * pad);
      ctx.lineTo(s, k * pad);
      ctx.stroke();
    }
    if (!height) {
      // stitching beside each seam
      ctx.strokeStyle = 'rgba(120,112,98,0.5)';
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 4]);
      for (let k = 0; k <= 4; k++) for (const off of [-9, 9]) {
        ctx.beginPath();
        ctx.moveTo(k * pad + off, 0);
        ctx.lineTo(k * pad + off, s);
        ctx.moveTo(0, k * pad + off);
        ctx.lineTo(s, k * pad + off);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }
    // Velcro patches (pale grey, fuzzy), snaps and a few placards
    for (let k = 0; k < 9; k++) {
      const w = 30 + r() * 60, h = 20 + r() * 40, x = r() * (s - w), y = r() * (s - h);
      ctx.fillStyle = height ? '#9a9a9a' : `rgba(${150 + r() * 30},${150 + r() * 30},${140 + r() * 30},0.85)`;
      ctx.fillRect(x, y, w, h);
    }
    for (let k = 0; k < 18; k++) {
      const x = r() * s, y = r() * s;
      ctx.fillStyle = height ? '#ffffff' : '#9c9a92';
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (!height) {
      for (let k = 0; k < 5; k++) placard(ctx, r() * (s - 120), r() * (s - 40), 50 + r() * 70, 14 + r() * 26, r);
      // a yellow-and-black caution label, a barcode
      ctx.fillStyle = '#d8b21c';
      ctx.fillRect(s * 0.62, s * 0.18, 70, 22);
      ctx.fillStyle = '#1a1a1a';
      ctx.fillRect(s * 0.62 + 6, s * 0.18 + 8, 58, 5);
      for (let k = 0; k < 26; k++) ctx.fillRect(s * 0.3 + k * 3 + (r() < 0.5 ? 1 : 0), s * 0.82, r() < 0.5 ? 1 : 2, 18);
    }
  };
  const pad = paint(1024, (ctx, s) => {
    ctx.fillStyle = '#dcd8cd';
    ctx.fillRect(0, 0, s, s);
    grain(ctx, s, 3, 26000, 255, 90);
    padLayout(ctx, s, false);
  });
  const padBump = relief(512, 3.2, (ctx, s) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, s, s);
    ctx.save();
    ctx.scale(0.5, 0.5);
    padLayout(ctx, s * 2, true);
    ctx.restore();
  });
  // Machined aluminium: a pale, slightly warm grey with fine tool marks. One repeat is 0.5 m.
  const metal = paint(512, (ctx, s) => {
    ctx.fillStyle = '#b9b9b4';
    ctx.fillRect(0, 0, s, s);
    const r = random(21);
    // fine tool marks: short, faint strokes, not lines across the whole part (they read as wood grain)
    for (let i = 0; i < 900; i++) {
      const y = r() * s, v = 160 + r() * 80, x = r() * s;
      ctx.fillStyle = `rgba(${v},${v},${v},${0.015 + r() * 0.025})`;
      ctx.fillRect(x, y, 20 + r() * 90, 1);
    }
    grain(ctx, s, 5, 6000, 255, 60);
  });
  const metalBump = relief(256, 1.2, (ctx, s) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, s, s);
    const r = random(23);
    for (let i = 0; i < 500; i++) {
      const v = 100 + r() * 60;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, r() * s, s, 1);
    }
  });
  const dark = paint(256, (ctx, s) => {
    ctx.fillStyle = '#2a2b2e';
    ctx.fillRect(0, 0, s, s);
    grain(ctx, s, 9, 4000, 160, 0);
  });
  // Window glass: faint smudges, a few hairline scratches (grey: how much light they catch).
  const smudge = paint(512, (ctx, s) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, s, s);
    const r = random(31);
    for (let i = 0; i < 26; i++) {
      const x = r() * s, y = r() * s, rad = 15 + r() * 60;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, `rgba(255,255,255,${0.05 + r() * 0.1})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 0.6;
    for (let i = 0; i < 30; i++) {
      const x = r() * s, y = r() * s, a = r() * Math.PI, l = 10 + r() * 50;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      ctx.stroke();
    }
  });
  smudge.colorSpace = THREE.NoColorSpace;
  // Beta cloth and insulation outside (the shutters, the payload bay): white with quilting.
  const mli = paint(256, (ctx, s) => {
    ctx.fillStyle = '#e6e4dc';
    ctx.fillRect(0, 0, s, s);
    grain(ctx, s, 41, 5000, 255, 120);
    ctx.strokeStyle = 'rgba(120,118,110,0.5)';
    ctx.lineWidth = 2;
    for (let k = 0; k <= 4; k++) {
      ctx.beginPath();
      ctx.moveTo(0, (k * s) / 4);
      ctx.lineTo(s, (k * s) / 4);
      ctx.stroke();
    }
  });
  shared = { pad, padBump, metal, metalBump, dark, smudge, mli };
  return shared;
}

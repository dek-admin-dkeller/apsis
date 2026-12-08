/**
 * The Earth's air and clouds as seen from low orbit, over the sharp ground pictures, while
 * riding along.
 *
 * Why it is needed. Close to the Earth the map tiles (tiles.ts) cover the globe completely, and
 * the globe is where the clouds, the haze and the blue of the air live: from the Space Station
 * the ground was a cloudless, airless photograph, darker than the real thing. This layer puts
 * them back, only while riding along below 1,500 km (every other view is untouched):
 *
 *   - clouds: the globe's own cloud map (10 km to a pixel) gives where they are; three scales of
 *     3D noise anchored to the clouds (25 km down to 1 km, each faded out before it is smaller
 *     than a pixel) turn its soft greys into clouds with crisp edges, broken fields of small
 *     clouds where the cover is partial, and thin veils. Lit by the Sun, reddened at the
 *     terminator, nearly black at night (the city lights beneath them are hidden).
 *   - cloud shadows: each spot of ground is darkened by the cloud between it and the Sun, a few
 *     kilometres away when the Sun is low.
 *   - the air: blue light scattered towards the eye along the line of sight (more of it the
 *     longer the path, so the ground blues and fades towards the horizon into a bright limb),
 *     lit by the Sun where it reaches the air (orange near the terminator), stronger looking
 *     towards the Sun; the ground and clouds seen through it lose a little contrast.
 *
 * It is one spherical cap, 9 km above the ground (just above the tiles), centred under the
 * camera and reaching a little past the horizon; one draw, about 37,000 triangles, blended over
 * the ground as "premultiplied": what it adds, and how much of the ground still shows through.
 */

import * as THREE from 'three';
import { EARTH_RADIUS } from './scene.ts';

const SHELL = EARTH_RADIUS + 0.009; // 9 km up
const RINGS = 96;
const SEGMENTS = 192;
const MAX_ALTITUDE = 1.5; // scene units (1,500 km): above this the globe's own clouds and haze show through the tiles

const vertexShader = /* glsl */ `
  uniform mat3 uBasis;   // the cap's axis (local +Y) towards the point under the camera, in the Earth's frame
  uniform float uCap;    // the cap's angular radius, radians
  varying vec3 vE;       // the point, in the Earth's own (turning) frame
  void main() {
    float a = position.x * uCap;
    vec3 local = vec3(sin(a) * cos(position.y), cos(a), sin(a) * sin(position.y));
    vE = uBasis * local * ${SHELL.toFixed(6)};
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vE, 1.0);
  }`;

const fragmentShader = /* glsl */ `
  precision highp sampler3D;
  uniform sampler2D uClouds;
  uniform float uHasClouds;
  uniform float uCloudShift;
  uniform float uCloudsOn;
  uniform float uCloudFade;
  uniform sampler3D uNoise;
  uniform vec3 uEyeE;    // the camera, Earth frame (scene units)
  uniform vec3 uSunE;    // towards the Sun, Earth frame
  uniform float uOn;     // fades the layer in and out
  varying vec3 vE;

  const float TAU = 6.2831853;
  const float PI = 3.1415927;
  const vec3 TAU_R = vec3(0.05, 0.10, 0.23);     // optical depth straight up of the air itself (Rayleigh), red/green/blue
  const float TAU_M = 0.028;                        // … and of a little haze (aerosol)
  const vec3 TAU_AIR = TAU_R + TAU_M;
  const float CLOUD_KM = 5.0;                      // height of the clouds' shadow-casting tops

  // Cloud cover in a direction from the Earth's centre (the globe's map), with the derivatives
  // taken by hand across the map's seam so that no line of blurred pixels runs along it.
  float cover(vec3 n, vec2 dx, vec2 dy) {
    vec2 uv = vec2(0.5 + atan(-n.z, n.x) / TAU, 0.5 + asin(clamp(n.y, -1.0, 1.0)) / PI) - vec2(uCloudShift, 0.0);
    return textureGrad(uClouds, uv, dx, dy).r;
  }

  // Clouds at a spot: the map's cover made into clouds with edges by noise that drifts with them.
  // fp: the ground one pixel covers, km. Returns (opacity, thickness).
  vec2 clouds(vec3 n, vec2 dx, vec2 dy, float fp) {
    float c = cover(n, dx, dy);
    float a = uCloudShift * TAU;
    vec3 m = vec3(n.x * cos(a) - n.z * sin(a), n.y, n.z * cos(a) + n.x * sin(a));
    vec3 p = m * 6371.0; // km, fixed to the clouds
    // Each scale fades away before its features shrink below a couple of pixels (no shimmer).
    float v2 = smoothstep(1.5, 4.0, 7.0 / fp);
    float v3 = smoothstep(1.5, 4.0, 2.0 / fp);
    float v4 = smoothstep(1.5, 4.0, 0.6 / fp);
    float d = (texture(uNoise, p / 420.0).r - 0.5) * 0.62;
    d += (texture(uNoise, p.yzx / 118.0 + 0.37).r - 0.5) * 0.42 * v2;
    d += (texture(uNoise, p.zxy / 33.0 + 0.71).r - 0.5) * 0.30 * v3;
    d += (texture(uNoise, p / 9.0 + 0.13).r - 0.5) * 0.20 * v4;
    float x = c + d * (0.35 + 1.3 * c * (1.0 - c)) - 0.04;
    // Edges thin out over a kilometre or two (a couple of pixels from the Station) rather than
    // ending like paper, but no softer: soft edges read as a blurred picture; thick cloud is opaque.
    float edge = 0.05 + 0.25 * fp / 40.0;
    float solid = smoothstep(0.5 - edge, 0.5 + edge * 1.6, x);
    float veil = c * c * 0.30;                     // thin high cloud, everywhere there is some cover
    return vec2(max(solid, veil), clamp((x - 0.5) * 2.0, 0.0, 1.0));
  }

  // Air mass along a line at cos(zenith) mu, out through the whole atmosphere (a round Earth's, so
  // not infinite at the horizon).
  float airMass(float mu) {
    return 1.0 / (max(mu, 0.0) + 0.025 * exp(-11.0 * max(mu, 0.0)));
  }

  void main() {
    vec3 N = normalize(vE);
    vec3 toEye = uEyeE - vE;
    float dist = length(toEye);
    vec3 V = toEye / dist;
    float muV = dot(N, V);
    float muS = dot(N, uSunE);
    float fp = max(length(fwidth(vE)) * 1000.0, 0.02); // km a pixel here

    // ---- Clouds and the shadows they throw.
    vec2 base = vec2(0.5 + atan(-N.z, N.x) / TAU, 0.5 + asin(clamp(N.y, -1.0, 1.0)) / PI);
    vec2 dx = dFdx(base), dy = dFdy(base);
    dx.x -= floor(dx.x + 0.5);
    dy.x -= floor(dy.x + 0.5);
    vec2 cloud = vec2(0.0);
    float shadow = 0.0;
    float clouded = uHasClouds * uCloudsOn * uCloudFade;
    if (clouded > 0.001) {
      cloud = clouds(N, dx, dy, fp);
      if (muS > -0.05) {
        // the cloud between this spot and the Sun: up the slope towards it by the cloud's height
        vec3 towards = uSunE - N * muS;
        float reach = min(CLOUD_KM * sqrt(max(1.0 - muS * muS, 0.0)) / max(muS, 0.12), 40.0) / 6371.0;
        vec3 Ns = normalize(N + towards * (reach / max(length(towards), 1e-4)));
        shadow = clouds(Ns, dx, dy, fp).x;
      }
      cloud.x *= clouded;
      shadow *= clouded;
    }

    // ---- Sunlight reaching this spot of air and cloud tops, reddened by the air it came through.
    vec3 sunAtGround = exp(-TAU_AIR * airMass(muS)) * smoothstep(-0.02, 0.06, muS);
    vec3 sunAtTops = exp(-TAU_AIR * 0.55 * airMass(muS + 0.025)) * smoothstep(-0.045, 0.05, muS);
    vec3 sunInAir = exp(-TAU_AIR * 0.5 * airMass(muS + 0.06)) * smoothstep(-0.16, 0.04, muS);

    // ---- The air between the ground and the eye: sunlight scattered towards the eye on the way
    // (single scattering in a layer of air, as in any textbook of radiative transfer, with a
    // third more for light scattered more than once). It is faint looking straight down with
    // the Sun low (little light falls on each column of air), bright towards the horizon.
    float m = airMass(muV);
    float ms = airMass(muS);
    vec3 T = exp(-TAU_AIR * m);                       // what of the ground still comes through
    float cosScatter = dot(-uSunE, V);                // the turn from the Sun's light to the line towards the eye (−1: straight back)
    float rayleigh = 0.75 * (1.0 + cosScatter * cosScatter);
    float g = 0.72;
    float mie = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * cosScatter, 1.5);
    vec3 phase = (TAU_R * rayleigh + TAU_M * mie) / TAU_AIR;
    // 1.1 is a white ground under a Sun straight overhead in this scene's light (globe.ts); 1.35 the multiple scattering.
    vec3 scatterColour = 1.1 * 1.35 * phase / 4.0 * (m / (m + ms));
    vec3 air = sunInAir * scatterColour * (1.0 - exp(-TAU_AIR * (m + ms)));
    // Looking down, half of it: under a low Sun the air's blue was as bright as the dim ground and
    // hid it (a flat teal through the Cupola). The bright limb towards the horizon stays whole.
    air *= mix(0.5, 1.0, 1.0 - smoothstep(0.25, 0.7, muV));
    // the air above the clouds is thinner: they keep more of their brightness
    vec3 Tc = exp(-TAU_AIR * m * 0.5);
    vec3 airAbove = sunInAir * scatterColour * (1.0 - exp(-TAU_AIR * 0.5 * (m + ms)));

    // ---- Cloud tops: white in the Sun, brighter where thick, a hint of shade on the side away
    // from it; and the lumps of the tops, lit on the side towards the Sun and shaded on the
    // other (two looks at fine noise a little apart along the way to the Sun).
    float lumps = 0.0;
    if (cloud.x > 0.01 && fp < 3.0) {
      float a = uCloudShift * TAU;
      vec3 p = vec3(N.x * cos(a) - N.z * sin(a), N.y, N.z * cos(a) + N.x * sin(a)) * 6371.0;
      vec3 sunT = normalize(uSunE - N * muS + 1e-5);
      float here = texture(uNoise, p / 6.0 + 0.29).r;
      float towards = texture(uNoise, (p + sunT * 0.9) / 6.0 + 0.29).r;
      lumps = clamp((towards - here) * 2.4, -0.35, 0.35) * (1.0 - smoothstep(1.0, 3.0, fp)) * smoothstep(0.0, 0.3, muS + 0.1);
      lumps += (here - 0.5) * 0.22 * (1.0 - smoothstep(1.0, 3.0, fp));
    }
    float shade = 0.80 + 0.22 * cloud.y - 0.18 * clamp(shadow - cloud.x, 0.0, 1.0) + lumps;
    // Cloud tops scatter light out of their depth, not only off a surface: under a low Sun they stay
    // brighter than a flat field would (a gentler curve than the cosine).
    vec3 top = vec3(0.97, 0.98, 1.0) * shade * (0.04 + 1.01 * pow(max(muS + 0.03, 0.0), 0.75)) * sunAtTops + vec3(0.003, 0.0035, 0.005);

    // ---- White balance, as a camera on the Station sets it: for the sunlight where the Station is.
    // Without it every cloud under an afternoon Sun was tan and the air's blue a murky teal. It is
    // set no further than for a Sun 17° up, so the reds of the terminator stay red.
    float muEye = dot(normalize(uEyeE), uSunE);
    vec3 eyeSun = exp(-TAU_AIR * 0.55 * airMass(max(muEye, 0.3) + 0.025));
    vec3 balance = dot(eyeSun, vec3(0.2126, 0.7152, 0.0722)) / eyeSun;
    top *= balance;
    air *= balance;
    airAbove *= balance;

    // ---- Put together over the ground (premultiplied): rgb is added, (1 − alpha) of the ground stays.
    float throughGround = dot(T, vec3(0.3, 0.45, 0.25));   // one number for the ground's dimming
    float shaded = 1.0 - 0.62 * shadow * smoothstep(-0.02, 0.1, muS);
    vec3 rgb = top * cloud.x * dot(Tc, vec3(0.3, 0.45, 0.25)) + mix(air, airAbove, cloud.x);
    float alpha = 1.0 - (1.0 - cloud.x) * throughGround * shaded;
    // fade the outer edge of the cap away (it is past the horizon), and the whole layer in and out
    gl_FragColor = vec4(rgb, alpha) * uOn * step(0.0, muV + 0.02);
  }`;

/** Smooth, tiling 3D noise, 64³ (two octaves of a smoothly blended random lattice), in one channel. */
function noiseTexture(): THREE.Data3DTexture {
  const size = 64;
  const data = new Uint8Array(size * size * size);
  let seed = 1234567;
  const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const lattice = (cells: number) => {
    const v = new Float32Array(cells * cells * cells);
    for (let i = 0; i < v.length; i++) v[i] = rand();
    return v;
  };
  const octaves = [{ cells: 8, weight: 0.62, v: lattice(8) }, { cells: 16, weight: 0.38, v: lattice(16) }];
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  for (let z = 0; z < size; z++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let sum = 0;
    for (const o of octaves) {
      const s = o.cells / size;
      const fx = x * s, fy = y * s, fz = z * s;
      const ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz);
      const tx = fade(fx - ix), ty = fade(fy - iy), tz = fade(fz - iz);
      const at = (i: number, j: number, k: number) => o.v[((k % o.cells) * o.cells + (j % o.cells)) * o.cells + (i % o.cells)];
      const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
      const c00 = lerp(at(ix, iy, iz), at(ix + 1, iy, iz), tx), c10 = lerp(at(ix, iy + 1, iz), at(ix + 1, iy + 1, iz), tx);
      const c01 = lerp(at(ix, iy, iz + 1), at(ix + 1, iy, iz + 1), tx), c11 = lerp(at(ix, iy + 1, iz + 1), at(ix + 1, iy + 1, iz + 1), tx);
      sum += o.weight * lerp(lerp(c00, c10, ty), lerp(c01, c11, ty), tz);
    }
    // stretch the contrast: the sum of smooth noise bunches round the middle
    data[(z * size + y) * size + x] = Math.max(0, Math.min(255, Math.round((0.5 + (sum - 0.5) * 1.9) * 255)));
  }
  const texture = new THREE.Data3DTexture(data, size, size, size);
  texture.format = THREE.RedFormat;
  texture.type = THREE.UnsignedByteType;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

function capGeometry(): THREE.BufferGeometry {
  // (x: share of the cap's radius, y: azimuth). Rings closer together towards the rim, where the
  // horizon is seen edge-on.
  const positions: number[] = [];
  for (let i = 0; i <= RINGS; i++) {
    const t = i / RINGS;
    const f = 1 - (1 - t) * (1 - t) * 0.5 - (1 - t) * 0.5; // = t·(1.5 − 0.5t): denser at the rim
    for (let j = 0; j <= SEGMENTS; j++) positions.push(f, (j / SEGMENTS) * Math.PI * 2, 0);
  }
  const index: number[] = [];
  const row = SEGMENTS + 1;
  for (let i = 0; i < RINGS; i++) for (let j = 0; j < SEGMENTS; j++) {
    const a = i * row + j, b = a + 1, c = a + row, d = c + 1;
    // wound anticlockwise seen from outside the sphere (checked: the face normals point outwards)
    index.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  return g;
}

export class OrbitAir {
  readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;
  private readonly earth: THREE.Object3D;
  private on = 0;

  /** `earth` is the globe's turning node, whose material holds the cloud map (globe.ts). */
  constructor(earth: THREE.Object3D) {
    this.earth = earth;
    const globeUniforms = ((earth as THREE.Mesh).material as THREE.ShaderMaterial).uniforms;
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uBasis: { value: new THREE.Matrix3() },
        uCap: { value: 0.4 },
        uEyeE: { value: new THREE.Vector3() },
        uSunE: { value: new THREE.Vector3(1, 0, 0) },
        uOn: { value: 0 },
        uNoise: { value: null },
        // the globe's own: the same clouds, drifting the same way, switched off with them
        uClouds: globeUniforms.uClouds,
        uHasClouds: globeUniforms.uHasClouds,
        uCloudShift: globeUniforms.uCloudShift,
        uCloudsOn: globeUniforms.uCloudsOn,
        uCloudFade: globeUniforms.uCloudFade,
      },
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
    });
    this.mesh = new THREE.Mesh(capGeometry(), this.material);
    this.mesh.frustumCulled = false; // the vertex shader places it
    this.mesh.renderOrder = -5.5; // after the ground tiles (−6 + zoom/100), before everything drawn over the Earth
    this.mesh.visible = false;
    this.mesh.name = 'orbit air';
    earth.add(this.mesh);
  }

  /** How far the layer is faded in (0 … 1): the ground tiles' glint and city lights follow it (tiles.ts, setOrbit). */
  get amount(): number {
    return this.on;
  }

  /**
   * Every frame. `riding`: a ride-along is on (the layer fades in below 1,500 km). `camera` and
   * `sun` in the scene's axes.
   */
  update(riding: boolean, camera: THREE.Vector3, sun: THREE.Vector3, dt: number): void {
    const eye = this.earth.worldToLocal(camera.clone());
    const altitude = eye.length() - EARTH_RADIUS;
    const want = riding && altitude > 0.05 && altitude < MAX_ALTITUDE ? 1 - THREE.MathUtils.smoothstep(altitude, MAX_ALTITUDE * 0.8, MAX_ALTITUDE) : 0;
    this.on += (want - this.on) * Math.min(1, dt * 3);
    if (want === 0 && this.on < 0.01) this.on = 0;
    this.mesh.visible = this.on > 0;
    if (!this.mesh.visible) return;
    const u = this.material.uniforms;
    if (!u.uNoise.value) u.uNoise.value = noiseTexture();
    u.uOn.value = this.on;
    u.uEyeE.value.copy(eye);
    const toEarth = this.earth.getWorldQuaternion(new THREE.Quaternion()).invert();
    u.uSunE.value.copy(sun).applyQuaternion(toEarth).normalize();
    // The cap: centred under the camera, out to a little past the horizon of the shell's sphere.
    const axis = eye.clone().normalize();
    const side = new THREE.Vector3(0, 1, 0).cross(axis);
    if (side.lengthSq() < 1e-8) side.set(1, 0, 0);
    side.normalize();
    const other = new THREE.Vector3().crossVectors(side, axis);
    (u.uBasis.value as THREE.Matrix3).set(side.x, axis.x, other.x, side.y, axis.y, other.y, side.z, axis.z, other.z);
    u.uCap.value = Math.acos(Math.min(1, SHELL / eye.length())) + 0.03;
  }
}

/**
 * The views beyond Earth orbit: one body at a time ("a place"), and the whole solar system.
 *
 * The tracker's own scene is built around the Earth and 19,000 satellites, and none of it
 * (the globe shader, the point cloud, the hash grid) means anything at Mars. So these are
 * separate, much simpler scenes drawn through the same renderer and bloom (SceneKit.show):
 *
 *   a place            The body sits at the origin, always 6.371 scene units in radius — the
 *                      size the Earth has in the tracker — so the camera, its limits and the
 *                      close-up ground behave the same at every world. Everything round it is at
 *                      TRUE scale: moons at their real distances and sizes, spacecraft on their
 *                      real orbits, the parent planet hanging in a moon's sky.
 *   the solar system   TRUE scale too (space/mapScale.ts holds the geometry and says why): one
 *                      scene unit is 1,000 km, distance from the Sun is not squeezed, every body
 *                      has its true radius and place, every orbit line is the ephemeris itself.
 *                      It used to be a schematic (distance squeezed by a logarithm, bodies at
 *                      made-up sizes, moons "beside" their planets); an astronomy professor's
 *                      review (6 Dec 2026) asked for the real proportions.
 *
 * Two things follow from true scale, and most of what is particular to the solar system here
 * is one or the other:
 *
 *   NOTHING IS BIG ENOUGH TO SEE. From any view that holds two planets, both are far smaller
 *   than a pixel. So every body and craft whose disc is under ten pixels gets a MARKER of a
 *   fixed size on screen, which fades into the real disc as that grows. A body's marker is a
 *   small PICTURE of it: a little globe with the body's own map, lit by the Sun from the true
 *   direction (so its phase shows) and turned as the body is, Saturn's with its rings; the same
 *   size for every planet and smaller for a moon or dwarf planet, because it is a symbol and
 *   not a claim about size. (Until 1.0.3 it was a dot of the planet's colour.) A craft's is an
 *   amber dot. The marker and the name under it are what is seen and clicked; no body is ever
 *   drawn larger than it is (unless the visitor asks: Layers → "Enlarge bodies", every name
 *   then saying "×300"). Names give way to each other by rank (Sun, planets, craft and dwarf
 *   planets, moons, small bodies), a moon appears only once it is 20 px clear of its planet,
 *   and a click that misses everything goes to the nearest marker within reach (pick). Bodies
 *   start on small copies of their maps; one the camera comes close to is given its full map,
 *   and the small one again when the camera has left it (survey).
 *
 *   THE NUMBERS ARE TOO BIG FOR THE GRAPHICS CARD. Neptune is 4.5 million scene units from the
 *   Sun and one of its moons a fifth of a unit across; 32-bit numbers hold seven digits. So
 *   every position is worked out in JavaScript's 64 bits from the Sun (`Item.at`) and handed to
 *   the graphics card measured from a FLOATING ORIGIN (`origin`), which is kept on the point
 *   the camera looks at: what the camera is near always has small coordinates (`Item.pos`).
 *   Orbit lines are stored from a point of their own beside their body. Depth is the ordinary
 *   24-bit buffer with both planes set each frame from what is in the picture (`tuneDepth`):
 *   the near plane a tenth of the way to the nearest surface, the far plane just beyond the
 *   farthest thing.
 *
 * Both are lists of "items" (a body or a craft with a position this frame), so name tags,
 * picking, following and the 3D model of a selected craft are written once. ui/places.ts keeps
 * one view of each kind and moves between them (and the tracker).
 *
 * MOVING BETWEEN SCENES WITHOUT A CUT. A body looks the same in a place and on the solar
 * system (same shader, same map, same sunlight, same turn), and the stars behind are the
 * same stars. So if two scenes are drawn with the camera in the same position RELATIVE TO THE
 * BODY — same direction among the stars, same distance in body radii, same tilt — they show
 * the same picture apart from what surrounds the body, and a short dissolve from one to the
 * other (SceneKit.blend) reads as "the satellites faded away", not as a change of scene.
 * `pose()` reports that relative position and `update(…, slave)` holds a view to one.
 *
 * Positions come from src/space (ICRF kilometres) and are turned into a view's axes by
 * toWorld(): ICRF (x, y, z) → (x, z, −y) ("star axes", the tracker's own), then rotated by
 * `frame` so that the place's north pole (on the map, the pole of the planets' common plane)
 * points up the screen.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { isModelKind, type ModelKind } from '../../data/describe.ts';
import { BODIES, BODY_LIST } from '../../space/bodies.ts';
import { craftPeriodMs, craftPosition } from '../../space/deep.ts';
import { bodyAxes, bodyPosition, bodyRelative } from '../../space/ephem.ts';
import { IMAGERY, UNSEEN } from '../../space/imagery.ts';
import { drawnOffsetKm, drawnPositionKm, MAP_UNITS_PER_KM, NEAR_SHARE, orbitGoodMs, orbitJoin, orbitLine, orbitStretch, sizeFactor, THREAD_STEPS, threadReach, zoomPath, type OrbitLine } from '../../space/mapScale.ts';
import { loadRovers, onRoversRefresh, roverPath } from '../../space/rovers.ts';
import type { Body, BodyId, Craft, Vec } from '../../space/types.ts';
import { easeIn, easeOut } from '../cameraRig.ts';
import { buildModel, MODEL_REACH, modelBase } from '../satModels.ts';
import { measure, nameSize } from '../nameSize.ts';
import { GroundTiles } from '../tiles.ts';
import { GUIDE_LAYER, type OtherView, type SceneKit } from '../scene.ts';
import type { DomeLabel, DomeSolid } from '../dome.ts';
import { addRing, createBody, glowTexture, lookOf, MAX_OCCLUDERS, type BodyMesh } from './bodyMesh.ts';

export type Where = { kind: 'system' } | { kind: 'place'; body: BodyId };
export type Target = { kind: 'body'; body: Body } | { kind: 'craft'; craft: Craft };
export const targetKey = (target: Target): string => (target.kind === 'body' ? `body:${target.body.id}` : `craft:${target.craft.id}`);

/**
 * Where a camera is relative to a body, in a form any scene can reproduce: its position from
 * the body's centre in body radii, and its orientation, both in star axes.
 */
export interface Pose {
  rel: THREE.Vector3;
  quat: THREE.Quaternion;
}

/** What is drawn besides the bodies themselves: the Layers switches that apply away from the tracker. */
export interface SpaceOptions {
  /** The paths of planets and moons. */
  orbits: boolean;
  /** The paths of spacecraft (other than the one being looked at, which has its own switch). */
  craftOrbits: boolean;
  /** Names over the picture. */
  names: boolean;
  /** Spacecraft at all. */
  craft: boolean;
  /** Moons (other than the one being visited or looked at). */
  moons: boolean;
  /** On the solar system: name every craft and draw every path, not only the well-known ones. */
  allCraft: boolean;
  /** Historic landing sites. */
  sites: boolean;
  /** The paths the rovers have driven (public/data/rovers.json). */
  roverPaths: boolean;
  /** Names of the constellations. */
  skyNames: boolean;
  /** On the solar system: bodies drawn many times their size ("not to scale"; space/mapScale.ts). */
  enlarged: boolean;
  /** A body too small to see is marked by a tiny lit picture of it; false: by a plain dot in its colour (Layers → "Planet pictures"). */
  pictures: boolean;
  /** For the craft being looked at: its orbit, its path over the ground, the ground that can see it, its 3D model. */
  selOrbit: boolean;
  selTrack: boolean;
  selFootprint: boolean;
  selModel: boolean;
}

export interface SpaceHost {
  /** The element the name tags are put in (it covers the canvas). */
  tags: HTMLElement;
  /** A body or craft was chosen with a click or a tap (null = empty space). */
  onPick(target: Target | null): void;
  /** …or asked for outright (a second click, zooming all the way in): go there. */
  onOpen(target: Target): void;
  /** The visitor zoomed out as far as this view goes and kept going. */
  onOut(): void;
  /** The pointer is over something that can be clicked (null: over nothing), at screen x, y. */
  onHover(target: Target | null, x: number, y: number): void;
  /** The pointer moved between two hover tests: keep the card with it (cheap; every event). */
  onHoverMove(x: number, y: number): void;
  /** The constellation figures: name and direction among the stars (star axes). */
  figures(): { name: string; direction: THREE.Vector3 }[];
  isPhone(): boolean;
  /** Turn slowly round the body while nothing is being touched (the tracker's own setting). */
  drift(): boolean;
  /** The tracker's globe's night-lights texture, once it is in (render/globe.ts; null: it failed): borrowed, never freed here. */
  earthNight(): Promise<THREE.Texture | null>;
  /** The tracker's globe's day map: `use` now and at each change, before the old one is freed (Globe.followDay). Borrowed, never freed here. */
  earthDay(use: (texture: THREE.Texture | null) => void): void;
  /** Would a name in this box (screen pixels) lie over the interface? (ui/keepClear.ts) */
  underInterface(left: number, top: number, right: number, bottom: number): boolean;
}

export const R = 6.371; // radius of a place's body, scene units (the Earth's in the tracker)
const AU = 149597870.7;
const SUN_RADIUS_KM = 695700;
const UP = new THREE.Vector3(0, 1, 0);
const ORIGIN = new THREE.Vector3();
const DAY = 86400000;
/** A rover's driven path: the warm amber of a craft's dot, and lighter for the rover being looked at. */
const ROVER_PATH = 0xffc56e;
const ROVER_PATH_CHOSEN = 0xffe2b0;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// ---- the solar system's scale ----------------------------------------------------------------
//
// True scale: 1 scene unit = 1,000 km (space/mapScale.ts). These are the few numbers the view
// itself adds: how far out the camera may go, and the sizes ON SCREEN (pixels) at which a
// marker stands in for a body, a moon is let into the picture, and a click still counts.
const MAP_AU = AU * MAP_UNITS_PER_KM;
/** As far out as the camera goes on the solar system: Voyager 1 is 170 AU away and still leaving. */
const MAP_EXTENT = 500 * MAP_AU;
/** What the standing views take in: out to Neptune (Pluto's long orbit runs over the edge), and out to Mars. */
const MAP_WHOLE = 32 * MAP_AU, MAP_INNER = 1.75 * MAP_AU;
/** A craft the map does not name is named once the camera is this near it. */
const QUIET_NEAR = 1 * MAP_AU;
/** Below this radius on screen a body's own disc is too small to see or hit: its marker shows instead (fading in from 6 px). */
const STAND_IN_PX = 10;
/**
 * A body's marker is a little globe this many pixels ACROSS: a planet's, and a moon's or dwarf
 * planet's. One size for every planet, about the dot it replaced: a marker is a symbol, and
 * eight sizes would read as the planets' proportions, which they could not be. Under the
 * pointer (and for the one being looked at) a globe grows by a quarter and a craft's dot by
 * half; nothing glows and nothing is ringed (the owner's rule).
 */
const GLOBE_PX = 11, MOON_PX = 7;
const GLOBE_GROW = 0.25, DOT_GROW = 0.5;
/**
 * On the solar system a body starts on the 256-pixel copy of its map, which goes blurry once
 * its true disc is about 100 px across. So once the disc's RADIUS on screen passes the first
 * figure the body is given its full map (sharpen), and the small one again when it has shrunk
 * to the second and a little time has passed (soften), so that only the few bodies the camera
 * is near hold a full map.
 */
const SHARP_PX = 50, SOFT_PX = 22, SHARP_HOLD_MS = 20000;
/** A moon's marker and name appear once it is this far from its planet on screen; its orbit line once the orbit is this wide. */
const MOON_CLEAR_PX = 20;
/** A tap: the pointer moved no further than this, and was down no longer. */
const TAP_PX = 5, TAP_MS = 500;
/** A click that misses every name and marker goes to the nearest one within this many pixels (a mouse, a finger). */
const REACH_PX = 25, REACH_TOUCH_PX = 32;
/**
 * …"nearest" counted in pixels plus this, by rank (0 the Sun, 1 planets, 2 craft and dwarf
 * planets, 3 moons, 4 small bodies): between a planet and its moon a few pixels apart, the
 * planet is the easier to get. Stellarium's scheme.
 */
const RANK_PX = [0, 0, 3, 8, 12];
/** How many more points an orbit line has than samples: the body's own, and THREAD_STEPS either side of it (threadOrbit). */
const THREADED = 2 * THREAD_STEPS + 1;
/** One wheel step changes the camera's height above what it looks at by this power of two (smoothed in moveCamera). */
const ZOOM_STEP = 0.05;
/** In a place, the ordinary whole-body view (further back on a phone, whose screen is narrow). */
export const PLACE_REST = 1 / 4.4;
export const PLACE_REST_PHONE = 1 / 8.5;
/**
 * The craft named on the whole solar system. There are two dozen out between the planets, most
 * of them dead and circling the Sun near the Earth's orbit; named and ringed all at once they
 * bury the inner planets. The rest are dots until the camera comes near or one is chosen.
 */
/** …and of those, the ones whose path is drawn on the whole picture: the five leaving for good. */
const LEAVING = new Set(['voyager-1', 'voyager-2', 'new-horizons', 'pioneer-10', 'pioneer-11']);
const HEADLINE = new Set(['voyager-1', 'voyager-2', 'new-horizons', 'pioneer-10', 'pioneer-11', 'parker', 'europa-clipper', 'juice', 'lucy', 'psyche', 'bepicolombo']);

// ---- maps shared by every view ---------------------------------------------------------------
//
// A body's map is the same picture in a place and on the solar-system map, and the dissolve
// between the two depends on both having it at the same moment, so the maps are kept in one
// table for all views: address → texture, most recently used last. Phones have little
// graphics memory, so beyond a limit the oldest map that nothing is showing is freed.
const MAPS = new Map<string, THREE.Texture>();
const WAITING = new Map<string, ((texture: THREE.Texture | null) => void)[]>();
const VIEWS: SpaceView[] = [];
/**
 * The Earth's night lights are not in MAPS: they are the tracker's globe's own texture (a
 * 4096-pixel map, 43 MB on the graphics card), borrowed once it has arrived and kept here so
 * that a view built later has it at once (undefined: not yet known; null: it failed to load).
 * Nothing here may free it.
 */
let EARTH_NIGHT: THREE.Texture | null | undefined;
/**
 * Nor is the Earth's DAY map: it is the globe's own too (2048 pixels at first, then on a
 * computer the 4096 one it swaps in and keeps), followed through that swap (`Globe.followDay`,
 * `SpaceView.earthDay`). Each view used to load a 2048 copy of its own (11 MB on the graphics
 * card) and on High the 4096 one a second time (43 MB) while the globe held it. undefined: not
 * asked for yet; null: the globe has none (then the view loads its own, as for any world).
 * DAY_SENT holds the ones already handed to the graphics card, so a view rebuilt on screen wears
 * the map at once rather than after an idle moment. Nothing here may free them.
 */
let EARTH_DAY: THREE.Texture | null | undefined;
const DAY_SENT = new WeakSet<THREE.Texture>();
/**
 * Fill in the parts of a world no camera has seen (Settings → "Fill in unseen ground"): such a
 * map is asked for as "<file>?guess" and goes through worker/unseen.worker.ts once it is decoded.
 */
let GUESS = true;
const GUESS_TAG = '?guess';
const guessed = (id: BodyId, address: string): string => (GUESS && UNSEEN[id] ? address + GUESS_TAG : address);
let guessWorker: Worker | null = null;
let guessId = 0;
const guessWaiting = new Map<number, (bitmap: ImageBitmap) => void>();
/** The map with its unseen parts filled in, worked out off the main thread (the map as it is where that cannot be done). */
function fillUnseen(bitmap: ImageBitmap): Promise<ImageBitmap> {
  if (typeof OffscreenCanvas === 'undefined') return Promise.resolve(bitmap);
  try {
    if (!guessWorker) {
      guessWorker = new Worker(new URL('../../worker/unseen.worker.ts', import.meta.url), { type: 'module' });
      guessWorker.onmessage = (event: MessageEvent<{ id: number; bitmap: ImageBitmap }>) => {
        guessWaiting.get(event.data.id)?.(event.data.bitmap);
        guessWaiting.delete(event.data.id);
      };
    }
  } catch {
    return Promise.resolve(bitmap);
  }
  const id = ++guessId;
  return new Promise((resolve) => {
    guessWaiting.set(id, resolve);
    guessWorker!.postMessage({ id, bitmap }, [bitmap]);
  });
}
let WARM: THREE.WebGLRenderTarget | null = null; // the tiny buffer views are drawn into ahead of time (see prewarm)
/** Run something when the browser next has a moment (or soon, where it cannot say). */
const idle = (run: () => void): void => {
  const ask = (window as unknown as { requestIdleCallback?: (run: () => void, options?: { timeout: number }) => number }).requestIdleCallback;
  if (ask) ask(run, { timeout: 600 });
  else setTimeout(run, 60);
};
/**
 * Has a line been drawn by a renderer other than this window's (the planetarium dome's window,
 * render/dome.ts, when it shows orbit lines)? Each renderer keeps its own copy of a buffer, and
 * three.js clears the ranges to send as soon as ONE of them has sent them: the other would then
 * get only a later frame's part and keep stale points. So from then on whole buffers are sent.
 */
let SHARED = false;
/**
 * Say that values `start` … `start + count` of a buffer have changed, so that only that part of
 * it is sent to the graphics card at the next draw (a planet's orbit line is hundreds of points,
 * and a frame moves only the few threaded through the planet: threadOrbit). Ranges ADD UP until
 * three.js has sent them, and it clears them then: a part changed earlier in the same frame, or
 * the whole buffer, is never left out. A range already covered is not added again, so a line
 * that is not drawn for a while does not pile them up.
 */
function changed(attribute: THREE.BufferAttribute, start: number, count: number): void {
  if (SHARED) {
    attribute.clearUpdateRanges(); // (no ranges: the whole buffer)
    attribute.needsUpdate = true;
    return;
  }
  const ranges = attribute.updateRanges;
  if (!ranges.some((range) => range.start <= start && range.start + range.count >= start + count)) {
    if (start === 0 && count >= attribute.array.length) attribute.clearUpdateRanges(); // (the whole buffer covers any part)
    attribute.addUpdateRange(start, count);
  }
  attribute.needsUpdate = true;
}

// ---- the markers' pictures -------------------------------------------------------------------
//
// A body's marker is a little globe with the body's own map on it (buildMarks). All the markers
// are one draw call, so their maps are one texture: an ATLAS, each body's small map copied into
// a cell of 64 × 32 pixels (a marker is a dozen pixels across: more would only shimmer). The
// atlas has no smaller copies of itself (mipmaps would mix neighbouring cells), and each cell has
// a gutter that repeats the map's far edge, so that the join at longitude 180° reads across it.
// One atlas for every view, painted as the small maps arrive.
const CELL_W = 64, CELL_H = 32, CELL_PAD = 2, ATLAS_COLS = 8;
const ATLAS_IDS = BODY_LIST.filter((body) => IMAGERY[body.id]).map((body) => body.id);
const ATLAS_ROWS = Math.ceil(ATLAS_IDS.length / ATLAS_COLS);
const ATLAS_W = ATLAS_COLS * (CELL_W + 2 * CELL_PAD), ATLAS_H = ATLAS_ROWS * (CELL_H + 2 * CELL_PAD);
let ATLAS: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; texture: THREE.CanvasTexture; painted: Map<BodyId, string> } | null = null;
let ATLAS_CLOUDS: CanvasImageSource | null = null; // the Earth's cloud cover, small (painted over its map: from far off the Earth is blue and white)
let ATLAS_EARTH: { address: string; image: CanvasImageSource } | null = null;
function atlas(): NonNullable<typeof ATLAS> {
  if (ATLAS) return ATLAS;
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_W;
  canvas.height = ATLAS_H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = false; // row 0 is north, as in the maps themselves (bodyMesh.ts)
  texture.generateMipmaps = false;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  ATLAS = { canvas, ctx, texture, painted: new Map() };
  return ATLAS;
}
/** A byte of an sRGB picture in linear light, and back. */
const LINEAR = Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
const toSrgbByte = (linear: number): number => Math.round(255 * (linear <= 0.0031308 ? linear * 12.92 : 1.055 * linear ** (1 / 2.4) - 0.055));
/** Which cell of the atlas holds a body's map now (−1: none yet, or a body that has no map). */
function atlasCell(id: BodyId): number {
  return ATLAS?.painted.has(id) ? ATLAS_IDS.indexOf(id) : -1;
}
/** Copy a body's small map (fetched from `address`) into its cell. */
function paintCell(id: BodyId, address: string, image: CanvasImageSource): void {
  const index = ATLAS_IDS.indexOf(id);
  if (index < 0) return;
  const { ctx, canvas, texture, painted } = atlas();
  if (id === 'earth') ATLAS_EARTH = { address, image };
  const key = id === 'earth' && ATLAS_CLOUDS ? address + '+clouds' : address;
  if (painted.get(id) === key) return;
  const x = (index % ATLAS_COLS) * (CELL_W + 2 * CELL_PAD) + CELL_PAD, y = Math.floor(index / ATLAS_COLS) * (CELL_H + 2 * CELL_PAD) + CELL_PAD;
  try {
    ctx.drawImage(image, x, y, CELL_W, CELL_H);
    if (id === 'earth' && ATLAS_CLOUDS) {
      // White cloud over the map, by the cover's grey level, exactly as BODY_FRAGMENT lays it on
      // the globe: there the two pictures are read as sRGB, so the mixing is done in linear light.
      const scratch = document.createElement('canvas');
      scratch.width = CELL_W;
      scratch.height = CELL_H;
      const small = scratch.getContext('2d')!;
      small.imageSmoothingQuality = 'high';
      small.drawImage(ATLAS_CLOUDS, 0, 0, CELL_W, CELL_H);
      const cover = small.getImageData(0, 0, CELL_W, CELL_H).data;
      const map = ctx.getImageData(x, y, CELL_W, CELL_H);
      for (let i = 0; i < cover.length; i += 4) {
        const share = LINEAR[cover[i]] * 0.92;
        for (let c = 0; c < 3; c++) map.data[i + c] = toSrgbByte(LINEAR[map.data[i + c]] + (0.9 - LINEAR[map.data[i + c]]) * share);
      }
      ctx.putImageData(map, x, y);
    }
    // The gutter: the map's far edge on either side (it joins up round the body), its own edge above and below.
    ctx.drawImage(canvas, x + CELL_W - CELL_PAD, y, CELL_PAD, CELL_H, x - CELL_PAD, y, CELL_PAD, CELL_H);
    ctx.drawImage(canvas, x, y, CELL_PAD, CELL_H, x + CELL_W, y, CELL_PAD, CELL_H);
    ctx.drawImage(canvas, x - CELL_PAD, y, CELL_W + 2 * CELL_PAD, 1, x - CELL_PAD, y - CELL_PAD, CELL_W + 2 * CELL_PAD, CELL_PAD);
    ctx.drawImage(canvas, x - CELL_PAD, y + CELL_H - 1, CELL_W + 2 * CELL_PAD, 1, x - CELL_PAD, y + CELL_H, CELL_W + 2 * CELL_PAD, CELL_PAD);
  } catch {
    return; // (a picture that cannot be drawn: the marker keeps the body's plain colour)
  }
  painted.set(id, key);
  texture.needsUpdate = true;
}
const drawingSize = new THREE.Vector2();

interface Item {
  target: Target;
  key: string;
  /**
   * Where it is this frame in this view's axes, from the view's fixed centre (the Sun on the
   * solar system, the body of a place). On the solar system these are numbers up to tens of
   * millions with detail under one: fine in JavaScript's 64 bits, too much for the graphics card.
   */
  at: THREE.Vector3;
  /** …and from the view's floating origin (see `origin`): what is drawn. In a place the two are the same. */
  pos: THREE.Vector3;
  radius: number; // drawn radius, scene units (0 for a craft)
  tag: HTMLElement | null;
  mesh: BodyMesh | null;
  /** Is it drawn at all right now (far probes seen from the Sun's place are not; nor an asteroid outside its pass). */
  shown: boolean;
  centre: boolean;
  /** Has it been given its full map (the solar system starts every body on a small one)? And when (performance.now). */
  sharp: boolean;
  sharpAt: number;
  /** Its true radius in scene units, and how many times that it is drawn (1, or the solar system's "Enlarge bodies"). */
  base: number;
  grow: number;
  /** How far its shape reaches beyond its mean radius, as a multiple of it: a flattened planet's equator, Saturn's rings. */
  bulge: number;
  reach: number;
  /** On the solar system: a craft that is only a dot (no name, no path) until it is near or chosen. */
  quiet: boolean;
  /** Whose name gives way, and who a near miss goes to (RANK_PX): 0 the Sun, 1 planets, 2 craft and dwarf planets, 3 moons, 4 small bodies. */
  rank: number;
  /** A moon's planet, when that is in this view too. */
  planet: Item | null;
  /** Bodies that can come between this one and the Sun (its planet, its moons, its sister moons), biggest first. */
  family: Item[];
  /** What its name tag reads (a body drawn enlarged says by how much). */
  label: string;
  // On screen this frame (updateTags), for the markers and for picking:
  sx: number;
  sy: number;
  /** The radius of its disc, pixels. */
  disc: number;
  /** Nothing is in front of it. */
  clear: boolean;
  /** …and it is inside the picture. */
  seen: boolean;
  /** Its marker stands in for it (its disc is too small). */
  marked: boolean;
  /** A moon still too close to its planet to be picked out. */
  crowded: boolean;
  /** Its name is showing: its box begins this far below its centre (above it: a negative number) and is this wide. */
  named: boolean;
  drop: number;
  width: number;
}

interface Flight {
  elapsed: number;
  duration: number;
  fromOffset: THREE.Vector3;
  /** Where the look-at point starts, from the view's fixed centre (like `Item.at`). */
  fromTarget: THREE.Vector3;
  toOffset: THREE.Vector3;
  ease: (t: number) => number;
  /** Where the look-at point ends up (from the fixed centre), if not on whatever is being followed. */
  toTarget: THREE.Vector3 | null;
  /** A long way to go on the solar system: zoom out, travel, zoom back in as one curve (space/mapScale.ts, zoomPath). */
  path: ReturnType<typeof zoomPath> | null;
}

/** One path in a view. */
interface Path {
  line: THREE.Line;
  key: string;
  /** The item the path is drawn round (a moon's planet), or null: the view's fixed centre. */
  anchor: Item | null;
  /** Where the line's own zero is, from that: a point ON the path, so the numbers near the body stay small. */
  base: THREE.Vector3;
  /** How far the path reaches from what it is drawn round, scene units (to tell how wide it is on screen). */
  span: number;
  /** For a planet's or a moon's orbit: the sampled trip, the stretch the body was last on, and when it was sampled. */
  orbit: { id: BodyId; data: OrbitLine; world: Float64Array; samples: Float32Array; stretch: number; builtAt: number; enlarged: boolean } | null;
}

export class SpaceView {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.5, 200000);
  readonly controls: OrbitControls;
  where: Where | null = null;
  focus: Target | null = null;
  /** On the solar system, which of its standing views the camera was last sent to (for the column's views item). */
  framing: 'inner' | 'whole' | 'above' = 'inner';

  private readonly kit: SceneKit;
  private readonly host: SpaceHost;
  private readonly backdrop: THREE.Group;
  private readonly tagRoot = document.createElement('div');
  private readonly frame = new THREE.Quaternion(); // star axes → this view's axes
  private readonly content = new THREE.Group(); // everything that belongs to the current view
  private items: Item[] = [];
  private crafts: Craft[] = [];
  private unitsPerKm = 1;
  private extent = 100; // how far out the view reaches, scene units
  private readonly sunDir = new THREE.Vector3(1, 0, 0); // towards the Sun, world (places only)
  private sunKm = AU; // …and how far away it is, km
  private readonly sunSprite: THREE.Sprite;
  private readonly corona: THREE.Sprite;
  private readonly sunLight = new THREE.DirectionalLight(0xfff4e0, 2.4);
  private readonly fillLight = new THREE.DirectionalLight(0xbcd6ff, 0.9);
  private readonly modelHolder = new THREE.Group();
  // Under something standing on the ground: a soft dark patch where it touches, and a longer
  // one stretched away from the Sun (see groundModel). Two textured quads; no shadow map.
  private readonly shadow = new THREE.Group();
  private readonly contact: THREE.Mesh;
  private readonly cast: THREE.Mesh;
  private footprint2 = { size: 1, x: 0, z: 0, base: -0.5 }; // the model's outline on the ground, in its own units
  private groundAt = { key: '', radius: 0, target: 0, checked: -Infinity, at: 0 }; // the drawn ground's radius under it: measured now and then, eased
  private readonly ray = new THREE.Raycaster();
  private modelKey = '';
  private modelKind: ModelKind = 'probe';
  private marks: THREE.Points | null = null; // the markers: every body and craft as a mark of a fixed size on screen (buildMarks)
  private markGrow = new Float32Array(0); // how far each mark has grown under the pointer, 0…1 (updateMarks)
  private marksAt = 0; // when updateMarks last ran, ms (performance.now)
  private lines: Path[] = [];
  /**
   * The floating origin: where this view's scene coordinates are measured from, itself measured
   * from the view's fixed centre. Always zero in a place. On the solar system it is moved onto
   * the point the camera looks at every frame (`rebase`), so `controls.target` is always
   * (0, 0, 0) there and whatever the camera is near has small, exact coordinates.
   */
  private readonly origin = new THREE.Vector3();
  private zoomWant = 0; // wheel steps not yet carried out, as a power of two of the camera's height (the solar system)
  private pointed: Item | null = null; // what the pointer is on (or a finger is down on): its name and marker are lit
  private sun: Item | null = null; // the Sun's own item, on the solar system
  private nowT = 0; // the clock at the last frame or build
  private cellsBase = new THREE.Vector3(); // where the screening cells' own zero is, from the fixed centre
  private readonly localUp = new THREE.Vector3();
  private readonly upAxis = new THREE.Vector3();
  private flight: Flight | null = null;
  private live = false; // on screen and taking input
  /** The idle turn runs at this share of its usual pace (lowered while a planetarium dome is being driven). */
  driftScale = 1;
  private idle = 0;
  private interacting = false;
  private downAt: { x: number; y: number; time: number } | null = null;
  /** Where a mouse pointer rests over the picture (null: none, or a button is down), and when what is under it was last worked out. */
  private rest: { x: number; y: number; checked: number } | null = null;
  private lastTap = { key: '', time: 0 };
  private builtAt = 0;
  private linked = new Set<string>();
  private surface = false; // cloud-covered worlds are shown by their ground instead
  private readonly shift = { x: 0, y: 0, wantX: 0, wantY: 0 }; // how far the picture is moved aside, fractions of the screen
  private readonly scratch = new THREE.Vector3();
  private readonly vecA = new THREE.Vector3();
  private readonly vec: Vec = [0, 0, 0];
  private ground: GroundTiles | null = null; // close-up ground of the place's body, where its map is served in tiles
  private sharpGround = true; // the Layers switch (Settings.sharpGround)
  private lastT = 0; // the clock at the previous frame, to tell how fast time is running
  private options: SpaceOptions = { orbits: true, craftOrbits: true, names: true, craft: true, moons: true, allCraft: false, sites: true, roverPaths: true, skyNames: true, enlarged: false, pictures: true, selOrbit: true, selTrack: false, selFootprint: false, selModel: true };
  private skyRoot: HTMLElement | null = null; // constellation names, made on first use
  private readonly skyTags: { tag: HTMLElement; direction: THREE.Vector3 }[] = [];
  private track: THREE.Line | null = null; // the selected craft's path over the ground (a child of the body, so it turns with it)
  private trackKey = '';
  private trackAt = 0;
  private cells: THREE.LineSegments | null = null; // occupied cells of the screening grid (see setCells)
  private casters: Item[] = []; // the bodies of a place that can cast a shadow, biggest first
  private readonly footprint: THREE.LineLoop; // the edge of the ground that can see the selected craft
  private roverLines: { line: THREE.Line; key: string; anchor: THREE.Vector3; checked: number }[] = []; // driven paths, children of the body (see roverPaths)
  private roverWatch = false; // listening for a newer rovers.json

  constructor(kit: SceneKit, backdrop: THREE.Group, host: SpaceHost) {
    this.kit = kit;
    this.host = host;
    this.backdrop = backdrop;
    VIEWS.push(this);
    host.tags.append(this.tagRoot);
    this.tagRoot.hidden = true;
    this.scene.add(backdrop, this.content, this.modelHolder, this.shadow);
    const blob = shadowTexture();
    const shadowMaterial = (opacity: number) => new THREE.MeshBasicMaterial({
      map: blob, color: 0x000000, transparent: true, opacity, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16, // over the ground patches, which have their own nudge
    });
    const quad = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); // lying flat: x along the ground, z across it
    this.contact = new THREE.Mesh(quad, shadowMaterial(0.5));
    this.cast = new THREE.Mesh(quad, shadowMaterial(0.5));
    this.contact.renderOrder = this.cast.renderOrder = 2;
    this.shadow.add(this.contact, this.cast);
    this.shadow.visible = false;
    this.scene.add(this.sunLight, this.sunLight.target, this.fillLight, this.fillLight.target, new THREE.AmbientLight(0x8fb0e0, 0.45));

    const glow = glowTexture();
    // The Sun as seen from another world: a point of light with a glow, kept a fixed distance from the camera.
    this.sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true }));
    this.sunSprite.renderOrder = 40;
    // …and its corona when the Sun itself is the place (or the middle of the map).
    this.corona = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.5 }));
    this.corona.renderOrder = 3;
    this.scene.add(this.sunSprite, this.corona);

    const rim = new THREE.BufferGeometry();
    rim.setAttribute('position', new THREE.BufferAttribute(new Float32Array(96 * 3), 3));
    this.footprint = new THREE.LineLoop(rim, new THREE.LineBasicMaterial({ color: 0x7fe3ff, transparent: true, opacity: 0.6, depthWrite: false }));
    this.footprint.frustumCulled = false;
    this.footprint.visible = false;
    this.scene.add(this.footprint);

    const canvas = kit.renderer.domElement;
    this.camera.layers.enable(GUIDE_LAYER);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.09;
    this.controls.rotateSpeed = 0.55;
    this.controls.zoomSpeed = 0.9;
    this.controls.enablePan = false;
    this.controls.enabled = false;
    this.controls.addEventListener('start', () => {
      this.flight = null;
      this.interacting = true;
    });
    this.controls.addEventListener('end', () => {
      this.interacting = false;
      this.idle = 0;
    });

    canvas.addEventListener('pointerdown', (event) => {
      if (!this.live) return;
      this.downAt = { x: event.clientX, y: event.clientY, time: event.timeStamp };
      this.rest = null;
      // A finger has no hover: what it comes down on lights up and shows its card while it is down.
      if (event.pointerType === 'touch' && event.isPrimary) this.point(this.pick(event.clientX, event.clientY, true), event.clientX, event.clientY);
    });
    // Pointing at something that can be clicked: its MARKER grows a little (updateMarks; a
    // globe by a quarter, a craft's dot by half), its
    // name turns white, the hand cursor and a hover card show (the same test as a click, at most
    // every 50 ms). The owner asked for the marker to grow rather than glow (6 Dec 2026). Only
    // the marker, a symbol of a fixed size on screen, changes: a body's own disc never does.
    let hoverAt = 0;
    canvas.addEventListener('pointermove', (event) => {
      if (!this.live) return;
      if (event.pointerType === 'touch') {
        const down = this.downAt;
        if (down && Math.hypot(event.clientX - down.x, event.clientY - down.y) > TAP_PX) this.point(null, 0, 0); // a drag, not a press
        return;
      }
      if (event.buttons !== 0) {
        this.rest = null;
        this.point(null, 0, 0); // dragging the view
        return;
      }
      const now = performance.now();
      this.rest = { x: event.clientX, y: event.clientY, checked: now };
      // What is under the pointer is worked out at most 20 times a second (it is a pick through
      // every item), but the card follows the pointer on every event: moved only with the test,
      // it trailed the pointer in 50 ms jumps and looked like a low frame rate.
      if (now - hoverAt < 50) {
        this.host.onHoverMove(event.clientX, event.clientY);
        return;
      }
      hoverAt = now;
      const item = this.pick(event.clientX, event.clientY, false);
      canvas.style.cursor = item ? 'pointer' : '';
      this.point(item, event.clientX, event.clientY);
    });
    canvas.addEventListener('pointerleave', () => {
      this.rest = null;
      if (this.live) this.point(null, 0, 0);
    });
    canvas.addEventListener('pointercancel', () => {
      this.downAt = null;
      if (this.live) this.point(null, 0, 0);
    });
    canvas.addEventListener('pointerup', (event) => {
      const down = this.downAt;
      this.downAt = null;
      const touch = event.pointerType === 'touch';
      if (touch && this.live) this.point(null, 0, 0);
      if (!this.live || !down) return;
      // (The times are the events' own, when the finger really came down and went up: on a slow
      // machine the two are HANDLED a frame apart, and a quick tap was taken for a long press.)
      if (Math.hypot(event.clientX - down.x, event.clientY - down.y) > TAP_PX || event.timeStamp - down.time > TAP_MS) return; // a drag or a long press, not a tap
      this.tap(this.pick(event.clientX, event.clientY, touch));
    });
    // Zooming past either end of a view carries on into the next one: out of a place to the
    // solar system, and there into the body the camera has been brought right up to.
    const pastEdge = (outwards: boolean): boolean => {
      if (!this.live || this.flight) return false;
      const distance = this.camera.position.distanceTo(this.controls.target);
      if (outwards && this.where?.kind === 'place' && distance > this.controls.maxDistance * 0.985) this.host.onOut();
      else if (!outwards && this.where?.kind === 'system' && this.focus?.kind === 'body' && distance < this.controls.minDistance * 1.04) this.host.onOpen(this.focus);
      else return false;
      return true;
    };
    // The wheel. In a place OrbitControls zooms (moveCamera sets its pace by height). On the solar
    // system the distances run from a moon's radius to Voyager's, and a step must be the same
    // share of the camera's HEIGHT above what it looks at all the way; so the wheel is taken here,
    // before OrbitControls sees it (a capturing listener on the same element runs first), added
    // up in `zoomWant`, and carried out smoothly in moveCamera. Turning the wheel fast counts
    // for more (up to four times): at a twentieth of a doubling a step, the whole solar system
    // to a moon's surface would otherwise be four hundred steps.
    canvas.addEventListener('wheel', (event) => {
      if (!this.live) return;
      const outwards = event.deltaY > 0;
      if (pastEdge(outwards)) return;
      if (this.where?.kind !== 'system' || event.deltaY === 0) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      this.flight = null;
      this.idle = 0;
      const steps = Math.min(Math.abs(event.deltaY) * (event.deltaMode === 1 ? 33 : 1), 300) / 100; // (deltaMode 1: lines, about three a step)
      const hurry = 1 + Math.min(3, Math.abs(this.zoomWant) / 0.25);
      this.zoomWant += (outwards ? 1 : -1) * ZOOM_STEP * steps * hurry;
    }, { capture: true, passive: false });
    // The same with two fingers: a pinch that begins at the edge of a view and keeps going.
    // (One change of scene per pinch: `spent` stops a long pinch from skipping two steps.)
    const spread = (event: TouchEvent) => Math.hypot(event.touches[0].clientX - event.touches[1].clientX, event.touches[0].clientY - event.touches[1].clientY);
    let pinch = 0, spent = false;
    canvas.addEventListener('touchstart', (event) => {
      pinch = event.touches.length === 2 ? spread(event) : 0;
      spent = false;
    }, { passive: true });
    canvas.addEventListener('touchmove', (event) => {
      if (event.touches.length !== 2 || pinch <= 0 || spent) return;
      const ratio = spread(event) / pinch;
      if (ratio < 0.8) spent = pastEdge(true);
      else if (ratio > 1.25) spent = pastEdge(false);
    }, { passive: true });
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.applyShift();
    });
  }

  /** What SceneKit needs to draw this view. */
  get view(): OtherView {
    return { scene: this.scene, camera: this.camera, target: this.controls.target };
  }

  /** Is the slow idle turn happening right now? (The interface dims itself then.) */
  get drifting(): boolean {
    return this.live && !this.flight && !this.interacting && this.idle > 4 && this.host.drift();
  }

  get flying(): boolean {
    return this.flight !== null;
  }

  /** On screen and taking input, or built but out of sight (waiting for, or left behind by, a dissolve). */
  setLive(on: boolean): void {
    this.live = on;
    this.controls.enabled = on;
    this.tagRoot.hidden = !on;
    if (on) this.idle = 0;
  }

  /** The stars and Milky Way, and the constellation figures (the tracker's own Layers switches). */
  setSky(stars: boolean, figures: boolean): void {
    this.backdrop.children[0].visible = stars;
    this.backdrop.children[1].visible = stars;
    this.backdrop.children[2].visible = stars && figures;
  }

  /** The Layers switches that apply away from the tracker. */
  setOptions(options: SpaceOptions): void {
    const resized = options.enlarged !== this.options.enlarged;
    this.options = options;
    if (this.marks) (this.marks.material as THREE.ShaderMaterial).uniforms.uPictures.value = options.pictures ? 1 : 0;
    if (!resized || this.where?.kind !== 'system') return;
    // "Enlarge bodies" was switched: every body takes its other size (its moons move out or back
    // with it, in locate), and the camera, which may now be inside the one it was beside, goes
    // to the usual distance from it.
    for (const item of this.items) this.applyGrow(item);
    this.place(this.nowT);
    this.limits();
    if (this.focus?.kind === 'body') this.setFocus(this.focus, this.nowT, this.live ? 1.2 : 0);
  }

  /** Draw a body of the solar system at its true size, or enlarged (space/mapScale.ts), and say so in its name. */
  private applyGrow(item: Item): void {
    if (item.target.kind !== 'body' || !item.mesh) return;
    const body = item.target.body;
    item.grow = sizeFactor(body, this.options.enlarged && this.where?.kind === 'system');
    item.radius = item.base * item.grow;
    item.mesh.mesh.scale.setScalar(item.grow);
    // The rings are a child of the mesh and grow with it; the two shaders that cast shadows
    // between planet and rings work in scene units and are told.
    const ring = IMAGERY[body.id]?.ring;
    if (ring && item.mesh.ring && item.mesh.ringUniforms) {
      const units = (item.base / body.radiusKm) * item.grow;
      (item.mesh.uniforms.uRing.value as THREE.Vector3).set(ring.innerKm * units, ring.outerKm * units, 0.85);
      item.mesh.ringUniforms.uPlanetRadius.value = item.radius * item.bulge;
    }
    const label = item.grow > 1 ? `${body.name} ×${Math.round(item.grow)}` : body.name;
    if (label !== item.label) {
      item.label = label;
      if (item.tag) item.tag.textContent = label;
    }
  }

  /**
   * Draw the picture off-centre, to clear the card: `x` of the screen's width to the left,
   * `y` of its height upwards. Eased, so opening the card does not jolt the view.
   */
  setShift(x: number, y: number): void {
    this.shift.wantX = x;
    this.shift.wantY = y;
  }

  private applyShift(): void {
    const w = window.innerWidth, h = window.innerHeight;
    if (Math.abs(this.shift.x) + Math.abs(this.shift.y) < 0.002) this.camera.clearViewOffset();
    else this.camera.setViewOffset(w, h, w * this.shift.x, h * this.shift.y, w, h);
  }

  /** Mark the craft a ground station is in contact with right now (a small live dot on their name tags). */
  setLinked(keys: Set<string>): void {
    this.linked = keys;
    for (const item of this.items) item.tag?.classList.toggle('is-linked', keys.has(item.key));
  }

  /** The spacecraft from public/data/deep.json (may arrive after a view has been built). */
  setCraft(crafts: Craft[], tMs: number): void {
    this.crafts = crafts;
    if (this.where) this.build(this.where, tMs, true);
  }

  // ---- building and clearing -----------------------------------------------------------------

  /**
   * Make this view show a place or the map. The camera is put at the ordinary viewpoint unless
   * `keepCamera` (a rebuild of what is already here); a caller that is arriving mid-move then
   * takes the camera over with update(…, slave) and settle().
   */
  build(where: Where, tMs: number, keepCamera = false): void {
    const focus = keepCamera ? this.focus : null;
    this.clear();
    this.where = where;
    this.builtAt = tMs;
    // (A rebuild keeps the floating origin with the camera; anything else starts from the centre.)
    if (!keepCamera || where.kind === 'place') this.origin.set(0, 0, 0);
    if (where.kind === 'system') this.buildMap(tMs);
    else this.buildPlace(where.body, tMs);
    this.place(tMs);
    this.focus = focus && this.items.some((item) => item.key === targetKey(focus)) ? focus : null;
    if (!keepCamera) this.homeCamera();
    this.limits();
    // Only the solar system sets its own depth range. A place keeps the ordinary one that
    // buildPlace gave it, with SceneKit moving the near plane as the camera closes in: run here
    // for a place too, this froze the near plane at its first value (a tenth of the way to the
    // ground from the usual view, over 1,000 km at Mars), and a click on a craft then cut the
    // craft, its model and the ground under it out of the picture.
    if (where.kind === 'system') this.tuneDepth();
  }

  /** Put everything away (the view is then not drawn or updated). */
  clear(): void {
    this.dropTrack();
    this.dropRoverPaths();
    this.cells = null; // (a child of `content`, which is emptied below; its buffers are small)
    this.casters = [];
    this.footprint.visible = false;
    this.ground?.dispose(); // its patches are children of the body's mesh, which goes next
    this.ground = null;
    for (const item of this.items) {
      item.tag?.remove();
      item.mesh?.dispose();
    }
    this.items = [];
    this.sun = null;
    this.pointed = null;
    this.zoomWant = 0;
    for (const { line } of this.lines) {
      line.geometry.dispose();
      (line.material as THREE.Material).dispose();
    }
    this.lines = [];
    if (this.marks) {
      this.marks.geometry.dispose();
      (this.marks.material as THREE.Material).dispose();
      this.marks = null;
    }
    this.content.clear();
    this.modelHolder.clear();
    this.modelHolder.visible = false;
    this.shadow.visible = false;
    this.groundAt.key = '';
    this.modelKey = '';
    this.flight = null;
    this.where = null;
    this.focus = null;
  }

  private toWorld(v: Vec, scale: number, out: THREE.Vector3): THREE.Vector3 {
    return out.set(v[0], v[2], -v[1]).multiplyScalar(scale).applyQuaternion(this.frame);
  }

  private get segments(): number {
    return this.kit.quality === 'high' ? 128 : this.kit.quality === 'balanced' ? 96 : 64;
  }

  private addBody(body: Body, radius: number, centre: boolean, detail: 'full' | 'small' | 'none', segments = centre ? this.segments : 64): Item {
    // The giant planets are flattened by their spin, and drawn so (bodyMesh.ts).
    const spheroid: [number, number] | null = body.spheroid ? [body.spheroid[0] / body.radiusKm, body.spheroid[1] / body.radiusKm] : null;
    const mesh = createBody(body.id, body.color, radius, segments, spheroid);
    this.content.add(mesh.mesh);
    const ring = IMAGERY[body.id]?.ring;
    const bulge = spheroid ? spheroid[0] : 1;
    const item: Item = {
      target: { kind: 'body', body }, key: `body:${body.id}`, at: new THREE.Vector3(), pos: new THREE.Vector3(), radius, tag: null, mesh, shown: true, centre, sharp: false, sharpAt: 0,
      base: radius, grow: 1, bulge, reach: Math.max(bulge, ring ? ring.outerKm / body.radiusKm : 1), quiet: false,
      rank: body.kind === 'star' ? 0 : body.kind === 'planet' ? 1 : body.kind === 'dwarf' ? 2 : 3, planet: null, family: [], label: body.name,
      sx: 0, sy: 0, disc: 0, clear: false, seen: false, marked: false, crowded: false, named: false, drop: 0, width: 0,
    };
    const map = this.where?.kind === 'system';
    if (!centre) item.tag = this.makeTag(item, body.name, body.kind === 'moon' && map ? 'is-minor' : 'is-body');
    this.items.push(item);
    if (detail === 'full') {
      this.sharpen(item);
      if (!centre) this.small(item, false); // (its marker's picture, for when it is far off)
    } else if (detail === 'small') {
      // The solar system starts every body on a small copy of its map (a few kilobytes each); the
      // one the camera comes close to is given the full one then (sharpen, soften). If there is
      // no small copy, the full one.
      this.small(item, true);
      this.ringFor(item); // (Saturn without its rings is not Saturn, from however far)
    }
    return item;
  }

  /**
   * Fetch the small copy of a body's map: for its marker's picture (the atlas), and with `wear`
   * for the body itself while it has no full map. The Earth gets a small copy of its cloud cover
   * with it, on the marker and on the globe alike: from far off the Earth is blue and WHITE.
   */
  private small(item: Item, wear: boolean, worn?: () => void): void {
    if (item.target.kind !== 'body' || !item.mesh || !IMAGERY[item.target.body.id]) return;
    const id = item.target.body.id, mesh = item.mesh;
    const address = this.smallFace(id);
    this.loadMap(address, (texture) => {
      if (texture) paintCell(id, address, texture.image as CanvasImageSource);
      if (!wear || !this.items.includes(item) || item.sharp) return;
      if (!texture) {
        this.sharpen(item);
        return;
      }
      mesh.setMap(texture);
      worn?.();
    });
    if (id !== 'earth') return;
    this.loadMap('textures/clouds_s.webp', (clouds) => {
      if (!clouds) return;
      ATLAS_CLOUDS = clouds.image as CanvasImageSource;
      if (ATLAS_EARTH) paintCell('earth', ATLAS_EARTH.address, ATLAS_EARTH.image);
      if (wear && this.items.includes(item) && !item.sharp) mesh.setExtras(null, clouds);
    });
  }

  /**
   * Back to the small map, for a body of the solar system that was given its full one while the
   * camera was close (survey) and is far off again; and once the small one is on, the full map
   * is freed, unless a view is still showing it (the place just left: a view that has been left
   * is kept). So the full maps held on the graphics card are those of the bodies the camera is
   * near, however many have been visited; coming back fetches the map again from the browser's
   * cache, off the main thread. (The Earth's clouds are freed with it; its night lights are only
   * taken off: they are the tracker's, see EARTH_NIGHT, and so is its day map, EARTH_DAY.)
   */
  private soften(item: Item): void {
    if (!item.sharp || !item.mesh || item.target.kind !== 'body') return;
    item.sharp = false;
    const id = item.target.body.id, mesh = item.mesh;
    const full = [this.face(id), ...(id === 'earth' ? ['textures/clouds.webp'] : [])];
    const best = IMAGERY[id]?.baseHigh;
    if (best) full.push(guessed(id, best));
    mesh.setExtras(null, null);
    this.small(item, true, () => {
      for (const address of full) this.release(address);
    });
  }

  /** Free a map that no view is showing (soften). */
  private release(address: string): void {
    const texture = MAPS.get(address);
    if (!texture || VIEWS.some((view) => view.using(texture))) return;
    texture.dispose();
    MAPS.delete(address);
  }

  /** Saturn's rings: a flat annulus at its true radii, a child of the planet's mesh. */
  private ringFor(item: Item): void {
    if (item.target.kind !== 'body' || !item.mesh) return;
    const body = item.target.body, mesh = item.mesh;
    const ring = IMAGERY[body.id]?.ring;
    if (!ring) return;
    this.loadMap(ring.strip, (strip) => {
      if (!strip || !this.items.includes(item) || mesh.ring) return;
      const units = item.base / body.radiusKm;
      addRing(mesh, strip, ring.innerKm * units, ring.outerKm * units, item.base * item.bulge, body.spheroid ? body.spheroid[0] / body.spheroid[1] : 1);
      this.applyGrow(item);
    });
  }

  /**
   * The picture a body is seen by. A world wrapped in cloud (Venus) is seen by its clouds, as
   * it is from space; `surface` swaps in the ground under them (radar, for Venus).
   */
  private face(id: BodyId): string {
    const imagery = IMAGERY[id]!;
    return imagery.clouds && id !== 'earth' && !this.surface ? imagery.clouds : guessed(id, imagery.base);
  }

  /** The small copy of that picture, which the solar system starts every body on. */
  private smallFace(id: BodyId): string {
    const face = this.face(id);
    const plain = face.endsWith(GUESS_TAG) ? face.slice(0, -GUESS_TAG.length) : face;
    return guessed(id, plain.replace(/(_m)?\.(jpg|webp|png)$/, '_s.$2')).replace(GUESS_TAG + GUESS_TAG, GUESS_TAG); // ("_m" copies share the full map's small copy)
  }

  /** "Fill in unseen ground" changed: every view gives those worlds their other map. */
  static setGuessUnseen(on: boolean): void {
    if (GUESS === on) return;
    GUESS = on;
    for (const view of VIEWS) view.refreshUnseen();
  }

  private refreshUnseen(): void {
    for (const item of this.items) {
      if (item.target.kind !== 'body' || !item.mesh || !UNSEEN[item.target.body.id]) continue;
      if (item.sharp) {
        item.sharp = false;
        this.sharpen(item);
      }
      // (The marker's picture too; and the body's own small map, unless on 'fast', which has none.)
      if (!item.centre && (item.sharp || this.kit.quality !== 'fast')) this.small(item, !item.sharp);
    }
  }

  /** Show the ground of cloud-covered worlds instead of their clouds (or the clouds again). */
  setSurface(on: boolean): void {
    if (this.surface === on) return;
    this.surface = on;
    for (const item of this.items) {
      if (item.target.kind !== 'body' || !item.mesh || !IMAGERY[item.target.body.id]?.clouds || item.target.body.id === 'earth') continue;
      item.sharp = false;
      this.sharpen(item);
      if (!item.centre) this.small(item, false); // (the marker's picture too)
    }
    if (this.ground && this.where?.kind === 'place') this.ground.enabled = this.groundWanted(this.where.body);
  }
  get showingSurface(): boolean {
    return this.surface;
  }

  /** Give a body its full map, its rings, and (the Earth) its night lights and clouds. */
  private sharpen(item: Item): void {
    if (item.sharp || !item.mesh || item.target.kind !== 'body') return;
    item.sharp = true;
    item.sharpAt = performance.now();
    const body = item.target.body, mesh = item.mesh;
    const imagery = IMAGERY[body.id];
    if (!imagery) return;
    const here = () => this.items.includes(item) && item.sharp; // (still here, and not gone back to its small map: soften)
    // The Earth wears the tracker's globe's own day map, at whatever size the globe holds it
    // (see EARTH_DAY): no copy, and no second 4096 one on High. It has been handed to the
    // graphics card already if the tracker has been drawn; if not, that happens in an idle
    // moment first, as for a map fetched here (loadMap).
    const day = body.id === 'earth' ? this.earthDay() : null;
    if (day) {
      const wear = () => {
        if (EARTH_DAY && here()) mesh.setMap(EARTH_DAY);
      };
      if (DAY_SENT.has(day)) wear();
      else {
        idle(() => {
          if (EARTH_DAY) {
            this.kit.renderer.initTexture(EARTH_DAY);
            DAY_SENT.add(EARTH_DAY);
          }
          wear();
        });
      }
    }
    // The sharpest copy only where it can be seen and afforded: the body being visited, on the
    // High setting, on a computer (a 4096-pixel map is 85 MB of graphics memory with its mipmaps).
    const best = item.centre && this.kit.quality === 'high' && !this.host.isPhone() && !day ? imagery.baseHigh : undefined;
    let haveBest = false;
    const face = this.face(body.id);
    if (!day) {
      this.loadMap(face, (texture) => {
        if (texture && here() && !haveBest && this.face(body.id) === face) mesh.setMap(texture);
      });
    }
    if (best && face === guessed(body.id, imagery.base)) {
      this.loadMap(guessed(body.id, best), (texture) => {
        if (!texture || !here()) return;
        haveBest = true;
        mesh.setMap(texture);
      });
    }
    if (body.id === 'earth' && this.kit.quality !== 'fast' && !this.host.isPhone()) {
      // The night lights are the tracker's globe's own texture, not a copy (see EARTH_NIGHT);
      // once known it goes on at once, as a map already fetched does, so that a view rebuilt on
      // screen does not lose its city lights for a moment. The CLOUDS are this view's own copy,
      // and must stay so: the globe keeps its cover as plain numbers, this shader reads it as
      // sRGB, which the graphics card turns into linear light texel by texel BEFORE averaging.
      // Turned into linear light after the card has averaged plain numbers, the cover came out a
      // tenth fainter in the place's usual view and a third to a half fainter on a far-off Earth
      // (worked out from the picture's own mip levels, Dec 2026).
      const wear = (night: THREE.Texture | null) => {
        this.loadMap('textures/clouds.webp', (clouds) => {
          if (night && clouds && here()) mesh.setExtras(night, clouds);
        });
      };
      if (EARTH_NIGHT !== undefined) wear(EARTH_NIGHT);
      else {
        void this.host.earthNight().then((night) => {
          // The globe loads it after the catalogue and draws it only while the tracker is on
          // screen: handed to the graphics card in an idle moment if it has not been yet, as
          // loadMap does, so that no frame of a camera move pays for that.
          idle(() => {
            if (night) this.kit.renderer.initTexture(night);
            EARTH_NIGHT = night;
            wear(night);
          });
        });
      }
    }
    this.ringFor(item);
  }

  private addCraft(craft: Craft): Item {
    const quiet = this.where?.kind === 'system' && !HEADLINE.has(craft.id);
    const item: Item = {
      target: { kind: 'craft', craft }, key: `craft:${craft.id}`, at: new THREE.Vector3(), pos: new THREE.Vector3(), radius: 0, tag: null, mesh: null, shown: true, centre: false, sharp: false, sharpAt: 0,
      base: 0, grow: 1, bulge: 1, reach: 1, quiet,
      rank: quiet || craft.passing || craft.site ? 4 : 2, planet: null, family: [], label: craft.short,
      sx: 0, sy: 0, disc: 0, clear: false, seen: false, marked: false, crowded: false, named: false, drop: 0, width: 0,
    };
    item.tag = this.makeTag(item, craft.short, craft.site ? 'is-craft is-site' : craft.passing ? 'is-craft is-rock' : craft.status === 'silent' ? 'is-craft is-silent' : 'is-craft');
    this.items.push(item);
    return item;
  }

  /**
   * Who belongs with whom, once every body of a view exists: each moon's planet, and for the
   * shadows, the bodies that can come between each one and the Sun (its planet, its moons, its
   * sister moons).
   */
  private relate(): void {
    const bodies = this.items.filter((item) => item.mesh !== null && item.target.kind === 'body');
    const of = (item: Item): Body => (item.target as { body: Body }).body;
    for (const item of bodies) {
      const body = of(item);
      item.planet = body.parent && body.parent !== 'sun' ? this.item(`body:${body.parent}`) : null;
      item.family = bodies
        .filter((other) => other !== item && of(other).kind !== 'star' && (of(other).id === body.parent || of(other).parent === body.id || (body.kind === 'moon' && of(other).parent === body.parent)))
        .sort((a, b) => b.base - a.base);
    }
  }

  private makeTag(item: Item, text: string, className: string): HTMLElement {
    const tag = document.createElement('button');
    tag.type = 'button';
    tag.className = `sp-tag ${className}`;
    tag.textContent = text;
    if (this.linked.has(item.key)) tag.classList.add('is-linked');
    // Clicks and taps are worked out on the canvas (pick), where the name and its marker are one
    // target and a drag can begin anywhere; the tag itself takes no pointer (space.css). It is
    // still a button so that the keyboard can reach it.
    tag.addEventListener('click', () => this.tap(item));
    this.tagRoot.append(tag);
    return tag;
  }

  private buildPlace(id: BodyId, tMs: number): void {
    const body = BODIES[id];
    this.unitsPerKm = R / body.radiusKm;
    // North up: turn the whole view so this body's pole is the screen's vertical.
    const pole = bodyAxes(id, tMs).pole;
    this.frame.setFromUnitVectors(this.scratch.set(pole[0], pole[2], -pole[1]).normalize(), UP);

    const centre = this.addBody(body, R, true, 'full');
    // Close-up ground, where this world's map is served in tiles (render/tiles.ts): patches
    // that are children of the body's mesh, so they turn with it, lit through the body's own
    // uniforms, so they are lit exactly as it is. Nothing is fetched until the camera comes
    // close, and each patch fades in, so entering or leaving the place shows none of it.
    const tiles = IMAGERY[id]?.tiles;
    if (tiles && centre.mesh) {
      this.ground = new GroundTiles(centre.mesh.mesh, {
        // NASA Trek: a plain latitude / longitude map, two squares at level 0. Level 4 is the
        // first that shows more than a 4096-pixel map of the whole body does.
        source: { url: tiles.url, grid: 'degrees', lowZoom: 2, nearZoom: 4, maxZoom: tiles.maxZoom, quietWhenMissing: true },
        radiusKm: body.radiusKm,
        light: { like: 'body', uniforms: centre.mesh.uniforms, occluders: MAX_OCCLUDERS },
        farCover: 1, // no clouds to keep in view: the tiles cover the map completely from the start
        anisotropy: this.kit.quality === 'fast' ? 1 : Math.min(8, this.kit.renderer.capabilities.getMaxAnisotropy()),
        matchTone: true,
      });
      this.ground.enabled = this.groundWanted(id);
      // The tiles are toned to match the body's own map, once that has arrived (or failed to).
      const ground = this.ground, base = IMAGERY[id]!.base;
      this.loadMap(base, (texture) => {
        if (this.ground === ground) ground.setReference(texture ? (texture.image as CanvasImageSource) : null);
      });
    }
    // Company: its moons; and for a moon, the planet it circles and the other moons there.
    const family = BODY_LIST.filter((other) => other.id !== id && (other.parent === id || (body.kind === 'moon' && (other.id === body.parent || other.parent === body.parent))));
    // Their maps too, except from the Sun: at true scale a planet seen from there is less than a pixel.
    const detail = this.kit.quality === 'fast' || id === 'sun' ? 'none' : 'full';
    // The planet a moon circles gets its full map (it fills a moon's sky); the other moons a small
    // copy until one is looked at — a planet can have a dozen, and each full map is megabytes.
    for (const other of family) this.addBody(other, other.radiusKm * this.unitsPerKm, false, detail === 'full' && other.id !== body.parent ? 'small' : detail);
    for (const craft of this.crafts) if (craft.centre === id) this.addCraft(craft);
    this.roverPaths(id);

    this.relate();
    this.drawLines(tMs);
    let reach = R * 8;
    this.casters = this.items.filter((item) => item.mesh && item.target.kind === 'body' && item.target.body.id !== 'sun').sort((a, b) => b.radius - a.radius);
    this.place(tMs);
    for (const item of this.items) reach = Math.max(reach, item.pos.length() * 1.5);
    this.extent = Math.min(reach, 60000);
    this.buildMarks();
    const star = id === 'sun';
    this.corona.visible = star;
    this.corona.scale.setScalar(R * 5.2);
    this.corona.position.set(0, 0, 0);
    this.sunSprite.visible = !star;
    const far = this.sunSprite.material as THREE.SpriteMaterial;
    if (!far.sizeAttenuation) {
      far.sizeAttenuation = true;
      far.needsUpdate = true;
    }
    // The ordinary depth range and sky of a place (the solar system sets its own each frame: tuneDepth).
    delete this.camera.userData.depth;
    this.camera.far = 200000;
    this.camera.updateProjectionMatrix();
    this.backdrop.scale.setScalar(1);
  }

  private buildMap(tMs: number): void {
    // The planets' common plane lies flat: the pole of the ecliptic is the screen's vertical.
    const tilt = 23.4393 * (Math.PI / 180);
    this.frame.setFromUnitVectors(this.scratch.set(0, Math.cos(tilt), Math.sin(tilt)), UP);
    this.unitsPerKm = MAP_UNITS_PER_KM;
    const detail = this.kit.quality === 'fast' ? 'none' : 'small';
    // Every body the app knows, at its true radius: the Sun, the planets, Pluto and all 35 moons
    // (a plain coloured ball where there is no map, as in a place). None of them is "the body in
    // the middle" the way a place has one: the Sun is looked at and gone into like any other.
    for (const body of BODY_LIST) {
      const item = this.addBody(body, body.radiusKm * MAP_UNITS_PER_KM, false, detail, body.kind === 'moon' ? 48 : this.segments);
      if (body.id === 'sun') this.sun = item;
    }
    for (const item of this.items) this.applyGrow(item);
    for (const craft of this.crafts) if (craft.centre === 'sun') this.addCraft(craft);
    this.relate();
    this.drawLines(tMs);
    this.extent = MAP_EXTENT;
    this.buildMarks();
    // The Sun's light: its corona round the true disc (sized each frame, with the disc), and a
    // glow of a fixed size on screen that stands in for the disc while that is too small to see.
    this.corona.visible = true;
    this.sunSprite.visible = true;
    const far = this.sunSprite.material as THREE.SpriteMaterial;
    if (far.sizeAttenuation) {
      far.sizeAttenuation = false;
      far.needsUpdate = true;
    }
  }

  /**
   * One period of a closed orbit, with points added wherever the path turns quickly as seen
   * from the body it circles. Evenly spaced in time alone, a stretched orbit was cut short:
   * Juno (e = 0.97) spends two hours of its 33 days close to Jupiter, so 240 even steps put
   * one point near the planet and the line ran straight THROUGH it (the owner asked whether
   * Juno was "going through Jupiter"; the craft itself was always placed right).
   */
  private sampleOrbit(period: number, tMs: number, at: (t: number) => THREE.Vector3, base: THREE.Vector3): Float32Array {
    const BASE = 240, TURN = 0.04, DEPTH = 8; // a point at least every 2.3° round the centre
    const out: number[] = [];
    const fill = (t0: number, p0: THREE.Vector3, t1: number, p1: THREE.Vector3, depth: number): void => {
      if (depth >= DEPTH || p0.angleTo(p1) <= TURN) return;
      const tm = (t0 + t1) / 2, pm = at(tm).clone();
      fill(t0, p0, tm, pm, depth + 1);
      out.push(pm.x - base.x, pm.y - base.y, pm.z - base.z);
      fill(tm, pm, t1, p1, depth + 1);
    };
    let t0 = tMs, p0 = at(tMs).clone();
    for (let i = 1; i <= BASE; i++) {
      out.push(p0.x - base.x, p0.y - base.y, p0.z - base.z); // (the turn is judged round the centre; the points are kept from `base`)
      const t1 = tMs + (period * i) / BASE, p1 = at(t1).clone();
      fill(t0, p0, t1, p1, 0);
      t0 = t1;
      p0 = p1;
    }
    return new Float32Array(out);
  }

  /**
   * Every path in this view: at a place, everything here that circles something else here
   * (moons round their planet; from the Sun, the planets) and each craft round this body; on the
   * solar system, each planet round the Sun, each moon round its planet and each craft between
   * them. All of it true scale, straight from the ephemeris. Separate from build() so that a
   * clock running at a month a second can renew the paths alone (refreshLines) instead of
   * rebuilding every world and reloading its map.
   */
  private drawLines(tMs: number): void {
    const where = this.where;
    if (!where) return;
    this.locate(tMs); // the paths are stored from where their bodies are now
    const map = where.kind === 'system';
    for (const item of this.items) {
      if (item.target.kind === 'craft') {
        this.craftLine(item, tMs);
        continue;
      }
      const body = item.target.body;
      if (item.centre || !body.parent) continue;
      // What it goes round: the view's own centre (the Sun on the solar system, the body of a
      // place), or its planet, which moves, and takes the line with it.
      const round = map ? 'sun' : where.body;
      const anchor = body.parent === round ? null : item.planet;
      if (body.parent !== round && !anchor) continue;
      const path = this.addLine(new Float32Array(3), item.key, body.color, 0.3, anchor, true);
      (path.line.material as THREE.LineBasicMaterial).vertexColors = true; // (each point's own opacity: renewOrbit)
      path.orbit = { id: body.id, data: { times: new Float64Array(0), points: new Float64Array(0) }, world: new Float64Array(0), samples: new Float32Array(0), stretch: -2, builtAt: -Infinity, enlarged: false };
      this.renewOrbit(path, item, tMs); // (sizes the line and fills it)
    }
  }

  /**
   * Sample a body's orbit afresh round the present moment (space/mapScale.ts, orbitLine): one
   * trip, the body inside it. The points are kept in 64-bit numbers, in scene units from what
   * the body circles; what the graphics card gets is made from them by rebaseOrbit.
   */
  private renewOrbit(path: Path, item: Item, tMs: number): void {
    const orbit = path.orbit;
    if (!orbit) return;
    const map = this.where?.kind === 'system';
    const enlarged = map && this.options.enlarged;
    const data = orbitLine(orbit.id, tMs, enlarged);
    const count = data.points.length / 3;
    if (orbit.samples.length !== count * 3) {
      orbit.world = new Float64Array(count * 3);
      orbit.samples = new Float32Array(count * 3);
      // More points than samples: the body's own, and a few either side of it (threadOrbit).
      path.line.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array((count + THREADED) * 3), 3));
      path.line.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array((count + THREADED) * 4), 4));
    }
    // An orbit that does not meet itself after one trip (the Moon's, by 2 % of its distance) is
    // not drawn with a step in it: its line fades out towards its two ends, half a trip from the body.
    const shade = path.line.geometry.getAttribute('color') as THREE.BufferAttribute;
    const open = orbitJoin(data) > 1e-3;
    const last = count + THREADED - 1;
    for (let i = 0; i <= last; i++) {
      const fromEnd = Math.min(i, last - i) / count;
      shade.setXYZW(i, 1, 1, 1, open ? THREE.MathUtils.smoothstep(fromEnd, 0, 0.04) : 1);
    }
    shade.needsUpdate = true;
    const units = map ? MAP_UNITS_PER_KM : this.unitsPerKm;
    let span = 0;
    for (let i = 0; i < count; i++) {
      this.vec[0] = data.points[i * 3];
      this.vec[1] = data.points[i * 3 + 1];
      this.vec[2] = data.points[i * 3 + 2];
      this.toWorld(this.vec, units, this.scratch);
      span = Math.max(span, this.scratch.length());
      this.scratch.toArray(orbit.world, i * 3);
    }
    orbit.data = data;
    orbit.builtAt = tMs;
    orbit.enlarged = enlarged;
    path.span = span;
    this.rebaseOrbit(path, item);
    this.threadOrbit(path, item, tMs);
  }

  /**
   * Measure a line's points from where its body is now. The graphics card works in 32-bit
   * numbers, good to one part in sixteen million: measured from the Sun, Neptune's orbit (4.5
   * million units out) would come in steps of half a unit, 500 km, and so would the camera's
   * own place beside it, so the line would jump about as the view turned. Measured from the
   * body, the numbers near the body are small and exact; the far side of the orbit is still
   * coarse, and is never seen from close by. Done again whenever the body has moved 64 of its
   * own radii from the point the line was measured from (threadOrbit).
   */
  private rebaseOrbit(path: Path, item: Item): void {
    const orbit = path.orbit;
    if (!orbit) return;
    path.base.copy(item.at);
    if (path.anchor) path.base.sub(path.anchor.at);
    const { x, y, z } = path.base, world = orbit.world, samples = orbit.samples;
    for (let i = 0; i < world.length; i += 3) {
      samples[i] = world[i] - x;
      samples[i + 1] = world[i + 1] - y;
      samples[i + 2] = world[i + 2] - z;
    }
    orbit.stretch = -2; // (the line's own copy is filled again by threadOrbit)
  }

  /**
   * Run a body's orbit line through the body. Between two samples the line is a straight chord,
   * and a chord of Neptune's orbit passes 43,000 km inside the true curve: seen from beside the
   * planet, it would not be on its own orbit. So the line has more points than it has samples:
   * each frame one is put where the body is, between the two samples either side of it, and
   * while the camera is beside the body a ladder of others at 4, 16, 64 … radii along the true
   * path either way (space/mapScale.ts, THREAD_STEPS, which says why). Points of the ladder
   * that are not wanted (the camera is far off, or they would lie beyond the next sample) sit
   * on the sample on their side, where they add nothing.
   */
  private threadOrbit(path: Path, item: Item, tMs: number): void {
    const orbit = path.orbit;
    if (!orbit) return;
    this.scratch.copy(item.at).sub(path.base);
    if (path.anchor) this.scratch.sub(path.anchor.at);
    if (this.scratch.length() > 64 * item.base) {
      this.rebaseOrbit(path, item);
      this.scratch.set(0, 0, 0);
    }
    const position = path.line.geometry.getAttribute('position') as THREE.BufferAttribute;
    const array = position.array as Float32Array;
    const samples = orbit.samples, times = orbit.data.times;
    const stretch = orbitStretch(orbit.data, tMs);
    const at = stretch < 0 ? 0 : stretch + 1; // how many samples come before the threaded points
    // The whole line is written again only when the body has moved on to another stretch of it,
    // or the line was sampled or measured afresh (renewOrbit, rebaseOrbit: both leave stretch at
    // −2); otherwise only the threaded points change, and only they are sent (changed).
    const whole = stretch !== orbit.stretch;
    if (whole) {
      array.set(samples.subarray(0, at * 3), 0);
      array.set(samples.subarray(at * 3), (at + THREADED) * 3);
      orbit.stretch = stretch;
    }
    if (stretch < 0) {
      // Off the sampled trip (until the line is renewed): every threaded point doubles the first sample.
      for (let i = 0; i < THREADED; i++) array.set(samples.subarray(0, 3), i * 3);
      changed(position, 0, whole ? array.length : THREADED * 3);
      return;
    }
    const middle = at + THREAD_STEPS;
    const hereX = this.scratch.x, hereY = this.scratch.y, hereZ = this.scratch.z;
    array[middle * 3] = hereX;
    array[middle * 3 + 1] = hereY;
    array[middle * 3 + 2] = hereZ;
    // The ladder, only while the camera is nearer the body than the stretch of line is long.
    const k = stretch * 3;
    const chord = Math.hypot(samples[k + 3] - samples[k], samples[k + 4] - samples[k + 1], samples[k + 5] - samples[k + 2]);
    const span = times[stretch + 1] - times[stretch];
    const beside = item.base > 0 && chord > 0 && this.camera.position.distanceTo(item.pos) < chord;
    const map = this.where?.kind === 'system';
    const units = map ? MAP_UNITS_PER_KM : this.unitsPerKm;
    const enlarged = map && this.options.enlarged;
    for (let j = 1; j <= THREAD_STEPS; j++) {
      const dt = beside ? (threadReach(item.base, j) / chord) * span : Infinity; // (the time it takes the body to go that far)
      for (const side of [-1, 1]) {
        const slot = (middle + side * j) * 3;
        const when = tMs + side * dt;
        if (when > times[stretch] && when < times[stretch + 1]) {
          this.toWorld(drawnOffsetKm(orbit.id, when, enlarged, this.vec), units, this.scratch).sub(path.base).toArray(array, slot);
        } else {
          const sample = side < 0 ? k : k + 3;
          array[slot] = samples[sample];
          array[slot + 1] = samples[sample + 1];
          array[slot + 2] = samples[sample + 2];
        }
      }
    }
    if (whole) changed(position, 0, array.length);
    else changed(position, at * 3, THREADED * 3);
  }

  /** Renew the paths only (a long way on in time); the worlds, their maps and the camera stay as they are. */
  private refreshLines(tMs: number): void {
    for (const { line } of this.lines) {
      line.removeFromParent();
      line.geometry.dispose();
      (line.material as THREE.Material).dispose();
    }
    this.lines = [];
    this.drawLines(tMs);
    this.builtAt = tMs;
  }

  private craftLine(item: Item, tMs: number): void {
    if (item.target.kind !== 'craft') return;
    const craft = item.target.craft;
    const motion = craft.motion;
    if (motion.type === 'surface') return;
    const map = this.where?.kind === 'system';
    const units = map ? MAP_UNITS_PER_KM : this.unitsPerKm;
    // Stored from where the craft is now (see renewOrbit for why): nothing to take off in a place.
    const base = map ? item.at.clone() : new THREE.Vector3();
    const at = (t: number) => this.toWorld(craftPosition(craft, t, this.vec).pos, units, this.scratch);
    let points: Float32Array;
    let closed = false;
    if (motion.type === 'samples') {
      const total = motion.xyz.length / 3;
      const count = Math.min(total, 360);
      points = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) at(motion.t0Ms + (motion.stepMs * i * (total - 1)) / Math.max(1, count - 1)).sub(base).toArray(points, i * 3);
    } else {
      const period = craftPeriodMs(craft);
      if (period !== null && period < 40 * 365.25 * DAY) {
        points = this.sampleOrbit(period, tMs, at, base);
        closed = true;
      } else {
        // Leaving for good (or on a very long orbit): where it has come from and where it is going.
        const span = 8 * 365.25 * DAY;
        points = new Float32Array(160 * 3);
        for (let i = 0; i < 160; i++) at(tMs - span / 2 + (span * i) / 159).sub(base).toArray(points, i * 3);
      }
    }
    this.addLine(points, item.key, craft.passing ? [0.78, 0.7, 0.62] : craft.status === 'silent' ? [0.5, 0.56, 0.66] : [1, 0.78, 0.46], 0.34, null, closed).base.copy(base);
  }

  private addLine(points: Float32Array, key: string, color: readonly number[], opacity: number, anchor: Item | null, closed: boolean): Path {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(points, 3));
    const material = new THREE.LineBasicMaterial({ color: new THREE.Color(color[0], color[1], color[2]), transparent: true, opacity, depthWrite: false });
    const line = closed ? new THREE.LineLoop(geometry, material) : new THREE.Line(geometry, material);
    line.frustumCulled = false;
    line.layers.set(GUIDE_LAYER); // a guide, not a thing: the dome's picture can leave it out
    line.onBeforeRender = (renderer) => {
      if (renderer !== this.kit.renderer) SHARED = true; // (see changed)
    };
    this.content.add(line);
    const path: Path = { line, key, anchor, base: new THREE.Vector3(), span: 0, orbit: null };
    this.lines.push(path);
    return path;
  }

  /**
   * The markers: every body and craft as a mark of a FIXED SIZE ON SCREEN, in one draw call. At
   * true scale this is what there is to see of nearly everything: from a view that holds two
   * planets, both are far smaller than a pixel.
   *
   * A craft is a soft amber dot (as it always was). A BODY is a small picture of itself, drawn
   * in the fragment shader: the square of the point sprite is read as a sphere seen from the
   * camera (its normal from gl_PointCoord), that normal is turned into the body's own axes to
   * find the place on its map (the atlas, above), and the place is lit as bodyMesh.ts lights
   * the body, with the Sun where it truly is from that body. So a marker shows the body's
   * phase and the side it is showing, and the hand-over to the real disc changes nothing but
   * the size. Saturn's has its rings, in proportion to its globe: where the line of sight
   * through a pixel meets the ring plane, and whether the globe is in front. A body with no map
   * (and every body on the 'fast' setting, which loads none) is the same lit ball in its plain
   * colour. The night side has a faint fill, more than the body's own, so that a thin crescent
   * still reads as a round world against black. Nothing is drawn round a globe: no outline and
   * no glow (planets had a coloured ring at first, which the owner found looked like a
   * highlight round every planet; until 1.0.3 a planet was a dot in its own colour and a moon
   * a white one). Every planet's globe is the same size and every moon's or dwarf planet's a
   * smaller one (GLOBE_PX, MOON_PX): a marker is a symbol, not a size.
   *
   * The vertex shader works out how big the body's real disc is for whichever camera is
   * drawing (the planetarium dome's cube faces as well as this window: `uPxPerRad` is set for
   * each as it draws) and fades the mark out between 6 and 10 pixels, as the disc becomes
   * something to look at; nothing is ever drawn larger than it is. A planet's globe is 11 px
   * across and the disc it gives way to 12 to 20, so the two are near enough the same size as
   * they cross. What the pointer is on, and what is being looked at, has its mark grown a little
   * (`aLit`, eased in updateMarks: a globe by a quarter, a craft's dot by half); nothing is
   * brightened.
   *
   * No depth test: a mark at the centre of a sphere would be hidden by that sphere's own near
   * side. What is behind a body is worked out in updateTags (`clear`) and its mark switched off.
   */
  private buildMarks(): void {
    const count = this.items.length;
    if (count === 0) return;
    const colors = new Float32Array(count * 3), shapes = new Float32Array(count), looks = new Float32Array(count * 2), rims = new Float32Array(count * 3), rings = new Float32Array(count * 2);
    this.items.forEach((item, i) => {
      if (item.target.kind === 'craft') {
        const craft = item.target.craft;
        colors.set(craft.site ? [0.74, 0.86, 1] : craft.passing ? [0.78, 0.7, 0.62] : craft.status === 'silent' ? [0.55, 0.62, 0.74] : [1, 0.84, 0.56], i * 3);
        return;
      }
      const body = item.target.body;
      shapes[i] = body.kind === 'planet' || body.kind === 'star' ? 1 : 2;
      colors.set(body.color, i * 3);
      const look = lookOf(body.id);
      looks.set([look.haze, look.gain], i * 2);
      rims.set(look.rim, i * 3);
    });
    const geometry = new THREE.BufferGeometry();
    // Drawn craft first, then moons and dwarf planets, then planets: where marks fall on one
    // another, the one that matters more is on top (from the inner planets' view the craft at
    // the Earth's Lagrange points sit on its globe, and their dots hid it).
    const layer = (shape: number): number => (shape === 1 ? 2 : shape === 2 ? 1 : 0);
    geometry.setIndex(this.items.map((_, i) => i).sort((a, b) => layer(shapes[a]) - layer(shapes[b]) || a - b));
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('aShape', new THREE.BufferAttribute(shapes, 1));
    geometry.setAttribute('aLook', new THREE.BufferAttribute(looks, 2));
    geometry.setAttribute('aRim', new THREE.BufferAttribute(rims, 3));
    geometry.setAttribute('aRing', new THREE.BufferAttribute(rings, 2));
    geometry.setAttribute('aRadius', new THREE.BufferAttribute(new Float32Array(count), 1));
    geometry.setAttribute('aShow', new THREE.BufferAttribute(new Float32Array(count), 1));
    geometry.setAttribute('aLit', new THREE.BufferAttribute(new Float32Array(count), 1));
    geometry.setAttribute('aCell', new THREE.BufferAttribute(new Float32Array(count).fill(-1), 1));
    // The body's own axes (longitude 0 and north; the third is theirs crossed) and the way to the Sun, this frame.
    for (const name of ['aAxisX', 'aAxisY', 'aSun']) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    const uniforms: Record<string, THREE.IUniform> = {
      // (uPixelRatio by that name: the dome finds point sprites by it and draws them larger.)
      uPixelRatio: { value: 1 },
      uPxPerRad: { value: 1000 },
      uPictures: { value: this.options.pictures ? 1 : 0 },
      uAtlas: { value: atlas().texture },
      uRingMap: { value: null },
      uHasRing: { value: 0 },
    };
    this.marks = new THREE.Points(geometry, new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute float aShape;   // 0 a craft's dot, 1 a planet's globe, 2 a moon's or dwarf planet's smaller globe
        attribute vec2 aLook;     // the body's haze and gain (bodyMesh.ts, LOOKS)
        attribute vec3 aRim;      // the glow of its air along the sunlit limb, colour times strength (the same)
        attribute vec2 aRing;     // its rings' inner and outer radius, in radii of the globe (0: none)
        attribute float aRadius;  // the body's drawn radius, scene units (0 for a craft)
        attribute float aShow;    // 0: switched off (hidden behind something, a moon not yet clear of its planet…)
        attribute float aLit;     // 0…1: how far it has grown (pointed at, or the one being looked at; eased in updateMarks)
        attribute float aCell;    // which cell of the atlas holds its map (−1: none, its plain colour)
        attribute vec3 aAxisX;    // the body's longitude 0 and its north pole, world axes (the third axis is X × Y, as light() builds it)
        attribute vec3 aAxisY;
        attribute vec3 aSun;      // the way to the Sun from the body, world axes
        uniform float uPixelRatio;
        uniform float uPxPerRad;
        uniform float uPictures;  // 1: a body's mark is its picture; 0: the plain dot (Layers → "Planet pictures")
        varying vec3 vColor;
        varying vec4 vKind;       // shape, opacity, atlas cell, the sprite's half-width in radii of the globe
        varying vec4 vLook;       // haze, gain, the rings' inner and outer radius
        varying float vEdge;      // the globe's radius in pixels of the picture being drawn (to soften its edge by one pixel)
        varying vec3 vToX;        // the sprite's right, up and towards-the-eye, in the body's own axes
        varying vec3 vToY;
        varying vec3 vToZ;
        varying vec3 vSun;        // the way to the Sun and the body's north pole, in the sprite's axes
        varying vec3 vPole;
        varying vec3 vRim;
        void main() {
          vColor = aColor;
          vRim = aRim;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          // The real disc's radius on screen, pixels: the mark gives way to it between 6 and 10.
          float disc = aRadius * uPxPerRad / max(length(mv.xyz), 1.0e-9);
          float alpha = aShow * (1.0 - smoothstep(6.0, 10.0, disc));
          float globe = aShape < 0.5 ? 7.0 : (aShape < 1.5 ? ${GLOBE_PX.toFixed(1)} : ${MOON_PX.toFixed(1)}) * (1.0 + ${GLOBE_GROW.toFixed(2)} * aLit);
          // A globe's sprite has room for its rings, and a pixel all round for its softened edge.
          float reach = aShape < 0.5 ? 1.0 : max(1.0, aRing.y) + 2.0 / globe;
          vKind = vec4(aShape, alpha, aCell, reach);
          vLook = vec4(aLook, aRing);
          vEdge = 0.5 * globe * uPixelRatio;
          // The sprite's own axes, in the camera's: towards the eye, and the picture's right and
          // up square to that. Then in the world's (the camera's turn undone), for whichever
          // camera this is; then in the body's.
          vec3 zc = -mv.xyz / max(length(mv.xyz), 1.0e-9);
          vec3 xc = vec3(1.0, 0.0, 0.0) - zc * zc.x;
          xc = xc / max(length(xc), 1.0e-6);
          vec3 yc = cross(zc, xc);
          vec3 xw = xc * mat3(viewMatrix), yw = yc * mat3(viewMatrix), zw = zc * mat3(viewMatrix); // (v * M: by M's transpose, the turn's inverse)
          vec3 axisZ = cross(aAxisX, aAxisY);
          vToX = vec3(dot(xw, aAxisX), dot(xw, aAxisY), dot(xw, axisZ));
          vToY = vec3(dot(yw, aAxisX), dot(yw, aAxisY), dot(yw, axisZ));
          vToZ = vec3(dot(zw, aAxisX), dot(zw, aAxisY), dot(zw, axisZ));
          vSun = vec3(dot(aSun, xw), dot(aSun, yw), dot(aSun, zw));
          vPole = vec3(dot(aAxisY, xw), dot(aAxisY, yw), dot(aAxisY, zw));
          // (The plain dots, with pictures off, are the marks as they were before 1.0.3: a planet's
          // 11 px, a moon's 9, grown by half under the pointer.)
          // (Not named "dot": that is a built-in function, and a stricter compiler refuses to hide it.)
          float dotPx = aShape < 0.5 ? 7.0 : aShape < 1.5 ? 11.0 : 9.0;
          gl_PointSize = (aShape < 0.5 || uPictures < 0.5 ? dotPx * (1.0 + ${DOT_GROW.toFixed(2)} * aLit) : globe * reach) * uPixelRatio;
          gl_Position = alpha > 0.004 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0); // (off: outside the picture)
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uAtlas;
        uniform sampler2D uRingMap;
        uniform float uHasRing;
        uniform float uPictures;
        varying vec3 vColor;
        varying vec4 vKind;
        varying vec4 vLook;
        varying float vEdge;
        varying vec3 vToX;
        varying vec3 vToY;
        varying vec3 vToZ;
        varying vec3 vSun;
        varying vec3 vPole;
        varying vec3 vRim;
        void main() {
          vec2 q = (gl_PointCoord - 0.5) * 2.0;
          if (vKind.x < 0.5) {
            float r = length(q);
            float core = 1.0 - smoothstep(0.45, 0.7, r);
            float halo = (1.0 - smoothstep(0.5, 1.0, r)) * 0.35;
            gl_FragColor = vec4(clamp(vColor * (core * 1.25 + halo), 0.0, 2.0), clamp(max(core, halo) * vKind.y, 0.0, 1.0));
            return;
          }
          if (uPictures < 0.5) {
            // The plain dot: a planet's colour at full strength or a moon's white, with a dark rim
            // so that it still reads in front of a sunlit planet; a planet's is fuller within its square.
            float r = length(q);
            float planet = step(vKind.x, 1.5);
            vec3 tone = planet > 0.5 ? vColor / max(max(vColor.r, vColor.g), max(vColor.b, 1.0e-3)) : vec3(0.93, 0.95, 1.0);
            float core = 1.0 - smoothstep(mix(0.4, 0.5, planet), mix(0.6, 0.7, planet), r);
            float rim = (1.0 - smoothstep(mix(0.6, 0.7, planet), 0.95, r)) * 0.5;
            gl_FragColor = vec4(clamp(tone * core, 0.0, 2.0), clamp(max(core, rim) * vKind.y, 0.0, 1.0));
            return;
          }
          // A globe. p: this pixel, in radii of the globe, x to the right and y up.
          vec2 p = vec2(q.x, -q.y) * vKind.w;
          float r = length(p);
          float height = sqrt(max(1.0 - r * r, 0.0));              // how far towards the eye the sphere's surface is here
          vec3 n = r < 1.0 ? vec3(p, height) : vec3(p / max(r, 1.0e-6), 0.0);
          // The place on the map, as three.js lays a sphere out (bodyMesh.ts): longitude 0 on the
          // body's +X in the middle of the map, north at the top.
          vec3 local = n.x * vToX + n.y * vToY + n.z * vToZ;
          float east = abs(local.x) + abs(local.z) > 1.0e-6 ? atan(local.z, -local.x) : 0.0;
          vec2 uv = vec2(fract(east / 6.2831853 + 1.0), acos(clamp(local.y, -1.0, 1.0)) / 3.14159265);
          float cell = max(vKind.z, 0.0);
          vec2 corner = vec2(mod(cell, ${ATLAS_COLS.toFixed(1)}), floor(cell / ${ATLAS_COLS.toFixed(1)})) * vec2(${(CELL_W + 2 * CELL_PAD).toFixed(1)}, ${(CELL_H + 2 * CELL_PAD).toFixed(1)}) + ${CELL_PAD.toFixed(1)};
          vec3 map = texture2D(uAtlas, (corner + uv * vec2(${CELL_W.toFixed(1)}, ${CELL_H.toFixed(1)})) / vec2(${ATLAS_W.toFixed(1)}, ${ATLAS_H.toFixed(1)})).rgb;
          vec3 albedo = vKind.z < -0.5 ? vColor : map;
          // Lit as the body is (BODY_FRAGMENT in bodyMesh.ts: change both), without its shadows,
          // and with more fill on the night side: a symbol must still read as round.
          float ndl = dot(n, vSun);
          float hard = pow(max(ndl, 0.0), 0.75);
          float soft = clamp((ndl + 0.12) / 1.12, 0.0, 1.0);
          float lit = mix(hard, soft * soft * (3.0 - 2.0 * soft), vLook.x);
          float limb = mix(1.0, 0.42 + 0.58 * pow(max(n.z, 0.0), 0.55), vLook.x);
          vec3 col = albedo * (lit * limb * vLook.y + 0.07);
          // The air's glow along the sunlit limb, as the disc has it, INSIDE the globe: it is what
          // makes the Earth a pale blue world from far off rather than a dark navy speck (its
          // oceans are dark), and the marker then hands over to a disc of the same tone. The
          // disc's thin shell of air outside its edge is left out: on a dozen pixels it would be a ring.
          float edge = 1.0 - clamp(n.z, 0.0, 1.0);
          col += vRim * (edge * edge * edge) * smoothstep(-0.15, 0.4, ndl);
          // The globe, its edge one pixel soft. Nothing round it: no outline and no glow (the owner's rule).
          float disc = clamp((1.0 - r) * vEdge + 0.5, 0.0, 1.0);
          // Colour times cover, and cover: the rings are laid over that, then the two divided again.
          vec3 sum = col * disc;
          float cover = disc;
          // The rings. The line of sight through this pixel meets the ring plane (square to the
          // pole) at depth h towards the eye; the picture is read for every pixel and masked
          // afterwards (bodyMesh.ts says why).
          float tilt = abs(vPole.z) > 1.0e-3 ? vPole.z : 1.0e-3;
          float h = -dot(p, vPole.xy) / tilt;
          vec3 hit = vec3(p, h);
          float across = (length(hit) - vLook.z) / max(vLook.w - vLook.z, 1.0e-6);
          vec4 ring = texture2D(uRingMap, vec2(clamp(across, 0.0, 1.0), 0.5));
          float inFront = r < 1.0 && h < height ? 0.0 : 1.0;      // (behind the globe: hidden by it)
          float there = uHasRing * step(1.0e-6, vLook.w) * step(0.0, across) * step(across, 1.0) * step(1.0e-3, abs(vPole.z)) * inFront;
          float along = dot(hit, vSun);
          float shade = along < 0.0 ? smoothstep(0.97, 1.03, length(hit - vSun * along)) : 1.0; // the planet's shadow across them
          float sunSide = dot(vSun, vPole);
          float sameFace = sunSide * vPole.z >= 0.0 ? 1.0 : 0.3 * (1.0 - ring.a * 0.6);
          float ringCover = ring.a * there;
          sum = mix(sum, ring.rgb * shade * sameFace * (0.5 + 0.6 * abs(sunSide)), ringCover);
          cover = mix(cover, 1.0, ringCover);
          gl_FragColor = vec4(clamp(sum / max(cover, 1.0e-4), 0.0, 2.0), clamp(cover * vKind.y, 0.0, 1.0));
        }`,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    }));
    this.marks.frustumCulled = false;
    this.marks.renderOrder = 5;
    // How many pixels a radian is for the camera about to draw, in the pixels the marks are
    // sized in: this window's, a face of the dome's cube (which also draws the marks larger, by
    // its dot scale), the small buffer of prewarm. The hand-over to the true disc is then at the
    // same share of a mark's size in every picture.
    this.marks.onBeforeRender = (renderer, _scene, camera) => {
      const target = renderer.getRenderTarget();
      const height = target ? target.height : renderer.getDrawingBufferSize(drawingSize).y;
      uniforms.uPxPerRad.value = ((height / 2) * camera.projectionMatrix.elements[5]) / Math.max(uniforms.uPixelRatio.value as number, 1e-6);
    };
    this.content.add(this.marks);
    // Saturn's rings on its marker: the same strip its globe wears (not on 'fast', which gives the globe none).
    const marks = this.marks;
    this.items.forEach((item, i) => {
      const body = item.target.kind === 'body' ? item.target.body : null;
      const ring = body ? IMAGERY[body.id]?.ring : undefined;
      if (!body || !ring || this.kit.quality === 'fast') return;
      this.loadMap(ring.strip, (strip) => {
        if (!strip || this.marks !== marks) return;
        (geometry.getAttribute('aRing') as THREE.BufferAttribute).setXY(i, ring.innerKm / body.radiusKm, ring.outerKm / body.radiusKm).needsUpdate = true;
        uniforms.uRingMap.value = strip;
        uniforms.uHasRing.value = 1;
      });
    });
  }

  /** The globe's day map, which the Earth wears here (see EARTH_DAY); null if the globe has none. */
  private earthDay(): THREE.Texture | null {
    if (EARTH_DAY === undefined) {
      EARTH_DAY = null;
      this.host.earthDay((texture) => {
        const old = EARTH_DAY;
        EARTH_DAY = texture;
        // The globe swaps in its 4096 map and frees the first one straight after this: every
        // view wearing the old one changes over now (left on it, the freed map would be sent to
        // the graphics card again at the next frame, and kept: the copy this is here to avoid).
        if (!old || old === texture) return;
        for (const view of VIEWS) {
          for (const item of view.items) if (item.mesh?.uniforms.uMap.value === old) item.mesh.setMap(texture);
        }
      });
    }
    return EARTH_DAY;
  }

  /** Is a map in use by any body of this view? */
  private using(texture: THREE.Texture): boolean {
    return this.items.some((item) => item.mesh && Object.values(item.mesh.uniforms).some((uniform) => uniform.value === texture));
  }

  /** Fetch a map once for all views (see MAPS). `ready` gets null if it cannot be fetched. */
  private loadMap(address: string, ready: (texture: THREE.Texture | null) => void): void {
    const kept = MAPS.get(address);
    if (kept) {
      MAPS.delete(address);
      MAPS.set(address, kept); // most recently used last
      ready(kept);
      return;
    }
    const waiting = WAITING.get(address);
    if (waiting) {
      waiting.push(ready);
      return;
    }
    WAITING.set(address, [ready]);
    const done = (texture: THREE.Texture | null) => {
      const callbacks = WAITING.get(address) ?? [];
      WAITING.delete(address);
      for (const callback of callbacks) callback(texture);
    };
    const keep = (texture: THREE.Texture) => {
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = this.kit.quality === 'fast' ? 1 : Math.min(8, this.kit.renderer.capabilities.getMaxAnisotropy());
      texture.wrapS = THREE.RepeatWrapping; // the map joins up across longitude 180°
      texture.flipY = false; // see the vertex shader in bodyMesh.ts
      texture.needsUpdate = true;
      MAPS.set(address, texture);
      const limit = this.host.isPhone() ? 16 : 40;
      for (const [old, stale] of MAPS) {
        if (MAPS.size <= limit) break;
        if (VIEWS.some((view) => view.using(stale))) continue;
        stale.dispose();
        MAPS.delete(old);
      }
      // Hand it to the graphics card in an idle moment, BEFORE anything draws with it: left to
      // the first frame that uses it, a 4096-pixel map costs that frame tens of milliseconds,
      // and that frame is usually in the middle of a camera move.
      idle(() => {
        this.kit.renderer.initTexture(texture);
        done(texture);
      });
    };
    // Decoded off the main thread where the browser can (as render/tiles.ts does); otherwise the ordinary way.
    const guess = address.endsWith(GUESS_TAG);
    const file = guess ? address.slice(0, -GUESS_TAG.length) : address;
    if (typeof createImageBitmap === 'function') {
      fetch(file)
        .then((response) => (response.ok ? response.blob() : Promise.reject(new Error(String(response.status)))))
        .then((blob) => createImageBitmap(blob))
        .then((bitmap) => (guess ? fillUnseen(bitmap) : bitmap))
        .then((bitmap) => keep(new THREE.Texture(bitmap as unknown as HTMLImageElement)))
        .catch(() => done(null));
    } else {
      new THREE.TextureLoader().load(file, keep, undefined, () => done(null)); // (no guess without image bitmaps)
    }
  }

  /**
   * Do the first-time work of drawing this view now, out of sight: compile its shaders and send
   * its shapes to the graphics card by drawing it once into a tiny buffer. Called in an idle
   * moment after a view is built, so the frame in which it first appears (always in the middle
   * of a change of scene) has nothing left to set up.
   */
  prewarm(): void {
    if (!this.where) return;
    const renderer = this.kit.renderer;
    this.camera.updateMatrixWorld();
    this.backdrop.position.copy(this.camera.position);
    renderer.compile(this.scene, this.camera);
    const tiny = (WARM ??= new THREE.WebGLRenderTarget(32, 32, { type: THREE.HalfFloatType }));
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(tiny);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(before);
  }

  // ---- every frame ---------------------------------------------------------------------------

  /**
   * Where everything is at `tMs`: each item's `at` (and, at a place, where the sunlight comes
   * from), then `pos`, the same measured from the floating origin as it stands. All positions
   * are true: the ephemeris times the view's scale, with nothing squeezed or moved aside.
   */
  private locate(tMs: number): void {
    const where = this.where;
    if (!where) return;
    this.nowT = tMs;
    if (where.kind === 'place') {
      const centre = where.body;
      // Sunlight comes from where the Sun is as seen from this body.
      const toSun = bodyPosition(centre, tMs, this.vec);
      this.sunKm = Math.hypot(toSun[0], toSun[1], toSun[2]);
      if (centre !== 'sun') this.toWorld(toSun, -1, this.sunDir).normalize();
      for (const item of this.items) {
        if (item.target.kind === 'body') {
          if (item.centre) item.at.set(0, 0, 0);
          else this.toWorld(bodyRelative(item.target.body.id, centre, tMs, this.vec), this.unitsPerKm, item.at);
          item.shown = this.wanted(item);
        } else {
          const craft = item.target.craft;
          const state = craftPosition(craft, tMs, this.vec);
          this.toWorld(state.pos, this.unitsPerKm, item.at);
          // Something on the ground stands a hair above it: the close-up ground (render/tiles.ts)
          // is drawn as patches lifted up to 0.11 % of the radius, and would bury it otherwise.
          if (craft.motion.type === 'surface') item.at.multiplyScalar(1.0014);
          // From the Sun, only what the true-scale view reaches: the far probes belong on the solar system.
          // A passing asteroid is here only for the few days its path is known for.
          item.shown = (centre !== 'sun' || item.at.length() < 60000) && !(craft.passing && state.held) && this.wanted(item);
        }
      }
    } else {
      const enlarged = this.options.enlarged;
      for (const item of this.items) {
        if (item.target.kind === 'body') this.toWorld(drawnPositionKm(item.target.body.id, tMs, enlarged, this.vec), MAP_UNITS_PER_KM, item.at);
        else this.toWorld(craftPosition(item.target.craft, tMs, this.vec).pos, MAP_UNITS_PER_KM, item.at);
        item.shown = this.wanted(item);
      }
    }
    for (const item of this.items) item.pos.copy(item.at).sub(this.origin);
  }

  /** Once the camera (and with it the floating origin) is where it will be this frame: put each body's mesh there, turned and lit. */
  private dress(tMs: number): void {
    const where = this.where;
    if (!where) return;
    if (where.kind === 'place') {
      const sunSize = this.sunKm > 1 ? SUN_RADIUS_KM / this.sunKm : 0.0046;
      for (const item of this.items) {
        if (!item.mesh) continue;
        item.mesh.mesh.visible = item.shown;
        this.light(item, tMs, this.sunDir, sunSize);
      }
      return;
    }
    // On the solar system each body is lit from where the Sun truly is from it, and the Sun is
    // as wide in its sky as it truly is (which is what softens the edges of shadows).
    const sunRadius = SUN_RADIUS_KM * MAP_UNITS_PER_KM;
    for (const item of this.items) {
      if (!item.mesh) continue;
      item.mesh.mesh.visible = item.shown;
      const far = item.at.length();
      if (far < 1e-6) this.scratch.set(1, 0, 0);
      else this.scratch.copy(item.at).multiplyScalar(-1 / far);
      this.light(item, tMs, this.scratch, far > sunRadius ? sunRadius / far : 0.0046);
    }
    if (this.sun) {
      this.corona.position.copy(this.sun.pos);
      this.corona.scale.setScalar(this.sun.radius * 5.2);
      this.corona.visible = this.sun.shown;
    }
  }

  /** Everything where it is at `tMs`, drawn from the origin as it stands (a build, or just before the camera is sent somewhere). */
  private place(tMs: number): void {
    this.locate(tMs);
    this.dress(tMs);
  }

  /** Is a craft (or landing site) switched on in Layers? What is being looked at always is. */
  private wanted(item: Item): boolean {
    if (item.centre || (this.focus && targetKey(this.focus) === item.key)) return true;
    if (item.target.kind === 'body') return item.target.body.kind !== 'moon' || this.options.moons;
    return item.target.craft.site ? this.options.sites : this.options.craft;
  }

  /** Position, spin and light one body. */
  private light(item: Item, tMs: number, sunDir: THREE.Vector3, sunSize: number): void {
    const mesh = item.mesh!;
    const body = (item.target as { body: Body }).body;
    const axes = bodyAxes(body.id, tMs);
    const x = this.toWorld(axes.prime, 1, new THREE.Vector3()).normalize();
    const y = this.toWorld(axes.pole, 1, new THREE.Vector3()).normalize();
    // Longitude 0 on +X, north on +Y: the same layout as the Earth in the tracker (CLAUDE.md, "Coordinate frames").
    mesh.mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)));
    mesh.mesh.position.copy(item.pos);
    const u = mesh.uniforms;
    (u.uSunDir.value as THREE.Vector3).copy(sunDir);
    (u.uCentre.value as THREE.Vector3).copy(item.pos);
    (u.uPole.value as THREE.Vector3).copy(y);
    u.uSunSize.value = sunSize;
    // Everything else here that could come between this body and the Sun: at a place, all of its
    // bodies; on the solar system, the body's own family (a planet and its moons). The biggest
    // first: a planet with a dozen moons has room for six shadows, and Titan's crossing Saturn
    // matters more than a 90-kilometre rock's. A flattened planet casts the shadow of a ball of
    // its EQUATORIAL radius (right for moons, which keep to the equator's plane). Bodies drawn
    // enlarged cast none: their sizes and gaps are not the real ones, and neither would the shadows be.
    const occluders = u.uOcc.value as THREE.Vector4[];
    let count = 0;
    const casters = this.where?.kind === 'place' ? this.casters : this.options.enlarged ? [] : item.family;
    for (const other of casters) {
      if (other === item || !other.shown || count >= MAX_OCCLUDERS) continue;
      occluders[count++].set(other.pos.x, other.pos.y, other.pos.z, other.radius * other.bulge);
    }
    u.uOccCount.value = count;
  }

  /**
   * The depth range of the solar system, set every frame from what is in the picture. Distances
   * there run from a few scene units (beside a moon) to tens of millions (Voyager), and a
   * 24-bit depth buffer spends nearly all of its steps just beyond the near plane: the further
   * out that plane, the finer the depth everywhere behind it. So it is put at A TENTH OF THE
   * DISTANCE TO THE NEAREST SURFACE, whichever body that is, and the far plane just beyond the
   * farthest thing. A step of depth at distance z is then z² / (near × 2²⁴): beside the Earth,
   * 5 radii out, 16 m at the planet and 4 km at the Moon; beside Phobos, 5 km at Mars behind
   * it. Bodies are thousands of kilometres apart, so nothing flickers, and an orbit line
   * meets its planet cleanly. (Half the distance was tried first, for depth ten times finer
   * still: an orbit line that ran towards the camera was then cut off in mid-picture, a line
   * being the one thing that can be nearer than the nearest surface.) The stars are a shell
   * of fixed radius round the camera (render/sky.ts): scaled here to sit between the planes.
   */
  private tuneDepth(): void {
    const eye = this.camera.position;
    const toTarget = Math.max(eye.distanceTo(this.controls.target), 1e-6);
    let clear = toTarget, far = toTarget;
    for (const item of this.items) {
      if (!item.shown) continue;
      const distance = eye.distanceTo(item.pos), reach = item.radius * item.reach;
      // One position that is not a number would make the whole range NaN and blank the picture,
      // stars and all (Dec 2026, a craft with an empty orbit in deep.json): leave it out.
      if (!Number.isFinite(distance + reach)) continue;
      clear = Math.min(clear, distance - reach);
      far = Math.max(far, distance + reach);
    }
    const near = Math.max(clear * NEAR_SHARE, toTarget * 1e-5, 1e-6);
    this.camera.userData.depth = true; // SceneKit then leaves this camera's near plane alone (scene.ts, tuneNear)
    if (Math.abs(near - this.camera.near) > near * 0.05 || Math.abs(far * 2 - this.camera.far) > far * 0.1) {
      this.camera.near = near;
      this.camera.far = far * 2;
      this.camera.updateProjectionMatrix();
    }
    this.backdrop.scale.setScalar((far * 1.2) / 3200);
  }

  private get pixelsPerRadian(): number {
    return window.innerHeight / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
  }

  /**
   * One frame. With `slave`, the camera is not this view's own to move: it is held where
   * another scene's camera is, relative to the body `slave.key` (see the header), which is how
   * the two scenes of a dissolve are kept showing the same picture.
   */
  update(dt: number, tMs: number, realSeconds: number, slave: { key: string | null; pose: Pose } | null = null): void {
    if (!this.where) return;
    // Craft paths are drawn from "now"; after a long jump in time they would be stale. (A planet's
    // or a moon's line is renewed on its own, every quarter of a trip: updateLines.)
    if (Math.abs(tMs - this.builtAt) > 120 * DAY) this.refreshLines(tMs);
    const map = this.where.kind === 'system';
    this.locate(tMs);
    const focusItem = this.focus ? this.item(targetKey(this.focus)) : null;

    const ease = 1 - Math.exp(-dt * 5);
    if (Math.abs(this.shift.wantX - this.shift.x) + Math.abs(this.shift.wantY - this.shift.y) > 0.0005) {
      this.shift.x += (this.shift.wantX - this.shift.x) * ease;
      this.shift.y += (this.shift.wantY - this.shift.y) * ease;
      this.applyShift();
    }
    if (slave) this.adopt(slave.key, slave.pose);
    else this.moveCamera(dt, focusItem);
    if (map) this.tuneDepth();
    this.camera.updateMatrixWorld();
    // The camera, and on the solar system the floating origin with it, are now where they will
    // be drawn from: the meshes, their light and the paths are put there.
    this.dress(tMs);
    for (const item of this.items) if (item.mesh) item.mesh.uniforms.uTime.value = realSeconds;
    this.updateLines(tMs, focusItem);
    if (this.cells) this.cells.position.copy(this.cellsBase).sub(this.origin);
    if (this.ground) {
      // The body turns under a camera that stays put among the stars, so with the clock running
      // fast the ground streams past; the tiles are told the rate and settle for a coarser level.
      const rate = dt > 0 ? Math.abs(tMs - this.lastT) / 1000 / dt : 1;
      this.ground.update(this.camera, this.sunDir, realSeconds, dt, undefined, rate);
    }
    this.lastT = tMs;
    this.backdrop.position.copy(this.camera.position);
    this.backdrop.quaternion.copy(this.frame);

    if (map) this.sunGlow();
    else if (this.sunSprite.visible) {
      // Hidden when a body is in the way: is the line from the camera to the Sun blocked?
      let clear = 1;
      for (const item of this.items) {
        if (!item.mesh) continue;
        const toBody = this.scratch.copy(item.pos).sub(this.camera.position);
        const along = toBody.dot(this.sunDir);
        if (along <= 0) continue;
        const miss = toBody.addScaledVector(this.sunDir, -along).length();
        clear = Math.min(clear, THREE.MathUtils.smoothstep(miss, item.radius * 0.985, item.radius * 1.05));
      }
      this.sunSprite.position.copy(this.camera.position).addScaledVector(this.sunDir, 5000);
      // Smaller and fainter the further out the place is, but never lost: it is the only light there.
      this.sunSprite.scale.setScalar(5000 * THREE.MathUtils.clamp(0.5 / Math.sqrt(Math.max(this.sunKm / AU, 0.2)), 0.12, 0.75));
      (this.sunSprite.material as THREE.SpriteMaterial).opacity = clear;
    }

    this.updateModel(focusItem, tMs, realSeconds);
    this.updateGround(focusItem, tMs);
    this.updateRoverPaths(focusItem, realSeconds);
    this.survey(focusItem);
    if (this.live) this.updateTags(focusItem);
    // The picture moves under a pointer that is not moving (a flight, a fast clock): what the
    // pointer is on is worked out again a few times a second, or its card would name a planet
    // that left the spot long ago.
    const rest = this.rest;
    if (this.live && rest && performance.now() - rest.checked > 200) {
      rest.checked = performance.now();
      const under = this.pick(rest.x, rest.y, false);
      if (under !== this.pointed) {
        this.kit.renderer.domElement.style.cursor = under ? 'pointer' : '';
        this.point(under, rest.x, rest.y);
      }
    }
    this.updateMarks(focusItem);
    this.updateSkyNames();
  }

  /**
   * The Sun on the solar system while its true disc is too small to see (from Neptune's orbit
   * it is a fiftieth of a pixel): a glow of a fixed size on screen where it is, the Sun's
   * marker. It fades out as the disc itself becomes something to look at, and behind any body
   * that hides the Sun.
   */
  private sunGlow(): void {
    const sun = this.sun;
    const material = this.sunSprite.material as THREE.SpriteMaterial;
    if (!sun || !sun.shown) {
      material.opacity = 0;
      return;
    }
    const eye = this.camera.position;
    const ray = this.vecA.copy(sun.pos).sub(eye);
    const far = Math.max(ray.length(), 1e-9);
    ray.divideScalar(far);
    let clear = 1;
    for (const item of this.items) {
      if (!item.mesh || item === sun || !item.shown) continue;
      const toBody = this.scratch.copy(item.pos).sub(eye);
      const along = toBody.dot(ray);
      if (along <= 0 || along >= far) continue;
      const miss = toBody.addScaledVector(ray, -along).length();
      clear = Math.min(clear, THREE.MathUtils.smoothstep(miss, item.radius * 0.985, item.radius * 1.05));
    }
    const disc = (sun.radius / far) * this.pixelsPerRadian;
    this.sunSprite.position.copy(sun.pos);
    this.sunSprite.scale.setScalar(0.075); // (no size attenuation: a share of the picture's height at any distance)
    material.opacity = clear * (1 - THREE.MathUtils.smoothstep(disc, 4, 14));
  }

  /**
   * Each frame, for every path: is it drawn, where from, how bright. A planet's or a moon's
   * orbit is also run through its body (threadOrbit) and sampled afresh once the body is a
   * quarter of a trip from the middle of what was sampled (a few a frame at most: with the clock
   * at a year a second the inner moons' lines simply lag).
   */
  private updateLines(tMs: number, focusItem: Item | null): void {
    const map = this.where?.kind === 'system';
    const enlarged = map && this.options.enlarged;
    const perRadian = this.pixelsPerRadian;
    let renewed = 0;
    for (const path of this.lines) {
      const { line, key, anchor } = path;
      const owner = this.items.find((item) => item.key === key);
      const craft = owner?.target.kind === 'craft' ? owner.target.craft : null;
      const pathless = map && craft !== null && !this.options.allCraft && !LEAVING.has(craft.id);
      // The craft being looked at follows its own switch ("Orbit"), like a selected satellite in the tracker.
      let visible = (owner?.shown ?? true) && (craft && owner === focusItem ? this.options.selOrbit : craft ? this.options.craftOrbits && !pathless : this.options.orbits);
      // A moon's orbit only once it is wide enough on screen to be a path and not a smudge on
      // its planet (it fades in between 20 and 40 pixels across); the moon being looked at, always.
      let fade = 1;
      if (visible && anchor && owner !== focusItem) {
        const wide = (2 * path.span * perRadian) / Math.max(this.camera.position.distanceTo(anchor.pos), 1e-9);
        fade = THREE.MathUtils.smoothstep(wide, MOON_CLEAR_PX, MOON_CLEAR_PX * 2);
        if (fade < 0.01) visible = false;
      }
      line.visible = visible;
      if (!visible) continue;
      if (path.orbit && owner) {
        const stale = Math.abs(tMs - path.orbit.builtAt) > orbitGoodMs(path.orbit.id) || path.orbit.enlarged !== enlarged;
        if (stale && renewed < 3) {
          renewed++;
          this.renewOrbit(path, owner, tMs);
        } else this.threadOrbit(path, owner, tMs);
      }
      line.position.copy(path.base).sub(this.origin);
      if (anchor) line.position.add(anchor.at);
      (line.material as THREE.LineBasicMaterial).opacity = (focusItem?.key === key ? 0.85 : map ? 0.26 : 0.32) * fade;
    }
  }

  // ---- the selected craft's path over the ground, and the ground that can see it -----------------

  private dropTrack(): void {
    if (!this.track) return;
    this.track.removeFromParent();
    this.track.geometry.dispose();
    (this.track.material as THREE.Material).dispose();
    this.track = null;
    this.trackKey = '';
  }

  private updateGround(focusItem: Item | null, tMs: number): void {
    const where = this.where;
    const craft = where?.kind === 'place' && focusItem?.target.kind === 'craft' ? focusItem.target.craft : null;
    const centre = this.item(null);
    const aloft = craft !== null && focusItem !== null && craft.motion.type !== 'surface' && !craft.passing && focusItem.pos.length() > R * 1.002;

    // Footprint: the circle on the ground from which the craft is above the horizon. Seen from
    // the body's centre it lies acos(R / r) away from the point straight under the craft.
    this.footprint.visible = aloft && this.options.selFootprint;
    if (this.footprint.visible && focusItem) {
      const up = focusItem.pos.clone().normalize();
      const reach = Math.acos(Math.min(1, R / focusItem.pos.length()));
      const a = new THREE.Vector3().crossVectors(up, Math.abs(up.y) < 0.9 ? UP : new THREE.Vector3(1, 0, 0)).normalize();
      const b = new THREE.Vector3().crossVectors(up, a);
      const position = this.footprint.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < position.count; i++) {
        const turn = (i / position.count) * Math.PI * 2;
        this.scratch.copy(up).multiplyScalar(Math.cos(reach)).addScaledVector(a, Math.sin(reach) * Math.cos(turn)).addScaledVector(b, Math.sin(reach) * Math.sin(turn)).multiplyScalar(R * 1.006);
        position.setXYZ(i, this.scratch.x, this.scratch.y, this.scratch.z);
      }
      position.needsUpdate = true;
    }

    // Ground track: where the craft is straight above during one trip round, starting a little
    // behind it. The body turns underneath while the craft goes round, so the line is worked
    // out in the body's own turning frame (latitude and longitude at each moment) and hung on
    // the body's mesh; it does not close up, exactly as on the Earth.
    const period = craft ? craftPeriodMs(craft) : null;
    if (!aloft || !craft || !this.options.selTrack || !centre?.mesh || where?.kind !== 'place' || period === null || period > 12 * DAY) {
      this.dropTrack();
      return;
    }
    if (this.trackKey === craft.id && Math.abs(tMs - this.trackAt) < period * 0.03) return;
    this.dropTrack();
    const count = 240;
    const points = new Float32Array(count * 3);
    const east: Vec = [0, 0, 0];
    for (let i = 0; i < count; i++) {
      const t = tMs + period * (i / (count - 1) - 0.06);
      const p = craftPosition(craft, t, this.vec).pos;
      const { pole, prime } = bodyAxes(where.body, t);
      east[0] = pole[1] * prime[2] - pole[2] * prime[1];
      east[1] = pole[2] * prime[0] - pole[0] * prime[2];
      east[2] = pole[0] * prime[1] - pole[1] * prime[0];
      const r = Math.hypot(p[0], p[1], p[2]) || 1;
      const scale = (R * 1.006) / r;
      // The body's own axes: longitude 0 on +X, north on +Y, 90° east on −Z.
      points[i * 3] = (p[0] * prime[0] + p[1] * prime[1] + p[2] * prime[2]) * scale;
      points[i * 3 + 1] = (p[0] * pole[0] + p[1] * pole[1] + p[2] * pole[2]) * scale;
      points[i * 3 + 2] = -(p[0] * east[0] + p[1] * east[1] + p[2] * east[2]) * scale;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(points, 3));
    this.track = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: 0xffb454, transparent: true, opacity: 0.75, depthWrite: false }));
    this.track.frustumCulled = false;
    centre.mesh.mesh.add(this.track);
    this.trackKey = craft.id;
    this.trackAt = tMs;
  }

  // ---- the paths the rovers have driven ----------------------------------------------------------

  /**
   * Lines on the ground where each rover of this place has driven (public/data/rovers.json,
   * NASA's own traverse maps; space/rovers.ts). The file is fetched the first time a place with
   * something standing on its ground is built, so a visitor who never goes to Mars never loads
   * it. Each line is a child of the body's mesh (it turns with the ground) at radius R, and is
   * raised each frame to whatever ground is drawn there (see updateRoverPaths).
   */
  private roverPaths(id: BodyId): void {
    const mesh = this.item(null)?.mesh?.mesh;
    if (!mesh || !this.crafts.some((craft) => craft.centre === id && craft.motion.type === 'surface')) return;
    if (!this.roverWatch) {
      this.roverWatch = true;
      // A newer file (a tab left open overnight): draw the longer paths in place of the old ones.
      onRoversRefresh(() => {
        if (this.where?.kind !== 'place') return;
        this.dropRoverPaths();
        this.roverPaths(this.where.body);
      });
    }
    void loadRovers().then(() => {
      // The view may have moved on, or been rebuilt, while the file was on its way.
      if (this.where?.kind !== 'place' || this.where.body !== id || this.item(null)?.mesh?.mesh !== mesh || this.roverLines.length > 0) return;
      for (const craft of this.crafts) {
        const path = craft.centre === id ? roverPath(craft.id) : null;
        if (!path) continue;
        const position = new Float32Array(path.points.length * 3);
        const anchor = new THREE.Vector3();
        path.points.forEach(([latDeg, lonDeg], i) => {
          const lat = (latDeg * Math.PI) / 180, lon = (lonDeg * Math.PI) / 180;
          // The body's own axes: longitude 0 on +X, north on +Y, 90° east on −Z.
          position[i * 3] = R * Math.cos(lat) * Math.cos(lon);
          position[i * 3 + 1] = R * Math.sin(lat);
          position[i * 3 + 2] = -R * Math.cos(lat) * Math.sin(lon);
          anchor.x += position[i * 3];
          anchor.y += position[i * 3 + 1];
          anchor.z += position[i * 3 + 2];
        });
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
        // Lines take no polygonOffset (WebGL nudges only filled triangles), so the line is kept off
        // the tile patches by height instead; depthWrite off so it never hides what is on it.
        const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: ROVER_PATH, transparent: true, opacity: 0, depthWrite: false }));
        line.visible = false;
        mesh.add(line);
        this.roverLines.push({ line, key: `craft:${craft.id}`, anchor: anchor.setLength(R), checked: -Infinity });
      }
    });
  }

  private dropRoverPaths(): void {
    for (const { line } of this.roverLines) {
      line.removeFromParent();
      line.geometry.dispose();
      (line.material as THREE.Material).dispose();
    }
    this.roverLines = [];
  }

  /**
   * Show a path only once the camera has come down to it: a drive of a few tens of kilometres
   * is a speck from the ordinary view of the whole world, and would read as a stray mark beside
   * the rover's dot. The rover being looked at has its path drawn brighter.
   */
  private updateRoverPaths(focusItem: Item | null, realSeconds: number): void {
    if (this.roverLines.length === 0) return;
    const mesh = this.item(null)?.mesh?.mesh;
    for (const path of this.roverLines) {
      const line = path.line;
      if (!mesh || !this.options.roverPaths) {
        line.visible = false;
        continue;
      }
      const scale = mesh.scale.x || 1;
      const at = this.scratch.copy(path.anchor).applyMatrix4(mesh.matrixWorld);
      // Seen from up to a couple of radii away (a squiggle a few pixels long is still worth seeing:
      // the owner looked from the usual close view and found nothing), and always for the rover
      // being looked at.
      const chosenNow = focusItem?.key === path.key;
      const fade = chosenNow ? 1 : 1 - THREE.MathUtils.smoothstep(at.distanceTo(this.camera.position) / (R * scale), 1.4, 2.6);
      line.visible = fade > 0.01;
      if (!line.visible) continue;
      // The ground drawn here is the body's faceted sphere or a tile patch floating up to 0.11 %
      // above the radius, each level at its own height; the line sits just over whichever it is
      // (a ray straight down, twice a second: the patches change only as they load).
      if (realSeconds - path.checked > 0.5) {
        path.checked = realSeconds;
        line.scale.setScalar((this.groundUnder(at, R * scale * 1.0014) / (R * scale)) * 1.00005);
      }
      const chosen = focusItem?.key === path.key;
      const material = line.material as THREE.LineBasicMaterial;
      material.color.setHex(chosen ? ROVER_PATH_CHOSEN : ROVER_PATH);
      material.opacity = (chosen ? 1 : 0.6) * fade;
    }
  }

  // ---- screening cells --------------------------------------------------------------------------

  /**
   * Draw the cells of the spatial hash that hold something (ui/placeWatch.ts screens the craft
   * of a place with the same grid the tracker uses): `cells` is x, y, z of each cell's centre
   * in ICRF km about the place's body, then 1 if a pair inside the alert distance touches it;
   * `sizeKm` is the cell edge. Null takes the drawing away.
   */
  setCells(cells: Float64Array | null, sizeKm = 0): void {
    if (this.cells) {
      this.cells.removeFromParent();
      this.cells.geometry.dispose();
      (this.cells.material as THREE.Material).dispose();
      this.cells = null;
    }
    if (!cells || cells.length === 0 || !this.where) return;
    const map = this.where.kind === 'system';
    const count = cells.length / 4;
    const position = new Float32Array(count * 24 * 3), color = new Float32Array(count * 24 * 3);
    // The twelve edges of a cube, as pairs of corners (each corner a sign for x, y, z).
    const corners = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
    const edges = [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7];
    // Colours: a plain cell cyan, one holding a pair inside the alert distance red, the selected
    // craft's own cell amber, and the faint outline of the 27 cells searched round it.
    const COLOURS = [[0.5, 0.89, 1], [1, 0.3, 0.37], [1, 0.71, 0.33], [0.35, 0.55, 0.7]];
    // Stored from the first cell's middle: on the solar system the cells are millions of scene
    // units from the Sun, more than the graphics card's 32-bit numbers can hold exactly.
    const units = map ? MAP_UNITS_PER_KM : this.unitsPerKm;
    const bx = cells[0], by = cells[1], bz = cells[2];
    for (let c = 0; c < count; c++) {
      const kind = cells[c * 4 + 3];
      const half = (sizeKm / 2) * (kind === 3 ? 3 : 1); // the 27-cell block is three cells wide
      const rgb = COLOURS[kind] ?? COLOURS[0];
      edges.forEach((index, k) => {
        const at = (c * 24 + k) * 3;
        // ICRF (x, y, z) → star axes (x, z, −y); the group's turn (below) makes them this view's.
        // In star axes a cube stays a cube with its y and z edges swapped, so the same signs serve.
        // (True cubes on the solar system as well, now that nothing there is squeezed.)
        position[at] = (cells[c * 4] - bx + corners[index][0] * half) * units;
        position[at + 1] = (cells[c * 4 + 2] - bz + corners[index][1] * half) * units;
        position[at + 2] = -(cells[c * 4 + 1] - by - corners[index][2] * half) * units;
        color.set(rgb, at);
      });
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
    this.cells = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.7, depthWrite: false }));
    this.cells.quaternion.copy(this.frame);
    this.vec[0] = bx;
    this.vec[1] = by;
    this.vec[2] = bz;
    this.toWorld(this.vec, units, this.cellsBase);
    this.cells.position.copy(this.cellsBase).sub(this.origin);
    this.cells.frustumCulled = false;
    this.cells.layers.set(GUIDE_LAYER);
    this.cells.renderOrder = 6;
    this.content.add(this.cells);
  }

  // ---- constellation names ---------------------------------------------------------------------

  /** The names of the constellation figures, as in the tracker: the same sky, so the same names. */
  private updateSkyNames(): void {
    const on = this.live && this.options.skyNames && this.backdrop.children[2].visible;
    if (!on) {
      if (this.skyRoot) this.skyRoot.hidden = true;
      return;
    }
    // (Built again if the list has grown: the sky's files arrive a moment after start-up, so
    // a view opened straight from a share link can get here before the 88 names exist.)
    if (!this.skyRoot || this.skyTags.length !== this.host.figures().length) {
      this.skyRoot?.remove();
      this.skyTags.length = 0;
      this.skyRoot = document.createElement('div');
      this.skyRoot.className = 'space-sky-names'; // fainter than on the Earth's sky, like the lines (sky.ts FAR_GUIDES)
      this.tagRoot.prepend(this.skyRoot);
      for (const figure of this.host.figures()) {
        const tag = document.createElement('div');
        tag.className = 'sky-label is-figure';
        tag.textContent = figure.name;
        this.skyRoot.append(tag);
        this.skyTags.push({ tag, direction: figure.direction });
      }
    }
    this.skyRoot.hidden = false;
    const eye = this.camera.position;
    const ray = new THREE.Vector3(), screen = new THREE.Vector3(), toBody = new THREE.Vector3();
    // A star is a direction: project a point along it between the near and far planes, which at
    // true scale move with the camera (from the whole system the near plane is far beyond 1,000 units).
    const sight = Math.sqrt(this.camera.near * this.camera.far);
    measure(this.skyRoot.children as HTMLCollectionOf<HTMLElement>); // each name's size, once (render/nameSize.ts)
    for (const { tag, direction } of this.skyTags) {
      ray.copy(direction).applyQuaternion(this.frame);
      let visible = this.project(screen.copy(eye).addScaledVector(ray, sight), screen);
      // Behind a body? (The stars are at infinity: any body the sight line passes through hides them.)
      for (const item of this.items) {
        if (!visible) break;
        if (!item.mesh) continue;
        const along = toBody.copy(item.pos).sub(eye).dot(ray);
        if (along > 0 && toBody.addScaledVector(ray, -along).length() < item.radius) visible = false;
      }
      tag.style.display = visible ? '' : 'none';
      if (!visible) continue;
      tag.style.transform = `translate(${screen.x.toFixed(1)}px, ${screen.y.toFixed(1)}px) translate(-50%, -50%)`;
      // Over the interface (the status line, a capsule, the column)? It fades out, as in the tracker.
      const size = nameSize(tag);
      tag.classList.toggle('is-under', !!size && this.host.underInterface(screen.x - size.w / 2, screen.y - size.h / 2, screen.x + size.w / 2, screen.y + size.h / 2));
    }
  }

  /**
   * The names for a planetarium dome (render/dome.ts draws them in its fisheye): the worlds and
   * craft this view would name, wherever they are round the dome's camera — not only those in
   * the app's own narrower view — and the constellations while their figures are on.
   */
  domeNames(eye: THREE.Vector3, out: DomeLabel[]): void {
    if (!this.where) return;
    const focusItem = this.focus ? this.item(targetKey(this.focus)) : null;
    const map = this.where.kind === 'system';
    for (const item of this.items) {
      const text = item.tag?.textContent;
      if (!text || !item.shown) continue;
      const strong = item === focusItem;
      const distance = eye.distanceTo(item.pos);
      const disc = item.radius > 0 ? item.radius / Math.max(distance, 1e-6) : 0; // radians, near enough
      if (!strong) {
        // A moon is named once it is clear of its planet (about a degree, from where the dome looks), or a disc of its own.
        if (item.planet && disc < 0.006 && this.scratch.copy(item.pos).sub(eye).angleTo(this.vecA.copy(item.planet.pos).sub(eye)) < 0.02) continue;
        if (item.quiet && !this.options.allCraft && distance > (map ? QUIET_NEAR : 60)) continue;
        if (item.target.kind === 'craft' && item.target.craft.site && distance > R * 2.4) continue;
        if (item.target.kind === 'craft' && !this.options.craft) continue;
      }
      // Hidden behind a bigger body, seen from the dome's camera?
      let behind = false;
      for (const other of this.items) {
        if (other === item || !other.mesh || !other.shown || other.radius < item.radius) continue;
        const along = this.scratch.copy(other.pos).sub(eye).dot(this.vecA.copy(item.pos).sub(eye).normalize());
        if (along <= 0 || along >= distance) continue;
        if (this.scratch.addScaledVector(this.vecA, -along).length() < other.radius) {
          behind = true;
          break;
        }
      }
      if (!behind) out.push({ text, at: item.pos, radius: item.radius, strong });
    }
    if (this.backdrop.children[2].visible) {
      for (const figure of this.host.figures()) out.push({ text: figure.name, at: figure.direction.clone().applyQuaternion(this.frame), far: true, faint: true });
    }
  }

  // ---- the camera ----------------------------------------------------------------------------

  private item(key: string | null): Item | null {
    return (key ? this.items.find((candidate) => candidate.key === key) : this.items.find((candidate) => candidate.centre)) ?? null;
  }

  /** The key of the body that stands for `body` in this view: itself, or (a small moon on the map) its planet. */
  keyFor(body: BodyId): string | null {
    const has = (id: BodyId | null) => (id && this.items.some((item) => item.key === `body:${id}`) ? `body:${id}` : null);
    return has(body) ?? has(BODIES[body].parent);
  }

  /** How big one body looks: its radius over its distance from the camera. */
  apparent(key: string | null): number {
    const item = this.item(key);
    return item ? item.radius / Math.max(this.camera.position.distanceTo(item.pos), 1e-9) : 0;
  }

  /** Where the camera is relative to one body (null key = the body in the middle). */
  pose(key: string | null): Pose | null {
    const item = this.item(key);
    if (!item || item.radius <= 0) return null;
    const inverse = this.frame.clone().invert();
    return {
      rel: this.camera.position.clone().sub(item.pos).divideScalar(item.radius).applyQuaternion(inverse),
      quat: inverse.multiply(this.camera.quaternion),
    };
  }

  /** Put the camera where `pose` says, relative to one of this view's bodies. */
  private adopt(key: string | null, pose: Pose): void {
    const item = this.item(key);
    if (!item) return;
    if (this.where?.kind === 'system') {
      // The floating origin goes onto the body the camera is held to: the picture of a dissolve
      // is of that body, close up, and it must be exact.
      const shift = this.scratch.copy(item.pos);
      this.origin.add(shift);
      for (const other of this.items) other.pos.sub(shift);
    }
    const offset = pose.rel.clone().applyQuaternion(this.frame).multiplyScalar(item.radius);
    this.camera.position.copy(item.pos).add(offset);
    this.camera.quaternion.copy(this.frame).multiply(pose.quat);
    this.camera.up.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
    // What it is looking at: the point straight ahead, as far away as the body.
    this.controls.target.copy(this.camera.position).add(this.scratch.set(0, 0, -1).applyQuaternion(this.camera.quaternion).multiplyScalar(offset.length()));
    this.flight = null;
  }

  /**
   * After a dissolve has ended on this view: carry the move on. The camera keeps the side it
   * is on, turns to look straight at the body, and comes to rest where the body looks
   * `apparent` big (its radius over the distance).
   */
  settle(key: string | null, apparent: number, duration: number): void {
    const item = this.item(key);
    if (!item) return;
    const offset = this.camera.position.clone().sub(item.pos);
    if (offset.lengthSq() < 1e-9) offset.set(0, 0.3, 1);
    this.limits();
    this.fly(offset.normalize().multiplyScalar(item.radius / apparent), duration, easeOut, item.at.clone());
  }

  /**
   * The first half of a move that ends in another scene: towards (factor < 1) or away from
   * (factor > 1) what the camera is looking at, gathering speed.
   */
  surge(factor: number, duration: number): void {
    const offset = this.camera.position.clone().sub(this.controls.target);
    this.fly(offset.multiplyScalar(factor), duration, easeIn, this.controls.target.clone().add(this.origin));
  }

  private homeOffset(): THREE.Vector3 {
    const phone = this.host.isPhone();
    // The solar system: from above and to one side, far enough back for the four inner planets'
    // orbits to fit whatever shape the screen is (seen at this slant a circle is 1.72 times wider
    // than tall). The usual view was the whole of it, out to Neptune, until 1.0.3: at true scale
    // that is a Sun and eight specks, and the owner asked for the inner planets instead. "Whole"
    // is still a view (goView), and asks for MAP_WHOLE itself.
    if (this.where?.kind === 'system') return new THREE.Vector3(0, 135, 190).normalize().multiplyScalar(this.fit(MAP_INNER, 1.72));
    // From the sunlit side, a little above and to one side, so the edge of night is in view.
    // A world with rings is seen from the side of the ring plane the Sun lights: from the other
    // side its rings show their dark face (true, but Saturn looked "off" to the owner: since its
    // 2025 equinox the Sun lights the rings' SOUTHERN face, while the view sat above the north).
    const side = new THREE.Vector3().crossVectors(UP, this.sunDir);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    const ringed = this.where?.kind === 'place' && !!IMAGERY[this.where.body]?.ring;
    const above = ringed && this.sunDir.y < 0 ? -0.28 : 0.28;
    return this.sunDir.clone().multiplyScalar(0.78).addScaledVector(side.normalize(), 0.55).addScaledVector(UP, above).normalize().multiplyScalar(R / (phone ? PLACE_REST_PHONE : PLACE_REST));
  }

  /** How far back the camera must be for a circle of `radius` round what it looks at to fit the screen; `wide`: its width over its height as seen. */
  private fit(radius: number, wide: number): number {
    return (radius * 1.12) / (Math.tan((this.camera.fov * Math.PI) / 360) * Math.min(this.camera.aspect, wide));
  }

  /**
   * Where the camera comes to rest beside a body of the solar system: about five of its radii
   * out, or 1.3 times the distance at which it (with its rings) just fits the screen, whichever
   * is further: a narrow phone screen and Saturn's rings both need more room than five radii.
   */
  private restDistance(item: Item): number {
    const half = (this.camera.fov * Math.PI) / 360;
    const narrow = Math.min(half, Math.atan(Math.tan(half) * this.camera.aspect));
    return Math.max(5 * item.radius, (1.3 * item.radius * item.reach) / Math.sin(narrow));
  }

  /** …and how big it looks from there: its radius over that distance (what `apparent` measures). */
  restSize(key: string | null): number {
    const item = this.item(key);
    return item && item.radius > 0 ? item.radius / this.restDistance(item) : 1 / 5;
  }

  /**
   * What is solid here, for the planetarium dome's camera to go round (render/dome.ts): the
   * drawn bodies at their drawn size and a little more, and the selected craft's model while
   * it is shown; the `most` nearest to `eye` (the operator's camera). In this scene's own axes
   * as drawn this frame: `pos`, from the floating origin, never `at` from the Sun.
   */
  solids(eye: THREE.Vector3, out: DomeSolid[], most = 6): void {
    const found: { solid: DomeSolid; gap: number }[] = [];
    for (const item of this.items) {
      if (!item.mesh || !item.shown || !(item.radius > 0)) continue;
      const radius = item.radius * item.bulge * 1.03;
      found.push({ solid: { at: item.pos, radius }, gap: eye.distanceTo(item.pos) - radius });
    }
    if (this.modelHolder.visible) {
      const radius = this.modelHolder.scale.x * MODEL_REACH;
      found.push({ solid: { at: this.modelHolder.position, radius }, gap: eye.distanceTo(this.modelHolder.position) - radius });
    }
    found.sort((a, b) => a.gap - b.gap);
    for (const one of found.slice(0, most)) out.push(one.solid);
  }

  /** How long the flight under way still has to run, seconds (0: none). */
  get flightLeft(): number {
    return this.flight ? Math.max(0, this.flight.duration - this.flight.elapsed) : 0;
  }

  /** The radius a second camera (the planetarium dome's) must stay outside of: the world at this view's origin, if there is one. */
  get floor(): number {
    if (this.where?.kind === 'place') return R * 1.03;
    const item = this.focus && !this.flight ? this.item(targetKey(this.focus)) : null;
    return item && item.radius > 0 ? item.radius * item.bulge * 1.03 : 0;
  }

  private homeCamera(): void {
    this.controls.target.set(0, 0, 0);
    this.camera.position.copy(this.homeOffset());
    this.framing = 'inner';
    this.camera.up.copy(UP);
    this.flight = null;
    this.idle = 0;
  }

  /** When this view was built, on the app's clock (its orbit lines are drawn from that moment). */
  get builtTime(): number {
    return this.builtAt;
  }

  /** Does the place have moons (or, for a moon, a planet and sister moons) to pull back and look at? */
  get hasCompany(): boolean {
    return this.items.some((item) => item.mesh !== null && !item.centre);
  }

  /**
   * For the status bar: at a place, the camera's height above this world's surface and the
   * latitude and (east) longitude under it, in the world's own turning frame; on the solar
   * system, the world the camera is beside (null: the whole of it).
   */
  readout(tMs: number): { kind: 'place'; body: BodyId; heightKm: number; latDeg: number; lonDeg: number; sunKm: number } | { kind: 'map'; beside: BodyId | null; sunKm: number } | null {
    const where = this.where;
    if (!where) return null;
    if (where.kind === 'system') {
      // Beside a world: that world's own distance from the Sun (steadier to read than the camera's,
      // which is a few of its radii off). Otherwise the camera's: a true distance, like every other here.
      const beside = this.focus?.kind === 'body' ? this.focus.body.id : null;
      const sunKm = beside && beside !== 'sun' ? Math.hypot(...bodyPosition(beside, tMs, this.vec)) : this.scratch.copy(this.camera.position).add(this.origin).length() / MAP_UNITS_PER_KM;
      return { kind: 'map', beside, sunKm };
    }
    const mesh = this.item(null)?.mesh?.mesh;
    if (!mesh) return null;
    const local = mesh.worldToLocal(this.camera.position.clone());
    const r = local.length();
    const kmPerUnit = BODIES[where.body].radiusKm / R;
    return {
      kind: 'place', body: where.body,
      heightKm: Math.max(0, (r - R) * kmPerUnit),
      // The body's own axes: longitude 0 on +X, north on +Y, 90° east on −Z.
      latDeg: (Math.asin(THREE.MathUtils.clamp(local.y / Math.max(r, 1e-9), -1, 1)) * 180) / Math.PI,
      lonDeg: (Math.atan2(-local.z, local.x) * 180) / Math.PI,
      // At a place the camera is beside its world: the world's own distance from the Sun.
      sunKm: where.body === 'sun' ? r * kmPerUnit : Math.hypot(...bodyPosition(where.body, tMs, this.vec)), // at the Sun: the camera's own distance
    };
  }

  /** Give one body its full map now, ahead of the camera going up to it (see sharpen). */
  warmBody(body: BodyId): void {
    const item = this.item(`body:${body}`);
    if (item) this.sharpen(item);
  }

  /**
   * One of the standing views, like the tracker's "Whole Earth" and "Low orbit": of a place,
   * the whole of it from the sunlit side, low over the day side, the night side, or far enough
   * back to take in its moons; of the solar system, all of it, the inner planets, or straight
   * down on the planets' plane. Whatever was being followed is let go.
   */
  goView(name: 'whole' | 'close' | 'night' | 'moons' | 'inner' | 'above', tMs: number): void {
    if (!this.where) return;
    this.focus = null;
    this.place(tMs);
    this.limits();
    const phone = this.host.isPhone();
    let offset = this.homeOffset();
    this.zoomWant = 0;
    if (this.where.kind === 'system') {
      this.framing = name === 'whole' || name === 'above' ? name : 'inner';
      if (name === 'whole') offset.setLength(this.fit(MAP_WHOLE, 1.72)); // ('inner' is the usual view: homeOffset)
      else if (name === 'above') offset = new THREE.Vector3(0, 1, 0.002).normalize().multiplyScalar(this.fit(MAP_WHOLE, 1));
    } else {
      const side = new THREE.Vector3().crossVectors(UP, this.sunDir);
      if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
      side.normalize();
      const rest = R / (phone ? PLACE_REST_PHONE : PLACE_REST);
      if (name === 'close') offset = this.sunDir.clone().multiplyScalar(0.88).addScaledVector(side, 0.32).addScaledVector(UP, 0.34).normalize().multiplyScalar(R * 1.3);
      else if (name === 'night') offset = this.sunDir.clone().multiplyScalar(-0.86).addScaledVector(side, 0.42).addScaledVector(UP, 0.28).normalize().multiplyScalar(rest);
      else if (name === 'moons') {
        let far = 0;
        for (const item of this.items) if (item.mesh && !item.centre && item.shown) far = Math.max(far, item.pos.length());
        offset.normalize().multiplyScalar(THREE.MathUtils.clamp(far * 1.9, R * 8, this.extent * 0.98));
      }
    }
    this.fly(offset, 1.8, easeInOut, ORIGIN.clone(), true);
  }

  /** How close and how far the camera may go, for what is being looked at. */
  private limits(): void {
    const item = this.focus ? this.item(targetKey(this.focus)) : null;
    if (this.where?.kind === 'system') {
      // Two radii from a body's centre (one radius above its ground): closer than that is the
      // body's own place, and zooming on carries the visitor into it (pastEdge).
      this.controls.minDistance = item ? (item.radius > 0 ? item.radius * 2 : 0.02) : this.sun ? this.sun.radius * 2 : 1;
    } else if (item && !item.centre) this.controls.minDistance = item.radius > 0 ? item.radius * 1.15 : 0.03;
    else this.controls.minDistance = R * (1 + this.lowest);
  }

  /**
   * How close to the ground of the place's body the camera may come, in radii above the
   * surface. A whole-body map is not worth a closer look than 0.06 (400 km at the Earth).
   * Where there is close-up ground the camera may go on down until the finest level is drawn
   * about three times life size (below that only its pixels grow): 0.0375 for a map that
   * stops at level 7, less for a finer one. Never below 0.025: the camera looks at the body's
   * centre, and SceneKit sets its near plane at 2 % of the distance to what it looks at, so
   * ground closer than 0.02 radii would be cut away.
   */
  private get lowest(): number {
    if (!this.ground || this.where?.kind !== 'place') return 0.06;
    const finest = IMAGERY[this.where.body]?.tiles?.maxZoom ?? 0;
    return THREE.MathUtils.clamp(4.8 / 2 ** finest, 0.025, 0.06);
  }

  /** The Layers switch "Sharp ground": close-up tiles at a place whose body has them. */
  setSharpGround(on: boolean): void {
    this.sharpGround = on;
    if (this.ground && this.where?.kind === 'place') this.ground.enabled = this.groundWanted(this.where.body);
  }

  /** Close-up ground is of the GROUND: under a world's clouds it is drawn only while the visitor is looking beneath them. */
  private groundWanted(id: BodyId): boolean {
    const veiled = IMAGERY[id]?.clouds !== undefined && id !== 'earth';
    return this.sharpGround && (!veiled || this.surface);
  }

  /**
   * Send the camera somewhere: to `toOffset` from what it looks at, which is `toTarget` (from the
   * view's fixed centre) or, with null, whatever is being followed. With `zoom`, on the solar
   * system, the way there is zoomPath's: out, across and back in as one movement, taking longer
   * the further it is (the planetarium dome's calm camera follows at its own pace regardless).
   */
  private fly(toOffset: THREE.Vector3, duration: number, ease = easeInOut, toTarget: THREE.Vector3 | null = null, zoom = false): void {
    const fromOffset = this.camera.position.clone().sub(this.controls.target);
    const fromTarget = this.controls.target.clone().add(this.origin);
    let path: Flight['path'] = null;
    if (zoom && this.where?.kind === 'system' && duration > 0) {
      const focusItem = this.focus ? this.item(targetKey(this.focus)) : null;
      path = zoomPath(fromTarget.distanceTo(toTarget ?? (focusItem ? focusItem.at : ORIGIN)), fromOffset.length(), toOffset.length());
      duration = THREE.MathUtils.clamp(0.9 + 0.26 * path.length, 1.2, 6.5);
    }
    this.flight = { elapsed: 0, duration: Math.max(duration, 0.01), fromOffset, fromTarget, toOffset, ease, toTarget, path };
  }

  /**
   * Look at a body or craft (the camera then stays with it), or back at the middle with null.
   * On the map the body the camera goes up to is given its full map on the way.
   */
  setFocus(target: Target | null, tMs: number, duration = 1.4): void {
    const item = target ? this.item(targetKey(target)) : null;
    const previous = this.focus;
    this.focus = item ? item.target : null;
    if (!this.where) return;
    this.place(tMs);
    this.limits();
    this.zoomWant = 0;
    const map = this.where.kind === 'system';
    if (!item || item.centre) {
      if (!previous) return;
      if (!map) {
        this.fly(this.camera.position.clone().normalize().multiplyScalar(R / (this.host.isPhone() ? PLACE_REST_PHONE : PLACE_REST)), duration, easeInOut, null, true);
        return;
      }
      // One step out from a world: the usual view (the inner planets), unless the world left is
      // outside it. From beside Neptune the inner view swept 30 AU in and lost the world being
      // left, so from there the step out is to the whole solar system, with that world in it.
      const left = this.item(targetKey(previous));
      const outer = !!left && left.at.length() > MAP_INNER;
      const offset = this.homeOffset();
      if (outer) offset.setLength(this.fit(MAP_WHOLE, 1.72));
      this.framing = outer ? 'whole' : 'inner';
      this.fly(offset, duration, easeInOut, null, true);
      return;
    }
    this.sharpen(item);
    // Stop a comfortable distance from it: on the solar system where the whole of it is in view
    // (restDistance); in a place 3.6 radii from a moon; a craft from close by.
    const distance = item.radius > 0 ? (map ? this.restDistance(item) : item.radius * 3.6) : map ? 0.2 : 0.13;
    const away = this.camera.position.clone().sub(item.pos);
    if (away.lengthSq() < 1e-9) away.set(0, 0.3, 1);
    away.normalize();
    if (map && item.mesh && item !== this.sun) {
      // A world of the solar system is come up to from its SUNLIT side, a little above and to one
      // side (the side the camera is already on), so the edge of night is in view, as in a place.
      // A ringed one from the face of its rings that the Sun lights (see homeOffset).
      const sun = item.at.clone().multiplyScalar(-1).normalize();
      const side = new THREE.Vector3().crossVectors(UP, sun);
      if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
      side.normalize();
      if (away.dot(side) < 0) side.negate();
      let above = 0.28;
      if (item.reach > item.bulge + 0.01 && item.target.kind === 'body') {
        const pole = this.toWorld(bodyAxes(item.target.body.id, tMs).pole, 1, new THREE.Vector3());
        if (pole.dot(sun) < 0) above = -0.28;
      }
      away.copy(sun).multiplyScalar(0.78).addScaledVector(side, 0.55).addScaledVector(UP, above).normalize();
    }
    if (!map && item.radius === 0 && item.pos.lengthSq() > 1e-6) {
      // A craft is looked at from above and to one side (the side the camera is on), so the
      // world it circles and that world's horizon are behind it — never from underneath, with
      // the world behind the camera and only stars in the picture.
      const outward = item.pos.clone().normalize();
      const lean = away.clone().addScaledVector(outward, -away.dot(outward));
      if (lean.lengthSq() < 1e-6) lean.crossVectors(outward, Math.abs(outward.y) < 0.9 ? UP : new THREE.Vector3(1, 0, 0));
      // (Something standing on the ground is looked at from higher up, or the view is all horizon.)
      const grounded = item.target.kind === 'craft' && item.target.craft.motion.type === 'surface';
      away.copy(outward).multiplyScalar(grounded ? 0.8 : 0.55).addScaledVector(lean.normalize(), grounded ? 0.6 : 0.84).normalize();
    }
    const toOffset = away.multiplyScalar(distance);
    if (duration <= 0) {
      // Put there outright (the body is about to be one side of a dissolve).
      this.flight = null;
      this.controls.target.copy(item.pos);
      this.camera.position.copy(item.pos).add(toOffset);
      if (map) {
        this.rebase();
        this.tuneDepth();
        this.dress(tMs);
      }
    } else {
      this.fly(toOffset, duration, easeInOut, null, true);
    }
  }

  /**
   * Move the floating origin onto the point the camera looks at (the solar system, every frame):
   * the camera and every item keep their places, only the numbers they are written in change.
   * From then on `controls.target` is (0, 0, 0).
   */
  private rebase(): void {
    const shift = this.controls.target;
    if (shift.lengthSq() === 0) return;
    this.origin.add(shift);
    this.camera.position.sub(shift);
    for (const item of this.items) item.pos.sub(shift);
    shift.set(0, 0, 0);
  }

  private moveCamera(dt: number, focusItem: Item | null): void {
    const { camera, controls } = this;
    const map = this.where?.kind === 'system';
    // What the camera stays with, from the view's fixed centre: the thing being looked at, or the
    // centre itself (the body of a place; the Sun on the solar system).
    const anchorAt = focusItem && !focusItem.centre ? focusItem.at : ORIGIN;
    const centred = anchorAt === ORIGIN;
    if (this.flight) {
      const f = this.flight;
      f.elapsed += dt;
      const done = f.elapsed >= f.duration;
      const e = f.ease(Math.min(1, f.elapsed / f.duration));
      // Swing round (turn the direction, change the distance) instead of cutting straight across.
      const from = f.fromOffset.clone().normalize(), to = f.toOffset.clone().normalize();
      const dir = from.applyQuaternion(new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(from, to), e));
      let pan = e, length = THREE.MathUtils.lerp(f.fromOffset.length(), f.toOffset.length(), e);
      if (f.path && !done) {
        // A long way on the solar system: out, across and back in (zoomPath).
        const along = f.path.at(e);
        pan = along.pan;
        length = along.width;
      }
      controls.target.lerpVectors(f.fromTarget, f.toTarget ?? anchorAt, pan).sub(this.origin);
      camera.position.copy(controls.target).addScaledVector(dir, length);
      if (done) this.flight = null;
    } else {
      // Stay with whatever is being looked at as it moves.
      const offset = camera.position.clone().sub(controls.target);
      this.idle = this.interacting ? 0 : this.idle + dt;
      if (this.live && this.host.drift() && this.idle > 4) {
        // Close to the ground the same turn would send the surface racing past: slower there.
        const low = centred && !map ? THREE.MathUtils.clamp((offset.length() - R) / (R * 0.5), 0.03, 1) : 1;
        offset.applyAxisAngle(UP, dt * 0.022 * low * this.driftScale * Math.min(1, (this.idle - 4) / 4));
      }
      if (map && Math.abs(this.zoomWant) > 1e-5) {
        // The wheel on the solar system: each step is the same share of the camera's HEIGHT
        // above what it looks at (a twentieth of a doubling), so it is as quick from Neptune's
        // distance as it is gentle a radius above a moon; eased over a few frames.
        const step = this.zoomWant * (1 - Math.exp(-dt * 12));
        this.zoomWant -= step;
        const surface = focusItem ? focusItem.radius : this.sun?.radius ?? 0;
        const height = Math.max(offset.length() - surface, surface * 0.02, 1e-6);
        offset.setLength(THREE.MathUtils.clamp(surface + height * 2 ** step, controls.minDistance, this.extent));
      } else this.zoomWant = 0;
      controls.target.copy(anchorAt).sub(this.origin);
      camera.position.copy(controls.target).add(offset);
    }
    // A view that was entered mid-move starts with the camera tilted the way it was in the
    // scene before (the stars must not jump); it comes upright gently. OrbitControls keeps a
    // rotation derived from camera.up that it only works out once, so that is refreshed too.
    //
    // Something standing on the ground (a lander, a rover, a landing site) is looked at with ITS
    // vertical as "up": turning the view then goes round it like walking round it, with the
    // horizon level, and the camera cannot swing below the ground. Round the body's pole instead
    // (the owner, at Surveyor: "the camera axis is not aligned", the view swung through the Moon).
    const grounded = this.where?.kind === 'place' && focusItem && !focusItem.centre && focusItem.target.kind === 'craft' && focusItem.target.craft.motion.type === 'surface' && focusItem.pos.lengthSq() > 1e-6;
    const wantUp = grounded ? this.localUp.copy(focusItem!.pos).normalize() : UP;
    // The turn to the new "up" waits for the flight to land and then goes at a steady, limited
    // rate (at most 35° a second, eased): a step proportional to the frame time rolled the view
    // 24° in the first frame after a click on a rover (the owner: "jittery and glitchy").
    const gap = camera.up.angleTo(wantUp);
    if (gap > 1e-4 && !this.flight) {
      const step = Math.min(gap, dt * Math.min(0.6, 0.15 + gap * 1.2)); // radians: slow near the end
      const axis = this.upAxis.crossVectors(camera.up, wantUp);
      if (axis.lengthSq() > 1e-12) camera.up.applyAxisAngle(axis.normalize(), step).normalize();
      else camera.up.copy(wantUp);
      if (camera.up.angleTo(wantUp) < 1e-3) camera.up.copy(wantUp);
    }
    // The limits that keep the camera above the ground's horizon apply once "up" IS the ground's
    // vertical (applied earlier, OrbitControls snapped the camera to them mid-turn).
    const aligned = grounded && camera.up.angleTo(wantUp) < 0.05;
    controls.maxPolarAngle = aligned ? Math.PI / 2 - 0.06 : Math.PI;
    controls.minPolarAngle = aligned ? 0.08 : 0; // straight overhead the view has no heading and flips (as it did over the Station)
    const internals = controls as unknown as { _quat: THREE.Quaternion; _quatInverse: THREE.Quaternion };
    internals._quat.setFromUnitVectors(camera.up, UP);
    internals._quatInverse.copy(internals._quat).invert();

    // Close to the ground a zoom step or a drag must cover less, or the surface races past.
    if (!map && centred) {
      const distance = camera.position.length();
      const altitude = Math.max(0, distance - R);
      controls.zoomSpeed = 0.9 * THREE.MathUtils.clamp((altitude / distance) * 1.3, 0.06, 1);
      controls.rotateSpeed = THREE.MathUtils.clamp(altitude * 0.033, 0.004, 0.55); // (the floor is for the lowest the camera goes: see `lowest`)
    } else if (map) {
      // The same on the solar system, for whatever body is being looked at (a pinch goes through
      // OrbitControls; the wheel is handled above).
      const distance = Math.max(camera.position.distanceTo(controls.target), 1e-9);
      const surface = focusItem ? focusItem.radius : this.sun?.radius ?? 0;
      const altitude = Math.max(0, distance - surface);
      controls.zoomSpeed = 0.9 * THREE.MathUtils.clamp((altitude / distance) * 1.3, 0.06, 1);
      controls.rotateSpeed = surface > 0 ? THREE.MathUtils.clamp((altitude / surface) * 0.21, 0.02, 0.55) : 0.55;
    } else {
      controls.zoomSpeed = 0.9;
      controls.rotateSpeed = 0.55;
    }
    // A flight may pass beyond the far limit on its way out and inside the near one on its way in.
    const near = controls.minDistance;
    controls.maxDistance = this.flight ? Infinity : this.extent;
    if (this.flight) controls.minDistance = 0;
    controls.update();
    controls.minDistance = near;
    // Never inside a world. Turning the view round something that stands ON the ground (a rover,
    // a landing site) would otherwise swing the camera down through the surface and show the
    // inside of the sphere; here it slides along just above the ground instead. (On the solar
    // system the bodies are their true size too, and the same holds.)
    if (!this.flight) {
      const floor = R * 1.004;
      let pushed = false;
      for (const item of this.items) {
        if (!item.mesh || !item.shown) continue;
        const reach = item.centre ? floor : item.radius * item.bulge * 1.004;
        const offset = this.scratch.copy(camera.position).sub(item.pos);
        if (offset.lengthSq() < reach * reach) {
          camera.position.copy(item.pos).add(offset.lengthSq() > 1e-12 ? offset.setLength(reach) : offset.set(0, reach, 0));
          pushed = true;
        }
      }
      if (pushed || !map) camera.lookAt(controls.target);
    }
    if (map) this.rebase();
  }

  // ---- the selected craft's model ------------------------------------------------------------

  private updateModel(focusItem: Item | null, tMs: number, realSeconds: number): void {
    const craft = focusItem?.target.kind === 'craft' ? focusItem.target.craft : null;
    this.shadow.visible = false;
    if (!craft || !focusItem || !this.options.selModel) {
      this.modelHolder.visible = false;
      return;
    }
    if (this.modelKey !== craft.id) {
      this.modelKey = craft.id;
      this.modelHolder.clear();
      // The data file names its model; an unknown name falls back to the generic probe.
      this.modelKind = isModelKind(craft.model) ? craft.model : 'probe';
      const model = buildModel(this.modelKind);
      this.modelHolder.add(model);
      // Its outline seen from above, for the shadow (the model's own frame: +Y up, one unit across).
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      this.footprint2 = { size: Math.max(box.max.x - box.min.x, box.max.z - box.min.z), x: (box.min.x + box.max.x) / 2, z: (box.min.z + box.max.z) / 2, base: modelBase(this.modelKind) };
    }
    const map = this.where?.kind === 'system';
    const position = focusItem.pos;
    const distance = this.camera.position.distanceTo(position);
    // Far too small to see at true size, so it is drawn much larger than life, as in the tracker.
    // (Smaller for something standing on the ground: next to real hills a lander kilometres tall looks absurd.)
    const grounded = craft.motion.type === 'surface';
    // (On the solar system: always the same size on screen, 7 % of the way to it. Its card says so.)
    const size = map ? Math.max(distance * 0.07, 1e-7) : THREE.MathUtils.clamp(distance * 0.058, grounded ? 0.006 : 0.024, 0.2);
    this.modelHolder.visible = true;
    this.modelHolder.scale.setScalar(size);

    const surface = grounded;
    const up = position.lengthSq() > 1e-9 && !map ? position.clone().normalize() : UP.clone();
    this.modelHolder.position.copy(position);
    // Standing ON the ground, not half sunk in it and not hovering: its lowest point is put on
    // the ground actually drawn there (the sphere's facets, or a close-up patch lifted above it).
    if (surface) this.modelHolder.position.copy(up).multiplyScalar(this.groundRadius(craft.id, position, realSeconds)).addScaledVector(up, -this.footprint2.base * size);
    // Which way it is travelling: where it will be a moment from now.
    const ahead = new THREE.Vector3();
    if (surface) ahead.crossVectors(UP, up);
    else if (map) this.toWorld(craftPosition(craft, tMs + 3600000, this.vec).pos, MAP_UNITS_PER_KM, ahead).sub(focusItem.at);
    else this.toWorld(craftPosition(craft, tMs + 1000, this.vec).pos, this.unitsPerKm, ahead).sub(position);
    const forward = ahead.addScaledVector(up, -ahead.dot(up));
    if (forward.lengthSq() < 1e-14) forward.set(1, 0, 0).addScaledVector(up, -up.x);
    forward.normalize();
    this.modelHolder.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(forward, up, new THREE.Vector3().crossVectors(forward, up)));
    if (map && craft.status === 'silent') this.modelHolder.rotateY(realSeconds * 0.05); // a dead craft turns slowly
    if (craft.passing) this.modelHolder.rotation.set(realSeconds * 0.11, realSeconds * 0.17, 0); // a rock tumbles
    if (surface && !map) this.groundShadow();

    const sunDir = map ? this.scratch.copy(focusItem.at).multiplyScalar(-1).normalize() : this.sunDir;
    this.sunLight.position.copy(position).addScaledVector(sunDir, Math.max(50, distance));
    this.sunLight.target.position.copy(position);
    this.fillLight.position.copy(this.camera.position);
    this.fillLight.target.position.copy(position);
  }

  /**
   * How far from the centre the ground the visitor SEES is under a point: the body's sphere is
   * drawn with flat facets that lie a little inside the true radius, and close-up patches
   * float up to 0.11 % above it, each level at its own height. Both are more than a lander
   * drawn at its smallest is tall, so it was found hovering. One ray straight down, at most
   * ten times a second (the craft is fixed to the ground, and the patches change only as they load).
   */
  private groundRadius(key: string, position: THREE.Vector3, realSeconds: number): number {
    const at = this.groundAt;
    const fresh = at.key !== key;
    if (fresh || realSeconds - at.checked >= 0.1) {
      at.key = key;
      at.checked = realSeconds;
      at.target = this.groundUnder(position, position.length() / 1.0014); // the true surface, if nothing is hit
      if (fresh) at.radius = at.target;
    }
    // Ease to a new height rather than jump: the levels of the close-up ground sit at slightly
    // different heights, and while they stream in the rover hopped between them (the owner saw it stutter).
    // Up at once, down gently: ground rising under it (a finer, higher patch arriving) must never
    // leave it standing inside the ground, even for a moment (the owner saw a rover "a quarter
    // inside the ground"); ground falling away is followed slowly so it does not bob.
    const dt = Math.min(0.2, Math.max(0, realSeconds - at.at));
    at.at = realSeconds;
    if (at.target > at.radius) at.radius += (at.target - at.radius) * Math.min(1, dt * 25);
    else at.radius += (at.target - at.radius) * Math.min(1, dt * 4);
    return at.radius;
  }

  /** One ray straight down through `position` (world, near the ground): the radius of what is drawn there, or `fallback` if nothing is hit. */
  private groundUnder(position: THREE.Vector3, fallback: number): number {
    const globe = this.items.find((item) => item.centre)?.mesh?.mesh;
    if (!globe) return fallback;
    const down = position.clone().normalize().negate();
    this.ray.set(position.clone().multiplyScalar(1.01), down);
    this.ray.far = R * 0.02;
    globe.updateMatrixWorld(true);
    const hits = this.ray.intersectObjects([globe, ...(this.ground?.enabled ? this.ground.shownPatches(0.25) : [] /* a patch a quarter faded in already hides what is under it */)], false);
    return hits.length ? hits[0].point.length() : fallback;
  }

  /** The shadow under a craft standing on the ground: where it touches, and cast away from the Sun. */
  private groundShadow(): void {
    const holder = this.modelHolder;
    const shadow = this.shadow;
    const f = this.footprint2;
    shadow.position.copy(holder.position);
    shadow.quaternion.copy(holder.quaternion);
    shadow.scale.copy(holder.scale);
    shadow.visible = true;
    // The Sun in the craft's own frame (+Y straight up): how high it stands, and which way the shadow falls.
    const sun = this.sunDir.clone().applyQuaternion(holder.quaternion.clone().invert());
    const day = THREE.MathUtils.smoothstep(sun.y, -0.03, 0.12); // no shadow from a Sun below the horizon
    const width = f.size * 1.05;
    this.contact.position.set(f.x, f.base + 0.004, f.z);
    this.contact.scale.set(width * 0.95, 1, width * 0.95);
    (this.contact.material as THREE.MeshBasicMaterial).opacity = 0.8 + 0.17 * day; // blended in linear light: 0.9 reads as about two-thirds dark
    // Long when the Sun is low (1 / tan of its height), capped so it never runs off to the horizon.
    const length = width * Math.min(3.2, 1 + 0.6 / Math.max(0.12, sun.y));
    const away = Math.atan2(sun.z, -sun.x); // turn about +Y that points the quad's +x away from the Sun
    this.cast.visible = day > 0.01;
    this.cast.rotation.set(0, away, 0);
    const reach = (length - width) / 2;
    this.cast.position.set(f.x + Math.cos(away) * reach, f.base + 0.003, f.z - Math.sin(away) * reach); // a turn θ about +Y sends +x to (cos θ, 0, −sin θ)
    this.cast.scale.set(length, 1, width * 0.9);
    (this.cast.material as THREE.MeshBasicMaterial).opacity = 0.94 * day;
  }

  // ---- name tags and picking -----------------------------------------------------------------

  private project(pos: THREE.Vector3, out: THREE.Vector3): boolean {
    out.copy(pos).project(this.camera);
    if (out.z > 1 || out.z < -1) return false;
    out.x = (out.x * 0.5 + 0.5) * window.innerWidth;
    out.y = (-out.y * 0.5 + 0.5) * window.innerHeight;
    return true;
  }

  /** Is `pos` behind one of the bodies as seen from the camera? */
  private hidden(pos: THREE.Vector3, self: Item): boolean {
    const eye = this.camera.position;
    const ray = pos.clone().sub(eye);
    const reach = ray.length();
    ray.divideScalar(Math.max(reach, 1e-9));
    const map = this.where?.kind === 'system';
    const perRadian = this.pixelsPerRadian;
    for (const item of this.items) {
      if (item === self || !item.mesh || !item.shown) continue;
      // At a place, a smaller body passing in front does not hide a bigger one's name.
      if (!map && item.radius < self.radius) continue;
      const toBody = item.pos.clone().sub(eye);
      const along = toBody.dot(ray);
      if (along <= 0 || along >= reach) continue;
      // On the solar system, whatever is a real disc on screen hides what is behind it, however
      // big that is (Jupiter's marker behind Mars, seen from beside Mars); a body that is itself
      // only a marker hides nothing.
      if (map && (item.radius / along) * perRadian < 3) continue;
      if (toBody.addScaledVector(ray, -along).length() < item.radius) return true;
    }
    return false;
  }

  /**
   * Where everything is ON SCREEN this frame, and what follows from that: is it in the picture
   * with nothing in front of it, how big is its disc, does its marker stand in for it, is it a
   * moon still too close to its planet to pick out. The markers, the names and the picking all
   * read this.
   */
  private survey(focusItem: Item | null): void {
    const screen = this.vecA;
    const perRadian = this.pixelsPerRadian;
    const w = window.innerWidth, h = window.innerHeight;
    for (const item of this.items) {
      const distance = this.camera.position.distanceTo(item.pos);
      item.disc = item.radius > 0 ? (item.radius / Math.max(distance, 1e-9)) * perRadian : 0;
      item.clear = item.shown && !this.hidden(item.pos, item);
      const inFront = this.project(item.pos, screen);
      item.sx = screen.x;
      item.sy = screen.y;
      item.seen = item.clear && inFront && screen.x > -40 && screen.x < w + 40 && screen.y > -20 && screen.y < h + 20;
      if (!inFront) item.sx = item.sy = NaN; // (behind the camera: no place on screen at all)
    }
    for (const item of this.items) {
      // A moon appears once it is 20 px clear of its planet (while the planet itself is still a
      // mark: once it is a disc, a moon in front of it is somewhere to look).
      const planet = item.planet;
      item.crowded = planet !== null && item !== focusItem && item.disc < STAND_IN_PX && planet.disc < MOON_CLEAR_PX
        && Math.hypot(planet.sx - item.sx, planet.sy - item.sy) < MOON_CLEAR_PX; // (NaN, the planet behind the camera: not crowded)
      const model = item === focusItem && this.modelHolder.visible; // a craft shown as its model needs no dot
      item.marked = item.seen && !item.centre && item !== this.sun && item.disc < STAND_IN_PX && !item.crowded && !model;
    }
    // More to see close up, on the solar system: a body whose disc has grown wide is given its
    // full map, as the one the camera is sent to always was (setFocus), and goes back to the
    // small one when it is far off again (soften), so that only the bodies the camera is near
    // hold a full map. Not on 'fast', which loads no maps of its own accord; not the one being
    // looked at, nor one made sharp a moment ago (a body is made sharp ahead of the camera's
    // arrival: Places.prepare); and not during a flight, whose frames must stay smooth (the
    // body flown to was made sharp as the flight began). The Earth keeps its full map: the
    // tracker and the solar system dissolve into each other with no flight between in which to
    // fetch it again, so it is made sharp once, as the solar system is built (warmBody).
    if (this.kit.quality === 'fast' || this.where?.kind !== 'system' || this.flight) return;
    const now = performance.now();
    for (const item of this.items) {
      if (!item.mesh || item.target.kind !== 'body' || !IMAGERY[item.target.body.id]) continue;
      if (!item.sharp && item.shown && item.disc > SHARP_PX) this.sharpen(item);
      else if (item.sharp && item !== focusItem && item.target.body.id !== 'earth' && item.disc < SOFT_PX && now - item.sharpAt > SHARP_HOLD_MS) this.soften(item);
    }
  }

  /** The markers' buffers for this frame (the shader fades each one by the size of its body's disc: buildMarks). */
  private updateMarks(focusItem: Item | null): void {
    const marks = this.marks;
    if (!marks) return;
    const geometry = marks.geometry;
    const position = geometry.getAttribute('position') as THREE.BufferAttribute;
    const radius = geometry.getAttribute('aRadius') as THREE.BufferAttribute;
    const show = geometry.getAttribute('aShow') as THREE.BufferAttribute;
    const lit = geometry.getAttribute('aLit') as THREE.BufferAttribute;
    const cell = geometry.getAttribute('aCell') as THREE.BufferAttribute;
    const axisX = geometry.getAttribute('aAxisX') as THREE.BufferAttribute, axisY = geometry.getAttribute('aAxisY') as THREE.BufferAttribute;
    const toSun = geometry.getAttribute('aSun') as THREE.BufferAttribute;
    if (position.count !== this.items.length) return;
    // A mark grows under the pointer over about a tenth of a second, and shrinks back the same way.
    const now = performance.now();
    const ease = 1 - Math.exp(-Math.min((now - this.marksAt) / 1000, 0.1) / 0.05);
    this.marksAt = now;
    if (this.markGrow.length !== this.items.length) this.markGrow = new Float32Array(this.items.length);
    const grow = this.markGrow;
    this.items.forEach((item, i) => {
      position.setXYZ(i, item.pos.x, item.pos.y, item.pos.z);
      radius.setX(i, item.radius);
      // (Not `marked`, which is about this window's camera: a second camera, the dome's, may see it differently.)
      const model = item === focusItem && this.modelHolder.visible;
      show.setX(i, item.clear && !item.centre && item !== this.sun && !item.crowded && !model ? 1 : 0);
      grow[i] += ((item === this.pointed || item === focusItem ? 1 : 0) - grow[i]) * ease;
      lit.setX(i, grow[i]);
      if (!item.mesh || item.target.kind !== 'body') return;
      // Its picture: the map only once the body itself wears one (so marker and disc agree on
      // 'fast', which has none), turned as the body is, lit from where the Sun is from it.
      cell.setX(i, item.mesh.uniforms.uUseMap.value === 1 ? atlasCell(item.target.body.id) : -1);
      const turn = item.mesh.mesh.quaternion, sun = item.mesh.uniforms.uSunDir.value as THREE.Vector3;
      this.scratch.set(1, 0, 0).applyQuaternion(turn);
      axisX.setXYZ(i, this.scratch.x, this.scratch.y, this.scratch.z);
      this.scratch.set(0, 1, 0).applyQuaternion(turn);
      axisY.setXYZ(i, this.scratch.x, this.scratch.y, this.scratch.z);
      toSun.setXYZ(i, sun.x, sun.y, sun.z);
    });
    position.needsUpdate = radius.needsUpdate = show.needsUpdate = lit.needsUpdate = true;
    cell.needsUpdate = axisX.needsUpdate = axisY.needsUpdate = toSun.needsUpdate = true;
    // (uPxPerRad is set for each camera as it draws: buildMarks.)
    (marks.material as THREE.ShaderMaterial).uniforms.uPixelRatio.value = this.kit.pixelRatio;
  }

  /**
   * The names. Each goes under its body's disc or marker; where two would overlap, the one of
   * higher rank keeps its place (the Sun, then planets, then craft and dwarf planets, then moons,
   * then small bodies), and between equals the nearer. A name does not lie over the marker of a
   * body of its own rank or higher either (a craft's name over a planet's little globe hid the
   * planet): it goes above its own marker instead, or without.
   */
  private updateTags(focusItem: Item | null): void {
    const taken: { x: number; y: number; w: number }[] = [];
    const globes: { item: Item; r: number }[] = [];
    for (const item of this.items) {
      if (item.marked && item.target.kind === 'body') globes.push({ item, r: (item.rank <= 1 ? GLOBE_PX : MOON_PX) / 2 + 1 });
    }
    const map = this.where?.kind === 'system';
    const eye = this.camera.position;
    const order = [...this.items].sort((a, b) => Number(b === focusItem) - Number(a === focusItem) || a.rank - b.rank || eye.distanceToSquared(a.pos) - eye.distanceToSquared(b.pos));
    for (const item of order) {
      const tag = item.tag;
      item.named = false;
      if (!tag) continue;
      let visible = item.seen;
      const x = item.sx, y = item.sy;
      const distance = eye.distanceTo(item.pos);
      // A body that fills the screen needs no name on it; a moon none until it is clear of its planet.
      if (visible && item.disc > window.innerHeight * 0.3) visible = false;
      if (visible && item.crowded) visible = false;
      // From far off the inner planets are a knot of markers on the Sun: a name is not hung on
      // one of them until it stands 20 px clear of the Sun, as a moon's is not until clear of its planet.
      const sun = this.sun;
      if (visible && map && sun && item !== sun && item !== focusItem && sun.seen && Math.hypot(item.sx - sun.sx, item.sy - sun.sy) < MOON_CLEAR_PX) visible = false;
      if (visible && item.quiet && !this.options.allCraft && item !== focusItem && distance > (map ? QUIET_NEAR : 60)) visible = false;
      if (visible && !this.options.names && item !== focusItem) visible = false;
      // A landing site is a dot on the ground from afar; its name appears as the camera comes down to it.
      if (visible && item.target.kind === 'craft' && item.target.craft.site && item !== focusItem && distance > R * 2.4) visible = false;
      if (item === focusItem && this.modelHolder.visible) visible = false; // its model is on screen and its card names it
      if (item === focusItem && item.mesh && map) visible = false; // the caption under it names it
      // Where the name goes, from the centre: under the body's disc or its marker; if a name
      // that matters more is already there, above it instead (Jupiter's, beside the Sun's, from
      // the whole solar system); if that is taken too, this one goes without.
      let drop = Math.max(item.disc, item.marked ? this.markReach(item) : 0) + 5;
      const width = item.label.length * 6.5 + 16;
      // (A name's box is `width` wide and 18 px tall, from `top` below the centre.) Nor over the
      // interface: a name that would lie on the status line or a capsule goes above its marker,
      // or without (ui/keepClear.ts). The one being looked at only has to keep clear of that.
      const under = (top: number) => this.host.underInterface(x - width / 2, y + top, x + width / 2, y + top + 18);
      const free = (top: number) => !under(top) && !taken.some((box) => Math.abs(box.x - x) < (box.w + width) / 2 && Math.abs(box.y - (y + top)) < 18)
        && !globes.some(({ item: other, r }) => {
          if (other === item || other.rank > item.rank) return false;
          const dx = Math.max(0, Math.abs(other.sx - x) - width / 2), dy = Math.max(0, y + top - other.sy, other.sy - (y + top + 18));
          return dx * dx + dy * dy < r * r;
        });
      const fits = item === focusItem ? (top: number) => !under(top) : free;
      if (visible && !fits(drop)) {
        if (fits(-drop - 19)) drop = -drop - 19;
        else visible = false;
      }
      tag.classList.toggle('is-hidden', !visible);
      tag.classList.toggle('is-on', item === focusItem);
      tag.classList.toggle('is-hover', item === this.pointed);
      if (!visible) continue;
      item.named = true;
      item.drop = drop;
      item.width = width;
      taken.push({ x, y: y + drop, w: width });
      tag.style.transform = `translate(${Math.round(x)}px, ${Math.round(y + drop)}px) translate(-50%, 0)`;
    }
  }

  /** How far below its centre an item's marker reaches on screen, pixels: the dot or globe, or a ringed globe's rings where they hang lower. */
  private markReach(item: Item): number {
    const ring = item.target.kind === 'body' && item.mesh?.ring ? IMAGERY[item.target.body.id]?.ring : undefined;
    if (!ring || item.target.kind !== 'body' || !item.mesh || !this.options.pictures) return 7; // (a plain dot has no rings)
    // A ring is a circle in the plane square to the planet's pole: seen at a slant, its lowest
    // point is that share of its radius below the centre.
    const lean = (item.mesh.uniforms.uPole.value as THREE.Vector3).dot(this.scratch.setFromMatrixColumn(this.camera.matrixWorld, 1));
    return Math.max(7, (GLOBE_PX / 2) * (ring.outerKm / item.target.body.radiusKm) * Math.sqrt(Math.max(0, 1 - lean * lean)));
  }

  /** The pointer is on something (or a finger has come down on it), or on nothing: light its name and marker, show its card. */
  private point(item: Item | null, x: number, y: number): void {
    this.pointed = item;
    this.host.onHover(item ? item.target : null, x, y);
  }

  /**
   * What a click or a tap at this point of the screen means. Three tries, in this order:
   *
   *   1. A name-and-marker "chip": the marker and the name under it are ONE target, at least
   *      24 px tall for a mouse and 44 px for a finger. Tried first, so that a moon's small
   *      mark in front of its planet's wide disc can be had at all.
   *   2. A body's own disc under the pointer (the nearest, if one is in front of another).
   *   3. Failing both, the nearest thing within reach (25 px for a mouse, 32 px for a finger),
   *      "nearest" being pixels plus a few for rank (RANK_PX): of a planet and its moon a few
   *      pixels apart, the planet is the one meant more often.
   */
  private pick(clientX: number, clientY: number, touch: boolean): Item | null {
    const padX = touch ? 22 : 12, padY = touch ? 22 : 12;
    let best: Item | null = null;
    let bestScore = Infinity;
    for (const item of this.items) {
      if (!item.seen || !(item.marked || item.named)) continue;
      const dx = clientX - item.sx, dy = clientY - item.sy;
      const half = Math.max(item.named ? item.width / 2 : 0, padX);
      // From above the marker to below the name (or, for a body that is a disc already, the name alone).
      // (`drop` is where the name's box begins, from the centre: below it, or above with a minus sign.)
      let top = item.marked ? -padY : Infinity, bottom = item.marked ? padY : -Infinity;
      if (item.named) {
        top = Math.min(top, item.drop - 2);
        bottom = Math.max(bottom, item.drop + 19);
      }
      const short = padY * 2 - (bottom - top);
      if (short > 0) {
        top -= short / 2;
        bottom += short / 2;
      }
      if (Math.abs(dx) > half || dy < top || dy > bottom) continue;
      // How far from the stroke that joins the marker's centre to the middle of the name.
      const middle = item.named ? item.drop + 8 : 0;
      const off = dy < Math.min(0, middle) ? Math.min(0, middle) - dy : Math.max(0, dy - Math.max(0, middle));
      const score = Math.hypot(dx, off) + RANK_PX[item.rank];
      if (score < bestScore) {
        bestScore = score;
        best = item;
      }
    }
    if (best) return best;

    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1), this.camera);
    const hit = new THREE.Vector3();
    let nearest = Infinity;
    for (const item of this.items) {
      if (!item.mesh || !item.shown || item.disc < 1.5) continue;
      if (!ray.ray.intersectSphere(new THREE.Sphere(item.pos, item.radius), hit)) continue;
      const d = hit.distanceTo(this.camera.position);
      if (d < nearest) {
        nearest = d;
        best = item;
      }
    }
    if (best) return best;

    const reach = touch ? REACH_TOUCH_PX : REACH_PX;
    for (const item of this.items) {
      if (!item.seen || item.crowded || (!item.marked && item.disc < STAND_IN_PX)) continue;
      const d = Math.max(0, Math.hypot(clientX - item.sx, clientY - item.sy) - item.disc);
      if (d > reach) continue;
      const score = d + RANK_PX[item.rank];
      if (score < bestScore) {
        bestScore = score;
        best = item;
      }
    }
    return best;
  }

  /** A second tap on what is already being looked at (or a quick double tap) means "go there". */
  private tap(item: Item | null): void {
    const now = performance.now();
    const key = item?.key ?? '';
    const again = item !== null && ((key === this.lastTap.key && now - this.lastTap.time < 450) || (this.focus !== null && targetKey(this.focus) === key && !this.flight));
    this.lastTap = { key, time: now };
    if (item && again) this.host.onOpen(item.target);
    else this.host.onPick(item ? item.target : null);
  }
}

/** A soft round shadow: dark in the middle, fading to nothing at the edge (shared by both shadow quads). */
function shadowTexture(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d')!;
  const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.5, 'rgba(255,255,255,0.85)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gradient;
  g.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * OrbitHash — entry point. Creates every module and wires them together:
 *
 *   data/      catalogue + Map/Set indexes, orbit maths, catalogue facts, Wikipedia lookups
 *   worker/    SGP4 for the whole catalogue + screening, off the UI thread
 *   hashing/   the spatial hash (the algorithm behind the close-approach monitor)
 *   render/    globe, sky, map layers, satellites, 3D models, ground track, encounter view
 *   ui/        tool panels, inspector, monitor, encounter panel, walkthrough, transport bar
 */

import '@fontsource-variable/inter/opsz.css'; // with its optical sizes: the home page sets its distances at 168 px
import '@fontsource-variable/space-grotesk/index.css';
import '@fontsource-variable/jetbrains-mono/index.css';
import '@fontsource-variable/manrope/index.css';
import './style.css';
import './ui/menu.css';
import './ui/card.css';
import './ui/windows.css';
import './mobile.css';

import * as THREE from 'three';
import { mountLaunch } from './ui/launch.ts';
import { eciToGeodetic, gstime, type SatRec } from 'satellite.js';
import { buildCatalog, loadLive, loadSnapshot, searchCatalog, type Catalog } from './data/catalog.ts';
import { describe, type ModelKind } from './data/describe.ts';
import { displayName } from './data/names.ts';
import { makeSatrec, rangeKm, stateAt, sunDirection, wrapLon, type Observer, type Vec3 } from './data/ephemeris.ts';
import { loadRegions } from './data/regions.ts';
import { loadFacts, type CatalogFacts } from './data/satcat.ts';
import type { OmmRecord, Satellite, Snapshot } from './data/types.ts';
import { Aurora } from './render/aurora.ts';
import { CameraRig, easeIn, easeOut } from './render/cameraRig.ts';
import { ConjunctionMarkers } from './render/conjunctionMarkers.ts';
import { ConstellationView } from './render/constellation.ts';
import { EncounterViz, type EncounterFrame } from './render/encounterViz.ts';
import { CabinView } from './render/cabins/cabinPass.ts';
import { FirstPersonView } from './render/firstPerson.ts';
import { GeoOverlay } from './render/geoOverlay.ts';
import { createGlobe } from './render/globe.ts';
import { GridViz } from './render/gridViz.ts';
import { GroundTrack } from './render/groundTrack.ts';
import { OrbitLine } from './render/orbitLine.ts';
import { prewarmInIdle } from './render/prewarm.ts';
import { prewarmModels, SatelliteModel } from './render/satModels.ts';
import { behindEarth, legendFor, SatelliteCloud, swatchFor } from './render/satellites.ts';
import { createScene, EARTH_RADIUS, EARTH_RADIUS_KM, KM } from './render/scene.ts';
import { SiteMarker } from './render/siteMarker.ts';
import { createSky } from './render/sky.ts';
import { auText, farText, Places } from './ui/places.ts';
import { matchScore } from './ui/searchMatch.ts';
import type { Pose } from './render/space/spaceView.ts';
import { EarthTiles } from './render/tiles.ts';
import { OrbitAir } from './render/orbitAir.ts';
import { TOGETHER_KM_S } from './hashing/conjunction.ts';
import { AheadPanel } from './ui/ahead.ts';
import { Cinema } from './ui/cinema.ts';
import { SpaceTour, type OverviewFacts } from './ui/spaceTour.ts';
import { ConstellationsPanel } from './ui/constellations.ts';
import type { Contacts } from './ui/contacts.ts';
import { renderCrew, renderCrewSummary } from './ui/crew.ts';
import { CUSTOM_NORAD_ID, Designer, isSimFragment, type CollisionPlan } from './ui/designer.ts';
import { ImpactFlash } from './render/impactFlash.ts';
import { clearTrainChoice, renderFeed } from './ui/feed.ts';
import { $, fmt, fmtInt, fmtKm, fmtKmS, fmtRange, isDomeDisplay, setClockZone, setText, setUnits } from './ui/dom.ts';
import { EncounterPanel, type Encounter, type EncounterFocus } from './ui/encounterPanel.ts';
import { Filters } from './ui/filters.ts';
import { HashTrace } from './ui/hashTrace.ts';
import { Gallery } from './ui/gallery.ts';
import { HowTo } from './ui/howto.ts';
import { alertDistance, clockStamp, Inspector } from './ui/inspector.ts';
import { LoadingScreen } from './ui/intro.ts';
import { Landing } from './ui/landing.ts';
import { AboutWindow } from './ui/about.ts';
import { EclipseShadow } from './render/eclipseShadow.ts';
import { BODIES } from './space/bodies.ts';
import { WorldStrip } from './ui/worldStrip.ts';
import { startGlobeIcons } from './ui/globeIcon.ts';
import { IMAGE_CREDITS } from './space/imagery.ts';
import type { App, FrameInfo, SearchProvider } from './ui/app.ts';
import type { DomeLabel, DomeSolid } from './render/dome.ts';
import { freshLaunches, type FreshLaunch } from './data/fresh.ts';
import { KeepClear } from './ui/keepClear.ts';
import { CardTuck } from './ui/cardTuck.ts';
import { measure, nameSize } from './render/nameSize.ts';
import { Labels } from './ui/labels.ts';
import { DOCKED_KM, Monitor } from './ui/monitor.ts';
import { Search } from './ui/search.ts';
import { DEFAULT_SITE, SettingsStore, UI_SIZES, type Settings } from './ui/settings.ts';
import { ShareDialog, warmShare } from './ui/share.ts';
import { Sheets } from './ui/sheet.ts';
import { ImpactHud } from './ui/impactHud.ts';
import { CountryLabels } from './render/countryLabels.ts';
import { thumbnail } from './ui/thumb.ts';
import { clockBehind, TimeControls, type SimClock } from './ui/timeControls.ts';
import { Sidebar } from './ui/sidebar.ts';
import { ViewMenu } from './ui/viewMenu.ts';
import type { PanelName } from './ui/app.ts';
import { kindGroups } from './data/spacecraft.ts';
import { Tour } from './ui/tour.ts';
import { Watchlist } from './ui/watchlist.ts';
import type { ScreenStats } from './worker/protocol.ts';
import { SimClient } from './worker/SimClient.ts';

// The loading screen's launch scene goes up first, before anything heavy starts.
mountLaunch(document.querySelector<HTMLElement>('.launch')!);

// ---------------------------------------------------------------- state

const clock: SimClock = { time: Date.now(), speed: 1, paused: false };
let catalog: Catalog | null = null;
let baseSnapshot: Snapshot | null = null; // the downloaded data, without anything the user designed
let baseLive = false;
let customRecord: OmmRecord | null = null; // the user's own spacecraft (Tools → Designer)
let simRecords: OmmRecord[] = []; // the fragments of a simulated collision (ui/designer.ts), hidden until the moment
let simPlan: CollisionPlan | null = null;
let simAfter = false; // the clock is past the simulated impact (the target and impactor are gone, the fragments are there)
let facts = new Map<number, CatalogFacts>();
let conjunctionOn = false;
let gridOn = false;
let trainOn = false; // a satellite train is on show (showTrain): its banner is the way out
let screeningDistance = 10; // alert distance d, km
let observer: Observer = { name: '', latDeg: 0, lonDeg: 0 };
let skyLabelsOn = true;

// the selected object: exact SGP4 state, refreshed every frame
let selected: Satellite | null = null;
let selectedRec: SatRec | null = null;
let selEci: Vec3 | null = null; // km, inertial
let selScene: THREE.Vector3 | null = null; // scene units
const selVelocity = new THREE.Vector3(); // travel direction, scene axes

// the open close-approach view
let encFrame: EncounterFrame | null = null;
let replay: { endMs: number; holdMs: number } | null = null;
let encFocus: EncounterFocus = 'both'; // what the camera is centred on
let encModelSize = 0; // scene units
let encViewDistance = 0; // camera distance that frames both objects
let encPairDistance = 0; // … before allowing for the screening cells
let encTogether = false; // the open pair flies together (docked, in formation) rather than crossing
let openPanelName: PanelName | null = null; // the menu whose panel is open in the sidebar
let sideCardOpen = false; // a feature's card in the right dock (App.sideCard): the launch card
let encPairNorads: [number, number] = [0, 0]; // the two objects the close-approach view shows
let encAutoFrame = false; // the camera keeps both objects in view by itself (until the user zooms)

// screening bookkeeping
let screenSeq = 0;
let screenPending = false;
let screenDirty = false; // something changed → screen again right away
let lastScreenAt = -Infinity;
let lastStats: ScreenStats | null = null;
let frameCount = 0;

// Listeners registered by the feature modules (src/features/, through the App interface).
const frameHooks: ((frame: FrameInfo) => void)[] = [];
const selectHooks: ((sat: Satellite | null) => void)[] = [];
const catalogHooks: ((next: Catalog, previous: Catalog | null) => void)[] = [];
const factsHooks: ((facts: Map<number, CatalogFacts>) => void)[] = [];
const settingsHooks: ((settings: Settings, changed: keyof Settings | null) => void)[] = [];
const encounterHooks: ((encounter: Encounter | null) => void)[] = [];
const skyHooks: ((open: boolean) => void)[] = []; // the phone's full-screen sky view opened or closed
const homeHooks: (() => void)[] = [];
const escapeHooks: (() => boolean)[] = []; // features' own windows, closed by Escape before the tracker's (App.onEscape)
let lastPairs: { a: Uint32Array; b: Uint32Array } | null = null; // the monitor's latest list, closest first
let lastTraceAt = -Infinity;

// ---------------------------------------------------------------- modules

/**
 * A computer's layout, in pixels: the edge, the menu column, the sidebar and the card. The
 * stylesheet is where they are set (`:root` in ui/menu.css) and this reads them from it, so the
 * picture is centred in what the menu really leaves free. (They were written out here as 476, 396
 * and 412, and had to be kept in step with the stylesheet by hand.)
 */
const chrome = { edge: 16, rail: 72, side: 340, card: 352 };
function readChrome(): void {
  const style = getComputedStyle(document.documentElement);
  // Settings → Interface size draws the interface with CSS `zoom` (menu.css): its sizes on screen
  // are the tokens times that. (A phone has no zoom: its computed value is 1 there.)
  const zoom = parseFloat(getComputedStyle($('hud')).zoom) || 1;
  const px = (name: string, fallback: number): number => {
    const value = parseFloat(style.getPropertyValue(name));
    return (Number.isFinite(value) ? value : fallback) * zoom;
  };
  chrome.edge = px('--edge', 16);
  chrome.rail = px('--rail', 72);
  chrome.side = px('--side-w', 340);
  chrome.card = px('--card-w', 352);
}
readChrome();
const canvas = $<HTMLCanvasElement>('scene');
// The column's "View" item (ui/viewMenu.ts): it shows the view the camera is in until the camera is moved by hand.
const viewMenu = new ViewMenu();
if (!location.hash.includes('=')) viewMenu.mark('[data-view="1"]'); // the tracker opens in its usual view (a share link may open anywhere)
// (Heard on the way down from the window: a scene's own listener may keep the event to itself.)
for (const kind of ['pointerdown', 'wheel']) {
  window.addEventListener(kind, (event) => { if (event.target === canvas) viewMenu.clear(); }, { capture: true, passive: true });
}
if (!document.createElement('canvas').getContext('webgl2')) {
  // No 3D graphics here at all: say so instead of sitting on the loading screen for ever.
  $('loading-status').textContent = 'This browser or device cannot show 3D graphics (WebGL 2 is switched off or unsupported).';
  $('loading-status').style.color = 'var(--red)';
  throw new Error('WebGL 2 is not available');
}
const kit = createScene(canvas);

// ---- when something goes wrong ------------------------------------------------------------
// The graphics card can take the 3D context away (driver reset, memory pressure, the laptop
// switching GPUs). Left alone that is a permanently black canvas, so: say what happened and
// reload once the browser gives the context back (at most twice in a row, to avoid a loop).
let lastProblem = '';
canvas.addEventListener('webglcontextlost', (event) => {
  event.preventDefault();
  lastProblem = 'graphics context lost';
  showProblem('The graphics were reset by the browser. Reloading…', false);
  setTimeout(() => showProblem('The graphics were reset by the browser and did not come back.', true), 5000);
});
canvas.addEventListener('webglcontextrestored', () => {
  let reloads = 0;
  try {
    reloads = Number(sessionStorage.getItem('apsis.reloads') ?? '0');
    sessionStorage.setItem('apsis.reloads', String(reloads + 1));
  } catch { /* no storage: reload anyway, once */ }
  if (reloads < 2) location.reload();
  else showProblem('The graphics keep resetting on this device. Try Settings → Display → Fast after reloading.', true);
});
window.addEventListener('error', (event) => (lastProblem = event.message));
window.addEventListener('unhandledrejection', (event) => (lastProblem = String(event.reason)));

/** A plain message over the view, optionally with a Reload button. */
function showProblem(text: string, withReload: boolean): void {
  let box = document.getElementById('problem');
  if (!box) {
    box = document.createElement('div');
    box.id = 'problem';
    box.setAttribute('role', 'alert');
    document.body.append(box);
  }
  box.replaceChildren(text);
  if (withReload) {
    const reload = document.createElement('button');
    reload.className = 'btn btn-primary';
    reload.textContent = 'Reload';
    reload.addEventListener('click', () => location.reload());
    box.append(reload);
  }
}
const sim = new SimClient();
const loading = new LoadingScreen();
const landing = new Landing(); // the welcome page in front of everything (skipped for share links)
let texturesDone = 0;
// The heavier Earth textures wait until the catalogue has downloaded (boot() calls snapshotIn), so
// the two never share the connection: see "Loading order" in render/globe.ts.
let snapshotIn: () => void = () => undefined;
const snapshotArrived = new Promise<void>((resolve) => (snapshotIn = resolve));
const { globe, ready: texturesReady, essential: globeReady } = createGlobe(
  kit.scene,
  () => loading.progress(0.4 + 0.1 * ++texturesDone, 'Loading Earth textures'),
  snapshotArrived,
);
const sky = createSky(kit, globeReady); // its files are asked for once the globe's first maps are in
const overlay = new GeoOverlay(globe.earth, kit.scene);
const countryLabels = new CountryLabels(globe.earth, kit.camera); // Layers → Country names
const cloud = new SatelliteCloud(kit, sim);
const orbit = new OrbitLine(kit.eciGroup);
const track = new GroundTrack(kit.eciGroup);
const markers = new ConjunctionMarkers(kit, sim);
const encViz = new EncounterViz(kit);
const grid = new GridViz(kit, sim);
const eclipseShadow = new EclipseShadow(globe, globe.earth); // the Moon's shadow on the day side during a solar eclipse
const rig = new CameraRig(kit);
// Where the interface is, for the names over the picture to keep clear of (read once per change of layout).
const keepClear = new KeepClear();
// Everything beyond Earth orbit (the Moon, the planets, Webb, the Voyagers) is drawn by scenes
// of its own (ui/places.ts). `places.elsewhere` says the visitor is in one of them;
// `places.away` that the tracker is not being drawn at all, so none of its work needs doing.
// While one scene dissolves into another, the camera of the scene coming in is held where the
// other one's is; when that scene is the tracker, the pose to hold is kept here.
let heldPose: Pose | null = null;
const places = new Places({
  kit,
  backdrop: () => sky.backdrop(),
  time: () => clock.time,
  isPhone: () => isPhone(),
  drift: () => store.settings.earthDrift || spaceTour.isPlaying, // the autoplay always turns slowly round each world
  earthNight: () => globe.nightLights, // the Earth elsewhere wears the globe's own night lights (not a second copy)
  earthDay: (use) => globe.followDay(use), // …and its own day map, whichever size it holds
  underInterface: (left, top, right, bottom) => keepClear.covers(left, top, right, bottom), // names keep clear of the interface
  hoverCard: () => store.settings.hoverCard,
  cardOpened: () => sheets.reset(),
  cardChosen: () => {
    viewMenu.clear(); // the camera goes to what was chosen
    cardTuck.show(); // and a hidden card comes back for it
    if (isPhone() && openPanelName !== null) openPanel(null); // one sheet at a time on a phone: the card, not the menu it was chosen from
  },
  figures: () => sky.constellations,
  match: matchScore,
  jumpTo: (timeMs) => jumpTo(timeMs),
  jumpToNow: () => jumpToNow(),
  home: () => goHome(),
  setGrid: (on) => setGrid(on),
  toast: (text) => toast(text),
  trackerView: () => ({ scene: kit.scene, camera: kit.camera, target: kit.controls.target }),
  trackerPose: () => ({ rel: kit.camera.position.clone().divideScalar(EARTH_RADIUS), quat: kit.camera.quaternion.clone() }),
  holdTracker: (pose) => (heldPose = pose),
  surge: (factor, seconds) => {
    // Straight back from the Earth (as far as the tracker's camera may go), gathering speed.
    rig.follow = false;
    rig.flyToView(kit.camera.position.clone().setLength(Math.min(kit.camera.position.length() * factor, 410)), ORIGIN.clone(), seconds, easeIn);
  },
  settle: (seconds) => {
    // Carry on in from wherever the camera is to the whole-Earth distance, on the side it is on.
    rig.follow = false;
    rig.flyToView(kit.camera.position.clone().setLength(homeView().length()), ORIGIN.clone(), seconds, easeOut);
  },
  leaving: () => leaveTracker(),
  onAway: (away) => setAway(away),
});
// Phones: the place pill above the tab bar (it opens this place's views and the worlds), the grid of
// worlds, and the two-finger tap up a level (ui/worldStrip.ts).
const worldStrip = new WorldStrip({
  whereNow: () => places.whereNow(),
  go: (id) => places.goWorld(id),
  enter: (id) => places.goBody(id),
  whole: () => void places.visitSystem(),
  up: () => (places.elsewhere ? places.back() : places.openSystem()),
  chosen: () => openPanel(null),
});
// A view of a world or of the solar system was chosen (its button, its key, the logo's reset, the path's last name).
places.onView = (name) => viewMenu.mark(`[data-${places.atPlace ? 'place' : 'map'}-view='${name}']`);
places.onWhere = () => {
  worldStrip.update();
  const where = places.whereNow();
  $('mp-about-name').textContent = `About ${where.spot === 'place' ? BODIES[where.body].name : 'this world'}`;
  showPanels(); // Explore and Monitor follow the place
  // The views are this place's. When the place changes (this is called for every redraw of the
  // path, so compare), the list closes, and the item shows a view only where arriving IS one: the
  // solar system's usual view.
  const key = `${where.spot} ${where.spot === 'place' ? where.body : ''} ${where.beside ?? ''}`;
  if (key === viewPlace) return;
  const first = viewPlace === '';
  viewPlace = key;
  if (first && where.spot === 'tracker') return; // the page opening at the Earth: its usual view is already on the item
  viewMenu.setOpen(false);
  if (where.spot === 'map' && !where.beside) viewMenu.mark(`[data-map-view='${places.mapFraming}']`); // (SpaceView.setFocus has already chosen it: Places.pick draws the path after)
  else viewMenu.clear();
};
let viewPlace = '';
worldStrip.fillGrid($('system-worlds'));
$('system-worlds-open').addEventListener('click', () => {
  const grid = $('system-worlds');
  const open = grid.classList.toggle('is-hidden') === false;
  $('system-worlds-open').setAttribute('aria-expanded', String(open));
});
$('system-find').addEventListener('click', () => search.focus());
worldStrip.update();
const model = new SatelliteModel(kit);
const encModels = [new SatelliteModel(kit, false), new SatelliteModel(kit, false)]; // the two objects of a close approach
const labels = new Labels(kit, sim, cloud);
labels.underInterface = (left, top, right, bottom) => keepClear.covers(left, top, right, bottom);
const trace = new HashTrace(sim);
const site = new SiteMarker(globe.earth, kit); // the ground station / "you are here" marker
const tiles = new EarthTiles(globe.earth); // detailed imagery streamed in when zoomed close
const aurora = new Aurora(globe.earth); // tonight's aurora oval (live NOAA forecast)
aurora.onStatus = (text) => ($('aurora-status').textContent = text);
const constView = new ConstellationView(kit.eciGroup, globe.earth); // all orbits of one constellation + its ground coverage
let constMembers: number[] = []; // object indices of the constellation on show
const fp = new FirstPersonView(kit, canvas, () => {
  // back from a ride-along or sky view: the ordinary camera and the 3D model take over again
  viewMenu.clear();
  model.enabled = store.settings.model && !encPanel.isOpen;
  if (document.body.classList.contains('sky-immersive')) {
    document.body.classList.remove('sky-immersive'); // the phone's full-screen sky view puts the interface back
    hideSkyCard();
    for (const run of skyHooks) run(false);
  }
});
// Riding along: the cabin round the eye (its own pass, in metres) and the air and clouds of low orbit over the ground tiles.
const cabinView = new CabinView();
const orbitAir = new OrbitAir(globe.earth);
const drawCabin = (renderer: THREE.WebGLRenderer, view: THREE.Camera) => cabinView.draw(renderer, view);
fp.onCabin = (kind) => store.set('cabin', kind);
const watch = new Watchlist(sim, (sat) => select(sat), () => {
  labels.setPinned(watch.indices());
  if (selected) inspector.setStarred(watch.has(selected));
});

const filters = new Filters(() => {
  cloud.visibilityChanged();
  screenDirty = true;
});
const inspector = new Inspector(
  {
    onClose: () => select(null),
    onLock: (on) => setLock(on),
    onJump: (t) => jumpTo(t),
    onTrace: () => howto.open('hw-trace'),
    onStar: () => selected && watch.toggle(selected),
    onRide: () => rideAlong(),
  },
  () => observer,
);
// The card on the right can be hidden without letting go of what it is about (ui/cardTuck.ts).
const cardTuck = new CardTuck(() => Sheets.isPhone);
cardTuck.onChange = (tucked) => places.tuckCard(tucked); // (the tracker's picture follows in updateViewShift)
const encPanel = new EncounterPanel({
  onClose: () => closeEncounter(),
  onInspect: (sat) => {
    closeEncounter(true);
    select(sat);
  },
  onFocus: (which) => focusEncounter(which),
  onScrub: (t) => {
    replay = null;
    clock.speed = 1;
    clock.paused = true;
    timeControls.sync();
    jumpTo(t, true);
  },
  onReplay: (fromMs, toMs, speed) => startReplay(fromMs, toMs, speed, encPanel.encounter?.approach.tcaMs ?? toMs),
});
const monitor = new Monitor({
  onToggle: (on) => setConjunction(on),
  onDistance: (d) => {
    screeningDistance = d;
    screenDirty = true;
  },
  onPair: (a, b) => openEncounter(a, b),
  onJoined: (members) => showJoined(members),
  onHow: () => howto.open('hw-grid'),
});
const ahead = new AheadPanel(
  () => (catalog ? { records: catalog.sats.map((sat) => sat.omm), sats: catalog.sats, mask: cloud.visible.slice(), startMs: clock.time } : null),
  (approach) => {
    // A predicted pass: go to a few seconds before it and watch it happen live.
    jumpTo(approach.tcaMs - 6000);
    openEncounter(approach.a, approach.b);
  },
);
const howto = new HowTo((on) => {
  // "Draw the cells on the globe" pressed while reading the walkthrough from the home page:
  // there is no globe to see there, so go into the tracker first.
  if (on && landing.showing) {
    howto.close();
    landing.enter();
  }
  setGrid(on);
});
landing.setHost({ howItWorks: () => howto.open() });
$('landing-open').addEventListener('click', () => {
  if (cinema.isPlaying) cinema.stop();
  landing.open();
});
const timeControls = new TimeControls(
  clock,
  () => {
    replay = null; // touching the transport takes over from a running replay
    screenDirty = true;
  },
  (t) => jumpTo(t),
  () => jumpToNow(),
);

// ---- settings (layers, appearance, quality, ground station) -------------------------------

let qualitySetting: Settings['quality'] | null = null;
function applySettings(s: Settings, changed: keyof Settings | null): void {
  if (changed === null || changed === 'uiSize') {
    // The interface's size (menu.css: `zoom` on #hud, a computer only). The class tells
    // keepClear.ts that the boxes it keeps names out of have changed.
    document.documentElement.style.setProperty('--ui-zoom', String(Number(s.uiSize) / 100));
    for (const size of UI_SIZES) document.body.classList.toggle(`ui-size-${size}`, s.uiSize === size);
    readChrome();
    if (changed) showPanels();
  }
  cloud.setColorMode(s.colorMode);
  for (const mode of ['category', 'orbit', 'altitude']) document.body.classList.toggle(`color-${mode}`, s.colorMode === mode);
  if (changed === null || changed === 'colorMode') renderLegend(s.colorMode);
  labels.mode = s.labels;
  if (changed === 'newLaunches') markFresh();
  cloud.setPointSize(s.pointSize);
  kit.setBloom(s.glow);
  orbit.enabled = s.orbitPath;
  track.trackOn = s.groundTrack;
  track.footprintOn = s.footprint;
  model.enabled = s.model && !encPanel.isOpen && fp.mode !== 'satellite'; // riding along, the camera is inside it
  fp.setCabin(s.cabin);
  rig.autoOrbit = s.autoOrbit;
  rig.earthDrift = s.earthDrift;
  document.body.classList.toggle('quiet-ui', s.quietUi);
  site.set(s.siteLat, s.siteLon);
  site.setVisible(s.siteMarker);
  sky.setConstellations(s.constellations);
  sky.setBoundaries(s.boundaries);
  aurora.setVisible(s.aurora);
  tiles.enabled = s.sharpGround;
  places.setSharpGround(s.sharpGround);
  places.setGuessUnseen(s.guessUnseen);
  globe.setClouds(s.clouds);
  globe.setAtmosphere(s.atmosphere);
  overlay.setBorders(s.borders);
  countryLabels.setVisible(s.countryNames);
  overlay.setGraticule(s.graticule);
  overlay.setTerminator(s.terminator);
  sky.setStars(s.stars);
  sky.setPlanets(s.planets);
  skyLabelsOn = s.skyLabels;
  observer = { name: s.siteName, latDeg: s.siteLat, lonDeg: s.siteLon };
  // Units and clock: the formatting helpers in ui/dom.ts read these, so every panel follows.
  setUnits(s.units);
  setClockZone(s.clockZone);
  places.setSky(s.stars, s.constellations);
  places.setOptions({
    orbits: s.spaceOrbits, craftOrbits: s.spaceCraftOrbits, names: s.spaceNames, craft: s.spaceCraft, moons: s.spaceMoons, allCraft: s.spaceAllCraft, sites: s.landingSites, roverPaths: s.roverPaths,
    skyNames: s.skyLabels, enlarged: s.enlargeBodies, pictures: s.planetPictures, selOrbit: s.orbitPath, selTrack: s.groundTrack, selFootprint: s.footprint, selModel: s.model,
  });
  if (changed === null || changed === 'units') $('d-label').textContent = alertDistance(screeningDistance);
  if (changed === 'units' || changed === 'clockZone') {
    // Panels that only redraw when something happens are told to redraw now.
    ahead.refreshUnits();
    designer.refreshUnits();
    filters.refreshUnits();
    places.refreshUnits();
    updateDataNote();
  }
  if (changed === null || changed.startsWith('site') || changed === 'units' || changed === 'clockZone') inspector.observerChanged();
  if (s.quality !== qualitySetting) {
    qualitySetting = s.quality;
    kit.setQuality(s.quality === 'auto' ? 'balanced' : s.quality); // Auto starts balanced and steps down if needed
  }
  // Blurring the globe behind every panel costs GPU time each frame; skip it in Fast quality.
  document.body.classList.toggle('no-glass', !s.glass || kit.quality === 'fast');
  for (const run of settingsHooks) run(s, changed);
}
/** What each way of colouring the dots shows, in a line. */
const COLOR_HELP: Partial<Record<Settings['colorMode'], string>> = {
  category: 'Each kind of object its own color, as marked on the types above: Starlink, navigation, stations, debris…',
  orbit: 'Low, middle, geostationary and elliptical orbits in four colors, as marked on the orbits above.',
  altitude: 'How high it flies: the key below runs from 300 km to geostationary height.',
  owner: 'Who runs it: the country or company.',
  age: 'When it was launched: the oldest glow red, this year’s cyan.',
  tilt: 'How steeply its orbit crosses the equator.',
  fresh: 'How long ago its orbit was last measured: stale ones stand out.',
};
// Each choice of the color picker carries a strip of its own colors, so they can be compared before choosing.
for (const button of document.querySelectorAll<HTMLElement>('.color-modes [data-value]')) {
  const key = button.querySelector<HTMLElement>('.cm-key');
  if (key) key.style.background = swatchFor(button.dataset.value as Settings['colorMode']);
}
/** The key under the colour picker: a gradient with tick labels, or a list of swatches. */
function renderLegend(mode: Settings['colorMode']): void {
  // One line under the choice saying what the colours mean (the Browse tab: "easier to see what does what").
  const help = document.getElementById('color-help');
  if (help) help.textContent = COLOR_HELP[mode] ?? '';
  const legend = legendFor(mode);
  const box = $('color-legend');
  box.classList.toggle('is-hidden', legend === null);
  box.replaceChildren();
  if (!legend) return;
  if ('gradient' in legend) {
    const bar = document.createElement('i');
    bar.style.setProperty('--legend-bar', legend.gradient);
    const ticks = document.createElement('div');
    ticks.append(...legend.ticks.map((text) => Object.assign(document.createElement('span'), { textContent: text })));
    box.append(bar, ticks);
  } else {
    const list = document.createElement('div');
    list.className = 'swatches';
    list.append(...legend.swatches.map(([name, color]) => {
      const item = document.createElement('span');
      const dot = document.createElement('b');
      dot.style.background = color;
      item.append(dot, name);
      return item;
    }));
    box.append(list);
  }
}
const store = new SettingsStore(applySettings);
ahead.refreshUnits(); // these two were built before the saved units were known
filters.refreshUnits();

// Location is only ever used after the user has said yes in Apsis itself (the button, the
// tour, or the one-time question below) — and then the browser asks again in its own prompt.
const LOCATION_CONSENT = 'apsis.location.consent'; // 'yes' | 'no'
const consent = (): string | null => {
  try {
    return localStorage.getItem(LOCATION_CONSENT);
  } catch {
    return null;
  }
};
const setConsent = (value: 'yes' | 'no') => {
  try {
    localStorage.setItem(LOCATION_CONSENT, value);
  } catch { /* storage unavailable: the question may be asked again next visit */ }
};

/** Make the position the browser gave the ground station (rounded to about a kilometre) and mark it on the globe. */
function placeMe(position: GeolocationPosition): void {
  store.set('siteName', 'My location');
  store.set('siteLat', Math.round(position.coords.latitude * 100) / 100);
  store.set('siteLon', Math.round(position.coords.longitude * 100) / 100);
  store.set('siteMarker', true);
}

/**
 * For features that are about "where you are" (visible passes): make sure the ground station
 * is the visitor's own place, asking the browser for it if it is still the built-in example.
 * Resolves true when it is theirs (found now, found earlier, or typed into Settings), false if
 * the browser cannot say or they declined. Called from the visitor's own click, which is the yes.
 */
function useMyLocation(): Promise<boolean> {
  const site = store.settings;
  const builtIn = site.siteName === DEFAULT_SITE.name && site.siteLat === DEFAULT_SITE.latDeg && site.siteLon === DEFAULT_SITE.lonDeg;
  if (!builtIn) return Promise.resolve(true);
  if (!navigator.geolocation) return Promise.resolve(false);
  setConsent('yes');
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        placeMe(position);
        resolve(true);
      },
      () => resolve(false),
      { timeout: 10000, maximumAge: 600000 },
    );
  });
}

/**
 * Ask the browser where the user is, make that the ground station, and show it on the globe.
 * `quiet` = a returning visitor who already agreed: update the position without messages or camera moves.
 */
function locate(quiet = false): void {
  if (!navigator.geolocation) {
    if (!quiet) toast('This browser cannot share a location');
    return;
  }
  if (!quiet) {
    setConsent('yes'); // pressing the button is the yes
    toast('Asking the browser for your location…', 9000);
  }
  navigator.geolocation.getCurrentPosition(
    (position) => {
      placeMe(position);
      if (quiet) return;
      toast('You are the green dot. Passes and the sky view now use this spot.', 5000);
      if (fp.mode === 'off' && !encPanel.isOpen) {
        rig.follow = false;
        inspector.setLock(false);
        rig.flyToView(site.worldPosition(new THREE.Vector3()).normalize().multiplyScalar(15), ORIGIN.clone(), 2);
      }
    },
    () => {
      if (!quiet) toast('Location was not shared. You can type coordinates in Settings.', 5000);
    },
    { timeout: 10000, maximumAge: 600000 },
  );
}

/** The one-time question, shown after the tour (or the intro, for returning visitors who were never asked). */
function askForLocation(): void {
  if (consent() !== null || !navigator.geolocation || document.getElementById('loc-ask')) return;
  const card = document.createElement('div');
  card.id = 'loc-ask';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', 'Show your location');
  card.innerHTML = '<h2>Show where you are on the globe?</h2>'
    + '<p>Apsis can mark your location with a green dot and use it for passes overhead and the sky view. It stays in this browser and is never shared.</p>'
    + '<div><button class="btn" data-answer="no">No thanks</button><button class="btn btn-primary" data-answer="yes">Allow</button></div>';
  card.addEventListener('click', (event) => {
    const answer = (event.target as HTMLElement).closest<HTMLElement>('[data-answer]')?.dataset.answer;
    if (!answer) return;
    card.remove();
    if (answer === 'yes') locate();
    else setConsent('no');
  });
  document.body.append(card);
}

/** A returning visitor who agreed before, and whose browser still grants it: refresh the position silently. */
function refreshLocationIfAllowed(): void {
  if (consent() !== 'yes' || !navigator.permissions) return;
  void navigator.permissions.query({ name: 'geolocation' }).then((status) => {
    if (status.state === 'granted') locate(true);
  }, () => { /* permissions API not supported for geolocation: leave the saved position */ });
}
$('locate').addEventListener('click', () => locate());
$('locate-top').addEventListener('click', () => locate());

// ---- tool panels (the rail on the left opens one at a time) -------------------------------

// The menu is the same at every place: Explore, Live, Tools, Layers, Settings, Help. Only what
// Explore holds follows the place (showPanels), and the close-approach monitor in Tools.
/** The close-approach monitor: a section of Tools since 1.0.4 (it had a button of its own in the column). */
const monitorSection = document.querySelector<HTMLDetailsElement>("details[data-section='monitor']")!;
const monitorOpen = (): boolean => openPanelName === 'tools' && monitorSection.open;
/** Open the monitor (C, the screening switched on, the search, the tour): Tools, on its section. */
function openMonitor(): void {
  sidebar.open('monitor');
}
function openPanel(name: PanelName | null): void {
  if (name !== null && name !== openPanelName) sidebar.arrive(name);
  openPanelName = name;
  if (name !== null) sheets.reset(); // phones: a sheet always opens at its normal height
  document.body.classList.toggle('panel-open', name !== null); // bars stay solid while a tool panel is in use
  showPanels();
  viewKey = '';
}
/**
 * Show the open menu's panel and hide the others. Explore is the Earth's catalogue in the tracker,
 * the list of what is there at another world, and the craft round the Sun on the solar system;
 * the monitor (in Tools) is the tracker's or that place's. Called again whenever the place changes.
 */
function showPanels(): void {
  const away = places.whereNow().spot !== 'tracker';
  // (More and the place pill's sheet exist only on a phone: a window made wider puts them away.)
  if (!Sheets.isPhone && (openPanelName === 'more' || openPanelName === 'place')) {
    openPanelName = null;
    document.body.classList.remove('panel-open');
  }
  for (const button of document.querySelectorAll<HTMLElement>('.rail-btn[data-panel], .m-pill[data-panel]')) {
    const panel = button.dataset.panel as PanelName;
    const on = panel === openPanelName;
    button.classList.toggle('is-on', on);
    button.setAttribute('aria-expanded', String(on));
    if (panel === 'objects') places.toggleHere(on && away);
    $(`panel-${panel}`).classList.toggle('is-hidden', !on || (away && panel === 'objects'));
  }
  // The monitor away from the Earth screens only while it is on screen (the Earth's own is
  // hidden there by space.css, and this one at the Earth).
  places.toggleWatch(away && monitorOpen());
  // Away from the tracker the views move their own picture clear of the sidebar (and ease it themselves).
  places.setSide(Sheets.isPhone || openPanelName === null ? 0 : -(chrome.edge + chrome.rail + chrome.side) / 2 / window.innerWidth);
}
window.addEventListener('resize', () => {
  readChrome(); // (a narrow window has a narrower sidebar and card)
  showPanels();
});
const togglePanel = (name: PanelName) => openPanel(openPanelName === name ? null : name);
const sidebar = new Sidebar({
  away: () => places.elsewhere,
  toEarth: () => places.visit('earth'),
  openPanel: (name) => openPanel(name),
  closePanel: () => openPanel(null),
});
for (const button of document.querySelectorAll<HTMLElement>('.rail-btn[data-panel], .m-pill[data-panel]')) {
  button.addEventListener('click', () => togglePanel(button.dataset.panel as PanelName));
}
for (const button of document.querySelectorAll<HTMLElement>('[data-close-panel]')) {
  button.addEventListener('click', () => openPanel(null));
}
monitorSection.addEventListener('toggle', () => showPanels()); // (opened or left: the place's monitor starts or stops)

// ---- phones: panels are bottom sheets ------------------------------------------------------

const isPhone = () => Sheets.isPhone;
let viewKey = ''; // the view offset last given to the camera (cleared to force it to be set again)
let heroShift = 0; // 0 … 1: how far the globe is moved aside to sit beside the home page's headline
let sideShift = 0; // pixels the picture is moved right, to stay in the middle of what the open sidebar leaves free
const sheets = new Sheets(() => (viewKey = '')); // sheets can be dragged to any height
window.addEventListener('resize', () => (viewKey = ''));
/**
 * On a phone a sheet covers the lower part of the screen, so the centre of the 3D view is
 * moved up into the visible part — otherwise the selected object would sit behind the sheet.
 */
/**
 * Where the globe sits on the screen. Normally in the middle; moved up on a phone while a
 * bottom sheet is open; and, while the home page is up, moved to the right of its headline
 * (above it on a narrow screen) so the live globe is that page's picture. The move to and
 * from the home-page position is eased, so going into the tracker is one continuous shot.
 */
function updateViewShift(dt: number): void {
  const immersive = document.body.classList.contains('sky-immersive'); // every sheet is put away: the sky gets the whole screen
  const sheetOpen = isPhone() && !immersive && (inspector.isOpen || encPanel.isOpen || openPanelName !== null || sideCardOpen);
  // A phone's sheet floats above the two pills and the tab bar (144 px), under the top capsule (64 px):
  // the picture's centre goes to the middle of what is left between the capsule and the sheet.
  const sheet = sheetOpen ? sheets.current + 80 : 0;
  const target = landing.showing ? 1 : 0;
  heroShift = Math.abs(target - heroShift) < 0.002 ? target : heroShift + (target - heroShift) * Math.min(1, dt * 2.6);
  const width = window.innerWidth, height = window.innerHeight;
  const narrow = width <= 860; // the home page stacks its picture over its words below this width
  // A computer's sidebar covers the left of the picture (the edge, the menu column and the panel);
  // a card on the right covers its width and the edge. The picture's centre goes to the middle of
  // what is left. (The numbers are the stylesheet's: `chrome`, read by readChrome.)
  // (Up to 1000 px wide the two do not fit side by side, and the card steps aside for the sidebar: menu.css.)
  // There a card alone covers half of the picture, so the centre goes to the middle of what the column and the card leave.
  // A card hidden with its chevron (ui/cardTuck.ts) leaves the picture the whole width.
  const anyCard = (inspector.isOpen || encPanel.isOpen || sideCardOpen) && !cardTuck.tucked;
  const cardOpen = width > 1000 && anyCard;
  const chromeOff = isPhone() || landing.showing || document.body.classList.contains('ui-hidden');
  const menuWide = chrome.edge + chrome.rail + chrome.side, cardWide = chrome.card + chrome.edge;
  const side = chromeOff ? 0 : openPanelName !== null ? (menuWide - (cardOpen ? cardWide : 0)) / 2 : anyCard && width <= 1000 ? (chrome.edge + chrome.rail - cardWide - 16) / 2 : 0;
  sideShift = Math.abs(side - sideShift) < 0.5 ? side : sideShift + (side - sideShift) * Math.min(1, dt * 6);
  const dx = Math.round(heroShift * (narrow ? 0 : -0.21 * width) - sideShift); // a negative offset moves the picture right
  const dy = Math.round(heroShift * (narrow ? 0.17 * height : 0) + sheet / 2); // a positive one moves it up
  const key = `${width},${height},${dx},${dy}`;
  if (key === viewKey) return;
  viewKey = key;
  if (dx === 0 && dy === 0) kit.camera.clearViewOffset();
  else kit.camera.setViewOffset(width, height, dx, dy, width, height);
}

// A phone's rows that stand in for a control elsewhere simply press it (More's Settings and Help).
for (const button of document.querySelectorAll<HTMLElement>('[data-proxy]')) {
  button.addEventListener('click', () => document.querySelector<HTMLElement>(button.dataset.proxy!)?.click());
}
// The place pill's sheet: a view chosen puts the sheet away (the picture is what was asked for); "About
// Mars" opens that world's card, which a phone does not open by itself on arrival; and the way out.
for (const button of document.querySelectorAll<HTMLElement>('#panel-place .m-view')) {
  button.addEventListener('click', () => openPanel(null));
}
$('mp-about').addEventListener('click', () => {
  openPanel(null);
  places.showWorld();
});

// A phone's search: one round button in the top capsule; the field opens over the capsule while it
// is in use (mobile.css, `m-search-open`), and steps back when it is left empty. The field is the
// same one, with every behaviour it has: anything that focuses it (Explore's "Find an object", a
// command) opens it.
{
  const field = $<HTMLInputElement>('search');
  const chip = $('search-filter');
  const wrap = field.parentElement!;
  // A computer's field is small until it is wanted too (menu.css, `.search.is-open`): the same
  // "in use", and a pointer that has rested on it.
  let rested = false, restTimer = 0, leaveTimer = 0;
  const showSearch = (on: boolean) => {
    document.body.classList.toggle('m-search-open', on);
    wrap.classList.toggle('is-open', on || rested);
  };
  // The field is in use while it has the focus, holds text, or shows the chip of a chosen type.
  const inUse = () => document.activeElement === field || field.value !== '' || !chip.classList.contains('is-hidden');
  field.addEventListener('focus', () => showSearch(true));
  field.addEventListener('blur', () => {
    // (A moment later: a tap on a suggestion blurs the field before it lands.)
    window.setTimeout(() => showSearch(inUse()), 180);
  });
  // The chip can go with no blur at all ("Show everything", Explore's reset, the logo): the field
  // steps back then too. It used to stay over the capsule, empty, and the idle dim never returned.
  new MutationObserver(() => showSearch(inUse())).observe(chip, { attributes: true, attributeFilter: ['class'] });
  // The pointer resting on it opens it (a pointer passing over does not), and leaving it empty closes it.
  wrap.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'mouse') return;
    window.clearTimeout(leaveTimer);
    restTimer = window.setTimeout(() => {
      rested = true;
      showSearch(inUse());
    }, 220);
  });
  wrap.addEventListener('pointerleave', () => {
    window.clearTimeout(restTimer);
    leaveTimer = window.setTimeout(() => {
      rested = false;
      showSearch(inUse());
    }, 350);
  });
  // Escape closes it: what was typed goes too, or the field would stay open over its text. (Before
  // the field's own handler, which puts the list away and gives up the focus.)
  field.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.isComposing || field.value === '') return;
    field.value = '';
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }, { capture: true });
  $('m-search').addEventListener('click', () => {
    showSearch(true);
    search.focus();
  });
  $('m-find').addEventListener('click', () => {
    showSearch(true);
    search.focus();
  });
  $('m-search-close').addEventListener('click', () => {
    field.value = '';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.blur();
    showSearch(false);
  });
}

// A phone's time pill (mobile.css): play, the clock, the running speed, Now. The speed button opens
// the speeds as a row above the pill; a tap on the clock opens the full controls (timeControls.ts
// puts `is-open` on the bar, and <body> follows with `m-time-open`). A speed chosen, or a tap
// anywhere else, puts the row away.
const timeBar = document.querySelector<HTMLElement>('.timebar')!;
{
  const speedButton = $('m-speed'), speeds = $('speeds');
  const setSpeeds = (open: boolean) => {
    timeBar.classList.toggle('m-speeds-open', open);
    speedButton.setAttribute('aria-expanded', String(open));
  };
  speedButton.addEventListener('click', (event) => {
    event.stopPropagation();
    setSpeeds(!timeBar.classList.contains('m-speeds-open'));
  });
  speeds.addEventListener('click', () => setSpeeds(false));
  document.addEventListener('pointerdown', (event) => {
    if (timeBar.classList.contains('m-speeds-open') && !(event.target as HTMLElement).closest('#speeds, #m-speed')) setSpeeds(false);
  });
  // What the button says is the running speed's own label ("1×", "day/s"); between the listed speeds, the number.
  const label = () => {
    const on = speeds.querySelector<HTMLElement>('button.is-on');
    const text = on?.textContent ?? `${Math.round(Math.abs(clock.speed))}×`;
    speedButton.textContent = text;
    // The name says the speed too: a fixed "Speed" hid the button's own changing words from a screen reader.
    speedButton.setAttribute('aria-label', `Speed ${text}${timeBar.dataset.direction === 'back' ? ', backwards' : ''}`);
  };
  new MutationObserver(label).observe(speeds, { attributes: true, attributeFilter: ['class'], subtree: true });
  new MutationObserver(label).observe(timeBar, { attributes: true, attributeFilter: ['data-direction'] });
  label();
  new MutationObserver(() => {
    const open = timeBar.classList.contains('is-open');
    document.body.classList.toggle('m-time-open', open);
    if (open) setSpeeds(false);
    // One thing at a time on a phone: the full time controls are not laid over an open sheet.
    if (open && isPhone() && openPanelName !== null) openPanel(null);
  }).observe(timeBar, { attributes: true, attributeFilter: ['class'] });
  // The place pill takes what the time pill leaves of the row (its name shortens before the clock does).
  if (typeof ResizeObserver === 'function') {
    // The place pill takes what the time pill leaves of the row; with too little left for a name it keeps its globe only.
    new ResizeObserver(() => {
      const width = Math.round(timeBar.getBoundingClientRect().width);
      $('hud').style.setProperty('--m-time', `${width}px`);
      $('m-place').classList.toggle('is-tight', window.innerWidth - 32 - width < 112);
    }).observe(timeBar);
  }
}

const fitLabelsToScreen = () => (labels.nearby = Sheets.isPhone ? 14 : 70); // a phone screen fits fewer name tags
fitLabelsToScreen();
window.addEventListener('resize', fitLabelsToScreen);
/** A short tick on phones that support it (Android), so a tap that selects something can be felt. */
const haptic = () => {
  if (isPhone() && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(8); // browsers refuse it before the first tap
};

// ---- small helpers -------------------------------------------------------------------------

const UP = new THREE.Vector3(0, 1, 0);
const ORIGIN = new THREE.Vector3();
const toScene = (p: Vec3) => new THREE.Vector3(p.x, p.z, -p.y).multiplyScalar(KM);

let toastTimer = 0;
const toastEl = document.createElement('div');
toastEl.id = 'toast';
document.body.append(toastEl);
function toast(text: string, ms = 2600): void {
  toastEl.textContent = text;
  toastEl.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('is-on'), ms);
}

/** Recompute the selected object's exact position and velocity for the current clock time. */
function refreshSelected(): void {
  const state = selectedRec ? stateAt(selectedRec, clock.time) : null;
  if (!state) {
    selEci = selScene = null;
    return;
  }
  selEci = state.position;
  selScene = toScene(state.position);
  selVelocity.set(state.velocity.x, state.velocity.z, -state.velocity.y);
}

// ---------------------------------------------------------------- selection + camera

const FOCUS_DISTANCE = 0.1; // scene units (100 km): the 3D model fills about a quarter of the view

function select(sat: Satellite | null): void {
  followingCloud = false; // the camera is now the visitor's choice, not the debris cloud's
  if (sat && trainOn) endTrain(false); // choosing an object ends the train on show (the camera goes to the object)
  if (encPanel.isOpen && sat) closeEncounter(true);
  if (fp.mode === 'satellite') fp.exit(); // the ride is tied to the object being left
  selected = sat;
  selectedRec = sat ? makeSatrec(sat) : null;
  orbit.setSatellite(sat);
  track.setSatellite(selectedRec, sat ? sat.periodMin : 0);
  lastTraceAt = -Infinity;
  refreshSelected();
  if (!sat) {
    inspector.hide();
    model.setKind(null);
    $('reticle').classList.add('is-hidden');
    rig.follow = false;
    rig.release();
    for (const run of selectHooks) run(null);
    return;
  }
  model.setKind(describe(sat).kind);
  rig.follow = true;
  // A hidden card comes back for what was chosen; stepping through a type with the browse bar keeps it hidden.
  if (!document.body.classList.contains('browsing')) cardTuck.show();
  if (isPhone()) openPanel(null); // one sheet at a time on a phone
  sheets.reset();
  haptic();
  inspector.show(sat, facts.get(sat.noradId), true);
  inspector.setStarred(watch.has(sat));
  updateAim();
  updateNewLine();
  // The two crewed stations also list who is aboard right now.
  $('rc-crew').replaceChildren();
  if (sat.name === 'ISS (ZARYA)') renderCrew($('rc-crew'), 'ISS');
  else if (sat.name === 'CSS (TIANHE)') renderCrew($('rc-crew'), 'Tiangong');
  rig.flyToFocus(() => selScene, FOCUS_DISTANCE);
  for (const run of selectHooks) run(sat);
}

/** Camera lock: on = the object stays in the centre and the camera turns around it. */
function setLock(on: boolean): void {
  rig.follow = on;
  inspector.setLock(on);
  if (on && selected && selScene) {
    const distance = THREE.MathUtils.clamp(kit.camera.position.distanceTo(selScene), 0.03, 16);
    rig.flyToFocus(() => selScene, Math.min(distance, 1.2), 1.2);
  }
}

// ---- first-person views -------------------------------------------------------------------

/** Ride along: sit on the selected object and look out from it. */
function rideAlong(): void {
  if (fp.mode === 'satellite') return fp.exit();
  if (!selected) return;
  model.enabled = false; // the camera is inside it
  fp.enterSatellite(selected.name);
}

/**
 * How a ride-along is exposed: as footage from orbit is, for the bright Earth below, more on
 * the night side (city lights, the cabin's own lamps). Against the app's usual picture
 * (no exposure at all) the Earth from the Space Station looked dull and dark.
 */
const RIDE_EXPOSURE_DAY = 1.5;
const RIDE_EXPOSURE_NIGHT = 2.3;
/** Riding along, what is this close is part of the craft (the eye is 1 km above it: firstPerson.ts, SATELLITE_NUDGE). */
const RIDE_HIDE_KM = 3;
let rideLight = 0; // 0 … 1: how far the ride-along's exposure has come in (eased both ways)
let rideExposure = RIDE_EXPOSURE_DAY;

/** Every frame: the cabin round the eye, the air and clouds of low orbit, and the exposure, while riding along. */
function updateRide(dt: number): void {
  const ride = places.away ? null : fp.rideFrame;
  const kind = fp.cabinKind;
  if (ride && kind !== cabinView.cabin) cabinView.setKind(kind); // built the first time it is asked for
  cabinView.update(!!ride && kind !== 'open', ride, ride?.position ?? null, globe.sunDirection);
  kit.setOverlay(cabinView.active ? drawCabin : null);
  if (document.body.classList.contains('in-cabin') !== cabinView.active) document.body.classList.toggle('in-cabin', cabinView.active); // no name tags over the cabin
  if (document.body.classList.contains('riding') !== !!ride) document.body.classList.toggle('riding', !!ride); // the ride's banner and card rest with the bars (style.css, the idle fade)
  // The craft ridden and what is docked to it are all round the eye: no dots or names for them.
  cloud.hideNear(ride ? RIDE_HIDE_KM : 0);
  labels.hideWithinKm = ride ? RIDE_HIDE_KM : 0;
  orbitAir.update(!!ride && tiles.enabled, kit.camera.position, globe.sunDirection, dt);
  tiles.setOrbit(orbitAir.amount);
  // The ground below in daylight (the Sun's height there) or not: between the two through dusk.
  const below = ride ? ride.position.clone().normalize().dot(globe.sunDirection) : 1;
  // Under a low Sun (a winter noon, an evening) the ground gets a fraction of the light it gets
  // at noon in the tropics (tiles.ts: 0.05 + 1.1 × the Sun's height), and at one exposure it went
  // nearly black, the air's blue over it reading as a flat teal. A camera or an eye opens up for
  // it: the same picture as under a high Sun, up to 2.6 times brighter, none of it above ~40°.
  const lowSun = THREE.MathUtils.clamp(0.75 / (0.05 + 1.1 * Math.max(below, 0)), 1, 2.6);
  const want = THREE.MathUtils.lerp(RIDE_EXPOSURE_NIGHT, RIDE_EXPOSURE_DAY * lowSun, THREE.MathUtils.smoothstep(below, -0.25, 0.05));
  rideExposure += (want - rideExposure) * Math.min(1, dt / 2.5);
  rideLight += ((ride ? 1 : 0) - rideLight) * Math.min(1, dt * 2.5);
  if (!ride && rideLight < 0.01) rideLight = 0;
  kit.setExposure(rideLight > 0 ? 1 + (rideExposure - 1) * rideLight : null);
}

/** Sky view: stand at the ground station and watch the objects cross overhead. */
function skyView(): void {
  if (fp.mode === 'ground') return fp.exit();
  if (encPanel.isOpen) closeEncounter(true);
  fp.enterGround(observer);
  viewMenu.mark('#view-sky');
}
$('view-sky').addEventListener('click', skyView);

/**
 * The phone's sky button: hold the phone up and see what is overhead, with nothing else on
 * the screen. Tapping it is the visitor asking for exactly that, so the browser's own
 * location question (and, on an iPhone, the motion-sensor question) is put straight away;
 * both have to be asked from inside the tap or the browser ignores them. The view opens once
 * the location has been answered either way: refused, it shows the sky above the saved
 * ground station instead and says so.
 */
function skyFromPhone(): void {
  if (fp.mode === 'ground') return fp.exit();
  const motion = fp.askMotionPermission();
  const enter = (note: string | null) => {
    openPanel(null);
    if (encPanel.isOpen) closeEncounter(true);
    document.body.classList.add('sky-immersive');
    fp.enterGround(observer);
    for (const run of skyHooks) run(true);
    void motion.then((allowed) => {
      if (allowed && fp.mode === 'ground') fp.useMotion();
    });
    if (note) toast(note, 5000);
  };
  if (!navigator.geolocation) return enter(`This browser cannot share a location. Showing the sky above ${observer.name}.`);
  setConsent('yes'); // pressing the button is the yes
  navigator.geolocation.getCurrentPosition(
    (position) => {
      placeMe(position);
      enter(null);
    },
    () => enter(`Location was not shared. Showing the sky above ${observer.name}.`),
    { timeout: 10000, maximumAge: 600000 },
  );
}
$('m-sky').addEventListener('click', skyFromPhone);

// ---- close-approach view ------------------------------------------------------------------

/** Are these two catalogued objects one spacecraft right now: at the same place and not moving apart? */
function joinedNow(a: Satellite, b: Satellite): boolean {
  const sa = stateAt(makeSatrec(a), clock.time), sb = stateAt(makeSatrec(b), clock.time);
  if (!sa || !sb) return false;
  const apart = Math.hypot(sa.position.x - sb.position.x, sa.position.y - sb.position.y, sa.position.z - sb.position.z);
  const drift = Math.hypot(sa.velocity.x - sb.velocity.x, sa.velocity.y - sb.velocity.y, sa.velocity.z - sb.velocity.z);
  return apart < DOCKED_KM && drift < TOGETHER_KM_S;
}

/**
 * A spacecraft that the catalogue lists as several objects (a station's modules, the capsules
 * docked to it, a servicing vehicle on its client). There is no pair to draw: they are at the
 * same place, so the close-approach view would show one model and "0 m". Select the
 * spacecraft itself (its oldest part) and say what the visitor is looking at.
 */
function showJoined(members: number[]): void {
  if (!catalog) return;
  const sats = members.map((index) => catalog!.sats[index]).sort((p, q) => p.noradId - q.noradId);
  select(sats[0]);
  toast(
    sats.length === 2
      ? `${sats[0].name} and ${sats[1].name} are joined: listed as two objects, flying as one.`
      : `${sats[0].name} is listed as ${sats.length} objects (its parts and what is docked to it). They fly as one spacecraft.`,
    6500,
  );
}

function openEncounter(aIndex: number, bIndex: number): void {
  if (!catalog) return;
  if (joinedNow(catalog.sats[aIndex], catalog.sats[bIndex])) return showJoined([aIndex, bIndex]); // one spacecraft, not a pair
  if (fp.mode !== 'off') fp.exit();
  if (selected) {
    // leave the inspector without sending the camera back to the whole-Earth view
    selected = selectedRec = null;
    orbit.setSatellite(null);
    track.setSatellite(null, 0);
    model.setKind(null);
    inspector.hide();
    $('reticle').classList.add('is-hidden');
  }
  if (isPhone()) openPanel(null);
  sheets.reset();
  encPairNorads = [catalog.sats[aIndex].noradId, catalog.sats[bIndex].noradId];
  cardTuck.show(); // (another pair chosen while this card was hidden)
  const encounter = encPanel.open(catalog.sats[aIndex], catalog.sats[bIndex], clock.time, screeningDistance);
  const { approach, windowS } = encounter;
  encViz.show(encounter.recA, encounter.recB, approach, windowS);
  monitor.setActive(aIndex, bIndex);
  markers.setVisible(false); // the encounter drawing replaces the generic red markers
  model.enabled = false;

  // Both objects get their 3D model. Models are drawn far larger than life, so their size is
  // tied to the miss distance — big enough to see, never so big that the two overlap.
  encModels[0].setKind(describe(encounter.a).kind);
  encModels[1].setKind(describe(encounter.b).kind);
  encViz.setModelsShown(store.settings.model);

  // Frame the pair itself: close enough that the two models and the gap between them fill
  // the view (the gap spans roughly half the screen at the closest point).
  const nowKm = rangeKm(encounter.recA, encounter.recB, clock.time);
  const gapKm = approach.coMoving && Number.isFinite(nowKm) ? Math.max(nowKm, approach.missKm) : approach.missKm;
  encTogether = approach.coMoving;
  encPairDistance = THREE.MathUtils.clamp(Math.max(gapKm, 0.3) * 2.6 * KM, 0.0004, 1.2);
  encViewDistance = encounterViewDistance();
  encModelSize = Math.max(gapKm * 0.32, 0.05) * KM; // a third of the gap: large, but they can never touch
  // Time keeps running: the pair is watched live. (Replay and the scrubber in the panel are there
  // for a slow-motion or frozen look at the closest point.)
  encFrame = encViz.update(clock.time, realSeconds);
  focusEncounter('both', 1.4);
  for (const run of encounterHooks) run(encounter);
}

/**
 * How far back the camera sits for the whole pair. With the screening cells shown it has to
 * be far enough to take in both objects' cells (each d km wide), not just the two objects.
 */
function encounterViewDistance(): number {
  return gridOn ? Math.max(encPairDistance, screeningDistance * KM * 5.5) : encPairDistance;
}

/** Centre the camera on one object of the pair (to zoom in and turn around it), or on both. */
function focusEncounter(which: EncounterFocus, duration = 1.1): void {
  encFocus = which;
  encAutoFrame = which === 'both';
  encPanel.setFocus(which);
  rig.follow = true;
  rig.flyToFocus(
    () => (!encFrame ? null : encFocus === 'a' ? encFrame.a : encFocus === 'b' ? encFrame.b : encFrame.mid),
    which === 'both' ? encViewDistance : encModelSize * 4.5,
    duration,
    encModelSize * 1.1, // may zoom right up to the model
  );
}

function closeEncounter(keepCamera = false): void {
  if (!encPanel.isOpen) return;
  encPanel.close();
  for (const run of encounterHooks) run(null);
  encViz.hide();
  for (const m of encModels) m.setKind(null);
  encFrame = null;
  replay = null;
  monitor.setActive(-1, -1);
  markers.setVisible(conjunctionOn);
  model.enabled = store.settings.model;
  $('range-tag').classList.add('is-hidden');
  clock.speed = 1;
  clock.paused = false;
  timeControls.sync();
  screenDirty = true;
  if (!keepCamera) {
    rig.follow = false;
    rig.release();
  }
}

function startReplay(fromMs: number, toMs: number, speed: number, holdMs: number): void {
  replay = { endMs: toMs, holdMs };
  clock.speed = speed;
  clock.paused = false;
  timeControls.sync();
  jumpTo(fromMs, true);
}

// ---- monitor + screening cells ------------------------------------------------------------

function setConjunction(on: boolean, showPanel = true): void {
  conjunctionOn = on;
  monitor.setEnabled(on);
  markers.setVisible(on && !encPanel.isOpen);
  $('sb-screen-wrap').classList.toggle('is-hidden', !on);
  if (on) {
    screenDirty = true;
    if (showPanel) openMonitor();
  } else {
    closeEncounter();
    markers.setPairs(new Uint32Array(0), new Uint32Array(0), screeningDistance);
  }
}

function setGrid(on: boolean): void {
  gridOn = on;
  $<HTMLInputElement>('layer-grid').checked = on;
  $<HTMLInputElement>('grid-toggle').checked = on;
  grid.setVisible(on);
  places.setGrid(on); // the same switch draws the grid of whatever world the visitor is at
  if (!on) $('grid-note').textContent = '';
  // A close approach is open: step back (or in again) so the two objects' cells fit the view.
  if (encPanel.isOpen) {
    encViewDistance = encounterViewDistance();
    if (encFocus === 'both') focusEncounter('both', 1.2);
    return;
  }
  // Cells are only d km wide — move in close enough to actually see them.
  if (on && selected && selScene) {
    const want = screeningDistance * KM * 14;
    if (kit.camera.position.distanceTo(selScene) > want * 2.5 || kit.camera.position.distanceTo(selScene) < want * 0.4) {
      rig.follow = true;
      inspector.setLock(true);
      rig.flyToFocus(() => selScene, want, 1.4);
    }
  }
}
$('layer-grid').addEventListener('change', () => setGrid($<HTMLInputElement>('layer-grid').checked));

// ---- time ---------------------------------------------------------------------------------

/** Move the clock. `keepReplay` is used by the replay itself; any other jump cancels it. */
function jumpTo(timeMs: number, keepReplay = false): void {
  if (!keepReplay) replay = null;
  clock.time = timeMs;
  sim.reset();
  screenDirty = true;
  lastTraceAt = -Infinity;
}

/**
 * Move simulated time on by one frame.
 *
 * At normal speed the clock follows the COMPUTER'S clock, not a sum of frame times. A browser
 * stops drawing a tab that is in the background, a phone stops everything when it is locked,
 * and a sum of frame times (capped, so that a hiccup cannot make things leap) then falls behind
 * by however long that lasted: come back after ten minutes and "now" was ten minutes ago. So:
 *   - showing the present (within a second and a half of it): the clock IS the present;
 *   - showing another moment at normal speed: it moves on by the real time that passed.
 * Either way a gap of more than a couple of seconds counts as a jump, so the simulation starts
 * from fresh positions instead of gliding everything across the gap.
 * At any other speed a long gap is not replayed (ten minutes asleep at 600× would be four days).
 */
let lastWallMs = Date.now();
function advanceClock(elapsedSeconds: number): void {
  const wallNow = Date.now();
  const wallElapsed = Math.max(0, wallNow - lastWallMs);
  lastWallMs = wallNow;
  if (clock.paused) return;
  if (clock.speed !== 1) {
    clock.time += Math.min(elapsedSeconds, 5) * 1000 * clock.speed;
    return;
  }
  const wasLive = Math.abs(clock.time + wallElapsed - wallNow) < 1500;
  const next = wasLive ? wallNow : clock.time + wallElapsed;
  if (wallElapsed > 2500) jumpTo(next, replay !== null);
  else clock.time = next;
}

function jumpToNow(): void {
  clock.speed = 1;
  clock.paused = false;
  timeControls.sync();
  jumpTo(Date.now());
}

// ---- view presets (keys 1 / 2 / 3), placed relative to the sun so the day side is in view

function sunFrame() {
  const sun = globe.sunDirection.clone();
  const side = new THREE.Vector3().crossVectors(UP, sun).normalize();
  return { sun, side, up: UP.clone() };
}

function homeView(): THREE.Vector3 {
  const { sun, side, up } = sunFrame();
  return sun.multiplyScalar(0.72).add(side.multiplyScalar(0.62)).add(up.multiplyScalar(0.3)).normalize().multiplyScalar(23);
}

function preset(which: number): void {
  if (fp.mode !== 'off') fp.exit();
  viewMenu.mark(`[data-view="${which}"]`);
  rig.follow = false;
  inspector.setLock(false);
  const { sun, side, up } = sunFrame();
  if (which === 1) {
    rig.flyToView(homeView(), ORIGIN.clone());
  } else if (which === 2) {
    // Skim low over the day side, looking south along the horizon through the LEO shell.
    const spot = sun.setY(0).normalize().multiplyScalar(0.75).add(side.multiplyScalar(0.35)).add(up.clone().multiplyScalar(0.62)).normalize();
    const south = up.clone().negate().addScaledVector(spot, spot.y).normalize(); // "down the map", tangent to the surface
    const target = spot.clone().multiplyScalar(7.05);
    rig.flyToView(target.clone().addScaledVector(south, -3.0).addScaledVector(spot, 0.35), target);
  } else if (which === 5) {
    // Earth in front, the Moon beyond it: stand on the far side of the Earth from the Moon,
    // stepped a little off the line so the Moon clears the Earth's edge. On a tall phone
    // screen the Moon is placed above the Earth; on a wide screen, beside it.
    const moon = sky.bodies[0].direction.clone();
    const tall = window.innerHeight > window.innerWidth;
    const axis = tall ? new THREE.Vector3().crossVectors(moon, up).normalize() : up;
    const from = moon.clone().negate().applyAxisAngle(axis, tall ? -0.3 : 0.36);
    rig.flyToView(from.multiplyScalar(30), ORIGIN.clone(), 2.4);
    toast('The Moon is drawn four times its real size so it is easy to find.', 4500);
  } else {
    // High above the north pole: the geostationary belt shows up as a clean ring.
    rig.flyToView(sun.setY(0).normalize().multiplyScalar(74).add(up.multiplyScalar(66)), ORIGIN.clone(), 2.2);
  }
}

// ---------------------------------------------------------------- catalogue loading

/** Shortcuts to well-known objects (Objects panel). Each entry: label + how to find it. */
const NOTABLE: [string, (c: Catalog) => Satellite | undefined][] = [
  ['Space Station', (c) => c.byName.get('ISS (ZARYA)')?.[0]],
  ['Tiangong', (c) => c.byName.get('CSS (TIANHE)')?.[0]],
  ['Hubble', (c) => c.byName.get('HST')?.[0]],
  ['Landsat 9', (c) => c.byName.get('LANDSAT 9')?.[0]],
  ['GOES 19', (c) => c.byName.get('GOES 19')?.[0]],
  ['TerraSAR-X', (c) => c.byName.get('TERRASAR-X')?.[0]],
  ['A Starlink', (c) => c.sats[[...(c.byCategory.get('Starlink') ?? [])][0]]],
  ['A GPS satellite', (c) => c.sats.find((s) => s.name.startsWith('GPS '))],
  ['A debris fragment', (c) => c.sats[[...(c.byCategory.get('Debris') ?? [])][0]]],
];

function applyCatalog(next: Catalog): void {
  closeEncounter(true);
  if (selected) select(null);
  const previous = catalog;
  catalog = next;
  screenSeq++; // ignore screening results that belong to the previous catalogue
  screenPending = false;
  markers.setPairs(new Uint32Array(0), new Uint32Array(0), screeningDistance);
  sim.init(next.sats.map((sat) => sat.omm));
  cloud.setCatalog(next);
  filters.setCatalog(next, cloud.visible);
  labels.setCatalog(next);
  watch.setCatalog(next);
  constMembers = [];
  constPanel.catalogChanged();
  labels.setPinned(watch.indices());
  ahead.reset();
  $('stat-tracked').textContent = fmtInt(next.sats.length);
  updateDataNote();

  $('quick-list').replaceChildren(...NOTABLE.flatMap(([label, find]) => {
    const sat = find(next);
    if (!sat) return [];
    const button = document.createElement('button');
    button.textContent = label;
    button.title = sat.name;
    button.addEventListener('click', () => select(sat));
    return [button];
  }));
  for (const run of catalogHooks) run(next, previous);
}

/** Rebuild the catalogue from the downloaded data plus the user's own satellite, if there is one. */
function rebuildCatalog(): void {
  if (!baseSnapshot) return;
  const extra = [...(customRecord ? [customRecord] : []), ...simRecords];
  const snapshot = extra.length > 0 ? { ...baseSnapshot, objects: [...baseSnapshot.objects, ...extra] } : baseSnapshot;
  applyCatalog(buildCatalog(snapshot, baseLive));
  designer.catalogChanged(customRecord !== null);
  updateYoursChip();
}

/**
 * The top bar's chip for your own objects: shown only while the designer's spacecraft (or a
 * simulated collision's fragments) are in the catalogue — what and how many, a click to go to
 * it, and × to remove the lot (the same as the designer's Remove / Clear simulation).
 */
function updateYoursChip(): void {
  updateAim();
  const chip = $('yours');
  if (!customRecord) return void chip.classList.add('is-hidden');
  chip.classList.remove('is-hidden');
  const debris = !!simPlan && simAfter;
  $('yours-name').textContent = debris ? 'Impact debris' : customRecord.OBJECT_NAME;
  $('yours-state').textContent = debris ? `${fmtInt(simRecords.length)} fragments`
    : simPlan ? 'collision course' : 'in orbit';
  chip.classList.toggle('is-course', !!simPlan && !debris);
  chip.classList.toggle('is-debris', debris);
  $('yours-go').title = debris ? 'Go to the debris cloud' : `Go to ${customRecord.OBJECT_NAME}`;
}
$('yours-go').addEventListener('click', () => {
  if (!catalog) return;
  if (places.elsewhere) void places.visit('earth');
  const sat = simPlan && simAfter ? catalog.sats.find((s) => isSimFragment(s.noradId)) : catalog.byNorad.get(CUSTOM_NORAD_ID);
  if (sat) select(sat);
});
$('yours-clear').addEventListener('click', () => {
  const what = simPlan && simAfter ? 'the debris cloud' : customRecord?.OBJECT_NAME ?? 'your spacecraft';
  endSimulation();
  customRecord = null;
  cloud.setHighlight(null);
  if (selected && (selected.noradId === CUSTOM_NORAD_ID || isSimFragment(selected.noradId))) select(null);
  rebuildCatalog();
  toast(`Removed ${what}`);
});

/**
 * "Aim <your spacecraft> at this" on another object's card: only while the designer's spacecraft
 * is in orbit and not already on a course, and only for real catalogue objects. One quiet line
 * under the switches (the owner: easy to come across, never in the way of someone who just wants
 * their spacecraft to fly).
 */
function updateAim(): void {
  const sat = selected;
  const show = !!sat && !!customRecord && designer.free && sat.noradId !== CUSTOM_NORAD_ID && !isSimFragment(sat.noradId);
  $('insp-aim').classList.toggle('is-hidden', !show);
  if (show) $('insp-aim-name').textContent = customRecord!.OBJECT_NAME;
}
$('insp-aim').addEventListener('click', () => {
  if (!selected) return;
  const target = selected;
  app.openSection('designer');
  designer.aimAt(target);
});

// The designer's live orbit preview: a dashed line in the inertial frame (km).
const designPreview = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: 0x7fe3ff, dashSize: 220, gapSize: 140, transparent: true, opacity: 0.8, depthWrite: false }));
designPreview.visible = false;
designPreview.frustumCulled = false;
kit.eciGroup.add(designPreview);
const impactFlash = new ImpactFlash(kit.eciGroup);
/** A simulated collision: who exists when (the quiet filter: no banner, not counted). */
function simulationTest(sat: Satellite): boolean {
  if (!simPlan) return true;
  const fragment = isSimFragment(sat.noradId);
  if (fragment) return simAfter;
  if (sat.noradId === CUSTOM_NORAD_ID || sat.noradId === simPlan.targetNorad) return !simAfter;
  return true;
}
/**
 * Each frame, with the clock before this frame's step: the moment of a simulated impact. Going
 * forward across it the two objects give way to the fragments with a flash (any jump across it
 * changes who exists, without the flash). The fragments are lit and the screening switched on,
 * so the monitor, the cells (G) and the designer's count show what the new cloud does.
 */
function updateSimulation(beforeMs: number): void {
  if (!simPlan) return;
  designer.tick(clock.time);
  const after = clock.time >= simPlan.impactMs;
  if (after !== simAfter) {
    simAfter = after;
    filters.refreshQuiet();
    if (after && catalog) {
      const crossed = beforeMs < simPlan.impactMs && clock.time - simPlan.impactMs < 10 * 60000;
      if (crossed) impactFlash.start(simPlan.at);
      if (encPanel.isOpen) {
        // The pair it was showing no longer exists. (Closing the view puts the clock back to 1×;
        // in the slow-motion finish it must stay slow through the break-up.)
        const speed = clock.speed;
        closeEncounter(true);
        if (finale) {
          clock.speed = speed;
          timeControls.sync();
        }
      }
      if (selected && (selected.noradId === CUSTOM_NORAD_ID || selected.noradId === simPlan.targetNorad)) select(null);
      const fragments: number[] = [];
      for (const sat of catalog.sats) if (isSimFragment(sat.noradId)) fragments.push(sat.index);
      cloud.setHighlight(fragments);
      if (!conjunctionOn) setConjunction(true, false); // screening on, the designer's panel left where it is
      screenDirty = true;
      // Follow the middle of the cloud from close by, so it is seen spreading along the orbit.
      // Looked up by catalogue NUMBER each time, never by index: a rebuilt catalogue (Remove, a
      // newer download) moves the indices, and the "middle" of 250 unrelated satellites round the
      // world is near the Earth's centre, where the camera then stuck (the owner had to reload).
      const p = { x: 0, y: 0, z: 0 };
      const numbers = fragments.map((i) => catalog!.sats[i].noradId);
      const middle = (): THREE.Vector3 | null => {
        let n = 0, x = 0, y = 0, z = 0;
        for (const number of numbers) {
          const sat = catalog?.byNorad.get(number);
          if (!sat || !sim.getPosition(sat.index, p)) continue;
          x += p.x;
          y += p.y;
          z += p.z;
          n++;
        }
        return n > 0 ? toScene({ x: x / n, y: y / n, z: z / n }) : null;
      };
      fragmentMiddle = middle;
      if (crossed) {
        followingCloud = true;
        rig.follow = true;
        // In the slow-motion finish: stay close, where the models met (updateFinale moves out
        // once the clock is back to normal speed).
        rig.flyToFocus(middle, finale ? 0.004 : 0.12, finale ? 0.3 : 0.6);
      }
      designer.impact();
    } else {
      // Back before the moment (the time bar's rewind, a step back, a jump): the two are there
      // again, and the view goes back to them closing in, so the impact can be watched again.
      cloud.setHighlight(null);
      designer.rewound();
      const a = catalog?.byNorad.get(CUSTOM_NORAD_ID), b = catalog?.byNorad.get(simPlan.targetNorad);
      if (a && b && !encPanel.isOpen && !places.elsewhere) {
        rig.release();
        openEncounter(a.index, b.index);
        watchCollisionClose();
      }
    }
    updateYoursChip();
  }
  if (impactFlash.active) {
    const at = kit.eciGroup.localToWorld(new THREE.Vector3(simPlan.at.x, simPlan.at.y, simPlan.at.z));
    impactFlash.update(kit.camera.position.distanceTo(at) * 1000);
  }
}
/**
 * The last moments of a collision being watched, in slow motion. At 10 km/s the last kilometre
 * takes a tenth of a second, and the view framed both objects from tens of km: the owner saw two
 * dots and a flash. So within FINALE_S of the moment the clock slows smoothly (speed = time
 * left / FINALE_S, never below FINALE_SLOWEST) while the camera closes in on the pair
 * (updateEncounter), the two models meet, and the clock speeds up again the same way through
 * the break-up. Only while the close-approach view shows the designer's pair and the clock runs
 * at 1×; any change of speed by the visitor, a pause or a jump ends it.
 */
const FINALE_S = 1.2;
const FINALE_SLOWEST = 0.012;
let finale: { speed: number } | null = null; // the speed the finale set last
function updateFinale(): void {
  if (!simPlan) {
    // Removed in the middle of the slow-motion finish: the clock must not stay slowed (it looked
    // as if everything had frozen).
    if (finale) {
      clock.speed = 1;
      timeControls.sync();
    }
    finale = null;
    return;
  }
  const t = (clock.time - simPlan.impactMs) / 1000; // seconds from the moment, negative before
  if (finale && (clock.paused || clock.speed !== finale.speed || replay)) {
    finale = null; // the visitor took the clock
    return;
  }
  if (!finale) {
    const watching = encPanel.isOpen && encPairNorads.includes(CUSTOM_NORAD_ID) && encPairNorads.includes(simPlan.targetNorad);
    if (!watching || clock.paused || clock.speed !== 1 || replay || t >= 0 || t < -FINALE_S) return;
    finale = { speed: 1 };
  }
  if (Math.abs(t) > FINALE_S + 0.5) { // jumped away from it
    clock.speed = 1;
    finale = null;
    timeControls.sync();
    return;
  }
  const speed = t > 0 && t >= FINALE_S ? 1 : THREE.MathUtils.clamp(Math.abs(t) / FINALE_S, FINALE_SLOWEST, 1);
  clock.speed = finale.speed = speed;
  timeControls.sync();
  if (speed === 1 && t > 0) {
    finale = null;
    // Out to where the whole cloud is seen spreading along the orbit.
    if (rig.follow && fragmentMiddle) rig.flyToFocus(fragmentMiddle, 0.12, 2.5);
  }
}
let fragmentMiddle: (() => THREE.Vector3 | null) | null = null;
let followingCloud = false; // the camera is on the debris cloud (released when the simulation ends)

/**
 * The collision readout over the picture (ui/impactHud.ts): while the close-approach view shows the
 * designer's pair, and for ten seconds after an impact that was being watched.
 */
const impactHud = new ImpactHud();
let hudWatching = false;
let hudAfterUntil = 0; // performance.now() ms
function updateImpactHud(): void {
  const plan = simPlan;
  const watching = !!plan && !places.elsewhere && encPanel.isOpen && encPairNorads.includes(CUSTOM_NORAD_ID) && encPairNorads.includes(plan.targetNorad);
  const now = performance.now();
  const toImpactS = plan ? (plan.impactMs - clock.time) / 1000 : 0;
  if (plan && hudWatching && !watching && toImpactS <= 0 && toImpactS > -5) hudAfterUntil = now + 10000; // it was watched through the moment
  hudWatching = watching;
  const after = !!plan && !watching && now < hudAfterUntil && toImpactS <= 0 && !places.elsewhere;
  if (!plan || (!watching && !after)) return impactHud.hide();
  const target = catalog?.byNorad.get(plan.targetNorad);
  impactHud.show({
    names: [customRecord?.OBJECT_NAME ?? 'Your spacecraft', target ? displayName(target) : `#${plan.targetNorad}`],
    toImpactS,
    rangeKm: encFrame?.rangeKm ?? 0,
    figures: plan.figures,
    speed: clock.paused ? 0 : clock.speed,
    drawn: plan.fragments.length,
  });
}

/**
 * A collision being watched is seen from close by the TARGET, its 3D model large, from the side of
 * the approach, so the impactor's model crosses the picture into it. Framing both objects (the
 * close-approach view's usual way) kept the camera tens of km out: two dots for the whole minute,
 * and the owner asked twice for the models. (The slow-motion finish, updateFinale, then has
 * time to show them meeting.) Waits a frame or two for the view's first positions.
 */
function watchCollisionClose(tries = 0): void {
  if (!encPanel.isOpen) return;
  if (!encFrame) {
    if (tries < 30) requestAnimationFrame(() => watchCollisionClose(tries + 1));
    return;
  }
  const approach = encFrame.va.clone().sub(encFrame.vb); // the impactor's motion relative to the target
  const outward = encFrame.b.clone().normalize();
  const side = new THREE.Vector3().crossVectors(outward, approach).normalize(); // square to the approach, level
  encFocus = 'b';
  encAutoFrame = false;
  encPanel.setFocus('b');
  rig.follow = true;
  rig.flyToFocus(() => (encFrame ? encFrame.b : null), encModelSize * 5, 1.6, encModelSize * 1.1, side);
}

function endSimulation(): void {
  simPlan = null;
  simRecords = [];
  simAfter = false;
  filters.setQuiet('simulation', null);
  // The camera was following the debris cloud: let it go (the cloud is about to disappear).
  if (followingCloud) {
    rig.follow = false;
    rig.release();
  }
  followingCloud = false;
  fragmentMiddle = null;
}
const designer = new Designer($('designer-body'), {
  launch: (record) => {
    endSimulation();
    customRecord = record;
    rebuildCatalog();
    const sat = catalog?.byNorad.get(CUSTOM_NORAD_ID) ?? null;
    if (sat) select(sat);
    return sat;
  },
  remove: () => {
    endSimulation();
    customRecord = null;
    cloud.setHighlight(null);
    rebuildCatalog();
  },
  preview: (points) => {
    designPreview.visible = !!points;
    if (!points) return;
    designPreview.geometry.dispose();
    const closed = new Float32Array(points.length + 3);
    closed.set(points);
    closed.set(points.subarray(0, 3), points.length); // back to the start
    designPreview.geometry = new THREE.BufferGeometry();
    designPreview.geometry.setAttribute('position', new THREE.BufferAttribute(closed, 3));
    designPreview.computeLineDistances();
  },
  selected: () => selected,
  kindOf: (sat) => describe(sat).kind,
  stateOf: (noradId, tMs) => {
    const sat = catalog?.byNorad.get(noradId);
    const state = sat ? stateAt(makeSatrec(sat), tMs) : null;
    return state ? { r: state.position, v: state.velocity } : null;
  },
  propagate: (record, tMs) => {
    const state = stateAt(makeSatrec({ omm: record } as Satellite), tMs);
    return state ? { r: state.position, v: state.velocity } : null;
  },
  sun: (tMs) => sunDirection(tMs),
  arm: (plan) => {
    simPlan = plan;
    simRecords = plan.fragments;
    customRecord = plan.impactor;
    simAfter = clock.time >= plan.impactMs;
    filters.setQuiet('simulation', simulationTest);
    rebuildCatalog();
    const sat = catalog?.byNorad.get(CUSTOM_NORAD_ID) ?? null;
    if (sat) select(sat);
    return sat;
  },
  watch: (plan) => {
    const a = catalog?.byNorad.get(CUSTOM_NORAD_ID), b = catalog?.byNorad.get(plan.targetNorad);
    if (!a || !b) return;
    clock.speed = 1;
    clock.paused = false;
    jumpTo(plan.impactMs - 60000); // a minute before: the two closing in on each other
    openEncounter(a.index, b.index);
    timeControls.sync();
    watchCollisionClose();
  },
  setGrid: (on) => setGrid(on),
  context: () => (catalog ? { records: catalog.sats.map((sat) => sat.omm), sats: catalog.sats, mask: cloud.visible.slice(), startMs: clock.time } : null),
  openApproach: (a, b, tcaMs) => {
    jumpTo(tcaMs - 6000);
    openEncounter(a, b);
  },
  now: () => clock.time,
});

const constPanel = new ConstellationsPanel($('constellation-body'), {
  catalog: () => catalog,
  highlight: (indices) => cloud.setHighlight(indices),
  show: (members, options) => {
    constMembers = members ?? [];
    // Drawing 11,000 Starlink orbits would be a solid ball: sample at most 300 evenly.
    const stride = Math.max(1, Math.ceil(constMembers.length / 300));
    const drawn = options.orbits && catalog ? constMembers.filter((_, k) => k % stride === 0).map((i) => catalog!.sats[i]) : [];
    constView.setOrbits(drawn.map(makeSatrec), drawn.map((sat) => sat.periodMin), new THREE.Color(options.color));
    constView.setCoverage(constMembers.length > 0 && options.coverage, options.minElevationDeg);
  },
  stats: () => ({ coveredFraction: constView.coveredFraction, maxInView: constView.maxInView }),
});

/**
 * Fetch, in idle moments once everything needed to start is in, the few pieces that are only
 * used on a click (the share window's QR code, the contact timeline), so a click never waits
 * on a download. One at a time; each is a small file the browser then keeps.
 */
function warmLater(): void {
  const idle = (run: () => void): void => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 4000 });
    else setTimeout(run, 1500);
  };
  idle(() => void warmShare().then(() => idle(() => void loadContacts())));
}

// The contact timeline is opened by a click and is not needed to start: it is loaded then (or
// earlier, in an idle moment after start-up: `warmLater`), and made the first time it opens.
let contacts: Promise<Contacts> | null = null;
const loadContacts = (): Promise<typeof import('./ui/contacts.ts')> => import('./ui/contacts.ts');
$('contacts-open').addEventListener('click', () => {
  contacts ??= loadContacts().then(({ Contacts: Timeline }) => new Timeline({
    watchlist: () => (catalog ? watch.indices().map((i) => catalog!.sats[i]) : []),
    home: () => observer,
    now: () => clock.time,
    select: (sat) => select(sat),
    jumpTo: (timeMs) => jumpTo(timeMs),
  }));
  void contacts.then((timeline) => timeline.open());
});

// What was launched in the last three days (data/fresh.ts): marked on the globe and named "New".
let fresh: FreshLaunch[] = [];
function markFresh(): void {
  fresh = catalog ? freshLaunches(catalog, facts, Date.now()) : [];
  const on = store.settings.newLaunches;
  cloud.setFresh(on ? fresh.flatMap((launch) => launch.members) : null);
  labels.setFresh(new Map(on ? fresh.map((launch) => [launch.lead, freshAge(launchDay(launch).date)] as [number, string]) : []));
  updateNewLine();
}

/**
 * A new launch's day (UTC, YYYY-MM-DD): the catalogue facts' date, or, when the facts have not
 * caught up yet (they lag the elements by up to a day), the day its objects were first measured
 * (the earliest element epoch among them): `estimated`.
 */
function launchDay(launch: FreshLaunch): { date: string; estimated: boolean } {
  if (launch.date) return { date: launch.date, estimated: false };
  let first = Infinity;
  for (const index of launch.members) {
    const epoch = catalog?.sats[index]?.omm.EPOCH;
    const ms = epoch ? Date.parse(epoch.endsWith('Z') ? epoch : `${epoch}Z`) : NaN; // CelesTrak omits the Z; it is UTC
    if (ms < first) first = ms;
  }
  return Number.isFinite(first) ? { date: new Date(first).toISOString().slice(0, 10), estimated: true } : { date: '', estimated: true };
}

/** How new a launch is, from its UTC date: "today", "1 day", "3 days"; '' when there is no date. */
function freshAge(date: string): string {
  const day = Date.parse(`${date}T00:00:00Z`);
  if (!date || !Number.isFinite(day)) return '';
  const days = Math.max(0, Math.floor((Date.now() - day) / 86400000));
  return days === 0 ? 'today' : days === 1 ? '1 day' : `${days} days`;
}

/**
 * On a new object's card: when it was launched and what came up with it. The owner saw "New ·" on
 * the globe and asked what it meant and how new: the label now says the age, the card the rest.
 */
function updateNewLine(): void {
  const line = $('insp-new');
  const sat = selected;
  const launch = sat && store.settings.newLaunches ? fresh.find((candidate) => candidate.members.includes(sat.index)) : undefined;
  line.classList.toggle('is-hidden', !launch);
  if (!launch) return;
  const { date, estimated } = launchDay(launch);
  const day = date ? new Date(`${date}T12:00:00Z`) : null;
  const age = freshAge(date);
  const when = day
    ? `launched ${estimated ? 'about ' : ''}${day.getUTCDate()} ${day.toLocaleString('en', { month: 'short', timeZone: 'UTC' })} (${age === 'today' ? 'today' : `${age} ago`})`
    : 'launched in the last day or so';
  const others = launch.members.length - 1;
  line.textContent = `New · ${when}${others > 0 ? ` · 1 of ${launch.members.length} objects from this launch` : ''}`;
  line.title = `Launch ${launch.id}: the objects CelesTrak tracks from it so far. "New" marks launches of the last three days (Layers → New launches).`;
}

function updateDataNote(): void {
  if (!catalog) return;
  const ageH = (Date.now() - Date.parse(catalog.fetchedAt)) / 3.6e6;
  // One line: when the elements are from. (The owner, launch and size table is only mentioned when it is missing.)
  $('data-note').textContent =
    `Elements ${catalog.live ? 'downloaded' : 'from'} ${clockStamp(Date.parse(catalog.fetchedAt))}, ${ageH < 48 ? `${fmt(ageH, 0)} hours` : `${fmt(ageH / 24, 0)} days`} ago.`
    + (facts.size > 0 ? '' : ' Owner, launch and size details are not loaded.');
  const all = catalog;
  cloud.setOwners((index) => facts.get(all.sats[index].noradId)?.owner);
  markFresh();
  renderFeed(catalog, facts, (sat) => select(sat), showTrain);
  $('about-data').textContent = `${fmtInt(catalog.sats.length)} objects, elements from ${clockStamp(Date.parse(catalog.fetchedAt))}`;
  showDataAge();
}

/**
 * A satellite train (Objects → Activity → Trains): the whole batch lit up, the camera drawn
 * back to take in all of it and following its middle as it flies. (It used to select the
 * first object and fly in close to it, so the visitor saw one satellite, not the train.)
 */
function showTrain(members: number[] | null, lead: Satellite | null): void {
  if (!members || !lead || !catalog) return endTrain();
  cloud.setHighlight(members);
  closeEncounter(true);
  if (selected) select(null);
  const p = { x: 0, y: 0, z: 0 };
  const middle = (): THREE.Vector3 | null => {
    let n = 0, x = 0, y = 0, z = 0;
    for (const i of members) {
      if (!sim.getPosition(i, p)) continue;
      x += p.x;
      y += p.y;
      z += p.z;
      n++;
    }
    return n > 0 ? toScene({ x: x / n, y: y / n, z: z / n }) : null;
  };
  const centre = middle();
  if (!centre) return;
  let spread = 0; // the furthest member from the middle, scene units
  for (const i of members) if (sim.getPosition(i, p)) spread = Math.max(spread, toScene(p).distanceTo(centre));
  rig.follow = true;
  rig.flyToFocus(middle, THREE.MathUtils.clamp(spread * 2.6, 0.25, 9), 2);
  const family = lead.name.replace(/[-\s]?\d+.*$/, '') || lead.name;
  // A banner says what is on show and is the way out (Done; also Escape, Home, or choosing any object).
  // (A launch too new to have names is still called by its designator, "2026-257A": say "launch 2026-257".)
  $('tb-what').textContent = /^\d{4}-\d{3}/.test(family)
    ? `${fmtInt(members.length)} satellites from launch ${lead.intlDes.slice(0, 8)}`
    : `${fmtInt(members.length)} ${family} satellites from one launch`;
  $('train-banner').classList.remove('is-hidden');
  trainOn = true;
}

/** Put a shown train away: the highlight off, the camera back to the whole Earth, the banner gone. */
function endTrain(release = true): void {
  if (!trainOn) {
    cloud.setHighlight(null);
    return;
  }
  trainOn = false;
  cloud.setHighlight(null);
  $('train-banner').classList.add('is-hidden');
  clearTrainChoice();
  if (release) rig.release();
}
$('tb-done').addEventListener('click', () => endTrain());
escapeHooks.push(() => {
  if (!trainOn) return false;
  endTrain();
  return true;
});
homeHooks.push(() => endTrain(false));

/**
 * The top bar's "Tracking data": how OLD the orbital data is ("2 h 57 min old"), not the time
 * it was downloaded. Shown as a bare time ("12:11 EST") beside the other readouts it was read
 * as a clock running hours slow (the owner, at 3 pm). The exact time is in the tooltip.
 */
function showDataAge(): void {
  if (!catalog) return;
  const at = Date.parse(catalog.fetchedAt);
  const age = Math.max(0, Date.now() - at);
  const minutes = Math.floor(age / 60000), hours = Math.floor(minutes / 60), days = Math.floor(hours / 24);
  const old = minutes < 2 ? 'new' : minutes < 60 ? `${minutes} min old` : hours < 48 ? `${hours} h${minutes % 60 ? ` ${minutes % 60} min` : ''} old` : `${days} days old`;
  $('data-age').textContent = catalog.live ? 'just downloaded' : old;
  $('data-age-set').textContent = $('data-age').textContent;
  $('readout-data-set').title = $('readout-data').title = `Orbital elements downloaded from CelesTrak at ${clockStamp(at)}${catalog.live ? ' (by you)' : '; the site refreshes them about every 2 hours'}`;
}
window.setInterval(() => {
  if (!document.hidden) showDataAge();
}, 30000);

$('refresh').addEventListener('click', async () => {
  const button = $<HTMLButtonElement>('refresh');
  button.disabled = true;
  button.textContent = 'Contacting CelesTrak…';
  try {
    baseSnapshot = await loadLive();
    baseLive = true;
    rebuildCatalog();
    button.textContent = 'Current elements loaded';
  } catch {
    // CORS, offline, or rate-limited: quietly keep the saved data.
    button.textContent = 'Unavailable — keeping saved data';
  }
  setTimeout(() => {
    button.disabled = false;
    button.textContent = 'Download current elements';
  }, 4000);
});

// ---------------------------------------------------------------- worker messages

let firstSnapshot: (() => void) | null = null;
sim.onSnapshot = () => {
  cloud.onSnapshot();
  firstSnapshot?.();
};

sim.onMessage = (msg) => {
  if (msg.type === 'screen') {
    screenPending = false;
    if (msg.seq !== screenSeq || !catalog) return;
    lastStats = msg.stats;
    howto.setStats(msg.stats, msg.d);
    if (!conjunctionOn) return;
    // Markers on the globe, and the autopilot's pick, are for genuine approaches only: pairs
    // that merely fly together (docked, in formation) would otherwise be flagged all day.
    const crossing: number[] = [];
    for (let k = 0; k < msg.pairA.length; k++) if (msg.pairSpeed[k] >= TOGETHER_KM_S) crossing.push(k);
    const passA = Uint32Array.from(crossing, (k) => msg.pairA[k]);
    const passB = Uint32Array.from(crossing, (k) => msg.pairB[k]);
    markers.setPairs(passA, passB, msg.d);
    lastPairs = { a: passA, b: passB };
    monitor.setResult(msg, catalog);
    if (simPlan && catalog) designer.noteScreening(Array.from(msg.pairA, (a, k) => [a, msg.pairB[k]] as [number, number]), catalog.sats, msg.d);
    $('sb-screen').textContent = `${fmt(msg.stats.hashMs, 1)} ms`;
  }
};

/** Ask the worker for a screening pass: about once a second, or right away after a change. */
function requestScreening(realSeconds: number): void {
  const wanted = conjunctionOn || (howto.isOpen && (!lastStats || screenDirty));
  if (!wanted || screenPending || !sim.hasData) return;
  if (clock.paused && !screenDirty && lastStats) return; // nothing moves while paused
  if (realSeconds - lastScreenAt < (screenDirty ? 0.12 : 1)) return;
  screenPending = true;
  screenDirty = false;
  lastScreenAt = realSeconds;
  sim.send({ type: 'screen', t: clock.time, d: screeningDistance, mask: cloud.visible, seq: ++screenSeq });
}

// ---------------------------------------------------------------- mouse: hover + click

const tooltip = $('tooltip');
const pointer = { x: 0, y: 0, dirty: false, downX: 0, downY: 0 };

canvas.addEventListener('pointermove', (event) => {
  if (places.elsewhere) return; // another scene is on screen: there is nothing of the tracker's under the pointer
  pointer.x = event.clientX;
  pointer.y = event.clientY;
  pointer.dirty = event.buttons === 0; // no hover test while dragging
  if (event.buttons !== 0) tooltip.classList.add('is-hidden');
});
canvas.addEventListener('pointerleave', () => tooltip.classList.add('is-hidden'));
canvas.addEventListener('pointerdown', (event) => {
  pointer.downX = event.clientX;
  pointer.downY = event.clientY;
});
const canvasTapHooks: ((x: number, y: number) => boolean)[] = []; // App.onCanvasTap
canvas.addEventListener('pointerup', (event) => {
  const immersive = document.body.classList.contains('sky-immersive');
  // A drag, not a tap (a fingertip wanders more than a mouse: more room in the phone's sky view).
  if (!catalog || places.elsewhere || Math.hypot(event.clientX - pointer.downX, event.clientY - pointer.downY) > (immersive ? 12 : 4)) return;
  if (immersive) return skyTap(event.clientX, event.clientY); // full-screen sky: a small card, never a panel
  for (const take of canvasTapHooks) if (take(event.clientX, event.clientY)) return; // a feature's own thing was tapped (a rocket)
  const index = cloud.pick(event.clientX, event.clientY, 12);
  if (index >= 0 && index !== selected?.index) select(catalog.sats[index]);
});

// ---- the phone's full-screen sky view: tap something to see what it is ------------------------
//
// A small card beside what was tapped (a satellite, the Sun, the Moon, a planet, or failing those
// the constellation there), closed by the next tap or after 8 seconds. No panel opens: the sky
// keeps the whole screen (the owner asked for exactly this).

const skyCard = document.createElement('div');
skyCard.className = 'sky-card is-hidden';
skyCard.setAttribute('role', 'status');
document.body.append(skyCard);
let skyCardTimer = 0;
const SKY_CARD_MS = 8000;

function hideSkyCard(): void {
  window.clearTimeout(skyCardTimer);
  skyCard.classList.add('is-hidden');
}

function skyTap(x: number, y: number): void {
  const found = skyThingAt(x, y);
  hideSkyCard();
  if (!found) return;
  const line = (className: string, text: string) => Object.assign(document.createElement('span'), { className, textContent: text });
  skyCard.replaceChildren(line('sc-name', found.name), line('sc-what', found.what), ...(found.more ? [line('sc-more', found.more)] : []));
  skyCard.classList.remove('is-hidden');
  // Beside the thing, on whichever side has room; never off the screen.
  const width = skyCard.offsetWidth, height = skyCard.offsetHeight;
  const left = x + 18 + width < window.innerWidth - 8 ? x + 18 : Math.max(8, x - 18 - width);
  const top = Math.min(Math.max(8, y - height / 2), window.innerHeight - height - 8);
  skyCard.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  skyCardTimer = window.setTimeout(hideSkyCard, SKY_CARD_MS);
}

/** What is at a point of the screen in the sky view: the nearest within a fingertip, by kind. */
function skyThingAt(x: number, y: number): { name: string; what: string; more?: string } | null {
  if (!catalog) return null;
  const reach = 26; // pixels: a fingertip
  // A satellite first: they are what this view is for.
  const index = cloud.pick(x, y, reach);
  if (index >= 0) {
    const sat = catalog.sats[index];
    const here = { x: 0, y: 0, z: 0 };
    const cameraEci = kit.eciGroup.worldToLocal(kit.camera.position.clone());
    let more = '';
    if (sim.getPosition(index, here)) {
      const up = Math.hypot(here.x, here.y, here.z) - EARTH_RADIUS_KM;
      const away = Math.hypot(here.x - cameraEci.x, here.y - cameraEci.y, here.z - cameraEci.z);
      more = `${fmtKm(up)} up · ${fmtKm(away)} from you`;
    }
    return { name: displayName(sat), what: describe(sat).purpose, more };
  }
  // The Sun, the Moon, the planets.
  const cam = kit.camera.position;
  const onScreen = (direction: THREE.Vector3, distance: number) => toScreen(distance > 0 ? direction.clone().multiplyScalar(distance) : cam.clone().addScaledVector(direction, 2000));
  const bodies: { name: string; what: string; direction: THREE.Vector3; distance: number }[] = [
    { name: 'The Sun', what: 'Our star · never look at it directly', direction: globe.sunDirection, distance: 0 },
    ...sky.bodies.map((body) => ({ name: body.name === 'Moon' ? 'The Moon' : body.name, what: body.name === 'Moon' ? 'About 384,000 km away' : 'Planet', direction: body.direction, distance: body.name === 'Moon' ? MOON_DISTANCE : 0 })),
  ];
  let best: { name: string; what: string } | null = null, bestD = reach * 1.6;
  for (const body of bodies) {
    const p = onScreen(body.direction, body.distance);
    const d = p ? Math.hypot(p.x - x, p.y - y) : Infinity;
    if (d < bestD) {
      bestD = d;
      best = { name: body.name, what: body.what };
    }
  }
  if (best) return best;
  // A star with a name of its own, if the tap is on one (the brighter of two that are close).
  if (store.settings.stars) {
    let star: { name: string; what: string } | null = null, starD = reach;
    for (const s of sky.namedStars(4.5)) {
      const p = onScreen(s.direction, 0);
      const d = p ? Math.hypot(p.x - x, p.y - y) : Infinity;
      if (d < starD) {
        starD = d;
        star = { name: s.name, what: s.what };
      }
    }
    if (star) return star;
  }
  // Otherwise the constellation whose middle is nearest, if the tap is anywhere near one.
  let figure: string | null = null, figureD = 140;
  for (const f of sky.constellations) {
    const p = onScreen(f.direction, 0);
    const d = p ? Math.hypot(p.x - x, p.y - y) : Infinity;
    if (d < figureD) {
      figureD = d;
      figure = f.name;
    }
  }
  return figure ? { name: figure, what: 'Constellation' } : null;
}

let hoverIndex = -1; // object the hover card is currently showing

/** Hover card: a picture, the name, what it is, who runs it, and where it is right now. */
function updateHover(): void {
  if (!pointer.dirty || !catalog) return;
  pointer.dirty = false;
  const index = cloud.pick(pointer.x, pointer.y);
  canvas.style.cursor = index >= 0 ? 'pointer' : '';
  tooltip.classList.toggle('is-hidden', index < 0 || !store.settings.hoverCard);
  if (index < 0 || !store.settings.hoverCard) {
    hoverIndex = -1;
    return;
  }
  const sat = catalog.sats[index];
  if (index !== hoverIndex) {
    // a different object: rebuild the card (the picture loads itself: photo if there is one, else the 3D model)
    hoverIndex = index;
    const profile = describe(sat);
    const line = (className: string, text: string) => Object.assign(document.createElement('span'), { className, textContent: text });
    const text = document.createElement('div');
    text.className = 'tip-text';
    text.append(line('tip-name', displayName(sat)), line('tip-what', profile.purpose), line('tip-live', ''));
    if (profile.operator) text.append(line('tip-op', profile.operator));
    tooltip.replaceChildren(thumbnail(sat), text);
  }
  // live line: height and speed now (speed from the vis-viva equation for its orbit)
  const here = { x: 0, y: 0, z: 0 };
  if (sim.getPosition(index, here)) {
    const r = Math.hypot(here.x, here.y, here.z);
    const speed = Math.sqrt(Math.max(0, 398600.4418 * (2 / r - 1 / (EARTH_RADIUS_KM + sat.meanAltKm))));
    tooltip.querySelector('.tip-live')!.textContent = `${fmtKm(r - EARTH_RADIUS_KM)} up, ${fmtKmS(speed)}`;
  }
  // beside the pointer, flipped to the left near the right edge so it never leaves the screen
  tooltip.classList.toggle('is-left', pointer.x > window.innerWidth - 340);
  tooltip.style.left = `${pointer.x}px`;
  tooltip.style.top = `${Math.min(Math.max(pointer.y, 70), window.innerHeight - 70)}px`;
}

// ---------------------------------------------------------------- top-bar tools + keyboard

let wantShot = false;
$('shot').addEventListener('click', () => (wantShot = true));

// (Picture and video are rows of the Tools menu, and pins in the time bar for whoever wants them
// one click away: they used to sit in a small menu of the top bar.)
function saveShot(): void {
  // Called right after a frame was drawn, while the picture is still in the canvas.
  canvas.toBlob((blob) => {
    if (!blob) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `apsis-${new Date(clock.time).toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    toast('Picture saved to your downloads');
  }, 'image/png');
}

/**
 * Full screen keeps Escape for the app (the owner asked: Escape steps out of a world, and must
 * not also throw the page out of full screen). Browsers always let Escape leave full screen,
 * except through the Keyboard Lock API (Chrome and Edge): a page in full screen may claim
 * Escape, and the browser then says "press and hold Esc to exit". So: claimed on entering,
 * released on leaving, and Escape leaves full screen itself only where there is nothing left to
 * step out of (the whole solar system). Safari and Firefox have no keyboard lock: there Escape
 * still leaves full screen as the browser decides.
 */
type KeyboardLock = { lock?: (keys?: string[]) => Promise<void>; unlock?: () => void };
const keyboardLock = (navigator as Navigator & { keyboard?: KeyboardLock }).keyboard;
function toggleFullscreen(): void {
  if (document.fullscreenElement) void document.exitFullscreen();
  else {
    void document.documentElement.requestFullscreen?.()
      .then(() => keyboardLock?.lock?.(['Escape']).catch(() => undefined))
      .catch(() => toast('Full screen is not available here'));
  }
}
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement) keyboardLock?.unlock?.();
});
$('fullscreen').addEventListener('click', toggleFullscreen);

const keysOverlay = $('keys');
const setKeys = (open: boolean) => {
  keysOverlay.classList.toggle('is-hidden', !open);
  if (open) renderCrewSummary($('crew-summary'));
};
$('keys-open').addEventListener('click', () => setKeys(true));
$('help-how').addEventListener('click', () => howto.open());
$('keys-close').addEventListener('click', () => setKeys(false));
keysOverlay.addEventListener('pointerdown', (event) => {
  if (event.target === keysOverlay) setKeys(false);
});
for (const button of document.querySelectorAll<HTMLElement>('[data-view]')) {
  button.addEventListener('click', () => preset(Number(button.dataset.view)));
}

// ---- share links: the address after # describes what is on screen ---------------------------

// Features' parts of share links (App.addShareLink); a link they must restore that arrived
// before they were installed waits in `pendingLink`.
const shareLinks: import('./ui/app.ts').ShareLink[] = [];
let pendingLink: URLSearchParams | null = null;

function shareUrl(): string {
  const q = new URLSearchParams();
  const enc = encPanel.encounter;
  if (places.elsewhere) {
    places.linkParams(q);
    if (Math.abs(clock.time - Date.now()) > 60000) q.set('t', String(Math.round(clock.time / 1000)));
  } else if (enc) {
    q.set('pair', `${enc.a.noradId}-${enc.b.noradId}`);
    q.set('t', String(Math.round(enc.approach.tcaMs / 1000)));
  } else if (shareLinks.some((link) => link.add(q))) {
    // a feature's own link (a launch being watched, an eclipse): it set what it needs
  } else {
    if (selected) q.set('sat', String(selected.noradId));
    else q.set('cam', kit.camera.position.toArray().map((v) => v.toFixed(2)).join(','));
    if (Math.abs(clock.time - Date.now()) > 60000) q.set('t', String(Math.round(clock.time / 1000)));
  }
  return `${location.origin}${location.pathname}#${q.toString()}`;
}
const shareDialog = new ShareDialog();
/** Open the share window; "this view" is offered when there is something particular on screen. */
function openShare(): void {
  const url = shareUrl();
  shareDialog.open(url, !!selected || encPanel.isOpen || /[#&](launch|event)=/.test(url));
}
$('share').addEventListener('click', openShare);

/** Was the page opened from a share link? If so, restore what it describes. */
function applyLink(): boolean {
  if (!catalog) return false;
  const q = new URLSearchParams(location.hash.slice(1));
  const t = Number(q.get('t'));
  if (q.has('place') || q.has('craft')) {
    // A link to somewhere beyond Earth orbit: the Moon, a planet, a spacecraft out there.
    if (q.has('t') && Number.isFinite(t)) jumpTo(t * 1000);
    void places.applyLink(q);
    return true;
  }
  if (q.has('launch') || q.has('event')) {
    // A feature's link: whoever handles it (the features may still be on their way: then it waits).
    if (!shareLinks.some((link) => link.apply(q))) pendingLink = q;
    return true;
  }
  const byId = (id: string | undefined) => catalog!.byNorad.get(Number(id));
  const [idA, idB] = (q.get('pair') ?? '').split('-');
  const a = byId(idA), b = byId(idB), sat = byId(q.get('sat') ?? undefined);
  const cam = (q.get('cam') ?? '').split(',').map(Number);
  if (!(a && b) && !sat && cam.length !== 3 && !q.has('t')) return false;
  if (q.has('t') && Number.isFinite(t)) jumpTo(t * 1000 - (a && b ? 6000 : 0)); // a shared pass opens a few seconds before its closest point
  if (a && b) openEncounter(a.index, b.index);
  else if (sat) select(sat);
  else if (cam.length === 3 && cam.every(Number.isFinite)) {
    kit.camera.position.set(cam[0], cam[1], cam[2]);
    kit.controls.target.set(0, 0, 0);
  }
  return true;
}

// ---- about, tour ---------------------------------------------------------------------------

const aboutOverlay = $('about');
new AboutWindow(); // the window's row of sections, focus and version; opened and filled in here
// The release (package.json, put in by vite.config.ts): what to quote in a bug report.
$('about-version').textContent = __APP_VERSION__;
const setAbout = (open: boolean) => {
  aboutOverlay.classList.toggle('is-hidden', !open);
  if (!open) return;
  // What a friend can read out if something looks wrong on their machine.
  const gl = kit.renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'graphics card not reported';
  $('about-diag').textContent = `${gpu}; ${kit.quality} quality at ${fmt(kit.pixelRatio, 2)}× pixels, ${$('sb-fps').textContent}`
    + `; ${tiles.status}`
    + (lastProblem ? `; last problem: ${lastProblem.slice(0, 120)}` : '; no problems recorded');
};
$('about-open').addEventListener('click', () => setAbout(true));
$('about-close').addEventListener('click', () => setAbout(false));
aboutOverlay.addEventListener('pointerdown', (event) => {
  if (event.target === aboutOverlay) setAbout(false);
});
$('about-how').addEventListener('click', () => {
  setAbout(false);
  howto.open();
});
// Every map's own credit, one line each (CC BY asks for the credit to be shown; the public
// domain ones are credited all the same). The rest of the credits are written in index.html.
$('about-maps').replaceChildren(...IMAGE_CREDITS.map((credit) => {
  const row = document.createElement('li');
  const link = Object.assign(document.createElement('a'), { className: 'ab-lic', href: credit.url, target: '_blank', rel: 'noopener noreferrer', textContent: credit.licence });
  row.append(Object.assign(document.createElement('b'), { textContent: credit.body }), Object.assign(document.createElement('span'), { textContent: credit.source }), link);
  return row;
}));
// The way to the list of every feature on the home page.
$('about-features').addEventListener('click', () => {
  setAbout(false);
  landing.openAtFeatures();
});

// ---- spacecraft catalogue -------------------------------------------------------------------

/** The catalogue's objects sorted by the shape that represents them; worked out when first asked for. */
let byKind: { of: Catalog; lists: Map<ModelKind, Satellite[]>; asked: Map<ModelKind, number> } | null = null;
function ofKind(kind: ModelKind): Satellite[] {
  if (!catalog) return [];
  if (byKind?.of !== catalog) {
    byKind = { of: catalog, lists: new Map(), asked: new Map() };
    for (const sat of catalog.sats) {
      const shape = describe(sat).kind;
      const list = byKind.lists.get(shape);
      if (list) list.push(sat); else byKind.lists.set(shape, [sat]);
    }
    // Oldest first: for a telescope that is Hubble, for the Space Station its first module.
    for (const list of byKind.lists.values()) list.sort((a, b) => a.noradId - b.noradId);
  }
  return byKind.lists.get(kind) ?? [];
}
// Features that show a model's kind in use (App.addModelUser): the rockets of the launch list.
const modelUsers: import('./ui/app.ts').ModelUser[] = [];
const gallery = new Gallery({
  // A kind is in the Earth catalogue, one of the craft beyond Earth orbit (ui/places.ts), or
  // shown by a feature (a rocket of a listed launch: its climb).
  count: (kind) => ofKind(kind).length || places.countOf(kind) || modelUsers.reduce((sum, user) => sum + user.count(kind), 0),
  label: (kind) => (ofKind(kind).length || places.countOf(kind) ? 'Show one in orbit' : modelUsers.find((user) => user.count(kind) > 0)?.label ?? 'Show one in orbit'),
  show: (kind) => {
    const user = !ofKind(kind).length && !places.countOf(kind) ? modelUsers.find((candidate) => candidate.count(kind) > 0) : undefined;
    if (user) {
      if (landing.showing) landing.enter();
      user.show(kind);
      return;
    }
    const list = ofKind(kind);
    if (list.length === 0 && places.countOf(kind) > 0) {
      if (landing.showing) landing.enter();
      places.showOne(kind);
      return;
    }
    if (list.length === 0 || !byKind) return;
    const asked = byKind.asked.get(kind) ?? 0; // asked again, it shows the next one
    byKind.asked.set(kind, asked + 1);
    if (landing.showing) landing.enter();
    const sat = list[asked % list.length];
    // An object of the Earth's catalogue is shown at the Earth: from another world, go there first
    // (away from it the tracker's card is not on the page, and nothing appeared to happen).
    if (places.elsewhere) void places.visit('earth').then(() => { if (!places.elsewhere) select(sat); });
    else select(sat);
  },
});
// The Tools menu's row says how many models there are (the real number).
$('gallery-count').textContent = `${kindGroups().reduce((sum, [, kinds]) => sum + kinds.length, 0)} models`;

const tour = new Tour({
  selectByName: (name) => {
    const sat = catalog?.byName.get(name)?.[0];
    if (sat) select(sat);
  },
  deselect: () => {
    closeEncounter(true);
    if (selected) select(null);
  },
  openPanel: (name) => (name === 'monitor' ? openMonitor() : openPanel(name)),
  setMonitor: (on) => {
    if (on !== conjunctionOn) setConjunction(on);
  },
  preset: (which) => preset(which),
  locate: () => locate(),
  openHowTo: () => howto.open(),
});
tour.onStop = () => {
  // Finished or skipped: leave the visitor at the familiar whole-Earth view, not wherever the
  // tour last took them (possibly a close-up over the unlit night side).
  if (fp.mode !== 'off') fp.exit();
  closeEncounter(true);
  if (selected) select(null);
  if (conjunctionOn) setConjunction(false);
  openPanel(null);
  preset(1);
};
$('tour-start').addEventListener('click', () => {
  setKeys(false);
  openPanel(null);
  // The tour is of the Earth's tracker: from anywhere else it starts on arrival there.
  if (places.elsewhere) void places.visit('earth').then(() => { if (!places.elsewhere) tour.start(); });
  else tour.start();
});

// ---- autopilot + video recording -------------------------------------------------------------

/** Open the closest pair in the monitor's list that is genuinely crossing (not flying together). */
function openClosestCrossing(): boolean {
  if (!catalog || !lastPairs || !conjunctionOn) return false;
  for (let k = 0; k < Math.min(lastPairs.a.length, 80); k++) {
    const a = catalog.sats[lastPairs.a[k]], b = catalog.sats[lastPairs.b[k]];
    const sa = stateAt(makeSatrec(a), clock.time), sb = stateAt(makeSatrec(b), clock.time);
    if (!sa || !sb) continue;
    const closing = Math.hypot(sa.velocity.x - sb.velocity.x, sa.velocity.y - sb.velocity.y, sa.velocity.z - sb.velocity.z);
    if (closing < 0.5) continue;
    openEncounter(a.index, b.index);
    return true;
  }
  return false;
}

const cinema = new Cinema({
  selectByName: (name) => {
    const sat = catalog?.byName.get(name)?.[0];
    if (sat) select(sat);
    return !!sat;
  },
  deselect: () => {
    closeEncounter(true);
    if (selected) select(null);
  },
  preset: (which) => preset(which),
  rideAlong: (on) => {
    if (on !== (fp.mode === 'satellite')) rideAlong();
  },
  skyView: (on) => {
    if (on !== (fp.mode === 'ground')) skyView();
  },
  setMonitor: (on) => {
    if (on !== conjunctionOn) setConjunction(on);
  },
  openClosestCrossing,
  closeApproach: () => closeEncounter(),
  backToNow: () => jumpToNow(),
  setSpeed: (multiplier) => {
    replay = null;
    clock.speed = multiplier;
    clock.paused = false;
    timeControls.sync();
    screenDirty = true;
  },
  hideInterface: (on) => document.body.classList.toggle('ui-hidden', on),
  toast: (text) => toast(text, 4000),
}, canvas);
// Away from the tracker the same button (and A) plays the solar system's autoplay instead.
// The guided overview (ui/spaceTour.ts): the play button (and A) away from the Earth.
let overviewFacts: OverviewFacts | null = null; // worked out once per catalogue
const spaceTour = new SpaceTour({
  earth: () => places.visit('earth'),
  system: () => places.visitSystem().then(() => void places.goView('whole')), // the tour's words there are about every planet: the whole of it, not the usual inner view
  moving: () => places.moving || (!places.elsewhere && rig.flying), // (the tracker's camera is not updated while away: its flight would never end)
  earthView: (name) => {
    if (!places.elsewhere) preset(name === 'geo' ? 3 : 1);
  },
  select: (noradId) => {
    if (places.elsewhere) return;
    const sat = noradId === null ? null : catalog?.byNorad.get(noradId) ?? null;
    if (sat || noradId === null) select(sat);
  },
  craft: (id) => places.showCraftById(id),
  facts: () => {
    if (overviewFacts && overviewFacts.objects === (catalog?.sats.length ?? 0)) return overviewFacts;
    const sats = catalog?.sats ?? [];
    const cosmos = sats.filter((sat) => sat.name.startsWith('COSMOS 2251 DEB'));
    // The fragment shown: the first of them catalogued (the same one every time).
    const pick = cosmos.slice().sort((a, b) => a.noradId - b.noradId)[0] ?? null;
    overviewFacts = { objects: sats.length, cosmosDebris: cosmos.length, cosmosPick: pick?.noradId ?? null, geo: sats.filter((sat) => sat.orbitClass === 'GEO').length };
    return overviewFacts;
  },
  clear: () => {
    openPanel(null);
    setKeys(false);
  },
  onChange: () => $('autopilot').setAttribute('aria-pressed', String(cinema.isPlaying || spaceTour.isPlaying)),
  hideMenus: (on) => document.body.classList.toggle('touring', on),
});
function toggleAutopilot(): void {
  if (spaceTour.isPlaying) return spaceTour.stop();
  if (places.elsewhere) {
    openPanel(null);
    return spaceTour.play();
  }
  if (cinema.isPlaying) return cinema.stop();
  if (tour.isRunning) tour.stop();
  setKeys(false);
  openPanel(null);
  cinema.play();
}
$('autopilot').addEventListener('click', toggleAutopilot);
$('record').addEventListener('click', () => cinema.toggleRecording());
cinema.onChange = () => {
  $('autopilot').setAttribute('aria-pressed', String(cinema.isPlaying || spaceTour.isPlaying));
  $('record').setAttribute('aria-pressed', String(cinema.isRecording));
};

// ---- home: the logo puts everything back the way it started ---------------------------------

/** About to leave the tracker for somewhere else (ui/places.ts): everything of the tracker's is put away. */
function leaveTracker(): void {
  if (cinema.isPlaying) cinema.stop();
  if (fp.mode !== 'off') fp.exit();
  closeEncounter(true);
  if (selected) select(null);
  closePlacePanel();
  sheets.reset();
  setResting(false);
}
/**
 * The place is changing between the Earth and somewhere else. Live, Tools, Layers, Settings and
 * Help are the same everywhere and stay open (the monitor in Tools turns to the new place's);
 * Explore belongs to the place being left, and so does an Earth-only section. A phone's sheet is
 * always put away.
 */
function closePlacePanel(): void {
  sidebar.leaveEarth();
  if (isPhone() || openPanelName === 'objects') openPanel(null);
  else showPanels();
}

/**
 * The tracker has stopped being drawn (true) or is about to be drawn again (false). While it
 * is not drawn the simulation is not kept up (see step()), so on the way back it starts again
 * from fresh positions.
 */
function setAway(away: boolean): void {
  if (!away) {
    jumpTo(clock.time, true);
    viewKey = '';
    filters.nudge(); // back at the Earth with part of it hidden: say so before the empty globe alarms anyone
    // The solar system's speeds (a day, a month, a year a second) mean nothing for satellites
    // circling every 90 minutes: back at the Earth, time runs at the fastest of its own speeds.
    if (Math.abs(clock.speed) > 1000) {
      clock.speed = Math.sign(clock.speed) * 1000;
      timeControls.sync();
      toast('Time slowed to 1000× for the satellites', 3500);
    }
  }
  closePlacePanel();
  setResting(false);
}

/** Put the tracker's camera exactly where another scene's camera is, relative to the Earth (see heldPose). */
function holdCamera(pose: Pose): void {
  const camera = kit.camera;
  camera.position.copy(pose.rel).multiplyScalar(EARTH_RADIUS);
  camera.quaternion.copy(pose.quat);
  camera.up.set(0, 1, 0).applyQuaternion(pose.quat);
  // What it is looking at: the point straight ahead, as far away as the Earth.
  kit.controls.target.copy(camera.position).add(new THREE.Vector3(0, 0, -1).applyQuaternion(pose.quat).multiplyScalar(camera.position.length()));
}

function goHome(): void {
  if (places.elsewhere) {
    // At another world, or on the solar system: the logo puts THAT view back the way it starts.
    // It does not go to the Earth; no place is "home" more than another.
    setKeys(false);
    setAbout(false);
    shareDialog.close();
    openPanel(null);
    sidebar.reset();
    places.resetView();
    return;
  }
  if (cinema.isPlaying) cinema.stop();
  if (fp.mode !== 'off') fp.exit();
  closeEncounter(true);
  if (selected) select(null);
  openPanel(null);
  sidebar.reset();
  setKeys(false);
  setAbout(false);
  shareDialog.close();
  if (howto.isOpen) howto.close();
  if (gallery.isOpen) gallery.close();
  sheets.reset();
  jumpToNow();
  preset(1);
  for (const run of homeHooks) run(); // feature modules undo what they changed (a year filter, say)
}
// Back to a tab left for a while with the clock not live (paused, moved, sped up): say so at
// once. Its amber figures alone were read as the time of day (the owner saw "12:11" at 3 pm).
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    hiddenAt = Date.now();
    return;
  }
  const away = hiddenAt > 0 ? Date.now() - hiddenAt : 0;
  const offset = clock.time - Date.now();
  if (away > 10 * 60000 && (clock.paused || Math.abs(offset) > 60000)) {
    toast(`The clock is ${clockBehind(offset, clock.paused, clock.speed)}. Press N or Now for the real time.`, 7000);
  }
});

$('home').addEventListener('click', goHome);
$('home').addEventListener('keydown', (event) => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    event.stopPropagation();
    goHome();
  }
});

window.addEventListener('keydown', (event) => {
  if (landing.showing) return; // the welcome page is up: its own Enter key is the only shortcut
  const el = event.target as HTMLElement;
  if (el instanceof HTMLInputElement && el.type !== 'checkbox' && el.type !== 'range') return; // typing in a field
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  // Away from the tracker, only the keys that mean something everywhere: time, picture, home, search.
  if (places.elsewhere && ['1', '2', '3', '4', 'enter'].includes(event.key.toLowerCase())) {
    // The same keys as the Earth's views, for the views of this place; Enter goes in to the world the camera is beside.
    if (event.key === 'Enter') places.enter();
    else places.goView(places.atPlace ? (['whole', 'close', 'night', 'moons'] as const)[Number(event.key) - 1] : (['inner', 'whole', 'above', 'inner'] as const)[Number(event.key) - 1]);
    return;
  }
  if (places.elsewhere && event.key.toLowerCase() === 'g') return setGrid(!gridOn); // the screening cells of any world, and of the solar system
  if (places.elsewhere && event.key.toLowerCase() === 'c') return monitorOpen() ? openPanel(null) : openMonitor(); // the monitor of this place
  if (places.elsewhere && !['0', 'r', '[', ']', 'n', 'p', 'a', 'm', 'f', 'h', '/', ' ', 'escape', '?', 'o', 'l', 't', 'i', ','].includes(event.key.toLowerCase())) return;
  switch (event.key.toLowerCase()) {
    case '0': goHome(); break;
    case '1': preset(1); break;
    case '2': preset(2); break;
    case '3': preset(3); break;
    case '4': skyView(); break;
    case '5': preset(5); break;
    case 'v': rideAlong(); break;
    case 'b': if (fp.mode === 'satellite') fp.cycleCabin(); break;
    case 's': if (selected) watch.toggle(selected); break;
    case 'o': togglePanel('objects'); break;
    case 'l': togglePanel('layers'); break;
    case ',': togglePanel('settings'); break;
    case 'c': setConjunction(!conjunctionOn); break;
    case 'g': setGrid(!gridOn); break;
    case 't': togglePanel('tools'); break;
    case 'k': if (selected) setLock(!rig.follow); break; // K for the camera lock (it was T until T became Tools)
    case 'i': cardTuck.toggle(); break; // hide the card on the right, or bring it back (at every place)
    case 'r': timeControls.flip(); replay = null; screenDirty = true; break;
    case '[': timeControls.step(-1); break;
    case ']': timeControls.step(1); break;
    case 'n': jumpToNow(); break;
    case 'p': wantShot = true; break;
    case 'a': toggleAutopilot(); break;
    case 'm': cinema.toggleRecording(); break;
    case 'f': toggleFullscreen(); break;
    case 'h': document.body.classList.toggle('ui-hidden'); break;
    case '/':
      event.preventDefault();
      search.focus();
      break;
    case ' ':
      event.preventDefault();
      (document.activeElement as HTMLElement | null)?.blur(); // so Space does not also "click" a focused button
      replay = null;
      clock.paused = !clock.paused;
      timeControls.sync();
      screenDirty = true;
      break;
    case 'escape':
      if (howto.isOpen) howto.close();
      else if (!keysOverlay.classList.contains('is-hidden')) setKeys(false);
      else if (!aboutOverlay.classList.contains('is-hidden')) setAbout(false);
      else if (shareDialog.isOpen) shareDialog.close();
      else if (fp.mode !== 'off') fp.exit();
      else if (document.body.classList.contains('ui-hidden')) document.body.classList.remove('ui-hidden');
      // Up to 1000 px wide (and on a phone) an open menu hides the card (menu.css, mobile.css): Escape
      // closes what can be seen, the menu, and not the card or the selection behind it.
      else if (openPanelName && window.innerWidth <= 1000) openPanel(null);
      else if (places.elsewhere) {
        // The same order as in the tracker (the owner's rule): the card on the right first, then
        // the panel on the left, and only then a step out. Nothing left to step out of (the whole
        // solar system): Escape leaves full screen, as the browser would have done had the app not
        // kept Escape for itself (toggleFullscreen).
        if (places.carded) places.closeCard();
        else if (openPanelName) openPanel(null);
        else if (!places.back() && document.fullscreenElement) void document.exitFullscreen();
      }
      else if (escapeHooks.some((run) => run())) { /* a feature closed its own window (a launch climb's card) */ }
      else if (encPanel.isOpen) closeEncounter();
      else if (selected) select(null);
      else if (openPanelName) openPanel(null);
      // Nothing left to close: one step out, to the solar system beside the Earth's dot, as
      // Escape does at every other world (the owner asked for the Earth to behave the same).
      else if (!rig.flying) places.openSystem();
      break;
    case '?': togglePanel('help'); break;
  }
});

// ---------------------------------------------------------------- per-frame updates

const reticle = $('reticle');
let labelAvoid: { x: number; y: number; r: number } | null = null;
const rangeTag = $('range-tag');

/** Project a scene point to screen pixels; null if it is behind the camera. */
function toScreen(point: THREE.Vector3): { x: number; y: number } | null {
  const p = point.clone().project(kit.camera);
  if (p.z > 1 || Math.abs(p.x) > 1.1 || Math.abs(p.y) > 1.1) return null;
  return { x: (p.x * 0.5 + 0.5) * window.innerWidth, y: (0.5 - p.y * 0.5) * window.innerHeight };
}

function updateSelection(realSeconds: number): void {
  if (!selected) {
    labelAvoid = null;
    return;
  }
  // In the sky view with satellite paths on, the pass is drawn as the ground sees it
  // (features/skyPaths.ts): the orbit in space beside it, a few degrees off, would only confuse,
  // and so would the hairline from the object down to the ground (a streak to the horizon).
  // Inside a cabin the orbit, the track and the footprint would cross the window as lines.
  const s = store.settings;
  const passDrawn = s.skyPaths && fp.mode === 'ground';
  const inCabin = cabinView.active;
  // Riding along, the craft's own orbit and its ground track run straight under the eye: each
  // was drawn as one line from the horizon down the middle of the view (seen in the open view, 7 Dec).
  const ridingSelf = fp.mode === 'satellite' && !!fp.rideFrame;
  orbit.enabled = s.orbitPath && !passDrawn && !inCabin && !ridingSelf;
  track.trackOn = s.groundTrack && !inCabin && !ridingSelf;
  track.footprintOn = s.footprint && !inCabin;
  track.nadirOn = !passDrawn;
  orbit.update(clock.time, realSeconds);
  track.update(clock.time, realSeconds, selEci);
  model.update(selScene, selVelocity, globe.sunDirection, realSeconds);

  // The ring marks the object from a distance; close up, the 3D model speaks for itself.
  const cameraEci = kit.eciGroup.worldToLocal(kit.camera.position.clone());
  const screen = selScene ? toScreen(selScene) : null;
  const riding = fp.mode === 'satellite';
  const near = riding || (!!selScene && model.enabled && kit.camera.position.distanceTo(selScene) < 0.6);
  const shown = !!screen && !!selEci && !near && !behindEarth(cameraEci, selEci);
  labelAvoid = near && screen && !riding ? { x: screen.x, y: screen.y, r: 150 } : null; // no name tags on top of the model
  reticle.classList.toggle('is-hidden', !shown);
  if (shown && screen) reticle.style.transform = `translate(${screen.x.toFixed(1)}px, ${screen.y.toFixed(1)}px)`;
  if (!uiHidden) inspector.frame(clock.time, realSeconds); // no point drawing charts nobody can see (autopilot)
}

// Zooming by hand means "I'll frame this myself": the automatic framing below lets go until
// the pair is re-centred from the panel.
canvas.addEventListener('wheel', () => (encAutoFrame = false), { passive: true });
// Zooming out past the furthest the tracker goes carries on out to the solar system: with
// the wheel, or on a phone with a pinch that begins at that limit and keeps going.
const pastTheEdge = (): boolean =>
  !places.elsewhere && !landing.showing && !rig.flying && !rig.focused && fp.mode === 'off' &&
  kit.controls.target.lengthSq() < 1 && kit.camera.position.length() > kit.controls.maxDistance * 0.985;
canvas.addEventListener('wheel', (event) => {
  if (event.deltaY > 0 && pastTheEdge()) places.openSystem();
}, { passive: true });
const fingersApart = (event: TouchEvent) => Math.hypot(event.touches[0].clientX - event.touches[1].clientX, event.touches[0].clientY - event.touches[1].clientY);
let pinchStart = 0;
canvas.addEventListener('touchstart', (event) => (pinchStart = event.touches.length === 2 ? fingersApart(event) : 0), { passive: true });
canvas.addEventListener('touchmove', (event) => {
  if (event.touches.length !== 2 || pinchStart <= 0 || fingersApart(event) / pinchStart > 0.8 || !pastTheEdge()) return;
  pinchStart = 0; // one step out per pinch
  places.openSystem();
}, { passive: true });
canvas.addEventListener('touchstart', (event) => {
  if (event.touches.length > 1) encAutoFrame = false;
}, { passive: true });

function updateEncounter(realSeconds: number, dt: number): void {
  if (!encPanel.isOpen) return;
  encFrame = encViz.update(clock.time, realSeconds);
  if (!encFrame) return;

  // Keep both objects in the picture. Time runs live, and two objects crossing at 10 km/s are
  // 50 km apart five seconds after their closest point: with a fixed camera they would be out
  // of the frame almost at once, leaving only lines. So the camera eases back as they
  // separate — and comes in again when a replay brings them back together.
  if (encFocus === 'both' && encAutoFrame && !rig.flying) {
    const offset = kit.camera.position.clone().sub(kit.controls.target);
    const have = offset.length();
    // In a collision's slow-motion finish, close in until the two models fill the picture.
    const far = finale ? encModelSize * 5 : encViewDistance;
    const want = THREE.MathUtils.clamp(Math.max(far, encFrame.rangeKm * KM * 1.5), 0.0002, 1.5);
    if (have > 1e-9 && Math.abs(want - have) > have * 0.002) {
      const next = have + (want - have) * Math.min(1, dt * 2.5);
      kit.camera.position.copy(kit.controls.target).addScaledVector(offset, next / have);
    }
  }
  encPanel.frame(clock.time, realSeconds, encFrame.rangeKm, encFrame.midEci);
  encModels[0].enabled = encModels[1].enabled = store.settings.model;
  // Zoomed in on one object: its model speaks for itself, so drop the ring and the name tag over it.
  const closeness = kit.camera.position.distanceTo(kit.controls.target) / Math.max(encModelSize, 1e-9);
  encViz.setModelsShown(store.settings.model, THREE.MathUtils.smoothstep(closeness, 10, 18));
  // … and keep the ordinary name tags off the models (the panel already names both objects).
  const sa = toScreen(encFrame.a), sb = toScreen(encFrame.b);
  if (encFocus === 'both') {
    labelAvoid = sa && sb && closeness < 18
      ? { x: (sa.x + sb.x) / 2, y: (sa.y + sb.y) / 2, r: Math.hypot(sa.x - sb.x, sa.y - sb.y) / 2 + 130 }
      : null;
  } else {
    const focusScreen = encFocus === 'a' ? sa : sb;
    labelAvoid = focusScreen && closeness < 14 ? { ...focusScreen, r: 170 } : null;
  }
  encModels[0].update(encFrame.a, encFrame.va, globe.sunDirection, realSeconds, encModelSize);
  encModels[1].update(encFrame.b, encFrame.vb, globe.sunDirection, realSeconds, encModelSize);
  model.aimLights(encFocus === 'a' ? encFrame.a : encFocus === 'b' ? encFrame.b : encFrame.mid, globe.sunDirection);
  const screen = toScreen(encFrame.mid);
  rangeTag.classList.toggle('is-hidden', !screen);
  if (screen) {
    rangeTag.textContent = fmtRange(encFrame.rangeKm);
    rangeTag.style.left = `${screen.x.toFixed(1)}px`;
    rangeTag.style.top = `${screen.y.toFixed(1)}px`;
  }
}

function updateGrid(realSeconds: number): void {
  if (!gridOn) return;
  // A close approach is open: the picture is about that pair — each object's cell, the block
  // of 27 cells the search looks through, and both cells lit red while they are inside the
  // alert distance.
  if (encPanel.isOpen && encFrame) {
    const toKm = (v: THREE.Vector3) => kit.eciGroup.worldToLocal(v.clone());
    grid.update(screeningDistance, encFrame.midEci, -1, cloud.visible, { a: toKm(encFrame.a), b: toKm(encFrame.b), rangeKm: encFrame.rangeKm, together: encTogether }, realSeconds);
    const where = grid.pairState === 'same' ? 'Both objects are in the same cell'
      : grid.pairState === 'neighbours' ? 'The two objects are in neighbouring cells (cyan and amber)'
      : 'The two objects are now more than one cell apart, so the search no longer pairs them';
    $('grid-note').textContent = encTogether
      ? `${where}. These two fly together, so they stay within one or two cells (${alertDistance(screeningDistance)} wide) all the time.`
      : `${where}. Cells are ${alertDistance(screeningDistance)} wide; they turn red while the pair is closer than that.`;
    return;
  }
  // Centre on the selected object; otherwise on the low-orbit region the camera is looking at.
  let focus = { x: 0, y: 0, z: 0 };
  if (selected && selEci) {
    focus = { ...selEci };
  } else {
    const anchor = kit.controls.target.lengthSq() > 1 ? kit.controls.target : kit.camera.position;
    const v = kit.eciGroup.worldToLocal(anchor.clone()).setLength(EARTH_RADIUS_KM + 550);
    focus = { x: v.x, y: v.y, z: v.z };
  }
  grid.update(screeningDistance, focus, selected ? selected.index : -1, cloud.visible);
  $('grid-note').textContent =
    `${grid.cellsDrawn} occupied cells drawn, each ${alertDistance(screeningDistance)} wide.` +
    (selected ? ' Bright cell: this object’s; the lattice around it is what gets searched.' : ' Select an object and zoom in to see the cells around it.');
}

/** The walkthrough's live trace: the selected object (or the Space Station) through the hash, twice a second. */
function updateTrace(realSeconds: number): void {
  if (!howto.isOpen || !catalog || realSeconds - lastTraceAt < 0.5) return;
  lastTraceAt = realSeconds;
  const subject = selected ?? catalog.byName.get('ISS (ZARYA)')?.[0] ?? catalog.sats[0];
  if (subject) trace.run(subject, catalog, cloud.visible, screeningDistance);
}

// ---- names of the Sun, Moon and planets ---------------------------------------------------

const skyLabels = new Map<string, HTMLDivElement>();
const MOON_DISTANCE = 384.4; // scene units
const skyPoint = new THREE.Vector3(), skyRay = new THREE.Vector3();
function updateSkyLabels(): void {
  const cam = kit.camera.position;
  measure(skyLabels.values()); // each name's size, once, before any is moved this frame (keepClear.ts)
  const place = (name: string, direction: THREE.Vector3, distance: number, figure = false) => {
    let el = skyLabels.get(name);
    if (!el) {
      el = document.createElement('div');
      el.className = figure ? 'sky-label is-figure' : 'sky-label';
      el.textContent = name;
      $('labels').append(el);
      skyLabels.set(name, el);
    }
    const wanted = skyLabelsOn && (!figure || (store.settings.constellations && store.settings.stars));
    if (!wanted) {
      el.style.display = 'none';
      return;
    }
    // A body at `distance` (scene units); far ones are effectively at infinity. Worked out in two
    // vectors kept for the purpose: this runs for a hundred names every frame.
    const point = distance > 0 ? skyPoint.copy(direction).multiplyScalar(distance) : skyPoint.copy(cam).addScaledVector(direction, 2000);
    const ray = skyRay.copy(point).sub(cam).normalize();
    const b = cam.dot(ray);
    const blocked = b < 0 && b * b - (cam.lengthSq() - EARTH_RADIUS * EARTH_RADIUS) > 0; // the Earth is in the way
    const screen = !blocked ? toScreen(point) : null;
    el.style.display = screen ? '' : 'none';
    if (!screen) return;
    el.style.transform = figure
      ? `translate(${screen.x.toFixed(1)}px, ${screen.y.toFixed(1)}px) translate(-50%, -50%)`
      : `translate(${(screen.x + 9).toFixed(1)}px, ${(screen.y - 7).toFixed(1)}px)`;
    // A name that would lie over the interface (the status line, a capsule, the column) fades out
    // until the sky has turned it clear (CANIS MAJOR once sat on the status line's words).
    const size = nameSize(el);
    const left = figure && size ? screen.x - size.w / 2 : screen.x + 9, top = figure && size ? screen.y - size.h / 2 : screen.y - 7;
    el.classList.toggle('is-under', !!size && keepClear.covers(left, top, left + size.w, top + size.h));
  };
  place('Sun', globe.sunDirection, 0);
  for (const body of sky.bodies) place(body.name, body.direction, body.name === 'Moon' ? MOON_DISTANCE : 0);
  for (const figure of sky.constellations) place(figure.name, figure.direction, 0, true);
}

// ---- status bar ---------------------------------------------------------------------------

let lastStatusAt = -Infinity;
function updateStatus(realSeconds: number): void {
  if (realSeconds - lastStatusAt < 0.25) return;
  lastStatusAt = realSeconds;
  const cameraEci = kit.eciGroup.worldToLocal(kit.camera.position.clone());
  const geo = eciToGeodetic(cameraEci, gstime(new Date(clock.time)));
  const lat = THREE.MathUtils.radToDeg(geo.latitude), lon = wrapLon(THREE.MathUtils.radToDeg(geo.longitude));
  // Four times a second, and at rest nothing here changes: write only what did (setText).
  setText($('sb-cam'), `${fmtKm(geo.height)} up`);
  setText($('sb-sub-label'), 'Below');
  setText($('sb-sub'), latLonText(lat, lon));
}

const latLonText = (lat: number, lon: number): string => `${fmt(Math.abs(lat), 1)}° ${lat >= 0 ? 'N' : 'S'}  ${fmt(Math.abs(lon), 1)}° ${lon >= 0 ? 'E' : 'W'}`;

/**
 * The status bar at another world or on the solar system (the owner wanted it everywhere, not
 * only at the Earth): the camera's height above THAT world and the point below it, in its own
 * latitude and longitude; on the solar system, the world the camera is beside.
 */
function updatePlaceStatus(realSeconds: number): void {
  if (realSeconds - lastStatusAt < 0.25) return;
  lastStatusAt = realSeconds;
  const read = places.readout();
  if (!read) return;
  // From the Sun, everywhere away from the Earth: in AU, with the distance in km (or miles) on hover.
  setText($('sb-sun'), read.sunKm < 1e6 ? fmtKm(read.sunKm) : auText(read.sunKm));
  const sunTitle = farText(read.sunKm).replace(/ \(.*\)$/, '');
  if ($('sb-sun').title !== sunTitle) $('sb-sun').title = sunTitle;
  if (read.kind === 'map') {
    setText($('sb-cam'), 'on the solar system');
    // Beside a world's dot, that world; otherwise the views (inner, whole, above) all turn about the Sun.
    setText($('sb-sub-label'), read.beside ? 'Beside' : 'Centred on');
    setText($('sb-sub'), read.beside ? BODIES[read.beside].name : 'the Sun');
    return;
  }
  setText($('sb-cam'), `${fmtKm(read.heightKm)} above ${BODIES[read.body].name === 'Sun' ? 'the Sun' : BODIES[read.body].name}`);
  setText($('sb-sub-label'), 'Below');
  setText($('sb-sub'), latLonText(read.latDeg, wrapLon(read.lonDeg)));
}

// ---- frame-rate watchdog: in Auto quality, step down if the GPU cannot keep up ------------
// …and UP on a machine that plainly can: Auto starts Balanced; a computer that holds ~60 fps for
// about ten seconds is given High (sharper on a high-density screen, smoother edges). If High
// then proves too much, it goes back to Balanced and does not try again in this visit. (Before
// this, Auto only ever stepped down, so a strong machine never saw High unless chosen by hand.)

let fpsFrames = 0;
let fpsSince = performance.now();
let slowStreak = 0;
let fastStreak = 0;
let triedHigh = false;
let watchdogArmed = false; // only after the intro, so shader compilation does not count as "slow"

function watchFrameRate(now: number): void {
  fpsFrames++;
  if (now - fpsSince < 1500) return;
  const fps = (fpsFrames * 1000) / (now - fpsSince);
  fpsFrames = 0;
  fpsSince = now;
  store.setFps(fps, kit.quality);
  // A browser throttles hidden / unfocused tabs to a few fps — that is not the GPU being slow.
  const trustworthy = document.hasFocus() || fps > 12;
  const auto = watchdogArmed && store.settings.quality === 'auto' && trustworthy && !document.hidden;
  // Up: Balanced → High, once, on a computer that has kept up for six readings in a row (~9 s).
  if (auto && kit.quality === 'balanced' && !triedHigh && !isPhone() && fps >= 57) {
    if (++fastStreak >= 6) {
      fastStreak = 0;
      triedHigh = true;
      kit.setQuality('high');
    }
  } else {
    fastStreak = 0;
  }
  // High proved too much: back to Balanced (not Fast: High was a try, not a need).
  if (auto && kit.quality === 'high' && fps < 45) {
    if (++slowStreak >= 2) {
      slowStreak = 0;
      kit.setQuality('balanced');
    }
    return;
  }
  if (!auto || kit.quality !== 'balanced' || fps >= 40) {
    slowStreak = 0;
    return;
  }
  if (++slowStreak >= 2) {
    slowStreak = 0;
    kit.setQuality('fast');
    document.body.classList.add('no-glass');
  }
}

// ---- the interface steps back while nobody is using it ----
// Four seconds without a touch, a key or a movement of the pointer, with nothing open, and what
// stands at the edges of the picture dims (`ui-rest` on <body>): the top capsules, the column, the
// time capsule, the status line, a phone's pills. A little on a computer, nearly away on a phone,
// where the screen is small (style.css, "the idle fade"; mobile.css 2i sets how faint). It is the
// same rule at the Earth, at every world and on the solar system: idleness is what counts, not
// whether the camera happens to be drifting. (It used to wait for the drift at the Earth, so a
// held view or "Drift round the Earth" switched off meant it never came; and away from the
// Earth it began under an open card.) Any input brings everything straight back; nothing is
// switched off, a dimmed button still works.
let lastTouchMs = performance.now();
let resting = false;
const noteTouch = () => {
  lastTouchMs = performance.now();
  if (resting) setResting(false); // at once, not a frame later: the tap that wakes the controls may be on one of them
};
for (const kind of ['pointerdown', 'pointermove', 'wheel', 'keydown']) window.addEventListener(kind, noteTouch, { capture: true, passive: true });
/**
 * The second step of resting (the owner's request): once the bars have dimmed and five seconds
 * more have passed, they fade out completely over ten seconds (`ui-gone`, the CSS beside
 * `ui-rest`); once gone they cannot be hit by accident. The same input that ends resting brings
 * them back at once.
 */
const REST_AFTER_MS = 4000; // without input, before resting begins
const DIM_MS = 2600; // the dimming itself (--rest-dim in style.css)
const GONE_AFTER_MS = DIM_MS + 5000;
/** Once the fade out (--rest-gone, 10 s) has ended, the pointer goes too (`cursor-gone`; the owner's wish). */
const CURSOR_GONE_AFTER_MS = GONE_AFTER_MS + 10000;
let restingSince = 0;
function setResting(on: boolean): void {
  resting = on;
  restingSince = performance.now();
  document.body.classList.toggle('ui-rest', on);
  if (!on) document.body.classList.remove('ui-gone', 'cursor-gone');
}
const canHover = window.matchMedia('(hover: hover)');
/**
 * THE list of what holds resting off: something is open, in use or on its way. One list for every
 * place; add to it here when a new thing can be open.
 */
function restBlocked(): boolean {
  const body = document.body.classList;
  if (landing.showing || openPanelName !== null) return true; // the home page; a menu's panel (a phone's sheet)
  // A card: the inspector, a close approach, a launch, or a world's or craft's away from the Earth.
  // (Not one hidden with its chevron: the visitor put it away to have the picture. Not while
  // riding along either: the craft's card is open the whole ride, and the owner wants the view
  // out of the window to clear when nobody is using the controls; the card rests with the bars.)
  if (!cardTuck.tucked && fp.mode !== 'satellite' && document.querySelector('.dock-right > .panel:not(.is-hidden), #place-card:not(.is-hidden)')) return true;
  // A page over everything, the command bar, or a popup.
  if (document.querySelector('.overlay:not(.is-hidden), .cmd:not(.is-hidden)')) return true;
  // The search's list, the bell's popup, the speeds, the time controls. (Not the open field by
  // itself: it stays open while a chosen type's chip shows, and with that filter on for minutes
  // the menu never rested. A field being typed in is caught just below.)
  if ($('suggestions').classList.contains('is-open') || body.contains('bell-open') || timeBar.classList.contains('m-speeds-open') || timeBar.classList.contains('is-open')) return true;
  if (document.activeElement?.matches('input:not([type=checkbox], [type=radio], [type=range]), textarea, select')) return true; // something is being typed
  if (tour.isRunning || spaceTour.isPlaying || cinema.isPlaying || fp.mode === 'ground') return true; // a tour, the autopilot, the sky view (riding along rests like the rest)
  if (rig.flying || places.flying) return true; // the camera is on its way somewhere
  // The pointer is resting ON a menu: it is being read. (Not on a touch screen, where "hover" stays behind after a tap.)
  if (canHover.matches && document.querySelector('#hud > :is(.topbar, .rail):hover')) return true;
  return false;
}
function updateRest(now: number): void {
  const rest = now - lastTouchMs > REST_AFTER_MS && !restBlocked();
  if (rest !== resting) setResting(rest);
  if (resting && now - restingSince > GONE_AFTER_MS && !document.body.classList.contains('ui-gone')) document.body.classList.add('ui-gone');
  if (resting && now - restingSince > CURSOR_GONE_AFTER_MS && !document.body.classList.contains('cursor-gone')) document.body.classList.add('cursor-gone');
}

let uiHidden = false; // interface hidden (H key, autopilot): skip work that only updates panels
let lastFrame = performance.now();
let realSeconds = 0;

/** One frame. Wrapped so that an unexpected error in any module cannot stop the loop and freeze the picture. */
let frameErrors = 0;
function frame(now: number): void {
  try {
    step(now);
  } catch (error) {
    lastProblem = error instanceof Error ? error.message : String(error);
    console.error(error);
    if (++frameErrors === 30) showProblem('Something went wrong while drawing. Reloading usually fixes it.', true);
  }
  requestAnimationFrame(frame);
}

function step(now: number): void {
  const elapsed = (now - lastFrame) / 1000;
  const dt = Math.min(elapsed, 0.1); // animation step, capped so a hiccup never makes the camera jump
  lastFrame = now;
  realSeconds += dt;
  const before = clock.time;
  advanceClock(elapsed);
  updateSimulation(before);
  updateFinale();
  updateImpactHud();
  if (replay && clock.time >= replay.endMs) {
    // A replay ran to its end: go (back) to the closest point and hold there.
    const hold = replay.holdMs;
    clock.speed = 1;
    clock.paused = true;
    timeControls.sync();
    jumpTo(hold);
  }

  uiHidden = document.body.classList.contains('ui-hidden');
  keepClear.refresh(); // (only if the layout changed: before any name is placed this frame)
  if (places.away) {
    // Somewhere else in the solar system. Nothing of the Earth's is on screen, so none of its
    // machinery runs: no propagation, no screening, no globe. Only the clock, which is shared.
    sky.update(new Date(clock.time), globe.sunDirection, realSeconds); // keeps the shared star material's pixel size and twinkle current
    places.lead(dt, clock.time, realSeconds);
    places.follow(dt, clock.time, realSeconds);
    if (!uiHidden) updatePlaceStatus(realSeconds);
    updateRest(now);
    timeControls.render();
    if (rideLight > 0) updateRide(dt); // a ride-along's exposure, let go of
    frameCount++;
    kit.render();
    if (wantShot) {
      wantShot = false;
      saveShot();
    }
    watchFrameRate(now);
    return;
  }
  // The tracker is being drawn; if another scene is on screen with it (one is dissolving into
  // the other), that scene's own camera moves first — the tracker's may have to follow it.
  if (places.active) places.lead(dt, clock.time, realSeconds);
  sim.update(clock.time, clock.paused ? 0 : clock.speed); // snapshot bookkeeping + interpolation factor
  cloud.update();
  const date = new Date(clock.time);
  const cameraDistance = kit.camera.position.length();
  globe.update(date, realSeconds, cameraDistance);
  eclipseShadow.update(clock.time, globe.sunDirection, sky.bodies[0].direction); // the Moon's shadow, near new Moon only
  sky.update(date, globe.sunDirection, realSeconds);
  overlay.update(globe.sunDirection, cameraDistance);
  refreshSelected();
  if (encPanel.isOpen) encFrame = encViz.update(clock.time, realSeconds); // before the camera follows it
  updateViewShift(dt);
  // One of two things drives the camera: a first-person view, or the ordinary rig.
  if (heldPose) holdCamera(heldPose);
  else if (fp.mode !== 'off') fp.update(dt, clock.time, selScene ? { position: selScene, velocity: selVelocity } : null);
  else rig.update(dt);
  updateRest(now);
  kit.camera.updateMatrixWorld();
  updateSelection(realSeconds);
  updateEncounter(realSeconds, dt);
  labels.update(realSeconds, selected ? selected.index : -1, labelAvoid);
  countryLabels.update(fp.mode !== 'off' || landing.showing);
  updateSkyLabels();
  site.update(realSeconds);
  aurora.update(realSeconds, globe.sunDirection);
  tiles.update(kit.camera, globe.sunDirection, realSeconds, dt, () => rig.destination, clock.paused ? 0 : Math.abs(clock.speed));
  updateRide(dt);
  constView.update(clock.time, realSeconds, constMembers.length, (i, out) => sim.getPosition(constMembers[i], out));
  if (!uiHidden) constPanel.frame(realSeconds);
  if (!uiHidden) watch.frame(realSeconds);
  markers.update(realSeconds);
  updateGrid(realSeconds);
  updateTrace(realSeconds);
  updateHover();
  if (!uiHidden) updateStatus(realSeconds);
  requestScreening(realSeconds);
  timeControls.render();
  if (frameHooks.length > 0) {
    const info: FrameInfo = { timeMs: clock.time, realSeconds, dt, uiHidden };
    for (const run of frameHooks) run(info);
  }
  // The home page's opening screen shows the live globe through it. Once the visitor has
  // scrolled past that, nobody can see the globe: draw it only now and then (often enough to
  // keep textures and shaders warm) and leave the GPU to the page.
  frameCount++;
  if (places.active) places.follow(dt, clock.time, realSeconds); // …and the scene coming in follows the tracker's camera
  if (!landing.showing || landing.heroInView || frameCount % 15 === 0) kit.render();
  if (wantShot) {
    wantShot = false;
    saveShot();
  }
  watchFrameRate(now);
}

// ---------------------------------------------------------------- feature modules
//
// Everything in src/features/ plugs in here, through the App interface (src/ui/app.ts). This
// object is the only thing those modules know about the rest of the program.

/** Extra sources for the search field (App.addSearch); the search module asks each one as the visitor types. */
const searchProviders: SearchProvider[] = [];

const EARTH_CENTRE = new THREE.Vector3();
const app: App = {
  catalog: () => catalog,
  facts: () => facts,
  selected: () => selected,
  encounter: () => encPanel.encounter,
  alertKm: () => screeningDistance,

  time: () => clock.time,
  speed: () => (clock.paused ? 0 : clock.speed),
  jumpTo: (timeMs) => jumpTo(timeMs),
  jumpToNow: () => jumpToNow(),
  setSpeed: (multiplier) => {
    // 0 is how speed() reports a paused clock, so it means "pause" here too: the running speed
    // is kept, and Space or the play button resumes at it (a speed of 0 would leave the clock stuck).
    if (multiplier !== 0) clock.speed = multiplier;
    clock.paused = multiplier === 0;
    timeControls.sync();
  },

  observer: () => observer,
  hasOwnLocation: () => {
    const site = store.settings;
    return !(site.siteName === DEFAULT_SITE.name && site.siteLat === DEFAULT_SITE.latDeg && site.siteLon === DEFAULT_SITE.lonDeg);
  },
  settings: () => store.settings,
  setSetting: (name, value) => store.set(name, value as string | number | boolean),

  select: (sat) => {
    // An Earth object chosen while at another world: back to the Earth first, then select it.
    if (sat && places.elsewhere) void places.visit('earth').then(() => select(sat));
    else select(sat);
  },
  search: (query, limit) => (catalog ? searchCatalog(catalog, query, limit) : []),
  addSearch: (provider) => void searchProviders.push(provider),
  showFlyby: (name) => places.showFlyby(name),
  showDeepCraft: (code) => places.showByDsn(code),
  goWorld: (body) => places.goBody(body),
  addModelUser: (user) => void modelUsers.push(user),
  addShareLink: (link) => {
    shareLinks.push(link);
    if (pendingLink && link.apply(pendingLink)) pendingLink = null;
  },
  goEarth: () => (places.elsewhere ? places.visit('earth') : Promise.resolve()),
  focusSearch: (text) => search.focus(text),
  flyToGround: (latDeg, lonDeg, altitudeKm = 2500, look) => {
    // A place on the Earth chosen while at another world or on the solar system ("go to paris"):
    // back to the Earth first, then fly there. Flown at once, the tracker's camera moved out of
    // sight and nothing happened on screen.
    if (places.elsewhere) {
      void places.visit('earth').then(() => app.flyToGround(latDeg, lonDeg, altitudeKm, look));
      return;
    }
    if (fp.mode !== 'off') fp.exit();
    closeEncounter(true);
    if (selected) select(null);
    // The place in the Earth's own frame (see "Coordinate frames" in CLAUDE.md), then wherever
    // the Earth's rotation has carried it by now.
    const ground = (latD: number, lonD: number, heightKm: number) => {
      const lat = THREE.MathUtils.degToRad(latD), lon = THREE.MathUtils.degToRad(lonD);
      return globe.earth.localToWorld(new THREE.Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon))
        .multiplyScalar(6.371 + heightKm * KM));
    };
    const overhead = ground(latDeg, lonDeg, Math.max(150, altitudeKm));
    rig.follow = false;
    rig.flyToView(overhead, look ? ground(look.latDeg, look.lonDeg, look.altitudeKm ?? 0) : ORIGIN.clone(), 2);
    rig.holdStill(); // stay over the place: the idle drift would slide it out of view
  },
  onCanvasTap: (run) => void canvasTapHooks.push(run),
  sideCard: (open) => {
    sideCardOpen = open;
    if (open) {
      cardTuck.show(); // (another launch chosen while its card was hidden)
      if (selected) select(null);
      closeEncounter(true);
      if (isPhone()) openPanel(null); // one sheet at a time on a phone
      sheets.reset();
    }
    viewKey = '';
  },
  follow: (focus, distance = 0.9) => {
    if (!focus) return rig.release();
    if (fp.mode !== 'off') fp.exit();
    closeEncounter(true);
    if (selected) select(null);
    rig.follow = true;
    rig.flyToFocus(focus, distance, 2);
  },
  away: () => places.elsewhere,
  freshLaunches: () => fresh,
  showLaunchGroup: (members) => {
    const lead = catalog?.sats[members[0]];
    cloud.setHighlight(members); // the whole batch stands out, as a satellite train does
    if (lead) select(lead);
  },
  view: (which) => {
    if (which === 'home') return goHome();
    const show = () => {
      closeEncounter(true);
      if (selected) select(null);
      preset(which === 'earth' ? 1 : which === 'leo' ? 2 : which === 'geo' ? 3 : 5);
    };
    // The Earth's views are views OF the Earth: from another world, go there first (they used
    // to do nothing at all away from it).
    if (places.elsewhere) void places.visit('earth').then(show);
    else show();
  },
  openPanel: (name) => openPanel(name),
  toggle: (what, on) => {
    const flip = (isOn: boolean, set: () => void) => {
      if (on === undefined || on !== isOn) set();
    };
    if (what === 'monitor') flip(conjunctionOn, () => setConjunction(!conjunctionOn));
    else if (what === 'cells') flip(gridOn, () => setGrid(!gridOn));
    else if (what === 'autopilot') flip(cinema.isPlaying, toggleAutopilot);
    else if (what === 'sky') flip(fp.mode === 'ground', skyView);
    else if (what === 'ride') flip(fp.mode === 'satellite', rideAlong);
    else if (what === 'fullscreen') flip(!!document.fullscreenElement, toggleFullscreen);
    else if (what === 'howto') flip(howto.isOpen, () => (howto.isOpen ? howto.close() : howto.open()));
    else if (what === 'keys') flip(!keysOverlay.classList.contains('is-hidden'), () => setKeys(keysOverlay.classList.contains('is-hidden')));
    else if (what === 'share') openShare();
    else if ((what === 'picture' || what === 'record') && isPhone()) {
      toast('Saving a picture and recording a video are on a computer.', 4000); // their rows are hidden on a phone
    } else if (what === 'record') flip(cinema.isRecording, () => $('record').click());
    else {
      // A row that IS its button: press it, so a search does exactly what the menu does (an
      // Earth-only row, the contact timeline, goes to the Earth first: Sidebar listens for that).
      const ROW: Partial<Record<typeof what, string>> = {
        picture: 'shot', contacts: 'contacts-open', catalogue: 'gallery-open', tour: 'tour-start', about: 'about-open', homepage: 'landing-open',
      };
      const id = ROW[what];
      if (id) $(id).click();
    }
  },
  openSection: (name) => {
    if (isPhone() && name === 'tonight') {
      // On a phone that list belongs to the full-screen sky view, where you can hold the phone up to it.
      toast('Tonight’s passes are in the sky view: open Sky from the place button above the tab bar, then tap the eye beside the cross.', 6000);
      return;
    }
    if (isPhone() && name === 'dome') {
      // The dome is a computer's only (its row is hidden on a phone): the search can still name it.
      toast('The planetarium dome needs a computer: it opens a second window for the projector.', 5000);
      return;
    }
    if (isPhone() && inspector.isOpen) select(null); // one sheet at a time on a phone
    sidebar.open(name);
  },
  toast: (text) => toast(text),
  ready: () => !landing.showing && !$('hud').classList.contains('hud-hidden'),
  setFilter: (key, keep, about) => filters.setExtra(key, keep, about),

  position: (index, out) => sim.getPosition(index, out),
  shownMask: () => cloud.visible,
  dotColor: (index, out) => void cloud.colorOf(index, out),
  addSkyControl: (control) => fp.addControl(control),
  earth: globe.earth,
  eciGroup: kit.eciGroup,
  camera: kit.camera,

  picture: () => {
    const picture = kit.picture();
    // What the dome's own camera needs to know about the scene: a first-person view has nothing
    // to turn about, and a world at the origin must not be entered.
    const floorOf = (scene: THREE.Scene) => (scene === kit.scene ? EARTH_RADIUS * 1.015 : places.floorOf(scene));
    picture.free = picture.scene === kit.scene && fp.mode !== 'off';
    // Inside a cabin the dome is turned the way the cabin faces (features/dome.ts).
    const ride = fp.rideFrame;
    const cabin = fp.cabinKind;
    picture.cabin = cabinView.active && ride && cabin !== 'open' ? { kind: cabin, forward: ride.forward, up: ride.up } : null;
    picture.floor = floorOf(picture.scene);
    if (picture.other) picture.other.floor = floorOf(picture.other.scene);
    // …and what else is solid, which its camera goes round: in the tracker the Earth, the Moon
    // as drawn and the models on show; elsewhere what that view draws (SpaceView.solids).
    const solidsOf = (scene: THREE.Scene, camera: THREE.Camera): DomeSolid[] => {
      const out: DomeSolid[] = [];
      if (scene !== kit.scene) {
        places.solidsOf(scene, camera.position, out);
        return out;
      }
      out.push({ at: EARTH_CENTRE, radius: EARTH_RADIUS * 1.015 }, { at: sky.moon.at, radius: sky.moon.radius * 1.03 });
      for (const one of [model, ...encModels]) {
        const solid = one.solid;
        if (solid) out.push(solid);
      }
      return out;
    };
    picture.solids = picture.free ? [] : solidsOf(picture.scene, picture.camera);
    if (picture.other) picture.other.solids = solidsOf(picture.other.scene, picture.other.camera);
    picture.flying = picture.scene === kit.scene ? rig.flying : places.flyingIn(picture.scene);
    return picture;
  },
  domeLabels: (eye) => {
    const out: DomeLabel[] = [];
    if (places.elsewhere) {
      places.domeNames(eye, out);
      return out;
    }
    const p = { x: 0, y: 0, z: 0 };
    const where = (index: number) => (sim.getPosition(index, p) ? new THREE.Vector3(p.x, p.y, p.z).applyMatrix4(kit.eciGroup.matrixWorld) : null);
    if (selected) {
      const at = where(selected.index);
      if (at) out.push({ text: displayName(selected), at, strong: true });
    }
    if (catalog) for (const index of labels.named) {
      const sat = catalog.sats[index];
      const at = sat && sat !== selected && cloud.visible[index] ? where(index) : null;
      if (at) out.push({ text: sat.name, at });
    }
    out.push({ text: 'Sun', at: globe.sunDirection, far: true });
    for (const body of sky.bodies) {
      if (body.name === 'Moon') out.push({ text: 'Moon', at: body.direction.clone().multiplyScalar(MOON_DISTANCE), radius: 1.737 });
      else out.push({ text: body.name, at: body.direction, far: true });
    }
    if (store.settings.constellations && store.settings.stars) {
      for (const figure of sky.constellations) out.push({ text: figure.name, at: figure.direction, far: true, faint: true });
    }
    return out;
  },
  setPace: (drift, hold) => {
    rig.driftScale = drift;
    places.setDriftScale(drift);
    cinema.pace = spaceTour.pace = hold;
  },
  autoplaying: () => cinema.isPlaying || spaceTour.isPlaying,
  where: () => {
    const q = new URLSearchParams();
    places.linkParams(q);
    return q.toString();
  },
  goWhere: async (where) => {
    const q = new URLSearchParams(where);
    const place = q.get('place');
    const here = new URLSearchParams();
    places.linkParams(here);
    // The far view of the Earth is the tracker's own world: without a craft to look at there, the tracker will do.
    const tracker = !place || (place === 'earth' && !q.has('craft'));
    if (tracker) {
      if (places.elsewhere) await places.visit('earth');
      return true;
    }
    if (q.has('craft') || here.get('place') === place) return places.applyLink(q); // a craft, or a change within this scene
    if (place === 'system') await places.visitSystem();
    else if (place in BODIES) await places.visit(place as keyof typeof BODIES);
    else return false;
    return true;
  },
  ground: () => {
    if (fp.mode !== 'ground' || places.away) return null;
    // The camera stands at the ground station, so the vertical there is its direction from the Earth's centre.
    return { up: kit.camera.position.clone().normalize(), front: new THREE.Vector3(0, 0, -1).applyQuaternion(kit.camera.quaternion) };
  },
  shareTextures: () => sky.shareable(),
  onRendered: (run, covers = false) => {
    kit.afterRender = run;
    kit.covered = !!run && covers;
  },

  onFrame: (run) => void frameHooks.push(run),
  // A hook registered after the fact (the feature modules load in parallel with start-up and may
  // arrive after the catalogue) is told the current state at once, as if it had been there.
  onSelect: (run) => {
    selectHooks.push(run);
    if (selected) run(selected);
  },
  onCatalog: (run) => {
    catalogHooks.push(run);
    if (catalog) run(catalog, null);
  },
  onFacts: (run) => {
    factsHooks.push(run);
    if (facts.size > 0) run(facts);
  },
  onSettings: (run) => void settingsHooks.push(run),
  onEncounter: (run) => {
    encounterHooks.push(run);
    if (encPanel.isOpen && encPanel.encounter) run(encPanel.encounter);
  },
  onHome: (run) => void homeHooks.push(run),
  onEscape: (run) => void escapeHooks.push(run),
  onSkyView: (run) => void skyHooks.push(run),
  useMyLocation,
};

app.addSearch((query) => places.search(query));
// The search field asks the catalogue, the keyword index and every source in `searchProviders`.
const search = new Search(app, searchProviders);

// One line per module. They are NOT in the first file the page loads: each is fetched in
// parallel as soon as this script runs (so the globe has less to parse before it can appear),
// and all are installed together, in this order, the moment they have arrived — long before
// the visitor can reach any of them (the home page or the loading screen is still up). Hooks
// registered late are told the current catalogue, facts and selection (see `onCatalog`). A
// module that fails to load or to set itself up is reported and skipped: an optional extra
// must never stop the tracker from starting.
type Installer = (app: App) => void;
const FEATURES: [name: string, load: () => Promise<Installer>][] = [
  ['radio', () => import('./features/radio.ts').then((m) => m.installRadio)],
  ['changes', () => import('./features/changes.ts').then((m) => m.installChanges)],
  ['weather', () => import('./features/weather.ts').then((m) => m.installWeather)],
  ['launches', () => import('./features/launches.ts').then((m) => m.installLaunches)],
  ['tonight', () => import('./features/tonight.ts').then((m) => m.installTonight)],
  ['report', () => import('./features/report.ts').then((m) => m.installReport)],
  ['growth', () => import('./features/growth.ts').then((m) => m.installGrowth)],
  ['commands', () => import('./features/commands.ts').then((m) => m.installCommands)],
  ['flybys', () => import('./features/flybys.ts').then((m) => m.installFlybys)],
  ['fireballs', () => import('./features/fireballs.ts').then((m) => m.installFireballs)],
  ['showers', () => import('./features/showers.ts').then((m) => m.installShowers)],
  ['dsn', () => import('./features/dsn.ts').then((m) => m.installDsn)],
  ['bell', () => import('./features/bell.ts').then((m) => m.installBell)],
  ['ascent', () => import('./features/ascent.ts').then((m) => m.installAscent)],
  ['launchWindows', () => import('./features/launchWindows.ts').then((m) => m.installLaunchWindows)],
  ['dome', () => import('./features/dome.ts').then((m) => m.installDome)],
  ['skyPaths', () => import('./features/skyPaths.ts').then((m) => m.installSkyPaths)],
];
// A dome display (`#display`: only the dome's picture, following an operator elsewhere) loads the
// dome and what draws in the picture it shows (launch climbs, the sky view's satellite paths),
// and none of the lists and panels or the services they ask (Launch Library, DSN, NOAA…). The
// link carries only the place, selection, settings, clock and camera, none of which needs them.
const DISPLAY_FEATURES = new Set(['ascent', 'dome', 'skyPaths']);
const DOME_DISPLAY = isDomeDisplay();
const featuresHere = DOME_DISPLAY ? FEATURES.filter(([name]) => DISPLAY_FEATURES.has(name)) : FEATURES;
void Promise.all(featuresHere.map(([, load]) => load().catch((error: unknown) => {
  console.error('A feature module failed to load', error);
  return null;
}))).then((installers) => {
  for (const install of installers) {
    if (!install) continue;
    try {
      install(app);
    } catch (error) {
      console.error('A feature module failed to start', error);
    }
  }
});

// ---------------------------------------------------------------- a tab left open: newer data from our own site
//
// The site publishes fresh data every few hours, but a page only reads it when it loads: a tab
// opened yesterday showed yesterday's orbits. Now and then (data/freshness.ts: at most every
// 30 minutes, only while the tab is visible, and only ever from this site's own address) the
// page asks whether a data file has changed and takes the newer copy. The radio records and
// the orbit-change list look after themselves in their own modules; the catalogue and the
// deep-space data are handed over here.
//
// (Everything this needs is in this one block, its two imports included, so that it can be
// read, moved or removed as a piece.)

import { startFreshness, watchData } from './data/freshness.ts';
import { onDeepRefresh, refreshDeep } from './space/deep.ts';

/**
 * Is this a moment when the whole catalogue can be replaced without the visitor losing what
 * they are doing? Replacing it rebuilds every object, so anything that is a list of THIS
 * catalogue's objects would be emptied under them. Until it is, the newer data simply waits.
 */
function quietForNewData(): boolean {
  return app.ready() // not behind the home page or the loading screen
    && !places.elsewhere // looking at the Earth, not at another world or the solar system
    && !encPanel.isOpen && replay === null // no close approach on screen or being replayed
    && fp.mode === 'off' && !cinema.isPlaying && !cinema.isRecording && !tour.isRunning
    && constMembers.length === 0 // a constellation on show
    && !monitorOpen() // the monitor's lists, or a "coming hours" scan being read
    && !document.querySelector('.overlay:not(.is-hidden)'); // an open page (the contact timeline works from these objects)
}

/**
 * Put a newer download of the catalogue to use: the same path as "Download current elements"
 * (rebuildCatalog), but leaving the visitor where they are. The selected object stays
 * selected, found again by its catalogue number: the inspector stays open on the tab it was
 * on, and the camera never lets go, because what it follows is this object's computed
 * position, which carries straight on from the new elements. (select() is not used for that:
 * it would fly the camera in again, reset the sheet on a phone and buzz.)
 */
function takeNewerSnapshot(snapshot: Snapshot): void {
  const keep = selected?.noradId ?? null;
  const following = rig.follow;
  selected = null; // so that applyCatalog does not deselect; put back below
  baseSnapshot = snapshot;
  baseLive = false;
  rebuildCatalog();
  const again = keep === null ? null : catalog?.byNorad.get(keep) ?? null;
  if (again) {
    selected = again;
    selectedRec = makeSatrec(again);
    orbit.setSatellite(again);
    track.setSatellite(selectedRec, again.periodMin);
    lastTraceAt = -Infinity;
    refreshSelected();
    inspector.show(again, facts.get(again.noradId), following);
    inspector.setStarred(watch.has(again));
    for (const run of selectHooks) run(again); // the feature modules hold the object too
  } else if (keep !== null) {
    select(null); // it is no longer in the data (it has come down): put the selection away properly
  }
}

/** A newer download that arrived at a bad moment (see quietForNewData), kept for the next good one. */
let heldSnapshot: Snapshot | null = null;

watchData('./data/satellites.json', {
  when: quietForNewData,
  reload: async () => {
    heldSnapshot ??= await loadSnapshot(true);
    const snapshot = heldSnapshot;
    // Newer than what is on screen? (Not if the visitor has downloaded current elements themselves since.)
    if (!baseSnapshot || !(Date.parse(snapshot.fetchedAt) > Date.parse(baseSnapshot.fetchedAt))) {
      heldSnapshot = null;
      return 'same';
    }
    if (!quietForNewData()) return 'later'; // something was opened while it was downloading
    heldSnapshot = null;
    takeNewerSnapshot(snapshot); // updates the "Elements from" readout too (updateDataNote)
    return 'changed';
  },
});

// Spacecraft beyond Earth orbit, the fly-bys and the fireballs: no moment is a bad one, and
// there is nothing to announce (positions move by a hair; the lists redraw themselves).
onDeepRefresh((deep) => places.refreshData(deep));
watchData('data/deep.json', {
  reload: async () => {
    await refreshDeep();
    return 'same';
  },
});

startFreshness(() => toast('Newer tracking data loaded'));

// ---------------------------------------------------------------- start

/** Let the page draw a frame before the next piece of work, so that loading never holds the picture for long. */
const nextFrame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));
/** How far the camera stands from the Earth while the globe is the home page's picture: closer than the whole-Earth view. */
const heroDistance = (): number => (window.innerWidth <= 860 ? 25 : 17.5);

/**
 * Start-up. What it waits for, in the order things arrive on an ordinary connection:
 *
 *   the day map and the water mask (~2 MB)      → there is a globe to draw (`globeReady`)
 *   the catalogue (~1.2 MB compressed), SGP4    → the objects are on it
 *   night lights, terrain, clouds (~6 MB)       → fade in whenever they arrive (render/globe.ts)
 *
 * From the home page the globe becomes that page's picture at the FIRST of these, not the
 * last: the loading screen is set aside, the page's backdrop fades, and everything else
 * arrives behind the page while the visitor reads it. If they go in before the objects are
 * ready, the loading screen (the rocket) comes back with its real progress until they are.
 * Opened straight into the tracker (a share link, or the home page switched off) nothing has
 * changed: the loading screen stays up until every texture and the first positions are in.
 *
 * The `apsis:` marks are for measuring a start-up: performance.getEntriesByType('mark').
 */
async function boot(): Promise<void> {
  performance.mark('apsis:boot');
  requestAnimationFrame(frame);
  loadRegions();
  void loadFacts().then((loaded) => {
    facts = loaded;
    updateDataNote();
    for (const run of factsHooks) run(loaded);
  });

  const fromHomePage = landing.showing;
  let loaded = false;
  // The launch screen opens a visit to the home page (html.intro): it lifts off once the globe
  // and the catalogue are in (or after 7 s on a slow connection, the rest then loading behind the
  // page), and never before 1.6 s from the start, so it reads as an opening and not a flicker.
  let markLoaded = (): void => undefined;
  const loadedSignal = new Promise<void>((resolve) => (markLoaded = resolve));
  let introOn = fromHomePage && document.documentElement.classList.contains('intro');
  const intro = introOn
    ? (async () => {
        await Promise.race([Promise.all([globeReady, loadedSignal]), new Promise((resolve) => setTimeout(resolve, 7000))]);
        const left = 1600 - performance.now();
        if (left > 0) await new Promise((resolve) => setTimeout(resolve, left));
        await loading.introLiftoff(loaded);
        introOn = false;
      })()
    : Promise.resolve();
  if (!fromHomePage) document.documentElement.classList.remove('intro');
  if (fromHomePage) {
    void globeReady.then(() => {
      performance.mark('apsis:globe');
      if (loaded || !landing.showing) return; // everything beat the globe, or the visitor has already gone in
      if (!introOn) loading.setAside(true); // (during the opening launch the screen is the picture; it steps aside itself)
      kit.camera.position.copy(homeView()).setLength(heroDistance());
      landing.goLive();
    });
    // Gone in early: the loading screen takes over until the rest is ready.
    void landing.entered.then(() => {
      if (!loaded) loading.setAside(false);
    });
  }

  try {
    loading.progress(0.1, 'Reading orbital elements');
    baseSnapshot = await loadSnapshot().finally(snapshotIn); // (the heavier textures were waiting for this download)
    performance.mark('apsis:snapshot');
    await nextFrame();
    const first = buildCatalog(baseSnapshot);
    loading.countTo(first.sats.length);
    loading.progress(0.4, 'Propagating orbits with SGP4');
    await nextFrame();
    const positionsReady = new Promise<void>((resolve) => (firstSnapshot = resolve));
    applyCatalog(first);
    await Promise.all([fromHomePage ? globeReady : texturesReady, positionsReady]);
    loaded = true;
    markLoaded();
    performance.mark('apsis:loaded');
    landing.ready(first.sats.length);
    if (!DOME_DISPLAY) warmLater(); // the share window's QR library and the contact timeline: never on a dome display
    startGlobeIcons(); // the worlds' icons for the grids, held back until now (ui/globeIcon.ts)
    places.started(); // the solar system is built out of sight from here on
    const home = homeView();
    // Still on the home page: the tracker is that page's picture, the globe held a little
    // closer than the normal whole-Earth view, until the visitor comes in.
    const waited = landing.showing;
    if (waited) {
      await intro; // the opening launch lifts off first, if it is still up
      loading.skip();
      if (!landing.isLive) kit.camera.position.copy(home).setLength(heroDistance());
      landing.goLive();
      // No loading screen to work behind: the 3D models and the close-up ground are made
      // ready in quiet moments instead, so that scrolling the page stays smooth.
      prewarmInIdle(kit.renderer, kit.scene, kit.camera, tiles, () => landing.quiet);
      await landing.entered;
    } else {
      // Build the 3D models and compile their shaders now, behind the loading screen, so the
      // first click on a satellite (and every autopilot scene change) does not stutter.
      prewarmModels(kit.renderer, kit.scene, kit.camera);
      tiles.prewarm(kit.renderer, kit.scene, kit.camera);
      await loading.finish();
      landing.goLive(); // so "About" later shows the globe behind the page too
    }

    // Running normally: forget any earlier graphics resets so the reload guard starts fresh.
    setTimeout(() => {
      try {
        sessionStorage.removeItem('apsis.reloads');
      } catch { /* no storage */ }
    }, 20000);
    $('hud').classList.remove('hud-hidden');
    refreshLocationIfAllowed();
    if (!waited) kit.camera.position.copy(home);
    if (applyLink()) {
      // Opened from a share link: go straight to what it describes.
      setTimeout(() => (watchdogArmed = true), 4000);
    } else {
      // Intro, then the tour for first-time visitors. Straight from the loading screen it is a
      // swoop in from deep space; from the home page the globe is already on screen, so the
      // camera simply eases back from there to the whole-Earth view.
      if (waited) {
        rig.flyToView(kit.camera.position.clone().normalize().multiplyScalar(home.length()), ORIGIN.clone(), 2.8);
      } else {
        kit.camera.position.applyAxisAngle(UP, -1.1).setLength(390);
        rig.flyToView(home, ORIGIN.clone(), 4.5);
      }
      setTimeout(() => {
        watchdogArmed = true;
        if (!Tour.seen()) tour.start();
        // Once the tour is out of the way, ask (once) whether to show the visitor's location.
        const waiting = setInterval(() => {
          if (tour.isRunning) return;
          clearInterval(waiting);
          setTimeout(askForLocation, 1200);
        }, 500);
      }, 5200);
    }
  } catch (error) {
    loading.fail(error instanceof Error ? error.message : String(error));
    landing.status('The tracker could not load. Open it to see why.');
    // The rest of the site still works: its icons and the solar system were only waiting for this.
    startGlobeIcons();
    places.started();
  }
}

void boot();

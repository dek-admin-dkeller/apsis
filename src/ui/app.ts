/**
 * The App interface: what a feature module is allowed to know about the rest of the program.
 *
 * `src/main.ts` creates the scene, the simulation and the core panels, and has grown large.
 * Features added later (radio details, orbit changes, launches, typed commands …) do not
 * reach into it. Each lives in its own file under `src/features/`, exports one function
 * `install(app: App)`, and does everything through this interface: it reads state through the
 * getters, asks for things through the actions, and is told about changes through the `on…`
 * hooks. `main.ts` builds the one object that implements it (search for `const app: App`) and
 * calls every installer once, after everything else exists.
 *
 * Rules for a feature module:
 *   - never import `main.ts`; import data and render helpers directly if needed;
 *   - draw its interface inside the empty element reserved for it in index.html (ids listed
 *     where each module is installed) and bring its own stylesheet;
 *   - keep per-frame work tiny and skip it while `frame.uiHidden` is true unless it draws in 3D.
 */

import type * as THREE from 'three';
import type { FreshLaunch } from '../data/fresh.ts';
import type { DomeLabel, DomePicture } from '../render/dome.ts';
import type { BodyId } from '../space/types.ts';
import type { Catalog } from '../data/catalog.ts';
import type { Observer } from '../data/ephemeris.ts';
import type { CatalogFacts } from '../data/satcat.ts';
import type { Satellite } from '../data/types.ts';
import type { Encounter } from './encounterPanel.ts';
import type { Settings } from './settings.ts';

export type Vec3 = { x: number; y: number; z: number };

/** What a filter is called, and how to undo it (see App.setFilter). */
export interface FilterAbout {
  label: string;
  clear: () => void;
}

export interface FrameInfo {
  timeMs: number; // simulated time, Unix ms
  realSeconds: number; // seconds this page has been running (for animation)
  dt: number; // seconds since the previous frame, capped at 0.1
  uiHidden: boolean; // the interface is hidden (H key, autopilot): skip panel-only work
}

/** Things that can be switched on or off (or just opened) by name. */
export type Toggle = 'monitor' | 'cells' | 'autopilot' | 'sky' | 'ride' | 'fullscreen' | 'howto' | 'keys' | 'share'
  // the menu rows that are buttons rather than sections (Tools and Help): toggle() presses the row itself
  | 'picture' | 'record' | 'contacts' | 'catalogue' | 'tour' | 'about' | 'homepage';
export type ViewName = 'home' | 'earth' | 'leo' | 'geo' | 'moon';
/**
 * The menus of the sidebar, by the name on each one's button in the rail (`data-panel`). 'objects'
 * is Explore; `live` has a column button only on a phone (a computer reaches it from the bell's
 * popup); `more` and `place` are sheets only a phone has (More in its tab bar; the place pill's
 * views and worlds). The planetarium dome and the close-approach monitor are sections of Tools
 * (1.0.4: they were menus of their own, 'dome' and 'conj'): open them with `openSection`.
 */
export type PanelName = 'objects' | 'live' | 'tools' | 'layers' | 'settings' | 'help' | 'more' | 'place';
/** The sections of the menus, by the name each carries in index.html (`data-section`). */
export type SectionName =
  | 'watchlist' | 'notable' | 'type' | 'orbit' | 'appearance' // Explore, at the Earth
  | 'tonight' | 'launches' | 'changes' | 'newest' | 'trains' | 'lowest' // Live
  | 'flybys' | 'fireballs' | 'showers' | 'dsn' // Live, beyond Earth orbit
  | 'dome' | 'monitor' | 'constellations' | 'growth' | 'windows' | 'designer'; // Tools

/**
 * One line the search field can offer. Anything may add its own (see App.addSearch): the
 * catalogue, cities, actions, and the bodies and spacecraft beyond Earth orbit.
 */
export interface SearchHit {
  /** The main text: 'James Webb Space Telescope'. */
  title: string;
  /** Quiet text beside it saying what kind of thing this is: 'Space telescope', 'Planet'. */
  note?: string;
  /** The heading it is listed under: 'Objects', 'Places', 'Beyond Earth orbit', 'Actions' … */
  group: string;
  /** How well it matches, 0…1 (1 = the name exactly); orders hits that come from different sources. */
  score: number;
  /** What choosing it does. */
  run(): void;
}
/** Given what has been typed (trimmed, as typed), the hits a source has for it, best first. */
export type SearchProvider = (query: string) => SearchHit[];

export interface ShareLink {
  add(q: URLSearchParams): boolean;
  apply(q: URLSearchParams): boolean;
}

export interface ModelUser {
  count(kind: string): number;
  show(kind: string): boolean;
  /** The catalogue's button for such a kind: "Preview its next launch". */
  label: string;
}

export interface App {
  // ---- what is loaded, selected and open -------------------------------------------------
  /** The catalogue in use (null only for the first moments after start-up). */
  catalog(): Catalog | null;
  /** Owner, launch date, type and radar size per NORAD id (empty until public/data/satcat.json has loaded). */
  facts(): Map<number, CatalogFacts>;
  selected(): Satellite | null;
  /** The close approach on screen, if one is open. */
  encounter(): Encounter | null;
  /** The monitor's alert distance, km. */
  alertKm(): number;

  // ---- time -------------------------------------------------------------------------------
  /** Simulated time, Unix ms. */
  time(): number;
  /** How fast simulated time runs (1 = real time, 0 = paused, negative = backwards). */
  speed(): number;
  /** Move the clock (keeps the current speed). */
  jumpTo(timeMs: number): void;
  /** Back to the present at normal speed. */
  jumpToNow(): void;
  setSpeed(multiplier: number): void;

  // ---- place and preferences --------------------------------------------------------------
  /** The ground station (the visitor's own position once they have allowed it). */
  observer(): Observer;
  /** Is the ground station the visitor's own position (they shared it, or typed their own)? */
  hasOwnLocation(): boolean;
  settings(): Settings;
  setSetting<K extends keyof Settings>(name: K, value: Settings[K]): void;

  // ---- actions ----------------------------------------------------------------------------
  /** Select an object (camera flies to it, the inspector opens) or deselect with null. */
  select(sat: Satellite | null): void;
  /** Objects whose name starts with or contains the query, or whose NORAD id matches. */
  search(query: string, limit?: number): Satellite[];
  /**
   * Leave the tracker to watch one asteroid of the fly-by list pass the Earth, on its real
   * path (the clock is moved to the pass). False if that asteroid's path is not known.
   */
  showFlyby(name: string): boolean;
  /** Go and look at a craft beyond Earth orbit, named by its Deep Space Network code ('JNO'). False if none has that code. */
  showDeepCraft(dsnCode: string): boolean;
  /**
   * A feature's part in share links: `add` writes its parameters when it is what is on screen
   * (true = it did, and the default `sat`/`cam` are left out); `apply` restores them from a
   * link (true = it handled it). A link that arrives before the feature is installed is kept
   * and offered to it when it registers.
   */
  addShareLink(link: ShareLink): void;
  /**
   * A feature that can show a model's kind in use (the launch climbs show rockets): the
   * catalogue of models offers its button for a kind when `count` says there is one to show.
   */
  addModelUser(user: ModelUser): void;
  /** Go to a world (its place; the Earth is the tracker), as a click on it would. */
  goWorld(body: BodyId): void;
  /** Back to the Earth's tracker (a journey, if the visitor is elsewhere); resolves once there. */
  goEarth(): Promise<void>;
  /** Offer more things in the search field (bodies, spacecraft beyond Earth orbit …). */
  addSearch(provider: SearchProvider): void;
  /** Put the cursor in the search field, optionally with `text` already typed in it (the list then shows what it finds). */
  focusSearch(text?: string): void;
  /**
   * Fly to look straight down at a place from `altitudeKm` up (default 2,500), or, with `look`,
   * from above that place towards another point (a height in km above the ground there): a view
   * from the side, for something that happens in the air.
   */
  flyToGround(latDeg: number, lonDeg: number, altitudeKm?: number, look?: { latDeg: number; lonDeg: number; altitudeKm?: number }): void;
  /**
   * Keep the camera on a moving point (scene units), `distance` scene units away, as it does
   * for a selected satellite; null lets go. (Used for a rocket on its estimated climb.)
   */
  follow(focus: (() => THREE.Vector3 | null) | null, distance?: number): void;
  /**
   * A feature's own card in the right dock (#launch-card) opened (true) or closed: opening it
   * closes a satellite's card and a close approach (one card at a time, as everywhere), and on a
   * phone it is a sheet like theirs (normal height, the view makes room for it).
   */
  sideCard(open: boolean): void;
  /**
   * A tap or click on the globe (not a drag), in the tracker, before it selects the satellite
   * under it: return true to take it (features/ascent.ts: a click on a rocket opens its card).
   * Never stop the pointer events themselves: the camera controls listen for the release on the
   * document, and a swallowed pointerup left them dragging the view with the button up.
   */
  onCanvasTap(run: (x: number, y: number) => boolean): void;
  /** The visitor is somewhere other than the Earth's tracker (another world, the solar system). */
  away(): boolean;
  /** Launches of the last three days found in the catalogue (data/fresh.ts), newest first. */
  freshLaunches(): FreshLaunch[];
  /** Light up one launch's objects (indices) and select the first. */
  showLaunchGroup(members: number[]): void;
  view(which: ViewName): void;
  /** Open one of the sidebar's menus (or close it with null). */
  openPanel(name: PanelName | null): void;
  /** Open a section in whichever menu holds it (an Earth-only one, asked for away from the Earth, goes there first). */
  openSection(name: SectionName): void;
  /** Switch something on or off; without `on`, flip it (or simply open it). */
  toggle(what: Toggle, on?: boolean): void;
  /** A short message at the bottom of the screen. */
  toast(text: string): void;
  /** Is the tracker itself in front and ready for input? False while it is loading and while the home page covers it. */
  ready(): boolean;
  /**
   * Hide objects from the globe (and from screening). Every registered test must pass for an
   * object to be shown; register under a key of your own, and pass null to remove the test.
   * `about` names the filter in the banner that says something is hidden ("Telescopes",
   * "launched by 1990") and undoes it when the visitor presses "Show all" there.
   */
  setFilter(key: string, keep: ((sat: Satellite) => boolean) | null, about?: FilterAbout): void;

  // ---- drawing ----------------------------------------------------------------------------
  /** Where object `index` is drawn right now, km in the inertial frame. False if it has no position. */
  position(index: number, out: Vec3): boolean;
  /** Which objects the filters show: 1 = shown, per catalogue index (the screening's own flags: read them, never change them). */
  shownMask(): Uint8Array;
  /** The colour object `index`'s dot is drawn in (linear), into `out`. */
  dotColor(index: number, out: THREE.Color): void;
  /** Put a control in the first-person banner, before its way out (hide it yourself outside the view it is for). */
  addSkyControl(control: HTMLElement): void;
  /**
   * The turning Earth (radius 6.371 scene units). A child placed at
   * (R cosφ cosλ, R sinφ, −R cosφ sinλ) stays over latitude φ, longitude λ.
   */
  earth: THREE.Object3D;
  /** Parent for anything expressed in inertial kilometres (see "Coordinate frames" in CLAUDE.md). */
  eciGroup: THREE.Group;
  camera: THREE.PerspectiveCamera;

  // ---- a second output: the planetarium dome (features/dome.ts) -------------------------
  /** What the main view drew in its last frame (scene, camera, a scene dissolving in, bloom), to draw the same elsewhere. */
  picture(): DomePicture;
  /** In the sky view (standing at the ground station): the local vertical and the way the camera faces, world axes. Otherwise null. */
  ground(): { up: THREE.Vector3; front: THREE.Vector3 } | null;
  /** Make every texture drawable by a second WebGL renderer. Call once, before that renderer's first frame. */
  shareTextures(): void;
  /**
   * Run right after each frame is drawn (null to stop). One at a time: a second call replaces the
   * first. `covers`: what `run` draws hides the main view entirely, so the main view is not drawn.
   */
  onRendered(run: (() => void) | null, covers?: boolean): void;
  /** The names the scene on show would give, placed for a camera at `eye` (the dome draws them in its own picture). */
  domeLabels(eye: THREE.Vector3): DomeLabel[];
  /**
   * Pace the app for a dome: `drift` is the share of the usual idle turning (round the Earth, a
   * followed object, another world), `hold` how many times longer the autoplay stays on each scene.
   * (1, 1) puts everything back.
   */
  setPace(drift: number, hold: number): void;
  /** Is an autoplay running (the Earth's autopilot or the guided overview)? Its scenes change with a flight across the sky. */
  autoplaying(): boolean;
  /**
   * Where the visitor is, as a share link says it: '' in the tracker, else `place=mars`,
   * `place=system&at=jupiter`, `place=mars&craft=mro`. For the link between two computers.
   */
  where(): string;
  /**
   * Go where such a line says. A change of world is travelled (the scenes dissolve); a craft
   * to look at, or leaving one, simply appears. False if the line could not be followed.
   */
  goWhere(where: string): Promise<boolean>;

  // ---- being told about changes -----------------------------------------------------------
  onFrame(run: (frame: FrameInfo) => void): void;
  onSelect(run: (sat: Satellite | null) => void): void;
  /** A catalogue was loaded or replaced (start-up, "Download current elements", a designed satellite). */
  onCatalog(run: (next: Catalog, previous: Catalog | null) => void): void;
  onFacts(run: (facts: Map<number, CatalogFacts>) => void): void;
  onSettings(run: (settings: Settings, changed: keyof Settings | null) => void): void;
  onEncounter(run: (encounter: Encounter | null) => void): void;
  /** The logo (or `0`) was pressed: everything is being put back the way it started. Undo what you changed. */
  onHome(run: () => void): void;
  /**
   * Escape was pressed in the tracker with no overlay open. Return true if you closed something
   * of yours (the key is then spent); the tracker goes on to its own panels, and finally out to
   * the solar system, only when every handler returns false.
   */
  onEscape(run: () => boolean): void;
  /** The phone's full-screen sky view opened (true) or closed (false). */
  onSkyView(run: (open: boolean) => void): void;
  /**
   * Make sure the ground station is the visitor's own place, asking the browser for their
   * position if it is still the built-in example. Call it from the visitor's own click.
   * Resolves false if the browser cannot say or they declined.
   */
  useMyLocation(): Promise<boolean>;
}

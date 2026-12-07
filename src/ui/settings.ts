/**
 * Settings: what is drawn, how it looks, and where the ground station is. Every control
 * anywhere in the page that carries a `data-setting` attribute edits the setting of that
 * name, so this file wires them all up generically (several controls may share one
 * setting — the Layers panel and the inspector both toggle the orbit path). Choices are
 * remembered in localStorage.
 */

import type { CabinKind } from '../render/cabins/cabinPass.ts';
import type { ColorMode } from '../render/satellites.ts';
import type { Quality } from '../render/scene.ts';
import { $, type ClockZone, type Units } from './dom.ts';
import type { LabelMode } from './labels.ts';

export interface Settings {
  colorMode: ColorMode;
  labels: LabelMode;
  pointSize: number;
  glow: number;
  // selected object
  orbitPath: boolean;
  groundTrack: boolean;
  footprint: boolean;
  model: boolean;
  // away from the tracker (the solar system and other worlds; ui/places.ts)
  spaceOrbits: boolean; // the paths of planets and moons
  spaceCraftOrbits: boolean; // the paths of spacecraft (a separate switch: the owner wanted the planets' orbits without every craft's)
  spaceNames: boolean; // names over the picture
  spaceCraft: boolean; // spacecraft at all
  spaceMoons: boolean; // moons, round their planets on the solar system and round the world being visited
  enlargeBodies: boolean; // on the solar system: bodies drawn many times their size, "not to scale" (space/mapScale.ts); off = true scale
  planetPictures: boolean; // a body too small to see is marked by a tiny lit picture of it; off: by a plain dot in its colour (the owner asked for both, 6 Dec 2026)
  spaceAllCraft: boolean; // on the solar system: name every craft, not only the well-known ones
  landingSites: boolean; // historic landing sites on the ground
  roverPaths: boolean; // where the rovers have driven (public/data/rovers.json), drawn once the camera is close
  autoOrbit: boolean;
  // Earth
  earthDrift: boolean;
  siteMarker: boolean;
  aurora: boolean;
  newLaunches: boolean;
  liveLaunches: boolean; // rockets climbing now, on their estimated paths (features/ascent.ts); off: only launches chosen to watch // mark what was launched in the last three days (data/fresh.ts)
  clouds: boolean;
  sharpGround: boolean; // stream detailed imagery when zoomed in
  guessUnseen: boolean; // fill the never-photographed parts of a few worlds with an educated guess (worker/unseen.worker.ts)
  atmosphere: boolean;
  borders: boolean;
  countryNames: boolean; // country names on the globe (render/countryLabels.ts)
  graticule: boolean;
  terminator: boolean;
  // sky
  stars: boolean;
  constellations: boolean;
  boundaries: boolean; // the IAU's constellation boundaries (render/sky.ts)
  planets: boolean;
  skyLabels: boolean;
  skyPaths: boolean; // in the sky view: a streak behind every satellite above the horizon, and the selected one's whole pass (features/skyPaths.ts)
  // units and interface
  units: Units; // kilometres or miles, for every distance and speed shown
  clockZone: ClockZone; // times shown in the browser's local time or in UTC
  /**
   * Which defaults this save was made under. 2 = local time is the default clock (it was UTC:
   * visitors read the time in the corner as their own and found it "off" by their zone).
   */
  defaults: number;
  hoverCard: boolean; // the small card that appears when pointing at an object
  uiSize: UiSize; // the size of the interface on a computer, in per cent (the picture is not affected): menu.css, readChrome() in main.ts
  cabin: CabinKind; // what a ride-along looks out of: nothing in the way, the Cupola, a flight deck (render/firstPerson.ts)
  landing: boolean; // the welcome page shown when the site opens
  // rendering
  glass: boolean;
  quietUi: boolean; // bars fade back when no panel is open and the pointer is elsewhere
  quality: 'auto' | Quality;
  // ground station
  siteName: string;
  siteLat: number;
  siteLon: number;
}

const DEFAULTS: Settings = {
  colorMode: 'category',
  labels: 'nearby',
  pointSize: 1,
  glow: 0.6,
  orbitPath: true,
  groundTrack: true,
  footprint: true,
  model: true,
  spaceOrbits: true,
  spaceCraftOrbits: true,
  spaceNames: true,
  spaceCraft: true,
  spaceMoons: true,
  enlargeBodies: false,
  planetPictures: true,
  spaceAllCraft: false,
  landingSites: true,
  roverPaths: true,
  autoOrbit: true,
  earthDrift: true,
  siteMarker: true,
  aurora: false,
  newLaunches: true,
  liveLaunches: true,
  clouds: true,
  sharpGround: true,
  guessUnseen: true,
  atmosphere: true,
  borders: false,
  countryNames: false,
  graticule: false,
  terminator: false,
  stars: true,
  constellations: true,
  boundaries: false,
  planets: true,
  skyLabels: true,
  skyPaths: false,
  units: 'metric',
  clockZone: 'local',
  defaults: 2,
  hoverCard: true,
  uiSize: '100',
  cabin: 'cupola',
  landing: true,
  glass: true,
  quietUi: true,
  quality: 'auto',
  siteName: 'High Point, NC',
  siteLat: 35.97,
  siteLon: -79.99,
};
const STORAGE_KEY = 'orbithash.settings.v2';

/** The ground station used until the visitor sets their own (so a module can say "this is only an example place"). */
export const DEFAULT_SITE = { name: DEFAULTS.siteName, latDeg: DEFAULTS.siteLat, lonDeg: DEFAULTS.siteLon };

/** The interface sizes offered in Settings → Display, in per cent: the buttons' `data-value`s. */
export const UI_SIZES = ['90', '100', '115', '130'] as const;
export type UiSize = (typeof UI_SIZES)[number];

export class SettingsStore {
  readonly settings: Settings;
  private readonly apply: (settings: Settings, changed: keyof Settings | null) => void;
  private readonly groups = [...document.querySelectorAll<HTMLElement>('.segmented[data-setting], .color-modes[data-setting]')];
  private readonly inputs = [...document.querySelectorAll<HTMLInputElement>('input[data-setting]')];

  /** `apply` is called once at start-up (changed = null) and again after every change. */
  constructor(apply: (settings: Settings, changed: keyof Settings | null) => void) {
    this.apply = apply;
    let saved: Partial<Settings> = {};
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Settings>;
    } catch { /* corrupted or unavailable storage → defaults */ }
    // A save from before local time became the default holds 'utc' whether or not the visitor
    // ever chose it (every setting is saved, chosen or not). Move those to local time once;
    // choosing UTC afterwards sticks, because the save then carries `defaults: 2`.
    if (saved.defaults === undefined) delete saved.clockZone;
    // The cabin was the dome page's choice until 1.0.4 ("Looking out of", kept with the dome's
    // calibration): the first time, take it from there so a planetarium keeps what it had.
    if (saved.cabin === undefined) {
      try {
        const inside = (JSON.parse(localStorage.getItem('apsis.dome') ?? '{}') as { inside?: string }).inside;
        if (inside === 'none') saved.cabin = 'open';
        else if (inside === 'deck') saved.cabin = 'deck';
      } catch { /* nothing to take over */ }
    }
    if (saved.cabin !== 'open' && saved.cabin !== 'cupola' && saved.cabin !== 'deck') delete saved.cabin;
    if (!UI_SIZES.includes(saved.uiSize as UiSize)) delete saved.uiSize;
    this.settings = { ...DEFAULTS, ...saved, defaults: DEFAULTS.defaults };

    for (const group of this.groups) {
      for (const button of group.querySelectorAll('button')) {
        button.addEventListener('click', () => this.set(group.dataset.setting as keyof Settings, button.dataset.value!));
      }
    }
    for (const input of this.inputs) {
      const key = input.dataset.setting as keyof Settings;
      if (input.type === 'checkbox') input.addEventListener('change', () => this.set(key, input.checked));
      else if (input.type === 'range') input.addEventListener('input', () => this.set(key, Number(input.value)));
      else if (input.type === 'number') {
        input.addEventListener('change', () => {
          const value = Math.min(Number(input.max), Math.max(Number(input.min), Number(input.value)));
          this.set(key, Number.isFinite(value) ? value : (DEFAULTS[key] as number));
        });
      } else input.addEventListener('change', () => this.set(key, input.value.trim()));
      if (input.type !== 'checkbox' && input.type !== 'range') {
        input.addEventListener('keydown', (event) => event.stopPropagation()); // typing must not trigger shortcuts
      }
    }
    $('display-reset').addEventListener('click', () => {
      Object.assign(this.settings, DEFAULTS);
      this.changed(null);
    });
    this.changed(null);
  }

  set(key: keyof Settings, value: string | number | boolean): void {
    (this.settings as unknown as Record<string, unknown>)[key] = value;
    this.changed(key);
  }

  /** Reflect the settings in every control, save them, and apply them to the scene. */
  private changed(key: keyof Settings | null): void {
    const s = this.settings as unknown as Record<string, string | number | boolean>;
    for (const group of this.groups) {
      for (const button of group.querySelectorAll('button')) {
        button.classList.toggle('is-on', button.dataset.value === s[group.dataset.setting!]);
        if (group.classList.contains('color-modes')) button.setAttribute('aria-pressed', String(button.dataset.value === s[group.dataset.setting!]));
      }
    }
    for (const input of this.inputs) {
      if (input.type === 'checkbox') input.checked = Boolean(s[input.dataset.setting!]);
      else if (document.activeElement !== input || key === null) input.value = String(s[input.dataset.setting!]);
    }
    $('size-label').textContent = `${Math.round(this.settings.pointSize * 100)}%`;
    $('glow-label').textContent = this.settings.glow < 0.02 ? 'off' : `${Math.round(this.settings.glow * 100)}%`;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
    } catch { /* private mode: settings simply are not remembered */ }
    this.apply(this.settings, key);
  }

  setFps(fps: number, quality: Quality): void {
    $('fps-label').textContent = `${Math.round(fps)} fps, ${quality}`;
    $('sb-fps').textContent = `${Math.round(fps)} fps`;
  }
}

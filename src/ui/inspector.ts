/**
 * The inspector: everything known about the selected object, in four tabs.
 *
 *   Live     the picture, three large figures (altitude, speed, period), sunlight and what it is
 *            over, the ground track, the view from the ground station (range, where in the sky,
 *            the next pass), who is aboard, the radio, then the controls (camera, what is drawn)
 *   Orbit    the orbit drawn to scale, the orbital elements, speed and sunlight charts
 *   Passes   when it next crosses the sky of the ground station, with a sky chart
 *   Facts    catalogue facts (owner, launch, size), a Wikipedia summary, the raw record
 *            (the tab was "Record" until 1.0.3; its data-tab value still is)
 *
 * The header (what it is, the name, the status line) and the tabs stay put; each tab scrolls
 * under them (ui/card.css). At the foot of every tab there is a link to Wikipedia: the object's
 * article when one is known or found (data/wiki.ts), otherwise Wikipedia's search for its name.
 *
 * All numbers come from SGP4 run for this one object on the main thread (data/ephemeris.ts).
 */

import { eciToGeodetic, gstime, type SatRec } from 'satellite.js';
import { describe, KIND_LABEL } from '../data/describe.ts';
import { operatorLogoAsync } from '../data/operators.ts';
import {
  compass, findPasses, isSunlit, lookAngles, makeSatrec, orbitSeries, stateAt, sunDirection, wrapLon,
  type Look, type Observer, type OrbitSeries, type Pass,
} from '../data/ephemeris.ts';
import { regionName } from '../data/regions.ts';
import { ownerName, siteName, sizeClass, statusLabel, typeLabel, type CatalogFacts } from '../data/satcat.ts';
import type { Satellite } from '../data/types.ts';
import { loadCrew } from '../data/crew.ts';
import { displayName, nameParts } from '../data/names.ts';
import { articleFor, plainName, wikiGuess, wikiSearchUrl, wikiSummary, wikiUrl, type WikiSummary } from '../data/wiki.ts';
import { ModelPreview } from '../render/satModels.ts';
import { drawGroundMap, drawLineChart, drawOrbitShape, drawPolar, drawSunStrip } from './charts.ts';
import { $, fmt, fmtKm, fmtKmS, fmtPerHour, getClockZone, getUnits, type Units } from './dom.ts';

const EARTH_RADIUS_KM = 6371;
const DEG = 180 / Math.PI;
const SAMPLES_PER_ORBIT = 120;
/** Real milliseconds between two searches for passes while the clock keeps leaving the list (rewind, a fast clock). */
const PASS_REST_MS = 3000;
type Tab = 'live' | 'orbit' | 'passes' | 'record';

export interface InspectorHandlers {
  onClose(): void;
  onLock(on: boolean): void;
  /** Move the simulation clock (used by "jump to this pass"). */
  onJump(timeMs: number): void;
  onTrace(): void;
  /** Star / unstar this object (watchlist). */
  onStar(): void;
  /** Put the camera on the object and look out from it. */
  onRide(): void;
}

const latText = (lat: number) => `${fmt(Math.abs(lat), 2)}° ${lat >= 0 ? 'N' : 'S'}`;
const lonText = (lon: number) => `${fmt(Math.abs(lon), 2)}° ${lon >= 0 ? 'E' : 'W'}`;
/** "412 – 425 km": a range with the unit written once (the helpers in dom.ts put one on every value). */
const span = (lo: string, hi: string) => `${lo.slice(0, lo.lastIndexOf(' '))} – ${hi}`;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** "Over the North Pacific", "Over South America": the region's name as a sentence would say it. */
const overText = (region: string): string =>
  region === 'Open ocean' ? 'Over open ocean' : region === 'Land' ? 'Over land'
    : `Over ${/(Ocean|Sea|Atlantic|Pacific|Gulf of Mexico|Middle East)$/.test(region) ? 'the ' : ''}${region}`;
/**
 * A large figure with its unit small beside it: "416.5 km" becomes the number and a quiet "km".
 * The text comes from the units helpers, whole; only the last word is set smaller.
 */
function setFigure(node: HTMLElement, text: string): void {
  if (node.dataset.said === text) return;
  node.dataset.said = text;
  const cut = text.lastIndexOf(' ');
  if (cut < 0) return void node.replaceChildren(text);
  const unit = document.createElement('small');
  unit.textContent = text.slice(cut);
  node.replaceChildren(text.slice(0, cut), unit);
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// ---- clock (Settings → Units) --------------------------------------------------------------
//
// Times are Unix milliseconds (UTC) everywhere in the app. Only the text shown is read on the
// clock the user chose, UTC or the browser's local time, and every module does that through
// the three helpers below, so no two panels can disagree about what time it is.

/**
 * Milliseconds to add to an instant so that its getUTC… fields (and toISOString) read as the
 * chosen clock: 0 for UTC; for local time the browser's offset from UTC at that instant, so
 * daylight saving is right for the date being shown rather than for today.
 */
export function clockShiftMs(ms: number): number {
  return getClockZone() === 'utc' ? 0 : -new Date(ms).getTimezoneOffset() * 60000;
}

let zoneNames: Intl.DateTimeFormat | null = null; // made on first use; building one is slow
/**
 * What to write after a time: "UTC", or a short name for the browser's zone at that instant
 * ("PST", "GMT+1"), or plain "local" where the browser cannot name it.
 */
export function zoneLabel(ms: number = Date.now()): string {
  if (getClockZone() === 'utc') return 'UTC';
  try {
    zoneNames ??= new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' });
    return zoneNames.formatToParts(new Date(ms)).find((part) => part.type === 'timeZoneName')?.value ?? 'local';
  } catch {
    return 'local';
  }
}

/**
 * A short date and time, "18 Nov 21:03" (optionally with seconds), on the chosen clock. The
 * name is historical: it was written when the app only showed UTC, and it has many callers.
 * It does not say which clock it used — use clockStamp where that has to be shown.
 */
export function utcStamp(ms: number, seconds = false): string {
  const d = new Date(ms + clockShiftMs(ms)); // shifted, so the UTC fields below read as the chosen clock
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}${seconds ? ':' + two(d.getUTCSeconds()) : ''}`;
}
/** utcStamp with the name of its clock: "18 Nov 21:03 UTC" or "18 Nov 16:03 EST". */
export const clockStamp = (ms: number, seconds = false): string => `${utcStamp(ms, seconds)} ${zoneLabel(ms)}`;
/**
 * An alert distance (always a round number of km) in the chosen unit. Miles get a decimal
 * below 10 km so that neighbouring choices stay distinct: 1 km and 2 km are 0.6 and 1.2 mi.
 */
export const alertDistance = (km: number): string => fmtKm(km, getUnits() === 'metric' || km >= 10 ? 0 : 1);
/** When, as a card says it: "Today 18:42", "Tomorrow 05:10", "Mon 7 Dec 21:03" (on the chosen clock, counted from `nowMs`). */
export function dayTime(ms: number, nowMs: number): string {
  const day = (t: number) => Math.floor((t + clockShiftMs(t)) / 86400000);
  const d = new Date(ms + clockShiftMs(ms));
  const two = (n: number) => String(n).padStart(2, '0');
  const time = `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`;
  const ahead = day(ms) - day(nowMs);
  if (ahead === 0) return `Today ${time}`;
  if (ahead === 1) return `Tomorrow ${time}`;
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${time}`;
}
export function duration(ms: number): string {
  const s = Math.abs(ms) / 1000;
  if (s < 10) return `${fmt(s, 1)} s`;
  if (s < 90) return `${Math.round(s)} s`;
  if (s < 5400) return `${Math.round(s / 60)} min`;
  if (s < 172800) {
    // Whole minutes first, so 1 h 59.7 min reads "2 h" (not "1 h 60 min"), and never a zero part ("24 h 0 min").
    const minutes = Math.round(s / 60);
    return minutes % 60 === 0 ? `${minutes / 60} h` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  }
  const days = Math.round(s / 8640) / 10;
  return `${fmt(days, days % 1 === 0 ? 0 : 1)} days`; // "3 days", not "3.0 days"
}

export class Inspector {
  private readonly root = $('inspector');
  private readonly preview = new ModelPreview($<HTMLCanvasElement>('insp-model'));
  private readonly photo = $<HTMLImageElement>('insp-photo');
  private readonly handlers: InspectorHandlers;
  private readonly getObserver: () => Observer;
  private sat: Satellite | null = null;
  private satrec: SatRec | null = null;
  private tab: Tab = 'live';
  private hero: 'photo' | 'model' = 'model';
  private series: OrbitSeries | null = null;
  private seriesNow = 0; // sim time the series was built around
  private passes: Pass[] = [];
  private passesAt = NaN; // sim time the pass list was computed for
  private passesWorkedAt = -Infinity; // performance.now() of that search (it is not repeated within PASS_REST_MS)
  private shownPass = 0;
  private lastFast = -Infinity;
  private lastSlow = -Infinity;
  private token = 0; // guards against a late Wikipedia reply for a previous selection
  private elementUnits: Units | null = null; // units the lengths on the Orbit tab were last written in

  constructor(handlers: InspectorHandlers, getObserver: () => Observer) {
    this.handlers = handlers;
    this.getObserver = getObserver;
    $('insp-close').addEventListener('click', handlers.onClose);
    $('insp-trace').addEventListener('click', handlers.onTrace);
    $('insp-star').addEventListener('click', handlers.onStar);
    $('insp-ride').addEventListener('click', handlers.onRide);
    $('insp-ride-hero').addEventListener('click', handlers.onRide); // the same thing, on the picture
    $('tm-aboard-row').addEventListener('click', () => this.showTab('record')); // who they are is on the Facts tab
    const lock = $('insp-lock');
    lock.addEventListener('click', () => handlers.onLock(lock.getAttribute('aria-pressed') !== 'true'));
    for (const button of $('insp-tabs').querySelectorAll<HTMLElement>('button')) {
      button.addEventListener('click', () => this.showTab(button.dataset.tab as Tab));
    }
    for (const button of $('hero-switch').querySelectorAll<HTMLElement>('button')) {
      button.addEventListener('click', () => this.setHero(button.dataset.hero as 'photo' | 'model'));
    }
    $('rc-copy').addEventListener('click', () => {
      void navigator.clipboard?.writeText($('rc-raw').textContent ?? '').then(() => {
        $('rc-copy').textContent = 'Copied';
        setTimeout(() => ($('rc-copy').textContent = 'Copy record'), 1500);
      });
    });
    this.photo.addEventListener('error', () => this.setPhoto(null, null));
  }

  get isOpen(): boolean {
    return !this.root.classList.contains('is-hidden');
  }

  setStarred(on: boolean): void {
    const star = $('insp-star');
    star.setAttribute('aria-pressed', String(on));
    star.title = on ? 'Remove from the watchlist' : 'Add to the watchlist';
    star.setAttribute('aria-label', star.title);
  }

  setLock(on: boolean): void {
    $('insp-lock').setAttribute('aria-pressed', String(on));
  }

  hide(): void {
    this.sat = this.satrec = null;
    this.root.classList.add('is-hidden');
  }

  /** The ground station moved: passes and look angles must be redone. */
  observerChanged(): void {
    this.passesAt = NaN;
    this.lastSlow = -Infinity;
  }

  show(sat: Satellite, facts: CatalogFacts | undefined, locked: boolean): void {
    this.sat = sat;
    this.satrec = makeSatrec(sat);
    this.series = null;
    this.passesAt = NaN;
    this.lastFast = this.lastSlow = -Infinity;
    const profile = describe(sat);
    const o = sat.omm;

    // The header: a chip with the short name where the catalogue's name is a code ("ISS", "HST"),
    // what kind of thing it is, the name people know, then one status line.
    const parts = nameParts(sat);
    $('insp-short').textContent = parts.short;
    $('insp-kind').textContent = profile.kind === 'iss' ? 'Space station' : KIND_LABEL[profile.kind]; // (the ISS's own label is its name, which the line below already says)
    const title = $('insp-name');
    title.textContent = parts.name;
    title.title = displayName(sat); // "Hubble Space Telescope (HST)"
    const status = document.createElement('span');
    status.className = 'insp-state';
    status.textContent = facts ? statusLabel(facts.status) : sat.category === 'Debris' ? 'Debris' : '';
    status.classList.toggle('is-ok', !!facts && facts.status === '+');
    $('insp-sub').replaceChildren(...(status.textContent ? [status] : []), ...[`NORAD ${sat.noradId}`, sat.intlDes || 'no designator'].map((text) => {
      const span = document.createElement('span');
      span.textContent = text;
      return span;
    }));
    this.preview.show(profile.kind);
    setFigure($('tm-period'), sat.periodMin < 180 ? `${fmt(sat.periodMin, 1)} min` : `${fmt(sat.periodMin / 60, 2)} h`);
    // Aboard now: the two crewed stations, when the list of people in space can be read (data/crew.ts).
    const aboardRow = $('tm-aboard-row');
    aboardRow.classList.add('is-hidden');
    const station = sat.name === 'ISS (ZARYA)' ? 'ISS' : sat.name === 'CSS (TIANHE)' ? 'Tiangong' : null;
    if (station) {
      void loadCrew().then((crew) => {
        const aboard = (crew ?? []).filter((person) => person.craft === station).length;
        if (this.sat !== sat || aboard === 0) return;
        $('tm-aboard').textContent = aboard === 1 ? '1 person' : `${aboard} people`;
        aboardRow.classList.remove('is-hidden');
      });
    }
    // operator logo (from Wikipedia), if this operator has one
    const logo = $<HTMLImageElement>('insp-oplogo');
    logo.classList.add('is-hidden');
    const logoFor = sat;
    void operatorLogoAsync(profile.operator).then((mark) => {
      if (!mark || this.sat !== logoFor) return;
      logo.src = mark.url;
      logo.classList.toggle('is-dark', mark.dark);
      logo.title = profile.operator ?? '';
      logo.classList.remove('is-hidden');
    });
    this.setLock(locked);
    this.setPhoto(null, null);

    // ---- Orbit tab: the elements as published
    $('el-regime').textContent = { LEO: 'Low Earth orbit', MEO: 'Medium Earth orbit', GEO: 'Geostationary', HEO: 'Highly elliptical' }[sat.orbitClass];
    $('el-period').textContent = sat.periodMin < 180 ? `${fmt(sat.periodMin, 2)} min` : `${fmt(sat.periodMin / 60, 2)} h`;
    this.writeElementLengths();
    $('el-ecc').textContent = o.ECCENTRICITY.toFixed(7);
    $('el-inc').textContent = `${fmt(o.INCLINATION, 4)}°`;
    $('el-raan').textContent = `${fmt(o.RA_OF_ASC_NODE, 4)}°`;
    $('el-argp').textContent = `${fmt(o.ARG_OF_PERICENTER, 4)}°`;
    $('el-ma').textContent = `${fmt(o.MEAN_ANOMALY, 4)}°`;
    $('el-mm').textContent = o.MEAN_MOTION.toFixed(8);
    $('el-bstar').textContent = o.BSTAR.toExponential(4);
    $('shape-note').textContent = o.ECCENTRICITY < 0.005 ? 'nearly circular' : `eccentricity ${o.ECCENTRICITY.toFixed(3)}`;

    // ---- Facts tab (data-tab "record")
    $('rc-purpose').textContent = profile.purpose;
    $('rc-operator').textContent = profile.operator ?? 'Not identified';
    $('rc-owner').textContent = facts ? ownerName(facts.owner) : '–';
    $('rc-type').textContent = facts ? typeLabel(facts.type) : sat.category === 'Debris' ? 'Debris' : '–';
    $('rc-status').textContent = facts ? statusLabel(facts.status) : '–';
    $('rc-launch').textContent = facts?.launchDate
      ? `${facts.launchDate}  (${fmt((Date.now() - Date.parse(facts.launchDate)) / 3.156e10, 1)} years ago)`
      : sat.launchYear ? String(sat.launchYear) : '–';
    $('rc-site').textContent = facts ? siteName(facts.launchSite) : '–';
    $('rc-rcs').textContent = facts ? sizeClass(facts.rcs) : '–';
    $('rc-norad').textContent = String(sat.noradId);
    $('rc-intl').textContent = sat.intlDes || '–';
    $('rc-group').textContent = o.GROUP ?? 'active';
    $('rc-note').textContent = (facts ? 'Owner, launch and size are from the CelesTrak catalogue. ' : 'Catalogue facts are not bundled; run “npm run fetch-data” once to add owner, launch and size. ')
      + 'Operator and purpose are inferred from the object’s name.';
    $('rc-raw').textContent = JSON.stringify(o, null, 2);
    $('rc-about').classList.add('is-hidden');

    // ---- Wikipedia: a link under the name whatever happens, and a photograph and a description when there is an article
    const token = ++this.token;
    const article = articleFor(sat);
    const link = $<HTMLAnchorElement>('insp-wiki');
    const pointTo = (href: string, found: boolean) => {
      link.href = href;
      link.querySelector('span')!.textContent = found ? 'Wikipedia' : 'Search Wikipedia';
      link.title = found ? 'Read about it on Wikipedia (opens in a new tab)' : 'No article is known for this object: search Wikipedia for its name (opens in a new tab)';
    };
    // Straight away, before anything has been fetched: the article if the table knows one, else a search.
    if (article) pointTo(wikiUrl(article), true);
    else pointTo(wikiSearchUrl(plainName(sat)), false);
    const arrived = (page: WikiSummary | null) => {
      if (token !== this.token || !page) return;
      pointTo(page.pageUrl, true);
      if (page.extract) {
        $('rc-extract').textContent = page.extract;
        $<HTMLAnchorElement>('rc-wiki').href = page.pageUrl;
        $('rc-about').classList.remove('is-hidden');
      }
      this.setPhoto(page.imageUrl, page);
    };
    // No article in the table: the object's own name is tried once as a title (remembered, like the others).
    void (article ? wikiSummary(article) : wikiGuess(sat)).then(arrived);

    this.root.classList.remove('is-hidden');
    this.showTab(this.tab);
  }

  /**
   * The lengths among the elements. Everything else on the Orbit tab is written once per
   * object; these are written again by frame() if the units setting changes meanwhile.
   */
  private writeElementLengths(): void {
    if (!this.sat) return;
    const e = this.sat.omm.ECCENTRICITY;
    const a = EARTH_RADIUS_KM + this.sat.meanAltKm; // semi-major axis
    $('el-perigee').textContent = fmtKm(a * (1 - e) - EARTH_RADIUS_KM);
    $('el-apogee').textContent = fmtKm(a * (1 + e) - EARTH_RADIUS_KM);
    $('el-sma').textContent = fmtKm(a);
    this.elementUnits = getUnits();
  }

  private setPhoto(url: string | null, page: { title: string; pageUrl: string } | null): void {
    const has = !!url && !!page;
    $('hero-switch').classList.toggle('is-hidden', !has);
    const credit = $<HTMLAnchorElement>('insp-credit');
    if (has) {
      this.photo.src = url;
      this.photo.alt = `Photograph: ${page.title}`;
      credit.href = page.pageUrl;
      credit.textContent = `${page.title} — Wikipedia`;
    } else {
      this.photo.removeAttribute('src');
    }
    this.setHero(has ? 'photo' : 'model');
  }

  private setHero(which: 'photo' | 'model'): void {
    this.hero = which;
    this.photo.classList.toggle('is-hidden', which !== 'photo');
    $('insp-credit').classList.toggle('is-hidden', which !== 'photo');
    for (const button of $('hero-switch').querySelectorAll<HTMLElement>('button')) {
      button.classList.toggle('is-on', button.dataset.hero === which);
    }
  }

  showTab(tab: Tab): void {
    const changed = tab !== this.tab;
    this.tab = tab;
    for (const button of $('insp-tabs').querySelectorAll<HTMLElement>('button')) button.classList.toggle('is-on', button.dataset.tab === tab);
    for (const body of this.root.querySelectorAll<HTMLElement>('[data-tab-body]')) body.classList.toggle('is-hidden', body.dataset.tabBody !== tab);
    if (changed) this.root.querySelector('.insp-body')!.scrollTop = 0; // a new tab starts at its top
    this.lastFast = this.lastSlow = -Infinity; // draw the newly shown tab right away
  }

  /** Call every frame. */
  frame(simTime: number, realSeconds: number): void {
    if (!this.sat || !this.satrec) return;
    if (this.hero === 'model') this.preview.render(realSeconds);
    if (realSeconds - this.lastFast < 0.2) return;
    this.lastFast = realSeconds;
    const sat = this.sat, satrec = this.satrec;
    const observer = this.getObserver();
    const periodMs = sat.periodMin * 60000;

    // The sampled orbit: one revolution behind, two ahead. Rebuilt as the clock moves on.
    if (!this.series || simTime < this.seriesNow || simTime > this.seriesNow + periodMs * 0.15) {
      this.seriesNow = simTime;
      this.series = orbitSeries(satrec, simTime - periodMs, periodMs * 3, SAMPLES_PER_ORBIT * 3 + 1);
    }
    const series = this.series;
    const nowIndex = (simTime - series.startMs) / series.stepMs;
    const state = stateAt(satrec, simTime);
    const sun = sunDirection(simTime);
    const look = lookAngles(satrec, simTime, observer);

    if (this.tab === 'live') {
      if (state) {
        const gmst = gstime(new Date(simTime));
        const geo = eciToGeodetic(state.position, gmst);
        const lat = geo.latitude * DEG, lon = wrapLon(geo.longitude * DEG);
        const kmS = Math.hypot(state.velocity.x, state.velocity.y, state.velocity.z);
        setFigure($('tm-alt'), fmtKm(geo.height, 1));
        setFigure($('tm-speed'), fmtKmS(kmS, 3));
        $('tm-speed-hour').textContent = fmtPerHour(kmS);
        const lit = isSunlit(state.position, sun);
        $('tm-sun').textContent = lit ? 'In sunlight' : 'In the Earth’s shadow';
        $('tm-sun-day').classList.toggle('is-hidden', !lit);
        $('tm-sun-night').classList.toggle('is-hidden', lit);
        $('tm-over').textContent = overText(regionName(lat, lon));
        $('tm-pos').textContent = `${latText(lat)} ${lonText(lon)}`;
      }
      // From the ground station: how far, where in its sky, and when it next comes over.
      $('tm-station').textContent = `From ${observer.name || 'your ground station'}`;
      $('tm-range').textContent = look ? fmtKm(look.rangeKm) : '–';
      $('tm-look').textContent = look ? `${fmt(look.azDeg, 1)}° / ${fmt(look.elDeg, 1).replace('-', '−')}°` : '–';
      $('tm-look-note').textContent = !look ? '' : look.elDeg < 0 ? 'below your horizon' : `in your sky, towards the ${compass(look.azDeg)}`;
      this.refreshPasses(simTime, observer, look);
      if (realSeconds - this.lastSlow > 1) {
        this.lastSlow = realSeconds;
        this.writeNextPass(simTime, look);
      }
      const sunLon = wrapLon((Math.atan2(sun.y, sun.x) - gstime(new Date(simTime))) * DEG);
      drawGroundMap($<HTMLCanvasElement>('map-canvas'), series, nowIndex, Math.asin(sun.z) * DEG, sunLon, observer);
      // The curve stays in km; only its labels are converted, which is the same picture.
      this.nextOrbitChart('alt-canvas', series.altKm, simTime, (v) => fmtKm(v));
      $('alt-range').textContent = span(fmtKm(series.minAlt), fmtKm(series.maxAlt));
    } else if (this.tab === 'orbit') {
      if (getUnits() !== this.elementUnits) this.writeElementLengths();
      // Where it is along the ellipse: mean anomaly → eccentric anomaly (Newton) → true anomaly.
      const e = sat.omm.ECCENTRICITY;
      const revs = ((simTime - Date.parse(sat.omm.EPOCH.endsWith('Z') ? sat.omm.EPOCH : sat.omm.EPOCH + 'Z')) / 86400000) * sat.omm.MEAN_MOTION;
      const M = ((sat.omm.MEAN_ANOMALY / 360 + revs) % 1) * 2 * Math.PI;
      let E = M;
      for (let i = 0; i < 8; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
      const nu = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2));
      drawOrbitShape($<HTMLCanvasElement>('shape-canvas'), EARTH_RADIUS_KM + sat.meanAltKm, e, nu);
      this.nextOrbitChart('speed-canvas', series.speedKmS, simTime, (v) => fmtKmS(v, 3));
      const from = SAMPLES_PER_ORBIT, to = SAMPLES_PER_ORBIT * 2;
      let lo = Infinity, hi = -Infinity, lit = 0;
      for (let i = from; i <= to; i++) {
        lo = Math.min(lo, series.speedKmS[i]);
        hi = Math.max(hi, series.speedKmS[i]);
        lit += series.sunlit[i];
      }
      $('speed-range').textContent = span(fmtKmS(lo), fmtKmS(hi));
      const fraction = lit / (to - from + 1);
      $('sun-note').textContent = fraction > 0.995 ? 'sunlit all the way round' : `${Math.round(fraction * 100)}% in sunlight`;
      drawSunStrip($<HTMLCanvasElement>('sun-canvas'), series.sunlit.subarray(from, to + 1), (simTime - this.seriesNow) / periodMs);
    } else if (this.tab === 'passes') {
      this.updatePasses(simTime, realSeconds, observer, look);
    }
  }

  /** A chart of the stretch from "now when the series was built" to one orbit later, with a cursor at the present. */
  private nextOrbitChart(id: string, values: Float32Array, simTime: number, format: (v: number) => string): void {
    if (!this.sat || !this.series) return;
    const periodMs = this.sat.periodMin * 60000;
    drawLineChart($<HTMLCanvasElement>(id), {
      values: values.subarray(SAMPLES_PER_ORBIT, SAMPLES_PER_ORBIT * 2 + 1),
      lit: this.series.sunlit.subarray(SAMPLES_PER_ORBIT, SAMPLES_PER_ORBIT * 2 + 1),
      cursor: (simTime - this.seriesNow) / periodMs,
      format,
      xLabels: ['now', `+${duration(periodMs / 2)}`, `+${duration(periodMs)}`],
    });
  }

  /**
   * The pass list, worked out only when it has gone stale: a new object, a moved ground station,
   * a jump in time, six hours gone by, or the first pass over. The Live tab's "Next pass" and the
   * Passes tab share it, so it is never worked out per frame and never twice for one object.
   */
  private refreshPasses(simTime: number, observer: Observer, look: Look | null): void {
    if (!this.sat || !this.satrec) return;
    // A new object, a moved station or a jump (`passesAt` is NaN): search at once.
    const fresh = Number.isNaN(this.passesAt);
    // The clock has left what the list covers: before its start, six hours on, or the first pass over.
    const left = simTime < this.passesAt - 1000 || simTime - this.passesAt > 6 * 3.6e6 || (!!this.passes[0] && simTime > this.passes[0].endMs);
    // A clock that runs backwards, or very fast, leaves it again at once, and this is called five
    // times a second from the Live tab: the search (48 hours of SGP4 steps) then waits its turn.
    const now = performance.now();
    if (fresh || (left && now - this.passesWorkedAt >= PASS_REST_MS)) {
      this.passesWorkedAt = now;
      this.passesAt = simTime;
      this.passes = findPasses(this.satrec, observer, simTime);
      this.shownPass = 0;
      this.lastSlow = -Infinity; // whoever shows the list writes it again now
      this.renderPassList(simTime);
      $('pass-site').textContent = `Seen from ${observer.name || 'the ground station'} (${latText(observer.latDeg)}, ${lonText(observer.lonDeg)}). Change it in Settings.`;
      let note = '';
      if (this.passes.length === 0) {
        note = look && look.elDeg > 0
          ? `Stays above the horizon for the next two days, currently ${fmt(look.elDeg, 1)}° up towards the ${compass(look.azDeg)}.`
          : 'Does not rise above this horizon in the next two days.';
      }
      $('pass-note').textContent = note;
    }
  }

  /** The Live tab's line: when it next comes over the ground station, for how long and how high. */
  private writeNextPass(simTime: number, look: Look | null): void {
    const pass = this.passes[0];
    let when = '', note = '';
    if (pass && simTime >= pass.startMs) {
      when = 'Passing over now';
      note = `${duration(pass.endMs - simTime)} left, up to ${Math.round(pass.peakElDeg)}°`;
    } else if (pass) {
      when = dayTime(pass.startMs, simTime);
      note = `${duration(pass.endMs - pass.startMs)}, up to ${Math.round(pass.peakElDeg)}°`;
    } else if (look && look.elDeg > 0) {
      when = 'Stays in your sky';
    } else {
      when = 'None in the next two days';
    }
    $('tm-next').textContent = when;
    $('tm-next-note').textContent = note;
  }

  private updatePasses(simTime: number, realSeconds: number, observer: Observer, look: Look | null): void {
    if (!this.sat || !this.satrec) return;
    this.refreshPasses(simTime, observer, look);
    if (realSeconds - this.lastSlow > 1) {
      this.lastSlow = realSeconds;
      this.renderPassList(simTime); // refresh the "in 12 min" countdowns
    }
    const pass = this.passes[this.shownPass] ?? null;
    $('polar-title').textContent = pass ? `Path across the sky, ${clockStamp(pass.startMs)}` : 'Position in the sky now';
    drawPolar($<HTMLCanvasElement>('polar-canvas'), pass ? pass.track : null, look);
  }

  private renderPassList(simTime: number): void {
    const list = $('pass-list');
    list.replaceChildren(...this.passes.map((pass, i) => {
      const li = document.createElement('li');
      li.className = i === this.shownPass ? 'is-on' : '';
      const when = document.createElement('b');
      when.textContent = clockStamp(pass.startMs);
      const until = document.createElement('span');
      until.className = 'until';
      until.textContent = simTime >= pass.startMs ? 'in progress' : `in ${duration(pass.startMs - simTime)}`;
      const detail = document.createElement('span');
      detail.className = 'detail';
      detail.textContent = `${duration(pass.endMs - pass.startMs)}, peaks ${Math.round(pass.peakElDeg)}° up, ${compass(pass.startAzDeg)} to ${compass(pass.endAzDeg)}, ${pass.sunlit ? 'sunlit' : 'in shadow'}`;
      const jump = document.createElement('button');
      jump.className = 'link';
      jump.textContent = 'Go to';
      jump.title = 'Move the clock to the start of this pass';
      jump.addEventListener('click', (event) => {
        event.stopPropagation();
        this.handlers.onJump(pass.startMs - 20000);
      });
      li.append(when, until, detail, jump);
      li.addEventListener('click', () => {
        this.shownPass = i;
        this.lastFast = -Infinity;
        this.renderPassList(simTime);
      });
      return li;
    }));
  }
}

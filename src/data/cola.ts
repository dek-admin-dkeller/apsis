/**
 * The facts behind launch windows (features/launchWindows.ts; the screening itself is
 * hashing/cola.ts): which distance each object gets, the launch pads of the planner and the
 * directions they can fly, the orbits it offers, and how a window is read from Launch Library.
 *
 * Pure: no DOM (scripts/check-cola.mjs runs it in Node).
 */

import { DEBRIS, INHABITABLE, SATELLITE } from '../hashing/cola.ts';
import type { Launch, LaunchInfo } from './launches.ts';
import type { CatalogFacts } from './satcat.ts';
import type { Satellite } from './types.ts';

/** The rule the distances come from, as the interface cites it. */
export const COLA_RULE = '14 CFR 450.169';
export const COLA_RULE_URL = 'https://www.ecfr.gov/current/title-14/chapter-III/subchapter-C/part-450/subpart-C/subject-group-ECFR4a7b7ab3a2bd0a1/section-450.169';

/**
 * The stations' list (categorize.ts's "Space Stations") also holds what was let go from the ISS
 * ("ISS OBJECT YM": small satellites and parts, flying on their own) and cargo craft. Crewed:
 * a station's modules and the crew vehicles. A cargo craft carries no one; docked, it is where the
 * station's modules are anyway, and free it is a satellite like any other.
 */
const RELEASED = /^ISS OBJECT/;
const CREWED = /^(ISS \(|CSS \(|TIANGONG|TIANHE|WENTIAN|MENGTIAN|SOYUZ[- ]MS|CREW DRAGON|SHENZHOU)/;

/** At a station (its modules and the craft docked there): what a launch to that station is going to meet. */
export const atStation = (sat: Pick<Satellite, 'category' | 'name'>): boolean => sat.category === 'Space Stations' && !RELEASED.test(sat.name);

/**
 * Which of the rule's three distances an object gets:
 *   - inhabitable (200 km): the crewed stations' modules and the crew vehicles (above);
 *   - debris (2.5 km): fragments, spent rocket stages and satellites the catalogue facts call
 *     non-operational or decayed;
 *   - satellite (25 km): every other object, including those whose status is unknown (the
 *     stricter of the two, as the interface says).
 */
export function colaKind(sat: Pick<Satellite, 'category' | 'name'>, fact: CatalogFacts | undefined): number {
  if (sat.category === 'Space Stations' && CREWED.test(sat.name)) return INHABITABLE;
  if (sat.category === 'Debris') return DEBRIS;
  if (!fact) return SATELLITE;
  if (fact.type === 'DEB' || fact.type === 'R/B') return DEBRIS;
  if (fact.type === 'PAY' && (fact.status === '-' || fact.status === 'D')) return DEBRIS;
  return SATELLITE;
}

/**
 * The year an object joined the sky, for "then and now": its launch year, except for the debris
 * of the four break-ups the catalogue carries, which date from the break-up, not from the launch
 * of the satellite that broke up (Fengyun-1C was destroyed in a test on 11 Jan 2007; Iridium 33 and
 * Cosmos 2251 collided on 10 Feb 2009; Cosmos 1408 was destroyed in a test on 15 Nov 2021).
 */
const BREAKUPS: Record<string, number> = { 'fengyun-1c-debris': 2007, 'iridium-33-debris': 2009, 'cosmos-2251-debris': 2009, 'cosmos-1408-debris': 2021 };
export function sinceYear(sat: Pick<Satellite, 'launchYear' | 'omm'>, fact: CatalogFacts | undefined): number {
  const breakup = sat.omm.GROUP ? BREAKUPS[sat.omm.GROUP] : undefined;
  if (breakup) return breakup;
  const year = fact?.launchDate ? Number(fact.launchDate.slice(0, 4)) : Number.NaN;
  return Number.isFinite(year) && year > 1900 ? year : sat.launchYear ?? 0;
}

// ---- the pads -------------------------------------------------------------------------------

/** Inclinations a pad can reach, and whether it flies them north-east (false) or south (true). */
export interface Reach { from: number; to: number; south: boolean }

export interface Pad {
  id: string;
  /** The name in the list ("Cape Canaveral SLC-40"), and the short one in sentences ("Cape Canaveral"). */
  name: string;
  short: string;
  pad: string;
  place: string;
  lat: number;
  lon: number;
  /** Where the position comes from, and whether that is the operator's or a government's own document. */
  source: string;
  primary: boolean;
  /** The bands of inclination the range allows, from the cited range documents; absent = not published. */
  reach?: Reach[];
  /** Where reach is not published: the pad's usual branch (as data/ascent.ts flies it). */
  south?: boolean;
  reachSource?: string;
  /** The rocket usually flown there (its model and its burn time in the climb), or '' for a generic one. */
  rocket: string;
  family: string;
}

const RAD = Math.PI / 180;
/** The inclination a launch azimuth gives at a latitude: cos i = sin Az · cos φ. */
const inclinationAt = (azDeg: number, latDeg: number): number => Math.acos(Math.sin(azDeg * RAD) * Math.cos(latDeg * RAD)) / RAD;
const round1 = (x: number): number => Math.round(x * 10) / 10;

/**
 * The Eastern Range (Florida): azimuths 37°–112° (National Security Space Road Map, "Eastern Range",
 * 1997), plus the polar corridor flown since 2020, 85°–105° (SpaceX, Falcon User's Guide, May 2025,
 * table 3-1), which flies south along the coast.
 */
const floridaReach = (lat: number): Reach[] => [
  { from: lat, to: round1(inclinationAt(37, lat)), south: false },
  { from: 85, to: 105, south: true },
];
const FALCON_GUIDE = 'SpaceX, Falcon User’s Guide (May 2025), section 8';
const WIKIPEDIA = 'Wikipedia (no operator document found)';

/**
 * The planner's pads. Positions: the operator's own document where one gives them (SpaceX's
 * Falcon User's Guide; SpaceX's FCC filing for Starbase), otherwise Wikipedia or Launch Library,
 * and `primary` says which. Pads hundreds of metres apart make no difference here: the climb is a
 * model, and the screening's distances are kilometres.
 */
export const PADS: Pad[] = [
  { id: 'slc40', name: 'Cape Canaveral SLC-40', short: 'Cape Canaveral', pad: 'Space Launch Complex 40', place: 'Cape Canaveral SFS, Florida, USA', lat: 28.562, lon: -80.5772, source: FALCON_GUIDE, primary: true, reach: floridaReach(28.562), reachSource: 'Eastern Range azimuths 37°–112° and the polar corridor (85°–105°)', rocket: 'Falcon 9', family: 'Falcon' },
  { id: 'lc39a', name: 'Kennedy LC-39A', short: 'Kennedy', pad: 'Launch Complex 39A', place: 'Kennedy Space Center, Florida, USA', lat: 28.6082, lon: -80.6041, source: FALCON_GUIDE, primary: true, reach: floridaReach(28.6082), reachSource: 'Eastern Range azimuths 37°–112° and the polar corridor (85°–105°)', rocket: 'Falcon 9', family: 'Falcon' },
  {
    id: 'slc4e', name: 'Vandenberg SLC-4E', short: 'Vandenberg', pad: 'Space Launch Complex 4E', place: 'Vandenberg SFB, California, USA', lat: 34.632, lon: -120.6107, source: FALCON_GUIDE, primary: true,
    // Western Range azimuths 147°–201° (National Security Space Road Map, "Western Range", 1997): south over the Pacific.
    reach: [{ from: round1(inclinationAt(147, 34.632)), to: round1(inclinationAt(201, 34.632)), south: true }], reachSource: 'Western Range azimuths 147°–201°', rocket: 'Falcon 9', family: 'Falcon',
  },
  { id: 'starbase', name: 'Starbase', short: 'Starbase', pad: 'Orbital Launch Pad', place: 'Starbase, Texas, USA', lat: 25.9967, lon: -97.155, source: 'SpaceX, FCC experimental licence 1679-EX-ST-2026 (Starship flight 15)', primary: true, south: false, rocket: 'Starship', family: 'Starship' },
  {
    id: 'wallops', name: 'Wallops Island', short: 'Wallops', pad: 'Launch Pad 0A', place: 'Mid-Atlantic Regional Spaceport, Virginia, USA', lat: 37.834, lon: -75.4878, source: WIKIPEDIA, primary: false,
    // NASA, Wallops Range User's Handbook (2024), 3.1.5: azimuths 90°–160°, about 38° to 60° inclination.
    reach: [{ from: 38, to: 60, south: true }], reachSource: 'NASA Wallops Range User’s Handbook: about 38°–60°', rocket: '', family: '',
  },
  { id: 'kodiak', name: 'Kodiak, Alaska', short: 'Kodiak', pad: 'Launch Pad 1', place: 'Pacific Spaceport Complex, Alaska, USA', lat: 57.4358, lon: -152.3378, source: 'Launch Library 2 (no operator document found)', primary: false, south: true, rocket: '', family: '' },
  {
    id: 'kourou', name: 'Kourou ELA-4', short: 'Kourou', pad: 'ELA-4', place: 'Guiana Space Centre, French Guiana', lat: 5.265, lon: -52.7919, source: WIKIPEDIA, primary: false,
    // ESA: "a launch angle of 102° from east to north", azimuths about −10.5° to +91.5°.
    reach: [{ from: 5.265, to: round1(inclinationAt(-10.5, 5.265)), south: false }], reachSource: 'ESA: 102° of azimuth from east to north', rocket: 'Ariane 6', family: 'Ariane',
  },
  { id: 'baikonur', name: 'Baikonur Site 31', short: 'Baikonur', pad: 'Site 31/6', place: 'Baikonur Cosmodrome, Kazakhstan', lat: 45.9961, lon: 63.5642, source: WIKIPEDIA, primary: false, south: false, rocket: 'Soyuz 2.1a', family: 'Soyuz' },
  { id: 'plesetsk', name: 'Plesetsk', short: 'Plesetsk', pad: 'Site 43/4', place: 'Plesetsk Cosmodrome, Russia', lat: 62.9289, lon: 40.4569, source: WIKIPEDIA, primary: false, south: false, rocket: 'Soyuz 2.1b', family: 'Soyuz' },
  { id: 'vostochny', name: 'Vostochny', short: 'Vostochny', pad: 'Site 1S', place: 'Vostochny Cosmodrome, Russia', lat: 51.8828, lon: 128.3328, source: WIKIPEDIA, primary: false, south: false, rocket: 'Soyuz 2.1b', family: 'Soyuz' },
  { id: 'jiuquan', name: 'Jiuquan', short: 'Jiuquan', pad: 'LC-43/94', place: 'Jiuquan Satellite Launch Center, China', lat: 40.9607, lon: 100.2982, source: WIKIPEDIA, primary: false, south: true, rocket: 'Long March 2D', family: 'Long March' },
  { id: 'taiyuan', name: 'Taiyuan', short: 'Taiyuan', pad: 'LC-9', place: 'Taiyuan Satellite Launch Center, China', lat: 38.8632, lon: 111.5896, source: WIKIPEDIA, primary: false, south: true, rocket: 'Long March 6A', family: 'Long March' },
  { id: 'xichang', name: 'Xichang', short: 'Xichang', pad: 'LC-2', place: 'Xichang Satellite Launch Center, China', lat: 28.2455, lon: 102.0267, source: WIKIPEDIA, primary: false, south: false, rocket: 'Long March 3B', family: 'Long March' },
  { id: 'wenchang', name: 'Wenchang', short: 'Wenchang', pad: 'LC-101', place: 'Wenchang Space Launch Site, China', lat: 19.6145, lon: 110.9511, source: WIKIPEDIA, primary: false, south: false, rocket: 'Long March 7', family: 'Long March' },
  { id: 'tanegashima', name: 'Tanegashima', short: 'Tanegashima', pad: 'Yoshinobu Launch Complex', place: 'Tanegashima Space Center, Japan', lat: 30.4022, lon: 130.975, source: WIKIPEDIA, primary: false, south: false, rocket: 'H3', family: 'H3' },
  { id: 'sriharikota', name: 'Sriharikota', short: 'Sriharikota', pad: 'Satish Dhawan Space Centre', place: 'Sriharikota, India', lat: 13.7199, lon: 80.2305, source: WIKIPEDIA, primary: false, south: true, rocket: 'PSLV', family: 'PSLV' },
  {
    id: 'mahia', name: 'Mahia LC-1', short: 'Mahia', pad: 'Launch Complex 1A', place: 'Rocket Lab Launch Complex 1, New Zealand', lat: -39.2615, lon: 177.8652, source: WIKIPEDIA, primary: false,
    // Rocket Lab, Electron Payload User's Guide 7.0: 39°–120° from Launch Complex 1 (north-east up to polar, south beyond).
    reach: [{ from: 39, to: 90, south: false }, { from: 90, to: 120, south: true }], reachSource: 'Rocket Lab Electron Payload User’s Guide: 39°–120°', rocket: 'Electron', family: 'Electron',
  },
];

/**
 * A pad from the launch list. Near one of the planner's pads (within ~30 km: another pad of the
 * same site) it flies as that one does; elsewhere north-east, like an unknown site in data/ascent.ts.
 */
export function padOfLaunch(launch: Launch): Pad | null {
  if (launch.latDeg === null || launch.lonDeg === null) return null;
  const lat = launch.latDeg, lon = launch.lonDeg;
  const near = PADS.find((pad) => Math.hypot(pad.lat - lat, (pad.lon - lon) * Math.cos(lat * RAD)) < 0.3);
  const short = near?.short ?? (launch.place.split(',')[0] || 'this pad');
  return {
    id: `ll:${lat.toFixed(3)},${lon.toFixed(3)}`, name: [launch.pad, near?.short ?? launch.place.split(',')[0]].filter(Boolean).join(', '), short, pad: launch.pad, place: launch.place,
    lat, lon, source: 'Launch Library 2 (The Space Devs)', primary: false, reach: near?.reach, reachSource: near?.reachSource, south: near?.south ?? false,
    rocket: near?.rocket ?? '', family: near?.family ?? '',
  };
}

// ---- the orbits ---------------------------------------------------------------------------

export type OrbitPreset = 'iss' | 'starlink' | 'sso' | 'polar' | 'gto' | 'custom';

export interface OrbitChoice {
  preset: OrbitPreset;
  name: string; // "Space Station"
  goal: string; // where a planned launch goes, in a sentence: "the Space Station's orbit"
  heightKm: number;
  /** NaN: the pad's own latitude (due east, the cheapest way up). */
  inclinationDeg: number;
}

export const ORBITS: OrbitChoice[] = [
  { preset: 'iss', name: 'Space Station', goal: 'the Space Station’s orbit', heightKm: 210, inclinationDeg: 51.64 }, // the first orbit of a trip there (data/ascent.ts)
  { preset: 'starlink', name: 'Starlink shell', goal: 'the Starlink shell', heightKm: 550, inclinationDeg: 53 },
  { preset: 'sso', name: 'Sun-synchronous', goal: 'a sun-synchronous orbit', heightKm: 550, inclinationDeg: 97.6 }, // the inclination that keeps the orbit's angle to the Sun at 550 km
  { preset: 'polar', name: 'Polar', goal: 'a polar orbit', heightKm: 500, inclinationDeg: 90 },
  { preset: 'gto', name: 'Low parking orbit for a transfer', goal: 'a low parking orbit, as for a transfer to geostationary', heightKm: 200, inclinationDeg: Number.NaN }, // as a GTO launch first parks
  { preset: 'custom', name: 'Custom', goal: '', heightKm: 400, inclinationDeg: 45 },
];

/** What the planner will fly: the inclination it can reach from this pad, the branch, and why. */
export interface PlannedOrbit {
  inclinationDeg: number;
  insertionKm: number;
  south: boolean;
  /** How the path was chosen, for the launch's card ("the planner: 550 km at 53°"). */
  basis: string;
  /** Set when the wanted inclination cannot be flown from this pad and a nearby one is used. */
  note: string;
}

const deg = (x: number): string => `${round1(x)}°`;

/** Heights in words: metric here; the interface passes its own (fmtKm, which follows Settings). */
export type HeightWords = (km: number) => string;
const metric: HeightWords = (km) => `${Math.round(km)} km`;

export function planOrbit(pad: Pad, choice: OrbitChoice, height: HeightWords = metric): PlannedOrbit {
  const lat = Math.abs(pad.lat);
  const want = Number.isFinite(choice.inclinationDeg) ? choice.inclinationDeg : lat;
  let incl = want, south = !!pad.south, note = '';
  if (pad.reach && pad.reach.length > 0) {
    const band = pad.reach.find((b) => want >= b.from - 1e-6 && want <= b.to + 1e-6);
    if (band) south = band.south;
    else {
      // The nearest edge of a band the range allows.
      let best = pad.reach[0], edge = pad.reach[0].from, gap = Infinity;
      for (const b of pad.reach) for (const e of [b.from, b.to]) if (Math.abs(e - want) < gap) [best, edge, gap] = [b, e, Math.abs(e - want)];
      incl = edge;
      south = best.south;
      note = `${deg(want)} is not flown from ${pad.short} (${pad.reach.map((b) => `${deg(b.from)}–${deg(b.to)}`).join(' and ')}), so this screens ${deg(incl)}.`;
    }
  } else if (want < lat) {
    incl = lat;
    note = `The lowest tilt from ${pad.short} is its latitude, ${deg(lat)} (due east), so this screens that.`;
  } else if (want > 180 - lat) {
    incl = 180 - lat;
    note = `The highest tilt from ${pad.short} is ${deg(180 - lat)} (due west), so this screens that.`;
  }
  if (incl < lat) incl = lat; // a band's edge rounded under the latitude
  return { inclinationDeg: incl, insertionKm: choice.heightKm, south, note, basis: `the planner’s orbit, ${height(choice.heightKm)} at ${deg(incl)}` };
}

/** A launch planned in Apsis, lifting off at `liftoffMs`: what "Watch this launch" flies (features/ascent.ts). */
export function plannedLaunch(pad: Pad, choice: OrbitChoice, orbit: PlannedOrbit, liftoffMs: number, window: { startMs: number; endMs: number }, height: HeightWords = metric): Launch {
  const goal = choice.preset === 'custom' || !choice.goal ? `a ${height(orbit.insertionKm)} orbit at ${deg(orbit.inclinationDeg)}` : choice.goal;
  const info: LaunchInfo = {
    image: null,
    description: `A launch planned in Apsis's launch window planner: from ${pad.name} to ${goal}, lifting off at a minute the screening found open. The rocket and its climb are Apsis's model.`,
    missionType: 'Planned in Apsis', orbitName: `${height(orbit.insertionKm)} at ${deg(orbit.inclinationDeg)}`, customer: null, providerType: '',
    rocketFull: pad.rocket, padUrl: null, windowStartMs: window.startMs, windowEndMs: window.endMs, probability: null, weather: '', hold: '',
    counts: { provider: null, providerYear: null, pad: null, padYear: null, worldYear: null },
  };
  return {
    id: `planned:${pad.id}:${choice.preset}:${Math.round(orbit.insertionKm)}:${round1(orbit.inclinationDeg)}:${liftoffMs}`,
    mission: `To ${goal}`, rocket: pad.rocket || 'Rocket', provider: 'planned in Apsis', pad: pad.pad, place: pad.place,
    latDeg: pad.lat, lonDeg: pad.lon, netMs: liftoffMs, precision: 'exact', state: 'go', status: 'planned', orbit: '', family: pad.family,
    webcast: null, pageUrl: null, info,
    plan: { inclinationDeg: orbit.inclinationDeg, insertionKm: orbit.insertionKm, south: orbit.south, basis: orbit.basis },
  };
}

// ---- windows ------------------------------------------------------------------------------

/** Candidate lift-offs every 30 s for a window up to two hours, every minute beyond. */
export const candidateStepS = (spanMs: number): number => (spanMs <= 2 * 3600000 + 1000 ? 30 : 60);
/** The longest stretch of a window screened (cost grows with it): four hours round T-0. */
export const LONGEST_MS = 4 * 3600000;
/** No window published (an instantaneous one, or none): this much either side of T-0. */
export const AROUND_MS = 30 * 60000;

/** The stretch of a listed launch's window to screen, and what was assumed. */
export function windowOf(launch: Launch): { startMs: number; endMs: number; stepS: number; assumed: 'none' | 'instant' | 'cut' | '' } {
  const start = launch.info?.windowStartMs ?? null, end = launch.info?.windowEndMs ?? null;
  let startMs: number, endMs: number, assumed: 'none' | 'instant' | 'cut' | '' = '';
  if (start === null || end === null || end < start) [startMs, endMs, assumed] = [launch.netMs - AROUND_MS, launch.netMs + AROUND_MS, 'none'];
  else if (end - start < 60000) [startMs, endMs, assumed] = [launch.netMs - AROUND_MS, launch.netMs + AROUND_MS, 'instant'];
  else [startMs, endMs] = [start, end];
  if (endMs - startMs > LONGEST_MS) {
    startMs = Math.max(startMs, Math.min(launch.netMs, endMs) - LONGEST_MS / 2);
    endMs = Math.min(endMs, startMs + LONGEST_MS);
    assumed = 'cut';
  }
  return { startMs, endMs, stepS: candidateStepS(endMs - startMs), assumed };
}

/** A run of blocked lift-off candidates, inclusive. */
export interface Closure { from: number; to: number; crewed: boolean }

/** Blocked candidates (true) → runs. */
export function closuresOf(blocked: ArrayLike<number>, crewed: ArrayLike<number>): Closure[] {
  const runs: Closure[] = [];
  for (let c = 0; c < blocked.length; c++) {
    if (!blocked[c]) continue;
    const last = runs[runs.length - 1];
    if (last && last.to === c - 1) {
      last.to = c;
      last.crewed ||= !!crewed[c];
    } else runs.push({ from: c, to: c, crewed: !!crewed[c] });
  }
  return runs;
}

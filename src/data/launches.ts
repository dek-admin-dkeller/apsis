/**
 * Upcoming rocket launches from Launch Library 2 (The Space Devs), a free public list:
 *     https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=12&mode=normal
 *
 * The free tier allows roughly 15 requests an hour, shared by everyone behind the same
 * address, so this file is built round asking as little as possible:
 *   - the answer is kept in localStorage and reused for 60 minutes;
 *   - after any failed attempt nothing is asked again for 10 minutes, even across reloads;
 *   - one request at a time, no retries; the caller decides when to ask (features/launches.ts
 *     asks when its section is opened, never on a timer);
 *   - a failure hands back the saved copy, however old, so the list does not vanish.
 * The request is a plain GET with no referrer, no cookies and no added headers.
 *
 * Only the fields the app shows are kept (the full answer is about 50 kB). `parseLaunches`
 * is pure and tolerant of missing fields, so it can be tried in Node on a saved answer.
 *
 * Where things live in the answer (checked against the real service, November 2026):
 *   results[].net                         "no earlier than" time, ISO 8601 UTC
 *   results[].net_precision.name          how exact that time is: "Second", "Minute", "Hour", "Day", "Month" …
 *   results[].status.id / .abbrev         1 Go, 2 TBD, 3 Success, 4 Failure, 5 Hold, 6 In Flight,
 *                                         7 Partial Failure, 8 TBC, 9 Payload Deployed
 *   results[].mission.name                the payload ("USSF-317"); results[].name is "Rocket | Mission"
 *   results[].rocket.configuration.name   the rocket
 *   results[].launch_service_provider.name   who is launching it
 *   results[].pad.name, .pad.location.name   pad and launch site
 *   results[].pad.latitude / .longitude   degrees, as strings
 *   results[].mission.orbit.abbrev        target orbit: "LEO", "SSO", "ISS", "GTO", "PO", "MEO", "GEO", "TLI", "Sub" …
 *   results[].mission.vid_urls[].url      webcasts, when the service has them (often empty until launch day)
 *   results[].rocket.configuration.family "Falcon", "Long March" …
 */

const LAUNCHES_URL = 'https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=12&mode=normal';
const CACHE_KEY = 'apsis.launches';
const FRESH_MS = 60 * 60 * 1000;
const RETRY_AFTER_MS = 10 * 60 * 1000;
const TIMEOUT_MS = 15000;

/** How exactly the launch time is known; the countdown must not pretend to more. */
export type NetPrecision = 'exact' | 'hour' | 'day' | 'vague';
/** What the status means for how the row is drawn. */
export type LaunchState = 'go' | 'unconfirmed' | 'hold' | 'flying' | 'done' | 'failed';

export interface Launch {
  id: string;
  mission: string;
  rocket: string;
  provider: string;
  pad: string; // "Space Launch Complex 4E"
  place: string; // "Vandenberg SFB, CA, USA"
  latDeg: number | null; // null when the service has no position for the pad
  lonDeg: number | null;
  netMs: number; // "no earlier than", Unix ms
  precision: NetPrecision;
  state: LaunchState;
  status: string; // the word shown: "go", "to be confirmed", "hold" …
  /** Target orbit as the service abbreviates it ("LEO", "SSO", "ISS", "GTO" …); '' if not given. */
  orbit: string;
  /** Rocket family ("Falcon", "Long March"), for choosing a model and a typical climb. */
  family: string;
  /** A webcast address, if the service lists one. */
  webcast: string | null;
  /**
   * The launch's own page for readers, on Space Launch Now (The Space Devs' site for the same
   * Launch Library data: where this information comes from), built from the service's `slug`;
   * null if there is no usable slug. Every slug checked on 20 Nov 2026 had a page.
   */
  pageUrl: string | null;
  /**
   * Where the first stage is to land, when the service says (its detailed answer: the stage's
   * `landing.type.abbrev` — "ASDS" a droneship, "RTLS" back to land — and the place's name).
   * Absent in the ordinary answer; the climb then assumes what is usual for the rocket.
   */
  landing?: { type: string; place: string };
  /**
   * A launch that failed (status "Launch Failure" or "Partial Failure"): the service's own words
   * (`failreason`, often empty for a day or two) and, when those words say so, how far into the
   * flight it was lost. `atS` is null when the reason gives no time; `upper` is true when it says
   * the upper stage failed (then it was lost after staging, but exactly when is not known).
   */
  failure?: { partial: boolean; reason: string; atS: number | null; upper: boolean };
  /** What the launch's card shows (features/launchCard.ts). Absent in a copy saved before it existed. */
  info?: LaunchInfo;
  /**
   * Only for a launch planned in Apsis (the launch window planner, features/launchWindows.ts),
   * never one from the service: its orbit and direction of flight, which data/ascent.ts then uses
   * instead of its guesses.
   */
  plan?: { inclinationDeg: number; insertionKm: number; south: boolean; basis: string };
}

/** The rest of what the service says about a launch: for its card, never for the drawing. */
export interface LaunchInfo {
  /** A photograph (usually the rocket), from The Space Devs' image store; null if none. */
  image: string | null;
  description: string;
  missionType: string; // "Communications", "Government/Top Secret" …
  orbitName: string; // "Low Earth Orbit"
  customer: { name: string; url: string | null } | null; // the mission's agency, its Wikipedia page
  providerType: string; // "Commercial", "Government"
  rocketFull: string; // "Falcon 9 Block 5"
  padUrl: string | null; // the pad's Wikipedia page
  windowStartMs: number | null;
  windowEndMs: number | null;
  probability: number | null; // % chance of good weather, when given
  weather: string;
  hold: string; // why it is on hold, when it is
  /** How many launches: the provider's ever and this year, from this pad, worldwide this year. */
  counts: { provider: number | null; providerYear: number | null; pad: number | null; padYear: number | null; worldYear: number | null };
}

function infoOf(entry: unknown): LaunchInfo {
  const mission = field(entry, 'mission'), pad = field(entry, 'pad');
  const agency = (field(mission, 'agencies') as unknown[] | undefined)?.[0];
  const count = (name: string): number | null => {
    const value = Number(field(entry, name));
    return Number.isFinite(value) && value > 0 ? value : null;
  };
  const when = (name: string): number | null => {
    const ms = Date.parse(text(field(entry, name)));
    return Number.isFinite(ms) ? ms : null;
  };
  const https = (value: string): string | null => (/^https:\/\//.test(value) ? value : null);
  const probability = Number(field(entry, 'probability'));
  return {
    image: https(text(field(entry, 'image'))),
    description: text(field(mission, 'description')),
    missionType: text(field(mission, 'type')),
    orbitName: text(field(field(mission, 'orbit'), 'name')),
    customer: agency ? { name: text(field(agency, 'name')), url: https(text(field(agency, 'wiki_url'))) } : null,
    providerType: text(field(field(entry, 'launch_service_provider'), 'type')),
    rocketFull: text(field(field(field(entry, 'rocket'), 'configuration'), 'full_name')),
    padUrl: https(text(field(pad, 'wiki_url'))),
    windowStartMs: when('window_start'),
    windowEndMs: when('window_end'),
    probability: field(entry, 'probability') !== null && Number.isFinite(probability) && probability >= 0 ? probability : null,
    weather: text(field(entry, 'weather_concerns')),
    hold: text(field(entry, 'holdreason')),
    counts: {
      provider: count('agency_launch_attempt_count'),
      providerYear: count('agency_launch_attempt_count_year'),
      pad: count('pad_launch_attempt_count'),
      padYear: count('pad_launch_attempt_count_year'),
      worldYear: count('orbital_launch_attempt_count_year'),
    },
  };
}

export interface LaunchList {
  at: number; // when the list was downloaded, Unix ms
  launches: Launch[];
}

/** Why the newest list could not be fetched ('' = it was, or the saved copy is still fresh). */
export type LaunchProblem = '' | 'limited' | 'unreachable';

const STATUS: Record<number, [LaunchState, string]> = {
  1: ['go', 'go'],
  2: ['unconfirmed', 'to be decided'],
  3: ['done', 'launched'],
  4: ['failed', 'failed'],
  5: ['hold', 'hold'],
  6: ['flying', 'in flight'],
  7: ['failed', 'partial failure'],
  8: ['unconfirmed', 'to be confirmed'],
  9: ['done', 'launched'],
};

/** A few official names are too long for a narrow panel; these are the names people actually use. */
const SHORTER: Record<string, string> = {
  'China Aerospace Science and Technology Corporation': 'China Aerospace (CASC)',
  'Russian Federal Space Agency (ROSCOSMOS)': 'Roscosmos',
  'National Aeronautics and Space Administration': 'NASA',
  'Indian Space Research Organization': 'ISRO',
  'Japan Aerospace Exploration Agency': 'JAXA',
  'United Launch Alliance': 'ULA',
};

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const field = (object: unknown, key: string): unknown =>
  object && typeof object === 'object' ? (object as Record<string, unknown>)[key] : undefined;
/** A coordinate, which the service sends as a string ("34.632"); NaN for anything missing or empty. */
const degrees = (value: unknown): number =>
  typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;

/**
 * How far into the flight a failure happened, from the service's text ("… at T+3:12", "about 190
 * seconds into flight", "2.5 minutes after liftoff"). Null when the text gives no time: never guessed.
 */
export function failureTime(reason: string): number | null {
  const clock = /T\s*\+\s*(\d{1,2}):(\d{2})/i.exec(reason);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]);
  const plus = /T\s*\+\s*(\d+(?:\.\d+)?)\s*(s|sec|seconds?|m|min|minutes?)\b/i.exec(reason);
  if (plus) return Number(plus[1]) * (/^m/i.test(plus[2]) ? 60 : 1);
  const into = /(\d+(?:\.\d+)?)\s*(seconds?|secs?|minutes?|mins?)\s+(?:into|after)\s+(?:the\s+)?(?:flight|launch|lift-?off|ascent)/i.exec(reason);
  if (into) return Number(into[1]) * (/^m/i.test(into[2]) ? 60 : 1);
  return null;
}

/** The failure of a launch, if the status says it failed. */
export function failureOf(state: number, reason: string): Launch['failure'] {
  if (state !== 4 && state !== 7) return undefined;
  const words = reason.trim();
  return { partial: state === 7, reason: words, atS: failureTime(words), upper: /second stage|upper stage|stage 2|kick stage|fregat|centaur|blok|third stage/i.test(words) };
}

/** The first stage's landing, from a detailed answer (`rocket.launcher_stage[0].landing`); undefined otherwise. */
function landingOf(rocket: unknown): { type: string; place: string } | undefined {
  const stages = field(rocket, 'launcher_stage');
  if (!Array.isArray(stages) || stages.length === 0) return undefined;
  const landing = field(stages[0], 'landing');
  const type = text(field(field(landing, 'type'), 'abbrev')).toUpperCase();
  if (!type || field(landing, 'attempt') === false) return undefined;
  const place = field(landing, 'location') ?? field(landing, 'landing_location');
  return { type, place: text(field(place, 'name')) || text(field(place, 'abbrev')) };
}

/** The first http(s) address in a list of {url} objects, or null. */
function firstUrl(list: unknown): string | null {
  if (!Array.isArray(list)) return null;
  for (const item of list as unknown[]) {
    const url = text(field(item, 'url'));
    if (/^https:\/\//.test(url)) return url;
  }
  return null;
}

/** A launch's page on Space Launch Now, from the service's slug (letters, digits and dashes only). */
function pageOf(slug: string): string | null {
  return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) && slug.length <= 120 ? `https://spacelaunchnow.app/launch/${slug}/` : null;
}

function precisionOf(name: string): NetPrecision {
  const lower = name.toLowerCase();
  if (lower === 'second' || lower === 'minute') return 'exact';
  if (lower === 'hour') return 'hour';
  if (lower === 'day') return 'day';
  return 'vague'; // month, quarter, half, year — or a word this file has not met
}

/** The service's answer → the launches the app can show, soonest first. Anything malformed is skipped. */
export function parseLaunches(file: unknown): Launch[] {
  const results = field(file, 'results');
  if (!Array.isArray(results)) return [];
  const launches: Launch[] = [];
  for (const entry of results as unknown[]) {
    const netMs = Date.parse(text(field(entry, 'net')));
    const fullName = text(field(entry, 'name')); // "Falcon 9 Block 5 | USSF-317"
    if (!Number.isFinite(netMs) || !fullName) continue;
    const [beforeBar, afterBar] = fullName.split('|').map((part) => part.trim());
    const pad = field(entry, 'pad');
    const lat = degrees(field(pad, 'latitude')), lon = degrees(field(pad, 'longitude'));
    // 0, 0 is what the service stores for "position unknown", not a pad in the Gulf of Guinea.
    const located = Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0);
    const status = field(entry, 'status');
    const known = STATUS[Number(field(status, 'id'))];
    const provider = text(field(field(entry, 'launch_service_provider'), 'name'));
    launches.push({
      id: text(field(entry, 'id')) || `${fullName} ${netMs}`,
      mission: text(field(field(entry, 'mission'), 'name')) || afterBar || fullName,
      rocket: text(field(field(field(entry, 'rocket'), 'configuration'), 'name')) || (afterBar ? beforeBar : ''),
      provider: SHORTER[provider] ?? provider,
      pad: text(field(pad, 'name')),
      place: text(field(field(pad, 'location'), 'name')),
      latDeg: located ? lat : null,
      lonDeg: located ? lon : null,
      netMs,
      precision: precisionOf(text(field(field(entry, 'net_precision'), 'name'))),
      state: known ? known[0] : 'unconfirmed',
      status: known ? known[1] : text(field(status, 'name')).toLowerCase() || 'status unknown',
      orbit: text(field(field(field(entry, 'mission'), 'orbit'), 'abbrev')),
      family: text(field(field(field(entry, 'rocket'), 'configuration'), 'family')),
      webcast: firstUrl(field(field(entry, 'mission'), 'vid_urls')) ?? firstUrl(field(entry, 'vidURLs')),
      pageUrl: pageOf(text(field(entry, 'slug'))),
      landing: landingOf(field(entry, 'rocket')),
      failure: failureOf(Number(field(status, 'id')), text(field(entry, 'failreason'))),
      info: infoOf(entry),
    });
  }
  return launches.sort((a, b) => a.netMs - b.netMs);
}

// ---- the saved copy ---------------------------------------------------------------------------

interface Saved {
  at: number; // last successful download (0: never)
  tried: number; // last attempt, successful or not
  problem: LaunchProblem; // how the last attempt ended
  launches: Launch[];
}

function readSaved(): Saved {
  const empty: Saved = { at: 0, tried: 0, problem: '', launches: [] };
  try {
    const saved = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null') as Partial<Saved> | null;
    if (!saved || typeof saved.at !== 'number' || typeof saved.tried !== 'number' || !Array.isArray(saved.launches)) return empty;
    const now = Date.now();
    if (saved.at > now + 60000 || saved.tried > now + 60000) return empty; // the clock was wrong when it was written
    // (A copy saved by an older version lacks the newer fields: fill them in rather than throw it away.)
    const launches = saved.launches.filter((launch) => launch && typeof launch.netMs === 'number' && typeof launch.mission === 'string')
      .map((launch) => ({ ...launch, orbit: launch.orbit ?? '', family: launch.family ?? '', webcast: launch.webcast ?? null, pageUrl: launch.pageUrl ?? null }));
    return { at: saved.at, tried: saved.tried, problem: saved.problem === 'limited' || saved.problem === 'unreachable' ? saved.problem : '', launches };
  } catch {
    return empty; // storage switched off, or something else wrote to the key
  }
}

function writeSaved(saved: Saved): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(saved));
  } catch {
    // private browsing: nothing is remembered, and the in-memory copy below still limits this session
  }
}

let memory: Saved | null = null; // this session's copy, for browsers where storage is unavailable
let inFlight: Promise<{ list: LaunchList | null; problem: LaunchProblem }> | null = null;

const answer = (saved: Saved): { list: LaunchList | null; problem: LaunchProblem } => ({
  list: saved.at > 0 ? { at: saved.at, launches: saved.launches } : null,
  problem: saved.problem,
});

/**
 * The launch list: the saved copy if it is under an hour old (or if an attempt failed within
 * the last ten minutes), otherwise one request. Never rejects. `problem` says why the newest
 * list is missing, and `list` is then the last good copy (null if there has never been one).
 */
export function loadLaunches(): Promise<{ list: LaunchList | null; problem: LaunchProblem }> {
  if (inFlight) return inFlight;
  const stored = readSaved();
  const saved = memory && memory.tried > stored.tried ? memory : stored;
  const now = Date.now();
  if (saved.at > 0 && now - saved.at < FRESH_MS) return Promise.resolve({ list: { at: saved.at, launches: saved.launches }, problem: '' });
  if (now - saved.tried < RETRY_AFTER_MS) return Promise.resolve(answer(saved));

  inFlight = (async () => {
    // Note the attempt before making it: a reload half-way through must not lead to a second request.
    let next: Saved = { ...saved, tried: now, problem: 'unreachable' };
    memory = next;
    writeSaved(next);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(LAUNCHES_URL, { signal: controller.signal, referrerPolicy: 'no-referrer', credentials: 'omit' });
      if (res.status === 429) next = { ...next, problem: 'limited' };
      else if (res.ok) {
        const launches = parseLaunches(await res.json());
        if (launches.length > 0) next = { at: Date.now(), tried: now, problem: '', launches };
      }
    } catch {
      // offline, blocked or timed out: `next` already says unreachable
    } finally {
      clearTimeout(timer);
    }
    memory = next;
    writeSaved(next);
    inFlight = null;
    return answer(next);
  })();
  return inFlight;
}

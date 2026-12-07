# Architecture

How Apsis is put together, for anyone reading or changing the code. This page is the overview.
The detailed conventions, the reasons behind past decisions and the rules for each area are in
[CLAUDE.md](../CLAUDE.md) at the root of the repository, which is written for new developers and
AI coding agents alike. Read it before changing anything substantial.

## At a glance

- **A static web app with no backend.** Vite and strict TypeScript, with plain DOM code and no
  UI framework. About 48,000 lines of TypeScript in 150 modules.
- **Rendering:** [three.js](https://threejs.org) on WebGL 2, with custom shaders for the Earth,
  the other worlds, the screening grid and the planetarium fisheye.
- **Orbit propagation:** [satellite.js](https://github.com/shashwatak/satellite-js) (SGP4) in
  Web Workers. The main thread only renders and handles input.
- **Beyond Earth orbit:** the app's own ephemeris code (VSOP87 planets, a lunar series, fitted
  moon orbits, Kepler propagation for spacecraft), checked against NASA/JPL Horizons by
  `npm run check`.
- **Data:** JSON snapshots in `public/data/`, refreshed by the GitHub Actions build. In the
  browser, outside services are asked only for optional extras (photos, launches, space weather).
- **Hosting:** GitHub Pages, deployed by [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml).

## Design principles

These came with the project and have served it well:

- **Readable by someone new to it.** Small modules, a header comment in every file saying what it
  is for, and comments that explain *why*. `SpatialHash.ts` is deliberately standalone and heavily
  commented: it is still the clearest explanation of the method.
- **Hash tables are built-in `Map` and `Set`.** The hash function and grid logic are written by hand.
- **Heavy work runs in Web Workers.** Propagation, screening, look-ahead scans and pass searches
  never block the frame loop.
- **Be polite to data providers.** Download once and never poll. Every fetch script has a guard
  that refuses to download again sooner than the provider allows.
- **Correctness is checked, not assumed.** `npm run bench` must report identical results for hash
  and brute force; `npm run check` compares orbit maths, sky events and the solar system with
  reference data.
- **Works offline.** The data snapshot, textures and fonts are bundled.

## How data flows

```
public/data/satellites.json (CelesTrak GP/OMM)          public/data/satcat.json (optional facts)
        │ data/catalog.ts: buildCatalog → Satellite[] + Map/Set indexes   │ data/satcat.ts → Map<noradId, facts>
        ▼
worker/sim.worker.ts  ── propagate {t} → Float32Array positions (transferred) ──► worker/SimClient.ts
        │                 screen {t, d, mask} → pairs + hash stats                 keeps snapshots A and B (0.3 s apart),
        │                                                                          interpolates between them; same maths on the GPU
        ▼
render/satellites.ts: ONE THREE.Points draw call; the vertex shader mixes A → B
worker/lookahead.worker.ts: started on demand for the "Coming hours" scan (hashing/lookahead.ts)
```

Beyond Earth orbit, `scripts/fetch-deep.mjs` builds `public/data/deep.json` from JPL Horizons
at build time, and `src/space/` turns it into positions at any moment. Everything in
`src/space/` is pure maths, importable by Node, so the checks can run it without a browser.

## Coordinate frames

- **Simulation frame:** ECI/TEME, kilometres, z = north. This is what SGP4 outputs.
- **Scene frame:** 1 scene unit = 1,000 km, north = +Y. Anything expressed in ECI km goes inside
  `kit.eciGroup`, which does the conversion.
- **Beyond Earth orbit:** ICRF/J2000, kilometres, Unix milliseconds, within a third of a degree of
  TEME, so the same scene conversion applies.

CLAUDE.md, "Coordinate frames", has the details. It is the part most likely to trip up a newcomer.

## Feature modules

Features added after the core live in `src/features/`, one file each. Each exports
`install…(app)` and talks to the rest of the program only through the `App` interface in
`src/ui/app.ts`. `main.ts` installs each one inside a try/catch, so a broken extra cannot stop the
tracker. To add one, see CLAUDE.md, "Feature modules".

## Where the code is

```
src/
  hashing/
    SpatialHash.ts       THE algorithm: hash function, insert, queryNeighbors, stats. Standalone.
    conjunction.ts       bruteForcePairs() and hashedPairs() — same sorted output, so they can be compared
    benchmark.ts         timing + identical-result check, used by `npm run bench`
    lookahead.ts         prediction scan: wide hash cells + straight-line closest approach + SGP4 refinement
    groups.ts            union–find over a Map: merges pairs of joined objects back into one spacecraft
  data/
    catalog.ts           loads the snapshot; builds the Map/Set indexes (by NORAD id, name, prefix, category, orbit)
    categorize.ts        category + orbit class (LEO / MEO / GEO / HEO) from name and mean motion
    describe.ts          operator / purpose / model shape, inferred from the name
    spacecraft.ts        one sentence about each kind of model, and the catalogue's groups
    ephemeris.ts         orbit maths for one or two objects: sampled orbit, look angles, passes, closest approach
    satcat.ts            catalogue facts (owner, launch, size) in a Map keyed by NORAD id
    wiki.ts              name → Wikipedia article (a table, then the name itself); summary, lead photo and link on demand
    regions.ts           rough place name under a latitude / longitude
    radio.ts             SatNOGS records (transmitters, last heard) in a Map keyed by NORAD id
    doppler.ts           range rate and Doppler shift of a transmitter as heard at the ground station
    changes.ts           compares two downloads: raised, lowered, tilted, new, gone
    decay.ts             rough time left in orbit for the lowest objects        spaceWeather.ts   NOAA solar flux and Kp
    launches.ts          upcoming launches (Launch Library 2), cached           places.ts   cities the search can fly to
    ascent.ts            an ESTIMATED climb to orbit for any listed launch (pad, time, target orbit)
    fresh.ts             what was launched in the last three days, grouped by launch
    names.ts             readable names for objects filed under a code: "Hubble Space Telescope (HST)"
    freshness.ts         a tab left open asks its own site for newer data files (headers only, every 30 minutes)
    visibility.ts        which passes are bright enough to see, and when        approachData.ts   numbers for the report
    types.ts
  worker/
    sim.worker.ts        Web Worker: SGP4 propagation, screening
    SimClient.ts         main-thread side: holds two position snapshots and interpolates between them
    lookahead.worker.ts  runs the prediction scan on its own thread
    tonight.worker.ts    looks through the next 24 hours for visible passes
    propagate.ts         SGP4 helpers (satellite.js)        protocol.ts   message types
  render/
    scene.ts             renderer, camera, bloom, quality presets
    dome.ts              the planetarium picture: the scene as six cube faces folded into a fisheye domemaster, on a renderer of its own
    globe.ts             Earth shader: relief, clouds and their shadows, city lights, atmosphere, close-up detail
    tiles.ts             close-up ground: map tiles streamed from NASA GIBS (Earth) and NASA Trek (Moon, Mars, Mercury), kept in a Map keyed "z/x/y"
    geoOverlay.ts        coastlines and borders, latitude / longitude grid, day / night line
    countryLabels.ts     country names on the globe (Layers)
    sky.ts               Milky Way, real bright stars, constellation figures, planets, Sun, Moon
    satellites.ts        all objects as one THREE.Points draw call; GPU-side interpolation; picking
    satModels.ts         procedural 3D models: the 24 kinds found in Earth orbit, building and caching, cropped thumbnails
    modelParts.ts        the kit they are built from: painted textures, shared materials, one helper per part
    observatoryModels.ts  Webb, Euclid, TESS, Chandra, XMM-Newton, SOHO, the solar-wind monitors, STEREO
    deepModels.ts        Voyager, Pioneer, New Horizons, Juno, Lucy, Psyche, BepiColombo, Parker Solar Probe …
    planetaryModels.ts   a lunar orbiter, a Mars orbiter, a rover, a lander, and an asteroid
    constellationModels.ts  Starlink V2 Mini, Amazon Kuiper, Iridium NEXT, O3b, Galileo, GLONASS, GOES-R
    vehicleModels.ts     Shenzhou, Starliner, Orion, Dream Chaser, and the Tesla Roadster with Starman
    missionModels.ts, planetMissionModels.ts  a model for nearly every craft beyond Earth orbit (Gaia, JUICE, the Mars orbiters, the landers …)
    historicModels.ts    the landing sites: Apollo LM (and LRV), Surveyor, Luna, Lunokhod, Yutu, Viking, Pathfinder, MER, Phoenix, Venera, Huygens
    fleetModels.ts       GPS III, BeiDou, Lemur, SDA tranche, HawkEye 360, SkySat, NuSat, Orbcomm, Umbra, Strix, QPS-SAR
    rocketModels.ts      Falcon 9 and Heavy, Starship, Electron, Long March, Soyuz, Atlas V, Vulcan, Ariane 6, New Glenn, a generic launcher
    prewarm.ts           builds the models in idle moments when there is no loading screen to work behind
    cameraRig.ts         fly-to, object-centred focus camera, view presets
    space/spaceView.ts   a scene away from the tracker: one body at true scale ("a place") or the solar system; poses for dissolving between scenes
    space/bodyMesh.ts    one shader for every planet and moon (per-pixel shadows from geometry), the Sun, Saturn's rings
    firstPerson.ts       ride-along and sky-view cameras        siteMarker.ts   the ground-station dot
    constellation.ts     all orbits of a group + ground coverage map   aurora.ts   live aurora oval
    orbitLine.ts  groundTrack.ts  encounterViz.ts  conjunctionMarkers.ts  gridViz.ts  padMarkers.ts
  space/                 beyond Earth orbit; one frame for all of it (ICRF, km, Unix ms):
    types.ts             the shared shapes: Body, Craft, Motion, Flyby, Fireball, DsnLink, Imagery
    bodies.ts            the Sun, eight planets, Pluto and 35 moons: radius, GM, day, year, discovery, temperature, air
    ephem.ts             where each body is and how it is turned; Kepler's equation for ellipses and hyperbolas
    moonOrbits.ts        the fitted orbit of every moon (generated by scripts/make-deep-fixture.mjs --fit)
    mapScale.ts          the solar system at true scale: where each body is drawn, how big, its orbit line; the enlarged mode
    sites.ts             the historic landing sites, with the source of each coordinate
    deep.ts              loads public/data/deep.json; where each spacecraft is at any moment
    imagery.ts           each body's map, its streamed tile layer and the picture credits
    dsn.ts               NASA's live Deep Space Network feed           showers.ts   the annual meteor showers
    skyEvents.ts         solar and lunar eclipses, Mercury/Venus transits, Jupiter's moons crossing its face
    rovers.ts            the Mars rovers' driven paths (public/data/rovers.json, from NASA/JPL)
  features/              later additions, each one file installed through the App interface (ui/app.ts):
    radio.ts             last heard, transmitters, Doppler            changes.ts   orbit changes and data age
    weather.ts           space weather and time-left estimates        launches.ts  upcoming launches and pads
    tonight.ts           passes visible tonight (+ tonightWords.ts)   report.ts    close-approach report and CSV (+ reportPage.ts)
    growth.ts            growth by year                               commands.ts  places, times and actions for the search field (+ commandParse.ts)
    flybys.ts            asteroid fly-bys                             fireballs.ts fireballs, marked on the globe
    showers.ts           meteor showers                               dsn.ts       the Deep Space Network, live
    bell.ts              the bell: happening now, ongoing, coming up  ascent.ts    rockets climbing on their estimated paths
    dome.ts              the planetarium dome: the dome window, "View here", recording, calibration (+ dome.css)
  ui/
    inspector.ts         the selected object's four tabs          charts.ts   hand-drawn canvas charts
    monitor.ts           close-approach list (right now)          encounterPanel.ts   one pair in detail
    places.ts            leaving the tracker for another world or the solar system, and back: the moves between
                         scenes, the card about what is being looked at, the list of what is at a place (+ space.css)
    ahead.ts             close passes predicted for the coming hours
    watchlist.ts         starred objects (a Set of NORAD numbers)  tour.ts   first-visit tour
    feed.ts              newest launches, trains, lowest orbits    designer.ts   design-your-own satellite
    constellations.ts    constellation picker                      contacts.ts   ground-station contact timeline
    crew.ts              people in space                           share.ts   QR code and link
    cinema.ts            autopilot tour and video recording        sheet.ts   draggable bottom sheets on phones
    landing.ts           the home page (the journey, its ruler, the screening window)  dom.ts   DOM, number, unit and clock helpers
    featureList.ts       every feature in one list; the home page's index is drawn from it
    about.ts             About and credits: its row of sections, focus and version
    app.ts               the App interface: all a feature module may know about the rest
    objectTabs.ts        the Objects panel's Browse / Activity / Tools tabs
    gallery.ts           the spacecraft catalogue: every model on one page, and one at a time, large
    launch.ts            the loading screen's launch scene         intro.ts   loading progress and hand-over
    howto.ts             the walkthrough page                     hashTrace.ts   one object through the hash
    search.ts            the one search field: objects, types, places, times and actions in one list
    searchMatch.ts       forgiving text matching (case, spacing, misspellings): matchScore
    searchIndex.ts       the keyword hash table behind "telescope": Map<keyword, objects>
    searchObjects.ts     objects by name: hash lookups first, a typo-tolerant vocabulary scan second
    filters.ts  settings.ts  timeControls.ts  labels.ts  intro.ts  howSlides.ts (the eight scenes)
  mobile.css             phone layout: bottom tab bar and bottom sheets
  main.ts                wires everything together; the per-frame loop
scripts/
  fetch-data.mjs         one-time download of the element snapshot, catalogue facts and textures
  fetch-radio.mjs        SatNOGS radio records into public/data/radio.json
  fetch-deep.mjs         spacecraft beyond Earth orbit, moons, fly-bys and fireballs into public/data/deep.json
  deep-craft.mjs         the table of those spacecraft: names, aliases, launch dates, a sentence each
  horizons.mjs           the one place that talks to JPL Horizons (one request at a time)
  make-deep-fixture.mjs  downloads the reference positions the check compares against and, with --fit, fits the
                         moons' orbits into src/space/moonOrbits.ts (run by hand, rarely)
  build-space-maps.py    how every map in public/textures/space/ was made (run by hand; needs Python with Pillow)
  diff-elements.mjs      compares two element downloads and writes public/data/changes.json
  carry-over.mjs         push builds: keep the data the published site is already showing
  build-borders.mjs      turns the world-atlas map data into public/data/borders.bin
  build-country-labels.mjs  where to write each country's name (public/data/countries.json), from the same data
  bench.mjs              the benchmark in Node
  check-*.mjs  decay-check.mjs  test-command.mjs    the feature checks behind `npm run check`
                         (check-deep.mjs: planets, moons, rotation and spacecraft against JPL Horizons;
                         check-sky.mjs: the stars, precession, constellations and the sky's Sun, Moon and
                         planets against Meeus, the U.S. Naval Observatory and Horizons;
                         check-scale.mjs: the solar system is drawn at true scale)
  build-sky.py           how the star, constellation and Milky Way files were made (run by hand; Python with Pillow and NumPy)
  shots.mjs              retakes the tracker's screenshots in public/shots/ (README)
  build-landing-pictures.py  cuts and sizes the home page's pictures into public/landing/, and records where each came from (run by hand)
```

## Quality checks

| Command | What it proves |
| --- | --- |
| `npm run build` | type-checks the whole project (strict, zero errors) and builds `dist/` |
| `npm run check` | the feature checks: orbit changes, visible passes, the report, decay, the search, station grouping, launch climbs, the solar system against JPL Horizons, eclipses against NASA's catalogues, the code excerpts shown in How it works, the orbit lab against textbook values |
| `npm run bench` | the hash grid against brute force: timings, identical results, and look-ahead completeness |
| `npm run smoke` | the built site in headless Chrome: it starts and opens its main places (the deploy runs this on every push and publishes nothing if it fails) |

Before opening a pull request, also run the dev server, try the feature, check that the console
is clean, and look at the phone layout (375 × 812) as well as the desktop.

## Build and deployment

The app is static files, so it runs on GitHub Pages. `.github/workflows/deploy.yml` builds
and deploys on every push to `main`, and every hour it first refreshes whatever data is due and
compares the new elements with the ones published before (the "Orbit changes" list). The
refreshed data is published but not committed, so the repository stays small; if a source
cannot be reached, the site keeps the data it already had.

How often each source is asked. Every run starts from the data the site is showing, and each
download script declines while its own file is too young, so the limits below hold however
often the workflow runs (a run started by hand just after a scheduled one downloads nothing):

| Source | Asked | Requests each time |
| --- | --- | --- |
| [CelesTrak](https://celestrak.org) orbital elements | every 2 hours (it updates about every 2 and asks for no more than one download per update) | 5, a second apart |
| CelesTrak catalogue facts (owner, launch, size) | once a day | 1 |
| [SatNOGS](https://satnogs.org) radio records | every 6 hours | at most 22, 1.5 s apart |
| [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) and CNEOS (deep space, fly-bys, fireballs) | every 6 hours | about 130, strictly one at a time |

A tab that stays open picks the new data up by itself: at most every 30 minutes, and only
while it is visible, the page asks its own site (never anyone else) whether a data file has
been published again, with a request that returns headers only, and loads a file only if it
has. The catalogue is swapped at a quiet moment (not during a close-approach replay, not
while you are at another world); what you had selected stays selected. A build started by a push downloads nothing from outside: it reads the data files
back from the site as it is published and keeps them if they are newer than the repository's
(`scripts/carry-over.mjs`), so a push never puts the site back on older data. In the
repository settings, Pages must be set to deploy from **GitHub Actions**.

GitHub switches off scheduled workflows in repositories with no activity for 60 days. That
would not take the site down — it would only stop the data refreshing — and the workflow
guards against it by re-enabling itself through the API on every scheduled run.

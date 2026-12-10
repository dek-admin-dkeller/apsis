# Apsis — guide for an AI agent or a new developer

Read this first. This file is how the project is put together and how to work on it.
`README.md` is the project's front page (what Apsis is, highlights, getting started); the rest
of the documentation is in `docs/`:
- `docs/USER_GUIDE.md`: every user-visible feature and where to find it (the usage table);
- `docs/SPATIAL_HASHING.md`: the hashing explanation, complexity, benchmarks, the look-ahead;
- `docs/DATA.md`: data sources, accuracy and limits;
- `docs/ARCHITECTURE.md`: the overview of the code, the checks, the build and deployment;
- `docs/VISION.md`: why Apsis exists, who it is for, the three horizons, open decisions;
- `docs/ROADMAP.md`: what is next, known problems, ideas saved for later;
- `docs/PLANETARIUM.md`: the planetarium dome work;
- `docs/research/`: dated research behind the plans (its `README.md` lists them): the feature
  study of OpenSpace, Starry Night and Stellarium (the ranking the roadmap's "Next" follows),
  the data-sources study (live data, sky accuracy, licences for a paid edition), and the market
  and direction review. These are working documents, kept apart so they can move to a private
  repository later: product documentation may link to them, but must not depend on them.
`CHANGELOG.md` records each release (Semantic Versioning; tags `vX.Y.Z`, the version in
`package.json`). Contributor-facing files are at the root (`CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`,
`SECURITY.md`) and in `.github/` (issue forms, the pull request template). Long sections below
named "… pass (Nov 2026)" are dated records of what was built then and the rules the owner set
while it was built: the rules still hold.

## What this is

A static, no-backend web app that shows every tracked object in Earth orbit (~19,500) on a
3D globe, screens them for close approaches in real time, and zooms out into the solar
system. The core algorithm is a 3D spatial hash grid (`src/hashing/SpatialHash.ts`). It began
in autumn 2026 as a university algorithms project on hashing; that project is finished
(presented and well received) and Apsis is now developed as a product of its own by a student
team at High Point University, with a planetarium dome as the first new direction
(`docs/PLANETARIUM.md`: piloted on HPU's Culp Planetarium dome in Dec 2026). The plan
(`docs/VISION.md`): an excellent free, open tool first; proven in classrooms and theatres next;
possibly a teaching edition for schools built on top of it later. The license is not chosen yet:
do not add a LICENSE file or license headers until the owner says which. "OrbitHash" was the
first name and survives in a few identifiers (`orbithash.settings.v2`, the launch
configuration's name); the repository and the site are `apsis`. Live site: GitHub Pages,
deployed by `.github/workflows/deploy.yml`.

Ground rules (they came with the project and have served it well; keep them):

- Vite + TypeScript (strict), **vanilla** — no React or other UI framework. Libraries:
  `three` (+ `examples/jsm`), `satellite.js` (SGP4), `qrcode-generator`, bundled fonts.
- Hash tables are built-in `Map` / `Set`; the hash function and grid logic are hand-written.
- Heavy work runs in Web Workers. The main thread only renders and handles input.
- **Be polite to CelesTrak**: download once, never poll. `scripts/fetch-data.mjs` refuses to
  re-download orbital data younger than 2 hours; the app itself only fetches CelesTrak when
  the user presses "Download current elements".
- The code stays readable by someone new to it: small modules, a header comment in every
  file saying what it is for, comments that explain *why*. `SpatialHash.ts` is standalone
  and heavily commented on purpose: it is still the clearest explanation of the method.
- `npm run bench` must always report identical results for hash vs brute force.

## Commands

```bash
npm install
npm run dev          # Vite dev server on http://localhost:5173
npm run build        # tsc --noEmit && vite build → dist/   (must pass with zero TS errors)
npm run bench        # brute force vs hash, look-ahead completeness; exits 1 on any mismatch
npm run fetch-data   # CelesTrak elements + SATCAT facts into public/ (2 h / one-day guards)
npm run fetch-radio  # SatNOGS radio records into public/data/radio.json (5.5 h guard; also run by CI)
npm run fetch-deep   # JPL Horizons + CNEOS into public/data/deep.json and scripts/fixtures/deep-reference.json (5.5 h guard; also run by CI)
npm run smoke        # the built site in headless Chrome must start and open its main places (the deploy runs it on pushes)
npm run shots        # retake the tracker's product pictures in public/shots/ (README; needs Chrome and the dev server running)
npm run build-borders  # regenerate public/data/borders.bin from the world-atlas package
npm run build-countries  # regenerate public/data/countries.json (country name points) from the same package
npm run check        # the feature checks (orbit changes, visible passes, report, decay, search, groups, the
                     # solar system against JPL Horizons: check-deep prints the worst errors; the solar system's
                     # true scale: check-scale; and the sky: check-sky, see "The real sky"); exits 1 on a failure
```

Node ≥ 22.18 (the bench imports `.ts` files directly; `erasableSyntaxOnly` keeps that legal).

## TypeScript conventions

- `strict`, `noUnusedLocals`, `erasableSyntaxOnly` (no enums, no constructor parameter
  properties), imports written **with the `.ts` extension**.
- DOM access through `$('id')` from `src/ui/dom.ts`; number formatting with `fmt`, `fmtInt`,
  `fmtCompact`. Time helpers `utcStamp`, `clockStamp`, `zoneLabel`, `duration` live in
  `src/ui/inspector.ts`.
- **Units and clock.** The simulation is km, km/s and UTC everywhere. Text shown to the user
  must go through `fmtKm`, `fmtRange`, `fmtKmS`, `fmtSlow`, `lengthUnit`/`lengthValue`
  (`dom.ts`), `alertDistance` and `clockStamp` (`inspector.ts`) so the Settings choice
  (kilometres/miles, UTC/local) applies. Never write `` `${x} km` `` by hand. The exceptions,
  left metric on purpose: the walkthrough and hash trace (the cell size d is defined in km),
  the benchmark, the raw element record, the home page's journey and its benchmark table (static
  markup: each distance is read off the picture beside it). Panels that only redraw on demand expose
  `refreshUnits()`, called from `applySettings()`.
- A UI module owns its DOM ids and exposes a small class; `src/main.ts` creates every module
  and wires them with callbacks ("host"/"handlers" objects). Modules do not import `main.ts`.
- CSS: `src/style.css` (desktop, design tokens on `:root`), `src/mobile.css` (≤ 760 px and
  touch; rewritten for 1.0.3, its header lists the sections), and a
  few feature stylesheets imported by their own module (`tour.css`, `cinema.css`,
  `designer.css`, `constellations.css`, `contacts.css`, `crew.css`, `firstPerson.css`,
  `launch.css`, `gallery.css`, `about.css`; the home page's `landing.css`, the scenes'
  `howSlides.css`).
- Shaders: a NaN anywhere becomes black squares after the bloom pass. Never `pow()` a
  possibly negative base, never `smoothstep` with reversed edges (write
  `1.0 - smoothstep(lo, hi, x)`), guard `normalize(0)` / `atan(0,0)` / divisions, clamp output.

## Coordinate frames (the thing most likely to trip you up)

- Simulation frame = **ECI/TEME**, kilometres, z = north. SGP4 outputs this.
- Scene frame: `kit.eciGroup` has `rotation.x = −π/2` and `scale = 0.001`, so ECI
  `(x, y, z)` km → scene `(x, z, −y)`, **1 scene unit = 1,000 km**, north = +Y. Put anything
  expressed in ECI km inside `eciGroup` and never convert by hand.
- The Earth mesh (`globe.earth`, radius 6.371) rotates about Y by GMST each frame. A ground
  point at latitude φ, longitude λ is at Earth-local `(R cosφ cosλ, R sinφ, −R cosφ sinλ)`.
  Things fixed to the ground are children of `globe.earth`.
- The Sun direction is `globe.sunDirection` (scene frame).

## Data flow

```
public/data/satellites.json (CelesTrak GP/OMM, 13 fields + GROUP)      public/data/satcat.json (optional facts)
        │ data/catalog.ts: buildCatalog → Satellite[] + Map/Set indexes         │ data/satcat.ts → Map<noradId, facts>
        ▼
worker/sim.worker.ts  ── propagate {t} → Float32Array positions (transferred) ──► worker/SimClient.ts
        │                 screen {t, d, mask} → pairs + hash stats                 keeps snapshots A and B (0.3 s apart),
        │                 benchmark                                                `alpha` interpolates; same maths on GPU
        ▼
render/satellites.ts: ONE THREE.Points draw call; vertex shader mixes A→B
worker/lookahead.worker.ts: started on demand for the "Coming hours" scan (hashing/lookahead.ts)
```

- `SimClient.getPosition(i, out)` gives the interpolated ECI km position of object `i`
  (what is drawn). Exact single-object maths (selected object, close-approach view, passes)
  uses SGP4 directly on the main thread via `src/data/ephemeris.ts`.
- `clock` in `main.ts` is `{ time (Unix ms), speed, paused }`; any jump in time must go
  through `jumpTo()` (it calls `sim.reset()`). The autopilot runs scenes at 100× and 1000× and
  now puts the clock back to the present when it stops (it used to leave it hours ahead, and
  the owner read that as "the time is still off"); whenever the clock is not the present its
  figures are amber (`.timebar.is-shifted`) and `#clock-behind` says it in words ("paused · 2 h 53 min
  behind"; "paused, 2 h 53 min behind" since 1.0.3); coming back to a tab after 10 min with the clock not live
  gives a toast (the owner read a paused clock's "12:11" as the time of day at 3 pm). At normal speed `advanceClock()` follows the
  COMPUTER'S clock rather than summing frame times: a background tab or a locked phone draws
  no frames, and the sum used to come back minutes behind the present (the owner saw the clock
  "off"). Times are shown in the browser's local time unless Settings says UTC (the default
  was UTC and read as a wrong local time; `Settings.defaults` moves old saves over once).
- A user-designed satellite is appended to the snapshot (`customRecord`) and the catalogue
  is rebuilt with `rebuildCatalog()`; its NORAD id is 99001.

## The algorithms (the heart of the app)

- `hashing/SpatialHash.ts`: cell size = screening distance `d`; cell coordinate
  `floor(v/d) + 2^16`; key `(ix·R + iy)·R + iz` with `R = 2^17` (< 2^53, exact); 27-cell
  neighbour query.
- `hashing/conjunction.ts`: `bruteForcePairs` and `hashedPairs`, same sorted output.
- `hashing/lookahead.ts`: prediction. Every 60 s of simulated time hash with cells of
  `d + 16 km/s × 30 s`, solve the straight-line closest approach `t* = −(r·v)/|v|²` for each
  candidate, refine survivors with SGP4 + golden section. Optional `focus` index restricts it
  to pairs involving one object (used by the satellite designer).
- `hashing/benchmark.ts` + `scripts/bench.mjs`: timing and identical-result checks.
- Passing vs flying together: the worker gets each object's velocity from the same SGP4 call
  as its position and labels every pair by relative speed (`TOGETHER_KM_S` = 0.1 km/s in
  `conjunction.ts`). `ScreenStats.passing` / `.together` are the true totals; the pair arrays
  are capped per kind. Globe markers, the top-bar count and the autopilot use passing only.
- `hashing/groups.ts`: union–find with a `Map` as the parent table. The monitor uses it to merge
  pairs closer than `DOCKED_KM` (100 m, `ui/monitor.ts`) and not drifting apart back into
  spacecraft: the Space Station is 11 catalogued objects at one place, which screening reports
  as 55 pairs at "0 m". Each such spacecraft is ONE row in "Flying together", under a "Joined"
  heading apart from the pairs that really are two things ("Separate"), and choosing it
  (or any pair that `joinedNow()` in `main.ts` finds to be joined) selects the spacecraft
  instead of opening a close-approach view — that view showed one model and "0 m", which the
  owner reported as a bug. `scripts/check-groups.mjs` tests it.
- `render/gridViz.ts` has a pair mode (`PairCells`): with a close approach open it draws the
  two objects' cells, A's 27-cell block, and turns both red while range < d.
- Other hash tables are listed in `docs/SPATIAL_HASHING.md` ("Hashing elsewhere in the app").

## Source map

```
src/main.ts                 creates every module, per-frame loop, keyboard, share links, home/reset
src/data/                   freshness (a tab left open takes the newer data files the site has published: see
                            "A tab left open"), catalog, categorize, describe (operator/purpose/model kind from the name), ephemeris
                            (orbit series, look angles, passes, closest approach), satcat, wiki (name → article, link),
                            names (displayName: "Hubble Space Telescope (HST)"), spacecraft (a sentence about each model kind, for the catalogue),
                            regions ("over the South Pacific"), crew (people in space), types; and for the feature
                            modules: radio + doppler (SatNOGS records, Doppler shift), changes (compare two downloads),
                            decay + spaceWeather (time left, NOAA flux and Kp), launches (Launch Library 2), visibility
                            (bright passes), approachData (report numbers), places (cities the search can fly to)
src/hashing/                SpatialHash, conjunction, lookahead, benchmark, groups (union–find), cola (launch windows)
src/worker/                 sim.worker (+ SimClient, protocol, propagate), lookahead.worker, cola.worker (+ colaJob: launch windows), tonight.worker (visible passes),
                            unseen.worker (the never-photographed parts of a few worlds, guessed), skyPaths.worker (the sky view's satellite streaks)
src/render/                 space/spaceView + space/bodyMesh (the scenes away from the tracker; see "Places"),
                            scene (renderer, bloom, quality presets, the dissolve between scenes), dome (the planetarium fisheye: see "The planetarium dome"), globe (Earth shader), tiles (close-up ground:
                            NASA GIBS map tiles streamed in below ~6,000 km), geoOverlay (borders, grid, terminator), sky (the real stars, constellations, Milky Way, planets, Sun, Moon: see "The real sky"), aurora, satellites
                            (the point cloud, colour modes, highlighting, picking), satModels + modelParts + observatoryModels +
                            deepModels + planetaryModels + constellationModels + vehicleModels + rocketModels + missionModels + planetMissionModels + historicModels + fleetModels (127 procedural models: see "3D models"; satModels also holds the
                            previews, thumbnails), prewarm (models built in idle slices from the home page), cameraRig (fly-to, object focus, Earth drift), firstPerson (ride-along,
                            sky view, phone motion), cabins/ (the ride-along's cabins in a pass of their own, in metres:
                            cabinPass, cabinKit, cupola, flightDeck), orbitAir (the air and clouds seen from low orbit;
                            see "Ride-along cabins"), orbitLine, groundTrack, encounterViz (close-approach drawing),
                            conjunctionMarkers, gridViz, constellation (orbits + coverage map), siteMarker, padMarkers
src/space/                  the sky's maths (see "The real sky"): stars (the star file, precession, colour, figures,
                            boundaries), skyBodies (the Sun, Moon and planets in the Earth's sky); and
                            beyond Earth orbit (see "Beyond Earth orbit"): types (the contract), bodies, ephem (positions,
                            rotation, Kepler), deep (deep.json, craft positions), imagery (maps, tile layers, credits),
                            dsn (live Deep Space Network), showers (annual meteor showers)
src/features/               optional modules installed through the App interface (see "Feature modules"): radio, changes,
                            weather, launches, tonight (+ tonightWords), report (+ reportPage), growth, commands (+ commandParse),
                            flybys, fireballs, showers, dsn (the four share beyond.css), dome (the planetarium dome), skyPaths (satellite paths in the sky view)
src/ui/                     places (+ space.css: the moves between the tracker, another world and the solar system; see "Places"),
                            placeWatch (the close-approach monitor of another world), globeIcon (a world drawn as a lit globe, for icons),
                            app (the App interface), featureList (every feature, drawn on the home page), sidebar (+ menu.css:
                            the menus of the sidebar, pins, filters; see "UI structure"), inspector (+ charts), monitor (live pairs), ahead (prediction), encounterPanel, howto
                            (walkthrough), howSlides (the eight scenes), hashTrace, filters, search (+ searchMatch, searchIndex,
                            searchObjects, searchBrowse: see "The search field"), settings, timeControls, labels,
                            watchlist, feed (launches, trains, lowest), designer, constellations, contacts, crew,
                            gallery (the spacecraft catalogue), share (QR), tour, cinema (autopilot + recording), sheet (phone sheets), landing (the home page
                            and its screening window), about (About and credits: the row of sections), launch + intro (loading screen), dom (DOM, number, unit and clock helpers)
index.html                  all static markup; ids are the contract between HTML and the ui modules
scripts/                    fetch-data.mjs, fetch-radio.mjs, fetch-deep.mjs (+ deep-craft.mjs, horizons.mjs), diff-elements.mjs
                            (writes changes.json), carry-over.mjs (push builds keep the published data), build-borders.mjs,
                            bench.mjs, shots.mjs, smoke.mjs (both use browser.mjs: find a browser, stop all of it), make-deep-fixture.mjs, build-space-maps.py, build-earth-maps.py, build-sky.py and
                            build-landing-pictures.py (all five run by hand), and the
                            checks behind `npm run check`: check-changes, check-visibility, check-report, decay-check,
                            test-command (the search: grammar, matching, keyword index), check-groups, check-deep (fixtures/ holds its two reference files), check-sky (fixtures/usno-celnav.json), check-scale (the solar system is drawn at true scale), check-sky-paths (the sky view's satellite paths), check-cola (launch windows: the rule, the hash against brute force), check-window-view (a launch window in the picture: the time-invariance of the climb, the sky arc)
public/                     data/ (satellites.json, satcat.json, radio.json, deep.json, borders.bin; stars.bin, starnames.json and
                            constellations.json, which are CC BY-SA: see "The real sky"; changes.json exists only
                            in the published site), shots/ (README's pictures), landing/ (the home page's pictures), slides/
                            (the scenes'), textures/ (space/ = the maps of other bodies), icons/,
                            manifest.webmanifest
.github/workflows/deploy.yml  build + deploy to Pages; every hour it refreshes whatever its guards allow (CelesTrak at most every 2 h) and publishes only if something is new (not
                            committed back); a push build keeps the data the site already shows (carry-over.mjs)
```

## UI structure (desktop)

Home page first (`#landing`, `src/ui/landing.ts`, `landing.css`): static markup painted before
any script, with the tracker loading behind it. It is built to SHOW the tracker, not describe
it (the owner found a text-only page bland). Since 1.0.5 it is the design "Scale" (the owner
chose it from three design rounds kept outside the repository, with two pieces borrowed from
another: the grid figure and the benchmark table):
- **Opening screen:** the LIVE globe shows through it as early as possible. `boot()` calls
  `landing.goLive()` (the page's backdrop fades, `is-live`) as soon as the Earth's day map and
  water mask have arrived (`globeReady`, about 0.6 MB: the 2048 day map and the greyscale mask), not when everything has: the catalogue,
  the first positions and the heavy textures (clouds, night lights, terrain) follow behind the
  page, the objects appearing when they are ready and the clouds and lights fading in
  (`render/globe.ts`, "Loading order"). `landing.ready()` then writes the status line (its live
  dot in the accent) and offers the models' button. The globe is held closer than the home view and moved beside
  the headline by `updateViewShift()` (`heroShift`); the lede is kept narrow enough to stay clear
  of it. Until there is a globe, and without WebGL,
  the headline stands alone on a plain dark backdrop: **nothing but the live globe animates on
  the opening screen** (an orbit drawing used to; it stuttered during loading and the owner had
  it removed. The globe only drifts slowly, and `boot()` yields a frame between its heavy
  steps). The owner asked for this order ("the globe as fast as possible, then load in the
  background"); measured on a throttled connection it roughly halves the wait for the picture.
  While the page is up `body.home-open` hides the tracker's controls, shortcuts are off, and
  the globe is drawn every frame only while the opening screen is in view (`heroInView`, false
  while the screening window covers it).
- **Going in early:** the loading screen (`#loading`, the rocket) is set aside
  (`loading.setAside`, `display: none`) while the globe shows through the page, but its
  progress is kept up to date. If the visitor presses "Open the tracker" before everything is
  ready it comes back with that real progress, lifts off when loading finishes, and the
  tracker opens as it does from a share link. Opened straight into the tracker nothing has
  changed: the loading screen stays until every texture and the first positions are in.
- **No loading screen to work behind:** from the home page the 3D models and the tile shader
  are made ready by `prewarmInIdle()` (`render/prewarm.ts`): one model per idle moment, and
  only while `landing.quiet` (not touched, not just scrolled). `index.html` preloads the day
  map and the water mask so they start downloading with the page (not the catalogue: that
  was measured, and it delayed the globe; and not the home page's pictures).
- **The bar at the top is not inside the element that scrolls.** `#landing` is a fixed flex
  column: `.ld-top`, then `#landing-scroll` (`.ld-scroll`, `overscroll-behavior: none`). With
  the bar `position: sticky` inside the scroller, the elastic bounce past the top of the page
  pulled it away from the top edge. `landing.ts` passes a wheel turned over the bar on to the
  scroller and sets `is-scrolled` once the page has moved.
- **The bar has two states and one height** (`--ld-bar`, 60 px at every width). At the very
  top of the page it is CLEAR over the live globe; what keeps it legible on a sunlit cloud is
  a soft shade, darkest along the top edge and gone three bar-heights down (`.ld-top::before`),
  with its words in full ink and a small text shadow. Once the page has moved it is SOLID with
  a hairline. The change takes 180 ms. Do not bring back a tinted or frosted slab: the owner
  disliked "its opacity" (it drew a hard line across the planet and washed the grey links out),
  and the blur it leaned on never reached the built site until 1.1.0 (see "Performance notes").
  Until there is a globe, `.ld-top::after` stands in as
  the same dark backdrop the opening screen has and fades with it. Its links (Screening, Earth
  orbit, Solar system, On a dome) are `data-ld-jump` buttons.
- **The look:** black, and the pictures carry the colour. Inter only, with its optical sizes
  (`@fontsource-variable/inter/opsz.css`: the distances are set at up to 168 px, weight 200);
  the palette is on `#landing` (`--ld-black`, `--ld-deep`, `--ld-rule`, `--ld-ink`, `--ld-soft`,
  `--ld-lift`; `--ld-ink` and `--ld-soft` are read by the scenes too). The tracker's blue
  (`--accent`) is the ONLY colour and marks state only: the ruler's stop marks, the live dot, the
  focus ring (and About's current section). No cards, no glows; a control under the pointer
  grows a little. Sentence case, no numbered markers, no arrows on buttons.
- **The journey's scroll motion** (end of `landing.css`, 7 Dec 2026): each `.ld-shot img` scales
  1.16 → 1 as its stop comes up (a camera pulling back) and `.ld-dist` rises a little slower than
  the page. Scroll-driven CSS only (`animation-timeline`, inside `@supports` and
  `prefers-reduced-motion: no-preference`), transform only, no script. The picture's timeline is
  NAMED on its frame (`view-timeline: --ld-shot`): `.ld-shot` has `overflow: hidden`, which makes
  it a scroll container, and a plain `view()` on the img measured that box and never moved.
- **The journey** (`#ld-journey`): six `section.ld-stop`, each a full-width picture of the tracker
  (`figure.ld-shot`: a `<picture>` whose `<source media="(max-width: 760px)">` is the phone's own
  crop) with its distance set large (`.ld-dist`) and the stop's words under it: 5.14 km
  (`#ld-screening`), 417 km, 763 km, 14,493 km (`#ld-catalogue`), 169 million km and 4.5 billion
  km (`#ld-system`). A stop's `data-km` is the distance read off the screen its picture was taken
  from. `scripts/build-landing-pictures.py` (run by hand; Pillow and NumPy) records where each
  picture came from and writes `public/landing/` (WebP: a 1600 px copy, a full-size copy for wide
  and sharp screens, a 2 : 3 phone crop; about 0.5 MB for a computer). They are NOT retaken by
  `npm run shots`: a retaken picture shows another moment, and the number beside it must be read
  again. Every picture is `loading="lazy"` with its real width and height, and every `.ld-shot`
  has a height of its own, so the page never changes length as one arrives and none of them
  competes with the globe.
- **The ruler** (`#ld-ruler`, `drawRuler` in landing.ts) is drawn from the stops' own positions
  after layout (a ResizeObserver on the journey, and again once the fonts are in): between two
  stops the decades are spaced evenly, a logarithmic scale in pieces, so the ticks crowd as the
  distances grow, and each stop's mark (`.ld-r-mark`) is joined to its distance. On a phone it is
  a narrow strip of marks without labels.
- **The screening stop** holds the method as one still figure (`.ld-method`: an object's cell
  and the eight round it, what is measured and what never is; a square here is a cube in the
  tracker) and the benchmark (`.ld-bench`): 1,000, 10,000 and 19,572 objects from README.md's
  table of `npm run bench`, a measurement and so not live (on a phone each row is a block, its
  cells headed by their `data-label`). The figures in the text are live (`[data-ld-count]`,
  `[data-ld-pairs-exact]`).
- **"How the screening works" is a window above the page** (`#ld-deck`, inside `#landing` and
  above its bar): the eight scenes (`src/ui/howSlides.ts`, see "Home page and overview pass"),
  then "Try it live", `src/ui/hashDemo.ts` (a 2D canvas that files dots in the real
  `SpatialHash` and draws either every pair or only the neighbours the table offers; it runs only
  while the window is open). Any `[data-ld-deck]` button opens it (the screening stop, the
  footer); the page behind is `inert` meanwhile; Escape, the × or a press on the dark margin
  closes it and gives the focus back. Its foot opens the tracker's walkthrough (`#landing-how`).
- **Stop 2** says how many kinds of spacecraft are modelled (`#ld-kind-count`, the length of
  `KIND_LABEL`) and has "See every model" (`#landing-models`), which presses `#gallery-open`, the
  button of the catalogue of models, and is hidden while that button is not on the page.
- **After the journey**, a plain column: the dome (`#ld-dome`, the dome's own fisheye picture),
  "Where it runs" (`#ld-runs`: a classroom or talk, a desk, a phone; each says only what exists
  today; no institution but HPU's Culp Planetarium, no contact details), "Everything it does"
  (`#ld-all`: every name in `FEATURES` under its area, in columns; what each does is its
  tooltip, from `HOW`), the sources (`[data-ld-about]` opens About and credits), the motto
  ("The closest approach to everything.") and the footer: the version (`__APP_VERSION__`), About
  and credits, How the screening works, What changed (the changelog), and what the name means.
- The bar is one row at every width; at 760 px and below its links are hidden (mark on the
  left, "Open the tracker" on the right). Two rows were "big and smooshed" on an iPhone.
- The headline and lede cover both halves of the app (Earth orbit AND the solar system);
  keep them that way when either half changes.
- **Gone in 1.0.5** (so that it is not rebuilt by accident): the screens with tabs that moved on
  by themselves (`SHOTS`), the sideways plate of every model and its glide (`ld-plate`,
  `layPlate`, `plateDrawing`, a frame loop of its own), the scroll-driven animations, the feature
  cards, "Who it is for", and the section that explained the name (its sentence is in the
  footer). The scenes and the demo moved into the window above.
Navigation inside the page uses buttons, never `#anchor` links: any `#hash` in the address
means "share link" (an inline script in `index.html` then skips the page on arrival, as it
does when `Settings.landing` is off). Help → "Home page" (`#landing-open`; on a phone the
menu's "Help and about") brings the page back with `landing.open()`. The walkthrough (`#howto`,
drawn above the page) opens from the foot of the home page's screening window, the monitor
panel, the About window and Help → "How it works" (`#help-how`).

**Keeping the feature list current (a standing rule from the owner):** every user-visible
feature has an entry in `src/ui/featureList.ts`, and the home page's "Everything it does" index
is drawn from that file. Whenever a feature is added, changed or removed, update its entry in
the same change (and its row in `docs/USER_GUIDE.md`).

**The menu of 1.0.3 (the "Sidebar" layout; `src/ui/menu.css`, `src/ui/sidebar.ts`).** The owner
chose it from design rounds in Dec 2026 (the brief and boards are kept outside the repository)
after the old bar-and-rail was called "elementary". On a computer (> 760 px):

- **Top:** two floating capsules 16 px from the edges. Left (`.top-main`): the logo (home/reset),
  the search, the path (`#path`) and the Esc hint. Right (`.top-actions`): the "yours" chip, share,
  full screen. Nothing else lives up there: the readouts went to the status line, the bell to
  the time capsule, picture / video / autopilot to Tools, About and shortcuts to Help.
  **The search is small until it is wanted** (the polish round): the icon, the word "Search"
  (`.search-word`) and its key, 118 px (at 104 the key covered the end of the word; a touch
  screen has no key hint and takes 92 px, `mobile.css` section 1). It widens into the field (`.search.is-open`, set in
  `main.ts` beside the phone's `m-search-open`) when the pointer rests on it for 220 ms, on a
  click, on "/" and on anything that focuses `#search` (`app.focusSearch`). It closes when it is
  empty and left, and on Escape (which clears what was typed too); it stays open while it holds
  text or the chip of a chosen type. The path gives way at the same pace.
- **Left:** one labelled column (`.rail`): Explore (O), Tools (T), Layers (L), a hairline, the
  views of the place, then Settings (,) and Help (?) at the foot. (The dome and the monitor had
  buttons here until 1.0.4; they are rows of Tools now, at the owner's request: "the user can
  always pin them from there".) **The views are
  ONE item** (`#rail-views`, `ui/viewMenu.ts`): a button (`#view-toggle`) that shows the icon
  and name of the view in use (or "View" once the camera has been moved by hand, or with a
  card's own framing), and opens the place's views under it (`#view-list`, its height animated
  through `grid-template-rows`; `inert` while closed). The twelve `.rail-view` buttons are the
  same elements with the same ids and `data-view` / `data-place-view` / `data-map-view`; the
  keys 1–5 work with the list closed. Choosing a view keeps the list open; going to another
  place closes it. `places.onView` and `preset()` mark the view in use; a drag or a wheel on
  the canvas clears the mark. Each menu
  opens ONE panel in `.dock-left`, a sidebar 340 px wide, joined to the column and as tall as it.
  **The column floats** (6 Dec 2026, the owner's wish: "smaller and more detached"): it and the
  sidebar share one rule, `--col-h` (760) tall and centred in the room between `--top` and 40 px
  above the bottom, or as tall as that room in a short window; never `top` + `bottom` again, or
  the Interface setting stops changing its height. Opening a menu's panel:
  `openPanel` / `showPanels` in `main.ts`, `PanelName` in `ui/app.ts`. **The column and its
  menus are the same at the Earth, at every world and on the solar system**: the owner's first
  complaint was that the dome, the tools and the settings could only be reached at the Earth.
  Only what Explore, Layers and the monitor HOLD follows the place, and so do the views and speeds.
- **Right:** `.dock-right` holds `#inspector`, `#encounter` or `#launch-card`; `#place-card` away
  from the Earth. **All four are one kind of card** (`.card`, `ui/card.css`, 352 px wide).
  **A card can be hidden without deselecting** (1.0.4, `ui/cardTuck.ts`; computers only): the
  chevron `.card-hide` beside its × (or I) puts `card-tucked` on `<body>`, which slides the card
  out (`display: none` after the slide, so it is the same card: tab and scroll kept) and shows
  `#card-handle` where its top was, with its short name (`#insp-short`, a craft's `data-short`).
  While hidden the picture's centre has the whole width (`updateViewShift`, `Places.tuckCard`),
  the time capsule runs to the edge, and `restBlocked()` does not count it. It ends when the card closes or another card opens;
  choosing another object shows it (`select()`, a launch, a pair, `cardChosen`), except while
  the browse bar is stepping (`body.browsing`).
  **The sizes are one set of numbers** on `:root` in `menu.css` (a computer: `--edge` 18,
  `--top-h` 42, `--top` 74, `--rail` 72, `--col-h` 760, `--side-w` 340, `--card-w` 352,
  `--timebar` 44, all drawn at `--ui-base` (1) times the Interface setting; a
  touch screen wider than a phone sets them a finger's size in `mobile.css` section 1; under
  900 px wide the sidebar is 272 and a card 300). `main.ts` reads them (`readChrome()` into
  `chrome`) for `updateViewShift` and `Places.setSide`, and the time capsule's `--tb-left` /
  `--tb-right` are sums of them: change a size in ONE place. Text on a computer is 13 px in
  rows and never under 12 px (menu.css section 4, "a computer's sizes"). The card:
  a fixed header (`.insp-top`: the short-name chip `#insp-short`, the kind, the operator's logo,
  the star, close; the name; `.insp-sub`: a `.insp-state` dot and word, NORAD number,
  designator), fixed pill tabs, and ONE scrolling `.insp-body` that holds everything else, the
  picture and the controls included (they were fixed parts above the tabs before 1.0.3). A
  satellite's tabs are Live / Orbit / Passes / **Facts** (it was "Record"; `data-tab="record"`
  and `Tab` in `inspector.ts` keep the old value). Its Live tab, in order: picture (`.insp-hero`
  with Photo / 3D and Ride along, `#insp-ride-hero`), three large figures (`.bigs`: altitude,
  speed with km/h under it via `fmtPerHour`, period), sunlight and what it is over
  (`.insp-where`), the ground track with its legend, "From <ground station>" (range, azimuth /
  elevation with "below your horizon", the next pass from the cache `refreshPasses` shares with
  the Passes tab), "Aboard now" (`#tm-aboard-row`, stations only, opens Facts), the radio card
  (`#insp-heard`), Camera (`#insp-lock`, `#insp-ride`) and Drawn (the three `data-setting`
  checkboxes), `#insp-aim`, `#insp-fresh`, the altitude chart, and the Wikipedia link
  (`#insp-wiki`) at the foot. Charts (`ui/charts.ts`) use the interface's colours: the accent
  for the thing itself, white for "now", grey for the rest, red for the alert distance; the
  ground map is two flat tones made once from `textures/earth-water.png` (`calmWorld`).
  Every other window (How it works, keys, Share, the catalogue, the contact timeline,
  the tour, captions, the first-person banner, the hover card, suggestions, the toast) takes
  the same look from `ui/windows.css`, which only restyles (selectors start at `body` to win
  over the feature stylesheets that load later; a computer only). About and credits has the
  home page's look instead (`ui/about.css`, since 1.0.5).
- **Bottom:** the time capsule (`.timebar`: a transparent wrapper between the sidebar and the
  card; `.tb-row` is the capsule) with transport, clock, speeds, Now, the bell (`#bell`), the pinned tools (`#pins`)
  and, while a dome is on, the dome chip (`#dome-chip`). **The bell** (`features/bell.ts`) has
  a red badge (`#bell-dot`) only while there are alerts, and opens a small popup above itself
  (`#bell-pop`, 320 px, scrolling inside itself): Now, Coming up, the notifications switch, and
  "All live lists" (`#bell-all`), which opens the Live menu's panel (`#panel-live`: the same
  list at the top, then every live section). There is ONE list (`#bell-list`), one switch
  (`#live-foot`) and one badge: `place()` in bell.ts moves them between the popup (a computer)
  and the Live sheet (a phone, where Live is still a tab and the bell is not shown). Escape or
  a press anywhere else closes the popup; it holds the idle fade off (`bell-open` on `<body>`). The day-long scrubber (`.tl`) is a
  capsule of its own above it while the bar is pointed at (`.is-open`), or always with "Quiet
  time bar" off. When the room is tight (`@container`) only the running speed shows; the others
  come back under the pointer. Tighter still (the sidebar and a card both open at 1440 px) the
  date and the step buttons go, the time and the transport stay whole, and a dome's chip rides
  above the capsule as one of its own.
- **Status line:** plain words on the picture, no bar: camera and ground point on the left; on
  the right ONE object count ("of 19,572" only while a filter hides something), the AGE of the
  tracking data ("Tracking data 2 h 57 min old", `showDataAge`; never a bare download time:
  "Elements from 12:11" was read as a slow clock; also in Settings → Data), the screening while
  it is on, the frame rate.
- Overlays: `#howto`, `#keys`, `#about`, `#share-dialog`, `#contacts`, `#gallery`.
- With a sidebar open the picture's centre moves to the middle of what is left
  (`updateViewShift` for the tracker, `Places.setSide` for the other scenes).

**Every item has ONE home:**

| Menu | What it holds |
| --- | --- |
| Explore (`objects`) | At the Earth `#panel-objects`: Find (notable objects, My location), Your watchlist, the type / orbit / height filters, Colour by; its header carries the object count (`#explore-count`). At another world `#panel-here` (what is there: `Places.toggleHere`). On the solar system `#panel-system`: a way to the search, the craft round the Sun, and the worlds as a grid of globes opened only when asked (never a list of planets: see "Places") |
| Live (`live`) | No button in a computer's column: the bell in the time capsule opens it ("All live lists"), so does Tools → Live (`#live-open`, the owner asked for a way in from Tools), and so do the search's actions. A phone keeps its Live tab. `features/bell.ts` draws Now and Coming up into `#bell-list` (in the bell's popup on a computer, at the top of this panel on a phone), then every "activity" section as a row in three groups: Over you, Around the Earth, Deep space |
| Tools (`tools`) | Now (computers only): Live (`#live-open`: opens the Live panel, wired in `features/bell.ts`, which also puts the alert count on its row as "2 now"; a phone has its Live tab). Present: Planetarium dome (computers only), Autopilot tour (`#autopilot`), Save a picture (`#shot`), Record a video (`#record`). Study: Close-approach monitor, Constellations, Growth by year, Launch windows (`windows`), Contact timeline (`#contacts-open`), Spacecraft catalogue (`#gallery-open`). Build: Designer. Each has a pin. The dome (section `dome`: `#dome-body`, `features/dome.ts`) is with the ways of presenting, the monitor (section `monitor`) with the ways of studying what is in orbit; each comes first in its group, as the two most used (they were menus of their own until 1.0.4). While a dome is on, Tools has a small accent dot and the dome's row a dot before its "On" (`Sidebar.wireDome`). The monitor's section holds `#panel-conj` at the Earth (the switch `#conj-toggle`, Right now, Coming hours) and `#panel-watch` elsewhere (`placeWatch.ts`), the old panels' ids, one shown for the place (`showPanels`, `space.css`); its row's figure is `#stat-pairs`, the Earth's count. `openMonitor()` in main.ts opens it: C, switching the screening on, the search, the tour |
| Layers (`layers`) | Rows with switches in plain groups, and a filter field |
| Settings (`settings`) | Flat groups; Data has the data's age and the download |
| Help (`help`) | How it works, Take the tour, Keyboard shortcuts, About and credits, Home page |

How Live and Tools work (`ui/sidebar.ts`; it replaced `ui/objectTabs.ts` and the Objects panel's
three tabs of tiles). The owner had rejected one long scroll of fourteen sections ("features get
lost") and tabs of collapsed sections with a line of description each ("just a list, a lot of
text, an AI feel"): keep a row to an icon, a name and a short figure.
- Every section is still one `<details class="sec" data-section="name">` in `index.html`, filled
  by the same module as before, inside its menu's panel (`section[data-menu]`). "Open" still means
  the `<details>` is open, so modules that listen for `toggle` did not change. Sections in one
  menu share a `name`: one open at a time.
- A row (`.row[data-open="name"]`) opens its section in place of the list; the panel's heading
  becomes the section's title with the menu's name above it as the way back (`.side-back`).
  `app.openSection(name)` (the search's actions, the dome chip) goes through `Sidebar.open`.
- A module puts a figure on its row with `sectionNote(element, text)` (`dom.ts`): it keeps a
  `.sum-note` in the section's `<summary>`, and the row's `.row-v` copies whatever is there.
- A row that is not a section IS the button that does the thing, with the id other code already
  presses (`#autopilot`, `#shot`, `#record`, `#contacts-open`, `#gallery-open`, `#keys-open`,
  `#about-open`, `#landing-open`, `#tour-start`). Ids are the contract: move an element, never
  duplicate it.
- **Earth-only items** (`data-earth` on the row) stay listed and enabled everywhere. Away from the
  Earth they carry a small "Earth" tag, and choosing one goes to the Earth
  (`places.visit('earth')`) and opens it on arrival. Leaving the Earth closes an Earth-only
  section (`Sidebar.leaveEarth`) and the place's own Explore; Live, Tools, Layers, Settings and
  Help stay open across the move (the monitor, not Earth-only, turns to the new place's own).
- **Pins** (`.pin` on each `.tool-item`; `apsis.pins`, to begin with Save a picture; the dome and the monitor can be pinned, not to begin with):
  a pinned tool is a button in the time capsule that presses the tool's own row.
- The filter fields (`.side-filter`) of Tools and Layers hide what does not match (`is-filtered-out`;
  NOT `is-filtered`, which `filters.ts` puts on `<body>` while a catalogue filter hides objects: a
  shared name once set the whole page to `display: none`). Escape empties the field; a second one
  closes the menu (the field does it itself: the window's key handler ignores text fields).
- A new feature gets a row and a section in the right menu. Never an eighth menu.

The look (tokens on `:root` in `style.css`; the computer's chrome in `menu.css`): graphite
surfaces (`--glass`), raised controls `--lift`, the selected thing white with dark text, ONE
accent (`--accent`) for state only, red for alerts, one warm tone (`--warm`) for "the clock is
not the present". Manrope (the home page and About and credits are in Inter, the loading screen in
Inter and Space Grotesk: `#landing`, `#loading` and `#about` reset the tokens); JetBrains Mono only for raw text (`--font-raw`). Sizes 12 / 13 / 15 /
17 / 22 / 32. Sentence case; no capitals-and-tracking labels, no middle dots in new text, no
arrows on buttons. Panels 20–24 px round, controls fully round, stroke icons 1.7 px. **A control
under the pointer grows a little (scale 1.03–1.05); nothing glows and nothing has a ring** (the
owner's rule, as for the markers).

The Layers panel is rows with a switch (`.layer-tile`) in plain groups (`.group-label`, not
accordions): each is still a `<label>` around a checkbox with `data-setting`, the checkbox drawn
as the switch (on a phone still the two columns of tiles), so nothing in `settings.ts` changed.
The Settings panel is flat groups with one line per setting (`.set-row` for a two-way choice,
`.row-toggle` for a switch); anything longer than a name goes in the `title`. Camera habits
(drift round the Earth, circle a selected object) are in Settings, not Layers, and name tags are
set in Layers only. Controls that mean nothing on a phone carry `d-only`.

The top says "Apsis" as the home page writes it (plain, not spaced capitals; no tagline).

**Interface size** (Settings → Display → Interface, `uiSize`: '90' / '100' / '115' / '130', a
computer only): `applySettings` sets `--ui-zoom` and `menu.css` draws `#hud` with
`zoom: calc(var(--ui-base) * var(--ui-zoom))`, so every px inside stays a CSS pixel and what is
placed from an edge stays placed from it. `--ui-base` is the default size, 1. For one evening
(6 Dec 2026) it was 0.88, the owner's "smaller and more detached"; they then chose what 115 % was
(0.88 × 1.15, about 1), so '90' is now about that smaller look. A touch screen sets it to 1
(mobile.css section 1), so its targets stay a finger's size whatever the computer's default.
`readChrome()` multiplies the size tokens it reads by `#hud`'s computed zoom (1 on a phone), for
`updateViewShift` and `Places.setSide`; `keepClear.ts` reads real boxes, which include the zoom.
The canvas, the name tags (`#labels`), the hover card (`#tooltip`, placed at the pointer) and the
overlays (About, the catalogue, the walkthrough…) are outside `#hud` and keep their size. A
linked dome display keeps its own (`OWN_SETTINGS` in features/dome.ts).

Settings are generic: any control with `data-setting="name"` edits `Settings[name]`
(`src/ui/settings.ts`), persisted in `localStorage`. To add a toggle: add the field + default
in `settings.ts`, a control in `index.html` (a `.layer-tile` with an icon if it is a layer, a
`.row-toggle` in Settings otherwise), and apply it in `applySettings()` in `main.ts`.

Phones (≤ 760 px, `src/mobile.css` section 2; the 1.0.3 "Sidebar" design's phone board,
`c2-phone`). At rest the picture carries three things:
- the top capsule (`.topbar`): the mark, the path, and two round icons, search (`#m-search`)
  and share. Search opens the ordinary field over the capsule (`m-search-open` on `<body>`,
  `#m-search-close` puts it away); Explore's "Find an object" (`#m-find`) opens the same field.
- the tab bar (`#hud > .rail`): Explore, Live (with the badge), Tools, Layers, More. More
  (`#m-more`, `#panel-more`) is a short sheet with Settings and Help; its rows are `data-proxy`
  buttons that click the column's own (hidden) buttons, so there is one handler for each. The
  monitor is in the phone's Tools, as on a computer (it was in More until 1.0.4); the dome is
  a computer's only.
- two pills above the bar. Left, the time pill: the `.timebar` itself at phone size (play or
  pause, the clock, one speed button `#m-speed` that opens `#speeds` above it, Now with the
  live dot). While the clock is not the present the time is in the warning tone and
  `#clock-state` says so in words ("Paused, 4 min ahead"; a phone's element only: `style.css`
  hides it elsewhere, or a computer's clock said "ahead" twice); a paused pill drops the speed
  button to make room. A tap on the clock opens the full time controls (`is-open` on the bar,
  `m-time-open` on `<body>`: scrubber, steps, date, every speed) in place of both pills; a tap
  elsewhere closes them. Right, the place pill (`#m-place`, written by `ui/worldStrip.ts`): the
  place's globe and name. It opens `#panel-place`: this place's views (the same `data-view`,
  `data-place-view` and `data-map-view` buttons; Sky view is `#m-sky` there), "About Mars"
  (`#mp-about` → `places.showWorld()`: a world's own card is not opened on arrival on a phone,
  deliberately, so this is where it is asked for) and every world (`#mp-worlds`). When the time
  pill leaves less than 112 px the place pill keeps its globe only (`is-tight`, main.ts).
The owner first asked for no time bar on a phone, then chose this design, which has the pill:
keep it small, and keep the rest of the time controls out of sight until asked for.

Sheets (section 2e; `src/ui/sheet.ts` sets `--sheet`): every menu panel and every card floats
above the pills, under the top capsule, draggable by its header, "tucked" to its grip when
dragged down (class `sheet-tucked` on `<html>`). One sheet at a time: a menu's sheet hides a card
(`body.panel-open`), so whatever opens a card closes the menu first (`select()` at the Earth;
`PlacesHost.cardChosen`, called by `Places.pick` and `showCraft`, everywhere else), and so do the
full time controls. A sheet is a column: its
head (and a card's tabs) fixed, ONE body scrolling under them (`.panel-body`, `.insp-body`);
nothing in it is `position: sticky` (the sticky tabs let text show through behind them).
`main.ts` (`updateViewShift`) moves the camera's view offset up while a sheet is open.
`sheet.ts`'s `COLLAPSED`, `UPRIGHT` and `SIDEWAYS` repeat the tokens of section 2a and, for a phone
held sideways, section 3 (`--top`, `--dock-bottom`, `--sheet`): change them together. Every target
is at least 44 px (a smaller chip is drawn inside it with `::before`: the speed, Now, Photo / 3D);
key hints, pins, and the picture and video tools are hidden (no keyboard, nothing to pin to).

Tablets and touch laptops (over 760 px, `pointer: coarse`; `mobile.css` section 1) get the
computer's layout at a finger's size, with the key hints hidden. `menu.css` makes it fit: the
column tightens under 860 px of height; the time capsule has a smallest form (container under
400 px: play, clock, speed, Now); and up to 1000 px wide a card steps aside while the sidebar
is open, and with a card alone the picture is centred in what the column and the card leave
(`updateViewShift`). A phone held sideways is wider than 760 px and gets this layout too.

Idle fade: when nothing has been touched, pressed or moved for 4 s (`REST_AFTER_MS`),
`updateRest()` in `main.ts` puts `ui-rest` on `<body>`. **The trigger is idleness alone, the
same at the Earth, at every world and on the solar system** (until the polish round it also
needed `rig.drifting`, so it never began after a flight to a ground place, with the drift
switched off, or anywhere but the Earth). On a computer the top capsules, the menu column, the
time capsule, the status line and the filter banner dim to 0.62 over 2.6 s; on a phone the top
capsule, the tab bar, the time pill and the place pill dim to 0.28 over 2.2 s (the owner asked
for it fainter than half). Second step: `GONE_AFTER_MS` (the dim plus 5 s) after it began,
`ui-gone` fades them to nothing over ten seconds, then `visibility: hidden`, so an invisible
button cannot be hit by accident. Any `pointerdown`, `pointermove`, wheel or key brings
everything back in 180 ms. **The timings are four custom properties in ONE block of
`style.css`** (`--rest-to`, `--rest-dim`, `--rest-gone`, `--rest-back`; `mobile.css` only
changes two of them): the owner's "fade should take longer" never applied before, because a
second `transition` rule on the same elements won. **What holds it off is one list,
`restBlocked()`**: the home page, a menu, a card (`.dock-right`, `#place-card`; not one hidden
with its chevron, whose handle rests with the column), an overlay,
the command bar, the search's list (not the open field alone: it stays open while a chosen
type's chip shows, and the menu then never rested), the bell's popup, the speeds, the time controls, a focused field,
a tour, a film, the sky view, a flight in progress, and (with a mouse) the pointer resting on
the top capsules or the column. A world's card opens on arrival on a computer, so the fade at
a world begins once the card is closed. **Riding along rests like everywhere else** (Dec 2026,
the owner's wish, every cabin): the craft's card is open the whole ride, so `restBlocked()`
does not count a card then, and `riding` on `<body>` (`updateRide`) makes the ride's banner and
the card rest with the bars. The card ITSELF rests (`.dock-right > .panel`), never
`.dock-right`: opacity on a parent cuts off the card's own blur. **The hover card** rests with
them too (`body.ui-rest #tooltip:not(.is-hidden)`), when the pointer has stopped over an object.
**Third step**: `CURSOR_GONE_AFTER_MS` (once the ten-second fade has ended) puts `cursor-gone`
on `<body>` and the pointer is hidden (`cursor: none !important`, over the canvas's inline
cursor); moving it brings everything back.

Resting smaller (6 Dec 2026, the owner's wish; a computer with a mouse, with Quiet time bar on):
the TIME CAPSULE only is drawn at `--time-rest` (0.95, `menu.css`) while it is not in use, and
grows back over `--time-rest-move` (700 ms, slow on purpose) when pointed at. "In use" is CSS
only: `.timebar.is-open` (set as the pointer arrives, kept 0.9 s after it leaves), keyboard focus
in it (`:has(:focus-visible)`), or `body.bell-open`. Only `scale` changes, from its bottom edge,
so nothing round it moves; its transition is in the same `style.css` rule as the fade's opacity
(a second `transition` rule on the element would replace the first). The top capsules and the
column did the same, all together, for an hour; the owner disliked the look: keep them still.

Motion (`menu.css` section 5; the polish round): one set of movements, each an answer to what
the visitor did. Tokens in `style.css`: `--fast` 140 ms, `--mid` 200 ms, `--slow` 280 ms,
`--enter` and a quicker `--leave`, `--shift` (10 px) and `--pop` (0.96). On a computer the
sidebar slides out of the column and back, and a card comes from the right edge and leaves by
it; closing moves too (`display` waits for the fade with `allow-discrete`, what opens starts
from `@starting-style`; the panel that leaves is `position: absolute` so the one arriving has
its place). A menu's list and its section step sideways in the direction of travel
(`went-in` / `went-back` on `.panel-body`, `Sidebar.layout`); a card's tabs fade in; the
bell's popup, the search's list, the hover card and a phone's speeds grow from 0.96 beside
their button; the scrubber rises from the time capsule. Only `transform`, `opacity` and
`scale` move, apart from the views' grid row and the search's width. Nothing moves on load,
nothing loops, and `prefers-reduced-motion` takes all of it away. A new thing that opens
should use these tokens, not numbers of its own.

"Visible tonight" on a phone is NOT in the Live menu (its row is hidden at phone width).
It belongs to the full-screen sky view: `features/tonight.ts` adds a small faded eye button
beside that view's cross (`app.onSkyView`) and shows the same list as a sheet over the sky.
Tapping a pass there closes the sheet and moves the clock to just before the pass. On every
screen the search first calls `app.useMyLocation()`, so the list is for where the visitor is.

Phone sky view: the `#m-sky` button (in the place pill's sheet, with the Earth's views) calls `skyFromPhone()` in `main.ts`, which asks for the
location (and, on iOS, the motion sensors) straight from the tap, then enters the sky view
with `sky-immersive` on `<body>`: `firstPerson.css` hides the whole interface and leaves only
a faint close button (the banner's own Exit button, restyled), any message, and "Set north"
when the phone has no compass. Taps do not select objects in that mode.

## Places: the tracker, another world, the solar system (`ui/places.ts`, `render/space/`)

The tracker is one of three kinds of picture, and the visitor moves between them by zooming:
the tracker (the Earth and everything round it), **a place** (another body, close up, at true
scale, with its moons and spacecraft), and **the solar system** (every planet on its orbit;
the camera either beside one body's dot or drawn back to the whole of it). Each is a scene of
its own: the tracker's, and two `SpaceView`s (`render/space/spaceView.ts`; read its header)
drawn through the same renderer and bloom with `SceneKit.show()`. `Places` (`ui/places.ts`)
owns the two views and every move between the three.

**The owner's rules for this (each one was asked for in so many words):**
- **No cut and no fade to black between scenes.** For the half second of a change two scenes
  are drawn at once and dissolved (`SceneKit.blend`, the `Dissolve` pass in `scene.ts`), and
  the incoming scene's camera is held in the same position RELATIVE TO THE BODY as the outgoing
  one's (`Pose`: position in body radii and orientation, both in star axes;
  `SpaceView.update(…, slave)`, `holdCamera()` in `main.ts` for the tracker). A body is drawn
  identically in a place and as its dot on the solar system (same shader, same map — the maps
  are shared by all views —, same sunlight, same turn), so the body does not change at all:
  only what surrounds it fades in or out. An earlier version dipped to black; it was rejected.
- **The sky must not change.** Every scene has the same Milky Way, stars and constellation
  figures (`Sky.backdrop()`, sharing the tracker's buffers), turned by each view's `frame`, and
  the pose carries the camera's tilt across, so the stars do not jump; the view then comes
  upright gently (`moveCamera` eases `camera.up`).
- **Three steps, in this order.** Out of a world you arrive BESIDE ITS DOT on the solar
  system, not at the whole picture; one step further out (the card's ×, Escape, a click on
  empty space, zooming out) is the solar system's usual view, the inner planets (since the
  polish round), or the whole of it when the world left is outside that view (`setFocus`: from
  beside Neptune the inner view swept 30 AU in and lost it). In: click a planet (the camera goes up to its
  dot), then go on — click it again, zoom in, or the card's button — and the camera carries on
  in while that world's surroundings appear. `Places.travel()` chains these for a search hit
  or a button; `Places.jump()` (share links only) is the one place a scene simply appears.
- **No menu of planets.** The picture is the menu on the solar system (a list of planets down
  the side was built and rejected). Every moon is on the solar system at its true place, a marker
  until the camera is close. Since 1.0.3 the menu column is THE SAME at every place (Explore,
  Live, Tools, Layers, Settings, Help); only what some of them hold follows the place:
  Explore (the list of what is at that world, `#panel-here`; on the solar system the craft round
  the Sun and, only when asked for, the worlds as a grid of globes, `#panel-system`: still not a
  list of planets), the monitor in Tools (`#panel-watch`), Layers (`data-everywhere`, `data-place`,
  `data-away`), the views and the speeds. `space.css` hides what does not apply with
  `body.away` / `body.on-map`.

How the pieces fit:
- A place puts its body at the origin, always 6.371 scene units in radius (the Earth's size
  in the tracker), so camera limits and close-up ground behave the same everywhere and GPU
  precision is never asked to hold a Mars orbiter's position measured from the Sun. The
  solar system is drawn at TRUE SCALE, 1 scene unit = 1,000 km for distances and sizes alike
  (`space/mapScale.ts`; see "The solar system at true scale" below, which replaced the
  logarithmic squeeze `mapRadius`, `MAP_SIZE`, the enlarged bodies and the shrinking of dots).
- `bodyMesh.ts` is one shader for every body: a few numbers per body (`LOOKS`) for haze, limb
  and rim; shadows worked out per pixel from geometry (a moon's shadow on its planet, a planet's
  on its moon, rings on Saturn and Saturn on its rings) rather than from a shadow map, so they
  cost a few dot products on any machine; the Sun has its own. The Earth (as a place, and its
  globe on the solar system) wears the tracker's own night-lights texture, not a copy:
  `Globe.nightLights` resolves once the globe has it (after the catalogue: "Loading order" in
  `render/globe.ts`) and reaches `SpaceView` through `PlacesHost.earthNight`. It is never in
  `MAPS`, so `soften`, `release` and the least-recently-used limit cannot free it; never
  dispose of it in a view, or the tracker's globe goes dark at night. It was loaded the
  ordinary way (stored south row first), so the body shader turns it over (`uNightFlip`, set by
  `setExtras` from the texture's `flipY`). The DAY map is the globe's own as well since 1.0.4
  (`Globe.followDay`, `PlacesHost.earthDay`, `EARTH_DAY` in `spaceView.ts`), whatever size the
  globe holds: the globe tells its followers when its 4096 map replaces the 2048 one
  (`sharpenDay`), BEFORE it disposes of the old one, and every Earth mesh changes over (a
  disposed texture still in use is quietly sent to the graphics card again). Same rules: never
  in `MAPS`, never disposed of in a view, turned over by `uMapFlip`. The marker's `_s` atlas is
  unchanged. A place used to load a 2048 copy of its own (11 MB of graphics memory) and on High
  the 4096 one a second time (43 MB). The CLOUDS stay the views' own copy, on
  purpose: the globe keeps its cover as plain numbers, the body shader needs it as sRGB, which
  the graphics card turns into linear light texel by texel before it averages them. Decoded
  after averaging instead, the cover of a far-off Earth came out a third to a half fainter.
  The globe's own cover is one channel on the graphics card (`RedFormat`, R8: 11 MB, not 43;
  every shader reads `.r`).
- `main.ts` asks `places.away` (the tracker is not being drawn at all: its simulation,
  screening and globe do not run) and `places.elsewhere` (the visitor is not in the tracker:
  its shortcuts and picking are off). `step()` calls `places.lead()` before the tracker's
  camera moves and `places.follow()` after, because in a dissolve one camera follows another.
- "The Earth as a place" is only the far view that holds what is beyond Earth orbit (Webb, the
  L1 craft, a passing asteroid); the tracker and it are the same world in the same position,
  so going between them is a dissolve with no move. An asteroid of the fly-by list is given to
  the views as a `Craft` with `passing` set (`rockCraft` in `places.ts`).
- The solar system names only a dozen well-known craft (`HEADLINE`) and draws only the paths
  of the five leaving for good (`LEAVING`): with every dead probe named and ringed, the inner
  planets were buried.
- Share links: `#place=mars`, `#place=system&at=jupiter`, `#craft=webb`.
- **The solar system is the tool; the Earth is the place in it with the most going on.** The
  owner's words, and the test for every piece of interface here: nothing may read as a
  separate "mode" or make the Earth the "main" view ("Back to Earth" was removed for that
  reason). Every world has the same top bar, the same menu column and menus, the
  same kind of card as a satellite's inspector, the same Layers, Settings, views and monitor.
  When data for another world gets richer, it is added INTO these same parts.
- **Where you are is a path in the top bar** (`#path`, drawn by `Places.drawPath`): "Solar
  system / Earth", "Solar system / Jupiter / Europa". The last name is where the visitor is
  (a click puts the usual view back); each name before it is one step out; on the solar
  system a world the camera has gone up to is added in amber as the way in. It replaced an
  amber "Solar system" button, a "System" entry in the rail's View group and a round button
  on phones, each of which the owner found too small, too hidden or too much like a feature.
- **The logo resets the view of the world you are AT** (`goHome` → `places.resetView()`):
  usual view, nothing selected, no panel, clock back to now. It does not go to the Earth.
- **On the solar system a world is captioned in the picture** (`#place-hud`): its name, one
  line of where it is, "Enter <name>" (also the Enter key, a second click, or zooming in),
  and its moons as plain links. This replaced a side card with a "Go to the Moon" button,
  which the owner called "super AI and elementary". Keep it words in the picture: no box.
- **Everything else gets the card, built from the inspector's own parts** (`#place-card`
  uses `.insp-head`, `.insp-hero`, `.acts`, `.tabs`, `.telemetry`, `.kv`): a craft has Live /
  Orbit / Facts, a world Now / Facts / About, a landing site Site / About. The switches
  (`#pc-acts`) are the tracker's own settings (`orbitPath`, `groundTrack`, `footprint`,
  `model`); `SpaceView` draws the ground track in the body's turning frame (a child of its
  mesh) and the footprint as the circle acos(R / r) from the point under the craft.
- **Views at every world** (`data-place-view` / `data-map-view` buttons in the rail's View
  group, keys 1–4, `SpaceView.goView`): whole, close, night, moons; on the solar system
  whole, inner, above.
- **A close-approach monitor at every world AND on the solar system** (`ui/placeWatch.ts`,
  `#panel-watch`, Tools → Close-approach monitor or C, G for the cells): the craft in flight there (on the
  solar system: the craft round the Sun, with cells 10,000 times wider, 1–100 million km, each
  a true cube, the solar system being at true scale) go through the SAME
  `hashedPairs`, once a second,
  with a cell as wide as the alert distance; a 24-hour look-ahead hashes every 30 s with
  cells widened by what two craft can close in one step and narrows each candidate by thirds;
  "Screening cells" (the tracker's own switch, `G`) draws the occupied cells
  (`SpaceView.setCells`). It finds something only now and then: that is the true state of
  things out there, and the panel says so.
- **Nothing is set up during a change of scene** (the owner noticed frame drops): the solar
  system is built and drawn once out of sight ~10 s after start-up, and never before loading is
  done (`Places.started`, called by `boot()`; `SpaceView.prewarm`: a
  render into a 32-pixel buffer compiles shaders and uploads shapes); a world's place is
  built while the camera goes up to its dot (`Places.prepare`), not when the visitor goes
  in; maps are decoded off the main thread (`createImageBitmap`) and uploaded in an idle
  moment (`renderer.initTexture`) before anything draws with them; the second picture of a
  dissolve is not multisampled; the page's classes (rail, path) change when a move STARTS
  (`Places.chrome`), because restyling the page costs a frame; a view that has been left is
  kept, not torn down. Do not move any of this work back into the move.
- **The camera can never be inside a world** (`moveCamera` pushes it out to just above the
  ground of any body it enters): turning the view round something that stands on the ground
  used to swing it down through the surface. Things on the ground are placed 0.14 % above
  the radius, because the close-up ground is drawn as patches lifted up to 0.11 %.
- **The solar system at true scale** (6 Dec 2026; `space/mapScale.ts` is the geometry, pure and
  checked by `scripts/check-scale.mjs`; `spaceView.ts` draws it). An astronomy professor
  reviewing Apsis for HPU's Culp Planetarium said the proportions and orbits on screen were not
  accurate. He was right about the drawing (the maths was already JPL's): distance was squeezed
  by a logarithm, bodies were drawn at invented sizes, moons stood "beside" their planets and
  dots shrank and grew with the camera. All of that is gone, and these rules replace the
  earlier ones ("a moon is placed from its planet's FULL size", "a planet whose moon is being
  looked at stays at least half size", the shrinking of a nearby dot, `MAP_SIZE`, `mapRadius`,
  `mapPoint`):
  - **Nothing is ever drawn larger than it is.** True radius, true distance, every moon of
    `BODY_LIST` at its true place, orbit lines sampled from the ephemeris (`orbitLine`, evenly
    in angle, with the body's own position threaded into the line every frame so the line
    passes through it). Do not "help" a small body by scaling it; that is what the markers are for.
  - **Markers stand in for what is too small to see** (`buildMarks`, one `THREE.Points`): a
    fixed size on screen. Since 1.0.3 a body's marker is a tiny PICTURE of it, worked out per
    pixel of the point sprite: a globe with its own map (an atlas of the 256 px `_s` maps),
    lit from the Sun's true direction and turned as the body is, Saturn with its rings in
    proportion; 11 px for every planet, 7 px for a moon or dwarf planet (a lit ball in its
    colour where there is no map, and on 'fast'). It is a symbol, the same size for every
    planet: never grade marker sizes by planet size. **Layers → Planet pictures**
    (`planetPictures`, on by default; `SpaceOptions.pictures`, the `uPictures` uniform) turns
    the pictures off for the plain dots of before (a planet's colour, 11 px; a moon's white, 9):
    the owner found the pictures "a little enlarged" and wanted the dots kept as the realistic
    choice. The amber dot for a craft. No outline and
    no glow round any of them (planets had coloured rings at first; the owner disliked them as
    a highlight round every planet). Faded out by the shader as the true disc grows from 6 to
    10 px, per camera (the dome has its own: `uPxPerRad` is set as each camera draws). Close up
    on the solar system a body whose disc is over 100 px across is given its full map, and the
    small one again (the full one freed) once it is far off (`survey`, `soften`). A moon's marker, name and orbit wait until it is 20 px
    clear of its planet. Names: Sun > planets > craft and dwarf planets > moons > small bodies,
    ties to the nearer; a name that cannot go under its marker tries above it.
  - **Picking is done on the canvas, not on the name tags** (`pick`; the tags have
    `pointer-events: none`): marker and name are one chip at least 24 px tall (44 for a finger);
    then a body's disc; then the nearest marker within 25 px (32 for a finger), a few pixels
    being added for rank. A tap is at most 5 px and 0.5 s, timed by the events' own time stamps
    (on a slow machine the two handlers run a frame apart). Under the pointer, what a click
    would choose has its MARKER grown (a body's globe by a quarter, a craft's dot by half;
    eased, about 0.1 s; the body being looked at too) and its name turned white;
    no glow (the owner asked for a small size increase instead of the glow, 6 Dec 2026). Only
    the marker grows: a body's disc is never drawn larger than it is. On a touch screen it
    happens under the finger while it is down.
  - **The numbers are too big for the graphics card**: positions are kept in 64 bits from the
    Sun (`Item.at`) and handed over from a floating origin kept on the point the camera looks
    at (`origin`, `rebase`; `controls.target` is always the scene's origin on the solar system).
    Orbit lines are measured from a point within 64 radii of their body (`rebaseOrbit`). Never
    put a Sun-centred coordinate into a buffer or a shader uniform.
  - **Depth is set every frame** (`tuneDepth`): near plane at `NEAR_SHARE` (a tenth) of the way
    to the nearest surface, far plane beyond the farthest thing; the camera is flagged
    `userData.depth` so `SceneKit.tuneNear` leaves it alone (the dome's cameras set their own
    near plane from it, `render/dome.ts`). **Only on the solar system**: a place keeps the
    ordinary range `buildPlace` gives it, with `tuneNear` following the camera in. `build()`
    once ran `tuneDepth` for places too, which froze a place's near plane at its first value
    (over 1,000 km at Mars) and cut a clicked craft, its model and the ground out of the
    picture (the owner: "the camera moves into the planet"). Half the way gave finer
    depth but cut off orbit lines that ran towards the camera. Saturn's rings work out in their
    own shader which part the planet hides, because from beside Phoebe one step of depth is
    wider than Saturn.
  - **Select, then go**: a click selects; the camera then flies along van Wijk and Nuij's
    zoom-and-pan path (`zoomPath`), longer for longer ways, to 5 radii (or 1.3 times what fits
    the body and its rings) on the sunlit side. The wheel zooms by a share of the height above
    the focus body's surface. The dome's calm camera still decides what the dome sees.
  - **"Enlarge bodies (not to scale)"** (`enlargeBodies`, a Layers tile, off by default) is
    the one sanctioned untruth, WorldWide Telescope's scheme: planets ×300, the Sun and moons
    ×31, each moon pushed outward by what the two bodies grew so it can never be inside its
    planet; every name says "×N"; distances from the Sun stay true. `Item.base` is the true
    radius in scene units, `Item.radius` the drawn one (`base × grow`).
  - **What is still not to scale is said in the interface or in docs/DATA.md**: a selected
    craft's 3D model (its card says so), the markers, the Sun's glow. If you add something that
    is not at its true size, label it.
- **Layers away from the tracker** (`SpaceOptions`, set from `applySettings`): the sky tiles
  and the selected craft's switches (`data-everywhere`), the ground (`data-place`: not on the
  solar system), and a group that exists only out here (`data-away`): Planet orbits, Craft orbits, Names,
  Spacecraft, Landing sites, Every craft on the solar system (`spaceOrbits` for planets and moons, `spaceCraftOrbits` for craft, separate at the owner's request; `spaceNames`,
  `spaceCraft`, `spaceMoons`, `landingSites`, `spaceAllCraft`). The solar system has no menu of planets, but
  it has every menu of the column: the owner asked to be able to turn the orbits off there, and
  then for the dome and the tools everywhere.
- **Landing sites** (`space/sites.ts`, `Site`) are given to the views as craft that stand on
  the ground (`siteCraft`, `Craft.site`), like passing asteroids: a dot, a name once the
  camera comes down to it, a card. Listed under "Landing sites" in a place's Explore panel.
- **Constellation names** away from the tracker are the tracker's own (`host.figures()`,
  the same `.sky-label` style), behind the same "Sky names" switch.
- **Names keep clear of the interface** (`ui/keepClear.ts`, 1.0.4): a constellation's name, a
  satellite's name tag and a name in a space view fade out (`is-under`) where they would lie on
  the status line, the time capsule, the top capsules, the column, an open sidebar or card, the
  place caption or the browse bar ("CANIS MAJOR" sat on the status line). The boxes of those
  parts are read only when the layout changes (a resize, a class on `<body>`, the end of a
  transition in `#hud`, a part changing size); each frame is a few comparisons per name. A
  name's size is measured once (`render/nameSize.ts`); a satellite's tag width is estimated
  from its length. A space view's name tries above its marker before it goes.
- **Zooming past the edge of a view** carries on into the next: the wheel, and on a phone a
  pinch that begins at the limit (`pastEdge` in `SpaceView`, `pastTheEdge` in `main.ts`).

Never verified on real hardware: how the dissolve and the long zooms feel on a phone's GPU.

## Beyond Earth orbit (`src/space/`): data and maths

Everything outside this folder knows only objects in Earth orbit. `src/space/` adds the Sun,
planets and moons ("bodies") and the spacecraft CelesTrak cannot describe ("craft").
`src/space/types.ts` is the contract between this layer and whatever draws it.

- **One frame: ICRF / J2000 equatorial, kilometres, Unix ms.** x → the equinox, z → the
  celestial pole. It is within a third of a degree of the TEME frame SGP4 gives the tracker,
  so the same scene conversion applies: ICRF `(x, y, z)` → scene `(x, z, −y)`.
- **Clock.** The app's clock is UTC; orbits run on uniform time, 69.184 s ahead
  (`TT_MINUS_UTC_MS` in `ephem.ts`, the same constant in `scripts/horizons.mjs`). Horizons'
  vector tables are tagged in TDB; every script converts at the edge.

```
scripts/deep-craft.mjs (the facts: name, aliases, agency, launch date, model, DSN codes)
        │ scripts/fetch-deep.mjs ── JPL Horizons state vectors (scripts/horizons.mjs: one request
        │                           at a time, ≥ 1.1 s apart) + JPL CNEOS fly-bys and fireballs
        ▼
public/data/deep.json (DeepData)          scripts/fixtures/deep-reference.json (Horizons' own later positions,
        │                                  same download: what check-deep compares deep.json against)
        ▼ space/deep.ts: loadDeep() (once; also hands the moons' fresh orbits to ephem.ts)
craftPosition(craft, t) → km about craft.centre      bodyPosition / bodyRelative / bodyAxes (space/ephem.ts, pure maths)
```

- `bodies.ts`: `BODIES` and `BODY_LIST`, 45 bodies: the Sun, eight planets, Pluto and 35
  moons (every one Horizons can place that is round or well known). Radius and GM from JPL's
  satellite tables, periods and discoveries from NSSDC's fact sheets; `discovered`, `tempC`
  and `air` only where there is a real answer. GM of a giant planet is the planet alone
  (used for things orbiting close to it). `visitable` is true exactly when `imagery.ts` has
  a map (the check enforces it): 31 bodies; fourteen small moons are plain coloured balls.
- `ephem.ts`: planets from VSOP87 (Bretagnon & Francou; the series truncated in the generated
  `planetSeries.ts`, regenerated with `node scripts/make-deep-fixture.mjs --planets`) for
  1900–2100 — within 0.6″ of Horizons for Mercury to Saturn, ~2″ for Uranus and Neptune —
  and JPL's "approximate positions" table (1800–2050) outside that and always for Pluto
  (`planetByTable` keeps the old method for comparison); the Earth is VSOP's own; the Moon is a 70-term series
  (Meeus ch. 47) precessed to J2000. Rotation is the IAU model per body (`ROTATION`, with the
  periodic terms in `NOD`), every constant checked against Horizons; the Earth uses GMST
  carried back through precession; nine moons with no model (Hyperion tumbles; Janus and
  Epimetheus; Himalia, Nereid, Pluto's small four) are locked to their planet. Everything
  here must stay importable by Node (no DOM, no three.js) and cheap: the 3D side calls it for
  a planet's whole family each frame.
- `moonOrbits.ts` is GENERATED (`node scripts/make-deep-fixture.mjs --fit`, from sixty years
  of Horizons positions; `--cache <folder>` keeps the samples so the fit can be reworked
  without asking again). Each moon is an ellipse whose plane swings round a fitted axis
  (`axis`, `nodeRate`), whose long axis turns (`periRate`), and whose longitude carries slow
  sine waves (`swing`: Mimas ±44° over 71 years with Tethys, Janus and Epimetheus trading
  orbits every 8). A few have a changing shape (`wobble`: Himalia, Hyperion, Phoebe, Nereid),
  and Pluto's four small moons orbit the centre of mass of Pluto and Charon (`partner`). Lessons
  that cost time: a fixed plane was 1–2° wrong for Phobos and Triton; the fit's own residual
  hid a bug that the independent fixture showed at once (always run the check); measured
  from Pluto's centre the small moons have no usable ellipse at all.
- **The table beats a download inside its span.** deep.json carries each moon's osculating
  ellipse, but `setMoonElements()` uses one only if the download falls outside 1996–2056:
  one moment's ellipse carries that moment's passing disturbances (ten days on, a downloaded
  Mimas is 0.5° out and Pluto's small moons 2°, the table a tenth of that).
- **Motion has three forms** (`Motion` in types.ts): `elements` (Kepler; hyperbolas have
  `aKm < 0`, `e > 1`; orbiters carry optional measured `rates`, applied as a turn about the
  PLANET's pole: in ICRF a plane precessing about Mars's pole changes inclination and node
  together, and a first version that advanced the ICRF node was 10° out after a week),
  `samples` (Catmull–Rom through equal steps, held at the ends) and `surface` (a latitude
  and longitude turned with `bodyAxes`). Always go through `craftPosition` / `motionPosition`
  (a fly-by's path is a Motion about the Earth); do not re-implement them.
- fetch-deep builds each orbit from Horizons' position and velocity with the SAME GM the
  browser propagates with (`stateToElements`), so the round trip is exact at the epoch. A
  craft "round the Sun" that is inside a planet's sphere of influence at that moment (a
  gravity assist, an arrival) is given about that planet instead. A craft Horizons cannot
  place keeps the orbit the previous file had for it (or is skipped) with a log line; the script
  never fails a build. **Horizons answers ZEROS, not an error, past the end of some trajectory
  files** (Parker Solar Probe since 22 Nov 2026): `knownStates` drops such states and carries the
  orbit forward from the last real one in the 90 days before; `tidy` refuses to write an orbit that
  is not numbers. The app checks too (`usableMotion` in `space/deep.ts` leaves out such a craft;
  `tuneDepth` skips a position that is not a number): one NaN blanked the whole solar system.
- `imagery.ts`: one map per visitable body (2:1, longitude 0 in the middle, east right) in
  `public/textures/space/`, each with a 256 px `<name>_s.jpg` beside it for the solar-system
  view, made by `scripts/build-space-maps.py` (run by hand; Pillow), plus NASA Trek tile
  layers whose deepest level and CORS header were checked. `IMAGE_CREDITS` must be shown
  wherever credits are: the Solar System Scope textures are CC BY 4.0. Rules the script
  follows: a map from anywhere but Trek is lined up against the Trek layer of the same world
  by where its craters fall (`line_up`: it found NASA's colour maps of Saturn's moons half a
  turn out, and the Mimas one a further 3.9° out, an older zero of longitude); parts no
  camera has seen are one flat average tone in the FILE, never black and never invented terrain
  (`fill_unseen`; the app draws a guess over that tone at run time, see "Third polish pass"); a map is bundled only if its public-domain status was confirmed at the
  source (which is why Mimas and Rhea come from NASA's colour maps, used in grey, and not
  from the DLR mosaics Trek serves as their tiles; and why Deimos has no map).
- **The Earth's own maps** (`public/textures/`: night lights, clouds, relief, water mask) are made
  by `scripts/build-earth-maps.py` (run by hand; Pillow and NumPy) from NASA and NOAA
  public-domain originals, whose addresses its header gives. They replaced the copies that came
  from the three-globe library's examples, which named no source or licence (every bundled
  file should have its source on record). Formats and sizes did not change, so nothing that reads
  them did. The day map is still the three-globe copy: it is NASA's Blue Marble Next Generation
  (checked against GIBS), and the script's header says how that was checked. Over polar ice the
  clouds are a per-latitude average (white cloud on white ice cannot be measured). Credits:
  the Earth rows of `IMAGE_CREDITS` and the About sheet.
- `sites.ts`: `SITES`, the 32 historic landing sites (Moon, Mars, Venus, Titan), each
  coordinate from a primary source named in the file's header. Not for craft that deep.json
  already stands on the ground. Ids are used in share links: do not rename them.
- Craft facts live in `scripts/deep-craft.mjs`. `arrived`, `ended` and `massKg` are filled
  only where a primary source confirms them (the header says which); after editing run
  `node scripts/fetch-deep.mjs --facts`, which rewrites the facts in deep.json without the
  network. `--only-new` asks Horizons only for craft or moons the file lacks.
- `skyEvents.ts`: eclipses (solar: Besselian-style shadow cones on the WGS84 ellipsoid;
  lunar: Danjon's 1 % shadow enlargement, as Espenak's canon), Mercury/Venus transits, and the
  Galilean moons' shadows and transits on Jupiter (IAU 1-bar ellipsoid, light time applied).
  `skyEvents(from, to)` is what the bell calls (cached per lunation / conjunction / 4-day
  Jupiter block: ~12 ms cold, < 1 ms after). `rare` = worth an alert (Earth eclipses, planet
  transits); Jupiter events are routine. Evidence: `scripts/check-sky-events.mjs` against NASA's
  eclipse and transit catalogues (2023–2032, 2000–2045) and IMCCE's Galilean tables for
  2026–27 (`scripts/fixtures/galilean-imcce.json`); the timing limit is `ephem.ts`'s planetary
  table (Callisto runs ~2 min late), not the geometry.
- `dsn.ts`: `watchDsn()` polls NASA's DSN Now XML once a minute only while something
  watches. `showers.ts`: twelve annual showers; peaks solved from the Sun's longitude.
- **The evidence** is `scripts/check-deep.mjs` (part of `npm run check`): it compares the
  ephemeris with `scripts/fixtures/deep-truth.json` (Horizons, twelve dates 2024–2030: every
  planet and moon, and the orientation of all 36 bodies that have a rotation model) and
  deep.json with the reference file, and prints the worst errors; it also checks the maps,
  their small copies and the landing sites. If you change `ephem.ts`, run it. To add a moon:
  `BodyId`, `BODIES`, `BODY_LIST`, `BODY_CODE` in `horizons.mjs`, then
  `make-deep-fixture.mjs --fit` (adds it to the fixture and refits the table) and
  `fetch-deep.mjs --only-new`. To add a craft: a row in `deep-craft.mjs`, then
  `fetch-deep.mjs --only-new`. Commit deep.json and deep-reference.json together (the check
  refuses a mismatched pair).
- A jump inside Horizons' own trajectory (two mission files that do not join) shows up in
  the sampled-path check; it is detected, reported and not counted. Do not "fix" it by
  loosening the 1,000 km tolerance.

## Feature modules (`src/features/`)

Features added after the core do not live in `main.ts`. Each is one file in `src/features/`
exporting `install…(app)`, and talks to the rest of the program only through the `App`
interface in `src/ui/app.ts` (getters, actions, `on…` hooks). `main.ts` builds the single `app`
object and calls every installer inside a try/catch, so a broken extra cannot stop the
tracker. Each module draws inside an empty element reserved for it in `index.html`; a reserved
`<details data-feature>` section stays hidden while its body is empty.

| Module | Draws in | What it does |
| --- | --- | --- |
| `radio.ts` | `#insp-heard` (Live tab), `#insp-radio` (Passes tab) | SatNOGS "last heard", transmitters, Doppler shift at the ground station. Reads `public/data/radio.json` only; never calls SatNOGS |
| `changes.ts` | `#changes-body`, `#insp-fresh` | Orbit changes between two downloads (`changes.json`, or compared in the browser after "Download current elements"); data age and catalogue status of the selected object |
| `weather.ts` | `#weather-body` (in "Lowest orbits") | NOAA solar flux and Kp in words; feeds `ui/feed.ts` → `data/decay.ts` for the "time left" estimates |
| `launches.ts` | `#launches-body` | Launch Library 2 list with countdowns; pads on the globe (`render/padMarkers.ts`) only while the section is open |
| `tonight.ts` | `#tonight-body` (moved into its own sheet in the phone sky view) | Bright passes in the next 24 h from the visitor's own position, computed in `worker/tonight.worker.ts` only when asked |
| `report.ts` | `#enc-export` | Close-approach report (new tab, or a saved file if the tab is blocked) and CSV |
| `growth.ts` | `#growth-body` | Year slider; registers one filter with `app.setFilter('growth', …)`; cleared by Home (`app.onHome`) |
| `commands.ts` | nothing of its own | Places, times, clock speeds and actions for the search field: one source registered with `app.addSearch`; `commandParse.ts` holds the grammar of times and speeds |
| `flybys.ts` | `#flybys-body` | Asteroid fly-bys from deep.json, soonest first (real clock); choosing one calls `app.jumpTo` |
| `fireballs.ts` | `#fireballs-body` | Recent fireballs from deep.json; marks on the globe (it reuses `PadMarkers`) only while the section is on screen |
| `showers.ts` | `#showers-body` | Meteor showers active / next on the SIMULATED clock (`space/showers.ts`); rebuilt when the simulated day changes |
| `dsn.ts` | `#dsn-body` | Live Deep Space Network links (`space/dsn.ts`): one read 4 s after start for the tile, then once a minute only while on screen |
| `ascent.ts` | `.ascent-tags` (its own layer), objects in `app.eciGroup` | Estimated climbs of launches (`data/ascent.ts`) on the simulated clock; `watchLaunch()` is used by `launches.ts` and `bell.ts` |
| `launchWindows.ts` | a strip under each listed launch and on its card (`setLaunchRowExtra`, `setLaunchCardExtra`), `#windows-body` (Tools → Launch windows) | Which lift-off times of a window keep clear of what is in orbit, screened in `worker/cola.worker.ts`; the planner flies a chosen minute with `watchLaunch()`. See "Launch windows (1.0.4)" |
| `bell.ts` | `#bell` (the time capsule) and its popup `#bell-pop`; `#bell-list`, `#live-foot` and the badge `#bell-dot`, which it moves into the Live sheet on a phone | Three kinds of row on the REAL clock: alerts (a launch in flight or within 20 min, a shower within a day of its peak, an asteroid within 6 h; counted on the bell's badge), ongoing (DSN contacts, a shower in its active weeks: routine, never counted, the owner's rule) and coming up (next launches, asteroid, shower peak); each row goes there (`app.showDeepCraft`, `app.goEarth`). Launch list through `loadLaunches()` (its hour-old copy, so at most one request an hour), DSN feed once every 5 min while the tab is visible |
| `dome.ts` | `#dome-body` (Tools → Planetarium dome, at every world, computers only), `#dome-chip` (the time capsule) | The planetarium dome: a second window drawn as a domemaster fisheye (`render/dome.ts`) from a calm camera of its own, with names, "View here" over this window, recording, calibration, and a display on another computer that the operator can reload. See "The planetarium dome" |
| `skyPaths.ts` | a switch in the sky view's banner (`app.addSkyControl`), a faint button over a phone's full-screen sky, and the times of a pass in `#labels` | Satellite paths in the sky view: a streak behind every satellite above the horizon and the selected one's whole pass. See "Satellite paths in the sky view" |

To add a feature: write the module, reserve an element if it needs one (in the Live or Tools
menu: a row `.row[data-open]` and a `<details class="sec" data-section>` in that panel), add one import and one name
to the installer list in `main.ts`, extend `App` only if the module needs something new, and
add its entry to `featureList.ts`.

**A feature module must ask `app` about the program's state, never the page.** The command bar
(since folded into the search field) once decided whether it could open by testing
`document.getElementById('landing')`; when the home page stopped being removed from the
document, the bar silently never opened again. The search field's shortcut asks `app.ready()`.
If a module needs to know something `App` cannot tell it, add a getter.

## Loading in pieces (`vite.config.ts`, the end of `main.ts`)

The owner's condition for splitting the code: nothing may ever wait on a download at the moment
it is used. So:
- three.js and satellite.js are chunks of their own (`codeSplitting` groups): they rarely change,
  so a returning visitor re-downloads only the app's code after a deploy.
- Everything the first file needs that a feature module imports too (the 3D models, the
  inspector, the ephemerides, `dom.ts`…) is ONE chunk, `shared` (the `$initial` tag, shared by
  at least two importers). Left alone the bundler made a file for each set of importers, and
  the page asked for eighteen scripts before it could start (Dec 2026 speed pass: now four).
- The feature modules are `import()`ed in parallel as soon as `main.ts` runs (`FEATURES`) and
  installed together, in order, when all have arrived — long before the home page or loading
  screen lets anyone reach them. Because they can arrive after the catalogue, `onCatalog`,
  `onFacts`, `onSelect` and `onEncounter` tell a late listener the current state at once.
  (Settings are not replayed: features only ever reacted to changes.)
- The share window's QR library (`warmShare`) and the contact timeline are fetched by
  `warmLater()` in idle moments once loading is done, and made on first use.
- The first screen's two faces (Inter with its optical sizes, `inter-latin-opsz-normal`, and Space
  Grotesk; Latin files) are preloaded from the
  built `index.html` (`preloadFirstFonts` in `vite.config.ts` writes the hashed names), so they
  arrive with the stylesheet instead of after it. Manrope and JetBrains Mono are not: they are
  not on the first screen. A font that changes name or subset needs that plugin's patterns.
- Do NOT turn something the first frame needs (the globe, Places, the models the loading
  screen warms) into a dynamic import. Do not group `src/features/` into one manual chunk
  either: shared modules get dragged in with it and the main file then imports it eagerly
  (tried; it put three.js inside "features").

## Launches as they happen (`data/ascent.ts`, `features/ascent.ts`, `data/fresh.ts`)

- **No one publishes a rocket's live position**, so a climb is a MODEL and always says so:
  `planAscent(launch)` takes the pad, the time to the minute and the target orbit from Launch
  Library 2 (`orbit`, `family`, `webcast` were added to `Launch`), picks an inclination (the
  Station's for an ISS trip, known constellations by mission name, a pad's usual direction by
  site, else due east), the azimuth from sin Az = cos i / cos φ (southward at pads that
  cannot fly east), and a typical ~9-minute climb (height on an S-curve, speed ∝ t^1.4, range
  the integral of speed). It is computed in the inertial frame frozen at lift-off and coasts
  round two orbits after the burn. `ascentState` is pure: test it in Node.
- `features/ascent.ts` draws it on the SIMULATED clock, from an hour before lift-off: the path
  (flown part bright), a model (`rocketKind`: the family's model if one exists, else
  `launcher`/`rocketbody`; the upper stage alone after staging), a glow while burning, and a
  card with T+, height, speed, the stage, the basis of the estimate, Follow (`app.follow`)
  and Watch live (the listed webcast, else a search). `watchLaunch(launch)` (exported; used by
  the launches list's "Preview / Watch / Replay the climb" and the bell) moves the clock to
  just before lift-off when needed.
- `data/fresh.ts`: launches of the last three days found in the catalogue (by international
  designator, dated by the SATCAT facts; newer than the facts = new). `cloud.setFresh` makes
  them larger and mint without dimming anything; `labels.setFresh` names each launch's lead
  object "New ·". Layers switch `newLaunches`; the bell lists them as ongoing.

## Launch windows (1.0.4): lift-off times that keep clear of what is in orbit

Launch collision avoidance (COLA): which lift-off times of a window would bring the climb too
close to something already up. Shown in two places: under each listed launch and on its card's
Mission tab (`setLaunchRowExtra` in `features/launches.ts`, `setLaunchCardExtra` in
`features/launchCard.ts`: two small hooks, the feature fills them), and the planner in Tools →
Launch windows (`#windows-body`). Where things live:

| File | What |
| --- | --- |
| `data/cola.ts` | the rule's citation (`COLA_RULE`, `COLA_RULE_URL`), object kinds (`colaKind`), "then and now" years (`sinceYear`, `BREAKUPS`), the planner's pads (`PADS`, each with its source and the directions it may fly), orbits (`ORBITS`, `planOrbit`), `plannedLaunch`, `windowOf`, `closuresOf`. No DOM |
| `hashing/cola.ts` | `ColaScreen`: the screening itself, hashed or brute force (the check runs both); its header is the method |
| `worker/colaJob.ts` | one job: lift-off times, the vehicle tracks, the reach filter, the catalogue sampled with SGP4 + Hermite (`SgpCatalogue`). Pure, so Node runs it in the check |
| `worker/cola.worker.ts` | the worker: the catalogue once (`init`), then jobs in 40 ms slices, progress every 150 ms, `cancel` |
| `features/launchWindows.ts` (+ `.css`) | the worker client (one queue, the planner's job first), the strip, the words under it, the planner |
| `data/`, `render/`, `features/windowView.ts` | the window drawn in the picture: see "The window in the picture" below |

- **The rule** is the FAA's, 14 CFR 450.169 (cited in the code and in the small print under every
  strip): (a) 200 km from an inhabitable object, 25 km from an active satellite, 2.5 km from
  debris (spheres; the rule also allows a collision-probability test, which needs the
  covariance public elements do not carry); (b)(2) and (d) from the moment the vehicle passes
  150 km, for at least 3 hours after lift-off; (c) the object a launch is going to meet is not a
  conflict (an ISS trip, from the listed orbit "ISS" or the planner's preset, does not count
  what is at the station, `atStation`: the 'Space Stations' category within 0.6° of the
  Station's inclination, less the "ISS OBJECT" small satellites let go from it; Tiangong
  likewise). Kinds (`colaKind`): inhabitable is a station's modules and the crew vehicles (Soyuz,
  Crew Dragon, Shenzhou), not the cargo craft or the ISS OBJECTs that the same category holds
  (the first version counted those at 200 km, and they filled the lists with red); debris is the
  Debris category, SATCAT types DEB and R/B, and payloads SATCAT lists as dead; everything else,
  including objects with no facts, is a satellite (the stricter of the two; the UI says so).
  A station's modules pass at one moment and distance: the closure list shows them as one line.
- **Method** (`hashing/cola.ts` header): candidate lift-offs every 30 s (every 60 s past a 2 h
  window; a window listed as instantaneous or missing is screened 30 min either side of T-0 and
  says so; at most 4 h). Each candidate's vehicle is `planAscent` with that lift-off
  (`ascentState`: the model climb in the inertial frame frozen at lift-off, then the coast),
  screened from 150 km to T+3 h. The catalogue is stepped in ABSOLUTE time, 30 s a step, over
  the union of all candidates' spans: each step's positions are worked out once for all
  candidates and filed in two `SpatialHash` grids (crewed stations: cell 200 + 6 + 19 km/s × 15 s
  = 491 km; everything else: 25 + 6 + 285 = 316 km: the distance, a margin, and what two things
  can close in half a step). Each candidate still flying queries its 27 cells; a pair is solved
  for its straight-line closest approach within the step and kept under the distance + 6 km;
  survivors are refined on exact positions (SGP4, `ascentState`) by golden section and the
  step's edges, and the closest per (lift-off, object) is kept.
- **What makes it fast enough**: the reach filter (an object whose perigee is above the climb's
  highest point + distance + 75 km, or whose apogee is below 150 km − distance − 75 km, cannot
  qualify and is not propagated at all: a climb to a 210 km parking orbit keeps about a hundred
  objects, one into a 550 km shell three quarters of the catalogue), SGP4 only every 240 s with cubic Hermite between (position and velocity at
  both ends; worst error 125 m in the check, inside the 6 km margin), and grids made once and
  cleared each step.
- **The proof** is `scripts/check-cola.mjs` (in `npm run check`): the rule's numbers; kinds;
  analytic crossing orbits found at the right time and distance; a synthetic catalogue of 3,000
  orbits where the hashed and brute-force screenings give identical conflicts; the REAL
  catalogue (every 5th object and the stations) through the whole worker path (reach filter,
  Hermite, hash) against brute force on direct SGP4 with no filter, for two launches: identical
  conflicts; the Hermite error; the planner's and windows' helpers.
- **Cost** (Dec 2026, the full catalogue of 19,572 objects, the worker's own code run in Node on
  the owner's PC while a game was running; every window's card also prints its own counts):
  a climb to a low parking orbit (200–220 km: the Station's, Starlink's insertion, a transfer
  orbit) keeps about 100 objects in reach; a 2-hour window (241 lift-off times, about 590 steps,
  170,000 hash lookups, 9,000 SGP4 runs) takes 0.3–0.8 s. A climb into a crowded shell (500–550
  km at 53°, sun-synchronous, polar) keeps 13,700–14,600: 1.1–1.7 million SGP4 runs and 2.2–2.7
  million pairs examined, where brute force would test about 2.5 billion, in 3–6.5 s for 2 hours.
  In headless Edge drawing in software (which takes the processor from the worker) the same
  windows took five to nine times as long. The strip fills in as each lift-off time is done, so
  the first answers come at once.
- **Then and now**: no second screening. The conflicts found are counted again without the
  objects launched after `thenYear` (the catalogue's year − 10) and without the debris of
  break-ups after it (`BREAKUPS`: Fengyun-1C 2007, Iridium 33 and Cosmos 2251 2009, Cosmos 1408
  2021). Objects that have come down since are in neither count, so it understates the past;
  the line's title says so.
- **Planned launches** are ordinary `Launch` objects with a `plan` (inclination, insertion
  height, south or not, the words of the basis), id `planned:…`; `planAscent` reads `plan`
  before guessing from the orbit's name. `features/ascent.ts` keeps a planned launch being
  watched (the service's list does not have it), never matches it with catalogue objects, and
  its card says it was planned in Apsis.
- **The pads** (`PADS`): coordinates from primary sources where there are any (SpaceX's Falcon
  user's guide for the Florida and Vandenberg pads, the FCC filing for Starbase), otherwise the
  source is named (`source`); the directions each may fly (`reach`, `reachSource`) are from the
  ranges' own documents where published. An orbit a pad cannot fly screens the nearest edge of
  what it can and says so ("97.6° is not flown from …"). A listed launch's pad takes a planner
  pad's rules when within 0.3° of it (`padOfLaunch`).
- **The look**: the strip is the accent for open, grey hatching for closed, red only where the
  closure is a crewed station, white for T-0 or the chosen minute; no glow. Words are calm: when
  half or more of a window is closed, one line says that fixed distances are the cautious form
  of the rule (a crowded shell, held for three hours, closes most of it). Never write it as danger.
- **Limits**: the catalogue is CelesTrak's active list and four debris clouds, not every tracked
  object; spheres only (no ellipsoids); a listed launch is screened only when its time is known to
  the minute and it is within 14 days of the elements' epoch, and its card warns when the
  elements will be more than two days old at lift-off.

### The window in the picture (Dec 2026)

A window being screened, or screened and on screen, is drawn in the picture by itself (no
button: the owner's wish): the planner's while the planner is on screen, otherwise the open
card's (its Mission tab); never two. It goes when that planner or card closes, when the window is
cleared or replaced, and on leaving the Earth (the Earth-only section closes; a watchdog
interval hides it too, as `app.onFrame` runs only in the tracker). Choosing a minute on the strip
moves the bright line; any minute of the planner's strip may be chosen (to see a closed one's
closest approaches), and Watch this launch is then disabled for a closed one.

| File | What |
| --- | --- |
| `data/windowView.ts` | the maths, pure (Node runs it): `climbAt`, `pickMinutes` (at most `MAX_LINES` = 48: the chosen minute, the first and last of every open and closed run, then evenly), `inertialPath`, `skyClimb` (appears, highest, leaves, engine off, minute ticks; null if never above the horizon). Its header is the identity below |
| `render/windowView.ts` | `WindowFan` (in `eciGroup`: thin lines, the pad as a small dot on `globe.earth`, closest approaches as white points, the blinks and the moving line of the animation) and `WindowSky` (children of `globe.earth`: the arc cut at the horizon with `SKY`'s test from `skyPaths.ts`, ticks, `.sky-label`s). Everything on `GUIDE_LAYER`, so "Hide orbit lines" on a dome hides it; dots are pixel-sized points, never spheres |
| `features/windowView.ts` | `makeWindowPicture(app)`: which window, the animation, the line of words under the strip (`.cw-pic-note`). `launchWindows.ts` calls it (`refreshPicture`); `main.ts` knows nothing of it |

- **Frames and the identity.** `planAscent` depends on time only through GMST, so a lift-off Δ
  later flies the SAME path over the ground (Earth-fixed: x_E'(t+Δ) = x_E(t)) and, in the inertial
  frame, the same path turned about the pole by ωΔ (0.25° a minute). The Earth view draws each
  minute's climb in `eciGroup` (where the rocket would really be at that minute, so a line meets
  the pad when the clock reaches its lift-off); the sky view draws ONE arc fixed to the ground,
  true for every minute, only the times changing. `scripts/check-window-view.mjs` proves both to
  millimetres and the sky arc against an independent topocentric computation (Cape Canaveral to
  the Station's orbit seen from High Point, NC).
- **The animation is the worker's real progress, never a show.** Its clock follows the
  screening's (`fraction` of the absolute 30 s steps), eased and taking at least 3.5 s for the
  whole window; a minute's line strokes out (0.4 s) once that clock has passed its three hours AND
  the worker says it is complete (`progress.complete`); a faint line runs through every rocket in
  flight at the moment being checked; each closest approach the worker has reported blinks once
  when the clock reaches it. Lines only ever grow while it runs (every n-th minute and the run
  edges among those done), then settle on `pickMinutes`. Per frame: a draw range, a uniform and
  one small buffer of positions. `prefers-reduced-motion` shows the result at once, and so does a
  window already seen to the end. Dimming the cloud to the objects in reach was left out: the
  main thread does not know that set, and `setHighlight` is shared with other features.

## Second polish pass (Nov 2026): what was added and the rules it brought

- **Rover paths are findable**: visible from ~2.6 Mars radii (not 0.6), always for the rover
  being looked at, and switchable on the rover's own card (`#pc-acts.is-ground`: "Path driven",
  the same `roverPaths` setting as Layers).
- **Time on the solar system**: away from the Earth the time bar swaps 10× and 100× (`.here-only`)
  for a day, a week, a month and a year a second (`.away-only`; `speedText()`), is wider on a
  computer and gives the speeds a row of their own on a phone (space.css), and a phone's world
  strip steps aside while it is open (`body.m-time-open`); back at the Earth anything faster
  than 1000× is brought down to it (`setAway`), with a toast. A long jump renews only the
  space views' PATHS (`SpaceView.refreshLines`), never a full rebuild (that reloaded every map).
- **The Moon's shadow on the Earth** (`render/eclipseShadow.ts`, `ECLIPSE_GLSL` in `globe.ts`,
  shared word for word by `tiles.ts`): per pixel, the share of the Sun's disc the Moon covers,
  squared for the screen; the precise Moon and Sun from `space/ephem.ts`, precessed to date
  (since Dec 2026 through `space/skyBodies.ts`, which also places the Moon the sky draws: they
  are one calculation); only near new Moon. During a central eclipse the track of
  the shadow's centre is drawn on the globe. Ground tiles must get the same uniforms or they
  hide the shadow (they did).
- **The bell** also has: the Space Station over the visitor (`findPasses`, only with their own
  location: `app.hasOwnLocation()`; an alert when it rises within 10 min and climbs ≥ 20°),
  opt-in browser notifications for alerts only (`apsis.bell.notify`, sent once per row `id`,
  remembered two days in `apsis.bell.sent`), eclipses a year ahead (worked out in an idle
  moment: ~35 ms the first time), and asteroids judged honestly: an alert only within two
  Moon-distances, "coming up" names the next one WITH a path, and one without says so.
  Choosing a solar eclipse flies there two frames after the clock jump (or the globe's turn is
  stale and the camera lands 26° off).
- **Launch climbs** also have: the booster's way down (`boosterState`: a droneship ~600 km
  downrange, or back to the turning pad when Launch Library says RTLS; `Launch.landing` is read
  when the service's detailed answer has it), "Now tracked: N objects at i° (the estimate flew
  at …)" once the launch's objects are in the catalogue, and share links.
- **Share links from features**: `app.addShareLink({ add, apply })`; `#launch=<id>&t=…` (a climb
  being followed) and `#event=<sky event id>` (an eclipse or transit at its peak). A link that
  arrives before the features are installed waits (`pendingLink`).
- **The home page counts the models** (`#ld-kind-count`, the real number) and links to the
  catalogue of them. (Its sideways plate of every model was taken out in 1.0.5.)
- **Deploys re-apply the craft facts** (`fetch-deep.mjs --facts`) to the kept deep.json — see
  "Deploying" — after the Roadster stayed a "probe" on the live site.
- **Models**: 127 kinds (round 3, 49 more: a model for nearly every deep-space craft in `missionModels.ts` /
  `planetMissionModels.ts`, one for nearly every landing site in `historicModels.ts` — `Site.model` — and
  the big Earth fleets in `fleetModels.ts`; `deep-craft.mjs` names them, `check-deep` MODELS lists them).
  Earlier: qianfan, guowang, dove (Planet), iceye, globalstar,
  capella, and a rebuilt `roadster` (lofted body at true proportions, Starman at the wheel).
- **Every model is meant to be used** (the owner's rule): a craft or landing site that exists gets its
  own kind or the one drawn from it; models of things not in space (rockets between launches,
  Cygnus / Starliner / Orion / Dream Chaser between flights, the generic station module) are fine.
  Rockets are shown in the launch list (`launch-rocket`, drawn in idle moments) and the catalogue's
  button previews a rocket's next launch (`App.addModelUser`). "Driven so far" asks the rover data,
  not the model's name.
- **"In contact" links to its source**, NASA DSN Now (`DSN_NOW_URL` in `space/dsn.ts`): on a craft's
  card and in the bell's heading.
- **Phones** (`ui/worldStrip.ts` + `worldStrip.css`): one pill and a sheet replaced the strip of
  worlds and `#m-system` (since 1.0.3 the place pill, see "Phones"). Tap targets in the space views are larger
  on phones (34 px; bodies 5 % grace).
- **Sky view taps** (`skyTap` in `main.ts`): in `body.sky-immersive` a tap shows `.sky-card` beside
  what was tapped (a satellite within 26 px, else the Sun / Moon / a planet, else the nearest
  constellation within 140 px), closed by the next tap or after 8 s; a fingertip may move 12 px.
- **Escape and full screen**: entering full screen claims Escape with the Keyboard Lock API
  (Chrome/Edge; "hold Esc to exit"); `Places.back()` returns false on the whole solar system and
  only then does Escape leave full screen. Safari/Firefox keep the browser's own behaviour.
- **The status bar at every world** (`updatePlaceStatus`, `SpaceView.readout`): height above
  THAT world's surface and the latitude / east longitude under the camera in its turning frame;
  on the solar system "Beside <world>", or "Centred on the Sun" in its own views. The rail no longer runs to the bottom away from the Earth.
- **Following an object, the camera's tilt is limited** (`cameraRig.ts`, `POLE_MARGIN` 0.12 rad
  from its vertical, and never so far under it that the camera would be inside the Earth). At
  the vertical the view had no heading and flipped 180° a frame; under the object it fought the
  "never inside the planet" push (83° jumps). Measured both ways with a scripted drag.
- **CI**: actions at checkout@v7, setup-node@v7, configure-pages@v6, upload-pages-artifact@v5
  (it leaves out dotfiles: the site has none), deploy-pages@v5; the smoke test on pushes.

## The designer: an orbit lab and a collision course (Nov 2026)

The owner's brief: deep and nerdy, but a side tool, not a game ("every time I show this to
someone they say I wish I could crash them"). It stays in Tools → Designer, worded
like the rest of the product, with no scores or game screens.

- **The physics is `data/orbitLab.ts`** (no DOM; `scripts/check-orbitlab.mjs` tests it against
  textbook values): state ↔ elements, J2 node and perigee drift, the sun-synchronous tilt, beta
  angle and shadow fraction, Δv from a 200 km parking orbit, a drag lifetime on the app's own
  air-density table (area per mass scaled as mass^−1/3), and NASA's standard break-up model
  (EMR > 40 J/g is catastrophic; N(≥Lc) = 0.1·M^0.75·Lc^−1.6), with `TYPICAL_MASS` per model kind.
- **The lab** (`ui/designer.ts`): any of the 127 models (`MODEL_OVERRIDE` in describe.ts makes
  the custom object drawn as it), mass, perigee / apogee / tilt / node / argument of perigee /
  start; the orbit is drawn live while the section is open and on screen (`designPreview` in
  main.ts, a dashed line in `eciGroup`; `sync` in designer.ts: it stayed after Tools closed until 1.0.4); nine readouts. The 24-hour check is unchanged.
- **The collision course**: target = the selected object (any object); impact in 2–120 min;
  catch-up / crossing / head-on (the impactor's velocity is the target's turned about the radial
  by 12° / 90° / 178°). The element set is solved by fixed-point correction against SGP4 itself
  (state → elements → SGP4 → add the error back, ≤ 8 rounds); the check proves < 10 m on the
  Station, debris, a Starlink and a GEO satellite from all three directions.
- **The simulation's objects are catalogue objects**: the impactor (99001) and up to 250
  fragments (99100–99349; `isSimFragment` is EXACT: real catalogue numbers are past 100,000 and
  a looser range once counted Soyuz MS-29, #100057, as debris). They are added by
  `rebuildCatalog()` and hidden by a QUIET filter (`Filters.setQuiet`: no banner, not counted):
  fragments before the moment, impactor and target after. `updateSimulation()` (each frame)
  flips that at the moment, fires `render/impactFlash.ts` when crossing it forward, lights the
  fragments, follows the cloud's middle, and switches screening on without opening the monitor
  (`setConjunction(on, showPanel)`), so the hash grid screens the cloud and
  `Designer.noteScreening` counts its passes (with other objects / inside the cloud).
- **On the solar system the cells are true cubes** (`setCells`): the solar system is at true
  scale, so a cell is drawn as it is, measured from the first cell's corner to keep the numbers
  small. (While the map squeezed distance, cells whose corners went through the squeeze one by
  one came out as skewed slabs: "it looks bugged".)
- **The top bar's "yours" chip** (`#yours`, `updateYoursChip` in main.ts): only while the designer's
  spacecraft or a collision's fragments exist; its name and state, a click to go to it, × to remove
  everything. On a phone it sits under the top capsule.
- **Rewind replays it**: going back across the moment (rewind, a step back, a jump) brings the pair
  back, hides the fragments and reopens the close-approach view on them (`Designer.rewound`);
  going forward across it fires the flash again. After an impact the button reads "Watch it again".
- "Watch the approach" puts the clock a minute before and opens the close-approach view: the two
  closing in their cells of the grid. "Clear simulation" removes it all.

## Home page and overview pass (Nov 2026): the launch screen, How it works, the guided overview

Written as a product (the owner: "Apsis uses hashing to…", never "we learned in class").

- **The launch screen comes first** on a visit to the home page (`html.intro`, set by the inline
  script in `index.html`; `LoadingScreen.introLiftoff`; the `intro` block at the start of
  `boot()`). The rocket climbs with the real progress; the progress is an altitude gauge beside
  it (`.lx-gauge` in launch.css: pad to orbit, filling with `--p`, its marker carrying the
  percentage; the plain bar is hidden). It lifts off once the globe AND the catalogue are in,
  never before 1.6 s (an opening, not a flicker), and after at most 7 s on a slow connection,
  when it steps aside under the page and comes back with its real progress if the visitor goes
  in early. Measured at 20 Mbit/s: lift-off at 1.8 s, the page at 3.6 s with the globe live.
- **How it works is eight scenes** (`ui/howSlides.ts`, `howSlides.css`) above the live demo
  (`hashDemo.ts`, under "Try it live"); since 1.0.5 both are in the home page's "How the
  screening works" window (`#ld-deck`). One idea per scene; a grid plane behind them moves
  with `--slide`; each scene's visual animates in (transform / opacity / SVG stroke only).
  ← / → work whenever the deck is ≥ 45 % on screen and no text field has the focus; the ‹ ›
  buttons, the progress segments, a sideways swipe; a full-screen button for presenting. Never
  advances by itself. Scenes 4 and 6 show the REAL code: `SpatialHash.ts` and `conjunction.ts`
  imported `?raw`, cut out by name (`EXCERPTS`; a renamed function shows "could not be found"
  instead of stale code), real line numbers, lit lines with numbered callouts. The figures are
  the page's live `[data-ld-count]` / `[data-ld-pairs-exact]`. Pictures: `public/slides/`
  (`earth.webp` rendered from the tracker with the interface hidden; `approach.webp` cropped
  from the close-approach screenshot). The scenes say what Apsis IS and does, never what it might do: a
  "where it could go" scene (finding spacecraft to reach a piece of debris, with fuel, speed and
  timing "for the future") was replaced at the owner's request by scene 8, the same search
  running live in the tracker. Do not add speculative or "not yet" scenes.
- **The guided overview** (`ui/spaceTour.ts`) replaced the Sun-to-Pluto autoplay (the play
  button and A away from the Earth): Earth → a Cosmos 2251 fragment (selected, card open) →
  the GEO ring → the solar system → MRO → Webb → the question the scenes answer. Captions read
  live figures (`OverviewFacts`); → / ← move between stops, any other input stops it. The
  menus fade out as the Earth's autopilot's do (`body.touring`, through `host.hideMenus`: top
  bar, rail, time bar, status line, the left dock, the phone's pills, `#place-hud`), but
  the CARDS stay (the inspector, `#place-card`): the debris, MRO and Webb stops are about what a
  card says. On a touch screen the hints of both tours say "tap anywhere to stop" (no keys there).
  `moving()` must not count the tracker's camera while away (it is not updated there and its
  flight never ends: the tour hung at Mars).
- **The home page's feature list** is every name in `FEATURES`, under its area, in columns;
  what each does is its tooltip (`HOW` in featureList.ts, keyed by name: every feature needs
  one). (Until 1.0.5 the chosen area's features were cards.) What's new is gone from the home
  page and, since 1.0.2, from About too (see "About and credits").
- (The spacecraft row that glided by itself and the scroll-driven animations of this pass were
  taken out with the home page of 1.0.5: nothing on the page moves by itself now but the globe.)
- **Trains** (Live → Satellite trains) are lit, framed whole and followed (`showTrain` in main.ts),
  not reduced to selecting their first satellite; `#train-banner` (the filter banner's shape, in
  cyan) says which and is the way out: Done, Escape (`escapeHooks`), Home, or selecting any object.
- **Grounded objects at other worlds**: the camera's turn to a lander's own vertical waits for the
  flight to land and runs at ≤ 35°/s (a frame-time-scaled step rolled the view 24° in one frame
  after a click on a rover); the horizon limits apply once aligned. The model's ground height is
  re-measured ten times a second and RISES at once (falls slowly), counting patches from 25 %
  faded in: finer, higher patches arriving left a rover partly inside the ground.
- **Distances in AU**: `farText` (places.ts) adds "(1.61 AU)" from half an AU on (light years
  would be no help: Voyager 1 is 0.003 of one); the status bar shows **From the Sun** away from the
  Earth (`#sb-sun`; `SpaceView.readout(t).sunKm`): a world's own distance at a place or beside
  its dot, the camera's own on the whole solar system.
- **Growth by year** is one compact instrument (the chart is the scrubber; a hidden range input
  keeps the keyboard), not a column of sentences.
- **The benchmark tool is gone from the interface** (its tile, walkthrough section and overlay);
  `npm run bench` remains the measurement.
- **An "Esc step out" hint** sits beside the path in the top bar on a computer (`#path-esc`),
  hidden on the whole solar system where there is nothing further out.

## Third polish pass (Nov 2026): what was added and the rules it brought

- **Phones move between worlds with ONE pill** (`ui/worldStrip.ts`, `worldStrip.css`; the class is
  still `WorldStrip`). The owner found the path at the top ("tap Solar system, tap again") and the
  90 px strip of planet chips fiddly and in the way, and asked for a modern app feel and as little
  on screen as possible. Since 1.0.3 it is the place pill at the right above the tab bar
  (`#m-place`; before that `#m-worlds`, the middle item of the tab bar, with swipes and ‹ ›, which
  the Sidebar design dropped): it says where you are, and a tap opens the place's sheet
  (`#panel-place`): the views, the place's card, and a grid of every world as an `_s` globe with
  the moons of the planet you are at (`#mp-worlds`; a choice closes the sheet and goes all the
  way in via `places.goBody`, the first tile is the whole solar system). The path is back in the
  top capsule on a phone as well. A two-finger
  tap on the canvas (both fingers up within 260 ms, moved < 12 px) = up a level (Escape). Every
  gesture has a visible equivalent: do not add gestures that have none, and never claim
  full-screen sideways swipes or the screen edges (the one-finger drag turns the camera; the
  edges belong to the browser and the OS). It hides for the full time controls, the sky view,
  and while browsing a search.
- **Journeys queue** (`Places.travel`): a journey asked for while another is under way is kept
  (latest wins) and run when the camera is free, instead of being dropped. **The Earth as a place**
  is reached straight from the solar system (`fromMap(body, farEarth)`): searching Wind or Webb
  from Mars used to dive into the TRACKER and lose the craft (the owner: "it takes me to Earth,
  then I search again and it bugs out").
- **Things on the ground are orbited about THEIR vertical** (`moveCamera` in `spaceView.ts`): with
  a lander, rover or landing site in focus the camera's `up` eases to the local outward direction
  and the polar angle is held between 0.08 rad and just above the horizon. About the scene's pole
  the view swung through the Moon at Surveyor ("the camera axis is not aligned").
- **Unseen sides** (`worker/unseen.worker.ts`, `UNSEEN` in `space/imagery.ts`, Layers switch
  `guessUnseen`, default on): a map of a world with never-photographed parts is asked for as
  `<file>?guess`; once decoded it goes to a worker that finds the flat fill (flat pixels joined to
  a pole row, on a 256 × 128 copy) and lays in that world's own terrain mirrored north–south and
  turned half a turn, through a soft mask. The owner asked for a guess rather than "half the
  planet not rendered", with a switch and an explanation: the world's Facts tab says what is
  missing and why (`.pc-unseen`). The bundled files are unchanged (still the flat tone); the
  credits say so.
- **Launch climbs** (`features/ascent.ts`): the webcast is a quiet link only when Launch Library
  lists one ("Recording" for a launch more than 2 h old), never a made-up search link. A launch
  whose status is a failure (`Launch.failure`: `failreason`; `failureTime()` reads "T+3:12" or
  "190 seconds into flight" from it) is flown up to the moment it was lost and ends in a burst;
  with no time in the words it is NOT flown (the planned path faint, the card says so); a partial
  failure flies and says so. A climb whose time window the clock leaves (Live, a jump) is dropped
  the same frame and the camera let go (`app.follow(null)`): the once-a-second check used to
  throw the rocket and the camera along an orbit it never flew. Escape closes the card first
  (`App.onEscape`). Anything lower than `GROUND_KM` (8 km) is drawn at that height, and a rocket
  stands on its own `modelBase`: the close-up ground tiles are lifted 3–8 km and buried the
  rocket on the pad.
- **`App.onEscape(run)`**: a feature's own window closes on Escape before the tracker's panels
  and selection, and before Escape leaves the Earth. Return true when you closed something.
- **The Live list** (`render()` in `features/bell.ts`; a menu under the top bar's bell until 1.0.3; now the popup of the bell in the time capsule,
  and the top of the Live sheet on a phone): "Now" with a count of what is unusual and the dish contacts folded into ONE row that
  opens into chips (with "Source: NASA DSN Now"); "Coming up" as a timeline with a date column; one line
  per note. The notifications switch is the panel's foot. The list is drawn only while the panel is on
  screen (a MutationObserver on the panel's class).
- **Browsing a searched type** (`ui/searchBrowse.ts`): choosing a Types row also opens a bar at the
  bottom, just above the resting time pill (raised over the open bar; under the top capsule on a
  phone), stepping through the objects (working craft first, then oldest first):
  ‹ ›, ← →, a swipe on the bar. "Done" / Escape clears the filter and keeps the object selected.
- **The screening grid away from the Earth** was never on screen: `SpatialHash.forEachCell` hands
  back cell coordinates with the 2^16 offset already removed and `placeWatch.ts` removed it again,
  putting every cell 65 million km away. With a craft selected its own cell is amber and the
  27-cell block is outlined (`CELL` kinds), and `#watch-focus` says what shares that block.
- **Speed pass** (measured in headless Chrome at 20 Mbit/s, fresh cache): the globe showed at
  1.8 s (phone 2.2 s) and 11 MB had downloaded by 17 s; now 0.7 s on both, ready at 1.8 s, about
  7 MB. How: `clouds.webp` (the 5 MB PNG's alpha as greyscale WebP q88, 1.5 MB, PSNR 41.7 dB
  against the original; shaders read `.r`; since Dec 2026 made from NASA's originals, below), the day map first at 2048 (`earth-blue-marble_m.jpg`,
  preloaded) and the 4096 one swapped in at idle on a computer only (`sharpenDay` in globe.ts),
  the water mask greyscale (430 → 200 kB), the Earth's `IMAGERY` base the 2048 copy (4096 as
  `baseHigh`); a `_m` copy shares the full map's `_s` small copy (the regexes in spaceView,
  worldStrip and check-deep know it). Auto quality now also steps UP: Balanced → High once, on a
  computer holding ≥ 57 fps for six readings (~9 s), and back to Balanced if High drops it under
  45 (`watchFrameRate` in main.ts).
- **The hover card away from the Earth follows the pointer on every event** (`onHoverMove`): the
  pick test is still throttled to 20 a second, and the card moved only with it (it looked like a
  low frame rate).
- **The time bar's offset is short** (`shortSpan` in `timeControls.ts`: "−3.0 d", "+8.4 mo",
  "+82 yr") and the words "… behind" are hidden while the bar is open (the date line already says
  it): far from the present they ran over the transport buttons.

## Small rules added in the polish pass (Nov 2026)

- **Escape in the tracker**, with nothing left to close (overlay, selection, panel), goes out to
  the solar system like Escape at any other world. Overlays that close on Escape stop the key
  (`stopImmediatePropagation`) so closing one does not also leave the Earth.
- **Autoplay away from the tracker** is the guided overview (`ui/spaceTour.ts`, see
  "Home page and overview pass"), made only of `Places` journeys (`visit`, `visitSystem`); any real input
  stops it where it is. The tracker's own autopilot (`cinema.ts`) is unchanged.
- **Coming back into the tracker** its name tags wait (`body.arriving`, set in `Places.chrome`,
  removed when the dissolve ends): they used to appear at once over the solar system's dive.
- **`item.base` is a body's true radius in scene units, `item.radius` the radius it is drawn
  with**: the same, unless "Enlarge bodies" is on (`applyGrow`). Camera distances use
  `item.radius`, what is actually on screen. (Before true scale, a nearby dot was drawn shrunk
  and distances had to use `base`.)
- **Things on the ground stand on the ground actually drawn** (`groundRadius` in
  `spaceView.ts`: one ray down onto the body's sphere and the shown tile patches, twice a
  second) and get two soft shadow quads (`groundShadow`): a contact patch, and one stretched
  away from the Sun that fades out at night. Opacities are high on purpose: blending is in
  linear light, so 0.78 read as barely there.
- **Closed craft orbits are sampled by turn, not only by time** (`sampleOrbit`): Juno's line
  ran straight through Jupiter with 240 even steps.
- **Hover away from the Earth**: each `SpaceView` runs its click test on `pointermove` (mouse
  only, every 50 ms), sets the hand cursor, and `Places.hover` fills the tracker's own
  `#tooltip` (a lit ball for a world, the model's thumbnail for a craft, distance from Earth).
  It follows `Settings.hoverCard` and hides on every change of scene.
- **Rovers stand at the end of their driven path** (`Places.placeRovers`, from
  `public/data/rovers.json` once loaded), not at Horizons' landing-site position (12–14 km
  away). Paths: `scripts/fetch-rovers.mjs` (NASA MMGIS traverse, 23.5 h guard), drawn by
  `spaceView.ts` (`roverPaths`), Layers switch `roverPaths`, credited NASA/JPL-Caltech.
- **Search at another world** lifts that world's moons and craft by 0.12 under a heading of
  their own ("At Mars"), and the Earth's catalogue objects score ×0.9 there. Choosing an Earth
  object while away travels back to the Earth first (`app.select`).
- **About and credits** (`#about` in index.html; since 1.0.2; since 1.0.5 in the home page's look,
  `ui/about.css`, with a row of sections that `ui/about.ts` keeps marked, every credit a row
  with its licence at the right, a sheet on a phone): what Apsis is and where everything
  in it comes from, and nothing else: live data, the sky, the Earth, every map of another world
  (`IMAGE_CREDITS`, drawn into `#about-maps` by main.ts), what the app works out itself, and the
  libraries. A new data source, map or library gets its line there in the same change. The dated
  list of updates (`WHATS_NEW`) that used to be there was taken out at the owner's request ("they
  are becoming too much"); `CHANGELOG.md` is the record, linked from About's Version row. Record a
  visible change in the changelog's section for the version being worked on, as well as in the
  feature's own entry in `FEATURES`.
- **A filter is announced** (`#filter-banner`, `ui/filters.ts`): count, reasons (`FilterAbout`
  labels from `app.setFilter`, plus types / orbits / height), and "Show all", which calls each
  module's `clear`. It pulses when the visitor comes back to the Earth.

## The search field (`src/ui/search.ts`)

There is ONE place to type. A second one, the command bar, was removed at the owner's request
after a visitor could not find a telescope in either; do not add another. The field asks every
source for what was typed and shows one list under quiet headings, each row a `SearchHit`
(`ui/app.ts`: title, note, group, score 0…1, run). Headings are ordered by their best row, so
Enter always runs the best match overall.

| Source | Heading | Where |
| --- | --- | --- |
| Catalogue objects by name, nickname, number | Objects | `ui/searchObjects.ts`: `byNorad`, the prefix index (the shortest candidate list of the typed words), the nicknames; only if those find nothing, a `Map<word, objects>` of the names' vocabulary is scanned for misspellings |
| What objects ARE: "telescope", "spacex", "chinese weather" | Types | `ui/searchIndex.ts`: an inverted index, `Map<description, Topic>` and `Map<keyword, object indices>`, built once per catalogue (and again when the owners in `satcat.json` arrive) from `describe()`, the category, the orbit class and the owner. Several words intersect their sorted lists |
| Places, times, speeds, actions | Places, Time, Actions | `features/commands.ts`, through `app.addSearch` |
| Anything else | its own `group` | any module: `app.addSearch((query) => SearchHit[])` |

- `matchScore(query, ...texts)` in `ui/searchMatch.ts` is the one scorer (the scale is in its
  header). 0.6 is the line between "what was typed is in the name" and "probably meant"
  (a misspelling): when the list has a proper match, everything under 0.6 is left out.
- Choosing a type registers `app.setFilter('search', …)` and shows a chip in the field
  (`#search-filter`); the chip, Home, or a new catalogue clears it.
- `displayName(sat)` (`data/names.ts`) is what a headline shows: the suggestions, the
  inspector's title, the hover card. Lists, name tags and the simulation keep `sat.name`.
- `app.focusSearch(text?)` puts the cursor in the field (with text already typed, if given).
- With nothing typed the field lists `EXAMPLES`, one of each kind; choosing one types it.
- On a phone the field opens over the top capsule from its search icon (`mobile.css` section 2b)
  and a row of the list is two lines.
- `scripts/test-command.mjs` checks the grammar, the scorer, the index and the finder against
  the real catalogue. "james webber telescope" must keep finding "James Webb Space Telescope".

## Browser storage keys

`orbithash.settings.v2` (settings), `apsis.watchlist`, `apsis.stations`,
`apsis.tour.seen`, `apsis.location.consent`, `apsis.weather` (NOAA readings, 3 h),
`apsis.launches` (launch list, 1 h), `apsis.reloads` (the one-reload guard after a lost
graphics context), `apsis.dome` (the planetarium dome's calibration: field of view, aim, tilt …), `apsis.link.code`
(a dome display's own code), `apsis.link.last` (the code an operator last linked to),
`apsis.pins` (the tools pinned to the time capsule: a list of names, `ui/sidebar.ts`).

## Outside services (all optional at run time; the app works offline without them)

The page's own site first: a tab left open asks it, and only it, whether a data file has been
published again (`src/data/freshness.ts`: four HEAD requests at most every 30 minutes, only
while the tab is visible; see "A tab left open" below). Then, to others:
CelesTrak (manual refresh; scheduled in CI), Wikipedia (REST summary for photos and descriptions,
and the query API when an object's own name is tried as a title; cached per article), NOAA SWPC (aurora grid, Kp, solar flux), a public people-in-space list
(`src/data/crew.ts`), NASA GIBS map tiles (`src/render/tiles.ts`, only while zoomed in and
only with the `sharpGround` setting on) and, at the Moon, Mars and Mercury, NASA Solar System
Treks map tiles under the same two conditions (plus eight coarse tiles once per visit, to match
their tone to the body's map), Launch Library 2 from The Space Devs (when the
launches section is opened, and by the bell a few seconds after start; about 15 requests an hour are allowed, the answer is kept for an
hour, so a visitor asks at most once an hour), NASA's DSN Now feed (`src/space/dsn.ts`: one read shortly after start, once a
minute while the Deep Space Network section or the bell's list is on screen, and once every five minutes for the bell's badge while the tab is visible), NASA Solar System Treks map
tiles (the layers in `src/space/imagery.ts`, for whatever draws other bodies close up),
the PeerJS public broker (`0.peerjs.com`, only when a dome on another computer is linked: it passes the two pages' handshake and none of what they then say to each other),
nothing else from the browser. SatNOGS is read at BUILD time only
(`scripts/fetch-radio.mjs`, 5.5 h guard, at most 22 requests; its API sends no CORS headers,
and its data is CC BY-SA and credited in About). JPL Horizons and JPL CNEOS are also BUILD
time only (`scripts/fetch-deep.mjs`, 5.5 h guard, about 130 requests one at a time; Horizons
sends no CORS headers). How often the build asks each of them is in "Deploying". The maps of other bodies are bundled; the Solar System Scope ones
are CC BY 4.0 and must be credited (`IMAGE_CREDITS`). No analytics, no accounts. Location is used only after
an in-app yes plus the browser's own prompt, and stays in `localStorage`.

## A tab left open (`src/data/freshness.ts`)

A page reads the data files when it loads; the site publishes new ones about every 2 hours. So that
a tab opened yesterday does not show yesterday's orbits, the page asks its OWN site (relative
addresses, never a third party) whether a file has been published again, and takes it.

- **What it asks:** at most once every 30 minutes, only while the tab is visible, one HEAD per
  watched file (`satellites.json`, `deep.json`, `radio.json`, `changes.json`): headers only.
  The `ETag` / `Last-Modified` is compared with that of the copy in use, which `fetchData()`
  remembered when the file was loaded (every loader of these files goes through `fetchData`).
  Only a file whose validator differs is fetched, once.
- **The caches.** Pages sends `Cache-Control: max-age=600`; a plain fetch would be answered by
  the browser's cache for ten minutes. Both requests use `cache: 'no-cache'` ("ask the server
  before using my copy"): unchanged is a 304, changed brings the new file. A validator only
  says "published again" (every deployment changes it), so each owner also compares the
  file's own `fetchedAt` before changing anything, and never goes backwards.
- **Owners** register with `watchData(url, { reload, when? })`. `reload()` answers `'changed'`
  (the visitor can see it: one toast, "Newer tracking data loaded"), `'same'`, or `'later'`.
  - The catalogue (block at the end of `main.ts`, before "start"): `takeNewerSnapshot()` goes
    through `rebuildCatalog()` like "Download current elements", but keeps the selected object
    selected by NORAD id WITHOUT `select()` (which would fly the camera, reset the phone
    sheet and buzz): `selected` is cleared for the rebuild and put back with the new object.
    It waits (`quietForNewData()`) while the home page or loading screen is up, away from the
    Earth (`places.elsewhere`), in a close approach or replay, a first-person view, the
    autopilot, a recording, the tour, with a constellation on show, the monitor panel open or
    an overlay open. The dots blink off for a moment while the worker computes the first
    positions; that is the same as the manual refresh.
  - Deep space: `refreshDeep()` (`space/deep.ts`) replaces the cached copy and tells
    `onDeepRefresh` listeners: `places.refreshData`, the fly-by and fireball lists.
  - Radio: `features/radio.ts` hands the new records to its cards.
  - Orbit changes: after a catalogue swap the comparison is made in the browser (what this
    tab had against what it has now); `changes.json` is only taken when nothing is showing.
- The search field's type filter is kept by NORAD id, so it survives the swap.

## Robustness (added after a "black screen on a friend's laptop" report that could not be reproduced)

- `scene.ts` runs a tiny guard pass before bloom that turns any NaN / infinite pixel black, so
  one bad pixel from any shader can no longer blank the whole frame through the bloom blur.
- `main.ts` handles `webglcontextlost` / `webglcontextrestored` (message, then one reload),
  refuses to start without WebGL 2 with a plain message, and wraps each frame in try/catch so
  an exception cannot freeze the picture.
- When the tour ends or is skipped the app returns to the whole-Earth view.
- About → "This device" shows the graphics card, quality level, frame rate and the last
  recorded problem — ask a user to read that out when they report something odd.

## Close-up ground (`render/tiles.ts`)

(The rules below were learned on the Earth and hold at every world.)

- The globe texture is ~10 km per pixel. Below ~6,000 km altitude detailed map tiles (NASA
  GIBS, zoom 2–8) are drawn as curved patches, children of `globe.earth`, lifted a few km
  above the surface and lit like the globe.
- **Which tiles are shown depends only on where the camera IS, never on where it looks.**
  They form rings around the point straight below the camera: the sharpest level (chosen from
  the camera's height, with hysteresis) out to the screen's corners, then coarser levels, each
  reaching further, until the horizon is covered (`rings()`). An earlier version centred the
  tiles on the middle of the picture; turning the camera around a satellite swept that point
  across a continent and swapped every tile on each small move — the ground flickered. Do
  not reintroduce view-direction-dependent selection.
- Each level fades out towards its rim (`uEdge`, centred on `uCentre` = the sub-camera point)
  over the coarser level beneath, and the coarsest into the globe, so no level ends in a line
  and tiles arriving at the rim are still transparent. Coarse levels load first; old tiles
  stay until the new set is complete; tiles are fetched ahead for `rig.destination` and along
  the direction of travel.
- The level is lowered for ground speed ONLY when simulated time runs at ≥ 50× (a followed
  satellite then covers hundreds of km a second). Never for the user's own dragging: that
  would be a blur-then-sharpen flicker.
- Tile materials use `polygonOffset`: with the camera metres from a satellite model the near
  plane is tiny and the depth buffer cannot separate a patch from the globe at a distance
  (z-fighting) without it.
- Blending: fully covering near the ground, 60 % in total from far away (so the globe's clouds
  still show); several rings overlap in the middle, so each ring's share is computed to give
  that total. On the night side the tone equals the globe's from far away and rises to bright
  moonlight near the ground; the globe's city-lights texture (the same uniform objects,
  borrowed from the Earth material) is added through a 16-tap cubic B-spline (skipped in
  daylight), because its real detail is ~20 km and linear filtering shows as squares.
- Pictures are fetched with `fetch` + `createImageBitmap` (decoded off the main thread), stale
  downloads are aborted, `tiles.prewarm()` compiles the shader behind the loading screen, and
  `tiles.status` feeds About → "This device". Cache: `Map<"z/x/y", Tile>`, least recently used
  evicted beyond 260, at most 16 downloads in flight, 30 s back-off if the service is down.

### The same machinery at other worlds

- `tiles.ts` is `GroundTiles(globe, options)`; `EarthTiles` is that class with the Earth's
  options and must keep behaving EXACTLY as before (check: same camera, same paused clock, a
  screenshot with the old file and with the new, compared pixel for pixel; the day side came
  out identical). What is handed in:
  - **the source** (`TileSource`): address template with `{z}/{y}/{x}`, level range, and the
    grid. GIBS is `'mercator'` (2^z × 2^z web-map squares); NASA Trek is `'degrees'` (a plain
    latitude / longitude map, 2^(z+1) × 2^z squares, rows evenly spaced in latitude). Both
    count rows from the north and columns from longitude −180°. Everything that differs
    between the two is in the `Grid` objects (`MERCATOR`, `DEGREES`).
  - **the lighting**: `'earth'` (the globe's day and night, its city lights) or `'body'`: the
    shader REPEATS `bodyMesh.ts`'s lighting and shares that body's uniform objects (Sun,
    haze, gain, shadow-casters). Change the lighting in one file and change it in the other.
  - **the tone** (`matchTone`): a body's tiles and its whole-globe map are different products
    (the Moon's tiles are a grey survey mosaic nearly four times darker than its painted map).
    `measure()` fetches the eight level-1 tiles once, compares their brightness percentiles
    with the map's (`setReference`) and gives every tile the curve `gain × colour^gamma`
    that matches them; a shoulder in the shader stops sunlit slopes burning out. No tile is
    shown until that is settled. Without a map (a body in plain colour) tiles show as they come.
- Heights are in scene units (every body is drawn 6.371 units in radius); only pixel sizes
  use the body's real radius.
- `SpaceView.buildPlace` creates the tiles for a body with `IMAGERY[id].tiles`, as children
  of the centre body's mesh; `update` feeds them that view's camera and the clock's rate (the
  body turns under a camera fixed among the stars); `clear` disposes of them. Places apply
  `Settings.sharpGround` through `places.setSharpGround`; the Layers tile carries
  `data-everywhere`.
- The camera may come down to 1.025–1.0375 radii where there are tiles (`lowest` in
  `spaceView.ts`: until the finest level is about three times life size), 1.06 elsewhere. Not
  lower than 1.025: the camera looks at the body's centre and SceneKit's near plane is 2 % of
  that distance. Drag and idle drift are scaled down with altitude.
- **True finest levels** (from each layer's WMTSCapabilities.xml, and by asking): Moon
  `LRO_WAC_Mosaic_Global_303ppd_v02` 8, Mars `Mars_Viking_MDIM21_ClrMosaic_global_232m` 7,
  Mercury `Mercury_MESSENGER_MDIS_Basemap_BDR_Mosaic_Global_166m` 7. Trek answers a missing
  tile with a 404 that has no CORS header, which a page cannot tell from being offline; with
  `quietWhenMissing` a level that turns out not to exist is dropped (`forget`) instead of
  stopping all downloads for 30 s, but a wrong `maxZoom` still fills the console with errors.
- Known limits of the data, not of the code: the Moon's mosaic is coarse and blocky beyond
  about 75° of latitude (no tiles are drawn beyond 86°); the Viking mosaic of Mars shows its
  own seams.

## Close-approach view details

- `gridViz.ts` pair mode draws the usual grid of occupied cells around the pair, dimmed and
  fading with distance, and on top the two objects' cells (cyan / amber, red while inside the
  alert distance unless the pair flies together) plus a faint outline of A's 27-cell block.
  Cells are fixed in space and the objects cross one about every second, so each lit cell
  fades in and out (a short trail) instead of jumping. (Two earlier attempts were rejected by
  the owner: a full lattice that jumped with the objects, and the pair's cells alone with no
  grid.)
- `encounterViz.ts` draws both flight paths as ten-minute arcs through the closest point and
  rebuilds them further along as the clock runs. They must never be shorter than what the
  live view can outrun: with only the few seconds around the closest point drawn, the objects
  left the ends of their lines at once and "the orbits disappeared".
- `updateEncounter()` in `main.ts` keeps both objects framed (`encAutoFrame`): the camera eases
  back as they separate and in again during a replay; a manual zoom switches that off until
  the pair is re-centred from the panel.

## 3D models (`render/satModels.ts` and the files beside it)

- 127 kinds (`ModelKind` in `data/describe.ts`), each a builder, built once, merged by
  material, normalised and cloned by `buildModel(kind)`. The files:
  - `modelParts.ts`: the kit, and nothing about any one spacecraft. `makeMaterials()` (painted
    canvas textures, normal maps computed from painted height fields, a small painted
    environment map so foil and glass glint) and one helper per part: `bus`, `prism`, `slab`,
    `cyl`, `dish`, `buildWing` / `wingPair`, `fan` (round array), `lattice` (boom), `rtg`,
    `scope`, `plate`, `thrusters`, `tracker` …
  - `satModels.ts`: the 24 kinds found in Earth orbit (`BUILDERS`, which also spreads in the
    three tables below), `buildModel`, `modelBase`, `modelThumbnail`, `SatelliteModel`,
    `ModelPreview`.
  - `observatoryModels.ts` (webb, euclid, tess, chandra, xmm, soho, l1monitor, stereo),
    `deepModels.ts` (voyager, pioneer, newhorizons, probe, juno, clipper, lucy, psyche,
    samplereturn, bepi, parker, solarorbiter), `planetaryModels.ts` (lunarorbiter, marsorbiter,
    rover, lander, asteroid).
- Added in Nov 2026 (23 kinds), in three more files spread into `BUILDERS`:
  `constellationModels.ts` (starlinkv2 — every 5-digit Starlink, 8,000 objects, so it is in
  `WARMED` —, kuiper, iridium, o3b, galileo, glonass, goes), `vehicleModels.ts` (shenzhou,
  starliner, orion, dreamchaser, and `roadster`: the Tesla Roadster with Starman on its
  adapter, deep.json's `roadster` craft), `rocketModels.ts` (falcon9, falconheavy, starship,
  electron, longmarch, soyuzrocket, atlasv, vulcan, ariane6, newglenn, `launcher` = generic).
  Rockets stand along +Y, nose up, engine bells at the bottom (`modelBase` −0.5); they are built
  at true proportions (1 unit = 5 m) so they are slim. `rocketKind(name)` in `describe.ts` maps
  a Launch Library rocket name to its kind (the launch climb uses it). Rocket materials are
  painted the first time a rocket is built, not at start-up.
- **A new kind must not split a search type**: give it a `KIND_TOPIC` (`searchIndex.ts`) and a
  `KIND_NOTE` (`search.ts`) — starlinkv2 is "Starlink satellites" like starlink, or "starlink"
  would have found only the old 3,000.
- **The kind names are a contract.** The deep-space data file names models as plain strings
  (`Craft.model` in `space/types.ts`); check one with `isModelKind(name)` and fall back to
  `'probe'`. Renaming a kind breaks that file silently.
- A new kind needs: the name in `ModelKind`, a label in `KIND_LABEL`, a builder, a sentence in
  `KIND_FACT` and a place in a group (`data/spacecraft.ts`; a kind left out of the groups
  still shows, at the end). TypeScript refuses to build until the first four exist.
- Only the original 21 kinds (`WARMED` in `satModels.ts`) are built behind the loading screen.
  Everything else is built the first time it is shown (a few ms; the asteroid about 30 ms).
  Do not add to `WARMED` without a reason: start-up pays for every kind in it.
- Brightness budget: the main view has bloom and a headlight, so pale paint stays ~0.75 grey
  with high roughness and nothing large and flat is smoother than ~0.45, or it blows out.
  (The laser-ranging sphere is `dullMetal` for this reason: polished, it was one white blob.)
- Axes for builders: +X = direction of travel, +Y = away from the body the craft is shown at,
  Z = across the track. The rover and lander stand on y = 0 with +Y up; `modelBase(kind)` says
  how far below the normalised model's centre its lowest point is, to stand it on the ground.
  Dish-first probes (Voyager, Pioneer, New Horizons, `probe`) are built in a tilted frame
  (`probeFrame` in `deepModels.ts`) so the bowl shows from the usual three-quarter view.
- Booms are shorter than life on purpose (a 13 m boom on a 3.7 m dish makes the craft a dot in
  its own thumbnail), and the giant wings of Clipper, BepiColombo and Solar Orbiter a little.
- `TUMBLE` in `satModels.ts`: debris, rocket bodies and the asteroid turn slowly instead of
  flying nose-first.
- `spinner` (Fengyun-2, Meteosat 8–11) is a spin-stabilised drum; add name patterns to
  `SHAPES` in `describe.ts` before the general weather line. `SHAPES` also sends CXO to
  `chandra`, XMM-NEWTON to `xmm`, SDO to `soho`, the magnetosphere probes (MMS, THEMIS, Arase,
  TRACERS, Polar, IMAGE) to `l1monitor`, the laser-ranging spheres (LAGEOS, LARES, Starlette,
  Stella, Ajisai, Etalon, Westpac, Larets) to `lasersphere`, TDRS / Luch /
  Tianlian to `relay` and BlueWalker / SpaceMobile to `phasedarray`.
- To look at models while working on them, draw `modelThumbnail(kind)` and a few large
  renders into a throwaway page and capture it with headless Chrome over the DevTools protocol
  (as `scripts/shots.mjs` does). Check the thumbnails of the kinds you did not touch against a
  capture taken before your change: they should be byte-identical.

## Spacecraft catalogue (`ui/gallery.ts`, `ui/gallery.css`, `data/spacecraft.ts`)

- An overlay (`#gallery`, empty in `index.html`, filled the first time it opens) with a grid of
  every kind in groups and, in place of the grid, one model large: a `ModelPreview` made with
  `fit = true`, dragged round with `turn()` / `hold()`, with its label, its `KIND_FACT`
  sentence and, when the Earth catalogue has objects of that kind, "Show one in orbit".
- It opens when anything presses **`#gallery-open`** (the Tools menu's "Spacecraft catalogue" row). The Tools
  tab's "Spacecraft" tile and the home page press that button; `gallery.open(kind?)` is the
  call. It lies above the home page (`z-index: 210`, like `#howto`).
- `main.ts` gives it a host: `count(kind)` and `show(kind)`, from `ofKind()`, which sorts the
  catalogue by shape once per catalogue (oldest object first, so "a telescope" is Hubble) and
  steps to the next object each time it is asked again. The host knows only the Earth
  catalogue: craft beyond Earth orbit get no button until `count` / `show` are taught about them.
- Keys while it is open are caught on the way down (capture) and go no further: the tracker's
  one-letter shortcuts must not fire behind it, and from the home page the tracker's own key
  handler is switched off anyway. Escape steps back (model → grid → closed), arrows step
  between models, Tab stays inside.
- Thumbnails are drawn one per idle moment while it is open, into squares that already have
  their size. In the head, the title is the way back from a model.
- The owner's rule for it: very little text, no card template look. Tiles are a hairline grid
  on `--cell`; the only prose is one sentence per model.

## Thumbnails and the hover card

- `modelThumbnail(kind)` (in `satModels.ts`) renders a model once per kind: it tries eight
  headings and two diagonal leans with an orthographic camera cropped to the model's real
  outline and keeps the pose that covers most of the square with the most light and colour.
- The inspector always has a Wikipedia link at the foot of its card (`#insp-wiki`; under the name until 1.0.3): the article from
  `articleFor` (`data/wiki.ts`), else the object's own name tried once as a title
  (`wikiGuess`, through Wikipedia's query API so that a missing page is not an error in the
  console; accepted only if the article reads like one about something in space), else
  "Search Wikipedia".
- `ui/thumb.ts` shows a Wikipedia photo when the article's lead image is a photograph, else
  that render. A lead image is treated as a logo (never used as the photo) when more than
  12 % of its pixels are transparent, or, if its pixels cannot be read, when it is an `.svg`.

## Performance notes

- **Frosted surfaces and the build: write `backdrop-filter` only, never the `-webkit-` one.**
  The minifier adds the prefix for Safari (`build.cssTarget`, see `vite.config.ts`). Where both
  were written it kept ONLY the prefixed one, which Chrome and Firefox do not read, and the dev
  server does not minify, so it never shows there. Until 1.0.5 that took the blur off every
  frosted surface of the live site; in 1.1.0, with the blur back, it took the `none` off the
  wide, invisible strips that hold the top capsules and the time capsule (`#hud > .topbar` and
  `.timebar`, which get a blur from `.topbar` and `.panel`), and Chrome drew a blurred band
  across each (the owner saw it on a Mac and on Windows; fixed after 1.1.0). Check a build: the
  counts of `grep -o "[^-]backdrop-filter" dist/assets/*.css` and of `-webkit-backdrop-filter`
  must be equal (25 each in Dec 2026). The glass setting, Fast quality and `body.no-glass` still
  turn the blur off (`--blur: none`).
- 3D models are built once per kind and cloned (`buildModel` cache); `prewarmModels()` builds
  the common ones and compiles their shaders behind the loading screen so selecting an
  object or changing autopilot scene does not stutter.
- While the interface is hidden (`body.ui-hidden`: H key, autopilot) the frame loop skips
  panel-only work (inspector charts, watchlist, status line).
- **An orbit line sends only the points that moved** (`threadOrbit`, `changed` in
  `spaceView.ts`): each frame rewrites only the 17 points threaded through its body, and marks
  just those with a three.js update range; the whole line is sent when it is all rewritten
  (the body on another stretch of it, a fresh sample, a rebase). Ranges add up until three.js
  has sent them (it clears them then): never clear them yourself except to widen them to the
  whole buffer. Once a second renderer has drawn a line (the dome's window, with orbit lines
  shown) whole buffers are sent again (`SHARED`): three.js clears the ranges after the first
  renderer has sent them, and the other would keep stale points. The markers' buffers are still
  sent whole each frame: their positions and axes change every frame anyway.
- Drag and zoom rates in Earth-centred views scale with altitude (`cameraRig.ts`).
- **A frame loop runs only while something moves.** Every `requestAnimationFrame` loop outside
  `main.ts`'s own starts when there is something to move and stops by itself when there is not
  (the gallery's large model, the hash demo, the slides, the autopilot's recording). The home
  page's glide ran every frame for as long as the page was open until 1.0.4, when it learned to
  sleep; the 1.0.5 home page has no glide at all. Left as they are, each with an
  end: the loading screen's readout (until loading is done), the dome's pump (only while an
  operator is linked to a display).

## Verifying a change

1. `npm run build` (zero TypeScript errors), `npm run check`, `npm run smoke` (the built site
   in headless Chrome; the deploy runs it on every push and publishes nothing if it fails;
   `SMOKE_SOFTWARE=1` draws without the GPU as CI does), and, if hashing/look-ahead changed,
   `npm run bench`.
2. Run the dev server and exercise the feature. Check the browser console is clean. A
   background/hidden tab throttles `requestAnimationFrame` to ~2 fps, which makes camera
   flights look stuck — that is the browser, not a bug.
3. Check the phone layout at 375 × 812 as well as desktop.

Things that have never been verified on real hardware: the phone-motion sky view
(`firstPerson.ts`), geolocation end to end, Safari/iOS specifics, video recording outside
Chrome, the report's new-tab route (the test browser blocks new tabs, so only the saved-file
fallback has been seen working), the home page's bar under a real elastic overscroll, and the
search list above a real on-screen keyboard (it is sized from `visualViewport`).

## Deploying

Push to `main` → the workflow builds and publishes `dist/` to GitHub Pages. The scheduled run
(every hour, at 37 minutes past) downloads whatever is old enough to be downloaded (CelesTrak, SatNOGS,
JPL: each script's own guard decides), compares the new elements with the published ones
(`changes.json`), and re-enables itself so GitHub does not pause the schedule after 60 days of
inactivity. A scheduled run that brought nothing new (the data files' checksums before and after
are the same: "Anything new?") builds and publishes nothing, because every deployment makes each
open tab download the data files again (freshness.ts compares validators). It was every 3 hours;
GitHub's scheduler is best effort and on 20 Nov 2026 started 2 of the 5 runs due in fourteen
hours, one of which lost its CelesTrak transfer half-way, and the site showed ten-hour-old orbits.
`fetch-data.mjs` now tries a transfer that breaks off once more after 30 s (never a refusal).

**How often each source is asked, and why that is polite.** The schedule only sets the pace.
Every run first reads back the data the site is showing (`carry-over.mjs`, our own site), and
each download script then declines if ITS file is too young, so no source is asked more often
than its script allows however often the workflow runs (a run started by hand minutes after a
scheduled one downloads nothing, and still deploys):

| Source | Asked | Requests | Why that is within bounds |
| --- | --- | --- | --- |
| CelesTrak elements | every 2 h (hourly runs, guard 2 h) | 5, a second apart | CelesTrak refreshes about every 2 h and asks for no more than one download per update |
| CelesTrak catalogue facts | once a day (guard 23.5 h) | 1 | changes slowly; one file |
| SatNOGS | every 6 h (guard 5.5 h) | at most 22, 1.5 s apart | 6 h is how far back one download's reports reach, so "last heard" has no gaps; more often would repeat the same pages |
| JPL Horizons and CNEOS | every 6 h (guard 5.5 h) | about 130, strictly one at a time, 1.1 s apart | JPL asks for no parallel requests; the craft follow paths predicted weeks ahead, so more often would gain nothing |

The guards are half an hour short of their round figure on purpose: the run that is due
starts a few minutes less than 6 h after the last download finished, and an exact 6 would
turn it away. Before this, the guards were measured against the weeks-old copies in the
repository and never held: every run asked everyone. Each download step has its own time
limit and may fail (`continue-on-error`); a source that is down, or a guard that declines,
costs that refresh and never the deployment, and the site keeps the data it had. Never raise
the pace for CelesTrak past one download per 2 hours, and do not run the fetch scripts with
`--force` in CI. A push build downloads nothing from outside:
`scripts/carry-over.mjs` reads the data files back from the published site and keeps each one
that parses, has the same top-level fields as the repository's copy and is newer, so a push
never puts the site back on older data or drops the orbit-change list. Because the kept
`deep.json` carries the craft facts of whatever commit wrote it, every run then re-applies
this commit's `deep-craft.mjs` with `fetch-deep.mjs --facts` (offline): a changed fact (a craft's
model) reaches the site on the next deploy, not the next JPL download. Runs queue rather
than cancel each other (`cancel-in-progress: false`): the first scheduled refresh was once
cancelled by a push that arrived seconds later, and the data stayed two days old. The job has a
45-minute limit so a hung run cannot hold the queue. `vite.config.ts` uses `base: './'`,
so the site works from any sub-path.

## Fourth polish pass (Nov 2026): what was added and the rules it brought

- **Escape has one order at every world** (the owner's rule): the card on the right first, then
  the panel on the left, then a step out. Away from the tracker that is `places.carded` /
  `places.closeCard()` (a craft's card closes completely and the camera lets go; it does not
  fall back to the world's card as a click on empty space does), then `openPanel(null)`, then
  `places.back()`. One press still goes from beside a planet's dot to the whole solar system.
- **"Aim <your spacecraft> at this"** (`#insp-aim`, `updateAim()` in main.ts): one quiet line under
  another object's switches, only while the designer's spacecraft is in orbit and not already on
  a course (`Designer.free`), never on your own spacecraft or its fragments. It opens the
  designer with that object as the target (`Designer.aimAt`) and outlines the collision block;
  timing and the launch button stay the visitor's. Called from `select()` and `rebuildCatalog()`.
- **Fireballs, fly-bys and showers can be watched** (`features/fireballs.ts`, `flybys.ts`,
  `showers.ts`, their cards `.fb-card` in beyond.css): a fireball is a streak from 110 km down to
  its burst height and an `ImpactFlash` on the turning Earth (`new ImpactFlash(parent,
  unitsPerKm, sizeFactor)`); its direction is JPL's Earth-fixed velocity when published
  (`Fireball.velocity`, `vel-comp=true` in fetch-deep), else straight down, and the card says
  which. The camera comes from the SIDE and LOOKS AT the burst (`app.flyToGround(lat, lon,
  alt, look)`): looking straight down from 9° away, as first written, put the whole event off
  the picture. Fly-bys: the closest 24 within 0.05 AU get a Horizons path (marked 3D). A shower
  moves the clock to its peak and pours streaks from the radiant (directions real, numbers not).
- **Explore at the Earth** (it was the Objects panel's Browse tab) is plain groups (Find, Your watchlist, Show, Orbits, Look); types and orbits
  in plain words with a line each (`TYPE_NAME`, `ORBIT_NAME`, `ORBIT_HINT` in filters.ts), one
  line under the color choice saying what the colors mean (`COLOR_HELP` in main.ts,
  `#color-help`), and "Show everything" (`#browse-reset`). The color choice ("Color the dots by",
  `.color-modes`, 7 Dec 2026: the owner disliked the old 3-column pill grid with Data age alone on
  its last row) is one row per mode, the chosen one lit, each with a strip of its own colors
  (`swatchFor()` in render/satellites.ts: hard bands for kinds, the ramp for a scale; main.ts
  paints `.cm-key`). settings.ts binds it like a `.segmented` group and sets `aria-pressed`.
  The interface says "color", not "colour" (the owner's ask): American spelling in what people read.
- **One lit globe per world** (`ui/globeIcon.ts`: the world's small map projected onto a sphere,
  drawn once in an idle moment and kept) is shared by the phone's worlds sheet and the planets'
  hover cards on the solar system. Only what is on screen asks for its globe at once
  (`globeIcon(id, true)`: the phone's place pill, the hover card); every other one waits until
  loading is done (`startGlobeIcons`, called by `boot()`, or by its `catch` if loading failed), and it is painted on a canvas in main memory (`willReadFrequently`), which reads
  back as a PNG without waiting on the graphics card.
- **Phone, How it works** (since 1.0.5 in the home page's screening window): only the scene on show takes room (`.hs-slide:not(.is-on)`
  is laid over it, out of the flow), so no scene ends in a screen of empty grid; the stage is
  always that scene's height plus its padding. "A · within 10 km?" is anchored to the right of
  the picture so it stays inside it.
- **Cards away from the tracker wrap their figures** (`#place-card .telemetry dd`): "190 million
  km (1.27 AU)" was cut off at "(…".
- **A collision being watched ends in slow motion** (`updateFinale()` in main.ts): within
  `FINALE_S` (1.2 s) of the moment the clock's speed is time-left / FINALE_S (never under
  `FINALE_SLOWEST`, 0.012), the close-approach camera closes in to five model sizes
  (`updateEncounter`), the two models meet, and the clock speeds up the same way through the
  break-up before the camera moves out to the cloud. At 10 km/s the last kilometre takes a
  tenth of a second, and the framing kept both in view from tens of km: the owner saw dots and a
  flash. Only while the view shows the designer's pair at 1×; a change of speed, a pause, a
  replay or a jump ends it. `closeEncounter` resets the clock to 1×, so `updateSimulation` keeps
  the slow speed across the moment. The fragments are corrected against SGP4 like the impactor
  (a few rounds each): uncorrected, each started kilometres from the point of impact. The
  flash's size is a share of the view at any distance (it had an 8 km floor that whited out a
  close view).
- **Launches listed only to the hour are drawn once they have flown** (`Ascent.timeApprox`,
  `planAscent`): Launch Library often gives Chinese launches to the hour even while "In Flight",
  and the bell then only flew the camera to the pad. The climb is drawn from the listed time and
  the card says the time is not published to the minute, so the rocket's place along its path
  is a guess. A launch that has not flown still needs a time to the minute.
- **A launch is an object with a card** (`features/launchCard.ts`, `#launch-card` in the right
  dock, the inspector's parts): photo (Launch Library's `image`, else the rocket's model), Camera
  lock / Path / Webcast, and Live (the mission's GOAL in a line, mission time, height, speed, "In
  orbit" counting down to engine cut-off then up since it, a track of the climb's milestones with
  the next one, "Shown live until" = two orbits after orbit), Mission (description, type, orbit,
  customer, rocket, provider, window, weather) and Facts (the provider's, the pad's and the
  world's launch counts; every link). It opens from a click or tap on the rocket, the preview's
  "Details", the bell (which also locks the camera) or "Watch it climb". `App.sideCard(open)` makes
  it one card among the others: opening it closes a satellite's card and a close approach; a
  satellite selected closes it; on a phone it is a sheet like the inspector's. `data/launches.ts`
  parses the extra fields into `Launch.info` (absent in copies saved before it existed).
- **The rocket's preview is hover only** (`ascent.ts`): never on by itself, never with the rocket
  behind the Earth (`behindEarth`), placed clear of the rocket so a click reaches the rocket; the
  satellite hover card steps aside meanwhile (`body.on-rocket`). The old always-on card with a
  Follow button was "loud and in the way". **Layers → Live launches** (`Settings.liveLaunches`)
  turns rockets and paths off; a launch chosen to watch is still drawn (`wanted`), and switching
  the layer off forgets all but the one being followed.
- **The upcoming launches rows** are four short lines (mission + status, rocket · provider, site,
  time + a compact countdown: "T−12:43:40", "T+1 h 49 m", "≈ 14 h") with the picture in a column of
  its own: "lifted off 1 h 49 min ago" squeezed the other lines into single words.
- **Never swallow pointer events on the globe**: the camera controls (OrbitControls) listen for
  the button's release on the DOCUMENT. A feature that stopped a pointerup to keep a click on a
  rocket from selecting a satellite left the controls dragging the view with the button up (the
  owner's "it locks my mouse to the ship"). A feature takes a tap through `app.onCanvasTap(run)`:
  main asks those first, before picking a satellite.
- **The bell counts a launch as an alert only while it climbs** (`CLIMB_ALERT_MS`, 30 min after
  lift-off); Launch Library keeps it "In Flight" for hours, until the payloads are confirmed, and
  from then the bell lists it as ongoing, "in orbit · awaiting confirmation". The drawing on the
  globe lasts two orbits after reaching orbit (the card says until when).
- **"New" says how new** (`freshAge`, `launchDay` in main.ts): the label is "New 2 days · NAME"
  and a new object's card has a line (`#insp-new`): launched when, and how many objects came up
  with it. When the catalogue facts have no date yet, the day the objects were first measured
  (earliest element epoch) stands in, with "about".
- **A collision being watched is seen from beside the TARGET** (`watchCollisionClose`): its model
  large, the camera square to the approach (`flyToFocus(…, side)`), so the impactor crosses the
  picture; framing both kept the camera tens of km out (dots). `ui/impactHud.ts` adds a readout
  over the picture: countdown, the gap on a LOGARITHMIC track (1,000 km → contact, so the scale
  of the distances stays honest), closing speed per km, energy, then the fragments. It sits at the top under the
  bar (at the bottom it covered the open time bar's slider); on a phone it hides while the time
  bar is open (that bar moves to the top when a sheet is up).
- **Removing a simulation (Remove, Clear) must leave nothing behind** (`endSimulation`): the camera
  following the debris cloud is let go, and the slow-motion finish's clock speed is put back
  (`updateFinale` with no plan). The cloud's middle is looked up by catalogue NUMBER, never by
  index: Remove rebuilds the catalogue, and stale indices made the camera follow the middle of 250
  unrelated satellites, near the Earth's centre, with the clock at 1/80 (the owner had to reload).
- **Test scripts that start headless Chrome must stop it and delete its profile even when cut
  short**: an interrupted run left a Chrome and its preview server running in the background.
- **Country names** (`render/countryLabels.ts`, Layers → Country names, `Settings.countryNames`,
  off by default like Borders): points from `public/data/countries.json` (`npm run
  build-countries`: each country's largest landmass, centred on the sphere so Russia and Fiji
  come out right; the area for ranking), named largest first on the side facing the camera,
  never overlapping; the smallest named shrinks with height (600,000 km² at the usual whole-Earth
  view). DOM labels under the satellites' name tags.
- **Every launch links to its page** ("About this launch ↗", in the list and on the climb card):
  `Launch.pageUrl`, Space Launch Now (The Space Devs' own reader site for the same Launch Library
  data) at `spacelaunchnow.app/launch/<slug>/`, built from the service's `slug` only when it is
  a clean slug (`pageOf` in data/launches.ts); every slug checked had a page. Normal-mode answers
  carry no other per-launch links. The list's rows wrap (`.launch-list li`): the climb button and
  the link have a line of their own, and the rocket's picture a column of its own.
- **Tests must not ask Launch Library**: it allows 15 requests an hour, and each fresh headless
  browser asks once. Serve a saved answer (CDP `Fetch.requestPaused`) instead.
- **Worlds are searched like places**: away from the tracker the search lists the Earth with the
  other worlds (`Places.search`), and the Earth's views ("View the whole Earth", low orbit, the
  ring, Earth and Moon: `app.view`) travel to the Earth first instead of doing nothing.
- **Phones: the card of a world or craft is a sheet** like a satellite's (space.css, phones):
  dragged by its header (`#place-card > .insp-head` in `sheet.ts`), tucked to its grip, opened at
  the normal height (`PlacesHost.cardOpened` → `sheets.reset()`), with the name and the tabs
  fixed and the rest scrolling (`mobile.css` section 2e). It was a fixed 46 % box whose
  photo never scrolled away. A world's and a craft's figures use the satellite card's parts
  (`bigs()` and `rows()` in places.ts: `.bigs` for the large figures with the second unit small
  underneath, `dl.rows` for the rest).
- **Phones: How it works** has no full-screen button (it covered the next arrow), and the code
  scenes wrap their lines (hanging indent, a right gutter for the numbered markers).
- **Headless Chrome leaves profiles behind**: `smoke.mjs` and `shots.mjs` delete theirs when
  they finish. Any test script that starts Chrome with `--user-data-dir` must do the same: one
  afternoon of runs without it filled the owner's disk. **And browser processes**: on Windows
  Edge hands over to a second process as it starts, so killing the process a script spawned
  (even `taskkill /T`) stops nothing. `scripts/browser.mjs` (`stopBrowser`) finds the browser by
  its profile folder's name instead; use it, and count `msedge.exe` after a session of runs.

- **The share window is made for presenting** (`ui/share.ts`, `#share-dialog`): the QR code
  large, the site's address to TYPE in large mono type (no "https://", no trailing slash: GitHub
  Pages redirects `…github.io/apsis` to the site), in two unbreakable pieces (`.share-piece`:
  the domain, then `/apsis`) so it wraps only at the slash, and the full link written out in full
  (a wrapped block, not a one-line field that hid most of it). Measured with the published
  address at 1280, 1440, 1920 and 390 px wide. A shorter address needs a custom domain.

## The planetarium dome (`render/dome.ts`, `features/dome.ts`, Nov–Dec 2026)

The first direction after the class project: Apsis on the dome of HPU's Culp Planetarium (a
Spitz SciDome, 50 ft, tilted 23°, two 4K laser projectors). The research, the options and the
plan are in `docs/PLANETARIUM.md`; this is how the code works.

- **A domemaster** is the circular fisheye every fulldome system takes: azimuthal equidistant
  (distance from the centre ∝ angle from the dome's top), the centre the dome's zenith, the rim
  its springline at 180°, **the bottom of the image the FRONT of the dome**, black outside.
  `render/dome.ts` draws the scene with up to six 92° cameras (a cube; the face behind the
  audience only when the field of view is over 180°) into half-float targets sized so their
  pixels match the fisheye's at the zenith (capped by `maxFace`), then one pass folds them into
  the circle; bloom, the NaN guard and the output pass follow, as in `scene.ts`.
- **It mirrors the app; nothing is synchronised.** `DomeRenderer` has a WebGL renderer of its
  own, on a canvas in another window (`window.open` of about:blank, same origin) or over this
  one ("View here"), and draws `kit.picture()` — the very scene and dissolve the main view just
  drew, from a camera of the dome's own (below) — from `kit.afterRender` (`App.onRendered`).
  Everything (places, the dissolve between scenes, selections, time) appears on the dome with
  no protocol to maintain.
  three.js keeps each renderer's GPU copies of shared geometries, materials and textures apart.
  **The one exception:** a texture rendered into a `WebGLRenderTarget` exists only in the
  renderer that drew it. The painted Milky Way was the only such texture in a scene, and
  `Sky.shareable()` (`App.shareTextures()`, called before the first dome frame) read it back
  into a DataTexture. The Milky Way is an ordinary picture now and `shareable()` does nothing,
  but it is still called: anything new that puts a render-target texture into a scene must be
  made shareable there.
- **How the dome is pointed** (`DomeAim`): normally it follows the camera, with the line of
  sight `aimDeg` above the front rim (default 35°, IMERSA's "safe action" band is 10–60°); in
  the sky view (`App.ground()`) it is level with the real horizon, the dome's top leaning
  `tiltDeg` towards the audience's front so a tilted dome shows a level horizon.
- **Things for a flat screen only** carry `userData.screenOnly` and are hidden while the faces
  are drawn (the Sun's lens-flare ghosts). **Point sprites** (anything whose material has a
  `uPixelRatio` uniform) are drawn `dotScale` times larger on the dome. DOM overlays (the app's
  name tags, the place captions, cards) are not on the dome at all; names are drawn for it
  separately (below).
- The dome is drawn from the main window's frame loop: if that window is hidden or minimised,
  the dome freezes (the dome window's hint says so). Keys pressed in the dome window are passed
  on to the app, except F (full screen) and G (the calibration grid).
- **Record** is `MediaRecorder` on the dome canvas (WebM, ~10 bits per pixel per second): real
  time, so it is only as smooth as the machine. A frame-exact offline render (fixed time step,
  PNG sequence) is the next step on the roadmap for films a planetarium will play.
- Never verified on real hardware BY US: a dome, a second display in full screen, a capture
  card (the planetarium's director ran the first version on the dome on 4 Dec 2026; her notes
  are in `docs/PLANETARIUM.md`). Verified in a browser: the fisheye geometry (the line of sight
  lands at the set height; rings and spokes of the grid where they belong), the sky view's
  level horizon, the solar system and the dissolve into it, closing, and everything below.

### After the first trial on the dome (Dec 2026): the rules it brought

The director's notes: all motion too fast at that scale, the idle turn sickening, labels
wanted, "Window" the only output that did not lag. The owner added: orbit lines litter the
dome, and a view from the Sun (built, then taken out in 1.0.2: the owner did not like it).

- **The dome never copies the operator's camera; it follows it** (`DomeCamera` in
  `render/dome.ts`, `DomeMotion`). Each frame the dome's pose is worked out relative to what
  the operator's camera turns about (`DomePicture.target`: `controls.target` of the scene on
  show): its orientation turns towards the operator's at no more than `turnDegS` (6°/s by
  default), with a soft start and a landing that stops ON the view (`RAMP_S` for both: speed
  falls as √gap, so there is no tail of last degrees; it was an exponential, `GAIN`); its
  distance from the target changes by ratio at `turnDegS / 12` e-folds a second; the side of
  the target it is on eases at the turn's pace. So a drag becomes a slow turn ABOUT THE SAME
  POINT, never a cut through the planet. It goes round everything else that is solid too, and
  a way that would take too long is cut: see "Before the second session" below. Rules learned
  while building it:
  - The dome's position is kept ABSOLUTE and re-expressed about the target every frame. A
    first version stored "distance from the target" and, when the operator let go of a
    satellite (the target jumps to the Earth's centre while the distance was still 100 m), put
    the dome's camera inside the Earth for seconds.
  - A target that moves AND takes the operator's camera with it (a followed satellite, a
    planet with the clock running) carries the dome's camera too; a target that moves on its
    own (a flight) does not. The test is one line: |ΔP − ΔL| ≤ ½ |ΔL|.
  - `DomePicture.floor` (and `other.floor`): the radius of the world at the scene's origin; the
    dome's camera is pushed out to it. `App.picture()` in `main.ts` fills it per scene
    (`places.floorOf`), and sets `free` in a first-person view (nothing to turn about: the dome
    turns about the camera's own position).
  - During a dissolve the incoming scene is drawn with THE SAME LAG, in that camera's own axes
    and scaled by the two cameras' distances to their targets (`otherPose`); when that camera
    takes over, the dome carries on from `otherPose`. Any other change of camera is a cut.
  - In the sky view the dome's "front" comes from the dome's own camera, not the operator's.
  - **Freeze** (it was "Hold", which only stopped the easing: selecting something, going aboard,
    changing world or the clock all still reached the dome, and the owner called it "very
    buggy") keeps the dome's PICTURE: `DomeFrame.still` makes `DomePass` draw the frame once
    more at full brightness into a kept buffer and then show only that, touching no scene;
    `fade` still applies to it. `features/dome.ts`: `hold` is what the operator asked, `frozen`
    the still being shown, `strayed` anything no calm travel can follow (another camera, a
    dissolve, a first-person view, a linked display travelling). On release: if the dome's
    camera can reach the operator's view within `LONG_WAY_S` (it times the way itself, from
    where the still was taken; it was "turn ≤ 25°, offset ≤ 60 %"), with the same selection, no
    jump in time and not aboard, the dome carries on; otherwise `thaw`: the still fades to
    black, `snap()`, the live picture fades in. Cut while frozen is that release, forced. No
    cut may START while frozen (autoplay and a display's "appears" both wait).
    It does not need the calm camera. A linked display's own page goes on following the
    operator behind its still (place, selection, clock, camera); its dome camera stays where
    the still was taken, and the release is judged from there. **Cut** is a fade
    to black, `snap()`, and a fade back (`features/dome.ts`).
- **The app's own motion is paced while a dome is on** (`App.setPace(drift, hold)`):
  `CameraRig.driftScale` and `SpaceView.driftScale` scale the idle turns (25 % by default),
  `Cinema.pace` and `SpaceTour.pace` lengthen each scene (×2). `close()` puts them back.
- **Names** are drawn in the fisheye, after the fold (`LabelLayer`): `App.domeLabels(eye)` gives
  `DomeLabel`s for the scene on show (tracker: the selected object, `Labels.named`, Sun, Moon,
  planets, constellations while their figures are on; elsewhere `SpaceView.domeNames`), each a
  small canvas texture placed where its object falls on the dome, under it, `labelDeg` tall.
  Not sprites in the scene: a flat name would be cut and bent where two cube faces meet.
  Which way up: seats facing the front (the default, a tilted dome) read upright from the front
  rim over the top to the back, turning towards the dome's top only at the sides; `ring` is for
  seats in a circle. The world at the origin hides names behind it (`floor`).
- **Orbit lines are on `GUIDE_LAYER`** (three.js layer 2, `scene.ts`; every app camera enables
  it): `SpaceView.addLine` and the screening cells. With `clean` the dome's face cameras leave
  that layer out. A new guide line that should stay off the dome goes on that layer.
- **There is no view from the Sun any more** (taken out in 1.0.2: the owner did not like it).
  `DomeMotion.outward`, `App.atSun()`, `App.goSystem()` and the dome's `sun` setting are gone;
  `load()` drops a saved `sun`. Do not bring it back without asking.
- **4K on the dome** (1.0.2; the Culp dome is fed 4K, and the owner asked for it "as clear and
  high def as possible"):
  - The output is every pixel of its screen (`setSize`: css size × `devicePixelRatio`). The
    limit is on the CIRCLE, the shorter side, at 4,096, and the longer side stops at 8,192.
    Until 1.0.2 the 4,096 limit was on the longer side, so a wide desktop shrank the dome.
  - Faces match the fisheye at the zenith up to `maxFace` = 3,072 (2,704 for a 4,096 circle at
    180°, 3,040 at 160°), never above the card's `maxTextureSize`. It was 2,048, which left the
    top of a 4K dome a quarter softer than its rim. `maxFace` is not a setting: `load()` drops a
    saved one, and `drawFrame()` always passes `DOME_DEFAULTS.maxFace`, whatever a linked
    operator's page sends. At 2,704 the five faces take about 440 MB of graphics memory.
  - Names are 96-pixel pictures (`LABEL_PX`): a 2.2° name is about 50 pixels tall on a 4K dome.
  - While the dome is drawn over this window ("View here", and always on a `#display` page)
    `App.onRendered(draw, true)` sets `SceneKit.covered`: the main view, hidden under it, is
    not drawn at all (its scene is still updated; the dome draws it), and the graphics card is
    the dome's. A pop-up dome window leaves the main view drawn.
  - The status line says it in words: "3,840 × 2,160, the dome 2,160 pixels across (2K) · full
    detail". A linked display reports the same to the operator, and says when its window does
    not fill its screen (`fills`, with the screen's size), because then it draws fewer pixels
    than the projectors have.
- **Picture quality and pace:** multisampled faces (4× up to 1024², 2× up to 1536² at full
  detail), an FXAA pass after the output pass, and `detail` (face resolution × 0.5–1) under
  "Keep it smooth": it steps down under 40 fps, then CHECKS that the step helped, and if not
  puts it back and stops (a 30 Hz output or a throttled window is not a slow GPU; the first
  version dropped to 50 % in a browser pane capped at 30 fps and gained nothing).
- Testing the dome's camera in a browser: there is no way to see lag in a screenshot. Expose
  the `DomeCamera` on `window` for the session and read `lagDeg` and `pose.position` while
  dragging (remove it after).

### The day of the first working session (4 Dec 2026): controls, autoplay, aboard a spacecraft

- **The dome's picture never carries a control** (the owner's rule: "there shouldnt be any buttons
  in the dome view"). The pop-up dome window has none. Everything is on the operator's screen:
  the dome's own page, Tools → Planetarium dome (a button of its own in the column from 1.0.3 to 1.0.4; at every world; two tabs: Show for
  what is used during a show, Setup for what is set once for a room), and, while a dome is on,
  `.dome-remote`, the dome chip in the time capsule (`#dome-chip`: Freeze, Cut, how far behind the
  dome is, All controls, which opens that page). "View here" hides the whole interface, so there
  the chip moves to the corner of the window (`placeRemote()`) and All controls opens
  `.dome-desk` (a window the SAME controls element is moved into: `setDesk()` reparents
  `.dome-panel`, so there is one set of controls and one set of listeners).
  The controls open with a header written from the real state by `writeHead()`: what is driven
  (`.dome-state`: "Dome window open", "Showing the dome here", "Linked to dome display G9U8D",
  "The dome is off") and one short line about its picture (`.dome-out`, `outWords()`: "4K, 60
  frames a second", plus "frozen", how far behind, "recording 0:12"; the full figures are its
  tooltip and the link line on Setup). **Freeze is a switch** (`.dome-hold`, `role="switch"`,
  with "Frozen: the dome keeps its picture" under its name) so its state is plain in the dark;
  the chip's button reads "Frozen" on white while it is on. Cut is the one button under it.
  In "View here" the chip and "Leave the dome view" fade out 2.5 s after the pointer rests
  (`body.dome-rest`) unless the desk is open. A dome-only switch is a setting in `DomeSaved`
  read by `drawFrame()`; what the operator's own Layers show is never changed for the dome.
- **Autoplay cuts** (`App.autoplaying()`): with the calm camera on, a tour's change of scene left
  the dome 50–100° behind and turning all through the next scene. When the way is too long
  (`etaS > LONG_WAY_S`; it was "over 25° behind"), the dome fades to black, waits (at most 5 s)
  until the operator's camera has stopped flying (`DomeCamera.leadDegS`), snaps and fades
  back. Since 1.0.3 that is the rule for every long way, not only an autoplay's (below).
- **A first-person view is always a cut** (`picture.free` changing): the calm camera otherwise
  swooped from orbit down to the ground station.
- **Aboard a spacecraft** (`aboard()` in `features/dome.ts`): go to the Earth, select the craft by
  catalogue number (25544, 48274, 20580, or the selection) and switch the ride-along on. What
  the audience looks out of is chosen in the ride-along itself and the dome MIRRORS it (since
  1.0.4: see "Ride-along cabins and the Earth from low orbit"); the dome's page has no cabin
  choice of its own. Until 1.0.4 the dome's cabin was a painting laid over its picture by the
  fisheye pass (`uCabin`, `DomeSaved.inside`, `DECK_HORIZON_DEG`); the owner found it flat and
  not the least realistic at the working session, and it was removed. `load()` drops an old
  `inside`; `Settings` moves it to `cabin` once ('none' → open).
  - `cabinAim()` turns the dome to the cabin (`picture.cabin`: kind and the cabin's axes):
    in the Cupola straight down is `CUPOLA_NADIR_DEG` (35°) above the dome's front rim, where
    the audience looks, and the dome's top leans from there towards the heading, so the skirt,
    the hatch and Node 3 are over and behind the audience (Dec 2026: with the top straight
    DOWN the Cupola, nearly all window, filled the whole dome with the Earth, which the owner
    found did not look good on the dome); on the flight deck its top
    is the deck's roof tipped `DECK_TIP_DEG` (25°) towards the heading, so the horizon, which
    stands `DECK_HORIZON_ABOVE` (10°) over the deck's line of sight, is about 35° above the
    front rim at ANY height. The heading is the operator's look made level in the cabin (or,
    looking straight down, their screen's up). It still undoes the tilt the renderer adds to a
    level-horizon aim. Names are left off cabin views.
- **Zoom on the dome** (`DomeOptions.zoom`, `zoomOffDeg`): a first-person view's wheel only
  narrows the flat screen's field of view, which a dome does not have, so the fisheye pass
  magnifies the scene instead (angle from an axis divided by the zoom) by tan(55°/2) / tan(fov/2),
  1–4×, about the line of sight. Not inside a cabin (zoom 1): the cabin is drawn into every
  cube face with the rest, and magnifying it would make the room larger than it is. Names are
  left off while zoomed. The operator's field of view crosses the link in the camera message (`f`).
- **A display's `failed` place is `null` when there is none**: it was `''`, which is also how
  the tracker is written, so a linked display never came back to the Earth from another world.
- **The selected object's orbit line and ground track are on `GUIDE_LAYER`** (`orbitLine.ts`,
  `groundTrack.ts`), so "Hide orbit lines" keeps them off the dome too (the Station's own orbit
  ran through the middle of the Cupola).
- **Never-fail drawing**: `draw()` wraps `drawFrame()`; thirty failed frames in a row close the
  dome with a toast. `dispose()` gives the WebGL context back (`forceContextLoss`), or opening
  and closing the dome a dozen times ran the browser out of contexts.
- **Keep it smooth** waits 8 s after the dome starts (the first seconds compile shaders) and may
  raise the detail again, twice at most, after 15 calm seconds.
- **The dome's floor is never further out than the operator** (`Math.min(floor, |P|)`): standing
  beside a rover the operator is inside the nominal radius, and the dome hovered above.
- **A dome on another computer** (`features/domeLink.ts`, the last part of `features/dome.ts`).
  A planetarium has two computers: the operator's, and one wired to the projectors (at Culp:
  Spitz's Renderbox, whose desktop IS the dome). Before, the operator worked the whole app
  through a remote-desktop window on the dome computer. Now the dome computer opens the site
  with `#display` (a page that is only the dome's picture and, until linked, a five-character
  code), the operator types the code in the dome controls, and the display FOLLOWS:
  - **Nothing of the picture crosses the link.** Each end is a whole Apsis. The operator's end
    sends, four times a second when changed, a state (`where` as a share link says it,
    selected catalogue number, first-person view, every setting but `landing` and `quality`,
    the dome's own settings, Freeze, a count of Cuts) and, fifteen times a second, the clock and
    the camera (offset from its target, orientation, target, up). The display's `reconcile()`
    goes to the same place as a visitor would (`App.goWhere`: a change of world is travelled
    and dissolves on the dome; a craft chosen or let go appears through black), selects the
    same object, sets the switches, keeps its clock on the operator's (a jump when far off,
    otherwise running a little fast or slow; "live" means each computer's own present), and
    `applyCam()` puts its camera where the operator's is before the dome's calm camera reads it.
  - **A camera carried by its target** (a followed satellite) is placed about the DISPLAY's
    copy of that object (`ride`): two clocks a tenth of a second apart put a satellite hundreds
    of metres apart. In a ride-along only the direction of view is copied.
  - **Transport:** on one computer a `BroadcastChannel`; between two a WebRTC data channel
    through PeerJS and its public broker (a new library, fetched only when a link is asked
    for). The broker passes the handshake only. A network that keeps its computers apart lets
    the handshake through and not the connection: both ends then say so in words (`BLOCKED`).
    `localStorage['apsis.link.network'] = '1'` leaves the same-computer way out, for testing.
  - The operator's end counts as "a dome is on" (`driving()`): the strip, All controls and
    the paced idle drift work with no dome of its own.
  - **Reload the dome** (`.dome-link-reload`, beside Unlink while linked; 1.0.2, so the dome
    computer needs no remote-desktop window to be refreshed): the first press asks "Reload
    now?", a second within 4 s sends `{ k: 'reload' }`, and the display runs
    `location.reload()`. It keeps `#display` and its code (`apsis.link.code`), so it links again
    by itself and goes back to the operator's view; the operator's status says it is reloading.
    The display lets go of its code on `pagehide`, and a display that finds its code still
    taken at the broker (`unavailable-id`: its previous page not yet noticed as gone) asks again
    every 3 s for 45 s (`join()` in `domeLink.ts`) before saying the code is in use.
  - **"Use this computer as the dome"** (`.dome-be-display`, under View here and Record): the
    page is loaded again with `#display` (`history.replaceState` first: setting the hash would
    be read as a share link). A `#display` page (`isDomeDisplay()` in `ui/dom.ts`) installs only
    `DISPLAY_FEATURES` (main.ts: `ascent`, `dome`, `skyPaths`, what draws in the dome's
    picture) and skips `warmLater()`: the link carries the place, selection, settings, clock and
    camera, and none of that needs the lists, panels or the services behind them. A new feature
    module that draws in the scene must be added to that set, or the dome will not show it.
  - **Keep it smooth on a display is the operator's switch** (1.0.2; it was the display's own,
    and the display has no controls). The display's output size is always its whole screen.
  - **Verified:** every part of following, between two tabs over the BroadcastChannel (select,
    Cut, aboard a spacecraft with the flight deck, a journey to Mars). **Not verified:** the
    WebRTC connection itself. In the test browser and in two headless Chromes on one Mac the
    handshake arrives and ICE never completes (no mDNS there); on a real network it is untried.
    If the planetarium's network blocks it too, the next step is a relay (in the roadmap).
- Not done, from the same review (in `docs/ROADMAP.md`): the space views' star backdrop is
  centred on the operator's camera (a few degrees off), the sixth cube face is
  drawn for any field over 180°, layout follows only `resize` events.

### Before the second session (6 Dec 2026): one operator, solids, the cut for a long way

The owner, after the first session: with the dome frozen the picture "tries, and ultimately
does stay in place, but it keeps getting snapped back" while the operator moves; and on the
way to the operator's view the dome "would often travel directly through planets and moons and
models". Checked by measurement in the running app (the scripts drove headless Edge and read the
dome's canvas back every frame); `scripts/check-dome.mjs` keeps the camera's part checked.

- **A display follows ONE operator's page** (`mine()` in `features/dome.ts`). With one page
  linked, a frozen picture did not change by a single pixel in any output (pop-up window, View
  here, linked display: thousands of frames read back while dragging, zooming, selecting and
  travelling). With TWO pages linked to one display under the same code (a second window or
  tab, a page left open on the dome computer, somebody else's laptop) the display obeyed both in
  turn: frozen by one and released by the other, its camera thrown between two views (measured:
  10 switches in 11 s, 70 live frames a second, steps of up to 21°). Every `c` and `s` message
  now carries its page's `id`; the display follows the page it heard from LAST for the first
  time (not judged by clocks: two computers' differ), ignores the one it took over from and
  sends it `{ k: 'taken' }`, on which that page unlinks and says why. Pressing Link again takes
  the dome back (a new id). Never let a display act on a message without asking `mine()`.
- **A lost link never releases Freeze** (round 2, the owner's own case: ONE laptop linked to
  the dome computer over the network). Until then the display's `lost` handler called
  `setHold(false)`, and `domeLink.ts` took 6 s of silence for a lost link. So any pause of 6 s
  on either computer (a world loading, shaders, a dome computer slow under remote desktop)
  dropped the link; the display released Freeze, its calm camera set off after the operator's
  new view, and the next `s` message froze it again with a NEW still. At rest that is
  invisible (the views are the same), so it showed only while the operator moved. Measured over
  WebRTC between two browser profiles (`apsis.link.network` = 1): the display's page blocked
  for 7 s every 15 s lost the link 4 times a minute, each time 0.3 to 3 s of live picture (263
  live frames in a minute of Freeze); with its page slowed 20 times, 2 losses and 51 live
  frames in 68 s, and 26 calls made, a dozen connections open at once. After: 0 losses and 0
  live frames in both, 4 calls; a true loss (a 20 s block) leaves the dome frozen, the link
  comes back, and the operator's release then works. The rules now:
  - The display keeps `hold` through `lost`. Only a `s` message changes it: the same page
    when it is back, or the next page to link. Never release anything on the display from a
    link event.
  - `domeLink.ts`: `SILENCE_MS` is 15 s; a one-second tick that comes more than `STALL_MS`
    late means THIS page was held up, so silence is not judged on that tick (what the other
    end sent is still queued behind the timer); the operator has ONE call out at a time
    (`pending`, replaced only after `patience`: 20 s, doubling to 60 s), keeps the first
    connection answered and closes any other; the display uses the connection the operator
    talks on and closes the one before.
  - A gap under 10 s (`GAP_MS`) is not shown on the dome: no code plate, and no cut from black
    when the link is back (`arriving` only on a first link or after a longer gap, never while
    frozen).
  - Keep it smooth is not judged while frozen (a still's frame rate says nothing).
- **What is solid** (`DomePicture.solids`, filled by `App.picture()` in `main.ts`): spheres in
  the shown scene's own axes, each frame, the radius already holding a small margin. In the
  tracker: the Earth (× 1.015), the Moon as drawn (four times its size, × 1.03; `Sky.moon`) and
  the models on show (`SatelliteModel.solid`, a sphere of `MODEL_REACH` × its scale). At a place
  and on the solar system: `SpaceView.solids()`, the six bodies nearest the operator's camera
  at their drawn radius × `bulge` × 1.03 and the selected craft's model, at `item.pos` (from the
  floating origin; never `item.at`, which is from the Sun). A first-person view has none.
  `other.solids` is the same for a scene being dissolved in. Anything new that is drawn solid
  and large enough to fly through belongs in this list.
- **The dome's camera goes round them** (`DomeCamera.clear`, after every step of `ease`). For
  each solid the camera keeps outside `min(radius, the operator's own distance)`: it may come
  as near to a surface as the operator's camera is, no nearer. It also keeps the distance it
  had, up to `ROOMY` (2) radii, unless the operator is nearer: a world passed on the way never
  swells to fill the dome. A step that would land inside is put back on that sphere, so the way
  is a slide over the limb; a step that would jump clean across a small solid is put on its
  limb. `floor` is still obeyed (a scene that names no solids). The near plane follows the
  nearest surface, not only the target, because the dome's camera is not where the operator's is.
- **A long way is cut, not travelled** (`LONG_WAY_S` = 4 s, `render/dome.ts`). Each frame the
  camera sends a copy of itself ahead (`ease` in 0.1 s steps, the operator's view standing
  still, the same solids) and `etaS` is how long the way takes, or `Infinity` past the limit.
  At 6°/s that is a turn of about 19° or a change of distance of about five times. Longer:
  `features/dome.ts` fades to black, snaps and fades in (0.4 s out, 0.6 s in), AT ONCE when the
  app itself is flying the operator's camera (`picture.flying`: a click's flight, a journey; an
  autoplay), and for the operator's own hand once the view has been at rest for `REST_S`
  (`DomeCamera.restS`: under 3°/s of turning and 0.2 e-folds/s of distance), so a slow drag is
  still followed calmly and never blinks. Never during a dissolve (the two scenes are followed
  together), in a first-person view, or while frozen. This is also what makes the jumps of scale
  on the true-scale solar system quick (from beside a world to the inner planets is a factor of
  thousands: 16 s at 0.5 e-folds/s, now a cut of about 2 s). The comfort limits are unchanged.
- The idle drift round a followed object is 4°/s at 100 % and 1°/s at the dome's 25 %: with
  Idle drift set over about 75 % the view never counts as at rest, and a long way is followed,
  not cut.
- **Keep it smooth has a second step: the output's own size** (`sharp` in `features/dome.ts`:
  1, 0.75 or 0.5 of the screen's pixels, "Window" output only; the canvas keeps its CSS size and
  is stretched). Less detail only makes the cube faces smaller, and on a slow adapter they are
  not what costs: Intel Iris Xe on a 3,840 × 2,160 output drew 16 frames a second at full
  detail, 19 at half detail and 54 with the output at half size (measured). So when a step of
  detail has not helped (`detailFailed`) or has run out, four slow seconds bring a trial of a
  smaller output, judged like the detail's (12 % better within 2 s, or it is put back and the
  matter is `settled`: a 30 Hz output, a busy machine). It is given back once a session at
  most, after 30 smooth seconds (each change makes the buffers anew). The status line and its
  tooltip say so ("1,005 pixels across (50 % of the screen's size)"), a linked display reports
  it in `r` (`sharp`), and switching Keep it smooth off and on starts afresh at full size.
- **A still kept at another size keeps its shape** (`uFit` in `DomePass`): the frozen picture
  is not drawn again when the output's size changes (a window resized, the step above), so it
  is shown with its circle across the shorter side and black beside it, never stretched.
- **This PC's NVIDIA adapter returns wrong memory** (RTX 3070 Ti Laptop, driver 32.0.16.1088):
  a plain WebGL2 page with no Apsis code, 24 half-float textures of 4,096² cleared to one
  colour, read 10 of them back with blocks of 9,000 to 65,000 wrong pixels (NaN, 20,480, −1.5);
  the same on Intel Iris Xe read back clean. That is the "multicoloured specks", and on the
  dome the bloom spreads each bad pixel: at a 4K circle (about 1 GB of buffers) the picture is
  mostly black with coloured blobs every time, at 2K it is usually clean and sometimes washed
  out white. It is not an Apsis bug and nothing in the page can guard another buffer's memory;
  the same 4K picture on the Intel adapter is right (7 frames a second). Judge dome pictures
  from this PC on the Intel adapter, or on another machine.

## Ride-along cabins and the Earth from low orbit (1.0.4; `render/cabins/`, `render/orbitAir.ts`)

After the working session at the dome the owner found the painted Cupola "not the slightest bit
realistic", the cabin flat "as if painted", the Earth from 400 km blurry and dull, and the whole
picture too dark. He asked for no cabin buttons on the dome's page: riding along, you flip
between the views. What replaced it:

- **Where it is chosen**: a flipper in the ride-along's banner (`.fp-cabins`, the app's
  `segmented` control, built in `firstPerson.ts`): Open (nothing in the way, the view as it
  always was), Cupola, Flight deck. **B** steps through them (one line in the keys list,
  `index.html`). The choice is `Settings.cabin` (default `cupola`; an old `apsis.dome` `inside`
  is moved over once). Each has a natural look (`CABINS`): the Cupola straight down (pitch −90,
  field of view 86), the flight deck ahead with the horizon in the windscreen (pitch 4, 70),
  Open as before (−35, 55); a change of cabin eases the view there. On a phone (≤ 760 px) the
  flipper is the banner's second line, its full width, each choice 40 px tall
  (`.fp-banner.is-ride` in `firstPerson.css`). The dome has no choice of its own: it mirrors the
  ride-along (`picture.cabin`, `cabinAim` above), and the dome's picture never carries a button.
- **The cabin pass** (`cabins/cabinPass.ts`, `CabinView`). The tracker's scene is in thousands
  of km and its near plane while riding is ~20 km, so a cabin is a scene and camera of its OWN,
  in metres (near 2 cm, far 60 m). `SceneKit.setOverlay(draw)` enables an `OverlayPass` right
  after the scene's RenderPass (before the dissolve, the NaN guard and the bloom): it clears the
  depth and draws the cabin with the orientation and lens of the camera that has just drawn the
  outside (its projection matrix with the cabin's own depth range). The dome's `Fisheye.draw`
  calls the same overlay after each cube face with THAT face's camera, so the fisheye folds the
  cabin with the rest and there is no seam. The cabin is turned to `fp.rideFrame` (forward along
  the track, up its roof); on the flight deck that frame is pitched nose down by the horizon's
  dip plus `DECK_HORIZON_ABOVE` (10°), so the horizon stands in the windscreen at any
  height. A cabin is built the first time it is asked for (`setKind`) and kept;
  `updateRide()` in `main.ts` runs it each frame. Riding along, the points and name tags within
  3 km of the eye are left out (`cloud.hideNear`, `labels.hideWithinKm`): they are the craft
  itself and what is docked to it, and showed as glowing blobs and names in the window. While a
  cabin is drawn `body.in-cabin` hides every name tag (`#labels`), which would float over its
  walls.
- **Scale rule**: a cabin is at its real size in metres and nothing in it is enlarged (the
  Cupola 2.95 m across, its top window 80 cm); it never enters the tracker's scene, and nothing
  outside is changed to suit it. The eye is placed where a person's head would be: in the
  Cupola 11 cm above the base ring, low enough that the horizon (70° from straight down)
  crosses the side windows, whose glass ends at 76° (from 27 cm up it ended at 68° and the
  horizon never showed).
- **The two cabins**: `cupola.ts`, the Space Station's Cupola from ESA's and eoPortal's figures
  (sources in its header): seven windows (80 cm top, six trapezoids) in machined frames with
  bolt rings and seals, shutters open outside, the knobs that work them, ribs, the flange and
  skirt with closeout panels, handrails, the Robotic Workstation (two laptops on arms, the hand
  controllers, a switch panel) and Node 3's aisle and lights beyond the hatch. `flightDeck.ts`,
  laid out like the Shuttle orbiter's forward flight deck (NASA's crew compartment description
  and the Crew Operations Manual): six forward windows, two overhead, two aft, the glare shield,
  the glass displays, centre console, overhead panels. Geometry and painted canvas textures
  (`cabinKit.ts`), no photographs.
- **The light** (`cabinKit.ts`'s header): Earthshine (a view factor per vertex, baked once by
  casting rays out through the window openings, times how bright the Earth below is just then:
  forty looks across its disc in `CabinView.update`), sunlight only where the line to the Sun
  leaves through a window (the openings are a few planes in uniforms; reddened and cut as the
  craft enters the Earth's shadow), up to four lamps, glowing screens, a little bounce light, and
  reflections in metal and glass. By day the Earth must stay the brightest thing in view, as in
  the crew's photographs: the Cupola's Node 3 lights are dim (0.7) beside it.
- **Cost** (counted with a hook on WebGL's draw calls): each cabin is about ten merged meshes,
  one per material, so one pass is 10 draw calls; the Cupola is 24,029 triangles, the flight deck
  2,344. On an ordinary screen that is one pass a frame; on the dome five (one per cube face that
  sees it), so the Cupola adds 50 calls and 120,145 triangles a frame and the deck 50 and 11,720.
  `OrbitAir` adds one call and 36,864 triangles a camera. Whole frames riding along over the
  day side (1440 × 900): Open 81 calls / 210k triangles, Cupola 121 / 269k, flight deck
  90 / 212k; the dome at 1600²: Open 338 / 943k, Cupola 396 / 1.16M, deck 287 / 802k.
  `CabinView.cost` reports a cabin's own count.
- **The Earth from low orbit** (`orbitAir.ts`, and `uOrbit` in `tiles.ts`). Close to the
  ground the map tiles cover the globe completely, and the globe is where the clouds, the haze
  and the air's blue live, so from the Station the ground was a cloudless, airless photograph.
  `OrbitAir` is one spherical cap 9 km up, centred under the camera (one draw, 37,000
  triangles), drawn only while riding along below 1,500 km: clouds from the globe's own cloud
  map given edges by three scales of 3D noise, their shadows, lumps lit towards the Sun, and the
  air as single scattering in a slab (Rayleigh optical depth 0.05 / 0.10 / 0.23, haze 0.028 with
  a Henyey–Greenstein phase of g = 0.72, a third more for multiple scattering), which blues and
  fades the ground towards a bright limb. `tiles.setOrbit(amount)` adds a Sun glint on water
  (Cox–Munk slopes at about 6 m/s of wind, peak reflectance about 0.15; water told by its colour)
  and breaks the city lights into points. With `uOrbit = 0`, every other view, the tile shader
  takes exactly its old path: EarthTiles is unchanged everywhere else.
- **Exposure**: footage from orbit is exposed for the sunlit Earth. While riding along
  `SceneKit.setExposure` switches to Neutral tone mapping at an exposure of 1.5 by day and 2.3
  at night (`RIDE_EXPOSURE_DAY` / `_NIGHT` in `main.ts`, eased by the Sun's height under the
  craft) and lifts the bloom threshold to 2.2 (`BLOOM_THRESHOLD_EXPOSED`), so only the Sun and
  the glint bloom; the dome takes the same from `picture.exposure`. Everywhere else: no tone
  mapping and a threshold of 0.9, as before. The brightness scale: a white ground under the Sun
  straight overhead is 1.1 in this scene's light.

## The real sky (`src/space/stars.ts`, `src/space/skyBodies.ts`, `render/sky.ts`, Dec 2026)

Built for an astronomer's review: the sky behind every view is data, with its evidence in
`scripts/check-sky.mjs`. Nothing in the sky is generated or entered by hand any more.

- **The files** (made by `scripts/build-sky.py`, run by hand; its header has every address,
  version and SHA-256; `docs/DATA.md`, "The sky", has the credits and what was changed):
  - `public/data/stars.bin`: the 15,556 stars of the HYG database v4.4 to V 7.0, brightest
    first. 16-byte header (`APST`, version, record size, count, limit), then 24 bytes a star:
    J2000 right ascension and declination in milliarcseconds, proper motion (μα·cos δ, μδ,
    mas/yr), V × 100, B−V × 1000 (32767 = not measured), Hipparcos number. 373 kB.
  - `public/data/starnames.json`: `[index, proper name, "α Ori"]` for the 2,345 named ones.
  - `public/data/constellations.json`: Stellarium's "Modern (IAU)" culture: 88 figures as
    Hipparcos pairs, names, abbreviations; 781 boundary edges on the B1875.0 grid, each with
    the two constellations it parts.
  - `public/textures/milkyway.webp` (4096), `_m` (2048), `_s` (1024): ESA's Gaia EDR3 map,
    turned to equatorial J2000 (u = (RA − 180°)/360, north up), catalogue stars painted out.
  **These files are CC BY-SA** (4.0, and 3.0 IGO for the Milky Way). Keep each made from its one
  source, in files of its own, credited in About and DATA.md; do not merge them into other
  data or into the code. That is what keeps the share-alike terms from reaching the rest.
- **`space/stars.ts`** is pure maths Node can import: the file parsers, `precession(years)`
  (IAU 1976: ζ, z, θ as one matrix), proper motion, B−V → temperature (Ballesteros) → colour
  (a black body's), `brightnessFromMagnitude`, figures (`figureSegments`, `figureCentre`) and
  boundaries (`boundarySegments`: a parallel of 1875 is an arc, cut every half degree, then
  turned to J2000).
- **Frames.** The tracker's frame is the equator OF DATE, so `render/sky.ts` puts the Milky
  Way, stars, figures and boundaries in one group (`celestial`) turned by the precession
  matrix as ONE quaternion (the scene's form of it is S·P·Sᵀ). `Sky.backdrop()` copies are NOT
  turned: the views beyond the Earth are J2000. Proper motion is in the vertex shader
  (`aMotion × uYears`), so nothing is recomputed on the CPU per frame: the years are one uniform, and the
  quaternion and the label centres are renewed only when the clock has moved 0.01 of a year
  (half an arcsecond of precession).
- **Left out on purpose**, and said so wherever accuracy is stated: nutation, annual
  aberration, stellar parallax, refraction. The check ADDS nutation and aberration itself to
  show the residual against the almanac is then under an arcsecond.
- **Loading.** `createSky(kit, globeReady)`: the star file is asked for only once the globe's
  first maps are in, so it never delays the first frame; stars and figures fade in over a
  second; the Milky Way's 1024 copy first, then 2048 on a phone or 4096 on a computer at idle
  (`renderer.initTexture` before the swap). Any file failing leaves that layer empty and the
  rest working. `sky.constellations` is EMPTY until the files arrive: read it each time
  (`host.figures()` users rebuild their tags when its length changes).
- **A decoded `ImageBitmap` ignores `flipY`.** The Milky Way was upside down (the Magellanic
  Clouds beside Polaris) until the flip was asked of `createImageBitmap` itself.
- **The look** (set against Stellarium's defaults, on a monitor only): the star shader's size
  and intensity law and the Milky Way's `MILKY_WAY_GAIN` / `MILKY_WAY_CURVE` are commented in
  `sky.ts` with what was wrong before. One `THREE.Points` draw call for the stars.
- **`space/skyBodies.ts`**: `skyPlace(id, t)` is where the Sun, the Moon and the five planets
  are from the Earth's centre (J2000 and of date); planets light-time corrected, the Sun and
  Moon at the instant. `moonAndSunOfDate` is what the eclipse shadow uses: the same Moon.
  `planetMagnitude` is the Astronomical Almanac's formulas.
- **The evidence** (`scripts/check-sky.mjs`, in `npm run check`; no network): the star file
  against HYG's own values; Meeus example 21.b to 0.005″; 54 navigational stars against the
  U.S. Naval Observatory's almanac data for 6 Dec 2026 (`scripts/fixtures/usno-celnav.json`:
  as drawn within 32″, with nutation and aberration added 0.98″); all 88 figures resolve; every
  one of 1,516 Bayer-lettered stars falls inside the boundary of the constellation its letter
  names; Sun and planets within 0.6″ of JPL Horizons, the Moon 15″. If you change `stars.ts`,
  `skyBodies.ts` or a sky file, run it.
- **Layers:** Stars, Constellations, Constellation borders (`Settings.boundaries`, off by
  default), Planets, Names in the sky, all `data-everywhere`. In the sky view a tap finds a
  named star of magnitude 4.5 or brighter (`sky.namedStars`) before a constellation.
- Not verified: the look on a real dome and on a real phone; the dome's own renderer with the
  new sky (it draws the same scene, and was not opened in this pass).

## Satellite paths in the sky view (`features/skyPaths.ts`, 1.0.4)

The owner asked for "a toggle to be able to see the satellite orbits from ground view" and chose
the long exposure: in the sky view every satellite above the horizon leaves a streak along its
path, and the selected one's whole pass is drawn bright from horizon to horizon. Layers →
Satellite paths (`skyPaths`, off by default, at the Earth only), **Paths** in the sky view's
banner, and on a phone a faint button beside the cross of the full-screen sky (right 112 px,
beside "Visible tonight"'s eye).

- **Earth-fixed, not inertial.** What a camera on the ground records is the path relative to the
  turning ground: every point is in `globe.earth`'s own axes and both drawings are its children.
  Drawn in `eciGroup` a streak would be several degrees off within minutes (the check prints by
  how much). The eye is where `firstPerson.ts` stands the camera (6,373 km, the latitude used as a
  spherical one: about 20 km from the true geodetic place at mid-latitudes, as the sky view has
  always been).
- **The maths is `data/skyPaths.ts`** (no DOM, no three.js), **the work is
  `worker/skyPaths.worker.ts`**: a streak is points on a grid of the simulated clock
  (`trailPlan`: 2 min with a point every 10 s at 1×; 4, 8, 15 min from 5×, 50×, 500×; cut after
  `CAP_DEG`, 35°, of sky), each point carrying its time and whether the Sun lights it. The grid
  is aligned, so the worker keeps each object's points in a ring between answers and a steady
  answer costs about one SGP4 call per streak. Objects far below the horizon are not looked at
  again until they could be up (`riseRateDegS`: the fastest an orbit can climb towards the
  horizon). The answer is typed arrays, transferred.
- **The page asks only when it must** (`ask()`): when the answer is about to run out (each
  reaches `leadMs` past the clock, about a second of real time), when the clock jumps out of it,
  when the speed band, the direction, the place or the filters (`app.shownMask()`, compared every
  0.5 s) change. One question at a time, given up after 5 s.
- **Drawing** (`render/skyPaths.ts`): ONE `LineSegments`, a new geometry per answer (the old one
  disposed, so a second renderer such as the dome's window uploads it whole). The shader cuts
  each streak at "now" and fades it to nothing at its tail, so it grows smoothly between answers
  with nothing done per frame but four uniforms; cut at the horizon per pixel, dimmer low down,
  an eighth of the light in the Earth's shadow (most low satellites at night: it keeps the picture calm). Normal blending, colours held at 0.9 (under the
  bloom's threshold), thin lines, no glow. Colours are the dots' own (`app.dotColor`).
- **The selected pass** is worked out on the main thread (`passArc`: one object, a few ms, at
  most four times a second and only when the clock leaves the pass), with rise and set where
  `findPasses` puts them (the card's Passes tab agrees). Shown from 10 min before rise to set;
  two thirds as bright in shadow; the selected object's orbit line (`orbitPath`) and its hairline down to the ground (`GroundTrack.nadirOn`) are not drawn in the sky view while the paths are on (`updateSelection` in main.ts: the orbit in space, a few degrees off the pass, only confused, and the hairline read as a stray streak to the horizon); ticks on whole minutes (fewer on a long pass), a chevron at the
  highest point, and "Rises 21:04", "Highest 21:09, 62°", "Sets 21:14" as `.sky-label`s on the
  chosen clock. A satellite that never sets (geostationary) has no pass, and its streak is a dot.
- **Only in the tracker's sky view** (`app.ground()`): leaving it, or the layer going off,
  drops the drawing and the pass at once; the worker is ended a minute later (a watchdog
  notices leaving the Earth, where the frame hooks do not run).
- **The dome** draws the streaks and the pass line (layer 0, not `GUIDE_LAYER`: they are the sky,
  not a guide, so "Hide orbit lines" leaves them). The pass's times are page labels and are not
  drawn on the dome yet.
- **The evidence:** `scripts/check-sky-paths.mjs` (in `npm run check`): every point against
  satellite.js's own Earth-fixed position and `lookAngles`, every shown object above the horizon
  having a streak and nothing hidden being drawn over runs at 1×, 100× and 1000×, the work per
  answer, and the Space Station's pass against `findPasses`.
- `App` gained `shownMask()`, `dotColor()` and `addSkyControl()` for it.

## Ideas not built yet

They are kept in `docs/ROADMAP.md` (with what is planned next and the known problems). Add new
ones there, not here.

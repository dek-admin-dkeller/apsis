# Data sources, accuracy and limits

Apsis shows real, public data, and tries to be clear about what that data can and cannot
say. This page lists every source, how often it is refreshed, how accurate the positions
are, and the limits of the close-approach screening.

## At a glance

| What | Source | How often |
| --- | --- | --- |
| Orbital elements for ~19,500 objects | [CelesTrak](https://celestrak.org) GP element sets (OMM) | every 2 hours, by the site's build |
| Catalogue facts (owner, launch, size) | CelesTrak SATCAT | once a day, by the build |
| Radio transmitters and "last heard" | [SatNOGS](https://satnogs.org) (Libre Space Foundation, CC BY-SA) | every 6 hours, by the build |
| Spacecraft beyond Earth orbit, moons | [NASA/JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) | every 6 hours, by the build |
| Asteroid fly-bys and fireballs | NASA/JPL Center for Near Earth Object Studies (CNEOS) | every 6 hours, by the build |
| Mars rover paths | NASA/JPL traverse maps | once a day, by the build |
| Upcoming launches | Launch Library 2 (The Space Devs) | in the browser, at most once an hour |
| Space weather and aurora | NOAA Space Weather Prediction Center | in the browser, when used |
| Deep Space Network contacts | NASA DSN Now | in the browser: once at start, then every 1–5 minutes while the tab is visible |
| Photos and descriptions | Wikipedia | in the browser, when an object is selected |
| The globe's maps (day, night lights, clouds, relief, water) | NASA Blue Marble and Black Marble, NASA's MODIS water mask, NOAA's ETOPO1 relief (all public domain) | bundled |
| Close-up ground imagery | NASA GIBS (Earth); NASA Solar System Treks (Moon, Mars, Mercury) | streamed while zoomed in |
| Maps of other worlds | NASA mosaics (public domain); Solar System Scope textures (CC BY 4.0) | bundled |
| Coastlines, borders, country names | Natural Earth, via the `world-atlas` package | bundled |
| Stars (15,556, to magnitude 7.0) | [HYG Database](https://codeberg.org/astronexus/hyg) v4.4 (CC BY-SA 4.0) | bundled |
| Constellation figures, names, boundaries | [Stellarium](https://github.com/Stellarium/stellarium/tree/v26.3/skycultures/modern_iau) "Modern (IAU)" sky culture, v26.3 (CC BY-SA 4.0) | bundled |
| The Milky Way | ESA Gaia, Early Data Release 3 sky map (ESA/Gaia/DPAC, CC BY-SA 3.0 IGO) | bundled |

Apsis has no analytics and no accounts. Your location is used only after you agree in the app
and in the browser's own prompt, and it stays in your browser.

## Working offline

The data snapshot and textures live in `public/`, so the app runs **offline** (only the
Wikipedia photos and the sharper close-up ground imagery need a connection). Fonts are
bundled too (the Google Fonts families Inter, Space Grotesk and JetBrains Mono, installed
from npm so no network request is needed).

## Sources in detail

- **Source:** [CelesTrak](https://celestrak.org) GP element sets in OMM/JSON format — the
  `active` group plus the debris clouds from Cosmos 2251, Iridium 33, Fengyun-1C and
  Cosmos 1408. `npm run fetch-data` saves them to `public/data/satellites.json` with a
  `fetchedAt` timestamp. CelesTrak updates about every two hours and asks clients not to
  re-download more often; the script refuses to (unless `--force`) and the app never polls.
  **Settings → Data → Download current elements** makes one manual attempt and keeps the
  snapshot if it fails.
- **Positions are predictions, not telemetry.** Each position is computed by the SGP4
  model from published orbital elements. Accuracy is roughly a kilometre near the element
  epoch and degrades over days, so a listed "2 km approach" is an estimate. Re-run
  `fetch-data` before a demo for fresh elements.
- **Catalogue facts** (owner, launch date and site, object type, radar size) come from
  CelesTrak's SATCAT, saved by `npm run fetch-data` to `public/data/satcat.json`. The file
  is optional; without it those rows show a dash.
- **Aurora, geomagnetic activity and station crews** are fetched live when used (NOAA Space
  Weather Prediction Center and a public crew list); offline, those features stay empty.
- **Nobody can "ping" a satellite.** "Last heard" and the transmitter lists come from
  [SatNOGS](https://satnogs.org), a volunteer ground-station network (Libre Space Foundation,
  CC BY-SA). A copy of its records is saved when the site is built (every 6 hours), so the
  page never calls SatNOGS itself. It covers only the newest few hours of reports, and
  stations listen only to what somebody scheduled: an object with no report was not picked
  up in that window, which is not the same as being silent. The Doppler figures are geometry.
- **Upcoming launches** come from Launch Library 2 (The Space Devs), asked only when the
  section is opened and kept for an hour. Launch times are "no earlier than" and slip.
- **Orbit changes are inferences.** "Raised", "lowered" and "tilted" mean the elements moved
  by more than air drag and measurement noise explain between two downloads. That is a
  possible manoeuvre, not a confirmed one. The thresholds have been checked on synthetic
  cases, not yet against a long run of real data.
- **Time left in orbit is rough.** It comes from each object's own sinking rate and today's
  solar activity; it could easily be half or double, and a thruster changes it at will.
- **Visible passes use estimated brightness.** A pass is listed when the satellite is in
  sunlight, the ground is dark and the object is well above the horizon; the magnitude is
  an estimate from size and distance, not a measurement.
- **Growth by year counts what is still in orbit today**, not everything ever launched, and
  a fragment carries the launch year of the object it came from.
- **The globe's own maps** are bundled, and every one is public domain:
  - the day map is NASA's Blue Marble Next Generation with shaded relief, for a winter month of 2004;
  - the night lights are NASA's Black Marble 2016, from the VIIRS instrument;
  - the clouds are NASA's Blue Marble 2002 cloud layer. They show one moment in 2002 and do not
    move. Over polar ice, where a cloud cannot be told apart from the ice, they are an even haze;
  - the relief shading is NOAA's ETOPO1 elevation model;
  - the coastlines and water, which give the sea its glint of sunlight, come from NASA's MODIS
    land/water mask.

  `scripts/build-earth-maps.py` makes all of them except the day map, and its header names the
  address of every source. It replaced copies that came with a code library and named no source.
- **Close-up ground imagery** is NASA's Blue Marble (shaded relief and bathymetry), streamed
  as map tiles from the public GIBS service only while the camera is within about 6,000 km of
  the ground. Its finest level is roughly 600 m per pixel, so cities and coastlines sharpen
  but individual streets never appear. It shows no clouds, so the globe's cloud layer fades
  out underneath it. It works on the night side too: close to the ground the land is shown
  in brighter moonlight than is realistic (otherwise there would be nothing to see), with the
  city lights smoothed into a glow on top. Offline, or with the setting off, the globe's own
  picture is used. About → "This device" says how many detailed tiles are on screen.
  A coarser layer is loaded first and the sharp one fades in over it, the edges of the detailed
  area fade into the globe, and tiles are fetched ahead of a moving camera, so the loading is
  rarely seen.
- **Close-up ground at the Moon, Mars and Mercury** comes the same way from NASA's Solar
  System Treks: the Lunar Reconnaissance Orbiter's wide-angle mosaic (about 100 m per pixel),
  the Viking orbiters' colour mosaic of Mars (232 m) and MESSENGER's of Mercury (166 m). These
  are photographs taken with the Sun low, so their shadows do not move with the clock, and
  their tone is adjusted to match the globe they are laid over. Near the Moon's poles the
  mosaic is coarse.
- **Name tags appear as you zoom.** The whole-Earth view names only the ISS, Tiangong, Hubble
  and your watchlist; closer in, well-known spacecraft and then the nearest objects are named
  (Layers → Names: Off / Well-known / As you zoom).
- **Operator logos** beside names are loaded from each operator's Wikipedia article, not
  stored here, and only when the article's picture really is a logo (transparent
  background); they are trademarks of their owners, shown only to identify the operator.
- **The Moon is drawn four times its true size** so it can be found; its position is real.
- **Photos and descriptions** come from Wikipedia, fetched when an object is selected. An
  object is matched to the article for its programme (a Starlink satellite shows the
  Starlink article's picture), so the photo shows that kind of spacecraft, not necessarily
  that exact one. An object no programme in the table claims has its own name tried once as
  an article title; an article is only accepted if it reads like one about something in
  space. This needs a network connection; offline, the 3D model is shown instead, and the
  link under the name still goes to the article or to Wikipedia's search.
- **Operator, purpose and 3D model are inferred from the object's name** against a table
  of well-known programmes. The models are one representative shape per kind of object,
  not replicas of individual spacecraft, and are drawn far larger than life so they are
  visible. Long booms are drawn shorter than life (Voyager's is 13 m on a 3.7 m dish), and
  the craft beyond Earth orbit are posed to be looked at, not turned towards the real Sun.
- **Coastlines, borders and country names** are Natural Earth data via the `world-atlas` package.
- **Beyond Earth orbit, positions are computed, not downloaded live.** The planets come from
  the VSOP87 series for 1900–2100 (JPL's "approximate positions" table outside that span, and
  always for Pluto), the Moon from a 70-term series, and 34 other moons
  (every one JPL can place that is round or well known, from Phobos to Pluto's Hydra) from
  orbits fitted to sixty years of JPL positions, including the slow dances a plain ellipse
  misses: Mimas swinging 44° either way over seventy years, Janus and Epimetheus trading
  orbits every four. `npm run check` compares all of it with JPL Horizons on twelve dates
  from 2024 to 2030: Mercury to Saturn within 1″ of direction from the Sun (Uranus and
  Neptune within 3″) and 10 parts per million of distance, the Moon within 0.005°, the other moons within 1.3° (Himalia, which the Sun keeps
  pulling about; most are within a tenth of a degree), and the pole and prime meridian of
  all 36 bodies that have a rotation model within 0.1°. Nine moons have none: Hyperion
  tumbles unpredictably, and the spin of the smallest is not known well enough; they are
  drawn keeping one face to their planet. Outside 1800–2050 even the fallback planet table is
  not valid, and outside 1996–2056 the moons' orbits are extrapolated.
- **The solar system is drawn at true scale.** One unit of the picture is 1,000 km for
  distances and for sizes alike: nothing is squeezed and nothing enlarged, and the orbit lines
  are sampled from the same calculation that places the bodies. `npm run check`
  (`scripts/check-scale.mjs`) proves it without a browser and prints the worst errors: what is
  drawn is the computed position exactly; the radii of the 29 round bodies agree with JPL's
  mean radii; between two points an orbit line passes no further inside the true curve than
  1/50,000 of the body's distance for a planet (94,000 km for Pluto) and 1/2,500 for a moon
  (3,200 km at the far end of Nereid's long orbit), and it always passes through the body
  itself; the depth buffer tells apart 1/100,000 of a radius at the body the camera is beside.
  What is NOT to scale, and says so: a selected spacecraft's 3D model (far larger than life;
  its card says so); every marker, which is a sign of a fixed size (a small lit picture of the
  body, the same size for every planet) and not the body at its size; the Sun's glow and corona, which are light and not surface; the thickness of an orbit
  line (one pixel); and the whole picture when **Enlarge bodies (not to scale)** is switched
  on (planets ×300, the Sun and moons ×31, each name saying so). Smaller departures: only
  the four giant planets are drawn flattened (the Earth is flatter at the poles by 0.3 % and
  Mars by 0.6 %, Mimas by 8 %: all drawn as spheres); sixteen small irregular moons (Phobos,
  Hyperion …) are balls of their mean radius; an orbit that does not close on itself (the
  Moon's misses by 2 % of its distance after one trip) is drawn open, fading out half a trip
  away from the body; and Saturn's rings are one flat sheet from 69,700 to 141,000 km.
- **Spacecraft beyond Earth orbit** (`public/data/deep.json`) are placed from
  [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) when the site is built (every 6 hours):
  an orbit about the body each one circles, a run of positions for the craft round the L1 and
  L2 points, or a landing site. At the moment of the download they are exact. Afterwards an
  orbit is carried forward by Kepler's equation: good for decades for the Voyagers, for
  weeks on a cruise between planets (until the next engine burn or fly-by), and for orbiters
  at the Moon, Mars and Jupiter within about a degree for a week, using turning rates
  measured from Horizons. A sampled path is held at its last position beyond its end. Rovers
  and landers are fixed at one place; several of the landers are long silent.
- **Asteroid fly-bys and fireballs** are from NASA/JPL's Center for Near Earth Object Studies,
  saved with the same build. A fly-by's distance is the nominal one and can shift as the
  orbit is refined; sizes are estimated from brightness, so they are ranges. Fireball reports
  are published weeks late and only for events the sensors happened to see.
- **Meteor shower rates are the textbook best case** (dark sky, radiant overhead); a real
  count is usually a third to a half. Peaks are computed from the Sun's longitude and are
  good to an hour or two; a shower can still surprise.
- **The Deep Space Network list** is NASA's own live feed (eyes.nasa.gov/dsn), read once when
  the page starts and then each minute only while the list is open. It shows NASA's network
  only: a craft talking to ESA's or China's dishes is not listed.
- **Maps of other worlds** are NASA mosaics (public domain) where a surface has been mapped:
  Mercury, Venus by radar, the Moon, Mars and Phobos, Io, Europa, Ganymede, Callisto, eight
  moons of Saturn (Mimas, Enceladus, Tethys, Dione, Rhea, Titan, Iapetus, Phoebe), five of
  Uranus (Miranda, Ariel, Umbriel, Titania, Oberon), Triton, Pluto and Charon; close up,
  sharper tiles are streamed from NASA's Solar System Treks for fourteen of them. The Sun,
  Jupiter, Saturn and its rings, Uranus, Neptune and the clouds of Venus are the "Solar System
  Scope" textures (CC BY 4.0), which are artist-finished from NASA imagery. Fourteen small
  moons have no map and are plain balls of their own colour. **What no camera has seen is
  not invented:** Pluto's and Charon's south, a third of Triton, a quarter of Phoebe and the
  northern halves of all five moons of Uranus were in darkness when the one spacecraft
  passed, and those parts of the maps are a single flat tone. Titan's map is one infrared
  colour, tinted here; Mimas and Rhea are NASA's colour maps shown in grey, because their
  colours are exaggerated beyond what an eye would see. On the gas giants longitude is not
  tied to anything visible. `src/space/imagery.ts` lists the source and licence of every file.
- **Facts on the cards** (who found a moon and when, how cold it is, when a craft arrived,
  what it weighed at launch) are filled in only where NASA's fact sheets, JPL's own record
  of the mission or the agency's press kit gives one answer; where sources disagree the line
  is left off. Landing-site coordinates are NASA's measurements from orbit where the
  hardware has been found (`src/space/sites.ts` names the source of each).

## The sky

The stars, the constellations and the Milky Way are real data, bundled with the app. Each of the
three sets of files below is made from ONE source and nothing else, by
`scripts/build-sky.py` (run by hand; its header records the address, the version and the
SHA-256 of every download). Each set stays under its source's own share-alike licence and is
kept in files of its own, apart from the app's code and from every other data file; the app's
own licence, when one is chosen, does not cover them. All three were checked at their source
on 5 December 2026.

| Files | Source and version | Licence | What Apsis changed |
| --- | --- | --- | --- |
| `public/data/stars.bin`, `public/data/starnames.json` | [HYG Database](https://codeberg.org/astronexus/hyg) v4.4 (12 Jul 2026) by David Nash (astronexus): Hipparcos, the Yale Bright Star Catalogue and the Gliese catalogue merged | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Kept the 15,556 stars of V ≤ 7.0 (of 119,614 rows) and, of each, the J2000 position, proper motion, V magnitude, B−V colour, Hipparcos number and names. Left out the Sun and 41 companions of double stars that have no Hipparcos entry of their own (their light is already in the primary's magnitude). Gave ξ Ursae Majoris its Hipparcos number (55203), which the table lacks. Positions rounded to 0.001″, magnitudes to 0.01 |
| `public/data/constellations.json` | [Stellarium](https://github.com/Stellarium/stellarium/tree/v26.3/skycultures/modern_iau)'s "Modern (IAU)" sky culture, v26.3 (28 Sep 2026), by Stellarium's team: the 88 figures of the IAU and Sky & Telescope as lines between Hipparcos numbers, and the IAU's boundaries (Delporte, 1930) as 781 edges at equinox B1875.0, from [P. Barbier's transcription](https://pbarbier.com/constellations/boundaries.html) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Kept the lines, the Latin and English names, the abbreviations and the edges; dropped the artwork, the descriptions and the star names (HYG has those). No line was added, moved or removed |
| `public/textures/milkyway.webp`, `milkyway_m.webp`, `milkyway_s.webp` | ESA Gaia, [The colour of the sky from Gaia's Early Data Release 3](https://sci.esa.int/web/gaia/-/the-colour-of-the-sky-from-gaia-s-early-data-release-3-equirectangular-projection) (3 Dec 2020), 16000 × 8000. **Copyright: ESA/Gaia/DPAC; CC BY-SA 3.0 IGO. Acknowledgement: A. Moitinho** | [CC BY-SA 3.0 IGO](https://creativecommons.org/licenses/by-sa/3.0/igo/) | Turned from galactic to equatorial (J2000) coordinates; the stars Apsis draws itself painted out and the rest smoothed, so no star is drawn twice; the sky's faint floor subtracted and one tone curve applied; resized to 4096, 2048 and 1024 pixels wide. No structure was added |

**What is drawn, and how exactly.**

- **Stars.** Each star's colour comes from its measured B−V (Ballesteros' formula to a
  temperature, then the colour of a black body at that temperature); its size and brightness
  from its magnitude, by a law set by eye, because a screen cannot show a range of a million to
  one. Every star moves by its own proper motion to the date on the clock.
- **Which frame.** The tracker's sky is the equator and equinox OF DATE: the star sphere, the
  figures, the boundaries and the Milky Way are turned from J2000 by the IAU 1976 precession.
  The views beyond the Earth (another world, the solar system) are in the J2000 frame the
  planets' positions are in, and are not turned.
- **Left out on purpose:** nutation (up to 17″), annual aberration (up to 20.5″), parallax of
  the stars and atmospheric refraction. A star is therefore drawn within 0.01° of where an
  almanac puts it.
- **The Sun, the Moon and the planets** in the tracker's sky come from the app's own ephemeris
  (the one the solar system is drawn from), seen from the Earth's centre and turned to the
  date; the planets are where their light left them. The Moon is at its real distance, so
  from a ground station it is shifted by its parallax as the real one is. A planet's brightness
  follows the Astronomical Almanac's formulas (Saturn's with its rings).
- **Constellation figures** are a convention, not data: these are the ones the IAU and Sky &
  Telescope publish, which Stellarium also shows by default. The boundaries are exact: they
  are arcs of the 1875 grid, which precession has since tilted.

**The evidence** is `scripts/check-sky.mjs`, part of `npm run check`. On the committed files it
finds:

| What | Compared with | Result |
| --- | --- | --- |
| Proper motion and precession | Meeus, *Astronomical Algorithms*, example 21.b (θ Persei, 2028) | 0.005″ |
| 54 navigational stars on 6 Dec 2026 | The U.S. Naval Observatory's almanac data (apparent places) | as drawn, within 32″ (0.009°); with nutation and aberration added by the check, within 0.98″, mean 0.20″ |
| Alpha Centauri | the same | 16″: its two stars orbit each other, which a catalogue's straight-line motion cannot follow |
| Sun, Mars, Jupiter, Saturn | the same, nutation and aberration added by the check | within 0.5″ |
| Venus | the same | 11″, towards the Sun: the almanac gives the middle of the lit crescent, Apsis the middle of the disc (36″ wide that day) |
| Sun and planets, twelve dates 2024–2030 | JPL Horizons, astrometric places from the Earth's centre | within 0.6″ |
| The Moon | JPL Horizons | 15″ (the 70-term series); as drawn 24″, because the 20″ the Earth moves during the Moon's light-time is left out, so that the Moon in the sky is the one the eclipse shadow is worked out from |
| Constellation boundaries | 1,516 stars with a Bayer letter, each of which names its constellation | all 1,516 inside the constellation their letter names |
| Star file | the HYG table | counts, order and five stars' values to the last digit kept |

Never checked: how the sky looks on a real dome, and the star sizes on a real phone.

## Limits of the screening and the app

- **Snapshot screening, not conjunction analysis.** Apsis checks where everything is
  at one instant. Real operators screen a whole time window (days ahead), find the time of
  closest approach for each candidate pair and compute a collision probability from
  position uncertainty. Two objects that pass close *between* two ticks are not reported.
- **Many "close pairs" are intentional:** docked spacecraft, formation-flying pairs such
  as TerraSAR-X / TanDEM-X, and co-located geostationary satellites. The monitor separates
  them by relative speed: under 100 m/s a pair is listed as "flying together", not as an
  approach. That threshold is a rule of thumb, not a standard.
- **Cell size is tied to `d`.** That is what makes the 27-cell argument work, but a very
  large `d` puts many objects in each cell and the method slides towards O(n²).
- The grid covers ±65,536 cells per axis; coordinates beyond that are clamped to the edge
  cell (correct, just more crowded). It never happens for Earth orbits at `d` ≥ 1 km
  except for a few very distant objects.
- Between worker snapshots (~3 per second) drawn positions are interpolated, so at 1000×
  speed markers can sit a few km from the exact SGP4 position. Screening, the selected
  object and the close-approach view always use exact positions.
- **The closest point is searched only ±10 minutes** around the moment a pair was listed,
  and pass predictions cover the next two days at 20-second resolution.
- **Predicted passes are only as good as the elements.** Orbital elements a day old can be
  several kilometres off along the orbit, so a predicted 100 m pass means "these two orbits
  cross closely around then", not that a collision is likely. Real operators manoeuvre and
  screen with far more precise data. The scan assumes no pair closes faster than 16 km/s,
  leaves out pairs that fly together, and lists the closest 250.
- **Your location** is used only after you say yes in Apsis and then in the browser's own
  prompt, is stored only in your browser, and is never put in a share link.
- **A designed satellite** exists only in your browser for that visit, has no drag, and is
  screened against predicted positions like everything else.
- The "over" place names are coarse (ocean or continent), from a short table of regions.

## How the published site refreshes its data

The hourly build, the polite limits it keeps for each source, and how an open tab picks up new
data are described in [Architecture: build and deployment](ARCHITECTURE.md#build-and-deployment).

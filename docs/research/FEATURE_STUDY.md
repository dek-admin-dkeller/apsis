# Feature study: established dome software, and what Apsis should build

A study of what established planetarium and space-visualisation software does, which of its
features planetarium staff and teachers actually use, and which of those Apsis should build. It
answers the research item on the [roadmap](../ROADMAP.md), which came out of the first working
session at the Culp Planetarium (see [PLANETARIUM.md](../PLANETARIUM.md#the-first-working-session-4-dec-2026)).
The planetarium's staff pointed us to OpenSpace as the reference for live dome shows; the dome
itself runs a 2017 version of Starry Night; Stellarium is the open-source tool most small domes
know.

*Researched 4 Dec 2026, from official documentation, release notes, project reports, vendor
forums, conference proceedings and planetarium presenter guides. Sources are linked where they
are used and listed at the end.*

## In short

- **Apsis already does the core of what presenters use these tools for live:** flying a
  real-time scene in front of an audience, with time under control and a dome-safe camera. It is
  ahead of all three on satellites, on data that refreshes itself, and on being easy to install: OpenSpace's
  full download is 10.7 GB and Windows-only, Starry Night Dome runs on two Windows computers that
  are kept in step by copying files, and Starry Night loads at most 150 satellites from a text
  file.
- **What it lacks is the presenter's toolkit around the flying:** saved views and a cue list
  advanced with a clicker, a remote that lets the presenter walk among the audience, recorded
  sessions that can be replayed or rendered, captions, and pictures on the dome. Every system
  studied has some form of these, and the community sources say presenters rely on them.
- **Its sky is the weak point for a planetarium.** "Tonight's sky" is the first thing presenters
  use Starry Night for, and Apsis's sky view still draws generated faint stars and 28 of the 88
  constellations. Next to Starry Night on the same dome, that will show.
- **Several of the gaps are cheap because the dome link already exists.** The messages that let
  the dome computer follow the operator are already a recording format, and the link's transport
  can carry a remote's commands.
- **Not for a browser:** driving several projectors from several computers, warping and blending,
  and Spout or NDI output. The dome system or a later desktop build does those.

### The top ten

| # | Build | Why (evidence) | Effort |
| --- | --- | --- | --- |
| 1 | **Saved views and a cue list**, advanced with a key, a clicker or the remote | Cues on SciDome (ATM-4), panels on Uniview, OpenSpace's actions and ShowComposer, Stellarium's clicker-paced scripts | M |
| 2 | **A frame-exact film renderer** (already planned) | Fulldome films are frame sequences; OpenSpace's largest audiences saw rendered films | M |
| 3 | **A real naked-eye sky**: real stars to magnitude 6.5, all 88 constellations, sky guides, satellites dimmed in the Earth's shadow | The first use of Starry Night; OpenSpace users' most-cited missing feature until it was added | M |
| 4 | **A presenter remote** on a phone or tablet | Sold by every major dome vendor; Stellarium's remote was built for museum guides | M |
| 5 | **Record a live session and play it back** | OpenSpace's session recordings drive live programmes and films | S–M |
| 6 | **Run without the internet** on the show computer | Many dome computers are offline; OpenSpace and Stellarium Web need a connection | S–M |
| 7 | **A preview of the dome** on the operator's screen (already planned) | Digistar and WorldWide Telescope have one; OpenSpace users ask to prepare a scene before the dome switches to it | S |
| 8 | **Captions** on the dome, and on phones (partly planned) | Planetaria caption recorded shows but rarely live ones | S–M |
| 9 | **Pictures and video on the dome** | OpenSpace has it; Starry Night dome users ask for it; Data2Dome exists to deliver such media | S–M |
| 10 | **Several displays following one operator** | OpenSpace's linked sessions and Adler's domecasts; also the teaching edition's teacher-led sessions | M–L |

Effort: **S** is days of work, **M** one to two weeks, **L** more. The reasoning for each is in
[Ranking the gaps](#ranking-the-gaps).

## How this was done

- **Tools studied:** OpenSpace, Starry Night (with the Spitz SciDome it runs on at Culp) and
  Stellarium, with a look at what Digistar, Uniview, Sky-Skan, WorldWide Telescope and Gaia Sky
  offer where the community sources mention them.
- **What counts as evidence of use:** a planetarium's presenter guide or programme listing, a
  conference paper or workshop, a project's own usage report, a forum thread from users, or a
  feature a vendor chose to lead a release with. A feature that is documented but never shown to
  be used is marked "no evidence found".
- **Limits:** the Spitz website now redirects to its parent company, so a few Spitz posts were
  read only through search excerpts; the dome-L mailing list and IMERSA Summit recordings could
  not be reached; OpenSpace's usage figures are the project's own reports to NASA. Inferences are
  marked as such.

## What Apsis has today

The starting point, as of 4 Dec 2026 (details in the [user guide](../USER_GUIDE.md) and
[PLANETARIUM.md](../PLANETARIUM.md)):

| Area | What exists |
| --- | --- |
| Dome output | A live domemaster (cube map folded into a fisheye) in a second window or over the app's own window; calibration (aim, field of view, tilt, turn, dot size, grid); a level real-sky mode for a tilted dome |
| Dome motion | A calm dome camera that follows the operator's (Fastest turn, Idle drift), Freeze, Cut through black, autoplay that fades between scenes |
| Dome picture | Names drawn into the fisheye, orbit lines left off, a view from the Sun, cabins round a ride-along (Cupola, flight deck), Keep it smooth |
| Two computers | The render machine opens `#display` and shows a code; the operator types it; state (4 a second) and camera and clock (15 a second) cross a WebRTC data channel, and the display draws its own picture. One way only: operator to display |
| Recording | Real-time WebM of the dome picture at window size, 2K or 4K. No frame-exact render yet |
| Tours | The autopilot and the guided overview: fixed scenes written in code, with captions. No user-made or editable sequences |
| Saved state | Share links carry a place, object, close approach, launch, sky event, time and camera position (`#sat=`, `#place=`, `#launch=` …). There is no list of saved views |
| Time | ±12 h timeline, pause, 1–1000×, reverse, 10-minute steps, Now, a typed date; a day, week, month or year a second away from the Earth |
| The sky | A sky view from the ground station; ~80 real bright stars plus the stars of 28 constellation figures, 8,000 generated faint stars, a Milky Way texture, Sun, Moon and planets. No landscape panorama, no other cultures' constellations, no constellation boundaries or art |
| Surfaces | Bundled maps for 31 bodies; NASA GIBS tiles at the Earth and NASA Trek tiles at the Moon, Mars and Mercury when zoomed in. The Earth's relief is shaded from a height map; every world is still a smooth sphere (no raised terrain) |
| Data beyond the solar system | None: no exoplanets, no catalogues of stars in 3D, galaxies or the Milky Way's structure |
| Live data | CelesTrak elements every few hours, launches (Launch Library 2), eclipses and sky events computed in the app, asteroid fly-bys and fireballs (CNEOS), DSN contacts, space weather |

## OpenSpace

**What it is.** Open-source astrovisualisation software developed by the American Museum of
Natural History (AMNH), Linköping University and partners with NASA support, made to run live on
planetarium domes. MIT licence ([LICENSE.md](https://github.com/OpenSpace/OpenSpace/blob/master/LICENSE.md)).
Version 0.22 (June 2026) ships for Windows 10 and 11 only (macOS was dropped; Linux is built
from source), asks for at least a GTX 1060-class graphics card, and the full download is
10.7 GB (354 MB minimal); the default profile needs an internet connection
([download](https://openspaceproject.com/install/download.html);
[0.22 changelog](https://docs.openspaceproject.com/releases-v0.22/about/releases/changelogs/0.22.0/index.html)).

**Who uses it.** The project's 2025 report to NASA counts 104 institutions using it, 1,255
programmes and about a million visitors on site
([Y10 report](https://openspaceproject.com/assets/reports/2025_NNX16AB93A_Y10_Annual_Report.pdf)).
In its 2023 survey of 51 users, about half show it on a planetarium dome and half use it at
least monthly; one respondent called it their "core software platform for real-time content
delivery". Eight of nineteen scientists surveyed wanted a lighter version, and four named Mac,
web or cloud compatibility as a barrier
([Y8 report](https://openspaceproject.com/assets/reports/2023_NNX16AB93A_Y8_Annual_Report.pdf)).

| Feature | What it does | Evidence of use | Apsis today | Browser-first |
| --- | --- | --- | --- | --- |
| Live piloting | Orbit a focus object, fly-to paths, jump-to through black, idle orbit, game controllers | The dominant use: live solar-system tours ([California Academy](https://blog.calacademy.org/events/planetarium-show/tour-of-the-solar-system)), audience-chosen destinations ([Visualization Center C](https://visualiseringscenter.se/en/show/openspace-live/)), hundreds of educator-led shows and a flight school for middle-schoolers (Y10 report) | Yes: live flying, a calm dome camera, Cut through black | Done. OpenSpace leaves roll out of its paths for comfort and advises recorded paths for sensitive moments ([camera paths](https://docs.openspaceproject.com/latest/using-openspace/navigation/camera-paths.html)) |
| Session recording | Records the camera, time and scripted changes to a file; plays it back, optionally writing a PNG per frame | Used for automated playback in live programmes (Y5 report) and for films: *Vast* seen by about 51,000 people, AMNH's *Worlds Beyond Earth* rendered with OpenSpace (Y10 report); a rendering workshop at the 2025 user meeting ([docs](https://docs.openspaceproject.com/latest/using-openspace/toolbar/record/index.html)) | No | Small: Apsis's dome link already sends exactly such a stream |
| Profiles | A JSON file per show: datasets, start time, camera, key bindings, places to visit; an editor in the launcher | Custom-profile workshops at both user meetings (59 people from 34 institutions in 2025); users want to share profiles with other institutions (Y8, Y10 reports; [profiles](https://docs.openspaceproject.com/latest/building-content/profiles.html)) | Settings kept per computer; the link sends them to the display | A "show file" (see cue list) |
| Web interface and presenter panels | The interface is a web app: in the render window, in another computer's browser, or on a phone through a QR code. ShowComposer (0.21) builds custom panels with narration for presenters | Many institutions build simplified front-ends of their own; users report external control as brittle and ask for a way to prepare a scene and then switch the dome to it (Y8, Y10 reports; [remote control](https://docs.openspaceproject.com/latest/using-openspace/installers/remote-control.html)) | The operator's own page drives the dome; no remote, no panels | Remote page over the existing link |
| Globe browsing | Planet surfaces streamed from map servers: colour, height, night and overlay layers, dated layers that follow the clock, GeoJSON | Surface tours recur in programme reports (Mars and Moon tours, lunar features before star parties, a climate-data teach-in); users ask for more Earth data (Y8, Y10 reports) | Imagery tiles at the Earth (a fixed Blue Marble), Moon, Mars and Mercury; no relief, no dated layers | Tiles are routine; dated Earth imagery is small, raised terrain large |
| Night sky | A ground view with diurnal-motion presets and sidereal jumps (0.21) | The most-cited missing feature until 0.19 and 0.21 (Y8 report; [night sky](https://docs.openspaceproject.com/latest/using-openspace/toolbar/night-sky/index.html)) | A sky view; see Starry Night below | — |
| Missions and events | Spacecraft paths and instruments from SPICE kernels, a mission timeline, eclipses 1900–2100 | An OSIRIS-REx stream with 46,300 views; a university planetarium series on OSIRIS-REx, Webb images and eclipses for 6,000 visitors; plotting SPICE paths reported as hard (Y8 report) | 50 craft from JPL Horizons, eclipses, launches | Precomputed vectors avoid SPICE, as Apsis already does |
| Satellites | CelesTrak groups, one renderable each; the docs warn of slowdowns at large counts; a caching relay (0.21.4) and then a proxy (0.22) after each dome computer fetching CelesTrak failed | A debris dataset in an AMNH live programme; a Starlink livestream ([satellites](https://docs.openspaceproject.com/latest/building-content/satellites.html)) | Ahead: 19,500 objects in one draw call, screened for close approaches | Done |
| Exoplanets | Systems from the NASA Exoplanet Archive, with orbits and habitable zones | An exoplanet talk in one museum's live series; one show in development (Y10 report) | None | Small data; outside Apsis's scope |
| Digital Universe, Gaia | AMNH's atlas of astronomical catalogues; 7.2 million Gaia stars | AMNH's "Grand Tour" events; scientists flew through Gaia data in the Hayden dome | None | Data licences restrict reuse (see [Licenses](#licenses-and-data)) |
| Time | Typed dates, rates from seconds to years per second, interpolated pause | Night-sky presenters missed diurnal motion before 0.19 (Y8 report) | Yes: 1–1000× near the Earth, a year a second away from it | — |
| Scripting | Lua console, actions shown as buttons, key bindings, scripts scheduled at a simulation time | Workshops at both user meetings; users want finer control and a better tool for pre-programmed shows (Y8 report) | The search field's actions | A cue list with actions covers most of it |
| Cluster and dome output | SGCT synchronises a render cluster; fisheye, MPCDI warping for Digistar, NDI, Spout | One museum ran it in its main dome only after installing a cluster alignment system (Y8 report; [Digistar](https://docs.openspaceproject.com/latest/using-openspace/installers/cosm.html)) | One fisheye; the dome system warps it | Not in a browser |
| Linked sessions (Astrocast) | Relays one host's camera, time and scripts to other copies, through a relay server | Shown at about a dozen planetaria during the 2015 Pluto fly-by; "drop-in" tests with domes in 2026 ([events](https://www.openspaceproject.com/community/events/); [Wormhole](https://github.com/OpenSpace/Wormhole)); video livestreams reached far larger audiences (278,035 views in 2020, Y5 report) | One display follows one operator | Several displays: a relay is needed |
| Sky Browser, media | WorldWide Telescope imagery placed on the sky; images, web pages and video placed on the dome; audio | A university planetarium used Sky Browser for Webb images; video on globes welcomed by users (Y8 report; [screen-space](https://docs.openspaceproject.com/latest/using-openspace/toolbar/screenspace-renderables/index.html)) | None | One textured quad in the fisheye pass |

**What the project emphasises.** Recent releases lead with presenter ease and dome integration:
a guided tour and adjustable interface (0.19), MPCDI for Digistar and audio (0.20), a redesigned
interface, ShowComposer, accessibility and scheduled scripts (0.21), and an asset builder and
satellite proxy (0.22) ([releases](https://github.com/OpenSpace/OpenSpace/releases)). Its 2023
developer guidelines say dome technicians should not need to contact the team and users should
not need training (Y8 report).

**What it means for Apsis.** By the project's own evidence, the four most-used things are live
piloting, planet surfaces, rendered films from recorded flights, and simplified presenter
controls. Apsis has the first, part of the second, and none of the last two. Its install and
hardware demands are what the planetarium staff contrasted with Apsis's browser.

## Starry Night

**What it is.** Commercial astronomy software from Simulation Curriculum. On a Spitz SciDome it
runs as *Starry Night Dome* on two Windows computers: **Preflight**, the operator's copy, and
**Renderbox**, which warps the picture for the projectors. Spitz's **ATM-4** is the show
control on top, with an optional SciTouch handheld controller, and **The Layered Earth** is the
companion for Earth science. The dome editions are sold only with Spitz or Science First
hardware
([forum](https://support.simulationcurriculum.com/hc/en-us/community/posts/223646207-Does-Starry-Night-Dome-have-all-the-same-cool-features-and-visulaizations-as-the-higher-end-programs);
[Ohio State presenter pages](https://planetarium.osu.edu/presenters/spitz-startup-and-shutdown)).
The newest dome build any source mentions is version 7, so a 2017 installation such as Culp's is
almost certainly Starry Night Dome 7 (*inference*).

**What presenters use it for**, from planetarium presenter guides, conference proceedings and
the vendor's forums:

| Use | What it involves | Evidence | Apsis today |
| --- | --- | --- | --- |
| Tonight's sky | The real sky for the site: constellation figures, art and boundaries, the planets that are up | Live sky tours open nearly every show at one college planetarium ([Bakersfield](https://www.bakersfieldcollege.edu/community/planetarium/field-trips/show-overview/grades-seven-and-up.html)); a university's "Night Sky 101" outline ([Ohio State](https://planetarium.osu.edu/presenters/current-shows/night-sky-101)); Culp's own Fulldome Fridays | A sky view with ~80 real bright stars, 28 constellation figures and generated faint stars |
| Time flow | Daily and annual motion, retrograde motion, one-minute steps | The same outline covers daily motion, circumpolar stars, retrograde motion and the analemma; a conference paper adapts a Kepler's-third-law exercise to SciDome ([GLPA 2018](https://glpa.org/document/2018-glpa-proceedings/)) | Yes, up to 1000× near the Earth |
| Latitude, era, grids | The sky from other latitudes, far past and future, precession, the meridian, equator and ecliptic | A workshop's set of SciDome "favourites" ([GLPA 2019](https://glpa.org/document/2019-glpa-proceedings/)); the Fulldome Curriculum ([AER](https://istardb.org/aerpublications/the-fulldome-curriculum-for-the-spitz-scidome-digital-planetarium-a-new-age-for-planetarium-education/)) | Any ground station; no sky grids; no long-term precession |
| Moon, eclipses, the Sun | Phases, eclipse geometry, shadow cones | Spitz's 2017 eclipse recipe; the Fulldome Curriculum ([overview](https://eastern-astronomy.squarespace.com/jfp/fdc)) | Yes: eclipses on the globe, worked out in the app |
| Leaving the Earth | Flights to planets, spacecraft models, distance spheres for a "cosmic zoom" | A college solar-system tour; an institute paper on avoiding the default swing towards the Sun when flying between planets ([Bakersfield](https://www.bakersfieldcollege.edu/community/planetarium/for-planetarians.html)) | Yes: 45 bodies, 50 craft, dissolves between scenes |
| Saved views and cues | "Favourites" (time, place, view, options) and ATM-4 cue sequences advanced with the space bar | The Ohio State startup guide; the GLPA 2019 favourites | Share links only; tours fixed in code |
| Packaged lessons | The Fulldome Curriculum, five volumes shipped to SciDomes as cue files | [Overview](https://eastern-astronomy.squarespace.com/jfp/fdc) | None |
| Custom content | Asterisms, comets, textures and satellites as data files | Spitz's own posts (custom asterisms, Starlink) | Data refreshed by the site's build |

**Classroom editions.** The company has moved its school editions into the browser: the High
School edition runs on Chromebooks and iPads, sold per classroom per year, with lessons mapped to
NGSS ([store](https://store.simulationcurriculum.com/products/starry-night-high-school-classroom-edition);
[NGSS mapping](https://starrynighteducation.com/products-astronomy-education-next-generation-science-standards.html)).
That a vendor of installed software made this move supports a browser-first tool for classes.

**What is dated:**

- **Satellites.** Starry Night reads a text file of element sets at start-up and loads only the
  first 150 satellites (10 in the cheapest editions); updating means replacing the file and
  restarting ([support](https://support.simulationcurriculum.com/hc/en-us/articles/231535027-Adding-Satellites-to-Starry-Night)).
  Users report failed updates, a stale ISS and a missing Crew Dragon
  ([support thread](https://support.simulationcurriculum.com/hc/en-us/articles/231534667-The-Update-Comets-Asteroids-Satellites-option-is-not-working-properly)),
  and satellite brightness that does not match reality
  ([forum](https://support.simulationcurriculum.com/hc/en-us/community/posts/5413495641751-Can-The-Satellite-Magnitudes-In-Starry-Night-Be-Modified-Answer-Read-On)).
  Spitz's way to show Starlink on a SciDome was to swap in replacement files by hand.
- **A frozen platform.** The vendor has said it will not offer an update to version 8 or
  earlier ([forum, 2026](https://support.simulationcurriculum.com/hc/en-us/community/posts/41310265862039-Native-Apple-Silicon-Support-for-Starry-Night-8));
  a version 9 beta began in November 2026 on Apple Silicon only
  ([forum](https://support.simulationcurriculum.com/hc/en-us/community/posts/44878431742103-Beta-Testing-Starry-Night-9-Apple-Silicon-Only-Read-This-To-Participate)).
  SciDome is Spitz's legacy system; spitzinc.com now redirects to Cosm. Two universities
  replaced SciDomes with Digistar 7 in 2023–24, one saying Starry Night would no longer be
  supported ([SUNY Oswego](https://acquia-prod.oswego.edu/news/node/20011);
  [Toledo](https://news.utoledo.edu/?p=78983)).
- **Two computers kept in step by hand.** Textures, user objects and comets added on Preflight
  must be copied to the Renderbox by hand
  ([forum](https://support.simulationcurriculum.com/hc/en-us/community/posts/223647967-Installing-new-planet-texture-Starry-Night-Dome)).
- **Offline by design.** Many SciDomes run without internet; one university's dome was connected
  for the first time when Digistar arrived (Oswego, above).
- **Closed and thinly supported.** Proprietary file formats, partner-only dome licences, and
  dome questions on the vendor's forum left unanswered (for example how to put an image or video
  on the dome, [2024](https://support.simulationcurriculum.com/hc/en-us/community/posts/25626017372055-How-can-I-add-an-image-video-or-presentation-slide-so-that-it-will-open-play-on-the-dome)).

**Where Apsis stands.** Apsis does not try to replace the sky show; it follows it. On the
satellites, the two-computer workflow and fresh data it is already ahead. Where it falls short
is the sky itself: an audience that has just seen Starry Night's sky would see Apsis's
generated faint stars on the same dome a few minutes later, and the planetarium's staff would
notice before anyone (*inference*).

## Stellarium

**What it is.** Open-source planetarium software for the desktop (GPL-2.0-or-later), with a
browser version (Stellarium Web, now at stellarium.com/sky) built on a separate engine written
in C and compiled to WebAssembly, licensed AGPL-3.0 or commercially by Stellarium Labs. Release
26.3 came out in September 2026 ([releases](https://stellarium.org/);
[web engine](https://github.com/Stellarium/stellarium-web-engine)).

| Feature | What it does | Evidence of use | Apsis today | Browser-first |
| --- | --- | --- | --- | --- |
| Fisheye and spherical-mirror output | Azimuthal-equidistant projection, a disc mask and labels that stay upright on a dome; a pre-warp for mirror domes | Small and inflatable domes and school dome projects use it for live star shows ([Warwick](https://warwick.ac.uk/fac/sci/physics/outreach/planetarium/shows); [D.O.M.E. quick-start](https://dome.nuclio.org/wp-content/uploads/2024/07/D.O.M.E.-QuickStartGuide-Stellarium.pdf)). The guide says planetarium mode is "rarely used by the current developers" ([guide](https://raw.githubusercontent.com/Stellarium/stellarium/master/guide/ch_advanced_use.tex)) | Yes, and the browser version of Stellarium has no fisheye at all | Done |
| Spout output | Sends the sky window to dome servers and slicers on Windows | A dome operator feeds it into vDome; another captures it at up to 4×4K ([bug 1514238](https://bugs.launchpad.net/stellarium/+bug/1514238); [forum](https://groups.google.com/g/stellarium/c/Hl4oOf39B8k)) | No | A browser cannot send Spout or NDI: needs a desktop build |
| Remote Control | A web page and REST API served by Stellarium, for a tablet on the same network | Built with ESA funding for a museum installation where guides take over from a tablet ([paper](https://www.cg.tuwien.ac.at/research/publications/2017/ZOTTI-2017-TSP/ZOTTI-2017-TSP-paper.pdf)); dome operators use it ([forum](https://groups.google.com/g/stellarium/c/Hl4oOf39B8k)); the guide calls it "most useful for presentation scenarios" | No: the link runs one way, operator to display | Feasible over the existing link |
| Remote Sync | One master, many clients, synchronising time, place, selection and view | The guide calls it "still quite experimental"; no evidence of planetarium production use | Yes, one display follows the operator | Done for one display; several displays is a small step |
| Scripts | ECMAScript `.ssc` files driving the program; `core.waitForKeypress()` pauses for a presenter's clicker (26.2) | A long-standing small-planetarium habit ([0.12 docs](https://stellarium.org/doc/0.12/scripting.html)); a community index of 33 scripts ([scripts](https://stellarium.org/scripts.html)); a museum runs shows from a timed script | Tours fixed in code | JavaScript is native; a cue list covers most of it |
| Satellites | SGP4 from about 40 CelesTrak groups, refreshed every 72 hours by default; magnitudes with a Starlink model, the Earth's shadow | Recommended to amateurs for planning ISS photos ([Sky at Night](https://www.skyatnightmagazine.com/advice/skills/stellarium-astronomy-planetarium-software-how-to-use)); no evidence of shows built on it | Ahead: the whole catalogue, screened live; no shadow or magnitude on the dots | Small step |
| Sky cultures | 39 cultures' constellations, names and art, in JSON and Markdown | The theme of nearly every release from 25.1 to 26.3; a Potawatomi culture built with a university for K-12 classes and planetarium nights ([MSU](https://digitalhumanities.msu.edu/seed-funding/neshnabe-nengosek-kenomagewen-potawatomi-star-knowledge/)) | None | Small data; licences per culture (mostly CC BY-SA) |
| Landscapes | Horizon panoramas, with a location and light-pollution level | A museum showed custom panoramas on a 25 m screen; domes traditionally use cut-out skylines (museum paper above) | The sky view's horizon is the globe | Easy: one panorama on an inner sphere |
| Atmosphere and light pollution | Several sky models; sky brightness from a Bortle class | An IAU astroEDU lesson for ages 12–14 ([astroEDU](https://astroedu.iau.org/activities/how-many-stars-can-you-see-at-night/)) | None in the sky view | Feasible |
| AstroCalc | Ephemerides, rise and set, conjunctions, eclipses, "What's Up Tonight" | A headline in five releases since 24.1; no direct planetarium evidence | Partly: the bell's sky events, Visible tonight for satellites | Pure computation |
| Gaia stars, HiPS surveys | Up to 220 million stars; streamed sky and planet surveys | Release 25.1's headline; no evidence of classroom or dome use | None | Needs tile hosting; ESA data is non-commercial |

The evidence points to what planetarium staff value in Stellarium: free live dome output,
presenting without showing a menu (hot keys, the tablet remote, clicker-paced scripts),
scripted shows, time and place control for teaching, sky cultures, and custom horizons. Where
it is weakest is where Apsis is aimed: dome output that its own developers rarely test, an
experimental multi-screen sync, and a browser version without a fisheye.

## What planetarium people say they value

The planetarium community's own sources (the IPS journal *Planetarian*, IMERSA, the Live
Interactive Planetarium Symposium, presenter guides and evaluations), not only the vendors':

1. **Live, responsive presenting.** A symposium devoted to live interactive shows has met each
   year since 2011 ([LIPS](https://sites.google.com/view/lipsymposium/home)); *Planetarian* runs a
   standing column on live programmes; an evaluation of live real-time talks at a large
   planetarium found interest rose and 43 % of visitors tried to learn more afterwards
   ([Data2Dome paper](https://docs.google.com/document/d/1zRw5OjvqPByHac2auNtXIh4zYIW0rFU1vKhsnvTfTDI/)).
   An undated survey found more than a third of planetaria running mostly or entirely live
   programmes ([FDDB](https://www.fddb.org/?p=354)).
2. **Current content.** The Data2Dome initiative exists because new science reaches domes late
   or never; it names offline dome computers and vendor-specific import as the barriers
   ([ESO](https://eso.org/public/outreach/data2dome/)). Eclipse programming gave some domes their
   highest single-day attendance ([Planetarian, June 2026](https://cdn.ymaws.com/www.ips-planetarium.org/resource/resmgr/planetarian/2021-2040/202606planetarian.pdf)).
   The Data2Dome paper lists "man-made satellites over my position" as a use case still open.
3. **Prepared but flexible structure.** Every major platform has a cue list or "panels" of saved
   views with presenter notes, advanced by a clicker or tablet: Digistar's presentations
   ([Cosm](https://tech.cosm.com/digistar/education-and-astronomy)), Uniview's panels, OpenSpace's
   profiles and actions, ATM-4 on SciDome.
4. **Freedom from the console.** Tablet control is sold by every major vendor (Sky-Skan's
   "roaming presenter" ([Sky-Skan](https://skyskan.com/?p=4399)), Digitalis
   ([Digitalis](https://digitaliseducation.com/products-universal_console)), Digistar Lite run
   entirely from a tablet), and buyers' guides ask for it (*inference*: a planetarium will expect
   it).
5. **Comfortable motion.** Practitioners prefer slow, continuous moves to cuts
   ([InPark](https://www.inparkmagazine.com/the-language-of-fulldome/)), but no numeric limit is
   codified; Linköping University (OpenSpace's home) told IPS 2026 that guidelines are lacking and
   is deriving motion metrics from award-winning dome films
   ([IPS 2026](https://pub.confit.atlas.jp/en/event/ips2026/presentation/O8-01)).
6. **Accessibility.** Pre-recorded shows are captioned at several planetaria, live shows not
   ([Flandrau](https://flandrau.org/visit/accessibility)); sensory-friendly showings are spreading
   ([Rowan](https://sites.rowan.edu/planetarium/accessibility.html)).
7. **Films and in-house production.** Fulldome masters are square frames at 30 fps, 60 acceptable
   ([IMERSA](https://imersa.org/guidelines)); real-time tools render frame sequences for films
   (OpenSpace, WorldWide Telescope, Gaia Sky). Small domes cannot afford to buy many shows
   ([Blooloop on Loch Ness's report](https://blooloop.com/uncategorised/in-depth/fulldome-digital-media-loch-ness-state-of-the-dome-report-shows-that-small-is-big/)).
8. **Reach beyond the dome.** Lectures domecast to 25 planetaria
   ([Adler](https://www.adlerplanetarium.org/?p=310450)), linked OpenSpace sessions for the Pluto
   fly-by, a "Dome to Home" programme that reached rural classrooms
   ([CU Boulder](https://www.colorado.edu/center/teaching-learning/2020/06/17/extending-fiske-planetarium-experience-beyond-boulder-remote-setting-dome-home)).
   Valued, but built around events.
9. **Satellites and debris as a topic.** Shows exist ("Space Junk" in Copenhagen, "Satelix" in
   Lund, the award-winning interactive "In Orbit" built on live data,
   [FDDB](https://www.fddb.org/?p=24251)); AMNH flew a debris set including Starlink live in
   OpenSpace ([AMNH](https://amnh.org/learn-teach/adults/astronomy-live/impact-cratering)).
   Demand has not been measured.

## Ranking the gaps

Each gap is scored on two things:

- **Value:** how strong the evidence is that presenters and teachers use it (across the three
  tools and the community sources above), and how much it would help the Culp Planetarium's
  programmes now (Fulldome Fridays, classes, school groups, the two-computer setup).
- **Effort, browser-first:** **S** is days, **M** one to two weeks, **L** more, for the current
  team, within the rules of the codebase (static site, no server of its own, heavy work in
  workers, WebRTC between the two computers). Risk is noted where the browser itself is the limit.

### The top ten in detail

| # | What | Value | Effort | Already planned? |
| --- | --- | --- | --- | --- |
| 1 | Saved views and a cue list | High | M | Partly (roadmap: "show scripts") |
| 2 | A frame-exact film renderer | High | M | Yes |
| 3 | A real naked-eye sky in the sky view | High | M | No |
| 4 | A presenter remote on a phone or tablet | High | M | No |
| 5 | Record a live session and play it back | High | S–M | No |
| 6 | Run without the internet on the show computer | High | S–M | Saved as an idea |
| 7 | A preview of the dome on the operator's screen | Medium–high | S | Yes |
| 8 | Captions on the dome, and on phones | Medium–high | S–M | Partly |
| 9 | Pictures and video on the dome | Medium | S–M | No |
| 10 | Several displays following one operator | Medium | M–L | No |

**1. Saved views and a cue list.** Save any view (place, object, time, camera, layers, dome
settings) as a named view; put views in order as a list of cues, each with a note for the
presenter and how to get there (a calm flight, a dissolve, a cut through black); step through
them with the space bar, a clicker or the remote (4). Save the list as a file and as a link,
so the show can be rehearsed on a laptop, carried to the dome computer, and given to a class to
replay afterwards.
- *Evidence:* every system studied has it and presenters rely on it: ATM-4 cues advanced with
  the space bar and Starry Night favourites on SciDome; Uniview's panels; Digistar's
  presentations; OpenSpace's actions, profiles and ShowComposer (panels with narration for
  presenters, 0.21), and a better tool for pre-programmed shows is a request in its user survey;
  Stellarium scripts paced by a clicker (`waitForKeypress`, added in 26.2 for presentation
  remotes).
- *Apsis today:* the share link already holds most of a view, the search field already has a
  vocabulary of actions ("sky view", "100x", "monitor on"), and the dome's calm camera already
  makes any move dome-safe. The autopilot and guided overview are fixed sequences in code.
- *How:* a view is the share-link state plus the camera pose and the dome's settings; a cue
  is a view plus a transition and a note; the list is JSON in `localStorage`, exported as a file
  and a link. The autopilot and guided overview become built-in cue lists. Steps can call the
  search field's actions, which gives a small scripting language without a new one.

**2. A frame-exact film renderer.** Already on the roadmap, and the study confirms it: fulldome masters are frame sequences (IMERSA), every real-time tool studied renders
them (OpenSpace from a session recording, WorldWide Telescope up to 8K, Gaia Sky by slowing its
clock), and most small domes depend on films they can afford. Combined with 5 it gives the
OpenSpace workflow: fly the show live, then render it frame by frame.

**3. A real naked-eye sky in the sky view.** Replace the generated faint stars with a real
catalogue (about 9,100 stars to magnitude 6.5), draw all 88 constellations with their names and
boundaries, add the horizon, meridian, celestial equator and ecliptic as guides, and in the sky
view dim satellites that are in the Earth's shadow and size them by estimated brightness.
- *Evidence:* "tonight's sky" is the first thing presenters use Starry Night for, and Culp's
  Fulldome Fridays open with a Starry Night sky tour. Apsis's "Tonight over High Point"
  ([ideas](../PLANETARIUM.md#what-apsis-could-do-on-a-dome)) would follow it on the same dome, so
  its sky will be compared directly. In OpenSpace the night sky was the most-cited missing
  feature until a night-sky panel was added. Starry Night and Stellarium both draw satellites by
  brightness and Stellarium draws the Earth's shadow; Starry Night users complain when the
  brightness is wrong.
- *Apsis today:* ~80 real bright stars plus the stars of 28 figures; 8,000 generated faint stars;
  every satellite drawn alike, lit or not. `data/visibility.ts` already estimates a satellite's
  magnitude for Visible tonight.
- *How:* a ~200 KB star file; one point cloud as now; the shadow test is a few lines in the
  satellites' vertex shader. Data licences need care (see [Licenses](#licenses-and-data)): the
  Yale Bright Star Catalogue states no terms, ESA's Hipparcos and Gaia are non-commercial, HYG is
  share-alike, Stellarium's constellation lines are share-alike. Drawing our own stick figures
  from the catalogue avoids the last one.

**4. A presenter remote on a phone or tablet.** A third page (`#remote`) that links like the
dome display and sends commands back: next and previous cue, Freeze, Cut, the dome views, the
clock. The presenter can walk among the audience while the operator's computer (or the dome
computer alone) runs the show.
- *Evidence:* sold by every major vendor (Sky-Skan, Digitalis, Digistar Lite); Stellarium's
  Remote Control was built for exactly this in a museum; OpenSpace's interface runs in a browser
  on another computer or a phone reached through a QR code.
- *Apsis today:* the link runs one way, from the operator to the display.
- *How:* the transport exists (BroadcastChannel on one computer, a WebRTC data channel through
  the PeerJS broker between two). The remote needs a return channel and a small phone-sized page,
  not a second copy of the 3D scene.

**5. Record a live session and play it back.** Save everything the operator does (the messages
the link already sends: place, selection, settings, dome state four times a second, camera and
clock fifteen times a second) to a file, and play the file back through the same code the
dome display uses to follow.
- *Evidence:* OpenSpace's session recording is used to automate parts of presentations and to
  render films; Digistar turns recordings into reusable scripts.
- *Apsis today:* none, but the hard part exists: the linked display already reproduces a session
  from that message stream.
- *How:* write the stream with timestamps; play it into `reconcile()` and `applyCam()`; with 2,
  render it frame by frame. Effort is small because the format and the player exist.

**6. Run without the internet on the show computer.** A service worker that keeps the site and
its last data on the dome computer, so a show works if the network does not, with the data's age
shown plainly.
- *Evidence:* many SciDomes run offline (one university's dome was connected for the first time
  when it moved to Digistar); Data2Dome names offline dome computers as a main barrier; the
  browser version of Stellarium cannot work offline, a weakness its own developers noted;
  OpenSpace's default profile needs a connection, and a dome vendor building a simple OpenSpace
  interface for portable domes notes that live use needs a robust internet connection
  ([newsletter](https://www.eplanetarium.com/news/pdf/discoverydome_newsletter_202502.pdf)).
- *Apsis today:* the data is bundled with the site, but loading the site needs the network; the
  roadmap keeps this under "Ideas saved for later". The planetarium has not yet answered whether
  its computers reach the internet ([open question 5](../PLANETARIUM.md#open-questions-for-the-planetarium)).
- *How:* the manifest exists; cache the app shell and the data files; map tiles stay online-only.

**7. A preview of the dome on the operator's screen.** Already on the roadmap. Digistar 7 and
WorldWide Telescope both put a dome preview on the console, and WorldWide Telescope's authoring
guide suggests it for checking text placement and the pace of motion. OpenSpace's users ask for
a way to prepare a scene and then switch the dome to it; Apsis's Freeze already holds the dome
while the operator finds the next view, and a preview completes that: the operator sees what the
audience sees while preparing what comes next. Cheap when the dome is on another computer: a
small, low-resolution fisheye drawn locally.

**8. Captions on the dome, and on phones.** A selected object's card as one line on the dome
(already planned), and the same captions sent to audience phones through the QR code. Live
shows are where captions are missing: one planetarium sends captions to visitors' phones for its
recorded shows only ([Flandrau](https://flandrau.org/visit/accessibility)), another captions
every sky show but the live one
([Choose Chicago](https://www.choosechicago.com/accessibility-in-chicago/accessibility-at-chicagos-museums/)). Cheap where the caption text already exists (the autopilot's and guided overview's
captions, the cards).

**9. Pictures and video on the dome.** Put an image (today's Webb picture, a launch photo, a
diagram) or a short video on the dome at a chosen place, faded in and out, as a cue. OpenSpace
has screen-space images and video; Starry Night's classroom projection edition has it, and a dome
user's question on how to do it went unanswered; Data2Dome exists to deliver such media. In the fisheye pass it is one more textured quad.

**10. Several displays following one operator.** Let more than one display link to the same
operator: a second dome, a classroom's laptops, or audience phones. OpenSpace's linked sessions
for the Pluto fly-by reached more than a dozen planetaria; lectures have been domecast to 25;
the teaching edition's "students' screens follow the teacher's view"
([vision](../VISION.md#horizon-3-a-teaching-edition-exploratory)) is the same feature. Across the
internet it needs the relay already on the roadmap, and a fan-out that does not load the
operator's computer.

### Further down

| What | Value | Effort | Why not higher |
| --- | --- | --- | --- |
| Today's Earth: dated daily imagery from NASA GIBS on the globe, following the clock | Medium | S | OpenSpace's dated layers and the community's wish for current content; Apsis streams a fixed Blue Marble today |
| Horizon panorama (the campus skyline) for the sky view | Medium | S | Stellarium's landscapes are valued; evidence of planetaria making their own is thin. Pairs with 3 |
| Day sky and light pollution in the sky view | Medium–low | M | Used in lessons on light pollution; the dome shows at night |
| A "What's up tonight" list (planets, Moon, bright stars, passes) for an opening segment | Medium | S | Partly exists (Visible tonight, the bell); grows naturally from 3 |
| Raised terrain from elevation tiles at the Moon and Mars | Medium | L | OpenSpace's globe browsing is a showpiece, but large; flat imagery already looks good from orbit |
| Sky cultures | Medium | M | Stellarium's main theme, valued by educators; licences per culture; the sky is not Apsis's focus |
| Exoplanets and the universe beyond the solar system | Medium | L | OpenSpace's signature data; outside what Apsis is for; NASA's Exoplanet Archive is public if wanted later |
| A documented scripting API | Medium–low | M | Most of what scripts do is covered by the cue list and its actions |
| A Data2Dome feed of tonight's passes and launches | Low–medium | S–M | Adoption is centred on Digistar; SciDome has no evidence of support |
| Audience polling from phones | Low–medium | M | Evidence is mixed: offered by some vendors, not widespread |

### Not for a browser (or not for Apsis)

- **Cluster rendering, warping and blending.** OpenSpace's SGCT, Digistar's channels and the
  planetarium's own system cut the picture for each projector; Apsis feeds that system one
  fisheye, like Stellarium. Warp meshes and blending belong to the dome system or a desktop build.
- **Spout and NDI output.** A browser cannot send either; a desktop build could (already in
  [PLANETARIUM.md](../PLANETARIUM.md#step-3-beyond-hpu-product-direction)).
- **Telescope control, eyepiece fields, walk-through 3D scenery.** Valued by amateurs, not shown
  to be used on domes.
- **Precession over millennia, historical skies.** Starry Night's territory, outside Apsis's.

## Where Apsis is already ahead

Worth keeping, and worth saying when Apsis is compared with these tools:

- **Nothing to install, any computer.** OpenSpace is a 10.7 GB Windows download that needs a
  gaming-class graphics card; Starry Night Dome runs on two Windows computers and will not be
  updated. Apsis opens in a browser, on both computers of a dome and on a student's phone.
- **Two computers, one code.** Starry Night needs textures and objects copied by hand from
  Preflight to the Renderbox; OpenSpace's documentation suggests a file-copy tool to keep a
  cluster's data in step. Each Apsis computer loads the same site, and only the operator's
  actions cross the link.
- **The satellites.** The whole catalogue (about 19,500 objects), refreshed every few hours and
  screened for close approaches, against Starry Night's 150 from a text file, OpenSpace's
  slowdowns at large counts, and Stellarium's 72-hour refresh by default.
- **A calm camera written down.** The community has no numeric guidance for motion on a dome;
  Apsis's Fastest turn, Idle drift, Freeze and Cut are explicit and can be tuned at the dome.
- **Prepare, then go live.** OpenSpace users ask for it; Apsis's Freeze already holds the dome
  while the operator moves on.
- **Teaching the method.** None of the tools studied explains the algorithm behind what it
  shows. The hash grid and the eight scenes of How it works are Apsis's own.

## Licenses and data

Apsis's own license is still being chosen ([vision](../VISION.md#open-decisions)), so what can be
reused from these tools depends on their licenses:

| Tool | License | What that means for Apsis |
| --- | --- | --- |
| OpenSpace | MIT ([LICENSE.md](https://github.com/OpenSpace/OpenSpace/blob/master/LICENSE.md)); its SGCT library BSD-3 | Code could be reused with its notice. Its data assets have their own terms: AMNH's Digital Universe licence restricts redistribution and commercial use (seen only in excerpt; check before any use) |
| Stellarium (desktop) | GPL-2.0-or-later ([repository](https://github.com/Stellarium/stellarium)) | Reusing its code would make Apsis GPL; its documented behaviour and file formats are ideas, not code |
| Stellarium Web engine | AGPL-3.0, or a commercial licence from Stellarium Labs; contributors sign a CLA ([repository](https://github.com/Stellarium/stellarium-web-engine)) | Reusing its code would make Apsis AGPL unless a commercial licence is bought |
| Starry Night | Commercial | Nothing to reuse; study only |

The data a real sky needs (item 3) has its own terms, checked at each source:

| Data | Terms | Note |
| --- | --- | --- |
| Yale Bright Star Catalogue, 5th ed. (9,110 stars to magnitude 6.5, with colour and proper motion; [CDS V/50](https://vizier.cfa.harvard.edu/VizieR/ftp/cats/V/50/ReadMe)) | No licence stated; [HEASARC](https://heasarc.gsfc.nasa.gov/W3Browse/star-catalog/bsc5p.html) offers it for research and says it does not control commercial licensing | The best fit; ask CDS or HEASARC to confirm before shipping |
| ESA Hipparcos, Tycho and Gaia | CC BY-NC 3.0 IGO: non-commercial only ([Hipparcos](https://www.cosmos.esa.int/web/hipparcos/catalogues); [Gaia](https://www.cosmos.esa.int/web/gaia-users/license)) | Avoid while a paid teaching edition is possible |
| HYG database | CC BY-SA 4.0 ([Codeberg](https://codeberg.org/astronexus/hyg)) | Share-alike on the star data |
| Stellarium sky cultures (constellation lines, names, art) | Mostly CC BY-SA, some GPL-2.0, set per culture ([repository](https://github.com/Stellarium/stellarium-skycultures)) | Share-alike; drawing our own stick figures from the catalogue avoids it |
| IAU constellation boundaries ([CDS VI/49](https://vizier.cfa.harvard.edu/VizieR/ftp/cats/VI/49/ReadMe)) | No licence stated | The usual source |
| IAU star names (WGSN list) | Creative Commons Attribution, per the file's header | An attribution line |

## Questions for the planetarium

New questions from this study, to add to the
[open questions](../PLANETARIUM.md#open-questions-for-the-planetarium):

1. How does the presenter move through a show today: the space bar on Preflight, ATM-4 cues, a
   SciTouch controller? Would a phone or tablet remote be used, and from where in the theatre?
2. For "Tonight over High Point": should Apsis draw the stars and constellations itself, or only
   the satellites, over a sky the audience has just seen in Starry Night? This decides how far
   item 3 goes.
3. Does the planetarium caption its shows, or offer sensory-friendly showings? What would a live
   Apsis segment need?
4. Would staff want to prepare a segment as a cue list on their own laptop and bring it to the
   dome, or build it at the dome?

## Sources

The main sources, by tool. Every claim above links to its own source where it is made.

**OpenSpace**
- Repository, licence and releases: <https://github.com/OpenSpace/OpenSpace>,
  <https://github.com/OpenSpace/OpenSpace/releases>
- Documentation: <https://docs.openspaceproject.com/latest/>; session recording
  <https://docs.openspaceproject.com/latest/using-openspace/toolbar/record/index.html>; profiles
  <https://docs.openspaceproject.com/latest/building-content/profiles.html>; remote control
  <https://docs.openspaceproject.com/latest/using-openspace/installers/remote-control.html>;
  camera paths <https://docs.openspaceproject.com/latest/using-openspace/navigation/camera-paths.html>;
  satellites <https://docs.openspaceproject.com/latest/building-content/satellites.html>
- Annual reports to NASA (usage, surveys, evaluations):
  <https://openspaceproject.com/assets/reports/2025_NNX16AB93A_Y10_Annual_Report.pdf>,
  <https://openspaceproject.com/assets/reports/2023_NNX16AB93A_Y8_Annual_Report.pdf>,
  <https://openspaceproject.com/assets/reports/2020_NNX16AB93A_Y5_Annual_Report.pdf>
- Download and requirements: <https://openspaceproject.com/install/download.html>
- Papers: <https://immvis.appvis.se/content/publications/2018_bock_hansen_openspace.pdf>,
  <https://liu.diva-portal.org/smash/get/diva2:1256687/FULLTEXT03.pdf>
- Linked sessions: <https://github.com/OpenSpace/Wormhole>,
  <https://www.openspaceproject.com/community/events/>

**Starry Night and the SciDome**
- Simulation Curriculum: <https://simulationcurriculum.com/spitz.html>,
  <https://starrynight.com/starry-night-8-comparison-chart.html>,
  <https://store.simulationcurriculum.com/collections/starry-night-education>
- Support articles and forum threads (satellites, updates, dome questions):
  <https://support.simulationcurriculum.com/hc/en-us/articles/231535027-Adding-Satellites-to-Starry-Night>,
  <https://support.simulationcurriculum.com/hc/en-us/articles/231534667-The-Update-Comets-Asteroids-Satellites-option-is-not-working-properly>,
  <https://support.simulationcurriculum.com/hc/en-us/community/posts/41310265862039-Native-Apple-Silicon-Support-for-Starry-Night-8>
- Presenter guides: <https://planetarium.osu.edu/presenters/spitz-startup-and-shutdown>,
  <https://planetarium.osu.edu/presenters/current-shows/night-sky-101>,
  <https://www.bakersfieldcollege.edu/community/planetarium/for-planetarians.html>
- Proceedings and curriculum: <https://glpa.org/document/2018-glpa-proceedings/>,
  <https://glpa.org/document/2019-glpa-proceedings/>,
  <https://istardb.org/aerpublications/the-fulldome-curriculum-for-the-spitz-scidome-digital-planetarium-a-new-age-for-planetarium-education/>
- Replacements: <https://acquia-prod.oswego.edu/news/node/20011>,
  <https://news.utoledo.edu/?p=78983>

**Stellarium**
- Repository, guide and releases: <https://github.com/Stellarium/stellarium>,
  <https://stellarium.org/guide/>, <https://stellarium.org/release/2026/09/28/stellarium-26.3.html>
- Guide chapters: planetarium use
  <https://raw.githubusercontent.com/Stellarium/stellarium/master/guide/ch_advanced_use.tex>;
  Remote Control and Remote Sync
  <https://raw.githubusercontent.com/Stellarium/stellarium/master/guide/plg_interfaces.tex>;
  scripting <https://raw.githubusercontent.com/Stellarium/stellarium/master/guide/ch_scripting.tex>
- Web engine: <https://github.com/Stellarium/stellarium-web-engine>
- Museum installation paper:
  <https://www.cg.tuwien.ac.at/research/publications/2017/ZOTTI-2017-TSP/ZOTTI-2017-TSP-paper.pdf>
- Dome use: <https://paulbourke.net/dome/stellarium/>,
  <https://bugs.launchpad.net/stellarium/+bug/1514238>,
  <https://dome.nuclio.org/wp-content/uploads/2024/07/D.O.M.E.-QuickStartGuide-Stellarium.pdf>

**The planetarium community**
- IMERSA fulldome guidelines: <https://imersa.org/guidelines>
- *Planetarian* (IPS): <https://cdn.ymaws.com/www.ips-planetarium.org/resource/resmgr/planetarian/2021-2040/202606planetarian.pdf>,
  <https://cdn.ymaws.com/www.ips-planetarium.org/resource/resmgr/planetarian/2021-2040/202512planetarian.pdf>,
  <https://cdn.ymaws.com/www.ips-planetarium.org/resource/resmgr/planetarian/2021-2040/202106planetarian.pdf>
- IPS 2026 presentations: <https://pub.confit.atlas.jp/en/event/ips2026/presentation/O8-01>,
  <https://pub.confit.atlas.jp/en/event/ips2026/presentation/O15-02>
- Live Interactive Planetarium Symposium: <https://sites.google.com/view/lipsymposium/home>
- Data2Dome: <https://eso.org/public/outreach/data2dome/>,
  <https://docs.google.com/document/d/1zRw5OjvqPByHac2auNtXIh4zYIW0rFU1vKhsnvTfTDI/>
- Vendors' presenter tools: <https://tech.cosm.com/digistar/education-and-astronomy>,
  <https://skyskan.com/?p=4399>, <https://digitaliseducation.com/products-universal_console>,
  <https://docs.worldwidetelescope.org/tour-authoring-guide/1/dome-authoring/>
- Accessibility: <https://flandrau.org/visit/accessibility>,
  <https://astro.washington.edu/planetarium-accessibility-tips>,
  <https://sites.rowan.edu/planetarium/accessibility.html>
- Multi-site and remote: <https://www.adlerplanetarium.org/?p=310450>,
  <https://www.colorado.edu/center/teaching-learning/2020/06/17/extending-fiske-planetarium-experience-beyond-boulder-remote-setting-dome-home>
- Small domes and films: <https://blooloop.com/uncategorised/in-depth/fulldome-digital-media-loch-ness-state-of-the-dome-report-shows-that-small-is-big/>,
  <https://noirlab.edu/public/videoformats>
- Satellites and debris on domes: <https://www.fddb.org/?p=24251>,
  <https://www.vattenhallen.lu.se/english/the-planetarium/shows-in-english/satelix/>

# Market and direction: Apsis at 1.0.0

**Date:** 5 December 2026, the day Apsis was numbered 1.0.0.

**What this answers:**
- How the project is set up on GitHub.
- Whether Apsis has a place in the market for planetarium and astronomy software.
- The ten ideas most worth pursuing, and the direction to take to compete.
- What changed on 4–5 December, and what the data-sources study found.

The next milestone is **1.1.0**, for the next review at HPU's Culp Planetarium (the week of
7 Dec 2026, date to be set); its scope is in the [roadmap](../ROADMAP.md#next-release-110).

## Summary

- **GitHub:** one public repository, `main` deployed to GitHub Pages on every push and
  refreshed hourly, release 1.0.0 tagged with a changelog, product docs in `docs/`, research in
  `docs/research/` (public for now, gathered so it can move to a private repository in one
  step).
- **The market:** Apsis has a real place. It is the only tool found that is in a browser, shows
  the whole live satellite catalogue, screens it for close approaches and outputs to a dome.
  Dome systems treat satellites as a side layer (Starry Night loads 150 by hand), free dome
  tools are installed programs that do not screen, and web trackers have no dome.
- **The direction:** be the live layer that complements a theatre's sky engine and a
  classroom's free tools, not another universe simulator. Win the Culp dome completely, then a
  second venue (Culp's own portable dome) and the first classrooms, and only then a paid
  teaching edition that sells lessons, films and support rather than features.
- **The next release, 1.1.0:** the planetarium's feedback, an accurate sky (real stars, the 88
  IAU figures, a real Milky Way), a first cue list for running shows, and a site that a whole
  classroom can use at once.
- **The data:** the live sources are sound. The sky is the weak point, and its fix is known.
  Six licence questions must be settled before anything is sold.

## 1. The project on GitHub

| | |
| --- | --- |
| **Repository** | [github.com/dek-admin-dkeller/apsis](https://github.com/dek-admin-dkeller/apsis), public. Its description, website link and 14 topics (astronomy, planetarium, fulldome, satellite-tracking, …) are set |
| **Live site** | [dek-admin-dkeller.github.io/apsis](https://dek-admin-dkeller.github.io/apsis/), on GitHub Pages |
| **Branches** | `main` is the product: every push builds it, checks that it starts in a headless browser, and publishes it. Work is done on short branches (`claude/<topic>`), merged into `main` and then deleted |
| **Data refresh** | Every hour a scheduled run downloads whatever its guards allow (CelesTrak at most every 2 hours, SatNOGS and JPL every 6) and publishes only if something is new |
| **Releases** | [Semantic Versioning](https://semver.org). The version is in `package.json` and is shown in the app (About → Version). Each release is a tag (`v1.0.0`) and an entry in the [changelog](../../CHANGELOG.md) |
| **Product documentation** | The [README](../../README.md) (front page); in `docs/`: user guide, how the spatial hash works, data sources and limits, architecture, the planetarium dome, vision, roadmap |
| **Research** | `docs/research/`: this review, the feature study and the data-sources study. Kept apart so they can move to a private repository later |
| **Engineering guide** | [CLAUDE.md](../../CLAUDE.md): conventions, design rules and the reasons behind them, for new developers and AI coding agents |
| **Community files** | Contributing guide, code of conduct, security policy; issue forms for bugs (asking for the version), feature ideas and classroom or planetarium feedback; a pull request template |
| **Licence** | None yet, on purpose: all rights reserved until the team chooses one. Third-party data keeps its own licences, listed in `docs/DATA.md` |

**Not done, and why:**
- **A GitHub Release page for v1.0.0.** The tag is pushed and the changelog has the notes. A
  release page needs a signed-in account: on GitHub, Releases → "Draft a new release" →
  choose `v1.0.0` → paste the changelog's 1.0.0 section.
- **The old branches on GitHub.** All ten are fully merged into `main`, so deleting them loses
  nothing. From a copy of the repository:
  `git push origin --delete claude/dome-fixes-before-first-session claude/dome-link claude/fable-app-polish-review-dacbac claude/feature-study claude/landing-product claude/link-fixes claude/nasa-earth-textures claude/planetarium-integration-65b44a claude/presentation-walkthrough claude/professional-repo`
  (or the bin icon beside each on the repository's Branches page).
- **A private repository for research and business planning.** Deferred. When it is made, move
  `docs/research/` there. Anything ever pushed to a public repository stays in its history, so
  moving the files later takes them out of view, not out of the record; only a rewrite of the
  history (disruptive) would remove them.
- **A 1.1.0 milestone and issues** for the planetarium's feedback list, once the list is in hand.

## 2. The market, and whether Apsis has a place in it

Checked on 5 Dec 2026 against makers' pages, documentation and stores (sources below the
table). "Unconfirmed" means no public source settled it.

### 2.1 Who else is here

| Product | Maker, and how it is sold | In a browser | Dome output | Live satellites | Close-approach screening |
| --- | --- | --- | --- | --- | --- |
| **Digistar** (and the older **Spitz SciDome**) | Cosm, which owns Evans & Sutherland and Spitz since 2020. Sold with dome systems, price on request | No | Yes | "Satellite groups" (debris and satellites by orbit or mission); live data unconfirmed | Not advertised |
| **ZEISS UNIVIEW** | Zeiss (bought from SCISS in 2019). Price on request | Control only | Yes | The ISS and spacecraft paths; a full catalogue unconfirmed | No |
| **Sky-Skan DigitalSky Dark Matter** | Sky-Skan. Price on request | No | Yes | Nothing public | No |
| **RSA Cosmos SkyExplorer** | RSA Cosmos (Konica Minolta). Price on request | No | Yes | 13,000+ from Space-Track (as of 2016) | No |
| **Nightshade G3** (replaced Nightshade NG in 2022) | Digitalis, with its Digitarium portable systems; lifetime licences | No | Yes (portable) | Unconfirmed | No |
| **Starry Night** (runs SciDome, and classrooms) | Simulation Curriculum. High-school browser edition about $500 a year for 35 users | Education edition | Yes | The first **150** satellites of a file updated by hand | No |
| **OpenSpace** | Linköping University and AMNH, NASA-funded. Free, MIT | No (a web control panel) | Yes | CelesTrak groups, loaded at start-up | No |
| **Stellarium** | Free, GPL | Stellarium Web, the sky only | Yes | Yes (a plugin that updates its elements online) | No |
| **WorldWide Telescope** | American Astronomical Society. Free, MIT | Yes | Yes | Only elements pasted in by hand | No |
| **Gaia Sky** | Heidelberg University (ARI). Free, MPL-2.0 | No | Yes | Gaia and a few spacecraft | No |
| **Celestia** | Free, GPL | Unconfirmed | Unconfirmed | Unconfirmed | No |
| **SpaceEngine** | Cosmographic Software. $29.99, and the PRO add-on ($69.99) for full-resolution dome output | No | With PRO | No | No |
| **NASA's Eyes** | NASA/JPL. Free | Yes | Licensed dome versions (Elumenati) | Dozens of NASA satellites | No |
| **KeepTrack** | Open core (AGPL) with a paid Pro module | Yes | Unconfirmed | Yes, the whole catalogue | Shows CelesTrak's; in-app screening unconfirmed |
| **satellitemap.space** | Free | Yes | No | 30,000+ | Yes, a close-approach search |
| **LeoLabs visualisation** | LeoLabs, from its own radar; sign-in for more | Yes | No | 26,000+ | Yes |
| **STK, COMSPOC** | Synopsys (STK, via Ansys since Jul 2025); COMSPOC. Professional, price not public | No | No | Yes | Yes, operational |
| **Apsis** | Free | **Yes** | **Yes**, with a second computer that follows | **About 19,500**, refreshed every 2 hours | **Yes**, live and 24 h ahead, and explained |

Sources: [Zeiss Uniview](https://www.zeiss.com/planetariums/us/products/software-and-applications/uniview.html),
[Uniview and SCISS](https://www.fddb.org/?p=12972),
[Sky-Skan](https://skyskan.com/?p=4074),
[Cosm Digistar](https://tech.cosm.com/digistar),
[Cosm](https://en.wikipedia.org/wiki/Cosm_(company)),
[Digistar 2025](https://blooloop.com/technology/news/cosm-reveals-details-of-digistar-2025/),
[Nightshade history](https://nightshadesoftware.org/projects/nightshade/wiki/Project_History),
[Digitalis software](https://digitaliseducation.com/products-simulation-software),
[SkyExplorer](https://www.fddb.org/?p=1406),
[Starry Night and Spitz](https://starrynighteducation.com/spitz.html),
[Starry Night satellites](https://support.simulationcurriculum.com/hc/en-us/articles/231535027-Adding-Satellites-to-Starry-Night),
[Starry Night store](https://store.simulationcurriculum.com/collections/starry-night-education),
[OpenSpace](https://github.com/OpenSpace/OpenSpace),
[OpenSpace satellites](https://docs.openspaceproject.com/releases-v0.20/content/satellites.html),
[Stellarium](https://stellarium.org/),
[Stellarium satellites](https://stellarium.org/doc/head/group__satellites.html),
[Stellarium Web engine](https://github.com/Stellarium/stellarium-web-engine),
[WorldWide Telescope](https://worldwidetelescope.org/about/),
[WWT orbits](https://docs.worldwidetelescope.org/layer-guide/1/orbits/),
[Gaia Sky](https://gaiasky.space/),
[Celestia](https://github.com/CelestiaProject/Celestia),
[SpaceEngine](https://store.steampowered.com/app/314650/SpaceEngine/),
[SpaceEngine PRO](https://store.steampowered.com/app/1026970/SpaceEngine_PRO/),
[NASA's Eyes](https://science.nasa.gov/eyes/),
[Eyes on domes](https://www.elumenati.com/product/eyes-on-the-solar-system/),
[KeepTrack](https://github.com/thkruz/keeptrack.space),
[satellitemap.space](https://satellitemap.space/),
[LeoLabs](https://platform.leolabs.space/visualization),
[STK](https://ansys.synopsys.com/products/missions/ansys-stk),
[Synopsys and Ansys](https://news.synopsys.com/2025-07-17-Synopsys-Completes-Acquisition-of-Ansys),
[CelesTrak SOCRATES](https://celestrak.org/SOCRATES/).

### 2.2 Corrections to the list we started from

- **Evans & Sutherland's Digistar is now Cosm's**, and so is Spitz. Digistar now has yearly
  releases (Digistar 2025), and Spitz is steering SciDome theatres, such as the Culp
  Planetarium, towards it.
- **Nightshade NG was replaced by Nightshade G3 in 2022**, sold with Digitarium systems. NG's
  published source was under a licence that is not open source.
- **SpaceEngine** is $29.99, but full-resolution dome output needs the PRO add-on ($69.99 more),
  licensed for "personal commercial use".
- **Missing from it, and closer to Apsis than most of it:** Starry Night and SciDome (on Culp's
  own dome), NASA's Eyes (free, in the browser, JPL's name), KeepTrack (the closest web tracker),
  satellitemap.space (a web close-approach search) and RSA Cosmos.

### 2.3 What schools and theatres pay today

- **Classroom software:** Starry Night's high-school browser edition lists at about $500 a year
  for 35 users. Its college edition starts at about $350, plus about $30 per student. Site and
  district licences are by quote. (These figures are from the store's search listing; check them
  before quoting.)
- **Portable domes:** a Digitarium system starts at about $31,000–$38,000, without the dome
  ([Digitalis](https://digitaliseducation.com/digitarium-portable)).
- **Fixed dome systems** (Digistar, Uniview, DigitalSky, SkyExplorer, SciDome): prices are not
  public. They are sold with hardware, installation and support.

### 2.4 Does Apsis have a place?

**Yes, in a gap nobody else fills.** No product found combines all four of these:
1. it runs in a browser;
2. it shows the whole live satellite catalogue;
3. it screens for close approaches as it runs;
4. it outputs to a dome.

The rest of the market splits into three groups, and each misses part of that:
- **Dome systems** are installed, sold through sales and bundled with hardware. Their satellites
  range from 150 objects (Starry Night) to "groups" (Digistar) to 13,000 (SkyExplorer, 2016),
  and none advertises close-approach screening.
- **Free dome-capable tools** (OpenSpace, Stellarium, Gaia Sky, WorldWide Telescope) are
  installed programs. OpenSpace and Stellarium load the live catalogue, but none screens it.
- **Web trackers** (KeepTrack, satellitemap.space, LeoLabs) have the catalogue, and some
  screen it, but none outputs to a dome or teaches.

**Where Apsis fits first: older domes, as an add-on.** Theatres like Culp, running a 2017
Starry Night, get a live orbit layer on a second computer. That costs them nothing to try,
against a $30,000-plus system replacement.

**Who it overlaps most:**
- On the web: KeepTrack (catalogue, sky and solar-system views, open core with a paid tier) and
  NASA's Eyes (free, JPL's name, the solar system and the Deep Space Network).
- On the dome: Digistar (satellite groups, and where SciDome theatres are being sent) and
  OpenSpace (free, dome-ready, CelesTrak data).

**Two cautions:**
- Apsis's screening is for teaching. It should be checked against CelesTrak's SOCRATES (the
  public screening of every active satellite) and described that way. It should never be
  presented as a rival to STK, COMSPOC or LeoLabs.
- Incumbents sell **curriculum and support**, not features. A paid teaching edition would have
  to do the same: about $400–$500 a year for a classroom is the price to beat.

## 3. Ten ideas, ranked

Ranked by what they do for Apsis's place in the market, then by effort. "When" is a
suggestion; the release plan is in the [roadmap](../ROADMAP.md).

| # | Idea | Why it matters against the competition | When |
| --- | --- | --- | --- |
| 1 | **A sky a planetarium will trust:** real stars carried to the date, all 88 IAU figures and boundaries, a real Milky Way | Every dome system and every free desktop tool has an accurate sky; Apsis's is partly generated. Without it, Apsis cannot stand beside Starry Night on the same dome, and an astronomer will notice in seconds. The sources are known (section 6) | 1.1.0 |
| 2 | **Show mode:** saved views, a cue list stepped with a clicker, then a presenter remote on a phone | Domes are run from scripts and cue lists (Digistar, Uniview, OpenSpace and Stellarium all have them). This is what turns Apsis from a demonstration into something staff can run a show with, alone | Cues 1.1.0, remote 1.2 |
| 3 | **The live layer as a signature show: "Tonight over your planetarium"** | Every satellite crossing tonight's real sky, the next Space Station pass, a Starlink train, the geostationary arc, then the clock run forward. Stellarium and OpenSpace can load today's satellites, but no dome system pairs the whole catalogue with screening, prediction and the story of the crowded orbit, and Starry Night, on many older domes, loads only 150 satellites from a file updated by hand. This is the reason to open Apsis after the sky tour. Package it as a ready-to-run 10-minute segment | 1.1–1.2 |
| 4 | **Live events on the dome:** a launch as it climbs, an eclipse's shadow, a re-entry, a close approach, and the rewind of a historic collision (Iridium–Cosmos 2009) | Events bring audiences back ("launch night", "eclipse night"); the bell already finds them. Dome content usually shows such events as pre-made films, not as they happen | 1.2 |
| 5 | **Films for domes without live input:** a frame-exact 4K renderer, then "The crowded orbit" as a film refreshed with new data each season | Many theatres (SciDome among them) play films more easily than live input, and films are what the fulldome market buys. A film built from today's catalogue is something no studio can make cheaply | 1.2–1.3 |
| 6 | **The algorithm as a lesson:** "How do you find two satellites about to collide?" for computer science, maths and physics, on the dome and in class | None of the tools in section 2 teaches an algorithm with live, real-world data. It opens computer-science departments and AP Computer Science, a market planetarium software does not reach | Spring 2027 |
| 7 | **Classroom mode:** students' screens follow the teacher's (the dome link, reused), with assignments around live data ("find the next ISS pass over our school") | The core of a teaching edition. It needs our own small relay server, which also removes the dependence on the public PeerJS broker | 2027 |
| 8 | **Runs where schools and theatres are:** offline mode for show computers, tested on Chromebooks and school laptops, later a desktop build that can send NDI or Spout | School IT and theatres without internet are the usual objections. Managed school Chromebooks run Chrome but generally cannot install desktop programs such as Stellarium, OpenSpace, Celestia or SpaceEngine (Stellarium Web runs in a browser, for the sky only): a browser tool that runs well there has a real opening | Offline 1.2; desktop later |
| 9 | **More domes, cheaply:** portable domes first (many use one fisheye-lens projector that can show a domemaster straight from a laptop, with no warping; whether a given system takes outside input must be asked), then Digistar (where SciDome theatres are being moved: its desktop streaming, and the route OpenSpace took onto Cosm's systems) | The Culp Planetarium has a 20-foot inflatable dome for school visits: the natural second venue. Portable and small domes are numerous and poorly served by live data | 2027 |
| 10 | **The trust kit institutions ask for:** a custom domain, a chosen licence, a data-and-credits page, accessibility, a privacy statement (no accounts, no tracking: easy for schools), a tested-hardware list, screening checked against CelesTrak's SOCRATES, a case study from the Culp pilot, and a trademark check on the name | Planetariums and schools buy from people they trust. These are cheap and remove the reasons to say no | Through spring 2027 |

Also worth keeping in view: "the Earth today" (NASA's daily imagery and NOAA's hourly clouds)
and a live Sun panel (NOAA SWPC, NASA SDO), both public domain and cheap to add, and both suit
science centres.

## 4. The direction

**Position Apsis as the live layer, not another universe.** In one line: *what is in orbit and
in the solar system right now, on any screen, in any classroom, on any dome, with nothing to
install.* Apsis complements the sky engine a theatre already owns (Starry Night, Digistar,
Uniview) and the free tools teachers already use (Stellarium, NASA's Eyes); it does not try to
replace them.

**What not to do:**
- Do not chase the whole universe (galaxies, exoplanet catalogues, the cosmic web). Digistar,
  Uniview, OpenSpace and Gaia Sky have done that for years with large teams.
- Do not chase photorealism. SpaceEngine owns that, and it costs frame rate on school machines.
- Do not build hardware, warping or show control for multi-projector domes. Fit into the
  systems theatres have (a fisheye input, a film, desktop streaming) instead.

**Three moves, in order. Each has to work before the next is worth starting:**

1. **Win one dome completely (now to spring 2027).** Releases 1.1 and 1.2 for the Culp
   Planetarium: an accurate sky, show mode, the "Tonight" segment, live events, films. The test
   of success: staff run a public show with Apsis *without us in the room*, more than once, and
   say so in writing. That case study is worth more than any feature.
2. **A second and third venue, and the first classrooms (2027).** Culp's own inflatable dome
   for school visits; another planetarium through the regional and international planetarium
   associations (the Southeastern Planetarium Association covers North Carolina; the
   International Planetarium Society and IMERSA hold the fulldome community); classroom pilots
   with HPU faculty in computer science and physics. Make sure it runs on Chromebooks and school
   laptops, offline if needed.
3. **A teaching edition, only if 1 and 2 work (2027 onwards).** Keep the tracker free. Sell what
   schools and theatres pay for that free tools do not give them: ready-made lessons aligned to
   the standards teachers use, teacher-led sessions, offline packages for school IT, dome films
   refreshed with new data, and training and support. Before charging anything: choose the
   licence, clear the six data items in section 6, run a trademark check on the name, and get a
   custom domain.

**Risks to watch:**
- An incumbent improves its satellite layer: Digistar already has satellite groups, and
  OpenSpace (free, NASA-funded) loads CelesTrak's data. KeepTrack, on the web, could add a dome
  output. Apsis's answers are the browser, the classroom and the depth of
  its orbit tools (screening, prediction, the designer, the lesson).
- "Free and good enough": Stellarium and NASA's Eyes are free and excellent, and NASA's Eyes
  carries JPL's name. Apsis must be
  clearly better at its own thing, and easy to run in a show, not merely different.
- Dependence on free data services (CelesTrak, Launch Library 2, JPL). Serve them from the
  site's own build, credit them, and ask for written permission before charging.
- Old school computers and WebGL limits. Test on real school hardware early.
- A small team. Keep the scope to the three moves above.

## 5. What changed on 4–5 December 2026

**On the dome (4 Dec, the day of the first working session at the Culp Planetarium):**
- Dome controls on the operator's screen at every world; autoplay that fades between scenes on
  the dome; aurora and screening fixes.
- Aboard a spacecraft: the Space Station's Cupola and a flight deck, painted round the dome and
  lit by what the windows let in.
- A dome on another computer: the projector computer opens the site with a short code and
  follows the operator's page.
- A real Freeze (the dome keeps its picture), zoom from inside a spacecraft, and a linked display
  that comes back to the Earth.
- The home page's "who it is for" section, from one screen to a planetarium dome.

**On the evening of 4–5 Dec (this release):**
- **Documentation for a wider audience:** the README as a product front page; the vision and
  plan; the roadmap; a contributing guide, code of conduct, security policy; issue forms and a
  pull request template; the user guide brought up to date.
- **The Earth's maps rebuilt from NASA and NOAA originals:** night lights (Black Marble 2016),
  clouds (Blue Marble), relief shading (ETOPO1) and the coastline mask (MODIS MOD44W), all
  public domain, made by `scripts/build-earth-maps.py`. They replace copies of unknown origin
  from a library's examples. Credits updated in About and `docs/DATA.md`; 0.4 MB less to
  download.
- **Research:** the feature study of OpenSpace, Starry Night and Stellarium; the data-sources
  study; this review. Gathered in `docs/research/`.
- **The roadmap re-ranked** by what planetarium staff use (saved views and cues first), with
  the release plan for 1.1.0.
- **Version 1.0.0:** a changelog, the version in About with a link to it, the version asked for
  in bug reports, and a What's new entry.
- **Merged into `main` and published:** the Earth maps, the feature study and the data-sources
  study.

## 6. The data-sources study, in short

The full study is [DATA_SOURCES_STUDY.md](DATA_SOURCES_STUDY.md).

**The sky is the weak point.** The 82 bright stars entered by hand are accurate (within
0.002° of the Yale Bright Star Catalogue). But about two of every three stars brighter than
magnitude 4 on screen are generated, not real; twelve real stars brighter than 2.5 are missing;
stars are not carried to the date shown (up to 0.38° off today); and colours come from a class
letter, not a measured colour. 142 of the 167 constellation lines are the standard IAU / *Sky &
Telescope* figures; one (Castor–Pollux) is in no standard. The Milky Way points the right way,
but its structure is painted. The fix, with sources that allow use in a free tool:
- stars from the HYG database (CC BY-SA 4.0), cut to about magnitude 7.5 (about 25,700 stars,
  under 1 MB), coloured from B−V and carried to the date;
- all 88 IAU figures and the official boundaries from Stellarium's "Modern (IAU)" sky culture
  (CC BY-SA 4.0);
- the Milky Way from ESA's Gaia all-sky map (CC BY-SA 3.0 IGO), with ESO's panorama (CC BY 4.0)
  as the fallback.

**The live data is sound, with two classroom risks.** CelesTrak, NOAA SWPC, JPL, SatNOGS,
Wikipedia, NASA GIBS and Treks and Natural Earth are all worth keeping. But the in-browser
"Download current elements" (CelesTrak) and the launch list (Launch Library 2) are asked for by
each browser: thirty students behind one school address would be refused, and can be blocked.
Both should come from the site's own hourly build. Launch Library 2's version 2.2.0 is now marked
unsupported (move to 2.3.0), and some launch photos it serves are licensed non-commercial.

**Worth adding:** "the Earth today" (NASA GIBS daily true-colour imagery and NOAA's hourly
cloud mosaic), a live Sun and space-weather panel (NOAA SWPC: scales, solar wind, X-ray flux,
ultraviolet images), and GCAT (CC BY 4.0) for satellite facts (mass, size, owner, maker).

**For a paid edition** nothing Apsis uses today forbids selling, but six things must be cleared
first: the rights behind accurate bright-star data (Hipparcos is non-commercial; the Yale
catalogue is "for scientific research"; ask ESA and a lawyer whether star positions, being facts,
are protectable at all); anything computed from Gaia data (non-commercial; ESA's Gaia *image* is
fine); launch photos licensed one by one; JPL-hosted data, which has no published licence
(ask in writing); the public PeerJS broker used for the dome link (replace it with our own); and
the classroom rate limits above. A "Data sources and credits" page is needed in any case.

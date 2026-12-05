# Apsis data sources: a study of live, accurate and licensable data

**Date:** 5 December 2026. The research was done on 4–5 December 2026.

**Status:** research only. No app code was changed for this study.

**Context:**
- Apsis will be piloted on the dome of HPU's Culp Planetarium in December 2026.
- A paid teaching edition for schools may follow later.

**What this study answers:**
- Which live data sources Apsis should keep, improve or replace.
- Whether its sky (stars, constellation figures, Milky Way) is accurate, and which sources would make it accurate.
- Which new sources are worth adding for classrooms and domes.

For every source it records:
- what the source provides;
- how often it updates;
- how it can be reached;
- its terms for commercial use, redistribution and caching, quoted from the source's own page;
- the attribution it requires;
- a risk rating;
- a verdict.

> **This study is not legal advice.** It reports what each source's own terms say, as they read on
> the dates given, and marks what could not be confirmed. Before charging for any edition of Apsis,
> have the licence questions below reviewed by a lawyer, and keep dated copies of the terms relied
> on.

## Summary

### Top 10 recommendations

1. **Draw the real stars.**
   - Replace the 82 hand-entered stars and the 8,000 generated ones with the HYG star database
     (v4.4, CC BY-SA 4.0), cut to about magnitude 7.5 (about 25,700 stars, under 1 MB).
   - Colour each star from its measured colour index (B−V).
   - Carry the stars to the date shown, as the tracker already does for the Sun and Moon.
   - Today, about two of every three stars brighter than magnitude 4 on screen are invented, and
     twelve real stars brighter than 2.5 are missing (section 3.1).
2. **Use the IAU constellation figures and boundaries.** Replace the 27 hand-drawn figures with
   Stellarium's "Modern (IAU)" sky culture (CC BY-SA 4.0). It holds all 88 IAU / *Sky &
   Telescope* figures (756 lines) and the official boundaries. Take star names from the IAU
   Working Group on Star Names; the names themselves are free of copyright.
3. **Show the real Milky Way.** Replace the procedural band with ESA's Gaia all-sky colour map
   (CC BY-SA 3.0 IGO). Reproject it to the star frame and remove the stars the catalogue already
   draws. ESO's Milky Way panorama (CC BY 4.0) is the fallback.
4. **Stop classroom browsers calling rate-limited services.**
   - The in-browser "Download current elements" (CelesTrak) and the launch list (Launch Library
     2) should come from the site's own hourly build.
   - Thirty students behind one school address would otherwise be refused, and can be blocked.
   - Switch the CelesTrak download to CSV with compression.
5. **Move Launch Library 2 from version 2.2.0, now marked unsupported, to 2.3.0.** Show a launch
   photo only when its licence allows the use, with its credit. Today's first upcoming-launch photo
   was licensed non-commercial (CC BY-NC 2.0).
6. **Add a "Data sources and credits" page.** It should list each source, its credit line and
   licence, the time its data is "as of", and what Apsis changed. Several licences require this
   (section 5.4), and so do NOAA's notice rule and the IMO's credit rule.
7. **Add "the Earth today":**
   - NASA GIBS daily true-colour imagery from VIIRS on NOAA-20 (yesterday's date);
   - NOAA's hourly global cloud mosaic (GMGSI), converted by the build;
   - optionally, DSCOVR EPIC's whole-Earth images.
   Do not use Suomi NPP layers (no new data after 2 Nov 2026) or Terra layers (lagging).
8. **Add a live Sun and space-weather panel from NOAA SWPC:** the NOAA scales, solar-wind
   summaries, GOES X-ray flux and SUVI ultraviolet images (plus NASA SDO). All are public domain
   and browser-readable.
9. **Add GCAT (CC BY 4.0) for satellite facts.** It gives mass, size, shape, owner and
   manufacturer, which CelesTrak's catalogue lacks.
10. **Before charging:**
    - Ask in writing for permission from ESA, JPL (three teams), The Space Devs and CelesTrak, and
      ask NASA whether its product rules apply (section 5.3).
    - Run Apsis's own signalling and relay server for the dome link instead of the public PeerJS
      broker.

### What blocks a paid edition

Nothing Apsis uses today forbids selling a teaching edition outright. Six items must be cleared
first (detail in section 5.2):

1. **Accurate star data.**
   - Every accurate bright-star list traces back to one of two sources:
     - ESA's Hipparcos catalogue, now licensed CC BY-NC 3.0 IGO (non-commercial);
     - the Yale Bright Star Catalogue, which NASA's archive provides "solely for the purposes of
       scientific research".
   - HYG's open licence cannot clear those upstream rights.
   - Ask ESA for permission, and ask counsel whether star positions and magnitudes, which are
     facts, are protectable at all.
2. **Gaia-derived data products** are non-commercial. These include NASA's Deep Star Maps and
   anything Apsis computes from Gaia data. ESA's own Gaia *image* is not affected, because ESA
   licensed it CC BY-SA.
3. **Launch photos** from Launch Library 2 carry their own licences, some non-commercial. Apsis
   shows them today without knowing which.
4. **JPL-hosted data has no published licence.** This covers Horizons, the CNEOS APIs, DSN Now,
   Solar System Treks and the rover maps. Get written permission.
5. **The public PeerJS broker** has no terms and no service guarantee.
6. **Classroom rate limits** at CelesTrak and Launch Library 2 (recommendation 4).

The other conditions are all manageable:
- share-alike data files kept separate;
- visible credits;
- no agency logos or implied endorsement;
- third-party data inside government feeds.

### The sky in brief

| Part | What the audit found |
| --- | --- |
| Hand-entered stars | Right. All 82 are within 0.002° of the Yale Bright Star Catalogue, and their magnitudes are within 0.22. One colour class is wrong (Markab). |
| Milky Way | Points the right way: its pole and centre agree with the IAU definition to 0.001°. Its structure is invented. |
| Constellation figures | 142 of 167 lines are standard IAU / *Sky & Telescope* lines. The rest mix in another style or take shortcuts. One line, Castor–Pollux, is in no standard. |

The larger problems are elsewhere:
- invented stars as bright as magnitude 2.6;
- missing bright stars;
- stars not carried to the current date (up to 0.38° off on 5 Dec 2026);
- colours taken from a class letter instead of a measured colour index.

Recommendations 1–3 fix all of them, with sources that allow commercial use (subject to blocker
1).

## 1. Scope and method

**Sources covered.** Every outside service Apsis uses today (CLAUDE.md, "Outside services";
docs/DATA.md), the candidates named in the brief, and others found along the way. Two areas are
left out because they are covered elsewhere:
- the Earth's day, night, cloud, relief and water *textures*. These are resolved in separate work
  (branch `claude/nasa-earth-textures`), which replaces them with public-domain NASA and NOAA
  originals:
  - day map: NASA Blue Marble Next Generation;
  - clouds: the Blue Marble 2002 cloud layer;
  - night lights: NASA Black Marble 2016, via GIBS;
  - relief: NOAA ETOPO1, via ERDDAP;
  - water: NASA's MODIS water mask, via GIBS.

  This study did not re-check those sources.
- the feature study in `docs/FEATURE_STUDY.md`.

Live cloud imagery *is* covered (section 2.8).

**Reading the terms.** Each licence or terms page was read at the source that publishes the data,
not from a summary.
- Quotations are kept short and are followed by the URL they come from.
- A source with no published terms is reported as having none. No licence has been inferred.
- **Unconfirmed** marks anything that could not be read at the primary source on 4–5 December
  2026, for example because the page was offline, behind a login, or refused automated requests.
- Two sources were partly offline during the research:
  - CDS Strasbourg (VizieR) has had a security incident since about 30 November 2026, so its
    per-catalogue "rules of usage" pages could not be read. Catalogue files were read from
    official mirrors.
  - The IAU's constellation page has been missing since iau.org was rebuilt; its licence was read
    from an archived copy of 8 January 2025.

**Access.** CORS is what decides whether a visitor's browser can fetch a source directly, or
whether the hourly build must fetch it and publish a copy. It was tested with
`curl -sI -H "Origin: https://example.org" <url>`, reading the `Access-Control-Allow-Origin`
header.

**Risk rating.** The rating is for use in a future *paid* edition that caches and redistributes
copies:

| Rating | Meaning |
| --- | --- |
| Low | Public domain or an explicit open licence that allows commercial use, from a stable host. |
| Medium | No licence stated, an undocumented endpoint, share-alike duties, or third-party content mixed in. |
| High | Terms that restrict commercial use or redistribution, or no terms at all for something Apsis would redistribute. |

**Verdicts:**

| Verdict | Meaning |
| --- | --- |
| Keep | Continue, possibly with changes. |
| Replace | Use instead of what Apsis uses now. |
| Add | A new source worth adopting. |
| Watch | Not ready yet. |
| Avoid | Do not use, or not in a paid edition. |

**Downloaded files** were treated as untrusted data:
- each was saved in its own new folder;
- the analysis scripts were kept elsewhere;
- Python was run in isolated mode;
- nothing downloaded was executed.

The sky audit's method is in Appendix A.

## 2. Current sources: keep, improve or replace?

### 2.0 At a glance

| Source | What Apsis uses it for | Called from | Terms in one line | Risk | Verdict |
| --- | --- | --- | --- | --- | --- |
| CelesTrak GP elements | orbits of ~19,500 objects | build (every 2 h); also the visitor's browser (Settings → Data) | no licence; the underlying US data may be redistributed with citation | low–medium | keep; build only |
| CelesTrak SATCAT | owner, launch, size | build (daily) | as above | low–medium | keep |
| Launch Library 2 | upcoming launches; crew fallback | browser, hourly (v2.2.0) | "free to use the data in any way"; photos licensed one by one | medium | keep; 2.3.0, build, filter photos |
| corquaid people-in-space | who is in orbit | browser | MIT | low–medium | keep; build |
| NOAA SWPC | Kp, F10.7, aurora oval | browser | public domain (NWS) | low | keep; add products |
| NASA DSN Now | antenna contacts | browser | no terms published | medium | keep; ask JPL |
| JPL Horizons | spacecraft and moons | build (6 h) | no licence published; citation asked | medium | keep; ask JPL |
| JPL CNEOS (cad, fireball) | fly-bys, fireballs | build (6 h) | as Horizons | medium | keep |
| SatNOGS DB and Network | radio | build (6 h) | CC BY-SA 4.0 | medium | keep; licence notice in file |
| Wikipedia | descriptions, photos | browser | CC BY-SA 4.0 text; each image its own | medium | keep; attribution |
| NASA GIBS | Earth close-up tiles | browser | NASA open data (CC0 default) | low | keep; add daily layer |
| NASA Solar System Treks | Moon, Mars, Mercury tiles | browser | no Trek terms; JPL-run | medium | keep; record provenance |
| NASA/JPL rover maps | rover paths | build (daily) | no terms published | medium | keep |
| IMO Working List | meteor showers (bundled table) | bundled | commercial use allowed with credit | low–medium | keep; exact credit |
| Natural Earth | coastlines, borders | bundled | public domain | low | keep |
| PeerJS public broker | dome link | browser | no terms, no guarantee | high (paid) | replace for paid |
| Stars, figures, Milky Way | the sky | hand-entered / procedural | n/a | n/a | replace (section 3) |

### 2.1 Orbital elements and the satellite catalogue

#### CelesTrak GP element sets (what Apsis uses now): **keep, at build time only**

- **Provides:** SGP4 mean elements (OMM, TLE) for the public US catalogue, in groups (active
  payloads, debris clouds). CelesTrak is a non-profit mirror of the US Space Force data published
  on Space-Track; it is the de facto public source and has run for decades.
- **Updates:** checked every 2 hours; the US data itself changes 2–3 times a day.
- **Access:** HTTP GET, no key, CORS `*`. Usage policy (updated 16 Nov 2026): download once per
  update; a second download of the Active or Starlink group within one update window returns
  HTTP 403; 50 errors in 2 hours put the address into the firewall; ask for gzip or brotli;
  prefer `FORMAT=csv` (JSON is about three times larger). Organisations behind one shared address,
  such as schools, are told to run their own caching proxy. Five-digit catalogue numbers ran out
  on 11 Jul 2026; objects numbered 100000 and above exist only in the OMM formats, which Apsis
  already uses.
- **Terms:** CelesTrak states no licence, no redistribution terms and no attribution requirement;
  its policy governs load only ("Only download the data you need, when you are going to use it",
  [usage policy](https://celestrak.org/usage-policy.php)). The data underneath is US "basic SSA
  data", which USSPACECOM allows anyone to redistribute with citation (see Space-Track below).
  "CelesTrak" is a registered mark: do not imply endorsement.
- **Attribution:** none required by CelesTrak. Suggested: "Orbital elements: CelesTrak
  (celestrak.org), from USSPACECOM data via Space-Track.org."
- **Risk: low–medium.** The licence position is sound through the US blanket approval; the real
  risk is operational. Settings → Data → "Download current elements" makes the *visitor's
  browser* call CelesTrak; in a classroom of 30 behind one school address, the second press
  gets 403 and repeated failures can block the school.
- **Verdict: keep,** switch the build to `FORMAT=csv` with compression, and in a paid edition
  replace the in-browser download with the site's own hourly copy. Optionally ask CelesTrak for
  a written note before charging.

#### CelesTrak SATCAT: **keep**, once a day

Owner, launch date and site, decay date, radar size and status for every catalogued object
(101,576 entries on 5 Dec 2026), updated by hand once or twice a day; a 6.8 MB CSV with CORS `*`.
Same terms and citation as above (SATCAT is basic SSA data). Risk low–medium. Apsis already
fetches it once a day.

#### CelesTrak SupGP (supplemental elements from operator ephemerides): **avoid for now**

More accurate elements fitted to operators' own predictions (Starlink, OneWeb, Kuiper, Iridium,
Planet, GPS and others), each on its own schedule. Each set is credited as derived "with
permission from" the operator ([SupGP page](https://celestrak.org/NORAD/elements/supplemental/)).
That permission was given to CelesTrak; whether a third party may redistribute it is
**unconfirmed**, and it is not "basic SSA data", so the US blanket approval probably does not
cover it. Risk medium. Plain GP data is accurate enough for what Apsis draws; revisit only with
written permission.

#### Space-Track.org direct: **add as an optional build-time fallback**

- **Provides:** the primary public distribution of USSPACECOM data: GP (OMM/TLE), SATCAT,
  decay and re-entry data, TIP re-entry messages. The most authoritative public catalogue.
- **Access:** personal account required (name, organisation, country, e-mail; periodic renewal);
  REST API with a cookie login; under 30 requests a minute and 300 an hour; recommended GP query
  once an hour at an odd minute, SATCAT once a day after 17:00 UTC. No CORS. The user agreement
  forbids sharing credentials, so it can only be used from the build, with the password as a
  GitHub secret.
- **Terms:** the user agreement says data may not be passed on without approval, and then gives
  that approval for basic data: "USSPACECOM has provided express blanket approval for
  transfer/redistribution of basic SSA data" on condition of "appropriate citation"; basic data
  means TLE/OMM, SATCAT and decay/re-entry data
  ([documentation, "Redistribution of Basic SSA Information"](https://www.space-track.org/documentation)).
  No commercial restriction is stated. The government may change or end the terms at any time.
  Advanced data (conjunction messages) needs a separate sharing agreement.
- **Attribution:** "appropriate citation", format not given. Suggested: "Source: USSPACECOM, via
  Space-Track.org."
- **Risk: low–medium** (explicit permission, but one-sided government terms and a personal
  account).
- **Verdict: add as a fallback** for the days CelesTrak is down or refuses; not needed otherwise.

#### Office of Space Commerce TraCSS: **watch, then adopt**

- **Provides (planned):** the civil US space-traffic service that is to take over basic SSA
  services from the Department of Defense. Its planned public API (no account) would serve the
  public element sets and SATCAT, TraCSS's own ephemerides, a NASA mass-and-size catalogue,
  operator-supplied attributes, and notifications of break-ups and high-risk conjunctions
  ([OSC overview, May 2026](https://space.commerce.gov/wp-content/uploads/2026/05/TraCSS-Overview-Presentation-May-2026.pdf)).
- **Status:** still a pilot; production opened in March 2026 for registered operators. Public
  data was promised "later this year" in August 2026; **whether it is live is unconfirmed** (no
  announcement found up to 7 Oct 2026). FY2027 funding is uncertain.
- **Terms:** the TraCSS data policy and user agreement (13 Aug 2025) release open data under
  **CC0 1.0**: "Open data will be made publicly available with no restrictions on use"
  ([policy PDF](https://space.commerce.gov/wp-content/uploads/2025/08/TraCSS-Data-and-Information-Policy-and-User-Agreement-08132025-2.pdf)).
- **Risk:** licence low (CC0 is the best possible for a paid product); availability high.
- **Verdict: watch.** When the public API is live, it is the cleanest base for a paid edition's
  catalogue and could replace CelesTrak and Space-Track.

#### GCAT, General Catalog of Artificial Space Objects: **add**

- **Provides:** an independent, hand-curated catalogue kept by an astrophysicist at the Center
  for Astrophysics | Harvard & Smithsonian, widely cited in research and the press: every
  object, plus payload details (owner, manufacturer, bus, mass, dimensions, shape, status), launch
  lists, sites and vehicles.
- **Updates:** almost daily (file header "Updated 2026 Dec 5"); numbered releases every few
  months (1.8.9, 6 Nov 2026).
- **Access:** static TSV files; no API, no key, no CORS, so build time only.
- **Terms:** **CC BY 4.0**: "This data may be freely reproduced as long as you cite it"
  ([GCAT](https://planet4589.org/space/gcat/)). Commercial use allowed; as with every CC 4.0
  licence, no added restriction (for example DRM) may stop recipients reusing the data itself.
- **Attribution:** "Data from GCAT (J. McDowell, planet4589.org/space/gcat)", or the full
  citation with release number.
- **Risk: low** (clear licence; depends on one maintainer).
- **Verdict: add** at build time for mass, size, shape, owner and manufacturer: the facts a
  student asks about first, which the SATCAT lacks.

#### Wikidata: **add, optional**

Structured facts with NORAD and COSPAR numbers, operator, mass, launch date and labels in many
languages; CC0 ("released into the public domain under Creative Commons Zero",
[Wikidata:Licensing](https://www.wikidata.org/wiki/Wikidata:Licensing)). SPARQL and entity JSON
with CORS `*`; 60-second query limit, 5 parallel queries per address. Coverage is patchy (on
5 Dec 2026: 7,525 items with a NORAD number, of which 26% have a mass and 38% an operator) and
anyone can edit it. The query service is moving to a new back end; the old one may degrade from
February 2027. Risk: licence low, accuracy medium. Best use: map a NORAD number to its Wikipedia
article and give names in other languages, at build time; cross-check numbers against GCAT.

#### NASA NSSDCA Master Catalog: **avoid as a data source**

NASA's descriptive mission records. Its current release carries a notice that only spacecraft
funded solely by NASA are available (ISS and Hubble records returned errors on 5 Dec 2026); HTML
only, no API, no CORS. NASA material is generally not copyrighted in the US
([NASA images and media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/)).
Useful as a "read more" link for NASA missions only.

#### UCS Satellite Database: **avoid**

Once the standard list of active satellites with purpose and operator; updates "paused" with data
to 1 May 2023 ([UCS](https://www.ucs.org/resources/satellite-database)); no licence or terms found
(**unconfirmed**). GCAT covers the same fields and is current.

#### ESA DISCOSweb: **avoid unless ESA confirms in writing**

ESA's Space Debris Office database (over 40,000 objects: mass, size, shape, fragmentations,
re-entries). Needs an account, acceptance of terms and a personal token; no CORS. The public page
requires users "to include the source reference when using DISCOS data"
([DISCOSweb](https://discosweb.esoc.esa.int/)); the full terms, including commercial use, are
behind the login and **unconfirmed**. Risk high for a paid product.

### 2.2 Launches and people in space

#### Launch Library 2 (The Space Devs): **keep, but migrate to 2.3.0 and fetch at build time**

- **Provides:** a curated list of past and upcoming launches, with rockets, pads, missions,
  webcasts, astronauts and stations; used by many launch apps. Its own terms say it cannot
  guarantee complete accuracy. Launch times are "no earlier than" and slip.
- **Version:** the API's own OpenAPI document marks 2.2.0 (which Apsis uses) as
  **"Unsupported"** ("Migrate to ≥ 2.3.0"); 2.3.0 is current. 2.3.0 renames endpoints
  (`/launches/`, `/astronauts/`) and gives every image a licence field.
- **Access:** no key, CORS `*`, **15 calls an hour per address** (paid Patreon keys raise this;
  prices unconfirmed). The Space Devs strongly encourage caching on your side so that end users'
  browsers do not query them directly.
- **Terms:** the earlier audit found none; they exist, in The Space Devs' FAQ: "You are free to
  use the data in any way, shape, or form, and share what you create with it", with a request
  not to forward it "without adding value"; attribution "not mandatory, but encouraged"
  ([terms of use](https://github.com/TheSpaceDevs/Tutorials/blob/main/faqs/faq_TSD.md#terms-of-use)).
  Commercial use is not named but not restricted.
- **The photos are a problem.** Images carry their own licences (41 kinds, including CC BY-NC,
  CC BY-ND, company policies and "Unknown"); on 5 Dec 2026 the photo on the first upcoming launch
  was a SpaceX image under CC BY-NC 2.0, which forbids commercial use. Apsis shows this photo today
  (`src/data/launches.ts`, field `image`) and, on 2.2.0, cannot tell which licence it has.
- **Attribution:** suggested "Launch data: Launch Library 2 by The Space Devs"; each photo needs
  its own credit and licence.
- **Risk: medium** (permissive but informal terms; NonCommercial photos; 15 calls an hour breaks
  when a class shares one address).
- **Verdict: keep;** move to 2.3.0, fetch in the hourly build (2–3 calls an hour) and serve the
  site's copy; show a photo only when its licence allows commercial use, with its credit; ask
  The Space Devs in writing before charging.

#### RocketLaunch.live and other launch sources: **avoid**

- **RocketLaunch.live:** a free "next 5 launches" endpoint (CORS `*`) and a full API for
  members (at least USD 3 a month); asks for "Data by RocketLaunch.Live" near the data
  ([API page](https://www.rocketlaunch.live/api)). No terms page exists, so commercial use,
  caching and redistribution are **unconfirmed**. Risk medium–high.
- **NextSpaceflight:** no public API. **r/SpaceX API:** archived on 6 Jun 2026 and down.
  **FAA commercial space data:** US-licensed launches only, historical, a dashboard without an
  API; usable for teaching statistics, not as a live schedule.

#### People in space: the corquaid list: **keep, fetched at build time**

A hand-maintained JSON of everyone in orbit (10 people on 5 Dec 2026, matching Launch Library 2's
list), with craft, agency, launch time and portrait; updated when crews change (last on 30 Nov
2026). GitHub Pages, CORS `*`. **MIT licence** for the repository, data included: free use,
including commercial, if the copyright notice is kept
([repository](https://github.com/corquaid/international-space-station-APIs)). The portraits are
Wikimedia Commons files under their own licences. Risk low–medium (one maintainer). Keep, with
Launch Library 2.3.0's `/astronauts/?in_space=true` as the cross-check; Apsis already drops the
two non-human entries in that list (a mannequin and a dog). **Open Notify** (`astros.json`) is
stale (2024 crews) and HTTP-only: avoid.

### 2.3 Space weather

#### NOAA Space Weather Prediction Center (what Apsis uses now): **keep, and add more of it**

- **Provides:** the official US space-weather observations and forecasts.
  - Apsis reads four files:
    - the OVATION aurora model (a 30–90 minute forecast driven by solar-wind data);
    - the 1-minute estimated Kp;
    - the 3-hourly planetary Kp;
    - the 10.7 cm solar flux.
  - The flux is measured by NRC Canada at Penticton and redistributed by SWPC.
- **Updates:**
  - The files are regenerated every minute (`Cache-Control: max-age=60`).
  - Kp is 3-hourly.
  - F10.7 is measured three times a day.
- **Access:** static JSON on `services.swpc.noaa.gov`, no key, CORS `*`, no published rate limit.
  - NOAA asks users to request only what they need, no more than once a minute, and reserves the
    right to block addresses.
  - `www.swpc.noaa.gov` now redirects to `www.spaceweather.gov`; the data host is unchanged.
- **2026 format changes:**
  - Service Change Notice 26-21 turned `noaa-planetary-k-index.json` from rows under a header row
    into a list of objects (about 31 Mar 2026). `parseKp` in `src/data/spaceWeather.ts` already
    reads both layouts, so Apsis is not affected.
  - The same notice retired the `/products/solar-wind/*` files (one returned 404 on 5 Dec 2026).
  - No retirement notice was found for the OVATION, 1-minute Kp or F10.7 files.
- **Terms:**
  - NWS information is "in the public domain, unless specifically noted otherwise, and may be
    used without charge for any lawful purpose", provided it is not claimed as one's own, altered
    and presented as official, or used to imply endorsement
    ([NWS disclaimer](https://www.weather.gov/disclaimer)).
  - Under 17 U.S.C. § 403, a copyrighted work "consisting predominantly of" NWS material must
    carry a notice identifying it. Apsis would not consist predominantly of it, but a credits line
    meets the rule either way.
  - F10.7 is Canadian data; its own licence is **unconfirmed**.
- **Attribution:**
  - "Space weather data: NOAA Space Weather Prediction Center (SWPC)".
  - For the flux, also "10.7 cm flux: NRC Canada (DRAO Penticton), via NOAA SWPC".
- **Risk: low.** Watch for silent format changes, and subscribe to NWS Service Change Notices.
- **Verdict: keep.** Worth adding, all with CORS `*` and the same terms:
  - `products/noaa-scales.json`: today's R/S/G storm levels and 1–3 day odds.
  - `products/summary/solar-wind-speed.json` and `solar-wind-mag-field.json`: latest values,
    about 60 bytes each.
  - `json/goes/primary/xrays-6-hour.json`: a flare graph.
  - SUVI images (`images/animations/suvi/primary/195/latest.png`): a live ultraviolet Sun.
  - The 3-day forecast text.
  - The full 1-minute solar-wind files are several MB: poll them rarely and filter to the active
    spacecraft. Since June 2026 that is NOAA's SOLAR-1 (formerly SWFO-L1); NOAA support for ACE
    and DSCOVR ended on 30 Jun 2026 (Service Change Notice 26-66).

#### NASA DONKI (space-weather event log): **add, optional**

- **Provides:** the log kept by analysts at NASA's Community Coordinated Modeling Center:
  - coronal mass ejections, with arrival predictions;
  - flares;
  - particle events;
  - geomagnetic storms.
- **Use in teaching:** good for "what the Sun did this week". The CCMC itself says NOAA SWPC is
  the official source, and that its real-time output is "prototyping quality".
- **Updates:** within hours of events.
- **Access:**
  - Use `https://ccmc.gsfc.nasa.gov/DONKI/WS/get/CME?startDate=…`: no key, CORS `*`.
  - The old `kauai.ccmc.gsfc.nasa.gov` host refused connections on 5 Dec 2026, after the service
    moved on 30 Sep 2026.
- **Terms:**
  - The data are provided "as is", and an acknowledgement of the CCMC is requested
    ([CCMC publication policy](https://ccmc.gsfc.nasa.gov/publication-policy/)).
  - No redistribution terms are stated. Whether NASA's CC0 default for mission data (section
    2.8) covers these analyst entries is **unconfirmed**.
- **Risk: medium.** **Verdict: add if wanted,** labelled "research analysis". Leave alerts and
  forecasts to SWPC.

#### api.nasa.gov (key gateway): **avoid**

- **Provides:** a gateway that passes requests to DONKI, EPIC, NeoWs and other services, with a
  key.
- **Limits:**
  - A registered key allows 1,000 requests an hour.
  - The shared `DEMO_KEY` is documented at 30 an hour and 50 a day per address
    ([authentication](https://api.nasa.gov/assets/html/authentication.html)). Responses on
    5 Dec 2026 showed a limit of 10.
- **Problems for a static site:**
  - A key in its pages is public, and every visitor would share it.
  - No terms specific to the gateway were found (**unconfirmed**).
- **Verdict:** call the underlying services directly.

### 2.4 Deep space and small bodies

#### JPL Horizons (what Apsis uses now): **keep, at build time; ask JPL before charging**

- **Provides:** JPL's ephemeris service for planets, moons, small bodies and spacecraft. It is the
  reference system for solar-system positions.
- **Updates:** computed on request; orbit solutions are revised as data arrive.
- **Access:**
  - GET with JSON or text output, no key.
  - **No CORS,** so it can be called from the build only, as Apsis does.
  - No published rate limit; HTTP 503 means overload. The Horizons manual asks for a "prudent
    approach" to automation. Apsis's ~130 sequential requests every 6 hours fit that.
- **Terms:** **none published** for Horizons or the other JPL Solar System Dynamics (SSD) APIs.
  - The API documentation links only to JPL's privacy and image notices.
  - JPL's site notice says documents may be protected by copyright and that "Permission to
    reproduce may be required"
    ([JPL notices](https://www.jpl.nasa.gov/caltechjpl-privacy-policies-and-important-notices/);
    read during the research, but the page refused automated requests when re-checked, so this
    wording is **unconfirmed on re-check**).
  - JPL is run by Caltech for NASA. Its output is not automatically a US Government work.
- **Attribution:** "NASA/JPL Solar System Dynamics. Data retrieved on [date] from
  https://ssd.jpl.nasa.gov" (as requested on [SSD about](https://ssd.jpl.nasa.gov/about/)).
- **Risk: medium.** **Verdict: keep;** add the SSD citation; before charging, ask the SSD group to
  confirm in writing that cached output may be redistributed in a paid product.

#### JPL CNEOS close approaches and fireballs (what Apsis uses now): **keep**

- **`cad.api`:** close approaches of asteroids and comets, from JPL's Small-Body Database. It is
  the authoritative NASA source (38 approaches within 0.05 au in the next 60 days on 5 Dec 2026).
  Check `signature.version` on each build to catch format changes, as the documentation advises
  ([cad.api](https://ssd-api.jpl.nasa.gov/doc/cad.html)).
- **`fireball.api`:** bolides "derived from U.S. Government sensor detections".
  - Its data are "not provided in real-time": the newest event on 5 Dec 2026 was dated 4 Oct
    2026 ([CNEOS fireballs](https://cneos.jpl.nasa.gov/fireballs/)).
  - Label it "reported fireballs (delayed weeks to months)".
- **Access and terms:**
  - Both APIs are JSON with no key and **no CORS** (build only).
  - Terms as for Horizons: none published.
  - Credit "NASA/JPL CNEOS" plus the SSD citation.
- **Risk: medium.**

#### JPL Small-Body Database, Sentry and Scout: **add, at build time**

- **`sbdb.api`:** orbit and physical data for any asteroid or comet. It is the best source for
  comet and asteroid orbits if Apsis shows more of them.
- **`sentry.api`:** the impact-monitoring list. Its documentation warns that impact probabilities
  "can easily be inaccurate by a factor of a few".
- **`scout.api`:** near-real-time assessments of unconfirmed new objects. Show them only labelled
  "preliminary".
- **Access:** JSON, no key, no CORS.
- **Terms:** as Horizons.
- **Risk:** medium.

#### IAU Minor Planet Center: **avoid as a cached source**

- **Provides:** the IAU's clearing house for all asteroid and comet observations, designations and
  orbits. JPL's orbits are computed from its observations.
- **Access:**
  - On 5 Dec 2026 `www.minorplanetcenter.net` refused connections, so its element files and
    policy pages could not be read.
  - The newer API at `data.minorplanetcenter.net` needs a JSON body on a GET request, which a
    browser cannot send.
- **Terms:** **no current terms of use could be found.** Related documents point the other way:
  - The licence for the MPC database replica allows use "for your internal purposes"
    ([SBN replica](https://sbnmpc.astro.umd.edu/MPC_database/replication-info.shtml)).
  - An older, undated policy says catalogues "may not be redistributed"
    ([CBAT/MPC policy](https://tamkin3.eps.harvard.edu/CatalogueDistPolicy.html)). Whether it
    still applies is **unconfirmed**.
- **Risk: high.** **Verdict: avoid.** Get orbits from JPL's SBDB, credit the MPC as the source of
  the observations, and write to the MPC if its files are ever needed.

### 2.5 NASA DSN Now (what Apsis uses now): **keep, with a fallback; ask JPL before charging**

- **Provides:** the live state of every Deep Space Network antenna:
  - pointing;
  - activity;
  - the spacecraft it is talking to;
  - signal direction;
  - light time.

  It is the feed behind JPL's DSN Now page and is authoritative.
- **Updates:** every few seconds.
- **Access:** a static XML file (`eyes.nasa.gov/dsn/data/dsn.xml`), CORS `*`, no key, no
  documented limits. A companion `config.xml` maps the codes to names.
- **Terms:** **none published.**
  - The DSN Now page has no policy links.
  - It looks like an internal feed that happens to be open. Whether JPL intends third-party use is
    **unconfirmed**.
- **Attribution:** "Deep Space Network data: NASA/JPL-Caltech (DSN Now)".
- **Risk: medium** (no licence, no promise of stability).
- **Verdict: keep** for the free tool, with the last good copy shown when the feed fails. Ask JPL
  in writing before a paid edition.

### 2.6 Radio: SatNOGS: **keep, with a share-alike notice**

- **Provides:** transmitter records for about 2,800 satellites (SatNOGS DB) and reception reports
  from volunteer ground stations (SatNOGS Network), run by the Libre Space Foundation.
  Community-maintained; quality varies by record.
- **Updates:** continuous. Apsis reads it at build time every 6 hours (no CORS on either API).
  Rate limits are not documented (**unconfirmed**).
- **Terms:** data are "freely distributed under the Creative Commons Atribution-Share Alike v4.0
  license" ([SatNOGS DB about](https://db.satnogs.org/about/); the Network's home page says the
  same without a version).
- **What share-alike means for a paid edition:** selling is allowed, but Apsis's derived file
  (`public/data/radio.json`) is an adaptation and must itself stay under CC BY-SA 4.0, credited,
  with its changes marked; and the paid edition's terms or any technical lock must not stop a
  customer reusing *that file* under CC BY-SA. Keeping it a separate, labelled file keeps the
  obligation to that file. (That last point is an interpretation; see the legal note.)
- **Attribution:** "Radio data: SatNOGS DB / SatNOGS Network, Libre Space Foundation, CC BY-SA
  4.0. Modified by Apsis." Apsis already credits SatNOGS in About.
- **Risk: medium. Verdict: keep;** add the licence notice inside the published JSON.

### 2.7 Descriptions and photos: Wikipedia: **keep, with per-item attribution**

- **Provides:** article summaries and photos for a selected object. Good general reference;
  editable by anyone.
- **Access:** REST `page/summary` and the action API, both CORS `*`. New Wikimedia rate limits
  (8 Nov 2026, marked experimental): 200 requests a minute for browser requests that identify
  themselves, 10 a minute for unidentified clients
  ([rate limits](https://www.mediawiki.org/wiki/Wikimedia_APIs/Rate_limits)); browser code should
  send an `Api-User-Agent` header naming the tool.
- **Terms:** text is CC BY-SA 4.0 (or GFDL); attribution by "hyperlink (where possible) or URL"
  to the page; modified text must stay CC BY-SA; every image has its own licence; Wikimedia and
  third-party logos are trademarks ([Terms of Use](https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use)).
- **Attribution:** next to each extract, for example "From Wikipedia, '<article>', CC BY-SA 4.0",
  with links; each image's author and licence from its Commons page. Apsis already links each
  article; it does not yet show the licence or the image's credit.
- **Risk: medium** (share-alike text; image licences vary; operator logos are trademarks).
- **Verdict: keep;** show extracts unchanged with a licence line; in a paid edition show a photo
  only after checking its Commons licence; keep logos to identification, as Apsis does now.

### 2.8 Imagery and maps (live and streamed)

The static Earth textures are resolved separately (section 1). This section covers the imagery
Apsis streams or could stream.

#### NASA GIBS (what Apsis uses now): **keep; add a daily true-colour layer**

- **Provides:** NASA's Global Imagery Browse Services: over 1,000 Earth-observation layers by
  WMTS. Apsis streams `BlueMarble_ShadedRelief_Bathymetry` for close-ups.
- **Access:**
  - No key, CORS `*`, no published rate limit or service level.
  - Tiles report the layer and date actually served in the `Layer-Identifier-Actual` and
    `Layer-Time-Actual` headers, which Apsis can show as the image date.
- **Daily layers, checked in the capabilities documents of 5 Dec 2026:**
  - `VIIRS_NOAA20_CorrectedReflectance_TrueColor` and its NOAA-21 twin were current to
    5 Dec 2026, at 250 m.
    - They are daytime only. Today's date stays partly empty until processed, so request
      yesterday.
    - Near-real-time imagery arrives about 3–5 hours after the satellite passes.
  - **Avoid `VIIRS_SNPP_*`.** Suomi NPP observations ended on 2 Nov 2026, and its layers stop on
    that date.
  - **Avoid `MODIS_Terra_*`**, which lagged three days.
  - `VIIRS_NOAA20_DayNightBand_At_Sensor_Radiance` shows night lights and moonlit clouds.
  - The geostationary layers (GOES-East, GOES-West, Himawari; every 10 minutes) are **not
    global**. There is no Meteosat sector, so Europe, Africa and the Indian Ocean are missing.
- **Terms:**
  - NASA's science data licence makes NASA-mission data CC0 "Unless the data file is marked with
    a restrictive notice or license"
    ([NASA science data licence](https://science.data.nasa.gov/about/license)).
  - VIIRS on NOAA-20/21 and GOES are US Government data.
  - Himawari is Japan Meteorological Agency data; its terms are **unconfirmed**.
  - The Earthdata data-use policy page refused automated requests; its wording was seen only in
    search results (**unconfirmed**).
- **Attribution:**
  - The GIBS documentation asks for an acknowledgement beginning "We acknowledge the use of
    imagery provided by services from NASA's Global Imagery Browse Services (GIBS)".
  - Short credit on screen: "Imagery: NASA GIBS; VIIRS NOAA-20".
- **Risk: low** for NASA and NOAA layers; **medium** for Himawari.
- **Verdict: keep** Blue Marble as the base. **Add** the NOAA-20 true-colour layer (NOAA-21 as
  fallback) for "the Earth yesterday".

#### NOAA GMGSI global cloud mosaic: **add, at build time, for live clouds**

- **Provides:** NOAA's Global Mosaic of Geostationary Satellite Imagery: infrared, visible and
  water-vapour composites at about 8 km.
  - It is stitched from five satellites: GOES-East, GOES-West, two Meteosats and Himawari.
  - It is the only truly global cloud picture found; GIBS has no equivalent.
- **Updates:** hourly; files appeared about 33 minutes after the scan time.
- **Access:**
  - Public S3 bucket `noaa-gmgsi-pds`, CORS `*`, no key.
  - The files are NetCDF, so the build must convert them to an image.
  - Latitude coverage is about ±60–70°; NOAA's pages differ on the exact limit (**unconfirmed**).
- **Terms:**
  - "NOAA data disseminated through NODD are open to the public and can be used as desired"
    ([AWS registry](https://registry.opendata.aws/noaa-gmgsi/)).
  - NOAA requests attribution for unaltered data and forbids presenting altered data as NOAA's.
  - Whether EUMETSAT's and JMA's own terms still apply to their pixels inside NOAA's composite is
    **unconfirmed**.
- **Attribution:** "Clouds: NOAA GMGSI (GOES, Meteosat, Himawari), processed by Apsis".
- **Risk: low–medium.** **Verdict: add** as the live cloud layer. Check the EUMETSAT and JMA terms
  before a paid edition.

#### NASA Solar System Treks (what Apsis uses now): **keep; record each layer's origin**

- **Provides:** Moon, Mars, Mercury and other mosaics as WMTS tiles. They are run by NASA SSERVI
  and the JPL Trek team from mission data (for example the LRO WAC Moon mosaic).
- **Updates:** static. The tile tested was last changed in 2018.
- **Access:** CORS `*`, no key, no service level.
- **Terms:** **no Trek-specific terms were found.**
  - The API page footer reads only "© 2016 Trek."
  - Trek is JPL-run, so the JPL notice applies (section 2.4).
  - Some mosaics may blend non-NASA data, such as JAXA Kaguya or ESA/DLR HRSC. Per-layer origin
    is **unconfirmed**.
- **Attribution:** "NASA Solar System Treks", plus each layer's mission credit. Apsis already
  credits the mosaics in `IMAGE_CREDITS` (`src/space/imagery.ts`).
- **Risk: medium.** **Verdict: keep** for the free tool. For a paid edition, note each layer's
  mission source, and consider building self-hosted textures from the original NASA data
  archives. That removes both the run-time dependence and the doubt about origin.

#### NASA/JPL rover maps (what Apsis uses now): **keep**

- **Provides:** GeoJSON paths and waypoints for Perseverance and Curiosity
  (`mars.nasa.gov/mmgis-maps/…`). This is the data behind NASA's own "where is the rover" maps.
- **Updates and access:** updated after drives; CORS `*`. Curiosity's file was updated on 4 Dec
  2026, while Perseverance's had not changed since 28 Oct 2026.
- **Terms:** **none published.** The JPL notice applies.
- **Risk: medium**, because the path is undocumented and could move without notice.
- **Verdict: keep;** show the date of the last update, and keep the last good copy.

#### NASA and JPL media rules (apply to all NASA imagery)

- **NASA's guidelines** ([images and media](https://www.nasa.gov/nasa-brand-center/images-and-media/),
  updated 27 Oct 2026):
  - NASA content is "generally not subject to copyright in the United States", and NASA should
    be acknowledged as the source.
  - NASA "will not promote or endorse or appear to promote or endorse a commercial product".
  - NASA's insignia and logotype are not in the public domain.
  - Commercial use "on merchandise or products" goes through NASA's merchandise approvals.
    Whether a paid educational app counts is **unconfirmed**; ask NASA's Office of
    Communications.
- **JPL images** "may be used for any purpose without prior permission", credited "Courtesy
  NASA/JPL-Caltech." ([JPL image use policy](https://www.jpl.nasa.gov/jpl-image-use-policy)).
- **NASA's Scientific Visualization Studio:** "All of our content is in the public domain (unless
  otherwise noted)" ([SVS help](https://svs.gsfc.nasa.gov/help/)). The exceptions include
  licensed music and third-party data (section 3.2).
- **What this means for Apsis:**
  - Show NASA imagery factually, with credit.
  - Use no NASA, JPL, NOAA, NWS, ESA or ESO logos in the interface, the name or marketing.
  - Imply no endorsement.

### 2.9 Sky events and almanac data

#### IMO meteor shower calendar (the source of Apsis's shower table): **keep, with the exact credit**

- **Provides:** the International Meteor Organization's annual Meteor Shower Calendar and its
  Working List of Visual Meteor Showers:
  - activity dates;
  - peak;
  - radiant;
  - speed;
  - zenithal hourly rate.

  `src/space/showers.ts` holds a cut-down copy. The 2027 edition is already out
  ([cal2027.pdf](https://www.imo.net/files/meteor-shower/cal2027.pdf)).
- **Updates:** a new edition each autumn for the next year.
- **Access:** PDF only; no machine-readable list.
- **Terms:**
  - IMO is "happy for our data to be used widely … including in commercial apps and services",
    with a credit line, and with modified values identified as one's own
    ([using IMO data](https://www.imo.net/about/using-imo-data/)).
  - Contact IMO first before "reproducing the Meteor Shower Calendar or other IMO publications in
    full or in substantial part".
- **Attribution (required):** "Source: International Meteor Organization (IMO) – www.imo.net",
  linked, with the edition year.
- **Risk: low–medium.** Apsis's cut-down list is a selection, not the whole Working List.
- **Verdict: keep.** Add the credit line and edition year, update the table from the 2027
  calendar, and write to IMO if the whole list is ever shown.

#### IAU Meteor Data Center: **use only as a cross-check**

- **Provides:** the IAU's register of shower names and codes (113 established showers).
  - It is authoritative for names and codes, not for yearly rates.
  - Plain-text files at `ta3.sk`, no CORS.
- **Terms:** **none stated.** The page notes the list is maintained "on an unpaid voluntary
  basis".
- **Risk: medium.** **Verdict:** check Apsis's shower codes against it. Do not redistribute its
  files without asking.

#### US Naval Observatory astronomical API: **avoid as a live dependency**

- **Provides:** Sun and Moon rise, set and phases; seasons; eclipses; sidereal time.
- **Access:** CORS `*`, no key.
- **Terms:** its output is "considered public information and may be distributed or copied"
  ([USNO notice](https://aa.usno.navy.mil/about/PrivacyNotice)).
- **Reliability:**
  - A single government host, with past outages.
  - Its local-eclipse service is documented only to 2024. A 2027 request returned an error.
- **Verdict:** Apsis already computes these values itself. Use USNO only to check them.

### 2.10 Linking a dome to a second computer: the PeerJS public broker: **replace for a paid edition**

- **Provides:** WebRTC signalling for the dome link (`new Peer()` with default settings: the
  public `0.peerjs.com` broker, Google STUN, and PeerJS's own TURN relays with public shared
  credentials).
- **Terms:** the cloud page states no terms of service, no service level and no limits; it warns
  that IDs are shared and asks heavy users to "host your own PeerServer"
  ([PeerJS cloud](https://peerjs.com/server/cloud)). The server software (`peerjs-server`) and the
  client are MIT-licensed.
- **Risk: high** for a paid product (donation-run shared infrastructure, no guarantee, public
  relay credentials; school networks may block it).
- **Verdict:** acceptable for the free edition and the pilot; for a paid edition, run your own
  PeerServer (MIT; npm or Docker) and your own TURN relay, which means a small always-on server
  that Apsis does not have today.

### 2.11 Bundled map data: Natural Earth: **keep**

- **What it is:** coastlines, borders and country names, from Natural Earth via the `world-atlas`
  package.
- **Terms:** "All versions of Natural Earth raster + vector map data found on this website are in
  the public domain" ([terms of use](https://www.naturalearthdata.com/about/terms-of-use/)).
- **Risk: low.**

## 3. Sky accuracy

Apsis draws the sky behind its globe, and on the dome it fills the whole field of view. This
section has two parts:
- 3.1 checks what Apsis draws today against an authoritative catalogue;
- 3.2 compares the sources that could replace it.

### 3.1 Audit of the sky as it is now

**What was checked.** Every entry in `BRIGHT_STARS` (82) and every star of every figure in
`FIGURES` (177 entries, 27 figures) in `src/render/sky.ts`, as of commit `e110dba`; 190 distinct
stars in all. Each was matched to the nearest star in the Yale Bright Star Catalogue, 5th revised
edition (BSC5; Hoffleit & Warren 1991, CDS catalogue V/50, read from the HEASARC copy
`heasarc_bsc5p`, J2000 positions at epoch 2000). Each figure's lines were compared with two
published figure sets, both read from Stellarium's sky-culture data (`western_SnT`, the figures of
*Sky & Telescope*, which are also the figures on the IAU's own constellation charts; and
`western`, Stellarium's default figures, which most planetarium software resembles). Hipparcos
numbers in those files were turned into positions with the HYG v4.1 table. The scripts and the
full output are described in Appendix A. Reading a catalogue to check our own numbers raises no
licence question; using it in the app is covered in section 3.2.

**Thresholds** (as set for this study): a position more than 0.1° from BSC5, a magnitude more
than 0.2 from BSC5, a spectral class whose letter differs from BSC5's, or a line that joins
stars differently from the reference figures.

#### Stars: positions, magnitudes, colours

| Check | Result |
| --- | --- |
| Identity | All 190 stars are the stars their comments name. |
| Position | **None is off by more than 0.1°.** The largest difference from BSC5 is 0.002° (7″), Rigil Kentaurus. |
| Magnitude | **None is off by more than 0.22.** Eight entries differ from BSC5's value for one star by more than 0.2, but all eight are close double stars that the eye sees as one, and the table gives their combined light. Compared with the combined BSC5 light, six are within 0.17 and two are 0.22 brighter (below). |
| Spectral class | One clear error (Markab). Five more differ from BSC5 but agree with another catalogue or are composite or variable (below). |

Double stars (Apsis gives the combined light; BSC5 lists the components separately):

| Star | Apsis | BSC5 components | BSC5 combined | Difference | Verdict |
| --- | --- | --- | --- | --- | --- |
| Rigil Kentaurus (α Cen) | −0.27 | −0.01 + 1.33 | −0.29 | +0.02 | correct |
| Castor (α Gem) | 1.58 | 1.98 + 2.88 | 1.59 | −0.01 | correct |
| Acrux (α Cru) | 0.76 | 1.33 + 1.73 | 0.76 | 0.00 | correct |
| Alnitak (ζ Ori) | 1.77 | 2.05 + 4.21 | 1.91 | −0.14 | within threshold |
| Porrima (γ Vir) | 2.74 | 3.65 + 3.68 | 2.91 | −0.17 | within threshold |
| Mesarthim (γ Ari) | 3.88 | 4.75 + 4.83 | 4.04 | −0.16 | within threshold |
| Algieba (γ Leo) | 2.08 | 2.61 + 3.80 | 2.30 | −0.22 | just over; HYG (Hipparcos photometry) gives 2.01 for γ¹ alone, so Apsis's value follows newer photometry |
| Izar (ε Boo) | 2.37 | 2.70 + 5.12 | 2.59 | −0.22 | just over; HYG gives 2.35, so the same applies |

Spectral classes (the letter only sets the star's colour in Apsis):

| Star | Apsis | BSC5 | HYG (Hipparcos-era types) | Verdict |
| --- | --- | --- | --- | --- |
| Markab (α Peg) | A | B9 V | B9.5 III | **wrong: should be B** (a slightly bluer white) |
| Ain (ε Tau) | K | G9.5 III | K0 III | acceptable (on the G/K border) |
| Mekbuda (ζ Gem) | G | F7–G3 Ib (a Cepheid) | G3 Ib | acceptable |
| γ CrB | A | B9 IV + A3 V | A1 V | acceptable (composite) |
| Dabih (β Cap) | K | F8 V + A0 | A5:n | catalogues disagree; its colour index B−V = 0.79 is that of a yellow, G-type star |
| ω Cap | K | M0 III | K4 III | acceptable (K4/M0 border) |
| Nashira (γ Cap) | A | F0p | A7 III mp | acceptable (peculiar A/F star) |

#### Constellation figures

All 167 line segments were compared. **142 are lines of the IAU / Sky & Telescope figures.** Of the
other 25: 13 are lines of Stellarium's default figures instead; 11 are shortcuts that join two
stars directly where both reference figures pass through a fainter star (magnitude 3.2–4.5)
that Apsis does not draw; and **one, Castor–Pollux in Gemini, is in neither reference.** Eleven
lines that the IAU / S&T figures draw between two stars Apsis already shows are missing.

| Figure | Agrees with the IAU / S&T figure? | Differences |
| --- | --- | --- |
| Ursa Minor, Cassiopeia, Canis Minor, Crux, Corona Borealis, Aries | Yes, exactly | none |
| Ursa Major | Yes, but only the Big Dipper is drawn | the rest of the bear is not drawn; the label sits on the Dipper |
| Lyra, Sagittarius, Andromeda, Pegasus, Boötes, Hercules | Yes, every line drawn is an IAU / S&T line | fainter parts of the figure are not drawn |
| Taurus | Yes, apart from one shortcut | Aldebaran–γ Tau skips θ² Tau (3.40) |
| Capricornus | Yes, apart from one shortcut | ζ Cap–Deneb Algedi skips ε Cap (4.51) |
| Triangulum Australe | Yes, apart from one shortcut | β–γ TrA skips ε TrA (4.11) |
| Auriga | Mostly | Capella–Hassaleh skips η Aur / ζ Aur (S&T and Stellarium differ here) |
| Centaurus | Partly | three shortcuts: γ Cen (Muhlifain)–δ Cen skips σ Cen; ζ Cen–Menkent skips ν Cen; ζ–η Cen skips υ¹ and φ Cen; the γ–ζ Cen line both references draw is missing |
| Scorpius | Nearly | the tail's last stars are joined κ–Shaula–Lesath; S&T joins κ–Lesath–Shaula |
| Orion | No: follows Stellarium's figure | Saiph–Rigel joined (S&T leaves it open); Rigel–Mintaka direct (S&T goes through η Ori); the shoulders line Betelgeuse–Bellatrix is missing; shield and club not drawn |
| Cygnus | No: follows Stellarium's figure | the long axis runs Sadr–η Cyg–Albireo; S&T joins Sadr–Albireo directly |
| Leo | No: follows Stellarium's figure | Regulus–Chertan joined; S&T draws η Leo–Chertan and ε–η Leo instead |
| Canis Major | No: follows Stellarium's figure | Sirius–ο² CMa–Wezen; S&T joins Sirius–Wezen directly |
| Perseus | Mixed | Mirfak–Algol (Stellarium's); ε–ζ Per skips ξ Per (3.98); S&T's Algol–ε Per is missing |
| Aquila | Mixed | Altair–δ Aql (Stellarium's; S&T has Tarazed–δ); δ–θ Aql skips η Aql (3.87); S&T's ζ–λ Aql is missing |
| Virgo | Mixed | Porrima–Zaniah–Zavijava (S&T's) with Spica–Heze–δ Vir and Spica–Porrima (Stellarium's); S&T's Heze–Porrima is missing |
| Gemini | **No** | **Castor–Pollux, joined directly, is in neither reference** (the twins' heads are not joined in either); Castor–Mebsuta and Pollux–Wasat skip τ and υ Gem |

**Verdict on the figures.** The figures do depart from the standard, but only in part. No figure joins the wrong
*stars* in a way that would mislead (every star is correct and in its place), but the lines are
not one standard: 13 of the 27 figures draw only IAU / Sky & Telescope lines and three more
differ by a single shortcut, while the rest mix in Stellarium's style or take several shortcuts,
and Gemini has one line that no standard draws. A
planetarium audience comparing Apsis with the theatre's own system, or a student with the IAU
charts, will notice in Orion, Gemini, Leo and Canis Major.

#### The Milky Way

The band's orientation is **correct.** `galacticFrame()` builds its axes from the north galactic
pole at RA 192.859°, Dec +27.128° and the galactic centre at RA 266.405°, Dec −28.936° (J2000), which
agree with the IAU definition (192.8595°, +27.1283°; 266.4050°, −28.9362°) to better than
0.001°. The texture mapping in `bakeMilkyWay` was checked analytically and numerically against
three.js's sphere mapping: the IAU galactic centre lands at galactic (x, y, z) = (1.0000, 0.0000,
0.0000) and the pole at (0, 0, 1.0000); Deneb (galactic latitude +2°) at height 0.035 and
Polaris (+26.5°) at 0.446, as they should. The deep-sky objects painted on it (the Magellanic
Clouds, the Andromeda galaxy, the Orion and Carina nebulae, the Pleiades) are within 0.12° of
their positions in NASA's Extragalactic Database (NED).

What is *not* real is the band's structure: its width, brightness, star clouds and dark lanes
(the Great Rift is a smooth function, not the real dust) are procedural noise. It is right in
direction and wrong in detail.

#### Other findings that matter more than the figures

1. **Invented stars as bright as magnitude 2.6, in random places.** The 8,000 generated stars
   run from magnitude 2.6 to 6.6. From the formula in `createStars()`, about 55 of them are
   brighter than magnitude 3.0 and about 366 brighter than 4.0. The real sky has 170 stars
   brighter than 3.0 (BSC5), of which Apsis draws 116; and 513 brighter than 4.0, of which it
   draws 175. **So roughly two of every three stars brighter than magnitude 4 on the screen are
   invented**, and some sit inside or beside real constellations, where an audience would take
   them for real stars. This is the main reason the sky looks right to a casual eye and wrong to
   an astronomer.
2. **Twelve real stars brighter than magnitude 2.5 are missing,** for example γ² Velorum (1.78),
   δ Vel (1.96), Diphda (β Cet, 2.04), Eltanin (γ Dra, 2.23), Naos (ζ Pup, 2.25), Ankaa (α Phe,
   2.39) and Alderamin (α Cep, 2.44). Velorum and Puppis, prominent from the southern hemisphere,
   are almost empty of real stars.
3. **The stars are fixed at J2000, while the tracker's scene is "of date".** The tracker works in
   SGP4's frame (TEME, the equator and equinox of date), and the Earth turns by sidereal time
   within it; `render/eclipseShadow.ts` already precesses the Sun and Moon from J2000 to the
   date for this reason. The stars and the Milky Way are not precessed, so on 5 Dec 2026 they
   are drawn up to **0.38°** from their true directions relative to the Earth and the horizon
   (Spica 0.38°, Betelgeuse 0.36°, Sirius 0.29°, Polaris 0.15°). That is three-quarters of the
   Moon's width and grows by about 0.014° a year. The views beyond Earth orbit use the J2000
   frame, where these positions are right. Proper motion over the same 27 years moves even the
   fastest bright stars (α Cen, Arcturus) by less than 0.03°, which can be ignored at this scale.
4. **Colours come from a class letter, not from a measured colour.** Seven RGB values for seven
   letters cannot show the range from blue-white Rigel to orange Arcturus faithfully; a
   catalogue's B−V colour index gives each star its own colour.

### 3.2 Sources for an accurate sky

One point first. Nearly every accurate list of bright stars descends from one of two catalogues:
- ESA's Hipparcos catalogue (1997, re-reduced 2007);
- the Yale Bright Star Catalogue (1991).

Their licences decide what a paid edition can ship (section 5.2). The tables below give each
candidate's terms as its publisher states them.

#### 3.2.1 Star catalogue

| Candidate | What it is | Terms (primary source) | Risk (paid) | Verdict |
| --- | --- | --- | --- | --- |
| **Yale Bright Star Catalogue (BSC5)**, CDS V/50 | 9,110 objects to V ≈ 6.5; J2000 positions, B−V, spectral types; frozen since 1991 | no licence in the catalogue or its VizieR record; CDS's terms send users to "the User licence specific to each Dataset" ([CDS legals](https://cds.unistra.fr/legals/)) | high | avoid shipping; fine for checking |
| **BSC5 at NASA HEASARC** | the same, with 2014 position corrections | provided "solely for the purposes of scientific research"; HEASARC "does not control the licensing for commercial usage" and notes Yale may hold rights ([BSC5P](https://heasarc.gsfc.nasa.gov/W3Browse/star-catalog/bsc5p.html), note added 10 Nov 2026) | high | avoid shipping |
| **HYG v4.4** (astronexus) | 119,614 stars merged from Hipparcos, Yale and Gliese; V, B−V, proper motion, radial velocity, Bayer/Flamsteed, IAU names; 13.6 MB gzip; moved to Codeberg, v4.4 of 12 Jul 2026 | "Versions since v4.0 are licensed as above (CC-BY-SA 4.0)" ([HYG README](https://codeberg.org/astronexus/hyg)); this cannot clear Hipparcos's or Yale's own rights | medium | **replace** (recommended) |
| **Tycho-2** (ESA) | 2.5 million stars to V ≈ 11 | "License: CC-BY-NC-3.0 IGO" (CDS I/259 ReadMe); ESA archive data are "distributed under the CC BY-NC 3.0 IGO licence" ([ESDC terms](https://www.cosmos.esa.int/web/esdc/terms-and-conditions)) | high | avoid (not needed for a naked-eye sky) |
| **Hipparcos** (ESA 1997; re-reduction 2007) | 118,218 stars; the reference bright-star astrometry; ~25,700 stars to V 7.5 | ESA: "distributed under the CC BY-NC 3.0 IGO licence", "Credit: ESA" ([Hipparcos catalogues](https://www.cosmos.esa.int/web/hipparcos/catalogues)); CDS I/239 now says the same; the 2007 re-reduction (CDS I/311) states no licence (**unconfirmed** whether ESA's terms cover it) | high | avoid as a direct source |
| **Gaia DR3 / DR4** (ESA; DR4 released 2 Dec 2026) | over 1.8 billion sources; poor for the brightest stars (G ≲ 3); huge | "Gaia data are distributed under the CC BY-NC 3.0 IGO license" ([Gaia licence](https://www.cosmos.esa.int/web/gaia-users/license)) | high | avoid |
| **UCAC4** (US Naval Observatory) | 113 million stars, mostly fainter than mag 8; bright end filled from Hipparcos/Tycho | "The UCAC4 comes free of charge"; no licence stated (CDS I/322A ReadMe); public-domain status **unconfirmed** | medium | avoid (adds nothing to a naked-eye sky) |
| **SAO Star Catalog** (1966) | 259,000 stars; astrometrically obsolete | none stated (**unconfirmed**) | medium | avoid |
| **NASA SVS Deep Star Maps 2020** | rendered star images (not a list) from Hipparcos, Tycho-2 and Gaia DR2; equirectangular, 4k–64k, half-float EXR | "All of our content is in the public domain (unless otherwise noted)" ([SVS help](https://svs.gsfc.nasa.gov/help/)); the item credits "Gaia DR2: ESA/Gaia/DPAC" ([SVS 4851](https://svs.gsfc.nasa.gov/4851)); ESA licenses that data non-commercial | medium–high | avoid as a star source (Apsis needs a list it can move) |

Two notes on the table:
- **data.gov is not reliable on these licences.** It tags ESA's Hipparcos catalogue and others as
  "government works", which is wrong for ESA data.
- **The CDS outage.** The VizieR "rules of usage" pages were offline during the research, so any
  per-catalogue wording there is **unconfirmed**.

**Recommendation: HYG v4.4.** It is the only curated bright-star set with an explicit licence that
allows commercial use. It carries:
- Hipparcos 2007 positions;
- B−V colours;
- proper motions;
- Bayer and Flamsteed letters;
- the IAU's official star names.

It is right for the free tool and the pilot now. For a paid edition, ESA's permission for the
Hipparcos content comes first (blocker 1).

**How it would be loaded:**

1. **Fetch at build time.** The build fetches a pinned `hyg_v44.csv.gz` once and records its
   checksum. Codeberg sends no CORS header, so browsers never fetch it.
2. **Filter:**
   - Keep stars to V ≤ 7.5: about 25,700, enough for a dome and a little beyond the naked eye.
   - Optionally go to V ≤ 8.0 (about 41,400) for zoomed views.
   - Keep every named star and every star a constellation line uses.
   - Drop the Sun.
3. **Pack a binary file of 32 bytes per star:**
   - unit vector (3 × float32);
   - proper motion as a velocity on the sky (3 × float32);
   - V × 1000 (uint16);
   - B−V × 1000 (int16);
   - Hipparcos number (int32).

   That is about 0.8 MB raw at V ≤ 7.5, and an estimated 0.5–0.7 MB compressed. Ship a small JSON
   file of names beside it, and the CC BY-SA 4.0 notice.
4. **At run time:**
   - Move each star by its proper motion for the years since J2000: p = normalise(p₀ + Δt·v).
     Do it once when the date changes, or in the vertex shader. Over 27 years this is under 0.03°
     even for the fastest bright stars, but it matters for a time slider spanning centuries.
   - In the tracker scene, which works in the equator and equinox of date, apply one precession
     matrix from J2000 to the date. This is the IAU 1976 model that `space/ephem.ts` already has;
     it is good for centuries. Beyond a few thousand years, use the Vondrák (2011) long-term
     model.
   - In the J2000 views beyond Earth orbit, use no matrix.
   - Nutation (about 0.005°) and aberration (about 0.006°) are smaller than one pixel of a 4k dome
     image (about 0.044°) and can be left out. Refraction near the horizon (about 0.5°) matters
     only if a horizon is drawn.
   - Colour comes from B−V. Convert it to a colour temperature (for example, with the Ballesteros
     formula), then to sRGB, at build time.
5. **What it replaces:** the 82 hand-entered stars and all 8,000 generated ones. The faint glow
   they stood in for comes from the Milky Way image below.

#### 3.2.2 Milky Way image

| Candidate | Projection and frame | Resolution | Dynamic range | Terms (primary source) | Risk (paid) | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| **ESA Gaia EDR3 "colour of the sky"** (2020) | equirectangular, galactic (centre in the middle); made for full domes | 2000 × 1000 to **16000 × 8000** (236 MB PNG; 81″ per pixel) | 8-bit RGB (4k checked; 16k bit depth **unconfirmed**) | "Copyright: ESA/Gaia/DPAC; CC BY-SA 3.0 IGO. Acknowledgement: A. Moitinho" ([sci.esa.int page](https://sci.esa.int/web/gaia/-/the-colour-of-the-sky-from-gaia-s-early-data-release-3-equirectangular-projection)); derivatives "must be distributed under the same licence terms" ([ESA CC BY-SA 3.0 IGO](https://www.esa.int/Services/Creative_Commons_Attribution-ShareAlike_3.0_IGO_CC_BY-SA_3.0_IGO_Licence)) | low | **replace** (recommended) |
| **ESO Milky Way panorama** (S. Brunier, eso0932a, 2009) | 2:1 full sky in galactic orientation (exact projection **unconfirmed**) | 6000 × 3000 public; the 800-megapixel original is withheld | 8-bit photograph, not calibrated; contains stars and two planets | "licensed under a Creative Commons Attribution 4.0 International License"; credit "ESO/S. Brunier", visible and unaltered ([ESO copyright](https://www.eso.org/public/outreach/copyright/)) | low | keep as fallback |
| **NASA SVS Deep Star Maps, "milkyway" layer** | equirectangular, J2000 equatorial or galactic | 4k–64k | **half-float linear HDR**, bright stars already removed | as for the SVS star maps above: NASA public domain, but built mainly from ESA Gaia DR2 data | medium–high | avoid until ESA confirms; then the best technical fit |
| **Mellinger Milky Way Panorama 2.0** (2009) | galactic; Hammer-Aitoff and Mercator previews | 36,000 × 18,000 | 18-bit FITS, calibrated, airglow removed | "All rights reserved"; commercial and educational use "will require payment of a license fee" ([licences](https://www.milkywaysky.com/licenses.html)) | high | avoid unless licensed |
| **COBE DIRBE** (NASA) | infrared, galactic | coarse (about 0.7°, **unconfirmed**) | science FITS | NASA content "generally not subject to copyright in the United States" | low | avoid for the visible sky (possible infrared lesson) |
| **WMAP** (NASA) | microwave, galactic Mollweide | coarse | science maps | as COBE; credit "NASA / WMAP Science Team" | low | avoid for the visible sky |
| **Planck** (ESA) | microwave, galactic | HEALPix | science maps | data CC BY-NC 3.0 IGO ([ESDC terms](https://www.cosmos.esa.int/web/esdc/terms-and-conditions)); images vary, some "ESA Standard Licence" only | medium–high | avoid |

**Recommendation: the ESA Gaia EDR3 colour map.**
- It is measured data rather than a painting, and astrometrically exact.
- It is licensed for commercial use by ESA, which owns both the data and the image. The image's
  CC BY-SA licence, not the data's non-commercial one, governs this image.
- It is already equirectangular and made with domes in mind.
- It lacks the very brightest stars and the glowing nebulae, which the catalogue and a few
  overlays supply.

**How it would be loaded:**

1. Download the 16k PNG once, outside the repository, and record its checksum.
2. At build time, reproject it from galactic to J2000 equatorial coordinates. Use the standard
   rotation already in `galacticFrame()`.
3. Remove every star the catalogue will draw by filling a pixel or two with the local median, so
   that no star is drawn twice.
4. Convert to linear light, and set its brightness against the catalogue's magnitude scale.
5. Write two sizes:
   - 8192 × 4096 for the dome (0.044° per pixel, about a dome pixel);
   - 4096 × 2048 for the web.

   Compress them (KTX2, AVIF or WebP): an estimated 8–15 MB and 2–4 MB.
6. At run time, map it on the inside of a sphere in the stars' frame, with the same precession
   matrix. The 8-bit source is enough for a background glow.

**Obligations:**
- Credit "ESA/Gaia/DPAC; CC BY-SA 3.0 IGO. Acknowledgement: A. Moitinho", with a link to the
  licence.
- State the changes (reprojected, stars removed, resampled).
- Keep the texture as its own file under CC BY-SA 3.0 IGO.
- Show no ESA logo, and imply no endorsement.
- Whether CC BY-SA 3.0 IGO is compatible with CC BY-SA 4.0 is **unconfirmed**. A separate file
  avoids the question.

#### 3.2.3 Constellation lines, boundaries and names

| Candidate | What it gives | Terms (primary source) | Risk (paid) | Verdict |
| --- | --- | --- | --- | --- |
| **Stellarium "Modern (IAU)"** (`modern_iau`, Stellarium v26.3, 28 Sep 2026) | all 88 IAU / *Sky & Telescope* stick figures as 756 Hipparcos-numbered lines, plus the IAU boundaries at their defining epoch (B1875); 135 KB JSON | "CC BY-SA 4.0" ([description.md](https://github.com/Stellarium/stellarium/blob/v26.3/skycultures/modern_iau/description.md)); boundary vertices taken from a third-party file whose licence is **unconfirmed** | low | **replace** (recommended) |
| **Stellarium `modern_st` / `western_SnT`** | the same lines (756 of 757 agree), built from *Sky & Telescope*'s own file; no lines for Mensa and Microscopium | "CC BY-SA 2.0" | low–medium | avoid (same lines, older licence) |
| **Stellarium `modern` / `western`** | Stellarium's own figures (695 lines, 426 shared with the IAU set) | CC BY-SA 4.0 | low | avoid (not the IAU figures) |
| **IAU / *Sky & Telescope* charts** | the 88 official charts as images, not data | "The images are released under the Creative Commons Attribution 4.0 International license" (archived [IAU page, 8 Jan 2025](https://web.archive.org/web/20250108164011/https://www.iau.org/public/themes/constellations/); the live page is missing) | low | add as the reference and the licence basis of the figures |
| **IAU boundaries, CDS VI/49** (Davenhall & Leggett 1989) | 1,565 boundary vertices at B1875, plus a version interpolated to J2000 | no licence stated; the boundaries are the IAU's 1930 standard (**unconfirmed** whether any claim remains) | low | add as the cross-check for the boundaries |
| **d3-celestial** data | GeoJSON lines, boundaries, stars, Milky Way outline | code BSD-3; the data inherit mixed upstream terms (stars from Hipparcos; Milky Way outline of unknown licence) | medium | avoid |
| **IAU Working Group on Star Names** | the official proper names (Betelgeuse, Polaris …) | names are "free to use and not subject to copyright or intellectual property licensing" ([WGSN list](https://exopla.net/star-names/modern-iau-star-names/)); whether this site is the IAU's designated host is **unconfirmed** | low | add |

**Recommendation: Stellarium `modern_iau`, checked against CDS VI/49, with WGSN names.** A single
file gives both the standard figures and the official boundaries. The figures go back to the
IAU's own CC BY 4.0 charts. Because the lines are tied to Hipparcos numbers, they move with the
stars automatically.

**How it would be loaded:**

1. Fetch the pinned `index.json` (135 KB) at build time.
2. Write the 756 lines as pairs of star indices, about 6 KB. Check that every star they use is in
   the star file, and add any that fall below the magnitude limit.
3. Prepare the boundaries:
   - Take the B1875 edges and add points every 0.5° or less along each edge. The edges are arcs of
     constant RA or Dec, not great circles, so they must be filled in before transforming.
   - Transform them to J2000.
   - Compare the result with VI/49's J2000 version.
   - Output: an estimated 100–200 KB.
4. At run time, draw lines between the stars' current positions. The boundaries use the same
   precession matrix as the stars. Over thousands of years they tilt against the stars, because
   they are fixed to the 1875 sky, which is itself a good teaching point.
5. Names: take them from HYG's `proper` column, which carries the WGSN names, and refresh them
   from the WGSN list.

**Obligations:**
- CC BY-SA 4.0 notice for the lines-and-boundaries file, crediting "Stellarium's team" and "IAU
  and Sky & Telescope magazine".
- A credit "IAU Working Group on Star Names" is courteous, though not required.

#### 3.2.4 What the three recommendations fix

| Problem found in 3.1 | Fixed by |
| --- | --- |
| Two of three stars brighter than mag 4 on screen are invented | real catalogue (3.2.1) and the Gaia glow (3.2.2) replace the generated stars |
| Twelve stars brighter than mag 2.5 missing | catalogue complete to V 7.5 |
| Stars up to 0.38° off in the tracker scene | one precession matrix to the date shown |
| Colours from a class letter | each star's own B−V |
| Mixed figure styles; Castor–Pollux | the 88 IAU figures, tied to the stars |
| Procedural Milky Way structure | measured Gaia map |
| Only 27 figures, no boundaries | 88 figures and the official boundaries |

## 4. New sources worth adding

Thirty-eight candidates were checked. The ones below are accurate, come from the body that
produces the data, and allow commercial use and cached copies. Most send no CORS header, so the
hourly build would download them and publish a copy, as it already does for JPL and SatNOGS.

### 4.1 Recommended additions

| Rank | Source | What it adds to a lesson or a dome show | Terms (primary source) | Access | Risk |
| --- | --- | --- | --- | --- | --- |
| 1 | **NASA DSCOVR EPIC**: the whole sunlit Earth from L1, about a dozen frames a day | "The Earth as it looked two days ago from 1.5 million km", real clouds and seasons, matched to Apsis's own Sun–Earth geometry | "freely available for re-production or re-use, including commercial purposes"; credit the NASA EPIC Team ([about](https://epic.gsfc.nasa.gov/about)) | API has CORS `*`; image files do not (cache); about 3 days behind | low |
| 2 | **Live Sun: NOAA GOES SUVI and NASA SDO** | A live ultraviolet Sun on the dome; compare wavelengths; link sunspots to the aurora forecast | SDO: "not copyrighted unless explicitly noted"; credit "Courtesy of NASA/SDO and the AIA, EVE, and HMI science teams" ([SDO rules](https://sdo.gsfc.nasa.gov/data/rules.php)). SUVI: US federal work, no explicit statement (**unconfirmed**) | SUVI CORS `*`, several images a minute; SDO no CORS (cache) | low |
| 3 | **USGS Gazetteer of Planetary Nomenclature** (the IAU's register of feature names) | Labels for Tycho, Copernicus, Olympus Mons on the Moon and Mars | USGS data are "in the U.S. Public Domain" ([USGS policy](https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits)) | shapefile and KML per body; cache | low |
| 4 | **NASA SVS Moon Phase and Libration** (Dial-A-Moon) | An exact, libration-correct Moon for phase lessons | "All of our content is in the public domain (unless otherwise noted)" ([SVS help](https://svs.gsfc.nasa.gov/help/)) | hourly data for the current year; CORS locked to another site, so cache | low |
| 5 | **NASA GSFC eclipse predictions** (Fred Espenak), including the Five Millennium Canon | "The next total eclipse visible from here"; Saros cycles | "Permission is freely granted to reproduce this data when accompanied by an acknowledgment" ([catalogue page](https://eclipse.gsfc.nasa.gov/SEcat5/SE2001-2100.html)); credit "Eclipse Predictions by Fred Espenak, NASA's GSFC" | static text files; cache | low |
| 6 | **Image galleries under CC BY 4.0: ESA/Webb, ESA/Hubble, ESO, NOIRLab** | A rotating "latest from Webb / Hubble / the VLT / Rubin" panel or dome slide | CC BY 4.0 with each image's credit unaltered; logos excluded; no implied endorsement ([ESA/Webb](https://esawebb.org/copyright/), [ESA/Hubble](https://esahubble.org/copyright/), [ESO](https://www.eso.org/public/copyright/), [NOIRLab](https://noirlab.edu/public/copyright/)) | RSS feeds and CDNs with CORS `*` | low |
| 7 | **GWOSC gravitational-wave event catalogue** | Every black-hole and neutron-star merger detected so far, on the sky, with masses and distances | CC BY 4.0 ([acknowledgement](https://gwosc.org/acknowledgement/)) | JSON API, CORS `*` | low |
| 8 | **Global Meteor Network** | Last night's real meteors and their radiants, next to Apsis's shower calendar | "The data are released under the CC BY 4.0 license" ([GMN data](https://globalmeteornetwork.org/data/)) | CSV, CORS `*`, updated every 6 hours | low |
| 9 | **Earth orientation (USNO `finals2000A`) and the IERS leap-second file** | Exact Earth rotation (UT1−UTC up to 0.9 s, polar motion), which matters for a dome's horizon and for ground tracks | leap-second file: "This file is in the public domain" (file header, [IANA copy](https://data.iana.org/time-zones/tzdb/leap-seconds.list)); USNO file: US federal work, no explicit statement (**unconfirmed**) | small text files; cache daily | low |
| 10 | **NASA EONET** (natural events) | Storms, wildfires and eruptions pinned on the globe, tying satellites to the Earth they watch | NASA metadata, "for visualization and general information purposes only" ([EONET](https://eonet.gsfc.nasa.gov/what-is-eonet)) | JSON, CORS `*` | low |
| 11 | **Space-Track decay and TIP re-entry predictions** | A falling rocket stage's predicted re-entry window and track, shrinking as the day nears | "Satellite Decay and Reentry Data" are basic SSA data under the blanket approval with citation; whether TIP messages count is **unconfirmed** ([documentation](https://www.space-track.org/documentation)) | account; build only | medium |
| 12 | **NASA Exoplanet Archive** | Known planets around the real stars in Apsis's sky | acknowledgement required ([acknowledgement](https://exoplanetarchive.ipac.caltech.edu/docs/acknowledge.html)); no explicit licence (**unconfirmed**) | TAP query; snapshot at build | low–medium |
| 13 | **GFZ Kp index since 1932** (the official Kp producer) | Ninety years of geomagnetic storms, the May 2024 storm in context | file header "LICENSE: CC BY 4.0" ([nowcast file](https://kp.gfz.de/app/files/Kp_ap_nowcast.txt)); use the Kp-only files, because the combined files include SILSO sunspot numbers, which are non-commercial | text and JSON; cache | low |

NASA's Black Marble night-lights image was also found suitable (public domain). The separate
Earth-texture work already uses it, so it is not listed here. The live sources in sections 2.3 and 2.8 (SWPC
extras, GIBS daily imagery, GMGSI clouds) complete this list.

Later: JPL's DE440 ephemeris (commercial use allowed; a trimmed copy must be renamed and
relabelled under NAIF's rules ([NAIF rules](https://naif.jpl.nasa.gov/naif/rules.html)); Apsis's own
series are already within 1″ for the planets, so this is for a "how accurate is our sky?" lesson
or exact eclipse timing); curated NASA, STScI and JPL images with a per-image credit check (NASA
material is generally not copyrighted, but some images belong to others); live
gravitational-wave alerts (no licence found); Helioviewer (no terms published; CORS limited to
its own site).

### 4.2 Sources to avoid in a paid edition

| Source | Why |
| --- | --- |
| COBS comet observations | CC BY-NC-SA 4.0 ([data policy](https://cobs.si/help/data_policy/)) |
| World Atlas of Artificial Night Sky Brightness (Falchi et al. 2016) | CC BY-NC 4.0 (DataCite record for DOI 10.5880/GFZ.1.4.2016.001) |
| SILSO sunspot numbers | "Data policy: CC BY-NC" ([SILSO](https://www.sidc.be/SILSO/datafiles)); whether the sunspot numbers NOAA republishes are SILSO's is **unconfirmed** |
| AAVSO VSX | "personal, non-commercial use only", no mirroring ([VSX copyright](https://vsx.aavso.org/index.php?view=about.copyright)) |
| Aerospace Corporation re-entry database | no copying, no automated access ([terms](https://aerospace.org/copyright-and-terms-of-use)) |
| ESA-hosted images (including SOHO images as ESA hosts them, and the Space Environment Report charts) | ESA's standard licence: images "shall not be used for a commercial purpose" without written authorisation ([ESA terms](https://www.esa.int/terms-and-conditions/terms-and-conditions-for-images-and-videos)); some ESA images are CC BY-SA 3.0 IGO instead (share-alike). SOHO's own page encourages non-commercial use and is silent on commercial use. |
| NASA APOD as an automatic feed | "Neither NASA nor APOD can grant permission to use copyrighted images" ([about APOD](https://science.nasa.gov/apod/apod-about/)); many images belong to their photographers |
| ESA re-entry portal, Transient Name Server | login walls and no published terms (**unconfirmed**) |

## 5. Recommendations and the paid edition

### 5.1 The top 10, with what each needs

| # | Recommendation | Section | Licence of what is added | Work involved |
| --- | --- | --- | --- | --- |
| 1 | Real stars from HYG v4.4 to V ≈ 7.5; B−V colours; precession to the date shown | 3.2.1 | CC BY-SA 4.0 (upstream: blocker 1) | build step and a star shader; replaces `createStars()` and `BRIGHT_STARS` |
| 2 | IAU figures and boundaries from Stellarium `modern_iau`; WGSN names | 3.2.3 | CC BY-SA 4.0; names free | build step; replaces `FIGURES` |
| 3 | Gaia EDR3 Milky Way, reprojected, catalogue stars removed (ESO as fallback) | 3.2.2 | CC BY-SA 3.0 IGO | one-off image processing; replaces `bakeMilkyWay` |
| 4 | Serve CelesTrak and Launch Library 2 data from the hourly build, not from visitors' browsers; CelesTrak as compressed CSV | 2.1, 2.2 | unchanged | small changes to the fetch scripts and two browser modules |
| 5 | Launch Library 2.3.0; show a photo only when its licence allows | 2.2 | per photo | small |
| 6 | "Data sources and credits" page, with "as of" times and changes | 5.4 | n/a | small; needed before any paid edition |
| 7 | "The Earth today": GIBS NOAA-20 daily true colour, NOAA GMGSI hourly clouds, optionally DSCOVR EPIC | 2.8, 4.1 | NASA/NOAA open; EPIC allows commercial reuse | medium (GMGSI needs a NetCDF conversion in the build) |
| 8 | Live Sun and space weather: SWPC scales, solar wind, X-ray, SUVI; NASA SDO | 2.3, 4.1 | public domain | small to medium |
| 9 | GCAT satellite facts (mass, size, owner, maker) | 2.1 | CC BY 4.0 | small build step |
| 10 | Before charging: written permissions (5.3); own PeerJS server and TURN relay | 2.10, 5.3 | n/a | letters; one small always-on server |

### 5.2 Blockers for a paid edition

These must be cleared before Apsis is sold.

| # | Blocker | Affects | What clears it |
| --- | --- | --- | --- |
| 1 | **Accurate bright-star data has non-commercial or unclear upstream rights.** Hipparcos and Tycho are CC BY-NC 3.0 IGO (ESA). NASA's archive offers the Yale catalogue only for "scientific research" and notes Yale may hold rights. HYG's CC BY-SA cannot grant what its sources did not. | recommendation 1 (and any other accurate star file) | Ask ESA at data.licences@esa.int (the address ESA's archive terms give) for authorisation to ship a Hipparcos-derived star file in a paid product. Ask counsel whether factual values (positions, magnitudes) are protectable where the product is sold. Until then, the free tool and the pilot can use HYG. |
| 2 | **Gaia-derived data products are non-commercial.** This covers NASA's Deep Star Maps (star and Milky Way layers), the AT-HYG and "HYGLike" star sets, and any processing of Gaia data by Apsis. | only if those are chosen | Use ESA's own Gaia image (CC BY-SA), as recommended, or obtain ESA's authorisation. |
| 3 | **Launch photos carry their own licences.** On 5 Dec 2026 the photo on the first upcoming launch was CC BY-NC 2.0. Apsis shows it today and, on API 2.2.0, cannot see the licence. | launch panel | Move to 2.3.0 and filter on the photo's licence field (recommendation 5). |
| 4 | **JPL-hosted data has no published licence.** JPL's notice says permission to reproduce "may be required". | Horizons, CNEOS APIs, DSN Now, Solar System Treks, rover maps | Written confirmation from the JPL teams (5.3), or counsel's view that the data are free to redistribute. For Treks, building textures from the original NASA archives also removes the question. |
| 5 | **The public PeerJS broker** has no terms, no service guarantee and shared relay credentials. | dome link | Run Apsis's own PeerServer (MIT-licensed) and TURN relay. |
| 6 | **Classroom rate limits.** One school address: CelesTrak refuses a second download (HTTP 403) and blocks after repeated errors; Launch Library 2 allows 15 calls an hour. | element download, launch list | Recommendation 4. |

**Conditions to meet** (none is a blocker, but each must be done):
- **Share-alike files.** Keep each of these as a separate, clearly labelled data file under its
  own licence, with a list of changes:
  - SatNOGS radio data;
  - Wikipedia text;
  - the HYG star file;
  - the `modern_iau` lines;
  - the Gaia texture.

  The paid edition's terms, or any technical lock, must not stop a customer reusing those files
  under their licences. Share-alike reaches the data files, not Apsis's code. That is an
  interpretation; confirm it with counsel.
- **Visible credits.** ESO and ESA require credits a viewer can see, on the dome too. The IMO
  requires its credit line. A credits screen covers all of these (5.4).
- **No logos and no implied endorsement.** This applies to NASA, JPL, NOAA, NWS, ESA, ESO and
  Wikimedia. "CelesTrak" is a registered mark. Whether NASA's merchandise approval applies to a
  paid educational app is **unconfirmed**: ask NASA's Office of Communications.
- **Third-party data inside government feeds:**
  - F10.7 (NRC Canada);
  - Meteosat (EUMETSAT) and Himawari (JMA) pixels in GMGSI and GIBS;
  - possibly non-NASA data in some Trek mosaics.

  Check these originators' terms before selling.
- **"As of" times and fallbacks.** No source offers a service level, and several changed in 2026:
  - SWPC formats changed;
  - Suomi NPP stopped;
  - the DONKI host moved;
  - the MPC went offline;
  - the r/SpaceX API was archived.

  Keep the last good copy of every feed and show its time.

**Sources to avoid in a paid edition, whatever happens:**
- Minor Planet Center files (2.4);
- Mellinger's panorama, unless licensed;
- ESA images under the "ESA Standard Licence";
- COBS, the night-sky brightness atlas, SILSO, AAVSO VSX and the Aerospace Corporation database
  (4.2);
- RocketLaunch.live and DISCOSweb until their terms are confirmed.

### 5.3 Written permissions to request before charging

| Whom | What to ask | Why |
| --- | --- | --- |
| ESA (data.licences@esa.int) | Authorisation to redistribute a Hipparcos-derived star file (via HYG) in a paid teaching product; optionally, to use NASA's Gaia-based Deep Star Maps | Hipparcos and Gaia are CC BY-NC 3.0 IGO |
| JPL Solar System Dynamics group | That cached Horizons and CNEOS API output may be redistributed in a paid product | no published licence |
| JPL DSN Now / Eyes team | The same, for the DSN Now feed | no published terms |
| JPL Solar System Treks team | The same, for streamed tiles, and each layer's original source | no Trek terms; possible third-party layers |
| The Space Devs | Commercial use of Launch Library 2 data, and whether a paid key is needed for the build's volume | informal terms; commercial use not named |
| CelesTrak | A short written note that a paid product may redistribute its GP and SATCAT data | no licence; operational policy only |
| NASA Office of Communications | Whether the merchandise and product rules apply to a paid app showing NASA imagery | **unconfirmed** in NASA's guidelines |
| IMO | Only if the whole Working List is ever shown | "substantial part" clause |
| EUMETSAT and JMA | Only if GMGSI or Himawari imagery goes into the paid edition | **unconfirmed** upstream terms |

Contact addresses other than ESA's were not researched. Use the contact route each body publishes.

### 5.4 Credits page: lines to show

| Source | Credit line | Licence |
| --- | --- | --- |
| CelesTrak / Space-Track | Orbital elements: CelesTrak (celestrak.org), from USSPACECOM data via Space-Track.org | US basic SSA data, redistribution approved with citation |
| GCAT (if added) | Data from GCAT (J. McDowell, planet4589.org/space/gcat), release number | CC BY 4.0 |
| Launch Library 2 | Launch data: Launch Library 2 by The Space Devs; each photo with its own credit and licence | TSD terms; photos vary |
| People in space | Crew list: corquaid/international-space-station-APIs (MIT); portraits per Wikimedia Commons | MIT; images vary |
| NOAA SWPC | Space weather data: NOAA Space Weather Prediction Center; 10.7 cm flux: NRC Canada via NOAA SWPC | public domain (NWS); F10.7 **unconfirmed** |
| NASA DONKI (if added) | Space weather event data: NASA CCMC DONKI | acknowledgement requested |
| JPL Horizons and CNEOS | NASA/JPL Solar System Dynamics, data retrieved on [date] from ssd.jpl.nasa.gov; close approaches and fireballs: NASA/JPL CNEOS | none published |
| DSN Now | Deep Space Network data: NASA/JPL-Caltech (DSN Now) | none published |
| SatNOGS | Radio data: SatNOGS DB / SatNOGS Network, Libre Space Foundation, CC BY-SA 4.0, modified by Apsis | CC BY-SA 4.0 |
| Wikipedia | From Wikipedia, "[article]", CC BY-SA 4.0, linked; each image per its Commons page | CC BY-SA 4.0; images vary |
| NASA GIBS | Imagery: NASA GIBS; plus the GIBS acknowledgement in the documentation | NASA open data |
| NOAA GMGSI (if added) | Clouds: NOAA GMGSI (GOES, Meteosat, Himawari), processed by Apsis | NOAA open data |
| Solar System Treks and mosaics | NASA Solar System Treks; each layer's mission credit (already in `IMAGE_CREDITS`) | none published |
| Rover maps | Rover traverse: NASA/JPL-Caltech | none published |
| IMO | Source: International Meteor Organization (IMO) – www.imo.net, [edition year] | commercial use allowed with credit |
| Natural Earth | Made with Natural Earth | public domain (credit optional) |
| Stars (if added) | HYG Database v4.4, astronexus (codeberg.org/astronexus/hyg), CC BY-SA 4.0, subset and reformatted by Apsis; Hipparcos: Credit: ESA | CC BY-SA 4.0 |
| Constellations (if added) | Constellation lines and boundaries: Stellarium sky culture "Modern (IAU)", Stellarium's team, CC BY-SA 4.0; figures by the IAU and *Sky & Telescope* magazine | CC BY-SA 4.0 |
| Star names (if added) | Star names: IAU Working Group on Star Names | free of copyright |
| Milky Way (if added) | ESA/Gaia/DPAC; CC BY-SA 3.0 IGO. Acknowledgement: A. Moitinho. Reprojected, stars removed and resampled by Apsis | CC BY-SA 3.0 IGO |
| Milky Way fallback | ESO/S. Brunier (visible, in full) | CC BY 4.0 |
| Solar System Scope textures (already used) | as in `IMAGE_CREDITS` | CC BY 4.0 |

### 5.5 Items that could not be confirmed

Each of these is marked **unconfirmed** where it appears. All should be re-checked before a paid
launch.

- **Terms behind a login or never published:**
  - ESA DISCOSweb's full terms;
  - RocketLaunch.live's terms;
  - whether CelesTrak may pass on SupGP data;
  - UCS database terms;
  - Gliese/Jahreiss, APASS and SAO catalogue terms.
- **Pages offline or refusing automated requests during the research:**
  - CDS VizieR's per-catalogue "rules of usage" (security incident);
  - the Minor Planet Center site and its terms;
  - the live IAU constellation page (only a January 2025 archive was read);
  - NASA Earthdata's data-use policy and LANCE pages;
  - JPL's site notice, which was read once and refused a second, automated check.
- **Questions only the data's owners can answer:**
  - whether ESA treats the 2007 Hipparcos re-reduction as covered by its non-commercial terms;
  - which Gaia DR2 terms applied to NASA's 2020 Deep Star Maps;
  - whether the US-government status of UCAC4 holds;
  - whether the IAU's CC BY 4.0 covers the boundary text files as well as the chart images;
  - the licence of the boundary-vertex file Stellarium uses;
  - whether exopla.net is the IAU's designated host for the star-name list.
- **Upstream terms inside government feeds:**
  - NRC Canada (F10.7);
  - EUMETSAT and JMA (GMGSI, Himawari);
  - per-layer sources of Trek mosaics;
  - the bathymetry in Blue Marble.
- **Status:**
  - whether TraCSS's public API is live (none announced up to 7 Oct 2026);
  - whether a Gaia DR4 all-sky image exists;
  - whether CC BY-SA 3.0 IGO is compatible with CC BY-SA 4.0.
- **Limits:**
  - api.nasa.gov's DEMO_KEY limit (10 observed, 30 an hour documented);
  - rate limits of the JPL SSD APIs, SatNOGS and the IAU Meteor Data Center (none published).
- **Estimates:** file sizes after compression (sections 3.2.1–3.2.3) are estimates, not
  measurements.

### 5.6 Keeping this study current

- **Re-read the terms of every source the paid edition uses shortly before launch.** Several
  pages changed during 2026:
  - HEASARC added its BSC5 licensing note on 10 Nov 2026;
  - CDS added non-commercial licence lines to Hipparcos and Tycho-2 in August 2026;
  - CelesTrak's usage policy changed on 16 Nov 2026;
  - NASA's media guidelines changed on 27 Oct 2026.
- **Save dated copies (PDF or archive links)** of each licence page relied on. The IAU page has
  already disappeared once.
- **Worth watching:**
  - TraCSS's public API, which would be a CC0 source for the whole catalogue;
  - CDS returning to service;
  - new Launch Library 2 versions;
  - NWS Service Change Notices for SWPC;
  - any Gaia DR4 all-sky imagery from ESA.

## Appendix A. How the sky audit was done

The audit can be repeated in a few minutes with any scripting language; nothing in the app was
changed for it.

1. **Data read (as untrusted input, each in its own folder):**
   - BSC5 from HEASARC: `https://heasarc.gsfc.nasa.gov/FTP/heasarc/dbase/tdat_files/heasarc_bsc5p.tdat.gz`
     (9,110 rows; J2000 positions, V magnitudes, spectral types, B−V). The CDS copy (V/50) was
     the first choice but CDS answered "page unavailable" on 4–5 Dec 2026.
   - Stellarium sky cultures `western_SnT/index.json` and `western/index.json` from
     `github.com/Stellarium/stellarium-skycultures` (master branch, 5 Dec 2026). Their lines are
     lists of Hipparcos (HIP) numbers.
   - HYG v4.1 (`hyg/CURRENT/hygdata_v41.csv` from `github.com/astronexus/HYG-Database`), used only
     to turn HIP numbers into positions and as a second opinion on magnitudes and spectral types.
2. **Stars:** the two tables were read out of `src/render/sky.ts` with a regular expression;
   each entry was matched to the nearest BSC5 star (angular separation on the sphere), and the
   separation, the magnitude difference and the first letter of the spectral type were compared.
   For the eight close doubles, the components' magnitudes were combined
   (m = −2.5 log₁₀ Σ 10^(−0.4 mᵢ)).
3. **Figures:** each reference line (a pair of HIP stars) was mapped to the Apsis figure star
   within 0.1° of it, if any. Each Apsis segment was then classed as: a reference line; a
   shortcut (the reference joins the same two stars through one or two stars Apsis does not
   draw); or neither. Reference lines between two stars Apsis draws but does not join were
   listed as missing.
4. **Milky Way:** the galactic axes from `galacticFrame()` and the uv-to-direction formula of
   `bakeMilkyWay` were evaluated for the IAU galactic centre, the north galactic pole, Sgr A*,
   Deneb and Polaris, and compared with their known galactic latitudes. The painted deep-sky
   objects were compared with positions from NASA's NED name resolver.
5. **Precession:** J2000 positions were carried to the mean equator and equinox of
   5 Dec 2026 00:00 UTC with the IAU 1976 angles (ζ, z, θ), the same model `space/ephem.ts`
   uses, and the angular shift computed over a 2° grid of the whole sky (maximum 0.376°).
6. **Generated stars:** `createStars()` draws magnitude m = 2.6 + log₃(1 + 80r) with r uniform
   in [0, 1), so the expected number brighter than m is 8000 × (3^(m−2.6) − 1) / 80. Real counts
   are from BSC5.

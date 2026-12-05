# Changelog

What changed in each release of Apsis. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and version numbers follow
[Semantic Versioning](https://semver.org): a new feature raises the middle number, a fix the
last one. Each release is a tag (`v1.0.0`) on `main`, and the app shows its version in About.

The day-to-day changes visitors see are also listed in the app, under About → What's new.

## [Unreleased]

Work towards **1.1.0**, planned for the next review at the Culp Planetarium. The scope is in the
[roadmap](docs/ROADMAP.md#next-release-110). The work collects on the `dev` branch, in steps
numbered on the way (1.0.1 is the first); the live site stays at 1.0.0 until 1.1.0 goes out in one
update.

## 1.0.1 - not yet released

The accuracy update, the first step towards 1.1.0: the sky, the constellations and the solar
system drawn where, and as large as, they really are.

### Added

- **The real sky.** 15,556 stars to magnitude 7.0 from the HYG database (colour from B−V, proper
  motion applied, the tracker's sky precessed to the date), the 88 IAU constellation figures,
  names and boundaries from Stellarium's "Modern (IAU)" sky culture, and the Milky Way from ESA's
  Gaia EDR3 sky map. A new layer, **Constellation borders**. The sky's Sun, Moon and planets come
  from the app's own ephemeris. `scripts/check-sky.mjs` (in `npm run check`) compares all of it
  with Meeus, the U.S. Naval Observatory and JPL Horizons. Credits and accuracy:
  [docs/DATA.md](docs/DATA.md#the-sky).

### Changed

- The generated faint stars, the hand-entered bright stars and figures, and the painted Milky Way
  are gone.

## [1.0.0] - 2026-12-05

The first numbered release. Apsis has been live since November 2026. This release marks the
point where the product, its documentation and its first planetarium pilot are in place.

### The product at 1.0.0

- **The whole Earth-orbit catalogue, live:** about 19,500 objects from CelesTrak, propagated with
  SGP4 in Web Workers and drawn in one GPU draw call. Search by name, nickname, catalogue number,
  type ("telescope", "chinese weather"), place, time or action.
- **Close-approach screening on a 3D spatial hash grid**, about once a second: a live monitor, a
  24-hour look-ahead scan, a slow-motion close-approach view with the grid's cells drawn, and a
  printable report. `npm run bench` proves on every build that the hash finds exactly the pairs
  brute force finds.
- **Beyond Earth orbit:** the Sun, eight planets, Pluto and 35 moons from the app's own ephemeris
  (checked against JPL Horizons), fifty spacecraft from JPL trajectory data, rover paths on Mars
  and 32 historic landing sites, all in one continuous world with dissolves between scenes.
- **What is happening now:** launches drawn as they climb, bright passes tonight, eclipses and
  transits, asteroid fly-bys, fireballs, meteor showers, Deep Space Network contacts, space
  weather and the aurora, and a bell that gathers them.
- **127 procedural 3D models** and a spacecraft catalogue to browse them.
- **A designer and collision lab:** design an orbit, launch it into the live catalogue, aim it at
  a real object, and watch the break-up cloud get screened by the same grid.
- **Made for a room:** autoplay, a guided overview, the eight-scene "How it works", picture and
  video capture, and a share window with a large QR code.
- **A planetarium dome output:** a live domemaster (fisheye) with a calm camera of its own,
  Freeze and Cut, names drawn in the dome's picture, a view from the Sun, the view from the
  Space Station's Cupola or a flight deck, recording, calibration, and a display on a second
  computer that follows the presenter's over a short code. Piloted on the dome of HPU's Culp
  Planetarium on 4 December 2026.
- **Phones:** a layout built around the globe, a sky view you point at the sky, sheets and
  gestures, and installable as an app.
- **Data kept fresh:** the site rebuilds every hour with whatever its polite download guards
  allow (CelesTrak at most every 2 hours), and an open tab picks up newly published data.

### Added in this release

- The app's About panel shows the version, with a link to this changelog.
- Project documentation for a wider audience: a project front page, a user guide, the vision
  and plan, the roadmap, contributor guidelines, a code of conduct, a security policy, and issue
  forms for bugs, ideas and classroom or planetarium feedback.
- Research behind the plans, in [docs/research](docs/research/README.md): a feature study of
  OpenSpace, Starry Night and Stellarium; a study of live data sources, sky accuracy and
  licences; and a review of the market and the direction to take.
- The roadmap's dome work, re-ranked by what planetarium staff use.

### Changed

- The Earth's night lights, clouds, relief shading and coastline mask are rebuilt from NASA and
  NOAA public-domain originals (Black Marble 2016, Blue Marble, ETOPO1, MODIS MOD44W) by
  `scripts/build-earth-maps.py`, replacing copies of unknown origin. Every bundled map now has
  its source on record, and the four files are 0.4 MB smaller.

[Unreleased]: https://github.com/dek-admin-dkeller/apsis/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/dek-admin-dkeller/apsis/releases/tag/v1.0.0

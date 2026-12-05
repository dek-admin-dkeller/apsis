<p align="center">
  <img src="docs/assets/logo.svg" width="88" height="88" alt="Apsis logo">
</p>

<h1 align="center">Apsis</h1>

<p align="center">
  <strong>Every tracked object in Earth orbit, and the solar system beyond it, live in your browser.</strong><br>
  A free 3D space tracker and teaching tool, built around real-time close-approach screening on a 3D spatial hash grid.
</p>

<p align="center">
  <a href="https://dek-admin-dkeller.github.io/apsis/"><img alt="Open the live site" src="https://img.shields.io/badge/live%20site-open%20Apsis-0b84ff?logo=googlechrome&logoColor=white"></a>
  <a href="https://github.com/dek-admin-dkeller/apsis/actions/workflows/deploy.yml"><img alt="Build and deploy" src="https://github.com/dek-admin-dkeller/apsis/actions/workflows/deploy.yml/badge.svg"></a>
  <img alt="TypeScript (strict)" src="https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white">
  <img alt="three.js on WebGL 2" src="https://img.shields.io/badge/three.js-WebGL%202-000000?logo=threedotjs&logoColor=white">
  <img alt="Status: active development" src="https://img.shields.io/badge/status-active%20development-2ea44f">
</p>

<p align="center">
  <a href="https://dek-admin-dkeller.github.io/apsis/"><b>Live site</b></a> ·
  <a href="docs/USER_GUIDE.md">User guide</a> ·
  <a href="docs/SPATIAL_HASHING.md">How it works</a> ·
  <a href="docs/VISION.md">Vision</a> ·
  <a href="docs/ROADMAP.md">Roadmap</a> ·
  <a href="docs/PLANETARIUM.md">Planetarium</a>
</p>

<p align="center">
  <a href="https://dek-admin-dkeller.github.io/apsis/"><img src="public/shots/sky.webp" alt="Apsis showing the Earth surrounded by about 19,500 tracked objects, with well-known satellites named" width="100%"></a>
</p>

## About

Apsis shows about **19,500 satellites, rocket bodies and debris fragments** on a live 3D globe,
and about once a second finds every pair that is closer than a chosen distance. Comparing every
pair would take 191 million distance checks per tick. Apsis files each object into a 3D grid of
cells and gets the identical answer with a few hundred. Zoom out and the same picture becomes
the solar system: the planets, their moons, and fifty spacecraft placed from NASA/JPL's
trajectory data.

It runs entirely in the browser, with nothing to install, no account and no server of its own,
and works offline from bundled data. It began in autumn 2026 as a university algorithms
project and is now developed by a student team at High Point University. In December 2026 it
was piloted on the 50-foot dome of HPU's **Culp Planetarium**.

> An *apsis* is the nearest or farthest point of an orbit.

## Highlights

- **The whole catalogue, live.** Every object CelesTrak tracks, propagated with SGP4 in Web
  Workers and drawn in one GPU draw call. Search by name, type ("telescope", "chinese weather"),
  place or time.
- **Close-approach screening.** A live monitor of every close pair, a scan up to 24 hours ahead,
  a slow-motion close-approach view, and a printable report. The hash grid can be drawn around
  any pair.
- **Beyond Earth orbit.** The Sun, eight planets, Pluto and 35 moons from the app's own ephemeris
  (checked against JPL Horizons), with 50 spacecraft, rover paths on Mars, and historic landing
  sites.
- **What is happening now.** Launches drawn as they climb, passes visible tonight from where you
  are, eclipses, asteroid fly-bys, fireballs, meteor showers and live Deep Space Network
  contacts.
- **127 procedural 3D models.** Nearly every kind of spacecraft, from Starlink to Voyager, built in
  code with no model files.
- **Made for a room.** An autoplay tour, a guided overview, picture and video capture, a share
  window with a large QR code, and a **planetarium dome output** with a calm camera, names for
  the audience, and a second computer that follows the presenter's.
- **A lab for the curious.** Design an orbit, launch it into the live catalogue, aim it at a real
  object, and watch the break-up cloud get screened by the same grid.
- **Phones too.** A layout built around the globe, a sky view you point at the sky, and
  installable as an app.

<table>
  <tr>
    <td width="50%"><img src="public/shots/object.webp" alt="The International Space Station selected, with its 3D model, photo and live telemetry"></td>
    <td width="50%"><img src="public/shots/approach.webp" alt="Two Starlink satellites in a close approach, with the hash grid cells drawn around them"></td>
  </tr>
  <tr>
    <td align="center"><sub>Any object, with its 3D model, live telemetry, passes and record</sub></td>
    <td align="center"><sub>A close approach, with the screening cells of the hash grid</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="public/shots/world.webp" alt="Mars with the orbiters and rovers working there"></td>
    <td width="50%"><img src="public/shots/system.webp" alt="The solar system with the planets and spacecraft where they are today"></td>
  </tr>
  <tr>
    <td align="center"><sub>Other worlds, with the spacecraft working there</sub></td>
    <td align="center"><sub>The solar system, with every planet and spacecraft where it is today</sub></td>
  </tr>
</table>

## Who it is for

- **Space enthusiasts:** see what is overhead tonight, follow a launch, explore the solar system.
- **Classrooms:** a live, real-data demonstration for computer science (hashing and spatial data
  structures), physics (orbital mechanics) and astronomy.
- **Planetariums:** a browser-based show source that draws a standard fulldome *domemaster*. It
  needs nothing installed on the dome's computers and links the presenter's machine to the
  render machine with a short code. See [Apsis on a planetarium dome](docs/PLANETARIUM.md).

Where we want to take it, including a possible teaching edition for schools, is described in
the [vision](docs/VISION.md).

## How the screening works

Two objects closer than a distance `d` must sit in the same or neighbouring cubes of a grid with
cells `d` wide. So each object is compared only with the objects in the 27 cells around it,
instead of with all 19,500. The cell key is three integer coordinates packed into one exact
JavaScript number, kept in a `Map`.

| Objects | Brute force | Spatial hash | Speedup | Distance checks |
| ---: | ---: | ---: | ---: | --- |
| 1,000 | 0.9 ms | 0.95 ms | 0.9× | 499,500 → 0 |
| 10,000 | 87 ms | 9.0 ms | 10× | 50 M → 30 |
| 19,572 | 335 ms | 18 ms | 18.5× | 191.5 M → 154 |

Both methods return identical pairs at every size, and `npm run bench` checks that on every run.
The same idea, with wider cells and a straight-line closest-approach test, predicts close passes
hours ahead. The full explanation, with complexity analysis, is in
[How the spatial hash works](docs/SPATIAL_HASHING.md).

## Getting started

The quickest way is the [live site](https://dek-admin-dkeller.github.io/apsis/). To run it
locally you need [Node.js](https://nodejs.org) 22.18 or newer.

```bash
git clone https://github.com/dek-admin-dkeller/apsis.git
cd apsis
npm install
npm run dev          # then open http://localhost:5173
```

A data snapshot is already included, so the app works straight away and offline.

| Command | What it does |
| --- | --- |
| `npm run dev` | development server with hot reload |
| `npm run build` | type-check and production build into `dist/` |
| `npm run check` | the feature checks, including the solar system against JPL Horizons |
| `npm run bench` | brute force against the spatial hash: timings and identical results |
| `npm run smoke` | the built site in headless Chrome (the deploy runs this on every push) |
| `npm run fetch-data` | refresh the orbital data snapshot (CelesTrak; at most every 2 hours) |

The other data scripts, and how the site refreshes its data every hour, are described in
[Architecture](docs/ARCHITECTURE.md#build-and-deployment).

## Built with

[TypeScript](https://www.typescriptlang.org) (strict) and [Vite](https://vite.dev), with plain
DOM code and no UI framework. [three.js](https://threejs.org) does the 3D rendering, with
custom shaders. [satellite.js](https://github.com/shashwatak/satellite-js) provides SGP4.
Heavy work runs in Web Workers, and the site is hosted on GitHub Pages. See
[Architecture](docs/ARCHITECTURE.md) for how it fits together.

## Documentation

| Document | What it covers |
| --- | --- |
| [User guide](docs/USER_GUIDE.md) | every feature and where to find it |
| [How the spatial hash works](docs/SPATIAL_HASHING.md) | the algorithm, its complexity, the benchmarks and the look-ahead scan |
| [Data sources, accuracy and limits](docs/DATA.md) | where every number comes from and how far to trust it |
| [Architecture](docs/ARCHITECTURE.md) | the code map, data flow, checks, and the build and deployment pipeline |
| [Apsis on a planetarium dome](docs/PLANETARIUM.md) | the dome output, the pilot at the Culp Planetarium, and the plan |
| [Vision](docs/VISION.md) | why Apsis exists, who it is for, and where it is going |
| [Roadmap](docs/ROADMAP.md) | what is being built next, known problems and ideas |
| [Research](docs/research/README.md) | dated studies behind the plans: other dome and astronomy tools, data sources and licences, the market |
| [Changelog](CHANGELOG.md) | what changed in each release |
| [CLAUDE.md](CLAUDE.md) | the detailed engineering guide: conventions, design rules and the reasons behind them (also read by AI coding agents) |

## Data and credits

Apsis is built on public data: orbital elements and catalogue facts from
[CelesTrak](https://celestrak.org); spacecraft, moons, fly-bys and fireballs from
[NASA/JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) and CNEOS; radio records from the
[SatNOGS](https://satnogs.org) volunteer network (CC BY-SA); launches from Launch Library 2
(The Space Devs); space weather from NOAA SWPC; imagery from NASA (GIBS, Solar System Treks,
public-domain mosaics) and Solar System Scope (CC BY 4.0); photos and descriptions from
Wikipedia; map outlines from Natural Earth. Positions are predictions from published orbital
elements, not live telemetry. The [data page](docs/DATA.md) lists every source and its limits,
and the app's About panel shows the full credits.

## Contributing

Feedback is very welcome, especially from teachers, students and planetarium staff. Please
[open an issue](https://github.com/dek-admin-dkeller/apsis/issues/new/choose) to report a bug,
suggest a feature, or share how a session went. See [CONTRIBUTING.md](CONTRIBUTING.md) for how
to set up the project and how we work. This project follows a
[code of conduct](CODE_OF_CONDUCT.md).

## License

**A license has not been chosen yet.** The team is deciding with its advisors and will publish
one here. Until then the code is shared for viewing and evaluation, and all rights are reserved.
Third-party data and imagery keep their own licenses, listed in [docs/DATA.md](docs/DATA.md).

## Acknowledgements

Thank you to the **Culp Planetarium at High Point University**, its staff, and the HPU physics
faculty, for running Apsis on their dome and for the detailed feedback that is shaping it. And
thank you to the organisations that publish the data Apsis is built on.

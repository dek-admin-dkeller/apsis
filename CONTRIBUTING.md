# Contributing to Apsis

Thank you for your interest in Apsis. This guide explains how you can help, how to set up the
project, and what we look for in a change.

## How you can help right now

- **Share feedback.** If you have used Apsis in a classroom, a talk or on a planetarium dome, we
  would love to hear how it went: [share feedback](https://github.com/dek-admin-dkeller/apsis/issues/new?template=feedback.yml).
- **Report bugs.** [Open a bug report](https://github.com/dek-admin-dkeller/apsis/issues/new?template=bug_report.yml)
  with the steps to reproduce it. In the app, **About → This device** shows your graphics card,
  quality level, frame rate and the last recorded problem. Please include it.
- **Suggest features.** [Open a feature request](https://github.com/dek-admin-dkeller/apsis/issues/new?template=feature_request.yml)
  and tell us who it would help.
- **Test on hardware we do not have.** Several things have never been tried on real devices:
  Safari and iOS, the phone's motion-driven sky view, video recording outside Chrome, and dome
  systems other than the Culp Planetarium's. The [roadmap](docs/ROADMAP.md#known-problems)
  keeps the list.

## Code contributions

**We are not accepting code from outside the team yet.** Apsis does not have a license yet (the
team is choosing one with its advisors), and we do not want to take in code whose terms are
unclear. Once a license is published, this section will explain how to submit changes. Until
then, please open an issue to discuss an idea. We may well build it.

The rest of this guide describes how the team works, and will apply to everyone once
contributions open.

## Setting up

You need [Node.js](https://nodejs.org) 22.18 or newer (the benchmark imports TypeScript files
directly) and a browser with WebGL 2.

```bash
git clone https://github.com/dek-admin-dkeller/apsis.git
cd apsis
npm install
npm run dev          # http://localhost:5173
```

A data snapshot is included in `public/data/`, so nothing needs downloading to start.

Before changing anything substantial, read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the
overview and [CLAUDE.md](CLAUDE.md) for the detailed conventions and the reasons behind them.
CLAUDE.md is long: read the parts for the area you are working in.

## Conventions

These keep the codebase readable and consistent. CLAUDE.md explains each in full.

- **TypeScript, strict, vanilla.** No UI framework. Imports carry the `.ts` extension, and there
  are no enums or constructor parameter properties (`erasableSyntaxOnly`).
- **Every file starts with a comment saying what it is for**, and comments explain *why*, not
  *what*.
- **Heavy work goes in a Web Worker.** The main thread renders and handles input.
- **Hash tables are `Map` and `Set`;** the spatial hash itself is written by hand and stays
  standalone.
- **Units go through the formatters** (`fmtKm`, `fmtKmS`, `clockStamp` …) so the visitor's
  choice of kilometres or miles and local time or UTC applies. Never write `` `${x} km` `` by hand.
- **New features are modules** in `src/features/`, installed through the `App` interface
  (`src/ui/app.ts`).
- **Keep the visible record current in the same change.** Every user-visible feature has an entry
  in `src/ui/featureList.ts` (`FEATURES`), a line in [CHANGELOG.md](CHANGELOG.md) and a row in
  [docs/USER_GUIDE.md](docs/USER_GUIDE.md).
- **Be polite to data providers.** Never poll, never run the fetch scripts with `--force` in CI,
  and keep each script's download guard.

## Before you open a pull request

1. `npm run build` passes with zero TypeScript errors.
2. `npm run check` passes (the feature checks, including the solar system against JPL Horizons).
3. `npm run smoke` passes (the built site in headless Chrome; set `SMOKE_SOFTWARE=1` to draw
   without a GPU).
4. If you touched `src/hashing/`: `npm run bench` reports identical results for hash and brute
   force.
5. You ran the dev server, tried the change, and the browser console is clean.
6. You checked the phone layout (375 × 812) as well as the desktop.

## Branches and pull requests

- Branch from `main` with a short descriptive name. Every push to `main` builds and deploys the
  live site, so `main` must always be releasable.
- Keep a pull request to one change. Describe what changed, why, and how you tested it, and add
  screenshots for anything visible. The pull request template has a checklist.
- Commit messages describe the change in plain words ("Dome: names drawn for seats in a circle").

## Reporting a security problem

Please do not open a public issue. See [SECURITY.md](SECURITY.md).

## Code of conduct

Everyone taking part is expected to follow our [code of conduct](CODE_OF_CONDUCT.md).

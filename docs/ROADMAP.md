# Roadmap

What Apsis works on next, the problems we know about, and ideas saved for later. Keep it
short and current: when something is done, take it off (the change log visitors see is
`WHATS_NEW` in `src/ui/featureList.ts`; the record of how things were built is CLAUDE.md).

Last reviewed: 30 Nov 2026.

## Now: the planetarium dome

The plan, research and open questions are in [PLANETARIUM.md](PLANETARIUM.md).

Next steps, in order:
1. Meet the Culp Planetarium's director with a 2–3 minute test film and a laptop demo.
2. A frame-exact film renderer: a fixed time step, numbered PNG frames, 4K at 30 or 60 fps.
3. Labels drawn in the 3D scene, so names appear on the dome.
4. Saved camera paths ("show scripts") with motion slowed for a dome.
5. Live input, once we know what their system accepts.

## Known problems to work through

- **Never tested on real hardware:**
  - a dome, or a dome window in full screen on a second display;
  - the phone's motion-driven sky view;
  - geolocation end to end;
  - Safari and iOS specifics;
  - video recording outside Chrome;
  - the report opening in a new tab;
  - the home page's bar under a real elastic overscroll;
  - the search list above a real on-screen keyboard.

  CLAUDE.md lists each of these where it applies.
- **The data refresh runs about three times a day, not hourly.** GitHub's scheduler is best
  effort and has been starting roughly one in eight of the hourly runs. The site's data can
  therefore be up to ~8 hours old, against the 2 hours the guards allow. If fresher data
  matters, trigger runs from outside: a free cron service calling the workflow's
  `workflow_dispatch`, or a small scheduled job elsewhere.
- **A few refresh runs fail at the last step.** Three of the last 30 failed in
  `actions/deploy-pages`, a GitHub-side step; the next run published normally each time.
  Worth watching, not yet worth fixing.
- Bugs found while using it: add them here as they come up.

## Ideas saved for later

These are the owner's, from Nov 2026.
- **Offline use and installing as an app:** a service worker that caches the shell and the
  data files. The manifest already exists.
- **A calendar export (.ics)** of upcoming launches and eclipses from the bell.
- **Beyond Earth orbit:** a camera-lock switch on a craft's card. Today, closing the card lets
  go of the craft.
- **Multiplayer games** on a separate `/play` page. It needs a small real-time service such as
  Firebase or Supabase, which GitHub Pages cannot provide.
- **A rewind of historic collisions,** such as Iridium 33 and Cosmos 2251 in 2009. It would
  also be a planetarium show.
- **A congestion dashboard; poster export;** pointing the phone's sky view at a chosen pass.

## Hosting and the repository

The repository is public and the site is served by GitHub Pages from it.

**To make the code private but keep the site up:**
- **GitHub Pro ($4 a month on a personal account), or a paid organisation.**
  - GitHub Pages works from a *private* repository only on a paid plan. On the Free plan,
    making the repository private takes the site down.
  - On Pro the site itself stays public; only the code is hidden. Hiding the site too needs
    GitHub Enterprise.
  - Actions minutes on private repositories are limited: 2,000 a month on Free and 3,000 on
    Pro. The refresh workflow uses about 4–5 minutes a run, at roughly 3–4 runs a day, so
    about 450–600 minutes a month, within either limit. If the schedule starts running every
    hour as intended, that becomes ~3,000 minutes and the limit matters.
- **Or host the site elsewhere** and keep the repository private for free:
  - Cloudflare Pages, Netlify and Vercel all build static sites from private repositories on
    their free tiers.
  - The scheduled data refresh would then run in that service, or stay in GitHub Actions and
    push the built files there.
  - Changing host changes the site's address, unless you own a domain.
- **A custom domain (about $10–15 a year)** is worth having before any of this. It keeps the
  address the same whatever the host, and makes the share window's address shorter.

## Housekeeping

- Merged branches still on GitHub: `claude/presentation-walkthrough` and
  `claude/fable-app-polish-review-dacbac`. Both are fully contained in `main` and can be
  deleted.
- The local checkout keeps the course hand-outs (`*.pdf`, `FABLE_BUILD_PROMPT.md`) out of git
  through `.gitignore`. They are not in the repository.

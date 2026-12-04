# Roadmap

What Apsis works on next, the problems we know about, and ideas saved for later. Keep it
short and current: when something is done, take it off (the change log visitors see is
`WHATS_NEW` in `src/ui/featureList.ts`; the record of how things were built is CLAUDE.md).

Last reviewed: 30 Nov 2026.

## Now: the planetarium dome

The plan, research and open questions are in [PLANETARIUM.md](PLANETARIUM.md).

The director ran the site on the dome on 4 Dec 2026; what she saw and what was changed that
day (a calm camera for the dome, names on it, orbit lines off it, the view from the Sun) is in
PLANETARIUM.md, "The first trial on the dome".

Next steps, in order:
1. At the dome: tune Fastest turn, Idle drift and Name size from the seats; note the frame
   rate the dome computer holds and how the picture gets onto the two projectors.
2. A frame-exact film renderer: a fixed time step, numbered PNG frames, 4K at 30 or 60 fps.
3. Saved camera paths ("show scripts") with motion slowed for a dome.
4. Captions for the dome (what a selected object's card says, in a line), and a small preview
   of the dome's picture in the operator's window.
5. Live input, once we know what their system accepts.
   The link between the operator's computer and the dome computer (`#display`): try it on the
   planetarium's network. If that network keeps the two apart, add a relay: a small relay of
   our own (a free Cloudflare Worker) or an encrypted fallback through a public one. Then: the
   display drawing only the dome (its hidden main view still costs a full frame), close
   approaches and the designer across the link, and travelling to a chosen craft instead of
   appearing there.
6. Aboard a spacecraft, further: other craft's real windows, a ship flying between worlds, and
   steering it (the owner's idea: "drive or steer the ship").
7. More dome-only switches (constellations, satellites, guides), each needing a render layer
   of its own; the Dome controls reachable away from the Earth before a dome is on.
8. From the dome review of 4 Dec, not yet done: the space views' star backdrop is centred on
   the operator's camera (5–7° off in From the Sun); the sixth cube face is drawn for any field
   over 180° though only needed past 270°; names are cached by text (two objects of one name
   share a mesh); layout follows only `resize` events; F5 in the dome window blanks it.

## Known problems to work through

- **Never tested on real hardware:**
  - the dome's calm camera, names and view from the Sun on a dome (written the day of the
    first trial and tested in a browser only), or a dome window in full screen on a second
    display by us (the planetarium's director has run it that way);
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

# Roadmap

What Apsis is working on next, the problems we know about, and ideas saved for later. The
longer-term direction is in the [vision](VISION.md).

Keep this short and current: when something is done, take it off. The change log visitors see is
`WHATS_NEW` in `src/ui/featureList.ts` (About → What's new in the app); the record of how things
were built is [CLAUDE.md](../CLAUDE.md).

*Last reviewed: 4 Dec 2026.*

## Now: planetarium feedback, round 1

On 4 Dec 2026 Apsis ran on the dome of High Point University's Culp Planetarium in a working
session with the planetarium's staff and physics faculty. Their feedback is being turned into
issues and worked through, and the changes will be reviewed with them at the dome in the week
of 7 Dec 2026. The first trial's notes, and what changed the same day, are in
[PLANETARIUM.md](PLANETARIUM.md#the-first-trial-on-the-dome-4-dec-2026).

To try at the next session:

1. Tune **Fastest turn**, **Idle drift** and the name size from the seats; note the frame rate
   the dome computer holds and how the picture reaches the two projectors.
2. The link between the operator's computer and the dome computer (`#display`) on the
   planetarium's own network. If the network keeps the two apart, add a relay: a small one of
   our own (a free Cloudflare Worker) or an encrypted fallback through a public one.
3. The Cupola and flight-deck views from tilted seats: whether looking "down" overhead reads
   well, and how dark the window frames should be under real projectors.

## Next: the dome

1. **A frame-exact film renderer:** a fixed time step and numbered PNG frames, at 4K and 30 or
   60 fps, for theatres that play films rather than live input.
2. **Saved camera paths ("show scripts")** with motion slowed for a dome. The autopilot and the
   guided overview become such scripts.
3. **Captions for the dome** (a selected object's card in a line), and a small preview of the
   dome's picture in the operator's window.
4. **Live input**, once we know what the planetarium's system accepts.
5. **The linked display, further:** draw only the dome on the display (its hidden main view still
   costs a full frame); close approaches and the designer across the link; travel to a chosen
   craft instead of appearing there.
6. **Aboard a spacecraft, further:** other craft's real windows (a Dragon's, Tiangong's), a ship
   flying between worlds, and steering it.
7. **More dome-only switches** (constellations, satellites, guides), each needing a render layer
   of its own; the dome controls reachable away from the Earth before a dome is on.
8. **Left over from the dome review of 4 Dec:** the space views' star backdrop is centred on the
   operator's camera (5–7° off in From the Sun); the sixth cube face is drawn for any field over
   180° though only needed past 270°; names are cached by text (two objects of one name share a
   mesh); layout follows only `resize` events; F5 in the dome window blanks it.

## Next: research

- **A feature study of established dome software:** OpenSpace (which the planetarium pointed us
  to), Starry Night (on Culp's dome, a 2017 version) and Stellarium. Which of their features do
  planetarium staff and audiences actually use, and which would work better in a browser? Likely
  candidates: recorded and replayed shows, saved views and profiles, an operator panel on a
  second machine, high-resolution planet surfaces, and data layers beyond the solar system. The
  result becomes roadmap items here.
- **Classroom pilots:** with faculty, try the hashing lesson in a computer-science class and the
  orbital-mechanics tools in a physics class, and write down what a teacher needs that the tool
  lacks. This feeds the teaching edition described in the [vision](VISION.md#horizon-3-a-teaching-edition-exploratory).

## Project foundations

- **A license**, chosen with the team and advisors (see the [vision](VISION.md#open-decisions)).
- **A custom domain** (about $10–15 a year). It keeps share links and QR codes working whatever
  the host, and makes the share window's address shorter.
- **Code contributions** open once the license is in place ([CONTRIBUTING.md](../CONTRIBUTING.md)).

## Known problems

- **Never tested on real hardware:**
  - the dome's calm camera, names and view from the Sun on a dome (tested in a browser, and by
    the planetarium's director on the dome), and a dome window in full screen on a second display;
  - the phone's motion-driven sky view;
  - geolocation end to end;
  - Safari and iOS specifics;
  - video recording outside Chrome;
  - the report opening in a new tab;
  - the home page's bar under a real elastic overscroll;
  - the search list above a real on-screen keyboard.

  CLAUDE.md notes each of these where it applies.
- **The data refresh runs about three times a day, not hourly.** GitHub's scheduler is best
  effort and has been starting roughly one in eight of the hourly runs, so the site's data can be
  up to about 8 hours old, against the 2 hours the guards allow. If fresher data matters, trigger
  runs from outside: a free cron service calling the workflow's `workflow_dispatch`, or a small
  scheduled job elsewhere.
- **A few refresh runs fail at the last step.** Three of 30 failed in `actions/deploy-pages`, a
  GitHub-side step; the next run published normally each time. Worth watching, not yet worth
  fixing.
- Bugs found while using it: add them here, or as [issues](https://github.com/dek-admin-dkeller/apsis/issues).

## Ideas saved for later

- **Offline use and installing as an app:** a service worker that caches the shell and the data
  files. The manifest already exists.
- **A calendar export (.ics)** of upcoming launches and eclipses from the bell.
- **Beyond Earth orbit:** a camera-lock switch on a craft's card. Today, closing the card lets go
  of the craft.
- **A rewind of historic collisions,** such as Iridium 33 and Cosmos 2251 in 2009. It would also
  make a planetarium show.
- **Multiplayer games** on a separate `/play` page. They need a small real-time service such as
  Firebase or Supabase, which GitHub Pages cannot provide.
- **A congestion dashboard; poster export;** pointing the phone's sky view at a chosen pass.

# Roadmap

What Apsis is working on next, the problems we know about, and ideas saved for later. The
longer-term direction is in the [vision](VISION.md).

Keep this short and current: when something is done, take it off. Each release is recorded in
the [changelog](../CHANGELOG.md), which About links to in the app; the record of how things were
built is [CLAUDE.md](../CLAUDE.md).

*Last reviewed: 5 Dec 2026. Current release: [1.0.0](../CHANGELOG.md).*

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
4. The questions the [feature study](research/FEATURE_STUDY.md#questions-for-the-planetarium) raised: how
   the presenter moves through a show today (and whether a phone or tablet remote would be
   used), and whether "Tonight over High Point" should draw its own stars or only the satellites
   over the sky the audience has just seen in Starry Night.

## Next release: 1.1.0

The release for the next review at the Culp Planetarium (the week of 7 Dec 2026, date to be
set). What it should show, in order of priority:

1. **The 4 Dec feedback, worked through.** The staff's and faculty's list, written up as issues
   and closed one by one; anything not done by the review says why. Done so far: **the solar
   system at true scale** (6 Dec): real proportions of distance and size, every moon at its
   place, markers of a fixed size for what is smaller than a pixel, and an "Enlarge bodies (not
   to scale)" switch; `npm run check` proves the proportions (`scripts/check-scale.mjs`).
   **1.0.2:** the dome computer reloaded from the operator's, the dome's view from the Sun
   taken out, the dome drawn at every pixel of its screen up to a 4K circle, and About made
   credits only.
2. **The real sky, seen on the dome.** The sky itself is done (real stars to magnitude 7.0, the
   88 IAU figures with names and boundaries, the Milky Way from ESA's Gaia map, all turned to
   the date: see [DATA.md](DATA.md#the-sky)). What is left is to look at it on the dome: star
   sizes and the Milky Way's level were set on a monitor and have never been seen at 50 feet.
3. **Saved views and a cue list, first version:** save a view under a name, put views in order,
   step through them with the space bar or a presentation clicker, with a calm move or a cut
   between them on the dome. ("Next: the dome", item 1.)
4. **Ready for a classroom of browsers.** The launch list and "Download current elements" come
   from the site's own hourly build instead of every browser asking Launch Library 2 and CelesTrak
   (a class behind one school address would be refused); Launch Library 2.3.0; launch photos
   shown only with a licence that allows it, and credited.
5. **Data sources and credits:** About lists every source with its credit and licence, and
   every map (1.0.2). Still to add: how old each source's data is, and what Apsis changed.
6. **Dome fixes from the 4 Dec review:** a pop-up dome window that survives F5 (the dome display
   on another computer can be reloaded from the operator's since 1.0.2). If the link between the
   two computers is blocked on the planetarium's network, a relay.

If time allows: running without the internet on the show computer (item 6 below), and a first
frame-exact film render (item 2 below).

## Next: the dome

In the order the [feature study](research/FEATURE_STUDY.md#ranking-the-gaps) suggests; *(study)* marks
what it added.

1. **Saved views and a cue list** (grown from "saved camera paths"): save any view (place,
   object, time, camera, layers, dome settings) under a name; put views in order as cues, each
   with a note for the presenter and how to get there (a calm flight slowed for a dome, a
   dissolve, a cut); step through them with the space bar, a clicker or the remote (4); save the
   list as a file and as a link. The autopilot and the guided overview become such lists.
2. **A frame-exact film renderer:** a fixed time step and numbered PNG frames, at 4K and 30 or
   60 fps, for theatres that play films rather than live input. It can render a recorded
   session (5).
3. **The rest of a naked-eye sky** *(study)*: in the sky view, the horizon, meridian, equator
   and ecliptic as guides, satellites dimmed in the Earth's shadow and sized by their estimated
   brightness, and refraction near the horizon. (The stars, constellations and Milky Way are
   real since Dec 2026.)
4. **A presenter remote** *(study)*: a phone or tablet page (`#remote`), linked with a code like
   the dome display, that sends the next and previous cue, Freeze, Cut and the clock back to the
   operator's page, so the presenter can walk among the audience.
5. **Record a live session and play it back** *(study)*: the link's messages (place, selection,
   settings, camera, clock) saved with their times to a file, and played back through the code
   the dome display already uses to follow.
6. **Run without the internet on the show computer** *(study; was an idea saved for later)*: a
   service worker that keeps the site and its last data files, with the data's age shown. The
   manifest already exists.
7. **Captions for the dome** (a selected object's card in a line), the same captions on audience
   phones through the QR code *(study)*, and a small preview of the dome's picture in the
   operator's window.
8. **Pictures and video on the dome** *(study)*: an image or a short video placed on the dome as
   a cue, faded in and out.
9. **Live input**, once we know what the planetarium's system accepts.
10. **The linked display, further:** draw only the dome on the display (its hidden main view still
    costs a full frame); close approaches and the designer across the link; travel to a chosen
    craft instead of appearing there; several displays following one operator (a second dome, a
    classroom's laptops) *(study)*, which across the internet needs the relay above.
11. **Aboard a spacecraft, further:** other craft's real windows (a Dragon's, Tiangong's), a ship
    flying between worlds, and steering it.
12. **More dome-only switches** (constellations, satellites, guides), each needing a render layer
    of its own; the dome controls reachable away from the Earth before a dome is on.
13. **Left over from the dome review of 4 Dec:** the space views' star backdrop is centred on the
    operator's camera (a few degrees off); the sixth cube face is drawn for any field over
    180° though only needed past 270°; names are cached by text (two objects of one name share a
    mesh); layout follows only `resize` events; F5 in the dome window blanks it.

## Next: research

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
  - the dome's calm camera and names on a dome, and a 4K dome display (tested in a browser, and by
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

- **More from the feature study:** dated daily imagery of the Earth from NASA GIBS, a horizon
  panorama for the sky view, sky cultures, raised terrain at the Moon and Mars, exoplanets (see
  its [further list](research/FEATURE_STUDY.md#further-down)).
- **A calendar export (.ics)** of upcoming launches and eclipses from the bell.
- **Beyond Earth orbit:** a camera-lock switch on a craft's card. Today, closing the card lets go
  of the craft.
- **A rewind of historic collisions,** such as Iridium 33 and Cosmos 2251 in 2009. It would also
  make a planetarium show.
- **Multiplayer games** on a separate `/play` page. They need a small real-time service such as
  Firebase or Supabase, which GitHub Pages cannot provide.
- **A congestion dashboard; poster export;** pointing the phone's sky view at a chosen pass.

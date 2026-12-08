# Apsis on a planetarium dome

The first direction for Apsis after the class project: running it on the dome of High Point
University's **Culp Planetarium**. This document is the research, what has been built, what we
think is worth doing on a dome, and the plan. Research done 30 Nov 2026; anything marked
*unconfirmed* should be checked with the planetarium before it is relied on.

> **Status, 4 Dec 2026:** Apsis has run on the Culp dome, first in a trial by the planetarium's
> director and then in a working session with the planetarium's staff and physics faculty. Their
> feedback is being worked through, and the next review at the dome is in the week of 7 Dec 2026.
> Where this fits in the project as a whole is in the [vision](VISION.md); the current work list
> is in the [roadmap](ROADMAP.md).

## In short

- The planetarium has a **Spitz SciDome** with **two 4K laser projectors**. "Spitz SkyDome" is
  not a product name; it is almost certainly the SciDome. Its software is Starry Night (the
  sky), The Layered Earth and Zygote Body. Spitz's show-control software is called ATM-4.
- With two projectors, the image is cut, warped and blended by Spitz's own computers. A web
  browser **cannot simply be shown full screen on it** the way it could on a single fisheye
  projector. There are three ways in:
  1. **A fulldome film:** a square "domemaster" video. This works on every dome and is the
     lowest-risk route.
  2. **A live video input,** if their installation has one. This is not documented for SciDome,
     so it has to be asked.
  3. **Running on their show computer:** unlikely, and their decision.
- **What is built now** (Tools → Planetarium dome):
  - Apsis draws a real domemaster, live, in a second window that follows everything the
    operator does in the normal window.
  - It can also show that picture over its own window.
  - It can record the picture as a 2K or 4K square video.
  - It has calibration settings (aim, field of view, tilt, turn, dot size, a grid) and a "real
    sky" mode for the sky view.
  - Since the first trial on the dome (4 Dec 2026, below): a calm camera of its own for the
    dome, names in the dome's picture and orbit lines left off it. (A view from the Sun was
    added too, and taken out again in 1.0.2.)
  - Since 1.0.2: the dome is drawn at every pixel of the screen that feeds it, up to a 4K
    circle, and the dome computer can be reloaded from the operator's.
  - Together these cover route 1 today (record, then convert), and route 2 the moment we learn
    what input they have.
- **What to do next:**
  - Work through the feedback from the 4 Dec working session and review the changes at the dome.
  - Answer the open questions below with the planetarium.
  - Build the frame-exact film renderer, so the films are smooth, then a 2–3 minute test film.

## The first trial on the dome (4 Dec 2026)

The director ran the live site on the dome before our first meeting. Her notes, and what was
changed the same day:

| What she saw | What was done |
| --- | --- |
| All motion a little too fast at that scale | The dome has **its own camera** that follows the operator's calmly: **Fastest turn** (6° a second to begin with), with a soft start and landing, and distance closed at a matching pace. **Freeze the dome** (first built as "Hold", rebuilt the same day: it now keeps the dome's picture as a still whatever the operator does, and the release fades through black) covers the time the operator needs to find the next view; **Cut to my view** jumps there through a short fade to black. |
| The idle rotation was sickening | While the dome is on, the idle turning (round the Earth, a followed object, another world) runs at **Idle drift** per cent of its usual pace: 25 % to begin with, 0 stops it. |
| The autoplay moves and spins too fast | It goes through the same calm camera, and stays twice as long on each scene so the dome has time to arrive. |
| The "Window" output worked best; 2K and 4K lagged | Window is now the default output. **Keep it smooth** lowers the picture's detail a step when the frame rate drops, checks that it helped, and puts it back if it did not (a 30 Hz output is not a slow computer). |
| Could the labels be seen in the dome view? | **Names** are drawn in the dome's own picture: satellites, worlds, spacecraft, and constellations while their figures are on. Sized in degrees of dome; upright for seats that all face the front (or **Seats in a circle**). |
| (Ours) Orbit lines litter the dome | **Hide orbit lines**: they stay on the operator's screen and are left off the dome. |
| (Ours) A view to look round from | **From the Sun**: on the whole solar system the dome stands at the Sun and looks out, the planets all round the audience. The operator turns their own overview to look round, and runs time to see the planets move. *Taken out in 1.0.2: the owner did not like it.* |

Still to learn at the dome: whether 6° a second and 25 % feel right there (both are sliders),
how big names should be from the seats, and what frame rate the dome computer holds.

## The first working session (4 Dec 2026)

Apsis was run on the dome with the planetarium's staff and physics faculty. Before the session,
everything had been worked through a remote-desktop window on the dome's render computer; the
linked display (below, "Two computers") was built for this session. What we took away:

- **Browser-based is a real advantage.** The staff compared Apsis with OpenSpace, the reference
  they pointed us to for live dome shows. OpenSpace is an installed application. Apsis opens in a
  browser on both computers of the usual two-computer setup (the operator's and the one wired to
  the projectors) and links them with a code. They saw that as a clear plus.
- **The theatre's own software is old.** The dome's sky shows run on a 2017 version of Starry
  Night. A tool with data refreshed every few hours, which updates itself, fills a gap there.
- **Reference tools to study:** OpenSpace and Starry Night. The study is done: see the
  [feature study](research/FEATURE_STUDY.md), whose ranking the [roadmap](ROADMAP.md#next-the-dome) follows.
- **A detailed list of improvements**, now being turned into issues and roadmap items.

## The Culp Planetarium

Confirmed, from HPU's own pages unless noted:

| | |
| --- | --- |
| Where | Wanek School of Natural Sciences, High Point University, High Point NC. Opened for the 2019–20 year (dedicated 25 Sep 2019); a $1 million gift from the Culp family |
| Dome | 50 ft (15.2 m) NanoSeam dome, **tilted 23°** (one dome directory says 15°; HPU's figure is used here) |
| Projection | Spitz SciDome, two laser DLP projectors, 24,000 lumens, 4K. Likely the "SciDome XL Laser" model (a dome directory says so; *unconfirmed*). Also an inset LCD projector for classes, 5.0 sound, LED cove lighting |
| Software | Starry Night, The Layered Earth, Zygote Body |
| Seats | 112 reclining seats with writing tablets (current page; older pages say 125). A 23° tilt with reclining seats means **seats facing one way**, toward a "front" (*inference*) |
| Programmes | 28 fulldome films; classes and K–12 groups; theatre and music (an opera premiered there in 2022); **"Fulldome Fridays"**, a live tour of tonight's sky in Starry Night followed by a film, for HPU students and staff; a 20 ft inflatable mobile dome (Digitalis Nightshade) for schools |
| People | The planetarium's director (part of HPU's physics department) makes its shows and runs its programmes; HPU's physics faculty teach with it. See HPU's staff page below |
| Observing | No campus observatory found; HPU is a member of the SMARTS telescope consortium (Cerro Tololo, Chile) |

Sources:
- <https://www.highpoint.edu/planetarium>
- <https://www.highpoint.edu/academics/facilities/culp-planetarium/>
- <https://www.highpoint.edu/planetarium/fulldome-fridays/>
- <https://www.highpoint.edu/planetarium/mobile-planetarium/>
- <https://www.highpoint.edu/planetarium/staff/>
- <https://www.highpoint.edu/blog/2019/09/hpu-honors-the-culp-family-during-planetarium-ceremony/>

Why this is a good fit:
- They already run live sky shows, and the director builds her own shows.
- Apsis runs in a browser: nothing to install on the theatre's computers, and the two computers
  most domes are run from link with a short code. The staff named this as the main advantage over
  installed dome software.
- They do outreach to schools, where a free browser tool that pupils can open again afterwards
  is worth something.
- Starry Night shows the sky. Apsis shows what is *in orbit*: every one of ~19,500 tracked
  objects, the ISS and Starlink trains as they really are tonight, the debris problem and the
  close approaches, and the solar system with real spacecraft in it. The two complement each
  other rather than compete.

## How a Spitz dome takes content

**The company.** Spitz and Evans & Sutherland are both Cosm companies now. SciDome is called
the "legacy" Spitz system; new installations are Digistar. Spitz still services SciDomes.
- <https://www.spitzinc.com/planetarium/>
- <https://tech.cosm.com/products/projection-domes>

**How a SciDome is put together.** Starry Night on a SciDome runs as "Preflight" on the
operator's computer and "Renderbox" machines that drive the projectors. On a two-projector
system each projector shows its own warped and blended part of the dome. That is why the
desktop of their computers is not a plain fisheye picture.

**The domemaster standard** (IMERSA, <https://imersa.org/guidelines>; Paul Bourke,
<https://paulbourke.net/dome/fisheye/>):
- **The picture:** a square image holding a circle, black outside it. The projection is
  azimuthal equidistant: distance from the centre is proportional to the angle from the dome's
  top.
- **Orientation:** the centre is the top of the dome, and the edge is the rim (180°). **The
  bottom of the image is the front of the dome**, where the audience faces; left is left.
- **Sizes and frame rates:** 2K (2048²) and 4K (4096²); 30 fps is standard, 60 fps is better
  for moving starfields.
- **Where things go:** for seats that face one way, the "safe action" area is roughly ±90°
  either side of the front, from 10° to 60° up the dome.

**Formats older SciDomes are said to take.** MPEG-2 for the 2560 and 4096 models. This comes
from a distributor's list seen only in search results, so it is *unconfirmed*. Ask.

**Motion.** Movement looks much faster on a dome. Spitz's own guidance is to slow camera moves
3–5× compared with what looks right on a monitor. Moving the camera *downwards* makes people
queasy fastest.

**Live input.** This is documented for Digistar: it can stream the host computer's desktop,
has an 8K video input, and has NDI. Nothing was found for SciDome, which is why we have to ask.

**Precedent:**
- Gaia Sky and Stellarium both render a cube map and fold it into a fisheye, which is exactly
  what Apsis now does.
  - Gaia Sky: <https://gaia.ari.uni-heidelberg.de/gaiasky/docs/master/Planetarium-mode.html>
  - Stellarium: <https://paulbourke.net/dome/stellarium>
- No three.js app was found running live on a Spitz or Digistar dome, so this would be new.

## What is built: the dome output

The dome controls open from **Tools → Planetarium dome**, on a computer (a button of its own in
the menu column until 1.0.4). The code is in
`src/render/dome.ts` and `src/features/dome.ts`; CLAUDE.md, "The planetarium dome", explains
how it works.

- **Open dome window.** A second browser window shows the domemaster.
  - Move it to the display, projector input or capture input that feeds the dome, then
    double-click it (or press F) for full screen.
  - Keep using Apsis in your own window: everything appears on the dome at once. That
    includes flying, selecting, time, close approaches, the solar system and the dissolve
    between scenes.
  - Keys pressed in the dome window still work (Space, the views…); G toggles the grid.
  - Keep the Apsis window visible: the dome is drawn from it.
- **View here.** The same picture over Apsis's own window. Use it when the only display *is*
  the dome, or to try the settings. Dragging and zooming still move the camera.
- **Record.** Saves the dome picture as a WebM video at the chosen size: Window, 2K or 4K
  square. It records in real time, so it is only as smooth as the computer. See "Turning a
  recording into a dome film" below.
- **Settings** (kept per computer):
  - **Line of sight above the front** (default 35°): where whatever the camera looks at
    appears on the dome. 0° is the front rim and 90° the top.
  - **Field of view** (180°).
  - **Dome tilt:** used in the sky view. Set 23 for the Culp dome.
  - **Turn the picture:** for a system whose "front" is not at the bottom of the image.
  - **Dot size:** satellites and stars, larger than on a screen.
  - **Calibration grid:** rings every 10° of height, spokes every 30°, the rim in cyan, the
    front in orange.
- **Real sky in the sky view.** In the sky view (key 4, standing at the ground station) the
  dome is level with the real horizon instead of following the camera. The built-in ground
  station is already High Point. Under a tilted dome, the tilt setting keeps the horizon
  level for the audience. This is the planetarium's own kind of picture, with every satellite
  in it.

- **Motion** (see "The first trial on the dome"): Calm camera, Fastest turn, Idle drift, Freeze
  the dome, Cut to my view.
- **Picture:** Names and their size, Hide orbit lines, Output, Keep it smooth.

**What is not on the dome:** captions and cards (a selected object's card, the caption under a
world on the solar system). They are parts of the web page, in the operator's window only.
Names are on the dome: they are drawn into the fisheye itself.

Verified so far: in a browser on a laptop, not on any dome.

### Added on 4 Dec 2026, before the first working session

- **No control is ever on the dome.** While a dome is on, a strip beside the rail on the
  operator's screen keeps Freeze and Cut at hand at every world, and "All controls"
  opens every dome setting in a window there.
- **Autoplay fades between scenes** on the dome instead of swinging across the sky.
- **Aboard a spacecraft:** Space Station, Tiangong, Hubble or the selected satellite, looking
  out of a cabin painted round the view. **Cupola:** the Station's seven-window Cupola seen from
  inside, the top of the dome straight down at the Earth. **Flight deck:** the pilot's seat, laid
  out like the Space Shuttle's, the Earth's horizon across the windscreen in front of the
  audience, the instrument panel below, two windows overhead. Real proportions, painted frames,
  lit by what the windows let in. Not yet seen on a dome: whether looking "down" overhead reads
  well from tilted seats, and how dark the frames should be under real projectors.
- **Two computers.** Culp runs Spitz's usual pair: the operator's computer and Renderbox,
  whose desktop is the dome. At the first session Apsis was opened on Renderbox and worked
  through a remote-desktop window. Now Renderbox opens the site with `#display` (only the dome's
  picture, and a code until linked) and the operator types that code on their own computer:
  Renderbox draws the dome at its own speed and follows what the operator does. Only small
  messages cross, directly between the two (WebRTC). To try at the dome: does the link open on
  their network at all (if not, both pages say so), the frame rate Renderbox reports, and how
  the follow feels from the seats.
- Next for this view: other craft's real windows (a Dragon's, Tiangong's), a flight between
  worlds seen from a ship, and steering it.

### Changed after the first working session (1.0.4)

- **The cabins are real models now, and the choice is the ride-along's.** At the dome the
  painted Cupola "didn't look the slightest bit realistic", the Earth below looked wrong and
  everything was too dark. The cabins are now modelled in 3D at their real size (the Cupola from
  ESA's figures: an 80 cm top window and six trapezoid windows in machined frames with bolts,
  shutters outside, handrails, the robotic workstation with its two laptops and hand
  controllers; a flight deck like the Space Shuttle's) and drawn by each of the dome's six
  cameras with the rest of the picture, lit by the Earth below, the Sun through a window when it
  is in one, and the cabin's own lamps and screens. The dome page's "Looking out of" is gone:
  the operator chooses on the ride-along's own banner (or with B) on any screen, and the dome
  shows the same. The "Aboard a spacecraft" buttons stay.
- **The Earth from low orbit** has its clouds again (the close-up ground had hidden them), with
  their shadows, the blue of the air and the bright limb, the Sun's glint on the sea and city
  lights in points at night; the picture is exposed for the bright Earth, as footage from orbit is.
- To try at the dome: the Cupola straight overhead from tilted seats; the brightness of the
  cabin under the real projectors (the exposure is in `main.ts`, `RIDE_EXPOSURE_DAY` and
  `RIDE_EXPOSURE_NIGHT`); the frame rate of the dome's computer with a cabin (each of the
  dome's cameras draws it).

### Added in 1.0.2, for the review in the week of 7 Dec

- **Reload the dome.** While the dome computer is linked, **Reload the dome** sits beside Unlink
  in the dome controls. Press it, then **Reload now?** within four seconds: the page on the
  dome computer starts afresh, as F5 there would, links again by itself with the same code and
  comes back to the operator's view. Nobody needs the remote-desktop window to refresh it.
- **The view from the Sun is gone** (the owner did not like it).
- **4K, as sharp as the dome computer's screen allows.**
  - The dome display draws every pixel of its screen. The circle of the domemaster is as wide as
    the screen is high: a 3840 × 2160 desktop gives a circle 2,160 pixels across, a 4096 × 4096
    one a full 4K domemaster (4,096). Windows' display scaling does not matter.
  - The cube faces are now large enough for a 4K circle (up to 3,072 pixels; before, 2,048 left
    the top of a 4K dome a quarter softer than its rim), and names are drawn sharper.
  - The dome display no longer draws the ordinary view hidden under the dome's picture: its
    graphics card does only the dome.
  - **Keep it smooth** on the operator's computer now decides for the dome display too. Off: the
    dome is always drawn at full detail, however slow.
  - The operator's link line says what the dome display is drawing, in words ("3,840 × 2,160,
    the dome 2,160 pixels across (2K) · full detail · 60 frames a second"), and says so when its
    window does not fill its screen (then double-click the dome display, or press F11 there).
  - To check at the dome: that line, with the dome display in full screen. A circle under 4,000
    pixels means the dome computer's desktop is smaller than 4K, or the window is not full
    screen.

### Changed on 6 Dec, for the review in the week of 7 Dec

What went wrong at the first session, and what was done:

- **The frozen picture kept trying to follow, and snapping back.** A dome display obeyed every
  Apsis page that had typed its code. With two pages linked (a second window or tab, a page left
  open on the dome computer, another laptop), one froze the dome and the other released it,
  several times a second. A display now follows one page only: the one that linked last. The
  other is told, and says so ("Another Apsis window has linked to dome display … and drives it
  now"). With a single page linked, the frozen picture was checked pixel for pixel and does
  not change, whatever the operator does.
- **The same with one laptop linked: the link was dropping.** Each computer took six seconds
  without a word from the other to mean it had gone. A pause of that length on either one (the
  dome computer loading a world, compiling, or simply slow under a remote-desktop window) ended
  the link, and the dome display released Freeze: the dome set off after the operator's new
  view, and was frozen again when the link came back seconds later. At rest nothing shows,
  because the new view is the old one; it shows only while the operator moves. Measured over
  the network way between two browsers: with the dome computer's page held up for 7 s every
  15 s, the link dropped 4 times in a minute and each time the dome ran live for up to 3 s
  (263 live frames in a minute of Freeze). Now: no drop and no live frame in the same test. And
  when the link really is cut (a 20 s pause), the dome stays frozen until the operator's page
  is back and releases it. The link waits 15 s, does not blame the other end for its own
  pauses, and makes one connection at a time.
- **The dome's camera flew through planets, moons and models.** It now knows what is solid in
  the scene (the worlds near the camera, the Sun, the Moon, a selected craft's model) and goes
  round them, never nearer to a surface than the operator's own view is.
- **A long way is cut instead of travelled.** If the dome would need more than four seconds
  to reach the operator's view (at 6° a second: a turn of more than about 19°, or five times
  nearer or further), it does what a planetarium does: fades to black, and comes back at the
  new view about a second later. While the app is flying the camera somewhere (a click on a
  planet, a journey to another world, the autoplay) it cuts at once and comes back when the
  flight has landed. While the operator is dragging by hand it still follows calmly, and cuts
  only when the hand has stopped and the way left is long. A release from Freeze follows the
  same rule. Fastest turn and Idle drift are as they were.
- **A turn ends on the view.** The last few degrees used to creep in over two seconds; the
  dome now slows steadily and stops.
- **Keep it smooth now works on a slow graphics adapter.** It used to lower only the detail
  inside the picture, which hardly helps when the adapter is slow at filling a 4K screen
  (measured on a laptop's built-in graphics on a 3,840 × 2,160 output: 16 frames a second,
  17 after the old step). When less detail does not help, it now draws the whole output
  smaller (three quarters, then half of the screen's pixels) and stretches it to the window:
  55 frames a second on the same machine. The status line says so, for example "1,005 pixels
  across (50 % of the screen's size)". Switch Keep it smooth off for full sharpness at any
  frame rate.
- **A frozen picture keeps its shape** when the dome window is resized or its output changes
  size: it used to be stretched to the new shape.

To try at the dome: that a second laptop typing the same code takes the dome over cleanly;
whether four seconds is the right length for "a long way" (it is one number,
`LONG_WAY_S`); how the cut feels after a big drag.

### Changed on 7 Dec, the evening before the next session at the dome

- **The Earth from a ride-along** (open, Cupola, flight deck) is clearer. By day the sea is a deep
  blue and the clouds white, white-balanced for the sunlight where the craft is. By night the
  ground is dark and the cities are points of light. The craft's own orbit line and ground track
  are no longer drawn as a line down the middle of the open view.
- **The flight deck's** slot between the glare shield and the instrument panel is closed.
- A pass over the dome with the dome picture in one window, riding in each cabin: no errors.
  Frame rates could not be measured on the development machine that evening (its window was not
  on screen), so the frame rate is the thing to read at the dome (below).

**On the day, at the dome computer (Renderbox):**
1. Use an up-to-date Chrome or Edge, with hardware acceleration on (Settings, System). Open the
   site with `#display` there; it shows a five-character code. Type it on the operator's
   computer (Tools, Planetarium dome, Setup).
2. Make the dome display full screen (double-click it, or F11). The operator's link line then
   says what it draws: aim for "the dome 2,160 pixels across" or more and about 60 frames a
   second. Fewer pixels means the window is not full screen or the desktop is smaller than 4K.
3. Leave **Keep it smooth** on unless the line shows a steady frame rate at full detail; off
   draws full sharpness whatever the speed.
4. Before the audience comes in: ride along with the Space Station in each cabin, fly to Mars
   and back (the long way is cut through black), and try Freeze and Cut. **Reload the dome**
   restarts the dome computer's page from the operator's seat if anything looks wrong.
5. If the link will not open on their network, the fallback is the first session's: open Apsis on
   Renderbox itself and drive it there.

## What Apsis could do on a dome

Roughly in order of value for HPU, and of effort.

1. **"Tonight over High Point."** The sky view on the dome:
   - every satellite crossing the real sky above the planetarium, tonight;
   - the next ISS pass, a Starlink train if one is due, the arc of geostationary satellites
     across the south;
   - the clock run forward an hour in a minute.
   It slots straight into Fulldome Fridays, after the Starry Night sky tour.
2. **"The crowded orbit."** A 5–10 minute flight, built on the existing guided overview:
   - the whole Earth with 19,500 objects;
   - down to a single piece of Cosmos 2251 debris;
   - the geostationary ring;
   - the 2009 Iridium–Cosmos collision and the debris cloud it left (needs the "rewind of
     historic collisions" idea);
   - out to the solar system.
   It can run live or as a film for school groups.
3. **"How do you find two satellites about to collide?"** The hashing story as a dome lesson,
   for CS, physics and maths classes:
   - space cut into cells;
   - the 27-cell search drawn around a real object;
   - a live close approach;
   - the collision designer's impact and the cloud it leaves.
   Few planetariums can show an algorithm. This is where the project came from, and it is
   unique.
4. **Live events:**
   - a launch climbing to orbit on the dome while it happens;
   - an eclipse's shadow crossing the Earth;
   - an asteroid fly-by on its real path.
   The bell already finds these.
5. **The solar system with real spacecraft:** Voyager, Webb at L2, the Mars rovers on their
   driven paths. This overlaps Starry Night more, so it ranks lower, but the dissolve from
   the Earth to the solar system is striking on a dome.
6. **Interactive sessions:** a class or club drives it live, with an operator on the laptop
   taking requests ("show me Hubble", "what's above us right now?").

## The plan

### Step 0: first contact (done, Dec 2026)
- [x] Research the dome and the system (this document).
- [x] A live domemaster output with calibration, a real-sky mode and recording.
- [x] The first trial on the dome, run by the planetarium's director (4 Dec 2026).
- [x] The first working session at the dome, and a linked display for its two computers (4 Dec 2026).
- [ ] Answers to the open questions below (some were covered in the session; to be written in).

### Step 1: films that look right on a dome (about 1–2 weeks of work)
- **A 2–3 minute test film** at 2K, with slow moves (the whole Earth; the sky over High Point
  with the grid off; the move to the solar system and back), converted to the format the
  planetarium names (below).
- **A frame-exact film renderer.** A fixed time step per frame (1/30 or 1/60 s of simulated
  and camera time), each frame waits for the positions it needs, and frames are written as a
  numbered PNG sequence through the browser's folder access (Chrome) or a zip. It is perfectly
  smooth at 4K on any computer, however slow. Real-time recording cannot promise that.
- [x] **Names on the dome:** satellites, worlds, spacecraft and constellations, drawn in the
  fisheye, sized in degrees of dome.
- **Camera paths for films:** key views (an existing view, a selected object, a place) joined
  by slow, eased moves within the dome's motion limits. Saved as a small "show script" that
  can be edited and replayed. The autopilot and the guided overview become such scripts.
- [x] **A dome-safe motion mode** for live use: the dome's own calm camera, with Freeze (a still of the dome's picture until released) and Cut.
  Still open: slowing a *downward* move more than others (what makes people queasy fastest).

### Step 2: live on the dome (depends on their answers)
- **If they have a capture input (HDMI/SDI):** use a laptop's second output at the size they
  ask for, with the dome window full screen on it. Test the warp and blend with the grid.
- **If they take NDI (more likely on Digistar):** OBS captures the dome window and sends it as
  NDI. An NDI sender built into Apsis would need a small desktop wrapper; a browser alone
  cannot send NDI.
- **Operator comforts:**
  - a small live preview of the dome in the operator's window;
  - bookmarked views to jump between;
  - a presenter remote (the keys already pass through);
  - a "safe" switch that freezes the dome on a calm view if something goes wrong.

### Step 3: beyond HPU (product direction)
This is the planetarium side of the [vision](VISION.md#the-plan); the classroom side is there too.
- **A desktop build** (Electron or Tauri) that runs offline, holds its data, can send NDI or
  Spout, and can go full screen on a chosen display without a browser's limits.
- **Packaged show films** at 4K/60 for planetariums without live input, refreshed with new
  data. This is the kind of content the fulldome film market sells.
- **Integration with the big dome platforms:**
  - Digistar (Spitz's current system) has desktop streaming and Unreal integration;
  - OpenSpace runs on Digistar clusters and shows how a third-party real-time app gets there:
    <https://docs.openspaceproject.com/latest/using-openspace/installers/cosm.html>.
  - Multi-projector output through MPCDI warp files is the professional route.
- **A licence for planetariums and schools:** live data, the hashing lesson, shows.

## Open questions for the planetarium

1. Which system exactly?
   - Which SciDome model and version (XL Laser? IQ?), or has it moved to Digistar?
   - How many computers drive it?
2. Seating: one direction toward a front, or in circles? And is the tilt 23° or 15°?
3. Films:
   - Does it play third-party fulldome films?
   - At what size (2K, 4K), codec (MPEG-2, H.264, H.265, HAP), frame rate (30 or 60) and
     layout: one movie file, or a folder of frames?
   - How is a film loaded: through ATM-4, or Starry Night?
4. Live input:
   - Does the installation take a live video input (HDMI, SDI, a capture card, NDI, Spout),
     shown as a fisheye on the dome?
   - At what resolution and frame rate?
   - Could a laptop be plugged in for a test?
5. Their computers:
   - Could Chrome (or a small desktop build of Apsis) run on a show computer?
   - Do those computers reach the internet? Apsis loads fresh tracking data and, when zoomed
     in, map tiles; it can run from bundled data without a connection.
6. Time and people:
   - Is there a rehearsal slot for a first test, and who runs the console?
   - Do they have a Spitz/Cosm support contact who could advise on live input?
7. Content they would want: Fulldome Fridays, classes (which), school visits, the mobile dome
   (Digitalis Nightshade is another system to check).

## Turning a recording into a dome film

**Record** saves WebM (VP9). Planetarium players usually want something else, and a real-time
recording can have uneven frame timing, which `-r 30` fixes. Ask which format they want, then
convert with [ffmpeg](https://ffmpeg.org).

H.264 MP4 at 2K:

```bash
ffmpeg -i apsis-dome-2048.webm -r 30 -c:v libx264 -preset slow -crf 14 -pix_fmt yuv420p -movflags +faststart apsis-dome-2048.mp4
```

A numbered PNG frame sequence, which most fulldome players and editors accept:

```bash
mkdir frames && ffmpeg -i apsis-dome-2048.webm -r 30 frames/apsis_%05d.png
```

For 4K squares (4096²), plain H.264 is at the edge of what many players decode. Prefer the
format the planetarium names: often H.265, MPEG-2 or a frame sequence.

## Sources

- **HPU planetarium:** the HPU pages listed under "The Culp Planetarium".
- **Spitz and Cosm:**
  - <https://www.spitzinc.com/planetarium/>
  - <https://www.spitzinc.com/planetarium/service-support/>
  - <https://tech.cosm.com/products/projection-domes>
  - <https://blooloop.com/cosm-latest-version-digistar/>
- **SciDome software:**
  - <https://simulationcurriculum.com/spitz.html>
  - <https://planetarium.osu.edu/presenters/spitz-startup-and-shutdown>
- **SciDome models:**
  - <https://lochnessproductions.com/reference/primer/primer.html>
  - <https://www.avnetwork.com/systems-contractor-news/digital-projection-equips-4k-laser-full-dome-planetarium>
- **Fulldome standards:**
  - <https://imersa.org/guidelines>
  - <https://noirlab.edu/public/videoformats>
  - <https://paulbourke.net/dome/fisheye/>
  - <https://es.com/news/featured/60frames.aspx>
- **Precedent:**
  - <https://gaia.ari.uni-heidelberg.de/gaiasky/docs/master/Planetarium-mode.html>
  - <https://worldwidetelescope.org/use/planetariums/>
  - <https://github.com/lzl-cmd/dome-experiments>

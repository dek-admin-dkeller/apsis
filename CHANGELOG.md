# Changelog

What changed in each release of Apsis. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and version numbers follow
[Semantic Versioning](https://semver.org): a new feature raises the middle number, a fix the
last one. Each release is a tag (`v1.0.0`) on `main`, and the app shows its version in About.

The app's About links here.

## [Unreleased]

### Added

- **Launch windows in the picture:** a window being screened is drawn as it is worked out, the
  planner's (Tools, Launch windows) or the open launch card's. At the Earth each lift-off
  minute's climb strokes out from the pad as it is done, in blue when open, grey when closed and
  red for a crewed station; a faint line runs through the rockets at the moment being checked,
  and each closest approach shows once when it is reached. The chosen minute is brighter, with
  its closest approaches as white points. In the sky view the climb's arc draws itself from
  where it rises, with a tick for each minute and when it appears, is highest and leaves the
  sky. One line under the strip counts the lift-off times and the objects in reach. Any minute
  of the planner's strip can now be chosen to see it; Watch this launch is for an open one.
- **Settings → Display → Interface:** the size of the menus, the cards and the time bar on a
  computer, at 90, 100, 115 or 130 %, for a large or a small screen. The picture and the names
  in it keep their size.
- **"Use this computer as the dome"** on the dome's page (Tools → Planetarium dome): pressed on
  the computer wired to the projectors, that window becomes the dome display and shows its code,
  as opening the `#display` address does. A dome display now loads only what the dome shows:
  none of the lists and panels, and none of the services they ask (launches, the Deep Space
  Network, space weather). Its code card also says where the code goes now (Tools, Planetarium
  dome, Setup; it still said "Dome in the menu on the left").
- **Live in Tools.** On a computer, Tools now starts with **Live**, which opens the Live menu
  with every live list, as the bell's "All live lists" does; while something unusual is
  happening its row says how many ("2 now"). It has a pin like the other tools.

### Changed

- **The Earth from a ride-along is clearer.**
  - **By day:** the open sea is a deep, clear blue (it was nearly black, and the air over it a
    murky teal), and the clouds are white. They had come out tan under an afternoon Sun, because
    the picture is now white-balanced for the sunlight where the craft is, as a camera on the
    Station would be. Clouds stay brighter under a low Sun and have slightly softer edges; the
    reds of sunrise and sunset at the terminator stay.
  - **By night:** the ground is dark, as from the Station: the land a faint grey-blue shape (its
    daytime colors showed as a muddy brown) and the cities' lights the brightest thing, as
    points rather than smudges.
  - **No line down the middle:** the craft's own orbit and ground track run straight under the
    eye, and were drawn as one bright line from the horizon down the view. They are left out
    while riding along.
- **The flight deck has no gap** between the glare shield under the windscreen and the
  instrument panel (the outside showed through a 6 cm slot).
- **The home page's journey moves as you scroll:** each stop's picture starts a little close and
  settles to its frame as it comes up the page, like a camera pulling back, and its distance
  rides up over it a little more slowly than the page. It is done by the browser itself (no
  script), and is left out for anyone who asks their system for less motion.
- **Color the dots by** (Explore, Look) is now a list: one row for each choice, each with a
  short strip of its own colors (bands for kinds, a smooth ramp for a scale), the chosen one
  lit. It replaces the grid of buttons, where Data age sat alone on the last row. The
  interface also spells it color, not colour, everywhere you read it.
- **The menu column floats free.** On a computer the menu column, and a menu's sidebar beside
  it, no longer run from the top capsules to the bottom of the window: they have a height of
  their own, centred on the left with room above and below, and the Interface setting makes
  them taller or shorter as well as wider. For a short while the interface was drawn smaller
  by default (88 %); it is back to its usual size, and Settings → Interface at 90 % is about
  that smaller look. A touch screen keeps its finger-sized menus.
- **The interface steps back while riding along too.** In every view out of a craft (Open,
  the Cupola, the flight deck), left alone, the menus, the ride's banner and the craft's card
  dim and then fade away like everywhere else, so the view out of the window clears; any
  movement brings them back. The hover card over an object now fades with them, and once
  everything has faded the mouse pointer is hidden too.
- **The Cupola on the dome.** Riding along in the Cupola, the dome no longer fills with the Earth
  in every direction: the Earth through the windows is in front of the audience, and the
  Cupola's frames, its panelled skirt and the station beyond the hatch are above and behind
  them. The flat screen is unchanged.
- **The time capsule rests a little smaller.** On a computer, while it is not pointed at, the
  time capsule at the bottom is drawn slightly smaller, and grows back slowly and smoothly when
  the pointer reaches it. (For a short while the top capsules and the menu column did the same;
  they keep their size now.) Settings → Quiet time bar switches it off.

### Fixed

- **The solar system was blank** (10 Dec 2026): no stars, no Milky Way, no planets. JPL Horizons
  has answered zeros for Parker Solar Probe's position since 22 November, the download turned
  that into an orbit of empty numbers, and one position that is not a number made the whole
  picture's depth range meaningless. The app now leaves out a craft whose orbit cannot be used
  (and the depth range ignores any such position); the download carries Parker's orbit forward
  from its last real position, keeps a craft's previous orbit when Horizons cannot give a new one,
  and never writes an orbit that is not numbers.
- **"Go to Mars" goes to Mars.** The search gave the lift for "go to" or "fly to" only to cities
  on the Earth, so "go to mars" offered Marseille and left the planet out, and "go to jupiter"
  offered a satellite called JUPITER 3. Worlds and spacecraft beyond Earth orbit get the same lift now.
- **"Go to Paris" works from the solar system and other worlds.** A city chosen in the search
  away from the Earth did nothing on screen; it now goes back to the Earth and flies there.
- **The search finds Launch windows and the Planetarium dome.** "launch window" found the Wind
  spacecraft and "launch windows" found nothing; "dome" found Go home and Rome. Both tools now
  have rows of their own (on a phone, where there is no dome, the dome's row says it needs a computer).
  So does every other tool that had none: Asteroid fly-bys, Fireballs, Meteor showers, the Deep
  Space Network, Save a picture, Record a video (on or off), the Contact timeline, the Spacecraft
  catalogue, Take the tour, About and credits, and the Home page.
- **No more blurred band across the top and beside the time capsule** (Chrome, on Windows and on
  a Mac). The site blurred the wide, invisible strips that hold the capsules instead of the
  capsules themselves: the rules that switch the blur off were written twice, with and without
  the `-webkit-` prefix, and the build kept only the prefixed one, which Chrome does not read.
  Each is written once now, so the capsules are frosted as designed everywhere, a Mac included
  (the stopgap that took the blur away on a Mac is gone). While the interface rests, only the
  capsules fade, no longer the strips that hold them.
- **Riding along, the ground no longer goes black or a flat teal.** The sunlight's glint off the
  ground could come out as "not a number" on every pixel of land, which drew it black; under a
  low Sun the ground was underexposed and the blue of the air over it hid it (through the
  Cupola's window, a flat teal). The exposure now opens up under a low Sun, as an eye or a camera
  would, and the light of the air looking straight down is halved; the bright limb towards the
  horizon is unchanged.

## [1.1.0] - 2026-12-06

The update for the next review at the Culp Planetarium, in one release. It was built on the `dev`
branch in five steps, 1.0.1 to 1.0.5, kept below as they were written: the real sky and the
solar system at true scale; the dome computer, the 4K dome and the credits; the new menu and the
phone layout; satellite paths, launch windows and the 3D cabins; and the new home page and About.

## 1.0.5 - released in 1.1.0

A new home page and a new About and credits window, the fifth step towards 1.1.0. Below the live
globe, the home page is now a journey outwards in six pictures of the tracker, from two
satellites 5 km apart to Neptune 4.5 billion km from the Sun, each with its distance set large and
a logarithmic ruler down the side; then the dome, where Apsis runs, everything it does, and where
its data comes from. About and credits has the same look, with a row of sections and every
credit's licence beside it.

### Changed

- **The home page's opening screen** has a new headline, "Everything up there, exactly where it
  is.", and three short lines under it: every tracked object screened as it moves, the planets and
  moons at their true size and distance, and where it runs. The live globe still shows through it
  as soon as the Earth's maps have arrived.
- **A journey outwards in six pictures.** 5.14 km (a close approach), 417 km (the Space Station),
  763 km (the ground from a satellite's height), 14,493 km (the whole catalogue), 169 million km
  (Mars) and 4.5 billion km (the solar system), each the tracker itself at that distance, with
  what Apsis does there. A ruler down the left marks where each sits on a logarithmic scale. On a
  phone each picture has a crop of its own, and every picture loads only as it comes near the
  screen, so none of them delays the globe.
- **The screening, explained on the page.** A drawing of the grid (an object's cell and the eight
  around it, what is measured and what never is) and the benchmark for 1,000, 10,000 and 19,572
  objects: distance checks and time, every pair against the grid.
- **"How the screening works" opens in a window** above the page, from the screening section and
  the footer: the eight scenes with the real code and the live demo, with the same arrows, swipes
  and full-screen button as before. Escape closes it.
- **Shorter and plainer below the journey:** the dome, where Apsis runs (a classroom or a talk, a
  desk, a phone), an index of every feature by name, the sources, and the motto, "The closest
  approach to everything." The screens with tabs, the row of spacecraft, the feature cards, "Who it
  is for" and the section about the name are gone (the name's meaning is a line in the footer, and
  every model is still in Tools, Spacecraft catalogue, which the page links to).
- **One typeface and one colour on the home page:** Inter, with its optical sizes, on black; the
  tracker's blue marks only what is live or chosen (the live dot, the ruler's marks, the focus).
- **About and credits** is a larger window: the name, the version and the motto at the top, a row
  of sections (About, Live data, The sky, The Earth, Other worlds, Worked out in the app, Built
  with, This copy, Your privacy) with the one being read marked, and every credit a row with its
  licence at the right. On a phone it is a sheet nearly as tall as the screen, its sections
  scrolling sideways. Every credit, link and line it had is still there.

## 1.0.4 - released in 1.1.0

The fourth step towards 1.1.0: what the 1.0.3 speed pass found and left, and three new things
(satellite paths in the sky view, launch windows that keep clear of what is already in orbit,
and a new Cupola aboard the Space Station).

### Added

- **Satellite paths in the sky view.** Every satellite above the horizon leaves a streak along its path, like a long-exposure photograph, and the selected one's whole pass is drawn from horizon to horizon with its times (Layers → Satellite paths, or Paths in the sky view; off by default).
- **Launch windows that keep clear of what is in orbit.** Each upcoming launch shows its window
  as a strip of lift-off times: open ones in blue, closed ones in grey (red where the closure is
  a crewed station). Its card's Mission tab lists every closure with the objects the climb would
  pass, how close and how long after lift-off; click one to select it. Tools → **Launch windows**
  plans a launch of your own (one of seventeen launch sites or a pad from the launch list, an
  orbit, a day and a window), screens it, and flies the modelled climb at an open minute. The
  distances are the US rule's (14 CFR 450.169: 200 km from crewed stations, 25 km from
  satellites, 2.5 km from debris, from 150 km up to three hours after lift-off), and the
  screening is the tracker's own spatial hash, run in a worker: every 30 s of the window, the
  climb against everything in orbit for three hours. "With the sky of 2016" counts the same
  window against today's catalogue without what was launched, or broken up, since then. The climb is Apsis's model and public orbits
  carry no uncertainty; the card says so, and that real screening uses both.
- **Hide a card without letting go.** On a computer, the chevron beside a card's × (or I)
  slides the card away to the right edge and leaves a small tab with its name: the picture has
  the whole width, and the object stays selected. The tab (or I again) brings the card back as
  it was, on the same tab and scrolled to the same place. Choosing something else brings it
  back too, except while stepping through a search's results with the bar at the bottom.
- **The view out of a spacecraft, on every screen.** Riding along, a flipper in the banner (or
  the B key) chooses what you look out of: Open (nothing in the way, as before), the Space
  Station's Cupola (straight down at the Earth through its seven windows) or a flight deck like
  the Space Shuttle's (the horizon ahead in the windscreen). The choice is remembered, and a
  dome shows the same.
- **Cabins modelled in 3D at their real size**, lit by the Earth below, the Sun through a window
  when it is in one, and the cabin's own lamps and screens. The Cupola follows ESA's figures:
  an 80 cm round window and six trapezoid windows in machined frames with bolts, the shutters
  outside, handrails, and the robotic workstation with its two laptops and hand controllers.

### Changed

- **The planetarium dome and the close-approach monitor are in Tools.** The menu column is
  shorter (Explore, Tools, Layers, the views, Settings, Help): the dome (on a computer) and the
  monitor are rows of Tools, each with a pin to keep it one click away in the time bar. C still
  switches the screening on and opens the monitor, and a dot on Tools says a dome is on. On a
  phone the monitor moved from More to Tools.
- **T opens Tools**, like O for Explore and L for Layers, at every place. The camera lock moved
  to K.
- **The Earth from low orbit looks like the real thing.** Riding along below 1,500 km the
  ground has its clouds again (the sharp close-up ground had hidden them), with their shadows,
  the blue of the air thickening into a bright limb at the horizon, the Sun's glint on the sea
  and city lights in points at night, and the picture is exposed for the bright Earth as
  footage from orbit is. It was dark, flat and cloudless.
- **The dome's cabins are the same 3D models**, drawn by each of the dome's cameras, in place of
  the painted ones. The dome page's "Looking out of" is gone: the dome looks out of whatever
  the ride-along does. The "Aboard a spacecraft" buttons stay.

### Fixed

- The search at the top of a computer's screen is a little wider, so its "/" key no longer
  covers the end of the word "Search". On a touch screen, which shows no key, it is narrower.
- The designer's dashed preview orbit no longer stays on the globe after Tools is closed; it
  comes back when the designer is opened again. A spacecraft you launched stays where it is.
- A computer's clock no longer says how far it is ahead or behind twice ("65 min ahead" under
  the time and again in place of the date): the second line was meant for phones only.
- Times no longer end in a zero: "1 h" rather than "1 h 0 min", "2 h" rather than "2 h 0 m" in
  the launch countdowns and the age of the tracking data, and a monitor away from the Earth
  says a pass is "in the next 24 hours" rather than "in 24 h 0 min".
- **Names step out of the way of the controls.** Constellation names (CANIS MAJOR on the
  status line), satellite name tags and the names of worlds and craft away from the Earth no
  longer lie over the status line, the time bar, the top capsules, the menu or a card: they
  fade out there, and a world's name moves above its dot when it can.
- The home page no longer works on every frame while its row of spacecraft stands still: the
  row's glide runs only while it moves, which saves power on a laptop left on that page.
- **Less graphics memory.** The Earth's day map was held twice when visiting the Earth from
  the solar system (three times on High quality), and the cloud map took four times the room
  it needs. The Earth away from the tracker now wears the globe's own map, and the clouds are
  stored as the one channel they are: about 43 MB less on the graphics card, 85 MB on High.
- **Riding along, the craft's own parts no longer float in the view.** The Space Station's other
  catalogued pieces and the ships docked to it showed as glowing dots and names round the eye.

## 1.0.3 - released in 1.1.0

A new menu on a computer, the third step towards 1.1.0: the layout and where everything
lives, the card of whatever is selected, the dome's controls and every other window in the
new look, and the same design on a phone and a tablet.

### Added

- **A new phone layout.** One capsule at the top (the mark, the path, search and share) and
  a tab bar at the thumb with the same menus as a computer: Explore, Live, Tools, Layers and
  More (Monitor, Settings, Help). Each opens a sheet that floats above the bar and can be
  dragged to any height or tucked away. The round buttons at the right edge and their menu
  are gone; everything they held is in a menu or a pill.
- **Phone: a time pill.** Play or pause, the clock, the speed and Live in one small pill. When
  the clock is not the present it turns amber and says how far it is in words. A tap on the
  clock opens the scrubber, the steps, the date and every speed.
- **Phone: a place pill.** It says where you are and opens this place's views (Sky view among
  the Earth's), the card of the world you are at, and every world as a small globe.
- **Tablets.** The menu column fits a tablet on its side, the key hints are hidden on touch
  screens, and on a narrow screen the card steps aside while the sidebar is open.
- **A world's and a craft's card** show their distances and speeds as large figures, like a
  satellite's card.
- **The same menus at every place.** The column on the left (Explore, Live, Monitor, Tools,
  Layers, Settings, Help) is the same at the Earth, at every other world and on the solar
  system. The planetarium dome, the autopilot tour, pictures and video, the layers and the
  settings can now be reached from anywhere, not only at the Earth.
- **Earth-only items take you there.** What exists only at the Earth (the lists of satellites,
  the designer, constellations and so on) stays in the menu everywhere with a small "Earth"
  tag. Choosing one goes to the Earth and opens it on arrival.
- **Live**, a menu for what is happening now and what is coming up, followed by every live
  list as a row: visible tonight, meteor showers, fireballs, launches, newest in orbit,
  satellite trains, orbit changes, lowest orbits, the Deep Space Network and asteroid fly-bys.
- **Tools**, a menu for the autopilot tour, save a picture, record a video, constellations,
  growth by year, the contact timeline, the spacecraft catalogue and the designer, with a
  field to filter them.
- **Pins.** Each tool has a pin. A pinned tool sits in the time bar at the bottom, one click
  away. Save a picture is pinned to begin with.
- **Help**, a menu for How it works, the tour, keyboard shortcuts, About and credits, and the
  home page. The `?` key opens it.
- Explore on the solar system lists the spacecraft in flight round the Sun, and shows the
  worlds as a grid of globes when asked.
- A filter field in Layers.
- **On an object's card:** its period beside altitude and speed, the speed in km/h as well,
  what it is flying over in words ("Over the North Pacific"), the next pass over your ground
  station with its time and height, and how many people are aboard a space station.
- The dome's controls say what is being driven and its picture in one line ("Linked to dome
  display G9U8D", "4K, 60 frames a second").

### Changed

- **A new layout on a computer.** Two small capsules at the top (the logo, the search and the
  path on the left; share and full screen on the right), one labelled column of menus on the
  left, and a menu opens as a sidebar joined to it. The picture moves over to stay in the
  middle of the room that is left.
- **A new look.** Graphite surfaces, white for what is selected, one blue for what is on, red
  only for alerts and one warm tone for a clock that is not at the present. The typeface is
  Manrope. Labels are in sentence case. A control under the pointer grows a little and nothing
  glows.
- **Every item has one home.** The Objects panel's three tabs of tiles are gone: Browse became
  Explore, Activity became the rows of Live, and Tools became the Tools menu.
- Save a picture, Record a video and the autopilot tour moved from the top bar to Tools. The
  keys `P`, `M` and `A` work as before.
- About, keyboard shortcuts, the tour and the home page moved to Help. My location moved to
  Explore.
- **A slimmer time bar.** One capsule with the transport, the clock, the speeds, Now and the
  pinned tools. The day-long scrubber appears above it while the bar is pointed at. When
  there is little room only the running speed shows, and the others come back under the
  pointer.
- The date is written in words ("Sat 5 Dec 2026").
- **The status line** at the bottom is plain words on the picture: where the camera is on the
  left; the object count, the age of the tracking data and the frame rate on the right. The
  figures that used to sit in the top bar are here.
- **The dome's controls** are in two tabs: Show, for what is used during a show, and Setup, for
  what is set once for a room. While a dome is on, Freeze and Cut are a chip in the time bar
  at every place (it used to be a strip beside the menu).
- Layers are rows with switches, and Settings are flat groups with one line each.
- **The object's card** has a fixed header (short name, kind, star and close; the name;
  status, NORAD number and designator) and fixed tabs, and everything under them scrolls: the
  picture, three large figures, sunlight and position, the ground track, the view from your
  ground station, then the camera and drawing controls. The cards of a world, a spacecraft
  away from the Earth, a launch and a close approach are laid out the same way.
- The card's **Record** tab is now called **Facts**. The Wikipedia link moved from under the
  name to the foot of the card.
- **The ground track** is drawn on a calm two-tone map: one orbit back as a dashed line, two
  ahead in blue, the object as a white dot.
- **Charts** use the interface's colours: blue for the curve, white for now, grey for the
  rest, red only for the alert distance.
- **Freeze the dome is a switch**, so it is plain whether the dome is frozen. In the time
  bar's chip the button reads "Frozen" while it is.
- When the sidebar and a card are both open on a small screen the time bar keeps the whole
  time and the transport and drops the date, and the dome's chip sits just above it.
- How it works, Keyboard shortcuts (now in groups), About, Share, the spacecraft catalogue,
  the contact timeline, the tour, the autopilot's captions, the ride-along banner, the hover
  card, the search suggestions and the notices are all in the new look.
- **The menu is smaller.** The column, the sidebar, the cards, the capsules and the text in
  them take less of the picture on a computer (rows are 13 px, nothing under 12). A touch
  screen keeps its finger-sized buttons.
- **Live is a bell beside the clock.** It shows a red count only while something unusual is
  going on, and opens a short list of what is live and coming up, with the notifications
  switch. "All live lists" there opens the full Live menu. A phone keeps its Live tab.
- **The dome has its own button** in the menu column, where Live was, and its page opens
  straight from it. A small dot on the button says a dome is on.
- **The views of a place are one button** that names the view in use and opens the others
  under it. The number keys work as before.
- **The search is small until you want it:** an icon and one word that open into the field
  when the pointer rests on them, on a click or on "/". Escape closes it and clears it.
- **The solar system opens on the inner planets,** the Sun and the worlds out to Mars at a
  readable size. The whole system is the second view (key 2), from above the third. Stepping
  out from a world beyond Mars shows the whole system instead, with that world still in it.
- **On the solar system each planet's marker is a tiny picture of the planet:** a small globe
  with its own map, lit by the Sun from where it really is (so its phase shows), Saturn with
  its rings; moons and dwarf planets have smaller ones. Every body is still drawn at its true
  size, and every planet's marker is the same size, as the dot was. A planet seen close up gets
  its full map, and goes back to the small one when the camera leaves. **Layers → Planet
  pictures** off brings back the plain dots, the smallest mark.
- **Things move when they open and close:** the sidebar slides out of the column and back, a
  card comes in from the right, a menu's list steps aside for its section, popups grow from
  their button and the day's scrubber rises from the time bar. All of it is short, and all of
  it is off when the computer asks for reduced motion.
- The figure on a row of the Live menu says what it counts ("9 in contact", "11 this month").
- **The dome cuts to a view that is a long way off.** When the dome's camera would need more
  than four seconds to reach your view (a big turn, another world's side, a jump of scale on
  the solar system), the dome fades through black and comes back there about a second later:
  at once when the app is flying the camera (a click on a planet, a journey, the autoplay),
  and as soon as your hand stops after a drag. Shorter ways are still travelled calmly, and a
  release from Freeze follows the same rule. Fastest turn and Idle drift are unchanged.
- The dome's camera now stops on your view instead of creeping in over the last degrees.
- **Keep it smooth** on the dome now also works on a slow graphics adapter. When drawing less
  detail does not bring the frame rate back, it draws the whole dome output smaller (three
  quarters, then half of the screen's pixels) and stretches it to the window. On a laptop's
  built-in graphics feeding a 3,840 × 2,160 output that took the dome from 17 to 55 frames a
  second. The dome's status line says when it has done so.
- **A lighter start.** The page asks for 4 scripts before it can begin instead of 18, and the
  home page's two typefaces arrive with its stylesheet instead of after it. The worlds' small
  globes and the solar system, which nobody sees while the tracker loads, are made once it has:
  on a slow start their 41 small maps competed with the catalogue and the Earth's pictures. At
  1000× the time bar no longer rewrites every line each frame. Nothing on screen looks different.
- **Less graphics memory and less work per frame beyond the Earth.** The Earth on the solar
  system and as a place now wears the tracker's own city lights instead of a second copy (43 MB
  less on the graphics card, on every computer: the solar system is made ready while the
  tracker loads), and the planets' orbit lines no longer resend all their points every frame,
  only the few that move with the planet. Nothing on screen looks different.

### Removed

- The bell, the camera menu and the readouts in the top bar (each has a new home, above).
- The rate shown in the status line (the time bar shows it).

### Fixed

- **The controls fade when left alone, everywhere.** They dimmed only while a whole-Earth view
  was drifting, so not at Mars, not on the solar system and not after a flight to a place on
  the ground; the time bar never took part; and the fade was a blink, whatever length was
  set. Now four seconds without a touch dims them gently, a few seconds more fades them away
  over ten, and any movement brings them straight back. They stay while a menu, a card, the
  search or a tour is open.
- Clicking a spacecraft or rover at Mars, the Moon or another world no longer takes the camera
  into the planet: the craft, its model and the ground under it stay in the picture. A recent
  change had fixed a world's depth range on arrival, so it no longer followed the camera in.
- **A frozen dome stays frozen.** A dome display obeyed every page that had typed its code, so
  with two pages linked to it (a second window, a page left open on the dome computer, another
  laptop) one could freeze the dome while the other kept releasing it: the picture kept
  starting to follow and snapping back. A display now follows one page, the one that linked
  last, and the other is told.
- **A frozen dome stays frozen when the link between the two computers drops.** With one
  laptop linked to the dome computer, any pause of six seconds on either machine (a world
  loading, a busy dome computer) ended the link; the dome display then let go of Freeze, set
  off after your new view, and froze again a moment later when the link came back. A dome
  display now keeps Freeze until an operator's page releases it. The link itself is steadier
  too: it waits fifteen seconds before giving up, does not count a pause of its own as the
  other end's silence, and makes one connection at a time (a slow dome computer used to be
  sent a new call every three seconds, and ended with a dozen open).
- A short gap in the link no longer writes the dome display's code over the dome's picture,
  and the dome no longer blinks to black when the link comes back.
- **The dome's camera no longer passes through planets, moons, the Sun or a spacecraft's
  model.** It goes round them, and never comes nearer to a surface than your own view is.
- A frozen dome picture is no longer stretched out of shape when the dome window is resized.
- A link that opens the solar system beside a world shows that world in the path at the top.
- The tracking data's age and the orbit changes list say the site refreshes the data about every
  2 hours (they still said every 3).

## 1.0.2 - released in 1.1.0

Dome and About changes for the review at the Culp Planetarium, the second step towards 1.1.0.

### Added

- **Reload the dome.** With a dome computer linked, a button in the dome controls reloads the
  Apsis page on that computer (press it, then "Reload now?"), so the planetarium no longer
  needs a remote-desktop window to refresh it. The page links again by itself with the same
  code and comes back to the operator's view.

### Changed

- **A sharper dome, up to 4K.** The dome is drawn at every pixel of the screen that feeds it,
  up to a circle 4,096 pixels across. The limit used to apply to the longer side of the screen,
  so a wide desktop shrank the dome. The cube faces the fisheye is folded from grew to match
  (up to 3,072 pixels, from 2,048, which left the top of a 4K dome a quarter softer than its
  rim), and names are drawn sharper.
- The dome display no longer draws the ordinary view hidden under the dome's picture, which
  leaves its graphics card to the dome.
- **Keep it smooth** on the operator's computer now decides for a linked dome display as well.
  Off, the dome is always drawn at full detail.
- The dome's status line, and the operator's line for a linked display, say what is drawn in
  words: the size, how many pixels cross the dome (2K or 4K), and whether it is at full detail.
  A dome display whose window does not fill its screen says so.
- **About is credits only.** It lists every source Apsis draws on: live data, the sky, the
  Earth's maps, each map of another world with its source and licence, what the app works out
  itself, and the libraries.

### Removed

- The dome's view from the Sun.
- The list of updates in About ("What's new"). This changelog is the record, linked from About.

## 1.0.1 - released in 1.1.0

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
- **The solar system at true scale.** Every distance and every body's size use one scale
  (1 scene unit = 1,000 km), with positions kept in 64-bit and the scene re-centred on what the
  camera looks at. All 35 moons sit where they are about their planets, on their real orbits.
  Jupiter, Saturn, Uranus and Neptune are flattened as they are. Orbit lines are the ephemeris
  path itself and run through their bodies. `scripts/check-scale.mjs` (in `npm run check`) proves
  the proportions against the ephemeris and JPL Horizons. What still departs from true scale is
  listed in [docs/DATA.md](docs/DATA.md).
- **Markers for what is smaller than a pixel.** Each planet has a dot of a fixed size in its own
  colour, and each moon or dwarf planet a smaller white dot, which gives way to the real disc up
  close. The marker under the pointer grows a little. A click takes the nearest marker or name
  within 25 px (32 px by touch). A moon's marker and name appear once it is 20 px clear of its
  planet.
- A new layer, **Enlarge bodies (not to scale)**, off by default: planets ×300, the Sun and moons
  ×31, distances unchanged, and every name says by how much.

### Changed

- The generated faint stars, the hand-entered bright stars and figures, and the painted Milky Way
  are gone.
- The solar-system map no longer squeezes distance from the Sun or draws planets and moons at
  made-up sizes beside each other. Its orbits were always computed correctly; the drawing
  distorted them, which is what the review at HPU's Culp Planetarium noticed.
- Going to a planet is one smooth move (pull back, travel, close in), and the wheel zooms by a
  share of the distance to the surface.
- A spacecraft's card says its 3D model is drawn far larger than life.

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

[Unreleased]: https://github.com/dek-admin-dkeller/apsis/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/dek-admin-dkeller/apsis/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/dek-admin-dkeller/apsis/releases/tag/v1.0.0

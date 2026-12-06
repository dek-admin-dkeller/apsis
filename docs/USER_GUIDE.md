# Apsis user guide

Everything the app can do and where to find it. The live site is
<https://dek-admin-dkeller.github.io/apsis/>: nothing to install and no account.

> **Keeping this current:** every user-visible feature also has an entry in
> `src/ui/featureList.ts` (the home page's feature list is drawn from it). When a feature is
> added, changed or removed, update both in the same change.

## Contents

- [Getting around](#getting-around)
- [Finding and inspecting objects](#finding-and-inspecting-objects)
- [Close approaches and the hash grid](#close-approaches-and-the-hash-grid)
- [What is happening now](#what-is-happening-now)
- [Beyond Earth orbit](#beyond-earth-orbit)
- [From the ground and aboard](#from-the-ground-and-aboard)
- [Presenting and sharing](#presenting-and-sharing)
- [On a phone](#on-a-phone)
- [Settings](#settings)

## The layout

On a computer the picture has the screen and the controls float on it. Top left: the logo, the
search and the path of where you are. The search is small until you want it: rest the pointer
on it, click it or press `/` and it opens into the field; it closes again when it is empty and
you leave it, or on Escape. Down the left: one column of menus, **Explore** (`O`), **Dome**,
**Monitor** (`C`), **Tools**, **Layers** (`L`), then the view of the place, then **Settings**
(`,`) and **Help** (`?`). The view is one button that names the view in use; press it for the
other views of that place. A menu opens a sidebar beside the column; the same menus are there
at the Earth, at every other world and on the solar system. The selected object's card is on
the right. At the bottom is the time capsule, with the **bell** and the tools you pin to it:
the bell opens a short list of what is live and coming up, and **All live lists** there opens
the Live menu (wherever this guide says "Live → …", that is the way). A line of plain words
under everything says where the camera is, how many objects are shown and how old the tracking
data is. Leave everything alone for a few seconds and the controls dim, then fade away slowly,
at every place; any movement of the pointer or any key brings them straight back. They stay
while a menu, a card or the search is open. A phone has the same menus in its own layout: a tab bar, two pills above it and sheets (see [On a phone](#on-a-phone)).

## Getting around

The home page, moving the camera, time, and the keys that work everywhere.

| What | How |
| --- | --- |
| Home page | opens with the launch screen (the rocket climbs as the globe and catalogue load, an altitude gauge beside it filling with the progress), which lifts off to reveal the page; the page itself: the live globe as soon as its map has arrived (the objects, then the clouds and city lights, follow), real screens that change by themselves like a slideshow, how the search works, six of the 3D models, who it is for (a planetarium dome, a classroom or a talk, a desk, the real sky), everything it can do, and **Open the tracker**. Going in before the tracker is ready shows the loading screen until it is. **About** in the tracker's top bar (the round **i** on a phone) brings it back. Skipped on arrival for share links and when switched off in Settings |
| Look around | drag = rotate, scroll = zoom, right-drag = pan. Drag and zoom slow down as you get close to the surface |
| Home | the logo (or `0`) closes everything and returns to the whole Earth at the present time |
| Views | `1` `2` `3`, `5` (Earth with the Moon beyond it), or the view button under the menus on the left (it opens the list of views). Left alone, a whole-Earth view drifts slowly around the planet (Settings → Camera to switch off), and the controls around the picture dim and then fade away until the pointer moves again |
| Time | the bar at the bottom: drag the timeline to move up to 12 hours either way, pause (`Space`), 1× – 1000×, run backwards (`R`), step 10 minutes (`[` `]`), **Now** (`N`), or click the clock to type a date |
| Escape | closes one thing at a time, nearest first, at every world: an overlay, then the card on the right (an object's or a world's), then the panel on the left, and only then steps out (the Earth → the solar system beside it → the whole system) |
| Escape in full screen | Chrome and Edge: the app keeps Escape (hold Esc to leave full screen); on the whole solar system Escape leaves full screen |
| Tour | offered on the first visit and always available from Help (`?`) → **Take the tour** |
| How it works | on the home page, eight scenes from the question to the code that answers it (← / → whenever they are on screen, the arrows, a swipe on a phone, or full screen for presenting), with the real hashing code drawn from the source and live numbers; then the live demo, and a link to the full walkthrough (live trace, hash-table statistics, the look-ahead). Also reachable from the monitor panel |
| Other keys | `P` save a picture, `F` full screen, `H` hide the interface, `?` Help (the list of every key is Help → **Keyboard shortcuts**), `Esc` close / deselect |

## Finding and inspecting objects

Searching the catalogue, reading an object's card, and choosing what the globe shows.

| What | How |
| --- | --- |
| Search (`/`, or `Ctrl` `K` / `Cmd` `K`) | one field for everything. Type an object's name, nickname or catalogue number ("iss", "hubble", "25544"), a type ("telescope", "weather", "spacex", "chinese radar"), a place ("tokyo"), a time ("tomorrow 9 pm", "+90m", "now"), a speed ("100x", "pause") or an action ("monitor on", "launches", "sky view", "miles"). The answers come as one list under headings (Objects, Types, Places, Time, Actions), each row saying what it is or what it will do; Enter takes the first. Case, punctuation and spacing do not matter and small misspellings are forgiven ("hubbel"). Choosing a type shows only those objects on the globe and opens a bar to step through them one at a time, each selected with its 3D model (‹ ›, the arrow keys, a swipe along the bar on a phone); **Done** or Escape shows everything again and stays on the object in view. The chip in the field (or Home) also shows everything again. With nothing typed, the field lists one example of each kind |
| Inspect an object | click a dot, or find it in the search field. The camera flies to the object and locks on: dragging now turns the view around **it**, not the Earth (`T` unlocks). Where the catalogue files an object under a code, its title is the name people know, with the code after it: "Hubble Space Telescope (HST)" |
| The object's card | A fixed header (short name, kind, star, close; the name; status, NORAD number, designator) and four tabs. **Live**: the picture, altitude, speed and period in large figures, sunlight and what it is over, the ground track on a calm map (one orbit back, two ahead), range and direction from your ground station with the next pass, who is aboard a station, when it was last heard, then the camera and drawing controls and the altitude chart · **Orbit** shape to scale, orbital elements, speed and sunlight charts · **Passes** over your ground station with a sky chart · **Facts** owner, launch, size, a Wikipedia summary and the raw element record. At the foot of the card there is always a link to Wikipedia: the object's article when one is known or found, otherwise Wikipedia's search for its name |
| Hover card | point at any dot for a small card: a photo or a 3D picture of it, what it is, who runs it, its height and speed now |
| Hover | pointing at an object shows a small card: picture, what it is, who runs it, height and speed |
| Explore (`O`) | what is here, and finding it. At the Earth: Find (notable objects, **My location**), Your watchlist, Show (what they are), where they fly and the height above the ground, and Colour by (type, orbit, altitude, owner, launch year, tilt or data age, with a line saying what the colours mean; dot size and glow); **Show everything** appears while anything is hidden, and the header counts the objects shown. At another world: its spacecraft, landing sites, passing asteroids and moons. On the solar system: the spacecraft in flight round the Sun, and the worlds as a grid of globes when you ask for it (the picture itself is the menu of planets) |
| Live | what is happening now and what is coming up (see "Live and coming up" below), then a row for each live list, with a figure where there is one: visible tonight, meteor showers, fireballs; launches, newest in orbit, satellite trains, orbit changes, lowest orbits; the Deep Space Network and asteroid fly-bys. A row opens its list in place; the menu's name above the title is the way back |
| Tools | Present: the planetarium dome, the autopilot tour, save a picture, record a video. Study: constellations, growth by year, the contact timeline, the spacecraft catalogue. Build: the designer. Type in the field to filter them. Each has a **pin**: a pinned tool sits in the time capsule at the bottom, one click away (the dome and Save a picture to begin with) |
| The same menus everywhere | every menu is there at the Earth, at another world and on the solar system. What exists only at the Earth (the lists of satellites, the designer, constellations …) carries a small **Earth** tag away from it: choose it and Apsis takes you to the Earth and opens it there |
| Help (`?`) | How it works (the walkthrough), Take the tour, Keyboard shortcuts, About and credits, and the home page |
| Filters | while any filter hides part of the catalogue (a type chosen in the search, the type and orbit chips, the height range, the year slider), an amber banner at the top of the globe says how many are shown and why, and **Show all** clears every one of them |
| Watchlist (`S`) | star an object in the inspector; it stays in Explore and keeps its name tag on the globe |
| Layers panel (`L`) | every layer is a small tile, lit while it is on, so the state of the picture reads at a glance: orbit path, ground track, coverage footprint, 3D model; clouds, atmosphere, coastlines and borders, country names (the largest from far away, more as you come closer), lat/long grid, day/night line, aurora, sharp ground, ground-station marker; stars, constellations, constellation borders, planets, names in the sky; screening cells (`G`). Name tags (off, well-known, as you zoom) are here too |
| Data age | inspector, Live tab: how old the object's orbital elements are, with a warning once they are stale, and its catalogue status. Explore → Colour by → **Data age** colours the whole catalogue the same way |
| Radio, last heard, Doppler | inspector, Live tab: when a volunteer ground station last received the object and on which frequency. Passes tab: its listed transmitters and the Doppler shift of one of them as heard at your ground station right now |
| People in space | who is aboard the ISS and Tiangong right now, in those stations' Facts tab (the Live tab says how many) |
| Spacecraft catalogue | Tools → **Spacecraft catalogue**: every 3D model on one page, grouped by where the craft work. Pick one to see it large and turn it round with the mouse or a finger (`←` `→` step through them); **Show one in orbit** selects an object of that kind in the tracker |
| Fresh data | the site refreshes its tracking data about every 2 hours, as often as CelesTrak publishes it. A tab you leave open notices (it asks its own site, at most every 30 minutes and only while visible), loads the new data at a quiet moment and says so in one line; what you had selected stays selected, and **Tracking data** in the top bar (how old the data is, e.g. "2 h 57 min old"; the download time on hover) starts again |

## Close approaches and the hash grid

The screening Apsis was built around, and the tools for exploring it.

| What | How |
| --- | --- |
| Close-approach monitor (`C`) | **Right now**: switch it on, set the alert distance; the pairs inside it are sorted into two lists — **Passing** (objects on different orbits crossing paths, with their passing speed) and **Flying together** (docked spacecraft, formations and launch trains, which are close all the time). A spacecraft that the catalogue lists as several objects, such as the Space Station with its modules and docked capsules, appears there once, under a **Joined** heading apart from the formations and trains, and clicking it selects the spacecraft instead of opening a pair. The counts in the top bar and on the globe are of the passing kind only. **Coming hours**: scan up to 24 hours ahead for predicted close passes. Click any pair to open the **close-approach view** (time keeps running live; the panel's replay and scrubber give a slow-motion or frozen look): both spacecraft as 3D models, their flight paths, the live distance between them, a range chart you can scrub, and a slow-motion replay |
| Screening cells in a close approach (`G`) | with a close approach open, the cells drawing is about that pair: the grid of occupied cells dimmed around them, one object's cell in cyan with an outline of the 27 cells its search covers, the other's in amber, both lit red while the two are inside the alert distance. The camera keeps both objects in view as they fly apart, and their flight paths are drawn as long arcs |
| Close-approach report | with a close approach open: **Report** opens a one-page summary to print or save as a PDF; **Data (CSV)** downloads both objects' positions, velocities and the range between them through the approach |
| Screening away from the Earth | the Monitor and **G** work at every world and on the solar system: the craft there go through the same hash grid as the Earth's objects (on the solar system the craft round the Sun, with cells of 1, 10 or 100 million km, true cubes like everything else there). Occupied cells are cyan, red where a pair is inside the alert distance; with a craft selected its own cell is amber, the 27 cells searched round it are outlined, and the panel says what shares that block |
| Designer | Tools → **Designer**: an orbit lab. Any of the 127 models and a mass; perigee, apogee, tilt, node, argument of perigee and start, with the orbit drawn as you drag; readouts of period, speeds, J2 plane drift, sun-synchronous (and a button to make it so), time in shadow, drag lifetime and Δv from a parking orbit. Launch it into the live catalogue and check what it passes in the next 24 hours. While it is in orbit, any other object's card has a quiet line, **Aim … at this**, that opens the collision course with that object as the target |
| Collision course | in the designer: target any object (select it, then Use the selected object), set when and from which direction (catch-up, crossing, head-on); the orbit that meets it is solved to metres under SGP4. Watch the approach in the close-approach view, the pair in their hash-grid cells; the last moments run in slow motion, the camera closing in until the two 3D models meet; at the moment, a flash and a cloud of fragments (NASA standard break-up model: energy, catastrophic or not, fragment counts) spreading along the orbit, screened by the same grid, with the passes it causes counted. A simulation in the page only; Clear simulation undoes it |

## What is happening now

Launches, passes, sky events and the live feeds, all in the Live menu.

| What | How |
| --- | --- |
| Live and coming up | the **bell** in the time capsule (on a phone, the top of the **Live** tab): spacecraft a Deep Space Network dish is talking to now, a launch in flight or about to lift off, an active meteor shower, then the next launches, asteroid and shower peak. A red count on the bell only while something is unusual; each row goes to it. **All live lists** opens the Live menu with every live list |
| Notifications | opt-in, the switch at the foot of Live: a browser notification when an alert starts (launch, eclipse, close asteroid, Station overhead), once each |
| Upcoming launches | Live → **Launches**: what is due to go up next, who is launching it and from where, with a countdown; the pads are marked on the globe and a click flies to one |
| Launch climbs | every launch with a known pad and minute (or, once it has flown, a time listed only to the hour, which the card then says) is drawn rising from its pad to orbit on an ESTIMATED path (pad, time and target orbit; no one publishes a rocket's live position), with T+, height, speed and stage, **Follow**, and a quiet **Webcast** / **Recording** link only when Launch Library lists one. In the launches list: **Preview / Watch / Replay the climb** (the clock moves to lift-off). A failed launch is drawn up to the moment it was lost when the reported cause says when (then a burst), otherwise not flown at all, and its card gives the cause; a partial failure flies and says so. Escape closes the card; pressing Live lets the camera go; each launch, in the list and on its card, links to its page on Space Launch Now (The Space Devs). Pointing at a rocket shows a small preview; clicking it (or choosing the launch in the bell, which also follows it) opens its **card**: the photo, the mission's goal, mission time, height, speed, time to orbit, the climb's milestones and how long it is shown, then Mission and Record tabs and every link. **Layers → Live launches** turns the rockets and paths off |
| New launches | objects launched in the last three days are brighter, mint, and named "New" (Layers → New launches) |
| Launch and re-entry feed | Live: **Newest in orbit** (grouped by launch), **Satellite trains** (recent batches still flying in a line; click to light one up) and **Lowest orbits** (next to come down) |
| Trains | Live → **Satellite trains**: a batch launched together and still flying in a line is lit up, framed whole and followed as it flies; a banner says which, and Done (or Escape, or Home) puts it away |
| Orbit changes | Live → **Orbit changes**: what differs between the two most recent downloads of the catalogue: orbits raised, lowered or tilted by more than drag and noise explain (possible manoeuvres), new objects, objects that are gone |
| Space weather and re-entries | Live → **Lowest orbits**: today's solar radio flux and geomagnetic activity from NOAA in plain words, and a rough "time left" beside each of the lowest objects |
| Visible tonight | the bright passes you could see with your own eyes in the next 24 hours from where you are (the satellite in sunlight, your sky dark), brightest first, with where to look. Pressing the button asks for your location if the ground station is still the built-in example. On a computer: Live → **Visible tonight**. On a phone it lives in the sky view: the small faded eye beside the cross opens the list over the sky, and tapping a pass moves the clock to just before it |
| The Station over you | with your location shared, Live gives the Space Station's next pass and raises an alert when it is about to rise high overhead |
| Asteroid fly-bys | Live → **Asteroid fly-bys**: every asteroid coming within 7.5 million km of the Earth in the next two months, soonest first: when, how far (in km or miles, and in Moon-distances), a size range and its speed. The row counts the next 30 days. The closest two dozen carry their real path from JPL (marked **3D**): click one to fly out and watch the asteroid pass the Earth. The rest move the clock to the closest approach |
| Fireballs | Live → **Fireballs**: the forty most recent bright meteors recorded by US Government sensors, with where each exploded, how high, and its energy in kilotons of TNT. While the list is open they are marked on the globe; click one to fly beside the spot and watch it come in on its measured path (or straight down where the path was not measured) and burst, with a card: roughly how large the rock was, its speed, height and energy |
| Meteor showers | Live → **Meteor showers**: which of the twelve main annual showers are active (on the simulated clock) and which come next, with each one's peak time for the year, best hourly rate, parent comet and the constellation it comes from. Click one to move the clock to its peak and see the shower's stream of dust coming at the Earth from its radiant, with a card |
| Eclipses and transits | during a solar eclipse the Moon's shadow darkens the globe and the track of its centre is drawn; Live lists the next solar and lunar eclipses (an alert while one is happening), a planet crossing the Sun, and the shadows of Jupiter's moons on the planet (routine); choosing one moves the clock to its peak and goes to where the shadow falls. Worked out in the app (`space/skyEvents.ts`) and checked against NASA's eclipse tables |
| Deep Space Network | Live → **Deep Space Network**: NASA's live list of which dish at Goldstone, Madrid and Canberra is pointed at which spacecraft, which way signals are flowing, how far away the craft is and the round-trip light time. Refreshed each minute while it is open |
| Aurora | Layers → Earth: tonight's aurora oval from NOAA's forecast, with the current geomagnetic activity |
| Growth by year | Tools → **Growth by year**: drag across the chart of launch years (or press play) and the globe shows only what had been launched by that year; the year's objects by kind beside it, and a reset chip while a year is in force |
| Constellations | Tools → **Constellations**: pick GPS, Starlink, Iridium and so on to draw all its orbits and a live map of how many of its satellites can see each point on the ground |
| Contact timeline | Watchlist → **Contact timeline**: when each of several ground stations can see each starred object over the next 24 hours |

## Beyond Earth orbit

The solar system, other worlds and the spacecraft working there.

| What | How |
| --- | --- |
| The solar system | the path in the top bar ("Solar system / Earth") is the way between places: click **Solar system**, or simply zoom out as far as a view goes and keep going. The camera pulls back, the satellites fade away, and the Earth is left as a world among the planets, each on the right side of the Sun for the date on the clock. There is no cut: for half a second both pictures are drawn and dissolved, with the Earth and the stars held still. Escape in the tracker, with nothing else to close, makes the same move. One more step out (Escape, a click on empty space) shows the inner planets, the view the solar system opens on: the Sun and the worlds out to Mars, large enough to read. Views: inner planets, the whole system, straight down. **Layers** works there too: orbits, names, moons, spacecraft and constellation names can each be switched off, or every craft named |
| True scale | the solar system is drawn in its real proportions: 1 unit of the picture is 1,000 km everywhere, distance from the Sun is not squeezed, every body has its real radius and every moon its real place about its planet. From any view that holds two planets, both are far smaller than a pixel, so each body has a **marker** of a fixed size on screen: a dot in the planet's colour, a smaller white dot for a moon or a dwarf planet, the amber dot for a spacecraft, a glow for the Sun. As the camera comes near, the marker fades into the real disc (from about 10 pixels across). Nothing is ever drawn larger than it is. A moon and its orbit appear once they are 20 pixels clear of their planet. Jupiter, Saturn, Uranus and Neptune are drawn flattened as they are. The one thing not at its true size is a selected spacecraft's 3D model, and its card says so |
| Finding and clicking | a marker and the name under it are one target (at least 24 pixels tall, 44 for a finger). A click that misses everything goes to the nearest marker within 25 pixels (32 for a finger); between a planet and its moon a few pixels apart, the planet. Under the pointer, the marker of what a click would choose grows a little, its name turns white and its card shows; on a touch screen, under your finger as it comes down. Only the marker grows, never the body itself. A click selects and the camera then goes there in one move (out, across, in), which takes longer the further it is and ends on the sunlit side. The wheel zooms by a share of the height above the surface, so it slows as you come close and never passes through |
| Enlarge bodies (not to scale) | **Layers → Enlarge bodies**, on the solar system only, off by default: planets and dwarf planets are drawn 300 times their size, the Sun and the moons 31 times (a Sun enlarged like a planet would swallow Mercury's orbit), and each moon is moved outward just enough to keep the true gap between its surface and its planet's. Every name says by how much ("Jupiter ×300"). Distances from the Sun stay true |
| Other worlds | on the solar system, click a planet or moon: the camera goes up to it and its name, distance and light-time are written under it. Press **Enter**, click it again or zoom in, and the camera carries on in while its moons and spacecraft appear. Every world has the same rail as the Earth: **Objects** (what is there), **Layers**, **Monitor** (close approaches among the craft there, now and over the next 24 hours, found with the same hash grid, which can be drawn), **Settings**, and views (whole, close, night side, moons; keys `1`–`4`). The logo puts the view of the world you are at back the way it starts. The Sun, every planet, Pluto and 21 moons can be visited |
| Spacecraft beyond Earth orbit | search for one ("webb", "voyager", "curiosity") or find it at its world. Fifty craft are placed from NASA JPL's trajectory data: the telescopes round the L2 point, orbiters and rovers at the Moon and Mars, Juno, the craft cruising between the planets, and the five leaving the solar system. The card shows the distance from Earth, the signal's travel time, the speed, and **In contact now** when one of NASA's deep-space dishes is talking to it this minute. An asteroid of the fly-by list can be followed along its real path past the Earth. A craft in orbit has the same **Orbit / Track / Footprint / 3D model** switches as a satellite, and its card adds the article's photo and opening lines, the period, lowest and highest point and tilt of its orbit. Historic **landing sites** (Apollo, Viking, Huygens …) are marked on the ground, each with its date and whether the Sun is up there now |
| Solar-system speeds | away from the Earth the time bar adds a day, a week, a month and a year a second; back at the Earth it returns to 1000× |
| From the Sun | away from the Earth the status bar gives the distance from the Sun (of the world you are at or beside, or of the camera on the whole solar system), in AU; long distances everywhere add AU, e.g. "25.9 billion km (173 AU)" |
| Rover paths | at Mars, the routes Curiosity and Perseverance have driven, from NASA's daily record; each rover stands at the end of its path (Layers → Rover paths) |
| Unseen sides | parts of Pluto, Charon, Triton, Uranus's five moons, Phoebe and Callisto were never photographed (the bundled maps hold one flat tone there). By default they are filled in with an educated guess: that world's own photographed terrain, mirrored north–south and turned half a turn, laid in off the main thread (`worker/unseen.worker.ts`). Layers → **Unseen sides** turns it off; the world's Facts tab says what is missing and why |
| Sharp ground | zoom in and the ground under the camera is redrawn from detailed NASA imagery, about sixteen times finer than the globe's own picture (Layers → *Sharp ground*). The same at the Moon, Mars and Mercury: come close and craters a few hundred metres across appear |

## From the ground and aboard

Standing under the real sky, or riding along with a spacecraft.

| What | How |
| --- | --- |
| Sky view (`4`) | the **Sky** button among the views on the left: stand at the ground station and watch objects cross overhead |
| Ride along (`V`) | from the inspector: sit on the selected object and look out from it. Drag to look around, scroll to zoom |
| Your location | Apsis asks once whether it may show where you are; **My location** in Explore does the same at any time. Only after a yes does the browser's own permission prompt appear. You are then a green dot, and passes and the sky view use that spot |
| Point your phone | on a phone, **Sky** (tap the place pill, bottom right, at the Earth) asks where you are (and, on an iPhone, for the motion sensors), then fills the screen with the sky: hold the phone up and it shows what is overhead in that direction. A faint cross in the corner closes it |

## Presenting and sharing

Hands-free tours, pictures and video, share links, and the planetarium dome.

| What | How |
| --- | --- |
| Autopilot (`A`) | a hands-free cinematic tour of the view; any key or click stops it. Away from the Earth the same button is the **guided overview**: the Earth with every tracked object, a real piece of Cosmos 2251 debris with its card, the geostationary ring, the solar system, the Mars Reconnaissance Orbiter, the Webb telescope, and the question the How it works scenes answer. Captions use live figures and the menus step aside (the cards it stops at stay); → and ← move between stops, any other key or a tap stops it |
| Picture and video (`P`, `M`) | Tools → **Save a picture**, or **Record a video** of the 3D view (with captions). Pin either to keep it in the time capsule (Save a picture is pinned to begin with); a recording shows red there and one more click stops it |
| Share | the share button at the top right opens a window made for showing to a room: a large QR code, the site's address in big type for an audience to type in (`dek-admin-dkeller.github.io/apsis`), and the full link, written out in full, that reopens the same object, close approach, time or camera position |
| Share links | `#launch=<id>&t=…` opens a launch climb at that moment, `#event=solar-2027-02-06` an eclipse at its peak, besides `#sat=`, `#pair=`, `#place=`, `#craft=` |
| Planetarium dome | the **Dome** button in the menu column (computers only; at the Earth, at every world and on the solar system). Its page has two tabs, **Show** for what is used during a show and **Setup** for what is set once for a room. **Open dome window** opens a second window that shows everything as a *domemaster*, the circular fisheye picture every fulldome system takes (the centre is the top of the dome, the bottom of the circle its front). Put it on the display or capture input that feeds the dome and double-click it for full screen; you keep working in your own window and the dome follows. **View here** shows the same picture over this window, for a single display or for trying the settings. **Record** saves it as a 2K or 4K square video to convert for a dome that only plays films. **Motion:** the dome has a calm camera of its own that follows yours no faster than **Fastest turn** (degrees a second); **Idle drift** slows the app's idle turning while the dome is on; **Freeze the dome** (a switch) keeps the dome's picture as a still whatever you do on your own screen (choose things, go aboard, change world, move the clock) and releasing it fades through black to your view; **Cut to my view** jumps there through a short fade. Aboard a spacecraft the scroll wheel zooms the dome's picture. **Picture:** **Names** drawn on the dome, **Hide orbit lines**, the output size (**Window** is every pixel of the screen it is on: a 4K screen gives a 4K dome), and **Keep it smooth** (lowers the detail when the frame rate drops; off, always full detail). The header of the controls says what is being driven and, in one line, its picture ("4K, 60 frames a second"); point at that line for how many pixels cross the dome and whether it is at full detail. **Aboard a spacecraft:** Space Station, Tiangong, Hubble or **Selected** rides along with that craft and gives the dome its view; **Looking out of** chooses the cabin painted round the view: **Cupola** (the Station's seven-window Cupola seen from inside, the Earth passing straight below), **Flight deck** (the pilot's seat, laid out like the Space Shuttle's: six forward windows with the Earth's horizon across them, the instrument panel below, two windows overhead) or **Open** (no cabin). **Step off** leaves. **While a dome is on**, a chip in the time capsule keeps Freeze and Cut on your own screen at every world, and **All controls** opens the dome's page; the dome's own picture never carries a button (in **View here** the chip moves to the corner of the window and fades when the pointer rests). During autoplay the dome fades through black between scenes. **A dome on another computer:** on the computer wired to the dome open the site's address with `#display` on the end and make the window fill the screen; it shows a five-character code. Type it under **A dome on another computer** on your own computer and press **Link**: the dome computer draws the dome itself, on every pixel of its screen, and follows what you do (place, selection, clock, layers, Freeze, Cut, every dome setting, Keep it smooth included). The link line says what it is drawing (its size, how many pixels cross the dome, detail, frame rate) and whether its window fills its screen. **Reload the dome** (shown while linked; press it, then **Reload now?**) reloads the page on the dome computer, which links again by itself: no remote-desktop window needed. Only small messages cross the network, directly between the two computers (WebRTC; the PeerJS public broker introduces them). Calibration: where the line of sight sits on the dome, field of view, dome tilt, turn, dot size, seats in a circle or facing the front, a calibration grid (`G` in the dome window); in the sky view the dome becomes the real sky over the ground station, level with the horizon. See [PLANETARIUM.md](PLANETARIUM.md) |

## On a phone

The phone layout and the gestures it adds.

| What | How |
| --- | --- |
| Phones | below 760 px the layout is built around the globe. At the top, one capsule: the mark, the path ("Solar system / Earth"), search and share. At the bottom, the tab bar: **Explore**, **Live**, **Tools**, **Layers** and **More** (Monitor, Settings, Help). Each opens a sheet that floats above the bar; drag it by its top to any height, or down to tuck it away. Left alone, once the globe starts its slow turn the controls dim until they are barely there, then go, and come back at the next touch. It can be added to the home screen and then runs full screen like an app |
| Phones: time | the small pill above the tab bar, on the left: play or pause, the clock, the speed (tap it for the other speeds) and **Live**. When the clock is not the present the time turns amber, the words under it say how far it is ("Paused, 4 min ahead") and **Now** brings it back. Tap the clock for the full controls: the day-long scrubber, the steps, the date and every speed |
| Phones: places | the pill on the right says where you are. Tap it for this place's views (at the Earth: Earth, Low orbit, GEO ring, Sky, Moon), "About" the world you are at (its card), and every world as a small globe, with the moons of the planet you are at and the whole solar system first. A two-finger tap on the picture goes up a level, like Escape |
| Phones: sky view | tap a satellite, the Sun, the Moon, a planet, a named star or a constellation for a small card; it closes after 8 s or at the next tap |
| The real sky | the sky behind every view is the real one: 15,556 stars to magnitude 7.0 from the HYG database, each in its measured colour and moved by its own proper motion to the date on the clock; the 88 constellations as the IAU draws them (**Layers → Constellations**), their official boundaries (**Layers → Constellation borders**, off at first) and names (**Names in the sky**); and the Milky Way from ESA's Gaia map. In the tracker the whole sky is turned to the date (precession), so a star is within 0.01° of where an almanac puts it, and the Sun, Moon and planets are placed from the same ephemeris as the solar system. The stars fade in a moment after the globe appears. Sources and accuracy: [DATA.md](DATA.md#the-sky) |

## Settings

| What | How |
| --- | --- |
| Settings (`,`) | one line per setting, in five groups: **Units** (kilometres or miles; local time, which is what the clock shows unless changed, or UTC), **Display** (rendering quality — Auto starts at Balanced, steps down to Fast if the frame rate drops and up to High on a computer that holds 60 fps —, frosted panels, fill in unseen sides of worlds, hover card, quiet time bar, home page on arrival), **Camera** (drift around the Earth, circle a selected object), **Ground station** (name, coordinates, use my location), **Data** (download current elements). Reset is at the foot |

## See also

- [How the spatial hash works](SPATIAL_HASHING.md): the algorithm behind the close-approach screening
- [Data sources, accuracy and limits](DATA.md): where every number comes from and how far to trust it
- [Apsis on a planetarium dome](PLANETARIUM.md): the dome output in depth

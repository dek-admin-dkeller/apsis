/**
 * Everything Apsis can do, in one list.
 *
 * The home page (src/ui/landing.ts) draws its "What it does" section straight from this
 * file, so this is the ONE place to describe a feature to visitors. When a feature is added,
 * changed or removed, edit its entry here in the same change — the page then cannot fall out
 * of date. Keep each line to what the visitor can do, in plain words, without overselling.
 *
 * `fresh: true` puts a small "new" mark beside a feature; take it off again after a while.
 *
 * (There used to be WHATS_NEW here too, a dated list of every visible change shown in About.
 * The owner had it taken out in 1.0.2: it had grown too long. CHANGELOG.md is the record, and
 * About links to it.)
 */

export interface Feature {
  name: string;
  text: string;
  fresh?: boolean;
}

export interface FeatureGroup {
  title: string;
  /** One sentence for the whole group, shown until the visitor points at one of its features. */
  summary: string;
  items: Feature[];
}

/** The pictures in the home page's showcase: real screens, retaken with `npm run shots` (scripts/shots.mjs). */
export interface Shot {
  file: string; // public/shots/<file>.webp — the names are set in scripts/shots.mjs
  tab: string;
  text: string;
  phone?: boolean; // a tall phone screen rather than a wide desktop one
}

export const SHOTS: Shot[] = [
  { file: 'sky', tab: 'The whole sky', text: 'Every tracked object at once, coloured by what it is, on a globe you can turn, zoom and run forwards or backwards in time.' },
  { file: 'object', tab: 'One object', text: 'Select anything to follow it: live readings, a 3D model beside a real photo, its path over the ground, and when its radio was last heard.' },
  { file: 'approach', tab: 'Close approaches', text: 'Two objects passing within kilometres of each other, each in its cell of the grid that makes the search fast.' },
  { file: 'ground', tab: 'Down to the ground', text: 'Zoom in and the surface sharpens from NASA imagery, with everything overhead still moving above it.' },
  { file: 'system', tab: 'The solar system', text: 'Zoom out and the satellites fade away, leaving the Earth among the planets, each where it is today, at true scale. The spacecraft out there are placed from NASA’s own trajectory data.' },
  { file: 'world', tab: 'Other worlds', text: 'Click a planet and go in: Mars with its orbiters and rovers, lit and turning as it is right now.' },
  { file: 'phone', tab: 'On a phone', text: 'The same tracker in your hand. Hold it up and it shows what is overhead.', phone: true },
];

export const FEATURES: FeatureGroup[] = [
  {
    title: 'See everything in orbit',
    summary: 'The whole catalogue on a live globe, down to the ground beneath it.',
    items: [
      { name: 'A live globe', text: 'Every tracked satellite, rocket stage and fragment, placed from public tracking data and moving in real time.' },
      { name: 'Country names', text: 'Names of the countries on the globe, as on a map: the largest from far away, more as you come closer, only on the side facing you.', fresh: true },
      { name: 'Sharp ground', text: 'Zoom in and the ground under you is redrawn from detailed NASA imagery, by day and by night. At the Moon, Mars and Mercury too.' },
      { name: 'Names and a hover card', text: 'Names appear as you zoom in. Point at any dot for a picture, what it is and who runs it.' },
      { name: 'Colour and filter', text: 'Colour the dots by type, orbit, height, owner, launch year or tilt, and hide what you do not need.' },
      { name: 'Search', text: 'One field finds an object by name, nickname or number, a place, a time or an action, and forgives a misspelling. Press / or Ctrl K.', fresh: true },
      { name: 'Search by type', text: 'Type “spacex”, “telescope” or “chinese radar” and choose the type: only those objects stay on the globe, and you step through them one at a time with their 3D models (‹ ›, the arrow keys, or a swipe on a phone). Done leaves you on the one you stopped at.', fresh: true },
      { name: 'The sky behind', text: 'The real sky: 15,556 stars in their own colours, the 88 constellations and their borders, the Milky Way as ESA’s Gaia mapped it, the planets, the Moon, and tonight’s aurora over the poles.', fresh: true },
      { name: 'Satellite paths in the sky', text: 'In the sky view, every satellite above the horizon leaves a streak along its path, like a long-exposure photograph of the night sky: in its own colour, faint where it is in the Earth’s shadow, and longer as time runs faster. Select one and its whole pass is drawn from horizon to horizon, with a tick every minute, the way it is going and the times it rises, is highest and sets. Whatever the filters hide leaves no streak, and the dome shows them too.', fresh: true },
      { name: 'Views and time', text: 'Whole Earth, low orbit, the geostationary ring, Earth with the Moon. Pause time, run it backwards, or up to a thousand times faster.' },
      { name: 'Growth by year', text: 'Drag across a chart of launch years, or press play, and the globe winds back to 1957: only what was launched by then stays.', fresh: true },
      { name: 'Data age', text: 'Colour every object by how recently its orbit was measured, so stale ones stand out.', fresh: true },
      { name: 'Live and coming up', text: 'The bell beside the clock (the Live tab on a phone) lists what is happening now — spacecraft in contact with NASA’s dishes, a rocket lifting off, an active meteor shower — and what is next. Choose one to go and see it.', fresh: true },
      { name: 'A filter you cannot miss', text: 'While anything is hidden, a banner at the top says how many objects are shown, what is hiding the rest, and puts everything back in one click.', fresh: true },
      { name: 'Always current', text: 'The tracking data is refreshed about every two hours, as often as CelesTrak publishes it, and a tab you leave open picks up the new data by itself.', fresh: true },
    ],
  },
  {
    title: 'Follow one object',
    summary: 'Pick anything and stay with it: where it is, what it is, and what it can see.',
    items: [
      { name: 'Inspector', text: 'A card for whatever is selected: height, speed and period, the path over the ground, the next pass over you, the shape of the orbit, its facts (owner, launch date, size) and a link to its Wikipedia article. The chevron beside its × (or I) hides it for the whole picture, and it comes back as you left it.' },
      { name: '3D models and photos', text: '127 kinds of spacecraft, landers and rockets modelled in 3D: every spacecraft beyond Earth orbit and nearly every landing site has its own, from Gaia and JUICE to Viking, Lunokhod and Apollo’s lunar module, and the big satellite fleets too. Beside a real photo where one exists.', fresh: true },
      { name: 'Ride along', text: 'Sit on a satellite and look out from it: with nothing in the way, from inside the Space Station’s Cupola looking straight down at the Earth, or from a flight deck with the horizon ahead. The cabins are modelled at their real size and lit by the Earth, the Sun and their own lamps; the Earth below has its clouds, the blue of its air and the Sun’s glint on the sea.', fresh: true },
      { name: 'Passes over you', text: 'When it will next cross your sky, and the path it will take across it.' },
      { name: 'Watchlist and contact timeline', text: 'Star the objects you care about and see when ground stations can reach each of them.' },
      { name: 'People in space', text: 'Who is aboard the International Space Station and Tiangong right now.' },
      { name: 'Last heard', text: 'When a volunteer ground station last picked up its radio, and from where.', fresh: true },
      { name: 'Radio and Doppler', text: 'The frequencies it transmits on, and how far the signal is shifted by its speed as it passes you.', fresh: true },
      { name: 'Freshness and orbit changes', text: 'How old its tracking data is, and whether its orbit has been raised or lowered since the last update.', fresh: true },
    ],
  },
  {
    title: 'Watch for close approaches',
    summary: 'Which objects are near each other now, and which will be in the coming hours.',
    items: [
      { name: 'Monitor', text: 'Every object is checked against every other about once a second. Pairs are sorted into those crossing paths and those that simply fly together, and a station’s docked parts count as one spacecraft.' },
      { name: 'Close-approach view', text: 'Both objects in 3D, their flight paths, the distance between them as it changes, and a slow-motion replay.' },
      { name: 'Coming hours', text: 'A scan up to 24 hours ahead for predicted close passes.' },
      { name: 'Screening cells', text: 'The grid that makes the search fast, drawn in space around the objects it is sorting.' },
      { name: 'Report and data', text: 'Save any close approach as a one-page report to print, or as a table of numbers.', fresh: true },
    ],
  },
  {
    title: 'Go beyond Earth orbit',
    summary: 'Zoom out of the Earth into the solar system, and into any other world in it.',
    items: [
      { name: 'The solar system', text: 'Zoom out, or press Escape, and the satellites fade away, leaving the Earth among the planets, each on the right side of the Sun for today’s date.', fresh: true },
      { name: 'True scale', text: 'The solar system is drawn in its real proportions: every distance, every size and every moon’s place. From far off a planet is much smaller than a pixel, so each has a marker of a fixed size that gives way to the real disc as you come near. Nothing is drawn larger than it is.', fresh: true },
      { name: 'Enlarged bodies', text: 'One switch draws the planets 300 times their size and the Sun and moons 31 times, so that all can be seen at once. It is marked not to scale, every name says by how much, and the distances stay true.', fresh: true },
      { name: 'Guided overview', text: 'Press play on the solar system for a hands-free tour of what Apsis does: the Earth’s tracked objects, a real piece of debris, the geostationary ring, then out to the planets, an orbiter at Mars and the Webb telescope. → and ← move between stops; any other key stops it. The menus step aside while it plays; the cards it stops at stay.', fresh: true },
      { name: 'Other worlds', text: 'Click a planet or a moon, then go in: the Moon, Mars, Jupiter and its four big moons, Saturn and its rings, out to Pluto, each lit and turning as it is right now.', fresh: true },
      { name: 'Thirty-five moons', text: 'Every moon that is round or well known, from Phobos to Pluto’s Hydra, each where it really is today. Twenty-one are mapped from NASA’s pictures and open to visit.', fresh: true },
      { name: 'Unseen sides', text: 'Parts of Pluto, Charon, Triton and Uranus’s moons have never been photographed. They are filled in with an educated guess made from each world’s own photographed terrain, and each world’s card says what is real; one switch shows them as a plain tone instead.', fresh: true },
      { name: 'Spacecraft out there', text: 'The Webb telescope, the orbiters and rovers at Mars, Juno, the Voyagers: fifty craft placed from NASA’s own trajectory data, with how far away each is and how long its signal takes.', fresh: true },
      { name: 'In contact now', text: 'A green mark on any craft that one of NASA’s deep-space dishes is talking to this minute.', fresh: true },
      { name: 'Asteroids passing', text: 'Follow a near-Earth asteroid along its real path as it goes past.', fresh: true },
      { name: 'Rover paths', text: 'The routes Curiosity and Perseverance have driven, drawn on the Martian ground from NASA’s daily record, with each rover standing where it is now and how far it has gone.', fresh: true },
      { name: 'Search where you are', text: 'At another world, what is there comes first: at Mars, “curiosity” or “orbiter” finds Mars’s own before anything else.', fresh: true },
      { name: 'Landing sites', text: 'Where the Apollo crews, the Vikings and the other historic landers came down, each with its date and whether the Sun is up there now.', fresh: true },
      { name: 'A full card for every craft', text: 'A photo, what it is for, its orbit, how far its signal has to travel, and switches for its orbit, its path over the ground and the ground that can see it.', fresh: true },
      { name: 'Close approaches at every world', text: 'The same screening as round the Earth, on the craft at Mars or the Moon and on the craft out between the planets: who is nearest whom now, the closest passes of the coming day, and the grid that finds them (G), with the selected craft’s cell and the 27 cells searched round it.', fresh: true },
      { name: 'Time for the solar system', text: 'Away from the Earth, run time at a day, a week, a month or a year a second and watch the planets go round.', fresh: true },
      { name: 'Views of every world', text: 'The whole of it, low over the day side, the night side, or far enough back to take in its moons.', fresh: true },
      { name: 'Your choice of what is drawn', text: 'Planet orbits, spacecraft orbits, names, moons, spacecraft, landing sites and constellation names can each be switched off, on the solar system as at any world.', fresh: true },
    ],
  },
  {
    title: 'Explore',
    summary: 'Whole constellations, what was launched lately, your own satellite, and ways to show others.',
    items: [
      { name: 'Constellations', text: 'All of GPS, Starlink or Iridium at once, with a live map of how much of the ground each can see.' },
      { name: 'Launches, trains and re-entries', text: 'The newest objects in orbit; freshly launched batches still flying in a line, shown whole and followed as they fly (Done puts them away); and the lowest orbits, which will come down next.' },
      { name: 'Designer', text: 'An orbit lab: pick any of the 3D models and a mass, shape the orbit with the preview drawn live, and read the physics (how fast the Earth’s bulge turns it, whether it is sun-synchronous, time in shadow, how long drag leaves it up, the Δv to get there). Launch it among the real objects and see what it passes; select any other object and its card offers to aim yours at it.', fresh: true },
      { name: 'Collision course', text: 'In the designer, choose any object as a target, when and from which direction: Apsis solves the orbit that meets it, shows the approach in its hash-grid cells, slows the last moments down until the two 3D models meet, and at the moment of impact a cloud of fragments (NASA’s break-up model) spreads along the orbit while the same screening counts the close approaches it causes. A simulation in your page only.', fresh: true },
      { name: 'Planetarium dome', text: 'Show Apsis on a planetarium dome: a second window draws everything as the round fisheye picture domes are fed with, or records it as a 2K or 4K video for a dome that plays films. The dome follows your own window calmly, turning no faster than you allow, and can be held still or cut to a new view; names are drawn on the dome, orbit lines can be left off it, and it is drawn on every pixel of the screen that feeds it, up to 4K. In the sky view the dome becomes the real sky over your ground station. Aboard a spacecraft puts the audience on the Space Station, Tiangong, Hubble or any satellite, looking out of whatever the ride-along looks out of: the Cupola’s seven windows, a flight deck, or nothing in the way. Every control stays on your own screen: the dome’s picture never carries a button. And the dome can be drawn by another computer: open the #display address on the one wired to the projectors, type its code on yours, and it follows everything you do; a button on yours reloads it when needed.', fresh: true },
      { name: 'Autopilot and recording', text: 'A hands-free tour of the highlights. Save a picture or record a video of what you see.' },
      { name: 'Share', text: 'A QR code, the site’s address in large type for an audience to type in, and the full link that reopens exactly what you are looking at.' },
      { name: 'Visible tonight', text: 'The bright passes you could see with your own eyes in the next 24 hours from where you are, and where to look. On a phone it opens inside the sky view.', fresh: true },
      { name: 'Upcoming launches', text: 'What is due to launch next, with a countdown and the pads marked on the globe.', fresh: true },
      { name: 'Watch a launch climb', text: 'A rocket rising from its pad to orbit on the globe, live as it launches: an estimated path from the pad, the time and the target orbit, with its height, speed and stages, the booster flying back to land, the webcast when one is listed, and a link to the launch’s own page. Preview any upcoming launch, replay a recent one, share the moment, and see the real objects once tracking has caught up. A launch that failed is shown as far as it got, with the reported cause; one in flight whose time is listed only to the hour is drawn from that time and says so. Point at a rocket for a preview; click it for its card: the photo, the mission’s goal, time to orbit and the climb’s milestones, the mission and its record, and links. Layers → Live launches turns them off.', fresh: true },
      { name: 'Launch windows', text: 'Which minutes of a launch window keep clear of what is already in orbit. Each upcoming launch shows its window as a strip, open minutes in blue and closed ones grey (red where it is a crewed station), and its card lists each closure: what the climb would pass, how close and how long after lift-off. In Tools, plan one of your own (a launch site, an orbit, a day and a window) and watch the climb at an open minute. Screened with the same spatial hash as the monitor, at the distances of the US launch rule; the climb is Apsis’s model, and real screening also uses the operator’s trajectory and the uncertainty public data lacks.', fresh: true },
      { name: 'New launches', text: 'What went up in the last three days stands out: brighter dots and a “New” name, until the novelty wears off.', fresh: true },
      { name: 'Orbit changes', text: 'Which satellites have raised or lowered their orbits since the data was last refreshed, and what is new or gone.', fresh: true },
      { name: 'Space weather and re-entries', text: 'How active the Sun is today, and roughly how long the lowest objects have left.', fresh: true },
      { name: 'Spacecraft catalogue', text: 'Every 3D model on one page. Pick one to turn it round, read what it is, and go and find one in orbit.', fresh: true },
      { name: 'Asteroid fly-bys', text: 'The rocks passing the Earth in the coming weeks: when, how far away in kilometres and Moon-distances, how big and how fast. The closest two dozen (marked 3D) have their real path from NASA JPL: choose one to fly out and watch the rock go by.', fresh: true },
      { name: 'Fireballs', text: 'The brightest meteors recorded lately (NASA JPL): choose one and watch it come in on its measured path and burst, with what it was (a rock of roughly so many metres), how fast and the energy it let go.', fresh: true },
      { name: 'Eclipses and transits', text: 'The next solar and lunar eclipses and the shadows of Jupiter’s moons crossing its face, worked out in the app and listed under Live. During a solar eclipse the Moon’s shadow darkens the Earth and the track of its centre is drawn on the ground. Choose one to go to it.', fresh: true },
      { name: 'The Station over you', text: 'With your location shared, Live says when the Space Station is about to pass overhead and whether it will be bright to the eye.', fresh: true },
      { name: 'Notifications', text: 'Turn them on under the bell’s list (at the foot of Live on a phone) and the browser tells you when something unusual starts: a launch, an eclipse, a close asteroid, the Station overhead. Never for routine things.', fresh: true },
      { name: 'Meteor showers', text: 'Which annual showers are active now and which come next, with the hour of each peak worked out for this year. Choose one to see its stream of dust coming at the Earth from the radiant, at the peak.', fresh: true },
      { name: 'Deep Space Network', text: 'Which of NASA’s giant dishes is talking to which spacecraft this minute, how far away it is and how long the signal takes.', fresh: true },
    ],
  },
  {
    title: 'On a phone',
    summary: 'The same tracker, made for a small screen and for pointing at the sky.',
    items: [
      { name: 'Hold it up to the sky', text: 'Sky, in the place pill at the Earth, fills the screen with what is overhead in the direction the phone is pointing. Tap anything for a small card saying what it is.', fresh: true },
      { name: 'One pill between worlds', text: 'The pill at the bottom right says where you are. Tap it for this place’s views and for every world as a small globe. A two-finger tap on the picture goes up a level.', fresh: true },
      { name: 'Time in a pill', text: 'Play or pause, the clock, the speed and Live in one small pill. Tap the clock for the scrubber, the date and every speed.', fresh: true },
      { name: 'Built around the globe', text: 'The same five menus as a tab bar at your thumb, sheets you can drag out of the way, and controls that fade when the picture is left alone.' },
    ],
  },
];

/**
 * Where to find each feature, in a few words: shown on the home page beside what it does
 * (keyed by the feature's name). A key in brackets is its shortcut on a computer.
 */
export const HOW: Record<string, string> = {
  'A live globe': 'Open the tracker',
  'Country names': 'Layers',
  'Sharp ground': 'Zoom in · Layers',
  'Names and a hover card': 'Point at a dot',
  'Colour and filter': 'Explore',
  'Search': 'Search, at the top, or /',
  'Search by type': 'Search → Types',
  'The sky behind': 'Layers',
  'Satellite paths in the sky': 'Sky view (4) → Paths, or Layers; on a phone, the button beside the cross',
  'Views and time': '1–5 · time bar',
  'Growth by year': 'Tools → Growth by year',
  'Data age': 'Explore → Colour by',
  'Live and coming up': 'The bell beside the clock; Live on a phone',
  'A filter you cannot miss': 'Appears by itself',
  'Always current': 'Automatic',
  'Inspector': 'Click any object',
  '3D models and photos': 'Object card · catalogue',
  'Ride along': 'Object card; the view out of it in the ride-along’s banner, or B',
  'Passes over you': 'Object card → Passes',
  'Watchlist and contact timeline': 'Explore; Tools → Contact timeline',
  'People in space': 'A station’s card → Facts',
  'Last heard': 'Object card → Live',
  'Radio and Doppler': 'Object card → Passes',
  'Freshness and orbit changes': 'Object card',
  'Monitor': 'Tools → Close-approach monitor, or C',
  'Close-approach view': 'The monitor → a pair',
  'Coming hours': 'The monitor → Coming hours',
  'Screening cells': 'G',
  'Report and data': 'Close-approach view',
  'The solar system': 'Zoom out · Esc',
  'True scale': 'On the solar system, always',
  'Enlarged bodies': 'Layers, on the solar system',
  'Guided overview': 'Play, on the solar system',
  'Other worlds': 'Click a planet, then Enter',
  'Thirty-five moons': 'On the solar system · at their planets',
  'Unseen sides': 'Layers · Settings',
  'Spacecraft out there': 'Search, or Explore at any world',
  'In contact now': 'The bell, and craft cards',
  'Asteroids passing': 'The bell → All live lists → Asteroid fly-bys',
  'Rover paths': 'At Mars · Layers',
  'Search where you are': 'Search, at any world',
  'Landing sites': 'At a world → Explore',
  'A full card for every craft': 'Click a craft',
  'Close approaches at every world': 'The monitor, anywhere; G for the cells',
  'Time for the solar system': 'Time bar, away from Earth',
  'Views of every world': 'The view button under the menus, or 1–4',
  'Your choice of what is drawn': 'Layers',
  'Constellations': 'Tools → Constellations',
  'Launches, trains and re-entries': 'The bell → All live lists',
  'Designer': 'Tools → Designer',
  'Planetarium dome': 'Tools → Planetarium dome, at every world (on a computer); while a dome is on, its chip in the time bar',
  'Collision course': 'Designer → Collision course',
  'Autopilot and recording': 'Tools (T), or A, P and M; pin them to the time bar',
  'Share': 'Top right',
  'Visible tonight': 'Live → Visible tonight',
  'Upcoming launches': 'Live → Launches',
  'Watch a launch climb': 'Upcoming launches',
  'Launch windows': 'Upcoming launches; Tools → Launch windows',
  'New launches': 'Layers',
  'Orbit changes': 'Live → Orbit changes',
  'Space weather and re-entries': 'Lowest orbits',
  'Spacecraft catalogue': 'Tools → Spacecraft catalogue',
  'Asteroid fly-bys': 'Live → Asteroid fly-bys',
  'Fireballs': 'Live → Fireballs',
  'Eclipses and transits': 'Live → Coming up',
  'The Station over you': 'Live, with your location',
  'Notifications': 'Live → Notifications',
  'Meteor showers': 'Live → Meteor showers',
  'Deep Space Network': 'Live → Deep Space Network',
  'Hold it up to the sky': 'Place pill → Sky, on a phone',
  'One pill between worlds': 'Place pill, on a phone',
  'Time in a pill': 'Time pill, on a phone',
  'Built around the globe': 'On a phone',
};

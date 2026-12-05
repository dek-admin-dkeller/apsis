# Vision

Where Apsis comes from, who it is for, and where we want to take it. For the concrete list of
what is being built next, see the [roadmap](ROADMAP.md).

*Last reviewed: 4 Dec 2026.*

## Why Apsis exists

There are about 19,500 tracked objects in Earth orbit: working satellites, spent rocket stages
and debris. The number grows every month, and almost nobody ever sees them. The tools that show
them are either built for professional operators or treat orbit as a side note to the night sky.
Meanwhile the questions people ask are simple and good. What is above me right now? How crowded
is it up there? Could two of these collide, and how would anyone know?

**Apsis makes everything humanity has put in space visible and understandable to anyone, on a
laptop, a phone, in a classroom, or under a planetarium dome.** It also shows the computer
science that makes this possible: Apsis is built around a 3D spatial hash grid that screens the
whole catalogue for close approaches every second, and it explains that method in the app,
with the real code on screen.

## Who it is for

| Audience | What Apsis gives them |
| --- | --- |
| **Space enthusiasts and the curious public** | The real catalogue, live: launches as they climb, passes visible tonight, the ISS overhead, the solar system with the spacecraft working in it. Free, nothing to install, no account. |
| **Students and teachers** | A live demonstration for computer science (hashing, spatial data structures, complexity), physics (orbital mechanics, Kepler's laws, SGP4) and astronomy (the solar system, eclipses, the sky). |
| **Planetariums and science centres** | A live show source for a fulldome theatre: a domemaster output with a calm, dome-safe camera, names drawn for the audience, a view from inside the Space Station, and a second computer that follows the presenter's. |

## What makes it different

1. **Real data, labelled honestly.** Every position comes from published sources (CelesTrak,
   NASA/JPL, NOAA, SatNOGS), every source is credited, and the app says what is a prediction,
   an estimate or a guess. See [Data sources, accuracy and limits](DATA.md).
2. **Nothing to install.** It runs in any modern browser, works offline from bundled data, and
   needs no account or server of its own.
3. **It shows the method, not just the result.** The hashing behind the screening is drawn
   around real objects, explained in eight scenes, and benchmarked against brute force on every
   build. Few tools can teach an algorithm with a live, real-world example.
4. **One continuous world.** The Earth's orbital catalogue, the Moon, the planets, their moons and
   fifty spacecraft are one place to explore, with no separate modes.
5. **Built to be shown to a room.** Presenting, sharing and the planetarium dome are designed in
   from the start, not added later. Many domes are run from two computers: one for the presenter,
   one that drives the projectors. Apsis needs nothing installed on either. The render machine
   opens the site and shows a short code, the presenter types it in, and the dome follows. That
   was the advantage planetarium staff singled out when comparing Apsis with installed
   applications.
6. **Readable code.** Small modules, comments that explain why, and checks against reference
   data. The codebase is meant to be studied as well as used.

## Where we are today

- **Origins.** Apsis began in autumn 2026 as a university algorithms project on hashing. After
  the course it continued as an independent project, developed by a student team at High Point
  University.
- **The tool.** A public web app with about 19,500 objects screened live, 127 procedural 3D
  models, the solar system with 45 bodies and fifty spacecraft placed from NASA/JPL data, launch
  tracking, sky events, an orbit designer and a collision simulator. See the
  [user guide](USER_GUIDE.md).
- **The first partner.** In December 2026 Apsis was piloted on the 50-foot dome of High Point
  University's **Culp Planetarium**. Planetarium staff and physics faculty reviewed it at the dome
  and gave detailed feedback. We are working through it with them in regular reviews. The full
  story is in [Apsis on a planetarium dome](PLANETARIUM.md).

## The plan

We think in three horizons. Each one has to succeed before the next is worth starting.

### Horizon 1: an excellent open tool (now to spring 2027)

Make Apsis the best free way to see and understand what is in orbit, and prove it on a real dome.

- Work through the planetarium and faculty feedback, reviewing changes with them each week.
- Dome: a frame-exact film renderer for theatres that play video, saved "show scripts" of camera
  moves, captions, and live input.
- Quality: test on real hardware (Safari and iOS, phones, school computers, the dome's own
  machines), accessibility, and performance on modest graphics cards.
- Foundations: choose a license, get a custom domain, and set up a clear contribution process.

### Horizon 2: proven in classrooms and theatres (2027)

Turn the tool into something teachers and planetarium staff can rely on, not just admire.

- Classroom pilots with faculty: the hashing lesson for computer science, orbital mechanics for
  physics, and a sky-and-satellites session for astronomy.
- Planetarium programmes built on Apsis, such as "Tonight over High Point", "The crowded orbit",
  and "How do you find two satellites about to collide?"
  ([ideas](PLANETARIUM.md#what-apsis-could-do-on-a-dome)).
- Feedback from more planetariums and schools; packaged dome films for theatres without live input.
- A desktop build for show computers if browsers turn out to be the limit.

### Horizon 3: a teaching edition (exploratory)

If Apsis earns a place in classrooms, we would like to offer schools a **teaching edition built
on top of the open tool**, for those that want structure and support rather than a blank
simulation. The ideas we are exploring:

- **Ready-made lessons and activities**, aligned with the standards teachers work to (for example
  NGSS for physical and Earth and space science, and AP Computer Science).
- **Teacher-led sessions:** students' screens follow the teacher's view. The dome link already
  does this between two computers.
- **Assignments and quick checks** built around live data ("find the next ISS pass over your
  school").
- **School-friendly deployment:** offline packages, managed installs, and network setups that
  suit school IT.
- **Training and support** for teachers and planetarium staff.

This is a direction, not a commitment to any particular product. We will talk to teachers before
building any of it.

## What stays open

Our intent is that the Apsis tracker itself stays free and open to everyone. Anything we might
offer schools later would add classroom tools and services on top of it rather than take
features away from the open tool. The exact terms depend on the license, which is still being
chosen (see below).

## Open decisions

| Decision | Status |
| --- | --- |
| **License** | Being chosen with the team and advisors. Until a license is published, all rights are reserved: the code can be read here but not reused. |
| **Custom domain** | Planned. It keeps share links and QR codes working whatever happens to the hosting. |
| **Outside contributions** | Bug reports, ideas and classroom or planetarium feedback are welcome now. Code contributions will open once the license is in place. See [CONTRIBUTING.md](../CONTRIBUTING.md). |

## The landscape

Apsis sits alongside some excellent tools. We study them to learn what audiences, teachers and
planetarium staff value. The planetarium pointed us to several of these as references; the
[feature study](research/FEATURE_STUDY.md) compares OpenSpace, Starry Night and Stellarium with Apsis in
detail.

What we heard at the dome:

- **Browser-based is a real advantage.** OpenSpace is the reference for live, data-driven dome
  shows, but it is a large installed application. Apsis opens in a browser on both computers of
  a typical two-computer dome setup and links them with a code. Staff saw this as a clear plus.
- **Dome software ages.** The Culp Planetarium's sky shows run on a 2017 version of Starry Night,
  and many theatres keep their software for years. A tool that updates itself and draws on data
  refreshed every few hours fills a gap that a fixed install cannot.

| Tool | What it is | How Apsis relates |
| --- | --- | --- |
| [Stellarium](https://stellarium.org) | Open-source planetarium software for the night sky, with fulldome support | The sky is its focus; Apsis focuses on what is in orbit and complements it |
| [OpenSpace](https://www.openspaceproject.com) | Open-source astrovisualization software that runs on planetarium domes | The reference for live dome shows. It is an installed application; Apsis runs in a browser, links a dome's two computers with a code, and centres on Earth orbit |
| [NASA's Eyes on the Solar System](https://eyes.nasa.gov) | NASA/JPL's free web app showing planets and spacecraft in 3D | Apsis adds the full Earth-orbit catalogue and live close-approach screening |
| [KeepTrack](https://keeptrack.space) | An open-source, browser-based satellite tracker with analysis tools | Apsis adds the solar system, dome output and teaching the algorithm behind the screening |
| [Gaia Sky](https://gaiasky.space) | Open-source 3D universe software with a planetarium mode | Galactic scale; Apsis works at the scale of orbits and the solar system |
| [Starry Night](https://starrynight.com) | Commercial astronomy software for education and planetariums | Runs the sky shows on many domes, including the Culp Planetarium's (a 2017 version). Apsis complements it with what is in orbit tonight, from live data, in the same programme |

## How we work

- **Short feedback loops.** Changes are reviewed with our planetarium partners regularly, and
  their feedback becomes issues and roadmap items.
- **Everything visible is recorded.** Every user-facing change gets a line in the
  [changelog](../CHANGELOG.md) (linked from About in the app), and the [roadmap](ROADMAP.md) is
  kept current.
- **Decisions are written down.** Engineering rules and the reasons behind them are in
  [CLAUDE.md](../CLAUDE.md); plans are in `docs/`.

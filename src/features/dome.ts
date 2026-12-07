/**
 * Planetarium dome: a second window that shows the app as a domemaster (the circular fisheye
 * every fulldome system takes), driven by this window. Reserved element: #dome-body, the section
 * of Tools → Planetarium dome (computers only; a button of its own in the column until 1.0.4).
 *
 * How it is meant to be used (docs/PLANETARIUM.md has the whole plan):
 *   - On the dome's computer, or on a laptop whose second output feeds the dome system, the
 *     operator keeps Apsis open as usual on their own screen and presses "Open dome window".
 *     The new window goes on the dome's display, full screen (double-click or F). Everything the
 *     operator does — flying, selecting, the time, the solar system, the dissolves — is drawn on
 *     the dome at once, because the dome window draws the SAME scenes from the same camera, with
 *     a renderer of its own (render/dome.ts). There is nothing to keep in sync.
 *   - Where the dome only plays films (a Spitz SciDome warps its own two projectors and takes
 *     fulldome movies, not a browser), "Record" saves the dome window as a video: a square
 *     domemaster at 2K or 4K, to convert and hand to the planetarium.
 *
 * What a dome needs that a monitor does not (the planetarium's first trial, Dec 2026):
 *   - CALM MOTION. The whole field of view moves on a dome, and what is gentle on a monitor is
 *     sickening there. The dome has a camera of its own (DomeCamera) that follows the operator's
 *     no faster than a set turn rate; "Freeze" keeps the dome's PICTURE (a still: nothing the
 *     operator does reaches the dome) while the operator finds the next view, and releasing it
 *     goes there through black; "Cut" jumps there through black. The app's idle turning is slowed while the dome is
 *     on (app.setPace) and the autoplay stays longer on each scene.
 *   - NAMES in the picture itself (the app's name tags are page elements a dome never sees).
 *   - A CLEAN picture: orbit lines stay on the operator's screen and off the dome.
 *   - A SHARP one: the dome is drawn at the full resolution of the screen that feeds it (4K on
 *     a 4K output), and a linked display's resolution and detail are reported to the operator.
 * (There was a view from the Sun, the dome standing at the Sun on the whole solar system; the
 * owner did not like it and it was taken out in 1.0.2.)
 *
 * Calibration values are the dome's, not the visitor's, so they are kept apart from Settings
 * (localStorage `apsis.dome`).
 *
 * The dome window is drawn from THIS window's frame loop: if this window is hidden or minimised
 * the browser stops drawing it, and the dome freezes. The window's own hint says so.
 */

import './dome.css';
import * as THREE from 'three';
import { DOME_DEFAULTS, DomeCamera, DomeRenderer, LONG_WAY_S, type DomeAim, type DomeOptions, type DomePicture } from '../render/dome.ts';
import { cleanCode, newCode, openLink, type Link } from './domeLink.ts';
import type { App } from '../ui/app.ts';
import { $, fmtInt, isDomeDisplay, sectionNote } from '../ui/dom.ts';

type OutputSize = 'window' | 2048 | 4096;

interface DomeSaved extends DomeOptions {
  size: OutputSize;
  /** In the sky view, keep the dome level with the real horizon (the planetarium's own sky). */
  level: boolean;
  /** The dome follows the operator's view calmly instead of copying it. */
  calm: boolean;
  /** The fastest the dome's view may turn, degrees a second. */
  turnDegS: number;
  /** The app's idle turning while the dome is on, per cent of its usual pace. */
  driftPct: number;
  /** Names drawn on the dome. */
  labels: boolean;
  /** Lower the picture's detail when the frame rate drops (on a linked display too: the operator decides). */
  auto: boolean;
}

const STORE = 'apsis.dome';
/** Seconds the operator's view must have been at rest before the dome cuts to it (a pause in the middle of a drag is not the end of it). */
const REST_S = 0.4;
const DEFAULTS: DomeSaved = { ...DOME_DEFAULTS, size: 'window', level: true, calm: true, turnDegS: 6, driftPct: 25, labels: true, auto: true };

/** The field of view a ride-along starts at with nothing in the way (render/firstPerson.ts): a narrower one is a zoom. */
const RIDE_FOV = 55;
/**
 * How far the dome's top is tipped forward from a flight deck's roof. The flight deck flies nose
 * down so that the horizon stands 10° above the line of sight ahead (DECK_HORIZON_ABOVE in
 * render/cabins/flightDeck.ts), so it lies about 35° above the dome's front rim: in the
 * windscreen, the Earth below it, the sky above.
 */
const DECK_TIP_DEG = 25;
/**
 * In the Cupola, how far above the dome's front rim the view straight down is placed: about where
 * a seated audience looks. With the dome's top straight down (until Dec 2026) the Cupola, nearly
 * all window, filled the whole dome with the Earth "in every direction", which the owner found did
 * not look good. Now the Earth is in front of the audience, the dome's top and back look up into
 * the Cupola's skirt and Node 3, and its sides fall on the frames and the closeout panels.
 */
const CUPOLA_NADIR_DEG = 35;

/**
 * How the dome is turned inside a cabin (DomePicture.cabin: which, and its axes in the scene).
 * The cabin is fixed to the audience's seats, so it is the cabin, not the sky, that decides:
 *  - Cupola: straight down at the Earth is CUPOLA_NADIR_DEG above the dome's front rim, where the
 *    audience looks; the dome's top leans from there towards where the camera faces, so the
 *    station's inside is over and behind the audience (dragging on the operator's screen turns
 *    the Cupola round).
 *  - Flight deck: the dome's top is the cabin's roof tipped DECK_TIP_DEG towards where the
 *    camera faces: the windscreen in front of the audience, the overhead windows above them.
 * Looking straight down (the Cupola's natural look) the line of sight has no heading, so the top
 * of the operator's screen gives it: `screenUp`.
 * The renderer leans a level-horizon dome forward by the dome's own tilt; that is undone here,
 * because the cabin sits on the dome itself, not seen through it.
 */
function cabinAim(cabin: NonNullable<DomePicture['cabin']>, look: THREE.Vector3, screenUp: THREE.Vector3, tiltDeg: number): DomeAim {
  const roof = cabin.up.clone().normalize();
  const flat = (v: THREE.Vector3) => v.clone().addScaledVector(roof, -v.dot(roof));
  // The heading: the line of sight laid flat, helped (more as it looks down or up) by the screen's top.
  const ahead = flat(look).addScaledVector(flat(screenUp), -Math.sign(look.dot(roof)));
  if (ahead.lengthSq() < 1e-8) ahead.copy(flat(cabin.forward));
  ahead.normalize();
  let top: THREE.Vector3, front: THREE.Vector3;
  if (cabin.kind === 'cupola') {
    // Along the dome's front meridian, cos(e)·front + sin(e)·top is straight down at e = CUPOLA_NADIR_DEG.
    const e = THREE.MathUtils.degToRad(CUPOLA_NADIR_DEG);
    const down = roof.clone().negate();
    top = down.clone().multiplyScalar(Math.sin(e)).addScaledVector(ahead, Math.cos(e));
    front = down.clone().multiplyScalar(Math.cos(e)).addScaledVector(ahead, -Math.sin(e));
  } else {
    const tip = THREE.MathUtils.degToRad(DECK_TIP_DEG);
    top = roof.clone().multiplyScalar(Math.cos(tip)).addScaledVector(ahead, Math.sin(tip));
    front = ahead.clone().addScaledVector(top, -ahead.dot(top)).normalize();
  }
  const tilt = THREE.MathUtils.degToRad(tiltDeg);
  return {
    kind: 'horizon',
    up: top.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(front, -Math.sin(tilt)),
    front: front.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(top, Math.sin(tilt)),
  };
}

function load(): DomeSaved {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? '{}') as Partial<DomeSaved>;
    delete (saved as Record<string, unknown>).sun; // the view from the Sun, taken out in 1.0.2
    delete (saved as Record<string, unknown>).inside; // what a ride-along looks out of: the ride-along's own choice since 1.0.4 (Settings.cabin)
    delete saved.maxFace; // not a setting: saved copies kept the old 2,048, which held a 4K dome back
    return { ...DEFAULTS, ...saved, detail: 1 };
  } catch {
    return { ...DEFAULTS };
  }
}

/** The sliders: setting, label, range, unit, and which group of the panel they belong to. */
type SliderKey = 'fovDeg' | 'aimDeg' | 'tiltDeg' | 'spinDeg' | 'dotScale' | 'turnDegS' | 'driftPct' | 'labelDeg';
const SLIDERS: { key: SliderKey; group: 'motion' | 'picture' | 'dome'; label: string; min: number; max: number; step: number; unit: string; hint: string }[] = [
  { key: 'turnDegS', group: 'motion', label: 'Fastest turn', min: 2, max: 30, step: 1, unit: '°/s', hint: 'How fast the dome’s view may turn to catch up with yours. About 6° a second is calm on a large dome; a monitor’s moves are five times that.' },
  { key: 'driftPct', group: 'motion', label: 'Idle drift', min: 0, max: 100, step: 5, unit: '%', hint: 'The slow turn round the Earth, a followed object or another world when nothing is touched, as a share of its usual pace. 0 stops it while the dome is on.' },
  { key: 'labelDeg', group: 'picture', label: 'Name size', min: 1, max: 4, step: 0.1, unit: '°', hint: 'How tall names are on the dome, in degrees of the dome.' },
  { key: 'aimDeg', group: 'dome', label: 'Line of sight above the front', min: 0, max: 90, step: 1, unit: '°', hint: 'Where what the camera looks at sits on the dome: 0 is the front rim, 90 the top. About 30–45 suits seats that all face one way.' },
  { key: 'fovDeg', group: 'dome', label: 'Field of view', min: 160, max: 230, step: 1, unit: '°', hint: 'How much of the sky the circle covers. 180° for a hemisphere; some tilted domes are wider.' },
  { key: 'tiltDeg', group: 'dome', label: 'Dome tilt', min: 0, max: 30, step: 1, unit: '°', hint: 'How far the dome itself leans towards the front. Used in the sky view, to keep the real horizon level.' },
  { key: 'spinDeg', group: 'dome', label: 'Turn the picture', min: -180, max: 180, step: 1, unit: '°', hint: 'If the dome system takes its front somewhere other than the bottom of the image.' },
  { key: 'dotScale', group: 'picture', label: 'Dot size', min: 0.5, max: 4, step: 0.1, unit: '×', hint: 'Satellites and stars, larger than on a screen: a dome is metres across.' },
];

export function installDome(app: App): void {
  const host = $('dome-body');
  host.classList.add('dome-panel');
  let saved = load();
  // A dome on another computer (domeLink.ts). This page is one end of the link or neither:
  // the operator's (it sends what the operator does) or the dome display's (it follows).
  let link: Link | null = null;
  let role: 'operator' | 'display' | null = null;
  let linkOpen = false;
  let cutCount = 0; // operator: cuts asked for so far; display: the last one carried out
  /** Is this page driving a dome: one of its own, or one on a linked computer? */
  const driving = (): boolean => !!dome || (role === 'operator' && linkOpen);
  const save = () => {
    try {
      localStorage.setItem(STORE, JSON.stringify(saved));
    } catch {
      // private mode: the values last for this visit
    }
  };

  const sliders = (group: (typeof SLIDERS)[number]['group']) => SLIDERS.filter((s) => s.group === group).map((s) => `
      <div class="field" title="${s.hint}">
        <div class="field-head"><span>${s.label}</span><output data-out="${s.key}"></output></div>
        <input type="range" data-key="${s.key}" min="${s.min}" max="${s.max}" step="${s.step}" aria-label="${s.label}" />
      </div>`).join('');
  // The controls are two tabs. Show: what is used during a show (motion, aboard a spacecraft, what is
  // drawn on the dome). Setup: what is set once for a room (a dome on another computer, the output,
  // the pace, the dome's own geometry).
  host.innerHTML = `
    <div class="dome-head">
      <p class="dome-state" aria-live="polite"></p>
      <p class="dome-out" aria-live="off"></p>
    </div>
    <button class="btn btn-primary dome-open" type="button" title="A second window for the dome's display: everything you do here is drawn there">Open dome window</button>
    <div class="dome-open-row dome-pair">
      <button class="btn dome-here-btn" type="button" title="The dome picture over this window (one display, or trying the settings)">View here</button>
      <button class="btn dome-rec" type="button" disabled title="Save the dome picture as a video (a domemaster) to convert and play on the dome">Record</button>
    </div>
    <button class="btn dome-be-display" type="button" title="For the computer wired to the projectors: this window becomes the dome's picture, the rest of Apsis is put away (only what the dome shows is loaded), and it shows a code. Type that code on your own computer, in Setup, to link the two over the network. To use this computer normally again, open the site's address without #display.">Use this computer as the dome</button>
    <div class="segmented dome-tabs" role="tablist"><button type="button" role="tab" data-dome-tab="show" class="is-on" aria-selected="true">Show</button><button type="button" role="tab" data-dome-tab="setup" aria-selected="false">Setup</button></div>

    <div class="dome-tab" data-dome-tab="show">
    <div class="group-label">Motion</div>
    <label class="row-toggle" title="The dome has a camera of its own: it follows your view gently instead of copying every move. Off: the dome moves exactly as your screen does."><span>Calm camera</span><input type="checkbox" data-flag="calm" /></label>
    <label class="row-toggle dome-freeze" title="The dome keeps the picture it has, whatever you do on this screen: choose things, change world, go aboard, move the clock. Switch it off and the dome fades through black to your view."><span>Freeze the dome<small class="dome-hold-note"></small></span><button class="switch dome-hold" type="button" role="switch" aria-checked="false" aria-label="Freeze the dome"><i></i></button></label>
    <button class="btn dome-cut" type="button" title="Take the dome to your view at once, through a short fade to black: the planetarium’s way of making a big jump.">Cut to my view</button>


    <div class="group-label">Aboard a spacecraft</div>
<p class="note">The audience is on board. What they look out of (open, the Cupola, a flight deck) is chosen on the ride-along's banner, or with B. Drag on your own screen to turn.</p>
    <div class="dome-open-row dome-aboard">
      <button class="btn" type="button" data-aboard="25544" title="Ride the International Space Station, about 420 km up, once round the Earth every 92 minutes">Space Station</button>
      <button class="btn" type="button" data-aboard="48274" title="Ride China’s Tiangong space station">Tiangong</button>
      <button class="btn" type="button" data-aboard="20580" title="Ride the Hubble Space Telescope, about 500 km up">Hubble</button>
      <button class="btn" type="button" data-aboard="selected" title="Ride whatever is selected: any satellite, rocket stage or fragment">Selected</button>
      <button class="btn dome-ashore" type="button" title="Back to the ordinary view of it from outside">Step off</button>
    </div>


    <div class="group-label">On the dome</div>
    <label class="row-toggle" title="Names of satellites, worlds, spacecraft and (with their figures on) constellations, drawn in the dome’s picture"><span>Names</span><input type="checkbox" data-flag="labels" /></label>
    <label class="row-toggle" title="Orbit lines and screening cells stay on your screen but are left off the dome"><span>Hide orbit lines</span><input type="checkbox" data-flag="clean" /></label>
    </div>

    <div class="dome-tab" data-dome-tab="setup" hidden>
    <div class="group-label">A dome on another computer</div>
    <p class="note">On the computer that feeds the dome, open <b class="dome-link-url"></b> (or press “Use this computer as the dome” there) and make that window fill its screen. It shows a code. Type it here: that computer then draws the dome by itself, at its own full speed, and follows everything you do on this one.</p>
    <div class="dome-open-row dome-link-row">
      <input class="dome-link-code" type="text" maxlength="5" placeholder="Code" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="The dome display’s code" />
      <button class="btn dome-link-go" type="button">Link</button>
      <button class="btn dome-link-reload" type="button" hidden title="Reload the Apsis page on the dome’s computer, as pressing F5 there would, without a remote-desktop window. The dome goes dark for a few seconds, then links again by itself and comes back to your view.">Reload the dome</button>
    </div>
    <div class="dome-status dome-link-state" aria-live="polite"></div>


    <div class="group-label">Picture</div>
    <div class="set-row" title="Window: every pixel of the screen the dome window is on (best while showing live: on a 4K output that is a 4K dome). 2K and 4K: a square of that size, for recording. A linked dome display always uses its whole screen."><span>Output</span>
      <div class="segmented dome-size"><button data-value="window">Window</button><button data-value="2048">2K</button><button data-value="4096">4K</button></div>
    </div>
    <label class="row-toggle" title="When the frame rate drops, the picture is drawn a little less sharp until it is smooth again. Off: always full sharpness, however slow. A linked dome display follows this switch."><span>Keep it smooth</span><input type="checkbox" data-flag="auto" /></label>

    ${sliders('picture')}

    <div class="group-label">Pace</div>
    ${sliders('motion')}

    <div class="group-label">The dome</div>
    ${sliders('dome')}
    <label class="row-toggle" title="Which way up names are drawn. Off: every seat faces the front (a tilted dome), so names read upright from there, all the way overhead. On: seats in a circle, each name’s top towards the top of the dome."><span>Seats in a circle</span><input type="checkbox" data-flag="ring" /></label>
    <label class="row-toggle" title="In the sky view the dome becomes the sky over the ground station, level with the real horizon, whichever way the camera tilts"><span>Level horizon in the sky view</span><input type="checkbox" class="dome-level" /></label>
    <label class="row-toggle" title="Rings every 10° of height, spokes every 30°, the rim in cyan, the front in orange. G in the dome window."><span>Calibration grid</span><input type="checkbox" class="dome-grid" /></label>
    <button class="dome-link dome-reset" type="button">Reset the dome settings</button>
    </div>`;

  // Everything above sits in one element that can be lifted out of the sidebar into a window of
  // its own on the operator's screen ("All controls" on the dome chip, while "View here" hides the
  // whole interface): the dome's picture itself never carries a control.
  const panel = document.createElement('div');
  panel.className = 'dome-panel';
  while (host.firstChild) panel.appendChild(host.firstChild);
  host.classList.remove('dome-panel');
  host.appendChild(panel);

  const openButton = panel.querySelector<HTMLButtonElement>('.dome-open')!;
  const recButton = panel.querySelector<HTMLButtonElement>('.dome-rec')!;
  const hereButton = panel.querySelector<HTMLButtonElement>('.dome-here-btn')!;
  // This window becomes a dome display: the same page loaded again with #display, so it starts
  // as one (the code, only the dome's picture, only what draws in it: main.ts, FEATURES).
  // replaceState first: setting the hash would be read as a share link before the reload.
  panel.querySelector<HTMLButtonElement>('.dome-be-display')!.addEventListener('click', () => {
    history.replaceState(history.state, '', `${location.pathname}${location.search}#display`);
    location.reload();
  });
  const status = panel.querySelector<HTMLElement>('.dome-state')!;
  const outLine = panel.querySelector<HTMLElement>('.dome-out')!;
  const holdNote = panel.querySelector<HTMLElement>('.dome-hold-note')!;
  for (const tab of panel.querySelectorAll<HTMLElement>('.dome-tabs button')) tab.addEventListener('click', () => {
    for (const other of panel.querySelectorAll<HTMLElement>('.dome-tabs button')) {
      other.classList.toggle('is-on', other === tab);
      other.setAttribute('aria-selected', String(other === tab));
    }
    for (const page of panel.querySelectorAll<HTMLElement>('.dome-tab')) page.hidden = page.dataset.domeTab !== tab.dataset.domeTab;
  });
  const sizeButtons = [...panel.querySelectorAll<HTMLButtonElement>('.dome-size button')];
  const ranges = [...panel.querySelectorAll<HTMLInputElement>('input[type=range]')];
  const flags = [...panel.querySelectorAll<HTMLInputElement>('input[data-flag]')];
  const holdButton = panel.querySelector<HTMLButtonElement>('.dome-hold')!;
  const cutButton = panel.querySelector<HTMLButtonElement>('.dome-cut')!;
  type Flag = 'calm' | 'labels' | 'clean' | 'auto' | 'ring';
  const level = panel.querySelector<HTMLInputElement>('.dome-level')!;
  const gridBox = panel.querySelector<HTMLInputElement>('.dome-grid')!;

  // The dome chip: what steers the dome's own camera, on screen wherever the operator is while a
  // dome is on. It sits in the time bar (#dome-chip) beside the pinned tools; while "View here"
  // hides the whole interface it moves to the corner of the window instead (placeRemote).
  const remote = document.createElement('div');
  remote.className = 'dome-remote';
  remote.hidden = true;
  remote.innerHTML = `<span class="dome-remote-name">Dome</span><span class="dome-remote-state" aria-live="off"></span>
    <button type="button" class="dome-remote-hold" title="The dome keeps the picture it has, whatever you do on this screen. Release it and the dome fades through black to your view.">Freeze</button>
    <button type="button" class="dome-remote-cut" title="Take the dome to your view at once, through a short fade to black">Cut</button>
    <button type="button" class="dome-remote-all" aria-expanded="false" title="Every dome setting, in a window on this screen: motion, names, orbit lines, aboard a spacecraft, calibration">All controls</button>`;
  const chipHome = $('dome-chip');
  /** The chip belongs in the time bar; with the interface hidden under the dome's picture it floats in the corner. */
  const placeRemote = () => {
    const floating = document.body.classList.contains('dome-here-on');
    const home = floating ? document.body : chipHome;
    if (remote.parentElement !== home) home.appendChild(remote);
    if (!floating) setDesk(false);
  };
  const desk = document.createElement('section');
  desk.className = 'dome-desk panel';
  desk.hidden = true;
  desk.setAttribute('aria-label', 'Dome controls');
  desk.innerHTML = `<header class="dome-desk-head"><span>Planetarium dome</span><button type="button" class="dome-desk-close" aria-label="Close the dome controls"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header><div class="dome-desk-body"></div>`;
  document.body.appendChild(desk);
  const deskBody = desk.querySelector<HTMLElement>('.dome-desk-body')!;
  const remoteAll = remote.querySelector<HTMLButtonElement>('.dome-remote-all')!;
  const setDesk = (open: boolean) => {
    if (open === !desk.hidden) return;
    (open ? deskBody : host).appendChild(panel);
    desk.hidden = !open;
    remoteAll.setAttribute('aria-expanded', String(open));
    remoteAll.classList.toggle('is-on', open);
    document.body.classList.toggle('dome-desk-open', open);
  };
  remoteAll.addEventListener('click', () => {
    remoteAll.blur();
    // The controls are the dome's page in Tools; under "View here" there is no menu, so a window of their own.
    if (document.body.classList.contains('dome-here-on')) setDesk(!!desk.hidden);
    else app.openSection('dome');
  });
  placeRemote();
  desk.querySelector('.dome-desk-close')!.addEventListener('click', () => setDesk(false));
  const remoteState = remote.querySelector<HTMLElement>('.dome-remote-state')!;
  const remoteHold = remote.querySelector<HTMLButtonElement>('.dome-remote-hold')!;
  const remoteCut = remote.querySelector<HTMLButtonElement>('.dome-remote-cut')!;
  // A pressed button keeps the keyboard focus, and Space would then press it again instead of pausing the clock.
  for (const button of [remoteHold, remoteCut]) button.addEventListener('click', () => button.blur());

  const show = () => {
    for (const button of sizeButtons) button.classList.toggle('is-on', button.dataset.value === String(saved.size));
    for (const input of ranges) {
      const spec = SLIDERS.find((s) => s.key === input.dataset.key)!;
      input.value = String(saved[spec.key]);
      const value = saved[spec.key];
      panel.querySelector(`[data-out="${spec.key}"]`)!.textContent = `${spec.step < 1 ? value.toFixed(1) : Math.round(value)}${spec.unit}`;
    }
    for (const input of flags) input.checked = saved[input.dataset.flag as Flag];
    cutButton.disabled = remoteCut.disabled = !saved.calm;
    level.checked = saved.level;
    gridBox.checked = saved.grid;
  };
  show();

  for (const button of sizeButtons) button.addEventListener('click', () => {
    const value = button.dataset.value!;
    saved.size = value === 'window' ? 'window' : (Number(value) as 2048 | 4096);
    save();
    show();
    layout();
  });
  for (const input of ranges) input.addEventListener('input', () => {
    saved[input.dataset.key as SliderKey] = Number(input.value);
    save();
    show();
    pace();
  });
  const setFlag = (flag: Flag, on: boolean) => {
    saved[flag] = on;
    save();
    show();
    pace();
    if (flag === 'auto') freshDetail();
  };
  for (const input of flags) input.addEventListener('change', () => setFlag(input.dataset.flag as Flag, input.checked));
  level.addEventListener('change', () => {
    saved.level = level.checked;
    save();
  });
  const setGrid = (on: boolean) => {
    saved.grid = on;
    save();
    show();
  };
  gridBox.addEventListener('change', () => setGrid(gridBox.checked));
  panel.querySelector('.dome-reset')!.addEventListener('click', () => {
    saved = { ...DEFAULTS };
    save();
    show();
    layout();
    pace();
  });

  // Aboard a spacecraft: the ride-along the tracker already has, one press from here. In a
  // first-person view the dome turns about the camera's own place, so the audience is on board.
  const aboard = async (which: string): Promise<void> => {
    if (which !== 'selected') {
      const sat = app.catalog()?.byNorad.get(Number(which));
      if (!sat) return app.toast('That spacecraft is not in the catalogue just now');
      await app.goEarth();
      app.toggle('ride', false);
      app.select(sat);
    } else if (!app.selected()) return app.toast('Select a satellite first, then press Selected');
    else await app.goEarth();
    app.toggle('ride', true);
  };
  for (const button of panel.querySelectorAll<HTMLButtonElement>('[data-aboard]')) {
    button.addEventListener('click', () => void aboard(button.dataset.aboard!).catch((error) => console.error(error)));
  }
  panel.querySelector('.dome-ashore')!.addEventListener('click', () => app.toggle('ride', false));

  // ------------------------------------------------------------------ the dome window

  let win: Window | null = null; // the window drawn into: the dome window, or this one ("View here")
  let overlay: HTMLElement | null = null; // "View here": the dome picture laid over this window
  let canvas: HTMLCanvasElement | null = null;
  let dome: DomeRenderer | null = null;
  let shared = false;
  let frames = 0;
  let since = performance.now();
  // The dome's own camera, and what the operator has asked of it.
  const eye = new DomeCamera();
  let lastDraw = performance.now();
  let hold = false; // the operator has asked for the dome to be frozen
  let frozen = false; // the dome is showing a still (from the first frame of a freeze until the release's fade has reached black)
  let strayed = false; // while frozen: something changed that no calm travel can follow (another scene, a first-person view, a jump in time)
  let thaw = false; // released: the still is fading to black before the live picture comes back
  let force = false; // this release goes through black whatever it finds (Cut pressed while frozen)
  let heldCamera: THREE.Camera | null = null; // what the freeze began with, to judge the release against
  const heldQ = new THREE.Quaternion();
  const heldOffset = new THREE.Vector3();
  let heldSat = 0;
  let heldTime = 0;
  let heldAt = 0;
  let fade = 1; // 1 = full picture; a cut takes it to black and back
  let cut: 'out' | 'in' | null = null;
  let dark = 0; // seconds spent at black in the cut under way
  let failures = 0; // frames in a row that threw
  let startedAt = 0; // when this dome began drawing: its first seconds compile shaders and say nothing about the machine
  let wasFree = false; // the last frame was a first-person view (ride-along, sky view)
  let calmSeconds = 0; // seconds in a row at a full frame rate, for giving detail back
  let raises = 0; // times detail has been given back this session
  let busy = false; // a linked display is on its way to where the operator is
  let arriving = false; // a display has just linked (started, reloaded, or back after a gap): its first sight of the operator's view comes in from black
  let zoom = 1; // how far the scene is magnified on the dome just now
  let linkFov = 0; // a linked display: the operator's field of view in a first-person view (0: not known)
  let reconciledAt = 0;
  // "Keep it smooth": the share of full detail being drawn, and what the machine has shown it cannot hold.
  let detail = 1;
  let slow = 0;
  let trial: { what: 'detail' | 'output'; from: number; fps: number; seconds: number } | null = null; // a step down being judged
  let settled = false; // neither step helped: something else sets the pace (a 30 Hz output, a busy machine)
  // Its second step, since 1.0.3: the share of the screen's pixels the output itself is drawn at.
  // On a slow adapter the cube faces are not what costs (Intel Iris Xe on a 3,840 × 2,160 output,
  // measured: 16 frames a second, 19 at half detail, 54 with the output at half size), so when
  // less detail has not helped, the output is drawn smaller and stretched to the window.
  let sharp = 1;
  let detailFailed = false; // less detail was tried and did not help
  let sharpRaised = false; // the output's size has been given back once this session
  /** Back to full detail, with nothing learned yet (Keep it smooth switched, here or by a linked operator). */
  function freshDetail(): void {
    detail = 1;
    trial = null;
    settled = detailFailed = sharpRaised = false;
    slow = calmSeconds = 0;
    if (sharp !== 1) {
      sharp = 1;
      layout();
    }
  }

  /**
   * How sharp a dome picture is, in words: the output's pixels, how many of them cross the dome
   * (the circle is as wide as the output is high, or a square's side), and whether "Keep it
   * smooth" has lowered the detail. A 4K dome is a circle about 4,000 pixels across.
   */
  function sharpness(width: number, height: number, part: number, share = 1): string {
    const circle = Math.min(width, height);
    const grade = circle >= 3800 ? ' (4K)' : circle >= 1900 ? ' (2K)' : '';
    const less = share < 0.99 ? `, drawn at ${Math.round(share * 100)} % of the screen’s size${part < 0.99 ? '' : ' (Keep it smooth)'}` : '';
    return `${fmtInt(width)} × ${fmtInt(height)}, the dome ${fmtInt(circle)} pixels across${grade}${less}, ${part < 0.99 ? `detail ${Math.round(part * 100)} % (Keep it smooth)` : 'full detail'}`;
  }

  /** Slow the app's own idle turning and autoplay while a dome is being driven; put them back after. */
  function pace(): void {
    if (driving()) app.setPace(saved.driftPct / 100, saved.calm ? 2 : 1);
    else app.setPace(1, 1);
  }
  function setHold(on: boolean): void {
    hold = on;
    // A switch, so its state is plain in the dark: on is frozen.
    holdButton.classList.toggle('is-on', hold);
    holdButton.setAttribute('aria-checked', String(hold));
    holdNote.textContent = hold ? 'Frozen: the dome keeps its picture' : '';
    remoteHold.textContent = hold ? 'Frozen' : 'Freeze';
    remoteHold.classList.toggle('is-on', hold);
    remoteHold.setAttribute('aria-pressed', String(hold));
    if (!dome) remoteState.textContent = hold ? 'frozen' : linkOpen ? 'with your view' : '';
    writeHead();
  }

  // The header of the controls: what is being driven ("Dome window open", "Linked to dome display
  // G9U8D") and one short line about its picture ("4K, 60 frames a second"), both from the real state.
  let ownOut = ''; // this page's own dome picture
  let farOut = ''; // a linked display's, as it last reported
  let farFull = '';
  let ownFull = '';
  let linkCode = '';
  /** A dome picture in a few words: its size (4K, 2K or the circle's pixels), the frame rate, and whatever else matters now. */
  function outWords(width: number, height: number, part: number, share: number, fps: number, ...more: string[]): string {
    const circle = Math.min(width, height);
    const size = circle >= 3800 ? '4K' : circle >= 1900 ? '2K' : `${fmtInt(circle)} pixels across`;
    const less = share < 0.99 ? ` (${Math.round(share * 100)} % of the screen’s size)` : '';
    return [size + less + (part < 0.99 ? ` at ${Math.round(part * 100)} % detail` : ''), `${Math.round(fps)} frames a second`, ...more.filter(Boolean)].join(', ');
  }
  function writeHead(): void {
    const linked = role === 'operator' && linkOpen;
    const line = dome ? (overlay ? 'Showing the dome here' : 'Dome window open') + (linked ? `, and linked to ${linkCode}` : '')
      : linked ? `Linked to dome display ${linkCode}`
      : role === 'operator' ? `Looking for dome display ${linkCode}`
      : 'The dome is off';
    if (status.textContent !== line) status.textContent = line;
    status.classList.toggle('is-on', !!dome || linked);
    const out = dome ? ownOut : linked ? farOut : '';
    if (outLine.textContent !== out) outLine.textContent = out;
    outLine.title = dome ? ownFull : linked ? farFull : '';
  }
  const cutNow = () => {
    if (role === 'operator' && linkOpen) cutCount++; // the linked display carries it out
    if (!dome) return setHold(false);
    // Frozen: Cut is the release, through black whatever has or has not changed.
    if (hold || frozen) {
      force = true;
      return setHold(false);
    }
    if (cut) return;
    cut = 'out';
  };
  holdButton.addEventListener('click', () => setHold(!hold));
  writeHead();
  cutButton.addEventListener('click', cutNow);
  remoteHold.addEventListener('click', () => setHold(!hold));
  remoteCut.addEventListener('click', cutNow);

  // "View here" puts the dome's picture on this very screen, and a dome's picture carries no
  // controls: the strip and the way back show only while the pointer moves, then leave the picture clean.
  let restTimer = 0;
  const wake = () => {
    document.body.classList.remove('dome-rest');
    window.clearTimeout(restTimer);
    restTimer = window.setTimeout(() => {
      if (overlay && desk.hidden) document.body.classList.add('dome-rest');
    }, 2500);
  };

  const alive = (): boolean => !!dome && (overlay ? true : !!win && !win.closed);

  /** Fit the canvas to its window: the whole window, or a square of the chosen size shown as large as it fits. */
  function layout(): void {
    if (!alive() || !win || !canvas || !dome) return;
    const w = win.innerWidth, h = win.innerHeight;
    if (saved.size === 'window') {
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      dome.setSize(w, h, (win.devicePixelRatio || 1) * sharp, 4096 * sharp);
    } else {
      const side = Math.min(w, h);
      canvas.style.width = `${side}px`;
      canvas.style.height = `${side}px`;
      dome.setSize(saved.size, saved.size, 1, saved.size);
    }
  }

  function close(): void {
    stopRecording();
    app.onRendered(null);
    // Let go of it first: if disposing ever threw, the next frame would come back here and throw again.
    const old = dome;
    dome = null;
    try {
      old?.dispose();
    } catch (error) {
      console.error(error);
    }
    pace();
    setHold(false);
    canvas = null;
    if (overlay) {
      overlay.remove();
      document.body.classList.remove('dome-here-on', 'dome-rest');
      placeRemote();
      window.removeEventListener('resize', layout);
      window.removeEventListener('pointermove', wake);
      window.clearTimeout(restTimer);
      overlay = null;
    } else if (win && !win.closed) win.close();
    win = null;
    openButton.textContent = 'Open dome window';
    hereButton.textContent = 'View here';
    hereButton.disabled = false;
    openButton.disabled = false;
    recButton.disabled = true;
    ownOut = ownFull = '';
    writeHead();
    remote.hidden = !driving();
    if (!driving()) setDesk(false);
    sectionNote(host, '');
  }

  const forward = new THREE.Vector3();
  const screenUp = new THREE.Vector3();

  /** One dome frame. A failure here must never take the main view with it: after a second of them the dome closes. */
  function draw(): void {
    try {
      drawFrame();
      failures = 0;
    } catch (error) {
      if (failures === 0) console.error(error);
      if (++failures >= 30) {
        close();
        app.toast('The dome picture stopped after a drawing error. Open it again.');
      }
    }
  }

  function drawFrame(): void {
    if (!alive() || !dome) return close();
    if (!shared) {
      app.shareTextures();
      shared = true;
    }
    const now = performance.now();
    const dt = Math.min(0.1, (now - lastDraw) / 1000);
    lastDraw = now;
    const picture = app.picture();

    // Into or out of a first-person view (a ride-along, the sky view) the operator's camera is
    // somewhere else altogether from one frame to the next. Easing across that swept the dome
    // through space, and sometimes through the Earth: it is a cut, back in from black.
    const freeNow = !!picture.free;
    // Freeze. From here the dome shows a still of this very frame and nothing reaches it: the
    // operator may choose things, change world, go aboard or move the clock. (A cut under way is
    // finished first.) What the release has to be judged against is noted now.
    if (hold && !frozen && !cut) {
      frozen = true;
      strayed = thaw = force = false;
      heldCamera = picture.camera;
      picture.camera.getWorldQuaternion(heldQ);
      picture.camera.getWorldPosition(heldOffset).sub(picture.target);
      heldSat = app.selected()?.noradId ?? 0;
      heldTime = app.time();
      heldAt = now;
    }
    if (frozen && !thaw) {
      if (picture.camera !== heldCamera || picture.other || busy) strayed = true;
      if (!hold) {
        // Released. If the operator's view is still nearly the one that was frozen, the dome
        // simply carries on (the calm camera takes up the difference); anything else — another
        // scene, another object, a first-person view, a jump in time, a long way round — is
        // gone to as a planetarium does it: the still fades to black and the new view fades in.
        const q = picture.camera.getWorldQuaternion(new THREE.Quaternion());
        const offset = picture.camera.getWorldPosition(new THREE.Vector3()).sub(picture.target);
        const turned = THREE.MathUtils.radToDeg(heldQ.angleTo(q));
        const moved = heldOffset.length() > 1e-6 ? offset.distanceTo(heldOffset) / heldOffset.length() : offset.length() > 1e-6 ? 1 : 0;
        const elapsed = now - heldAt;
        const drift = Math.abs(app.time() - heldTime - elapsed * app.speed());
        // Aboard a spacecraft the ground below is somewhere else within seconds: carrying on from a still would jump.
        const jumped = drift > Math.max(300_000, Math.abs(elapsed * app.speed()) * 0.1) || (freeNow && Math.abs(elapsed * app.speed()) > 3000);
        // Near enough to travel to: the dome's camera can be there within LONG_WAY_S, going round
        // whatever is solid (it has timed the way itself, from where the still was taken).
        const near = saved.calm ? eye.etaS <= LONG_WAY_S : turned < 1 && moved < 0.02;
        if (force || strayed || jumped || !near || (app.selected()?.noradId ?? 0) !== heldSat || freeNow !== wasFree) {
          thaw = true;
          cut = 'out';
          dark = 0;
        } else frozen = false;
        force = false;
        heldCamera = null;
      }
    }
    if (freeNow !== wasFree) {
      wasFree = freeNow;
      eye.snap();
      if (frozen) strayed = true; // the still stays; the release will come back in from black
      else {
        fade = 0;
        cut = 'in';
        dark = 0;
      }
    }
    // An autoplay goes to its next scene with a flight across the sky. Chased at a few degrees a
    // second the dome was still swinging round all through the next scene (104° behind, measured).
    // So it does what a planetarium does: fades out as the flight begins, waits in the dark until
    // the view has landed (five seconds at most), and comes back there.
    // The same holds for everything else, since 1.0.3. The dome's camera travels to the operator's
    // view only when it can be there within LONG_WAY_S (it times the way itself, round what is
    // solid). A longer way is cut: at once when the app is flying the operator's camera (an
    // autoplay, a click's flight, a journey), and for the operator's own hand as soon as the view
    // has come to rest, so a slow drag is still followed calmly and never blinks. Not during a
    // dissolve: the two scenes are followed together, and the cut waits for the new one.
    const auto = saved.calm && !frozen && app.autoplaying();
    const led = auto || !!picture.flying; // the app is moving the operator's camera
    if (saved.calm && !frozen && !cut && !busy && !picture.other && !freeNow && eye.etaS > LONG_WAY_S && (led || eye.restS > REST_S)) {
      cut = 'out';
      dark = 0;
    }
    if (cut === 'out') {
      fade -= dt / 0.4;
      if (fade <= 0) {
        fade = 0;
        dark += dt;
        // In the dark until the operator's view has landed (five seconds at most), then there.
        if (!(busy && dark < 8) && !(saved.calm && !thaw && (led ? eye.leadDegS > 5 || !!picture.flying : eye.restS <= 0) && dark < 5)) {
          eye.snap();
          frozen = thaw = false; // a release's fade has reached black: the live picture comes back
          cut = 'in';
          dark = 0;
        }
      }
    } else if (cut === 'in') {
      fade += dt / 0.6;
      if (fade >= 1) {
        fade = 1;
        cut = null;
      }
    }

    if (role === 'display' && linkOpen) {
      if (arriving && want && camB && !cut && !frozen) {
        // Just linked. The calm camera would turn slowly across the sky from wherever this page
        // began (77° after a reload, measured: a quarter of a minute of swinging overhead), so
        // go to the operator's view as a cut does: out to black, there (after the journey, if
        // the operator is at another world), and back in.
        arriving = false;
        cut = 'out';
        dark = 0;
      }
      if (now - reconciledAt > 250 && !busy) {
        reconciledAt = now;
        void reconcile().catch((error) => console.error(error));
      }
      if (!busy) applyCam(picture, now);
    }
    eye.update(picture, dt, { calm: saved.calm, turnDegS: saved.turnDegS, hold: frozen });
    // In the sky view the dome is the sky itself, level with the horizon; which way is "front"
    // follows the dome's own calm camera, not the operator's hand.
    const standing = app.ground();
    const ground = saved.level ? standing : null;
    // Riding along inside a cabin (the ride-along's choice: Settings.cabin): the dome is turned
    // the way that cabin faces, and every face of the fisheye draws the cabin itself over the
    // view (render/cabins/cabinPass.ts, the picture's overlay).
    const cabin = freeNow && !standing ? picture.cabin ?? null : null;
    forward.set(0, 0, -1).applyQuaternion(eye.pose.quaternion);
    const aim: DomeAim = ground
      ? { kind: 'horizon', up: ground.up, front: forward.clone() }
      : cabin
        ? cabinAim(cabin, forward, screenUp.set(0, 1, 0).applyQuaternion(eye.pose.quaternion), saved.tiltDeg)
        : { kind: 'camera' };
    // Zoom. In a first-person view the wheel narrows the operator's field of view; a dome has
    // no field of view to narrow, so the scene is magnified instead, about the line of sight.
    // Not inside a cabin: the cabin would be magnified with the view (the wheel's narrower
    // lens on the operator's screen then stays there). A linked display takes the operator's
    // zoom, not its own camera's.
    const fov = role === 'display' && linkOpen && linkFov ? linkFov : picture.camera.fov;
    const wanted = freeNow && !cabin ? Math.min(4, Math.max(1, Math.tan(THREE.MathUtils.degToRad(RIDE_FOV / 2)) / Math.tan(THREE.MathUtils.degToRad(fov / 2)))) : 1;
    zoom += (wanted - zoom) * Math.min(1, dt * 4);
    if (Math.abs(zoom - wanted) < 0.002) zoom = wanted;
    // Names are placed for the unmagnified picture, and are left off a cabin's view.
    const named = saved.labels && !cabin && zoom < 1.02;
    dome.render({
      picture,
      pose: eye.pose,
      otherPose: eye.otherPose,
      aim,
      // (maxFace is always this version's: an operator's page from before 1.0.2 still sends 2,048.)
      options: { ...saved, maxFace: DOME_DEFAULTS.maxFace, detail, labelDeg: named ? saved.labelDeg : 0, zoom, zoomOffDeg: 90 - saved.aimDeg },
      labels: named && !frozen ? app.domeLabels(eye.pose.position) : [],
      fade,
      still: frozen,
    });

    frames++;
    if (now - since >= 1000) {
      const fps = (frames * 1000) / (now - since);
      frames = 0;
      since = now;
      // (Not while frozen: a still costs nothing to show, so its frame rate says nothing about the picture.)
      if (saved.auto && !frozen && fps > 5 && now - startedAt > 8000) { // (a few frames a second is a hidden or throttled window, not a slow one)
        // Under ~40 frames a second for two seconds running: draw a step less sharply, then see
        // whether that helped. If it did not, the picture's detail is not what holds the frame
        // rate back (a 30 Hz output, a busy machine): put it back and leave it alone.
        // The second step is the output's own size (see `sharp`): tried when less detail did not
        // help or has run out, after four slow seconds, on the "Window" output only (a recording
        // square keeps its size). If that does not help either, both are put back for good.
        if (trial) {
          if (++trial.seconds >= 2) {
            if (fps < trial.fps * 1.12) {
              if (trial.what === 'detail') {
                detail = trial.from;
                detailFailed = true;
              } else {
                sharp = trial.from;
                layout();
                settled = true;
              }
            }
            trial = null;
          }
        } else if (!settled) {
          slow = fps < 40 ? slow + 1 : 0;
          if (slow >= 2 && detail > 0.5 && !detailFailed) {
            trial = { what: 'detail', from: detail, fps, seconds: 0 };
            detail = Math.max(0.5, detail - 0.15);
            slow = 0;
            calmSeconds = 0;
          } else if (slow >= 4) {
            if (sharp > 0.5 && saved.size === 'window') {
              trial = { what: 'output', from: sharp, fps, seconds: 0 };
              sharp -= 0.25;
              layout();
            } else if (detailFailed) settled = true;
            slow = 0;
            calmSeconds = 0;
          }
        }
        // A slow moment passes (a scene's first sight, ground tiles arriving). After fifteen
        // smooth seconds give a step of detail back, twice a session at most, so one hiccup
        // does not cost sharpness for the rest of the show and it cannot see-saw either.
        calmSeconds = !trial && fps >= 52 ? calmSeconds + 1 : 0;
        if (detail < 0.99 && raises < 2 && calmSeconds >= 15) {
          detail = Math.min(1, detail + 0.15);
          raises++;
          calmSeconds = 0;
        } else if (sharp < 0.99 && !sharpRaised && calmSeconds >= 30) {
          // (Once only, and after longer: each change of size makes the buffers anew.)
          sharp += 0.25;
          sharpRaised = true;
          calmSeconds = 0;
          layout();
        }
      }
      const { width, height } = dome.size;
      const behind = frozen ? 'frozen' : saved.calm && eye.lagDeg > 2 ? `${Math.round(eye.lagDeg)}° behind your view` : '';
      ownOut = outWords(width, height, detail, sharp, fps, behind, recorder ? `recording ${clock(now - recordStart)}` : '');
      ownFull = sharpness(width, height, detail, sharp);
      writeHead();
      sectionNote(host, recorder ? 'Recording' : 'On');
      if (role === 'display' && linkOpen && win) {
        // Does this window fill its screen? A dome display in a window with the browser's bars
        // round it draws fewer pixels than the projectors have; the operator is told.
        const ratio = win.devicePixelRatio || 1;
        const fills = win.innerWidth >= win.screen.width - 2 && win.innerHeight >= win.screen.height - 2;
        link?.send({ k: 'r', fps: Math.round(fps), w: width, h: height, lag: saved.calm && !frozen ? Math.round(eye.lagDeg) : 0, detail, sharp,
          fills, sw: Math.round(win.screen.width * ratio), sh: Math.round(win.screen.height * ratio) });
      }
      const lag = saved.calm && eye.lagDeg > 2 ? `${Math.round(eye.lagDeg)}° behind` : '';
      remoteState.textContent = frozen || hold ? 'frozen' : lag || 'with your view';
    }
  }

  /** Start drawing into `target` (a canvas already in its document). */
  function start(target: HTMLCanvasElement): boolean {
    canvas = target;
    try {
      dome = new DomeRenderer(target);
    } catch (error) {
      console.error(error);
      app.toast('The dome picture could not start its graphics');
      close();
      return false;
    }
    layout();
    eye.snap();
    frozen = thaw = strayed = force = false;
    heldCamera = null;
    fade = 1;
    cut = null;
    dark = 0;
    failures = 0;
    wasFree = false;
    calmSeconds = 0;
    raises = 0;
    frames = 0;
    since = startedAt = performance.now();
    freshDetail();
    lastDraw = performance.now();
    pace();
    // Over this window ("View here", and always on a dome display) the dome's picture covers the
    // app's own view completely: the app then skips drawing it, which leaves the graphics card
    // to the dome (at 4K that is half the work of a frame).
    app.onRendered(draw, !!overlay);
    recButton.disabled = false;
    ownOut = 'Starting';
    ownFull = '';
    writeHead();
    remoteState.textContent = '';
    remote.hidden = false;
    return true;
  }

  /** The dome window: a second window, meant for the display (or the capture input) that feeds the dome. */
  function openWindow(): void {
    if (win && !win.closed && !overlay) {
      win.focus();
      return;
    }
    win = window.open('', 'apsis-dome', 'popup=yes,width=900,height=900');
    if (!win) {
      app.toast('The browser blocked the dome window: allow pop-ups for this site');
      return;
    }
    const doc = win.document;
    doc.title = 'Apsis · Dome';
    doc.head.innerHTML = `<meta charset="utf-8"><style>
      html, body { margin: 0; height: 100%; background: #000; overflow: hidden; }
      body { display: grid; place-items: center; font: 14px/1.45 system-ui, sans-serif; color: #c8d6e8; }
      canvas { display: block; }
      .hint { position: fixed; left: 50%; bottom: 18px; transform: translateX(-50%); max-width: min(560px, 90vw);
        padding: 10px 14px; border-radius: 10px; background: rgba(10, 16, 28, 0.88); border: 1px solid rgba(150, 185, 230, 0.26);
        text-align: center; transition: opacity 0.6s; }
      .hint.gone { opacity: 0; pointer-events: none; }
      body.full { cursor: none; }
    </style>`;
    doc.body.innerHTML = '';
    const target = doc.createElement('canvas');
    doc.body.appendChild(target);
    const hint = doc.createElement('div');
    hint.className = 'hint';
    hint.innerHTML = 'Move this window to the dome’s display, then double-click (or press F) for full screen. G shows a calibration grid.<br>Keep the Apsis window open and visible: the dome is drawn from it.';
    doc.body.appendChild(hint);
    let hintTimer = 0;
    const popup = win;
    const flashHint = () => {
      hint.classList.remove('gone');
      popup.clearTimeout(hintTimer);
      hintTimer = popup.setTimeout(() => hint.classList.add('gone'), 6000);
    };
    flashHint();

    const toggleFull = () => {
      if (popup.document.fullscreenElement) void popup.document.exitFullscreen();
      else void popup.document.documentElement.requestFullscreen().catch(() => undefined);
    };
    doc.addEventListener('dblclick', toggleFull);
    doc.addEventListener('mousemove', () => {
      if (!popup.document.fullscreenElement) flashHint();
    });
    doc.addEventListener('fullscreenchange', () => {
      doc.body.classList.toggle('full', !!popup.document.fullscreenElement);
      if (popup.document.fullscreenElement) hint.classList.add('gone');
    });
    doc.addEventListener('keydown', (event) => {
      if (event.key === 'f' || event.key === 'F') return toggleFull();
      if (event.key === 'g' || event.key === 'G') return setGrid(!saved.grid);
      if (event.key === 'Escape') return; // the browser's own: leave full screen
      // Anything else is meant for the app (Space to pause, the views, the arrows): pass it on.
      window.dispatchEvent(new KeyboardEvent('keydown', {
        key: event.key, code: event.code, shiftKey: event.shiftKey, altKey: event.altKey,
        ctrlKey: event.ctrlKey, metaKey: event.metaKey, repeat: event.repeat, bubbles: true, cancelable: true,
      }));
    });
    win.addEventListener('resize', layout);
    win.addEventListener('pagehide', () => setTimeout(() => (win?.closed ? close() : undefined), 0));
    if (start(target)) {
      openButton.textContent = 'Close dome window';
      hereButton.disabled = true;
    }
  }

  /**
   * "View here": the dome picture over this whole window. For a computer whose only display IS
   * the dome (or is mirrored to it), and for trying the settings without a second display. The
   * picture lets the mouse through, so dragging and zooming still move the camera, and the keys
   * work as usual (Escape still steps out to the solar system): the button in the corner goes back.
   */
  function openHere(): void {
    if (dome) return;
    overlay = document.createElement('div');
    overlay.className = 'dome-here';
    const target = document.createElement('canvas');
    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'dome-here-back';
    back.textContent = 'Leave the dome view';
    back.addEventListener('click', close);
    overlay.append(target, back);
    document.body.appendChild(overlay);
    document.body.classList.add('dome-here-on');
    placeRemote();
    win = window;
    window.addEventListener('resize', layout);
    window.addEventListener('pointermove', wake);
    wake();
    if (start(target)) {
      hereButton.textContent = 'Leave dome view';
      openButton.disabled = true;
    }
  }

  openButton.addEventListener('click', () => (dome ? close() : openWindow()));
  hereButton.addEventListener('click', () => (dome ? close() : openHere()));
  window.addEventListener('beforeunload', () => {
    if (!overlay && win && !win.closed) win.close();
  });

  // ------------------------------------------------------------------ recording

  let recorder: MediaRecorder | null = null;
  let chunks: Blob[] = [];
  let recordStart = 0;
  const clock = (ms: number) => {
    const s = Math.floor(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };

  function startRecording(): void {
    if (!canvas || typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
      app.toast('This browser cannot record the dome window');
      return;
    }
    const mimeType = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find((type) => MediaRecorder.isTypeSupported(type));
    const pixels = (dome?.size.width ?? 2048) * (dome?.size.height ?? 2048);
    try {
      // About 10 bits per pixel a second: ~40 Mbit/s for a 2K square, ~170 for 4K. Fulldome is
      // unforgiving of compression (a starfield is all fine detail), and the file is converted later anyway.
      recorder = new MediaRecorder(canvas.captureStream(30), { mimeType, videoBitsPerSecond: Math.round(pixels * 10) });
    } catch (error) {
      console.error(error);
      app.toast('Recording could not start');
      recorder = null;
      return;
    }
    chunks = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    const type = recorder.mimeType || mimeType || 'video/webm';
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type });
      chunks = [];
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      link.download = `apsis-dome-${dome?.size.width ?? ''}-${stamp}.${type.includes('mp4') ? 'mp4' : 'webm'}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    };
    recorder.start(1000);
    recordStart = performance.now();
    recButton.textContent = 'Stop';
    recButton.classList.add('is-rec');
  }

  function stopRecording(): void {
    if (!recorder) return;
    if (recorder.state !== 'inactive') recorder.stop();
    recorder = null;
    recButton.textContent = 'Record';
    recButton.classList.remove('is-rec');
  }

  recButton.addEventListener('click', () => (recorder ? stopRecording() : startRecording()));

  // ------------------------------------------------------------------ a dome on another computer
  //
  // Nothing of the picture crosses the link. The operator's page says, a few times a second,
  // where it is (the world, what is selected, a first-person view), its settings, the dome's
  // own settings with Hold and Cut, and fifteen times a second its clock and its camera. The
  // display is a whole Apsis of its own: it goes to the same place the way a visitor would,
  // sets the same switches, keeps its clock on the operator's, puts its camera where the
  // operator's is, and its dome camera follows that calmly, as it follows a local operator.

  const linkInput = panel.querySelector<HTMLInputElement>('.dome-link-code')!;
  const linkGo = panel.querySelector<HTMLButtonElement>('.dome-link-go')!;
  const linkState = panel.querySelector<HTMLElement>('.dome-link-state')!;
  const linkReload = panel.querySelector<HTMLButtonElement>('.dome-link-reload')!;
  panel.querySelector('.dome-link-url')!.textContent = `${location.host}${location.pathname.replace(/index\.html$/, '')}#display`;
  const LAST_CODE = 'apsis.link.last';
  const OWN_CODE = 'apsis.link.code';
  /** Settings that belong to each computer and are not copied across. */
  const OWN_SETTINGS = new Set(['landing', 'quality', 'uiSize']);
  const wait = (ms: number) => new Promise<void>((done) => window.setTimeout(done, ms));

  type Mode = 'off' | 'satellite' | 'ground';
  /** `id` says which operator's page a message is from: a display follows one page only. */
  interface StateMessage { id?: string; k: 's'; dome: Partial<DomeSaved>; hold: boolean; cut: number; where: string; sat: number; fp: Mode; settings: Record<string, unknown> }
  interface CamMessage { id?: string; k: 'c'; w: string; t: number; sp: number; live: boolean; o: number[]; q: number[]; l: number[]; u: number[]; ride: boolean; free: boolean; x: boolean; f?: number; at: number }

  const fpMode = (): Mode => (app.ground() ? 'ground' : app.picture().free ? 'satellite' : 'off');
  /** The scene a "where" line names: '' the tracker (the far view of the Earth with no craft chosen is the same world). */
  const sceneOf = (where: string): string => {
    const q = new URLSearchParams(where);
    const place = q.get('place') ?? '';
    return place === 'earth' && !q.has('craft') ? '' : place;
  };
  /** The craft a camera is held to at another world ('' on the solar system, where nothing carries the camera). */
  const craftOf = (where: string): string => {
    const q = new URLSearchParams(where);
    const place = q.get('place');
    return place && place !== 'system' ? q.get('craft') ?? '' : '';
  };

  // ---- the operator's end

  // A display follows ONE operator's page. Two pages linked with the same code (a second window
  // or tab, a page left open on the dome computer, somebody else's laptop) each sent their own
  // camera and their own Freeze, and the display obeyed both in turn: frozen by one and released
  // by the other several times a second, its camera thrown between two views. On the dome that
  // was a picture that kept starting to follow the operator and snapping back. Every message now
  // says whose it is; the display follows the page that linked last and tells the other.
  let myId = '';
  const lastTarget = new THREE.Vector3();
  const lastPlace = new THREE.Vector3();
  const moved = new THREE.Vector3();
  const offset = new THREE.Vector3();
  let rodeAt = -1e9; // when the camera was last being carried along by what it looks at
  let camAt = 0;
  let stateAt = 0;
  let keyAt = 0;
  let stateText = '';
  function sendFrame(now: number): void {
    const picture = app.picture();
    // Is the camera being carried by its target (a followed satellite, a planet with the clock
    // running)? Then the display keeps ITS copy of that object in view: two clocks a tenth of
    // a second apart put a satellite hundreds of metres apart.
    const step = moved.copy(picture.target).sub(lastTarget).length();
    offset.copy(picture.camera.position).sub(lastPlace).sub(moved);
    if (step > 1e-7 && offset.length() <= 0.5 * step) rodeAt = now;
    lastTarget.copy(picture.target);
    lastPlace.copy(picture.camera.position);
    if (now - camAt >= 66) {
      camAt = now;
      const t = app.time(), sp = app.speed();
      offset.copy(picture.camera.position).sub(picture.target);
      link?.send({
        id: myId,
        k: 'c', w: app.where(), t, sp, live: sp === 1 && Math.abs(t - Date.now()) < 1500,
        o: offset.toArray(), q: picture.camera.quaternion.toArray(), l: picture.target.toArray(), u: picture.camera.up.toArray(),
        ride: now - rodeAt < 300, free: !!picture.free, x: !!picture.other, f: picture.camera.fov,
      });
    }
    if (now - stateAt >= 250) {
      stateAt = now;
      const state: StateMessage = { id: myId, k: 's', dome: saved, hold, cut: cutCount, where: app.where(), sat: app.selected()?.noradId ?? 0, fp: fpMode(), settings: app.settings() as unknown as Record<string, unknown> };
      const text = JSON.stringify(state);
      if (text !== stateText || now - keyAt > 2000) {
        stateText = text;
        keyAt = now;
        link?.send(JSON.parse(text) as Record<string, unknown>);
      }
    }
  }
  let pumping = false;
  const pump = (now: number): void => {
    if (role !== 'operator' || !link) return void (pumping = false);
    if (linkOpen) {
      try {
        sendFrame(now);
      } catch (error) {
        console.error(error);
      }
    }
    requestAnimationFrame(pump);
  };

  // "Reload the dome": the dome display's page starts afresh, as F5 pressed on that computer
  // would, without a remote-desktop window. It keeps its code, so it links again by itself and
  // comes back to the operator's view. The first press only asks (a dome going dark mid-show
  // through a slip of the mouse would be worse than a second click).
  let reloadArmed = 0; // the timer that takes the question back
  let reloadAt = -1e9; // when the last reload was asked for
  const disarmReload = (): void => {
    window.clearTimeout(reloadArmed);
    reloadArmed = 0;
    linkReload.textContent = 'Reload the dome';
    linkReload.classList.remove('is-on');
  };
  const showReload = (): void => {
    linkReload.hidden = !(role === 'operator' && linkOpen);
    if (linkReload.hidden) disarmReload();
  };
  linkReload.addEventListener('click', () => {
    if (!link || !linkOpen) return;
    if (!reloadArmed) {
      linkReload.textContent = 'Reload now?';
      linkReload.classList.add('is-on');
      reloadArmed = window.setTimeout(disarmReload, 4000);
      return;
    }
    disarmReload();
    link.send({ k: 'reload' });
    reloadAt = performance.now();
    linkState.textContent = 'Reloading the dome display. It links again by itself in a few seconds…';
  });
  /** Is the display away because it was told to reload (within the last minute)? */
  const reloadingNow = (): boolean => performance.now() - reloadAt < 60_000;

  function unlink(): void {
    link?.close();
    link = null;
    role = null;
    linkOpen = false;
    linkGo.textContent = 'Link';
    linkInput.disabled = false;
    linkState.textContent = '';
    farOut = farFull = linkCode = '';
    writeHead();
    showReload();
    remote.hidden = !dome;
    if (!dome) setDesk(false);
    pace();
  }
  function linkTo(code: string): void {
    role = 'operator';
    linkOpen = false;
    stateText = '';
    myId = newCode() + newCode();
    linkGo.textContent = 'Unlink';
    linkInput.disabled = true;
    linkState.textContent = `Looking for dome display ${code}…`;
    linkCode = code;
    farOut = farFull = '';
    writeHead();
    try {
      localStorage.setItem(LAST_CODE, code);
    } catch {
      // private mode
    }
    link = openLink(code, false, {
      open: (via) => {
        linkOpen = true;
        stateText = '';
        linkState.textContent = `Linked to dome display ${code} ${via}`;
        reloadAt = -1e9;
        showReload();
        remote.hidden = false;
        if (!dome) remoteState.textContent = 'linked';
        writeHead();
        pace();
      },
      message: (data) => {
        if (data.k === 'taken' && data.id !== myId) {
          // Another page has linked to this display since this one did: the dome is that page's now.
          unlink();
          linkState.textContent = `Another Apsis window has linked to dome display ${code} and drives it now. Press Link to take the dome back.`;
          return;
        }
        if (data.k !== 'r') return;
        if (performance.now() - reloadAt < 4000) return; // the display is about to go: keep saying so
        const lag = Number(data.lag) > 2 ? `${data.lag}° behind` : '';
        // An older display sends no `fills`: say nothing then.
        const short = data.fills === false ? ` Its window does not fill its screen (${fmtInt(Number(data.sw))} × ${fmtInt(Number(data.sh))}): double-click the dome display, or press F11 there.` : '';
        farFull = sharpness(Number(data.w), Number(data.h), Number(data.detail ?? 1), Number(data.sharp ?? 1));
        linkState.textContent = `Linked to dome display ${code}. ${farFull}, ${data.fps} frames a second${lag ? `, ${lag}` : ''}.${short}`;
        farOut = outWords(Number(data.w), Number(data.h), Number(data.detail ?? 1), Number(data.sharp ?? 1), Number(data.fps), hold ? 'frozen' : lag, data.fills === false ? 'window not full screen' : '');
        writeHead();
        if (!dome) remoteState.textContent = hold ? 'frozen' : lag || 'with your view';
      },
      lost: () => {
        linkOpen = false;
        linkState.textContent = reloadingNow()
          ? `Dome display ${code} is reloading. It links again by itself…`
          : `Dome display ${code} has gone quiet. Looking for it…`;
        writeHead();
        showReload();
        remote.hidden = !dome;
        pace();
      },
      problem: (text) => (linkState.textContent = text),
    });
    if (!pumping) {
      pumping = true;
      requestAnimationFrame(pump);
    }
  }
  linkInput.addEventListener('input', () => (linkInput.value = cleanCode(linkInput.value)));
  linkInput.addEventListener('keydown', (event) => {
    event.stopPropagation(); // the tracker's one-letter shortcuts must not fire while a code is typed
    if (event.key === 'Enter') linkGo.click();
  });
  linkGo.addEventListener('click', () => {
    if (role === 'operator') return unlink();
    const code = cleanCode(linkInput.value);
    if (code.length < 5) return void (linkState.textContent = 'Type the five characters the dome display shows.');
    linkTo(code);
  });
  try {
    linkInput.value = cleanCode(localStorage.getItem(LAST_CODE) ?? '');
  } catch {
    // private mode
  }

  // ---- the display's end

  let master: string | null = null; // the operator's page this display follows (its id); null: none yet
  const ousted = new Set<string>(); // pages another page has taken the dome from
  let toldAt = -1e9;
  /**
   * Is this message from the page the display follows? The page that linked last has the dome:
   * a page not heard from before takes over (and comes in from black, like a first link); the
   * one it took over from is ignored from then on, and told so. (Which is "last" is judged by
   * when it is first heard here, not by its clock: two computers' clocks differ.)
   */
  function mine(data: Record<string, unknown>): boolean {
    const id = typeof data.id === 'string' ? data.id : '';
    if (id === master) return true;
    if (ousted.has(id)) {
      const now = performance.now();
      if (now - toldAt > 1000) {
        toldAt = now;
        link?.send({ k: 'taken', id: master ?? '' });
      }
      return false;
    }
    if (master !== null) {
      // Another page takes over: what the last one asked for (its view, its Freeze) is dropped.
      ousted.add(master);
      want = null;
      camA = camB = null;
      cutCount = -1;
      arriving = true;
      link?.send({ k: 'taken', id });
    }
    master = id;
    return true;
  }
  let want: StateMessage | null = null; // what the operator's page last said
  let camA: CamMessage | null = null; // the two newest camera messages: the picture is drawn between them
  let camB: CamMessage | null = null;
  let failed: string | null = null; // a place this page could not follow the operator to (null: none; '' is the tracker)
  let triedMode = -1e9;
  const qa = new THREE.Quaternion();
  const qb = new THREE.Quaternion();
  const va = new THREE.Vector3();

  /** Bring this page to where the operator's is: settings, world, selection, first-person view, clock. */
  async function reconcile(): Promise<void> {
    const state = want;
    if (!state) return;
    const mine = app.settings() as unknown as Record<string, unknown>;
    for (const [key, value] of Object.entries(state.settings ?? {})) {
      if (!OWN_SETTINGS.has(key) && key in mine && mine[key] !== value) app.setSetting(key as never, value as never);
    }
    const here = app.where();
    if (sceneOf(state.where) !== sceneOf(here) || craftOf(state.where) !== craftOf(here)) {
      if (state.where === failed) return;
      busy = true;
      // Another world is travelled to as a visitor would, the scenes dissolving on the dome.
      // A craft chosen or let go simply appears, so the dome goes there through black.
      const appears = sceneOf(state.where) === sceneOf(here) || new URLSearchParams(state.where).has('craft');
      try {
        if (appears && dome && !cut && !frozen) {
          cut = 'out';
          await wait(450);
        }
        if (!(await app.goWhere(state.where))) failed = state.where;
        if (appears) await wait(350);
      } catch (error) {
        failed = state.where;
        console.error(error);
      } finally {
        busy = false;
      }
      return;
    }
    failed = null;
    const now = performance.now();
    if (!sceneOf(here)) {
      const sat = state.sat ? app.catalog()?.byNorad.get(state.sat) ?? null : null;
      if ((sat?.noradId ?? 0) !== (app.selected()?.noradId ?? 0)) app.select(sat);
      const mode = fpMode();
      if (mode !== state.fp && now - triedMode > 3000) {
        triedMode = now;
        if (mode === 'satellite') app.toggle('ride', false);
        if (mode === 'ground') app.toggle('sky', false);
        if (state.fp === 'satellite') app.toggle('ride', true);
        if (state.fp === 'ground') app.toggle('sky', true);
      }
    }
    // The clock. Live means each computer's own present. Otherwise stay on the operator's time:
    // a large difference is a jump, a small one is taken up by running a little fast or slow.
    const cam = camB;
    if (!cam || now - cam.at > 3000) return;
    if (cam.live) {
      if (Math.abs(app.time() - Date.now()) > 3000) app.jumpToNow();
      if (app.speed() !== 1) app.setSpeed(1);
      return;
    }
    const expected = cam.t + (now - cam.at) * cam.sp;
    const error = expected - app.time();
    if (Math.abs(error) > Math.max(600, Math.abs(cam.sp) * 500)) {
      app.jumpTo(expected);
      if (app.speed() !== cam.sp) app.setSpeed(cam.sp);
    } else {
      const trimmed = cam.sp === 0 || Math.abs(cam.sp) < 2 ? cam.sp : cam.sp + error / 1500;
      if (Math.abs(app.speed() - trimmed) > Math.abs(cam.sp) * 0.002) app.setSpeed(trimmed);
    }
  }

  /** Put this page's camera where the operator's is; the dome's own camera then follows it calmly. */
  function applyCam(picture: DomePicture, now: number): void {
    const b = camB;
    if (!b || !want || b.x || picture.other || now - b.at > 1500) return; // a hidden operator's tab sends nothing: carry on alone
    const here = app.where();
    if (sceneOf(b.w) !== sceneOf(here)) return;
    const a = camA && !camA.x && camA.w === b.w && camA.free === b.free && camA.ride === b.ride && b.at - camA.at < 400 ? camA : b;
    const span = b.at - a.at;
    const f = span > 0 ? Math.min(1, Math.max(0, (now - b.at) / span)) : 1;
    qa.fromArray(a.q).slerp(qb.fromArray(b.q), f);
    if (picture.free || b.free) {
      if (picture.free && b.free) picture.camera.quaternion.copy(qa); // aboard: this page rides its own copy of the craft
      return;
    }
    const same = sceneOf(here) ? craftOf(b.w) === craftOf(here) : want.sat === (app.selected()?.noradId ?? 0);
    if (!(b.ride && same)) picture.target.fromArray(a.l).lerp(va.fromArray(b.l), f);
    picture.camera.position.fromArray(a.o).lerp(va.fromArray(b.o), f).add(picture.target);
    picture.camera.quaternion.copy(qa);
    picture.camera.up.fromArray(b.u);
    picture.camera.updateMatrixWorld();
  }

  if (isDomeDisplay()) {
    role = 'display';
    document.body.classList.add('dome-display');
    let code = '';
    try {
      code = cleanCode(localStorage.getItem(OWN_CODE) ?? '');
    } catch {
      // private mode: a new code each visit
    }
    if (code.length < 5) code = newCode();
    try {
      localStorage.setItem(OWN_CODE, code);
    } catch {
      // private mode
    }
    // What the dome shows until an operator links: the code to type. It is the one thing ever
    // written on a dome's picture, and it leaves as soon as the two computers are talking.
    const plate = document.createElement('div');
    plate.className = 'dome-plate';
    plate.innerHTML = `<div class="dome-plate-in"><div class="dome-plate-name">Apsis · dome display</div><div class="dome-plate-code">${code}</div>
      <p class="dome-plate-how">On your own computer open Apsis, then Tools, Planetarium dome, Setup, and type this code.</p>
      <p class="dome-plate-note">Double-click to fill the screen.</p></div>`;
    document.body.appendChild(plate);
    const note = plate.querySelector<HTMLElement>('.dome-plate-note')!;
    const begin = (): void => {
      if (!app.ready()) return void window.setTimeout(begin, 400);
      if (!dome) openHere();
    };
    begin();
    document.addEventListener('dblclick', () => {
      if (document.fullscreenElement) void document.exitFullscreen();
      else void document.documentElement.requestFullscreen().catch(() => undefined);
    });
    const GAP_MS = 10_000; // a gap in the link shorter than this is not shown on the dome
    let lostAt = -1e9;
    let waiting = 0;
    link = openLink(code, true, {
      open: () => {
        linkOpen = true;
        // The first sight of the operator's view comes in from black. Not after a short gap in
        // the link: the dome carried on alone meanwhile and simply follows again (a long way is
        // cut anyway), and a frozen dome stays as it is.
        arriving = !hold && performance.now() - lostAt > GAP_MS;
        window.clearTimeout(waiting);
        cutCount = -1;
        master = null;
        ousted.clear();
        plate.classList.add('is-linked');
      },
      message: (data) => {
        if ((data.k === 'c' || data.k === 's') && !mine(data)) return;
        if (data.k === 'c') {
          camA = camB;
          camB = { ...(data as unknown as CamMessage), at: performance.now() };
          linkFov = camB.free && Number.isFinite(camB.f) ? Number(camB.f) : 0;
        } else if (data.k === 'reload') {
          // The operator pressed "Reload the dome": start this page afresh, as F5 here would. The
          // code is let go of first, so the page that comes back can take it again at once.
          link?.close();
          link = null;
          location.reload();
        } else if (data.k === 's') {
          const state = data as unknown as StateMessage;
          want = state;
          // The dome's settings are the operator's, "Keep it smooth" included (this page has no
          // controls of its own). Only the picture's size is this computer's: its whole screen.
          const smooth = saved.auto;
          saved = { ...saved, ...state.dome, size: 'window', detail: 1 };
          if (saved.auto !== smooth) freshDetail();
          show();
          if (hold !== !!state.hold) setHold(!!state.hold);
          if (cutCount < 0) cutCount = state.cut;
          else if (state.cut !== cutCount) {
            cutCount = state.cut;
            cutNow();
          }
        }
      },
      lost: () => {
        // The link has gone: the dome keeps what it has. A FROZEN dome stays frozen (until 1.0.3
        // it was released here, and frozen again when the link came back a moment later: with
        // the operator moving, the picture started after the new view and was caught again, each
        // time the link dropped). Only an operator's page releases it: this one when it is
        // back, or the next to link. The code is not written over the picture for a short gap.
        linkOpen = false;
        lostAt = performance.now();
        want = null;
        camA = camB = null;
        window.clearTimeout(waiting);
        waiting = window.setTimeout(() => {
          if (linkOpen) return;
          plate.classList.remove('is-linked');
          plate.classList.add('is-waiting');
        }, GAP_MS);
      },
      problem: (text) => (note.textContent = text),
    });
    // However this page goes (a reload asked for by the operator, F5, closing it), let go of the
    // code at once, so the page that comes next can take it.
    window.addEventListener('pagehide', () => link?.close());
  }
}

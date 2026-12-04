/**
 * Planetarium dome: a second window that shows the app as a domemaster (the circular fisheye
 * every fulldome system takes), driven by this window. Reserved element: #dome-body, in
 * Objects → Tools (computers only).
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
 *     no faster than a set turn rate; "Hold" keeps it still while the operator finds the next
 *     view, "Cut" jumps there through black. The app's idle turning is slowed while the dome is
 *     on (app.setPace) and the autoplay stays longer on each scene.
 *   - NAMES in the picture itself (the app's name tags are page elements a dome never sees).
 *   - A CLEAN picture: orbit lines stay on the operator's screen and off the dome.
 *   - FROM THE SUN: on the whole solar system the dome stands at the Sun and looks out, the way
 *     the operator's own view is turned — the planets all round the audience.
 *
 * Calibration values are the dome's, not the visitor's, so they are kept apart from Settings
 * (localStorage `apsis.dome`).
 *
 * The dome window is drawn from THIS window's frame loop: if this window is hidden or minimised
 * the browser stops drawing it, and the dome freezes. The window's own hint says so.
 */

import './dome.css';
import * as THREE from 'three';
import { DOME_DEFAULTS, DomeCamera, DomeRenderer, type DomeAim, type DomeOptions } from '../render/dome.ts';
import type { App } from '../ui/app.ts';
import { $, fmtInt, sectionNote } from '../ui/dom.ts';

type OutputSize = 'window' | 2048 | 4096;

interface DomeSaved extends DomeOptions {
  size: OutputSize;
  /** In the sky view, keep the dome level with the real horizon (the planetarium's own sky). */
  level: boolean;
  /**
   * Aboard a spacecraft, what the audience looks out of: nothing (the open view), the Space
   * Station's Cupola (straight down at the Earth), or a flight deck (the horizon ahead).
   */
  inside: 'none' | 'cupola' | 'deck';
  /** The dome follows the operator's view calmly instead of copying it. */
  calm: boolean;
  /** The fastest the dome's view may turn, degrees a second. */
  turnDegS: number;
  /** The app's idle turning while the dome is on, per cent of its usual pace. */
  driftPct: number;
  /** Names drawn on the dome. */
  labels: boolean;
  /** Lower the picture's detail when the frame rate drops. */
  auto: boolean;
  /** On the whole solar system, stand at the Sun and look out. */
  sun: boolean;
}

const STORE = 'apsis.dome';
/** During an autoplay, a view this far ahead of the dome (degrees) is reached by a cut, not a turn. */
const AUTO_CUT_DEG = 25;
const DEFAULTS: DomeSaved = { ...DOME_DEFAULTS, size: 'window', level: true, calm: true, turnDegS: 6, driftPct: 25, labels: true, auto: true, sun: false, inside: 'cupola' };

/** Where the Earth's horizon sits in a flight deck's windscreen: degrees above the dome's front rim. */
const DECK_HORIZON_DEG = 27;
/** The Earth's radius in the tracker's scene (1 unit = 1,000 km). */
const EARTH_UNITS = 6.371;

/**
 * How the dome is turned inside a cabin, for a craft at `position` (tracker scene, the Earth at
 * the origin) whose camera looks along `look`.
 *  - Cupola: the dome's top is straight down at the Earth, as the real Cupola faces.
 *  - Flight deck: heads up, nose along the flight path, the dome's top tipped forward just far
 *    enough that the Earth's horizon ahead lies DECK_HORIZON_DEG above the front rim, in the
 *    windscreen: the Earth below it, the sky above. The horizon's dip follows the height
 *    (20° at the Space Station, 81° at a geostationary satellite, where the Earth is a ball).
 * The renderer leans a level-horizon dome forward by the dome's own tilt; that is undone here,
 * because a cabin is painted on the dome itself, not seen through it.
 */
function cabinAim(cabin: 1 | 2, position: THREE.Vector3, look: THREE.Vector3, tiltDeg: number): DomeAim {
  const zenith = position.clone().normalize();
  const ahead = look.clone().addScaledVector(zenith, -look.dot(zenith));
  if (ahead.lengthSq() < 1e-8) ahead.set(1, 0, 0).addScaledVector(zenith, -zenith.x);
  ahead.normalize();
  let top: THREE.Vector3;
  if (cabin === 1) top = zenith.clone().negate();
  else {
    const disc = THREE.MathUtils.radToDeg(Math.asin(Math.min(1, EARTH_UNITS / position.length()))); // the Earth's angular radius
    const lean = THREE.MathUtils.degToRad(90 + DECK_HORIZON_DEG - disc);
    top = zenith.clone().multiplyScalar(Math.cos(lean)).addScaledVector(ahead, Math.sin(lean));
  }
  // The front, square to the top, in the plane of the flight path.
  const front = ahead.clone().addScaledVector(top, -ahead.dot(top));
  if (front.lengthSq() < 1e-8) front.copy(zenith).addScaledVector(top, -zenith.dot(top));
  front.normalize();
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
  host.innerHTML = `
    <div class="dome-open-row">
      <button class="btn btn-primary dome-open" type="button" title="A second window for the dome's display: everything you do here is drawn there">Open dome window</button>
      <button class="btn dome-here-btn" type="button" title="The dome picture over this window (one display, or trying the settings)">View here</button>
      <button class="btn dome-rec" type="button" disabled title="Save the dome picture as a video (a domemaster) to convert and play on the dome">Record</button>
    </div>
    <p class="dome-status note"></p>

    <div class="group-label">Motion</div>
    <label class="row-toggle" title="The dome has a camera of its own: it follows your view gently instead of copying every move. Off: the dome moves exactly as your screen does."><span>Calm camera</span><input type="checkbox" data-flag="calm" /></label>
    ${sliders('motion')}
    <div class="dome-open-row">
      <button class="btn dome-hold" type="button" title="Keep the dome’s view as it is while you find the next one on your own screen. Release it and the dome travels there calmly.">Hold the dome</button>
      <button class="btn dome-cut" type="button" title="Take the dome to your view at once, through a short fade to black: the planetarium’s way of making a big jump.">Cut to my view</button>
    </div>

    <div class="group-label">Aboard a spacecraft</div>
<p class="note">The audience is on board, looking out of its windows. Drag on your own screen to turn.</p>
    <div class="dome-open-row dome-aboard">
      <button class="btn" type="button" data-aboard="25544" title="Ride the International Space Station, about 420 km up, once round the Earth every 92 minutes">Space Station</button>
      <button class="btn" type="button" data-aboard="48274" title="Ride China’s Tiangong space station">Tiangong</button>
      <button class="btn" type="button" data-aboard="20580" title="Ride the Hubble Space Telescope, about 500 km up">Hubble</button>
      <button class="btn" type="button" data-aboard="selected" title="Ride whatever is selected: any satellite, rocket stage or fragment">Selected</button>
      <button class="btn dome-ashore" type="button" title="Back to the ordinary view of it from outside">Step off</button>
    </div>
    <div class="set-row" title="What the audience looks out of while aboard. Cupola: the Space Station’s seven-window dome seen from inside, straight down at the Earth passing below. Flight deck: the pilot’s seat, laid out like the Space Shuttle’s (six forward windows, two overhead), the Earth’s horizon ahead in the windscreen. Open: no cabin, the plain view from on board."><span>Looking out of</span>
      <div class="segmented dome-cabin"><button data-value="cupola">Cupola</button><button data-value="deck">Flight deck</button><button data-value="none">Open</button></div>
    </div>

    <div class="group-label">Picture</div>
    <label class="row-toggle" title="Names of satellites, worlds, spacecraft and (with their figures on) constellations, drawn in the dome’s picture"><span>Names</span><input type="checkbox" data-flag="labels" /></label>
    <label class="row-toggle" title="Orbit lines and screening cells stay on your screen but are left off the dome"><span>Hide orbit lines</span><input type="checkbox" data-flag="clean" /></label>
    <label class="row-toggle" title="On the whole solar system the dome stands at the Sun and looks out, the way your own view is turned: the planets all round the audience. Turn your view to look round; run time to see them move."><span>From the Sun</span><input type="checkbox" data-flag="sun" /></label>
    ${sliders('picture')}
    <div class="set-row" title="Window: the dome window’s own pixels (best while showing live). 2K and 4K: a square of that size, for recording."><span>Output</span>
      <div class="segmented dome-size"><button data-value="window">Window</button><button data-value="2048">2K</button><button data-value="4096">4K</button></div>
    </div>
    <label class="row-toggle" title="When the frame rate drops, the picture is drawn a little less sharp until it is smooth again"><span>Keep it smooth</span><input type="checkbox" data-flag="auto" /></label>

    <div class="group-label">The dome</div>
    ${sliders('dome')}
    <label class="row-toggle" title="Which way up names are drawn. Off: every seat faces the front (a tilted dome), so names read upright from there, all the way overhead. On: seats in a circle, each name’s top towards the top of the dome."><span>Seats in a circle</span><input type="checkbox" data-flag="ring" /></label>
    <label class="row-toggle" title="In the sky view the dome becomes the sky over the ground station, level with the real horizon, whichever way the camera tilts"><span>Level horizon in the sky view</span><input type="checkbox" class="dome-level" /></label>
    <label class="row-toggle" title="Rings every 10° of height, spokes every 30°, the rim in cyan, the front in orange. G in the dome window."><span>Calibration grid</span><input type="checkbox" class="dome-grid" /></label>
    <button class="dome-link dome-reset" type="button">Reset the dome settings</button>`;

  // Everything above sits in one element that can be lifted out of the Objects panel into a
  // window of its own on the operator's screen ("All controls" on the dome strip): the Objects
  // panel does not exist at another world, and the dome's picture itself never carries a control.
  const panel = document.createElement('div');
  panel.className = 'dome-panel';
  while (host.firstChild) panel.appendChild(host.firstChild);
  host.classList.remove('dome-panel');
  host.appendChild(panel);

  const openButton = panel.querySelector<HTMLButtonElement>('.dome-open')!;
  const recButton = panel.querySelector<HTMLButtonElement>('.dome-rec')!;
  const hereButton = panel.querySelector<HTMLButtonElement>('.dome-here-btn')!;
  const status = panel.querySelector<HTMLElement>('.dome-status')!;
  const sizeButtons = [...panel.querySelectorAll<HTMLButtonElement>('.dome-size button')];
  const cabinButtons = [...panel.querySelectorAll<HTMLButtonElement>('.dome-cabin button')];
  const ranges = [...panel.querySelectorAll<HTMLInputElement>('input[type=range]')];
  const flags = [...panel.querySelectorAll<HTMLInputElement>('input[data-flag]')];
  const holdButton = panel.querySelector<HTMLButtonElement>('.dome-hold')!;
  const cutButton = panel.querySelector<HTMLButtonElement>('.dome-cut')!;
  type Flag = 'calm' | 'labels' | 'clean' | 'sun' | 'auto' | 'ring';
  const level = panel.querySelector<HTMLInputElement>('.dome-level')!;
  const gridBox = panel.querySelector<HTMLInputElement>('.dome-grid')!;

  // The dome remote: what steers the dome's own camera, on screen wherever the operator is while
  // a dome is on. The panel above is a section of the tracker's Objects panel, which the rail
  // at another world does not have, and "View here" hides the whole interface: Hold, Cut and
  // From the Sun were out of reach at Mars and on the solar system, exactly where they are wanted.
  const remote = document.createElement('div');
  remote.className = 'dome-remote';
  remote.hidden = true;
  remote.innerHTML = `<span class="dome-remote-name">Dome</span><span class="dome-remote-state" aria-live="off"></span>
    <button type="button" class="dome-remote-hold" title="Keep the dome’s view as it is while you find the next one; release it and the dome travels there calmly">Hold</button>
    <button type="button" class="dome-remote-cut" title="Take the dome to your view at once, through a short fade to black">Cut</button>
    <button type="button" class="dome-remote-sun" title="On the whole solar system: the dome stands at the Sun and looks out, the planets all round">From the Sun</button>
    <button type="button" class="dome-remote-all" aria-expanded="false" title="Every dome setting, in a window on this screen: motion, names, orbit lines, aboard a spacecraft, calibration">All controls</button>`;
  document.body.appendChild(remote);
  const desk = document.createElement('section');
  desk.className = 'dome-desk panel';
  desk.hidden = true;
  desk.setAttribute('aria-label', 'Dome controls');
  desk.innerHTML = `<header class="dome-desk-head"><span>Dome controls</span><button type="button" class="dome-desk-close" aria-label="Close the dome controls">×</button></header><div class="dome-desk-body"></div>`;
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
    setDesk(!!desk.hidden);
    remoteAll.blur();
  });
  desk.querySelector('.dome-desk-close')!.addEventListener('click', () => setDesk(false));
  const remoteState = remote.querySelector<HTMLElement>('.dome-remote-state')!;
  const remoteHold = remote.querySelector<HTMLButtonElement>('.dome-remote-hold')!;
  const remoteCut = remote.querySelector<HTMLButtonElement>('.dome-remote-cut')!;
  const remoteSun = remote.querySelector<HTMLButtonElement>('.dome-remote-sun')!;
  // A pressed button keeps the keyboard focus, and Space would then press it again instead of pausing the clock.
  for (const button of [remoteHold, remoteCut, remoteSun]) button.addEventListener('click', () => button.blur());

  const show = () => {
    for (const button of sizeButtons) button.classList.toggle('is-on', button.dataset.value === String(saved.size));
    for (const button of cabinButtons) button.classList.toggle('is-on', button.dataset.value === saved.inside);
    for (const input of ranges) {
      const spec = SLIDERS.find((s) => s.key === input.dataset.key)!;
      input.value = String(saved[spec.key]);
      const value = saved[spec.key];
      panel.querySelector(`[data-out="${spec.key}"]`)!.textContent = `${spec.step < 1 ? value.toFixed(1) : Math.round(value)}${spec.unit}`;
    }
    for (const input of flags) input.checked = saved[input.dataset.flag as Flag];
    holdButton.disabled = cutButton.disabled = remoteHold.disabled = remoteCut.disabled = !saved.calm;
    remoteSun.classList.toggle('is-on', saved.sun);
    remoteSun.setAttribute('aria-pressed', String(saved.sun));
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
  for (const button of cabinButtons) button.addEventListener('click', () => {
    const value = button.dataset.value;
    saved.inside = value === 'deck' ? 'deck' : value === 'none' ? 'none' : 'cupola';
    save();
    show();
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
    if (flag === 'calm' && !saved.calm) setHold(false);
    if (flag === 'auto') {
      detail = 1;
      trial = null;
      settled = false;
    }
    // The view from the Sun belongs to the whole solar system: go there if we are somewhere else.
    if (flag === 'sun' && saved.sun && !app.atSun()) app.goSystem();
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
  let hold = false;
  let fade = 1; // 1 = full picture; a cut takes it to black and back
  let cut: 'out' | 'in' | null = null;
  let dark = 0; // seconds spent at black in the cut under way
  let failures = 0; // frames in a row that threw
  let startedAt = 0; // when this dome began drawing: its first seconds compile shaders and say nothing about the machine
  let wasFree = false; // the last frame was a first-person view (ride-along, sky view)
  let calmSeconds = 0; // seconds in a row at a full frame rate, for giving detail back
  let raises = 0; // times detail has been given back this session
  let fromSun = false; // the dome is standing at the Sun right now
  // "Keep it smooth": the share of full detail being drawn, and what the machine has shown it cannot hold.
  let detail = 1;
  let slow = 0;
  let trial: { from: number; fps: number; seconds: number } | null = null; // a step down being judged
  let settled = false; // lowering the detail did not help: something else sets the pace (a 30 Hz output, a busy machine)

  /** Slow the app's own idle turning and autoplay while a dome is being driven; put them back after. */
  function pace(): void {
    if (dome) app.setPace(saved.driftPct / 100, saved.calm ? 2 : 1);
    else app.setPace(1, 1);
  }
  function setHold(on: boolean): void {
    hold = on && saved.calm;
    holdButton.textContent = hold ? 'Release the dome' : 'Hold the dome';
    holdButton.classList.toggle('is-on', hold);
    remoteHold.textContent = hold ? 'Release' : 'Hold';
    remoteHold.classList.toggle('is-on', hold);
  }
  const cutNow = () => {
    if (!dome || cut) return;
    setHold(false);
    cut = 'out';
  };
  holdButton.addEventListener('click', () => setHold(!hold));
  cutButton.addEventListener('click', cutNow);
  remoteHold.addEventListener('click', () => setHold(!hold));
  remoteCut.addEventListener('click', cutNow);
  remoteSun.addEventListener('click', () => setFlag('sun', !saved.sun));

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
      dome.setSize(w, h, win.devicePixelRatio || 1);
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
    status.textContent = '';
    remote.hidden = true;
    setDesk(false);
    sectionNote(host, '');
  }

  const forward = new THREE.Vector3();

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

    // Standing at the Sun, or not, is a different place altogether: change over through black.
    // Into or out of a first-person view (a ride-along, the sky view) the operator's camera is
    // somewhere else altogether from one frame to the next. Easing across that swept the dome
    // through space, and sometimes through the Earth: it is a cut, back in from black.
    const freeNow = !!picture.free;
    if (freeNow !== wasFree) {
      wasFree = freeNow;
      eye.snap();
      fade = 0;
      cut = 'in';
      dark = 0;
    }
    const sunWanted = saved.sun && app.atSun();
    if (sunWanted !== fromSun && !cut) cut = 'out';
    // An autoplay goes to its next scene with a flight across the sky. Chased at a few degrees a
    // second the dome was still swinging round all through the next scene (104° behind, measured).
    // So it does what a planetarium does: fades out as the flight begins, waits in the dark until
    // the view has landed (five seconds at most), and comes back there.
    const auto = saved.calm && !hold && app.autoplaying();
    if (auto && !cut && eye.lagDeg > AUTO_CUT_DEG) cut = 'out';
    if (cut === 'out') {
      fade -= dt / 0.4;
      if (fade <= 0) {
        fade = 0;
        dark += dt;
        if (!(auto && eye.leadDegS > 5 && dark < 5)) {
          fromSun = sunWanted;
          eye.snap();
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

    eye.update(picture, dt, { calm: saved.calm, turnDegS: saved.turnDegS, hold, outward: fromSun });
    // In the sky view the dome is the sky itself, level with the horizon; which way is "front"
    // follows the dome's own calm camera, not the operator's hand.
    const standing = app.ground();
    const ground = saved.level ? standing : null;
    // Aboard a spacecraft, looking out of something: the dome is turned the way that cabin
    // faces and the renderer paints its inside over the picture. Only in the tracker, whose
    // Earth is at the scene's origin.
    const riding = freeNow && !standing && eye.pose.position.lengthSq() > 1;
    const cabin: 0 | 1 | 2 = !riding || saved.inside === 'none' ? 0 : saved.inside === 'deck' ? 2 : 1;
    forward.set(0, 0, -1).applyQuaternion(eye.pose.quaternion);
    const aim: DomeAim = ground
      ? { kind: 'horizon', up: ground.up, front: forward.clone() }
      : cabin
        ? cabinAim(cabin, eye.pose.position, forward, saved.tiltDeg)
        : { kind: 'camera' };
    dome.render({
      picture,
      pose: eye.pose,
      otherPose: eye.otherPose,
      aim,
      options: { ...saved, detail, labelDeg: saved.labels && !cabin ? saved.labelDeg : 0, cabin },
      labels: saved.labels && !cabin ? app.domeLabels(eye.pose.position) : [],
      fade,
    });

    frames++;
    if (now - since >= 1000) {
      const fps = (frames * 1000) / (now - since);
      frames = 0;
      since = now;
      if (saved.auto && fps > 5 && now - startedAt > 8000) { // (a few frames a second is a hidden or throttled window, not a slow one)
        // Under ~40 frames a second for two seconds running: draw a step less sharply, then see
        // whether that helped. If it did not, the picture's detail is not what holds the frame
        // rate back (a 30 Hz output, a busy machine): put it back and leave it alone.
        if (trial) {
          if (++trial.seconds >= 2) {
            if (fps < trial.fps * 1.12) {
              detail = trial.from;
              settled = true;
            }
            trial = null;
          }
        } else if (!settled) {
          slow = fps < 40 ? slow + 1 : 0;
          if (slow >= 2 && detail > 0.5) {
            trial = { from: detail, fps, seconds: 0 };
            detail = Math.max(0.5, detail - 0.15);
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
        }
      }
      const { width, height } = dome.size;
      const behind = saved.calm && eye.lagDeg > 2 ? ` · the dome is ${Math.round(eye.lagDeg)}° behind your view${hold ? ' (held)' : ''}` : hold ? ' · held' : '';
      status.textContent = `${fmtInt(width)} × ${fmtInt(height)} · ${Math.round(fps)} frames a second${detail < 0.99 ? ` · detail ${Math.round(detail * 100)} %` : ''}${fromSun ? ' · from the Sun' : ''}${behind}${recorder ? ' · recording ' + clock(now - recordStart) : ''}`;
      sectionNote(host, recorder ? 'Recording' : 'On');
      const lag = saved.calm && eye.lagDeg > 2 ? `${Math.round(eye.lagDeg)}° behind` : '';
      remoteState.textContent = hold ? (lag ? `held · ${lag}` : 'held') : lag || (fromSun ? 'at the Sun' : 'with your view');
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
    fade = 1;
    cut = null;
    dark = 0;
    failures = 0;
    wasFree = false;
    calmSeconds = 0;
    raises = 0;
    frames = 0;
    since = startedAt = performance.now();
    fromSun = false;
    detail = 1;
    slow = 0;
    trial = null;
    settled = false;
    lastDraw = performance.now();
    pace();
    app.onRendered(draw);
    recButton.disabled = false;
    status.textContent = 'Starting…';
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
}

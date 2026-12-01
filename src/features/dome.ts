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
 * Calibration values are the dome's, not the visitor's, so they are kept apart from Settings
 * (localStorage `apsis.dome`).
 *
 * The dome window is drawn from THIS window's frame loop: if this window is hidden or minimised
 * the browser stops drawing it, and the dome freezes. The window's own hint says so.
 */

import './dome.css';
import { DOME_DEFAULTS, DomeRenderer, type DomeAim, type DomeOptions } from '../render/dome.ts';
import type { App } from '../ui/app.ts';
import { $, fmtInt, sectionNote } from '../ui/dom.ts';

type OutputSize = 'window' | 2048 | 4096;

interface DomeSaved extends DomeOptions {
  size: OutputSize;
  /** In the sky view, keep the dome level with the real horizon (the planetarium's own sky). */
  level: boolean;
}

const STORE = 'apsis.dome';
const DEFAULTS: DomeSaved = { ...DOME_DEFAULTS, size: 2048, level: true };

function load(): DomeSaved {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? '{}') as Partial<DomeSaved>;
    return { ...DEFAULTS, ...saved };
  } catch {
    return { ...DEFAULTS };
  }
}

/** The sliders: setting, label, range, unit. */
const SLIDERS: { key: 'fovDeg' | 'aimDeg' | 'tiltDeg' | 'spinDeg' | 'dotScale'; label: string; min: number; max: number; step: number; unit: string; hint: string }[] = [
  { key: 'aimDeg', label: 'Line of sight above the front', min: 0, max: 90, step: 1, unit: '°', hint: 'Where what the camera looks at sits on the dome: 0 is the front rim, 90 the top. About 30–45 suits seats that all face one way.' },
  { key: 'fovDeg', label: 'Field of view', min: 160, max: 230, step: 1, unit: '°', hint: 'How much of the sky the circle covers. 180° for a hemisphere; some tilted domes are wider.' },
  { key: 'tiltDeg', label: 'Dome tilt', min: 0, max: 30, step: 1, unit: '°', hint: 'How far the dome itself leans towards the front. Used in the sky view, to keep the real horizon level.' },
  { key: 'spinDeg', label: 'Turn the picture', min: -180, max: 180, step: 1, unit: '°', hint: 'If the dome system takes its front somewhere other than the bottom of the image.' },
  { key: 'dotScale', label: 'Dot size', min: 0.5, max: 4, step: 0.1, unit: '×', hint: 'Satellites and stars, larger than on a screen: a dome is metres across.' },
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

  host.innerHTML = `
    <div class="dome-open-row">
      <button class="btn btn-primary dome-open" type="button" title="A second window for the dome's display: everything you do here is drawn there">Open dome window</button>
      <button class="btn dome-here-btn" type="button" title="The dome picture over this window (one display, or trying the settings)">View here</button>
      <button class="btn dome-rec" type="button" disabled title="Save the dome picture as a video (a domemaster) to convert and play on the dome">Record</button>
    </div>
    <p class="dome-status note"></p>
    <div class="set-row"><span>Output</span>
      <div class="segmented dome-size"><button data-value="window">Window</button><button data-value="2048">2K</button><button data-value="4096">4K</button></div>
    </div>
    ${SLIDERS.map((s) => `
      <div class="field" title="${s.hint}">
        <div class="field-head"><span>${s.label}</span><output data-out="${s.key}"></output></div>
        <input type="range" data-key="${s.key}" min="${s.min}" max="${s.max}" step="${s.step}" aria-label="${s.label}" />
      </div>`).join('')}
    <label class="row-toggle" title="In the sky view the dome becomes the sky over the ground station, level with the real horizon, whichever way the camera tilts"><span>Level horizon in the sky view</span><input type="checkbox" class="dome-level" /></label>
    <label class="row-toggle" title="Rings every 10° of height, spokes every 30°, the rim in cyan, the front in orange. G in the dome window."><span>Calibration grid</span><input type="checkbox" class="dome-grid" /></label>
    <button class="dome-link dome-reset" type="button">Reset the dome settings</button>`;

  const openButton = host.querySelector<HTMLButtonElement>('.dome-open')!;
  const recButton = host.querySelector<HTMLButtonElement>('.dome-rec')!;
  const hereButton = host.querySelector<HTMLButtonElement>('.dome-here-btn')!;
  const status = host.querySelector<HTMLElement>('.dome-status')!;
  const sizeButtons = [...host.querySelectorAll<HTMLButtonElement>('.dome-size button')];
  const sliders = [...host.querySelectorAll<HTMLInputElement>('input[type=range]')];
  const level = host.querySelector<HTMLInputElement>('.dome-level')!;
  const gridBox = host.querySelector<HTMLInputElement>('.dome-grid')!;

  const show = () => {
    for (const button of sizeButtons) button.classList.toggle('is-on', button.dataset.value === String(saved.size));
    for (const input of sliders) {
      const spec = SLIDERS.find((s) => s.key === input.dataset.key)!;
      input.value = String(saved[spec.key]);
      const value = saved[spec.key];
      host.querySelector(`[data-out="${spec.key}"]`)!.textContent = `${spec.unit === '×' ? value.toFixed(1) : Math.round(value)}${spec.unit}`;
    }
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
  for (const input of sliders) input.addEventListener('input', () => {
    saved[input.dataset.key as (typeof SLIDERS)[number]['key']] = Number(input.value);
    save();
    show();
  });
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
  host.querySelector('.dome-reset')!.addEventListener('click', () => {
    saved = { ...DEFAULTS };
    save();
    show();
    layout();
  });

  // ------------------------------------------------------------------ the dome window

  let win: Window | null = null; // the window drawn into: the dome window, or this one ("View here")
  let overlay: HTMLElement | null = null; // "View here": the dome picture laid over this window
  let canvas: HTMLCanvasElement | null = null;
  let dome: DomeRenderer | null = null;
  let shared = false;
  let frames = 0;
  let since = performance.now();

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
    dome?.dispose();
    dome = null;
    canvas = null;
    if (overlay) {
      overlay.remove();
      document.body.classList.remove('dome-here-on');
      window.removeEventListener('resize', layout);
      overlay = null;
    } else if (win && !win.closed) win.close();
    win = null;
    openButton.textContent = 'Open dome window';
    hereButton.textContent = 'View here';
    hereButton.disabled = false;
    openButton.disabled = false;
    recButton.disabled = true;
    status.textContent = '';
    sectionNote(host, '');
  }

  function aim(): DomeAim {
    const ground = saved.level ? app.ground() : null;
    return ground ? { kind: 'horizon', up: ground.up, front: ground.front } : { kind: 'camera' };
  }

  function draw(): void {
    if (!alive() || !dome) return close();
    if (!shared) {
      app.shareTextures();
      shared = true;
    }
    dome.render(app.picture(), aim(), saved);
    frames++;
    const now = performance.now();
    if (now - since >= 1000) {
      const fps = (frames * 1000) / (now - since);
      frames = 0;
      since = now;
      const { width, height } = dome.size;
      status.textContent = `${fmtInt(width)} × ${fmtInt(height)} · ${Math.round(fps)} frames a second${recorder ? ' · recording ' + clock(now - recordStart) : ''}`;
      sectionNote(host, recorder ? 'Recording' : 'On');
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
    app.onRendered(draw);
    recButton.disabled = false;
    status.textContent = 'Starting…';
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

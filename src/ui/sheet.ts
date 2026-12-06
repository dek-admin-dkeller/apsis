/**
 * Phones: the menus' panels, the inspector and the card of a world or craft (#place-card) are
 * sheets that float above the two pills and the tab bar. This makes them draggable: grab a sheet
 * by its header and slide it to any height, from tucked away (only its grip shows, so the globe
 * and the 3D model have the screen) up to just under the top capsule. A tap on the grip brings it back.
 *
 * The height lives in the CSS variable --sheet (src/mobile.css reads it), so there is
 * nothing to re-lay-out here: dragging just changes one number.
 */

const PHONE_MAX_WIDTH = 760;
const COLLAPSED = 22; // px: tucked away, only the grip shows (matches min-height in mobile.css)
/** The numbers mobile.css gives a sheet (its tokens --sheet, --top and --dock-bottom): change them together. */
interface Fit {
  share: number; // of the screen height: a sheet's height until it is dragged (--sheet)
  above: number; // px: the top capsule and the gap under it (--top)
  below: number; // px: what a sheet rests on (--dock-bottom)
}
const UPRIGHT: Fit = { share: 0.56, above: 72, below: 144 }; // below: the tab bar, the pills and the gaps round them
// A phone held sideways (mobile.css section 3, the same media query): a slim tab bar with the pills
// beside it, and a sheet as tall as the room allows. With the upright numbers a sheet on a
// 667 × 375 phone was clamped to 159 px where the stylesheet gives it 251.
const SIDEWAYS: Fit = { share: 1, above: 60, below: 64 };
const SIDEWAYS_QUERY = '(max-width: 760px) and (orientation: landscape) and (max-height: 500px)';
const fit = (): Fit => (window.matchMedia(SIDEWAYS_QUERY).matches ? SIDEWAYS : UPRIGHT);

export class Sheets {
  private height: number | null = null; // px once dragged; null = the stylesheet's default (a share of the screen: `fit`)
  private readonly onResize: () => void;

  constructor(onResize: () => void) {
    this.onResize = onResize;
    for (const head of document.querySelectorAll<HTMLElement>('.dock > .panel > .panel-head, .dock > .panel > .insp-head, #place-card > .insp-head')) {
      this.makeDraggable(head);
    }
    window.addEventListener('resize', () => {
      if (this.height !== null) this.set(this.height); // re-clamp to the new screen
    });
  }

  static get isPhone(): boolean {
    return window.innerWidth <= PHONE_MAX_WIDTH;
  }

  /** Height of an open sheet right now, in pixels (what the 3D view should make room for). */
  get current(): number {
    return this.height ?? Math.min(this.tallest, Math.round(window.innerHeight * fit().share));
  }

  private get tallest(): number {
    const { above, below } = fit();
    return Math.max(COLLAPSED, window.innerHeight - above - below); // under the top capsule, above the pills and the tab bar (see mobile.css)
  }

  /** A sheet that is being opened always starts at its normal height, whatever the last one was dragged to. */
  reset(): void {
    if (this.height === null) return;
    this.height = null;
    document.documentElement.style.removeProperty('--sheet');
    document.documentElement.classList.remove('sheet-tucked');
    this.onResize();
  }

  /** Glide to a height (used after a tap or a flick) instead of jumping. */
  private glide(px: number): void {
    document.documentElement.classList.add('sheet-gliding'); // mobile.css animates max-height while this is set
    this.set(px);
    setTimeout(() => document.documentElement.classList.remove('sheet-gliding'), 440);
  }

  private set(px: number): void {
    this.height = Math.round(Math.min(this.tallest, Math.max(COLLAPSED, px)));
    document.documentElement.style.setProperty('--sheet', `${this.height}px`);
    // Tucked away: mobile.css hides the header's text so only the grip is left above the tab bar.
    document.documentElement.classList.toggle('sheet-tucked', this.height <= COLLAPSED + 6);
    this.onResize();
  }

  private makeDraggable(head: HTMLElement): void {
    let startY = 0, startHeight = 0, moved = false, active = false;
    let lastY = 0, lastT = 0, velocity = 0; // px per ms, positive = moving down
    head.addEventListener('pointerdown', (event) => {
      if (!Sheets.isPhone) return;
      if ((event.target as HTMLElement).closest('button, input, a, label')) return; // close, star, switches still work
      active = true;
      moved = false;
      startY = lastY = event.clientY;
      lastT = event.timeStamp;
      velocity = 0;
      startHeight = head.parentElement!.getBoundingClientRect().height;
      head.setPointerCapture(event.pointerId);
    });
    head.addEventListener('pointermove', (event) => {
      if (!active) return;
      const dt = event.timeStamp - lastT;
      if (dt > 0) velocity = 0.7 * velocity + 0.3 * ((event.clientY - lastY) / dt);
      lastY = event.clientY;
      lastT = event.timeStamp;
      const dy = event.clientY - startY;
      if (Math.abs(dy) > 4) moved = true;
      if (moved) this.set(startHeight - dy);
    });
    const end = () => {
      if (!active) return;
      active = false;
      // A tap (no drag) toggles between tucked away and the default height.
      if (!moved) this.glide(this.current <= COLLAPSED + 24 ? window.innerHeight * fit().share : COLLAPSED);
      // A quick flick carries on in its direction: down tucks the sheet away, up opens it fully.
      else if (velocity > 0.5) this.glide(COLLAPSED); // 500 px/s counts as a deliberate fling
      else if (velocity < -0.5) this.glide(this.tallest);
    };
    head.addEventListener('pointerup', end);
    head.addEventListener('pointercancel', () => (active = false));
  }
}

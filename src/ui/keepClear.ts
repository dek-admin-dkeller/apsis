/**
 * Where the interface is on screen, so that names drawn over the picture can keep clear of it.
 *
 * The names (the constellations, the Sun, Moon and planets in the sky, the satellites' name tags,
 * the names on the solar system) are placed every frame, a hundred of them; the interface moves
 * only when the layout changes. So the boxes of the interface are read once per change of layout
 * (a resize, a part of it changing size or showing, a class on the page, the end of a slide), and
 * the test each name makes every frame is a few comparisons against that list. A constellation's
 * name used to lie over the status line's words (the owner saw CANIS MAJOR there): the status
 * line is words on the picture, with nothing behind them, and the glass of the capsules lets a
 * name show through faintly.
 */

/** The parts of the interface names keep clear of (a computer's and a phone's; what is not shown has no box). */
const PARTS = [
  '#hud > .statusbar > span:not(.grow)', // the status line's words, not the gap between them
  '.top-main', '.top-actions', '#yours', // the top capsules (on a phone, the chip under them)
  '#hud > .rail', // the menu column (a phone's tab bar)
  '.timebar .tb-row', '.timebar .tl', '#dome-chip', // the time capsule, its scrubber, a dome's chip above it
  '#hud > .dock-left > .panel', '#hud > .dock-right > .panel', '#place-card', '#card-handle', // the sidebar, the cards, a hidden card's handle
  '#filter-banner', '#m-place', '#place-hud', '.browse', // the banner, a phone's place pill, the solar system's caption, browsing a type
].join(', ');
const MARGIN = 4; // pixels kept between a name and the interface

export class KeepClear {
  private boxes: number[] = []; // left, top, right, bottom of each part, in screen pixels
  private dirty = true;
  private readonly watched = new Set<Element>();
  private readonly resized = new ResizeObserver(() => (this.dirty = true));

  constructor() {
    const mark = () => (this.dirty = true);
    window.addEventListener('resize', mark);
    // A class on the page moves parts without resizing them (a sidebar opening moves the time
    // capsule along); the end of a slide or a fade is where they come to rest.
    new MutationObserver(mark).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    for (const event of ['transitionend', 'animationend']) document.getElementById('hud')?.addEventListener(event, mark);
  }

  /** Read the interface's boxes again if the layout has changed (call once a frame, before the names are placed). */
  refresh(): void {
    if (!this.dirty) return;
    this.dirty = false;
    const boxes: number[] = [];
    for (const element of document.querySelectorAll(PARTS)) {
      // Each part's size is watched too: a word growing in the status line moves the ones after it.
      if (!this.watched.has(element)) {
        this.watched.add(element);
        this.resized.observe(element);
      }
      const box = element.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) continue; // not shown
      boxes.push(box.left - MARGIN, box.top - MARGIN, box.right + MARGIN, box.bottom + MARGIN);
    }
    this.boxes = boxes;
  }

  /** Would a name in this box (screen pixels) lie over the interface? */
  covers(left: number, top: number, right: number, bottom: number): boolean {
    const b = this.boxes;
    for (let i = 0; i < b.length; i += 4) {
      if (right > b[i] && left < b[i + 2] && bottom > b[i + 1] && top < b[i + 3]) return true;
    }
    return false;
  }
}

/**
 * The views of the place, as ONE item of the menu column (a computer).
 *
 * The column used to list every view of the place under its menus, always: five at the Earth.
 * The owner asked for them to be out of the way until wanted, so they are one item, "View",
 * which shows the icon and short name of the view the camera is in. Pressing it opens the place's
 * views under it, in the column (the height is animated in menu.css); choosing one closes them
 * again. It also closes on Escape, on a press anywhere else, and when the place changes.
 *
 * The view buttons themselves are the ones that were always there (`data-view`,
 * `data-place-view`, `data-map-view`, `#view-sky`), moved into `#view-list` in index.html: their
 * ids, attributes and listeners (main.ts, ui/places.ts) are untouched, and keys 1 to 5 work
 * whether the item is open or not. Which of them belong to this place is still decided by
 * space.css (`body.away`, `body.on-map`).
 *
 * "The view the camera is in" is whatever was chosen last (`mark`), until the camera is moved
 * by hand or sent somewhere else (`clear`): then the item shows a neutral icon and "View".
 * A phone has the place pill and its sheet instead, and none of this is on screen there.
 */

import { $ } from './dom.ts';

export class ViewMenu {
  private readonly group = $('rail-views');
  private readonly toggle = $('view-toggle');
  private readonly list = $('view-list');
  private readonly icon = $('view-icon');
  private readonly name = $('view-name');
  private readonly neutral = this.icon.innerHTML;
  private current: HTMLElement | null = null;
  private opened = false;

  constructor() {
    this.toggle.addEventListener('click', () => {
      this.toggle.blur(); // or Space would press it again instead of pausing the clock
      this.setOpen(!this.opened);
    });
    // A view chosen from the list: it becomes the item's face, and the list closes. (Caught on the
    // way down, so the button's own listener runs after it and may still say otherwise: leaving
    // the sky view clears the mark.)
    this.list.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>('.rail-view');
      if (!button) return;
      this.mark(button);
      this.setOpen(false);
    }, true);
    // Escape closes the list before anything else hears the key; a press anywhere outside it closes it too.
    window.addEventListener('keydown', (event) => {
      if (!this.opened || event.key !== 'Escape') return;
      event.stopPropagation();
      this.setOpen(false);
    }, true);
    document.addEventListener('pointerdown', (event) => {
      if (this.opened && !this.group.contains(event.target as Node)) this.setOpen(false);
    }, true);
    this.setOpen(false);
  }

  get isOpen(): boolean {
    return this.opened;
  }

  setOpen(open: boolean): void {
    this.opened = open;
    this.group.classList.toggle('is-open', open);
    this.toggle.setAttribute('aria-expanded', String(open));
    // A closed list is out of the tab order and out of reach of the pointer, though it stays in the page for its height to animate.
    this.list.inert = !open;
  }

  /** A view was chosen (its button, its key, the logo's reset): show it on the item. A selector, or the button itself. */
  mark(which: string | HTMLElement): void {
    const button = typeof which === 'string' ? this.list.querySelector<HTMLElement>(which) : which;
    if (!button) return this.clear();
    this.current?.classList.remove('is-current');
    this.current = button;
    button.classList.add('is-current');
    this.icon.innerHTML = button.querySelector('svg')?.outerHTML ?? this.neutral;
    const name = button.querySelector('.rail-name')?.textContent ?? 'View';
    this.name.textContent = name;
    this.toggle.title = `View: ${name}. Press for the other views of this place`;
  }

  /** The camera is no longer in a named view (moved by hand, sent to an object, another place). */
  clear(): void {
    if (!this.current) return;
    this.current.classList.remove('is-current');
    this.current = null;
    this.icon.innerHTML = this.neutral;
    this.name.textContent = 'View';
    this.toggle.title = 'The views of this place';
  }
}

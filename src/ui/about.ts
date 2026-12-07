/**
 * About and credits (`#about`; markup in index.html, look in ./about.css): the window's own
 * behaviour. main.ts still opens and closes it (`setAbout`: Help → About and credits, the home
 * page's buttons press `#about-open`) and fills in what only it knows: the data loaded, the
 * version row, "This device" and every map's credit.
 *
 * What is here: the version beside the name, the row of section buttons (a press scrolls the
 * window to that section; the one being read is marked, in the accent), and what happens when
 * the window opens: back to the top, the first section marked, the focus on the close button so
 * the keyboard is inside the window; and when it closes, the focus back where it was.
 */

import './about.css';
import { $ } from './dom.ts';

export class AboutWindow {
  private readonly overlay = $('about');
  private readonly main = $('about-main');
  private readonly nav = $('about-nav');
  private readonly buttons = [...this.nav.querySelectorAll<HTMLButtonElement>('button[data-ab]')];
  private current: HTMLButtonElement | null = null;
  /** The section last pressed, kept marked until the visitor scrolls by hand (a short section at the end never reaches the top). */
  private chosen: HTMLButtonElement | null = null;
  private opener: HTMLElement | null = null;

  constructor() {
    // The release (package.json, put in by vite.config.ts), as in the Version row.
    this.overlay.querySelector('.ab-ver')!.textContent = `Version ${__APP_VERSION__}`;
    for (const button of this.buttons) {
      button.addEventListener('click', () => {
        const section = $(button.dataset.ab!);
        const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
        this.main.scrollTo({ top: section.offsetTop - 4, behavior: smooth ? 'smooth' : 'auto' }); // .ab-main is positioned: offsets are measured in it
        this.chosen = button;
        this.mark(button);
      });
    }
    this.main.addEventListener('scroll', () => this.follow(), { passive: true });
    for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) this.main.addEventListener(type, () => { this.chosen = null; }, { passive: true });
    // Opened or closed by main.ts toggling `is-hidden`: watched rather than called, so main.ts
    // and the home page keep the one way in they already have.
    let open = false;
    new MutationObserver(() => {
      const now = !this.overlay.classList.contains('is-hidden');
      if (now === open) return;
      open = now;
      if (now) this.opened();
      else this.closed();
    }).observe(this.overlay, { attributes: true, attributeFilter: ['class'] });
  }

  private opened(): void {
    this.opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.main.scrollTop = 0;
    this.chosen = null;
    this.mark(this.buttons[0]);
    $('about-close').focus({ preventScroll: true });
  }

  private closed(): void {
    // Only if the focus was still in the window: a press on "How it works" has moved it on.
    if (this.overlay.contains(document.activeElement) || document.activeElement === document.body) this.opener?.focus({ preventScroll: true });
    this.opener = null;
  }

  /** Mark the section being read: the last whose heading has reached the top, or the last of all at the end. */
  private follow(): void {
    if (this.chosen) return this.mark(this.chosen);
    const { scrollTop, scrollHeight, clientHeight } = this.main;
    let current = this.buttons[0];
    if (scrollTop + clientHeight >= scrollHeight - 2) current = this.buttons[this.buttons.length - 1];
    else {
      for (const button of this.buttons) {
        if ($(button.dataset.ab!).offsetTop - 40 <= scrollTop) current = button;
      }
    }
    this.mark(current);
  }

  private mark(button: HTMLButtonElement): void {
    if (button === this.current) return;
    this.current = button;
    for (const each of this.buttons) each.setAttribute('aria-current', String(each === button));
    // On a phone the row scrolls sideways: keep the marked one in sight.
    const left = button.offsetLeft - this.nav.offsetLeft;
    if (left < this.nav.scrollLeft + 20 || left + button.offsetWidth > this.nav.scrollLeft + this.nav.clientWidth - 20) {
      this.nav.scrollTo({ left: Math.max(0, left - 20) });
    }
  }
}

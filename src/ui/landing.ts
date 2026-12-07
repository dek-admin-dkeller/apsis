/**
 * The home page: what a visitor sees first, and what Apsis is (design "Scale", 1.0.5).
 *
 * It is built to SHOW the tracker rather than describe it:
 *   - the opening screen has the live globe itself behind the headline. The tracker is
 *     starting up underneath: as soon as it has a globe to draw (`goLive`) the page's backdrop
 *     fades and the real thing shows through, and the objects appear on it when the catalogue
 *     has loaded (`ready`). Until then, and on a machine that cannot draw it, the headline
 *     stands alone. Nothing else on the page moves by itself;
 *   - a journey outwards in six pictures of the tracker, each at the distance written beside
 *     it, with a logarithmic ruler down the left drawn from the stops' own positions (`drawRuler`);
 *   - the dome, where it runs, the complete list of features (FEATURES in featureList.ts, the
 *     one place to keep it current), the sources, and the motto.
 * "How the screening works" is a window above the page (`#ld-deck`): the eight scenes
 * (howSlides.ts) and the live drawing that runs the project's own hash table (hashDemo.ts).
 *
 * The bar at the top sits outside the element that scrolls (#landing-scroll), so nothing the
 * visitor does to the page — the elastic bounce past its top included — can move the bar.
 *
 * The page is an opaque layer over the tracker, static markup in index.html so it is painted
 * before any script has run. "Open the tracker" puts it away; Help → "Home page" brings it back.
 * On arrival it is skipped for share links and when the "Home page" setting is off — index.html
 * decides that before the first paint by putting the class `no-landing` on <html>. While the page
 * is up the tracker's own keys are off (main.ts), so this module handles Enter and Escape here.
 */

import './landing.css';
import { KIND_LABEL } from '../data/describe.ts';
import { $, fmtInt } from './dom.ts';
import { FEATURES, HOW } from './featureList.ts';
import { HowSlides } from './howSlides.ts';
import { HashDemo } from './hashDemo.ts';

export interface LandingHost {
  /** Open the full walkthrough (it is drawn over this page). */
  howItWorks(): void;
}

/** The ruler's labels from a million km on, in words (a row of zeros is not read at a glance). */
const BIG: Record<number, string> = { 6: '1 million', 7: '10 million', 8: '100 million', 9: '1 billion', 10: '10 billion' };

/** Windows that lie above the page and take Escape and Enter while they are open. */
const ABOVE = '#about:not(.is-hidden), #howto:not(.is-hidden), #gallery:not(.is-hidden)';

export class Landing {
  /** Resolves when the visitor first chooses to go in (immediately if the page was skipped on arrival). */
  readonly entered: Promise<void>;
  private readonly root = $('landing');
  private readonly scroller = $('landing-scroll'); // everything under the bar
  private readonly deck = $('ld-deck'); // "How the screening works"
  private visible: boolean;
  private firstEntry: (() => void) | null = null;
  private host: LandingHost | null = null;
  private readonly demo: HashDemo;
  private deckOpener: HTMLElement | null = null; // where the keyboard focus goes back to when the window closes
  private lastScroll = 0; // performance.now() when the page last moved
  private touching = false; // a finger is on the page
  private live = false; // the globe is showing through the opening screen

  constructor() {
    this.visible = !document.documentElement.classList.contains('no-landing');
    this.entered = this.visible ? new Promise((resolve) => (this.firstEntry = resolve)) : Promise.resolve();
    if (!this.visible) this.root.classList.add('is-away');
    document.body.classList.toggle('home-open', this.visible);

    this.drawIndex();
    this.watchRuler();
    // Figures the page can know without the catalogue: the models (every kind has a label) and the release.
    $('ld-kind-count').textContent = String(Object.keys(KIND_LABEL).length);
    $('ld-version').textContent = __APP_VERSION__;
    new HowSlides($('ld-slides'));
    this.demo = new HashDemo($<HTMLCanvasElement>('ld-demo-canvas'), {
      objects: $('ld-demo-n'), checks: $('ld-demo-checks'), pairs: $('ld-demo-pairs'), mode: $('ld-demo-mode'),
    });
    this.demo.setAllowed(false); // it runs only while its window is open

    for (const button of this.root.querySelectorAll<HTMLElement>('[data-ld-enter]')) button.addEventListener('click', () => this.enter());
    for (const button of this.root.querySelectorAll<HTMLElement>('[data-ld-jump]')) {
      button.addEventListener('click', () => $(button.dataset.ldJump!).scrollIntoView({ behavior: this.smooth(), block: 'start' }));
    }
    for (const button of this.root.querySelectorAll<HTMLElement>('[data-ld-deck]')) button.addEventListener('click', () => this.openDeck(button));
    // About and credits is the tracker's own window (main.ts opens it and fills in its live lines):
    // press its button, as the Help menu does. It lies above this page.
    for (const button of this.root.querySelectorAll<HTMLElement>('[data-ld-about]')) button.addEventListener('click', () => document.getElementById('about-open')?.click());
    $('ld-deck-close').addEventListener('click', () => this.closeDeck());
    this.deck.addEventListener('pointerdown', (event) => {
      if (event.target === this.deck) this.closeDeck(); // a press on the dark margin round the window
    });
    $('landing-how').addEventListener('click', () => this.host?.howItWorks());
    // "See every model" presses the button that opens the catalogue of models. That catalogue is
    // another module's; if its button is not on the page there is nothing to open, and no button here.
    $('landing-models').addEventListener('click', () => document.getElementById('gallery-open')?.click());
    this.offerModels();

    // The bar is clear over the live globe only while the page is at its very top.
    this.scroller.addEventListener('scroll', () => {
      this.lastScroll = performance.now();
      this.root.classList.toggle('is-scrolled', this.scroller.scrollTop > 8);
    }, { passive: true });
    this.scroller.addEventListener('touchstart', () => (this.touching = true), { passive: true });
    for (const end of ['touchend', 'touchcancel']) this.scroller.addEventListener(end, () => (this.touching = false), { passive: true });
    // The bar is not inside the part that scrolls, so a wheel turned over it has to be passed on.
    this.root.querySelector<HTMLElement>('.ld-top')!.addEventListener('wheel', (event) => {
      this.scroller.scrollTop += event.deltaMode === 1 ? event.deltaY * 18 : event.deltaY; // mode 1 counts lines
    }, { passive: true });
    window.addEventListener('keydown', (event) => this.onKey(event));
    if (this.visible) $('landing-enter').focus({ preventScroll: true });
  }

  setHost(host: LandingHost): void {
    this.host = host;
  }

  private smooth(): ScrollBehavior {
    return matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  }

  /**
   * The page's keys (the tracker's are off while it is up). Escape closes what lies on top: About,
   * the walkthrough, then the screening window; the catalogue of models handles its own keys.
   * Enter goes in, unless the key belongs to a button or link that has the focus, or a window is open.
   */
  private onKey(event: KeyboardEvent): void {
    if (!this.visible || event.defaultPrevented) return;
    if (event.key === 'Escape') {
      const above = document.querySelector<HTMLElement>('#about:not(.is-hidden), #howto:not(.is-hidden)');
      if (above) document.getElementById(above.id === 'about' ? 'about-close' : 'howto-close')?.click();
      else if (this.deckOpen) this.closeDeck();
      return;
    }
    if (event.key === 'Enter' && !this.deckOpen && !document.querySelector(ABOVE) && !(event.target as HTMLElement).closest('button, a, input, summary')) this.enter();
  }

  // ---- the ruler ---------------------------------------------------------------------------

  /** Draw the ruler now and again whenever the journey changes size (a new width, the fonts arriving, the page shown again). */
  private watchRuler(): void {
    const journey = $('ld-journey');
    new ResizeObserver(() => this.drawRuler(journey)).observe(journey);
    void document.fonts?.ready.then(() => this.drawRuler(journey));
  }

  /**
   * The logarithmic ruler down the left of the journey, from 1 km to 10 billion km. It is drawn
   * from the stops themselves: each stop's mark sits beside its distance, and between two stops
   * the decades are spaced evenly (a logarithmic scale in pieces), so they crowd together as the
   * distances grow: one decade between the Station and the Himalaya, four between the Earth and Mars.
   * The pictures never change the page's length (their boxes have a fixed height), so the
   * positions read here hold until the width or the type changes.
   */
  private drawRuler(journey: HTMLElement): void {
    const height = journey.offsetHeight;
    if (height === 0) return; // the page is put away
    const top = journey.getBoundingClientRect().top;
    const stops = [...journey.querySelectorAll<HTMLElement>('.ld-stop')].map((stop) => {
      const number = stop.querySelector('.ld-num')!.getBoundingClientRect();
      return { y: number.top - top + number.height * 0.52, v: Math.log10(Number(stop.dataset.km)) };
    });
    if (stops.length < 2) return;
    // Height on the page of a distance (log10 of km): straight between the two stops around it, and beyond the ends the nearest two carried on.
    const yAt = (v: number): number => {
      let i = 0;
      while (i < stops.length - 2 && v > stops[i + 1].v) i++;
      const a = stops[i], b = stops[i + 1];
      return a.y + ((v - a.v) * (b.y - a.y)) / (b.v - a.v);
    };
    const parts: HTMLElement[] = [];
    const part = (className: string, y: number, text = '') => {
      const span = Object.assign(document.createElement('span'), { className, textContent: text });
      span.style.top = `${y.toFixed(1)}px`;
      parts.push(span);
    };
    parts.push(Object.assign(document.createElement('span'), { className: 'ld-r-line' }));
    for (let decade = 0; decade <= 10; decade++) {
      const y = yAt(decade);
      if (y >= 0 && y <= height) {
        part('ld-r-tick', y);
        // A label only where it does not crowd a stop's own mark.
        if (!stops.some((stop) => Math.abs(stop.y - y) < 28)) part('ld-r-label', y, `${decade < 6 ? fmtInt(10 ** decade) : BIG[decade]} km`);
      }
      if (yAt(decade + 1) - y > 140) { // room for the steps in between
        for (let k = 2; k <= 9; k++) {
          const yk = yAt(decade + Math.log10(k));
          if (yk >= 0 && yk <= height) part('ld-r-tick is-minor', yk);
        }
      }
    }
    for (const stop of stops) {
      part('ld-r-link', stop.y);
      part('ld-r-mark', stop.y);
    }
    $('ld-ruler').replaceChildren(...parts);
  }

  // ---- everything it does -------------------------------------------------------------------

  /**
   * Every feature's name, in its area (FEATURES' groups), as an index in columns: the whole list
   * at a glance, with no text to wade through. What a feature does and where to find it (HOW)
   * is the name's tooltip.
   */
  private drawIndex(): void {
    const parts: HTMLElement[] = [];
    for (const group of FEATURES) {
      const title = document.createElement('h3');
      title.append(group.title, Object.assign(document.createElement('span'), { textContent: String(group.items.length) }));
      const list = document.createElement('ul');
      for (const feature of group.items) {
        const how = HOW[feature.name];
        list.append(Object.assign(document.createElement('li'), { textContent: feature.name, title: how ? `${feature.text} (${how})` : feature.text }));
      }
      parts.push(title, list);
    }
    $('ld-feature-list').replaceChildren(...parts);
  }

  /** Open the page at its list of every feature (About's link). */
  openAtFeatures(): void {
    this.open();
    requestAnimationFrame(() => document.getElementById('ld-all')?.scrollIntoView({ block: 'start' }));
  }

  /** Show "See every model" only while there is a catalogue of models to open. */
  private offerModels(): void {
    $('landing-models').hidden = !document.getElementById('gallery-open');
  }

  // ---- "How the screening works" ---------------------------------------------------------------

  private get deckOpen(): boolean {
    return !this.deck.classList.contains('is-hidden');
  }

  /**
   * The window with the eight scenes and the live drawing. The page under it is made inert, so
   * the keyboard stays in the window; the scenes' own ← / → work while they are on screen in it.
   */
  private openDeck(opener: HTMLElement): void {
    if (this.deckOpen) return;
    this.deckOpener = opener;
    this.deck.classList.remove('is-hidden');
    $('ld-deck-body').scrollTop = 0;
    for (const part of [this.scroller, this.root.querySelector<HTMLElement>('.ld-top')!]) part.inert = true;
    this.demo.setAllowed(true);
    $('ld-deck-close').focus({ preventScroll: true });
  }

  private closeDeck(giveBackFocus = true): void {
    if (!this.deckOpen) return;
    if (document.fullscreenElement && this.deck.contains(document.fullscreenElement)) void document.exitFullscreen();
    this.deck.classList.add('is-hidden');
    for (const part of [this.scroller, this.root.querySelector<HTMLElement>('.ld-top')!]) part.inert = false;
    this.demo.setAllowed(false);
    if (giveBackFocus) this.deckOpener?.focus({ preventScroll: true });
    this.deckOpener = null;
  }

  // ---- showing, hiding, and what the tracker tells the page ------------------------------------

  /** Is the page in front of the tracker? (Keyboard shortcuts wait while it is.) */
  get showing(): boolean {
    return this.visible;
  }

  /** Is the opening screen — the part the live globe shows through — on screen? */
  get heroInView(): boolean {
    return this.visible && !this.deckOpen && this.scroller.scrollTop < window.innerHeight * 0.95;
  }

  /**
   * Is this a moment when a little work would not be felt? True whenever the page is away;
   * while it is up, only if it is neither under a finger nor has just scrolled.
   */
  get quiet(): boolean {
    return !this.visible || (!this.touching && performance.now() - this.lastScroll > 350);
  }

  /** Is the globe showing through the opening screen yet? */
  get isLive(): boolean {
    return this.live;
  }

  /**
   * The tracker underneath has a globe to draw: let it show through the opening screen. This
   * comes early, as soon as the Earth's own picture has arrived; the objects are still loading.
   */
  goLive(): void {
    this.live = true;
    this.root.classList.add('is-live');
  }

  /** The tracker has loaded everything: say so beside the button, and put the real size of the catalogue into the figures. */
  ready(objects: number): void {
    this.root.classList.add('is-ready');
    this.status(`${fmtInt(objects)} objects loaded and moving`);
    this.setCount(objects);
    this.offerModels();
  }

  /** Put the page away and show the tracker. */
  enter(): void {
    if (!this.visible) return;
    this.closeDeck(false);
    this.visible = false;
    document.body.classList.remove('home-open');
    this.root.classList.add('is-leaving');
    setTimeout(() => {
      if (this.visible) return; // brought straight back
      this.root.classList.add('is-away');
      this.root.classList.remove('is-leaving');
    }, 460); // after the fade in landing.css
    this.firstEntry?.();
    this.firstEntry = null;
  }

  /** Bring the page back from inside the tracker (Help → "Home page"). */
  open(): void {
    if (this.visible) return;
    this.visible = true;
    this.offerModels();
    document.documentElement.classList.remove('no-landing');
    document.body.classList.add('home-open');
    this.root.classList.remove('is-away', 'is-leaving');
    this.scroller.scrollTop = 0;
    for (const button of this.root.querySelectorAll<HTMLElement>('[data-ld-enter]')) button.textContent = 'Back to the tracker';
  }

  /** The line beside the button: what the tracker behind the page is doing. */
  status(text: string): void {
    $('landing-status').textContent = text;
  }

  /** Put the real size of the catalogue into the figures. */
  setCount(objects: number): void {
    const pairs = (objects * (objects - 1)) / 2;
    for (const el of this.root.querySelectorAll('[data-ld-count]')) el.textContent = fmtInt(objects);
    for (const el of this.root.querySelectorAll('[data-ld-pairs-exact]')) el.textContent = fmtInt(pairs);
  }
}

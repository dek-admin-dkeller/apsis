/**
 * Hiding the card on the right without letting go of what it is about (1.0.4).
 *
 * A card (a satellite's, a world's or a craft's away from the Earth, a launch's, a close
 * approach's) covers a quarter of the picture, and the only way to see past it was to close it,
 * which deselects. The chevron in its header (or I) slides it out by the right edge and leaves a
 * handle there with its name; the handle (or I again) brings it back as it was, on the same tab
 * and scrolled to the same place, because it is the same card, only not shown: nothing closes it
 * or fills it again. While it is hidden the picture's centre has the whole width (main.ts,
 * updateViewShift; Places.tuckCard), the time capsule runs to the edge (menu.css), and resting
 * is not held off (restBlocked in main.ts).
 *
 * When the hiding ends: the card closes (deselecting, its ×, Escape: as before), or another card
 * opens. Choosing another object shows its card again (main.ts calls `show`: select, a launch, a
 * close approach, Places' cardChosen), except while stepping through a type with the search's
 * browse bar, which keeps the card hidden so the picture stays clear while the visitor steps.
 * A computer's only: a phone's card is a sheet that can already be pulled down to its grip.
 */

/** The cards of the right-hand side (ui/card.css), each with a `.card-hide` button in its header. */
const CARDS = ['inspector', 'place-card', 'launch-card', 'encounter'];

export class CardTuck {
  private on = false;
  private readonly cards: HTMLElement[];
  private readonly handle: HTMLElement;
  private readonly label: HTMLElement;
  /** Each scrolling part's place when the card went (a browser may lose it with `display: none`). */
  private readonly kept = new Map<Element, number>();
  private keptName = '';
  private openBefore = new Set<HTMLElement>();
  private readonly phone: () => boolean;
  /** The card has gone or come back: the picture's centre moves (set by main.ts). */
  onChange: ((tucked: boolean) => void) | null = null;

  constructor(phone: () => boolean) {
    this.phone = phone;
    this.cards = CARDS.map((id) => document.getElementById(id)).filter((card): card is HTMLElement => !!card);
    this.handle = document.getElementById('card-handle')!;
    this.label = document.getElementById('card-handle-name')!;
    for (const card of this.cards) card.querySelector('.card-hide')?.addEventListener('click', () => this.hide());
    this.handle.addEventListener('click', () => this.show());
    // A card closing or opening is a class on it: watched, not polled.
    const cards = new MutationObserver(() => this.cardsChanged());
    for (const card of this.cards) cards.observe(card, { attributes: true, attributeFilter: ['class'] });
    // The handle says what the hidden card is about, and the browse bar changes that while it is hidden.
    const names = new MutationObserver(() => this.writeName());
    for (const card of this.cards) {
      const name = card.querySelector('.insp-head h2');
      if (name) names.observe(name, { childList: true, characterData: true, subtree: true });
    }
    this.openBefore = new Set(this.open());
    window.addEventListener('resize', () => {
      if (this.on && this.phone()) this.show(); // a window made phone-sized: its card is a sheet
    });
  }

  /** Is a card hidden (and kept) just now? */
  get tucked(): boolean {
    return this.on;
  }

  /** Hide the open card, keeping it as it is. */
  hide(): void {
    const open = this.open();
    if (this.on || this.phone() || open.length === 0) return;
    const focused = !!document.activeElement?.closest('.card');
    this.kept.clear();
    for (const card of open) for (const part of card.querySelectorAll('.insp-body')) this.kept.set(part, part.scrollTop);
    this.on = true;
    this.writeName();
    this.keptName = this.label.textContent ?? '';
    document.body.classList.add('card-tucked');
    this.handle.classList.remove('is-hidden');
    if (focused) this.handle.focus(); // the keyboard stays where the card was
    this.onChange?.(true);
  }

  /** Bring the hidden card back as it was. */
  show(): void {
    if (!this.on) return;
    const focused = document.activeElement === this.handle;
    this.on = false;
    document.body.classList.remove('card-tucked');
    this.handle.classList.add('is-hidden');
    // The same object: the same place in its card. (Stepped on with the browse bar: the new one's.)
    if (this.label.textContent === this.keptName) for (const [part, top] of this.kept) part.scrollTop = top;
    this.kept.clear();
    if (focused) this.open()[0]?.querySelector<HTMLElement>('.card-hide')?.focus();
    this.onChange?.(false);
  }

  toggle(): void {
    if (this.on) this.show();
    else this.hide();
  }

  private open(): HTMLElement[] {
    return this.cards.filter((card) => !card.classList.contains('is-hidden'));
  }

  /** A card has opened or closed: the hiding ends when the card does, or when another card comes. */
  private cardsChanged(): void {
    const open = this.open();
    const another = open.some((card) => !this.openBefore.has(card));
    this.openBefore = new Set(open);
    if (this.on && (open.length === 0 || another)) this.show();
  }

  /**
   * The handle's words: the short name where the card has one (a satellite's chip, "ISS"; a craft's
   * `data-short`, "MRO"), else the card's title ("Close approach"); the full name in its title.
   */
  private writeName(): void {
    if (!this.on) return;
    const card = this.open()[0];
    const title = card?.querySelector<HTMLElement>('.insp-head h2');
    const full = title?.textContent?.trim() ?? '';
    const short = title?.dataset.short || card?.querySelector('#insp-short')?.textContent?.trim() || full;
    this.label.textContent = short;
    this.handle.title = full ? `Show the card of ${full} (I)` : 'Show the card (I)';
    this.handle.setAttribute('aria-label', this.handle.title);
  }
}

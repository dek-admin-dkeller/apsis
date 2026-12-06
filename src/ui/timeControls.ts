/**
 * The time bar: a draggable day-long timeline on top; below it the clock (click it to set a
 * date), play / pause, direction, 10-minute steps, speed and "Now".
 *
 * The clock reads in UTC or in the browser's local time, whichever Settings → Units says.
 * The simulation itself only ever knows Unix milliseconds; the choice is applied here, to
 * the text shown and to the date the user types.
 */

import { $, getClockZone, setText, type ClockZone } from './dom.ts';
import { clockShiftMs, duration, zoneLabel } from './inspector.ts';

/** "2026-11-16T21:03:11.000Z"-shaped text whose fields read on the chosen clock (the "Z" is then not meant literally). */
const wallIso = (ms: number): string => new Date(ms + clockShiftMs(ms)).toISOString();

export interface SimClock {
  time: number; // simulated time, Unix ms
  speed: number; // simulated seconds per real second (negative = backwards)
  paused: boolean;
}

const STEP_MS = 10 * 60 * 1000;
const HALF_WINDOW_MS = 12 * 3600 * 1000; // the timeline shows 12 hours either side of its centre

/** A phone (mobile.css): the bar rests as a small pill whose buttons all work at once. */
const onPhone = (): boolean => window.innerWidth <= 760;

export class TimeControls {
  private readonly play = $('play');
  private readonly reverse = $('reverse');
  private readonly speeds = [...$('speeds').querySelectorAll('button')];
  private readonly input = $<HTMLInputElement>('clock-input');
  private readonly clock: SimClock;
  private readonly onJump: (timeMs: number) => void;
  private readonly timeline = $<HTMLInputElement>('timeline');
  private shownSecond = -1;
  private shownZone: ClockZone | null = null; // the clock setting the display was last drawn with
  /** The "UTC" written beside the date in index.html: a bare text node just before #clock-offset. */
  private readonly zoneText: ChildNode | null = $('clock-offset').previousSibling;
  /** Centre of the timeline window: the real present, unless the clock has been taken far from it. */
  private anchorMs: number | null = null; // null = follow the real present
  private dragging = false;

  /**
   * @param onChange  speed / pause changed
   * @param onJump    the clock should move to this time (the caller resets the simulation)
   * @param onNow     back to real time
   */
  constructor(clock: SimClock, onChange: () => void, onJump: (timeMs: number) => void, onNow: () => void) {
    this.clock = clock;
    this.onJump = onJump;
    this.play.addEventListener('click', () => {
      clock.paused = !clock.paused;
      this.sync();
      onChange();
    });
    this.reverse.addEventListener('click', () => {
      this.flip();
      onChange();
    });
    for (const button of this.speeds) {
      button.addEventListener('click', () => {
        clock.speed = Number(button.dataset.speed) * (clock.speed < 0 ? -1 : 1);
        clock.paused = false;
        this.sync();
        onChange();
      });
    }
    $('step-back').addEventListener('click', () => this.step(-1));
    $('step-fwd').addEventListener('click', () => this.step(1));
    $('now').addEventListener('click', () => {
      this.anchorMs = null;
      onNow();
    });

    // Dragging the timeline moves the clock; the simulation follows as fast as it can.
    this.timeline.addEventListener('input', () => {
      this.dragging = true;
      onJump(this.windowCentre() + Number(this.timeline.value) * 60000);
    });
    this.timeline.addEventListener('change', () => (this.dragging = false));
    this.timeline.addEventListener('keydown', (event) => event.stopPropagation()); // arrow keys nudge the slider only

    // Clicking the clock swaps it for a date-time field, on the same clock (UTC or local) as the display.
    $('clock-btn').addEventListener('click', () => {
      // A phone's pill: the first tap on the clock opens the full controls; the date field is in there.
      const whole = this.play.closest<HTMLElement>('.timebar')!;
      if (onPhone() && !whole.classList.contains('is-open')) return void whole.classList.add('is-open');
      this.input.value = wallIso(clock.time).slice(0, 19);
      this.input.setAttribute('aria-label', `Simulation date and time, ${zoneLabel(clock.time)}`);
      this.input.classList.remove('is-hidden');
      $('clock-btn').classList.add('is-hidden');
      this.input.focus();
    });
    const commit = (apply: boolean) => {
      if (this.input.classList.contains('is-hidden')) return;
      this.input.classList.add('is-hidden');
      $('clock-btn').classList.remove('is-hidden');
      // A date-time without a zone is read by Date.parse as local time; the "Z" makes it UTC.
      const t = Date.parse(getClockZone() === 'utc' ? this.input.value + 'Z' : this.input.value);
      if (apply && Number.isFinite(t)) onJump(t);
    };
    this.input.addEventListener('keydown', (event) => {
      event.stopPropagation(); // typing digits must not trigger the 1 / 2 / 3 shortcuts
      if (event.key === 'Enter') commit(true);
      if (event.key === 'Escape') commit(false);
    });
    this.input.addEventListener('blur', () => commit(true));
    this.sync();

    // The bar rests as a small pill and opens while it is in use: straight away when the
    // pointer arrives, closing a moment after it leaves (never mid-drag or while a date is
    // being typed).
    const bar = this.play.closest<HTMLElement>('.timebar')!;
    let closing = 0;
    const open = () => {
      clearTimeout(closing);
      bar.classList.add('is-open');
    };
    const close = () => {
      clearTimeout(closing);
      closing = window.setTimeout(() => {
        const busy = this.dragging || !this.input.classList.contains('is-hidden') || bar.matches(':hover');
        if (busy) close();
        else bar.classList.remove('is-open');
      }, 900);
    };
    bar.addEventListener('pointerenter', () => {
      // A phone's pill is small on purpose and each of its buttons works at once; only a tap on
      // the clock opens the rest (above).
      if (onPhone()) return;
      open();
    });
    // Touch has no "pointer left": tapping anywhere else closes the bar.
    document.addEventListener('pointerdown', (event) => {
      if ((event.pointerType === 'touch' || onPhone()) && !bar.contains(event.target as Node) && this.input.classList.contains('is-hidden')) {
        clearTimeout(closing);
        bar.classList.remove('is-open');
      }
    });
    bar.addEventListener('pointerleave', () => {
      if (!onPhone()) close();
    });
    bar.addEventListener('focusin', (event) => {
      if ((event.target as HTMLElement).matches(':focus-visible')) open(); // keyboard users
    });
    bar.addEventListener('focusout', () => {
      if (!onPhone()) close();
    });
  }

  private windowCentre(): number {
    return this.anchorMs ?? Date.now();
  }

  /** Run time the other way. */
  flip(): void {
    this.clock.speed = -this.clock.speed;
    this.clock.paused = false;
    this.sync();
  }

  step(direction: 1 | -1): void {
    this.onJump(this.clock.time + direction * STEP_MS);
  }

  /** Reflect the clock's speed / paused state in the buttons. */
  sync(): void {
    const { clock } = this;
    this.play.classList.toggle('is-paused', clock.paused);
    this.play.setAttribute('aria-label', clock.paused ? 'Play (Space)' : 'Pause (Space)');
    this.reverse.setAttribute('aria-pressed', String(clock.speed < 0));
    this.play.closest<HTMLElement>('.timebar')!.dataset.direction = clock.speed < 0 ? 'back' : 'forward';
    for (const button of this.speeds) button.classList.toggle('is-on', Number(button.dataset.speed) === Math.abs(clock.speed));
    this.shownSecond = -1;
  }

  /** Call every frame; touches the DOM only when the displayed second (or the clock setting) changes. */
  render(): void {
    const second = Math.floor(this.clock.time / 1000);
    // The zone is part of the test so a paused clock still redraws when the setting is switched.
    if (second === this.shownSecond && getClockZone() === this.shownZone) return;
    this.shownSecond = second;
    this.shownZone = getClockZone();
    // Every line is written only if it changed (setText): at a fast speed this runs every frame,
    // and most of the bar (the date, the words, the ends of the scrubber) stays the same.
    const zone = `${zoneLabel(second * 1000)} `;
    if (this.zoneText?.nodeType === Node.TEXT_NODE && this.zoneText.nodeValue !== zone) this.zoneText.nodeValue = zone;
    const iso = wallIso(second * 1000); // 2026-11-16T21:03:11.000Z
    // "Sat 5 Dec 2026": the day in words, so a date can never be read as the wrong month.
    const day = new Date(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))));
    setText($('clock-date'), `${DAYS[day.getUTCDay()]} ${day.getUTCDate()} ${MONTHS[day.getUTCMonth()]} ${day.getUTCFullYear()}`);
    setText($('clock-time'), iso.slice(11, 19));
    // How far the simulation is from the real present.
    const offset = this.clock.time - Date.now();
    const live = Math.abs(offset) < 5000 && !this.clock.paused && this.clock.speed === 1;
    // Short, so it never grows enough to push the buttons beside it ("−3.0 d", "+8.4 mo", "−12 yr").
    setText($('clock-offset'), Math.abs(offset) < 5000 ? '' : `${offset > 0 ? '+' : '−'}${shortSpan(offset)}`);
    // Not the present: the clock itself says so (amber), wherever on the bar the eye lands.
    this.play.closest<HTMLElement>('.timebar')!.classList.toggle('is-shifted', Math.abs(offset) >= 5000);
    const now = $('now');
    setText(now, live ? 'Live' : 'Now');
    now.classList.toggle('is-live', live);
    // In words, so a clock that is not the present can never be read as the time of day: the
    // owner once read a paused clock, 3 hours old, as the app showing the wrong time.
    setText($('clock-behind'), live ? '' : clockBehind(offset, this.clock.paused, this.clock.speed));
    setText($('clock-state'), live ? '' : clockState(offset, this.clock.paused, this.clock.speed));

    // Timeline: normally centred on the real present; if the clock is taken more than
    // 12 hours away (a typed date, a long fast-forward) the window re-centres on the clock.
    if (!this.dragging) {
      if (this.anchorMs === null && Math.abs(offset) > HALF_WINDOW_MS) this.anchorMs = this.clock.time;
      else if (this.anchorMs !== null && Math.abs(this.clock.time - this.anchorMs) > HALF_WINDOW_MS) {
        this.anchorMs = Math.abs(offset) <= HALF_WINDOW_MS ? null : this.clock.time;
      }
      this.timeline.value = String(Math.round((this.clock.time - this.windowCentre()) / 60000));
    }
    const centre = this.windowCentre();
    const stamp = (ms: number) => wallIso(ms).slice(5, 16).replace('T', ' ');
    setText($('tl-start'), this.anchorMs === null ? '−12 h' : stamp(centre - HALF_WINDOW_MS));
    setText($('tl-end'), this.anchorMs === null ? '+12 h' : stamp(centre + HALF_WINDOW_MS));
    const nowAt = (Date.now() - centre) / (2 * HALF_WINDOW_MS) + 0.5; // where the real present falls in the window
    const marker = $('tl-now');
    marker.style.display = nowAt >= 0 && nowAt <= 1 ? '' : 'none';
    marker.style.left = `${(nowAt * 100).toFixed(2)}%`;
  }
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** A speed in words: "1000×", and for the solar system's speeds "1 day a second", "1 year a second". */
export function speedText(speed: number): string {
  const named: [number, string][] = [[31557600, '1 year'], [2629800, '1 month'], [604800, '1 week'], [86400, '1 day']];
  const name = named.find(([value]) => Math.abs(speed - value) < 1)?.[1];
  if (name) return `${name} a second`;
  return speed >= 1 ? `${Math.round(speed)}×` : `${speed.toFixed(2)}× slow motion`;
}

/** "paused, 2 h 53 min behind", "3 d ahead", "100× · 4 min ahead": what the clock is doing, when it is not the present. */
export function clockBehind(offset: number, paused: boolean, speed: number): string {
  const parts: string[] = [];
  if (paused) parts.push('paused');
  else if (speed !== 1) parts.push(speed < 0 ? 'running backwards' : speedText(Math.abs(speed)).replace(' a second', '/s'));
  if (Math.abs(offset) >= 5000) parts.push(`${spanWords(offset)} ${offset < 0 ? 'behind' : 'ahead'}`);
  return parts.join(', ');
}

/**
 * The same in a word or two, for the line under the time in a phone's pill: "Paused", "2.9 h
 * behind", "Paused, 3.0 d ahead". (The speed is on the button beside it.)
 */
function clockState(offset: number, paused: boolean, speed: number): string {
  const parts: string[] = [];
  if (paused) parts.push('Paused');
  else if (speed < 0) parts.push('Backwards');
  if (Math.abs(offset) >= 5000) parts.push(`${shortSpan(offset)} ${offset < 0 ? 'behind' : 'ahead'}`);
  else if (parts.length === 0) parts.push(`${speedText(Math.abs(speed)).replace(' a second', '/s')}`);
  return parts.join(', ');
}

/** A time span in at most about six characters, for the clock's offset from the present. */
function shortSpan(ms: number): string {
  const s = Math.abs(ms) / 1000;
  if (s < 90) return `${Math.round(s)} s`;
  if (s < 5400) return `${Math.round(s / 60)} min`;
  if (s < 48 * 3600) return `${(s / 3600).toFixed(1)} h`;
  if (s < 60 * 86400) return `${(s / 86400).toFixed(1)} d`;
  if (s < 2 * 365.25 * 86400) return `${(s / (30.44 * 86400)).toFixed(1)} mo`;
  const years = s / (365.25 * 86400);
  return `${years < 100 ? years.toFixed(1) : Math.round(years)} yr`;
}

/** The same in words for "… behind": minutes and hours as `duration` says them, then months and years. */
function spanWords(ms: number): string {
  const days = Math.abs(ms) / 86400000;
  if (days < 60) return duration(ms);
  if (days < 730) return `${(days / 30.44).toFixed(1)} months`;
  return `${(days / 365.25).toFixed(1)} years`;
}

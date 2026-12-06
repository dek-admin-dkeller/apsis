/**
 * Phones only: the place pill and the worlds.
 *
 * Since the menu of 1.0.3 a phone has, at the right above its tab bar, one pill with the name of
 * the place the visitor is at ("Earth", "Mars", "Solar system"; on the solar system, the world the
 * camera has gone up to). It opens a sheet (#panel-place in index.html, an ordinary bottom sheet)
 * with this place's views and, below them, every world as a small globe (its own map) in a grid,
 * the moons of the planet you are at in a row of their own. This module writes the pill's name
 * and globe and draws that grid; main.ts opens and closes the sheet like any other.
 *
 * It replaced the pill that sat in the middle of the tab bar ("‹ Earth ›", swiped sideways for the
 * next world, held for the list, with a sheet of its own): the tab bar now holds five menus, and
 * the path is back in the top capsule for the steps out.
 *
 *   two fingers a two-finger tap anywhere on the picture goes up a level (the same as Escape),
 *               as a two-finger tap zooms out in a map app.
 * A one-finger drag on the picture still turns the camera and a pinch still zooms.
 *
 * On a computer the pill is not shown: the path in the top bar and the picture are the menu (see
 * "Places" in CLAUDE.md); Explore on the solar system borrows the grid of globes (`fillGrid`).
 */

import './worldStrip.css';
import { BODIES, BODY_LIST } from '../space/bodies.ts';
import { globeIcon, smallMap } from './globeIcon.ts';
import type { BodyId } from '../space/types.ts';

type WorldId = BodyId | 'system';

export interface WorldStripHost {
  /** Where the visitor is: the kind of scene, its world, and on the solar system the world the camera is beside. */
  whereNow(): { spot: 'tracker' | 'place' | 'map'; body: BodyId; beside: BodyId | null };
  /** A world chosen: on the solar system, up to its dot (a second time, in); elsewhere the journey there. */
  go(id: WorldId): void;
  /** All the way to a world (and in), from wherever the visitor is. */
  enter(id: BodyId): void;
  /** Out to the whole solar system, from wherever the visitor is. */
  whole(): void;
  /** One level up (what Escape does). */
  up(): void;
  /** A world was chosen in the sheet: put the sheet away. */
  chosen(): void;
}

/** The worlds in order outwards from the Sun. */
const ORDER: BodyId[] = ['sun', 'mercury', 'venus', 'earth', 'moon', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'];

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};

const SYSTEM_SVG = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="2.2"/><ellipse cx="10" cy="10" rx="8.2" ry="3.4"/><ellipse cx="10" cy="10" rx="5" ry="2"/></svg>';

/** A little globe of a world: its own map, lit from one side. */
function orb(id: WorldId, size: 'small' | 'large'): HTMLElement {
  const node = el('span', `ws-orb is-${size}`);
  if (id === 'system') {
    node.classList.add('is-system');
    node.innerHTML = SYSTEM_SVG;
    return node;
  }
  const [r, g, b] = BODIES[id].color.map((c) => Math.round(c * 255));
  node.style.setProperty('--orb', `rgb(${r}, ${g}, ${b})`);
  const map = smallMap(id);
  if (map) node.style.setProperty('--map', `url("${map}")`);
  if (id === 'sun') node.classList.add('is-sun');
  if (id === 'saturn') node.classList.add('has-ring');
  // The rendered globe replaces the stand-in as soon as it is ready (at once, the second time).
  // The pill's own globe ('small') is on screen from the start; the grids' wait for the start-up.
  void globeIcon(id, size === 'small').then((url) => {
    if (!url) return;
    node.style.setProperty('--globe', `url("${url}")`);
    node.classList.add('is-rendered');
  });
  return node;
}

/** The planet a world belongs to (a moon's planet; a planet itself). */
const planetOf = (id: BodyId): BodyId => (BODIES[id].kind === 'moon' && id !== 'moon' ? BODIES[id].parent! : id);

const CHEVRON = '<svg class="mp-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 14 6-6 6 6"/></svg>';

export class WorldStrip {
  private readonly host: WorldStripHost;
  private readonly pill = document.getElementById('m-place')!;
  private readonly worlds = document.getElementById('mp-worlds')!;
  private shownKey = '';
  /** The last world the visitor was at: whose moons the grid shows while on the whole solar system. */
  private lastWorld: BodyId = 'earth';

  constructor(host: WorldStripHost) {
    this.host = host;
    this.wireTwoFingerTap();
  }

  /** Redraw for where the visitor is now (cheap when nothing changed). */
  update(): void {
    const where = this.host.whereNow();
    if (where.spot !== 'map') this.lastWorld = where.body;
    const key = `${where.spot}|${where.body}|${where.beside ?? ''}`;
    if (key === this.shownKey) return;
    this.shownKey = key;
    const icon: WorldId = where.spot === 'map' ? where.beside ?? 'system' : where.body;
    const name = icon === 'system' ? 'Solar system' : BODIES[icon].name;
    this.pill.replaceChildren(orb(icon, 'small'), el('span', 'mp-name', name));
    this.pill.insertAdjacentHTML('beforeend', CHEVRON);
    this.pill.setAttribute('aria-label', `${name}: views and worlds`);
    const title = document.getElementById('mp-title');
    if (title) title.textContent = where.spot === 'map' ? 'Solar system' : BODIES[where.body].name;
    this.drawWorlds();
  }

  /** Two fingers down and up together, without moving, on the picture: up a level. */
  private wireTwoFingerTap(): void {
    let begin: { t: number; points: { x: number; y: number }[] } | null = null;
    let moved = false;
    const onPicture = (target: EventTarget | null): boolean => target instanceof HTMLCanvasElement;
    window.addEventListener('touchstart', (event) => {
      if (event.touches.length === 2 && onPicture(event.target)) {
        begin = { t: performance.now(), points: [...event.touches].map((touch) => ({ x: touch.clientX, y: touch.clientY })) };
        moved = false;
      } else if (event.touches.length > 2) {
        begin = null;
      }
    }, { passive: true });
    window.addEventListener('touchmove', (event) => {
      if (!begin) return;
      for (const touch of event.touches) {
        if (begin.points.every((point) => Math.hypot(point.x - touch.clientX, point.y - touch.clientY) > 12)) moved = true;
      }
    }, { passive: true });
    window.addEventListener('touchend', (event) => {
      if (!begin || event.touches.length > 0) return;
      const quick = performance.now() - begin.t < 260;
      begin = null;
      if (quick && !moved && window.matchMedia('(max-width: 760px)').matches && !document.body.classList.contains('sky-immersive')) this.host.up();
    }, { passive: true });
  }

  // ---- the worlds ---------------------------------------------------------------------------

  /**
   * The same globes as a grid for a computer's sidebar (Explore on the solar system, opened only
   * when asked: the picture is the menu there). Choosing one goes up to its dot, as a click on it
   * in the picture does.
   */
  fillGrid(into: HTMLElement): void {
    into.replaceChildren(...ORDER.map((id) => {
      const button = el('button', 'ws-tile');
      button.type = 'button';
      button.append(orb(id, 'large'), el('span', 'ws-name', BODIES[id].name));
      button.addEventListener('click', () => this.host.go(id));
      return button;
    }));
  }

  /** The grid of the place pill's sheet: the solar system, every world, and the moons of the planet you are at. */
  private drawWorlds(): void {
    const where = this.host.whereNow();
    const here: WorldId = where.spot === 'map' ? where.beside ?? 'system' : where.body;
    const planet = planetOf(where.spot === 'map' ? where.beside ?? this.lastWorld : where.body);
    const grid = el('div', 'ws-grid');
    const tile = (id: WorldId): HTMLButtonElement => {
      const button = el('button', `ws-tile${id === here ? ' is-here' : ''}`);
      button.type = 'button';
      const name = id === 'system' ? 'Solar system' : BODIES[id].name;
      button.append(orb(id, 'large'), el('span', 'ws-name', name));
      button.setAttribute('aria-label', name);
      button.addEventListener('click', () => {
        navigator.vibrate?.(6);
        this.host.chosen();
        if (id === 'system') this.host.whole();
        else if (id === here) this.host.go(id); // where you are: its usual view back
        else this.host.enter(id); // a choice in the list goes all the way in, not just up to the dot
      });
      return button;
    };
    grid.append(tile('system'), ...ORDER.map(tile));
    const parts: HTMLElement[] = [el('h3', 'group-label', 'Worlds'), grid];
    const moons = planet === 'earth' ? [] : BODY_LIST.filter((body) => body.parent === planet && body.visitable).map((body) => body.id);
    if (moons.length > 0) {
      parts.push(el('h3', 'group-label', `Moons of ${BODIES[planet].name}`));
      const row = el('div', 'ws-grid');
      row.append(...moons.map(tile));
      parts.push(row);
    }
    this.worlds.replaceChildren(...parts);
  }
}

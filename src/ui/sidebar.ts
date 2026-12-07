/**
 * The sidebar's menus: Live and Tools as lists of rows, each opening its section in place; the
 * pins that put a tool in the time bar; the filter fields of Tools and Layers; and the small
 * "Earth" tag on what exists only at the Earth.
 *
 * It replaced the Objects panel's three tabs of tiles (ui/objectTabs.ts, 1.0.2 and before). The
 * owner chose this layout for 1.0.3: every menu in one labelled column on the left, each opening a
 * full-height sidebar, every item with ONE home, and the same menus at every place.
 *
 * Nothing changed underneath, on purpose:
 *   - every feature is still one <details class="sec" data-section="…"> in index.html, filled by
 *     the same module as before, and "open" still means the <details> is open, so modules that
 *     listen for `toggle` did not change;
 *   - a row (`.row[data-open="name"]`) opens its section by setting `open`; the sidebar then shows
 *     the section in place of the list, with the menu's name as the way back;
 *   - a module puts a figure on its row with `sectionNote(element, text)` (dom.ts): it keeps a
 *     `.sum-note` in the section's <summary>, and the row copies whatever is there;
 *   - a row that is not a section IS the button that does the thing, with the id other code
 *     already presses (#autopilot, #shot, #record, #contacts-open, #gallery-open).
 *
 * Earth-only items (`data-earth`) stay listed and enabled everywhere. Away from the Earth they carry
 * the tag, and choosing one goes to the Earth first and opens it there on arrival.
 */

import { $ } from './dom.ts';

export type MenuPanel = 'objects' | 'live' | 'tools';

export interface SidebarHost {
  /** Is the picture somewhere other than the Earth's tracker (another world, the solar system)? */
  away(): boolean;
  /** Go to the Earth; resolves once the tracker is the picture. */
  toEarth(): Promise<void>;
  /** Bring one of the sidebar's panels forward. */
  openPanel(name: MenuPanel): void;
  /** Put the open panel away (Escape in a filter field that is already empty). */
  closePanel(): void;
}

const PINS_KEY = 'apsis.pins';
/** Pinned to begin with: the one-click picture. (The dome and the monitor are rows of Tools with pins, not pinned to begin with.) */
const FIRST_PINS = ['shot'];

const EARTH_TAG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3.2 3 3.2 15 0 18M12 3c-3.2 3-3.2 15 0 18"/></svg>Earth';
const PIN_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4h6l-1 6 3 3H7l3-3zM12 13v7"/></svg>';

interface Menu {
  name: MenuPanel;
  title: string; // "Live", "Tools"
  panel: HTMLElement;
  heading: HTMLElement;
  back: HTMLElement;
  sections: HTMLDetailsElement[];
}

/** The title of a section: its <summary>'s own words, without the figure a module keeps there. */
function titleOf(section: HTMLDetailsElement): string {
  const summary = section.querySelector('summary');
  if (!summary) return '';
  return [...summary.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent ?? '').join('').trim();
}

export class Sidebar {
  private readonly host: SidebarHost;
  private readonly dock = document.querySelector<HTMLElement>('.dock-left')!;
  private readonly sections = [...this.dock.querySelectorAll<HTMLDetailsElement>('details[data-section]')];
  private readonly menus: Menu[] = [];
  private pins: string[] = FIRST_PINS;
  /** What keeps a pin in step with its tool's pressed state: disconnected before the pins are drawn again. */
  private pinWatchers: MutationObserver[] = [];

  constructor(host: SidebarHost) {
    this.host = host;
    for (const panel of this.dock.querySelectorAll<HTMLElement>('section[data-menu]')) this.menus.push(this.wireMenu(panel));
    this.wireEarthOnly();
    this.wirePins();
    this.wireDome();
    for (const field of this.dock.querySelectorAll<HTMLInputElement>('.side-filter input')) this.wireFilter(field);
    // Explore's plain groups (`.sec.is-flat`) do not fold. They stay <details> for the modules that
    // listen to them, so their titles must not take the focus or answer Enter and Space either
    // (the stylesheet only stops the pointer).
    for (const summary of this.dock.querySelectorAll<HTMLElement>('.sec.is-flat > summary')) {
      summary.tabIndex = -1;
      summary.addEventListener('click', (event) => event.preventDefault());
    }
  }

  // ---- a menu: its rows, and the one section shown in place of them ---------------------------

  private wireMenu(panel: HTMLElement): Menu {
    const menu: Menu = {
      name: panel.id.replace('panel-', '') as MenuPanel,
      title: panel.dataset.menu!,
      panel,
      heading: panel.querySelector<HTMLElement>('.panel-head h2')!,
      back: panel.querySelector<HTMLElement>('.side-back')!,
      sections: [...panel.querySelectorAll<HTMLDetailsElement>('details[data-section]')],
    };
    for (const row of panel.querySelectorAll<HTMLElement>('.row[data-open]')) {
      const section = menu.sections.find((candidate) => candidate.dataset.section === row.dataset.open);
      if (!section) continue;
      row.addEventListener('click', () => (section.open = true));
      // The row shows whatever figure the section's module keeps in its title (a `.sum-note`).
      const value = row.querySelector<HTMLElement>('.row-v');
      const summary = section.querySelector('summary');
      if (value && summary) {
        const copy = () => (value.textContent = summary.querySelector('.sum-note')?.textContent ?? '');
        new MutationObserver(copy).observe(summary, { childList: true, subtree: true, characterData: true });
        copy();
      }
    }
    menu.back.addEventListener('click', () => this.closeSections(menu));
    // `toggle` does not bubble, but it can be caught on the way down (the capture phase).
    panel.addEventListener('toggle', (event) => {
      if ((event.target as HTMLElement).dataset?.section) this.layout(menu);
    }, true);
    this.layout(menu, false);
    return menu;
  }

  /** Decide what a menu shows: its list of rows, or the one section opened from it. */
  private layout(menu: Menu, moved = true): void {
    const opened = menu.sections.find((section) => section.open);
    // The step between the list and a section shows which way it went (menu.css, "motion").
    if (moved && menu.panel.classList.contains('has-open') !== !!opened) {
      const body = menu.panel.querySelector<HTMLElement>('.panel-body')!;
      body.classList.remove('went-in', 'went-back');
      void body.offsetWidth; // so the same step, taken twice running, plays twice
      body.classList.add(opened ? 'went-in' : 'went-back');
      body.addEventListener('animationend', () => body.classList.remove('went-in', 'went-back'), { once: true });
    }
    menu.panel.classList.toggle('has-open', !!opened);
    for (const section of menu.sections) section.classList.toggle('is-hidden', section !== opened);
    menu.back.classList.toggle('is-hidden', !opened);
    menu.heading.textContent = opened ? titleOf(opened) : menu.title;
    if (opened) menu.panel.querySelector('.panel-body')!.scrollTop = 0;
  }

  private closeSections(menu: Menu, earthOnly = false): void {
    for (const section of menu.sections) {
      if (section.open && (!earthOnly || this.earthOnly(section.dataset.section!))) section.open = false;
    }
    this.layout(menu);
  }

  /** A menu is being opened from its button: away from the Earth it never opens on an Earth-only section left open earlier. */
  arrive(name: string): void {
    const menu = this.menus.find((candidate) => candidate.name === name);
    if (menu && this.host.away()) this.closeSections(menu, true);
  }

  /** The visitor is leaving the Earth: a section that exists only there closes, so its menu shows its list. */
  leaveEarth(): void {
    for (const menu of this.menus) this.closeSections(menu, true);
  }

  /** Back to the list in every menu (the logo's "usual view"). */
  reset(): void {
    for (const menu of this.menus) this.closeSections(menu);
  }

  // ---- what exists only at the Earth -----------------------------------------------------------

  private earthOnly(section: string): boolean {
    return !!this.dock.querySelector(`.row[data-open="${section}"][data-earth]`);
  }

  private wireEarthOnly(): void {
    for (const row of this.dock.querySelectorAll<HTMLElement>('.row[data-earth]')) {
      const tag = document.createElement('span');
      tag.className = 'earth-tag';
      tag.innerHTML = EARTH_TAG;
      tag.title = 'At the Earth: choosing it takes you there first';
      const value = row.querySelector('.row-v');
      if (value) value.before(tag); else row.append(tag);
      // Before the row's own listener: away from the Earth the click becomes the journey there,
      // and the same click is made again on arrival.
      row.addEventListener('click', (event) => {
        if (!this.host.away()) return;
        event.stopImmediatePropagation();
        event.preventDefault();
        void this.host.toEarth().then(() => {
          if (this.host.away()) return; // the journey was refused (another one was under way)
          const panel = row.closest<HTMLElement>('section[data-menu]');
          if (panel) this.host.openPanel(panel.id.replace('panel-', '') as MenuPanel);
          row.click();
        });
      }, true);
    }
  }

  /**
   * Open a section by name, in whichever menu it lives, and bring that menu forward. Away from the
   * Earth an Earth-only section is opened once the visitor has arrived there. False if there is no
   * such section.
   */
  open(name: string): boolean {
    const section = this.sections.find((candidate) => candidate.dataset.section === name);
    if (!section) return false;
    const show = () => {
      const panel = section.closest<HTMLElement>('section.panel')!;
      this.host.openPanel(panel.id.replace('panel-', '') as MenuPanel);
      section.open = true;
      const menu = this.menus.find((candidate) => candidate.panel === panel);
      if (menu) this.layout(menu);
      // Explore's groups do not fold: bring the one asked for into view (after the panel has been laid out).
      else requestAnimationFrame(() => section.scrollIntoView({ block: 'start', behavior: 'smooth' }));
    };
    const earthOnly = this.earthOnly(name) || section.closest('#panel-objects') !== null;
    if (earthOnly && this.host.away()) void this.host.toEarth().then(() => { if (!this.host.away()) show(); });
    else show();
    return true;
  }

  // ---- a dome that is on ------------------------------------------------------------------------

  /**
   * While a dome is on, Tools says so with a small dot in the accent on its column button, and the
   * dome's row with a dot before its figure. The dome's module keeps "On" or "Recording" in its
   * section's title (`sectionNote`), as every section does for its row (the row shows those
   * words); this reads it. (The dome had a button of its own in the column until 1.0.4.)
   */
  private wireDome(): void {
    const button = document.querySelector<HTMLElement>(".rail-btn[data-panel='tools']");
    const row = this.dock.querySelector<HTMLElement>(".row[data-open='dome']");
    const summary = this.dock.querySelector("details[data-section='dome'] > summary");
    if (!button || !summary) return;
    const title = button.title;
    const copy = () => {
      const state = summary.querySelector('.sum-note')?.textContent ?? '';
      button.classList.toggle('is-live', state !== '');
      row?.classList.toggle('is-live', state !== '');
      button.title = state ? `${title}. Planetarium dome: ${state.toLowerCase()}` : title;
    };
    new MutationObserver(copy).observe(summary, { childList: true, subtree: true, characterData: true });
    copy();
  }

  // ---- pins: the tools kept in the time bar ----------------------------------------------------

  private wirePins(): void {
    try {
      const saved = JSON.parse(localStorage.getItem(PINS_KEY) ?? 'null') as unknown;
      if (Array.isArray(saved)) this.pins = saved.filter((name): name is string => typeof name === 'string');
    } catch { /* storage unavailable or not JSON: the first pins */ }
    for (const tool of this.dock.querySelectorAll<HTMLElement>('.tool-item[data-tool]')) {
      const pin = document.createElement('button');
      pin.type = 'button';
      pin.className = 'pin';
      pin.innerHTML = PIN_ICON;
      pin.addEventListener('click', () => {
        const name = tool.dataset.tool!;
        this.pins = this.pins.includes(name) ? this.pins.filter((other) => other !== name) : [...this.pins, name];
        try { localStorage.setItem(PINS_KEY, JSON.stringify(this.pins)); } catch { /* storage unavailable: for this visit */ }
        this.drawPins();
      });
      tool.append(pin);
    }
    this.drawPins();
  }

  private drawPins(): void {
    const bar = $('pins');
    bar.replaceChildren();
    for (const watcher of this.pinWatchers) watcher.disconnect();
    this.pinWatchers = [];
    for (const tool of this.dock.querySelectorAll<HTMLElement>('.tool-item[data-tool]')) {
      const name = tool.dataset.tool!, label = tool.dataset.label ?? name;
      const on = this.pins.includes(name);
      const pin = tool.querySelector<HTMLElement>('.pin')!;
      pin.setAttribute('aria-pressed', String(on));
      pin.title = on ? `${label}: pinned to the time bar. Click to unpin` : `Pin ${label} to the time bar`;
      pin.setAttribute('aria-label', pin.title);
      if (!on) continue;
      const row = tool.querySelector<HTMLElement>('.row')!;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tb-pin';
      button.dataset.tool = name;
      button.title = row.title || label;
      button.setAttribute('aria-label', label);
      button.innerHTML = row.querySelector('svg')?.outerHTML ?? '';
      button.addEventListener('click', () => {
        button.blur(); // or Space would press it again instead of pausing the clock
        // A tool that is a section opens in the sidebar; one that is a button is simply pressed.
        if (row.dataset.open && !(row.dataset.earth !== undefined && this.host.away())) this.host.openPanel('tools');
        row.click();
      });
      // A tool that can be on (the autopilot, a recording) shows it on its pin too.
      if (row.hasAttribute('aria-pressed')) {
        const mirror = () => button.setAttribute('aria-pressed', row.getAttribute('aria-pressed') ?? 'false');
        const watcher = new MutationObserver(mirror);
        watcher.observe(row, { attributes: true, attributeFilter: ['aria-pressed'] });
        this.pinWatchers.push(watcher);
        mirror();
      }
      bar.append(button);
    }
    bar.classList.toggle('is-empty', bar.childElementCount === 0);
  }

  // ---- the filter fields of Tools and Layers ---------------------------------------------------

  private wireFilter(field: HTMLInputElement): void {
    const panel = field.closest<HTMLElement>('section.panel')!;
    const apply = () => {
      const words = field.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      const match = (text: string) => words.every((word) => text.toLowerCase().includes(word));
      let shown = 0;
      if (panel.id === 'panel-tools') {
        for (const tool of panel.querySelectorAll<HTMLElement>('.tool-item')) {
          const on = match(`${tool.dataset.label} ${tool.textContent}`);
          tool.classList.toggle('is-filtered-out', !on);
          if (on) shown++;
        }
        // A group's heading goes with its tools.
        for (const label of panel.querySelectorAll<HTMLElement>('.menu-list > .group-label')) {
          let any = false;
          for (let next = label.nextElementSibling; next && next.classList.contains('tool-item'); next = next.nextElementSibling) any ||= !next.classList.contains('is-filtered-out');
          label.classList.toggle('is-filtered-out', !any);
        }
        panel.querySelector('.menu-empty')?.classList.toggle('is-hidden', shown > 0);
      } else {
        for (const label of panel.querySelectorAll<HTMLElement>('.panel-body > .group-label')) {
          const group = label.nextElementSibling as HTMLElement | null;
          if (!group) continue;
          let any = false;
          const tiles = group.querySelectorAll<HTMLElement>('.layer-tile');
          for (const tile of tiles) {
            const on = match(`${label.textContent} ${tile.textContent}`);
            tile.classList.toggle('is-filtered-out', !on);
            any ||= on;
          }
          if (tiles.length === 0) any = match(`${label.textContent} ${group.textContent}`); // a choice, not switches (Names)
          label.classList.toggle('is-filtered-out', !any);
          group.classList.toggle('is-filtered-out', !any);
        }
      }
    };
    field.addEventListener('input', apply);
    field.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation(); // Escape empties the field first; a second one closes the menu
      if (field.value !== '') {
        field.value = '';
        apply();
        return;
      }
      // (The window's own Escape ignores keys typed in a text field, so it is done here.)
      field.blur();
      this.host.closePanel();
    });
  }
}

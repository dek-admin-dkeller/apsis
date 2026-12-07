/** Tiny DOM + number-formatting helpers shared by the UI modules. */

export const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;

/**
 * This page is a planetarium dome's display (`#display` in the address; features/dome.ts): only
 * the dome's picture, following an operator on another computer. main.ts then loads only what
 * draws in that picture.
 */
export function isDomeDisplay(): boolean {
  return /(^|&)display(&|=|$)/.test(location.hash.slice(1));
}

/**
 * Put text in an element only if it is not already there. Writing the same text again still
 * replaces the text node, and the browser then restyles and lays out the line anew: for a line
 * redrawn every frame or every quarter second (the clock at speed, the status line) that is
 * work for nothing.
 */
export function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

export const fmtInt = (n: number): string => Math.round(n).toLocaleString('en-US');

export const fmt = (n: number, digits: number): string =>
  n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Big counts in a compact form: 191,521,806 → "191.5 M". */
export function fmtCompact(n: number): string {
  if (n >= 1e9) return fmt(n / 1e9, 2) + ' B';
  if (n >= 1e6) return fmt(n / 1e6, 1) + ' M';
  return fmtInt(n);
}

// ---- units and clock (Settings → Units) ---------------------------------------------------
//
// The simulation works in kilometres, km/s and UTC throughout. Only the very last step — the
// text put on screen — is converted, and it all goes through the helpers below, so one
// setting changes every panel at once.

export type Units = 'metric' | 'imperial';
export type ClockZone = 'utc' | 'local';

let units: Units = 'metric';
let clockZone: ClockZone = 'local';
const MILES_PER_KM = 0.621371;
const FEET_PER_KM = 3280.84;

export const setUnits = (next: Units): void => void (units = next);
export const setClockZone = (next: ClockZone): void => void (clockZone = next);
export const getUnits = (): Units => units;
export const getClockZone = (): ClockZone => clockZone;

/** The name of the length unit in use: "km" or "mi" (for axis labels and column headings). */
export const lengthUnit = (): string => (units === 'metric' ? 'km' : 'mi');
/** A length in km as a bare number in the chosen unit (for charts that draw their own labels). */
export const lengthValue = (km: number): number => (units === 'metric' ? km : km * MILES_PER_KM);

/** A length given in km, with its unit: "412 km" or "256 mi". */
export const fmtKm = (km: number, digits = 0): string => `${fmt(lengthValue(km), digits)} ${lengthUnit()}`;

/** A short distance given in km: metres or feet below one kilometre, two decimals above. */
export function fmtRange(km: number): string {
  if (!Number.isFinite(km)) return '–';
  if (km >= 1) return fmtKm(km, 2);
  return units === 'metric' ? `${fmtInt(km * 1000)} m` : `${fmtInt(km * FEET_PER_KM)} ft`;
}

/** A speed given in km/s: "7.66 km/s" or "17,134 mph". */
export const fmtKmS = (kmS: number, digits = 2): string =>
  units === 'metric' ? `${fmt(kmS, digits)} km/s` : `${fmtInt(kmS * 3600 * MILES_PER_KM)} mph`;

/**
 * The same speed by the hour, for the line under a speed in km/s: "27,594 km/h". Empty in miles,
 * where fmtKmS has already said it by the hour ("17,146 mph").
 */
export const fmtPerHour = (kmS: number): string => (units === 'metric' ? `${fmtInt(kmS * 3600)} km/h` : '');

/** A slow speed given in km/s (two objects drifting apart): "12 m/s" or "27 mph". */
export const fmtSlow = (kmS: number): string =>
  units === 'metric' ? `${fmt(kmS * 1000, kmS < 0.01 ? 1 : 0)} m/s` : `${fmt(kmS * 3600 * MILES_PER_KM, kmS < 0.01 ? 1 : 0)} mph`;

/**
 * A short figure beside a section's title ("528", "148 km"): what the section would say at a
 * glance. `inside` is any element in the section. The Objects panel copies it onto that
 * section's row in its menu (sidebar.ts). An empty text takes it away.
 */
export function sectionNote(inside: HTMLElement, text: string): void {
  const summary = inside.closest('details')?.querySelector('summary');
  if (!summary) return;
  let note = summary.querySelector<HTMLElement>('.sum-note');
  if (!text) {
    note?.remove();
    return;
  }
  if (!note) {
    note = document.createElement('span');
    note.className = 'sum-note';
    summary.append(note);
  }
  if (note.textContent !== text) note.textContent = text;
}

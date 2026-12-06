/**
 * The size of a name over the picture whose words do not change (a constellation, a planet in
 * the sky), measured once, the first time it is on screen, for ui/keepClear.ts's test. Used by
 * main.ts (the tracker's sky) and spaceView.ts (the same names elsewhere).
 */

const SIZES = new WeakMap<HTMLElement, { w: number; h: number }>();

/** Its size, or null until it has been measured. */
export function nameSize(element: HTMLElement): { w: number; h: number } | null {
  return SIZES.get(element) ?? null;
}

const TRIED = new WeakMap<HTMLElement, number>(); // a name that could not be measured (hidden): when to try again

/**
 * Measure those of a set not yet measured, in one go, before any of them is moved this frame,
 * so the page is laid out once for all of them, not once for each.
 */
export function measure(elements: Iterable<HTMLElement>): void {
  const now = performance.now();
  for (const element of elements) {
    if (SIZES.has(element) || now < (TRIED.get(element) ?? 0)) continue;
    const w = element.style.display === 'none' ? 0 : element.offsetWidth;
    if (w > 0) SIZES.set(element, { w, h: element.offsetHeight });
    else TRIED.set(element, now + 500); // (now and then, not every frame: each try lays the page out)
  }
}

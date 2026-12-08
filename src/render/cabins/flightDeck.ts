/**
 * A flight deck laid out like the Space Shuttle orbiter's, built in 3D at its real size, seen
 * from just behind and between the two front seats.
 *
 * The layout follows the orbiter's forward flight deck (NASA, "Space Shuttle Orbiter Crew
 * Compartment" and the Shuttle Crew Operations Manual's panel diagrams): six forward windows
 * wrapping round the commander's (left) and pilot's (right) seats, two overhead windows above
 * them and two aft windows looking back into the payload bay; a glare shield over the forward
 * instrument panel with its glass displays (the MEDS screens of the later missions), a centre
 * console between the seats, overhead panels of switches and circuit breakers sloping up from
 * the windscreen. Grey panels, white lettering, a black glare shield.
 *
 * The cabin is pitched nose-down (firstPerson.ts, the deck's frame) by the horizon's dip plus
 * a few degrees, so from the Station's height the Earth's horizon runs just above the glare
 * shield: the Earth in the bottom of the windscreen, black sky above.
 *
 * Axes: +X forward, +Y up (the cabin's roof), +Z right; the eye at the origin.
 */

import * as THREE from 'three';
import { paint, random, relief } from '../modelParts.ts';
import {
  type Aperture, type CabinLights, type CabinSpec, Parts, bilinear, boxGeo, cabinMaterial, cabinTextures, extrude,
  frameRing, glassMaterial, picture, placed, placedXY, quad, quadAperture, rod, roundRect,
} from './cabinKit.ts';

/** How far the deck is pitched below level at the Space Station's height (the horizon's dip, 20.3°, + DECK_HORIZON_ABOVE). */
export const DECK_PITCH_AT_STATION = 30.3;
/**
 * Where the horizon sits above the deck's forward axis, degrees (firstPerson.ts tips the deck by
 * the dip plus this): in the upper part of the windscreen, the Earth below it and black sky
 * above, as from the Shuttle flying nose down. (At 18° it ran along the top of the windscreen.)
 */
export const DECK_HORIZON_ABOVE = 10;

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);

const SILL = -0.10; // the windscreen's bottom edge
const HEAD = 0.40; // its top edge
const CEIL = 0.64;
const FLOOR = -1.0;
const AFT = -1.25;
// The windscreen's bottom and top edges, seen from above: (x forward, z right), left to right.
const BOTTOM: [number, number][] = [[0.50, -1.02], [0.98, -0.95], [1.32, -0.52], [1.42, 0], [1.32, 0.52], [0.98, 0.95], [0.50, 1.02]];
const TOP: [number, number][] = [[0.46, -0.84], [0.80, -0.78], [1.04, -0.43], [1.11, 0], [1.04, 0.43], [0.80, 0.78], [0.46, 0.84]];

/** Grey panels: switches in rows with their labels, circuit breakers, small lit indicators. One repeat ≈ 0.6 m. */
function panelPainter(ctx: CanvasRenderingContext2D, s: number, height: boolean, seed: number): void {
  const r = random(seed);
  ctx.fillStyle = height ? '#808080' : '#5c6066';
  ctx.fillRect(0, 0, s, s);
  // sub-panels, each with its screws and its own pattern of controls
  const cells = 4;
  for (let i = 0; i < cells; i++) for (let j = 0; j < cells; j++) {
    const x = (i * s) / cells, y = (j * s) / cells, w = s / cells, h = s / cells;
    ctx.strokeStyle = height ? '#303030' : '#3c3f44';
    ctx.lineWidth = height ? 4 : 3;
    ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);
    ctx.fillStyle = height ? '#b0b0b0' : '#8a8d92';
    for (const [cx, cy] of [[x + 10, y + 10], [x + w - 10, y + 10], [x + 10, y + h - 10], [x + w - 10, y + h - 10]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    const kind = r();
    const rows = 3, cols = kind < 0.35 ? 6 : 4;
    for (let a = 0; a < rows; a++) for (let b = 0; b < cols; b++) {
      const px = x + 22 + (b * (w - 44)) / (cols - 1 || 1), py = y + 34 + (a * (h - 60)) / rows;
      if (!height) {
        ctx.fillStyle = '#e9e9e4'; // label
        ctx.fillRect(px - 12, py - 16, 24, 4);
      }
      if (kind < 0.35) { // circuit breakers: black knobs with a white collar
        ctx.fillStyle = height ? '#d8d8d8' : '#e0e0dc';
        ctx.beginPath();
        ctx.arc(px, py, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = height ? '#f4f4f4' : '#141414';
        ctx.beginPath();
        ctx.arc(px, py, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind < 0.8) { // toggle switches: a dark nut and a bright lever, up or down
        ctx.fillStyle = height ? '#c0c0c0' : '#26282b';
        ctx.beginPath();
        ctx.arc(px, py, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = height ? '#ffffff' : '#d9dade';
        ctx.fillRect(px - 2, r() < 0.5 ? py - 13 : py, 4, 13);
      } else { // a talkback: a small window, grey or striped
        ctx.fillStyle = height ? '#606060' : '#16181a';
        ctx.fillRect(px - 9, py - 7, 18, 14);
        if (!height) {
          ctx.fillStyle = r() < 0.5 ? '#9a9a9a' : '#e2e2e2';
          ctx.fillRect(px - 7, py - 5, 14, 10);
        }
      }
    }
  }
}

/** The glass displays: an attitude ball and tapes, a systems page, a page of numbers, a map. 2 × 2 in one texture. */
function displays(): THREE.Texture {
  return paint(512, (ctx, s) => {
    const r = random(91);
    const h = s / 2;
    for (let k = 0; k < 4; k++) {
      const x0 = (k % 2) * h, y0 = Math.floor(k / 2) * h;
      ctx.fillStyle = '#020403';
      ctx.fillRect(x0, y0, h, h);
      ctx.strokeStyle = '#2b3a30';
      ctx.lineWidth = 3;
      ctx.strokeRect(x0 + 2, y0 + 2, h - 4, h - 4);
      ctx.font = '11px monospace';
      if (k === 0) {
        // the attitude indicator: a ball split at the horizon, a pitch ladder, tapes either side
        const cx = x0 + h / 2, cy = y0 + h / 2, rad = h * 0.3;
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.clip();
        ctx.fillStyle = '#e8e8e8';
        ctx.fillRect(cx - rad, cy - rad, rad * 2, rad);
        ctx.fillStyle = '#3a3a3a';
        ctx.fillRect(cx - rad, cy, rad * 2, rad);
        ctx.strokeStyle = '#111';
        for (let p = -3; p <= 3; p++) {
          ctx.beginPath();
          ctx.moveTo(cx - 20, cy + p * 16);
          ctx.lineTo(cx + 20, cy + p * 16);
          ctx.stroke();
        }
        ctx.restore();
        ctx.strokeStyle = '#ffd24a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx - 30, cy);
        ctx.lineTo(cx - 8, cy);
        ctx.lineTo(cx, cy + 8);
        ctx.lineTo(cx + 8, cy);
        ctx.lineTo(cx + 30, cy);
        ctx.stroke();
        ctx.fillStyle = '#d24fd6';
        ctx.fillRect(x0 + 10, y0 + 30, 22, h - 60);
        ctx.fillRect(x0 + h - 32, y0 + 30, 22, h - 60);
        ctx.fillStyle = '#7dffb0';
        for (let i = 0; i < 4; i++) ctx.fillRect(x0 + 40 + i * 44, y0 + h - 22, 34, 8);
      } else if (k === 1) {
        // a systems page: boxes joined by lines, values beside them
        ctx.strokeStyle = '#7dffb0';
        ctx.lineWidth = 2;
        for (let i = 0; i < 6; i++) {
          const bx = x0 + 20 + (i % 3) * 78, by = y0 + 40 + Math.floor(i / 3) * 110;
          ctx.strokeRect(bx, by, 54, 40);
          ctx.beginPath();
          ctx.moveTo(bx + 27, by + 40);
          ctx.lineTo(bx + 27, by + 70);
          ctx.stroke();
        }
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i < 12; i++) ctx.fillRect(x0 + 20 + (i % 3) * 78, y0 + 90 + Math.floor(i / 3) * 34, 40, 6);
      } else if (k === 2) {
        // a page of numbers, as on the old green screens
        ctx.fillStyle = '#7dffb0';
        for (let row = 0; row < 18; row++) {
          for (let col = 0; col < 4; col++) if (r() < 0.8) ctx.fillRect(x0 + 14 + col * 60, y0 + 18 + row * 13, 20 + r() * 30, 6);
        }
      } else {
        // a map with the ground track
        ctx.fillStyle = '#0c2a46';
        ctx.fillRect(x0 + 10, y0 + 30, h - 20, h - 60);
        ctx.fillStyle = '#2f6a3a';
        for (let i = 0; i < 7; i++) ctx.fillRect(x0 + 20 + r() * (h - 80), y0 + 40 + r() * (h - 120), 30 + r() * 50, 20 + r() * 40);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i <= 40; i++) {
          const x = x0 + 10 + (i / 40) * (h - 20), y = y0 + h / 2 + Math.sin((i / 40) * Math.PI * 2) * 60;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
  });
}

export function buildFlightDeck(): CabinSpec {
  const tex = cabinTextures();
  const parts = new Parts();
  const apertures: Aperture[] = [];
  const at = (p: [number, number], y: number) => V(p[0], y, p[1]);

  // ---- The six forward windows: a frame round each opening, the reveal, the glass.
  for (let k = 0; k < 6; k++) {
    const outer = [at(BOTTOM[k], SILL), at(BOTTOM[k + 1], SILL), at(TOP[k + 1], HEAD), at(TOP[k], HEAD)];
    const inner = [bilinear(outer, 0.08, 0.1), bilinear(outer, 0.92, 0.1), bilinear(outer, 0.92, 0.88), bilinear(outer, 0.08, 0.88)];
    const mid = inner.reduce((s, p) => s.add(p), V(0, 0, 0)).multiplyScalar(0.25);
    const n = inner[2].clone().sub(inner[0]).cross(inner[3].clone().sub(inner[1])).normalize();
    if (n.dot(mid) < 0) n.negate(); // outwards: away from the eye
    for (const g of frameRing(outer, inner, n, 0.06)) parts.add('frame', g);
    const glass = inner.map((p) => p.clone().addScaledVector(n, 0.055));
    parts.add('glass', quad(glass[0], glass[1], glass[2], glass[3], 1.5));
    apertures.push(quadAperture(glass, n));
  }

  // ---- Above the windscreen, the overhead panel sloping up to the ceiling.
  for (let k = 0; k < 6; k++) {
    const c0 = V(0.30, CEIL, Math.max(-0.98, Math.min(0.98, TOP[k][1] * 1.15)));
    const c1 = V(0.30, CEIL, Math.max(-0.98, Math.min(0.98, TOP[k + 1][1] * 1.15)));
    parts.add('panel', quad(at(TOP[k], HEAD), at(TOP[k + 1], HEAD), c1, c0, 1));
  }
  // The ceiling, with the two overhead windows over the seats.
  const ceiling = roundRect(2.04, 1.55, 0.04, 0, -0.475); // x along Z (width), y along X (length)
  const overhead: THREE.Path[] = [];
  for (const side of [-1, 1]) {
    const hole = roundRect(0.46, 0.56, 0.06, side * 0.34, -0.11);
    ceiling.holes.push(hole);
    overhead.push(hole);
    const c = V(-0.11, CEIL + 0.05, side * 0.34);
    parts.add('glass', quad(c.clone().add(V(-0.28, 0, -0.23)), c.clone().add(V(-0.28, 0, 0.23)), c.clone().add(V(0.28, 0, 0.23)), c.clone().add(V(0.28, 0, -0.23)), 1.5));
    apertures.push({ centre: c, normal: Y.clone(), u: Z.clone(), v: X.clone(), a: 0.21, b: 0, h: 0.26 });
  }
  parts.add('grey', extrude(ceiling, 0.06, 0.004, 8), placed(V(0, CEIL, 0), Z, X, Y));

  // ---- Below the windscreen: the glare shield and the instrument panel with its displays.
  const toward = (p: [number, number], d: number) => { // a point moved d back towards the eye, level
    const len = Math.hypot(p[0], p[1]);
    return [p[0] - (p[0] / len) * d, p[1] - (p[1] / len) * d] as [number, number];
  };
  for (let k = 0; k < 6; k++) {
    const a = BOTTOM[k], b = BOTTOM[k + 1];
    const ga = toward(a, 0.24), gb = toward(b, 0.24);
    parts.add('dark', quad(at(a, SILL), at(b, SILL), at(gb, SILL), at(ga, SILL), 2)); // the shield's top
    parts.add('dark', quad(at(ga, SILL), at(gb, SILL), at(gb, SILL - 0.07), at(ga, SILL - 0.07), 2)); // its lip
    // the panel's top tucks just behind the lip (it began 6 cm further back once, and the
    // outside showed through the slot between them)
    const pa = toward(a, 0.245), pb = toward(b, 0.245);
    const fa = toward(a, 0.36), fb = toward(b, 0.36);
    parts.add('panel', quad(at(pa, SILL - 0.06), at(pb, SILL - 0.06), at(fb, FLOOR + 0.15), at(fa, FLOOR + 0.15), 1));
    parts.add('dark', quad(at(fa, FLOOR + 0.15), at(fb, FLOOR + 0.15), at(fb, FLOOR), at(fa, FLOOR), 2));
    // the glass displays across the middle four panels
    if (k >= 1 && k <= 4) {
      const n = at(pb, 0).sub(at(pa, 0)).cross(Y).normalize(); // towards the eye
      if (n.dot(at(pa, 0)) > 0) n.negate();
      const along = at(pb, 0).sub(at(pa, 0)).normalize();
      const count = k === 1 || k === 4 ? 1 : 2;
      const face = [at(fa, FLOOR + 0.15), at(fb, FLOOR + 0.15), at(pb, SILL - 0.06), at(pa, SILL - 0.06)];
      for (let i = 0; i < count; i++) {
        const s = count === 1 ? 0.5 : 0.28 + i * 0.44;
        const centre = bilinear(face, s, 0.76).addScaledVector(n, 0.012);
        // leaning back with the panel (it runs from the glare shield's lip to the floor)
        const up = face[3].clone().sub(face[0]).normalize();
        const c = (x: number, y: number) => centre.clone().addScaledVector(along, x).addScaledVector(up, y);
        const cell = (k * 2 + i) % 4;
        const uv: [number, number, number, number] = [(cell % 2) * 0.5, Math.floor(cell / 2) * 0.5, (cell % 2) * 0.5 + 0.5, Math.floor(cell / 2) * 0.5 + 0.5];
        parts.add('screen', picture(c(-0.085, -0.085), c(0.085, -0.085), c(0.085, 0.085), c(-0.085, 0.085), uv));
        parts.add('dark', boxGeo(0.21, 0.21, 0.02), placedXY(centre.clone().addScaledVector(n, -0.0125), along, up));
      }
    }
  }

  // ---- The walls, the floor and the aft bulkhead with the two aft windows.
  for (const side of [-1, 1]) {
    const z = side * 1.02;
    parts.add('grey', quad(V(AFT, FLOOR, z), V(0.5, FLOOR, z), V(0.5, CEIL, z), V(AFT, CEIL, z), 1));
    // side consoles of switches at elbow height
    parts.add('panel', quad(V(-0.55, -0.62, z - side * 0.002), V(0.45, -0.62, z - side * 0.002), V(0.45, -0.12, z - side * 0.002), V(-0.55, -0.12, z - side * 0.002), 1));
    parts.add('grey', boxGeo(1.0, 0.05, 0.22), placedXY(V(-0.05, -0.64, z - side * 0.11), X, Y));
  }
  parts.add('dark', quad(V(AFT, FLOOR, -1.02), V(AFT, FLOOR, 1.02), V(1.2, FLOOR, 1.02), V(1.2, FLOOR, -1.02), 2));
  const bulkhead = roundRect(2.04, CEIL - FLOOR, 0.02, 0, (CEIL + FLOOR) / 2); // x along Z, y along Y
  for (const side of [-1, 1]) {
    const hole = roundRect(0.44, 0.40, 0.05, side * 0.33, 0.33);
    bulkhead.holes.push(hole);
    const c = V(AFT - 0.05, 0.33, side * 0.33);
    parts.add('glass', quad(c.clone().add(V(0, -0.2, 0.22)), c.clone().add(V(0, -0.2, -0.22)), c.clone().add(V(0, 0.2, -0.22)), c.clone().add(V(0, 0.2, 0.22)), 1.5));
    apertures.push({ centre: c, normal: X.clone().negate(), u: Z.clone(), v: Y.clone(), a: 0.2, b: 0, h: 0.18 });
  }
  parts.add('grey', extrude(bulkhead, 0.06, 0.004, 8), placed(V(AFT, 0, 0), Z, Y, X.clone().negate()));
  // the aft station: switch panels and two television monitors under the windows
  parts.add('panel', quad(V(AFT + 0.01, -0.75, 0.95), V(AFT + 0.01, -0.75, -0.95), V(AFT + 0.01, 0.05, -0.95), V(AFT + 0.01, 0.05, 0.95), 1));
  for (const side of [-1, 1]) {
    const c = V(AFT + 0.03, -0.22, side * 0.3);
    parts.add('screen', picture(c.clone().add(V(0, -0.1, 0.13)), c.clone().add(V(0, -0.1, -0.13)), c.clone().add(V(0, 0.1, -0.13)), c.clone().add(V(0, 0.1, 0.13)), side < 0 ? [0.5, 0.5, 1, 1] : [0, 0, 0.5, 0.5]));
  }

  // ---- The centre console between the seats, and the two seats.
  parts.add('panel', quad(V(0.35, -0.56, -0.17), V(0.35, -0.56, 0.17), V(1.05, -0.44, 0.17), V(1.05, -0.44, -0.17), 1));
  for (const side of [-1, 1]) parts.add('grey', quad(V(0.35, FLOOR, side * 0.17), V(1.05, FLOOR, side * 0.17), V(1.05, -0.44, side * 0.17), V(0.35, -0.56, side * 0.17), 1));
  for (const side of [-1, 1]) {
    const z = side * 0.48;
    const lean = new THREE.Quaternion().setFromAxisAngle(Z, 0.2); // seat back tipped back
    const up = Y.clone().applyQuaternion(lean), fwd = X.clone().applyQuaternion(lean);
    parts.add('seat', boxGeo(0.11, 0.66, 0.5), placedXY(V(0.32, -0.58, z), fwd, up));
    parts.add('seat', boxGeo(0.10, 0.2, 0.28), placedXY(V(0.27, -0.14, z), fwd, up)); // headrest
    parts.add('seat', boxGeo(0.5, 0.1, 0.5), placedXY(V(0.6, -0.8, z), X, Y)); // seat pan
    parts.add('grey', boxGeo(0.4, 0.2, 0.4), placedXY(V(0.6, -0.92, z), X, Y));
    // shoulder harness, hanging forward over the seat back
    for (const dz of [-0.12, 0.12]) parts.add('dark', boxGeo(0.012, 0.5, 0.05), placedXY(V(0.38, -0.32, z + dz), fwd, up));
    // the rotational hand controller in front of the seat
    const stick = V(0.95, -0.62, z + side * 0.08);
    parts.add('dark', rod(stick, stick.clone().add(V(-0.02, 0.13, 0)), 0.018, 10, 0.022));
    parts.add('grey', boxGeo(0.1, 0.05, 0.1), placedXY(stick.clone().add(V(0, -0.02, 0)), X, Y));
  }

  // ---- Outside: the orbiter's black-tiled nose under the windscreen, the payload bay behind.
  const noseRow = (x: number, y: number, w: number) => [V(x, y, -w), V(x, y, w)];
  const rows = [noseRow(1.5, SILL - 0.01, 1.05), noseRow(2.5, -0.19, 1.0), noseRow(3.6, -0.40, 0.8), noseRow(5.0, -0.85, 0.4)];
  for (let i = 0; i < rows.length - 1; i++) parts.add('tiles', quad(rows[i][0], rows[i][1], rows[i + 1][1], rows[i + 1][0], 4), undefined, { outside: true });
  for (const side of [-1, 1]) {
    // the payload bay's sill and the open door with its radiators, folded out to the side
    parts.add('bay', quad(V(-1.5, 0.05, side * 2.35), V(-18, 0.05, side * 2.35), V(-18, -2.3, side * 2.35), V(-1.5, -2.3, side * 2.35), 0.5), undefined, { outside: true });
    parts.add('bay', quad(V(-1.6, 0.05, side * 2.35), V(-18, 0.05, side * 2.35), V(-18, 1.1, side * 4.6), V(-1.6, 1.1, side * 4.6), 0.5), undefined, { outside: true });
  }
  parts.add('bay', quad(V(-1.5, -2.3, -2.35), V(-18, -2.3, -2.35), V(-18, -2.3, 2.35), V(-1.5, -2.3, 2.35), 0.5), undefined, { outside: true });
  parts.add('bay', quad(V(-1.45, -2.3, -2.35), V(-1.45, -2.3, 2.35), V(-1.45, 0.05, 2.35), V(-1.45, 0.05, -2.35), 0.5), undefined, { outside: true });

  // lights: floodlights in the ceiling over each seat and over the aft station
  const flood = (x: number, z: number) => parts.add('lamp', boxGeo(0.16, 0.015, 0.06), placedXY(V(x, CEIL - 0.01, z), X, Y));
  flood(0.2, -0.72);
  flood(0.2, 0.72);
  flood(-0.95, 0);

  const panelMap = paint(1024, (ctx, s) => panelPainter(ctx, s, false, 5));
  const panelBump = relief(512, 2.4, (ctx, s) => {
    ctx.save();
    ctx.scale(0.5, 0.5);
    panelPainter(ctx, s * 2, true, 5);
    ctx.restore();
  });
  const screens = displays();
  const materials = (lights: CabinLights): Record<string, THREE.Material> => ({
    frame: cabinMaterial(lights, { map: tex.dark, scale: 3, tint: 0x9a9a9a, rough: 0.6, metal: 0.2 }),
    grey: cabinMaterial(lights, { map: tex.metal, normal: tex.metalBump, bump: 0.3, scale: 1.5, tint: 0x8f9398, rough: 0.75 }),
    panel: cabinMaterial(lights, { map: panelMap, normal: panelBump, bump: 0.9, scale: 1.6, rough: 0.55, glowMap: panelMap, glow: 0x0b0b0b }),
    dark: cabinMaterial(lights, { map: tex.dark, scale: 3, tint: 0x6a6a6a, rough: 0.9 }),
    seat: cabinMaterial(lights, { map: tex.pad, normal: tex.padBump, bump: 0.5, scale: 2.5, tint: 0x6d7480, rough: 0.95 }),
    screen: cabinMaterial(lights, { tint: 0x080808, rough: 0.15, glowMap: screens, glow: 0xb0b0b0 }),
    lamp: cabinMaterial(lights, { glow: 0xffe9cc, rough: 0.9 }),
    tiles: cabinMaterial(lights, { map: tex.dark, scale: 6, tint: 0x5a5a5a, rough: 0.85, outside: true }),
    bay: cabinMaterial(lights, { map: tex.mli, scale: 1, rough: 0.8, outside: true }),
    glass: glassMaterial(lights, tex.smudge, 1.6),
  });

  const pitch = THREE.MathUtils.degToRad(DECK_PITCH_AT_STATION);
  return {
    kind: 'deck',
    parts,
    apertures,
    eye: V(0, 0, 0),
    earthDir: V(Math.sin(pitch), -Math.cos(pitch), 0),
    materials,
    lamps: [
      { at: V(0.2, CEIL - 0.05, -0.72), light: V(1.0, 0.86, 0.66).multiplyScalar(0.16) },
      { at: V(0.2, CEIL - 0.05, 0.72), light: V(1.0, 0.86, 0.66).multiplyScalar(0.16) },
      { at: V(0.95, SILL - 0.12, 0), light: V(1.0, 0.9, 0.75).multiplyScalar(0.02) }, // under the glare shield, on the panel
      { at: V(-0.95, CEIL - 0.05, 0), light: V(1.0, 0.86, 0.66).multiplyScalar(0.12) },
    ],
  };
}

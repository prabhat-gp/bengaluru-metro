import {
  AMBER_LIGHT,
  BLACK,
  GLASS,
  PAINT,
  RED_LIGHT,
  WHITE_LIGHT,
  body,
  box,
  colourOf,
  lamps,
  wheels,
  withArches,
} from './parts.js';
import { MATT, SHINY } from './sheets.js';

const DARK_GLASS = '#1a2126',
  RUBBER = '#0b0c0d';

/** A row of windows. panes: how many. isOpen: sliding panes in frames, with a bar across, as on buses without cooling */
export const windows = (p, from, to, low, up, panes, { isOpen = false, frame = RUBBER, glass = DARK_GLASS } = {}) => {
  const width = (to - from) / panes,
    gap = isOpen ? 0.05 : 0.018;
  p.rect(from - 0.03, to + 0.03, low - 0.04, up + 0.04, isOpen ? '#23272a' : RUBBER, isOpen ? MATT : SHINY, 0.06);
  for (let i = 0; i < panes; i++) {
    const [left, right] = [from + i * width + gap, from + (i + 1) * width - gap];
    p.rect(left, right, low, up, glass, SHINY, 0.04);
    // heads and shoulders of those who sit there
    if (p.random() < 0.72) {
      const at = left + (right - left) * (0.3 + p.random() * 0.4),
        cloth = `hsl(${Math.floor(p.random() * 360)},${20 + p.random() * 30}%,${18 + p.random() * 16}%)`;
      p.rect(at - 0.19, at + 0.19, low, low + 0.2, cloth, SHINY, 0.08);
      p.disc(at, low + 0.3, 0.1, '#3b2519', SHINY);
    }
    if (!isOpen) continue;
    p.rect(left, right, low + (up - low) * 0.56, low + (up - low) * 0.56 + 0.025, frame, MATT);
    p.rect((left + right) / 2 - 0.015, (left + right) / 2 + 0.015, low, up, frame, MATT);
    p.rect(left, right, low + (up - low) * 0.78, low + (up - low) * 0.78 + 0.016, '#54595c', MATT);
    if (p.random() < 0.6) p.rect(left, (left + right) / 2, low, low + (up - low) * 0.55, '#07090a', MATT); // pushed open
  }
  p.shade(from, to, up - 0.16, up, 0.45, 0);
};
/** A door of two leaves, folded or closed */
export const door = (p, from, to, low, up, colour = '#2b3236') => {
  p.rect(from, to, low, up, RUBBER, MATT, 0.05);
  const middle = (from + to) / 2;
  for (const [a, b] of [
    [from + 0.05, middle - 0.02],
    [middle + 0.02, to - 0.05],
  ]) {
    p.rect(a, b, low + 0.06, up - 0.06, colour, MATT, 0.04);
    p.rect(a + 0.07, b - 0.07, low + 0.62, up - 0.14, DARK_GLASS, SHINY, 0.04);
    p.rect(a + 0.07, b - 0.07, low + 0.14, low + 0.52, DARK_GLASS, SHINY, 0.04);
  }
};
/** Seams between the sheets, flaps, a fuel lid and the dust of the road */
export const wear = (p, dust = 0.34) => {
  for (let x = p.back + 1; x < p.front - 0.6; x += 1.35) p.line(x, 0.35, 0.98, 0.012);
  p.shade(p.back, p.front, 0.92, 0.935, 0.35, 0.35);
  p.shade(p.back, p.front, 0.25, 0.8, 0, dust);
  for (let i = 0; i < 26; i++) {
    const x = p.back + p.random() * (p.front - p.back),
      up = 1 + p.random() * 1.9;
    p.shade(x, x + 0.015 + p.random() * 0.03, up - 0.3 - p.random() * 0.4, up, 0.16 * p.random(), 0);
  }
};
export const numberPlate = (p, y, words, { colour = '#f2b807', ink = '#16130c', width = 0.55, at = 0 } = {}) => {
  p.rect(at - width / 2, at + width / 2, y - 0.075, y + 0.075, colour, MATT, 0.015);
  p.text(words, at, y, 0.1, ink, { long: width * 0.92 });
};
/** The front of a modern bus: one large pane, black around it */
export const modernFront = (p, { name, number, low = 1.05, up = 2.98, grille = '#101214' }) => {
  p.rect(-1.17, 1.17, low, up, RUBBER, SHINY, 0.14);
  p.rect(-1.08, 1.08, low + 0.07, up - 0.36, '#2a343a', SHINY, 0.1);
  p.area(
    [
      [-0.95, low + 0.1],
      [-0.3, low + 0.1],
      [0.25, up - 0.4],
      [-0.4, up - 0.4],
    ],
    '#3d4a51',
    SHINY,
  );
  p.rect(-0.75, -0.3, low + 0.12, low + 0.5, '#1c2a55', SHINY, 0.1); // who drives, on the right
  p.disc(-0.52, low + 0.6, 0.11, '#3a251a', SHINY);
  p.shade(-1.1, 1.1, up - 0.6, up - 0.3, 0.5, 0);
  p.text(name, 0, low - 0.17, 0.2, '#ffffff', { long: 1.5 });
  p.rect(-0.62, 0.62, 0.52, 0.72, grille, MATT, 0.05);
  for (const z of [0.93, -0.93]) {
    p.rect(z - 0.2, z + 0.2, 0.66, 0.88, '#0d0f10', SHINY, 0.08);
    p.disc(z - 0.08, 0.77, 0.075, '#e8eef0', SHINY);
    p.disc(z + 0.09, 0.77, 0.06, '#e8eef0', SHINY);
  }
  p.shade(-1.25, 1.25, 0.25, 0.6, 0, 0.35);
  numberPlate(p, 0.43, number);
};
/** The front of a plain bus on a lorry frame: two panes, a grille, round lamps */
export const plainFront = (p, { name, number, mask = '#d9d3c0', bar = '#23272a', low = 1.28, up = 2.55 }) => {
  p.rect(-1.14, 1.14, low - 0.05, up + 0.05, '#16181a', MATT, 0.12);
  for (const z of [-0.565, 0.565]) p.rect(z - 0.53, z + 0.53, low, up, '#2b353a', SHINY, 0.1);
  p.rect(-0.75, -0.35, low, low + 0.36, '#23262b', SHINY, 0.08);
  p.disc(-0.55, low + 0.46, 0.11, '#3a251a', SHINY);
  p.shade(-1.1, 1.1, up - 0.35, up, 0.5, 0);
  p.rect(-0.6, 0.6, 0.62, 1.02, mask, MATT, 0.05);
  for (let y = 0.67; y < 1; y += 0.075) p.rect(-0.55, 0.55, y, y + 0.04, bar, MATT);
  p.text(name, 0, 1.12, 0.13, '#ffffff', { long: 1.4 });
  for (const z of [0.88, -0.88]) {
    p.disc(z, 0.8, 0.15, '#c9ccc8', SHINY);
    p.disc(z, 0.8, 0.11, '#f0f2ee', SHINY);
    p.rect(z - 0.1, z + 0.1, 0.99, 1.05, '#e07a12', SHINY, 0.02);
  }
  p.rect(-1.25, 1.25, 0.3, 0.5, '#2e3133', MATT, 0.04);
  numberPlate(p, 0.4, number);
};
export const rear = (p, { number, name, low = 1.55, up = 2.45, words = '' }) => {
  p.rect(-0.95, 0.95, low, up, RUBBER, SHINY, 0.12);
  p.rect(-0.88, 0.88, low + 0.06, up - 0.06, '#222a2f', SHINY, 0.1);
  p.rect(-0.75, 0.75, 0.62, 1.05, '#33383b', MATT, 0.04);
  for (let y = 0.66; y < 1.03; y += 0.07) p.rect(-0.7, 0.7, y, y + 0.03, '#15181a', MATT);
  p.text(name, 0, 1.28, 0.16, '#ffffff', { long: 1.6 });
  if (words) p.text(words, 0, up + 0.2, 0.13, '#ffffff', { long: 1.9 });
  for (const z of [1.08, -1.08]) {
    p.rect(z - 0.09, z + 0.09, 0.72, 1, '#a1140f', SHINY, 0.04);
    p.rect(z - 0.09, z + 0.09, 1.02, 1.16, '#d9730f', SHINY, 0.04);
  }
  p.shade(-1.25, 1.25, 0.25, 1, 0, 0.4);
  numberPlate(p, 0.45, number);
};

/**
 * A bus. isLow: a low floor and one large pane in front. hump: where cooling or batteries sit on the roof: [from, to, height, colour].
 * decks: 2 for a double-decker. paint: see sheets.js
 */
export const makeBus = ({
  length = 11.4,
  height = 3.05,
  decks = 1,
  isLow = true,
  roof = [0.6, 0.6, 0.58],
  hump = [],
  paint,
  boardY = height - 0.42,
}) => {
  const [back, front] = [-length / 2, length / 2],
    width = 2.52,
    axles = [back + length * 0.27, front - length * 0.21],
    slope = isLow ? 0.14 : 0.05,
    outline = withArches({ back, front, low: 0.32, axles, arch: 0.58, wheelY: 0.48 }, [
      [front, 1.05],
      [front - slope, height - 0.12],
      [front - slope - 0.16, height],
      [back + 0.12, height],
      [back, height - 0.2],
    ]);
  return {
    size: 1024,
    measures: { back, front, width, height },
    paint: { ...paint, board: { boardY: boardY - 0.12, boardHeight: 0.24, boardWidth: 1.7 } },
    parts: [
      body(outline, width, PAINT, { round: 0.13, steps: 2 }),
      box([length * 0.94, 0.7, width - 0.6], [0, 0.72, 0], BLACK),
      box([length - 0.7, 0.05, width - 0.36], [-0.05, height + 0.01, 0], roof),
      ...hump.map(([from, to, high, colour]) =>
        body(
          [
            [from, height],
            [to, height],
            [to - 0.25, height + high],
            [from + 0.15, height + high],
          ],
          width - 0.5,
          colourOf(colour),
          { round: 0.06, steps: 1, sheet: false },
        ),
      ),
      // where it goes: in front, and small beside the door
      box([0.03, 0.24, 1.7], [front - slope * (decks > 1 ? 0.55 : 0.82) + 0.015, boardY, 0], [1, 1, 1], {
        sheet: 'board',
        glow: 0.8,
      }),
      ...wheels(axles, 1.1, 0.48, { width: 0.28 }),
      ...lamps({
        front: front - 0.005,
        back: back + 0.005,
        y: 0.77,
        z: 0.93,
        size: [0.13, 0.26],
        backY: 0.86,
        backSize: [0.26, 0.16],
      }),
      ...[1, -1].flatMap((side) => [
        box([0.34, 0.05, 0.05], [front + 0.1, height * (decks > 1 ? 0.55 : 0.86), side * 1.2], BLACK),
        box([0.09, 0.42, 0.2], [front + 0.24, height * (decks > 1 ? 0.48 : 0.76), side * 1.27], BLACK),
        box([0.05, 0.07, 0.12], [front - slope, height - 0.1, side * 0.95], AMBER_LIGHT, { glow: 0.4 }),
      ]),
      box([0.03, 0.05, 0.4], [back - 0.005, height - 0.2, 0], RED_LIGHT, { glow: 0.4 }),
      ...(isLow ? [] : [box([0.16, 0.18, 2.4], [front + 0.05, 0.42, 0], [0.12, 0.12, 0.13])]),
      ...(decks > 1 ? [box([0.04, 0.1, 2.3], [front - slope * 0.5, height * 0.52, 0], GLASS)] : []),
      box([0.02, 0.05, 0.3], [front + 0.004, 0.62, 0], WHITE_LIGHT, { glow: 0.1 }),
    ],
  };
};

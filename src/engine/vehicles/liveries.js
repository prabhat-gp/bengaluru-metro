import { door, makeBus, modernFront, plainFront, rear, wear, windows } from './buses.js';
import { makeCar, makeVan } from './cars.js';
import { MATT } from './sheets.js';
import { makeMotorbike, makeScooter } from './two-wheelers.js';

/**
 * A bus from a few words and colours; the paint of the body comes from `paints` in the list of vehicles.
 * kind: 'low' (modern, closed windows), 'plain' (on a lorry frame, windows that open) or 'double' (two decks). bands: [from height, to
 * height, colour] all the way round. words: [text, x, y, size, colour, longest] on the sides. name: in front and behind
 */
export const makeCityBus = ({
  kind = 'low',
  length = 11.8,
  height,
  boards,
  name,
  number,
  bands = [],
  shapes = [],
  words = [],
  roof,
  hump = [],
  doorColour,
  dust = 0.3,
}) => {
  const isLow = kind != 'plain',
    isDouble = kind == 'double',
    high = height ?? (isDouble ? 4.5 : isLow ? 3.15 : 3.05),
    half = length / 2,
    around = (p) => bands.forEach(([low, up, colour]) => p.rect(p.back, p.front, low, up, colour, MATT)),
    across = (p) => bands.forEach(([low, up, colour]) => p.rect(-1.26, 1.26, low, up, colour, MATT));
  return () =>
    makeBus({
      length,
      height: high,
      isLow,
      decks: isDouble ? 2 : 1,
      roof,
      hump,
      ...(isDouble && { boardY: 2.36 }),
      paint: {
        boards,
        side: (p) => {
          around(p);
          for (const [points, colour] of shapes) p.area(points, colour, MATT);
          const [low, up] = isLow ? [1.34, isDouble ? 2.14 : 2.5] : [1.42, 2.36],
            front = p.isLeft ? half - 1.6 : half - 0.7,
            open = { isOpen: !isLow, frame: '#aeb2ae' };
          windows(p, -half + 0.45, front, low, up, Math.round(length * (isLow ? 0.56 : 0.68)), open);
          if (isDouble) windows(p, -half + 0.45, half - 0.35, 2.86, 3.9, Math.round(length * 0.6));
          if (p.isLeft) {
            door(p, half - 1.45, half - 0.35, 0.4, isDouble ? 2.2 : up + 0.05, doorColour);
            if (kind == 'low') door(p, -0.95, 0.45, 0.4, up + 0.05, doorColour);
            else door(p, -half + 0.4, -half + 1.35, 0.4, isDouble ? 2.2 : up + 0.05, doorColour);
          }
          for (const [text, x, y, size, colour, long] of words) p.text(text, x, y, size, colour, { long });
          wear(p, dust);
        },
        front: (p) => {
          across(p);
          if (isDouble) p.rect(-1.12, 1.12, 2.84, 3.92, '#1c2529', 255, 0.12);
          if (isLow) modernFront(p, { name, number, ...(isDouble && { up: 2.62 }) });
          else plainFront(p, { name, number });
        },
        back: (p) => {
          across(p);
          if (isDouble) p.rect(-0.9, 0.9, 2.9, 3.8, '#1c2529', 255, 0.12);
          rear(p, { name, number, up: isLow ? 2.45 : 2.35 });
        },
      },
    });
};

/** The cars, two-wheelers and small lorries that look alike in every city. plates: three of its number plates; van: words on it */
export const everyday = ({ plates: [first, second, third], van }) => [
  { role: 'car', share: 40, make: () => makeCar('hatchback', { plate: first }), paints: ['#f2f2ee', '#f2f2ee', '#b9bcbe', '#8f1d1a', '#5d6063', '#1f3f74'] }, // prettier-ignore
  { role: 'car', share: 30, make: () => makeCar('suv', { plate: second }), paints: ['#f2f2ee', '#16181b', '#5d6063', '#7a1a18', '#24405c'] }, // prettier-ignore
  {
    role: 'car',
    share: 16,
    make: () => makeCar('sedan', { plate: third }),
    paints: ['#f2f2ee', '#b9bcbe', '#16181b', '#4a3a30'],
  },
  { role: 'two', share: 34, make: () => makeScooter(), paints: ['#e9e9e6', '#7c1f1f', '#2c4a7a', '#23262b', '#6b7a80'] },
  { role: 'two', share: 12, make: () => makeScooter({ hasPassenger: true }), paints: ['#a8752a', '#c9cbcc', '#23262b'] },
  { role: 'two', share: 38, make: () => makeMotorbike(), paints: ['#23262b', '#7c1f1f', '#1d3a63', '#5a5d60'] },
  { role: 'two', share: 16, make: () => makeMotorbike({ hasPassenger: true, helmet: [0.04, 0.04, 0.045] }), paints: ['#2f3a2a', '#23262b'] }, // prettier-ignore
  { role: 'van', share: 100, make: () => makeVan({ words: van, plate: second }), paints: ['#f0efe9', '#e9e4d4', '#b8c4cc'] },
];

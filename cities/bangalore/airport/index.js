import { MASTS, makeGrounds } from './grounds.js';
import { PLANES } from './bridges.js';
import { BRIDGES, FORECOURT, LEVEL } from './roads.js';
import { makeTerminal1 } from './terminal-1.js';
import { makeTerminal2 } from './terminal-2.js';

// their shadows on the ground are those of boxes: x, z, width, depth, direction, height
const box = (west, east, north, south, height) => [(west + east) / 2, (north + south) / 2, east - west, south - north, 0, height];
export const AIRPORT_ROOFS = [
  box(12458, 12876, -24958, -24870, 18),
  box(12462, 12872, -24870, -24778, 22),
  box(...FORECOURT, LEVEL),
  box(13260, 13683, -24760, -24602, 23),
];
export const AIRPORT_BOXES = [
  box(...FORECOURT, LEVEL),
  box(12480, 12856, -24949, -24886, 16),
  box(12480, 12856, -24886, -24822, 16),
  box(12880, 13100, -24948, -24898, 13),
  box(13312, 13676, -24751, -24611, 21),
  box(13376, 13743, -24843, -24813, 15),
  box(13713, 13743, -24813, -24428, 15),
  box(13094, 13216, -24777, -24682, 8),
  box(13084, 13216, -24556, -24446, 8),
];

/** Kempegowda International Airport: its terminals, in metres of the map, and what stands in front of them */
export { BRIDGES as AIRPORT_ROADS };
export const AIRPORT = {
  buildings: [makeTerminal1, makeTerminal2, makeGrounds],
  planes: PLANES,
  lamps: MASTS.map(([x, z]) => [x, 25, z]),
};

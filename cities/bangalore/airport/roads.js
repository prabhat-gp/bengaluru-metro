/* The road to the departures of Terminal 2 is lifted: 7.5 metres up, over the one for the arrivals */

export const LEVEL = 7.5;
/** The square in front of the doors, on pillars: [west, east, north, south] */
export const FORECOURT = [13249.5, 13310, -24786, -24486];

const top = LEVEL - 0.03; // a little lower than the forecourt, so the two are never at the same height
const UP = { points: [[13010, -24822], [13120, -24820.5], [13225, -24817]], width: 16, height: top, ramp: 190, ends: [true, false] }; // prettier-ignore
const IN = { points: [[13225, -24817], [13248, -24808], [13264, -24797], [13272, -24785]], width: 29, widths: [16, 21, 26, 29], height: top, ends: [false, false] }; // prettier-ignore
const OUT = { points: [[13273, -24487], [13268, -24462], [13256, -24444], [13242, -24433], [13228, -24428]], width: 28, widths: [28, 27, 24, 20, 16], height: top, ends: [false, false] }; // prettier-ignore
const DOWN = { points: [[13228, -24428], [13206, -24424], [13010, -24424]], width: 16, height: top, ramp: 190, ends: [false, true] }; // prettier-ignore
const [west, east, north, south] = FORECOURT;
export const RAMPS = [UP, IN, OUT, DOWN];
export const BRIDGES = [
  // only what drives on it is lifted by this: its model is part of the terminal
  { points: [[(west + east) / 2, north], [(west + east) / 2, south]], width: east - west - 9, height: LEVEL, ends: [false, false], isFloor: true }, // prettier-ignore
  ...RAMPS,
];

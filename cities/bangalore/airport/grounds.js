import { CURTAIN, GLOW, HALL, METAL, PIERS } from '../../../src/engine/city/landmark-builder.js';
import { strut } from '../../../src/engine/city/landmark-parts.js';

/* Around the terminals: the control tower, covered ways to the car parks, and the lamps over the planes */

const WHITE = [0.46, 0.46, 0.45],
  CREAM = [0.42, 0.4, 0.35],
  STEEL = [0.5, 0.51, 0.52],
  INSIDE = [0.5, 0.36, 0.2],
  BRICK = [0.2, 0.098, 0.07];

/** 65 metres high, as on the map */
const makeControlTower = (b, x, z) => {
  const at = [x, 0, z];
  b.round([[4.6, 0], [3.5, 8], [3.1, 44], [4.4, 49]], at, CREAM, { sides: 20 }); // prettier-ignore
  b.round([[4.4, 49], [7.2, 52.4], [7.2, 54]], at, WHITE, { sides: 20 }); // prettier-ignore
  b.round([[6.2, 54], [7.5, 58.6]], at, [0.05, 0.1, 0.12], { sides: 20, wall: GLOW }); // prettier-ignore
  b.round([[8, 58.6], [8, 59.6], [3, 60.6], [0, 60.8]], at, WHITE, { sides: 20 }); // prettier-ignore
  b.round([[7.6, 54], [7.6, 54.9]], at, STEEL, { sides: 20 }); // prettier-ignore
  strut(b, [x, 60.6, z], [x, 66, z], 0.16, 0.06, STEEL, 5);
  strut(b, [x + 2, 60.4, z + 1], [x + 2, 63.4, z + 1], 0.1, 0.05, STEEL, 4);
  b.box([22, 6, 16], [x - 4, 0, z + 14], CREAM, { wall: CURTAIN, bay: 3, storey: 3 });
};
/** A roof over a way for walking: [west, east, north, south], and how high */
const covered = (b, [west, east, north, south], high, colour = WHITE) => {
  const [width, depth, x, z] = [east - west, south - north, (west + east) / 2, (north + south) / 2],
    isLong = width > depth,
    count = Math.max(2, Math.round(Math.max(width, depth) / 9));
  b.box([width, 0.3, depth], [x, high, z], colour, { wall: METAL });
  for (let i = 0; i < count; i++) {
    const share = (i + 0.5) / count - 0.5;
    b.box([0.3, high, 0.3], isLong ? [x + share * width, 0, z] : [x, 0, z + share * depth], STEEL);
  }
};
const COVERED = [
  [12457, 12571, -24733, -24728],
  [12445, 12567, -24720, -24715],
  [12606, 12615, -24776, -24545],
  [12452, 12620, -24547, -24533],
  [12753, 12764, -24775, -24720],
  [12725, 12753, -24768, -24762],
  [12764, 12853, -24768, -24761],
  [12725, 12753, -24751, -24745],
  [12764, 12853, -24750, -24744],
]; // prettier-ignore
/*
 * Between the two terminals: the hub for buses, taxis and the metro to come. Two decks for parking, a square with pale roofs like the cells of
 * a honeycomb, and its low houses, all where they are seen from above
 */
const HEXAGONS = [[13156, -24642], [13156, -24625], [13139, -24608], [13156, -24608], [13173, -24625], [13190, -24616], [13207, -24625]], // prettier-ignore
  PALE = [0.55, 0.54, 0.51],
  CONCRETE = [0.33, 0.32, 0.3],
  SHADE = [0.05, 0.05, 0.05];
const HOUSES = [
  [[13134, -24673], [13174, -24674], [13208, -24674], [13208, -24667], [13216, -24667], [13216, -24705], [13229, -24705], [13229, -24632], [13216, -24636], [13169, -24638], [13166, -24663], [13151, -24663], [13150, -24651], [13144, -24647], [13141, -24640], [13123, -24646], [13116, -24650], [13113, -24676]],
  [[13229, -24572], [13105, -24573], [13105, -24586], [13113, -24586], [13113, -24598], [13130, -24601], [13136, -24595], [13164, -24595], [13166, -24599], [13190, -24602], [13216, -24605], [13229, -24609]],
]; // prettier-ignore
/** The station and shopping hall that is being built to the west of it */
const HALL_OF_TRAINS = [[12890, -24628], [12940, -24628], [12940, -24641], [13000, -24641], [13000, -24644], [13041, -24644], [13041, -24647], [13085, -24647], [13085, -24628], [13094, -24628], [13094, -24582], [13084, -24582], [13084, -24571], [13006, -24571], [13006, -24576], [12981, -24576], [12981, -24589], [12890, -24589]]; // prettier-ignore

/** Open floors for cars, dark between the slabs */
const makeParkingDeck = (b, west, east, north, south) => {
  const [x, z, width, depth] = [(west + east) / 2, (north + south) / 2, east - west, south - north];
  b.box([width - 5, 7, depth - 5], [x, 0, z], SHADE, {}, false);
  for (const y of [3.1, 6.7])
    b.box([width, y > 5 ? 1.7 : 1.1, depth], [x, y, z], CONCRETE, {}, y > 5 ? [0.225, 0.218, 0.2] : false);
  for (let at = 4; at < width; at += 12)
    for (const side of [north + 0.6, south - 0.6]) b.box([0.7, 6.8, 0.7], [west + at, 0, side], CONCRETE);
  for (let at = 4; at < depth; at += 12)
    for (const side of [west + 0.6, east - 0.6]) b.box([0.7, 6.8, 0.7], [side, 0, north + at], CONCRETE);
};
const makeHub = (b) => {
  makeParkingDeck(b, 13094, 13216, -24777, -24682);
  makeParkingDeck(b, 13084, 13216, -24556, -24446);
  const top = 8.4;
  b.box([46, 0.5, 9], [13139, top + 3, -24755], PALE);
  for (const x of [13120, 13135, 13150, 13160]) b.box([0.4, 3, 0.4], [x, top, -24755], STEEL);
  for (const [x, z] of [
    [13150, -24768],
    [13189, -24768],
    [13189, -24737],
    [13189, -24706],
    [13150, -24706],
  ])
    // prettier-ignore
    b.box([6, 3, 9], [x, top, z], CONCRETE, {}, PALE);
  // roofs with panels over the parked cars
  for (const [x, north, south] of [
    ...[13120, 13129, 13138, 13147].map((x) => [x, -24519, -24468]),
    ...[13188, 13197, 13206].map((x) => [x, -24550, -24468]),
  ]) {
    b.box([4.6, 0.25, south - north], [x, top + 2.8, (north + south) / 2], PALE, {}, [0.6, 0.6, 0.59]);
    for (let z = north + 4; z < south; z += 12) b.box([0.25, 2.8, 0.25], [x, top, z], STEEL);
  }
  for (const [x, z] of [
    [13092, -24505],
    [13092, -24480],
    [13092, -24462],
    [13166, -24512],
    [13166, -24484],
    [13166, -24542],
  ])
    // prettier-ignore
    b.box([6, 3, 11], [x, top, z], CONCRETE, {}, PALE);
  for (const [x, z] of HEXAGONS) {
    b.round([[0.95, 0], [0.7, 6], [1.3, 9]], [x, 0, z], PALE, { sides: 12 }); // prettier-ignore
    b.round([[1.3, 9], [4.5, 10.6], [9.7, 11.5]], [x, 0, z], PALE, { sides: 6 }); // prettier-ignore
    b.round([[9.7, 11.5], [9.7, 12], [2.6, 12.9]], [x, 0, z], [0.6, 0.59, 0.56], { sides: 6 }); // prettier-ignore
    b.round([[2.6, 12.9], [2.6, 13.3], [0, 13.5]], [x, 0, z], [0.3, 0.29, 0.28], { sides: 12 }); // prettier-ignore
  }
  for (const outline of HOUSES) {
    b.walls(outline, 0, 5.8, INSIDE, { wall: HALL }, false);
    b.walls(outline, 5.8, 1.6, CREAM, {}, [0.31, 0.3, 0.27]);
    b.walls(outline, 0, 0.9, BRICK, {}, false);
  }
  b.walls(HALL_OF_TRAINS, 0, 7, CONCRETE, { wall: PIERS, bay: 8, storey: 7 }, false);
  b.walls(HALL_OF_TRAINS, 7, 1.4, CREAM, {}, [0.3, 0.28, 0.25]);
  for (const x of [12964, 13019]) b.vault([32, 17, 5], [x, 8.4, -24606], [0.1, 0.15, 0.18], { wall: CURTAIN });
};

/** Where masts with lamps stand, between the planes. Metres */
export const MASTS = [
  ...[12470, 12640, 12810, 12950, 13110].map((x) => [x, -25036]),
  ...[13390, 13480, 13570, 13665].map((x) => [x, -24952]),
  ...[-24790, -24690, -24600, -24520].map((z) => [13862, z]),
];
export const makeGrounds = (b) => {
  makeControlTower(b, 12190, -24687);
  for (const plan of COVERED) covered(b, plan, plan[1] - plan[0] > 100 || plan[3] - plan[2] > 100 ? 4.6 : 3.8);
  makeHub(b);
  for (const [x, z] of MASTS) {
    b.round([[0.34, 0], [0.16, 25]], [x, 0, z], STEEL, { sides: 7 }); // prettier-ignore
    b.round([[1.3, 24.6], [1.5, 25.2], [0, 25.5]], [x, 0, z], [0.45, 0.45, 0.43], { sides: 10 }); // prettier-ignore
  }
};

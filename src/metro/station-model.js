import * as THREE from 'three';
import { CONCRETE, GLASS, LINE_COLOUR, PALE, STEEL, box, floats, merge } from '../engine/geometry.js';

const LENGTH = 132, // metres
  HALF = LENGTH / 2,
  WHITE = [0.72, 0.73, 0.74],
  ALONG = [-56, -28, 0, 28, 56], // where the columns stand
  POSTS = Array.from({ length: 11 }, (_, i) => i * 12 - 60), // where the roof stands on
  GROUND = -99; // far below: such points are drawn on the ground

// a curved roof with a strip of glass every few metres
const makeRoof = () => {
  const xs = [-HALF],
    zs = [-1, -0.955, -0.72, -0.45, -0.15, 0.15, 0.45, 0.72, 0.955, 1],
    positions = [],
    colours = [];
  for (let i = 0; i < 16; i++) xs.push(xs.at(-1) + 6.6, xs.at(-1) + 6.6 + 1.65);
  const corner = (x, share) => [
    x,
    6.3 + 2.9 * Math.pow(Math.cos(share * 1.45), 0.75) + 1.5 * Math.cos((x / HALF) * 1.5) - 1.1,
    share * 11,
  ];
  for (let i = 0; i < xs.length - 1; i++)
    for (let j = 0; j < zs.length - 1; j++) {
      const [a, b] = [corner(xs[i], zs[j]), corner(xs[i], zs[j + 1])],
        [c, d] = [corner(xs[i + 1], zs[j + 1]), corner(xs[i + 1], zs[j])],
        isEdge = j == 0 || j == zs.length - 2,
        isGlass = i % 2 == 1 && !isEdge,
        colour = isGlass ? [0.1, 0.125, 0.14] : isEdge ? LINE_COLOUR : [0.63, 0.645, 0.65];
      positions.push(...a, ...b, ...c, ...a, ...c, ...d);
      for (let k = 0; k < 6; k++) colours.push(...colour, 0);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', floats(positions, 3));
  geometry.setAttribute('aColour', floats(colours, 4));
  geometry.computeVertexNormals();
  return geometry;
};

const columnDown = (x, z) => {
  const column = box(1.5, 1, 1.5, x, 0, z),
    { position } = column.attributes;
  for (let i = 0; i < position.count; i++) position.setY(i, position.getY(i) < 0 ? GROUND : -1.2);
  return column;
};
// down to the street, with glass around it. end: 1 or -1
const makeStairwell = (side, end) => [
  [box(6.6, 0.03, 1.5, end * 32.5, 1.06, side * 7.1), [0.062, 0.06, 0.056]],
  [box(6.6, 1, 0.05, end * 32.5, 1.55, side * 6.32), GLASS],
  [box(6.6, 0.07, 0.08, end * 32.5, 2.06, side * 6.32), STEEL],
  [box(0.05, 1, 1.5, end * 35.8, 1.55, side * 7.1), GLASS],
  [box(0.08, 0.07, 1.5, end * 35.8, 2.06, side * 7.1), STEEL],
  ...Array.from({ length: 6 }, (_, i) => [
    box(0.2, 0.012, 1.5, end * (29.5 + i * 0.42), 1.082, side * 7.1),
    [0.34 - i * 0.045, 0.33 - i * 0.045, 0.31 - i * 0.042],
  ]),
];
const makePlatform = (side) => {
  const parts = [
    [box(LENGTH, 1.05, 4.9, 0, 0.52, side * 6.05), [0.4, 0.392, 0.37], 0.08],
    [box(LENGTH, 0.05, 0.16, 0, 1.05, side * 3.68), [0.8, 0.8, 0.78]],
    [box(LENGTH, 0.05, 0.42, 0, 1.06, side * 4.35), [0.5, 0.38, 0.07]],
    [box(LENGTH, 1.25, 0.16, 0, 1.7, side * 8.45), [0.6, 0.61, 0.6]],
    [box(LENGTH, 0.4, 0.2, 0, 2.35, side * 8.45), LINE_COLOUR, 0.25],
    ...makeStairwell(side, -1),
    ...makeStairwell(side, 1),
  ];
  for (const x of [-50, -18, -6, 6, 18, 50])
    parts.push([box(2.4, 0.07, 0.5, x, 1.52, side * 8.05), STEEL], [box(2.2, 0.42, 0.08, x, 1.28, side * 8.05), STEEL]); // benches
  for (const x of POSTS) parts.push([box(0.34, 5.2, 0.34, x, 3.4, side * 8.45), WHITE]);
  for (const x of ALONG) parts.push([columnDown(x, side * 6.1), CONCRETE]);
  return parts;
};

const makeRoofFrame = (side) => [
  [box(LENGTH, 0.35, 0.3, 0, 5.55, side * 8.5), STEEL],
  [box(100, 0.12, 0.5, 0, 4.9, side * 5.8), [1, 0.95, 0.85], 1], // lamps
  ...POSTS.map((x) => [box(0.26, 0.26, 5.2, x, 5.6, side * 6), WHITE]),
];

/** A station on a viaduct: two platforms, the hall below them and the roof */
export const makeStation = () => {
  const body = merge([
      ...makePlatform(-1),
      ...makePlatform(1),
      ...ALONG.map((x) => [box(1.7, 1.3, 14.4, x, -2, 0), CONCRETE]),
      [box(LENGTH, 0.8, 17.1, 0, -0.75, 0), CONCRETE],
      [box(74, 3.9, 18.2, 0, -3.5, 0), [0.62, 0.59, 0.53]],
      [box(70, 1.7, 18.5, 0, -3.55, 0), GLASS],
      [box(74.3, 0.45, 18.6, 0, -1.72, 0), LINE_COLOUR, 0.2],
    ]),
    roof = [merge([...makeRoofFrame(-1), ...makeRoofFrame(1)]), makeRoof()],
    geometry = new THREE.BufferGeometry();
  for (const [name, { itemSize }] of Object.entries(body.attributes)) {
    const numbers = [body, ...roof].flatMap(({ attributes }) => [...attributes[name].array]);
    geometry.setAttribute(name, floats(numbers, itemSize));
  }
  const isRoof = (_, i) => (i < body.attributes.position.count ? 0 : 1);
  geometry.setAttribute('aRoof', floats(Array.from({ length: geometry.attributes.position.count }, isRoof), 1));
  return geometry;
};

/** A small canopy on the street */
export const makeEntrance = () =>
  merge([
    [box(8, 0.25, 4.4, 0, 3.5, 0), [0.66, 0.67, 0.68]],
    [box(8.1, 0.55, 4.5, 0, 3.1, 0), LINE_COLOUR, 0.3],
    [box(7.4, 2.8, 0.1, 0, 1.45, 2), GLASS],
    [box(7.4, 2.8, 0.1, 0, 1.45, -2), GLASS],
    [box(0.1, 2.8, 4, -3.7, 1.45, 0), GLASS],
    [box(8, 0.2, 4.4, 0, 0.1, 0), CONCRETE],
  ]);
/** Lift and stairs up to a bridge */
export const makeTower = () =>
  merge([
    [box(5.4, 8.6, 5, 0, 4.3, 0), [0.56, 0.55, 0.52]],
    [box(5.5, 7, 3, 0, 4.4, 0), GLASS],
    [box(5.9, 0.4, 5.5, 0, 8.7, 0), LINE_COLOUR, 0.25],
  ]);
/** One metre of a covered bridge, to be stretched */
export const makeBridge = () =>
  merge([
    [box(1, 0.35, 3.4, 0, 0, 0), CONCRETE],
    [box(1, 0.25, 3.6, 0, 2.9, 0), [0.62, 0.63, 0.64]],
    [box(1, 1.1, 0.12, 0, 0.65, 1.65), PALE],
    [box(1, 1.1, 0.12, 0, 0.65, -1.65), PALE],
    [box(1, 1.5, 0.08, 0, 1.95, 1.62), GLASS],
    [box(1, 1.5, 0.08, 0, 1.95, -1.62), GLASS],
  ]);
export const makePost = () => merge([[box(0.8, 1, 0.8, 0, 0.5, 0), CONCRETE]]);
/** What closes the gap between two stations that share a platform */
export const makeSlab = (width) => merge([[box(width, 1.05, LENGTH, 0, 0.52, 0), PALE]]);

import * as THREE from 'three';
import { STEEL, box, floats, merge } from '../../../src/engine/geometry.js';

const X = 725,
  Z = -348,
  SIDES = 44,
  STONE = [0.6, 0.585, 0.54],
  INSIDE = 98, // metres from the middle to the back of the stands
  OUTSIDE = 103.4,
  SEATS = [
    [0.5, 0.12, 0.1],
    [0.12, 0.22, 0.42],
  ],
  AISLE = [0.45, 0.44, 0.42];
// rings around it: from which height to which one, radius, colour
const RINGS = [
  [0, 17, 100, [0.085, 0.083, 0.08]],
  [0, 1, OUTSIDE, [0.44, 0.43, 0.4]],
  [5, 6.1, OUTSIDE, STONE],
  [10.2, 11.3, OUTSIDE, STONE],
  [15.4, 17.6, OUTSIDE, [0.64, 0.62, 0.57]],
  [2, 2.12, 103.3, STEEL],
  [7.1, 7.22, 103.3, STEEL],
  [12.3, 12.42, 103.3, STEEL],
];

const angleOf = (i, count) => (i / count) * 2 * Math.PI;
const makeStands = () => {
  const positions = [],
    colours = [];
  // a piece between two radii and heights
  const addPiece = (i, [radius, y], [toRadius, toY], colour) => {
    const point = (n, r, height) => [X + Math.cos(angleOf(n, SIDES)) * r * 1.02, height, Z + Math.sin(angleOf(n, SIDES)) * r],
      [a, b, c, d] = [point(i, radius, y), point(i + 1, radius, y), point(i + 1, toRadius, toY), point(i, toRadius, toY)];
    positions.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let n = 0; n < 6; n++) colours.push(...colour, 0);
  };
  for (let i = 0; i < SIDES; i++) {
    addPiece(i, [70, 2], [INSIDE, 17], i % 11 == 0 ? AISLE : SEATS[Math.floor(i / 11) % 2]);
    for (const [from, to, radius, colour] of RINGS) addPiece(i, [radius, from], [radius, to], colour);
    for (const y of [6.1, 11.3, 17.6]) addPiece(i, [INSIDE, y], [OUTSIDE, y], [0.4, 0.39, 0.365]);
    for (const y of [5, 10.2, 15.4]) addPiece(i, [INSIDE, y], [OUTSIDE, y], [0.3, 0.29, 0.27]);
    if (i < 24) addPiece(i, [80, 21], [105, 24], [0.74, 0.75, 0.75]); // the roof over half of it
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', floats(positions, 3));
  geometry.computeVertexNormals();
  geometry.setAttribute('aColour', floats(colours, 4));
  return geometry;
};
const makeRest = () => {
  const around = (geometry, i, count) => geometry.rotateY(-angleOf(i, count)).translate(X, 0, Z),
    pillars = Array.from({ length: 88 }, (_, i) => [around(box(5.4, 17.4, 0.8, 102, 8.7, 0), i, 88), [0.62, 0.6, 0.555]]),
    masts = Array.from({ length: 22 }, (_, i) => [around(box(0.5, 6.6, 0.4, 100.5, 20.4, 0), i, 22), STEEL]);
  const floodlights = Array.from({ length: 5 }, (_, i) => {
    const angle = angleOf(i, 5) + 0.5,
      [x, z] = [X + Math.cos(angle) * 109, Z + Math.sin(angle) * 109];
    return [
      [box(0.9, 46, 0.9, x, 23, z), STEEL],
      [box(7, 5, 7, x, 48, z), [0.9, 0.9, 0.85], 0.7],
    ];
  }).flat();
  return merge([
    ...pillars,
    ...masts,
    ...floodlights,
    [new THREE.CircleGeometry(70, 40).rotateX(-Math.PI / 2).translate(X, 0.3, Z), [0.085, 0.17, 0.045]],
    [box(3.2, 0.1, 21, X, 0.36, Z), [0.38, 0.31, 0.2]],
  ]);
};
/** The Chinnaswamy cricket stadium: sloping stands, a green field, floodlights */
export const makeStadium = () => [makeStands(), makeRest()];

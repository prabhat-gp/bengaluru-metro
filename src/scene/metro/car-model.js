import * as THREE from 'three';
import { box, floats } from '../geometry.js';

const FLOOR = 0.3,
  // across a car, [z, y] from the floor on one side over the roof to the floor on the other
  PROFILE = [
    [-1.36, FLOOR],
    [-1.46, 0.62],
    [-1.46, 2.95],
    [-1.34, 3.38],
    [-0.9, 3.7],
    [0, 3.8],
    [0.9, 3.7],
    [1.34, 3.38],
    [1.46, 2.95],
    [1.46, 0.62],
    [1.36, FLOOR],
  ],
  // along a car: at x metres from its middle, how high and how wide it is
  PLAIN = [
    { x: -10.45, high: 1, wide: 1 },
    { x: 10.45, high: 1, wide: 1 },
  ],
  WITH_CAB = [
    { x: -10.45, high: 1, wide: 1 },
    { x: 8.2, high: 1, wide: 1 },
    { x: 9.3, high: 0.975, wide: 0.975 },
    { x: 10.15, high: 0.87, wide: 0.9 },
    { x: 10.55, high: 0.74, wide: 0.8 },
  ],
  DARK = [0.125, 0.058]; // a dark place in the picture, for what is under the floor and between the cars

const pointAt = ([z, y], { x, high, wide }) => [x, FLOOR + (y - FLOOR) * high, z * wide];
// Where a point is in the picture of the train (see textures/train.js): the side is its upper half, the roof its lower one
const pictureAt = ([z, y], x, isSide, isNose) => {
  const along = (x + 10.45) / 21,
    up = (y - FLOOR) / 2.65;
  if (isSide) return isNose ? [0.985, 0.5 + up * 0.5] : [along, Math.min(0.998, 0.502 + up * 0.496)];
  return isNose ? [0.26, 0.02] : [0.25 + along * 0.75, ((z + 1.46) / 2.92) * 0.496];
};

/** One car of a train, 21 m long, looking along x */
export const makeCar = (hasCab) => {
  const sections = hasCab ? WITH_CAB : PLAIN,
    positions = [],
    normals = [],
    pictures = [],
    indices = [];

  PROFILE.slice(1).forEach((to, j) => {
    const from = PROFILE[j],
      length = Math.hypot(to[0] - from[0], to[1] - from[1]),
      first = positions.length / 3,
      isSide = j < 2 || j > 7;
    sections.forEach((section, i) => {
      const isNose = hasCab && i > 1;
      for (const corner of [from, to]) {
        positions.push(...pointAt(corner, section));
        normals.push(isNose ? 0.55 : 0, (to[0] - from[0]) / length, -(to[1] - from[1]) / length);
        pictures.push(...pictureAt(corner, section.x, isSide, isNose));
      }
      const next = first + i * 2;
      if (i) indices.push(next - 2, next - 1, next, next, next - 1, next + 1);
    });
  });
  for (const section of [sections[0], sections.at(-1)]) {
    const isFront = section.x > 0,
      first = positions.length / 3;
    for (const corner of PROFILE) {
      positions.push(...pointAt(corner, section));
      normals.push(isFront ? 1 : -1, 0, 0);
      const [z, y] = corner;
      pictures.push(...(hasCab && isFront ? [0.125 + (z / 2.92) * 0.25, ((y - FLOOR) / 3.5) * 0.5] : [0.16, 0.035]));
    }
    for (let i = 1; i < PROFILE.length - 1; i++) indices.push(first, first + i, first + i + 1);
  }
  const addBox = (...sizeAndPlace) => {
    const { attributes, index } = box(...sizeAndPlace),
      first = positions.length / 3;
    positions.push(...attributes.position.array);
    normals.push(...attributes.normal.array);
    for (let i = 0; i < attributes.position.count; i++) pictures.push(...DARK);
    for (const i of index.array) indices.push(first + i);
  };
  addBox(17, 0.42, 2.3, 0, 0.1, 0);
  for (const x of [-6.8, 6.8]) addBox(3.4, 0.55, 2.1, x, -0.12, 0); // wheels
  addBox(1.1, 2.3, 1.7, hasCab ? -10.9 : 10.9, 1.7, 0); // the way to the next car

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', floats(positions, 3));
  geometry.setAttribute('normal', floats(normals, 3));
  geometry.setAttribute('uv', floats(pictures, 2));
  geometry.setIndex(indices);
  return geometry;
};

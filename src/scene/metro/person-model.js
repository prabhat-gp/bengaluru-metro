import * as THREE from 'three';

// Parts that move or are left out by themselves (see person.vert.glsl). Of a leg and an arm there are two
const BODY = 0,
  LEG = 1,
  ARM = 3,
  SKIRT = 5,
  BACKPACK = 6,
  PLAIT = 7;
// which colour of the person a point has
const TOP = 0,
  TROUSERS = 1,
  SKIN = 2,
  HAIR = 3,
  SHOE = 4;

// Rings of a tube from below: [height, half depth, half width, middle forward, middle to the side]
const TRUNK = [
    [0.84, 0.105, 0.165],
    [1.06, 0.1, 0.15],
    [1.3, 0.12, 0.198],
    [1.4, 0.095, 0.165],
    [1.45, 0.055, 0.07],
  ],
  HEAD = [
    [1.42, 0.046, 0.046],
    [1.49, 0.05, 0.047, 0.012],
    [1.535, 0.082, 0.066, 0.016],
    [1.6, 0.096, 0.076, 0.01],
    [1.67, 0.088, 0.072, 0.002],
    [1.71, 0.05, 0.045],
  ],
  HAIR_ON_HEAD = [
    [1.52, 0.03, 0.05, -0.062],
    [1.58, 0.068, 0.083, -0.038],
    [1.65, 0.096, 0.086, -0.012],
    [1.71, 0.08, 0.072, -0.006],
    [1.74, 0.034, 0.03, -0.006],
  ],
  // the long part of a kurta, or a saree
  FROM_WAIST_DOWN = [
    [0.05, 0.19, 0.205],
    [0.5, 0.165, 0.19],
    [0.88, 0.135, 0.18],
    [1.0, 0.108, 0.158],
  ],
  BACKPACK_SHAPE = [
    [1.0, 0.055, 0.12, -0.155],
    [1.05, 0.075, 0.15, -0.165],
    [1.34, 0.07, 0.145, -0.155],
    [1.4, 0.04, 0.11, -0.13],
  ],
  PLAIT_SHAPE = [
    [1.12, 0.016, 0.02, -0.125],
    [1.34, 0.03, 0.034, -0.125],
    [1.54, 0.036, 0.05, -0.085],
  ];
const legShape = (z) => [
    [0.08, 0.05, 0.047, -0.01, z],
    [0.47, 0.066, 0.062, 0.008, z],
    [0.9, 0.094, 0.088, 0, z],
  ],
  shoeShape = (z) => [
    [0, 0.128, 0.046, 0.05, z],
    [0.05, 0.12, 0.044, 0.045, z],
    [0.095, 0.052, 0.04, -0.01, z],
  ],
  armShape = (side) => [
    [0.76, 0.03, 0.026, 0.02, side * 0.25],
    [0.86, 0.036, 0.03, 0.015, side * 0.248],
    [1.12, 0.043, 0.04, 0, side * 0.238],
    [1.121, 0.05, 0.047, 0, side * 0.238],
    [1.36, 0.055, 0.05, 0, side * 0.206],
    [1.42, 0.034, 0.03, 0, side * 0.178],
  ],
  ARM_COLOURS = [SKIN, SKIN, SKIN, TOP, TOP, TOP];

/** One figure, 1.7 m tall, looking along x */
export const makePerson = () => {
  const positions = [],
    normals = [],
    parts = [],
    indices = [];
  // colours: one, or one for each ring
  const addTube = (rings, corners, part, colours) => {
    const first = positions.length / 3,
      colourOf = (ring) => (Array.isArray(colours) ? colours[ring] : colours);
    rings.forEach(([y, deep, wide, forward = 0, aside = 0], i) => {
      const below = rings[Math.max(0, i - 1)],
        above = rings[Math.min(rings.length - 1, i + 1)],
        slope = -(above[1] + above[2] - below[1] - below[2]) / 2 / (above[0] - below[0] || 1),
        steep = Math.hypot(1, slope);
      for (let j = 0; j < corners; j++) {
        const angle = (j / corners) * 2 * Math.PI,
          [x, z] = [Math.cos(angle), Math.sin(angle)],
          length = Math.hypot(x / deep, z / wide) || 1;
        positions.push(forward + x * deep, y, aside + z * wide);
        normals.push(x / deep / length / steep, slope / steep, z / wide / length / steep);
        parts.push(part, colourOf(i));
      }
      if (!i) return;
      for (let j = 0; j < corners; j++) {
        const next = (j + 1) % corners,
          under = first + (i - 1) * corners,
          over = first + i * corners;
        indices.push(under + j, over + j, under + next, under + next, over + j, over + next);
      }
    });
    for (const i of [0, rings.length - 1]) {
      const [y, , , forward = 0, aside = 0] = rings[i],
        middle = positions.length / 3,
        ring = first + i * corners;
      positions.push(forward, y, aside);
      normals.push(0, i ? 1 : -1, 0);
      parts.push(part, colourOf(i));
      for (let j = 0; j < corners; j++) {
        const [a, b] = [ring + j, ring + ((j + 1) % corners)];
        indices.push(middle, ...(i ? [b, a] : [a, b]));
      }
    }
  };

  for (const [side, second] of [
    [-1, 0],
    [1, 1],
  ]) {
    const z = side * 0.088;
    addTube(legShape(z), 6, LEG + second, TROUSERS);
    addTube(shoeShape(z), 6, LEG + second, SHOE);
    addTube(armShape(side), 5, ARM + second, ARM_COLOURS);
  }
  addTube(TRUNK, 8, BODY, TOP);
  addTube(HEAD, 7, BODY, SKIN);
  addTube(HAIR_ON_HEAD, 7, BODY, HAIR);
  addTube(FROM_WAIST_DOWN, 9, SKIRT, TOP);
  addTube(BACKPACK_SHAPE, 6, BACKPACK, HAIR);
  addTube(PLAIT_SHAPE, 5, PLAIT, HAIR);

  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('aPart', new THREE.Float32BufferAttribute(parts, 2));
  geometry.setIndex(indices);
  return geometry;
};

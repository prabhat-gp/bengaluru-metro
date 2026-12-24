import * as THREE from 'three';
import { GLASS, box, merge } from '../../geometry.js';
import { VIDHANA_SOUDHA } from './places.js';

const GRANITE = [0.6, 0.57, 0.51],
  DARK_GRANITE = [0.48, 0.455, 0.41],
  BRASS = [0.62, 0.45, 0.1];

// y: of its foot
const block = (width, height, depth, x, y, z, colour = GRANITE) => [box(width, height, depth, x, y + height / 2, z), colour];
const dome = (radius, x, y, z) => [
  [new THREE.CylinderGeometry(radius * 0.92, radius, radius * 0.9, 16).translate(x, y + radius * 0.45, z), DARK_GRANITE],
  [
    new THREE.SphereGeometry(radius, 18, 9, 0, 2 * Math.PI, 0, Math.PI / 2).scale(1, 1.12, 1).translate(x, y + radius * 0.9, z),
    GRANITE,
  ],
  [new THREE.ConeGeometry(radius * 0.13, radius * 0.9, 6).translate(x, y + radius * 2.3, z), BRASS],
];
const range = (from, to, step) => Array.from({ length: Math.floor((to - from) / step + 1.001) }, (_, i) => from + i * step);

/** The seat of the state government: long granite wings, a porch with columns and the big dome */
export const makeVidhanaSoudha = () => {
  const windows = [-62.3, 60.3].flatMap((z) =>
      range(-92, 92, 8).flatMap((x) => [2.5, 8.5, 14.5].map((y) => block(4.2, 3.8, 0.3, x, y, z, GLASS))),
    ),
    corners = [-50, 48].flatMap((z) => [-98, 98].flatMap((x) => [block(27, 25, 27, x, 0, z), ...dome(7, x, 25, z)])),
    columns = range(-26, 26, 4.7).map((x) => [new THREE.CylinderGeometry(1.15, 1.25, 21, 9).translate(x, 13, 70), GRANITE]);
  return merge([
    ...[-50, 48].map((z) => block(206, 21, 24, 0, 0, z)),
    ...[-98, 98].map((x) => block(24, 21, 110, x, 0, 0)),
    block(54, 25, 112, 0, 0, 0),
    ...windows,
    ...corners,
    block(58, 4, 118, 0, 25, 0, DARK_GRANITE),
    block(30, 9, 30, 0, 29, 34),
    ...dome(12, 0, 38, 34),
    block(60, 3, 14, 0, 25, 66),
    block(66, 2.4, 22, 0, 0, 74, DARK_GRANITE),
    ...columns,
    block(60, 4, 4, 0, 22, 70),
  ])
    .rotateY(-VIDHANA_SOUDHA.angle)
    .translate(VIDHANA_SOUDHA.x, 0, VIDHANA_SOUDHA.z);
};

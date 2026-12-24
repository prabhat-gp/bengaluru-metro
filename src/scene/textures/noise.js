import * as THREE from 'three';
import { seededRandom, smooth } from '../math.js';
import { prepare } from './canvas.js';

const SIZE = 256;

// smooth random hills on a square with so many of them along each side, which fits to itself at the edges
const makeHills = (count, random) => {
  const heights = Float32Array.from({ length: count * count }, random),
    at = (i, j) => heights[(j % count) * count + (i % count)];
  return (x, y) => {
    const [px, py] = [(x * count) / SIZE, (y * count) / SIZE],
      [i, j] = [Math.floor(px), Math.floor(py)],
      [u, v] = [smooth(px - i), smooth(py - j)],
      top = at(i, j) + (at(i + 1, j) - at(i, j)) * u,
      bottom = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * u;
    return top * (1 - v) + bottom * v;
  };
};
/** Four kinds of noise in one small picture, which saves costly maths for every pixel: large hills, hills of all sizes, small ones, grain */
export const paintNoise = () => {
  const random = seededRandom(7),
    [h8, h16, h32, h64, h128] = [8, 16, 32, 64, 128].map((count) => makeHills(count, random)),
    pixels = new Uint8Array(SIZE * SIZE * 4);
  let at = 0;
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const all = h8(x, y) * 0.34 + h16(x, y) * 0.27 + h32(x, y) * 0.18 + h64(x, y) * 0.13 + h128(x, y) * 0.08;
      pixels[at++] = h32(x, y) * 255;
      pixels[at++] = all * 255;
      pixels[at++] = h64(x, y) * 255;
      pixels[at++] = random() * 255;
    }
  return prepare(new THREE.DataTexture(pixels, SIZE, SIZE, THREE.RGBAFormat));
};

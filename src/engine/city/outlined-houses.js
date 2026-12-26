import * as THREE from 'three';
import { SQUARE } from './city-format.js';

const PARAPET = 9, // decimetres
  WINDOW = 33,
  SHORTEST = 24, // a wall shorter than this has no window
  UP = [0, 127, 0, 0];

const random = (n) => {
  const value = Math.sin(n * 12.9898) * 43758.5453;
  return Math.floor((value - Math.floor(value)) * 65535);
};

/** Walls and roofs of the houses of a square that have an outline, in one geometry. houses: see readOutlined in city-format.js */
export function buildOutlined(houses) {
  const corners = houses.reduce((sum, { points }) => sum + points.length / 2, 0),
    count = corners * 5, // four for each wall, one for the roof
    places = new Int16Array(count * 4),
    normals = new Int8Array(count * 4),
    looks = new Uint16Array(count * 4),
    indices = [];
  let at = 0;
  const add = (x, y, z, along, normal, look) => {
    places.set([x, y, z, along], at * 4);
    normals.set(normal, at * 4);
    looks.set(look, at * 4);
    return at++;
  };
  for (const { x, z, height, points } of houses) {
    const total = points.length / 2,
      outline = [],
      top = Math.round(height * 10);
    for (let n = 0; n < total; n++) outline.push(new THREE.Vector2(x * 10 + points[n * 2], z * 10 + points[n * 2 + 1]));
    const area = Math.min(65535, Math.abs(THREE.ShapeUtils.area(outline)) / 100),
      look = [random(x * 3.1 + z * 0.7), random(z * 2.3 - x * 1.9), area, top];
    let windows = 0;
    outline.forEach((from, n) => {
      const to = outline[(n + 1) % total],
        [dx, dz] = [to.x - from.x, to.y - from.y],
        length = Math.hypot(dx, dz) || 1,
        normal = [(-dz / length) * 127, 0, (dx / length) * 127, 0],
        across = length < SHORTEST ? 10 : Math.max(1, Math.round(length / WINDOW)) * 100,
        first = add(from.x, 0, from.y, windows, normal, look);
      add(to.x, 0, to.y, windows + across, normal, look);
      add(to.x, top, to.y, windows + across, normal, look);
      add(from.x, top, from.y, windows, normal, look);
      indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
      windows = length < SHORTEST ? windows : (windows + across) % 6400;
    });
    const first = at;
    for (const { x: cornerX, y: cornerZ } of outline) add(cornerX, top - PARAPET, cornerZ, 0, UP, look);
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(outline, [])) indices.push(first + a, first + c, first + b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('aCorner', new THREE.BufferAttribute(places, 4));
  geometry.setAttribute('position', geometry.attributes.aCorner); // three.js wants one of this name
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 4, true));
  geometry.setAttribute('aHouse', new THREE.BufferAttribute(looks, 4));
  geometry.setIndex(count > 65535 ? new THREE.Uint32BufferAttribute(indices, 1) : new THREE.Uint16BufferAttribute(indices, 1));
  return geometry;
}
export const placeSquare = (mesh, { i, j }) => {
  mesh.position.set(i * SQUARE, 0, j * SQUARE);
  mesh.updateMatrix();
  mesh.updateMatrixWorld(true);
};

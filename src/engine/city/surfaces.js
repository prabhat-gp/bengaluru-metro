import * as THREE from 'three';
import { floats } from '../geometry.js';
import { groundColours } from './look.js';
import { readMap } from './map-format.js';
import flatVertex from '../shaders/flat.vert.glsl?raw';
import water from '../shaders/water.frag.glsl?raw';
import surfaceVertex from '../shaders/surface.vert.glsl?raw';
import atYourFeet from '../shaders/feet.glsl?raw';
import surfaceFragment from '../shaders/surface.frag.glsl?raw';
import pathVertex from '../shaders/path.vert.glsl?raw';
import pathFragment from '../shaders/path.frag.glsl?raw';

const waterFragment = groundColours + water;
// numbered as in surface.frag.glsl
const SURFACES = ['asphalt', 'paving', 'lawn', 'flowers', 'sand', 'track', 'bays', 'earth'],
  // and in path.frag.glsl: half the width in metres
  PATHS = { path: [0, 1.5], steps: [1, 1.6], kerb: [2, 0.22], rail: [3, 1.35] },
  PATH_STEP = 0.25,
  SEEN_FROM = 3200; // metres

const outlineOf = (points) => points.map(([x, z]) => new THREE.Vector2(x, z));
const fill = (areas) => {
  const [positions, kinds, indices] = [[], [], []];
  for (const { kind, points } of areas) {
    const first = positions.length / 3;
    for (const [x, z] of points) {
      positions.push(x, 0, z);
      kinds.push(SURFACES.indexOf(kind));
    }
    for (const corners of THREE.ShapeUtils.triangulateShape(outlineOf(points), []))
      indices.push(...corners.map((i) => first + i));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', floats(positions, 3));
  geometry.setAttribute('aKind', floats(kinds, 1));
  geometry.setIndex(indices);
  return geometry;
};
const drawStrips = (lines) => {
  const [positions, looks, indices] = [[], [], []];
  for (const { kind, points } of lines) {
    const [number, halfWidth] = PATHS[kind];
    let along = 0;
    points.forEach(([x, z], i) => {
      const before = points[Math.max(0, i - 1)],
        after = points[Math.min(points.length - 1, i + 1)],
        [dx, dz] = [after[0] - before[0], after[1] - before[1]],
        length = Math.hypot(dx, dz) || 1;
      if (i) along += Math.hypot(x - points[i - 1][0], z - points[i - 1][1]);
      for (const side of [-halfWidth, halfWidth]) {
        positions.push(x - (dz / length) * side, z + (dx / length) * side);
        looks.push(side, along, halfWidth, number);
      }
      const next = positions.length / 2 - 2;
      if (i) indices.push(next - 2, next - 1, next, next - 1, next + 1, next);
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', floats(positions, 2));
  geometry.setAttribute('aPath', floats(looks, 4));
  geometry.setIndex(indices);
  return geometry;
};

/**
 * What is painted on the open ground: squares, lawns, flower beds, ponds, and the paths of the parks.
 * areas: { kind: one of SURFACES or 'water', points: [x, z], hasKerb }
 */
export function makeSurfaces({ data, camera, makeMaterial, addMesh, onGround }, areas) {
  const paths = readMap(data.paths, PATH_STEP).map(({ kind, points }) => ({ kind: kind ? 'steps' : 'path', points })),
    kerbs = areas.filter(({ hasKerb }) => hasKerb).map(({ points }) => ({ kind: 'kerb', points: [...points, points[0]] })),
    isWater = ({ kind }) => kind == 'water',
    meshes = [];
  const add = (geometry, vertexShader, fragmentShader, order) =>
    meshes.push(addMesh(geometry, makeMaterial(vertexShader, fragmentShader, onGround), order));
  add(fill(areas.filter((area) => !isWater(area))), surfaceVertex, atYourFeet + surfaceFragment, 2.2);
  add(fill(areas.filter(isWater)), flatVertex, waterFragment, 2.3);
  add(drawStrips([...paths, ...kerbs]), pathVertex, pathFragment, 2.4);
  return {
    draw() {
      for (const mesh of meshes) mesh.visible = camera.position.y < SEEN_FROM;
    },
  };
}

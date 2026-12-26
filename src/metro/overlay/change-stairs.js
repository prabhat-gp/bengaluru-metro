import * as THREE from 'three';
import { floats } from '../../engine/geometry.js';
import vertex from '../shaders/change-stairs.vert.glsl?raw';
import fragment from '../shaders/change-stairs.frag.glsl?raw';

const RISE = 0.3, // metres a step
  HALF_WIDTH = 2.7,
  TREAD = [0.62, 0.61, 0.58],
  RISER = [0.2, 0.2, 0.21],
  SIDE = [0.13, 0.15, 0.17],
  ORDER = 58; // below the arrows

/** The stairs of a change, from [x, z, height] to [x, z, height] */
const makeGeometry = (from, to) => {
  const [low, high] = from[2] < to[2] ? [from, to] : [to, from],
    [dx, dz] = [high[0] - low[0], high[1] - low[1]],
    length = Math.hypot(dx, dz) || 1,
    [alongX, alongZ] = [dx / length, dz / length],
    steps = Math.max(2, Math.round((high[2] - low[2]) / RISE)),
    [run, rise] = [length / steps, (high[2] - low[2]) / steps],
    positions = [],
    normals = [],
    colours = [];
  const point = (along, aside, up) => [
    low[0] + alongX * along - alongZ * aside,
    low[2] + up,
    low[1] + alongZ * along + alongX * aside,
  ];
  const addFace = (corners, normal, colour) => {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      positions.push(...corners[i]);
      normals.push(...normal);
      colours.push(...colour);
    }
  };
  const across = (along, up) => [point(along, -HALF_WIDTH, up), point(along, HALF_WIDTH, up)];
  for (let i = 0; i < steps; i++) {
    const [foot, edge, back] = [
      across(i * run, i * rise),
      across(i * run, (i + 1) * rise),
      across((i + 1) * run, (i + 1) * rise),
    ];
    addFace([...foot, edge[1], edge[0]], [-alongX, 0, -alongZ], RISER);
    addFace([...edge, back[1], back[0]], [0, 1, 0], TREAD);
  }
  for (const aside of [-HALF_WIDTH, HALF_WIDTH]) {
    const height = high[2] - low[2],
      corners = [
        point(0, aside, -0.4),
        point(length, aside, height - 0.4),
        point(length, aside, height + 0.9),
        point(0, aside, 0.9),
      ];
    addFace(corners, [-alongZ, 0, alongX], SIDE);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', floats(positions, 3));
  geometry.setAttribute('normal', floats(normals, 3));
  geometry.setAttribute('aColour', floats(colours, 3));
  return geometry;
};

export function makeChangeStairs({ makeMaterial, addMesh, groundPaint }) {
  const empty = new THREE.BufferGeometry();
  empty.setAttribute('position', floats([], 3));
  // faint where something hides them, in front of everything where they are in the open
  const meshes = [
    [{ ...groundPaint }, 0.6],
    [{ side: THREE.DoubleSide }, 1],
  ].map(([options, opacity], i) => {
    const mesh = addMesh(empty, makeMaterial(vertex, fragment, options, { uOpacity: { value: opacity } }), ORDER + i * 0.1);
    mesh.layers.enable(1);
    mesh.visible = false;
    return mesh;
  });
  /** ends: where the stairs begin and end, or nothing to take them away */
  return (ends) => {
    const geometry = ends ? makeGeometry(...ends) : empty;
    if (meshes[0].geometry != empty) meshes[0].geometry.dispose();
    for (const mesh of meshes) {
      mesh.geometry = geometry;
      geometry.boundingSphere ||= new THREE.Sphere();
      mesh.visible = Boolean(ends);
    }
  };
}

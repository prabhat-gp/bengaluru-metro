import * as THREE from 'three';
import { floats } from '../engine/geometry.js';

/**
 * What runs along a line is made of pieces of 10 m: one cross-section is drawn many times, bent to follow the track.
 * profile: [z0, y0, z1, y1, colour, kind] for each surface, with the points going round so that they face outwards (or inwards, in a tunnel).
 */
export const makeSection = (profile) => {
  const positions = [],
    normals = [],
    colours = [],
    indices = [];
  for (const [z0, y0, z1, y1, colour, kind = 0] of profile) {
    const length = Math.hypot(z1 - z0, y1 - y0) || 1,
      first = positions.length / 3;
    for (const x of [0, 1])
      for (const [z, y] of [
        [z0, y0],
        [z1, y1],
      ]) {
        positions.push(x, y, z);
        normals.push(0, (z1 - z0) / length, -(y1 - y0) / length);
        colours.push(...colour, kind);
      }
    indices.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
  }
  return { position: floats(positions, 3), normal: floats(normals, 3), aColour: floats(colours, 4), indices };
};
/** A flat strip, this wide to either side */
export const makeStrip = (width) => ({
  position: floats([0, 0, -width, 0, 0, width, 1, 0, -width, 1, 0, width], 3),
  indices: [0, 1, 2, 1, 3, 2],
});

/** The direction of a track at a point: [x, z] */
export const directionAt = ({ points }, i) => {
  const before = points[Math.max(0, i - 1)],
    after = points[Math.min(points.length - 1, i + 1)],
    length = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1;
  return [(after[0] - before[0]) / length, (after[1] - before[1]) / length];
};
/** Numbers for each of the pieces from one index of a track to another */
export const perPiece = (from, to, size, numbersOf) => {
  const numbers = Array.from({ length: to - from }, (_, n) => numbersOf(from + n));
  return new THREE.InstancedBufferAttribute(Float32Array.from(numbers.flat()), size);
};
/** Where pieces begin and end. height: instead of that of the track */
export const bendAlong = (track, from, to, height) => {
  const { points, heights } = track,
    placeOf = (i) => [points[i][0], height ?? heights[i], points[i][1]];
  return {
    aStart: perPiece(from, to, 3, placeOf),
    aEnd: perPiece(from, to, 3, (i) => placeOf(i + 1)),
    aDirections: perPiece(from, to, 4, (i) => [...directionAt(track, i), ...directionAt(track, i + 1)]),
  };
};
/** Stretches of a track [from, to] where a test holds, none longer than so many pieces */
export const findStretches = ({ points }, test, longest = Infinity) => {
  const result = [];
  let start = -1;
  for (let i = 0; i < points.length; i++) {
    const holds = i < points.length - 1 && test(i);
    if (holds && start < 0) start = i;
    if (start >= 0 && (!holds || i - start >= longest)) {
      result.push([start, i]);
      start = holds ? i : -1;
    }
  }
  return result;
};

export const makeSectionMesh = ({ addMesh }, { indices, ...section }, pieces, material, order, layer) => {
  const geometry = new THREE.InstancedBufferGeometry();
  for (const [name, attribute] of Object.entries({ ...section, ...pieces })) geometry.setAttribute(name, attribute);
  geometry.setIndex(indices);
  geometry.instanceCount = pieces.aStart.count;
  const mesh = addMesh(geometry, material, order, layer);
  mesh.visible = false;
  return mesh;
};

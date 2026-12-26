import * as THREE from 'three';
import { LINE_COLOUR, CONCRETE, PALE, STEEL, box, merge } from '../engine/geometry.js';
import { MOUTH, OPENING, ORDER } from '../engine/measures.js';
import { bendAlong, findStretches, makeSection, makeSectionMesh, makeStrip } from './pieces.js';
import openingVertex from './shaders/opening.vert.glsl?raw';
import emptyFragment from '../engine/shaders/empty.frag.glsl?raw';
import cutVertex from './shaders/cut.vert.glsl?raw';
import cutFragment from './shaders/cut.frag.glsl?raw';
import mouthVertex from './shaders/mouth.vert.glsl?raw';
import mouthFragment from './shaders/mouth.frag.glsl?raw';
import mouthTopVertex from './shaders/mouth-top.vert.glsl?raw';
import solidFragment from '../engine/shaders/solid.frag.glsl?raw';

const TRACK_BED = 1, // what a surface is made of, for the shader
  WALL = 2,
  WALL_COLOUR = [0.47, 0.46, 0.43],
  GROUND = 100; // heights from 50 up are measured from the ground, the others from the track

const inside = makeSection([
    [-4.6, GROUND, -4.6, 0, WALL_COLOUR, WALL],
    [-4.6, 0, 4.6, 0, [0.13, 0.128, 0.122], TRACK_BED],
    [-2.86, 0.2, -2.72, 0.2, STEEL],
    [-1.43, 0.2, -1.29, 0.2, STEEL],
    [1.29, 0.2, 1.43, 0.2, STEEL],
    [2.72, 0.2, 2.86, 0.2, STEEL],
    [-0.75, 0.28, 0.75, 0.28, CONCRETE],
    [4.6, 0, 4.6, GROUND, WALL_COLOUR, WALL],
  ]),
  rim = makeSection([
    [-4.95, GROUND, -4.95, GROUND + 1.2, PALE, WALL],
    [-5, GROUND + 1.2, -4.55, GROUND + 1.2, LINE_COLOUR],
    [-4.6, GROUND + 1.2, -4.6, GROUND, WALL_COLOUR, WALL],
    [4.6, GROUND, 4.6, GROUND + 1.2, WALL_COLOUR, WALL],
    [4.55, GROUND + 1.2, 5, GROUND + 1.2, LINE_COLOUR],
    [4.95, GROUND + 1.2, 4.95, GROUND, PALE, WALL],
  ]),
  opening = makeStrip(4.6);

/**
 * Where a line goes below the ground: an open cut with concrete walls that gets deeper until the tunnel begins. The ground is not drawn in
 * the opening, so the cut and the train in it show there and nowhere else.
 * Returns { x, z, meshes } for each, and notes the mouths of the tunnels on the track.
 */
export const makeCuts = (world, track) => {
  const { makeMaterial, addMesh } = world,
    { points, lengths, heights, colour } = track,
    side = THREE.DoubleSide,
    uLineColour = { value: colour },
    openingMaterial = makeMaterial(openingVertex, emptyFragment, {
      colorWrite: false,
      depthWrite: false,
      side,
      stencilWrite: true,
      stencilRef: OPENING,
      stencilZPass: THREE.ReplaceStencilOp,
    }),
    inOpening = { side, stencilWrite: true, stencilRef: OPENING, stencilFuncMask: OPENING, stencilFunc: THREE.EqualStencilFunc },
    rimMaterial = makeMaterial(cutVertex, cutFragment, { side }, { uLineColour }),
    cutMaterial = makeMaterial(cutVertex, cutFragment, inOpening, { uLineColour });

  // a wall with an arch, and a look into the lit tunnel worked out for every point, without drawing the tunnel
  const makeMouth = ([x, z], bottom, [dirX, dirZ]) => {
    const height = -bottom,
      place = {
        uPlace: { value: new THREE.Vector3(x, bottom, z) },
        uDirection: { value: new THREE.Vector2(dirX, dirZ) },
      },
      top = merge([
        [box(9.9, 1.2, 0.5, 0, height + 0.6, 0), PALE],
        [box(10, 0.06, 0.6, 0, height + 1.2, 0), LINE_COLOUR],
      ]);
    return [
      addMesh(
        new THREE.PlaneGeometry(10.4, height).translate(0, height / 2, 0),
        makeMaterial(mouthVertex, mouthFragment, inOpening, place),
        ORDER.IN_OPENING,
      ),
      addMesh(top, makeMaterial(mouthTopVertex, solidFragment, { side }, { ...place, uLineColour }), ORDER.TRACKS),
    ];
  };
  const isInCut = (i) => Math.min(heights[i], heights[i + 1]) > MOUTH && heights[i] < 0.9;
  return findStretches(track, isInCut).flatMap(([from, to]) => {
    const goesDown = heights[to] < heights[from],
      mouth = goesDown ? to : from,
      next = points[goesDown ? mouth + 1 : mouth - 1];
    if (!next) return []; // the line itself ends here
    const [x, z] = points[mouth],
      length = Math.hypot(next[0] - x, next[1] - z),
      pieces = bendAlong(track, from, to),
      meshes = [
        makeSectionMesh(world, opening, pieces, openingMaterial, ORDER.OPENING),
        makeSectionMesh(world, inside, pieces, cutMaterial, ORDER.IN_OPENING),
        makeSectionMesh(world, rim, pieces, rimMaterial, ORDER.TRACKS),
        ...makeMouth([x, z], heights[mouth], [(next[0] - x) / length, (next[1] - z) / length]),
      ];
    track.mouths.push({ at: lengths[mouth], direction: goesDown ? 1 : -1 });
    const [middleX, middleZ] = points[(from + to) >> 1];
    return [{ x: middleX, z: middleZ, meshes }];
  });
};

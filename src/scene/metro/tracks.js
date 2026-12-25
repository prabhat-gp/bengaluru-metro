import * as THREE from 'three';
import { CONCRETE, DARK, LINE_COLOUR, PALE, STEEL, box, linearColour, merge } from '../geometry.js';
import { bendAlong, findStretches, makeSection, makeSectionMesh, makeStrip, perPiece } from './pieces.js';
import { LANE, PIECE } from '../measures.js';
import { CROSSOVER, sideShare } from './turns.js';
import { makeCuts } from './cuts.js';
import deckVertex from '../shaders/deck.vert.glsl?raw';
import deckFragment from '../shaders/deck.frag.glsl?raw';
import shadowVertex from '../shaders/deck-shadow.vert.glsl?raw';

const TRACK_BED = 1, // what a surface is made of, for the shader
  PARAPET = 2,
  ROAD = 3,
  YELLOW = [0.7, 0.52, 0.05],
  RED = [0.55, 0.05, 0.04],
  LONGEST = 50, // pieces in one mesh
  RADIUS = 330, // metres around the middle of a mesh, to find out whether it is in sight
  NEAR = 1100,
  PIER_EVERY = 28,
  CROSSOVER_PIECE = 5;

const viaduct = makeSection([
    [-4.75, -0.35, -4.75, 1.2, PALE, PARAPET],
    [-4.8, 1.2, -4.45, 1.2, LINE_COLOUR],
    [-4.8, 0.95, -4.8, 1.2, LINE_COLOUR],
    [-4.5, 1.2, -4.5, 0, CONCRETE],
    [-4.5, 0, -3.8, 0, CONCRETE],
    [-3.8, 0.5, -3.5, 0.5, YELLOW],
    [-3.8, 0, -3.8, 0.5, YELLOW],
    [-3.5, 0.5, -3.5, 0.1, DARK],
    [-3.8, 0, -0.75, 0, DARK, TRACK_BED],
    [-2.86, 0.2, -2.72, 0.2, STEEL],
    [-1.43, 0.2, -1.29, 0.2, STEEL],
    [-0.75, 0.28, 0.75, 0.28, CONCRETE],
    [-0.75, 0, -0.75, 0.28, CONCRETE],
    [0.75, 0.28, 0.75, 0, CONCRETE],
    [0.75, 0, 3.8, 0, DARK, TRACK_BED],
    [1.29, 0.2, 1.43, 0.2, STEEL],
    [2.72, 0.2, 2.86, 0.2, STEEL],
    [3.5, 0.1, 3.5, 0.5, DARK],
    [3.5, 0.5, 3.8, 0.5, YELLOW],
    [3.8, 0.5, 3.8, 0, YELLOW],
    [3.8, 0, 4.5, 0, CONCRETE],
    [4.5, 0, 4.5, 1.2, CONCRETE],
    [4.45, 1.2, 4.8, 1.2, LINE_COLOUR],
    [4.8, 1.2, 4.8, 0.95, LINE_COLOUR],
    [4.75, 1.2, 4.75, -0.35, PALE, PARAPET],
    [4.75, -0.35, 2.4, -0.95, CONCRETE],
    [2.4, -0.95, 1.8, -2.4, CONCRETE],
    [1.8, -2.4, -1.8, -2.4, CONCRETE],
    [-1.8, -2.4, -2.4, -0.95, CONCRETE],
    [-2.4, -0.95, -4.75, -0.35, CONCRETE],
  ]),
  farViaduct = makeSection([
    [-4.75, -0.35, -4.75, 0.6, PALE],
    [-4.8, 0.5, -4.8, 1.2, LINE_COLOUR],
    [-4.8, 1.2, -4.3, 1.2, LINE_COLOUR],
    [-4.4, 1.2, -4.4, 0, PALE],
    [-4.4, 0, 4.4, 0, [0.17, 0.165, 0.155]],
    [4.4, 0, 4.4, 1.2, PALE],
    [4.3, 1.2, 4.8, 1.2, LINE_COLOUR],
    [4.8, 1.2, 4.8, 0.5, LINE_COLOUR],
    [4.75, 0.6, 4.75, -0.35, PALE],
    [4.75, -0.35, 1.8, -2.4, CONCRETE],
    [1.8, -2.4, -1.8, -2.4, CONCRETE],
    [-1.8, -2.4, -4.75, -0.35, CONCRETE],
  ]),
  viaductShadow = makeStrip(4.8);
// the road that runs below the Yellow Line from Ragigudda to Silk Board, on the same piers
const FLYOVER = { line: 'YELLOW', from: 'RGDT', to: 'SBJT', height: 8.6 },
  flyover = makeSection([
    [-8.6, -0.6, -8.6, 1, PALE, PARAPET],
    [-8.6, 1, -8.3, 1, PALE],
    [-8.3, 1, -8.3, 0, CONCRETE],
    [-8.3, 0, 8.3, 0, [0.062, 0.062, 0.065], ROAD],
    [8.3, 0, 8.3, 1, CONCRETE],
    [8.3, 1, 8.6, 1, PALE],
    [8.6, 1, 8.6, -0.6, PALE, PARAPET],
    [8.6, -0.6, 2.6, -1.9, CONCRETE],
    [2.6, -1.9, -2.6, -1.9, CONCRETE],
    [-2.6, -1.9, -8.6, -0.6, CONCRETE],
  ]),
  flyoverShadow = makeStrip(8.7);

const eachCorner = (geometry, change) => {
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) position.setXYZ(i, ...change(position.getX(i), position.getY(i), position.getZ(i)));
  return geometry;
};
const makePier = () => {
  const shaft = eachCorner(new THREE.CylinderGeometry(1.02, 1.12, 1, 10, 1, true).translate(0, 0.5, 0), (x, y, z) => [
      x,
      y < 0.5 ? -99 : -4.2, // down to the ground
      z,
    ]),
    head = eachCorner(new THREE.CylinderGeometry(1, 1, 1, 4, 1).rotateY(Math.PI / 4), (x, y, z) =>
      y > 0 ? [Math.sign(x) * 1.25, -2.4, Math.sign(z) * 2.9] : [Math.sign(x), -4.3, Math.sign(z)],
    );
  head.computeVertexNormals();
  return merge([
    [shaft, CONCRETE],
    [head, CONCRETE],
  ]);
};
const makeBuffer = (lane) =>
  merge([
    [box(0.4, 3.6, 9.6, -0.2, -0.6, 0), CONCRETE],
    ...[-lane, lane].flatMap((z) => [
      [box(0.5, 0.55, 2.5, -3, 1.05, z), RED],
      [box(0.4, 0.8, 0.3, -3, 0.4, z - 0.72), DARK],
      [box(0.4, 0.8, 0.3, -3, 0.4, z + 0.72), DARK],
    ]),
  ]);

/** What the lines run on: viaducts with their piers, open cuts, the rails where trains change sides, and the end of the track */
export function makeTracks(world) {
  const { network, makeMaterial, makeShadowMaterial, placeCopies, camera, view, frustum, sphere, uniforms } = world,
    { tracks, pointAt, laneAt, stationIndex, lineIds } = world,
    shadowMaterial = makeShadowMaterial(shadowVertex),
    chunks = []; // { x, z, near, far, shadow }: meshes for each distance
  const makeDeckMaterial = (colour) =>
    makeMaterial(deckVertex, deckFragment, { side: THREE.DoubleSide }, { uLineColour: { value: colour } });
  const middleOf = ({ points }, from, to) => {
    const [x, z] = points[(from + to) >> 1];
    return { x, z };
  };
  // the place `metres` along a track, looking from there to `towards`
  const placeAt = (track, metres, towards) => {
    const { x, y, z } = pointAt(track, metres, {}),
      next = pointAt(track, towards, {}),
      length = Math.hypot(next.x - x, next.z - z) || 1;
    return { x, y, z, dirX: (next.x - x) / length, dirZ: (next.z - z) / length, lineIndex: lineIds.indexOf(track.line) };
  };

  const bendDeck = (track, from, to, height) => {
    const { lengths, stationAt } = track,
      // a platform begins there, so the parapet is lower
      isAtStation = (i) => Object.values(stationAt).some((at) => Math.abs(lengths[i] + PIECE / 2 - at) < 62);
    return {
      ...bendAlong(track, from, to, height),
      aAtStation: perPiece(from, to, 1, (i) => (isAtStation(i) ? 1 : 0)),
    };
  };
  const piers = [];
  const addViaducts = (track) => {
    const { heights } = track,
      material = makeDeckMaterial(track.colour),
      isAbove = (i) => heights[i] > 0.05 || heights[i + 1] > 0.05;
    for (const [from, to] of findStretches(track, isAbove, LONGEST)) {
      const pieces = bendDeck(track, from, to);
      chunks.push({
        ...middleOf(track, from, to),
        near: makeSectionMesh(world, viaduct, pieces, material, 21),
        far: makeSectionMesh(world, farViaduct, pieces, material, 21),
        shadow: makeSectionMesh(world, viaductShadow, pieces, shadowMaterial, 5),
      });
    }
  };
  const addPiers = (track) => {
    for (let along = (track.start - 110) % PIER_EVERY; along < track.length; along += PIER_EVERY) {
      const pier = placeAt(track, along, along + 4);
      if (pier.y > 5) piers.push(pier);
    }
  };
  const addFlyover = () => {
    const track = tracks[FLYOVER.line],
      ends = [FLYOVER.from, FLYOVER.to].map((id) => track.stationAt[stationIndex[id]]),
      [start, end] = [Math.min(...ends) - 350, Math.max(...ends) + 250],
      material = makeDeckMaterial(linearColour('#fff'));
    for (const [from, to] of findStretches(track, (i) => track.lengths[i] > start && track.lengths[i] < end, LONGEST)) {
      const pieces = bendDeck(track, from, to, FLYOVER.height),
        mesh = makeSectionMesh(world, flyover, pieces, material, 21);
      chunks.push({
        ...middleOf(track, from, to),
        near: mesh,
        far: mesh,
        shadow: makeSectionMesh(world, flyoverShadow, pieces, shadowMaterial, 5),
      });
    }
  };
  const cuts = Object.values(tracks).flatMap((track) => {
    addViaducts(track);
    addPiers(track);
    return makeCuts(world, track);
  });
  addFlyover();

  const rails = [],
    beds = [],
    buffers = [];
  const addCrossover = (track, stationAt, direction) => {
    const [first, last] = CROSSOVER,
      asideAt = (along) => laneAt(track, along) * sideShare(direction * (along - stationAt)),
      half = CROSSOVER_PIECE / 2;
    for (let past = first + half; past < last; past += CROSSOVER_PIECE) {
      const along = stationAt + direction * past,
        { x, y, z, dirX, dirZ, lineIndex } = placeAt(track, along - half, along + half),
        next = pointAt(track, along + half, {}),
        middle = { x: (x + next.x) / 2, y: (y + next.y) / 2, z: (z + next.z) / 2, lineIndex };
      if (middle.y < 5) continue;
      beds.push({ ...middle, dirX, dirZ });
      for (const side of [1, -1]) {
        const aside = side * asideAt(along),
          drift = (side * (asideAt(along + half) - asideAt(along - half))) / CROSSOVER_PIECE,
          length = Math.hypot(1, drift);
        rails.push({
          ...middle,
          x: middle.x + dirZ * aside,
          z: middle.z - dirX * aside,
          dirX: (dirX + dirZ * drift) / length,
          dirZ: (dirZ - dirX * drift) / length,
        });
      }
    }
  };
  const turns = new Set(
    network.pat.map(({ l, s }) => {
      const { stationAt } = tracks[l];
      return [l, s.at(-1), Math.sign(stationAt[s.at(-1)] - stationAt[s[0]])].join();
    }),
  );
  for (const turn of turns) {
    const [line, station, direction] = turn.split(',');
    addCrossover(tracks[line], tracks[line].stationAt[station], +direction);
  }
  for (const track of Object.values(tracks))
    for (const [end, before] of [
      [0, 6],
      [track.length, track.length - 6],
    ]) {
      const back = placeAt(track, end, before);
      if (back.y > 5) buffers.push({ ...back, dirX: -back.dirX, dirZ: -back.dirZ });
    }
  const copies = [
    placeCopies(makePier(), piers, 2600),
    placeCopies(merge([[box(5.06, 0.02, 1.7, 0, 0.29, 0), DARK]]), beds, 1600),
    placeCopies(merge([-0.71, 0.71].map((z) => [box(5.06, 0.1, 0.14, 0, 0.29, z), STEEL])), rails, 900),
    placeCopies(makeBuffer(LANE), buffers, 2600),
  ];

  const draw = () => {
    const isInSight = ({ x, z }) => {
      if (view.d >= 7000 || Math.hypot(x - camera.position.x, z - camera.position.z) >= 5200) return false;
      sphere.center.set(x, 8, z);
      sphere.radius = RADIUS;
      return frustum.intersectsSphere(sphere);
    };
    for (const cut of cuts) {
      const isVisible = isInSight(cut);
      for (const mesh of cut.meshes) mesh.visible = isVisible;
    }
    for (const chunk of chunks) {
      const isVisible = isInSight(chunk),
        away = Math.hypot(chunk.x - camera.position.x, chunk.z - camera.position.z);
      chunk.near.visible = chunk.far.visible = false;
      chunk[away < NEAR ? 'near' : 'far'].visible = isVisible;
      chunk.shadow.visible = isVisible && away < 3400 && uniforms.uNight.value < 0.9;
    }
    for (const drawCopies of copies) drawCopies();
  };
  return { draw };
}

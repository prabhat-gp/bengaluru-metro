import * as THREE from 'three';
import { HALF_HALL, ISLAND, MOUTH, PIECE } from '../measures.js';
import { bendAlong, directionAt, findStretches, makeSectionMesh, perPiece } from './pieces.js';
import { SURFACE_NUMBERS, bore, hall, hallWithIsland, islandThings, makeTunnelEnd, sideThings } from './tunnel-model.js';
import { makeWallNames } from './name-boards.js';
import bentVertex from '../shaders/tunnel-bent.vert.glsl?raw';
import placedVertex from '../shaders/tunnel-placed.vert.glsl?raw';
import tunnelFragment from '../shaders/tunnel.frag.glsl?raw';
import endVertex from '../shaders/tunnel-end.vert.glsl?raw';
import endFragment from '../shaders/tunnel-end.frag.glsl?raw';

const HALF = HALF_HALL / PIECE,
  STAIRS = 4, // pieces from the middle of a station
  LONGEST = 30, // pieces in one mesh
  ORDER = 50,
  LAYER = 1, // the camera sees this one, and nothing else, while it is below the ground
  DEPTH = -14;

/**
 * Tunnels and stations below the ground. While the train you follow is down here, this is drawn instead of the city, never on top of it.
 * Everything is a cross-section pulled along the track, so a new station needs no new model.
 */
export function makeTunnels(world) {
  const { tracks, pointAt, islandOffset, camera, frustum, sphere, focus, renderer, rig, makeMaterial, addMesh } = world,
    uCutaway = { value: new THREE.Vector4(0, 0, 0, 1) },
    trainLights = {}, // for each line: its tunnels are lit by its own train only
    parts = [], // { mesh, x, z, radius }
    halls = []; // { station, line, track, middle, x, z }: middle is an index into the points of the track

  const makeTunnelMaterial = (vertexShader, { line, colour }, reach, defines) =>
    makeMaterial(
      vertexShader,
      tunnelFragment,
      { side: THREE.DoubleSide, defines: { ...SURFACE_NUMBERS, REACH: `${reach}.0`, WIDENED: '0.0', ...defines } },
      { uLineColour: { value: colour }, uCutaway, ...trainLights[line] },
    );
  const addPart = (mesh, [x, z], radius) => {
    mesh.visible = false;
    parts.push({ mesh, x, z, radius });
  };

  const addSection = (track, section, from, to, material, isHall) => {
    const widen = (i) => (isHall ? 0 : islandOffset(track, track.lengths[i])),
      pieces = {
        ...bendAlong(track, from, to),
        aAlong: perPiece(from, to, 1, (i) => i * PIECE),
        aWiden: perPiece(from, to, 2, (i) => [widen(i), widen(i + 1)]),
      },
      mesh = makeSectionMesh(world, section, pieces, material, ORDER, LAYER);
    addPart(mesh, track.points[(from + to) >> 1], ((to - from) / 2) * PIECE + 12);
  };
  // places: [index of a point of the track, 1 or -1 for the direction it looks in]
  const addThings = (track, model, places, material, middle) => {
    const { points, heights } = track,
      geometry = new THREE.InstancedBufferGeometry(),
      forEach = (size, numbersOf) => new THREE.InstancedBufferAttribute(Float32Array.from(places.flatMap(numbersOf)), size);
    for (const name in model.attributes) geometry.setAttribute(name, model.attributes[name]);
    geometry.setAttribute(
      'aPlace',
      forEach(4, ([i]) => [points[i][0], heights[i], points[i][1], i * PIECE]),
    );
    geometry.setAttribute(
      'aDirection',
      forEach(2, ([i, way]) => directionAt(track, i).map((value) => value * way)),
    );
    geometry.instanceCount = places.length;
    addPart(addMesh(geometry, material, ORDER, LAYER), points[middle], 95);
  };
  const addHall = (track, station) => {
    const { line, points, lengths, stationAt, islands } = track,
      middle = lengths.findIndex((length) => length >= stationAt[station]),
      [from, to] = [middle - HALF, middle + HALF],
      hasIsland = islands.includes(stationAt[station]),
      things = hasIsland ? islandThings : sideThings,
      defines = { HALL: 1, WIDENED: hasIsland ? ISLAND.toFixed(2) : '0.0' },
      material = makeTunnelMaterial(placedVertex, track, 420, defines);
    addSection(track, hasIsland ? hallWithIsland : hall, from, to, makeTunnelMaterial(bentVertex, track, 420, defines), true);
    const bays = Array.from({ length: 2 * HALF - 1 }, (_, i) => from + 1 + i).filter((i) => Math.abs(i - middle) != STAIRS);
    addThings(
      track,
      things.bay,
      bays.map((i) => [i, 1]),
      material,
      middle,
    );
    addThings(
      track,
      things.stairs,
      [
        [middle + STAIRS, 1],
        [middle - STAIRS, -1],
      ],
      material,
      middle,
    );
    addThings(
      track,
      things.endWall,
      [
        [from, 1],
        [to, -1],
      ],
      material,
      middle,
    );
    const [x, z] = points[middle];
    halls.push({ station, line, track, middle, x, z });
    return [from, to];
  };
  const tunnelEnd = makeTunnelEnd(),
    endMaterial = makeMaterial(endVertex, endFragment, { side: THREE.DoubleSide });
  const addDaylight = (track, i) => {
    const [x, z] = track.points[i],
      [dirX, dirZ] = directionAt(track, i),
      mesh = addMesh(tunnelEnd, endMaterial, ORDER, LAYER);
    mesh.position.set(x, track.heights[i], z);
    mesh.rotation.y = Math.atan2(-dirZ, dirX);
    mesh.updateMatrix();
    addPart(mesh, [x, z], 20);
  };
  for (const track of Object.values(tracks)) {
    const { line, heights, stationAt } = track,
      isBelow = (i) => Math.max(heights[i], heights[i + 1]) <= MOUTH + 0.9;
    if (!heights.some((height) => height < -5)) continue;
    trainLights[line] = {
      uHeadlight: { value: new THREE.Vector4() },
      uHeadDirection: { value: new THREE.Vector3(1, 0, 0) },
      uTrain: { value: new THREE.Vector4(-1e6, 0, 1, 0) },
    };
    const stations = Object.keys(stationAt)
        .map(Number)
        .filter((station) => pointAt(track, stationAt[station], {}).y < -5),
      ranges = stations.map((station) => addHall(track, station)),
      isInHall = (i) => ranges.some(([from, to]) => i >= from && i < to),
      material = makeTunnelMaterial(bentVertex, track, 330);
    for (const [from, to] of findStretches(track, (i) => isBelow(i) && !isInHall(i), LONGEST))
      addSection(track, bore, from, to, material, false);
    for (const end of findStretches(track, isBelow).flat()) addDaylight(track, end);
  }
  const drawWallNames = makeWallNames(world);

  const lightUp = (train) => {
    for (const line in trainLights) {
      const { uHeadlight, uHeadDirection, uTrain } = trainLights[line];
      if (train?.line != line) {
        uHeadlight.value.set(0, 0, 0, 0);
        continue;
      }
      const { x, y, z, dirX, dirZ, tail, length, direction, lane } = train,
        { index, share } = pointAt(tracks[line], tail, {});
      uHeadlight.value.set(x, y, z, 1);
      uHeadDirection.value.set(dirX, -0.02, dirZ).normalize();
      // the walls count in pieces of 10 m, which are not exactly 10 m long along the line
      uTrain.value.set((index + share) * PIECE, length, direction, lane);
    }
  };
  const draw = () => {
    const { x: cameraX, z: cameraZ } = camera.position,
      reach = rig.cutaway ? 900 : 1300;
    uCutaway.value.set(focus.x, focus.z, rig.cutaway ? 1 : 0, renderer.domElement.height);
    for (const { mesh, x, z, radius } of parts) {
      sphere.center.set(x, DEPTH, z);
      sphere.radius = radius;
      mesh.visible = Math.hypot(x - cameraX, z - cameraZ) < reach + radius && frustum.intersectsSphere(sphere);
    }
    drawWallNames(halls, reach);
    lightUp(rig.headlights());
  };
  return { halls, draw };
}

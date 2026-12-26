import * as THREE from 'three';
import { makeSlab, makeStation } from './station-model.js';
import { makeEntrances } from './entrances.js';
import { ORDER } from '../engine/measures.js';
import { makeNameBoards } from './name-boards.js';
import solidVertex from '../engine/shaders/solid.vert.glsl?raw';
import solidFragment from '../engine/shaders/solid.frag.glsl?raw';

/** Stations above the ground, with their ways in, bridges and name boards */
export function makeStations(world) {
  const { network, tracks, pointAt, lineIds, sharedPlatforms, makePlacedMaterial, placeCopies, makeMaterial, addMesh } = world,
    openRoof = { value: new THREE.Vector3(0, 0, 0) }, // x, z and radius of where the roof is taken off
    platforms = {}; // for each station, one for each of its lines: { station, line, lineIndex, x, y, z, dirX, dirZ, openSide }

  for (const [lineIndex, line] of lineIds.entries())
    for (const station of network.lines[line].st) {
      const track = tracks[line],
        along = track.stationAt[station],
        { x, y, z } = pointAt(track, along, {}),
        next = pointAt(track, along + 12, {}),
        length = Math.hypot(next.x - x, next.z - z) || 1,
        direction = { dirX: (next.x - x) / length, dirZ: (next.z - z) / length };
      (platforms[station] ??= []).push({ station, line, lineIndex, x, y, z, ...direction });
    }
  const platformAt = (station, line) => platforms[station].find((platform) => platform.line == line);

  // one platform for two lines: no wall between them, and the gap is closed
  for (const { station, lines } of sharedPlatforms) {
    const [a, b] = lines.map((line) => platformAt(station, line)),
      dx = b.x - a.x,
      dz = b.z - a.z,
      asideOf = ({ dirX, dirZ }) => -dx * dirZ + dz * dirX,
      width = Math.abs(asideOf(a)) - 16.8;
    a.openSide = Math.sign(asideOf(a));
    b.openSide = -Math.sign(asideOf(b));
    if (width <= 0.2) continue;
    const slab = makeSlab(width)
      .rotateY(Math.atan2(a.dirX, a.dirZ))
      .translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    addMesh(slab, makeMaterial(solidVertex, solidFragment, { side: THREE.DoubleSide }), ORDER.THINGS);
  }
  Object.assign(world, { platforms, platformAt, openRoof });

  const elevated = lineIds
      .flatMap((line) => network.lines[line].st.map((station) => platformAt(station, line)))
      .filter(({ y }) => y > 5),
    drawStations = placeCopies(makeStation(), elevated, 5200, makePlacedMaterial({ STATION: 1 }, { uOpenRoof: openRoof })),
    entrances = makeEntrances(world),
    drawNameBoards = makeNameBoards(world, elevated);
  // with their footbridges
  for (const { x, y, z, dirX, dirZ } of elevated) {
    const place = { x, z, cosine: dirX, sine: dirZ };
    world.city.addSolid({ ...place, bottom: 0, top: y + 9, halfWidth: 68, halfDepth: 17 });
    world.city.addSolid({ ...place, bottom: y + 5.6, top: y + 9, halfWidth: 66, halfDepth: 11, isRoof: true });
  }
  const draw = (now) => {
    drawStations();
    entrances.draw();
    drawNameBoards(now);
  };
  return { draw, bridgeHeight: (station) => entrances.bridgeHeight(platforms[station][0]) };
}

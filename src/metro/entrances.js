import * as THREE from 'three';
import { clamp } from '../engine/math.js';
import { DECK, ORDER } from '../engine/measures.js';
import { makeBridge, makeEntrance, makePost, makeTower } from './station-model.js';
import bridgeVertex from './shaders/bridge.vert.glsl?raw';
import solidFragment from '../engine/shaders/solid.frag.glsl?raw';

const ASIDE = 21; // metres from the middle of the tracks to stairs that no map shows
const STREET = 0.15, // metres above the ground
  HALL_FLOOR = 4.9, // metres below the track
  BRIDGES_FROM = 1600; // metres of height from which nobody can see them

/** The ways in: a small canopy at each real entrance, joined to the station by a covered bridge, and the foot bridges over roads */
export function makeEntrances(world) {
  const { network, platforms, planner, scene, camera, makeMaterial, placeCopies } = world,
    entrances = [],
    towers = [],
    bridges = [], // pieces of covered bridges and stairs: [from, to]
    posts = []; // what holds them up

  /** Foot bridges leave a station on the floor of its hall */
  const bridgeHeight = ({ y }) => Math.min(y, DECK) - HALL_FLOOR;
  const nearestPlatform = (station, x, z) =>
    platforms[station]?.reduce((a, b) => (Math.hypot(a.x - x, a.z - z) < Math.hypot(b.x - x, b.z - z) ? a : b));
  const alongIt = ({ x: px, z: pz, dirX, dirZ }, x, z) => (x - px) * dirX + (z - pz) * dirZ;
  const besideIt = ({ x: px, z: pz, dirX, dirZ }, x, z) => (z - pz) * dirX - (x - px) * dirZ;

  const addDirectWay = (platform, { x, z }) => {
    const { dirX, dirZ, lineIndex } = platform,
      along = alongIt(platform, x, z),
      beside = Math.abs(besideIt(platform, x, z));
    entrances.push({ x, y: 0, z, dirX, dirZ, lineIndex });
    if (platform.y <= 5 || beside <= 11 || beside >= 70 || Math.abs(along) >= 90) return;
    towers.push({ x: x + dirX * 6.4, y: 0, z: z + dirZ * 6.4, dirX, dirZ, lineIndex });
    const start = clamp(along, -34, 34),
      y = bridgeHeight(platform);
    bridges.push([
      { x: platform.x + dirX * start, y, z: platform.z + dirZ * start },
      { x, y, z },
    ]);
  };

  const drawnPieces = new Set();
  // from the hall to the door, over the road, and down to the street
  const addFootBridge = (platform, { path, stepsDown, hasLiftTower }) => {
    const { x, z, dirX, dirZ, lineIndex } = platform,
      height = bridgeHeight(platform),
      points = path.map(([px, pz], i) => ({ x: px, y: i < path.length - stepsDown ? height : STREET, z: pz })),
      along = clamp(alongIt(platform, points[0].x, points[0].z), -36, 36),
      beside = clamp(besideIt(platform, points[0].x, points[0].z), -8, 8);
    points.unshift({ x: x + dirX * along - dirZ * beside, y: height, z: z + dirZ * along + dirX * beside });
    const lengthTo = (i) => Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
    if (stepsDown > 1) {
      // stairs with a landing: down a part of the way on each piece
      const steps = Array.from({ length: stepsDown }, (_, n) => points.length - stepsDown + n),
        whole = steps.reduce((sum, i) => sum + lengthTo(i), 0);
      let walked = 0;
      for (const i of steps) {
        walked += lengthTo(i);
        points[i].y = height + ((STREET - height) * walked) / whole;
      }
    }
    for (let i = 1; i < points.length; i++) {
      const [from, to] = [points[i - 1], points[i]],
        id = [from, to].flatMap((p) => [p.x, p.y, p.z].map(Math.round)).join();
      if (drawnPieces.has(id)) continue; // both ends of one bridge share its first part
      drawnPieces.add(id);
      bridges.push([from, to]);
      if (from.y > 3 && i > 1) posts.push(from);
      if (lengthTo(i) > 40 && to.y == height) posts.push({ x: (from.x + to.x) / 2, y: height, z: (from.z + to.z) / 2 });
    }
    const [before, end] = points.slice(-2),
      length = Math.hypot(end.x - before.x, end.z - before.z) || 1,
      way = { dirX: (end.x - before.x) / length, dirZ: (end.z - before.z) / length, y: 0, lineIndex };
    if (stepsDown) entrances.push({ ...way, x: end.x - way.dirX * 1.5, z: end.z - way.dirZ * 1.5 });
    if (hasLiftTower) {
      const top = points[points.length - 1 - stepsDown];
      towers.push({ ...way, x: top.x - way.dirX * 4.2, z: top.z - way.dirZ * 4.2 });
    }
  };
  network.ent.forEach(([station], key) => {
    const exit = planner.exit(key),
      platform = nearestPlatform(station, exit.x, exit.z);
    if (!platform) return;
    if (exit.bridge?.path.length) addFootBridge(platform, exit.bridge);
    else addDirectWay(platform, exit);
  });
  // where the map knows no way in, the station still gets stairs on both sides. The planner does not name them
  const known = new Set(network.ent.map(([station]) => station));
  for (const list of Object.values(platforms)) {
    const [platform] = list;
    if (known.has(platform.station) || platform.y < 5) continue;
    for (const side of [-1, 1])
      addDirectWay(platform, { x: platform.x - platform.dirZ * side * ASIDE, z: platform.z + platform.dirX * side * ASIDE });
  }

  const drawEntrances = placeCopies(makeEntrance(), entrances, 1500),
    drawTowers = placeCopies(makeTower(), towers, 2200);
  const matrix = new THREE.Matrix4();
  const addCopies = (model, items, setMatrix) => {
    if (!items.length) return null;
    const material = makeMaterial(bridgeVertex, solidFragment, { side: THREE.DoubleSide, defines: { STAIRS: 1 } }),
      mesh = new THREE.InstancedMesh(model, material, items.length);
    items.forEach((item, i) => mesh.setMatrixAt(i, setMatrix(item)));
    mesh.frustumCulled = false;
    mesh.renderOrder = ORDER.THINGS;
    scene.add(mesh);
    return mesh;
  };
  // the model is stretched from one point to the other, and leans when one end is lower: its walls stay upright
  const stretch = ([from, to]) => {
    const [dx, dy, dz] = [to.x - from.x, to.y - from.y, to.z - from.z],
      length = Math.hypot(dx, dz) || 1,
      middle = (axis) => (from[axis] + to[axis]) / 2;
    // prettier-ignore
    return matrix.set(
      dx, 0, -dz / length, middle('x'),
      dy, 1, 0, middle('y'),
      dz, 0, dx / length, middle('z'),
      0, 0, 0, 1,
    );
  };
  const structures = [
    addCopies(makeBridge(), bridges, stretch),
    addCopies(makePost(), posts, ({ x, y, z }) => matrix.makeScale(1, y, 1).setPosition(x, 0, z)),
  ].filter(Boolean);
  const draw = () => {
    drawEntrances();
    drawTowers();
    for (const mesh of structures) mesh.visible = camera.position.y < BRIDGES_FROM;
  };
  return { draw, bridgeHeight };
}

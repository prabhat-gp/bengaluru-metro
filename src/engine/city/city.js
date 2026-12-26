import { clamp } from '../math.js';
import { ORDER } from '../measures.js';
import {
  SQUARE,
  lowerLoneHouses,
  partBuildings,
  readBuildings,
  readFarBuildings,
  readOutlined,
  readRoads,
  readTrees,
} from './city-format.js';
import { makeCityLoader } from './city-loader.js';
import { makeCityModels } from './city-models.js';
import { makeSight } from './sight.js';
import { makeTraffic } from './traffic.js';
import { hasTraffic, lampsOf } from './road-mesh.js';
import { makeAirport, readAirfield, readParkedCars } from './airport.js';
import { makeStreetLamps } from './street-lamps.js';
import { CITY_SCENE } from '../../core/city-scene.js';

const FAR_SQUARE = 4000, // metres
  LOOK_FOR_MORE = 180, // milliseconds
  // metres from which things are to be seen
  FAR_BUILDINGS = 42000,
  FAR_SHADOWS = 7000,
  SHADOWS_OF_HOUSES = 3600,
  ON_ROOFS = 650,
  OUTLINES = 1500, // further away these houses are boxes too
  TREES = 5200,
  TREE_SHADOWS = 900,
  ROADS = 4600,
  LAMPS = 900,
  PLACES = CITY_SCENE.places;

/**
 * The city around the metro: streets, buildings and trees. The large buildings of the whole city are always there. All the others are
 * fetched only around the place being looked at.
 */
export function makeCity(world) {
  const { data, quality, scene, camera, focus, frustum, sphere, uniforms, view, rig } = world,
    models = makeCityModels(world),
    streetLamps = makeStreetLamps(world),
    { isOnStrip, isOnField } = readAirfield(data.airport),
    isTaken = (x, z) => isOnStrip(x, z) || PLACES.isTaken(x, z),
    isCleared = (x, z) => isOnField(x, z) || PLACES.isCleared(x, z),
    squares = new Map(), // 'i,j' → a square of 1 km
    show = (mesh, count) => {
      mesh.visible = count > 0;
      mesh.geometry.instanceCount = count;
    };

  const farSquares = readFarBuildings(data.far, FAR_SQUARE, isTaken).map((square) => ({
    ...square,
    ...models.addBuildings(square, true),
  }));
  show(models.addShadows(PLACES.shadows), PLACES.shadows.count);

  const build = (packed) => {
    const { i, j } = packed,
      square = { i, j, x: (i + 0.5) * SQUARE, z: (j + 0.5) * SQUARE, meshes: [], plans: [], streets: [] };
    if (packed.buildings.length) {
      const buildings = readBuildings(packed, isTaken);
      lowerLoneHouses(buildings);
      const { houses, isCovered } = readOutlined(packed),
        { boxes, covered } = partBuildings(buildings, isCovered),
        addBoxes = (list) => {
          const { body, shadow, foot, onRoof } = models.addBuildings(list),
            plan = world.plan.add(body.geometry.attributes, list.count, square);
          square.meshes.push(body, shadow, foot, onRoof);
          square.plans.push(plan);
          return { count: list.count, body, shadow, foot, onRoof };
        };
      square.buildings = buildings; // for the camera, which keeps out of all of them
      square.boxes = addBoxes(boxes);
      const standing = houses.filter(({ x, z }) => !isTaken(i * SQUARE + x, j * SQUARE + z));
      if (standing.length) {
        square.covered = addBoxes(covered);
        square.outlined = models.addOutlined(square, standing);
        square.meshes.push(square.outlined.body, square.outlined.shadow);
      }
    }
    if (packed.trees.length) {
      const trees = readTrees(packed, isCleared),
        { body, shadow } = models.addTrees(trees);
      square.trees = { ...trees, body, shadow };
      square.meshes.push(body, shadow);
    }
    if (packed.roads.length) {
      const roads = readRoads(packed);
      square.roads = models.addRoads(roads);
      square.streets = roads.filter(hasTraffic);
      square.meshes.push(square.roads);
      const lamps = lampsOf(roads);
      if (lamps.length) {
        square.lamps = { places: lamps, body: streetLamps.add(lamps) };
        square.meshes.push(square.lamps.body);
      }
    }
    for (const { userData } of square.meshes) userData.near = { x: square.x, z: square.z, radius: SQUARE * 0.75 }; // for their shadows
    squares.set(`${i},${j}`, square);
    models.markSquare(i, j, true);
    return square;
  };
  const drop = ({ i, j, meshes, plans }) => {
    plans.forEach(world.plan.remove);
    for (const mesh of meshes) {
      scene.remove(mesh);
      mesh.geometry.dispose();
    }
    squares.delete(`${i},${j}`);
    models.markSquare(i, j, false);
  };
  const loader = makeCityLoader(world, { build, drop });
  const placesToLoad = () => {
    const { x, z } = focus,
      places = [];
    if (rig.free) return [{ x, z, reach: Math.min(quality.cityRadius, 3400) }];
    if (view.d < 9500) places.push({ x, z, reach: clamp(view.d * 1.15, 1500, quality.cityRadius) });
    if (view.d < 4000) places.push({ x: (x + camera.position.x) / 2, z: (z + camera.position.z) / 2, reach: 1500 });
    // not when a finger has stopped the flight
    if (world.nextPlace && rig.flight) places.push({ ...world.nextPlace, reach: Math.min(quality.cityRadius, 2200) });
    return places;
  };

  const isInSight = (x, z, radius) => {
    sphere.center.set(x, 30, z);
    sphere.radius = radius;
    return frustum.intersectsSphere(sphere);
  };
  const drawFar = (hasShadows) => {
    const { x: cameraX, y: cameraY, z: cameraZ } = camera.position;
    for (const { x, z, count, body, shadow } of farSquares) {
      const away = Math.hypot(x - cameraX, z - cameraZ, cameraY),
        shown = isInSight(x, z, 2900) ? (quality.isSimple ? Math.ceil(count * 0.6) : count) : 0;
      show(body, away < FAR_BUILDINGS ? shown : 0);
      show(shadow, away < FAR_SHADOWS && hasShadows ? shown : 0);
    }
  };
  const eased = {};
  // the trees of a square: all of them close by, then fewer and fewer
  const shareOfTrees = (away, fullTo) => Math.min(1, (fullTo / Math.max(1, away)) ** 1.4);
  /** Up to how many metres every tree is there, so that all in sight together are not too many. No square goes without */
  const reachOfTrees = (inSight) => {
    const woods = inSight.filter(({ trees, away }) => trees && away < TREES),
      total = (fullTo) => woods.reduce((sum, { trees, away }) => sum + trees.count * shareOfTrees(away, fullTo), 0);
    if (total(eased.fullTo) <= eased.trees) return eased.fullTo;
    let [low, high] = [0, eased.fullTo];
    for (let i = 0; i < 12; i++) {
      const middle = (low + high) / 2;
      if (total(middle) > eased.trees) high = middle;
      else low = middle;
    }
    return low;
  };
  const drawNear = (hasShadows, dt) => {
    const { x: cameraX, y: cameraY, z: cameraZ } = camera.position,
      distance = (middle, from) => Math.max(0, Math.abs(middle - from) - SQUARE / 2),
      inSight = [];
    for (const square of squares.values()) {
      square.away = Math.hypot(distance(square.x, cameraX), distance(square.z, cameraZ), cameraY * 0.8);
      if (isInSight(square.x, square.z, 740)) inSight.push(square);
      else for (const mesh of square.meshes) mesh.visible = false;
    }
    inSight.sort((a, b) => a.away - b.away);
    // what is left for this frame: the nearest squares take first
    // another level comes in softly
    for (const what of ['buildings', 'trees', 'fullTo']) {
      eased[what] ??= quality[what];
      eased[what] += (quality[what] - eased[what]) * Math.min(1, dt * 1.6);
    }
    let buildings = eased.buildings,
      roofs = quality.roofs;
    const treesTo = uniforms.uMap.value < 0.94 ? reachOfTrees(inSight) : 0; // the drawn map shows parks and woods, not trees
    for (const [rank, square] of inSight.entries()) {
      const { away, boxes, covered, outlined, trees: wood, roads, lamps } = square,
        hasOutlines = outlined && away < (quality.isSimple ? OUTLINES / 3 : OUTLINES);
      if (outlined) {
        outlined.body.visible = hasOutlines;
        outlined.body.renderOrder = ORDER.BUILDINGS + rank / 1000;
        outlined.shadow.visible = hasOutlines && hasShadows;
      }
      for (const houses of [boxes, covered]) {
        if (!houses) continue;
        const share = away < eased.fullTo ? 1 : Math.max(0.05, (eased.fullTo / away) ** 1.25),
          shown = Math.max(Math.min(buildings, Math.ceil(houses.count * share)), Math.ceil(houses.count * 0.02)),
          withThings = away < ON_ROOFS ? Math.min(roofs, shown) : 0;
        buildings -= shown;
        roofs -= withThings;
        const isOutlined = hasOutlines && houses == covered;
        show(houses.body, isOutlined ? 0 : shown);
        houses.body.renderOrder = ORDER.BUILDINGS + rank / 1000; // the nearest first: they hide much of the others
        show(houses.shadow, hasShadows && !isOutlined && away < SHADOWS_OF_HOUSES ? shown : 0);
        show(houses.onRoof, withThings);
        show(houses.foot, withThings);
      }
      if (wood) {
        const shown = away < TREES ? Math.ceil(wood.count * shareOfTrees(away, treesTo)) : 0;
        show(wood.body, shown);
        wood.body.renderOrder = ORDER.TREES + rank / 1000;
        show(wood.shadow, hasShadows && away < TREE_SHADOWS ? shown : 0);
      }
      if (roads) roads.visible = away < ROADS;
      if (lamps) {
        lamps.body.visible = away < LAMPS && !quality.isSimple;
        if (lamps.body.visible) streetLamps.glow(lamps.places);
      }
    }
  };

  const traffic = makeTraffic(world, squares, {
    parked: [...(CITY_SCENE.parked ?? []), ...readParkedCars(data.airport)],
    street: data.street,
  });
  const airport = makeAirport(world, data.airport);
  let lookedAt = 0;
  const draw = (now, dt) => {
    loader.build(!rig.flight && now - rig.touched > 300);
    if (now - lookedAt > LOOK_FOR_MORE) {
      lookedAt = now;
      loader.need(placesToLoad());
    }
    const hasShadows = uniforms.uNight.value < 0.9;
    drawFar(hasShadows);
    drawNear(hasShadows, dt);
    traffic.draw(dt);
    airport.draw();
    streetLamps.glowFar();
  };
  return {
    draw,
    traffic,
    ...makeSight((i, j) => squares.get(`${i},${j}`)),
    loadAround: loader.loadAround,
    build: loader.build,
    isLoading: loader.isLoading,
  };
}

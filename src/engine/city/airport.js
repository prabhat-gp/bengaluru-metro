import * as THREE from 'three';
import { CITY_SCENE } from '../../core/city-scene.js';
import { floats } from '../geometry.js';
import { ORDER } from '../measures.js';
import { BARE, CURTAIN, PIERS, WALL_NUMBERS, makeBuilder } from './landmark-builder.js';
import { makeAirBridge, makeLoaders, makePlane } from './plane-model.js';
import airfieldVertex from '../shaders/airfield.vert.glsl?raw';
import airfieldFragment from '../shaders/airfield.frag.glsl?raw';
import landmarkVertex from '../shaders/landmark.vert.glsl?raw';
import landmarkFragment from '../shaders/landmark.frag.glsl?raw';

const CELL = 16, // metres
  REACH = 5000, // metres, for planes
  BUILT_FROM = 24000, // metres away from the airport
  FROM_HIGH_UP = 14000,
  TAILS = [[0.03, 0.05, 0.22], [0.36, 0.02, 0.03], [0.55, 0.2, 0.02], [0.04, 0.2, 0.22]], // prettier-ignore
  // one plane on each runway: metres a second, and seconds
  FAST = 72,
  SLOW = 8,
  CLIMB = 86,
  TURN = 22,
  PUSH = 1.9, // metres a second, every second
  FAR = 9000,
  TOUCHES_AT = 380,
  STOPS_BEFORE_END = 120,
  PERIOD = 460;

const pairs = (numbers) => Array.from({ length: numbers.length / 2 }, (_, i) => [numbers[2 * i], numbers[2 * i + 1]]);

/** isOnStrip: whether a place is paved, so no house stands there. isOnField: or near a runway, where no tree does */
export const readAirfield = (airport) => {
  if (!airport) return { isOnStrip: () => false, isOnField: () => false };
  const [strips, field] = [new Set(), new Set()],
    cell = (x, z) => Math.floor(x / CELL) * 65536 + Math.floor(z / CELL);
  const mark = (cells, x, z, reach) => {
    for (let i = -reach; i <= reach; i += CELL)
      for (let j = -reach; j <= reach; j += CELL) if (Math.hypot(i, j) <= reach) cells.add(cell(x + i, z + j));
  };
  const along = (points, visit) => {
    for (let i = 1; i < points.length; i++) {
      const [[x0, z0], [x1, z1]] = [points[i - 1], points[i]],
        steps = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / CELL) || 1;
      for (let n = 0; n <= steps; n++) visit(x0 + ((x1 - x0) * n) / steps, z0 + ((z1 - z0) * n) / steps);
    }
  };
  for (const runway of airport.runways)
    along(pairs(runway), (x, z) => {
      mark(strips, x, z, 48);
      mark(field, x, z, 144);
    });
  for (const [, ...points] of airport.taxiways)
    along(pairs(points), (x, z) => {
      mark(strips, x, z, 16);
      mark(field, x, z, 32);
    });
  // row by row: between every other crossing with the outline it is inside
  const fill = (area, cells) => {
    const zs = area.map(([, z]) => z);
    for (let z = (Math.floor(Math.min(...zs) / CELL) + 0.5) * CELL; z <= Math.max(...zs); z += CELL) {
      const crossings = [];
      area.forEach(([ax, az], i) => {
        const [bx, bz] = area[(i + 1) % area.length];
        if (az > z != bz > z) crossings.push(((bx - ax) * (z - az)) / (bz - az) + ax);
      });
      crossings.sort((p, q) => p - q);
      for (let i = 1; i < crossings.length; i += 2)
        for (let x = crossings[i - 1]; x < crossings[i]; x += CELL) for (const set of cells) set.add(cell(x, z));
    }
  };
  for (const apron of airport.aprons) fill(pairs(apron), [strips, field]);
  for (const [height, ...hall] of airport.halls) if (height > 20) fill(pairs(hall), [strips, field]);
  return { isOnStrip: (x, z) => strips.has(cell(x, z)), isOnField: (x, z) => field.has(cell(x, z)) };
};

/** The cars on its car parks */
export const readParkedCars = ({ parked = [] } = {}) =>
  Array.from({ length: parked.length / 3 }, (_, i) => ({
    kind: 'car',
    x: parked[3 * i],
    z: parked[3 * i + 1],
    angle: parked[3 * i + 2],
  }));

const makeField = ({ runways, taxiways, aprons, grounds = [] }) => {
  const [positions, strips, kinds, indices] = [[], [], [], []];
  // the first ones lie below
  for (const [kind, points] of [
    ...grounds.map(([kind, ...numbers]) => [kind, pairs(numbers)]),
    ...aprons.map((numbers) => [2, pairs(numbers)]),
  ]) {
    const first = kinds.length;
    for (const point of points) {
      positions.push(...point);
      strips.push(0, 0, 0, 0);
      kinds.push(kind);
    }
    const corners = points.map(([x, z]) => new THREE.Vector2(x, z));
    for (const triangle of THREE.ShapeUtils.triangulateShape(corners, [])) indices.push(...triangle.map((i) => first + i));
  }
  const addStrip = (points, width, kind) => {
    const steps = points.map(([x, z], i) => (i ? Math.hypot(x - points[i - 1][0], z - points[i - 1][1]) : 0)),
      length = steps.reduce((sum, step) => sum + step, 0);
    let along = 0;
    points.forEach(([x, z], i) => {
      const before = points[Math.max(0, i - 1)],
        after = points[Math.min(points.length - 1, i + 1)],
        [dx, dz] = [after[0] - before[0], after[1] - before[1]],
        by = Math.hypot(dx, dz) || 1;
      along += steps[i];
      for (const side of [-width / 2, width / 2]) {
        positions.push(x - (dz / by) * side, z + (dx / by) * side);
        strips.push(side, along, width / 2, length);
        kinds.push(kind);
      }
      const next = kinds.length - 2;
      if (i) indices.push(next - 2, next - 1, next, next - 1, next + 1, next);
    });
  };
  for (const [width, ...points] of taxiways) addStrip(pairs(points), width, 1);
  for (const points of runways) addStrip(pairs(points), 45, 0);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', floats(positions, 2));
  geometry.setAttribute('aStrip', floats(strips, 4));
  geometry.setAttribute('aKind', floats(kinds, 1));
  geometry.setIndex(indices);
  return geometry;
};
// painted sheets, plaster and concrete
const HALLS = [[0.52, 0.53, 0.53], [0.5, 0.46, 0.38], [0.44, 0.47, 0.5], [0.56, 0.54, 0.49], [0.42, 0.39, 0.34]], // prettier-ignore
  HALL_ROOFS = [[0.4, 0.41, 0.42], [0.3, 0.35, 0.4], [0.45, 0.43, 0.39], [0.36, 0.35, 0.33]]; // prettier-ignore
const makeHalls = (halls) => {
  const b = makeBuilder();
  for (const [i, [height, ...numbers]] of halls.entries()) {
    const outline = pairs(numbers),
      isLarge = height > 20,
      wall = isLarge ? CURTAIN : PIERS;
    b.walls(
      outline,
      0,
      height,
      isLarge ? [0.36, 0.38, 0.39] : HALLS[i % HALLS.length],
      { wall, bay: isLarge ? 6 : 9, storey: 5 },
      HALL_ROOFS[(i * 7) % HALL_ROOFS.length],
    );
  }
  return b.finish();
};

/** Where the plane of a runway is: it lands, turns at the end, takes off the other way and is gone for a while */
const planeAt = ([x0, z0, x1, z1], time) => {
  const length = Math.hypot(x1 - x0, z1 - z0),
    [dx, dz] = [(x1 - x0) / length, (z1 - z0) / length],
    end = length - STOPS_BEFORE_END,
    approach = (FAR + TOUCHES_AT) / FAST,
    roll = (2 * (end - TOUCHES_AT)) / (FAST + SLOW),
    speedUp = CLIMB / PUSH,
    lifts = (PUSH * speedUp * speedUp) / 2;
  const at = (along, y, back = false, pitch = 0) => ({
    x: x0 + dx * along,
    y,
    z: z0 + dz * along,
    dirX: back ? -dx : dx,
    dirZ: back ? -dz : dz,
    pitch,
  });
  if (time < approach) {
    const along = -FAR + time * FAST;
    return at(along, (TOUCHES_AT - along) * 0.0524, false, 1);
  }
  time -= approach;
  if (time < roll) return at(TOUCHES_AT + FAST * time - ((FAST - SLOW) * time * time) / (2 * roll), 0);
  time -= roll;
  if (time < TURN) {
    const angle = (time / TURN) * Math.PI,
      [cosine, sine] = [Math.cos(angle), Math.sin(angle)],
      place = at(end + sine * 12, 0);
    return {
      ...place,
      x: place.x - dz * (1 - cosine) * 6,
      z: place.z + dx * (1 - cosine) * 6,
      dirX: dx * cosine - dz * sine,
      dirZ: dz * cosine + dx * sine,
    };
  }
  time -= TURN;
  if (time < speedUp) return at(end - (PUSH * time * time) / 2, 0, true);
  time -= speedUp;
  const flown = time * CLIMB;
  return flown > FAR ? null : at(end - lifts - flown, (flown * flown) / (flown + 900) * 0.16, true, 2); // prettier-ignore
};

const pause = () => new Promise((resolve) => setTimeout(resolve, 4));
const buildAirport = async (world, airport, paint) => {
  const { makeMaterial, addMesh, throwShadow, placeCopies, uniforms, camera, clock } = world,
    field = addMesh(makeField(airport), paint, 2.15),
    own = CITY_SCENE.airport ?? {}, // what the city has models of
    material = makeMaterial(landmarkVertex, landmarkFragment, { side: THREE.DoubleSide, defines: WALL_NUMBERS }),
    addHouse = (geometry) => (throwShadow(addMesh(geometry, material, ORDER.BUILDINGS)).frustumCulled = true);
  if (airport.halls.length) addHouse(makeHalls(airport.halls));
  for (const make of own.buildings ?? []) {
    await pause();
    const b = makeBuilder(BARE);
    make(b);
    addHouse(b.finish());
  }
  await pause();

  const stands = [];
  for (let i = 0; i < airport.stands.length; i += 3) {
    const [x, z, angle] = airport.stands.slice(i, i + 3);
    stands.push({ x, y: 0, z, dirX: Math.cos(angle), dirZ: Math.sin(angle), lineIndex: 0 });
  }
  const isBusy = ([x0, z0, x1, z1]) => stands.some(({ x, z }) => Math.hypot(x - (x0 + x1) / 2, z - (z0 + z1) / 2) < 3500),
    flights = airport.runways.filter(isBusy).map((runway, i) => ({ runway, delay: i * 170 })),
    // every seventh place is empty; the planes of a row are not all of one company
    drawers = TAILS.map((tail, k) =>
      placeCopies(
        makePlane(tail),
        stands.filter((_, i) => i % 7 != 5 && (i * 5 + (i >> 2)) % TAILS.length == k),
        REACH,
      ),
    );
  drawers.push(placeCopies(makeAirBridge(), stands, REACH / 2));
  // those at the bridges of the city's own terminals
  const byBridge = (own.planes ?? []).map(({ x, z, angle, size }, i) => ({
    at: { x, y: 0, z, dirX: Math.cos(angle), dirZ: Math.sin(angle), lineIndex: 0 },
    size,
    company: (i * 5 + (i >> 2)) % TAILS.length,
  }));
  for (const size of new Set(byBridge.map((plane) => plane.size))) {
    const same = byBridge.filter((plane) => plane.size == size);
    TAILS.forEach((tail, k) => {
      const places = same.filter(({ company }) => company == k).map(({ at }) => at);
      if (places.length) drawers.push(placeCopies(makePlane(tail, { size }), places, REACH));
    });
    drawers.push(placeCopies(makeLoaders(size), same.map(({ at }) => at), REACH / 3)); // prettier-ignore
  }
  // on the ground, coming down, going up
  const flying = [0, 0.05, 0.16].map((pitch, i) => {
    const places = flights.map(() => ({ x: 0, y: -1e5, z: 0, dirX: 1, dirZ: 0, lineIndex: 0 }));
    return { places, draw: placeCopies(makePlane(TAILS[0], { pitch, hasWheels: i < 2 }), places, 12000) };
  });
  return {
    draw() {
      field.visible = uniforms.uMap.value < 1;
      for (const draw of drawers) draw();
      if (uniforms.uNight.value > 0.3)
        for (const [x, y, z] of own.lamps ?? [])
          if (Math.hypot(x - camera.position.x, z - camera.position.z) < 4000) world.addGlow(x, y, z, 7, [1.5, 1.35, 1.05]);
      flights.forEach(({ runway, delay }, i) => {
        const place = planeAt(runway, (clock.t + delay) % PERIOD);
        flying.forEach(({ places }, pitch) => {
          if (place?.pitch === pitch || (place && !place.pitch && !pitch)) Object.assign(places[i], place);
          else places[i].y = -1e5;
        });
        if (place && uniforms.uNight.value > 0.3 && Math.hypot(place.x - camera.position.x, place.z - camera.position.z) < 9000)
          world.addGlow(place.x + place.dirX * 5, place.y + 2.6, place.z + place.dirZ * 5, 5, [1.6, 1.5, 1.3]);
      });
      for (const { draw } of flying) draw();
    },
  };
};
/** Runways, terminals and planes, from airport.json. They are built once somebody comes near: most visits never do */
export function makeAirport(world, airport) {
  if (!airport) return { draw() {} };
  const { camera, focus, view, makeMaterial, onGround } = world,
    [x, z] = airport.runways[0],
    paint = makeMaterial(airfieldVertex, airfieldFragment, onGround), // now, so it is ready by then
    isNear = (place) => place && Math.hypot(place.x - x, place.z - z) < BUILT_FROM;
  let built = null,
    isAsked = false;
  return {
    draw() {
      if (built) return built.draw();
      if (isAsked || !(view.d > FROM_HIGH_UP || [camera.position, focus, world.nextPlace].some(isNear))) return;
      isAsked = true;
      buildAirport(world, airport, paint).then((airport) => (built = airport));
    },
  };
}

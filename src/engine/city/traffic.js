import * as THREE from 'three';
import { CITY_SCENE } from '../../core/city-scene.js';
import { ORDER } from '../measures.js';
import { clamp, seededRandom } from '../math.js';
import { join } from '../vehicles/parts.js';
import { makePerson } from '../vehicles/people.js';
import { BOARDS, makeSheets } from '../vehicles/sheets.js';
import { makeSignals } from './signals.js';
import { makeBusStops } from './bus-stops.js';
import { liftAt } from './bridges.js';
import vehicleVertex from '../shaders/vehicle.vert.glsl?raw';
import vehicleFragment from '../shaders/vehicle.frag.glsl?raw';

const MOST = 320, // of each kind
  HIGHEST = 900, // metres: from further up they are too small to see
  WALKERS_FROM = 260, // metres of height: people are smaller still
  WALKERS_AROUND = 230,
  JUNCTION = 7, // metres: streets this close meet
  METRES_EACH = 34, // of a middle-sized street, for each vehicle
  WAITING = 6, // seconds a bus stays at a stop
  UP = new THREE.Vector3(0, 1, 0);

const CLOTHES = ['#c23b4e', '#e0a32e', '#2f7d6d', '#5a3d8a', '#d9d4c8', '#31517c', '#b5532a', '#7d8f3a', '#e9c7cf', '#3d4247'];
const PEOPLE = [
  { role: 'person', share: 40, make: () => makePerson(), paints: CLOTHES },
  {
    role: 'person',
    share: 18,
    make: () => makePerson({ trousers: [0.12, 0.1, 0.075], bag: [0.04, 0.05, 0.08] }),
    paints: CLOTHES,
  },
  { role: 'person', share: 42, make: () => makePerson({ hasLongClothes: true }), paints: CLOTHES },
];

// how many times a street counts when one is picked at random: long and wide ones more often
const weightOf = ({ rank, length }) => {
  if (rank > 4) return length > 160 ? 1 : 0;
  return Math.min(9, Math.ceil((length / 90) * (5.4 - rank) * 0.5));
};
/** The place and direction some metres along a street */
const placeOn = ({ points }, metres) => {
  let left = metres;
  for (let i = 0; ; i += 2) {
    const [dx, dz] = [points[i + 2] - points[i], points[i + 3] - points[i + 1]],
      length = Math.hypot(dx, dz) || 1;
    if (left <= length || i == points.length - 4)
      return {
        x: points[i] + (dx / length) * left,
        z: points[i + 1] + (dz / length) * left,
        dirX: dx / length,
        dirZ: dz / length,
      };
    left -= length;
  }
};
/** The point of a street nearest to a place: { along, away, x, z, dirX, dirZ } */
const nearestOn = ({ points: p }, x, z) => {
  let best = { away: Infinity },
    along = 0;
  for (let i = 2; i < p.length; i += 2) {
    const [dx, dz] = [p[i] - p[i - 2], p[i + 1] - p[i - 1]],
      length = Math.hypot(dx, dz) || 1,
      share = clamp(((x - p[i - 2]) * dx + (z - p[i - 1]) * dz) / length ** 2),
      [px, pz] = [p[i - 2] + dx * share, p[i - 1] + dz * share],
      away = Math.hypot(px - x, pz - z);
    if (away < best.away) best = { away, along: along + share * length, x: px, z: pz, dirX: dx / length, dirZ: dz / length };
    along += length;
  }
  return best;
};
const outlineOf = ({ points: p }) => {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 2) {
    box[0] = Math.min(box[0], p[i]);
    box[1] = Math.min(box[1], p[i + 1]);
    box[2] = Math.max(box[2], p[i]);
    box[3] = Math.max(box[3], p[i + 1]);
  }
  return box;
};

/**
 * What moves in the streets near by: the vehicles of the city, and people on foot. They go on from street to street, keep their distance,
 * stop at red lights, and buses halt at their stops.
 * squares: those of the city that are loaded, with their streets. parked: { kind: 'bus', 'car' or 'rickshaw', x, z, angle } stand there
 * all the time. street: the real signals and bus stops
 */
export function makeTraffic(world, squares, { parked = [], street: furniture = {} } = {}) {
  const { scene, camera, focus, view, rig, quality, makeMaterial, throwShadow, isSmall } = world,
    random = seededRandom(91),
    oneOf = (list) => list[Math.floor(random() * list.length)],
    vehicles = [],
    walkers = [],
    guests = new Set(), // vehicles that somebody drives: { type, x, z, dirX, dirZ, paint }
    signals = makeSignals(world, furniture.signals),
    busStops = makeBusStops(world, furniture.stops),
    sheets = makeSheets(isSmall);
  // role: 'bus', 'car', 'rickshaw', 'two' or 'van', and 'person'. share: how many of its role look like this
  const types = [],
    ofRole = {},
    material = makeMaterial(
      vehicleVertex,
      vehicleFragment,
      { defines: { BOARDS: BOARDS.toFixed(1) } },
      { uSheets: { value: sheets.texture } },
    );
  const addType = ({ make, paints, ...given }) => {
    const { parts, paint, size, measures } = make(),
      place = measures && sheets.add({ paint, size, ...measures }),
      mesh = new THREE.InstancedMesh(join(parts, place), material, MOST);
    mesh.setColorAt(0, new THREE.Color());
    mesh.frustumCulled = false;
    mesh.renderOrder = ORDER.VEHICLES;
    mesh.count = 0;
    scene.add(throwShadow(mesh));
    const type = {
      ...given,
      mesh,
      long: measures ? measures.front - measures.back : 2,
      paints: paints.map((hex) => new THREE.Color(hex)),
    };
    types.push(type);
    (ofRole[type.role] ??= []).push(type);
  };
  PEOPLE.forEach(addType);
  // the vehicles come when the city is on screen
  let isComplete = false;
  world.later.push(async (pause) => {
    for (const type of CITY_SCENE.vehicles.types) {
      addType(type);
      await pause();
    }
    await sheets.paint(pause);
    isComplete = true;
    for (const vehicle of [...guests, ...standing]) dress(vehicle);
  });
  const typeFor = (role) => {
    const list = ofRole[role];
    let pick = random() * list.reduce((sum, { share }) => sum + share, 0);
    return list.find(({ share }) => (pick -= share) <= 0) ?? list[0];
  };
  // no two are quite the same. The shader reads from this, too, which board a bus shows
  const paintFor = ({ paints }) =>
    oneOf(paints)
      .clone()
      .multiplyScalar(0.93 + random() * 0.14);

  const dress = (vehicle) => {
    vehicle.type = typeFor(vehicle.role);
    vehicle.paint = paintFor(vehicle.type);
  };

  let near = [], // the streets near by
    streets = [], // each as often as it weighs
    walks = [], // those very near, for people
    lookedAt = '',
    room = 0, // how many vehicles the streets near by hold
    seenReach = 0, // metres from the middle of the view
    waiting = []; // people at bus stops
  const peopleAt = (stop) =>
    (stop.people ??= Array.from({ length: Math.floor(random() * 5) }, (_, i) => {
      const [along, across] = [i * 0.9 - 2.2 + random() * 0.4, 0.2 + random() * 0.9],
        turn = Math.atan2(stop.wayX, -stop.wayZ) + (random() - 0.5) * 1.6,
        type = typeFor('person');
      return {
        type,
        x: stop.x + along * stop.wayX - across * stop.wayZ,
        z: stop.z + along * stop.wayZ + across * stop.wayX,
        dirX: Math.cos(turn),
        dirZ: Math.sin(turn),
        paint: paintFor(type),
        isStanding: true,
      };
    }));
  const middleAway = ({ points }) => {
    const middle = (points.length >> 2) * 2;
    return Math.hypot(points[middle] - focus.x, points[middle + 1] - focus.z);
  };
  const findStreets = (reach) => {
    const close = [...squares.values()].filter(({ x, z }) => Math.hypot(x - focus.x, z - focus.z) < reach + 720),
      at = [close.length, Math.round(focus.x / 100), Math.round(focus.z / 100), Math.round(reach / 200)].join();
    if (at == lookedAt) return;
    lookedAt = at;
    near = close.flatMap((square) => square.streets);
    const inReach = near.filter((street) => middleAway(street) < reach + street.length / 2);
    streets = inReach.flatMap((street) => Array(weightOf(street)).fill(street));
    room = inReach.reduce(
      (sum, { rank, length }) => sum + (Math.min(length, reach) * Math.max(0.3, 5.2 - rank)) / METRES_EACH,
      0,
    );
    walks = near.filter((street) => middleAway(street) < WALKERS_AROUND + street.length / 2);
    signals.attach(near, nearestOn, placeOn, focus);
    busStops.attach(near, nearestOn, focus);
    waiting = busStops.shown.flatMap(peopleAt);
  };
  // shares of the roles, one after the other. On small streets there are no buses
  const roleFor = (rank) => {
    const mix = Object.entries(CITY_SCENE.vehicles.mix).filter(([role]) => (role != 'bus' && role != 'coach') || rank < 4);
    let pick = random() * mix.reduce((sum, [, share]) => sum + share, 0);
    return mix.find(([, share]) => (pick -= share) <= 0)[0];
  };
  // some vehicles may not drive everywhere
  const { banned } = CITY_SCENE.vehicles,
    allowed = (role, { x, z }) => (role == banned?.role && banned.isIn(x, z) ? banned.instead : role);
  // metres to the left of the middle of the street
  const asideOn = ({ rank, isOneWay, halfWidth }, role) => {
    if (role == 'person')
      return (halfWidth - (rank < 5 ? 0.4 + random() * 0.9 : 0.1 + random() * 0.5)) * (random() < 0.5 ? 1 : -1);
    const half = halfWidth - 3,
      lanes = Math.max(1, Math.floor((half / 3) * (isOneWay ? 2 : 1)));
    let aside = 1.15;
    if (rank <= 4 && isOneWay) aside = half - 1 - (role == 'bus' ? 0 : Math.floor(random() * lanes) * ((2 * half) / lanes));
    else if (rank <= 4) aside = 1.9 + (role == 'bus' ? lanes - 1 : Math.floor(random() * lanes)) * 3;
    return role == 'two' ? aside + random() * 1.6 - 0.4 : aside; // between the lanes
  };
  // puts one somewhere. Returns whether there is a street
  // whether another vehicle is there already
  const isTakenAt = (vehicle, { street, direction, along, aside }, long) =>
    vehicles.some(
      (other) =>
        other !== vehicle &&
        other.street == street &&
        other.direction == direction &&
        Math.abs(other.aside - aside) < 1.9 &&
        Math.abs(other.along - along) < (other.type.long + long) / 2 + 1.8,
    );
  const send = (vehicle, list, isPerson) => {
    // a place in view: long streets go on beyond it
    let street, along;
    for (let i = 0; i < 8; i++) {
      street = oneOf(list);
      if (!street) return false;
      along = random() * street.length;
      const { x, z } = placeOn(street, along);
      if (Math.hypot(x - focus.x, z - focus.z) < (isPerson ? WALKERS_AROUND : seenReach)) break;
    }
    const { rank, isOneWay, length } = street,
      type = typeFor(isPerson ? 'person' : allowed(roleFor(rank), placeOn(street, along))),
      speed = isPerson ? 1 + random() * 0.6 : (type.role == 'bus' ? 6.5 : 7.5) + random() * 5 - rank * 0.5,
      direction = (isOneWay && !isPerson) || random() < 0.5 ? 1 : -1;
    const start = { street, direction, along: direction > 0 ? along : length - along, aside: asideOn(street, type.role) };
    if (!isPerson && isTakenAt(vehicle, start, type.long)) return false; // it tries again with the next picture
    Object.assign(vehicle, {
      ...start,
      type,
      speed,
      now: speed,
      halted: null,
      paint: paintFor(type),
      age: 0,
      place: null,
    });
    return true;
  };
  // the streets that meet at one end of a street: { street, along, dirX, dirZ }
  const meetings = new WeakMap();
  const meetingsAt = (street, atEnd) => {
    const known = meetings.get(street) ?? [];
    meetings.set(street, known);
    if (known[+atEnd]?.of == near) return known[+atEnd].list;
    const p = street.points,
      [x, z] = atEnd ? p.slice(-2) : p,
      list = [];
    for (const other of near) {
      if (other == street) continue;
      const [west, north, east, south] = (other.outline ??= outlineOf(other));
      if (x < west - JUNCTION || x > east + JUNCTION || z < north - JUNCTION || z > south + JUNCTION) continue;
      const point = nearestOn(other, x, z);
      if (point.away < JUNCTION) list.push({ street: other, ...point });
    }
    known[+atEnd] = { of: near, list };
    return list;
  };
  // at the end of a street: over to another one, best straight on
  const turnInto = (vehicle) => {
    const { street, direction, type } = vehicle,
      isPerson = type.role == 'person',
      end = placeOn(street, direction > 0 ? street.length : 0),
      ways = meetingsAt(street, direction > 0).flatMap((way) =>
        [1, -1].map((onwards) => {
          const left = onwards > 0 ? way.street.length - way.along : way.along,
            isAllowed =
              left > 14 &&
              (onwards > 0 || !way.street.isOneWay || isPerson) &&
              ((type.role != 'bus' && type.role != 'coach') || way.street.rank < 5),
            straight = (end.dirX * way.dirX + end.dirZ * way.dirZ) * direction * onwards;
          return { ...way, onwards, weight: isAllowed && straight > -0.8 ? 0.15 + Math.max(0, straight) ** 2 : 0 };
        }),
      );
    let pick = random() * ways.reduce((sum, { weight }) => sum + weight, 0);
    const way = ways.find(({ weight }) => weight && (pick -= weight) <= 0);
    if (!way) {
      if (street.isOneWay && !isPerson) return false;
      Object.assign(vehicle, { direction: -direction, along: 0 }); // a dead end
      return true;
    }
    const next = {
      street: way.street,
      direction: way.onwards,
      along: way.onwards > 0 ? way.along : way.street.length - way.along,
    };
    // not into somebody who stands there, but nobody waits for ever
    vehicle.patience = (vehicle.patience ?? 0) + 1;
    if (!isPerson && vehicle.patience < 300 && isTakenAt(vehicle, { ...next, aside: vehicle.aside }, type.long)) {
      Object.assign(vehicle, { along: street.length, now: 0 });
      return true;
    }
    vehicle.patience = 0;
    Object.assign(vehicle, next);
    vehicle.aside = asideOn(way.street, type.role);
    vehicle.halted = null;
    return true;
  };

  const standing = parked.map(({ kind, x, z, angle }) => ({
    role: kind,
    x,
    z,
    dirX: Math.cos(angle),
    dirZ: Math.sin(angle),
    isStanding: true,
  }));
  const matrix = new THREE.Matrix4(),
    turned = new THREE.Quaternion(),
    place = new THREE.Vector3(),
    size = new THREE.Vector3();
  const put = ({ type, x, z, dirX, dirZ, paint, isStanding, now }, scale = 1) => {
    const { mesh } = type;
    if (mesh.count >= MOST) return;
    place.set(x, liftAt(x, z) + (isStanding || now < 0.05 ? 0.02 : 0.03), z); // the shader tells by the last centimetres what moves
    turned.setFromAxisAngle(UP, Math.atan2(-dirZ, dirX));
    mesh.setMatrixAt(mesh.count, matrix.compose(place, turned, size.setScalar(scale)));
    mesh.setColorAt(mesh.count, paint);
    mesh.count++;
  };
  // one after the other in each lane: who drives behind whom. The first one of a lane has nobody ahead
  const lanes = new Map();
  const findLeaders = () => {
    lanes.clear();
    for (const vehicle of vehicles) {
      if (!vehicle.street) continue;
      const lane = `${(vehicle.street.id ??= ++lastId)},${vehicle.direction},${Math.round(vehicle.aside / 2.2)}`;
      if (!lanes.has(lane)) lanes.set(lane, []);
      lanes.get(lane).push(vehicle);
    }
    for (const lane of lanes.values()) {
      lane.sort((a, b) => b.along - a.along);
      lane.forEach((vehicle, i) => (vehicle.leader = lane[i - 1]));
    }
  };
  let lastId = 0;
  // how fast it may go: not into the one ahead, not over a red light, and a bus lets people in
  const safeSpeed = (vehicle, dt) => {
    const { street, direction, along, type, leader, speed } = vehicle,
      nose = along + type.long / 2,
      upTo = (metres) => Math.max(0, metres / 1.3);
    let fastest = speed;
    if (leader) fastest = Math.min(fastest, upTo(leader.along - leader.type.long / 2 - nose - 2));
    if (vehicle.isWatched) return Math.max(fastest, 0);
    for (const { along: at, forwards, phase } of street.signals ?? []) {
      if (forwards != direction) continue;
      const left = (direction > 0 ? at : street.length - at) - nose;
      if (left > -2 && left < 45 && !signals.isOpen(phase)) fastest = Math.min(fastest, upTo(left));
    }
    if (type.role == 'bus')
      for (const stop of street.stops ?? []) {
        if (stop.forwards != direction || vehicle.halted == stop) continue;
        const left = (direction > 0 ? stop.along : street.length - stop.along) - along;
        if (left < -3 || left > 40) continue;
        fastest = Math.min(fastest, Math.max(left > 1 ? 0.6 : 0, upTo(left - 0.6)));
        if (left > 1) continue;
        vehicle.waited = (vehicle.waited ?? 0) + dt;
        if (vehicle.waited > WAITING) Object.assign(vehicle, { halted: stop, waited: 0 });
      }
    return fastest;
  };
  // moves one on, softly around corners. Returns false at the end of a street that leads nowhere
  const step = (vehicle, dt) => {
    const isPerson = vehicle.type.role == 'person';
    if (!isPerson) vehicle.now += clamp(safeSpeed(vehicle, dt) - vehicle.now, -7 * dt, 2.4 * dt);
    vehicle.along += vehicle.now * dt;
    if (vehicle.along > vehicle.street.length && !turnInto(vehicle)) {
      if (!vehicle.isWatched) return false;
      Object.assign(vehicle, { along: 0, direction: -vehicle.direction }); // the camera is with it, so it turns round
    }
    vehicle.age += dt;
    const { street, direction, along, aside } = vehicle,
      { x, z, dirX, dirZ } = placeOn(street, direction > 0 ? along : street.length - along),
      [ahead, side] = [dirX * direction, dirZ * direction],
      goal = { x: x + side * aside, z: z - ahead * aside },
      share = isPerson ? Math.min(1, dt * 2) : Math.min(1, dt * (0.4 + vehicle.now * 0.36)), // who stands does not turn
      at = (vehicle.place ??= { ...goal, dirX: ahead, dirZ: side });
    at.x += ahead * vehicle.now * dt * (1 - share) + (goal.x - at.x) * share;
    at.z += side * vehicle.now * dt * (1 - share) + (goal.z - at.z) * share;
    if (vehicle.now < 0.1) return true;
    const [toX, toZ] = [at.dirX + (ahead - at.dirX) * share, at.dirZ + (side - at.dirZ) * share],
      length = Math.hypot(toX, toZ);
    if (length > 0.05) Object.assign(at, { dirX: toX / length, dirZ: toZ / length });
    else Object.assign(at, { dirX: -side, dirZ: ahead }); // turns round
    return true;
  };
  const fill = (crowd, wanted, list, isPerson) => {
    while (crowd.length < Math.floor(wanted)) {
      const vehicle = {};
      if (!send(vehicle, list, isPerson)) break;
      crowd.push(vehicle);
    }
    if (crowd.length > wanted) crowd.length = Math.floor(wanted);
  };
  const move = (crowd, dt, reach, list, isPerson) => {
    for (const vehicle of crowd) {
      const { x, z } = vehicle.place ?? focus,
        isFar = Math.hypot(x - focus.x, z - focus.z) > reach && !vehicle.isWatched;
      if ((isFar || !step(vehicle, dt)) && !(send(vehicle, list, isPerson) && step(vehicle, 0))) continue;
      put({ ...vehicle, ...vehicle.place }, Math.min(1, 0.05 + vehicle.age * 1.4)); // new ones grow
    }
  };
  const draw = (dt) => {
    if (!isComplete) return;
    const height = camera.position.y,
      isInStreet = rig.free && height < 60,
      reach = isInStreet ? 330 : clamp(view.d * 1.1, 260, 1500), // the closer the view, the denser the streets
      isLow = height < HIGHEST;
    seenReach = reach;
    if (isLow) findStreets(reach);
    fill(vehicles, isLow ? Math.min(quality.cars, room) : 0, streets, false);
    fill(walkers, height < WALKERS_FROM ? Math.min(quality.cars * 0.8, walks.length * 9) : 0, walks, true);

    for (const { mesh } of types) mesh.count = 0;
    for (const guest of guests) put(guest);
    findLeaders();
    move(vehicles, dt, reach * 1.3 + 40, streets, false);
    move(walkers, dt, WALKERS_AROUND + 90, walks, true);
    if (isLow && quality.cars)
      for (const vehicle of standing) if (Math.hypot(vehicle.x - focus.x, vehicle.z - focus.z) < reach) put(vehicle);
    if (isLow && height < WALKERS_FROM) waiting.forEach((one) => put(one));
    signals.draw();
    busStops.draw();
    for (const { mesh } of types) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    }
  };
  return {
    draw,
    /** The street nearest to a place: { x, z, dirX, dirZ, halfWidth, away } or null */
    streetNear(x, z) {
      let best = null;
      for (const square of squares.values()) {
        if (Math.max(Math.abs(square.x - x), Math.abs(square.z - z)) > 900) continue;
        for (const street of square.streets) {
          const point = nearestOn(street, x, z);
          if (!best || point.away < best.away) best = { ...point, halfWidth: street.halfWidth };
        }
      }
      return best;
    },
    signals,
    ...(import.meta.env.DEV && { types, guests, vehicles, busStops }),
    /** A vehicle to follow, by its role: it stays near. The one closest to a place, or a new one there */
    watch(role, x, z) {
      if (!isComplete) return null;
      const awayFrom = ({ place: at }) => (at ? Math.hypot(at.x - x, at.z - z) : Infinity);
      let vehicle = vehicles.filter((one) => one.type.role == role && one.place).sort((a, b) => awayFrom(a) - awayFrom(b))[0];
      if (!vehicle) {
        const street = near.filter(({ rank }) => rank < (role == 'bus' ? 5 : 6)).sort((a, b) => middleAway(a) - middleAway(b))[0];
        if (!street) return null;
        const type = typeFor(role);
        vehicle = { street, direction: 1, along: street.length / 2, type, speed: 8, now: 8, paint: paintFor(type), age: 1 };
        vehicle.aside = asideOn(street, role);
        vehicles.unshift(vehicle);
        step(vehicle, 0);
      }
      vehicles.splice(vehicles.indexOf(vehicle), 1);
      vehicles.unshift(vehicle); // the last ones go first when there are too many
      vehicle.isWatched = true;
      return vehicle;
    },
    /** One that somebody drives. Change its x, z, dirX and dirZ. Returns it, and what to call when it goes */
    addGuest(role) {
      const guest = { role, x: 0, z: 0, dirX: 1, dirZ: 0 };
      if (isComplete) dress(guest);
      guests.add(guest);
      return { guest, remove: () => guests.delete(guest) };
    },
  };
}

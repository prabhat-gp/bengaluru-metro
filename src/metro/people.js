import * as THREE from 'three';
import { CAR } from '../engine/measures.js';
import { besideColumn, makeCrowd } from './crowd.js';
import { makePerson } from './person-model.js';
import personVertex from './shaders/person.vert.glsl?raw';
import personFragment from './shaders/person.frag.glsl?raw';
import shadowVertex from './shaders/foot-shadow.vert.glsl?raw';
import shadowFragment from './shaders/foot-shadow.frag.glsl?raw';

const DAY = 86400,
  NIGHT_END = 10800, // until 3 at night the trains of the evening before are running
  FASTEST = 12, // times real time: nobody is drawn on a faster clock
  STEP = 0.68, // metres
  EARLY = 900, // seconds: people come to the platform a quarter of an hour before
  FLOOR = 1.05; // metres above the rails

/** People on the platforms. Some wait and get on when the doors open, others get off and walk to the stairs. Only at the nearest stations */
export function makePeople(world) {
  const { planner, tracks, pointAt, platforms, tunnels, stopTimes, uUnderground } = world,
    { clock, camera, view, quality, isSmall, makeMaterial, addMesh, groundPaint } = world,
    MOST = isSmall ? 110 : 220,
    // from the middle of the train, in the direction it goes
    DOORS = [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].flatMap((car) => [-7.33, -2.41, 2.51, 7.43].map((door) => car * CAR + door));

  const numbers = (size) =>
      new THREE.InstancedBufferAttribute(new Float32Array(MOST * size), size).setUsage(THREE.DynamicDrawUsage),
    places = numbers(4), // and the direction they look in
    steps = numbers(4), // where in the step, how wide the steps are, clothes, size
    clothes = numbers(3);
  const bodies = makePerson();
  bodies.setAttribute('aPlace', places);
  bodies.setAttribute('aStep', steps);
  bodies.setAttribute('aColours', clothes);
  const shadows = new THREE.InstancedBufferGeometry();
  shadows.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
  shadows.setIndex([0, 2, 1, 0, 3, 2]);
  shadows.setAttribute('aPlace', places);
  const meshes = [
    addMesh(bodies, makeMaterial(personVertex, personFragment, { side: THREE.DoubleSide }, { uUnderground }), 46),
    addMesh(shadows, makeMaterial(shadowVertex, shadowFragment, { ...groundPaint, depthTest: true }), 45.5),
  ];
  for (const mesh of meshes) {
    mesh.layers.enable(1);
    mesh.visible = false;
  }

  const trainLists = new Map();
  // the trains that stop at a platform on one day, in order
  const trainsAt = ({ station, line, direction }, day) => {
    const key = [station, line, direction, day].join();
    if (!trainLists.has(key)) {
      if (trainLists.size > 24) trainLists.clear();
      const trains = [];
      for (const { pattern, start } of planner.runsOf(planner.serviceOf(day))) {
        const stop = pattern.l == line && pattern.direction == direction ? pattern.s.indexOf(station) : -1;
        if (stop < 0) continue;
        const [arrival, departure] = stopTimes(pattern, stop).map((time) => time + start);
        trains.push({ arrival, departure, isFirst: stop == 0, isLast: stop == pattern.s.length - 1 });
      }
      trainLists.set(
        key,
        trains.sort((a, b) => a.arrival - b.arrival),
      );
    }
    return trainLists.get(key);
  };
  const sides = new Map();
  // one side of a station: what a crowd needs to know, and put(), which turns a place on the platform into one in the city
  const sideOf = (platform, direction) => {
    const { station, line, lineIndex } = platform,
      key = [station, line, direction].join();
    if (sides.has(key)) return sides.get(key);
    const track = tracks[line],
      stationAt = track.stationAt[station],
      isIsland = track.islands.includes(stationAt),
      isBelow = platform.y < -5,
      hall = isBelow && tunnels.halls.find((h) => h.station == station && h.line == line),
      middle = hall ? (track.lengths[hall.middle] - stationAt) * direction : 0, // the hall is built from whole pieces of the track
      edge = isIsland ? -4.2 : 3.6,
      turn = isIsland ? -1 : 1;
    const poseAt = (along) => {
      if (!isBelow) {
        const [dirX, dirZ] = [platform.dirX * direction, platform.dirZ * direction];
        return { x: platform.x + dirX * along, y: platform.y, z: platform.z + dirZ * along, dirX, dirZ };
      }
      const here = pointAt(track, stationAt + along * direction, {}),
        next = pointAt(track, stationAt + (along + 1) * direction, {}),
        length = Math.hypot(next.x - here.x, next.z - here.z) || 1;
      return { ...here, dirX: (next.x - here.x) / length, dirZ: (next.z - here.z) / length };
    };
    const put = (along, out, height) => {
      const { x, y, z, dirX, dirZ } = poseAt(along),
        aside = turn * (edge + out);
      return { x: x + dirZ * aside, y: y + FLOOR + height, z: z - dirX * aside, dirX, dirZ };
    };
    const side = { station, line, lineIndex, direction, isIsland, isBelow, middle, turn, put, people: [], peopleFor: null };
    sides.set(key, side);
    return side;
  };
  // the people of the last train that came in, and of the next one
  const updateCrowd = (side, day, time) => {
    const trains = trainsAt(side, day);
    if (!trains.length) return false;
    const found = trains.findIndex(({ arrival }) => arrival > time),
      next = found < 0 ? trains.length : found,
      isSoon = Boolean(trains[next]) && trains[next].arrival - time < EARLY,
      key = [day, next, isSoon].join();
    if (side.peopleFor == key) return true;
    side.peopleFor = key;
    side.people = [next - 1, next].flatMap((number) => {
      const train = trains[number];
      if (!train || train.arrival - time >= EARLY || time - train.departure >= 90) return [];
      return makeCrowd(side, day, number, trains[number - 1]?.departure, train, {
        doors: DOORS,
        isInterchange: planner.stations[side.station].lines.length > 1,
        share: isSmall ? 0.6 : 1,
      });
    });
    return true;
  };

  let count = 0;
  const walkNow = ({ comesAt, boardsAt, walk, boarding, speed }, time) => {
    const walked = (time - comesAt) * speed;
    if (walked < walk.length) return { walk, walked };
    if (!boarding) return null; // up or down the stairs and away
    if (time <= boardsAt) return { walk, walked, isWaiting: true };
    const boarded = (time - boardsAt) * speed;
    return boarded < boarding.length ? { walk: boarding, walked: boarded } : null;
  };
  const drawPerson = (side, person, time) => {
    const { put, turn } = side;
    const now = count < MOST && time >= person.comesAt && walkNow(person, time);
    if (!now) return;
    const { points, lengths } = now.walk;
    let i = 1;
    while (i < lengths.length - 1 && lengths[i] < now.walked) i++;
    const [from, to] = [points[i - 1], points[i]],
      share = Math.min(1, (now.walked - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1)),
      [on, off, height] = from.map((value, axis) => value + (to[axis] - value) * share),
      { x, y, z, dirX, dirZ } = put(...besideColumn(side, on, off), height),
      // the way they go, or towards the track
      along = now.isWaiting ? Math.sin(person.facing) : to[0] - from[0],
      out = now.isWaiting ? -Math.cos(person.facing) : to[1] - from[1],
      dx = dirX * along + dirZ * turn * out,
      dz = dirZ * along - dirX * turn * out;
    places.array.set([x, y, z, Math.atan2(-dz, dx)], count * 4);
    const step = now.isWaiting ? [person.pose, 0] : [(now.walked / STEP) * Math.PI, 1];
    steps.array.set([...step, person.wear, person.size], count * 4);
    clothes.array.set([person.top, person.trousers, person.skin], count * 3);
    count++;
  };
  const nearestPlatforms = () => {
    const { x, y, z } = camera.position,
      reach = quality.level > 3 ? 120 : 260;
    return Object.values(platforms)
      .flat()
      .filter((platform) => platform.y < 0 == y < 0)
      .map((platform) => ({ platform, away: Math.hypot(platform.x - x, platform.y - y, platform.z - z) }))
      .filter(({ away }) => away < reach)
      .sort((a, b) => a.away - b.away)
      .slice(0, 2)
      .map(({ platform }) => platform);
  };
  const update = () => {
    count = 0;
    if ((view.d < 620 || camera.position.y < 0) && clock.speed <= FASTEST) {
      const isLate = clock.t < NIGHT_END,
        day = isLate ? clock.day - 1 : clock.day,
        time = isLate ? clock.t + DAY : clock.t;
      for (const platform of nearestPlatforms())
        for (const direction of [1, -1]) {
          const side = sideOf(platform, direction);
          if (!updateCrowd(side, day, time)) continue;
          for (const person of side.people) drawPerson(side, person, time);
        }
    }
    bodies.instanceCount = shadows.instanceCount = count;
    for (const mesh of meshes) mesh.visible = count > 0;
    if (count) places.needsUpdate = steps.needsUpdate = clothes.needsUpdate = true;
  };
  return { update, count: () => count };
}

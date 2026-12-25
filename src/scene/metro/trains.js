import * as THREE from 'three';
import { clamp, rideShare, smooth } from '../math.js';
import { CAR, HALF_HALL, MOUTH, ORDER } from '../measures.js';
import { READY, beyond, isTurned, planTurns, sideBeyond } from './turns.js';
import { readCars } from './car-model.js';
import { makeCapsules } from './capsules.js';
import carVertex from '../shaders/car.vert.glsl?raw';
import carFragment from '../shaders/car.frag.glsl?raw';

const CARS = 6,
  MOST_CARS = 420, // of each kind
  DETAILED = 340, // metres: from further away the simple cars are enough
  // the front of the trains of a line, and which of the painted ones it is
  FRONTS = { PURPLE: ['round', 0], GREEN: ['round', 0], YELLOW: ['slanted', 1], PINK: ['slanted', 2] },
  WHITE_LIGHT = [0.85, 0.82, 0.74],
  RED_LIGHT = [0.75, 0.05, 0.03],
  BEAM = [0.5, 0.46, 0.38],
  DOORS_OPEN = 26, // seconds before the first departure, and after the last arrival
  UP = new THREE.Vector3(0, 1, 0),
  SIDEWAYS = new THREE.Vector3(0, 0, 1);

/** The trains: where each one is by the timetable, and drawing them */
export function makeTrains(world) {
  const { network, planner, makeMaterial, scene, camera, textures, clock, view, rig, shown } = world,
    { tracks, pointAt, soften, laneAt } = world,
    drawnTrains = [];
  let running = [], // { run, offset }: the trains to be seen
    lookedUp = { day: -1, t: -Infinity };

  for (const pattern of network.pat) {
    pattern.distances = pattern.s.map((station) => tracks[pattern.l].stationAt[station]);
    pattern.direction = Math.sign(pattern.distances.at(-1) - pattern.distances[0]);
  }

  // When a train stands at a stop of its trip: [comes, leaves], in seconds after the start of the trip. It stands ready before the first
  // one, and at the last one its doors close before it rolls away. The timetable has other numbers for the two ends
  const stopTimes = ({ a: arrivals, d: departures }, i) => [
    i ? arrivals[i] : departures[0] - DOORS_OPEN,
    i < arrivals.length - 1 ? departures[i] : arrivals[i] + DOORS_OPEN,
  ];
  // how far its doors are open, 0 to 1, and at which stop
  const doorsOf = ({ pattern, start }, time) => {
    const elapsed = time - start,
      soft = (seconds) => smooth(clamp(seconds / 1.8));
    for (let i = 0; i < pattern.s.length; i++) {
      const [comes, leaves] = stopTimes(pattern, i);
      if (elapsed < comes) break;
      if (elapsed <= leaves) return { open: soft(elapsed - comes - 1) * soft(leaves - 1.6 - elapsed), stop: i };
    }
    return { open: 0, stop: 0 };
  };
  /** Metres along its line, for the middle of the train */
  const positionOn = (run, time) => {
    const { a: arrivals, d: departures, distances, direction } = run.pattern,
      outside = beyond(run, time);
    if (outside) return (outside > 0 ? distances.at(-1) : distances[0]) + direction * outside;
    const elapsed = time - run.start;
    let i = 0;
    while (i < departures.length - 1 && arrivals[i + 1] <= elapsed) i++;
    if (i >= departures.length - 1) return distances.at(-1);
    if (elapsed <= departures[i]) return distances[i];
    const duration = arrivals[i + 1] - departures[i],
      share = rideShare((elapsed - departures[i]) / duration, Math.min(0.3, 18 / duration));
    return distances[i] + (distances[i + 1] - distances[i]) * share;
  };
  /** How far to its side of the line a car runs. outside: metres the train is beyond its last station, or before its first one */
  const laneOf = (run, time, along, outside = beyond(run, time)) => {
    const { l: line, distances, direction } = run.pattern,
      lane = laneAt(tracks[line], along);
    if (!outside) return lane;
    return lane * sideBeyond(run, time, direction * (outside > 0 ? along - distances.at(-1) : distances[0] - along));
  };
  /** 1 or -1: which way it goes along the line at the moment */
  const directionOf = (run, time) => (isTurned(run, time) ? -run.pattern.direction : run.pattern.direction);

  // the trains on a trip, and those that have just ended one or are about to start one
  const lookUp = () => {
    for (const day of [clock.day, clock.day - 1]) planTurns(planner.runsOf(planner.serviceOf(day)), network.lines);
    running = planner.running(clock.day, clock.t, ({ before, after }) => [before.since - 3, after.until]);
    lookedUp = { day: clock.day, t: clock.t };
  };

  const uUnderground = { value: 0 },
    carMaterial = makeMaterial(
      carVertex,
      carFragment,
      { side: THREE.DoubleSide, defines: { IS_TAIL: 'step(1.5, vTrack.y)' } },
      { uSkin: { value: textures.train() }, uUnderground },
    );
  const models = readCars(world.data.train);
  const makeCars = (name) => {
    const mesh = new THREE.InstancedMesh(models[name], carMaterial, MOST_CARS),
      numbers = (size) =>
        new THREE.InstancedBufferAttribute(new Float32Array(MOST_CARS * size), size).setUsage(THREE.DynamicDrawUsage),
      [colours, states] = [numbers(4), numbers(4)];
    mesh.geometry.setAttribute('aLineColour', colours);
    mesh.geometry.setAttribute('aState', states);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.layers.enable(1);
    scene.add(world.throwShadow(mesh));
    return { mesh, colours, states };
  };
  const cars = Object.fromEntries(Object.keys(models).map((name) => [name, makeCars(name)])),
    capsules = makeCapsules(world),
    turned = new THREE.Quaternion(),
    leaning = new THREE.Quaternion(),
    place = new THREE.Vector3(),
    size = new THREE.Vector3(),
    matrix = new THREE.Matrix4();

  // how much of a car is in the hall of a station below the ground, 0 to 1
  const shareInHall = (track, along) => {
    const { halls } = world.tunnels;
    return halls.reduce((most, hall) => {
      if (hall.track != track) return most;
      return Math.max(most, Math.min(1, (HALF_HALL + 4 - Math.abs(along - track.lengths[hall.middle])) / 9));
    }, 0);
  };
  const addCar = (train, i, isBelow) => {
    const { run, time, track, along, direction, outside, isTurnedNow, scale, open, isFollowed, isDetailed } = train;
    if (isFollowed && rig.cabShare > 0.5 && i == 0) return; // the camera is in it
    const middle = along + direction * (2.5 - i) * CAR * scale,
      half = CAR * 0.33 * scale,
      front = pointAt(track, middle + direction * half, {}),
      back = pointAt(track, middle - direction * half, {});
    if (isBelow ? Math.min(front.y, back.y) > 0 : Math.max(front.y, back.y) < MOUTH) return;
    const isEnd = i == 0 || i == CARS - 1,
      isLast = i == CARS - 1,
      [face, look] = FRONTS[run.pattern.l] ?? FRONTS.PURPLE,
      { mesh, colours, states } = cars[(isEnd ? face : 'middle') + (isDetailed ? '' : ' far')];
    if (mesh.count >= MOST_CARS) return;

    let dx = front.x - back.x,
      dz = front.z - back.z;
    const dy = front.y - back.y,
      length = Math.hypot(dx, dz) || 1,
      side = laneOf(run, time, middle, outside) * scale;
    if (outside || track.islands.length) {
      // the track moves to the side here, and the car turns with it
      const [sideFront, sideBack] = [half, -half].map((d) => laneOf(run, time, middle + direction * d, outside)),
        drift = (sideFront - sideBack) / length;
      if (drift) [dx, dz] = [dx + dz * drift, dz - dx * drift];
    }
    turned.setFromAxisAngle(UP, Math.atan2(-dz, dx) + (isLast ? Math.PI : 0));
    if (Math.abs(dy) > 0.05) turned.multiply(leaning.setFromAxisAngle(SIDEWAYS, Math.atan2(dy, length) * (isLast ? -1 : 1)));
    place.set(
      (front.x + back.x) / 2 + (dz / length) * side,
      (front.y + back.y) / 2 + 0.22,
      (front.z + back.z) / 2 - (dx / length) * side,
    );
    if (isEnd && isDetailed && !isBelow) {
      const isLit = i == (isTurnedNow ? CARS - 1 : 0),
        [ax, az] = [(dx / length) * (i ? -1 : 1), (dz / length) * (i ? -1 : 1)], // out of this end of the train
        colour = isLit ? WHITE_LIGHT : RED_LIGHT;
      for (const z of [-1, 1])
        world.addGlow(place.x + ax * 10.4 - az * z, place.y + 1.32, place.z + az * 10.4 + ax * z, isLit ? 2.6 : 1.5, colour);
      if (isLit) world.addGlow(place.x + ax * 11, place.y + 0.2, place.z + az * 11, 46, BEAM, Math.atan2(az, ax));
    }
    const at = mesh.count++,
      hasRedLights = i == (isTurnedNow ? 0 : CARS - 1),
      { r, g, b } = track.colour,
      facing = isLast ? -1 : 1;
    mesh.setMatrixAt(at, matrix.compose(place, turned, size.setScalar(scale)));
    colours.setXYZW(at, r, g, b, look);
    states.setXYZW(
      at,
      middle,
      direction * facing,
      (isBelow ? Math.min(0.98, shareInHall(track, middle)) : 0) + (hasRedLights ? 2 : 0),
      open * facing,
    );
  };
  const addTrain = (train, isBelow) => {
    const { run, offset } = train,
      time = clock.t + offset;
    if (time < run.before.since || time >= run.after.until) return;
    const track = tracks[run.line],
      along = positionOn(run, time),
      { direction } = run.pattern,
      outside = beyond(run, time),
      here = pointAt(track, along, {}),
      away = Math.hypot(here.x - camera.position.x, here.y - camera.position.y, here.z - camera.position.z),
      isFollowed = rig.following?.run == run,
      isYours = isFollowed || shown.tripRuns.has(run),
      reach = Math.max(5200, view.d * 2.6);
    let opacity = 1; // of the capsule
    if (!(isFollowed && here.y < -3 && view.d > 260)) {
      opacity = clamp((away - 2600) / 1200) * clamp(((reach - away) / reach) * 3);
      if (outside && !isYours) opacity *= Math.max(0, 1 - Math.abs(outside) / 130); // on the turning track only from close by
    }
    soften(track, here);
    const isHidden = rig.following && view.d < 2000 && !isFollowed && here.y < 0,
      isCapsule = opacity > 0 && !capsules.isFull() && !isHidden && !shown.isPlan,
      isNear = away < 3600 && here.y < MOUTH == isBelow;
    drawnTrains.push({
      train,
      track,
      along,
      ...here,
      canBePicked: outside <= 0 && ((isCapsule && opacity > 0.3) || isNear),
    });
    if (isCapsule) capsules.add(here, soften(track, pointAt(track, along + direction * 40, {})), { track, isYours, opacity });
    if (away > 4200) return;
    const { open, stop } = away < 700 ? doorsOf(run, time) : { open: 0, stop: 0 },
      isIsland = open && track.islands.includes(track.stationAt[run.pattern.s[stop]]),
      car = {
        run,
        time,
        track,
        along,
        direction,
        outside,
        isFollowed,
        isDetailed: away < DETAILED,
        isTurnedNow: isTurned(run, time),
        scale: clamp(away / 1500, 1, 2.6),
        open: isIsland ? open : -open, // the platform is between the tracks, or outside them
      };
    for (let i = 0; i < CARS; i++) addCar(car, i, isBelow);
  };
  const draw = (isBelow) => {
    uUnderground.value = isBelow ? 1 : 0;
    drawnTrains.length = 0;
    capsules.clear();
    for (const { mesh } of Object.values(cars)) {
      mesh.count = 0;
      mesh.renderOrder = world.hasVeil ? ORDER.TRAINS_OVER_VEIL : ORDER.TRAINS;
    }
    for (const train of running) addTrain(train, isBelow);
    for (const { mesh, colours, states } of Object.values(cars)) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = colours.needsUpdate = states.needsUpdate = true;
    }
    capsules.show();
  };

  /** For the panel: where a train is going, its next stop, and when it gets there */
  const describe = ({ run, offset }) => {
    const time = clock.t + offset,
      { pattern, start, end, line, after } = run,
      { s: stops, a: arrivals, d: departures } = pattern,
      elapsed = time - start,
      stationOf = (stop) => planner.stations[stops[stop]];
    let i = 0;
    while (i < stops.length - 1 && arrivals[i] <= elapsed) i++;
    const last = Math.max(0, i - 1),
      isAtFirst = !i && elapsed >= -READY,
      isStanding = i > 0 && elapsed >= arrivals[last] && elapsed <= departures[last];
    return {
      line,
      to: stationOf(stops.length - 1),
      i,
      next: stationOf(i),
      at: time >= end ? stationOf(stops.length - 1) : isAtFirst || isStanding ? stationOf(last) : null,
      since: i ? elapsed - departures[last] : 0, // seconds since it left a station
      eta: Math.max(0, (i ? arrivals[i] : -READY) - elapsed),
      isUnderground: pointAt(tracks[line], positionOn(run, time), {}).y < -3,
      hasEnded: Boolean(after) && time >= after.at, // the doors have closed, and it rolls to the turning track
      nextTrain: after?.next && { run: after.next, offset }, // the trip it comes back on
    };
  };

  Object.assign(world, { positionOn, laneOf, directionOf, stopTimes, drawnTrains, uUnderground });
  return {
    draw,
    describe,
    count: () => drawnTrains.length,
    update() {
      if (clock.day != lookedUp.day || Math.abs(clock.t - lookedUp.t) > 2) lookUp();
    },
    /** After the clock was moved by hand */
    forget() {
      lookedUp.t = -Infinity;
    },
  };
}

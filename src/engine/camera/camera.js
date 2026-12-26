import * as THREE from 'three';
import { clamp, smooth, wrapAngle } from '../math.js';
import { floorAt } from '../city/bridges.js';
import { makeFlight, minTilt, shiftFlight, stepFlight } from './flight.js';
import { makeFraming } from './framing.js';
import { makeWatch } from './watch.js';
import { makeFree } from './free.js';
import { makeTour } from './tour.js';
import { CAR, LANE, MOUTH } from '../measures.js';

const BOUNDS = { west: -30000, east: 34000, north: -38000, south: 36000 },
  NEAREST = 24, // metres
  LOWEST = 3.5,
  AHEAD = 60, // metres along the line, to tell its direction
  LOOK_AHEAD = 45, // metres: where a driver looks
  CHECK_EVERY = 350, // milliseconds
  CAREFUL = 900, // metres: from further away nothing is in the way
  NEAR_CAMERA = 60,
  GAP = 6, // metres between the camera and what stands around it
  IN_CAB = 240,
  GLIDE = 2600, // milliseconds
  LEAD = 45, // metres from the middle of the train towards its front: there the camera looks on a ride
  REST = 8000, // after the last touch
  // seconds
  CUT = 0.2, // until the picture is black, and as long until it is back
  FIRST_SHOT = 6,
  LOOK_BEFORE = 1.2,
  TRY_AGAIN = 4,
  CAMERA_ANGLE = 42,
  TUNNEL_ANGLE = 58,
  CAB_ANGLE = 56;

/** What the camera is doing. makeCamera adds the functions that move it */
export const newRig = () => ({
  flight: null, // a move to another view
  // the train it follows: { run, offset }, and heading, share (how far the view has gone over to it), x, y, z, along (metres on its line)
  following: null,
  lastFollowed: null,
  hasJumped: false, // the train is somewhere else at once
  isRiding: false, // you are on the train: the camera stays behind it and looks where it goes
  lead: 0, // metres in front of the middle of the train that it looks at
  free: null, // the camera on its own way, see free.js. Null while it looks at the map
  tour: null, // from landmark to landmark, see tour.js
  driverView: false,
  cabShare: 0, // how near the camera is to the driver's seat
  cutaway: false, // looks into an underground station
  shot: null, // what it shows below the ground
  depth: 0, // above 0.5 the camera is below the ground
  depthGoal: 0,
  lift: 0, // the tilt it needs to look over the houses
  liftGoal: 0,
  floor: 0, // how high the square on pillars is that you look at
  slide: [0, 0], // pixels a frame: the map goes on moving a little after a drag
  pointers: new Map(),
  touched: 0, // when somebody last moved the map
  busyUntil: 0,
  checkedAt: 0,
  near: [], // what stands around the camera
  raise: 0, // metres it is higher than wanted, to keep out of it
  filmed: null, // the shot of the train: { run, left (seconds), turn, look, next }
  cut: null, // to another view: { next, time }
  darkness: 0, // of the picture, during a cut
  directedAt: 0,
  maxDistance: 110000, // more on narrow screens, so the whole district fits
  shiftX: 0, // how far the middle of the picture is moved aside for the panel, as a share of the screen
  shiftY: 0,
  shiftXNow: 0,
  shiftYNow: 0,
});

/** The camera: flying to a view, turning and zooming, following a train outside, through tunnels and from the driver's seat */
export function makeCamera(world) {
  const { screen, camera, view, clock, rig, frustum, viewProjection, focus, pixelSize } = world,
    { tracks, pointAt, islandOffset, positionOn, laneOf, directionOf } = world,
    HALF_TRAIN = CAR * 3,
    look = new THREE.Vector3(), // the point it looks at
    point = new THREE.Vector3();

  const timeOf = ({ offset }) => clock.t + offset;
  const trackOf = ({ run }) => tracks[run.line];
  // a place on a line, with the direction from there to a point `span` metres further
  const poseAt = (track, along, span) => {
    const here = pointAt(track, along, {}),
      next = pointAt(track, along + span, {}),
      length = Math.hypot(next.x - here.x, next.z - here.z) || 1;
    return { ...here, next, dirX: (next.x - here.x) / length, dirZ: (next.z - here.z) / length };
  };
  const headingAt = (track, along, direction) => {
    const { x, z, next } = poseAt(track, along, direction * AHEAD);
    return Math.atan2(-(next.x - x), -(next.z - z));
  };

  const keepInBounds = () => {
    view.d = clamp(view.d, NEAREST, rig.maxDistance);
    view.p = clamp(view.p, minTilt(view.d), 1.5);
    view.x = clamp(view.x, BOUNDS.west, BOUNDS.east);
    view.z = clamp(view.z, BOUNDS.north, BOUNDS.south);
  };
  const goTo = (target, ms) => {
    rig.slide = [0, 0];
    const to = { ...view, ...target, y: target.y || 0 };
    if (ms !== undefined && ms < 20) {
      Object.assign(view, to);
      rig.flight = null;
      world.nextPlace = null;
      return;
    }
    const before = rig.flight;
    rig.flight = makeFlight({ ...view }, to, ms);
    if (before && before.time < before.duration * 0.97) rig.flight.before = before;
    world.nextPlace = to.d < 9000 ? (rig.following ? placeOf(rig.following) : to) : null;
  };
  const fly = (dt) => {
    const { flight } = rig;
    Object.assign(view, stepFlight(flight, dt));
    if (flight.time < flight.duration) return;
    rig.flight = null;
    world.nextPlace = null;
  };
  const pan = (dx, dy) => {
    const metres = view.d * pixelSize.value,
      [cosine, sine] = [Math.cos(view.a), Math.sin(view.a)],
      steep = 1 / Math.max(0.34, Math.sin(view.p));
    view.x -= (dx * cosine + dy * sine * steep) * metres;
    view.z -= (-dx * sine + dy * cosine * steep) * metres;
    keepInBounds();
  };
  const turn = (dx, dy) => {
    view.a -= dx * 0.0052;
    view.p += dy * 0.0042;
    keepInBounds();
  };
  const poke = () => {
    rig.touched = performance.now();
    rig.busyUntil = rig.touched + 900;
  };
  const glide = (factor) => {
    rig.release();
    goTo({ y: view.y, d: clamp(view.d * factor, NEAREST, rig.maxDistance) }, 420);
    poke();
  };

  const alongOf = (train) => positionOn(train.run, timeOf(train));
  const placeOf = (train) => pointAt(trackOf(train), alongOf(train), {});
  const headingOf = (train) => headingAt(trackOf(train), alongOf(train), directionOf(train.run, timeOf(train)));
  // the view counts from another point or direction: it goes on from the picture as it is
  const recentre = (train, turnBy) => {
    const by = {
      x: (train?.x ?? view.x) - view.x,
      y: (train?.y ?? view.y) - view.y,
      z: (train?.z ?? view.z) - view.z,
      a: turnBy,
    };
    for (const key in by) view[key] += by[key];
    view.a = wrapAngle(view.a);
    shiftFlight(rig.flight, by);
  };
  // how: 'continue' for the same train under its next trip, 'jump' for the same train at another time. The view does not turn then
  const follow = ({ run, offset }, how) => {
    const before = rig.following,
      train = { run, offset };
    rig.following = train;
    if (how && before) {
      const { heading, share, along } = before;
      Object.assign(train, { heading, share: how == 'jump' ? 1 : share, along });
    } else {
      train.heading = headingOf(train);
      recentre(before, (before?.heading || 0) - train.heading);
    }
    if (how == 'jump') rig.hasJumped = true;
  };
  const unfollow = () => {
    if (!rig.following) return;
    recentre(rig.following, rig.following.heading || 0);
    rig.following = null;
    rig.driverView = false;
  };
  const release = () => {
    if (rig.following && world.releaseOnDrag) unfollow();
  };

  // while a train goes into a tunnel and you are still outside, the view stays at the mouth until the train is gone
  const watched = (track, along) => {
    const share = rig.depth > 0.5 ? 0 : clamp((300 - view.d) / 50);
    if (!share) return along;
    for (const { at, direction } of track.mouths) {
      const past = (along - at) * direction;
      if (past > -40 && past < 400) return along + (at + direction * (-10 - 30 * Math.exp(-(past + 40) / 30)) - along) * share;
    }
    return along;
  };

  const { clearness, bestView, sunDirection, lookForShot, canGlide, judge } = makeWatch(world, {
    timeOf,
    trackOf,
    headingAt,
    watched,
    leadOf: () => (rig.isRiding ? LEAD : 0),
  });
  // a clean cut to another view of the train, through a short moment of black
  const cutTo = (next) => (rig.cut ??= { next, time: 0 });
  const playCut = (dt) => {
    const { cut } = rig;
    if (!cut) return;
    cut.time += dt;
    if (cut.next && cut.time >= CUT) {
      const { a, p, d } = cut.next;
      Object.assign(view, { a, p, d });
      Object.assign(rig, { flight: null, lift: 0, liftGoal: 0, raise: 0 });
      cut.next = null;
    }
    rig.darkness = clamp(1 - Math.abs(cut.time - CUT) / CUT);
    if (cut.time >= CUT * 2) rig.cut = null;
  };
  // while you only watch: if something hides the train, or is about to, over to the nearest clear direction
  const findClearView = (now) => {
    if (now - rig.directedAt < 1300) return;
    rig.directedAt = now;
    const [clear] = clearness(rig.following, [view], [0.4, 2.6]);
    if (clear >= 0.6) return;
    const better = bestView(rig.following, { seconds: [2.4, 5.5], near: view });
    if (better.clear <= clear + 0.2) return;
    if (canGlide(rig.following, view, better, GLIDE / 1000)) goTo({ a: better.a, p: better.p }, GLIDE);
    else cutTo({ ...better, d: view.d });
  };
  // nobody does anything: the train is filmed, one shot after the other
  const film = (dt) => {
    const isOn =
      world.isFilming &&
      rig.following?.share >= 1 &&
      !rig.flight &&
      !rig.driverView &&
      !rig.pointers.size &&
      !rig.depth &&
      !world.stopView.isShown() &&
      performance.now() - rig.touched > REST;
    if (!isOn || rig.filmed?.run != rig.following.run) {
      rig.filmed = isOn ? { run: rig.following.run, left: FIRST_SHOT, turn: 0, look: null } : null;
      return;
    }
    const { filmed } = rig;
    view.a += filmed.turn * dt;
    filmed.left -= dt;
    if (rig.cut || filmed.left > LOOK_BEFORE) return;
    filmed.look ??= lookForShot(rig.following);
    const shot = (filmed.next ||= filmed.look());
    if (shot === null || (shot && filmed.left > CUT)) return;
    if (shot) {
      cutTo(shot);
      Object.assign(filmed, { turn: shot.turn });
    }
    Object.assign(filmed, {
      left: shot ? shot.seconds - (performance.now() - shot.begun) / 1000 : TRY_AGAIN,
      look: null,
      next: null,
    });
  };

  const sideOf = ({ run }, time, along, direction) => laneOf(run, time, along) * direction * run.pattern.direction;
  // the driver's place, reached step by step while cabShare goes from 0 to 1, also on the way back out
  const moveToCab = () => {
    const train = rig.lastFollowed;
    if (!(rig.cabShare > 0 && train)) return;
    const time = timeOf(train),
      direction = directionOf(train.run, time),
      along = positionOn(train.run, time) + direction * (HALF_TRAIN + 1),
      { x, y, z, next, dirX, dirZ } = poseAt(trackOf(train), along, direction * LOOK_AHEAD),
      share = smooth(rig.cabShare),
      side = sideOf(train, time, along, direction),
      nextSide = sideOf(train, time, along + direction * LOOK_AHEAD, direction) - LANE * 0.4;
    camera.position.lerp(point.set(x + dirZ * side, y + 3.1, z - dirX * side), share);
    look.lerp(point.set(next.x + dirZ * nextSide, next.y + 2.3, next.z - dirX * nextSide), share);
  };
  // Below the ground the camera rides between the two tracks. Turning the view moves it along the train: behind it, beside it, ahead of it.
  // This is how many metres behind the middle of the train it is
  const metresBehind = () =>
    Math.cos(Math.PI * clamp((Math.abs(wrapAngle(view.a)) - 0.95) / 1.25)) * (HALF_TRAIN + clamp(view.d * 0.115, 5, 40));
  const rideBehind = () => {
    const train = rig.lastFollowed,
      track = trackOf(train),
      direction = directionOf(train.run, timeOf(train)),
      along = alongOf(train) - direction * metresBehind(),
      { x, y, z, next, dirX, dirZ } = poseAt(track, along, direction * LOOK_AHEAD),
      angle = wrapAngle(view.a),
      share = clamp((Math.abs(angle) - 1.1) / 0.94),
      turned = Math.PI * smooth(share) * Math.sign(angle || 1) + 0.035,
      [cosine, sine] = [Math.cos(turned), Math.sin(turned)],
      height = clamp(2.9 + view.p * 5, 1.7, 5.4),
      side = islandOffset(track, along),
      sideAhead = islandOffset(track, along + direction * LOOK_AHEAD) - side;
    camera.position.set(x + dirZ * (side - 0.25), y + height, z - dirX * (side - 0.25));
    look.set(
      camera.position.x + (dirX * cosine + dirZ * sine) * LOOK_AHEAD + dirZ * sideAhead * cosine,
      next.y + 2.1 + (height - 3.6) * -0.6,
      camera.position.z + (dirZ * cosine - dirX * sine) * LOOK_AHEAD - dirX * sideAhead * cosine,
    );
  };
  const isTrainBelow = (train) => {
    const track = trackOf(train),
      soon = timeOf(train) + 0.22 * clock.speed, // so it is black just as the camera passes
      along = positionOn(train.run, soon),
      behind = rig.cabShare > 0.5 ? -HALF_TRAIN - 1 : metresBehind(),
      cameraAt = pointAt(track, along - directionOf(train.run, timeOf(train)) * behind, {});
    return cameraAt.y < MOUTH - 0.1 && (rig.cabShare > 0.5 || pointAt(track, along, {}).y < MOUTH + 1);
  };
  /** The lights of the train, for the tunnel it runs through */
  const headlights = () => {
    const train = rig.following;
    if (!train) return null;
    const time = timeOf(train),
      direction = directionOf(train.run, time),
      middle = positionOn(train.run, time),
      head = middle + direction * HALF_TRAIN,
      { x, y, z, dirX, dirZ } = poseAt(trackOf(train), head, direction * 30),
      side = sideOf(train, time, head, direction);
    return {
      line: train.run.line,
      x: x + dirZ * side,
      y: y + 1.4,
      z: z - dirX * side,
      dirX,
      dirZ,
      tail: middle - direction * HALF_TRAIN,
      length: HALF_TRAIN * 2,
      direction,
      lane: -LANE * direction,
    };
  };

  const setLens = (near, far, angle) => {
    const { width, height } = screen,
      { shiftXNow, shiftYNow } = rig,
      share = 1 - rig.cabShare;
    Object.assign(camera, { fov: angle, near, far, aspect: width / height });
    if (Math.abs(shiftXNow) + Math.abs(shiftYNow) > 0.001)
      camera.setViewOffset(width, height, -width * shiftXNow * share, height * shiftYNow * share, width, height);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(viewProjection);
  };
  const slideOn = (dt) => {
    pan(...rig.slide);
    const slower = Math.exp(-dt * 5.5);
    rig.slide = rig.slide.map((speed) => speed * slower);
  };
  // the point to look at and the direction to look from, which go over to the train
  const targetNow = (dt) => {
    const target = { x: view.x, y: view.y, z: view.z, a: view.a },
      train = rig.following;
    if (!train) return target;
    const time = timeOf(train),
      track = trackOf(train),
      direction = directionOf(train.run, time),
      along = watched(track, positionOn(train.run, time)),
      place = pointAt(track, along + direction * rig.lead, {}),
      heading = headingAt(track, along, direction),
      pace = 1.6 * clamp(clock.speed, 1, 8);
    rig.lead += ((rig.isRiding ? LEAD : 0) - rig.lead) * Math.min(1, dt * 1.6);
    train.heading ??= heading;
    train.heading += wrapAngle(heading - train.heading) * Math.min(1, dt * pace);
    train.share = Math.min(1, (train.share || 0) + dt / 2.2);
    const share = smooth(train.share);
    target.x += (place.x - target.x) * share;
    target.z += (place.z - target.z) * share;
    target.y += (place.y + 3 - target.y) * share;
    target.a = view.a + train.heading;
    Object.assign(train, { x: target.x, y: target.y, z: target.z });
    if (share >= 1) Object.assign(view, { x: target.x, z: target.z });
    return target;
  };
  // keeps the line to what you look at free, and the camera itself out of houses, trees, stations and bridges
  const checkSight = (now, { x, y, z, a }) => {
    if (now - rig.checkedAt <= CHECK_EVERY) return;
    rig.checkedAt = now;
    rig.liftGoal = 0;
    rig.near = [];
    if (world.stopView.isShown() || y <= -5 || view.d > CAREFUL || rig.driverView) return;
    rig.near = world.city.boxesAround(camera.position, NEAR_CAMERA);
    if (rig.filmed) return; // its shots have been looked at before
    if (rig.following && now - rig.touched > 8000 && clock.speed <= 10 && view.d < 700) {
      if (!rig.flight && !rig.cut && rig.following.share >= 1) findClearView(now);
      return;
    }
    const target = [{ x, y: Math.max(y, 4), z }],
      tilts = [0, 0.12, 0.24, 0.38, 0.54, 0.72].map((more) => Math.min(1.35, view.p + more)),
      places = tilts.map((p) => ({
        x: x + view.d * Math.sin(a) * Math.cos(p),
        y: y + view.d * Math.sin(p),
        z: z + view.d * Math.cos(a) * Math.cos(p),
      })),
      free = world.city.sight(target, places).indexOf(1);
    if (free > 0) rig.liftGoal = tilts[free];
  };
  // rises before it comes to a roof or a tree, and sinks again slowly
  const keepOut = (dt) => {
    const { position } = camera,
      { near, before } = rig;
    rig.before = { x: position.x, z: position.z };
    let height = 0;
    if (near.length && before) {
      const [wayX, wayZ] = [position.x - before.x, position.z - before.z],
        ahead = dt > 0 && Math.hypot(wayX, wayZ) < 5 ? 1 / dt : 0; // not after a cut
      for (const seconds of [0, 0.5, 1, 1.5]) {
        const place = { x: position.x + wayX * ahead * seconds, y: position.y, z: position.z + wayZ * ahead * seconds };
        height = Math.max(height, world.city.heightOver(place, near, GAP));
      }
    }
    const goal = Math.max(0, height - position.y);
    rig.raise += (goal - rig.raise) * Math.min(1, dt * (goal > rig.raise ? 4 : 0.9));
    position.y += rig.raise;
    if (near.length) position.y = Math.max(position.y, world.city.heightOver(position, near, 1.5));
  };
  // Going below the ground, the picture dips to black, and on the other side there is only the tunnel. The city is left out, not painted over
  const changeDepth = (dt, now) => {
    const { flight, following: train } = rig,
      wasBelow = rig.depth > 0.5;
    let hasLeapt = false;
    if (train) {
      const along = alongOf(train);
      hasLeapt = train.along !== undefined && Math.abs(along - train.along) > 150 + 60 * clock.speed * dt;
      train.along = along;
    }
    // the city stays until the camera is nearly at the station, or there would be nothing to look at on the way
    const isThere =
        !flight || wasBelow || (Math.hypot(view.x - flight.to.x, view.z - flight.to.z) < 400 && view.d < flight.to.d * 1.7),
      isOnTrain =
        train &&
        (train.share > 0.6 || rig.cabShare > 0.2 || wasBelow) &&
        view.d < (rig.depthGoal ? 340 : 300) &&
        isTrainBelow(train);
    rig.depthGoal = (rig.cutaway && isThere) || isOnTrain ? 1 : 0;
    // a cut to another view below the ground goes through black
    const shot = rig.cutaway ? 'station' : world.stopView.isBelow() ? 'platform' : 'train';
    if (wasBelow && rig.depthGoal && shot != rig.shot) rig.depth = 0.501;
    rig.shot = shot;
    if (rig.depthGoal && rig.depth < 0.5 && (hasLeapt || (rig.cabShare > 0.5 && train?.share < 0.7))) rig.depth = 0.5;
    const fromBelow = rig.depth > 0.5;
    rig.depth = rig.depthGoal > rig.depth ? Math.min(1, rig.depth + dt / 0.5) : Math.max(rig.depthGoal, rig.depth - dt / 0.5);
    if (fromBelow && rig.depth <= 0.5) comeOut(now);
    return rig.depth > 0.5;
  };
  // out in the open again: from a side where no house is in the way, chosen while the picture is black
  const comeOut = (now) => {
    const { following: train, driverView, flight } = rig,
      isFast = clock.speed > 10;
    if (!train || driverView || flight || clearness(train, [view], isFast ? [0.1, 0.6] : [0.3, 2])[0] >= 0.7) return;
    const { a, p } = bestView(train, { seconds: isFast ? [0.1, 0.6] : [0.3, 2, 4.5], near: view });
    Object.assign(view, { a, p });
    rig.lift = 0;
    rig.directedAt = now;
  };

  const free = makeFree(world),
    tour = makeTour(world);
  const updateFree = (now, dt) => {
    Object.assign(rig, {
      depth: 0,
      depthGoal: 0,
      raise: 0,
      lift: 0,
      liftGoal: 0,
      darkness: 0,
      before: null,
      busyUntil: now + 500,
    });
    rig.shiftXNow *= Math.exp(-dt * 3);
    rig.shiftYNow *= Math.exp(-dt * 3);
    setLens(clamp(camera.position.y * 0.05, 0.25, 4), 60000, free.update(dt));
    return false;
  };
  /** mode: 'fly', 'walk', 'drive', 'bus' or 'rickshaw', or null for the map. place: { x, z, direction }. Returns whether it works here */
  const goFree = (mode, place) => {
    tour.stop();
    if (!mode) {
      if (rig.free) {
        rig.free = null;
        free.end();
      }
      return true;
    }
    unfollow();
    Object.assign(rig, { flight: null, slide: [0, 0], cutaway: false, driverView: false, cabShare: 0 });
    const isOn = free.start(mode, place);
    if (isOn) rig.free = free;
    return isOn;
  };

  /** Moves the camera to where it is dt seconds later. Returns whether it is below the ground */
  const update = (now, dt) => {
    if (rig.free) return updateFree(now, dt);
    tour.step(dt);
    if (rig.flight) fly(dt);
    else if (!rig.pointers.size && Math.hypot(...rig.slide) > 0.3) slideOn(dt);

    film(dt);
    rig.darkness = 0;
    playCut(dt);

    const cabGoal = rig.driverView && rig.following ? 1 : 0;
    rig.cabShare += (cabGoal - rig.cabShare) * Math.min(1, dt * 3.2);
    if (Math.abs(cabGoal - rig.cabShare) < 0.004) rig.cabShare = cabGoal;

    // from the driver's seat the city is close, however far away the view was before
    if (view.d > IN_CAB) view.d += (IN_CAB - view.d) * rig.cabShare;

    const target = targetNow(dt),
      { x, z, a } = target,
      tilt = rig.lift > 0.001 ? Math.max(view.p, Math.min(1.35, rig.lift)) : view.p,
      ground = Math.cos(tilt),
      floor = Math.max(floorAt(x, z), floorAt(x + view.d * Math.sin(a) * ground, z + view.d * Math.cos(a) * ground));
    rig.floor += (floor - rig.floor) * (rig.hasJumped ? 1 : Math.min(1, dt * 3));
    if (target.y >= 0 && !rig.following) target.y += rig.floor;
    const { y } = target;
    camera.position.set(x + view.d * Math.sin(a) * ground, y + view.d * Math.sin(tilt), z + view.d * Math.cos(a) * ground);
    camera.position.y = Math.max(camera.position.y, LOWEST + rig.floor);
    keepOut(dt);
    look.set(x, y, z);
    if (rig.following) rig.lastFollowed = rig.following;
    world.stopView.step(dt, now, rig.hasJumped);
    rig.hasJumped = false;
    world.stopView.moveOutside(look);
    moveToCab();
    camera.lookAt(look);
    Object.assign(focus, { x, z });

    checkSight(now, target);
    rig.lift += ((rig.liftGoal || Math.min(rig.lift, view.p)) - rig.lift) * Math.min(1, dt * 1.8);
    rig.shiftXNow += (rig.shiftX - rig.shiftXNow) * Math.min(1, dt * 3);
    rig.shiftYNow += (rig.shiftY - rig.shiftYNow) * Math.min(1, dt * 3);
    const isBelow = changeDepth(dt, now),
      near = isBelow ? 0.25 : rig.cabShare > 0.5 ? 0.6 : Math.max(1, camera.position.y * 0.05),
      far = isBelow ? 4000 : Math.max(120000, view.d * 4);
    setLens(near, far, CAMERA_ANGLE + (CAB_ANGLE - CAMERA_ANGLE) * rig.cabShare);
    return isBelow;
  };
  /** Below the ground the camera rides along with the train, or stands on the platform */
  const rideBelow = () => {
    if (!rig.cutaway && rig.lastFollowed) {
      if (!world.stopView.standInside(look)) {
        rideBehind();
        moveToCab();
      }
      camera.lookAt(look);
    }
    setLens(0.25, 4000, rig.cutaway ? CAMERA_ANGLE : TUNNEL_ANGLE);
  };

  Object.assign(rig, {
    update,
    goFree,
    startTour: tour.start,
    skipTour: tour.next,
    stopTour: tour.stop,
    rideBelow,
    headlights,
    goTo,
    pan,
    turn,
    poke,
    glide,
    keepInBounds,
    frame: makeFraming(world),
    follow,
    unfollow,
    release,
    placeOf,
    bestView,
    sunDirection,
    lookForShot,
    judge,
  });
}

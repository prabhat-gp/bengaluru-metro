import * as THREE from 'three';
import { clamp, smooth, wrapAngle } from '../math.js';
import { makeFlight, minTilt, shiftFlight, stepFlight } from './flight.js';
import { makeFraming } from './framing.js';
import { CAR, LANE, MOUTH } from '../measures.js';

const BOUNDS = { west: -30000, east: 34000, north: -38000, south: 36000 },
  NEAREST = 45, // metres
  LOWEST = 3.5,
  AHEAD = 60, // metres along the line, to tell its direction
  LOOK_AHEAD = 45, // metres: where a driver looks
  CHECK_EVERY = 350, // milliseconds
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
  driverView: false,
  cabShare: 0, // how near the camera is to the driver's seat
  cutaway: false, // looks into an underground station
  shot: null, // what it shows below the ground
  depth: 0, // above 0.5 the camera is below the ground
  depthGoal: 0,
  lift: 0, // the tilt it needs to look over the houses
  liftGoal: 0,
  slide: [0, 0], // pixels a frame: the map goes on moving a little after a drag
  pointers: new Map(),
  touched: 0, // when somebody last moved the map
  busyUntil: 0,
  checkedAt: 0,
  directedAt: 0,
  maxDistance: 110000, // more on narrow screens, so the whole district fits
  shiftX: 0, // how far the middle of the picture is moved aside for the panel, as a share of the screen
  shiftY: 0,
  shiftXNow: 0,
  shiftYNow: 0,
});

/** The camera: flying to a view, turning and zooming, following a train outside, through tunnels and from the driver's seat */
export function makeCamera(world) {
  const { screen, camera, view, clock, rig, frustum, viewProjection, focus, pixelSize, uniforms } = world,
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

  const pointsOnTrain = (train, time) => {
    const track = trackOf(train),
      along = watched(track, positionOn(train.run, time));
    return [-2.4, -1.2, 0, 1.2, 2.4].map((car) => {
      const place = pointAt(track, along + car * CAR, {});
      place.y = Math.max(1, place.y + 2.6);
      return place;
    });
  };
  // how much of the train is to be seen in each view { a, p, d }, on average over the coming seconds
  const clearness = (train, views, seconds) => {
    const sums = views.map(() => 0);
    for (const second of seconds) {
      const time = timeOf(train) + second * clock.speed,
        points = pointsOnTrain(train, time),
        middle = points[2],
        heading = headingAt(trackOf(train), positionOn(train.run, time), directionOf(train.run, time));
      const cameras = views.map(({ a, p, d }) => ({
        x: middle.x + d * Math.sin(a + heading) * Math.cos(p),
        y: middle.y + d * Math.sin(p),
        z: middle.z + d * Math.cos(a + heading) * Math.cos(p),
      }));
      world.city.sight(points, cameras).forEach((share, i) => (sums[i] += share / seconds.length));
    }
    return sums;
  };
  const sunDirection = () => Math.atan2(uniforms.uSunDirection.value.x, uniforms.uSunDirection.value.z);
  // near: a view { a, p } to stay close to. Without one the sun decides
  const bestView = (train, { seconds = [4.5, 9], distances = [view.d], near } = {}) => {
    const sun = wrapAngle(sunDirection() - headingOf(train)),
      views = [0.42, 0.68, 1, 1.4, 1.85, 2.3, 2.7].flatMap((angle) =>
        [angle, -angle].flatMap((a) => [0.2, 0.28, 0.4, 0.56].flatMap((p) => distances.map((d) => ({ a, p, d })))),
      ),
      clear = clearness(train, views, seconds);
    const lost = ({ a, p, d }) =>
      near
        ? Math.abs(wrapAngle(a - near.a)) * 0.38 + Math.abs(p - near.p) * 0.9
        : Math.abs(wrapAngle(a - sun)) * 0.2 + Math.abs(p - 0.27) * 1.1 + (d - distances[0]) * 0.001;
    let best = 0,
      most = -Infinity;
    views.forEach((candidate, i) => {
      const score = clear[i] * 2.6 - lost(candidate);
      if (score > most) [best, most] = [i, score];
    });
    return { ...views[best], clear: clear[best] };
  };
  // while you only watch: if buildings hide the train, or are about to, glide to the nearest clear direction
  const direct = (now) => {
    if (now - rig.directedAt < 1300) return;
    rig.directedAt = now;
    const [clear] = clearness(rig.following, [view], [0.4, 2.6]);
    if (clear >= 0.6) return;
    const better = bestView(rig.following, { seconds: [2.4, 5.5], near: view });
    if (better.clear > clear + 0.2) goTo({ a: better.a, p: better.p }, 2600);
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
      along = watched(track, positionOn(train.run, time)),
      place = pointAt(track, along, {}),
      heading = headingAt(track, along, directionOf(train.run, time)),
      pace = 1.6 * clamp(clock.speed, 1, 8);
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
  // keeps houses out of the way
  const checkSight = (now, { x, y, z, a }) => {
    if (now - rig.checkedAt <= CHECK_EVERY) return;
    rig.checkedAt = now;
    rig.liftGoal = 0;
    if (world.stopView.isShown() || y <= -5) return;
    const isOnlyWatched = rig.following && !rig.driverView && now - rig.touched > 8000 && clock.speed <= 10 && view.d < 700;
    if (isOnlyWatched) {
      if (!rig.flight && rig.following.share >= 1) direct(now);
    } else if (view.d < 900 && !rig.driverView) {
      const from = { x, y: Math.max(y, 4), z },
        to = {
          x: x + view.d * Math.sin(a) * Math.cos(view.p),
          y: y + view.d * Math.sin(view.p),
          z: z + view.d * Math.cos(a) * Math.cos(view.p),
        },
        height = world.city.blocked(from, to);
      if (height) rig.liftGoal = Math.asin(Math.min(0.62, height / view.d));
    }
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

  /** Moves the camera to where it is dt seconds later. Returns whether it is below the ground */
  const update = (now, dt) => {
    if (world.slowTurn && rig.following && !rig.flight && now - rig.touched > 2500) view.a += dt * 0.016;
    if (rig.flight) fly(dt);
    else if (!rig.pointers.size && Math.hypot(...rig.slide) > 0.3) slideOn(dt);

    const cabGoal = rig.driverView && rig.following ? 1 : 0;
    rig.cabShare += (cabGoal - rig.cabShare) * Math.min(1, dt * 3.2);
    if (Math.abs(cabGoal - rig.cabShare) < 0.004) rig.cabShare = cabGoal;

    const target = targetNow(dt),
      { x, y, z, a } = target,
      tilt = rig.lift > 0.001 ? Math.max(view.p, Math.min(1.35, rig.lift)) : view.p,
      ground = Math.cos(tilt);
    camera.position.set(x + view.d * Math.sin(a) * ground, y + view.d * Math.sin(tilt), z + view.d * Math.cos(a) * ground);
    camera.position.y = Math.max(camera.position.y, LOWEST);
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
  });
}

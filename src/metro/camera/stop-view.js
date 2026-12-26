import * as THREE from 'three';
import { clamp, smoother } from '../../engine/math.js';

const SLOWEST = 5.5, // the clock goes no faster than this while a train stands
  TOO_FAST = 12, // times real time: then it does not look at the stops
  FARTHEST = 330, // metres
  MOVE_TIME = 1.7, // seconds
  OPEN_ROOF = 84, // metres around the middle
  ROOF_OPENS = [260, 130], // metres from the train you ride on to the station
  ALONG_PLATFORM = [-16, -8, 0, 8, 16];

/**
 * A train you follow comes to a station: the view moves to the side where the platform is, the roof opens, and a fast clock slows down a
 * little, so you see the doors open and people get on and off. When the train leaves, the view goes back to it.
 */
export function makeStopView(world) {
  const { tracks, platforms, platformAt, stopTimes, openRoof, clock, rig, view, camera } = world,
    toCamera = new THREE.Vector3();
  let stop = null, // the one on screen: { key, x, z, isBelow, camera, look, middle, outwards }
    share = 0, // how far the view has moved over
    speed = 1, // of the clock, while it runs
    pickedRoof = null;

  const findStop = (now) => {
    const train = rig.following;
    if (clock.speed) speed = clock.speed;
    if (!train || rig.driverView || rig.cutaway || view.d > FARTHEST || speed > TOO_FAST || now - rig.touched < 6000) return null;
    const { pattern, start, line } = train.run,
      elapsed = clock.t + train.offset - start,
      before = 5 + 1.6 * speed,
      after = 3.5 + 0.8 * speed;
    for (let i = 0; i < pattern.s.length; i++) {
      const [comes, leaves] = stopTimes(pattern, i);
      if (elapsed < comes - before) return null;
      if (elapsed <= leaves + after) return { key: [start, line, pattern.direction, i].join(), pattern, station: pattern.s[i] };
    }
    return null;
  };

  // between two columns of the hall, which is built from whole pieces of the track
  const lookBelow = ({ station, line }, direction, put, isIsland) => {
    const track = tracks[line],
      hall = world.tunnels.halls.find((h) => h.station == station && h.line == line),
      along = hall ? (track.lengths[hall.middle] - track.stationAt[station]) * direction : 0;
    return isIsland
      ? { camera: put(along + 9, 3.4, 3.95), look: put(along - 2, -3.6, 1.35) }
      : { camera: put(along + 9, 8.2, 3.7), look: put(along + 1.6, 3, 1.35) };
  };
  // from wherever no building is in the way. middle: the part of the platform to look at, in metres from its middle; along: where to stand
  const lookFrom = (put, middle, along) => {
    const wide = camera.aspect < 1 ? 1.8 : 1,
      places = along.flatMap((a) => [15, 20, 26].flatMap((s) => [11.5, 15, 21].map((y) => [middle + a, s * wide, y * wide])));
    const clear = world.city.sight(
      ALONG_PLATFORM.map((a) => put(middle + a, 4.4, 1.6)),
      places.map((place) => put(...place)),
    );
    let best = { score: -Infinity };
    places.forEach(([a, s, y], i) => {
      const score =
        clear[i] * 3 -
        (Math.abs(a - middle) > 20 ? 0.25 : 0) -
        (a < middle ? 0.1 : 0) -
        (y / wide - 11.5) * 0.035 -
        (s / wide - 15) * 0.02;
      if (score > best.score) best = { score, camera: put(a, s, y), look: put(middle + (a - middle) * 0.3, 3.4, 1.5) };
    });
    return best;
  };
  const viewOf = ({ key, pattern, station }) => {
    const { direction, l: line } = pattern,
      track = tracks[line],
      platform = platformAt(station, line),
      isIsland = track.islands.includes(track.stationAt[station]),
      isBelow = platform.y < -5,
      side = isIsland ? -1 : 1,
      dirX = platform.dirX * direction,
      dirZ = platform.dirZ * direction;
    // metres along the platform, away from the track, and up
    const put = (along, out, up) =>
      new THREE.Vector3(
        platform.x + dirX * along + dirZ * side * out,
        platform.y + up,
        platform.z + dirZ * along - dirX * side * out,
      );
    const place = {
      key,
      isBelow,
      x: platform.x,
      z: platform.z,
      middle: put(0, 0, 0),
      outwards: new THREE.Vector3(dirZ * side, 0, -dirX * side),
    };
    if (isBelow) return { ...place, ...lookBelow(platform, direction, put, isIsland) };
    // where another line stands above the middle (Jayadeva Hospital), look at either end of the platform, away from it
    const isUnderLine = platforms[station].some((other) => other.y > platform.y + 3),
      choices = isUnderLine ? [lookFrom(put, 42, [-14]), lookFrom(put, -42, [14])] : [lookFrom(put, 0, [13, -13, 34, -34])],
      best = choices.reduce((a, b) => (b.score > a.score ? b : a));
    return { ...place, ...best };
  };

  // on a ride the roof is open while the train is there, also when it only passes by
  const passedStation = () => {
    const train = rig.following;
    if (!rig.isRiding || !train || rig.driverView) return null;
    const { x, y, z } = rig.placeOf(train),
      { s: stations, l: line } = train.run.pattern,
      [far, near] = ROOF_OPENS;
    if (y < -5) return null;
    const [nearest] = stations
      .map((station) => platformAt(station, line))
      .map((platform) => ({ platform, metres: Math.hypot(platform.x - x, platform.z - z) }))
      .sort((a, b) => a.metres - b.metres);
    const open = smoother(clamp((far - nearest.metres) / (far - near)));
    return open && nearest.platform.y > -5 ? { x: nearest.platform.x, z: nearest.platform.z, open } : null;
  };
  const setRoof = () => {
    const passed = passedStation(),
      open = stop && !stop.isBelow ? smoother(Math.min(1, share * 1.25)) : 0;
    if (pickedRoof) openRoof.value.set(...pickedRoof);
    else if (passed && passed.open >= open) openRoof.value.set(passed.x, passed.z, OPEN_ROOF * passed.open);
    else if (open) openRoof.value.set(stop.x, stop.z, OPEN_ROOF * open);
    else openRoof.value.set(0, 0, 0);
  };
  return {
    /** The roof can also be opened by the app, to show the way to another platform: [x, z, radius] */
    openRoof(circle) {
      pickedRoof = circle;
    },
    isShown: () => Boolean(stop),
    isBelow: () => Boolean(stop?.isBelow) && smoother(share) > 0.5,
    /** How fast the clock goes compared with the speed that was chosen */
    pace: () => (clock.live || !stop ? 1 : 1 - smoother(share) * (1 - Math.min(1, SLOWEST / Math.max(clock.speed, 0.01)))),
    step(dt, now, hasJumped) {
      const next = findStop(now);
      if (next && stop?.key != next.key && (!stop || share < 0.02 || hasJumped)) stop = viewOf(next);
      const isHere = Boolean(next) && next.key == stop?.key;
      if (hasJumped) share = isHere ? 1 : 0;
      else share = clamp(share + ((isHere ? 1 : -1) * dt) / (stop?.isBelow ? 0.05 : MOVE_TIME));
      if (!share && !isHere) stop = null;
      setRoof();
    },
    /** Moves the camera over, in the open air */
    moveOutside(look) {
      if (!stop || stop.isBelow || !share) return;
      const moved = smoother(share),
        isOtherSide = toCamera.copy(camera.position).sub(stop.middle).dot(stop.outwards) < 0;
      camera.position.lerp(stop.camera, moved);
      if (isOtherSide) camera.position.y += 4 * moved * (1 - moved) * 20; // over the roof, not through it
      look.lerp(stop.look, moved);
    },
    /** Below the ground it stands on the platform. Returns whether it does */
    standInside(look) {
      if (!stop?.isBelow || share < 0.5) return false;
      camera.position.copy(stop.camera);
      look.copy(stop.look);
      return true;
    },
  };
}

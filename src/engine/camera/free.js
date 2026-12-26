import * as THREE from 'three';
import { clamp, smooth, wrapAngle } from '../math.js';

const EYES = 1.68, // metres
  WALK = 2.6, // metres a second
  RUN = 8,
  HIGHEST = 1800,
  FLY_LOWEST = 2.2,
  AROUND = 26, // metres in which walls are looked for
  BODY = 0.45, // metres kept free around somebody who walks
  DRIVEN = 'rickshaw',
  TOP_SPEED = 15,
  BOOST = 24,
  REVERSE = -4,
  LOOK_BACK = 1800, // milliseconds after a drag until the camera is behind the vehicle again
  ARRIVE = [1.1, 3.2], // seconds to get there, from near and from far
  LENS = { fly: 50, walk: 62, drive: 56, bus: 50, rickshaw: 54 },
  ASIDE = { drive: 0, rickshaw: 1.6, bus: 3 }, // metres towards the middle of the road: trees hang over its edge
  NEAREST = { drive: 2, rickshaw: 3.4, bus: 8.5 }, // metres behind the middle of the vehicle
  // from behind: metres back, metres up, metres above the ground that it looks at
  CHASE = { drive: [7.2, 3, 1.5], rickshaw: [8, 2.7, 1.3], bus: [15.5, 3.5, 2.2] };

/**
 * The camera on its own way: 'fly' and 'walk' go where you look, 'drive' steers an auto rickshaw, 'bus' and 'rickshaw' follow one.
 * wish: what keys, thumb and buttons want: ahead, right and up from -1 to 1, isFast
 */
export function makeFree(world) {
  const { camera, view, rig, focus, on, city } = world,
    wish = { ahead: 0, right: 0, up: 0, isFast: false },
    at = new THREE.Vector3(), // where the camera wants to be
    look = new THREE.Vector3(),
    speed = new THREE.Vector3(),
    from = { place: new THREE.Vector3(), turn: new THREE.Quaternion(), time: 0, seconds: 1 },
    blocked = { boxes: [], all: [], x: Infinity, z: Infinity };
  let mode = null,
    heading = 0, // the direction it looks: 0 is north, clockwise
    pitch = 0,
    zoom = 1,
    turnedAt = -1e9, // when somebody last looked around
    own = null, // the vehicle that is driven: { guest, remove, pace }
    watched = null;

  // walls and trunks around, looked up again after a few metres
  const boxesAt = (x, z) => {
    if (Math.hypot(x - blocked.x, z - blocked.z) > 6) {
      const all = city.boxesAround({ x, z }, AROUND),
        boxes = all.filter(({ isTree }) => !isTree),
        crowns = all
          .filter(({ isTree }) => isTree)
          .map((tree) => ({
            ...tree,
            bottom: tree.top * 0.34,
            halfWidth: tree.halfWidth * 0.9,
            halfDepth: tree.halfDepth * 0.9,
          }));
      Object.assign(blocked, { x, z, boxes, all: [...boxes, ...crowns] });
    }
    return blocked;
  };
  const isFree = (x, y, z, room) => city.roomAt({ x, y, z }, boxesAt(x, z).boxes) > room;
  // a step, along the wall when there is one in the way. Returns whether it went as wanted
  const moveBy = (place, dx, dz, room, y) => {
    if (isFree(place.x + dx, y, place.z + dz, room) || !isFree(place.x, y, place.z, room)) {
      place.x += dx;
      place.z += dz;
      return true;
    }
    if (isFree(place.x + dx, y, place.z, room)) place.x += dx;
    else if (isFree(place.x, y, place.z + dz, room)) place.z += dz;
    return false;
  };
  const softly = (rate, dt) => 1 - Math.exp(-rate * dt);

  const goByFoot = (dt) => {
    const isFlying = mode == 'fly',
      pace = isFlying ? clamp(at.y * 0.9, 9, 420) * (wish.isFast ? 2.6 : 1) : wish.isFast ? RUN : WALK,
      [sine, cosine] = [Math.sin(heading), Math.cos(heading)],
      // ahead is level, like a drone. Only a look far up or down climbs or sinks too, and never to the ground
      slope = isFlying ? Math.sign(pitch) * Math.max(0, Math.abs(pitch) - 0.45) * wish.ahead : 0,
      climb = slope < 0 ? slope * clamp((at.y - 25) / 60) : slope,
      goal = [
        (sine * wish.ahead + cosine * wish.right) * pace,
        (climb + wish.up * 0.7) * pace,
        (-cosine * wish.ahead + sine * wish.right) * pace,
      ],
      share = softly(isFlying ? 3.2 : 9, dt);
    speed.set(
      speed.x + (goal[0] - speed.x) * share,
      speed.y + (goal[1] - speed.y) * share,
      speed.z + (goal[2] - speed.z) * share,
    );
    if (isFlying) {
      const y = clamp(at.y + speed.y * dt, FLY_LOWEST, HIGHEST);
      if (y > at.y || isFree(at.x, y, at.z, 1)) at.y = y;
      moveBy(at, speed.x * dt, speed.z * dt, 1.6, at.y);
    } else {
      moveBy(at, speed.x * dt, speed.z * dt, BODY, 1);
      const steps = Math.hypot(speed.x, speed.z);
      stride += steps * dt;
      at.y += (EYES + Math.sin(stride * 4.2) * 0.022 * Math.min(1, steps / 2) - at.y) * softly(8, dt);
    }
    look.set(at.x + sine * Math.cos(pitch), at.y + Math.sin(pitch), at.z - cosine * Math.cos(pitch));
  };
  let stride = 0;

  const drive = (dt) => {
    const { guest } = own,
      top = wish.isFast ? BOOST : TOP_SPEED,
      isBraking = wish.ahead * own.pace < 0,
      wanted = wish.ahead > 0 ? wish.ahead * top : wish.ahead * -REVERSE;
    own.pace += clamp(wanted - own.pace, -(isBraking ? 14 : 4.5) * dt, (isBraking ? 14 : 5.5) * dt);
    own.steer += (wish.right - own.steer) * softly(7, dt);
    // a small turning circle when slow, a wide one when fast
    const turn = own.steer * clamp(own.pace * 0.26, -1, 1.25) * (1 - 0.4 * clamp(own.pace / BOOST)) * dt,
      angle = Math.atan2(guest.dirZ, guest.dirX) + turn;
    Object.assign(guest, { dirX: Math.cos(angle), dirZ: Math.sin(angle), isStanding: Math.abs(own.pace) < 0.05 });
    if (!moveBy(guest, guest.dirX * own.pace * dt, guest.dirZ * own.pace * dt, 1.05, 1)) own.pace *= Math.exp(-dt * 5);
  };
  // behind a vehicle, nearer when a wall is in the way
  const chase = (vehicle, dt) => {
    const [back, up, above] = CHASE[mode],
      goal = Math.atan2(vehicle.dirX, -vehicle.dirZ),
      isLooking = performance.now() - turnedAt < LOOK_BACK || rig.pointers.size > 0;
    if (isLooking) heading += wrapAngle(goal - lastGoal);
    else {
      heading += wrapAngle(goal - heading) * softly(mode == 'drive' ? 2.6 : 1.7, dt);
      pitch += (0 - pitch) * softly(2, dt);
    }
    lastGoal = goal;
    look.set(vehicle.x, above, vehicle.z);
    const tilt = clamp(Math.atan2(up - above, back) - pitch, 0.02, 1.3),
      reach = Math.hypot(back, up - above) * zoom,
      [sine, cosine] = [Math.sin(heading), Math.cos(heading)],
      aside = ASIDE[mode] / reach,
      spot = (r) => [
        vehicle.x - (sine * Math.cos(tilt) + vehicle.dirZ * aside) * r,
        above + Math.sin(tilt) * r,
        vehicle.z + (cosine * Math.cos(tilt) + vehicle.dirX * aside) * r,
      ],
      isOpen = ([x, y, z]) => city.roomAt({ x, y, z }, boxesAt(vehicle.x, vehicle.z).all) > 0.4;
    let free = reach;
    for (let r = NEAREST[mode]; r <= reach; r += 1)
      if (!isOpen(spot(r))) {
        free = Math.max(NEAREST[mode], r - 1);
        break;
      }
    room += (free - room) * softly(free < room ? 12 : 1.6, dt);
    at.set(...spot(room));
  };
  let lastGoal = 0,
    room = 1;

  const stop = () => {
    own?.remove();
    if (watched) watched.isWatched = false;
    own = watched = null;
    Object.assign(wish, { ahead: 0, right: 0, up: 0, isFast: false });
  };
  /** Starts one of the ways to go, from what the camera looks at. Returns whether that is possible here */
  const start = (wanted, { x = view.x, z = view.z, direction = wrapAngle(-view.a) } = {}) => {
    stop();
    blocked.x = Infinity;
    const street = wanted == 'fly' ? null : city.traffic.streetNear(x, z);
    if (wanted != 'fly' && !street) return false;
    const spot = street ?? { x, z },
      along = street && Math.cos(Math.atan2(street.dirX, -street.dirZ) - direction) < 0 ? -1 : 1;
    heading = street ? Math.atan2(street.dirX * along, -street.dirZ * along) : direction;
    lastGoal = heading;
    pitch = 0;
    zoom = 1;
    if (wanted == 'fly') {
      // on from the picture as it is, but not from far out
      const height = clamp(camera.position.y, 40, 600),
        back = clamp(Math.hypot(camera.position.x - x, camera.position.z - z), 0, 900);
      at.set(x - Math.sin(heading) * back, height, z + Math.cos(heading) * back);
      pitch = -Math.atan2(height, Math.max(back, height * 0.6)) * 0.8;
    } else if (wanted == 'walk') {
      // on the left side of the street
      const aside = Math.max(0, street.halfWidth - 1.4);
      at.set(spot.x + Math.sin(heading - Math.PI / 2) * aside, EYES, spot.z - Math.cos(heading - Math.PI / 2) * aside);
    } else if (wanted == 'drive') {
      own = { ...city.traffic.addGuest(DRIVEN), pace: 0, steer: 0 };
      const [dirX, dirZ] = [Math.sin(heading), -Math.cos(heading)];
      Object.assign(own.guest, { x: spot.x + dirZ * 1.6, z: spot.z - dirX * 1.6, dirX, dirZ });
    } else {
      watched = city.traffic.watch(wanted, x, z);
      if (!watched) return false;
    }
    mode = wanted;
    room = CHASE[mode]?.[0] ?? 1;
    speed.set(0, 0, 0);
    from.place.copy(camera.position);
    from.turn.copy(camera.quaternion);
    Object.assign(from, { time: 0, seconds: clamp(camera.position.distanceTo(focusPoint(spot)) / 700, ...ARRIVE) });
    return true;
  };
  const focusPoint = ({ x, z }) => new THREE.Vector3(x, 10, z);

  /** Moves the camera on. Returns the angle of the lens */
  const update = (dt) => {
    if (own) {
      drive(dt);
      chase(own.guest, dt);
    } else if (watched?.place) chase(watched.place, dt);
    else goByFoot(dt);
    camera.position.copy(at);
    camera.lookAt(look);
    if (from.time < from.seconds) {
      from.time += dt;
      const share = smooth(clamp(from.time / from.seconds));
      camera.position.lerpVectors(from.place, at, share);
      camera.quaternion.slerpQuaternions(from.turn, camera.quaternion.clone(), share);
    }
    // for all that goes by the view of the map: what is loaded, drawn and lit
    const far = mode == 'fly' ? clamp(at.y * 2.2, 70, 3000) : 70,
      ahead = mode == 'fly' ? far * 0.5 : 20,
      centre = own?.guest ?? watched?.place ?? at;
    Object.assign(view, {
      x: centre.x + Math.sin(heading) * ahead,
      y: 0,
      z: centre.z - Math.cos(heading) * ahead,
      d: far,
      a: wrapAngle(-heading),
      p: 0.35,
    });
    Object.assign(focus, { x: view.x, z: view.z });
    on.speed?.(own ? Math.abs(own.pace) * 3.6 : watched ? watched.speed * 3.6 : 0);
    return LENS[mode];
  };
  return {
    wish,
    start,
    update,
    get mode() {
      return mode;
    },
    /** Looks around by pixels dragged */
    turn(dx, dy) {
      heading -= dx * 0.0042;
      pitch = clamp(pitch + dy * 0.0034, -1.35, CHASE[mode] ? 0.3 : 1.2);
      turnedAt = performance.now();
    },
    /** A wheel or two fingers. factor: above 1 is further away */
    zoom(factor) {
      if (mode == 'fly') {
        const metres = -Math.log(factor) * clamp(at.y, 14, 500) * 1.6;
        moveBy(at, Math.sin(heading) * Math.cos(pitch) * metres, -Math.cos(heading) * Math.cos(pitch) * metres, 1.6, at.y);
        at.y = clamp(at.y + Math.sin(pitch) * metres, FLY_LOWEST, HIGHEST);
      } else if (CHASE[mode]) zoom = clamp(zoom * factor, 0.6, 4);
    },
    /** Back to the map, from where the camera is */
    end() {
      stop();
      const height = Math.max(camera.position.y, 60);
      Object.assign(view, { d: clamp(height * 2.2, 160, 3000), p: 0.42, y: 0 });
      mode = null;
      rig.goTo({ d: Math.max(view.d, 420), p: 0.5 }, 1300);
    },
  };
}

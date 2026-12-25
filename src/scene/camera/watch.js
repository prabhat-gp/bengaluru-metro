import { clamp, wrapAngle } from '../math.js';
import { CAR } from '../measures.js';

const SHOT = 13, // seconds, the longest one
  SHORTEST = 5,
  STEP = 1, // seconds between the moments that are looked at
  TRIES = 3, // for each picture that is drawn
  ROOM = 8, // metres around the camera that have to be free
  SEEN = 0.8, // share of the train
  FRONT = 34, // metres in front of the camera where roofs are in the way
  FREE_FRONT = [0.85, 0.6, 0], // how much of it has to be free. If no shot is that good, the next lower one will do
  // places in the lower part of the picture: how far aside and down, in radians
  LOW_IN_PICTURE = [
    ...[-0.42, -0.21, 0, 0.21, 0.42].map((aside) => [aside, 0.3]),
    ...[-0.3, 0, 0.3].map((aside) => [aside, 0.2]),
  ],
  ANGLES = [0.42, 0.68, 1, 1.4, 1.85, 2.3, 2.7], // 0 is behind the train, π in front of it
  RIDE_ANGLES = [0.2, 0.28, 0.38, 0.5, 0.64], // on a ride you look where the train goes
  IN_THE_OPEN = 7; // metres: height of a track on a viaduct

// How a train is filmed: distances, tilts and directions (0 is behind it, π in front of it), and how fast the view turns
const SHOTS = {
  beside: { distances: [48, 64], tilts: [0.13, 0.2, 0.28], angles: [1, 1.35, 1.75], turn: 0.02 },
  front: { distances: [84, 104], tilts: [0.09, 0.15, 0.22], angles: [2.95, 2.8, 2.6], turn: -0.014 },
  behind: { distances: [70, 95], tilts: [0.14, 0.2, 0.28], angles: [0.4, 0.62], turn: 0.018 },
  above: { distances: [170, 230], tilts: [0.34, 0.44, 0.56], angles: [0.9, 2.2, 1.5], turn: 0.024 },
};
const ORDER = ['front', 'beside', 'above', 'front', 'behind', 'beside', 'above', 'behind'],
  IN_ORDER = 3; // so many kinds are tried before it keeps what it has

/** Finds directions to look at a train from: with nothing in the way, and never from inside a house or a tree */
export function makeWatch(world, { timeOf, trackOf, headingAt, watched, leadOf }) {
  const { screen, view, clock, uniforms, pointAt, positionOn, directionOf, city, rig } = world;

  const momentOf = (train, second) => {
    const time = timeOf(train) + second * clock.speed,
      track = trackOf(train),
      along = positionOn(train.run, time),
      direction = directionOf(train.run, time),
      shown = watched(track, along),
      middle = pointAt(track, shown + direction * leadOf(), {}),
      points = [-2.4, -1.2, 0, 1.2, 2.4].map((car) => {
        const place = pointAt(track, shown + car * CAR, {});
        place.y = Math.max(1, place.y + 2.6);
        return place;
      });
    middle.y = Math.max(1, middle.y + 2.6);
    return { points, middle, heading: headingAt(track, along, direction) };
  };
  const cameraAt = ({ middle, heading }, { a, p, d }) => ({
    x: middle.x + d * Math.sin(a + heading) * Math.cos(p),
    y: middle.y + d * Math.sin(p),
    z: middle.z + d * Math.cos(a + heading) * Math.cos(p),
  });
  // how much of the lower part of the picture is free, and not filled by roofs and trees right in front of the camera: 0 to 1
  const freeFront = (place, { middle }, { p, d }, boxes) => {
    const toTrain = Math.atan2(middle.x - place.x, middle.z - place.z),
      reach = Math.max(FRONT, d * 0.55);
    const ends = LOW_IN_PICTURE.map(([aside, down]) => {
      const direction = toTrain + aside,
        flat = Math.cos(p + down) * reach;
      return {
        x: place.x + Math.sin(direction) * flat,
        y: Math.max(1, place.y - Math.sin(p + down) * reach),
        z: place.z + Math.cos(direction) * flat,
      };
    });
    return city.seenFrom(place, ends, boxes);
  };
  /** How much of the train is to be seen in each view { a, p, d }, on average over the coming seconds. A view from inside something counts for nothing */
  const clearness = (train, views, seconds) => {
    const sums = views.map(() => 0),
      reach = Math.max(...views.map(({ d }) => d)) + 70;
    for (const second of seconds) {
      const moment = momentOf(train, second),
        boxes = city.boxesAround(moment.middle, reach);
      views.forEach((one, i) => {
        const place = cameraAt(moment, one);
        if (city.roomAt(place, boxes) < ROOM / 2) return;
        const seen = city.seenFrom(place, moment.points, boxes);
        if (seen) sums[i] += (seen * (0.45 + 0.55 * freeFront(place, moment, one, boxes))) / seconds.length;
      });
    }
    return sums;
  };

  const sunDirection = () => Math.atan2(uniforms.uSunDirection.value.x, uniforms.uSunDirection.value.z);
  const sunSide = (train) =>
    wrapAngle(
      sunDirection() - headingAt(trackOf(train), positionOn(train.run, timeOf(train)), directionOf(train.run, timeOf(train))),
    );
  /** near: a view { a, p } to stay close to. Without one the sun decides */
  const bestView = (train, { seconds = [4.5, 9], distances = [view.d], near, tilts = [0.2, 0.28, 0.4, 0.56] } = {}) => {
    const sun = sunSide(train),
      views = (rig.isRiding ? RIDE_ANGLES : ANGLES).flatMap((angle) =>
        [angle, -angle].flatMap((a) => tilts.flatMap((p) => distances.map((d) => ({ a, p, d })))),
      ),
      clear = clearness(train, views, seconds);
    const lost = ({ a, p, d }) =>
      near
        ? Math.abs(wrapAngle(a - near.a)) * 0.38 + Math.abs(p - near.p) * 0.9
        : (rig.isRiding ? Math.abs(a) * 0.9 : Math.abs(wrapAngle(a - sun)) * 0.2) +
          Math.abs(p - 0.27) * 1.1 +
          (d - distances[0]) * 0.001;
    let best = 0,
      most = -Infinity;
    views.forEach((candidate, i) => {
      const score = clear[i] * 2.6 - lost(candidate);
      if (score > most) [best, most] = [i, score];
    });
    return { ...views[best], clear: clear[best] };
  };

  let turnOf = 0; // which kind of shot comes next
  const candidates = (train) => {
    const sun = sunSide(train),
      far = clamp(1.25 / (screen.width / screen.height), 1, 1.7); // a narrow screen shows less of the train
    return Array.from({ length: IN_ORDER }, (_, i) => SHOTS[ORDER[(turnOf + i) % ORDER.length]]).flatMap(
      ({ distances, tilts, angles, turn }) => {
        const side = Math.sign(sun) || 1; // the one the sun shines on is tried first
        return tilts.flatMap((p) =>
          distances.flatMap((d) =>
            [side, -side].flatMap((s) => angles.map((angle) => ({ a: s * angle, p, d: d * far, turn: s * turn }))),
          ),
        );
      },
    );
  };
  // for how many seconds nothing gets in the way of a view
  const lastsFor = (shot, moments, boxes, front) => {
    for (const [i, moment] of moments.entries()) {
      const place = cameraAt(moment, { ...shot, a: shot.a + shot.turn * i * STEP }),
        isGood =
          moment.middle.y > IN_THE_OPEN &&
          city.roomAt(place, boxes) >= ROOM &&
          city.seenFrom(place, moment.points, boxes) >= SEEN &&
          freeFront(place, moment, shot, boxes) >= front;
      if (!isGood) return (i - 1) * STEP;
    }
    return SHOT;
  };
  /**
   * Looks for the next shot of a train, a few tries at a time, so no picture waits for it. Call the function it gives again and again:
   * it returns null while it is looking, then { a, p, d, turn, seconds (counted from begun) }, or false when there is no good one.
   */
  const lookForShot = (train) => {
    const moments = Array.from({ length: SHOT / STEP + 1 }, (_, i) => momentOf(train, i * STEP)),
      [first, last] = [moments[0].middle, moments.at(-1).middle],
      middle = { x: (first.x + last.x) / 2, z: (first.z + last.z) / 2 },
      boxes = city.boxesAround(middle, Math.hypot(last.x - first.x, last.z - first.z) / 2 + 130),
      list = candidates(train),
      begun = performance.now();
    let next = 0,
      longest = null;
    // at the end of a round, if it found one, or after the last round
    const isOver = () => next == list.length * FREE_FRONT.length || (longest && next % list.length == 0);
    return () => {
      for (let i = 0; i < TRIES && !isOver(); i++) {
        const front = FREE_FRONT[Math.floor(next / list.length)],
          shot = list[next++ % list.length],
          seconds = lastsFor(shot, moments, boxes, front);
        if (seconds >= SHOT * 0.7) {
          turnOf++;
          return { ...shot, seconds, begun };
        }
        if (seconds >= SHORTEST && seconds > (longest?.seconds ?? 0)) longest = { ...shot, seconds, begun };
      }
      if (!isOver()) return null;
      turnOf++;
      return longest ?? false;
    };
  };

  /** Whether the camera can turn from one view of a train to another without coming close to anything */
  const canGlide = (train, from, to, seconds) => {
    const boxes = city.boxesAround(momentOf(train, seconds / 2).middle, Math.max(from.d, to.d) + 60),
      by = wrapAngle(to.a - from.a);
    return [0.2, 0.4, 0.6, 0.8, 1].every((share) => {
      const between = { a: from.a + by * share, p: from.p + (to.p - from.p) * share, d: from.d + (to.d - from.d) * share };
      return city.roomAt(cameraAt(momentOf(train, seconds * share), between), boxes) >= ROOM / 2;
    });
  };
  /** For checks: where the camera of a view is, with how much room, and how much of the train it sees */
  const judge = (train, one, second) => {
    const moment = momentOf(train, second),
      place = cameraAt(moment, one),
      boxes = city.boxesAround(moment.middle, one.d + 60);
    return {
      place,
      room: city.roomAt(place, boxes),
      seen: city.seenFrom(place, moment.points, boxes),
      front: freeFront(place, moment, one, boxes),
    };
  };
  return { clearness, bestView, sunDirection, lookForShot, canGlide, judge };
}

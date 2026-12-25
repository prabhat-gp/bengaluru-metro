const OPEN_ROOF = 110, // metres around the middle
  BELOW_TRACKS = -5,
  STAIR_LENGTH = 1.7, // metres for each metre of height
  WALK = 20; // metres on each platform

/** The way from one platform to the other at a station, and a view that shows both */
export function makeCrossing({ network, planner, tracks, platformAt }) {
  // the middle of the platform for a direction. Trains keep to the left
  const platformOf = (station, line, direction) => {
    const place = platformAt(station, line),
      track = tracks[line],
      isIsland = track.islands.includes(track.stationAt[station]),
      side = (isIsland ? 2.7 : place.y < 0 ? 5.3 : 5.85) * direction;
    return { ...place, x: place.x + place.dirZ * side, z: place.z - place.dirX * side, y: place.y + 1.4 };
  };
  const alongIt = (platform, metres, up = 0) => ({
    x: platform.x + platform.dirX * metres,
    y: platform.y + up,
    z: platform.z + platform.dirZ * metres,
  });
  const projectOn = (platform, { x, z }) => (x - platform.x) * platform.dirX + (z - platform.z) * platform.dirZ;

  const pathBetween = (from, to, isSamePlatform) => {
    if (isSamePlatform) return [alongIt(from, 0), alongIt(to, projectOn(to, from))];
    if (Math.abs(from.y - to.y) < 3) {
      // under the tracks
      const way = Math.sign(from.dirX * to.dirX + from.dirZ * to.dirZ) || 1;
      return [
        alongIt(from, 30),
        alongIt(from, 17),
        alongIt(from, 6, BELOW_TRACKS),
        alongIt(to, 6 * way, BELOW_TRACKS),
        alongIt(to, 17 * way),
        alongIt(to, 30 * way),
      ];
    }
    return null;
  };
  // Along the lower platform to the stairs, and up to where the other platform crosses above it. lookFrom: where the camera is, in radians.
  // The stairs come from that side
  const pathOverFloors = (from, to, lookFrom) => {
    const [low, high] = from.y < to.y ? [from, to] : [to, from],
      turn = low.dirX * high.dirZ - low.dirZ * high.dirX || 1,
      meet = ((high.x - low.x) * high.dirZ - (high.z - low.z) * high.dirX) / turn,
      side = Math.sign(low.dirX * Math.sin(lookFrom) + low.dirZ * Math.cos(lookFrom)) || 1,
      foot = meet + side * (high.y - low.y) * STAIR_LENGTH,
      top = { ...alongIt(low, meet), y: high.y },
      upperEnd = Math.sign(projectOn(high, low)) || 1,
      onUpper = (metres) => alongIt({ ...high, ...top }, metres * upperEnd),
      path = [alongIt(low, foot + side * WALK), alongIt(low, foot), top, onUpper(WALK * 1.3)];
    return {
      path: from == low ? path : path.reverse(),
      besideStairs: { x: high.dirX * upperEnd * -5, z: high.dirZ * upperEnd * -5 }, // clear of the arrows
      floors: { low: alongIt(low, meet - side * 32), high: onUpper(-28) },
    };
  };

  // The view shows the platforms as in the picture on the page: the first one on the left
  const directionToFace = (station, platform, path) => {
    const row =
        network.change?.[planner.stations[station].id]?.side.find((r) => r.some((t) => t.split('|').includes(platform))) || [],
      numbered = row.filter((item) => /^\d/.test(item));
    const placeOf = (number) => {
      for (const { l, s, pf, direction } of network.pat) {
        const stop = s.indexOf(station);
        if (stop >= 0 && pf[stop] == number) return platformOf(station, l, direction);
      }
    };
    const first = numbered[0]?.split('|')[0],
      last = numbered.at(-1)?.split('|').at(-1),
      left = placeOf(first),
      right = placeOf(last),
      [a, b] = left && right && first != last ? [left, right] : [path[0], path.at(-1)];
    return Math.atan2(-(b.z - a.z), b.x - a.x);
  };

  /** from, to: { line, direction, platform }. change: how you change, see planner/paths.js */
  return (station, from, to, change) => {
    const start = platformOf(station, from.line, from.direction),
      end = platformOf(station, to.line, to.direction),
      isUnderground = Math.max(start.y, end.y) < 0,
      isParallel = Math.abs(start.dirX * end.dirX + start.dirZ * end.dirZ) > 0.7,
      onOneFloor = pathBetween(start, end, change.samePlatform),
      direction = directionToFace(station, from.platform, onOneFloor || [start, end]) + (isParallel ? 0.42 : 0.72),
      overFloors = onOneFloor ? null : pathOverFloors(start, end, direction),
      path = onOneFloor || overFloors.path,
      middleOf = (places) =>
        ['x', 'y', 'z'].map((axis) => {
          const values = places.map((place) => place[axis]);
          return (Math.min(...values) + Math.max(...values)) / 2;
        }),
      [x, y, z] = middleOf(path);
    const sign = (place) => ({ ...place, y: place.y + 1.5 }),
      onMap = (place) => [place.x, place.z, place.y];
    const stairs = overFloors && {
      ends: [path[1], path[2]].map((place) => onMap({ ...place, y: place.y - 0.35 })),
      isUp: end.y > start.y,
      middle: {
        x: (path[1].x + path[2].x) / 2 + overFloors.besideStairs.x,
        y: (path[1].y + path[2].y) / 2,
        z: (path[1].z + path[2].z) / 2 + overFloors.besideStairs.z,
      },
      // a place for the name of each floor: where you come from, and where you go
      from: sign(overFloors.floors[end.y > start.y ? 'low' : 'high']),
      to: sign(overFloors.floors[end.y > start.y ? 'high' : 'low']),
      middleWithFloors: middleOf([...path, overFloors.floors.low, overFloors.floors.high]),
    };
    return {
      path: path.map(onMap),
      stairs,
      isUnderground,
      from: sign(path[0]),
      to: sign(path.at(-1)),
      view: {
        x,
        y,
        z,
        d: change.samePlatform ? 92 : isUnderground ? 118 : 122,
        p: isUnderground ? 0.6 : 0.56,
        a: direction,
      },
      roof: isUnderground ? null : [x, z, OPEN_ROOF],
    };
  };
}

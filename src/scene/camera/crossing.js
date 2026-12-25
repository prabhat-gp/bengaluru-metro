const OPEN_ROOF = 110, // metres around the middle
  BELOW_TRACKS = -5,
  STAIR_LENGTH = 1.7, // metres for each metre of height
  WALK = 15, // metres on each platform
  TO_EDGE = 3, // metres from the middle of the upper platform to where the stairs reach it
  TURN = 0.88; // how far the camera turns from the upper platform to the lower one

/** The way from one platform to the other at a station, and a view that shows both */
export function makeCrossing({ network, planner, tracks, platformAt }) {
  // the middle of the platform for a direction. Trains keep to the left
  const platformOf = (station, line, direction) => {
    const place = platformAt(station, line),
      track = tracks[line],
      isIsland = track.islands.includes(track.stationAt[station]),
      side = (isIsland ? 2.7 : place.y < 0 ? 5.3 : 5.85) * direction;
    // the side of the platform that has no track, or the one farther from its own track
    const open = Math.sign(side) * (isIsland ? -1 : 1);
    return {
      ...place,
      x: place.x + place.dirZ * side,
      z: place.z - place.dirX * side,
      y: place.y + 1.4,
      open: [place.dirZ * open, -place.dirX * open],
    };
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
  const clearOfWall = (platform) => {
    // above the ground the platform has a wall that would hide the arrows
    const metres = platform.y > 0 ? -0.8 : 0;
    return { ...platform, x: platform.x + platform.open[0] * metres, z: platform.z + platform.open[1] * metres };
  };
  // Along the lower platform to the stairs, and up to where the other platform crosses above it.
  // The stairs come from the side of the upper platform that has no track, so nobody crosses one
  const pathOverFloors = (start, end) => {
    const [from, to] = [start, end].map(clearOfWall),
      [low, high] = from.y < to.y ? [from, to] : [to, from],
      turn = low.dirX * high.dirZ - low.dirZ * high.dirX || 1,
      meet = ((high.x - low.x) * high.dirZ - (high.z - low.z) * high.dirX) / turn,
      side = Math.sign(low.dirX * high.open[0] + low.dirZ * high.open[1]) || 1,
      // the stairs end at the edge of the platform, which is not always at a right angle to them
      edge = meet + (side * TO_EDGE) / Math.max(0.5, Math.abs(turn)),
      foot = edge + side * (high.y - low.y) * STAIR_LENGTH,
      top = { ...alongIt(low, meet), y: high.y },
      upperEnd = Math.sign(projectOn(high, low)) || 1,
      onUpper = (metres) => alongIt({ ...high, ...top }, metres * upperEnd),
      path = [
        alongIt(low, foot + side * WALK),
        alongIt(low, foot),
        { ...alongIt(low, edge), y: high.y },
        top,
        onUpper(WALK * 1.3),
      ],
      stairs = [path[1], path[2]];
    return {
      path: from == low ? path : path.reverse(),
      stairs,
      // seen from the open sides of both platforms, no train stands in front of the way
      lookFrom: Math.atan2(high.open[0] + low.open[0] * TURN, high.open[1] + low.open[1] * TURN),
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
      overFloors = onOneFloor ? null : pathOverFloors(start, end),
      path = onOneFloor || overFloors.path,
      direction = overFloors?.lookFrom ?? directionToFace(station, from.platform, path) + (isParallel ? 0.42 : 0.72),
      middleOf = (places) =>
        ['x', 'y', 'z'].map((axis) => {
          const values = places.map((place) => place[axis]);
          return (Math.min(...values) + Math.max(...values)) / 2;
        }),
      [x, y, z] = middleOf(path);
    const sign = (place) => ({ ...place, y: place.y + 1.5 }),
      onMap = (place) => [place.x, place.z, place.y],
      [foot, top] = overFloors?.stairs ?? [];
    const stairs = overFloors && {
      ends: [foot, top].map((place) => onMap({ ...place, y: place.y - 0.35 })),
      isUp: end.y > start.y,
      middle: {
        x: (foot.x + top.x) / 2 + overFloors.besideStairs.x,
        y: (foot.y + top.y) / 2,
        z: (foot.z + top.z) / 2 + overFloors.besideStairs.z,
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

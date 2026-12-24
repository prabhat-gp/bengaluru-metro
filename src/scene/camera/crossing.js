const OPEN_ROOF = 110, // metres around the middle
  BELOW_TRACKS = -5;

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
    // stairs from floor to floor
    const across = projectOn(to, from),
      way = Math.sign(across) || 1;
    return [alongIt(from, 34), alongIt(from, 13), alongIt(to, across + way * 7), alongIt(to, across + way * 28)];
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
      path = pathBetween(start, end, change.samePlatform),
      isUnderground = Math.max(start.y, end.y) < 0,
      isParallel = Math.abs(start.dirX * end.dirX + start.dirZ * end.dirZ) > 0.7,
      middle = (axis) => (Math.min(...path.map((p) => p[axis])) + Math.max(...path.map((p) => p[axis]))) / 2,
      [x, y, z] = [middle('x'), middle('y'), middle('z')];
    const sign = (place) => ({ ...place, y: place.y + 1.5 });
    return {
      path: path.map((place) => [place.x, place.z, place.y]),
      isUnderground,
      from: sign(path[0]),
      to: sign(path.at(-1)),
      view: {
        x,
        y,
        z,
        d: change.samePlatform ? 92 : isUnderground ? 118 : 122,
        p: isUnderground ? 0.6 : 0.56,
        a: directionToFace(station, from.platform, path) + (isParallel ? 0.42 : 0.72),
      },
      roof: isUnderground ? null : [x, z, OPEN_ROOF],
    };
  };
}

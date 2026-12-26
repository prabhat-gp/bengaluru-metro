import { WALK_SPEED, walkMinutes } from './road.js';

const LONG_BRIDGE = 60; // metres
// how well known a kind of place is: the metres added to its distance when choosing which ones to name at an exit
const NAMING_HANDICAP = {
  Mall: 0,
  Market: 0,
  Sight: 0,
  'Railway station': 0,
  'Bus station': 0,
  Stadium: 0,
  Museum: 100,
  Park: 150,
  Temple: 100,
  College: 200,
  Hospital: 250,
  Area: 250,
  Office: 200,
};

const pairs = (flat = []) => Array.from({ length: flat.length / 2 }, (_, i) => [flat[i * 2], flat[i * 2 + 1]]);
const lengthOf = (path) =>
  path.reduce((sum, point, i) => sum + (i ? Math.hypot(point[0] - path[i - 1][0], point[1] - path[i - 1][1]) : 0), 0);

export function makeExits(data, stations) {
  const byStation = stations.map(() => []);
  data.ent.forEach(([station, letter, x, z, side, access], key) =>
    byStation[station].push({ key, station, letter, x, z, side, hasLift: access == 1 }),
  );
  const exitsOf = (station) => byStation[station];
  const exit = (key) => {
    const entry = data.ent[key];
    return entry ? byStation[entry[0]].find((exit) => exit.key == key) : null;
  };

  for (const { k, shut, p, r, g, far, down = 0, lift, only } of data.over || []) {
    if (shut) {
      exit(k).shut = true;
      continue;
    }
    const path = pairs(p);
    exit(k).bridge = {
      road: r,
      group: g,
      across: far,
      stepsDown: down,
      hasLiftTower: Boolean(lift),
      only,
      path,
      long: lengthOf(path) > LONG_BRIDGE,
    };
  }

  // 1 or -1: the side of the tracks a point near a station is on
  const sideOfTracks = ({ x: sx, z: sz, lines }, x, z) => {
    const { path } = data.lines[lines[0]];
    let nearest = Infinity,
      side = 0;
    for (let i = 0; i < path.length - 3; i += 2) {
      const [ax, az, bx, bz] = path.slice(i, i + 4),
        dx = bx - ax,
        dz = bz - az,
        along = Math.max(0, Math.min(1, ((sx - ax) * dx + (sz - az) * dz) / (dx ** 2 + dz ** 2 || 1))),
        metres = Math.hypot(sx - ax - dx * along, sz - az - dz * along);
      if (metres >= nearest) continue;
      nearest = metres;
      side = Math.sign((z - az) * dx - (x - ax) * dz);
    }
    return side;
  };
  // One letter is one exit. Its ends are the places where it comes down to the street
  const exitGroups = (station) => {
    const groups = [];
    for (const exit of byStation[station]) {
      const id = exit.bridge?.group || exit.letter || exit.key,
        group = groups.find((other) => other.id == id);
      if (group) group.ends.push(exit);
      else groups.push({ id, letter: exit.letter, tracksSide: sideOfTracks(stations[station], exit.x, exit.z), ends: [exit] });
    }
    return groups;
  };

  // for every place, the stations within a walk: which exit to use, and the metres from there along the streets
  const walks = decodeWalks(data, byStation);
  // the exit to use for a place, and the minutes on foot
  const walkTo = (station, x, z, place) => {
    const metres = Math.hypot(station.x - x, station.z - z),
      known = walks[place]?.find((walk) => walk.station == station.i);
    if (known) return { exit: known.exit, metres, walk: Math.max(1, Math.round(known.metres / WALK_SPEED)) };
    const [closest] = byStation[station.i]
      .map(({ key, x: ex, z: ez }) => ({ key, metres: Math.hypot(ex - x, ez - z) }))
      .sort((a, b) => a.metres - b.metres);
    return { exit: closest ? closest.key : -1, metres, walk: walkMinutes(closest ? closest.metres : metres) };
  };

  let placesByExit = null;
  const placesNearExit = (key, count = 2) => {
    if (!placesByExit) {
      placesByExit = {};
      walks.forEach((list, place) => {
        const [name, type] = data.places[place];
        for (const { exit, metres } of list)
          if (exit >= 0 && metres < 800)
            (placesByExit[exit] ??= []).push({ name, metres, rank: metres + (NAMING_HANDICAP[type] ?? 300) });
      });
      for (const list of Object.values(placesByExit)) list.sort((a, b) => a.rank - b.rank);
    }
    return (placesByExit[key] || []).slice(0, count);
  };

  return { exitsOf, exit, exitGroups, walks, walkTo, placesNearExit };
}

// net.json keeps the walks as text, two or more characters a number: see tools/build_walks.py
function decodeWalks(data, byStation) {
  const text = data.walk || '',
    walks = [];
  let at = 0;
  const next = () => text.charCodeAt(at++) - 35;
  while (walks.length < data.places.length && at < text.length)
    walks.push(
      Array.from({ length: next() }, () => {
        const station = next(),
          exit = byStation[station][next()]?.key ?? -1;
        return { station, exit, metres: next() * 92 + next() };
      }),
    );
  return walks;
}

/**
 * Walks and bus rides as lines on the map. Their files load after the page is usable, so until then a way is a straight line.
 * tools/build_walks.py and tools/build_buses.py describe how they are written.
 */
export function makePaths({ files, data, buses, stations, exit, walks, links, ridesOf, stationStop, placeStop }) {
  const placeCount = data.places.length;
  let walkPaths = null,
    busPaths = null;

  const loadWalkPaths = () => {
    const reader = makeReader(files.walks),
      placesOf = stations.map(() => []); // bus stops at stations are numbered after the places
    walkPaths = new Map();
    walks.forEach((list, place) => list.forEach(({ station }) => placesOf[station].push(place)));
    buses?.stop.forEach(([station], stop) => placesOf[station].push(placeCount + stop));
    placesOf.forEach((places, station) => {
      const done = [];
      for (const place of places) walkPaths.set(walkKey(station, place), reader.nextPath(done));
    });
    ridesOf.forEach((directions, place) =>
      directions.flat().forEach(([link]) => {
        const { placeStop: stop } = links[link],
          key = stopWalkKey(stop, place);
        if (walkPaths.has(key)) return;
        const start = [halfEven(buses.xy[stop * 2]), halfEven(buses.xy[stop * 2 + 1])];
        walkPaths.set(key, reader.points([start], reader.number()).slice(1));
      }),
    );
  };
  const walkPath = (key) => {
    if (!files.walks?.length) return null;
    if (!walkPaths) loadWalkPaths();
    return scaled(walkPaths.get(key), 2);
  };
  const walkFromStation = (station, place) => (place === undefined ? null : walkPath(walkKey(station, place)));

  const busPath = (link) => {
    if (!files.busways?.length) return null;
    if (!busPaths) {
      const reader = makeReader(files.busways),
        doneOf = {};
      busPaths = links.map(({ station }) => reader.nextPath((doneOf[station] ??= [])));
    }
    return scaled(busPaths[link], 4);
  };

  /**
   * One end of a trip as lines, from the station outwards: [{ mode, points, rough }].
   * bridgeHeight: how high the foot bridges of this station are. The way over them is part of the walk.
   */
  const pathOf = (connection, place, bridgeHeight = 0) => {
    const { mode, station } = connection;
    if (mode == 'here' || !place.isPlace) return [];
    const gate = exit(connection.exit) || station,
      from = [gate.x, gate.z],
      to = [place.x, place.z],
      bridge = gate.bridge?.path || [],
      stairs = bridge.length - (gate.bridge?.stepsDown ?? 0),
      overBridge = bridge.map((point, i) => [...point, i < stairs ? bridgeHeight : 0.5]).slice(0, -1);
    if (mode == 'bus') {
      const { bus, link } = connection,
        boarding = stationStop(bus),
        alighting = placeStop(bus),
        toBus = walkFromStation(station.i, placeCount + bus.stop) || [from, [boarding.x, boarding.z]],
        fromBus = place.i !== undefined && walkPath(stopWalkKey(bus.placeStop, place.i));
      return [
        { mode: 'walk', points: [...overBridge, ...toBus] },
        { mode: 'bus', points: [[boarding.x, boarding.z], ...(busPath(link) || []), [alighting.x, alighting.z]] },
        { mode: 'walk', points: fromBus || [[alighting.x, alighting.z], to] },
      ];
    }
    const streets = walkFromStation(station.i, place.i),
      line = streets || [from, to],
      rough = !streets;
    if (mode == 'walk') return [{ mode, points: [...overBridge, ...line], rough }];
    return [...(overBridge.length ? [{ mode: 'walk', points: [...overBridge, from] }] : []), { mode, points: line, rough }];
  };

  return { pathOf };
}

const walkKey = (station, place) => station * 1e4 + place,
  stopWalkKey = (stop, place) => `b${stop},${place}`;
const scaled = (path, factor) => (path?.length > 1 ? path.map(([x, z]) => [x * factor, z * factor]) : null);
// half of a number, rounded to the even one as Python does
const halfEven = (value) => {
  const half = value / 2;
  return half % 1 ? 2 * Math.round(half / 2) : half;
};

// numbers of seven bits a byte, and paths as steps from point to point
function makeReader(bytes) {
  let at = 0;
  const number = () => {
    let value = 0,
      shift = 0,
      byte;
    do {
      byte = bytes[at++];
      value |= (byte & 127) << shift;
      shift += 7;
    } while (byte & 128);
    return value;
  };
  const signed = () => {
    const value = number();
    return value & 1 ? -(value + 1) / 2 : value / 2;
  };
  const points = (path, count) => {
    let [x, z] = path.at(-1) || [0, 0];
    for (let i = 0; i < count; i++) path.push([(x += signed()), (z += signed())]);
    return path;
  };
  // a path can start with the beginning of an earlier one
  const nextPath = (done) => {
    const back = number(),
      shared = back ? number() : 0,
      count = number(),
      path = points(back ? done[done.length - back].slice(0, shared) : [], count);
    done.push(path);
    return path;
  };
  return { number, points, nextPath };
}

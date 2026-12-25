import { clamp, smooth } from '../math.js';
import { linearColour } from '../geometry.js';
import { DECK, ISLAND, LANE, PIECE } from '../measures.js';

const TUNNEL = -13, // height of the track
  LOWER_TUNNEL = -22, // under another line
  // where a line runs higher than usual: between which stations, how high, length of the slope
  HIGH = {
    YELLOW: { from: 'RGDT', to: 'SBJT', height: 18.5, slope: 420 }, // on top of a road flyover
    PINK: { from: 'JDHP', to: 'JDHP', height: 27.5, slope: 480 }, // over the Yellow Line
  },
  LOW = { GREEN: 'KGWA' },
  ROUND_BY = 24, // pieces on either side that round a corner, on the map seen from far away
  SAME_PLACE = 300, // metres: stations of two lines that belong together
  HOLD_BY = 111; // pieces around a station where the rounded line comes back to it

const toPairs = (numbers) => Array.from({ length: numbers.length / 2 }, (_, i) => [numbers[i * 2], numbers[i * 2 + 1]]);

const inEqualSteps = (points, step) => {
  const result = [];
  let left = 0;
  for (let i = 1; i < points.length; i++) {
    const [x, z] = points[i - 1],
      dx = points[i][0] - x,
      dz = points[i][1] - z,
      length = Math.hypot(dx, dz);
    let along = left;
    for (; along < length; along += step) result.push([x + (dx * along) / length, z + (dz * along) / length]);
    left = along - length;
  }
  return [...result, [...points.at(-1)]];
};
// each value moves towards its neighbours, the two ends stay
const relax = (values, rounds) => {
  const result = Float64Array.from(values);
  for (let round = 0; round < rounds; round++) {
    let before = result[0];
    for (let i = 1; i < result.length - 1; i++) {
      const value = result[i];
      result[i] = (before + value * 2 + result[i + 1]) / 4;
      before = value;
    }
  }
  return [...result];
};
const relaxPoints = (points, rounds) => {
  const [x, z] = [0, 1].map((k) =>
    relax(
      points.map((point) => point[k]),
      rounds,
    ),
  );
  return points.map((_, i) => [x[i], z[i]]);
};

const nearestIndex = (points, { x, z }) => {
  let nearest = 0,
    least = Infinity;
  points.forEach((point, i) => {
    const distance = (point[0] - x) ** 2 + (point[1] - z) ** 2;
    if (distance < least) [nearest, least] = [i, distance];
  });
  return nearest;
};
// the middle of the points around each one. Beyond the ends the line is mirrored
const roundCorners = (points) => {
  const last = points.length - 1,
    mirror = (end, point) => [2 * end[0] - point[0], 2 * end[1] - point[1]];
  const at = (i) => {
    if (i < 0) return mirror(points[0], points[-i]);
    return i > last ? mirror(points[last], points[2 * last - i]) : points[i];
  };
  let [x, z] = [0, 0];
  for (let i = -ROUND_BY; i <= ROUND_BY; i++) {
    x += at(i)[0];
    z += at(i)[1];
  }
  return points.map((_, i) => {
    const middle = [x / (2 * ROUND_BY + 1), z / (2 * ROUND_BY + 1)],
      [comes, goes] = [at(i + ROUND_BY + 1), at(i - ROUND_BY)];
    x += comes[0] - goes[0];
    z += comes[1] - goes[1];
    return middle;
  });
};

/**
 * The shape of each line, in pieces of 10 m. A track has points [x, z], with lengths (metres from its start) and heights for each;
 * stationAt (metres, by station), ends (the pieces of the first and the last station), softPoints (as it is drawn from far away),
 * islands (metres, where a platform lies between the tracks) and mouths of tunnels { at, direction }.
 */
export function makeTrackShapes(world) {
  const { network, planner, softness } = world,
    stationIndex = Object.fromEntries(planner.stations.map(({ id, i }) => [id, i]));

  const makeTrack = (line) => {
    const { path, tail, ug: undergroundParts, st: stations, c } = network.lines[line];
    let points = relaxPoints(inEqualSteps(toPairs(path), PIECE), 10);
    const isUnder = points.map((_, i) => undergroundParts.some(([a, b]) => i / points.length > a && i / points.length < b));
    // behind the last stations the tracks go on: there the trains turn around
    const tailFrom = (end, more) => inEqualSteps([points.at(end), ...toPairs(more)], PIECE).slice(1, -1),
      before = tailFrom(0, tail[0]).reverse(),
      after = tailFrom(-1, tail[1]);
    const isUnderground = [...before.map(() => isUnder[0]), ...isUnder, ...after.map(() => isUnder.at(-1))];
    points = [...before, ...points, ...after];

    const lengths = [0];
    for (let i = 1; i < points.length; i++)
      lengths.push(lengths[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    const stationPieces = Object.fromEntries(stations.map((i) => [i, nearestIndex(points, planner.stations[i])])),
      stationAt = Object.fromEntries(stations.map((i) => [i, lengths[stationPieces[i]]])),
      pieces = Object.values(stationPieces);

    const high = HIGH[line],
      highEnds = high && [stationAt[stationIndex[high.from]], stationAt[stationIndex[high.to]]],
      lowAt = LOW[line] ? stationAt[stationIndex[LOW[line]]] : -Infinity;
    const heightAt = (at, i) => {
      if (isUnderground[i]) return Math.abs(at - lowAt) < 230 ? LOWER_TUNNEL : TUNNEL;
      const isHigh = high && at > Math.min(...highEnds) - high.slope && at < Math.max(...highEnds) + high.slope;
      return isHigh ? high.height : DECK;
    };
    return {
      line,
      points,
      lengths,
      heights: relax(lengths.map(heightAt), 220),
      stationAt,
      ends: [Math.min(...pieces), Math.max(...pieces)],
      length: lengths.at(-1),
      start: before.length * PIECE, // metres of tail before the line itself
      colour: linearColour(c),
      islands: [],
      mouths: [],
    };
  };

  /** Fills `out` with the point some metres along a track: { x, y, z, index, share }, the last two for the piece it is on */
  const pointAt = ({ points, lengths, heights, length }, metres, out) => {
    const along = clamp(metres, 0, length - 0.01);
    let i = Math.min(lengths.length - 2, Math.floor(along / PIECE));
    while (i > 0 && lengths[i] > along) i--;
    while (i < lengths.length - 2 && lengths[i + 1] < along) i++;
    const share = (along - lengths[i]) / (lengths[i + 1] - lengths[i] || 1);
    out.x = points[i][0] + (points[i + 1][0] - points[i][0]) * share;
    out.z = points[i][1] + (points[i + 1][1] - points[i][1]) * share;
    out.y = heights[i] + (heights[i + 1] - heights[i]) * share;
    out.index = i;
    out.share = share;
    return out;
  };

  // From far away the corners are round, as on a printed map. At its ends and where lines meet a line stays where it is
  const softenLine = (points, fixedPieces) => {
    const soft = roundCorners(roundCorners(roundCorners(points)));
    for (const piece of fixedPieces) {
      const dx = points[piece][0] - soft[piece][0],
        dz = points[piece][1] - soft[piece][1];
      for (let j = Math.max(0, piece - HOLD_BY + 1); j < Math.min(points.length, piece + HOLD_BY); j++) {
        const share = (1 - ((j - piece) / HOLD_BY) ** 2) ** 2;
        soft[j] = [soft[j][0] + dx * share, soft[j][1] + dz * share];
      }
    }
    return soft;
  };
  const soften = (track) => {
    const { points, lengths, stationAt, ends } = track,
      isFixed = (i) => planner.stations[i].lines.length > 1 || ends.some((end) => lengths[end] == stationAt[i]),
      fixed = Object.keys(stationAt).filter(isFixed);
    return softenLine(
      points,
      fixed.map((i) => pointAt(track, stationAt[i], {}).index),
    );
  };
  /**
   * A line that is not built yet: its points, the soft ones, and for each station its piece, whether it is an end or on two lines,
   * and whether another line has a dot there already
   */
  const makePlannedTrack = ({ path, st: stations }, index) => {
    const way = relaxPoints(inEqualSteps(toPairs(path), PIECE), 10),
      pieces = stations.map(([, x, z]) => nearestIndex(way, { x, z })),
      stationsOf = (lines) => lines.flatMap((line) => line.st.map(([, x, z]) => ({ x, z }))),
      earlier = stationsOf(network.fut.slice(0, index)),
      others = [...planner.stations, ...earlier, ...stationsOf(network.fut.slice(index + 1))],
      // it can start at a station of another line that is not on its own list
      joined = [way[0], way.at(-1)].flatMap(([x, z]) =>
        others.filter((other) => Math.hypot(other.x - x, other.z - z) < SAME_PLACE),
      ),
      used = [...pieces, ...joined.map((other) => nearestIndex(way, other))],
      first = Math.min(...used),
      points = way.slice(first, Math.max(...used) + 1);
    const stops = stations.map(([, x, z], i) => {
        const isNear = (other) => Math.hypot(other.x - x, other.z - z) < SAME_PLACE;
        return {
          piece: pieces[i] - first,
          isKey: i == 0 || i == stations.length - 1 || others.some(isNear),
          isDouble: earlier.some(isNear) || planner.stations.some((other) => other.lines.length > 1 && isNear(other)),
        };
      }),
      keys = stops.filter(({ isKey }) => isKey);
    return {
      points,
      stops,
      softPoints: softenLine(
        points,
        keys.map(({ piece }) => piece),
      ),
    };
  };
  /** Moves a point found with pointAt to where it is drawn at the moment */
  const moveToShown = ({ softPoints }, point) => {
    if (softness.value <= 0.001) return point;
    const [a, b] = [softPoints[point.index], softPoints[point.index + 1]];
    point.x += (a[0] + (b[0] - a[0]) * point.share - point.x) * softness.value;
    point.z += (a[1] + (b[1] - a[1]) * point.share - point.z) * softness.value;
    return point;
  };

  const tracks = Object.fromEntries(Object.keys(network.lines).map((line) => [line, makeTrack(line)]));
  for (const track of Object.values(tracks)) track.softPoints = soften(track);
  const plannedTracks = network.fut.map(makePlannedTrack);

  // network.change lists tracks and platforms as you pass them, left to right. A platform between two tracks of one line lies in the middle,
  // and the tracks move apart around it. Between tracks of two lines it is one platform for both
  const sharedPlatforms = [],
    LETTERS = { PURPLE: 'P', GREEN: 'G', YELLOW: 'Y', PINK: 'K' };
  for (const [id, { side: rows }] of Object.entries(network.change || {})) {
    const station = stationIndex[id],
      lineOf = (item) =>
        item && Object.keys(tracks).find((line) => network.lines[line].st.includes(station) && LETTERS[line] == item[0]);
    for (const row of rows)
      row.forEach((item, i) => {
        const [left, right] = [lineOf(row[i - 1]), lineOf(row[i + 1])];
        if (!item.includes('|') || !left || !right) return;
        if (left == right) tracks[left].islands.push(tracks[left].stationAt[station]);
        else sharedPlatforms.push({ station, lines: [left, right] });
      });
  }
  /** How much further from the middle the tracks are, near a platform between them */
  const islandOffset = ({ islands }, metres) =>
    ISLAND * Math.max(0, ...islands.map((at) => smooth(clamp((156 - Math.abs(metres - at)) / 78))));
  const laneAt = (track, metres) => LANE + islandOffset(track, metres);

  Object.assign(world, {
    tracks,
    plannedTracks,
    pointAt,
    soften: moveToShown,
    islandOffset,
    laneAt,
    sharedPlatforms,
    stationIndex,
    toPairs,
  });
}

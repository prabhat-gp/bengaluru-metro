import { DAY, hourOf } from './calendar.js';
import { MAX_TRAINS } from './network.js';
import {
  AUTO_WAIT,
  BUS_SPEED,
  STREET_FACTOR,
  TOP_SPEED,
  WALKABLE,
  WALK_SPEED,
  autoDayFare,
  autoEffort,
  autoFare,
  busEffort,
  carSpeed,
  roadMinutes,
  walkEffort,
  walkMinutes,
} from './road.js';

export const INSIDE = 2; // minutes between the street and the platform: gates, bag check and stairs. An estimate
const LONG_WAIT = 2700, // seconds
  EPSILON = 1e-6;

const isRoad = ({ mode }) => mode == 'bus' || mode == 'auto',
  roadKm = (connection) => (isRoad(connection) ? (connection.metres * STREET_FACTOR) / 1000 : 0),
  insideMinutes = ({ mode }) => (mode == 'here' ? 0 : INSIDE),
  leadSeconds = (connection) => (connection.minutes + insideMinutes(connection)) * 60, // between the door and the platform
  splitMoment = (seconds) => [Math.floor(seconds / DAY), seconds - Math.floor(seconds / DAY) * DAY];

// minutes between two buses at a time of day, 0 when none runs
const busInterval = ({ every, everyEvening, from, until }, t) => {
  let time = hourOf(t) * 3600;
  if (time < 4 * 3600) time += DAY;
  if (time < from || time > until) return 0;
  if (time >= 21 * 3600) return everyEvening;
  return time < 7 * 3600 ? every * 2 : every;
};

// a lower bound for what a connection can cost while nobody drives faster than this speed
const leastCost = ({ mode, walk, km }, speed) => {
  if (mode == 'here') return 0;
  if (mode == 'walk') return walk + walkEffort(walk);
  if (mode == 'auto') return AUTO_WAIT + roadMinutes(km, speed) + autoEffort(autoDayFare(km));
  const ride = roadMinutes(km, speed * BUS_SPEED);
  return walk + 1 + ride + busEffort(walk, 1, ride);
};

/**
 * Trips from door to door. An end is a station { station } or a place { x, z, i }. Any station can be the right one to start from or to
 * get off at, and the rest is a walk, a bus or an auto. Everything is compared by one figure, the cost: the minutes until you are there,
 * plus extra minutes for what people like less (walking far, waiting, changing, paying).
 */
export function makeTripFinder({ data, network, calendar, timetable, exits, buses }) {
  const { stations, nearest, leastChangeCost } = network,
    { isQuietDay } = calendar,
    { metroTrips } = timetable,
    { links, ridesOf } = buses;

  const busConnections = (end, isArriving) => {
    const direction = isArriving ? 0 : 1;
    let place = end.i,
      extraWalk = 0;
    if (place === undefined) {
      // the position of a person is not a place with buses of its own: use one close by
      let closest = 500;
      data.places.forEach(([, , x, z], i) => {
        const metres = Math.hypot(x - end.x, z - end.z);
        if (metres >= closest || !ridesOf[i]?.[direction].length) return;
        closest = metres;
        place = i;
      });
      extraWalk = walkMinutes(closest);
    }
    return (ridesOf[place]?.[direction] || []).map(([link, walk]) => {
      const bus = links[link],
        station = stations[bus.station],
        placeWalk = walk + extraWalk;
      return {
        station,
        mode: 'bus',
        walk: bus.walk + placeWalk,
        stationWalk: bus.walk,
        placeWalk,
        km: bus.km,
        exit: bus.exit,
        metres: Math.hypot(station.x - end.x, station.z - end.z),
        link,
        bus,
      };
    });
  };
  // every way between an end and the metro
  const connectionsOf = (end, isArriving) => {
    if (end.station) return [{ station: end.station, mode: 'here', walk: 0, exit: -1 }];
    const found = [];
    for (const station of stations) {
      const way = exits.walkTo(station, end.x, end.z, end.i),
        km = (way.metres * STREET_FACTOR) / 1000;
      if (way.metres <= WALKABLE) found.push({ station, mode: 'walk', ...way });
      if (km > 0.8) found.push({ station, mode: 'auto', ...way, walk: 0, km });
    }
    return [...found, ...busConnections(end, isArriving)];
  };

  // a connection at a time of day, or null when no bus runs. extra: the minutes it feels longer than it is
  const timed = (connection, day, t) => {
    const { mode, walk, km, bus } = connection;
    if (mode == 'here') return { ...connection, minutes: 0, extra: 0 };
    if (mode == 'walk') return { ...connection, minutes: walk, extra: walkEffort(walk) };
    const speed = carSpeed(isQuietDay(day), t);
    if (mode == 'auto') {
      const ride = roadMinutes(km, speed),
        fare = autoFare(km, t);
      return { ...connection, minutes: AUTO_WAIT + ride, ride, fare: [fare, fare], extra: autoEffort(fare) };
    }
    const every = busInterval(bus, t);
    if (!every) return null;
    const wait = Math.max(1, 0.6 * every),
      ride = roadMinutes(km, speed * BUS_SPEED);
    return {
      ...connection,
      minutes: walk + wait + ride,
      ride,
      wait,
      every,
      fare: bus.fare,
      extra: busEffort(walk, wait, ride),
    };
  };

  // the quickest ride between any two stations at any time, in seconds and with the easiest changes: no real trip is better
  const quickest = (() => {
    const count = stations.length,
      table = new Float64Array(count * count).fill(Infinity);
    for (const { s, a, d } of data.pat)
      for (let i = 0; i < s.length; i++)
        for (let j = i + 1; j < s.length; j++) {
          const key = s[i] * count + s[j];
          table[key] = Math.min(table[key], a[j] - d[i]);
        }
    for (const via of stations) {
      if (via.lines.length < 2) continue;
      const change = leastChangeCost(via);
      for (let from = 0; from < count; from++)
        for (let to = 0; to < count; to++) {
          const seconds = table[from * count + via.i] + change + table[via.i * count + to];
          if (seconds < table[from * count + to] && from != to) table[from * count + to] = seconds;
        }
    }
    return table;
  })();

  /**
   * The best trip, exactly: pairs of stations are tried in the order of the least they could cost, until no pair left can win.
   * limits: { access, egress } say which connections are allowed, maxTrains, and maxRoad in km
   */
  const solve = (query, limits = {}) => {
    const { day, t, topSpeed, tripCache } = query,
      maxTrains = limits.maxTrains || MAX_TRAINS,
      maxRoad = (limits.maxRoad ?? query.maxRoad) + EPSILON,
      isAllowed = (filter) => (connection) => (!filter || filter(connection)) && roadKm(connection) <= maxRoad;

    const egressAt = stations.map(() => []);
    for (const egress of query.egresses.filter(isAllowed(limits.egress))) egressAt[egress.station.i].push(egress);
    const smallest = (values) => Math.min(Infinity, ...values),
      leastEgress = egressAt.map((list) => smallest(list.map((egress) => leastCost(egress, topSpeed) + insideMinutes(egress)))),
      leastRoad = egressAt.map((list) => smallest(list.map(roadKm)));

    const pairs = [];
    for (const access of query.accesses.filter(isAllowed(limits.access))) {
      const start = access.minutes + access.extra + insideMinutes(access);
      for (let to = 0; to < stations.length; to++) {
        if (roadKm(access) + leastRoad[to] > maxRoad) continue;
        const least = start + quickest[access.station.i * stations.length + to] / 60 + leastEgress[to];
        if (least < Infinity) pairs.push({ access, to, least });
      }
    }
    pairs.sort((a, b) => a.least - b.least);

    const firstTrip = (from, to, time) => {
      const key = [from, to, time, maxTrains].join();
      if (!tripCache.has(key)) tripCache.set(key, metroTrips(from, to, day, time, 1, maxTrains)[0]);
      return tripCache.get(key);
    };
    let best = null;
    query.tried = 0;
    for (const { access, to, least } of pairs) {
      if (best && least > best.cost + EPSILON) break;
      query.tried++;
      const trip = firstTrip(access.station.i, to, t + leadSeconds(access));
      if (!trip) continue;
      const daysLater = (trip.day - day) * DAY,
        leave = daysLater + trip.dep - leadSeconds(access);
      for (const connection of egressAt[to]) {
        if (roadKm(access) + roadKm(connection) > maxRoad) continue;
        const egress = timed(connection, trip.day, trip.arr + insideMinutes(connection) * 60);
        if (!egress) continue;
        const cost = (daysLater + trip.cost - t) / 60 + access.extra + insideMinutes(egress) + egress.minutes + egress.extra;
        // of two equal ones, the one that lets you leave later
        if (!best || cost < best.cost - EPSILON || (cost < best.cost + EPSILON && leave > best.leave))
          best = { access, egress, trip, cost, leave };
      }
    }
    return best;
  };

  const describe = (way, { day, t }) => {
    const { access, egress, trip } = way;
    return {
      ...way,
      minutes: ((trip.day - day) * DAY + trip.arr - t + leadSeconds(egress)) / 60,
      walk: access.walk + egress.walk,
      changes: trip.legs.length - 1,
      fare: trip.fare + (access.fare?.[0] || 0) + (egress.fare?.[0] || 0),
      id: [access.station.i, access.mode, egress.station.i, egress.mode, ...trip.legs.map(({ line }) => line)].join(),
    };
  };
  // other good ways, each of them better at something: time, money, walking or changes
  const otherWays = (query, main, toPlace, maxRoad) => {
    const { access, egress } = main,
      ways = [main];
    const tryWith = (limits) => {
      const found = solve(query, { ...limits, maxRoad });
      if (!found) return;
      const way = describe(found, query);
      if (ways.some((other) => other.id == way.id) || way.minutes > main.minutes * 1.7 + 12) return;
      const isBetterThan = (other) =>
        way.minutes < other.minutes - 2.5 ||
        way.fare < other.fare - 14 ||
        way.walk < other.walk - 4 ||
        way.changes < other.changes;
      if (ways.every(isBetterThan)) ways.push(way);
    };
    const uses = (mode) => access.mode == mode || egress.mode == mode,
      without = (test) => ({ access: (connection) => !test(connection), egress: (connection) => !test(connection) }),
      endingWith = (mode) => ({
        access: (connection) => connection.mode == access.mode,
        egress: (connection) => connection.mode == mode,
      });
    if (uses('auto')) tryWith(without(({ mode }) => mode == 'auto'));
    if (uses('bus')) tryWith(without(({ mode }) => mode == 'bus'));
    if (isRoad(access) || isRoad(egress)) tryWith(without(isRoad));
    if (main.changes) tryWith({ maxTrains: main.changes });
    if (main.walk > 9 && !isRoad(egress) && toPlace) tryWith({ egress: isRoad });
    if (egress.mode == 'auto') tryWith(endingWith('bus'));
    if (egress.mode == 'bus' || (egress.mode == 'walk' && egress.walk > 9)) tryWith(endingWith('auto'));
    return ways
      .slice(1)
      .sort((a, b) => a.cost - b.cost)
      .slice(0, 3);
  };

  const gapKm = (end) => (end.station ? 0 : (nearest(end.x, end.z)[0].metres * STREET_FACTOR) / 1000);
  const topSpeedWithin = (hours, day, t) => {
    const speeds = [];
    for (let hour = 0; hour <= hours; hour += 0.25) {
      const time = t + hour * 3600;
      speeds.push(carSpeed(isQuietDay(day + Math.floor(time / DAY)), time));
    }
    return Math.max(...speeds);
  };
  // when one end is a station that is the best one for the other end too, no train is needed
  const withoutTrain = (from, to, { day, t, accesses, egresses }) => {
    const station = from.station || to.station;
    if (!station || (from.station && to.station)) return null;
    const maxRoad = gapKm(from.station ? to : from) * 1.3 + 0.9,
      effort = ({ minutes, extra }) => minutes + extra;
    return (from.station ? egresses : accesses)
      .filter((connection) => connection.station == station && roadKm(connection) <= maxRoad)
      .map((connection) => timed(connection, day, t))
      .filter(Boolean)
      .sort((a, b) => effort(a) - effort(b))[0];
  };

  /**
   * The best trip at a time: { ways, direct }, the best way first. Or, instead of ways: alone (no train is needed), onFoot (walking is
   * quicker) or noMetro (it does not reach there). closed: no train at this hour, the ways are for the first ones of the morning.
   */
  function trip(from, to, day, t, isRetry) {
    const start = from.station || from,
      goal = to.station || to,
      km = (Math.hypot(start.x - goal.x, start.z - goal.z) * STREET_FACTOR) / 1000,
      gaps = gapKm(from) + gapKm(to),
      // The metro does the travelling. A bus or an auto closes the gap between a door and a station, so its km are limited
      neededRoad = 1.25 * gaps + 2.5;
    const query = {
      day,
      t,
      accesses: connectionsOf(from, false)
        .map((connection) => timed(connection, day, t))
        .filter(Boolean),
      egresses: connectionsOf(to, true),
      tripCache: new Map(),
      maxRoad: Math.max(neededRoad, km * 0.5),
      topSpeed: topSpeedWithin(3, day, t),
    };
    let best = solve(query);
    if (!best || best.cost > 180) {
      query.topSpeed = TOP_SPEED;
      best = solve(query);
    }
    const { tried } = query,
      direct = {
        km,
        walk: Math.max(1, Math.round((km * 1000) / WALK_SPEED)),
        auto: AUTO_WAIT + roadMinutes(km, carSpeed(isQuietDay(day), t)),
        fare: autoFare(km, t),
      };

    const wait = best && !isRetry ? (best.trip.day - day) * DAY + best.trip.dep - t - leadSeconds(best.access) : 0;
    if (wait > LONG_WAIT) {
      const first = trip(from, to, day + Math.floor((t + wait) / DAY), (t + wait) % DAY, true);
      if (first?.ways) return { ...first, closed: direct };
    }

    const alone = withoutTrain(from, to, query);
    if (alone && (!best || alone.minutes + alone.extra <= best.cost))
      return { alone, isEgress: Boolean(from.station), direct, tried };
    // lines that no other line meets yet: there is no way by train
    if (!best) return { noMetro: direct, isApart: true, direct, tried };
    direct.isBetter = direct.auto + autoEffort(direct.fare) < best.cost;
    if (direct.walk <= 25 && direct.walk + walkEffort(direct.walk) <= best.cost) return { onFoot: direct, direct, tried };
    if (gaps > km * 0.85) return { noMetro: direct, direct, tried };
    const main = describe(best, query),
      others = otherWays(query, main, !to.station, Math.max(neededRoad, Math.min(km * 0.35, 7)));
    return { ways: [main, ...others], direct, tried };
  }

  // the next departures for a way. The road part is timed again for each, since traffic and buses change with the hour
  const departures = (way, day, t, count = 6) => {
    const { access, egress } = way,
      trips = metroTrips(access.station.i, egress.station.i, day, t + leadSeconds(access), count);
    for (const next of trips)
      next.egress = timed(egress, next.day, next.arr + insideMinutes(egress) * 60) || { ...egress, isUnavailable: true };
    return trips;
  };

  const arrivalOf = (next) => next.day * DAY + next.arr + leadSeconds(next.egress),
    leavingOf = (way, next) => next.day * DAY + next.dep - leadSeconds(way.access);
  // the last departures of a way that are there in time, earliest first
  const departuresBy = (way, latest, earliestLeave, count = 6) => {
    for (const margin of [4500, 14400]) {
      const inTime = departures(way, ...splitMoment(latest - (way.minutes || 60) * 60 - margin), 90).filter(
        (next) =>
          !next.egress.isUnavailable &&
          arrivalOf(next) <= latest &&
          latest - arrivalOf(next) < 4 * 3600 &&
          leavingOf(way, next) >= earliestLeave,
      );
      if (inTime.length) return inTime.slice(-count);
    }
    return [];
  };

  /**
   * A trip that arrives by a time. Every way gets its departures, the last one is the one to take. now: this moment in seconds, if trains
   * that have left are of no use. late: nothing gets there by then, these are the first trains that go.
   */
  function tripBy(from, to, day, t, now = Infinity) {
    const latest = day * DAY + t,
      isAhead = now < latest;
    // How long it takes depends on the hour, and the hour on how long it takes
    let guess = 3600,
      found = null;
    for (let round = 0; round < 3; round++) {
      found = trip(from, to, ...splitMoment(latest - guess));
      if (!found?.ways) return found && { ...found, by: true };
      const next = found.ways[0].minutes * 60 + 240;
      if (found.closed || Math.abs(next - guess) < 420) break;
      guess = Math.min(next, 4 * 3600);
    }

    const inTime = (result) =>
        result.ways
          .map((way) => ({ ...way, departures: departuresBy(way, latest, isAhead ? now - 60 : -Infinity) }))
          .filter((way) => way.departures.length),
      lastLeave = (ways) => Math.max(...ways.map((way) => leavingOf(way, way.departures.at(-1))));
    let ways = inTime(found);
    // another way may let you leave clearly later, mostly near the last trains of the night
    for (let round = 0, misses = 0, step = 480; round < 6 && misses < 3 && ways.length; round++) {
      const later = lastLeave(ways) + step,
        result = later < latest && trip(from, to, ...splitMoment(later));
      if (!result || !result.ways || result.closed) break;
      const better = result.ways.some((way) => later + way.minutes * 60 <= latest) ? inTime(result) : [];
      if (better.length && lastLeave(better) > lastLeave(ways)) {
        found = result;
        ways = better;
        misses = 0;
        step = 480;
      } else {
        misses++;
        step += 360;
      }
    }
    if (ways.length) return { ...found, closed: undefined, ways, by: true };
    const first = isAhead ? trip(from, to, ...splitMoment(now)) : found;
    return first && { ...first, ...(first.ways ? { late: true } : {}), by: true };
  }

  return { trip, tripBy, departures, connectionsOf, timed, leadSeconds, insideMinutes };
}

import { DAY } from './calendar.js';
import { MAX_TRAINS } from './network.js';

/**
 * Trains between stations. A run is one train from end to end: { pattern, start, end, line, dir }. Its pattern comes from net.json:
 * s the stations, a and d the seconds from the start to each arrival and departure, pf the platforms.
 * Times are seconds after midnight of the service day and may run past 24 hours.
 */
export function makeTimetable(data, network, { serviceOf }) {
  const { stations, chains, changeBetween, changePenalty, fare, cardFare } = network;

  // at: where a train calls at a station. On a ring it may call twice; first has the earlier time then
  for (const pattern of data.pat) {
    pattern.at = new Map(pattern.s.map((station, i) => [station, i]));
    pattern.first = new Map(pattern.s.map((station, i) => [station, i]).reverse());
  }

  const runCache = {};
  const runsOf = (service) =>
    (runCache[service] ??= data.pat
      .flatMap((pattern, i) =>
        (data.svc[service][i] || []).map((start) => ({
          pattern,
          start,
          end: start + pattern.a.at(-1),
          line: pattern.l,
          dir: pattern.dir,
        })),
      )
      .sort((a, b) => a.start - b.start));

  const lineCache = {};
  const runsOn = (service, line) =>
    (lineCache[service + line] ??= (() => {
      const runs = runsOf(service).filter((run) => run.line == line);
      return { runs, longest: Math.max(0, ...runs.map((run) => run.end - run.start)) };
    })());
  const firstFrom = (runs, time) => {
    let low = 0,
      high = runs.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (runs[middle].start < time) low = middle + 1;
      else high = middle;
    }
    return low;
  };
  // where a run calls at both stations in this order, or null
  const callsAt = (run, from, to) => {
    const { at, first } = run.pattern;
    if (!at.has(from) || !at.has(to)) return null;
    let [i, j] = [at.get(from), first.get(to)];
    if (j <= i) j = at.get(to);
    if (j <= i) [i, j] = [first.get(from), first.get(to)];
    if (j <= i) j = at.get(to);
    return j <= i ? null : { run, i, j };
  };
  const depOf = ({ run, i }) => run.start + run.pattern.d[i],
    arrOf = ({ run, j }) => run.start + run.pattern.a[j],
    boardPlatform = ({ run, i }) => run.pattern.pf[i],
    exitPlatform = ({ run, j }) => run.pattern.pf[j];

  // the next train that can still be caught, coming from a platform when it is a change
  const nextRide = (service, [line, from, to], time, fromPlatform) => {
    const { runs, longest } = runsOn(service, line);
    let best = null,
      bestDep = Infinity;
    for (let n = firstFrom(runs, time - longest); n < runs.length && runs[n].start < bestDep; n++) {
      const ride = callsAt(runs[n], from, to);
      if (!ride) continue;
      const dep = depOf(ride);
      if (dep >= bestDep) continue;
      if (dep < time + (fromPlatform ? changeBetween(stations[from], fromPlatform, boardPlatform(ride)).seconds : 0)) continue;
      bestDep = dep;
      best = ride;
    }
    return best;
  };
  // the latest train that arrives by a time, early enough to get to the next platform
  const lastRide = (service, [line, from, to], time, toPlatform) => {
    const { runs, longest } = runsOn(service, line);
    let best = null,
      bestDep = -Infinity;
    for (let n = firstFrom(runs, time) - 1; n >= 0 && runs[n].start + longest > bestDep; n--) {
      const ride = callsAt(runs[n], from, to);
      if (!ride) continue;
      const dep = depOf(ride);
      if (dep <= bestDep || arrOf(ride) + changeBetween(stations[to], exitPlatform(ride), toPlatform).seconds > time) continue;
      bestDep = dep;
      best = ride;
    }
    return best;
  };

  const ridesAlong = (service, chain, time) => {
    const rides = [];
    for (const leg of chain) {
      const previous = rides.at(-1),
        ride = previous ? nextRide(service, leg, arrOf(previous), exitPlatform(previous)) : nextRide(service, leg, time);
      if (!ride) return null;
      rides.push(ride);
    }
    // leave as late as possible for the same arrival, so nobody waits longer than needed
    for (let i = rides.length - 2; i >= 0; i--)
      rides[i] = lastRide(service, chain[i], depOf(rides[i + 1]), boardPlatform(rides[i + 1])) || rides[i];
    return rides;
  };
  const isBetter = (a, b) => {
    if (!b || a.cost != b.cost) return !b || a.cost < b.cost;
    return a.rides.length < b.rides.length || (a.rides.length == b.rides.length && a.dep > b.dep);
  };
  // the trip with the earliest arrival, where every change has to be worth its trouble
  const bestTrip = (from, to, service, time, maxTrains = MAX_TRAINS) => {
    let best = null;
    for (const chain of chains(stations[from], stations[to])) {
      if (chain.length > maxTrains) continue;
      const rides = ridesAlong(service, chain, time);
      if (!rides) continue;
      const changes = rides.map((ride, i) =>
          i ? changeBetween(stations[chain[i][1]], exitPlatform(rides[i - 1]), boardPlatform(ride)) : null,
        ),
        dep = depOf(rides[0]),
        arr = arrOf(rides.at(-1)),
        cost = changes.reduce((sum, change) => sum + (change ? changePenalty(change) : 0), arr),
        trip = { dep, arr, cost, rides, chain, changes };
      if (isBetter(trip, best)) best = trip;
    }
    if (!best) return null;
    const { dep, arr, cost, rides, chain, changes } = best;
    return { dep, arr, cost, legs: rides.map((ride, i) => legOf(ride, chain[i], changes[i])) };
  };
  // change: how to get here from the train before
  const legOf = (ride, [line, from, to], change) => {
    const { run, i, j } = ride,
      { pattern, start } = run;
    return {
      line,
      from: stations[from],
      to: stations[to],
      dep: depOf(ride),
      arr: arrOf(ride),
      platform: boardPlatform(ride),
      exitPlatform: exitPlatform(ride),
      change,
      towards: stations[pattern.s.at(-1)],
      stops: pattern.s.slice(i, j + 1).map((station, n) => ({
        station: stations[station],
        arr: start + pattern.a[i + n],
        dep: start + pattern.d[i + n],
      })),
      run,
    };
  };

  /**
   * The next trips between two stations. Late at night these are the first ones of the morning. Just after midnight the last trains
   * of the evening are still running, and belong to the day before.
   */
  const metroTrips = (from, to, day, t, count = 5, maxTrains = MAX_TRAINS) => {
    const trips = [];
    if (from == to) return trips;
    for (let offset = t < 7200 ? -1 : 0; offset < 2 && !trips.length; offset++) {
      const service = serviceOf(day + offset);
      let time = offset > 0 ? 0 : t - offset * DAY;
      while (trips.length < count) {
        const trip = bestTrip(from, to, service, time, maxTrains);
        if (!trip) break;
        trip.day = day + offset;
        trip.fare = fare(from, to);
        trip.cardFare = cardFare(trip.fare, service, trip.dep);
        trips.push(trip);
        time = trip.dep + 1;
      }
    }
    return trips;
  };

  const lastTrip = (from, to, day) => {
    const service = serviceOf(day);
    for (let time = 25.5 * 3600; time > 12 * 3600; time -= 900) {
      let trip = bestTrip(from, to, service, time);
      if (!trip) continue;
      for (let later; (later = bestTrip(from, to, service, trip.dep + 1));) trip = later;
      return trip;
    }
    return null;
  };

  // the evening before counts too: its last trains run past midnight
  const servicesAround = (day) => [
    { runs: runsOf(serviceOf(day - 1)), offset: DAY },
    { runs: runsOf(serviceOf(day)), offset: 0 },
  ];
  const departuresFrom = (station, day, t) =>
    servicesAround(day)
      .flatMap(({ runs, offset }) =>
        runs.flatMap((run) => {
          const { pattern, line, dir } = run,
            calls = new Set([pattern.first.get(station), pattern.at.get(station)]);
          return [...calls].flatMap((i) => {
            if (i === undefined || i == pattern.s.length - 1) return [];
            const dep = run.start + pattern.d[i] - offset;
            return dep < t ? [] : [{ line, dir, dep, platform: pattern.pf[i], towards: stations[pattern.s.at(-1)], run }];
          });
        }),
      )
      .sort((a, b) => a.dep - b.dep);

  // what a station board shows: one entry a direction, named after the farthest place its trains go. short: trains that end before it
  const directions = (station, day, t) => {
    const groups = {};
    for (const departure of departuresFrom(station, day, t)) {
      const { line, dir, towards } = departure,
        group = (groups[line + dir] ??= { line, dir, to: {} });
      (group.to[towards.i] ??= []).push(departure);
    }
    const byNext = (a, b) => a.departures[0] - b.departures[0];
    return Object.values(groups)
      .map(({ line, dir, to }) => {
        const order = data.lines[line].st,
          [farthest, ...short] = Object.values(to)
            .map((list) => ({
              to: list[0].towards,
              platform: list[0].platform,
              departures: list.map(({ dep }) => dep),
              last: list.at(-1).dep,
              stopsAway: Math.abs(order.indexOf(list[0].towards.i) - order.indexOf(station)),
            }))
            .sort((a, b) => b.stopsAway - a.stopsAway);
        return { line, dir, ...farthest, short: short.sort(byNext) };
      })
      .sort(byNext);
  };

  // trains on the move. span: from when to when a run counts
  const running = (day, t, span = (run) => [run.start, run.end]) =>
    servicesAround(day)
      .reverse()
      .flatMap(({ runs, offset }) =>
        runs
          .filter((run) => {
            const [from, until] = span(run);
            return from <= t + offset && t + offset <= until;
          })
          .map((run) => ({ run, offset })),
      );

  return { runsOf, metroTrips, lastTrip, departuresFrom, directions, running };
}

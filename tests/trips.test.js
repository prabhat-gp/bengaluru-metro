import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DAY, makeEnds, makeRandom, planner, onlyBangalore, rounds, serviceDays } from './helpers.js';

const { stations, clock, trip, tripBy, metroTrips, connectionsOf, timed, insideMinutes, leadSeconds } = planner,
  days = Object.values(serviceDays),
  LONG_WAIT = 2700,
  EPSILON = 1e-6;

const KM_BY_ROAD = 0.0013, // for every metre in a straight line
  roadKm = ({ mode, metres }) => (mode == 'bus' || mode == 'auto' ? metres * KM_BY_ROAD : 0),
  distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
  gapKm = (end) => (end.station ? 0 : Math.min(...stations.map((station) => distance(station, end))) * KM_BY_ROAD),
  apartKm = (from, to) => distance(from.station || from, to.station || to) * KM_BY_ROAD;

const describeTrip = (from, to, day, t) => `${from.name} > ${to.name}, day ${day}, ${clock(t)}`;
const randomEnds = (ends) => {
  for (;;) {
    const from = ends.any(),
      to = ends.any();
    if (!from.station || from.station != to.station) return [from, to];
  }
};

/** The lowest cost of all: every station at both ends, with every way of getting there */
const tryEverything = (from, to, day, t) => {
  const maxRoad = Math.max(1.25 * (gapKm(from) + gapKm(to)) + 2.5, apartKm(from, to) / 2) + EPSILON,
    egressesAt = stations.map(() => []);
  let best = { cost: Infinity, wait: 0 };
  for (const egress of connectionsOf(to, true)) egressesAt[egress.station.i].push(egress);
  for (const connection of connectionsOf(from, false)) {
    const access = timed(connection, day, t);
    if (!access) continue;
    const onPlatform = t + (access.minutes + insideMinutes(access)) * 60;
    egressesAt.forEach((egresses, station) => {
      const [ride] = egresses.length ? metroTrips(access.station.i, station, day, onPlatform, 1) : [];
      if (!ride) return;
      const daysLater = (ride.day - day) * DAY,
        wait = daysLater + ride.dep - onPlatform;
      for (const option of egresses) {
        const egress =
          roadKm(access) + roadKm(option) <= maxRoad && timed(option, ride.day, ride.arr + insideMinutes(option) * 60);
        if (!egress) continue;
        const cost = (daysLater + ride.cost - t) / 60 + access.extra + insideMinutes(egress) + egress.minutes + egress.extra;
        if (cost < best.cost - EPSILON || (cost < best.cost + EPSILON && wait > best.wait)) best = { cost, wait };
      }
    });
  }
  return best;
};

test('the first way is the best one of all', () => {
  const random = makeRandom(11),
    ends = makeEnds(random),
    problems = [];
  for (let n = 0; n < 120 * rounds; n++) {
    const [from, to] = randomEnds(ends),
      day = days[random(days.length)],
      t = n % 8 ? 17000 + random(68000) : random(DAY),
      result = trip(from, to, day, t),
      say = (problem) => problems.push(`${describeTrip(from, to, day, t)}: ${problem}`);
    if (result?.isApart) {
      if (tryEverything(from, to, day, t).cost < Infinity) say('there is a way by train');
      continue;
    }
    if (result?.noMetro) {
      if (gapKm(from) + gapKm(to) <= 0.85 * apartKm(from, to)) say('no metro, but there is');
      continue;
    }
    let best = tryEverything(from, to, day, t);
    if (result?.ways && Boolean(result.closed) != best.wait > LONG_WAIT) say('wrong about closed');
    if (result?.closed) {
      const first = t + best.wait;
      best = tryEverything(from, to, day + Math.floor(first / DAY), first % DAY);
    }
    if (result?.ways) {
      if (Math.abs(result.ways[0].cost - best.cost) > EPSILON) say(`costs ${result.ways[0].cost}, but ${best.cost} is possible`);
    } else if (result?.alone) {
      if (result.alone.minutes + result.alone.extra > best.cost + EPSILON) say('no train, but one would be better');
    } else if (!result && best.cost < Infinity) say('no answer, but there is one');
  }
  assert.deepEqual(problems, []);
});

test('smart cards get 5% off at peak hours and 10% at others', onlyBangalore, () => {
  const discount = (service, hour) => {
    const [{ fare, cardFare }] = metroTrips(0, 40, serviceDays[service], hour * 3600, 1);
    return Math.round(100 - (100 * cardFare) / fare);
  };
  assert.equal(discount('weekday', 9), 5);
  assert.equal(discount('weekday', 13), 10);
  assert.equal(discount('sunday', 9), 10);
});

test('no silly answers at any hour', () => {
  const random = makeRandom(3),
    ends = makeEnds(random),
    problems = [];
  for (let n = 0; n < 6000 * rounds; n++) {
    const [from, to] = randomEnds(ends),
      day = days[random(days.length)],
      t = random(3) ? 300 * random(288) : 79200 + 60 * random(120),
      result = trip(from, to, day, t),
      say = (problem) => problems.push(`${describeTrip(from, to, day, t)}: ${problem}`);
    if (!result) say('no answer');
    else if (result.onFoot) {
      if (result.onFoot.walk > 25) say('a long walk');
    } else if (result.alone) {
      if (roadKm(result.alone) > gapKm(result.isEgress ? to : from) * 1.3 + 0.9)
        say('no train, but another station is much closer');
    } else if (result.ways) {
      const neededRoad = 1.25 * (gapKm(from) + gapKm(to)) + 2.5,
        { km } = result.direct,
        [{ access, trip: ride }] = result.ways,
        wait = (ride.day - day) * DAY + ride.dep - t - leadSeconds(access);
      result.ways.forEach((way, i) => {
        const allowed = Math.max(neededRoad, i ? Math.min(km * 0.35, 7) : km / 2);
        if (roadKm(way.access) + roadKm(way.egress) > allowed + EPSILON) say(`way ${i + 1} has a long ride by road`);
      });
      if (Boolean(result.closed) != wait > LONG_WAIT) say('wrong about closed');
    }
  }
  assert.deepEqual(problems, []);
});

test('trips to be there by a time arrive in time and leave as late as possible', () => {
  const random = makeRandom(3),
    ends = makeEnds(random),
    problems = [];
  const arrival = (ride) => ride.day * DAY + ride.arr + leadSeconds(ride.egress),
    leaving = (way, ride) => ride.day * DAY + ride.dep - leadSeconds(way.access);
  for (let n = 0; n < 250 * rounds; n++) {
    const [from, to] = randomEnds(ends),
      day = days[random(days.length)],
      t = 300 * random(288),
      latest = day * DAY + t,
      result = tripBy(from, to, day, t),
      say = (problem) => problems.push(`${describeTrip(from, to, day, t)}: ${problem}`);
    if (!result?.ways) continue;
    if (result.late) {
      if (t > 9.5 * 3600 && t < 22 * 3600) say('nothing in time in the middle of the day');
      continue;
    }
    for (const way of result.ways) {
      const { departures } = way,
        moments = departures.map((ride) => leaving(way, ride)),
        afterLast = moments.at(-1) + 61,
        [next] = planner.departures(way, Math.floor(afterLast / DAY), afterLast % DAY, 1);
      if (departures.some((ride) => arrival(ride) > latest)) say('too late');
      if (moments.some((moment, i) => i && moment < moments[i - 1])) say('not in order');
      if (next && !next.egress.isUnavailable && arrival(next) <= latest) say(`the train at ${clock(next.dep)} would do`);
    }
    // among the very last trains of the night a slightly better way may be missed
    if (t <= 5 * 3600) continue;
    const lastLeave = Math.max(...result.ways.map((way) => leaving(way, way.departures.at(-1))));
    for (let later = lastLeave + 960; later < latest; later += 240) {
      const best = trip(from, to, Math.floor(later / DAY), later % DAY)?.ways?.[0];
      if (best && best.trip.day * DAY + best.trip.arr + leadSeconds(best.egress) <= latest) {
        say(`leaving at ${clock(later % DAY)} would do`);
        break;
      }
    }
  }
  assert.deepEqual(problems, []);
});

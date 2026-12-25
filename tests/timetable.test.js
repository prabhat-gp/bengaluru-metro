import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { addLastTrains, readFeed, toDate, toSeconds } from './feed.js';
import { DAY, makeRandom, net, planner, rounds, serviceDays } from './helpers.js';

const { stations, byId, clock, metroTrips, runsOf } = planner,
  LAST_TRAINS = new URL('../tools/data/last_trains.json', import.meta.url),
  ANY_CHANGES = [0, 1, 2, 3];

const changeAt = (station, from, to) => {
  const rule = net.change[station],
    shared = rule?.share?.find((platforms) => platforms.includes(from) && platforms.includes(to));
  return shared ? { seconds: shared[2], penalty: 60 } : { seconds: rule?.t ?? 180, penalty: 180 };
};
const isInterchange = (id) => byId[id].lines.length > 1;

/** Every ride from one stop to the next, in the order of time */
const hopsOf = (trains) =>
  trains
    .flatMap((train) => train.calls.slice(1).map((to, i) => ({ train, from: train.calls[i], to })))
    .sort((a, b) => a.from.dep - b.from.dep || a.to.arr - b.to.arr);

/**
 * The best arrival plus what the changes count for, found without knowing about lines: goes through all hops and keeps
 * who can be aboard which train after how many changes. Slow, but hard to get wrong
 */
const leastCost = (hops, start, goal, time) => {
  const waiting = ANY_CHANGES.map(() => new Map()), // station -> the arrivals there
    aboard = ANY_CHANGES.map(() => new Map()); // train -> least penalty
  let best = Infinity;
  for (const { train, from, to } of hops) {
    if (from.dep >= best) break;
    for (const changes of ANY_CHANGES) {
      let penalty = aboard[changes].get(train) ?? Infinity;
      if (!changes && from.station == start && from.dep >= time) penalty = 0;
      for (const arrival of waiting[changes - 1]?.get(from.station) || []) {
        const change = changeAt(from.station, arrival.platform, from.platform);
        if (arrival.time + change.seconds <= from.dep) penalty = Math.min(penalty, arrival.penalty + change.penalty);
      }
      if (penalty == Infinity) continue;
      aboard[changes].set(train, penalty);
      if (to.station == goal) best = Math.min(best, to.arr + penalty);
      else if (isInterchange(to.station)) {
        const arrivals = waiting[changes].get(to.station) || [],
          { platform, arr } = to;
        if (!arrivals.some((other) => other.platform == platform && other.time <= arr && other.penalty <= penalty))
          waiting[changes].set(to.station, [...arrivals, { platform, time: arr, penalty }]);
      }
    }
  }
  return best;
};

const folder = process.env.GTFS;
describe('the timetable against the feed', { skip: !folder && 'needs GTFS=folder of the feed' }, () => {
  const { trains, fares, services } = readFeed(folder),
    { ends: endsOfLines } = JSON.parse(readFileSync(LAST_TRAINS));
  addLastTrains(trains, endsOfLines);
  const kinds = Object.entries(serviceDays).map(([service, day]) => ({
      service,
      day,
      hops: hopsOf(trains.filter((train) => train.service == service)),
    })),
    weekday = kinds.find(({ service }) => service == 'weekday');
  const describeTrip = (from, to, service, t) => `${from.name} > ${to.name}, ${service}, ${clock(t)}`;

  test('every day has the right kind of service', () => {
    const wrong = [...services].filter(([key, service]) => planner.serviceOf(toDate(key) / (DAY * 1000)) != service);
    assert.deepEqual(wrong, []);
  });

  for (const { service, day, hops } of kinds)
    test(`trips between stations are the best ones: ${service}`, () => {
      const random = makeRandom(7),
        problems = [];
      for (let n = 0; n < 250 * rounds; n++) {
        const from = stations[random(stations.length)],
          to = stations[random(stations.length)],
          t = 14400 + random(72000);
        if (from == to) continue;
        const [trip] = metroTrips(from.i, to.i, day, t, 1),
          cost = trip?.day == day ? trip.cost : Infinity;
        if (cost != leastCost(hops, from.id, to.id, t)) problems.push(describeTrip(from, to, service, t));
        trip?.legs.forEach((leg, i) => {
          const before = trip.legs[i - 1];
          if (!before) return;
          const { seconds } = changeAt(leg.from.id, before.exitPlatform, leg.platform);
          if (before.to != leg.from || leg.dep - before.arr < seconds)
            problems.push(`change: ${describeTrip(from, to, service, t)}`);
        });
      }
      assert.deepEqual(problems, []);
    });

  test('just after midnight the last trains of the evening still count', () => {
    const problems = [];
    let count = 0;
    for (const { pattern, start } of runsOf('weekday'))
      pattern.s.slice(0, -1).forEach((stop, i) => {
        const t = start + pattern.d[i] - DAY - 20;
        if (t < 0) return;
        for (const goal of new Set([pattern.s[i + 1], pattern.s.at(-1)])) {
          const [trip] = metroTrips(stop, goal, weekday.day + 1, t, 1),
            cost = trip?.day == weekday.day ? trip.cost : Infinity;
          count++;
          if (cost == Infinity || cost != leastCost(weekday.hops, stations[stop].id, stations[goal].id, t + DAY))
            problems.push(describeTrip(stations[stop], stations[goal], 'weekday', t));
        }
      });
    assert.ok(count);
    assert.deepEqual(problems, []);
  });

  test("first and last trains are BMRCL's own", () => {
    const wrong = endsOfLines.filter(([service, line, from, to, first, last]) => {
      const starts = runsOf(service)
          .filter(({ line: other, pattern }) => other == line && pattern.s[0] == byId[from].i && pattern.s.at(-1) == byId[to].i)
          .map(({ pattern, start }) => start + pattern.a[0]),
        isOff = (time, wanted) => Math.abs(time - toSeconds(wanted)) > 59;
      return isOff(Math.min(...starts), first) || isOff(Math.max(...starts), last);
    });
    assert.deepEqual(wrong, []);
  });

  test('after the last train of a trip there is none', () => {
    const random = makeRandom(5),
      problems = [];
    for (let n = 0; n < 100 * rounds; n++) {
      const from = stations[random(stations.length)],
        to = stations[random(stations.length)];
      if (from == to) continue;
      const last = planner.lastTrip(from.i, to.i, weekday.day),
        costAfter = (time) => leastCost(weekday.hops, from.id, to.id, time);
      if (!last || costAfter(last.dep) == Infinity || costAfter(last.dep + 1) != Infinity)
        problems.push(`${from.name} > ${to.name}`);
    }
    assert.deepEqual(problems, []);
  });

  test('fares are the ones of the feed', () => {
    const wrong = fares.filter(({ from, to, price }) => planner.fare(byId[from].i, byId[to].i) != price);
    assert.ok(fares.length > 7000);
    assert.deepEqual(wrong, []);
  });

  test('station boards show every train, and only real ones', () => {
    const departures = new Map(); // service, station and last stop -> times
    for (const { service, calls } of trains)
      for (const { station, dep } of calls.slice(0, -1)) {
        const key = [service, station, calls.at(-1).station].join();
        if (!departures.has(key)) departures.set(key, []);
        departures.get(key).push(dep);
      }
    const problems = [];
    for (const { service, day } of kinds)
      for (const { i, id, name } of stations)
        for (const t of [18000, 32400, 63000, 79200]) {
          const real = [...departures].filter(([key]) => key.startsWith(`${service},${id},`)),
            expected = Object.fromEntries(
              real
                .map(([key, times]) => [key.split(',')[2], times.filter((time) => time >= t).sort((a, b) => a - b)])
                .filter(([, times]) => times.length),
            ),
            rows = planner.directions(i, day, t).flatMap((direction) => [direction, ...direction.short]),
            shown = Object.fromEntries(rows.map((row) => [row.to.id, row.departures]));
          try {
            assert.deepEqual(shown, expected);
            for (const { departures, last } of rows) assert.equal(last, departures.at(-1));
          } catch {
            problems.push(`${name}, ${service}, ${clock(t)}`);
          }
        }
    assert.deepEqual(problems, []);
  });
});

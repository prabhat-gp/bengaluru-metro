import assert from 'node:assert/strict';
import { test } from 'node:test';
import { city, net, onlyBangalore, planner } from './helpers.js';

const { stations } = planner,
  WITHOUT_EXITS = ['SGRC', 'NSPL', 'IIMB', 'HIMU']; // nobody has mapped the exits of these yet

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
  toPoint = ([x, z]) => ({ x, z });
const distanceToTracks = (station, point) => {
  let nearest = Infinity;
  for (const { path } of station.lines.map((line) => net.lines[line]))
    for (let i = 0; i < path.length - 3; i += 2) {
      const [ax, az, bx, bz] = path.slice(i, i + 4),
        along = ((point.x - ax) * (bx - ax) + (point.z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1),
        part = Math.max(0, Math.min(1, along));
      nearest = Math.min(nearest, distance(point, { x: ax + (bx - ax) * part, z: az + (bz - az) * part }));
    }
  return nearest;
};

const groups = stations.flatMap((station) =>
  planner
    .exitGroups(station.i)
    .map(({ letter, ends }) => ({ station, letter, ends, name: `${station.name} ${letter || '(no letter)'}` })),
);
const ends = groups.flatMap(({ station, name, ends }) => ends.map((end) => ({ station, name, end })));
const namesOf = (list) => list.map(({ name }) => name);

test('every station has exits', onlyBangalore, () => {
  const missing = stations.filter(({ i }) => !planner.exitsOf(i).length).map(({ id }) => id);
  assert.deepEqual(missing.sort(), WITHOUT_EXITS.sort());
});

test('a letter stands for one exit of a station', () => {
  const lettered = namesOf(groups.filter(({ letter }) => letter));
  assert.deepEqual(
    lettered.filter((name, i) => lettered.indexOf(name) != i),
    [],
  );
});

test('an exit reaches the street once, or at both ends of a foot bridge', () => {
  assert.deepEqual(namesOf(groups.filter(({ ends }) => ends.length > 2)), []);
  assert.deepEqual(namesOf(groups.filter(({ ends: [a, b] }) => b && distance(a, b) < 30)), []);
});

test('exits are near their station and not under the tracks', () => {
  assert.deepEqual(namesOf(ends.filter(({ station, end }) => distance(end, station) > (city == 'bangalore' ? 260 : 700))), []);
  if (city != 'bangalore') return; // elsewhere some doors do stand under the tracks
  const onStreet = ends.filter(({ station, end }) => !station.underground && !end.bridge?.path.length);
  assert.deepEqual(namesOf(onStreet.filter(({ station, end }) => distanceToTracks(station, end) < 10.5)), []);
});

test('foot bridges lead from the station to the exit', onlyBangalore, () => {
  const bridges = ends.filter(({ end }) => end.bridge?.path.length);
  assert.ok(bridges.length);
  assert.deepEqual(namesOf(bridges.filter(({ station, end }) => distance(toPoint(end.bridge.path[0]), station) > 95)), []);
  assert.deepEqual(namesOf(bridges.filter(({ end }) => distance(toPoint(end.bridge.path.at(-1)), end) > 2)), []);
  assert.deepEqual(namesOf(bridges.filter(({ end }) => end.bridge.across && !end.bridge.road)), []);
});

test('walks go from the exit they name to the place', () => {
  const wrong = [];
  let count = 0;
  net.places.forEach(([name, , x, z], i) => {
    const place = { x, z, i };
    for (const connection of planner.connectionsOf(place, true)) {
      if (connection.mode != 'walk') continue;
      const { station } = connection,
        exit = planner.exit(connection.exit),
        [{ points, rough }] = planner.pathOf(connection, { ...place, isPlace: true });
      if (rough) continue; // a straight line where the streets are not known
      count++;
      const street = points.slice(exit?.bridge ? exit.bridge.path.length - 1 : 0).map(toPoint);
      if (exit && exit.station != station.i) wrong.push(`${name}: exit of another station than ${station.name}`);
      if (distance(street[0], exit || station) > 25) wrong.push(`${name}: does not start at the exit of ${station.name}`);
      if (distance(street.at(-1), place) > 160) wrong.push(`${name}: the walk from ${station.name} ends elsewhere`);
    }
  });
  if (city == 'bangalore') assert.ok(count > 1000); // the streets of the others are not known to the planner
  assert.deepEqual(wrong, []);
});

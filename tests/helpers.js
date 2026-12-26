import { readFileSync } from 'node:fs';
import { makePlanner } from '../src/metro/planner.js';

export const DAY = 86400;

export const city = process.env.CITY || 'bangalore';
const read = (name) => readFileSync(new URL(`../public/data/${city}/${name}`, import.meta.url));
export const readJson = (name) => JSON.parse(read(name));

/** What only holds for Bangalore, whose data has been completed by hand */
export const onlyBangalore = { skip: city != 'bangalore' && 'about Bangalore' };

export const net = readJson('net.json');
export const planner = makePlanner(net, readJson('buses.json'), { walks: read('walks.bin'), busways: read('busways.bin') });

/** One day of every kind of service */
export const serviceDays = (() => {
  const days = {};
  const first = Math.floor(Date.UTC(2026, 11, 20) / 864e5);
  for (let day = first; day < first + 14; day++) days[planner.serviceOf(day)] ??= day;
  return days;
})();

/** Random whole numbers, the same ones in every run. SEED=5 npm test tries others, ROUNDS=10 npm test tries more */
export const makeRandom = (seed) => {
  let value = Number(process.env.SEED) || seed;
  return (below) => (value = (value * 16807) % 2147483647) % below;
};
export const rounds = Number(process.env.ROUNDS) || 1;

/** Random ends of trips: { name, station } or { name, x, z, i } */
export const makeEnds = (random) => {
  const station = () => {
    const chosen = planner.stations[random(planner.stations.length)];
    return { name: chosen.name, station: chosen };
  };
  const place = () => {
    const i = random(net.places.length),
      [name, , x, z] = net.places[i];
    return { name, x, z, i };
  };
  return { station, place, any: () => (random(2) ? station() : place()) };
};

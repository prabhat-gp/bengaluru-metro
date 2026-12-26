import { WALKABLE, WALK_SPEED } from './road.js';

const NEAR_AREA = 2500; // metres between two areas of the same name that are one

const fold = (text) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\p{Script=Devanagari}\p{Script=Kannada}\p{Script=Telugu}]+/gu, ' ')
    .trim();
const tight = (text) => fold(text).replace(/ /g, '');
const keysOf = (names) => [...new Set(names.filter(Boolean))].map((name) => ({ words: fold(name), joined: tight(name) }));

const matchOf = ({ words, joined }, query) => {
  if (words == query.words || joined == query.joined) return 100;
  if (joined.startsWith(query.joined)) return 82;
  if (` ${words}`.includes(` ${query.words}`)) return 66;
  return query.joined.length > 2 && joined.includes(query.joined) ? 44 : 0;
};
const scoreOf = (keys, query) => Math.max(0, ...keys.map((key, i) => matchOf(key, query) - (i ? 3 : 0)));

// one wrong, missing, extra or swapped letter
const isNear = (a, b) => {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] == b[i]) i++;
  if (i == a.length && i == b.length) return true;
  return (
    a.slice(i + 1) == b.slice(i + 1) ||
    a.slice(i) == b.slice(i + 1) ||
    a.slice(i + 1) == b.slice(i) ||
    (a[i] == b[i + 1] && a[i + 1] == b[i] && a.slice(i + 2) == b.slice(i + 2))
  );
};
const isTypo = (keys, { joined: text }) =>
  keys.some(
    ({ words, joined }) =>
      isNear(joined.slice(0, text.length), text) ||
      isNear(joined.slice(0, text.length + 1), text) ||
      words.split(' ').some((word) => isNear(word.slice(0, text.length), text)),
  );

export function makeSearch({ data, network, exits }) {
  const { stations, nearest } = network;
  const otherNames = new Map(); // area -> [{ x, z, kn, hi }]
  let shown = null; // the names as the app shows them, when that is not in English
  let stationIndex = null,
    placeIndex = null;

  const indexStations = () =>
    (stationIndex ??= stations.map((station) => ({
      kind: 'station',
      station,
      name: station.name,
      keys: keysOf([station.name, station.full, station.kn, ...station.alias.split('|'), shown?.station(station)]),
    })));
  const namesOfArea = (name, x, z) =>
    otherNames.get(tight(name))?.find((other) => Math.hypot(other.x - x, other.z - z) < NEAR_AREA);
  const indexPlaces = () =>
    (placeIndex ??= data.places.map(([name, type, x, z, note, alias], i) => {
      const names = type == 'Area' ? namesOfArea(name, x, z) : null;
      return {
        kind: 'place',
        i,
        name,
        type,
        x,
        z,
        note,
        keys: keysOf([name, ...(alias || '').split('|'), names?.kn, names?.hi, shown?.place(name)]),
      };
    }));

  // areas in the other scripts: [[name, Kannada, Hindi, x, z]...]
  const addNames = (list) => {
    for (const [name, kn, hi, x, z] of list) {
      if (!kn && !hi) continue;
      const key = tight(name);
      if (!otherNames.has(key)) otherNames.set(key, []);
      otherNames.get(key).push({ x, z, kn, hi });
    }
    placeIndex = null;
  };
  // { station: (station) => name, place: (name) => name }, or null for English
  const setWords = (words) => {
    shown = words;
    stationIndex = placeIndex = null;
  };

  // the station to walk to, or the closest one when all are too far
  const stationFor = ({ x, z, i }) =>
    nearest(x, z, 4)
      .map(({ station, metres }) => {
        const { walk } = exits.walkTo(station, x, z, i),
          isFar = metres > WALKABLE;
        return { station, metres, isFar, walk, cost: isFar ? metres : walk * WALK_SPEED };
      })
      .sort((a, b) => a.cost - b.cost)[0];

  const nameLength = ({ name }) => name.length * 0.05;
  const byName = (query) => {
    const found = [];
    for (const entry of indexStations()) {
      const score = scoreOf(entry.keys, query);
      if (score) found.push({ entry, score: score + 9 - nameLength(entry) });
    }
    for (const entry of indexPlaces()) {
      const score = scoreOf(entry.keys, query);
      if (!score) continue;
      // a place typed in full comes before a station that is only near it
      const bonus = entry.type != 'Area' && entry.keys[0].joined == query.joined ? 9 : 0;
      found.push({ entry, score: score - nameLength(entry) - nearest(entry.x, entry.z)[0].metres / 900 + bonus });
    }
    return found;
  };
  const byTypo = (query) =>
    [...indexStations(), ...indexPlaces()]
      .filter((entry) => isTypo(entry.keys, query))
      .map((entry) => ({ entry, score: (entry.kind == 'station' ? 35 : 25) - nameLength(entry) }));

  // "Koramangala" before "Koramangala 2nd Block"
  const putShortNamesFirst = (entries, count) => {
    for (let i = 0; i < Math.min(entries.length, count); i++) {
      const { kind, keys } = entries[i],
        shorter = entries.findIndex(
          (other, k) => k > i && other.kind == kind && keys[0].words.startsWith(other.keys[0].words + ' '),
        );
      if (shorter > 0) entries.splice(i, 0, ...entries.splice(shorter, 1));
    }
  };

  const search = (text, count = 7) => {
    const query = { words: fold(text), joined: tight(text) };
    if (!query.joined) return [];
    const found = byName(query);
    if (query.joined.length > 3 && !found.some(({ score }) => score > 60)) found.push(...byTypo(query));
    const entries = found.sort((a, b) => b.score - a.score).map(({ entry }) => entry);
    putShortNamesFirst(entries, count + 4);
    const seen = new Set();
    return entries
      .filter(({ kind, name }) => {
        const key = kind + tight(name);
        return !seen.has(key) && seen.add(key);
      })
      .slice(0, count)
      .map((entry) => {
        const { kind, name, station, i, type, note, x, z } = entry;
        if (kind == 'station') return { kind, name, station };
        const { station: closest, metres, isFar, walk } = stationFor(entry);
        return { kind, i, name, type, note, x, z, station: closest, metres, isFar, walk };
      });
  };

  return { search, addNames, setWords };
}
